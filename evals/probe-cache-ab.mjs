/**
 * probe-cache-ab.mjs —— 真实模型缓存/成本对比探针（不进入 npm 包）。
 *
 * 支持：
 *  - opencode-go（历史回退路由，兼容原命令）与 deepseek-official（dsh 0.3.0-rc.3 官方主路由）；
 *  - 多模型（--models）与轻/重桌面任务（--tasks light,heavy）；
 *  - 临时隔离 DSH_HOME + profile（当前工作树 junction）；每轮新建自建 WPF fixture；
 *  - 记录每步 usage、步数、工具调用、耗时、oracle、宿主 toolHistory 与可选 wire 捕获摘要；
 *  - API key 仅运行时从本地 ZCode provider_config / 启动环境读取，通过子进程 env 注入，
 *    不打印、不写入 overlay/报告/临时文件；报告写 gitignored 目录或 %TEMP%。
 *
 * 用法：
 *   node evals/probe-cache-ab.mjs --provider opencode-go --models deepseek-v4.1-flash --surfaces dispatcher,hybrid,expand --rounds 3
 *   node evals/probe-cache-ab.mjs --provider deepseek-official --models deepseek-flash --surfaces dispatcher,expand --tasks light,heavy --rounds 1 --capture-wire --out %TEMP%/cache-ab-official.json
 *   node evals/probe-cache-ab.mjs --provider opencode-go --surfaces dispatcher --plugin-config <fast-preset.json> --rounds 3 --out %TEMP%/cache-ab-fast.json
 * 说明：--plugin-config <file> 是可选的插件配置覆盖 JSON（例如快速模式候选预设），合并到探针默认
 *       pluginConfig 上并写入报告（不要放密钥）；未提供时保持历史默认配置不变。
 * 输出：
 *   报告写到 evals/headless-runs/cache-ab/<stamp>.json（已 gitignore）或 --out；stdout 打印摘要。
 */
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import {
  DEFAULT_DSH_BIN, REPO_ROOT, createTempHost, dshVersion, readJsonl, runHeadless,
} from './lib/host-probe.mjs'
import { startFixture as startCompareFixture } from './lib/cu-compare-fixture.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const PS = process.env.DSH_POWERSHELL || 'powershell.exe'

const argv = process.argv.slice(2)
const val = (name, dflt = '') => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt
}
const parseList = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean)

const PROVIDER = String(val('provider', 'opencode-go')).trim()
const PROVIDERS = {
  'opencode-go': {
    provider: 'opencode-go',
    defaultModel: 'deepseek-v4.1-flash',
    keyEnv: 'OPENCODE_GO_API_KEY',
    defaultRule: 'opencode go 6649',
  },
  'deepseek-official': {
    provider: 'deepseek-official',
    defaultModel: 'deepseek-flash',
    keyEnv: 'DEEPSEEK_API_KEY',
    defaultRule: 'deepseek api',
  },
}
const ROUTE = PROVIDERS[PROVIDER]
if (!ROUTE) throw new Error(`unsupported --provider ${PROVIDER} (expected opencode-go|deepseek-official)`)

const SURFACES = parseList(val('surfaces', 'dispatcher,hybrid,expand'))
const TASKS_REQUESTED = parseList(val('tasks', val('task', 'light')))
const MODELS = parseList(val('models', ''))
if (!MODELS.length) MODELS.push(ROUTE.defaultModel)
const ROUNDS = Math.max(1, Number(val('rounds', '3')) || 3)
const TIMEOUT_MIN = Math.max(1, Number(val('timeout-min', '6')) || 6)
const DSH_BIN = val('dsh-bin', DEFAULT_DSH_BIN)
const PROVIDER_RULE = val('provider-rule', ROUTE.defaultRule)
const CAPTURE_WIRE = argv.includes('--capture-wire') || process.env.CACHE_AB_CAPTURE_WIRE === '1'
const PLUGIN_CONFIG_FILE = val('plugin-config', '')
const PLUGIN_CONFIG_OVERRIDES = (() => {
  if (!PLUGIN_CONFIG_FILE) return {}
  const parsed = JSON.parse(readFileSync(resolve(PLUGIN_CONFIG_FILE), 'utf8'))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`--plugin-config must point to a JSON object: ${PLUGIN_CONFIG_FILE}`)
  }
  return parsed
})()
const STAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const REPORT_PATH = resolve(ROOT, val('out', join('evals', 'headless-runs', 'cache-ab', `${STAMP}.json`)))
mkdirSync(dirname(REPORT_PATH), { recursive: true })

