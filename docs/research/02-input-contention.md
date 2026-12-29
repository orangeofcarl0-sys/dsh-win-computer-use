# 02 — 桌面输入所有权与控制权协作（Input Contention）调研

> 产品问题①：**如何不抢用户鼠标键盘 / 不被用户抢鼠标键盘**。
> 日期：2026-12-29。基线：当前工作树（25 个工具、39 个顶层配置键、默认零审批；`cua-driver 0.87.0` 默认基线，`0.52.13` 兼容基线）。
> 方法：只读代码与仓库文档审查 + 公开系统文档检索；**未运行真机、桌面、驱动或模型评测，未修改本机驱动/进程/桌面/配置**。
> 证据标记：`【代码】` 为静态阅读事实（附文件:行号）；`【文档】` 为仓库文档；`【实测】` 为仓库既有真机/探针记录（非本次新跑）；`【公开】` 为 Microsoft/公开资料；`【假设】` 为未验证推断；`【建议】` 为设计主张。行号以本次工作树为准。

## 0. 结论摘要

1. **现状是“通道避让 + 策略授权”，不是“输入所有权仲裁”**。代码里没有 lease、仲裁、抢占、心跳或按窗口/会话的输入协调器（全仓关键词检索为空）；真正防止互相干扰的只有后台优先路由、`inputGapMs` 空闲门禁、部分 B1–B3 光标预检、策略开关与事后锁存。
2. **默认 `deliveryMode=auto` 并不保证不抢前台**：L1 后台不可用时会自动升到 L2 前台（驱动激活→输入→恢复），再升到 L3 `bring_to_front`（仓库文档明确其“绕 Windows 前台锁”，`WINDOWS.md:35-57`）。默认 `autonomy.systemInput=auto` 不阻止这两级升级；L2/L3 在升级发生前只做策略询问，**不做用户活动复查**。
3. **`inputGapMs` 是粗粒度、opt-in、默认关闭的门禁，不是安全边界**：它轮询 `GetLastInputInfo` 的会话级空闲时间；实测合成输入也会刷新该值（`EVIDENCE.md:934-938`）；帮助器不可用/探测失败/无目标时会放行；在 `auto` 模式下它在 **L1 之前**检查，因此会拦掉本来无需前台的 L1 动作，却**不会**在 `cuaDeliver` 真正升级 L2/L3 时再查一次。
4. **前台恢复是无条件回溯，而不是比较后恢复（没有 CAS）**：`foreground.js` 保存 `previous_fg_hwnd` 后，在动作/超时/异常路径都会尽力 `bring_to_front(previous)`；它没有在恢复前检查“当前前台是否仍是代理刚激活的目标”。用户若在代理动作中途切走窗口，恢复可能把用户的新窗口再切走。`0.87` 驱动的 `foreground_changed` 在插件里只被归一化成 `unverifiable + warning`（`normalize.js:383-393`），没有作为“用户抢占”中止后续步骤。
5. **“虚拟光标”和“真实输入”在文案与心智上混在一起**：`glideCursor` 移动的是驱动虚拟覆盖层，且只在显式前台路径生效（`human.js:55-112`、`actions.js:445-451`）；但 `computer_click` 工具说明同时写着“点击的是 cua-driver 的虚拟光标，不抢真实鼠标”和“foreground 点击……会移动指针”（`tool-defs/actions.js:20`）。真正的前台点击/组合键/拖拽/`hover(real=true)`/B2/B3 会进入真实输入面或改动窗口，必须按“真实输入”治理。
6. **后台通道（B0/B1）不抢前台/光标，但不是“用户正在操作也无感”**：B0（`WM_*`/`BM_CLICK`/`WM_CHAR`）没有用户活动预检，也不更新 OS 修饰键/IME；B1 合成触控只有约 300ms 的“光标是否在动”预检（`DesktopBusy`，`tools/background-input.ps1:434-448`），不检查键盘/输入法；B2 `cursor` 会全局 `BlockInput` 并移动真实光标；B3 会临时移动目标窗口，并在外部移动时可能触发全局输入锁存。四者默认全关且仅对无 UIA 目标、部分需 `allowedApps`，但一旦开启，用户活动窗口有限。
7. **并发与多实例没有共享仲裁**：快照按 Agent 隔离，但动作没有全局互斥；`0.87` 的 MCP 串行化只作用于同一 transport（同一插件进程的驱动连接，`cua.js:117-121`），侧车之间有各自队列；跨进程/多插件实例/官方 Computer Use 都没有互斥或租约，只有 `hostWindowGuard` 保护宿主自身窗口与一条“共享桌面，建议只启用一套”的提示（`AUTONOMY.md:20`、`tool-defs/meta.js:328`）。
8. **推荐目标**：在现有 `guard → policy → repeat` 管线之后增加桌面级 `InputCoordinator`：只读活动探针（不经过动作队列）+ 每目标后台互斥 + 真实输入面独占 lease + 自有注入记账 + 前台 CAS + 非幂等动作意图日志；用户输入是最高优先级的中止信号，**绝不抢回**。先做不改配置键的 Phase 1（升级点复查、恢复 CAS、`foreground_changed` 抢占分类、探针解耦），再做进程内协调，最后按产品拍板决定是否做跨进程 broker 与嵌套 `autonomy` 配置。
9. **可立刻使用的收紧配置**（零代码、不新增键）：`deliveryMode: background` + `autonomy.systemInput: deny` + `allowedApps` 非空 + `autonomy.realPointer: deny` + `autonomy.subagents.realPointer: deny` + 保持 `backgroundInput/syntheticPointer/anchoredInput: off`；但要明确：这仍**拦不住** `computer_activate` 与 `app_launch(bring_to_front)`（它们不在 `systemInput` 分类内），而且显式 `foreground=true` 会被 `systemInput=deny` 拒绝。
10. **安全底线**：只做已授权、同会话、同/低完整性目标的协作式自动化；不绕过锁屏/UAC/安全桌面、不启用 UIAccess、不借 `AttachThreadInput`/全局钩子/内核驱动对抗用户或安全机制；B2 `BlockInput`/`ClipCursor` 和 B3 移窗只保留显式 opt-in，不与“用户优先”原则冲突地默认开启。

---

## 1. 现状能力地图与缺口

### 1.1 先定义“抢”与“被抢”

本报告把输入竞争拆成四个面，避免只讨论“前台焦点”而漏掉共享状态与语义竞态：

| 面 | 内容 | 对用户的典型感知 | 对本插件的主要路径 |
|---|---|---|---|
| **真实输入面** | OS 输入队列、真实指针、物理/合成键盘、全局阻塞/裁剪 | 指针自己动、按键跑到别的窗口、鼠标/键盘短暂失灵 | 驱动 L2/L3、`foreground=true`、组合键、私有拖拽、`hover(real=true)`、B2 `BlockInput`/`ClipCursor`、B3 移窗 |
| **前台/焦点面** | 当前前台窗口、线程焦点、Z 序、激活 | 正在用的窗口被切走、恢复时又被切回旧窗口 | 驱动 `bring_to_front`、L3、私有拖拽 helper、`computer_activate`、`app_launch(bring_to_front)`；PTC `show` 设计为非激活 |
| **代理覆盖层** | 驱动虚拟光标/agent cursor overlay | 屏幕上多出一个代理光标/高亮；不改变真实指针 | `move_cursor` / 0.87 `hover`（`real=false`）、`glideCursor`、`cursorTheme` |
| **共享语义面** | 目标窗口 UI 状态、剪贴板、IME 组合、窗口几何、快照代次 | 自己刚输入的字被追加/覆盖、窗口跳位、剪贴板被覆盖 | UIA `SetValue`/`Invoke`、B0 消息、B3 移窗、PTC `paste`（剪贴板）、所有基于旧快照的坐标/编号动作 |

**判据（本报告采用）**：
- “不抢用户” = 动作不改变真实指针/键盘/前台/焦点/窗口位置（或只在用户明确让出且可预期地短暂使用后恢复），并且用户随时可以打断；
- “不被用户抢” = 用户开始输入、切换前台、移动/最小化窗口或进入锁屏/UAC 时，代理**停止后续输入、放弃旧快照、不抢回前台/光标**；在途原子动作若无法撤回则如实报“可能已发送”，不重放；
- 用户优先级高于任何代理、任何子 Agent；进程内策略授权（`systemInput`）是“能不能用系统输入”，而租约/活动检测是“现在能不能用”，两者不能互相替代。

### 1.2 请求管线与现有状态护栏

`wrap` 的当前顺序（`lib/pipeline.js:114-198`）：

```text
opsGate（computer_stop 锁存，computer_do 例外）
  → inputCleanupSuspect（仅 INPUT_MUTATION_TOOLS；跨 Agent 进程级锁存）
  → 未知参数拒绝
  → guard（快照/白名单/密码硬保护/inputUnconfirmed 保存门禁）
  → authorizeAction（hostWindowGuard → evaluatePolicy → ask 审批）
  → checkRepeat（5s 重复点击抑制）
  → impl(args, cfg, exec)
       → 可能走 native-dialog / nativeButtonTrigger / backgroundInput 分支
       → inputGapMs 门禁（位置见 §1.4）
       → glideCursor（仅确定前台坐标动作）
       → humanClick / cuaDeliver / privateDrag
  → settleAction（拒绝/未送达/未验证/未消费语义）→ 可选回读/复核/expect
```

关键状态事实：
- **per-Agent**：`RuntimeState`（`WeakMap<Agent>` + `AsyncLocalStorage`）保存快照、`inputUnconfirmed`、`loopGuard`、`lastClickTarget`、`passwordScanCache` 等；不同 Agent/子 Agent 的快照互不替换（`runtimeState.js:136-165`，`WINDOWS.md:152`）。
- **进程级**：`sessionGeneration`（apply/stop/resume 递增）、`inputCleanupState`（全局输入清理锁存）、`driverAccess` 缓存、`windowMap`、`lastGlide`、驱动能力缓存等（`runtimeState.js:37-58,101-128`；`human.js:27`）。注意 `resetRuntimeState()` 会清空 `inputCleanupState`（`runtimeState.js:168-175`）。
- **驱动会话**：`CUA_SESSION = process.env.CUA_SESSION || \`dsh-win-computer-use-${process.pid}\``（`cua.js:55`），每进程一个标签；`apply()` 立即 `start_session` 并下发光标主题（`index.js:165-180`）。
- **锁存**：`computer_stop` 清快照、停后台 helper/sidecar、`end_session` 并锁存；`computer_resume` 成功才解锁并清 `inputCleanupState`（`ops.js:38-83`）。`computer_stop` 的 generation 递增会让跨代调用在边界处得到 `GENERATION_STALE`，但**已写入 OS 输入队列的事件不能被撤回**。

### 1.3 通道能力表（哪些抢真实输入、哪些不抢）

> 表中“默认启用”指 `lib/config.js` 默认值且目标满足准入条件；具体工具仍受快照/TTL/策略/目标约束。驱动内部具体实现只按仓库文档与公开文档陈述，未审计驱动源码。

| 路径（主要代码/文档） | 真实指针/键盘注入 | 可能改前台/焦点 | 其他扰动 | 默认与门槛 | 恢复/失败语义 |
|---|---|---|---|---|---|
| UIA `InvokePattern` / `ValuePattern.SetValue` / `ScrollPattern` / `TextPattern`（驱动 L1；PTC `native.js`/`tool-interact.js`） | 否（设计上） | 通常否；由 provider 实现决定 | 目标语义变化；`Invoke` 官方要求“应尽快返回”，但实现可阻塞；`SetValue` 可失败/只读 | 默认 `deliveryMode=auto` 首选；元素/快照约束 | provider 拒绝、不可用、模态阻塞（可能 30s）；回读/未验证语义 |
| 原生 `#32770` Button `BM_CLICK`、标准 Button `BM_CLICK`、HMENU `WM_COMMAND`（`nativeDialogs.js`、`nativeButtonTrigger.js`、`nativeMenus.js`） | 否 | 否 | 消息级调用；同 pid/唯一匹配；不验证业务效果 | `nativeDialogs:auto`；`nativeButtonTrigger`/`nativeMenus` 默认 off | 只投递消息；`unverifiable`；超时不自动重试 |
| 驱动后台投递（L1：UIA hit-test / PostMessage / synthetic 路由） | 否（设计上；具体路由由驱动决定） | 否（设计上） | 目标可忽略；移动/模态可能改变命中；`unverifiable` | `deliveryMode=auto/background` 的 L1 | 命中 `background_unavailable`/`unverifiable` 时 `auto` 可能升级（见下） |
| B0 窗口消息：`PostMessage(WM_MOUSE*)`、`SendMessageTimeout(WM_KEY*/WM_CHAR)`、`BM_CLICK`（`background-input.ps1:705-855`） | 否 | 否（`WM_ACTIVATE` 是假激活消息，不是 `SetForegroundWindow`） | 不更新 OS 修饰键状态；无 IME/代理对合并；光标轮询/原始输入目标无效；目标可忽略 | `backgroundInput:auto`，默认 off；无交互 UIA 且分类 `message`；B0 不要求 `allowedApps` | 超时/退出/清理失败可登记全局锁存；未验证，不自动升级 |
| B1 合成触控（`InjectSyntheticPointerInput(PT_TOUCH)`，`background-input.ps1:1591-1713`） | 否（不移动光标） | 设计上否；回执记录 `foregroundChanged` | 创建 4×4 `TOPMOST|NOACTIVATE|LAYERED` anchor；全局注入触控流；遮挡/锚点被挡失败关闭 | `syntheticPointer:auto/promote`，默认 off；需 `allowedApps` 精确包含 `snap.appName` | 仅左单击；失败不降级；`complete=false`/光标漂移/未释放可登记锁存 |
| B2 光标锚定 `cursor`（`BlockInput` + `SetCursorPos` + PostMessage，`background-input.ps1:858-971`） | **是**：移动真实光标；**全局阻塞物理键盘+鼠标**（`BlockInput(TRUE)`） | 否（不激活目标） | 用户在这 ~100–200ms 内物理输入不生效；部分会话 `BlockInput` 被拒；回执带 `inputBlockedMs` | `anchoredInput:cursor`，默认 off；需 `allowedApps`；仅左单击 | `BlockInput` 失败则不移光标；还原失败/未解除阻塞登记锁存；helper 退出可释放阻塞 |
| B2 `cursor-clip`（`ClipCursor` 5×5 + `SetCursorPos`，`background-input.ps1:979-1101`） | **是**：移动真实光标并在目标周围裁剪光标 | 否 | 不阻塞键盘；其他应用/用户光标被限制在 5×5；1.5s watchdog 还原 `ClipCursor` | `anchoredInput:cursor-clip`，默认 off；需 `allowedApps` | 预检/点击前检查光标漂移；clip/光标还原失败登记锁存 |
| B3 窗口锚定（移动目标窗口使目标点落在当前光标下，`background-input.ps1:1138-1264`） | 否（不移动光标） | 否 | **临时移动目标窗口**（`SWP_NOACTIVATE`）；最大化/最小化/无边框全屏拒绝；外部移动不抢回 | `anchoredInput:window`，默认 off；需 `allowedApps` | 外部移动后未还原时 `warning_code=window_changed_externally`；可能因 `complete=false` 触发锁存 |
| 驱动 L2 前台投递（`delivery_mode=foreground`；`cua.js:285-322`） | **是**（`WINDOWS.md:57` 明示前台点击会移动指针；`SendInput`） | **是** | OS 输入流；UIPI 拦截可能静默；不重置键盘状态；IME 影响 | `auto` 命中 `background_unavailable` 时自动；`foreground` 模式全部 | 依赖驱动激活→动作→恢复；插件不检查升级瞬间用户活动；0.87 `foreground_changed` 仅 warning |
| 驱动 L3 `bring_to_front` 绕锁重试（`cua.js:323-329`、`foreground.js:52-144`） | **是**（随后 foreground 动作） | **是**；`WINDOWS.md:35-57` 明确“AttachThreadInput 绕 Windows 前台锁” | 目标原有前台被保存为 `previous_fg_hwnd`，动作后尽力恢复 | `auto` 遇到 `foreground_unavailable` 或特定 `unverifiable` 指针动作自动；`foreground` 模式遇 `foreground_unavailable` 也走 | 恢复无 CAS；恢复失败只写回执；超时/异常路径也尝试恢复 |
| 显式 `foreground=true` 的 pointer 动作（`cua.js:237-240`、`foreground.js`） | **是** | **是** | 前置激活一次→只动作一次→恢复；不做失败后重试 | 工具参数；`modifier` 也强制 | 严格前置失败 `SYSTEM_INPUT_ACTIVATION_FAILED`；原前台未恢复只提示 |
| 组合键 / `modifier` 点击 / 组合键拖拽（`actions.js:690-715,1095-1103`） | **是** | **是** | 后台 synthetic 不更新 OS 修饰键；Win 键 fail-closed；XAML 可能走 UIA 加速器 | 组合键自动强制前台（`WINDOWS.md:53`）；modifier 点击同样 | XAML 加速器失败有 fallback/指引；驱动自动恢复；未验证不 L3（hotkey） |
| 私有 SendInput 拖拽（`actions.js:942-1074`、`tools/private-drag.ps1`） | **是**（`SetCursorPos` + `SendInput` 鼠标/键盘） | **是**（`SetForegroundWindow` + `AttachThreadInput`） | 原子手势；修饰键持有到 drop；基于 `GetAsyncKeyState` 避免重复按/代释放；`dwell_ms>0` 强制 | `dwell_ms>0` 或旧驱动/`dragEngine=private` 的 modifier 拖拽 | 失败清理/卡键/恢复失败登记全局锁存；插件在 helper 返回后还可能再恢复一次原前台（`actions.js:1009`） |
| PTC `paste`（`ptc/tool-interact.js:10-16,491+`） | 前台 `Ctrl+V`（组合键→系统输入） | **是**（组合键强制前台） | **覆盖剪贴板**且不自动恢复；写剪贴板后固定 400ms 再粘贴，不自动重试 | `ptcBridge:on` 且 PTC 主动调用；受 `systemInput`/`inputGap` 约束 | 剪贴板争用导致静默失败时只报未验证；不恢复用户剪贴板 |
| `computer_activate` / `app_launch(bring_to_front)`（`actions.js:1198-1317`） | 否 | **是**（`bring_to_front`；`activate` 不恢复原前台） | 窗口/焦点管理；`allowedApps`/策略可约束目标应用 | 工具显式调用；`inputGapMs>0` 时会在动作前检查；**不在 `systemInput` 分类内** | 激活失败只报失败；`activate` 不保存/恢复原前台 |
| PTC `show`（`ptc/native.js`、`background-input.ps1:1267-1298`） | 否 | 设计上否（`SW_SHOWNOACTIVATE`）；少数应用可能自行激活，回执 `foregroundChanged` | 非激活恢复最小化窗口 | `ptcBridge:on` + 显式 `show`；不复用系统输入分类 | 报告 `foregroundChanged`；不抢焦点但无法保证应用不抢 |
| 虚拟光标/装饰滑行：`move_cursor`（0.52）/ `hover`（0.87，`real=false`）（`human.js:55-112`） | 否（虚拟覆盖层；`observe/target.js:77-80,146-173` 把 agent cursor overlay 排除在观察目标外） | 否（设计上） | 0.52 单次移动约 2–3s；0.87 走 `hover`；装饰性，失败不阻断 | 仅在显式前台投递且像素坐标路径触发；`cursorMotion=off` 可关 | 每段 3s 超时并吞错；同目标 2s/16px 跳过（`lastGlide` 进程级） |
| `computer_hover(real=true)`（`ops.js:374-447`） | **是**（`scope=desktop`，真实光标屏幕坐标） | 否（移动指针，不激活） | 需 `inputGapMs` 门禁（有目标时）；无目标窗口时门禁直接跳过 | 显式参数；`autonomy.realPointer`/`subagents.realPointer` 只约束这条路径 | 只移动，不恢复原光标；不验证悬停效果 |
| 剪贴板读/写（`ops.js:238-270`） | 否 | 否 | 共享剪贴板内容被读取/覆盖；不恢复 | 工具显式调用；`locked` 禁止剪贴板 | 无租约；与用户复制/粘贴竞争 |

