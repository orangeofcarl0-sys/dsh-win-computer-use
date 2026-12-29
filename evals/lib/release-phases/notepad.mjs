import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { captureClipboard, restoreClipboard } from '../cu-compare-fixture.mjs'

export const name = 'notepad'
const PS = process.env.DSH_POWERSHELL || process.env.S4_POWERSHELL || 'powershell.exe'

function psQuote(s) {
  return `'${String(s).replace(/'/g, "''")}'`
}

/**
 * 生成只关闭“本次测试新启动的 Notepad PID”顶层窗口的 PowerShell 脚本。
 * 不按进程名 Stop-Process；记录剩余窗口/进程与复用进程的测试标签；仅对测试窗口
 * 触发的保存确认点击“不保存/Don't save”。
 */
function cleanupScript(beforePids, targetTitle) {
  const before = beforePids.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0)
  const beforeLiteral = before.length ? `@(${before.join(',')})` : '@()'
  return `
$ErrorActionPreference = 'Continue'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$AE = [System.Windows.Automation.AutomationElement]
$TS = [System.Windows.Automation.TreeScope]
$CT = [System.Windows.Automation.ControlType]
$before = ${beforeLiteral}
$needle = ${psQuote(targetTitle)}
$root = $AE::RootElement
$winCond = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, $CT::Window)
$btnCond = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, $CT::Button)
function Get-NewNotepadPids {
  $ids = @()
  foreach ($p in @(Get-Process -Name Notepad -ErrorAction SilentlyContinue)) {
    if ($before -notcontains [int]$p.Id) { $ids += [int]$p.Id }
  }
  return @($ids | Sort-Object -Unique)
}
$targetPids = @(Get-NewNotepadPids)
$closed = 0
$dismissed = 0
$reusedTarget = @()
$passes = 0
for ($passes = 0; $passes -lt 4; $passes++) {
  $targetPids = @(Get-NewNotepadPids)
  $wins = @($root.FindAll($TS::Children, $winCond))
  $acted = $false
  foreach ($w in $wins) {
    $wpid = 0
    try { $wpid = [int]$w.Current.ProcessId } catch { continue }
    $title = ''
    try { $title = [string]$w.Current.Name } catch {}
    if ($title -and $title.IndexOf($needle, [System.StringComparison]::OrdinalIgnoreCase) -ge 0 -and ($targetPids -notcontains $wpid)) {
      $reusedTarget += ("pid={0} title={1}" -f $wpid, $title)
      continue
    }
    if ($targetPids -notcontains $wpid) { continue }
    # 保存确认对话框（若出现）：只点击本次测试新进程窗口内的“不保存/Don't save”。
    try {
      $btns = $w.FindAll($TS::Descendants, $btnCond)
      foreach ($b in $btns) {
        $name = ''
        try { $name = [string]$b.Current.Name } catch {}
        if ($name -match "不保存|Don.t save|Don’t save") {
          try {
            $ip = $b.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)
            $ip.Invoke()
            $dismissed++
            $acted = $true
          } catch {}
        }
      }
    } catch {}
    try {
      $wp = $w.GetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern)
      $wp.Close()
      $closed++
      $acted = $true
    } catch {}
  }
  Start-Sleep -Milliseconds 500
  $remainingNow = @($root.FindAll($TS::Children, $winCond) | Where-Object {
    try { $targetPids -contains [int]$_.Current.ProcessId } catch { $false }
  })
  if ($remainingNow.Count -eq 0 -and @(Get-NewNotepadPids).Count -eq 0) { break }
  if (-not $acted) { Start-Sleep -Milliseconds 300 }
}
$remainingWindows = @()
foreach ($w in @($root.FindAll($TS::Children, $winCond))) {
  $wpid = 0
  try { $wpid = [int]$w.Current.ProcessId } catch { continue }
  $title = ''
  try { $title = [string]$w.Current.Name } catch {}
  $isTarget = $title -and $title.IndexOf($needle, [System.StringComparison]::OrdinalIgnoreCase) -ge 0
  if (($targetPids -contains $wpid) -or $isTarget) {
    $remainingWindows += ("pid={0} title={1}" -f $wpid, $title)
  }
}
Start-Sleep -Milliseconds 300
$remainingPids = @(Get-NewNotepadPids)
$out = [ordered]@{
  ok = (@($remainingWindows).Count -eq 0 -and @($remainingPids).Count -eq 0 -and @($reusedTarget).Count -eq 0)
  newPids = @($targetPids)
  closed = $closed
  dismissed = $dismissed
  reusedTarget = @($reusedTarget | Select-Object -Unique)
  remainingWindows = @($remainingWindows | Select-Object -Unique)
  remainingPids = @($remainingPids)
}
Write-Output ("__NOTEPAD_CLEANUP__" + ($out | ConvertTo-Json -Compress -Depth 6))
`
}

function parseCleanupOutput(stdout) {
  const lines = String(stdout || '').split(/\r?\n/)
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim()
    if (!line.startsWith('__NOTEPAD_CLEANUP__')) continue
    try { return JSON.parse(line.slice('__NOTEPAD_CLEANUP__'.length)) } catch { return null }
  }
  return null
}

