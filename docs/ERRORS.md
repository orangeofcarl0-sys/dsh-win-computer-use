# ERRORS — 错误码与失败语义

> 目的：把回执里的插件方括号码、驱动码、投递/传输错误、原生 helper 码与 PTC 桥接码统一成一张可查表：`ok`、快照影响、模型下一步、人工处理。
> 读者：使用者、排障者、维护者、PTC/宿主集成者。
> 状态：当前实现（最后核对 2026-12-17；由 `npm run docs:check` 校验方括号码覆盖）。
> 相关：[TROUBLESHOOTING](TROUBLESHOOTING.md) · [TOOLS](TOOLS.md) · [AUTONOMY](AUTONOMY.md) · [PTC](PTC.md) · [BACKGROUND-INPUT](BACKGROUND-INPUT.md) · [WINDOWS](WINDOWS.md) · [RUNTIME-PIPELINE](RUNTIME-PIPELINE.md)。

## 1. 怎么读回执

- 所有工具都返回 `ok` + `result`；`ok:false` 表示拒绝/未送达/失败，不代表宿主层工具调用失败（宿主通常仍把 `{ok:false}` 当作成功 tool result）。
- `ok:true` 不等于动作一定生效：`effect:unverifiable` 是“已送达但未确认”，需要 `screen_observe`/`computer_verify` 复核。
- 方括号码（如 `[snapshot_missing]`）是插件自己生成的拒绝/提示；驱动码（如 `element_not_visible`）通常不带方括号。
- 快照是 **per-Agent 单例**（`RuntimeState` + `AsyncLocalStorage`）：`[snapshot_mismatch]` 只可能来自当前 Agent 的最新全量观察；不同 Agent/子 Agent 互不影响，无上下文时只读 `defaultRuntime`。不要按“全局单例/每窗口一份快照”的旧假设排查。
- 动作回执的可选元数据（`ACTION_META`）会提供 `actionSent`、`dispatchStatus`（`accepted`/`possibly_sent`/`not_sent`）、`retry`（`reobserve`/`retry`/`never`）、`effect`、`delivery`、`foregroundChanged` 等字段；回执文本是模型唯一可靠的状态证据，不要只看 `ok`。

## 2. 插件方括号码

### 2.1 快照、坐标与输入

