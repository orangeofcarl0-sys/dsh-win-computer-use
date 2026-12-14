/**
 * sidecar 统一进程边界专项测试。
 * 不启动真实 PowerShell：用 EventEmitter fake child 验证 one-shot 与 persistent 契约。
 */
import { EventEmitter } from 'node:events'
import { runSidecarJson, createPersistentSidecar, powershellArgv } from '../lib/sidecar.js'
import { makeChecks } from './lib/harness.mjs'

const { check, state } = makeChecks()

function childFrom({ stdout = '', stderr = '', code = 0, silent = false, ready = false, onWrite = null } = {}) {
  const child = new EventEmitter()
  child.stdout = new EventEmitter()
  child.stderr = new EventEmitter()
  child.stdout.setEncoding = () => {}
  child.stderr.setEncoding = () => {}
  child.stdin = {
    write(line) {
      if (onWrite) onWrite(line, child)
    },
    end() {},
  }
  child.kill = () => {}
  if (!silent) {
    setImmediate(() => {
      if (ready) child.stdout.emit('data', '{"ready":true}\n')
      if (stdout) child.stdout.emit('data', stdout)
      if (stderr) child.stderr.emit('data', stderr)
      child.emit('close', code)
    })
  }
  return child
}

{
  const calls = []
  const res = await runSidecarJson({
    scriptPath: 'x.ps1', exists: () => true, args: ['-A', '1'], timeoutMs: 1000,
    spawnFn: (cmd, argv, opts) => {
      calls.push({ cmd, argv, opts })
      return childFrom({ stdout: 'noise\n{"ok":true,"label":"中文"}\n' })
    },
  })
  check('S1 one-shot 取最后一行 JSON + 固定 argv/shell:false',
    res.status === 'ok' && res.value.ok === true
      && calls[0].argv[0] === '-NoProfile' && calls[0].argv.includes('-File')
      && calls[0].opts.shell === false && calls[0].opts.windowsHide === true,
    JSON.stringify({ res, argv: calls[0]?.argv }))
  check('S2 UTF-8 多字节响应不损坏', res.value?.label === '中文', JSON.stringify(res.value))
}

{
  const prev = process.env.DSH_POWERSHELL
  process.env.DSH_POWERSHELL = 'C:\\custom\\pwsh.exe'
  let seen = ''
  try {
    await runSidecarJson({
      scriptPath: 'x.ps1', exists: () => true,
      spawnFn: (cmd) => { seen = cmd; return childFrom({ stdout: '{"ok":true}\n' }) },
    })
  } finally {
    if (prev === undefined) delete process.env.DSH_POWERSHELL
    else process.env.DSH_POWERSHELL = prev
  }
  check('S3 DSH_POWERSHELL 透传', seen === 'C:\\custom\\pwsh.exe', seen)
}

