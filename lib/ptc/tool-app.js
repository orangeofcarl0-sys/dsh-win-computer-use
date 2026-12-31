/**
 * tool-app.js —— PTC 应用/窗口/观察方法。
 */
import { cuaDriverCapabilities } from '../cua.js'
import { captureWindowBytes, cachedDriverAccess } from '../observe.js'
import { withPrefetchedWindows } from '../request-scope.js'
import {
  CORE_METHODS, METHOD_SUPPORT, PtcError, optionUnavailable, parseAppHandle, makeAppHandle,
} from './protocol.js'
import { ACTION_SCHEMAS, canonicalActionName, publicWindow } from './tool-support.js'
import { recordFastMetric } from '../runtimeState.js'
import { warmPtcSidecars } from './warm.js'

export function createAppMethods(core, { cfg, ctx }) {
  const {
    callInner, loadAppAndWindows, loadWindowsOnly, chooseWindow, authorizeNative, appRecord, listAllApps,
    normalizeApp, resolveApp, launchArgsFor, launchAppRecord, currentSnapshotOrThrow,
    elementTarget, appInfoFor, invalidateRequestScope, resolveWindowIdOnly,
  } = core
  async function capabilities() {
    const [access, driver] = await Promise.all([
      Promise.resolve(cachedDriverAccess()),
      cuaDriverCapabilities().catch(() => null),
    ])
    const systemInputPolicy = cfg?.autonomy?.systemInput || 'auto'
    return {
      platform: process.platform,
      permissions: {
        accessibility: access ? Boolean(access.uia) : true,
        screenRecording: true,
      },
      appLevelAccessibility: false,
      systemPointer: cfg?.autonomy?.realPointer !== 'deny' && systemInputPolicy !== 'deny',
      systemInput: systemInputPolicy !== 'deny',
      systemInputMode: systemInputPolicy === 'ask' ? 'approval' : systemInputPolicy === 'deny' ? 'disabled' : 'foreground',
      systemInputPolicy,
      keyboard: ['window'],
      sessionLocked: null,
      methods: [...CORE_METHODS],
      coordinateSpace: 'screenshot-pixels',
      browser: false,
      // 非官方扩展：PTC facade 用它解释缺口；官方 bridge 解析时会忽略。
      methodSupport: METHOD_SUPPORT,
      driver: driver ? {
        profile: driver.profile ?? null,
        frameSpace: driver.frameSpace ?? null,
        pointerCapture: Boolean(driver.pointerCapture),
        moveCursorScreen: Boolean(driver.moveCursorScreen),
      } : null,
    }
  }

  async function listApps() {
    return (await listAllApps())
      .map(normalizeApp)
      .filter((a) => a.running)
      .map((a) => ({
        pid: a.pid,
        name: a.name,
        ...(a.bundleId ? { bundleId: a.bundleId } : {}),
        ...(a.launchPath ? { launchPath: a.launchPath } : {}),
      }))
  }

  async function findApps(query) {
    const q = String(query).toLowerCase()
    const out = []
    for (const raw of await listAllApps()) {
      const app = normalizeApp(raw)
      const hay = `${app.name}\n${app.bundleId || ''}\n${app.launchPath || ''}`.toLowerCase()
      if (!hay.includes(q)) continue
      const path = app.launchPath || app.bundleId || app.name
      out.push({
        id: app.bundleId || app.launchPath || (app.running ? `pid:${app.pid}` : app.name),
        displayName: app.name,
        path,
        isRunning: app.running,
        ...(app.running ? { pid: app.pid } : {}),
      })
    }
    return out
  }

  async function getApp(selector, exec) {
    // 数值 pid 快路径：窗口行已带 app_name/pid，不必为运行中应用再调 list_apps
    // （0.87 实测 1–2s+）；无窗口或 pid 已退出时 loadWindowsOnly 内部回退 appInfoFor，
    // 保留 APP_NOT_FOUND 与无窗口应用的完整身份语义。
    const sel = String(selector ?? '').trim()
    if (/^\d+$/.test(sel)) {
      const pid = Number(sel)
      const { app } = await loadWindowsOnly(pid)
      // 窗口行带 app_name 时直接复用；若是缺名回退（pid:<n>）则落回原 list_apps 解析。
      if (app?.name && app.name !== `pid:${pid}`) {
        return {
          appHandle: makeAppHandle(pid),
          name: app.name,
          ...(app.bundleId ? { bundleId: app.bundleId } : {}),
          ...(app.launchPath ? { launchPath: app.launchPath } : {}),
          running: true,
        }
      }
    }
    const app = await resolveApp(selector)
    let pid = app.pid
    if (!app.running) pid = await launchAppRecord(app, exec)
    // 运行中应用把 resolveApp 已解析出的身份直接回传，不再为 appRecord 二次 list_apps；
    // 自动启动后才需要拉一次启动后的 app 记录（launch 内已失效请求作用域缓存）。
    const record = app.running ? null : await appRecord(pid)
    const name = record?.name || record?.app_name || app.name
    const bundleId = record?.bundle_id || app.bundleId
    const launchPath = record?.launch_path || app.launchPath
    return {
      appHandle: makeAppHandle(pid),
      name,
      ...(bundleId ? { bundleId } : {}),
      ...(launchPath ? { launchPath } : {}),
      running: true,
    }
  }

  /**
   * 显式启动/重启用应用。
   * 同时传 name / bundle_id / launch_path：autonomy 的 appIdentityRecord 会读三者，
   * 只传部分身份时按 name 或 path: 的 blockedApps 名单可能被绕过。
   */
  async function launchApp(params, exec) {
    let app = null
    if (params.appHandle !== undefined) {
      const pid = parseAppHandle(params.appHandle, 'launchApp')
      app = await appInfoFor(pid).catch(() => null)
    }
    const name = params.name || app?.name
    const bundleId = params.bundleId || app?.bundleId
    const launchPath = params.launchPath || app?.launchPath
    if (!name && !bundleId && !launchPath) {
      throw new PtcError('APP_NOT_FOUND', 'launchApp 需要 appHandle/name/bundleId/launchPath 中至少一个', {
        method: 'launchApp',
      })
    }
    const args = {
      ...launchArgsFor({ name, bundleId, launchPath }),
      ...(params.bringToFront ? { bring_to_front: true } : {}),
      ...(params.createsNewInstance ? { creates_new_instance: true } : {}),
    }
    const launched = await callInner('app_launch', args, exec)
    invalidateRequestScope()
    return {
      launched: true,
      appHandle: launched.pid ? makeAppHandle(launched.pid) : null,
      pid: launched.pid ?? null,
      windowId: launched.window_id ?? null,
    }
  }

  async function listWindows(pid) {
    const { records } = await loadWindowsOnly(pid)
    return records.map(publicWindow)
  }

  async function getState(params, exec) {
    const pid = parseAppHandle(params.appHandle, 'getState')
    if (params.maxDepth !== undefined) {
      throw optionUnavailable('getState', 'maxDepth', '当前 screen_observe 不支持 maxDepth', ['maxElements'])
    }
    if (params.includeMenus === true) {
      throw optionUnavailable('getState', 'includeMenus', '当前观察树不单独展开菜单内容', ['用 computer_menu 按路径操作'])
    }
    if (params.details === true) {
      throw optionUnavailable('getState', 'details', '当前观察输出不包含 automationId/完整 bounds/全部 action 名', ['listActions()'])
    }
    const { records } = await loadWindowsOnly(pid)
    const picked = chooseWindow(records, params.windowId)
    const maxElements = params.maxElements ?? cfg.maxElements ?? 120
    const diff = params.disableDiffing === true ? false : (params.showDiff === true ? 'full' : 'summary')
    if (cfg.fastMode === 'balanced') recordFastMetric('ptcCompactStates')
    const observed = await withPrefetchedWindows(records.rawWindows, () => callInner('screen_observe', {
      window_id: picked.windowId,
      force: true,
      maxElements,
      ...(cfg.fastMode === 'balanced' ? { detail: 'compact' } : {}),
      ...(diff === 'summary' ? {} : { diff }),
    }, exec))
    if (!observed.snapshotId) {
      throw new PtcError('OBSERVE_REQUIRED', '观察没有建立 snapshotId；请重新 getAccessibilityTree()', { pid, windowId: picked.windowId })
    }
    // 首次观察后异步预热 PTC 专用 sidecar（不影响本次返回）；空闲退出后下次 getState 会再次预热。
    void warmPtcSidecars()
    return {
      appHandle: params.appHandle,
      windowId: picked.windowId,
      snapshotId: String(observed.snapshotId),
      tree: String(observed.result || ''),
      windows: records.map(publicWindow),
      elements: Array.isArray(observed.elements) ? observed.elements : [],
      changes: observed.changes ?? null,
      truncated: Number(observed.elementCount) >= Number(maxElements),
    }
  }

  async function listActions(params) {
    const pid = parseAppHandle(params.appHandle, 'listActions')
    const snap = currentSnapshotOrThrow()
    if (Number(snap.pid) !== pid) {
      throw new PtcError('STALE_SNAPSHOT', '当前快照属于另一个应用；请重新 getAccessibilityTree()', { pid })
    }
    const target = elementTarget(params, snap, 'listActions')
    return [...(target.entry.actions || [])]
  }

  function getActionSchema(params) {
    const canonical = canonicalActionName(params.action)
    const schema = ACTION_SCHEMAS[canonical]
    if (!schema) {
      throw new PtcError('CAPABILITY_UNAVAILABLE', `getActionSchema 不支持 action "${params.action}"`, {
        method: 'getActionSchema',
        action: params.action,
        canonical,
        supported: false,
        availableActions: Object.values(ACTION_SCHEMAS).map((s) => s.action),
        alternatives: ['invoke()', 'setValue()'],
      })
    }
    return { requested: params.action, canonical, ...schema }
  }

  async function activate(params, exec) {
    const pid = parseAppHandle(params.appHandle, 'activate')
    const { windowId } = await resolveWindowIdOnly(pid, params)
    await callInner('computer_activate', { window_id: windowId, pid }, exec)
    return { dispatched: true }
  }

  async function screenshot(params, exec) {
    const pid = parseAppHandle(params.appHandle, 'screenshot')
    const { records } = await loadWindowsOnly(pid)
    const picked = chooseWindow(records, params.windowId)
    return captureWindowBytes(ctx, {
      pid,
      window_id: picked.windowId,
      title: picked.title,
      app_name: picked.appName,
    }, cfg, exec)
  }


  return {
    capabilities, listApps, findApps, getApp, launchApp, listWindows, getState,
    listActions, getActionSchema, activate, screenshot,
  }
}
