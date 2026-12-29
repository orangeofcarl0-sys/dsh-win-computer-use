/**
 * 真机探针：实验性后台输入通道（B0/B1/B2/B3）。
 *
 * 自建一个 WinForms 消息窗口 + 一个 RegisterTouchWindow 的原生窗口 + 遮挡窗口；
 * 直接调用 lib/backgroundInput.js 的真实 helper，验证：
 *  - B0 posted click/text/key（不移动光标）
 *  - B1 synthetic touch click（不移动光标）；遮挡时失败关闭
 *  - B2 cursor anchored（BlockInput 在部分会话不可用 → BLOCKED，不冒充 PASS）
 *  - B3 window anchored（点击后窗口还原、光标不动）
 *
 * 清理只按本探针的 HWND / 子进程 PID，不按进程名杀；不加入 npm test。
 */
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createBackgroundInputClient } from '../lib/backgroundInput.js'

const isWin = process.platform === 'win32'
const results = []
let failed = 0
let blocked = 0

function record(name, status, detail = '', data = undefined) {
  results.push({ name, status, detail, data })
  if (status === 'FAIL') failed++
  if (status === 'BLOCKED') blocked++
  const icon = status === 'PASS' ? '✅' : status === 'BLOCKED' ? '⛔' : '❌'
  console.log(`${icon} ${name}${detail ? ` — ${detail}` : ''}`)
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function psQuote(s) {
  return `'${String(s).replace(/'/g, "''")}'`
}

function amElevated() {
  try {
    const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      '([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)',
    ], { encoding: 'utf8', timeout: 10000, windowsHide: true })
    return /true/i.test(String(out))
  } catch {
    return false
  }
}

/**
 * --elevated: run the whole probe in an elevated child (UAC). Strict B2 needs
 * a High IL/UIAccess process; self-elevating the probe is safer than adding a
 * production elevation path. The child writes its stdout to a temp file.
 */
async function relaunchElevated() {
  const dir = mkdtempSync(join(tmpdir(), 's4-bg-elev-'))
  const outFile = join(dir, 'out.txt')
  const errFile = join(dir, 'err.txt')
  const childScript = join(dir, 'child.ps1')
  const launcher = join(dir, 'launch.ps1')
  const script = fileURLToPath(import.meta.url)
  const root = dirname(script)
  // -Verb RunAs cannot be combined with -RedirectStandardOutput (different
  // Start-Process parameter sets), so the elevated child redirects internally.
  writeFileSync(childScript, [
    '$ErrorActionPreference = "Stop"',
    `Set-Location -LiteralPath ${psQuote(root)}`,
    // Decode Node's UTF-8 on the pipeline; PowerShell 5.1 file redirection would
    // otherwise write UTF-16 and the parent would read mojibake.
    '[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)',
    '$OutputEncoding = [Console]::OutputEncoding',
    `$stdout = & ${psQuote(process.execPath)} ${psQuote(script)} --elevated-child 2>&1 | Out-String`,
    `[IO.File]::WriteAllText(${psQuote(outFile)}, $stdout, (New-Object System.Text.UTF8Encoding($false)))`,
    'exit $LASTEXITCODE',
    '',
  ].join('\n'), 'utf8')
  const childArgs = `-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${childScript}"`
  writeFileSync(launcher, [
    '$ErrorActionPreference = "Stop"',
    `$p = Start-Process -FilePath ${psQuote('powershell.exe')} -ArgumentList ${psQuote(childArgs)} -WorkingDirectory ${psQuote(root)} -Verb RunAs -Wait -PassThru -WindowStyle Hidden`,
    'exit $p.ExitCode',
    '',
  ].join('\n'), 'utf8')
  const result = await new Promise((resolve) => {
    let settled = false
    let timer = null
    const finish = (v) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      resolve(v)
    }
    const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', launcher], {
      windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    })
    let err = ''
    ps.stderr.on('data', (d) => { err += d })
    ps.on('error', (e) => finish({ code: -1, err: String(e.message || e) }))
    ps.on('close', (code) => finish({ code, err }))
    timer = setTimeout(() => {
      try { ps.kill() } catch { /* ignore */ }
      finish({ code: -2, err: 'timeout waiting for UAC/result (180s)' })
    }, 180000)
  })
  const out = existsSync(outFile) ? readFileSync(outFile, 'utf8') : ''
  const err = [existsSync(errFile) ? readFileSync(errFile, 'utf8') : '', result.err].filter(Boolean).join('\n')
  if (out) process.stdout.write(out)
  if (err) process.stderr.write(err)
  if (!out) {
    console.log('⛔ 提权运行未返回结果（UAC 被取消或超时）；严格 B2 保持 BLOCKED')
  }
  if (!process.env.S4_KEEP) {
    try { rmSync(dir, { recursive: true, force: true }) } catch { /* ignore */ }
  } else {
    console.log(`S4_KEEP: elevated probe files in ${dir}`)
  }
  return out ? Number(result.code) || 0 : 0
}

