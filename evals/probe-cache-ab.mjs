/**
 * probe-cache-ab.mjs —— 真实模型缓存/成本对比探针（不进入 npm 包）。
 *
 * 按 docs/DYNAMIC-SURFACE.md §5.3 的固定矩阵，用真实 opencode-go/deepseek-v4.1-flash
 * 路由对比 dispatcher / hybrid / expand：
 *  - 临时隔离 DSH_HOME + profile（当前工作树 junction）；
 *  - 每轮新建自建 WPF fixture（固定标题 CUA-CACHE-AB-FIXTURE），固定提示词与任务；
 *  - 记录每步 usage（inputTokens 非缓存 / cacheRead / cacheWrite / output / total）、
 *    步数、工具调用、耗时、最终答案与 fixture oracle 成败；
 *  - API key 运行时从 ~/.zcode/v2/provider_config.json 的 opencode 规则读取，只传子进程
 *    env，不打印、不落盘、不入库。
 *
 * 用法：
 *   node evals/probe-cache-ab.mjs --surfaces dispatcher,hybrid,expand --rounds 3 --timeout-min 6
 * 输出：
 *   报告写到 evals/headless-runs/cache-ab/<stamp>.json（已 gitignore），stdout 打印摘要。
 */
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, existsSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import {
  DEFAULT_DSH_BIN, REPO_ROOT, createTempHost, dshVersion, runHeadless,
} from './lib/host-probe.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const PS = process.env.DSH_POWERSHELL || 'powershell.exe'

const argv = process.argv.slice(2)
const val = (name, dflt = '') => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt
}
const SURFACES = String(val('surfaces', 'dispatcher,hybrid,expand')).split(',').map((s) => s.trim()).filter(Boolean)
const ROUNDS = Math.max(1, Number(val('rounds', '3')) || 3)
const TIMEOUT_MIN = Math.max(1, Number(val('timeout-min', '6')) || 6)
const DSH_BIN = val('dsh-bin', DEFAULT_DSH_BIN)
const PROVIDER_RULE = val('provider-rule', 'opencode go 6649')
const STAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const REPORT_DIR = join(ROOT, 'evals', 'headless-runs', 'cache-ab')
const REPORT_PATH = resolve(ROOT, val('out', join('evals', 'headless-runs', 'cache-ab', `${STAMP}.json`)))
mkdirSync(dirname(REPORT_PATH), { recursive: true })

const TITLE = 'CUA-CACHE-AB-FIXTURE'
const TARGET = 'CUA-TARGET-7K2'
const PROMPT = [
  '你只能使用桌面工具（computer_do / screen_observe 等）通过图形界面完成，禁止使用命令行、终端、文件读写/搜索或任何绕过界面的工具。不要向用户提问。',
  `目标窗口标题为 "${TITLE}"。`,
  `任务：观察该窗口，将 Input 文本框内容改为 "${TARGET}"（可点击 Input 后 Ctrl+A 再输入，或使用 set_value），点击 Submit 按钮，并确认 Status 显示 "SUBMITTED:${TARGET}"。`,
  '如果当前工具说明提供 expand 模式，请先调用 computer_do({action:"expand",groups:["actions"]}) 展开动作工具；否则按当前工具说明操作。',
  '完成后只回复 DONE。',
].join('\n')

function loadZcodeCredential(ruleName) {
  const file = join(homedir(), '.zcode', 'v2', 'provider_config.json')
  const j = JSON.parse(readFileSync(file, 'utf8'))
  const rules = j?.config?.providerConfigRules?.providerRules || []
  const rule = rules.find((r) => r?.providerName === ruleName)
    || rules.find((r) => /opencode/i.test(r?.providerName || '') && (r?.config?.access?.apiKey || '').length > 20)
  if (!rule) throw new Error(`ZCode provider_config 中未找到 opencode 规则 (${ruleName})`)
  const key = rule?.config?.access?.apiKey || ''
  const baseUrl = rule?.config?.api?.baseUrl || 'https://opencode.ai/zen/go/v1'
  const headers = rule?.config?.api?.headers || {}
  if (!key) throw new Error(`ZCode 规则 ${rule.providerName} 缺少 apiKey`)
  return { ruleName: rule.providerName, key, baseUrl, headers }
}

