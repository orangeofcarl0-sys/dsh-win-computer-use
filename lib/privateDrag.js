/**
 * privateDrag.js —— 私有 Windows 拖拽 helper 的 Node 封装。
 *
 * 目的：cua-driver 0.23.2 的 drag 声明了 modifier 但实现不读取；后台 drag 也
 * 无法携带 OS 修饰键状态。这里用持久 PowerShell + Add-Type C# P/Invoke 执行
 * 一次原子手势：前台 -> modifier down -> mouse down -> moves -> mouse up ->
 * modifier up -> 恢复原前台。整个手势在一个 helper 进程内，失败路径 finally
 * 释放按键，避免卡键。
 *
 * 协议：stdin 一行一个 JSON 请求，stdout 一行一个 JSON 响应。坐标是屏幕物理
 * 像素（virtual desktop）；调用方负责从窗口截图坐标映射。
 */
import { fileURLToPath } from 'node:url'
import { createPersistentSidecar, helperTempDir } from './sidecar.js'

const HELPER = fileURLToPath(new URL('../tools/private-drag.ps1', import.meta.url))
const IDLE_MS = 120000

const client = createPersistentSidecar({
  scriptPath: HELPER,
  requireWindows: false,
  label: 'private drag helper',
  readyRequired: false,
  idleMs: IDLE_MS,
  env: () => {
    const temp = helperTempDir()
    return { TEMP: temp, TMP: temp }
  },
  codes: {
    unavailable: 'private_drag_unavailable',
    timeout: 'private_drag_timeout',
    exited: 'private_drag_exited',
    badResponse: 'private_drag_bad_response',
    failed: 'private_drag_failed',
  },
  killOnBadResponse: false,
})

/**
 * 执行一次私有拖拽。
 * @param {object} req { hwnd, fromX, fromY, toX, toY, steps, durationMs, dwellMs, button, modifier, skipActivate, previousFg, gateLastInputAt, gateLastInputTick, minIdleMs }
 * @param {{timeoutMs?:number}} opts
 * @returns {Promise<{ok:boolean, code?:string, sent?:number, stuckButton?:boolean, stuckModifiers?:string, detail?:string}>}
 */
export function privateDrag(req, opts = {}) {
  const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : 15000
  return client.request(req, timeoutMs)
}

/** 测试/清理：结束 helper 并拒绝未完成请求。 */
export function stopPrivateDrag() {
  client.stop('private drag helper stopped', 'private_drag_exited')
}
