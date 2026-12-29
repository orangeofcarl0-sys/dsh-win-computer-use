/**
 * verifyLocal.js —— cua-driver 0.87+ 的本地 verify_state 等价（只读三态求值）。
 *
 * 0.87 移除驱动 verify_state：verifyOnce 在 caps.verifyStateTool===false 时调用
 * verifyStateLocal。语义对齐 0.52.13 实测：selector role/label_contains 大小写不敏感；
 * 无匹配 exists:true → unknown(observation_unavailable)（而非 unsatisfied）；
 * 文档正文等不可信区域（Document/TextArea）不参与匹配，命中或窗口存在不可信区域却无可信匹配时
 * → unknown(untrusted_source)（与驱动“trusted element”限制一致，避免把自输入文本当证据）；
 * enabled/value_equals 不符 → unsatisfied；缺字段/不支持值 → unknown(unsupported_predicate)；
 * 可选谓词字段 null 视同缺省（对齐驱动 Option 反序列化）；
 * window 不存在 → unsatisfied；非法形状 → unknown(invalid_predicate)；unknown 永不算成功。
 * 0.87 串行 MCP 快路径：pid 已知且仅 element 谓词时直接 get_window_state（省一次 list_windows）；
 * 取树失败/混合 window 谓词/缺少 pid 时回退原 list_windows 路径，逐字段保持三态语义。
 * 使用独立 session ${CUA_SESSION}-verify 调 get_window_state，不替换主动作快照 token。
 */
import { cuaCall, CUA_SESSION } from './cua.js'
import { roleKey, roleDisplay } from './roles.js'
import { isDocumentRole } from './observe/format.js'
const LOCAL_VERIFY_SESSION = `${CUA_SESSION}-verify`
// 本地验证使用独立驱动 session 以保留主动作 token；记录是否实际用过，
// 供 computer_stop / 插件 dispose 时尽力 end_session，避免驱动 daemon 累积会话。
let verifySessionUsed = false
let verifySessionNeedsStart = false

/**
 * 尽力结束本地验证 session（供 ops.stop / lifecycle.dispose 调用）。
 * 不抛错：会话结束失败不影响 stop/卸载；下次本地验证会按需 start_session 重建。
 */
export async function endLocalVerifySession(timeoutMs = 1000) {
  if (!verifySessionUsed) return { skipped: true }
  verifySessionUsed = false
  verifySessionNeedsStart = true
  const limit = Math.max(50, Number(timeoutMs) || 1000)
  try {
    const v = await cuaCall('end_session', { session: LOCAL_VERIFY_SESSION }, { timeoutMs: limit })
    const refusal = v && typeof v === 'object' ? (v.refusal || v.code || v.error || '') : ''
    return refusal ? { ok: false, error: String(refusal) } : { ok: true, value: v }
  } catch (err) {
    return { ok: false, error: String(err?.message || err) }
  }
}
const VALUABLE_ROLES = new Set(['edit', 'document', 'combobox', 'searchbox', 'spinner'])
const LOCAL_NO_MATCH = '{"contains_untrusted_region":false,"elements_complete":false,"matches":0}'

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v)
}

function localWindowObserved(hit) {
  if (!hit) return JSON.stringify({ exists: false })
  const b = hit.bounds || hit.frame || {}
  const x = Number(b.x)
  const y = Number(b.y)
  const width = Number(b.width ?? b.w)
  const height = Number(b.height ?? b.h)
  const bounds = [x, y, width, height].every(Number.isFinite)
    ? { x, y, width, height }
    : null
  return JSON.stringify(bounds ? { bounds, exists: true } : { exists: true })
}

function presentKeys(obj) {
  return Object.keys(obj).filter((k) => obj[k] !== undefined && obj[k] !== null)
}

