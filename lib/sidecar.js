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
  let ready = !readyRequired
  let generation = 0

  const makeError = (message, code) => Object.assign(new Error(message), { code })

  function resetChild(reason, code = c.exited) {
    const err = makeError(reason || `${label} exited`, code)
    if (inflight) {
      clearTimeout(inflight.timer)
      inflight.reject(err)
      inflight = null
    }
    for (const item of queue.splice(0)) item.reject(makeError(reason || `${label} exited`, code))
    child = null
    buffer = ''
    starting = null
    ready = !readyRequired
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null }
  }

  function armIdle() {
    if (idleTimer) clearTimeout(idleTimer)
    idleTimer = setTimeout(() => {
      idleTimer = null
      if (!inflight && queue.length === 0 && child) {
        try { child.stdin?.end?.() } catch { /* ignore */ }
        try { child.kill?.() } catch { /* ignore */ }
        resetChild(`${label} idle exited`, c.exited)
      }
    }, idleMs)
    if (typeof idleTimer.unref === 'function') idleTimer.unref()
  }

  function startChild() {
    if (!available) return Promise.resolve(false)
    if (child && ready) return Promise.resolve(true)
    if (starting) return starting
    starting = new Promise((resolve, reject) => {
      let settled = false
      let proc = null
      const gen = ++generation
      const finishReady = (ok, err) => {
        if (settled) return
        settled = true
        clearTimeout(readyTimer)
        starting = null
        if (ok) resolve(true)
        else reject(err || makeError(`${label} readiness failed`, c.unavailable))
      }
      const readyTimer = readyRequired
        ? setTimeout(() => {
          try { proc?.kill?.() } catch { /* ignore */ }
          resetChild(`${label} readiness timeout`, c.unavailable)
          finishReady(false, makeError(`${label} readiness timeout`, c.unavailable))
        }, readyTimeoutMs)
        : null
      if (typeof readyTimer?.unref === 'function') readyTimer.unref()
      try {
        const spawnEnv = typeof env === 'function' ? env() : env
        proc = spawnFn(powershellExecutable(), powershellArgv(scriptPath, args), {
          shell: false,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe'],
          ...(spawnEnv ? { env: { ...process.env, ...spawnEnv } } : {}),
        })
      } catch (err) {
        finishReady(false, makeError(`${label} failed to start: ${errorMessage(err)}`, c.unavailable))
        return
      }
      child = proc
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
              finishReady(false, makeError(`${label} emitted non-JSON before ready: ${line.slice(0, 120)}`, c.unavailable))
              continue
            }
            if (resolveBadResponse) {
              const item = inflight
              if (item) {
                inflight = null
                clearTimeout(item.timer)
                item.resolve(resolveBadResponse(line, parsed))
              }
              try { proc.kill?.() } catch { /* ignore */ }
              resetChild(`${label} emitted non-JSON response`, c.badResponse)
              pump()
              continue
            }
            const item = inflight
            if (item) {
              inflight = null
              clearTimeout(item.timer)
              item.reject(makeError(`${label} returned non-JSON: ${line.slice(0, 160)}`, c.badResponse))
              if (killOnBadResponse) {
                try { proc.kill?.() } catch { /* ignore */ }
                resetChild(`${label} emitted non-JSON response`, c.badResponse)
              }
            }
            pump()
            continue
          }
          if (readyRequired && !ready) {
            if (parsed && parsed.ready === true) {
              ready = true
              finishReady(true)
            }
            continue
          }
          if (!inflight) continue
          const item = inflight
          inflight = null
          clearTimeout(item.timer)
          item.resolve(normalizeResponse(parsed))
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
        finishReady(false, makeError(message, c.unavailable))
      })
      proc.on?.('exit', (code, signal) => {
        if (gen !== generation) return
        const detail = stderrTail ? `: ${stderrTail.slice(0, 300)}` : ''
        const message = `${label} exited (code=${code ?? 'null'})${detail}`
        resetChild(`${label} exited (code=${code ?? 'null'} signal=${signal ?? 'null'})${detail}`, c.exited)
        finishReady(false, makeError(`${label} exited (code=${code ?? 'null'})`, c.exited))
      })
      if (!readyRequired) finishReady(true)
    })
    return starting
  }

  function pump() {
    if (inflight || queue.length === 0) return
    startChild().then((ok) => {
      if (!ok || !child || !ready || inflight || queue.length === 0) return
      const item = queue.shift()
      inflight = item
      const gen = generation
      const proc = child
      item.timer = setTimeout(() => {
        if (inflight !== item || gen !== generation || child !== proc) return
        inflight = null
        item.reject(makeError(`${label} timeout after ${item.timeoutMs}ms`, c.timeout))
        try { child.stdin?.end?.() } catch { /* ignore */ }
        try { child.kill?.() } catch { /* ignore */ }
        resetChild(`${label} timeout`, c.timeout)
        pump()
      }, item.timeoutMs)
      try {
        child.stdin.write(`${JSON.stringify(item.req)}\n`)
      } catch (err) {
        clearTimeout(item.timer)
        inflight = null
        item.reject(makeError(errorMessage(err), c.failed))
        pump()
      }
    }).catch((err) => {
      const item = queue.shift()
      if (item) item.reject(err)
      pump()
    })
  }

  function request(req, timeoutMs = 5000) {
    if (!available) return Promise.reject(makeError(`${label} unavailable`, c.unavailable))
    return new Promise((resolve, reject) => {
      queue.push({ req, resolve, reject, timeoutMs, timer: null })
      pump()
    })
  }

  function stop(reason = `${label} stopped`, code = c.exited) {
    if (child) {
      try { child.stdin?.end?.() } catch { /* ignore */ }
      try { child.kill?.() } catch { /* ignore */ }
    }
    resetChild(reason, code)
  }

  return {
    available,
    request,
    stop,
    isRunning: () => Boolean(child),
    isReady: () => Boolean(child && ready),
    reset: resetChild,
  }
}
