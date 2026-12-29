# WINDOWS — Windows 工程细节

> 目的：说明 Windows 10/11 上的完整性级别、驱动与 sidecar 进程形态、前台锁、输入通道、坐标/DPI、私有拖拽、结构密码扫描、模态处理与窗口清理规则。
> 读者：Windows 用户、排障者、维护者、安全审查者。
> 状态：当前实现｜最后核对 2026-12-29（真机环境：Windows 11 x64 · 双屏 150%+100% · cua-driver **0.87.0 默认基线（2026-12-29 起）** / 0.52.13 兼容基线 / 0.23.2 历史基线 · dsh 0.4.0-rc.1 基线（官方 CU 0.4.0-rc.1；EVIDENCE §81）；0.87 默认切换门禁见 EVIDENCE §105）。
> 相关文档：[TROUBLESHOOTING](TROUBLESHOOTING.md) · [COMPATIBILITY](COMPATIBILITY.md) · [DRIVER-SDK](DRIVER-SDK.md) · [BACKGROUND-INPUT](BACKGROUND-INPUT.md) · [TOOLS](TOOLS.md) · [EVIDENCE](EVIDENCE.md) · [VERIFICATION](../VERIFICATION.md)。

> **2026-12-17 未发布工作树增量**：`tools/dwm-frame.ps1`（只读 `GetWindowRect` vs `DwmGetWindowAttribute(DWMWA_EXTENDED_FRAME_BOUNDS)` 诊断，`screen_observe(frame_info:true)` 按需调用、30s 缓存、不改变驱动截图/点击坐标空间）；`tools/host-window-scan.ps1`（仅 Electron 或 `DSH_HOST_WINDOW_SCAN=1` 且 `hostWindowGuard:auto` 时只读枚举同族窗口，排除 explorer/终端）；可选视觉 helper：`tools/ocr-scan.ps1`（WinRT OCR，持久）、`tools/image-probe.ps1`（PrintWindow/System.Drawing 区域像素与标注）、`tools/popup-scan.ps1`（同 pid 自有弹窗只读列表/截图）；全部经统一 sidecar 边界，默认 off 零 spawn，空闲 120s 退出，`apply`/`computer_stop`/卸载清理。

## 1. 前置、完整性与进程形态

### 1.1 完整性级别

| 项 | 事实 | 后果 |
|---|---|---|
| `cua-driver.exe` | 0.52.13 的内嵌清单（RT_MANIFEST）为 `asInvoker`、`uiAccess="false"`（2026-11-22 PE 复核：全二进制仅一处 `requestedExecutionLevel`；另有一处 `requireAdministrator` 字节命中**不属于任何清单**，是早期误判来源，见 [EVIDENCE](EVIDENCE.md) §3）；daemon 是否 High 取决于启动方式（autostart/交互式提权），不是主 CLI 清单强制 | 插件以固定 argv spawn CLI/MCP；非提权 daemon 不能驱动 High IL 目标 |
| `app_launch` 子进程 | 完整性级别取决于驱动版本与启动路径；0.52.13 实测 daemon 为 High，但 `powershell.exe` 子进程为 Medium（`S-1-16-8192`） | 不要一律假定 High；先读实际进程 IL，再决定能否由非提权客户端关闭 |
| 对照：同一 shell 直接 `Start-Process notepad` | Medium IL | High IL 来自 daemon 启动方式/驱动链，不是“app_launch 必然继承” |
| 驱动操作自己启动的 High IL 窗口 | 实测可行（提权记事本 `computer_type` 成功且 `effect:confirmed`） | “管理员窗口一律不可操作”不成立；要按目标与通道分别判断 |
| WinUI/XAML 目标关闭 | `alt+f4` 可能撞 UIA 加速器超时（#3908）；`invoke_menu` 可能 `menu_path_unavailable` | 连驱动侧关闭通道也可能断，只能人工收尾 |

**实践建议**：评测/自动化优先操作**已在运行的普通应用**；确需 `app_launch` 时，接受“该窗口可能需要人工关闭”的成本。不要按进程名杀记事本——见 §7。

### 1.2 驱动与 sidecar 进程形态

| 进程 | 形态 | 清理入口 |
|---|---|---|
| `cua-driver`（Windows 0.52+ 默认） | 持久 MCP stdio：`cua-driver mcp --socket <pipe>`；`initialize` → `notifications/initialized` → 多次 `tools/call`；id 并发配对；per-call 超时 kill/reset；`structuredContent`/`content[type=image]` 归一化为 CLI 形态；初始化失败/旧驱动回退固定 argv `cua-driver call` 并记忆 | `computer_stop` 先发 `end_session` 再停 MCP transport；`computer_resume`/下一次调用重建握手；`apply`/卸载 dispose 通过 `lib/lifecycle.js` 停止 |
| `cua-driver`（旧驱动或 `CUA_DRIVER_TRANSPORT=cli`） | 每次 `call` 一个一次性子进程；`--version`/`status` 探测始终一次性 CLI | 随调用结束；无持久子进程 |
| 持久 PowerShell sidecar | `tools/uia-password-scan.ps1`、`tools/private-drag.ps1`、`tools/uia-scroll.ps1`、`tools/uia-text.ps1`、`tools/background-input.ps1`；固定 argv、`shell:false`、按行 JSON、空闲 120s 退出 | `stopSidecarHelpers()`（privateDrag/nativeUia/passwordScan）、`stopBackgroundInput()`、`resetBackgroundInput()`；`apply`/`computer_stop`/dispose 调用 |
| 一次性 PowerShell sidecar | `tools/native-dialog.ps1`、`tools/native-menu.ps1`、`tools/native-button.ps1`；固定 argv、`shell:false`、读最后一行 JSON | 每次调用结束；缺脚本/超时/坏响应按失败处理 |

