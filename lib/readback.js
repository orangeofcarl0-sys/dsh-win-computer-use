/**
 * readback.js —— 动作后的结构化读回/观察/效果验证（opt-in，不改变默认动作语义）。
 *
 * 复用：
 *  - refreshSnapshotState（commitHistory:false 输入回读 / true 动作后观察）
 *  - diffObserve / 结构变化清快照语义
 *  - ops.parseExpect + ops.verifyOnce（expect_effect 复用现有 verify_state 谓词）
 *
 * 输出只含状态/长度/摘要，不回显密码或 Document 正文。
 */
import { deliveryFailure, isUnverified } from './cua.js'
import { engineRefusal, isSuspectedNoop } from './engine.js'
import { refreshSnapshotState, isDocumentRole } from './observe.js'
import {
  getSnapshot, getInputUnconfirmed, markInputUnconfirmed, clearInputUnconfirmed,
} from './snapshot.js'
import { parseExpect, verifyOnce } from './ops.js'
import { menuStateOf } from './menu.js'
import { parseRegionSpec, visualDisabledError } from './visual/pixel.js'

function invalidArg(message) {
  const err = new Error(message)
  err.code = 'INVALID_ARGUMENT'
  return err
}

function normInputText(s) {
  return String(s ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

function pickInputElement(raw, { elementIndex, elementRole, elementLabel, expected }) {
  const rawList = Array.isArray(raw) ? raw : []
  if (elementIndex !== undefined && elementIndex !== null) {
    const byIndex = rawList.find((e) => Number(e.element_index) === Number(elementIndex))
    if (byIndex) return byIndex
    const byMeta = rawList.find((e) => String(e.role || '') === String(elementRole || '')
      && String(e.label || '') === String(elementLabel || ''))
    if (byMeta) return byMeta
  }
  const docs = rawList.filter((e) => /^(Document|AXTextArea|TextArea)$/i.test(String(e.role || '')))
  if (docs.length === 1) return docs[0]
  if (docs.length > 1) {
    const want = normInputText(expected)
    return docs.find((e) => normInputText(e.value).includes(want)) || null
  }
  return null
}

/** 快照里是否存在 Document/TextArea（无 element 的焦点输入可能落在这里）。 */
export function snapshotHasDocument(snap) {
  for (const e of snap?.entries?.values?.() || []) {
    if (isDocumentRole(e.role)) return true
  }
  return false
}

/**
 * 动作开始前校验并解析 post 参数（校验失败必须在派发前抛错，零驱动调用）。
 * @returns {{settleMs:number, observeAfter:boolean, expectPredicates:array|null}}
 */
export function preparePostOptions(args = {}, cfg = {}) {
  let settleMs = 0
  if (args.settle_ms !== undefined) {
    if (args.settle_ms === null) throw invalidArg('settle_ms 必须是 0-2000 的整数。')
    const n = Number(args.settle_ms)
    if (!Number.isInteger(n) || n < 0 || n > 2000) throw invalidArg('settle_ms 必须是 0-2000 的整数。')
    settleMs = n
  }
  if (args.observe_after !== undefined && typeof args.observe_after !== 'boolean') {
    throw invalidArg('observe_after 必须是布尔值。')
  }
  let expectPredicates = null
  if (args.expect_effect !== undefined && args.expect_effect !== null && args.expect_effect !== '') {
    try {
      expectPredicates = parseExpect(args.expect_effect)
    } catch (err) {
      throw invalidArg(`expect_effect 无效：${String(err?.message || err)}`)
    }
  }
  let region = null
  if (args.verify_region !== undefined && args.verify_region !== null) {
    if (cfg && cfg.visualEnhance !== 'auto') {
      throw visualDisabledError('verify_region')
    }
    try {
      region = parseRegionSpec(args.verify_region)
    } catch (err) {
      throw invalidArg(`verify_region 无效：${String(err?.message || err)}`)
    }
  }
  return { settleMs, observeAfter: args.observe_after === true, expectPredicates, region }
}

/** settle_ms 只在动作可能已发送时等待；拒绝/未送达不空等。 */
export async function waitSettleMs(postOpts, value) {
  const ms = Number(postOpts?.settleMs) || 0
  if (ms <= 0) return
  if (engineRefusal(value) || deliveryFailure(value)) return
  await new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * 输入回读（type_text/set_value 结果不可信时）。保留既有中文注记原文，
 * 同时返回结构化 readback；不推进模型可见差分历史（commitHistory:false）。
 * @returns {{note:string, readback:object}}
 */
export async function runInputReadback(cfg, tool, value, snap, {
  expected, elementIndex = null, elementRole = '', elementLabel = '', exact = false,
} = {}) {
  const unchecked = { status: 'unchecked' }
  const failure = deliveryFailure(value)
  const hard = Boolean(failure)
  const guard = snap ? getInputUnconfirmed(snap.pid, snap.windowId) : null
  const uncertain = Boolean(failure) || isSuspectedNoop(value) || isUnverified(value) || Boolean(guard)
  if (!snap || !uncertain) return { note: '', readback: unchecked }
  const requestedLen = normInputText(expected).length

  const elementIsDoc = isDocumentRole(elementRole)
  const hasReadable = elementIsDoc || (elementIndex === null && snapshotHasDocument(snap))
  if (!hard && tool === 'type_text' && !hasReadable) {
    return {
      note: '（输入已发送（未验证）：目标没有可回读文本控件；未刷新快照，连续输入可继续 Tab/Enter，完成一块后统一 native/zoom 核对。）',
      readback: { status: 'unavailable', reason: 'target_not_readable', requestedLen },
    }
  }

  // 输入回读只验证写入/结构，不推进差分历史：下一次显式 observe/showDiff
  // 仍能报告本次输入变化（内部回读不能消费模型可见的基线）。
  const r = await refreshSnapshotState(cfg, snap.pid, snap.windowId, { commitHistory: false })
  if (!r.ok) {
    if (hard) {
      markInputUnconfirmed({
        pid: snap.pid, windowId: snap.windowId, tool,
        reason: r.reason || '无法回读', requestedLen,
      })
      return {
        note: `（输入回读：无法读取正文（${r.reason || '窗口不可用'}）；保存已阻止，请用 native/zoom 核对。驱动报告投递失败，可能只写入了部分文本。）`,
        readback: { status: 'unavailable', reason: r.reason || 'window_unavailable', requestedLen },
      }
    }
    return {
      note: `（输入回读：无法读取正文（${r.reason || '窗口不可用'}）；请用 native/zoom 核对后再保存。）`,
      readback: { status: 'unavailable', reason: r.reason || 'window_unavailable', requestedLen },
    }
  }
  if (r.structural) {
    if (hard) {
      markInputUnconfirmed({
        pid: snap.pid, windowId: snap.windowId, tool,
        reason: '界面结构变化，无法定位输入控件', requestedLen,
      })
      return {
        note: '（输入回读：界面结构已变化，无法确认输入；保存已阻止，请重新观察并核对正文。）',
        readback: { status: 'unavailable', reason: 'structural_change', requestedLen },
      }
    }
    return {
      note: '（输入回读：界面结构已变化，无法确认输入；请先 native/zoom 核对正文。）',
      readback: { status: 'unavailable', reason: 'structural_change', requestedLen },
    }
  }

  const target = pickInputElement(r.rawElements, { elementIndex, elementRole, elementLabel, expected })
  if (!target) {
    if (hard) {
      markInputUnconfirmed({
        pid: snap.pid, windowId: snap.windowId, tool,
        reason: '窗口没有可回读的文本控件', requestedLen,
      })
      return {
        note: '（输入回读：无法读取正文；保存已阻止，请用 native/zoom 核对。不要仅凭字符数保存。）',
        readback: { status: 'unavailable', reason: 'no_readable_control', requestedLen },
      }
    }
    return {
      note: '（输入回读：窗口没有可回读的文本控件；请用 native/zoom 核对正文后再保存。）',
      readback: { status: 'unavailable', reason: 'no_readable_control', requestedLen },
    }
  }

  const actual = normInputText(target.value)
  const actualLen = actual.length
  const want = normInputText(expected)
  const matches = exact ? actual === want : actual.includes(want)
  if (matches) {
    clearInputUnconfirmed(snap.pid, snap.windowId)
    return {
      note: `（输入回读：一致，${actualLen} 字符；可继续保存。）`,
      readback: { status: 'verified', requestedLen, actualLen, exact },
    }
  }

  markInputUnconfirmed({
    pid: snap.pid, windowId: snap.windowId, tool,
    reason: '输入回读不一致', requestedLen, actualLen,
  })
  const dirtyNote = tool === 'set_value' && r.dirty === false
    ? ' 应用未显示未保存标记；ValuePattern 可能不置脏，保存前请用 type 触发一次真实编辑。'
    : ''
  return {
    note: `（输入回读：不一致（请求 ${requestedLen} 字符，实际 ${actualLen} 字符）；保存已阻止，先修正/重输并观察。${dirtyNote}）`,
    readback: { status: 'mismatch', requestedLen, actualLen, exact },
  }
}

/**
 * 动作后观察/复核（verifyAfterAction=auto 的既有触发条件 + 显式 observe_after）。
 * 保留既有 note 原文（（动作后复核：…））与结构变化清快照语义。
 * @returns {{note:string, postObserve:object|null}}
 */
export async function runActionObserve(cfg, value, snap, {
  menuClick = false, observeAfter = false, autoEnabled = true,
} = {}) {
  const auto = autoEnabled && cfg.verifyAfterAction === 'auto' && (isUnverified(value) || isSuspectedNoop(value))
  if (!snap || (!observeAfter && !auto)) return { note: '', postObserve: null }
  if (observeAfter && (engineRefusal(value) || deliveryFailure(value))) {
    return {
      note: '（动作后观察：动作未送达/被拒绝，未复核；先按回执处理。）',
      postObserve: { status: 'skipped', changed: null, summary: '动作未送达/被拒绝，未复核', cleared: false },
    }
  }
  const r = await refreshSnapshotState(cfg, snap.pid, snap.windowId)
  if (!r.ok) {
    const stale = Boolean(r.staleKind)
    return {
      note: `（动作后复核：${r.reason}；旧快照已清空，请 screen_observe。）`,
      postObserve: {
        status: stale ? 'stale' : 'unavailable', changed: null, summary: r.reason || '',
        cleared: true, ...(r.staleKind ? { staleKind: r.staleKind } : {}),
      },
    }
  }
  const snapshotId = getSnapshot()?.snapshotId ?? snap.snapshotId ?? null
  if (menuClick) {
    const menu = menuStateOf(r.rawElements)
    if (menu.open === true) {
      return {
        note: `（动作后复核：检测到弹出菜单项${r.structural ? '，旧快照已清空，请重新观察取编号' : ''}；不要重复点菜单栏。）`,
        postObserve: {
          status: r.structural ? 'structural' : 'changed', changed: true,
          summary: '检测到弹出菜单项', structural: Boolean(r.structural), cleared: Boolean(r.structural),
          snapshotId: r.structural ? null : snapshotId,
        },
      }
    }
    return {
      note: '（动作后复核：本窗口未检测到弹出菜单项；菜单可能已关闭或在独立弹出窗口。不要重复点同一菜单栏项；先 screen_observe 或改用 computer_menu。）',
      postObserve: {
        status: 'unchanged', changed: false, summary: '未检测到弹出菜单项',
        structural: false, cleared: false, snapshotId,
      },
    }
  }
  if (r.structural) {
    return {
      note: '（动作后复核：界面结构已变化，旧快照已清空；请 screen_observe 获取新编号。）',
      postObserve: {
        status: 'structural', changed: Boolean(r.changes?.changed), summary: r.changes?.summary || '',
        structural: true, cleared: true, snapshotId: null,
      },
    }
  }
  if (r.changes?.changed) {
    return {
      note: `（动作后复核：${r.changes.summary}）`,
      postObserve: {
        status: 'changed', changed: true, summary: r.changes.summary || '',
        structural: false, cleared: false, snapshotId,
      },
    }
  }
  return {
    note: '（动作后复核：窗口内未观察到变化；不要重复，先 screen_observe 确认。）',
    postObserve: {
      status: 'unchanged', changed: false, summary: r.changes?.summary || '无可见变化',
      structural: false, cleared: false, snapshotId,
    },
  }
}

/**
 * expect_effect：复用 computer_verify / verify_state 的谓词语义。
 * unknown/unavailable 永不算 satisfied；只读，不消费快照，不重试动作。
 * @returns {{note:string, verification:object|null}}
 */
export async function runExpectEffect(snap, predicates) {
  if (!snap || !Array.isArray(predicates) || predicates.length === 0) {
    return { note: '', verification: null }
  }
  try {
    const v = await verifyOnce(null, { pid: snap.pid, window_id: snap.windowId, expect: predicates })
    const anyUnsatisfied = Array.isArray(v.results) && v.results.some((r) => r.status === 'unsatisfied')
    const status = ['satisfied', 'unsatisfied', 'unknown', 'unavailable'].includes(v.status)
      ? v.status
      : (v.ok ? 'satisfied' : anyUnsatisfied ? 'unsatisfied' : 'unknown')
    const resultText = String(v.result || '')
    const safeResults = Array.isArray(v.results)
      ? v.results.map((r, idx) => ({
        index: Number.isInteger(r?.index) ? r.index : idx,
        status: String(r?.status || 'unknown'),
        unknownReason: r?.unknownReason ?? null,
      }))
      : []
    return {
      note: `（效果验证：${resultText}）`,
      verification: { status, stable: Boolean(v.stable), results: safeResults },
    }
  } catch (err) {
    return {
      note: `（效果验证：不可用（${String(err?.message || err).slice(0, 120)}）；不要把动作回执当验证成功。）`,
      verification: { status: 'unavailable', stable: false, results: [] },
    }
  }
}
