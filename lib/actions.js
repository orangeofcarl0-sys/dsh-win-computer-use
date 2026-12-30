/**
 * actions.js —— 动作工具实现：点击 / 双击 / 右键 / 输入 / 按键 / 滚动 / 拖拽。
 *
 * 每个动作都基于 screen_observe 的快照：
 *  - element 编号模式 → 透传 element_token（引擎校验快照是否过期）
 *  - x/y 坐标模式 → 使用快照窗口的 window-local 像素坐标
 */
import { cuaCall, cuaDeliver, cuaDriverCapabilities, isBackgroundUnavailable, isForegroundUnavailable, isUnverified, normalizeMcp, withSession, deliveryFailure } from './cua.js'
import * as cuaApi from './cua.js'
import { privateDrag } from './privateDrag.js'
import { clickNativeDialog } from './nativeDialogs.js'
import { tryBackgroundClick, tryBackgroundType, tryBackgroundKey, screenPointOfTarget } from './backgroundInput.js'
import { needsInputGap, inputGapGate, foregroundActivityAdmission, probeUserActivity } from './inputGap.js'
import {
  attachContention, withOwnInjection,
  LONG_GESTURE_ACTIVE_MS, ACTIVITY_SETTLE_MS,
} from './activity.js'
import { withRealInputLease } from './inputCoordinator.js'
import { ensureCaptureContext } from './capture.js'
import { tryNativeButtonClick } from './nativeButtonTrigger.js'
import { attemptUiaPatternClick } from './uiaPatterns.js'
import { engineRefusal, isSuspectedNoop, uiaAcceleratorTimeout, uiaAcceleratorUnavailable } from './engine.js'
import { refreshSnapshotState, getLastZoom, isDocumentRole, mapLocalZoomPoint } from './observe.js'
import {
  freshnessGate, getSnapshot, resolveToken, resolveWindow, validateSnapshotId,
  getInputUnconfirmed, markInputUnconfirmed, clearInputUnconfirmed, clearSnapshot,
  relativeFrame, relativeToPixels,
} from './snapshot.js'
import { settleAction, MENU_CLICK_NOTE, DOCUMENT_INPUT_NOTE } from './receipt.js'
import { tryXamlKeyFallback, xamlKeyGuidance, snapshotHasMenuBar } from './keyFallback.js'
import { isMenuRole, isTopMenuBarLabel, menuStateOf } from './menu.js'
import { describeClickTarget, humanClick, glideCursor, resolveClickTarget, screenPointOf, windowLocalOf, nearestEntry } from './human.js'
import { pidOfWindow, rememberWindows } from './windowMap.js'
import { activityBlocksUser } from './activity.js'
import { currentRuntime, markInputCleanupSuspect, recordFastMetric, recordFastStatus, markActionForObserve } from './runtimeState.js'
import {
  preparePostOptions, waitSettleMs, runInputReadback, runActionObserve, runExpectEffect,
  snapshotHasDocument,
} from './readback.js'
import { startRegionProbe, finishRegionProbe, discardRegionProbe } from './visual/pixel.js'
import { parseKeyChord, normalizeKeyName, isSupportedKeyName } from './keyChord.js'
import { isPasswordCandidate } from './roles.js'

/**
 * 点击后紧接着输入（无 element）时，给 WPF/XAML 焦点建立留一个很短的上限等待。
 * MCP 持久 transport 把单次点击从秒级降到百毫秒级后，实测 rapid click→type 可能丢
 * 前两个字符（fixture text 变 "-OK…" 而不是 "BG-OK…"）；300ms 后稳定。
 * 只对同一 pid/window 的 1s 内点击生效；状态存 RuntimeState（per-Agent，apply/stop 清零）。
 */
const TYPE_SETTLE_AFTER_CLICK_MS = 300
const TYPE_SETTLE_WINDOW_MS = 1000

function rememberClickTarget(target, passwordFocused = false) {
  const pid = Number(target?.pid)
  const windowId = Number(target?.windowId)
  if (!Number.isInteger(pid) || pid <= 0 || !Number.isInteger(windowId) || windowId <= 0) return
  currentRuntime().lastClickTarget = { at: Date.now(), pid, windowId, password: Boolean(passwordFocused) }
}

/** 点击目标是否为密码输入框（element 精确条目或坐标最近 24px 条目；启发式/结构位同 guard）。 */
function clickTargetsPassword(snap, args) {
  if (!snap || !snap.entries) return false
  let entry = null
  if (args.element !== undefined && args.element !== null) {
    entry = snap.entries.get(Number(args.element))
  } else if (args.x !== undefined && args.y !== undefined && !args.from_zoom && args.relative !== true) {
    entry = nearestEntry(snap, Number(args.x), Number(args.y), 24)
  }
  if (!entry) return false
  if (entry.is_password === true) return true
  return isPasswordCandidate({ role: entry.role, label: entry.label, value: entry.value }) === 'hard'
}

async function settleTypeAfterClick(pid, windowId) {
  const lastClickTarget = currentRuntime().lastClickTarget
  if (!lastClickTarget) return
  const elapsed = Date.now() - lastClickTarget.at
  if (elapsed < 0 || elapsed > TYPE_SETTLE_WINDOW_MS) return
  if (Number(lastClickTarget.pid) !== Number(pid) || Number(lastClickTarget.windowId) !== Number(windowId)) return
  const wait = TYPE_SETTLE_AFTER_CLICK_MS - elapsed
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
}

/**
 * 统一动作后处理（opt-in）：settle_ms 等待 → 输入回读 → 动作后观察/复核 → expect_effect。
 * 返回 {note, fields}；既有 verifyAfterAction=auto / 输入回读注记文案保持不变。
 */
/** fastMode 自动动作后复核的下一步提示：避免“窗口 AX 未变化”与通用“未验证→先 screen_observe”矛盾，减少多余 observe/zoom 回合。 */
function fastPostDiffNote(post) {
  if (!post || typeof post !== 'object') return ''
  if (post.status === 'unchanged') {
    return '（动作后复核：窗口 AX 未变化（快照保留）。若该动作本就不改变 AX/勾选状态，可继续使用当前快照；若预期界面变化，先 screen_observe 确认，未确认前不要重复动作。）'
  }
  if (post.status === 'changed') {
    return `（动作后复核：${post.summary || '检测到 AX 变化'}；快照保留；确认符合预期后可继续，否则先 screen_observe。）`
  }
  if (post.status === 'structural') return '（动作后复核：界面结构已变化，旧快照已清空；请 screen_observe 获取新编号。）'
  if (post.status === 'stale') return '（动作后复核：窗口状态已过期/变化，旧快照已清空；请重新 screen_observe。）'
  if (post.status === 'unavailable') return '（动作后复核：窗口状态不可用（已清空旧快照）；请 screen_observe 确认；不要重复动作。）'
  return ''
}

async function buildPostChecks(cfg, tool, value, snap, postOpts, {
  menuClick = false, autoEnabled = true, inputParams = null, regionProbe = null,
} = {}) {
  markActionForObserve()
  const fields = {}
  const notes = []
  await waitSettleMs(postOpts, value)
  if (regionProbe) {
    try {
      const pv = await finishRegionProbe(regionProbe)
      if (pv?.note) notes.push(pv.note)
      if (pv?.pixel_verification) fields.pixel_verification = pv.pixel_verification
    } catch (err) {
      notes.push(`（区域像素验证异常：${String(err?.message || err).slice(0, 120)}；动作回执不代表区域已验证。）`)
    }
  }
  if (inputParams) {
    try {
      const rb = await runInputReadback(cfg, tool, value, snap, inputParams)
      if (rb.note) notes.push(rb.note)
      if (rb.readback && rb.readback.status !== 'unchecked') fields.readback = rb.readback
    } catch (err) {
      notes.push(`（输入回读异常：${String(err?.message || err).slice(0, 120)}；请重新观察/核对后再保存。）`)
    }
  }
  const fastPostDiffEligible = cfg.fastMode === 'balanced'
    && autoEnabled && !postOpts.observeAfter && cfg.verifyAfterAction !== 'auto'
    && Boolean(snap) && snap.mode !== 'native-dialog'
    && !engineRefusal(value) && !deliveryFailure(value)
    && ['click', 'double_click', 'right_click', 'key', 'press_key'].includes(String(tool).replace(/^computer_/, ''))
    && (isUnverified(value) || isSuspectedNoop(value))
  const postDiffKey = snap ? `${Number(snap.pid)}:${Number(snap.windowId)}` : ''
  const postDiffCooling = Boolean(postDiffKey && (currentRuntime().postDiffCooldown?.get(postDiffKey) || 0) > Date.now())
  const fastPostDiff = fastPostDiffEligible && !postDiffCooling
  if (fastPostDiff) recordFastMetric('postDiffTriggers')
  else if (fastPostDiffEligible && postDiffCooling) recordFastMetric('postDiffSkipped')
  if (snap && (postOpts.observeAfter || (autoEnabled && cfg.verifyAfterAction === 'auto') || fastPostDiff)) {
    const t0 = Date.now()
    try {
      const ob = await runActionObserve(cfg, value, snap, {
        menuClick,
        observeAfter: postOpts.observeAfter || fastPostDiff,
        autoEnabled,
      })
      if (fastPostDiff) {
        const fastNote = fastPostDiffNote(ob.postObserve)
        if (fastNote) notes.push(fastNote)
        else if (ob.note) notes.push(ob.note)
      } else if (ob.note) notes.push(ob.note)
      if (ob.postObserve) fields.post_observe = ob.postObserve
      if (fastPostDiff) {
        recordFastMetric('postDiffMs', Date.now() - t0)
        recordFastStatus('postDiffStatuses', ob.postObserve?.status || 'unknown')
        if (ob.postObserve?.status === 'unavailable' && postDiffKey) {
          currentRuntime().postDiffCooldown?.set(postDiffKey, Date.now() + 60000)
        }
      }
    } catch (err) {
      notes.push(`（动作后观察异常：${String(err?.message || err).slice(0, 120)}；请重新 screen_observe。）`)
    }
  }
  if (postOpts.expectPredicates) {
    try {
      const ve = await runExpectEffect(snap, postOpts.expectPredicates)
      if (ve.note) notes.push(ve.note)
      if (ve.verification) fields.verification = ve.verification
    } catch (err) {
      notes.push(`（效果验证异常：${String(err?.message || err).slice(0, 120)}；不要把动作回执当验证成功。）`)
    }
  }
  return { note: notes.join(''), fields }
}

