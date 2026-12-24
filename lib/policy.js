/**
 * policy.js —— 自治策略契约：auto / locked / guarded 的确定性判定。
 *
 * 立场：语义层借官方 CUA 的“身份、作用域、撤销、审计”，交互层坚持本仓库的
 * “用户无感、自动作用、基本安全”。因此：
 *   - auto（默认）：零 userQuestions；blockedApps 拒绝，sensitiveApps 只读，
 *     子 Agent 默认不能移动真实指针；
 *   - locked：只允许 allowedApps 内的应用；禁真实指针/委派；无 allowedApps 时 fail-closed；
 *   - guarded（显式 opt-in）：只对 sensitiveApps 操作与真实指针做会话级询问，
 *     子 Agent 不能询问，服务缺失/取消一律 fail-closed。
 *
 * evaluatePolicy 是纯函数：不读全局快照、不 spawn、不网络、不询问；
 * 运行时只由调用方传入 snapshot/args/origin。resolvePolicyDecision 只处理
 * guarded 的 userQuestions 与进程内会话缓存。
 */

import { APP_ACTION_TOOLS, LOCKED_DENY_TOOLS } from './toolCatalog.js'
import { classifySystemInput, describeSystemInputReasons, systemInputApproval } from './systemInput.js'

const MODES = new Set(['auto', 'locked', 'guarded'])

const APPROVAL_LABELS = Object.freeze({
  appApprove: '允许本会话',
  appReject: '拒绝',
  pointerApprove: '允许本会话',
  pointerReject: '拒绝',
})

/**
 * guarded 会话缓存：按 Agent 隔离 approval.key -> 'allow' | 'deny'。
 * 用 WeakMap 避免跨会话/子 Agent 继承，也不阻止 Agent 被回收；apply/stop 重建。
 * 没有 agent 的嵌入式/旧调用退回独立匿名表（仍不与其他 Agent 共享）。
 */
let sessionDecisions = new WeakMap()
const anonymousDecisions = new Map()

function decisionsFor(exec) {
  const agent = exec?.agent
  if (agent && typeof agent === 'object') {
    let map = sessionDecisions.get(agent)
    if (!map) {
      map = new Map()
      sessionDecisions.set(agent, map)
    }
    return map
  }
  return anonymousDecisions
}

/** 清空 guarded 的会话级批准（apply / computer_stop 调用）。 */
export function resetPolicySession() {
  sessionDecisions = new WeakMap()
  anonymousDecisions.clear()
}

/** 路径形状的 bundle_id（旧调用方把 launch_path 塞进 bundle_id）：兼容映射到 launchPath。 */
function looksLikeLaunchPath(value) {
  const s = String(value || '').trim()
  return Boolean(s) && (/[\\/]/.test(s) || /\.exe$/i.test(s) || /^shell:appsFolder\\/i.test(s))
}

function stringList(value) {
  if (!Array.isArray(value)) return []
  const out = []
  for (const item of value) {
    if (typeof item !== 'string') continue
    const s = item.trim()
    if (s && !out.includes(s)) out.push(s)
  }
  return out
}

/**
 * 归一化 autonomy 配置；嵌套默认值在这里补齐（宿主/测试 harness 可能只给部分字段）。
 * locked 是预设：强制禁真实指针、禁委派、禁子 Agent 真实指针。
 */
export function normalizeAutonomy(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const sub = r.subagents && typeof r.subagents === 'object' ? r.subagents : {}
  const mode = MODES.has(r.mode) ? r.mode : 'auto'
  const locked = mode === 'locked'
  const rawTimeout = r.approvalTimeoutMs
  const approvalTimeoutMs = Number.isInteger(rawTimeout) && rawTimeout >= 1 && rawTimeout <= 2147483647
    ? rawTimeout
    : false
  // locked 不自动强制 systemInput=deny（保持 locked 既有语义）；需要严格无系统输入时显式配置。
  const systemInput = ['auto', 'ask', 'deny'].includes(r.systemInput) ? r.systemInput : 'auto'
  return {
    mode,
    blockedApps: stringList(r.blockedApps),
    sensitiveApps: stringList(r.sensitiveApps),
    realPointer: locked || r.realPointer === 'deny' ? 'deny' : 'auto',
    systemInput,
    subagents: {
      realPointer: locked || sub.realPointer !== 'inherit' ? 'deny' : 'inherit',
      delegation: locked || sub.delegation === 'deny' ? 'deny' : 'allow',
    },
    approvalTimeoutMs,
  }
}