check('S4 powershellArgv 顺序稳定',
  JSON.stringify(powershellArgv('s.ps1', ['-X', '1'])) === JSON.stringify(
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', 's.ps1', '-X', '1']))

{
  const res = await runSidecarJson({
    scriptPath: 'x.ps1', exists: () => true, timeoutMs: 30, minTimeoutMs: 1,
    spawnFn: () => childFrom({ silent: true }),
  })
  check('S5 超时 → timeout', res.status === 'timeout' && res.code === 'timeout', JSON.stringify(res))
}
{
  const res = await runSidecarJson({
    scriptPath: 'x.ps1', exists: () => true, spawnFn: () => childFrom({ code: 2 }),
  })
  check('S6 非零退出 → error/exit', res.status === 'error' && res.code === 'exit' && res.exitCode === 2, JSON.stringify(res))
}
{
  const res = await runSidecarJson({
    scriptPath: 'x.ps1', exists: () => true, spawnFn: () => childFrom({ stdout: 'not-json\n' }),
  })
  check('S7 坏 JSON → error/bad-json', res.status === 'error' && res.code === 'bad-json', JSON.stringify(res))
}
{
  const res = await runSidecarJson({
    scriptPath: 'x.ps1', exists: () => true, spawnFn: () => childFrom({ stdout: 'null\n' }),
  })
  check('S8 非对象 → error/non-object', res.status === 'error' && res.code === 'non-object', JSON.stringify(res))
}
{
  const res = await runSidecarJson({
    scriptPath: 'x.ps1', platform: 'win32', exists: () => false,
  })
  check('S9 缺脚本 → unavailable', res.status === 'unavailable', JSON.stringify(res))
  const thrown = await runSidecarJson({
    scriptPath: 'x.ps1', exists: () => true, spawnFn: () => { throw new Error('no spawn') },
  })
  check('S10 spawn 抛错 → unavailable', thrown.status === 'unavailable' && /no spawn/.test(thrown.error || ''), JSON.stringify(thrown))
  const linux = await runSidecarJson({ scriptPath: 'x.ps1', exists: () => true, platform: 'linux', exists: () => true })
  check('S11 非 Windows 默认 → unavailable', linux.status === 'unavailable', JSON.stringify(linux))
}
{
  const res = await runSidecarJson({
    scriptPath: 'x.ps1', exists: () => true, parseJsonOnNonZero: true,
    spawnFn: () => childFrom({ stdout: '{"ok":true}\n', code: 3 }),
  })
  check('S12 parseJsonOnNonZero 仍解析有效 JSON', res.status === 'ok' && res.value.ok === true, JSON.stringify(res))
}

// ── persistent sidecar ─────────────────────────────────────────────
{
  const calls = []
  let writes = []
  const s = createPersistentSidecar({
    scriptPath: 'p.ps1', exists: () => true, platform: 'win32', label: 'test helper', readyRequired: true, readyTimeoutMs: 200,
    codes: { unavailable: 't_unavailable', timeout: 't_timeout', exited: 't_exited', badResponse: 't_bad', failed: 't_failed' },
    spawnFn: (cmd, argv, opts) => {
      calls.push({ cmd, argv, opts })
      const child = childFrom({
        onWrite: (line, c) => {
          writes.push(JSON.parse(line))
          const req = JSON.parse(line)
          setImmediate(() => c.stdout.emit('data', JSON.stringify({ ok: true, cmd: req.cmd }) + '\n'))
          if (req.cmd === 'idle') setTimeout(() => {
            try { c.stdin.end() } catch { /* ignore */ }
          }, 0)
          child.emit('idle-check', req)
        },
      })
      setImmediate(() => child.stdout.emit('data', '{"ready":true}\n'))
      return child
    },
  })
  const first = await s.request({ cmd: 'probe', n: 1 }, 1000)
  check('S13 persistent ready + 请求/响应', first.ok === true && first.cmd === 'probe'
    && calls[0].argv.includes('-File') && s.isReady() === true, JSON.stringify({ first, argv: calls[0]?.argv }))
  await s.stop()
  check('S14 persistent stop 清理状态', s.isRunning() === false && s.isReady() === false)
}

{
  let spawns = 0
  const s = createPersistentSidecar({
    scriptPath: 'p.ps1', exists: () => true, platform: 'win32', label: 'idle helper', readyRequired: false, idleMs: 20,
    codes: { unavailable: 't_unavailable', timeout: 't_timeout', exited: 't_exited', badResponse: 't_bad', failed: 't_failed' },
    spawnFn: () => {
      spawns++
      return childFrom({
        onWrite: (line, c) => {
          const req = JSON.parse(line)
          setImmediate(() => c.stdout.emit('data', JSON.stringify({ ok: true, n: req.n }) + '\n'))
        },
      })
    },
  })
  const a = await s.request({ n: 1 }, 1000)
  await new Promise((r) => setTimeout(r, 60))
  const afterIdle = s.isRunning()
  const b = await s.request({ n: 2 }, 1000)
  check('S15 persistent 空闲退出后冷启动', a.n === 1 && afterIdle === false && b.n === 2 && spawns === 2,
    `afterIdle=${afterIdle} spawns=${spawns}`)
  await s.stop()
}

{
  let spawns = 0
  const s = createPersistentSidecar({
    scriptPath: 'p.ps1', exists: () => true, platform: 'win32', label: 'timeout helper', readyRequired: false,
    codes: { unavailable: 't_unavailable', timeout: 't_timeout', exited: 't_exited', badResponse: 't_bad', failed: 't_failed' },
    spawnFn: () => {
      spawns++
      return childFrom({ silent: true })
    },
  })
  let err = null
  try { await s.request({ n: 1 }, 30) } catch (e) { err = e }
  check('S16 persistent 请求超时 → 错误码', err && err.code === 't_timeout', String(err?.code))
  await s.stop()
}

{
  const s = createPersistentSidecar({
    scriptPath: 'p.ps1', exists: () => true, platform: 'win32', label: 'bad helper', readyRequired: false,
    codes: { unavailable: 't_unavailable', timeout: 't_timeout', exited: 't_exited', badResponse: 't_bad', failed: 't_failed' },
    resolveBadResponse: () => ({ ok: false, code: 't_bad', error: 'custom bad' }),
    spawnFn: () => childFrom({
      onWrite: (_line, c) => setImmediate(() => c.stdout.emit('data', 'not-json\n')),
    }),
  })
  const r = await s.request({ cmd: 'x' }, 500)
  check('S17 persistent 坏响应 hook 立即返回', r.ok === false && r.code === 't_bad', JSON.stringify(r))
  await s.stop()
}

console.log(`\n结果：${state.failures ? `❌ ${state.failures} 项失败` : '✅ 全部通过'}`)
if (state.failures) process.exitCode = 1