/** 校验并求值一条本地谓词；返回 {status, unknown_reason, observed_json} 或 {kind:'element'|'window', ...}。 */
function parseLocalPredicate(pred) {
  if (!isPlainObject(pred)) return { invalid: 'invalid_predicate' }
  const keys = presentKeys(pred)
  if (keys.length !== 1) return { invalid: 'invalid_predicate' }
  if (keys[0] === 'window') {
    const w = pred.window
    if (!isPlainObject(w)) return { invalid: 'invalid_predicate' }
    const wk = presentKeys(w)
    if (wk.length === 0 || wk.some((k) => k !== 'exists' && k !== 'bounds')) return { invalid: 'invalid_predicate' }
    const exists = w.exists != null ? w.exists : undefined
    if (exists !== undefined && typeof exists !== 'boolean') return { invalid: 'invalid_predicate' }
    let bounds = null
    if (w.bounds != null) {
      const b = w.bounds
      if (!isPlainObject(b)) return { invalid: 'invalid_predicate' }
      const bk = presentKeys(b)
      if (bk.some((k) => !['x', 'y', 'width', 'height', 'tolerance_px'].includes(k))) return { invalid: 'invalid_predicate' }
      const x = Number(b.x); const y = Number(b.y); const width = Number(b.width); const height = Number(b.height)
      if (![x, y, width, height].every(Number.isFinite)) return { invalid: 'invalid_predicate' }
      const tol = b.tolerance_px == null ? 0 : Number(b.tolerance_px)
      if (!Number.isFinite(tol) || tol < 0 || tol > 100) return { invalid: 'invalid_predicate' }
      bounds = { x, y, width, height, tol }
    }
    if (exists === undefined && !bounds) return { invalid: 'invalid_predicate' }
    return { kind: 'window', exists, bounds }
  }
  const e = pred.element
  if (!isPlainObject(e)) return { invalid: 'invalid_predicate' }
  const ek = presentKeys(e)
  if (ek.some((k) => !['selector', 'exists', 'enabled', 'selected', 'value_equals'].includes(k))) return { invalid: 'invalid_predicate' }
  const sel = e.selector
  if (!isPlainObject(sel)) return { invalid: 'invalid_predicate' }
  const sk = presentKeys(sel)
  if (sk.length === 0 || sk.some((k) => k !== 'role' && k !== 'label_contains')) return { invalid: 'invalid_predicate' }
  const role = sel.role != null ? sel.role : undefined
  const labelContains = sel.label_contains != null ? sel.label_contains : undefined
  if (role !== undefined && (typeof role !== 'string' || role.length === 0)) return { invalid: 'invalid_predicate' }
  if (labelContains !== undefined && (typeof labelContains !== 'string' || labelContains.length === 0)) return { invalid: 'invalid_predicate' }
  const exists = e.exists != null ? e.exists : undefined
  const enabled = e.enabled != null ? e.enabled : undefined
  const selected = e.selected != null ? e.selected : undefined
  const valueEquals = e.value_equals != null ? e.value_equals : undefined
  if (exists !== undefined && exists !== true) return { invalid: 'invalid_predicate' }
  if (enabled !== undefined && typeof enabled !== 'boolean') return { invalid: 'invalid_predicate' }
  if (selected !== undefined && typeof selected !== 'boolean') return { invalid: 'invalid_predicate' }
  if (valueEquals !== undefined && typeof valueEquals !== 'string') return { invalid: 'invalid_predicate' }
  if (exists === undefined && enabled === undefined && selected === undefined && valueEquals === undefined) return { invalid: 'invalid_predicate' }
  return {
    kind: 'element',
    selector: { ...(role !== undefined ? { role } : {}), ...(labelContains !== undefined ? { label_contains: labelContains } : {}) },
    exists,
    enabled,
    selected,
    valueEquals,
  }
}

function localElementObserved(el) {
  const f = el.frame || {}
  const out = {
    element_index: Number(el.element_index ?? el.index),
    enabled: el.enabled,
    frame: { h: f.h ?? f.height, w: f.w ?? f.width, x: f.x, y: f.y },
    label: String(el.label ?? el.name ?? ''),
    role: roleDisplay(el.role),
  }
  if (typeof el.value === 'string' && el.value !== '') out.value = el.value
  return JSON.stringify(out)
}

function isUntrustedElement(el) {
  const key = roleKey(el?.role)
  return key === 'document' || isDocumentRole(el?.role)
}