const TITLE_LIGHT = 'CUA-CACHE-AB-FIXTURE'
const TARGET_LIGHT = 'CUA-TARGET-7K2'
const HEAVY_TITLE = 'CUA-CACHE-AB-HEAVY'
const HEAVY_TARGET = 'CUA-HEAVY-7K2'
const HEAVY_SELECTED = 'CUA-ITEM-27'
const PROMPT_LIGHT = [
  '你只能使用桌面工具（computer_do / screen_observe 等）通过图形界面完成，禁止使用命令行、终端、文件读写/搜索或任何绕过界面的工具。不要向用户提问。',
  `目标窗口标题为 "${TITLE_LIGHT}"。`,
  `任务：观察该窗口，将 Input 文本框内容改为 "${TARGET_LIGHT}"（可点击 Input 后 Ctrl+A 再输入，或使用 set_value），点击 Submit 按钮，并确认 Status 显示 "SUBMITTED:${TARGET_LIGHT}"。`,
  '如果当前工具说明提供 expand 模式，请先调用 computer_do({action:"expand",groups:["actions"]}) 展开动作工具；否则按当前工具说明操作。',
  '完成后只回复 DONE。',
].join('\n')
const PROMPT_HEAVY = [
  '你只能使用桌面工具（computer_do / screen_observe 等）通过图形界面完成，禁止使用命令行、终端、文件读写/搜索或任何绕过界面的工具。不要向用户提问。',
  `目标窗口标题为 "${HEAVY_TITLE}"。`,
  `任务：观察该窗口，将 Input 文本框内容改为 "${HEAVY_TARGET}" 并点击 Submit 一次；点击 ClickMe 按钮一次；依次选择 CUA-ITEM-05、CUA-ITEM-12、${HEAVY_SELECTED}（需要时滚动 ScrollArea），最终 Status 显示 "SELECTED:${HEAVY_SELECTED}"。`,
  '如果当前工具说明提供 expand 模式，请先调用 computer_do({action:"expand",groups:["actions"]}) 展开动作工具；否则按当前工具说明操作。',
  '完成后只回复 DONE。',
].join('\n')

const TASKS = {
  light: {
    id: 'light', title: TITLE_LIGHT, target: TARGET_LIGHT, fixtureKind: 'light', prompt: PROMPT_LIGHT,
    oracle(state) {
      return Boolean(state && state.text === TARGET_LIGHT
        && state.status === `SUBMITTED:${TARGET_LIGHT}` && Number(state.submits) >= 1)
    },
  },
  heavy: {
    id: 'heavy', title: HEAVY_TITLE, target: HEAVY_TARGET, fixtureKind: 'compare', prompt: PROMPT_HEAVY,
    oracle(state) {
      return Boolean(state && state.text === HEAVY_TARGET
        && Number(state.submits) === 1 && Number(state.clicks) === 1
        && state.selected === HEAVY_SELECTED && state.status === `SELECTED:${HEAVY_SELECTED}`)
    },
  },
}
for (const task of TASKS_REQUESTED) {
  if (!TASKS[task]) throw new Error(`unsupported --tasks entry ${task} (expected light|heavy)`)
}

function redactText(text, secrets = []) {
  let s = String(text || '')
  for (const sec of secrets) {
    if (typeof sec === 'string' && sec.length >= 8) s = s.split(sec).join('[redacted]')
  }
  return s.replace(/sk-[A-Za-z0-9_-]{10,}/g, '[redacted-key]')
}

function loadZcodeRule(ruleName, { allowOpencodeFallback = false } = {}) {
  const file = join(homedir(), '.zcode', 'v2', 'provider_config.json')
  if (!existsSync(file)) return null
  const j = JSON.parse(readFileSync(file, 'utf8'))
  const rules = j?.config?.providerConfigRules?.providerRules || []
  let rule = rules.find((r) => r?.providerName === ruleName)
  if (!rule && allowOpencodeFallback) {
    rule = rules.find((r) => /opencode/i.test(r?.providerName || '') && (r?.config?.access?.apiKey || '').length > 20)
  }
  if (!rule) return null
  const key = rule?.config?.access?.apiKey || ''
  if (!key) return null
  return {
    ruleName: rule.providerName,
    key,
    baseUrl: rule?.config?.api?.baseUrl || (allowOpencodeFallback ? 'https://opencode.ai/zen/go/v1' : ''),
    headers: rule?.config?.api?.headers || {},
  }
}