Windows 0.52+ 的 MCP 子进程是**持久**的，不是“一次 call 一个进程”；只有 CLI 回退路径才每次 spawn。PowerShell sidecar 也使用统一的启动 token/generation/队列 deadline 管理（见 [PERMISSIONS](../PERMISSIONS.md) §2.2 与 [ARCHITECTURE](ARCHITECTURE.md) §12）。所有 `Add-Type` 编译临时文件位于用户 TEMP；`privateDrag`/`backgroundInput` 显式把子进程 `TEMP`/`TMP` 指向 `S4_TEMP`/`DSH_TEMP` 回退目录。

## 2. 前台锁与三级投递

Windows 的 `ForegroundLockTimeout` 会让 `SendInput` 在目标未前台时静默打空，且不一定报错。`deliveryMode: auto` 按下面的梯子处理：

```text
L1 background（UIA Invoke / PostMessage，不抢焦点）
  └─ background_unavailable
       └─ L2 foreground（驱动激活 → SendInput → 恢复）
            └─ foreground_unavailable
                 └─ L3 bring_to_front（AttachThreadInput 绕锁）
                      → 目标动作（foreground）
                      → bring_to_front(previous_fg_hwnd) 恢复原前台
```

关键点：

- L3 也会在“L1/L2 返回 `unverifiable` 且工具是 click/scroll/drag、有 pid，且**不是 element_token、回执 route 不是 `accessibility`/`uia`**”时触发——SendInput 可能已进系统队列但打到了错误前台；**element_token 与 accessibility/uia 路由的 UIA/控件动作已经发送，再做前台重试会重复执行**（默认 `deliveryMode:auto` 重复点击/双提交；element_token 2026-12-15 已修，坐标后台 UIA Invoke 的 accessibility 路由 2026-12-28 已修）。
- **强制前台（`foreground:true`）的指针动作（click/scroll/drag）**：先 `bring_to_front`、只执行一次、恢复原前台，不做失败后重试；否则同一文件会被点两遍、同一形状会被画两遍。`deliveryMode=auto` 的非强制路径仅对非 element_token 且非 accessibility/uia 路由保留 L3 兜底（如 synthetic 后台路由）。
- `hotkey` **不做 unverified L3**：XAML 目标的 UIA 加速器先验拒绝，重试同样失败，只会增加副作用；回执会说明。但**组合键一律自动前台**（即使 `deliveryMode:background`），因为后台 synthetic 路径不更新 OS 修饰键状态，实测 `Ctrl+V` 只落 `v`。普通按键仍可后台 PostMessage。
- 没有 `pid` 的 desktop-scope 调用没有窗口可绕锁，不升级。
- 恢复依赖 `bring_to_front` 返回 `previous_fg_hwnd`；`windowMap` 在 `list_windows` 时记录 `window_id→pid`，恢复时查询/补查。若 `previous_fg_hwnd` 就是目标 `window_id`，跳过无意义的“恢复自己”；拿不到 pid 或恢复失败时回执明确写“原前台未恢复，请检查”，不假装成功。
- **输入所有权与用户优先（默认生效，无新配置键）**：真实输入/前台/激活/移窗入口先做只读活动准入（helper `activity`：`GetLastInputInfo` + `GetForegroundWindow` + 安全桌面；自有注入账本扣除本进程自身的前台/拖拽/B1–B3 注入）。外部键鼠仍活跃（显式/默认最近输入 < 1000ms；同窗自动 L2/L3 升级与 private-drag 长手势 < 1500ms）→ `USER_ACTIVE`；安全桌面/非 Default 输入桌面 → `SECURE_DESKTOP`；探针不可用/空闲值不可信 → `ACTIVITY_UNAVAILABLE`/`ACTIVITY_IDLE_UNKNOWN`；均 `not_sent` 零派发。显式前台不要求目标已前台；`deliveryMode=auto` 的自动 L2/L3 要求目标已在前台且无外部活跃输入，否则一律 `FOREGROUND_CONTENDED`（不再按空闲时长抢占用户当前前台；需显式 `computer_activate`/`foreground=true`）。归属以 helper 同一时刻 `capturedAtUtc` 精确换算 `lastInputAt`，仅可完全证明落入本进程自有注入窗口 `[start-50, end+5]` 的输入才扣除；长/交叠窗口或旧响应无法证明时 `ownAmbiguous` fail-closed。发送前在驱动 transport 队列出队/child ready 后（CLI spawn 前）还有 `preSendGuard` 最后复查（`pre_send_rejected`→`not_sent`，不重试/不升级），并做 120ms 双采样稳定确认（二次 idle 单调增长且前台不变，否则 `USER_ACTIVE`）；private-drag midGate 同样双采样，helper 注入前/恢复前改用 `GetTickCount` 单调 tick 校验 gate 与最后自有注入后的外部输入（含 70ms up 后等待期间），gate 后新输入/最后自有事件后外部输入均跳过恢复并标 `foregroundPreempted`；私有拖拽 helper 注入前/恢复前独立复查用户活跃，被抢占时不恢复旧前台；`app_launch` 真实驱动路径启动前准入并持 `app-launch` 租约；`inputGapMs>0` 的 helper 不可用/探针失败 fail-closed 为 `ACTIVITY_UNAVAILABLE`；B0 不再发送伪造 `WM_ACTIVATE`。
- **前台 CAS 与抢占**：`bring_to_front` 前后各复查活动/前台；发送前目标不再前台/用户已开始输入 → `not_sent` 且不恢复旧前台。动作后只有当前前台仍是代理激活的目标（且无用户抢占）时才恢复 `previous_fg_hwnd`；用户已切走则跳过并在回执/`ACTION_META` 标记 `userPreempted/foregroundBefore/foregroundAfter`。0.87 的 `foreground_changed`（及 `foreground_restored=false`）映射为 `[FOREGROUND_PREEMPTED]`：`ok:false`、`actionSent:true`、`dispatchStatus:"possibly_sent"`、`retry:"reobserve"`，不重试、不恢复旧前台。私有拖拽 helper 内置 `skipActivate` + CAS 恢复，Node 侧不再无条件二次 `bring_to_front(previous)`。
- **进程内真实输入租约**：同进程多个 Agent/PTC/batch 的整段前台流程（准入→bring→动作→CAS 恢复）、私有拖拽、真实指针悬停、B1–B3、activate/前置与 PTC paste 串行持有进程内 real-input lease（可重入）；等待超时 `INPUT_LEASE_BUSY`，stop/resume/apply 取消等待 `INPUT_LEASE_ABORTED`；后台 L1/读不占租约。只协调本进程，不宣称跨进程互斥。
- `bring_to_front` 的 `ok:true + effect:"refused"` 按拒绝处理；L3 只有 retry 不是 delivery failure/refusal 时才写“重试完成”。
- 单次动作可用 `foreground: true` 强制 L2/前置；它更慢且会移动指针，不要默认开启；用户活跃时会被活动准入拒绝（先等待并重新观察）。

