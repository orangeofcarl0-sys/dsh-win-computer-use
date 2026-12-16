/**
 * observe/diff.js —— 状态差分、降噪缓存、应用身份缓存清理（per-Agent RuntimeState 存储）。
 */
import { createHash } from 'node:crypto'
import { currentRuntime, resetDriverAccessCache } from '../runtimeState.js'
import { getSnapshot } from '../snapshot.js'
import { safeStr, shortRole, VALUE_ROLES, SECRET_ROLES, DOCUMENT_ROLES } from './format.js'

const DEDUP_STATE_MAX = 64
const DEDUP_STATE_TTL_MS = 30 * 60 * 1000
const OBSERVE_HISTORY_MAX = 8
export const dedupState = () => currentRuntime().dedup
export const observeHistory = () => currentRuntime().observeHistory

/** 清空应用身份缓存（apply / 会话重置；避免旧 pid 身份在 TTL 内被复用）。 */
export function clearAppIdentityCache() {
  currentRuntime().appIdentityCache.clear()
}

/** 当前降噪缓存条目数（诊断与有界性测试）。 */
export function dedupStateSize() {
  return dedupState().size
}

export function pruneDedupState(now = Date.now()) {
  const state = dedupState()
  for (const [key, value] of state) {
    if (now - Number(value?.at || 0) > DEDUP_STATE_TTL_MS) state.delete(key)
  }
  while (state.size > DEDUP_STATE_MAX) {
    state.delete(state.keys().next().value)
  }
}
/** 观察差分用的元素内容指纹：不含 frame（窗口移动/缩放不应被误报成界面内容变化）。 */
function contentFingerprint(e) {
  return [
    String(e.role || ''),
    normalizeForHash(e.label ?? ''),
    e.valueHash ?? normalizeForHash(e.value ?? ''),
    e.enabled === undefined ? '' : String(e.enabled),
    e.selected === undefined ? '' : String(e.selected),
  ].join('|')
}

/**
 * 差分历史只保留紧凑指纹，不保留 Document 正文：
 * 值用 normalizeForHash 后的 SHA-1 参与比较，显示只用首行 48 字符。
 */
function compactForHistory(e) {
  const v = String(e.value ?? '')
  return {
    role: e.role || '',
    label: safeStr(e.label ?? '', 120),
    value: safeStr(v.split(String.fromCharCode(10))[0], 48),
    valueHash: v ? createHash('sha1').update(normalizeForHash(v)).digest('hex') : '',
    enabled: e.enabled,
    selected: e.selected,
    is_password: Boolean(e.is_password),
  }
}

function shortText(v, n = 24) {
  const s = String(v ?? '').split(String.fromCharCode(10))[0]
  return s.length > n ? s.slice(0, n) + '…' : s
}

function observeKeyOf(target) {
  return `${target.pid}:${target.window_id}`
}

/**
 * 计算“自上次观察以来”的内容差分（2026-11-15 t01 实证）。
 *
 * 动作回执多数是 unverifiable；模型唯一的证据来源是下一次观察。只回“状态未变/全量树”
 * 时，模型分不清“输入已生效”还是“没生效”，于是重复输入/重复点击。这里把标题、
 * 输入框当前值、状态栏文本（如“33 个字符”）、元素增删做成一行短差分，让模型立即停止重试。
 * 时间/行列噪声走 normalizeForHash，不误报；Document 正文只报“文档内容变化”，不外显。
 */
