# IMPROVEMENT-PLAN — 官方 CU 0.4 吸收与后续改进计划

> 目的：把 `dsh 0.4.0-alpha.1` 官方 Computer Use 更新后的影响分析、三个已拍板设计点与分层改进计划固化为可追溯文档；**未实施项不代表当前实现**，实施完成后再同步当前参考文档与逐轮证据。
> 读者：维护者、安全/策略审查者、评测者、发布决策者。
> 状态：**阶段 1–4 已实施（2026-12-24）**；阶段 5 仍待凭据/评估条件。当前基线：25 工具、38 个顶层配置键（嵌套 `autonomy.systemInput` 不增顶层键）、离线 42 套 / 1507 项、语法 123/123、pack 129 文件、`release-live` 81/81、CLI `verify-runtime` 18/18、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13 / task 6/6、外部输入干扰探针 3 轮 63 PASS / 0 FAIL（合成输入，仅评测用）；宿主迁移见 [docs/EVIDENCE.md](docs/EVIDENCE.md) §77，实施见 §78。
>
> **实施记录（2026-12-24，EVIDENCE §78）**：
> - 阶段 1（P2-C）：`lib/tool-defs/meta.js` provider 提示补充 alpha 默认/`blockSystemInput: true`/`hostWindowGuard` 边界与短版干扰层级；`docs/AUTONOMY.md` §5.1、`docs/DESIGN-PRINCIPLES.md` §7.1 增加最小打扰决策顺序。
> - 阶段 2（P1-B）：新增 `evals/lib/external-input.mjs` + `evals/probe-external-input.mjs`；3 轮 63 项全过（inputGap/observe 不计 idle、B0–B3 desktop_busy/还原字段、foreground 恢复与严格失败、多实例/stop/全局锁存）；报告写 `%TEMP%`，自有 fixture 精确 HWND/PID 清理；合成输入不作为真实用户证据。
> - 阶段 3（P1-A）：新增 `lib/systemInput.js` + `lib/keyChord.js`；`autonomy.systemInput: auto/ask/deny` 默认 auto、`locked` 不自动 deny；显式与隐式系统输入策略、组合审批、子 Agent 拒绝、`deliveryMode=auto` 升级前门禁；严格前置激活失败 `SYSTEM_INPUT_ACTIVATION_FAILED`/`not_sent`/`reobserve` 且保留快照与批准缓存，已尝试/未验证路径不误标；测试：`system-input.test.mjs` 23、policy +15、config +3、ptc +6、docs/ERRORS/CONFIGURATION/AUTONOMY/SECURITY/BACKGROUND-INPUT/TOOLS 同步。
> - 阶段 4（P2-A/P2-B）：PTC `normalized:true` 别名（映射 `relative:true`、`normalized:false` 像素、与 `relative:true`/`elementId` 互斥、0–999 整数）、`moveBy` 返回 `CAPABILITY_OPTION_UNAVAILABLE`；键名规范化（enter→return/esc→escape/page_up→pageup/arrowup→up/del→delete；delete 不映射 backspace；未知键 `[invalid_key]`/`INVALID_ARGUMENT`）；ptc +13、key.xaml +4、facade.d.ts/PTC/TOOLS 同步；内层 `INPUT_CLEANUP_SUSPECT` PTC 映射修复。
> - 阶段 5（P2-D/P3）：**未实施/未验证**——未在 alpha.1 重跑真实模型对比/L1/L2（无新结果，不冒充通过），`agent/paused` 保持现状。
> 相关：[DESIGN-PRINCIPLES](docs/DESIGN-PRINCIPLES.md) · [AUTONOMY](docs/AUTONOMY.md) · [CONFIGURATION](docs/CONFIGURATION.md) · [PTC](docs/PTC.md) · [TOOLS](docs/TOOLS.md) · [ERRORS](docs/ERRORS.md) · [SECURITY](docs/SECURITY.md) · [TESTING](docs/TESTING.md) · [CU-COMPARE](docs/CU-COMPARE.md) · [EVIDENCE](docs/EVIDENCE.md) · [ROADMAP](ROADMAP.md) · [evals/README](evals/README.md)。

## 1. 基线、已完成项与剩余缺口

### 1.1 已完成（2026-12-24，EVIDENCE §77）

