/**
 * ops.js —— v0.5.0 新工具的驱动包装：确定性验证 / 谓词轮询 / 剪贴板 / 菜单 / 悬停 / 强杀锁存。
 *
 * 立场：验证是确定性谓词（0.52 走 driver verify_state；0.87+ 走 lib/verifyLocal.js 本地只读等价），unknown 永不视为成功（fail-closed）；
 * computer_stop 是真杀开关（锁存），resume 是唯一解锁路径（PLAN-tools-v0.5 §6-D2=B）。
 */
import { cuaCall, withSession, CUA_SESSION, isUnverified, cuaDriverCapabilities } from './cua.js'
import * as cuaApi from './cua.js'
import { verifyStateLocal, endLocalVerifySession } from './verifyLocal.js'
import { engineRefusal } from './engine.js'
import { clearSnapshot, clearInputUnconfirmed, getSnapshot, relativeFrame, relativeToPixels } from './snapshot.js'
import { saveImageAttachment } from './attach.js'
import { refusalReceipt } from './receipt.js'
import { parseMenuPath } from './menuPath.js'
import { stopBackgroundInput } from './backgroundInput.js'
import { needsInputGap, inputGapGate, foregroundActivityAdmission } from './inputGap.js'
import { withRealInputLease } from './inputCoordinator.js'
import { resetNativeButtonTrigger } from './nativeButtonTrigger.js'
import { tryNativeMenu } from './nativeMenus.js'
import { resetPolicySession } from './policy.js'
import { stopSidecarHelpers, stopDriverTransport, waitBounded, WAIT_TIMED_OUT } from './lifecycle.js'
import { currentRuntime, clearInputCleanupSuspect, bumpSessionGeneration, clearVisualExpectState } from './runtimeState.js'
import { resetOwnInjections } from './activity.js'
import { parseVisualExpect, runVisualExpect } from './visual/expect.js'
import { ensureCaptureContext } from './capture.js'
import { clearPasswordScanCache } from './passwordScan.js'

export function createOpsState() {
  return { stopped: false }
}

/** 锁存闸门：stopped 时除 computer_resume 外全部拒绝。返回拒绝文本或 null。 */
export function gate(state, toolName) {
  if (state.stopped && toolName !== 'computer_resume') {
    return '已停止（computer_stop 锁存中）：全部桌面操作（观察/动作/应用）已拒绝。用户明示继续后调用 computer_resume 解锁。'
  }
  return null
}

/** 强杀：结束驱动会话（光标/录制/清理）+ 清观察快照 + 落锁。 */
export async function stop(state) {
  bumpSessionGeneration('computer_stop')
  resetOwnInjections()
  clearVisualExpectState()
  resetNativeButtonTrigger()
  resetPolicySession()
  await stopBackgroundInput().catch(() => undefined)
  stopSidecarHelpers()
  const END_TIMEOUT_MS = 1000
  const endResult = await waitBounded(
    cuaCall('end_session', { session: CUA_SESSION }, { timeoutMs: END_TIMEOUT_MS })
      .catch((e) => ({ error: String(e?.message || e) })),
    END_TIMEOUT_MS,
  )
  const v = endResult === WAIT_TIMED_OUT ? { error: `end_session timeout (${END_TIMEOUT_MS}ms)` } : endResult
  await waitBounded(endLocalVerifySession(1000).catch(() => undefined), 1000)
  clearPasswordScanCache()
  stopDriverTransport('computer_stop')
  const refusal = engineRefusal(v)
  const note = refusal || (v && v.error)
    ? `（驱动会话结束未确认：${refusal || v.error}；锁存已生效）`
    : ''
  clearSnapshot()
  clearInputUnconfirmed()
  currentRuntime().lastClickTarget = null
  state.stopped = true
  return { ok: true, result: `已停止：观察快照清空、全部桌面操作锁存（观察/动作/应用一律拒绝）。${note}用户明示继续后调用 computer_resume 解锁。` }
}

