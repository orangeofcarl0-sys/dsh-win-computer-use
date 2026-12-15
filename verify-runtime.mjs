/**
 * 运行时验证脚本（隔离）：加载 dsh-win-computer-use 插件，捕获其真实注册的工具定义，
 * 直接执行 execute + render，用真实 cua-driver 引擎（后台 daemon）+ attachments/llm 桩，
 * 验证：dispatcher 可见面、catalog、ax 观察、native 直读（图片块 + attachments 落盘）、native 拒绝
 * （text-only route）、screen_zoom 经 dispatcher 图片透传、vision 优雅降级、坐标语义标记。
 *
 * 运行：node verify-runtime.mjs
 */
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createRequire } from 'node:module'
import { stopDefaultTransport } from './lib/driver/transport.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)
// Windows 上动态 import 必须用 file:// URL（绝对路径 F:\... 会被 ESM 加载器拒绝）
const { cuaCall } = await import(pathToFileURL(join(__dirname, 'lib/cua.js')).href)
const plugin = (await import(pathToFileURL(join(__dirname, 'index.js')).href)).default

// 不使用过期的硬编码 PID/window_id：每次运行从 cua-driver 发现一个真实可见窗口。
// 不能只取“第一个可见窗口”：Win11 Command Palette / 输入法 / 桌面 shell 可能是
// 自绘/非 UIA 表面，AX 树为 0 元素（2026-11-19 CmdPal：1s 0 节点，5s ax_tree_empty）。
// 这类窗口用于 native/vision 可以，但不能验证“AX 文本 @ 坐标 == 结构化 elements”。
const SHELL_SURFACES = /^(Microsoft\.CmdPal\.UI(?:\.exe)?|TextInputHost(?:\.exe)?|PowerToys\.QuickAccess(?:\.exe)?|StartMenuExperienceHost(?:\.exe)?|SearchHost(?:\.exe)?|ShellExperienceHost(?:\.exe)?|ApplicationFrameHost(?:\.exe)?|CursorUIViewService|Windows Shell Experience Host)$/i
const liveWindowList = await cuaCall('list_windows', { on_screen_only: true })
const candidates = (liveWindowList.windows || []).filter((w) =>
  // 排除驱动自身与系统 shell 窗口：cua-driver 会拒绝观察自己的窗口
  // （原正则只匹 "cua-driver"，实际进程名是 "cua-driver.exe" → 选中后必降级，造成假失败）
  // 同时跳过 0×0 的 shell 弹窗：实测 explorer 的"主机弹出窗口"会被列出但截图 0B，造成图像断言假失败。
  w.window_id && w.pid && w.app_name
  && Number(w.bounds?.width) > 0 && Number(w.bounds?.height) > 0
  && !/cua[-_ ]?driver/i.test(w.app_name)
  && !SHELL_SURFACES.test(w.app_name)
)

/** 探测一个窗口是否有可定位的 AX 元素；只读，不建立插件快照。 */
async function probeAxWindow(w) {
  try {
    const st = await cuaCall('get_window_state', {
      pid: w.pid, window_id: w.window_id,
      tree_format: 'elements', max_elements: 50, timeout_ms: 2000,
    })
    const elements = Array.isArray(st.elements) ? st.elements : []
    const hasFrame = elements.some((e) => e.frame || e.bounds || Number.isFinite(e.x) || Number.isFinite(e.y))
    return { ok: elements.length > 0 && hasFrame, count: elements.length, hasFrame, reason: st.degraded_reason || '' }
  } catch (err) {
    return { ok: false, count: 0, hasFrame: false, reason: String(err.message || err) }
  }
}

