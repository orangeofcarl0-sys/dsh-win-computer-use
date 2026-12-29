/**
 * 离线冒烟：真实三级投递升级链（deliveryMode='auto'）。
 *
 * P0-0（2026-11-09）：此前本测试把整个 lib/cua.js 替换成一份 cuaDeliver 复刻实现，
 * 实际测的是复刻而不是生产代码。现在 cuaDeliver 支持 opts.call 注入，本测试直接
 * 导入真实 lib/cua.js，用假 call 驱动，覆盖：
 *   A. background 拒 → foreground 前台锁拒 → bring_to_front 绕锁 → 成功 → 恢复原前台
 *   B. hotkey 的 XAML 先验拒绝（非 JSON 抛错）→ 不升级、不 bring_to_front
 *   C. 正常成功 → 零升级注记
 *   D. unverifiable + 指针类 → L3，且 bring_to_front 的 target 带 window_id
 *   E. deliveryMode=background 强制后台 → 单次调用
 *   F. background 拒 → foreground 成功 → L2 注记
 *   G. bring_to_front 未返回 previous_fg_hwnd → 明确提示未恢复
 *   H. 无 pid + 前台锁拒 → 不尝试 L3
 */
import { cuaDeliver } from '../lib/cua.js'
import { resetWindowMap } from '../lib/windowMap.js'

