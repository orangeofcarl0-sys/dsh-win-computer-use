/**
 * warm.js —— PTC sidecar 预热（UIA scroll/text + background-input helper）。
 *
 * 只在真实 driver transport 的 Windows 运行中生效：单元测试使用的 cua.js 桩没有
 * isRealDriverTransport（或返回 false），因此不会拉起真实 PowerShell。
 * 失败静默；sidecar 的实际请求路径保持不变（可用时直接 ready，不可用时照常重建）。
 *
 * 触发点：PTC getState 成功之后（首次观察时调用一次；sidecar 空闲退出后下次观察会重新预热）。
 * 不在首次 dispatch/能力清单时触发，避免与首个 list_apps / driver 冷启动争抢 CPU。
 */
export async function warmPtcSidecars() {
  try {
    if (process.platform !== 'win32') return
    const cua = await import('../cua.js').catch(() => null)
    if (typeof cua?.isRealDriverTransport !== 'function' || !cua.isRealDriverTransport()) return
    const native = await import('./native.js').catch(() => null)
    try { native?.warmNativeUia?.() } catch { /* ignore */ }
    const bg = await import('../backgroundInput.js').catch(() => null)
    try { bg?.warmBackgroundHelper?.() } catch { /* ignore */ }
  } catch { /* ignore */ }
}
