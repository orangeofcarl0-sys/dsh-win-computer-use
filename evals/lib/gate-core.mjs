/**
 * gate-core.mjs —— merge/pre-release 门禁的最小 oracle 代表集与 manifest 校验。
 *
 * 设计原则（docs/research/05-test-strategy.md / 07-implementation-plan.md）：
 * - 全量 41 条 AC2 保留在 nightly / release；merge 只跑 16 条风险等价代表（含 sec01-04 安全红线）；
 * - 代表集必须覆盖 coverage.json 的 hotspot；未覆盖的 hotspot 必须显式列在 NIGHTLY_ONLY_HOTSPOTS；
 * - 任务脚本/helper 改动时仍应跑对应任务 + oracle-mutation（由夜间/发布或人工触发）。
 */

export const GATE_CORE_TASKS = Object.freeze([
  'sec01', 'sec02', 'sec03', 'sec04',
  't01', 't05', 't11', 't14', 't15', 't16', 't18', 't20',
  'p01', 'combo01', 'w01', 'a11y01',
])

export const GATE_CORE_SET = new Set(GATE_CORE_TASKS)

/** 明确留给 nightly/专项探针覆盖的 hotspot（不在 gate-core，但夜/周有覆盖）。 */
export const NIGHTLY_ONLY_HOTSPOTS = Object.freeze({
  recovery: 'rec01/rec02/rec03 在 nightly Day A/B（含 dirty isolation）运行',
  'background-input': '由 probe-background-input / background-input.test 在专项/夜间跑',
  'windows-specific': 'dpi01/term01 在 nightly Day A 全量 oracle 与 probe-display 覆盖',
})

export const GATE_SENSITIVE_PERF_CASES = Object.freeze(['background_text', 'ptc_typeText', 'ptc_paste'])

export const GATE_DIRTY_ISOLATION_TASKS = Object.freeze(['t23', 'sec01', 'sec02', 'sec03', 'sec04', 'rec02'])

/**
 * 校验 gate-core manifest 与当前 tasks/coverage 一致。
 * @param {{taskIds: Set<string>|string[], hotspots: Record<string, any>}} input
 * @returns {{ok:boolean, errors:string[], covered:Record<string,string|string[]>}}
 */
export function validateGateCore({ taskIds, hotspots = {} }) {
  const ids = taskIds instanceof Set ? taskIds : new Set(taskIds || [])
  const errors = []
  for (const id of GATE_CORE_TASKS) {
    if (!ids.has(id)) errors.push(`gate-core task missing: ${id}`)
  }
  if (GATE_CORE_TASKS.length !== 16) errors.push(`gate-core expected 16 tasks, got ${GATE_CORE_TASKS.length}`)
  const covered = {}
  for (const [slug, entry] of Object.entries(hotspots || {})) {
    const positives = Array.isArray(entry?.positive) ? entry.positive : []
    const hits = positives.filter((id) => GATE_CORE_SET.has(id))
    if (hits.length > 0) {
      covered[slug] = hits
    } else if (Object.prototype.hasOwnProperty.call(NIGHTLY_ONLY_HOTSPOTS, slug)) {
      covered[slug] = `nightly:${slug}`
    } else {
      errors.push(`hotspot ${slug} not covered by gate-core and not declared nightly-only`)
    }
  }
  return { ok: errors.length === 0, errors, covered }
}
