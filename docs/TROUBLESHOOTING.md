# TROUBLESHOOTING — 按症状排障

> 目的：按失败阶段定位问题，而不是凭错误文本猜；错误码定义见 [ERRORS](ERRORS.md)，Windows 底层原因见 [WINDOWS](WINDOWS.md)。
> 读者：使用者、排障者、集成者、维护者。
> 状态：当前实现（最后核对 2026-12-15）。
> 相关：[INSTALL](INSTALL.md) · [CONFIGURATION](CONFIGURATION.md) · [DRIVER-SDK](DRIVER-SDK.md) · [PTC](PTC.md) · [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md) · [TOOLS](TOOLS.md)。

## 1. 决策树

```text
工具调用失败
  ├─ 驱动/传输能正常工作吗？
  │    ├─ 否 → 安装/路径/daemon/contract/MCP 回退/sidecar（§2）
  │    └─ 是
  ├─ 目标窗口找到了吗？
  │    ├─ 否 → window/window_id/候选/关闭（§3）
  │    └─ 是
  ├─ 观察成功了吗？
  │    ├─ 否 → 权限/树空/vision/native 拒绝/attachments（§4）
  │    └─ 是
  ├─ 有可用快照吗？
  │    ├─ 否 → snapshot_missing/expired/mismatch/query（§5）
  │    └─ 是
  ├─ 是 PTC 对象桥或 expand 工具面吗？
  │    ├─ 是 → 门控/权限/能力缺口/同一步 UNKNOWN_TOOL（§9）
  │    └─ 否
  ├─ 动作送达了吗？
  │    ├─ 否 → background/foreground/delivery_failed/UIPI/inputGap（§6）
  │    └─ 是
  └─ 动作生效了吗？
       ├─ 不确定 → unverifiable/suspected_noop/回读/verify（§7）
       ├─ 确定但结果不对 → 目标/坐标/通道（§8）
       └─ stop/锁存/helper 残留 → §10
```

## 2. 进程、驱动与传输

