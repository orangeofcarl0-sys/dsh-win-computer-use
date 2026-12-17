/**
 * 能力—应用面数据与文档同步测试（纯数据，无 I/O 侧效应）。
 *
 * 覆盖：能力/条件类/任务族计数与枚举、工具全覆盖（25 工具 + PTC 可选）、
 * 路由引用/角色/primary 完整性、别名唯一与查询优先级、docs/CAPABILITY-MAP.md 与 facts 同步。
 */
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { makeChecks, repoRoot } from './lib/harness.mjs'
import { TOOL_NAMES } from '../lib/toolCatalog.js'
import {
  CAPABILITY_SURFACE_VERSION, CAPABILITY_FAMILIES, LOOP_STAGES, CONTRACT_SURFACES, POSTURES,
  ROUTE_ROLES, CAPABILITY_EXTRA_TOOLS, CAPABILITIES, APPLICATION_CONDITIONS,
  APPLICATION_TASK_FAMILIES, APPLICATIONS, capabilityById, applicationById, routeToolsOf,
  applicationsForCapability, resolveSurfaceQuery, capabilitySummary,
} from '../lib/capabilityCatalog.js'

const { check, state } = makeChecks()
const facts = JSON.parse(readFileSync(join(repoRoot, 'tests', 'docs.facts.json'), 'utf8'))
const docPath = join(repoRoot, 'docs', 'CAPABILITY-MAP.md')
const doc = existsSync(docPath) ? readFileSync(docPath, 'utf8') : ''
const allowedTools = new Set([...TOOL_NAMES, ...CAPABILITY_EXTRA_TOOLS])
const appById = new Map(APPLICATIONS.map((a) => [a.id, a]))

check('CC1 计数与版本：24 能力 / 9 条件类 / 9 任务族，summary 一致',
  CAPABILITY_SURFACE_VERSION === 1 && CAPABILITIES.length === 24
    && APPLICATION_CONDITIONS.length === 9 && APPLICATION_TASK_FAMILIES.length === 9
    && capabilitySummary().capabilityCount === CAPABILITIES.length
    && capabilitySummary().conditionCount === APPLICATION_CONDITIONS.length
    && capabilitySummary().taskFamilyCount === APPLICATION_TASK_FAMILIES.length
    && facts.capabilityCount === CAPABILITIES.length
    && facts.conditionCount === APPLICATION_CONDITIONS.length
    && facts.taskFamilyCount === APPLICATION_TASK_FAMILIES.length,
  JSON.stringify({ caps: CAPABILITIES.length, conditions: APPLICATION_CONDITIONS.length, tasks: APPLICATION_TASK_FAMILIES.length, facts: { c: facts.capabilityCount, k: facts.conditionCount, t: facts.taskFamilyCount } }))

check('CC2 能力条目字段/枚举完整且 ID 唯一',
  new Set(CAPABILITIES.map((c) => c.id)).size === CAPABILITIES.length
    && CAPABILITIES.every((c) => typeof c.id === 'string' && c.id.includes('.')
      && typeof c.title === 'string' && c.title.length > 0
      && CAPABILITY_FAMILIES.includes(c.family)
      && Array.isArray(c.stages) && c.stages.length > 0 && c.stages.every((s) => LOOP_STAGES.includes(s))
      && Array.isArray(c.surfaces) && c.surfaces.length > 0 && c.surfaces.every((s) => CONTRACT_SURFACES.includes(s))
      && POSTURES.includes(c.posture)
      && Array.isArray(c.tools) && Array.isArray(c.features) && Array.isArray(c.limitations)
      && c.limitations.length > 0 && Array.isArray(c.keywords) && c.keywords.length > 0
      && typeof c.evidence === 'string' && c.evidence.length > 0),
  CAPABILITIES.filter((c) => !CAPABILITY_FAMILIES.includes(c.family)).map((c) => c.id).join(','))

check('CC3 工具引用合法且 25 工具全覆盖（PTC computer_cua 仅作可选引用）',
  CAPABILITIES.every((c) => c.tools.every((t) => allowedTools.has(t)))
    && TOOL_NAMES.every((t) => CAPABILITIES.some((c) => c.tools.includes(t)))
    && CAPABILITIES.every((c) => c.tools.filter((t) => CAPABILITY_EXTRA_TOOLS.includes(t)).every((t) => t === 'computer_cua')),
  JSON.stringify({
    bad: CAPABILITIES.flatMap((c) => c.tools.filter((t) => !allowedTools.has(t)).map((t) => `${c.id}:${t}`)),
    missing: TOOL_NAMES.filter((t) => !CAPABILITIES.some((c) => c.tools.includes(t))),
  }))

check('CC4 应用条目字段完整、ID 唯一、别名/关键词无跨条目冲突',
  new Set(APPLICATIONS.map((a) => a.id)).size === APPLICATIONS.length
    && APPLICATIONS.every((a) => typeof a.title === 'string' && a.title.length > 0
      && typeof a.description === 'string' && a.description.length > 0
      && Array.isArray(a.cues) && a.cues.length > 0
      && Array.isArray(a.aliases) && Array.isArray(a.docs) && a.docs.every((d) => existsSync(join(repoRoot, 'docs', d))))
    && (() => {
      const keys = new Map()
      const add = (key, owner) => {
        const k = String(key).toLowerCase()
        if (keys.has(k) && keys.get(k) !== owner) return `${k}:${keys.get(k)}≠${owner}`
        keys.set(k, owner)
        return ''
      }
      const clashes = []
      for (const a of APPLICATIONS) {
        for (const k of [a.id, ...a.aliases]) { const c = add(k, a.id); if (c) clashes.push(c) }
      }
      for (const cap of CAPABILITIES) {
        for (const k of [cap.id, ...cap.keywords]) { const c = add(k, cap.id); if (c) clashes.push(c) }
      }
      return clashes.length === 0
    })(),
  APPLICATIONS.filter((a) => !a.docs.every((d) => existsSync(join(repoRoot, 'docs', d)))).map((a) => a.id).join(','))

