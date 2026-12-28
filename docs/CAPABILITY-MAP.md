# CAPABILITY-MAP — 能力—应用面：能力目录、应用条件与任务路由

> 目的：给出一份结构清晰、可校验的“能力—应用面”：能力目录（能力是什么、在闭环哪一步、默认姿态、工具/功能点、证据与限制）、应用面两层（目标/框架条件类 × 任务族）、每类应用的首选/备选/条件/避免/未验证路由，以及模型在 `computer_do` 中的查询入口。
> 读者：维护者、评测者、集成者，以及需要决定“某类应用该走哪条能力路线”的模型与工具使用者。
> 状态：当前参考（规范性分类；单一来源 `lib/capabilityCatalog.js`，校验见 `tests/capability-catalog.test.mjs`）｜最后核对 2026-12-18。当前能力目录 **24 个能力 / 9 个条件类 / 9 个任务族**；不新增工具、不改变默认配置或可见工具面（25 工具；dispatcher 2/23；hybrid 7/18；expand 分组不变）。
> 相关：[DESIGN-PRINCIPLES](DESIGN-PRINCIPLES.md)（判据与准入门禁）· [TOOLS](TOOLS.md)（工具/参数契约）· [WINDOWS](WINDOWS.md)（Windows 机制与框架表）· [AUTONOMY](AUTONOMY.md)（零审批与策略）· [PTC](PTC.md)（对象桥）· [BACKGROUND-INPUT](BACKGROUND-INPUT.md)（实验输入）· [ENHANCEMENTS-AB](ENHANCEMENTS-AB.md)（真实模型实测）· [VERIFICATION](../VERIFICATION.md)（当前验证矩阵）· [docs/README](README.md)（文档索引）。

## 1. 定位与分工

### 1.1 三层阅读路径

| 问题 | 权威文档 |
|---|---|
| 这个功能/能力该不该存在、默认该不该开、证据要到哪一级？ | [DESIGN-PRINCIPLES](DESIGN-PRINCIPLES.md) §4–§7 |
| 某种目标/框架条件或任务族应该走哪条能力路线、哪些要避免/未验证？ | **本文 §2–§4**（数据源 `lib/capabilityCatalog.js`） |
| 某个工具的参数、返回值、错误码与行为契约？ | [TOOLS](TOOLS.md) · [ERRORS](ERRORS.md) |
| 某个 Windows 框架/输入通道为什么这样处理、有哪些实测边界？ | [WINDOWS](WINDOWS.md) · [BACKGROUND-INPUT](BACKGROUND-INPUT.md) |

本文是**应用路由的单一权威**：[TOOLS](TOOLS.md) §7 只保留简短工具级速查并指向本表；[WINDOWS](WINDOWS.md) §3 保留框架机制细节并标注对应条件类 ID。`domain`/`group` 仍由 `lib/toolCatalog.js` 与 `lib/dispatcher.js` 驱动守卫、策略、展开分组，本文的分类层不改变它们。

### 1.2 与 eval 分类的关系

`evals/coverage.json` 的 `majorApps`（Notepad/Explorer/Paint/Calculator/PowerPoint/Excel/browser/PDF/WinForms/Canvas/Word 等）与热点（`uia-element`/`pixel-zoom`/`native-dialog`/`office-ooxml`/`browser`/`multi-app`/`dirty-desktop`/`security-semantics`/`recovery`/`background-input`/`windows-specific`/`accessibility`）用于**任务覆盖与证据归属**；本文的条件类/任务族用于**能力选择与路由**。两者不互相替代、也不在本次改写：同一产品会落入不同条件类（例如 Win11 记事本属 `xaml-winui`，经典记事本/计算器按实际框架归类），同一 eval 热点可对应多个条件类或任务族。需要证据时回到 `evals/`、[VERIFICATION](../VERIFICATION.md) 与 [ENHANCEMENTS-AB](ENHANCEMENTS-AB.md)，不要把分类标签当作“已验证”。

### 1.3 术语

- **能力（capability）**：按“能做什么”聚合的能力条目（如 `observe.visual`），可跨多个工具/参数；不是新工具。
- **条件类（condition）**：目标/框架与难度条件（如 `canvas-self-drawn`、`modal-surface`）。
- **任务族（task family）**：用户意图/任务形态（如 `form-entry`、`batch-sequence`）。
- **路由角色**：`primary` 首选、`fallback` 备选/降级、`conditional` 需 opt-in 或特定条件、`avoid` 已知反模式、`unverified` 未验证缺口。
- **默认姿态**：`default-on` 默认生效、`param-opt-in` 参数启用、`config-opt-in` 配置启用（常配隐藏工具）、`additive-metadata` 加性字段、`not-exposed` 未暴露。

## 2. 能力目录

数据源：`lib/capabilityCatalog.js`（`CAPABILITY_SURFACE_VERSION=1`，冻结纯数据）。能力按能力族分组；`tools` 引用 25 工具面（`computer_cua` 是 PTC 专用可选工具，不计入 25）；`features` 是参数/能力点；限制只记录当前已知边界，详细契约见 [TOOLS](TOOLS.md)。

### 2.1 感知（perceive）

| ID | 能力 | 闭环步骤 | 契约面 | 默认姿态 | 工具 / 功能点 | 证据 | 已知限制 |
|---|---|---|---|---|---|---|---|
| `observe.snapshot` | 窗口定界与快照观察 | observe/decide | information/state | 默认生效 | screen_observe；window, window_id, mode, query, maxElements, diff, force, identity, is_password | L1+L2+L4 | 像素/自绘目标坐标点击为 best-effort（A7）；query 只读且会清除旧动作快照；desktop-visual 回退只可观察、不可直接动作 |
| `observe.bounded` | 有界观察、降噪与差分 | observe/decide | information | 默认生效 | screen_observe；maxElements, observeDedup, diff, detail, depth, max_nodes, imageHash, imageDedup, force_image | L1+L3+L4 | detail+max_nodes 为联合臂，总 prompt 仅 −7.6%（固定前缀与缓存占主导）；max_nodes 截断上限外的元素，需按任务调整；imageDedup 尚未做真实模型 A/B，默认 off；默认 maxElements=120 对超大 AX 树仍可能偏大 |
| `observe.visual` | 截图、缩放与像素几何 | observe/decide | information | 参数 opt-in | screen_observe, screen_zoom；mode:native, mode:vision, frame_info, from_zoom, relative, imageHash, capturedWidth, deliveredWidth | L1+L2 | native/zoom 需当前模型声明 image 输入；zoom 宽 ≤500px 且有损 JPEG（0.87 本地裁剪为无 padding/缩放的 PNG 区域）；文本优先 native；混合 DPI 像素点击 best-effort（A7）；DWM frame_info 仅诊断，未接入坐标修正；多显示器未验证；nativeImage:compact 当前驱动不可用 |
| `observe.augment` | 视觉增强（OCR / SoM 标注） | observe/decide | information | 配置 opt-in | screen_observe；ocr, annotate, visualEnhance | L2+L3+L4 | 需 visualEnhance:auto；默认 off 零 spawn；OCR 仅作观察补充，不建编号、不用于自动输入；文本谓词与弹窗走同一敏感矩形脱敏，OCR 截断/脱敏未命中按 fail-closed 返回 unknown；SoM 在 4×4 任务 3/3 vs 3/3、billable +379%、wall +622%，暂不推荐；helper 冷启动约 1.1–1.4s |
| `observe.popup` | 只读弹窗观察 | observe/decide | information/safety | 配置 opt-in | computer_popup；popup, list, capture | L1+L2 | 需 visualEnhance:auto；只读，不点击/输入/建立快照；capture 校验 hwnd 属于目标 pid 且为可见顶层窗口；capture+ocr 只返回状态/行数/截断摘要，不回显原始 OCR 行；可寻址弹窗仍需 screen_observe(window_id=...) 后动作 |