function providerOverlay(cred, surface) {
  const lines = [
    '- insert:',
    '    - id: llm-pi-ai',
    '      name: "@deepseek-ai/dsh-llm-pi-ai"',
    '      config:',
    '        providers:',
    '          opencode-go:',
    '            displayName: OpenCode Go (cache ab)',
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
  return lines
}

function makeFixture(workDir) {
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
  writeFileSync(closePath, `
param([Parameter(Mandatory = $true)][long]$Hwnd)
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class CuaCacheAbClose {
  [DllImport("user32.dll", SetLastError = true)] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
}
"@
[void][CuaCacheAbClose]::PostMessage([IntPtr]$Hwnd, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)
`, 'utf8')
  return { fixturePath, closePath, stateFile }
}

async function startFixture(fx) {
  const child = spawn(PS, ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', fx.fixturePath, '-StateFile', fx.stateFile, '-Title', TITLE], {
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
    try { child.kill() } catch {}
    throw new Error(`fixture did not start: ${stderr.slice(0, 300)}`)
  }
  return { child, state }
}

async function closeFixture(fx, child, state) {
  if (state?.hwnd) {
    try {
      spawnSync(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', fx.closePath, '-Hwnd', String(state.hwnd)], {
        encoding: 'utf8', timeout: 10000, windowsHide: true,
      })
    } catch {}
  }
  if (child) {
    for (let i = 0; i < 30; i++) {
      if (child.exitCode !== null) break
      await delay(100)
    }
    if (child.exitCode === null) {
      try { child.kill() } catch {} // exact test-owned child PID only
    }
  }
}

function analyzeRun(events, fixtureState) {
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
    ok: Boolean(fixtureState && fixtureState.text === TARGET && fixtureState.status === `SUBMITTED:${TARGET}` && Number(fixtureState.submits) >= 1),
    text: fixtureState?.text ?? null,
    status: fixtureState?.status ?? null,
    submits: fixtureState?.submits ?? null,
    expectedText: TARGET,
    expectedStatus: `SUBMITTED:${TARGET}`,
  }
  const expandCalls = toolCalls.filter((c) => c.tool === 'computer_do' && c.input?.action === 'expand')
  const rawErrorText = JSON.stringify({ errorEvent, toolErrors: toolResults.filter((r) => r.status !== 'completed').map((r) => r.result).slice(0, 2), finalText })
  const envError = !finalText && /QUOTA|402|401|MISSING_CREDENTIAL|RATE_LIMIT|INVALID_CREDENTIAL|ENOTFOUND|ECONNREFUSED|fetch failed/i.test(rawErrorText)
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

const cred = loadZcodeCredential(PROVIDER_RULE)
console.log(`cache-ab: route=opencode-go/deepseek-v4.1-flash keySource=zcode/provider_config:${cred.ruleName} keyLen=${cred.key.length} node=${process.version} dsh=${dshVersion(DSH_BIN) || 'unknown'}`)
console.log(`matrix: surfaces=${SURFACES.join(',')} rounds=${ROUNDS} timeoutMin=${TIMEOUT_MIN}`)
console.log(`prompt chars=${PROMPT.length} target=${TARGET}`)

const report = {
  startedAt: new Date().toISOString(),
  version: dshVersion(DSH_BIN),
  route: { provider: 'opencode-go', model: 'deepseek-v4.1-flash', rule: cred.ruleName, baseUrl: cred.baseUrl },
  keySource: 'zcode/provider_config.json (redacted)',
  prompt: PROMPT,
  target: TARGET,
  surfaces: SURFACES,
  rounds: ROUNDS,
  runs: [],
  env: null,
}

