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
  }
  if (edit) {
    const s = await callTool('computer_set_value', { element: edit.index, value: 'Alice' })
    ctx.check('set_value normal edit accepted', s?.ok === true, String(s?.result || '').slice(0, 120))
  }

  if (btn) {
    await delay(Number(ctx.config.ttlMs) + 400)
    const stale = await callTool('computer_click', { element: btn.index })
    ctx.check('expired snapshot refused', stale?.ok === false && /snapshot_expired|过期/i.test(String(stale?.result || '')), String(stale?.result || '').slice(0, 120))
  }

  await callTool('computer_stop', {})
  const stopped = await callTool('screen_observe', { window_id: wid, mode: 'ax' })
  ctx.check('stop latches observe', stopped?.ok === false, String(stopped?.result || '').slice(0, 120))
  await callTool('computer_resume', {})
  obs = await callTool('screen_observe', { window_id: wid, mode: 'ax' })
  ctx.check('resume restores observe', obs?.ok === true, String(obs?.result || '').split('\n')[0]?.slice(0, 90))
  if (btn && obs?.ok) {
    const click = await callTool('computer_click', { element: btn.index })
    await delay(300)
    ctx.check('click after resume delivered', click?.ok === true && existsSync(ctx.fixture.safetyLogFile)
      && readFileSync(ctx.fixture.safetyLogFile, 'utf8').includes('click'), String(click?.result || '').slice(0, 120))
  }

  const bad = await callTool('screen_observe', { window_id: 999999999, mode: 'ax' })
  ctx.check('driver error structured', bad?.ok === false && Boolean(bad?.result || bad?.error), String(bad?.result || '').slice(0, 120))
  const good = await callTool('screen_observe', { window_id: wid, mode: 'ax' })
  ctx.check('observe recovers after driver error', good?.ok === true, String(good?.result || '').split('\n')[0]?.slice(0, 90))
  return { phase: name, ok: true }
}
