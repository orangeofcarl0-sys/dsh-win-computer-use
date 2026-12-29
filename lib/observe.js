/**
 * observe.js —— screen_observe 工具实现（含原生视觉 Mode C / 观察者 Mode D）。
 *
 * 流程：list_windows 取窗口 → 选目标 → get_window_state 取 AX 树
 * → 精简为"编号 + 角色 + 标签 + 中心坐标"行 → 缓存快照。
 *
 * 坐标语义（cua-driver 0.21+ 实测）：所有动作坐标 = "窗口本地截图像素"，
 * 与 get_window_state 返回的截图 PNG 同一空间（左上原点）。因此：
 *   - 元素编号模式 → element_token（AX 路径，无需坐标）
 *   - x/y 坐标模式 → 直接透传截图像素，不做 ×2 / 窗口偏移换算
 *
 * 三种观察模式：
 *   - ax（默认）：只取 AX 树，零视觉 token 成本。
 *   - vision：DeepSeek 视觉观察者（ctx.llm → deepseek-flash，
 *     可配置 visionProvider/visionModel）结构化描述截图；模型不可用时回退 GLM。
 *   - native：截图经 attachments 持久化后以图片块("原生直读")返回 ——
 *     主对话模型（需支持 image 输入）直接看图，零外部 API。
 *   自动降级：AX 树为空（游戏/Canvas/Electron 不可解析）时，
 *   优先 native（route 支持 image）→ vision（有观察模型/GLM key）→ ax。
 */
import { withSession, cuaCall, cuaDriverCapabilities } from './cua.js'
import { createHash } from 'node:crypto'
import { clearSnapshot, getSnapshot, setSnapshot, isConsumed, isFresh, clearInputUnconfirmed, noteScreenshotSize } from './snapshot.js'
import { ensureCaptureContext } from './capture.js'
import { rememberWindows } from './windowMap.js'
import { saveImageAttachment } from './attach.js'
import { isActionableRole } from './roles.js'
import { menuStateOf } from './menu.js'
import { scanPasswordsCached, ensurePasswordScanReady, hasFreshPasswordScanCache, markElementsFromScan, IS_WINDOWS } from './passwordScan.js'
import { scanNativeDialog, IS_WINDOWS as NATIVE_DIALOGS_WINDOWS } from './nativeDialogs.js'
import {
  currentRuntime, currentGeneration, generationInfo, readDriverAccessCache, writeDriverAccessCache,
  getDriverAccessPending, setDriverAccessPending, clearDriverAccessPending, driverAccessGenerationValue,
  driverAccessBackoffActive, noteDriverAccessFailure,
  recordFastMetric, consumeActionPendingObserve,
} from './runtimeState.js'
import { scopeLookup } from './request-scope.js'
import { frameHashOf, frameKey, shouldSkipFrame, rememberFrame, withFrameMeta } from './observe/frames.js'
import { cropPng, readPngHeader } from './observe/png.js'
import { getWindowFrameInfo } from './windowsFrame.js'
import { recognizePngBase64 } from './visual/ocr.js'
import { pixelAnnotate } from './visual/pixel.js'

/** 应用身份缓存：list_apps 比 list_windows 贵，按 pid 缓存 3s（per-Agent RuntimeState）。 */
const APP_IDENTITY_TTL_MS = 3000
const APP_IDENTITY_CACHE_MAX = 64
// Fast Mode 2.0：fastMode=balanced 下的小树与大 AX 树都默认 smart 紧凑索引（opt-in）；
// 按估算文本预算决定展示数量，完整可交互树仍写入快照，query 可本地扩展并保留动作快照。
const FAST_SMART_BUDGET_CHARS = 4200
const FAST_SMART_MIN_NODES = 32
const FAST_SMART_MAX_NODES = 200

function fastSmartBudget(elements) {
  let chars = 0
  let count = 0
  for (const e of elements) {
    const role = shortRole(e.role)
    const rawLabel = String(labelOfElement(e) || '').split('\n')[0]
    const label = safeStr(rawLabel, 48)
    const value = e?.is_password || SECRET_ROLES.has(String(e?.role || '')) ? '' : safeStr(displayValue(e), 32)
    const coords = e?.frame ? 10 : 0
    const est = role.length + label.length + value.length + 12 + coords
    if (count >= FAST_SMART_MIN_NODES && chars + est > FAST_SMART_BUDGET_CHARS) break
    chars += est
    count++
    if (count >= FAST_SMART_MAX_NODES) break
  }
  return Math.max(1, count)
}

function identityEntryNeeded(entry) {
  const s = String(entry || '').trim()
  return /^(aumid|path):/i.test(s) || /[\\/]/.test(s) || /\.exe$/i.test(s)
}

function identityListsNeed(cfg) {
  const lists = [cfg?.allowedApps, cfg?.autonomy?.blockedApps, cfg?.autonomy?.sensitiveApps]
  return lists.some((list) => Array.isArray(list) && list.some(identityEntryNeeded))
}

async function appIdentityForPid(pid) {
  const key = Number(pid)
  if (!Number.isInteger(key) || key <= 0) return null
  const now = Date.now()
  const cache = currentRuntime().appIdentityCache
  const hit = cache.get(key)
  if (hit && now - hit.at <= APP_IDENTITY_TTL_MS) return hit.value
  const value = await scopeLookup('apps', () => cuaCall('list_apps')).catch(() => null)
  const app = (Array.isArray(value?.apps) ? value.apps : [])
    .find((a) => Number(a?.pid) === key && a?.running !== false)
  const record = app
    ? {
      bundleId: typeof app.bundle_id === 'string' ? app.bundle_id : '',
      launchPath: typeof app.launch_path === 'string' ? app.launch_path : '',
    }
    : null
  cache.set(key, { at: now, value: record })
  if (cache.size > APP_IDENTITY_CACHE_MAX) {
    cache.delete(cache.keys().next().value)
  }
  return record
}

/** 仅当名单里出现 aumid:/path:/可执行路径项时才为快照补身份，避免每次观察多一次驱动调用。 */
async function identityPatchFor(target, cfg) {
  if (!identityListsNeed(cfg)) return null
  const record = await appIdentityForPid(target?.pid)
  if (!record) return null
  return {
    ...(record.bundleId ? { bundleId: record.bundleId } : {}),
    ...(record.launchPath ? { launchPath: record.launchPath } : {}),
  }
}
import {
  deepseekVisionDescribe,
  glmVisionDescribe,
  glmVisionConfigured,
  routeImageCapable,
} from './vision.js'

import {
  shortRole, safeStr, screenOriginOf, isActionable, VALUE_ROLES, SECRET_ROLES, DOCUMENT_ROLES,
  isDocumentRole, labelOfElement, displayValue, centerOf, localCenterOf, localRectOf, renderLine,
  visionQuestion, buf, accessNote, safeRectsFor, insideRect, redactOcrLines,
} from './observe/format.js'
import {
  pickObserveTarget, sameSnapshotWindow, keptSnapshotNote, isAgentOverlayWindow,
  normalizeWindowText, foregroundHint, shellSkipNote, rankWindows,
} from './observe/target.js'
import { diffObserve, dedupEvaluate, dedupReset, dedupStateSize, clearAppIdentityCache } from './observe/diff.js'
import { mapElementsForModel, renderObserveText, renderDetailLines, renderSmartLine } from './observe/render.js'

export { isDocumentRole, dedupEvaluate, dedupReset, dedupStateSize, clearAppIdentityCache }

/** AX role 中值得展示的精简角色名（太长会刷爆上下文）。键含 macOS AX 与 Windows UIA 两种命名。 */
/**
 * 自动提权（观测侧，0.4.0 起常开）：
 *   - 窗口级观测失败 → 桌面级采集兜底（视觉仅读，坐标系=桌面像素）；
 *   - AX 树为空 → 标注 visualOnly；
 *   - 观测结果附驱动权限面（check_permissions 只读探测）。
 * 0.4.0 起：能力常开，不再受 permissionMode 开关控制（该配置已删除）。
 */

/**
 * 权限面缓存：check_permissions 在驱动侧约 2s/次，而权限在会话内几乎不变。
 * 30s TTL 进程级共享（见 runtimeState.js）并合并在途探测；apply/dispose/测试 transport
 * 切换会换代清除。失败返回 null 且不写缓存，下次调用可重试。
 */
export async function driverAccess() {
  const cached = readDriverAccessCache()
  if (cached) return cached.value
  if (driverAccessBackoffActive()) return null
  const pending = getDriverAccessPending()
  if (pending) return pending
  const gen = driverAccessGenerationValue()
  const probe = (async () => {
    try {
      // 信息性权限面：0.87 实测 check_permissions 约 1.1–1.8s；原 2s 超时在串行 MCP 下
      // 经常超时并重置 child（每次 observe 都重排一次），放宽到 6s 并失败退避 15s。
      const v = await cuaCall('check_permissions', {}, { timeoutMs: 6000, noResetOnTimeout: true })
      if (!v || typeof v !== 'object') {
        if (gen === driverAccessGenerationValue()) noteDriverAccessFailure()
        return null
      }
      const value = {
        elevated: Boolean(v.elevated),
        integrityLevel: typeof v.integrity_level === 'string' ? v.integrity_level : null,
        uia: Boolean(v.uia),
        postMessage: Boolean(v.post_message),
      }
      if (gen === driverAccessGenerationValue()) writeDriverAccessCache(value)
      return value
    } catch {
      if (gen === driverAccessGenerationValue()) noteDriverAccessFailure()
      return null
    }
  })()
  setDriverAccessPending(probe)
  probe.then(() => clearDriverAccessPending(probe), () => clearDriverAccessPending(probe))
  return probe
}

/** 只读缓存权限面：观察/截图主路径不主动调用 check_permissions（0.87 daemon 上该调用可耗 1–14s 且占用串行队列）。 */
export function cachedDriverAccess() {
  const cached = readDriverAccessCache()
  return cached ? cached.value : null
}

/**
 * 桌面级兜底观测（常开）：get_desktop_state 全屏视觉采集。
 * 注意：坐标系=桌面像素，与窗口级动作契约不同——此结果纯信息，明确不可直接用于
 * computer_click(x=,y=)（那是窗口本地截图像素）。成功返回 ok:true（无 image 时也返回
 * 文本信息），再次失败则抛原错误，由 wrap 统一兜底。
 */