let hosts = new Map()
try {
  for (const surface of SURFACES) {
    const host = createTempHost({
      bundles: ['@deepseek-ai/dsh-headless'],
      mockBaseURL: null,
      pluginConfig: {
        surfaceMode: surface, ttlMs: 60000, maxElements: 300,
        passwordScan: 'off', deliveryMode: 'auto', nativeImage: 'auto',
      },
      credentials: true,
      extraOverlay: providerOverlay(cred, surface),
    })
    hosts.set(surface, host)
  }
  for (const surface of SURFACES) {
    for (let r = 1; r <= ROUNDS; r++) {
      if (report.env) break
      const host = hosts.get(surface)
      const runDir = join(host.work, `run-${surface}-${r}`)
      mkdirSync(runDir, { recursive: true })
      const fx = makeFixture(runDir)
      let fixture = null
      const started = Date.now()
      let result = null
      try {
        fixture = await startFixture(fx)
        result = await runHeadless({
          dshBin: DSH_BIN,
          host,
          task: PROMPT,
          timeoutMs: TIMEOUT_MIN * 60 * 1000,
          extraEnv: { OPENCODE_GO_API_KEY: cred.key },
        })
        await delay(300)
      } catch (err) {
        result = { code: 'ERROR', stdout: '', stderr: String(err?.message || err), events: [] }
      } finally {
        await closeFixture(fx, fixture?.child, fixture?.state)
      }
      const wallMs = Date.now() - started
      let fixtureState = null
      try { fixtureState = JSON.parse(readFileSync(fx.stateFile, 'utf8')) } catch {}
      const analyzed = analyzeRun(result.events || [], fixtureState)
      const envHit = analyzed.verdict === 'env'
        || /QUOTA|402|401|MISSING_CREDENTIAL|RATE_LIMIT|INVALID_CREDENTIAL|ECONNREFUSED|ENOTFOUND|fetch failed/i.test(result.stderr || '')
      if (envHit) analyzed.verdict = 'env'
      const rec = {
        surface,
        round: r,
        code: result.code,
        wallMs,
        wallS: +(wallMs / 1000).toFixed(2),
        stderr: String(result.stderr || '').slice(-500),
        ...analyzed,
        verdict: analyzed.verdict,
        envHit,
      }
      report.runs.push(rec)
      console.log(`${rec.verdict.toUpperCase()} ${surface} r${r}: code=${rec.code} wall=${rec.wallS}s steps=${rec.steps} calls=${rec.toolCalls.length} expandCalls=${rec.expandCalls} oracle=${rec.oracle.ok} in=${rec.usage.inputTokens} cacheRead=${rec.usage.cacheReadTokens} cacheWrite=${rec.usage.cacheWriteTokens} out=${rec.usage.outputTokens} hit=${rec.cacheHitRate == null ? '-' : (rec.cacheHitRate * 100).toFixed(1) + '%'}`)
      if (rec.verdict !== 'pass') {
        console.log(`  detail: ${JSON.stringify({ error: rec.errorEvent, oracle: rec.oracle, final: rec.finalText, stderr: rec.stderr.slice(-240), calls: rec.toolCalls.map((c) => c.tool + (c.input?.action ? ':' + c.input.action : '')).slice(0, 12) })}`)
      }
      if (envHit) {
        report.env = {
          surface, round: r,
          reason: String(rec.errorEvent?.message || rec.finalText || rec.stderr || 'ENV').slice(0, 300),
        }
        break
      }
    }
  }
} finally {
  for (const host of hosts.values()) host.cleanup()
}

report.finishedAt = new Date().toISOString()
writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8')
const bySurface = {}
for (const s of SURFACES) {
  const rs = report.runs.filter((r) => r.surface === s)
  bySurface[s] = {
    n: rs.length,
    pass: rs.filter((r) => r.verdict === 'pass').length,
    fail: rs.filter((r) => r.verdict === 'fail').length,
    env: rs.filter((r) => r.verdict === 'env').length,
    stepsMedian: rs.map((r) => r.steps).sort((a, b) => a - b)[Math.floor(rs.length / 2)] ?? null,
    inputTokens: rs.map((r) => r.usage.inputTokens),
    cacheReadTokens: rs.map((r) => r.usage.cacheReadTokens),
    outputTokens: rs.map((r) => r.usage.outputTokens),
    cacheHitRate: rs.map((r) => r.cacheHitRate),
    wallS: rs.map((r) => r.wallS),
  }
}
console.log(`\nreport: ${REPORT_PATH}`)
console.log(JSON.stringify({ env: report.env, bySurface }, null, 2))
const failed = report.runs.filter((r) => r.verdict === 'fail')
const env = report.env || report.runs.find((r) => r.verdict === 'env')
process.exit(failed.length ? 1 : env ? 2 : 0)
