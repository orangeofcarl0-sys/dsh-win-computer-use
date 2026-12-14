/**
 * surface-expand.js —— expand 工具面的 per-Agent 展开状态机。
 *
 * 独立于 index.js 组合根：只维护 WeakMap<Agent, Set<group>> 与 AgentToolRegistry 同步，
 * 不处理工具定义/注册/日志；不落全局展开状态（非 Agent 调用明确拒绝）。
 */
import {
  STABLE_TOOLS, EXPAND_GROUP_NAMES, expandToolsForGroups, resolveExpandGroups,
} from './dispatcher.js'

export function createExpandSurface({ mode = 'dispatcher', degraded = null } = {}) {
  const expandedByAgent = new WeakMap()
  let registry = null

  const visibleNamesForSet = (set) => [...new Set([
    ...STABLE_TOOLS, ...expandToolsForGroups([...(set || [])]),
  ])]

  function attachRegistry(reg) {
    registry = reg || null
    return registry
  }

  function expandedGroupsOf(agent) {
    const set = agent && typeof agent === 'object' ? expandedByAgent.get(agent) : null
    return set ? EXPAND_GROUP_NAMES.filter((g) => set.has(g)) : []
  }

  function visibleForAgent(agent) {
    const set = agent && typeof agent === 'object' ? expandedByAgent.get(agent) : null
    return visibleNamesForSet(set)
  }

  function syncAgent(agent) {
    if (!registry || !agent || typeof agent !== 'object') return
    if (!expandedByAgent.has(agent)) expandedByAgent.set(agent, new Set())
    registry.set(agent, visibleForAgent(agent))
  }

  function expand(agent, groupsArg) {
    if (mode !== 'expand' || !registry) {
      return { ok: false, error: '当前不是 expand 工具面（或宿主不支持 AgentToolRegistry）；expand 不可用。' }
    }
    if (!agent || typeof agent !== 'object') {
      return { ok: false, error: 'expand 需要 Agent 上下文：展开是 per-Agent 的，不能展开全局工具面；请从 Agent 会话调用，或继续用 computer_do({action:"call"}) 路由。' }
    }
    const resolved = resolveExpandGroups(groupsArg)
    if (!resolved.ok) return { ok: false, error: resolved.error }
    const current = expandedByAgent.get(agent) || new Set()
    const nextSet = new Set(current)
    for (const g of resolved.groups) nextSet.add(g)
    const names = visibleNamesForSet(nextSet)
    try {
      registry.set(agent, names)
    } catch (err) {
      return { ok: false, error: `expand 失败：${String(err?.message || err)}` }
    }
    expandedByAgent.set(agent, nextSet)
    const before = new Set(visibleNamesForSet(current))
    const addedTools = names.filter((n) => !before.has(n))
    const groups = EXPAND_GROUP_NAMES.filter((g) => nextSet.has(g))
    return { ok: true, groups, addedTools, effective: addedTools.length ? 'next-step' : 'already-expanded' }
  }

  return {
    attachRegistry,
    expand,
    expandedGroupsOf,
    visibleForAgent,
    syncAgent,
    degraded,
    get registry() { return registry },
  }
}