/** XAML/WinUI 组合键回退命中：回退路径本身可能已执行点击/按键，仍需合并请求的后置检查。 */
async function finishXamlFallback(fallback, cfg, snap, postOpts, regionProbe) {
  if (!fallback || typeof fallback !== 'object') return fallback
  const post = await buildPostChecks(cfg, 'key', fallback, snap, postOpts, { autoEnabled: true, regionProbe })
  return {
    ...fallback,
    ...post.fields,
    result: `${fallback.result || ''}${post.note || ''}`,
  }
}
function titleBarAt(snap, x, y) {
  const r = snap?.titleBarRect
  if (!r) return null
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h ? r : null
}

/** 本次点击是否落在顶层菜单栏项上；坐标模式用最近元素（24px）判定，from_zoom 不猜。 */
function isMenuBarClick(snap, target, args) {
  if (args?.from_zoom === true) return false
  if (args?.element !== undefined && args?.element !== null) {
    return isMenuRole(target?.role) && isTopMenuBarLabel(target?.label)
  }
  if (args?.x !== undefined && args?.y !== undefined) {
    const near = nearestEntry(snap, Number(args.x), Number(args.y))
    return Boolean(near) && isMenuRole(near.role) && isTopMenuBarLabel(near.label)
  }
  return false
}

/**
 * 构造一次"基于编号或坐标"的引擎调用参数。
 * 坐标语义：screen_observe 输出的元素坐标是屏幕 pt（cua-driver 0.19.3 的
 * frame 即屏幕坐标），引擎 click/scroll/drag 需要 window-local，故换算。
 * @returns {object} 传给 cua-driver 的参数字段
 */
function targetArgs(args, cfg, extra = {}) {
  const out = {}
  const snap = getSnapshot()
  if (args.element !== undefined && args.element !== null) {
    const { pid, token } = resolveToken(Number(args.element), cfg.ttlMs)
    out.pid = pid
    out.element_token = token
  } else if (args.x !== undefined || args.y !== undefined) {
    if (args.x === undefined || args.y === undefined) {
      throw new Error('坐标模式必须同时提供 x 和 y。')
    }
    const { pid, windowId } = resolveWindow(cfg.ttlMs)
    const local = windowLocalOf(Number(args.x), Number(args.y), snap)
    out.pid = pid
    out.window_id = windowId // 坐标点击需 window_id 定位目标窗口（避免多窗口歧义）
    out.x = local.x
    out.y = local.y
  } else {
    throw new Error('必须提供 element（观察编号）或 x/y 坐标。')
  }
  return withSession({ ...out, ...extra })
}

/** Windows 手势修饰键：click 家族已真机验证；drag 的 driver 0.23.2 不投递，故不开放。 */
const GESTURE_MODIFIERS = new Set(['ctrl', 'shift', 'alt', 'win'])

function gestureModifiers(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) {
    throw new Error('modifier 必须是字符串数组（如 ["ctrl"]）。')
  }
  const out = []
  for (const raw of value) {
    if (typeof raw !== 'string') {
      throw new Error('modifier 只接受字符串数组（ctrl/shift/alt/win）。')
    }
    const key = raw.trim().toLowerCase()
    const canon = key === 'control' ? 'ctrl' : key === 'option' ? 'alt' : key
    if (!GESTURE_MODIFIERS.has(canon)) {
      throw new Error(`modifier 不支持 "${raw}"；只接受 ctrl/shift/alt/win。`)
    }
    if (!out.includes(canon)) out.push(canon)
  }
  return out
}

const HOLD_MAX_MS = 5000

/** click.hold_ms 的显式按住时长；未提供返回 undefined，0 是合法值。 */
function gestureHoldMs(value, cfg) {
  if (value === undefined || value === null) return undefined
  const n = Number(value)
  if (!Number.isInteger(n) || n < 0) throw new Error('hold_ms 必须是 0-5000 的整数。')
  const max = Math.min(HOLD_MAX_MS, Number(cfg?.maxClickHoldMs ?? HOLD_MAX_MS))
  if (n > max) throw new Error(`hold_ms 超过上限 ${max}ms。`)
  return n
}

/**
 * 0.52+ 的像素动作要求同一窗口已有截图上下文（否则 screenshot_context_missing /
 * no_screenshot）。快照若来自无截图的 ax 观察，先补一次带截图的 get_window_state。
 * 该读取会替换驱动 index map：标记 token 失效，但坐标动作可继续。
 * @returns {Promise<{error?:string}|null>}
 */
async function ensurePointerCapture(caps, pid, windowId, snap, { fromZoom = false } = {}) {
  const hasZoom = fromZoom && Boolean(getLastZoom(pid, windowId))
  return ensureCaptureContext(caps, pid, windowId, snap, { fromZoom, hasZoom })
}

/**
 * 真人点击：解析目标（编号或坐标）→ 光标滑行 → 像素点击。
 * modifier 非空时强制前台：Windows 的修饰键状态只能通过 SendInput 进入目标，
 * driver 会拒绝后台投递；这里显式升级并在回执说明。
 * @returns {Promise<{ok:boolean, result:string}>}
 */
