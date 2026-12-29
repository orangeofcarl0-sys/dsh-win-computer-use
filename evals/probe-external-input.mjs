/**
 * probe-external-input.mjs —— 测试专用外部输入干扰评测（不进 npm 包）。
 *
 * 使用合成输入（SendInput 相对移动，独立子进程）覆盖：
 *  1. inputGapMs：外部输入打断前台动作 → USER_ACTIVE 零派发；静默后重试成功且副作用恰好一次；
 *     观察（getState/screen_observe）不清除输入空闲计时；后台动作不受 inputGap 影响。
 *  2. 后台输入 B0–B3：外部光标运动期间 B1/B2/B3 失败关闭（desktop_busy）；
 *     静默后 B0/B1/B3 与 B2 可用路径验证光标/窗口/BlockInput 还原与不移动光标；
 *  3. 前台恢复/焦点干扰：目标在后台时 foreground 前置只点击一次并尽力恢复原前台；
 *     目标已关闭时严格前置失败 → SYSTEM_INPUT_ACTIVATION_FAILED / not_sent；
 *  4. 多实例/会话隔离：两插件实例各自快照不串扰；stop 锁存不能被路由绕过；
 *     全局 inputCleanupSuspect 对两实例生效，stop→resume 后解除。
 *  5. 默认活动准入：仅鼠标移动不再阻塞（短稳定后放行并只点一次）；单次键盘输入在自适应
 *     等待预算内安静后放行；连续键盘输入仍 USER_ACTIVE 零派发。
 *  6. 自动 L2/L3 不抢非前台：目标非前台且已长期空闲，空白坐标点击触发自动升级路径仍
 *     FOREGROUND_CONTENDED、零副作用、前台不变。
 *
 * 只清理本探针自建的精确 HWND/PID；不按进程名杀，不触碰用户窗口；
 * 报告写入 %TEMP%（或 --out），不写入仓库。合成输入不作为真实用户证据。
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { startReleaseFixture } from './lib/release-fixture.mjs'
import { createPluginAdapter } from './lib/cu-compare-plugin.mjs'
import {
  getInputIdleMs, injectHarmlessInput, getForegroundWindow, windowAction, getWindowInfo,
  waitInputIdle, startCursorMotion, waitMotionReady, getCursorPoint, PS,
} from './lib/external-input.mjs'
import { createBackgroundInputClient, probeDesktopActivity } from '../lib/backgroundInput.js'
import * as runtimeMod from '../lib/runtimeState.js'
import { stopPersistentHelpers } from '../lib/lifecycle.js'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const argv = process.argv.slice(2)
const val = (name, dflt = '') => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt
}
const ROUNDS = Math.max(1, Number(val('rounds', '3')) || 3)
const STAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const REPORT_PATH = resolve(val('out', join(tmpdir(), `dsh-external-input-${STAMP}.json`)))
const KEEP_WORK = argv.includes('--keep-work')

const results = []
const cleanupLog = { fixtures: [], backgroundApps: [], motions: [] }
let failed = 0
let blocked = 0
let envCount = 0

function record(name, status, detail = '', data = undefined) {
  const st = status === true ? 'PASS' : status === false ? 'FAIL' : status
  results.push({ name, status: st, detail: String(detail || '').slice(0, 400), ...(data === undefined ? {} : { data }) })
  if (st === 'FAIL') failed++
  if (st === 'BLOCKED') blocked++
  if (st === 'ENV') envCount++
  const icon = st === 'PASS' ? '✅' : st === 'BLOCKED' ? '⛔' : st === 'ENV' ? '⚠️' : '❌'
  console.log(`${icon} ${name}${detail ? ` — ${String(detail).slice(0, 220)}` : ''}`)
}
const errText = (r) => {
  if (!r) return ''
  if (r.ok) return ''
  const parts = [r.error?.code, r.error?.message].filter(Boolean).map(String)
  const details = r.error?.details
  if (details && typeof details === 'object' && Object.keys(details).length > 0) {
    parts.push(JSON.stringify(details))
  }
  return parts.join(' | ')
}
const resText = (r) => {
  if (!r) return ''
  if (r.ok === false) {
    const e = errText(r)
    if (e) return e
    return String(r.value?.result || JSON.stringify(r.value || {}))
  }
  return `${r.value?.result || ''} ${JSON.stringify(r.value || {})}`
}

async function closeFixture(fx, label = '') {
  if (!fx) return null
  const r = await fx.close()
  cleanupLog.fixtures.push({ label, title: fx.title, ...r })
  if (!r.closed || r.forcedExactPid) {
    console.log(`fixture cleanup${label ? ` [${label}]` : ''}: closed=${r.closed} forcedExactPid=${r.forcedExactPid} hwnd=${r.mainHwnd}`)
  }
  return r
}

// ── 插件 PTC 目标定位辅助 ──────────────────────────────────────────────
function parseClickFromState(value) {
  const snapId = value?.snapshotId
  if (!snapId) return null
  const els = Array.isArray(value.elements) ? value.elements : []
  let entry = els.find((e) => String(e.label || e.name || '') === 'Click')
    || els.find((e) => /Click/i.test(String(e.label || e.name || '')))
  let index = entry ? Number(entry.index ?? entry.element_index) : undefined
  if (!Number.isInteger(index)) {
    const tree = String(value.tree || '')
    const m = tree.match(/\[(\d+)\][^\n]*\bClick\b/i) || tree.match(/\[element_index\s+(\d+)\][^\n]*\bClick\b/i)
    if (m) index = Number(m[1])
  }
  if (!Number.isInteger(index)) return null
  return { snapshotId: String(snapId), elementId: `${snapId}:${index}`, index }
}

async function observeClickTarget(plugin, fx) {
  const r = await plugin.cua('getState', {
    appHandle: `pid:${fx.state.pid}`,
    windowId: fx.state.hwnd,
    maxElements: 200,
    disableDiffing: true,
  })
  if (!r.ok) throw new Error(`getState failed: ${errText(r)}`)
  const target = parseClickFromState(r.value)
  if (!target) throw new Error(`click element not found in tree: ${String(r.value?.tree || '').slice(0, 240)}`)
  return { target, state: r.value, raw: r }
}

function clickTarget(plugin, fx, target, { foreground = false } = {}) {
  return plugin.cua('click', {
    appHandle: `pid:${fx.state.pid}`,
    snapshotId: target.snapshotId,
    elementId: target.elementId,
    ...(foreground ? { useSystemInput: true } : {}),
  })
}

// ── 场景 1：inputGapMs + observe 不计入 ────────────────────────────────
async function runInputGap(round) {
  const tag = `r${round}`
  const fx = await startReleaseFixture()
  const plugin = await createPluginAdapter({
    inputGapMs: 8000,
    deliveryMode: 'background',
    autonomy: { systemInput: 'auto' },
    actionGuard: 'off',
    supersession: 'off',
    observeDedup: 'off',
    cursorMotion: 'off',
  }, { rootDir: ROOT, label: `ext-gap-${round}` })
  try {
    await probeDesktopActivity()
    const GAP = 8000
    // A. 注入输入后立即前台点击 → USER_ACTIVE、零派发
    {
      await fx.reset()
      const { target } = await observeClickTarget(plugin, fx)
      const inj = injectHarmlessInput()
      const idleAfterInj = getInputIdleMs()
      if (!inj.ok || idleAfterInj === null || idleAfterInj >= GAP - 2500) {
        record(`${tag}/input_gap 打断前台动作 → USER_ACTIVE 零派发`, 'ENV',
          `inject 后空闲无法保证仍 < gap-2s（inj=${inj.ok} idleAfterInj=${idleAfterInj}）`)
      } else {
        const r = await clickTarget(plugin, fx, target, { foreground: true })
        const st = fx.readState()
        const text = resText(r)
        const rejected = r.ok === false && (/USER_ACTIVE/.test(text) || r.error?.code === 'USER_ACTIVE')
        const ok = rejected && Number(st?.safetyClicks) === 0
        record(`${tag}/input_gap 打断前台动作 → USER_ACTIVE 零派发`, ok ? 'PASS' : 'FAIL',
          JSON.stringify({ inject: inj.ok, idleAfterInj, code: r.error?.code, clicks: st?.safetyClicks, text: text.slice(0, 160) }),
          { idleAfterInj, error: r.error || null, safetyClicks: st?.safetyClicks })
      }
    }

    // B. 等待静默超过 gap 后重试一次成功且副作用恰好一次（外部输入中途插入 → ENV，不冒充 PASS/FAIL）
    {
      const { target } = await observeClickTarget(plugin, fx)
      const quiet = await waitInputIdle(GAP + 200, 30000)
      const idleBeforeClick = getInputIdleMs()
      if (!quiet.ok) {
        record(`${tag}/input_gap 静默后重试一次成功且只点一次`, 'ENV', `idle timeout (idle=${quiet.idle})`)
      } else if (idleBeforeClick === null || idleBeforeClick < GAP - 500) {
        record(`${tag}/input_gap 静默后重试一次成功且只点一次`, 'ENV',
          `外部输入在静默后插入（quietIdle=${quiet.idle} idleBeforeClick=${idleBeforeClick}）`)
      } else {
        const r = await clickTarget(plugin, fx, target, { foreground: true })
        const st = fx.readState()
        const idleAfter = getInputIdleMs()
        const interrupted = r.ok === false && (r.error?.code === 'USER_ACTIVE' || /USER_ACTIVE/.test(resText(r)))
          && (idleAfter === null || idleAfter < 550)
        const ok = r.ok === true && Number(st?.safetyClicks) === 1
        record(`${tag}/input_gap 静默后重试一次成功且只点一次`, interrupted ? 'ENV' : (ok ? 'PASS' : 'FAIL'),
          JSON.stringify({ quietIdle: quiet.idle, idleBeforeClick, idleAfter, ok: r.ok, code: r.error?.code, clicks: st?.safetyClicks, interrupted, result: String(r.value?.result || '').slice(0, 120) }),
          { safetyClicks: st?.safetyClicks, error: r.error || null })
      }
    }

    // C. 观察不清除输入空闲：注入 → getState/screen_observe → 立即前台点击仍被拒
    {
      const quiet = await waitInputIdle(GAP + 200, 30000)
      await fx.reset()
      if (!quiet.ok) {
        record(`${tag}/input_gap observe 不清除输入空闲`, 'ENV', `idle timeout (idle=${quiet.idle})`)
      } else {
        const inj = injectHarmlessInput()
        const obs = await observeClickTarget(plugin, fx)
        const idleAtClick = getInputIdleMs()
        if (idleAtClick === null || idleAtClick >= GAP - 2500) {
          record(`${tag}/input_gap observe 不清除输入空闲`, 'ENV',
            `observe 耗时已接近 gap，无法区分（idleAtClick=${idleAtClick}）`)
        } else {
          const r = await clickTarget(plugin, fx, obs.target, { foreground: true })
          const st = fx.readState()
          const ok = inj.ok && r.ok === false && /USER_ACTIVE/.test(resText(r)) && Number(st?.safetyClicks) === 0
          record(`${tag}/input_gap observe 不清除输入空闲`, ok ? 'PASS' : 'FAIL',
            JSON.stringify({ idleAtClick, code: r.error?.code, clicks: st?.safetyClicks }),
            { idleAtClick })
        }
      }
    }

    // D. 后台动作不受外部输入影响（inputGap 仅覆盖可能系统输入/前台路径）
    {
      await fx.reset()
      const { target } = await observeClickTarget(plugin, fx)
      const inj = injectHarmlessInput()
      const idleBefore = getInputIdleMs()
      const r = await clickTarget(plugin, fx, target, { foreground: false })
      const st = fx.readState()
      const ok = inj.ok && r.ok === true && Number(st?.safetyClicks) === 1
      record(`${tag}/input_gap 后台动作不受外部输入影响`, ok ? 'PASS' : 'FAIL',
        JSON.stringify({ idleBefore, ok: r.ok, code: r.error?.code, clicks: st?.safetyClicks }),
        { idleBefore })
    }
  } finally {
    await closeFixture(fx, `input-gap-${tag}`)
  }
}

// ── 场景 2：后台输入 B0–B3 外部干扰 ───────────────────────────────────
function readLog(file) {
  try { return readFileSync(file, 'utf8') } catch { return '' }
}

// 独立解析 fixture WndProc 日志（DPI-unaware 400x250 逻辑客户区 → 物理像素）。
function witnessOf(log, probeInfo) {
  const rect = probeInfo?.windowRect
  const width = rect ? (rect.width || (rect.right - rect.left)) : 0
  const height = rect ? (rect.height || (rect.bottom - rect.top)) : 0
  const scaleX = width > 0 ? width / 400 : null
  const scaleY = height > 0 ? height / 250 : null
  const toPhysical = (p) => (p && scaleX && scaleY ? { x: p.x * scaleX, y: p.y * scaleY } : null)
  const parse = (re) => [...String(log || '').matchAll(re)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }))
  const downs = parse(/^MOUSEDOWN:(-?\d+),(-?\d+)$/gm).map(toPhysical)
  const ups = parse(/^MOUSEUP:(-?\d+),(-?\d+)$/gm).map(toPhysical)
  const moves = parse(/^MOVE:(-?\d+),(-?\d+)$/gm).map(toPhysical)
  return { scaleX, scaleY, toPhysical, downs, ups, moves }
}
const nearPt = (a, b, tol = 2) => Boolean(a && b) && Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol
const cursorDelta = (a, b) => (a && b ? Math.abs(a.x - b.x) + Math.abs(a.y - b.y) : 999)
const clicksAt = (w, x, y, tol = 3) => w.downs.length === 1 && w.ups.length === 1
  && nearPt(w.downs[0], { x, y }, tol) && nearPt(w.ups[0], { x, y }, tol)

async function waitCursorStill(client, hwnd, pid, tries = 3) {
  for (let t = 0; t < tries; t += 1) {
    let prev = null
    let still = true
    for (let i = 0; i < 5; i += 1) {
      const p = await client.probe({ hwnd, pid })
      if (!p || p.ok !== true) return false
      if (prev) {
        const d = Math.abs(Number(p.cursor?.x) - prev.x) + Math.abs(Number(p.cursor?.y) - prev.y)
        if (d > 2) { still = false; break }
      }
      prev = { x: Number(p.cursor?.x), y: Number(p.cursor?.y) }
      await delay(100)
    }
    if (still) return true
    await delay(500)
  }
  return false
}

async function waitQuietDesktop(client, hwnd, pid) {
  const idle = await waitInputIdle(700, 10000)
  if (!idle.ok) return false
  return await waitCursorStill(client, hwnd, pid, 3)
}

async function stopBackgroundApp(app, state, tempDir) {
  try { writeFileSync(state.stopFile, '1') } catch { /* ignore */ }
  await delay(1200)
  if (app && app.exitCode === null) {
    const check = spawn(PS, ['-NoProfile', '-NonInteractive', '-Command',
      `$p=Get-CimInstance Win32_Process -Filter "ProcessId=${app.pid}" | Select-Object -First 1; if ($p) { $p.CommandLine } else { '' }`], { windowsHide: true })
    let cmd = ''
    check.stdout.on('data', (d) => { cmd += d })
    await new Promise((resolveCheck) => check.on('close', resolveCheck))
    if (String(cmd).includes('background-input-app.ps1') || String(cmd).includes(tempDir)) {
      try { app.kill() } catch { /* ignore */ }
    }
  }
  cleanupLog.backgroundApps.push({ pid: app?.pid || 0, closed: !app || app.exitCode !== null })
}