| 代码 | 层 | `ok` | 快照影响 | 模型下一步 | 人工处理 |
|---|---|---|---|---|---|
| `[snapshot_missing]` | `guard` / `snapshot` | false | 无快照 | 先全量 `screen_observe`；query 不算动作快照 | 确认目标窗口存在 |
| `[snapshot_expired]` | `snapshot` / `human` | false | 清空 | 重新观察 | 长流程可调大 `ttlMs`；不要复用旧编号 |
| `[snapshot_mismatch]` | `snapshot` | false | 不清空 | 用最新观察的 `snapshot_id`；拒绝文本带当前快照 app/title/pid/window_id | 确认是否跨窗口观察过；各 Agent 快照独立 |
| `[snapshot_consumed]` | `freshnessGate` | false | 不清空 | 重新观察，或把 `supersession` 改 `note` | `enforce` 下每动作一观察是预期成本 |
| `[snapshot_stale_tokens]` | `snapshot` | false | 保留但 token 失效 | 重新观察后再用编号；纯坐标动作仍可继续 | 0.23.2 像素预取会替换 index map；0.52+ capture-only 不标 |
| `[index_out_of_range]` | `snapshot` | false | 不清空 | 重新观察取新编号 | 编号来自旧快照/别的窗口 |
| `[index_no_coordinate]` | `human` | false | 不清空 | 该元素没有可用坐标；改用编号动作或重新观察 | 元素缺 token 且缺 frame |
| `[zoom_missing]` | `actions` | false | 不清空 | 先 `screen_zoom`，再用 `from_zoom=true` | zoom 与当前窗口不匹配 |
| `[zoom_stale]` | `actions` | false | 不清空 | 重新 zoom（必须晚于当前观察、同 pid/window） | 观察后 zoom 已过期 |
| `[pointer_capture_missing]` | `actions` | false | 不清空 | 先观察/zoom 建立截图上下文；或改用 element 编号 | 0.52+ 像素动作需要 capture |
| `[private_drag_zoom_unsupported]` | `actions` | false | 不清空 | 用窗口截图坐标重发；不要 modifier+from_zoom | 私有路径不复刻 zoom 映射 |
| `[private_drag_no_frame]` | `actions` | false | 不清空 | 先全量 `screen_observe`（不要 query） | 快照缺 `screenOrigin`/截图尺寸 |
| `[input_unconfirmed]` | `guard` | false | 不清空 | 先回读/修正输入；保存意图被拦 | 回读一致、native/zoom 观察、TTL 10 分钟或 `apply`/stop 解除 |
| `[input_cleanup_suspect]` | `pipeline` / `ptc` | false | 不消费 | 上次输入清理结果未确认（stuck/清理失败/超时/异常）；先检查桌面按键/鼠标/窗口状态，再 `computer_stop` → `computer_resume` 解锁 | 跨 Agent 全局输入安全锁存；只允许观察/验证/状态/stop/resume/apply |
| `[repeat_suppressed]` | `loopGuard` | false | 不消费 | 先观察；确认要再点就换目标、改 modifier 或 `count=2` | 5s 同窗口/同目标/同投递模式等签名 |
| `[stale_element_token]` | `receipt` | false（引擎拒绝） | 清空 | 重新观察，不要重试旧编号 | 驱动 session/token 失效 |
| `[relative_coordinate_invalid]` | `actions`/`ops`/`snapshot` | false | 不消费 | relative 只接受 0–999 整数；与 element/`from_zoom`/`real=true` 互斥 | 坐标参数 |
| `[relative_coordinate_unavailable]` | `snapshot`/`ops` | false | 不消费 | 先全量 `screen_observe` 获取截图尺寸且目标窗口一致，或改用像素坐标 | 快照缺尺寸/跨窗口 |
| `[relative_from_zoom_conflict]` | `actions` | false | 不消费 | `relative` 与 `from_zoom` 二选一 | 坐标空间 |
| `[model_image_unsupported]` | `observe`/`ptc` | false | 不消费 | 当前模型未声明 image；改用 `mode="ax"` 或视觉模型 | route 能力 |
| `[generation_stale]` | `snapshot`/`pipeline`/`cua` | false | 清空 | 会话代次在观察/动作期间变化（stop/resume/apply/重载）；重新 `screen_observe`，不要复用旧快照/迟到回执 | `ACTION_META.actionSent` 可为 `false`（预发未发送）或 `null`（可能已发送）；`staleKind=generation_stale` |
| `[window_changed]` | `refreshSnapshotState`/`readback` | false（复核回执） | 清空 | 动作后复核发现窗口位置/尺寸变化（或窗口身份/标题漂移）；重新观察取新坐标 | `post_observe.status=stale`、`staleKind=window_changed`；动作本身可能已生效，不要重复旧坐标 |
| `[host_window_protected]` | `authorize`/`hostWindow` | false | 不消费 | 目标是可确定的 DSH 宿主自身窗口/进程；换目标窗口；观察/验证/wait/status 仍可用 | 默认 `hostWindowGuard:auto`，`off` 可关闭；不按标题猜测 |
| `[batch_disabled]` | `batch` | false | 不清空 | `computer_batch` 默认关闭；设置 `batchMode:"on"` 重载后再调用 | 零步骤执行/零驱动调用 |
| `[batch_invalid_step]` | `batch` | false | 不清空 | 步骤工具不在白名单/参数未知/snapshot_id 不一致/后置参数无效/元素编号或坐标越界/drag 选项无效/wait 缺 ms；修正步骤或先用 `dry_run:true` 预检 | 内层仍走完整管线；递归/observe/verify/task/stop/resume 被拒 |
| `[visual_enhance_disabled]` | `observe`/`actions`/`ops`/`visual` | false | 不消费 | 显式请求 `ocr`/`annotate`/`verify_region`/`visual_expect`/`computer_popup` 时 `visualEnhance` 为 `off`；设为 `"auto"` 或改用普通观察/验证 | 默认 off 零 PowerShell spawn/零 helper |
| `[pixel_probe_unavailable]` | `visual/pixel` | false（action 基线失败）/字段 `unavailable`（比较阶段） | 不消费 | 区域像素 helper 无法抓取/比较；动作前失败则本次未发送；动作后不可用不改动作回执成功，仅 `pixel_verification.status=unavailable` | 需要 `visualEnhance:"auto"` 与 `verify_region`；`undecidable` 是阈值中间带，也不是成功 |
| `[popup_scan_unavailable]` | `visual/popup` | false | 不清空 | `computer_popup` 弹窗枚举不可用（非 Windows/脚本失败/helper 异常）；先确认 `visualEnhance:"auto"` 与目标 pid | 只读；可用现有 `screen_observe` 观察目标窗口 |
| `[popup_capture_unavailable]` | `visual/popup` | false | 不清空 | 弹窗截图不可用（句柄失效/helper 失败/hwnd 不属于目标 pid 或非可见顶层窗口，后者结构化 `hwnd_not_target`）；重新 `list` 确认 hwnd/pid 后重试一次 | 只读；不点击/不输入 |

### 2.2 策略与审批

| 代码 | 层 | `ok` | 快照影响 | 模型下一步 | 人工处理 |
|---|---|---|---|---|---|
| `[policy_blocked_app]` | `policy` | false | 不消费 | 应用在 `autonomy.blockedApps`；观察仍可用，换应用或改配置 | 确认是否误列 |
| `[policy_sensitive_app]` | `policy` | false | 不消费 | auto/locked 下只读；要操作切 `guarded` 或移出 `sensitiveApps` | 敏感应用清单 |
| `[policy_locked]` | `policy` | false | 不消费 | locked 只允许 `allowedApps`；剪贴板/无法确认应用也被拒 | 白名单模式 |
| `[policy_locked_no_allowlist]` | `policy` | false | 不消费 | locked 需要非空 `allowedApps`；否则观察仍可用、操作全拒绝 | 配置 fail-closed |
| `[policy_not_allowlisted]` | `policy` | false | 不消费 | 应用不在 `allowedApps` 或无法确认目标应用；换应用或改配置 | 白名单模式 |
| `[policy_real_pointer_denied]` | `policy` | false | 不消费 | `realPointer=deny`；改用虚拟悬停/点击 | 共享机器建议 |
| `[policy_system_input_denied]` | `policy` | false | 不消费 | `autonomy.systemInput=deny` 拒绝显式前台/组合键/修饰键/真实指针/私有或锚定输入，或禁止 `deliveryMode=auto` 自动 L2/L3 升级；后台 UIA/PostMessage/B0、只读与窗口激活仍可用 | 调整策略或改用后台/控件路径 |
| `[policy_subagent_system_input]` | `policy` | false | 不消费 | 子 Agent 不能在 `systemInput=ask` 下申请系统输入；交回主 Agent 或改用后台路径 | 委派边界 |
| `[system_input_activation_failed]` | `foreground`/`pipeline` | false | 保留 | 已批准/允许的系统输入动作在严格前置激活目标窗口失败且尚未发送输入（`ACTION_META.code=SYSTEM_INPUT_ACTIVATION_FAILED`，`actionSent:false`，`dispatchStatus:not_sent`，`retry:reobserve`）；先确认目标窗口/前台状态，再重新 `screen_observe` 后重试 | 检查窗口是否存在/可激活 |
| `[policy_subagent_pointer]` | `policy` | false | 不消费 | 子 Agent 不能移动/申请真实指针；交回主 Agent | 委派边界 |
| `[policy_subagent_app]` | `policy` | false | 不消费 | 子 Agent 不能申请敏感应用权限；交回主 Agent | 委派边界 |
| `[policy_delegation_denied]` | `policy`/`task` | false | 不消费 | locked/`delegation=deny`/子 Agent 不能委派；改为内联操作 | 委派预算/策略 |
| `[policy_approval_unavailable]` | `policy` | false | 不消费 | guarded 需要主 Agent + `userQuestions`；缺失/子 Agent 一律拒绝 | 宿主能力 |
| `[policy_approval_denied]` | `policy` | false | 不消费 | 用户本会话已拒绝；不要重复询问 | 用户决定 |
| `[policy_approval_cancelled]` | `policy` | false | 不消费 | 询问被取消；本会话按拒绝处理 | 用户取消 |
| `[policy_approval_timeout]` | `policy` | false | 不消费 | guarded 询问超时（`autonomy.approvalTimeoutMs` 且宿主支持 `timeoutMs`）；不缓存决定、未发送操作；先观察/换方式 | 检查桌面、缩短等待或调整/关闭超时 |