| 项 | 状态 | 说明 |
|---|---|---|
| `dsh 0.4.0-alpha.1` 宿主迁移 | ✅ 已完成 | `engines.dsh`、`dsh.compatibility.dsh`、`dsh-tools` peer 扩为 `>=0.2.2-rc.1 <0.4.0-0 \|\| >=0.4.0-alpha.1 <0.5.0-0`；devDependencies 同步 `@deepseek-ai/dsh-tools 0.4.0-alpha.1` / `schemastery 3.20.2-alpha.3`；lockfile 20 包 |
| `computer_task` | ✅ 已完成 | 保留旧宿主 `result.structured` 路径；alpha 从 `SubagentResult.output` 解析完整/围栏 JSON 并标注“未经宿主 schema 校验”；新增 `tests/task.tool.mjs` T11 3 项与真实宿主 `--mode task` 6/6 |
| 官方 Cu 对比探针协议迁移 | ✅ 已完成 | `evals/probe-cu-compare.mjs` official 臂 `click`/`scroll`/`drag` 改用 `normalized:true`；official 臂 `coordinate_click`/`scroll`/`drag` 各 1 轮协议冒烟通过；插件自身 `relative:true` 工具协议保持不变 |
| 宿主链路验证 | ✅ 已完成 | 临时隔离 `DSH_HOME`/profile 的 restart/fork/ptc/rc3/task 探针全部通过；Web/Qt/滚动/展开/`Session.toolHistory()`/PTC 下一步 SDK 均覆盖 |
| 文档与证据 | ✅ 已完成 | 当前参考文档同步到 `0.4.0-alpha.1` 基线；`docs/EVIDENCE.md` 新增 §77；rc.3/rc.5 记录保留为历史 |

### 1.2 仍待实施

| 缺口 | 现状 | 目标 |
|---|---|---|
| 统一系统输入策略 | `autonomy.realPointer=deny` 仅拦截 `computer_hover(real=true)`；`foreground=true`、组合键、修饰键、自动 L2/L3 升级、`privateDrag`、B2/B3 等没有统一策略开关 | 增加嵌套 `autonomy.systemInput: auto/ask/deny`，默认 `auto` 保持现状 |
| 审批通过但激活失败的语义 | `lib/foreground.js` 的 `preflight` 是“尽力前置后尝试动作”，`bring_to_front` 失败仍可能继续调用动作；没有“已批准但本次未发送”的专用结构化结果 | 严格前置在动作前失败时返回专用错误，`actionSent:false`/`not_sent`，保留快照与批准缓存 |
| 外部输入干扰评测 | 仅 `evals/probe-cu-compare.mjs` 的 `input_gap` 使用 `injectHarmlessInput()`；`release-live`/safety/backgroundInput 无系统化外部键鼠干扰覆盖 | 新增独立 eval probe，覆盖 `inputGap`、B0–B3、前台恢复、多实例隔离 |
| PTC 对象层兼容 | `lib/ptc/facade.js`/`protocol.js` 只识别插件自身 `relative`，没有官方风格的 `normalized` 别名；`moveBy` 无支持 | 对象层增加 `normalized` 别名映射；`moveBy` 明确诊断不可用，不伪造 |
| 按键名规范化 | `lib/actions.js` 仅小写化、拆分修饰键；无统一别名表；`win` 已 fail-closed | 验证驱动键名后增加共享 Windows 键名规范化；不照搬 macOS `Delete` 映射 |
| 官方 provider 冲突提示/模型引导 | status 提示只说“官方自动电脑操作默认开启，建议只启用一套”；无 alpha 系统输入默认值补充；模型引导分散 | 补充 alpha 默认与 `blockSystemInput:true` 提示；压缩短版“四级干扰”决策顺序 |
| 模型对比事件口径回归 | `probe-cu-compare-model.mjs` 未在 alpha 上重跑；`cua/operation-submit` 不再含隐式 `activate`，官方系统输入默认与审批语义变化 | 有模型凭据时回归；更新 `CU-COMPARE` 方法与数据 |
| `agent/paused` 状态感知 | 无监听；无官方动画 UI | 可选、低优先级；仅考虑 status/trajectory 诊断，不引入官方动画包 |

## 2. 影响判断与吸收边界

### 2.1 官方 CU 0.4.0-alpha.1 的实际影响