async function humanAction(label, tool, args, cfg, extra = {}) {
  const postOpts = preparePostOptions(args, cfg)
  validateSnapshotId(args.snapshot_id)
  const gate = freshnessGate(cfg)
  const snap = getSnapshot()
  const requestedFromZoom = args.from_zoom === true
  let fromZoom = requestedFromZoom
  let localZoomMap = null
  const relative = args.relative === true
  const hasModifier = Array.isArray(extra.modifier) && extra.modifier.length > 0
  let target
  if (fromZoom && relative) {
    throw new Error('[relative_from_zoom_conflict] relative 与 from_zoom 互斥：请二选一（relative=窗口千分比，from_zoom=zoom 图像素）。')
  }
  if (relative && args.element !== undefined && args.element !== null) {
    throw new Error('[relative_coordinate_invalid] relative 只能与 x/y 坐标一起使用，不能与 element 混用。')
  }
  if (fromZoom) {
    if (args.element !== undefined && args.element !== null) {
      throw new Error('from_zoom 与 element 二选一：图内坐标请传 x/y + from_zoom=true；元素点击请只传 element。')
    }
    if (args.x === undefined || args.y === undefined) {
      throw new Error('from_zoom=true 需要同时提供 x 和 y（最近一次 screen_zoom 图的像素坐标）。')
    }
    const { pid, windowId } = resolveWindow(cfg.ttlMs)
    const z = getLastZoom(pid, windowId)
    if (!z) {
      throw new Error('[zoom_missing] 没有可用于当前窗口的 zoom 图：请先 screen_zoom(pid/window_id) 再点击；不要猜坐标。')
    }
    if (snap && z.at < snap.at) {
      throw new Error('[zoom_stale] 最近一次 zoom 早于当前观察：图可能已过期，请重新 screen_zoom 后再点击。')
    }
    const localMapped = mapLocalZoomPoint(z, args.x, args.y)
    if (localMapped) {
      // 0.87+ 本地裁剪 zoom：插件按 1:1 映射换算为窗口截图坐标，按普通像素点击派发
      // （不发送 0.87 不支持的 from_zoom 参数）。
      fromZoom = false
      localZoomMap = { ...localMapped, pid, windowId }
      target = {
        pid,
        windowId,
        x: localMapped.x,
        y: localMapped.y,
        sx: localMapped.x,
        sy: localMapped.y,
        origin: snap?.screenOrigin || null,
        fromZoom: false,
      }
    } else {
      target = {
        pid,
        windowId,
        x: Number(args.x),
        y: Number(args.y),
        sx: null,
        sy: null,
        origin: null,
        fromZoom: true,
      }
    }
  } else if (args.element !== undefined && args.element !== null) {
    target = resolveClickTarget(Number(args.element), cfg.ttlMs)
  } else if (args.x !== undefined && args.y !== undefined) {
    const { pid, windowId } = resolveWindow(cfg.ttlMs)
    let sx = Number(args.x)
    let sy = Number(args.y)
    if (relative) {
      const frame = relativeFrame(snap)
      sx = relativeToPixels(args.x, frame.width, 'x')
      sy = relativeToPixels(args.y, frame.height, 'y')
    }
    const local = windowLocalOf(sx, sy, snap)
    target = {
      pid,
      windowId,
      x: local.x,
      y: local.y,
      sx,
      sy,
      origin: snap?.screenOrigin || null,
    }
  } else {
    throw new Error('必须提供 element（观察编号）或 x/y 坐标。')
  }
  const passwordClick = clickTargetsPassword(snap, args)
  // 可选区域像素基线：在派发任何输入/驱动调用之前抓取；失败则本次不发送。
  const regionProbe = postOpts.region
    ? await startRegionProbe(cfg, postOpts.region, { pid: target.pid, windowId: target.windowId })
    : null
  try {
  // 原生 Win32 对话框按钮：只走 BM_CLICK，不经过驱动的 UIA Invoke。
  // 该快照由 screen_observe 的 native-dialog 后端建立；只支持单次左键。
  const nativeEntry = (args.element !== undefined && args.element !== null && snap)
    ? snap.entries?.get(Number(args.element))
    : null
  const nativeControl = nativeEntry?.native_control || null
  if (nativeControl) {
    if (tool !== 'click' || fromZoom || hasModifier
      || (extra.holdMs !== undefined && Number(extra.holdMs) > 0)
      || (extra.count !== undefined && Number(extra.count) !== 1)) {
      return {
        ok: false,
        result: '✗ 原生 Win32 对话框按钮仅支持 computer_click(element=编号) 单次左键；不支持双击/右键、modifier、hold_ms、count>1、from_zoom。'
          + '请按按钮编号重新点击一次；不要自动选择 Yes/No。',
      }
    }
    const res = await clickNativeDialog({
      pid: target.pid,
      hwnd: target.windowId,
      controlId: nativeControl.id,
      className: nativeControl.className,
      label: nativeControl.label,
      timeoutMs: 4000,
    })
    if (!res.ok) {
      if (res.unknown === true) {
        return {
          ok: false,
          result: `✗ 原生对话框按钮结果未知：${res.error || 'helper timeout/exit'}。BM_CLICK 可能已入队（也可能未发送）；`
            + '不要重复点击，先 screen_observe 确认对话框是否关闭/状态。',
        }
      }
      if (/window_not_found|not_dialog|not_modal|button_not_found|pid_mismatch|stale/i.test(String(res.error || ''))) {
        clearSnapshot()
      }
      return {
        ok: false,
        result: `✗ 原生对话框按钮未点击：${res.error || 'helper unavailable'}。本次未发送 BM_CLICK；`
          + '不要重复点击，先 screen_observe 确认对话框状态。',
      }
    }
    const value = {
      effect: 'unverifiable',
      delivery: { mode: 'native-message' },
      route: 'win32-native-dialog',
      dialog_alive: res.dialogAlive === true,
    }
    rememberClickTarget(target, passwordClick)
    const echo = describeClickTarget(snap, args)
    const post = await buildPostChecks(cfg, tool, value, snap, postOpts, { autoEnabled: false, regionProbe })
    return settleAction(tool, value, {
      label,
      note: `（原生 Win32 对话框按钮；BM_CLICK 异步投递，未验证；对话框${res.dialogAlive ? '仍在' : '已关闭'}；`
        + '不要重复点击；不自动选择 Yes/No。）',
      preNote: (echo ? `（目标 ${echo}）` : '') + (nativeControl.id ? ` control_id=${nativeControl.id}` : '') + post.note,
      gateNote: gate.note,
      unverifiedNote: '（原生对话框按钮：BM_CLICK 只证明消息已投递；不要重复点击；先 screen_observe 确认对话框是否关闭；该路径不支持 foreground 重试。）',
      verbose: cfg.verboseReceipts === true,
      fields: post.fields,
    })
  }
  const pixelMode = !fromZoom && (args.element === undefined || args.element === null)
  const echo = requestedFromZoom
    ? (localZoomMap
      ? `from_zoom 图内 (${args.x},${args.y}) → 窗口截图 (${Math.round(localZoomMap.x)},${Math.round(localZoomMap.y)})（插件本地裁剪 1:1 映射）`
      : `from_zoom 图内 (${args.x},${args.y})（驱动映射）`)
    : describeClickTarget(snap, args)
  // 实验性：标准 Win32/WinForms Button 的原生触发（默认 off）。
  // 只解决“driver UIA Invoke 触发模态时挂到模态关闭”的窄场景；严格唯一匹配，失败回退 driver。
  if (cfg.nativeButtonTrigger === 'auto' && tool === 'click'
    && args.element !== undefined && args.element !== null
    && !fromZoom && !hasModifier && args.foreground !== true && cfg.deliveryMode !== 'foreground'
    && !(extra.holdMs !== undefined && Number(extra.holdMs) > 0)
    && (extra.count === undefined || Number(extra.count) === 1)
    && snap && snap.backend !== 'native-dialog') {
    const entry = snap.entries?.get(Number(args.element))
    const role = String(entry?.role || '')
    const labelText = String(entry?.label || '').trim()
    if (entry && (role === 'Button' || role === '按钮') && labelText && snap.screenOrigin) {
      const point = screenPointOfTarget({ x: entry.x, y: entry.y }, snap)
      if (point) {
        const nb = await tryNativeButtonClick({
          pid: target.pid,
          hwnd: target.windowId,
          title: snap.title || '',
          label: labelText,
          x: point.x,
          y: point.y,
          element: Number(args.element),
        }, { cfg })
        if (nb) {
          rememberClickTarget(target, passwordClick)
          const post = await buildPostChecks(cfg, tool, nb.value, snap, postOpts, { autoEnabled: false, regionProbe })
          return settleAction(tool, nb.value, {
            label,
            note: nb.note,
            preNote: (echo ? `（目标 ${echo}）` : '') + '（原生按钮触发）' + post.note,
            gateNote: gate.note,
            unverifiedNote: nb.unverifiedNote,
            refusalNote: nb.refusalNote,
            verbose: cfg.verboseReceipts === true,
            fields: post.fields,
          })
        }
      }
    }
  }

  // 实验性插件侧后台输入：只接管无 UIA 的 click 家族；命中后不进 cuaDeliver，
  // 避免 L2/L3 重复投递。跳过条件与 driver 规则一致（from_zoom/modifier/foreground）。
  if (!fromZoom && !hasModifier && !(extra.holdMs !== undefined && Number(extra.holdMs) > 0)
    && args.foreground !== true && cfg.deliveryMode !== 'foreground') {
    const bg = await tryBackgroundClick({ tool, target, snap, args, cfg, extra })
    if (bg) {
      rememberClickTarget(target, passwordClick)
      const post = await buildPostChecks(cfg, tool, bg.value, snap, postOpts, { autoEnabled: false, regionProbe })
      return settleAction(tool, bg.value, {
        label,
        note: bg.note,
        preNote: (echo ? `（目标 ${echo}）` : '') + (bg.preNote || '') + post.note,
        gateNote: gate.note,
        refusalNote: bg.refusalNote || '',
        unverifiedNote: bg.unverifiedNote || '',
        verbose: cfg.verboseReceipts === true,
        fields: post.fields,
      })
    }
  }
  if (needsInputGap(cfg, args.foreground === true || hasModifier)) {
    const gap = await inputGapGate(cfg, { pid: target.pid, windowId: target.windowId }, '点击')
    if (gap) return gap
  }
  const motion = cfg.cursorMotion || 'auto'
  // 装饰性滑行只跟随确定的前台投递：显式 foreground=true、带 modifier 强制前台，
  // 或 deliveryMode=foreground。auto 默认先走后台（后台投递不滑行）；自动升级前台
  // 不补发装饰移动，避免每次后台成功点击白白多一次 move_cursor 驱动调用。
  const glide = !fromZoom
    && motion !== 'off'
    && (args.foreground === true || hasModifier || cfg.deliveryMode === 'foreground')
  let preGlided = false
  if (pixelMode) {
    const caps = await cuaDriverCapabilities().catch(() => null)
    // 装饰性光标终点移动与只读 capture-only 相互独立：并行发起，click 前必须都完成；
    // capture 失败仍按 pointer_capture_missing 阻断（不发送 click）。
    const canGlide = glide && target.sx != null && target.sy != null
    const glidePromise = canGlide
      ? glideCursor(target.sx, target.sy, {
          target: { kind: 'window', pid: target.pid, window_id: target.windowId },
          origin: target.origin,
          motion,
        })
      : null
    let cap
    try {
      cap = await ensurePointerCapture(caps, target.pid, target.windowId, snap)
    } catch (err) {
      await glidePromise?.catch(() => undefined)
      throw err
    }
    if (cap?.error) {
      await glidePromise?.catch(() => undefined)
      throw new Error(`[pointer_capture_missing] 0.52+ 的像素点击需要窗口截图上下文，但预取失败：${cap.error}。本次未发送点击；请先 screen_observe(mode="native") 或改用 element 编号。`)
    }
    if (glidePromise) {
      await glidePromise
      preGlided = true
    }
  }
  // 非独占语义回退：仅对元素点击、且驱动 L1 明确 background_unavailable 后尝试 UIA Pattern。
  // 不处理 modifier/count/右键/from_zoom/显式前台；不命中或未派发时由 cuaDeliver 继续原链。
  const patternEntry = (args.element !== undefined && args.element !== null && snap)
    ? snap.entries?.get(Number(args.element))
    : null
  const nonExclusiveFallback = (cfg.uiaPatterns === 'auto' && patternEntry && !fromZoom
    && !hasModifier && args.foreground !== true && cfg.deliveryMode !== 'foreground'
    && snap && snap.backend !== 'native-dialog')
    ? (ctx) => attemptUiaPatternClick({
      tool: ctx?.tool || tool,
      snap,
      entry: patternEntry,
      cfg,
      options: {
        button: extra.button || 'left',
        count: extra.count ?? 1,
        hasModifier,
        holdMs: extra.holdMs,
        foreground: args.foreground === true,
      },
    })
    : undefined
  const { value, note } = await humanClick({
    ...target, ...extra,
    deliveryMode: cfg.deliveryMode,
    forceForeground: args.foreground === true || hasModifier,
    glide: glide && !preGlided,
    motion,
    preemptionPolicy: cfg.preemptionPolicy,
    ...(nonExclusiveFallback ? { nonExclusiveFallback } : {}),
  })
  rememberClickTarget(target, passwordClick)
  const menuBarClick = isMenuBarClick(snap, target, args)
  const post = await buildPostChecks(cfg, tool, value, snap, postOpts, { menuClick: menuBarClick, autoEnabled: true, regionProbe })
  // element_not_visible 实测有两种情形（2026-09-16 Win11 记事本菜单路径）：确实未生效；或
  // 驱动误报而动作已落地（随后对话框弹出）。两者都无法从回执区分，故只给可执行指引、不做自动重试
  // （曾试过"bring_to_front 后自动重试"，实测无增益且增加复杂度，已按测量驱动原则撤除）。
  const refusalNote = (/element_not_visible/i.test(engineRefusal(value) || '')
    ? '。该拒绝可能是误报（动作也许已生效）：请先用 screen_observe 或 computer_verify 确认状态再决定是否重试；'
      + '若确需重试，先让目标窗口获得前台（app_launch 带 bring_to_front，或对其点一次）；'
      + '目标是 XAML/WinUI 应用（记事本等）时快捷键不可用，请一律走"点击控件（菜单项/按钮）"路径。'
    : '') + (menuBarClick ? MENU_CLICK_NOTE : '')
  const modifierNote = hasModifier
    ? '（modifier 需前台注入：已自动前台投递并恢复原前台）'
    : ''
  const patternUnverifiedNote = value && typeof value === 'object' && value.route === 'uia-pattern'
    ? '（UIA 语义模式未读回确认：不要重复动作，也不要立即加 foreground=true 重试（可能重复切换/提交）；先 screen_observe 确认。）'
    : ''
  return settleAction(tool, value, {
    label,
    note,
    preNote: (echo ? `（目标 ${echo}）` : '') + modifierNote + post.note,
    gateNote: gate.note,
    refusalNote,
    unverifiedNote: patternUnverifiedNote || (menuBarClick ? MENU_CLICK_NOTE : ''),
    verbose: cfg.verboseReceipts === true,
    fields: post.fields,
  })
  } finally {
    if (regionProbe && !regionProbe.finished) await discardRegionProbe(regionProbe)
  }
}