export function diffObserve(target, rawEls, mode = 'summary', { commitHistory = true } = {}) {
  const history = observeHistory()
  const key = observeKeyOf(target)
  const prev = history.get(key)
  const next = new Map((rawEls || []).map((e) => [e.element_index, compactForHistory(e)]))
  const out = { changed: null, titleChanged: false, added: 0, removed: 0, changedCount: 0, summary: '' }
  if (!prev) {
    if (commitHistory) {
      history.set(key, { title: target.title || '', at: Date.now(), els: next })
      if (history.size > OBSERVE_HISTORY_MAX) {
        history.delete(history.keys().next().value)
      }
    }
    return mode === false ? null : out
  }
  const parts = []
  const allChanged = []
  if (normalizeForHash(prev.title) !== normalizeForHash(target.title || '')) {
    out.titleChanged = true
    parts.push(`标题 “${shortText(prev.title, 40)}” → “${shortText(target.title, 40)}”`)
  }
  for (const i of next.keys()) if (!prev.els.has(i)) out.added++
  for (const i of prev.els.keys()) if (!next.has(i)) out.removed++
  if (out.added || out.removed) parts.push(`元素 +${out.added}/-${out.removed}`)
  const changed = []
  for (const [i, e] of next) {
    const old = prev.els.get(i)
    if (!old || contentFingerprint(old) === contentFingerprint(e)) continue
    out.changedCount++
    const role = shortRole(e.role)
    let line
    if (e.is_password || SECRET_ROLES.has(String(e.role || ''))) {
      line = `[${i}] ${role} 值变化（隐藏）`
    } else {
      const oldV = String(old.value ?? '')
      const newV = String(e.value ?? '')
      const oldL = String(old.label ?? '')
      const newL = String(e.label ?? '')
      if (VALUE_ROLES.has(String(e.role || '')) && (old.valueHash || oldV) !== (e.valueHash || newV)) {
        line = `[${i}] ${role} “${shortText(oldV)}” → “${shortText(newV)}”`
      } else if (normalizeForHash(oldL) !== normalizeForHash(newL)) {
        line = `[${i}] ${role} “${shortText(oldL)}” → “${shortText(newL)}”`
      } else if (/Document|TextArea/i.test(String(e.role || ''))) {
        line = `[${i}] ${role} 内容变化`
      } else {
        line = `[${i}] ${role} 状态变化`
      }
    }
    if (allChanged.length < 20) allChanged.push(line)
    if (changed.length < 4) changed.push(line)
  }
  if (changed.length) parts.push(changed.join('；'))
  if (out.changedCount > changed.length) parts.push(`另有 ${out.changedCount - changed.length} 项变化`)
  out.changed = parts.length > 0
  out.summary = parts.length ? parts.join('；') : '无可见变化'
  if (mode === 'full') {
    out.lines = allChanged
    out.truncated = out.changedCount > allChanged.length
  }
  if (commitHistory) {
    history.set(key, { title: target.title || '', at: Date.now(), els: next })
  }
  return mode === false ? null : out
}

/** 哈希前归一化：剔除不含语义的噪声（时间、行列指示），其余（标签/坐标/标题/bounds）全参与。 */
function normalizeForHash(s) {
  return String(s ?? '')
    .replace(/\d{1,2}:\d{2}(:\d{2})?\s*(AM|PM)?/gi, '<time>')      // 12:34 / 12:34:56
    .replace(/(line|行)\s*\d+\s*[,，]\s*(col|column|列)\s*\d+/gi, '<caret>')  // 行 1，列 1
    .replace(/\s+/g, ' ')
    .trim()
}

function dedupKeyOf(target, mode) {
  return `${target.pid}:${target.window_id}:${mode}`
}

function hashOfPayload(target, els, rawEls = []) {
  const parts = [
    target.app_name || '', normalizeForHash(target.title || ''),
    target.bounds ? `${target.bounds.x},${target.bounds.y},${target.bounds.width},${target.bounds.height}` : '',
  ]
  if (rawEls.length > 0) {
    // 严格指纹：必须覆盖会影响"界面是否变化"的全部语义字段。
    // 旧实现只看映射后的 label（label || value，且截断 48 字符），当 Edit 的 label 非空时
    // value 完全不参与 → 文本变化被误判"状态未变"（2026-11-09 P1-B）。
    for (const e of rawEls) {
      const f = e.frame || {}
      parts.push([
        e.element_index,
        e.role,
        normalizeForHash(e.label ?? ''),
        normalizeForHash(e.value ?? ''),
        e.enabled === undefined ? '' : String(e.enabled),
        e.selected === undefined ? '' : String(e.selected),
        (Array.isArray(e.actions) ? e.actions.join(',') : ''),
        e.is_password === true ? 'pw' : '',
        e.parent_index ?? '',
        e.depth ?? '',
        `${f.x ?? ''},${f.y ?? ''},${f.w ?? f.width ?? ''},${f.h ?? f.height ?? ''}`,
      ].join('|'))
    }
  } else {
    // 兜底：没有原始元素时用映射后的最小字段（仅测试/旧调用点）。
    for (const e of els) parts.push(`${e.index}|${e.role}|${normalizeForHash(e.label)}|${e.x},${e.y}`)
  }
  return createHash('sha1').update(parts.join('\n')).digest('hex')
}

