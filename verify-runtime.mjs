/**
 * 运行时验证脚本（隔离）：加载 dsh-win-computer-use 插件，捕获其真实注册的工具定义，
 * 直接执行 execute + render，用真实 cua-driver 引擎（后台 daemon）+ attachments/llm 桩，
 * 验证：dispatcher 可见面、catalog、ax 观察、native 直读（图片块 + attachments 落盘）、native 拒绝
 * （text-only route）、screen_zoom 经 dispatcher 图片透传、vision 优雅降级、坐标语义标记。
 *
 * 运行：node verify-runtime.mjs
 * 也可由 evals/release-live.mjs 导入 runVerifyRuntime({ window, plugin, services, registered, ctx, cuaCall })
 * 复用同一 fixture/插件实例；不依赖 evals/（本文件随 npm 包发布）。
 */
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { stopPersistentHelpers } from './lib/lifecycle.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const SELF_PATH = fileURLToPath(import.meta.url)
const invokedPath = process.argv[1] ? resolve(process.argv[1]) : ''
const IS_MAIN = Boolean(invokedPath) && invokedPath.toLowerCase() === SELF_PATH.toLowerCase()

const SHELL_SURFACES = /^(Microsoft\.CmdPal\.UI(?:\.exe)?|TextInputHost(?:\.exe)?|PowerToys\.QuickAccess(?:\.exe)?|StartMenuExperienceHost(?:\.exe)?|SearchHost(?:\.exe)?|ShellExperienceHost(?:\.exe)?|ApplicationFrameHost(?:\.exe)?|CursorUIViewService|Windows Shell Experience Host)$/i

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

/** 创建 verify-runtime 所需的 stub services（也供 release-live 复用）。 */
export function createRuntimeServices() {
  const attachmentRoot = mkdtempSync(join(tmpdir(), 'cu-release-att-'))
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
        attachmentId: `sha256:${String(savedImages.length).padStart(64, 'v')}`,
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
  const llmImage = makeLlm({ visionModelCapable: true })
  const llmText = makeLlm({ visionModelCapable: false })
  return {
    services: {
      attachments: stubAttachments,
      llmImage,
      llmText,
      llm: llmImage,
      approval: { async request() { return 'allowed-once' } },
    },
    savedImages,
    attachmentRoot,
  }
}