### 1.4 关键机制逐项核对

#### A. 三级投递与前台恢复（`cua.js` / `foreground.js`）

`cuaDeliver`（`cua.js:227-329`）事实：
- `force = opts.forceForeground || deliveryMode === 'foreground'`。
- **强制前台 pointer 动作**（click/scroll/drag，且带 pid+window_id）：`preflightForegroundAction` 直接 `bring_to_front → 动作一次 → 恢复`，**不做失败后重试**（防止点两遍）；前置激活明确失败且未发送时抛 `SYSTEM_INPUT_ACTIVATION_FAILED`（`actionSent:false`、`not_sent`、`retry:reobserve`，`cua.js:331-340,376-382`）。
- `0.85+` 的 `type_text` 强制前台/升级前也走 `preflightForegroundInput`（先激活再输入再恢复），避免 WPF 激活后立即 SendInput 丢首字符（`cua.js:216-225,241-244`）。
- **auto 的 L1**：先调驱动 `delivery_mode:'background'`。若返回 `background_unavailable`，先调用 `escalationGate`（**只做 `systemInput` 策略**，`cua.js:285-288,354-366`），再以 `foreground` 重试；若 `foreground_unavailable`，走 L3 `bring_to_front`。非 element_token、非 accessibility/uia 路由的 `unverifiable` 指针/滚轮动作也允许 L3；element_token 与 accessibility/uia 路由已发送的动作不再 L3（`cua.js:188-213,273-282`，修复过 WPF 双击/双提交，`EVIDENCE.md` §92）。
- **恢复逻辑**（`foreground.js:28-45,101-144`）：`bringToFrontAndRun` 从 `bring_to_front` 取 `previous_fg_hwnd`，动作结束后若它与目标不同，就调用 `restoreForeground`（未知 pid 时补 `list_windows` 查询），再调驱动 `bring_to_front`。**它不查询当前前台是不是用户刚切过去的窗口**；只有 `previous_fg_hwnd == 目标 window_id` 时才跳过恢复自己。超时/异常路径同样尝试恢复（1s/3s 超时）。恢复失败或拿不到 `previous_fg_hwnd` 只在回执写“原前台未恢复/未确认”，不会登记全局输入锁存，也不会中断后续 Agent 动作。
- **状态未验证语义**：`settleAction` 对 `effect=unverifiable` 标 `markConsumed` + `markSuspect`；`background_unavailable` 不消费快照，允许前台重试；`foreground_unavailable` 也不消费快照（`receipt.js:211-246`）。这为“升级/重试”留下了合法路径，但也意味着默认 `auto` 的单次点击可能在用户看来“后台变前台重试”而没有任何确认。

#### B. `inputGapMs`（`lib/inputGap.js` + `backgroundInput.js:272-290` + helper `InputIdleMs`）

- 默认 `0`（关闭，零 probe 调用）；范围 `0–10000`（`config.js:147-148`）。
- `needsInputGap(cfg, explicitForeground)`：`inputGapMs<=0 → false`；`explicitForeground=true → true`；否则 `deliveryMode !== 'background'` 即 true（`inputGap.js:12-17`）。因此**默认 `auto` 模式下，click/type/key/scroll/drag 在尝试 L1 之前就会查空闲**；`background` 模式下只有显式前台/modifier/组合键/true 等触发。`computer_activate` 与 `app_launch(bring_to_front)` 无条件检查（有目标时）；`hover(real=true)` 仅 `real` 检查，且无目标时由 `waitForInputGap` 返回 `{ok:true, unavailable:true}` 放行（`ops.js:391-402`、`backgroundInput.js:274-276`）。
- `waitForInputGap`（`backgroundInput.js:272-290`）：`deadline = now + min(2000, max(200, 2*gapMs))`，循环调用 `client.probe({hwnd,pid},{timeoutMs:1500})`；若 `raw.ok !== true`、`client` 不可用、无目标 → `{ok:true, unavailable:true}`（**fail-open**）；若空闲 `inputIdleMs >= gapMs` 放行；超过 deadline 返回 `{ok:false, code:'USER_ACTIVE', idleMs, gapMs}`，上层回执“本次未发送，不要连续重试”（`inputGap.js:23-36`）。
- **实测**：`inputGapMs:3000` 时，受控合成 F24 键后 `inputIdleMs` 变 156ms，立即前台 click 返回 `USER_ACTIVE`、fixture `clicks=0`；静默到 3109ms 后同一点击成功 `clicks=1`（`EVIDENCE.md:934-938`）。同时这也证明**代理/第三方合成输入本身会刷新 `GetLastInputInfo`**，无法用它区分“用户”与“注入”。
- **缺口**：
  1. **升级瞬间不复查**：`cuaDeliver` 的 L2/L3 只看 `systemInput` 策略（`escalationGate`），不调用 `inputGapGate`；入口检查到实际 `bring_to_front` 之间还有 `glideCursor`（最多 3s/段的多次驱动往返）、capture 预取、驱动排队，用户可在期间开始输入。`STRUCTURE-REVIEW.md:186` 也明确“auto 升级路径仍留给投递链与 InputGap 预检设计后续评估”。
  2. **时点错位**：`auto` 在 L1 前就检查，用户活跃会连本可纯后台完成的 UIA 操作一起拒绝（保守但降低可用性）；反之 `background` 模式若未显式 `foreground`，又完全不保护。
  3. **覆盖缺口**：`backgroundInput` 分支在 `inputGap` 检查之前 `return`（`actions.js:423-440,589-613,700-716`），B0–B3 不走 `inputGapMs`；B1–B3 只靠 helper 的 250ms 光标 `DesktopBusy` 预检（不查键盘），B0 连该预检也没有。
  4. **帮助器不可用/错误时放行**：PowerShell 缺失、超时、坏响应、无目标都按 `unavailable` 放行；这不是安全边界，但对“用户正在操作”来说方向是 fail-open。
  5. **侧车队列**：`waitForInputGap` 复用 `background-input` 侧车；`createPersistentSidecar.request` 的默认计时从**出队**开始（`sidecar.js:459-469`），若该侧车正在执行最长 30s 的 B0 `postText`，`probe` 可能排队等待超过 `2s` 的循环 deadline（代码层风险，未实测）；同一侧车上的 `stopBackgroundInput` 也要排在其后。
  6. **tick 非严格递增**：`InputIdleMs` 用 `GetTickCount() - dwTime` 并处理回绕（`background-input.ps1:450-458`）；公开文档明确 `dwTime` 不保证递增，可能因原始输入线程/桌面线程时序差或 `SendInput` 自带 tick 而小于前值/与当前 tick 关系异常（`GetLastInputInfo` docs）。若 `dwTime` 略大于 `now`，当前代码会落到回绕分支并算出接近 2^32，再被钳成 `int.MaxValue`，表现为“极久空闲”而放行——这是【代码分析/假设】，需真机验证发生条件。
- `inputGapMs` 现有单测 J1–J9 覆盖 click/type/key/scroll/drag/activate/hover real/launch 前置与 `0` 零 probe（`tests/background-input.test.mjs:745-808`）；但未覆盖升级点复查、B0–B3、帮助器排队、tick 异常与用户中途输入。

#### C. `systemInput` / `realPointer` / `hostWindowGuard`

- `classifySystemInput`（`systemInput.js:59-92`）只对以下分类为系统输入：`FOREGROUND_TOOLS`（click/double/right/type/key/scroll/drag）的 `foreground=true`、全局 `deliveryMode=foreground`、`modifier` 非空、带修饰键的 `computer_key`、`drag.dwell_ms>0`、`hover(real=true)`，以及满足“无交互 UIA + `allowedApps` 显式包含 + 单次左键 + 配置开启 B1–B3”的点击。
- **明确不在内**：`computer_activate`、`show`、`app_launch(bring_to_front)`（`systemInput.js:5-8`、`AUTONOMY.md:152`）；B0 窗口消息也不在内（`AUTONOMY.md:36`）。
- 策略效果（`policy.js:284-309,341-357`）：`auto` 放行；`ask` 会话级询问（子 Agent 拒绝）；`deny` 拒绝显式系统输入并禁止 `auto` 的 L2/L3 升级。`locked` 不会自动强制 `systemInput=deny`（`AUTONOMY.md:30`）。
- `autonomy.realPointer` 与 `subagents.realPointer` 仅约束 `computer_hover(real=true)`，并不阻止前台点击/拖拽/私有拖拽/B2；`systemInput=deny` 才覆盖后者（但也不覆盖窗口激活）。
- `hostWindowGuard`（`hostWindow.js:107-153`）：只作用于 `WINDOW_TARGET_TOOLS`，识别宿主自身（显式服务、测试注入、`process.pid`，Electron/`DSH_HOST_WINDOW_SCAN=1` 时只读扫描）后拒绝 `[host_window_protected]`；身份状态 `unknown` 时放行；**不约束官方 CU 或其他自动化进程**。
- 结论：**`systemInput` 是授权层，不是运行时互斥层**。即使 `systemInput=auto` 允许，仍需活动检测/lease；即使 `systemInput=deny`，若目标是本应用白名单内且模型调用 `computer_activate`，仍可把窗口切到前台。

#### D. 虚拟光标、滑行与真实指针

- `glideCursor`（`human.js:55-112`）：`sameTargetAs` 以 `pid:window_id`、2s、16px 跳过；0.86 无 `move_cursor`/`hover` 直接跳过；0.52+ window scope 需要屏幕原点则加 `origin`；`auto` 只发一次 3s 上限的 `move_cursor`；`human` 先查 `get_cursor_position`，5 段弧线、段间 70ms、每段 3s 上限；所有失败吞掉，不阻断点击。`lastGlide` 是模块级（进程级），不按 Agent 隔离（`human.js:27`；03 调研也指出）。
- `humanAction` 只在 `!from_zoom && motion !== 'off' && (args.foreground===true || hasModifier || cfg.deliveryMode==='foreground')` 时滑行，**auto 后台优先路径不滑行、auto 自动升级也不补滑行**（`actions.js:445-451`；`EVIDENCE.md` §64 减少 `move_cursor` 调用）。装饰滑行与真实点击是两条分开的调用；`humanClose` 的 `humanClick` 最后仍走 `cuaDeliver`（`human.js:176`）。
- 0.52 的 `move_cursor` 是驱动虚拟光标（仓库文档/测试称“虚拟光标/覆盖层”），0.87 映射为 `hover`（`docs/EVIDENCE.md` §102/§103）；`hover(real=true)` 则用 `scope=desktop` 移动真实指针（`ops.js:410-446`）。`observe/target.js` 会把 agent cursor overlay 窗口名称过滤掉，避免成为操作目标。
- **缺口**：工具描述将“虚拟光标”与“不抢真实鼠标”绑定，但前台点击/拖拽/组合键的真实输入面没有被同样显式地呈现；`glideCursor` 的 5 段前台持有可被 03 的 `natural` 档进一步拉长（03 报告 §7 Q1：200–900ms），而输入门禁只在动作入口查一次。

#### E. stop/resume、全局输入清理锁存、generation

- `computer_stop`（`ops.js:38-64`）：递增 generation → 清视觉/按钮 latch/策略批准 → `await stopBackgroundInput()`（restore+shutdown）→ 停密码/OCR/像素等 sidecar → `end_session`（1000ms `waitBounded`）→ 结束本地验证会话 → 停 MCP transport → 清快照/`inputUnconfirmed`/`lastClickTarget` → `state.stopped=true`。之后所有桌面动作包括观察都被 `gate` 拒绝，只有 `computer_resume` 能解锁。
- `computer_resume`（`ops.js:67-83`）：递增 generation，`start_session` 成功才 `state.stopped=false`；清密码缓存/快照/`inputUnconfirmed`/`inputCleanupSuspect`；不自动恢复 helper，下一次命中按需重新启动。
- **全局输入安全锁存**（`runtimeState.js:101-128`）：仅由 privateDrag 的异常/stuck/cleanup/恢复失败，以及 backgroundInput 的 `unreleased`、`key_down_uncertain`、`receiver_changed`、`mouse_up_failed` 等清理警告、`complete=false`（且非 receiverDestroyed）、uncertain helper 错误触发；登记后 `pipeline` 对 `INPUT_MUTATION_TOOLS`、PTC direct native 对输入类返回 `INPUT_CLEANUP_SUSPECT`，只允许观察/验证/状态/stop/resume。它是**进程级、跨 Agent、不跨进程**；`apply` 会清空（若同进程加载多个插件实例，会互相清锁存，属代码风险）。
- **限制**：普通前台恢复失败、`inputGap` 的 `USER_ACTIVE`、`foreground_unavailable`、驱动超时都不登记该锁存；`stop` 不能撤回已入队的输入，也不自动修复光标/窗口/按键状态；它只能阻止后续工具调用（`SECURITY.md:128`、`AUTONOMY.md:154`）。在并发 Agent 场景中，`computer_stop` 的 generation 检查发生在 async 边界，**正在 driver rawCall 内的动作不会因 generation 检查而即时停止**；只有停 transport/结束会话后才可能截断，结果标记为 stale/possibly_sent。

#### F. 后台输入 B0–B3 的准入与检查（`backgroundInput.js` + `tools/background-input.ps1`）

