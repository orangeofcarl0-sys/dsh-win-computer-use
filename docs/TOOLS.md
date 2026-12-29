# TOOLS — 工具参考

> 目的：25 个工具的完整契约：参数、默认值、前置条件、行为、回执与错误、最小示例。
> 读者：使用者、集成者、维护者。
> 状态：当前实现（最后核对 2026-12-24；由 `npm run docs:check` 校验工具名与数量）。
> 相关：[README](../README.md) · [CAPABILITY-MAP](CAPABILITY-MAP.md) · [CONFIGURATION](CONFIGURATION.md) · [ERRORS](ERRORS.md) · [ARCHITECTURE](ARCHITECTURE.md) · [PTC](PTC.md)。

## 1. 工具面

25 个工具 = 24 个桌面能力 + 1 个 dispatcher。

> `ptcBridge:on` 时额外声明 PTC 专用 `computer_cua`（25 + 1，仅 PTC preset Agent）；默认 off，不计入上面的 25 与 dispatcher 23/18 隐藏数，也不进入 dispatcher catalog。见 §11。

| 模式 | 初始直接可见 | 隐藏 | 路由 |
|---|---|---:|---|
| `dispatcher`（默认） | `computer_do`、`screen_observe` | 23 | `computer_do({action:"call", tool, args})` |
| `hybrid` | 上面 2 个 + `computer_click`、`computer_type`、`computer_key`、`computer_scroll`、`computer_verify` | 18 | 热工具直接调用；长尾经 dispatcher |
| `expand`（实验性，dsh 0.3+） | `computer_do`、`screen_observe` | 23 | 初始经 dispatcher；`computer_do({action:"expand", groups?})` 按组追加为直接可见（只增不减、幂等、下一步生效） |

- `screen_zoom` 与 `computer_activate` 在**三种模式下初始都隐藏**；`dispatcher` 下连 `computer_click` 也隐藏。
- `dispatcher`/`hybrid` 的工具列表在 `apply()` 时一次性注册，会话内不变（prompt cache 设计约束）；`expand` 是 opt-in 的实验面：按 Agent 展开后工具面变化从下一条模型请求起生效，默认不启用。设计、分组、限制与实测状态见 [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md)。
- 隐藏工具不是“裸实现”：`computer_do` 调用的是 `defineTool()` 包装后的 `def.execute`，仍走锁存、未知参数、`guard`、快照、回执；`expand` 展开的也是同一批包装后的定义对象。

## 2. dispatcher 协议

### 2.1 `catalog`

```json
{ "action": "catalog", "query": "click" }
```

- 列出**隐藏工具**的紧凑签名 `name(required,optional?)`；`query` 默认按名称/描述子串过滤（空白分词，任一命中）。
- 最多 24 条（当前隐藏 23 个，24 是余量，不是 UI 限制）。
- 返回 `tools` 为工具名数组；`result` 文本带签名与“直接可见”列表。
- `query` 还支持按能力/应用 ID 或别名（如 `canvas`、`dialog`、`office`、`ocr`）查询：返回路由视图（首选/备选/条件/避免/未验证路线与相关隐藏工具签名）；普通工具名查询仍走签名列表，不被能力关键词劫持。
- 无 `query` 时保持 23 个隐藏工具签名与 `tools` 不变，仅在结果末尾追加一行能力/应用查询提示；完整分类与路由见 [CAPABILITY-MAP](CAPABILITY-MAP.md)。

### 2.2 `call`

```json
{ "action": "call", "tool": "computer_click", "args": { "element": 12 } }
```

- `tool` 必须是当前模式的隐藏工具；不能是 `computer_do`（禁止递归），不能是已直接可见的工具（提示直接调用）。
- 未知工具返回可用隐藏工具清单；没有实现返回明确错误。
- `args` 必须是普通对象；**非对象会被静默当成 `{}`**（数组也是）。参数名写错不会静默丢弃：内层 `wrap()` 会拒绝未知参数。
- 内层结果以 `[<tool>] <result>` 返回；`ok` 严格取内层 `ok === true`。
- 图片（`screen_zoom`/`native`）与结构化 `data`（crop/apps/results/structured 等）会透传。
- 内层工具自己仍执行锁存、`guard`、快照 TTL、重复抑制与 `settleAction`。

### 2.3 `status`

```json
{ "action": "status" }
```

