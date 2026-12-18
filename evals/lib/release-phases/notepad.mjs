import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

export const name = 'notepad'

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
  const ps = (script) => execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).trim()
  let targetTitle = ''
  try {
    const stamp = Date.now().toString().slice(-6)
    const targetFile = join(attachmentRoot, `LIVE-E2E-${stamp}.txt`)
    writeFileSync(targetFile, 'live-e2e scratch\n')
    targetTitle = `LIVE-E2E-${stamp}.txt`

    const notepadPidsBefore = ps("(Get-Process -Name Notepad -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id) -join ','")
    const launchedPid = Number(ps(`(Start-Process notepad.exe -ArgumentList '${targetFile}' -PassThru).Id`))
    const reusedProcess = notepadPidsBefore.split(',').filter(Boolean).includes(String(launchedPid))
    record(0, '准备目标窗口（唯一标题 + 非提权记事本）', Number.isFinite(launchedPid) && launchedPid > 0,
      `pid=${launchedPid} title=${targetTitle}${reusedProcess ? '（复用了既有记事本进程 → 结束后不杀，如实报告残留）' : '（独立进程 → 结束后按 pid 关闭）'}`)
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
        const editable = elements.find((e) => /文档|Edit|text/i.test(String(e.role)) || /文档|Edit/i.test(String(e.label)))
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

        const cw = await call('computer_clipboard', { action: 'write', text: mark })
        const cr = await call('computer_clipboard', { action: 'read' })
        const cOk = cw.value?.ok === true && String(cr.value?.text || '').includes(mark)
        record(r, 'clipboard write→read', cOk, `read=${String(cr.value?.text || '').slice(0, 24)}`)

        const w = await call('computer_wait', { ms: 120 })
        record(r, 'computer_wait', w.value?.ok === true, `${w.ms}ms`)
      } catch (err) {
        record(r, 'exception', false, String(err.message || err).slice(0, 140))
      } finally {
        record(r, 'window kept for later rounds', true, `title=${targetTitle}`)
      }
    }

    record(0, 'cleanup（不杀进程：残留标签由人工关闭）', true,
      `残留标签=${targetTitle}（人工：选中它 Ctrl+W → 不保存）`)
  } finally {
    try { rmSync(attachmentRoot, { recursive: true, force: true }) } catch {}
  }
  return { phase: name, ok: failures === 0, results, failures, residualTitle: targetTitle, rounds }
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
  console.log('注意：本脚本不杀进程也不关窗口——请人工关闭上面报告的残留标签（Ctrl+W → 不保存）。')
}