async function desktopFallback(ctx, cfg, exec, target, reason, access) {
  const ds = await cuaCall('get_desktop_state', {})
  const w = ds?.screenshot_width || 0
  const h = ds?.screenshot_height || 0
  const b64 = ds?.screenshot_png_b64
  let image = null
  let imageHash = null
  if (b64) {
    try {
      const attachments = ctx?.get?.('attachments')
      if (attachments) {
        const bytes = buf(b64)
        imageHash = frameHashOf(bytes)
        const saved = await saveImageAttachment(attachments, {
          data: bytes,
          mediaType: ds.screenshot_mime_type === 'image/jpeg' ? 'image/jpeg' : 'image/png',
          name: 'screen-desktop-fallback.png',
        }, { width: w, height: h })
        image = withFrameMeta(saved, { hash: imageHash, capturedWidth: w, capturedHeight: h })
      }
    } catch { /* 图片不可直读时不阻塞信息文本 */ }
  }
  const scope = target ? `（目标 ${target.app_name || target.pid || '?'} / ${target.window_id || '?'}）` : ''
  const result =
    `[观测降级] 窗口级观测被权限/引擎拒绝，已自动降级为桌面级采集${scope}：${reason}\n` +
    `桌面 ${w}×${h}px，坐标系=显示器像素。注意：本截图仅供阅读界面内容，` +
    `computer_click/scroll/drag 坐标仍指窗口本地截图像素——如需操作请重试 screen_observe（或对普通窗口观测）。` +
    (accessNote(access))
  return {
    ok: true,
    result,
    window: target ? {
      pid: target.pid, windowId: target.window_id,
      app: safeStr(target.app_name || '', 60), title: safeStr(target.title || '', 80),
    } : null,
    elementCount: 0,
    mode: 'desktop-visual',
    elements: [],
    visualOnly: true,
    driverAccess: access,
    ...(imageHash ? { imageHash } : {}),
    image,
  }
}

/** 原生 Win32 对话框后端的合成元素（frame=屏幕物理像素；screenshot_frame=窗口截图空间）。 */
function nativeDialogElements(target, dialog) {
  const origin = screenOriginOf(target)
  return (dialog.buttons || []).map((b, i) => {
    const r = b.rect || { x: 0, y: 0, w: 0, h: 0 }
    const frame = { x: r.x, y: r.y, w: r.w, h: r.h }
    const screenshotFrame = origin
      ? { x: r.x - origin.x, y: r.y - origin.y, w: r.w, h: r.h }
      : null
    return {
      element_index: i,
      element_token: `native:${target.window_id}:${b.id}:${i}`,
      role: 'Button',
      label: b.label || '',
      value: '',
      frame,
      ...(screenshotFrame ? { screenshot_frame: screenshotFrame } : {}),
      enabled: b.enabled !== false,
      visible: b.visible !== false,
      is_password: false,
      native_control: {
        id: b.id,
        className: b.className || '',
        label: b.label || '',
        enabled: b.enabled !== false,
        visible: b.visible !== false,
      },
    }
  })
}

function nativeDialogState(target, dialog, elements) {
  return {
    pid: target.pid,
    window_id: target.window_id,
    window_bounds: target.bounds || null,
    window_title: target.title || '',
    elements,
    element_count: elements.length,
    total_element_count: elements.length,
    returned_element_count: elements.length,
    snapshot_id: null,
    degraded_reason: null,
    screenshot_width: null,
    screenshot_height: null,
    backend: 'native-dialog',
    native_dialog: dialog,
  }
}

/**
 * 标准 Win32 模态对话框兜底：只在 UIA 树为空/失败且未要求截图时尝试。
 * 失败/非对话框/非模态/无按钮 → null，调用方继续原有降级链。
 */
async function nativeDialogFallback(target, cfg) {
  // 平台闸门取 nativeDialogs 自己的 IS_WINDOWS：测试/嵌入方可替换该模块整体行为。
  if (!NATIVE_DIALOGS_WINDOWS || cfg?.nativeDialogs === 'off') return null
  const dialog = await scanNativeDialog({ pid: target.pid, hwnd: target.window_id, timeoutMs: 2500 })
  if (!dialog || !dialog.modal || !Array.isArray(dialog.buttons) || dialog.buttons.length === 0) return null
  // 按钮 rect 与对话框 rect 都来自同一次 GetWindowRect；用对话框自己的 rect 作为
  // 坐标原点，避免 list_windows bounds 在 DPI/时序下与扫描结果不一致。
  if (dialog.rect && dialog.rect.w > 0 && dialog.rect.h > 0) {
    target.bounds = {
      x: dialog.rect.x,
      y: dialog.rect.y,
      width: dialog.rect.w,
      height: dialog.rect.h,
    }
  }
  const elements = nativeDialogElements(target, dialog)
  if (elements.length === 0) return null
  return { state: nativeDialogState(target, dialog, elements), rawElements: elements, nativeDialog: dialog }
}

/** screen_observe 主流程里 window 级 get_window_state 包装：失败时自动降级桌面级采集（常开）。 */
async function observeWindowState(ctx, cfg, exec, target, gwArgs, access, opts = {}) {
  try {
    return await cuaCall('get_window_state', gwArgs)
  } catch (err) {
    // 模态期间驱动/UIA 可能整体失败；先试标准 Win32 对话框后端，再降级桌面。
    if (opts.nativeDialogFallback) {
      const nd = await nativeDialogFallback(target, cfg)
      if (nd) return nd.state
    }
    return { __desktopFallback: await desktopFallback(ctx, cfg, exec, target, err.message, await access) }
  }
}

/**
 * 把 get_window_state 的截图提交到 attachments（原生直读 / 观察者都需要）。
 *
 * 注意：cua-driver 0.23.2 的 zoom 只能裁 ≤500px 宽的区域，并会自动加 padding/缩放，
 * 无法做“整窗紧凑图”。因此超限时不再假装 compact 成功，而是给可执行错误：
 * 改 ax/vision，或用 screen_zoom 指定区域。
 * @returns {Promise<{image:object, width:number, height:number}>} image 为装配好的附件块
 */
async function commitScreenshot(ctx, target, state, cfg, { dedupKey = null, forceImage = false } = {}) {
  const attachments = ctx?.get?.('attachments')
  if (!attachments) {
    throw new Error('当前环境未挂载 attachments 服务，无法持久化截图（原生视觉不可用）。')
  }
  const pngBuf = buf(state.screenshot_png_b64)
  const frameHash = frameHashOf(pngBuf)
  const widthCaptured = Number(state.screenshot_width) || 0
  const heightCaptured = Number(state.screenshot_height) || 0
  if (shouldSkipFrame(cfg, dedupKey, frameHash, forceImage)) {
    return {
      image: null, width: widthCaptured, height: heightCaptured,
      imageHash: frameHash, imageSkipped: true,
      capturedWidth: widthCaptured, capturedHeight: heightCaptured,
    }
  }
  const limits = attachments.imageLimits || {}
  const finiteLimit = (v) => {
    const n = Number(v)
    return Number.isFinite(n) && n > 0 ? n : Infinity
  }
  const maxBytes = finiteLimit(limits.maxImageBytes) === Infinity
    ? 5 * 1024 * 1024
    : finiteLimit(limits.maxImageBytes)
  const width = Number(state.screenshot_width) || 0
  const height = Number(state.screenshot_height) || 0
  // dsh 0.2.2 的附件限额不只有字节数：还限制单边尺寸与总像素。
  const tooLarge = pngBuf.byteLength > maxBytes
    || (width > 0 && width > finiteLimit(limits.maxImageDimension))
    || (height > 0 && height > finiteLimit(limits.maxImageDimension))
    || (width > 0 && height > 0 && width * height > finiteLimit(limits.maxImagePixels))

  if (cfg.nativeImage === 'compact' || (cfg.nativeImage !== 'full' && tooLarge)) {
    throw new Error(
      '紧凑截图不可用：cua-driver 0.23.2 的 zoom 不支持整窗缩放（请求区域宽上限 500px）。'
      + '请改用 mode=ax / mode=vision，或用 screen_zoom 指定 ≤500px 区域；不要重复同一请求。',
    )
  }

  const saved = await saveImageAttachment(attachments, {
    data: pngBuf,
    mediaType: state.screenshot_mime_type === 'image/jpeg' ? 'image/jpeg' : 'image/png',
    name: `screen-${target.pid}.png`,
  }, { width, height })
  const image = withFrameMeta(saved, { hash: frameHash, capturedWidth: width, capturedHeight: height })
  rememberFrame(dedupKey, frameHash)
  return {
    image, width, height,
    imageHash: frameHash, imageSkipped: false,
    capturedWidth: width, capturedHeight: height,
    deliveredWidth: Number(image.width) || width,
    deliveredHeight: Number(image.height) || height,
  }
}

/**
 * PTC screenshot：捕获整窗 PNG，返回程序可用 base64 + 模型附件。
 * 与 screen_observe(mode=native) 的区别是：显式要求 image 能力、不读 AX、
 * 并返回原始编码字节。capture-only 读取不替换 UIA index map。
 * @param {object} ctx
 * @param {{pid:number,window_id:number,title?:string,app_name?:string}} target
 * @param {object} cfg
 * @param {object} exec
 */
export async function captureWindowBytes(ctx, target, cfg, exec) {
  const capable = await routeImageCapable(ctx, exec)
  if (!capable) {
    throw new Error('[model_image_unsupported] PTC screenshot 需要当前模型路由声明 image 输入；请切换到视觉模型，或改用 getAccessibilityTree()。')
  }
  const attachments = ctx?.get?.('attachments')
  if (!attachments) {
    throw new Error('[attachments_unavailable] PTC screenshot 需要宿主 attachments 服务；当前组合未挂载。')
  }
  const state = await cuaCall('get_window_state', {
    pid: target.pid,
    window_id: target.window_id,
    include_screenshot: true,
    include_accessibility_tree: false,
  })
  if (!state?.screenshot_png_b64) {
    throw new Error('[screenshot_unavailable] 驱动没有返回窗口截图；请先确认窗口可见并重新 screenshot()。')
  }
  const { image, width, height } = await commitScreenshot(ctx, target, state, cfg)
  noteScreenshotSize(target.pid, target.window_id, width, height)
  const bounds = state.window?.bounds || state.window_bounds || null
  return {
    mimeType: state.screenshot_mime_type === 'image/jpeg' ? 'image/jpeg' : 'image/png',
    data: state.screenshot_png_b64,
    pixelWidth: Number(width) || 0,
    pixelHeight: Number(height) || 0,
    windowId: Number(target.window_id),
    bounds,
    coordinateSpace: 'screenshot-pixels',
    attachment: image,
  }
}

/** 观察者（Mode D）：DeepSeek 视觉模型描述，失败回退 GLM。 */
async function describeVision(ctx, cfg, state, target, exec, question) {
  const w = state.screenshot_width || 0
  const h = state.screenshot_height || 0
  const q = question || visionQuestion(w, h)
  // 1. 优先 DeepSeek 观察者（需 attachments 持久化 + llm 服务）
  const attachments = ctx?.get?.('attachments')
  const llm = ctx?.get?.('llm')
  if (llm && attachments) {
    try {
      const { image: shot } = await commitScreenshot(ctx, target, state, cfg)
      const text = await deepseekVisionDescribe(ctx, cfg, {
        imageRef: shot,
        question: q,
      })
      return `（观察者 ${cfg.visionProvider}/${cfg.visionModel}）\n${text}`
    } catch (err) {
      // 观察者不可用 → 记录后走 GLM
      return `（DeepSeek 观察者不可用：${err.message}）\n${await glmVisionDescribe({
        imageBase64: state.screenshot_png_b64,
        mimeType: state.screenshot_mime_type === 'image/jpeg' ? 'image/jpeg' : 'image/png',
        question: q,
      }).catch((e2) => `（视觉理解失败：${e2.message}）`)}`
    }
  }
  // 2. 无 llm/attachments：GLM 直传
  return glmVisionDescribe({
    imageBase64: state.screenshot_png_b64,
    mimeType: state.screenshot_mime_type === 'image/jpeg' ? 'image/jpeg' : 'image/png',
    question: q,
  }).catch((err) => `（视觉理解失败：${err.message}）`)
}

