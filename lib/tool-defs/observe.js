/**
 * tool-defs/observe.js —— 观察组工具定义（screen_observe / screen_zoom）。
 */
import { screenObserve, screenZoom } from '../observe.js'
import { runPopup } from '../visual/popup.js'
import {
  OUT, IMAGE_FIELD, SCREEN_ORIGIN_FIELDS, DESKTOP_FALLBACK_FIELDS, FRAME_META_FIELDS,
  S3_ASSERT_PROTOCOL, renderWithImage,
} from './shared.js'

const OCR_RESULT_FIELDS = {
  oneOf: [
    {
      type: 'object',
      additionalProperties: false,
      properties: {
        status: { type: 'string', description: 'ok / unavailable' },
        source: { type: 'string' },
        code: { type: 'string' },
        error: { type: 'string' },
        truncated: { type: 'boolean' },
        redacted: { type: 'integer', description: '位于密码框/文档区域而被隐藏的 OCR 行数。' },
        lines: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              text: { type: 'string' },
              x: { type: 'integer' }, y: { type: 'integer' },
              w: { type: 'integer' }, h: { type: 'integer' },
            },
          },
        },
      },
    },
    { type: 'null' },
  ],
}

const ANNOTATIONS_FIELD = {
  oneOf: [
    {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          label: { type: 'string' },
          x: { type: 'integer' }, y: { type: 'integer' },
          w: { type: 'integer' }, h: { type: 'integer' },
        },
      },
    },
    { type: 'null' },
  ],
}