check('CC5 路由引用完整、角色合法、每应用至少一个 primary、无重复能力路线',
  APPLICATIONS.every((a) => {
    if (!Array.isArray(a.routes) || a.routes.length === 0) return false
    const ids = a.routes.map((r) => r.capability)
    return new Set(ids).size === ids.length
      && a.routes.every((r) => capabilityById(r.capability) && ROUTE_ROLES.includes(r.role) && typeof r.hint === 'string' && r.hint.length > 0)
      && a.routes.some((r) => r.role === 'primary')
  })
    && APPLICATIONS.every((a) => a.routes.every((r) => ROUTE_ROLES.includes(r.role) && capabilityById(r.capability))),
  APPLICATIONS.filter((a) => !a.routes.some((r) => r.role === 'primary')).map((a) => a.id).join(','))

check('CC6 每个能力至少被一个正向应用路由引用；派生查询一致',
  CAPABILITIES.every((c) => APPLICATIONS.some((a) => a.routes.some((r) => r.capability === c.id && ['primary', 'fallback', 'conditional'].includes(r.role))))
    && capabilityById('observe.snapshot')?.title === '窗口定界与快照观察'
    && applicationById('native-uia')?.kind === 'condition'
    && applicationById('form-entry')?.kind === 'task'
    && applicationsForCapability('delegate.ptc').some((a) => a.id === 'delegation-ptc')
    && applicationsForCapability('observe.snapshot').length >= 5,
  JSON.stringify(applicationsForCapability('observe.snapshot')))

check('CC7 routeToolsOf 仅聚合正向路线（排除 avoid/unverified）',
  routeToolsOf(applicationById('native-uia')).includes('computer_click')
    && !routeToolsOf(applicationById('native-uia')).includes('screen_zoom')
    && routeToolsOf(applicationById('multi-display')).includes('screen_observe')
    && !routeToolsOf(applicationById('multi-display')).includes('screen_zoom')
    && !routeToolsOf(applicationById('multi-display')).includes('computer_click'),
  JSON.stringify({ native: routeToolsOf(applicationById('native-uia')), multiDisplay: routeToolsOf(applicationById('multi-display')) }))

check('CC8 查询解析：应用别名/能力关键词精确命中，普通工具名不被劫持',
  resolveSurfaceQuery('canvas')?.application?.id === 'canvas-self-drawn'
    && resolveSurfaceQuery('dialog')?.application?.id === 'modal-surface'
    && resolveSurfaceQuery('office')?.application?.id === 'office-doc'
    && resolveSurfaceQuery('form')?.application?.id === 'form-entry'
    && resolveSurfaceQuery('batch')?.application?.id === 'batch-sequence'
    && resolveSurfaceQuery('ocr')?.capability?.id === 'observe.augment'
    && resolveSurfaceQuery('observe.snapshot')?.capability?.id === 'observe.snapshot'
    && ['click', 'drag', 'verify', 'menu', 'text', 'hover'].every((q) => resolveSurfaceQuery(q, { exactOnly: true }) === null)
    && resolveSurfaceQuery('') === null,
  ['canvas', 'dialog', 'office', 'form', 'batch', 'ocr', 'click', 'drag', 'verify', 'menu', 'text'].map((q) => `${q}:${resolveSurfaceQuery(q)?.application?.id || resolveSurfaceQuery(q)?.capability?.id || '-'}`).join(','))

check('CC9 文档 docs/CAPABILITY-MAP.md 存在且覆盖全部能力/条件类/任务族 ID 与 facts 计数',
  doc.length > 0
    && CAPABILITIES.every((c) => doc.includes(c.id))
    && APPLICATION_CONDITIONS.every((a) => doc.includes(a.id))
    && APPLICATION_TASK_FAMILIES.every((a) => doc.includes(a.id))
    && doc.includes(String(facts.capabilityCount)) && doc.includes(String(facts.conditionCount))
    && doc.includes(String(facts.taskFamilyCount)),
  doc.length ? `len=${doc.length}` : 'missing docs/CAPABILITY-MAP.md')

check('CC10 文档索引/工具契约引用能力—应用面，且 TOOLS 不再保留旧隐藏数',
  (() => {
    const read = (rel) => readFileSync(join(repoRoot, rel), 'utf8')
    const index = read('docs/README.md')
    const tools = read('docs/TOOLS.md')
    return index.includes('CAPABILITY-MAP.md') && tools.includes('CAPABILITY-MAP.md')
      && !/隐藏\s*21(?!\d)/.test(tools) && !/隐藏\s*16(?!\d)/.test(tools)
  })())

console.log(`\n结果：${state.failures ? '❌ ' + state.failures + ' 项失败' : '✅ 全部通过'}（10 项检查）`)
process.exit(state.failures ? 1 : 0)
