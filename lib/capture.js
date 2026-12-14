/**
 * capture.js —— 0.52+ 像素动作前的窗口截图上下文预取（共享实现）。
 * actions 的 ensurePointerCapture 与 observe 的 screenZoom 复用同一流程：
 * capture-only 读取优先；旧驱动回退 max_elements:1 并标记 token 失效。
 */
import { cuaCall } from './cua.js'
import { markTokensStale } from './snapshot.js'

/**
 * @param {object} caps - cuaDriverCapabilities()
 * @param {number} pid
 * @param {number} windowId
 * @param {object|null} snap - 当前快照
 * @param {{fromZoom?:boolean, hasZoom?:boolean, markStaleWhenDifferent?:boolean}} opts
 * @returns {Promise<{skipped?:boolean,error?:string}>}
 */
export async function ensureCaptureContext(caps, pid, windowId, snap, {
  fromZoom = false, hasZoom = false, markStaleWhenDifferent = true,
} = {}) {
  if (caps?.pointerCapture !== true) return { skipped: true }
  const sameWindow = Boolean(snap)
    && Number(snap.pid) === Number(pid) && Number(snap.windowId) === Number(windowId)
  if (sameWindow && snap.pointerCaptureReady) return { skipped: true }
  // from_zoom 已经用 zoom 图建立了截图上下文；不要再替换。
  if (fromZoom && hasZoom) return { skipped: true }
  try {
    const captureOnly = caps?.captureOnly === true
    let st = await cuaCall('get_window_state', captureOnly
      ? { pid, window_id: windowId, include_accessibility_tree: false, include_screenshot: true }
      : { pid, window_id: windowId, include_screenshot: true, max_elements: 1 })
    if (captureOnly && !st?.screenshot_png_b64 && !st?.capture_id) {
      st = await cuaCall('get_window_state', {
        pid, window_id: windowId, include_screenshot: true, max_elements: 1,
      })
    }
    const fallback = !captureOnly || (!st?.screenshot_png_b64 && !st?.capture_id)
    if (fallback && (sameWindow || markStaleWhenDifferent)) markTokensStale()
    if (sameWindow) {
      snap.pointerCaptureReady = true
      snap.hasCapture = true
      if (st && st.capture_id) snap.captureId = st.capture_id
    }
    return {}
  } catch (err) {
    return { error: String(err?.message || err).slice(0, 240) }
  }
}