1. **官方 CU API 不直接破坏本插件运行时**：插件消费 `cua-driver`，不 import 官方 `dsh-cua*` 包，不注册 `computerUse` 槽位；官方 `relative:true` → `normalized:true`、`mouseMove(...,{moveBy:true})`、系统输入默认开启/审批、`simulateUserInput`、animations 暂停态、MCP 严格 elicitation、Windows/macOS helper 重建，均不改变本插件工具 schema 或默认执行路径。
2. **真正影响集中在三处**：①官方对比探针（已迁移 `normalized`，模型 L2 尚未重跑）；②同一桌面同时启用两套实现时的系统输入/焦点争用（官方 alpha 默认允许请求系统键鼠，但首次需审批）；③未来若想与官方 `cua` 脚本对象层兼容，`normalized`/`moveBy` 命名与语义差异。
3. **宿主迁移成本已在上一轮关闭**：Cordis 4.2.2-alpha.3 的服务键/事件选项、subagent `outputSchema`/`structured` 移除、Agent `agentCarrier`/`parentAgentOptionsForDelegation` 移除、工具注册/PTC 注册表、workspace/Session 重构均已通过真实宿主探针核对；本计划不再重复“未来升级 0.4 必改”的旧假设。
4. **安全边界不能混淆**：本插件 `hostWindowGuard`、密码硬拒绝、`autonomy`、`computer_stop` 锁存、快照 TTL 与官方权限/同意链是两套体系；本插件无法约束官方 CU 行为。两套并存时，“只启用一套”仍是最可靠的边界。

### 2.2 应该吸收的原则

- **保持零审批默认**：吸收系统输入“分层可配置”思想，但不把默认 `auto` 改成审批/阻断。
- **授权成功 ≠ 发送成功**：吸收官方把审批通过与实际输入派发分开的语义；所有“已批准但未发送”的路径都要有精确 `actionSent`/`dispatchStatus`/`retry` 和可执行提示。
- **旧参数兼容模式**：旧值兼容、旧语义明确报错、互斥校验、边界层转换，不把迁移成本推给模型；本插件公开工具名/参数 schema 不因官方改名而破坏。
- **测试专用干扰器**：借鉴 `simulateUserInput` 的评测设计（独立进程、外部输入归因、idle 计时重置、报告标注模拟），只落在 `evals/`，不增加产品配置。
- **最小打扰层级**：把已有 `deliveryMode=auto`（后台→前台）与 `foreground`/真实指针/系统输入整理成简洁决策顺序，放进现有文档/状态提示，不照搬 18k 字符 skill。
- **稳定错误码**：新错误进入 PTC/回执映射，不落到泛化 `OPERATION_FAILED`；区分“未发送”“可能已发送”“未验证”。

### 2.3 明确不照搬

| 官方做法 | 不照搬的原因 |
|---|---|
| 系统输入默认开启 + 强制首次审批 | 与本插件“无感自治/零审批”定位冲突；应作为显式可选策略，默认 `auto` 不变 |
| 将 `relative` 改名为 `normalized` | 破坏 25 工具 schema、PTC facade、文档与 prompt-cache 稳定性；只在对象层做兼容别名 |
| `moveBy` 无需截图/观察 | 违反“无新鲜快照/明确目标不动作”核心不变量；当前 `cua-driver` 亦无对应原生能力 |
| macOS `KeyChord` 的 `Delete`→`Backspace` 映射 | Windows 语义不同：`Delete/Del` 是前向删除，`Backspace` 是退格；不能照搬 |
| 16:9 预览/启停设置/动画边框 | 属于官方 Client UI/动画包能力；本插件为纯 Windows 工具面插件，不扩张 UI 范围 |
| MCP form elicitation 检查 | 本插件是 `cua-driver` MCP 客户端，不是对外 MCP server，当前不适用 |
| 18k 字符官方 skill | token 成本高，与本插件紧凑工具描述和缓存优化冲突 |

## 3. 已拍板设计点（2026-12-24）

### 3.1 决策一：采用嵌套 `autonomy.systemInput`

**决定**：新增嵌套配置，不新增顶层配置键、不改变 25 工具面、不改变默认行为：

```js
autonomy.systemInput: 'auto' | 'ask' | 'deny'  // 默认 'auto'
```

- **`auto`（默认）**：保持当前行为。`realPointer` 继续只控制 `computer_hover(real=true)`；`deliveryMode=auto` 继续允许后台不可用时升级 L2/L3；显式 `foreground=true`、组合键、修饰键等按既有规则执行。
- **`ask`**：对需要系统输入/前台投递的动作按会话询问，复用 `userQuestions.ask` 与 `autonomy.approvalTimeoutMs`；按 Agent 隔离、子 Agent 拒绝且不能继承批准；拒绝/超时/取消 fail-closed 不缓存。批准后仍按 `deliveryMode` 决定是否走前台或后台优先。
- **`deny`**：拒绝所有系统输入/真实指针路径，包括：
  - 显式 `foreground=true`（click 家族、type、set_value、key、scroll、drag 等）及配置 `deliveryMode=foreground`；
  - 组合键/修饰键强制前台路径（`computer_key` 带修饰键、click/drag 的 `modifier` 等）；
  - `computer_hover(real=true)` 与 PTC `mouseMove(useSystemPointer/useSystemInput)`；
  - `privateDrag` 私有 SendInput 路径、`backgroundInput` B2/B3 锚定输入（是否含 B1 以实施时对系统输入的实际使用核定并补测试）；
  - `deliveryMode=auto` 的隐式 L2/L3 升级：普通后台动作仍允许以 L1 执行，但禁止自动升级；`deliveryMode=foreground` 直接拒绝而非静默降级，避免模型误以为已前台执行。