| 现象 | 常见原因 | 处理 |
|---|---|---|
| `cua-driver not found` / `spawn` | 未安装、不在 PATH | 设 `CUA_DRIVER_BIN`；`cua-driver --version` 确认 |
| 启动即失败 | daemon 未运行/挂死 | `cua-driver status`；`cua-driver stop` 后 `autostart kick` |
| `contract version X does not match SDK Y` | CLI 与 daemon 不同版本 | 两者一起升级并重启 daemon；不要只升一侧 |
| `computer_do status` 显示 `版本未知 (unknown)` + `--version 第1次超时` | 首次探测冷启动/daemon 忙；5s 超时 | 插件会 15s 重试一次；若仍 unknown，手动 `cua-driver --version`/`status` 后重启；`CUA_CALL_TIMEOUT_MS` 不影响探测 |
| 所有工具 schema 错误/整树不加载 | 工具定义未用 `defineTool()` 返回值，或包不完整 | 用 headless 真机探针确认；离线假注册表不校验 schema |
| 工具调用卡住不返回 | 驱动挂死或 helper 无响应；注意 `CUA_CALL_TIMEOUT_MS` 只约束驱动调用，不约束宿主中断 | 结束当前 run/step；重启 daemon；检查 `CUA_CALL_TIMEOUT_MS` 与 helper 状态 |
| Windows 上每次驱动调用仍很慢/每次 spawn | MCP 初始化失败后回退 CLI，或旧驱动（0.23.2）没有 `mcp` 子命令 | 确认 `cua-driver --version` 与 `cua-driver --help` 含 `mcp`；旧驱动/强制 `CUA_DRIVER_TRANSPORT=cli` 每次都走 `call` 是预期回退；用 `CUA_DRIVER_TRANSPORT=cli` 隔离 MCP 问题 |
| MCP 连接失败/命名管道不匹配 | `CUA_DRIVER_SOCKET` 与 daemon socket 不一致；daemon 未启动 | 用 `cua-driver status` 看 `socket:`；默认 `\\.\pipe\cua-driver`；不要同时运行冲突的 daemon/旧 socket |
| 同一会话标签冲突/`session_unavailable` | 持久 MCP lease 残留或显式 `CUA_SESSION` 冲突 | 默认 `CUA_SESSION` 已带进程号；临时换一个唯一的 `CUA_SESSION` 或重启 daemon；确认没有其他插件实例复用同名会话 |
| `computer_stop` 后调用挂住/直接报错 | 显式 stop 会停止 MCP transport、reject pending 且不回退 CLI | 等 `computer_resume` 重新 `start_session`/握手；不要依赖 stop 期间的在途请求 |
| 首次 MCP 调用慢（约 1–3s），后续正常 | 持久 transport 的首次进程启动/握手成本 | 预期；`apply` 会异步预热能力探测；不要为每步手动重启 transport |
| `session '...' has ended` | daemon 空闲回收/重启 | 插件对非 `start_session` 调用会 `start_session` 自愈一次；仍失败检查 daemon |
| PowerShell sidecar 启动失败/超时 | `DSH_POWERSHELL` 指向不存在；缺脚本；`Add-Type` 编译临时目录不可写 | 检查 `DSH_POWERSHELL` 与 `tools/*.ps1` 是否存在；设 `S4_TEMP`/`DSH_TEMP` 到可写目录；UIA/密码/后台输入/原生菜单/按钮 helper 只在对应功能触发时 spawn |
| `nativeDialogs`/`nativeMenus`/`nativeButtonTrigger` 行为异常 | 目标不是标准 Win32 控件；或 `off` 时本来零 spawn | 分别确认 `#32770` 模态、经典 HMENU、标准 Win32 Button；这些兜底默认/实验设置与限制见 [CONFIGURATION](CONFIGURATION.md) 与 [TOOLS](TOOLS.md) |
| 插件重载后残留 PowerShell/子进程 | 上一轮 helper 未正常退出；宿主未触发 dispose | 当前 `apply`/`computer_stop`/`ctx.effect` 卸载会停止 privateDrag/UIA/密码/background/MCP helper；若异常终止宿主，helper 依赖空闲退出（UIA/密码/background/privateDrag 约 120s）或手动结束本次插件启动的子进程（不要按进程名杀用户应用） |

## 3. 窗口选择

| 现象 | 常见原因 | 处理 |
|---|---|---|
| 指定窗口未找到 | 标题变化/窗口关闭/pid 不对 | 工具 fail-closed 并列候选；用 `window_id` 重选；不会回退最前窗口 |
| 同标题多窗口选错 | 多个“另存为”/同 pid 多窗口 | 用 `window_id`；头部会提示“匹配 N 个窗口” |
| 把数字塞进 `window` | `window` 只接受 pid/标题子串 | 纯数字按 pid 解释；window_id 用独立参数 |
| 观察到自己插件的覆盖层 | `Cua.AgentCursorOverlay*` / Codex overlay | 目标选择已过滤；显式指定 overlay 会报专门错误 |
| 目标最小化/不可见 | 窗口不在屏 | 先 `computer_activate`；仍失败换普通窗口 |
| `window_id` 与 `window` 指向不同目标 | 参数混用或标题匹配多个 | 统一用 `window_id`；观察回执会带 pid/window_id 供核对 |

## 4. 观察模式

