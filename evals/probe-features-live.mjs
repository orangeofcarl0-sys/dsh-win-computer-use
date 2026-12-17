/**
 * probe-features-live.mjs — 真机探针：阶段 1–3 新特性（不进 npm 包）。
 *
 * 自建 WinForms fixture（主窗口 + owned popup 窗口），不选择/关闭任何用户窗口；
 * 结束时按精确 HWND/PID 清理 fixture 与临时目录。报告只写 stdout（或 --out 指向 %TEMP%）。
 *
 * 覆盖：screen_observe(OCR / SoM 标注 / 原生图) → 动作后 settle/observe_after/expect_effect →
 *   verify_region 像素 changed → visual_expect(text_contains / region_changed) →
 *   computer_wait_for(visual_expect) → computer_batch(dry_run + 实际) →
 *   computer_popup(list + capture + OCR) → 默认 off 零视觉 helper（单独检查配置拒绝）。
 *
 * 运行：node evals/probe-features-live.mjs
 */
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const TITLE = `S4-FEATURES-${Date.now().toString().slice(-6)}`
const POPUP_TITLE = `S4-POPUP-${Date.now().toString().slice(-6)}`
const work = mkdtempSync(join(tmpdir(), 's4-features-'))
const fixturePath = join(work, 'fixture.ps1')
const readyPath = join(work, 'ready.txt')
const resultPath = join(work, 'clicks.txt')
writeFileSync(fixturePath, `param([string]$ReadyFile, [string]$ResultFile)
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'
$form = New-Object System.Windows.Forms.Form
$form.Text = '${TITLE}'
$form.Width = 720
$form.Height = 460
$form.StartPosition = 'Manual'
$form.Left = 220
$form.Top = 140
$form.BackColor = [System.Drawing.Color]::White
$state = @{ toggled = $false }
$clickCount = 0
$label = New-Object System.Windows.Forms.Label
$label.Name = 'FeatureLabel'
$label.Text = 'HELLO-ALPHA'
$label.Font = New-Object System.Drawing.Font('Segoe UI', 30, [System.Drawing.FontStyle]::Bold)
$label.AutoSize = $true
$label.Left = 32
$label.Top = 36
$label.BackColor = [System.Drawing.Color]::White
$form.Controls.Add($label)
$btn = New-Object System.Windows.Forms.Button
$btn.Text = 'Change'
$btn.Width = 180
$btn.Height = 64
$btn.Left = 32
$btn.Top = 150
$btn.Add_Click({
  $clickCount++
  if ($state.toggled) {
    $label.Text = 'HELLO-ALPHA'
    $label.BackColor = [System.Drawing.Color]::White
    $label.ForeColor = [System.Drawing.Color]::Black
    $state.toggled = $false
  } else {
    $label.Text = 'WORLD-BETA'
    $label.BackColor = [System.Drawing.Color]::Yellow
    $label.ForeColor = [System.Drawing.Color]::Blue
    $state.toggled = $true
  }
  Add-Content -Path $ResultFile -Value ("click=" + $clickCount + " toggled=" + $state.toggled)
})
$form.Controls.Add($btn)
$popup = New-Object System.Windows.Forms.Form
$popup.Text = '${POPUP_TITLE}'
$popup.Width = 320
$popup.Height = 180
$popup.StartPosition = 'Manual'
$popup.Left = 520
$popup.Top = 520
$popup.Owner = $form
$pl = New-Object System.Windows.Forms.Label
$pl.Text = 'POPUP-TEXT-77'
$pl.Font = New-Object System.Drawing.Font('Segoe UI', 18, [System.Drawing.FontStyle]::Bold)
$pl.AutoSize = $true
$pl.Left = 24
$pl.Top = 30
$popup.Controls.Add($pl)
$form.Add_Shown({
  $popup.Show($form)
  Set-Content -Path $ReadyFile -Value ("ready " + $form.Handle)
})
[System.Windows.Forms.Application]::Run($form)
`)