### 2.2 信息/路由（interface）

| ID | 能力 | 闭环步骤 | 契约面 | 默认姿态 | 工具 / 功能点 | 证据 | 已知限制 |
|---|---|---|---|---|---|---|---|
| `interface.dispatcher` | 工具面与能力路由 | decide | information | 默认生效 | computer_do；call, catalog, status, expand, surfaceMode | L1+L2+L4 | 默认 dispatcher 2 可见/23 隐藏；hybrid 7/18；expand 为 opt-in 且主路由矩阵未完成；工具列表会话内稳定以保护 prompt cache；catalog 只列隐藏工具；能力/应用查询返回路由视图，不改变 25 工具面 |

### 2.3 行动（act）

| ID | 能力 | 闭环步骤 | 契约面 | 默认姿态 | 工具 / 功能点 | 证据 | 已知限制 |
|---|---|---|---|---|---|---|---|
| `act.pointer` | 指针点击（左/双击/右键） | act/receipt | action | 默认生效 | computer_click, computer_double_click, computer_right_click；element, x/y, relative, from_zoom, modifier, count, hold_ms, foreground, post_actions | L1+L2+L4 | 像素/混合 DPI 落点 best-effort（A7）；element 路径优先；非标准模态/Button 仍可能受 UIA 30s 阻塞影响（上游 #5012）；Explorer 文件项单选用 foreground=true；native-dialog 快照仅支持 element 单次左键；hold_ms 在 0.52.13 fail-closed |
| `act.text` | 文本输入与值设置 | act/receipt | action | 默认生效 | computer_type, computer_set_value；text, element, value, readback | L1+L2 | type 为追加语义；预填字段优先 set_value 覆盖；密码框硬拒；坐标输入无法预知密码框；无回读控件不刷新/清空快照；B0 WM_CHAR 为实验 opt-in |
| `act.key-scroll` | 键盘与滚动 | act/receipt | action | 默认生效 | computer_key, computer_scroll；key, foreground, direction, amount, element | L1+L2 | 组合键自动前台；win/super/meta 不支持（fail-closed）；XAML/WinUI 组合键可能超时；xamlKeyFallback/xamlPressFallback 默认 off；滚动无 element 时需快照窗口当前焦点 |
| `act.drag` | 拖拽 | act/receipt | action | 默认生效 | computer_drag；from_x/from_y, to_x/to_y, duration_ms, steps, button, dwell_ms, modifier, from_zoom, relative, engine | L1+L2 | 仅坐标、无元素锚点；A11 手势原语缺失；私有拖拽不支持 from_zoom；Excel/PPT drop 仍 BLOCKED；标题栏拖动会移动窗口并清快照；非幂等不自动重试 |
| `act.batch` | 受控批处理 | act/receipt | action | 配置 opt-in | computer_batch；steps, dry_run, allow_unverified, snapshot_id | L4（指导式） | 需 batchMode:on，默认 off；仅白名单动作、1–24 步；真机 set_value/click 常 unverifiable，需显式 allow_unverified；无指导可发现性未测；不用于探索/分支；supersession:enforce 下后续步骤可能被消费而停止 |
| `app.window` | 应用与窗口上下文 | act/decide | action/information | 默认生效 | app_list, app_launch, computer_activate；name, bundle_id, launch_path, bring_to_front, window_id | L1+L2 | app_launch 子进程完整性取决于驱动/路径；高 IL 残留不按进程名清理；启动/激活后仍需 screen_observe 取快照；computer_activate 不启动/关闭应用、不恢复原前台 |
| `ops.clipboard` | 剪贴板读写与粘贴流 | act/receipt | action/safety | 默认生效 | computer_clipboard；read, write, text | L1+L2 | read 返回真实剪贴板文本，隐私敏感；locked 策略拒绝；write 覆盖剪贴板；PTC paste 不恢复 |
| `ops.menu` | 菜单路径调用 | act/receipt | action | 默认生效 | computer_menu；window_id, path | L1+L2 | 只对已打开/可实时解析的菜单有效；fail-closed；nativeMenus 默认 off，仅经典 HMENU 支持；MenuStrip/WPF/WinUI 不支持；只有 effect=confirmed 才算成功 |
| `ops.hover` | 悬停 | act | action | 默认生效 | computer_hover；x/y, real, relative, pid, window_id | L1 | 默认只移动虚拟覆盖层；tooltip/hover 菜单不保证；real=true 移动真实指针并受策略限制；显式 pid/window_id 受 hostWindowGuard 判定；仅屏幕坐标且无目标身份时保持无法判定边界；实验性，依赖应用响应 |
| `control.flow` | 等待、停止与恢复控制 | act/stop | action/state | 默认生效 | computer_wait, computer_stop, computer_resume；ms, stop, resume, input_cleanup_suspect | L1+L2 | computer_stop 锁存全部桌面工具并清快照；仅 computer_do 可进入 resume；输入安全锁存需 stop→resume/apply 解锁，不自动释放系统键鼠；computer_wait 仅本地等待，不证明状态达到目标 |

### 2.4 反馈/验证（feedback）