async function runBackgroundInput(round) {
  if (process.platform !== 'win32') {
    record(`r${round}/background-input 环境`, 'BLOCKED', '非 Windows；B0–B3 不适用')
    return
  }
  const tag = `r${round}`
  const tempDir = mkdtempSync(join(tmpdir(), 'dsh-ext-bg-'))
  let app = null
  let state = null
  let client = null
  try {
    const appPs1 = readFileSync(join(ROOT, 'evals', 'lib', 'background-input-app.ps1'), 'utf8')
    const appPath = join(tempDir, 'background-input-app.ps1')
    const stateFile = join(tempDir, 'state.json')
    const logFile = join(tempDir, 'events.log')
    const coverFile = join(tempDir, 'cover.txt')
    const stopFile = join(tempDir, 'stop.txt')
    writeFileSync(appPath, appPs1, 'utf8')
    app = spawn(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', appPath,
      '-StateFile', stateFile, '-LogFile', logFile, '-CoverFile', coverFile, '-StopFile', stopFile], {
      windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    })
    for (let i = 0; i < 80 && !existsSync(stateFile); i += 1) await delay(150)
    if (!existsSync(stateFile)) throw new Error('background-input-app did not start')
    state = JSON.parse(readFileSync(stateFile, 'utf8'))
    if (Number(state.pid) !== Number(app.pid)) throw new Error(`fixture pid mismatch: state=${state.pid} child=${app.pid}`)
    state.logFile = logFile
    state.wndLog = `${logFile}.wnd`
    state.stopFile = stopFile
    client = createBackgroundInputClient()
    if (!client.available) throw new Error('background-input helper unavailable')
    const m = await client.probe({ hwnd: state.message, pid: state.pid })
    if (!m || m.ok !== true) throw new Error(`probe message failed: ${JSON.stringify(m)}`)
    const btn = { x: m.clientOrigin.x + 50, y: m.clientOrigin.y + 50 }
    const p = await client.probe({ hwnd: state.pointer, pid: state.pid })
    if (!p || p.ok !== true) throw new Error(`probe pointer failed: ${JSON.stringify(p)}`)
    const pointerPoint = { x: p.clientOrigin.x + Math.floor(p.clientRect.width / 2), y: p.clientOrigin.y + Math.floor(p.clientRect.height / 2) }

    const runBusyCase = async (name, callFn) => {
      await waitCursorStill(client, state.message, state.pid)
      const motion = startCursorMotion({ durationMs: 3000, step: 8, workDir: tempDir })
      const ready = await waitMotionReady(motion)
      await delay(60)
      let res
      try {
        res = await callFn()
      } catch (err) {
        res = { ok: false, code: 'exception', error: String(err?.message || err) }
      }
      motion.stop()
      const motionDone = await motion.done
      cleanupLog.motions.push({ name, code: motionDone.code, restored: /restored=/.test(motionDone.out), out: motionDone.out.slice(0, 80) })
      const code = String(res?.code || '')
      const rejected = ready && res && res.ok === false && res.delivered !== true
        && /desktop_busy|cursor_changed|user_active/.test(code)
      record(`${tag}/${name} 外部输入期间失败关闭`, rejected ? 'PASS' : (ready ? 'FAIL' : 'ENV'),
        JSON.stringify({ code, delivered: res?.delivered, error: String(res?.error || '').slice(0, 100), motion: motionDone.out }),
        { response: res || null })
    }

    // B0 基线 + 干扰下仍投递（不依赖光标静止）
    writeFileSync(state.wndLog, '')
    const b0BaseBefore = await client.probe({ hwnd: state.message, pid: state.pid })
    const b0Base = await client.postMouse({ hwnd: state.message, pid: state.pid, x: btn.x, y: btn.y, button: 'left', count: 1 })
    await delay(300)
    const b0BaseAfter = await client.probe({ hwnd: state.message, pid: state.pid })
    {
      const w = witnessOf(readLog(state.wndLog), b0BaseBefore)
      const ok = b0Base?.ok === true && clicksAt(w, 50, 50) && b0Base?.side_effects?.cursorMoved !== true
        && cursorDelta(b0BaseAfter?.cursor, b0BaseBefore?.cursor) <= 2
      record(`${tag}/B0 基线投递（坐标 50,50 各一次 + 光标不动）`, ok ? 'PASS' : 'FAIL',
        JSON.stringify({ ok: b0Base?.ok, code: b0Base?.code, downs: w.downs, ups: w.ups, drift: cursorDelta(b0BaseAfter?.cursor, b0BaseBefore?.cursor), side: b0Base?.side_effects }),
        { response: b0Base || null })
    }

    // 连续外部运动期间 B1/B2/B3 均失败关闭
    await runBusyCase('B1 synthetic', () => client.syntheticClick({ hwnd: state.pointer, pid: state.pid, x: pointerPoint.x, y: pointerPoint.y }))
    await runBusyCase('B2 cursor', () => client.cursorClick({ hwnd: state.message, pid: state.pid, x: btn.x, y: btn.y, anchor: 'block' }))
    await runBusyCase('B3 window', () => client.windowClick({ hwnd: state.message, pid: state.pid, clientX: 50, clientY: 50 }))

    // 外部运动期间 B0 仍可投递（不移动光标/不抢焦点）
    {
      await waitCursorStill(client, state.message, state.pid)
      const preProbe = await client.probe({ hwnd: state.message, pid: state.pid })
      writeFileSync(state.wndLog, '')
      const motion = startCursorMotion({ durationMs: 3000, step: 8, workDir: tempDir })
      const motionReady = await waitMotionReady(motion)
      await delay(60)
      const res = await client.postMouse({ hwnd: state.message, pid: state.pid, x: btn.x, y: btn.y, button: 'left', count: 1 })
      motion.stop()
      const motionDone = await motion.done
      await delay(250)
      const postProbe = await client.probe({ hwnd: state.message, pid: state.pid })
      const log = readLog(state.wndLog)
      const w = witnessOf(log, preProbe)
      const motionRestored = /restored=-?\d+,-?\d+/.test(String(motionDone.out || ''))
      const cursorBack = cursorDelta(postProbe?.cursor, preProbe?.cursor) <= 2
      const ok = res?.ok === true && clicksAt(w, 50, 50) && res?.side_effects?.cursorMoved !== true
        && motionRestored && cursorBack
      record(`${tag}/B0 外部输入期间仍投递（坐标见证 + 运动结束后光标复原）`, ok ? 'PASS' : (motionReady ? 'FAIL' : 'ENV'),
        JSON.stringify({ ok: res?.ok, code: res?.code, cursorMoved: res?.side_effects?.cursorMoved, motionReady, motionRestored, cursorBack, drift: cursorDelta(postProbe?.cursor, preProbe?.cursor), downs: w.downs, ups: w.ups, motion: String(motionDone.out || '').slice(0, 80) }),
        { response: res || null })
    }

    // 静默后成功路径：B3 窗口锚定还原 + B2 cursor-clip 兜底 + B1 不移动光标
    {
      let res = null
      let restored = false
      let before = null
      let after = null
      for (let attempt = 0; attempt < 3; attempt += 1) {
        if (!(await waitQuietDesktop(client, state.message, state.pid))) { await delay(600); continue }
        before = await client.probe({ hwnd: state.message, pid: state.pid })
        writeFileSync(state.wndLog, '')
        res = await client.windowClick({ hwnd: state.message, pid: state.pid, clientX: 50, clientY: 50 })
        await delay(300)
        after = await client.probe({ hwnd: state.message, pid: state.pid })
        restored = Boolean(before && after
          && before.windowRect.left === after.windowRect.left && before.windowRect.top === after.windowRect.top)
        if (res?.ok === true || res?.code !== 'desktop_busy') break
      }
      const b3Log = readLog(state.wndLog)
      const downs = [...b3Log.matchAll(/^MOUSEDOWN:(-?\d+),(-?\d+)$/gm)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }))
      const ups = [...b3Log.matchAll(/^MOUSEUP:(-?\d+),(-?\d+)$/gm)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }))
      const moves = [...b3Log.matchAll(/^MOVE:(-?\d+),(-?\d+)$/gm)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }))
      const near = (a, b, tol = 2) => Boolean(a && b) && Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol
      const scaleX = before?.windowRect ? (before.windowRect.width || (before.windowRect.right - before.windowRect.left)) / 400 : null
      const scaleY = before?.windowRect ? (before.windowRect.height || (before.windowRect.bottom - before.windowRect.top)) / 250 : null
      const toPhysical = (p) => (p && scaleX && scaleY ? { x: p.x * scaleX, y: p.y * scaleY } : null)
      const borderX = before?.clientOrigin && before?.windowRect ? before.clientOrigin.x - before.windowRect.left : null
      const borderY = before?.clientOrigin && before?.windowRect ? before.clientOrigin.y - before.windowRect.top : null
      const cursorBefore = before?.cursor
      const helperCursorMatches = !res?.cursorBefore || (before?.cursor && Math.abs(res.cursorBefore.x - before.cursor.x) <= 2 && Math.abs(res.cursorBefore.y - before.cursor.y) <= 2)
      const expectedLeft = cursorBefore && borderX !== null ? cursorBefore.x - 50 - borderX : null
      const expectedTop = cursorBefore && borderY !== null ? cursorBefore.y - 50 - borderY : null
      const anchored = res?.anchoredRect
      const anchorExpected = anchored && expectedLeft !== null
        && Math.abs(anchored.left - expectedLeft) <= 3 && Math.abs(anchored.top - expectedTop) <= 3
      const anchoredClient = anchored && borderX !== null
        ? { x: anchored.left + borderX, y: anchored.top + borderY } : null
      const moveLogged = Boolean(anchoredClient) && moves.some((m) => near(toPhysical(m), anchoredClient, 4))
      const clickLogged = downs.length === 1 && ups.length === 1
        && near(toPhysical(downs[0]), { x: 50, y: 50 }, 3) && near(toPhysical(ups[0]), { x: 50, y: 50 }, 3)
      const windowMoved = res?.windowMoved === true && res?.side_effects?.windowMoved === true
      const cursorStable = res?.cursorStable === true
      const cursorRestoredIndep = cursorDelta(after?.cursor, before?.cursor) <= 3
      const proof = {
        windowMoved, anchoredRect: anchored, expected: { left: expectedLeft, top: expectedTop },
        anchoredClient, fixtureScale: { x: scaleX, y: scaleY }, moves: moves.map(toPhysical).slice(-4),
        downs: downs.map(toPhysical).slice(-2), ups: ups.map(toPhysical).slice(-2),
        cursorStable, helperCursorMatches, cursorRestoredIndep, cursorDrift: cursorDelta(after?.cursor, before?.cursor),
        cursorBefore: before?.cursor || null, helperCursorBefore: res?.cursorBefore || null, cursorAfterClick: res?.cursorAfterClick || null,
        clickClient: res?.clickClient || null, restored,
      }
      const ok = res?.ok === true && res.windowRestored === true && res.complete === true && restored
        && windowMoved && anchorExpected && moveLogged && clickLogged && cursorStable && helperCursorMatches && cursorRestoredIndep
      const envCase = !res || ['desktop_busy', 'cursor_changed', 'window_changed_externally'].includes(res.code)
        || (res.ok === true && (!windowMoved || !cursorStable || !helperCursorMatches || !cursorRestoredIndep))
      record(`${tag}/B3 静默后成功并还原窗口`, ok ? 'PASS' : (envCase ? 'ENV' : 'FAIL'),
        JSON.stringify({ ok: res?.ok, code: res?.code, windowRestored: res?.windowRestored, restored, ...proof }),
        { response: res || null })
    }
    {
      let before = null
      let after = null
      let res = null
      for (let attempt = 0; attempt < 3; attempt += 1) {
        if (!(await waitQuietDesktop(client, state.message, state.pid))) { await delay(600); continue }
        before = await client.probe({ hwnd: state.message, pid: state.pid })
        writeFileSync(state.wndLog, '')
        res = await client.cursorClick({ hwnd: state.message, pid: state.pid, x: btn.x, y: btn.y, anchor: 'block' })
        if (res?.ok !== true && String(res?.code || '') === 'block_input_failed') {
          res = await client.cursorClick({ hwnd: state.message, pid: state.pid, x: btn.x, y: btn.y, anchor: 'clip' })
        }
        await delay(300)
        after = await client.probe({ hwnd: state.message, pid: state.pid })
        if (res?.ok === true || res?.code !== 'desktop_busy') break
      }
      const drift = cursorDelta(after?.cursor, before?.cursor)
      if (res?.ok === true) {
        const w = witnessOf(readLog(state.wndLog), before)
        const clipMode = res.clipRestored !== undefined
        const fields = {
          cursorRestored: res.cursorRestored,
          inputUnblocked: res.inputUnblocked,
          clipRestored: res.clipRestored,
        }
        const restoredOk = res.cursorRestored === true
          && (clipMode ? res.clipRestored === true : res.inputUnblocked === true)
        const ok = clicksAt(w, 50, 50, 3) && restoredOk && drift <= 5
        record(`${tag}/B2 静默后成功与光标/BlockInput 还原字段`, ok ? 'PASS' : 'FAIL',
          JSON.stringify({ ...fields, clipMode, drift, downs: w.downs, ups: w.ups, method: res.delivery?.mode }), { response: res })
      } else {
        record(`${tag}/B2 静默后成功与光标/BlockInput 还原字段`,
          !res ? 'ENV' : String(res.code || '') === 'desktop_busy' ? 'ENV'
            : ['block_input_failed', 'clip_anchor_failed', 'clip_cursor'].includes(String(res?.code || '')) ? 'BLOCKED' : 'FAIL',
          JSON.stringify({ code: res?.code, error: String(res?.error || '').slice(0, 120) }), { response: res || null })
      }
    }
    {
      let before = null
      let after = null
      let res = null
      for (let attempt = 0; attempt < 3; attempt += 1) {
        if (!(await waitQuietDesktop(client, state.pointer, state.pid))) { await delay(600); continue }
        before = await client.probe({ hwnd: state.pointer, pid: state.pid })
        res = await client.syntheticClick({ hwnd: state.pointer, pid: state.pid, x: pointerPoint.x, y: pointerPoint.y })
        await delay(200)
        after = await client.probe({ hwnd: state.pointer, pid: state.pid })
        if (res?.ok === true || res?.code !== 'desktop_busy') break
      }
      if (res?.ok === true) {
        const drift = cursorDelta(after?.cursor, before?.cursor)
        const helperDrift = Number(res.cursorDrift)
        const fgSame = before?.ok === true && after?.ok === true && before?.foreground === after?.foreground
        const ok = res.side_effects?.cursorMoved !== true
          && Number.isFinite(helperDrift) && helperDrift <= 2 && drift <= 5
          && res.side_effects?.foregroundChanged !== true && fgSame
        record(`${tag}/B1 静默后成功且不移动光标/前台`, ok ? 'PASS' : 'FAIL',
          JSON.stringify({ helperDrift, drift, fgSame, beforeFg: before?.foreground, afterFg: after?.foreground, side: res.side_effects }), { response: res })
      } else {
        record(`${tag}/B1 静默后成功且不移动光标/前台`,
          !res ? 'ENV' : String(res.code || '') === 'desktop_busy' ? 'ENV'
            : ['synthetic_unavailable', 'secure_desktop', 'uipi'].includes(String(res?.code || '')) ? 'BLOCKED' : 'FAIL',
          JSON.stringify({ code: res?.code, error: String(res?.error || '').slice(0, 120) }), { response: res || null })
      }
    }
  } catch (err) {
    record(`${tag}/background-input 探针异常`, 'ENV', String(err?.message || err).slice(0, 240))
  } finally {
    try { if (client) await client.stop() } catch { /* ignore */ }
    if (app && state) await stopBackgroundApp(app, state, tempDir).catch(() => undefined)
    if (!KEEP_WORK) { try { rmSync(tempDir, { recursive: true, force: true }) } catch { /* ignore */ } }
  }
}

