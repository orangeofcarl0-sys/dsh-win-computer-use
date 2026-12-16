/**
 * sidecar.js —— PowerShell sidecar 统一进程边界（one-shot + persistent）。
 *
 * 约束：
 *  - 固定 argv、shell:false、windowsHide:true；可执行文件统一走 DSH_POWERSHELL || powershell.exe；
 *  - 统一 UTF-8 解码（伪造 child 不支持 setEncoding 时仍按 Buffer/字符串安全转换）；
 *  - one-shot 最后一行 JSON 解析；超时/非零/坏 JSON/缺脚本/spawn 失败映射为结构化状态；
 *  - persistent 统一 child/generation/inflight/queue/idle/stderrTail/ready 状态机；
 *  - 各模块保留自己的外部结果映射与错误码，不在调用点重复进程管理。
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const IS_WINDOWS = process.platform === 'win32'

export function powershellExecutable() {
  return process.env.DSH_POWERSHELL || 'powershell.exe'
}

export function powershellArgv(scriptPath, args = []) {
  return ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, ...args]
}

export function helperTempDir() {
  const fallback = process.platform === 'win32'
    ? join(homedir(), 'AppData', 'Local', 'Temp')
    : (process.env.TEMP || process.env.TMP || '')
  return process.env.S4_TEMP || process.env.DSH_TEMP || fallback
}

function errorMessage(err) {
  return err instanceof Error ? err.message : String(err ?? 'unknown error')
}

function decodeChunk(chunk) {
  if (typeof chunk === 'string') return chunk
  if (chunk && typeof chunk.toString === 'function') {
    try { return chunk.toString('utf8') } catch { return String(chunk) }
  }
  return String(chunk ?? '')
}

function lastJsonLine(out) {
  const lines = String(out || '').trim().split(/\r?\n/).filter(Boolean)
  return { line: lines[lines.length - 1] || '', lines }
}

/**
 * 执行一次 PowerShell sidecar 并解析最后一行 JSON。
 * @returns {Promise<{status:'ok'|'timeout'|'unavailable'|'error', value?:object, error?:string, code?:string, exitCode?:number, stderr?:string}>}
 */
export function runSidecarJson({
  scriptPath,
  args = [],
  timeoutMs = 3000,
  spawnFn = spawn,
  platform = process.platform,
  exists = existsSync,
  requireWindows = true,
  minTimeoutMs = 500,
  label = 'sidecar',
  timeoutMessage,
  exitMessage,
  requireScriptExists = true,
  checkAvailable = true,
  parseJsonOnNonZero = false,
  spawnOptions = {},
} = {}) {
  if (!scriptPath) return Promise.resolve({ status: 'unavailable', code: 'unavailable', error: `${label} unavailable: missing script path` })
  if (checkAvailable) {
    const customSpawn = spawnFn && spawnFn !== spawn
    if (requireWindows && platform !== 'win32' && !customSpawn) {
      return Promise.resolve({ status: 'unavailable', code: 'unavailable', error: `${label} unavailable on ${platform}` })
    }
    if (requireScriptExists && typeof exists === 'function' && !exists(scriptPath)) {
      return Promise.resolve({ status: 'unavailable', code: 'unavailable', error: `缺少 ${scriptPath}` })
    }
  }
  const limit = Math.max(minTimeoutMs, Number(timeoutMs) || 3000)
  return new Promise((resolve) => {
    let out = ''
    let stderr = ''
    let child = null
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try { child?.kill?.() } catch { /* 已退出 */ }
      resolve(value)
    }
    const timer = setTimeout(() => finish({
      status: 'timeout',
      code: 'timeout',
      error: timeoutMessage ? timeoutMessage(limit) : `${label} timeout after ${limit}ms`,
    }), limit)
    try {
      child = spawnFn(powershellExecutable(), powershellArgv(scriptPath, args), {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: false,
        ...spawnOptions,
      })
    } catch (err) {
      return finish({ status: 'unavailable', code: 'unavailable', error: errorMessage(err) })
    }
    const stdout = child?.stdout
    const stderrStream = child?.stderr
    if (typeof stdout?.setEncoding === 'function') stdout.setEncoding('utf8')
    if (typeof stderrStream?.setEncoding === 'function') stderrStream.setEncoding('utf8')
    stdout?.on?.('data', (d) => { out += decodeChunk(d) })
    stderrStream?.on?.('data', (d) => { stderr = (stderr + decodeChunk(d)).slice(-4000) })
    child?.on?.('error', (err) => finish({
      status: 'unavailable', code: 'unavailable', error: errorMessage(err),
    }))
    child?.on?.('close', (code) => {
      if (settled) return
      if (code !== 0 && !parseJsonOnNonZero) {
        return finish({
          status: 'error',
          code: 'exit',
          exitCode: code,
          stderr,
          error: exitMessage ? exitMessage(code, stderr) : `${label} exited with code ${code}`,
        })
      }
      try {
        const { line } = lastJsonLine(out)
        const value = JSON.parse(line)
        if (!value || typeof value !== 'object') {
          return finish({ status: 'error', code: 'non-object', exitCode: code, stderr, error: 'non-object response' })
        }
        finish({ status: 'ok', value })
      } catch (err) {
        if (code !== 0) {
          return finish({
            status: 'error',
            code: 'exit',
            exitCode: code,
            stderr,
            error: exitMessage ? exitMessage(code, stderr) : `${label} exited with code ${code}`,
          })
        }
        finish({
          status: 'error',
          code: 'bad-json',
          exitCode: code,
          stderr,
          error: `bad response: ${errorMessage(err)}`,
        })
      }
    })
  })
}

