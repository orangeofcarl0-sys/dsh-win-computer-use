/**
 * passwordScan.js —— Windows 结构性密码检测（UIA sidecar）。
 *
 * tools/uia-password-scan.ps1：遍历目标窗口元素，密码 = UIA IsPassword（现代框架 provider）
 * ∨ ES_PASSWORD 样式位（经典 Win32 Edit——两种 UIA 客户端都将其映射为 IsPassword=false，
 * 探针实证；样式位是系统真值）。输出单行 JSON {window, password:[{name,x,y,w,h}], count}。
 *
 * 持久 sidecar（按行 JSON stdin/stdout）：启动时一次性编译 Add-Type 并输出 ready，
 * 每次观察复用同一 PowerShell 进程，避免每次 screen_observe 冷启动/重复 Add-Type。
 * 确定性语义：读系统真实属性，不是猜测——PLAN-credential-guard 第二期的结构性根治。
 * 失败语义：任何异常/超时/非零退出/不可用 → null（调用方降级启发式，绝不阻塞、绝不伪装成功）。
 */
import { existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { IS_WINDOWS, createPersistentSidecar } from './sidecar.js'
import { currentRuntime } from './runtimeState.js'
import { isPasswordCandidate, isTextEntryRole } from './roles.js'

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'tools', 'uia-password-scan.ps1')

export { IS_WINDOWS }

const DEFAULT_TIMEOUT_MS = 5000
const IDLE_MS = 120000
// 同窗口同树结构短时复用扫描结果，避免重复 observe 每次都走 PowerShell UIA 全树走查；
// 结构指纹覆盖 role/label/frame/is_password/enabled/selected/element_index/title，
// TTL 固定（不滑动续期）限制经典 ES_PASSWORD 外部切换的最坏陈旧窗口。
const SCAN_CACHE_TTL_MS = 5000
const SCAN_CACHE_MAX = 16