返回当前模式、直接可见工具、隐藏数量与驱动状态行；`tools` 为隐藏工具名数组。`expand` 模式还返回 `groups`（已展开分组），文本以 `surface=expand` 开头。0.2.2 宿主上配置 `expand` 时降级为 `dispatcher`，`status` 文本会附降级提示。还会显示自治策略摘要、全局输入安全锁存（若有）、检测到的官方 CU provider 冲突提示（官方 `computerUse` provider = dsh 内置 Computer Use，来源见 [CU-COMPARE](CU-COMPARE.md#11-官方-computer-use定义与引用)；dsh 0.3.0-rc.3+ 默认开启时提示在 profile 设置 `ui-cua.enabled: false`）。 结构化 `diagnostics` 含 `capabilitySurface` 摘要（版本/能力数/条件类/任务族）。

### 2.4 `expand`（仅 `surfaceMode=expand`）

```json
{ "action": "expand", "groups": ["actions"] }
```

- 仅 `expand` 模式的 `computer_do` schema 暴露 `action:"expand"` 与可选 `groups`（默认模式的 schema 仍是 `call`/`catalog`/`status`，不暴露二者）。
- 分组（23 个隐藏工具互斥覆盖）：
  - `observe`：`screen_zoom`、`computer_popup`
  - `actions`：`computer_click`、`computer_double_click`、`computer_right_click`、`computer_type`、`computer_set_value`、`computer_key`、`computer_scroll`、`computer_drag`、`computer_batch`、`computer_wait`
  - `apps`：`app_list`、`app_launch`、`computer_activate`
  - `verify`：`computer_verify`、`computer_wait_for`
  - `ops`：`computer_clipboard`、`computer_menu`、`computer_hover`、`computer_stop`、`computer_resume`
  - `task`：`computer_task`
- 省略 `groups` = 全部分组；空数组/非数组/未知分组明确报错且不改变状态（未知枚举由参数 schema 拒绝）。
- 行为：per-Agent 累加、幂等、只增不减（首期无自动回落/回收）；回执返回 `surface:"expand"`、累计 `groups`、本次 `addedTools`、`effective:"next-step"|"already-expanded"`。**新工具从下一条模型请求起可直接调用**；当前步骤调用新增工具会 `UNKNOWN_TOOL`，必要时先用 `action:"call"` 路由。
- 展开后：已展开工具不能经 `action:"call"` 再路由（提示直接调用）；未展开工具仍可经 `action:"call"` 路由；`catalog` 只列仍隐藏工具。展开工具走同一 `wrap/guard/policy/repeat/stop/ACTION_META` 管线，多 Agent 互不影响；插件重载/重新 `apply` 回到折叠态。
- 仅支持 dsh 0.3（`AgentToolRegistry` + `ctx.tools.include` + `ctx.on` 事件；`agents` 服务可稍后挂载）；0.2.2 会记录 warning 并降级为 `dispatcher`，不复活旧全局动态兜底。

### 2.5 缺省行为

- `action` 缺省时按 `catalog` 处理（schema 仍要求显式传 `action`）。
- `computer_do` 自身在 `stop` 锁存期间仍可进入，否则 `computer_resume` 无法经 dispatcher 解锁；隐藏工具自己的闸门仍会拒绝。

## 3. 观察

### 3.1 `screen_observe`

观察目标窗口，返回编号元素、坐标、快照 id、坐标空间说明；同一未变窗口的重复观察可降噪。

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `window` | string | 否 | — | 目标窗口：pid 或标题子串；纯数字按 pid 解释，**不要用 `window` 传 window_id** |
| `window_id` | integer | 否 | — | 精确窗口 id；同 pid 多窗口时优先用它 |
| `mode` | string | 否 | `ax` | `ax` / `vision` / `native` |
| `query` | string | 否 | — | 只读过滤视图：只显示匹配元素；默认不建立动作快照并清除旧动作快照；`fastMode:balanced` 且目标窗口有新鲜快照时为本地过滤，**保留当前快照/编号可直接动作** |
| `maxElements` | integer | 否 | 配置 `120` | 最多返回的编号元素数 |
| `diff` | string/boolean | 否 | `summary` | `summary` 一行摘要 / `full` 附加变化元素行与 `changes.lines` / `false` 关闭差分但仍更新基线 |
| `force` | boolean | 否 | `false` | 跳过降噪，强制全量；**不取消 query** |
| `force_image` | boolean | 否 | `false` | `imageDedup=auto` 时强制重新附当前截图；默认同帧跳过重复附件并返回 `imageSkipped:true` |
| `detail` | string | 否 | `default` | `default`/`compact`/`outline`/`summary`；后三者用简短文本行，`summary` 仅保留有标签/可见值的元素（编号仍为驱动原始 `element_index`）。`fastMode: balanced` 下大树未显式传时默认 `smart`（紧凑索引：短标签/值角色短值/状态标记/`@x,y`） |
| `depth` | integer | 否 | — | 0–16：过滤 `depth ≤ depth`（保留原始编号）；`fastMode:balanced` + cua-driver 0.87+ 时实验性下推驱动 `max_depth`（仍保留客户端过滤，计入 `depthPushdowns`） |
| `max_nodes` | integer | 否 | — | 1–500：插件侧保留前 N 个展示元素（保留原始编号） |
| `frame_info` | boolean | 否 | `false` | 附加只读 DWM 扩展外框诊断（`windowRect/extendedFrameBounds/inset/source`）；默认零 spawn |
| `ocr` | boolean | 否 | auto | 需 `visualEnhance:"auto"`；`true` 强制 WinRT OCR，`false` 关闭自动补 OCR（UIA 树稀疏 <5 可操作元素/降级时自动补）。OCR 仅观察补充，不建编号、不用于自动输入；密码框/文档区域内的 OCR 行隐藏 |
| `annotate` | boolean | 否 | `false` | 需 `visualEnhance:"auto"` 且当前模型声明 image 输入：绘制当前元素红框+编号，返回标注图与 `annotations` 图例；快照 `entries` 与坐标空间不变 |

行为：

- **目标选择**：`window_id` 精确匹配；`window` 依次按 pid、标题子串、应用名/中英别名匹配。指定目标未找到时 fail-closed，返回最多 8 个候选，不回退到最前窗口；不会建立新快照（已有新鲜旧快照会保留并提示）。
- **快照 per-Agent 单例**：每个 Agent（含子 Agent）各自维护当前快照；同一 Agent 内任意成功全量观察（ax/native/vision，含其它窗口）都会替换该 Agent 的 `snapshot_id`；不同 Agent 隔离；旧 id 在动作中会得到 `[snapshot_mismatch]`。
- **模式**：`ax` 零视觉 token；`native` 要求当前 route 声明 image 输入，截图经宿主 attachments 落盘；`vision` 走配置的观察者，失败回退 GLM。树空/降级时按 native → vision → ax 自动降级；窗口级失败降级为 `desktop-visual`（桌面坐标，不能直接用于窗口动作）。
- **原生对话框后端（Windows，`nativeDialogs:auto`）**：UIA 树为空且目标是同 pid 的标准 `#32770` 模态对话框时，用 Win32 子控件枚举返回 `mode:native-dialog` 的按钮（含控件 ID/标签/enabled）；只读按钮，不读 Edit/密码。按钮用 `computer_click(element=编号)` 走 `BM_CLICK`（异步/未验证），只支持单次左键；不支持 modifier/count>1/from_zoom；不自动选择 Yes/No。`nativeDialogs:off` 禁用（零 PowerShell spawn）。
- **query**：默认（fastMode off）驱动返回过滤树后跳过差分/缓存/降噪，并 `clearSnapshot()`；输出 `snapshotId:null`，回执明确“旧动作快照已清除”。`fastMode: balanced` 且当前窗口快照新鲜时改为**本地过滤**：保留当前 `snapshot_id`/元素编号、不重新访问驱动、可直接动作；回执明确“保留当前动作快照”。
- **降噪**：同窗口、同模式、界面哈希未变、上次观察后无动作消费、无 `force`/`query` 时，返回 `summary`/`brief` 极简回执；结构化 `elements` 复用上次映射，编号仍有效。
- **状态差分**：回执带 `自上次观察：...`（标题/输入值/状态栏/元素增删）；时间/行列噪声归一。这是 `unverifiable` 动作的主要状态证据。`diff:full` 额外给 `changes.lines`（最多 20 条变化元素行，`truncated` 标记截断）；`diff:false` 返回 `changes:null` 但基线仍更新。
- **身份字段**：当 `autonomy`/`allowedApps` 含 `aumid:`/`path:` 或可执行路径项时，观察会按 pid 查一次 `list_apps`（请求内缓存），在 `window` 上补充可选 `bundleId`/`launchPath`；普通 name 名单不做额外查询。
- **密码**：Windows 结构位扫描（`passwordScan: auto`，持久 sidecar）标记 `is_password`；文本不显示密码值，Document/AXTextArea 不展示正文。
- **帧元数据**：`native` 截图/zoom/整窗回退输出 `imageHash`（SHA-256）；附件 `image` 可带 `sha256/capturedWidth/capturedHeight/deliveredWidth/deliveredHeight`。`imageDedup:auto`（默认 off）时同 Agent/窗口/模式/裁剪的相同帧跳过重复附件并返回 `imageSkipped:true`（`force_image:true` 可强制重发）；与 AX 降噪正交。
- **详情/有界**：`depth`/`max_nodes`/`detail` 只过滤展示与快照 `entries`，保留驱动原始编号；输出 `totalElementCount/shownElementCount/truncated/observeDetail`。降级判定基于未过滤原始树，截断不会被误判为空树。
- **`fastMode: balanced`（Fast Mode 2.0，opt-in，默认 off）**：默认/`ax` 观察且未显式传 `force`/`annotate`/`ocr:true`/`depth` 时，小树与大 AX 树都默认 `detail=smart`（紧凑索引，保留值角色短值/状态标记/紧凑 `@x,y`），按约 4200 字符/32–200 节点动态预算展示（预算内全部保留）；完整可交互树仍写入快照，fastMode 下本地 `query` 保留快照可直接动作；header 条件提示按窗口去重，坐标/权限等静态说明按 Agent 去重；自动 `imageDedup`；PTC `getState.tree` 紧凑渲染且 elements/token 完整；`force:true` 恢复完整树；P3 对未验证/疑似空操作的 click/key 自动附加 `post_observe`（+1 次无截图 UIA 读取；`native-dialog` 快照跳过；同窗口 `unavailable` 后 60 秒冷却并计 `postDiffSkipped`；`unchanged` 注记说明快照保留且若预期不改变 AX 可继续使用当前快照，减少多余 observe/zoom）并用 `fastMetrics` 记录触发率/耗时/状态；显式 `depth` 在 0.87+ fastMode 下可下推驱动 `max_depth`（P3.3 实验，实测元素集合与客户端过滤一致）。
- **DWM 外框诊断（只读）**：`frame_info:true` 经 `tools/dwm-frame.ps1` 比较 `GetWindowRect` 与 `DwmGetWindowAttribute(DWMWA_EXTENDED_FRAME_BOUNDS)`，返回 `frameInfo`；按窗口缓存 30s，默认零 spawn；不改变驱动截图/点击默认坐标空间。
- **可选视觉增强（默认 off）**：`visualEnhance:"auto"` 才允许 OCR/SoM/像素验证/视觉谓词/弹窗；失败或不可用返回结构化 `unavailable`，不伪装识别成功；默认 off 时显式请求返回 `[visual_enhance_disabled]` 且零 helper spawn。`visual_expect` 与 `computer_popup` 共用密码/Document 矩形脱敏；敏感区域无法确定、OCR 截断或脱敏未命中时 fail-closed（`unavailable`/`unknown`）；`computer_popup capture+ocr` 只返回摘要且 capture 校验目标 pid/可见顶层窗口。**宿主窗口保护**：`hostWindowGuard:"auto"`（默认）对可确定的宿主自身窗口/进程拒绝动作工具（`[host_window_protected]`，不消费快照、不调用驱动）；观察/验证/状态仍允许。

输出：`ok`、`result`、`snapshotId`、`changedSinceLast`、`changes`、`window`/`elementCount`/`mode`/`elements` 等；`native` 还带 `image`。完整字段见 [ARCHITECTURE](ARCHITECTURE.md) §6。

### 3.2 `screen_zoom`

区域截图直读；用于放大细看或给 `from_zoom` 提供坐标。

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `window_id` | integer | **是** | — | 目标窗口 id |
| `pid` | integer | 否 | 由 window_id 解析 | 目标进程 pid |
| `x1` / `y1` | integer | 否 | `0` | 区域左上角（窗口截图像素） |
| `x2` / `y2` | integer | 否 | 窗口截图宽/高 | 区域右下角；`x2-x1` 必须 ≤ 500 |

- `force_image` 可选：`imageDedup=auto` 时强制重新附当前截图。
- 驱动会对裁剪加约 20% padding 并可能缩放；**不要手算 `crop.scale`**。cua-driver 0.87+ 无 `zoom` 工具时改由插件本地裁剪整窗 PNG（无 padding/缩放，`from_zoom=true` 由插件 1:1 映射回窗口截图坐标；PNG 不可用/裁剪失败回退整窗 `fromZoom:false`）。
- 返回 `crop`（请求区域）、`fromZoom`、`coordinateSpace=zoom-image-px`、`image`。
- 图内坐标必须用 `computer_click/drag(..., from_zoom=true)`；插件要求 zoom 晚于当前观察、同 pid/window，否则 `[zoom_missing]`/`[zoom_stale]`。
- 需要当前模型支持 image 输入；读文字优先 `screen_observe(mode:"native")`（无损 PNG），0.52 及以前 zoom 是有损 JPEG，0.87 本地裁剪为 PNG。
- 请求区域宽 >500px 在插件侧直接失败，不调用驱动。

## 4. 动作

### 4.1 点击家族：`computer_click` / `computer_double_click` / `computer_right_click`

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `element` | integer | 否 | — | 观察编号；与 `x/y` 二选一，优先 |
| `x` / `y` | integer | 否 | — | 窗口截图坐标；必须成对 |
| `snapshot_id` | string | 否 | — | 证据基线；与当前快照不一致则 `[snapshot_mismatch]` |
| `foreground` | boolean | 否 | `false` | 强制前台投递；更慢，会短暂切换焦点并进入真实输入面（SendInput，可能移动真实指针）；受 `autonomy.systemInput` 约束（deny 拒绝、ask 会话级批准）与默认活动准入/租约约束（用户活跃 `USER_ACTIVE` 不发送；CAS 不抢回） |
| `from_zoom` | boolean | 否 | `false` | 坐标来自 `screen_zoom` 图；与 `element` 互斥 |
| `relative` | boolean | 否 | `false` | `x/y` 为窗口宽高 0–999 千分比；与 `from_zoom`/`element` 互斥；需要快照带截图尺寸 |
| `modifier` | string[] | 否 | — | `ctrl`/`shift`/`alt`/`win`；Ctrl+click 多选等 |
| `count` | integer | 否 | `1` | 仅 `computer_click`；1–3 |
| `hold_ms` | integer | 否 | — | 仅 `computer_click`；0–`maxClickHoldMs`（默认 5000）。显式按住；0.52.13 驱动 schema 不接受 hold_ms，已知版本返回选项诊断；native-dialog/原生 Button/实验后台输入路径也不支持；超限直接拒绝 |

行为：

- `element` 走 `element_token`，支持后台/隐藏窗口，不受 DPI 混合影响；像素路径 best-effort。
- `relative: true` 把 `x/y` 当作窗口宽高的 0–999 整数千分比，按快照截图尺寸换算并 clamp；适合只看到缩放预览/无法可靠估像素时。与 `from_zoom`、`element` 互斥。`computer_drag` 与 `computer_hover(real=false)` 同样支持。
- 投递与干扰层级：先 `screen_observe` → 优先后台 UIA/PostMessage →（`uiaPatterns:auto` 时，驱动明确 `background_unavailable` 后先尝试 UIA 语义模式）→ 后台不可用时由 `deliveryMode=auto` 前台升级 → 最后才显式 `foreground=true`/真实指针/系统输入。`autonomy.systemInput=deny` 拒绝显式/隐式系统输入但允许后台路径；严格前置激活失败且未发送时返回 `[system_input_activation_failed]`（`actionSent:false`、`not_sent`、`reobserve`），保留快照与批准缓存。
- **默认用户活动准入/租约**：真实输入/前台入口会先读桌面活动（不新增配置键）：外部键鼠活跃（显式/默认 <1000ms；同窗自动升级与 private-drag 长手势 <1500ms）、安全桌面或活动不可信时返回 `USER_ACTIVE`/`SECURE_DESKTOP`/`ACTIVITY_*`，本次不发送且保留快照；发送前 transport 队列出队/child ready 后（CLI spawn 前）还有 `preSendGuard` 最后复查（`pre_send_rejected`→`not_sent`），并做 120ms 双采样稳定确认（二次 idle 单调增长且前台不变，否则 `USER_ACTIVE`）；private-drag midGate 同样双采样，helper 注入前/恢复前以单调 tick 复查用户活动。自动 L2/L3 升级要求目标已在前台且无外部活跃输入，目标不在前台一律 `FOREGROUND_CONTENDED`（不按空闲时长抢前台；需显式 `computer_activate`/`foreground=true`）。用户中途切走时前台恢复 CAS 跳过恢复（不抢回），`ACTION_META` 可含 `userPreempted/foregroundBefore/foregroundAfter/realPointerMoved/userActive`；0.87 `foreground_changed` 返回 `[FOREGROUND_PREEMPTED]`（`actionSent:true`/`possibly_sent`/`reobserve`，不重试）。同进程多 Agent 的真实输入整段由进程内输入租约串行（`INPUT_LEASE_BUSY`）；后台 UIA/PostMessage/B0 不受活动门禁影响，可与用户并行（B0 不发伪造 `WM_ACTIVATE`）。
- **前台抢占策略（`preemptionPolicy`，默认 `stealth`）**：`stealth` 保持等待安静/活跃让出/恢复跳过；`decisive` 约 120ms 短暂等待后活跃也直接前置接管一次并快速 CAS 还原（用户切走则让出），动作窗口内检测到用户键入/点击重叠时把结果降为 `unverifiable` + `user_interference` 并标可疑；`takeover` 不等待，动作前启用短时输入隔离（低级键鼠过滤器只阻断物理输入、放行注入输入，保留 Ctrl+Alt+Del；5s 看门狗），动作后解除并还原；隔离不可用则明确降级 `decisive` 并注记。适用于经 `cuaDeliver` 的前台动作（click/type/key/scroll/原生 drag）；private-drag/activate/app_launch/hover 仍按原准入。
- `native-dialog` 快照的按钮是 **Win32 原生控件**：只支持 `computer_click(element=编号)` 单次左键（`BM_CLICK`，异步/未验证）；坐标点击、type/key/scroll/drag、double/right、modifier/count>1/from_zoom 一律拒绝。点击后先 `screen_observe` 确认对话框是否关闭；不要重复点击或自动选择 Yes/No。
- 实验性兜底通道（后台输入/原生 Button，默认 off）统一见 §4.2。
- 坐标点击按快照条目中心 24px 内取最近元素，回执回显目标（编号/角色/标签/当前值；密码值隐藏）。
- 非空 `modifier` 在 Windows 上自动 `forceForeground`（SendInput 前台注入）并恢复原前台。
- `hold_ms` 仅在标准 driver click 路径尝试；0.52.13 驱动不接受 `hold_ms`（schema accepted 列表无此字段），已知版本 `clickHold=false` 直接返回 `CAPABILITY_OPTION_UNAVAILABLE`，**不会退化为普通点击**；`hold_ms` + `count>1` 拒绝。
- **Explorer 文件项单选请用 `foreground=true`**：后台坐标点击可能走 UIA Invoke 直接打开文件。
- `double_click` 不参与重复点击抑制；`click`/`right_click` 参与。
- 回执：`ok:false` 表示拒绝/未送达；`ok:true` 仍可能 `effect:unverifiable`，需 observe/verify 复核。
- 驱动调用超时（默认 30s）时回执是“点击结果未知”：本次点击可能已触发模态对话框。先等待 5–10s，再 `screen_observe` 确认是否“延迟成功”，用新顶层 `window_id` 重新观察；不要连续重试像素/zoom/drag、换键或 activate。完整模态操作指引见 [WINDOWS §6.1](WINDOWS.md)；根因见 [EVIDENCE §18](EVIDENCE.md#18-2026-11-20--t20-模态-30s-超时根因探针)。

### 4.2 实验性兜底通道（默认 off）

两组实验通道，只在显式开启后接管**没有可交互 UIA 元素**的目标；失败/未验证不自动前台、不自动换通道。

- **UIA 语义模式（`uiaPatterns: auto`，默认 off）**：**有可交互元素**的元素点击在驱动 L1 明确 `background_unavailable`（未发送）后、L2/L3 前台升级前尝试插件侧 `tools/uia-action.ps1`：CheckBox→Toggle、RadioButton/TabItem/ListItem/TreeItem→SelectionItem.Select、Button/SplitButton/Hyperlink/MenuItem→Invoke、ComboBox→ExpandCollapse；按 pid/hwnd + role + name + 快照矩形唯一匹配（歧义/密码/disabled/offscreen 不派发），Toggle/SelectionItem/ExpandCollapse 读回状态变化才 `confirmed`；已派发未确认/超时只返回 `unverifiable`（不回退前台、不重复），安全不适用（无 pattern/未匹配）继续原 L2/L3；回执 `语义模式`，轨迹指标 `uiaPatternCalls/Confirmed/Unverified/FallbackReasons`；`off` 零 spawn。
- **后台输入（`backgroundInput` / `syntheticPointer` / `anchoredInput`）**：B0 `WM_*`/`BM_CLICK` 覆盖 click 家族（左/右/双击）与普通 key/文本；B1 合成触控左单击（`auto` 带 anchor；`promote` 对普通 message 窗口无 anchor、系统提升为鼠标消息）；B2/B3 左单击（`cursor` 用 `BlockInput`；`cursor-clip` 用 `ClipCursor` 5×5 免提权、不阻塞键盘；`window` 临时移窗口）。B1/B2/B3 需 `allowedApps`；B1 遮挡失败关闭。等级定义、通道矩阵、错误码与实测统一见 [BACKGROUND-INPUT](BACKGROUND-INPUT.md)。
- **原生 Button 触发（`nativeButtonTrigger`）**：对 `element` 的 `Button` 单次左键，重新枚举同 pid 标准 `Button`/`WindowsForms10.BUTTON*`，严格 class/style/label/屏幕点唯一匹配后 `PostMessage(BM_CLICK)`；回执 `route=win32-native-button`、`effect:unverifiable`，秒级返回，避免触发模态时 UIA Invoke 30s；明确未匹配回退 driver，`owner_disabled`/超时不回退；10s latch 防重复；WPF/WinUI/ToolStrip 通常 `no_match`。

### 4.3 `computer_type`

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `text` | string | **是** | — | 要输入的文本 |
| `element` | integer | 否 | — | 指定元素时走 UIA `ValuePattern`（XAML/WinUI 主机必需） |
| `snapshot_id` | string | 否 | — | 证据基线 |
| `foreground` | boolean | 否 | `false` | 前台全局输入；WinUI 可能丢字/错字 |

- 不指定 `element` 时输入到**快照窗口当前焦点**，不是当前前台窗口；焦点不确定时先 `computer_click(element=输入框)` 或改用 `element` 指定目标。
- **预填字段（如“另存为”文件名）优先 `computer_set_value` 覆盖**；`computer_type` 是追加输入，可能把新文本接在旧值后面。`ctrl+a` 在 WinUI 对话框/无菜单栏窗口可能不可用。
- **不要在密码框使用**；`computer_type` 命中密码框会被硬拒。
- 驱动返回 `text_delivery_stalled` 时保持 `ok:false` 且不自动重试；回执提示“文本可能已部分/全部写入，先 screen_observe 核对，仅补缺失部分”（0.52 读回确认假阴性复现见 EVIDENCE §101）。
- 失败/未验证时对 Document/TextArea/Edit 做逐字回读（只报一致/不一致/无法回读与长度，不打印正文）；不一致或无法回读会设置 `inputUnconfirmed`，保存意图被拦。
- 没有可回读控件的聚焦输入（Excel 网格、PPT 画布）不会刷新/清空快照，避免连续 Tab/Enter 得到 `[snapshot_missing]`。
- 不支持 `from_zoom`；先用 `computer_click(..., from_zoom=true)` 点输入框，再 type。
- **实验性 `backgroundInput:auto`**：无交互 UIA 的目标可走 B0 `WM_CHAR`（同步 `SendMessageTimeout`）；支持简单文本，不支持 IME/代理对合并/组合键；`ES_PASSWORD` 仍拒绝。

### 4.4 `computer_set_value`

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `element` | integer | **是** | — | 最新观察编号 |
| `value` | string | **是** | — | 新值 |
| `snapshot_id` | string | 否 | — | 证据基线 |

只走 UIA `ValuePattern`；**预填字段优先用它覆盖**，回读按完全相等校验，不是追加。Web/自绘控件可能忽略；失败时改用 `computer_type` 或点击后输入。密码框硬拒。

### 4.5 `computer_key`

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `key` | string | **是** | — | `return` / `tab` / `escape` / `ctrl+c` / `shift+tab` 等 |
| `snapshot_id` | string | 否 | — | 证据基线 |
| `foreground` | boolean | 否 | `false` | 前台投递 |

- 普通按键默认后台 PostMessage；带修饰键的组合键**一律自动前台注入并恢复原前台**（后台 synthetic 不更新 OS 修饰键状态，`Ctrl+V` 可能只落 `v`）。实验性 `backgroundInput:auto` 下，无交互 UIA 目标的普通键可走 B0 `WM_KEYDOWN/UP`；组合键仍一律前台。组合键与显式前台受 `autonomy.systemInput` 约束。
- 键名规范化（Windows）：大小写不敏感、去空白；无歧义别名归一为驱动词表名称：`enter`→`return`、`esc`→`escape`、`page_up`/`pgup`→`pageup`、`page_down`/`pgdn`→`pagedown`、`arrowup`→`up`（`arrowdown/arrowleft/arrowright` 同理）、`back`→`backspace`、`del`→`delete`；`delete`/`del` 是 Windows 前向删除，**不**映射为 `backspace`。可用键：`return`、`tab`、`escape`、`space`、`backspace`、`delete`、`insert`、`home`、`end`、`pageup`、`pagedown`、`up/down/left/right`、`f1`–`f12`、字母或数字。若键名不在词表内，返回 `[invalid_key]`（`actionSent:false`/`not_sent`，元数据 `code=INVALID_ARGUMENT`）并列出可用键，不再盲发；`win`/`super`/`meta` 组合键仍保持原 fail-closed 语义。
- 绑定快照窗口；不要传 `pid`/`window_id`。
- XAML/WinUI 组合键可能因 UIA 加速器超时或 `could not find a UIA AcceleratorKey` 失败；回执给“点菜单栏项 → 点菜单项”的指引。`xamlKeyFallback: auto` 可实验性自动完成，默认 `off`。
- `ctrl+a` 在 WinUI 对话框/无菜单栏窗口可能不可用；替换预填字段优先 `computer_set_value`，而不是 `ctrl+a` 后 `type`。

### 4.6 `computer_scroll`

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `direction` | string | 否 | `down` | `up`/`down`/`left`/`right` |
| `amount` | integer | 否 | `3` | 滚动格数 |
| `element` | integer | 否 | — | 在元素上滚动 |
| `snapshot_id` | string | 否 | — | 证据基线 |
| `foreground` | boolean | 否 | `false` | 前台投递 |

### 4.7 `computer_drag`

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `from_x` / `from_y` | integer | **是** | — | 起点；`from_zoom=true` 时为 zoom 图坐标 |
| `to_x` / `to_y` | integer | **是** | — | 终点 |
| `duration_ms` | integer | 否 | `500` | 0–10000 |
| `steps` | integer | 否 | `20` | 1–200；越大越平滑 |
| `button` | string | 否 | `left` | `left`/`right`/`middle` |
| `dwell_ms` | integer | 否 | `0` | 0–2000；Explorer 弹簧文件夹可用 500–1000 |
| `modifier` | string[] | 否 | — | `ctrl`/`shift`/`alt`/`win` |
| `from_zoom` | boolean | 否 | `false` | 起终点都按 zoom 图坐标 |
| `relative` | boolean | 否 | `false` | 四个坐标都是窗口宽高 0–999 千分比；与 `from_zoom` 互斥 |
| `snapshot_id` | string | 否 | — | 证据基线 |
| `foreground` | boolean | 否 | `false` | 前台投递 |

- 引擎选择：`dwell_ms > 0` 或 `dragEngine: private` 或驱动不支持 `dragModifier` 时走私有 SendInput helper（`tools/private-drag.ps1`）；否则 modifier/普通 drag 优先驱动原生。回执带 `engine: 'private_sendinput' | 'driver_native'` 区分两条引擎（经 `computer_do` 路由时以工具直连回执为准）。
- 无 `modifier`、无 `dwell_ms` 的普通 drag 走驱动（保留 driver 的 zoom/后台路径）。
- 私有路径是原子手势、修饰键持有到 drop、失败路径释放、恢复原前台；原生失败不自动重拖。
- 私有路径**不支持 `from_zoom`**（`[private_drag_zoom_unsupported]`），且需要快照的 `screenOrigin`/截图尺寸（缺失报 `[private_drag_no_frame]`）。
- `duration_ms=0` 是合法值，不会被 truthiness 丢弃；`steps`/`dwell_ms` 越界会被拒绝。
- 拖拽非幂等：不自动重试；只有前台校验失败（未发送输入）才可 activate 后重试一次。
- **从标题栏拖动会移动窗口**（改变 `window origin`），不是点击/落点证明；回执会提示，且快照会被清空要求重新观察。需要点击效果时不要用 drag 代替 click。

### 4.7.1 动作后可选参数（点击家族 / type / set_value / key / scroll / drag）

| 参数 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `settle_ms` | integer | `0` | 0–2000：动作派发后等待再执行回读/复核/验证；不产生驱动调用，拒绝/未送达不等待 |
| `observe_after` | boolean | `false` | 动作后抓一次无截图窗口状态并返回 `post_observe`（`changed/unchanged/structural/stale/unavailable/skipped`）；结构变化清快照；`[window_changed]` 表示窗口位置/尺寸变化并清快照；`fastMode:balanced` 下未验证/疑似空操作的 click/key 会自动触发一次紧凑复核（`native-dialog` 跳过；同窗口 `unavailable` 后冷却 60 秒） |
| `expect_effect` | string/array | — | 动作后只读验证谓词（同 `computer_verify` 的 `expect`，1–8 条）；复用 `verify_state`，返回 `verification`；unknown/unsatisfied 不算动作成功，不重试动作 |
| `verify_region` | string/object | — | 需 `visualEnhance:"auto"`；`"x,y,w,h"` 或 `{x,y,w,h}`（窗口截图像素）。纯校验通过后派发前抓基线、动作后（settle 之后）重抓比较并释放基线，返回 `pixel_verification`（`changed/unchanged/undecidable/unavailable`）；基线捕获失败/越界在派发前拒绝，比较不可用不改动作成功语义；早退/拒绝/异常在 `finally` 丢弃基线（`discard_baseline`），XAML 回退路径合入同一批后置检查 |

`type`/`set_value` 在未验证或投递不确定时仍会执行输入回读并返回结构化 `readback`（`status: verified/mismatch/unavailable/unchecked`，只含长度/原因，不返回正文/密码值）。默认路径仅在适用时增加结构化字段，不改变既有中文注记原文。

动作后检查（区域比较、输入回读、`observe_after`、`expect_effect`）各自异常隔离，一个子检查失败不会跳过其余检查或泄漏区域基线；`expect_effect` 的结果只映射为安全字段 `{index,status,unknownReason}`，不把原始 `expect`/`observed` 放入动作回执。

### 4.8 `computer_wait`

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `ms` | integer | **是** | — | 1–60000；本地等待，不调用引擎 |

### 4.9 `app_list`

无参数。返回运行中应用的 `name`/`pid`/`active`（显示上限 20 条）。不需要快照。

### 4.10 `app_launch`

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `name` | string | 否 | — | 应用显示名 |
| `bundle_id` | string | 否 | — | bundle id / AUMID |
| `launch_path` | string | 否 | — | 可执行文件完整路径/启动命令（来自 `list_apps`）；与 `name`/`bundle_id` 可同时提供，驱动优先使用 `launch_path` |
| `bring_to_front` | boolean | 否 | `false` | 启动后前置（受活动准入/`inputGapMs` 门禁约束） |
| `creates_new_instance` | boolean | 否 | `false` | Windows 驱动当前为 no-op |

- 驱动 daemon 可能是 High IL（取决于启动方式），但 `app_launch` 子进程不保证继承（0.52.13 实测 PowerShell 子进程为 Medium）；非提权客户端可能关不掉 High IL 子窗口（UIPI）。事实矩阵见 [WINDOWS §1](WINDOWS.md)。任务结束提示用户手动关闭；**不要按进程名杀**。
- 启动成功即 `ok:true`；前置失败只写“启动成功，但前置未确认”，并返回 `window_id`。
- **真实驱动路径活动准入与租约**：真实 transport 下启动前先做默认用户活动准入（外部键鼠活跃/安全桌面/活动不可信 → `USER_ACTIVE`/`SECURE_DESKTOP`/`ACTIVITY_*`，不启动），并整段持有进程内 `app-launch` 真实输入租约；stub 测试路径不受影响。
- 输出 `pid`/`window_id`（没有可见主窗时为 null）。`name`/`bundle_id`/`launch_path` 会同时传给策略，`blockedApps`/`allowedApps` 的 `aumid:`/`path:` 项可准确拦截。

### 4.11 `computer_activate`

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `window_id` | integer | **是** | — | `screen_observe`/`app_list` 输出 |
| `pid` | integer | 否 | 由 window_id 解析 | 窗口所属 pid |

把已存在窗口前置（driver `bring_to_front`）；不启动/关闭应用，也不恢复原前台。不要求快照；激活后操作内容仍需 `screen_observe`。脏桌面多窗口切换优先用它，而不是任务栏/Alt+Tab。

### 4.12 `computer_batch`（opt-in 隐藏工具，默认 off）

> 需配置 `batchMode:"on"`；off 时返回 `[batch_disabled]`，零步骤执行。仍在 dispatcher 隐藏面，经 `computer_do({action:"call",tool:"computer_batch",args})` 调用（或 `expand` 展开 `actions` 后直接调用）。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `snapshot_id` | string | **是** | 当前 Agent 快照 id；每步必须仍指向同一未消费/未失效快照 |
| `steps` | array | **是** | 1–24 条 `{tool,args}`；仅允许 click 家族、type、set_value、key、scroll、drag、`computer_wait`；不接受 observe/verify/task/stop/resume/computer_do/computer_batch |
| `dry_run` | boolean | 否 | 完整校验白名单/参数/后置参数（`settle_ms`/`observe_after`/`expect_effect`/`verify_region` 及视觉门禁）/元素存在性/relative/from_zoom 互斥与坐标范围/drag 选项并返回计划；零驱动调用、零辅助进程、零快照消费、零状态改变 |
| `allow_unverified` | boolean | 否 | 仅额外允许 `ok:true + effect:"unverifiable" + actionSent:true` 且快照仍有效；拒绝/未知/快照变化仍停 |

- 每步调用完整包装后的隐藏工具，逐项经过 stop/输入锁存、未知参数、guard、策略、重复抑制、快照与回执；自动给支持 `snapshot_id` 的步骤注入同一 id。
- 默认严格 fail-fast：任一步 `ok!==true`、`effect!==confirmed`、`actionSent!==true`、快照被清/替换/标记过期、generation 变化或宿主 abort 即停止，不重试非幂等动作。
- 输出 `batch:{steps,completed,failed,stoppedAt,dryRun,allDone,...}`；`ok:true` 仅当所有步骤完成。每个步骤项含 `index/tool/ok/effect/actionSent/dispatchStatus/retry/code` 与安全后置摘要（`readback` 只含状态/长度/exact，`post_observe` 只含状态/标志/staleKind，`verification` 只含状态/稳定/结果计数与状态分布，`pixel_verification` 只含状态/像素统计），不含原始 `expect`/`observed` 或正文。

## 5. 运营

### 5.1 `computer_verify`

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `window_id` | integer | **是** | — | 目标窗口 |
| `expect` | string | **是** | — | 1–8 条谓词 JSON（AND） |
| `pid` | integer | 否 | 解析 | 目标 pid |
| `include_screenshot` | boolean | 否 | `false` | 附最终截图作为证据，不参与判定 |
| `visual_expect` | string/array | 否 | — | 可选视觉谓词（需 `visualEnhance:"auto"`；与 `expect` 至少提供一个）：`text_contains`/`text_absent`（WinRT OCR 当前窗口截图，默认忽略大小写；与 observe 共用密码/Document 矩形脱敏，敏感区域无法确定返回 `unavailable/redaction_unavailable`，OCR 截断或脱敏未命中返回 `unknown`（`ocr_truncated`/`ocr_redacted`），不判 satisfied）、`region_changed`（首次抓基线返回 unknown；基线绑定代次/pid/window/区域/TTL，stop/resume/代次变化清理，`no_baseline`/`region_mismatch` 丢弃旧条目并重抓返回 `unknown/baseline_captured`；之后比较 `changed/unchanged/undecidable/unavailable`）。结果在 `visual` 字段；unknown/unavailable 不算成功 |

`expect` 示例：

```json
[
  { "element": { "selector": { "role": "按钮", "label_contains": "确定" }, "exists": true } },
  { "window": { "exists": true, "bounds": { "x": 0, "y": 0, "width": 100, "height": 50, "tolerance_px": 10 } } }
]
```

- `unknown` 永不算成功（fail-closed）；`exists` 仅接受 true，缺失返回 unknown。
- 输出 `status`、`stable`、`results`、`visual`（可选）；`unknown/unavailable` 永不算成功；用于代替截图猜状态。
- 仅传 `visual_expect` 时不调用驱动 `verify_state`；只做本地 OCR/像素比较。
- cua-driver 0.87+ 无 `verify_state`：`computer_verify` / `computer_wait_for` / `expect_effect` 改由插件本地只读等价求值（`list_windows` + 独立 session `get_window_state`，不替换主动作快照 token）：元素谓词支持 `selector.role`（规范英文大小写不敏感 + 中文角色别名）/`label_contains`（大小写不敏感）、`exists`/`enabled`/`selected`/`value_equals`；窗口谓词支持 `exists`/`bounds`（`tolerance_px` 默认 0、最大 100，bounds 取 `list_windows` 窗口外框）。可选谓词字段 `null` 视同缺省（对齐驱动）；文档正文等不可信区域（Document/TextArea）不参与元素匹配：命中不可信元素，或窗口含不可信区域且无可信匹配（缺失无法证明）→ `unknown(untrusted_source)`（不把自输入文本当证据，与 0.52 驱动一致）；可信元素无匹配 `exists:true` → `unknown(observation_unavailable)`；缺字段/不支持值（如无 selected/value 的元素）→ `unknown(unsupported_predicate)`；非法谓词形状（空 selector、同时给 element+window 等）→ `unknown(invalid_predicate)`；`enabled`/`value_equals` 不符 → `unsatisfied`；窗口不存在 → `unsatisfied`；`list_windows`/`get_window_state` 异常 → `unknown`。本地为单次只读采样（不模拟驱动 `stable_samples` 等待），元素上限 2000（超出可能 unknown，不误报 satisfied）；0.87 串行 MCP 下，pid 已知且仅元素谓词时直接 `get_window_state`（省一次 `list_windows`，取树失败回退原路径），`wait_for` 轮询间隔按上次验证耗时自适应（不小于 `pollMs`）；`include_screenshot` 仍附 PNG 证据图；`unknown` 永不算成功。

### 5.2 `computer_wait_for`

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `window_id` | integer | **是** | — | 目标窗口 |
| `expect` | string | **是** | — | 同 `computer_verify` |
| `pid` | integer | 否 | 解析 | 目标 pid |
| `timeoutMs` | integer | 否 | `10000` | 总超时，1–60s |
| `pollMs` | integer | 否 | `1000` | 轮询下限，最小 250ms |
| `visual_expect` | string/array | 否 | — | 同 `computer_verify`（共用 OCR 脱敏与截断/脱敏未命中 fail-closed；`region_changed` 基线随代次/清理失效并自动重抓）；每次轮询重新求值 |

全部谓词满足即返回（含 `attempts`/`waitedMs`）；超时返回最后一次状态，`ok:false`，不伪装成功。每次验证本身是秒级 UIA 走查。

### 5.3 `computer_clipboard`

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `action` | string | **是** | — | `read` / `write` |
| `text` | string | 否 | — | `write` 必填 |

- `write` + `computer_key("ctrl+v")` 是长文本/特殊字符最可靠的粘贴流。
- `read` 返回系统剪贴板真实文本，带隐私注记；不要转述。

### 5.4 `computer_menu`

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `window_id` | integer | **是** | — | 目标窗口 |
| `path` | string \| string[] | **是** | — | 逐级菜单路径，如 `["文件","另存为"]` 或 `"文件/保存"`、`"文件->保存"`、`"文件→保存"` |
| `pid` | integer | 否 | 解析 | 目标 pid |

- 只对已打开/可实时解析的菜单有效；关闭的菜单先点菜单栏项，再观察弹出菜单。
- fail-closed：缺失/歧义/禁用/结构不匹配即失败，绝不回退像素。
- 只有 `effect:"confirmed"` 才算成功；`effect:unverifiable`/缺失都报“未确认”，不要重复调用。
- `nativeMenus:auto`（默认 off）：驱动结构化拒绝后，对顶层窗口经典 Win32 HMENU 精确解析路径并 `PostMessage(WM_COMMAND)`；回执 `route=win32-hmenu`、`effect:unverifiable`，只证明投递。
- 只支持标准 HMENU 叶子命令；WinForms `MenuStrip`/WPF/WinUI 返回 `no_hmenu`，不要改用坐标点击。同层同名/禁用/分隔符/owner-draw/最终项含子菜单都拒绝。
- 原生超时表示 `WM_COMMAND` 可能已发送；不要重复同一路径，先 `screen_observe`。

### 5.5 `computer_hover`

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `x` / `y` | integer | **是** | — | 默认窗口截图坐标；`real=true` 时是屏幕坐标 |
| `pid` | integer | 否 | — | 默认覆盖层模式需要 |
| `window_id` | integer | 否 | — | 默认覆盖层模式需要 |
| `real` | boolean | 否 | `false` | `true` 移动真实 OS 指针 |
| `relative` | boolean | 否 | `false` | 默认覆盖层模式下 `x/y` 为窗口 0–999 千分比；`real=true` 不支持 |

实验性：默认只移动虚拟覆盖层；WinForms 按钮 MouseEnter 已在 probe-ops 窄验证，工具提示/悬停菜单是否触发仍取决于应用。`real=true` 属于系统输入：受 `autonomy.realPointer`（子 Agent 默认拒绝/guarded 询问）与 `autonomy.systemInput`（`deny` 拒绝、`ask` 会话级批准）约束；`systemInput=deny` 时虚拟悬停仍可用。

### 5.6 `computer_stop`

无参数。结束驱动会话并锁存全部桌面操作（含观察/动作/应用）；停止插件侧持久 helper（后台输入、UIA/password/privateDrag sidecar）并停止持久 MCP transport；清空快照与输入未确认状态。dispatcher 自身仍可进入，以便 `computer_resume` 解锁；隐藏工具自己的闸门仍拒绝。全局输入安全锁存保留到 resume（stop 本身不清除）。

### 5.7 `computer_resume`

无参数。唯一解锁路径；预热会话并重建 MCP transport（下一次驱动调用会重新 `start_session` 握手）。成功解锁时同时清除全局输入安全锁存；解锁后快照为空，必须先 `screen_observe` 再操作。驱动失败时保持锁存并返回 `ok:false`。

### 5.8 `computer_popup`（可选只读弹窗，隐藏工具）

> 需 `visualEnhance:"auto"`；默认 off 返回 `[visual_enhance_disabled]` 且零 helper。只读：不点击、不输入、不建立/替换快照。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `action` | string | 否 | `list`（默认）枚举目标 pid 的可见顶层自有弹窗（排除指定主窗；返回 hwnd/title/className/owner/rect/actionable）；`capture` 校验 hwnd 属于目标 pid 且为可见顶层窗口后截取 PNG |
| `pid` | integer | 否 | 目标 pid（`list`/`capture` 缺省当前快照 pid；`capture` 无 pid 且无快照 pid 时拒绝） |
| `exclude_window_id` / `window_id` | integer | 否 | `list` 排除窗口 id（默认当前快照窗口） |
| `hwnd` | integer | capture 是 | `capture` 目标弹窗句柄 |
| `ocr` | boolean | 否 | `capture` 时可对弹窗截图做 WinRT OCR；只返回摘要 `{status,source,lineCount,truncated}`，不回显 OCR 原文行 |

- `actionable=true`（驱动 `list_windows` 可寻址）时返回其 `window_id` 并提示先 `screen_observe(window_id=...)` 取正常快照后再动作；`actionable=false` 仅只读报告，不提供直接点击/输入。
- `capture+ocr` 输出 `ocr:{status,source,lineCount,truncated}` 摘要（不含 `lines`），`result` 只给行数/截断提示；完整脱敏文本经可寻址弹窗的 `screen_observe(window_id=..., ocr:true)` 获取。
- 失败返回 `[popup_scan_unavailable]`/`[popup_capture_unavailable]`（跨 pid/隐藏/非顶层目标返回结构化 `hwnd_not_target`，不截图/不调用 OCR）；输出图片块需宿主 attachments。

## 6. 委派与入口

### 6.1 `computer_task`

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `goal` | string | **是** | — | 操作目标（含路径/名称等要素） |
| `success_criteria` | string | 否 | — | 完成判据 |
| `constraints` | string | 否 | — | 附加约束 |
| `timeout_min` | integer | 否 | 配置 `5` | 1–60；到点取消 |
| `model` | string | 否 | 继承当前 | 子 agent 模型 |
| `model_effort` | string | 否 | 继承当前 | 推理档 |

- 把多步/高噪声操作交给一次性子 agent；主上下文只收 `ok/summary/evidence`（summary ≤300 字，evidence ≤5 条）。
- 每 Agent 预算 `maxTaskCalls`（默认 3）；`0` 仍回退 3。
- **不是沙箱**：dsh 0.2.2 的 `startActivation` 没有 `toolFilter`，子 agent 可能拥有与父会话同级能力；回执会写明。
- **自治策略**：`autonomy.subagents.delegation=deny`、`mode=locked` 或子 Agent 再次委派会被拒绝（`[policy_delegation_denied]`）；子 Agent 不能移动真实指针（默认 deny），也不能申请 guarded 批准。
- 宿主未提供子 agent 能力时返回委派配方，不执行操作。
- 输出 `structured`（`{ok, summary, evidence}`）或 null；拿到结果后建议 `computer_verify`/`screen_observe` 复核。

### 6.2 `computer_do`

| 参数 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `action` | string | **是** | — | `call`/`catalog`/`status`（`expand` 模式另含 `expand`） |
| `tool` | string | 否 | — | `call` 的隐藏工具名 |
| `args` | object | 否 | — | `call` 的参数对象 |
| `query` | string | 否 | — | `catalog` 关键词 |
| `groups` | string[] | 否 | — | 仅 `expand` 模式：`observe`/`actions`/`apps`/`verify`/`ops`/`task` 子集，省略=全部 |

见 §2。输出 `tool`/`surface`/`tools`/`scope`/`data`，`screen_zoom`/native 还可能带 `image`。`action="status"` 还显示自治策略（mode/名单数量/真实指针/委派）、全局输入安全锁存（若有）与检测到的官方 CU provider 冲突提示（官方 `computerUse` provider 来源见 [CU-COMPARE](CU-COMPARE.md#11-官方-computer-use定义与引用)）；策略语义见 [AUTONOMY](AUTONOMY.md)。

## 7. 选择指南

按目标/框架条件与任务族选择能力路线见 [CAPABILITY-MAP](CAPABILITY-MAP.md)（条件类 × 任务族 × 25 工具能力目录；单一数据源 `lib/capabilityCatalog.js`，也可用 `computer_do({action:"catalog", query:"canvas"})` 等查询）。本节只保留工具级速查：

- 原生 UIA 控件：先 `screen_observe(mode:"ax")`，动作优先 `element`，坐标兜底。
- Canvas/自绘/树空：`screen_observe(mode:"native")` + `screen_zoom`/`from_zoom`；`vision` 用于主模型不支持图片时。
- 长文本/特殊字符：`computer_clipboard(write)` + `computer_key("ctrl+v")`（组合键自动前台）。
- 状态等待/确定性断言：`computer_wait_for` / `computer_verify`；`unknown` 不算成功。
- 脏桌面切窗：`computer_activate`（不要点任务栏/反复 Alt+Tab）；多步高噪声任务：`computer_task`（结果仍需主 agent 复核）。

## 8. 常见反模式

1. 用 `window` 传数字 window_id（应使用 `window_id`）。
2. 先 `ax` 再 `native`，然后沿用旧 `snapshot_id`；同一 Agent 的快照是单例，后一次观察已替换。
3. `query` 后直接动作；query 只读且会清除旧快照。
4. 按模型预览尺寸估坐标；`@(x,y)` 是原图像素，预览可能缩放。
5. 对 Explorer 文件项后台单击；会打开文件，单选用 `foreground=true`。
6. 无条件加 `foreground=true`；更慢且移动指针，只在需要真实焦点时用。
7. 对 `unverifiable` 结果立即重放非幂等动作（点击/拖拽/保存）；先 observe/verify。
8. 在密码框用 `computer_type`/`computer_set_value`；会被硬拒。坐标输入无法预知密码框，保护不生效。
9. 把 `computer_task` 当沙箱；它不限制子 agent 工具集。
10. 改工具参数名后不跑 schema conformance；宿主会严格校验输出，参数错会被拒绝。

## 9. 输出与结构化字段

所有工具都返回 `ok` + `result`。`computer_do` 还会把内层结构化字段挑到 `data`：

| 字段 | 来源 |
|---|---|
| `crop`/`fromZoom`/`screenOrigin`/`coordinateSpace` | `screen_zoom` |
| `status`/`stable`/`results` | `computer_verify` / `wait_for` |
| `apps` | `app_list` |
| `structured` | `computer_task` |
| `text` | `computer_clipboard` |
| `pid`/`window_id` | `app_launch` / `computer_activate` |
| `readback`/`post_observe`/`verification`/`pixel_verification` | 动作后可选参数 |
| `batch` | `computer_batch` |
| `popup`/`ocr`/`annotations`/`visual`/`imageHash`/`imageSkipped`/`frameInfo` | 观察/验证/弹窗/视觉增强 |

`screen_observe` 的 `elements[].x/y` 与文本 `@(x,y)` 必须同空间（window-screenshot-px）；不一致属于 bug。

## 10. PTC / `run_code`

- PTC 的 SDK 只绑定**直接可见**的工具；`dispatcher` 下只有 `computer_do` 与 `screen_observe`。
- 隐藏工具不会出现在 SDK 里，必须 `tools.computer_do({action:"call", tool, args})`；`tools.computer_task` 为 `undefined` 是预期行为。
- `native` 图片作为 deferred context 交给主模型；`computer_do` 会透传 `image`。
- `ptcBridge:on` 时额外声明 `computer_cua`（见 §11）；它不是 provider，不进入 catalog，也不能经 `computer_do` 路由。

## 11. `computer_cua`（PTC 专用，可选）

> 仅在 `ptcBridge:on` 且当前 Agent 使用 `ptc` preset 时声明；默认 25 工具面不变。
> 完整对象层/协议/能力矩阵见 [PTC](PTC.md)。

### 11.1 参数

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `method` | string | 是 | `getCapabilities/listApps/findApps/getApp/listWindows/getState/activate/listActions/invoke/setValue/typeText/pressKey/mouseMove/click/drag/screenshot/show/scroll/performAction/selectText/paste`；`sendKeyEvent` 仍缺口，会被识别并返回诊断 |
| `params` | object | 是 | 方法参数；未知键由协议层拒绝 |

### 11.2 核心方法

- `getCapabilities`：平台、权限、`methods`、`methodSupport`（缺口状态/替代路径）、`systemInput/systemPointer`（反映 `autonomy.systemInput`/`realPointer`）、`systemInputMode`（`foreground`/`approval`/`disabled`）、`systemInputPolicy`（`auto`/`ask`/`deny`）。
- `listApps` / `findApps` / `getApp` / `launchApp`：运行中/已安装应用；`getApp` 返回 `appHandle: pid:<n>`；`launchApp` 显式启动并同时传递 `name`/`bundle_id`/`launch_path` 身份。
- `listWindows` / `getState`：窗口 bounds、AX 树文本、`snapshotId`、`elements`、`changes`。
- `listActions` / `getActionSchema` / `invoke` / `setValue`：元素动作；元素 ID 必须是 `<snapshotId>:<index>`。
- `typeText` / `pressKey`：无匹配快照时自动观察绑定窗口；`useSystemInput:true` 映射前台。
- `selectText`：UIA `TextPattern` 查找并 Select；按 `computer_key` 走同一 `autonomy` 重授权，策略拒绝不调用 helper；拒绝密码元素/候选（`CAPABILITY_UNAVAILABLE`，`details.code=password_protected`）；无 pattern/找不到文本或 helper 不可用时诊断。
- `paste`：text-only；写剪贴板 + 400ms 有界沉降 + Ctrl+V（规避 Windows 剪贴板争用/WPF `CLIPBRD_E_CANT_OPEN`，EVIDENCE §97/§98），覆盖且不恢复，不自动重试；回执 `clipboardOverwritten:true`。
- `mouseMove` / `click` / `drag`：默认虚拟覆盖层；`useSystemInput:true` 映射真实指针（mouseMove）或前台（动作），`relative`/modifier/holdMs 透传；官方 `0.4.0-alpha.1` 风格的 `normalized:true` 在 PTC 对象层映射为内部 `relative:true`（`normalized:false`/省略为像素；与 `relative:true`/`elementId` 互斥，坐标须 0–999 整数），`scroll` 同样支持；`mouseMove({moveBy:true})` 返回 `CAPABILITY_OPTION_UNAVAILABLE` 与替代路径；不近似实现。`paste` 的 Ctrl+V 与组合键走同一 `autonomy.systemInput` 策略。
- `screenshot`：返回 `data` base64 + `attachment` + 像素尺寸；render 输出模型图片块。
- `show`：Win32 `SW_SHOWNOACTIVATE` 非激活恢复；返回 `windowId`/`foregroundChanged`。
- `scroll`：UIA `ScrollPattern` 点滚动；无 pattern/不可滚返回 `CAPABILITY_UNAVAILABLE` + `computer_scroll`/PageDown 替代。
- `performAction`：仅 `Invoke` 与 `ValuePattern.SetValue`；其他 action 返回 `CAPABILITY_UNAVAILABLE` + `availableActions`。

### 11.3 输出与错误

- 成功返回官方 Computer Use 协议形状 JSON（数组或对象；协议来源见 [PTC](PTC.md) §1 与 [CU-COMPARE](CU-COMPARE.md#11-官方-computer-use定义与引用)）；失败抛 `CODE: message`，PTC 中表现为 tool rejection。
- 动作回执带 `actionSent`、`dispatchStatus`（accepted/possibly_sent/not_sent）、`retry`（reobserve/retry/never）、`effect`/`delivery`；`dispatched:true` 不等于效果发生。
- 缺口方法：`sendKeyEvent` 返回 `CAPABILITY_UNAVAILABLE`，`details` 带 `method/status/reason/alternatives/probe`。
- 以下缺口也返回 `CAPABILITY_UNAVAILABLE`（带 `availableActions`/替代）。具体包括：`performAction` 的未映射 action、`scroll` 的无 ScrollPattern 目标、`selectText` 的 `text_pattern_missing`。
- 选项缺口：`CAPABILITY_OPTION_UNAVAILABLE`（middle click、`holdMs`+双击、html paste、`details`、`mouseMove.moveBy:true` 等）。
- 新错误映射：`normalized`/`elementId`/`relative` 冲突、越界比例坐标、未知键 → `INVALID_ARGUMENT`；`systemInput=deny/ask` 拒绝 → `POLICY_DENIED`；严格前置激活失败 → `SYSTEM_INPUT_ACTIVATION_FAILED`（`details.actionSent:false`/`dispatchStatus:'not_sent'`/`retry:'reobserve'`）；全局输入锁存 → `INPUT_CLEANUP_SUSPECT`。
- `inputGapMs>0` 且最近键鼠仍活跃，或默认真实输入活动准入/发送前 `preSendGuard` 检测到外部用户活跃（显式/默认 <1000ms、同窗自动/长手势 <1500ms；精确 `capturedAtUtc` 归属，歧义 fail-closed；120ms 双采样不稳定同样拒绝）：`USER_ACTIVE`，本次未发送；自动升级目标不在前台一律 `FOREGROUND_CONTENDED`（不按空闲时长抢前台；目标已前台但外部活跃为 `USER_ACTIVE`）；发送后被用户/外部抢占为 `FOREGROUND_PREEMPTED`（`actionSent:true`/`possibly_sent`，不重试、不抢回）。
- 快照/策略/stop 错误：`OBSERVE_REQUIRED`、`STALE_SNAPSHOT`、`POLICY_DENIED`、`OPERATION_LOCKED`。

### 11.4 约束

- 不注册 `computerUse` provider，不提供 `cuaAccess`/权限页。
- 单 Agent 单快照：同一 Agent 内切换应用/窗口后旧元素 ID 失效；不同 Agent 隔离。
- `show`/`scroll`/`paste`/`selectText` 是 direct native 动作，使用同一 `autonomy` 策略重新授权（`show` 套 `computer_activate`，`scroll` 套 `computer_scroll`，`paste` 与 `selectText` 按 `computer_key`）；`selectText` 还拒绝密码元素/候选（`details.code=password_protected`）；此时返回 `CAPABILITY_UNAVAILABLE`。`show` 失败/仍最小化时如实报告，`scroll` 无 pattern 时诊断。`show`/UIA `scroll`/`selectText` 不属于 `autonomy.systemInput` 范围（`paste` 的 Ctrl+V 属于）。
- `sendKeyEvent` 不近似；`performAction` 仅窄子集；`paste` 覆盖剪贴板且 text-only（写后 400ms 沉降，长剪贴板锁仍可能失败）。
- 所有动作仍受 `autonomy`、stop 锁存、重复抑制与 Windows 投递阶梯约束。
