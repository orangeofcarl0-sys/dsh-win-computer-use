/**
 * driver/transport.js —— cua-driver 的唯一物理调用层。
 *
 * 这是插件里**唯一** spawn cua-driver 的地方；其余模块只经 lib/cua.js 的
 * cuaCall/cuaDeliver。把 spawn、超时、退出码、非 JSON、contract 不匹配
 * 等传输层事实集中在这里，能力探测与响应归一化才有可测试的边界。
 *
 * 约定：
 * - argv 固定 ['call', <tool>, <json>]，shell:false；
 * - 单次调用超时 CUA_CALL_TIMEOUT_MS（默认 30s，最小 1s）；
 * - 结果就是 CLI stdout 的 JSON（CLI 已把 structuredContent 直接输出）；
 * - 错误带 kind，供上层决定是否自愈/重试/给升级指引。
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { logDriverCall } from '../trajectory.js'

/**
 * 解析引擎二进制路径（优先级）：
 *   1. 环境变量 CUA_DRIVER_BIN（显式指定）
 *   2. PATH 目录扫描（cua-driver / cua-driver.exe）
 *   3. 常见安装路径：~/.local/bin、/usr/local/bin、/opt/homebrew/bin、
 *      Windows %LOCALAPPDATA%、~/.cua-driver/packages/current（官方安装器布局）
 *   4. 兜底 'cua-driver'（交给 spawn 报 ENOENT，错误信息含自救指引）
 */
export function resolveBin() {
  const explicit = process.env.CUA_DRIVER_BIN
  if (explicit) return explicit
  const sep = process.platform === 'win32' ? ';' : ':'
  const exe = process.platform === 'win32' ? 'cua-driver.exe' : 'cua-driver'
  for (const dir of (process.env.PATH || '').split(sep)) {
    if (!dir) continue
    try { if (existsSync(join(dir, exe))) return join(dir, exe) } catch { /* 忽略 */ }
  }
  const common = [
    join(homedir(), '.local', 'bin', exe),
    `/usr/local/bin/${exe}`,
    `/opt/homebrew/bin/${exe}`,
    join(homedir(), 'AppData', 'Local', 'cua-driver', exe),
    // cua-driver 官方安装器默认布局：~/.cua-driver/packages/current/<exe>
    join(homedir(), '.cua-driver', 'packages', 'current', exe),
  ]
  for (const p of common) {
    try { if (existsSync(p)) return p } catch { /* 忽略 */ }
  }
  return 'cua-driver'
}

/** 单次驱动调用超时（毫秒）。 */
export function callTimeoutMs() {
  return Math.max(1000, Number(process.env.CUA_CALL_TIMEOUT_MS) || 30000)
}

/** 传输层错误：kind 决定上层是自愈、重试还是给升级指引。 */
export class DriverCallError extends Error {
  constructor(message, {
    kind = 'exit', tool = '', exitCode = null, stdout = '', stderr = '',
    timeoutMs = null, contract = null, value = null, cause = null,
  } = {}) {
    super(message, cause ? { cause } : undefined)
    this.name = 'DriverCallError'
    this.kind = kind
    this.tool = tool
    this.exitCode = exitCode
    this.stdout = stdout
    this.stderr = stderr
    this.timeoutMs = timeoutMs
    this.contract = contract
    // 驱动的结构化错误（非零退出 + JSON 回执，如 background_unavailable）。
    // 上层把它当“回执值”参与投递升级判断，而不是当传输故障。
    this.value = value
  }
}

/**
 * 从错误文本识别契约不匹配（CLI 与 daemon 版本不一致）。
 * 0.23.2 旧 CLI 连 0.53 daemon 时实测：
 *   `contract version 0.7.0 does not match SDK 0.8.0`
 * @returns {{daemonContract:string, sdkContract:string}|null}
 */
export function contractMismatchOf(text) {
  const m = String(text || '').match(/contract version\s+([0-9][0-9.]*)\s+does not match SDK\s+([0-9][0-9.]*)/i)
  return m ? { daemonContract: m[1], sdkContract: m[2] } : null
}

/** 会话已结束（daemon 空闲回收/重启），需要 start_session 自愈。 */
export function isSessionEndedText(text) {
  return /session '.*' has ended|revive it/i.test(String(text || ''))
}

