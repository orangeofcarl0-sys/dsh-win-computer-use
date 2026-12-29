/**
 * host-probe.mjs —— 临时 dsh 宿主探针共用底座（不进入 npm 包）。
 *
 * 仅用于离线/本地 mock provider 集成探针：
 *  - 临时隔离 DSH_HOME 与 profile（junction 当前工作树）；
 *  - 本地 OpenAI-completions SSE mock server（脚本化 tool_calls / 文本）；
 *  - headless / Web 启动、JSONL 收集、Web RPC 与会话事件读取；
 *  - 临时探针插件记录 Session.toolHistory() 摘要（只含工具名/结构）。
 *
 * 不读取真实凭据、不触碰 ~/.dsh、不访问外部网络；清理按精确子进程 PID。
 */
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, rmdirSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'

export const EVAL_ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
export const REPO_ROOT = dirname(EVAL_ROOT)

export const DEFAULT_DSH_BIN = process.env.DSH_BIN
  || join(process.env.APPDATA || '', 'npm', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js')

export function dshVersion(dshBin = DEFAULT_DSH_BIN) {
  try {
    return JSON.parse(readFileSync(join(dirname(dirname(dshBin)), 'package.json'), 'utf8')).version || ''
  } catch {
    return ''
  }
}

export function pathForYaml(p) {
  return JSON.stringify(String(p).replace(/\\/g, '/'))
}

function sseChunk(res, body, delta, finishReason = null, extra = {}) {
  const payload = {
    id: 'chatcmpl-host-probe',
    object: 'chat.completion.chunk',
    created: Math.floor(Date.now() / 1000),
    model: body?.model || 'mock-model',
    choices: [{ index: 0, delta, finish_reason: finishReason }],
    ...extra,
  }
  res.write(`data: ${JSON.stringify(payload)}\n\n`)
}

/**
 * 本地 mock OpenAI-completions 服务。
 * @param {(body:object, index:number, req:object)=>object} respond
 *   返回 {text} 或 {tool_calls:[{id?,name,arguments}]}
 */
export async function startMockModelServer(respond) {
  const requests = []
  const server = createServer((req, res) => {
    if (req.method === 'GET' && /\/models\/?$/.test(req.url || '')) {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ data: [{ id: 'mock-model' }] }))
      return
    }
    let raw = ''
    req.setEncoding('utf8')
    req.on('data', (d) => { raw += d })
    req.on('end', () => {
      let body = {}
      try { body = JSON.parse(raw || '{}') } catch {}
      const index = requests.length
      const tools = Array.isArray(body.tools) ? body.tools.map((t) => t?.function?.name || t?.name).filter(Boolean) : []
      const messages = Array.isArray(body.messages) ? body.messages : []
      const rec = {
        index,
        path: req.url,
        model: body.model,
        stream: body.stream,
        toolCount: tools.length,
        toolNames: tools,
        roles: messages.map((m) => m.role),
        keys: Object.keys(body),
        at: Date.now(),
      }
      requests.push(rec)
      let action
      try {
        action = respond(body, index, rec) || { text: 'MOCK-EMPTY' }
      } catch (err) {
        action = { text: `MOCK-ERROR: ${String(err?.message || err)}` }
      }
      res.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      })
      try {
        if (Array.isArray(action.tool_calls) && action.tool_calls.length > 0) {
          const calls = action.tool_calls.map((c, i) => ({
            index: i,
            id: c.id || `call_mock_${index}_${i}`,
            type: 'function',
            function: {
              name: String(c.name),
              arguments: typeof c.arguments === 'string' ? c.arguments : JSON.stringify(c.arguments || {}),
            },
          }))
          sseChunk(res, body, { role: 'assistant', content: null, tool_calls: calls }, null)
          sseChunk(res, body, {}, 'tool_calls')
        } else {
          const text = String(action.text ?? 'MOCK-OK')
          sseChunk(res, body, { role: 'assistant', content: text }, null)
          sseChunk(res, body, {}, 'stop', {
            usage: { prompt_tokens: 10, completion_tokens: 2, total_tokens: 12 },
          })
        }
        res.write('data: [DONE]\n\n')
      } catch (err) {
        res.write(`data: ${JSON.stringify({ error: { message: String(err?.message || err) } })}\n\n`)
      }
      res.end()
    })
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const addr = server.address()
  const baseURL = `http://127.0.0.1:${addr.port}/v1`
  return {
    baseURL,
    requests,
    close: () => new Promise((resolve) => {
      try { server.closeAllConnections?.() } catch {}
      server.close(() => resolve())
    }),
  }
}