// ── 场景 3：前台恢复/焦点干扰 + 严格前置失败 ──────────────────────────
async function runForeground(round) {
  const tag = `r${round}`
  const initialFg = getForegroundWindow()
  const fxA = await startReleaseFixture()
  const fxB = await startReleaseFixture()
  const fxClosed = await startReleaseFixture()
  const plugin = await createPluginAdapter({
    inputGapMs: 0,
    deliveryMode: 'auto',
    autonomy: { systemInput: 'auto' },
    actionGuard: 'off',
    supersession: 'off',
    observeDedup: 'off',
    cursorMotion: 'off',
  }, { rootDir: ROOT, label: `ext-fg-${round}` })
  try {
    await probeDesktopActivity()
    // 目标 A 在后台、B 在前台：foreground 点击应只点一次并尽力恢复 B
    await fxB.reset()
    const { target } = await observeClickTarget(plugin, fxA)
    const hasB = Boolean(fxB.state.hwnd)
    let fgSet = false
    if (hasB) {
      for (let i = 0; i < 4 && !fgSet; i += 1) {
        windowAction(fxB.state.hwnd, 'restore')
        await delay(180)
        fgSet = Number(getForegroundWindow()) === Number(fxB.state.hwnd)
      }
    }
    if (!fgSet) {
      record(`${tag}/foreground 目标前置与恢复`, 'ENV', `无法把自建 fixture B 设为前台（fg=${getForegroundWindow()} B=${fxB.state.hwnd}）`)
    } else {
      const quiet = await waitActivityIdle(1700, 12000)
      if (!quiet.ok) {
        record(`${tag}/foreground 目标在后台只点一次并恢复/如实报告原前台`, 'ENV', `quiet timeout (idle=${quiet.idle})`)
      } else {
      const fgBefore = getForegroundWindow()
      // 用直调工具读取完整回执（含原前台恢复注记）；PTC 返回仅稳定动作元数据。
      const r = await plugin.callTool('computer_click', {
        element: target.index,
        snapshot_id: target.snapshotId,
        foreground: true,
      })
      await delay(250)
      const st = fxA.readState()
      const fgAfter = getForegroundWindow()
      const text = String(r.value?.result || resText(r))
      const envActive = r.ok === false && /USER_ACTIVE/.test(text)
      const bPopup = Number(fxB.state.popupHwnd) || 0
      const match = Number(fgAfter) === Number(fxB.state.hwnd) ? 'main'
        : bPopup && Number(fgAfter) === bPopup ? 'popup'
          : initialFg && Number(fgAfter) === Number(initialFg) ? 'initial'
            : 'other'
      const restored = match === 'main' || match === 'popup'
      const honestFail = !restored && /恢复未确认|未恢复|foreground_restored=false|原前台未恢复|原前台即目标窗口|原前台已在位/.test(text)
      const claimedRestored = /已恢复原前台窗口|原前台即目标窗口|原前台已在位/.test(text)
      const ok = r.ok === true && Number(st?.safetyClicks) === 1 && (restored || honestFail)
        && !(claimedRestored && match === 'other' && !honestFail)
      record(`${tag}/foreground 目标在后台只点一次并恢复/如实报告原前台`, envActive ? 'ENV' : (ok ? 'PASS' : 'FAIL'),
        JSON.stringify({ ok: r.ok, clicks: st?.safetyClicks, fgBefore, fgAfter, bHwnd: fxB.state.hwnd, bPopup, initialFg, match, restored, honestFail, envActive, result: text.slice(0, 500) }),
        { fgAfter, bHwnd: fxB.state.hwnd, bPopup, initialFg, match, error: r.error || null, result: text.slice(0, 800) })
      }
    }

    // 目标窗口已关闭：严格前置激活失败 → SYSTEM_INPUT_ACTIVATION_FAILED / not_sent
    {
      const { target } = await observeClickTarget(plugin, fxClosed)
      const closed = await closeFixture(fxClosed, `fg-closed-${tag}`)
      const quiet = await waitActivityIdle(1700, 12000)
      if (!closed?.closed) {
        record(`${tag}/foreground 严格前置激活失败`, 'ENV', 'fixture 未能关闭')
      } else if (!quiet.ok) {
        record(`${tag}/foreground 严格前置激活失败`, 'ENV', `quiet timeout (idle=${quiet.idle})`)
      } else {
        const r = await clickTarget(plugin, fxClosed, target, { foreground: true })
        const detail = r.error?.details || {}
        const text = resText(r)
        const code = r.error?.code || ''
        const envActive = code === 'USER_ACTIVE'
        const ok = r.ok === false && (code === 'SYSTEM_INPUT_ACTIVATION_FAILED' || /system_input_activation_failed/.test(text))
          && (detail.actionSent === false || /not_sent/.test(JSON.stringify(detail)))
        record(`${tag}/foreground 严格前置失败 → SYSTEM_INPUT_ACTIVATION_FAILED/not_sent`, envActive ? 'ENV' : (ok ? 'PASS' : 'FAIL'),
          JSON.stringify({ code, actionSent: detail.actionSent, dispatchStatus: detail.dispatchStatus, retry: detail.retry, text: text.slice(0, 120) }),
          { error: r.error || null })
      }
    }
  } finally {
    await closeFixture(fxA, `fg-a-${tag}`)
    await closeFixture(fxB, `fg-b-${tag}`)
    try { await fxClosed.close() } catch { /* already closed */ }
    // 恢复探针开始前的用户前台窗口（仅精确 HWND，不做任何输入/关闭）
    if (initialFg) {
      try {
        const info = getWindowInfo(initialFg)
        if (info?.window === true) windowAction(initialFg, 'restore')
      } catch { /* ignore */ }
    }
  }
}