/**
 * 持有持久 PowerShell 子进程，按行 JSON 请求/响应。
 * 选项决定 ready 握手、坏响应语义、空闲退出与错误码，调用方只做结果映射。
 */
export function createPersistentSidecar({
  scriptPath,
  args = [],
  spawnFn = spawn,
  platform = process.platform,
  exists = existsSync,
  requireWindows = true,
  label = 'sidecar',
  readyRequired = true,
  readyTimeoutMs = 10000,
  idleMs = 120000,
  env = null,
  codes = {},
  killOnBadResponse = true,
  resolveBadResponse = null,
  normalizeResponse = (value) => value,
} = {}) {
  const c = {
    unavailable: codes.unavailable || 'sidecar_unavailable',
    timeout: codes.timeout || 'sidecar_timeout',
    exited: codes.exited || 'sidecar_exited',
    badResponse: codes.badResponse || 'sidecar_bad_response',
    failed: codes.failed || 'sidecar_failed',
  }
  const available = (requireWindows ? platform === 'win32' : true)
    && Boolean(scriptPath) && typeof exists === 'function' && exists(scriptPath)

  let child = null
  let buffer = ''
  let inflight = null
  let queue = []
  let idleTimer = null
  let stderrTail = ''
  let starting = null
  let startCtx = null
  let ready = !readyRequired
  let generation = 0

  const makeError = (message, code) => Object.assign(new Error(message), { code })

  const killProc = (proc) => {
    if (!proc) return
    try { proc.stdin?.end?.() } catch { /* ignore */ }
    try { proc?.kill?.() } catch { /* ignore */ }
  }

  const setProcRef = (proc, on) => {
    const method = on ? 'ref' : 'unref'
    try { if (typeof proc?.[method] === 'function') proc[method]() } catch { /* ignore */ }
    for (const stream of [proc?.stdin, proc?.stdout, proc?.stderr]) {
      try { if (typeof stream?.[method] === 'function') stream[method]() } catch { /* ignore */ }
    }
  }

  // 空闲时 unref 持久 sidecar/stdio，避免 dsh 0.3.0-rc.3+ 等宿主在回合结束后被 helper 挂住；
  // 有请求在启动/排队/在途时 ref，保证工具调用等待响应期间事件循环存活。
  const updateRef = () => {
    if (!child) return
    setProcRef(child, Boolean(startCtx || inflight || queue.length > 0 || !ready))
  }

  function settleStart(token, ok, err) {
    if (!token || token.settled) return
    token.settled = true
    if (token.timer) { clearTimeout(token.timer); token.timer = null }
    if (startCtx === token) startCtx = null
    if (starting === token.promise) starting = null
    if (ok) token.resolve(true)
    else token.reject(err || makeError(`${label} readiness failed`, c.unavailable))
    updateRef()
  }

  function rejectItem(item, err) {
    if (!item || item.done) return
    item.done = true
    if (item.timer) { clearTimeout(item.timer); item.timer = null }
    item.reject(err)
    updateRef()
  }

  function resolveItem(item, value) {
    if (!item || item.done) return
    item.done = true
    if (item.timer) { clearTimeout(item.timer); item.timer = null }
    item.resolve(value)
    updateRef()
  }

  function resetChild(reason, code = c.exited) {
    const message = reason || `${label} exited`
    const err = makeError(message, code)
    const activeStart = startCtx
    const activeChild = child
    generation++
    if (activeStart?.proc && activeStart.proc !== activeChild) killProc(activeStart.proc)
    if (activeChild) killProc(activeChild)
    if (activeStart) settleStart(activeStart, false, makeError(message, code))
    if (inflight) {
      const item = inflight
      inflight = null
      rejectItem(item, err)
    }
    for (const item of queue.splice(0)) rejectItem(item, err)
    child = null
    buffer = ''
    stderrTail = ''
    startCtx = null
    starting = null
    ready = !readyRequired
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null }
  }

  function armIdle() {
    if (idleTimer) clearTimeout(idleTimer)
    const gen = generation
    idleTimer = setTimeout(() => {
      idleTimer = null
      if (gen !== generation) return
      if (!inflight && queue.length === 0 && child && ready) {
        resetChild(`${label} idle exited`, c.exited)
      }
    }, idleMs)
    if (typeof idleTimer.unref === 'function') idleTimer.unref()
  }

  function onItemTimeout(item) {
    if (!item || item.done) return
    const err = makeError(`${label} timeout after ${item.timeoutMs}ms`, c.timeout)
    const queuedAt = queue.indexOf(item)
    if (queuedAt >= 0) {
      queue.splice(queuedAt, 1)
      rejectItem(item, err)
      if (!inflight && queue.length === 0 && child && ready) armIdle()
      return
    }
    if (inflight !== item) return
    inflight = null
    rejectItem(item, err)
    resetChild(`${label} timeout`, c.timeout)
    pump()
  }

  function startChild() {
    if (!available) return Promise.resolve(false)
    if (child && ready) return Promise.resolve(true)
    if (starting) return starting
    const gen = ++generation
    let resolveStart
    let rejectStart
    const promise = new Promise((resolve, reject) => { resolveStart = resolve; rejectStart = reject })
    const token = {
      gen, proc: null, timer: null, settled: false, promise,
      resolve: resolveStart, reject: rejectStart,
    }
    startCtx = token
    starting = promise
    const failStart = (message, code = c.unavailable) => {
      if (token.settled) return
      resetChild(message, code)
    }
    token.timer = readyRequired
      ? setTimeout(() => {
        if (token.settled || token.gen !== generation) return
        failStart(`${label} readiness timeout`, c.unavailable)
      }, readyTimeoutMs)
      : null
    if (typeof token.timer?.unref === 'function') token.timer.unref()
    let proc
    try {
      const spawnEnv = typeof env === 'function' ? env() : env
      proc = spawnFn(powershellExecutable(), powershellArgv(scriptPath, args), {
        shell: false,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
        ...(spawnEnv ? { env: { ...process.env, ...spawnEnv } } : {}),
      })
    } catch (err) {
      failStart(`${label} failed to start: ${errorMessage(err)}`, c.unavailable)
      return promise
    }
    token.proc = proc
    child = proc
    setProcRef(proc, true)
    buffer = ''
    stderrTail = ''
    ready = !readyRequired
    const stdout = proc.stdout
    const stderr = proc.stderr
    if (typeof stdout?.setEncoding === 'function') stdout.setEncoding('utf8')
    if (typeof stderr?.setEncoding === 'function') stderr.setEncoding('utf8')
    stdout?.on?.('data', (chunk) => {
      if (gen !== generation) return
      buffer += decodeChunk(chunk)
      let idx
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, idx).replace(/\r$/, '')
        buffer = buffer.slice(idx + 1)
        if (!line.trim()) continue
        let parsed
        try { parsed = JSON.parse(line) } catch {
          if (gen !== generation) return
          if (!ready) {
            resetChild(`${label} emitted non-JSON before ready: ${line.slice(0, 120)}`, c.unavailable)
            return
          }
          if (resolveBadResponse) {
            const item = inflight
            inflight = null
            if (item) resolveItem(item, resolveBadResponse(line, parsed))
            resetChild(`${label} emitted non-JSON response`, c.badResponse)
            pump()
            continue
          }
          const item = inflight
          if (item) {
            inflight = null
            rejectItem(item, makeError(`${label} returned non-JSON: ${line.slice(0, 160)}`, c.badResponse))
            if (killOnBadResponse) resetChild(`${label} emitted non-JSON response`, c.badResponse)
          }
          pump()
          continue
        }
        if (readyRequired && !ready) {
          if (parsed && parsed.ready === true) {
            ready = true
            const activeStart = startCtx
            if (activeStart) settleStart(activeStart, true)
          }
          continue
        }
        if (!inflight) continue
        const item = inflight
        inflight = null
        resolveItem(item, normalizeResponse(parsed))
        armIdle()
        pump()
      }
    })
    stderr?.on?.('data', (chunk) => {
      if (gen !== generation) return
      stderrTail = (stderrTail + decodeChunk(chunk)).slice(-800)
    })
    proc.on?.('error', (err) => {
      if (gen !== generation) return
      const detail = stderrTail ? `: ${stderrTail.slice(0, 300)}` : ''
      const message = `${label} failed to start${detail}${err?.message ? ` (${err.message})` : ''}`
      resetChild(message, c.unavailable)
    })
    proc.on?.('exit', (code, signal) => {
      if (gen !== generation) return
      const detail = stderrTail ? `: ${stderrTail.slice(0, 300)}` : ''
      resetChild(`${label} exited (code=${code ?? 'null'} signal=${signal ?? 'null'})${detail}`, c.exited)
    })
    if (!readyRequired) settleStart(token, true)
    return promise
  }

  function pump() {
    if (inflight || queue.length === 0) return
    startChild().then((ok) => {
      if (!ok || !child || !ready || inflight || queue.length === 0) {
        if (!inflight && queue.length === 0 && child && ready) armIdle()
        return
      }
      const item = queue.shift()
      if (!item || item.done) { pump(); return }
      inflight = item
      updateRef()
      if (!item.timer) {
        item.timer = setTimeout(() => onItemTimeout(item), item.timeoutMs)
      }
      try {
        child.stdin.write(`${JSON.stringify(item.req)}\n`)
      } catch (err) {
        inflight = null
        rejectItem(item, makeError(errorMessage(err), c.failed))
        pump()
      }
    }).catch(() => {
      // 启动失败已由 resetChild 结算队列；仅继续处理可能新入队的请求。
      pump()
    })
  }

  /** 仅启动并等待 ready（不发送业务请求）；用于把 Add-Type/进程启动成本与首个请求并行。 */
  function ensureReady() {
    if (!available) return Promise.resolve(false)
    if (child && ready) {
      if (!inflight && queue.length === 0) armIdle()
      return Promise.resolve(true)
    }
    return startChild().then(() => {
      if (child && ready && !inflight && queue.length === 0) armIdle()
      return true
    }, () => false)
  }

  function request(req, timeoutMs = 5000, opts = {}) {
    if (!available) return Promise.reject(makeError(`${label} unavailable`, c.unavailable))
    return new Promise((resolve, reject) => {
      const item = { req, resolve, reject, timeoutMs, timer: null, done: false }
      if (opts?.timeoutFromEnqueue === true) {
        item.timer = setTimeout(() => onItemTimeout(item), timeoutMs)
      }
      queue.push(item)
      updateRef()
      pump()
    })
  }

  function stop(reason = `${label} stopped`, code = c.exited) {
    resetChild(reason, code)
  }

  return {
    available,
    request,
    ensureReady,
    stop,
    isRunning: () => Boolean(child),
    isReady: () => Boolean(child && ready),
    reset: resetChild,
  }
}