function evaluateLocalElement(parsed, elements) {
  if (!Array.isArray(elements)) {
    return { status: 'unknown', unknown_reason: 'observation_unavailable', observed_json: LOCAL_NO_MATCH }
  }
  const sel = parsed.selector
  const wantRole = sel.role !== undefined ? roleKey(sel.role) : null
  const wantLabel = sel.label_contains !== undefined ? sel.label_contains.toLowerCase() : null
  const matches = elements.filter((el) => {
    if (!isPlainObject(el)) return false
    if (wantRole !== null && roleKey(el.role) !== wantRole) return false
    if (wantLabel !== null) {
      const label = String(el.label ?? el.name ?? '').toLowerCase()
      if (!label.includes(wantLabel)) return false
    }
    return true
  })
  const trustedMatches = matches.filter((el) => !isUntrustedElement(el))
  if (trustedMatches.length === 0) {
    // 文档正文等不可信区域不参与证据求值：命中不可信元素，或窗口含不可信区域导致缺失无法证明时，
    // 返回 unknown(untrusted_source)（对齐 0.52 verify_state 的 trusted element 语义）。
    if (matches.some(isUntrustedElement)) {
      return { status: 'unknown', unknown_reason: 'untrusted_source', observed_json: JSON.stringify({ matches: matches.length }) }
    }
    if (elements.some((el) => isPlainObject(el) && isUntrustedElement(el))) {
      return {
        status: 'unknown',
        unknown_reason: 'untrusted_source',
        observed_json: '{"contains_untrusted_region":true,"elements_complete":false,"matches":0}',
      }
    }
    return { status: 'unknown', unknown_reason: 'observation_unavailable', observed_json: LOCAL_NO_MATCH }
  }
  const first = trustedMatches[0]
  let unsupported = false
  let satisfied = false
  let evaluatedAny = false
  for (const el of trustedMatches) {
    let ok = true
    if (parsed.selected !== undefined) {
      if (typeof el.selected !== 'boolean') { unsupported = true; continue }
      evaluatedAny = true
      if (el.selected !== parsed.selected) ok = false
    }
    if (parsed.valueEquals !== undefined) {
      const key = roleKey(el.role)
      const valueSupported = typeof el.value === 'string' && (el.value !== '' || VALUABLE_ROLES.has(key))
      if (!valueSupported) { unsupported = true; continue }
      evaluatedAny = true
      if (el.value !== parsed.valueEquals) ok = false
    }
    if (parsed.enabled !== undefined) {
      if (typeof el.enabled !== 'boolean') { unsupported = true; continue }
      evaluatedAny = true
      if (el.enabled !== parsed.enabled) ok = false
    }
    if (ok) { satisfied = true; break }
  }
  const observed = localElementObserved(first)
  if (satisfied) return { status: 'satisfied', unknown_reason: null, observed_json: observed }
  if (unsupported && !evaluatedAny) {
    return { status: 'unknown', unknown_reason: 'unsupported_predicate', observed_json: observed }
  }
  // 有 supported 约束但都不满足 → unsatisfied；若同一谓词混合 supported/unsupported，保守取 unknown。
  if (unsupported) return { status: 'unknown', unknown_reason: 'unsupported_predicate', observed_json: observed }
  return { status: 'unsatisfied', unknown_reason: null, observed_json: observed }
}

function evaluateLocalWindow(parsed, hit) {
  const observed = localWindowObserved(hit)
  if (parsed.exists !== undefined) {
    const exists = Boolean(hit)
    if (exists !== parsed.exists) return { status: 'unsatisfied', unknown_reason: null, observed_json: observed }
  }
  if (parsed.bounds) {
    if (!hit) return { status: 'unsatisfied', unknown_reason: null, observed_json: observed }
    const b = hit.bounds || hit.frame || {}
    const got = { x: Number(b.x), y: Number(b.y), width: Number(b.width ?? b.w), height: Number(b.height ?? b.h) }
    if (!Object.values(got).every(Number.isFinite)) {
      return { status: 'unknown', unknown_reason: 'observation_unavailable', observed_json: observed }
    }
    const want = parsed.bounds
    const close = Math.abs(got.x - want.x) <= want.tol
      && Math.abs(got.y - want.y) <= want.tol
      && Math.abs(got.width - want.width) <= want.tol
      && Math.abs(got.height - want.height) <= want.tol
    if (!close) return { status: 'unsatisfied', unknown_reason: null, observed_json: observed }
  }
  return { status: 'satisfied', unknown_reason: null, observed_json: observed }
}

