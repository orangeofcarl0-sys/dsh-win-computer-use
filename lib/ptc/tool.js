/**
 * tool.js —— PTC 的 computer_cua 工具实现（组合核心/应用/交互方法工厂 + dispatch）。
 *
 * 设计：
 *   - 只做协议映射、应用/窗口解析、快照绑定与结果整形；
 *   - 所有输入动作都通过 defsRef().get(...).execute(...) 调现有工具，继承
 *     guard / policy / stop / 重复抑制 / Windows 投递阶梯；
 *   - 缺口方法不近似：返回 CAPABILITY_UNAVAILABLE，带原因与替代路径。
 */
import { logPtcCall } from '../trajectory.js'
import {
  APP_HANDLE_PREFIX, METHOD_NAMES, parseAppHandle, capabilityUnavailable,
  validateRequest,
} from './protocol.js'
import { createCoreRuntime } from './tool-core.js'
import { createAppMethods } from './tool-app.js'
import { createInteractMethods } from './tool-interact.js'
import { runWithRequestScope } from '../request-scope.js'

export function createCuaToolDef({ cfg, ctx, defsRef, wrap }) {
  const core = createCoreRuntime({ cfg, ctx, defsRef })
  const app = createAppMethods(core, { cfg, ctx })
  const { appInfoFor } = core
  const interact = createInteractMethods(core)
  const {
    capabilities, listApps, findApps, getApp, launchApp, listWindows, getState,
    listActions, getActionSchema, activate, screenshot,
  } = app
  const {
    invoke, setValue, typeText, pressKey, mouseMove, click, drag, show, scroll,
    selectText, performAction, paste,
  } = interact

  async function dispatch(method, params, exec) {
    switch (method) {
      case 'getCapabilities': return capabilities()
      case 'listApps': return listApps()
      case 'findApps': return findApps(params.query)
      case 'getApp': return getApp(params.selector, exec)
      case 'launchApp': return launchApp(params, exec)
      case 'listWindows': {
        const pid = parseAppHandle(params.appHandle, 'listWindows')
        return listWindows(pid)
      }
      case 'getState': return getState(params, exec)
      case 'activate': return activate(params, exec)
      case 'listActions': return listActions(params)
      case 'getActionSchema': return getActionSchema(params)
      case 'invoke': return invoke(params, exec)
      case 'setValue': return setValue(params, exec)
      case 'typeText': return typeText(params, exec)
      case 'pressKey': return pressKey(params, exec)
      case 'mouseMove': return mouseMove(params, exec)
      case 'click': return click(params, exec)
      case 'drag': return drag(params, exec)
      case 'screenshot': return screenshot(params, exec)
      case 'show': return show(params, exec)
      case 'scroll': return scroll(params, exec)
      case 'performAction': return performAction(params, exec)
      case 'selectText': return selectText(params, exec)
      case 'paste': return paste(params, exec)
      case 'sendKeyEvent':
        throw capabilityUnavailable(method)
      default:
        throw capabilityUnavailable(method)
    }
  }

  return {
    name: 'computer_cua',
    description:
      'PTC 对象桥接（实验性，默认 off）：用官方风格 {method, params} 访问应用/窗口对象。'
      + '核心方法：getCapabilities/listApps/findApps/getApp/launchApp/listWindows/getState/activate/listActions/'
      + 'getActionSchema/invoke/setValue/typeText/pressKey/mouseMove/click/drag/screenshot/show/scroll/selectText/performAction/paste。'
      + '元素 ID 必须来自最新 getState 的 snapshotId:<index>；动作前先 getState。'
      + 'performAction 仅支持 Invoke/ValuePattern.SetValue；scroll 依赖目标点的 UIA ScrollPattern；'
      + 'selectText 依赖目标控件的 UIA TextPattern；paste 为 text-only 且覆盖剪贴板；sendKeyEvent 返回 CAPABILITY_UNAVAILABLE。'
      + '所有动作仍受 autonomy 策略、stop 锁存与 Windows 投递阶梯约束。'
      + '不要把本工具当普通桌面动作直接调用；PTC 中通过 connectCua 对象层使用。',
    parameters: {
      method: {
        type: 'string',
        required: true,
        enum: [...METHOD_NAMES],
        description: '官方风格操作名。',
      },
      params: {
        type: 'object',
        required: true,
        additionalProperties: true,
        description: '方法参数；未知键会被协议层拒绝。',
      },
    },
    output: {
      schema: {
        oneOf: [
          { type: 'array', items: { type: 'object', additionalProperties: true } },
          { type: 'array', items: { type: 'string' } },
          { type: 'object', additionalProperties: true },
        ],
      },
      render: (_args, value) => {
        if (value && value.attachment && value.data) {
          const { data: _data, ...meta } = value
          const attachment = value.attachment
          return [
            { type: 'text', text: JSON.stringify(meta) },
            {
              type: 'image',
              attachment: {
                attachmentId: attachment.attachmentId,
                mediaType: attachment.mediaType,
                bytes: attachment.bytes,
                width: attachment.width,
                height: attachment.height,
                ...(attachment.name === undefined ? {} : { name: attachment.name }),
              },
            },
          ]
        }
        return [{ type: 'text', text: JSON.stringify(value) }]
      },
    },
    execute: wrap('computer_cua', async (args, _cfg2, exec) => {
      const method = validateRequest(args.method, args.params || {})
      const params = args.params || {}
      const handle = params.appHandle
      const pid = typeof handle === 'string' && handle.startsWith(APP_HANDLE_PREFIX)
        ? Number(handle.slice(APP_HANDLE_PREFIX.length))
        : 0
      logPtcCall({
        method,
        app: Number.isInteger(pid) && pid > 0 ? `${APP_HANDLE_PREFIX}${pid}` : null,
        windowId: params.windowId,
        origin: exec?.agent?.session?.header?.origin || 'main',
      })
      return runWithRequestScope(() => dispatch(method, params, exec))
    }),
  }
}