| ID | 能力 | 闭环步骤 | 契约面 | 默认姿态 | 工具 / 功能点 | 证据 | 已知限制 |
|---|---|---|---|---|---|---|---|
| `feedback.receipt` | 结构化回执、读回与动作后复核 | receipt/verify | feedback | 默认生效 | computer_click, computer_double_click, computer_right_click, computer_type, computer_set_value, computer_key, computer_scroll, computer_drag, computer_batch；actionSent, dispatchStatus, retry, staleKind, readback, post_observe, verification, pixel_verification, settle_ms, observe_after, expect_effect, verifyAfterAction | L1+L2+L4 | verifyAfterAction 默认 off（+2s），未做真实模型 A/B；unverifiable 不是成功；readback 只回状态/长度、不回显正文；trajectory 仅落盘 ACTION_META 白名单标量、安全后置摘要与分布计数，不含原始正文/expect/observed |
| `verify.state` | 状态与谓词验证 | verify | feedback | 默认生效 | computer_verify, computer_wait_for；expect, timeoutMs, pollMs, include_screenshot | L1+L2 | expect 谓词走驱动 verify_state（0.52 及以前）或插件本地只读三态等价（0.87+，独立 session 不替换快照 token、单次采样、元素上限 2000）；unknown/unavailable 永不算成功；wait_for 超时返回最后状态且 ok:false |
| `verify.visual` | 视觉与像素区域验证 | verify | feedback | 配置 opt-in | computer_verify, computer_wait_for, computer_click, computer_double_click, computer_right_click, computer_type, computer_set_value, computer_key, computer_scroll, computer_drag；visual_expect, verify_region, pixelEffect, text_contains, text_absent, region_changed | L1+L2 | 需 visualEnhance:auto；off 返回 visual_enhance_disabled 且零 spawn；text_contains/text_absent 共用 observe 敏感矩形脱敏，无法确定敏感区域返回 unavailable，OCR 截断/脱敏未命中返回 unknown（fail-closed）；region_changed 基线含代次/pid/window/区域/TTL，stop/resume 或跨代清理，no_baseline/region_mismatch 自动重抓；像素比较不可用只报 unavailable，不改动作回执；零阈值合法且要求 noise_at <= changed_at |

### 2.5 状态（state）

| ID | 能力 | 闭环步骤 | 契约面 | 默认姿态 | 工具 / 功能点 | 证据 | 已知限制 |
|---|---|---|---|---|---|---|---|
| `state.recovery` | 状态恢复、代次与过期语义 | reobserve/stop | state | 默认生效 | 跨工具；ttlMs, supersession, generation, window_changed, staleKind, inputUnconfirmed, inputCleanupSuspect | L1+L2 | 跨代/结构几何变化清快照；必须重新 observe，不能重放；手势类原语缺少对应清理语义（A11）；模态超时后的 UI 变化需等待后重新观察（上游 #5012） |

### 2.6 安全（safety）

| ID | 能力 | 闭环步骤 | 契约面 | 默认姿态 | 工具 / 功能点 | 证据 | 已知限制 |
|---|---|---|---|---|---|---|---|
| `safety.boundary` | 自治策略与安全边界 | act/stop | state/safety | 默认生效 | 跨工具；autonomy, blockedApps, sensitiveApps, allowedApps, password, hostWindowGuard, inputGapMs, host_window_protected, redaction | L1+L2 | 默认 auto 零审批；密码硬保护是唯一硬拒绝，坐标输入无法预知密码框；hostWindowGuard 覆盖快照动作与 PTC show/scroll/selectText/paste，显式目标按 pid/window_id 判定，computer_hover(real=true) 仅屏幕坐标且无目标身份时不误阻断（无法判定边界）；passwordScan:off 退化为启发式；observe/visual_expect/popup 共用 OCR 脱敏（popup 不返回原始 OCR 行） |

### 2.7 委派（delegate）

| ID | 能力 | 闭环步骤 | 契约面 | 默认姿态 | 工具 / 功能点 | 证据 | 已知限制 |
|---|---|---|---|---|---|---|---|
| `delegate.task` | 子 Agent 委派 | decide/act | action | 默认生效 | computer_task；goal, success_criteria, constraints, timeout_min, maxTaskCalls | L1+L2 | 不是沙箱；子 agent 工具集受宿主能力限制；子 agent 默认不能移动真实指针/申请 guarded 询问；maxTaskCalls 预算；宿主无子 agent 时返回配方 |
| `delegate.ptc` | PTC 对象桥 | act/verify | action | 配置 opt-in | computer_cua；ptcBridge, getState, invoke, typeText, paste, selectText | L1+L2 | computer_cua 不在 25 工具面/catalog；仅 ptcBridge:on + PTC preset；sendKeyEvent 缺口、performAction 窄子集；无独立授权，复用同一策略 |

### 2.8 诊断（diagnostics）

| ID | 能力 | 闭环步骤 | 契约面 | 默认姿态 | 工具 / 功能点 | 证据 | 已知限制 |
|---|---|---|---|---|---|---|---|
| `diagnostics.audit` | 状态诊断与审计轨迹 | stop/reobserve | state/safety | 默认生效 | computer_do；status, diagnostics, verboseReceipts, trajectoryFile | L1+L2 | status 文本较长，宿主可能截断；结构化 diagnostics 含能力面摘要；trajectory 默认关闭，文本只记长度/哈希摘要，结构化字段限 ACTION_META 白名单与安全后置摘要，不含原始正文；不能替代真机/模型 A/B 证据 |

## 3. 应用面：条件类与任务族

### 3.1 条件类总览

条件类描述“目标/框架与难度条件”，决定默认输入通道与证据边界。