/**
 * 本地 verify_state 等价（0.87+）。只读：list_windows + 独立 session 的 get_window_state，
 * 不替换插件主动作会话的 element token；无驱动 verify_state 副作用。
 */
async function fetchLocalWindowState(pid, windowId, needElements, includeScreenshot) {
  if (verifySessionNeedsStart) {
    verifySessionNeedsStart = false
    await cuaCall('start_session', { session: LOCAL_VERIFY_SESSION }).catch(() => undefined)
  }
  verifySessionUsed = true
  const args = {
    session: LOCAL_VERIFY_SESSION,
    pid,
    window_id: Number(windowId),
    include_screenshot: Boolean(includeScreenshot),
  }
  if (needElements) {
    args.include_accessibility_tree = true
    args.tree_format = 'elements'
    args.max_elements = 2000
  } else {
    args.include_accessibility_tree = false
    args.screenshot_format = 'png'
  }
  return cuaCall('get_window_state', args)
}

export async function verifyStateLocal({ pid, windowId, expect, includeScreenshot = false }) {
  const parsed = expect.map((p) => parseLocalPredicate(p))
  const needElements = parsed.some((p) => p.kind === 'element')
  const reqPid = Number(pid)
  let windows = []
  let listOk = true
  let hit = null
  let effectivePid = Number.isFinite(reqPid) && reqPid > 0 ? reqPid : null
  let state = null
  // 0.87 串行 MCP 快路径：pid 已知且全部为元素谓词时，元素谓词只依赖 get_window_state，
  // 直接取树省掉一次 list_windows；取树失败再回退原路径（保持 unknown/unsatisfied/observation_unavailable 逐字段一致）。
  const elementOnlyWithPid = parsed.length > 0
    && parsed.every((p) => p.kind === 'element')
    && Number.isFinite(reqPid) && reqPid > 0
  let fastStateOk = false
  if (elementOnlyWithPid) {
    try {
      state = await fetchLocalWindowState(reqPid, windowId, true, includeScreenshot)
      fastStateOk = Boolean(state)
    } catch {
      state = null
    }
  }
  if (!fastStateOk) {
    state = null
    try {
      const v = await cuaCall('list_windows', {})
      windows = Array.isArray(v?.windows) ? v.windows : []
    } catch { listOk = false; windows = [] }
    hit = windows.find((w) => Number(w?.window_id) === Number(windowId)
      && (!(Number.isFinite(reqPid) && reqPid > 0) || Number(w?.pid) === reqPid)) || null
    effectivePid = Number.isFinite(reqPid) && reqPid > 0 ? reqPid : Number(hit?.pid)
    if (hit && (needElements || includeScreenshot)) {
      try {
        state = await fetchLocalWindowState(effectivePid, windowId, needElements, includeScreenshot)
      } catch {
        state = null
      }
    }
  }
  const elements = needElements && state ? (Array.isArray(state.elements) ? state.elements : []) : null
  const results = parsed.map((p, index) => {
    if (p.invalid) return { index, status: 'unknown', unknown_reason: p.invalid, observed_json: '' }
    if (p.kind === 'window') {
      if (!listOk) return { index, status: 'unknown', unknown_reason: 'observation_unavailable', observed_json: '' }
      return { index, ...evaluateLocalWindow(p, hit) }
    }
    return { index, ...evaluateLocalElement(p, elements) }
  })
  const anyUnsat = results.some((r) => r.status === 'unsatisfied')
  const allSat = results.length > 0 && results.every((r) => r.status === 'satisfied')
  const status = allSat ? 'satisfied' : (anyUnsat ? 'unsatisfied' : 'unknown')
  const out = {
    status,
    stable: allSat,
    predicates: results.map((r) => ({
      index: r.index,
      status: r.status,
      unknown_reason: r.unknown_reason ?? null,
      observed_json: r.observed_json ?? '',
    })),
  }
  if (includeScreenshot && state?.screenshot_png_b64) {
    out.screenshot_png_b64 = state.screenshot_png_b64
    out.screenshot_mime_type = state.screenshot_mime_type === 'image/jpeg' ? 'image/jpeg' : 'image/png'
  }
  return out
}
