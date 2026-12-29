/**
 * observe/render.js —— 观察模型元素映射与文本渲染（头部提示 + 正文 + 视觉块）。
 */
import { menuStateOf } from '../menu.js'
import {
  shortRole, safeStr, screenOriginOf, VALUE_ROLES, SECRET_ROLES, DOCUMENT_ROLES,
  labelOfElement, displayValue, localCenterOf, renderLine, accessNote,
} from './format.js'
import { foregroundHint, shellSkipNote } from './target.js'
import { currentRuntime, recordFastMetric } from '../runtimeState.js'

// fastMode 提示去重：按 per-Agent RuntimeState 保存已发送的窗口级提示 key。
const FAST_HINT_CACHE = new WeakMap()
function fastHintCache() {
  const rt = currentRuntime()
  let cache = FAST_HINT_CACHE.get(rt)
  if (!cache) { cache = new Set(); FAST_HINT_CACHE.set(rt, cache) }
  return cache
}

export function mapElementsForModel(target, elements) {
  const org = screenOriginOf(target)
  return elements.map((e) => {
    const c = localCenterOf(e, org)
    return {
      index: e.element_index,
      role: safeStr(shortRole(e.role), 40),
      // PLAN-context-budget D（保守两步）：标签 100→48 字符 + 多行折首行——
      // 超长/多行多为文档正文，需要全文时用 native/zoom 读；树里留短标签足够选目标。
      label: (() => {
        const raw = labelOfElement(e)
        const first = raw.split('\n')[0]
        return safeStr(first, 48) + (raw.includes('\n') ? ' …' : '')
      })(),
      value: displayValue(e),
      x: c ? c.x : null,
      y: c ? c.y : null,
    }
  })
}

/** Fast Mode 2.0 smart 行：保留编号/角色/短标签、值（值角色，密码隐藏）、状态标记与紧凑坐标。 */
export function renderSmartLine(e, mapped = null) {
  const role = shortRole(e?.role)
  const rawLabel = String(labelOfElement(e) || '').split('\n')[0]
  const label = safeStr(rawLabel, 48) + (String(labelOfElement(e) || '').includes('\n') ? ' …' : '')
  const parts = [`[${e?.element_index}] ${role}`]
  if (label) parts.push(`"${label}"`)
  const rawValue = mapped && typeof mapped.value === 'string' ? mapped.value : displayValue(e)
  const value = e?.is_password || SECRET_ROLES.has(String(e?.role || '')) ? '' : safeStr(rawValue || '', 32)
  if (value && value !== label) parts.push(`=${value}`)
  if (e?.is_password) parts.push('***')
  if (e?.enabled === false) parts.push('!disabled')
  if (e?.checked === true) parts.push('[x]')
  else if (e?.selected === true) parts.push('[*]')
  if (e?.expanded === true) parts.push('^')
  const c = mapped && Number.isFinite(mapped.x) && Number.isFinite(mapped.y)
    ? { x: mapped.x, y: mapped.y }
    : null
  if (c) parts.push(`@${c.x},${c.y}`)
  return parts.join(' ')
}

/** 详细级别：smart 为 Fast Mode 2.0 紧凑索引；compact/outline/summary 保持既有语义。 */
export function renderDetailLines(elements, mappedElements, detail = 'default') {
  if (detail === 'default') return elements.map((e, i) => renderLine(e, mappedElements[i]))
  if (detail === 'smart') return elements.map((e, i) => renderSmartLine(e, mappedElements[i]))
  return elements.map((e) => {
    const role = shortRole(e.role)
    const rawLabel = String(labelOfElement(e) || '').split('\n')[0]
    const label = safeStr(rawLabel, 48) + (String(labelOfElement(e) || '').includes('\n') ? ' …' : '')
    return `[${e.element_index}] ${role}${label ? ` "${label}"` : ''}`
  })
}