| 现象 | 常见原因 | 处理 |
|---|---|---|
| `visualOnly` / `desktop-visual` | 窗口级观察被权限/UIPI/引擎拒绝，降级为桌面采集 | 桌面坐标不能直接用于窗口动作；换普通窗口或重试窗口观察 |
| AX 树为空 | 自绘/Canvas/Electron 内容区不暴露树 | `mode:"native"` 或 `mode:"vision"`；坐标路径 best-effort；Windows 模态对话框可尝试 `nativeDialogs:auto`（只读按钮，`BM_CLICK` 未验证） |
| `[model_image_unsupported]` | 当前模型未声明 image 输入 | 换视觉模型，或用 `mode:"vision"` / `mode:"ax"`；`screen_zoom` 与 PTC `screenshot` 同样要求 image |
| native 超附件限额 | 截图超过 `maxImageDimension`/`maxImagePixels`/字节限额 | 改 ax/vision 或 `screen_zoom`；`compact` 当前必然失败 |
| `[attachments_unavailable]` | 宿主组合未挂载 attachments | 调整组合；PTC `screenshot` 依赖 attachments 持久化 |
| `screen_zoom` 返回空图/不可读 | 区域太小、JPEG 有损、窗口不可见 | 放大裁剪；读文字改 native；`x2-x1 ≤ 500` |
| `screen_zoom` 请求区域太宽 | `x2-x1 > 500` | 插件侧直接失败不调驱动；缩小区域或分块；整窗图用 `mode:"native"` |
| 视觉观察者失败 | `ctx.llm` 无凭据/模型不支持 image；GLM 无 key | 回执会显示观察者/降级原因；配置 `visionProvider`/`visionModel` 或设置 GLM key |
| 坐标偏移/点错列 | 按预览尺寸估坐标；混合 DPI | `@(x,y)` 是原图像素；用 `screen_zoom + from_zoom=true`；element 路径优先 |
| `query` 观察后动作报 `[snapshot_missing]` | query 是只读过滤视图，不建立快照并清除该 Agent 的旧动作快照 | 需要操作时不要带 query 重新全量 `screen_observe` |
| 密码扫描慢/漏标 | 持久 sidecar 首次冷启动或失败降级启发式；非 Windows 不适用 | 首次观察允许付一次 `Add-Type`/启动成本；`passwordScan: off` 零 spawn 但经典 Win32 `ES_PASSWORD` 可能漏标；检查 `DSH_POWERSHELL` |

## 5. 快照

| 现象 | 常见原因 | 处理 |
|---|---|---|
| `[snapshot_missing]` | 动作前没有全量观察；query 不建快照 | 不带 `query` 重新 `screen_observe` |
| `[snapshot_expired]` | 超过 `ttlMs`（默认 60s） | 重新观察；长流程调大 `ttlMs` 或分段 |
| `[snapshot_mismatch]` | 用了旧/别的窗口的 `snapshot_id`；同一 Agent 的新全量观察替换了旧 id | 用最新观察 id；拒绝文本带当前 app/title/pid/window_id。快照是 per-Agent 单例：不同 Agent/子 Agent 互不影响，不是全局单例 |
| `[snapshot_consumed]` | `supersession: enforce` 下同快照第二次动作 | 重新观察，或改 `note` |
| `[snapshot_stale_tokens]` | 0.23.2 像素预取替换了 index map | 重新观察后再用编号；纯坐标仍可 |
| `[index_out_of_range]` | 编号不属于当前快照 | 重新观察取新编号 |
| `[input_unconfirmed]` | 上一次 type/set_value 回读不一致或无法回读；保存意图被 guard 拦 | 先 type/set_value 修正并确认回读一致，或用 native/zoom 核对正文后再保存；不因不确定内容直接保存 |
| query 后动作失败 | query 只读且清除了该 Agent 的旧快照 | 已明确提示；重新全量观察 |
| 多 Agent/子 Agent 快照互相影响 | 误以为快照是全局的 | 当前实现按 Agent 隔离；若怀疑串窗，确认工具调用是否在同一 Agent 上下文（无上下文调用只读 `defaultRuntime`） |

## 6. 投递