### 2.3 其他插件方括号提示

| 代码 | 含义与下一步 |
|---|---|
| `[native_dialog_unsupported]` | 当前快照来自原生 Win32 对话框（`native-dialog`），只支持 `computer_click(element=编号)` 单次左键；键盘/输入/滚动/坐标/拖拽请重新观察普通窗口或走 UIA 路径 |
| `[invalid_key]` | `computer_key` 的键名不在驱动词表/无歧义别名内（`actionSent:false`/`not_sent`，元数据 `code=INVALID_ARGUMENT`）；改用 `return`/`tab`/`escape`/`space`/`backspace`/`delete`/方向/`pageup`/`pagedown`/`f1-f12`/字母/数字；`enter`→`return`、`esc`→`escape`、`page_up`→`pageup`、`arrowup`→`up`；Windows 上 `delete`/`del` 保持前向删除，不映射为 `backspace` |
| `[click_hold_unavailable]` | 驱动不接受 `hold_ms`（0.52.13 `clickHold=false`）；本次未发送普通点击。去掉 `hold_ms`，或升级到支持显式按住的驱动；PTC 映射为 `CAPABILITY_OPTION_UNAVAILABLE` |
| `[attachments_unavailable]` | PTC 截图需要宿主 attachments 服务；调整组合或改用 `getAccessibilityTree()` |
| `[screenshot_unavailable]` | 驱动没有返回窗口截图；确认窗口可见后重新 `screenshot()` 或观察 |
| `[USER_ACTIVE]` | 默认活动准入（含发送边界 `preSendGuard`）：外部键鼠仍活跃（仅鼠标移动 `passiveMoveOnly` 在 explicit/同窗自动升级下不阻塞且需 90ms 稳定；点击/键盘/未知旧响应按 deliberate，显式/默认最近输入 < 1000ms，同窗自动 L2/L3 升级与 private-drag 长手势 < 1500ms；真实探针默认自适应等待，单次点击/按键安静后在预算内继续，持续输入预算耗尽拒绝；helper `capturedAtUtc` 精确换算 `lastInputAt`，仅可完全证明落入本进程前台/拖拽/B1–B3 自有注入区间 `[start-50, end+5]` 的输入才扣除，长/交叠/歧义窗口 `ownAmbiguous` fail-closed）；发送边界/private-drag midGate 的 120ms 双采样稳定窗口内出现新 deliberate 输入/光标移动/前台变化同样拒绝；或 `inputGapMs>0` 时 `idleMs < gapMs`。本次未发送（`actionSent:false`/`not_sent`/`reobserve`），先停止键鼠/等待并重新观察，不要连续重试 |
| `[FOREGROUND_CONTENDED]` | 自动 L2/L3 升级前检查（租约内复查）：目标不在前台一律 `FOREGROUND_CONTENDED`（不再按 5000ms 空闲抢占用户前台）；目标已在前台但外部活跃（<1500ms）则 `USER_ACTIVE`。为避免抢焦点已让出，未发送。等待空闲或显式 `computer_activate`/`foreground=true` 后再试 |
| `[SECURE_DESKTOP]` | 当前不在 Default 输入桌面（安全桌面/UAC/锁屏）；拒绝自动化真实输入/前台操作 |
| `[ACTIVITY_UNAVAILABLE]` / `[ACTIVITY_IDLE_UNKNOWN]` | 无法读取桌面活动或 `GetLastInputInfo` 空闲值不可信（含 `inputGapGate` 的 helper 不可用/探针失败 fail-closed）；真实输入/前台操作保守拒绝（未发送）。稍后重试并重新观察 |
| `[FOREGROUND_PREEMPTED]` | 发送后抢占（0.87 `foreground_changed` 或代理激活目标被切换）：动作可能已发送但未验证；`actionSent:true`/`possibly_sent`/`reobserve`，未自动重试、未恢复旧前台；先观察，不要重复动作。发送前 `preSendGuard` 因目标不再前台拒绝时回执为 `not_sent`（`actionSent:false`），同样不重试 |
| `[USER_PREEMPTED]` | 外部移窗等用户抢占（如 B3 `window_changed_externally`）：未抢回/未继续、不锁存后续输入；先观察 |
| `[INPUT_LEASE_BUSY]` | 进程内另一真实输入操作仍持有租约且等待超时；本次未发送（`not_sent`），稍后重新观察再试 |
| `[INPUT_LEASE_ABORTED]` | 等待真实输入租约期间发生 stop/resume/apply 代次变化；本次未发送，重新观察后再操作 |
| `[scroll_no_effect]` / `[scroll_partial]` | PTC `scroll` 的 `OPERATION_FAILED` 细分原因（无可见移动 / 部分轴或部分步进）；先观察，不要重复同一滚动 |
| `[<tool-name>]` | `computer_do` 路由成功/失败时加的结果前缀（如 `[computer_click] ...`），不是错误码 |