/** 解锁：清锁存 + 预热会话（下个动作零延迟）。快照已清，首个动作前必须重新观察。 */
export async function resume(state) {
  bumpSessionGeneration('computer_resume')
  const v = await cuaCall('start_session', { session: CUA_SESSION })
    .catch((e) => ({ error: String(e?.message || e) }))
  const refusal = engineRefusal(v)
  if (refusal || (v && v.error)) {
    // 会话没重建时保持锁存；resume 是唯一解锁路径，不能假装成功。
    return { ok: false, result: `解锁失败：驱动会话未重建（${refusal || v.error}）；锁存保持，请检查驱动后重试 computer_resume。` }
  }
  state.stopped = false
  clearPasswordScanCache()
  clearSnapshot()
  clearInputUnconfirmed()
  clearInputCleanupSuspect()
  clearVisualExpectState()
  return { ok: true, result: '已解锁：会话已重建。观察快照为空——先 screen_observe 取得新鲜快照再操作。' }
}

function invalidArg(message) {
  const err = new Error(message)
  err.code = 'INVALID_ARGUMENT'
  return err
}

/** 解析 expect（JSON 字符串或数组）→ 谓词数组（1-8 条）。 */
export function parseExpect(expect) {
  let list = expect
  if (typeof list === 'string') {
    try {
      list = JSON.parse(list)
    } catch (err) {
      throw invalidArg(`expect 不是合法 JSON：${err.message}`)
    }
  }
  if (!Array.isArray(list) || list.length === 0) throw invalidArg('expect 至少需要 1 条谓词。')
  if (list.length > 8) throw invalidArg('expect 最多 8 条谓词。')
  return list
}

function safeParse(s) {
  try {
    return JSON.parse(s)
  } catch {
    return null
  }
}

/**
 * 确定性验证一次：调 driver verify_state 并规范化；可选 visual_expect 本地视觉谓词。
 * unknown/unavailable 永不算成功（fail-closed）。
 * @returns {{ok:boolean, status:string, stable:boolean, waitedMs?:number, results:array, visual?:object}}
 */