function contractHint(contract) {
  return `cua-driver CLI 与 daemon 的 contract 不一致（daemon ${contract.daemonContract} / SDK ${contract.sdkContract}）：`
    + 'CLI 与 daemon 必须一起升级并重启 daemon（例如 cua-driver update --apply）。'
    + '只替换其中一个二进制仍会失败；升级后先跑 cua-driver status / doctor。'
}

function exitMessage(tool, code, msg, contract) {
  if (contract) return `${contractHint(contract)} 原始错误：cua-driver ${tool} 失败 (exit ${code}): ${msg.slice(0, 800)}`
  return `cua-driver ${tool} 失败 (exit ${code}): ${msg.slice(0, 800)}`
}

function preSendRejectedError(tool, value) {
  const val = value && typeof value === 'object'
    ? value
    : { ok: false, effect: 'refused', code: 'ACTIVITY_UNAVAILABLE', reason: 'pre-send guard rejected', message: 'pre-send guard rejected', delivered: false }
  return new DriverCallError(`cua-driver ${tool} 发送前活动/前台守卫生效：${String(val.code || 'rejected')}`, {
    kind: 'pre_send_rejected', tool, value: val,
  })
}

/**
 * 创建一个 transport（可注入 spawnImpl，离线测试用）。
 * @param {{bin?:string, timeoutMs?:number, spawnImpl?:Function, log?:Function}} [opts]
 */