- **`realPointer` 关系**：`realPointer:deny` 保留原语义（仅真实指针悬停）；`systemInput:deny` 覆盖所有系统输入并包含 `hover(real=true)`；`locked` 不自动强制 `systemInput:deny`（不改变既有 locked 语义），文档建议需要严格无系统输入时显式配置 `locked + systemInput:deny`。
- **不新增顶层配置键**：`tests/docs.facts.json` 的 `configKeys` 仍为 38；后续实施时只需在 `docs/CONFIGURATION.md` 的 `autonomy` 子节记录嵌套字段。

**动作分类草案**：

| 路径 | 是否属于系统输入 | `auto` | `ask` | `deny` |
|---|---|---|---|---|
| 后台 UIA Invoke / PostMessage / B0 消息 | 否 | 允许 | 允许 | 允许 |
| `screen_observe`/`shadow`/`verify` 等只读 | 否 | 允许 | 允许 | 允许 |
| 显式 `foreground=true`、`deliveryMode=foreground` | 是 | 按既有规则 | 询问 | 拒绝 |
| 组合键/修饰键前台（hotkey、modifier click/drag） | 是 | 按既有规则 | 询问 | 拒绝 |
| `hover(real=true)` / PTC `useSystemPointer`/`useSystemInput` | 是 | 由 `realPointer` 控制 | 询问 | 拒绝 |
| `deliveryMode=auto` 的 L2/L3 升级 | 是（条件触发） | 允许 | 询问/按策略 | 禁止升级，仅后台 |
| `privateDrag` SendInput、B2/B3 锚定输入 | 是 | 按既有配置（默认 off） | 询问 | 拒绝 |
| `computer_activate` / `show` / `app_launch(bring_to_front)` | 否（窗口管理/焦点） | 允许 | 允许 | 允许（见 3.2） |

### 3.2 决策二：系统输入策略与窗口激活/焦点分离

**决定**：`autonomy.systemInput` 只管理“键鼠输入/真实指针/私有输入投递”，不管理 `computer_activate`、`show()`、`app_launch` 的 `bring_to_front` 等窗口管理/焦点动作。

- 原因：`deny` 应阻止键鼠输入干扰，但不能误伤“把已授权窗口恢复到可见/激活以继续后台流程”的窗口管理能力；现有 `computer_activate`/`show` 仍受 `hostWindowGuard`、`blockedApps`/`allowedApps`/`locked` 等应用策略约束。
- 不在本轮新增 `focusPolicy`；如未来确需“禁止抢焦点”，作为独立配置与独立审批/测试设计，不与系统输入策略混用。
- 文档/status 必须明确区分：`realPointer`（真实指针悬停）、`systemInput`（前台/系统键鼠/锚定输入）、窗口激活（focus/activate）三类语义。

### 3.3 决策三：PTC 对象层先做 `normalized` 别名，`moveBy` 仅诊断

**决定**：

- **现在做**：`lib/ptc/facade.js` 对象层与 `lib/ptc/protocol.js`/`tool-interact.js` 接受官方风格 `normalized:boolean`：
  - `normalized:true` 映射为插件内部 `relative:true`（0–999 窗口千分比）；
  - `normalized:false`/省略等于像素坐标；
  - `normalized` 与 `relative:true` 同时出现 → 明确 `INVALID_ARGUMENT`；
  - `normalized` 与 `elementId` 互斥；
  - 校验坐标 0–999 整数与边界；
  - **不改本插件公开工具 schema/参数名**，不把 `computer_click(relative:...)` 改名为 `normalized`。
- **`moveBy` 暂不支持**：对象层遇到 `moveBy:true` 返回 `CAPABILITY_OPTION_UNAVAILABLE`/`CAPABILITY_UNAVAILABLE`，给出原因与替代路径（先观察后用绝对坐标或 `normalized` 坐标），**不得用 `move_cursor`/绝对坐标近似**。只有确认 `cua-driver` 原生支持相对位移/鼠标捕获语义后，才评估在 `computer_hover`/`computer_drag` 扩展参数（且仍要求新鲜快照或显式目标窗口，不新增工具）。