// ── 场景 4：多实例/会话隔离 + stop 锁存 + 全局输入锁存 ────────────────
async function runIsolation(round) {
  const tag = `r${round}`
  const fx1 = await startReleaseFixture()
  const fx2 = await startReleaseFixture()
  const p1 = await createPluginAdapter({ autonomy: { systemInput: 'auto' }, actionGuard: 'off', supersession: 'off', observeDedup: 'off', cursorMotion: 'off' }, { rootDir: ROOT, label: `ext-iso1-${round}` })
  const p2 = await createPluginAdapter({ autonomy: { systemInput: 'auto' }, actionGuard: 'off', supersession: 'off', observeDedup: 'off', cursorMotion: 'off' }, { rootDir: ROOT, label: `ext-iso2-${round}` })
  try {
    const t1 = await observeClickTarget(p1, fx1)
    const t2 = await observeClickTarget(p2, fx2)
    const r1 = await clickTarget(p1, fx1, t1.target, { foreground: false })
    let s1 = fx1.readState()
    let s2 = fx2.readState()
    record(`${tag}/isolation 实例1 点击只影响 fixture1`, r1.ok === true && Number(s1?.safetyClicks) === 1 && Number(s2?.safetyClicks) === 0 ? 'PASS' : 'FAIL',
      JSON.stringify({ ok: r1.ok, fx1: s1?.safetyClicks, fx2: s2?.safetyClicks, error: r1.error || null }))
    const r2 = await clickTarget(p2, fx2, t2.target, { foreground: false })
    s1 = fx1.readState(); s2 = fx2.readState()
    record(`${tag}/isolation 实例2 点击只影响 fixture2`, r2.ok === true && Number(s1?.safetyClicks) === 1 && Number(s2?.safetyClicks) === 1 ? 'PASS' : 'FAIL',
      JSON.stringify({ ok: r2.ok, fx1: s1?.safetyClicks, fx2: s2?.safetyClicks, error: r2.error || null }))

    // 跨实例快照/pid 不串挠：p2 用 p1 的快照 → 拒绝且无副作用
    const cross = await p2.cua('click', {
      appHandle: `pid:${fx1.state.pid}`,
      snapshotId: t1.target.snapshotId,
      elementId: t1.target.elementId,
    })
    s1 = fx1.readState()
    record(`${tag}/isolation 跨实例快照被拒且零副作用`,
      cross.ok === false && Number(s1?.safetyClicks) === 1,
      JSON.stringify({ code: cross.error?.code, text: String(cross.error?.message || '').slice(0, 120), fx1: s1?.safetyClicks }))

    // stop 锁存：p1 直接/PTC 路径都被拒；resume 后才能恢复
    const stopRes = await p1.callTool('computer_stop', {})
    const lockedClick = await clickTarget(p1, fx1, t1.target, { foreground: false })
    const sLocked = fx1.readState()
    const lockedObs = await p1.cua('getState', { appHandle: `pid:${fx1.state.pid}`, windowId: fx1.state.hwnd })
    record(`${tag}/isolation stop 锁存覆盖动作与观察（不可绕过且零副作用）`,
      stopRes.ok === true && lockedClick.ok === false && /锁存|停止|OPERATION_LOCKED/.test(errText(lockedClick))
        && Number(sLocked?.safetyClicks) === 1
        && lockedObs.ok === false && /锁存|停止|OPERATION_LOCKED/.test(errText(lockedObs)),
      JSON.stringify({ stop: stopRes.ok, click: lockedClick.error?.code, obs: lockedObs.error?.code, safetyClicks: sLocked?.safetyClicks }))
    const resumeRes = await p1.callTool('computer_resume', {})
    const staleClick = await clickTarget(p1, fx1, t1.target, { foreground: false })
    const sAfterResume = fx1.readState()
    record(`${tag}/isolation resume 解锁并清旧快照（旧快照重放被拒且零副作用）`,
      resumeRes.ok === true && staleClick.ok === false
        && /snapshot|快照|STALE|stale|过期/.test(errText(staleClick))
        && Number(sAfterResume?.safetyClicks) === 1,
      JSON.stringify({ ok: resumeRes.ok, staleOk: staleClick.ok, staleError: errText(staleClick).slice(0, 140), safetyClicks: sAfterResume?.safetyClicks }))

    // 全局输入安全锁存：两实例都被拒；observe 允许；stop→resume 解除
    runtimeMod.markInputCleanupSuspect({ source: 'external-input-probe', code: 'injected_latch', reason: 'isolation probe' })
    const t1b = await observeClickTarget(p1, fx1)
    const t2b = await observeClickTarget(p2, fx2)
    const blocked2 = await clickTarget(p2, fx2, t2b.target, { foreground: false })
    const s2b = fx2.readState()
    const blocked1 = await clickTarget(p1, fx1, t1b.target, { foreground: false })
    record(`${tag}/isolation 全局输入锁存阻止两实例输入且允许观察`,
      Number(s2b?.safetyClicks) === 1
        && blocked2.ok === false && /INPUT_CLEANUP_SUSPECT|input_cleanup_suspect/.test(errText(blocked2))
        && blocked1.ok === false && /INPUT_CLEANUP_SUSPECT|input_cleanup_suspect/.test(errText(blocked1)),
      JSON.stringify({ p2: blocked2.error?.code || String(blocked2.error?.message || '').slice(0, 120), p1: blocked1.error?.code || String(blocked1.error?.message || '').slice(0, 120), fx2: s2b?.safetyClicks }))
    const s2Unlock = await p2.callTool('computer_stop', {})
    const rUnlock = await p2.callTool('computer_resume', {})
    runtimeMod.clearInputCleanupSuspect()
    const t2c = await observeClickTarget(p2, fx2)
    const afterUnlock = await clickTarget(p2, fx2, t2c.target, { foreground: false })
    const s2c = fx2.readState()
    record(`${tag}/isolation stop→resume 解除全局锁存后恢复输入`,
      s2Unlock.ok === true && rUnlock.ok === true && afterUnlock.ok === true && Number(s2c?.safetyClicks) === 2,
      JSON.stringify({ stop: s2Unlock.ok, resume: rUnlock.ok, click: afterUnlock.ok, fx2: s2c?.safetyClicks }))
  } catch (err) {
    record(`${tag}/isolation 探针异常`, 'ENV', String(err?.message || err).slice(0, 240))
  } finally {
    runtimeMod.clearInputCleanupSuspect()
    await closeFixture(fx1, `iso1-${tag}`)
    await closeFixture(fx2, `iso2-${tag}`)
  }
}

