# PERMISSIONS — dsh-win-computer-use 权限与安全声明

> 目的：声明插件在运行时**实际**使用的权限面（spawn、命令、网络、环境变量、文件、凭据与持久进程生命周期），作为 DSH STORE 与人工审查依据。
> 读者：安全审查者、部署者、集成者、维护者。
> 状态：当前实现｜最后核对 2026-12-24（npm `latest` 正式版 `0.9.0`；dev 预发布 `0.10.0-dev.0` 对应 dsh 0.4.0-alpha.1；0.9.0 后新增 5 个只读/可选 helper、D1–D10 修复、alpha 迁移与 systemInput/PTC normalized 等；均默认零 spawn 或 opt-in，权限面未新增）。
> 相关文档：[docs/SECURITY.md](docs/SECURITY.md)（威胁模型）· [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)（模块与生命周期）· [docs/DRIVER-SDK.md](docs/DRIVER-SDK.md)（驱动传输）· [docs/WINDOWS.md](docs/WINDOWS.md)（Windows helper）· [docs/store-evidence.md](docs/store-evidence.md)（STORE 安装/启动/卸载证据）。

变更任何 spawn、网络、环境变量、文件访问或安全承诺时，必须同步更新本文件与 `package.json` 的 `dsh.permissions`，并补测试与 `npm run check`。

## 1. 运行时行为总览

插件本身不做桌面 I/O；它通过宿主进程能力调用本地 `cua-driver`、Windows PowerShell sidecar，并通过宿主服务读写图片/模型：

| 能力 | 当前机制 | 范围 |
|---|---|---|
| 桌面观察 | `cua-driver mcp --socket <pipe>` 持久 stdio JSON-RPC 的 `tools/call`（Windows 0.52+ 默认）；旧驱动/初始化失败回退固定 argv `cua-driver call get_window_state / get_desktop_state / list_windows / check_permissions …` | AX/UIA 树、窗口截图、权限面探测 |
| 驱动探测 | 一次性固定 argv `cua-driver --version` / `cua-driver status`（`runOnce`） | 只读版本/契约探测；进程级缓存，每进程 1–2 次 |
| 桌面动作 | 同上 `tools/call` 或回退 `cua-driver call click / type_text / set_value / press_key / hotkey / scroll / drag / …` | 虚拟光标、UIA/PostMessage/SendInput |
| 应用枚举/启动 | 同上 `list_apps` / `launch_app` / `bring_to_front` | 运行中应用与启动 |
| 验证/剪贴板/菜单 | 同上 `verify_state` / `clipboard_*` / `invoke_menu` / `move_cursor` | 确定性谓词、剪贴板、菜单、悬停 |
| 图片持久化 | 宿主 `attachments.saveImage` | 截图/zoom 图片，不直接写文件 |
| 视觉观察者 | 宿主 `ctx.llm`（`vision` 模式） | 截图 + 问题交给配置的视觉模型 |
| 子 agent 委派 | 宿主 `subagents.startActivation`（`computer_task`） | 一次性子会话，能力受宿主限制 |
| 结构密码扫描 | `powershell.exe` + `tools/uia-password-scan.ps1`（持久 sidecar） | Windows，只读 UIA `IsPassword` / `ES_PASSWORD` 样式位；失败/超时降级启发式 |
| 私有拖拽 | `powershell.exe` + `tools/private-drag.ps1`（持久 sidecar） | Windows 前台 SendInput；仅 modifier/dwell 路径 |
| 原生对话框 | `powershell.exe` + `tools/native-dialog.ps1`（一次性 sidecar） | Windows 标准 `#32770` 模态对话框：只读子控件枚举 + `BM_CLICK`；`nativeDialogs:off` 禁用 |
| 原生菜单 | `powershell.exe` + `tools/native-menu.ps1`（一次性 sidecar） | Windows 经典 HMENU：同 pid、精确路径、叶子命令、`PostMessage(WM_COMMAND)`；`nativeMenus:off` 禁用（默认 off） |
| 原生 Button | `powershell.exe` + `tools/native-button.ps1`（一次性 sidecar） | Windows 标准 Win32/WinForms Button：同 pid、唯一 class/style/label/屏幕点匹配、单次 `BM_CLICK`；`nativeButtonTrigger:off` 禁用（默认 off） |
| 实验后台输入 + 默认活动探针 + 可选输入隔离 | `powershell.exe` + `tools/background-input.ps1`（持久 sidecar） | Windows 实验性 B0/B1/B2/B3 默认三键 off（B1/B2/B3 需 `allowedApps`）+ 默认真实输入活动准入只读 `activity`（首次真实输入/前台/激活/移窗路径懒启动；纯后台路径不启动 helper）；`preemptionPolicy:takeover`（默认 stealth 零安装）时额外 `inputFilterStart/Stop` 短时低级键鼠过滤器（物理输入阻断、注入输入放行、保留 Ctrl+Alt+Del、≤5s 看门狗）；同 pid/session/完整性校验；无文件/网络；PTC `show` 复用 `SW_SHOWNOACTIVATE` |
| PTC 点滚动 | `powershell.exe` + `tools/uia-scroll.ps1`（持久 sidecar） | UIA `ScrollPattern`；同 pid + 点命中校验；固定 argv、stdin 按行 JSON；空闲退出/超时重置；无文件/网络；仅 `computer_cua.scroll` 调用 |
| PTC 文本选择 | `powershell.exe` + `tools/uia-text.ps1`（持久 sidecar） | UIA `TextPattern`；同 pid + 点命中校验；固定 argv、stdin 按行 JSON + base64 文本；空闲退出/超时重置；无文件/网络；仅 `computer_cua.selectText` 调用 |
| UIA 语义模式（可选） | `powershell.exe` + `tools/uia-action.ps1`（持久 sidecar） | `uiaPatterns:auto`（默认 off，off 零 spawn）且驱动点击 L1 明确 `background_unavailable` 时：Invoke/Toggle/SelectionItem/ExpandCollapse；同 pid/hwnd+role+name+快照物理矩形唯一匹配，密码/disabled/offscreen 拒绝；状态读回确认；不注入输入、不写文件、不联网；超时 kill 自己的 helper；stop/apply/dispose 清理 |
| DWM 外框诊断（可选） | `powershell.exe` + `tools/dwm-frame.ps1`（一次性，按需） | 仅 `screen_observe(frame_info:true)` 时读取 `GetWindowRect` 与 `DwmGetWindowAttribute(DWMWA_EXTENDED_FRAME_BOUNDS)`；只读、无文件/网络；默认路径零 spawn |
| 宿主窗口扫描（默认零 spawn） | `powershell.exe` + `tools/host-window-scan.ps1`（一次性） | 仅 Electron 宿主或显式 `DSH_HOST_WINDOW_SCAN=1` 且 `hostWindowGuard:auto` 时枚举同族进程窗口（同 exe/Electron/DeepSeek/harness/dsh，排除 explorer/终端）；只读；测试/Node 默认仅 process-only |
| OCR（可选视觉） | `powershell.exe` + `tools/ocr-scan.ps1`（持久 sidecar） | 仅 `visualEnhance:auto` 时 WinRT OCR；stdin 只传 base64 PNG/JSON 行；无文件/网络；空闲 120s 退出；`apply`/`computer_stop`/卸载清理 |
| 像素/标注（可选视觉） | `powershell.exe` + `tools/image-probe.ps1`（持久 sidecar） | 仅 `visualEnhance:auto` 时 System.Drawing/PrintWindow 区域基线/比较/红框标注；无文件/网络；空闲退出 |
| 弹窗扫描/截图（可选视觉） | `powershell.exe` + `tools/popup-scan.ps1`（一次性） | 仅 `visualEnhance:auto` 且调用 `computer_popup` 时；同 pid 可见顶层自有弹窗列表/PrintWindow PNG；只读不点击/不输入；无文件/网络 |
| PTC 对象桥接（可选） | 同一批工具/驱动/attachments + `tools/uia-scroll.ps1`、`tools/uia-text.ps1`、`tools/background-input.ps1` | `ptcBridge:on` 时仅 PTC preset 的 `computer_cua`；默认 off；输入类经内层工具的 guard/policy，`show`/`scroll`/`paste` 用同一 `evaluatePolicy` 重新授权；`selectText` 只校验当前快照、当前未独立走 app 级策略重授权（已知缺口，见 [docs/AUTONOMY.md](docs/AUTONOMY.md) §10.1）并受 stop 锁存；无新可执行文件/网络；不是 provider、不注册 `computerUse`/`cuaAccess` |
| 轨迹日志（可选） | `node:fs` 写 `trajectoryFile` / `DSH_CU_TRAJECTORY_FILE` | 默认关闭；开启后写本地 JSONL |