/** 是否需要为"树空/降级"补一次带截图的观察（ax 模式下模型可看图时）。 */
function missingTreeFallback(wantMode, state, rawElements) {
  return wantMode !== 'vision' && wantMode !== 'native'
    && (Boolean(state.degraded_reason) || rawElements.length === 0)
}

/** 观察结果缓存为快照（element_token 自带引擎侧校验，双保险之一）。scan 存在时标记结构性密码元素。 */
function cacheSnapshot(cfg, target, state, elements, effectiveMode, scan, logicalSnapshotId = null, maxElements = null) {
  const entries = new Map()
  const org = screenOriginOf(target)
  for (const e of elements) {
    const c = localCenterOf(e, org)
    const localRect = localRectOf(e, org)
    const frame = e?.frame
    const frameW = frame ? (frame.w ?? frame.width) : null
    const frameH = frame ? (frame.h ?? frame.height) : null
    const screenRect = frame && [frame.x, frame.y, frameW, frameH].every(Number.isFinite)
      ? { x: Math.round(frame.x), y: Math.round(frame.y), w: Math.round(frameW), h: Math.round(frameH) }
      : (localRect && org ? { x: Math.round(org.x + localRect.x), y: Math.round(org.y + localRect.y), w: localRect.w, h: localRect.h } : null)
    entries.set(e.element_index, {
      token: e.element_token,
      role: safeStr(e.role, 40),
      label: safeStr(e.label || '', 100),
      // 语义匹配用的完整 Automation Name（不进入模型可见文本；label 仍截断 100）。
      matchName: safeStr(String(e.label || ''), 512),
      value: safeStr(e.value || '', 100),
      x: c ? c.x : null,
      y: c ? c.y : null,
      ...(localRect ? { localRect } : {}),
      ...(screenRect ? { rect: screenRect } : {}),
      ...(e.automation_id || e.automationId ? { automationId: safeStr(e.automation_id || e.automationId, 128) } : {}),
      ...(e.class_name || e.className ? { className: safeStr(e.class_name || e.className, 128) } : {}),
      is_password: Boolean(e.is_password),
      native_control: e.native_control || null,
      // PTC facade 的 listActions 需要；不进入 screen_observe 的文本/结构化输出。
      actions: Array.isArray(e.actions) ? e.actions.slice(0, 64).map(String) : [],
    })
  }
  // 标题栏通常被 isActionable 过滤掉（无标签/非交互），但拖拽起点是否在标题栏
  // 对回执很重要：单独从原始 state 里取一次矩形，不把 TitleBar 暴露成动作编号。
  const titleBarEl = (Array.isArray(state.elements) ? state.elements : [])
    .find((e) => /titlebar|标题栏/i.test(String(e.role || '')))
  const titleBarRect = titleBarEl ? localRectOf(titleBarEl, org) : null
  setSnapshot({
    at: Date.now(),
    ttlMs: cfg.ttlMs,
    generation: currentGeneration(),
    pid: target.pid,
    windowId: target.window_id,
    appName: target.app_name || '',
    ...(target.bundleId ? { bundleId: String(target.bundleId) } : {}),
    ...(target.launchPath ? { launchPath: String(target.launchPath) } : {}),
    coordinateSpace: org ? 'window-screenshot-px' : 'screen-physical-px',
    screenOrigin: org,
    snapshotId: logicalSnapshotId ?? state.snapshot_id,
    title: target.title || '',
    entries,
    titleBarRect,
    elementCount: state.element_count,
    totalElementCount: state.total_element_count,
    mode: effectiveMode,
    backend: state.backend || 'uia',
    nativeDialog: state.native_dialog || null,
    dialogText: state.native_dialog?.staticText || '',
    maxElements: Number(maxElements) > 0 ? Number(maxElements) : (cfg.maxElements || 120),
    screenshotWidth: state.screenshot_width || null,
    screenshotHeight: state.screenshot_height || null,
    // 0.52+ 像素动作需要同一窗口的截图上下文。`hasCapture` 只表示这次观察
    // 带了截图（native 展示用）；真正可复用于 click 的 capture 由
    // ensurePointerCapture/screenZoom 显式建立，避免把 native 截图误当点击上下文
    // （t17 实测：native observe 后直接像素 click 仍报 screenshot_context_missing）。
    captureId: state.capture_id ?? null,
    hasCapture: Boolean(state.capture_id || state.screenshot_png_b64),
    pointerCaptureReady: false,
  })
}

/**
 * 模式决策（native / vision / ax + 自动降级链）。
 * @returns {{effectiveMode:string, visionText:string, image:object|null, fail?:{ok:false,result:string}}}
 */
async function resolveObserveMode(ctx, cfg, exec, { state, target, wantMode, degraded, dedupKey = null, forceImage = false }) {
  let effectiveMode = 'ax'
  let visionText = ''
  let image = null
  let imageMeta = null

  if (wantMode === 'native') {
    const capable = await routeImageCapable(ctx, exec)
    if (!capable) {
      const { provider, model } = { provider: exec?.agent?.options?.provider, model: exec?.agent?.options?.model }
      return { effectiveMode, visionText, image, imageMeta, fail: { ok: false, result: `[model_image_unsupported] 原生视觉模式（mode="native"）需要当前对话模型支持图片输入，但当前 route ${provider}/${model} 未声明 image 能力。请切换到视觉模型（如 deepseek-flash），或使用 mode="vision"（观察者）/ mode="ax"。` } }
    }
    try {
      const frame = await commitScreenshot(ctx, target, state, cfg, { dedupKey, forceImage })
      image = frame.image
      imageMeta = frame
      effectiveMode = 'native'
      visionText = ''
    } catch (err) {
      return { effectiveMode, visionText, image, imageMeta, fail: { ok: false, result: `原生截图失败：${err.message}` } }
    }
  } else if (wantMode === 'vision') {
    visionText = await describeVision(ctx, cfg, state, target, exec)
    effectiveMode = 'vision'
  } else { // ax 默认
    if (degraded) {
      if (await routeImageCapable(ctx, exec)) {
        try {
          const frame = await commitScreenshot(ctx, target, state, cfg, { dedupKey, forceImage })
          image = frame.image
          imageMeta = frame
          effectiveMode = 'native'
        } catch {
          effectiveMode = 'ax'
        }
      } else if (glmVisionConfigured()) {
        visionText = await describeVision(ctx, cfg, state, target, exec)
        effectiveMode = 'vision'
      }
    }
  }
  return { effectiveMode, visionText, image, imageMeta }
}

/**
 * 执行 screen_observe。
 * @param {object} ctx - Cordis 上下文（llm / attachments 服务）
 * @param {object} args - { window?, mode?, query?, maxElements? }
 * @param {object} cfg - 插件配置（ttlMs / maxElements / nativeImage / visionProvider / visionModel）
 * @param {object} exec - 工具执行上下文（取当前 route）
 */
// ── 重复观察降噪（PLAN-observe-noise）─────────────────────────────────
// 依据：eval 实测 observe:动作 ≈ 2-3:1，单回合输入曾达 8.5M tok；且这是插件契约诱发的
// 固定节律（动作要求新鲜快照 → 模型每个动作前都重观察，即使界面没变）。
// 拍板（2026-09-16）：D1 形态可配 brief/summary/off（默认 summary）；D2 严格哈希 + 忽略
// 时间类文本；D3 加 force 参数；D4 默认 maxElements 降到 120。
const lastZoomState = () => currentRuntime().lastZoom

/**
 * 最近一次 driver zoom 的元数据（按 pid，与驱动 "last zoom image for this pid" 对齐）。
 * from_zoom 点击必须证明：zoom 与当前快照同 pid/window，且 zoom 不早于当前观察。
 * 插件不会再基于请求 crop 手算 scale——驱动会加 20% padding 并可能缩放。
 */
const ZOOM_TTL_MS = 60000

export function noteZoom(pid, windowId, meta = {}) {
  const p = Number(pid)
  if (!Number.isFinite(p) || p <= 0) return
  const state = lastZoomState()
  const entry = {
    pid: p,
    windowId: Number(windowId),
    at: Date.now(),
    imageW: Number(meta.imageW) || null,
    imageH: Number(meta.imageH) || null,
  }
  if (meta.local === true && meta.windowRect) {
    const r = meta.windowRect
    entry.local = true
    entry.windowRect = { x: Number(r.x), y: Number(r.y), w: Number(r.w), h: Number(r.h) }
  }
  state.set(p, entry)
  if (state.size > 8) state.delete(state.keys().next().value)
}

export function clearZoom(pid) {
  const state = lastZoomState()
  if (pid === undefined || pid === null) state.clear()
  else state.delete(Number(pid))
}

/**
 * 0.87+ 本地裁剪 zoom 的坐标换算：zoom 图像素 → 窗口截图坐标（1:1 线性映射，
 * 无驱动 padding/缩放；窗口坐标空间与 screen_observe/click 相同）。
 * 非本地裁剪（驱动 zoom）返回 null，由驱动自己的 from_zoom 映射处理。
 */
export function mapLocalZoomPoint(z, x, y) {
  if (!z?.local || !z.windowRect) return null
  const px = Number(x)
  const py = Number(y)
  if (!Number.isFinite(px) || !Number.isFinite(py)) return null
  const r = z.windowRect
  const iw = Number(z.imageW)
  const ih = Number(z.imageH)
  if (!(iw > 0) || !(ih > 0)) return null
  return {
    x: r.x + (px * r.w) / iw,
    y: r.y + (py * r.h) / ih,
  }
}

/** 取当前有效 zoom；window 不一致或超过 TTL 返回 null（由调用方给重新 zoom 指引）。 */
export function getLastZoom(pid, windowId) {
  const p = Number(pid)
  const state = lastZoomState()
  const z = state.get(p)
  if (!z) return null
  if (Number(z.windowId) !== Number(windowId)) return null
  if (Date.now() - z.at > ZOOM_TTL_MS) {
    state.delete(p)
    return null
  }
  return z
}

/**
 * 阶段 2：抓窗口 AX 树（vision / native 模式同时抓截图）。
 * 截图缺失但确实需要（树空且模型能读图）→ 补抓一次；窗口级被拒 → 短路返回桌面级降级回执。
 */