function resolveCredential(route, ruleName) {
  if (route.provider === 'deepseek-official') {
    const envKey = process.env.DEEPSEEK_API_KEY || ''
    if (envKey) return { ruleName: 'env:DEEPSEEK_API_KEY', key: envKey, baseUrl: '', headers: {} }
    const z = loadZcodeRule(ruleName, { allowOpencodeFallback: false })
    if (z?.key) return z
    throw new Error(`缺少 deepseek-official 凭据：DEEPSEEK_API_KEY 或 ZCode 规则 "${ruleName}"`)
  }
  const z = loadZcodeRule(ruleName, { allowOpencodeFallback: true })
  if (!z?.key) throw new Error(`ZCode provider_config 中未找到 opencode 规则 (${ruleName})`)
  return z
}

function providerOverlay(route, cred, model, captureProxyUrl = '') {
  if (route.provider === 'deepseek-official') {
    const lines = [
      '- id: agent-default-model',
      '  config:',
      '    provider: deepseek-official',
      `    model: ${JSON.stringify(model)}`,
      '',
    ]
    if (captureProxyUrl) {
      lines.push(
        '- id: llm-deepseek',
        '  config:',
        `    baseURL: ${JSON.stringify(captureProxyUrl)}`,
        '    apiKeyEnv: DEEPSEEK_API_KEY',
        '',
      )
    }
    return lines
  }
  return [
    '- insert:',
    '    - id: llm-pi-ai',
    '      name: "@deepseek-ai/dsh-llm-pi-ai"',
    '      config:',
    '        providers:',
    '          opencode-go:',
    '            displayName: OpenCode Go (cache ab)',
    '            apiKeyEnv: OPENCODE_GO_API_KEY',
    '            api: openai-completions',
    `            baseURL: ${JSON.stringify(String(cred.baseUrl || '').replace(/\\/g, '/'))}`,
    ...(Object.keys(cred.headers || {}).length ? [
      '            headers:',
      ...Object.entries(cred.headers).map(([k, v]) => `              ${k}: ${v}`),
    ] : []),
    '            retryPolicy:',
    '              mode: normal',
    '              maxRetries: 3',
    '            models:',
    `              - id: ${model}`,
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
    `    model: ${model}`,
    '',
  ]
}

function summarizeMessagesPayload(req, bodyObj) {
  const beta = typeof req.headers?.['anthropic-beta'] === 'string' ? req.headers['anthropic-beta'] : ''
  const tools = Array.isArray(bodyObj?.tools)
    ? bodyObj.tools.map((t) => ({ name: String(t?.name || ''), defer: Boolean(t?.defer_loading) }))
    : []
  const updateBlocks = []
  const scan = (arr) => {
    if (!Array.isArray(arr)) return
    for (const b of arr) {
      if (!b || typeof b !== 'object') continue
      if (b.type === 'tool_addition' || b.type === 'tool_removal') {
        updateBlocks.push({ type: b.type, name: String(b.name || b.toolName || b.tool_name || '') })
      }
    }
  }
  scan(bodyObj?.system)
  for (const m of Array.isArray(bodyObj?.messages) ? bodyObj.messages : []) scan(m?.content)
  return {
    method: req.method || '',
    path: req.url || '',
    model: typeof bodyObj?.model === 'string' ? bodyObj.model : null,
    stream: Boolean(bodyObj?.stream),
    anthropicBeta: beta,
    hasToolChangeBeta: /mid-conversation-tool-changes/i.test(beta),
    toolCount: tools.length,
    deferredToolCount: tools.filter((t) => t.defer).length,
    deferredTools: tools.filter((t) => t.defer).map((t) => t.name),
    toolNames: tools.map((t) => t.name),
    toolUpdateBlockCount: updateBlocks.length,
    toolUpdateBlocks: updateBlocks,
  }
}