/** computer_click —— 真人操作：光标滑行 + 像素点击 */
export async function click(args, cfg) {
  const extra = {}
  if (args.count) extra.count = Number(args.count)
  const holdMs = gestureHoldMs(args.hold_ms, cfg)
  if (holdMs !== undefined) extra.holdMs = holdMs
  const modifier = gestureModifiers(args.modifier)
  if (modifier.length) extra.modifier = modifier
  return humanAction('点击', 'click', args, cfg, extra)
}

/** computer_double_click */
export async function doubleClick(args, cfg) {
  const extra = { count: 2 }
  const modifier = gestureModifiers(args.modifier)
  if (modifier.length) extra.modifier = modifier
  return humanAction('双击', 'double_click', args, cfg, extra)
}

/** computer_right_click */
export async function rightClick(args, cfg) {
  const extra = { button: 'right' }
  const modifier = gestureModifiers(args.modifier)
  if (modifier.length) extra.modifier = modifier
  return humanAction('右键点击', 'right_click', args, cfg, extra)
}

/**
 * 0.52 driver 在文本实际写入后仍可能因读回确认超时返回 text_delivery_stalled；
 * 追加插件提示：不要直接重试同一段文本，先观察确认，只补缺失部分。
 */
function stalledTypeNote(vRaw) {
  let text = ''
  try { text = typeof vRaw === 'string' ? vRaw : JSON.stringify(vRaw ?? '') } catch { text = String(vRaw ?? '') }
  if (!/text_delivery_stalled/i.test(text)) return ''
  return '（text_delivery_stalled：驱动未在时限内读回输入确认，但文本可能已部分或全部写入；不要直接重试同一段文本，先 screen_observe 核对目标文本，仅补缺失部分。）'
}

/** computer_type —— 文本输入（可指定元素；未指定时输入到快照窗口当前焦点） */
export async function typeText(args, cfg) {
  if (!args.text) throw new Error('computer_type: 缺少 text 参数。')
  const postOpts = preparePostOptions(args, cfg)
  validateSnapshotId(args.snapshot_id)
  const gate = freshnessGate(cfg)
  const snap = getSnapshot()
  const payload = withSession({ text: String(args.text) })
  let targetNote = ''
  let elementMeta = null
  if (args.element !== undefined && args.element !== null) {
    const { pid, token, windowId, role, label } = resolveToken(Number(args.element), cfg.ttlMs)
    payload.pid = pid
    payload.window_id = windowId
    payload.element_token = token
    elementMeta = { index: Number(args.element), role, label }
    targetNote = `（目标 [${Number(args.element)}] ${role || '元素'}${label ? ` "${String(label).slice(0, 32)}"` : ''}）`
  } else {
    // 无指定元素：仍绑定到新鲜快照的窗口，禁止盲发 desktop scope（P0，2026-11-09）。
    const { pid, windowId } = resolveWindow(cfg.ttlMs)
    payload.pid = pid
    payload.window_id = windowId
    targetNote = `（未指定 element：输入到快照窗口 pid=${pid} window_id=${windowId} 当前焦点；密码保护无法预判焦点控件。）`
  }
  const regionProbe = postOpts.region
    ? await startRegionProbe(cfg, postOpts.region, { pid: payload.pid, windowId: payload.window_id })
    : null
  try {
  // 文档类输入：UIA 注入可能不置“未保存”标记；不加驱动调用，只用静态注记阻止模型误判。
  const documentNote = elementMeta
    ? (isDocumentRole(elementMeta.role) ? DOCUMENT_INPUT_NOTE : '')
    : (snapshotHasDocument(snap) ? DOCUMENT_INPUT_NOTE : '')
  let vRaw
  let note = ''
  const bg = (cfg.backgroundInput === 'auto' && args.foreground !== true && cfg.deliveryMode !== 'foreground')
    ? await tryBackgroundType({
      args,
      snap,
      cfg,
      elementIndex: args.element !== undefined && args.element !== null ? Number(args.element) : null,
      target: { pid: payload.pid, windowId: payload.window_id },
    })
    : null
  if (bg) {
    vRaw = bg.value
    note = bg.note || ''
  } else {
    // 无 element 的输入依赖窗口当前焦点：同窗口刚点击时等焦点建立（最多 300ms）。
    if (args.element === undefined || args.element === null) {
      await settleTypeAfterClick(payload.pid, payload.window_id)
    }
    if (needsInputGap(cfg, args.foreground === true)) {
      const gap = await inputGapGate(cfg, { pid: payload.pid, windowId: payload.window_id }, '输入')
      if (gap) return gap
    }
    ({ value: vRaw, note } = await cuaDeliver('type_text', payload, cfg.deliveryMode, {
      forceForeground: args.foreground === true,
      preemptionPolicy: cfg.preemptionPolicy,
    }))
  }
  const post = await buildPostChecks(cfg, 'type_text', vRaw, snap, postOpts, {
    autoEnabled: false,
    regionProbe,
    inputParams: {
      expected: String(args.text),
      elementIndex: elementMeta?.index,
      elementRole: elementMeta?.role,
      elementLabel: elementMeta?.label,
      exact: false,
    },
  })
  return settleAction('type_text', vRaw, {
    label: '输入',
    note,
    preNote: targetNote + documentNote + post.note + (bg?.preNote || ''),
    gateNote: gate.note,
    inputKind: 'type',
    refusalNote: (bg?.refusalNote || '') + stalledTypeNote(vRaw),
    unverifiedNote: bg?.unverifiedNote || '',
    verbose: cfg.verboseReceipts === true,
    fields: post.fields,
  })
  } finally {
    if (regionProbe && !regionProbe.finished) await discardRegionProbe(regionProbe)
  }
}

/**
 * computer_key —— 按键 / 快捷键（如 return、cmd+c）。
 *
 * 投递通道按目标自动选择：
 *  - 组合键（带修饰键）：走 driver 的 hotkey（目标感知派发）——现代 XAML/WinUI/UWP
 *    目标自动使用 UIA AcceleratorKey 匹配并 Invoke（无焦点窃取、无需系统输入队列，
 *    解决 PostMessage 键进不了 XAML 树的问题）；传统 Win32 带修饰键走
 *    SendInput + 短暂 SetForegroundWindow（驱动自带激活+恢复）。
 *  - 无修饰键：维持 press_key（PostMessage 后台投递，传统 Win32 窗口即可用；
 *    XAML 目标上该通道不会到达，靠 unverifiable 注记提示换 uia/click）。
 */