function sameWindow(snapshot, args) {
  if (!snapshot) return false
  if (args?.pid !== undefined && args.pid !== null && Number(args.pid) !== Number(snapshot.pid)) return false
  if (args?.window_id !== undefined && args.window_id !== null && Number(args.window_id) !== Number(snapshot.windowId)) return false
  return true
}

/**
 * 应用身份记录：name 是显示/精确匹配名；bundleId/launchPath 是可选稳定身份。
 * 缺失字段为空串，调用方不得据此猜测。
 */
export function appIdentityRecord(tool, args, snapshot) {
  const empty = { name: '', bundleId: '', launchPath: '' }
  if (tool === 'app_launch') {
    const name = typeof args?.name === 'string' ? args.name.trim() : ''
    const bundleId = typeof args?.bundle_id === 'string' ? args.bundle_id.trim() : ''
    const explicitPath = typeof args?.launch_path === 'string' ? args.launch_path.trim() : ''
    const launchPath = explicitPath || (looksLikeLaunchPath(bundleId) ? bundleId : '')
    return { name, bundleId, launchPath }
  }
  if (!APP_ACTION_TOOLS.has(tool)) return empty
  if (!sameWindow(snapshot, args)) return empty
  const bundleId = typeof snapshot?.bundleId === 'string' ? snapshot.bundleId : ''
  const explicitPath = typeof snapshot?.launchPath === 'string' ? snapshot.launchPath : ''
  return {
    name: typeof snapshot?.appName === 'string' ? snapshot.appName : '',
    bundleId,
    launchPath: explicitPath || (looksLikeLaunchPath(bundleId) ? bundleId : ''),
  }
}

/** 策略名单匹配：普通字符串按应用名精确匹配；`aumid:`/`path:` 前缀匹配稳定身份。 */
export function matchesAppList(list, identity) {
  if (!Array.isArray(list) || list.length === 0) return false
  const name = String(identity?.name || '')
  const bundleId = String(identity?.bundleId || '')
  const launchPath = String(identity?.launchPath || '')
  const pathLc = launchPath.toLowerCase()
  for (const raw of list) {
    const entry = String(raw || '').trim()
    if (!entry) continue
    const aumid = entry.match(/^aumid:(.+)$/i)
    if (aumid) {
      if (bundleId && bundleId === aumid[1]) return true
      continue
    }
    const path = entry.match(/^path:(.+)$/i)
    if (path) {
      if (pathLc && pathLc === path[1].toLowerCase()) return true
      continue
    }
    // 兼容直接写可执行路径的名单项（含分隔符或以 .exe 结尾）。
    if (/[\\/]/.test(entry) || /\.exe$/i.test(entry)) {
      if (pathLc && pathLc === entry.toLowerCase()) return true
      continue
    }
    if (name && name === entry) return true
  }
  return false
}

export function appDisplayName(identity) {
  return String(identity?.name || identity?.bundleId || identity?.launchPath || '')
}

function deny(code, reason, extra = {}) {
  return { decision: 'deny', rule: code, code, reason: `[${code}] ${reason}`, ...extra }
}

function ask(code, reason, approval, extra = {}) {
  return { decision: 'ask', rule: code, code, reason: `[${code}] ${reason}`, approval, ...extra }
}

function allow(rule = 'default') {
  return { decision: 'allow', rule }
}

/**
 * 纯策略判定。
 * @param {object} cfg - 插件内部 cfg（读取 autonomy / allowedApps）
 * @param {object} input - { tool, args, snapshot, origin, skipSystemInput? }
 * @returns {{decision:'allow'|'deny'|'ask', rule:string, code?:string, app?:string, reason?:string, approval?:object, approvals?:object[]}}
 */
