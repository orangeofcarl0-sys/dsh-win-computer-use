/**
 * lifecycle.js —— 插件 apply / 卸载 / computer_stop 的进程级状态与持久 helper 清理入口。
 *
 * 所有持久 sidecar/transport 的停止集中在这里，避免 index.js / ops.js 各自维护一份
 * 易漂移的清单；computer_stop 需要先经 transport 发 end_session，再由 ops 在之后
 * 调用 stopDriverTransport。
 */
import { resetRuntimeState } from './runtimeState.js'
import { resetWindowMap } from './windowMap.js'
import { resetCursorMotion } from './human.js'
import { resetBackgroundInput, stopBackgroundInput } from './backgroundInput.js'
import { stopNativeUia } from './ptc/native.js'
import { stopPasswordScan } from './passwordScan.js'
import { stopPrivateDrag } from './privateDrag.js'
import { stopDefaultTransport } from './driver/transport.js'
import { resetNativeButtonTrigger } from './nativeButtonTrigger.js'
import { resetPolicySession } from './policy.js'
import { stopOcr } from './visual/ocr.js'
import { stopPixelProbe } from './visual/pixel.js'

/** 停止插件自有 PowerShell sidecar（不触碰驱动 MCP transport）。 */
export function stopSidecarHelpers() {
  try { stopPrivateDrag() } catch { /* ignore */ }
  try { stopNativeUia() } catch { /* ignore */ }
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
  resetWindowMap()
  resetCursorMotion()
  resetBackgroundInput()
  stopPersistentHelpers(reason)
  resetNativeButtonTrigger()
  resetPolicySession()
}

/** 插件卸载/dispose：尽力恢复后台输入并停止全部 helper，同时丢弃会话状态。 */
export async function disposePluginResources(reason = 'plugin dispose') {
  const background = stopBackgroundInput().catch(() => undefined)
  resetRuntimeState()
  resetWindowMap()
  resetCursorMotion()
  resetNativeButtonTrigger()
  resetPolicySession()
  stopPersistentHelpers(reason)
  await background
}