async function startMessagesCaptureProxy({ upstreamBase = 'https://api.deepseek.com/anthropic' } = {}) {
  const records = []
  const upstream = new URL(upstreamBase)
  const server = createServer((req, res) => {
    const chunks = []
    let bytes = 0
    let truncated = false
    req.on('data', (d) => {
      bytes += d.length
      if (bytes <= 8 * 1024 * 1024) chunks.push(d)
      else truncated = true
    })
    req.on('end', () => {
      const bodyBuf = Buffer.concat(chunks)
      let parsed = null
      try { parsed = JSON.parse(bodyBuf.toString('utf8')) } catch { /* keep null */ }
      const rec = summarizeMessagesPayload(req, parsed)
      if (truncated) rec.truncated = true
      records.push(rec)
      const headers = { ...req.headers }
      delete headers.host
      delete headers['content-length']
      const options = {
        hostname: upstream.hostname,
        port: upstream.port || 443,
        path: upstream.pathname.replace(/\/+$/u, '') + (req.url || ''),
        method: req.method || 'POST',
        headers,
      }
      const up = httpsRequest(options, (upRes) => {
        try {
          res.writeHead(upRes.statusCode || 502, upRes.headers)
          upRes.pipe(res)
        } catch (err) {
          rec.proxyError = String(err?.message || err)
          try { res.destroy() } catch { /* ignore */ }
        }
      })
      up.on('error', (err) => {
        rec.proxyError = String(err?.message || err)
        try { res.writeHead(502, { 'content-type': 'text/plain' }); res.end('proxy error') } catch { /* ignore */ }
      })
      up.end(bodyBuf)
    })
  })
  await new Promise((resolvePromise, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolvePromise)
  })
  const port = server.address().port
  return {
    url: `http://127.0.0.1:${port}`,
    records,
    close: () => new Promise((resolvePromise) => {
      try { server.closeAllConnections?.() } catch { /* ignore */ }
      server.close(() => resolvePromise())
    }),
  }
}

function lightCloseScript() {
  return String.raw`param([Parameter(Mandatory = $true)][long]$Hwnd)
$ErrorActionPreference = 'Stop'
$closed = $false
try {
  Add-Type -AssemblyName UIAutomationClient
  Add-Type -AssemblyName UIAutomationTypes
  $el = [System.Windows.Automation.AutomationElement]::FromHandle([IntPtr]$Hwnd)
  if ($el) {
    $wp = $el.GetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern)
    if ($wp) { $wp.Close(); $closed = $true }
  }
} catch {}
if (-not $closed) {
  try {
    Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CuaCacheAbClose {
  [DllImport("user32.dll", SetLastError = true)] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
}
"@
    [void][CuaCacheAbClose]::PostMessage([IntPtr]$Hwnd, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)
  } catch {}
}
`
}

function makeLightFixture(workDir) {
  const fixturePath = join(workDir, 'fixture.ps1')
  const closePath = join(workDir, 'close.ps1')
  const stateFile = join(workDir, 'state.json')
  writeFileSync(fixturePath, `
param([Parameter(Mandatory = $true)][string]$StateFile, [Parameter(Mandatory = $true)][string]$Title)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase
$script:state = [ordered]@{
  pid = $PID; hwnd = 0; title = $Title; text = 'SEED'; status = 'READY'; submits = 0; at = (Get-Date).ToString('o')
}
function Write-State {
  $script:state.at = (Get-Date).ToString('o')
  [IO.File]::WriteAllText($StateFile, ($script:state | ConvertTo-Json -Compress), (New-Object System.Text.UTF8Encoding($false)))
}
$app = New-Object System.Windows.Application
$win = New-Object System.Windows.Window
$win.Title = $Title
$win.Left = 160; $win.Top = 160; $win.Width = 560; $win.Height = 280
$win.WindowStartupLocation = [System.Windows.WindowStartupLocation]::Manual
$root = New-Object System.Windows.Controls.StackPanel
$tb = New-Object System.Windows.Controls.TextBox
$tb.Text = 'SEED'; $tb.Height = 30; $tb.Margin = '12,12,12,8'; $tb.FontSize = 16
[System.Windows.Automation.AutomationProperties]::SetName($tb, 'Input')
[System.Windows.Automation.AutomationProperties]::SetAutomationId($tb, 'Input')
$btn = New-Object System.Windows.Controls.Button
$btn.Content = 'Submit'; $btn.Height = 34; $btn.Margin = '12,0,12,8'
[System.Windows.Automation.AutomationProperties]::SetName($btn, 'Submit')
[System.Windows.Automation.AutomationProperties]::SetAutomationId($btn, 'Submit')
$status = New-Object System.Windows.Controls.TextBox
$status.IsReadOnly = $true; $status.Height = 28; $status.Margin = '12,0,12,8'
$status.Text = 'READY'
[System.Windows.Automation.AutomationProperties]::SetName($status, 'Status')
[System.Windows.Automation.AutomationProperties]::SetAutomationId($status, 'Status')
$tb.Add_TextChanged({ try { $script:state.text = [string]$tb.Text; Write-State } catch {} })
$btn.Add_Click({ try { $script:state.submits = [int]$script:state.submits + 1; $script:state.status = 'SUBMITTED:' + [string]$tb.Text; $status.Text = $script:state.status; Write-State } catch {} })
[void]$root.Children.Add($tb)
[void]$root.Children.Add($btn)
[void]$root.Children.Add($status)
$win.Content = $root
$win.Add_ContentRendered({
  try {
    $helper = New-Object System.Windows.Interop.WindowInteropHelper($win)
    $script:state.hwnd = [long]$helper.Handle
    $script:state.text = [string]$tb.Text
    Write-State
    [void]$tb.Focus()
  } catch {}
})
[void]$win.ShowDialog()
`, 'utf8')
  writeFileSync(closePath, lightCloseScript(), 'utf8')
  return { fixturePath, closePath, stateFile }
}