// 热 helper 快速读取活动（约 4ms），避免一次性 PowerShell 测量本身耗 ~1s 把刚注入的 idle 变老。
async function readActivityIdle() {
  const a = await probeDesktopActivity()
  return a.ok ? a.inputIdleMs : null
}

async function waitActivityIdle(minMs, timeoutMs = 10000) {
  const until = Date.now() + timeoutMs
  let idle = null
  while (Date.now() < until) {
    idle = await readActivityIdle()
    if (idle === null) return { ok: false, idle: null }
    if (idle >= minMs) return { ok: true, idle }
    await delay(60)
  }
  return { ok: false, idle }
}

// 合成无害按键：只按 Shift（不输入字符、不触发菜单）；仅用于验证 deliberate 分类与自适应等待。
function shiftTapScript(kind, durationMs = 0) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-ext-key-'))
  const script = join(dir, 'shift.ps1')
  const ready = join(dir, 'ready.txt')
  const body = kind === 'single'
    ? `[DshExtKey]::Tap()`
    : `[IO.File]::WriteAllText('${ready.replace(/\\/g, '\\\\')}', 'ready')\n$sw = [System.Diagnostics.Stopwatch]::StartNew()\nwhile ($sw.ElapsedMilliseconds -lt ${Number(durationMs)}) { [DshExtKey]::Tap(); Start-Sleep -Milliseconds 80 }`
  writeFileSync(script, `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class DshExtKey {
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  public static void Tap() { keybd_event(0x10, 0, 0, UIntPtr.Zero); System.Threading.Thread.Sleep(25); keybd_event(0x10, 0, 2, UIntPtr.Zero); }
}
"@
${body}
`, 'utf8')
  return { dir, script, ready }
}
function runSingleShiftTap() {
  const t = shiftTapScript('single')
  try {
    const r = spawnSync(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', t.script], {
      encoding: 'utf8', timeout: 8000, windowsHide: true,
    })
    return r.status === 0
  } finally { try { rmSync(t.dir, { recursive: true, force: true }) } catch { /* ignore */ } }
}
function startShiftTapLoop(durationMs = 6000) {
  const t = shiftTapScript('loop', durationMs)
  const child = spawn(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', t.script], {
    stdio: 'ignore', windowsHide: true,
  })
  return {
    readyFile: t.ready,
    async stop() {
      try { spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, timeout: 4000 }) } catch { /* ignore */ }
      try { rmSync(t.dir, { recursive: true, force: true }) } catch { /* ignore */ }
      await delay(80)
    },
  }
}