export function evaluatePolicy(cfg, { tool, args = {}, snapshot = null, origin = 'main', skipSystemInput = false } = {}) {
  const autonomy = cfg?.autonomy || normalizeAutonomy()
  const allowedApps = Array.isArray(cfg?.allowedApps) ? cfg.allowedApps : []
  const a = args && typeof args === 'object' ? args : {}
  const mode = autonomy.mode
  const identity = appIdentityRecord(tool, a, snapshot)
  const app = appDisplayName(identity)
  const appAction = APP_ACTION_TOOLS.has(tool) || tool === 'app_launch'
  const subagent = origin === 'subagent'
  const asks = []

  // 1. locked：只允许 allowedApps；无 allowlist 时所有应用动作 fail-closed。
  if (mode === 'locked') {
    if (tool === 'computer_task') {
      return deny('policy_delegation_denied', 'locked 模式禁止 computer_task 委派。')
    }
    if (LOCKED_DENY_TOOLS.has(tool)) {
      return deny('policy_locked', 'locked 模式拒绝剪贴板读写。')
    }
    if (appAction) {
      if (allowedApps.length === 0) {
        return deny('policy_locked_no_allowlist',
          'locked 模式要求 allowedApps 非空；当前为空，所有应用操作已拒绝（观察仍可用）。', { app })
      }
      if (!app) {
        return deny('policy_locked', 'locked 模式无法确认目标应用在 allowedApps 内，已拒绝。')
      }
      if (!matchesAppList(allowedApps, identity)) {
        return deny('policy_locked', `应用 "${app}" 不在 allowedApps 内；locked 模式已拒绝。`, { app })
      }
    }
  }

  // 2. blockedApps：永久拒绝该应用的操作；观察仍可用。
  if (appAction && app && matchesAppList(autonomy.blockedApps, identity)) {
    return deny('policy_blocked_app',
      `应用 "${app}" 在 autonomy.blockedApps 中；观察仍可用，操作已拒绝。`, { app })
  }

  // 3. 现有 allowedApps 作用域：补齐 guard 未覆盖的 menu/hover/activate/launch。
  if (appAction && allowedApps.length > 0) {
    if (!app) {
      return deny('policy_not_allowlisted',
        'allowedApps 非空，但当前动作无法确认目标应用；已拒绝。')
    }
    if (!matchesAppList(allowedApps, identity)) {
      return deny('policy_not_allowlisted', `应用 "${app}" 不在 allowedApps 内；已拒绝。`, { app })
    }
  }

  // 4. sensitiveApps：auto/locked 只读；guarded 会话级询问（累积到 asks，随后与系统输入策略一起审批）。
  if (appAction && app && matchesAppList(autonomy.sensitiveApps, identity)) {
    if (mode === 'guarded') {
      if (subagent) {
        return deny('policy_subagent_app',
          '子 Agent 不能申请敏感应用权限；请由主 Agent 操作。', { app })
      }
      asks.push(ask('policy_sensitive_app',
        `应用 "${app}" 在 autonomy.sensitiveApps 中；本会话是否允许操作？`, {
          key: `app:${app}`,
          kind: 'app',
          app,
          question: `允许本会话操作应用 "${app}" 吗？`,
          detail: '仅本次 dsh 会话有效；不会保存。拒绝后本会话不再询问。',
          approve: APPROVAL_LABELS.appApprove,
          reject: APPROVAL_LABELS.appReject,
        }, { app }))
    } else {
      return deny('policy_sensitive_app',
        `应用 "${app}" 在 autonomy.sensitiveApps 中；${mode} 模式只读，操作已拒绝。`
        + '要操作请切到 guarded 或把应用移出 sensitiveApps。', { app })
    }
  }

  // 5. 真实指针：子 Agent 默认 deny；locked/显式 deny 一律拒绝；guarded 会话级询问。
  if (tool === 'computer_hover' && a.real === true) {
    if (subagent && autonomy.subagents.realPointer === 'deny') {
      return deny('policy_subagent_pointer',
        '子 Agent 不能移动真实鼠标指针；请用虚拟悬停/点击，或由主 Agent 执行。')
    }
    if (autonomy.realPointer === 'deny') {
      return deny('policy_real_pointer_denied',
        'autonomy.realPointer=deny；真实指针已拒绝，虚拟悬停仍可用。')
    }
    if (mode === 'guarded') {
      if (subagent) {
        return deny('policy_subagent_pointer', '子 Agent 不能申请真实指针权限。')
      }
      asks.push(ask('policy_real_pointer', '本会话是否允许移动真实鼠标指针？', {
        key: 'pointer:real',
        kind: 'pointer',
        question: '允许本会话移动真实鼠标指针吗？',
        detail: '仅本次 dsh 会话有效；不会保存。拒绝后本会话不再询问。',
        approve: APPROVAL_LABELS.pointerApprove,
        reject: APPROVAL_LABELS.pointerReject,
      }))
    }
  }

  // 5b. 系统输入策略（autonomy.systemInput）：auto 保持现状；ask 会话级询问；deny fail-closed。
  // 位置在硬拒绝规则之后、询问/允许之前：deny 优先于任何询问；locked 不自动强制 deny。
  if (!skipSystemInput) {
    const sys = classifySystemInput(tool, a, cfg, snapshot)
    if (sys.required) {
      const policy = autonomy.systemInput || 'auto'
      if (policy === 'deny') {
        return deny('policy_system_input_denied',
          `autonomy.systemInput=deny；${describeSystemInputReasons(sys.reasons)} 属于系统输入，已拒绝（本次未发送）。`
          + '后台 UIA/PostMessage、B0 消息与只读操作仍可用；窗口激活/焦点管理不受此策略限制。')
      }
      if (policy === 'ask') {
        if (subagent) {
          return deny('policy_subagent_system_input',
            '子 Agent 不能在 autonomy.systemInput=ask 下申请系统输入；请由主 Agent 操作，或改用后台路径。')
        }
        // guarded 的真实指针询问已覆盖 hover(real=true)，不再重复询问同一动作。
        const pointerCovered = asks.some((item) => item.rule === 'policy_real_pointer')
        if (!pointerCovered) {
          asks.push(ask('policy_system_input',
            `当前动作涉及系统输入（${describeSystemInputReasons(sys.reasons)}）；本会话是否允许使用系统键鼠输入？`,
            systemInputApproval()))
        }
      }
    }
  }

  // 6. 委派：子 Agent 不能再次委派；locked/显式 deny 拒绝。
  if (tool === 'computer_task') {
    if (subagent) {
      return deny('policy_delegation_denied', '子 Agent 不能再委派 computer_task。')
    }
    if (autonomy.subagents.delegation === 'deny') {
      return deny('policy_delegation_denied', 'autonomy.subagents.delegation=deny；已拒绝委派。')
    }
  }

  if (asks.length > 0) {
    const first = asks[0]
    return {
      decision: 'ask',
      rule: first.rule,
      code: first.code,
      reason: asks.map((item) => item.reason).join(' '),
      approval: first.approval,
      approvals: asks.map((item) => item.approval),
      ...(first.app ? { app: first.app } : {}),
    }
  }

  return allow()
}