export async function run(ctx) {
  const rounds = Math.max(1, Number(ctx.rounds || 3))
  const log = ctx.log || ((...a) => console.log(...a))
  const results = []
  let failures = 0
  const record = (round, step, ok, detail = '') => {
    results.push({ round, step, ok, detail })
    if (!ok) failures++
    log(`  ${ok ? '✅' : '❌'} [r${round}] ${step}${detail ? ' — ' + detail : ''}`)
  }
  const call = async (name, args = {}) => {
    const t0 = Date.now()
    const value = await ctx.callTool(name, args)
    return { value, ms: Date.now() - t0 }
  }

  log(`live E2E：${rounds} 轮 × (observe → type → verify → clipboard)`)
  const attachmentRoot = mkdtempSync(join(tmpdir(), 'cu-live-att-'))
  const ps = (script) => execFileSync(PS, ['-NoProfile', '-Command', script], { encoding: 'utf8' }).trim()
  let targetTitle = ''
  let beforePids = []
  let cleanup = null
  let cleanupRecorded = false
  const cleanupNotepad = () => {
    if (!targetTitle) return { ok: true, detail: 'no target launched' }
    try {
      const raw = execFileSync(PS, ['-NoProfile', '-Command', cleanupScript(beforePids, targetTitle)], { encoding: 'utf8', timeout: 30000 })
      const parsed = parseCleanupOutput(raw)
      if (!parsed) return { ok: false, detail: 'cleanup helper returned no structured result' }
      const bits = [`newPids=${(parsed.newPids || []).join(',') || 'none'}`, `closed=${parsed.closed}`, `dismissed=${parsed.dismissed}`]
      if ((parsed.reusedTarget || []).length) bits.push(`reused=${parsed.reusedTarget.join(' | ')}`)
      if ((parsed.remainingWindows || []).length) bits.push(`remainingWindows=${parsed.remainingWindows.join(' | ')}`)
      if ((parsed.remainingPids || []).length) bits.push(`remainingPids=${(parsed.remainingPids || []).join(',')}`)
      return { ok: Boolean(parsed.ok), detail: bits.join(' '), parsed }
    } catch (err) {
      return { ok: false, detail: `cleanup helper failed: ${String(err?.message || err).slice(0, 160)}` }
    }
  }
  try {
    const stamp = Date.now().toString().slice(-6)
    const targetFile = join(attachmentRoot, `LIVE-E2E-${stamp}.txt`)
    writeFileSync(targetFile, 'live-e2e scratch\n')
    targetTitle = `LIVE-E2E-${stamp}.txt`

    const notepadPidsBefore = ps("(Get-Process -Name Notepad -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id) -join ','")
    beforePids = notepadPidsBefore.split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n) && n > 0)
    const launchedPid = Number(ps(`(Start-Process notepad.exe -ArgumentList '${targetFile}' -PassThru).Id`))
    const reusedProcess = beforePids.includes(launchedPid)
    record(0, '准备目标窗口（唯一标题 + 非提权记事本）', Number.isFinite(launchedPid) && launchedPid > 0,
      `pid=${launchedPid} title=${targetTitle}${reusedProcess ? '（复用了既有记事本进程 → 结束后不杀，如实报告残留）' : '（独立进程 → 结束后按精确 PID 关闭）'}`)
    await delay(1200)

    {
      const launch = await call('app_launch', { name: 'Notepad' })
      record(0, 'app_launch（真机启动路径）', launch.value?.ok === true, (launch.value?.result || '').split('\n')[0].slice(0, 80))
    }

    for (let r = 1; r <= rounds; r++) {
      const mark = `LIVE-E2E-r${r}-${stamp}`
      let win = null
      try {
        const obs = await call('screen_observe', { window: targetTitle, mode: 'ax' })
        const obsOk = obs.value?.ok === true
        record(r, 'screen_observe(ax)', obsOk, (obs.value?.result || '').split('\n')[0].slice(0, 90))
        if (!obsOk) continue
        win = obs.value.window
        const elements = obs.value.elements || []
        const editable = elements.find((e) => /文档|Document|Edit|text/i.test(String(e.role)) || /文档|Document|Edit/i.test(String(e.label)))
          || elements[0]
        if (!editable) { record(r, 'find editable element', false, `no elements（窗口 ${JSON.stringify(win)}）`); continue }
        record(r, 'find editable element', true, `index=${editable.index} role=${editable.role}`)
        const typed = await call('computer_type', { element: editable.index, text: mark })
        record(r, 'computer_type', typed.value?.ok === true, `${typed.ms}ms ${(typed.value?.result || '').split('\n')[0].slice(0, 70)}`)

        await delay(400)
        const readback = (() => {
          try {
            const esc = targetTitle.replace(/'/g, "''")
            const script = [
              'Add-Type -AssemblyName UIAutomationClient;',
              'Add-Type -AssemblyName UIAutomationTypes;',
              '$AE=[System.Windows.Automation.AutomationElement]; $TS=[System.Windows.Automation.TreeScope];',
              '$c=New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty,[System.Windows.Automation.ControlType]::Window);',
              '$wins=$AE::RootElement.FindAll($TS::Children,$c);',
              `$win=$null; foreach($w in $wins){ if($w.Current.Name -like '*${esc}*'){ $win=$w; break } };`,
              'if($win -eq $null){ "window-not-found"; exit 0 };',
              '$dc=New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty,[System.Windows.Automation.ControlType]::Document);',
              '$d=$win.FindFirst($TS::Descendants,$dc); if($d -eq $null){ $dc=New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty,[System.Windows.Automation.ControlType]::Edit); $d=$win.FindFirst($TS::Descendants,$dc) };',
              'if($d -eq $null){ "document-not-found"; exit 0 };',
              '$vp=$d.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern);',
              '$t=$vp.Current.Value; if($t -eq $null){ "empty" } else { $t }',
            ].join(' ')
            return ps(script)
          } catch (e) {
            return 'readback-error: ' + String(e.message).slice(0, 80)
          }
        })()
        record(r, 'UIA 读回文档含标记（独立见证）', readback.includes(mark), `readback=${readback.slice(0, 60)}`)

        const verWin = await call('computer_verify', {
          pid: win?.pid,
          window_id: win?.windowId ?? win?.window_id,
          expect: JSON.stringify([{ window: { exists: true } }]),
        })
        record(r, 'computer_verify(window exists)', verWin.value?.ok === true && /satisfied/.test(String(verWin.value?.status)),
          `status=${verWin.value?.status}`)

        const verDoc = await call('computer_verify', {
          pid: win?.pid,
          window_id: win?.windowId ?? win?.window_id,
          expect: JSON.stringify([{ element: { selector: { role: '文档', label_contains: mark }, exists: true, enabled: true, selected: null, value_equals: null } }]),
        })
        const uReason = String(verDoc.value?.results?.[0]?.unknownReason || '')
        record(r, 'verify(自输入文本=不可信证据)', verDoc.value?.status === 'unknown' && /untrusted/.test(uReason),
          `status=${verDoc.value?.status} reason=${uReason}`)

        const badArg = await call('screen_observe', { app: 'Notepad' })
        record(r, '未知参数拒绝(app=…)', badArg.value?.ok === false && /未知参数/.test(String(badArg.value?.result || '')),
          String(badArg.value?.result || '').slice(0, 80))

        const clipBefore = captureClipboard()
        const cw = await call('computer_clipboard', { action: 'write', text: mark })
        const cr = await call('computer_clipboard', { action: 'read' })
        const clipIndependent = captureClipboard()
        const cOk = cw.value?.ok === true && cr.value?.ok === true
          && String(cr.value?.text || '').includes(mark)
          && clipIndependent.ok === true && String(clipIndependent.text || '').includes(mark)
        record(r, 'clipboard write→read (independent OS read)', cOk,
          `plugin=${String(cr.value?.text || '').slice(0, 24)} os=${String(clipIndependent.text || '').slice(0, 24)}`)
        const clipRestored = restoreClipboard(clipBefore)
        record(r, 'clipboard restore independent', clipRestored.restored === true || clipBefore.hasText !== true,
          `restored=${clipRestored.restored} reason=${clipRestored.reason || ''}`)

        const w = await call('computer_wait', { ms: 120 })
        record(r, 'computer_wait', w.value?.ok === true, `${w.ms}ms`)
      } catch (err) {
        record(r, 'exception', false, String(err.message || err).slice(0, 140))
      } finally {
        record(r, 'window kept for later rounds', true, `title=${targetTitle}`)
      }
    }
  } catch (err) {
    record(0, 'phase exception', false, String(err?.message || err).slice(0, 140))
  } finally {
    cleanup = cleanupNotepad()
    record(0, cleanup.ok ? 'cleanup（关闭本次测试启动的 Notepad）' : 'cleanup（清理未完成，如实报告残留）', cleanup.ok, cleanup.detail)
    try { rmSync(attachmentRoot, { recursive: true, force: true }) } catch {}
  }
  return {
    phase: name,
    ok: failures === 0,
    results,
    failures,
    residualTitle: cleanup && !cleanup.ok ? targetTitle : '',
    rounds,
    cleanup,
  }
}

export function printNotepadSummary(result) {
  const byStep = new Map()
  for (const r of result.results || []) {
    const cur = byStep.get(r.step) || { ok: 0, total: 0 }
    cur.total++
    if (r.ok) cur.ok++
    byStep.set(r.step, cur)
  }
  console.log('\n── 分步稳定性 ──')
  for (const [step, v] of byStep) console.log(`  ${v.ok}/${v.total}  ${step}`)
  const total = (result.results || []).length
  const pass = (result.results || []).filter((r) => r.ok).length
  console.log(`\n结果：${pass}/${total} 步通过，${result.failures || 0} 失败`)
  console.log('注意：cleanup 只关闭本次测试新启动的精确 Notepad PID；若复用用户既有进程或关闭失败，会如实报告残留标签。')
}
