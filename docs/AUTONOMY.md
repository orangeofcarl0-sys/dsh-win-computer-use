# AUTONOMY — 自治策略与 auto 语义

> 目的：说明 `autonomy` 契约如何在不改变“用户无感、自动作用、基本安全”的前提下，提供可判定、可审计、可撤销的应用级策略。
> 读者：部署者、集成者、要改 `lib/policy.js` / `lib/authorize.js` / `lib/guard.js` / `lib/task.js` 的维护者。
> 状态：当前实现（最后核对 2026-12-15；PTC 方法状态相关措辞由 `npm run docs:check` 校验）。
> 相关：[CONFIGURATION](CONFIGURATION.md) · [TOOLS](TOOLS.md) · [PTC](PTC.md) · [ERRORS](ERRORS.md) · [SECURITY](SECURITY.md) · [ARCHITECTURE](ARCHITECTURE.md) · [PERMISSIONS](../PERMISSIONS.md)。

> **2026-12-17/18 未发布工作树增量**：新增 `hostWindowGuard:auto|off`（默认 auto；`authorizeAction` 前置检查，覆盖快照动作与 PTC `show/scroll/selectText/paste` 的同一策略入口，PTC 授权携带解析后的 `pid/window_id`），对宿主自身窗口/进程的动作拒绝为 `[host_window_protected]`，观察/验证/等待/状态不受限；显式目标动作（`computer_menu`/`computer_activate`/`computer_hover`）按参数 `window_id`/`pid` 判定，不把无关快照当候选；`computer_hover(real=true)` 仅有屏幕坐标、无目标身份时保持无法判定边界；`computer_batch` 默认 off（`batchMode:on` 才可调用），每步仍完整走 stop/输入锁存、guard、autonomy 策略、重复抑制、快照与回执，策略拒绝即停止；可选视觉增强 `visualEnhance:auto` 默认 off，零 helper spawn，显式 off 请求 `[visual_enhance_disabled]`；`visual_expect`/弹窗 OCR 共用脱敏并 fail-closed，`computer_popup capture` 校验目标 pid/可见顶层窗口且仅返回 OCR 摘要。

## 1. 立场