let testWindow = null
for (const w of candidates.slice(0, 8)) {
  const p = await probeAxWindow(w)
  console.log(`候选窗口: ${w.app_name} pid=${w.pid} window_id=${w.window_id} elements=${p.count} frame=${p.hasFrame}${p.reason ? ' reason=' + String(p.reason).slice(0, 90) : ''}`)
  if (p.ok) { testWindow = w; break }
}
if (!testWindow) {
  console.error('verify-runtime: 没有带可定位 AX 元素的可见窗口；请打开一个普通应用窗口后重试（ENV）')
  process.exit(2)
}
const testWindowArgs = { pid: testWindow.pid, window_id: testWindow.window_id }
// screen_observe 只接受 window/window_id；pid 独立参数会被参数守卫拒绝。
const observeArgs = { window: String(testWindow.pid), window_id: testWindow.window_id }
console.log(`测试窗口: ${testWindow.app_name} pid=${testWindow.pid} window_id=${testWindow.window_id}`)

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ' — ' + detail : ''}`)
}

// 验证环境禁用外网：GLM 兜底 fetch 立即失败（不走真实网络）
globalThis.fetch = () => Promise.reject(new Error('network disabled in verify-runtime'))

// ── stub services ────────────────────────────────────────────────
const attachmentRoot = mkdtempSync(join(tmpdir(), 'cu-att-'))
const savedImages = []
const stubAttachments = {
  imageLimits: {
    maxImageBytes: 5 * 1024 * 1024,
    maxImagePixels: 40_000_000,
    maxImagesPerMessage: 20,
    maxMessageImageBytes: 100 * 1024 * 1024,
    mediaTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  },
  async saveImage(input) {
    const ref = {
      attachmentId: `sha256:${'v'.repeat(64)}`,
      mediaType: input.mediaType,
      bytes: input.data.byteLength,
      width: 1,
      height: 1,
      name: input.name,
    }
    savedImages.push({ ref, bytes: input.data })
    return ref
  },
  async validateImage() {},
  async readImage(ref) { return { ref, data: new Uint8Array([1, 2, 3]) } },
}

function makeLlm({ visionModelCapable }) {
  return {
    async resolveModelInfo(provider, model) {
      return {
        provider,
        id: model,
        inputModalities: visionModelCapable && (model?.includes('vision') || model?.includes('exp'))
          ? ['text', 'image']
          : ['text'],
      }
    },
    async * stream() {
      // 没有真实 key：观察者流直接失败（触发降级链）
      throw new Error('MISSING_CREDENTIAL: no DEEPSEEK_API_KEY (stub)')
    },
  }
}

const services = {
  attachments: stubAttachments,
  llmImage: makeLlm({ visionModelCapable: true }),
  llmText: makeLlm({ visionModelCapable: false }),
  approval: { async request() { return 'allowed-once' } },
}

// ── ctx：只承载插件需要的最小面，注册被捕获 ────────────────────────
const registered = new Map()
const ctx = {
  get: (name) => services[name],
  logger: { info: () => {}, error: () => {} },
  tools: {
    register(def) {
      registered.set(def.name, def)
      return () => registered.delete(def.name)
    },
  },
  toolsRuntime: null,
}

const config = {
  ttlMs: 30000,
  maxElements: 100,
  allowedApps: [],
  cursorTheme: '',
  nativeImage: 'auto',
  visionProvider: 'deepseek-official',
  visionModel: 'deepseek-v4-flash-vision-exp',
}
plugin.apply(ctx, config)

// 断言工具注册 + 新能力
// 默认 dispatcher：直接可见 computer_do + screen_observe；其余 21 个经 catalog/action=call 路由。
const EXPECTED_ALWAYS = ['computer_do', 'screen_observe']
const HIDDEN_TOOLS = [
  'screen_zoom', 'computer_click', 'computer_double_click', 'computer_right_click',
  'computer_type', 'computer_set_value', 'computer_key', 'computer_scroll', 'computer_drag', 'computer_wait',
  'app_list', 'app_launch', 'computer_activate', 'computer_verify', 'computer_wait_for', 'computer_clipboard',
  'computer_menu', 'computer_hover', 'computer_stop', 'computer_resume', 'computer_task',
]
const collapsed = [...registered.keys()].sort()
check('dispatcher 可见工具 = computer_do + screen_observe', collapsed.join(',') === EXPECTED_ALWAYS.join(','), collapsed.join(', '))
const surfaceExec = { agent: { id: 'verify-surface' }, signal: new AbortController().signal, get signalSet() { return true } }
const catalog = await registered.get('computer_do').execute({ action: 'catalog' }, surfaceExec)
const catNames = catalog.tools || []
const missingTools = HIDDEN_TOOLS.filter((t) => !catNames.includes(t))
check(`dispatcher catalog 覆盖 ${HIDDEN_TOOLS.length} 个隐藏工具`, catalog.ok === true && missingTools.length === 0,
  `catalog ${catNames.length} 个${missingTools.length ? '，缺: ' + missingTools.join(', ') : ''}`)
check('dispatcher 注册面仍只有 2 个', registered.size === 2, `注册 ${registered.size} 个`)
const modeProp = registered.get('screen_observe').parameters?.properties?.mode
check('screen_observe 含 native 模式', registered.has('screen_observe') && modeProp?.enum?.includes('native'), `mode enum: ${modeProp?.enum?.join('/')}`)
check('screen_zoom 在 dispatcher catalog 中', catNames.includes('screen_zoom'), '')

// ── 执行辅助 ─────────────────────────────────────────────────────
function agentWith(provider, model) {
  return {
    options: { provider, model },
    session: { requestHeader: () => ({ config: { provider, model } }) },
  }
}

async function runTool(name, args, agent) {
  const exec = { agent, signal: new AbortController().signal, get signalSet() { return true } }
  const direct = registered.get(name)
  const dispatcher = registered.get('computer_do')
  if (!direct && (!dispatcher || name === 'computer_do')) return { error: `tool ${name} not registered` }
  try {
    const value = direct
      ? await direct.execute(args, exec)
      : await dispatcher.execute({ action: 'call', tool: name, args }, exec)
    return { value }
  } catch (err) {
    return { error: err.message }
  }
}

// 0) 安全护栏回归：无快照时动作直接拒绝（在最前、任何观察之前执行）
{
  services.llm = services.llmText
  const click = await runTool('computer_click', { x: 5, y: 5 }, agentWith('deepseek-official', 'deepseek-v4-flash'))
  check('动作仍要求新鲜快照（无快照拒绝）', click.value?.ok === false && /快照|screen_observe/.test(click.value?.result ?? click.error ?? ''), (click.value?.result ?? click.error ?? '').slice(0, 100))
}

// 1) ax 观察（真实引擎）
{
  services.llm = services.llmText
  const r = await runTool('screen_observe', { ...observeArgs }, agentWith('deepseek-official', 'deepseek-v4-flash'))
  if (r.error) { check('screen_observe(ax) 真实引擎', false, r.error); }
  else {
    const ok = r.value?.ok === true && typeof r.value?.result === 'string' && r.value.result.length > 20
    check('screen_observe(ax) 真实引擎', ok, (r.value?.result ?? '').split('\n')[0]?.slice(0, 110))
    // 文本行 @ 坐标必须与结构化 elements 同空间（2026-11-14 t01 打偏的根因回归）
    const elements = r.value?.elements || []
    const m = String(r.value?.result ?? '').match(/\[(\d+)\][^\n]*@\((-?\d+),(-?\d+)\)/)
    const el = m ? elements.find((e) => e.index === Number(m[1])) : null
    check('观察文本 @ 坐标 == 结构化 elements 坐标',
      elements.length > 0 && Boolean(m && el && el.x === Number(m[2]) && el.y === Number(m[3])),
      elements.length === 0
        ? 'ENV: selected window returned no AX elements'
        : (m ? `text=(${m[2]},${m[3]}) element=(${el?.x},${el?.y})` : 'no @(x,y) in result'))
  }
}

// 2) native 拒绝：text-only route
{
  services.llm = services.llmText
  const r = await runTool('screen_observe', { mode: 'native', ...observeArgs }, agentWith('deepseek-official', 'deepseek-v4-flash'))
  const msg = r.value?.result ?? r.error ?? ''
  check('native 模式：text-only route 优雅拒绝', r.value?.ok === false && /image|视觉|vision/i.test(msg), msg.slice(0, 140))
}

// 3) native 直读：image-capable route（真实截图 + attachments 落盘 + render 图片块）
{
  services.llm = services.llmImage
  const r = await runTool('screen_observe', { mode: 'native', ...observeArgs }, agentWith('deepseek-official', 'deepseek-v4-flash-vision-exp'))
  const v = r.value
  const ok = v?.ok === true && v?.image && v.image.mediaType === 'image/png' && v.image.bytes > 0
  check('native 直读：图片块 + attachments 落盘', ok, `mode=${v?.mode} ${v?.image?.mediaType} ${v?.image?.bytes}B saved=${savedImages.length}`)
  check('native 文本带当前快照 id', /快照\s*s\w+/.test(v?.result ?? '')
    && /per-Agent 单例/.test(v?.result ?? ''), (v?.result ?? '').split('\n')[2]?.slice(0, 90))
  // render 必须产出图片内容块
  const def = registered.get('screen_observe')
  const blocks = def.output.render({ mode: 'native' }, v)
  const hasImageBlock = Array.isArray(blocks) && blocks.some((b) => b.type === 'image' && b.attachment?.attachmentId)
  check('native render 产出 {type:"image"} 内容块', hasImageBlock, JSON.stringify(blocks.map((b) => b.type)))
  console.log('   result 摘要:', (v?.result ?? '').split('\n').slice(0, 3).join(' | ').slice(0, 220))
}

// 4) screen_zoom（真实引擎区域截图）
{
  services.llm = services.llmImage
  const r = await runTool('screen_zoom', { ...testWindowArgs, x1: 0, y1: 0, x2: 300, y2: 180 }, agentWith('deepseek-official', 'deepseek-v4-flash-vision-exp'))
  const v = r.value
  check('screen_zoom 区域直读', v?.ok === true && v?.image, `${v?.image?.width}x${v?.image?.height} ${v?.image?.mediaType} ${v?.image?.bytes}B`)
  const blocks = registered.get('computer_do').output.render({}, v)
  check('screen_zoom render 图片块', Array.isArray(blocks) && blocks.some((b) => b.type === 'image'))
}

// 5) vision 降级链（观察者/MISSING key → GLM 无 key → 错误文本优雅返回）
{
  services.llm = services.llmImage
  const r = await runTool('screen_observe', { mode: 'vision', ...observeArgs }, agentWith('deepseek-official', 'deepseek-v4-flash'))
  const v = r.value
  const visionPart = (v?.result ?? '').split('── 视觉理解 ──')[1] ?? ''
  check('vision 模式：无 key 不崩溃、观察者降级提示', v?.ok === true && visionPart.length > 0, visionPart.trim().slice(0, 150))
}

// 6) 坐标语义：文字标注 + 结构化字段一致（2026-09-16 实测标定：点击空间 = 窗口矩形相对物理像素）
{
  services.llm = services.llmImage
  // force=true：同窗口同模式此前已观察过（降噪会回极简 stub），这里要的是完整回执
  const r = await runTool('screen_observe', { mode: 'native', ...observeArgs, force: true }, agentWith('deepseek-official', 'deepseek-v4-flash-vision-exp'))
  const res = r.value?.result ?? ''
  check('坐标语义标注 = 窗口截图原图像素', /窗口截图原图像素/.test(res), res.split('\n')[1]?.slice(0, 70))
  check('coordinateSpace 字段 = window-screenshot-px', r.value?.coordinateSpace === 'window-screenshot-px', String(r.value?.coordinateSpace))
  check('screenOrigin 元数据存在（换算基准）', r.value?.screenOrigin === null || typeof r.value?.screenOrigin?.x === 'number',
    JSON.stringify(r.value?.screenOrigin))
}


console.log('\n──────────────────────────────')
const failed = results.filter((r) => !r.ok)
console.log(`结果：${results.length - failed.length}/${results.length} 通过`)
if (failed.length > 0) {
  for (const f of failed) console.log('  FAIL:', f.name)
  stopDefaultTransport('verify-runtime failed')
  process.exit(1)
}
// 持久 MCP 子进程会保持 Node 事件循环；验证脚本显式收尾，避免命令行挂起。
stopDefaultTransport('verify-runtime complete')
process.exit(0)