/**
 * deliveryMode=auto 的隐式 L2/L3 升级前策略判定（纯函数）。
 * 只有升级真正需要系统输入时才调用：auto 放行；deny 禁止升级；ask 会话级询问（子 Agent 拒绝）。
 */
export function evaluateSystemInputEscalation(cfg, { origin = 'main' } = {}) {
  const autonomy = cfg?.autonomy || normalizeAutonomy()
  const policy = autonomy.systemInput || 'auto'
  if (policy === 'auto') return allow()
  if (policy === 'deny') {
    return deny('policy_system_input_denied',
      'autonomy.systemInput=deny；已禁止后台投递不可用时自动前台升级（本次未发送）。'
      + '后台路径已尝试但不可用；请先确认窗口/前台状态或改用控件路径，不要重复同一动作。')
  }
  if (origin === 'subagent') {
    return deny('policy_subagent_system_input',
      '子 Agent 不能在 autonomy.systemInput=ask 下申请系统输入；请由主 Agent 操作。')
  }
  return ask('policy_system_input',
    '后台投递不可用，自动前台升级属于系统输入；本会话是否允许使用系统键鼠输入？',
    systemInputApproval())
}

function approvalSubject(approval) {
  if (approval?.kind === 'system-input') return '系统键鼠输入'
  return approval?.kind === 'app' && approval.app ? `应用 "${approval.app}"` : '真实指针'
}

function approvalIdOf(approval) {
  if (approval?.kind === 'app') return 'cua-policy-app'
  if (approval?.kind === 'system-input') return 'cua-policy-system-input'
  return 'cua-policy-pointer'
}

/**
 * 处理策略询问：会话缓存 → 子 Agent 拒绝 → userQuestions 询问 → 缓存结果。
 * 一个决策可携带多个 approvals（如 guarded 敏感应用 + systemInput=ask）；
 * 逐个解析，任一失败即 fail-closed。auto/locked 不会产生 ask。
 * @param {object} ctx - Cordis 上下文（取 userQuestions）
 * @param {object} exec - 工具执行上下文（agent/signal）
 * @param {object} decision - evaluatePolicy 返回的 ask 决策
 * @param {{ timeoutMs?: number|false }} [options] - 可选审批超时（仅正整数时传给宿主）
 * @returns {Promise<{ok:boolean, code?:string, reason?:string}>}
 */