- 路由顺序：显式 B1（`syntheticPointer`）→ 显式 B2/B3（`anchoredInput`）→ B0（`backgroundInput`）；只在 `hasNoActionableUia(snap)` 为真、目标契约分类为 `pointer`/`message`、`from_zoom`/`modifier`/组合键/显式前台/`deliveryMode=foreground` 都未命中时接管；命中后**不进入 `cuaDeliver`，不自动升级/换通道**（`backgroundInput.js:584-655,661-706`；`BACKGROUND-INPUT.md:38-54`）。
- `classifyTarget`（`backgroundInput.js:296-312`）：native-dialog/UIA/安全桌面/不同 session/完整性读取不可知（99/NaN）/目标 IL 高于 helper/不可见/最小化 → 不接管；否则按 `touchWindow` 或 pointer 类名归 `pointer`，其余 `message`。
- helper 的 `CheckAction`（`background-input.ps1:530-544`）：同 session、目标/helper 完整性 rank 均非 99、目标 rank ≤ helper rank、`OpenInputDesktop` 不是 `Default` 就拒绝 `secure_desktop`；`Probe` 额外返回 `foreground`、`focusHwnd`、`inputIdleMs`、`clipCursor`、`virtualScreen`、窗口/客户区/光标位置（`1300-1376`）。
- B0（`705-855`）：`PostMouse` 先查点是否在桌面且 `WindowFromPoint` 属于目标（被遮挡即 `occluded` 未发送）；`PostClick` 对标准 Button 用 `BM_CLICK`，其余 `PostMessage` 鼠标消息并 `Sleep 10/30ms`；`PostKey` 通过 `FocusOrTarget` 选目标线程焦点或目标本身，`SendMessageTimeout(WM_KEYDOWN/UP, SMTO_BLOCK|SMTO_ABORTIFHUNG, 1000ms)`；`PostText` 检查 `ES_PASSWORD` 后逐 UTF-16 code unit 发 `WM_CHAR`，每字符 15ms。**B0 没有 `DesktopBusy`、没有 `inputIdleMs` 检查、没有键盘活动检查**；`PostKey` 本身也没有密码框检查（只在 `PostText` 有；这是旁支安全细节，供安全评审）。
- B1（`1591-1713`）：`SyntheticClick` 先查 `DesktopBusy`（5×50ms 光标位移和 >2）→ 失败 `desktop_busy`；worker 创建 topmost 4×4 anchor 并消费主 pointer 身份；`ExecuteSynthetic` 再查目标可见/点未被遮挡/anchor 未被遮挡、记录 `fgBefore/cursorBefore`，注入 frames 间 12ms，回执 `cursorBefore/cursorAfter/cursorDrift`、`foregroundChanged`；`complete=upOk && anchorUpOk && !cursorMoved`。不查键盘，不保证目标处理 `WM_POINTER`（未验证）。
- B2 `cursor`（`858-971`）：先 `TargetAt`、`ClipCursor` 允许点、`DesktopBusy`；`BlockInput(TRUE)` 成功后才 `SetCursorPos`（30ms 后验证偏差 ≤2px）→ `PostClick` → `finally` 还原光标并 `BlockInput(FALSE)`；`inputUnblocked=false` 置 `Fatal` 让 helper 退出释放阻塞；`BlockInput` 失败时**不移动光标**。**不检查键盘是否正在使用**；用户在这段时间的物理输入被 OS 暂时阻断（公开文档：阻塞期间物理输入不影响同步/异步按键状态；线程退出/ Ctrl+Alt+Del/硬错误会解除）。
- B2 `cursor-clip`（`979-1101`）：`ClipCursor` 5×5 + `SetCursorPos`，不阻断键盘；1.5s watchdog 兜底还原裁剪区；点击前再查光标是否仍在目标；`finally` `ClipCursor(savedClip)` 并 `GetClipCursor` 校验、`SetCursorPos(saved)`。公开文档提醒光标是共享资源，应用必须释放（`ClipCursor` docs）。
- B3（`1138-1264`）：`DesktopBusy` → 最小化/最大化/无边框全屏拒绝 → 计算 `newLeft = cursor.x - client.x - border.x` → `SetWindowPos(...NOACTIVATE|NOSIZE|NOZORDER|ASYNCWINDOWPOS)` → ≤500ms 轮询位置/外部改动 → 查目标点在窗口下且光标未动 → `PostClick` → 50ms 后再查窗口是否被外部移动；若外部移动则不还原，返回 `delivered:true + windowRestored:false + warning_code=window_changed_externally`；否则还原并校验。**不查键盘**，也不在点击瞬间原子地复核光标（只在此前）。
- 清理失败映射（`backgroundInput.js:75-109`）：`complete=false`（delivered 且非 receiverDestroyed）、`unreleased=true`、`key_down_uncertain`、`receiver_changed`、`window_restore_failed`、`cursor_restore_failed`、`clip_restore_failed`、`input_unblock_failed`、`window_changed_externally`、`inject_up_failed` 等都会登记全局锁存。也就是说，用户在 B3 中移动窗口/在 B1 中移动光标导致 `complete=false` 时，代理后续输入会被整体锁住，必须 stop→resume。

#### G. 观察、快照与动作后复核

- `screen_observe` 的“前台提示”`foregroundHint` 只根据 `list_windows` 的 `z_index` 推测“目标通常不在前台”，不是 `GetForegroundWindow` 的 OS 真值；`z_index=null` 不发提示（`observe/target.js:29-42`、`WINDOWS.md:139`）。
- 快照是 per-Agent 单例，TTL 默认 60s；`markConsumed`/`markSuspect` 标记消费与未验证；`freshnessGate` 默认 `supersession=note` 只附一致性提示，`enforce` 才在第二次动作拒绝已消费快照（`snapshot.js:243-269`）。动作后 `refreshSnapshotState` 在 `window_changed`（窗口位置/尺寸变化）时清空快照并返回 `[window_changed]`（`observe.js:1167-1168`），但这通常发生在动作后的复核/观察，**不是发送前**。
- `actionGuard` 只在 5s 内对同一窗口+同一目标+同一投递模式的 click/right_click 抑制重复，期间只要观察到界面变化就清除（`loopGuard.js`）；用户改窗、窗口几何变化、输入法状态变化都不会被它感知为“竞争”。
- 动作后复核：`verifyAfterAction` 默认 off；`type/set_value` 在失败/未验证路径有输入回读，`inputUnconfirmed` 保存门禁（`RUNTIME-PIPELINE.md:226-237`）。这些是语义漂移的好基础，但没有与“用户是否在操作”关联；用户造成的改动可能被归因成代理动作的效果。

#### H. PTC / batch / native 的旁路差异

- PTC 输入方法通过 `callInner` 调现有工具，继承 stop/guard/policy/repeat 与 `inputGap`（组合键/前台路径）；`useSystemInput` 映射为 `foreground:true`，`useSystemPointer` 映射为 `hover(real=true)`（`AUTONOMY.md:165`、`ptc/tool-interact.js:65-228`）。
- PTC 的 `show` / `scroll` / `selectText` 是 direct native：前者用 `SW_SHOWNOACTIVATE`（不抢前台），后两者走 UIA pattern（无物理输入），但 `authorizeNative` 只做清理锁存 + 策略授权，**没有走 `inputGap`/用户活动检查**；其中 `show` 还存在“少数应用自行激活”的 `foregroundChanged`（`ptc/native.js`、`ptc/tool-core.js:84-118`）。它们不改物理输入，故风险较低，但“完全不抢前台”不能由 `systemInput=deny` 推出。
- `computer_batch`（`batchMode:on`）按步串行调用内层包装工具，每步检查快照 TTL/token、generation、`ok/effect/actionSent` 与 fail-fast；**没有批次级 lease 或用户抢占中止**；第二步开始前若用户已开始操作，只会因快照被动作消费（默认 note 不拦）或显式参数被拦，不会自动因“用户正在操作”而停（`batch.js:1-24` 及执行段）。
- PTC 的程序化循环依赖每次 `callInner` 的工具边界；没有跨调用租约或“用户活动即取消”的 AbortSignal；`paste` 的 400ms 沉降只解决剪贴板争用，不是用户输入协调（`EVIDENCE.md` §97/§98）。

### 1.5 缺口清单