插件**不**使用 `approval` 服务；默认动作零审批、零打断。`autonomy.mode: guarded` 仅在显式配置且遇到敏感应用/真实指针时使用宿主的 `userQuestions` 做会话级询问；子 Agent 不能询问，服务缺失/取消 fail-closed。

### 1.1 明确不做

- 不读取/修改用户文件、项目文件（轨迹是显式 opt-in 的本地日志）。
- 不写宿主文件系统（截图走 attachments 服务）；不主动覆盖用户文件。
- 不读取密钥文件（`~/.zhipu-key` 等历史路径已移除）；只从环境变量读取可选 GLM key。
- 不提供审批弹窗、危险词拦截或“确认后执行”；`extremePatterns` 只注记。
- 不承诺绕过 UIPI/TCC/管理员窗口边界。
- 不在 npm 生命周期中执行任何脚本。
- 不做全局键盘/内核驱动注入、反作弊规避、UAC 自动化。
- **例外披露（opt-in）**：`preemptionPolicy: takeover` 时，`tools/background-input.ps1` 在短时前台动作窗口内临时安装低级键鼠过滤器（`WH_KEYBOARD_LL`/`WH_MOUSE_LL`）以阻断物理键鼠、放行带 INJECTED 标志的注入输入，保留 Windows 安全注意键 Ctrl+Alt+Del；看门狗 ≤5000ms，`inputFilterStop`/`restore`/`shutdown`/helper 退出自动解除；默认 `stealth` 不安装任何过滤器。

## 2. 进程与命令面

### 2.1 cua-driver：持久 MCP 与 CLI 回退

**Windows 0.52+ 默认（持久 MCP stdio）**：`lib/driver/transport.js` 的 `createMcpTransport` 启动一个长期存活的官方 MCP 子进程：

```js
spawn(CUA_BIN, ['mcp', '--socket', SOCKET], {
  stdio: ['pipe', 'pipe', 'pipe'],
  windowsHide: true,
  shell: false,
})
```