## 3. 输入通道（按目标框架）

对应能力—应用面条件类：原生 UIA → `native-uia`，XAML/WinUI → `xaml-winui`，Electron/WebView → `electron-webview`，Canvas/自绘 → `canvas-self-drawn`；完整路由（首选/备选/条件/避免/未验证）见 [CAPABILITY-MAP](CAPABILITY-MAP.md)。

| 目标类型 | 文本 | 组合键 | 菜单 | 备注 |
|---|---|---|---|---|
| 经典 Win32（regedit、WinForms） | `type_text` / UIA ValuePattern | `hotkey`（带修饰键）自动前台走 SendInput；`press_key` 后台 PostMessage | 经典 `SetMenu` HMENU 可用 `nativeMenus:auto` 走精确路径 + `WM_COMMAND`（真机 fixture 已通过）；WinForms `MenuStrip` 不是 HMENU，仍 `menu_path_unavailable`；`nativeButtonTrigger:auto` 可对标准 Button 走 `BM_CLICK`（默认 off） | 后台 synthetic 不更新修饰键状态，`Ctrl+V` 可能只落 `v`；组合键自动前台 |
| XAML / WinUI 3（Win11 记事本、计算器） | 指定 element 走 UIA `ValuePattern` | `hotkey` 走 UIA AcceleratorKey 匹配；**实测 4s 超时**和 `could not find a UIA AcceleratorKey`（#3908） | `invoke_menu` 可能 `menu_path_unavailable` | 保存类操作改走“点菜单栏项 → 观察弹出菜单 → 点菜单项”；`xamlKeyFallback: auto`（默认 off）可实验性自动做这一步；`press_key` 可能 `effect:unverifiable` |
| Electron / Chromium / WebView2 | 通常可 UIA ValuePattern；内容区可能不暴露树 | 后台事件可能被静默丢弃（`background_unavailable`） | 取决于应用 | 用 `native` 截图 + element/像素点击 |
| Canvas / 游戏 / 自绘 | 无 AX 树 | 同左 | 不可用 | `native` 或 `vision`；坐标点击 best-effort；实验性后台输入默认 off |

`computer_type` 在未指定 element 时输入到**快照窗口当前焦点**，不是“当前前台窗口”；这是 P0 修复后的行为，避免盲发到别的窗口。同窗口刚点击后无 element 的 `type` 会有最多 300ms 焦点 settle（MCP 快速路径暴露 WPF 丢前两字符，2026-12-15 优化）。