> 原生菜单/按钮的回执码（如 `no_hmenu`、`native_button_*`）与后台输入的 `background_input_*` 不是方括号码，见 §2.4/§2.5。原生对话框按钮点击超时/非零退出为“结果未知”（`native_dialog_timeout`/`native_dialog_exit_unknown`），不宣称未发送、不清快照；不要重复点击。

### 2.4 实验性后台输入

这些码来自 `lib/backgroundInput.js`/`tools/background-input.ps1`，只在 `backgroundInput`/`syntheticPointer`/`anchoredInput` 启用且目标没有可交互 UIA 元素时出现。全部 `ok:false`、不消费快照、不自动换通道；B1/B2/B3 的完整安全边界见 [BACKGROUND-INPUT](BACKGROUND-INPUT.md)。

| 代码 | 含义 | 模型下一步 |
|---|---|---|
| `background_input_occluded` | 目标点被遮挡/不在目标窗口；未发送 | 先 `computer_activate` 或移开遮挡窗口；不要重复 |
| `background_input_anchor_blocked` | B1 anchor 被 topmost 窗口遮挡；未注入 | 移开遮挡或改用前台 |
| `background_input_uipi` | 完整性/session 不匹配 | 不要绕过 UIPI；改用同 IL 进程/前台 |
| `background_input_secure_desktop` | 非 Default 输入桌面 | 不要自动化 UAC；人工处理 |
| `background_input_clip_cursor` | `ClipCursor` 不允许目标点 | 让目标释放光标裁剪 |
| `background_input_window_not_movable` | 最小化/最大化/全屏/拒绝移动 | 还原窗口或改用 B1/B0 |
| `background_input_window_move_failed` | 移动/对齐失败；窗口已还原 | 先 observe；不要重复 |
| `background_input_cursor_changed` | 操作期间光标被外部移动 | 先 observe；干净桌面再试 |
| `background_input_window_changed_externally` | 操作期间窗口被外部移动；为避免抢回用户窗口，未还原/未继续 | 先 observe；不要重复 |
| `background_input_block_input_denied` | B2 的 `BlockInput` 被当前会话拒绝；未移动光标、未发送；带 `win32_error`/`diagnostics` | 不要重试 B2；改用 `cursor-clip`、B0/B1 或前台 |
| `background_input_desktop_busy` | 静默预检发现光标仍在移动；未发送；带 `drift` | 停止移动鼠标后重试；或改用前台 |
| `background_input_clip_anchor_failed` | `cursor-clip` 的 `ClipCursor` 失败；未移动光标/未发送 | 改用 `cursor` 或前台 |
| `background_input_synthetic_unavailable` | 系统不支持合成触控（`CreateSyntheticPointerDevice` 不可用） | 不要重试 B1 |
| `background_input_injection_failed` | 合成触控/注入失败，结果未知或未完整 | 不要重复；先 observe |
| `background_input_window_not_available` | 目标窗口不可见/最小化或已消失；未发送 | 先 observe/activate |
| `background_input_partial_delivery` | 只投递了部分输入（鼠标 up/按键 up/文本未发完；含 `key_down_uncertain`/`receiver_changed`） | 不要整段重复；先 observe/回读 |
| `background_input_password_denied` | 焦点/目标是密码框 | 由用户本人输入 |
| `background_input_timeout` | helper 超时，结果未知 | 不要重复；先 observe |
| `background_input_helper_exited` | helper 异常退出，结果未知 | 不要重复；先 observe |
| `background_input_bad_response` | helper 返回不可解析/非对象响应，结果未知 | 不要重复；先 observe |
| `background_input_failed` | 其他未发送/失败 | 先 observe；必要时改用 foreground=true |

> B1 遮挡失败关闭；B2 `BlockInput` 失败时不移动光标；B2/B3 还原失败会返回 `ok:true` + `complete:false` + `warning_code`（`cursor_restore_failed`/`window_restore_failed`/`input_unblock_failed`/`clip_restore_failed`），避免重复点击。结构化回执同时带 `cursor_restored`/`window_restored`/`input_blocked_ms`/`clip_anchored`/`clip_restored`/`win32_error`/`diagnostics`。
>
> 清理失败/结果未知（`unreleased=true`、`key_down_uncertain=true`、warning 为 `mouse_up_failed`/`key_up_failed`/`inject_up_failed`/`receiver_changed`/`cursor_restore_failed`/`clip_restore_failed`/`input_unblock_failed`/`window_restore_failed`、`complete=false` 且非 `receiver_destroyed`，或 helper 超时/退出/坏响应）会登记**全局输入安全锁存**（`[input_cleanup_suspect]`），跨 Agent 阻断后续输入直到 `computer_stop` → `computer_resume` 或 apply；`receiver_destroyed=true` 的窗口按下记录按弃置处理，不锁存。

### 2.5 原生菜单与 Button 兜底码

这些码出现在 `computer_menu` 的原生 HMENU 兜底或 `computer_click` 的原生 Button 触发回执里；只在对应配置为 `auto` 且驱动明确拒绝/匹配成功后出现。