export async function key(args, cfg) {
  if (!args.key) throw new Error('computer_key: 缺少 key 参数。')
  const postOpts = preparePostOptions(args, cfg)
  validateSnapshotId(args.snapshot_id)
  const gate = freshnessGate(cfg)
  const chord = parseKeyChord(args.key)
  const modifiers = chord.modifiers
  // win 不在驱动支持的修饰键集合里；旧实现把 win+r 解析成单键 win，静默打开开始菜单。
  // 这里 fail-closed，避免模型在任务中误触 Start/CmdPal。
  if (chord.winRequested) {
    return {
      ok: false,
      result: '✗ win/super/meta 组合键当前不支持（会静默只发 win，打开开始菜单）。'
        + '请用 app_launch 启动应用；地址栏用 Ctrl+L；不要用 Win+R。',
    }
  }
  const keyName = normalizeKeyName(chord.keyName)
  if (!keyName) throw new Error('computer_key: 无法解析按键（示例: return / cmd+c / shift+tab）。')
  if (!isSupportedKeyName(keyName)) {
    const err = new Error(`[invalid_key] 不支持的按键 "${chord.keyName}"。`
      + '可用：return、tab、escape、space、backspace、delete、home、end、pageup、pagedown、up/down/left/right、f1-f12、字母或数字（组合键示例：ctrl+c、alt+f）。')
    err.code = 'INVALID_ARGUMENT'
    err.actionSent = false
    err.dispatchStatus = 'not_sent'
    err.retry = 'never'
    throw err
  }

  // 窗口寻址：必须绑定快照窗口（pid+window_id 精准）；无快照直接拒绝，不再退回桌面作用域。
  const { pid, windowId } = resolveWindow(cfg.ttlMs)
  const windowTarget = { pid, window_id: windowId }
  const snap = getSnapshot()
  const hasMenuBar = snapshotHasMenuBar(snap)
  const regionProbe = postOpts.region
    ? await startRegionProbe(cfg, postOpts.region, { pid, windowId })
    : null
  try {

  const isCombo = modifiers.length > 0
  const tool = isCombo ? 'hotkey' : 'press_key'
  // 组合键依赖 OS 级修饰键状态：后台 synthetic 路径可能只落末键（t14 r1
  // Ctrl+V 变成 v）。与 click modifier 一致，一律前台注入并由驱动恢复原前台。
  const forceForeground = args.foreground === true || isCombo
  const payload = withSession(isCombo
    ? { keys: [...modifiers, keyName], ...windowTarget }
    : { key: keyName, ...(modifiers.length > 0 ? { modifiers } : {}), ...windowTarget })
  let vRaw
  let deliveryNote = ''
  const bg = (!isCombo && cfg.backgroundInput === 'auto'
    && args.foreground !== true && cfg.deliveryMode !== 'foreground')
    ? await tryBackgroundKey({ args: { ...args, key: keyName }, snap, cfg, target: { pid, windowId } })
    : null
  if (bg) {
    vRaw = bg.value
    deliveryNote = bg.note || ''
  } else {
    if (needsInputGap(cfg, forceForeground)) {
      const gap = await inputGapGate(cfg, { pid, windowId }, '按键')
      if (gap) return gap
    }
    try {
      ({ value: vRaw, note: deliveryNote } = await cuaDeliver(tool, payload, cfg.deliveryMode, {
        forceForeground,
        preemptionPolicy: cfg.preemptionPolicy,
      }))
    } catch (err) {
      const msg = String(err?.message || err)
      if (tool === 'hotkey' && (uiaAcceleratorTimeout(msg) || uiaAcceleratorUnavailable(msg))) {
        const fallback = await tryXamlKeyFallback({ key: args.key, cfg, foreground: forceForeground })
        if (fallback) return await finishXamlFallback(fallback, cfg, snap, postOpts, regionProbe)
        return {
          ok: false,
          result: xamlKeyGuidance(
            args.key,
            uiaAcceleratorTimeout(msg) ? 'timeout' : 'no-accelerator',
            { hasMenuBar },
          ),
        }
      }
      throw err
    }
  }
  const value = normalizeMcp(vRaw)
  const restoredFlag = value && typeof value === 'object' ? value.foreground_restored : undefined
  const channelNote = isCombo
    ? `（组合键经 driver hotkey 派发：XAML/WinUI 目标走 UIA 加速器，传统 Win32 走 SendInput 前台交换；组合键需前台注入，本次以前台投递${restoredFlag === false ? '；驱动报告原前台未恢复（foreground_restored=false），请检查当前前台窗口' : '并恢复原前台'}）`
    : ''
  const refusal = engineRefusal(value)

  // XAML/WinUI 组合键的两种失败形态：4s UIA 超时 + 无 AcceleratorKey。
  // 都不可当作普通拒绝；先尝试实验性控件回退（默认 off），否则给可执行指引。
  if (refusal && (uiaAcceleratorTimeout(refusal) || uiaAcceleratorUnavailable(refusal))) {
    const kind = uiaAcceleratorTimeout(refusal) ? 'timeout' : 'no-accelerator'
    const fallback = await tryXamlKeyFallback({ key: args.key, cfg, foreground: forceForeground })
    if (fallback) return await finishXamlFallback(fallback, cfg, snap, postOpts, regionProbe)
    return { ok: false, result: xamlKeyGuidance(args.key, kind, { hasMenuBar }) }
  }

  // 投递层失败不是成功：foreground/background 不可用时，目标根本没有收到按键。
  if (!refusal && (isForegroundUnavailable(value) || isBackgroundUnavailable(value))) {
    const why = isForegroundUnavailable(value)
      ? '前台投递被 Windows 前台锁拦截（foreground_unavailable）'
      : '目标拒绝后台投递（background_unavailable）'
    const advice = cfg.deliveryMode === 'background'
      ? '请改用 deliveryMode=auto/foreground'
      : '当前已是 auto/foreground：先让目标窗口获得前台，或改用菜单/控件路径'
    return {
      ok: false,
      result: `按键未送达：${why}。${advice}；不要假设按键已生效。`,
    }
  }

  const post = await buildPostChecks(cfg, tool, value, snap, postOpts, { autoEnabled: true, regionProbe })
  return settleAction(tool, value, {
    label: '按键',
    key: String(args.key),
    note: deliveryNote,
    preNote: channelNote + post.note + (bg?.preNote || ''),
    gateNote: gate.note,
    refusalNote: bg?.refusalNote || '',
    unverifiedNote: bg?.unverifiedNote || '',
    verbose: cfg.verboseReceipts === true,
    fields: post.fields,
  })
  } finally {
    if (regionProbe && !regionProbe.finished) await discardRegionProbe(regionProbe)
  }
}

/** computer_scroll */
export async function scroll(args, cfg) {
  const dir = args.direction || 'down'
  if (!['up', 'down', 'left', 'right'].includes(dir)) {
    throw new Error('computer_scroll: direction 必须是 up/down/left/right。')
  }
  const postOpts = preparePostOptions(args, cfg)
  validateSnapshotId(args.snapshot_id)
  const gate = freshnessGate(cfg)
  const snap = getSnapshot()
  const payload = withSession({ direction: dir })
  if (args.amount) payload.amount = Number(args.amount)
  if (args.element !== undefined && args.element !== null) {
    const { pid, token, windowId } = resolveToken(Number(args.element), cfg.ttlMs)
    payload.pid = pid
    payload.window_id = windowId
    payload.element_token = token
  } else {
    const { pid, windowId } = resolveWindow(cfg.ttlMs)
    payload.pid = pid
    payload.window_id = windowId
  }
  const regionProbe = postOpts.region
    ? await startRegionProbe(cfg, postOpts.region, { pid: payload.pid, windowId: payload.window_id })
    : null
  try {
  if (args.element === undefined || args.element === null) {
    const caps = await cuaDriverCapabilities().catch(() => null)
    const cap = await ensurePointerCapture(caps, payload.pid, payload.window_id, getSnapshot())
    if (cap?.error) {
      throw new Error(`[pointer_capture_missing] 0.52+ 的像素滚动需要窗口截图上下文，但预取失败：${cap.error}。本次未发送滚动；请先 screen_observe(mode="native") 或改用 element 编号。`)
    }
  }
  if (needsInputGap(cfg, args.foreground === true)) {
    const gap = await inputGapGate(cfg, { pid: payload.pid, windowId: payload.window_id }, '滚动')
    if (gap) return gap
  }
  const { value: vRaw, note } = await cuaDeliver('scroll', payload, cfg.deliveryMode, {
    forceForeground: args.foreground === true,
    preemptionPolicy: cfg.preemptionPolicy,
  })
  const post = await buildPostChecks(cfg, 'scroll', vRaw, snap, postOpts, { autoEnabled: false, regionProbe })
  return settleAction('scroll', vRaw, {
    label: '滚动',
    key: dir,
    note,
    preNote: post.note,
    gateNote: gate.note,
    verbose: cfg.verboseReceipts === true,
    fields: post.fields,
  })
  } finally {
    if (regionProbe && !regionProbe.finished) await discardRegionProbe(regionProbe)
  }
}

/** 是否使用真实默认 transport（测试桩没有该导出 → 视为非真实，跳过真实探针）。 */
function realDriverTransport() {
  return typeof cuaApi.isRealDriverTransport === 'function' && cuaApi.isRealDriverTransport() === true
}

/** 私有拖拽异常前置路径的 CAS 恢复：只用精确 HWND；用户已切走/活动则跳过，绝不抢回。 */
async function restorePrivateForeground(session, hwnd, expectedTarget = null, { undoStolen = false } = {}) {
  if (hwnd === undefined || hwnd === null) return { ok: false, skipped: true }
  if (realDriverTransport()) {
    const act = await probeUserActivity()
    if (act?.ok !== true) return { ok: false, skipped: true, reason: 'foreground_unverified' }
    if (activityBlocksUser(act, { allowPassiveMove: true }) && !undoStolen) return { ok: false, skipped: true, preempted: true, reason: 'user_active' }
    if (expectedTarget !== null && Number(act.foregroundHwnd) !== Number(expectedTarget)) {
      return { ok: false, skipped: true, preempted: true, reason: 'foreground_preempted' }
    }
  }
  let pid = pidOfWindow(hwnd)
  if (!pid) {
    const list = await cuaCall('list_windows', {}).catch(() => null)
    if (list && Array.isArray(list.windows)) rememberWindows(list.windows)
    pid = pidOfWindow(hwnd)
  }
  if (!pid) return { ok: false, skipped: true, reason: 'unknown_pid' }
  const value = await cuaCall('bring_to_front', { session, pid, window_id: hwnd }, {
    noActivityGate: true, ...(undoStolen ? { skipPreSendGuard: true, undoStolen: true } : {}),
  }).catch(() => null)
  return { ok: Boolean(value) && !engineRefusal(value), skipped: false }
}

