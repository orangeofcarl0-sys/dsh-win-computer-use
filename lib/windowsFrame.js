/**
 * windowsFrame.js —— DWM 扩展外框只读诊断（按需、缓存；不改变驱动截图/点击坐标默认空间）。
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { currentRuntime } from './runtimeState.js'
import { IS_WINDOWS, runSidecarJson } from './sidecar.js'

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'tools', 'dwm-frame.ps1')
const CACHE_MAX = 32
const CACHE_TTL_MS = 30_000

export async function getWindowFrameInfo(hwnd, { timeoutMs = 2500, spawnFn = null } = {}) {
  const id = Number(hwnd)
  if (!Number.isFinite(id) || id <= 0) {
    return { ok: false, code: 'bad_hwnd', error: 'invalid hwnd' }
  }
  // 测试/嵌入方可用 spawnFn 注入 mock（与 runSidecarJson 的 customSpawn 语义一致）；生产无注入时保持平台守卫。
  if (!IS_WINDOWS && !spawnFn) return { ok: false, code: 'unsupported_platform', error: 'DWM frame info is Windows-only' }
  const cache = currentRuntime().windowFrames
  const now = Date.now()
  const hit = cache.get(id)
  if (hit && now - hit.at <= CACHE_TTL_MS) return hit.value
  const res = await runSidecarJson({
    scriptPath: SCRIPT,
    args: ['-Hwnd', String(id)],
    timeoutMs,
    spawnFn: spawnFn || undefined,
    minTimeoutMs: 500,
    label: 'DWM frame',
  })
  let value
  if (res.status === 'ok' && res.value && typeof res.value === 'object') {
    value = res.value
  } else {
    value = { ok: false, code: res.code || res.status || 'dwm_frame_unavailable', error: String(res.error || res.status || 'unavailable') }
  }
  cache.set(id, { at: now, value })
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value)
  return value
}
