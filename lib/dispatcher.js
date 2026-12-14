/**
 * dispatcher.js —— 工具面模式（surfaceMode）的常量与目录/路由辅助。
 *
 * 两种稳定工具面：
 *   dispatcher（默认）：computer_do + screen_observe；全部桌面工具隐藏在 dispatcher 后。
 *   hybrid：computer_do + screen_observe + 5 个高频原生工具；长尾隐藏在 dispatcher 后。
 * 一种 opt-in 展开面：
 *   expand（工作名，实验性）：初始仍是 2 个稳定入口；computer_do({action:"expand", groups?})
 *     按组把隐藏工具追加进当前 Agent 的可见集（dsh 0.3 AgentToolRegistry；只增不减、
 *     不自动回落）。新工具从下一条模型请求起生效；默认不启用。
 *
 * 立场：tools 数组稳定 → DeepSeek/OpenAI/Anthropic 的 prompt cache 不会被工具层变化打断。
 * 实测（2026-11-09，opencode/deepseek-v4.1-flash）：dispatcher 模式 tools 不变，
 * 旧前缀命中 92%–99%；动态 enter/exit 或 lazy search 改变 tools 时首击仅 0%–18%。
 * expand 的缓存/成本收益另行实测（见 docs/DYNAMIC-SURFACE.md），不把旧结论当新证据。
 */

/** 工具面模式；默认 dispatcher（旧 dynamic enter/exit 仍不恢复；expand 为新的 opt-in 展开面）。 */
export const SURFACE_MODES = Object.freeze(['dispatcher', 'hybrid', 'expand'])

/** 所有模式都直接可见的稳定入口。 */
export const STABLE_TOOLS = Object.freeze(['computer_do', 'screen_observe'])

/** hybrid 下常驻的原生高频工具（3–5 个；其余走 dispatcher）。 */
export const HOT_TOOLS = Object.freeze([
  'computer_click',
  'computer_type',
  'computer_key',
  'computer_scroll',
  'computer_verify',
])

/**
 * PTC-only 工具：不在 dispatcher/hybrid 的可见面，也不进入 catalog。
 * 由 index.js 在 ptcBridge=on 时直接按 PTC preset 注册。
 */
export const PTC_ONLY_TOOLS = Object.freeze(['computer_cua'])

import { EXPAND_GROUPS } from './toolCatalog.js'

export { EXPAND_GROUPS }

/** 分组名的规范顺序（输出/校验都用它，避免对象键顺序漂移）。 */
export const EXPAND_GROUP_NAMES = Object.freeze(Object.keys(EXPAND_GROUPS))

/** 该模式下 apply 时直接注册的工具。 */
export function visibleToolsForMode(mode) {
  return mode === 'hybrid' ? [...STABLE_TOOLS, ...HOT_TOOLS] : [...STABLE_TOOLS]
}

/** 给定“已直接可见”集合，算出仍只能经 computer_do({action:'call'}) 路由的工具。 */
export function hiddenToolsFor(visibleNames, allNames) {
  const visible = new Set(visibleNames)
  const ptcOnly = new Set(PTC_ONLY_TOOLS)
  return allNames.filter((name) => !visible.has(name) && !ptcOnly.has(name))
}

/** 该模式下只能经 computer_do({action:'call'}) 调用的工具（expand 的初始隐藏面为 21 个）。 */
export function hiddenToolNames(mode, allNames) {
  return hiddenToolsFor(visibleToolsForMode(mode), allNames)
}

/** 展开指定分组得到的工具名（按分组规范顺序，去重）。 */
export function expandToolsForGroups(groups) {
  const requested = new Set(groups)
  const out = []
  for (const group of EXPAND_GROUP_NAMES) {
    if (!requested.has(group)) continue
    for (const name of EXPAND_GROUPS[group]) if (!out.includes(name)) out.push(name)
  }
  return out
}

/**
 * 校验 expand 请求的 groups 参数。
 * undefined/null = 全部分组；空数组/非数组/未知分组名返回明确错误（不做部分应用）。
 * @returns {{ok:true, groups:string[], tools:string[]} | {ok:false, error:string, unknown?:string[]}}
 */
export function resolveExpandGroups(groups) {
  if (groups === undefined || groups === null) {
    return {
      ok: true,
      groups: [...EXPAND_GROUP_NAMES],
      tools: expandToolsForGroups(EXPAND_GROUP_NAMES),
    }
  }
  if (!Array.isArray(groups)) {
    return { ok: false, error: `groups 必须是分组名数组（可用：${EXPAND_GROUP_NAMES.join(', ')}）；省略 groups 表示全部分组。` }
  }
  const unknown = groups.filter((g) => typeof g !== 'string' || !Object.prototype.hasOwnProperty.call(EXPAND_GROUPS, g))
  if (unknown.length > 0) {
    return {
      ok: false,
      unknown,
      error: `未知分组：${unknown.map((v) => JSON.stringify(v)).join(', ')}（可用：${EXPAND_GROUP_NAMES.join(', ')}）。`,
    }
  }
  if (groups.length === 0) {
    return {
      ok: false,
      error: `groups 不能为空数组；省略 groups 表示展开全部分组（${EXPAND_GROUP_NAMES.join(', ')}）。`,
    }
  }
  const unique = EXPAND_GROUP_NAMES.filter((g) => groups.includes(g))
  return { ok: true, groups: unique, tools: expandToolsForGroups(unique) }
}

/** 紧凑签名：name(required, optional?)。 */
function signature(def) {
  const props = Object.keys(def.parameters?.properties || {})
  const required = new Set(def.parameters?.required || [])
  return `${def.name}(${props.map((p) => (required.has(p) ? p : `${p}?`)).join(',')})`
}

/**
 * 生成 catalog 行（按名称/描述关键词过滤；空 query = 全部，最多 24 个）。
 * 24 是给隐藏工具增长留的余量：dispatcher 下隐藏工具已达 21 个，20 会静默丢一个。
 * @returns {{names:string[], lines:string[]}}
 */
export function catalogOf(defs, names, query = '') {
  const tokens = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean)
  const hits = (tokens.length > 0
    ? names.filter((name) => {
      const d = defs.get(name)
      return d && tokens.some((t) => `${name} ${d.description || ''}`.toLowerCase().includes(t))
    })
    : names).slice(0, 24)
  return {
    names: hits,
    lines: hits.map((name) => signature(defs.get(name))),
  }
}