function dedupStub(cfg, target, hit, mode, form) {
  const head = `窗口: ${safeStr(target.app_name)} · ${safeStr(target.title)}`
  const snap = getSnapshot()
  const dims = snap?.screenshotWidth && snap?.screenshotHeight
    ? `（源图 ${snap.screenshotWidth}×${snap.screenshotHeight}px）`
    : ''
  const base = `状态未变（快照 ${hit.snapshotId}，元素 ${hit.elementCount} 个，编号仍有效）。坐标=窗口截图原图像素${dims}（与 computer_click 同空间；预览缩放时用 screen_zoom+from_zoom=true）。`
  if (form === 'brief') return `${head}\n${base}`
  const keyLines = Array.isArray(hit.keyLines) && hit.keyLines.length
    ? `\n关键控件: ${hit.keyLines.join(' | ')}`
    : ''
  return `${head}\n${base}${keyLines}\n上次观察摘要: ${hit.digest}\n如需强制全量：screen_observe(force=true)`
}

/** 降噪 stub 的关键控件摘要：让模型不必为“编号在哪”再 force/native 一次。 */
function keyLinesOf(els) {
  return (els || [])
    .filter((e) => /输入框|下拉框|按钮|菜单项|标签页|列表项|复选|单选/.test(String(e.role || '')))
    .slice(0, 4)
    .map((e) => {
      const val = e.value && e.value !== e.label ? ` 值="${safeStr(e.value, 24)}"` : ''
      return `[${e.index}] ${e.role} "${safeStr(e.label, 24)}"${val}`
    })
}

/**
 * 未变判定与缓存（调用点：screenObserve 映射完元素之后）。
 * 命中 → 返回 stub 文本（走极简回执）；未命中 → 记录哈希并返回 null（走全量）。
 * force=true / 带 query / observeDedup=off 一律走全量。
 */
export function dedupEvaluate(cfg, target, mode, args, els, sid, consumedBefore = false, rawEls = [], suspectBefore = false) {
  if ((cfg.observeDedup || 'summary') === 'off') return null
  pruneDedupState()
  const state = dedupState()
  const key = dedupKeyOf(target, mode)
  const hash = hashOfPayload(target, els, rawEls)
  const prev = state.get(key)
  // 摘要只保留编号+角色（编号是模型继续动作所必需的；标签与坐标在上文里仍有）
  const digest = els.slice(0, 10).map((e) => `${e.index}:${e.role}`).join(' ') + (els.length > 10 ? ` …共${els.length}项` : '')
  // 快照被标 suspect 时不得再用“状态未变” stub：上次动作是否生效未知，必须给全量树。
  // suspectBefore 必须在 cacheSnapshot 之前捕获（安装新快照会清掉 suspect）。
  if (suspectBefore) return null
  // 只有"上次观察之后没有任何动作"（快照未被消费）时才敢断言状态未变——驱动每次观察都会给新
  // snapshot id（实测 s000001a3→s000001a4），所以不能用 sid 相等做判定，必须用插件的消费状态。
  const untouched = prev && prev.hash === hash && !consumedBefore
  if (!args.force && !args.query && untouched) {
    return {
      text: dedupStub(cfg, target, { ...prev, snapshotId: sid, elementCount: els.length }, mode, cfg.observeDedup || 'summary'),
      elements: prev.elements || [],
    }
  }
  state.set(key, {
    hash, snapshotId: sid, elementCount: els.length, digest, at: Date.now(),
    elements: els, keyLines: keyLinesOf(els),
  })
  pruneDedupState()
  return null
}

/** 清空降噪/差分/权限缓存（插件重新 apply / 会话重置时调用，避免陈旧状态被复用）。 */
export function dedupReset() {
  const runtime = currentRuntime()
  runtime.dedup.clear()
  runtime.observeHistory.clear()
  runtime.lastZoom.clear()
  resetDriverAccessCache()
  runtime.appIdentityCache.clear()
}

