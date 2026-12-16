/**
 * authorize.js —— 动作策略授权共享入口（runGuarded 与 PTC native 动作共用）。
 * 只做 evaluatePolicy → 审计日志 → resolvePolicyDecision 的投影；不改变策略语义。
 */
import { evaluatePolicy, resolvePolicyDecision } from './policy.js'
import { logPolicyDecision } from './trajectory.js'

/**
 * @returns {Promise<{ok:true, decision:object, policyNote?:string} | {ok:false, kind:'deny'|'ask', code?:string, rule?:string, reason:string, decision:object}>}
 */
export async function authorizeAction({ cfg, ctx, exec, tool, args = {}, snapshot = null, origin = 'main' }) {
  const decision = evaluatePolicy(cfg, { tool, args, snapshot, origin })
  if (decision) logPolicyDecision({ tool, origin, ...decision })
  if (decision?.decision === 'deny') {
    return {
      ok: false, kind: 'deny', code: decision.code, rule: decision.rule,
      reason: decision.reason, decision,
    }
  }
  if (decision?.decision === 'ask') {
    const approved = await resolvePolicyDecision(ctx, exec, decision, {
      timeoutMs: cfg?.autonomy?.approvalTimeoutMs,
    })
    if (!approved.ok) {
      return {
        ok: false, kind: 'ask', code: approved.code, rule: decision.rule,
        reason: approved.reason, decision,
      }
    }
    return { ok: true, decision, policyNote: approved.note || '' }
  }
  return { ok: true, decision }
}