## 4. 工作包详细计划

### 4.1 P1-A：系统输入策略与严格失败语义

**状态**：✅ 已实施（2026-12-24；EVIDENCE §78）。

**涉及模块**：

- `lib/config.js`：`autonomy` schema 增加 `systemInput`，`normalizeAutonomy` 归一化；默认 `'auto'`。
- `lib/policy.js`（或新 `lib/systemInput.js`）：纯函数分类 `classifySystemInput(tool, args, cfg)`，合并 `evaluatePolicy`/`describePolicy`；避免在多个工具里重复判断组合键/修饰键。
- 共享按键解析：将 `computer_key` 现有解析抽成可复用模块（如 `lib/keyChord.js`），供 `actions.js` 与策略层共同识别“是否为组合键/修饰键”。
- `lib/actions.js`、`lib/cua.js`、`lib/foreground.js`、`lib/pipeline.js`：
  - 策略拒绝在派发前 fail-closed；`systemInput:deny` 时禁止 L2/L3 升级（`cuaDeliver` 接受策略上限/`allowSystemInput`/`allowEscalation`，不能只改初始 `deliveryMode`）；
  - 严格前置：审批/许可通过后，若目标激活失败且**尚未发送任何输入**，不发动作并返回专用错误；
  - `actionSent`/`dispatchStatus`/`retry` 精确：纯前置失败 `not_sent`；已执行过 L1 或已进入系统队列的路径不得标记 `not_sent`（保持 `possibly_sent`/`null` 的真实语义）。
- `lib/ptc/tool-interact.js`/`protocol.js`：`useSystemInput`/`useSystemPointer`、`pressKey` 组合键、`click/drag` 修饰键等经统一策略；PTC 错误映射稳定。
- `lib/tool-defs/meta.js`：`status`/`describePolicy` 展示当前策略摘要。

**错误码草案**（实施时加入 `docs/ERRORS.md` 与 PTC 映射）：

| 场景 | code | `actionSent` / `dispatchStatus` | 行为 |
|---|---|---|---|
| `systemInput=deny` 或 `ask` 拒绝/超时 | `policy_system_input_denied` / 既有 `policy_approval_*` | `false` / `not_sent` | 零派发；不清快照；可继续后台路径 |
| 已批准/允许，但严格前置激活失败、尚未发输入 | `system_input_activation_failed` | `false` / `not_sent` | 不发输入；保留快照与批准缓存；`retry:'reobserve'`；提示先确认窗口状态 |
| 已有 L1 尝试/输入进入系统队列后，L2/L3 激活失败 | 保留既有 `foreground_unavailable`/投递失败语义 | `true`/`null` / `possibly_sent` | 如实报告不确定，不冒充 `not_sent`；不重复自动重试 |
| `moveBy` 不支持（PTC 对象层） | `CAPABILITY_OPTION_UNAVAILABLE` | — | 诊断替代路径，零派发 |

**测试清单**：

- `tests/policy.test.mjs`：`auto/ask/deny` × 显式 foreground/combo/modifier/hover real/auto escalation/privateDrag/B2/B3/PTC；`ask` 缓存、超时、取消、子 Agent 拒绝；`deny` 后台仍可用；`locked` 语义不回归。
- `tests/action-bounds.mjs` / `tests/contracts.test.mjs` / `tests/tools.smoke.mjs`：拒绝路径零派发、快照保留、`actionSent:false`/`not_sent`；严格前置失败不消费快照/不重复发送。
- `tests/config.plumbing.mjs`：默认 `systemInput:'auto'` 与非法值拒绝；嵌套字段不改变顶层键数。
- `tests/ptc.test.mjs`：`computer_cua` 的 `useSystemInput`/`useSystemPointer`、组合键与修饰键走同一策略；错误映射。
- 真机/宿主：`release-live` 81 项、CLI `verify-runtime` 18 项与 host 探针回归；新增场景进入 `probe-external-input`（见 4.2）。

**验收标准**：

- 默认配置下现有所有行为与测试结果不变（离线 1443+、`release-live` 81/81、CLI 18/18、host 探针通过）。
- `ask` 批准后严格激活失败可重复观察但不重复发送，快照和批准缓存均保留；`deny` 下所有系统输入入口零派发且后台路径保持可用。
- 任何失败路径的 `actionSent`/`dispatchStatus`/`retry` 与实际副作用一致，不把已发送/可能已发送错误标成 `not_sent`。

### 4.2 P1-B：测试专用外部输入干扰评测

**状态**：✅ 已实施（2026-12-24；`evals/probe-external-input.mjs --rounds 3` 63 PASS / 0 FAIL，合成输入不作为真实用户证据；EVIDENCE §78）。