export function createTransport(opts = {}) {
  const bin = opts.bin ?? resolveBin()
  const defaultTimeoutMs = opts.timeoutMs ?? callTimeoutMs()
  const spawnImpl = opts.spawnImpl ?? spawn
  const log = opts.log ?? logDriverCall
  const socket = opts.socket ?? process.env.CUA_DRIVER_SOCKET ?? ''

  /**
   * 单次调用（不含会话自愈、不含参数/响应归一化）；rawCall 外层负责 preSendGuard 与发送时刻 hooks。
   */
  function rawCallOnce(tool, args = {}, callOpts = {}) {
    const timeoutMs = Number(callOpts.timeoutMs) > 0 ? Number(callOpts.timeoutMs) : defaultTimeoutMs
    const started = Date.now()
    return new Promise((resolve, reject) => {
      let child
      try {
        // 0.87 CLI 不再读取 CUA_DRIVER_SOCKET 环境变量，需要显式 --socket；
        // 0.52+ 也接受同一选项。未设置 socket 时保持旧 argv 形态。
        const argv = socket
          ? ['call', '--socket', socket, tool, JSON.stringify(args)]
          : ['call', tool, JSON.stringify(args)]
        child = spawnImpl(bin, argv, {
          stdio: ['ignore', 'pipe', 'pipe'],
        })
      } catch (e) {
        const msg = `cua-driver 无法启动 (${bin}): ${e?.message || e}`
        log(tool, args, 0, null, msg)
        reject(new DriverCallError(msg, { kind: 'spawn', tool, cause: e }))
        return
      }
      let out = ''
      let err = ''
      let logged = false
      let timedOut = false
      const timer = setTimeout(() => {
        timedOut = true
        try { child.kill() } catch { /* 忽略 */ }
        const msg = `cua-driver ${tool} timeout after ${timeoutMs}ms`
        log(tool, args, Date.now() - started, null, msg)
        reject(new DriverCallError(msg, { kind: 'timeout', tool, timeoutMs }))
      }, timeoutMs)
      const commitLog = (value, error) => {
        if (logged) return
        logged = true
        log(tool, args, Date.now() - started, value, error)
      }
      child.stdout.on('data', (d) => { out += d })
      child.stderr.on('data', (d) => { err += d })
      child.on('error', (e) => {
        clearTimeout(timer)
        const hint = e.code === 'ENOENT'
          ? `未找到 cua-driver：请确保它已安装并在 PATH 中，或设置环境变量 CUA_DRIVER_BIN 指向完整路径（如 CUA_DRIVER_BIN=/path/to/cua-driver）。`
          : ''
        const msg = `cua-driver 无法启动 (${bin}): ${e.message}${hint ? ' ' + hint : ''}`
        commitLog(null, msg)
        reject(new DriverCallError(msg, { kind: 'spawn', tool, cause: e }))
      })
      child.on('close', (code) => {
        clearTimeout(timer)
        if (timedOut) return
        if (code !== 0) {
          const msg = (err || out).trim()
          const contract = contractMismatchOf(msg) || contractMismatchOf(err) || contractMismatchOf(out)
          // 0.52+ 会把结构化拒绝（background_unavailable 等）以非零退出返回：
          // 解析成 value，让上层按回执处理，而不是当成传输故障。
          let parsed = null
          for (const candidate of [out, err, msg]) {
            if (!candidate) continue
            try {
              const v = JSON.parse(candidate)
              if (v && typeof v === 'object') { parsed = v; break }
            } catch { /* 不是 JSON */ }
          }
          const full = exitMessage(tool, code, msg || `exit ${code}`, contract)
          const kind = contract
            ? 'contract_mismatch'
            : isSessionEndedText(msg)
              ? 'session_ended'
              : parsed ? 'structured' : 'exit'
          commitLog(null, msg || `exit ${code}`)
          reject(new DriverCallError(full, {
            kind, tool, exitCode: code, stdout: out, stderr: err, contract, value: parsed,
          }))
          return
        }
        try {
          const value = JSON.parse(out)
          commitLog(value, null)
          resolve(value)
        } catch {
          const msg = `cua-driver ${tool} 返回非 JSON: ${out.slice(0, 500)}`
          commitLog(null, `non-json: ${out.slice(0, 300)}`)
          reject(new DriverCallError(msg, { kind: 'nonjson', tool, stdout: out, stderr: err }))
        }
      })
    })
  }

  /**
   * 运行一次非 `call` 子命令（版本/状态探测用）。只读、固定 argv。
   * 非零退出不抛错（版本探测应能读到 stdout/stderr），只有 spawn/超时才抛。
   * @param {string[]} argv
   * @param {{timeoutMs?:number}} [opts]
   * @returns {Promise<{code:number, stdout:string, stderr:string}>}
   */
  function runOnce(argv, opts2 = {}) {
    const t = Math.max(500, Number(opts2.timeoutMs) || 5000)
    return new Promise((resolve, reject) => {
      let child
      try {
        child = spawnImpl(bin, argv, { stdio: ['ignore', 'pipe', 'pipe'] })
      } catch (e) {
        reject(new DriverCallError(`cua-driver ${argv.join(' ')} 无法启动 (${bin}): ${e?.message || e}`,
          { kind: 'spawn', tool: argv[0], cause: e }))
        return
      }
      let out = ''
      let err = ''
      let timedOut = false
      const timer = setTimeout(() => {
        timedOut = true
        try { child.kill() } catch { /* 忽略 */ }
        reject(new DriverCallError(`cua-driver ${argv.join(' ')} timeout after ${t}ms`,
          { kind: 'timeout', tool: argv[0], timeoutMs: t }))
      }, t)
      child.stdout.on('data', (d) => { out += d })
      child.stderr.on('data', (d) => { err += d })
      child.on('error', (e) => {
        clearTimeout(timer)
        reject(new DriverCallError(`cua-driver ${argv.join(' ')} 无法启动 (${bin}): ${e?.message || e}`,
          { kind: 'spawn', tool: argv[0], cause: e }))
      })
      child.on('close', (code) => {
        clearTimeout(timer)
        if (timedOut) return
        resolve({ code: Number(code) || 0, stdout: out, stderr: err })
      })
    })
  }

  async function rawCall(tool, args = {}, callOpts = {}) {
    if (typeof callOpts.preSendGuard === 'function') {
      let g = null
      try { g = await callOpts.preSendGuard({ tool, args }) } catch (e) {
        throw preSendRejectedError(tool, { ok: false, effect: 'refused', code: 'ACTIVITY_UNAVAILABLE', reason: String(e?.message || e), message: String(e?.message || e), delivered: false })
      }
      if (!g || g.ok !== true) throw preSendRejectedError(tool, g?.value)
    }
    const token = typeof callOpts.onSendStart === 'function' ? callOpts.onSendStart() : null
    try { return await rawCallOnce(tool, args, callOpts) } finally {
      if (typeof callOpts.onSendEnd === 'function') callOpts.onSendEnd(token)
    }
  }

  return { bin, timeoutMs: defaultTimeoutMs, rawCall, runOnce }
}

function mcpContentText(result) {
  if (!result || !Array.isArray(result.content)) return ''
  return result.content
    .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text)
    .join('\n')
}