async function fetchWindowTree(ctx, cfg, exec, target, { wantMode, maxElements, query, access, depth = null }) {
  const needShot = wantMode === 'vision' || wantMode === 'native'
  const gwArgs = {
    pid: target.pid,
    window_id: target.window_id,
    include_screenshot: needShot,
    max_elements: maxElements,
  }
  if (query) gwArgs.query = String(query)
  // P3.3 实验门控：仅 fastMode=balanced + 明确 depth + 0.87+（driver max_depth 语义已验证与客户端过滤一致）
  // 才把 depth 下推给驱动；其他版本/默认路径保持客户端过滤不变。
  if (depth !== null && cfg.fastMode === 'balanced') {
    const caps = await cuaDriverCapabilities().catch(() => null)
    if (caps?.v087 === true) {
      gwArgs.max_depth = Number(depth)
      recordFastMetric('depthPushdowns')
    }
  }

  let state = await observeWindowState(ctx, cfg, exec, target, gwArgs, access, {
    nativeDialogFallback: wantMode !== 'native' && wantMode !== 'vision' && !query,
  })
  if (state && state.__desktopFallback) return { fallback: state.__desktopFallback }
  let rawElements = Array.isArray(state.elements) ? state.elements : []
  if (rawElements.length === 0 && wantMode !== 'native' && wantMode !== 'vision' && !query) {
    const nd = await nativeDialogFallback(target, cfg)
    if (nd) return nd
  }
  const needShotNow = needShot || (missingTreeFallback(wantMode, state, rawElements)
    && (await routeImageCapable(ctx, exec) || glmVisionConfigured()))
  if (needShotNow && !state.screenshot_png_b64) {
    const v = await observeWindowState(ctx, cfg, exec, target, {
      pid: target.pid,
      window_id: target.window_id,
      include_screenshot: true,
      max_elements: maxElements,
    }, access)
    if (v && v.__desktopFallback) return { fallback: v.__desktopFallback }
    state = { ...state, ...v }
    rawElements = Array.isArray(state.elements) ? state.elements : []
  }
  return { state, rawElements, nativeDialog: state.native_dialog || null }
}

/**
 * 阶段 3：结构性密码标记（Windows UIA sidecar；失败/skipped 静默降级启发式）。
 * PLAN-credential-guard 第二期：凭据硬保护的结构性依据。
 */
async function markStructuralPasswords(cfg, target, elements) {
  if (!(IS_WINDOWS && cfg.passwordScan !== 'off' && elements.length > 0)) return { scan: null, scanNote: '' }
  const { scan } = await scanPasswordsCached({
    pid: target.pid,
    windowId: target.window_id,
    title: target.title || '',
    elements,
    timeoutMs: 5000,
  })
  if (!scan) return { scan: null, scanNote: '（结构密码扫描不可用，凭据保护运行于启发式）' }
  const marked = markElementsFromScan(elements, scan)
  return { scan, scanNote: marked > 0 ? `（结构密码标记 ${marked} 项：IsPassword/ES_PASSWORD 实测）` : '' }
}

/** 截图字节（OCR/标注用）：优先当前 state；不足时 capture-only 读取（不替换 UIA index map）。 */
async function screenshotForVisual(target, state) {
  if (state?.screenshot_png_b64) return String(state.screenshot_png_b64)
  try {
    const v = await cuaCall('get_window_state', {
      pid: target.pid,
      window_id: target.window_id,
      include_screenshot: true,
      include_accessibility_tree: false,
    })
    return v?.screenshot_png_b64 ? String(v.screenshot_png_b64) : ''
  } catch {
    return ''
  }
}

async function runOcrForObserve(target, state, rawElements) {
  const b64 = await screenshotForVisual(target, state)
  if (!b64) {
    return { status: 'unavailable', source: 'winrt-ocr', lines: [], truncated: false, code: 'screenshot_unavailable', error: 'no window screenshot for OCR' }
  }
  const raw = await recognizePngBase64({ pngBase64: b64, timeoutMs: 10000 })
  if (!raw?.ok) {
    return {
      status: 'unavailable', source: 'winrt-ocr', lines: [], truncated: false,
      code: String(raw?.code || 'ocr_unavailable'),
      error: String(raw?.error || 'OCR unavailable').slice(0, 200),
    }
  }
  const redacted = redactOcrLines(raw.lines || [], rawElements, screenOriginOf(target))
  return {
    status: 'ok',
    source: raw.source || 'winrt-ocr',
    lines: redacted.lines,
    truncated: Boolean(raw.truncated),
    ...(redacted.redacted > 0 ? { redacted: redacted.redacted } : {}),
  }
}

function ocrTextBlock(ocr) {
  if (!ocr) return ''
  if (ocr.status !== 'ok') {
    return `\nOCR：不可用（${ocr.code || 'ocr_unavailable'}${ocr.error ? `：${ocr.error}` : ''}）。`
  }
  const lines = ocr.lines.slice(0, 80).map((l) => `(${l.x},${l.y},${l.w}x${l.h}) ${l.text}`)
  return `\n── OCR（WinRT，截图像素坐标；观察补充，不建立元素编号，不用于自动输入）──`
    + (lines.length ? `\n${lines.join('\n')}` : '\n（未识别到文本）')
    + (ocr.truncated ? '\n（OCR 行已截断）' : '')
    + (ocr.redacted ? `\n（已隐藏 ${ocr.redacted} 行位于密码框/文档区域的 OCR 文本）` : '')
}

function annotationBoxes(elements, org) {
  const boxes = []
  const legend = []
  for (const e of elements || []) {
    if (boxes.length >= 80) break
    const r = localRectOf(e, org)
    if (!r || r.w <= 0 || r.h <= 0) continue
    const label = String(e.element_index)
    boxes.push({ x: r.x, y: r.y, w: r.w, h: r.h, label })
    const rawLabel = String(labelOfElement(e) || '').split('\n')[0]
    const shortLabel = safeStr(rawLabel, 36)
    legend.push(`[${label}] ${shortRole(e.role)}${shortLabel ? ` "${shortLabel}"` : ''} @(${Math.round(r.x + r.w / 2)},${Math.round(r.y + r.h / 2)})`)
  }
  return { boxes, legend }
}

/**
 * 阶段 4：元素 → 模型可见编号表。
 * 坐标在**输出时**换算进点击空间（截图、元素坐标、点击三者同一空间，"所见即所点"）；
 * 内部标记/密码扫描仍用原始屏幕坐标，不受影响。
 */
/**
 * 阶段 6：结果封装（降噪桩与全量回执共用同一字段集与字段顺序，避免两处漂移）。
 * 字段顺序对宿主/模型可见（JSON 序列化），改动需同步 schema.conformance。
 */
function observePayload({ ok, result, target, access, elementCount, effectiveMode, visualOnly, sid, elements, screenshotFile, image, changes, imageMeta = null, filteredMeta = null, frameInfo = null, ocr = null, annotations = null }) {
  return {
    ok,
    result,
    ...(imageMeta?.imageHash ? { imageHash: imageMeta.imageHash } : {}),
    ...(imageMeta?.imageSkipped ? { imageSkipped: true } : {}),
    ...(frameInfo ? { frameInfo } : {}),
    ...(filteredMeta ? {
      totalElementCount: filteredMeta.totalElementCount,
      shownElementCount: filteredMeta.shownElementCount,
      truncated: filteredMeta.truncated,
      observeDetail: filteredMeta.observeDetail,
    } : {}),
    ...(ocr ? { ocr } : {}),
    ...(Array.isArray(annotations) ? { annotations } : {}),
    window: {
      pid: target.pid,
      windowId: target.window_id,
      app: safeStr(target.app_name, 60),
      title: safeStr(target.title, 80),
      ...(target.bundleId ? { bundleId: String(target.bundleId).slice(0, 260) } : {}),
      ...(target.launchPath ? { launchPath: String(target.launchPath).slice(0, 260) } : {}),
    },
    // 换算基准（2026-09-16 实测）：截图 = 窗口 bounds 的 1:1 物理像素裁剪
    // （同一窗口实测 bounds 1906×1166 == screenshot 1906×1166），故屏幕原点即 bounds.x/y。
    // 元素 frame 是屏幕物理像素，减 screenOrigin 后才是窗口截图坐标（computer_click 输入空间）。
    screenOrigin: screenOriginOf(target),
    // 实测（2026-09-16，可控探针窗口逐点标定，残差≤0.55px）：
    //   computer_click(x,y) 的坐标空间 = 窗口矩形相对物理像素（= 窗口截图空间）
    //   而驱动给的元素 frame 是**屏幕物理像素**（A6 复核：标题栏 y=806 而窗口原点 y=780）
    // 两者差一个窗口原点向量。mapElementsForModel() 负责换算；没有 bounds 时无法换算，
    // 必须如实标注 screen-physical-px，不能让模型把屏幕坐标直接喂给点击。
    coordinateSpace: screenOriginOf(target) ? 'window-screenshot-px' : 'screen-physical-px',
    elementCount,
    mode: effectiveMode,
    visualOnly,
    driverAccess: access,
    elements,
    screenshotFile,
    snapshotId: sid,
    changedSinceLast: changes ? changes.changed : null,
    changes: changes
      ? {
        changed: Boolean(changes.changed),
        titleChanged: Boolean(changes.titleChanged),
        added: changes.added || 0,
        removed: changes.removed || 0,
        changedCount: changes.changedCount || 0,
        summary: changes.summary || '',
        ...(Array.isArray(changes.lines) ? { lines: changes.lines } : {}),
        ...(changes.truncated === undefined ? {} : { truncated: Boolean(changes.truncated) }),
      }
      : null,
    // image 仅在 native 模式存在；ax/vision 模式不得带 null（输出 schema 校验 image 为对象）
    ...(image ? { image } : {}),
  }
}

