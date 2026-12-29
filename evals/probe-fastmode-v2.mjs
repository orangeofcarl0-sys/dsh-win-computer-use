/**
 * evals/probe-fastmode-v2.mjs — Fast Mode 2.0 确定性实验探针（不加入 npm test）。
 * 启动自建 WinForms 大树（85 按钮 + 带值输入框），对比 fastMode off/balanced：
 *  - smart 索引大小/元素数/值保留/提示去重
 *  - fastMode 本地 query 保留 snapshotId 与匹配元素
 *  - 0.87 驱动 get_window_state(max_depth=N) 与客户端 depth 过滤的元素数量/耗时对照（P3.3 研究）
 * 只关闭本次自建进程，不安装/修改驱动，不触碰用户窗口。
 */
import { spawn, spawnSync } from 'node:child_process'
import { writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { homedir, tmpdir } from 'node:os'
import { cuaCall, CUA_SESSION } from '../lib/cua.js'
import { createPluginAdapter } from './lib/cu-compare-plugin.mjs'

const TEMP = process.env.S4_TEMP || (process.platform === 'win32' ? join(homedir(), 'AppData', 'Local', 'Temp') : tmpdir())
const PS1 = join(TEMP, 's4-fastmode-v2-probe.ps1')
const HWNDS = join(TEMP, 's4-fastmode-v2-probe.hwnd')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function writeFixture() {
  writeFileSync(PS1, `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$form = New-Object System.Windows.Forms.Form
$form.Text = 'S4-FASTMODE-V2-PROBE'
$form.Width = 1000; $form.Height = 760; $form.StartPosition = 'Manual'; $form.Left = 120; $form.Top = 120
$g = New-Object System.Windows.Forms.GroupBox
$g.Text = 'Group A'; $g.Left = 10; $g.Top = 10; $g.Width = 960; $g.Height = 640
$p = New-Object System.Windows.Forms.Panel
$p.Left = 10; $p.Top = 64; $p.Width = 940; $p.Height = 560
$flow = New-Object System.Windows.Forms.FlowLayoutPanel
$flow.Left = 8; $flow.Top = 8; $flow.Width = 920; $flow.Height = 540; $flow.WrapContents = $true
for ($i = 0; $i -lt 65; $i++) {
  $b = New-Object System.Windows.Forms.Button
  $b.Name = "Item-$i"; $b.AccessibleName = "Item-$i"; $b.Text = "Item-$i"
  $b.Width = 110; $b.Height = 30; $b.Left = 0; $b.Top = 0
  $flow.Controls.Add($b)
}
$tb = New-Object System.Windows.Forms.TextBox
$tb.Name = 'ValueBox'; $tb.AccessibleName = 'ValueBox'; $tb.Text = 'FAST-VALUE'; $tb.Left = 16; $tb.Top = 24; $tb.Width = 240
$p.Controls.Add($flow)
$g.Controls.Add($tb)
$g.Controls.Add($p)
$form.Controls.Add($g)
$form.Add_Shown({
  try { [IO.File]::WriteAllText('${HWNDS.replace(/\\/g, '\\\\')}', [string]$form.Handle) } catch {}
})
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 120000
$timer.Add_Tick({ $form.Close() })
$timer.Start()
[System.Windows.Forms.Application]::Run($form)
`, 'utf8')
}

async function waitFile(path, timeoutMs = 12000) {
  const until = Date.now() + timeoutMs
  while (Date.now() < until) {
    if (existsSync(path)) return readFileSync(path, 'utf8').trim()
    await sleep(100)
  }
  return ''
}

async function timed(fn) {
  const t0 = Date.now()
  try { const v = await fn(); return { ok: true, ms: Date.now() - t0, value: v } }
  catch (err) { return { ok: false, ms: Date.now() - t0, error: String(err?.message || err).slice(0, 300) } }
}

async function main() {
  for (const p of [HWNDS, PS1]) { try { rmSync(p, { force: true }) } catch { /* ignore */ } }
  writeFixture()
  const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', PS1], {
    env: { ...process.env, TEMP, TMP: TEMP }, stdio: 'ignore', windowsHide: false,
  })
  const report = { title: 'fastmode-v2', driver: null, fastMode: {}, depth: {}, cleanup: null }
  try {
    const hwnd = Number(await waitFile(HWNDS, 15000))
    if (!Number.isFinite(hwnd) || hwnd <= 0) throw new Error('fixture window not found')
    await cuaCall('start_session', { session: CUA_SESSION }).catch(() => undefined)
    await sleep(2200)
    const pid = child.pid
    report.fixture = { pid, hwnd }

    // driver version / status
    const ver = await timed(() => cuaCall('get_window_state', {
      pid, window_id: hwnd, include_screenshot: false, max_elements: 200,
    }))
    report.driver = { basicOk: ver.ok, ms: ver.ms, error: ver.error || null, count: ver.ok ? (ver.value?.elements || []).length : null }

    // P3.3 driver max_depth experiment (read-only; no action)
    let fullEls = []
    for (const depth of [null, 1, 2, 3, 4]) {
      const r = await timed(() => cuaCall('get_window_state', {
        pid, window_id: hwnd, include_screenshot: false, max_elements: 200,
        ...(depth === null ? {} : { max_depth: depth }),
      }))
      const els = r.ok ? (Array.isArray(r.value?.elements) ? r.value.elements : []) : []
      if (depth === null && r.ok) fullEls = els
      if (depth === null && r.ok && !fullEls.length) fullEls = els
      const key = (e) => `${e.role}|${e.label || e.name || ''}|${e.depth ?? ''}`
      const clientEls = depth === null ? [] : fullEls.filter((e) => e.depth === undefined || e.depth === null || Number(e.depth) <= depth)
      report.depth[String(depth)] = {
        ok: r.ok, ms: r.ms, error: r.error || null, count: els.length,
        clientDepthCount: depth === null ? null : clientEls.length,
        sameIdentitySet: depth === null ? null
          : (els.length === clientEls.length
            && els.map(key).sort().join('\u0001') === clientEls.map(key).sort().join('\u0001')),
        depths: [...new Set(els.map((e) => e.depth).filter((d) => d !== undefined))].sort((a, b) => a - b),
        total: r.ok ? (r.value?.total_element_count ?? r.value?.element_count ?? null) : null,
        labelsSample: els.slice(0, 3).map((e) => String(e.label || e.name || '')),
      }
    }

    // Plugin fastMode off vs balanced on the same live window
    const baseAdapter = await createPluginAdapter({
      fastMode: 'off', observeDedup: 'off', inputGapMs: 0, deliveryMode: 'auto',
      autonomy: { systemInput: 'auto' }, actionGuard: 'off', supersession: 'off', cursorMotion: 'off',
    }, { rootDir: process.cwd(), label: 'fastv2-base' })
    const fastAdapter = await createPluginAdapter({
      fastMode: 'balanced', observeDedup: 'off', inputGapMs: 0, deliveryMode: 'auto',
      autonomy: { systemInput: 'auto' }, actionGuard: 'off', supersession: 'off', cursorMotion: 'off',
    }, { rootDir: process.cwd(), label: 'fastv2-fast' })
    await baseAdapter.callTool('screen_observe', { window_id: hwnd, mode: 'ax' })
    const bo = await baseAdapter.callTool('screen_observe', { window_id: hwnd, mode: 'ax' })
    const fo1 = await fastAdapter.callTool('screen_observe', { window_id: hwnd, mode: 'ax' })
    const fo2 = await fastAdapter.callTool('screen_observe', { window_id: hwnd, mode: 'ax' })
    const bv = bo.value || {}
    const fv = fo1.value || {}
    report.fastMode = {
      baseline: {
        ok: bo.ok, chars: String(bv.result || '').length, elements: (bv.elements || []).length,
        detail: bv.observeDetail ?? null, hasValue: /FAST-VALUE/.test(String(bv.result || '')),
        hasInputHint: /输入框提示/.test(String(bv.result || '')), snapshotId: bv.snapshotId || null,
        roleCounts: (() => { const c = {}; for (const e of (bv.elements || [])) c[e.role] = (c[e.role] || 0) + 1; return c })(),
      },
      fast: {
        ok: fo1.ok, chars: String(fv.result || '').length, elements: (fv.elements || []).length,
        detail: fv.observeDetail ?? null, truncated: fv.truncated ?? null,
        shown: fv.shownElementCount ?? null, total: fv.totalElementCount ?? null,
        hasValue: /=FAST-VALUE/.test(String(fv.result || '')), hasInputHint: /输入框提示/.test(String(fv.result || '')),
        snapshotId: fv.snapshotId || null,
        secondHasInputHint: /输入框提示/.test(String(fo2.value?.result || '')),
        line0: String(fv.result || '').split('\n').find((l) => l.startsWith('[')) || '',
        lastLines: String(fv.result || '').split('\n').filter((l) => l.startsWith('[')).slice(-3),
        roleCounts: (() => { const c = {}; for (const e of (fv.elements || [])) c[e.role] = (c[e.role] || 0) + 1; return c })(),
      },
    }
    if (!report.driver.basicOk) {
      const ver2 = await timed(() => cuaCall('get_window_state', { pid, window_id: hwnd, include_screenshot: false, max_elements: 200 }))
      report.driverAfterPlugin = { basicOk: ver2.ok, ms: ver2.ms, error: ver2.error || null, count: ver2.ok ? (ver2.value?.elements || []).length : null }
      if (ver2.ok) {
        for (const depth of [null, 1, 2, 3, 4]) {
          const r = await timed(() => cuaCall('get_window_state', {
            pid, window_id: hwnd, include_screenshot: false, max_elements: 200,
            ...(depth === null ? {} : { max_depth: depth }),
          }))
          const els = r.ok ? (Array.isArray(r.value?.elements) ? r.value.elements : []) : []
          report.depth[String(depth)] = {
            ok: r.ok, ms: r.ms, error: r.error || null, count: els.length,
            depths: [...new Set(els.map((e) => e.depth).filter((d) => d !== undefined))].sort((a, b) => a - b),
            total: r.ok ? (r.value?.total_element_count ?? r.value?.element_count ?? null) : null,
            labelsSample: els.slice(0, 3).map((e) => String(e.label || e.name || '')),
          }
        }
      }
    }
    const q = await fastAdapter.callTool('screen_observe', { window_id: hwnd, mode: 'ax', query: 'Item-60' })
    const qv = q.value || {}
    report.fastMode.localQuery = {
      ok: q.ok, elements: (qv.elements || []).length, snapshotId: qv.snapshotId || null,
      snapshotPreserved: Boolean(qv.snapshotId && fo2.value?.snapshotId && String(qv.snapshotId) === String(fo2.value?.snapshotId)),
      resultHasItem: /Item-60/.test(String(qv.result || '')), resultHasKeepNote: /保留当前动作快照/.test(String(qv.result || '')),
    }
    const fd = await fastAdapter.callTool('screen_observe', { window_id: hwnd, mode: 'ax', depth: 2 })
    const fdv = fd.value || {}
    report.fastMode.depth2 = {
      ok: fd.ok, elements: (fdv.elements || []).length, detail: fdv.observeDetail ?? null,
      depthFilteredClientCount: 5,
    }
  } finally {
    try { spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, timeout: 5000 }) } catch { /* ignore */ }
    report.cleanup = { pid: child.pid, killed: true }
    for (const p of [HWNDS, PS1]) { try { rmSync(p, { force: true }) } catch { /* ignore */ } }
  }
  console.log(JSON.stringify(report, null, 2))
}

main().catch((err) => { console.error(`probe-fastmode-v2 failed: ${err.message}`); process.exit(1) })
