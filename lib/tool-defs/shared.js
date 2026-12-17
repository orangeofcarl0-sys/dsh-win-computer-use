/**
 * tool-defs/shared.js —— 工具输出/参数 schema 公共常量与渲染辅助。
 */
/** 统一输出 schema：ok + result 文本。 */
export const OUT = (extra = {}) => ({
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      ok: { type: 'boolean', required: true },
      result: { type: 'string', required: true },
      ...extra,
    },
  },
  render: (_args, value) => [{ type: 'text', text: value.result }],
})

/** 图片块输出 schema 段（native 直读工具共用）。 */
export const IMAGE_FIELD = {
  image: {
    type: 'object',
    additionalProperties: false,
    properties: {
      attachmentId: { type: 'string', required: true },
      mediaType: { type: 'string', enum: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'], required: true },
      bytes: { type: 'integer', required: true },
      width: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
      height: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
      name: { type: 'string' },
      sha256: { type: 'string', description: '截图原始字节 SHA-256（只用于去重/排障，不返回图片 base64）。' },
      capturedWidth: { type: 'integer', description: '驱动原始截图宽度。' },
      capturedHeight: { type: 'integer', description: '驱动原始截图高度。' },
      deliveredWidth: { type: 'integer', description: '实际交付附件宽度（可能被宿主缩放）。' },
      deliveredHeight: { type: 'integer', description: '实际交付附件高度。' },
    },
  },
}

/** 观察/zoom 顶层帧元数据（可选，只有计算/跳过时出现）。 */
export const FRAME_META_FIELDS = {
  imageHash: { type: 'string', description: '本次截图字节 SHA-256（不返回 base64）。' },
  imageSkipped: { type: 'boolean', description: 'true = imageDedup=auto 且同 key 上一帧相同，未重复附图片；force_image=true 可强制重发。' },
}

/**
 * 坐标换算基准字段（2026-09-16 实测）：截图 = 窗口 bounds 的 1:1 物理像素裁剪
 * （同窗口 bounds 1906×1166 == screenshot 1906×1166）→ 屏幕原点即 bounds.x/y。
 * 观察类工具对外声明这两项，模型才能把"图内像素"换算成"屏幕物理像素"。
 */
export const SCREEN_ORIGIN_FIELDS = {
  screenOrigin: {
    oneOf: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          x: { type: 'integer' }, y: { type: 'integer' },
          width: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
          height: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
        },
      },
      { type: 'null' },
    ],
    description: '窗口在屏幕上的物理像素原点（= list_windows bounds）；null = 未取到，坐标换算不可用。',
  },
  coordinateSpace: { type: 'string', enum: ['window-screenshot-px', 'screen-physical-px', 'zoom-image-px'], description: '本次观察各坐标所处的空间：window-screenshot-px = 窗口截图坐标（computer_click 输入空间）；screen-physical-px = 屏幕物理坐标（缺少 bounds，不能直接点击）；zoom-image-px = screen_zoom 返回图坐标（点击时传 from_zoom=true，由驱动换算）。' },
}

/**
 * 观测降级形态的公共字段：窗口级观测被拒时 desktopFallback() 返回这一组字段
 * （window/elementCount/mode/elements/visualOnly/driverAccess）。观察类工具的
 * output schema 必须同时声明它们——dsh 0.1.5 起对工具输出做严格校验
 * （additionalProperties:false），未声明的降级回执会被判为非法输出而让整次调用失败
 * （2026-09-16 实测：screen_zoom 降级路径直接报 invalid output）。
 */