async function startLightFixture(fx, title) {
  const child = spawn(PS, ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', fx.fixturePath, '-StateFile', fx.stateFile, '-Title', title], {
    windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'],
  })
  let stderr = ''
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (d) => { stderr += d })
  let state = null
  const deadline = Date.now() + 30000
  while (Date.now() < deadline) {
    if (existsSync(fx.stateFile)) {
      try { state = JSON.parse(readFileSync(fx.stateFile, 'utf8')) } catch { state = null }
      if (state?.hwnd > 0 && Number(state.pid) === child.pid) break
    }
    if (child.exitCode !== null) break
    await delay(100)
  }
  if (!state?.hwnd) {
    try { child.kill() } catch { /* ignore */ }
    throw new Error(`fixture did not start: ${stderr.slice(0, 300)}`)
  }
  return { child, state, title, fx }
}

async function closeLightFixture(fixture) {
  const child = fixture?.child
  const stateFile = fixture?.fx?.stateFile
  let state = fixture?.state || {}
  try { state = JSON.parse(readFileSync(stateFile, 'utf8')) } catch { /* keep */ }
  const hwnd = Number(state?.hwnd || fixture?.state?.hwnd || 0)
  if (hwnd > 0 && child?.exitCode === null) {
    try {
      spawnSync(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', fixture.fx.closePath, '-Hwnd', String(hwnd)], {
        encoding: 'utf8', timeout: 12000, windowsHide: true,
      })
    } catch { /* ignore */ }
  }
  for (let i = 0; i < 50; i++) {
    if (!child || child.exitCode !== null) break
    await delay(80)
  }
  let forced = false
  if (child && child.exitCode === null) {
    try { child.kill(); forced = true } catch { /* ignore */ }
    for (let i = 0; i < 30; i++) {
      if (child.exitCode !== null) break
      await delay(80)
    }
  }
  return {
    kind: fixture?.fx?.fixturePath ? 'light' : 'unknown', title: fixture?.title || '',
    hwnd, closed: !child || child.exitCode !== null, forcedExactPid: forced, exitCode: child?.exitCode ?? null,
  }
}

function summarizeHistoryRecords(records) {
  let maxToolCount = 0
  let lastToolCount = 0
  const toolNames = new Set()
  const additions = new Set()
  const updateCount = records.reduce((n, r) => n + (Array.isArray(r?.history?.updates) ? r.history.updates.length : 0), 0)
  for (const rec of records) {
    const h = rec?.history
    if (!h) continue
    if (Array.isArray(h.toolNames)) {
      lastToolCount = h.toolNames.length
      maxToolCount = Math.max(maxToolCount, h.toolNames.length)
      for (const name of h.toolNames) toolNames.add(name)
    }
    for (const u of h.updates || []) for (const name of u.additions || []) additions.add(name)
  }
  return {
    records: records.length, maxToolCount, lastToolCount,
    toolNames: [...toolNames].slice(0, 40), additions: [...additions], updateCount,
  }
}

