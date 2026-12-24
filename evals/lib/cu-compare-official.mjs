/**
 * cu-compare-official.mjs —— 官方 dsh Computer Use 的无模型对照客户端（0.3/0.4 alpha 实测）。
 *
 * 通过临时隔离 DSH_HOME 启动官方 `dsh --profile cua-mcp`（MCP stdio），调用
 * cua_get_api_reference / cua_run_code，驱动真实 dsh-cua + dsh-cua-windows helper。
 * helper 目录复制到临时目录并以 helperPath 指向，避免日志写入全局 npm 包目录。
 * 不触碰用户 ~/.dsh、不打印凭据。
 */
import { spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

export function defaultDshRoot() {
  return join(process.env.APPDATA || '', 'npm', 'node_modules', '@deepseek-ai', 'dsh')
}

export function dshVersion(dshRoot = defaultDshRoot()) {
  try { return JSON.parse(readFileSync(join(dshRoot, 'package.json'), 'utf8')).version || '' } catch { return '' }
}

export function officialHelperSource(dshRoot = defaultDshRoot()) {
  return join(dshRoot, 'node_modules', '@deepseek-ai', 'dsh-cua-windows', 'native', 'bin', 'win-x64')
}

/** 复制官方 helper payload 到临时目录，返回 exe 路径；找不到原件返回 null。 */
export function copyHelperToTemp(rootWork, dshRoot = defaultDshRoot()) {
  const src = officialHelperSource(dshRoot)
  if (!existsSync(join(src, 'dsh-cua-windows.exe'))) return null
  const dest = join(rootWork, 'helper-win-x64')
  cpSync(src, dest, { recursive: true })
  return join(dest, 'dsh-cua-windows.exe')
}

function lineMessages(buffer, onMessage) {
  let rest = buffer
  while (true) {
    if (rest.startsWith('Content-Length:')) {
      const idx = rest.indexOf('\r\n\r\n')
      if (idx < 0) return rest
      const len = Number(rest.slice(15, idx).trim())
      if (!Number.isFinite(len) || rest.length < idx + 4 + len) return rest
      const body = rest.slice(idx + 4, idx + 4 + len)
      rest = rest.slice(idx + 4 + len)
      try { onMessage(JSON.parse(body)) } catch {}
      continue
    }
    const nl = rest.indexOf('\n')
    if (nl < 0) return rest
    const line = rest.slice(0, nl).trim()
    rest = rest.slice(nl + 1)
    if (!line) continue
    try { onMessage(JSON.parse(line)) } catch {}
  }
}

/**
 * @param {{ rootWork: string, dshBin?: string, helperExe?: string, name?: string,
 *   extraProviderLines?: string[], extraEnv?: Record<string,string> }} opts
 */
export async function createOfficialClient({
  rootWork, dshBin = join(defaultDshRoot(), 'lib', 'bin.js'), helperExe = null,
  name = 'official', extraProviderLines = [], extraEnv = {},
}) {
  mkdirSync(rootWork, { recursive: true })
  const work = mkdtempSync(join(rootWork, `mcp-${name}-`))
  const overlay = join(work, 'overlay.yml')
  const lines = [
    '- id: cua-mcp-provider-windows',
    '  config:',
    '    agentPreset: ptc',
    '    screenshotTarget:',
    '      longEdge: 2048',
    '      maxBytes: 2097152',
    '    blockSystemInput: false',
    '    requireSystemInputApproval: false',
    ...(helperExe ? [`    helperPath: ${JSON.stringify(helperExe.replace(/\\/g, '/'))}`] : []),
    ...extraProviderLines.map((l) => `    ${l}`),
    '',
  ]
  writeFileSync(overlay, lines.join('\n'), 'utf8')
  const env = {
    ...process.env,
    DSH_HOME: join(work, 'dsh-home'),
    DSH_AGENTS_HOME: join(work, 'agents'),
    DSH_CUA_CONSENT: 'allow',
    DSH_CUA_WORKSPACE: join(work, 'workspace'),
    DSH_TELEMETRY_DISABLED: '1',
    ...extraEnv,
  }
  const child = spawn(process.execPath, [dshBin, '--profile', 'cua-mcp', '--patch', overlay], {
    cwd: work, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
  })
  let stderr = ''
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (d) => { stderr += d })
  let buffer = ''
  const waiters = new Map()
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', (chunk) => {
    buffer = lineMessages(buffer + chunk, (msg) => {
      if (msg && msg.id && waiters.has(msg.id)) {
        const w = waiters.get(msg.id)
        waiters.delete(msg.id)
        w(msg)
      }
    })
  })
  let nextId = 0
  function request(method, params, timeoutMs = 120000) {
    const id = ++nextId
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        waiters.delete(id)
        reject(new Error(`official MCP timeout ${method} id=${id} after ${timeoutMs}ms`))
      }, timeoutMs)
      waiters.set(id, (msg) => { clearTimeout(timer); resolve(msg) })
      try {
        child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
      } catch (e) {
        clearTimeout(timer)
        waiters.delete(id)
        reject(e)
      }
    })
  }
  let closed = false
  const init = await request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'cu-compare-probe', version: '1.0.0' },
  }, 30000).catch((e) => { throw new Error(`cua-mcp initialize failed: ${e.message}; stderr=${stderr.slice(0, 600)}`) })
  if (init?.error) throw new Error(`cua-mcp initialize error: ${JSON.stringify(init.error).slice(0, 500)}`)
  try { child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n') } catch {}

  let selectedKey = ''
  async function rawRunCode(code, description = 'cu-compare', timeoutMs = 120000) {
    const t0 = performance.now()
    let msg
    try {
      msg = await request('tools/call', {
        name: 'cua_run_code',
        arguments: { description, code, timeoutMs },
      }, timeoutMs + 5000)
    } catch (err) {
      return { ok: false, isError: true, ms: roundMs(performance.now() - t0), error: String(err?.message || err).slice(0, 800), texts: [], images: [], parsed: null }
    }
    const ms = roundMs(performance.now() - t0)
    if (msg?.error) {
      return { ok: false, isError: true, ms, error: JSON.stringify(msg.error).slice(0, 800), texts: [], images: [], parsed: null }
    }
    const content = Array.isArray(msg?.result?.content) ? msg.result.content : []
    const texts = content.filter((c) => c?.type === 'text').map((c) => String(c.text ?? ''))
    const images = content.filter((c) => c?.type === 'image').map((c) => ({
      mimeType: c.mimeType || '',
      bytes: (() => { try { return Buffer.from(String(c.data || ''), 'base64').length } catch { return 0 } })(),
    }))
    const isError = Boolean(msg?.result?.isError)
    let parsed = null
    for (const t of texts) {
      if (!t.startsWith('RESULT:')) continue
      try { parsed = JSON.parse(t.slice(7)) } catch {}
    }
    const error = isError ? texts.join('\n').slice(0, 1000) : ''
    return { ok: !isError, isError, ms, texts, images, parsed, error, raw: msg?.result }
  }

  async function select(fx) {
    const key = `${fx.state?.hwnd}|${fx.title}`
    if (selectedKey === key) return { ok: true, cached: true }
    const code = `
const __title = ${JSON.stringify(fx.title)};
const __apps = await cua.listApps();
const __infos = __apps.filter((a) => /powershell/i.test(a.displayName || '') || /powershell/i.test(a.id || ''));
let __picked = null;
for (const __info of __infos) {
  const __app = await cua.getApp(__info.id);
  const __wins = await __app.getWindows();
  const __wi = __wins.find((w) => w.title === __title);
  if (__wi) { __picked = { app: __app, info: __info, wi: __wi }; break; }
}
if (!__picked) throw new Error('fixture window not found: ' + __title);
globalThis.__cmpApp = __picked.app;
globalThis.__cmpWin = await __picked.app.getWindow(__picked.wi.windowId);
inspect('RESULT:' + JSON.stringify({ app: { displayName: __picked.info.displayName, idKind: /^[A-Za-z]:/.test(__picked.info.id || '') ? 'exe-path' : 'other' }, window: __picked.wi }));
`
    const r = await rawRunCode(code, 'Select fixture window', 60000)
    if (!r.ok) throw new Error(`official select failed: ${r.error || r.texts?.join('\n') || 'unknown'}`)
    selectedKey = key
    return r
  }

  function resetSelection() { selectedKey = '' }
  function markSelected(fx) { selectedKey = fx ? `${fx.state?.hwnd}|${fx.title}` : '' }

  async function close() {
    if (closed) return { closed: true }
    closed = true
    try { child.stdin.end() } catch {}
    for (let i = 0; i < 20; i++) {
      if (child.exitCode !== null) break
      await delay(100)
    }
    let forced = false
    if (child.exitCode === null) {
      try { child.kill(); forced = true } catch {}
      await delay(300)
    }
    try { rmSync(work, { recursive: true, force: true }) } catch {}
    return { closed: child.exitCode !== null || forced, forcedExactPid: forced, exitCode: child.exitCode, stderrTail: stderr.slice(-500) }
  }

  return {
    kind: 'official',
    init,
    work,
    get stderr() { return stderr },
    runCode: rawRunCode,
    select,
    resetSelection,
    markSelected,
    close,
  }
}