**现状**：`evals/probe-cu-compare.mjs` 已有 `input_gap` 用例（`injectHarmlessInput()` + `getInputIdleMs()`），但仅在该对比探针；`release-live`/safety/backgroundInput 缺少系统化“外部键鼠打断”覆盖。

**新增（仅 `evals/`，不进入 npm 包）**：

- `evals/lib/external-input.mjs`：复用/封装 `getInputIdleMs`、`injectHarmlessInput` 或新增固定 argv PowerShell SendInput 小助手；明确标注“合成外部输入”，不作为真实用户证据。
- `evals/probe-external-input.mjs`：自建 WPF/WinForms fixture，隔离配置与精确 HWND/PID 清理；报告写 `%TEMP%`。

**评测场景**：

1. **`inputGapMs` 打断**：注入 1px 鼠标/键盘输入后立即前台动作 → 断言 `[USER_ACTIVE]`、零 fixture 点击/输入、`actionSent:false`；静默超过 gap 后重试一次成功且副作用恰好一次。
2. **后台输入 B0/B1/B2/B3 干扰**：动作前/动作中注入外部输入；断言 `background_input_desktop_busy`/光标漂移拒绝/失败关闭；验证 `BlockInput` 释放、光标/窗口恢复、无粘滞键鼠、`input_unblocked`/`cursor_restored` 字段。
3. **前台恢复与焦点干扰**：L2/L3/preflight 前后切走前台；断言不重复点击、`actionSent` 真实、`foreground_restored=false` 如实报告、原前台尽力恢复（不按进程名杀/不关用户窗口）。
4. **多实例/会话隔离**：两个 fixture/插件实例共享桌面；验证快照/generation 隔离、stop 锁存与全局 `inputCleanupSuspect` 不被绕过；一个实例 stop 不让另一个静默继续。
5. **观察不计数**：`screen_observe`/`computer_verify` 期间注入输入不误清 idle；外部输入只影响后续系统输入动作。

**集成策略**：先作为独立 probe（不默认并入 `release-live`，避免真机门禁因桌面干扰 flaky）；稳定多轮后可选加入 `release-live --phases external`，文档注明该 phase 使用合成输入且不计作真实用户证据。

**验收标准**：所有 fixture 精确关闭、`forcedExactPid=0`；无残留键盘/鼠标锁存或临时 helper；输出报告在 `%TEMP%`；至少重复 3 轮无 flake；记录实际结果到 `docs/EVIDENCE.md` 新日期节。

### 4.3 P2-A：PTC `normalized` 别名与 `moveBy` 诊断

**状态**：✅ 已实施（2026-12-24；EVIDENCE §78）。

- **改动**：`lib/ptc/facade.js` 透传 `normalized`；`lib/ptc/protocol.js` 对 `click`/`drag`/`scroll`/`mouseMove` 增加参数校验（`normalized` 布尔，与 `relative`/`elementId` 互斥，坐标 0–999 整数）；`lib/ptc/tool-interact.js` 将 `normalized:true` 映射为内部 `relative:true`；`moveBy:true` 返回明确诊断而非忽略。
- **不改**：`METHOD_NAMES`、`METHOD_SUPPORT` 的 core 状态、插件公开工具 schema、顶层工具数 25；`relative` 原生参数继续可用。
- **测试**：`tests/ptc.test.mjs` 覆盖别名、互斥、越界、`normalized:false`、`moveBy` 诊断、facade 透传与错误映射；更新 `docs/PTC.md`/`docs/TOOLS.md` 相关说明。
- **长期**：先调查 `cua-driver` 是否提供原生相对位移/鼠标捕获；仅在驱动能力与快照不变量都能满足时再评估 `moveBy`，不在本轮实现。

### 4.4 P2-B：按键名规范化（Windows 优先，先验证再实现）

**状态**：✅ 已实施（2026-12-24；依 cua-driver 0.52.13 `describe press_key`/`hotkey` 词汇表核对；EVIDENCE §78）。

- 先对 `cua-driver` 实际接受的键名做只读/小夹具验证（或读其 schema/版本能力），不靠猜测写表。
- 共享 `lib/keyChord.js`（或类似）统一 `actions.js` 与策略层/ PTC `pressKey` 解析：
  - 大小写不敏感、去除空白；
  - 仅做无歧义别名：`return`/`enter`→驱动接受名、`esc`→`escape`、`page_up`/`pageup`→`pageup`、`up`/`arrowup`、`down`、`left`、`right`、`home`/`end`、`space` 等；
  - **禁止**把 `delete`/`del` 映射成 `backspace`（Windows 上前向删除）；numpad 别名（`kp_1`/`keypad1`/`numpad1`）也要以驱动实际约定为准；
  - 未知/不支持键返回 `[invalid_key]` 与示例，不让模型反复试错；
  - 不改 `win/super/meta` 的既有 fail-closed 语义。