function analyzeRun(events, fixtureState, task) {
  const toolCalls = []
  const toolResults = []
  const perStep = []
  let finalText = ''
  let sessionId = null
  let turnReason = null
  let errorEvent = null
  let expandResult = ''
  for (const e of events || []) {
    if (!e || typeof e !== 'object') continue
    if (e.type === 'session' && e.sessionId) sessionId = e.sessionId
    if (e.type === 'tool_call') toolCalls.push({ tool: e.tool, input: e.input, callId: e.callId })
    if (e.type === 'tool_result') {
      const text = String(e.result || '')
      toolResults.push({ callId: e.callId, status: e.status, result: text })
      if (/已展开分组/.test(text)) expandResult = text
    }
    if (e.type === 'status' && e.phase === 'step_end') {
      perStep.push({
        step: perStep.length + 1,
        turn: e.turn,
        stepNo: e.step,
        usage: e.usage || null,
      })
    }
    if (e.type === 'status' && e.phase === 'turn_end') turnReason = e.reason ?? null
    if (e.type === 'final') finalText = String(e.text || '')
    if (e.type === 'error' && !errorEvent) errorEvent = e
  }
  const usageTotals = {
    inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0,
    totalTokens: 0, reasoningTokens: 0, stepsWithUsage: 0,
  }
  for (const s of perStep) {
    const u = s.usage
    if (!u) continue
    usageTotals.stepsWithUsage++
    for (const k of ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'totalTokens', 'reasoningTokens']) {
      usageTotals[k] += Number(u[k]) || 0
    }
  }
  const promptInput = usageTotals.inputTokens + usageTotals.cacheReadTokens + usageTotals.cacheWriteTokens
  const billable = usageTotals.inputTokens + usageTotals.outputTokens + usageTotals.cacheWriteTokens
  const oracle = {
    ok: task.oracle(fixtureState),
    text: fixtureState?.text ?? null,
    status: fixtureState?.status ?? null,
    submits: fixtureState?.submits ?? null,
    clicks: fixtureState?.clicks ?? null,
    selected: fixtureState?.selected ?? null,
    expectedTarget: task.target,
  }
  const expandCalls = toolCalls.filter((c) => c.tool === 'computer_do' && c.input?.action === 'expand')
  const rawErrorText = JSON.stringify({ errorEvent, toolErrors: toolResults.filter((r) => r.status !== 'completed').map((r) => r.result).slice(0, 2), finalText })
  const envError = !finalText && /QUOTA|402|401|403|MISSING_CREDENTIAL|INVALID_CREDENTIAL|RATE_LIMIT|MODEL_UNSUPPORTED|INVALID_REQUEST|ENOTFOUND|ECONNREFUSED|fetch failed/i.test(rawErrorText)
  return {
    sessionId, steps: perStep.length, toolCalls, toolResults, perStep, usage: usageTotals,
    promptInputTokens: promptInput,
    cacheHitRate: promptInput > 0 ? usageTotals.cacheReadTokens / promptInput : null,
    billableTokens: billable,
    finalText: finalText.slice(0, 200),
    turnReason,
    errorEvent,
    expandCalls: expandCalls.length,
    expandResult: expandResult.slice(0, 300),
    oracle,
    verdict: envError ? 'env' : (oracle.ok ? 'pass' : 'fail'),
  }
}

let cred = null
let credError = ''
try { cred = resolveCredential(ROUTE, PROVIDER_RULE) } catch (err) { credError = redactText(String(err?.message || err)) }

const report = {
  startedAt: new Date().toISOString(),
  version: dshVersion(DSH_BIN),
  provider: ROUTE.provider,
  models: MODELS,
  tasks: TASKS_REQUESTED.map((name) => ({
    id: name, title: TASKS[name].title, target: TASKS[name].target, prompt: TASKS[name].prompt,
  })),
  surfaces: SURFACES,
  rounds: ROUNDS,
  route: {
    provider: ROUTE.provider,
    models: MODELS,
    endpoint: ROUTE.provider === 'deepseek-official'
      ? (CAPTURE_WIRE ? 'local-capture-proxy -> https://api.deepseek.com/anthropic' : 'https://api.deepseek.com/anthropic')
      : (cred?.baseUrl || 'https://opencode.ai/zen/go/v1'),
    rule: cred?.ruleName || PROVIDER_RULE,
  },
  keySource: cred ? (String(cred.ruleName).startsWith('env:') ? 'env:DEEPSEEK_API_KEY' : `zcode/provider_config:${cred.ruleName}`) : null,
  pluginConfigOverrides: PLUGIN_CONFIG_OVERRIDES,
  captureWire: CAPTURE_WIRE,
  runs: [],
  cleanup: { fixtures: [], cleanupFailures: 0, hostCleanup: [] },
  env: null,
}
if (!cred) {
  report.env = { stage: 'credential', reason: credError }
  report.finishedAt = new Date().toISOString()
  writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8')
  console.log(`cache-ab: ENV credential missing (${credError})`)
  console.log(`report: ${REPORT_PATH}`)
  process.exit(2)
}