const results = []
let failures = 0
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail: String(detail || '').slice(0, 300) })
  if (!ok) failures++
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ' — ' + String(detail).slice(0, 180) : ''}`)
}

const fixture = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', fixturePath, '-ReadyFile', readyPath, '-ResultFile', resultPath], {
  stdio: 'ignore', windowsHide: false,
})
const fixturePid = fixture.pid
const ps = (script) => execFileSync('powershell.exe', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).trim()

let plugin = null
let defs = null
let exec = null
const call = async (name, args = {}) => {
  const def = defs.get(name)
  if (!def) throw new Error('missing tool ' + name)
  return def.execute(args, exec)
}
const cleanupFixture = () => {
  try {
    ps(`Add-Type -AssemblyName UIAutomationClient; Add-Type -AssemblyName UIAutomationTypes; $wins=[System.Windows.Automation.AutomationElement]::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition); foreach($w in $wins){ try { if($w.Current.ProcessId -eq ${fixturePid} -and ($w.Current.Name -like '*${TITLE}*' -or $w.Current.Name -like '*${POPUP_TITLE}*')){ $p=$w.GetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern); $p.Close() } } catch {} }`)
    delay(600)
  } catch { /* ignore */ }
  try { fixture.kill() } catch { /* exact spawned pid only */ }
  try { rmSync(work, { recursive: true, force: true }) } catch { /* ignore */ }
}

try {
  // wait fixture ready
  let ready = false
  for (let i = 0; i < 60; i++) {
    try { if (readFileSync(readyPath, 'utf8').includes('ready')) { ready = true; break } } catch { /* wait */ }
    await delay(250)
  }
  check('fixture 启动（精确 pid + 自建窗口）', ready, `pid=${fixturePid}`)
  if (!ready) throw new Error('fixture not ready')

  const mod = await import(pathToFileURL(join(root, 'index.js')).href)
  plugin = mod.default
  const attachments = {
    imageLimits: { maxImageBytes: 5e6, maxImagePixels: 4e7, maxImagesPerMessage: 20, maxMessageImageBytes: 1e8, mediaTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] },
    saved: [],
    async saveImage(input) {
      const id = 'sha256:' + String(this.saved.length).padStart(64, '0')
      this.saved.push({ id, name: input.name, bytes: input.data.byteLength })
      return { attachmentId: id, mediaType: input.mediaType, bytes: input.data.byteLength, width: 1, height: 1, name: input.name }
    },
    async validateImage() {},
    async readImage(ref) { return { ref, data: new Uint8Array([1]) } },
  }
  const services = {
    attachments,
    llm: { async resolveModelInfo(provider, model) { return { provider, id: model, inputModalities: ['text', 'image'] } }, async * stream() { throw new Error('stub') } },
    approval: { async request() { return 'allowed-once' } },
  }
  const registered = new Map()
  const ctx = {
    get: (n) => services[n],
    logger: { info() {}, warn() {}, error() {} },
    tools: { register(def) { registered.set(def.name, def); return () => registered.delete(def.name) } },
    effect() {},
  }
  plugin.apply(ctx, {
    ttlMs: 60000, maxElements: 120, observeDedup: 'off', passwordScan: 'off',
    surfaceMode: 'dispatcher', deliveryMode: 'background', cursorMotion: 'off', actionGuard: 'off',
    verifyAfterAction: 'off', imageDedup: 'off', batchMode: 'on', visualEnhance: 'auto', hostWindowGuard: 'auto',
  })
  defs = new Map(mod.toolDefinitions().map((d) => [d.name, d]))
  exec = {
    agent: { id: 'probe-features', options: { provider: 'p', model: 'm' }, session: { requestHeader: () => ({ config: { provider: 'p', model: 'm' } }) } },
    signal: new AbortController().signal,
  }

  // discover fixture window id
  const { cuaCall } = await import(pathToFileURL(join(root, 'lib', 'cua.js')).href)
  let win = null; let popupWin = null
  for (let i = 0; i < 40 && !win; i++) {
    const list = await cuaCall('list_windows', { on_screen_only: true }).catch(() => null)
    const ws = list?.windows || []
    win = ws.find((w) => Number(w.pid) === fixturePid && String(w.title || '').includes(TITLE)) || null
    popupWin = ws.find((w) => String(w.title || '').includes(POPUP_TITLE)) || null
    if (!win) await delay(250)
  }
  check('驱动发现 fixture 主窗口', Boolean(win), win ? `pid=${win.pid} window_id=${win.window_id} title=${win.title}` : 'not found')
  if (!win) throw new Error('fixture window not listed by driver')
  const windowId = Number(win.window_id)

  // 1. observe + new post-action options
  const obs = await call('screen_observe', { window_id: windowId, mode: 'ax', force: true })
  const btn = (obs.elements || []).find((e) => /Change/i.test(String(e.label || '')))
  check('screen_observe(ax) 找到按钮', obs.ok === true && Boolean(btn), JSON.stringify((obs.elements || []).slice(0, 4)))
  if (!btn) throw new Error('Change button element not found')

  const click1 = await call('computer_click', {
    element: btn.index, snapshot_id: obs.snapshotId,
    settle_ms: 120, observe_after: true,
    expect_effect: [{ window: { exists: true } }],
  })
  check('动作后 settle/observe_after/expect_effect 真机生效',
    click1.ok === true && Boolean(click1.post_observe) && click1.verification?.status === 'satisfied',
    JSON.stringify({ ob: click1.post_observe?.status, v: click1.verification?.status, r: String(click1.result || '').slice(-120) }))
  await delay(250)
  const clickFile = (() => { try { return readFileSync(resultPath, 'utf8') } catch { return '' } })()
  check('fixture 按钮点击独立见证（精确一次）', /click=1 toggled=True/.test(clickFile), clickFile.trim().slice(0, 80))

  // 2. native observe + real OCR + SoM annotate
  const obsNative = await call('screen_observe', { window_id: windowId, mode: 'native', ocr: true, force: true })
  const ocrText = (obsNative.ocr?.lines || []).map((l) => l.text).join(' ')
  check('screen_observe(native, ocr:true) 真机 WinRT OCR 读到 WORLD-BETA',
    obsNative.ok === true && obsNative.ocr?.status === 'ok' && /WORLD/i.test(ocrText),
    JSON.stringify({ ocr: obsNative.ocr, hasImage: Boolean(obsNative.image) }).slice(0, 260))

  const ann = await call('screen_observe', { window_id: windowId, mode: 'ax', annotate: true, force: true })
  check('screen_observe(annotate:true) SoM 标注图+图例',
    ann.ok === true && Array.isArray(ann.annotations) && ann.annotations.length > 0 && Boolean(ann.image?.attachmentId),
    JSON.stringify({ ok: ann.ok, n: ann.annotations?.length, image: Boolean(ann.image), result: String(ann.result||'').slice(0,160) }))

  // 3. visual_expect text_contains + verify_region pixel changed + wait_for
  const vText = await call('computer_verify', { window_id: windowId, visual_expect: [{ type: 'text_contains', text: 'WORLD-BETA' }] })
  check('computer_verify visual_expect text_contains(WORLD-BETA) 真机 satisfied',
    vText.ok === true && vText.status === 'satisfied' && vText.visual?.status === 'satisfied',
    JSON.stringify(vText.visual).slice(0, 220))

  // fresh snapshot for region baseline + batch click
  const obs2 = await call('screen_observe', { window_id: windowId, mode: 'ax', force: true })
  const btn2 = (obs2.elements || []).find((e) => /Change/i.test(String(e.label || '')))
  const region = { x: 20, y: 80, w: 320, h: 110 }
  const click2 = await call('computer_click', { element: btn2.index, snapshot_id: obs2.snapshotId, verify_region: region })
  check('动作后 verify_region 真机像素 changed（标签区）',
    click2.ok === true && click2.pixel_verification?.status === 'changed'
      && click2.pixel_verification?.changedPixels > 0,
    JSON.stringify(click2.pixel_verification).slice(0, 260))

  // region_changed baseline → click → changed satisfied
  const reg1 = await call('computer_verify', { window_id: windowId, visual_expect: [{ type: 'region_changed', region }] })
  check('visual_expect region_changed 首调抓基线 unknown', reg1.ok === false && reg1.status === 'unknown'
    && reg1.visual?.results?.[0]?.code === 'baseline_captured', JSON.stringify(reg1.visual).slice(0, 200))
  const obs3 = await call('screen_observe', { window_id: windowId, mode: 'ax', force: true })
  const btn3 = (obs3.elements || []).find((e) => /Change/i.test(String(e.label || '')))
  const click3 = await call('computer_click', { element: btn3.index, snapshot_id: obs3.snapshotId })
  check('第三次点击（切回 HELLO-ALPHA）确认', click3.ok === true, String(click3.result || '').slice(0, 120))
  await delay(300)
  const reg2 = await call('computer_verify', { window_id: windowId, visual_expect: [{ type: 'region_changed', region }] })
  check('visual_expect region_changed 动作后 satisfied', reg2.ok === true && reg2.status === 'satisfied',
    JSON.stringify(reg2.visual?.results?.[0] || {}).slice(0, 220))

  // OCR now HELLO-ALPHA + wait_for visual_expect
  const wf = await call('computer_wait_for', {
    window_id: windowId, timeoutMs: 8000, pollMs: 500,
    visual_expect: [{ type: 'text_contains', text: 'WORLD-BETA' }],
  })
  check('computer_wait_for visual_expect 真机轮询收敛（WORLD-BETA）', wf.ok === true && wf.visual?.status === 'satisfied',
    JSON.stringify({ attempts: wf.attempts, status: wf.status, visual: wf.visual, result: String(wf.result||'').slice(0,160), clicks: (()=>{try{return readFileSync(resultPath,'utf8')}catch{return ''}})() }).slice(0, 500))

  // 4. computer_popup list + capture (owned popup)
  const pop = await call('computer_popup', { action: 'list', pid: fixturePid, exclude_window_id: windowId })
  check('computer_popup list 真机发现 owned 弹窗（只读）',
    pop.ok === true && pop.popup?.windows?.some((w) => /S4-POPUP/.test(w.title))
      && pop.popup.windows.some((w) => typeof w.actionable === 'boolean'),
    JSON.stringify(pop.popup?.windows || []).slice(0, 300))
  const popTarget = pop.popup?.windows?.find((w) => /S4-POPUP/.test(w.title))
  if (popTarget) {
    const cap = await call('computer_popup', { action: 'capture', hwnd: popTarget.hwnd, ocr: true })
    check('computer_popup capture + OCR 摘要真机（不回显原始行）',
      cap.ok === true && cap.popup?.hwnd === popTarget.hwnd && cap.ocr?.status === 'ok'
        && Number.isInteger(cap.ocr?.lineCount) && cap.ocr.lineCount >= 1
        && cap.ocr?.lines === undefined && Boolean(cap.image?.attachmentId),
      JSON.stringify({ popup: cap.popup, ocr: cap.ocr, hasImage: Boolean(cap.image) }).slice(0, 260))
  } else {
    check('computer_popup capture + OCR 真机', false, '未找到 owned popup 窗口')
  }

  // 5. computer_batch dry_run + real steps
  const obs4 = await call('screen_observe', { window_id: windowId, mode: 'ax', force: true })
  const btn4 = (obs4.elements || []).find((e) => /Change/i.test(String(e.label || '')))
  const dry = await call('computer_batch', {
    snapshot_id: obs4.snapshotId, dry_run: true,
    steps: [{ tool: 'computer_click', args: { element: btn4.index } }, { tool: 'computer_wait', args: { ms: 50 } }],
  })
  const batch = await call('computer_batch', {
    snapshot_id: obs4.snapshotId,
    steps: [{ tool: 'computer_click', args: { element: btn4.index } }, { tool: 'computer_wait', args: { ms: 60 } }],
    allow_unverified: true,
  })
  check('computer_batch dry_run + 实际两步真机通过',
    dry.ok === true && dry.batch?.dryRun === true && batch.ok === true && batch.batch?.completed === 2
      && batch.batch?.allDone === true,
    JSON.stringify({ dry: dry.batch?.steps?.length, batch: batch.batch }).slice(0, 300))

  // 6. default off rejection (new apply with visualEnhance off)
  plugin.apply(ctx, {
    ttlMs: 60000, maxElements: 120, observeDedup: 'off', passwordScan: 'off',
    surfaceMode: 'dispatcher', deliveryMode: 'background', cursorMotion: 'off', actionGuard: 'off',
    verifyAfterAction: 'off', imageDedup: 'off', batchMode: 'off', visualEnhance: 'off', hostWindowGuard: 'auto',
  })
  defs = new Map(mod.toolDefinitions().map((d) => [d.name, d]))
  const offObs = await call('screen_observe', { window_id: windowId, ocr: true })
  const offPopup = await call('computer_popup', { action: 'list', pid: fixturePid })
  const offBatch = await call('computer_batch', { snapshot_id: 'x', dry_run: true, steps: [{ tool: 'computer_wait', args: { ms: 1 } }] })
  check('默认 off 拒绝：visual/popup/batch 且零副作用',
    offObs.ok === false && /\[visual_enhance_disabled\]/.test(offObs.result)
      && offPopup.ok === false && /\[visual_enhance_disabled\]/.test(offPopup.result)
      && offBatch.ok === false && /\[batch_disabled\]/.test(offBatch.result),
    `${String(offObs.result).slice(0, 40)} | ${String(offPopup.result).slice(0, 40)} | ${String(offBatch.result).slice(0, 40)}`)
} catch (err) {
  check('探针未捕获异常', false, String(err?.stack || err).slice(0, 300))
} finally {
  cleanupFixture()
}

console.log(`\n结果：${results.filter((r) => r.ok).length}/${results.length} 通过，${failures} 失败`)
process.exit(failures ? 1 : 0)