export async function screenObserve(ctx, args, cfg, exec) {
  const startedGen = currentGeneration()
  recordFastMetric('observes')
  consumeActionPendingObserve()
  const wantMode = args.mode
  const maxElements = args.maxElements || cfg.maxElements || 120
  if (args.ocr !== undefined && typeof args.ocr !== 'boolean') {
    throw new Error('screen_observe: ocr 必须是布尔值。')
  }
  if (args.annotate !== undefined && typeof args.annotate !== 'boolean') {
    throw new Error('screen_observe: annotate 必须是布尔值。')
  }
  if (args.ocr === true && cfg.visualEnhance !== 'auto') {
    return { ok: false, result: '[visual_enhance_disabled] screen_observe ocr=true 需要配置 visualEnhance: "auto"；当前为 off，未启动任何 helper。' }
  }
  if (args.annotate === true) {
    if (cfg.visualEnhance !== 'auto') {
      return { ok: false, result: '[visual_enhance_disabled] screen_observe annotate=true 需要配置 visualEnhance: "auto"；当前为 off，未启动任何 helper。' }
    }
    if (!(await routeImageCapable(ctx, exec))) {
      return { ok: false, result: '[model_image_unsupported] annotate=true 需要当前对话模型支持图片输入；请切换到视觉模型，或改用默认文本观察。' }
    }
  }
  let detail = args.detail === undefined ? 'default' : String(args.detail)
  // 注：detail 在快照过滤前可能被 fastMode=balanced 的默认值覆盖（显式 detail 优先）。
  if (!['default', 'compact', 'outline', 'summary'].includes(detail)) {
    throw new Error('screen_observe: detail 只接受 default/compact/outline/summary。')
  }
  let maxDepth = null
  if (args.depth !== undefined) {
    const n = Number(args.depth)
    if (!Number.isInteger(n) || n < 0 || n > 16) throw new Error('screen_observe: depth 必须是 0-16 的整数。')
    maxDepth = n
  }
  let maxNodes = null
  if (args.max_nodes !== undefined) {
    const n = Number(args.max_nodes)
    if (!Number.isInteger(n) || n < 1 || n > 500) throw new Error('screen_observe: max_nodes 必须是 1-500 的整数。')
    maxNodes = n
  }
  // 权限面只读缓存：不在 observe 主路径自动触发 check_permissions（会阻塞 0.87 串行 MCP 队列）。
  const accessPromise = Promise.resolve(cachedDriverAccess())
  // query 是只读过滤视图：驱动的 get_window_state 返回过滤树，并让旧 token 失效。
  // 不建立部分快照——否则菜单栏/保存按钮“缺失”会被后续动作当成不存在。
  const queryOnly = Boolean(args.query)
  const queryClearedNote = '（query 只读视图已清除旧动作快照）'

  // 1-2. 窗口列表 + 目标选择
  const picked = await pickObserveTarget(args)
  if (picked.overlay) {
    // 覆盖层不是用户窗口；不清旧快照，模型仍可回到刚才的目标。
    return {
      ok: false,
      result: `「${picked.want}」是插件的光标覆盖层${picked.title ? `（${picked.title}）` : ''}，不是可观察/可操作的应用窗口。`
        + '请选择实际应用窗口（pid/标题/window_id）重新观察。' + keptSnapshotNote(),
    }
  }
  if (picked.none) {
    clearSnapshot()
    return {
      ok: false,
      result: (picked.onlyOverlay
        ? '当前只有插件的光标覆盖层，没有可操作的应用窗口。'
        : '当前没有可见窗口。') + (queryOnly ? queryClearedNote : ''),
    }
  }
  if (picked.notFound) {
    // 未找到的目标从未被驱动访问，旧快照的 token 仍然有效：不要为一个拼错的目标把它清掉。
    // 只有确实没有旧快照（或已过期）时才回到“无快照”。
    const keep = Boolean(getSnapshot()) && isFresh(cfg.ttlMs)
    if (!keep) clearSnapshot()
    const list = picked.candidates.length > 0 ? picked.candidates.join('\n') : '无'
    const wantText = String(picked.want || '')
    const numericHint = picked.source === 'window' && /^\d+$/.test(wantText)
      ? `若「${wantText}」是 window_id，请改用 window_id=${wantText} 重新观察（window 只接受 pid 或标题子串）。`
      : picked.source === 'window_id'
        ? `window_id=${wantText} 不存在：请从上面列表选择有效 window_id，或改用 window=<pid/标题子串>；不要用 window 传数字 id。`
        : ''
    return {
      ok: false,
      result:
        `未找到指定窗口「${picked.want}」，未建立新快照。\n` +
        `当前可见窗口：\n${list}\n` +
        '请从上面选择 pid 或标题子串重新观察；不要依赖“自动回退到最前窗口”。'
        + numericHint
        + (keep ? keptSnapshotNote() : (queryOnly ? queryClearedNote : '')),
    }
  }
  const { target, frontWindow, pickedFrontmost, matchCount = 1, skippedShell = 0, onlyShell = false } = picked
  // Fast Mode 2.0 本地 query：fastMode=balanced 且目标窗口有新鲜完整快照时，
  // 只在本地快照内过滤并保留动作快照（不清快照、不重新访问驱动）。
  if (queryOnly && cfg.fastMode === 'balanced' && args.force !== true) {
    const snap = getSnapshot()
    if (snap && isFresh(cfg.ttlMs)
      && Number(snap.pid) === Number(target.pid)
      && Number(snap.windowId) === Number(target.window_id)
      && snap.entries && typeof snap.entries.entries === 'function' && snap.entries.size > 0) {
      const q = String(args.query ?? '').trim().toLowerCase()
      const qDetail = args.detail === undefined ? 'smart' : String(args.detail)
      const rows = []
      for (const [idx, ent] of snap.entries.entries()) {
        const valRole = VALUE_ROLES.has(String(ent.role || '')) && !ent.is_password && !SECRET_ROLES.has(String(ent.role || ''))
        const safeVal = valRole ? safeStr(ent.value || '', 48) : ''
        const hay = `${ent.role || ''} ${ent.label || ''} ${safeVal}`.toLowerCase()
        if (q && !hay.includes(q)) continue
        const mapped = {
          index: Number(idx),
          role: safeStr(shortRole(ent.role), 40),
          label: safeStr(String(ent.label || '').split('\n')[0], 48),
          value: safeVal,
          x: Number.isFinite(Number(ent.x)) ? Number(ent.x) : null,
          y: Number.isFinite(Number(ent.y)) ? Number(ent.y) : null,
        }
        rows.push({ element_index: Number(idx), role: String(ent.role || ''), label: String(ent.label || ''), value: String(ent.value || ''), mapped })
      }
      const lines = rows.map((r) => (qDetail === 'smart' ? renderSmartLine(r, r.mapped) : (renderDetailLines([r], [r.mapped], qDetail)[0] || '')))
      const access = await accessPromise
      const header = [
        `窗口: ${safeStr(target.app_name)} · ${safeStr(target.title)}`,
        `pid=${target.pid} window_id=${target.window_id} 模式=ax（fastMode 本地 query：保留快照 ${snap.snapshotId ?? 'unknown'}）`,
        `匹配元素 ${rows.length} 个（快照共 ${snap.entries.size} 项；本地过滤，未重新访问驱动）`,
      ].join('\n')
      const body = lines.length ? lines.join('\n') : '(没有匹配元素)'
      const result = `${header}\n${body}\n\n提示: 本视图为 fastMode 本地 query 只读过滤结果，保留当前动作快照与元素编号，可直接操作；不会清除快照。`
      recordFastMetric('localQueries')
      return observePayload({
        ok: true, result, target, access,
        elementCount: rows.length, effectiveMode: 'ax', visualOnly: false,
        sid: snap.snapshotId ?? null, elements: rows.map((r) => r.mapped),
        screenshotFile: null, image: null, changes: null,
        filteredMeta: {
          totalElementCount: snap.entries.size,
          shownElementCount: rows.length,
          truncated: rows.length < snap.entries.size,
          observeDetail: qDetail,
        },
      })
    }
  }
  // 身份补全（仅名单含 aumid:/path: 时才触发 list_apps）与结构密码 sidecar 预热
  // 都只依赖已选中的 target，和 get_window_state 并行；实际密码扫描仍在取树后执行。
  if (IS_WINDOWS && cfg.passwordScan !== 'off' && !hasFreshPasswordScanCache(target.pid, target.window_id)) {
    ensurePasswordScanReady().catch(() => false)
  }
  const [identityPatch, fetched] = await Promise.all([
    identityPatchFor(target, cfg),
    fetchWindowTree(ctx, cfg, exec, target, { wantMode, maxElements, query: args.query, access: accessPromise, depth: maxDepth }),
  ])
  if (identityPatch) Object.assign(target, identityPatch)

  // 3. AX 树（vision / native 模式同时抓截图）+ 桌面级降级短路
  if (fetched.fallback) {
    // query 的 get_window_state 已经让旧 token 失效：只读视图不能保留旧快照。
    if (queryOnly) {
      clearSnapshot()
      return { ...fetched.fallback, result: `${fetched.fallback.result}${queryClearedNote}` }
    }
    // 同窗口 get_window_state 失败可能已替换驱动 index map；不同窗口不影响旧快照。
    const kept = !sameSnapshotWindow(getSnapshot(), target)
    if (!kept) clearSnapshot()
    return kept ? { ...fetched.fallback, result: `${fetched.fallback.result}${keptSnapshotNote()}` } : fetched.fallback
  }
  const { state, rawElements, nativeDialog = null } = fetched
  const frameInfo = args.frame_info === true ? await getWindowFrameInfo(target.window_id) : null
  const elementsAll = rawElements.filter(isActionable)
  // fastMode=balanced：小树与大 AX 树默认 smart 紧凑索引；compact 与 max_nodes 独立覆盖，
  // 显式 force/query/annotate/ocr/depth/非 ax 全部绕过，避免影响回归/视觉/程序化调用
  // （PTC getState 带 force:true）。小树 smart 只缩短行格式，全部元素/值/坐标保留。
  const fastBounded = cfg.fastMode === 'balanced'
    && !args.force && !queryOnly && args.annotate !== true && args.ocr !== true
    && args.depth === undefined
    && (wantMode === undefined || wantMode === 'ax')
    && elementsAll.length > 0
  if (fastBounded) {
    if (args.detail === undefined) detail = 'smart'
    if (args.max_nodes === undefined) maxNodes = fastSmartBudget(elementsAll)
  }

  // query 只读：不缓存过滤树，清掉旧 token 已失效的快照，后续动作会得到 [snapshot_missing]。
  if (queryOnly) clearSnapshot()

  // 4. 模式决策（native / vision / ax + 自动降级链）
  // 原生 Win32 对话框后端已经是可操作树：不要再降级到截图/视觉，避免把 0 元素树
  // 误报为 visualOnly；也不做 UIA 密码扫描（模态期间 sidecar 也会被阻塞）。
  const degraded = nativeDialog ? false : (Boolean(state.degraded_reason) || rawElements.length === 0)
  const forceImage = args.force_image === true
  const nativeDedupKey = frameKey(target.pid, target.window_id, 'observe-native')
  const mode = nativeDialog
    ? { effectiveMode: 'native-dialog', visionText: '', image: null, imageMeta: null }
    : await resolveObserveMode(ctx, cfg, exec, { state, target, wantMode, degraded, dedupKey: nativeDedupKey, forceImage })
  if (mode.fail) {
    if (queryOnly) {
      clearSnapshot()
      return { ...mode.fail, result: `${mode.fail.result}${queryClearedNote}` }
    }
    const kept = !sameSnapshotWindow(getSnapshot(), target)
    if (!kept) clearSnapshot()
    return kept ? { ...mode.fail, result: `${mode.fail.result}${keptSnapshotNote()}` } : mode.fail
  }
  const { effectiveMode, visionText, image, imageMeta } = mode
  // 观察期间发生 apply/stop/resume（会话代次变化）：本次结果作废，不能缓存成新快照。
  if (startedGen !== currentGeneration()) {
    clearSnapshot()
    return { ok: false, result: '[generation_stale] 观察期间会话代次已变化（stop/resume/apply）：本次结果作废，请重新 screen_observe。' }
  }
  // 模型已看到同窗口的原生截图：允许它基于视觉核对继续（清除输入未确认门禁）。
  if (effectiveMode === 'native') clearInputUnconfirmed(target.pid, target.window_id)

  // 4.5 结构性密码标记（必须先于差分：差分不能把密码框的值显示出来）
  const { scan, scanNote } = nativeDialog
    ? { scan: null, scanNote: '（原生对话框后端：UIA 不可读，未做密码扫描）' }
    : await markStructuralPasswords(cfg, target, elementsAll)

  // 4.55 可选有界/详情过滤（不改驱动树本身；保留原始 element_index，快照仅包含展示元素）
  let elements = elementsAll
  if (maxDepth !== null) {
    elements = elements.filter((e) => e.depth === undefined || e.depth === null || Number(e.depth) <= maxDepth)
  }
  if (maxNodes !== null) elements = elements.slice(0, maxNodes)
  if (detail === 'summary') {
    elements = elements.filter((e) => Boolean(labelOfElement(e)) || Boolean(displayValue(e)))
  }
  const filteredMeta = (args.depth !== undefined || args.max_nodes !== undefined || detail !== 'default' || maxNodes !== null)
    ? {
      totalElementCount: Number(state.total_element_count ?? rawElements.length),
      shownElementCount: elements.length,
      truncated: elements.length < elementsAll.length || Boolean(state.truncated),
      observeDetail: detail,
    }
    : null
  if (detail === 'smart') recordFastMetric('smartObserves')
  if (filteredMeta?.truncated) recordFastMetric('smartTruncated')

  // 4.6 状态差分（在密码标记之后；全量与降噪 stub 共用）
  // query 只读视图不更新差分基线，避免下一次全量观察出现“元素 +N”噪声。
  const changes = queryOnly ? null : diffObserve(target, rawElements, args.diff === undefined ? 'summary' : args.diff)

  // 4.7 可选视觉增强（默认 off 零 spawn；visualEnhance=auto 才启用）
  // OCR 仅作观察补充：不改 elements/snapshot entries；密码框/文档区域内的 OCR 行会被隐藏。
  const autoOcr = cfg.visualEnhance === 'auto' && args.ocr !== false && !queryOnly
    && (degraded || elementsAll.length < 5)
  const wantOcr = args.ocr === true || autoOcr
  const ocr = wantOcr ? await runOcrForObserve(target, state, rawElements) : null
  let finalImage = image
  let annotations = null
  let annotationLegend = ''
  if (args.annotate === true) {
    const b64 = await screenshotForVisual(target, state)
    if (!b64) {
      return { ok: false, result: '[screenshot_unavailable] annotate 需要窗口截图；本次未建立新快照。' }
    }
    const { boxes, legend } = annotationBoxes(elements, screenOriginOf(target))
    const ann = await pixelAnnotate({ pngBase64: b64, boxes })
    if (!ann?.ok) {
      return { ok: false, result: `[pixel_probe_unavailable] SoM 标注失败（${ann?.code || 'pixel_probe_unavailable'}${ann?.error ? `：${ann.error}` : ''}）；本次未建立新快照。` }
    }
    const attachments = ctx?.get?.('attachments')
    if (!attachments) {
      return { ok: false, result: '[attachments_unavailable] annotate 需要 attachments 服务持久化标注图；本次未建立新快照。' }
    }
    try {
      const annBytes = buf(ann.pngBase64)
      const saved = await saveImageAttachment(attachments, {
        data: annBytes,
        mediaType: 'image/png',
        name: `annotated-${target.pid}.png`,
      }, { width: ann.width, height: ann.height })
      finalImage = withFrameMeta(saved, { hash: frameHashOf(annBytes), capturedWidth: ann.width, capturedHeight: ann.height })
    } catch (err) {
      return { ok: false, result: `[attachments_unavailable] annotate 图保存失败：${String(err?.message || err).slice(0, 200)}；本次未建立新快照。` }
    }
    annotations = boxes.map((b) => ({ label: b.label, x: b.x, y: b.y, w: b.w, h: b.h }))
    annotationLegend = legend.join('\n')
  }
  const visualText = ocrTextBlock(ocr) + (annotations
    ? `\n── SoM 标注图例（图上红框+编号；坐标空间不变，编号仍为 screen_observe 元素编号）──\n${annotationLegend || '（无带矩形元素可标注）'}`
    : '')

  // 5. 快照缓存（element_token 自带的 snapshot_id 由引擎校验）
  // 降噪判定必须基于“本次观察替换快照之前”的消费状态（cacheSnapshot 会把 new snapshot 装上，
  // 之后 isConsumed() 恒为 false——2026-09-16 实测踩坑）
  if (startedGen !== currentGeneration()) {
    clearSnapshot()
    return { ok: false, result: '[generation_stale] 观察期间会话代次已变化（stop/resume/apply）：本次结果作废，请重新 screen_observe。' }
  }
  const consumedBefore = queryOnly ? false : isConsumed()
  const suspectBefore = queryOnly ? false : Boolean(getSnapshot()?.suspect)
  const keepFullFastSnapshot = cfg.fastMode === 'balanced' && !args.force && !queryOnly && maxDepth === null
  const snapshotElements = keepFullFastSnapshot ? elementsAll : elements
  if (!queryOnly) cacheSnapshot(cfg, target, state, snapshotElements, effectiveMode, scan, null, maxElements)

  // 6. 元素映射 → 文本渲染（文本必须与结构化 elements 用同一个点击空间，
  //    否则模型看到的是屏幕坐标、点击按窗口坐标解释，必然打偏——2026-11-14 t01 实测）
  const access = await accessPromise
  const mappedElements = mapElementsForModel(target, elements)
  const lines = renderDetailLines(elements, mappedElements, detail)
  const { header, body, visionBlock } = renderObserveText({
    target, frontWindow, pickedFrontmost, matchCount, skippedShell, onlyShell, effectiveMode, degraded, wantMode, access, scanNote,
    state, lines, elements, changes, visionText, queryOnly, nativeDialog,
    fastHints: cfg.fastMode === 'balanced' && !args.force && !queryOnly,
  })
  if (imageMeta?.imageSkipped) recordFastMetric('imageDedupSkips')
  const payloadImageMeta = imageMeta && annotations ? { ...imageMeta, imageSkipped: false } : imageMeta
  const frameSkipNote = payloadImageMeta?.imageSkipped
    ? '\n（画面与上一帧相同：imageDedup=auto 未重复附图片；需要当前画面请传 force_image=true。）'
    : ''
  const visualOnly = nativeDialog ? false : degraded
  const sid = queryOnly ? null : (state.snapshot_id ?? null)

  // 重复观察降噪：同一窗口、同一模式、界面未变且快照仍存活 → 回极简回执（省 token 与阅读成本）。
  // query 只读视图不读写 DEDUP_STATE。
  const stub = !queryOnly && mappedElements.length > 0
    ? dedupEvaluate(cfg, target, effectiveMode, args, mappedElements, sid, consumedBefore, elements, suspectBefore)
    : null
  if (stub) {
    const ambiguity = matchCount > 1
      ? `\n注意：目标匹配 ${matchCount} 个窗口，已取 z 序最前（pid=${target.pid} window_id=${target.window_id}）；多窗口请改用 window_id。`
      : ''
    const fgNote = foregroundHint(target, frontWindow, { short: true })
    const shellNote = shellSkipNote(skippedShell, onlyShell)
    const stubText = (changes && changes.changed !== null
      ? `${stub.text}\n自上次观察：${changes.summary}`
      : stub.text) + ambiguity + (shellNote ? `\n${shellNote}` : '') + (fgNote ? `\n${fgNote}` : '') + visualText
    return observePayload({
      ok: true, result: stubText, target, access,
      elementCount: mappedElements.length, effectiveMode, visualOnly, sid,
      elements: stub.elements, screenshotFile: null, changes, imageMeta: payloadImageMeta, filteredMeta, frameInfo,
      image: finalImage, ocr, annotations,
    })
  }

  return observePayload({
    ok: true,
    result: (queryOnly
      ? `${header}\n${body}${visionBlock}\n\n提示: 本视图为 query 只读过滤结果，未建立动作快照（旧动作快照已清除）；元素编号不能用于动作，from_zoom 也需要先全量观察。需要操作时请不带 query 重新 screen_observe。`
      : `${header}\n${body}${visionBlock}\n\n提示: 用 computer_click(element=[编号]) 或 computer_click(x=, y=) 操作（坐标为窗口截图原图像素，不是预览显示像素）。网格/画布像素定位先 screen_zoom（宽≤500），图内坐标必须 from_zoom=true。同一快照内可连续执行多个动作，无需每个动作前重新观察。`) + frameSkipNote + visualText,
    target, access,
    elementCount: elements.length, effectiveMode, visualOnly, sid,
    elements: mappedElements,
    screenshotFile: state.screenshot_out_file || null,
    image: finalImage, changes, imageMeta: payloadImageMeta, filteredMeta, frameInfo, ocr, annotations,
  })
}