export async function verifyOnce(ctx, args, cfg = {}, runtime = {}) {
  const hasExpect = args.expect !== undefined && args.expect !== null && args.expect !== ''
  const hasVisual = args.visual_expect !== undefined && args.visual_expect !== null && args.visual_expect !== ''
  if (!hasExpect && !hasVisual) parseExpect(args.expect)
  const expect = hasExpect ? parseExpect(args.expect) : null
  const visualConditions = hasVisual ? parseVisualExpect(args.visual_expect) : null

  let driver = null
  let results = []
  if (expect) {
    const caps = await cuaDriverCapabilities().catch(() => null)
    const wantShot = Boolean(args.include_screenshot)
    let v
    if (caps?.verifyStateTool === false) {
      // 0.87+ 移除 verify_state：用本地只读谓词求值等价（list_windows + 独立 session
      // get_window_state；unknown/unsupported 仍 fail-closed，不伪装成功）。
      v = await verifyStateLocal({ pid: args.pid, windowId: args.window_id, expect, includeScreenshot: wantShot })
    } else {
      const payload = withSession({ pid: args.pid, window_id: args.window_id, expect })
      if (args.include_screenshot != null) payload.include_screenshot = wantShot
      v = await cuaCall('verify_state', payload)
    }
    const preds = Array.isArray(v?.predicates) ? v.predicates : []
    results = preds.map(p => ({
      index: p.index,
      status: p.status,
      unknownReason: p.unknown_reason ?? null,
      expect: JSON.stringify(expect[p.index] ?? null),
      observed: typeof p.observed_json === 'string' ? p.observed_json : null,
    }))
    const allSatisfied = preds.length > 0 && preds.every(p => p.status === 'satisfied')
    driver = {
      ok: allSatisfied,
      status: v?.status ?? (allSatisfied ? 'satisfied' : 'unknown'),
      stable: Boolean(v?.stable),
    }
    if (wantShot && v?.screenshot_png_b64) {
      const attachments = ctx?.get?.('attachments')
      if (attachments) {
        try {
          driver.image = await saveImageAttachment(attachments, {
            data: Buffer.from(v.screenshot_png_b64, 'base64'),
            mediaType: v.screenshot_mime_type === 'image/jpeg' ? 'image/jpeg' : 'image/png',
            name: `verify-${args.pid ?? 'x'}.png`,
          })
        } catch { /* 证据图不可存时不阻塞断言结果 */ }
      }
    }
  }

  let visual = null
  if (visualConditions) {
    const pid = Number(args.pid ?? getSnapshot()?.pid)
    const windowId = Number(args.window_id)
    visual = await runVisualExpect(ctx, cfg, {
      pid, windowId, visualExpect: visualConditions,
      state: runtime?.visualState || currentRuntime().visualExpect,
    })
  }

  const driverOk = driver ? driver.ok : true
  const visualOk = visual ? visual.status === 'satisfied' : true
  const ok = driverOk && visualOk
  let status
  if (driver && visual) {
    if (driver.status === 'unsatisfied' || visual.status === 'unsatisfied') status = 'unsatisfied'
    else if (driver.status === 'satisfied' && visual.status === 'satisfied') status = 'satisfied'
    else if (visual.status === 'unavailable') status = 'unavailable'
    else status = 'unknown'
  } else if (driver) {
    status = driver.status
  } else {
    status = visual.status
  }

  const visualBrief = visual
    ? visual.results.map((r) => `#${r.index} ${r.type} ${r.status === 'satisfied' ? '满足' : r.status === 'unsatisfied' ? '不满足' : `${r.status}${r.code ? `(${r.code})` : ''}`}${r.detail ? ` ${r.detail}` : ''}`).join('；')
    : ''
  const out = {
    ok,
    status,
    stable: driver ? driver.stable : false,
    results,
    ...(visual ? { visual } : {}),
  }
  if (driver?.image) out.image = driver.image

  if (driver) {
    const brief = results.map(r => `#${r.index} ${r.status === 'satisfied' ? '满足' : r.status === 'unsatisfied' ? '不满足' : `unknown(${r.unknownReason ?? '?'})`}`).join('；')
    out.result = `验证 ${status}${out.stable ? '' : '（未稳定）'}：${brief}。`
      + (visual ? `视觉验证 ${visual.status}${visual.code ? `（${visual.code === 'visual_enhance_disabled' ? '[visual_enhance_disabled]' : visual.code}）` : ''}：${visualBrief || '无结果'}。` : '')
      + (ok ? '' : (visual ? '注意：unknown/unavailable 表示无法观测/无法证明，不是失败也不是成功。' : '注意：unknown 表示无法观测/无法证明，不是失败也不是成功。'))
  } else {
    out.result = `视觉验证 ${visual.status}${visual.code ? `（${visual.code === 'visual_enhance_disabled' ? '[visual_enhance_disabled]' : visual.code}）` : ''}：${visualBrief || '无结果'}。`
      + (ok ? '' : '注意：unknown/unavailable 表示无法观测/无法证明，不是失败也不是成功。')
  }
  return out
}

/** 谓词轮询：verifyOnce 循环直到全部满足或超时。每次验证是一次完整 UIA 走查（秒级），pollMs 为轮询下限。 */
export async function waitFor(ctx, args, cfg = {}, runtime = {}) {
  const timeoutMs = Math.max(1000, Math.min(60000, Number(args.timeoutMs) || 10000))
  const pollMs = Math.max(250, Number(args.pollMs) || 1000)
  const started = Date.now()
  let last = null
  let attempts = 0
  for (;;) {
    attempts++
    const verifyStarted = Date.now()
    last = await verifyOnce(ctx, args, cfg, runtime)
    const verifyMs = Date.now() - verifyStarted
    if (last.ok) {
      return { ...last, ok: true, attempts, waitedMs: Date.now() - started, result: `${last.result}（第 ${attempts} 次验证满足，等待 ${Date.now() - started}ms）` }
    }
    if (Date.now() - started >= timeoutMs) {
      return { ...last, ok: false, attempts, waitedMs: Date.now() - started, result: `${last.result}（等待超时 ${Date.now() - started}ms，共 ${attempts} 次验证）` }
    }
    // 0.87 串行队列下按验证耗时自适应 poll，避免慢环境把请求越排越多（仍不短于 pollMs）。
    await new Promise(r => setTimeout(r, Math.max(pollMs, verifyMs)))
  }
}