| ID | 名称 | 识别线索 | 别名 | 文档 |
|---|---|---|---|---|
| `native-uia` | 原生 Win32 / WinForms / WPF（标准 UIA） | AX 树含按钮/编辑框/菜单项/列表；element token 可定位；标准 Win32/WinForms/WPF 窗口 | win32, winforms, wpf, uia, 原生控件, 原生应用 | WINDOWS.md, TOOLS.md |
| `xaml-winui` | XAML / WinUI 3 | WinUI3/XAML 应用（如 Win11 记事本、计算器）；hotkey 可能 4s 超时/AcceleratorKey 不可达；UIA ValuePattern 可用 | xaml, winui, winui3, xaml应用 | WINDOWS.md, TOOLS.md |
| `electron-webview` | Electron / Chromium / WebView2 | AX 树只有外壳或内容区稀疏；后台事件可能 background_unavailable；Electron/Chromium/WebView2 应用 | electron, chromium, webview2, webview, electron应用 | WINDOWS.md, TOOLS.md |
| `canvas-self-drawn` | Canvas / 游戏 / 自绘目标 | 无 AX 树或树稀疏；目标为像素/图像/自绘控件；Canvas/游戏/绘图应用 | canvas, 自绘, 画布, 游戏, 游戏画布 | WINDOWS.md, BACKGROUND-INPUT.md |
| `office-doc` | Excel / Word / PowerPoint 等文档应用 | Office 文档/表格/演示；单元格/形状/文本可能无逐项 UIA；保存/另存为/格式/拖拽任务 | office, excel, word, powerpoint, ppt, 办公软件 | WINDOWS.md, TRAJECTORY-ANALYSIS.md |
| `modal-surface` | 模态对话框（标准 #32770 / MessageBox 与非标准模态） | UIA 树为空/按钮为主；同 pid 的 #32770/MessageBox；动作期间模态阻塞或 30s 超时 | modal, dialog, 对话框, 模态, messagebox, modal-dialog | WINDOWS.md, ERRORS.md |
| `multi-window-dirty` | 多窗口 / 脏桌面 / 激活切换 | 多个同 pid 或不同 pid 窗口；桌面已有用户窗口/焦点不确定；需要切换/确认前台 | multi-window, multi-app, 多窗口, 脏桌面, 切换窗口 | WINDOWS.md, TOOLS.md |
| `system-shell` | 系统 shell 表面、高完整性 / UAC 限制 | 开始菜单/任务栏/Run/CmdPal/搜索宿主等 shell 表面；UAC/安全桌面或高完整性进程；外部启动器/安装器/系统设置 | shell, cmdpal, uac, elevated, 系统外壳, 高完整性, win+r | WINDOWS.md, AUTONOMY.md |
| `multi-display` | 多显示器 | 窗口跨屏/副屏；主屏外坐标、DWM/截图/缩放几何；当前未验证 | multi-monitor, 多显示器, 多屏 | WINDOWS.md, ../VERIFICATION.md |

### 3.2 条件类路由

**`native-uia` — 原生 Win32 / WinForms / WPF（标准 UIA）**

标准 UIA 树可定位控件；元素优先、坐标兜底。

- 首选（primary）：
  - `observe.snapshot`：screen_observe(mode:"ax")；window_id 精确选窗
  - `observe.bounded`：大树/长流程用 detail:"compact"、max_nodes、diff
  - `act.pointer`：点击家族优先 element；坐标兜底
  - `act.text`：预填字段 set_value；追加文本 type
  - `act.key-scroll`：key/scroll 绑定快照窗口；组合键自动前台
  - `verify.state`：computer_verify(expect=[...]) 只读断言
  - `safety.boundary`：密码框硬拒；autonomy/hostWindowGuard 默认生效
- 备选（fallback）：
  - `ops.menu`：精确菜单路径；nativeMenus:auto 仅经典 HMENU（默认 off）
  - `feedback.receipt`：unverifiable 时 expect_effect/observe_after 验证
- 避免（avoid）：
  - `observe.visual`：能用 element 时不要用坐标猜点

**`xaml-winui` — XAML / WinUI 3**

文本可用 UIA ValuePattern，但组合键/菜单路径常不可达；保存类操作改点控件。

- 首选（primary）：
  - `observe.snapshot`：先按 element 模式观察
  - `act.text`：指定 element 走 ValuePattern（set_value/type）
  - `act.pointer`：菜单栏项→观察弹出菜单→菜单项；保存类操作改点控件
  - `verify.state`：成功仍可能 unverifiable；用 verify/observe 复核
- 备选（fallback）：
  - `observe.bounded`：对话/菜单树用 detail/max_nodes 控制
- 条件（conditional）：
  - `act.key-scroll`：xamlKeyFallback:auto / xamlPressFallback:auto（默认 off）
  - `ops.menu`：invoke_menu 可能不可用；改点菜单栏项后观察
- 避免（avoid）：
  - `act.drag`：不要用坐标拖拽替代菜单/ValuePattern

**`electron-webview` — Electron / Chromium / WebView2**

内容区可能不暴露树；使用 native 截图 + element/像素，后台事件可能被静默丢弃。

- 首选（primary）：
  - `observe.snapshot`：window_id 精确选择窗口
  - `observe.visual`：native 截图 + element/像素点击；内容区可能无树
  - `act.pointer`：element 优先；坐标兜底
  - `act.text`：ValuePattern 或前台文本；注意丢字/错字
- 备选（fallback）：
  - `feedback.receipt`：后台静默失败时按回执改前台/重新观察
- 条件（conditional）：
  - `observe.augment`：visualEnhance:auto 下 OCR 补文字（仅观察补充）
  - `verify.visual`：OCR 文本/区域验证（共用脱敏；截断/脱敏未命中 fail-closed）
  - `ops.hover`：悬停/tooltip 为实验性，默认虚拟覆盖层
- 避免（avoid）：
  - `ops.menu`：菜单树不保证可解析，不要盲信菜单路径

**`canvas-self-drawn` — Canvas / 游戏 / 自绘目标**

无 AX 树；native/vision 截图 + zoom + 像素坐标，点击为 best-effort。

- 首选（primary）：
  - `observe.snapshot`：观察窗口与截图上下文
  - `observe.visual`：native/vision 截图 + screen_zoom + from_zoom；zoom 宽≤500px/有损
  - `feedback.receipt`：每次动作后看回执与画面变化
- 条件（conditional）：
  - `observe.augment`：OCR 仅补文本；SoM 未证明收益，默认 off
  - `act.pointer`：无 element 时坐标点击 best-effort（A7）
  - `act.drag`：坐标拖拽；私有引擎不支持 from_zoom
  - `act.key-scroll`：无 UIA 时可用 key/scroll；部分应用仅前台有效
  - `verify.visual`：verify_region/region_changed 或 OCR 文本谓词
- 避免（avoid）：
  - `verify.state`：无树目标不要依赖 UIA expect 断言

**`office-doc` — Excel / Word / PowerPoint 等文档应用**

网格/画布/文档常需坐标或快捷键；存在保存、格式与拖拽特定限制。

- 首选（primary）：
  - `observe.snapshot`：先确认窗口/文档状态
  - `observe.bounded`：大表格/长文档用 detail/max_nodes 或范围定位
  - `act.text`：set_value 覆盖；连续输入避免每格 observe（A14）
  - `act.key-scroll`：组合键自动前台；注意 XAML/Office 差异
  - `verify.state`：保存后核对标题/状态/存在性；OOXML 证据在 eval