export async function resolvePolicyDecision(ctx, exec, decision, options = {}) {
  if (!decision || decision.decision !== 'ask') return { ok: true }
  const approvals = Array.isArray(decision.approvals) && decision.approvals.length > 0
    ? decision.approvals
    : [decision.approval]
  const firstApproval = approvals[0]
  if (!firstApproval?.key) {
    return { ok: false, code: 'policy_approval_unavailable',
      reason: '[policy_approval_unavailable] 策略询问缺少审批标识，已拒绝。' }
  }

  // 子 Agent 一律不能继承/读取主 Agent 的缓存批准，也不能发起询问。
  if (exec?.agent?.session?.header?.origin === 'subagent') {
    return { ok: false, code: 'policy_approval_unavailable',
      reason: '[policy_approval_unavailable] 子 Agent 不能请求用户批准；请由主 Agent 操作。' }
  }

  for (const approval of approvals) {
    if (!approval?.key) {
      return { ok: false, code: 'policy_approval_unavailable',
        reason: '[policy_approval_unavailable] 策略询问缺少审批标识，已拒绝。' }
    }
    const decisions = decisionsFor(exec)
    const cached = decisions.get(approval.key)
    if (cached === 'allow') continue
    if (cached === 'deny') {
      return { ok: false, code: 'policy_approval_denied',
        reason: `[policy_approval_denied] 本会话已拒绝${approvalSubject(approval)}。` }
    }

    const questions = ctx?.get?.('userQuestions')
    if (!questions || typeof questions.ask !== 'function') {
      return { ok: false, code: 'policy_approval_unavailable',
        reason: '[policy_approval_unavailable] 策略询问需要 userQuestions 服务；当前不可用，已拒绝。' }
    }
    const agent = exec?.agent
    if (!agent) {
      return { ok: false, code: 'policy_approval_unavailable',
        reason: '[policy_approval_unavailable] 缺少 agent 上下文，无法请求批准。' }
    }

    const timeoutMs = Number.isInteger(options?.timeoutMs) && options.timeoutMs >= 1 && options.timeoutMs <= 2147483647
      ? options.timeoutMs
      : undefined
    const id = approvalIdOf(approval)
    try {
      const result = await questions.ask({
        agent,
        signal: exec?.signal,
        ...(timeoutMs === undefined ? {} : { timeoutMs }),
        questions: [{
          id,
          question: approval.question,
          detail: approval.detail,
          options: [{ label: approval.approve }, { label: approval.reject }],
          intent: {
            kind: 'approval',
            approve: approval.approve,
            reject: approval.reject,
            ...(approval.kind === 'app' && approval.app ? { subject: { name: approval.app } } : {}),
          },
        }],
      })
      const answer = Array.isArray(result?.answers)
        ? result.answers.find((item) => item?.id === id)
        : null
      const allowed = Boolean(answer
        && !String(answer.custom || '').trim()
        && Array.isArray(answer.selected)
        && answer.selected.length === 1
        && answer.selected[0] === approval.approve)
      decisions.set(approval.key, allowed ? 'allow' : 'deny')
      if (!allowed) {
        return { ok: false, code: 'policy_approval_denied',
          reason: `[policy_approval_denied] 用户拒绝了${approvalSubject(approval)}的本会话权限。` }
      }
    } catch (error) {
      const errorCode = String(error?.code || '')
      if (errorCode === 'ASK_TIMED_OUT') {
        return { ok: false, code: 'policy_approval_timeout',
          reason: '[policy_approval_timeout] 策略询问超时，未获用户批准；本次操作已拒绝且不缓存决定。' }
      }
      if (errorCode === 'ASK_CANCELLED') {
        decisions.set(approval.key, 'deny')
        return { ok: false, code: 'policy_approval_cancelled',
          reason: '[policy_approval_cancelled] 用户取消了策略询问；本次操作已拒绝。' }
      }
      return { ok: false, code: 'policy_approval_unavailable',
        reason: `[policy_approval_unavailable] 策略询问失败：${String(error?.message || error).slice(0, 160)}` }
    }
  }
  return { ok: true }
}

/** `computer_do status` 的一行策略摘要。 */
export function describePolicy(cfg) {
  const a = cfg?.autonomy || normalizeAutonomy()
  const allowed = Array.isArray(cfg?.allowedApps) ? cfg.allowedApps.length : 0
  return `策略：${a.mode}（blockedApps=${a.blockedApps.length}，sensitiveApps=${a.sensitiveApps.length}，`
    + `realPointer=${a.realPointer}，systemInput=${a.systemInput}，subagents.realPointer=${a.subagents.realPointer}，`
    + `delegation=${a.subagents.delegation}，allowedApps=${allowed}）`
}
