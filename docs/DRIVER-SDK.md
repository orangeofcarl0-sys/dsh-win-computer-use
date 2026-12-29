# DRIVER-SDK — cua-driver 兼容层与内部规范

> 目的：让插件在用户安装的**不同 cua-driver 版本**上保持同一套内部语义，并记录持久 MCP 传输、请求/响应归一化、能力探测与错误分类的内部规范。
> 读者：维护者、驱动适配者、排障者。
> 状态：当前实现｜最后核对 2026-12-29（实测 0.23.2 → 0.52.13 兼容基线 → 0.87.0 默认基线；中间代表版本 0.53.1/0.70.0/0.77.0/0.85.0/0.86.0 隔离 canary 见 [EVIDENCE](EVIDENCE.md) §102；0.87.0 适配层具备 MCP 串行化、CLI `--socket`、hotkey→press_key、move_cursor→hover、本地流式 PNG 裁剪+from_zoom 1:1 映射、verify_state 本地只读谓词等价（含 `untrusted_source`/可选 `null` 字段语义，[EVIDENCE](EVIDENCE.md) §104）、foreground_changed/background_occluded 归一化、bring_to_front 十六进制 HWND 归一化、type_text 前台预激活；**2026-12-29 起 0.87.0 为默认驱动，默认安装已切换，升默认完整门禁见 [EVIDENCE](EVIDENCE.md) §105；0.52.13 保留为兼容/回退基线**；兼容区间内未逐一真机实测的中间/补丁版本按能力阈值**理论支持**，不宣称逐版实测（[COMPATIBILITY](COMPATIBILITY.md) §1/§8、[EVIDENCE](EVIDENCE.md) §103）；Windows 0.52+ 默认持久 MCP stdio，初始化失败/旧驱动回退 CLI）。
> 相关文档：[COMPATIBILITY](COMPATIBILITY.md) · [WINDOWS](WINDOWS.md) · [ERRORS](ERRORS.md) · [RUNTIME-PIPELINE](RUNTIME-PIPELINE.md) · [ARCHITECTURE](ARCHITECTURE.md) · [EVIDENCE](EVIDENCE.md)。

> **2026-12-17 未发布工作树增量**：`lib/cua.js` 的 `cuaCall`/`cuaDeliver` 在派发前后校验 `sessionGeneration`，跨代返回 `[generation_stale]` 且不提交状态；驱动接口/能力探测/错误分类未变；新增的 DWM/宿主扫描/OCR/像素/弹窗脚本属于插件 helper（非驱动工具），不改变默认驱动请求/坐标空间；`screen_observe` 帧 hash/尺寸元数据与 `imageDedup` 只作用于插件侧附件/截图 flow。

## 1. 分层与原则

```text
index.js / actions / observe / human / ops / keyFallback
        │  只调用 cuaCall / cuaDeliver（不变）
        ▼
lib/cua.js  facade：CUA_BIN / CUA_SESSION / withSession / cuaCall / cuaDeliver
        │            / isBackgroundUnavailable / isForegroundUnavailable
        │            / isUnverified / deliveryFailure / normalizeMcp
        ▼
lib/driver/transport.js     唯一驱动 I/O：Windows 0.52+ 持久 MCP stdio；失败/旧驱动回退 CLI；超时/退出码/JSON/contract 分类
lib/driver/capabilities.js  版本、能力标志、请求映射、自适应学习
lib/driver/normalize.js     响应 → 内部规范形态（保留未知字段）
lib/driver/info.js          进程级 driverInfo 缓存、generation guard 与 status 文本
lib/lifecycle.js            apply/卸载/stop 时停止持久 MCP transport（computer_stop 在 end_session 后调用）
```

原则：

1. **唯一物理入口**：只有 `lib/driver/transport.js` 与驱动通信（Windows 0.52+ 优先 `cua-driver mcp --socket` 持久 stdio；失败回退固定 argv `call`）。新增驱动工具必须走 `cuaCall`，不要绕过兼容层。持久 MCP 与 sidecar 子进程/stdio 在空闲时 unref、启动握手或有调用在途时 ref，确保持久化不阻止 dsh 0.3.0-rc.3+ 宿主自然退出，同时等待响应期间事件循环保持存活（§63）。
2. **请求归一化**：只加版本相关字段（`tree_format`、`session`），不改调用方参数。
3. **响应归一化**：同时接受新旧形态，输出沿用 0.23.2 的字段名，消费者零改动。
4. **不伪造成功**：负向词汇只做分类；未知字段保留，未知回执不升级成 `confirmed`。
5. **不把版本号当唯一真相**：版本用于保守默认值，真实字段支持由响应/错误自适应学习；但仍对已知 schema 事实（如 0.52.13 `hold_ms` 拒绝）显式 fail-closed。

### 1.1 持久 MCP transport（Windows 0.52+ 默认）

Windows 默认通过官方 `cua-driver mcp --socket \\.\pipe\cua-driver` 的 stdio JSON-RPC 调用：