/** 剪贴板读写。粘贴流：write + computer_key('ctrl+v') 是特殊字符/长文本最可靠的输入路径。 */
export async function clipboard(args) {
  if (args.action === 'write') {
    if (!args.text) throw new Error('write 需要 text 参数。')
    const v = await cuaCall('clipboard_write', withSession({ text: String(args.text) }))
    const refusal = engineRefusal(v)
    const unsupported = v && typeof v === 'object' && v.supported === false
      ? '剪贴板不可用（supported:false）'
      : ''
    const err = refusal || unsupported || (v && (v.error || v.error_code)) || ''
    if (err) {
      return { ok: false, result: `剪贴板写入失败：${String(err).slice(0, 200)}。粘贴流暂不可用；不要假设已写入。` }
    }
    return { ok: true, result: `已写入剪贴板（${String(args.text).length} 字符）。粘贴路径：computer_key('ctrl+v')。` }
  }
  const v = await cuaCall('clipboard_read', withSession({ include_text: true }))
  const refusal = engineRefusal(v)
  const unsupported = v && typeof v === 'object' && v.supported === false
    ? '剪贴板不可用（supported:false）'
    : ''
  const err = refusal || unsupported || (v && (v.error || v.error_code)) || ''
  if (err) {
    return { ok: false, result: `剪贴板读取失败：${String(err).slice(0, 200)}。` }
  }
  const text = v?.text ?? v?.plain_text ?? null
  return {
    ok: true,
    text,
    result: text == null || text === ''
      ? '剪贴板无文本内容。'
      : `剪贴板文本：\n${String(text).slice(0, 2000)}\n（隐私注记：以上为系统剪贴板内容，请按需使用后不要再转述。）`,
  }
}

/** 菜单路径不可用时，尽量给出当前快照里顶层菜单栏项的具体编号。 */
function menuOpenHint(path) {
  const first = String(path?.[0] || '')
  if (!first) return ''
  const snap = getSnapshot()
  if (!snap?.entries) return ''
  for (const [index, e] of snap.entries) {
    if (/menu|菜单/i.test(String(e.role || '')) && String(e.label || '') === first) {
      return `（当前快照里有菜单栏项“${first}”编号 [${index}]：先 computer_click(element=${index}) 打开菜单，再 screen_observe 取菜单项编号。）`
    }
  }
  return ''
}