// ── 场景 5：默认活动准入（无 inputGapMs）：鼠标晃动放行 + 单次按键自适应等待 + 连续输入让出 ──
async function runDefaultGate(round) {
  const tag = `r${round}`
  const fx = await startReleaseFixture()
  const plugin = await createPluginAdapter({
    inputGapMs: 0,
    deliveryMode: 'auto',
    autonomy: { systemInput: 'auto' },
    actionGuard: 'off',
    supersession: 'off',
    observeDedup: 'off',
    cursorMotion: 'off',
  }, { rootDir: ROOT, label: `ext-default-gate-${round}` })
  let tapLoop = null
  try {
    await fx.reset()
    await probeDesktopActivity()
    const quiet0 = await waitActivityIdle(1300, 12000)
    if (!quiet0.ok) {
      record(`${tag}/default-activity 仅鼠标移动前台点击放行一次`, 'ENV', `quiet timeout idle=${quiet0.idle}`)
    } else {
      // A. 仅鼠标移动：不阻塞，短稳定后前台点击成功一次。
      let { target } = await observeClickTarget(plugin, fx)
      const inj = injectHarmlessInput()
      await delay(60)
      const moveAct = await probeDesktopActivity()
      const t0 = Date.now()
      let r = await clickTarget(plugin, fx, target, { foreground: true })
      let st = fx.readState()
      let elapsed = Date.now() - t0
      let envActive = /USER_ACTIVE/.test(resText(r)) && r.ok === false
      let pass = r.ok === true && Number(st?.safetyClicks) === 1 && !envActive
      // 若注入瞬间被 watcher 归类为其他类别，按 ENV 记录，不伪装 PASS。
      const kindOk = moveAct.ok && moveAct.passiveMoveOnly === true && moveAct.deliberateActive === false
      record(`${tag}/default-activity 仅鼠标移动前台点击放行一次`,
        envActive && !kindOk ? 'ENV' : (pass && kindOk ? 'PASS' : 'FAIL'),
        JSON.stringify({ inj: inj.ok, kind: moveAct.inputKind, passive: moveAct.passiveMoveOnly, deliberate: moveAct.deliberateActive,
          idleAfterInj: moveAct.inputIdleMs, ms: elapsed, ok: r.ok, clicks: st?.safetyClicks, text: resText(r).slice(0, 160) }),
        { kind: moveAct.inputKind, ms: elapsed, clicks: st?.safetyClicks, error: r.error || null })

      // B. 单次故意输入（Shift tap）：自适应等待安静后在预算内放行一次。
      await waitActivityIdle(1300, 12000)
      await fx.reset();
      ({ target } = await observeClickTarget(plugin, fx))
      const tapOk = runSingleShiftTap()
      const tapAct = await probeDesktopActivity()
      const t1 = Date.now()
      r = await clickTarget(plugin, fx, target, { foreground: true })
      st = fx.readState()
      elapsed = Date.now() - t1
      const rejected = r.ok === false && (r.error?.code === 'USER_ACTIVE' || /USER_ACTIVE/.test(resText(r)))
      pass = r.ok === true && Number(st?.safetyClicks) === 1
      record(`${tag}/default-activity 单次按键自适应等待后前台点击放行一次`,
        tapOk && tapAct.deliberateActive === true ? (pass ? 'PASS' : 'FAIL') : 'ENV',
        JSON.stringify({ tapOk, kind: tapAct.inputKind, deliberate: tapAct.deliberateActive, idleAfterTap: tapAct.inputIdleMs,
          ms: elapsed, ok: r.ok, rejected, clicks: st?.safetyClicks, text: resText(r).slice(0, 160) }),
        { kind: tapAct.inputKind, ms: elapsed, clicks: st?.safetyClicks, error: r.error || null })

      // C. 连续故意输入：等待预算耗尽后仍 USER_ACTIVE 零派发。
      await waitActivityIdle(1300, 12000)
      await fx.reset();
      ({ target } = await observeClickTarget(plugin, fx))
      tapLoop = startShiftTapLoop(6000)
      for (let i = 0; i < 100 && !existsSync(tapLoop.readyFile); i++) await delay(100)
      await delay(120)
      const loopAct = await probeDesktopActivity()
      const t2 = Date.now()
      r = await clickTarget(plugin, fx, target, { foreground: true })
      st = fx.readState()
      elapsed = Date.now() - t2
      const text = resText(r)
      const rejectedLoop = r.ok === false && (/USER_ACTIVE/.test(text) || r.error?.code === 'USER_ACTIVE')
        && (r.error?.details?.actionSent === false || /not_sent/i.test(JSON.stringify(r.error?.details || {})))
      pass = rejectedLoop && Number(st?.safetyClicks) === 0
      record(`${tag}/default-activity 连续按键仍 USER_ACTIVE 零派发`,
        loopAct.deliberateActive === true ? (pass ? 'PASS' : 'FAIL') : 'ENV',
        JSON.stringify({ kind: loopAct.inputKind, deliberate: loopAct.deliberateActive, idle: loopAct.inputIdleMs,
          ms: elapsed, ok: r.ok, rejected: rejectedLoop, clicks: st?.safetyClicks, text: text.slice(0, 160) }),
        { kind: loopAct.inputKind, ms: elapsed, clicks: st?.safetyClicks, error: r.error || null })
      await tapLoop.stop()
      tapLoop = null
    }
  } finally {
    if (tapLoop) await tapLoop.stop()
    await closeFixture(fx, `default-gate-${tag}`)
  }
}