```text
initialize → notifications/initialized → tools/call（可并发多个 id）
```

- 进程：`spawn(CUA_BIN, ['mcp', '--socket', SOCKET], { stdio: ['pipe','pipe','pipe'], windowsHide: true, shell: false })`。
- 请求：每个 `tools/call` 分配唯一 id（`r<seq>`），在 `inflight` 表中按 id 并发配对；单次调用使用 `CUA_CALL_TIMEOUT_MS`（或调用级覆盖）；超时会 reject 当前请求并 kill/reset 子进程，避免半死连接继续复用。
- 初始化：`initialize` 等 id 对应响应成功后发送 `notifications/initialized`；readiness 有独立超时（默认 10s）与启动 token（proc/gen/timer/finish）。ready 前的非 JSON 行立即失败并 reset；ready 后的非 JSON 行忽略而不破坏已建立连接（与 CLI 的严格失败语义不同，MCP 可能夹杂日志）。
- 归一化：`structuredContent` 作为回执值（优先）；没有时解析 `content[type=text]` 文本为 JSON；仍无时保留 content 对象。MCP 的 `content[{type:'image', data, mimeType}]` 会合成为 CLI 形态的 `screenshot_png_b64`/`screenshot_mime_type`，供 `normalize.js` 统一消费。
- 错误：JSON-RPC `error` 与 `tools/call` 的 `isError:true` 都会转成 `DriverCallError`；`error.data` 或 `isError` 文本保留为 `value`，按 `structured` 回执参与上层升级判断；`contract mismatch` / `session ended` 文本按对应 kind 分类。
- 回退：`startChild()` 初始化失败/启动失败/握手超时会设置 `disabled=true`，`rawCall` 自动回退每次固定 argv CLI `call` 并记忆；`CUA_DRIVER_TRANSPORT=cli` 可强制旧路径；`CUA_DRIVER_TRANSPORT=mcp` 可强制 MCP；非 Windows 默认 CLI。
- 生命周期边界：显式 `stop()`/dispose（由 `stopDefaultTransport` 调用）会以启动 token 结算 pending start、清理 readiness timer、generation 保护旧子进程事件、reject inflight 与 pending 请求；因 stop 产生的错误带 `stopped` 标记，`rawCall` **不对它置 disabled 或回退 CLI**；真正的初始化失败/超时仍走 CLI 回退。`mode` getter 反映 `enabled`/`disabled`（`'mcp'` 或 `'cli-fallback'`）；已移除 `__logWarning` 等死调用。
- 会话：MCP 请求与 CLI 共用 `CUA_SESSION`（默认 `dsh-win-computer-use-<pid>`，避免旧固定标签的 MCP transport lease `session_unavailable`）；`get_window_state` 的请求映射注入 `session`。
- 清理集成：`computer_stop` 先经 `cuaCall('end_session', { session: CUA_SESSION })` 收尾，再尽力 `endLocalVerifySession(1000)` 结束 0.87 本地验证独立会话并 `clearPasswordScanCache()`，然后 `stopDriverTransport('computer_stop')` 停止 MCP 子进程；`computer_resume` 调用 `start_session` 触发重连/重建并清密码扫描缓存；`apply` 与卸载 dispose 经 `lib/lifecycle.js` 停止上一轮 transport（dispose 前以 `waitBounded` 有界等待结束主/本地验证会话，总预算约 1.5s、失败不影响卸载；stop 主 end_session 与本地验证会话各自 1000ms 有界等待，超时仍锁存并注记）。版本/状态探测仍走一次性 CLI `runOnce`（只读固定 argv）。

### 1.2 transport 内部接口

| 导出/方法 | 作用 |
|---|---|
| `resolveBin()` | `CUA_DRIVER_BIN` → PATH 扫描 → 常见安装路径 → `cua-driver` 兜底 |
| `callTimeoutMs()` | `CUA_CALL_TIMEOUT_MS`，默认 30000，最小 1000 |
| `createTransport()` | CLI transport：`rawCall(tool,args,callOpts)` 每次 spawn `call`；`runOnce(argv)` 版本/状态探测；超时/非零/非 JSON/结构化拒绝分类 |
| `createMcpTransport()` | MCP transport：`rawCall` 持久调用，失败回退内部 CLI transport；`runOnce` 委托 CLI；`stop()`；`mode` getter；`isRunning()` |
| `defaultTransport` | 模块加载时按 `CUA_DRIVER_TRANSPORT` 与平台选择；`stopDefaultTransport()` 供生命周期清理 |
| `DriverCallError` | 带 `kind/tool/exitCode/stdout/stderr/timeoutMs/contract/value`；MCP 的 `stopped` 额外标记 |

## 2. 内部规范形态

### 2.1 `get_window_state`

