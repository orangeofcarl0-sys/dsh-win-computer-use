/**
 * driver.transport.mjs —— 传输层离线测试（fake spawn，无真实驱动）。
 * 覆盖：成功 JSON、非零退出、非 JSON、ENOENT、timeout、contract mismatch、
 * session ended、固定 argv、runOnce。
 */
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { createTransport, createMcpTransport, DriverCallError, contractMismatchOf, isSessionEndedText } from '../lib/driver/transport.js'

let failures = 0
const check = async (name, fn) => {
  try {
    await fn()
    console.log(`✅ ${name}`)
  } catch (err) {
    failures++
    console.log(`❌ ${name} — ${String(err.message).slice(0, 200)}`)
  }
}

function fakeChild({ out = '', err = '', code = 0, error = null, close = true } = {}) {
  const child = new EventEmitter()
  child.stdout = new EventEmitter()
  child.stderr = new EventEmitter()
  child.kill = () => { child.killed = true }
  setImmediate(() => {
    if (error) { child.emit('error', error); return }
    if (out) child.stdout.emit('data', out)
    if (err) child.stderr.emit('data', err)
    if (close) child.emit('close', code)
  })
  return child
}

function mcpChild({ init = true, onTool = null } = {}) {
  const child = new EventEmitter()
  child.stdout = new EventEmitter()
  child.stderr = new EventEmitter()
  child.stdout.setEncoding = () => {}
  child.stderr.setEncoding = () => {}
  child.writes = []
  child.killed = false
  const respond = (obj) => setImmediate(() => child.stdout.emit('data', JSON.stringify(obj) + '\n'))
  child.stdin = {
    write(line) {
      const msg = JSON.parse(line)
      child.writes.push(msg)
      if (msg.method === 'initialize') {
        if (init === true) {
          respond({ jsonrpc: '2.0', id: msg.id, result: { capabilities: { tools: {} }, instructions: 'stub' } })
        } else if (init === false) {
          setImmediate(() => child.emit('exit', 2, null))
        }
      } else if (msg.method === 'notifications/initialized') {
        // no-op
      } else if (msg.method === 'tools/call' && onTool) {
        onTool(msg, child, respond)
      }
    },
    end() {},
  }
  child.kill = () => { child.killed = true }
  return child
}

function cliFallbackSpy() {
  const calls = []
  return {
    calls,
    transport: {
      bin: 'fake-cli',
      timeoutMs: 1000,
      rawCall: async (tool, args) => { calls.push({ tool, args }); return { via: 'cli', tool } },
      runOnce: async (argv) => { calls.push({ runOnce: argv }); return { code: 0, stdout: 'cua-driver 0.23.2\n', stderr: '' } },
    },
  }
}

const noLog = () => undefined