/** MCP tools/call 成功结果 → 与 CLI stdout JSON 同形的 structuredContent。 */
function mcpResultValue(result) {
  let value
  if (result && typeof result === 'object' && result.structuredContent !== undefined && result.structuredContent !== null) {
    value = result.structuredContent
  } else {
    const text = mcpContentText(result)
    if (text) {
      try {
        const parsed = JSON.parse(text)
        if (parsed && typeof parsed === 'object') value = parsed
      } catch { /* 文本不是 JSON：保留 content 数组 */ }
    }
    if (value === undefined) {
      if (result && typeof result === 'object') value = result
      else return {}
    }
  }
  // MCP 把截图放在 content[{type:'image',data,mimeType}]，CLI 则放在
  // structuredContent.screenshot_png_b64/mime_type；统一回 CLI 形态供 normalize 消费。
  if (value && typeof value === 'object' && Array.isArray(result?.content)) {
    const img = result.content.find((b) => b && b.type === 'image' && typeof b.data === 'string')
    if (img) {
      if (value.screenshot_png_b64 === undefined) value.screenshot_png_b64 = img.data
      if (value.screenshot_mime_type === undefined) value.screenshot_mime_type = img.mimeType || 'image/png'
    }
  }
  return value
}

/** MCP tools/call isError → 尽量保留结构化拒绝，供 cuaDeliver 的升级判断。 */
function mcpErrorValue(result) {
  const text = mcpContentText(result)
  if (result && typeof result === 'object' && result.structuredContent && typeof result.structuredContent === 'object') {
    return { ...result.structuredContent, ...(text && !result.structuredContent.error ? { error: text } : {}) }
  }
  return { error: text || 'tool invocation failed' }
}

/**
 * 持久 MCP transport（cua-driver 0.52+ 的 `mcp --socket` stdio 协议）。
 *
 * 与 CLI transport 等价的外部接口；启动/握手失败时自动退回每次 `call` 的 CLI
 * transport（0.23.2 等旧驱动无 mcp 子命令时保持可用）。只依赖驱动公开的
 * `cua-driver mcp` stdio JSON-RPC，不碰内部 daemon IPC。
 */