- 协议：`initialize` → `notifications/initialized` → 多次 `tools/call`；请求 id 并发配对；每次调用有独立超时，超时 kill/reset 子进程并 reject 在途请求。
- 归一化：MCP `structuredContent` 作为回执值；`content[type=image]` 归一化为 CLI 形态的 `screenshot_png_b64`/`screenshot_mime_type`。
- 初始化失败（例如 0.23.2 没有 `mcp` 子命令）、启动失败或握手超时会**自动回退到固定 argv CLI 路径并记忆**（`disabled=true`）；`CUA_DRIVER_TRANSPORT=cli` 可强制 CLI，`CUA_DRIVER_TRANSPORT=mcp` 可强制 MCP；非 Windows 平台默认 CLI。
- 显式 `stop()` / dispose：以启动 token + generation 保护结算 pending start、清理 readiness timer、reject pending/inflight；因 stop 产生的错误带 `stopped` 标记，`rawCall` **不对它置 disabled 或回退 CLI**；真正的初始化失败/超时仍回退 CLI。`mode` getter 反映 `mcp` 或 `cli-fallback`。
- 生命周期：`computer_stop` 先发 `end_session`，之后调用 `stopDefaultTransport` 停止 MCP 子进程；`computer_resume` 通过 `start_session` 触发重新 `initialize` 握手。`apply` 与插件卸载 dispose 也会停止上一轮 MCP transport。`runOnce` 的 `--version`/`status` 探测仍走一次性 CLI。
- 会话标签：`CUA_SESSION` 默认 `dsh-win-computer-use-<pid>`（按进程生成，避免 MCP transport lease 的旧会话冲突），可由 `CUA_SESSION` 覆盖；MCP 与 CLI 共用同一标签。
- 解析路径：`CUA_DRIVER_BIN` → `PATH` 扫描（Windows 查 `cua-driver.exe`，其它查 `cua-driver`）→ 常见安装路径（`~/.local/bin`、`/usr/local/bin`、`/opt/homebrew/bin`、`%LOCALAPPDATA%\cua-driver`、`~/.cua-driver/packages/current`）→ 兜底字符串 `cua-driver`。
- `shell` 始终为 `false`；没有 `exec` / `eval` / `shell:true`；不执行 `update`。

**CLI 回退路径（每次调用一次性子进程）**：

```js
spawn(CUA_BIN, ['call', tool, JSON.stringify(args)], {
  stdio: ['ignore', 'pipe', 'pipe'],
})
```

- 只在旧驱动、MCP 初始化失败或显式 `CUA_DRIVER_TRANSPORT=cli` 时使用；此时每次 `call` 启动一个子进程，不常驻。
- daemon 由驱动自身管理；`cua-driver --version` / `cua-driver status` 是固定 argv 只读探测；`runOnce` 不写文件、不联网、不执行 `update`。

### 2.2 PowerShell sidecar：统一进程边界

`lib/sidecar.js` 是插件唯一 PowerShell 进程边界，统一固定 argv、`shell:false`、`windowsHide:true`、UTF-8 解码、超时与生命周期：

```js
spawn(powershellExecutable(), [
  '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
  '-File', SCRIPT, ...args,
], { windowsHide: true, shell: false })
```

- `powershellExecutable()` 返回 `DSH_POWERSHELL || 'powershell.exe'`；脚本路径固定在随包 `tools/`，不接受用户传入脚本路径。
- 一次性模式（`runSidecarJson`）：启动、读取 stdout 最后一行 JSON、超时/非零/坏 JSON/缺脚本/spawn 失败映射为结构化状态；用于 `native-dialog.ps1`、`native-menu.ps1`、`native-button.ps1`。
- 持久模式（`createPersistentSidecar`）：stdin/stdout 按行 JSON；启动先 `{"ready":true}`（无需 ready 的 helper 可关闭）；统一维护 child/generation/inflight/queue/idle/stderrTail/ready 状态。
- 当前生命周期修复：启动 token（proc/gen/timer/finish）管理；`stop()` 会结算 pending start、清理 readiness timer、kill 当前进程、拒绝 inflight 与队列；ready 前非 JSON 输出直接 kill/reset；请求 deadline 可由调用方指定 `timeoutFromEnqueue:true`（入队计时的条目超时会从队列移除，不干扰在途请求）；超时/坏响应重置子进程；空闲 120s 自动退出；stdout/stderr 按 generation 保护，旧进程事件不会干扰新子进程。
- 清理入口集中在 `lib/lifecycle.js`：
  - `stopSidecarHelpers()` 停止 `privateDrag`、PTC native（`uia-scroll`/`uia-text` 共用 sidecar 边界）、`uiaPatterns`、`passwordScan`；
  - `stopPersistentHelpers()` = `stopSidecarHelpers()` + `stopDriverTransport()`；
  - `resetSessionForApply()` 在每次 `apply` 时重置会话状态、停止旧 sidecar/MCP、重置后台输入/原生按钮 latch/策略批准；
  - `disposePluginResources()` 在插件卸载时 await 停止后台输入、重置状态并停止全部持久 helper；
  - `computer_stop` 先重置原生按钮 latch 与策略批准、await `stopBackgroundInput()`、`stopSidecarHelpers()`，再发 `end_session`，再 `stopDriverTransport('computer_stop')`，最后清空快照/输入未确认/`lastClickTarget` 并锁存；
  - `computer_resume` 通过 `start_session` 重建驱动会话（需要时重新建立 MCP 握手）。