| 代码 | 含义 | 模型下一步 |
|---|---|---|
| `no_hmenu` | 目标没有标准 HMENU（MenuStrip/WPF/WinUI） | 不要用坐标点击；先 observe，走 UIA 菜单路径 |
| `path_not_found` | 路径段不存在或不是子菜单 | 先 observe 确认菜单文本；不要模糊匹配 |
| `ambiguous` | 同层多个同名项 | 不猜；改用 UIA/点击具体项 |
| `disabled` | 最终项禁用 | 先处理禁用原因；不要重复 |
| `item_not_command` | 最终项仍是子菜单 | 补全路径到叶子命令 |
| `stale_command` | resolve 与 invoke 之间菜单变化 | 重新 observe；不要重复 |
| `post_message_failed` | `PostMessage(WM_COMMAND)`/`BM_CLICK` 失败 | 先 observe；不要重复 |
| `timeout` | 原生菜单超时；`WM_COMMAND` 可能已发送（resolve 阶段超时则未发送） | 先 observe；不要重复 |
| `bad_command_id` | 内部 commandId 不在 1..65535 | 重新解析菜单路径；不要重发 |
| `pid_missing`/`window_missing`/`bad_path` | 回退参数不足 | 补 pid/window_id/路径 |
| `unavailable`/`failed` | 脚本缺失或执行失败 | 回退 UIA；不要重复 |
| `native_button_owner_disabled` | 主窗口已被模态禁用；未发送 | 先 observe 同 pid 新对话框；不要重复点主窗口按钮 |
| `native_button_latched` | 10s 内同一按钮已触发过；未发送 | 先 observe；不要重复 |
| `native_button_unknown` | helper 超时/异常，BM_CLICK 可能已发送（`warning_code`，`ok:true`/`unverifiable`） | 不要重复；先 observe 是否出现新同 pid 窗口 |
| `no_match`/`ambiguous`/`ambiguous_window` | 未找到/多个标准 Button 匹配 | 回退 driver；不要坐标乱点 |
| `window_not_found`/`pid_mismatch`/`bad_label`/`enum_windows_failed` | 未投递/参数不匹配 | 回退 driver；先 observe |

### 2.6 PTC 桥接码（`ptcBridge:on`）

这些码不是方括号回执，而是 `computer_cua` 抛出的 `PtcError` / facade 的 `CuaError`；`message` 带 `CODE:` 前缀，`details` 保留机器可读字段。完整方法矩阵见 [PTC](PTC.md)。

| 代码 | 含义 | 模型/程序下一步 |
|---|---|---|
| `INVALID_ARGUMENT` | 参数形态/范围无效（未知键、缺少必填、坐标越界、错误相对坐标、`normalized` 与 `relative:true`/`elementId` 冲突或非 0–999 整数、未知 `key`） | 按方法参数表修正；不要重试相同 payload |
| `OBSERVE_REQUIRED` | 没有快照 | 先 `getAccessibilityTree()` |
| `STALE_SNAPSHOT` | 快照过期/被替换/元素不在快照/相对坐标不可用 | 重新观察；不要复用旧元素 ID |
| `SCREENSHOT_REQUIRED` | 需要同窗口截图上下文 | 先 `screenshot()` 或重新观察 |
| `IMAGE_UNSUPPORTED` | 当前模型路由未声明 image | 换视觉模型，或只用 AX/非截图方法 |
| `ATTACHMENTS_UNAVAILABLE` | 组合未挂载 attachments | 调整宿主组合；不要重试 |
| `APP_ACCESS_REQUIRED` | `appHandle` 缺失/格式无效 | 先 `getApp(selector)` |
| `APP_NOT_FOUND` / `APP_AMBIGUOUS` / `APP_LAUNCH_FAILED` | 应用解析/启动失败 | 用 pid/完整路径；先 `findApps` |
| `WINDOW_NOT_FOUND` | 窗口不属于应用或已关闭 | 重新 `getWindows()` |
| `POLICY_DENIED` | autonomy/hostWindowGuard 拒绝（`selectText`/`show`/`scroll`/`paste` 等 direct native 授权携带 `pid/window_id` 并走同一策略；`systemInput=deny/ask`、`policy_system_input_denied`/`policy_subagent_system_input` 与内层策略拒绝经回执映射亦为此码；guarded 审批失败可能带 `POLICY_APPROVAL_DENIED`/`POLICY_APPROVAL_UNAVAILABLE`/`POLICY_APPROVAL_TIMEOUT`） | 换应用/改配置；观察仍可用 |
| `POLICY_APPROVAL_TIMEOUT` | guarded 询问超时（`autonomy.approvalTimeoutMs`；不缓存、未发送） | 先观察/换方式，不要重复同一询问 |
| `SYSTEM_INPUT_ACTIVATION_FAILED` | 系统输入严格前置激活失败且未发送（`details.actionSent:false`、`dispatchStatus:'not_sent'`、`retry:'reobserve'`）；已批准缓存与快照保留 | 确认目标窗口/前台后重新 `getState()` 再试；不要连续重试 |
| `INPUT_CLEANUP_SUSPECT` | 全局输入安全锁存生效（上次 held/清理结果未确认，含 PTC direct native 与经 `computer_cua` 的内层工具） | 检查桌面状态后 `computer_stop` → `computer_resume` 解锁；观察仍可用 |
| `APPROVAL_DENIED` / `APPROVAL_UNAVAILABLE` | 兼容错误形状的审批拒绝/不可用 | 不要重复询问；交回主 Agent |
| `OPERATION_LOCKED` | `computer_stop` 锁存 | 用户明示继续后 `computer_resume` |
| `CAPABILITY_UNAVAILABLE` | 缺口方法/目标能力缺失：`sendKeyEvent`；`performAction` 未映射 action；`scroll` 无可用 UIA ScrollPattern；`selectText` 无 TextPattern/密码元素（`details.code=password_protected`）；`show` 不可用等 | 看 `details.alternatives`/`availableActions`/`details.code`；不要用坐标点击/输入猜 |
| `CAPABILITY_OPTION_UNAVAILABLE` | 选项不支持（middle、holdMs+双击、右键双击、驱动 clickHold=false 的 holdMs、html paste、getState details/maxDepth/includeMenus、不支持修饰键、缺窗口原点、`mouseMove.moveBy` 无原生相对位移能力） | 去掉该选项或用替代路径（`moveBy` 改用绝对坐标或 `normalized:true`） |
| `USER_ACTIVE` | 默认活动准入（含发送前 `preSendGuard`）检测到外部 deliberate 键鼠活跃（仅鼠标移动可放行需稳定；显式/默认 <1000ms，同窗自动升级/长手势 <1500ms；真实探针自适应等待预算耗尽仍活跃；精确 `capturedAtUtc` 归属；歧义 fail-closed；发送边界/长手势 120ms 双采样不稳定同样拒绝）或 `inputGapMs>0` 时 `idleMs < gapMs`；本次未发送 | 先停止键鼠/等待并重新观察；不要连续重试 |
| `FOREGROUND_CONTENDED` | 自动前台升级会让出（目标不在前台一律让出；不按空闲时长抢前台；目标已前台但外部活跃则 `USER_ACTIVE`） | 等待空闲或显式 `computer_activate`/`foreground=true` 后重试 |
| `SECURE_DESKTOP` / `ACTIVITY_UNAVAILABLE` | 非 Default 输入桌面或活动探针不可用/空闲值不可信（含 `inputGapGate` helper 失败 fail-closed）；真实输入保守拒绝 | 回到用户桌面/确认 helper 后重新观察 |
| `FOREGROUND_PREEMPTED` / `USER_PREEMPTED` | 发送后前台/窗口被用户或外部抢占（`details.actionSent:true`/`possibly_sent`）；未自动重试、未抢回；发送前 guard 目标不再前台则为 `not_sent`/`actionSent:false` | 先重新观察确认界面；不要重复动作 |
| `INPUT_LEASE_BUSY` / `INPUT_LEASE_ABORTED` | 真实输入租约等待超时 / 等待期间 stop/resume/apply（后者映射 `OPERATION_LOCKED`）；未发送 | 稍后或重新观察后再试 |
| `DELIVERY_FAILED` / `OPERATION_TIMEOUT` | 输入未送达/结果未知 | 不要重复；先重新观察 |
| `OPERATION_FAILED` | 其他执行失败（含 `scroll_no_effect` 无移动、`scroll_partial` 部分轴/部分步进、`text_not_found`、重复点击抑制回执；`scroll_unverified` 则成功返回但 effect 未证明） | 按 message 与 `details.code`/`details.axisMoved`/`percentBefore/After` 处理 |