**预填字段**：另存为文件名等已有值的输入框优先 `computer_set_value(element=..., value=完整内容)` 覆盖；`computer_type` 是追加语义，`ctrl+a` 在 WinUI 对话框/无菜单栏窗口可能不可用。追加语义曾把完整路径叠进旧文件名、把单轮成本推到 43 步/1.25M（修复前后对照见 [EVIDENCE](EVIDENCE.md) §20.4）。

**另存为默认目录**：对话框通常打开源文件所在目录；只改文件名会保存回源目录（实测曾先写 `src\out-ansi.txt` 再整轮重做）。先看面包屑/当前目录，或直接在“文件名”框 `computer_set_value` 完整绝对路径。

**WinUI3 组合键实测结论**（详见 [EVIDENCE](EVIDENCE.md) §24.4）：

- Ctrl+A 的可靠回退是“点编辑菜单 → 全选”，不是前台裸 `press_key`；后者 background 变体会把裸 `a` 插入正文。
- Alt+F 只在 foreground `press_key` 下可靠；`hotkey` 走 UIA AcceleratorKey 扫描，WinUI3 上不可达。
- Alt+Tab 只在 foreground `press_key` 下生效（真实切走）；任务里优先用 `app_list`/`computer_activate`/`app_launch`。
- 所有成功的 WinUI 键鼠动作仍可能返回 `effect:unverifiable`；必须 observe/verify。

**Win+R 不保证 Run**：本机 Win+R 打开的是 Command Palette（`Microsoft.CmdPal.UI`），其 AX 树为空且拒绝前台激活/文本投递；需要启动应用时用 `app_launch` 或开始菜单，不要在 CmdPal 上耗步骤。无目标 `screen_observe` 会跳过 CmdPal/TextInputHost/PowerToys 等 shell 表面；显式传 `window`/`window_id` 仍可观察它们。

**win 组合键 fail-closed**：驱动路径不能可靠发送 `win` 修饰键；旧实现把 `win+r` 解析成单键 `win`，打开 Start/SearchHost。当前明确返回“不支持，用 app_launch/开始菜单”，不再静默降级。

**显式窗口激活**：`computer_activate(window_id, pid?)` 直接把已存在窗口前置（driver `bring_to_front`），**不启动/关闭应用，也不恢复原前台**；不要求快照，但激活后操作内容仍需 `screen_observe`。脏桌面多窗口切换优先用它，而不是点任务栏或反复 Alt+Tab。真实激活默认受活动准入约束：用户键鼠活跃/安全桌面时返回 `USER_ACTIVE`/`SECURE_DESKTOP` 且不抢焦点；`app_launch(bring_to_front)` 前置与 `hover(real=true)` 同样受约束。PTC `show` 则走 `tools/background-input.ps1` 的 `SW_SHOWNOACTIVATE` 非激活恢复，并报告 `foregroundChanged`。

**菜单/对话框原生兜底**：

- `nativeDialogs: auto`（默认）：UIA 树为空且目标是同 pid 标准 `#32770` 模态对话框时，返回 `mode:native-dialog` 按钮；`computer_click(element=编号)` 走 `BM_CLICK`（异步/未验证），只支持单次左键，不自动选择 Yes/No；`off` 零 spawn。见 §6.1。
- `nativeMenus: auto`（默认 off）：仅在驱动 `invoke_menu` 结构化拒绝后，对同 pid 顶层窗口标准 HMENU 做精确叶子路径解析并 `PostMessage(WM_COMMAND)`；`effect:unverifiable`，超时可能已发送，不重试；MenuStrip/WPF/WinUI 返回 `no_hmenu`。
- `nativeButtonTrigger: auto`（默认 off）：对 `element` 的 `Button` 单次左键，严格唯一匹配同 pid 标准 Win32/WinForms Button 后 `PostMessage(BM_CLICK)`；明确未匹配回退 driver，`owner_disabled`/超时不回退，10s latch。

**模态期间的操作**：模态打开时该进程 UIA 饥饿、驱动动作可能阻塞 30s；标准 `#32770` 对话框与标准 Button 有私有原生兜底。完整根因与操作指引见 §6.1。

## 4. 拖拽引擎（driver 原生 / 私有 SendInput）

`computer_drag` 有两条引擎，回执 `engine` 字段区分：

- **driver 原生（`engine: driver_native`）**：0.39+ 驱动支持 `dragModifier` 时**优先原生**（`dragEngine: auto` 默认）；原生失败不自动重拖。
- **私有 helper（`engine: private_sendinput`）**：`dragEngine: private` 显式指定、`dwell_ms>0`、或驱动不支持原生 modifier 时，由 `tools/private-drag.ps1` 执行一次原子 SendInput 手势。该 helper 是经 `lib/sidecar.js` 管理的持久 sidecar（启动无 ready 握手、按行 JSON、空闲 120s、`stopPrivateDrag` 接入 apply/stop/dispose）：