- 条件（conditional）：
  - `act.pointer`：网格/画布坐标点击；Excel 单格/形状需 zoom/像素
  - `act.drag`：modifier/dwell 私有拖拽；Excel/PPT drop 仍 BLOCKED
  - `verify.visual`：可视区域/区域变化验证（visualEnhance:auto）
  - `observe.augment`：OCR 辅助读文档文字；文档区域按敏感矩形脱敏
- 避免（avoid）：
  - `act.batch`：Office 异步保存/对话框多，默认不批处理未确认序列

**`modal-surface` — 模态对话框（标准 #32770 / MessageBox 与非标准模态）**

UIA 可能为空或动作阻塞；标准模态有原生兜底，非标准模态仍可能 30s。

- 首选（primary）：
  - `observe.snapshot`：识别 native-dialog 按钮；只读按钮
  - `act.pointer`：element 单击（BM_CLICK 异步/未验证）；不要自动选 Yes/No
  - `verify.state`：点击后观察对话框是否关闭/结果状态
  - `feedback.receipt`：超时回执为未知：等待后重新观察，不连续重试
  - `state.recovery`：模态/结构变化后重新 observe
- 条件（conditional）：
  - `observe.popup`：visualEnhance:auto 只读 list/capture；可寻址弹窗改 screen_observe(window_id)
  - `verify.visual`：OCR 文本/区域变化验证弹窗内容（共用脱敏；截断/脱敏未命中 fail-closed）
- 避免（avoid）：
  - `act.key-scroll`：native-dialog 不支持键盘/滚动自动选择；需普通窗口重新观察

**`multi-window-dirty` — 多窗口 / 脏桌面 / 激活切换**

同 pid 多窗口或桌面已有用户窗口；用 window_id 精确选窗，切窗后重新观察。

- 首选（primary）：
  - `observe.snapshot`：window_id 精确匹配；不要用 window 传 window_id
  - `app.window`：app_list/app_launch/computer_activate；优先 activate 而非 Alt+Tab
  - `state.recovery`：同 Agent 快照单例；切窗后重新 observe；代次变化清快照
  - `feedback.receipt`：切窗/动作后读结构化回执
  - `safety.boundary`：hostWindowGuard、autonomy 策略；不碰宿主窗口
- 备选（fallback）：
  - `diagnostics.audit`：status/diagnostics 查当前模式与策略
- 避免（avoid）：
  - `act.key-scroll`：不要反复 Alt+Tab/点任务栏切窗

**`system-shell` — 系统 shell 表面、高完整性 / UAC 限制**

shell 表面、高完整性/UAC、外部启动器；不要依赖 Win+R 或绕过安全桌面。

- 首选（primary）：
  - `observe.snapshot`：无目标观察跳过 shell 表面；显式 target 仍可观察
  - `app.window`：启动应用用 app_launch/开始菜单，不用 Win+R
  - `safety.boundary`：UIPI/高完整性限制；UAC 安全桌面不可绕过
  - `verify.state`：确认目标窗口与结果状态
- 备选（fallback）：
  - `control.flow`：需要停止/恢复时用 computer_stop/resume
  - `diagnostics.audit`：status/diagnostics 查驱动能力与策略
- 避免（avoid）：
  - `act.key-scroll`：不要依赖 win 组合键；驱动不能可靠发送 win

**`multi-display` — 多显示器**

多屏/跨屏窗口的枚举、坐标与 DWM 几何尚未验证；当前按主屏语义使用。

- 首选（primary）：
  - `observe.snapshot`：先确认窗口枚举/坐标空间；多屏几何未验证
- 备选（fallback）：
  - `verify.state`：用状态谓词做独立复核
- 未验证（unverified）：
  - `observe.visual`：多屏下截图/zoom/screenOrigin/DWM 未验证
  - `act.pointer`：副屏/混合 DPI 像素落点未验证

### 3.3 任务族总览

任务族描述“要完成什么任务”，与条件类正交；一次操作通常同时落入一个条件类与一个任务族。

| ID | 名称 | 识别线索 | 别名 | 文档 |
|---|---|---|---|---|
| `form-entry` | 表单填写与提交 | 输入框/下拉/勾选/提交；需要读回/一次提交确认 | form, 表单, 表单填写, 录入 | TOOLS.md, DESIGN-PRINCIPLES.md |
| `document-edit` | 文档编辑与保存 | 文本/文档编辑、格式、保存/另存为；需处理预填路径、保存对话框 | document, 文档编辑, 文档, 保存, 另存为 | TOOLS.md, WINDOWS.md |
| `file-management` | 文件管理与文件选择 | Explorer/文件选择/打开/保存/重命名/拖拽；同窗口多标签/多窗口 | files, explorer, 文件管理, 资源管理器, 文件选择 | TOOLS.md, WINDOWS.md |
| `canvas-visual` | 视觉定位与画布操作 | 目标是图像/图标/画布/自绘内容；需要像素定位/放大/视觉验证 | visual-targeting, 视觉定位, 绘图, 图标, 画布定位 | WINDOWS.md, ENHANCEMENTS-AB.md |
| `dialog-flow` | 对话框流程（确认 / 警告 / 另存为） | 确认/警告/另存为/配置模态流；动作后需观察对话框是否关闭或出现新窗口 | 对话框流程, 确认框, 另存为对话框, 模态流程 | WINDOWS.md, ERRORS.md |
| `multi-window-flow` | 跨窗口 / 跨应用多步流程 | 跨应用/跨窗口多步任务；父/子窗口、委派、激活切换 | 跨窗口, 窗口切换, 多窗口流程 | TOOLS.md, WINDOWS.md |
| `clipboard-text` | 剪贴板与长文本粘贴 | 长文本/特殊字符/跨应用传输；剪贴板读写与粘贴流 | clipboard, paste, 剪贴板, 长文本, 粘贴 | TOOLS.md, PTC.md |
| `batch-sequence` | 确定性多步序列批处理 | 已决定的确定性多步动作序列（3+ 步）；可接受 unverified 语义与显式快照 | batch, 批处理, 批量, 多步序列 | TOOLS.md, ENHANCEMENTS-AB.md |
| `delegation-ptc` | 委派与 PTC 对象桥 | 高噪声/多步任务委派给子 agent；PTC run_code 中使用对象桥 | delegation, delegate, ptc, 委派, 子agent, 对象桥 | PTC.md, AUTONOMY.md |

### 3.4 任务族路由

**`form-entry` — 表单填写与提交**

输入/选择/勾选/提交，强调读回、去重与一次提交。