/** 探测一个窗口是否有可定位的 AX 元素；只读，不建立插件快照。 */
async function probeAxWindow(cuaCall, w) {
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

async function discoverWindow(cuaCall, log) {
  const liveWindowList = await cuaCall('list_windows', { on_screen_only: true })
  const candidates = (liveWindowList.windows || []).filter((w) =>
    w.window_id && w.pid && w.app_name
    && Number(w.bounds?.width) > 0 && Number(w.bounds?.height) > 0
    && !/cua[-_ ]?driver/i.test(w.app_name)
    && !SHELL_SURFACES.test(w.app_name)
  )
  for (const w of candidates.slice(0, 8)) {
    const p = await probeAxWindow(cuaCall, w)
    log(`候选窗口: ${w.app_name} pid=${w.pid} window_id=${w.window_id} elements=${p.count} frame=${p.hasFrame}${p.reason ? ' reason=' + String(p.reason).slice(0, 90) : ''}`)
    if (p.ok) return w
  }
  return null
}

/**
 * 运行 verify-runtime 的 18 项断言。
 * @param {object} [opts]
 * @param {object} [opts.window] 已发现的窗口（聚合 runner 传入自有 fixture 窗口）
 * @param {object} [opts.plugin] 已加载插件（共享时传入）
 * @param {object} [opts.services] createRuntimeServices() 的 services
 * @param {Map} [opts.registered] 插件 ctx.tools.register 捕获的可见工具
 * @param {object} [opts.ctx] 插件 ctx
 * @param {Function} [opts.cuaCall] 驱动调用函数
 * @param {Function} [opts.onCheck] 自定义断言记录器；缺省打印
 * @param {Function} [opts.log] 自定义日志
 */
export async function runVerifyRuntime(opts = {}) {
  const log = opts.log || ((...args) => console.log(...args))
  const results = []
  const check = (name, ok, detail = '') => {
    const row = { name, ok: Boolean(ok), detail: String(detail ?? '') }
    results.push(row)
    if (typeof opts.onCheck === 'function') opts.onCheck(row)
    else log(`${row.ok ? '✅' : '❌'} ${name}${row.detail ? ' — ' + row.detail : ''}`)
  }
  let cuaCall = opts.cuaCall
  let plugin = opts.plugin
  let services = opts.services
  let registered = opts.registered
  let ctx = opts.ctx
  let testWindow = opts.window
  let ownAttachmentRoot = null
  let ownPlugin = false
  const prevFetch = globalThis.fetch
  try {
    if (!cuaCall || !plugin || !services || !registered || !ctx) {
      if (!cuaCall) cuaCall = (await import(pathToFileURL(join(__dirname, 'lib/cua.js')).href)).cuaCall
      plugin = (await import(pathToFileURL(join(__dirname, 'index.js')).href)).default
      const created = createRuntimeServices()
      services = created.services
      ownAttachmentRoot = created.attachmentRoot
      registered = new Map()
      ctx = {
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
      plugin.apply(ctx, {
        ttlMs: 30000,
        maxElements: 100,
        allowedApps: [],
        cursorTheme: '',
        nativeImage: 'auto',
        visionProvider: 'deepseek-official',
        visionModel: 'deepseek-v4-flash-vision-exp',
      })
      ownPlugin = true
    }
    if (!testWindow) {
      testWindow = await discoverWindow(cuaCall, log)
      if (!testWindow) {
        return { ok: false, env: true, results, error: 'verify-runtime: 没有带可定位 AX 元素的可见窗口；请打开一个普通应用窗口后重试（ENV）' }
      }
    }
    const testWindowArgs = { pid: testWindow.pid, window_id: testWindow.window_id }
    const observeArgs = { window: String(testWindow.pid), window_id: testWindow.window_id }
    if (!opts.ctx) log(`测试窗口: ${testWindow.app_name} pid=${testWindow.pid} window_id=${testWindow.window_id}`)

    // 验证环境禁用外网：GLM 兜底 fetch 立即失败（不走真实网络）
    globalThis.fetch = () => Promise.reject(new Error('network disabled in verify-runtime'))

    // ── 断言工具注册 + 新能力 ─────────────────────────────────────
    // 默认 dispatcher：直接可见 computer_do + screen_observe；其余经 catalog/action=call 路由。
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
      check('native 直读：图片块 + attachments 落盘', ok, `mode=${v?.mode} ${v?.image?.mediaType} ${v?.image?.bytes}B saved=${services.attachments?.saved?.length ?? 'n/a'}`)
      check('native 文本带当前快照 id', /快照\s*s\w+/.test(v?.result ?? '')
        && /per-Agent 单例/.test(v?.result ?? ''), (v?.result ?? '').split('\n')[2]?.slice(0, 90))
      const def = registered.get('screen_observe')
      const blocks = def.output.render({ mode: 'native' }, v)
      const hasImageBlock = Array.isArray(blocks) && blocks.some((b) => b.type === 'image' && b.attachment?.attachmentId)
      check('native render 产出 {type:"image"} 内容块', hasImageBlock, JSON.stringify(blocks.map((b) => b.type)))
      log('   result 摘要:', (v?.result ?? '').split('\n').slice(0, 3).join(' | ').slice(0, 220))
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

    // 6) 坐标语义：文字标注 + 结构化字段一致
    {
      services.llm = services.llmImage
      const r = await runTool('screen_observe', { mode: 'native', ...observeArgs, force: true }, agentWith('deepseek-official', 'deepseek-v4-flash-vision-exp'))
      const res = r.value?.result ?? ''
      check('坐标语义标注 = 窗口截图原图像素', /窗口截图原图像素/.test(res), res.split('\n')[1]?.slice(0, 70))
      check('coordinateSpace 字段 = window-screenshot-px', r.value?.coordinateSpace === 'window-screenshot-px', String(r.value?.coordinateSpace))
      check('screenOrigin 元数据存在（换算基准）', r.value?.screenOrigin === null || typeof r.value?.screenOrigin?.x === 'number',
        JSON.stringify(r.value?.screenOrigin))
    }
    return { ok: results.every((r) => r.ok), results }
  } catch (err) {
    check('verify-runtime 未捕获异常', false, String(err?.stack || err).slice(0, 400))
    return { ok: false, results, error: String(err?.message || err) }
  } finally {
    globalThis.fetch = prevFetch
    if (ownAttachmentRoot) { try { rmSync(ownAttachmentRoot, { recursive: true, force: true }) } catch {} }
    if (ownPlugin) {
      // 单脚本 CLI 的收尾由 CLI 分支负责；此处不主动停止共享/自有 transport，避免导入方被意外终止。
    }
  }
}

if (IS_MAIN) {
  const r = await runVerifyRuntime({})
  if (r.env) {
    console.error(r.error || 'verify-runtime: ENV')
    process.exit(2)
  }
  console.log('\n──────────────────────────────')
  const failed = r.results.filter((x) => !x.ok)
  console.log(`结果：${r.results.length - failed.length}/${r.results.length} 通过`)
  if (failed.length > 0) {
    for (const f of failed) console.log('  FAIL:', f.name)
    stopPersistentHelpers('verify-runtime failed')
    process.exit(1)
  }
  stopPersistentHelpers('verify-runtime complete')
  process.exit(0)
}