1. 父进程把窗口截图坐标按 `screenOrigin + 截图尺寸` 映射为屏幕物理像素；
2. helper 设置 PMv2 DPI、校验目标成为前台；
3. `SetCursorPos` + 真实 `MOVE|ABSOLUTE|VIRTUALDESK` 到起点；
4. modifier keydown（Ctrl/Shift/Alt/Win；用户已按住的键不重复按、也不代释放）；
5. 鼠标 down → 100ms → 先移动 6px 越过 4px 拖拽阈值 → 按 `steps/duration_ms` 插值 → 终点 → 可选 `dwell_ms`；
6. 鼠标 up → 70ms → modifier 反向 keyup；`finally` 释放按钮/修饰键；恢复原前台；
7. 回执带 `sent`、`foregroundRestored`、`stuckButton/stuckModifiers`；界面结果仍需 observe。

限制：

- 私有路径**不支持 `from_zoom`**（驱动 zoom 的真实 padding/scale 没有复刻，手算会重蹈 A7）；明确报 `[private_drag_zoom_unsupported]`。
- 需要快照的 `screenOrigin`/截图尺寸；query 只读视图没有动作快照；报 `[private_drag_no_frame]`。
- UIPI：中完整性 helper 不能向高完整性目标注入，SendInput 失败时回执明确失败；不要假成功。完整性等级映射 `0=low / 1=medium / 2=high / 3=system`（off-by-one 已修正；修正后 UAC 复跑 7 PASS / 0 BLOCKED，sink RID 12288/rank 2、helper medium/rank 1，见 [EVIDENCE](EVIDENCE.md) §4 与 [BLOCKED §3.3](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/BLOCKED.md)）。
- 不自动重试：drag 非幂等；只有前台校验失败（未发送输入）才可让模型 activate 后重试一次。
- 已验证：`probe-private-drag` WinForms 3/3 在 down/move/up 三个点读到 `Shift, Control`，drop 后 `stuckModifiers` 为空；Explorer Ctrl+drag 复制已回归。手势真值探针显示 0.52.13 原生 drag 在 WinForms fixture 上只有 down/up、无中间 move 证据（[EVIDENCE](EVIDENCE.md) §7）；Excel 边框拖拽仍未启动（[EVIDENCE](EVIDENCE.md) §8，BLOCKED）；PPT 未纳入自动回归。
- **从标题栏拖动=移动窗口**：会改变 `windowOrigin`，不是点击/落点证明；回执会提示“起点在标题栏”并清空快照（实测轨迹里模型曾把 `screenOrigin` 变化误当坐标生效，见 [EVIDENCE](EVIDENCE.md) §20.2）。

## 5. 坐标与 DPI

本仓库在 2026-09-16 用可控探针逐点标定（最小二乘残差 ≤0.55px），结论：

| 量 | 空间 | 证据/用法 |
|---|---|---|
| `computer_click(x,y)` | 窗口矩形相对物理像素（= 窗口截图空间） | 探针 MouseDown 回读客户区坐标标定 |
| 驱动元素 `frame` | 屏幕物理像素 | A6 复核：标题栏 y=806 vs 窗口原点 y=780 |
| `get_window_state` 截图 | 窗口 `bounds` 的 1:1 物理像素裁剪 | 同窗口 bounds 1906×1166 == 截图 1906×1166 |
| `screen_observe` 输出 `@(x,y)` | window-screenshot-px（原图像素） | 输出时已减 `screenOrigin`；可直接点击。宿主预览可能缩放显示，不能按预览尺寸估坐标 |
| `screen_zoom` 图内坐标 | zoom-image-px | 直接 `computer_click/drag(..., from_zoom=true)`；驱动按 padding/缩放映射，插件不再手算 |
| `screen_zoom` 输出图 | 请求区域宽 ≤500px；驱动自动加约 20% padding，超 500px 时缩放 | 结果带 `fromZoom=true`；`crop` 只是请求区域，不是换算基准 |
| `relative:true` | 窗口宽高 0–999 千分比 | 按当前快照 `screenshotWidth/Height`（缺失回退 bounds）换算并 clamp；与 `from_zoom`/`element` 互斥；`real=true` 不支持 |

**Explorer 文件项**：后台坐标点击会优先走 UIA hit-test/Invoke；在文件项上 Invoke 等于“打开”。单选文件请传 `foreground=true`（真实 SendInput 单击）；多选 Ctrl+click 因 `modifier` 已自动前台。实测 background 单击文件项曾直接打开 Notepad 并连锁打开 Photos/PDF，导致该轮作废（[EVIDENCE](EVIDENCE.md) §23.1）。

**宿主预览缩放**：2558×1598 的窗口截图在模型侧可能显示成 1610×1006，但 `@(x,y)`/`computer_click` 始终是原图像素。实测曾把 A1 点成 B1，就是因为按预览尺寸估坐标。头部现在带 `源图 W×H` 并明确“预览缩放时用 `screen_zoom` + `from_zoom=true`”；网格/画布/图标定位不要用整窗预览量像素。

`screen_observe` 还会在目标 z 序明显落后于另一个在屏窗口时提示“通常不是前台”，并给出 `computer_activate(pid,window_id)`；这不是 OS 前台判定，`z_index` 为 null 时不发提示。需要键盘/画布/foreground 动作时先 activate，不要 Alt+Tab/任务栏；后台 element 点击不需要。