| 编号 | 缺口 | 证据 | 影响级别（自评） |
|---|---|---|---|
| G1 | 无输入所有权/租约/仲裁（同 Agent、同进程多 Agent、跨进程、跨插件实例均无） | 全仓无 lease/仲裁代码；`runtimeState.js` 只有 per-Agent 快照与进程级清理锁存 | 高 |
| G2 | 默认 `auto` 可无感升 L2/L3；升级前无用户活动复查；L3 使用绕前台锁的 `bring_to_front` | `cua.js:285-329`、`foreground.js:52-144`、`WINDOWS.md:35-57`、`STRUCTURE-REVIEW.md:186` | 高 |
| G3 | `systemInput` 不含窗口激活/焦点管理；`systemInput=deny` 仍可 `computer_activate` / `app_launch(bring_to_front)` | `systemInput.js:5-8`、`AUTONOMY.md:152` | 高（与 G2 叠加） |
| G4 | `inputGap` 语义错位（auto 在 L1 前检查、升级点/发送前不复查）、B0–B3 绕过、失败/无目标 fail-open、帮助器队列与 tick 处理风险 | `inputGap.js:12-36`、`cua.js:285-288,354-366`、`actions.js:423-444,589-613`、`backgroundInput.js:272-290`、`sidecar.js:459-469`、`background-input.ps1:450-458` | 高 |
| G5 | 前台恢复无 CAS，用户中途切窗会被“恢复原前台”覆盖；0.87 `foreground_changed` 只降为 warning；私有拖拽二次恢复 | `foreground.js:101-144`、`normalize.js:383-393`、`actions.js:1009` | 高 |
| G6 | “虚拟光标不抢真实鼠标”的文案与前台路径行为矛盾；真实指针/虚拟覆盖层没有清晰的平面契约 | `tool-defs/actions.js:20,44`、`human.js:55-112` | 中高（产品认知/误用） |
| G7 | 后台通道仅 B1–B3 有 300ms 光标漂移预检，不查键盘/IME；B0 无预检；B2 全局 `BlockInput`；B3 移窗并用外部改动触发锁存 | `background-input.ps1:434-448,858-1264,1676-1713`、`backgroundInput.js:75-109` | 高（开启实验通道时） |
| G8 | 多 Agent/多实例/官方 CU 无共享互斥；0.87 串行只到 transport；`apply` 重置进程级全局锁存 | `cua.js:117-121`、`runtimeState.js:168-175`、`AUTONOMY.md:20`、`tool-defs/meta.js:328` | 高 |
| G9 | 无持续用户抢占检测/取消；`stop` 只能在工具边界生效，不撤回已入队输入；长 glide/type/drag 无中断点 | `ops.js:38-64`、`cua.js:234-249`、`batch.js`、`tools/private-drag.ps1` | 高 |
| G10 | 发送前不校验窗口几何/焦点/可见性（依赖 60s 快照或驱动 token）；用户移动/缩放/最小化窗口可致坐标错投 | `snapshot.js`、`observe.js:1167-1168`（事后才查 `window_changed`）、`WINDOWS.md:139` | 中高 |
| G11 | 无注入归属；`GetLastInputInfo` 同时计入用户/代理/第三方合成输入；无法判断手势是否进行中 | `EVIDENCE.md:934-938`、[GetLastInputInfo](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getlastinputinfo) | 高 |
| G12 | 锁屏/UAC/安全桌面/RDP/跨会话：后台 helper 直接拒绝，前台驱动依赖 OS/驱动失败与超时，无快速显式预检或用户可读的优先错误；`GetLastInputInfo` 仅当前会话 | `background-input.ps1:366-393,530-544`、[GetLastInputInfo](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getlastinputinfo)、[Desktops](https://learn.microsoft.com/en-us/windows/win32/winstation/desktops) | 中高 |
| G13 | IME/剪贴板/输入语言未纳入协调；B0 无 IME；前台 Unicode 注入可能绕 IME 组合；PTC paste 覆盖剪贴板且只等 400ms | `BACKGROUND-INPUT.md:93,236`、`ptc/tool-interact.js:10-16`、[KEYBDINPUT](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-keybdinput) | 中高 |
| G14 | 普通前台恢复失败/超时不会登记全局锁存；全局锁存仅进程内且只阻断后续工具，不修复状态 | `foreground.js:113-143`、`runtimeState.js:101-128`、`AUTONOMY.md:154` | 中 |
| G15 | 无输入竞争观测/指标：回执没有 `userActive/leaseWait/preempted/foregroundBefore/After` 等结构化字段，轨迹无法统计抢占率/恢复时间 | `trajectory.js` 观察、`receipt.js`、`ACTION_META` 字段清单 | 中高 |
| G16 | 多显示器/混合 DPI/虚拟桌面没有“监视器所有权”：B1 anchor 取虚拟屏幕角、B2 clip/SetCursorPos 全屏坐标、B3 以当前光标定位；前台指针可能跨屏 | `background-input.ps1:1547-1569,877-1064,1160-1166`、[High DPI](https://learn.microsoft.com/en-us/windows/win32/hidpi/high-dpi-desktop-application-development-on-windows) | 中 |
| G17 | 配置面只有 `inputGapMs` 一个粗粒度活动开关；没有 focus/lease/preemption 策略；顶层键被 39 键门禁固定 | `config.js`、`tests/docs.facts.json:7`、`CONFIGURATION.md` §7 | 中高（产品决策） |
| G18 | 驱动侧缺少前台/焦点查询、动作前置条件、取消与窗口 revision；`#3587` 反馈“轮询只有状态无因果” | `EVIDENCE.md:85`、`normalize.js:383-393`、`DRIVER-SDK.md:40-44` | 中（上游依赖） |

### 1.6 现有证据能说明什么、不能说明什么

- **能说明**：`inputGapMs` 对合成输入刷新 `GetLastInputInfo`、前台动作在忙碌时被拒且零派发、静默后可一次成功（`EVIDENCE.md` §47）；外部输入干扰探针 `probe-external-input.mjs` 3 轮 63 PASS，覆盖 `USER_ACTIVE` 零派发、observe 不计 idle、后台 B0 不受影响、B1/B2/B3 在连续外部光标运动时 `desktop_busy`、B3 外部移动不抢回、foreground 后台点击一次并恢复 owned popup 前台、严格前置失败、两实例快照/点击隔离、stop 锁存与全局清理锁存（`EVIDENCE.md:1950`）；0.87 的 `bring_to_front` 十六进制 HWND 已归一化并修复恢复（`EVIDENCE.md:2242`）；0.87 默认门禁下 L1 17/17 用例 51/51 轮（`EVIDENCE.md:2442`）。
- **不能说明**：探针只用**合成输入**，不是真实用户证据；不能证明真实用户中途输入、真实前台切换、IME 组合、锁屏/UAC、RDP/跨会话、多显示器/DPI、跨进程两个插件实例、驱动 daemon 与 sidecar 同刻竞争下的行为；没有 lease/抢占指标基线；`probe-external-input` 的“两实例”是适配器级，不等于两个操作系统进程。

---

## 2. 竞争场景矩阵

### 2.1 主矩阵

| 场景 | 用户 vs 代理的交互 | 主要风险 | 现状（代码/证据） | 缺口/结论 |
|---|---|---|---|---|
| **S1 用户动作前正在输入/移动鼠标/拖拽** | 用户持续键盘输入或鼠标移动，代理准备动作 | 前台动作抢焦点/把按键打到别处；后台 UIA/B0 与用户编辑同一控件，产生追加/覆盖/提交竞态 | `inputGapMs=0` 默认零检查；`>0` 且 `auto` 时在入口拒绝 `USER_ACTIVE`，但 B0–B3 不查 idle；B1–B3 只查 250ms 光标漂移；B0 无检查；`EVIDENCE.md:934-938`、`1950` | 入口有粗门禁，覆盖不全；无键盘/IME/焦点信号；无 per-target 锁 |
| **S2 门禁通过后、真正发送前用户开始输入** | 代理通过 idle 检查 → 进入 glide/capture/驱动排队 → 用户开始输入 | 后台 L1 可能排队后失败并升级到 L2/L3（此时用户已在前台）；前台 glide 期间用户抢回鼠标；长文本/拖拽进行中无法中断 | `inputGap` 只在入口；`cuaDeliver` 升级前只查 `systemInput`（`cua.js:285-288`）；`glide` 在门禁之后（`actions.js:457-479`）；0.87 `type_text` 预激活先 `bring_to_front` 再输入（`cua.js:216-225`）；无中途检查点 | 高；需升级点复查 + lease 心跳 + 分段中止 |
| **S3 用户切窗/Alt-Tab/点任务栏** | 代理激活目标 A 或发送前台输入时，用户切到 B | 代理的 `bring_to_front`/输入可能打到 B；动作结束 `restoreForeground(previous)` 把用户刚选的 B 切回旧 O；0.87 驱动 `foreground_changed` 只是 unverified warning | `foreground.js:101-144` 无 CAS；`normalize.js:383-393`；`EVIDENCE.md:2442` 只说明前台可用时通过；`probe-external-input` 只验证目标在后台时点击一次并恢复 owned popup，不验证“用户切走时不得抢回” | 高；必须前/后检查当前前台，不是“恢复旧值” |
| **S4 用户最小化/关闭/移动/缩放目标窗口** | 代理以旧快照坐标/编号动作时，用户改动目标窗口 | 坐标错投、点错控件、窗口位移后拖拽变移动窗口；B0/B1/B2 可能因遮挡/不可见关闭；B3 外部移动触发锁存；快照 `window_changed` 是事后检查 | `observe.js:1167-1168` 仅在观察/复核时因几何变化清快照；`backgroundInput` 的目标检查在 helper 内做；`get_window_state` token 可能报 stale；`lastClickTarget` 300ms 焦点 settle 只处理刚点击后的输入 | 发送前无窗口几何/可见性复核；B3 风险高；需 `windowEpoch` 前置校验 |
| **S5 锁屏/UAC/安全桌面/切换桌面** | 代理运行中用户锁屏、触发 UAC、切换桌面 | 不应也不能向安全桌面注入；驱动/侧车若尝试会失败或超时；代理可能卡在 30s 调用中；用户回来后看到旧快照被继续使用 | `background-input.ps1:366-393,530-544` 对非 Default 输入桌面直接 `secure_desktop` 拒绝；驱动/OS 边界在 `WINDOWS.md:115-118`、`SECURITY.md:126`；`GetLastInputInfo` 仅当前会话；无插件级快速预检 | 安全边界正确但缺少前置检测/快速中止；不得自动化 UAC/锁屏；需“安全桌面/会话失效 → 全局停 + 需 resume” |
| **S6 全屏游戏/独占全屏/原始输入应用/反作弊** | 用户在前台游戏，或代理目标为游戏/自绘窗口 | B0 消息对 Raw Input/指针轮询无效；B1 合成触控可能被忽略或干扰；前台 SendInput 可能触发反作弊/被吞；B2 `BlockInput`/B3 移窗会直接破坏用户全屏体验 | `backgroundInput.js:28-31` 把 Unity/Unreal/SDL/GLFW 等归 `pointer`；B1 是唯一无真实指针选项；B3 拒绝最小化/最大化/无边框全屏（`background-input.ps1:1151-1153`）；`WINDOWS.md:68` 自绘/游戏无 AX | 无“游戏/独占全屏用户占用 → 禁止自动化”的策略；建议直接识别为 no-go 用户区，不尝试前台共享；不规避反作弊 |
| **S7 远程桌面/多会话/快速用户切换** | 代理在会话 A（或断开的 RDP 会话），用户实际在会话 B/控制台 | `GetLastInputInfo` 只反映调用者会话（公开文档）；B0–B3 的 `sameSession` 检查拒绝跨会话目标；前台驱动可能操作自己会话中的窗口而非用户所见桌面；断连后 `OpenInputDesktop` 返回重连后活动桌面 | `background-input.ps1:470-475,530-544,366-393`；`GetLastInputInfo` docs；无 RDP 会话状态/活动会话 ID 的插件级检查；`EVIDENCE.md` 无 RDP 场景 | 缺会话所有权：应绑定“当前交互式用户会话”，非当前输入会话一律拒绝真实输入；`GetLastInputInfo` 不能跨会话判用户 |
| **S8 输入法组合中（中文/日文/韩文）** | 用户正在用 IME 组词/选候选，代理发送前台文本/按键或后台 WM_CHAR | SendInput Unicode 走 `VK_PACKET`（`KEYBDINPUT` docs），绕过 IME 组合；B0 `WM_CHAR` 不处理 IME（`BACKGROUND-INPUT.md:93,236`）；用户组合串被注入字符打断/提交错误候选；`computer_key` 组合键进 SendInput 改变 IME 状态 | 仓库没有 IME 状态检测；`type_text` 说明承认 foreground 会走全局输入、后台 `WM_CHAR` 无 IME；`set_value` 对支持 ValuePattern 的控件更安全 | 缺 IME 感知；建议文本优先 UIA `SetValue`/回读，前台字符输入前检测焦点和组合态；无法可靠检测时保守让出 |
| **S9 多显示器/混合 DPI/虚拟桌面** | 用户副屏操作，代理主屏动作；150%+100% 混合 DPI；虚拟桌面切换 | 坐标换算/裁剪/移动窗口错位；B2 `ClipCursor`/`SetCursorPos` 是虚拟桌面物理坐标；B3 依当前光标位置；glide 0.52 用 `origin` 加和，私有拖拽用 `bounds/screenshot` 比例；B1 anchor 可能落在用户所在屏角 | `WINDOWS.md:121-148` 记录 A7 与 F5 150%+100% 烟测；`EVIDENCE.md` §91；`background-input.ps1:1547-1569` 选虚拟屏四角 anchor；`actions.js:958-963` 与 `human.js:68` 两种映射 | 无监视器/虚拟桌面所有权；前台动作跨屏会抢用户所在屏；需按 `HMONITOR`/桌面 ID 限域并拒绝跨用户监视器 |
| **S10 同进程多 Agent/子 Agent/batch/PTC 并发** | 主 Agent 与子 Agent、PTC 程序、batch 同时操作同/不同窗口 | 动作交错：A 的前台/输入覆盖 B 的目标；同窗口后台 UIA/消息互相竞态；stop/清理锁存只进程内；一个 Agent 的前台恢复覆盖另一个 Agent 刚激活的窗口 | 快照按 Agent 隔离（`runtimeState.js`）；`snapshot` per-Agent 不等于动作串行；batch 逐项 fail-fast 但无 lease；0.87 `serializeMcp` 只串行同一 transport；子 Agent 默认只禁 real pointer（`subagents.realPointer=deny`），仍可用大部分动作 | 高；需要 per-target lock + 全局 real-input lease；子 Agent 应受同一协调器约束，且 `delegation=deny` 可作为部署收紧 |
| **S11 多插件实例/官方 CU/第三方自动化** | 两个 Node 进程/两个插件实例，或官方 `ui-cua` 同时开启；其他自动化工具/远程协助也在操作 | 各自 `opsState`/快照/策略独立；无跨进程锁；`apply` 重置共享模块的 `inputCleanupState`；`CUA_SESSION` 按进程不同、可能共享 daemon；`hostWindowGuard` 不保护官方 CU | `AUTONOMY.md:20` 仅建议 `ui-cua.enabled:false`、可设 `blockSystemInput:true`；`tool-defs/meta.js:328` 状态提示；`cua.js:55`；`runtimeState.js:168-175`；`EVIDENCE.md:1950` 的“两实例”为适配器级 | 高；需要跨进程 broker 或至少宿主级单实例门禁；不能把 `hostWindowGuard` 当全局保护 |
| **S12 驱动 daemon 与插件 sidecar / privateDrag 并行** | Agent A 走 driver 前台/坐标动作，Agent B 走 B0–B3/privateDrag；或 PTC 与后台 helper 同刻 | 两套输入通道同时改桌面：B3 移窗 while driver 前台点击；B2 `BlockInput` 阻断 driver 的 SendInput 或用户；窗口几何变化使 driver 旧坐标失效；`cuaCall` 串行只保证同一 transport 内的 driver 调用 | driver 传输 `serializeMcp` 只在该 transport 启用（`cua.js:117-121`、`DRIVER-SDK.md`）；backgroundInput/privateDrag 各自 sidecar 队列；无跨通道锁；`inputGap` 复用 backgroundInput 侧车 | 高；必须把 driver、B0–B3、privateDrag、PTC native 纳入同一协调域 |
| **S13 超时/异常/重试/恢复** | 驱动/侧车超时、模态阻塞、helper 崩溃、用户切窗后恢复失败、stop 打断 | 可能已发送却报未知；自动重试导致双击/双提交；错误恢复原前台；超时阻塞 30s；`stop` 后仍残留 OS 输入/窗口位置/阻塞 | `receipt.js:133-187` 超时即 unknown，不自动重试；`foreground.js` 超时也尝试恢复；`EVIDENCE.md` §18 模态阻塞、§92 双击修复、§100 `text_delivery_stalled` 假阴性；`backgroundInput` cleanup latch | 语义基础好；缺“用户抢占中止”与“恢复 CAS”；超时/未知需保留 `possibly_sent` 不可重放；stop 的 in-flight 行为需实测 |
| **S14 B0–B3 期间用户抓取（光标/键盘/窗口）** | 代理开启 B0/B1/B2/B3 时，用户移动鼠标、打字、移窗 | B0 无预检、直接 PostMessage；B1 若用户光标移动 >2px 可能 `cursor_moved`/`complete=false` 并锁存；B2 `BlockInput` 短期屏蔽用户物理输入；B3 在光标移动/外部移窗时中止或锁存；用户键盘输入不被 B1–B3 检测（只有 B2 阻塞时物理输入被 OS 暂时屏蔽） | `background-input.ps1:434-448,877-935,1145-1264,1591-1713`；`backgroundInput.js:75-109`；`BACKGROUND-INPUT.md:112-135,168`；`EVIDENCE.md` 仅合成光标运动 | 需把键盘活跃、IME、焦点纳入 B0–B3 共享预检；B2/B3 不应默认；B1 `complete=false` 锁存对用户操作过于“全有或全无” |
| **S15 目标模态/UIA 饥饿** | 代理触发模态后继续用 UIA/驱动动作；用户也可能在操作模态 | 驱动动作阻塞 30s，期间用户已经改变桌面；超时后模型可能重试；旧快照/焦点失效；用户操作与延迟队列叠加 | `WINDOWS.md:95,173-181`；`receipt.js:133-187` 明确 modal 等待/不要连点；`nativeDialogs` 仅标准 `#32770` `BM_CLICK` | 与输入竞争交叉：超时挂起期间需要活动监测；不应把“延迟成功”当“未发送”；避免重试旧动作 |
| **S16 剪贴板共享（相邻）** | 代理 `clipboard_write`/PTC `paste` 与用户复制/粘贴 | 覆盖用户剪贴板；用户复制操作插入 400ms 沉降窗口；粘贴可能静默失败/重复风险 | `ptc/tool-interact.js:10-16` 写后等 400ms；`AUTONOMY.md:165` 承认 paste 覆盖剪贴板不恢复；`EVIDENCE.md` §97/§98 根因为剪贴板争用；`RUNTIME-PIPELINE.md:121` | 剪刀板是共享输入态：需要短租约/快照恢复/显式告知；`SetValue` 或直接输入优先；不要把 400ms 当安全保证 |

### 2.2 一个典型竞态时间线（把“门禁”与“发送”之间的窗口画出来）

```text
T0 screen_observe（快照 TTL 60s；windowOrigin、元素 token、z_index）
T1 入口 inputGap 检查（若 >0）：此刻用户空闲 >= gapMs
T2 [auto 路径] driver L1 background 调用排队/执行（UIA/PostMessage）
T3 [若 L1 不可用] escalationGate（只查 systemInput 策略）→ L2 或 L3
    或 [显式前台] glideCursor（1–5 段，每段 ≤3s）+ capture 预取
T4 用户开始输入/切换前台 B（完全合法，系统无法阻止）
T5 代理 bring_to_front(A) / SendInput / SendMessage / B2 SetCursorPos+BlockInput
T6 动作结束 → restoreForeground(previous=O)（不检查当前前台是否为 B）
T7 回执可能显示 unverified/已恢复；用户看到 B 被切走或输入丢失
```

现有代码只在 T1 与 T3 的部分情况有 `inputGap`；T4 之后没有重新检查；T6 的恢复不比较当前前台。这就是“用户看起来代理在抢”的主要来源之一。

### 2.3 并发与超时的细节事实

- **同进程多 Agent**：`runWithRuntime` 只隔离状态，不串行动作；每个工具调用可以 `await` 交错。`cuaCall` 在 `caps.serializeMcp`（0.79+）时对同一 `activeTransport` 串行（`cua.js:117-121`、`DRIVER-SDK.md:139`），但 0.52–0.78 按 id 并发；`backgroundInput`/`privateDrag`/`uia-scroll`/`uia-text` 各有独立 sidecar 队列；`inputGap` 的 probe 与 B0 共用 `background-input` 侧车队列。
- **跨进程**：没有共享内存或文件锁；`CUA_SESSION` 默认带 `process.pid`，不同进程的驱动 session 不同，但连接同一 daemon/socket；`windowMap`、权限缓存、清理锁存都进程内。无法假设驱动会替插件做输入仲裁；0.87 同一 MCP 连接拒绝并发 `tools/call`，不同连接是否串行属于【假设/待上游确认】。
- **同进程多插件实例**：`apply` → `resetSessionForApply` 调 `resetRuntimeState()`，会清空共享模块的 `inputCleanupState`；若一个实例被重新 apply，可能清掉另一实例的全局输入清理锁存。正常部署每进程通常只有一个实例，但在测试/嵌入/宿主多 profile 场景需防。
- **stop 并发**：`computer_stop` 先 bump generation，再等待 `stopBackgroundInput` 与 `end_session`，最后停 transport；如果另一个 Agent 正在 driver rawCall 中，`cuaCall` 会在返回后检查 generation 并抛 `GENERATION_STALE`，但驱动动作可能已执行/已进入 OS 队列；后台 helper 的 `stopBackgroundInput` 的 `restore`/`shutdown` 请求会排在正在执行的长请求之后（`sidecar.js:459-469`），可能延迟 stop 完成。最终是否撤回取决于 driver/helper 行为，不能承诺“停止即撤回”。

---

## 3. 设计选项对比与推荐

### 3.1 用户活动检测与让出

| 选项 | 做法 | 优点 | 缺点/边界 | 建议 |
|---|---|---|---|---|
| O0 现状 | 仅 `inputGapMs`（默认 0） | 零开销、已有实测 | 粗、默认关、fail-open、不覆盖升级/B0–B3/中途 | 保留为兼容门禁，不扩展为唯一机制 |
| O1 `GetLastInputInfo` 空闲阈值 | 在动作/升级/发送前读当前会话 idle，低于阈值拒绝；可轮询等待 | 便宜；会话级；公开文档与现有实测支持；跨进程只读 sidecar 即可 | 会包含代理/第三方合成输入（`EVIDENCE.md:934-938`）；无法区分键盘/鼠标/触摸；无法知道“手势中”；tick 非严格递增（当前 helper 的 wrap 分支可能把异常值钳成极大空闲）；RDP 仅本会话 | 作为**低置信度信号**，与自己的注入账本、前台/焦点信号组合；不能单独作为安全边界 |
| O2 前台/焦点/窗口几何轮询 | `GetForegroundWindow`、`GetGUIThreadInfo(tid).hwndFocus`、`WindowFromPoint`/目标 rect、当前光标位置、`ProcessIdToSessionId`、`OpenInputDesktop` | API 简单；可在动作前/激活后/发送前/每段前复查；不挂全局钩子；`GetGUIThreadInfo` 可跨线程取焦点信息 | 轮询间隙可能漏事件；`GetAsyncKeyState` 在非活动桌面/UIPI/无权限时失败；跨进程焦点与 IME 状态不一定可见；高频轮询有成本 | **推荐作为 v1 主信号**（在关键点采样，前台持有期间 50–250ms 心跳）；失败视为未知并 fail-closed |
| O3 低级全局钩子 `WH_KEYBOARD_LL`/`WH_MOUSE_LL` | 自建只读 helper 捕获输入事件、`LLKHF_INJECTED`/`LLMHF_INJECTED` 区分注入 | 事件级、延迟低；可看到 injected 标志；不轮询漏事件 | 全局钩子；安装线程需消息循环；回调超 `LowLevelHooksTimeout`（Win10 1709+ 最多 1000ms）会被系统**静默移除且无法知道**（LowLevelKeyboardProc docs）；UIPI/桌面限制；安全软件敏感；容易被误用为键盘记录；不能用于阻断/过滤用户输入 | **不作为权威**；仅在明确 opt-in 的诊断/研究模式作辅助事件提示；绝不能拦截/吞键或记录内容 |
| O4 Raw Input / WinEvent 事件 | 注册 Raw Input 或 `SetWinEventHook(EVENT_SYSTEM_FOREGROUND/EVENT_OBJECT_FOCUS)` 等 | 事件驱动；WinEvent 可观察前台/焦点变化；Raw Input 设备区分好 | Raw Input 是应用自身输入路径，不是跨进程全局用户活动 API；WinEvent 回调异步/需消息泵，权限/桌面限制；实现复杂 | 可选补充：WinEvent 用作前台/焦点变化提示，仍需关键点轮询校验；不依赖 Raw Input 做全局判断 |
| O5 用户显式暂停/让出控件 | 宿主/托盘/快捷键/悬浮按钮“暂停代理输入”“我接管了”；`computer_stop` 语义扩展 | 置信度最高；用户可控；符合协作原则；不依赖猜测 | 需要 UX 与全局快捷键冲突处理；无宿主 UI 时不可用；不能替代自动检测 | **推荐产品能力**（opt-in），与 `computer_stop`/`resume` 统一；“暂停”置软锁存，恢复必须用户显式 |

**【建议】统一“活动判定”而非单一 API**：

```text
activity = {
  sessionId, desktopName, secureDesktop,        // 非 Default/会话不匹配 → hard block
  foregroundHwnd, foregroundPid,                // 与目标预期不符 → 不可前台，不恢复旧前台
  targetFocusHwnd, targetRootHwnd,              // 焦点漂移 → 不输入
  inputIdleMs, inputIdleValid,                  // 只作低置信度信号；异常值/失败 → unknown
  cursor, buttonsDown, windowRect, hmonitor,    // 几何/指针变化 → 失效
  ownInjectionUntil / ownInjectionSeq,          // 自有注入账本，扣除自身噪声
  winEventHint                                   // 可选，不作为唯一证据
}
userActive = secureDesktop || sessionMismatch ||
             (idleValid && idle < quietMs) ||
             foregroundChanged(expected) || targetFocusChanged ||
             geometryChanged || externalInputUnaccounted
```

- **算自己的注入**：每次代理输入前记录 `injectedAt`/类型/目标；`GetLastInputInfo` 的下降若落在自有注入窗口内，不当作“用户活跃”；来自其他进程/其他插件的注入无法归属，按“外部输入”保守让出。不要试图用 hook 做归因；公开文档的 `injected` 标志只能说明“是注入”，不能说明“谁注入”。
- **阈值**：`quietMs` 建议 300–800ms 量级，在真实用户研究/A-B 后定；`inputGapMs` 保留现有“入口空闲”语义作为子集，但升级点/发送点应改用同一 `ActivityProbe`；不要把 `inputGapMs` 作为安全边界。阈值提案不是实测结论。
- **不自动长等**：用户活跃时优先返回结构化 `USER_ACTIVE` / `FOREGROUND_CONTENDED`（`not_sent`），让上层重新观察，而不是在宿主里阻塞数秒等待用户离开（防止用户离开后动作“突然发生”）。可提供 `waitQuietMs` 上限很小或仅显式 opt-in。
- **事件驱动与成本**：默认只在动作前、激活后、发送前、每段滑行/拖拽前、批次每步前采样；不要在空闲时后台高频轮询；需要前台持有心跳时按 50–250ms 只在“已持有 lease”期间采样。活动探针应独立 sidecar/读路径，不能排在 B0 `postText` 后。
- **IME**：能通过 UIA 获取组合状态时优先；无法可靠跨进程查询时，对“前台文本输入”采取保守策略（优先 `set_value`，不向正在组合的控件发 Unicode/按键；若检测到焦点变化/候选窗口出现则让出）。这是【假设/待验证】：仓库尚无 IME 实验。
- **可访问性/输入设备**：`GetLastInputInfo` 会包含触摸/笔等会话输入（公开文档“last input event”）；B1 合成触控与真实触摸共用指针栈，应把“任何非自有输入”都视为用户活动，不用设备类型做特权例外。

### 3.2 输入租约与仲裁（lease / arbitration）

#### 当前缺失

无顶层/嵌套 lease 配置，无协调器，无跨 Agent 锁；`inputGapMs` 只是前置条件，不是所有权。仅 `computer_stop`（opsState 锁存）与 `inputCleanupSuspect`（进程级清理锁存）是全局阻断，且后者不代表“用户正在操作”。

#### 设计选项对比

| 方案 | 范围 | 能力 | 成本/风险 | 建议 |
|---|---|---|---|---|
| L0 现状 | 无 | 仅策略与入口空闲 | 并发/中途抢占失控 | 不满足目标 |
| L1 每目标异步互斥（in-process） | `(pid, windowId)` | 防止两个 Agent 同时改同一窗口/同一快照；不阻止 A 前台动作打断 B 后台动作 | 实现小；需接入所有动作入口与 batch/PTC | **Phase 2 基础** |
| L2 进程内“真实输入面独占 lease”+ 每目标互斥 + 活动探针 | 进程内所有 Agent、driver、B0–B3、privateDrag | 前台/真实指针/全局阻塞/移窗/剪贴板严格串行；不同窗口的后台读/写可并行；用户活动可撤销 | 需改 `cuaDeliver`/`actions`/`ops`/`ptc`/`batch`；延迟略增（本地检查微秒级） | **推荐先落地** |
| L3 跨进程/会话级 broker | 同 Windows 会话内所有插件实例（可选含官方 CU/宿主） | 真正“桌面输入所有权”；独立于 Node 进程与 apply 重置 | 需要命名管道/锁文件/心跳/僵尸进程处理；跨供应商（官方 CU）需宿主配合；复杂度高 | **Phase 3 按产品决定**；没有宿主合作时不宣称覆盖第三方 |
| L4 依赖 OS 全局输入过滤（`BlockInput`/驱动/内核） | 全桌面 | 强制独占 | 阻断用户、可被 Ctrl+Alt+Del 解除；安全/合规/稳定性差；与“不抢用户”相反 | **拒绝作为默认/通用机制**；仅保留显式 opt-in 的 B2 单点实验 |

#### L2 推荐协议（进程内先实现）

**作用域**：
- `real-input lease`（独占）：任何可能移动真实指针、向系统输入队列注入、阻塞/裁剪输入、改变前台/焦点、移动窗口、写系统剪贴板的动作。包含 driver L2/L3、`foreground=true`、组合键、私有拖拽、`hover(real=true)`、B1/B2/B3、`computer_activate`、`app_launch(bring_to_front)`（待 G3 策略）、PTC `paste`。
- `target lock`（每 `(pid, windowId)` 互斥，按操作串行）：同一目标的 UIA `Invoke/SetValue`、后台 click/key/type、B0、batch 步骤；不同目标可以并行（受 driver 0.87 全局串行影响但语义独立）。
- 读操作（`screen_observe`、verify、list）不加独占 lease；但读取时记录 `epoch`，供后续动作前置校验。
- 共享剪贴板可加 `clipboard lease`（短 TTL 或与 real-input lease 合并；在 `paste` 语义下等同 real-input）。

**Lease 字段（建议）**：

| 字段 | 说明 |
|---|---|
| `leaseId` / `owner` | `hostId`、`pluginInstance`、`agentId`、`origin=main/subagent`、`toolCallId` |
| `scope` | `real-input` / `target` / `clipboard` / `window-geometry` |
| `target` | `pid`、`windowId`、`sessionId`、`desktopName`、`hmonitor`（可选） |
| `mode` / `priority` | `background`/`foreground`/`global-block`/`window-move`；用户 > 系统安全 > 前台真实输入 > 全局阻塞/移窗 > 后台写入 > 读 |
| `acquiredAt` / `heartbeatAt` / `ttlMs` | TTL 仅覆盖一个原子步骤；长操作按段续期；禁止跨模型轮次持有 |
| `preconditions` | `snapshotId`、`generation`、`windowRect`、`foregroundBefore`、`focusHwnd`、`inputIdleMs`、`targetVisible`、`secureDesktop=false` |
| `intent` / `idempotency` | 动作意图（click/type/key/set_value/paste…）、是否非幂等、文本长度/hash（不存正文） |
| `state` | `pending`→`running`→`sent`/`not_sent`/`possibly_sent`/`preempted`/`released` |
| `recovery` | `partial`（已发送字符数/已移动光标/已改窗口）、`resumeHint`、`requiresReobserve=true` |

**状态机（建议）**：

```text
IDLE
 └─ acquire(target/real-input) ── 冲突且用户活跃 → USER_ACTIVE（not_sent）
                                 冲突且其他 Agent → INPUT_LEASE_BUSY（可短等待/退避）
                                 成功
      └─ PREFLIGHT（stop/latch/generation/快照/权限/会话/安全桌面/几何/前台/焦点/空闲/自有注入账本）
           ├─ 失败 → ABORT_NOT_SENT（释放，快照保留）
           └─ 通过 → SEND（一次原子动作；非幂等只发一次）
                ├─ 用户活动/前台变化/foreground_changed 在发送前 → ABORT_NOT_SENT
                ├─ 发送后检测到抢占 → POSSIBLY_SENT + PREEMPTED（不重试）
                └─ 正常 → VERIFY（readback/observe/回执）→ RELEASE
```

**关键规则**：
1. **授权先于租约**：先走现有 `guard → policy → repeat`，再做 lease/前置检查；`systemInput=deny` 的动作连队列都不进，避免审批等待期间占租约。
2. **先检查后获取，获取后再校验**：lease 获取与前置校验之间不能有长 await；若必须等待（队列/审批），获得后重新读取活动与几何。
3. **用户是外部撤销者，不是租约客户**：用户输入不给代理“排队”；检测到用户活动即令所有非在途 `pending` 租约失效；在途原子动作结束后不再续租。
4. **TTL 与心跳**：real-input lease 建议数秒级 TTL（如 2–5s），仅在动作执行期间续期；模型推理/等待用户期间必须释放。跨进程 broker 以单调时钟/`pid+startTime` 判活，防止僵尸租约。
5. **幂等/取消/断点**：只读动作可重试；`SetValue`（同值）也要先回读再决定；click/key/type/drag/paste 默认非幂等，**任何 `possibly_sent`/`preempted` 都不自动重试**。批次在每步前获取 target lock，失败/抢占即停；PTC 每个内层工具调用重新走协调器。断点恢复=重新观察 + 读回差异（例如文本只补缺失后缀），不持久化正文/密码。
6. **不跨 `await` 持锁做慢操作**：`glideCursor` 的每段、拖拽的每个 move 之间都可作为检查点；`type_text` 长文本在可能时用 `set_value`/`paste` 的原子语义，否则分段并在每段前检查。
7. **与现有清理锁存兼容**：`inputCleanupSuspect` 仍在协调器之前拦截；清理失败登记后租约不可再获取，直到 `stop → resume`。`computer_stop` 设置全局 `abortEpoch`，所有协调器等待者立即拒绝。
8. **可观测**：lease acquire/release/preempt 事件写轨迹（只记 ID/类别/时间/原因，不记按键内容）；回执带结构化字段。

#### 取消、重试、恢复语义

- **用户抢占**（软）：`USER_PREEMPTED`，`actionSent:false`（发送前）或 `possibly_sent`（发送后），`retry:'reobserve'`；不自动重试。
- **stop**（硬）：立即锁存，所有新动作 `OPERATION_LOCKED`；在途动作结果按 `GENERATION_STALE`/`OPERATION_TIMEOUT` 不可信处理；需要用户 `computer_resume`。
- **超时**：现有 `timeoutReceipt` 的“可能已发送”语义保持；协调器释放 lease 并登记 `unknown`，禁止其他 Agent 立即对同一目标重试（可设短 cooldown / 要求先观察）。
- **跨进程失败**：租约文件/管道不可用 → 对真实输入 fail-closed（或退化为 `deliveryMode=background`）；不能默默认为独占。

### 3.3 后台优先与前台升级策略收紧

**选项**：
- **B-现状**：`auto` 后台失败自动 L2/L3；体验最“顺”，但在共享桌面/用户活跃时会抢前台。
- **B1 统一默认 `background`**：不会自动升级，手动 `foreground=true` 仍可用；成功率可能下降（XAML/Explorer/WPF 某些用例），但用户最可控。
- **B2 条件升级（推荐过渡）**：`auto` 保留，但只在满足以下全部条件时才升级：① 动作在取得 real-input lease 后；② 用户活动探针为 idle 且前台仍是指定目标/预期状态（如 L1 期间用户未切窗）；③ 目标仍可见、几何/焦点/快照未变；④ `systemInput` 策略允许（现有 `escalationGate`）；⑤ 非 `unverified` 已发送路径。否则返回结构化 `USER_ACTIVE` / `FOREGROUND_CONTENDED` / `STALE_TARGET`，不升 L2/L3，保留快照供重新观察。
- **B3 仅显式/专用环境**：把 L3 `bring_to_front`（绕前台锁）降级为 opt-in 的“headless/专用测试会话”能力；交互式桌面默认禁用自动 L3。理由是公开文档明确 Windows 不允许应用在用户使用其他窗口时强制前台（`SetForegroundWindow` remarks），而 L3 的绕锁正是与“用户优先”冲突的机制。
- **激活/焦点管理独立门禁**：`computer_activate`、`app_launch(bring_to_front)`、PTC `show` 至少纳入活动检查与 lease；`show` 非激活可保留。建议新增嵌套 `autonomy.focusPolicy: auto|quiet|deny`（产品拍板；不增顶层 39 键计数），默认 `auto` 保持兼容，`deny` 连激活也拒绝，`quiet` 只允许“无用户活动 + 目标已是前台或同应用”的激活。为什么不用现有 `systemInput`：它的文档契约明确不包含焦点/窗口管理，直接改语义会破坏已有 `systemInput=deny` 用户对 activate 的预期（`AUTONOMY.md:152`）。
- **不要改变已发送后的 unverified 升级规则**：`element_token`/accessibility/uia 路由不再 L3 的规则（防双击）必须保留；条件升级只应进一步收紧 `unverifiedEscalationAllowed`，不能放松。
- **回执引导**：所有因用户活动/前台竞争被拒的回执写 `not_sent`、`retry:'reobserve'`、原因与“不要自动反复重试”；对 headless/批处理可提供显式 `waitQuiet` 选项（上限小、只在调用方明确允许时）。

### 3.4 真实指针与虚拟光标隔离

**建议明确为两个“平面”，代码/文案/回执统一命名**：

1. **Agent Virtual Plane（代理虚拟面）**
   - `move_cursor` / 0.87 `hover(real=false)` / `glideCursor` 只是视觉覆盖层，不移动真实指针、不改变前台；`cursorMotion` 只控制这一面。
   - 保证 overlay 永远不被当作观察/点击目标（已有窗口名过滤 `observe/target.js:77-80`），不进入截图证据？——【待验证】覆盖层是否被截图/OCR 捕获；若有，应在截图/视觉前隐藏/排除，避免 `verify_region`/OCR 误判；与 03 的“覆盖层与像素验证交叉”问题一致。
   - 禁止用 overlay 的视觉位置冒充真实指针状态；回执写“虚拟光标未改变真实鼠标”。
   - 0.87 `hover` 的 `session`/`target` 语义需确认是否严格不触碰真实指针；若驱动实现例外，按真实输入纳管。
2. **User Input Plane（用户输入面）**
   - `hover(real=true)`、driver foreground click/scroll/drag、组合键、`type_text` 前台、privateDrag、B2 `cursor/cursor-clip`、B3 窗口移动、剪贴板覆盖（相邻）均需 real-input lease + 活动预检 + 回执标注 `realPointerMoved/foregroundUsed`。
   - **进入前**：记录真实光标位置、前台窗口、焦点；只允许目标在已授权的会话/监视器/窗口域；用户活跃时不进入。
   - **退出**：只恢复到“代理自己的状态”且用户未动过；不能把用户新位置/新前台改回旧值。B2 已有 `cursorRestored`/`cursorRestoreFailed`，驱动前台点击缺少光标前后快照；需上游或 sidecar 只读查询补充 `cursorBefore/After`，至少不要把未恢复写成成功。
   - **虚拟光标与真实指针不能互相替代**：用虚拟光标做 hover 行为验证不能推断真实指针应用中的 hover 效果；需要真实 hover 时按真实输入处理，不要用 `move_cursor` scope 混用。

**B2/B3 定位建议**：保留但降级为“硬交接（hard handoff）”实验模式，默认 off；要求 `anchoredInput` + `allowedApps` + lease + 空闲/无键盘输入 + 前台目标非用户占用；回执强制警告；在交互式桌面产品配置中不推荐开启。B2 `BlockInput` 应额外产品/合规评审（见 §4）。B3 移窗应附加“目标窗口不能包含当前用户输入焦点/不在用户拖动中”检查，外部改动导致的 `complete=false` 不再无差别升级成全局锁存，而是分类为 `USER_PREEMPTED`（释放并让出）——这需要调整 `noteBackgroundCleanupSuspect` 对 `window_changed_externally` 的处理（当前会锁存，见 `backgroundInput.js:75-109`）。

### 3.5 输入注入通道选择及取舍

| 通道 | 语义/能力 | 何时首选 | 何时禁用/降级 | 关键取舍 |
|---|---|---|---|---|
| UIA `ValuePattern.SetValue` | 直接设置值；不依赖焦点/真实输入；`SetValue` 要求控件 enabled/非只读（公开文档） | 文本框/下拉/滑块可设值；需要覆盖已有内容（`set_value`） | 控件只读/不支持/Web/自绘；密码框（插件硬拒自动输入） | 应用可能不置“未保存”标记（`receipt.js:71-74`）；需回读；provider 异步/失败语义 |
| UIA `InvokePattern` / `ScrollPattern` / `TextPattern` / Legacy pattern | 语义动作/滚动/选区；无焦点窃取（设计上） | 支持模式的按钮/菜单/滚动/文本选择 | provider 拒绝/模态饥饿/不支持；不用于非幂等提交的盲目重试 | `Invoke` 官方只说“应尽快返回”，实现可阻塞（IUIAutomationInvokePattern docs）；效果需 observe/readback |
| 驱动后台 L1（UIA/PostMessage/synthetic 路由） | 后台优先；不抢焦点（设计） | 元素 token 可用、无需前台时 | 要求真实指针/键盘状态、无 UIA 的 pointer/raw-input 目标 | 不可验证时可能升级（见 3.3）；element/accessibility 路由防重复规则保留 |
| B0 窗口消息（`WM_*`/`BM_CLICK`/`WM_CHAR`/`WM_KEY*`） | 消息级、无光标/前台；仅 message 窗口；同步 key/text 用 `SendMessageTimeout` | 无 UIA 的经典 Win32/WinForms/自绘消息窗口（需实测契约） | Raw Input、光标轮询、IME/组合键/代理对/受保护窗口；先做目标命中/遮挡检查 | 无 OS 修饰键状态；`WM_CHAR` 无 IME/代理对；`PostMessage` 无法证业务效果；UIPI/同会话约束 |
| B1 合成触控 | 无真实光标/前台；pointer/touch 目标；无 anchor promote 可让系统提升为鼠标 | 无 UIA 的 touch/pointer 契约左单击（显式 `allowedApps`） | 消息窗口、需要滚轮/键盘/双击/右键；遮挡/锚点被挡 | 创建 topmost anchor；全局 pointer 流；需确认目标处理 `WM_POINTER`；不要用 B1 代替消息契约 |
| 驱动前台 L2 / `foreground=true`（SendInput） | 真实系统输入；有 OS 修饰键状态；目标必须前台 | 只有语义通道不支持、且确需真实输入（画布/组合键/拖拽/键盘快捷键） | 用户活跃/前台变化/目标非前台/更高 IL/安全桌面/IME 组合中；默认不应自动升级 | UIPI 静默失败；不重置键盘状态；不针对特定窗口（进当前前台输入队列）；全局影响；需 lease/quiet/CAS |
| 私有 SendInput 拖拽 | 原子手势+修饰键；兼容旧驱动；`dwell_ms` | 驱动原生 modifier/dwell 不支持时的显式回退 | 有用户活动；`from_zoom`；高完整性目标；交互式共享桌面 | helper 激活/恢复前台；卡键/清理失败锁存；避免二次恢复；复杂度/延迟 |
| B2 `BlockInput`/`ClipCursor`、B3 移窗 | 无 UI 的 cursor-polling 目标 | 仅当目标确实只响应光标位置/无 UIA，且用户明确 opt-in、干净桌面 | 一般交互式桌面、用户正在用键鼠、多显示器/全屏、合规敏感环境 | `BlockInput` 全局阻断物理输入；`ClipCursor` 共享资源需释放；B3 移动窗口会打扰用户；均不是默认路径 |
| 剪贴板 + 粘贴（PTC `paste`） | 文本经剪贴板 `Ctrl+V`，覆盖剪贴板；对某些应用可靠 | 需要粘贴多行/富文本且 `set_value` 不支持，用户明确接受剪贴板覆盖 | 用户可能并行复制、敏感剪贴板、无剪贴板权限/争用；不能用它规避密码保护 | 写后 400ms 沉降只缓解争用（`EVIDENCE.md` §97/§98）；无恢复/租约；应显式提示或做快照恢复（相邻建议） |
| 真实指针 `hover(real=true)`/B3 | 真实光标移动/窗口移动 | 极少数必须真实 hover 的场景 | 大多数 hover 验证用虚拟覆盖层即可；用户活跃时禁用 | 会移动用户指针；无光标恢复；不应把它作为元素点击的常规替代 |

**决策顺序建议（保持插件现有层次并收紧）**：

1. **语义优先**：有 UIA pattern → 用 `set_value`/Invoke/Scroll/Text；不要先点再选。
2. **标准 Win32 控件/对话框**：`BM_CLICK`/`WM_COMMAND`（同 pid/唯一匹配；默认 off 的保持 off）。
3. **无交互 UIA 的 message 窗口**：B0；先做目标命中/遮挡/同会话/完整性检查；回读/观察验证；失败不自动换通道。
4. **无 UIA 的 pointer/touch 目标**：B1（显式 `allowedApps` + 活动预检 + 遮挡失败关闭）；仍不行且目标确需真实指针才进入硬交接（B2/B3），需单独产品/合规批准。
5. **确需键盘/真实焦点**：L2/`foreground=true`（SendInput）在 lease + quiet + 前台 CAS 下执行；L3 仅专用/headless opt-in。
6. **文本/IME**：优先 `set_value`；其次剪贴板粘贴（显式接受覆盖/可恢复）；最后才前台 Unicode/按键。B0 `WM_CHAR` 仅适用于简单文本且经目标验证；不把它用于中文 IME 组合中的输入。
7. **剪贴板**：视为共享输入态，需短租约/显式告知；不要在用户活跃时 `clipboard_write` + `Ctrl+V` 无提示地覆盖。

### 3.6 意外/恶意前台抢占的检测与中止

**检测信号（可作为协调器前置/后置检查）**：

| 信号 | 来源 | 含义 | 动作 |
|---|---|---|---|
| 当前前台 ≠ 预期目标 | `GetForegroundWindow`（公开 API）；驱动 `previous_fg_hwnd`/0.87 `foreground_changed`；helper `probe.foreground` | 用户/其他进程/系统切换了前台；或代理激活未成功 | 发送前：`not_sent` 中止；发送后：`foreground_changed` → `FOREGROUND_PREEMPTED`，跳过恢复旧前台，释放租约，要求重新观察 |
| 焦点/目标窗口变化 | `GetGUIThreadInfo`/`FocusHwnd`（helper `probe.focusHwnd`）；快照中的目标焦点 | 用户把焦点移到另一控件/对话框；目标被覆盖 | 发送前/每段前：中止 `not_sent` 或换目标重观察；不清空用户焦点 |
| 目标不可见/最小化/几何变化 | `IsIconic`/`IsWindowVisible`、`GetWindowRect`、`WindowFromPoint`、`observe` 的 `window_changed` | 用户最小化/移动/缩放窗口或遮挡目标 | 发送前中止并失效旧坐标/旧快照；不要按旧坐标硬打；B3 外部移动不还原 |
| 用户输入活动 | `GetLastInputInfo` idle 低于阈值（扣除自有注入后）；可选 WinEvent | 用户正在键盘/鼠标/触摸操作，或第三方注入 | 发送前中止 `USER_ACTIVE`；前台持有期间立即停止剩余段；不自动等待后重试 |
| 安全桌面/会话/桌面变化 | `OpenInputDesktop` 名称非 `Default`、`ProcessIdToSessionId`、`GetThreadDesktop`、会话断开 | 锁屏/UAC/切换用户/远程会话切换 | 立即拒绝全部输入并释放租约；不注入；要求用户恢复后 `computer_resume` |
| `foregroundChanged` 回执 | 0.87 驱动回执 `foreground_changed`（`normalize.js:383-393`），或 `foreground_restored=false` | 动作后恢复时发现前台与预期不同（可能是用户切走） | 视为 `FOREGROUND_PREEMPTED` 而非普通 `unverifiable`；不重复动作；如有旧前台恢复意图必须跳过 |
| 光标漂移/窗口外部移动 | B1 `cursorDrift>2`；B2 `cursor_changed`；B3 `cursor_changed`/`window_changed_externally` | 用户在动作中移动光标/窗口 | 立即中止并释放；不抢回光标/窗口；将可恢复的用户抢占与真正的清理失败区分（避免 `window_changed_externally` 一律全局锁存） |

**中止原则**：
1. **发送前**：任何不确定/不一致都 `not_sent`，释放 lease，保留快照（或清掉已失效的几何/焦点），给 `reobserve` 指引；不要自动换通道/自动前台。
2. **激活后、发送前**：若目标是代理刚激活的，而当前前台已不是目标（或不是其子窗口），立即中止；**不要用第二次 `bring_to_front` 强行纠正**。
3. **发送后**：无法撤回已入队输入；标记 `possibly_sent`/`FOREGROUND_PREEMPTED`，不自动重试；跳过“恢复旧前台”的抢占式恢复，只在当前前台仍是代理目标（或尚未被用户改变）时恢复。
4. **反复/恶意抢占**：连续多次前台/焦点变化或覆盖目标，或检测到安全桌面/会话不符 → 软锁存/熔断（如 `FOREGROUND_UNSTABLE`，要求重新观察或用户恢复），记录不含敏感内容的摘要；**不报复性抢回、不调用 `LockSetForegroundWindow` 限制用户、不安装钩子拦截**。恶意软件/第三方安全软件干扰属于宿主/OS 安全事件，交由用户处理。
5. **分类膨胀控制**：在现有 `ACTION_META` 中增加 `userPreempted:boolean|null`、`foregroundBefore/After`、`leaseWaitMs`、`leaseConflict` 等标量；已有 `actionSent/dispatchStatus/retry/code` 语义保持。`foreground_changed` 映射到新错误码而非仅 warning（需兼容旧测试与 PTC 错误映射）。
- 公开依据：`SetForegroundWindow` 文档明确系统限制强制前台、用户操作其他窗口时不可强切（`Learn: SetForegroundWindow`）；`SendInput` 在 UIPI/安全桌面等边界受限（`Learn: SendInput`）；安全桌面/desktop 隔离见 §7.2 的 `Desktops` 与 UI Automation Security 文档。

### 3.7 与 UI 冻结 / 状态漂移的一致性

- **现状基础**：快照 TTL（默认 60s）、`markConsumed`/`markSuspect`、`supersession=note/enforce`、`window_changed` 事后清快照、输入回读/`inputUnconfirmed`、`actionGuard`、`timeoutReceipt` 的“不重试、先观察”；这些都是好基础（`snapshot.js`、`receipt.js`、`readback.js`）。
- **缺口**：没有“用户活动/用户改动”这一因果维度。用户改了文本、移动窗口、切了焦点，代理的旧快照和 `unverified` 无法区分“自己没送到”还是“用户改了状态”；`actionGuard` 只在观察报告变化时清重复计数；`supersession=note` 默认不阻断连续消费；`window_changed` 不检查发送前。
- **建议协议（Input + State 一体）**：
  1. 定义 `epoch = { snapshotId, generation, windowId, pid, windowRect/clientRect, foregroundHwnd, focusHwnd, desktop, sessionId }`；动作前若 epoch 任一关键项变化 → 拒绝并要求重新 `screen_observe`。
  2. 发送前再验证 epoch 中与当前动作相关的子集（前台/焦点/窗口 rect/可见性/安全桌面/租约）；验证失败 `not_sent`，不调用驱动。
  3. 发送后如果有用户活动/前台变化/`foreground_changed`：结果降级 `possibly_sent` + `contended:true`，要求 observe/readback；不得凭驱动回执写 `confirmed`。
  4. `supersession=enforce` 可作为高竞争部署的推荐值（仍不能替代活动检测）；`batch`/PTC 每步前检查 epoch 与 lease；用户抢占即停，不继续后续步骤。
  5. 对 `type`/`set_value`：优先 `set_value` 覆盖 + 回读；用户中途输入导致回读不一致时，不整段重试；返回差异长度/哈希（不泄正文），提示用户确认；保存门禁保持。
  6. 对 UI 冻结/模态：沿用现有“超时=未知、不重试、先观察”的回执；协调器在等待/超时后释放 lease，把目标标记为 `unstable` 短暂冷却，防止另一 Agent 立即接力。
  7. 对 `verify_region`/OCR：前台持有期间避免把代理 overlay/光标算入像素验证；用户操作/窗口移动期间不要做“确认通过”判定（与 03 的覆盖层交叉问题一致）。

### 3.8 推荐目标架构（分层与模块职责）

```text
Tool call (existing wrap)
  opsGate → inputCleanupSuspect → unknown args → guard → authorizeAction → checkRepeat
    → InputCoordinator.run(action, opts)          [新：仅输入/窗口/剪贴板变更类]
         ├─ ActivityProbe（只读 sidecar/独立读路径；不排在 B0 postText 后）
         ├─ targetLock(pid, windowId)              [同目标写动作串行]
         ├─ realInputLease(scope, target, plan)    [真实指针/键盘/前台/阻塞/移窗/剪贴板独占]
         ├─ OwnInjectionLedger                     [代理注入时间/类型/目标，扣除自身 idle 噪声]
         └─ Preflight(epoch, lease, userActive, secureDesktop, session, inputIdle)
    → Channel plan (semantic UIA / B0 / B1 / foreground / hard handoff)
         ├─ 后台：verify/readback；失败不自动升级
         └─ 前台：bringToFrontAndRun with CAS（当前前台检查、仅当仍是目标才恢复）
    → settleAction + contention fields → release lease (finally)
```

- **建议模块落点**（不新增顶层配置键前提下）：
  - `lib/inputActivity.js`（只读探针）：复用/扩展现有 `background-input.ps1` 的 `probe`（同会话/安全桌面/idle/焦点/窗口 rect），但作为**独立只读查询**，不与被长 B0 文本占用的动作侧车共用队列；或走驱动只读能力。禁止输入钩子作为默认。
  - `lib/inputCoordinator.js`：进程级协调器（参考 `inputCleanupSuspect` 的进程级语义，但必须由 lifecycle 明确管理）；per-Agent 的等待者通过 AsyncLocalStorage 绑定 `(agentId, toolCallId)`；`resetSessionForApply` 不应无条件清掉其他活跃实例的租约（先加宿主/实例 ID；否则仅测试/单实例假设）。
  - `lib/foreground.js`：在 `bringToFrontAndRun`/`restoreForeground` 前加当前前台 CAS；若 `foreground.js` 无法查询当前前台，先加只读 helper；恢复失败若属于“用户已切走”不记锁存、不重试；真正异常才标记 unknown。
  - `lib/cua.js`：`escalationGate` 同时调用协调器 preflight（不是替代策略）；保留 `systemInput` 审批；把 `foreground_changed` 映射为抢占事件。
  - `lib/actions.js` / `lib/ops.js` / `lib/backgroundInput.js` / `lib/ptc/*` / `lib/batch.js`：在动作入口、每段/每步前与关键等待点接入；`activate`/`app_launch bring_to_front` 走 focus/lease 门禁（待产品决定）。
  - `lib/privateDrag.js` / `tools/private-drag.ps1`：去掉插件侧无条件二次恢复；只在当前前台仍是目标/代理预期时恢复；保留 stuck/cleanup 语义。
  - `lib/runtimeState.js` / `lib/pipeline.js`：租约协调器状态属于进程级共享事实，需纳入 `lifecycle.js` 清理；不要放进 per-Agent `RuntimeState`（否则并发不互斥）；但每个 Agent 的 lease 释放/取消要按 generation/stop 统一撤销。
  - `lib/tracks`/trajectory：新增 `contention` 标量字段，不落文本/键值。

### 3.9 可复用的现有配置键与需产品拍板项（39 键约束）

**39 键门禁事实**：`tests/docs.facts.json:7` 固定 `configKeys: 39`；`tests/docs.check.mjs:96-97` 校验 `Config` 键数；`docs/CONFIGURATION.md` §7 要求新增/修改键时同步 `lib/config.js`、`normalizeConfig`、文档、facts、`tests/config.plumbing.mjs` 与整套检查。**嵌套 `autonomy.*` 不改变顶层 39 键计数，但仍是配置契约变更，需要评审/文档/测试**。

**可直接复用（无需改语义）**：

| 配置键 | 现有语义 | 输入竞争中的用途/限制 |
|---|---|---|
| `deliveryMode` | `background`/`auto`/`foreground`；默认 `auto` | 立即收紧用 `background`（禁止自动升级，但显式 `foreground=true` 仍可强制）；是否把默认改成 `background` 是产品决策 |
| `inputGapMs` | 入口等待空闲，默认 0，最大 10s | 作为现有粗门禁保留/继续使用；不要将其视作安全边界；升级点复查应由内部协调器无条件执行（或仅在 `>0` 时保持兼容？需产品决定） |
| `autonomy.systemInput` | `auto`/`ask`/`deny` | `deny` 立即阻止显式前台/组合键/真实指针/B1–B3/auto L2/L3；**不覆盖 activate/bring_to_front** |
| `autonomy.realPointer`、`autonomy.subagents.realPointer` | 只控制 `hover(real=true)` | 防止真实悬停的轻量限制；不替代 `systemInput=deny` |
| `allowedApps` / `autonomy.blockedApps` / `sensitiveApps` / `mode` | 应用级白名单/黑名单/敏感只读/锁定 | 限定可操作应用；B1–B3 额外要求 `allowedApps` 非空且**精确包含 `snap.appName`**（`backgroundInput.js:317-320`，不按 aumid/path）；`locked` 不自动 deny 系统输入 |
| `hostWindowGuard` | 宿主窗口保护，默认 `auto` | 只保护宿主（Node/Electron 进程），不约束官方 CU/第三方；保持 `auto` |
| `cursorMotion` | 虚拟光标装饰档 | 仅影响虚拟覆盖层，不改变真实输入；可与 03 的 `natural` 方案协调（`auto` 下自动升级不滑行） |
| `backgroundInput` / `syntheticPointer` / `anchoredInput` | B0/B1/B2/B3，默认全 off | 继续保持 off；B2/B3 应视为硬交接实验；不要用它们“提升速度” |
| `xamlKeyFallback` / `xamlPressFallback` | XAML 失败回退 | 回退可能走前台，已受 `systemInput` 分类（组合键）约束；默认 off 保持 |
| `dragEngine` | 驱动原生 vs 私有 SendInput | 保持 `auto`；私有 helper 风险在用户活动/二次恢复，不建议设为 `private` 除非必要 |
| `actionGuard` / `supersession` / `ttlMs` / `verifyAfterAction` | 重复抑制/快照纪律/复核 | 保留；高竞争部署可建议 `supersession: enforce`，但它不能替代活动检测 |
| `batchMode` / `ptcBridge` | 批处理/PTC 多步能力 | 并发/连续动作放大竞争；收紧部署可保持 off；开启时统一受协调器约束 |
| `fastMode` | 观察快速路径 | 与延迟预算相关（04 调研）；不要以降低用户活动门禁换速度 |
| `autonomy.subagents.delegation` / `subagents.realPointer` | 子 Agent 委派/真实指针 | `delegation: deny` 可直接减少并发写入面（产品可按场景选择）；子 Agent 仍共享协调器 |

**需要产品决策 / 可能需要新配置（优先嵌套 `autonomy`，不增顶层键）**：

| 决策点 | 选项与推荐 | 影响 |
|---|---|---|
| D1 默认投递姿态 | A 保持 `auto` 兼容 / B 默认 `background` / C `auto` 但升级需活动+lease（推荐过渡） | 影响任务成功率、回执、现有测试与用户预期；需与 04 的 SLO、05 的门禁 A/B |
| D2 焦点管理是否独立门禁 | 复用 `systemInput`（不推荐，破坏既有语义）或新增嵌套 `autonomy.focusPolicy: auto|quiet|deny`（推荐，默认 auto 保持兼容） | 解决 G3；不含在 39 顶层键计数内，但需 schema/docs/tests |
| D3 租约/活动策略配置形态 | `autonomy.inputArbitration: { mode: off|observe|enforce, quietMs, maxLeaseMs, waitMs }` 或内部常量 + env 试验 | 新增配置可调参/AB；需单独拍板与文档；若只内部试验，则先不暴露给用户 |
| D4 真实输入默认是否强制 lease | 对交互式桌面默认 `enforce`（推荐目标）vs 先 `observe` 只记录/仅 opt-in `enforce` | 取决于 A/B 是否显示成功率下降；默认切换属重大行为变更 |
| D5 用户抢占语义 | 失败并 `reobserve`（推荐）/ 暂停后自动等待静默重试（不推荐默认，用户离开后会突然动作）/ 断点续跑 | 影响模型行为与用户可预期性；非幂等动作不得自动续跑 |
| D6 L3 绕前台锁与 activate 范围 | L3 仅专用/headless opt-in；`computer_activate`/`app_launch` 是否受 focusPolicy 约束（推荐是） | 直接关系“不抢前台”承诺；兼容现有依赖 activate 的任务 |
| D7 B2/B3 去留 | 保持默认 off + 交互式隐藏/警告 / 未来弃用 B3 移窗；B2 `BlockInput` 仅显式合规场景 | 合规、稳定性与实现维护成本；见 §4 |
| D8 跨进程协调范围 | 仅本插件进程内 / 本机用户会话 broker / 与官方 CU/宿主合作 | 复杂度和覆盖范围；没有宿主合作无法约束第三方 |
| D9 指标与遥测 | 回执新增标量字段、轨迹记录开关与保留；不上报内容/不默认持久化 | 隐私与可观测性；需同步 `trajectory.js`、`SECURITY.md`、`PRIVACY` 文档 |
| D10 IME/剪贴板策略 | 强制 `set_value` 优先 / 剪贴板快照恢复 / 前台 Unicode 需显式 opt-in | 影响兼容性与成功率；需要应用矩阵验证 |
| D11 默认 `inputGapMs` | 保持 0（不改变现有默认） / 对交互配置建议 300–1000ms | 改默认会改变延迟/成功率；建议仅部署建议与预设，不改默认 |

**零代码即用配置（共享桌面/有人值守）**：

```yaml
deliveryMode: background          # 禁止 auto 自动升级；显式 foreground=true 仍可（除非 systemInput:deny）
allowedApps: [Notepad, Calculator] # 仅示例：按实际白名单；B1–B3 还要求精确 appName
hostWindowGuard: auto
inputGapMs: 1000                  # 粗门禁，非安全边界；按延迟容忍度调整
backgroundInput: off
syntheticPointer: off
anchoredInput: off
autonomy:
  mode: auto                      # 或 locked + 非空 allowedApps（会禁委派/剪贴板，按需）
  systemInput: deny               # 拒绝显式/自动系统输入；不拒绝 activate/bring_to_front
  realPointer: deny
  subagents: { realPointer: deny, delegation: deny }
```
> 注：`deliveryMode: background` **不等于**禁止工具调用级 `foreground=true`；需要更严格时用 `autonomy.systemInput: deny`（但它仍不管 `computer_activate`/`app_launch(bring_to_front)`）。这是当前配置面最接近“无人值守/低干扰”的组合。

### 3.10 不推荐或拒绝的方案

- 把 `inputGapMs` 当作安全边界或默认开启的长等待（用户离开后隐式重试会造成“动作在无人时突然发生”）。
- 用全局钩子拦截/过滤/记录用户键鼠来做“抢占检测”（安全/合规风险；会被系统静默移除；不能阻断/记录内容）。
- 用 `LockSetForegroundWindow`、反复 `SetForegroundWindow`/`AttachThreadInput` 抢回前台，或对用户切换“反制”。
- 用 `BlockInput`/`ClipCursor` 作为默认/常规同步机制，或 B3 自动移动用户正在用的窗口。
- 用 `UIAccess`、`ChangeWindowMessageFilterEx` 提权穿透、内核输入驱动、反作弊规避、锁屏/UAC 自动化来“解决竞争”。
- 在用户活跃时自动从后台升级到前台/SendInput（现有 `auto` 的行为应被条件门禁收紧，而非放松）。
- 把请求串行化只依赖于 0.87 MCP 串行（它不覆盖 sidecar/跨进程/其他 Agent 的窗口语义）。

---

## 4. 安全 / 合规边界

**允许且推荐**：在用户授权、同一交互会话、目标完整性不高于调用者的前提下，以最小权限做可观察、可停止、可审计的桌面自动化；文本/控件优先 UIA 语义通道；后台通道不抢焦点；真实输入只在 lease + 活动检测 + 明确回执下短暂使用；用户可随时 `computer_stop` 或“暂停代理”，恢复必须显式 `computer_resume`/重新观察；所有拒绝/未知与清理状态如实结构化。

**明确禁止（本报告与产品边界）**：
1. **不绕过锁屏/UAC/安全桌面**：不通过 `SwitchDesktop`/`OpenInputDesktop` 进入 Winlogon/ScreenSaver/UAC 桌面，不向非 `Default` 输入桌面注入，不通过服务/系统权限绕过。公开文档：`Desktops` 明确 WinSta0 有 `Default`/`ScreenSaver`/`Winlogon`，同一时刻只有一个输入桌面；`UI Automation Security Overview` 说明 UAC/登录界面受保护、普通进程不能访问（[Desktops](https://learn.microsoft.com/en-us/windows/win32/winstation/desktops)、[UI Automation Security Overview](https://learn.microsoft.com/en-us/windows/win32/winauto/uiauto-securityoverview)）。
2. **不滥用 UIAccess/完整性/提权**：不启用 `uiAccess="true"`（需签名+可信安装位置，且文档明确不应用于非辅助技术），不利用 `AttachThreadInput`/消息过滤/高完整性 helper 向更高 IL 目标注入（`UIAccess` docs、`Mandatory Integrity Control` docs、`SendInput` UIPI 限制）。保持驱动/插件的现有 `asInvoker`/`uiAccess=false` 边界，不新增提权路径。
3. **不隐藏/规避安全控制**：不安装全局键盘/鼠标钩子截获内容或凭证，不做键盘记录、剪贴板窃取、截屏外泄、隐藏窗口/规避 EDR/反作弊；B2/B3 仅作为明确 opt-in 的辅助输入实验，不包装成“隐身/绕过检测”。不实现内核驱动/受管输入设备（B5 在 `BACKGROUND-INPUT.md:34` 明确不实现）。
4. **不干扰用户物理输入**：不以 `BlockInput`/`ClipCursor` 长时间阻断或作为 DoS；公开文档说明 `BlockInput` 期间物理输入不影响同步/异步按键状态、Ctrl+Alt+Del 可解除（[BlockInput](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-blockinput)）；`ClipCursor` 是共享资源，必须释放（[ClipCursor](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-clipcursor)）。如需保留，必须显式配置、短时、失败关闭、审计、告知用户。
5. **不进行报复性/对抗性抢占**：检测到用户/其他程序抢前台或焦点时，不反抢、不锁定用户前台、不修改安全设置、不关闭/压制其他程序；让出并要求重新观察。
6. **不隐瞒不确定性**：`SendInput` 受 UIPI 时可能不通过返回值/GetLastError 暴露（[SendInput](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput)）；`SetForegroundWindow` 在用户操作其他窗口时会被系统拒绝（[SetForegroundWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setforegroundwindow)）。回执必须如实写“未送达/可能已发送/未验证”，不能把未知包装成成功。
7. **主 Agent/子 Agent/多实例**：同一用户会话内一视同仁；子 Agent 不能绕过 `systemInput=ask`（已有 `policy_subagent_system_input`），协调器必须覆盖主/子 Agent；跨进程没有 broker 时不得宣称互斥；官方 CU 共存时继续提示“共享桌面，只启用一套”（`AUTONOMY.md:20`）。
8. **数据最小化**：活动探针只读取必要系统状态（前台 HWND/PID/焦点/idle/几何/桌面名），不读取输入内容、不记录按键序列/剪贴板正文；轨迹只记标量/长度/哈希；不将用户活动数据外传。

**残余风险声明**：本插件无法控制 OS 的窗口管理器、驱动 daemon、其他自动化、恶意软件或远程会话；租约不能约束不遵守租约的第三方；安全桌面边界由 OS 保证，插件只做检测/拒绝而非绕过；“用户活动”检测存在误报/漏报（尤其 IME、触摸、RDP、低完整性/高完整性边界、tick 异常），必须按“不确定即让出”设计并持续实测。

---

## 5. 验证方案、指标与分阶段路线

### 5.1 指标定义（建议纳入回执/轨迹/测试报告，不记录内容）

| 指标 | 定义/公式 | 目标方向（提案，非实测） |
|---|---|---|
| 输入抢占率 | 检测到用户活动/前台变化/焦点变化而中止或降级的动作数 ÷ 尝试的真实输入/前台/窗口动作数 | 显式可测；前台持有期间“无感知抢占”越低越好 |
| 用户打断恢复时间 | 从用户输入/切窗/stop 事件到代理停止后续输入并释放 lease 的 p50/p95；以及前台交还延迟 | 越小越好；stop 的后续新动作应立即拒绝 |
| 误动作/错目标率 | 命中非预期窗口/控件/区域的次数 ÷ 动作总数（用例 oracle + 人工审计） | 0（脚本化用户切换场景） |
| 重复/双提交率 | 同一非幂等动作实际送达 ≥2 次的次数 ÷ 非幂等动作总数 | 0（含超时/重试/抢占注入测试） |
| 租约冲突率/等待 | 发生冲突的 acquire ÷ 总 acquire；平均/p95 等待；过期/孤儿 lease 数 | 冲突可解释；孤儿 0；无饥饿 |
| 前台切换次数/时间 | 每任务代理引起的前台切换数；非用户前台时长；用户前台被恢复覆盖次数 | 切换越少越好；覆盖 0 |
| 延迟代价 | 加入活动/lease 后各动作 p50/p95 增量；任务 wall/token/成功率变化（对比 04 基线） | 后台路径增量可忽略；整体不超过产品 SLO（需拍板） |
| 防线命中 | `USER_ACTIVE`、`INPUT_LEASE_BUSY`、`FOREGROUND_CONTENDED`、`SECURE_DESKTOP`、`SESSION_MISMATCH`、`foreground_changed` 计数与分布 | 可归因、可告警 |
| 清理/还原 | `cursor_restore_failed`、`clip_restore_failed`、`input_unblock_failed`、`window_restore_failed`、`INPUT_CLEANUP_SUSPECT`、孤儿 helper | 0 未解释事件 |
| 误让出率 | 用户实际空闲但被判 `USER_ACTIVE` 的比例（真实用户研究） | 越低越好；与误放行（漏检）权衡 |
| 通道效果 | 各通道 `confirmed`/`unverifiable`/`refused` 比例、readback 一致率、失败回退率 | 用于选择通道，不以速度牺牲精确一次 |
| 并发冲突 | 同目标并发动作冲突、跨进程 lease 失败、stop 并发 stale 数 | 可解释、可复现 |

### 5.2 验证矩阵与现有探针复用

- **离线纯函数/状态机测试**（新增 `tests/input-coordinator.test.mjs` 或并入现有套件，遵守计数/文档门禁）：
  - 租约互斥：同目标并发/不同目标并行/优先级/公平性；用户活动撤销 pending；TTL/心跳/过期；孤儿恢复；`stop` 中止所有等待者。
  - 前置条件：前台 CAS（用户切走时不恢复）、安全桌面/会话不符、几何变化、`GetLastInputInfo` 异常 tick（注入 fake clock）、自有注入记账。
  - 幂等/取消：发送前抢占 `not_sent`；发送后抢占 `possibly_sent` 且不重放；`batch`/PTC 每步检查；`foreground_changed` 映射。
  - 配置：复用现有键不改变默认；若加嵌套键，补 `config.plumbing` 三向断言（schema↔cfg↔读取点）。
- **既有探针扩展（仅合成输入，非真实用户证据）**：扩展 `evals/probe-external-input.mjs`（当前每轮 21 项/3 轮 63 PASS，`EVIDENCE.md:1950`）：
  - 发送前/门禁通过后外部输入 → 不升级、零派发；长 glide/前台持有期间输入 → 中止剩余段；
  - 用户切窗/新前台后 → 不恢复旧前台，回执 `FOREGROUND_PREEMPTED`；`foreground_changed` 驱动回执；
  - B0 期间键盘活动、B1/B2/B3 期间键盘活动（现有只测光标漂移）；B3 外部移窗不锁存/降级为抢占；
  - 两 Agent 同目标/跨目标并发（同一进程）与两个 OS 进程（真正跨进程）；driver 与 B0–B3 同时执行；
  - 帮助器排队（长 B0 `postText` 下的 `inputGap` probe/stop）、tick 异常模拟、安全桌面/跨会话拒绝（只测检测与拒绝，不自动化 UAC）。
  - 仍须标注**合成输入限制**；真实验证需要受控真实用户实验（不在本轮范围）。
- **真机门禁与 A/B（后续由实施阶段执行）**：`npm test`（当前 42 套/1512 项，按改动新增）、`npm run check`、`verify-runtime` 18/18、`probe-safety-runtime` 13/13、`release-live`、`probe-plugin-perf`；与 04 的 perf 基线联动；A/B 对比默认 vs `deliveryMode=background` vs 条件升级/lease；桌面车道**必须串行**并复用 05 报告建议的桌面锁文件（同一桌面不可并行跑验证）。
- **真实用户实验（建议但不在本次执行）**：受控坐席/志愿者在明确同意下进行“正常使用桌面 + 代理任务”交叉测试；采集误让出、恢复时间、主观干扰；遵守隐私（不录内容，仅事件/时长）。

### 5.3 分阶段落地路线与风险

| 阶段 | 交付 | 退出条件/验证 |
|---|---|---|
| **Phase 0（立即，低风险）** | 修正“虚拟光标不抢真实鼠标”等文案，明确真实输入面；发布共享桌面安全配置模板；记录 §5.1 指标基线；在 `docs/AUTONOMY/CONFIGURATION` 说明 `systemInput=deny` 不覆盖 activate/bring_to_front 的缺口 | 文档检查通过；不改变默认行为；团队确认口径 |
| **Phase 1（小改，性价比最高）** | ① 升级点/发送前复查活动（复用/解耦只读活动探针）；② 前台 CAS/恢复前检查当前前台，用户切走不恢复；③ `foreground_changed` 映射为抢占事件，不重试；④ 私有拖拽去掉无条件二次恢复；⑤ 回执加 `userPreempted/foregroundBefore/After` 等标量；⑥ 修复 `InputIdleMs` tick 异常处理（需实测）；⑦ `backgroundInput` 用户外部移窗分类区分“用户抢占 vs 清理失败” | 离线测试 + 扩展外部输入探针；WPF/WinForms/Notepad 真实场景回归；A/B 确认 L1 成功率不降、用户切窗场景 0 抢回 |
| **Phase 2（进程内协调器）** | `InputCoordinator`：per-target lock、real-input lease、自有注入账本；接入 actions/cuaDeliver/foreground/ops/ptc/batch/backgroundInput/privateDrag/activate；用户活动撤销 pending；`stop` 取消；batch/PTC 每步检查；seamless 回执/轨迹 | 新增离线测试 + 并发探针；默认先 `observe` 记录或对真实输入 `enforce`（按 D4 决策）；对比 04 SLO/成功率；无孤儿/重复/卡键 |
| **Phase 3（跨进程与策略）** | 可选跨进程 broker（同用户会话）、focusPolicy 嵌套配置、IME/剪贴板策略、B2/B3 降级/弃用计划；驱动上游需求（当前前台查询/动作前置/取消/窗口 revision） | 多进程/官方 CU 共存测试；安全/合规评审；配置 plumbing/docs；真机/真实用户实验 |
| **Phase 4（持续）** | 指标看板、发布门禁纳入抢占/并发用例、上游驱动协作、按数据调整阈值/默认 | 连续 2 个发布周期无输入竞争回归；指标趋势达标 |

**风险与缓解**：
- **成功率下降**（收紧升级/前台）：用 `deliveryMode=background` 与条件升级 A/B，按任务类型选择；提供清晰回执与回退配置，不以“速度/成功率”自动放宽用户优先原则。
- **延迟增加**（活动探针/lease/失败重试）：关键点采样、探针独立只读路径、不排队在动作侧车后；A/B 检查 p95；与 04 的 SLO 协同，避免 `fastMode` 削弱门禁。
- **误报/漏报**（GetLastInputInfo/轮询/IME/RDP）：多信号交叉；不确定时 fail-closed 让出；自有注入账本；真实用户实验校准阈值；保留显式 opt-in 的窄场景豁免（仍不绕安全边界）。
- **跨进程/多实例复杂度**：先做进程内（L2），跨进程（L3）独立开关；租约 TTL + pid/startTime + 单调时钟；孤儿清理；fail-closed；不使用长期全局 OS 锁。
- **安全/合规回归**：任何钩子、BlockInput/ClipCursor、提权、UIAccess 都不默认引入；安全评审逐项对照 §4；不记录内容；保持 `hostWindowGuard`、密码硬保护、锁存与 stop 语义。
- **上游依赖**：当前前台查询/取消/窗口 revision 需驱动或只读 helper；先以插件侧只读探针实现，不篡改驱动；向 `cua-driver` 提需求（#3587 方向）。
- **测试 flaky/桌面独占**：外部输入探针本就环境敏感（`EVIDENCE.md:1950`、`CU-COMPARE.md` 中 input_gap/drag/paste 的 ENV）；延续合成/真实分层与 ENV 独立统计；桌面车道串行（05 建议锁文件）；新测试避免固定 sleep、用 fake clock/事件驱动。

---

## 6. Cross-review questions（需与其他调研方向交叉验证）

**与 03 真人轨迹/拟真**
1. `natural` 档把前台/指针持有时间拉长到 200–900ms（03 §7 Q1）；输入协调器必须覆盖整个多段手势：每段前检查前台/用户活动/lease，用户输入即放弃剩余段和点击。03 的轨迹规划能否接受“被抢占时只完成前几段、不点击”的回执？是否需要私有 helper 内原子完成所有段以便可取消/清理？
2. 03 指出 `lastGlide` 是进程级状态（`human.js:27`）；多 Agent 并发时“同目标 2s/16px 跳过”可能跨 Agent 抑制滑行。是否与 `InputCoordinator` 一起迁入 per-Agent RuntimeState？`glide` 的坐标/耗时是否应计入 lease 心跳与超时？
3. `cursorMotion` 的虚拟覆盖层是否可能被 `verify_region`/OCR/截图算入？03 §7 Q14 的 overlay 交叉问题需要测试策略；请 03/05 给出验证区域基线建议。

**与 04 速度/延迟**
4. 协调器的活动探针/lease 检查会把哪些调用从“百毫秒级”拉长？请 04 按默认/前台/B0/B1–B3 分解 p50/p95 增量，并确认 `fastMode`/缓存/并发优化不得绕过输入前置检查；`probe-plugin-perf` 是否需新增“用户活跃/抢占/并发”用例？
5. 04 指出 `serializeMcp` 仅 per transport、`check_permissions` 缓存等；输入协调器若增加只读活动查询，是否应复用 04 的只读探针/缓存，而不是额外同步驱动往返？请给出 SLO 冲突点（如 `inputGapMs` 1000ms 与快速路径）。

**与 05 测试策略**
6. `probe-external-input.mjs` 目前 3 轮 63 PASS 且只使用合成输入、约 338.5s/3 轮；05 报告建议按输入路径改动跑 1 轮、夜间 3 轮。新增“发送前/中途抢占、前台 CAS、B0–B3 键盘活动、跨进程并发、tick 异常、帮助器队列”用例应并入 G9 还是新开套件？如何保持 42 套/1512 项与 docs.facts 计数门禁？
7. 05 建议桌面车道串行 + 文件锁；协调器测试若用两 OS 进程/两个插件实例，是否用同一桌面锁？合成输入证据与真实用户实验的界限如何在报告/CI 中强制标注？
8. 05 §6 询问 `probe-external-input` 的合成性质与 1 轮门禁是否足够；本报告同意“合成不冒充真实用户”；05 是否能把误让出率/恢复时间纳入后续真实验收，而不是只跑合成门禁？

**与策略/安全（AUTONOMY/SECURITY）**
9. `systemInput=deny` 不包含 `computer_activate`/`app_launch(bring_to_front)`（`AUTONOMY.md:152`）；是否新增嵌套 `autonomy.focusPolicy` 或把窗口激活纳入新层？默认 `auto` 是否保持兼容？`allowedApps` 对 activate 的约束是否足够？
10. 官方 CU 共存时（`ui-cua.enabled:false`、`blockSystemInput:true`）`hostWindowGuard` 不约束官方 CU；是否接受“插件只能协调自身，不承诺官方 CU/第三方”？若宿主可提供桌面级 broker，是否纳入路线？
11. B2 `BlockInput`/`ClipCursor` 与 B3 移窗是否继续作为产品能力？安全审查是否要求默认禁用/隐藏、只留显式 `allowedApps`+合规场景？`window_changed_externally` 当前触发全局锁存是否应改为“用户抢占释放”？

**与观察/快照/驱动能力**
12. 发送前如何低成本地复核窗口几何/焦点/前台？`list_windows` 无绝对前台字段；是否可以复用/扩展 `background-input.ps1 probe` 的只读查询，或需要驱动新增 `foregroundHwnd`/`windowRevision`/动作前置条件？`#3587` 上游信号如何推进？
13. 快照 `window_changed` 是事后检查（`observe.js:1167-1168`）；能否在 snapshot 中存 `windowRect/foreground/epoch` 并在动作前比较？`get_window_state` 的 revision/token 过期能否作为 preflight 的零额外成本信号？
14. 0.87 `foreground_changed`（`normalize.js:383-393`）能否作为跨版本能力字段（0.52 是否也有类似回执）？PTC `show` 的 `foregroundChanged` 与前台 CAS 是否统一语义？

**与平台/后台输入**
15. B0–B3 的 `DesktopBusy` 只测光标，能否复用只读活动探针同时检查键盘/idle/IME（不增加驱动往返）？B1 topmost anchor、B2 clip/watchdog、B3 移窗在多显示器混合 DPI/虚拟桌面下的行为是否已有测试矩阵？
16. `GetLastInputInfo` 的 tick 非单调（SendInput 自带 tick）是否会在真机触发当前 `InputIdleMs` 的极大空闲钳位（fail-open）？需要平台方向实测/评估；若成立，是否改用 `GetTickCount64` + 单调化或双读校验？

---

## 7. 参考与来源

### 7.1 仓库内证据（相对本报告路径）

- 代码：`../lib/pipeline.js`（管线与全局锁存）、`../lib/cua.js`（`cuaDeliver`/升级/前置）、`../lib/foreground.js`（前置与恢复）、`../lib/actions.js`（入口门禁/滑行/私有拖拽/activate）、`../lib/ops.js`（stop/resume/hover）、`../lib/human.js`（`glideCursor`/`humanClick`）、`../lib/inputGap.js`、`../lib/backgroundInput.js`、`../lib/systemInput.js`、`../lib/policy.js`、`../lib/hostWindow.js`、`../lib/runtimeState.js`、`../lib/snapshot.js`、`../lib/loopGuard.js`、`../lib/receipt.js`、`../lib/privateDrag.js`、`../lib/ptc/tool-interact.js`、`../lib/ptc/tool-core.js`、`../lib/ptc/native.js`、`../lib/driver/normalize.js`、`../lib/observe/target.js`、`../lib/observe.js`、`../lib/sidecar.js`、`../lib/config.js`、`../lib/tool-defs/actions.js`、`../tools/background-input.ps1`、`../tools/private-drag.ps1`。
- 文档：`../docs/WINDOWS.md` §2/§3/§4/§6/§8；`../docs/BACKGROUND-INPUT.md` §1–§13；`../docs/AUTONOMY.md` §2/§5.1/§10/§10.1；`../docs/SECURITY.md` §1/§4/§5/§9；`../docs/RUNTIME-PIPELINE.md` §3/§5/§7；`../docs/STRUCTURE-REVIEW.md` §3.4/§8.2；`../docs/CONFIGURATION.md` §2/§6/§7；`../docs/EVIDENCE.md` §3（#3586/#3587）、§47、§78、§92、§97/§98、§100–§105；`../FAST-MODE-PLAN.md` §2.4/§4.4；并行调研：`03-human-like-motion.md` §7、`04-cu-speed.md` §6、`05-test-strategy.md` §6/§7。
- 测试/事实：`../tests/docs.facts.json`（`configKeys:39`）、`../tests/docs.check.mjs:96-97`、`../tests/background-input.test.mjs:745-808`、`../tests/system-input.test.mjs`、`../evals/probe-external-input.mjs`。

### 7.2 公开资料（访问/核对日期 2026-12-29；仅列本文引用）

1. Microsoft Learn — [SetForegroundWindow function (winuser.h)](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setforegroundwindow)：前台锁条件、用户操作其他窗口时不可强切、`AllowSetForegroundWindow` 在下一次用户输入后失效、`LockSetForegroundWindow`。
2. Microsoft Learn — [SendInput function (winuser.h)](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput)：受 UIPI 限制、仅同/低完整性注入、UIPI 拦截不通过返回值/GetLastError 暴露、串行插入、不重置键盘状态。
3. Microsoft Learn — [GetLastInputInfo function (winuser.h)](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getlastinputinfo)：会话级而非跨会话；`dwTime` 不保证递增（含 SendInput 自带 tick 的说明）。
4. Microsoft Learn — [BlockInput function (winuser.h)](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-blockinput)：阻塞期间物理输入不影响同步/异步按键状态；线程退出/Ctrl+Alt+Del/硬错误解除。
5. Microsoft Learn — [AttachThreadInput function (winuser.h)](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-attachthreadinput)：共享输入状态、不能跨桌面连接；`SetForegroundWindow` 绕过的前置背景。
6. Microsoft Learn — [Desktops](https://learn.microsoft.com/en-us/windows/win32/winstation/desktops) 与 [OpenInputDesktop function](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-openinputdesktop)：WinSta0 的 Default/ScreenSaver/Winlogon；同一时刻仅一个输入桌面；只在同桌面内收发消息/钩子。
7. Microsoft Learn — [UI Automation Security Overview (Win32)](https://learn.microsoft.com/en-us/windows/win32/winauto/uiauto-securityoverview) 与 [.NET UI Automation Security Overview](https://learn.microsoft.com/en-us/dotnet/framework/ui-automation/ui-automation-security-overview)：UAC/登录桌面受保护；UIAccess 需签名+可信安装位置、仅辅助技术、不应用于非辅助场景。
8. Microsoft Learn — [Mandatory Integrity Control](https://learn.microsoft.com/en-us/windows/win32/secauthz/mandatory-integrity-control)：低/中/高/系统完整性级别与不允许低向高写。
9. Microsoft Learn — [PostMessageW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-postmessagew)、[SendMessageW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendmessagew)、[SendMessageTimeoutW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendmessagetimeoutw)：UIPI 拦截 `ERROR_ACCESS_DENIED`；跨线程发送阻塞/超时返回 0；异步消息不保证业务送达。
10. Microsoft Learn — [LowLevelKeyboardProc](https://learn.microsoft.com/en-us/windows/win32/winmsg/lowlevelkeyboardproc)、[LowLevelMouseProc](https://learn.microsoft.com/en-us/windows/win32/winmsg/lowlevelmouseproc)：需消息循环、回调超时会被系统静默移除（Win7+/Win10 1709+ 最大 1000ms）；injected 输入说明。
11. Microsoft Learn — [Raw Input Overview](https://learn.microsoft.com/en-us/windows/win32/inputdev/about-raw-input)、[GetAsyncKeyState](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getasynckeystate)、[GetGUIThreadInfo](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getguithreadinfo)、[GetFocus](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getfocus)、[GetForegroundWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getforegroundwindow)、[SetWinEventHook](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwineventhook)：原始输入/按键状态/焦点/前台查询的能力与失败条件。
12. Microsoft Learn — [IUIAutomationInvokePattern::Invoke](https://learn.microsoft.com/en-us/windows/win32/api/uiautomationclient/nf-uiautomationclient-iuiautomationinvokepattern-invoke)、[IUIAutomationValuePattern::SetValue](https://learn.microsoft.com/en-us/windows/win32/api/uiautomationclient/nf-uiautomationclient-iuiautomationvaluepattern-setvalue)、[UI Automation Control Patterns Overview](https://learn.microsoft.com/en-us/dotnet/framework/ui-automation/ui-automation-control-patterns-overview)：Invoke 应尽快返回但取决于实现；SetValue 需 enabled/非只读；provider 语义。
13. Microsoft Learn — [KEYBDINPUT structure](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-keybdinput)：`KEYEVENTF_UNICODE` 合成 `VK_PACKET`（绕过 IME 组合）；`KEYEVENTF_SCANCODE` 等。
14. Microsoft Learn — [ClipCursor](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-clipcursor)：光标是共享资源，限制后必须释放；WINSTA_WRITEATTRIBUTES 权限要求。
15. Microsoft Learn — [High DPI Desktop Application Development on Windows](https://learn.microsoft.com/en-us/windows/win32/hidpi/high-dpi-desktop-application-development-on-windows)：DPI 感知模式、PMv2、每显示器物理像素与系统 DPI 位图拉伸。
16. Microsoft Learn — [Input Method Manager](https://learn.microsoft.com/en-us/windows/win32/intl/input-method-manager)、[Using Input Method Manager](https://learn.microsoft.com/en-us/windows/win32/intl/using-input-method-manager)：IMM/IME 组合消息与 IME-aware 应用。
17. Kubernetes — [Leases](https://kubernetes.io/docs/concepts/architecture/leases/)；etcd — [Lease API](https://etcd.io/docs/v3.5/learning/api/)：时间有限、可续期、过期释放的协调租约概念（工程类比，不是 Windows 原生输入 API）。

> 说明：公开文档用于校准 OS 语义与边界；Windows 上具体的驱动内部实现、当前会话/桌面组合、跨进程 daemon 调度与部分失败路径需在后续实施阶段以真机/探针验证。本报告未执行这些验证，也未把合成输入证据写成真实用户结论。