/** 菜单路径直调（驱动 fail-closed：缺失/歧义/禁用/结构不匹配即失败，绝不回退像素）。 */
export async function menu(args, cfg = {}) {
  // 归一化 /、›、>、->、→；数组项 trim；无法解析时 fail-closed 并给示例。
  const path = parseMenuPath(args.path)
  const v = await cuaCall('invoke_menu', withSession({ pid: args.pid, window_id: args.window_id, path }))
  // 驱动的结构化拒绝（{"refusal":{...}}）此前被当成成功上报——菜单没打开却告诉模型"已调用"，
  // 模型会据此继续下一步（2026-09-16 Win11 记事本实测：menu_path_unavailable）。
  const refusal = engineRefusal(v)
  if (refusal) {
    const base = refusalReceipt('菜单调用', refusal, menuOpenHint(path))
    // 只在驱动“明确没有执行”的结构化拒绝后兜底；unverifiable/超时/effect 缺失可能已执行，不能二次投递。
    if (cfg?.nativeMenus === 'auto' && Number(args.pid) > 0) {
      // 取一次新鲜窗口：window_id 可能已失效，title 用于同 pid 唯一匹配。
      let title = ''
      let freshHwnd = Number(args.window_id)
      try {
        const list = await cuaCall('list_windows', { on_screen_only: true }, { timeoutMs: 2000 })
        const win = (list?.windows || []).find((w) => Number(w.window_id) === Number(args.window_id)
          && Number(w.pid) === Number(args.pid))
        if (win) {
          title = String(win.title || '')
          freshHwnd = Number(win.window_id) || freshHwnd
        } else {
          title = String(getSnapshot()?.title || '')
        }
      } catch {
        title = String(getSnapshot()?.title || '')
      }
      const nr = await tryNativeMenu({ pid: Number(args.pid), hwnd: freshHwnd, path, title }).catch((err) => ({
        ok: false, code: 'failed', error: err instanceof Error ? err.message : String(err), stage: 'resolve',
      }))
      if (nr.ok) {
        return {
          ok: true,
          effect: 'unverifiable',
          route: 'win32-hmenu',
          delivery: { mode: 'native-message' },
          result: `已通过经典 Win32 HMENU 投递菜单命令：${path.join(' › ')}（commandId=${nr.commandId}，WM_COMMAND）。`
            + '只证明消息已投递，未验证命令是否执行；不要重复调用同一路径；先 screen_observe 确认窗口状态。',
        }
      }
      const reason = String(nr.error || nr.code || '原生菜单失败')
      const diag = `stage=${nr.stage || 'resolve'}${nr.hwndResolved ? ` hwnd=${nr.hwndResolved}` : ''}`
        + `${Array.isArray(nr.candidates) ? ` candidates=${nr.candidates.length}` : ''}`
      if (nr.code === 'no_hmenu') {
        return {
          ok: false,
          result: `${base.result}\n原生 HMENU 兜底：目标没有标准 HMENU（WinForms MenuStrip / WPF / WinUI 不支持）；不要改用像素或坐标点击，先 screen_observe 后走 UIA 菜单路径。（${diag}）`,
        }
      }
      if (nr.code === 'timeout') {
        return {
          ok: false,
          result: nr.stage === 'invoke'
            ? `${base.result}\n原生 HMENU 兜底超时（invoke）：WM_COMMAND 可能已经发送，结果未知；不要重复同一路径，先 screen_observe 确认。`
            : `${base.result}\n原生 HMENU 只读解析超时（resolve）：未发送，可安全重试同一路径；先 screen_observe 确认窗口。`,
        }
      }
      return {
        ok: false,
        result: `${base.result}\n原生 HMENU 兜底失败（${nr.code || 'failed'}）：${reason}（${diag}）。不要重复；先 screen_observe。`,
      }
    }
    return base
  }
  // effect:unverifiable = 驱动只受理了调用，没有证明菜单真的打开（2026-11-14 t01 实测：
  // ["文件"] 回执“已调用”，但窗口状态未变，模型据此继续下一步 → 长链试错）。
  const effect = v && typeof v === 'object' ? v.effect : undefined
  // effect 缺失也不能当成功：驱动没给 confirmed 就没有证据。旧实现只在 effect
  // 存在且不是 confirmed 时失败，effect 缺失会落到“已调用”。
  if (isUnverified(v) || effect !== 'confirmed') {
    const raw = typeof v === 'string' ? v : JSON.stringify(v || {})
    return {
      ok: false,
      result: `菜单调用未确认：驱动没有证明菜单已打开（${raw.slice(0, 120)}）。不要重复调用同一路径；先 screen_observe 复核目标窗口。`
        + `若菜单未打开：改用 computer_click(element=<菜单栏项编号>) 点开菜单，再 screen_observe 取弹出菜单项编号后点击；`
        + `若菜单已打开：直接点菜单项。`,
    }
  }
  const detail = v && typeof v === 'object' ? `（驱动：${JSON.stringify(v).slice(0, 300)}）` : ''
  return { ok: true, result: `已调用菜单路径：${path.join(' › ')}${detail}` }
}

/**
 * 悬停（实验性）：默认 scope=window 移动 agent 虚拟光标到窗口本地截图像素 (x,y)——
 * WinForms 按钮 MouseEnter 已在 probe-ops 窄验证；工具提示/悬停菜单是否触发仍取决于应用，未验证。
 * real=true 时 scope=desktop 移动真实 OS 指针，此时 x/y 为屏幕坐标（需自行从窗口坐标换算）。
 */