console.log(`cache-ab: provider=${ROUTE.provider} models=${MODELS.join(',')} tasks=${TASKS_REQUESTED.join(',')} keySource=${report.keySource} node=${process.version} dsh=${report.version || 'unknown'} captureWire=${CAPTURE_WIRE}`)
console.log(`matrix: surfaces=${SURFACES.join(',')} rounds=${ROUNDS} timeoutMin=${TIMEOUT_MIN}`)

let captureProxy = null
const hosts = new Map()
try {
  if (CAPTURE_WIRE && ROUTE.provider === 'deepseek-official') {
    captureProxy = await startMessagesCaptureProxy()
    report.route.captureProxy = '127.0.0.1 (ephemeral port)'
  }
  for (const model of MODELS) {
    for (const surface of SURFACES) {
      const host = createTempHost({
        bundles: ['@deepseek-ai/dsh-headless'],
        mockBaseURL: null,
        pluginConfig: {
          surfaceMode: surface, ttlMs: 60000, maxElements: 300,
          passwordScan: 'off', deliveryMode: 'auto', nativeImage: 'auto',
          ...PLUGIN_CONFIG_OVERRIDES,
        },
        credentials: true,
        proxyPlugin: true,
        extraOverlay: providerOverlay(ROUTE, cred, model, captureProxy?.url || ''),
      })
      const historyPath = join(host.work, 'tool-history.jsonl')
      host.setToolHistoryOut(historyPath)
      hosts.set(`${model}::${surface}`, { host, model, surface, historyPath })
    }
  }

  const planned = []
  for (let r = 1; r <= ROUNDS; r++) {
    for (const model of MODELS) {
      for (const surface of SURFACES) {
        for (const taskName of TASKS_REQUESTED) planned.push({ model, surface, taskName, round: r })
      }
    }
  }

  let order = 0
  for (const item of planned) {
    if (report.env) break
    order++
    const { model, surface, taskName, round } = item
    const task = TASKS[taskName]
    const entry = hosts.get(`${model}::${surface}`)
    const { host, historyPath } = entry
    const runDir = join(host.work, `run-${planned.length}-${order}-${surface}-${taskName}-r${round}`)
    mkdirSync(runDir, { recursive: true })
    const historyBefore = readJsonl(historyPath).length
    const proxyBefore = captureProxy ? captureProxy.records.length : 0
    const started = Date.now()
    let fixture = null
    let compareFx = null
    let fixtureState = null
    let residue = null
    let result = null
    try {
      if (task.fixtureKind === 'compare') {
        compareFx = await startCompareFixture({ kind: 'wpf', title: task.title, workDir: runDir })
        fixtureState = compareFx.readState()
      } else {
        const fx = makeLightFixture(runDir)
        fixture = await startLightFixture(fx, task.title)
      }
      result = await runHeadless({
        dshBin: DSH_BIN,
        host,
        task: task.prompt,
        timeoutMs: TIMEOUT_MIN * 60 * 1000,
        extraEnv: { [ROUTE.keyEnv]: cred.key },
      })
      await delay(300)
      if (compareFx) fixtureState = compareFx.readState()
      else {
        try { fixtureState = JSON.parse(readFileSync(fixture.fx.stateFile, 'utf8')) } catch { fixtureState = null }
      }
    } catch (err) {
      result = { code: 'ERROR', stdout: '', stderr: redactText(String(err?.message || err), [cred.key]), events: [] }
    } finally {
      if (compareFx) {
        residue = { kind: 'compare', title: task.title, ...(await compareFx.close()) }
      } else if (fixture) {
        residue = await closeLightFixture(fixture)
      }
      if (residue) {
        report.cleanup.fixtures.push({ ...residue, model, surface, task: taskName, round })
        if (!residue.closed) report.cleanup.cleanupFailures++
      }
    }
    const wallMs = Date.now() - started
    const analyzed = analyzeRun(result.events || [], fixtureState, task)
    const stderr = redactText(String(result.stderr || ''), [cred.key]).slice(-500)
    const envHit = analyzed.verdict === 'env'
      || /QUOTA|402|401|403|MISSING_CREDENTIAL|INVALID_CREDENTIAL|RATE_LIMIT|MODEL_UNSUPPORTED|INVALID_REQUEST|ECONNREFUSED|ENOTFOUND|fetch failed/i.test(stderr)
    if (envHit) analyzed.verdict = 'env'
    if (analyzed.errorEvent && typeof analyzed.errorEvent === 'object') {
      analyzed.errorEvent = JSON.parse(redactText(JSON.stringify(analyzed.errorEvent), [cred.key]))
    }
    analyzed.finalText = redactText(analyzed.finalText, [cred.key])
    const wire = captureProxy ? captureProxy.records.slice(proxyBefore) : null
    const hostProtocol = summarizeHistoryRecords(readJsonl(historyPath).slice(historyBefore))
    const rec = {
      order, model, surface, task: taskName, round,
      code: result.code,
      wallMs,
      wallS: +(wallMs / 1000).toFixed(2),
      stderr,
      ...analyzed,
      protocolHost: hostProtocol,
      ...(wire ? { protocolWire: wire } : {}),
      cleanup: residue,
      verdict: analyzed.verdict,
      envHit,
    }
    report.runs.push(rec)
    console.log(`${rec.verdict.toUpperCase()} ${model}/${surface}/${taskName} r${round}: code=${rec.code} wall=${rec.wallS}s steps=${rec.steps} calls=${rec.toolCalls.length} expandCalls=${rec.expandCalls} oracle=${rec.oracle.ok} in=${rec.usage.inputTokens} cacheRead=${rec.usage.cacheReadTokens} cacheWrite=${rec.usage.cacheWriteTokens} out=${rec.usage.outputTokens} hit=${rec.cacheHitRate == null ? '-' : (rec.cacheHitRate * 100).toFixed(1) + '%'} cleanup=${residue?.closed ?? '-'}`)
    if (rec.verdict !== 'pass') {
      console.log(`  detail: ${JSON.stringify({ error: rec.errorEvent, oracle: rec.oracle, final: rec.finalText, stderr: rec.stderr.slice(-240), calls: rec.toolCalls.map((c) => c.tool + (c.input?.action ? ':' + c.input.action : '')).slice(0, 12) })}`)
    }
    if (envHit) {
      report.env = {
        stage: 'model', model, surface, task: taskName, round,
        reason: redactText(String(rec.errorEvent?.message || rec.finalText || rec.stderr || 'ENV').slice(0, 300), [cred.key]),
      }
      break
    }
  }
} catch (err) {
  report.env = { stage: 'probe', reason: redactText(String(err?.message || err), [cred.key]).slice(0, 500) }
} finally {
  if (captureProxy) await captureProxy.close().catch(() => undefined)
  for (const entry of hosts.values()) {
    report.cleanup.hostCleanup.push({ model: entry.model, surface: entry.surface, cleaned: entry.host.cleanup() })
  }
}