export function createMcpTransport(opts = {}) {
  const bin = opts.bin ?? resolveBin()
  const defaultTimeoutMs = opts.timeoutMs ?? callTimeoutMs()
  const spawnImpl = opts.spawnImpl ?? spawn
  const log = opts.log ?? logDriverCall
  const socket = opts.socket ?? process.env.CUA_DRIVER_SOCKET ?? '\\\\.\\pipe\\cua-driver'
  const enabled = opts.enabled ?? process.platform === 'win32'
  const startTimeoutMs = Math.max(10, Number(opts.startTimeoutMs) || 10000)
  const cliFallback = opts.fallback ?? createTransport({ bin, timeoutMs: defaultTimeoutMs, spawnImpl, log, socket })
  let serialize = opts.serialize === true
  let queueTail = Promise.resolve()

  let child = null
  let buffer = ''
  let ready = false
  let starting = null
  let startCtx = null
  let disabled = !enabled
  let stderrTail = ''
  let seq = 0
  let generation = 0
  let initId = null
  const inflight = new Map()

  function rejectInflight(err) {
    for (const [id, item] of inflight) {
      clearTimeout(item.timer)
      inflight.delete(id)
      item.reject(err)
    }
  }

  const killProc = (proc) => {
    if (!proc) return
    try { proc.stdin?.end?.() } catch { /* ignore */ }
    try { proc.kill?.() } catch { /* ignore */ }
  }

  const setProcRef = (proc, on) => {
    const method = on ? 'ref' : 'unref'
    try { if (typeof proc?.[method] === 'function') proc[method]() } catch { /* ignore */ }
    for (const stream of [proc?.stdin, proc?.stdout, proc?.stderr]) {
      try { if (typeof stream?.[method] === 'function') stream[method]() } catch { /* ignore */ }
    }
  }

  let activeCalls = 0

  // 空闲时 unref 持久子进程/stdio：不阻止 dsh 0.3.0-rc.3+ 宿主在回合结束后自然退出；
  // 有 call 在途（含启动握手）时 ref，保证等待驱动响应期间事件循环保持存活。
  const updateRef = () => {
    if (!child) return
    setProcRef(child, Boolean(activeCalls > 0 || startCtx || inflight.size > 0))
  }

  function settleStart(token, ok, err) {
    if (!token || token.settled) return
    token.settled = true
    if (token.timer) { clearTimeout(token.timer); token.timer = null }
    if (startCtx === token) startCtx = null
    if (starting === token.promise) starting = null
    if (ok) token.resolve(true)
    else token.reject(err || new DriverCallError('cua-driver mcp readiness failed', { kind: 'exit', tool: 'mcp', stderr: stderrTail }))
    updateRef()
  }

  function resetChild(reason, kind = 'exit', { startError = null, stopped = false } = {}) {
    const activeStart = startCtx
    const activeChild = child
    const err = startError || new DriverCallError(reason, { kind, tool: 'mcp', stderr: stderrTail })
    if (stopped) err.stopped = true
    generation++
    if (activeStart?.proc && activeStart.proc !== activeChild) killProc(activeStart.proc)
    if (activeChild) killProc(activeChild)
    if (activeStart) settleStart(activeStart, false, err)
    child = null
    buffer = ''
    ready = false
    startCtx = null
    starting = null
    rejectInflight(err)
  }

  function handleMessage(msg) {
    if (!msg || typeof msg !== 'object') return
    const id = msg.id === undefined || msg.id === null ? null : String(msg.id)
    if (!id) return
    if (!ready) return
    const item = inflight.get(id)
    if (!item) return
    inflight.delete(id)
    clearTimeout(item.timer)
    const text = msg.error
      ? String(msg.error.message || msg.error.data?.message || JSON.stringify(msg.error.data || ''))
      : ''
    if (msg.error) {
      const contract = contractMismatchOf(text) || contractMismatchOf(JSON.stringify(msg.error.data || ''))
      const kind = contract
        ? 'contract_mismatch'
        : isSessionEndedText(text)
          ? 'session_ended'
          : (msg.error.data && typeof msg.error.data === 'object' ? 'structured' : 'exit')
      item.reject(new DriverCallError(`cua-driver ${item.tool} 失败: ${text.slice(0, 800)}`, {
        kind,
        tool: item.tool,
        stderr: stderrTail,
        contract,
        value: msg.error.data && typeof msg.error.data === 'object' ? msg.error.data : null,
      }))
      updateRef()
      return
    }
    if (msg.result && msg.result.isError === true) {
      const value = mcpErrorValue(msg.result)
      item.reject(new DriverCallError(`cua-driver ${item.tool} 失败: ${String(value.error || value.code || 'tool invocation failed').slice(0, 800)}`, {
        kind: 'structured',
        tool: item.tool,
        stderr: stderrTail,
        value,
      }))
      updateRef()
      return
    }
    item.resolve(mcpResultValue(msg.result))
    updateRef()
  }

  function startChild() {
    if (disabled) return Promise.reject(new DriverCallError('cua-driver mcp disabled', { kind: 'spawn', tool: 'mcp' }))
    if (child && ready) return Promise.resolve(true)
    if (starting) return starting
    const gen = ++generation
    let resolveStart
    let rejectStart
    const promise = new Promise((resolve, reject) => { resolveStart = resolve; rejectStart = reject })
    const id = `init-${Date.now()}-${gen}`
    initId = id
    const token = {
      gen, id, proc: null, timer: null, settled: false, promise,
      resolve: resolveStart, reject: rejectStart,
    }
    startCtx = token
    starting = promise
    const failStart = (message, kind = 'exit') => {
      if (token.settled) return
      resetChild(message, kind)
    }
    token.timer = setTimeout(() => {
      if (token.settled || token.gen !== generation) return
      failStart(`cua-driver mcp readiness timeout after ${startTimeoutMs}ms`, 'timeout')
    }, startTimeoutMs)
    if (typeof token.timer.unref === 'function') token.timer.unref()
    let proc
    try {
      proc = spawnImpl(bin, ['mcp', '--socket', socket], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        shell: false,
      })
    } catch (err) {
      const e = new DriverCallError(`cua-driver mcp 无法启动 (${bin}): ${err?.message || err}`, {
        kind: 'spawn', tool: 'mcp', cause: err,
      })
      resetChild(e.message, 'spawn', { startError: e })
      return promise
    }
    token.proc = proc
    child = proc
    setProcRef(proc, true)
    buffer = ''
    stderrTail = ''
    ready = false
    const stdout = proc.stdout
    const stderr = proc.stderr
    if (typeof stdout?.setEncoding === 'function') stdout.setEncoding('utf8')
    if (typeof stderr?.setEncoding === 'function') stderr.setEncoding('utf8')
    stdout?.on?.('data', (chunk) => {
      if (gen !== generation) return
      buffer += typeof chunk === 'string' ? chunk : String(chunk)
      let idx
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, idx).replace(/\r$/, '')
        buffer = buffer.slice(idx + 1)
        if (!line.trim()) continue
        let msg
        try { msg = JSON.parse(line) } catch {
          if (!ready) return failStart(`cua-driver mcp emitted non-JSON before ready: ${line.slice(0, 160)}`, 'nonjson')
          continue
        }
        if (!ready) {
          if (String(msg.id) !== String(token.id)) continue
          if (msg.error) {
            return failStart(`cua-driver mcp initialize failed: ${String(msg.error.message || '').slice(0, 500)}`, 'exit')
          }
          ready = true
          try {
            proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n')
          } catch { /* ignore */ }
          settleStart(token, true)
          continue
        }
        handleMessage(msg)
      }
    })
    stderr?.on?.('data', (chunk) => {
      if (gen !== generation) return
      stderrTail = (stderrTail + (typeof chunk === 'string' ? chunk : String(chunk))).slice(-800)
    })
    proc.on?.('error', (err) => {
      if (gen !== generation) return
      if (!token.settled) failStart(`cua-driver mcp 无法启动 (${bin}): ${err?.message || err}`, 'spawn')
      else resetChild(`cua-driver mcp error: ${err?.message || err}`, 'spawn')
    })
    proc.on?.('exit', (code, signal) => {
      if (gen !== generation) return
      if (!token.settled) {
        failStart(`cua-driver mcp exited before ready (code=${code ?? 'null'} signal=${signal ?? 'null'})${stderrTail ? `: ${stderrTail.slice(0, 300)}` : ''}`, 'exit')
      } else if (child === proc) {
        resetChild(`cua-driver mcp exited (code=${code ?? 'null'} signal=${signal ?? 'null'})${stderrTail ? `: ${stderrTail.slice(0, 300)}` : ''}`, 'exit')
      }
    })
    try {
      proc.stdin.write(JSON.stringify({
        jsonrpc: '2.0',
        id,
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'dsh-win-computer-use', version: '0.7.0' },
        },
      }) + '\n')
    } catch (err) {
      failStart(`cua-driver mcp initialize write failed: ${err?.message || err}`, 'exit')
    }
    return promise
  }

  function request(tool, args, timeoutMs, callOpts = {}) {
    return new Promise((resolve, reject) => {
      if (!child || !ready) {
        reject(new DriverCallError('cua-driver mcp not ready', { kind: 'exit', tool }))
        return
      }
      const id = `r${++seq}`
      const item = { tool, resolve, reject, timer: null }
      item.timer = setTimeout(() => {
        if (!inflight.has(id)) return
        inflight.delete(id)
        reject(new DriverCallError(`cua-driver ${tool} timeout after ${timeoutMs}ms`, {
          kind: 'timeout', tool, timeoutMs, stderr: stderrTail,
        }))
        // 可选：信息性只读调用（如 check_permissions）在允许并发的传输（<0.79）软超时只放弃
        // 本次等待，不重置 child；在 serialize 模式（0.79+）超时必须重置 child，否则后续排队
        // 请求会在 daemon 仍处理旧请求时收到 "A turn is in progress"，且排队入口会重启 child。
        if (callOpts.noResetOnTimeout !== true) {
          resetChild(`cua-driver mcp request timeout (${tool})`, 'timeout')
        }
      }, timeoutMs)
      if (typeof item.timer.unref === 'function') item.timer.unref()
      inflight.set(id, item)
      updateRef()
      try {
        child.stdin.write(JSON.stringify({
          jsonrpc: '2.0',
          id,
          method: 'tools/call',
          params: { name: tool, arguments: args || {} },
        }) + '\n')
      } catch (err) {
        inflight.delete(id)
        clearTimeout(item.timer)
        updateRef()
        reject(new DriverCallError(`cua-driver ${tool} 写入 mcp stdin 失败: ${err?.message || err}`, {
          kind: 'exit', tool, cause: err, stderr: stderrTail,
        }))
      }
    })
  }

  // 0.87 MCP daemon 对同一连接上的并发 tools/call 返回
  // “A turn is in progress. No actions queued.”；由能力层按版本调用
  // setSerialize(true) 串行化，0.52 的并发按 id 配对语义保持不变。
  async function guardedRequest(tool, args, timeoutMs, callOpts = {}) {
    // preSendGuard 在队列获得执行权之后、真正写入 stdin 之前运行，覆盖排队等待期间用户变为活跃的竞态。
    if (typeof callOpts.preSendGuard === 'function') {
      let g = null
      try { g = await callOpts.preSendGuard({ tool, args }) } catch (e) {
        throw preSendRejectedError(tool, { ok: false, effect: 'refused', code: 'ACTIVITY_UNAVAILABLE', reason: String(e?.message || e), message: String(e?.message || e), delivered: false })
      }
      if (!g || g.ok !== true) throw preSendRejectedError(tool, g?.value)
    }
    const token = typeof callOpts.onSendStart === 'function' ? callOpts.onSendStart() : null
    try { return await request(tool, args, timeoutMs, callOpts) } finally {
      if (typeof callOpts.onSendEnd === 'function') callOpts.onSendEnd(token)
    }
  }

  function enqueueRequest(tool, args, timeoutMs, callOpts = {}) {
    const run = async () => {
      // 排队期间前一个请求可能超时并 resetChild；串行队列里由队首重新确保 child ready，
      // 避免后续已通过外层 startChild 的请求直接收到 "mcp not ready"。
      if (!child || !ready) await startChild()
      return guardedRequest(tool, args, timeoutMs, callOpts)
    }
    const p = queueTail.then(run, run)
    queueTail = p.then(() => undefined, () => undefined)
    return p
  }

  async function rawCall(tool, args = {}, callOpts = {}) {
    const timeoutMs = Number(callOpts.timeoutMs) > 0 ? Number(callOpts.timeoutMs) : defaultTimeoutMs
    if (disabled) return cliFallback.rawCall(tool, args, callOpts)
    const started = Date.now()
    activeCalls++
    try {
      try {
        await startChild()
      } catch (err) {
        if (err?.stopped) {
          log(tool, args, Date.now() - started, null, err?.message || String(err))
          throw err
        }
        disabled = true
        const msg = `cua-driver mcp 不可用，回退 CLI：${String(err?.message || err).slice(0, 300)}`
        log(tool, args, Date.now() - started, null, msg)
        return cliFallback.rawCall(tool, args, callOpts)
      }
      try {
        // serialize（0.79+ 单队列 daemon）下超时必须 reset 并在队首重启 child，不能软超时
        // 放过仍在 daemon 执行的旧请求（否则下一请求触发 A turn is in progress）。
        const effectiveOpts = serialize ? { ...callOpts, noResetOnTimeout: false } : callOpts
        const value = await (serialize ? enqueueRequest(tool, args, timeoutMs, effectiveOpts) : guardedRequest(tool, args, timeoutMs, effectiveOpts))
        log(tool, args, Date.now() - started, value, null)
        return value
      } catch (err) {
        log(tool, args, Date.now() - started, null, err?.message || String(err))
        throw err
      }
    } finally {
      activeCalls = Math.max(0, activeCalls - 1)
      updateRef()
    }
  }

  function runOnce(argv, opts2 = {}) {
    // 版本/status 探测仍走一次性 CLI（只读、启动一次，不影响持久调用面）。
    return cliFallback.runOnce(argv, opts2)
  }

  return {
    bin,
    timeoutMs: defaultTimeoutMs,
    rawCall,
    runOnce,
    get mode() { return enabled && !disabled ? 'mcp' : 'cli-fallback' },
    isRunning: () => Boolean(child),
    setSerialize: (on) => { serialize = on === true },
    stop: (reason = 'cua-driver mcp stopped') => resetChild(reason, 'exit', { stopped: true }),
  }
}

/** 默认 transport：Windows 走持久 MCP（0.52+），其它平台/旧驱动自动回退 CLI。 */
export const defaultTransport = (() => {
  const mode = String(process.env.CUA_DRIVER_TRANSPORT || '').trim().toLowerCase()
  if (mode === 'cli') return createTransport()
  return createMcpTransport({ enabled: mode === 'mcp' || process.platform === 'win32' })
})()

/** 插件 apply/卸载时关闭持久 MCP 子进程；CLI transport 为 no-op。 */
export function stopDefaultTransport(reason = 'plugin reload') {
  try { defaultTransport.stop?.(reason) } catch { /* ignore */ }
}