- **测试**：`tests/key.xaml.mjs`、`tests/contracts.test.mjs`、`tests/ptc.test.mjs`；更新 `docs/TOOLS.md`/`docs/PTC.md`。

### 4.5 P2-C：官方 coexist 状态提示与短版模型引导

**状态**：✅ 已实施（2026-12-24；EVIDENCE §78）。

- **status 提示**：在 `lib/tool-defs/meta.js` 的 provider 冲突提示中补充 `0.4.0-alpha.1` 官方 CU 默认“允许请求系统输入、首次会话审批”，建议 `ui-cua.enabled:false` 只启用一套；若必须保留官方，可设 `blockSystemInput:true`；明确本插件 `hostWindowGuard` 不约束官方 CU。仅改 status 文本，不改工具 schema/默认行为。
- **短版“四级干扰”框架**：在 `docs/AUTONOMY.md`/`docs/DESIGN-PRINCIPLES.md`/`computer_do` 描述中压缩为 3–4 条决策顺序（先观察 → 优先后台 UIA/PostMessage → 必要时 `deliveryMode=auto` 前台升级 → 最后才是显式 `foreground=true`/真实指针/系统输入）。不复制 18k skill；如修改工具描述需一次性评审并同步文档/测试，避免 prompt cache 抖动。

### 4.6 P2-D：官方模型对比与事件口径回归

**状态**：⏳ 待凭据/桌面条件（未重跑，不冒充通过）。

- 在真实模型凭据可用时重跑 `evals/probe-cu-compare-model.mjs`（alpha.1），重点核对：
  - `user-questions/request` 自动应答在 `requireSystemInputApproval` 默认 true 下的行为；
  - `cua/operation-submit` 不再包含内部隐式 `activate` 后，操作计数/步骤统计口径；
  - `SYSTEM_INPUT_APPROVED`/`POINTER_OUTSIDE_WINDOW` 等失败归类为真实 FAIL/ENV，不伪装 PASS；
  - 插件臂与官方臂同夹具、同模型、同提示词的可比性。
- 如需全量 L1/L2，再单独排期；完成后更新 `docs/CU-COMPARE.md`（标记 rc.3 数据为历史、alpha.1 为最新）、`docs/TESTING.md` 与 `docs/EVIDENCE.md`。当前只做 official 臂协议冒烟，不把未跑模型结果写成已通过。

### 4.7 P3：可选 `agent/paused` 状态感知

**状态**：⏳ 可选评估（收益不明确保持现状）。

- 仅在确认 0.3/0.4 宿主都有 `agent/paused`/`agent/resumed` 且收益明确时考虑：
  - 监听事件并在 `status`/trajectory 标记“等待审批/暂停中”；
  - 不暂停正在进行的驱动动作（中断可能导致输入锁存/窗口状态未知）；
  - 不引入官方 `dsh-cua-animations` 或任何 UI/动画依赖。
- 若收益不明确，保持现状，不实施。

## 5. 实施顺序、风险与门禁

| 阶段 | 工作包 | 优先级 | 风险 | 进入下一阶段条件 |
|---|---|---|---|---|
| 0 | `dsh 0.4.0-alpha.1` 迁移（已完成） | — | — | 离线 41/1443、release-live 81/81、CLI 18/18、host 探针 12/12 / 10/10 / 8/8 / 13/13 / 6/6（EVIDENCE §77） |
| 1 | P2-C status 提示 + 短版决策引导 + 本计划文档 | P1/P2 | 低 | `npm run check`/`npm test` 全过；不改 schema/默认 |
| 2 | P1-B 外部输入干扰 eval probe（独立入口） | P1 | 低（仅 evals） | 新 probe 3 轮稳定、精确清理、EVIDENCE 记录 |
| 3 | P1-A `autonomy.systemInput` + 严格激活失败语义 | P1 | 高（核心授权/投递/快照） | 默认 `auto` 全回归通过；新增策略/管线/PTC 测试全过；真机 safety/release-live 不回归；文档与 facts 同步 |
| 4 | P2-A PTC `normalized` 别名 + `moveBy` 诊断；P2-B 按键规范化 | P2 | 中低 | `ptc.test`/`key.xaml` 全过；驱动键名已实测；工具 schema 未改名 |
| 5 | P2-D 真实模型对比回归；P3 `agent/paused` 评估 | P2/P3 | 中/可选 | 有凭据与桌面条件才执行；无结果保持未验证 |

