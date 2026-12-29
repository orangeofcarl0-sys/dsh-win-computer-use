/**
 * tool-interact.js —— PTC 元素/输入/滚动/原生方法。
 */
import { relativeFrame, relativeToPixels } from '../snapshot.js'
import { isPasswordCandidate } from '../roles.js'
import { showWindow, scrollAt, selectTextAt } from './native.js'
import { PtcError, capabilityUnavailable, optionUnavailable, parseAppHandle } from './protocol.js'
import { ACTION_SCHEMAS, canonicalActionName, mapModifiers, wantsSystemInput } from './tool-support.js'
import { withRealInputLease } from '../inputCoordinator.js'

/**
 * paste 在 clipboard_write 与 Ctrl+V 之间的有界沉降（ms）。
 * Windows 剪贴板历史/监听组件在 SetClipboardData 后会短暂占用剪贴板；立即发送
 * Ctrl+V 时 WPF Paste 可能因 CLIPBRD_E_CANT_OPEN 静默无操作（见 EVIDENCE §97/§98）。
 * 只做等待，不自动重试 Ctrl+V（首次粘贴可能延迟生效，重试会双粘贴）。
 */
const PASTE_CLIPBOARD_SETTLE_MS = 400

/** 官方风格 normalized:true 映射为插件内部 relative:true；normalized:false/省略为像素坐标。 */
function isRelative(params) {
  if (params.normalized === true) return true
  return params.relative === true
}

/** 向内层插件工具透传 relative 参数（保留显式 false，省略时保持原样）。 */
function relativeFields(params) {
  if (isRelative(params)) return { relative: true }
  if (params.relative === false) return { relative: false }
  return {}
}