function roundMs(v) { return Math.round(v * 10) / 10 }

/** 解析官方 accessibility tree 文本为元素数组。 */
export function parseOfficialTree(tree) {
  const out = []
  for (const line of String(tree || '').split(/\r?\n/)) {
    const m = line.match(/^\s*-\s*\[([^\]]+)\]\s+(\S+)(.*)$/)
    if (!m) continue
    const id = m[1]
    const type = m[2]
    const rest = m[3] || ''
    const auto = (rest.match(/automationId="([^"]*)"/) || [])[1] || ''
    const nameMatch = rest.match(/\s"((?:[^"\\]|\\.)*)"/)
    const name = nameMatch ? nameMatch[1] : ''
    out.push({ id, type, automationId: auto, name, line })
  }
  return out
}

export function findOfficialElement(tree, { automationId, name, type } = {}) {
  const els = Array.isArray(tree) ? tree : parseOfficialTree(tree)
  const typeRe = type ? new RegExp(type, 'i') : null
  return (automationId && els.find((e) => e.automationId === automationId && (!typeRe || typeRe.test(e.type))))
    || (name && els.find((e) => e.name === name && (!typeRe || typeRe.test(e.type))))
    || (name && els.find((e) => e.line.includes(`"${name}"`) && (!typeRe || typeRe.test(e.type))))
    || null
}
