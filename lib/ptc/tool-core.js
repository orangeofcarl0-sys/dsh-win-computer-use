/**
 * tool-core.js —— PTC 工具运行时核心：内层调用/候选窗口/授权/应用解析/快照绑定。
 */
import { cuaCall } from '../cua.js'
import { getSnapshot, isFresh } from '../snapshot.js'
import { authorizeAction } from '../authorize.js'
import { ACTION_META } from '../receipt.js'
import { inputCleanupSuspect, describeInputCleanupSuspect } from '../runtimeState.js'
import { INPUT_MUTATION_TOOLS } from '../toolCatalog.js'
import { scopeLookup, invalidateRequestScope, withPrefetchedWindows } from '../request-scope.js'
import { rememberWindows } from '../windowMap.js'
import {
  APP_HANDLE_PREFIX, PtcError, makeAppHandle, parseAppHandle, parseElementId, receiptToPtcError,
} from './protocol.js'
import { APP_LAUNCH_WAIT_MS, APP_LAUNCH_POLL_MS, sleep, windowRecord } from './tool-support.js'

export function createCoreRuntime({ cfg, ctx, defsRef }) {
  async function callInner(name, args, exec) {
    const def = defsRef().get(name)
    if (!def) throw new PtcError('CAPABILITY_UNAVAILABLE', `内层工具 ${name} 不可用`, { tool: name })
    const result = await def.execute(args, exec)
    const meta = result && typeof result === 'object' ? result[ACTION_META] : undefined
    if (!result || result.ok !== true) throw receiptToPtcError(result?.result || `${name} 执行失败`, meta)
    return result
  }

  /** 把 ACTION_META 投影到 PTC 动作返回值；只暴露稳定的官方字段。 */
  function actionMetaOf(result) {
    const meta = result && typeof result === 'object' ? result[ACTION_META] : undefined
    if (!meta || typeof meta !== 'object') return {}
    const out = {}
    for (const key of ['actionSent', 'dispatchStatus', 'retry', 'effect', 'delivery', 'suspectedNoop', 'foregroundChanged',
      'userPreempted', 'foregroundPreempted', 'foregroundBefore', 'foregroundAfter', 'realPointerMoved', 'userActive']) {
      if (meta[key] !== undefined) out[key] = meta[key]
    }
    return out
  }

  function rowsOfWindows(value) {
    const rows = Array.isArray(value) ? value : (value?.windows || value?._legacy_windows || [])
    return Array.isArray(rows) ? rows : []
  }

  function recordsFromWindows(value, pid, appName = '') {
    const allRows = rowsOfWindows(value)
    rememberWindows(allRows)
    const records = allRows
      .filter((w) => Number(w?.pid) === Number(pid))
      .map((w) => windowRecord(w, appName))
      .filter(Boolean)
    Object.defineProperty(records, 'rawWindows', { value: allRows, enumerable: false })
    return records
  }

  async function fetchWindowsRaw() {
    return scopeLookup('windows', () => cuaCall('list_windows', {}))
  }

  function chooseWindow(records, windowId) {
    if (windowId !== undefined) {
      const found = records.find((w) => w.windowId === Number(windowId))
      if (!found) {
        throw new PtcError('WINDOW_NOT_FOUND', `windowId=${windowId} 不属于当前应用或已关闭`, { windowId })
      }
      return found
    }
    const visible = records.filter((w) => w.isOnScreen && !w.minimized)
      .sort((a, b) => b.zIndex - a.zIndex)
    const picked = visible[0] || records[0]
    if (!picked) throw new PtcError('WINDOW_NOT_FOUND', '应用当前没有可用窗口', {})
    return picked
  }

  function chooseShowWindow(records, windowId) {
    if (windowId !== undefined) return chooseWindow(records, windowId)
    const minimized = records.find((w) => w.minimized)
    if (minimized) return minimized
    return chooseWindow(records)
  }

  /**
   * direct native 动作没有内层工具包装；用同一 policy 引擎补授权。
   * show 套 computer_activate；scroll 套 computer_scroll；paste/selectText 套 computer_key。
   */
  async function authorizeNative(tool, app, args, exec, { systemInput = undefined } = {}) {
    if (INPUT_MUTATION_TOOLS.has(tool)) {
      const suspect = inputCleanupSuspect()
      if (suspect) {
        const reason = `[input_cleanup_suspect] ${describeInputCleanupSuspect(suspect)}；已阻止后续输入。请先检查桌面上的按键/鼠标/窗口状态，再执行 computer_stop → computer_resume 解锁。`
        throw new PtcError('INPUT_CLEANUP_SUSPECT', reason, {
          source: suspect.source, code: suspect.code, reason: suspect.reason, target: suspect.target,
        })
      }
    }
    const origin = exec?.agent?.session?.header?.origin || 'main'
    const auth = await authorizeAction({
      cfg,
      ctx,
      exec,
      tool,
      args,
      snapshot: {
        appName: app.name,
        pid: app.pid,
        ...(Number.isFinite(Number(args?.window_id ?? args?.windowId))
          ? { windowId: Number(args?.window_id ?? args?.windowId) } : {}),
        ...(app.bundleId ? { bundleId: app.bundleId } : {}),
        ...(app.launchPath ? { launchPath: app.launchPath } : {}),
      },
      origin,
      skipSystemInput: systemInput === false,
    })
    if (!auth.ok) {
      const code = auth.kind === 'deny'
        ? 'POLICY_DENIED'
        : (auth.code ? String(auth.code).toUpperCase() : 'APPROVAL_DENIED')
      throw new PtcError(code, auth.reason, { rule: auth.rule, code: auth.code })
    }
  }

  async function listAllApps() {
    const value = await scopeLookup('apps', () => cuaCall('list_apps'))
    return Array.isArray(value?.apps) ? value.apps : []
  }

  async function appRecord(pid) {
    const apps = await listAllApps()
    return apps.find((a) => Number(a.pid) === Number(pid) && a.running !== false) || null
  }

  /** 同一请求内并行解析应用与窗口（list_apps + list_windows 同时发起），保留原错误/过滤语义。 */
  async function loadAppAndWindows(pid) {
    const [app, windowsValue] = await Promise.all([
      appInfoFor(pid),
      fetchWindowsRaw(),
    ])
    const records = recordsFromWindows(windowsValue, pid, app.name)
    return { app, records }
  }

  /**
   * 只读观察类 PTC 方法（getState/listWindows/screenshot）的窗口解析：
   * 正常路径只用 list_windows（窗口行已带 app_name/pid/window_id），不再为每次 getState
   * 调用 list_apps（0.87 实测 4–30s 且占用串行 daemon 队列）。
   * 该 pid 没有任何窗口时回退 appInfoFor 保留 APP_NOT_FOUND / 无窗口应用的语义。
   */
  async function loadWindowsOnly(pid) {
    const windowsValue = await fetchWindowsRaw()
    const rows = rowsOfWindows(windowsValue).filter((w) => Number(w?.pid) === Number(pid))
    const appName = rows.map((w) => String(w?.app_name || w?.appName || '')).find(Boolean) || ''
    let records = recordsFromWindows(windowsValue, pid, appName || `pid:${pid}`)
    if (records.length === 0) {
      const app = await appInfoFor(pid)
      records = recordsFromWindows(windowsValue, pid, app.name)
      return { app, records }
    }
    return { app: { name: appName || `pid:${pid}`, pid: Number(pid) }, records }
  }

  function identityEntryNeeded(entry) {
    const s = String(entry || '').trim()
    return /^(aumid|path):/i.test(s) || /[\\/]/.test(s) || /\.exe$/i.test(s)
  }

  function policyNeedsIdentity() {
    const lists = [cfg?.allowedApps, cfg?.autonomy?.blockedApps, cfg?.autonomy?.sensitiveApps]
    return lists.some((list) => Array.isArray(list) && list.some(identityEntryNeeded))
  }

  function policyUsesAppLists() {
    const lists = [cfg?.allowedApps, cfg?.autonomy?.blockedApps, cfg?.autonomy?.sensitiveApps]
    return lists.some((list) => Array.isArray(list) && list.length > 0)
  }

  /**
   * 解析目标应用/窗口：名单不需要 bundleId/launchPath 身份时优先只读 list_windows
   * （行内自带 app_name/pid/window_id），避免昂贵的 list_apps；只有身份名单（aumid:/path:/exe）
   * 或窗口行缺 app_name 且配置了应用名单时回退 loadAppAndWindows 保留原策略语义。
   */
  async function loadTargetWindows(pid) {
    if (!policyNeedsIdentity()) {
      const loaded = await loadWindowsOnly(pid)
      const missingName = loaded.records.length > 0 && loaded.app?.name === `pid:${Number(pid)}`
      if (!missingName || !policyUsesAppLists()) return loaded
    }
    return loadAppAndWindows(pid)
  }

  function snapshotAppFor(snap, pid) {
    const app = { name: String(snap?.appName || ''), pid: Number(pid) }
    if (snap?.bundleId) app.bundleId = String(snap.bundleId)
    if (snap?.launchPath) app.launchPath = String(snap.launchPath)
    return app
  }

  function snapshotIdentitySufficient(snap) {
    if (!snap) return false
    const app = snapshotAppFor(snap, snap.pid)
    if (!app.name && !app.bundleId && !app.launchPath) return false
    if (policyNeedsIdentity() && !app.bundleId && !app.launchPath) return false
    return true
  }

  /**
   * 显式 windowId + 新鲜快照命中时直接使用快照窗口（不重复 list_apps/list_windows）；
   * 其余情况保持原有选择/观察回退，保留 WINDOW_NOT_FOUND/OBSERVE_REQUIRED 语义。
   * 不跨调用缓存，仍由单次请求作用域与快照 TTL 约束。
   */
  async function resolveWindowTarget(pid, params, exec) {
    if (params.windowId !== undefined && params.windowId !== null) {
      const snap = snapshotWindow(pid, params.windowId)
      if (snap) return { app: snapshotAppFor(snap, pid), windowId: snap.windowId, snap, snapshotFast: true }
    }
    const { app, records } = await loadTargetWindows(pid)
    const picked = chooseWindow(records, params.windowId)
    const snap = await ensureSnapshot(pid, picked.windowId, exec, { prefetchWindows: records.rawWindows })
    return { app, windowId: picked.windowId, snap, snapshotFast: false }
  }

  async function resolveAppWindowTarget(pid, params, exec) {
    if (params.windowId !== undefined && params.windowId !== null) {
      const snap = snapshotWindow(pid, params.windowId)
      if (snap && snapshotIdentitySufficient(snap)) {
        return { app: snapshotAppFor(snap, pid), windowId: snap.windowId, snap, snapshotFast: true }
      }
    }
    const { app, records } = await loadTargetWindows(pid)
    const picked = chooseWindow(records, params.windowId)
    const snap = await ensureSnapshot(pid, picked.windowId, exec, { prefetchWindows: records.rawWindows })
    return { app, windowId: picked.windowId, snap, snapshotFast: false }
  }

  async function resolveWindowIdOnly(pid, params) {
    if (params.windowId !== undefined && params.windowId !== null) {
      const snap = snapshotWindow(pid, params.windowId)
      if (snap) return { windowId: snap.windowId, snap, snapshotFast: true }
    }
    // 只用于验证/选择窗口，app 对象不参与返回或策略，直接走 list_windows 快路径。
    const { records } = await loadWindowsOnly(pid)
    const picked = chooseWindow(records, params.windowId)
    return { windowId: picked.windowId, snap: null, snapshotFast: false }
  }

  async function resolveShowTarget(pid, params) {
    if (params.windowId !== undefined && params.windowId !== null) {
      const snap = snapshotWindow(pid, params.windowId)
      if (snap && snapshotIdentitySufficient(snap)) {
        return { app: snapshotAppFor(snap, pid), windowId: snap.windowId, snapshotFast: true }
      }
    }
    const { app, records } = await loadTargetWindows(pid)
    const picked = chooseShowWindow(records, params.windowId)
    return { app, windowId: picked.windowId, snapshotFast: false }
  }

  function normalizeApp(a) {
    return {
      name: String(a.name || a.app_name || ''),
      pid: Number(a.pid) || 0,
      running: a.running !== false && Number(a.pid) > 0,
      bundleId: typeof a.bundle_id === 'string' && a.bundle_id ? a.bundle_id : undefined,
      launchPath: typeof a.launch_path === 'string' && a.launch_path ? a.launch_path : undefined,
    }
  }

  async function resolveApp(selector) {
    const apps = (await listAllApps()).map(normalizeApp)
    const text = String(selector)
    if (/^\d+$/.test(text)) {
      const pid = Number(text)
      const running = apps.find((a) => a.running && a.pid === pid)
      if (running) return running
      throw new PtcError('APP_NOT_FOUND', `没有运行中的 pid=${pid}`, { selector })
    }
    const matches = apps.filter((a) => a.name.toLowerCase() === text.toLowerCase()
      || a.bundleId === text || a.launchPath === text)
    const running = matches.filter((a) => a.running)
    if (running.length === 1) return running[0]
    if (running.length > 1) {
      throw new PtcError('APP_AMBIGUOUS', `应用名 "${text}" 匹配多个运行实例；请用 pid 选择`, {
        selector, candidates: running.map((a) => ({ pid: a.pid, name: a.name })),
      })
    }
    const installed = matches.filter((a) => !a.running)
    if (installed.length === 1) return installed[0]
    if (installed.length > 1) {
      throw new PtcError('APP_AMBIGUOUS', `应用 "${text}" 匹配多个安装项；请用完整路径选择`, {
        selector, candidates: installed.map((a) => ({ name: a.name, path: a.launchPath || a.bundleId })),
      })
    }
    throw new PtcError('APP_NOT_FOUND', `未找到应用 "${text}"`, { selector })
  }

  /** app_launch 的完整身份参数：同时带 name/bundle_id/launch_path，避免策略只看到部分身份。 */
  function launchArgsFor(app) {
    const out = {}
    if (app?.name) out.name = String(app.name)
    if (app?.bundleId) out.bundle_id = String(app.bundleId)
    if (app?.launchPath) out.launch_path = String(app.launchPath)
    return out
  }

  async function launchAppRecord(app, exec) {
    const args = launchArgsFor(app)
    const launched = await callInner('app_launch', args, exec)
    invalidateRequestScope()
    let pid = Number(launched.pid) || 0
    if (!pid) {
      const deadline = Date.now() + APP_LAUNCH_WAIT_MS
      while (!pid && Date.now() < deadline) {
        await sleep(APP_LAUNCH_POLL_MS)
        invalidateRequestScope('apps')
        const found = (await listAllApps()).map(normalizeApp)
          .find((a) => a.running && a.name.toLowerCase() === app.name.toLowerCase())
        pid = found?.pid || 0
      }
    }
    if (!pid) {
      throw new PtcError('APP_LAUNCH_FAILED', `应用 "${app.name}" 启动后未获得 pid`, { app: app.name, receipt: launched.result })
    }
    return pid
  }

  function snapshotWindow(pid, windowId) {
    const snap = getSnapshot()
    if (!snap || !isFresh(cfg.ttlMs) || Number(snap.pid) !== Number(pid) || Number(snap.windowId) !== Number(windowId)) {
      return null
    }
    return snap
  }

  async function ensureSnapshot(pid, windowId, exec, { maxElements = undefined, prefetchWindows = null } = {}) {
    const existing = snapshotWindow(pid, windowId)
    if (existing) return existing
    await withPrefetchedWindows(prefetchWindows, () => callInner('screen_observe', {
      window_id: windowId,
      force: true,
      ...(maxElements === undefined ? {} : { maxElements }),
    }, exec))
    const snap = snapshotWindow(pid, windowId)
    if (!snap?.snapshotId) {
      throw new PtcError('OBSERVE_REQUIRED', '观察没有建立有效快照；请重新 getAccessibilityTree()', { pid, windowId })
    }
    return snap
  }

  function currentSnapshotOrThrow() {
    const snap = getSnapshot()
    if (!snap || !isFresh(cfg.ttlMs)) {
      throw new PtcError('OBSERVE_REQUIRED', '需要先 getAccessibilityTree() 建立快照', {})
    }
    if (!snap.snapshotId) {
      throw new PtcError('OBSERVE_REQUIRED', '当前快照没有 snapshotId；请重新 getAccessibilityTree()', {})
    }
    return snap
  }

  function elementTarget(params, snap, method) {
    const parsed = parseElementId(params.elementId, method)
    if (parsed.snapshotId !== String(params.snapshotId)) {
      throw new PtcError('STALE_SNAPSHOT', `${method} 的 elementId 不属于 snapshotId=${params.snapshotId}`, {
        method, snapshotId: params.snapshotId, elementId: params.elementId,
      })
    }
    const entry = snap.entries?.get(parsed.index)
    if (!entry) {
      throw new PtcError('STALE_SNAPSHOT', `${method} 的元素 ${params.elementId} 不在当前快照中`, {
        method, elementId: params.elementId,
      })
    }
    return { index: parsed.index, entry, snapshotId: parsed.snapshotId }
  }

  async function appInfoFor(pid) {
    const app = await appRecord(pid)
    if (!app) throw new PtcError('APP_NOT_FOUND', `pid=${pid} 已不再运行`, { pid })
    return normalizeApp(app)
  }


  return {
    callInner, actionMetaOf, loadAppAndWindows, loadWindowsOnly, chooseWindow, chooseShowWindow, authorizeNative,
    appRecord, listAllApps, normalizeApp, resolveApp, launchArgsFor, launchAppRecord,
    snapshotWindow, snapshotAppFor, snapshotIdentitySufficient, resolveWindowTarget,
    resolveAppWindowTarget, resolveWindowIdOnly, resolveShowTarget,
    ensureSnapshot, currentSnapshotOrThrow, elementTarget, appInfoFor,
    fetchWindowsRaw, recordsFromWindows, invalidateRequestScope,
  }
}