function normalizeScan(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  if (v.ok === false) return null
  let list = v.password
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
 * 创建持久密码扫描执行器（测试可注入 fake spawn/platform/exists/timeout）。
 * 协议：stdin {"hwnd":...}；stdout 成功 {"ok":true,"window":...,"password":[...],"count":n}
 * 或失败 {"ok":false,"error":"..."}；异常/超时/不可用统一返回 null。
 */
export function createPasswordScanner({
  spawnFn = undefined,
  scriptPath = SCRIPT,
  exists = existsSync,
  platform = process.platform,
  minTimeoutMs = 100,
  idleMs = IDLE_MS,
  readyTimeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const sidecar = createPersistentSidecar({
    scriptPath,
    spawnFn,
    exists,
    platform,
    requireWindows: true,
    label: 'password scan',
    readyRequired: true,
    readyTimeoutMs,
    idleMs,
    codes: {
      unavailable: 'password_scan_unavailable',
      timeout: 'password_scan_timeout',
      exited: 'password_scan_exited',
      badResponse: 'password_scan_bad_response',
      failed: 'password_scan_failed',
    },
  })

  async function scanner({ hwnd, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    if (!hwnd) return null
    const limit = Math.max(minTimeoutMs, Number(timeoutMs) || DEFAULT_TIMEOUT_MS)
    let res
    try {
      res = await sidecar.request({ hwnd: Number(hwnd) }, limit, { timeoutFromEnqueue: true })
    } catch {
      return null
    }
    return normalizeScan(res)
  }

  scanner.stop = (reason = 'password scan stopped') => sidecar.stop(reason, 'password_scan_unavailable')
  scanner.isRunning = () => sidecar.isRunning()
  scanner.isReady = () => sidecar.isReady()
  scanner.ensureReady = () => sidecar.ensureReady()
  scanner.available = sidecar.available
  return scanner
}

const defaultScanner = createPasswordScanner()

/**
 * 扫描目标窗口的密码元素集合。
 * @param {{hwnd?:number, timeoutMs?:number}} opts
 * @param {Function} [spawnFn] - 兼容旧测试/嵌入的 fake spawn；生产走模块级持久单例。
 * @returns {Promise<{window:{left:number,top:number,width:number,height:number}, password:{name:string,x:number,y:number,w:number,h:number}[]}|null>}
 *   null = 平台不符/失败/超时（调用方降级启发式）
 */
export async function scanPasswords({ hwnd, timeoutMs = DEFAULT_TIMEOUT_MS } = {}, spawnFn = undefined) {
  if (!hwnd) return null
  if (spawnFn) {
    const limit = Math.max(100, Number(timeoutMs) || DEFAULT_TIMEOUT_MS)
    const one = createPasswordScanner({
      spawnFn,
      scriptPath: SCRIPT,
      exists: () => true,
      platform: 'win32',
      minTimeoutMs: 100,
      idleMs: 1000,
      readyTimeoutMs: limit,
    })
    try {
      return await one({ hwnd, timeoutMs: limit })
    } finally {
      one.stop('one-shot password scanner stopped')
    }
  }
  return defaultScanner({ hwnd, timeoutMs })
}

/**
 * 结构性密码扫描指纹：仅结构/几何/密码标志，不含普通文本值（避免输入编辑导致不必要的重扫）。
 * 任何元素增删/顺序（element_index）、role/label/frame/is_password/enabled/selected 或标题变化
 * 都会失效缓存；配合固定 TTL 兜底外部样式切换。
 */
export function passwordScanFingerprint(target = {}, elements = []) {
  const h = createHash('sha1')
  h.update(String(target?.title || ''))
  h.update('\n')
  h.update(String(Array.isArray(elements) ? elements.length : 0))
  for (const e of elements || []) {
    const f = e?.frame || {}
    h.update('\n')
    h.update([
      e?.element_index ?? '', e?.role || '', e?.label || '',
      e?.is_password === true ? 1 : 0,
      e?.enabled === undefined ? '' : e.enabled,
      e?.selected === undefined ? '' : e.selected,
      f.x ?? '', f.y ?? '', f.w ?? f.width ?? '', f.h ?? f.height ?? '',
    ].join('|'))
  }
  return h.digest('hex')
}

function scanCacheMap() {
  const rt = currentRuntime()
  if (!rt.passwordScanCache) rt.passwordScanCache = new Map()
  return rt.passwordScanCache
}

/** 清空当前 Agent 的密码扫描缓存（stop/resume/apply 时调用）。 */
export function clearPasswordScanCache() {
  scanCacheMap().clear()
}

/** 是否存在仍在 TTL 内的同窗口缓存（用于决定 observe 前是否还需预热 sidecar）。 */
export function hasFreshPasswordScanCache(pid, windowId, now = Date.now()) {
  const key = `${Number(pid) || 0}:${Number(windowId)}`
  const hit = scanCacheMap().get(key)
  return Boolean(hit && now - hit.at <= SCAN_CACHE_TTL_MS)
}

function elementCoveredByScan(e, scan, tolerance = 8) {
  const f = e?.frame
  if (!f || !scan || !Array.isArray(scan.password)) return false
  const cx = (Number(f.x) || 0) + (Number(f.w ?? f.width) || 0) / 2
  const cy = (Number(f.y) || 0) + (Number(f.h ?? f.height) || 0) / 2
  for (const p of scan.password) {
    if (cx >= p.x - tolerance && cx <= p.x + p.w + tolerance
      && cy >= p.y - tolerance && cy <= p.y + p.h + tolerance) return true
  }
  return false
}

/**
 * 缓存盲区：文本输入类元素若既未被启发式判为密码，也不在当前缓存的密码矩形内，
 * 就可能是“原地变成密码框但结构/标签/几何未变”的控件（经典 ES_PASSWORD 或
 * 动态 UseSystemPasswordChar 翻转），不能直接复用旧扫描，必须重扫。
 */
export function hasUnverifiedTextEntry(elements, scan) {
  if (!Array.isArray(elements)) return false
  for (const e of elements) {
    if (!e || e.is_password === true) continue
    if (!isTextEntryRole(e.role)) continue
    const label = String(e.label ?? e.name ?? '')
    const value = typeof e.value === 'string' ? e.value : ''
    if (isPasswordCandidate({ role: e.role, label, value })) continue
    if (elementCoveredByScan(e, scan)) continue
    return true
  }
  return false
}

/**
 * 带短时缓存的结构性密码扫描。缓存命中返回 cached:true（不调用 sidecar）；
 * 未命中、指纹变化或存在验证盲区文本输入框时调用 scanner 并写入缓存；
 * 失败不缓存（fail-safe 返回 null）。scanner/nowFn 可注入用于离线单测。
 */
export async function scanPasswordsCached({
  pid, windowId, title = '', elements = [], timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}, scanner = scanPasswords, nowFn = Date.now) {
  const key = `${Number(pid) || 0}:${Number(windowId)}`
  const cache = scanCacheMap()
  const now = nowFn()
  const fingerprint = passwordScanFingerprint({ title }, elements)
  const hit = cache.get(key)
  if (hit && now - hit.at <= SCAN_CACHE_TTL_MS && hit.fingerprint === fingerprint
    && !hasUnverifiedTextEntry(elements, hit.scan)) {
    return { scan: hit.scan, cached: true }
  }
  const scan = await scanner({ hwnd: windowId, timeoutMs })
  if (!scan) {
    cache.delete(key)
    return { scan: null, cached: false }
  }
  cache.set(key, { at: now, fingerprint, scan })
  while (cache.size > SCAN_CACHE_MAX) cache.delete(cache.keys().next().value)
  return { scan, cached: false }
}

/**
 * 仅启动持久密码扫描 sidecar 并等待 ready（不扫描任何窗口）；供 screen_observe
 * 与 get_window_state 并行隐藏首次 Add-Type/进程启动成本。失败/不可用返回 false，
 * 不抛错、不伪装扫描成功；passwordScan:off 时调用方不会调用本函数（零 spawn）。
 */
export async function ensurePasswordScanReady() {
  try { return await defaultScanner.ensureReady() } catch { return false }
}

/** 插件 apply / computer_stop / 卸载时清理持久密码扫描 helper，避免残留 PowerShell。 */
export function stopPasswordScan() {
  try { defaultScanner.stop() } catch { /* ignore */ }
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