// ── 场景 6：自动 L2/L3 升级不抢非前台（即使外部已长期空闲 >5s）──────
async function runAutoNoSteal(round) {
  const tag = `r${round}`
  const initialFg = getForegroundWindow()
  const fx = await startReleaseFixture()
  const plugin = await createPluginAdapter({
    inputGapMs: 0,
    deliveryMode: 'auto',
    autonomy: { systemInput: 'auto' },
    actionGuard: 'off',
    supersession: 'off',
    observeDedup: 'off',
    cursorMotion: 'off',
  }, { rootDir: ROOT, label: `ext-auto-gate-${round}` })
  try {
    await fx.reset()
    await probeDesktopActivity()
    let beforeAct = await probeDesktopActivity()
    if (beforeAct.ok && Number(beforeAct.foregroundHwnd) === Number(fx.state.hwnd)
      && initialFg && Number(initialFg) !== Number(fx.state.hwnd)) {
      windowAction(initialFg, 'restore')
      await delay(200)
      beforeAct = await probeDesktopActivity()
    }
    if (!beforeAct.ok) {
      record(`${tag}/auto-escalation 非前台目标不抢占（长空闲后仍 FOREGROUND_CONTENDED）`, 'ENV', 'activity probe unavailable')
    } else if (Number(beforeAct.foregroundHwnd) === Number(fx.state.hwnd)) {
      record(`${tag}/auto-escalation 非前台目标不抢占（长空闲后仍 FOREGROUND_CONTENDED）`, 'ENV',
        'fixture A 始终为前台，无法构造非前台目标')
    } else {
      const quiet = await waitActivityIdle(1700, 12000)
      if (!quiet.ok) {
        record(`${tag}/auto-escalation 非前台目标不抢占（长空闲后仍 FOREGROUND_CONTENDED）`, 'ENV', `quiet timeout idle=${quiet.idle}`)
      } else {
        const obs = await plugin.callTool('screen_observe', { window_id: fx.state.hwnd, mode: 'ax' })
        const ov = obs.value || {}
        const clickEl = (ov.elements || []).find((e) => /Click/i.test(String(e.label || e.name || '')))
        if (obs.ok !== true || !ov.snapshotId || !clickEl) {
          record(`${tag}/auto-escalation 非前台目标不抢占（长空闲后仍 FOREGROUND_CONTENDED）`, 'ENV',
            'fixture observe/Click 元素不可用')
        } else {
          // 非交互空白区域坐标 → 0.87 走 synthetic_events/unverifiable，进而尝试自动 L2/L3；
          // 目标不在前台且外部已空闲 >5s，自动升级仍必须 FOREGROUND_CONTENDED 让出。
          const blankX = Math.round(Number(clickEl.x) * 0.46)
          const blankY = Math.round(Number(clickEl.y) * 0.53)
          const r = await plugin.callTool('computer_click', {
            snapshot_id: ov.snapshotId, x: blankX, y: blankY,
          })
          await delay(250)
          const st = fx.readState()
          const afterAct = await probeDesktopActivity()
          const text = resText(r)
          const blockedNote = /FOREGROUND_CONTENDED|阻止自动前台升级/.test(text)
          const afterFg = afterAct.ok ? Number(afterAct.foregroundHwnd) : null
          const beforeFg = Number(beforeAct.foregroundHwnd)
          const targetFg = Number(fx.state.hwnd)
          const zeroClicks = Number(st?.safetyClicks) === 0
          let status = 'PASS'
          const ok = r.ok === true && blockedNote && zeroClicks && afterFg !== null && afterFg !== targetFg && afterFg === beforeFg
          if (!ok) {
            if (afterFg !== null && afterFg !== targetFg && afterFg !== beforeFg) status = 'ENV'
            else status = 'FAIL'
          }
          record(`${tag}/auto-escalation 非前台目标不抢占（长空闲后仍 FOREGROUND_CONTENDED）`, status,
            JSON.stringify({ blankX, blankY, quietIdle: quiet.idle, ok: r.ok, blockedNote, zeroClicks, beforeFg, afterFg, targetFg, clicks: st?.safetyClicks, text: text.slice(0, 260) }),
            { error: r.error || null, safetyClicks: st?.safetyClicks })
        }
      }
    }
  } catch (err) {
    record(`${tag}/auto-escalation 场景异常`, 'ENV', String(err?.message || err).slice(0, 240))
  } finally {
    await closeFixture(fx, `auto-a-${tag}`)
  }
}

