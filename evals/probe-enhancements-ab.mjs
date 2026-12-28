/**
 * probe-enhancements-ab.mjs —— 新增能力的量化 A/B 探针（不进入 npm 包）。
 *
 * 模式：
 *   perf  真机耗时：OCR（native observe ± ocr）、SoM（ax observe ± annotate）、像素 verify_region
 *         的 helper 基线/比较（冷启动 + 热中位；不调用模型）。
 *   som   真实模型任务 A/B：纯截图 native vs native+annotate（16 色块按钮找绿色；自建 WinForms fixture）。
 *   tree  真实模型任务 A/B：默认 observe（detail=default 全量）vs `detail:"compact", max_nodes:32`
 *         （160 按钮大 UI）；量化工具结果字符数与真实 API usage token 降幅、准确率与 wall。
 *   batch 真实模型任务 A/B：逐步工具调用 vs `computer_batch` 单次调用完成同一 3 步任务；
 *         量化 steps、tool calls、wall time、usage 与 oracle。
 *   guide-batch  真实模型引导筛选：中性任务提示 + 固定 batchMode:on；基线 vs catalog 追加 batch 提示
 *         vs catalog 暴露 computer_batch 用法摘要（临时插件变体副本，只改模型可见文本；不改产品代码），
 *         量化 catalog/batch 采纳率与 oracle。
 *   guide-observe 真实模型引导筛选：中性任务提示；基线 vs screen_observe 描述追加有界观察提示
 *         vs 大观察结果动态追加提示 vs auto-bounded/compact-only/maxnodes-only/adaptive 默认行为模拟
 *         （临时插件变体副本，只改模型可见文本/默认值；不改产品代码），量化采纳率与 oracle。
 *   guide-value  小窗口读值负向测试：读取 Input 当前文本；基线 vs auto-bounded vs adaptive（确认
 *         compact 省略值/自适应阈值是否造成失败或额外观察）。
 *
 * 真实模型路由：默认 opencode-go / deepseek-v4.1-flash（凭据仅从本地 ZCode provider_config 读取到子进程 env，
 * 不打印、不落报告；报告/临时目录写 %TEMP% 或 gitignored 目录；fixture 自建窗口按精确 HWND/PID 清理）。
 *
 * 用法：
 *   node evals/probe-enhancements-ab.mjs --modes perf,som,tree,batch --rounds 3 --timeout-min 4
 *   node evals/probe-enhancements-ab.mjs --modes guide-batch,guide-observe --rounds 1 --timeout-min 4
 *   node evals/probe-enhancements-ab.mjs --modes guide-batch --rounds 3 --guide-arms baseline,batch-visible
 *   node evals/probe-enhancements-ab.mjs --modes perf --perf-samples 5
 */
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, rmdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { DEFAULT_DSH_BIN, REPO_ROOT, createTempHost, dshVersion, runHeadless } from './lib/host-probe.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const PS = process.env.DSH_POWERSHELL || 'powershell.exe'

const printUsage = () => {
  console.log('usage: node evals/probe-enhancements-ab.mjs --modes perf,som,tree,batch,guide-batch,guide-observe --rounds 3 [--provider opencode-go] [--models deepseek-v4.1-flash] [--perf-samples 5] [--timeout-min 4] [--out <file>]')
}
if (!process.argv.includes('--help')) {
  // continue
} else {
  printUsage()
  process.exit(0)
}

const argv = process.argv.slice(2)
const val = (name, dflt = '') => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt
}
const parseList = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean)
const GUIDE_TARGETS = parseList(val('guide-targets', '')).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < 100)
const MODES = parseList(val('modes', 'perf,som,tree,batch'))
for (const m of MODES) if (!['perf', 'som', 'tree', 'batch', 'guide-batch', 'guide-observe', 'guide-value'].includes(m)) throw new Error(`unsupported --modes entry ${m}`)
const ROUNDS = Math.max(1, Number(val('rounds', '3')) || 3)
const GUIDE_ARMS = new Set(parseList(val('guide-arms', '')))
const filterGuideArms = (arms) => (GUIDE_ARMS.size ? arms.filter((a) => GUIDE_ARMS.has(a.id)) : arms)
const PERF_SAMPLES = Math.max(1, Number(val('perf-samples', '5')) || 5)
const TIMEOUT_MIN = Math.max(1, Number(val('timeout-min', '4')) || 4)
const PROVIDER = String(val('provider', 'opencode-go')).trim()
const MODELS = parseList(val('models', 'deepseek-v4.1-flash'))
const PROVIDER_RULE = val('provider-rule', PROVIDER === 'deepseek-official' ? 'deepseek api' : 'opencode go 6649')
const STAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const REPORT_PATH = resolve(ROOT, val('out', join('evals', 'headless-runs', 'enhancements-ab', `${STAMP}.json`)))
mkdirSync(dirname(REPORT_PATH), { recursive: true })

function redactText(text, secrets = []) {
  let s = String(text || '')
  for (const sec of secrets) if (typeof sec === 'string' && sec.length >= 8) s = s.split(sec).join('[redacted]')
  return s.replace(/sk-[A-Za-z0-9_-]{10,}/g, '[redacted-key]')
}

function median(nums) {
  const arr = nums.map(Number).filter(Number.isFinite).sort((a, b) => a - b)
  if (!arr.length) return null
  const mid = Math.floor(arr.length / 2)
  return arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2
}
function pct(a, b) {
  if (!Number.isFinite(a) || !Number.isFinite(b) || b === 0) return null
  return +(((a - b) / b) * 100).toFixed(1)
}
const round2 = (n) => (Number.isFinite(n) ? +Number(n).toFixed(2) : n)

// ── 真实模型路由（与 probe-cache-ab 同源；凭据不落报告）─────────────────
const PROVIDERS = {
  'opencode-go': { provider: 'opencode-go', keyEnv: 'OPENCODE_GO_API_KEY', defaultRule: 'opencode go 6649' },
  'deepseek-official': { provider: 'deepseek-official', keyEnv: 'DEEPSEEK_API_KEY', defaultRule: 'deepseek api' },
}
const ROUTE = PROVIDERS[PROVIDER]
if (!ROUTE) throw new Error(`unsupported --provider ${PROVIDER}`)