### 2.3 随包 helper 脚本清单

| 脚本 | 形态 | 触发/启用 | 权限面与边界 |
|---|---|---|---|
| `tools/uia-password-scan.ps1` | 持久 sidecar（ready + 行 JSON） | Windows、`passwordScan !== 'off'`（默认 `auto`）、观察有元素；同文件也用于 `scanPasswords` 旧测试 fake spawn 兼容 | 只读目标窗口 UIA 属性 + Win32 样式位；不写文件/不联网；单请求最多 5s（入队 deadline），失败→`null` 启发式；`apply`/`computer_stop`/dispose 清理 |
| `tools/private-drag.ps1` | 持久 sidecar（无 ready 握手） | Windows；`computer_drag` 的 `modifier`/`dwell_ms` 或 `dragEngine: private` 时惰性启动 | 前台 SendInput 原子手势；同 pid/前台校验；`Add-Type` 使用用户 TEMP（`S4_TEMP`/`DSH_TEMP` 可覆盖）；失败路径 `finally` 释放按钮/修饰键；`apply`/`computer_stop`/dispose 清理 |
| `tools/native-dialog.ps1` | 一次性 sidecar（最后一行 JSON） | `nativeDialogs !== 'off'`、Windows、UIA 树为空且同 pid 标准 `#32770` 模态对话框；`off` 零 spawn | 只读 `EnumChildWindows`/class/title/enabled/rect；只返回 Button/Static，不读 Edit 内容；点击时重新校验 pid/class/modal/id/class/label/enabled/visible，只发一次 `PostMessage(BM_CLICK)`；不按 ID 盲发 `WM_COMMAND`；不联网/不写文件 |
| `tools/native-menu.ps1` | 一次性 sidecar（最后一行 JSON） | `nativeMenus: auto`（默认 off）且驱动 `invoke_menu` 结构化拒绝、pid/window 有效；`off` 零 spawn | `resolve` 只读 `GetMenu`/`GetSubMenu`/`GetMenuItemInfo`/`GetMenuString`；缺失/歧义/禁用/owner-draw/最终项含子菜单拒绝；`invoke` 重新解析并校验 commandId 后只发一次 `PostMessage(WM_COMMAND)`；只顶层标准 HMENU，不碰系统菜单；不联网/不写文件 |
| `tools/native-button.ps1` | 一次性 sidecar（最后一行 JSON） | `nativeButtonTrigger: auto`（默认 off）、Windows、`computer_click(element=Button)` 单次左键、非 native-dialog；`off` 零 spawn | 只匹配同 pid 顶层窗口标准 `Button`/`WindowsForms10.BUTTON*`（`BS_PUSHBUTTON`/`BS_DEFPUSHBUTTON`，WinForms 允许 owner-draw）；严格 class/style/label/屏幕点唯一匹配；只发一次 `PostMessage(BM_CLICK)`；不激活、不自动选择 Yes/No；10s latch |
| `tools/background-input.ps1` | 持久 sidecar（ready + 行 JSON） | 默认真实输入/前台/激活路径只读 `activity`（首次使用时懒启动）；`backgroundInput`/`syntheticPointer`/`anchoredInput` 任一非 off 且无 UIA 目标时 B0–B3；PTC `show` 也会按需调用；`preemptionPolicy:takeover` 时 `inputFilterStart/Stop`（默认 stealth 零安装） | 同 pid/session/完整性校验；`activity` 只读前台/输入空闲/安全桌面；B0 `WM_*`/`BM_CLICK`；B1 `InjectSyntheticPointerInput`；B2 `SetCursorPos`+`BlockInput` 或 `ClipCursor`；B3 `SetWindowPos`；`inputFilter` 低级键鼠过滤器只阻断物理输入、放行注入输入、保留 Ctrl+Alt+Del、5s 看门狗、仅计数不记内容；`Add-Type` 使用用户 TEMP；不联网/不写用户文件；`computer_stop` 先 `restore`+`shutdown`，`apply` 硬重置，dispose await 停止 |
| `tools/uia-scroll.ps1` | 持久 sidecar（ready + 行 JSON） | PTC `computer_cua.scroll`（`ptcBridge:on` 且仅 PTC preset Agent）；Windows | UIA `ScrollPattern` 点滚动；同 pid + 点命中校验；`SetProcessDpiAwarenessContext`；不截图/不写文件/不联网；空闲 120s 退出，超时/失败重置；stop/apply/dispose 清理 |
| `tools/uia-text.ps1` | 持久 sidecar（ready + 行 JSON） | PTC `computer_cua.selectText`（`ptcBridge:on` 且仅 PTC preset Agent）；Windows | UIA `TextPattern` 查找并 Select；文本/前后缀 base64 过线；同 pid + 点命中校验；不截图/不写文件/不联网；空闲 120s 退出，超时/失败重置；stop/apply/dispose 清理 |
| `tools/uia-action.ps1` | 持久 sidecar（ready + 行 JSON） | `uiaPatterns:auto`（默认 off 零 spawn）、Windows、元素点击 L1 明确 `background_unavailable` 后；在 L2/L3 前 | UIA 控件语义模式（Invoke/Toggle/SelectionItem/ExpandCollapse）；同 pid/hwnd + ControlType/Name + 快照物理矩形唯一匹配，歧义/密码/禁用/离屏未派发；Toggle/SelectionItem/ExpandCollapse 状态轮询读回，Invoke 仅 unverifiable；不截图/不写文件/不联网；空闲 120s 退出，超时重置；stop/apply/dispose 清理 |
| `tools/dwm-frame.ps1` | 一次性（按需、30s 缓存） | `screen_observe(frame_info:true)`；Windows | 只读 DWM 扩展外框 vs GetWindowRect；不写文件/不联网；默认路径零 spawn |
| `tools/host-window-scan.ps1` | 一次性 | Electron 或 `DSH_HOST_WINDOW_SCAN=1` 且 `hostWindowGuard:auto`；Windows | 只读同族进程窗口枚举（同 exe/Electron/DeepSeek/harness/dsh；排除 explorer/终端）；不按标题；测试/Node 默认零 spawn |
| `tools/ocr-scan.ps1` | 持久 sidecar（ready + 行 JSON） | `visualEnhance:auto` 且 OCR 请求；Windows | WinRT OCR；stdin base64 PNG；不写文件/不联网；空闲 120s 退出；apply/stop/dispose 清理 |
| `tools/image-probe.ps1` | 持久 sidecar（ready + 行 JSON） | `visualEnhance:auto` 且 `verify_region`/annotate/region_changed；Windows | System.Drawing/PrintWindow 区域基线/三态像素比较/红框标注；内存帧表最多 16；不写文件/不联网；空闲退出 |
| `tools/popup-scan.ps1` | 一次性 | `visualEnhance:auto` 且 `computer_popup`；Windows | 同 pid 自有弹窗枚举/PrintWindow PNG；只读不点击/不输入；不写文件/不联网 |
| `tools/password-probe.ps1` | 手动探针 | 不被插件运行时 spawn；供人工 A6/密码扫描诊断 | 只读诊断脚本；手动运行；测试/维护用途 |
| `tools/make_theme.py` | 开发辅助脚本 | 不被插件运行时 spawn | 生成光标主题资产；不参与运行时权限面 |