/** computer_drag —— 拖拽（坐标 = 窗口本地截图像素，与观察输出同空间） */
export async function drag(args, cfg) {
  const postOpts = preparePostOptions(args, cfg)
  validateSnapshotId(args.snapshot_id)
  const gate = freshnessGate(cfg)
  const { pid, windowId } = resolveWindow(cfg.ttlMs)
  const snap = getSnapshot()
  const requestedFromZoom = args.from_zoom === true
  let fromZoom = requestedFromZoom
  let localZoomMapped = false
  const relative = args.relative === true
  const rawCoords = [args.from_x, args.from_y, args.to_x, args.to_y]
  const coords = rawCoords.map(Number)
  if (rawCoords.some((v) => v === null || v === undefined) || !coords.every((v) => Number.isFinite(v))) {
    throw new Error('computer_drag: 需要有效的 from_x/from_y/to_x/to_y（有限数字）。')
  }
  if (fromZoom && relative) {
    throw new Error('[relative_from_zoom_conflict] relative 与 from_zoom 互斥：请二选一（relative=窗口千分比，from_zoom=zoom 图像素）。')
  }
  if (relative) {
    const frame = relativeFrame(snap)
    coords[0] = relativeToPixels(args.from_x, frame.width, 'from_x')
    coords[1] = relativeToPixels(args.from_y, frame.height, 'from_y')
    coords[2] = relativeToPixels(args.to_x, frame.width, 'to_x')
    coords[3] = relativeToPixels(args.to_y, frame.height, 'to_y')
  }
  if (fromZoom) {
    const z = getLastZoom(pid, windowId)
    if (!z) {
      throw new Error('[zoom_missing] 没有可用于当前窗口的 zoom 图：请先 screen_zoom(pid/window_id) 再拖拽；不要猜坐标。')
    }
    if (snap && z.at < snap.at) {
      throw new Error('[zoom_stale] 最近一次 zoom 早于当前观察：图可能已过期，请重新 screen_zoom 后再拖拽。')
    }
    // 0.87+ 本地裁剪 zoom：起终点由插件 1:1 映射到窗口截图坐标，按普通坐标拖拽派发。
    const a = mapLocalZoomPoint(z, coords[0], coords[1])
    const b = mapLocalZoomPoint(z, coords[2], coords[3])
    if (a && b) {
      coords[0] = a.x
      coords[1] = a.y
      coords[2] = b.x
      coords[3] = b.y
      fromZoom = false
      localZoomMapped = true
    }
  }
  let steps
  if (args.steps !== undefined) {
    const n = Number(args.steps)
    if (!Number.isInteger(n) || n < 1 || n > 200) {
      throw new Error('computer_drag: steps 必须是 1-200 的整数。')
    }
    steps = n
  }
  let durationMs
  if (args.duration_ms !== undefined) {
    const n = Number(args.duration_ms)
    if (!Number.isInteger(n) || n < 0 || n > 10000) {
      throw new Error('computer_drag: duration_ms 必须是 0-10000 的整数。')
    }
    durationMs = n
  }
  const modifiers = gestureModifiers(args.modifier)
  const BUTTONS = new Map([['left', 0], ['right', 1], ['middle', 2]])
  const buttonName = args.button === undefined || args.button === null ? 'left' : String(args.button).toLowerCase()
  if (!BUTTONS.has(buttonName)) {
    throw new Error('computer_drag: button 只接受 left/right/middle。')
  }
  let dwellMs = 0
  if (args.dwell_ms !== undefined) {
    const n = Number(args.dwell_ms)
    if (!Number.isInteger(n) || n < 0 || n > 2000) {
      throw new Error('computer_drag: dwell_ms 必须是 0-2000 的整数。')
    }
    dwellMs = n
  }
  // modifier/dwell 的引擎选择：
  // - dwell_ms 驱动没有对应参数 → 私有 helper；
  // - modifier 在 0.39+ 原生支持（foreground 下持有到 release）；未知版本/旧驱动/
  //   显式 dragEngine=private → 私有 helper（已知可靠）。
  const titleBar = fromZoom ? null : titleBarAt(snap, coords[0], coords[1])
  const titleBarNote = titleBar
    ? '（起点在标题栏：拖拽移动的是窗口本身，不是点击/落点证据；窗口原点已改变，请重新 screen_observe。）'
    : ''
  let caps = null
  if (modifiers.length > 0) caps = await cuaDriverCapabilities().catch(() => null)
  const nativeModifier = modifiers.length > 0
    && caps?.dragModifier === true && cfg.dragEngine !== 'private'
  const usePrivate = dwellMs > 0 || (modifiers.length > 0 && !nativeModifier)
  const regionProbe = postOpts.region
    ? await startRegionProbe(cfg, postOpts.region, { pid, windowId })
    : null
  try {

  if (usePrivate) {
    return await withRealInputLease('private-drag', async () => {
    if (fromZoom) {
      throw new Error('[private_drag_zoom_unsupported] 私有拖拽暂不支持 from_zoom（驱动的 zoom padding/scale 映射未复刻）：请先用 screen_zoom 观察，再用窗口截图坐标重发；本次未发送拖拽。')
    }
    if (needsInputGap(cfg, true)) {
      const gap = await inputGapGate(cfg, { pid, windowId }, '拖拽')
      if (gap) return gap
    }
    const org = snap?.screenOrigin
    const sw = Number(snap?.screenshotWidth)
    const sh = Number(snap?.screenshotHeight)
    const bw = Number(org?.width)
    const bh = Number(org?.height)
    if (!org || !(sw > 0) || !(sh > 0) || !(bw > 0) || !(bh > 0)) {
      throw new Error('[private_drag_no_frame] 私有拖拽需要窗口 screenOrigin 与截图尺寸：请先 screen_observe 目标窗口（native/ax 均可），不要用 query 只读视图。')
    }
    const scaleX = bw / sw
    const scaleY = bh / sh
    const fromX = Math.round(org.x + coords[0] * scaleX)
    const fromY = Math.round(org.y + coords[1] * scaleY)
    const toX = Math.round(org.x + coords[2] * scaleX)
    const toY = Math.round(org.y + coords[3] * scaleY)
    const timeoutMs = Math.min(30000, 5000 + (durationMs ?? 500) + (steps ?? 20) * 20 + dwellMs + 3000)
    // driver 的 bring_to_front 在 Windows 前台锁下比 helper 自己的
    // SetForegroundWindow 更可靠；先激活，复查活动/前台后 helper 只校验/执行，
    // 结束后由 helper 做 CAS 恢复（Node 不再无条件二次 bring_to_front 抢回）。
    const target = withSession({ pid, window_id: windowId })
    let previousFg = null
    let skipActivate = false
    if (realDriverTransport()) {
      const preGate = await foregroundActivityAdmission({
        targetHwnd: windowId, mode: 'explicit', label: '拖拽', userActiveMs: LONG_GESTURE_ACTIVE_MS,
        allowPassiveMove: false,
      })
      if (!preGate.ok) {
        return {
          ok: false, engine: 'private_sendinput', result: preGate.result,
          userPreempted: preGate.code === 'USER_ACTIVE',
        }
      }
    }
    try {
      const activated = await cuaCall('bring_to_front', target, { noActivityGate: true })
      if (activated && typeof activated === 'object') {
        const code = String(activated.code || '')
        if (code === 'USER_ACTIVE' || code === 'FOREGROUND_CONTENDED' || code === 'SECURE_DESKTOP' || code === 'ACTIVITY_UNAVAILABLE') {
          const msg = String(activated.message || activated.reason || `✗ [${code}] 用户活动/前台争用；本次未发送拖拽。`)
          return {
            ok: false, engine: 'private_sendinput', result: msg,
            userPreempted: code === 'USER_ACTIVE',
          }
        }
        if (activated.previous_fg_hwnd !== undefined && activated.previous_fg_hwnd !== null) {
          previousFg = activated.previous_fg_hwnd
        }
      }
    } catch (err) {
      if (err?.kind === 'timeout') throw err
      /* helper 会校验前台；生产 skipActivate 时不会自行抢焦点 */
    }
    let gateLastInputAt = 0
    let gateLastInputTick = 0
    if (realDriverTransport()) {
      const midGate = await foregroundActivityAdmission({
        targetHwnd: windowId, mode: 'explicit', label: '拖拽',
        userActiveMs: LONG_GESTURE_ACTIVE_MS, settleMs: ACTIVITY_SETTLE_MS, allowPassiveMove: false,
      })
      if (!midGate.ok) {
        const undo = (previousFg !== null && Number(previousFg) !== Number(windowId))
          ? await restorePrivateForeground(target.session, previousFg, windowId, { undoStolen: true }).catch(() => null)
          : null
        return {
          ok: false, engine: 'private_sendinput', result: midGate.result,
          userPreempted: midGate.code === 'USER_ACTIVE',
          foregroundRestored: Boolean(undo?.ok),
        }
      }
      const fg = midGate.activity?.foregroundHwnd ?? null
      if (Number(fg) !== Number(windowId)) {
        const undo = (previousFg !== null && Number(previousFg) !== Number(windowId))
          ? await restorePrivateForeground(target.session, previousFg, windowId, { undoStolen: true }).catch(() => null)
          : null
        return {
          ok: false, engine: 'private_sendinput', userPreempted: true,
          foregroundRestored: Boolean(undo?.ok),
          result: `✗ [FOREGROUND_PREEMPTED] 目标窗口不再是前台（当前前台 hwnd=${fg ?? 'unknown'}）；前台已被用户/其他程序切换，本次未发送拖拽。${undo?.ok ? '已按 CAS 还原之前的原前台。' : '未恢复旧前台。'}请先 screen_observe 确认，不要重复。`,
        }
      }
      gateLastInputAt = Number(midGate.activity?.lastInputAt) || 0
      gateLastInputTick = Number(midGate.activity?.lastInputTickMs) || 0
      skipActivate = true
    }
    let result
    try {
      result = await withOwnInjection(() => privateDrag({
        hwnd: windowId,
        pid,
        fromX, fromY, toX, toY,
        steps: steps ?? 20,
        durationMs: durationMs ?? 500,
        dwellMs,
        button: BUTTONS.get(buttonName),
        modifier: modifiers,
        skipActivate,
        previousFg: previousFg !== null ? Number(previousFg) : 0,
        gateLastInputAt,
        gateLastInputTick,
        minIdleMs: LONG_GESTURE_ACTIVE_MS,
      }, { timeoutMs }))
    } catch (err) {
      if (previousFg !== null) await restorePrivateForeground(target.session, previousFg, windowId)
      const errCode = String(err?.code || '')
      if (errCode === 'private_drag_unavailable') {
        return {
          ok: false,
          engine: 'private_sendinput',
          result: `拖拽未发送：私有 helper 不可用（${String(err?.message || err).slice(0, 200)}）。本次未注入输入；请检查 PowerShell/helper 后重试，不要重复旧手势。`,
        }
      }
      markInputCleanupSuspect({
        source: 'privateDrag',
        code: errCode || 'helper_error',
        reason: String(err?.message || err).slice(0, 160),
        target: { pid, windowId },
      })
      return {
        ok: false,
        engine: 'private_sendinput',
        result: `拖拽结果未知：私有 helper 异常/超时（${String(err?.message || err).slice(0, 200)}）。手势可能已部分注入；请先 screen_observe 并检查桌面按键/鼠标状态，不要重复旧手势；后续输入已锁存，确认恢复后执行 computer_stop → computer_resume。`,
      }
    }
    if (!result?.ok) {
      const code = String(result?.code || 'private_drag_failed')
      const detail = String(result?.detail || '').slice(0, 200)
      const stuck = Boolean(result?.stuckButton) || Boolean(String(result?.stuckModifiers || '').trim())
      const preempted = result?.foregroundPreempted === true
      const restoreFailed = result?.foregroundRestored === false && !preempted
      const cleanupFailed = result?.cleanupOk === false
      const preflight = ['bad_window', 'bad_virtual_desk', 'foreground_unavailable', 'user_active'].includes(code)
      const suspect = !preflight || stuck || restoreFailed || cleanupFailed
      if (suspect) {
        markInputCleanupSuspect({
          source: 'privateDrag',
          code,
          reason: [detail, stuck ? 'stuck=true' : '', restoreFailed ? 'foreground_restore_failed' : '',
            cleanupFailed ? 'cleanup_unconfirmed' : ''].filter(Boolean).join('; '),
          target: { pid, windowId },
        })
      }
      let advice = '本次可能未发送拖拽；先 screen_observe 核对界面，不要盲目重复。'
      if (code === 'user_active') {
        advice = '用户正在使用键盘/鼠标；本次拖拽未发送，请等待用户停止操作后重新观察，不要连续重试。'
      } else if (code === 'foreground_unavailable') {
        advice = '目标未成为前台；先 computer_activate(pid,window_id) 再重试一次（本次未发送拖拽）。'
      } else if (code === 'sendinput_blocked' || code === 'exception') {
        advice = 'SendInput 可能已部分执行或被 UIPI/前台锁阻止；检查目标完整性/前台与桌面按键状态，本次不要重复同一手势。'
      } else if (code === 'bad_window' || code === 'bad_virtual_desk') {
        advice = '窗口或虚拟桌面坐标无效；重新 observe 目标窗口后再试。'
      }
      const preemptNote = preempted ? '；前台已被用户/其他程序切换，未恢复旧前台（已让出）' : ''
      const suffix = suspect
        ? '；后续输入已锁存，请检查桌面状态后执行 computer_stop → computer_resume。'
        : ''
      return {
        ok: false,
        engine: 'private_sendinput',
        result: `${preflight ? '拖拽未发送' : '拖拽结果未确认'}：私有 SendInput 失败（${code}${detail ? `：${detail}` : ''}）。${advice}${preemptNote}${suffix}`,
        ...((preempted || code === 'user_active') ? { userPreempted: true } : {}),
      }
    }
    const stuck = Boolean(result.stuckButton) || Boolean(String(result.stuckModifiers || '').trim())
    const preempted = result.foregroundPreempted === true
    const restoreFailed = result.foregroundRestored === false && !preempted
    const cleanupFailed = result.cleanupOk === false
    if (stuck || restoreFailed || cleanupFailed) {
      markInputCleanupSuspect({
        source: 'privateDrag',
        code: stuck ? 'stuck_input' : (cleanupFailed ? 'cleanup_unconfirmed' : 'foreground_restore_failed'),
        reason: [stuck ? 'stuck=true' : '', restoreFailed ? 'foreground_restore_failed' : '',
          cleanupFailed ? 'cleanup_unconfirmed' : ''].filter(Boolean).join('; '),
        target: { pid, windowId },
      })
    }
    const restoreNote = preempted
      ? '；前台已被用户/其他程序切换，未恢复旧前台（已让出）'
      : (restoreFailed ? '；原前台未恢复，请检查' : '')
    const stuckNote = stuck || cleanupFailed
      ? '；检测到仍未释放的按钮/修饰键或清理未确认，后续输入已锁存，请检查键盘状态后执行 computer_stop → computer_resume'
      : ''
    const modNote = modifiers.length > 0 ? `modifier=${modifiers.join('+')}` : '无 modifier（dwell_ms 私有路径）'
    const pv = {
      ok: true, effect: 'unverifiable', delivery: { mode: 'foreground' }, route: 'private_sendinput',
      ...(preempted ? { user_preempted: true } : {}),
    }
    attachContention(pv, {
      userPreempted: preempted,
      foregroundPreempted: preempted,
      foregroundBefore: Number.isFinite(Number(result.foregroundBefore)) ? Number(result.foregroundBefore) : (previousFg ?? null),
      foregroundAfter: Number.isFinite(Number(result.foregroundAfter)) ? Number(result.foregroundAfter) : null,
      realPointerMoved: Number(result.sent ?? 0) > 0,
    })
    const post = await buildPostChecks(cfg, 'drag', pv, snap, postOpts, { autoEnabled: false, regionProbe })
    const out = settleAction('drag', pv, {
      label: '拖拽',
      key: `${modifiers.join('+')}${dwellMs ? `+dwell${dwellMs}` : ''}`,
      note: `（私有 SendInput 拖拽：${modNote}；已前置目标并执行一次，${result.sent ?? 0} 个输入事件${restoreNote}${stuckNote}）`,
      preNote: titleBarNote + '（私有拖拽是原子手势：修饰键持有到 drop；不要重复同一手势，先 screen_observe 验证结果。）' + post.note,
      gateNote: gate.note,
      verbose: cfg.verboseReceipts === true,
      fields: post.fields,
    })
    // 标题栏拖动改变了窗口屏幕原点：旧快照的 screenOrigin 已失效，强制重新观察。
    if (titleBar && out.ok) clearSnapshot()
    return { ...out, engine: 'private_sendinput' }
    })
  }

  if (!caps) caps = await cuaDriverCapabilities().catch(() => null)
  const cap = await ensurePointerCapture(caps, pid, windowId, snap, { fromZoom })
  if (cap?.error) {
    throw new Error(`[pointer_capture_missing] 0.52+ 的像素拖拽需要窗口截图上下文，但预取失败：${cap.error}。本次未发送拖拽；请先 screen_observe(mode="native") 或改用私有拖拽。`)
  }

  const payload = withSession({
    pid,
    window_id: windowId,
    from_x: coords[0],
    from_y: coords[1],
    to_x: coords[2],
    to_y: coords[3],
  })
  if (fromZoom) payload.from_zoom = true
  if (steps !== undefined) payload.steps = steps
  if (durationMs !== undefined) payload.duration_ms = durationMs
  if (buttonName !== 'left') payload.button = buttonName
  if (nativeModifier) payload.modifier = modifiers
  if (needsInputGap(cfg, args.foreground === true || nativeModifier)) {
    const gap = await inputGapGate(cfg, { pid, windowId }, '拖拽')
    if (gap) return gap
  }
  const { value: vRaw, note } = await cuaDeliver('drag', payload, cfg.deliveryMode, {
    // modifier drag 必须有 OS 修饰键状态：强制前台（preflight 单次，不会拖两遍）。
    forceForeground: args.foreground === true || nativeModifier,
    preemptionPolicy: cfg.preemptionPolicy,
  })
  const nativeNote = nativeModifier
    ? (deliveryFailure(vRaw)
      ? '（原生 modifier 拖拽未送达；本次未自动回退私有 helper，可把 dragEngine 设为 private 后重试一次。）'
      : `（原生 modifier 拖拽：${modifiers.join('+')} 由驱动持有到 drop。）`)
    : ''
  const post = await buildPostChecks(cfg, 'drag', vRaw, snap, postOpts, { autoEnabled: false, regionProbe })
  const out = settleAction('drag', vRaw, {
    label: '拖拽',
    note,
    preNote: titleBarNote + (requestedFromZoom
      ? (localZoomMapped
        ? '（from_zoom 图内坐标：起终点由插件本地裁剪 1:1 映射为窗口截图坐标）'
        : '（from_zoom 图内坐标：起终点由驱动映射）')
      : '') + nativeNote + post.note,
    gateNote: gate.note,
    verbose: cfg.verboseReceipts === true,
    fields: post.fields,
  })
  if (titleBar && out.ok) clearSnapshot()
  return { ...out, engine: 'driver_native' }
  } finally {
    if (regionProbe && !regionProbe.finished) await discardRegionProbe(regionProbe)
  }
}