| 现象 | 常见原因 | 处理 |
|---|---|---|
| `background_unavailable` | Chromium/Electron/GTK/VCL 丢弃后台事件 | `deliveryMode: auto` 自动前台；或单次 `foreground:true` |
| `foreground_unavailable` | Windows 前台锁；对话框/目标未前台 | 自动 L3（`hotkey`/无 pid 除外）；仍失败先 `computer_activate`；不要重复非幂等动作 |
| `delivery_failed` | 投递未确认/顶层硬信号 | 先 observe；必要时 foreground 重试一次；结果未知不要重复 |
| 回执有 `background_delivery_failed` 或 escalation `delivery_failed` 但文字已进入 | 这是升级建议，不是硬失败（0.52.13 `press_key` background 实测） | 以 `effect`/回读为准；不要重复输入 |
| 强制前台动作很慢/重复执行 | `foreground:true` 的 click/scroll/drag 先前置、只执行一次 | 不要默认开 foreground；重复执行是旧版 L3 重试的行为，已修；`foreground_unavailable` 仍会走前置一次 |
| `Ctrl+V` 只落 `v` | 后台 synthetic 不更新 OS 修饰键状态 | 组合键已自动前台；仍异常先 activate 再试一次 |
| UIPI 高权限目标失败 | 中完整性 helper 不能向 High IL 注入 | 不要按进程名杀；提示用户手动处理；不要尝试绕过 UIPI |
| `[USER_ACTIVE]`（默认活动准入/`preSendGuard` 或 `inputGapMs>0`） | 外部键鼠仍活跃（默认显式/前台 `<1000ms`；同窗自动升级/长手势 `<1500ms`；按 helper `capturedAtUtc` 精确 `lastInputAt` 归属，仅可完整证明在本进程短自有注入窗口内的输入才扣除，长/交叠/歧义窗口 fail-closed；发送边界/长手势 120ms 双采样内新输入或前台变化亦拒绝）或 `idleMs < gapMs`；本次未发送 | 停止键鼠/等待并重新观察后再试；该检查不是安全边界，无法判断用户是否正在手势中。`[FOREGROUND_CONTENDED]` 是自动升级在目标不在前台时一律让出（不按空闲时长抢前台）；`[FOREGROUND_PREEMPTED]`/`[USER_PREEMPTED]` 是发送后被抢占，先观察勿重复（发送前 guard 拒绝则为 `not_sent`）；`[ACTIVITY_UNAVAILABLE]` 是 helper/探针不可用 fail-closed；`[INPUT_LEASE_BUSY]` 是同进程真实输入租约等待超时 |
| `[click_hold_unavailable]` / PTC `CAPABILITY_OPTION_UNAVAILABLE` | 驱动 `clickHold=false`（0.52.13 不接受 `hold_ms`）；本次未发送普通点击 | 去掉 `hold_ms`，或升级驱动；不会静默降级为普通点击 |
| 点击/按键后 30s 超时 | 模态期间该进程 UIA provider 不服务跨进程请求；驱动 click/press_key/bring_to_front 阻塞到模态关闭 | 回执是“结果未知”：先等待 5–10s，再 observe 确认是否延迟成功；不要连续重试/换键/activate；完整指引见 [WINDOWS](WINDOWS.md) §6.1 |
| `computer_stop` 后所有动作失败 | stop 锁存；除 `computer_resume` 外全部拒绝（含观察/动作/应用） | 用户明示继续后 `computer_resume`；解锁后先重新观察；见 §10 |

## 7. 动作是否生效

| 现象 | 判断 | 处理 |
|---|---|---|
| `effect:unverifiable` | 已送达但驱动无法确认 | `screen_observe` 看差分；或用 `computer_verify` |
| `suspected_noop` | 引擎受理但怀疑未生效 | 不要立即重放；先 observe，再决定 |
| 超时（`OPERATION_TIMEOUT`） | 结果未知，可能延迟成功/已触发模态 | 等待 5–10s 后 observe；不要重放非幂等动作 |
| 输入后界面没变 | 通道不对/焦点不对/输入被忽略 | 指定 element 走 ValuePattern；或点控件后输入 |
| 输入回读不一致 | 部分写入/错字/焦点丢失 | 回执只报长度；修正后 `inputUnconfirmed` 解除；保存意图被拦 |
| 文档类输入后标题无星号/显示未修改 | UIA 文本注入可能不置脏标记，不代表没写入 | 不要用 SPACE/BACKSPACE/重复输入强制置脏；直接保存或回读/观察核对正文；`set_value` 也可能不置脏 |
| 保存对话框反复出现 | 文件名框旧值被隐藏/点错按钮/输入未确认 | 观察输入框 `值="..."`；点“保存”前确认路径；先解除 `[input_unconfirmed]` |
| 另存为文件名变成旧值+新值 | `computer_type` 是追加输入，不是覆盖 | 预填字段优先 `computer_set_value`；`ctrl+a` 在 WinUI 对话框可能不可用 |
| 菜单 `effect:unverifiable` | 菜单可能已开/未开 | 不要重复点同一项；先 observe 看弹出菜单 |
| `app_launch` 后关不掉 | 子进程可能为 High IL + UIPI；0.52.13 的 PowerShell 实测为 Medium，不能一律假定 | 先读子进程 IL；高完整性窗口提示用户手动关闭，不要按进程名杀 |

