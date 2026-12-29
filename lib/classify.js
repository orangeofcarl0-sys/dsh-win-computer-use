/**
 * classify.js —— 驱动回执分类纯函数（前台/后台/UIPI/未验证/投递失败）。
 * 从 cua.js 拆出供 foreground/cua/receipt 等共用，不依赖进程或模块状态。
 */

/** 结构化回执里的 code/reason 文本集合。分类优先看这些字段，避免整段 JSON 子串误判。 */
export function outcomeStrings(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return []
  const out = []
  for (const v of [
    value.code, value.error_code, value.refusal?.code, value.escalation?.reason,
    value.reason, value.message, value.detail,
    value.refusal?.message, value.refusal?.reason, value.status,
  ]) {
    if (typeof v === 'string' && v) out.push(v)
  }
  return out
}

/** 硬失败字段：不含 escalation.reason（它是升级建议，不等于未送达）。 */
function hardOutcomeStrings(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return []
  const out = []
  for (const v of [
    value.code, value.error_code, value.refusal?.code,
    value.reason, value.message, value.detail,
    value.refusal?.message, value.refusal?.reason, value.status,
  ]) {
    if (typeof v === 'string' && v) out.push(v)
  }
  return out
}

function parseJsonObject(value) {
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!text.startsWith('{')) return null
  try {
    const parsed = JSON.parse(text)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

/**
 * 驱动的“已发送但未验证 + 建议前台升级”escalation。
 * 0.52.13 press_key background 实测：effect=unverifiable，
 * escalation={reason:'delivery_failed', target:'foreground'}；这里的 delivery_failed
 * 只是升级建议，不能当硬投递失败（否则按键已送达却报未送达/重复按键）。
 */
export function isAdvisoryDeliveryEscalation(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  if (value.effect !== 'unverifiable') return false
  const esc = value.escalation
  return Boolean(esc && typeof esc === 'object'
    && esc.reason === 'delivery_failed'
    && esc.target === 'foreground')
}

function hasExactToken(strings, token) {
  const re = new RegExp(`\\b${token}\\b`, 'i')
  return strings.some((s) => re.test(s))
}

function wholeJson(value) {
  return typeof value === 'string' ? value : JSON.stringify(value || {})
}

/**
 * 是否命中"后台投递不可用"的结构化信号（driver 的 delivery_mode 契约）：
 * 目标输入栈静默丢弃后台事件（Chromium/Electron/GTK/VCL/LibreOffice 等）时，
 * driver 返回 code=background_unavailable 而非静默 no-op，等待调用方升级前台。
 */
export function isBackgroundUnavailable(value) {
  const fields = outcomeStrings(value)
  if (hasExactToken(fields, 'background_unavailable')
    || fields.some((s) => /background unavailable|background_occluded|background occluded/i.test(s))) return true
  // 0.87 对后台输入被遮挡返回 refused(background_occluded) 并建议 foreground 重试，
  // 与 background_unavailable 同属 L2 升级条件（不代表动作已发送）。
  return /background_unavailable|background unavailable|background_occluded|background occluded/i.test(wholeJson(value))
}

/**
 * 是否命中"前台投递前置失败"信号：driver 在准备 SendInput 前校验目标窗口
 * 前台性失败（Windows 前台锁 + daemon 非 UIAccess），未投递任何输入。
 */
export function isForegroundUnavailable(value) {
  const fields = outcomeStrings(value)
  if (hasExactToken(fields, 'foreground_unavailable')
    || fields.some((s) => /foreground unavailable/i.test(s))) return true
  return /foreground_unavailable|foreground unavailable/i.test(wholeJson(value))
}

/**
 * 是否命中 UIPI / 跨完整性级别拒绝：低 IL 进程向高 IL 窗口的
 * PostMessage/SendInput/UIA 可能被静默过滤。driver 可能把它放在
 * code/reason/escalation.reason 中，不能当“已送达未验证”。
 */
export function isUipiBlocked(value) {
  const fields = outcomeStrings(value)
  if (fields.some((s) => /background_uipi_blocked|uipi_blocked|higher[-_ ]integrity|background_secure_desktop|secure_desktop/i.test(s))) return true
  const s = wholeJson(value)
  return /background_uipi_blocked|uipi_blocked|higher[-_ ]integrity|background_secure_desktop/i.test(s)
}

/** 是否命中"已送达但未验证"信号（回执型结果，非拒绝）。 */
export function isUnverified(value) {
  const fields = outcomeStrings(value)
  if (value && typeof value === 'object') {
    if (value.effect === 'unverifiable') return true
    if (value.verified === false && !isBackgroundUnavailable(value) && !isForegroundUnavailable(value)
      && !isUipiBlocked(value)) return true
  }
  if (hasExactToken(fields, 'delivery_failed')) return true
  const s = wholeJson(value)
  return /unverifiable|delivery_failed|delivery failed/i.test(s) && !/background_unavailable/i.test(s)
}

/**
 * 投递层失败分类：这类回执说明目标很可能根本没有收到输入，不能当成功。
 * - background：目标拒绝后台事件（Chromium/Electron/GTK 等）
 * - foreground：Windows 前台锁/前置校验失败，未投递
 * - delivery_failed：驱动只说投递失败（通常附 escalation.target=foreground）
 */
export function deliveryFailure(value) {
  const obj = parseJsonObject(value) || value
  if (isUipiBlocked(obj)) return 'uipi'
  if (isForegroundUnavailable(obj)) return 'foreground'
  if (isBackgroundUnavailable(obj)) return 'background'
  // 顶层硬信号（code/reason/message/status/refusal）仍判硬失败；escalation.reason
  // 只是升级建议，不在这里当硬失败依据。
  const hardFields = hardOutcomeStrings(obj)
  if (hasExactToken(hardFields, 'delivery_failed')
    || hardFields.some((s) => /\bdelivery failed\b/i.test(s))) return 'delivery_failed'
  // 0.52.13 press_key background：effect=unverifiable + escalation delivery_failed/
  // target=foreground 表示已 PostMessage 发送但未验证、建议前台重试；按 unverified 处理。
  if (isAdvisoryDeliveryEscalation(obj)) return null
  // 裸 escalation 或旧字符串形态仍按原文兜底判定（保持 F19 语义）。
  const s = typeof value === 'string' ? value : wholeJson(value)
  if (/\bdelivery_failed\b|\bdelivery failed\b/i.test(s)) return 'delivery_failed'
  return null
}

/**
 * 0.87 前台动作在恢复原前台时发现前台已被外部切换：驱动返回
 * {effect:'unverifiable', code:'foreground_changed', error:'... the click was sent ...'}；
 * 或 foreground_restored=false / user_preempted=true。统一视为“发送后可能已送达但被抢占”，
 * 不自动重试、不恢复旧前台覆盖用户。
 */
export function isForegroundPreempted(value) {
  if (!value) return false
  if (typeof value === 'object' && !Array.isArray(value)) {
    const code = String(value.code || value.error_code || value.refusal?.code || '').toLowerCase()
    if (code === 'foreground_changed' || code === 'foreground_preempted') return true
    if (value.foreground_preempted === true || value.foreground_restored === false) return true
  }
  const s = typeof value === 'string' ? value : JSON.stringify(value)
  return /foreground_changed|foreground_preempted/i.test(String(s || ''))
}

/** 引擎错误的单行摘要（注记用，避免多行噪音）。 */
export function firstLine(value) {
  if (value && typeof value === 'object') {
    for (const v of [value.escalation?.reason, value.reason, value.message,
      value.refusal?.message, value.refusal?.code, value.code]) {
      if (typeof v === 'string' && v) return v.slice(0, 120)
    }
  }
  const s = wholeJson(value)
  const m = s.match(/"reason":"([^"]{0,120})"/)
  return (m ? m[1] : s.split('\n')[0]).slice(0, 120)
}