if (isWin && process.argv.includes('--elevated') && !process.argv.includes('--elevated-child') && !amElevated()) {
  const code = await relaunchElevated()
  process.exit(code)
}

function readLog(file) {
  try { return readFileSync(file, 'utf8') } catch { return '' }
}

// 独立解析 fixture WndProc 日志。fixture 为 DPI-unaware（400x250 逻辑窗口），
// 日志中的客户区坐标需按 windowRect/400、windowRect/250 换算为物理像素。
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
  const chars = [...String(log || '').matchAll(/^CHAR:(\d+)$/gm)].map((m) => Number(m[1]))
  const keys = [...String(log || '').matchAll(/^KEYDOWN:(\d+)$/gm)].map((m) => Number(m[1]))
  const borderX = probeInfo?.clientOrigin && rect ? probeInfo.clientOrigin.x - rect.left : null
  const borderY = probeInfo?.clientOrigin && rect ? probeInfo.clientOrigin.y - rect.top : null
  return { scaleX, scaleY, toPhysical, downs, ups, moves, chars, keys, borderX, borderY }
}
const nearPt = (a, b, tol = 2) => Boolean(a && b) && Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol
const cursorDelta = (a, b) => (a && b ? Math.abs(a.x - b.x) + Math.abs(a.y - b.y) : 999)

/**
 * Wait until the physical cursor is still for ~0.7s. Dirty desktops otherwise
 * flip B1/B3 to BLOCKED or make the helper return desktop_busy; retry a few times.
 */
async function waitQuiet(hwnd, pid, tries = 3) {
  for (let t = 0; t < tries; t += 1) {
    let prev = null
    let still = true
    for (let i = 0; i < 6; i += 1) {
      const p = await client.probe({ hwnd, pid })
      if (!p || p.ok !== true) return false
      if (prev) {
        const d = Math.abs(Number(p.cursor?.x) - prev.x) + Math.abs(Number(p.cursor?.y) - prev.y)
        if (d > 2) { still = false; break }
      }
      prev = { x: Number(p.cursor?.x), y: Number(p.cursor?.y) }
      await sleep(120)
    }
    if (still) return true
    await sleep(800)
  }
  return false
}

const appPs1 = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'lib', 'background-input-app.ps1'), 'utf8')

function findWindowPid(hwnd) {
  return new Promise((resolve) => {
    const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$h=[int64]${hwnd}; $p=Get-Process | Where-Object { $_.MainWindowHandle -eq $h } | Select-Object -First 1; if ($p) { $p.Id } else { '' }`], { windowsHide: true })
    let out = ''
    ps.stdout.on('data', (d) => { out += d })
    ps.on('close', () => resolve(Number(String(out).trim()) || 0))
    ps.on('error', () => resolve(0))
  })
}

async function stopApp(app, state, tempDir) {
  try { writeFileSync(state.stopFile, '1') } catch { /* ignore */ }
  await sleep(1200)
  if (app.exitCode === null) {
    // Only kill our own app process after verifying the command line contains this probe's app.ps1.
    const check = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$p=Get-CimInstance Win32_Process -Filter "ProcessId=${app.pid}" | Select-Object -First 1; if ($p) { $p.CommandLine } else { '' }`], { windowsHide: true })
    let cmd = ''
    check.stdout.on('data', (d) => { cmd += d })
    await new Promise((resolve) => check.on('close', resolve))
    if (String(cmd).includes('probe-background-input-app.ps1') || String(cmd).includes(tempDir)) {
      try { app.kill() } catch { /* ignore */ }
    }
  }
}