/** computer_set_value —— 直接设值（UIA ValuePattern；展开态工具） */
export async function setValue(args, cfg) {
  if (args.value === undefined || args.value === null) throw new Error('computer_set_value: 缺少 value 参数。')
  const postOpts = preparePostOptions(args, cfg)
  validateSnapshotId(args.snapshot_id)
  const gate = freshnessGate(cfg)
  const { pid, token, windowId, role, label } = resolveToken(Number(args.element), cfg.ttlMs)
  const snap = getSnapshot()
  const echo = describeClickTarget(snap, { element: Number(args.element) })
  // 回执必须显示“动作后的目标值”。describeClickTarget 读的是动作前快照，只显示旧值；
  // 旧实现让 t05 r2 / t19 r2 又 observe 一次确认，白付 3–5s。
  const shownValue = String(args.value).replace(/\s+/g, ' ').slice(0, 80)
  const valueNote = /密码|password|passwd|passcode/i.test(`${label || ''}\n${role || ''}`)
    ? '（新值已隐藏）'
    : `（新值="${shownValue}"）`
  const payload = withSession({ pid, window_id: windowId, element_token: token, value: String(args.value) })
  const regionProbe = postOpts.region
    ? await startRegionProbe(cfg, postOpts.region, { pid, windowId })
    : null
  try {
  const vRaw = await cuaCall('set_value', payload)
  const post = await buildPostChecks(cfg, 'set_value', vRaw, snap, postOpts, {
    autoEnabled: false,
    regionProbe,
    inputParams: {
      expected: String(args.value),
      elementIndex: Number(args.element),
      elementRole: role,
      elementLabel: label,
      exact: true,
    },
  })
  return settleAction('set_value', vRaw, {
    label: '设值',
    note: '',
    preNote: (echo ? `（目标 ${echo}）` : '') + valueNote + post.note,
    gateNote: gate.note,
    inputKind: 'set_value',
    refusalNote: '。SetValue 不被 Web/自绘控件采纳时，改用 computer_type(element=编号) 或点击后输入。',
    verbose: cfg.verboseReceipts === true,
    fields: post.fields,
  })
  } finally {
    if (regionProbe && !regionProbe.finished) await discardRegionProbe(regionProbe)
  }
}

