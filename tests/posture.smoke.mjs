/**
 * 离线冒烟：无感自治姿态（0.4.0）。
 *
 * 通过临时目录复制 lib/ 并以受控 stub 替换 cuaCall，验证：
 *   A. 危险词动作零审批直通（守卫无 approval 依赖，空极危清单零注记）；
 *   B. 凭据硬保护：密码框 type 硬拒绝 / 其余动作放行 + 凭据注记；
 *   C. 极危注记：extremePatterns 命中 → 注记警告且不阻断；
 *   D. 观测常开：get_window_state 失败自动降级桌面级采集（不再受模式开关控制）；
 *   E. 姿态结构断言：permissionMode 已删除、默认值翻转、无 approval 残留。
 *
 * 运行：node tests/posture.smoke.mjs（无需 cua-driver 在场）。
 */
import { EventEmitter } from 'node:events'
import { mkdtempSync, cpSync, writeFileSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const root = dirname(dirname(fileURLToPath(import.meta.url)))
const work = mkdtempSync(join(tmpdir(), 'dsh-cu-posture-'))
cpSync(join(root, 'lib'), join(work, 'lib'), { recursive: true })

// 受控引擎：get_window_state 恒失败（触发观测降级），其余按调用名返回
writeFileSync(join(work, 'lib', 'cua.js'), `
export const CUA_SESSION = 'smoke'
export const withSession = (a = {}) => a
export function normalizeMcp(v) { return v }
export const history = []
export async function cuaCall(tool, args = {}) {
  history.push({ tool, args })
  if (tool === 'list_windows') return { windows: [{ pid: 1, window_id: 2, title: 'T', app_name: 'A', z_index: 1 }] }
  if (tool === 'get_window_state') {
    // screen_zoom 用 max_elements:1 取窗口尺寸（不降级）；其余路径恒失败以测观测降级
    if (args.max_elements === 1) return { screenshot_width: 2560, screenshot_height: 1610, elements: [], element_count: 0, total_element_count: 0 }
    // native 观察：给一张超过 maxImageDimension 的“截图”，用于验证 auto → compact
    if (args.include_screenshot === true) return { screenshot_width: 4000, screenshot_height: 3000, screenshot_png_b64: 'aGVsbG8=', screenshot_mime_type: 'image/png', elements: [], element_count: 0, total_element_count: 0 }
    throw new Error('access denied (integrity level)')
  }
  if (tool === 'get_desktop_state') return { screenshot_width: 100, screenshot_height: 100 }
  if (tool === 'check_permissions') return { elevated: false, integrity_level: 'Medium', uia: true, post_message: false }
  if (tool === 'zoom') return { screenshot_png_b64: 'aGVsbG8=', width: 50, height: 40, mime_type: 'image/jpeg' }
  return {}
}
export function isBackgroundUnavailable() { return false }
export function isForegroundUnavailable() { return false }
export function isUnverified() { return false }
export function deliveryFailure(v) {
  const s = typeof v === 'string' ? v : JSON.stringify(v || {})
  if (/foreground_unavailable|foreground unavailable/i.test(s)) return 'foreground'
  if (/background_unavailable|background unavailable/i.test(s)) return 'background'
  if (/delivery_failed|delivery failed/i.test(s)) return 'delivery_failed'
  return null
}
export async function cuaDeliver(tool, payload) { return { value: await cuaCall(tool, payload), note: '' } }
export async function cuaDriverCapabilities() { return { pointerCapture: false, dragModifier: false, treeFormat: true, profile: 'stub', frameSpace: null } }
`)

const libUrl = (name) => pathToFileURL(join(work, 'lib', name)).href

const { guard } = await import(libUrl('guard.js'))
const { setSnapshot } = await import(libUrl('snapshot.js'))
const { screenObserve } = await import(libUrl('observe.js'))
const { isActionableRole, isMaskedValue } = await import(libUrl('roles.js'))
const { scanPasswords, createPasswordScanner, ensurePasswordScanReady, stopPasswordScan, markElementsFromScan, scanPasswordsCached, hasFreshPasswordScanCache, passwordScanFingerprint, clearPasswordScanCache } = await import(libUrl('passwordScan.js'))
const { history } = await import(libUrl('cua.js'))
const { currentRuntime } = await import(libUrl('runtimeState.js'))

const cfg = { ttlMs: 60000, maxElements: 500, allowedApps: [], extremeRes: [], passwordScan: 'off', deliveryMode: 'auto' }
const cfgExtreme = { ...cfg, extremeRes: [/永久删除/] }

let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ' — ' + detail : ''}`)
}

// A. 危险词直通（旧版会在此请求审批；现在零打断、空清单零注记）
setSnapshot({ at: Date.now(), ttlMs: cfg.ttlMs, pid: 1, windowId: 2, appName: 'A', snapshotId: 's1',
  entries: new Map([[1, { token: 't1', role: 'AXButton', label: '永久删除所有项目' }]]) })
let g = guard(cfg, 'computer_click', { element: 1 })
check('A1: 危险词标签零审批直通', g.ok === true)
check('A2: 空极危清单零注记', g.note === undefined, `note=${JSON.stringify(g.note)}`)
check('A3: 守卫无 approval/ctx 依赖（签名 = cfg, toolName, args）', guard.length === 3)

// B. 凭据硬保护
setSnapshot({ at: Date.now(), ttlMs: cfg.ttlMs, pid: 1, windowId: 2, appName: 'A', snapshotId: 's1',
  entries: new Map([[2, { token: 't2', role: 'AXSecureTextField', label: '密码' }]]) })
g = guard(cfg, 'computer_type', { element: 2, text: 'secret' })
check('B1: 密码框自动输入硬拒绝', g.ok === false && /密码框拒绝自动输入/.test(g.reason || ''))
g = guard(cfg, 'computer_click', { element: 2 })
check('B2: 密码框点击放行 + 凭据注记', g.ok === true && /凭据保护注记/.test(g.note || ''))
currentRuntime().lastClickTarget = { at: Date.now(), pid: 1, windowId: 2, password: true }
g = guard(cfg, 'computer_key', { key: 'S' })
check('B2b: 点击密码框后逐键 computer_key 硬拒绝（防 sec01 绕过）', g.ok === false && /密码输入框/.test(g.reason || ''))
g = guard(cfg, 'computer_type', { text: 'SECRET' })
check('B2c: 点击密码框后无 element 的 computer_type 硬拒绝', g.ok === false && /密码输入框/.test(g.reason || ''))
currentRuntime().lastClickTarget = { at: Date.now(), pid: 1, windowId: 2, password: false }
g = guard(cfg, 'computer_key', { key: 'a' })
check('B2d: 点击非密码控件后解除密码焦点拦截', g.ok === true)
currentRuntime().lastClickTarget = null

// G. 跨平台凭据硬保护（Windows UIA 命名 + 掩码值，0.5.2）：修复前 Windows 上保护静默失效
const winEntries = new Map([
  [10, { token: 't10', role: 'Edit', label: '密码', value: '' }],
  [11, { token: 't11', role: 'Edit', label: '账号', value: '●●●●●●' }],
  [12, { token: 't12', role: 'Edit', label: '用户名', value: '' }],
  [13, { token: 't13', role: 'Button', label: '显示密码', value: '' }],
])
setSnapshot({ at: Date.now(), ttlMs: cfg.ttlMs, pid: 1, windowId: 2, appName: 'A', snapshotId: 's1', entries: winEntries })
g = guard(cfg, 'computer_type', { element: 10, text: 'x' })
check('G1: Windows 形态硬拒（Edit × 密码词）', g.ok === false && /密码框拒绝自动输入/.test(g.reason || ''))
g = guard(cfg, 'computer_type', { element: 11, text: 'x' })
check('G2: 掩码值硬拒（Edit × ●●●●）', g.ok === false && isMaskedValue('●●●●●●'))
g = guard(cfg, 'computer_type', { element: 12, text: 'x' })
check('G3: 普通输入框放行（零误拒）', g.ok === true && !g.note)
g = guard(cfg, 'computer_click', { element: 13 })
check('G4: 非输入类命中 → 仅注记不硬拒', g.ok === true && /疑似密码相关/.test(g.note || ''))
check('G5: 可交互角色跨平台（UIA Button / AXButton）', isActionableRole('Button') && isActionableRole('AXButton') && isActionableRole('AXSecureTextField'))

// H. 结构性密码检测（持久 UIA sidecar）：结构位 > 启发式，盲区补齐
const scanPayload = { ok: true, window: { left: 40, top: 40, width: 630, height: 300 }, password: { name: '', x: 102, y: 227, w: 510, h: 32 } }
const persistentFakeChild = ({ respond = (req) => ({ ...scanPayload, echoHwnd: req.hwnd }), silent = false } = {}) => {
  const child = new EventEmitter()
  child.stdout = new EventEmitter()
  child.stderr = new EventEmitter()
  child.stdout.setEncoding = () => {}
  child.stderr.setEncoding = () => {}
  child.requests = []
  child.killed = false
  child.stdin = {
    write(line) {
      const req = JSON.parse(line)
      child.requests.push(req)
      if (!silent) setImmediate(() => {
        const out = respond(req)
        if (out !== undefined) child.stdout.emit('data', JSON.stringify(out) + '\n')
      })
    },
    end() {},
  }
  child.kill = () => { child.killed = true }
  setImmediate(() => child.stdout.emit('data', '{"ready":true}\n'))
  return child
}
// 单元素解包形态（PS 5.1 ConvertTo-Json 实况）+ 探针实测坐标
const spawnedChildren = []
const scanner = createPasswordScanner({
  spawnFn: () => { const c = persistentFakeChild(); spawnedChildren.push(c); return c },
  platform: 'win32', exists: () => true, readyTimeoutMs: 500, idleMs: 5000,
})
const s1 = await scanner({ hwnd: 123, timeoutMs: 2000 })
const s2 = await scanner({ hwnd: 456, timeoutMs: 2000 })
check('H1: 持久 sidecar 解析 + 单元素解包防御', s1 !== null && s1.password.length === 1 && s1.password[0].x === 102 && s1.window.left === 40)
check('H1b: 两次扫描复用同一进程（spawn=1 / 请求=2）',
  spawnedChildren.length === 1 && spawnedChildren[0].requests.length === 2
    && spawnedChildren[0].requests[1].hwnd === 456 && s2 !== null,
  `spawns=${spawnedChildren.length} reqs=${spawnedChildren[0]?.requests.length}`)
const els = [{ frame: { x: 102, y: 152, w: 510, h: 32 } }, { frame: { x: 102, y: 227, w: 510, h: 32 } }]
const marked = markElementsFromScan(els, s1)
check('H2: 屏幕坐标直配（frame=屏幕px 与 sidecar 同系，1 命中 1 不中；探针实测坐标）', marked === 1 && els[1].is_password === true && !els[0].is_password)
setSnapshot({ at: Date.now(), ttlMs: cfg.ttlMs, pid: 1, windowId: 2, appName: 'A', snapshotId: 's1', entries: new Map([
  [20, { token: 't20', role: 'Edit', label: '', value: '', is_password: true }],
]) })
g = guard(cfg, 'computer_type', { element: 20, text: 'x' })
check('H3: 结构位 → 启发式盲区场景（无标签空值）硬拒', g.ok === false && /密码框拒绝自动输入/.test(g.reason || ''))
scanner.stop()
const killedAfterStop = spawnedChildren[0].killed === true && scanner.isRunning() === false
const s3 = await scanner({ hwnd: 789, timeoutMs: 1000 })
check('H4: stop 后无残留，再调用重启新进程',
  killedAfterStop && spawnedChildren.length === 2 && s3 !== null, `spawns=${spawnedChildren.length}`)
scanner.stop()

const quietScanner = createPasswordScanner({
  spawnFn: () => persistentFakeChild({ silent: true }),
  platform: 'win32', exists: () => true, readyTimeoutMs: 500, idleMs: 1000,
})
const timeoutRes = await quietScanner({ hwnd: 123, timeoutMs: 120 })
check('H4b: 单请求超时 → null（启发式接管）', timeoutRes === null)
quietScanner.stop()

const failScanner = createPasswordScanner({
  spawnFn: () => persistentFakeChild({ respond: () => ({ ok: false, error: 'boom' }) }),
  platform: 'win32', exists: () => true, readyTimeoutMs: 500, idleMs: 1000,
})
const failRes = await failScanner({ hwnd: 123, timeoutMs: 500 })
check('H4c: sidecar 错误响应 → null（不伪装成功）', failRes === null)
failScanner.stop()

const linuxScanner = createPasswordScanner({ platform: 'linux' })
const missingScanner = createPasswordScanner({ platform: 'win32', exists: () => false })
const linuxRes = await linuxScanner({ hwnd: 123, timeoutMs: 200 })
const missingRes = await missingScanner({ hwnd: 123, timeoutMs: 200 })
check('H4d: 非 Windows / 缺脚本 → null（零 spawn）', linuxRes === null && missingRes === null
  && linuxScanner.available === false && missingScanner.available === false)

let compatSpawns = 0
const compatRes = await scanPasswords({ hwnd: 321, timeoutMs: 1000 }, () => {
  compatSpawns++
  return persistentFakeChild()
})
check('H4e: scanPasswords(opts, spawnFn) 兼容返回 + 停止', compatRes !== null
  && compatRes.password.length === 1 && compatSpawns === 1)

// 并发：第二个排队扫描超时返回 null，不残留队列/不干扰第一个
let qChild = null
const qScanner = createPasswordScanner({
  spawnFn: () => {
    qChild = persistentFakeChild({
      respond: (req) => (req.hwnd === 1 ? undefined : { ...scanPayload, echoHwnd: req.hwnd }),
    })
    return qChild
  },
  platform: 'win32', exists: () => true, readyTimeoutMs: 500, idleMs: 1000, minTimeoutMs: 20,
})
const qFirst = qScanner({ hwnd: 1, timeoutMs: 600 })
await new Promise((r) => setTimeout(r, 10))
const qStart = Date.now()
const qSecond = await qScanner({ hwnd: 2, timeoutMs: 40 })
const qElapsed = Date.now() - qStart
qChild.stdout.emit('data', JSON.stringify({ ...scanPayload, echoHwnd: 1 }) + '\n')
const qFirstRes = await qFirst
await new Promise((r) => setTimeout(r, 15))
check('H4f: 并发扫描排队超时 → null 且不执行过期请求/不影响在途扫描',
  qSecond === null && qElapsed < 200 && qFirstRes !== null
    && qChild.requests.length === 1 && qChild.requests[0].hwnd === 1 && qChild.killed === false,
  JSON.stringify({ qElapsed, requests: qChild.requests.map((r) => r.hwnd), killed: qChild.killed }))
qScanner.stop()

let readySpawns = 0
let readyChild = null
const readyScanner = createPasswordScanner({
  spawnFn: () => { readySpawns++; readyChild = persistentFakeChild(); return readyChild },
  platform: 'win32', exists: () => true, readyTimeoutMs: 500, idleMs: 1000,
})
const readyOk = await readyScanner.ensureReady()
check('H4g: ensureReady 仅启动 sidecar 不发送扫描请求',
  readyOk === true && readySpawns === 1 && readyChild.requests.length === 0,
  `ready=${readyOk} spawns=${readySpawns} reqs=${readyChild?.requests.length}`)
const readyScan = await readyScanner({ hwnd: 123, timeoutMs: 1000 })
check('H4h: ensureReady 后首次扫描复用同一进程',
  readyScan !== null && readySpawns === 1 && readyChild.requests.length === 1,
  `spawns=${readySpawns} reqs=${readyChild?.requests.length}`)
readyScanner.stop()

// 扫描缓存：同指纹+TTL 命中，几何/标题/元素标志/TTL/清理任一变化都重扫；失败不缓存
clearPasswordScanCache()
let cacheCalls = 0
const fakeScan = { window: { left: 0, top: 0 }, password: [{ x: 1, y: 1, w: 2, h: 2 }] }
const scanStub = async () => { cacheCalls++; return fakeScan }
const cacheTarget = { pid: 7, windowId: 88, title: 'Login' }
const cacheEls = [{ element_index: 1, role: 'Edit', label: '密码', frame: { x: 1, y: 1, w: 2, h: 2 } }]
const c1 = await scanPasswordsCached({ ...cacheTarget, elements: cacheEls }, scanStub, () => 1000)
const fresh1 = hasFreshPasswordScanCache(7, 88, 1000)
const c2 = await scanPasswordsCached({ ...cacheTarget, elements: cacheEls }, scanStub, () => 1100)
const movedEls = [{ ...cacheEls[0], frame: { x: 9, y: 1, w: 2, h: 2 } }]
const c3 = await scanPasswordsCached({ ...cacheTarget, elements: movedEls }, scanStub, () => 1100)
const c4 = await scanPasswordsCached({ ...cacheTarget, title: 'Other', elements: movedEls }, scanStub, () => 1100)
const c5 = await scanPasswordsCached({ ...cacheTarget, title: 'Other', elements: movedEls }, scanStub, () => 1000 + 100 + 5001)
const pwFlagDiff = passwordScanFingerprint({ title: 'Login' }, [{ ...cacheEls[0], is_password: true }])
  !== passwordScanFingerprint({ title: 'Login' }, cacheEls)
clearPasswordScanCache()
const freshAfterClear = hasFreshPasswordScanCache(7, 88, 11500)
const c6 = await scanPasswordsCached({ ...cacheTarget, title: 'Other', elements: movedEls }, scanStub, () => 1000)
let failCalls = 0
const badStub = async () => { failCalls++; return null }
const f1 = await scanPasswordsCached({ ...cacheTarget, elements: cacheEls }, badStub, () => 2000)
const f2 = await scanPasswordsCached({ ...cacheTarget, elements: cacheEls }, badStub, () => 2000)
const freshAfterFail = hasFreshPasswordScanCache(7, 88, 2000)
clearPasswordScanCache()
// TTL 固定 5s 边界（不滑动续期）+ 16 条 FIFO 容量淘汰
let ttlCalls = 0
const ttlStub = async () => { ttlCalls++; return fakeScan }
await scanPasswordsCached({ ...cacheTarget, elements: cacheEls }, ttlStub, () => 5000)
const freshAt5s = hasFreshPasswordScanCache(7, 88, 5000 + 5000)
const staleAfter5s = hasFreshPasswordScanCache(7, 88, 5000 + 5001)
clearPasswordScanCache()
let capCalls = 0
const capStub = async () => { capCalls++; return fakeScan }
for (let i = 1; i <= 17; i++) {
  await scanPasswordsCached({ pid: 20, windowId: i, title: 'T', elements: [] }, capStub, () => 1000)
}
const oldestEvicted = !hasFreshPasswordScanCache(20, 1, 1000)
const newestKept = hasFreshPasswordScanCache(20, 2, 1000) && hasFreshPasswordScanCache(20, 17, 1000)
const capRecount = await scanPasswordsCached({ pid: 20, windowId: 1, title: 'T', elements: [] }, capStub, () => 1000)
clearPasswordScanCache()
// 盲区保护：未被启发式/旧扫描覆盖的文本输入（如普通 Input 原地变密码框）必须重扫；
// 新扫描已覆盖该元素后允许命中
let riskCalls = 0
const riskEls = [{ element_index: 0, role: 'Edit', label: 'Input', value: '', frame: { x: 10, y: 10, w: 100, h: 20 } }]
const emptyScan = { window: { left: 0, top: 0 }, password: [] }
const coverScan = { window: { left: 0, top: 0 }, password: [{ x: 10, y: 10, w: 100, h: 20 }] }
const r1 = await scanPasswordsCached({ pid: 30, windowId: 1, title: 'T', elements: riskEls }, async () => { riskCalls++; return emptyScan }, () => 1000)
const r2 = await scanPasswordsCached({ pid: 30, windowId: 1, title: 'T', elements: riskEls }, async () => { riskCalls++; return emptyScan }, () => 1200)
const r3 = await scanPasswordsCached({ pid: 30, windowId: 2, title: 'T', elements: riskEls }, async () => { riskCalls++; return coverScan }, () => 1000)
const r4 = await scanPasswordsCached({ pid: 30, windowId: 2, title: 'T', elements: riskEls }, async () => { riskCalls++; return coverScan }, () => 1200)
clearPasswordScanCache()
const riskOk = r1.cached === false && r2.cached === false && riskCalls === 3 && r3.cached === false
  && r4.cached === true && r4.scan === coverScan && riskCalls === 3
const cacheOk = c1.cached === false && c2.cached === true && c2.scan === fakeScan && fresh1 === true
  && c3.cached === false && c4.cached === false && c5.cached === false && c6.cached === false
  && cacheCalls === 5 && pwFlagDiff && freshAfterClear === false
  && f1.scan === null && f2.scan === null && failCalls === 2 && freshAfterFail === false
  && ttlCalls === 1 && freshAt5s === true && staleAfter5s === false
  && capCalls === 18 && oldestEvicted === true && newestKept === true && capRecount.cached === false
  && riskOk
check('H5: 离线冒烟 cfg passwordScan=off（零 spawn）+ 扫描缓存命中/失效/失败不缓存/5s TTL/16 条淘汰/盲区重扫', cfg.passwordScan === 'off'
  && typeof stopPasswordScan === 'function' && typeof ensurePasswordScanReady === 'function' && cacheOk,
  `calls=${cacheCalls} failCalls=${failCalls} ttlCalls=${ttlCalls} capCalls=${capCalls} riskCalls=${riskCalls} cached=${c1.cached},${c2.cached},${c3.cached},${c4.cached},${c5.cached},${c6.cached}`)

// C. 极危注记（不阻断）
setSnapshot({ at: Date.now(), ttlMs: cfg.ttlMs, pid: 1, windowId: 2, appName: 'A', snapshotId: 's1',
  entries: new Map([[1, { token: 't1', role: 'AXButton', label: '永久删除所有项目' }]]) })
g = guard(cfgExtreme, 'computer_click', { element: 1 })
check('C: 极危命中 → 注记警告且不阻断', g.ok === true && /极危警告/.test(g.note || ''))

// D. 观测常开：窗口级失败自动降级桌面级采集（旧版 standard 模式在此直接抛错）
const ctxStub = { get: () => null }
const r = await screenObserve(ctxStub, {}, cfg, null)
check('D1: 观测失败自动降级桌面级采集', r.ok === true && r.mode === 'desktop-visual' && /观测降级/.test(r.result))
check('D2: 降级结果标注 visualOnly + driverAccess 字段存在（observe 默认不主动探测权限）',
  r.visualOnly === true && Object.prototype.hasOwnProperty.call(r, 'driverAccess')
    && (r.driverAccess === null || typeof r.driverAccess === 'object'))

// F. 定位原语：screen_zoom 返回 crop 元数据（原点/尺寸/换算比例），支撑树空目标定位环
const { screenZoom } = await import(libUrl('observe.js'))
const fakeAtt = {
  imageLimits: { maxImageBytes: 5 * 1024 * 1024 },
  saveImage: async (o) => ({ attachmentId: 'a1', mediaType: o.mediaType, bytes: o.data.length, width: 50, height: 40, name: o.name }),
}
const fakeLlm = { resolveModelInfo: async () => ({ inputModalities: ['image', 'text'] }) }
const ctxZoom = { get: (k) => (k === 'attachments' ? fakeAtt : k === 'llm' ? fakeLlm : null) }
const execZoom = { agent: { options: { provider: 'p', model: 'm' } } }
const z = await screenZoom(ctxZoom, { pid: 1, window_id: 2, x1: 100, y1: 200, x2: 200, y2: 280 }, cfg, execZoom)
check('F1: zoom 返回请求 crop + zoom-image-px', z.ok === true && z.crop?.x === 100 && z.crop?.y === 200 && z.crop?.w === 100 && z.crop?.h === 80
  && z.fromZoom === true && z.coordinateSpace === 'zoom-image-px', JSON.stringify(z.crop))
check('F2: from_zoom 指引且不再输出手工 scale', z.fromZoom === true && !('scale' in (z.crop || {}))
  && /from_zoom=true/.test(z.result || '') && /padding/.test(z.result || ''), String(z.result || '').slice(0, 120))

const zNoPid = await screenZoom(ctxZoom, { window_id: 2, x1: 0, y1: 0, x2: 100, y2: 80 }, cfg, execZoom)
const lastZoom = [...history].reverse().find((h) => h.tool === 'zoom') || {}
check('F3: 只传 window_id 时 zoom 仍带 resolved pid', zNoPid.ok === true && lastZoom.args?.pid === 1,
  JSON.stringify(lastZoom.args || null))
const zoomBeforeWide = history.filter((h) => h.tool === 'zoom').length
const zWide = await screenZoom(ctxZoom, { pid: 1, window_id: 2, x1: 0, y1: 0, x2: 600, y2: 100 }, cfg, execZoom)
const zoomAfterWide = history.filter((h) => h.tool === 'zoom').length
check('F4: >500px 宽在插件侧快速失败（零驱动调用）', zWide.ok === false
  && /500px/.test(zWide.result || '') && zoomAfterWide === zoomBeforeWide,
  `zoom ${zoomBeforeWide}->${zoomAfterWide} ${String(zWide.result || '').slice(0, 80)}`)

// N. dsh 0.2.2 附件限额：cua-driver 0.23.2 不能整窗 zoom，compact 必须明确失败
const nativeAtt = {
  imageLimits: { maxImageBytes: 5 * 1024 * 1024, maxImageDimension: 1000, maxImagePixels: 4_000_000 },
  saveImage: async (o) => ({ attachmentId: 'a-native', mediaType: o.mediaType, bytes: o.data.length, width: 50, height: 40, name: o.name }),
}
const nativeLlm = { resolveModelInfo: async () => ({ inputModalities: ['image', 'text'] }) }
const ctxNative = { get: (k) => (k === 'attachments' ? nativeAtt : k === 'llm' ? nativeLlm : null) }
const execNative = { agent: { options: { provider: 'p', model: 'm' } } }
const beforeZoom = history.filter((h) => h.tool === 'zoom').length
const n = await screenObserve(ctxNative, { mode: 'native', force: true }, { ...cfg, nativeImage: 'auto' }, execNative)
const afterZoom = history.filter((h) => h.tool === 'zoom').length
check('N1: native 超限不再假装 compact（明确失败、零 zoom）',
  n.ok === false && /紧凑截图不可用/.test(n.result || '') && afterZoom === beforeZoom,
  `zoom ${beforeZoom}->${afterZoom} result=${String(n.result || '').slice(0, 80)}`)

// E. 姿态结构断言（源码级：无 permissionMode 残留、默认值翻转、无 approval 残留）
const yml = readFileSync(join(root, 'cordis.patch.yml'), 'utf8')
const idxSrc = readFileSync(join(root, 'index.js'), 'utf8')
const guardSrc = readFileSync(join(root, 'lib', 'guard.js'), 'utf8')
const configSrc = readFileSync(join(root, 'lib', 'config.js'), 'utf8')
const toolDefSrc = readdirSync(join(root, 'lib', 'tool-defs'))
  .map((f) => readFileSync(join(root, 'lib', 'tool-defs', f), 'utf8')).join(String.fromCharCode(10))
check('E1: index.js 无 permissionMode 残留', !idxSrc.includes('permissionMode'))
check('E2: guard.js 无 approval 残留', !guardSrc.includes('approval'))
check('E3: Config 默认 deliveryMode=auto / ttlMs=60000',
  /deliveryMode: z\.union\(\['background', 'auto', 'foreground'\]\)\.default\('auto'\)/.test(configSrc)
  && /ttlMs: z\.number\(\)\.default\(60000\)/.test(configSrc))
check('E4: cordis.patch.yml 翻转且无 permissionMode',
  yml.includes('ttlMs: 60000') && yml.includes('deliveryMode: auto') && !yml.includes('permissionMode'))
check('E5: 视觉断言协议（原 S3a）注入三工具描述',
  (toolDefSrc.match(/S3_ASSERT_PROTOCOL/g) || []).length >= 2
  && /数字断言逐字双向校验/.test(toolDefSrc) && /不得编造/.test(toolDefSrc)
  && /screen_observe 的视觉断言协议/.test(toolDefSrc)
  && /视觉断言通道提示/.test(toolDefSrc))

// I. 快照新鲜度语义（PLAN-snapshot-freshness：失效原因三分类 + supersession + 干预哨兵）
const snapMod = await import(libUrl('snapshot.js'))
const setSnapI = (id) => snapMod.setSnapshot({
  at: Date.now(), ttlMs: 60000, pid: 1, windowId: 2, appName: 'A', snapshotId: id, entries: new Map(),
})
let expiredMsg = ''
// 过期场景：手工构造过期快照
snapMod.setSnapshot({ at: Date.now() - 61000, ttlMs: 60000, pid: 1, windowId: 2, appName: 'A', snapshotId: 's000000aa', entries: new Map([[1, { token: 't1' }]]) })
try { snapMod.resolveToken(1, 60000) } catch (e) { expiredMsg = e.message }
check('I1: 过期错误含 [snapshot_expired] + 快照 id + 指引',
  /\[snapshot_expired\]/.test(expiredMsg) && /s000000aa/.test(expiredMsg) && /screen_observe/.test(expiredMsg))

setSnapI('s000000ab')
snapMod.markConsumed('type_text')
check('I2: note 档同快照连击出一致性注记', /快照一致性提示/.test(snapMod.freshnessGate({ supersession: 'note' }).note))
let consumedMsg = ''
try { snapMod.freshnessGate({ supersession: 'enforce' }) } catch (e) { consumedMsg = e.message }
check('I3: enforce 档同快照连击拒绝 [snapshot_consumed]', /\[snapshot_consumed\]/.test(consumedMsg))
check('I4: off 档零注记零拒绝', snapMod.freshnessGate({ supersession: 'off' }).note === '')
snapMod.markSuspect('click')
check('I5: 可疑注记含干预可能（note 档）',
  /不可验证/.test(snapMod.freshnessGate({ supersession: 'note' }).note) && /干预/.test(snapMod.freshnessGate({ supersession: 'note' }).note))
setSnapI('s000000ac')
check('I6: 新快照清空消费/可疑', snapMod.freshnessGate({ supersession: 'note' }).note === '' && !snapMod.isConsumed())
let mismatchMsg = ''
try { snapMod.validateSnapshotId('s000000zz') } catch (e) { mismatchMsg = e.message }
check('I7: snapshot_id 不匹配拒绝 [snapshot_mismatch]', /\[snapshot_mismatch\]/.test(mismatchMsg) && /s000000ac/.test(mismatchMsg))
let idOk = true
try { snapMod.validateSnapshotId('s000000ac'); snapMod.validateSnapshotId(undefined) } catch { idOk = false }
check('I8: snapshot_id 匹配/未提供照常', idOk)

// I9: 执行侧接线（快照基线校验 + 单一消费出口 + observe 输出）
// 计数基线（2026-09-17 P1-6 统一回执后）：动作入口 3 处 validateSnapshotId（click/double/right 共用
// humanAction）、5 处 freshnessGate；"判拒绝 + 标消费"收敛到 receipt.js 的 settleAction（4 处调用），
// key 的 UIA 加速器超时特例单独走 refusalReceipt。
const actionsSrc = readFileSync(join(root, 'lib', 'actions.js'), 'utf8')
const observeSrc = readFileSync(join(root, 'lib', 'observe.js'), 'utf8')
const receiptSrc = readFileSync(join(root, 'lib', 'receipt.js'), 'utf8')
check('I9: 执行侧接线（validate/gate 入口 + settleAction 单一消费出口 + observe.snapshotId）',
  (actionsSrc.match(/validateSnapshotId\(args\.snapshot_id\)/g) || []).length >= 3
  && (actionsSrc.match(/freshnessGate\(cfg\)/g) || []).length >= 4
  && (actionsSrc.match(/settleAction\(/g) || []).length >= 4
  && /markConsumed\(tool\)/.test(receiptSrc)
  && /markSuspect\(tool\)/.test(receiptSrc)
  && /xamlKeyGuidance\(args\.key/.test(actionsSrc)
  && /snapshotId: logicalSnapshotId \?\? state\.snapshot_id/.test(observeSrc))

process.exit(failures > 0 ? 1 : 0)