const main = async () => {
  await check('T1 成功：解析 stdout JSON；显式 socket 时 CLI argv 带 --socket', async () => {
    const calls = []
    const t = createTransport({
      bin: 'fake-cua',
      spawnImpl: (bin, argv) => { calls.push({ bin, argv }); return fakeChild({ out: '{"ok":true}' }) },
      log: noLog,
    })
    const v = await t.rawCall('list_windows', { on_screen_only: true })
    assert.deepEqual(v, { ok: true })
    assert.equal(calls[0].bin, 'fake-cua')
    assert.deepEqual(calls[0].argv, ['call', 'list_windows', '{"on_screen_only":true}'])
    const sockCalls = []
    const t2 = createTransport({
      bin: 'fake-cua', socket: '\\\\.\\pipe\\canary-test',
      spawnImpl: (bin, argv) => { sockCalls.push({ bin, argv }); return fakeChild({ out: '{"ok":true}' }) },
      log: noLog,
    })
    await t2.rawCall('list_windows', {})
    assert.deepEqual(sockCalls[0].argv, ['call', '--socket', '\\\\.\\pipe\\canary-test', 'list_windows', '{}'])
  })

  await check('T2 非零退出 → kind=exit，消息含 stderr', async () => {
    const t = createTransport({
      spawnImpl: () => fakeChild({ code: 3, err: 'boom' }), log: noLog,
    })
    await assert.rejects(t.rawCall('click', {}), (e) => {
      assert.equal(e.kind, 'exit')
      assert.equal(e.exitCode, 3)
      assert.match(e.message, /boom/)
      return true
    })
  })

  await check('T2b 非零退出 + JSON → kind=structured，value 可供投递升级', async () => {
    const t = createTransport({
      spawnImpl: () => fakeChild({
        code: 1,
        out: '{"code":"background_unavailable","suggestion":"foreground"}',
      }),
      log: noLog,
    })
    await assert.rejects(t.rawCall('click', {}), (e) => {
      assert.equal(e.kind, 'structured')
      assert.equal(e.value.code, 'background_unavailable')
      return true
    })
  })

  await check('T3 非 JSON → kind=nonjson', async () => {
    const t = createTransport({
      spawnImpl: () => fakeChild({ out: 'not-json' }), log: noLog,
    })
    await assert.rejects(t.rawCall('click', {}), (e) => {
      assert.equal(e.kind, 'nonjson')
      assert.match(e.message, /返回非 JSON/)
      return true
    })
  })

  await check('T4 ENOENT → kind=spawn + 自救指引', async () => {
    const err = Object.assign(new Error('spawn cua-driver ENOENT'), { code: 'ENOENT' })
    const t = createTransport({ spawnImpl: () => fakeChild({ error: err }), log: noLog })
    await assert.rejects(t.rawCall('click', {}), (e) => {
      assert.equal(e.kind, 'spawn')
      assert.match(e.message, /CUA_DRIVER_BIN/)
      return true
    })
  })

  await check('T5 spawn 同步抛错 → kind=spawn', async () => {
    const t = createTransport({
      spawnImpl: () => { throw new Error('bad exec') }, log: noLog,
    })
    await assert.rejects(t.rawCall('click', {}), (e) => {
      assert.equal(e.kind, 'spawn')
      assert.match(e.message, /bad exec/)
      return true
    })
  })

  await check('T6 超时 → kind=timeout，并 kill 子进程', async () => {
    let child
    const t = createTransport({
      spawnImpl: () => { child = fakeChild({ close: false }); return child },
      timeoutMs: 30,
      log: noLog,
    })
    await assert.rejects(t.rawCall('click', {}), (e) => {
      assert.equal(e.kind, 'timeout')
      assert.match(e.message, /timeout after 30ms/)
      return true
    })
    assert.equal(child.killed, true)
  })

  await check('T6b per-call timeout 覆盖默认超时', async () => {
    let child
    const t = createTransport({
      spawnImpl: () => { child = fakeChild({ close: false }); return child },
      timeoutMs: 5000,
      log: noLog,
    })
    await assert.rejects(t.rawCall('move_cursor', {}, { timeoutMs: 20 }), (e) => {
      assert.equal(e.kind, 'timeout')
      assert.match(e.message, /timeout after 20ms/)
      return true
    })
    assert.equal(child.killed, true)
  })

  await check('T7 contract mismatch → kind=contract_mismatch + 同步升级指引', async () => {
    const t = createTransport({
      spawnImpl: () => fakeChild({
        code: 1,
        err: 'contract version 0.7.0 does not match SDK 0.8.0',
      }),
      log: noLog,
    })
    await assert.rejects(t.rawCall('click', {}), (e) => {
      assert.equal(e.kind, 'contract_mismatch')
      assert.deepEqual(e.contract, { daemonContract: '0.7.0', sdkContract: '0.8.0' })
      assert.match(e.message, /必须一起升级/)
      return true
    })
  })

  await check('T8 session ended → kind=session_ended', async () => {
    const t = createTransport({
      spawnImpl: () => fakeChild({
        code: 1,
        err: "session 'dsh-win-computer-use' has ended; call start_session to revive it",
      }),
      log: noLog,
    })
    await assert.rejects(t.rawCall('click', {}), (e) => {
      assert.equal(e.kind, 'session_ended')
      return true
    })
  })

  await check('T9 错误识别函数直接可用', () => {
    assert.deepEqual(contractMismatchOf('contract version 0.6.0 does not match SDK 0.8.0'),
      { daemonContract: '0.6.0', sdkContract: '0.8.0' })
    assert.equal(isSessionEndedText('please revive it'), true)
    assert.equal(isSessionEndedText('normal error'), false)
    assert.ok(new DriverCallError('x', { kind: 'exit' }) instanceof Error)
  })

  await check('T10 runOnce 返回 stdout/code，非零不抛', async () => {
    const t = createTransport({
      spawnImpl: () => fakeChild({ out: 'cua-driver 0.53.0\n', code: 1 }),
      log: noLog,
    })
    const r = await t.runOnce(['--version'])
    assert.equal(r.code, 1)
    assert.match(r.stdout, /0\.53\.0/)
  })

  await check('T11 runOnce 超时拒绝', async () => {
    const t = createTransport({
      spawnImpl: () => fakeChild({ close: false }),
      log: noLog,
    })
    await assert.rejects(t.runOnce(['--version'], { timeoutMs: 20 }), (e) => {
      assert.equal(e.kind, 'timeout')
      return true
    })
  })

  await check('T12 MCP 持久 transport：initialize + tools/call 复用单进程', async () => {
    const spawned = []
    const fb = cliFallbackSpy()
    const child = mcpChild({
      onTool: (msg, _c, respond) => respond({
        jsonrpc: '2.0', id: msg.id,
        result: { content: [{ type: 'text', text: 'ok' }], structuredContent: { ok: true, tool: msg.params.name } },
      }),
    })
    const t = createMcpTransport({
      bin: 'fake-cua', enabled: true, socket: '\\\\.\\pipe\\fake', spawnImpl: (bin, argv, opts) => {
        spawned.push({ bin, argv, opts }); return child
      }, log: noLog, fallback: fb.transport,
    })
    const v1 = await t.rawCall('list_windows', { a: 1 })
    const v2 = await t.rawCall('list_apps', {})
    assert.deepEqual(v1, { ok: true, tool: 'list_windows' })
    assert.deepEqual(v2, { ok: true, tool: 'list_apps' })
    assert.equal(spawned.length, 1)
    assert.deepEqual(spawned[0].argv, ['mcp', '--socket', '\\\\.\\pipe\\fake'])
    assert.equal(spawned[0].opts.shell, false)
    assert.equal(spawned[0].opts.windowsHide, true)
    assert.equal(child.writes.filter((m) => m.method === 'initialize').length, 1)
    assert.equal(child.writes.filter((m) => m.method === 'tools/call').length, 2)
    assert.equal(fb.calls.length, 0)
  })

  await check('T13 MCP 并发请求按 id 配对（PTC 并行解析）', async () => {
    const pending = []
    let bothReady
    const ready = new Promise((resolve) => { bothReady = resolve })
    const child = mcpChild({
      onTool: (msg, _c, respond) => {
        pending.push({ msg, respond })
        if (pending.length === 2) bothReady()
      },
    })
    const fb = cliFallbackSpy()
    const t = createMcpTransport({
      bin: 'fake-cua', enabled: true, spawnImpl: () => child, log: noLog, fallback: fb.transport,
    })
    const p1 = t.rawCall('list_apps', {})
    const p2 = t.rawCall('list_windows', {})
    await Promise.race([
      ready,
      new Promise((_, reject) => setTimeout(() => reject(new Error('two calls did not overlap')), 500)),
    ])
    for (const { msg, respond } of [...pending].reverse()) {
      respond({ jsonrpc: '2.0', id: msg.id, result: { structuredContent: { tool: msg.params.name } } })
    }
    const [a, b] = await Promise.all([p1, p2])
    assert.deepEqual(a, { tool: 'list_apps' })
    assert.deepEqual(b, { tool: 'list_windows' })

    // 0.87 MCP daemon 拒绝同一连接并发：serialize=true 时第二个请求排队，
    // 直到第一个响应后才发出；0.52 默认 serialize=false 保持上面的并发行为。
    const serialPending = []
    const serialChild = mcpChild({
      onTool: (msg, _c, respond) => serialPending.push({ msg, respond }),
    })
    const ts = createMcpTransport({
      bin: 'fake-cua', enabled: true, serialize: true, spawnImpl: () => serialChild, log: noLog, fallback: fb.transport,
    })
    const sp1 = ts.rawCall('list_apps', {})
    const sp2 = ts.rawCall('list_windows', {})
    await new Promise((resolve) => setTimeout(resolve, 30))
    assert.equal(serialPending.length, 1)
    assert.equal(serialPending[0].msg.params.name, 'list_apps')
    const first = serialPending.shift()
    first.respond({ jsonrpc: '2.0', id: first.msg.id, result: { structuredContent: { tool: 'list_apps' } } })
    await sp1
    for (let i = 0; i < 40 && serialPending.length === 0; i++) await new Promise((resolve) => setTimeout(resolve, 10))
    assert.equal(serialPending.length, 1)
    assert.equal(serialPending[0].msg.params.name, 'list_windows')
    const second = serialPending.shift()
    second.respond({ jsonrpc: '2.0', id: second.msg.id, result: { structuredContent: { tool: 'list_windows' } } })
    assert.deepEqual(await sp2, { tool: 'list_windows' })

    // serialize=true 的 preSendGuard 必须在队列轮到请求且 child ready 后才运行；
    // 排队期间拒绝不写 stdin、不触发 onSendStart/onSendEnd，队列仍可继续处理后续请求。
    const guardEvents = []
    const guardPending = []
    const guardChild = mcpChild({
      onTool: (msg, _c, respond) => guardPending.push({ msg, respond }),
    })
    const tg = createMcpTransport({
      bin: 'fake-cua', enabled: true, serialize: true, spawnImpl: () => guardChild, log: noLog, fallback: fb.transport,
    })
    const waitForPending = async () => {
      for (let i = 0; i < 60 && guardPending.length === 0; i++) await new Promise((resolve) => setTimeout(resolve, 10))
    }
    let bGuardRan = false
    const pA = tg.rawCall('list_apps', {}, {
      onSendStart: () => guardEvents.push('a:start'),
      onSendEnd: () => guardEvents.push('a:end'),
    })
    const pB = tg.rawCall('list_windows', {}, {
      preSendGuard: async () => {
        bGuardRan = true
        guardEvents.push('b:guard')
        return { ok: false, value: { ok: false, effect: 'refused', code: 'USER_ACTIVE', reason: 'user active', message: 'user active', delivered: false } }
      },
      onSendStart: () => guardEvents.push('b:start'),
      onSendEnd: () => guardEvents.push('b:end'),
    })
    await waitForPending()
    assert.equal(guardPending.length, 1)
    assert.equal(bGuardRan, false, 'queued guard must not run before queue turn')
    assert.deepEqual(guardEvents, ['a:start'])
    const aReq = guardPending.shift()
    aReq.respond({ jsonrpc: '2.0', id: aReq.msg.id, result: { structuredContent: { tool: 'list_apps' } } })
    assert.deepEqual(await pA, { tool: 'list_apps' })
    await assert.rejects(pB, (e) => {
      assert.equal(e.kind, 'pre_send_rejected')
      assert.equal(e.value?.code, 'USER_ACTIVE')
      return true
    })
    assert.equal(bGuardRan, true)
    assert.deepEqual(guardEvents, ['a:start', 'a:end', 'b:guard'])
    assert.equal(guardChild.writes.filter((m) => m.method === 'tools/call').length, 1)

    const pC = tg.rawCall('list_windows', {}, {
      onSendStart: () => guardEvents.push('c:start'),
      onSendEnd: () => guardEvents.push('c:end'),
    })
    await waitForPending()
    assert.equal(guardPending.length, 1)
    assert.equal(guardPending[0].msg.params.name, 'list_windows')
    const cReq = guardPending.shift()
    cReq.respond({ jsonrpc: '2.0', id: cReq.msg.id, result: { structuredContent: { tool: 'list_windows' } } })
    assert.deepEqual(await pC, { tool: 'list_windows' })
    assert.deepEqual(guardEvents, ['a:start', 'a:end', 'b:guard', 'c:start', 'c:end'])
    assert.equal(guardChild.writes.filter((m) => m.method === 'tools/call').length, 2)

    const pD = tg.rawCall('list_windows', {}, {
      preSendGuard: async () => { throw new Error('probe down') },
      onSendStart: () => guardEvents.push('d:start'),
      onSendEnd: () => guardEvents.push('d:end'),
    })
    await assert.rejects(pD, (e) => {
      assert.equal(e.kind, 'pre_send_rejected')
      assert.equal(e.value?.code, 'ACTIVITY_UNAVAILABLE')
      return true
    })
    assert.equal(guardChild.writes.filter((m) => m.method === 'tools/call').length, 2)
    assert.deepEqual(guardEvents, ['a:start', 'a:end', 'b:guard', 'c:start', 'c:end'])

    // 非 serialize 并发路径同样经过 guard；拒绝不影响另一个在途请求。
    {
      const np = []
      const nc = mcpChild({ onTool: (msg, _c, respond) => np.push({ msg, respond }) })
      const tn = createMcpTransport({ bin: 'fake-cua', enabled: true, spawnImpl: () => nc, log: noLog, fallback: fb.transport })
      const okP = tn.rawCall('list_apps', {})
      const rejP = tn.rawCall('list_windows', {}, { preSendGuard: async () => ({ ok: false, value: { ok: false, effect: 'refused', code: 'USER_ACTIVE', reason: 'user active', delivered: false } }) })
      await assert.rejects(rejP, (e) => e.kind === 'pre_send_rejected')
      for (let i = 0; i < 60 && np.length === 0; i++) await new Promise((resolve) => setTimeout(resolve, 10))
      assert.equal(np.length, 1)
      assert.equal(np[0].msg.params.name, 'list_apps')
      const r = np.shift()
      r.respond({ jsonrpc: '2.0', id: r.msg.id, result: { structuredContent: { tool: 'list_apps' } } })
      assert.deepEqual(await okP, { tool: 'list_apps' })
      assert.equal(nc.writes.filter((m) => m.method === 'tools/call').length, 1)
      tn.stop('test done')
    }
  })

  await check('T14 MCP isError → structured 拒绝保留 value', async () => {
    const fb = cliFallbackSpy()
    const child = mcpChild({
      onTool: (msg, _c, respond) => respond({
        jsonrpc: '2.0', id: msg.id,
        result: {
          isError: true,
          content: [{ type: 'text', text: 'background unavailable' }],
          structuredContent: { code: 'background_unavailable', suggestion: 'foreground' },
        },
      }),
    })
    const t = createMcpTransport({
      bin: 'fake-cua', enabled: true, spawnImpl: () => child, log: noLog, fallback: fb.transport,
    })
    await assert.rejects(t.rawCall('click', {}), (e) => {
      assert.equal(e.kind, 'structured')
      assert.equal(e.value.code, 'background_unavailable')
      return true
    })
  })

  await check('T15 MCP 初始化失败 → 自动回退 CLI 并记住（不重复 spawn）', async () => {
    const spawned = []
    const fb = cliFallbackSpy()
    const t = createMcpTransport({
      bin: 'fake-cua', enabled: true, spawnImpl: (bin, argv) => {
        spawned.push({ bin, argv }); return mcpChild({ init: false })
      }, log: noLog, fallback: fb.transport, startTimeoutMs: 1000,
    })
    const v1 = await t.rawCall('list_windows', {})
    const v2 = await t.rawCall('list_windows', { second: true })
    assert.deepEqual(v1, { via: 'cli', tool: 'list_windows' })
    assert.deepEqual(v2, { via: 'cli', tool: 'list_windows' })
    assert.equal(spawned.length, 1)
    assert.equal(fb.calls.filter((c) => c.tool === 'list_windows').length, 2)
  })

  await check('T16 MCP 请求超时 → kind=timeout 并清理子进程；soft timeout 不清理', async () => {
    const fb = cliFallbackSpy()
    let childRef = null
    const child = mcpChild({ onTool: () => { /* 不响应 */ } })
    childRef = child
    const t = createMcpTransport({
      bin: 'fake-cua', enabled: true, spawnImpl: () => child, log: noLog, fallback: fb.transport,
    })
    let timeoutStarts = 0
    let timeoutEnds = 0
    await assert.rejects(t.rawCall('click', {}, {
      timeoutMs: 20,
      onSendStart: () => { timeoutStarts++ },
      onSendEnd: () => { timeoutEnds++ },
    }), (e) => {
      assert.equal(e.kind, 'timeout')
      return true
    })
    assert.equal(timeoutStarts, 1)
    assert.equal(timeoutEnds, 1)
    assert.equal(childRef.killed, true)
    assert.equal(t.isRunning(), false)
    // 信息性只读探测（如 check_permissions）：noResetOnTimeout 只放弃本次等待，保留 MCP 子进程/队列。
    const softChild = mcpChild({ onTool: () => { /* 不响应 */ } })
    const t2 = createMcpTransport({
      bin: 'fake-cua', enabled: true, spawnImpl: () => softChild, log: noLog, fallback: fb.transport,
    })
    await assert.rejects(t2.rawCall('check_permissions', {}, { timeoutMs: 20, noResetOnTimeout: true }), (e) => {
      assert.equal(e.kind, 'timeout')
      return true
    })
    assert.equal(softChild.killed, false)
    assert.equal(t2.isRunning(), true)
    t2.stop('test done')

    // T16c: serialize=true（0.79+ 单队列 daemon）下软超时也必须重置 child，且排队请求由队首重启 child。
    let spawns = 0
    const slowChild = mcpChild({ onTool: () => { /* 不响应，模拟慢 check_permissions */ } })
    const fastChild = mcpChild({
      onTool: (msg, _child, respond) => respond({
        jsonrpc: '2.0', id: msg.id,
        result: { content: [{ type: 'text', text: '{"ok":true,"recovered":true}' }] },
      }),
    })
    const t3 = createMcpTransport({
      bin: 'fake-cua', enabled: true, serialize: true, log: noLog, fallback: fb.transport,
      spawnImpl: () => (++spawns === 1 ? slowChild : fastChild),
    })
    let queuedGuardSaw = null
    const slowP = t3.rawCall('check_permissions', {}, { timeoutMs: 20, noResetOnTimeout: true })
    const queuedP = t3.rawCall('list_windows', {}, {
      preSendGuard: async () => {
        queuedGuardSaw = {
          killed: slowChild.killed,
          init: fastChild.writes.filter((m) => m.method === 'initialize').length,
          calls: fastChild.writes.filter((m) => m.method === 'tools/call').length,
        }
        return { ok: true }
      },
    })
    await assert.rejects(slowP, (e) => { assert.equal(e.kind, 'timeout'); return true })
    assert.equal(slowChild.killed, true)
    const recovered = await queuedP
    assert.equal(recovered?.ok, true)
    assert.equal(recovered?.recovered, true)
    assert.equal(spawns, 2)
    assert.deepEqual(queuedGuardSaw, { killed: true, init: 1, calls: 0 })
    t3.stop('test done')
  })

  await check('T17 MCP runOnce 委托 CLI / stop 后可按需重启', async () => {
    const fb = cliFallbackSpy()
    let spawns = 0
    const t = createMcpTransport({
      bin: 'fake-cua', enabled: true, spawnImpl: () => {
        spawns++
        return mcpChild({ onTool: (msg, _c, respond) => respond({ jsonrpc: '2.0', id: msg.id, result: { structuredContent: { ok: true } } }) })
      }, log: noLog, fallback: fb.transport,
    })
    const ver = await t.runOnce(['--version'])
    assert.match(ver.stdout, /0\.23\.2/)
    await t.rawCall('list_windows', {})
    t.stop()
    await t.rawCall('list_windows', {})
    assert.equal(spawns, 2)
  })

  await check('T18 MCP 握手期间 stop：pending 快速拒绝不 fallback，旧 timer 不影响新 child', async () => {
    const fb = cliFallbackSpy()
    const children = []
    let spawns = 0
    const t = createMcpTransport({
      bin: 'fake-cua', enabled: true, startTimeoutMs: 60,
      spawnImpl: () => {
        const idx = spawns++
        const child = idx === 0
          ? mcpChild({ init: 'never' })
          : mcpChild({ onTool: (msg, _c, respond) => respond({ jsonrpc: '2.0', id: msg.id, result: { structuredContent: { ok: true, tool: msg.params.name } } }) })
        children.push(child)
        return child
      },
      log: noLog, fallback: fb.transport,
    })
    const pending = t.rawCall('list_windows', {}).catch((e) => e)
    t.stop('manual stop')
    const err = await pending
    assert.equal(err?.stopped, true)
    assert.equal(fb.calls.length, 0)
    const r2 = await t.rawCall('list_windows', {})
    assert.deepEqual(r2, { ok: true, tool: 'list_windows' })
    await new Promise((resolve) => setTimeout(resolve, 120))
    assert.equal(spawns, 2)
    assert.equal(children[0].killed, true)
    assert.equal(children[1].killed, false)
    assert.equal(t.isRunning(), true)
    assert.equal(t.mode, 'mcp')
  })

  await check('T19 MCP readiness timeout 仍回退 CLI 并记住', async () => {
    const fb = cliFallbackSpy()
    const spawned = []
    const t = createMcpTransport({
      bin: 'fake-cua', enabled: true, startTimeoutMs: 40,
      spawnImpl: (bin, argv) => {
        spawned.push({ bin, argv })
        return mcpChild({ init: 'never' })
      },
      log: noLog, fallback: fb.transport,
    })
    const v1 = await t.rawCall('list_windows', {})
    const v2 = await t.rawCall('list_apps', {})
    assert.deepEqual(v1, { via: 'cli', tool: 'list_windows' })
    assert.deepEqual(v2, { via: 'cli', tool: 'list_apps' })
    assert.equal(spawned.length, 1)
    assert.equal(t.mode, 'cli-fallback')
  })

  console.log(`\n结果：${failures ? `❌ ${failures} 项失败` : '✅ 全部通过'}`)
  process.exit(failures ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