- 首选（primary）：
  - `observe.snapshot`：先观察表单与快照 id
  - `act.text`：预填字段 set_value；追加文本 type；输入回读
  - `act.pointer`：勾选/提交用 element 点击
  - `verify.state`：提交后用 expect/verify 验证状态；不要重复提交
  - `feedback.receipt`：readback/expect_effect；unverifiable 不算成功
- 备选（fallback）：
  - `act.key-scroll`：Tab/Enter 可用，但不要依赖 ctrl+a
- 条件（conditional）：
  - `act.batch`：确定性多步表单可 batchMode:on；allow_unverified 需判断
- 避免（avoid）：
  - `observe.visual`：不要把表单输入降级为坐标猜测

**`document-edit` — 文档编辑与保存**

文本/格式/保存/另存为；注意预填字段覆盖与保存对话框。

- 首选（primary）：
  - `observe.snapshot`：观察编辑窗口/对话框
  - `act.text`：set_value 覆盖预填字段；type 追加/无 element 焦点输入
  - `act.key-scroll`：组合键前台；XAML/Office 视目标改菜单/回退
  - `app.window`：activate/launch 目标窗口
  - `verify.state`：保存后验证标题/内容/存在性
  - `feedback.receipt`：保存类动作看 confirmed/unverifiable 并复核
- 条件（conditional）：
  - `observe.augment`：OCR 读文档文字（按敏感矩形脱敏）
- 避免（avoid）：
  - `act.batch`：含保存/覆盖等不可逆步骤时不要未经确认批处理

**`file-management` — 文件管理与文件选择**

Explorer/文件对话框/选择/重命名/拖拽；注意多窗口和单选用 foreground。

- 首选（primary）：
  - `observe.snapshot`：window_id 精确选窗口；Explorer 多标签注意
  - `app.window`：app_list/computer_activate/app_launch
  - `act.pointer`：文件项单选用 foreground=true；双击/右键按场景
  - `act.text`：地址栏/文件名 set_value 覆盖
  - `verify.state`：确认选中/文件存在/对话框状态
  - `feedback.receipt`：回执确认是否真正选中/提交
- 备选（fallback）：
  - `act.key-scroll`：键盘导航可用但不要依赖 Alt+Tab
- 条件（conditional）：
  - `act.drag`：拖拽移动文件；Explorer Ctrl+drag 已回归，私有路径有限制
  - `observe.popup`：文件对话框若为不同窗口先 screen_observe(window_id)

**`canvas-visual` — 视觉定位与画布操作**

图像/图标/画布/自绘目标；像素定位 + zoom + 视觉验证。

- 首选（primary）：
  - `observe.visual`：native 截图 + screen_zoom + from_zoom
  - `observe.snapshot`：先建立快照与坐标上下文
  - `verify.visual`：verify_region/visual_expect region_changed
  - `feedback.receipt`：动作后看回执/画面变化
- 条件（conditional）：
  - `observe.augment`：OCR/SoM 需 visualEnhance:auto；SoM 不推荐
  - `act.pointer`：坐标点击 best-effort；element 不可用时使用
  - `act.drag`：坐标拖拽/缩放；私有引擎不支持 from_zoom
- 避免（avoid）：
  - `verify.state`：无 AX 树时不要依赖 UIA expect 断言

**`dialog-flow` — 对话框流程（确认 / 警告 / 另存为）**

动作后观察对话框是否关闭、出现新窗口或结果状态。

- 首选（primary）：
  - `observe.snapshot`：观察主窗/对话框；识别 native-dialog 按钮
  - `act.pointer`：element 单击确认/取消/保存；不要自动选 Yes/No
  - `verify.state`：确认对话框关闭或出现预期结果
  - `feedback.receipt`：超时/未知回执先等待后重观察
  - `state.recovery`：结构/几何变化清快照，重新 observe
- 条件（conditional）：
  - `observe.popup`：visualEnhance:auto 只读弹窗检查
  - `verify.visual`：OCR 文本/区域验证（共用脱敏；截断/脱敏未命中 fail-closed）
- 避免（avoid）：
  - `act.key-scroll`：不要用快捷键猜测模态默认按钮

**`multi-window-flow` — 跨窗口 / 跨应用多步流程**

多窗口切换、跨应用流程；精确选窗、激活与复核。

- 首选（primary）：
  - `observe.snapshot`：每次切窗后重新 observe，使用 window_id
  - `app.window`：activate/launch/list
  - `state.recovery`：快照单例/代次/结构变化后重新观察
  - `feedback.receipt`：动作后核对回执与状态
  - `safety.boundary`：策略/宿主窗口保护/不碰宿主窗口
  - `interface.dispatcher`：dispatcher 下隐藏工具经 computer_do call；catalog 可按能力/应用查询
- 条件（conditional）：
  - `delegate.task`：多步高噪声子任务可 computer_task；非沙箱，结果需复核
- 避免（avoid）：
  - `act.key-scroll`：不要用 Alt+Tab 作为常规切窗方式

**`clipboard-text` — 剪贴板与长文本粘贴**

长文本/特殊字符/跨应用传输；write + ctrl+v 或直接输入对比。

- 首选（primary）：
  - `ops.clipboard`：write + computer_key("ctrl+v")；read 隐私敏感
  - `act.key-scroll`：组合键自动前台；ctrl+v 粘贴
  - `verify.state`：粘贴后验证目标控件内容/状态
  - `feedback.receipt`：readback/expect_effect 验证输入与状态
- 避免（avoid）：
  - `act.text`：长/特殊字符不要逐字 type 拼接，优先剪贴板

**`batch-sequence` — 确定性多步序列批处理**

把已经决定的确定性动作序列压进一次调用，严格 fail-fast、每步回执。

- 首选（primary）：
  - `act.batch`：batchMode:on + snapshot_id + steps(1–24)；dry_run 预检
  - `observe.snapshot`：先观察建立 snapshot_id
  - `feedback.receipt`：batch 汇总每步 actionSent/effect；fail-fast 不重试
  - `verify.state`：批量后验证最终状态；不确定步骤谨慎 allow_unverified
  - `state.recovery`：快照变化/代次变化即停止；不跨代重放
- 避免（avoid）：
  - `delegate.task`：确定性序列不要交给子 agent 增加噪声

**`delegation-ptc` — 委派与 PTC 对象桥**

高噪声/多步任务委派给子 agent；PTC run_code 中使用 computer_cua。

- 首选（primary）：
  - `delegate.task`：computer_task 一次性子 agent；主上下文只收 ok/summary/evidence
  - `observe.snapshot`：复核子 agent 结果前先观察真实状态
  - `feedback.receipt`：看结构化回执与证据
  - `verify.state`：用 verify/observe 复核子 agent 结果
  - `safety.boundary`：委派/策略/真实指针限制；子 agent 不能询问