export function createInteractMethods(core) {
  const {
    callInner, actionMetaOf, authorizeNative, currentSnapshotOrThrow, elementTarget,
    resolveWindowTarget, resolveAppWindowTarget, resolveShowTarget,
  } = core
  async function invoke(params, exec) {
    const pid = parseAppHandle(params.appHandle, 'invoke')
    const snap = currentSnapshotOrThrow()
    if (Number(snap.pid) !== pid) {
      throw new PtcError('STALE_SNAPSHOT', '当前快照属于另一个应用；请重新 getAccessibilityTree()', { pid })
    }
    const target = elementTarget(params, snap, 'invoke')
    const result = await callInner('computer_click', {
      element: target.index,
      snapshot_id: target.snapshotId,
    }, exec)
    return { dispatched: true, ...actionMetaOf(result) }
  }

  async function setValue(params, exec) {
    const pid = parseAppHandle(params.appHandle, 'setValue')
    const snap = currentSnapshotOrThrow()
    if (Number(snap.pid) !== pid) {
      throw new PtcError('STALE_SNAPSHOT', '当前快照属于另一个应用；请重新 getAccessibilityTree()', { pid })
    }
    const target = elementTarget(params, snap, 'setValue')
    const result = await callInner('computer_set_value', {
      element: target.index,
      value: String(params.value),
      snapshot_id: target.snapshotId,
    }, exec)
    return { dispatched: true, ...actionMetaOf(result) }
  }

  async function typeText(params, exec) {
    const pid = parseAppHandle(params.appHandle, 'typeText')
    const { snap } = await resolveWindowTarget(pid, params, exec)
    const result = await callInner('computer_type', {
      text: params.text,
      snapshot_id: snap.snapshotId,
      ...(wantsSystemInput(params) ? { foreground: true } : {}),
    }, exec)
    return { dispatched: true, ...actionMetaOf(result) }
  }

  async function pressKey(params, exec) {
    const pid = parseAppHandle(params.appHandle, 'pressKey')
    const { snap } = await resolveWindowTarget(pid, params, exec)
    const modifiers = mapModifiers(params.modifiers, 'pressKey')
    const key = modifiers.length > 0
      ? `${modifiers.join('+')}+${String(params.key)}`
      : String(params.key)
    const result = await callInner('computer_key', {
      key,
      snapshot_id: snap.snapshotId,
      ...(wantsSystemInput(params) ? { foreground: true } : {}),
    }, exec)
    return { dispatched: true, ...actionMetaOf(result) }
  }

  async function mouseMove(params, exec) {
    if (params.moveBy === true) {
      throw optionUnavailable('mouseMove', 'moveBy',
        'cua-driver 没有原生相对位移/鼠标捕获能力；不能用绝对坐标或 move_cursor 近似相对移动',
        ['先观察后用绝对坐标 x/y', '使用 normalized:true 的 0–999 相对窗口坐标'])
    }
    const pid = parseAppHandle(params.appHandle, 'mouseMove')
    const useSystem = params.useSystemInput === true || params.useSystemPointer === true
    if (params.elementId !== undefined) {
      const snap = currentSnapshotOrThrow()
      if (Number(snap.pid) !== pid) {
        throw new PtcError('STALE_SNAPSHOT', '当前快照属于另一个应用；请重新 getAccessibilityTree()', { pid })
      }
      if (!params.snapshotId) throw new PtcError('INVALID_ARGUMENT', 'mouseMove 使用 elementId 时需要 snapshotId', {})
      const target = elementTarget(params, snap, 'mouseMove')
      if (target.entry.x === null || target.entry.y === null) {
        throw new PtcError('CAPABILITY_UNAVAILABLE', '该元素没有可用中心坐标', { elementId: params.elementId })
      }
      if (useSystem) {
        if (!snap.screenOrigin) {
          throw new PtcError('CAPABILITY_UNAVAILABLE', '当前快照没有窗口原点，无法映射真实指针屏幕坐标', {
            elementId: params.elementId,
            alternatives: ['重新 getAccessibilityTree()', 'useSystemInput:false 使用虚拟覆盖层'],
          })
        }
        await callInner('computer_hover', {
          pid,
          window_id: snap.windowId,
          x: Math.round(Number(snap.screenOrigin.x) + Number(target.entry.x)),
          y: Math.round(Number(snap.screenOrigin.y) + Number(target.entry.y)),
          real: true,
        }, exec)
        return { dispatched: true, hoverRoute: 'system-pointer', systemPointerMoved: true }
      }
      await callInner('computer_hover', {
        pid,
        window_id: snap.windowId,
        x: target.entry.x,
        y: target.entry.y,
      }, exec)
      return { dispatched: true, hoverRoute: 'virtual-overlay', systemPointerMoved: false, effect: 'unverified' }
    }
    const { snap, windowId } = await resolveWindowTarget(pid, params, exec)
    if (useSystem) {
      if (!snap.screenOrigin) {
        throw new PtcError('CAPABILITY_UNAVAILABLE', '当前快照没有窗口原点，无法映射真实指针屏幕坐标', {
          alternatives: ['重新 getAccessibilityTree()', 'useSystemInput:false 使用虚拟覆盖层'],
        })
      }
      let x = Number(params.x)
      let y = Number(params.y)
      if (isRelative(params)) {
        const frame = relativeFrame(snap)
        x = relativeToPixels(params.x, frame.width, 'x')
        y = relativeToPixels(params.y, frame.height, 'y')
      }
      await callInner('computer_hover', {
        pid,
        window_id: windowId,
        x: Math.round(Number(snap.screenOrigin.x) + x),
        y: Math.round(Number(snap.screenOrigin.y) + y),
        real: true,
      }, exec)
      return { dispatched: true, hoverRoute: 'system-pointer', systemPointerMoved: true }
    }
    await callInner('computer_hover', {
      pid,
      window_id: windowId,
      x: params.x,
      y: params.y,
      ...relativeFields(params),
    }, exec)
    return { dispatched: true, hoverRoute: 'virtual-overlay', systemPointerMoved: false, effect: 'unverified' }
  }

  async function click(params, exec) {
    const pid = parseAppHandle(params.appHandle, 'click')
    const button = params.mouseButton || 'left'
    const count = params.clickCount || 1
    if (params.holdMs !== undefined && params.holdMs > 0 && count !== 1) {
      throw optionUnavailable('click', 'holdMs', 'holdMs 仅支持单次点击；双击请拆成两次 click', ['clickCount:1'])
    }
    if (button === 'middle') {
      throw optionUnavailable('click', 'mouseButton', 'middle click 没有现有工具路径', ['left/right'])
    }
    if (button === 'right' && count !== 1) {
      throw optionUnavailable('click', 'clickCount', '右键只支持单次', ['left + clickCount:2'])
    }
    const modifiers = mapModifiers(params.modifiers, 'click')
    let args
    if (params.elementId !== undefined) {
      const snap = currentSnapshotOrThrow()
      if (Number(snap.pid) !== pid) {
        throw new PtcError('STALE_SNAPSHOT', '当前快照属于另一个应用；请重新 getAccessibilityTree()', { pid })
      }
      if (!params.snapshotId) throw new PtcError('INVALID_ARGUMENT', 'click 使用 elementId 时需要 snapshotId', {})
      const target = elementTarget(params, snap, 'click')
      args = {
        element: target.index,
        snapshot_id: target.snapshotId,
        ...(modifiers.length ? { modifier: modifiers } : {}),
        ...(wantsSystemInput(params) ? { foreground: true } : {}),
        ...(params.holdMs === undefined ? {} : { hold_ms: params.holdMs }),
      }
    } else {
      const { snap } = await resolveWindowTarget(pid, params, exec)
      args = {
        x: params.x,
        y: params.y,
        snapshot_id: snap.snapshotId,
        ...relativeFields(params),
        ...(modifiers.length ? { modifier: modifiers } : {}),
        ...(wantsSystemInput(params) ? { foreground: true } : {}),
        ...(params.holdMs === undefined ? {} : { hold_ms: params.holdMs }),
      }
    }
    const tool = button === 'right'
      ? 'computer_right_click'
      : count === 2 ? 'computer_double_click' : 'computer_click'
    const result = await callInner(tool, args, exec)
    return { dispatched: true, ...actionMetaOf(result) }
  }

  async function drag(params, exec) {
    const pid = parseAppHandle(params.appHandle, 'drag')
    const { snap } = await resolveWindowTarget(pid, params, exec)
    const modifiers = mapModifiers(params.modifiers, 'drag')
    const result = await callInner('computer_drag', {
      from_x: params.fromX,
      from_y: params.fromY,
      to_x: params.toX,
      to_y: params.toY,
      snapshot_id: snap.snapshotId,
      ...(params.mouseButton ? { button: params.mouseButton } : {}),
      ...relativeFields(params),
      ...(modifiers.length ? { modifier: modifiers } : {}),
      ...(wantsSystemInput(params) ? { foreground: true } : {}),
    }, exec)
    return { dispatched: true, ...actionMetaOf(result) }
  }

  async function show(params, exec) {
    const pid = parseAppHandle(params.appHandle, 'show')
    const { app, windowId } = await resolveShowTarget(pid, params)
    await authorizeNative('computer_activate', app, { pid, window_id: windowId }, exec)
    const result = await showWindow({ pid, hwnd: windowId })
    if (!result?.ok) {
      const code = String(result?.code || '')
      if (code === 'window_not_found') {
        throw new PtcError('WINDOW_NOT_FOUND', `windowId=${windowId} 已关闭`, { windowId })
      }
      if (code === 'uipi' || code === 'secure_desktop' || code === 'unavailable') {
        throw new PtcError('CAPABILITY_UNAVAILABLE', `show 不可用：${result.error || code}`, {
          method: 'show', code, alternatives: ['activate()', 'computer_activate'],
        })
      }
      throw new PtcError('OPERATION_FAILED', result.error || 'show 失败', { code })
    }
    return {
      dispatched: result.dispatched !== false,
      windowId,
      foregroundChanged: result.foregroundChanged === undefined ? null : Boolean(result.foregroundChanged),
      ...(result.effect === undefined ? {} : { effect: result.effect }),
      ...(result.warning_code === undefined ? {} : { warningCode: result.warning_code }),
    }
  }

  async function scroll(params, exec) {
    const pid = parseAppHandle(params.appHandle, 'scroll')
    const deltaX = Number(params.deltaLinesX) || 0
    const deltaY = Number(params.deltaLinesY) || 0
    if (deltaX === 0 && deltaY === 0) {
      throw new PtcError('INVALID_ARGUMENT', 'scroll 需要至少一个非零 delta', { method: 'scroll' })
    }
    const { app, windowId, snap } = await resolveAppWindowTarget(pid, params, exec)
    if (!snap.screenOrigin) {
      throw new PtcError('CAPABILITY_UNAVAILABLE', '当前快照没有窗口原点，无法把窗口坐标映射到屏幕点', {
        method: 'scroll', status: 'diagnostic',
        alternatives: ['computer_scroll(direction,amount)', 'click(element) 后 computer_scroll'],
      })
    }
    let x = Number(params.x)
    let y = Number(params.y)
    const relative = isRelative(params)
    if (relative) {
      try {
        const frame = relativeFrame(snap)
        x = relativeToPixels(params.x, frame.width, 'x')
        y = relativeToPixels(params.y, frame.height, 'y')
      } catch (err) {
        const message = err?.message || 'relative 坐标无法换算'
        if (/\[relative_coordinate_unavailable\]/.test(message)) {
          throw new PtcError('STALE_SNAPSHOT', message, { method: 'scroll' })
        }
        throw new PtcError('INVALID_ARGUMENT', message, { method: 'scroll' })
      }
    }
    const width = Number(snap.screenshotWidth) || Number(snap.screenOrigin.width) || 0
    const height = Number(snap.screenshotHeight) || Number(snap.screenOrigin.height) || 0
    if (x < 0 || y < 0 || (width > 0 && x >= width) || (height > 0 && y >= height)) {
      throw new PtcError('INVALID_ARGUMENT', `scroll 坐标 (${x},${y}) 超出窗口截图范围`, {
        method: 'scroll', width, height,
      })
    }
    const screenX = Math.round(Number(snap.screenOrigin.x) + x)
    const screenY = Math.round(Number(snap.screenOrigin.y) + y)
    await authorizeNative('computer_scroll', app, {
      x, y, relative, direction: deltaY < 0 ? 'down' : 'up',
      pid, window_id: windowId,
    }, exec, { systemInput: false })
    const result = await scrollAt({
      pid,
      hwnd: windowId,
      screenX,
      screenY,
      deltaX,
      deltaY,
    })
    if (!result?.ok) {
      const code = String(result?.code || '')
      if (code === 'no_scroll_pattern' || code === 'no_scroll_pattern_in_subtree'
        || code === 'not_scrollable' || code === 'point_not_in_target' || code === 'no_element') {
        throw new PtcError('CAPABILITY_UNAVAILABLE', `点 (${screenX},${screenY}) 没有可滚动的 UIA ScrollPattern`, {
          method: 'scroll', code,
          diagnostics: result.diagnostics,
          alternatives: ['computer_scroll(direction,amount)', 'pressKey("pagedown")', '点击滚动条'],
        })
      }
      if (code === 'window_not_found') {
        throw new PtcError('WINDOW_NOT_FOUND', `windowId=${windowId} 已关闭`, { windowId })
      }
      if (code === 'pid_mismatch') {
        throw new PtcError('INVALID_ARGUMENT', 'scroll 目标 pid 与窗口不匹配', { method: 'scroll' })
      }
      if (code === 'timeout') {
        throw new PtcError('OPERATION_TIMEOUT', result.error || 'UIA scroll 超时', { method: 'scroll' })
      }
      if (code === 'scroll_no_effect') {
        throw new PtcError('OPERATION_FAILED', `${result.error || 'UIA scroll 没有产生可见移动'} [scroll_no_effect]`, {
          method: 'scroll', code,
          moved: false,
          axisMoved: result.axisMoved,
          percentBefore: result.percentBefore,
          percentAfter: result.percentAfter,
          diagnostics: result.diagnostics,
        })
      }
      if (code === 'scroll_partial') {
        throw new PtcError('OPERATION_FAILED', `${result.error || 'UIA scroll 部分执行'} [scroll_partial]`, {
          method: 'scroll', code,
          scrolled: Number(result.scrolled) || 0,
          moved: result.moved,
          axisMoved: result.axisMoved,
          percentBefore: result.percentBefore,
          percentAfter: result.percentAfter,
          diagnostics: result.diagnostics,
        })
      }
      if (code === 'unavailable') {
        throw new PtcError('CAPABILITY_UNAVAILABLE', result.error || 'UIA scroll helper 不可用', {
          method: 'scroll', code, alternatives: ['computer_scroll(direction,amount)'],
        })
      }
      throw new PtcError('OPERATION_FAILED', result.error || 'UIA scroll 失败', { method: 'scroll', code })
    }
    const moved = result.moved === undefined
      ? (result.code === 'scroll_unverified' ? null : undefined)
      : result.moved
    if (moved === false) {
      throw new PtcError('OPERATION_FAILED', 'UIA scroll 没有产生可见移动', {
        method: 'scroll', code: 'scroll_no_effect', moved: false,
        axisMoved: result.axisMoved,
        percentBefore: result.percentBefore,
        percentAfter: result.percentAfter,
      })
    }
    return {
      dispatched: true,
      ...(moved === undefined ? {} : { moved }),
      ...(moved === null ? { effect: 'unverified' } : {}),
      ...(result.axisMoved === undefined ? {} : { axisMoved: result.axisMoved }),
      ...(result.attempted === undefined ? {} : { attempted: result.attempted }),
      ...(result.scrolled === undefined ? {} : { scrolled: result.scrolled }),
      ...(result.percentBefore === undefined ? {} : { percentBefore: result.percentBefore }),
      ...(result.percentAfter === undefined ? {} : { percentAfter: result.percentAfter }),
      ...(result.role === undefined ? {} : { role: result.role }),
      ...(result.name === undefined ? {} : { name: result.name }),
      ...(result.source === undefined ? {} : { source: result.source }),
    }
  }

  async function selectText(params, exec) {
    const pid = parseAppHandle(params.appHandle, 'selectText')
    const snap = currentSnapshotOrThrow()
    if (Number(snap.pid) !== pid) {
      throw new PtcError('STALE_SNAPSHOT', '当前快照属于另一个应用；请重新 getAccessibilityTree()', { pid })
    }
    if (!params.snapshotId) throw new PtcError('INVALID_ARGUMENT', 'selectText 需要 snapshotId', {})
    const target = elementTarget(params, snap, 'selectText')
    if (!Number.isFinite(Number(target.entry.x)) || !Number.isFinite(Number(target.entry.y)) || !snap.screenOrigin) {
      throw new PtcError('CAPABILITY_UNAVAILABLE', '该元素没有可用坐标或窗口原点，无法定位 TextPattern', {
        method: 'selectText', elementId: params.elementId,
      })
    }
    const passwordVerdict = target.entry.is_password === true
      ? 'hard'
      : isPasswordCandidate({
        role: target.entry.role,
        label: target.entry.label,
        value: target.entry.value,
      })
    if (passwordVerdict === 'hard') {
      throw new PtcError('CAPABILITY_UNAVAILABLE', '敏感输入保护：密码框拒绝 selectText 选中/回显文本——密码/密钥必须由用户本人操作。', {
        method: 'selectText', code: 'password_protected',
      })
    }
    // selectText 是 direct native 动作：与 paste 一样按 computer_key 的
    // 应用规则重新授权；策略拒绝发生在 helper 调用之前，不产生选区副作用。
    const app = {
      name: snap.appName || '',
      pid,
      bundleId: snap.bundleId || '',
      launchPath: snap.launchPath || '',
    }
    await authorizeNative('computer_key', app, { pid, window_id: snap.windowId }, exec, { systemInput: false })
    const result = await selectTextAt({
      pid,
      hwnd: snap.windowId,
      screenX: Math.round(Number(snap.screenOrigin.x) + Number(target.entry.x)),
      screenY: Math.round(Number(snap.screenOrigin.y) + Number(target.entry.y)),
      text: params.text,
      prefix: params.prefix,
      suffix: params.suffix,
      selectionType: params.selectionType || 'text',
    })
    if (!result?.ok) {
      const code = String(result?.code || '')
      if (code === 'text_pattern_missing' || code === 'no_element' || code === 'unavailable') {
        throw new PtcError('CAPABILITY_UNAVAILABLE', '目标控件没有可用的 UIA TextPattern，或 helper 不可用', {
          method: 'selectText', code,
          diagnostics: result?.diagnostics,
          alternatives: ['setValue()', 'click() + pressKey("ctrl+a")'],
        })
      }
      if (code === 'text_not_found') {
        throw new PtcError('OPERATION_FAILED', '目标文本未在 TextPattern 文档中找到', {
          method: 'selectText', code, diagnostics: result?.diagnostics,
        })
      }
      if (code === 'window_not_found') {
        throw new PtcError('WINDOW_NOT_FOUND', '窗口已关闭', { method: 'selectText', code })
      }
      if (code === 'timeout') {
        throw new PtcError('OPERATION_TIMEOUT', result.error || 'UIA text 超时', { method: 'selectText', code })
      }
      throw new PtcError('OPERATION_FAILED', result.error || 'selectText 失败', {
        method: 'selectText', code, diagnostics: result?.diagnostics,
      })
    }
    return {
      dispatched: true,
      actionSent: true,
      dispatchStatus: 'accepted',
      selectedText: result.selectedText ?? '',
      source: result.source ?? 'unknown',
      selectionType: result.selectionType || params.selectionType || 'text',
      role: result.role ?? null,
      name: result.name ?? null,
    }
  }

  async function performAction(params, exec) {    const pid = parseAppHandle(params.appHandle, 'performAction')
    const snap = currentSnapshotOrThrow()
    if (Number(snap.pid) !== pid) {
      throw new PtcError('STALE_SNAPSHOT', '当前快照属于另一个应用；请重新 getAccessibilityTree()', { pid })
    }
    const target = elementTarget(params, snap, 'performAction')
    const requested = canonicalActionName(params.action)
    const available = (target.entry.actions || []).map(canonicalActionName)
    if (available.length > 0 && !available.includes(requested)) {
      throw new PtcError('CAPABILITY_UNAVAILABLE', `元素没有声明 action "${params.action}"`, {
        method: 'performAction', action: params.action, availableActions: target.entry.actions,
        alternatives: ['invoke()', 'setValue()', 'click()'],
      })
    }
    if (requested === 'invoke') return invoke(params, exec)
    if (requested === 'setvalue') {
      if (!['string', 'number', 'boolean'].includes(typeof params.argument)) {
        throw new PtcError('INVALID_ARGUMENT', 'ValuePattern.SetValue 需要字符串/数字/布尔 argument', {
          method: 'performAction', action: params.action,
        })
      }
      return setValue({ ...params, value: params.argument }, exec)
    }
    throw new PtcError('CAPABILITY_UNAVAILABLE', `performAction 尚不支持 action "${params.action}"`, {
      method: 'performAction', action: params.action, availableActions: target.entry.actions,
      alternatives: ['invoke()', 'setValue()', 'click()'],
    })
  }

  async function paste(params, exec) {
    const pid = parseAppHandle(params.appHandle, 'paste')
    if (params.format !== undefined && params.format !== 'text') {
      throw optionUnavailable('paste', 'format', '当前只支持 text；html 需要原生剪贴板保留格式', ['format:"text"'])
    }
    const { app, snap } = await resolveAppWindowTarget(pid, params, exec)
    // 先授权目标应用，再改剪贴板；避免 blockedApps/sensitiveApps 被 clipboard 绕过。
    await authorizeNative('computer_key', app, { key: 'ctrl+v', pid, window_id: snap.windowId }, exec)
    // clipboard_write→沉降→Ctrl+V 在同一真实输入租约内完成，避免另一 Agent 插入改写剪贴板。
    return await withRealInputLease('ptc-paste', async () => {
      await callInner('computer_clipboard', { action: 'write', text: String(params.text) }, exec)
      // 给系统剪贴板监听/历史服务留出释放窗口后再发粘贴键（有界等待，不重试）。
      await new Promise((resolve) => setTimeout(resolve, PASTE_CLIPBOARD_SETTLE_MS))
      const keyed = await callInner('computer_key', {
        key: 'ctrl+v',
        snapshot_id: snap.snapshotId,
      }, exec)
      return { dispatched: true, clipboardOverwritten: true, ...actionMetaOf(keyed) }
    })
  }


  return {
    invoke, setValue, typeText, pressKey, mouseMove, click, drag, show, scroll,
    selectText, performAction, paste,
  }
}