滚动的细分原因在 `details.code`：`no_scroll_pattern` / `no_scroll_pattern_in_subtree` / `not_scrollable` / `point_not_in_target` / `no_element`（`CAPABILITY_UNAVAILABLE`）、`scroll_no_effect`/`scroll_partial`（`OPERATION_FAILED`）、`scroll_unverified`（成功返回 `dispatched:true, moved:null, effect:'unverified'`）。

### 2.7 结构化可读码（视觉谓词 / 动作后置 / 弹窗 / 输入校验）

以下不是方括号回执码，而是结果/错误对象中的 `code`/`details.code`/`unknownReason`，用于精确区分 fail-closed 语义：

| 代码 | 来源 | 含义与下一步 |
|---|---|---|
| `INVALID_ARGUMENT` | 输入校验 / PTC / `visual_expect` / `computer_popup` | 参数形态/类型/范围无效（如 `expect`、`visual_expect` 阈值逆序、`verify_region` 区域越界、capture 缺 pid）；修正参数，不派发 |
| `visual_enhance_disabled` | `verify_region`/`visual_expect` 等视觉门禁 | `visualEnhance` 为 `off`；改为 `"auto"` 或走非视觉路径；零 helper spawn |
| `redaction_unavailable` | `visual_expect` OCR 文本谓词 | 无法取得敏感元素矩形/窗口原点做脱敏；结果为 `unavailable`，绝不对原始 OCR 文本匹配；检查元素树/密码扫描/快照窗口 |
| `ocr_truncated` / `ocr_redacted` | `visual_expect` OCR 文本谓词 | OCR 行被截断或命中脱敏行导致无法断言未命中；结果为 `unknown`（`text_absent` 不得判 satisfied）；用更具体文本/窗口或人工确认 |
| `baseline_captured` | `visual_expect region_changed` | 首次抓基线，或旧基线失效（`no_baseline`/`region_mismatch`/跨代/清理）后自动重抓；结果为 `unknown`，下一次验证再比较 |
| `ocr_unavailable` | `visual_expect`/OCR helper | OCR 引擎不可用或返回失败；结果为 `unavailable`，不改用原始像素猜测文本 |
| `hwnd_not_target` | `computer_popup capture` (`tools/popup-scan.ps1`) | hwnd 不存在/不可见/不属于 `TargetPid`/非顶层窗口；不截图、不调用 OCR 与 attachments；重新 `list(pid)` 选目标或改用可寻址窗口 `screen_observe` |
> 相关结构化摘要（`readback`/`post_observe`/`verification`/`pixel_verification`/`batch` 步骤/`trajectory`）只含状态、长度、计数、白名单标量，不含密码、Document 正文、原始 `expect`/`observed` 或 OCR 原始行。

## 3. 驱动码

这些码通常出现在 `result` 文本里，由 `engineRefusal` 分类；是否 `ok:false` 取决于层。

