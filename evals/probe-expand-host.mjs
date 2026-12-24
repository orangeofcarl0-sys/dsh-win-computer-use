/**
 * probe-expand-host.mjs —— dsh 0.3 真实宿主 mock-provider 集成探针（不进入 npm 包）。
 *
 * 模式：
 *   restart  headless 展开一轮 → 进程退出 → --session-id 恢复；检查 Session.toolHistory() 投影
 *   fork     临时 Web profile 展开一轮 → session/fork → 子会话请求；检查 fork 后投影
 *   ptc      临时 Web profile（ptcBridge:on + expand）→ PTC rollout run_code 下一步 SDK 绑定
 *   rc3      dsh 0.3.0-rc.3+：Chat 预设仅 web_search/web_fetch；官方 provider 默认开启 status 冲突提示；ui-cua.enabled:false 后无提示且 hybrid/标准面可用
 *   task     computer_task 真实 subagents.startActivation 委派与 dsh 0.4 alpha 最终文本 JSON 解析
 *
 * 仅使用临时 DSH_HOME/profile、当前工作树 junction 与本地 127.0.0.1 mock provider；
 * 不读取真实凭据、不触碰 ~/.dsh、不访问外网；临时目录/进程在 finally 清理。
 *
 * 用法：node evals/probe-expand-host.mjs --mode restart|fork|ptc|rc3|task|downgrade [--dsh-bin <path>]
 * 退出：0 PASS，1 FAIL，2 ENV/BLOCKED。
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  DEFAULT_DSH_BIN, REPO_ROOT, closeChild, createTempHost, dshVersion, pathForYaml,
  readJsonl, runHeadless, sessionEvents, startMockModelServer, startWebHost,
  toolNamesFromEvents, waitSessionIdle, randomUUID,
} from './lib/host-probe.mjs'

const args = process.argv.slice(2)
const val = (name, dflt = '') => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : dflt
}
const MODE = val('mode', 'restart')
const DSH_BIN = val('dsh-bin', DEFAULT_DSH_BIN)
const VERSION = dshVersion(DSH_BIN)

const checks = []
const check = (name, ok, detail) => {
  const rec = { name, ok: Boolean(ok), detail: detail === undefined ? '' : String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 1200) }
  checks.push(rec)
  console.log(`${rec.ok ? 'PASS' : 'FAIL'} ${name}${rec.detail ? ` — ${rec.detail}` : ''}`)
}
const note = (name, detail) => {
  const rec = { name, ok: null, detail: detail === undefined ? '' : String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 1200) }
  checks.push(rec)
  console.log(`NOTE ${name}${rec.detail ? ` — ${rec.detail}` : ''}`)
}

function summarizeHistory(rec) {
  const h = rec?.history
  if (!h) return null
  if (h.error) return { error: h.error }
  return {
    toolCount: h.toolCount,
    hasComputerDo: (h.toolNames || []).includes('computer_do'),
    hasScreenObserve: (h.toolNames || []).includes('screen_observe'),
    hasScreenZoomInTools: (h.toolNames || []).includes('screen_zoom'),
    updates: (h.updates || []).map((u) => ({ messageId: u.messageId, additions: u.additions })),
  }
}

function historyAdditionNames(records) {
  const out = new Set()
  for (const rec of records) {
    const h = rec?.history || rec
    for (const u of h?.updates || []) for (const a of u.additions || []) out.add(a)
  }
  return [...out]
}

const isAgentRequest = (body) => Array.isArray(body?.tools) && body.tools.length > 0
function resultTextFromEvents(events) {
  const parts = []
  for (const e of events || []) {
    if ((e.type === 'text' || e.type === 'final') && typeof e.text === 'string') parts.push(e.text)
    if (e.type === 'tool_result' && typeof e.result === 'string') parts.push(e.result)
    if (e.type === 'tool_result' && e.data?.message?.content) {
      for (const b of e.data.message.content) if (b.type === 'text') parts.push(b.text)
    }
  }
  return parts.join('\n')
}
function toolResultsFromEvents(events) {
  return (events || []).filter((e) => e.type === 'tool_result' || e.type === 'tool/result').map((e) => {
    const blocks = e.data?.message?.content || []
    const text = e.result ?? e.text
      ?? blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n')
    return {
      isError: e.isError ?? e.status === 'error' ?? Boolean(e.data?.error),
      text: String(text || '').slice(0, 600),
    }
  })
}
function webEventText(events) {
  const parts = []
  for (const e of events || []) {
    if (e.type === 'assistant/message') {
      const blocks = e.data?.message?.content || []
      for (const b of blocks) if (b.type === 'text' && b.text) parts.push(b.text)
    }
  }
  return parts.join('\n')
}

async function restartMode() {
  const agentCalls = []
  let toolHistoryPath = null
  const mock = await startMockModelServer((body) => {
    if (!isAgentRequest(body)) return { text: 'AUX' }
    const n = agentCalls.length
    agentCalls.push({ toolCount: body.tools.length, names: body.tools.map((t) => t?.function?.name || t?.name) })
    if (n === 0) return { tool_calls: [{ name: 'computer_do', arguments: { action: 'expand', groups: ['observe'] } }] }
    if (n === 1) return { text: 'RESTART-TURN-DONE' }
    return { text: 'RESUME-TURN-DONE' }
  })
  const host = createTempHost({
    bundles: ['@deepseek-ai/dsh-headless'],
    mockBaseURL: mock.baseURL,
    proxyPlugin: true,
    toolHistoryOut: null,
  })
  toolHistoryPath = join(host.work, 'tool-history.jsonl')
  host.setToolHistoryOut(toolHistoryPath)
  const run1 = await runHeadless({ dshBin: DSH_BIN, host, task: 'turn one: expand observe then finish' })
  const sessionEvent = run1.events.find((e) => e.type === 'session' && (e.sessionId || e.session?.sessionId))
  const sessionId = sessionEvent?.sessionId || sessionEvent?.session?.sessionId || null
  const run1Text = resultTextFromEvents(run1.events)
  note('restart run1 event summary', run1.events.map((e) => ({ type: e.type, status: e.status, result: typeof e.result === 'string' ? e.result.slice(0, 180) : undefined, text: typeof e.text === 'string' ? e.text.slice(0, 120) : undefined, tool: e.tool })))
  check('restart process1 exit 0', run1.code === 0, `code=${run1.code} stderr=${run1.stderr.slice(0, 200)}`)
  check('restart sessionId captured', Boolean(sessionId), sessionId || run1.stdout.slice(0, 300))
  const initialTools = VERSION.startsWith('0.4.') ? 24 : 25
  check(`restart initial agent tool count ${initialTools}`, agentCalls[0]?.toolCount === initialTools, agentCalls[0])
  check(`restart second agent tool request has ${initialTools + 2} incl screen_zoom/computer_popup`,
    agentCalls[1]?.toolCount === initialTools + 2 && agentCalls[1]?.names?.includes('screen_zoom') && agentCalls[1]?.names?.includes('computer_popup'), agentCalls[1])
  check('restart expand tool result received', /已展开分组|observe|screen_zoom/.test(run1Text), run1Text.slice(0, 300))

  const hist1 = readJsonl(toolHistoryPath)
  const s1Created = hist1.find((r) => r.kind === 'created' && r.sessionId === sessionId)
  const s1Events = hist1.filter((r) => r.kind === 'event' && r.sessionId === sessionId)
  const s1Adds = historyAdditionNames([s1Created])
  const s1EventAdds = historyAdditionNames(s1Events)
  check('restart toolHistory created record available', Boolean(s1Created), s1Created ? summarizeHistory(s1Created) : hist1.slice(0, 3))
  check('restart toolHistory records developer addition screen_zoom',
    s1EventAdds.includes('screen_zoom') || s1Adds.includes('screen_zoom'),
    { created: s1Created && summarizeHistory(s1Created), events: s1Events.slice(-4).map(summarizeHistory) })

  if (sessionId) {
    const run2 = await runHeadless({
      dshBin: DSH_BIN, host, sessionId, task: 'turn two: resume after restart',
    })
    const run2Text = resultTextFromEvents(run2.events)
    note('restart run2 event summary', run2.events.map((e) => ({ type: e.type, status: e.status, result: typeof e.result === 'string' ? e.result.slice(0, 180) : undefined, text: typeof e.text === 'string' ? e.text.slice(0, 120) : undefined, tool: e.tool })))
    check('restart resumed process exit 0', run2.code === 0, `code=${run2.code} stderr=${run2.stderr.slice(0, 300)}`)
    check('restart resumed final answer present', /RESUME-TURN-DONE/.test(run2Text), run2Text.slice(0, 300))
    const hist2 = readJsonl(toolHistoryPath)
    const resumedCreated = hist2.find((r) => r.kind === 'created' && r.sessionId === sessionId && r.source === 'resume')
      || hist2.find((r) => r.kind === 'created' && r.sessionId === sessionId && r.at > (s1Created?.at || 0))
    const resumedSummary = summarizeHistory(resumedCreated)
    const resumedAdds = historyAdditionNames([resumedCreated])
    check('restart resumed agent/created history reconstructed',
      Boolean(resumedCreated) && !resumedSummary?.error && (resumedAdds.includes('screen_zoom') || resumedSummary?.hasScreenZoomInTools),
      { source: resumedCreated?.source, history: resumedSummary })
    const resumedEvents = hist2.filter((r) => r.kind === 'event' && r.sessionId === sessionId && r.at >= (resumedCreated?.at || 0))
    note('restart resumed request projections', resumedEvents.slice(-6).map((r) => ({
      eventType: r.eventType, seq: r.seq, history: summarizeHistory(r),
    })))
    check('restart resumed toolHistory has no state error',
      Boolean(resumedCreated) && !resumedSummary?.error
        && resumedEvents.every((r) => !r.history?.error),
      resumedEvents.slice(-4).map((r) => r.history?.error).filter(Boolean))
    check('restart resumed next request tool count captured', agentCalls.length >= 3,
      agentCalls.slice(-3))
  }
  mock.close()
  host.cleanup()
}

async function forkMode() {
  const agentCalls = []
  const mock = await startMockModelServer((body) => {
    if (!isAgentRequest(body)) return { text: 'AUX' }
    const n = agentCalls.length
    agentCalls.push({ toolCount: body.tools.length, names: body.tools.map((t) => t?.function?.name || t?.name) })
    if (n === 0) return { tool_calls: [{ name: 'computer_do', arguments: { action: 'expand', groups: ['observe'] } }] }
    if (n === 1) return { text: 'PARENT-DONE' }
    return { text: 'CHILD-DONE' }
  })
  const host = createTempHost({
    bundles: ['@deepseek-ai/dsh-web-app'],
    mockBaseURL: mock.baseURL,
    proxyPlugin: true,
    toolHistoryOut: null,
    credentials: true,
    extraOverlay: [],
  })
  const historyPath = join(host.work, 'tool-history.jsonl')
  host.setToolHistoryOut(historyPath)
  // extraOverlay 在 createTempHost 中已写入；重建 overlay 需要把持久化目录也追加进去。
  const sessionsDir = join(host.work, 'sessions')
  const storagesDir = join(host.work, 'storages')
  const attachDir = join(host.work, 'attachments')
  const cwd = join(host.work, 'cwd')
  for (const d of [sessionsDir, storagesDir, attachDir, cwd]) mkdirSync(d, { recursive: true })
  const baseOverlay = host.overlayPath.replace(/probe\.patch\.yml$/, 'probe.patch.yml')
  const original = await import('node:fs').then((m) => m.readFileSync(baseOverlay, 'utf8'))
  writeFileSync(baseOverlay, original + [
    '- id: session-persistence-jsonl',
    '  config:',
    `    root: ${pathForYaml(sessionsDir)}`,
    '',
    '- id: storage-json',
    '  config:',
    `    root: ${pathForYaml(storagesDir)}`,
    '',
    '- id: attachment-local',
    '  config:',
    `    dshHome: ${pathForYaml(attachDir)}`,
    '',
    '- id: agent-preset-registry',
    '  config:',
    '    default: standard',
    '    selectedDefault: standard',
    '',
  ].join('\n'), 'utf8')

  let web = null
  try {
    web = await startWebHost({ dshBin: DSH_BIN, host })
    const created = await web.rpc('session/create', { request: { cwd, agentPreset: 'standard' } })
    const parentId = created.sessionId
    check('fork parent session created', Boolean(parentId), { parentId, preset: created.agentPreset })
    await web.rpc('session/prompt', {
      request: {
        requestId: randomUUID(), sessionId: parentId, mode: 'queue',
        content: [{ type: 'text', text: 'expand observe then finish' }],
      },
    })
    await waitSessionIdle(web, parentId)
    const parentEvents = await sessionEvents(web, parentId)
    const parentTools = toolNamesFromEvents(parentEvents)
    const webBaseline = agentCalls[0]?.toolCount || 0
    check('fork parent tool surface grew by 2 incl screen_zoom/computer_popup',
      webBaseline > 0 && parentTools.length === webBaseline + 2 && parentTools.includes('screen_zoom') && parentTools.includes('computer_popup'),
      { baseline: webBaseline, count: parentTools.length, hasZoom: parentTools.includes('screen_zoom') })
    check('fork parent mock requests include baseline→baseline+1',
      webBaseline > 0 && agentCalls[1]?.toolCount === webBaseline + 2
        && agentCalls[1]?.names?.includes('screen_zoom') && agentCalls[1]?.names?.includes('computer_popup'), agentCalls.slice(0, 3))

    const histBefore = readJsonl(historyPath)
    const parentCreated = histBefore.find((r) => r.kind === 'created' && r.sessionId === parentId)
    const parentAdds = historyAdditionNames(histBefore.filter((r) => r.sessionId === parentId))
    check('fork parent toolHistory contains screen_zoom addition', parentAdds.includes('screen_zoom'),
      { created: parentCreated && summarizeHistory(parentCreated), parentAdds })

    const parentSeqBefore = parentEvents.at(-1)?.seq ?? null
    const forked = await web.rpc('session/fork', { request: { sessionId: parentId } })
    const childId = forked.sessionId
    check('fork RPC returned child session', Boolean(childId) && childId !== parentId, { parentId, childId })
    const childCreatedBefore = readJsonl(historyPath)
      .find((r) => r.kind === 'created' && r.sessionId === childId && r.at >= (parentCreated?.at || 0))
    note('fork child creation agent/created record', childCreatedBefore
      ? { source: childCreatedBefore.source, history: summarizeHistory(childCreatedBefore) }
      : null)

    await web.rpc('session/prompt', {
      request: {
        requestId: randomUUID(), sessionId: childId, mode: 'queue',
        content: [{ type: 'text', text: 'child turn after fork' }],
      },
    })
    await waitSessionIdle(web, childId)
    const childEvents = await sessionEvents(web, childId)
    const childTools = toolNamesFromEvents(childEvents)
    note('fork child request header tools', { count: childTools.length, hasZoom: childTools.includes('screen_zoom') })
    check('fork child final answer present', /CHILD-DONE/.test(webEventText(childEvents)),
      webEventText(childEvents).slice(0, 200))

    const histAfter = readJsonl(historyPath)
    const childCreated = histAfter.find((r) => r.kind === 'created' && r.sessionId === childId && r.source === 'fork')
      || histAfter.find((r) => r.kind === 'created' && r.sessionId === childId)
    const childSummary = summarizeHistory(childCreated)
    const childAdds = historyAdditionNames([childCreated, ...histAfter.filter((r) => r.sessionId === childId)])
    check('fork child toolHistory includes screen_zoom addition', childAdds.includes('screen_zoom'),
      { source: childCreated?.source, history: childSummary, childAdds })
    check('fork child toolHistory has no state error',
      Boolean(childCreated) && !childSummary?.error
        && histAfter.filter((r) => r.sessionId === childId).every((r) => !r.history?.error),
      histAfter.filter((r) => r.sessionId === childId).map((r) => r.history?.error).filter(Boolean))

    const parentEventsAfter = await sessionEvents(web, parentId)
    check('fork parent log unchanged', (parentEventsAfter.at(-1)?.seq ?? null) === parentSeqBefore,
      { before: parentSeqBefore, after: parentEventsAfter.at(-1)?.seq ?? null })
    const childInherited = childEvents.some((e) => e.type === 'developer/message' && JSON.stringify(e.data || {}).includes('screen_zoom'))
    note('fork child inherited developer tool-addition event', childInherited)
    const childFirstHeader = childEvents.find((e) => e.type === 'request/header')
    note('fork child first event header tool count', childFirstHeader?.data?.header?.tools?.length ?? null)
    check('fork child history baseline/additions recorded',
      Boolean(childCreated) && Array.isArray(childSummary?.updates) && childSummary.updates.length >= 1,
      childSummary)
  } finally {
    if (web) await web.close()
    await mock.close()
    host.cleanup()
  }
}

async function ptcMode() {
  const agentCalls = []
  const nonce1 = 'EXPAND-STEP-' + Date.now().toString(36)
  const nonce2 = 'NEXT-STEP-' + Date.now().toString(36)
  const mock = await startMockModelServer((body) => {
    if (!isAgentRequest(body)) return { text: 'AUX' }
    const n = agentCalls.length
    agentCalls.push({ toolCount: body.tools.length, names: body.tools.map((t) => t?.function?.name || t?.name) })
    if (n === 0) {
      return {
        tool_calls: [{
          name: 'run_code',
          arguments: {
            description: 'expand observe group',
            code: `const receipt = await tools.computer_do({ action: "expand", groups: ["observe"] });\ninspect(JSON.stringify({ nonce: ${JSON.stringify(nonce1)}, receipt, zoomType: typeof tools.screen_zoom }));`,
          },
        }],
      }
    }
    if (n === 1) {
      return {
        tool_calls: [{
          name: 'run_code',
          arguments: {
            description: 'call newly bound screen_zoom',
            code: `const info = { nonce: ${JSON.stringify(nonce2)}, zoomType: typeof tools.screen_zoom };\nlet callResult = null; let callError = null;\ntry { callResult = await tools.screen_zoom({ window_id: 999999 }); } catch (e) { callError = { code: e?.code, message: String(e?.message || e) }; }\ninspect(JSON.stringify({ ...info, callResult, callError }));`,
          },
        }],
      }
    }
    return { text: 'PTC-DONE' }
  })
  const host = createTempHost({
    bundles: ['@deepseek-ai/dsh-web-app'],
    mockBaseURL: mock.baseURL,
    pluginConfig: {
      surfaceMode: 'expand', ptcBridge: 'on', ttlMs: 60000, maxElements: 120,
      passwordScan: 'off', deliveryMode: 'auto',
    },
    credentials: true,
    extraOverlay: [],
  })
  const sessionsDir = join(host.work, 'sessions')
  const storagesDir = join(host.work, 'storages')
  const attachDir = join(host.work, 'attachments')
  const cwd = join(host.work, 'cwd')
  for (const d of [sessionsDir, storagesDir, attachDir, cwd]) mkdirSync(d, { recursive: true })
  const overlayPath = host.overlayPath
  const original = await import('node:fs').then((m) => m.readFileSync(overlayPath, 'utf8'))
  writeFileSync(overlayPath, original + [
    '- id: session-persistence-jsonl',
    '  config:',
    `    root: ${pathForYaml(sessionsDir)}`,
    '',
    '- id: storage-json',
    '  config:',
    `    root: ${pathForYaml(storagesDir)}`,
    '',
    '- id: attachment-local',
    '  config:',
    `    dshHome: ${pathForYaml(attachDir)}`,
    '',
    '- id: agent-preset-registry',
    '  config:',
    '    default: standard',
    '    selectedDefault: ptc',
    '',
  ].join('\n'), 'utf8')

  let web = null
  try {
    web = await startWebHost({ dshBin: DSH_BIN, host })
    const presets = await web.rpc('agentPresets/list', {})
    note('ptc preset list', (presets?.presets || []).map((p) => p.id || p.name))
    const created = await web.rpc('session/create', { request: { cwd, agentPreset: 'ptc' } })
    const sessionId = created.sessionId
    check('ptc session created', Boolean(sessionId) && created.agentPreset === 'ptc', created)
    await web.rpc('session/prompt', {
      request: {
        requestId: randomUUID(), sessionId, mode: 'queue',
        content: [{ type: 'text', text: 'expand observe then call screen_zoom' }],
      },
    })
    await waitSessionIdle(web, sessionId)
    const events = await sessionEvents(web, sessionId)
    const rootTools = toolNamesFromEvents(events)
    check('ptc root header only run_code', rootTools.length === 1 && rootTools[0] === 'run_code', rootTools)
    check('ptc mock agent requests root only run_code',
      agentCalls.length >= 2 && agentCalls.every((c) => c.toolCount === 1 && c.names[0] === 'run_code'),
      agentCalls)
    note('ptc event type counts', Object.fromEntries([...new Set(events.map((e) => e.type))].map((t) => [t, events.filter((e) => e.type === t).length])))
    note('ptc assistant messages', events.filter((e) => e.type === 'assistant/message').map((e) => (e.data?.message?.content || []).map((b) => ({ type: b.type, text: b.text?.slice?.(0, 120) }))))
    const toolResults = toolResultsFromEvents(events)
    const allText = toolResults.map((r) => r.text).join('\n') + '\n' + resultTextFromEvents(events)
    note('ptc tool results', toolResults.map((r) => ({ isError: r.isError, head: r.text.slice(0, 300) })))
    check('ptc expand step result present',
      allText.includes(nonce1) && /已展开分组|addedTools|next-step/.test(allText), allText.slice(0, 400))
    const sameStepZoomUnavailable = /zoomType.?[:=].?["']?undefined|UNKNOWN_TOOL/.test(allText)
    check('ptc same-step zoom binding not yet available', sameStepZoomUnavailable,
      { nonce1: allText.includes(nonce1), unknown: /UNKNOWN_TOOL/.test(allText) })
    check('ptc next-step zoom binding callable/entered plugin',
      allText.includes(nonce2) && !/UNKNOWN_TOOL/.test(allText.slice(allText.indexOf(nonce2) - 50))
        && /model_image_unsupported|INVALID_ARGUMENT|CAPABILITY|screen_zoom|OPERATION_FAILED/.test(allText),
      allText.slice(-800))
    const dispatch = events.filter((e) => e.type === 'tool/ptc-dispatch')
    note('ptc dispatch events', dispatch.map((e) => ({ name: e.data?.name, method: e.data?.method })))
    check('ptc final answer present', /PTC-DONE/.test(webEventText(events)),
      webEventText(events).slice(0, 160))
    check('ptc final run_code dispatch captured', agentCalls.length >= 2, agentCalls.length)
  } finally {
    if (web) await web.close()
    await mock.close()
    host.cleanup()
  }
}


function appendSessionPersistence(host, extraOverlay = []) {
  const sessionsDir = join(host.work, 'sessions')
  const storagesDir = join(host.work, 'storages')
  const attachDir = join(host.work, 'attachments')
  const cwd = join(host.work, 'cwd')
  for (const d of [sessionsDir, storagesDir, attachDir, cwd]) mkdirSync(d, { recursive: true })
  const overlayPath = host.overlayPath
  const original = readFileSync(overlayPath, 'utf8')
  writeFileSync(overlayPath, original + [
    ...extraOverlay,
    '',
    '- id: session-persistence-jsonl',
    '  config:',
    `    root: ${pathForYaml(sessionsDir)}`,
    '',
    '- id: storage-json',
    '  config:',
    `    root: ${pathForYaml(storagesDir)}`,
    '',
    '- id: attachment-local',
    '  config:',
    `    dshHome: ${pathForYaml(attachDir)}`,
    '',
    '- id: agent-preset-registry',
    '  config:',
    '    default: standard',
    '    selectedDefault: standard',
    '',
  ].join('\n'), 'utf8')
  return cwd
}

async function rc3Mode() {
  const chatCalls = []
  const standardCalls = []
  let standardStep = 0
  const mockA = await startMockModelServer((body) => {
    if (!isAgentRequest(body)) return { text: 'AUX' }
    const names = body.tools.map((t) => t?.function?.name || t?.name)
    if (names.includes('computer_do')) {
      standardCalls.push(names)
      if (standardStep++ === 0) return { tool_calls: [{ name: 'computer_do', arguments: { action: 'status' } }] }
      return { text: 'RC3-STANDARD-DONE' }
    }
    chatCalls.push(names)
    return { text: 'RC3-CHAT-DONE' }
  })
  const hostA = createTempHost({
    bundles: ['@deepseek-ai/dsh-web-app'],
    mockBaseURL: mockA.baseURL,
    pluginConfig: {
      surfaceMode: 'dispatcher', ttlMs: 60000, maxElements: 120,
      passwordScan: 'off', deliveryMode: 'auto',
    },
    credentials: true,
  })
  const cwdA = appendSessionPersistence(hostA)
  let webA = null
  try {
    webA = await startWebHost({ dshBin: DSH_BIN, host: hostA })
    const presetsA = await webA.rpc('agentPresets/list', {})
    note('rc3 preset list', (presetsA?.presets || []).map((p) => p.id || p.name))

    const chatCreated = await webA.rpc('session/create', { request: { cwd: cwdA, agentPreset: 'chat' } })
    const chatId = chatCreated.sessionId
    check('rc3 chat session created', Boolean(chatId) && chatCreated.agentPreset === 'chat', chatCreated)
    await webA.rpc('session/prompt', {
      request: {
        requestId: randomUUID(), sessionId: chatId, mode: 'queue',
        content: [{ type: 'text', text: 'chat allowlist check' }],
      },
    })
    await waitSessionIdle(webA, chatId)
    const chatEvents = await sessionEvents(webA, chatId)
    const chatRequestTools = chatCalls[0] || []
    const chatHeaderTools = toolNamesFromEvents(chatEvents)
    const chatAllow = ['web_search', 'web_fetch']
    const chatSubset = (names) => names.length > 0 && names.includes('web_fetch')
      && names.every((n) => chatAllow.includes(n))
    check('rc3 chat preset model tools within web_search/web_fetch allowlist',
      chatSubset(chatRequestTools),
      { tools: chatRequestTools, note: 'mock provider route is not search-ready; upstream readiness may hide web_search' })
    check('rc3 chat header tools within web_search/web_fetch allowlist',
      chatSubset(chatHeaderTools),
      { tools: chatHeaderTools })
    check('rc3 chat excludes plugin/official CUA tools',
      !chatRequestTools.some((n) => ['computer_do', 'screen_observe', 'screen_zoom', 'computer_cua', 'run_code'].includes(n)),
      chatRequestTools)
    check('rc3 chat final answer present', /RC3-CHAT-DONE/.test(webEventText(chatEvents)),
      webEventText(chatEvents).slice(0, 160))

    const standardCreated = await webA.rpc('session/create', { request: { cwd: cwdA, agentPreset: 'standard' } })
    const standardId = standardCreated.sessionId
    check('rc3 standard session created', Boolean(standardId) && standardCreated.agentPreset === 'standard', standardCreated)
    await webA.rpc('session/prompt', {
      request: {
        requestId: randomUUID(), sessionId: standardId, mode: 'queue',
        content: [{ type: 'text', text: 'status provider conflict check' }],
      },
    })
    await waitSessionIdle(webA, standardId)
    const standardEvents = await sessionEvents(webA, standardId)
    const standardResults = toolResultsFromEvents(standardEvents)
    const standardText = standardResults.map((r) => r.text).join('\n') + '\n' + webEventText(standardEvents)
    check('rc3 standard dispatcher request exposes computer_do/screen_observe',
      (standardCalls[0] || []).includes('computer_do') && (standardCalls[0] || []).includes('screen_observe')
        && !(standardCalls[0] || []).includes('screen_zoom'),
      standardCalls[0])
    check('rc3 default official provider enabled and status shows conflict/disable hint',
      /Provider：/.test(standardText) && /ui-cua\.enabled: false/.test(standardText)
        && /0\.3\.0-rc\.3\+/.test(standardText),
      standardText.slice(0, 800))
    check('rc3 standard final answer present', /RC3-STANDARD-DONE/.test(standardText),
      standardText.slice(-200))
  } finally {
    if (webA) await webA.close()
    await mockA.close()
    hostA.cleanup()
  }

  const disabledCalls = []
  let disabledStep = 0
  const mockB = await startMockModelServer((body) => {
    if (!isAgentRequest(body)) return { text: 'AUX' }
    disabledCalls.push(body.tools.map((t) => t?.function?.name || t?.name))
    if (disabledStep++ === 0) return { tool_calls: [{ name: 'computer_do', arguments: { action: 'status' } }] }
    return { text: 'RC3-DISABLED-DONE' }
  })
  const hostB = createTempHost({
    bundles: ['@deepseek-ai/dsh-web-app'],
    mockBaseURL: mockB.baseURL,
    pluginConfig: {
      surfaceMode: 'hybrid', ttlMs: 60000, maxElements: 120,
      passwordScan: 'off', deliveryMode: 'auto',
    },
    credentials: true,
    extraOverlay: [
      '- id: ui-cua',
      '  config:',
      '    enabled: false',
    ],
  })
  const cwdB = appendSessionPersistence(hostB)
  let webB = null
  try {
    webB = await startWebHost({ dshBin: DSH_BIN, host: hostB })
    const created = await webB.rpc('session/create', { request: { cwd: cwdB, agentPreset: 'standard' } })
    const sessionId = created.sessionId
    check('rc3 ui-cua disabled session created', Boolean(sessionId), created)
    await webB.rpc('session/prompt', {
      request: {
        requestId: randomUUID(), sessionId, mode: 'queue',
        content: [{ type: 'text', text: 'status with official ui-cua disabled' }],
      },
    })
    await waitSessionIdle(webB, sessionId)
    const events = await sessionEvents(webB, sessionId)
    const statusText = toolResultsFromEvents(events).map((r) => r.text).join('\n') + '\n' + webEventText(events)
    const hybridTools = disabledCalls[0] || []
    check('rc3 ui-cua disabled suppresses provider conflict hint',
      !/Provider：/.test(statusText) && /hybrid 模式/.test(statusText), statusText.slice(0, 800))
    check('rc3 hybrid surface exposes stable + hot native tools',
      ['computer_do', 'screen_observe', 'computer_click', 'computer_type', 'computer_key', 'computer_scroll', 'computer_verify']
        .every((n) => hybridTools.includes(n)),
      hybridTools.filter((n) => /^computer_|^screen_|^app_/.test(n)))
    check('rc3 ui-cua disabled final answer present', /RC3-DISABLED-DONE/.test(statusText),
      statusText.slice(-200))
  } finally {
    if (webB) await webB.close()
    await mockB.close()
    hostB.cleanup()
  }
}

async function taskMode() {
  const agentCalls = []
  const mock = await startMockModelServer((body) => {
    if (!isAgentRequest(body)) return { text: 'AUX' }
    const n = agentCalls.length
    const names = body.tools.map((t) => t?.function?.name || t?.name)
    agentCalls.push({
      n,
      toolCount: names.length,
      names,
      lastRole: body.messages?.at(-1)?.role || null,
    })
    if (n === 0) {
      return {
        tool_calls: [{
          name: 'computer_do',
          arguments: {
            action: 'call',
            tool: 'computer_task',
            args: { goal: '完成 alpha 子任务', success_criteria: '最终只输出 JSON' },
          },
        }],
      }
    }
    if (n === 1) {
      return {
        text: JSON.stringify({
          ok: true,
          summary: 'alpha 子任务完成',
          evidence: ['mock-child-evidence'],
        }),
      }
    }
    return { text: 'TASK-PARENT-DONE' }
  })
  const host = createTempHost({
    bundles: ['@deepseek-ai/dsh-headless'],
    mockBaseURL: mock.baseURL,
    credentials: true,
    pluginConfig: {
      surfaceMode: 'dispatcher', ttlMs: 60000, maxElements: 120,
      passwordScan: 'off', deliveryMode: 'auto', taskTimeoutMin: 5,
    },
  })
  try {
    const run = await runHeadless({ dshBin: DSH_BIN, host, task: 'delegate via computer_task then finish' })
    const text = resultTextFromEvents(run.events)
    const toolResults = toolResultsFromEvents(run.events)
    const taskResult = toolResults.find((r) => /computer_task/.test(r.text)) || null
    check('task process exit 0', run.code === 0, { code: run.code, stderr: run.stderr.slice(0, 300) })
    check('task parent initial request exposes computer_do', agentCalls[0]?.names?.includes('computer_do') === true,
      { toolCount: agentCalls[0]?.toolCount })
    check('task real host spawns child request via subagents.startActivation', agentCalls.length === 3,
      { requests: agentCalls.map((c) => ({ n: c.n, toolCount: c.toolCount, lastRole: c.lastRole })) })
    check('task absent outputSchema still returns parsed structured result',
      Boolean(taskResult) && taskResult.isError === false
        && /computer_task 完成/.test(taskResult.text) && /alpha 子任务完成/.test(taskResult.text),
      taskResult?.text || text.slice(0, 300))
    check('task receipt states parsed from output without host schema validation',
      Boolean(taskResult) && /未经宿主 schema 校验/.test(taskResult.text)
        && /mock-child-evidence/.test(taskResult.text) && /同级的能力/.test(taskResult.text),
      taskResult?.text?.slice(0, 300) || '')
    check('task parent final answer present', /TASK-PARENT-DONE/.test(text), text.slice(-200))
    note('task child tool surface count', agentCalls[1]?.toolCount ?? null)
  } finally {
    await mock.close()
    host.cleanup()
  }
}

async function downgradeMode() {
  const agentCalls = []
  const mock = await startMockModelServer((body) => {
    if (!isAgentRequest(body)) return { text: 'AUX' }
    const n = agentCalls.length
    agentCalls.push({
      toolCount: body.tools.length,
      hasComputerDo: body.tools.some((t) => (t?.function?.name || t?.name) === 'computer_do'),
      computerDo: body.tools.find((t) => (t?.function?.name || t?.name) === 'computer_do')?.function || null,
    })
    if (n === 0) return { tool_calls: [{ name: 'computer_do', arguments: { action: 'status' } }] }
    return { text: 'DOWNGRADE-DONE' }
  })
  const host = createTempHost({
    bundles: ['@deepseek-ai/dsh-headless'],
    mockBaseURL: mock.baseURL,
    pluginConfig: {
      surfaceMode: 'expand', ttlMs: 60000, maxElements: 120,
      passwordScan: 'off', deliveryMode: 'auto',
    },
    credentials: false,
  })
  try {
    const run = await runHeadless({ dshBin: DSH_BIN, host, task: 'return status' })
    const text = resultTextFromEvents(run.events)
    const stderr = run.stderr || ''
    const toolResults = toolResultsFromEvents(run.events)
    check('downgrade dsh version is 0.2.2', /^0\.2\.2/.test(VERSION), VERSION)
    check('downgrade process exit 0', run.code === 0, { code: run.code, stderr: stderr.slice(0, 300) })
    check('downgrade warning logged', /降级为 dispatcher|已降级/.test(stderr + '\n' + text),
      { stderr: stderr.slice(0, 400), text: text.slice(0, 300) })
    check('downgrade status reports dispatcher', /dispatcher 模式|surface=dispatcher/.test(text), text.slice(0, 500))
    check('downgrade status includes degraded note', /降级|当前宿主缺少/.test(text), text.slice(0, 500))
    check('downgrade final answer present', /DOWNGRADE-DONE/.test(text), text.slice(0, 200))
    const schema = agentCalls[0]?.computerDo?.parameters
    const schemaText = JSON.stringify(schema || {})
    const actionEnum = schema?.properties?.action?.enum || []
    check('downgrade computer_do schema lacks expand action',
      Array.isArray(actionEnum) && actionEnum.includes('status') && !actionEnum.includes('expand')
        && !("groups" in (schema?.properties || {})) && !/surfaceMode=expand/.test(schemaText),
      { actionEnum, keys: Object.keys(schema?.properties || {}) })
    check('downgrade visible tool count / host request observed', agentCalls.length >= 1 && agentCalls[0].hasComputerDo,
      { requests: agentCalls.length, toolCount: agentCalls[0]?.toolCount })
    note('downgrade status tool result', toolResults.map((r) => r.text.slice(0, 500)))
  } finally {
    await mock.close()
    host.cleanup()
  }
}

console.log(`probe-expand-host: mode=${MODE} dsh=${VERSION || 'unknown'} bin=${DSH_BIN}`)
try {
  if (!VERSION) {
    console.log(`ENV: missing dsh (bin not found): ${DSH_BIN}`)
    process.exit(2)
  }
  if (MODE === 'restart') await restartMode()
  else if (MODE === 'fork') await forkMode()
  else if (MODE === 'ptc') await ptcMode()
  else if (MODE === 'rc3') await rc3Mode()
  else if (MODE === 'task') await taskMode()
  else if (MODE === 'downgrade') await downgradeMode()
  else throw new Error(`unknown mode: ${MODE}`)
} catch (err) {
  note('probe exception', String(err?.stack || err).slice(0, 1200))
  checks.push({ name: 'probe exception', ok: false, detail: String(err?.message || err).slice(0, 500) })
}
const failed = checks.filter((c) => c.ok === false)
const envBlocked = checks.some((c) => c.ok === null && /ENV|BLOCKED/.test(c.name))
console.log(`\nRESULT: ${failed.length ? `FAIL ${failed.length}` : envBlocked ? 'BLOCKED/ENV' : 'PASS'} (${checks.filter((c) => c.ok === true).length}/${checks.filter((c) => c.ok !== null).length})`)
process.exit(failed.length ? 1 : envBlocked ? 2 : 0)