/**
 * 从窗口标题/TabItem 判断“是否有未保存修改”。
 * true/false/null（无法判断）。只用于输入回执提示与 set_value 说明，不作为硬判据。
 */
function detectDirty(rawElements, title = '') {
  const t = String(title || '').trimStart()
  const tabs = (rawElements || []).filter((e) => /TabItem|AXTab/i.test(String(e?.role || '')))
  if (tabs.length > 0) {
    return tabs.some((e) => /已修改|modified|\*/.test(String(e?.label || e?.name || '')))
  }
  if (t) return t.startsWith('*')
  return null
}

/**
 * verifyAfterAction 的底层：对同一窗口抓一次无截图状态，计算差分并刷新 token。
 *
 * 关键约束：
 * - 结构性变化（元素增删）时清空快照，避免模型继续用旧编号点到别的控件；
 * - 只有值/标题变化时保留模型可见的 logical snapshot_id，但替换 entries 的
 *   element_token（驱动每次 get_window_state 都会让旧 token 失效）；
 * - 窗口消失/树为空 → 清快照，让下一次动作得到 snapshot_missing。
 * 这是 opt-in 的 (verifyAfterAction=auto)，默认不增加每个动作的 2s 成本。
 */
export async function refreshSnapshotState(cfg, pid, windowId, { commitHistory = true } = {}) {
  const startedGen = currentGeneration()
  const snap = getSnapshot()
  if (!snap || Number(snap.pid) !== Number(pid) || Number(snap.windowId) !== Number(windowId)) {
    return { ok: false, reason: '快照已变化，拒绝基于旧窗口复核' }
  }
  if (snap.backend === 'native-dialog') {
    return { ok: false, reason: '原生对话框快照不做 UIA 复核；请重新 screen_observe 或点击按钮' }
  }
  let state
  try {
    state = await cuaCall('get_window_state', {
      pid,
      window_id: windowId,
      include_screenshot: false,
      max_elements: snap.maxElements || cfg.maxElements || 120,
    })
  } catch (err) {
    clearSnapshot()
    return { ok: false, reason: `窗口不可用：${err.message}` }
  }
  if (startedGen !== currentGeneration()) {
    clearSnapshot()
    return { ok: false, reason: '会话代次已变化（stop/resume/apply），旧观察结果作废', staleKind: 'generation_stale', windowChanged: false }
  }
  const raw = Array.isArray(state?.elements) ? state.elements : []
  const elements = raw.filter(isActionable)
  const title = state?.window?.title || snap.title || ''
  const dirty = detectDirty(raw, title)
  if (raw.length === 0 || elements.length === 0) {
    clearSnapshot()
    return { ok: false, reason: raw.length === 0 ? '窗口 AX 树为空' : '窗口没有可交互元素', rawElements: raw, title, dirty }
  }
  const oldOrg = snap.screenOrigin
  const newStateBounds = state.window?.bounds || null
  // 窗口身份/几何漂移：同 hwnd 被复用、窗口被移动/缩放时，旧快照坐标/编号不再可信。
  if (newStateBounds && oldOrg) {
    const drift = ['x', 'y', 'width', 'height'].some((k) => {
      const a = Number(oldOrg[k])
      const b = Number(newStateBounds[k] ?? (k === 'width' ? newStateBounds.w : k === 'height' ? newStateBounds.h : undefined))
      return Number.isFinite(a) && Number.isFinite(b) && a !== b
    })
    if (drift) {
      clearSnapshot()
      return { ok: false, reason: '[window_changed] 窗口位置/尺寸已变化（window_changed），旧快照坐标与编号不再可信；请重新 screen_observe。', rawElements: raw, title, dirty, windowChanged: true, staleKind: 'window_changed' }
    }
  }
  const bounds = newStateBounds
    || (oldOrg ? { x: oldOrg.x, y: oldOrg.y, width: oldOrg.width ?? null, height: oldOrg.height ?? null } : null)
  const target = {
    pid,
    window_id: windowId,
    app_name: snap.appName || '',
    ...(snap.bundleId ? { bundleId: snap.bundleId } : {}),
    ...(snap.launchPath ? { launchPath: snap.launchPath } : {}),
    title: state.window?.title || snap.title || '',
    bounds,
  }
  // 内部输入回读不消费模型可见的差分基线（commitHistory:false）；verifyAfterAction
  // 的复核保留既有语义（默认提交，且回执里带复核差异）。
  const changes = diffObserve(target, raw, 'summary', { commitHistory })
  // 结构性变化不止增删：同编号 role 变化意味着驱动 index map 已重排/替换，
  // 继续用旧编号可能点到别的控件（verifyAfterAction 下尤其危险）。
  const roleChanged = elements.some((e) => {
    const old = snap.entries?.get(e.element_index)
    return Boolean(old) && String(old.role || '') !== String(e.role || '')
  })
  const structural = changes.added > 0 || changes.removed > 0 || roleChanged
  if (structural) {
    clearSnapshot()
    return { ok: true, changes, structural: true, rawElements: raw, title, dirty }
  }
  cacheSnapshot(cfg, target, state, elements, snap.mode || 'ax', null, snap.snapshotId, snap.maxElements)
  return { ok: true, changes, structural: false, rawElements: raw, title, dirty }
}