官方 Computer Use（dsh 内置，来源见 [CU-COMPARE](CU-COMPARE.md#11-官方-computer-use定义与引用)）的授权模型以应用为单位：首次访问应用由用户允许，可选“记住对此应用的选择”持久保存；“允许请求使用系统鼠标和键盘”默认关闭，需要时按会话申请（[官方用户指南](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/guide/computer-use.zh.md)、[子系统文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/computer-use.zh.md)）。本插件保留它的**语义契约**（应用身份、作用域、撤销、审计），但把判定权交给确定性策略引擎：

- **auto（默认）**：零 `userQuestions`；`blockedApps` 拒绝，`sensitiveApps` 只读，子 Agent 默认不能移动真实指针；
- **locked**：只允许 `allowedApps` 内的应用；禁真实指针/委派；`allowedApps` 为空时 fail-closed；
- **guarded（显式 opt-in）**：只对 `sensitiveApps` 操作与真实指针做会话级询问；子 Agent 不能询问。

因此 auto 不是“没有契约”，而是“契约由配置 + 硬边界 + 回执/轨迹审计执行”，不需要逐步请求用户。

> dsh 0.3.0-rc.3+ 的官方自动电脑操作默认开启（上游源码基线，来源见 [CU-COMPARE](CU-COMPARE.md#11-官方-computer-use定义与引用)）；dsh `0.4.0-alpha.1` 起（含 `0.4.0-rc.1`，默认值未变）官方 CU 默认允许请求系统输入、首次会话需审批（可用 `blockSystemInput: true` 降低系统键鼠争用；rc.1 新增 `progressiveDisclosure` 默认 true，经 `computer-use` skill 按需披露完整 API 参考，见 [EVIDENCE §81](EVIDENCE.md)）。与官方 provider 同时启用会共享同一桌面，建议只启用一套（使用本插件时在 profile 的 `cordis.patch.yml` 设置 `ui-cua.enabled: false`）；本插件 `hostWindowGuard` 只保护宿主自身窗口，不约束官方 CU。吸收其分层思想的新 `autonomy.systemInput`（默认 `auto`）见 §5.1。

## 2. 模式

| 模式 | 是否询问用户 | 应用操作 | 真实指针 | 委派 |
|---|---|---|---|---|
| `auto` | 否 | `blockedApps` 拒绝；`sensitiveApps` 只读；`allowedApps` 非空时白名单 | 主 Agent 允许；子 Agent 默认拒绝 | 按 `subagents.delegation` |
| `locked` | 否 | 只允许 `allowedApps`；为空则全部拒绝（观察仍可用） | 一律拒绝 | 一律拒绝 |
| `guarded` | 仅敏感应用/真实指针，每会话一次 | `blockedApps` 拒绝；`sensitiveApps` 询问（子 Agent 直接拒绝） | 主 Agent 询问；子 Agent 拒绝 | 按 `subagents.delegation` |

`locked` 是预设：`normalizeAutonomy` 会强制 `realPointer=deny`、`subagents.realPointer=deny`、`subagents.delegation=deny`，即使用户写了宽松值也会被收紧；`locked` **不**自动强制 `systemInput=deny`（保持既有语义；需要严格无系统输入时显式配置 `locked + systemInput: deny`）。

`autonomy.systemInput`（默认 `auto`）是独立于 `mode` 的系统输入策略层：

- `auto`：保持既有行为。`realPointer` 仍只控制 `hover(real=true)`；`deliveryMode=auto` 仍允许后台不可用时自动 L2/L3 升级；显式 `foreground=true`、组合键/修饰键、私有 SendInput、B1–B3 按既有规则执行。
- `ask`：需要系统输入的动作按会话询问（`userQuestions.ask`），批准按 Agent 隔离并以 `system-input` 为缓存键；子 Agent 拒绝且不能继承批准。批准后仍按 `deliveryMode` 决定后台优先或前台；后台不可用时的隐式升级在真正升级前才询问。
- `deny`：拒绝显式前台、`deliveryMode=foreground`、组合键/修饰键、`hover(real=true)`、私有 SendInput 拖拽、B1–B3 合成/锚定输入；`deliveryMode=auto` 仍允许 L1 后台尝试，但禁止自动 L2/L3 升级。后台 UIA/PostMessage/B0 消息、只读观察/验证与窗口激活/焦点管理（`computer_activate`/`show`/`app_launch(bring_to_front)`）不受限。

## 3. 配置

```yaml
autonomy:
  mode: auto              # auto | locked | guarded
  blockedApps: []         # 永久拒绝操作（观察仍可用）
  sensitiveApps: []       # auto/locked 只读；guarded 首次操作询问
  realPointer: auto       # auto | deny（主 Agent 的真实指针）
  systemInput: auto       # auto | ask | deny（系统键鼠/真实指针/私有与锚定输入；默认 auto）
  subagents:
    realPointer: deny     # deny | inherit（默认 deny）
    delegation: allow     # allow | deny
  approvalTimeoutMs: false # false=关闭；guarded 询问超时（毫秒，需宿主支持 timeoutMs，dsh 0.3.0-rc.3+）
```

- 未配置 `autonomy` 时等价于 `mode:auto`、空名单、`realPointer:auto`、`systemInput:auto`、`subagents.realPointer:deny`、`delegation:allow`、`approvalTimeoutMs:false`。
- `blockedApps` / `sensitiveApps` / `allowedApps` 的匹配支持：应用名精确匹配、`aumid:<bundleId>`、`path:<launchPath>`（大小写不敏感）、以及直接写可执行路径（含分隔符或以 `.exe` 结尾）。
- 应用身份来自快照 `appName`/`bundleId`/`launchPath`；`app_launch` 同时读取 `name`/`bundle_id`/`launch_path`，旧调用方把路径放进 `bundle_id` 时兼容映射为 `launchPath`。
- `allowedApps` 仍是既有白名单；非空时对操作类工具之外，也覆盖 `computer_menu` / `computer_hover` / `computer_activate` / `app_launch`。
- 子 Agent 真实指针默认 deny 是有意的安全收紧；`inherit` 才恢复旧行为。
- `computer_do` 路由外壳本身不套应用规则；被路由的内层工具在各自 `wrap()` 中重新判定，因此 dispatcher 不能绕过策略。

## 4. 规则表

`evaluatePolicy(cfg, { tool, args, snapshot, origin })` 按以下顺序返回首个命中规则；`origin` 只有 `main` 与 `subagent` 两种。

| 顺序 | 规则 | 结果与代码 |
|---:|---|---|
| 1 | `locked` + `computer_task` | 拒绝 `policy_delegation_denied` |
| 2 | `locked` + 剪贴板（`computer_clipboard`） | 拒绝 `policy_locked` |
| 3 | `locked` + 应用动作 + `allowedApps` 为空 | 拒绝 `policy_locked_no_allowlist`（观察仍可用） |
| 4 | `locked` + 应用动作 + 无法确认目标应用 | 拒绝 `policy_locked` |
| 5 | `locked` + 应用动作 + 应用不在 `allowedApps` | 拒绝 `policy_locked` |
| 6 | `blockedApps` 命中 | 拒绝 `policy_blocked_app`（观察仍可用） |
| 7 | `allowedApps` 非空 + 应用动作不在白名单/无法确认 | 拒绝 `policy_not_allowlisted` |
| 8 | `sensitiveApps` 命中 + `guarded` + 子 Agent | 拒绝 `policy_subagent_app`（子 Agent 不能申请敏感应用权限） |
| 9 | `sensitiveApps` 命中 + `guarded` + 主 Agent | 会话级询问 `policy_sensitive_app` |
| 10 | `sensitiveApps` 命中 + `auto`/`locked` | 拒绝 `policy_sensitive_app`（只读） |
| 11 | `computer_hover(real=true)` + 子 Agent + `subagents.realPointer=deny` | 拒绝 `policy_subagent_pointer` |
| 12 | `computer_hover(real=true)` + `realPointer=deny` | 拒绝 `policy_real_pointer_denied` |
| 13 | `computer_hover(real=true)` + `guarded` + 子 Agent | 拒绝 `policy_subagent_pointer` |
| 14 | `computer_hover(real=true)` + `guarded` + 主 Agent | 会话级询问 `policy_real_pointer` |
| 15 | `computer_task` + 子 Agent | 拒绝 `policy_delegation_denied` |
| 16 | `computer_task` + `subagents.delegation=deny` | 拒绝 `policy_delegation_denied` |
| 17 | 其他 | 允许（`default`） |

策略拒绝发生在动作前：**不消费快照、不进入重复抑制、不调用驱动**。`evaluatePolicy` 是纯函数：不读全局快照、不 spawn、不网络、不询问；询问只在 `resolvePolicyDecision` 发生。

`systemInput` 规则（§2）位于应用/真实指针硬拒绝之后、询问与允许之前：`deny` 直接返回 `policy_system_input_denied`（优先于任何询问）；`ask` 在无 `guarded` 真实指针询问覆盖时追加 `policy_system_input` 审批，子 Agent 命中 `policy_subagent_system_input`。`resolvePolicyDecision` 支持一个决策携带多个 `approvals`（如 guarded 敏感应用 + `systemInput=ask`），逐个解析；guarded 的 `policy_real_pointer` 询问已覆盖 `hover(real=true)`，不重复问系统输入。非输入路径（含 `computer_activate`/`show`/`app_launch(bring_to_front)` 与 `computer_getCapabilities` 字段）不受 `systemInput=deny` 拦截。

## 5. 决策顺序

```text
opsGate（computer_stop 锁存；computer_do 外壳自身跳过，由内层工具判定）
  → 未知参数拒绝
  → guard（快照缺失/白名单/密码硬保护/输入未确认保存门禁/极危注记）
  → evaluatePolicy（本文件；computer_do 跳过，内层工具重新判定）
      deny → 直接返回策略拒绝
      ask  → resolvePolicyDecision（仅 guarded；可能询问用户并写会话缓存）
  → checkRepeat（重复点击抑制）
  → 工具实现
  → 合并 guard/policy 注记与回执
```

`guard` 与 `policy` 的职责边界：`guard` 负责快照纪律、`allowedApps` 的既有守卫、元素级密码硬保护、输入未确认保存门禁与极危注记；`policy` 负责 `autonomy` 模式、`blockedApps`/`sensitiveApps`、真实指针与委派。两者都拒绝时，`guard` 先返回。

### 5.1 最小打扰层级（模型决策顺序）

吸收官方 CU 0.4 的分层思想，但保持本插件零审批默认；模型选择投递路径时按以下顺序，越往后扰动越大：

1. **先观察**：`screen_observe` 取当前快照与 `snapshot_id`；无新鲜快照不动作。
2. **优先后台**：元素编号/UIA Invoke、PostMessage/B0 消息与只读验证；不抢焦点、不移动真实指针。
3. **需要时自动升级**：`deliveryMode=auto` 在后台不可用时由插件前台重试（必要时 L3 绕前台锁并恢复原前台）。
4. **最后才显式系统输入**：`foreground=true`、组合键/修饰键、`hover(real=true)`、私有 SendInput 或 B1–B3 锚定/合成输入；仅在后台确认不可用或目标确需真实焦点时使用。

`autonomy.systemInput`（默认 `auto`）可按会话收紧或拒绝第 3–4 级中的系统输入路径；`computer_activate`/`show`/`app_launch(bring_to_front)` 属于窗口激活/焦点管理，不在系统输入策略内。

## 6. guarded 询问

- 仅 `sensitiveApps` 首次操作、真实指针首次移动与 `systemInput=ask` 的系统输入询问；普通应用与默认 `systemInput=auto` 不询问。
- 每次 `apply()` 或 `computer_stop` 会重置批准缓存；缓存按 Agent 用 `WeakMap` 隔离，无 Agent 的嵌入/测试调用使用独立匿名表，不会跨 Agent 继承。
- 会话缓存键：`app:<appName>`、`pointer:real`、`system-input`；允许/拒绝后本会话不再问。用户取消（`ASK_CANCELLED`）会缓存为拒绝并返回 `policy_approval_cancelled`。
- `autonomy.approvalTimeoutMs`（默认 `false`）：为正整数时在 `questions.ask` 中传 `timeoutMs`（仅宿主支持 `timeoutMs` 的 dsh 0.3.0-rc.3+ 生效；默认不传，兼容旧宿主）。宿主以 `ASK_TIMED_OUT` 拒绝时返回 `policy_approval_timeout`，**不写 allow/deny 缓存**、fail-closed、不发送操作。
- 子 Agent 不能询问：敏感应用返回 `policy_subagent_app`，真实指针返回 `policy_subagent_pointer`，系统输入返回 `policy_subagent_system_input`；`resolvePolicyDecision` 还会拒绝 `origin=subagent` 的 ask。
- `ctx.get('userQuestions')` 缺失、无 agent、非超时异常 → fail-closed（`policy_approval_unavailable`）；用户拒绝 → `policy_approval_denied`；超时 → `policy_approval_timeout`。
- **严格前置失败**：已批准/允许的系统输入动作在目标激活明确失败且尚未发送任何输入时，返回 `[system_input_activation_failed]`（`SYSTEM_INPUT_ACTIVATION_FAILED`，`actionSent:false`，`dispatchStatus:'not_sent'`，`retry:'reobserve'`），不发送动作、保留快照与批准缓存；`bring_to_front` 超时仍按既有 `OPERATION_TIMEOUT` 报告。若此前 L1/L2 结果未验证（可能已发送）或已尝试投递，不得标 `not_sent`：保留 `possibly_sent`/`reobserve` 语义。
- **隐式升级门禁**：`deliveryMode=auto` 的 L2/L3 升级前，在升级真正发生那一刻通过单次工具调用的上下文复用同一 `systemInput` 策略与批准缓存；`deny` 禁止升级并返回 `policy_system_input_denied`（L1 后台已试但不可用 → 未发送）；`ask` 按会话询问。策略通过后还必须在真实输入租约内通过默认活动/前台准入（外部键鼠活跃 → `USER_ACTIVE`；目标不在前台时自动升级一律 `FOREGROUND_CONTENDED`，不再按空闲时长抢占用户当前前台窗口，需显式 `computer_activate`/`foreground=true`）；发送前在驱动 transport 队列出队后还有最后一道活动/前台 guard；L1 为 `unverifiable` 时被活动/策略拦截只阻止升级、保留后台未验证回执（`actionSent:true`/`possibly_sent`/`userActive:true`），不冒充 `not_sent`。
- **运行时输入所有权（非授权层）**：默认活动准入（只读 `activity` + 自有注入账本）、前台 CAS 恢复、`foreground_changed` 抢占映射与进程内真实输入租约独立于 `systemInput` 生效；它们只做“用户优先让出/不抢回/同进程不交错”，不是权限审批。`systemInput=deny` 仍不覆盖窗口激活/焦点管理（`computer_activate`/`app_launch(bring_to_front)`/`show`），但真实前台切换默认受活动准入约束（用户活跃时返回 `USER_ACTIVE`，不抢焦点）；`app_launch` 真实驱动路径启动前另做活动准入并持 `app-launch` 租约；活动阈值分级（显式/默认 1000ms、同窗自动/长手势 1500ms）且发送边界/长手势做 120ms 双采样稳定确认；本轮不新增 `focusPolicy` 配置键。
- **全局输入安全锁存**：held-input/清理失败或结果未知（privateDrag 异常/stuck/超时、background-input `unreleased`/清理失败、helper 超时/退出等）会登记进程级锁存；后续产生输入/副作用的工具在 guard/policy/driver 前被拒为 `[input_cleanup_suspect]`（跨 Agent），只允许观察/验证/等待/状态/`computer_stop`/`computer_resume`。`computer_resume` 成功或 `apply` 清除锁存，不自动修复桌面状态。
- 不持久化、不提供“Always allow”；询问选项只有“允许本会话/拒绝”。

## 7. 回执与审计

- 默认允许不加注记，避免污染成功回执；`guard` 的极危/凭据注记与 `policy` 的 `policyNote` 会附在结果文本后。
- 策略拒绝回执以 `[policy_*]` 开头（如 `[policy_blocked_app]`、`[policy_sensitive_app]`），并给出下一步（观察仍可用、如何放行/切换模式）。
- `computer_do({action:'status'})` 显示模式、名单数量、真实指针/`systemInput`/委派设置与 `allowedApps` 数量；若检测到官方 `computerUse` provider（dsh 单槽位，由官方 `@deepseek-ai/dsh-computer-use` 注册；经 `ctx.get('computerUse')?.providerName` 检测，来源见 [CU-COMPARE](CU-COMPARE.md#11-官方-computer-use定义与引用)），附“共享桌面，建议只启用一套”提示、`ui-cua.enabled: false` 关闭指引与 `0.4.0-alpha.1` 起（含 `0.4.0-rc.1`）官方 CU 默认行为边界（默认允许请求系统输入/首次审批、可设 `blockSystemInput: true`、本插件 `hostWindowGuard` 不约束官方 CU；rc.1 另有 `progressiveDisclosure` 默认 true）；存在全局输入安全锁存时另显示锁存来源与 `computer_stop` → `computer_resume` 解锁指引。
- 轨迹开启时，`authorizeAction` 每次策略判定都写 `policy_decision` 事件（`tool`/`decision`/`rule`/`code`/`app`/`origin`）；不新增 tool 事件，`summary.tools` 计数不变。

## 8. 坐标契约（relative）

- `computer_click` / `computer_double_click` / `computer_right_click` / `computer_drag` / `computer_hover(real=false)` 支持 `relative: true`；PTC 的 `mouseMove`/`click`/`drag`/`scroll` 也透传 relative。
- 坐标取 0–999 整数，按当前快照的 `screenshotWidth/Height`（缺失时回退 `screenOrigin.width/height`）换算为窗口截图像素并 clamp。
- `relative` 与 `from_zoom` 互斥；`real=true` 不支持 relative；需要快照带窗口截图尺寸与目标窗口一致。
- 错误码：`[relative_coordinate_invalid]`、`[relative_coordinate_unavailable]`、`[relative_from_zoom_conflict]`。

## 9. 图像契约

`screen_observe(mode="native")` 与 `screen_zoom` 在保存附件前检查当前模型是否声明 `image` 输入；不满足时返回 `[model_image_unsupported]` 并建议 `mode="ax"` 或切换视觉模型。截图仍走 `lib/attach.js` 的 attachments 管线；PTC `screenshot` 同样要求 image 能力与 attachments 服务。

## 10. 限制与不变量

- 应用身份按名称/稳定身份精确匹配，不是防仿冒的强身份；需要更强身份时后续扩展哈希/签名。
- 无快照的 `computer_menu` / `computer_activate` / `computer_hover` 无法套用应用级规则；`allowedApps` 非空时会因无法确认而拒绝，`blockedApps`/`sensitiveApps` 也不会命中未知应用。
- 坐标模式的密码框/敏感输入仍无法在元素级预判；`sensitiveApps` 是应用级兜底，密码硬保护仍是元素级（仅编号模式可预知）。
- `locked` 不改变 `deliveryMode` 的自动前台升级，也不自动强制 `systemInput=deny`；它只拒绝显式应用操作/真实指针/委派。需要同时关闭系统输入时显式配置 `autonomy: {mode: locked, systemInput: deny}`。
- `systemInput` 只管理键鼠输入/真实指针/私有与锚定输入，不管理 `computer_activate`/`show`/`app_launch(bring_to_front)` 的窗口激活与焦点；本轮不新增 `focusPolicy`。
- `systemInput=deny` 对 `deliveryMode=auto` 的后台 L1 只允许尝试不自动升级；B0 消息仍可用，B1–B3 属于系统输入被拒绝。`realPointer=deny` 只保留原有“真实指针悬停”语义，不等同于 `systemInput=deny`。
- 全局输入安全锁存只阻止后续工具调用并要求人工检查，不自动释放系统按键/鼠标/窗口/光标状态，也不替代 OS 或驱动自身清理。
- guarded 只覆盖敏感应用与真实指针，不是“每个应用都问”；默认 auto 仍零提示。
- `computer_task` 的子 Agent 工具集不由本插件限制（宿主 `startActivation` 无 `toolFilter`）；策略只决定是否允许/如何委派。

### 10.1 PTC 对象层

`ptcBridge:on` 时，PTC 程序通过 `computer_cua`/`connectCua` 调用同一批动作；**没有第二套授权**：

- 所有输入动作经现有工具执行，因此 `computer_cua` 进入现有工具的 `guard → evaluatePolicy → checkRepeat`；`computer_do` 不能路由 `computer_cua`。
- `show`、`scroll`、`paste`、`selectText` 是 direct native 动作，在桥接层用同一 `evaluatePolicy` 重新授权：`show` 按 `computer_activate`、`scroll` 按 `computer_scroll`、`paste` 与 `selectText` 按 `computer_key`（`paste` 在写剪贴板前授权；`selectText` 在调用 helper 前授权，策略拒绝不产生选区副作用）。`selectText` 还拒绝 `is_password` 元素/密码候选控件（`details.code=password_protected`）；此时返回 `CAPABILITY_UNAVAILABLE`，helper 侧跳过 `UIA IsPassword` 候选。
- `blockedApps` 观察允许、动作拒绝；`sensitiveApps` 在 auto 下只读；`locked` 只允许 `allowedApps`；`computer_stop` 锁存对 `computer_cua` 同样生效（`OPERATION_LOCKED`）。
- 子 Agent 默认不能移动真实指针；`useSystemPointer`（以及 `mouseMove.useSystemInput`）映射到 `computer_hover(real=true)`，其余动作的 `useSystemInput` 映射前台投递，均受 `autonomy.systemInput` 策略约束与真实输入租约/活动准入约束（同进程多 Agent 的前台流程串行，不互相插入 bring→动作→恢复）；缺少窗口原点时得到缺口诊断；此时返回 `CAPABILITY_UNAVAILABLE`。`paste` 的 clipboard_write→沉降→Ctrl+V 在同一真实输入租约内原子完成；`pressKey` 组合键同样继承系统输入策略；`show`/`scroll`（UIA ScrollPattern）/`selectText`（UIA TextPattern）属于窗口管理/只读 UIA 路径，不因 `systemInput=deny` 被拒。
- `getCapabilities` 新增 `systemInputMode`（`foreground`/`approval`/`disabled`）与 `systemInputPolicy`（`auto`/`ask`/`deny`），`systemInput`/`systemPointer` 反映当前策略；`normalized:true` 是 `relative:true` 的官方风格别名（与 `relative:true`/`elementId` 互斥，0–999 整数）；`mouseMove({moveBy:true})` 返回 `CAPABILITY_OPTION_UNAVAILABLE` 与替代路径；不近似实现。
- PTC 内层工具与 direct native 的全局输入锁存统一映射为 `INPUT_CLEANUP_SUSPECT`（不再落成 `OPERATION_LOCKED`/`OPERATION_FAILED`）。
- `performAction` 仅支持 Invoke 与 ValuePattern.SetValue；`selectText`/`paste` 已落地（见 [PTC](PTC.md)）；`sendKeyEvent` 不近似，返回 `CAPABILITY_UNAVAILABLE`。替代路径是 `pressKey()`。
- 策略引擎仍是纯函数；PTC 的 native 动作授权只经 `authorizeAction` 记录决策与询问。

## 11. 示例

```yaml
# 个人默认：零提示；只禁止密码管理器/银行应用
autonomy:
  mode: auto
  blockedApps: [KeePassXC, 'Bank of America']

# 共享机器：敏感应用与真实指针逐次询问
autonomy:
  mode: guarded
  sensitiveApps: [KeePassXC, Terminal]
  realPointer: auto
  subagents:
    realPointer: deny

# Kiosk：只允许 Calculator/Notepad，禁真实指针/委派
autonomy:
  mode: locked
allowedApps: [Calculator, Notepad]
```

## 12. 验证

| 层 | 证据 |
|---|---|
| 离线策略 | `tests/policy.test.mjs`：auto/locked/guarded 矩阵、`policy_subagent_app`、guarded 缓存按 Agent 隔离、子 Agent、委派预算、相对坐标、图像预检、`systemInput` auto/ask/deny 矩阵与组合审批、B1–B3 分类、升级策略 |
| 端到端系统输入 | `tests/system-input.test.mjs`：真实 pipeline/cuaDeliver/foreground 接线；deny 显式/组合键/修饰键/真实指针/私有拖拽零派发；auto 升级拒绝、unverified 保留 `possibly_sent`、ask 缓存/拒绝/子 Agent；严格前置失败 `SYSTEM_INPUT_ACTIVATION_FAILED` 与快照/批准缓存保留；`config.plumbing` 动态哨兵；`ptc.test` deny/ask 继承与 `INPUT_CLEANUP_SUSPECT` 映射；输入所有权默认活动准入/精确 `capturedAtUtc` 归属/阈值分级/120ms 双采样/`preSendGuard`/前台 CAS/抢占/进程内租约（`delivery.foreground.mjs` F22–F42 与 F23b 精确/歧义/外部输入断言、`background-input.test.mjs` I5c/I5d、`driver.transport.mjs` T13/T16c MCP 队列 guard 断言；独立 `tests/input-ownership.selftest.mjs` **13 项** PASS，不计入 npm test 计数） |
| 离线 PTC 策略 | `tests/ptc.test.mjs`：`launchApp` 的 blockedApps（name/path:/aumid:）、show/scroll/selectText 的 `POLICY_DENIED`、sensitiveApps auto/guarded fail-closed、locked/allowedApps、selectText 策略审计与密码保护、hostWindowGuard 对 show/scroll/selectText/paste 的拒绝（携带 pid/window_id、零 native/剪贴板副作用）、`computer_cua` 继承 stop/guard/policy |
| 机器检查 | `npm run check`（含 `docs:check` 校验配置键、错误码、链接与计数）；离线基线 42 套 / 1537 项（2026-12-29 输入所有权 Phase 1a/2 扩展 +25；2026-12-28 含 fastMode contracts +5 为 1512；2026-12-24 为 1507；历史 2026-12-18 为 1440） |
| 真机基线 | `node verify-runtime.mjs` 18/18；`node tests/live-action.e2e.mjs 3` 33/33；安全探针 `node evals/probe-safety-runtime.mjs` 13/13（密码检测、拒绝、stop/resume）；`release-live` 85/85（2026-12-29 输入所有权根治第二批后，EVIDENCE §119）；`probe-external-input --rounds 1` 22 PASS / 2 ENV / 0 FAIL；`probe-private-drag` 4/4 PASS（含阈值/双采样/helper gate/不恢复） |
| 历史/专项 | 安全与自治相关真机记录见 [EVIDENCE](EVIDENCE.md) §47；当前矩阵见 [VERIFICATION](../VERIFICATION.md) |