## 8. 目标与通道

| 现象 | 常见原因 | 处理 |
|---|---|---|
| Explorer 文件项单击后打开了文件 | 后台坐标点击走 UIA Invoke | 单选传 `foreground=true`；多选 Ctrl+click 已自动前台 |
| 点错按钮 | 坐标取最近元素/预览缩放 | 回执会回显目标；用 element 或 zoom |
| WinUI 组合键 4s 超时/找不到 AcceleratorKey | 命令在关闭菜单里；XAML/WinUI 不消费后台按键 | 点菜单栏项 → 观察 → 点菜单项；`xamlKeyFallback: auto` / `xamlPressFallback: auto` 实验性 |
| `menu_path_unavailable` | XAML 菜单驱动走不到 | 改点控件；不要回退像素 |
| `computer_menu` 路径含 `->`/`→` 失败 | 旧版本只认 `/`、`›`、`>` | 已归一化 `->`/`→`；仍失败就用数组或点菜单栏项 |
| `computer_menu` 原生兜底返回 `no_hmenu` | WinForms MenuStrip/WPF/WinUI 没有经典 HMENU | 走 UIA/控件路径；不要坐标点击 |
| Win+R 打开 Command Palette 而不是 Run | 本机策略把 Win+R 映射到 CmdPal；其 AX 为空、不能前台激活 | 用 `app_launch`/开始菜单启动应用；不要在 CmdPal 上反复输入 |
| 拖动没反应 | 目标不接受后台 drag/坐标偏移 | 先激活/聚焦；必要时 `foreground=true`；modifier 在 0.39+ 走原生，否则走私有 helper |
| 拖动后窗口位置变了 | 起点落在标题栏，drag 移动了窗口 | 回执会提示“起点在标题栏”；重新 observe，不要把它当点击/落点证据 |
| 私有拖拽报 `[private_drag_zoom_unsupported]` | 私有路径不复刻 zoom | 用窗口截图坐标重发 |
| 私有拖拽报 `[private_drag_no_frame]` | 快照缺 screenOrigin/截图尺寸 | 全量 observe（不要 query）再拖 |
| `[relative_coordinate_invalid]` / `[relative_coordinate_unavailable]` / `[relative_from_zoom_conflict]` | relative 不是 0–999 整数/缺截图尺寸/目标窗口不一致/与 element 或 from_zoom 或 real 混用 | 按错误提示修正坐标空间；先全量观察目标窗口；relative 与 from_zoom 二选一 |
| `[pointer_capture_missing]` | 0.52+ 像素动作缺少同窗口截图上下文且预取失败 | 先 `screen_observe(mode="native")` 或改 element 编号；不要重复盲点 |

## 9. PTC 对象桥与动态工具面