/** computer_wait —— 本地等待（不调引擎） */
export async function wait(args) {
  const ms = Math.max(0, Math.min(Number(args.ms) || 1000, 60000))
  await new Promise((r) => setTimeout(r, ms))
  return { ok: true, result: `已等待 ${ms}ms。` }
}

/** app_list —— 列出应用（紧凑格式：一行一应用，超限截断） */
export async function listApps() {
  const value = await cuaCall('list_apps')
  const apps = (value.apps || []).filter((a) => a.running)
  const CAP = 20
  const shown = apps.slice(0, CAP)
  const lines = shown.map((a) => {
    const win = a.windows && a.windows.length > 0 ? ` ×${a.windows.length}` : ''
    return `${a.name}${win} pid=${a.pid}${a.active ? ' ★' : ''}`
  })
  const more = apps.length > CAP ? `\n（其余 ${apps.length - CAP} 个未列出；可直接用 window=<pid|标题子串> 指定目标）` : ''
  const result = `运行中应用 ${apps.length} 个：\n${lines.join('\n')}${more}`
  return { ok: true, result, apps: apps.map((a) => ({ name: a.name, pid: a.pid, active: a.active })) }
}

/** computer_activate —— 显式激活已存在窗口（driver bring_to_front；不恢复原前台）。 */
export async function activate(args, cfg = {}) {
  const windowId = Number(args.window_id)
  if (!Number.isFinite(windowId) || windowId <= 0) {
    throw new Error('computer_activate: 需要有效的 window_id（screen_observe 或 app_list 输出）。')
  }
  let pid = Number(args.pid)
  if (!Number.isFinite(pid) || pid <= 0) pid = pidOfWindow(windowId)
  if (!pid) {
    // windowMap 只缓存最近一次 list_windows；新窗口/清理后可能未知，补一次再查。
    const list = await cuaCall('list_windows', {}).catch(() => null)
    if (list && Array.isArray(list.windows)) rememberWindows(list.windows)
    pid = pidOfWindow(windowId)
  }
  if (!pid) {
    return {
      ok: false,
      result: `未找到 window_id=${windowId} 的 pid：请先 screen_observe 或 app_list 重新获取窗口 id。`,
      window_id: windowId,
      pid: null,
    }
  }
  let value
  if (needsInputGap(cfg, true)) {
    const gap = await inputGapGate(cfg, { pid, windowId }, '激活')
    if (gap) return gap
  }
  try {
    value = await cuaCall('bring_to_front', withSession({ pid, window_id: windowId }))
  } catch (e) {
    // 超时 = 结果未知，不是“引擎拒绝”；交给 wrap 出 timeoutReceipt。
    if (e?.kind === 'timeout') throw e
    // 真实输入租约等待失败/代次中止：保留结构化错误（not_sent/reobserve），不伪装成引擎拒绝。
    if (e?.code === 'INPUT_LEASE_BUSY' || e?.code === 'INPUT_LEASE_ABORTED') throw e
    value = { error: String(e?.message || e) }
  }
  const refusal = engineRefusal(value)
  if (refusal) {
    const code = value && typeof value === 'object' ? String(value.code || '') : ''
    if (code === 'USER_ACTIVE' || code === 'FOREGROUND_CONTENDED' || code === 'SECURE_DESKTOP' || code === 'ACTIVITY_UNAVAILABLE') {
      const msg = String(value.message || value.reason || `✗ [${code}] 用户活动/前台争用；本次未激活窗口，已让出。`)
      return {
        ok: false,
        result: msg.includes('未激活') ? msg : `${msg}；本次未激活窗口。`,
        window_id: windowId,
        pid,
        userPreempted: code === 'USER_ACTIVE',
      }
    }
    return { ok: false, result: `激活窗口被引擎拒绝：${refusal}`, window_id: windowId, pid }
  }
  const unverified = isUnverified(value)
  const prev = value && typeof value === 'object' && value.previous_fg_hwnd !== undefined
    ? `；原前台 hwnd=${value.previous_fg_hwnd}`
    : ''
  return {
    ok: true,
    result: `已激活窗口 window_id=${windowId} pid=${pid}${unverified ? '（驱动未验证）' : ''}${prev}`,
    window_id: windowId,
    pid,
  }
}

/** app_launch —— 启动应用（后台），可选前置。同时透传可用身份字段，保证策略可匹配。 */
export async function launchApp(args, cfg = {}) {
  if (!args.name && !args.bundle_id && !args.launch_path) {
    throw new Error('app_launch: 需要 name（应用名）、bundle_id 或 launch_path。')
  }
  return await withRealInputLease('app-launch', async () => {
  // 启动 GUI 应用可能激活新窗口/改变前台；真实驱动路径先做活动准入并持有真实输入租约，避免在用户输入时打断。
  if (realDriverTransport()) {
    const launchGate = await foregroundActivityAdmission({ mode: 'explicit', label: '启动应用' })
    if (!launchGate.ok) {
      return { ok: false, result: launchGate.result, pid: null, window_id: null }
    }
  }
  const payload = {}
  if (args.name) payload.name = String(args.name)
  if (args.bundle_id) payload.bundle_id = String(args.bundle_id)
  if (args.launch_path) payload.launch_path = String(args.launch_path)
  if (args.creates_new_instance) payload.creates_new_instance = true
  const launched = await cuaCall('launch_app', payload)
  const launchRefusal = engineRefusal(launched)
  if (launchRefusal) {
    return { ok: false, result: `应用启动失败：${launchRefusal}`, pid: null, window_id: null }
  }
  if (launched && typeof launched === 'object' && launched.running === false) {
    return {
      ok: false,
      result: `应用启动未确认：驱动返回 running=false（${JSON.stringify(launched).slice(0, 240)}）`,
      pid: launched.pid ?? null,
      window_id: null,
    }
  }

  const pid = launched?.pid ?? null
  const wins = Array.isArray(launched?.windows) ? launched.windows : []
  const mainWin = wins.find((w) => w && w.window_id
    && w.is_on_screen !== false && w.minimized !== true)
    || wins.find((w) => w && w.window_id)
    || null
  const windowId = mainWin ? Number(mainWin.window_id) : null
  let frontNote = ''
  if (args.bring_to_front && pid) {
    if (needsInputGap(cfg, true) && windowId) {
      const gap = await inputGapGate(cfg, { pid, windowId }, '前置')
      if (gap) {
        frontNote = `；启动成功，但前置未执行：${gap.result.replace(/^✗\s*/, '')}`
        const detail = typeof launched === 'string' ? launched : JSON.stringify(launched).slice(0, 600)
        return {
          ok: true,
          result: `应用已启动${pid ? `（pid=${pid} window_id=${windowId}）` : ''}${frontNote}：${detail}`,
          pid,
          window_id: windowId,
        }
      }
    }
    // 优先前置可见主窗；只带 pid 时驱动会选 pid 的第一个可见顶层窗口，
    // 单进程多窗口（Notepad 主窗/另存为同 pid）可能选错。
    const frontPayload = { pid, ...(windowId ? { window_id: windowId } : {}) }
    const front = await cuaCall('bring_to_front', frontPayload).catch((e) => ({ error: String(e?.message || e) }))
    const refusal = engineRefusal(front)
    const frontCode = front && typeof front === 'object' ? String(front.code || '') : ''
    if (refusal) {
      if (frontCode === 'USER_ACTIVE' || frontCode === 'FOREGROUND_CONTENDED' || frontCode === 'SECURE_DESKTOP' || frontCode === 'ACTIVITY_UNAVAILABLE') {
        const msg = String(front.message || front.reason || `[${frontCode}] 用户活动/前台争用，前置已让出`)
        frontNote = `；启动成功，但前置已让出（${msg.replace(/^✗\s*/, '')}）`
      } else {
        frontNote = `；启动成功，但前置未确认：${refusal}`
      }
    } else if (isUnverified(front) || (front && typeof front === 'object' && front.effect === 'unverifiable')) {
      frontNote = '；启动成功，但前置未确认（驱动未验证）'
    } else if (front && typeof front === 'object' && front.effect !== 'confirmed') {
      frontNote = `；启动成功，但前置未确认：${JSON.stringify(front).slice(0, 160)}`
    } else {
      frontNote = windowId ? '；已前置' : '；已前置（驱动按 pid 选择窗口）'
    }
  }

  const detail = typeof launched === 'string' ? launched : JSON.stringify(launched).slice(0, 600)
  return {
    // 启动本身成功就是成功；前置是可选步骤，失败只写注记（不再让模型误判为启动失败而重复启动）。
    ok: true,
    result: `应用已启动${pid ? `（pid=${pid}${windowId ? ` window_id=${windowId}` : ''}）` : ''}${frontNote}：${detail}`,
    pid,
    window_id: windowId,
  }
  })
}