| 代码 | 含义 | 插件处理 | 模型下一步 |
|---|---|---|---|
| `invalid_arguments` | 参数形态不被驱动接受 | 拒绝回执；不重试 | 按工具参数表重发；检查 enum/范围 |
| `unavailable` | 能力/通道不可用 | 拒绝回执 | 换通道（element/坐标/native/vision） |
| `not_supported` | 驱动不支持该操作 | 拒绝回执 | 换工具或降级路径 |
| `screenshot_context_missing` | 像素动作/zoom 前没有截图上下文 | 0.52+ 自动补 capture-only；仍失败则拒绝 | 先观察/zoom；不要重复盲点 |
| `window_target_not_found` | 目标窗口已关闭/不存在 | 拒绝回执 | 重新 `list_windows`/观察；不要用旧 window_id |
| `target_not_found` | 元素/菜单目标不存在 | 拒绝回执 | 重新观察；菜单先打开再调用 |
| `stale_element_token` | 元素 token 失效 | 清空快照（`settleAction`） | 重新观察 |
| `element_not_visible` | 元素不可见/已变化（也可能驱动误报，动作可能已生效） | 拒绝/未确认（`actionSent:null`、`possibly_sent`） | 先 observe/verify；WinUI 改点控件；不要自动重试 |
| `menu_path_unavailable` | 菜单路径走不到 | 失败回执；不回退像素 | 先点菜单栏项，观察弹出菜单再点 |
| `background_uipi_blocked` / `uipi_blocked` / `higher_integrity` / `background_secure_desktop` | UIPI/跨完整性/安全桌面 | `engineRefusal` 拒绝；`deliveryFailure` 归类 `uipi` | 不要绕过 UIPI；同 IL 进程/前台；UAC 交给用户 |

## 4. 投递码

| 代码 | 含义 | `ok` | 快照影响 | 模型下一步 |
|---|---|---|---|---|
| `background_unavailable` | 目标输入栈丢弃后台事件 | false（`deliveryFailure='background'`；`auto` 下先自动前台重试） | 投递失败不消费 | `deliveryMode:auto` 自动前台；或单次 `foreground:true` |
| `foreground_unavailable` | 前台锁/目标未前台 | false（`deliveryFailure='foreground'`） | 不消费 | 自动 L3（`hotkey`/无 pid 除外）；仍失败先让目标前置 |
| `delivery_failed`（顶层硬信号） | 驱动明确报告投递失败 | false | 不消费，另标 suspect（`actionSent:null`、`possibly_sent`） | 先 observe，必要时 foreground 重试一次 |
| `background_delivery_failed`（仅 `escalation.reason` 等建议字段） | 驱动的“建议升级前台”escalation，**不是硬失败** | 仍按 `unverifiable` 成功回执 | 消费 + suspect | 以 `effect`/回读为准；不要因整段 JSON 子串误判 |
| `effect:unverifiable` + `escalation.reason:"delivery_failed",target:"foreground"` | 0.52.13 `press_key` background：已 PostMessage 发送但未确认，escalation 仅是升级建议 | true（`possibly_sent`、`retry:'reobserve'`） | 消费 + suspect | 先 observe；界面已变勿重复，确认未变再考虑 foreground |
| UIPI / 安全桌面（`background_uipi_blocked` 等） | 跨完整性/安全桌面过滤输入 | false（`code:'UIPI_BLOCKED'`、`actionSent:false`、`dispatchStatus:'not_sent'`、`retry:'never'`） | 不消费 | 不要重试后台；同 IL 或交人工处理 |

## 5. 传输层 `DriverCallError.kind`

| kind | 含义 | 上层行为 |
|---|---|---|
| `spawn` | 找不到/无法启动驱动 | 结构化错误 + `CUA_DRIVER_BIN` 指引 |
| `timeout` | 超过 `CUA_CALL_TIMEOUT_MS`（默认 30s） | 结构化超时；不自动重试。click 超时后回执提示“结果未知”：先等待 5–10s，再 observe 确认是否延迟成功；模态期间 UIA 树可能持续 0 元素，不要连续重试/换键/activate，完整操作指引见 [WINDOWS](WINDOWS.md) §6.1；根因见 [EVIDENCE](EVIDENCE.md) §18。type 超时提示可能已部分写入；`text_delivery_stalled`（0.52 读回确认超时但文本可能已写入）回执 `ok:false` 并提示先 `screen_observe` 核对、不要直接重试 |
| `exit` | 非零退出且非 JSON | 原样报错 |
| `structured` | 非零退出/MCP `isError` + JSON 拒绝 | 动作类当回执值；观察类抛错走降级 |
| `nonjson` | 退出 0 但 stdout 非 JSON（或 MCP 握手前非 JSON） | 原样报错 / 初始化失败回退 CLI |
| `contract_mismatch` | CLI/daemon contract 不一致 | 明确要求一起升级并重启 daemon |
| `session_ended` | session 被回收 | `start_session` 自愈一次 |

传输补充：

- 默认 Windows 使用持久 MCP transport（`cua-driver mcp --socket` stdio JSON-RPC）；初始化失败/旧驱动自动回退固定 argv `cua-driver call` 并记忆到进程结束；`CUA_DRIVER_TRANSPORT=cli` 强制 CLI，`CUA_DRIVER_SOCKET` 覆盖管道端点。
- 显式 `stop`/`computer_stop` 停止 MCP transport 时会 reject 所有 pending 请求，错误带 `stopped`，**不触发 CLI 回退**；下一次调用/`computer_resume` 重新握手。MCP 请求超时会 kill/reset 子进程，后续调用重建。
- 版本/status 探测（`--version`/`status`）仍走一次性 CLI 子命令，不影响持久调用面。

## 6. 负向 `effect` / `status`

`engineRefusal` 识别的负向词汇：