report.finishedAt = new Date().toISOString()
writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8')

const byCell = {}
for (const r of report.runs) {
  const key = `${r.model}|${r.surface}|${r.task}`
  const cell = byCell[key] || { n: 0, pass: 0, fail: 0, env: 0, steps: [], inputTokens: [], cacheReadTokens: [], outputTokens: [], cacheHitRate: [], wallS: [] }
  cell.n++
  cell[r.verdict] = (cell[r.verdict] || 0) + 1
  cell.steps.push(r.steps)
  cell.inputTokens.push(r.usage.inputTokens)
  cell.cacheReadTokens.push(r.usage.cacheReadTokens)
  cell.outputTokens.push(r.usage.outputTokens)
  cell.cacheHitRate.push(r.cacheHitRate)
  cell.wallS.push(r.wallS)
  byCell[key] = cell
}
function median(nums) {
  const arr = nums.filter((n) => Number.isFinite(n)).sort((a, b) => a - b)
  if (!arr.length) return null
  const mid = Math.floor(arr.length / 2)
  return arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2
}
const summary = {}
for (const [key, cell] of Object.entries(byCell)) {
  summary[key] = {
    n: cell.n, pass: cell.pass || 0, fail: cell.fail || 0, env: cell.env || 0,
    stepsMedian: median(cell.steps),
    inputTokensMedian: median(cell.inputTokens),
    cacheReadTokensMedian: median(cell.cacheReadTokens),
    outputTokensMedian: median(cell.outputTokens),
    cacheHitRateMedian: median(cell.cacheHitRate),
    wallSMedian: median(cell.wallS),
  }
}
console.log(`\nreport: ${REPORT_PATH}`)
console.log(JSON.stringify({ env: report.env, byCell: summary }, null, 2))
const failed = report.runs.filter((r) => r.verdict === 'fail')
const env = report.env || report.runs.find((r) => r.verdict === 'env')
process.exit(failed.length ? 1 : env ? 2 : 0)