/** 阶段 5：文本渲染（头部 + 正文 + 视觉块）。 */
export function renderObserveText({ target, frontWindow, pickedFrontmost, matchCount, skippedShell = 0, onlyShell = false, effectiveMode, degraded, wantMode, access, scanNote, state, lines, elements, changes, visionText, queryOnly = false, nativeDialog = null, fastHints = false }) {
  const hintCache = fastHints ? fastHintCache() : null
  const hintPrefix = `${Number(target?.window_id)}:`
  const hint = (key, text) => {
    const k = hintPrefix + key
    if (!text) {
      if (hintCache) hintCache.delete(k)
      return null
    }
    if (!hintCache) return text
    if (hintCache.has(k)) {
      recordFastMetric('hintsDeduped')
      return null
    }
    hintCache.add(k)
    return text
  }
  // 跨窗口稳定的静态说明（坐标空间、驱动权限面）：fastMode 下同 Agent 只发送一次，
  // 文本变化（如权限面改变）时作为新 key 重新发送。小树观察的固定头部占比高，这一步比缩行更省。
  const globalHint = (key, text) => {
    if (!text) return text
    if (!hintCache) return text
    const k = `global:${key}`
    if (hintCache.has(k)) {
      recordFastMetric('hintsDeduped')
      return ''
    }
    hintCache.add(k)
    return text
  }
  let modeNote = `模式=${effectiveMode}`
  if (effectiveMode === 'vision') {
    modeNote += degraded && wantMode !== 'vision' ? '（AX 树为空自动降级）' : ''
  } else if (effectiveMode === 'native') {
    modeNote += degraded && wantMode !== 'native' ? '（AX 树为空自动降级）' : ''
  } else if (effectiveMode === 'native-dialog') {
    modeNote += '（UIA 不可读，Win32 子控件）'
  }
  const accessText = accessNote(access)
  modeNote += accessText ? globalHint(`access:${accessText}`, accessText) : ''
  modeNote += scanNote
  const srcW = Number(state?.screenshot_width) || 0
  const srcH = Number(state?.screenshot_height) || 0
  const srcDims = srcW > 0 && srcH > 0 ? `（源图 ${srcW}×${srcH}px）` : ''
  const hasOrigin = Boolean(screenOriginOf(target))
  const coordRaw = hasOrigin
    ? `坐标=窗口截图原图像素${srcDims}（与 computer_click 同空间，可直接传）。若界面预览被缩放，勿按预览显示尺寸估坐标；像素定位用 screen_zoom + from_zoom=true。`
    : '坐标=屏幕物理像素（缺少窗口 bounds，未换算；不要直接用于 computer_click，请用 element 编号或重新观察；也不要按缩放预览的显示尺寸估坐标）。'
  const coordNote = hasOrigin ? globalHint(`coord:${coordRaw}`, coordRaw) : coordRaw
  const frameNote = state?.frame_space === 'screenshot-unmapped'
    ? '（元素坐标只有截图空间、缺少窗口 bounds：不要用元素 @(x,y) 做像素点击，请用 screen_zoom + from_zoom=true。）'
    : ''
  const hasInput = (elements || []).some((e) => VALUE_ROLES.has(String(e.role || '')))
  // 顶层菜单栏标签不是“菜单已打开”；系统菜单项（系统/System）也不是弹出菜单。
  const menu = menuStateOf(elements)
  const hasDocument = (elements || []).some((e) => DOCUMENT_ROLES.test(String(e.role || '')))
  // 另存为对话框的“保存类型”是稳定标志；地址栏建议列表是 Ctrl+L 后 Enter 的陷阱。
  const isSaveDialog = (elements || []).some((e) => /保存类型|save as type/i.test(String(e.label || '')))
  const hasSuggestions = (elements || []).some((e) => /suggestionslist|建议列表/i.test(`${e.role || ''} ${e.label || ''}`))
  const docEl = (elements || []).find((e) => DOCUMENT_ROLES.test(String(e.role || '')))
  const snapId = queryOnly ? null : (state?.snapshot_id ?? null)
  const snapText = queryOnly
    ? '只读视图，无动作快照（旧动作快照已清除）'
    : snapId
      ? `快照 ${snapId}`
      : '无快照 id'
  const snapTextScoped = queryOnly
    ? snapText
    : snapId
      ? `${snapText}；per-Agent 单例`
      : snapText
  const header = [
    `窗口: ${safeStr(target.app_name)} · ${safeStr(target.title)}`,
    `pid=${target.pid} window_id=${target.window_id} ${modeNote} ${coordNote}${frameNote}`,
    foregroundHint(target, frontWindow) || null,
    queryOnly
      ? 'query 过滤视图（只读）：仅显示匹配元素，未建立动作快照（旧动作快照已清除）；元素编号不能用于动作。需要动作/from_zoom 请不带 query 重新 screen_observe。'
      : null,
    pickedFrontmost
      ? '注意：本次未指定 window 参数，已按 z 序取最前窗口（上）——若目标不是它，请显式传 window=<pid 或标题子串> 重新观察。'
      : null,
    shellSkipNote(skippedShell, onlyShell) || null,
    matchCount > 1
      ? `注意：目标匹配 ${matchCount} 个窗口，已取 z 序最前（pid=${target.pid} window_id=${target.window_id}）；多窗口请改用 window_id。`
      : null,
    changes && changes.changed !== null
      ? `自上次观察：${changes.summary}`
        + (Array.isArray(changes.lines) && changes.lines.length > 0 ? `\n${changes.lines.join('\n')}` : '')
        + (changes.truncated ? '\n（变化行已截断，仅显示前 20 条；完整树仍在上方）' : '')
      : null,
    hint('input', hasInput
      ? '输入框提示：预填字段优先 computer_set_value(element=编号, value=...) 覆盖；computer_type 是追加语义，可能接在旧值后。set_value 报“无 ValuePattern”时再点击+清空+type，不要三连击/连续退格。'
      : null),
    hint('save', isSaveDialog
      ? '另存为提示：对话框默认目录通常是源文件目录；先看面包屑/当前目录，或直接在“文件名”框 set_value 完整绝对路径（含目录），不要只填文件名就保存。'
      : null),
    hint('suggestions', hasSuggestions
      ? '地址栏提示：Ctrl+L 已全选地址文本；直接 computer_type 完整路径后 Enter。不要先按 Enter 接受建议列表（会导航到高亮建议/当前文件夹）。'
      : null),
    hint('document', hasDocument
      ? `文档窗口提示：输入优先 computer_type(element=${docEl?.element_index ?? '<文档编号>'}, text=...) + 默认后台投递；UIA 注入可能不置“未保存”标记，不要据此判断输入失败；星号/“未修改”不是失败证据，不要用 SPACE/BACKSPACE/重复输入强制置脏；无 element 的焦点输入在 WinUI 可能 delivery_failed/丢字。`
      : null),
    nativeDialog
      ? '原生对话框后端：UIA 树在模态期间不可读；按钮是 Win32 子控件。点击用 computer_click(element=编号)，走 BM_CLICK（异步/未验证）；仅支持单次左键，不支持 modifier/count>1/from_zoom；不要自动选择 Yes/No；点击后先观察对话框是否关闭。'
      : null,
    nativeDialog?.staticText
      ? `对话框文本: "${safeStr(nativeDialog.staticText, 200)}"`
      : null,
    nativeDialog?.hasEdit
      ? '对话框包含输入框：本原生后端只读取按钮，输入请走其它路径。'
      : null,
    menu.count >= 3 ? '菜单已打开：直接点菜单项编号，不要重复点菜单栏。' : null,
    effectiveMode === 'ax'
      ? `可见元素 ${lines.length} 个（树共 ${state.element_count}/${state.total_element_count}，${snapText}）`
      : effectiveMode === 'native'
        ? `AX 元素 ${lines.length} 个（${snapTextScoped}），原生直读截图如下 ${visionText}`
        : effectiveMode === 'native-dialog'
          ? `可见按钮 ${lines.length} 个（原生 Win32 控件，${snapTextScoped}）`
          : `AX 元素 ${lines.length} 个（${snapTextScoped}），视觉描述如下`,
  ].filter(Boolean).join('\n')

  let body = lines.length > 0
    ? lines.join('\n')
    : effectiveMode === 'native'
      ? '(AX 树无可用元素 —— 请直接看图，用截图坐标点击)'
      : effectiveMode === 'native-dialog'
        ? '(原生对话框没有可点击按钮)'
        : '(AX 树无可用元素)'
  if (degraded && lines.length === 0) {
    body += '（visualOnly: 本窗口无可用 AX 树，仅有视觉信息；元素编号不可用，坐标点击仍按截图传 x=,y=）'
  }
  const visionBlock = visionText && effectiveMode === 'vision' ? `\n── 视觉理解 ──\n${visionText}` : ''
  return { header, body, visionBlock }
}