let tempDir = ''
let app = null
let client = null
let state = null
try {
  if (!isWin) {
    record('环境', 'BLOCKED', '非 Windows；后台输入 helper 不适用')
    throw Object.assign(new Error('non-windows'), { blocked: true })
  }
  tempDir = mkdtempSync(join(tmpdir(), 's4-background-input-'))
  const appPath = join(tempDir, 'probe-background-input-app.ps1')
  const stateFile = join(tempDir, 'state.json')
  const logFile = join(tempDir, 'events.log')
  const coverFile = join(tempDir, 'cover.txt')
  const stopFile = join(tempDir, 'stop.txt')
  writeFileSync(appPath, appPs1, 'utf8')
  app = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', appPath,
    '-StateFile', stateFile, '-LogFile', logFile, '-CoverFile', coverFile, '-StopFile', stopFile], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  })
  let appOut = ''
  app.stdout.on('data', (d) => { appOut += d })
  app.stderr.on('data', (d) => { appOut += d })
  for (let i = 0; i < 80; i += 1) {
    if (existsSync(stateFile)) break
    await sleep(200)
  }
  if (!existsSync(stateFile)) throw new Error(`probe app did not start: ${appOut.slice(0, 400)}`)
  state = JSON.parse(readFileSync(stateFile, 'utf8'))
  if (Number(state.pid) !== Number(app.pid)) throw new Error(`fixture pid mismatch: state=${state.pid} child=${app.pid}`)
  state.logFile = logFile
  state.wndLog = logFile + '.wnd'
  state.touchOnlyLog = logFile + '.touch'
  state.mouseOnlyLog = logFile + '.mouse'
  state.coverFile = coverFile
  state.stopFile = stopFile

  client = createBackgroundInputClient()
  if (!client.available) throw new Error('background-input helper unavailable (tools/background-input.ps1 missing)')

  const m = await client.probe({ hwnd: state.message, pid: state.pid })
  if (!m || m.ok !== true) throw new Error(`probe message failed: ${JSON.stringify(m)}`)
  const btn = { x: m.clientOrigin.x + 50, y: m.clientOrigin.y + 50 }
  const edit = { x: m.clientOrigin.x + 50, y: m.clientOrigin.y + 120 }
  const cursor0 = `${m.cursor.x},${m.cursor.y}`
  record('自建窗口', 'PASS', `message=${state.message} pointer=${state.pointer} pid=${state.pid} origin=${m.clientOrigin.x},${m.clientOrigin.y} rect=${m.windowRect.left},${m.windowRect.top}`)

  writeFileSync(logFile, '')
  const b0 = await client.postMouse({ hwnd: state.message, pid: state.pid, x: btn.x, y: btn.y, button: 'left', count: 1 })
  await sleep(350)
  {
    const wlog = witnessOf(readLog(state.wndLog), m)
    const clickOk = b0?.ok === true && wlog.downs.length === 1 && wlog.ups.length === 1
      && nearPt(wlog.downs[0], { x: 50, y: 50 }, 3) && nearPt(wlog.ups[0], { x: 50, y: 50 }, 3)
    record('B0 posted click（独立坐标见证 50,50 各一次）', clickOk ? 'PASS' : 'FAIL',
      JSON.stringify({ ok: b0?.ok, code: b0?.code, scale: [wlog.scaleX, wlog.scaleY], downs: wlog.downs, ups: wlog.ups, log: readLog(state.wndLog).slice(-120) }))
  }

  const text = Buffer.from('probe', 'utf8').toString('base64')
  writeFileSync(state.wndLog, '')
  const bt = await client.postText({ hwnd: state.message, pid: state.pid, hasPoint: true, x: edit.x, y: edit.y, textB64: text, append: true })
  await sleep(400)
  {
    const wlog = witnessOf(readLog(state.wndLog), m)
    const expectedChars = [...'probe'].map((c) => c.charCodeAt(0))
    const textOk = bt?.ok === true && JSON.stringify(wlog.chars) === JSON.stringify(expectedChars)
    record('B0 posted text（CHAR 序列精确匹配 probe）', textOk ? 'PASS' : 'FAIL',
      JSON.stringify({ ok: bt?.ok, code: bt?.code, chars: wlog.chars, expected: expectedChars, log: readLog(state.wndLog).slice(-120) }))
  }

  writeFileSync(state.wndLog, '')
  const focusClick = await client.postMouse({ hwnd: state.message, pid: state.pid, x: edit.x, y: edit.y, button: 'left', count: 1 })
  const bk = await client.postKey({ hwnd: state.message, pid: state.pid, vk: 0x41, extended: false })
  await sleep(350)
  {
    const wlog = witnessOf(readLog(state.wndLog), m)
    const keyOk = focusClick?.ok === true && bk?.ok === true
      && wlog.keys.length === 1 && wlog.keys[0] === 65
    record('B0 posted key（恰好一次 KEYDOWN:65）', keyOk ? 'PASS' : 'FAIL',
      JSON.stringify({ ok: bk?.ok, code: bk?.code, keys: wlog.keys, downs: wlog.downs.length, log: readLog(state.wndLog).slice(-120) }))
  }

  const m2 = await client.probe({ hwnd: state.message, pid: state.pid })
  const b0Moved = [b0, bt, bk].some((x) => x?.side_effects?.cursorMoved === true)
  const b0Drift = cursorDelta(m2?.cursor, m?.cursor)
  if (b0Moved) record('B0 不移动光标', 'FAIL', `helper 报告 cursorMoved=true; cursor0=${cursor0} now=${m2?.cursor?.x},${m2?.cursor?.y}`)
  else if (m2?.ok === true && b0Drift <= 2) record('B0 不移动光标', 'PASS', `cursor0=${cursor0} now=${m2?.cursor?.x},${m2?.cursor?.y} drift=${b0Drift}`)
  else record('B0 不移动光标', 'BLOCKED', `独立探针漂移 ${b0Drift}px（cursor0=${cursor0} now=${m2?.cursor?.x},${m2?.cursor?.y}），无法归因`)

  const p = await client.probe({ hwnd: state.pointer, pid: state.pid })
  if (!p || p.ok !== true) throw new Error(`probe pointer failed: ${JSON.stringify(p)}`)
  const pc = { x: p.clientOrigin.x + Math.floor(p.clientRect.width / 2), y: p.clientOrigin.y + Math.floor(p.clientRect.height / 2) }
  writeFileSync(state.wndLog, '')
  const pm = await client.postMouse({ hwnd: state.pointer, pid: state.pid, x: pc.x, y: pc.y, button: 'left', count: 1 })
  await sleep(300)
  {
    const pwlog = witnessOf(readLog(state.wndLog), p)
    const expectPointer = { x: pc.x - Number(p.clientOrigin?.x || 0), y: pc.y - Number(p.clientOrigin?.y || 0) }
    const reachOk = pm?.ok === true && pwlog.downs.length === 1 && pwlog.ups.length === 1
      && nearPt(pwlog.downs[0], expectPointer, 4) && nearPt(pwlog.ups[0], expectPointer, 4)
    record('pointer WndProc 可达', reachOk ? 'PASS' : 'FAIL',
      JSON.stringify({ ok: pm?.ok, code: pm?.code, expectPointer, downs: pwlog.downs, ups: pwlog.ups, log: readLog(state.wndLog).slice(-200) }) + ' wnd=' + state.wndLog + ' app=' + JSON.stringify(appOut.slice(-300)))
  }
  await waitQuiet(state.pointer, state.pid)
  writeFileSync(state.wndLog, '')
  const s1 = await client.syntheticClick({ hwnd: state.pointer, pid: state.pid, x: pc.x, y: pc.y })
  await sleep(350)
  const b1log = readLog(state.wndLog)
  if (s1?.ok && /TOUCHDOWN|WMTOUCH/.test(b1log)) record('B1 synthetic touch', 'PASS', JSON.stringify(s1) + ' log=' + JSON.stringify(b1log.slice(-200)))
  else if (s1?.code === 'desktop_busy') record('B1 synthetic touch', 'BLOCKED', '静默预检失败（桌面光标仍在移动）：' + JSON.stringify(s1))
  else record('B1 synthetic touch', 'FAIL', JSON.stringify(s1) + ' log=' + JSON.stringify(b1log.slice(-200)))
  const p2 = await client.probe({ hwnd: state.pointer, pid: state.pid })
  const b1Drift = cursorDelta(p2?.cursor, p?.cursor)
  const helperDrift = Number(s1?.cursorDrift)
  // 两侧证据都必须支持“未移动光标”：helper 自采样 ≤2px 且独立探针 ≤5px。
  if (s1?.side_effects?.cursorMoved === true) {
    record('B1 不移动光标', 'FAIL', JSON.stringify({ p: p?.cursor, p2: p2?.cursor, drift: b1Drift, helperDrift, side: s1?.side_effects }))
  } else if (Number.isFinite(helperDrift) && helperDrift <= 2 && b1Drift <= 5) {
    record('B1 不移动光标', 'PASS', JSON.stringify({ helperDrift, externalDrift: b1Drift, before: s1?.cursorBefore, after: s1?.cursorAfter }))
  } else {
    record('B1 不移动光标', 'BLOCKED', JSON.stringify({ helperDrift, externalDrift: b1Drift, p: p?.cursor, p2: p2?.cursor, reason: 'helper 或独立探针漂移超阈值，无法归因' }))
  }
  if (s1?.side_effects?.foregroundChanged === true) record('B1 不改变前台', 'FAIL', JSON.stringify(s1.side_effects))
  else if (!p2 || p2.ok !== true) record('B1 不改变前台', 'BLOCKED', '后置 probe 失败，无法独立确认前台')
  else if (p2.foreground !== p.foreground) record('B1 不改变前台', 'BLOCKED', `helper 报告 foregroundChanged=false，但 probe 观测变化：${p.foreground} -> ${p2.foreground}`)
  else record('B1 不改变前台', 'PASS', `foreground=${p.foreground}`)

  // B1 对只处理 WM_TOUCH 的目标：合成 pointer 是否被系统转换为 WM_TOUCH，只做事实记录。
  const t = await client.probe({ hwnd: state.touchOnly, pid: state.pid })
  if (!t || t.ok !== true) throw new Error(`probe touchOnly failed: ${JSON.stringify(t)}`)
  const tc = { x: t.clientOrigin.x + Math.floor(t.clientRect.width / 2), y: t.clientOrigin.y + Math.floor(t.clientRect.height / 2) }
  await waitQuiet(state.touchOnly, state.pid)
  writeFileSync(state.touchOnlyLog, '')
  const st = await client.syntheticClick({ hwnd: state.touchOnly, pid: state.pid, x: tc.x, y: tc.y })
  await sleep(350)
  const tlog = readLog(state.touchOnlyLog)
  if (st?.ok && /WMTOUCH/.test(tlog)) record('B1 WM_TOUCH-only 目标', 'PASS', JSON.stringify(st) + ' log=' + JSON.stringify(tlog.slice(-120)))
  else if (st?.code === 'desktop_busy') record('B1 WM_TOUCH-only 目标', 'BLOCKED', '静默预检失败：' + JSON.stringify(st))
  else if (st?.ok === false) record('B1 WM_TOUCH-only 目标', 'BLOCKED', 'helper 拒绝/不可用；未证明 WM_TOUCH 转换：' + JSON.stringify(st))
  else record('B1 WM_TOUCH-only 目标', 'BLOCKED', '合成 pointer 未转换为 WM_TOUCH；目标不支持 B1：' + JSON.stringify({ st, log: tlog.slice(-120) }))

  // B1 对未注册触控的普通窗口：系统是否把合成 pointer 提升为鼠标消息。
  const mo = await client.probe({ hwnd: state.mouseOnly, pid: state.pid })
  if (!mo || mo.ok !== true) {
    record('B1 普通窗口鼠标提升', 'BLOCKED', `probe mouseOnly failed: ${JSON.stringify(mo)}`)
  } else {
    const mc = { x: mo.clientOrigin.x + Math.floor(mo.clientRect.width / 2), y: mo.clientOrigin.y + Math.floor(mo.clientRect.height / 2) }
    await waitQuiet(state.mouseOnly, state.pid)
    writeFileSync(state.mouseOnlyLog, '')
    const sm = await client.syntheticClick({ hwnd: state.mouseOnly, pid: state.pid, x: mc.x, y: mc.y, anchor: false })
    await sleep(350)
    const mlog = readLog(state.mouseOnlyLog)
    if (sm?.ok && /MOUSEDOWN/.test(mlog)) {
      record('B1 普通窗口鼠标提升', 'PASS', '无 anchor 单点合成触控被系统提升为鼠标消息；应用语义仍未验证：' + JSON.stringify(sm) + ' log=' + JSON.stringify(mlog.slice(-120)))
    } else if (sm?.code === 'desktop_busy') {
      record('B1 普通窗口鼠标提升', 'BLOCKED', '静默预检失败：' + JSON.stringify(sm))
    } else if (sm?.ok === false) {
      record('B1 普通窗口鼠标提升', 'BLOCKED', 'helper 拒绝：' + JSON.stringify(sm))
    } else {
      record('B1 普通窗口鼠标提升', 'BLOCKED', '未收到 MOUSEDOWN/MOUSEUP；普通窗口不外推：' + JSON.stringify({ sm, log: mlog.slice(-120) }))
    }
  }

  await waitQuiet(state.pointer, state.pid)
  writeFileSync(coverFile, '1')
  await sleep(500)
  const s2 = await client.syntheticClick({ hwnd: state.pointer, pid: state.pid, x: pc.x, y: pc.y })
  if (s2 && s2.ok === false && s2.code === 'occluded') record('B1 遮挡失败关闭', 'PASS', JSON.stringify(s2))
  else if (s2 && s2.code === 'desktop_busy') record('B1 遮挡失败关闭', 'BLOCKED', '静默预检失败：' + JSON.stringify(s2))
  else if (s2 && (s2.code === 'secure_desktop' || s2.code === 'uipi')) record('B1 遮挡失败关闭', 'BLOCKED', '输入桌面/完整性变化；失败关闭：' + JSON.stringify(s2))
  else record('B1 遮挡失败关闭', 'FAIL', JSON.stringify(s2))
  writeFileSync(coverFile, '0')
  await sleep(300)

  await waitQuiet(state.message, state.pid)
  const b2Before = await client.probe({ hwnd: state.message, pid: state.pid })
  writeFileSync(state.wndLog, '')
  const c = await client.cursorClick({ hwnd: state.message, pid: state.pid, x: btn.x, y: btn.y, anchor: 'block' })
  await sleep(300)
  const b2After = await client.probe({ hwnd: state.message, pid: state.pid })
  const clog = readLog(state.wndLog)
  if (c?.ok === true) {
      const cw = witnessOf(clog, b2Before)
      const expectClient = { x: btn.x - Number(b2Before?.clientOrigin?.x || 0), y: btn.y - Number(b2Before?.clientOrigin?.y || 0) }
      const coordOk = cw.downs.length === 1 && cw.ups.length === 1
        && nearPt(cw.downs[0], expectClient, 4) && nearPt(cw.ups[0], expectClient, 4)
      const driftOk = cursorDelta(b2After?.cursor, b2Before?.cursor) <= 3
      record('B2 cursor anchored (BlockInput)', coordOk && driftOk && c.cursorRestored === true && c.inputUnblocked === true ? 'PASS' : 'FAIL',
        JSON.stringify({ coordOk, expectClient, driftOk, drift: cursorDelta(b2After?.cursor, b2Before?.cursor), cursorRestored: c.cursorRestored, inputUnblocked: c.inputUnblocked, downs: cw.downs, ups: cw.ups, response: c }))
    } else if (c?.code === 'block_input_failed') {
    const diag = c.diagnostics || {}
    record('B2 cursor anchored (BlockInput)', 'BLOCKED',
      `BlockInput 被拒 win32=${c.win32Error ?? '?'} elevated=${diag.helperElevated} uiAccess=${diag.helperUIAccess} session=${diag.helperSessionId}/${diag.activeConsoleSessionId} desktop=${diag.inputDesktop || diag.threadDesktop || '?'}`)
    await waitQuiet(state.message, state.pid)
    writeFileSync(state.wndLog, '')
    const clipBefore = await client.probe({ hwnd: state.message, pid: state.pid })
    const cc = await client.cursorClick({ hwnd: state.message, pid: state.pid, x: btn.x, y: btn.y, anchor: 'clip' })
    await sleep(300)
    const clipAfter = await client.probe({ hwnd: state.message, pid: state.pid })
    const cliplog = readLog(state.wndLog)
    if (cc?.ok === true) {
      const cw = witnessOf(cliplog, clipBefore)
      const expectClient = { x: btn.x - Number(clipBefore?.clientOrigin?.x || 0), y: btn.y - Number(clipBefore?.clientOrigin?.y || 0) }
      const coordOk = cw.downs.length === 1 && cw.ups.length === 1
        && nearPt(cw.downs[0], expectClient, 4) && nearPt(cw.ups[0], expectClient, 4)
      const driftOk = cursorDelta(clipAfter?.cursor, clipBefore?.cursor) <= 3
      const clipOk = coordOk && driftOk && cc.clipRestored === true && cc.cursorRestored === true
      record('B2 cursor-clip anchored', clipOk ? 'PASS' : 'FAIL',
        JSON.stringify({ coordOk, expectClient, driftOk, drift: cursorDelta(clipAfter?.cursor, clipBefore?.cursor), clipRestored: cc.clipRestored, cursorRestored: cc.cursorRestored, downs: cw.downs, ups: cw.ups, response: cc }))
    } else if (cc?.code === 'desktop_busy' || cc?.code === 'clip_anchor_failed' || cc?.code === 'secure_desktop' || cc?.code === 'uipi' || cc?.code === 'clip_cursor') {
      record('B2 cursor-clip anchored', 'BLOCKED', 'ClipCursor 替代锚定失败关闭；未冒充 PASS：' + JSON.stringify(cc))
    } else {
      record('B2 cursor-clip anchored', 'FAIL', JSON.stringify(cc))
    }
  } else if (c?.code === 'desktop_busy') {
    record('B2 cursor anchored (BlockInput)', 'BLOCKED', '静默预检失败（桌面光标仍在移动）：' + JSON.stringify(c))
  } else if (c?.code === 'secure_desktop' || c?.code === 'uipi') {
    record('B2 cursor anchored (BlockInput)', 'BLOCKED', '输入桌面/完整性变化；失败关闭：' + JSON.stringify(c))
  } else {
    record('B2 cursor anchored (BlockInput)', 'FAIL', JSON.stringify(c))
  }

  await waitQuiet(state.message, state.pid)
  const before = await client.probe({ hwnd: state.message, pid: state.pid })
  writeFileSync(state.wndLog, '')
  const w = await client.windowClick({ hwnd: state.message, pid: state.pid, clientX: 50, clientY: 50 })
  await sleep(350)
  const after = await client.probe({ hwnd: state.message, pid: state.pid })
  const restored = before && after && before.windowRect.left === after.windowRect.left && before.windowRect.top === after.windowRect.top
  // 独立见证：不仅看回执/还原，还要证明窗口真的被移动（moved）、MOVE 日志落到预期锚点、
  // MOUSEDOWN/MOUSEUP 落在请求的客户区坐标，且点击瞬间光标未漂移；否则不记 PASS。
  const b3Log = readLog(state.wndLog)
  const downs = [...b3Log.matchAll(/^MOUSEDOWN:(-?\d+),(-?\d+)$/gm)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }))
  const ups = [...b3Log.matchAll(/^MOUSEUP:(-?\d+),(-?\d+)$/gm)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }))
  const moves = [...b3Log.matchAll(/^MOVE:(-?\d+),(-?\d+)$/gm)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }))
  const near = (a, b, tol = 2) => Boolean(a && b) && Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol
  // Fixture PowerShell is DPI-unaware: its WndProc lParam coordinates are logical pixels at the
  // fixture's scale (window created 400x250 logical). Convert witness logs to physical pixels.
  const scaleX = before?.windowRect ? (before.windowRect.width || (before.windowRect.right - before.windowRect.left)) / 400 : null
  const scaleY = before?.windowRect ? (before.windowRect.height || (before.windowRect.bottom - before.windowRect.top)) / 250 : null
  const toPhysical = (p) => (p && scaleX && scaleY ? { x: p.x * scaleX, y: p.y * scaleY } : null)
  const borderX = before?.clientOrigin && before?.windowRect ? before.clientOrigin.x - before.windowRect.left : null
  const borderY = before?.clientOrigin && before?.windowRect ? before.clientOrigin.y - before.windowRect.top : null
  const cursorBefore = before?.cursor
  const helperCursorMatches = !w?.cursorBefore || (before?.cursor && Math.abs(w.cursorBefore.x - before.cursor.x) <= 2 && Math.abs(w.cursorBefore.y - before.cursor.y) <= 2)
  const expectedLeft = cursorBefore && borderX !== null ? cursorBefore.x - 50 - borderX : null
  const expectedTop = cursorBefore && borderY !== null ? cursorBefore.y - 50 - borderY : null
  const anchored = w?.anchoredRect
  const anchorExpected = anchored && expectedLeft !== null
    && Math.abs(anchored.left - expectedLeft) <= 3 && Math.abs(anchored.top - expectedTop) <= 3
  const anchoredClient = anchored && borderX !== null
    ? { x: anchored.left + borderX, y: anchored.top + borderY } : null
  const moveLogged = Boolean(anchoredClient) && moves.some((m) => near(toPhysical(m), anchoredClient, 4))
  const clickLogged = downs.length === 1 && ups.length === 1
    && near(toPhysical(downs[0]), { x: 50, y: 50 }, 3) && near(toPhysical(ups[0]), { x: 50, y: 50 }, 3)
  const windowMoved = w?.windowMoved === true && w?.side_effects?.windowMoved === true
  const cursorStable = w?.cursorStable === true
  const cursorRestoredIndep = cursorDelta(after?.cursor, before?.cursor) <= 3
  const b3Proof = {
    windowMoved, anchoredRect: anchored, expected: { left: expectedLeft, top: expectedTop },
    anchoredClient, fixtureScale: { x: scaleX, y: scaleY }, moves: moves.map(toPhysical).slice(-4),
    downs: downs.map(toPhysical).slice(-2), ups: ups.map(toPhysical).slice(-2),
    cursorStable, helperCursorMatches, cursorRestoredIndep,
    cursorDrift: cursorDelta(after?.cursor, before?.cursor),
    cursorBefore: before?.cursor || null, helperCursorBefore: w?.cursorBefore || null, cursorAfterClick: w?.cursorAfterClick || null,
    clickClient: w?.clickClient || null, restored,
  }
  if (w?.ok === true && w.windowRestored === true && w.complete === true && restored
    && windowMoved && anchorExpected && moveLogged && clickLogged && cursorStable && helperCursorMatches && cursorRestoredIndep) {
    record('B3 window anchored', 'PASS', JSON.stringify({ ...b3Proof, response: w }))
  } else if (w?.ok === true && !windowMoved) {
    record('B3 window anchored', 'BLOCKED',
      '目标窗口已在目标锚点（windowMoved=false），未实际验证移动/还原路径，不记 PASS：' + JSON.stringify(b3Proof))
  } else if (w?.ok === true && (!cursorStable || !cursorRestoredIndep || !helperCursorMatches)) {
    record('B3 window anchored', 'BLOCKED',
      '点击瞬间/还原后光标不稳定或 helper cursorBefore 与独立探针不一致；不记 PASS：' + JSON.stringify(b3Proof))
  } else if (w?.ok === true && w?.warning_code === 'window_changed_externally') {
    record('B3 window anchored', 'BLOCKED', '点击后窗口被外部移动；未抢回，不冒充 PASS：' + JSON.stringify(w))
  } else if (['window_move_failed', 'cursor_changed', 'secure_desktop', 'uipi', 'desktop_busy', 'window_changed_externally', 'window_not_movable', 'clip_cursor'].includes(w?.code)) {
    record('B3 window anchored', 'BLOCKED', '脏桌面/输入桌面变化导致失败关闭；未发送点击，不冒充 PASS：' + JSON.stringify(w))
  } else {
    record('B3 window anchored', 'FAIL', JSON.stringify({ proof: b3Proof, response: w }) + ' log=' + JSON.stringify(b3Log.slice(-240)))
  }
} catch (err) {
  if (!err?.blocked) record('探针异常', 'FAIL', String(err?.message || err).slice(0, 400))
} finally {
  try { if (client) await client.stop() } catch { /* ignore */ }
  if (app && state) await stopApp(app, state, tempDir).catch(() => undefined)
  if (tempDir) {
    try { rmSync(tempDir, { recursive: true, force: true }) } catch { /* ignore */ }
  }
}

console.log(`\n${results.filter((x) => x.status === 'PASS').length} PASS / ${blocked} BLOCKED / ${failed} FAIL`)
console.log(`JSON ${JSON.stringify({ title: 'background-input', results })}`)
process.exit(failed > 0 ? 1 : 0)