**A7 的诚实结论**：驱动 0.23.2 的文档契约（click = window-local PNG px）与实测行为在混合 DPI 下有矛盾；六轮实验里 screen/bounds-local/client-local 三种假设都有反例。因此：

- **element 路径是可靠主路径**（`element_token`，UIA/AX 定位）。
- **像素路径是 best-effort**：点击后必须用 `screen_observe` / `computer_verify` 复核；不要把它当“零标定命中”。
- 不要把 `screenOrigin` 加进点击坐标——它是换算到屏幕绝对坐标的基准，不是点击输入。

**0.52+ 坐标差异**：截图与 `window_bounds` 仍可能差 1–2px；归一化优先用 `capture`/`screenshot_frame`，没有时按 `frame - bounds.origin` 兼容。精确像素任务仍建议 `screen_zoom + from_zoom=true`。

## 6. 观察与结构密码扫描

- `screen_observe` 先 `list_windows(on_screen_only)` 选目标；若本次请求带有 PTC/observe 预取的窗口列表（`lib/request-scope.js` 单次请求上下文）则复用，避免重复 `list_windows`。指定 `window` 未匹配时 **fail-closed**，返回候选且不建新快照；如果已有新鲜旧快照，会明确提示它仍有效（只有同窗口失败才清空）。
- **快照是 per-Agent 单例**：`lib/runtimeState.js` 用 `WeakMap<Agent, RuntimeState>` + `AsyncLocalStorage` 为每个 Agent（含子 Agent）维护独立 `snapshot`；同一 Agent 内任意成功全量观察（ax/native/vision，含其它窗口）都会替换该 Agent 的 `snapshot_id`，不同 Agent 互不影响；无异步上下文时只读 `defaultRuntime`（不串到最近活跃 Agent，无 `lastActive` 回退）。旧 id 在动作中会得到 `[snapshot_mismatch]`；`query` 只读视图会清除该 Agent 的旧动作快照。
- 窗口级 `get_window_state` 失败 → `get_desktop_state` 桌面级降级：`mode=desktop-visual`、`visualOnly=true`，坐标是桌面像素，**不能直接用于窗口动作**。
- `driverAccess` 来自 `check_permissions`（只读）：`elevated`、`integrityLevel`、`uia`、`postMessage`；结果缓存在进程级 `RuntimeState` 30s（`apply`/降级清空），显式调用 6s 超时/失败退避 15s。观察/截图/PTC capabilities 只读 `cachedDriverAccess()`，不自动触发 check_permissions（0.87 daemon 上该调用可耗 1–14s 并占用串行队列）。
- `passwordScan: auto`（Windows；默认 auto，`off` 零 spawn）在观察时使用持久 sidecar：

```text
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass
  -File tools/uia-password-scan.ps1
# startup: {"ready":true}
# request: {"hwnd":<window_id>}
```

  `Add-Type`/`W32Scan` 只编译一次；请求使用入队 deadline（最多 5s）；失败/超时返回 null，调用方降级启发式并注记。扫描是只读的，不写文件、不联网；`apply`/`computer_stop`/dispose 清理进程（`stopPasswordScan`）。sidecar 统一由 `lib/sidecar.js` 的启动 token/generation/队列管理，ready 前非 JSON 会 kill/reset，超时/坏响应会重置，避免旧子进程干扰新请求。

结构位事实：

- 经典 Win32 `ES_PASSWORD` 在两种 UIA 客户端中都映射 `IsPassword=false`；样式位才是系统真值（上游 #3576）。
- sidecar 用 `NativeWindowHandle` + `GetWindowLongW` 读样式位；坐标与驱动 `frame` 同为屏幕物理像素，**直接匹配，不做原点换算**。
- 误差方向安全：坐标错配只会漏标，不会误标；漏标时启发式接管。
- A6 真机 9/9：结构标记、guard 硬拒、普通框零误拒、sidecar 时延 1.4–1.6s、zoom crop 元数据；2026-12-15 `probe-safety-runtime` 13/13 覆盖密码扫描/拒绝/stop-resume。

### 6.1 模态期间的观察与操作（权威指引）

MessageBox 类模态打开期间，该进程的 UIA provider 不服务跨进程 UIA/COM 请求——同 pid 的主窗口和对话框 AX 树在 **1s/5s/15s** 预算下都是 0 元素（capture-only 仍可读）；驱动的 `click`/`press_key`/`bring_to_front` 会阻塞到模态关闭，30s 只是 transport 上限（根因探针见 [EVIDENCE](EVIDENCE.md) §18，上游 #5012）。因此：