```js
{
  window: { title, bounds: { x, y, width, height }, app_name, pid, window_id },
  elements: [{
    element_index, element_token, role, label, name, value,
    frame: { x, y, w, h },              // 屏幕物理像素（或按 frameSpace 校准后）
    screenshot_frame: { x, y, w, h },   // 截图空间（有则保留/换算）
    is_password, enabled, selected, actions, parent_index, depth
  }],
  element_count, total_element_count, snapshot_id,
  screenshot_png_b64, screenshot_width, screenshot_height,
  screenshot_mime_type, screenshot_out_file,
  capture_id, truncated, elements_complete, degraded_reason, frame_space
}
```

- 0.23.2：无 `window`/`window_bounds`；元素只有 `frame`（屏幕像素）。
- 0.52.13：顶层 `window_bounds`/`window_title`/`app_name`；元素仍是 `frame`，没有 `screenshot_frame`；像素动作要求截图上下文。
- 0.53：预期新增 `screenshot_frame`；归一化用 `frame - screenshot_frame` 的中位差值校准坐标空间（`screen` / `screenshot`），再统一成屏幕坐标。
- 0.87.0：实测顶层无 `window`、元素无 `screenshot_frame`（`window_bounds/window_title/app_name/coordinate_frame` 在顶层，`frame` 为桌面坐标，`depth` 语义排除匿名 wrapper）；`normalizeWindowState` 由顶层字段合成 `window`，`normalizeElement` 由 `frame - bounds` 计算截图坐标，`frameSpace` 自动校准为 `screen`。

`frame_space` 为 `screenshot-unmapped` 时表示只有截图坐标、缺少窗口 bounds：`screen_observe` 会明确警告不要用元素 `@(x,y)` 做像素点击，改用 `screen_zoom + from_zoom=true`。`normalizeResponse` 保留未知字段，不把新字段丢给消费者造成静默变化。

### 2.2 `list_windows`

统一为 `{ windows: [...], _legacy_windows? }`；每项含 `window_id/pid/title/app_name/bounds{x,y,width,height}/z_index/is_on_screen/minimized`。接受裸数组、`bounds` 的 `w/h`、`is_minimized`、`app`。

### 2.3 `zoom`

统一 `{ screenshot_png_b64, width, height, mime_type }`；接受 `mime_type|screenshot_mime_type|mime|format`。`screen_zoom` 用归一后的 MIME，不再写死 JPEG。0.86+ 移除 `zoom` 工具：`screenZoom` 先用 `get_window_state(include_accessibility_tree:false, include_screenshot:true[, screenshot_format:"png" 仅 0.87+])` 取整窗 PNG（0.86 不支持 `screenshot_format` 参数），由插件内联纯 Node PNG 流式裁剪（`lib/observe/png.js` `cropPng` 异步 `createInflate` 逐行反滤波，仅保留上一行+裁剪区，不落整图 raw/rows；`node:zlib` only，8-bit 非隔行灰度/RGB/灰度+α/RGBA、行滤波 0–4）按 PNG 实际像素空间裁剪并返回 `fromZoom:true` / `coordinateSpace=zoom-image-px`（无驱动 padding/缩放）；`from_zoom` 坐标由 `mapLocalZoomPoint` 1:1 映射回窗口截图坐标后按普通坐标派发（0.87 `click` 不接受 `from_zoom` 参数）；`noteZoom` 保存基础 `local/windowRect`，要求同 pid/window 且 zoom 不早于当前观察。PNG 不可用/裁剪失败仍回退整窗直读（`fromZoom:false`）。

### 2.4 回执与拒绝

动作工具统一 `normalizeReceipt`：