- 备选（fallback）：
  - `diagnostics.audit`：status/diagnostics/trajectory 审计
- 条件（conditional）：
  - `delegate.ptc`：ptcBridge:on + PTC preset；computer_cua 不在 catalog/25 工具

## 4. 能力×应用矩阵

### 4.1 能力×条件类

图例：`P`=primary 首选，`F`=fallback 备选，`C`=conditional 条件，`A`=avoid 避免，`U`=unverified 未验证，`·`=未映射。单元格只表示路由角色；详细提示见 §3.2/§3.4。

| 能力 | `native-uia` | `xaml-winui` | `electron-webview` | `canvas-self-drawn` | `office-doc` | `modal-surface` | `multi-window-dirty` | `system-shell` | `multi-display` |
|---|---|---|---|---|---|---|---|---|---|
| `observe.snapshot` | P | P | P | P | P | P | P | P | P |
| `observe.bounded` | P | F | · | · | P | · | · | · | · |
| `observe.visual` | A | · | P | P | · | · | · | · | U |
| `observe.augment` | · | · | C | C | C | · | · | · | · |
| `observe.popup` | · | · | · | · | · | C | · | · | · |
| `interface.dispatcher` | · | · | · | · | · | · | · | · | · |
| `act.pointer` | P | P | P | C | C | P | · | · | U |
| `act.text` | P | P | P | · | P | · | · | · | · |
| `act.key-scroll` | P | C | · | C | P | A | A | A | · |
| `act.drag` | · | A | · | C | C | · | · | · | · |
| `act.batch` | · | · | · | · | A | · | · | · | · |
| `app.window` | · | · | · | · | · | · | P | P | · |
| `ops.clipboard` | · | · | · | · | · | · | · | · | · |
| `ops.menu` | F | C | A | · | · | · | · | · | · |
| `ops.hover` | · | · | C | · | · | · | · | · | · |
| `control.flow` | · | · | · | · | · | · | · | F | · |
| `feedback.receipt` | F | · | F | P | · | P | P | · | · |
| `verify.state` | P | P | · | A | P | P | · | P | F |
| `verify.visual` | · | · | C | C | C | C | · | · | · |
| `state.recovery` | · | · | · | · | · | P | P | · | · |
| `safety.boundary` | P | · | · | · | · | · | P | P | · |
| `delegate.task` | · | · | · | · | · | · | · | · | · |
| `delegate.ptc` | · | · | · | · | · | · | · | · | · |
| `diagnostics.audit` | · | · | · | · | · | · | F | F | · |

### 4.2 能力×任务族

图例：`P`=primary 首选，`F`=fallback 备选，`C`=conditional 条件，`A`=avoid 避免，`U`=unverified 未验证，`·`=未映射。单元格只表示路由角色；详细提示见 §3.2/§3.4。

| 能力 | `form-entry` | `document-edit` | `file-management` | `canvas-visual` | `dialog-flow` | `multi-window-flow` | `clipboard-text` | `batch-sequence` | `delegation-ptc` |
|---|---|---|---|---|---|---|---|---|---|
| `observe.snapshot` | P | P | P | P | P | P | · | P | P |
| `observe.bounded` | · | · | · | · | · | · | · | · | · |
| `observe.visual` | A | · | · | P | · | · | · | · | · |
| `observe.augment` | · | C | · | C | · | · | · | · | · |
| `observe.popup` | · | · | C | · | C | · | · | · | · |
| `interface.dispatcher` | · | · | · | · | · | P | · | · | · |
| `act.pointer` | P | · | P | C | P | · | · | · | · |
| `act.text` | P | P | P | · | · | · | A | · | · |
| `act.key-scroll` | F | P | F | · | A | A | P | · | · |
| `act.drag` | · | · | C | C | · | · | · | · | · |
| `act.batch` | C | A | · | · | · | · | · | P | · |
| `app.window` | · | P | P | · | · | P | · | · | · |
| `ops.clipboard` | · | · | · | · | · | · | P | · | · |
| `ops.menu` | · | · | · | · | · | · | · | · | · |
| `ops.hover` | · | · | · | · | · | · | · | · | · |
| `control.flow` | · | · | · | · | · | · | · | · | · |
| `feedback.receipt` | P | P | P | P | P | P | P | P | P |
| `verify.state` | P | P | P | A | P | · | P | P | P |
| `verify.visual` | · | · | · | P | C | · | · | · | · |
| `state.recovery` | · | · | · | · | P | P | · | P | · |
| `safety.boundary` | · | · | · | · | · | P | · | · | P |
| `delegate.task` | · | · | · | · | · | C | · | A | P |
| `delegate.ptc` | · | · | · | · | · | · | · | · | C |
| `diagnostics.audit` | · | · | · | · | · | · | · | · | F |

## 5. 默认姿态与证据缺口

### 5.1 默认姿态汇总

当前 24 个能力中：`default-on`（默认生效）18 个、`param-opt-in`（参数 opt-in）1 个、`config-opt-in`（配置 opt-in）5 个。总体姿态与 [DESIGN-PRINCIPLES](DESIGN-PRINCIPLES.md) §5–§6 一致：真实性/安全/默认观察路径默认生效；改变成本或行为的能力保持参数或配置 opt-in，默认 off 时零 spawn。

| 能力 ID | 默认姿态 | 说明 |
|---|---|---|
| `observe.snapshot` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |
| `observe.bounded` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |
| `observe.visual` | 参数 opt-in（`param-opt-in`） | 需显式参数/模式（如 native/zoom） |
| `observe.augment` | 配置 opt-in（`config-opt-in`） | 需配置显式启用；默认 off 零 spawn/零行为差异 |
| `observe.popup` | 配置 opt-in（`config-opt-in`） | 需配置显式启用；默认 off 零 spawn/零行为差异 |
| `interface.dispatcher` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |
| `act.pointer` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |
| `act.text` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |
| `act.key-scroll` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |
| `act.drag` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |
| `act.batch` | 配置 opt-in（`config-opt-in`） | 需配置显式启用；默认 off 零 spawn/零行为差异 |
| `app.window` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |
| `ops.clipboard` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |
| `ops.menu` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |
| `ops.hover` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |
| `control.flow` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |
| `feedback.receipt` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |
| `verify.state` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |
| `verify.visual` | 配置 opt-in（`config-opt-in`） | 需配置显式启用；默认 off 零 spawn/零行为差异 |
| `state.recovery` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |
| `safety.boundary` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |
| `delegate.task` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |
| `delegate.ptc` | 配置 opt-in（`config-opt-in`） | 需配置显式启用；默认 off 零 spawn/零行为差异 |
| `diagnostics.audit` | 默认生效（`default-on`） | 默认路径生效（隐藏工具仍经 dispatcher 路由） |

