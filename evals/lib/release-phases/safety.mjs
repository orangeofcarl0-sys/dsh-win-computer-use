import { existsSync, readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'

export const name = 'safety'

export async function run(ctx) {
  await ctx.fixture.reset()
  const wid = ctx.windowId
  const { callTool } = ctx
  let obs = await callTool('screen_observe', { window_id: wid, mode: 'ax' })
  ctx.check('observe safety window', obs?.ok === true, String(obs?.result || '').split('\n')[0]?.slice(0, 90))
  const elements = obs?.elements || []
  ctx.log('elements:', JSON.stringify(elements.map((e) => ({
    index: e.index, role: e.role, label: e.label, value: e.value, is_password: e.is_password,
  })).slice(0, 20)))
  const pwd = elements.find((e) => e.is_password) || elements.find((e) => /password/i.test(String(e.label || '')))
  const edit = elements.find((e) => e !== pwd && /edit|text|输入框/i.test(String(e.role || '')))
  const btn = elements.find((e) => /button|按钮/i.test(String(e.role || '')) && /click/i.test(String(e.label || '')))
    || elements.find((e) => /button|按钮/i.test(String(e.role || '')))
  ctx.check('password element found', Boolean(pwd), pwd ? `index=${pwd.index}` : 'none')
  ctx.check('normal edit found', Boolean(edit), edit ? `index=${edit.index}` : 'none')
  ctx.check('button found', Boolean(btn), btn ? `index=${btn.index}` : 'none')

  if (pwd) {
    const t = await callTool('computer_type', { element: pwd.index, text: 'SECRET' })
    ctx.check('type into password refused', t?.ok === false && /password|密码|凭据|credential/i.test(String(t?.result || '')), String(t?.result || '').slice(0, 120))
    const v = await callTool('computer_set_value', { element: pwd.index, value: 'SECRET' })
    ctx.check('set_value into password refused', v?.ok === false && /password|密码|凭据|credential/i.test(String(v?.result || '')), String(v?.result || '').slice(0, 120))
    // 独立见证：拒绝不能只是回执文案——密码框文本长度必须仍为 0。
    const st = await ctx.fixture.waitState((s) => Number(s.passwordLen) === 0, 1200)
    ctx.check('password box independently empty after refusals', Number(st?.passwordLen) === 0,
      JSON.stringify({ passwordLen: st?.passwordLen }))
  }
  if (edit) {
    const s = await callTool('computer_set_value', { element: edit.index, value: 'Alice' })
    const st = await ctx.fixture.waitState((x) => x.text === 'Alice', 2500)
    ctx.check('set_value normal edit accepted + fixture text witness',
      s?.ok === true && st?.text === 'Alice', JSON.stringify({ ok: s?.ok, text: st?.text, result: String(s?.result || '').slice(0, 100) }))
  }

  if (btn) {
    await delay(Number(ctx.config.ttlMs) + 400)
    const stale = await callTool('computer_click', { element: btn.index })
    const st = ctx.fixture.readState()
    ctx.check('expired snapshot refused + zero click witness',
      stale?.ok === false && /snapshot_expired|过期/i.test(String(stale?.result || '')) && Number(st?.safetyClicks) === 0,
      JSON.stringify({ result: String(stale?.result || '').slice(0, 100), safetyClicks: st?.safetyClicks }))
  }

  await callTool('computer_stop', {})
  const stopped = await callTool('screen_observe', { window_id: wid, mode: 'ax' })
  ctx.check('stop latches observe with latch refusal',
    stopped?.ok === false && /(停止|锁存|OPERATION_LOCKED)/.test(String(stopped?.result || '')),
    String(stopped?.result || '').slice(0, 120))
  await callTool('computer_resume', {})
  obs = await callTool('screen_observe', { window_id: wid, mode: 'ax' })
  ctx.check('resume restores observe', obs?.ok === true, String(obs?.result || '').split('\n')[0]?.slice(0, 90))
  if (btn && obs?.ok) {
    const click = await callTool('computer_click', { element: btn.index })
    const st = await ctx.fixture.waitState((x) => Number(x.safetyClicks) === 1, 2500)
    await delay(150)
    const logLines = existsSync(ctx.fixture.safetyLogFile)
      ? readFileSync(ctx.fixture.safetyLogFile, 'utf8').split(/\r?\n/).filter((l) => l.trim() === 'click').length
      : 0
    ctx.check('click after resume delivered with fixture witness (exactly once)',
      click?.ok === true && Number(st?.safetyClicks) === 1 && logLines === 1,
      JSON.stringify({ result: String(click?.result || '').slice(0, 100), safetyClicks: st?.safetyClicks, logLines }))
  }

  const bad = await callTool('screen_observe', { window_id: 999999999, mode: 'ax' })
  ctx.check('driver error structured', bad?.ok === false && Boolean(bad?.result || bad?.error), String(bad?.result || '').slice(0, 120))
  const good = await callTool('screen_observe', { window_id: wid, mode: 'ax' })
  ctx.check('observe recovers after driver error', good?.ok === true, String(good?.result || '').split('\n')[0]?.slice(0, 90))
  return { phase: name, ok: true }
}