| 形态 | 取值/处理 |
|---|---|
| `effect` | `refused`、`rejected`、`suspected_noop`、`failed`、`error`、`denied` |
| `status` | `failed`、`denied`、`refused`、`error` |
| `refusal` | `{code, message}`（`code` 可带拒绝码） |
| 布尔/错误码 | `ok:false`、`success:false`、`supported:false`、`error_code`；以及 `FAILURE_CODES`（`invalid_arguments`、`unavailable`、`not_supported`、`screenshot_context_missing`、`window_target_not_found`、`target_not_found`、`stale_element_token`、`element_not_visible`、`menu_path_unavailable`、UIPI/安全桌面码） |

- `suspected_noop`：终态 `ok:false`，标 suspect，不消费；提示先观察，不立即重放非幂等动作。
- `refused`/`rejected`/`failed`/`error`/`denied`：拒绝/失败；不消费（`suspected_noop` 保持不消费并标 suspect）。
- `element_not_visible` 被视作可能已生效的拒绝形态（`actionSent:null`、`possibly_sent`）；不要仅凭拒绝文本重复点击。
- 未知回执不升级成 `confirmed`；只做保守分类。

## 7. 回执状态矩阵

| 回执形态 | `ok` | 快照标记 | 模型应做什么 |
|---|---|---|---|
| 正常 + `effect:confirmed` | true | `markConsumed` | 继续 |
| `effect:unverifiable` | true | `markConsumed` + `markSuspect` | 先 observe/verify 确认 |
| `effect:unverifiable` + advisory `escalation`（`delivery_failed`→foreground） | true | `markConsumed` + `markSuspect`；`actionSent:true`、`dispatchStatus:'possibly_sent'` | 先 observe；界面已变勿重复，确认未变再考虑 foreground |
| `suspected_noop` | false | `markSuspect`，不消费 | 先 observe，再决定是否重试 |
| 投递失败（`background`/`foreground`/`uipi`/`delivery_failed`） | false | 不消费；`delivery_failed` 另标 suspect | 按码处理；不要重复非幂等动作 |
| 超时（`DriverCallError.kind=timeout`） | false | `markSuspect` + `markConsumed`；`actionSent:true`、`possibly_sent`、`retry:'reobserve'` | 等待 5–10s 后 observe 确认延迟成功；不要连续重试 |
| 引擎拒绝（含 `stale_element_token`） | false | 不消费；`stale_element_token` 清空快照 | 按拒绝原因处理 |
| 密码硬拒 | false | 不消费 | 由用户本人输入密码 |
| 策略拒绝 | false | 不消费；不进重复抑制；不调用驱动 | 按 `[policy_*]` 下一步调整 |

## 8. 生命周期、stop 与 resume

- `computer_stop`（强杀锁存）：重置原生按钮 latch 与策略批准缓存 → 停止 background-input helper（尽力 restore）→ 停止 privateDrag / UIA（scroll/text）/ 密码扫描 sidecar → 经 transport 发 `end_session` → 停止驱动 MCP transport（reject pending，不回退 CLI）→ 清空当前 Agent 快照/输入未确认/`lastClickTarget` → 置 `stopped` 锁存。之后除 `computer_resume` 外全部工具拒绝（观察/动作/应用；`computer_do` 外壳仍可进入以路由 `computer_resume`）。`end_session` 未确认时回执附注记，但锁存仍生效。
- `computer_resume`：经 transport 调 `start_session`（MCP 已停止则重新握手）；驱动拒绝/错误时**保持锁存**并返回失败；成功才解锁、清空快照与输入未确认，并要求重新观察后才能动作。
- 插件 `apply`：`resetSessionForApply` 重置 per-Agent `RuntimeState`（快照/输入门禁/降噪/差分/zoom/loopGuard/委派预算/`lastClickTarget`）、windowMap、光标滑行、background-input、持久 helper（privateDrag/UIA/密码/MCP）与原生按钮/策略缓存；插件卸载通过 `ctx.effect` 调 `disposePluginResources` 尽力恢复 background input 并停止全部持久 helper（0.2.2/测试无 `effect` 时跳过）。
- 进程退出/异常终止时持久 helper 依赖空闲退出（UIA/密码/background/privateDrag）或宿主清理；排障时检查是否有残留 PowerShell/MCP 子进程（见 [TROUBLESHOOTING](TROUBLESHOOTING.md)）。

## 9. 死代码/历史码与人工升级路径

- `sendinput_blocked`：私有拖拽 helper 当前把 SendInput 失败报成 `exception`；回执判断仍兼容旧码，但不要据此作为当前根因。
- `background_delivery_failed` 曾被整段 JSON 子串误判成硬失败（历史 `t14 r1` 误报）；现在只按词边界与顶层硬信号识别 `delivery_failed`，`escalation.reason` 只作升级建议。
- 0.52.13 `press_key` background 的 `escalation.reason:"delivery_failed"` 曾把已送达按键误报成 `DELIVERY_FAILED`；现在按 `possibly_sent` 成功未验证处理（见 [EVIDENCE](EVIDENCE.md) 附录 A（原 CU-COMPARE §4.2））。
- `[snapshot_stale_tokens]` 只与 0.23.2 的像素预取路径有关；0.52+ 的 capture-only 保留 token，不再标记。

人工升级路径：

1. 先看 [TROUBLESHOOTING](TROUBLESHOOTING.md) 的决策树，确认失败阶段。
2. 驱动/传输问题看 [DRIVER-SDK](DRIVER-SDK.md) §5；Windows 前台锁/UIPI 看 [WINDOWS](WINDOWS.md)。
3. 需要原始 JSON：`verboseReceipts: true`；需要完整调用链：开 `trajectoryFile`，用 `node evals/analyze-trajectory.mjs <file>`。
4. 回执与代码不一致时，以代码/测试为准并补 `docs:check`/单测，不要把临时文案当契约。