/** 生成不落仓库的临时 dsh profile。 */
export function createTempHost({
  bundles = ['@deepseek-ai/dsh-headless'],
  pluginConfig = { surfaceMode: 'expand', ttlMs: 60000, maxElements: 120, passwordScan: 'off', deliveryMode: 'auto' },
  extraOverlay = [],
  mockBaseURL = null,
  proxyPlugin = false,
  toolHistoryOut = null,
  credentials = false,
  withPlugin = true,
  pluginDir = null,
  localPlugins = [],
} = {}) {
  let historyOut = toolHistoryOut
  const work = mkdtempSync(join(tmpdir(), 'dsh-host-probe-'))
  const dshHome = join(work, 'dsh-home')
  const profileName = `host-probe-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  const profileDir = join(dshHome, 'profiles', profileName)
  const pluginJunction = join(profileDir, 'node_modules', 'dsh-win-computer-use')
  mkdirSync(join(profileDir, 'node_modules'), { recursive: true })
  mkdirSync(dshHome, { recursive: true })
  writeFileSync(join(profileDir, 'package.json'), JSON.stringify({
    name: `dsh-profile-${profileName}`,
    private: true,
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', ...bundles, ...(withPlugin ? ['dsh-win-computer-use'] : [])] } },
  }, null, 2), 'utf8')
  writeFileSync(join(profileDir, 'cordis.patch.yml'), '[]\n', 'utf8')
  writeFileSync(join(profileDir, 'cordis.yml'), '[]\n', 'utf8')
  if (withPlugin) symlinkSync(pluginDir || REPO_ROOT, pluginJunction, 'junction')
  for (const lp of localPlugins || []) {
    if (!lp?.name || typeof lp.indexJs !== 'string') throw new Error('localPlugins entries require { name, indexJs }')
    const pkgDir = join(profileDir, 'node_modules', lp.name)
    mkdirSync(pkgDir, { recursive: true })
    writeFileSync(join(pkgDir, 'package.json'), JSON.stringify({
      name: lp.name, version: '1.0.0', type: 'module', main: 'index.js',
    }, null, 2), 'utf8')
    writeFileSync(join(pkgDir, 'index.js'), lp.indexJs, 'utf8')
  }

  if (proxyPlugin) {
    const pkgDir = join(profileDir, 'node_modules', 'probe-tool-history')
    mkdirSync(pkgDir, { recursive: true })
    writeFileSync(join(pkgDir, 'package.json'), JSON.stringify({
      name: 'probe-tool-history', version: '1.0.0', type: 'module', main: 'index.js',
    }, null, 2), 'utf8')
    writeFileSync(join(pkgDir, 'index.js'), `
import { appendFileSync } from 'node:fs'
export const name = 'probe-tool-history'
export const inject = []
export function apply(ctx) {
  const out = process.env.DSH_PROBE_HISTORY_OUT
  if (!out) return
  const summary = (session) => {
    try {
      const h = session?.toolHistory?.()
      return {
        toolCount: (h?.tools || []).length,
        toolNames: (h?.tools || []).map((t) => t.name),
        updates: (h?.updates || []).map((u) => ({
          messageId: u.messageId,
          additions: (u.additions || []).map((t) => t.name),
        })),
      }
    } catch (err) {
      return { error: String(err?.message || err) }
    }
  }
  const write = (rec) => {
    try { appendFileSync(out, JSON.stringify(rec) + '\\n') } catch {}
  }
  ctx.on('agent/created', (payload) => {
    const agent = payload?.agent
    write({
      kind: 'created',
      source: payload?.source || null,
      sessionId: agent?.session?.id || agent?.id || null,
      at: Date.now(),
      history: summary(agent?.session),
    })
  })
  ctx.on('session/event', (session, event) => {
    if (!event || !['request/header', 'developer/message', 'turn/end'].includes(event.type)) return
    const agent = ctx.get?.('agents')?.get?.(session?.id)
    const s = session?.toolHistory ? session : agent?.session
    write({
      kind: 'event',
      eventType: event.type,
      sessionId: session?.id || null,
      at: Date.now(),
      seq: event.seq ?? null,
      history: summary(s),
    })
  })
}
`, 'utf8')
  }

  const overlay = [
    '- id: credentials',
    `  disabled: ${credentials ? 'false' : 'true'}`,
    '',
  ]
  if (mockBaseURL) {
    overlay.push(
      '- id: llm-pi-ai',
      '  config:',
      '    providers:',
      '      host-probe-mock:',
      '        displayName: Host Probe Mock',
      '        apiKeyEnv: DSH_HOST_PROBE_KEY',
      '        api: openai-completions',
      `        baseURL: ${pathForYaml(mockBaseURL)}`,
      '        retryPolicy:',
      '          mode: normal',
      '          maxRetries: 1',
      '        models:',
      '          - id: mock-model',
      '            name: Mock Model',
      '            contextWindow: 128000',
      '            maxTokens: 4096',
      '            input:',
      '              - text',
      '',
      '- id: agent-default-model',
      '  config:',
      '    provider: host-probe-mock',
      '    model: mock-model',
      '',
    )
  }
  if (proxyPlugin) {
    overlay.push(
      '- insert:',
      '    - id: probe-tool-history',
      '      name: probe-tool-history',
      '',
    )
  }
  if (withPlugin) {
    overlay.push(
      '- insert:',
      '    - id: dsh-win-computer-use',
      '      name: dsh-win-computer-use',
      '      config:',
      ...Object.entries(pluginConfig).map(([k, v]) => `        ${k}: ${typeof v === 'string' ? JSON.stringify(v) : v}`),
      '',
    )
  }
  for (const lp of localPlugins || []) {
    if (lp.insert === false) continue
    overlay.push(
      '- insert:',
      `    - id: ${lp.name}`,
      `      name: ${lp.name}`,
      '',
    )
  }
  for (const line of extraOverlay) overlay.push(line)
  const overlayPath = join(work, 'probe.patch.yml')
  writeFileSync(overlayPath, overlay.join('\n') + '\n', 'utf8')

  return {
    work,
    dshHome,
    profileName,
    profileDir,
    overlayPath,
    toolHistoryOut,
    env(extra = {}) {
      return {
        ...process.env,
        DSH_HOME: dshHome,
        DSH_HOST_PROBE_KEY: 'host-probe-dummy-key',
        ...(historyOut ? { DSH_PROBE_HISTORY_OUT: historyOut } : {}),
        ...extra,
      }
    },
    setToolHistoryOut(p) { historyOut = p },
    cleanup() {
      // Windows junction 先非递归 rmdir，避免递归删除跟随链接误伤仓库。
      if (withPlugin) {
        try { if (existsSync(pluginJunction)) rmdirSync(pluginJunction) } catch { /* ignore */ }
      }
      try { rmSync(work, { recursive: true, force: true }) } catch {}
      return !existsSync(work)
    },
  }
}

export function readJsonl(path) {
  if (!existsSync(path)) return []
  return readFileSync(path, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    try { return JSON.parse(l) } catch { return { parseError: l.slice(0, 120) } }
  })
}

export function runHeadless({
  dshBin = DEFAULT_DSH_BIN,
  host,
  task,
  sessionId = null,
  json = true,
  timeoutMs = 120000,
  extraArgs = [],
  extraEnv = {},
}) {
  const args = [
    dshBin,
    '--profile', host.profileName,
    '--patch', host.overlayPath,
    '--permission-mode', 'read-only',
    '--approval-policy', 'never',
    ...(json ? ['--json'] : []),
    ...(sessionId ? ['--session-id', sessionId] : []),
    ...extraArgs,
    task,
  ]
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: REPO_ROOT,
      env: host.env(extraEnv),
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    })
    let stdout = ''
    let stderr = ''
    let settled = false
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (d) => { stdout += d })
    child.stderr.on('data', (d) => { stderr += d })
    const parseEvents = () => stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
      try { return JSON.parse(l) } catch { return { raw: l.slice(0, 300) } }
    })
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      // 与 evals/lib/run.mjs 一致：超时回收整棵子进程树（含 dsh 派生的 MCP/sidecar），
      // 避免只 child.kill() 留下孤儿进程。
      try {
        const k = spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, timeout: 5000 })
        if (k.error || k.status !== 0) { try { child.kill() } catch {} }
      } catch {
        try { child.kill() } catch {}
      }
      const err = new Error(`headless timeout after ${timeoutMs}ms`)
      err.timeout = true
      err.code = 'TIMEOUT'
      err.stdout = stdout
      err.stderr = stderr
      err.events = parseEvents()
      reject(err)
    }, timeoutMs)
    child.on('error', (err) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(err)
    })
    child.on('close', (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      const events = parseEvents()
      resolve({ code, stdout, stderr, events })
    })
  })
}

async function auth(base, token) {
  const res = await fetch(`${base}/?token=${encodeURIComponent(token)}`, { redirect: 'manual' })
  const cookies = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : [res.headers.get('set-cookie')].filter(Boolean)
  return cookies.map((c) => c.split(';')[0]).join('; ')
}

export async function rpc(base, cookie, method, args = {}) {
  const res = await fetch(`${base}/api/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ type: 'client-request', rpcId: randomUUID(), method, payload: { args } }),
  })
  const body = await res.json()
  if (!body?.result?.ok) throw new Error(`${method} failed: ${JSON.stringify(body?.result?.error || body).slice(0, 800)}`)
  return body.result.value
}