所有 `Add-Type` C# 编译会在调用方用户 TEMP 写临时编译文件；`privateDrag` 与 `backgroundInput` 显式把子进程 `TEMP`/`TMP` 指向 `helperTempDir()`（`S4_TEMP` → `DSH_TEMP` → 用户 TEMP 回退），其余 sidecar 继承调用方环境。插件不主动写用户文件；测试在工作区 `.dsh-test/` 下建工作副本。

### 2.4 非运行时脚本

`install.sh` / `uninstall.sh` 是给用户手动执行的安装辅助脚本，**不是 npm lifecycle**；`package.json` 没有 `install` / `postinstall` / `prepare` 等脚本。`tools/make_theme.py` 与 `tools/password-probe.ps1` 也不是运行时依赖。

## 3. 文件访问与环境变量

### 3.1 随包文件与文件访问

| 类型 | 状态 |
|---|---|
| 用户文件/项目文件读写 | ❌ 无（插件不读写用户文件/项目文件；应用动作可能由驱动/应用间接触发，不属于插件直接文件 IO） |
| 直接文件写入 | ⚠️ 默认无；仅当显式配置 `trajectoryFile` 或 `DSH_CU_TRAJECTORY_FILE` 时写该 JSONL（`mkdirSync` + `appendFileSync`） |
| 直接文件读取 | ⚠️ 仅 `existsSync()` 探测驱动可执行文件与随包脚本是否存在；不读取用户文档 |
| 临时文件 | Windows PowerShell `Add-Type` 在用户 TEMP 写临时编译文件；测试在工作区 `.dsh-test/` 下建工作副本；插件不主动写用户文件 |

**随包运行时文件（与权限面相关）**：

| 类别 | 文件 |
|---|---|
| 入口/打包 | `index.js`、`cordis.patch.yml`、`verify-runtime.mjs`、`package.json`、`README.md`、`LICENSE`、`PERMISSIONS.md`、`docs/`、`assets/` |
| 进程与生命周期边界 | `lib/sidecar.js`、`lib/driver/transport.js`、`lib/lifecycle.js`、`lib/cua.js`、`lib/driver/info.js`、`lib/driver/capabilities.js`、`lib/driver/normalize.js` |
| 会话与请求作用域 | `lib/runtimeState.js`、`lib/request-scope.js`、`lib/snapshot.js`、`lib/observe.js`、`lib/observe/*.js`、`lib/actions.js`、`lib/ops.js`、`lib/pipeline.js`、`lib/guard.js`、`lib/policy.js`、`lib/authorize.js`、`lib/task.js` |
| PTC 对象桥接 | `lib/ptc/*`（`tool.js`、`tool-core.js`、`tool-app.js`、`tool-interact.js`、`tool-support.js`、`protocol.js`、`native.js`、`facade.js`、`facade.d.ts`） |
| Windows native/实验 helper | `lib/passwordScan.js`、`lib/privateDrag.js`、`lib/nativeDialogs.js`、`lib/nativeMenus.js`、`lib/nativeButtonTrigger.js`、`lib/backgroundInput.js`、`lib/activity.js`、`lib/inputCoordinator.js`、`lib/inputGap.js`、`lib/human.js`、`lib/foreground.js`、`lib/uiaPatterns.js`、`lib/windowMap.js`、`lib/capture.js`、`lib/menu.js`、`lib/menuPath.js`、`lib/keyFallback.js`、`lib/toolCatalog.js`、`lib/dispatcher.js`、`lib/surface-expand.js`、`lib/trajectory.js`、`lib/roles.js`、`lib/receipt.js`、`lib/engine.js`、`lib/classify.js`、`lib/vision.js`、`lib/attach.js`、`lib/config.js`、`lib/actionMeta.js`、`lib/tool-defs/*.js` |
| 随包脚本 | `tools/uia-password-scan.ps1`、`tools/private-drag.ps1`、`tools/native-dialog.ps1`、`tools/native-menu.ps1`、`tools/native-button.ps1`、`tools/background-input.ps1`、`tools/uia-scroll.ps1`、`tools/uia-text.ps1`、`tools/uia-action.ps1`、`tools/dwm-frame.ps1`、`tools/host-window-scan.ps1`、`tools/ocr-scan.ps1`、`tools/image-probe.ps1`、`tools/popup-scan.ps1`、`tools/dwm-frame.ps1`、`tools/host-window-scan.ps1`、`tools/ocr-scan.ps1`、`tools/image-probe.ps1`、`tools/popup-scan.ps1`、`tools/uia-scroll.ps1`、`tools/uia-text.ps1`、`tools/password-probe.ps1`、`tools/make_theme.py` |

