/**
 * architecture.test.mjs —— 结构守门（防“架构屎山”回归）：
 *  - import 图无循环依赖；
 *  - 物理 I/O 边界（child_process 只在 driver/transport.js 与 sidecar.js）；
 *  - 叶子模块无内部依赖、单向依赖（observe 不依赖 ptc；driver 不依赖上层；ptc 不依赖 actions/tool-defs/ops/pipeline）；
 *  - 模块级可变状态白名单（新增顶层 let/var 或空 Map/WeakMap/Set 必须显式审查并登记）；
 *  - 大模块预算（既有编排大文件不得静默增长；任何 lib 文件不得超通用上限）；
 *  - 应用身份名单判定单一出口 lib/appIdentity.js。
 *
 * 纯静态/纯函数，无驱动、无 sidecar、无文件写入。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, normalize, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeChecks } from './lib/harness.mjs'
import {
  identityEntryNeeded, identityListsNeed, policyNeedsIdentity, policyUsesAppLists,
} from '../lib/appIdentity.js'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const { check, state } = makeChecks()

function walkJs(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name)
    const st = statSync(abs)
    if (st.isDirectory()) out.push(...walkJs(abs))
    else if (name.endsWith('.js')) out.push(abs)
  }
  return out
}
const rel = (abs) => relative(root, abs).replace(/\\/g, '/')
const libFiles = walkJs(join(root, 'lib')).map(rel).sort()
const allFiles = ['index.js', ...libFiles]
const src = new Map(allFiles.map((f) => [f, readFileSync(join(root, f), 'utf8')]))

// ── 1. import 图与循环依赖（静态 import/export ... from，及字面量动态 import）──────────
const graph = new Map()
for (const f of allFiles) {
  const deps = new Set()
  const source = src.get(f)
  for (const m of source.matchAll(/(?:import|export)[^'"]*?from\s+['"]([^'"]+)['"]/g)) {
    if (!m[1].startsWith('.')) continue
    let target = normalize(join(dirname(f), m[1]))
    if (!target.endsWith('.js')) target += '.js'
    if (allFiles.includes(target)) deps.add(target)
  }
  for (const m of source.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    if (!m[1].startsWith('.')) continue
    let target = normalize(join(dirname(f), m[1]))
    if (!target.endsWith('.js')) target += '.js'
    if (allFiles.includes(target)) deps.add(target)
  }
  graph.set(f, [...deps])
}
const cycles = []
{
  const color = new Map()
  const stack = []
  const dfs = (u) => {
    color.set(u, 1)
    stack.push(u)
    for (const v of graph.get(u) || []) {
      if (color.get(v) === 1) cycles.push([...stack.slice(stack.indexOf(v)), v].join(' -> '))
      else if (!color.get(v)) dfs(v)
    }
    stack.pop()
    color.set(u, 2)
  }
  for (const f of allFiles) if (!color.get(f)) dfs(f)
}
check('import 图无循环依赖', cycles.length === 0, cycles.slice(0, 3).join(' | ') || `${allFiles.length} 个模块`)

// ── 2. 物理 I/O 边界：只有 transport.js 与 sidecar.js 可直接 spawn ─────────────────
const spawnUsers = allFiles.filter((f) => /from\s+['"](?:node:)?child_process['"]/.test(src.get(f)))
const expectedSpawn = ['lib/driver/transport.js', 'lib/sidecar.js']
check('物理 I/O 边界：child_process 仅 transport.js / sidecar.js',
  spawnUsers.length === expectedSpawn.length && expectedSpawn.every((f) => spawnUsers.includes(f)),
  `实际=${spawnUsers.join(',')}`)

// ── 3. 叶子模块无内部依赖 ───────────────────────────────────────────────────────
const leaves = [
  'lib/runtimeState.js', 'lib/roles.js', 'lib/classify.js', 'lib/engine.js', 'lib/toolCatalog.js',
  'lib/actionMeta.js', 'lib/request-scope.js', 'lib/sidecar.js', 'lib/observe/png.js',
  'lib/ptc/protocol.js', 'lib/ptc/facade.js', 'lib/appIdentity.js',
]
const leafEdges = leaves.flatMap((f) => (graph.get(f) || []).map((to) => `${f} -> ${to}`))
check('叶子模块无内部依赖（runtimeState/roles/classify/engine/toolCatalog/actionMeta/request-scope/sidecar/png/protocol/facade/appIdentity）',
  leafEdges.length === 0, leafEdges.slice(0, 5).join(' | '))

// ── 4-6. 依赖方向不变量 ─────────────────────────────────────────────────────────
const edges = allFiles.flatMap((f) => (graph.get(f) || []).map((to) => [f, to]))
const hits = (fromPrefix, toPrefixes) => edges
  .filter(([a, b]) => a.startsWith(fromPrefix) && toPrefixes.some((p) => b.startsWith(p)))
  .map(([a, b]) => `${a} -> ${b}`)
const observeToPtc = hits('lib/observe', ['lib/ptc/'])
check('依赖方向：observe 子树不依赖 PTC', observeToPtc.length === 0, observeToPtc.join(', '))

const driverToUpper = hits('lib/driver/', ['lib/actions.js', 'lib/observe.js', 'lib/observe/', 'lib/ptc/', 'lib/tool-defs/', 'lib/pipeline.js', 'lib/ops.js', 'lib/index.js'])
check('依赖方向：driver 子树不依赖上层工具/动作/观察/PTC', driverToUpper.length === 0, driverToUpper.join(', '))

const ptcToImpl = hits('lib/ptc/', ['lib/actions.js', 'lib/tool-defs/', 'lib/ops.js', 'lib/pipeline.js'])
check('依赖方向：PTC 不依赖 actions/tool-defs/ops/pipeline（经 callInner/公开 API）',
  ptcToImpl.length === 0, ptcToImpl.join(', '))

// ── 7. 模块级可变状态白名单（新增必须显式登记并说明为何不能进 RuntimeState）─────────
// 说明：
//  - runtimeState.js 是 per-Agent/进程级状态唯一容器；
//  - activity.ownInjections 是“本进程自有注入”桌面级账本，跨 Agent 协同共享（真实输入由 inputCoordinator 租约串行），生命周期 apply/stop/dispose 重置；
//  - policy.sessionDecisions 按 Agent WeakMap（保留 WeakMap 语义），anonymousDecisions 为无 Agent 兼容表，apply/stop/dispose 重置；
//  - 其余为进程级 sidecar/传输/缓存/测试注入点或纯内存小缓存（png crc 表、render hint 缓存）。
const STATE_ALLOWLIST = {
  'index.js': ['lastToolDefs'],
  'lib/activity.js': ['ownInjections', 'ownSeq'],
  'lib/backgroundInput.js': ['exclusiveInputFilterOverride', 'profileCache'],
  'lib/cua.js': ['activeTransport'],
  'lib/driver/info.js': ['configuredProfile', 'cached', 'pending', 'generation'],
  'lib/hostWindow.js': ['testResolver'],
  'lib/human.js': ['lastGlide'],
  'lib/inputGap.js': ['activityProbeOverride'],
  'lib/nativeButtonTrigger.js': ['latch'],
  'lib/observe/png.js': ['crcTable'],
  'lib/observe/render.js': ['FAST_HINT_CACHE'],
  'lib/policy.js': ['sessionDecisions', 'anonymousDecisions'],
  'lib/runtimeState.js': [
    'defaultRuntime', 'byAgent', 'sessionGeneration', 'generationReason', 'generationAt',
    'driverAccessCacheState', 'driverAccessPendingState', 'driverAccessGeneration',
    'driverAccessBackoffUntil', 'inputCleanupState',
  ],
  'lib/trajectory.js': ['state', 'exitHooked'],
  'lib/uiaPatterns.js': ['activeRunner'],
  'lib/verifyLocal.js': ['verifySessionUsed', 'verifySessionNeedsStart'],
  'lib/visual/ocr.js': ['sidecar', 'testImpl'],
  'lib/visual/pixel.js': ['sidecar', 'testImpl'],
  'lib/visual/popup.js': ['testImpl', 'scanImpl', 'driverIdsImpl'],
  'lib/windowMap.js': ['byWindow'],
}
const foundState = {}
for (const f of allFiles) {
  const names = []
  for (const line of src.get(f).split('\n')) {
    let m
    if ((m = line.match(/^(?:let|var)\s+([A-Za-z_$][\w$]*)/))) names.push(m[1])
    else if ((m = line.match(/^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*new\s+(?:Map|WeakMap|Set)\(\s*\)/))) names.push(m[1])
  }
  if (names.length) foundState[f] = [...new Set(names)]
}
const stateProblems = []
for (const [f, names] of Object.entries(foundState)) {
  const allowed = STATE_ALLOWLIST[f]
  if (!allowed) { stateProblems.push(`未登记文件 ${f}: ${names.join(',')}`); continue }
  for (const n of names) if (!allowed.includes(n)) stateProblems.push(`${f}: 新增未登记状态 ${n}`)
}
for (const [f, allowed] of Object.entries(STATE_ALLOWLIST)) {
  for (const n of allowed) if (!(foundState[f] || []).includes(n)) stateProblems.push(`${f}: 白名单过期 ${n}`)
}
check('模块级可变状态均在白名单（新增顶层状态需审查/登记）', stateProblems.length === 0,
  stateProblems.slice(0, 5).join(' | ') || `${Object.values(foundState).flat().length} 个变量 / ${Object.keys(foundState).length} 个文件`)

// ── 8. 大模块预算（只防静默膨胀；确需增长时在审查中显式上调）──────────────────────
const BUDGETS = {
  'lib/observe.js': 1700,
  'lib/actions.js': 1600,
  'lib/backgroundInput.js': 950,
  'lib/ptc/protocol.js': 750,
  'lib/driver/transport.js': 750,
  'lib/cua.js': 720,
  'lib/trajectory.js': 640,
  'lib/ptc/tool-interact.js': 560,
  'lib/sidecar.js': 520,
  'lib/policy.js': 520,
  'lib/ops.js': 520,
  'lib/foreground.js': 500,
  'lib/tool-defs/shared.js': 470,
  'lib/batch.js': 450,
  'lib/driver/capabilities.js': 450,
  'lib/activity.js': 440,
  'lib/driver/normalize.js': 430,
  'lib/tool-defs/meta.js': 430,
  'lib/ptc/tool-core.js': 430,
  'lib/ptc/facade.js': 420,
  'lib/receipt.js': 400,
  'lib/keyFallback.js': 400,
  'lib/verifyLocal.js': 370,
  'lib/visual/expect.js': 370,
  'index.js': 350,
}
const lineCounts = new Map(allFiles.map((f) => [f, src.get(f).split('\n').length - (src.get(f).endsWith('\n') ? 1 : 0)]))
const budgetProblems = []
for (const [f, limit] of Object.entries(BUDGETS)) {
  const n = lineCounts.get(f) || 0
  if (n > limit) budgetProblems.push(`${f} ${n} > ${limit}`)
}
for (const f of libFiles) {
  const n = lineCounts.get(f) || 0
  const limit = f === 'lib/capabilityCatalog.js' ? 1100 : 1000
  if (n > limit && !(f in BUDGETS)) budgetProblems.push(`${f} ${n} > ${limit}（通用上限）`)
}
check('大模块预算（既有编排文件不静默膨胀；lib 单文件通用上限 1000 行）',
  budgetProblems.length === 0, budgetProblems.slice(0, 5).join(' | ') ||
    `最大 ${Math.max(...[...lineCounts].filter(([f]) => f.startsWith('lib/')).map(([, n]) => n))} 行`)

// ── 9. 应用身份名单判定单一出口 ─────────────────────────────────────────────────
const appId = {
  plain: identityEntryNeeded('Notepad') === false,
  exe: identityEntryNeeded('Notepad.exe') === true,
  pathPrefix: identityEntryNeeded('path:C:\\Tool\\tool.exe') === true,
  aumid: identityEntryNeeded('aumid:Microsoft.WindowsNotepad_8wekyb3d8bbwe') === true,
  slash: identityEntryNeeded('C:/Apps/Foo') === true,
  needAumid: identityListsNeed({ allowedApps: ['aumid:x'] }) === true,
  needPathBlocked: identityListsNeed({ autonomy: { blockedApps: ['path:C:\\x.exe'] } }) === true,
  needExeSensitive: identityListsNeed({ autonomy: { sensitiveApps: ['Foo.exe'] } }) === true,
  plainNoNeed: identityListsNeed({ allowedApps: ['Notepad'], autonomy: { blockedApps: ['Calc'] } }) === false,
  alias: policyNeedsIdentity({ allowedApps: ['aumid:y'] }) === true && policyNeedsIdentity({ allowedApps: ['Notepad'] }) === false,
  usesPlain: policyUsesAppLists({ allowedApps: ['Notepad'] }) === true,
  usesEmpty: policyUsesAppLists({ allowedApps: [], autonomy: { blockedApps: [], sensitiveApps: [] } }) === false,
}
const singleSource = src.get('lib/observe.js').includes("from './appIdentity.js'")
  && src.get('lib/ptc/tool-core.js').includes("from '../appIdentity.js'")
  && !src.get('lib/observe.js').includes('function identityEntryNeeded')
  && !src.get('lib/ptc/tool-core.js').includes('function identityEntryNeeded')
check('应用身份名单判定单一出口 lib/appIdentity.js（observe/PTC 无重复实现）',
  Object.values(appId).every(Boolean) && singleSource,
  JSON.stringify({ appId, singleSource }))

console.log(`\n结果：${state.failures ? `❌ ${state.failures} 项失败` : '✅ 全部通过'}`)
if (state.failures) process.exitCode = 1