export async function startWebHost({
  dshBin = DEFAULT_DSH_BIN,
  host,
  timeoutMs = 90000,
}) {
  const child = spawn(process.execPath, [
    dshBin,
    '--profile', host.profileName,
    '--patch', host.overlayPath,
    '--no-open',
    '--port', '0',
  ], {
    cwd: REPO_ROOT,
    env: host.env({ DSH_PERMISSION_MODE: 'read-only' }),
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  })
  let stdout = ''
  let stderr = ''
  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')
  child.stdout.on('data', (d) => { stdout += d })
  child.stderr.on('data', (d) => { stderr += d })
  const deadline = Date.now() + timeoutMs
  let line = ''
  while (Date.now() < deadline) {
    line = String(stdout).split(/\r?\n/).find((l) => /dsh web: http/.test(l)) || ''
    if (line) break
    if (child.exitCode !== null) break
    await new Promise((r) => setTimeout(r, 250))
  }
  if (!line) {
    try { child.kill() } catch {}
    throw new Error(`web server did not print URL (code=${child.exitCode}): ${stderr.slice(0, 800)}`)
  }
  const url = new URL(line.slice(line.indexOf('http')))
  const base = url.origin
  const token = url.searchParams.get('token')
  const cookie = await auth(base, token)
  const close = async () => {
    try { child.kill() } catch {}
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 5000)
      child.once('close', () => { clearTimeout(timer); resolve() })
    })
  }
  return {
    child,
    base,
    cookie,
    stdout: () => stdout,
    stderr: () => stderr,
    close,
    rpc: (method, args) => rpc(base, cookie, method, args),
  }
}

export async function waitSessionIdle(web, sessionId, tries = 60) {
  let waited
  for (let i = 0; i < tries; i++) {
    waited = await web.rpc('session/wait', {
      request: { sessionId, timeoutMs: 20000, afterSeq: -1, maxMessages: 50 },
    })
    if (waited.reason !== 'timeout') break
  }
  return waited
}

export async function sessionEvents(web, sessionId) {
  const page = await web.rpc('session/events', {
    request: { address: { kind: 'session', sessionId }, maxMessages: 2000 },
  })
  return (page.records || []).map((r) => r.event).filter(Boolean)
}

export function toolNamesFromEvents(events) {
  return events.filter((e) => e.type === 'request/header').at(-1)?.data?.header?.tools?.map((t) => t.name) || []
}

export async function closeChild(child) {
  if (!child) return
  try { child.kill() } catch {}
  await new Promise((resolve) => {
    if (child.exitCode !== null) return resolve()
    const timer = setTimeout(resolve, 4000)
    child.once('close', () => { clearTimeout(timer); resolve() })
  })
}

export { randomUUID }