完整发布包文件清单（`npm pack` 共 135 文件，不含 `tests/`、`evals/`、`node_modules/`）见 [docs/store-evidence.md](docs/store-evidence.md) 与 `npm pack --dry-run --json`。

### 3.2 环境变量与优先级

| 变量 | 默认/必填 | 用途 | 优先级/说明 |
|---|---|---|---|
| `CUA_DRIVER_BIN` | 无 | 显式指定 `cua-driver` 路径 | 最高，高于 `PATH` 与常见路径 |
| `CUA_DRIVER_VERSION` | 无 | 覆盖版本探测（离线测试/排障） | 高于 `cua-driver --version` |
| `CUA_DRIVER_PROFILE` | `auto` | 兼容档 `auto/legacy/latest` | **低于**配置 `driverProfile` |
| `CUA_DRIVER_TRANSPORT` | Windows：`mcp` 优先；其它平台：`cli` | `mcp` 强制持久 MCP；`cli` 强制每次固定 argv `call` | 高于默认；空/未设按平台 |
| `CUA_DRIVER_SOCKET` | `\\.\pipe\cua-driver`（Windows） | MCP/daemon 命名管道端点 | 高于默认 |
| `CUA_CALL_TIMEOUT_MS` | `30000` | 单次驱动调用超时（最小 1000ms） | 只影响真实驱动调用，不影响探测超时 |
| `CUA_SESSION` | `dsh-win-computer-use-<pid>` | 驱动会话 id | 高于默认；MCP 与 CLI 共用 |
| `DSH_CU_TRAJECTORY_FILE` | 无 | 轨迹 JSONL 路径 | **高于**配置 `trajectoryFile` |
| `DSH_POWERSHELL` | `powershell.exe` | 指定 PowerShell 可执行文件 | 高于默认 |
| `S4_TEMP` / `DSH_TEMP` | 用户 TEMP | `privateDrag`/`backgroundInput` 的 `Add-Type` 编译临时目录 | `S4_TEMP` → `DSH_TEMP` → 回退 |
| `TEMP` / `TMP` | 系统用户 TEMP | 其它 PowerShell sidecar 继承的临时目录 | 子进程继承环境 |
| `PATH` | 系统 | 查找 `cua-driver` / `powershell.exe` | 低于 `CUA_DRIVER_BIN`/`DSH_POWERSHELL` |
| `ZHIPU_API_KEY` / `GLM_API_KEY` | 无 | GLM 视觉兜底 | `ZHIPU_API_KEY` 优先于 `GLM_API_KEY`；未配置则该路径停用 |
| `GLM_API_BASE` | 智谱官方端点 | GLM 端点 | 仅 GLM 兜底使用 |
| `GLM_VISION_MODEL` | `glm-4.6v-flash` | GLM 首选模型 | 仅 GLM 兜底使用 |
| `DSH_HOME` | 安装脚本默认 macOS 路径 | `install.sh`/`uninstall.sh` 的 profile 根 | 安装脚本变量，非插件运行时读取；Windows/Linux 使用脚本前必须显式设置 |

不读取任何密钥文件（`~/.zhipu-key` 等历史路径已移除）。`PTC`/轨迹/策略等其余配置通过 `Config`（34 个键）传入，见 [docs/CONFIGURATION.md](docs/CONFIGURATION.md)。

## 4. 网络

| 路径 | 网络 | 说明 |
|---|---|---|
| 核心插件（观察/动作/验证/剪贴板/菜单/应用） | ❌ 无 | 只经本地驱动；Windows 0.52+ MCP 经命名管道 `\\.\pipe\cua-driver` 本地 IPC，不是网络 |
| PowerShell sidecar（全部脚本） | ❌ 无 | 只经父子进程 stdin/stdout JSON 行；不发起 HTTP/网络连接 |
| GLM 视觉兜底 | ⚠️ 条件性 | 仅当 `vision` 路径触发且 `ZHIPU_API_KEY`/`GLM_API_KEY` 已配置：`fetch(GLM_API_BASE)` POST 截图 base64 + 问题 |
| DeepSeek 视觉观察者（`vision` 模式） | ⚠️ 经宿主 | 插件调用 `ctx.llm.stream`；实际网络由宿主/模型 provider 发起 |
| `native` 模式 / `screen_zoom` | ❌ 无额外网络 | 截图作为图片块交给当前对话模型；模型调用由宿主负责 |
| 子 agent 委派 | ⚠️ 经宿主 | 子会话的模型调用由宿主负责 |
| PTC `computer_cua` | ❌ 无额外网络 | 复用现有驱动/宿主路径；show/scroll/selectText 走本地 PowerShell sidecar |

