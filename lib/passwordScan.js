/**
 * passwordScan.js —— Windows 结构性密码检测（UIA sidecar）。
 *
 * tools/uia-password-scan.ps1：遍历目标窗口元素，密码 = UIA IsPassword（现代框架 provider）
 * ∨ ES_PASSWORD 样式位（经典 Win32 Edit——两种 UIA 客户端都将其映射为 IsPassword=false，
 * 探针实证；样式位是系统真值）。输出单行 JSON {window, password:[{name,x,y,w,h}]}。
 *
 * 确定性语义：读系统真实属性，不是猜测——PLAN-credential-guard 第二期的结构性根治。
 * 失败语义：任何异常/超时/非零退出 → null（调用方降级启发式，绝不阻塞、绝不伪装成功）。
 */
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { IS_WINDOWS, runSidecarJson } from './sidecar.js'

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'tools', 'uia-password-scan.ps1')

export { IS_WINDOWS }

/**
 * 扫描目标窗口的密码元素集合。
 * @param {{hwnd?:number, timeoutMs?:number}} opts
 * @param {Function} [spawnFn] - 可注入的 spawn（测试桩）
 * @returns {Promise<{window:{left:number,top:number,width:number,height:number}, password:{name:string,x:number,y:number,w:number,h:number}[]}|null>}
 *   null = 平台不符/失败/超时（调用方降级启发式）
 */
export async function scanPasswords({ hwnd, timeoutMs = 5000 } = {}, spawnFn = undefined) {
  if (!hwnd) return null
  const res = await runSidecarJson({
    scriptPath: SCRIPT,
    args: ['-Hwnd', String(hwnd)],
    timeoutMs,
    spawnFn: spawnFn || undefined,
    minTimeoutMs: 100,
    requireScriptExists: false,
    label: 'password scan',
  })
  if (res.status !== 'ok') return null
  const v = res.value
  let list = v?.password
  if (list == null) list = []
  else if (!Array.isArray(list)) list = [list] // PS 5.1 单元素数组解包防御
  return {
    window: {
      left: +v?.window?.left || 0, top: +v?.window?.top || 0,
      width: +v?.window?.width || 0, height: +v?.window?.height || 0,
    },
    password: list.map((p) => ({
      name: String(p?.name ?? ''), x: +p?.x || 0, y: +p?.y || 0, w: +p?.w || 0, h: +p?.h || 0,
    })),
  }
}

/**
 * 用扫描结果标记元素：元素中心（屏幕 px）直接落点判定——中心落入某密码 rect（±tolerance）
 * → element.is_password = true（cacheSnapshot 转入快照 entry）。
 *
 * 坐标不变量（0.5.3 A6 运行时 E2E 实证，2026-09-06）：cua-driver 0.23.2 的 frame 与
 * sidecar rect 同为屏幕锚定物理像素——同一密码框两套独立系统读数逐像素相等
 * （sidecar 由 node 派生，继承 DPI 感知，返回物理 px）。故不做任何原点换算；
 * 原"窗口本地 + 双原点消歧"假设会使标记整体偏移一个窗口原点向量（实测标错相邻元素）。
 * 误差方向安全：坐标错配只会"漏标"，不会"误标"。
 * @param {Array<{frame:{x:number,y:number,w:number,h:number}}>} elements - 原始驱动元素（frame = 屏幕 px）
 * @param {{window:{left:number,top:number}, password:{x:number,y:number,w:number,h:number}[]}} scan
 * @param {{tolerance?:number}} [opts]
 * @returns {number} 标记数
 */
export function markElementsFromScan(elements, scan, opts = {}) {
  if (!scan || !Array.isArray(elements)) return 0
  const tolerance = opts.tolerance ?? 8
  let marked = 0
  for (const e of elements) {
    if (e.is_password) continue
    const f = e.frame
    if (!f) continue
    const cx = f.x + f.w / 2
    const cy = f.y + f.h / 2
    for (const p of scan.password) {
      if (cx >= p.x - tolerance && cx <= p.x + p.w + tolerance
        && cy >= p.y - tolerance && cy <= p.y + p.h + tolerance) {
        e.is_password = true
        marked++
        break
      }
    }
  }
  return marked
}