- `delivery` 字符串 → `{ mode }`；
- `verified:false` 且无 `effect` → `effect:'unverifiable'`；
- 0.87 的 `background_occluded`（`effect:'refused'`，建议 foreground）按 `background_unavailable` 参与 L2 升级（`lib/classify.js`）；
- 0.87 的 `foreground_changed`（`effect:'unverifiable'` + `error` 文案说 click was sent/do not repeat）在 `v087` 归一化时把 `error` 降为 `warning`，保留 unverifiable 而不是误判引擎拒绝；`settleAction` 再将它映射为 `[FOREGROUND_PREEMPTED]`（`ok:false`、`actionSent:true`、`dispatchStatus:'possibly_sent'`、`retry:'reobserve'`、`userPreempted:true`），不自动重试、不恢复旧前台，PTC 映射 `FOREGROUND_PREEMPTED`；
- 0.87 的 `bring_to_front` 把 `previous_fg_hwnd/now_fg_hwnd/target_hwnd` 返回为十六进制字符串（如 `"0x710174c"`）；`normalizeReceipt` 将这类字符串归一为数字 HWND，否则插件恢复原前台时把字符串当 `window_id` 被驱动判越界（`bring_to_front_window_id_out_of_range`），前台动作后原前台未恢复；
- `cuaDeliver` 对 `caps.typeTextPreflight`（0.85+）的 `type_text` 在强制前台/L2 前台重试前先 `bring_to_front` → foreground 输入 → 恢复原前台（`bringToFrontAndRun` preflight）；规避 0.85/0.86/0.87 驱动在目标原本非前台时“激活后立即 SendInput”丢首字符（WPF 实测 0.85/0.86 `BG-OK` → `-OK`、0.87 `G-OK`）；受 `escalationGate` 系统输入策略与 generation 校验约束，0.52/0.53/0.70/0.77 行为不变；
- `v087` 无 `verify_state`：`lib/verifyLocal.js` `verifyStateLocal`（由 `lib/ops.js` `verifyOnce` 调用）在本地对 `element`（selector role/label_contains、exists、enabled、selected、value_equals）与 `window`（exists、bounds/tolerance_px）谓词做只读三态求值：0.87 串行 MCP 下，pid 已知且仅 element 谓词时直接调用 `get_window_state`（省一次 `list_windows`；取树失败/混合 window 谓词/缺少 pid 时回退）——否则 `list_windows({})` 取窗口是否存在/bounds（与 0.52 verify 观察一致）；需要元素或 `include_screenshot` 时用**独立 session** `${CUA_SESSION}-verify` 调 `get_window_state`（`tree_format:"elements"`, `max_elements:2000` 或 capture-only PNG），不替换主 session 的 element token；模块记录该会话是否使用及是否需要在下次验证前 `start_session`（stop/dispose 后重建），`computer_stop`/插件 dispose 会以 `waitBounded` 有界等待（总预算约 1–1.5s）尽力 `end_session` 清理，避免 daemon 会话累积；可选谓词字段 `null` 视同缺省（对齐驱动 Option 反序列化）；文档正文等不可信区域（Document/TextArea）不参与匹配：命中不可信元素，或窗口含不可信区域且无可信匹配 → `unknown(untrusted_source)`（与 0.52 `verify_state` 的 trusted element 语义一致，不把自输入文本当证据），可信元素无匹配 `exists:true` → `unknown(observation_unavailable)`（缺失不可证明），不支持的字段/值 → `unknown(unsupported_predicate)`，非法形状 → `unknown(invalid_predicate)`，enabled/value_equals 不符 → `unsatisfied`，窗口不存在 → `unsatisfied`；`list_windows`/`get_window_state` 异常 → unknown；单次只读采样（不模拟驱动 stable_samples 等待），`include_screenshot` 复用 `verifyOnce` attachments 保存 PNG；角色匹配经 `lib/roles.js` `roleKey`/`roleDisplay` 统一规范（接受规范英文与中文别名；0.52 驱动只接受规范英文，属等价增强）；
- 保留 `previous_fg_hwnd`/`route`/`foreground_restored` 等未知字段。

`engineRefusal` 识别的负向词汇：

| 形态 | 例子 |
|---|---|
| `effect` | `refused` / `rejected` / `suspected_noop` / `failed` / `error` / `denied` |
| `status` | `refused` / `failed` / `denied` / `error` |
| `refusal` | `{ code, message }` |
| 布尔/错误码 | `ok:false`、`success:false`、`supported:false`、`error_code` |
| 投递信号 | `background_unavailable`、`foreground_unavailable`、`delivery_failed`；`escalation.reason:"delivery_failed"` 仅在 `effect:"unverifiable"` 的 advisory 形状下不单独判硬失败（见 [RUNTIME-PIPELINE](RUNTIME-PIPELINE.md) §5.3） |

## 3. 能力标志与检测

| 标志 | 含义 | 0.23.2 | 0.52.13 | 0.53 | 消费点 |
|---|---|---|---|---|---|
| `treeFormat` | 接受 `tree_format:"elements"` | ✅ | ✅（默认 markdown，必须显式） | ✅ | `mapRequest` |
| `flatWindow` | 顶层 `window_bounds/window_title` | ❌ | ✅ | ✅ | 元数据，运行时未消费 |
| `screenshotFrame` | 元素带 `screenshot_frame` | ❌ | ❌ | 预期 | 元数据，运行时未消费 |
| `dragModifier` | 原生 drag modifier | ❌ | ✅ | ✅ | drag 引擎选择 |
| `pointerCapture` | 像素动作需要截图上下文 | ❌ | ✅ | ✅ | 像素动作预检 |
| `captureOnly` | `get_window_state(include_accessibility_tree:false)` 只截图、不替换 token | ❌ | ✅ | ✅ | capture 读形态 |
| `moveCursorScreen` | `move_cursor` window scope 用屏幕坐标 | ❌ | ✅ | ✅ | hover/滑行坐标 |
| `frameSpace` | `screen` / `screenshot` / `null` | `screen` | `screen` | 首次响应校准 | `normalizeElement` |
| `clickHold` | click 接受 `hold_ms` | ❌（已知版本 false） | ❌（schema 拒绝） | 预期 | `hold_ms` 选项诊断 |
| `zoomMime` | zoom 返回 MIME 归一 | ✅ | ✅ | ✅ | 元数据，运行时未消费 |

中间版本行为标志（按版本推断，实际消费点）：

