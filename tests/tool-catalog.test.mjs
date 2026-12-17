/**
 * toolCatalog 单一来源测试：覆盖全部 25 工具，派生集合与 dispatcher/guard/policy 一致。
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { makeChecks, repoRoot } from './lib/harness.mjs'
import {
  TOOL_CATALOG, TOOL_NAMES, EXPAND_GROUPS, OPERATION_TOOLS, APP_ACTION_TOOLS,
  LOCKED_DENY_TOOLS, DRIVER_ACTION_TOOLS,
} from '../lib/toolCatalog.js'

const { check, state } = makeChecks()
const defSrc = readdirSync(join(repoRoot, 'lib', 'tool-defs'))
  .filter((f) => f.endsWith('.js'))
  .map((f) => readFileSync(join(repoRoot, 'lib', 'tool-defs', f), 'utf8'))
  .join(String.fromCharCode(10))
const toolDefNames = [...new Set([...defSrc.matchAll(/name:\s*'((?:screen|computer|app)_[a-z0-9_]+)'/g)]
  .map((m) => m[1]))].sort()

check('TC1 目录覆盖 index.js 全部 25 工具', TOOL_NAMES.length === 25
  && [...TOOL_NAMES].sort().join(',') === toolDefNames.join(','),
`${TOOL_NAMES.length} vs ${toolDefNames.length}`)
check('TC2 工具名唯一且都有 domain', new Set(TOOL_NAMES).size === TOOL_NAMES.length
  && TOOL_CATALOG.every((t) => typeof t.domain === 'string' && t.domain.length > 0))

const groupNames = Object.keys(EXPAND_GROUPS)
const flat = groupNames.flatMap((g) => [...EXPAND_GROUPS[g]])
const hidden = TOOL_NAMES.filter((n) => n !== 'computer_do' && n !== 'screen_observe')
check('TC3 分组互斥覆盖 23 个隐藏工具',
  groupNames.join(',') === 'observe,actions,apps,verify,ops,task'
    && flat.length === 23 && new Set(flat).size === 23
    && EXPAND_GROUPS.observe.length === 2 && EXPAND_GROUPS.actions.length === 10
    && EXPAND_GROUPS.observe.includes('computer_popup') && EXPAND_GROUPS.actions.includes('computer_batch')
    && [...flat].sort().join(',') === [...hidden].sort().join(','),
  JSON.stringify({ counts: groupNames.map((g) => `${g}:${EXPAND_GROUPS[g].length}`) }))

const expectedOps = [
  'computer_click', 'computer_double_click', 'computer_right_click', 'computer_type',
  'computer_key', 'computer_scroll', 'computer_drag', 'computer_set_value',
].sort().join(',')
const expectedApps = [
  'computer_click', 'computer_double_click', 'computer_right_click', 'computer_type',
  'computer_key', 'computer_scroll', 'computer_drag', 'computer_set_value',
  'computer_menu', 'computer_activate', 'computer_hover',
].sort().join(',')
check('TC4 guard OPERATION_TOOLS 集合不变', [...OPERATION_TOOLS].sort().join(',') === expectedOps)
check('TC5 policy APP_ACTION_TOOLS / LOCKED_DENY_TOOLS 集合不变',
  [...APP_ACTION_TOOLS].sort().join(',') === expectedApps
    && [...LOCKED_DENY_TOOLS].join(',') === 'computer_clipboard')
check('TC6 所有派生集合只含目录内工具', [...OPERATION_TOOLS, ...APP_ACTION_TOOLS, ...LOCKED_DENY_TOOLS]
  .every((n) => TOOL_NAMES.includes(n))
  && [...OPERATION_TOOLS].every((n) => APP_ACTION_TOOLS.has(n))
  && DRIVER_ACTION_TOOLS.has('click') && DRIVER_ACTION_TOOLS.has('bring_to_front')
  && TOOL_CATALOG.filter((t) => t.guardOperation).every((t) => t.snapshotRequired === true))

console.log(`\n结果：${state.failures ? `❌ ${state.failures} 项失败` : '✅ 全部通过'}`)
if (state.failures) process.exitCode = 1