let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ' — ' + detail : ''}`)
}

const freshHistory = () => { resetWindowMap(); return [] }
const payload = (extra = {}) => ({
  session: 'smoke', pid: 100, window_id: 7, delivery_mode: 'background', ...extra,
})

// ── A: 完整 L1 → L2 → L3 → 恢复 ─────────────────────────────────────
{
  const history = freshHistory()
  const call = async (tool, args = {}) => {
    history.push({ tool, args })
    if (tool === 'bring_to_front') {
      if (Number(args.window_id) === 111) return { ok: true, effect: 'confirmed' }
      return { previous_fg_hwnd: 111, now_fg_hwnd: 222 }
    }
    if (tool === 'list_windows') return { windows: [{ window_id: 111, pid: 7 }] }
    if (tool === 'scroll') {
      if (args.delivery_mode === 'background') {
        return { code: 'background_unavailable', escalation: { recommended: 'foreground' } }
      }
      // 第一次 foreground 被前台锁拦截；bring_to_front 之后第二次成功。
      if (history.filter((c) => c.tool === 'bring_to_front').length === 0) {
        return { code: 'foreground_unavailable', reason: 'target window was not foreground' }
      }
      return { effect: 'confirmed', delivery: { mode: 'foreground' } }
    }
    return {}
  }
  const r = await cuaDeliver('scroll', payload(), 'auto', { call })
  const chain = history.map((c) => c.tool + (c.args.window_id !== undefined ? '@' + c.args.window_id : ''))
  check('A: 三级链触发并恢复原前台', /bring_to_front 绕锁/.test(r.note) && /已恢复原前台/.test(r.note), chain.join(' -> '))
  check('A: bring_to_front 使用 payload 的 window_id', history.some((c) => c.tool === 'bring_to_front' && c.args.window_id === 7))
  check('A: 恢复调用指向 previous_fg_hwnd（pid+window_id）', history.at(-1)?.tool === 'bring_to_front'
    && history.at(-1)?.args.window_id === 111 && history.at(-1)?.args.pid === 7, JSON.stringify(history.at(-1)))
}

// ── B: hotkey XAML 先验拒绝 → 不升级 ────────────────────────────────
{
  const history = freshHistory()
  const call = async (tool, args = {}) => {
    history.push({ tool, args })
    if (tool === 'hotkey') {
      if (args.delivery_mode === 'background') {
        return { code: 'background_unavailable', escalation: { recommended: 'foreground' } }
      }
      throw new Error('could not find a UIA AcceleratorKey or (Ctrl+X)-style name hint')
    }
    return {}
  }
  const r = await cuaDeliver('hotkey', payload({ keys: ['ctrl', 'x'] }), 'auto', { call })
  check('B: hotkey 前置拒绝不触发 bring_to_front', !history.some((c) => c.tool === 'bring_to_front'), `calls=${history.length}`)
  check('B: 错误被规范化为结构化回执', /UIA AcceleratorKey/.test(JSON.stringify(r.value)))
}

// ── C: 正常成功 → 零升级 ─────────────────────────────────────────────
{
  const history = freshHistory()
  const call = async (tool, args = {}) => {
    history.push({ tool, args })
    return { effect: 'confirmed', delivery: { mode: 'background' } }
  }
  const r = await cuaDeliver('click', payload(), 'auto', { call })
  check('C: 正常成功零升级注记', r.note === '' && history.length === 1, `calls=${history.length}`)
}

// ── D: unverifiable + 指针类 → L3，target 带 window_id ────────────────
{
  const history = freshHistory()
  const call = async (tool, args = {}) => {
    history.push({ tool, args })
    if (tool === 'bring_to_front') return { previous_fg_hwnd: 111 }
    if (tool === 'click') {
      return args.delivery_mode === 'background'
        ? { effect: 'unverifiable', delivery: { mode: 'background' } }
        : { effect: 'confirmed', delivery: { mode: 'foreground' } }
    }
    return {}
  }
  const r = await cuaDeliver('click', payload(), 'auto', { call })
  const btf = history.find((c) => c.tool === 'bring_to_front')
  // element_token 动作已发送，unverifiable 不应再前台重试（否则重复点击/双提交）。
  const elementHistory = []
  const elementCall = async (tool) => {
    elementHistory.push({ tool })
    if (tool === 'click' || tool === 'scroll') return { effect: 'unverifiable', delivery: { mode: 'background' } }
    return {}
  }
  const rElClick = await cuaDeliver('click', payload({ element_token: 'tok-0' }), 'auto', { call: elementCall })
  const rElScroll = await cuaDeliver('scroll', payload({ element_token: 'tok-0' }), 'auto', { call: elementCall })
  // 坐标后台经 accessibility/uia 路由已实际执行（如 WPF UIA Invoke），同样不得再 L3 重试。
  const a11yHistory = []
  const a11yCall = async (tool) => {
    a11yHistory.push({ tool })
    if (tool === 'click') return { effect: 'unverifiable', delivery: { mode: 'background' }, route: 'accessibility' }
    return {}
  }
  const rA11y = await cuaDeliver('click', payload(), 'auto', { call: a11yCall })
  check('D: unverifiable 触发 L3 且注入 window_id；element_token 与 accessibility 路由不重试',
    /绕锁/.test(r.note) && btf?.args.window_id === 7
      && rElClick.value?.effect === 'unverifiable' && rElScroll.value?.effect === 'unverifiable'
      && elementHistory.filter((c) => c.tool === 'click').length === 1
      && elementHistory.filter((c) => c.tool === 'scroll').length === 1
      && !elementHistory.some((c) => c.tool === 'bring_to_front')
      && rA11y.value?.effect === 'unverifiable' && rA11y.note === ''
      && a11yHistory.length === 1 && a11yHistory[0].tool === 'click',
    `${history.map((c) => c.tool).join(' -> ')} | element=${elementHistory.map((c) => c.tool).join(',')} | a11y=${a11yHistory.map((c) => c.tool).join(',')}`)
}

// ── E: 强制后台 → 单次调用、无升级 ───────────────────────────────────
{
  const history = freshHistory()
  const call = async (tool, args = {}) => {
    history.push({ tool, args })
    return { code: 'background_unavailable', escalation: { recommended: 'foreground' } }
  }
  const r = await cuaDeliver('scroll', payload(), 'background', { call })
  check('E: deliveryMode=background 只调一次', history.length === 1 && r.note === '', `calls=${history.length}`)
}

// ── F: background 拒 → foreground 成功（L2）──────────────────────────
{
  const history = freshHistory()
  const call = async (tool, args = {}) => {
    history.push({ tool, args })
    return args.delivery_mode === 'background'
      ? { code: 'background_unavailable', escalation: { recommended: 'foreground' } }
      : { effect: 'confirmed', delivery: { mode: 'foreground' } }
  }
  const r = await cuaDeliver('type_text', payload({ text: 'hi' }), 'auto', { call })
  const occHistory = []
  const occCall = async (tool, args = {}) => {
    occHistory.push({ tool, args })
    return args.delivery_mode === 'background'
      ? { effect: 'refused', code: 'background_occluded' }
      : { effect: 'confirmed', delivery: { mode: 'foreground' } }
  }
  const rOcc = await cuaDeliver('click', payload(), 'auto', { call: occCall })
  // 0.87+：type_text 前台输入先 bring_to_front 再输入并恢复原前台，
  // 避免驱动内部“激活后立即 SendInput”丢首字符（实测 WPF "BG-OK"→"G-OK"）。
  const v87 = freshHistory()
  const v87Call = async (tool, args = {}) => {
    v87.push({ tool, args })
    if (tool === 'bring_to_front') {
      return Number(args.window_id) === 7
        ? { previous_fg_hwnd: 111, now_fg_hwnd: 7 }
        : { landed_on_target: true }
    }
    if (tool === 'list_windows') return { windows: [{ window_id: 111, pid: 7 }] }
    if (tool === 'type_text') {
      return args.delivery_mode === 'background'
        ? { effect: 'refused', code: 'background_occluded' }
        : { effect: 'unverifiable', delivery: { mode: 'foreground' } }
    }
    return {}
  }
  const caps87 = { v087: true, typeTextPreflight: true }
  const r87 = await cuaDeliver('type_text', payload({ text: 'hi' }), 'auto', { call: v87Call, caps: caps87 })
  const chain87 = v87.map((c) => `${c.tool}${c.args.delivery_mode ? ':' + c.args.delivery_mode : ''}${c.tool === 'bring_to_front' ? '@' + c.args.window_id : ''}`)
  check('F: L2 成功并附注记；background_occluded 同样触发 L2；0.87 type_text 前置+恢复',
    /已前台重试一次/.test(r.note) && history.length === 2
      && /已前台重试一次/.test(rOcc.note) && occHistory.length === 2
      && /已前台重试一次/.test(r87.note) && /已恢复原前台/.test(r87.note)
      && chain87[0] === 'type_text:background' && chain87.at(-1) === 'bring_to_front@111'
      && chain87.indexOf('bring_to_front@7') < chain87.indexOf('type_text:foreground'),
    `calls=${history.length} occ=${occHistory.length} | ${chain87.join(',')}`)
}

// ── G: bring_to_front 未确认 → 明确提示 ───────────────────────────────
{
  const history = freshHistory()
  const call = async (tool, args = {}) => {
    history.push({ tool, args })
    if (tool === 'bring_to_front') return {}
    return (args.delivery_mode === 'background'
      ? { code: 'background_unavailable' }
      : { code: 'foreground_unavailable' })
  }
  const r = await cuaDeliver('scroll', payload(), 'auto', { call })
  check('G: 未返回 previous_fg_hwnd → 明说未恢复', /未确认成功，原前台未恢复/.test(r.note), r.note.trim())
}

// ── H: 无 pid + 前台锁拒 → 不尝试 L3 ────────────────────────────────
{
  const history = freshHistory()
  const call = async (tool, args = {}) => {
    history.push({ tool, args })
    return (args.delivery_mode === 'background'
      ? { code: 'background_unavailable' }
      : { code: 'foreground_unavailable' })
  }
  const r = await cuaDeliver('scroll', payload({ pid: undefined }), 'auto', { call })
  check('H: 无 pid 不做 bring_to_front', !history.some((c) => c.tool === 'bring_to_front') && /前台锁拦截/.test(r.note),
    `calls=${history.length}`)
}

// ── J: press_key 0.52.13 advisory escalation 不触发 L3，原样返回 ──────
{
  const history = freshHistory()
  const advisory = {
    delivery: { mode: 'background' },
    effect: 'unverifiable',
    escalation: { reason: 'delivery_failed', target: 'foreground' },
    route: 'synthetic_events',
    hint: 'The key was sent but its effect is not confirmed.',
    summary: 'Sent a via PostMessage (not verified).',
  }
  const call = async (tool, args = {}) => {
    history.push({ tool, args })
    return advisory
  }
  const r = await cuaDeliver('press_key', payload({ key: 'a' }), 'auto', { call })
  check('J: press_key advisory 不升级且原样保留',
    r.value?.effect === 'unverifiable' && r.value?.escalation?.reason === 'delivery_failed'
      && r.note === '' && history.length === 1 && history[0].tool === 'press_key',
    `calls=${history.map((c) => c.tool).join(',')}`)
}

// ── I: L3 绕锁后仍前台锁拒 → 不得写“重试完成” ───────────────────────
{
  const history = freshHistory()
  const call = async (tool, args = {}) => {
    history.push({ tool, args })
    if (tool === 'bring_to_front') return { previous_fg_hwnd: 111 }
    return (args.delivery_mode === 'background'
      ? { code: 'background_unavailable' }
      : { code: 'foreground_unavailable', reason: 'still not foreground' })
  }
  const r = await cuaDeliver('scroll', payload(), 'auto', { call })
  check('I: L3 重试仍失败 → 明确“仍未送达”', /重试仍未送达/.test(r.note) && !/重试完成/.test(r.note), r.note.trim())
}

console.log(`\n结果：${failures ? '❌ ' + failures + ' 项失败' : '✅ 全部通过'}`)
process.exit(failures ? 1 : 0)