- 不要重复点击/按键/activate，也不要把 `timeout_ms` 调大当成修复（已证伪）；
- 先等待 5–10s，再 `screen_observe`（ax/native/vision；capture-only 尚未作为独立模式暴露）确认是否“延迟成功”；若驱动超时，回执会提供候选/延迟成功检查；
- 若仍在，按对话框按钮的加速键（Alt+字母）只发一次；`Escape` 在 Yes/No 上通常无效，`Enter`/foreground 键也可能 60s 阻塞；
- 原生 Win32 `WM_COMMAND`/`BM_CLICK` 可在 ~1s 关闭标准对话框。插件已提供**私有原生对话框后端**：`nativeDialogs:auto` 时，UIA 树为 0 且目标是同 pid 标准 `#32770` 模态对话框，`screen_observe` 返回 `mode:native-dialog` 按钮，`computer_click(element=编号)` 走 `BM_CLICK`（异步/未验证）。只覆盖标准 Button，不自动选择 Yes/No；触发模态的 UIA click 仍可能 30s。`nativeDialogs:off` 完全禁用（零 PowerShell spawn）。后端实测见 [EVIDENCE](EVIDENCE.md) §17/§9；工具契约见 [TOOLS](TOOLS.md) §3.1/§4.1。
- `nativeButtonTrigger:auto`（默认 off）可在触发前用唯一匹配的标准 Win32/WinForms Button 走 `BM_CLICK`，避免 UIA Invoke 触发模态后的 30s；`nativeMenus:auto`（默认 off）在驱动明确拒绝后对标准 HMENU 走 `WM_COMMAND`；两者都不自动选择 Yes/No，超时/未知不自动重试。

## 7. 窗口/标签清理规则

Win11 记事本是**单进程多窗口/多标签**，进程可能同时持有用户未保存文档。因此：

1. **绝不按进程名杀**（`Stop-Process -Name Notepad` 会连用户文档一起杀）。
2. **不要用 WM_CLOSE 批量关**：已修改文档会弹“另存为”，无人值守时会把对话框留在桌面上；关闭会遍历每个已修改文档的保存流程，比不清理更危险。对测试窗口，`Close-TestNotepad` 只在标签校验通过（全是测试文件且未修改）后，先关 `GW_OWNER=测试 HWND` 的模态对话框，再关主窗；用户窗口仍不自动关。
3. **UIA 关标签不可靠**：“关闭标签页”按钮存在，但 `Invoke` 实测 no-op（与 #3908 同源）；先 `Select` 也一样。
4. **`Start-Process -PassThru` 的 pid 是启动器**，可能随即退出；据此判断“已关闭”是假阳性。
5. 测试脚本只**报告残留标签名**，由人工关闭（选中标签 → Ctrl+W → 不保存）。`tests/live-action.e2e.mjs` 使用唯一命名临时文件窗口做确定性选择，不杀进程。
6. eval 的 Notepad 任务使用 `Open-TestNotepad` / `Close-TestNotepad`：**新 HWND 不等于干净窗口**——Win11 会把 `TabState/*.bin` 恢复进新窗口。必须按 UIA `TabItem` 校验精确标签集（无额外用户标签、无 modified、后缀可识别）；任一不符 setup fail closed，cleanup 留窗并写 `_leftovers/`，绝不只看活动标题的 `*`。`Close-TaskWindows` 不再有默认 Notepad 宽匹配，调用必须带显式模式。
7. **preflight 不把测试标签加进用户窗口**：`Open-TestNotepad` 在启动前若发现任何 Notepad 窗口（且不是本任务显式允许的第一个 HWND），直接 fail closed，不启动。
8. **TabState 隔离**：`evals/lib/tabstate.ps1 backup|restore` 把用户 TabState 全部 bin 搬到 `_tabstate-backup/`，每个任务启动前清掉上一个任务的 eval bin，跑完恢复。没有它，任务 N 的 seed/draft/workfile 会被任务 N+1 恢复（早期实测曾发生任务间级联）。**运行 eval 期间不要用 Notepad 编辑用户文档**。
9. **关闭优先 UIA，WM_CLOSE 只兜底**：Win11 Notepad 对非提权客户端的 WM_CLOSE 静默忽略；`Close-WindowUia`（`WindowPattern.Close`）可靠。测试窗口标签全是测试文件时才允许丢弃修改（cleanup 的 `-AllowDiscardTestOnlyModified`）。
10. **Paint/Office/浏览器 dirty 规则**：
   - Paint 11 是标签页应用：必须要求“测试 seed 的唯一 HWND/标签”；若只能并入用户窗口/标签，setup 记 ENV 或 cleanup 留窗 dirty，绝不关用户窗口。
   - PowerPoint/Excel 是单实例：只关 setup 记录的测试 HWND（pid/start/title 复核），关闭时只处理已证明归属的保存提示；**禁止 `Quit` / `Presentations.Close` 全部**，oracle 只读 OOXML ZIP/XML，不实例化 COM。
   - 浏览器复用用户会话：`--new-window` 后要求新 HWND；只关该 HWND，绝不按 chrome/msedge 进程名杀。论文下载只扫描任务开始后新增的 PDF，cleanup 只删 SHA-256 匹配的新文件，绝不碰用户已有 Downloads 文件。
   - dirty 任务 md 标记 `- **isolation: dirty**`；headless/verify runner 只在选中 Notepad 任务时备份/恢复 TabState，dirty 组不碰用户 Notepad。

冒烟命令（引擎加载、真桌面闭环、verify-runtime、密码框）统一在 [TESTING](TESTING.md) §4–§5。

## 8. 已知限制

