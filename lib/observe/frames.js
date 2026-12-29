/**
 * observe/frames.js —— 截图字节 SHA-256 与可选重复帧跳过（per-Agent 有界缓存）。
 *
 * 只存 hash/时间，不存截图字节；与 AX 降噪（observe/diff.js）正交：
 * AX 降噪可被截图变化否决，但截图 hash 不替代快照 token/TTL/query 语义。
 */
import { createHash } from 'node:crypto'
import { currentRuntime } from '../runtimeState.js'

const FRAME_CACHE_MAX = 32

export function frameHashOf(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}

export function frameKey(pid, windowId, kind = '') {
  return `${Number(pid)}:${Number(windowId)}:${kind}`
}

export function getFrameRecord(key) {
  return key ? currentRuntime().frames.get(key) || null : null
}

/** imageDedup=auto（或 fastMode=balanced 自动启用）且同 key 上一帧字节相同 → 可跳过重复附件；force_image 可强制重发。 */
export function shouldSkipFrame(cfg, key, hash, forceImage = false) {
  const dedupOn = cfg?.imageDedup === 'auto' || cfg?.fastMode === 'balanced'
  if (!dedupOn || forceImage || !key) return false
  const hit = getFrameRecord(key)
  return Boolean(hit && hit.hash === hash)
}

export function rememberFrame(key, hash) {
  if (!key) return
  const frames = currentRuntime().frames
  frames.set(key, { hash, at: Date.now() })
  if (frames.size > FRAME_CACHE_MAX) frames.delete(frames.keys().next().value)
}

/** 给附件块附加 captured/delivered 尺寸与 sha256（不改变既有必需字段）。 */
export function withFrameMeta(image, { hash = null, capturedWidth = null, capturedHeight = null } = {}) {
  if (!image || typeof image !== 'object') return image
  const out = { ...image }
  if (hash) out.sha256 = hash
  const cw = Number(capturedWidth)
  const ch = Number(capturedHeight)
  if (cw > 0) out.capturedWidth = cw
  if (ch > 0) out.capturedHeight = ch
  if (Number(image.width) > 0) out.deliveredWidth = Number(image.width)
  if (Number(image.height) > 0) out.deliveredHeight = Number(image.height)
  return out
}