| 现象 | 常见原因 | 处理 |
|---|---|---|
| `ptcBridge:on` 但工具列表没有 `computer_cua` | 当前不是 PTC preset Agent；或仍为默认 `off` | 仅 PTC preset 声明；检查 `agentPresets.composedPreset(agent.ctx) === 'ptc'`；standalone 无 `agentPresets` 时才全局注册 |
| Standard 工具面出现 `computer_cua` | 旧宿主/错误注册路径；0.3 `ctx.tools.register` 不接受 `{when}` | 确认 dsh 0.3 走 `AgentToolRegistry`、0.2.2 走 `{when}`；`npm run check`/`tests/ptc.test.mjs` 覆盖门控 |
| `computer_do` 无法路由 `computer_cua` | 设计如此：PTC-only 工具不进入 dispatcher catalog | 在 PTC preset 中通过 `tools.computer_cua` 或 `connectCua` 使用 |
| `OBSERVE_REQUIRED` / `STALE_SNAPSHOT` | 未先 `getAccessibilityTree()`；同一 Agent 的新观察替换了旧 `snapshotId` | 重新 `getState`；元素 ID 必须来自最新快照；不同 Agent 快照隔离 |
| `IMAGE_UNSUPPORTED` / `ATTACHMENTS_UNAVAILABLE` / `SCREENSHOT_REQUIRED` | 模型不支持 image / 组合缺 attachments / 缺同窗口截图上下文 | 换视觉模型或只用 AX；挂载 attachments；先 `screenshot()` 或重新观察 |
| `CAPABILITY_UNAVAILABLE`（`sendKeyEvent`） | 方法缺口：不近似，返回诊断 | 改用 `pressKey()`；不要用坐标点击/输入猜 |
| `CAPABILITY_UNAVAILABLE`（`performAction`/`scroll`/`selectText`） | 未映射 action / 目标无 ScrollPattern / 目标无 TextPattern / helper 不可用 | 看 `details.alternatives`/`availableActions`/`details.code`；可运行 `node evals/probe-uia-patterns.mjs --window <benign>` 只读探查；改用 `invoke()`/`setValue()`/`computer_scroll` 等替代 |
| `CAPABILITY_OPTION_UNAVAILABLE` | middle click、holdMs+双击/右键双击、驱动 clickHold=false 的 holdMs、html paste、getState details/maxDepth/includeMenus、command/fn 修饰键、缺 screenOrigin 等 | 去掉该选项或改用替代路径；`click.holdMs` 不会降级成普通点击 |
| `USER_ACTIVE` | 默认活动准入/发送前 `preSendGuard` 或 `inputGapMs>0` 检测到外部键鼠活跃（显式/默认 <1000ms、同窗自动/长手势 <1500ms；精确自有注入归属；歧义与双采样不稳定 fail-closed）；本次未发送 | 先停止输入/等待并重新观察；不要连续重试；`FOREGROUND_CONTENDED` 为自动升级目标不在前台一律让出（不按空闲抢前台）；`ACTIVITY_UNAVAILABLE` 为 helper/探针失败 fail-closed |
| `scroll` 返回 `moved:false` / effect unverified | 目标点没有可滚动 UIA pattern 或其百分比不可读；WinForms/PowerShell 托管目标可能不暴露 pattern | 改用 `computer_scroll`/PageDown/滚动条；WPF `ScrollViewer` 已实测可滚；不要把 `unverified` 当 pass |
| `selectText` 返回 `OPERATION_FAILED`（`text_not_found`）或缺口错误 | 文本不在 TextPattern 文档/目标无 TextPattern/无坐标或窗口原点；密码元素/候选返回 `password_protected`；策略拒绝返回 `POLICY_DENIED` | 修正文本/先确认控件；可改用 `setValue()` 或 `click()+pressKey("ctrl+a")`；密码控件必须由用户本人操作；`POLICY_DENIED` 按策略配置处理 |
| `OPERATION_LOCKED` | `computer_stop` 锁存 | 用户明示继续后 `computer_resume`；stop 会停 UIA/密码/privateDrag/MCP transport 并 reject pending；resume 后先观察 |
| `surfaceMode=expand` 同一步调用新增工具报 `UNKNOWN_TOOL` | 工具更新从下一条模型请求生效 | 当前步骤先用 `computer_do({action:"call"})` 路由；下一步再直接调用 |
| `surfaceMode=expand` 重载/恢复后工具变少 | per-Agent 展开状态随进程/apply 重置，恢复为折叠态 | 预期；需要时重新 `computer_do({action:"expand"})`；`Session.toolHistory` 保留历史 addition 并记录 tool-removal |
| 0.2.2 上配置 `expand` 后 `status` 显示 `dispatcher` | 缺少 `AgentToolRegistry`/`ctx.tools.include`/`ctx.on`，已降级 | 预期 warning + 降级；`computer_do` schema 无 `expand`/`groups`；使用稳定 dispatcher 面 |
| 期待 `expand` 带来缓存收益但实测不升反降 | 路由未声明 `toolUpdate`（fallback 完整列表）或任务太轻；真实 3×3 实验无重复收益、总 token 更高 | 保持 opt-in、默认 `dispatcher`；不宣称缓存收益；详见 [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md) §5.3 |
| PTC 工具数比普通面多 1 个 | `ptcBridge:on` 且当前为 PTC preset，额外声明 `computer_cua`（23 → 24） | 预期；Standard 面仍 23；`computer_cua` 不进入 dispatcher catalog |