**诚实表述**：核心插件与全部 sidecar 无网络；启用 GLM 兜底后存在到智谱端点的外呼，且会把截图内容发送到该端点——这是数据外发，必须在部署时知悉。`package.json` 的 `externalServices` 已为条件性说明（核心无外部服务；可选 GLM 兜底外呼），以本文件为准。

## 5. 凭据与隐私

- **密码框硬保护**：`computer_type` / `computer_set_value` 命中密码框时拒绝自动输入；这是内容级唯一硬拒绝。element 模式依赖 `IsPassword` ∨ `ES_PASSWORD` 结构位 + 启发式。
- **坐标模式盲区**：未指定 `element` 的坐标输入无法预知目标控件，密码保护只在 element 模式生效；回执会注记。
- **密码回显**：观察文本只显示 `值=•••`；点击回执对 `is_password` 元素显示 `值（已隐藏）`；`Document`/`AXTextArea` 不展示正文。
- **剪贴板**：`computer_clipboard(action="read")` 返回系统剪贴板真实文本，结果自带隐私注记；不要转述。`computer_cua.paste` 为 text-only，覆盖系统剪贴板且不恢复，回执 `clipboardOverwritten:true`。
- **截图**：观察/zoom/screenshot 的截图可能包含屏幕上的敏感信息；`native`/`vision` 会把它交给当前模型或观察者，GLM 兜底会外发到智谱；`screen_zoom` 与 PTC 截图走 attachments。
- **无密钥文件读取**：仅环境变量。
- **不修改 OS 权限边界**：UIPI、TCC、管理员窗口、安全桌面仍由操作系统决定。

## 6. 权限信号（STORE 五信号）

| 信号 | 状态 | 说明 |
|---|---|---|
| 文件权限 | ⚠️ 命中 | `spawn` 子进程与 PowerShell sidecar 是核心能力；默认无用户文件读写；轨迹开启时写指定 JSONL；仅 `existsSync` 探测驱动/脚本；`Add-Type` 使用用户 TEMP |
| 命令权限 | ⚠️ 命中 | Windows 0.52+ 持久 `cua-driver mcp --socket`（stdio JSON-RPC；失败回退固定 argv `cua-driver call`）；`--version/status` 仍一次性 CLI；Windows `powershell.exe`（随包 sidecar，固定 argv、`shell:false`）；无 `exec`/`eval`/`shell:true` |
| 网络权限 | ⚠️ 条件命中 | 核心与 sidecar 无网络；可选 GLM 兜底在配置 key 后向 `GLM_API_BASE` 外呼（含截图）；MCP 命名管道是本地 IPC |
| 凭据权限 | ⚠️ 轻微命中（可选） | 读取 `ZHIPU_API_KEY`/`GLM_API_KEY` 环境变量；不读密钥文件；`CUA_DRIVER_BIN` 仅定位 |
| 生命周期脚本 | ✅ 无 | `package.json` 无 install/postinstall/prepare；`install.sh`/`uninstall.sh`/`tools/make_theme.py` 仅手动使用 |

## 7. 承诺验证矩阵

> 安全承诺按平台实测；“代码看起来对”不算数。变更承诺必须同步本表与验证载体。

| 承诺 | Windows | macOS | Linux | 载体 |
|---|---|---|---|---|
| 凭据硬保护（密码框拒自动输入） | ✅ 结构位 + 启发式 | ✅ AX 角色（历史） | 未验证 | `posture.smoke` G/H + A6 探针 + `evals/probe-safety-runtime.mjs`（13/13） |
| 极危注记（不阻断） | ✅ | ✅ | ✅ 离线 | `posture.smoke` |
| `allowedApps` 白名单 | ✅ | ✅ 离线 | ✅ 离线 | `posture.smoke` / `config.plumbing` / `policy.test` |
| 快照 TTL / 无快照拒绝 | ✅ | ✅ 离线 | ✅ 离线 | `posture.smoke` / `action-bounds` |
| 三级投递链 + 恢复原前台 | ✅ 真机 | 仅离线 | 仅离线 | `delivery-chain.smoke` / `delivery.foreground` |
| 强杀锁存（stop/resume）+ 持久 helper 清理 | ✅ 离线 + 真机 | ✅ 离线 | ✅ 离线 | `tools.smoke` / `dispatcher.test` / `sidecar.test` / `driver.transport.mjs` |
| `unknown ≠ 成功` | ✅ | ✅ 离线 | ✅ 离线 | `tools.smoke` / `schema.conformance` |
| 结构密码扫描（持久 sidecar） | ✅ 真机 9/9 + 13/13 | 不适用 | 不适用 | A6 探针 + `posture.smoke` + `probe-safety-runtime` |
| 原生对话框/菜单/Button 边界 | ✅ 真机探针 | 不适用 | 不适用 | `native-dialogs` / `native-menus` / `native-button-trigger` 套件 + `evals/probe-native-*` |
| 后台输入 fail-closed | ✅ 真机（提权轮）/默认非提权 B2 BLOCKED | 不适用 | 不适用 | `background-input.test` + `evals/probe-background-input.mjs` |