### 5.2 证据缺口与已知限制

- **当前待补的 L4/行为证据**：`imageDedup:auto` 与 `verifyAfterAction:auto` 尚未做真实模型 A/B；OCR 对任务成功率的净影响、`computer_batch` 无指导可发现性、`detail` 与 `max_nodes` 的独立贡献仍未拆分；`expand` 主路由正式矩阵未完成。
- **视觉/隐私边界**：`screen_observe`、`visual_expect` 与 `computer_popup` 的 OCR 共用密码/Document 矩形脱敏；`visual_expect` 在无法确定敏感区域或 OCR 截断/脱敏未命中时 fail-closed（`unavailable`/`unknown`），`computer_popup capture` 校验目标 pid 与可见顶层窗口且 `capture+ocr` 只返回摘要、不回显原始行；`computer_popup` 仍只读，不建立快照。
- **Windows 难例**：混合 DPI 像素点击 best-effort（A7）；`nativeImage:compact` 在当前驱动不可用；DWM `frame_info` 仅诊断未接入坐标修正；多显示器几何未验证；非标准模态/WPF/WinUI 仍可能触发 UIA 30s 阻塞（上游 #5012）；手势原语（key hold、mouse_down/up、drag from element、PTC `sendKeyEvent`）缺失（A11）；Excel/PPT drop 仍 BLOCKED（A8/A17）。
- **SoM**：`observe.augment` 中的 `annotate:true` 在 4×4 任务 3/3 vs 3/3、billable +379%、wall +622%，保持默认 off、暂不推荐；待改进标注可读性后在更难视觉任务重测。
- **模型活动度量**：假成功率、stale 恢复率、`possibly_sent` 后危险重试、验证质量与无指导发现率尚未成为标准统计项；`trajectory` 已落盘 `ACTION_META` 白名单标量、安全后置摘要与分布计数（不含正文），但大规模模型行为证据仍待补。
- **宿主/平台边界**：`computer_task` 不是沙箱（宿主 0.2.2 无 `toolFilter`）；macOS/Linux 未验证；driver 0.53 仅预留；G7 web profile 会话内冒烟待用户侧执行。

## 6. 模型可见面：catalog 查询与 status 诊断

能力—应用面通过既有 `computer_do` 暴露，**不新增工具、不改可见工具计数、不改 `action` 枚举**：

### 6.1 catalog 查询

- 无 `query`：保持原有 23 个隐藏工具签名与 `tools` 数组不变，仅在结果末尾追加一行 `能力/应用查询：query="canvas" | "dialog" | "office" | "multi-window" | "ocr"`。
- `query` 精确匹配应用 ID/别名或能力 ID/关键词（如 `canvas`、`dialog`、`office`、`form`、`batch`、`ocr`、`observe.augment`）时：返回路由视图——应用标题/说明/识别线索、按角色的路线与提示、匹配的隐藏工具签名及直接可见工具；`tools` 只包含匹配的隐藏工具名。
- `query` 命中普通工具名/描述（如 `verify`、`click`、`menu`）时：仍走原有 signature catalog，不被能力关键词劫持。
- 能力查询（如 `ocr`）返回能力标题/闭环步骤/契约面/默认姿态/证据、适用应用、已知限制与相关工具签名。
- 示例：`computer_do({action:"catalog", query:"canvas"})`、`computer_do({action:"catalog", query:"dialog"})`、`computer_do({action:"catalog", query:"ocr"})`。

### 6.2 status 诊断

`computer_do({action:"status"})` 的既有开放对象 `diagnostics` 新增 `capabilitySurface`：

```json
{
  "version": 1,
  "capabilityCount": 24,
  "conditionCount": 9,
  "taskFamilyCount": 9,
  "conditions": ["native-uia", "xaml-winui", "electron-webview", "canvas-self-drawn", "office-doc", "modal-surface", "multi-window-dirty", "system-shell", "multi-display"],
  "taskFamilies": ["form-entry", "document-edit", "file-management", "canvas-visual", "dialog-flow", "multi-window-flow", "clipboard-text", "batch-sequence", "delegation-ptc"]
}
```

该摘要只读、加性，不改变 `status` 文本行或输出 schema；完整路由以 `catalog` 查询与本文为准。

## 7. 维护、校验与扩展

### 7.1 新增/调整能力或应用

1. 先过 [DESIGN-PRINCIPLES](DESIGN-PRINCIPLES.md) §5 四道闸门与 §5.7 评审问题；非必要不新增工具/配置/可见入口。
2. 在 `lib/capabilityCatalog.js` 修改/新增能力（`CAPABILITIES`）或应用（`APPLICATION_CONDITIONS`/`APPLICATION_TASK_FAMILIES`）：ID 唯一、枚举合法、工具名必须来自 `TOOL_NAMES`（PTC 专用 `computer_cua` 仅作可选引用）；应用路由至少一条 `primary`，同一应用内不重复引用同一能力。
3. 同步本文 §2–§4 表格/路由与能力/条件/任务族计数；同步 `tests/docs.facts.json`（`capabilityCount`/`conditionCount`/`taskFamilyCount`）与 `tests/docs.check.mjs` 的 CAPABILITY-MAP 事实校验。
4. 运行 `node tests/capability-catalog.test.mjs`、`npm run check` 与 `npm test`；若改变运行时 `catalog`/`status` 行为，同时更新 `tests/dispatcher.test.mjs`/`tests/contracts.test.mjs`。

### 7.2 校验与事实来源

- 数据校验：`tests/capability-catalog.test.mjs`（ID/枚举/别名冲突、25 工具全覆盖、路由引用与 primary、查询解析、文档/ facts 计数）。
- 运行时校验：`tests/dispatcher.test.mjs`（catalog 路由视图/工具查询回退）、`tests/contracts.test.mjs`（status.diagnostics.capabilitySurface）、`tests/dynamic-surface.test.mjs`/`tests/schema.conformance.mjs`（工具面/输出 schema 不变）。
- 文档校验：`tests/docs.check.mjs` 将本文纳入当前文档检查（标题/链接/路径/过期数），并校验关键事实值。
- 当前基线计数与打包文件数由 `tests/docs.facts.json` 管理；改文件后按 [docs/README](README.md) §6 与 [MAINTAINING](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/MAINTAINING.md) §8 同步。