/** ── 观察组：screen_observe / screen_zoom / computer_popup ── */
export function observeToolDefs(ctx, cfg, wrap) {
  return [
  {
    name: 'screen_observe',
    // 精简版（PLAN-meta-tool 拍板：折叠态常驻工具必须轻）——prose 190 字符 + 视觉断言协议（协议内容归全局常量）。
    // 成本阶梯等细节靠 mode 参数说明与视觉断言协议承载；输出 schema 不动（dsh 严格校验要求返回字段必须声明）。
    description:
      '观察屏幕：目标窗口的"编号 + 控件 + 坐标"界面树（AX，零视觉成本），文本里的 @(x,y) 与 computer_click 同空间可直接传。' +
      '动作前必须先观察取快照（60s 过期）；同一快照可连续动作，界面没变不必反复观察。' +
      '成本：ax（文本）< screen_zoom 小裁剪 < native 整窗 PNG 直读——native 同时返回 AX 编号，读字+定位可一次完成；' +
      '快照按 Agent 隔离（per-Agent 单例）：同一 Agent 内任意新观察（含其它窗口、ax→native）都会替换 id，旧 snapshot_id 失效；不要同轮先 ax 再 native。' +
      '标准 Win32 模态对话框（#32770）在 UIA 树为空时返回 native-dialog 模式的原生按钮；这些按钮用 computer_click(element=编号) 点击，走 BM_CLICK（异步/未验证），只支持单次左键。' + S3_ASSERT_PROTOCOL,
    parameters: {
      window: { type: 'string', description: '目标窗口：pid 或标题子串；window_id 用独立的 window_id 参数。' },
      window_id: { type: 'integer', description: '目标窗口 id（精确匹配；多窗口同 pid 时优先用它，避免选错辅助窗口）。' },
      mode: {
        type: 'string',
        enum: ['ax', 'vision', 'native'],
        description: 'ax（默认，纯文本）/ vision（观察者描述）/ native（截图直读）；树不可解析时自动降级 native→vision→ax。',
      },
      query: { type: 'string', description: '只读过滤视图：按控件标签过滤界面树，不建立动作快照，并清除旧动作快照；动作前请不带 query 重新观察。' },
      maxElements: { type: 'integer', description: '最多返回的编号元素数（默认 120）。' },
      diff: {
        oneOf: [
          { type: 'string', enum: ['summary', 'full'] },
          { type: 'boolean' },
        ],
        description: '自上次观察的变化形态：summary（默认，一行摘要）/ full（附加变化元素行）/ false（关闭差分但仍更新基线）。',
      },
      force: { type: 'boolean', description: '强制完整界面树（界面未变时默认只回极简回执以省上下文）；只跳过降噪，不取消 query；需要全量快照时不要传 query。' },
      force_image: { type: 'boolean', description: '可选：imageDedup=auto 时强制重新附当前截图（默认 false，同帧跳过重复附件并返回 imageSkipped）。' },
      detail: { type: 'string', enum: ['default', 'compact', 'outline', 'summary'], description: '可选：详情级别（默认 default 保持现有完整输出）；compact/outline 用简短文本行；summary 仅保留有标签/值的元素。' },
      depth: { type: 'integer', description: '可选：只返回 depth ≤ 该值的元素（0-16；插件侧过滤，保留驱动原始编号）。' },
      max_nodes: { type: 'integer', description: '可选：最多返回 1-500 个元素（插件侧截断，保留原始编号；截断后快照只含展示元素）。' },
      frame_info: { type: 'boolean', description: '可选：附加只读 DWM 扩展外框诊断（windowRect/extendedFrameBounds/inset/source）；默认 false 不 spawn helper。' },
      ocr: { type: 'boolean', description: '可选：对窗口截图做 WinRT OCR（需 visualEnhance="auto"；默认仅在 UIA 树稀疏(<5 可操作元素)/降级时自动补，ocr:false 关闭自动）。OCR 仅观察补充，不建立元素编号、不用于自动输入；密码框/文档区域内的 OCR 行自动隐藏。' },
      annotate: { type: 'boolean', description: '可选：SoM 标注（需 visualEnhance="auto" 且当前模型支持图片输入）：在截图上绘制当前元素红框+编号并返回标注图与图例；默认 false。快照 entries 与坐标空间不变。' },
    },
    output: { ...OUT({
      ...DESKTOP_FALLBACK_FIELDS,
      ...FRAME_META_FIELDS,
      frameInfo: {
        oneOf: [
          {
            type: 'object',
            additionalProperties: true,
            properties: {
              ok: { type: 'boolean' },
              source: { type: 'string' },
              windowRect: { type: 'object', additionalProperties: true },
              extendedFrameBounds: { type: 'object', additionalProperties: true },
              inset: { type: 'object', additionalProperties: true },
              error: { type: 'string' },
              code: { type: 'string' },
            },
          },
          { type: 'null' },
        ],
      },
      totalElementCount: { type: 'integer' },
      shownElementCount: { type: 'integer' },
      truncated: { type: 'boolean' },
      observeDetail: { type: 'string' },
      ocr: OCR_RESULT_FIELDS,
      annotations: ANNOTATIONS_FIELD,
      screenshotFile: { oneOf: [{ type: 'string' }, { type: 'null' }] },
      snapshotId: { oneOf: [{ type: 'string' }, { type: 'null' }], description: '本次观察的快照 id（动作可携带 snapshot_id 声明证据基线）。' },
      changedSinceLast: {
        oneOf: [{ type: 'boolean' }, { type: 'null' }],
        description: '自上次观察同一窗口以来内容是否变化；null = 首次观察（无基线）。',
      },
      changes: {
        oneOf: [
          {
            type: 'object',
            additionalProperties: false,
            properties: {
              changed: { type: 'boolean' },
              titleChanged: { type: 'boolean' },
              added: { type: 'integer' },
              removed: { type: 'integer' },
              changedCount: { type: 'integer' },
              summary: { type: 'string' },
              lines: { type: 'array', items: { type: 'string' } },
              truncated: { type: 'boolean' },
            },
          },
          { type: 'null' },
        ],
        description: '状态差分摘要（标题/输入值/状态栏/元素增删）；用于确认上一步动作是否生效。diff=full 时 lines 带变化元素行。',
      },
      ...SCREEN_ORIGIN_FIELDS,
      ...IMAGE_FIELD,
    }), render: renderWithImage },
    execute: wrap('screen_observe', (args, cfg2, exec) => screenObserve(ctx, args, cfg2, exec)),
  },

  {
    name: 'screen_zoom',
    description:
      '区域截图直读：把窗口某块区域（宽 ≤500px）裁成 JPEG 交给模型看图（~200 tok，远低于整窗 PNG）。' +
      '用法：①放大细看（小字/图标/图表）；②定位：图内坐标直接作为 computer_click(x=,y=, from_zoom=true)，由驱动换算回窗口截图坐标。' +
      '驱动会自动加约 20% padding 并可能缩放，所以不要用 crop 自己算比例；screenOrigin 只用于屏幕绝对坐标，点击时不要再加。' +
      '若目标不在前台/可能被遮挡，zoom 图可能混入其他窗口像素；先 computer_activate 或改用 native observe。' +
      '实证：整窗裸定位误差 median>300px 不可依赖，目标主导的小裁剪误差 13-80px——务必让目标占画面主导。' +
      '视觉断言通道提示：本工具是有损 JPEG，小字号数字常不可读（不可读即如实报 unknown）；读文字请用 screen_observe native（无损 PNG）。'
      + '只接受 x1/y1/x2/y2（示例：{window_id,x1:0,y1:0,x2:400,y2:300}）；x2-x1 ≤500。'
      + S3_ASSERT_PROTOCOL,
    parameters: {
      pid: { type: 'integer', description: '可选：目标窗口所属进程 pid（screen_observe 输出）；缺省按 window_id 解析。' },
      window_id: { type: 'integer', required: true, description: '目标窗口 id（screen_observe 或 app_list 输出）。' },
      x1: { type: 'integer', description: '可选：区域左边界（整窗截图像素），默认 0。' },
      y1: { type: 'integer', description: '可选：区域上边界，默认 0。' },
      x2: { type: 'integer', description: '可选：区域右边界，默认窗口截图宽；x2-x1 必须 ≤500。' },
      y2: { type: 'integer', description: '可选：区域下边界，默认窗口截图高。' },
      force_image: { type: 'boolean', description: '可选：imageDedup=auto 时强制重新附当前截图。' },
    },
    output: { ...OUT({
      ...FRAME_META_FIELDS,
      crop: {
        type: 'object',
        additionalProperties: false,
        properties: {
          x: { type: 'integer' }, y: { type: 'integer' },
          w: { type: 'integer' }, h: { type: 'integer' },
        },
        description: '本次请求的整窗截图区域（信息用途；返回图含驱动 padding，真实映射由 from_zoom 完成）。',
      },
      fromZoom: {
        type: 'boolean',
        description: 'true = 本图坐标必须用 computer_click/drag(..., from_zoom=true)；false = 整窗回退图，坐标就是窗口截图坐标。',
      },
      ...SCREEN_ORIGIN_FIELDS,
      // 降级路径（窗口级观测被拒 → desktopFallback）会回本组字段，schema 必须容纳
      ...DESKTOP_FALLBACK_FIELDS,
      ...IMAGE_FIELD,
    }), render: renderWithImage },
    execute: wrap('screen_zoom', (args, cfg2, exec) => screenZoom(ctx, args, cfg2, exec)),
  },

  {
    name: 'computer_popup',
    description:
      '可选只读弹窗观察（隐藏工具；默认关闭，需 visualEnhance:"auto"）：action="list"（默认）枚举目标 pid 的可见顶层窗口（hwnd/pid/title/className/owner/rect/actionable）；' +
      'action="capture" 截取指定 hwnd 的 PNG（必须属于目标 pid/当前快照 pid 的可见顶层窗口；可 ocr:true 返回 OCR 摘要：状态/行数/截断，不返回原始 OCR 文本）。只读：不点击、不输入、不建立/替换快照。' +
      'actionable=true 的弹窗可被驱动列出：请用 screen_observe(window_id=该 hwnd) 取正常快照后再操作，需要文本时用 screen_observe(..., ocr:true) 获取脱敏后的 OCR；actionable=false 的弹窗仅只读报告，不要直接操作（本工具也不提供点击）。',
    parameters: {
      action: { type: 'string', enum: ['list', 'capture'], description: 'list（默认）=列出弹窗；capture=截取指定 hwnd。' },
      pid: { type: 'integer', description: '目标 pid（list/capture 校验归属；缺省用当前快照 pid）。' },
      exclude_window_id: { type: 'integer', description: 'list：排除的窗口 id（默认当前快照窗口/主窗）。' },
      hwnd: { type: 'integer', description: 'capture：目标弹窗句柄（必须属于目标 pid 的可见顶层窗口）。' },
      window_id: { type: 'integer', description: 'capture：目标弹窗 window_id（同 hwnd）；list：显式排除窗口 id。' },
      ocr: { type: 'boolean', description: '可选：capture 时对弹窗截图做 WinRT OCR（需 visualEnhance="auto"）；只返回 OCR 摘要（状态/行数/截断），不返回原始文本。' },
    },
    output: {
      ...OUT({
        image: IMAGE_FIELD.image,
        popup: { oneOf: [{ type: 'object', additionalProperties: true }, { type: 'null' }] },
        ocr: { oneOf: [{ type: 'object', additionalProperties: true }, { type: 'null' }] },
      }),
      render: renderWithImage,
    },
    execute: wrap('computer_popup', (args, cfg2) => runPopup(args, cfg2, ctx)),
  },
  ]
}

