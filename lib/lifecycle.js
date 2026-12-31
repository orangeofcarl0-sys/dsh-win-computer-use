/**
 * lifecycle.js —— 插件 apply / 卸载 / computer_stop 的进程级状态与持久 helper 清理入口。
 *
 * 所有持久 sidecar/transport 的停止集中在这里，避免 index.js / ops.js 各自维护一份
 * 易漂移的清单；computer_stop 需要先经 transport 发 end_session，再由 ops 在之后
 * 调用 stopDriverTransport。
 */
import { resetRuntimeState } from './runtimeState.js'
import { resetOwnInjections } from './activity.js'
import { resetWindowMap } from './windowMap.js'
import { resetCursorMotion } from './human.js'
import { resetBackgroundInput, stopBackgroundInput } from './backgroundInput.js'
import { stopNativeUia } from './ptc/native.js'
import { stopUiaPatterns } from './uiaPatterns.js'
import { stopPasswordScan } from './passwordScan.js'
import { stopPrivateDrag } from './privateDrag.js'
import { stopDefaultTransport } from './driver/transport.js'
import { resetNativeButtonTrigger } from './nativeButtonTrigger.js'
import { resetPolicySession } from './policy.js'
import { stopOcr } from './visual/ocr.js'
import { stopPixelProbe } from './visual/pixel.js'
import { cuaCall, CUA_SESSION } from './cua.js'
import { endLocalVerifySession } from './verifyLocal.js'

/** waitBounded 超时哨兵（底层 promise 仍可能继续，调用方须保证其错误已吞掉）。 */
export const WAIT_TIMED_OUT = Symbol('wait_timed_out')

/**
 * 等待 promise 最多 ms 毫秒；超时返回 WAIT_TIMED_OUT，不取消底层操作。
 * 用于 stop/dispose 的会话收尾：cuaCall 内层的能力探测可能先于 rawCall 超时阻塞，
 * 仅给 rawCall 传 timeoutMs 不足以保证清理路径及时返回。
 */
export async function waitBounded(promise, ms) {
  const limit = Math.max(1, Number(ms) || 1)
  let timer = null
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(WAIT_TIMED_OUT), limit)
  })
  try {
    return await Promise.race([promise, timeout])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

/** 停止插件自有 PowerShell sidecar（不触碰驱动 MCP transport）。 */
export function stopSidecarHelpers() {
  try { stopPrivateDrag() } catch { /* ignore */ }
  try { stopNativeUia() } catch { /* ignore */ }
  try { stopUiaPatterns() } catch { /* ignore */ }
  try { stopPasswordScan() } catch { /* ignore */ }
  try { stopOcr() } catch { /* ignore */ }
  try { stopPixelProbe() } catch { /* ignore */ }
}

/** 停止驱动持久 transport（computer_stop 在 end_session 之后调用）。 */
export function stopDriverTransport(reason = 'plugin dispose') {
  try { stopDefaultTransport(reason) } catch { /* ignore */ }
}

/** 停止全部持久 helper：sidecar + MCP transport。 */
export function stopPersistentHelpers(reason = 'plugin dispose') {
  stopSidecarHelpers()
  stopDriverTransport(reason)
}

/** apply 入口：换代会话状态并停止上一轮持久 helper（保持既有 apply 重置顺序）。 */
export function resetSessionForApply(reason = 'plugin apply') {
  resetRuntimeState()
  resetOwnInjections()
  resetWindowMap()
  resetCursorMotion()
  resetBackgroundInput()
  stopPersistentHelpers(reason)
  resetNativeButtonTrigger()
  resetPolicySession()
}

/** 插件卸载/dispose：尽力结束驱动会话并停止全部 helper，同时丢弃会话状态。 */
export async function disposePluginResources(reason = 'plugin dispose') {
  const background = stopBackgroundInput().catch(() => undefined)
  // 先尽力结束主/本地验证 session（总预算约 1.5s、失败不影响卸载），再停止 transport/helper。
  // waitBounded 包住整个 cuaCall（含 ensureDriverInfo），避免驱动探测阻塞卸载。
  const started = Date.now()
  let mainSettled = false
  const mainEnd = cuaCall('end_session', { session: CUA_SESSION }, { timeoutMs: 1000 })
    .catch(() => undefined)
    .finally(() => { mainSettled = true })
  await waitBounded(mainEnd, 1000)
  if (mainSettled) {
    const remaining = Math.max(100, 1500 - (Date.now() - started))
    await waitBounded(endLocalVerifySession(remaining).catch(() => undefined), remaining)
  }
  resetRuntimeState()
  resetOwnInjections()
  resetWindowMap()
  resetCursorMotion()
  resetNativeButtonTrigger()
  resetPolicySession()
  stopPersistentHelpers(reason)
  await background
}