- `>=0.79.0`：`serializeMcp=true`（0.79 live transport 对并发 `tools/call` 返回 `A call is in progress. No actions queued.`；0.77/0.78 无此门禁，0.85.0 未串行实测 6/12 失败、串行后 12/12）。
- `>=0.85.0`：`typeTextPreflight=true`（前台 `type_text` 激活后立即 SendInput 会丢首字符；0.85/0.86 WPF 实测 `BG-OK` → `-OK`，预激活后 3/3；0.84 及以前不启用）。
- `>=0.86.0`：工具面整合 `hotkeyTool/moveCursorTool/zoomTool/cursorThemeTool=false`、`moveCursorScreen=false`；0.86 无 `hover`、无 `screenshot_format`，但 `verify_state` 仍在（`verifyStateTool=true`）；`hotkey` 映射为 `press_key({key,modifiers})`（0.86 press_key 已支持 modifiers）；`screen_zoom` 走本地裁剪且不传 `screenshot_format`；`computer_hover` 返回 `[hover_unavailable]`；apply 跳过 `set_agent_cursor_theme`。
- `>=0.87.0`：`v087=true`、`hoverTool=true`、`screenshotFormatArg=true`、`verifyStateTool=false`、`flatWindow=true`、`screenshotFrame=false`；请求映射 `move_cursor → hover`（若同时带 `target` 与 legacy `scope/pid/window_id`，去掉 legacy 字段）；`foreground_changed`/十六进制 HWND 归一化仅该版本开启；0.52–0.85 的 `move_cursor` 仍可用且 token 路径 `target` 与 `scope` 互斥（`ops.hover` 有精确窗口时只传 `target`）。响应归一化仍按原工具名（保留 `hotkey/move_cursor` 的分类与回执语义）。

检测顺序：

1. 配置 `driverProfile: auto|legacy|latest`（显式覆盖）；
2. 环境 `CUA_DRIVER_VERSION` / `CUA_DRIVER_PROFILE`（测试/排障）；
3. `cua-driver --version` 解析 semver（首次 5s；仅超时重试一次 15s；spawn/ENOENT/非零退出不重试；连续超时跳过 `status`）；
4. `status` 解析 contract（0.23.2 不输出 contract，忽略即可）；
5. 首次响应学习：`window_bounds`、`screenshot_frame`、frame 差值、`clickHold`（未知版本按接受/拒绝学习）；
6. 首次错误学习：`invalid_arguments` 点名 `tree_format` → 关闭并重试一次；`hold_ms` 被拒 → 返回选项诊断而非降级重试。

未知版本退 `unknown`：请求仍带 `tree_format`/`session`，依赖响应/错误自适应；drag 默认走私有 helper（已知可靠）。探测超时不等于驱动不可用——首次调用可能冷启动；`computer_do status` 会显示 `--version 第1次超时` 等 warning。`CUA_CALL_TIMEOUT_MS` 只影响真实驱动调用，不影响探测超时。`hold_ms` 只在标准 driver click 路径尝试；0.52.13 已知 `clickHold=false` 返回 `[click_hold_unavailable]`（`CLICK_HOLD_UNAVAILABLE`；PTC 侧映射为 `CAPABILITY_OPTION_UNAVAILABLE`），**不退化为普通点击**。

重复 `apply()`/配置重置时使用 generation guard：迟到的旧探测不会覆盖新缓存；进程内不做磁盘版本缓存，也不在超时后自动提升 `driverProfile:latest`。

`driverProfile` 显式覆盖：`legacy` 清空现代标志；`latest` 启用全部；`auto` 按版本推断并学习。显式档位优先于环境变量。

### 3.1 contract 不做白名单

兼容层**不按 contract 版本拒绝调用**：它解析 `contract version A does not match SDK B` 和通用 `contract: X` / `SDK: Y`，在不一致时给出警告并要求 CLI 与 daemon 一起升级。文档里的 `0.7.0`/`0.8.0` 是真实不匹配示例，不是支持矩阵。任何版本对都会被接受；是否可用由真实请求/响应决定。

## 4. 真机实测差异（0.52.13，2026-11-18 起）