export const DESKTOP_FALLBACK_FIELDS = {
  window: {
    oneOf: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          pid: { type: 'integer' }, windowId: { type: 'integer' },
          app: { type: 'string' }, title: { type: 'string' },
          bundleId: { type: 'string' }, launchPath: { type: 'string' },
        },
      },
      { type: 'null' },
    ],
  },
  elementCount: { type: 'integer' },
  mode: { type: 'string' },
  elements: {
    type: 'array',
    items: {
      type: 'object',
      additionalProperties: false,
      properties: {
        index: { type: 'integer' }, role: { type: 'string' },
        label: { type: 'string' },
        value: { type: 'string', description: '输入类控件的当前值（密码/文档正文不外显）。' },
        x: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
        y: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
      },
    },
  },
  visualOnly: { type: 'boolean', description: 'true = 无可用 AX 树或已桌面级降级，仅视觉信息（不可直接用于坐标动作）。' },
  driverAccess: {
    oneOf: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          elevated: { type: 'boolean' },
          integrityLevel: { oneOf: [{ type: 'string' }, { type: 'null' }] },
          uia: { type: 'boolean' },
          postMessage: { type: 'boolean' },
        },
      },
      { type: 'null' },
    ],
  },
}

/**
 * 视觉断言协议（原 S3a；模型侧验证器，PLAN-s3-model-verifier §4）。
 * 依据（A5 实证，2026-09-06）：可读 PNG 证据上数字转述噪声≈0（93 位零错误）；
 * zoom JPEG 对 ~13px 小字不可读（模型 2/2 诚实拒答）；同会话历史回声风险真实。
 */
export const S3_ASSERT_PROTOCOL =
  '视觉断言协议：只以本次调用返回的截图为证据，跨轮读数不得复用。' +
  '文字断言用模糊子串匹配（容忍大小写/空白/标点；同义 UI 词按常见对照，如 返回=后退、确定=OK）。' +
  '数字断言逐字双向校验、不做编辑距离放宽——读不出或对不上时换裁剪或换通道重读一次，两次不一致按 unknown 上报；' +
  '证据不可读时如实报 unknown，不得编造。'

/** render：值含 image 时追加图片块（主模型原生直读）。 */
export function renderWithImage(_args, value) {
  if (!value.image) return [{ type: 'text', text: value.result }]
  return [
    { type: 'text', text: value.result },
    {
      type: 'image',
      attachment: {
        attachmentId: value.image.attachmentId,
        mediaType: value.image.mediaType,
        bytes: value.image.bytes,
        width: value.image.width,
        height: value.image.height,
        ...value.image.name === undefined ? {} : { name: value.image.name },
      },
    },
  ]
}

/** 前后台投递的单次覆盖参数（点击/输入/按键/滚动/拖拽共用）。 */
export const FOREGROUND_PARAM = {
  foreground: {
    type: 'boolean',
    description: '可选：强制前台投递（用后自动恢复原前台；更慢：会移动指针并短暂切换焦点）。仅当后台确认未生效或对话框需要真实焦点时使用，不要默认开启。',
  },
}

/**
 * from_zoom：坐标是否来自最近一次 screen_zoom 返回图。
 * 驱动会按 zoom 的 padding/缩放把图内坐标换算回窗口坐标；插件不再手算 scale。
 * click/double/right 与 drag 都开放；type 没有坐标输入。
 */
export const FROM_ZOOM_PARAM = {
  from_zoom: {
    type: 'boolean',
    description: '可选：坐标是最近一次 screen_zoom 返回图的像素坐标（不是窗口截图坐标）。true 时由驱动换算；click 家族必须与 element 互斥，且 zoom 必须晚于当前观察、同 pid/window。',
  },
}

/**
 * relative：坐标用窗口宽高的 0–999 千分比，而不是截图物理像素。
 * 适合模型只看到缩放预览/无法可靠估像素时；与 from_zoom 互斥。
 */
export const RELATIVE_PARAM = {
  relative: {
    type: 'boolean',
    description: '可选：true = x/y（drag 为四个坐标）是窗口宽高的 0–999 整数千分比；与 from_zoom 互斥。需要当前快照带窗口截图尺寸。',
  },
}

/**
 * modifier：按住修饰键的手势。Windows 上 driver 的 click 家族要求前台 SendInput；
 * 插件在 modifier 非空时自动前台投递并恢复原前台。
 * 注意：0.23.2 的 drag 虽在 schema 声明 modifier，但真机探针显示目标收不到修饰键
 * 状态；带 modifier 的 drag 改走私有 SendInput helper（tools/private-drag.ps1）。
 */
