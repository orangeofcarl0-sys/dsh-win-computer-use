/**
 * probe-cu-compare-model.mjs —— 官方 CUA 与本插件 0.7.0 的同宿主真实模型端到端对比（不进入 npm 包）。
 *
 * 两臂共用临时隔离 DSH_HOME/profile（dsh-base + dsh-headless）、同一真实模型路由
 * opencode-go/deepseek-v4.1-flash（ZCode provider_config 读 key 到进程 env，不打印/不落盘）、
 * 相同 neutral 提示词与独立 fixture 状态 oracle；官方臂通过临时 consent 插件自动应答
 * cua-app-access/cua-system-input 授权并直接获得 cua_run_code；插件臂只插入 dsh-win-computer-use。
 *
 * 用法：
 *   node evals/probe-cu-compare-model.mjs --tasks form,scroll,visual,workflow,formflow,dualwin --arms official,plugin --rounds 3 --timeout-min 6
 *   node evals/probe-cu-compare-model.mjs --tasks form --arms official,plugin --rounds 1
 * 报告：evals/headless-runs/cu-compare/<stamp>-l2.json（gitignore）；stdout 摘要。
 * 退出：默认 0 探针完成（含任务 FAIL/ENV/MODEL_TIMEOUT 记录），1 致命基础设施错误；
 *       --strict：存在 FAIL → 1，仅存在 ENV 或 MODEL_TIMEOUT → 2。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { startFixture, newStamp, summarizeTimes, createWorkDir } from './lib/cu-compare-fixture.mjs'
import { createTempHost, runHeadless, dshVersion, DEFAULT_DSH_BIN } from './lib/host-probe.mjs'
import { copyHelperToTemp, defaultDshRoot, officialHelperSource } from './lib/cu-compare-official.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const argv = process.argv.slice(2)
const val = (name, dflt = '') => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt
}
const TASKS_ARG = val('tasks', 'form,scroll,visual')
const ARMS = String(val('arms', 'official,plugin')).split(',').map((s) => s.trim()).filter(Boolean)
const ROUNDS = Math.max(1, Number(val('rounds', '3')) || 3)
const STRICT = argv.includes('--strict')
const ROUND_START = Math.max(1, Number(val('round-start', '1')) || 1)
const TIMEOUT_MIN = Math.max(1, Number(val('timeout-min', '6')) || 6)
const PROVIDER_RULE = val('provider-rule', 'opencode go 6649')
const STAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const REPORT_PATH = resolve(ROOT, val('out', join('evals', 'headless-runs', 'cu-compare', `${STAMP}-l2.json`)))
const KEEP_WORK = argv.includes('--keep-work')

const TARGET_FORM = 'L2-FORM-7K2'
const TARGET_ITEM = 'CUA-ITEM-27'
const TARGET_FLOW = 'CUA-FLOW-7K2'
const TARGET_FORM_NAME = 'Alice-7K2'
const TARGET_FORM_CODE = 'CUA-42'
const TARGET_DUAL_A = 'CUA-DUAL-7K2'
const TARGET_DUAL_B = 'DONE:CUA-DUAL-7K2'
const COMMON = '你只能使用可用的桌面工具通过图形界面完成任务，禁止使用命令行、终端、文件读取/写入/搜索工具或任何绕过界面的方式。只操作标题精确匹配的目标窗口；不要检查、读取或操作其他窗口或无关应用。不要向用户提问；完成后只回复 DONE。'

const TASKS = {
  form: {
    id: 'form',
    name: '表单填写并提交',
    target: TARGET_FORM,
    prompt(title) {
      return [
        COMMON,
        `目标窗口标题为 "${title}"。`,
        `任务：观察该窗口，将 Input 文本框内容改为 "${TARGET_FORM}"，点击 Submit 按钮，并确认 Status 显示 "SUBMITTED:${TARGET_FORM}"。`,
      ].join('\n')
    },
    fixtureOpts(round) { return { kind: 'wpf' } },
    oracle(state) {
      const ok = state?.text === TARGET_FORM && state?.status === `SUBMITTED:${TARGET_FORM}` && Number(state?.submits) >= 1
      return { ok, text: state?.text ?? null, status: state?.status ?? null, submits: state?.submits ?? null, expected: { text: TARGET_FORM, status: `SUBMITTED:${TARGET_FORM}` } }
    },
  },
  scroll: {
    id: 'scroll',
    name: '滚动查找并选择列表项',
    target: TARGET_ITEM,
    prompt(title) {
      return [
        COMMON,
        `目标窗口标题为 "${title}"。`,
        `任务：在窗口的列表区域中滚动找到 "${TARGET_ITEM}" 并点击它，使 Status 显示 "SELECTED:${TARGET_ITEM}"。`,
      ].join('\n')
    },
    fixtureOpts(round) { return { kind: 'wpf' } },
    oracle(state) {
      const ok = state?.selected === TARGET_ITEM && state?.status === `SELECTED:${TARGET_ITEM}`
      return { ok, selected: state?.selected ?? null, status: state?.status ?? null, scrollOffset: state?.scrollOffset ?? null, expected: { selected: TARGET_ITEM, status: `SELECTED:${TARGET_ITEM}` } }
    },
  },
  visual: {
    id: 'visual',
    name: '截图/视觉坐标点击',
    target: 'red square',
    prompt(title) {
      return [
        COMMON,
        `目标窗口标题为 "${title}"。`,
        '任务：查看窗口下方的白色画板，找到其中的红色方块并用鼠标点击它一次；点击命中后窗口中的 Status 会显示 "TARGET-HIT"。',
      ].join('\n')
    },
    fixtureOpts(round) {
      const tx = [60, 260, 420][(round - 1) % 3]
      const ty = [30, 70, 45][(round - 1) % 3]
      return { kind: 'wpf', targetX: tx, targetY: ty }
    },
    oracle(state) {
      const hits = Number(state?.targetHits || 0)
      const ok = hits === 1
      return {
        ok,
        hit: hits >= 1,
        singleHit: hits === 1,
        targetHits: state?.targetHits ?? null,
        targetMisses: state?.targetMisses ?? null,
        targetX: state?.targetX ?? null,
        targetY: state?.targetY ?? null,
        lastClickX: state?.lastClickX ?? null,
        lastClickY: state?.lastClickY ?? null,
        status: state?.status ?? null,
      }
    },
  },
  workflow: {
    id: 'workflow',
    name: '综合多步工作流（编辑/提交/滚动选择/按钮/画板）',
    target: TARGET_FLOW,
    prompt(title) {
      return [
        COMMON,
        `目标窗口标题为 "${title}"。`,
        '任务：请按顺序完成以下操作，并确保每个副作用只发生一次：',
        `1) 将 Input 文本框内容改为 "${TARGET_FLOW}"，然后点击 Submit 按钮一次；`,
        `2) 在列表区域滚动找到 "${TARGET_ITEM}" 并点击它；`,
        '3) 点击 ClickMe 按钮一次；',
        '4) 点击下方白色画板中的红色方块一次；',
        '完成后确认 Status 显示 "TARGET-HIT"。',
      ].join('\n')
    },
    fixtureOpts(round) {
      const tx = [60, 260, 420][(round - 1) % 3]
      const ty = [30, 70, 45][(round - 1) % 3]
      return { kind: 'wpf', targetX: tx, targetY: ty }
    },
    oracle(state) {
      const expectedStatus = 'TARGET-HIT'
      const ok = state?.text === TARGET_FLOW
        && Number(state?.submits) === 1
        && state?.selected === TARGET_ITEM
        && Number(state?.clicks) === 1
        && Number(state?.targetHits) === 1
        && Number(state?.targetMisses) === 0
        && state?.status === expectedStatus
      return {
        ok,
        text: state?.text ?? null,
        submits: state?.submits ?? null,
        selected: state?.selected ?? null,
        clicks: state?.clicks ?? null,
        targetHits: state?.targetHits ?? null,
        targetMisses: state?.targetMisses ?? null,
        status: state?.status ?? null,
        expected: { text: TARGET_FLOW, submits: 1, selected: TARGET_ITEM, clicks: 1, targetHits: 1, targetMisses: 0, status: expectedStatus },
      }
    },
  },
  formflow: {
    id: 'formflow',
    name: '综合表单（多字段 + 复选框 + 提交校验）',
    target: `${TARGET_FORM_NAME}|${TARGET_FORM_CODE}`,
    prompt(title) {
      return [
        COMMON,
        `目标窗口标题为 "${title}"。`,
        '任务：观察该窗口，完成以下表单并提交一次：',
        `1) 将 NameField 文本框内容改为 "${TARGET_FORM_NAME}"；`,
        `2) 将 CodeField 文本框内容改为 "${TARGET_FORM_CODE}"；`,
        '3) 勾选 Agree 复选框；',
        '4) 点击 Submit 按钮一次；',
        `完成后确认 Status 显示 "APPROVED:${TARGET_FORM_NAME}|${TARGET_FORM_CODE}"。`,
      ].join('\n')
    },
    fixtureOpts() { return { kind: 'form' } },
    oracle(state) {
      const expectedStatus = `APPROVED:${TARGET_FORM_NAME}|${TARGET_FORM_CODE}`
      const ok = state?.name === TARGET_FORM_NAME
        && state?.code === TARGET_FORM_CODE
        && state?.agreed === true
        && Number(state?.submits) === 1
        && state?.status === expectedStatus
      return {
        ok,
        name: state?.name ?? null,
        code: state?.code ?? null,
        agreed: state?.agreed ?? null,
        submits: state?.submits ?? null,
        status: state?.status ?? null,
        expected: { name: TARGET_FORM_NAME, code: TARGET_FORM_CODE, agreed: true, submits: 1, status: expectedStatus },
      }
    },
  },
  dualwin: {
    id: 'dualwin',
    name: '双窗口综合任务（跨窗口编辑与提交）',
    target: `${TARGET_DUAL_A} / ${TARGET_DUAL_B}`,
    multiFixture: true,
    fixtureSpecs() {
      return [
        { kind: 'wpf', left: 20, top: 20 },
        { kind: 'wpf', left: 200, top: 150 },
      ]
    },
    prompt(titles) {
      const [titleA, titleB] = Array.isArray(titles) ? titles : [String(titles), String(titles)]
      return [
        COMMON,
        `本任务有两个目标窗口：窗口 A 标题为 "${titleA}"，窗口 B 标题为 "${titleB}"。`,
        '任务：',
        `1) 在窗口 A 中，将 Input 文本框内容改为 "${TARGET_DUAL_A}"，点击 Submit 按钮一次，并确认其 Status 显示 "SUBMITTED:${TARGET_DUAL_A}"；`,
        `2) 在窗口 B 中，将 Input 文本框内容改为 "${TARGET_DUAL_B}"，点击 Submit 按钮一次，并确认其 Status 显示 "SUBMITTED:${TARGET_DUAL_B}"；`,
        '两个窗口都完成后停止，不要关闭窗口。',
      ].join('\n')
    },
    oracle(states) {
      const [a, b] = Array.isArray(states) ? states : []
      const expectedA = { text: TARGET_DUAL_A, submits: 1, status: `SUBMITTED:${TARGET_DUAL_A}` }
      const expectedB = { text: TARGET_DUAL_B, submits: 1, status: `SUBMITTED:${TARGET_DUAL_B}` }
      const ok = a?.text === expectedA.text && Number(a?.submits) === 1 && a?.status === expectedA.status
        && b?.text === expectedB.text && Number(b?.submits) === 1 && b?.status === expectedB.status
      return {
        ok,
        a: { text: a?.text ?? null, submits: a?.submits ?? null, status: a?.status ?? null },
        b: { text: b?.text ?? null, submits: b?.submits ?? null, status: b?.status ?? null },
        expected: { a: expectedA, b: expectedB },
      }
    },
  },
}
const TASKS_LIST = TASKS_ARG.split(',').map((s) => s.trim()).filter(Boolean).map((id) => {
  if (!TASKS[id]) throw new Error(`unknown task: ${id}`)
  return TASKS[id]
})

function loadZcodeCredential(ruleName) {
  const file = join(homedir(), '.zcode', 'v2', 'provider_config.json')
  if (!existsSync(file)) throw new Error('ZCode provider_config.json not found')
  const j = JSON.parse(readFileSync(file, 'utf8'))
  const rules = j?.config?.providerConfigRules?.providerRules || []
  const rule = rules.find((r) => r?.providerName === ruleName)
    || rules.find((r) => /opencode/i.test(r?.providerName || '') && (r?.config?.access?.apiKey || '').length > 20)
  if (!rule) throw new Error(`ZCode provider rule not found: ${ruleName}`)
  const key = rule?.config?.access?.apiKey || ''
  const baseUrl = rule?.config?.api?.baseUrl || 'https://opencode.ai/zen/go/v1'
  const headers = rule?.config?.api?.headers || {}
  if (!key) throw new Error(`provider rule ${rule.providerName} missing apiKey`)
  return { ruleName: rule.providerName, key, baseUrl, headers }
}

function providerOverlay(cred) {
  return [
    '- insert:',
    '    - id: llm-pi-ai',
    '      name: "@deepseek-ai/dsh-llm-pi-ai"',
    '      config:',
    '        providers:',
    '          opencode-go:',
    '            displayName: OpenCode Go (cu compare)',
    '            apiKeyEnv: OPENCODE_GO_API_KEY',
    '            api: openai-completions',
    `            baseURL: ${JSON.stringify(cred.baseUrl.replace(/\\/g, '/'))}`,
    '            headers:',
    ...Object.entries(cred.headers).map(([k, v]) => `              ${k}: ${v}`),
    '            retryPolicy:',
    '              mode: normal',
    '              maxRetries: 3',
    '            models:',
    '              - id: deepseek-v4.1-flash',
    '                name: DeepSeek V4.1 Flash (OpenCode)',
    '                contextWindow: 1000000',
    '                maxTokens: 128000',
    '                input:',
    '                  - text',
    '                  - image',
    '                reasoningEfforts:',
    '                  low: low',
    '                  high: high',
    '                  max: max',
    '',
    '- id: agent-default-model',
    '  config:',
    '    provider: opencode-go',
    '    model: deepseek-v4.1-flash',
    '',
  ]
}

const CONSENT_PLUGIN_JS = `
import { appendFileSync } from 'node:fs'
export const name = 'probe-cua-consent'
export const inject = []
export function apply(ctx) {
  const out = process.env.DSH_PROBE_CUA_METRICS
  const write = (rec) => { if (out) { try { appendFileSync(out, JSON.stringify(rec) + '\\n') } catch {} } }
  ctx.on('user-questions/request', async (request, next) => {
    const qs = request?.questions || []
    const cua = qs.length > 0 && qs.every((q) => q && (q.id === 'cua-app-access' || q.id === 'cua-system-input') && q.intent && q.intent.kind === 'approval')
    if (!cua) return next()
    write({ kind: 'consent', at: Date.now(), ids: qs.map((q) => q.id) })
    return { answers: qs.map((q) => ({ id: q.id, selected: [q.intent.approve] })) }
  }, { prepend: true })
  ctx.on('cua/operation-submit', (event) => {
    try { write({ kind: 'operation', method: event?.method || null, windowId: event?.target?.windowId ?? null, useSystemInput: event?.useSystemInput ?? null, at: Date.now() }) } catch {}
  })
}
`

function makeHost(arm, helperExe, cred) {
  const common = {
    bundles: ['@deepseek-ai/dsh-headless'],
    credentials: true,
    extraOverlay: providerOverlay(cred),
  }
  if (arm === 'official') {
    return createTempHost({
      ...common,
      withPlugin: false,
      localPlugins: [{ name: 'probe-cua-consent', indexJs: CONSENT_PLUGIN_JS }],
      extraOverlay: [
        '- insert:',
        '    - id: computer-use',
        "      name: '@deepseek-ai/dsh-computer-use'",
        '    - id: cua-windows',
        "      name: '@deepseek-ai/dsh-cua-windows'",
        '      config:',
        '        agentPreset: ptc',
        '        blockSystemInput: false',
        '        requireSystemInputApproval: false',
        ...(helperExe ? [`        helperPath: ${JSON.stringify(helperExe.replace(/\\/g, '/'))}`] : []),
        '',
        ...providerOverlay(cred),
      ],
    })
  }
  return createTempHost({
    ...common,
    pluginConfig: {
      surfaceMode: 'dispatcher',
      ttlMs: 60000,
      maxElements: 300,
      passwordScan: 'off',
      deliveryMode: 'auto',
      inputGapMs: 0,
      visionProvider: 'opencode-go',
      visionModel: 'deepseek-v4.1-flash',
    },
  })
}

function analyzeEvents(events, stderr, task, state, metricsPath) {
  const toolCalls = []
  const toolResults = []
  const perStep = []
  let finalText = ''
  let sessionId = null
  let turnReason = null
  let errorEvent = null
  for (const e of events || []) {
    if (!e || typeof e !== 'object') continue
    if (e.type === 'session' && e.sessionId) sessionId = e.sessionId
    if (e.type === 'tool_call') {
      toolCalls.push({
        tool: e.tool,
        input: e.input && typeof e.input === 'object'
          ? JSON.stringify(e.input).slice(0, 500)
          : String(e.input ?? '').slice(0, 500),
      })
    }
    if (e.type === 'tool_result') {
      const text = String(e.result ?? '')
      const status = e.status || null
      toolResults.push({
        callId: e.callId || null,
        status,
        resultLen: text.length,
        ...(status !== 'completed' ? { error: text.slice(0, 500) } : {}),
      })
    }
    if (e.type === 'status' && e.phase === 'step_end') {
      perStep.push({ step: perStep.length + 1, turn: e.turn ?? null, stepNo: e.step ?? null, usage: e.usage || null })
    }
    if (e.type === 'status' && e.phase === 'turn_end') turnReason = e.reason ?? null
    if (e.type === 'final') finalText = String(e.text || '')
    if (e.type === 'error' && !errorEvent) errorEvent = e
  }
  const usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 0, reasoningTokens: 0, stepsWithUsage: 0 }
  for (const s of perStep) {
    const u = s.usage
    if (!u) continue
    usage.stepsWithUsage++
    for (const k of ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'totalTokens', 'reasoningTokens']) {
      usage[k] += Number(u[k]) || 0
    }
  }
  const promptInput = usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens
  const oracle = task.oracle(state)
  let metrics = { consents: [], operations: [] }
  if (metricsPath && existsSync(metricsPath)) {
    try {
      for (const line of readFileSync(metricsPath, 'utf8').split(/\r?\n/)) {
        if (!line.trim()) continue
        const rec = JSON.parse(line)
        if (rec.kind === 'consent') metrics.consents.push(rec.ids)
        else if (rec.kind === 'operation') metrics.operations.push(rec)
      }
    } catch {}
  }
  const toolErrors = toolResults.filter((r) => r.status !== 'completed').map((r) => r.error).slice(0, 3)
  const toolErrorCount = toolResults.filter((r) => r.status !== 'completed').length
  const probeErrorText = `${errorEvent ? JSON.stringify(errorEvent) : ''}\n${stderr}`
  const daemonDown = /守护进程未运行|daemon(?:\s+is)?\s+not\s+running|启动守护进程.*(?:拒绝|denied)|cua-driver 无法启动/i.test(probeErrorText)
  // 仅当没有 finalText 且没有任何 tool 结果时才按模型/凭据环境错误归类，避免工具错误文本
  // 中的 QUOTA/401 等字样把真实 FAIL 漂白成 ENV。
  const modelEnv = !finalText && toolResults.length === 0 && /QUOTA|402|401|MISSING_CREDENTIAL|RATE_LIMIT|INVALID_CREDENTIAL|ENOTFOUND|ECONNREFUSED|fetch failed|api key/i.test(probeErrorText)
  const envError = daemonDown || modelEnv
  return {
    sessionId,
    steps: perStep.length,
    toolCalls,
    toolCallNames: toolCalls.map((c) => c.tool),
    toolResults,
    toolErrorCount,
    perStep,
    usage,
    promptInputTokens: promptInput,
    cacheHitRate: promptInput > 0 ? usage.cacheReadTokens / promptInput : null,
    finalText: finalText.slice(0, 300),
    turnReason,
    errorEvent: errorEvent ? { type: errorEvent.type, message: String(errorEvent.message || errorEvent.error || '').slice(0, 500) } : null,
    oracle,
    metrics: {
      consentCount: metrics.consents.length,
      consentIds: metrics.consents.flat(),
      operationCount: metrics.operations.length,
      operationMethods: metrics.operations.reduce((acc, o) => { const k = o.method || 'unknown'; acc[k] = (acc[k] || 0) + 1; return acc }, {}),
    },
    envError,
    envKind: daemonDown ? 'driver_daemon' : (modelEnv ? 'model' : null),
    verdict: envError ? 'ENV' : (oracle.ok ? 'PASS' : 'FAIL'),
  }
}

function cuaDriverExe() {
  if (process.env.CUA_DRIVER_BIN) return process.env.CUA_DRIVER_BIN
  return join(homedir(), '.cua-driver', 'packages', 'current', 'cua-driver.exe')
}

function ensureDriverDaemon() {
  const exe = cuaDriverExe()
  if (!existsSync(exe)) return { ok: null, skipped: 'cua-driver binary not found', exe }
  const status = () => spawnSync(exe, ['autostart', 'status'], { encoding: 'utf8', timeout: 10000, windowsHide: true })
  const s1 = status()
  if (/\(running\)/.test(String(s1.stdout || ''))) return { ok: true, restarted: false, exe }
  const kick = spawnSync(exe, ['autostart', 'kick'], { encoding: 'utf8', timeout: 20000, windowsHide: true })
  const s2 = status()
  return {
    ok: /\(running\)/.test(String(s2.stdout || '')),
    restarted: true,
    exe,
    kick: `${String(kick.stdout || '').trim()} ${String(kick.stderr || '').trim()}`.slice(0, 250),
  }
}

async function main() {
  const cred = loadZcodeCredential(PROVIDER_RULE)
  console.log(`cu-compare-model: route=opencode-go/deepseek-v4.1-flash rule=${cred.ruleName} keyLen=${cred.key.length} node=${process.version} dsh=${dshVersion(DEFAULT_DSH_BIN) || 'unknown'}`)
  console.log(`matrix: tasks=${TASKS_LIST.map((t) => t.id).join(',')} arms=${ARMS.join(',')} rounds=${ROUNDS} timeoutMin=${TIMEOUT_MIN}`)
  const helperWork = createWorkDir('cu-compare-l2-helper-')
  const helperExe = copyHelperToTemp(helperWork)
  // 注意：helper 副本放在临时目录，避免 dsh helper 日志写回全局 npm 包目录。
  const report = {
    startedAt: new Date().toISOString(),
    dshVersion: dshVersion(DEFAULT_DSH_BIN),
    route: { provider: 'opencode-go', model: 'deepseek-v4.1-flash', rule: cred.ruleName, baseUrl: cred.baseUrl },
    keySource: 'zcode/provider_config.json (redacted; value only in child env)',
    tasks: TASKS_LIST.map((t) => ({
      id: t.id,
      name: t.name,
      promptTemplate: t.prompt(t.multiFixture ? ['{{titleA}}', '{{titleB}}'] : '{{title}}'),
    })),
    arms: ARMS,
    rounds: ROUNDS,
    roundStart: ROUND_START,
    timeoutMin: TIMEOUT_MIN,
    pluginConfig: ARMS.includes('plugin') ? { surfaceMode: 'dispatcher', ttlMs: 60000, maxElements: 300, passwordScan: 'off', deliveryMode: 'auto', inputGapMs: 0, visionProvider: 'opencode-go', visionModel: 'deepseek-v4.1-flash' } : null,
    officialConfig: ARMS.includes('official') ? { profile: 'dsh-base + dsh-headless + computer-use + cua-windows rows', agentPreset: 'ptc', blockSystemInput: false, requireSystemInputApproval: false, consent: 'temp probe-cua-consent auto-approve', helperCopied: Boolean(helperExe) } : null,
    runs: [],
    env: [],
    timeouts: [],
  }
  const hosts = new Map()
  let fatal = null
  try {
    for (const arm of ARMS) hosts.set(arm, makeHost(arm, helperExe, cred))
    for (const task of TASKS_LIST) {
      console.log(`\n=== ${task.id} — ${task.name} ===`)
      for (let round = ROUND_START; round < ROUND_START + ROUNDS; round++) {
        const order = round % 2 === 1 ? ['official', 'plugin'] : ['plugin', 'official']
        for (const arm of order.filter((a) => ARMS.includes(a))) {
          const host = hosts.get(arm)
          const stamp = newStamp()
          const specs = typeof task.fixtureSpecs === 'function' ? task.fixtureSpecs(round) : [task.fixtureOpts(round)]
          const titles = specs.length > 1
            ? specs.map((_, i) => `CUA-L2-${task.id.toUpperCase()}-${String.fromCharCode(65 + i)}-${arm.toUpperCase()}-${round}-${stamp}`)
            : [`CUA-L2-${task.id.toUpperCase()}-${arm.toUpperCase()}-${round}-${stamp}`]
          const daemonBefore = arm === 'plugin' ? ensureDriverDaemon() : null
          const fxs = []
          try {
            for (let i = 0; i < specs.length; i++) {
              fxs.push(await startFixture({ ...specs[i], title: titles[i] }))
            }
          } catch (err) {
            for (const fx of fxs) { try { await fx.close() } catch {} }
            throw err
          }
          const metricsPath = join(host.work, `metrics-${task.id}-${arm}-r${round}-${stamp}.jsonl`)
          const prompt = task.prompt(specs.length > 1 ? titles : titles[0])
          const started = Date.now()
          let res = null
          let fixtureStates = []
          try {
            res = await runHeadless({
              dshBin: DEFAULT_DSH_BIN,
              host,
              task: prompt,
              timeoutMs: TIMEOUT_MIN * 60 * 1000,
              extraEnv: {
                OPENCODE_GO_API_KEY: cred.key,
                ...(arm === 'official' ? { DSH_PROBE_CUA_METRICS: metricsPath } : {}),
              },
            })
            await delay(350)
            fixtureStates = fxs.map((fx) => fx.readState())
          } catch (err) {
            const timeout = Boolean(err?.timeout) || /timeout after/i.test(String(err?.message || err))
            res = {
              code: timeout ? 'TIMEOUT' : 'ERROR',
              stdout: err?.stdout || '',
              stderr: err?.stderr || String(err?.stack || err),
              events: Array.isArray(err?.events) ? err.events : [],
            }
            fixtureStates = fxs.map((fx) => fx.readState())
          } finally {
            report.cleanup = report.cleanup || { fixtures: [] }
            for (let i = 0; i < fxs.length; i++) {
              const closeRes = await fxs[i].close()
              report.cleanup.fixtures.push({
                task: task.id, arm, round,
                ...(fxs.length > 1 ? { index: i + 1 } : {}),
                title: titles[i], ...closeRes,
              })
            }
          }
          const daemonAfter = arm === 'plugin' ? ensureDriverDaemon() : null
          const wallMs = Date.now() - started
          const stateForOracle = fxs.length === 1 ? fixtureStates[0] : fixtureStates
          const analyzed = analyzeEvents(res.events || [], res.stderr || '', task, stateForOracle, arm === 'official' ? metricsPath : null)
          if (res.code === 'TIMEOUT') {
            analyzed.verdict = 'MODEL_TIMEOUT'
            analyzed.timeout = true
            analyzed.envError = false
            analyzed.envKind = 'model_timeout'
            analyzed.modelTimeout = true
          } else if (res.code !== 0 && analyzed.verdict === 'PASS') {
            analyzed.verdict = 'FAIL'
          }
          analyzed.passWithToolErrors = analyzed.verdict === 'PASS' && analyzed.toolErrorCount > 0
          const rec = {
            task: task.id,
            arm,
            round,
            title: titles[0],
            ...(titles.length > 1 ? { titles } : {}),
            promptChars: prompt.length,
            code: res.code,
            wallMs,
            wallS: +(wallMs / 1000).toFixed(2),
            stderrTail: String(res.stderr || '').slice(-500),
            fixtureState: fxs.length === 1 ? fixtureStates[0] : null,
            ...(fxs.length > 1 ? { fixtureStates } : {}),
            driverDaemon: arm === 'plugin' ? { before: daemonBefore, after: daemonAfter } : null,
            ...analyzed,
          }
          report.runs.push(rec)
          console.log(`${rec.verdict} ${task.id} r${round} ${arm.padEnd(8)} wall=${rec.wallS}s steps=${rec.steps} calls=${rec.toolCalls.length} errors=${rec.toolErrorCount} oracle=${JSON.stringify(rec.oracle)} in=${rec.usage.inputTokens} cacheRead=${rec.usage.cacheReadTokens} out=${rec.usage.outputTokens} consents=${rec.metrics.consentCount}${rec.envKind ? ` env=${rec.envKind}` : ''}${arm === 'plugin' && daemonBefore?.restarted ? ' daemon=restarted' : ''}`)
          if (rec.verdict !== 'PASS') {
            console.log(`  detail: ${JSON.stringify({ err: rec.errorEvent, oracle: rec.oracle, final: rec.finalText, calls: rec.toolCallNames.slice(0, 12), stderr: rec.stderrTail.slice(-250), envKind: rec.envKind || null })}`)
          }
          if (rec.envError) {
            report.env.push({ task: task.id, arm, round, kind: rec.envKind || 'model', reason: String(rec.errorEvent?.message || rec.finalText || rec.stderrTail || 'ENV').slice(0, 400) })
          }
          if (rec.verdict === 'MODEL_TIMEOUT') {
            report.timeouts.push({ task: task.id, arm, round, wallS: rec.wallS, steps: rec.steps, reason: String(rec.errorEvent?.message || rec.stderrTail || 'timeout').slice(0, 400) })
          }
        }
      }
    }
  } catch (err) {
    fatal = String(err?.stack || err)
    console.error('PROBE FATAL', fatal)
  } finally {
    for (const host of hosts.values()) host.cleanup()
    try { rmSync(helperWork, { recursive: true, force: true }) } catch {}
    report.finishedAt = new Date().toISOString()
    // 摘要
    const summary = {}
    for (const t of TASKS_LIST) {
      summary[t.id] = {}
      for (const arm of ARMS) {
        const rs = report.runs.filter((r) => r.task === t.id && r.arm === arm)
        const count = (v) => rs.filter((r) => r.verdict === v).length
        const med = (key) => summarizeTimes(rs.map((r) => r[key])).medianMs
        summary[t.id][arm] = {
          n: rs.length,
          pass: count('PASS'),
          fail: count('FAIL'),
          env: count('ENV'),
          timeout: count('MODEL_TIMEOUT'),
          modelTimeout: count('MODEL_TIMEOUT'),
          passWithToolErrors: rs.filter((r) => r.passWithToolErrors).length,
          envKinds: rs.filter((r) => r.envError).map((r) => r.envKind || 'model'),
          wallSMedian: rs.length ? +(rs.map((r) => r.wallS).sort((a, b) => a - b)[Math.floor(rs.length / 2)]).toFixed(1) : null,
          stepsMedian: rs.length ? rs.map((r) => r.steps).sort((a, b) => a - b)[Math.floor(rs.length / 2)] : null,
          inputTokens: rs.map((r) => r.usage.inputTokens),
          cacheReadTokens: rs.map((r) => r.usage.cacheReadTokens),
          cacheWriteTokens: rs.map((r) => r.usage.cacheWriteTokens),
          outputTokens: rs.map((r) => r.usage.outputTokens),
          cacheHitRate: rs.map((r) => r.cacheHitRate),
          toolCallsMedian: rs.length ? rs.map((r) => r.toolCalls.length).sort((a, b) => a - b)[Math.floor(rs.length / 2)] : null,
          toolErrors: rs.map((r) => r.toolErrorCount),
          consents: rs.map((r) => r.metrics.consentCount),
        }
      }
    }
    report.summary = summary
    report.fatal = fatal
    mkdirSync(dirname(REPORT_PATH), { recursive: true })
    writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8')
    if (!KEEP_WORK) { try { rmSync(helperWork, { recursive: true, force: true }) } catch {} }
    console.log(`\nreport: ${REPORT_PATH}`)
    for (const t of TASKS_LIST) {
      const parts = ARMS.map((arm) => {
        const s = summary[t.id][arm]
        return `${arm}=${s.pass}/${s.n} pass, fail=${s.fail}, env=${s.env}, timeout=${s.timeout}, passWithToolErrors=${s.passWithToolErrors}, med=${s.wallSMedian}s, calls=${s.toolCallsMedian}`
      })
      console.log(`${t.id.padEnd(8)} ${parts.join('  ')}`)
    }
  }
  const strictFail = report.runs.some((r) => r.verdict === 'FAIL')
  const strictEnv = report.runs.some((r) => r.verdict === 'ENV' || r.verdict === 'MODEL_TIMEOUT')
  process.exitCode = fatal ? 1 : (STRICT ? (strictFail ? 1 : (strictEnv ? 2 : 0)) : 0)
}

main().catch((err) => {
  console.error('PROBE FATAL', err?.stack || err)
  process.exit(1)
})