当前验证基线（2026-12-17）：离线 37 套 / 1273 项、`npm run check` 907 项（语法 100/100、docs 16）、pack 108 文件、runtime 18/18（MCP 与 CLI 记录）、安全探针 13/13、真桌面闭环 33/33；2026-12-17 dsh 0.3.0-rc.3 对比测试重跑插件 L1 17/17、官方 15/17（WPF `background_click` 已知限制 + `show_activate` 环境），L2 双臂 9/9（EVIDENCE §66）；历史 rc.2 对比与 oracle 环境记录见 EVIDENCE §53/§59。详见 [VERIFICATION.md](VERIFICATION.md) §1.1/§1.5 与 [docs/EVIDENCE.md](docs/EVIDENCE.md) §57/§66。

## 8. 明确不做

- ❌ 不读取/修改用户文件、项目文件（轨迹是显式 opt-in 的本地日志）。
- ❌ 不写入宿主文件系统（截图走 attachments 服务）。
- ❌ 不读取密钥文件；不把 key 写入日志/回执。
- ❌ 不提供审批弹窗、危险词拦截或“确认后执行”；`extremePatterns` 只注记。
- ❌ 不承诺绕过 UIPI/TCC/管理员窗口边界；不自动化 UAC。
- ❌ 不在 npm 生命周期中执行任何脚本。
- ❌ 不注册 `computerUse` provider，不提供 `cuaAccess`/逐应用同意 UI；`computer_cua` 不是官方 provider（官方 Computer Use 来源/引用见 [docs/CU-COMPARE.md](docs/CU-COMPARE.md) §1.1）。

## 9. 依赖

| 依赖 | 用途 | 解析方 |
|---|---|---|
| `@deepseek-ai/dsh-tools` | `defineTool` 注册与 schema 投影、`AgentToolRegistry`（0.3+） | 宿主（peerDependencies `>=0.2.2-rc.1 <0.4.0-0 \|\| >=0.4.0-alpha.1 <0.5.0-0`） |
| `@deepseek-ai/schemastery` | 配置 schema | 宿主（peerDependencies `>=3.19.0 <4`） |

`devDependencies` 固定实测宿主版本 `0.4.0-alpha.1` / `3.20.2-alpha.3`；发布包不带 `node_modules`。Node 要求 `>=22.18.0`。

## 10. 失败边界

| 场景 | 行为 |
|---|---|
| cua-driver 缺失/不可启动 | 结构化错误 + 自救指引（`CUA_DRIVER_BIN`/PATH）；MCP 启动/握手失败时回退 CLI 并记忆，若 CLI 也不可用再报错 |
| 持久 MCP 超时/退出 | 当前请求 fail（`timeout`/`exit`）；超时 reset 子进程，下一次调用重建；`computer_stop`/apply/dispose 显式停止并结算 pending，不误触发 CLI 回退 |
| sidecar 缺失/非 Windows/缺脚本 | 结构化 unavailable；观察密码扫描返回 `null` 并降级启发式；原生 helper 失败回退 UIA/驱动或明确拒绝 |
| sidecar 超时/坏响应 | 按调用方映射为超时/未知/未发送；持久 sidecar 重置子进程，不把未知写成成功；队列请求按入队 deadline 移除 |
| 守卫拒绝（密码/白名单/快照缺失或过期/保存门禁） | 明确拒绝原因；不执行动作；不消费快照 |
| 引擎拒绝（refusal/effect/error/code） | `ok:false` 结构化回执；不伪装成功 |
| 投递不可用 | 后台→前台→绕锁；仍失败则回执说明，不静默 |
| 超时 | 结构化超时（`computer_task` / `wait_for` / 驱动超时）；驱动动作超时按“结果未知”提示先观察 |
| 视觉不可用 | `vision` 优雅降级/错误文本；`native` 要求 image 模型 |
| 插件卸载/重载 | `ctx.effect` 注册的 `disposePluginResources` await 停止后台输入、停止 sidecar/MCP、清会话状态；无 `ctx.effect` 的旧宿主/测试环境安全跳过，进程随宿主退出 |

## 11. 权限变更检查

改 spawn/网络/env/文件/安全承诺时：

1. 更新 `package.json` 的 `dsh.permissions`（summary/commands/writePaths/externalServices/failureBoundaries）；
2. 更新本文件与 [docs/SECURITY.md](docs/SECURITY.md)；若涉及驱动传输/sidecar 生命周期，同步 [docs/DRIVER-SDK.md](docs/DRIVER-SDK.md) 与 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)；
3. 补/改测试（`posture.smoke`、`eval-safety`、`package-manifest`、`sidecar.test`、`driver.transport.mjs`、`runtime-state.test`）；
4. 跑 `npm test; echo $?`、`npm run check`、`npm run docs:check`；
5. 真机验证至少跑 `verify-runtime`（默认 MCP 与 `CUA_DRIVER_TRANSPORT=cli`）、`probe-safety-runtime`；涉及 Windows sidecar 时跑 `tools/password-probe.ps1`/私有拖拽/原生 helper 探针。

完整安装/启动/卸载证据见 [docs/store-evidence.md](docs/store-evidence.md)；版本与发布记录见 [CHANGELOG](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/CHANGELOG.md) 与 [PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md)。
