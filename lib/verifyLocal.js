/**
 * verifyLocal.js —— cua-driver 0.87+ 的本地 verify_state 等价（只读三态求值）。
 *
 * 0.87 移除驱动 verify_state：verifyOnce 在 caps.verifyStateTool===false 时调用
 * verifyStateLocal。语义对齐 0.52.13 实测：selector role/label_contains 大小写不敏感；
 * 无匹配 exists:true → unknown(observation_unavailable)（而非 unsatisfied）；
 * enabled/value_equals 不符 → unsatisfied；缺字段/不支持值 → unknown(unsupported_predicate)；
 * window 不存在 → unsatisfied；非法形状 → unknown(invalid_predicate)；unknown 永不算成功。
 * 使用独立 session ${CUA_SESSION}-verify 调 get_window_state，不替换主动作快照 token。
 */
import { cuaCall, CUA_SESSION } from './cua.js'
import { roleKey, roleDisplay } from './roles.js'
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

/** 校验并求值一条本地谓词；返回 {status, unknown_reason, observed_json} 或 {kind:'element'|'window', ...}。 */
function parseLocalPredicate(pred) {
  if (!isPlainObject(pred)) return { invalid: 'invalid_predicate' }
  const keys = Object.keys(pred).filter((k) => pred[k] !== undefined)
  if (keys.length !== 1) return { invalid: 'invalid_predicate' }
  if (keys[0] === 'window') {
    const w = pred.window
    if (!isPlainObject(w)) return { invalid: 'invalid_predicate' }
    const wk = Object.keys(w).filter((k) => w[k] !== undefined)
    if (wk.length === 0 || wk.some((k) => k !== 'exists' && k !== 'bounds')) return { invalid: 'invalid_predicate' }
    if (w.exists !== undefined && typeof w.exists !== 'boolean') return { invalid: 'invalid_predicate' }
    let bounds = null
    if (w.bounds !== undefined) {
      const b = w.bounds
      if (!isPlainObject(b)) return { invalid: 'invalid_predicate' }
      const bk = Object.keys(b).filter((k) => b[k] !== undefined)
      if (bk.some((k) => !['x', 'y', 'width', 'height', 'tolerance_px'].includes(k))) return { invalid: 'invalid_predicate' }
      const x = Number(b.x); const y = Number(b.y); const width = Number(b.width); const height = Number(b.height)
      if (![x, y, width, height].every(Number.isFinite)) return { invalid: 'invalid_predicate' }
      const tol = b.tolerance_px === undefined ? 0 : Number(b.tolerance_px)
      if (!Number.isFinite(tol) || tol < 0 || tol > 100) return { invalid: 'invalid_predicate' }
      bounds = { x, y, width, height, tol }
    }
    if (w.exists === undefined && !bounds) return { invalid: 'invalid_predicate' }
    return { kind: 'window', exists: w.exists, bounds }
  }
  const e = pred.element
  if (!isPlainObject(e)) return { invalid: 'invalid_predicate' }
  const ek = Object.keys(e).filter((k) => e[k] !== undefined)
  if (ek.some((k) => !['selector', 'exists', 'enabled', 'selected', 'value_equals'].includes(k))) return { invalid: 'invalid_predicate' }
  const sel = e.selector
  if (!isPlainObject(sel)) return { invalid: 'invalid_predicate' }
  const sk = Object.keys(sel).filter((k) => sel[k] !== undefined)
  if (sk.length === 0 || sk.some((k) => k !== 'role' && k !== 'label_contains')) return { invalid: 'invalid_predicate' }
  if (sel.role !== undefined && (typeof sel.role !== 'string' || sel.role.length === 0)) return { invalid: 'invalid_predicate' }
  if (sel.label_contains !== undefined && (typeof sel.label_contains !== 'string' || sel.label_contains.length === 0)) return { invalid: 'invalid_predicate' }
  if (e.exists !== undefined && e.exists !== true) return { invalid: 'invalid_predicate' }
  if (e.enabled !== undefined && typeof e.enabled !== 'boolean') return { invalid: 'invalid_predicate' }
  if (e.selected !== undefined && typeof e.selected !== 'boolean') return { invalid: 'invalid_predicate' }
  if (e.value_equals !== undefined && typeof e.value_equals !== 'string') return { invalid: 'invalid_predicate' }
  if (e.exists === undefined && e.enabled === undefined && e.selected === undefined && e.value_equals === undefined) return { invalid: 'invalid_predicate' }
  return { kind: 'element', selector: sel, exists: e.exists, enabled: e.enabled, selected: e.selected, valueEquals: e.value_equals }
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
  if (matches.length === 0) {
    return { status: 'unknown', unknown_reason: 'observation_unavailable', observed_json: LOCAL_NO_MATCH }
  }
  const first = matches[0]
  let unsupported = false
  let satisfied = false
  let evaluatedAny = false
  for (const el of matches) {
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
export async function verifyStateLocal({ pid, windowId, expect, includeScreenshot = false }) {
  const parsed = expect.map((p) => parseLocalPredicate(p))
  const needElements = parsed.some((p) => p.kind === 'element')
  let windows = []
  let listOk = true
  try {
    const v = await cuaCall('list_windows', {})
    windows = Array.isArray(v?.windows) ? v.windows : []
  } catch { listOk = false; windows = [] }
  const reqPid = Number(pid)
  const hit = windows.find((w) => Number(w?.window_id) === Number(windowId)
    && (!(Number.isFinite(reqPid) && reqPid > 0) || Number(w?.pid) === reqPid)) || null
  const effectivePid = Number.isFinite(reqPid) && reqPid > 0 ? reqPid : Number(hit?.pid)
  let state = null
  if (hit && (needElements || includeScreenshot)) {
    try {
      if (verifySessionNeedsStart) {
        verifySessionNeedsStart = false
        await cuaCall('start_session', { session: LOCAL_VERIFY_SESSION }).catch(() => undefined)
      }
      verifySessionUsed = true
      const args = {
        session: LOCAL_VERIFY_SESSION,
        pid: effectivePid,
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
      state = await cuaCall('get_window_state', args)
    } catch {
      state = null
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