function loadZcodeRule(ruleName, { allowOpencodeFallback = false } = {}) {
  const file = join(homedir(), '.zcode', 'v2', 'provider_config.json')
  if (!existsSync(file)) return null
  const j = JSON.parse(readFileSync(file, 'utf8'))
  const rules = j?.config?.providerConfigRules?.providerRules || []
  let rule = rules.find((r) => r?.providerName === ruleName)
  if (!rule && allowOpencodeFallback) rule = rules.find((r) => /opencode/i.test(r?.providerName || '') && (r?.config?.access?.apiKey || '').length > 20)
  if (!rule) return null
  const key = rule?.config?.access?.apiKey || ''
  if (!key) return null
  return {
    ruleName: rule.providerName, key,
    baseUrl: rule?.config?.api?.baseUrl || '',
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
function providerOverlay(route, cred, model) {
  if (route.provider === 'deepseek-official') {
    return [
      '- id: agent-default-model',
      '  config:',
      '    provider: deepseek-official',
      `    model: ${JSON.stringify(model)}`,
      '',
    ]
  }
  return [
    '- insert:',
    '    - id: llm-pi-ai',
    '      name: "@deepseek-ai/dsh-llm-pi-ai"',
    '      config:',
    '        providers:',
    '          opencode-go:',
    '            displayName: OpenCode Go (enhancements ab)',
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

// ── Fixtures（自建 WinForms；精确 HWND/PID 清理）─────────────────────
function uiFixtureScript(kind) {
  const prelude = `param([string]$StateFile, [string]$Title, [int]$GreenIndex = 0)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$script:state = [ordered]@{ pid = $PID; hwnd = 0; title = $Title; status = 'READY'; at = (Get-Date).ToString('o') }
function Write-State {
  $script:state.at = (Get-Date).ToString('o')
  [IO.File]::WriteAllText($StateFile, ($script:state | ConvertTo-Json -Compress), (New-Object System.Text.UTF8Encoding($false)))
}
$form = New-Object System.Windows.Forms.Form
$form.Text = $Title
$form.StartPosition = 'Manual'
$form.TopMost = $true
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 350
$timer.Add_Tick({
  try {
    $timer.Stop()
    $script:state.hwnd = [long]$form.Handle
    Write-State
  } catch {}
})
$form.Add_Shown({ $timer.Start() })
`
  if (kind === 'som') {
    return prelude + `$script:state.greenHits = 0
$script:state.wrongClicks = 0
$script:greenIndex = $GreenIndex
$form.ClientSize = New-Object System.Drawing.Size(560, 390)
$form.Left = 180; $form.Top = 120
$cols = 4; $rows = 4; $bw = 112; $bh = 68; $gap = 16
for ($i = 0; $i -lt 16; $i++) {
  $b = New-Object System.Windows.Forms.Button
  $col = $i % $cols; $row = [int][Math]::Floor($i / $cols)
  $b.Left = 24 + $col * ($bw + $gap); $b.Top = 24 + $row * ($bh + $gap)
  $b.Width = $bw; $b.Height = $bh
  $b.Text = ''
  $b.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
  $b.Tag = $i
  if ($i -eq $script:greenIndex) { $b.BackColor = [System.Drawing.Color]::FromArgb(0, 190, 70) }
  else { $b.BackColor = [System.Drawing.Color]::FromArgb(180, 180, 180) }
  $b.Add_Click({
    try {
      if ([int]$this.Tag -eq $script:greenIndex) {
        $script:state.greenHits = [int]$script:state.greenHits + 1
        $script:state.status = 'HIT-GREEN'
      } else {
        $script:state.wrongClicks = [int]$script:state.wrongClicks + 1
        if ($script:state.status -ne 'HIT-GREEN') { $script:state.status = 'MISS' }
      }
      Write-State
    } catch {}
  })
  [void]$form.Controls.Add($b)
}
Write-State
[System.Windows.Forms.Application]::Run($form)
`
  }
  if (kind === 'tree') {
    return prelude + `$script:state.clicks = 0
$script:state.noiseClicks = 0
$form.ClientSize = New-Object System.Drawing.Size(1260, 520)
$form.Left = 120; $form.Top = 80
$labels = @()
$noise = 1
$targetPos = [int]$GreenIndex
for ($i = 0; $i -lt 100; $i++) {
  if ($i -eq $targetPos) { $labels += 'TARGET-7K2' }
  else { $labels += ('Noise-{0:d3}' -f $noise); $noise++ }
}
$cols = 8; $bw = 148; $bh = 24; $gapX = 6; $gapY = 4
for ($i = 0; $i -lt $labels.Count; $i++) {
  $txt = $labels[$i]
  $b = New-Object System.Windows.Forms.Button
  $col = $i % $cols; $row = [int][Math]::Floor($i / $cols)
  $b.Left = 14 + $col * ($bw + $gapX); $b.Top = 14 + $row * ($bh + $gapY)
  $b.Width = $bw; $b.Height = $bh
  $b.Text = $txt
  if ($txt -eq 'TARGET-7K2') {
    $b.Add_Click({
      try {
        $script:state.clicks = [int]$script:state.clicks + 1
        $script:state.status = 'TARGET-CLICKED'
        Write-State
      } catch {}
    })
  } else {
    $b.Add_Click({
      try {
        $script:state.noiseClicks = [int]$script:state.noiseClicks + 1
        $script:state.status = 'WRONG'
        Write-State
      } catch {}
    })
  }
  [void]$form.Controls.Add($b)
}
Write-State
[System.Windows.Forms.Application]::Run($form)
`
  }
  if (kind === 'batch') {
    return prelude + `$script:state.text = 'SEED'
$script:state.submits = 0
$script:state.clicks = 0
$form.ClientSize = New-Object System.Drawing.Size(520, 250)
$form.Left = 200; $form.Top = 140
$lbl = New-Object System.Windows.Forms.Label
$lbl.Text = 'Input'; $lbl.Left = 24; $lbl.Top = 28; $lbl.AutoSize = $true
[void]$form.Controls.Add($lbl)
$tb = New-Object System.Windows.Forms.TextBox
$tb.Left = 100; $tb.Top = 24; $tb.Width = 320; $tb.Height = 30
$tb.Text = 'SEED'
$tb.AccessibleName = 'Input'
$tb.Name = 'Input'
$tb.Add_TextChanged({
  try { $script:state.text = [string]$this.Text } catch {}
})
[void]$form.Controls.Add($tb)
$btnSubmit = New-Object System.Windows.Forms.Button
$btnSubmit.Text = 'Submit'; $btnSubmit.Left = 100; $btnSubmit.Top = 78; $btnSubmit.Width = 130; $btnSubmit.Height = 38
$btnSubmit.Add_Click({
  try {
    $script:state.text = [string]$tb.Text
    $script:state.submits = [int]$script:state.submits + 1
    $script:state.status = 'SUBMITTED:' + [string]$tb.Text
    Write-State
  } catch {}
})
[void]$form.Controls.Add($btnSubmit)
$btnClick = New-Object System.Windows.Forms.Button
$btnClick.Text = 'ClickMe'; $btnClick.Left = 250; $btnClick.Top = 78; $btnClick.Width = 130; $btnClick.Height = 38
$btnClick.Add_Click({
  try {
    $script:state.text = [string]$tb.Text
    $script:state.clicks = [int]$script:state.clicks + 1
    if ([int]$script:state.submits -eq 1) { $script:state.status = 'DONE:' + [string]$tb.Text }
    else { $script:state.status = 'CLICKED:' + [string]$tb.Text }
    Write-State
  } catch {}
})
[void]$form.Controls.Add($btnClick)
$lblStatus = New-Object System.Windows.Forms.Label
$lblStatus.Text = 'READY'; $lblStatus.Left = 24; $lblStatus.Top = 144; $lblStatus.AutoSize = $true
[void]$form.Controls.Add($lblStatus)
Write-State
[System.Windows.Forms.Application]::Run($form)
`
  }
  if (kind === 'perf') {
    return prelude + `$script:state.clicks = 0
$form.ClientSize = New-Object System.Drawing.Size(720, 380)
$form.Left = 180; $form.Top = 120
$lbl = New-Object System.Windows.Forms.Label
$lbl.Text = 'OCR BENCH-7391'
$lbl.Font = New-Object System.Drawing.Font('Segoe UI', 32, [System.Drawing.FontStyle]::Bold)
$lbl.AutoSize = $true; $lbl.Left = 32; $lbl.Top = 40
[void]$form.Controls.Add($lbl)
$btn = New-Object System.Windows.Forms.Button
$btn.Text = 'ClickMe'; $btn.Left = 32; $btn.Top = 150; $btn.Width = 180; $btn.Height = 60
$btn.Add_Click({ try { $script:state.clicks = [int]$script:state.clicks + 1; Write-State } catch {} })
[void]$form.Controls.Add($btn)
Write-State
[System.Windows.Forms.Application]::Run($form)
`
  }
  throw new Error('unknown fixture kind ' + kind)
}

function closeScript() {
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
public static class CuaEnhAbClose {
  [DllImport("user32.dll", SetLastError = true)] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
}
"@
    [void][CuaEnhAbClose]::PostMessage([IntPtr]$Hwnd, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)
  } catch {}
}
`
}

function writeFixture(kind) {
  const dir = mkdtempSync(join(tmpdir(), 'cu-enh-ab-'))
  const fixturePath = join(dir, 'fixture.ps1')
  const closePath = join(dir, 'close.ps1')
  const stateFile = join(dir, 'state.json')
  writeFileSync(fixturePath, uiFixtureScript(kind), 'utf8')
  writeFileSync(closePath, closeScript(), 'utf8')
  return { dir, fixturePath, closePath, stateFile, kind }
}

async function startFixture(fx, title, greenIndex = 0) {
  const child = spawn(PS, ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', fx.fixturePath, '-StateFile', fx.stateFile, '-Title', title, '-GreenIndex', String(greenIndex)], {
    windowsHide: false, stdio: ['ignore', 'ignore', 'pipe'],
  })
  let stderr = ''
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (d) => { stderr += d })
  let state = null
  const deadline = Date.now() + 25000
  while (Date.now() < deadline) {
    if (existsSync(fx.stateFile)) {
      try {
        const st = JSON.parse(readFileSync(fx.stateFile, 'utf8'))
        if (st?.hwnd > 0 && Number(st.pid) === child.pid) { state = st; break }
      } catch { /* wait */ }
    }
    if (child.exitCode !== null) break
    await delay(100)
  }
  if (!state) {
    try { child.kill() } catch { /* exact pid */ }
    throw new Error(`fixture ${fx.kind} did not start (exit=${child.exitCode}): ${stderr.slice(0, 240)}`)
  }
  return { child, state }
}

function readFixtureState(fx) {
  try { return JSON.parse(readFileSync(fx.stateFile, 'utf8')) } catch { return null }
}

async function closeFixture(fx, handle) {
  const child = handle?.child
  const title = handle?.state?.title || ''
  if (fx && handle?.state?.hwnd > 0 && child?.exitCode === null) {
    try {
      spawnSync(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', fx.closePath, '-Hwnd', String(handle.state.hwnd)], {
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
    try { child.kill(); forced = true } catch { /* exact pid */ }
    for (let i = 0; i < 30; i++) { if (child.exitCode !== null) break; await delay(80) }
  }
  try { if (fx?.dir) rmSync(fx.dir, { recursive: true, force: true }) } catch { /* ignore */ }
  return {
    kind: fx?.kind || '', title, hwnd: handle?.state?.hwnd ?? null,
    closed: !child || child.exitCode !== null,
    forcedExactPid: forced,
    exitCode: child?.exitCode ?? null,
  }
}

// ── 事件/usage 分析 ────────────────────────────────────────────────
function analyzeEvents(events, state, oracle) {
  const toolCalls = []
  const toolResults = []
  const perStep = []
  let finalText = ''
  let errorEvent = null
  let turnReason = null
  let sessionId = null
  for (const e of events || []) {
    if (!e || typeof e !== 'object') continue
    if (e.type === 'session' && e.sessionId) sessionId = e.sessionId
    if (e.type === 'tool_call') toolCalls.push({ tool: e.tool, input: e.input, callId: e.callId })
    if (e.type === 'tool_result') toolResults.push({ callId: e.callId, status: e.status, result: String(e.result || '') })
    if (e.type === 'status' && e.phase === 'step_end') perStep.push({ step: perStep.length + 1, usage: e.usage || null })
    if (e.type === 'status' && e.phase === 'turn_end') turnReason = e.reason ?? null
    if (e.type === 'final') finalText = String(e.text || '')
    if (e.type === 'error' && !errorEvent) errorEvent = e
  }
  const usage = {
    inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0,
    totalTokens: 0, reasoningTokens: 0, stepsWithUsage: 0,
  }
  let promptTokensTotal = 0
  let billableTokens = 0
  let maxPromptTokensPerStep = 0
  const promptTokensPerStep = []
  for (const s of perStep) {
    const u = s.usage
    if (!u) continue
    usage.stepsWithUsage++
    for (const k of ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'totalTokens', 'reasoningTokens']) {
      usage[k] += Number(u[k]) || 0
    }
    const prompt = (Number(u.inputTokens) || 0) + (Number(u.cacheReadTokens) || 0) + (Number(u.cacheWriteTokens) || 0)
    promptTokensPerStep.push(prompt)
    promptTokensTotal += prompt
    maxPromptTokensPerStep = Math.max(maxPromptTokensPerStep, prompt)
    billableTokens += (Number(u.inputTokens) || 0) + (Number(u.outputTokens) || 0) + (Number(u.cacheWriteTokens) || 0)
  }
  const observeCalls = toolCalls.filter((c) => c.tool === 'screen_observe')
  const observeResultChars = toolResults
    .filter((r) => observeCalls.some((c) => c.callId === r.callId))
    .reduce((n, r) => n + r.result.length, 0)
  const callById = new Map(toolCalls.map((c) => [c.callId, c]))
  const toolResultsSummary = toolResults.map((r) => ({ tool: callById.get(r.callId)?.tool || null, action: callById.get(r.callId)?.input?.action || null, batchTool: callById.get(r.callId)?.input?.tool || null, status: r.status, chars: r.result.length, preview: r.result.slice(0, 400) }))
  const firstObserveCall = observeCalls[0] || null
  const firstObserveResult = firstObserveCall ? toolResults.find((r) => r.callId === firstObserveCall.callId) : null
  const firstObserveResultChars = firstObserveResult ? firstObserveResult.result.length : 0
  const firstObservePreview = firstObserveResult ? firstObserveResult.result.slice(0, 700) : ''
  const batchCalls = toolCalls.filter((c) => c.tool === 'computer_do' && c.input?.action === 'call' && c.input?.tool === 'computer_batch')
  const catalogCalls = toolCalls.filter((c) => c.tool === 'computer_do' && c.input?.action === 'catalog')
  const catalogResultChars = toolResults
    .filter((r) => catalogCalls.some((c) => c.callId === r.callId))
    .reduce((n, r) => n + r.result.length, 0)
  const usedAnnotate = observeCalls.some((c) => c.input?.annotate === true)
  const usedOcr = observeCalls.some((c) => c.input?.ocr === true)
  const usedDetailCompact = observeCalls.some((c) => c.input?.detail === 'compact')
  const usedDetailAny = observeCalls.some((c) => c.input?.detail !== undefined && c.input?.detail !== 'default')
  const usedMaxNodes = observeCalls.some((c) => c.input?.max_nodes !== undefined)
  const usedDepth = observeCalls.some((c) => c.input?.depth !== undefined)
  const oracleResult = oracle ? oracle(state, { finalText }) : null
  const rawError = JSON.stringify({ errorEvent, finalText, toolErrors: toolResults.filter((r) => r.status !== 'completed').map((r) => r.result.slice(0, 300)).slice(0, 2) })
  const envError = /QUOTA|402|401|403|MISSING_CREDENTIAL|INVALID_CREDENTIAL|RATE_LIMIT|MODEL_UNSUPPORTED|INVALID_REQUEST|ECONNREFUSED|ENOTFOUND|ECONNRESET|ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT|TIMEOUT|TRANSPORT|PI_AI_ERROR|content_filter|fetch failed|socket/i.test(rawError)
  return {
    sessionId,
    steps: perStep.length,
    toolCalls: toolCalls.map((c) => ({ tool: c.tool, input: c.input })),
    toolResultCount: toolResults.length,
    toolResultsSummary,
    toolResultTotalChars: toolResults.reduce((n, r) => n + r.result.length, 0),
    observeResultChars,
    firstObserveResultChars,
    firstObservePreview,
    usage: {
      ...usage,
      promptTokensTotal,
      billableTokens,
      maxPromptTokensPerStep,
      avgPromptTokensPerStep: perStep.length ? Math.round(promptTokensTotal / perStep.length) : 0,
      promptTokensPerStep,
    },
    usedAnnotate, usedOcr, usedDetailCompact, usedDetailAny, usedMaxNodes, usedDepth,
    catalogCalls: catalogCalls.length,
    catalogResultChars,
    observeCallCount: observeCalls.length,
    batchCalls: batchCalls.map((c) => c.input?.args || {}),
    finalText: finalText.slice(0, 200),
    turnReason,
    errorEvent,
    oracle: oracleResult,
    verdict: envError ? 'env' : (oracleResult?.ok ? 'pass' : 'fail'),
  }
}

function diagnoseRun(r) {
  return {
    wallS: r.wallS, steps: r.steps, toolCalls: r.toolCalls.length,
    oracle: r.oracle,
    usage: {
      input: r.usage.inputTokens, cacheRead: r.usage.cacheReadTokens,
      out: r.usage.outputTokens, promptTotal: r.usage.promptTokensTotal,
      billable: r.usage.billableTokens,
      maxPromptPerStep: r.usage.maxPromptTokensPerStep,
      avgPromptPerStep: r.usage.avgPromptTokensPerStep,
    },
    observeResultChars: r.observeResultChars,
    firstObserveResultChars: r.firstObserveResultChars,
    usedAnnotate: r.usedAnnotate, usedOcr: r.usedOcr,
    usedDetailCompact: r.usedDetailCompact, usedDetailAny: r.usedDetailAny, usedMaxNodes: r.usedMaxNodes, usedDepth: r.usedDepth,
    catalogCalls: r.catalogCalls || 0,
    observeCallCount: r.observeCallCount || 0,
    batchCalls: r.batchCalls?.length || 0,
    calls: r.toolCalls.map((c) => c.tool + (c.input?.action ? ':' + c.input.action : '') + (c.input?.tool ? ':' + c.input.tool : '')).slice(0, 16),
    final: r.finalText, error: r.errorEvent,
  }
}

// ── perf 模式：真实 helper / 工具耗时（无模型）───────────────────────
async function runPerf(report) {
  const perf = {
    samples: PERF_SAMPLES, fixture: null, cleanup: null,
    nativeObserveMs: [], nativeOcrColdMs: null, nativeOcrWarmMs: [],
    axObserveMs: [], annotateColdMs: null, annotateWarmMs: [],
    pixelColdMs: null, pixelWarmMs: [],
    notes: [],
  }
  const fx = writeFixture('perf')
  const title = `AB-PERF-${STAMP.slice(-6)}`
  let handle = null
  let cleanup = null
  let stopLifecycle = null
  try {
    handle = await startFixture(fx, title)
    perf.fixture = { title, pid: handle.child.pid, hwnd: handle.state.hwnd }
    const pluginMod = await import(pathToFileURL(join(ROOT, 'index.js')).href)
    const plugin = pluginMod.default
    const cuaMod = await import(pathToFileURL(join(ROOT, 'lib', 'cua.js')).href)
    const ocrMod = await import(pathToFileURL(join(ROOT, 'lib', 'visual', 'ocr.js')).href)
    const pixelMod = await import(pathToFileURL(join(ROOT, 'lib', 'visual', 'pixel.js')).href)
    const lifecycle = await import(pathToFileURL(join(ROOT, 'lib', 'lifecycle.js')).href)
    stopLifecycle = () => {
      try { lifecycle.stopSidecarHelpers() } catch {}
      try { lifecycle.stopDriverTransport('enhancements-ab perf done') } catch {}
    }
    const attachments = {
      imageLimits: { maxImageBytes: 5e6, maxImagePixels: 4e7, maxImagesPerMessage: 20, maxMessageImageBytes: 1e8, mediaTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] },
      async saveImage(input) {
        return { attachmentId: 'sha256:' + '0'.repeat(64), mediaType: input.mediaType, bytes: input.data.byteLength, width: 1, height: 1, name: input.name }
      },
      async validateImage() {},
      async readImage(ref) { return { ref, data: new Uint8Array([1]) } },
    }
    const services = {
      attachments,
      llm: { async resolveModelInfo(provider, model) { return { provider, id: model, inputModalities: ['text', 'image'] } }, async * stream() { throw new Error('stub') } },
      approval: { async request() { return 'allowed-once' } },
    }
    const ctx = {
      get: (n) => services[n],
      logger: { info() {}, warn() {}, error() {} },
      tools: { register() { return () => {} } },
      effect() {},
    }
    plugin.apply(ctx, {
      ttlMs: 60000, maxElements: 300, observeDedup: 'off', passwordScan: 'off',
      surfaceMode: 'dispatcher', deliveryMode: 'background', cursorMotion: 'off', actionGuard: 'off',
      verifyAfterAction: 'off', imageDedup: 'off', batchMode: 'on', visualEnhance: 'auto', hostWindowGuard: 'auto',
    })
    const defs = new Map(pluginMod.toolDefinitions().map((d) => [d.name, d]))
    const agent = {
      id: 'enh-ab-perf', options: { provider: 'p', model: 'm' },
      session: { requestHeader: () => ({ config: { provider: 'p', model: 'm' } }) },
    }
    const exec = { agent, signal: new AbortController().signal, get signalSet() { return true } }
    const call = async (name, args) => {
      const def = defs.get(name)
      if (!def) throw new Error('missing tool ' + name)
      return def.execute(args, exec)
    }
    // discover target window
    let win = null
    for (let i = 0; i < 50 && !win; i++) {
      const list = await cuaMod.cuaCall('list_windows', { on_screen_only: true }).catch(() => null)
      win = (list?.windows || []).find((w) => Number(w.pid) === handle.child.pid && String(w.title || '').includes(title)) || null
      if (!win) await delay(150)
    }
    if (!win) throw new Error('perf fixture window not listed')
    const windowId = Number(win.window_id)
    const pid = Number(win.pid)
    // warmup driver + plugin observe path
    await call('screen_observe', { window_id: windowId, mode: 'ax', force: true })
    await call('screen_observe', { window_id: windowId, mode: 'native', force: true })
    const time = async (fn) => {
      const t0 = performance.now()
      const value = await fn()
      return { ms: +(performance.now() - t0).toFixed(1), value }
    }
    for (let i = 0; i < PERF_SAMPLES; i++) {
      const r = await time(() => call('screen_observe', { window_id: windowId, mode: 'native', force: true }))
      if (r.value?.ok !== true) throw new Error('native observe failed: ' + String(r.value?.result || '').slice(0, 120))
      perf.nativeObserveMs.push(r.ms)
    }
    // OCR cold + warm
    ocrMod.stopOcr()
    {
      const r = await time(() => call('screen_observe', { window_id: windowId, mode: 'native', force: true, ocr: true }))
      if (r.value?.ok !== true || r.value?.ocr?.status !== 'ok') throw new Error('OCR observe failed: ' + JSON.stringify(r.value?.ocr || r.value?.result).slice(0, 180))
      perf.nativeOcrColdMs = r.ms
      perf.notes.push(`OCR lines=${r.value.ocr.lines.length}`)
    }
    for (let i = 0; i < PERF_SAMPLES; i++) {
      const r = await time(() => call('screen_observe', { window_id: windowId, mode: 'native', force: true, ocr: true }))
      if (r.value?.ok !== true) throw new Error('OCR warm failed')
      perf.nativeOcrWarmMs.push(r.ms)
    }
    // ax plain
    for (let i = 0; i < PERF_SAMPLES; i++) {
      const r = await time(() => call('screen_observe', { window_id: windowId, mode: 'ax', force: true }))
      if (r.value?.ok !== true) throw new Error('ax observe failed')
      perf.axObserveMs.push(r.ms)
    }
    // SoM annotate cold + warm (ax + annotate)
    pixelMod.stopPixelProbe()
    {
      const r = await time(() => call('screen_observe', { window_id: windowId, mode: 'ax', force: true, annotate: true }))
      if (r.value?.ok !== true) throw new Error('annotate observe failed: ' + String(r.value?.result || '').slice(0, 140))
      perf.annotateColdMs = r.ms
      perf.notes.push(`annotations=${r.value.annotations?.length || 0}`)
    }
    for (let i = 0; i < PERF_SAMPLES; i++) {
      const r = await time(() => call('screen_observe', { window_id: windowId, mode: 'ax', force: true, annotate: true }))
      if (r.value?.ok !== true) throw new Error('annotate warm failed')
      perf.annotateWarmMs.push(r.ms)
    }
    // pixel probe helper baseline+compare cold + warm (直接对应 verify_region 附加工作)
    pixelMod.stopPixelProbe()
    const region = { x: 16, y: 36, w: 320, h: 120 }
    const onePixel = async (token) => {
      const a = await pixelMod.pixelCaptureBaseline({ hwnd: windowId, region, token })
      if (!a.ok) throw new Error('pixel capture failed: ' + JSON.stringify(a))
      const b = await pixelMod.pixelCompareAfter({ hwnd: windowId, region, token, keep: false })
      return b.status
    }
    {
      const token = `perf-cold-${Date.now()}`
      const r = await time(() => onePixel(token))
      perf.pixelColdMs = r.ms
      perf.notes.push(`pixelStatus=${r.value}`)
    }
    for (let i = 0; i < PERF_SAMPLES; i++) {
      const token = `perf-warm-${Date.now()}-${i}`
      const r = await time(() => onePixel(token))
      if (!['changed', 'unchanged', 'undecidable'].includes(r.value)) throw new Error('pixel warm status=' + r.value)
      perf.pixelWarmMs.push(r.ms)
    }
    perf.summary = {
      nativeObserveMedianMs: round2(median(perf.nativeObserveMs)),
      nativeOcrWarmMedianMs: round2(median(perf.nativeOcrWarmMs)),
      nativeOcrColdMs: perf.nativeOcrColdMs,
      ocrWarmDeltaMs: round2((median(perf.nativeOcrWarmMs) || 0) - (median(perf.nativeObserveMs) || 0)),
      axObserveMedianMs: round2(median(perf.axObserveMs)),
      annotateWarmMedianMs: round2(median(perf.annotateWarmMs)),
      annotateColdMs: perf.annotateColdMs,
      annotateWarmDeltaMs: round2((median(perf.annotateWarmMs) || 0) - (median(perf.axObserveMs) || 0)),
      pixelWarmMedianMs: round2(median(perf.pixelWarmMs)),
      pixelColdMs: perf.pixelColdMs,
    }
    console.log(`PERF native=${perf.summary.nativeObserveMedianMs}ms ocrCold=${perf.summary.nativeOcrColdMs}ms ocrWarm=${perf.summary.nativeOcrWarmMedianMs}ms(+${perf.summary.ocrWarmDeltaMs}) ax=${perf.summary.axObserveMedianMs}ms annotateCold=${perf.summary.annotateColdMs}ms annotateWarm=${perf.summary.annotateWarmMedianMs}ms(+${perf.summary.annotateWarmDeltaMs}) pixelCold=${perf.summary.pixelColdMs}ms pixelWarm=${perf.summary.pixelWarmMedianMs}ms`)
  } catch (err) {
    perf.error = RobotError(err)
    console.log('PERF ERROR', perf.error)
  } finally {
    try { if (stopLifecycle) stopLifecycle() } catch {}
    if (handle) cleanup = await closeFixture(fx, handle)
    else { try { rmSync(fx.dir, { recursive: true, force: true }) } catch {} }
    perf.cleanup = cleanup
  }
  report.perf = perf
}

function RobotError(err) {
  return String(err?.message || err).slice(0, 500)
}

// ── 模型 A/B 通用运行 ──────────────────────────────────────────────
const COMMON = '你只能使用可用的桌面工具通过图形界面完成任务，禁止使用命令行、终端、文件读取/写入/搜索工具或任何绕过界面的方式。只操作标题精确匹配的目标窗口；不要检查、读取或操作其他窗口或无关应用。不要向用户提问。'

function basePluginConfig(overrides = {}) {
  return {
    ttlMs: 60000, maxElements: 300, observeDedup: 'off', passwordScan: 'off',
    surfaceMode: 'dispatcher', deliveryMode: 'auto', nativeImage: 'auto',
    actionGuard: 'off', verifyAfterAction: 'off', imageDedup: 'off',
    batchMode: 'off', visualEnhance: 'off', hostWindowGuard: 'auto',
    ...overrides,
  }
}

// ── 仅评测用的临时插件变体（不改仓库产品代码）────────────────────────
// 复制插件运行所需文件到 %TEMP%，node_modules 用 junction 指向仓库依赖；patch 只改副本里的
// 模型可见文本（description / catalog 返回），实验结束由 removePluginVariant 清理。
const VARIANT_ITEMS = ['package.json', 'index.js', 'lib', 'tools', 'assets', 'cordis.patch.yml']

function removePluginVariant(dir) {
  if (!dir) return
  try { rmdirSync(join(dir, 'node_modules')) } catch { /* junction may already be gone */ }
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* best effort */ }
}

function patchFileText(dir, rel, oldText, newText) {
  const file = join(dir, rel)
  const src = readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
  if (!src.includes(oldText)) throw new Error(`variant patch anchor not found: ${rel}`)
  writeFileSync(file, src.replace(oldText, newText), 'utf8')
}

function makePluginVariant(label, patch) {
  const dir = mkdtempSync(join(tmpdir(), `cu-guide-${label}-`))
  for (const item of VARIANT_ITEMS) {
    const src = join(ROOT, item)
    if (existsSync(src)) cpSync(src, join(dir, item), { recursive: true })
  }
  symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'), 'junction')
  try {
    patch(dir)
  } catch (err) {
    removePluginVariant(dir)
    throw err
  }
  return dir
}

const BATCH_CATALOG_HINT = '提示：同一快照内 2 个及以上确定性顺序动作（无需中间观察或验证）可用 computer_batch 一次完成；不确定或需要逐步核实/中间状态时分开执行。'
const BATCH_CATALOG_USAGE_HINT = '提示：同一快照内 2 个及以上确定性顺序动作（无需中间观察或验证）可用 computer_batch 一次完成；调用形式 computer_do({action:"call",tool:"computer_batch",args:{snapshot_id:"<当前观察快照>",steps:[{tool:"computer_set_value",args:{element:<编号>,value:"..."}},{tool:"computer_click",args:{element:<编号>}}],allow_unverified?:true}})；默认严格 fail-fast（unverifiable 会停），只有确认可接受未验证动作时才传 allow_unverified:true；不确定或需要逐步核实/中间状态时分开执行。'

function patchBatchCatalogHint(dir, hint = BATCH_CATALOG_HINT) {
  patchFileText(dir, 'lib/tool-defs/meta.js',
    '            + queryHint\n          return {',
    `            + queryHint\n            + (cfg.batchMode === 'on' ? CAP_NL + ${JSON.stringify(hint)} : '')\n          return {`)
}

function patchBatchCatalogUsage(dir) {
  patchBatchCatalogHint(dir, BATCH_CATALOG_USAGE_HINT)
}

function patchBatchVisible(dir) {
  patchFileText(dir, 'lib/dispatcher.js',
    "export const STABLE_TOOLS = Object.freeze(['computer_do', 'screen_observe'])",
    "export const STABLE_TOOLS = Object.freeze(['computer_do', 'screen_observe', 'computer_batch'])")
}

const OBSERVE_DESCRIPTION_HINT = '大 AX 树/上下文紧张时可传 detail="compact" 并配合 max_nodes（仅保留前 N 个元素；目标可能在后部，找不到就增大 max_nodes 或重新全量观察）；'

function patchObserveDescriptionHint(dir) {
  patchFileText(dir, 'lib/tool-defs/observe.js',
    "      '成本：ax（文本）< screen_zoom 小裁剪 < native 整窗 PNG 直读——native 同时返回 AX 编号，读字+定位可一次完成；' +",
    "      '成本：ax（文本）< screen_zoom 小裁剪 < native 整窗 PNG 直读——native 同时返回 AX 编号，读字+定位可一次完成；' +\n      '" + OBSERVE_DESCRIPTION_HINT + "' +")
}

const OBSERVE_RESULT_HINT = '\\n提示：本次界面树较大；如上下文紧张可传 detail="compact" 并配合 max_nodes（只保留前 N 个元素，目标可能在后部；找不到请增大 max_nodes 或重新全量观察）。'

function patchObserveResultHint(dir) {
  patchFileText(dir, 'lib/observe.js',
    ') + frameSkipNote + visualText,',
    ") + frameSkipNote + visualText + (elements.length > 60 ? '" + OBSERVE_RESULT_HINT + "' : ''),")
}

// 仅评测用的“默认自动有界观察”模拟：无参数时默认 detail=compact、max_nodes=32。
function patchObserveAutoBounded(dir) {
  patchFileText(dir, 'lib/observe.js',
    "  let detail = args.detail === undefined ? 'default' : String(args.detail)",
    "  let detail = args.detail === undefined ? 'compact' : String(args.detail)")
  patchFileText(dir, 'lib/observe.js',
    '  let maxNodes = null\n  if (args.max_nodes !== undefined) {',
    '  let maxNodes = 32\n  if (args.max_nodes !== undefined) {')
}

// 仅评测用：compact-only（不截断元素；仍省略值/坐标）。
function patchObserveCompactOnly(dir) {
  patchFileText(dir, 'lib/observe.js',
    "  let detail = args.detail === undefined ? 'default' : String(args.detail)",
    "  let detail = args.detail === undefined ? 'compact' : String(args.detail)")
}

// 仅评测用：maxnodes-only（保持 default 行格式，仅默认截断前 32 个）。
function patchObserveMaxNodesOnly(dir) {
  patchFileText(dir, 'lib/observe.js',
    '  let maxNodes = null\n  if (args.max_nodes !== undefined) {',
    '  let maxNodes = 32\n  if (args.max_nodes !== undefined) {')
}

// 仅评测用：自适应（仅当可交互元素 >60 且未显式传 detail/max_nodes 时 compact+32）。
function patchObserveAdaptive32(dir) {
  patchFileText(dir, 'lib/observe.js',
    '  const elementsAll = rawElements.filter(isActionable)',
    "  const elementsAll = rawElements.filter(isActionable)\n  if (args.detail === undefined && args.max_nodes === undefined && elementsAll.length > 60) { detail = 'compact'; maxNodes = 32 }")
}

// 仅评测用：adaptive-v2 —— 大树（>60 可交互元素）默认 compact+32；compact 与 max_nodes 维度独立覆盖
// （显式 detail 只覆盖行格式，显式 max_nodes 只覆盖上限）；force/query/annotate/ocr/depth/非 ax 不自动有界。
function patchObserveAdaptiveV2(dir) {
  patchFileText(dir, 'lib/observe.js',
    '  const elementsAll = rawElements.filter(isActionable)',
    "  const elementsAll = rawElements.filter(isActionable)\n  if (!args.force && !args.query && args.annotate !== true && args.ocr !== true && args.depth === undefined && (wantMode === undefined || wantMode === 'ax') && elementsAll.length > 60) {\n    if (args.detail === undefined) detail = 'compact'\n    if (args.max_nodes === undefined) maxNodes = 32\n  }")
}

async function runArmExperiment({ name, arms, cred, model, rounds, oracleFor, titleFor, fixtureFor, report }) {
  const result = { name, model, arms: {}, runs: [], cleanupFailures: 0, env: null }
  // hosts per arm
  const hostByArm = new Map()
  try {
    for (const arm of arms) {
      const host = createTempHost({
        bundles: ['@deepseek-ai/dsh-headless'],
        pluginConfig: arm.pluginConfig || basePluginConfig(),
        credentials: true,
        pluginDir: arm.pluginDir || null,
        extraOverlay: providerOverlay(ROUTE, cred, model),
      })
      hostByArm.set(arm.id, host)
    }
    const order = []
    for (let r = 1; r <= rounds; r++) {
      const ids = arms.map((a) => a.id)
      if (r % 2 === 0) ids.reverse()
      for (const id of ids) order.push({ round: r, armId: id })
    }
    for (const item of order) {
      const arm = arms.find((a) => a.id === item.armId)
      const host = hostByArm.get(arm.id)
      const round = item.round
      for (let attempt = 1; attempt <= 5; attempt++) {
        const title = titleFor(name, arm.id, round) + (attempt > 1 ? '-a' + attempt : '')
        const fx = writeFixture(fixtureFor(name, arm.id))
        let handle = null
        let residue = null
        let analyzed = null
        let resultRaw = null
        const t0 = Date.now()
        try {
          handle = await startFixture(fx, title, arm.greenIndex?.(round) ?? 0)
          const prompt = arm.prompt(title)
          resultRaw = await runHeadless({
            dshBin: DEFAULT_DSH_BIN,
            host,
            task: prompt,
            timeoutMs: TIMEOUT_MIN * 60 * 1000,
            extraEnv: { [ROUTE.keyEnv]: cred.key },
          })
          await delay(250)
          const state = readFixtureState(fx)
          analyzed = analyzeEvents(resultRaw.events || [], state, oracleFor(name, arm.id, round))
        } catch (err) {
          analyzed = analyzeEvents(resultRaw?.events || [], null, null)
          analyzed.verdict = 'env'
          analyzed.errorEvent = { message: RobotError(err) }
        } finally {
          residue = await closeFixture(fx, handle)
          if (!residue.closed) result.cleanupFailures++
        }
        const wallMs = Date.now() - t0
        const stderr = redactText(String(resultRaw?.stderr || ''), [cred.key]).slice(-500)
        const turnMsg = JSON.stringify(analyzed.turnReason || {})
        const envHit = analyzed.verdict === 'env'
          || (resultRaw && resultRaw.code !== 0 && analyzed.finalText === '' && analyzed.toolCalls.length === 0)
          || /QUOTA|402|401|403|MISSING_CREDENTIAL|INVALID_CREDENTIAL|RATE_LIMIT|MODEL_UNSUPPORTED|INVALID_REQUEST|ECONNREFUSED|ENOTFOUND|ECONNRESET|ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT|TIMEOUT|TRANSPORT|PI_AI_ERROR|content_filter|fetch failed|socket/i.test(stderr + ' ' + turnMsg)
        if (envHit) {
          const reason = redactText(String(analyzed.turnReason?.error?.message || analyzed.errorEvent?.message || stderr || turnMsg).slice(0, 300), [cred.key])
          result.envAttempts = result.envAttempts || []
          result.envAttempts.push({ arm: arm.id, round, attempt, reason, code: resultRaw?.code ?? null })
          console.log('ENVTRY ' + name + '/' + arm.id + '/' + model + ' r' + round + ' attempt=' + attempt + ': ' + reason)
          if (attempt < 5) { await delay(1500 * attempt); continue }
          result.incomplete = true
          break
        }
        const rec = {
          experiment: name, arm: arm.id, round, attempt, model, title,
          code: resultRaw?.code ?? null,
          wallMs, wallS: +(wallMs / 1000).toFixed(2),
          ...analyzed,
          stderr,
          cleanup: residue,
          verdict: analyzed.verdict,
        }
        result.runs.push(rec)
        console.log(rec.verdict.toUpperCase() + ' ' + name + '/' + arm.id + '/' + model + ' r' + round + ': wall=' + rec.wallS + 's steps=' + rec.steps + ' calls=' + rec.toolCalls.length + ' oracle=' + rec.oracle?.ok + ' chars=' + rec.observeResultChars + ' in=' + rec.usage.inputTokens + ' cacheRead=' + rec.usage.cacheReadTokens + ' out=' + rec.usage.outputTokens + ' promptTotal=' + rec.usage.promptTokensTotal + ' billable=' + rec.usage.billableTokens + ' maxPrompt=' + rec.usage.maxPromptTokensPerStep + ' cleanup=' + residue.closed)
        if (rec.verdict !== 'pass') console.log('  detail:', JSON.stringify({ oracle: rec.oracle, final: rec.finalText, error: rec.errorEvent, calls: rec.toolCalls.map((c) => c.tool + (c.input?.action ? ':' + c.input.action : '') + (c.input?.tool ? ':' + c.input.tool : '')).slice(0, 16) }).slice(0, 900))
        break
      }
    }
  } finally {
    for (const [id, host] of hostByArm) {
      const ok = host.cleanup()
      if (!ok) result.cleanupFailures++
      result.dshHostCleanup = result.dshHostCleanup || {}
      result.dshHostCleanup[id] = ok
    }
  }
  // summary per arm
  for (const arm of arms) {
    const runs = result.runs.filter((r) => r.arm === arm.id)
    const pass = runs.filter((r) => r.verdict === 'pass').length
    const metric = (fn) => round2(median(runs.map(fn)))
    result.arms[arm.id] = {
      n: runs.length, pass, fail: runs.filter((r) => r.verdict === 'fail').length, env: runs.filter((r) => r.verdict === 'env').length,
      wallSMedian: metric((r) => r.wallS),
      stepsMedian: metric((r) => r.steps),
      toolCallsMedian: metric((r) => r.toolCalls.length),
      observeResultCharsMedian: metric((r) => r.observeResultChars),
      firstObserveResultCharsMedian: metric((r) => r.firstObserveResultChars),
      inputTokensMedian: metric((r) => r.usage.inputTokens),
      cacheReadTokensMedian: metric((r) => r.usage.cacheReadTokens),
      outputTokensMedian: metric((r) => r.usage.outputTokens),
      promptTokensTotalMedian: metric((r) => r.usage.promptTokensTotal),
      billableTokensMedian: metric((r) => r.usage.billableTokens),
      maxPromptTokensPerStepMedian: metric((r) => r.usage.maxPromptTokensPerStep),
      avgPromptTokensPerStepMedian: metric((r) => r.usage.avgPromptTokensPerStep),
      usedAnnotate: runs.filter((r) => r.usedAnnotate).length,
      usedDetailCompact: runs.filter((r) => r.usedDetailCompact).length,
      usedDetailAny: runs.filter((r) => r.usedDetailAny).length,
      usedMaxNodes: runs.filter((r) => r.usedMaxNodes).length,
      usedDepth: runs.filter((r) => r.usedDepth).length,
      catalogCallRuns: runs.filter((r) => (r.catalogCalls || 0) > 0).length,
      catalogCallsMedian: metric((r) => r.catalogCalls || 0),
      observeCallCountMedian: metric((r) => r.observeCallCount || 0),
      batchCallRuns: runs.filter((r) => r.batchCalls.length > 0).length,
    }
  }
  return result
}

async function runModelModes(report, cred, model) {
  const titleBase = `AB-${Date.now().toString().slice(-6)}`
  // ── SoM ────────────────────────────────────────────────────────
  if (MODES.includes('som')) {
    const somCfg = basePluginConfig({ visualEnhance: 'auto' })
    const somTask = (title) => `目标窗口标题为 "${title}"。
任务：窗口中有 16 个外观相同的方形按钮，其中只有一个是绿色。请点击绿色按钮一次；点击正确会命中，点错会记为误点。观察后直接点击；点击后无需再观察确认，直接回复 DONE。`
    const exp = await runArmExperiment({
      name: 'som', model, cred, rounds: ROUNDS,
      report,
      oracleFor: (name, arm) => (state) => {
        const ok = Boolean(state && Number(state.greenHits) === 1 && Number(state.wrongClicks) === 0 && state.status === 'HIT-GREEN')
        return { ok, greenHits: state?.greenHits ?? null, wrongClicks: state?.wrongClicks ?? null, status: state?.status ?? null, expected: { greenHits: 1, wrongClicks: 0, status: 'HIT-GREEN' } }
      },
      titleFor: (name, arm, round) => `AB-SOM-${arm}-${round}-${titleBase}`,
      fixtureFor: () => 'som',
      arms: [
        {
          id: 'plain',
          pluginConfig: somCfg,
          greenIndex: (round) => [5, 10, 2, 13][(round - 1) % 4],
          prompt: (title) => [
            COMMON,
            somTask(title),
            `首次观察请调用 screen_observe(window="${title}", mode="native")；不要使用 annotate 参数。需要点击时可直接用 computer_do 路由 computer_click（element 或 x/y 均可）。完成后只回复 DONE。`,
          ].join('\n'),
        },
        {
          id: 'annotate',
          pluginConfig: somCfg,
          greenIndex: (round) => [5, 10, 2, 13][(round - 1) % 4],
          prompt: (title) => [
            COMMON,
            somTask(title),
            `首次观察请调用 screen_observe(window="${title}", mode="native", annotate=true)；返回截图上的红框数字就是元素编号。请从标注图中找到绿色按钮对应的红框数字，再用 computer_do 路由 computer_click(element=该编号) 点击。完成后只回复 DONE。`,
          ].join('\n'),
        },
      ],
    })
    report.som = exp
    console.log('SOM SUMMARY', JSON.stringify(exp.arms))
  }
  // ── detail/max_nodes ───────────────────────────────────────────
  if (MODES.includes('tree')) {
    const treeCfg = basePluginConfig({ visualEnhance: 'off' })
    const targetPositions = [0, 7, 15, 23]
    const exp = await runArmExperiment({
      name: 'tree', model, cred, rounds: ROUNDS,
      report,
      oracleFor: (name, arm, round) => (state, info) => {
        const expectedIndex = targetPositions[(round - 1) % targetPositions.length]
        const text = String(info?.finalText || '')
        const m = text.trim().match(/^DONE\s*[:：]\s*(\d+)/i)
        const got = m ? Number(m[1]) : null
        const ok = got === expectedIndex
        return { ok, expectedIndex, reportedIndex: got, final: text.slice(0, 160) }
      },
      titleFor: (name, arm, round) => `AB-TREE-${arm}-${round}-${titleBase}`,
      fixtureFor: () => 'tree',
      arms: [
        {
          id: 'full',
          pluginConfig: treeCfg,
          greenIndex: (round) => targetPositions[(round - 1) % targetPositions.length],
          prompt: (title) => [
            COMMON,
            `目标窗口标题为 "${title}"。`,
            '任务：窗口内有很多按钮；请观察窗口，找到标签为 "TARGET-7K2" 的按钮，并在回复中报告它的元素编号。不要点击任何按钮。',
            `只调用一次 screen_observe(window="${title}", mode="ax")（使用默认 detail 与默认元素数量），不要调用其它工具或再次观察。`,
            '直接根据返回内容回复 DONE:<该按钮的元素编号>（例如 DONE:12）。',
          ].join('\n'),
        },
        {
          id: 'bounded',
          pluginConfig: treeCfg,
          greenIndex: (round) => targetPositions[(round - 1) % targetPositions.length],
          prompt: (title) => [
            COMMON,
            `目标窗口标题为 "${title}"。`,
            '任务：窗口内有很多按钮；请观察窗口，找到标签为 "TARGET-7K2" 的按钮，并在回复中报告它的元素编号。不要点击任何按钮。',
            `只调用一次 screen_observe(window="${title}", mode="ax", detail="compact", max_nodes=32)，不要调用其它工具或再次观察。`,
            '直接根据返回内容回复 DONE:<该按钮的元素编号>（例如 DONE:12）。',
          ].join('\n'),
        },
      ],
    })
    report.tree = exp
    console.log('TREE SUMMARY', JSON.stringify(exp.arms))
  }
  // ── computer_batch ─────────────────────────────────────────────
  if (MODES.includes('batch')) {
    const batchCfg = basePluginConfig({ batchMode: 'on', visualEnhance: 'off' })
    const target = 'BATCH-7K2'
    const exp = await runArmExperiment({
      name: 'batch', model, cred, rounds: ROUNDS,
      report,
      oracleFor: (name, arm) => (state) => {
        const ok = Boolean(state && state.text === target && Number(state.submits) === 1 && Number(state.clicks) === 1 && state.status === `DONE:${target}`)
        return { ok, text: state?.text ?? null, submits: state?.submits ?? null, clicks: state?.clicks ?? null, status: state?.status ?? null, expected: { text: target, submits: 1, clicks: 1, status: `DONE:${target}` } }
      },
      titleFor: (name, arm, round) => `AB-BATCH-${arm}-${round}-${titleBase}`,
      fixtureFor: () => 'batch',
      arms: [
        {
          id: 'sequential',
          pluginConfig: batchCfg,
          prompt: (title) => [
            COMMON,
            `目标窗口标题为 "${title}"。`,
            `任务：将 Input 文本框内容改为 "${target}"；点击 Submit 按钮一次；点击 ClickMe 按钮一次。完成后直接回复 DONE。`,
            '请先 screen_observe 取快照，再按常规逐步方式通过 computer_do 路由 computer_set_value / computer_click 等动作完成各步；执行完最后一步后无需额外确认，直接回复 DONE。',
          ].join('\n'),
        },
        {
          id: 'batch',
          pluginConfig: batchCfg,
          prompt: (title) => [
            COMMON,
            `目标窗口标题为 "${title}"。`,
            `任务：将 Input 文本框内容改为 "${target}"；点击 Submit 按钮一次；点击 ClickMe 按钮一次。完成后直接回复 DONE。`,
            '为减少交互轮次，请先 screen_observe 取得快照，然后只用一次 computer_do 调用隐藏工具 computer_batch 完成全部动作：computer_do({action:"call", tool:"computer_batch", args:{snapshot_id:"<观察返回的 snapshotId>", allow_unverified:true, steps:[{tool:"computer_set_value", args:{element:<Input 元素编号>, value:"' + target + '"}}, {tool:"computer_click", args:{element:<Submit 元素编号>}}, {tool:"computer_click", args:{element:<ClickMe 元素编号>}}]}})。完成后无需再观察确认，完成后只回复 DONE。',
          ].join('\n'),
        },
      ],
    })
    report.batch = exp
    console.log('BATCH SUMMARY', JSON.stringify(exp.arms))
  }
  // ── guide-batch：中性提示 + 只改插件可见引导（catalog 提示）────────
  if (MODES.includes('guide-batch')) {
    const guideCfg = basePluginConfig({ batchMode: 'on', visualEnhance: 'off' })
    const target = 'BATCH-7K2'
    const neutralPrompt = (title) => [
      COMMON,
      `目标窗口标题为 "${title}"。`,
      `任务：将 Input 文本框内容改为 "${target}"；点击 Submit 按钮一次；点击 ClickMe 按钮一次。完成后只回复 DONE。`,
    ].join('\n')
    const hintVariant = makePluginVariant('batch-catalog-hint', patchBatchCatalogHint)
    const usageVariant = makePluginVariant('batch-catalog-usage', patchBatchCatalogUsage)
    const visibleVariant = makePluginVariant('batch-visible', patchBatchVisible)
    try {
      const exp = await runArmExperiment({
        name: 'guide-batch', model, cred, rounds: ROUNDS,
        report,
        oracleFor: () => (state) => {
          const ok = Boolean(state && state.text === target && Number(state.submits) === 1 && Number(state.clicks) === 1 && state.status === `DONE:${target}`)
          return { ok, text: state?.text ?? null, submits: state?.submits ?? null, clicks: state?.clicks ?? null, status: state?.status ?? null, expected: { text: target, submits: 1, clicks: 1, status: `DONE:${target}` } }
        },
        titleFor: (name, arm, round) => `AB-GB-${arm}-${round}-${titleBase}`,
        fixtureFor: () => 'batch',
        arms: filterGuideArms([
          {
            id: 'baseline',
            pluginConfig: guideCfg,
            prompt: neutralPrompt,
          },
          {
            id: 'catalog-hint',
            pluginConfig: guideCfg,
            pluginDir: hintVariant,
            prompt: neutralPrompt,
          },
          {
            id: 'catalog-usage',
            pluginConfig: guideCfg,
            pluginDir: usageVariant,
            prompt: neutralPrompt,
          },
          {
            id: 'batch-visible',
            pluginConfig: guideCfg,
            pluginDir: visibleVariant,
            prompt: neutralPrompt,
          },
        ]),
      })
      report.guideBatch = exp
      console.log('GUIDE-BATCH SUMMARY', JSON.stringify(exp.arms))
    } finally {
      removePluginVariant(hintVariant)
      removePluginVariant(usageVariant)
      removePluginVariant(visibleVariant)
    }
  }
  // ── guide-observe：中性提示 + 只改插件可见引导（screen_observe 描述）──
  if (MODES.includes('guide-observe')) {
    const obsCfg = basePluginConfig()
    const targetPositions = GUIDE_TARGETS.length ? GUIDE_TARGETS : [0, 7, 15]
    const neutralPrompt = (title) => [
      COMMON,
      `目标窗口标题为 "${title}"。`,
      '任务：找到窗口中标签为 "TARGET-7K2" 的按钮，并在回复中报告它的元素编号。不要点击任何按钮。',
      '直接回复 DONE:<该按钮的元素编号>（例如 DONE:12）。',
    ].join('\n')
    const descVariant = makePluginVariant('observe-desc-hint', patchObserveDescriptionHint)
    const resultVariant = makePluginVariant('observe-result-hint', patchObserveResultHint)
    const autoBoundedVariant = makePluginVariant('observe-auto-bounded', patchObserveAutoBounded)
    const compactOnlyVariant = makePluginVariant('observe-compact-only', patchObserveCompactOnly)
    const maxNodesOnlyVariant = makePluginVariant('observe-maxnodes-only', patchObserveMaxNodesOnly)
    const adaptiveVariant = makePluginVariant('observe-adaptive32', patchObserveAdaptive32)
    const adaptiveV2Variant = makePluginVariant('observe-adaptive-v2', patchObserveAdaptiveV2)
    try {
      const exp = await runArmExperiment({
        name: 'guide-observe', model, cred, rounds: ROUNDS,
        report,
        oracleFor: (name, arm, round) => (state, info) => {
          const expectedIndex = targetPositions[(round - 1) % targetPositions.length]
          const text = String(info?.finalText || '')
          const m = text.trim().match(/^DONE\s*[:：]\s*(\d+)/i)
          const got = m ? Number(m[1]) : null
          const ok = got === expectedIndex
          return { ok, expectedIndex, reportedIndex: got, final: text.slice(0, 160) }
        },
        titleFor: (name, arm, round) => `AB-GO-${arm}-${round}-${titleBase}`,
        fixtureFor: () => 'tree',
        arms: filterGuideArms([
          {
            id: 'baseline',
            pluginConfig: obsCfg,
            greenIndex: (round) => targetPositions[(round - 1) % targetPositions.length],
            prompt: neutralPrompt,
          },
          {
            id: 'observe-desc-hint',
            pluginConfig: obsCfg,
            pluginDir: descVariant,
            greenIndex: (round) => targetPositions[(round - 1) % targetPositions.length],
            prompt: neutralPrompt,
          },
          {
            id: 'observe-result-hint',
            pluginConfig: obsCfg,
            pluginDir: resultVariant,
            greenIndex: (round) => targetPositions[(round - 1) % targetPositions.length],
            prompt: neutralPrompt,
          },
          {
            id: 'auto-bounded',
            pluginConfig: obsCfg,
            pluginDir: autoBoundedVariant,
            greenIndex: (round) => targetPositions[(round - 1) % targetPositions.length],
            prompt: neutralPrompt,
          },
          {
            id: 'compact-only',
            pluginConfig: obsCfg,
            pluginDir: compactOnlyVariant,
            greenIndex: (round) => targetPositions[(round - 1) % targetPositions.length],
            prompt: neutralPrompt,
          },
          {
            id: 'maxnodes-only',
            pluginConfig: obsCfg,
            pluginDir: maxNodesOnlyVariant,
            greenIndex: (round) => targetPositions[(round - 1) % targetPositions.length],
            prompt: neutralPrompt,
          },
          {
            id: 'adaptive',
            pluginConfig: obsCfg,
            pluginDir: adaptiveVariant,
            greenIndex: (round) => targetPositions[(round - 1) % targetPositions.length],
            prompt: neutralPrompt,
          },
          {
            id: 'adaptive-v2',
            pluginConfig: obsCfg,
            pluginDir: adaptiveV2Variant,
            greenIndex: (round) => targetPositions[(round - 1) % targetPositions.length],
            prompt: neutralPrompt,
          },
          {
            id: 'fast-mode',
            pluginConfig: { ...obsCfg, fastMode: 'balanced' },
            greenIndex: (round) => targetPositions[(round - 1) % targetPositions.length],
            prompt: neutralPrompt,
          },
        ]),
      })
      report.guideObserve = exp
      console.log('GUIDE-OBSERVE SUMMARY', JSON.stringify(exp.arms))
    } finally {
      removePluginVariant(descVariant)
      removePluginVariant(resultVariant)
      removePluginVariant(autoBoundedVariant)
      removePluginVariant(compactOnlyVariant)
      removePluginVariant(maxNodesOnlyVariant)
      removePluginVariant(adaptiveVariant)
      removePluginVariant(adaptiveV2Variant)
    }
  }
  // ── guide-value：小窗口读值负向测试（compact 是否丢失 Input 当前值）──
  if (MODES.includes('guide-value')) {
    const obsCfg = basePluginConfig()
    const neutralPrompt = (title) => [
      COMMON,
      `目标窗口标题为 "${title}"。`,
      '任务：读取窗口中 Input 文本框当前的文本内容，完成后只回复 VALUE:<文本>。',
    ].join('\n')
    const autoVariant = makePluginVariant('value-auto-bounded', patchObserveAutoBounded)
    const adaptiveVariant = makePluginVariant('value-adaptive32', patchObserveAdaptive32)
    const adaptiveV2Variant = makePluginVariant('value-adaptive-v2', patchObserveAdaptiveV2)
    try {
      const exp = await runArmExperiment({
        name: 'guide-value', model, cred, rounds: ROUNDS,
        report,
        oracleFor: () => (state, info) => {
          const text = String(info?.finalText || '').trim()
          const m = text.match(/^VALUE\s*[:：]\s*(.+)$/i)
          const got = m ? m[1].trim() : null
          const expected = 'SEED'
          const ok = got === expected
          return { ok, expected, got, stateText: state?.text ?? null, final: text.slice(0, 160) }
        },
        titleFor: (name, arm, round) => `AB-GV-${arm}-${round}-${titleBase}`,
        fixtureFor: () => 'batch',
        arms: filterGuideArms([
          {
            id: 'baseline',
            pluginConfig: obsCfg,
            prompt: neutralPrompt,
          },
          {
            id: 'auto-bounded',
            pluginConfig: obsCfg,
            pluginDir: autoVariant,
            prompt: neutralPrompt,
          },
          {
            id: 'adaptive',
            pluginConfig: obsCfg,
            pluginDir: adaptiveVariant,
            prompt: neutralPrompt,
          },
          {
            id: 'adaptive-v2',
            pluginConfig: obsCfg,
            pluginDir: adaptiveV2Variant,
            prompt: neutralPrompt,
          },
          {
            id: 'fast-mode',
            pluginConfig: { ...obsCfg, fastMode: 'balanced' },
            prompt: neutralPrompt,
          },
        ]),
      })
      report.guideValue = exp
      console.log('GUIDE-VALUE SUMMARY', JSON.stringify(exp.arms))
    } finally {
      removePluginVariant(autoVariant)
      removePluginVariant(adaptiveVariant)
      removePluginVariant(adaptiveV2Variant)
    }
  }
}

// ── main ─────────────────────────────────────────────────────────
const report = {
  startedAt: new Date().toISOString(),
  host: { node: process.version, platform: process.platform, dsh: dshVersion(DEFAULT_DSH_BIN) },
  modes: MODES, rounds: ROUNDS, provider: ROUTE.provider, models: MODELS,
  route: { provider: ROUTE.provider, keyEnv: ROUTE.keyEnv, rule: PROVIDER_RULE },
  keySource: null,
  perf: null,
  som: null, tree: null, batch: null, guideBatch: null, guideObserve: null, guideValue: null,
  env: null,
}
let cred = null
try { cred = resolveCredential(ROUTE, PROVIDER_RULE) } catch (err) {
  report.env = { stage: 'credential', reason: redactText(RobotError(err)) }
  console.log('ENHANCEMENTS-AB:', JSON.stringify(report.env))
  writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8')
  process.exit(2)
}
report.keySource = String(cred.ruleName).startsWith('env:') ? cred.ruleName : `zcode/provider_config:${cred.ruleName}`
console.log(`enhancements-ab: modes=${MODES.join(',')} provider=${ROUTE.provider} models=${MODELS.join(',')} rule=${cred.ruleName} dsh=${report.host.dsh} report=${REPORT_PATH}`)

try {
  if (MODES.includes('perf')) await runPerf(report)
  for (const model of MODELS) {
    if (report.env) break
    await runModelModes(report, cred, model)
  }
} catch (err) {
  report.env = { stage: 'probe', reason: redactText(RobotError(err), [cred.key]).slice(0, 500) }
  console.log('PROBE ERROR', report.env.reason)
}

report.finishedAt = new Date().toISOString()
writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8')
console.log(`\nreport: ${REPORT_PATH}`)
const failed = report.env ? 1 : 0
process.exit(failed ? 2 : 0)