### 5.1 所有工作包统一完成的定义（DoD）

1. **默认行为不变**：`autonomy.mode=auto`、`autonomy.systemInput=auto` 下 25 工具、dispatcher 2/23、hybrid 7/18、38 个顶层配置键、默认 off 项（batch/visualEnhance/imageDedup 等）与零审批姿态不变。
2. **测试与事实**：新增/修改行为必须有离线测试；新增断言/文件时同步 `tests/docs.facts.json`（`offlineChecks`/`syntaxFiles`/`packFiles`，本次仅新增根文档不改变 pack 127）；`npm test`、`npm run check`（语法、docs:check、tasks）通过；`git diff --check` 通过。
3. **真机回归**：默认行为变更需重跑 `node evals/release-live.mjs`（81 项）、`CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs`（18 项）及 host 探针；只清理自建 fixture，精确 HWND/PID，不按进程名杀，不操作/关闭用户窗口。
4. **错误语义**：新错误码进入 `docs/ERRORS.md` 与 `lib/ptc/protocol.js` 映射；`actionSent`/`dispatchStatus`/`retry` 与副作用一致；任何不确定结果不得写成 `not_sent`。
5. **文档同步**：实施时更新 `docs/CONFIGURATION.md`（嵌套配置）、`docs/AUTONOMY.md`、`docs/SECURITY.md`、`docs/TOOLS.md`、`docs/ERRORS.md`、`docs/PTC.md`、`docs/BACKGROUND-INPUT.md`（如涉及 B0–B3 分类）、`docs/TESTING.md`、`VERIFICATION.md`、`CHANGELOG.md` 未发布节、`ROADMAP.md` 对应状态，并在 `docs/EVIDENCE.md` 追加实际运行结果；历史记录只追加不回溯改写。
6. **回滚**：系统输入策略默认 `auto` 等价现状，不引入持久化状态迁移；实现集中在 `lib/systemInput.js`/策略与投递边界，若发生回归可回退该工作包而不影响工具 schema、PTC 或任务委派路径。

## 6. 决策摘要与实施清单

### 6.1 已拍板（2026-12-24）

| # | 决策 | 结论 |
|---|---|---|
| 1 | 系统输入策略落位 | 嵌套 `autonomy.systemInput: auto / ask / deny`，默认 `auto`；不增顶层配置键；`locked` 不自动改 `deny`，文档建议显式组合 |
| 2 | 系统输入与窗口激活边界 | 三类语义分离：`realPointer`（真实指针悬停）、`systemInput`（前台/系统键鼠/锚定输入/私有 SendInput）、窗口激活/焦点；本轮不新增 `focusPolicy` |
| 3 | PTC 兼容策略 | 先在 facade/protocol 做 `normalized` 别名映射到 `relative`，不改公开工具 schema；`moveBy` 仅明确诊断不可用，等驱动原生能力再评估 |

### 6.2 实施待办（按先后）

- [x] 阶段 1：更新 `lib/tool-defs/meta.js` provider 冲突提示（alpha 默认、`blockSystemInput:true`、`hostWindowGuard` 边界）；在 `docs/AUTONOMY.md`/`DESIGN-PRINCIPLES.md` 补短版干扰层级；同步本计划链接到 `docs/README.md`/`ROADMAP.md`（本次文档落地已完成链接与计划文档）。
- [x] 阶段 2：新增 `evals/lib/external-input.mjs` + `evals/probe-external-input.mjs`；跑 3 轮，清理与报告写入 `%TEMP%`；追加 EVIDENCE。
- [x] 阶段 3：实现 `autonomy.systemInput` 配置/策略分类/投递上限/严格前置失败语义；补 policy/action-bounds/contracts/config/PTC 测试；更新 `docs/ERRORS.md` 与当前参考文档；真机回归。
- [x] 阶段 4：PTC `normalized` 别名 + `moveBy` 诊断；按键名先验证驱动再规范化；补 PTC/key 测试与文档。
- [ ] 阶段 5：有模型凭据时回归 `probe-cu-compare-model.mjs` 与必要 L1/L2，更新 `CU-COMPARE` 数据口径；`agent/paused` 仅在收益明确时做 status/trajectory 诊断。

> 说明：本文件是维护者/规划文档，不在 npm 发布包内；后续实施不把计划当成实测证据，所有“已通过/已支持”都以更新后的当前参考文档与 `docs/EVIDENCE.md` 实际记录为准。
