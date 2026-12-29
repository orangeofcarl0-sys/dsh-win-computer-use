import { readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'

export const name = 'features'

export async function run(ctx) {
  const { callTool, windowId, fixturePid, fixture } = ctx
  ctx.check('fixture 启动（精确 pid + 自建窗口）', Boolean(fixture), `pid=${fixturePid}`)
  ctx.check('驱动发现 fixture 主窗口', Boolean(ctx.window), ctx.window
    ? `pid=${ctx.window.pid} window_id=${ctx.window.window_id} title=${ctx.window.title}` : 'not found')
  if (!ctx.window) return { phase: name, ok: false }
  await fixture.reset()

  const obs = await callTool('screen_observe', { window_id: windowId, mode: 'ax', force: true })
  const btn = (obs.elements || []).find((e) => /Change/i.test(String(e.label || '')))
  ctx.check('screen_observe(ax) 找到按钮', obs.ok === true && Boolean(btn), JSON.stringify((obs.elements || []).slice(0, 4)))
  if (!btn) return { phase: name, ok: false }

  const click1 = await callTool('computer_click', {
    element: btn.index, snapshot_id: obs.snapshotId,
    settle_ms: 120, observe_after: true,
    // WORLD-BETA 是点击后才出现的新文本；窗口存在属于预置事实，不能证明点击生效
    expect_effect: [{ element: { selector: { label_contains: 'WORLD-BETA' }, exists: true } }],
  })
  ctx.check('动作后 settle/observe_after/expect_effect 真机生效',
    click1.ok === true && Boolean(click1.post_observe) && click1.verification?.status === 'satisfied',
    JSON.stringify({ ob: click1.post_observe?.status, v: click1.verification?.status, r: String(click1.result || '').slice(-120) }))
  await delay(250)
  const clickFile = (() => { try { return readFileSync(fixture.logFile, 'utf8') } catch { return '' } })()
  ctx.check('fixture 按钮点击独立见证（精确一次）', /click=1 toggled=True/.test(clickFile), clickFile.trim().slice(0, 80))

  const obsNative = await callTool('screen_observe', { window_id: windowId, mode: 'native', ocr: true, force: true })
  const ocrText = (obsNative.ocr?.lines || []).map((l) => l.text).join(' ')
  ctx.check('screen_observe(native, ocr:true) 真机 WinRT OCR 读到 WORLD-BETA',
    obsNative.ok === true && obsNative.ocr?.status === 'ok' && /WORLD/i.test(ocrText),
    JSON.stringify({ ocr: obsNative.ocr, hasImage: Boolean(obsNative.image) }).slice(0, 260))

  const ann = await callTool('screen_observe', { window_id: windowId, mode: 'ax', annotate: true, force: true })
  ctx.check('screen_observe(annotate:true) SoM 标注图+图例',
    ann.ok === true && Array.isArray(ann.annotations) && ann.annotations.length > 0 && Boolean(ann.image?.attachmentId),
    JSON.stringify({ ok: ann.ok, n: ann.annotations?.length, image: Boolean(ann.image), result: String(ann.result || '').slice(0, 160) }))

  const vText = await callTool('computer_verify', { window_id: windowId, visual_expect: [{ type: 'text_contains', text: 'WORLD-BETA' }] })
  ctx.check('computer_verify visual_expect text_contains(WORLD-BETA) 真机 satisfied',
    vText.ok === true && vText.status === 'satisfied' && vText.visual?.status === 'satisfied',
    JSON.stringify(vText.visual).slice(0, 220))

  const obs2 = await callTool('screen_observe', { window_id: windowId, mode: 'ax', force: true })
  const btn2 = (obs2.elements || []).find((e) => /Change/i.test(String(e.label || '')))
  const region = { x: 20, y: 80, w: 320, h: 110 }
  const click2 = await callTool('computer_click', { element: btn2?.index, snapshot_id: obs2.snapshotId, verify_region: region })
  ctx.check('动作后 verify_region 真机像素 changed（标签区）',
    click2.ok === true && click2.pixel_verification?.status === 'changed'
      && click2.pixel_verification?.changedPixels > 0,
    JSON.stringify(click2.pixel_verification).slice(0, 260))

  const reg1 = await callTool('computer_verify', { window_id: windowId, visual_expect: [{ type: 'region_changed', region }] })
  ctx.check('visual_expect region_changed 首调抓基线 unknown', reg1.ok === false && reg1.status === 'unknown'
    && reg1.visual?.results?.[0]?.code === 'baseline_captured', JSON.stringify(reg1.visual).slice(0, 200))
  const obs3 = await callTool('screen_observe', { window_id: windowId, mode: 'ax', force: true })
  const btn3 = (obs3.elements || []).find((e) => /Change/i.test(String(e.label || '')))
  const click3 = await callTool('computer_click', { element: btn3?.index, snapshot_id: obs3.snapshotId })
  ctx.check('第三次点击（切回 HELLO-ALPHA）确认', click3.ok === true, String(click3.result || '').slice(0, 120))
  await delay(300)
  const reg2 = await callTool('computer_verify', { window_id: windowId, visual_expect: [{ type: 'region_changed', region }] })
  ctx.check('visual_expect region_changed 动作后 satisfied', reg2.ok === true && reg2.status === 'satisfied',
    JSON.stringify(reg2.visual?.results?.[0] || {}).slice(0, 220))

  const wf = await callTool('computer_wait_for', {
    window_id: windowId, timeoutMs: 8000, pollMs: 500,
    visual_expect: [{ type: 'text_contains', text: 'WORLD-BETA' }],
  })
  ctx.check('computer_wait_for visual_expect 真机轮询收敛（WORLD-BETA）', wf.ok === true && wf.visual?.status === 'satisfied',
    JSON.stringify({ attempts: wf.attempts, status: wf.status, visual: wf.visual, result: String(wf.result || '').slice(0, 160), clicks: clickFile }).slice(0, 500))

  const pop = await callTool('computer_popup', { action: 'list', pid: fixturePid, exclude_window_id: windowId })
  ctx.check('computer_popup list 真机发现 owned 弹窗（只读）',
    pop.ok === true && pop.popup?.windows?.some((w) => w.title === fixture.popupTitle)
      && pop.popup.windows.some((w) => typeof w.actionable === 'boolean'),
    JSON.stringify(pop.popup?.windows || []).slice(0, 300))
  const popTarget = pop.popup?.windows?.find((w) => w.title === fixture.popupTitle)
  if (popTarget) {
    const cap = await callTool('computer_popup', { action: 'capture', hwnd: popTarget.hwnd, pid: fixturePid, ocr: true })
    ctx.check('computer_popup capture + OCR 摘要真机（不回显原始行）',
      cap.ok === true && cap.popup?.hwnd === popTarget.hwnd && cap.popup?.pid === fixturePid && cap.ocr?.status === 'ok'
        && Number.isInteger(cap.ocr?.lineCount) && cap.ocr.lineCount >= 1
        && cap.ocr?.lines === undefined && Boolean(cap.image?.attachmentId),
      JSON.stringify({ popup: cap.popup, ocr: cap.ocr, hasImage: Boolean(cap.image) }).slice(0, 260))
  } else {
    ctx.check('computer_popup capture + OCR 真机', false, '未找到 owned popup 窗口')
  }

  const obs4 = await callTool('screen_observe', { window_id: windowId, mode: 'ax', force: true })
  const btn4 = (obs4.elements || []).find((e) => /Change/i.test(String(e.label || '')))
  const beforeDry = fixture.readState()
  const dry = await callTool('computer_batch', {
    snapshot_id: obs4.snapshotId, dry_run: true,
    steps: [{ tool: 'computer_click', args: { element: btn4?.index } }, { tool: 'computer_wait', args: { ms: 50 } }],
  })
  await delay(180)
  const afterDry = fixture.readState()
  const batch = await callTool('computer_batch', {
    snapshot_id: obs4.snapshotId,
    steps: [{ tool: 'computer_click', args: { element: btn4?.index } }, { tool: 'computer_wait', args: { ms: 60 } }],
    allow_unverified: true,
  })
  const afterBatch = await fixture.waitState((s) => Number(s.changeClicks) === 4, 2500)
  const batchLog = (() => { try { return readFileSync(fixture.logFile, 'utf8') } catch { return '' } })()
  ctx.check('computer_batch dry_run 零副作用 + 实际两步真机通过（fixture 见证 click=4）',
    dry.ok === true && dry.batch?.dryRun === true
      && Number(beforeDry?.changeClicks) === 3 && Number(afterDry?.changeClicks) === 3
      && afterDry?.labelText === 'WORLD-BETA'
      && batch.ok === true && batch.batch?.completed === 2 && batch.batch?.allDone === true
      && Number(afterBatch?.changeClicks) === 4 && afterBatch?.labelText === 'HELLO-ALPHA'
      && /click=4 toggled=False/.test(batchLog),
    JSON.stringify({ dry: dry.batch?.steps?.length, batch: batch.batch, before: beforeDry?.changeClicks, afterDry: afterDry?.changeClicks, afterBatch: afterBatch?.changeClicks, label: afterBatch?.labelText, log: batchLog.trim() }).slice(0, 360))
  return { phase: name, ok: true }
}

export async function finalize(ctx) {
  // 默认 off 拒绝会在末尾重新 apply 一次 off 配置（此时其他 phase 已完成）。
  ctx.applyConfig({ ...ctx.config, visualEnhance: 'off', batchMode: 'off' })
  const { callTool, windowId, fixturePid } = ctx
  const beforeOff = ctx.fixture.readState()
  const offObs = await callTool('screen_observe', { window_id: windowId, ocr: true })
  const offPopup = await callTool('computer_popup', { action: 'list', pid: fixturePid })
  const offBatch = await callTool('computer_batch', { snapshot_id: 'x', dry_run: true, steps: [{ tool: 'computer_wait', args: { ms: 1 } }] })
  await delay(150)
  const afterOff = ctx.fixture.readState()
  const unchanged = beforeOff && afterOff
    && Number(beforeOff.changeClicks) === Number(afterOff.changeClicks)
    && Number(beforeOff.safetyClicks) === Number(afterOff.safetyClicks)
    && beforeOff.text === afterOff.text && Number(beforeOff.passwordLen) === Number(afterOff.passwordLen)
  ctx.check('默认 off 拒绝：visual/popup/batch 且零副作用（fixture 状态不变）',
    offObs.ok === false && /\[visual_enhance_disabled\]/.test(offObs.result)
      && offPopup.ok === false && /\[visual_enhance_disabled\]/.test(offPopup.result)
      && offBatch.ok === false && /\[batch_disabled\]/.test(offBatch.result) && unchanged,
    `${String(offObs.result).slice(0, 40)} | ${String(offPopup.result).slice(0, 40)} | ${String(offBatch.result).slice(0, 40)} | unchanged=${unchanged}`)
  return { phase: name, ok: true }
}