| 现象 | 证据 | 兼容层处理 |
|---|---|---|
| `get_window_state` 默认 `tree_format:"markdown"`，不带 `elements` | 首次调用 keys 有 `element_count=7`、`tree_markdown`，无 `elements`；显式 `tree_format:"elements"` 返回 7 个元素 | `mapRequest` 总是带 `tree_format:"elements"` |
| element_token / zoom 快照按 **session** 归属 | 观察不带 session、点击带 session → `stale_element_token` / `current_snapshots:[]` | `mapRequest` 给 `get_window_state` 注入 `CUA_SESSION` |
| 像素 click/drag/scroll 需要截图上下文 | 无截图时 `screenshot_context_missing / no_screenshot`；先 `get_window_state(include_screenshot:true)` 后成功 | 0.52+ 用 `include_accessibility_tree:false` 的 **capture-only** 读建上下文；它保留 snapshot/rows/tokens，不再 `markTokensStale`。0.23.2 退回 `max_elements:1`（会替换 index map，旧 token 标失效）。**native 观察的截图只用于模型展示，不算 click capture**：`pointerCaptureReady` 只由显式 capture-only/旧预取/zoom 置 true |
| 裸 `code` 拒绝 | `{"code":"screenshot_context_missing","reason":"no_screenshot"}` | `engineRefusal` 的 `FAILURE_CODES` 按拒绝上报；否则会被写成“点击完成” |
| `zoom` 需要截图上下文 | 同上；`screen_zoom` 在无 capture 时补读 | 0.52+ 用 capture-only；0.23.2 用 `max_elements:1` + `markTokensStale` |
| 结构化拒绝以非零退出返回 | `background_unavailable` JSON + exit 1 | `transport` 解析为 `DriverCallError.value`；动作类当回执值参与升级 |
| 前台点击校验目标 HWND | `foreground_unavailable: ... not foreground after the click` | 既有 `bring_to_front` 前置/绕锁链 |
| `move_cursor` window scope 改为屏幕坐标 | 0.52 schema 文档；旧插件传窗口本地会偏移 | `glideCursor`/`hover` 用快照原点换算，并去掉 0.52 不接受的 `origin` 字段 |
| `hotkey` 回执 `foreground_restored:false` | combo probe | 组合键注记动态说明“原前台未恢复”，不再声称已恢复 |
| `hold_ms` 被 schema 拒绝 | 2026-12-14 真机：accepted 列表无 `hold_ms` | 已知版本 `clickHold=false`，工具返回 `[click_hold_unavailable]`（PTC 为 `CAPABILITY_OPTION_UNAVAILABLE`），不静默丢字段后点普通点击 |
| MCP 持久 transport：`mcp --socket` 可用，截图在 `content[type=image]` | 2026-12-15 探针：`result.structuredContent`；`mode` 默认 `mcp`，初始化失败回退 CLI | `createMcpTransport` + `mcpResultValue` 归一化；`verify-runtime` MCP/CLI 均 18/18 |

> **capture-only 实测（0.52.13）**：先 `tree_format:"elements"` 得到 `snapshot_id=s00000206`；再 `include_accessibility_tree:false, include_screenshot:true` 返回**同一个 snapshot_id**、`capture_id` 和 36KB 截图；旧 `element_token` 的 background click 成功，坐标 click 与 `zoom` 也成功。因此 0.52+ 的像素预取不再需要 `markTokensStale`；0.23.2 没有该参数，保留旧路径。真机 t17 从 post-fix 86 步降到 29 步。

### 4.1 0.87.0 适配层三轮 canary（2026-12-28，当时默认 0.52.13）

- **传输**：`createMcpTransport` 支持 `serialize`/`setSerialize(true)`，`cuaCall` 在 `caps.serializeMcp`（0.79+）时串行化 `tools/call`（解决 `A call is in progress. No actions queued.`；0.52–0.78 默认仍并发按 id 配对）；CLI `call` 在 socket 非空时显式传 `--socket <socket>`（0.87 CLI 不再读取环境变量，避免误连默认 0.52 daemon）。
- **工具映射**：见 §3 的 `v087` 段；`hotkey→press_key`、`move_cursor→hover` 由 `mapToolRequest` 完成。
- **观察/动作**：`get_window_state` 新响应由归一化兼容；`click`/`type_text`/`press_key` 旧参数仍兼容；`zoom` 由本地 PNG 裁剪实现区域直读与 `from_zoom` 1:1 映射（失败时回退整窗 `fromZoom:false`）；`verify_state` 不存在时 `computer_verify(expect)`/`wait_for` 走本地只读谓词等价（`verifyStateLocal`，三态失败关闭，支持 `include_screenshot`）；窗口 `hover` 前在 `caps.hoverTool`（0.87+）下补 capture-only 截图上下文（否则 `screenshot_context_missing`）；0.86 无 `move_cursor/hover` 时 `ops.hover` 返回 `[hover_unavailable]`、`glideCursor` 跳过；`bring_to_front` 十六进制 HWND 归一化为数字；`type_text` 前台预激活见 §3。
- **隔离 canary 结果**：首轮 `probe-plugin-perf --profiles default --rounds 1` **12/12 PASS**、`background_text` 3/3、CLI `ax_full` 1/1；扩展 1 轮 `default,ablation` **24/24 PASS**、`verify-runtime` **18/18 PASS**、宿主探针 `restart 12/12`/`ptc 8/8`/`task 6/6`（[EVIDENCE §93/§94](EVIDENCE.md)）；二轮修复后 3 轮 72 项全矩阵（`default,ablation --rounds 3`）最终 69/72（default 21/21、default-ptc 14/15、ablation 34/36；3 项均为 `ptc_paste` 静默未粘贴（§97 根因复核：Windows 剪贴板争用/WPF `CLIPBRD_E_CANT_OPEN`，非 `press_key` 组合键丢失；见 [EVIDENCE §95](EVIDENCE.md)/§97））；三轮本地 verify 语义探针/组合谓词/wait_for/截图/旧 token 保持通过，`verify-runtime` 18/18、`default` 1 轮 12/12（[EVIDENCE §96](EVIDENCE.md)）；§98 在 PTC `paste` 的 `computer_clipboard(write)` 与 `Ctrl+V` 之间增加 `PASTE_CLIPBOARD_SETTLE_MS=400` 有界沉降（不自动重试、不改配置/schema/默认），0.87 定向 `ptc_paste` **12/12 PASS**、完整 3 轮 72 项矩阵 **72/72 PASS**（default 21/21、default-ptc 15/15、ablation 36/36；`cleanupFailures=0`、`clipboardRestoreFailures=6 成功`）、0.52 定向 5/5 PASS（[EVIDENCE §98](EVIDENCE.md)）。报告见 `%TEMP%/canary087-*.json` 与 [EVIDENCE](EVIDENCE.md) §93–§98。
- **边界（当时）**：未覆盖安装驱动；未跑完整 oracle 41/L1/L2/真实应用/真实模型；0.87 真实模型/深树/`max_depth` 语义（F2）仍待验证；本地 verify 为单次只读采样、元素上限 2000（超出/不支持/异常仍 unknown，不误报 satisfied）；`ptc_paste` 已加 `clipboard_write` 后 400ms 有界沉降再 `Ctrl+V`（§97 根因：本机 Windows 剪贴板争用/WPF Paste `CLIPBRD_E_CANT_OPEN`，非 0.87 `press_key` 丢修饰/丢键；§98 修复后 0.87 72/72、0.52 5/5；不自动重试，长外部剪贴板锁 >400ms 仍可能失败）；默认行为保持 0.52.13 基线（2026-12-29 已按 §4.2 切到 0.87.0 默认）。