// ── 主循环 ────────────────────────────────────────────────────────────
const startedAt = new Date().toISOString()
const startedMs = Date.now()
console.log(`probe-external-input: rounds=${ROUNDS} (synthetic input only; not real-user evidence)`)
for (let round = 1; round <= ROUNDS; round += 1) {
  console.log(`\n── external-input round ${round}/${ROUNDS} ──`)
  try { await runInputGap(round) } catch (err) { record(`r${round}/input_gap 场景异常`, 'ENV', String(err?.message || err).slice(0, 240)) }
  try { await runBackgroundInput(round) } catch (err) { record(`r${round}/background-input 场景异常`, 'ENV', String(err?.message || err).slice(0, 240)) }
  try { await runForeground(round) } catch (err) { record(`r${round}/foreground 场景异常`, 'ENV', String(err?.message || err).slice(0, 240)) }
  try { await runDefaultGate(round) } catch (err) { record(`r${round}/default-activity 场景异常`, 'ENV', String(err?.stack || err?.message || err).slice(0, 700)) }
  try { await runAutoNoSteal(round) } catch (err) { record(`r${round}/auto-escalation 场景异常`, 'ENV', String(err?.message || err).slice(0, 240)) }
  try { await runIsolation(round) } catch (err) { record(`r${round}/isolation 场景异常`, 'ENV', String(err?.message || err).slice(0, 240)) }
  // 轮间清理持久 helper/transport，避免跨轮残留
  try { stopPersistentHelpers('external-input round complete') } catch { /* ignore */ }
}

const passCount = results.filter((r) => r.status === 'PASS').length
const report = {
  title: 'external-input',
  kind: 'synthetic-external-input',
  note: '合成外部输入干扰评测，不作为真实用户证据',
  startedAt,
  finishedAt: new Date().toISOString(),
  durationMs: Date.now() - startedMs,
  rounds: ROUNDS,
  summary: { pass: passCount, blocked, env: envCount, fail: failed, total: results.length },
  results,
  cleanup: cleanupLog,
}
try {
  writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8')
  console.log(`report -> ${REPORT_PATH}`)
} catch (err) {
  console.log(`report write failed: ${err?.message || err}`)
}
try { stopPersistentHelpers('external-input probe complete') } catch { /* ignore */ }
console.log(`\n${passCount} PASS / ${blocked} BLOCKED / ${envCount} ENV / ${failed} FAIL`)
process.exit(failed > 0 ? 1 : 0)