export const MODIFIER_PARAM = {
  modifier: {
    type: 'array',
    items: { type: 'string' },
    description: '可选：按住修饰键（ctrl/shift/alt/win 数组，如 ["ctrl"]）。Windows 修饰键点击必须前台注入；插件会自动前台投递并恢复原前台（即使配置为 background）。',
  },
}

/** drag 私有路径：modifier 与 from_zoom 互斥（私有 helper 不复刻驱动 zoom 映射）。 */
export const DRAG_MODIFIER_PARAM = {
  modifier: {
    type: 'array',
    items: { type: 'string' },
    description: '可选：拖拽期间按住的修饰键（ctrl/shift/alt/win）。驱动支持 dragModifier 时优先原生；旧驱动/显式 dragEngine=private 或 dwell_ms>0 时走私有 SendInput 前台拖拽（原子手势，修饰键持有到 drop，私有路径不支持 from_zoom）；无 modifier 仍走 driver。',
  },
}

/** 统一的坐标/编号参数块（坐标 = 窗口本地截图像素）。 */
export const TARGET_PARAMS = {
  element: {
    type: 'integer',
    description: '元素编号（screen_observe 输出）；与 x/y 二选一，优先。',
  },
  x: {
    type: 'integer',
    description: '截图物理像素 x（与 element 二选一）。',
  },
  y: {
    type: 'integer',
    description: '截图物理像素 y。',
  },
}

/** 显式证据基线（PLAN-snapshot-freshness §3.4）：动作声明它基于哪次观察。 */
export const SNAPSHOT_ID_PARAM = {
  snapshot_id: {
    type: 'string',
    description: '可选：本动作基于的快照 id（observe 的 snapshotId）；不一致则拒（[snapshot_mismatch]）。',
  },
}

/** 动作后可选验证参数（settle_ms / observe_after / expect_effect）。 */
export const POST_ACTION_PARAMS = {
  settle_ms: {
    type: 'integer',
    description: '可选：动作派发后等待 0-2000ms（默认 0）再执行输入回读/observe_after/expect_effect；不产生驱动调用，拒绝/未送达不等待。',
  },
  observe_after: {
    type: 'boolean',
    description: '可选：动作后抓一次无截图窗口状态并返回 post_observe（变化摘要/结构变化清快照）；默认 false。',
  },
  expect_effect: {
    oneOf: [
      { type: 'string' },
      {
        type: 'array',
        items: {
          oneOf: [
            { type: 'string' },
            { type: 'object', additionalProperties: true },
          ],
        },
      },
    ],
    description: '可选：动作后只读验证谓词（同 computer_verify 的 expect，1-8 条 JSON/数组）；返回 verification。unknown/unsatisfied 不算动作成功，不重试动作。',
  },
  verify_region: {
    oneOf: [
      { type: 'string' },
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          x: { type: 'integer' }, y: { type: 'integer' },
          w: { type: 'integer' }, h: { type: 'integer' },
        },
      },
    ],
    description: '可选：区域像素验证（需 visualEnhance="auto"）。"x,y,w,h" 或 {x,y,w,h}（窗口截图像素，相对截图左上）；派发前抓基线、动作后（settle_ms 之后）重抓并比较，返回 pixel_verification（changed/unchanged/undecidable/unavailable）。不可捕获/越界在派发前拒绝，不改变动作成功语义。',
  },
}