### 4.2 0.87.0 升默认与降级边界（2026-12-29）

- 升默认门禁（隔离 0.87 daemon，默认安装未覆盖前完成）：`release-live` **81/81**（runtime 18/18、features 17/17、safety 13/13、notepad 33/33）、CLI `verify-runtime` **18/18**、全量 oracle **40/41 PASS + t13 SKIP**（0 FAIL/ENV/dirty）、L1 官方对比插件 **17/17**（51/51 轮；官方臂前台输入受 T3 Code 前台锁 `FOREGROUND_DENIED` 记环境）、L2 真实模型 form/scroll/visual ×3（结果见 [EVIDENCE](EVIDENCE.md) §105）；离线 `npm test` 42 套 / 1512 项、`npm run check` 通过。详细记录与首轮 release-live 暴露的本地 verify `null`/`untrusted_source` 缺口修复见 [EVIDENCE](EVIDENCE.md) §104/§105。
- 默认安装切换：release 目录 `~/.cua-driver/packages/releases/0.87.0-x86_64-pc-windows-msvc`（与 `0.52.13` 并存不可变），`packages/current` junction 指向 0.87.0，停止旧 daemon 后 `autostart kick` 启动 0.87 daemon；PATH 与 autostart 经 `bin -> packages/current` 生效。安装后 `cua-driver --version` 0.87.0、`verify-runtime` MCP/CLI 18/18 与默认路径冒烟通过（EVIDENCE §105）。
- 回退：把 `packages/current` junction 指回 `packages/releases/0.52.13-x86_64-pc-windows-msvc`，`cua-driver stop --expected-pid <精确 PID>` 后 `autostart kick`；插件兼容层无需改配置（`driverProfile:auto` 按版本推断）。0.86.0 不建议作为目标版本（无 `hover`）；未实测中间/补丁版本仍按 §3/COMPATIBILITY §8 理论支持。

## 5. 错误分类

`DriverCallError.kind`：

| kind | 含义 | 上层动作 |
|---|---|---|
| `spawn` | 找不到/无法启动（含 MCP 启动失败） | 结构化错误 + `CUA_DRIVER_BIN` 指引；MCP 初始化失败回退 CLI |
| `timeout` | 超过 `CUA_CALL_TIMEOUT_MS`（或 readiness timeout） | 结构化超时；不重试；MCP timeout reset 子进程；serialize（0.79+）队列在 reset 后由队首重新 ensure child（`enqueueRequest` 检查 `child/ready` → `startChild`），避免 `mcp not ready`/`A turn is in progress`；非 serialize 的信息性只读调用（`check_permissions` 2s 有界超时）可用 `noResetOnTimeout` 软超时（超时不写缓存、下次重试；serialize 模式忽略软超时以保持单队列）；真实 readiness timeout 触发 CLI 回退，显式 stop 产生的 `stopped` 不触发回退 |
| `exit` | 非零退出且非 JSON，或 MCP exit/错误 | 原样报错；MCP 子进程 exit 后下一次调用重建 |
| `structured` | 非零退出 + JSON 拒绝 / MCP `isError` 或 JSON-RPC `error.data` | 动作类当回执值参与升级；观察类抛错走降级 |
| `nonjson` | 退出 0 但 stdout 非 JSON；或 MCP ready 前非 JSON | 原样报错；MCP ready 前非 JSON 会 reset 并失败启动 |
| `contract_mismatch` | CLI/daemon contract 不一致（MCP error 文本同样识别） | 明确要求一起升级并重启 daemon |
| `session_ended` | session 被回收（含 MCP error 文本） | `start_session` 自愈一次 |