export async function hover(args, cfg = {}) {
  let x = Number(args.x)
  let y = Number(args.y)
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('hover 需要 x/y。')
  if (args.relative === true) {
    if (args.real) {
      throw new Error('[relative_coordinate_invalid] relative 不支持 real=true（真实指针使用屏幕坐标）；请用像素屏幕坐标或关闭 real。')
    }
    const snap = getSnapshot()
    if (snap && ((args.pid != null && Number(args.pid) !== Number(snap.pid))
      || (args.window_id != null && Number(args.window_id) !== Number(snap.windowId)))) {
      throw new Error('[relative_coordinate_unavailable] relative 需要当前快照与目标窗口一致；请先 screen_observe 目标窗口。')
    }
    const frame = relativeFrame(snap)
    x = relativeToPixels(args.x, frame.width, 'x')
    y = relativeToPixels(args.y, frame.height, 'y')
  }
  if (args.real && needsInputGap(cfg, true)) {
    const snap = getSnapshot()
    const pid = args.pid ?? snap?.pid
    const windowId = args.window_id ?? snap?.windowId
    if (pid !== undefined && pid !== null && windowId !== undefined && windowId !== null) {
      const gap = await inputGapGate(cfg, { pid, windowId }, '悬停')
      if (gap) return gap
    } else {
      const gap = await inputGapGate(cfg, null, '悬停')
      if (gap) return gap
    }
  }
  const realPointer = Boolean(args.real) && typeof cuaApi.isRealDriverTransport === 'function' && cuaApi.isRealDriverTransport()
  const execute = async () => {
    const caps = await cuaDriverCapabilities().catch(() => null)
    if (caps && caps.moveCursorTool === false && caps.hoverTool !== true) {
      return {
        ok: false,
        result: '[hover_unavailable] 当前 cua-driver（0.86.x）已移除 move_cursor 且尚未提供 hover 工具；无法移动虚拟光标/真实指针。请改用 computer_click 或升级到 0.87+。',
      }
    }
    const payload = { x, y }
    if (args.real) {
      payload.scope = 'desktop'
    } else {
      // 驱动 schema 不允许 target 与 legacy scope/pid/window_id 并存：
      // 有精确窗口目标时只传 target（旧 move_cursor 与新 hover 均接受）。
      if (args.pid != null && args.window_id != null) {
        payload.target = { kind: 'window', pid: args.pid, window_id: args.window_id }
      } else {
        payload.scope = 'window'
      }
      // 0.52+ window scope 要屏幕坐标；有同窗口快照时加窗口原点。
      if (caps?.moveCursorScreen === true) {
        const snap = getSnapshot()
        const pid = args.pid ?? snap?.pid
        const wid = args.window_id ?? snap?.windowId
        if (snap && snap.screenOrigin
          && Number(snap.pid) === Number(pid) && Number(snap.windowId) === Number(wid)) {
          payload.x = x + snap.screenOrigin.x
          payload.y = y + snap.screenOrigin.y
        }
      }
      // 0.87+ 的 hover 窗口覆盖层需要已有窗口截图上下文（否则 screenshot_context_missing）。
      if (caps?.hoverTool === true) {
        const snap = getSnapshot()
        const pid = args.pid ?? snap?.pid
        const wid = args.window_id ?? snap?.windowId
        if (pid !== undefined && pid !== null && wid !== undefined && wid !== null) {
          await ensureCaptureContext(caps, pid, wid, snap, { markStaleWhenDifferent: false }).catch(() => undefined)
        }
      }
    }
    const v = await cuaCall('move_cursor', withSession(payload))
    const refusal = engineRefusal(v)
    if (refusal) return { ok: false, result: `悬停移动被引擎拒绝：${refusal}。` }
    const unverified = isUnverified(v) ? '（驱动未验证移动结果；请 observe 确认指针/悬停状态）' : ''
    return {
      ok: true,
      result: args.real
        ? `真实指针已移至 (${x},${y})（屏幕坐标）。实验性：hover 效果取决于目标应用。${unverified}`
        : `虚拟光标已移至 (${x},${y})（窗口覆盖层）。实验性：hover 效果取决于目标应用。${unverified}`,
    }
  }
  if (realPointer) {
    // 真实指针移动：租约内先活动准入（在能力探测/驱动冷启动之前），再发送；用户优先。
    return await withRealInputLease('hover-real', async () => {
      const gate = await foregroundActivityAdmission({
        targetHwnd: args.window_id ?? null, mode: 'explicit', label: '悬停',
      })
      if (!gate.ok) return { ok: false, result: gate.result, userPreempted: gate.code === 'USER_ACTIVE' }
      return await execute()
    })
  }
  return await execute()
}