## 10. 生命周期与 stop/resume

| 现象 | 原因与处理 |
|---|---|
| stop 后除 `computer_resume` 外全部拒绝 | 设计锁存；`computer_stop` 清空当前 Agent 快照与输入未确认、停止 background/UIA/密码/privateDrag helper、发 `end_session` 后停止 MCP transport，再置 `stopped`。观察也拒绝；解锁只能由用户明示后 `computer_resume` |
| `computer_resume` 返回解锁失败 | 驱动会话未重建（`start_session` 被拒绝/错误）；锁存保持，检查驱动/daemon 后重试；成功后快照为空，必须先重新观察 |
| stop 期间在途 MCP 请求报错/被 reject | 显式 stop 会 reject pending 且不触发 CLI 回退；等待 resume 重新握手/重新调用 |
| apply/重载后旧快照/焦点失效 | `resetSessionForApply` 重置 per-Agent RuntimeState、windowMap、光标滑行、background、持久 helper、原生按钮 latch、策略批准；这是预期换代 |
| 插件卸载/宿主退出后 helper 仍在 | `apply` 注册 `ctx.effect` 卸载清理；若宿主异常退出，helper 按空闲超时退出（UIA/密码/background/privateDrag）；检查并只清理本次插件启动的子进程，不要按进程名杀用户应用 |
| 多次 apply 后仍有旧 Agent 状态 | 旧 Agent 的 `WeakMap` 状态已被丢弃，下次访问得到全新状态；确认没有共享全局旧状态（当前 `lastClickTarget` 等都在 per-Agent RuntimeState，无 `lastActive` 回退） |

## 11. 评测与清理

eval 排障（setup fail-closed、cleanup `dirty`、`Add-Type` 找不到 TEMP 下的 `*.cs`、TabState 备份/恢复）统一见 [evals/README §4](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/README.md)；窗口/标签清理规则的权威版本见 [WINDOWS](WINDOWS.md) §7。共同底线：按 HWND/标签证明归属，绝不按进程名杀；**不要把 `dirty` 当 pass**。

## 12. 需要更多证据时

- `verboseReceipts: true`：动作回执附原始 JSON。
- `trajectoryFile` 或 `DSH_CU_TRAJECTORY_FILE`：写 JSONL；用 `node evals/analyze-trajectory.mjs <file>` 看观察/动作、stub、未验证、重复、指针移动；轨迹包含 `policy_decision`/`ptc_call` 审计事件。
- 会话日志：`~/.dsh/sessions/<projectKey>/<sessionId>/session.v4.jsonl.zstd`；多 zstd frame，逐帧解压后按行解析。
- 原始证据按日期归档在 [EVIDENCE](EVIDENCE.md)；当前矩阵见 [VERIFICATION](../VERIFICATION.md)；离线/真机检查命令见 [TESTING](TESTING.md)。