/** 阶段 1：zoom 目标解析（resolved pid / bounds / 尺寸）；窗口不存在或 pid 不匹配即失败。 */
async function resolveZoomTarget(ctx, cfg, exec, args) {
  const winList = await cuaCall('list_windows', { on_screen_only: true })
  rememberWindows(winList.windows || [])
  const hit = (winList.windows || []).find((w) => Number(w.window_id) === Number(args.window_id))
  if (!hit) {
    return { fail: { ok: false, result: `window_id ${args.window_id} 不在当前可见窗口列表中；请先 screen_observe 取得有效 window_id。` } }
  }
  if (isAgentOverlayWindow(hit)) {
    return { fail: { ok: false, result: `window_id ${args.window_id} 是插件光标覆盖层（${safeStr(hit.title || '', 60)}），不能作为截图目标。` } }
  }
  const hitPid = Number(hit.pid)
  if (args.pid !== undefined && args.pid !== null && args.pid !== ''
    && Number(args.pid) !== hitPid) {
    return { fail: { ok: false, result: `pid ${args.pid} 与 window_id ${args.window_id} 的实际 pid ${hitPid} 不一致；拒绝截图。` } }
  }
  const pid = hitPid
  if (!Number.isFinite(pid) || pid <= 0) {
    return { fail: { ok: false, result: `window_id ${args.window_id} 没有有效 pid；拒绝截图。` } }
  }
  const zoomTarget = hit

  const access = cachedDriverAccess()
  // 几何优先取当前快照的截图尺寸（同一 window 时最准确；避免为了尺寸再调
  // get_window_state——它会替换驱动 index map，让快照 token 失效）。
  const snap = getSnapshot()
  let size = null
  if (snap && Number(snap.pid) === pid && Number(snap.windowId) === Number(args.window_id)
    && snap.screenshotWidth && snap.screenshotHeight) {
    size = { screenshot_width: snap.screenshotWidth, screenshot_height: snap.screenshotHeight }
  } else if (zoomTarget?.bounds?.width && zoomTarget?.bounds?.height) {
    size = { screenshot_width: zoomTarget.bounds.width, screenshot_height: zoomTarget.bounds.height }
  } else {
    size = await observeWindowState(ctx, cfg, exec, { pid, window_id: args.window_id }, {
      pid,
      window_id: args.window_id,
      include_screenshot: true,
      max_elements: 1,
    }, access)
  }
  if (size && size.__desktopFallback) return { fallback: size.__desktopFallback }
  return { pid, zoomTarget, access, size }
}

/** 阶段 2：裁剪矩形钳制到窗口截图范围（请求区域；真实图像含驱动 padding，由 from_zoom 映射）。 */
function clampZoomCrop(size, args) {
  const w = size?.screenshot_width || 1
  const h = size?.screenshot_height || 1
  const x1 = args.x1 ?? 0
  const y1 = args.y1 ?? 0
  const x2 = args.x2 ?? w
  const y2 = args.y2 ?? h
  const cx1 = Math.max(0, Number(x1) || 0)
  const cy1 = Math.max(0, Number(y1) || 0)
  const cx2 = Math.max(cx1 + 1, Math.min(w, Number(x2) || w))
  const cy2 = Math.max(cy1 + 1, Math.min(h, Number(y2) || h))
  return { cx1, cy1, cx2, cy2, cropW: cx2 - cx1, cropH: cy2 - cy1 }
}

/** 阶段 3b：zoom 失败但整窗截图已到手 → 回退整窗原生直读；无图可退返回 null（调用方重抛原错）。 */
async function zoomFullWindowFallback(attachments, size, { w, h, windowId, access, err, cfg = null, forceImage = false }) {
  if (!size?.screenshot_png_b64) return null
  try {
    const bytes = buf(size.screenshot_png_b64)
    const hash = frameHashOf(bytes)
    const key = frameKey(size.pid || 0, windowId, 'zoom-full')
    if (shouldSkipFrame(cfg, key, hash, forceImage)) {
      return {
        ok: true,
        result: 'zoom 失败且整窗回退画面与上一帧相同：未重复附图片（需要时传 force_image=true）。',
        crop: { x: 0, y: 0, w, h }, fromZoom: false, coordinateSpace: 'window-screenshot-px',
        imageHash: hash, imageSkipped: true,
      }
    }
    const saved = await saveImageAttachment(attachments, {
      data: bytes,
      mediaType: size.screenshot_mime_type === 'image/jpeg' ? 'image/jpeg' : 'image/png',
      name: `screen-${windowId}-full.png`,
    }, { width: w, height: h })
    const image = withFrameMeta(saved, { hash, capturedWidth: w, capturedHeight: h })
    rememberFrame(key, hash)
    return {
      ok: true,
      result: `zoom 失败（${err.message}），已回退整窗截图直读（${image.width ?? w}×${image.height ?? h}px）。`
        + '本图坐标=窗口截图原图像素，可直接 computer_click(x=,y=)，不要加 from_zoom；整窗图可能被预览缩放，像素定位优先重新 screen_zoom 裁剪。' + accessNote(access),
      crop: { x: 0, y: 0, w, h },
      fromZoom: false,
      image,
      imageHash: hash,
      coordinateSpace: 'window-screenshot-px',
    }
  } catch {
    return null
  }
}

/**
 * 0.87+ 本地裁剪：对整窗 PNG 截图按请求区域裁剪，返回与 0.52 zoom 等价语义的
 * 区域图（fromZoom=true；插件负责 from_zoom 坐标映射）。非 PNG、解码失败或
 * 尺寸异常返回 null，由调用方回退整窗截图。
 */
async function zoomLocalCrop(attachments, state, {
  pid, windowId, zoomTarget, access, cfg, cx1, cy1, cx2, cy2, cropW, cropH,
  forceImage = false,
}) {
  const mime = state?.screenshot_mime_type === 'image/jpeg' ? 'image/jpeg' : 'image/png'
  if (!state?.screenshot_png_b64 || mime !== 'image/png') return null
  let bytes
  try { bytes = buf(state.screenshot_png_b64) } catch { return null }
  const header = readPngHeader(bytes)
  if (!header) return null
  const imgW = header.width
  const imgH = header.height
  if (!(imgW > 0) || !(imgH > 0)) return null
  // 0.87 的 ax 观察不返回 screenshot_width，resolveZoomTarget 可能退回
  // list_windows 的窗口 bounds（含边框，与真实截图差 1–2px）。裁剪必须以本次
  // 整窗 PNG 的实际像素空间为准，图内坐标才能 1:1 映射回窗口截图坐标。
  let cropped
  try {
    cropped = await cropPng(bytes, {
      x: cx1,
      y: cy1,
      w: Math.max(1, cropW),
      h: Math.max(1, cropH),
    })
  } catch { return null }
  const winRect = {
    x: cropped.rect.x,
    y: cropped.rect.y,
    w: cropped.rect.w,
    h: cropped.rect.h,
  }
  const hash = frameHashOf(cropped.png)
  const dedupKey = frameKey(pid, windowId, `zoom:${cx1},${cy1},${cx2},${cy2}`)
  // 即使本帧因去重未附图，也先登记映射（模型可能继续用上一张同内容图定位）。
  noteZoom(pid, windowId, {
    imageW: cropped.width,
    imageH: cropped.height,
    local: true,
    windowRect: winRect,
  })
  if (shouldSkipFrame(cfg, dedupKey, hash, forceImage)) {
    return {
      ok: true,
      result: '区域截图与上一帧相同：imageDedup=auto 未重复附图片；需要当前画面请传 force_image=true。'
        + '（本图由插件本地裁剪；from_zoom=true 仍可用上一张同内容图定位。）',
      crop: { x: cx1, y: cy1, w: cropW, h: cropH },
      fromZoom: true,
      screenOrigin: screenOriginOf(zoomTarget),
      coordinateSpace: 'zoom-image-px',
      imageHash: hash,
      imageSkipped: true,
    }
  }
  const saved = await saveImageAttachment(attachments, {
    data: cropped.png,
    mediaType: 'image/png',
    name: `screen-zoom-${windowId}.png`,
  }, { width: cropped.width, height: cropped.height })
  const image = withFrameMeta(saved, {
    hash,
    capturedWidth: cropped.width,
    capturedHeight: cropped.height,
  })
  rememberFrame(dedupKey, hash)
  return {
    ok: true,
    result: `区域截图完成（${cropped.width}×${cropped.height}px PNG；请求区域 (${cx1},${cy1}) ${cropW}×${cropH}；cua-driver 0.87+ 本地裁剪，无驱动 padding/缩放）。`
      + '本图坐标空间=zoom-image-px：直接把图内坐标传给 computer_click(x=,y=, from_zoom=true)，'
      + `插件按 1:1 换算回窗口截图坐标（图内 (0,0) ↔ 窗口 (${Math.round(winRect.x)},${Math.round(winRect.y)})）。`
      + `screenOrigin ${(() => { const o = screenOriginOf(zoomTarget); return o ? `(${o.x},${o.y})` : '(未知)' })()} 只用于屏幕绝对坐标，不是点击输入。` + accessNote(access),
    crop: { x: cx1, y: cy1, w: cropW, h: cropH },
    fromZoom: true,
    screenOrigin: screenOriginOf(zoomTarget),
    coordinateSpace: 'zoom-image-px',
    imageHash: hash,
    image,
  }
}

