/**
 * inputGap.js —— 可选输入空隙门禁（inputGapMs，默认 0=off）。
 *
 * 只覆盖“可能发送前台/系统输入”的动作入口（显式 foreground/modifier、
 * deliveryMode=foreground/auto 的 driver 投递、私有 SendInput、真实指针、激活/前置）。
 * inputGapMs=0 时不调用 probe，零开销；>0 时复用 backgroundInput 的 GetLastInputInfo 预检。
 * 明确边界：GetLastInputInfo 不是安全边界，无法判断用户是否正在手势中。
 */
import { waitForInputGap } from './backgroundInput.js'

/** 该动作是否可能在本次投递中走前台/系统输入（用于决定是否检查输入空隙）。 */
export function needsInputGap(cfg, explicitForeground = false) {
  if (!(Number(cfg?.inputGapMs) > 0)) return false
  if (explicitForeground === true) return true
  const mode = cfg?.deliveryMode || 'auto'
  return mode !== 'background'
}

/**
 * 前台/系统输入前等待用户停止键鼠输入；返回 null 表示放行，否则返回拒绝回执。
 * @returns {Promise<{ok:false,result:string}|null>}
 */
export async function inputGapGate(cfg, target, label) {
  if (!(Number(cfg?.inputGapMs) > 0)) return null
  const gate = await waitForInputGap(cfg, target)
  if (gate.ok) return null
  const code = gate.code || 'USER_ACTIVE'
  const detail = gate.idleMs >= 0 && gate.gapMs > 0
    ? `最近键鼠输入 ${gate.idleMs}ms < 要求 ${gate.gapMs}ms`
    : '最近键鼠输入仍活跃'
  return {
    ok: false,
    result: `✗ [${code}] ${detail}；本次未发送${label}。`
      + '请先停止键鼠或等待用户；不要连续重试。',
  }
}