- 管理员/UIPI 窗口：驱动可操作其自己启动的高完整性窗口，但非提权客户端清不掉；这是 OS 边界，不是插件 bug。
- WinUI3 的快捷键/菜单通道可能整体不可达；element 点击是可靠替代；`xamlKeyFallback`/`xamlPressFallback` 默认 off。
- 像素路径受驱动 DPI 缺陷影响（A7）；element 路径优先。
- 桌面级降级只提供视觉信息，不产生可执行窗口坐标。
- 私有拖拽不支持 `from_zoom`；UIPI 高权限目标会失败；Excel 边框拖拽仍 BLOCKED（见 [EVIDENCE](EVIDENCE.md) §8）。
- 原生对话框/菜单/Button 只覆盖标准 Win32 控件/路径；WPF/WinUI/MenuStrip/ToolStrip 不走这些后端。
- 实验性后台输入（B0–B3）默认 off；B0 依赖消息处理、B1 依赖指针/触控通路、B2 会抢光标、B3 会移窗口；默认不自动提权；见 [BACKGROUND-INPUT](BACKGROUND-INPUT.md)。
- Linux/macOS 的 Windows 专属行为（结构密码扫描、UIPI、AttachThreadInput、原生 helper）不适用或未验证。

## 9. 上游跟踪

以下为最近一次核对记录（2026-11-22 上游状态；2026-12-15 复用，最新状态请查看 issue 链接）：

| 编号 | 内容 | 状态 |
|---|---|---|
| [trycua/cua#3576](https://github.com/trycua/cua/issues/3576) | 元素投影增加 `is_password` | OPEN；2026-09-30 有贡献者认领，方案与插件 sidecar 同款（`UIA IsPassword ∨ GWL_STYLE & ES_PASSWORD`），承诺加 fixtures 并开 draft PR（截至 2026-11-22 尚未开出）。插件 sidecar 结构位兜底继续 |
| [trycua/cua#3586](https://github.com/trycua/cua/issues/3586) | UI 树 revision + 条件请求 | OPEN；官方 2026-11-21 回复：main 已支持 `get_window_state` 的 `since:<snapshot_id>`（diff / `no change` + `since_status`），issue 收窄为**动作侧 revision token 拒绝**。2026-11-22 已在 0.52.13 验证 `since` 三路径（no_change 带续用 id / diff+`diff_counts` / 未知 id 全量回退）并测大树成本：**no_change 不跳过 walk**（50/250/600 控件与 PowerPoint 321 元素上全量与差分同价，成本随控件数而非投影数增长）——免 walk 需驱动侧增量 revision；两轮均已回复官方，见 [EVIDENCE](EVIDENCE.md) §3 |
| [trycua/cua#3587](https://github.com/trycua/cua/issues/3587) | 结构化干预信号 | OPEN；官方标 `enhancement` 并 assign 团队在“位移 flag vs 输入钩子”间抉择；main 已有 `get_cursor_position` 可轮询（插件 B1 的 `cursorDrift` 归因即此路线的实例）。2026-11-22 已回复轮询实测不足（归因/事件缺失/热路径成本，见 [EVIDENCE](EVIDENCE.md) §3） |
| [trycua/cua#3607](https://github.com/trycua/cua/issues/3607) | 驱动高完整性/清理边界 | 上游已关闭（**completed**，2026-09-28）；0.52.13 实测 daemon High、PowerShell 子进程 Medium，按实际 IL 清理 |
| [trycua/cua#3908](https://github.com/trycua/cua/issues/3908) | WinUI3 hotkey UIA 加速器超时 | OPEN（label `bug`）；官方 2026-11-21 定位到 `platform-windows/src/uia/windows_enum.rs` 的 `try_invoke_accelerator_in_window`（4s deadline 的加速器扫描）。2026-11-22 已在 0.52.13 复跑并回复官方：**不再 4s 超时**，改为 `could not find a UIA AcceleratorKey or (Ctrl+X)-style name hint`（44/43 元素扫描完成；提示挂在未展开的 flyout 项上），休止树读正常、fg `press_key` 可用；复跑证据见 [EVIDENCE](EVIDENCE.md) §3 |
| 上游 [#5012](https://github.com/trycua/cua/issues/5012) | 模态期间 UIA/COM 请求不被服务（30s 阻塞根因） | OPEN；官方确认“handler 已运行后不应继续 pending”并 assign triage；0.52.10 第三方复测与插件结论一致（模态期间对话框可见但不可驱动、`0x80070578` 误导重试；`EnumChildWindows`+`WM_COMMAND` 可解锁——即本插件 `nativeDialogs` 路线）。根因证据见 [EVIDENCE](EVIDENCE.md) §18 |
| 上游 [#5046](https://github.com/trycua/cua/pull/5046) | #5012 的修复 PR（4s deadline + single-flight 闸门） | **closed 未 merge**（2026-11-03）；曾被列为 0.39.0 候选，因与 main 冲突被要求 rebase 后关闭；作者暂无后续 PR，上游修复停滞，插件私有兜底仍必要 |
| — | 像素点击落点（A7） | 素材已备，未单独提交；插件层定性 best-effort |

路线与触发条件见 [ROADMAP](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/ROADMAP.md)；逐轮证据见 [EVIDENCE](EVIDENCE.md)。