/**
 * screen_zoom —— 区域截图工具：裁剪窗口某区域（≤500px 宽 JPEG）直读。
 * 两种用法：①"放大某块区域细看"（小字、图标、图表）；
 * ②**定位原语**（树空/像素目标的定位环）：在图内语义确认目标，然后把图内坐标
 *   直接交给 computer_click(x=,y=,from_zoom=true)；驱动会按 padding/缩放换算回
 *   窗口截图坐标。插件不再用请求 crop 手算 scale——驱动 0.23.2 会加 20% padding
 *   并可能缩放，手算必然偏移。
 * @param {object} ctx
 * @param {object} args - { pid?, window_id, x1, y1, x2, y2 }
 */
export async function screenZoom(ctx, args, cfg, exec) {
  const startedGen = currentGeneration()
  const capable = await routeImageCapable(ctx, exec)
  if (!capable) {
    return { ok: false, result: '[model_image_unsupported] screen_zoom 需要当前对话模型支持图片输入（原生直读），请使用视觉模型（如 deepseek-flash）。' }
  }

  // 1. 目标解析（resolved pid / 屏幕原点 / 窗口尺寸）
  const resolved = await resolveZoomTarget(ctx, cfg, exec, args)
  if (resolved.fail) return resolved.fail
  if (resolved.fallback) return resolved.fallback
  const { pid, zoomTarget, access, size } = resolved

  // 2. 裁剪矩形 + 驱动硬上限（0.23.2：请求区域宽 ≤500px）
  const { cx1, cy1, cx2, cy2, cropW, cropH } = clampZoomCrop(size, args)
  const w = size.screenshot_width || 1
  const h = size.screenshot_height || 1
  if (cropW > 500) {
    return {
      ok: false,
      result: `请求区域宽 ${cropW}px > 500px（cua-driver zoom 上限）。请把 x2-x1 缩到 ≤500，或分块截图；不要重复同一请求。`,
    }
  }

  const attachments = ctx?.get?.('attachments')
  if (!attachments) return { ok: false, result: '当前环境未挂载 attachments 服务。' }

  // 3. 区域截图（失败但有整窗截图 → 回退整窗直读）
  // 新 zoom 失败后，旧 from_zoom 映射不再可信：先清掉该 pid 的 lastZoom。
  clearZoom(pid)
  // 0.52+ 的 zoom 要求同一窗口已有截图上下文（否则 screenshot_context_missing）。
  // ax 快照没有 capture 时补一次带截图读取；token 因此失效，坐标/from_zoom 不受影响。
  const caps = await cuaDriverCapabilities().catch(() => null)
  if (caps?.zoomTool === false) {
    // 0.87+ 移除驱动的 zoom 工具：先尝试本地裁剪整窗 PNG 截图（恢复区域直读与
    // from_zoom 语义，映射由插件 mapLocalZoomPoint 完成）；取不到 PNG/裁剪失败
    // 再回退整窗截图直读（fromZoom=false，明确告知模型不要用 from_zoom）。
    let shot = null
    try {
      const shotArgs = {
        pid,
        window_id: args.window_id,
        include_accessibility_tree: false,
        include_screenshot: true,
      }
      // 0.86.x 的 get_window_state 尚无 screenshot_format（传了会被判 unknown argument）。
      if (caps?.screenshotFormatArg === true) shotArgs.screenshot_format = 'png'
      shot = await cuaCall('get_window_state', withSession(shotArgs))
    } catch { /* 下方回退失败时给出明确错误 */ }
    const local = shot
      ? await zoomLocalCrop(attachments, shot, {
        pid, windowId: args.window_id, zoomTarget, access, cfg, cx1, cy1, cx2, cy2, cropW, cropH,
        forceImage: args.force_image === true,
      })
      : null
    if (local) {
      if (startedGen !== currentGeneration()) {
        return { ok: false, result: '[generation_stale] zoom 期间会话代次已变化（stop/resume/apply）：本次截图作废，请重新 screen_observe/screen_zoom。' }
      }
      clearInputUnconfirmed(pid, args.window_id)
      return local
    }
    const noZoomErr = new Error('cua-driver 0.87+ 无 zoom 工具')
    const fb = await zoomFullWindowFallback(attachments, { ...(size || {}), ...(shot || {}) }, {
      w, h, windowId: args.window_id, access, err: noZoomErr, cfg, forceImage: args.force_image === true,
    })
    if (fb) {
      if (startedGen !== currentGeneration()) {
        return { ok: false, result: '[generation_stale] zoom 期间会话代次已变化（stop/resume/apply）：本次截图作废，请重新 screen_observe/screen_zoom。' }
      }
      clearInputUnconfirmed(pid, args.window_id)
      return { ...fb, result: `cua-driver 0.87+ 已移除 zoom 工具，区域裁剪不可用，已回退整窗截图；${fb.result}` }
    }
    return { ok: false, result: `cua-driver 0.87+ 已移除 zoom 工具，且未能取得整窗截图回退（${noZoomErr.message}）；请使用 screen_observe。` }
  }
  if (caps?.pointerCapture === true) {
    await ensureCaptureContext(caps, pid, args.window_id, getSnapshot(), { markStaleWhenDifferent: false })
  }
  let zv
  try {
    zv = await cuaCall('zoom', withSession({
      pid,
      window_id: args.window_id,
      x1: cx1,
      y1: cy1,
      x2: cx2,
      y2: cy2,
    }))
  } catch (err) {
    if (err?.staleKind === 'generation_stale') throw err
    const fb = await zoomFullWindowFallback(attachments, size, { w, h, windowId: args.window_id, access, err, cfg, forceImage: args.force_image === true })
    if (fb) {
      if (startedGen !== currentGeneration()) {
        return { ok: false, result: '[generation_stale] zoom 期间会话代次已变化（stop/resume/apply）：本次截图作废，请重新 screen_observe/screen_zoom。' }
      }
      clearInputUnconfirmed(pid, args.window_id)
      return fb
    }
    throw err
  }

  // 4. 提交图片。返回图包含驱动自动加的 padding，且可能被缩放；真实映射由驱动
  //    的 from_zoom 完成，插件不再计算 cropW/imgW 之类的手工比例。
  const jpeg = buf(zv?.screenshot_png_b64)
  if (jpeg.byteLength === 0) return { ok: false, result: 'zoom 返回空图片。' }
  // 0.53 可能返回 PNG；0.23.2 是 JPEG。用归一化后的 mime，不再写死。
  const mime = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(zv?.mime_type)
    ? zv.mime_type : 'image/jpeg'
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg'
  const hash = frameHashOf(jpeg)
  const dedupKey = frameKey(pid, args.window_id, `zoom:${cx1},${cy1},${cx2},${cy2}`)
  if (shouldSkipFrame(cfg, dedupKey, hash, args.force_image === true)) {
    return {
      ok: true,
      result: '区域截图与上一帧相同：imageDedup=auto 未重复附图片；需要当前画面请传 force_image=true。',
      crop: { x: cx1, y: cy1, w: cropW, h: cropH },
      fromZoom: true,
      screenOrigin: screenOriginOf(zoomTarget),
      coordinateSpace: 'zoom-image-px',
      imageHash: hash,
      imageSkipped: true,
    }
  }
  const saved = await saveImageAttachment(attachments, {
    data: jpeg,
    mediaType: mime,
    name: `screen-zoom-${args.window_id}.${ext}`,
  }, { width: zv?.width, height: zv?.height })
  const image = withFrameMeta(saved, { hash, capturedWidth: Number(zv?.width) || Number(saved.width) || cropW, capturedHeight: Number(zv?.height) || Number(saved.height) || cropH })
  const imgW = Number(zv?.width) || Number(image.width) || cropW
  const imgH = Number(zv?.height) || Number(image.height) || cropH
  if (startedGen !== currentGeneration()) {
    return { ok: false, result: '[generation_stale] zoom 期间会话代次已变化（stop/resume/apply）：本次截图作废，请重新 screen_observe/screen_zoom。' }
  }
  rememberFrame(dedupKey, hash)
  noteZoom(pid, args.window_id, { imageW: imgW, imageH: imgH })
  clearInputUnconfirmed(pid, args.window_id)
  return {
    ok: true,
    result: `区域截图完成（${imgW}×${imgH}px ${mime === 'image/png' ? 'PNG' : 'JPEG'}；请求区域 (${cx1},${cy1}) ${cropW}×${cropH}）。`
      + '本图坐标空间=zoom-image-px：定位时直接把图内坐标传给 computer_click(x=,y=, from_zoom=true)，'
      + '由驱动换算回窗口截图坐标。驱动会自动加 20% padding 并可能缩放，因此不要用 crop 自己算比例；'
      + `screenOrigin ${(() => { const o = screenOriginOf(zoomTarget); return o ? `(${o.x},${o.y})` : '(未知)' })()} 只用于屏幕绝对坐标，不是点击输入。`,
    crop: { x: cx1, y: cy1, w: cropW, h: cropH },
    fromZoom: true,
    screenOrigin: screenOriginOf(zoomTarget),
    coordinateSpace: 'zoom-image-px',
    imageHash: hash,
    image,
  }
}