补充：`DriverCallError.value` 保存结构化拒绝值；`stopped` 是显式停止标记（非 kind）；`mcpResultValue` 在 `structuredContent` 缺失时回退文本 JSON/结果对象；`mcpErrorValue` 保留 `structuredContent` 并附 `error` 文本。

## 6. 新增一个驱动工具

1. 在 `lib/driver/normalize.js` 增加响应归一化（若返回结构化数据）；
2. 若请求需要版本字段，在 `capabilities.mapRequest` 加；
3. 在 `lib/cua.js` 的 `STRUCTURED_VALUE_TOOLS` 决定非零退出 JSON 是“回执值”还是“异常”；
4. 在 `lib/driver/capabilities.js` 的能力表加标志（如有版本差异），并考虑 `clickHold` 式已知 schema 约束；
5. 在 `tests/driver.normalize.mjs` / `driver.capabilities.mjs` / `driver.transport.mjs` 加 fixture（MCP 与 CLI 两条路径都要覆盖）；
6. 在本文的差异表补一行；更新 [PERMISSIONS](../PERMISSIONS.md)（若新增 spawn/参数/sidecar）与 [ERRORS](ERRORS.md)（若新增码）；
7. 若工具需要持久进程/停止语义，接入 `lib/lifecycle.js` 的停止入口，并在 `apply`/`computer_stop`/dispose 测试中覆盖；
8. 跑 `npm run docs:check`，确保工具/错误码/链接没有漂移。

## 7. 测试与真机顺序

| 套件/探针 | 作用 |
|---|---|
| `tests/driver.normalize.mjs` | 0.23.2 与 0.53 fixtures 归一化一致；`hold_ms`/MCP 图块形态 |
| `tests/driver.capabilities.mjs` | 版本/能力/请求映射/自适应学习/`clickHold` |
| `tests/driver.transport.mjs` | fake spawn：MCP 持久复用、并发 id、`isError` structured、初始化失败回退、超时、stop/restart、握手期间 stop、readiness timeout fallback、CLI 错误分类（当前 21 项） |
| `tests/driver.compat.mjs` | 真实 observe/refresh + 注入 transport 的端到端兼容 |
| `tests/package-manifest.test.mjs` | 打包面与权限面一致性 |
| `evals/probe-driver-shape.mjs` | 真机原始字段/坐标空间/zoom/click 证据（不提交测量产物） |

真机验证顺序：`verify-runtime`（默认 MCP 与 `CUA_DRIVER_TRANSPORT=cli` 各跑一次）→ `probe-driver-shape` → `probe-modifier` → `probe-combo-foreground` → `probe-private-drag` → `probe-from-zoom` → `probe-native-freshness` → t11/t14/t15/t17。

当前离线基线（2026-12-17 工作树，代码基线提交 `4b87562`）：离线 37 套 / 1273 项、`npm run check` 907 项（语法 100/100、docs 16）、pack 108 文件；dsh 0.3.0-rc.3 真机 `verify-runtime` 18/18（MCP 与 CLI）、`live-action.e2e` 33/33、安全探针 13/13、全量 oracle 40/41 + t13 SKIP、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13、perf 72/72（EVIDENCE §63/§64）；L1/L2 对比已于 2026-12-17 在 rc.3 重跑（插件 L1 17/17、官方 15/17 含 WPF `background_click` 已知限制与 `show_activate` 环境；L2 双臂 9/9；EVIDENCE §66），历史 rc.2 轮次见 EVIDENCE §53/§59。完整矩阵见 [VERIFICATION](../VERIFICATION.md) §1.3/§1.5 与 [EVIDENCE](EVIDENCE.md) §63/§66。

## 8. 维护注意事项

- 不要绕过 `lib/driver/transport.js` 直接 spawn `cua-driver`；否则 MCP 会话、超时、清理与能力学习会分叉。
- 不要把 `stop()` 当成初始化失败：显式停止要带 `stopped` 标记，避免误把正常 stop 记为 `disabled` 并回退 CLI（否则 `computer_stop` 后会意外常驻 CLI）。
- 不要删除 MCP readiness timer/generation 保护；并发 `apply`/`stop`/`start` 下旧 timer 不能重置新子进程。
- 不要把 `native` 观察的截图当成像素点击 capture；`pointerCaptureReady` 只认显式 capture-only/旧预取/zoom。
- 0.52.13 schema 拒绝 `hold_ms` 是已知事实；不要为了让调用“看起来成功”静默丢弃字段改发普通点击。
- MCP 的 `content[type=image]` 归一化要保持与 CLI `screenshot_png_b64`/`screenshot_mime_type` 同形，否则 `screen_observe`/`native`/`zoom` 会退化。