export const POST_ACTION_OUTPUT_FIELDS = {
  readback: {
    oneOf: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          status: { type: 'string', description: 'verified / mismatch / unavailable / unchecked' },
          requestedLen: { type: 'integer' },
          actualLen: { type: 'integer' },
          exact: { type: 'boolean' },
          reason: { type: 'string' },
        },
      },
      { type: 'null' },
    ],
  },
  post_observe: {
    oneOf: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          status: { type: 'string', description: 'changed / unchanged / structural / stale / unavailable / skipped' },
          changed: { oneOf: [{ type: 'boolean' }, { type: 'null' }] },
          summary: { type: 'string' },
          structural: { type: 'boolean' },
          cleared: { type: 'boolean' },
          snapshotId: { oneOf: [{ type: 'string' }, { type: 'null' }] },
          staleKind: { type: 'string' },
        },
      },
      { type: 'null' },
    ],
  },
  verification: {
    oneOf: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          status: { type: 'string', description: 'satisfied / unsatisfied / unknown / unavailable' },
          stable: { type: 'boolean' },
          results: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                index: { type: 'integer' },
                status: { type: 'string' },
                unknownReason: { oneOf: [{ type: 'string' }, { type: 'null' }] },
                expect: { type: 'string' },
                observed: { oneOf: [{ type: 'string' }, { type: 'null' }] },
              },
            },
          },
        },
      },
      { type: 'null' },
    ],
  },
  pixel_verification: {
    oneOf: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          status: { type: 'string', description: 'changed / unchanged / undecidable / unavailable' },
          reason: { type: 'string' },
          code: { type: 'string' },
          error: { type: 'string' },
          changedPixels: { type: 'integer' },
          totalPixels: { type: 'integer' },
          ratio: { type: 'number' },
          bounds: {
            oneOf: [
              {
                type: 'object',
                additionalProperties: false,
                properties: {
                  x: { type: 'integer' }, y: { type: 'integer' },
                  w: { type: 'integer' }, h: { type: 'integer' },
                },
              },
              { type: 'null' },
            ],
          },
          maxDelta: { type: 'number' },
          channelTolerance: { type: 'number' },
          changedAt: { type: 'number' },
          noiseAt: { type: 'number' },
        },
      },
      { type: 'null' },
    ],
  },
}

export const VERIFY_RESULT = {
  status: { type: 'string', description: 'satisfied / unsatisfied / unknown / unavailable（unknown/unavailable = 无法证明，不是失败也不是成功）' },
  stable: { type: 'boolean' },
  results: {
    type: 'array',
    items: {
      type: 'object',
      additionalProperties: false,
      properties: {
        index: { type: 'integer' },
        status: { type: 'string' },
        unknownReason: { oneOf: [{ type: 'string' }, { type: 'null' }] },
        expect: { type: 'string' },
        observed: { oneOf: [{ type: 'string' }, { type: 'null' }] },
      },
    },
  },
  visual: {
    oneOf: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          status: { type: 'string', description: 'satisfied / unsatisfied / unknown / unavailable' },
          code: { type: 'string' },
          results: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: true,
              properties: {
                index: { type: 'integer' },
                type: { type: 'string' },
                status: { type: 'string' },
                code: { type: 'string' },
                detail: { type: 'string' },
              },
            },
          },
        },
      },
      { type: 'null' },
    ],
  },
}

export const VERIFY_PARAMS = {
  pid: { type: 'integer', description: '目标进程 pid（screen_observe 输出）；visual_expect 未给 pid 时用当前快照 pid。' },
  window_id: { type: 'integer', required: true, description: '目标窗口 id。' },
  expect: {
    type: 'string',
    description: '谓词数组 JSON（1-8 条，AND）。元素谓词：{"element":{"selector":{"role":"按钮","label_contains":"确定"},"exists":true}}（exists 仅接受 true；缺失返回 unknown）或 {"element":{"selector":{…},"enabled":true,"selected":null,"value_equals":null}}；窗口谓词：{"window":{"exists":true,"bounds":{"x":0,"y":0,"width":100,"height":50,"tolerance_px":10}}}。与 visual_expect 至少提供一个。',
  },
  visual_expect: {
    oneOf: [
      { type: 'string' },
      { type: 'array', items: { type: 'object', additionalProperties: true } },
    ],
    description: '可选：视觉验证谓词（需 visualEnhance="auto"；1-8 条，与 expect 至少提供一个）。支持 {"type":"text_contains","text":"…","case_sensitive":false}、{"type":"text_absent","text":"…"}（WinRT OCR 当前窗口截图）、{"type":"region_changed","region":"x,y,w,h","changed_at":0.002,"noise_at":0.0002,"channel_tolerance":8,"min_pixels":16}（首次调用抓基线返回 unknown，后续比较）。结果在 visual 字段；unknown/unavailable 不算成功。',
  },
}

