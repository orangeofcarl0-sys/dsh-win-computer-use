# DESIGN-PRINCIPLES — 好 CU 的总体指导：活动模型与功能准入

> 目的：给出“什么是好 CU、什么功能该加/不该加、应该规划 LLM 进行什么样的 CU 活动”的总体设计原则与功能准入流程，避免按竞品清单做功能平铺。
> 读者：维护者、评测者、集成者，以及决定是否吸收新能力、是否改默认值的人。
> 状态：设计原则（规范性文档，不是运行证据）｜最后核对 2026-12-17（0.9.0 后未发布工作树）。本文描述目标与判据；工具/参数/默认值以 [TOOLS](TOOLS.md) 与 [CONFIGURATION](CONFIGURATION.md) 为准，实测数字以 [ENHANCEMENTS-AB](ENHANCEMENTS-AB.md) 与 [EVIDENCE](EVIDENCE.md) 为准。
> 相关：[ARCHITECTURE](ARCHITECTURE.md)（结构与不变量）· [TOOLS](TOOLS.md)（接口契约）· [CAPABILITY-MAP](CAPABILITY-MAP.md)（能力—应用面映射）· [AUTONOMY](AUTONOMY.md)（零审批语义）· [SECURITY](SECURITY.md)（边界）· [TESTING](TESTING.md)（验证方法）· [ENHANCEMENTS-AB](ENHANCEMENTS-AB.md)（本轮真实模型实测）· [ROADMAP](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/ROADMAP.md)（路线与决策记录，不进入 npm 包）。

## 1. 问题与定位

### 1.1 为什么需要总体逻辑

0.9.0 之后，插件参考并吸收了 8 个竞品中与零审批、单快照、cua-driver-only 语义兼容的能力。那一轮的取舍依据是“是否兼容、是否违背不变量”，它适合补齐能力缺口，却不能直接回答日常问题：**下一个功能该不该加？默认该开还是关？哪些能力即使竞品都有，也不应该进入这个插件？**

只按“竞品有 → 评估兼容 → 吸收”推进，会积累三类风险：

1. **功能平铺**：每个可见工具、参数分支、输出字段都会进入模型的每个决策步骤与每次 prompt。能力越多，模型选择越分散、schema 与文档越易漂移，prompt cache 也越难保持稳定。
2. **活动模型漂移**：不同竞品隐含不同的 CU 定义——审批式、工作流式、隐藏桌面式、视觉炫技式。把它们的模式拼在一起，会让“LLM 应该怎样操作桌面”变得没有统一答案。
3. **收益假设代替证据**：看起来更强的能力不一定改善任务完成率或成本。2026-12-17 的实测就是反例：SoM 标注在两臂同为 3/3 的情况下显著推高 wall 与 token；`computer_batch` 的收益则依赖明确的调用指导。

因此需要一个比“竞品有没有”更上位的判断框架：**从 LLM 实际进行的 CU 活动出发，反推它需要看到什么、能做什么、得到什么反馈，再据此决定功能的去留与默认姿态。**

### 1.2 本文回答什么

- **好 CU 是什么**：目标活动、质量线、优先级与定性目标函数（§2–§3）。
- **从活动反推哪些接口契约**：信息面、动作面、反馈面，以及状态与安全底座（§4）。
- **功能准入规则**：四道闸门、默认姿态矩阵、证据等级、红线清单与评审问题（§5）。
- **用原则回看本轮吸收**：哪些能力默认生效、哪些保持 opt-in、哪些暂不推荐、哪些不做（§6）。
- **应该规划 LLM 进行什么样的 CU 活动**：九条活动规范、插件可施加的杠杆、活动质量度量（§7）。

### 1.3 与其他文档的分工

| 文档 | 角色 |
|---|---|
| 本文 | 规范性的“为什么这样设计、什么该加/不该加、活动应如何规划” |
| [ARCHITECTURE](ARCHITECTURE.md) §1/§13 | 当前结构与硬不变量（实现层约束） |
| [CAPABILITY-MAP](CAPABILITY-MAP.md) | 能力目录、应用条件类/任务族与路由（把原则落到当前实现） |
| [TOOLS](TOOLS.md) / [CONFIGURATION](CONFIGURATION.md) | 具体工具、参数、默认值与配置交互（契约层事实） |
| [AUTONOMY](AUTONOMY.md) / [SECURITY](SECURITY.md) | 零审批、策略模式、安全边界与威胁模型 |
| [ENHANCEMENTS-AB](ENHANCEMENTS-AB.md) / [EVIDENCE](EVIDENCE.md) | 单次测量的方法、结果、限制与逐轮原始记录（证据层） |
| [ROADMAP](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/ROADMAP.md) §8/§9 | 已否决方向与决策记录（当前快照） |

本文不复制工具参数表或逐轮数据；发生冲突时，接口事实以 TOOLS/CONFIGURATION 为准，验证结果以 VERIFICATION/EVIDENCE 为准。

## 2. 核心命题：CU 是 LLM 的不确定性管理

### 2.1 桌面操作难在哪里

桌面自动化的根本困难不是“缺少 API”，而是围绕动作的不确定性：

| 不确定性 | 插件的管理机制 | 模型可见结果 |
|---|---|---|
| 世界状态是什么 | 单窗口快照、AX/UIA 树、截图、有界过滤、按需 OCR/弹窗 | 元素编号、坐标、`snapshot_id`、截断与计数信息 |
| 观察是否仍然有效 | 快照 TTL、会话代次、窗口身份/几何复核 | `[generation_stale]`、`[window_changed]`、`staleKind` |
| 输入是否真的发出 | 三级投递、输入安全锁存、重复抑制 | `ok`、`actionSent`、`dispatchStatus`、`retry` |
| 发出后是否生效 | 读回、谓词验证、像素/视觉验证、动作后观察 | `readback`、`verification`、`pixelVerification`、`post_observe` |
| 要花多少成本 | 有界观察、紧凑渲染、帧去重、批处理 | 字符数/节点计数、`imageHash`、批量步骤摘要 |
| 会不会越界 | 零审批策略、密码硬保护、宿主窗口保护、精确清理 | 硬拒绝码、注记、审计记录 |

插件的价值就在于**替模型管理这些不确定性**：观察收敛状态不确定性，守卫与代次收敛时序不确定性，回执收敛派发不确定性，验证收敛效果不确定性，有界观察与批量收敛成本不确定性。反过来，任何**吞掉不确定性**的功能都是坏设计——例如盲重试非幂等动作、把 OCR 文本直接当可点击元素、把 `unknown` 当成功、静默 fail-open。

### 2.2 好 CU 的定义

> **好 CU = 让 LLM 以有依据、有回执、可恢复、低开销的方式把桌面推进到目标；做不到时，让它准确知道自己停在哪里、为什么停。**

好 CU 不是“工具最多”“自动点击最强”“最像人操作”，也不是“最安全到需要不断打断用户”。它让模型能形成**有依据的闭环操作**，并且在失败、不可用、未知时保持诚实。

### 2.3 不是什么

- 不是功能对齐器：竞品清单不是需求清单。
- 不是替模型做决策的黑盒循环：插件提供感知、动作与反馈，由模型组合。
- 不是审批网关：默认零审批、零 `userQuestions`；安全靠硬边界与确定性策略，不靠逐步询问。
- 不是跨平台抽象层：Windows 是深度实测目标；其他平台需要独立验证与承诺矩阵。

## 3. 目标活动：有依据的闭环

### 3.1 闭环七步

LLM 的一次 CU 活动不应是“想到就点”，而应是一个可回溯的循环：

| 步骤 | 模型与插件做什么 | 关键契约 | 失败时去哪 |
|---|---|---|---|
| 1. 定界与观察 | 选定一个窗口，获取当前快照（AX 树/截图，按需升采样） | 元素编号、`snapshot_id`、同源坐标、当前代次 | 观察失败/降级 → 报告不可用 |
| 2. 决策 | 在快照内选元素编号优先、坐标兜底；不确定先升观察 | 不引用旧快照、不猜无依据的坐标 | 目标不明确 → 继续观察或停止 |
| 3. 行动 | 一次调用表达一个意图，绑定快照 | 走完整管线：锁存 → 未知参数 → 守卫 → 策略 → 重复抑制 → 实现 → 注记 | 拒绝/未发送 → 读回执并按原因处理 |
| 4. 回执 | 读取结构化结果：是否发送、驱动是否确认 | `ok`、`actionSent`、`dispatchStatus`、`effect`、`retry`、`code`、`staleKind` | 已发送未确认 → 验证；可能已发送 → 不再盲重试 |
| 5. 验证 | 对关键效果做读回/谓词/区域验证 | 三态语义；`unknown`/`unavailable`/`undecidable` 不算成功 | 未满足/未知 → 修正或如实报告 |
| 6. 再观察或更新 | 结构变化清快照；下轮重新观察或使用动作后观察 | 快照一致性、窗口身份/几何复核、过滤条件延续 | `window_changed`/stale → 新观察 |
| 7. 继续或停止 | 成功推进下一步；阻塞则停下并说明 | `computer_stop` 锁存、策略拒绝、输入安全锁存 | 不绕过硬拒绝、不重放不确定动作 |

这条闭环里，**行动是唯一有不可逆副作用的步骤**；观察、回执、验证都是低风险且可以反复做的。因此设计上应优先增强感知、验证与反馈，谨慎扩展动作语法。

`computer_batch` 是闭环内的一种**步内压缩**：它把已经决定的确定性序列打包进一次调用，但每一步仍执行完整管线并产生自己的回执；它不是用来观察、探索或替代验证的。

### 3.2 六条质量线

| 质量线 | 定义 | 违反时的表现 | 主要支撑 |
|---|---|---|---|
| **依据性** Grounded | 动作引用当前快照的元素或同源坐标；旧快照不执行 | 点击记忆中的坐标、用已失效元素编号、跨窗口错配 | 快照 + 代次、元素优先、`[window_changed]` |
| **真实性** Truthful | 回执与验证不夸大；不知道就说不知道 | 未发送却报成功、`unverifiable` 当完成、`unknown` 当满足 | 结构化回执、三态验证、失败分类 |
| **有界性** Bounded | 可见工具、schema、结果文本、图片、耗时都有预算，且可按需升采样 | 每步重复大观察、无上限 dump、后台常驻开销 | `detail`/`depth`/`max_nodes`、紧凑渲染、去重、按需 helper |
| **可恢复性** Recoverable | 知道动作是否可能已发送；非幂等动作不盲重试；状态变了先重观察 | 超时后重复点击/提交、跨代重放、锁存未清继续输入 | `actionSent`/`dispatchStatus`、代次栅栏、锁存、重观察 |
| **最小侵入** Least footprint | 默认零额外 spawn、不读秘密、不碰宿主窗口、精确清理 | OCR 读出密码、按进程名杀窗口、默认常驻 helper | 默认 off、密码/文档脱敏、`hostWindowGuard`、精确 HWND/PID 清理 |
| **自治性** Autonomous | 默认零审批、零 `userQuestions`；安全靠硬边界与策略 | 弹出确认框、要求用户逐步批准、guarded 默认开启 | `auto` 默认、策略纯函数、硬拒绝、告警注记 |

### 3.3 优先级与定性目标函数

质量线之间可能冲突，顺序应当是：

1. **安全硬边界与真实性是准入线**：违反即拒绝，不用“完成任务”交换。未授权/不可逆副作用、假成功、秘密泄露都不能被成功率抵消。
2. **依据性优先于速度**：动作必须先有当前快照依据；不确定就观察，而不是猜。
3. **在以上成立后优化完成率与成本**：更少步骤、更少 token、更短 wall time、更小结果体积。

可以把目标写成定性目标函数（不是当前实现里可计算的单一分数）：

```text
J = E[任务成功] − λ_f·E[假成功] − λ_r·E[未授权/不可逆副作用]
    − λ_c·成本(tokens, wall time, steps, result chars)
    − λ_u·E[未知/不可恢复状态]
```

不同部署的权重不同（例如 `locked`/`guarded` 更看重 λ_r，默认 `auto` 更看重零打断），但默认姿态遵循一个稳定规律：

- **真实性/安全类增强**若零额外成本或严格更安全 → 可以默认生效或 `auto`；
- **影响模型决策、感知成本或动作语法的能力** → 默认 off/opt-in，先用真实模型 A/B 证明收益大于代价；
- **只改变体验叙事、没有可测收益** → 不进入默认路径。

## 4. 从活动反推的接口契约

### 4.1 信息面：LLM 看到什么

LLM 只能看到三类东西：**工具定义与 schema、工具结果（文本、附件、路由结构化数据）、自身对话历史**。因此工具面不是“功能菜单”，而是模型的**工作记忆预算与决策空间**：

- 当前静态定义 25 个工具；默认 `surfaceMode=dispatcher` 只暴露 2 个入口（`computer_do` + `screen_observe`），其余 23 个为隐藏工具，经 `computer_do({action:"call"})` 路由；`hybrid` 暴露 7 个、隐藏 18 个。`expand` 是 opt-in 实验面，不在默认路径。
- 工具列表会话内保持稳定以保护 prompt cache；隐藏能力通过 catalog/status/routed data 渐进披露，而不是把所有 schema 都塞进系统提示。
- 观察支持按需升级：`detail`/`depth`/`max_nodes` 控制树的大小；`imageHash` 与附件尺寸元数据帮助判断是否重复；`imageDedup:auto` 与 `force_image` 控制重复附件；OCR/标注/弹窗/DWM 诊断属于 `visualEnhance` 或显式参数，默认零 spawn。
- 观察结果是**决策就绪**的：元素编号在过滤后仍保留驱动原始编号，输出 `totalElementCount`/`shownElementCount`/`truncated`；坐标固定在窗口截图空间；错误信息尽量给出下一步；不返回密码或 Document 正文。
- 任何新增可见工具、默认输出字段或参数分支，都会增加模型的每步成本，必须按 §5 过闸门并同步 TOOLS/schema/PTC/docs 事实。

### 4.2 动作面：LLM 能做什么

- **保持小的动作语法**：观察、动作、验证、运营与任务委派。动作以元素编号优先，坐标兜底；一次调用一个意图；所有隐藏工具经 dispatcher 调用时仍走完整包装管线，不存在“裸奔”的快速路径。
- **优先扩展感知/验证/回执，谨慎扩展动作语法**：OCR、像素、弹窗、DWM、读回与验证都不产生新的点击语义。动作语法的新增必须满足：由既有动作组合而成、opt-in 隐藏、每步仍走完整管线并保留回执、默认严格 fail-fast、经过测量。
- **`computer_batch` 是唯一一次动作语法扩展**：它仅允许 1–24 步白名单工具（click 家族/type/set_value/key/scroll/drag/wait），要求显式 `snapshot_id`，默认严格 fail-fast；`allow_unverified` 只在需要放行 `unverifiable` 时显式开启；`dry_run` 零驱动、零消费。它没有绕开快照、守卫、策略或回执，因此符合原则，但仍因改变调用形态而保持默认 off、隐藏。
- **不可逆性集中在动作侧**：非幂等动作不盲重放；`actionSent`/`dispatchStatus` 区分未发送、可能已发送、已发送；`computer_stop` 与全局输入安全锁存阻止继续输入；宿主窗口与策略拒绝在动作前生效。
- **不添加“语义捷径”**：例如把 OCR 文本直接变成可点击元素、自动执行工作流/宏、静默重试到成功——这些都会吞掉不确定性或引入不可控副作用。

### 4.3 反馈面：LLM 得到什么

每个动作都应返回结构化、可操作的真相，而不是一段散文：

| 模型看到的状态 | 含义 | 期望的下一步 |
|---|---|---|
| `ok:true` + `effect:confirmed` | 动作已发送且驱动确认 | 继续；关键效果仍可验证 |
| `ok:true` + `effect:unverifiable` | 已发送但驱动无法确认效果 | 用读回/谓词/区域验证；未验证前不宣称成功 |
| `ok:false` + `actionSent:false` / `dispatchStatus:not_sent` | 未发送（参数/守卫/策略/未找到/未消费快照） | 修正参数或按拒绝原因停止；不重放 |
| `ok:false` + `dispatchStatus:possibly_sent` / `actionSent:null` | 可能已发送，结果不确定 | 先重新观察状态；不盲目重试非幂等动作 |
| `[generation_stale]` / `[window_changed]` | 跨代或窗口结构/几何变化，快照已清 | 重新观察，换用新快照，不重放 |
| `[host_window_protected]` / 策略拒绝 | 硬边界拒绝且未发送 | 停止该路径；不绕过、不在 `auto` 下追问 |
| `unknown` / `unavailable` / `undecidable` | 无法判定或能力不可用 | 降级观察或如实报告未完成；永不算成功 |

验证语义固定为三态：谓词验证 `satisfied`/`unsatisfied`/`unknown`/`unavailable`，像素验证 `changed`/`unchanged`/`undecidable`/`unavailable`；视觉能力关闭时显式请求返回 `[visual_enhance_disabled]`，不静默降级。读回只返回状态/长度/摘要，不回显正文或密码；OCR 结果会过滤与密码/文档区域重叠的行。

### 4.4 状态底座：per-Agent 单快照与代次

- 每个 Agent 只有一个快照（`WeakMap` + `AsyncLocalStorage` 隔离）；同一 Agent 任意成功全量观察都会替换 `snapshot_id`，不同 Agent 不共享快照。
- 进程级 `sessionGeneration` 在 apply/重载/stop/resume 时递增；快照携带代次，跨代动作/异步结果被拒绝并清快照。
- 动作后复核若发现窗口结构/几何变化，清空快照并返回 `[window_changed]`，不允许用变化后的 bounds 继续旧快照。
- 弹窗默认只读：只有当驱动可以把弹窗列为可寻址窗口时，才提示模型走正常 `screen_observe(window_id=...)` 后再动作；`computer_popup` 本身不点击、不输入。
- 持久 helper/sidecar 必须有 ready/启动 token/代次/pending 清理，并接入 `lib/lifecycle.js` 的 apply/stop/dispose 清理；默认 off 时不 spawn。

**推论**：需要并行多窗口快照、隐藏桌面/VM、独立 app 会话或跨会话持久状态的能力，会改变快照/代次/错误恢复的整套模型，不能作为“一个参数”偷偷加入；它们属于独立 lane 或独立项目。

### 4.5 安全底座：零审批与硬边界

- 默认 `autonomy=auto`：零审批、零 `userQuestions`；`locked` 只允许白名单；`guarded` 仅对敏感应用与真实指针按会话询问（显式 opt-in，子 Agent 不能询问）。
- 硬边界：密码框/密码元素拒绝自动输入；`blockedApps`/`sensitiveApps`/`locked` 策略；`[host_window_protected]` 不消费快照、不调用驱动，但观察/验证/等待/状态仍可用；全局输入安全锁存阻止后续输入直到检查/恢复。
- 足迹最小化：默认 off 的 helper 不 spawn；宿主窗口保护在确定性身份不足时报告 `unknown` 而不是误阻断（测试/Node 路径仅进程身份，零 PowerShell spawn）；清理按精确 HWND/PID，绝不按进程名杀；核心无网络。
- 新功能不得默认插入审批、确认弹窗或人工 handoff；需要更强策略的用户应通过既有 `autonomy` 配置获得，而不是让功能隐含交互范式。

## 5. 功能准入：四道闸门

### 5.1 闸门 1：归属闭环

先回答：**它管理的是哪一种不确定性？服务于闭环的哪一步？模型可见的变化是什么？**

- 属于观察、行动、回执、验证、恢复、安全或成本预算之一；
- 能指出它改变了哪个模型决策、哪个契约字段或哪个可测指标；
- 如果答不出，或只是“竞品也有/看起来更强”，不进入候选。

### 5.2 闸门 2：契约兼容

逐项检查是否触碰硬不变量（详见 [ARCHITECTURE](ARCHITECTURE.md) §13）：

- 快照 per-Agent 单例、TTL 与代次语义；
- 隐藏工具仍走完整包装管线（锁存 → 未知参数 → 守卫 → 策略 → 重复抑制 → 实现 → 注记）；
- 回执单一出口、`unknown ≠ 成功`、`unverifiable` 不被当作确认；
- 非幂等动作不盲重试，跨代不重放；
- 默认零审批、密码/Document 正文不泄露；
- 默认只暴露 2 个稳定入口、工具列表会话内稳定、prompt cache 友好；
- 默认路径零新增 spawn、持久进程可结算、清理遵循精确 HWND/PID。

若能力本身有价值但违反其中某条，先重新设计成 opt-in/受守卫/独立 lane；不能为它放宽默认契约。

### 5.3 闸门 3：默认姿态与成本

| 姿态 | 适用条件 | 当前例子 | 额外要求 |
|---|---|---|---|
| **默认生效** | 增强真实性/安全性且不增加默认驱动工作量，或严格更安全 | 代次栅栏、stale 种类、结构化回执字段、`hostWindowGuard:auto` | 默认路径零差异或严格更安全；明确失败语义 |
| **参数 opt-in** | 同一工具内按需使用，默认不改变现有输出/延迟 | `settle_ms`、`observe_after`、`expect_effect`、`readback`、`detail`/`depth`/`max_nodes`、`frame_info`、`ocr`/`annotate`（需 `visualEnhance:auto`） | 默认值保持行为不变；边界校验与 schema 同步 |
| **配置 opt-in / 隐藏工具** | 改变调用形态、带来额外成本或需要显式启用的能力 | `batchMode:on` 的 `computer_batch`、`visualEnhance:auto` 的 OCR/像素/弹窗/标注、`imageDedup:auto`、`surfaceMode=expand` | 关闭时零 spawn、零行为差异；显式请求给明确拒绝码；文档与权限面同步 |
| **加性元数据** | 不改变行为、只让模型/诊断多看到信息 | `imageHash`、附件 `captured/delivered` 尺寸、`status` 的 `diagnostics` | 输出 schema/PTC/路由数据同步；不在默认路径增加驱动调用 |
| **默认不做** | 改变交互范式/状态模型/信任边界，且无法在上述姿态内保持契约 | 审批/HITL、隐藏桌面/VM、跨会话工作流/宏、多客户端安装器、浏览器通道 | 若确需，作为独立 lane/独立项目重新评审 |

**“off” 的定义**：关闭时零额外 spawn、零默认输出差异、零权限扩大；显式请求返回结构化拒绝（例如 `[batch_disabled]`、`[visual_enhance_disabled]`），而不是偷偷执行或静默忽略。

### 5.4 闸门 4：证据等级

不同证据只能支撑不同结论；不能用低级证据推断高级结论：

| 等级 | 证据 | 能说明什么 | 不能说明什么 |
|---|---|---|---|
| L0 | 代码/契约设计、schema/default 检查 | 接口形状、默认值存在 | 真实行为与收益 |
| L1 | 离线单元与契约套件（零 spawn、错误状态、脱敏、schema/PTC） | 机制正确、失败姿态、状态隔离 | 真实 Windows/驱动行为 |
| L2 | 真实驱动/桌面探针、live 流程（精确清理） | helper/驱动在真实桌面可用、坐标/清理正确 | 模型是否用得更好、成本是否可接受 |
| L3 | 冷/热耗时、默认路径性能 A/B、spawn 计数 | 附加开销、冷启动、吞吐 | 任务成功率与 token 收益 |
| L4 | 真实模型 A/B（oracle 状态、轮次/步数/wall/token/结果字符） | 在指定模型/fixture 上模型级收益与代价 | 所有模型/所有任务的普适保证 |
| L5 | 完整发布门禁（离线 + 检查 + 打包 + 真机 + oracle） | 当前工作树整体可发布性 | 单个功能的因果收益 |

对本插件的额外要求：

- 影响模型决策、成本或动作语法的功能，**默认升级必须有 L4 证据**；只有 L0–L3 时保持 opt-in/off。
- 真实性/安全类功能至少需要 L1+L2，并说明失败/拒绝/unknown 的零副作用。
- 真实模型 A/B 的方法要求：隔离临时 `DSH_HOME`/profile；真实模型路由与凭据只做运行时环境注入、不打印不落盘；每轮新建自建 fixture；oracle 读 fixture 真实状态；每臂多轮、交替臂序；provider 网络错误/内容过滤按 ENV 重试并剔除，不混入有效样本；报告写 `%TEMP%` 或 gitignored 路径，不入库。自建夹具与探针入口见 [evals/README](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/README.md)。
- 小样本（例如每臂 n=3）、单一模型路由、单一 fixture、指导式 prompt 的结论只能作方向性判断，不能写成普适承诺。

### 5.5 两个补充问题：最坏误用与关闭姿态

- **最坏误用**：如果模型在不该用时误用了它，最坏会发生什么？若可能导致不可逆副作用、秘密泄露、宿主窗口被操作或假成功，必须拒绝或加硬守卫/显式 opt-in。
- **关闭姿态**：关闭后是否真的零 spawn、零差异、零残留？显式调用是否得到可理解的拒绝？中途停止/卸载是否清理 pending 与 helper？

### 5.6 红线清单

| 类别 | 例子 | 为什么不进默认 | 可能出路 |
|---|---|---|---|
| 改变交互范式 | 审批/确认弹窗、HITL、风险分级确认、多工作模式切换、协作批注/人工 handoff | 与“零审批、默认无感”冲突，把动作变成协商，破坏模型自治闭环 | 由宿主策略/外部产品承担；本插件只保留 `auto`/`locked`/显式 `guarded` |
| 改变状态模型 | 隐藏桌面/VM/独立 app 会话、每窗口并行快照、跨会话持久工作流/配方/宏/记忆笔记 | 破坏 per-Agent 单快照、TTL/代次与可恢复语义，让 stale/撤销不可判定 | 独立 lane/独立插件，重新定义状态与证据 |
| 扩大信任边界 | 自动安装其他客户端/driver、任意 shell、默认读取秘密、按进程名清理、无 guard 的后台输入、把浏览器通道塞进本插件 | 违反最小权限、Windows-first 与零审批边界 | 浏览器作为独立 lane；宿主/用户显式授权的外部工具 |
| 吞掉不确定性 | 盲重试非幂等动作、OCR 文本直接当元素点击、`unknown`→成功、静默 fail-open/降级、`possibly_sent` 后直接重放 | 直接破坏真实性与可恢复性，是最危险的一类 | 一律拒绝或改为显式三态/fail-closed |
| 增加决策负担 | 膨胀可见工具数、重叠动作、无界参数爆炸、默认 dump 大结果 | 每步选择成本与 prompt 成本上升，收益无证据 | 隐藏在 dispatcher 后、opt-in 参数或紧凑输出 |
| 无证据的默认升级 | 当前 SoM 标注；未做真实模型 A/B 的 `imageDedup`/DWM 交互 | 不能把“看起来更强/体验更好”当默认理由 | 保持 off/opt-in，先补 L3/L4 证据 |

### 5.7 准入清单（评审直接照问）

1. 它管理哪种不确定性、服务闭环哪一步？模型可见变化是什么？
2. 是否保持单快照/代次、完整管线、真实回执、`unknown ≠ 成功`、不盲重试？
3. 是否引入新的副作用、信任边界、秘密接触、宿主窗口接触或默认 spawn？如何守卫与清理？
4. 默认姿态是什么？off 是否零 spawn、零差异、零权限扩大？显式调用有何拒绝码？
5. 是否扩大可见工具面、默认输出或参数分支？prompt cache 与 schema/PTC/docs 同步了吗？
6. 失败姿态是什么：拒绝/超时/不可用/未知是否 fail-closed，是否可能误报成功？
7. 最坏误用是什么？不可逆、泄露或假成功如何阻断？
8. 需要哪一级证据？影响决策/成本/动作语法的是否做了真实模型 A/B？收益是否明确大于代价？
9. 生命周期归属谁（per-Agent/进程）？stop/resume/apply 与超时/pending 如何清理？
10. 文档、事实计数、权限面、测试与证据是否同步？是否保持未发布状态直到用户明确授权发布？

## 6. 回看 2026-12-17 吸收的能力

### 6.1 逐项判定

下表把 §5 的判据应用到本轮吸收的能力；实测引用 [ENHANCEMENTS-AB](ENHANCEMENTS-AB.md) 与 [EVIDENCE §71/§72](EVIDENCE.md)。

| 能力 | 闭环位置 | 默认姿态 | 证据与结论 |
|---|---|---|---|
| 代次栅栏、`staleKind`、`[generation_stale]`/`[window_changed]`、结构化回执 | 回执·恢复 | 默认生效 | 零额外驱动工作；跨代/结构变化清快照；真实性优先，保留 |
| `settle_ms`、`observe_after`、`expect_effect`、`readback`/`post_observe`/`verification` | 回执·验证 | 参数 opt-in | 默认路径不加延迟；不泄露正文/密码；保留 |
| `imageHash`、附件 captured/delivered 尺寸 | 信息面元数据 | 加性字段 | 不改变行为；需 schema/PTC 同步；保留 |
| `imageDedup:auto` + `force_image` | 信息预算 | 默认 off | 去重可减少重复附件，但未做真实模型 A/B；保持 opt-in |
| `detail`/`depth`/`max_nodes` | 信息预算 | 参数 opt-in，默认不变 | tree 实验：结果字符 3696→1050（−71.6%）、未缓存输入 −32.4%、billable −31.1%；检索 3/3 vs 3/3；总 prompt 仅 −7.6%；保留 opt-in |
| DWM `frame_info` | 诊断·精度 | 参数 opt-in 只读 | 默认零 spawn、不默认改坐标；保留为诊断/精度工具 |
| `hostWindowGuard:auto` | 安全 | 默认 auto | 确定性身份匹配，失败报 `unknown` 不误阻断；测试/Node 零 PowerShell spawn；保留 |
| `status` 结构化 `diagnostics` 与动态隐藏计数 | 诊断 | 默认生效（只读） | 帮助模型/使用者发现能力；属加性信息，保留 |
| `computer_batch` | 行动压缩 | 默认 off，隐藏工具 | batch vs sequential：steps 6→3（−50%）、工具调用 5→2（−60%）、wall 25.84→16.30 s（−36.9%）、prompt 合计 −53.7%、billable −17.8%；任务 3/3 vs 3/3；需指导式 prompt 与 `allow_unverified` 判断，保持 opt-in |
| 视觉增强（OCR、像素验证、`visual_expect`、只读 `computer_popup`） | 感知·验证 | 默认 off | OCR 热 +49.5 ms/+34.0%、冷 1229.4 ms；像素 helper 热 29.6 ms、冷 1245.0 ms；弹窗只读、不新增点击语义；按需 opt-in |
| SoM 标注（`annotate:true`） | 感知渲染 | 默认 off | 4×4 色块任务 plain/annotate 均 3/3；wall 中位 18.89→136.39 s（+622.0%）、billable 4178→20018（+379.1%）、output 233→13162（+5548.9%）；**暂不推荐**，先改可读性/适用场景再测 |
| 审批/HITL、隐藏桌面/VM、持久工作流/宏、多客户端安装器、浏览器通道 | — | 不做（独立 lane） | 改变交互范式/状态模型/信任边界；见 §5.6 |

### 6.2 实测数据改变了什么判断

- **SoM 的默认假设被推翻**：在简单均匀网格上，模型用 plain 截图已能成功；标注没有提高成功率，反而伴随额外 `screen_zoom`/重复观察/更多推理，显著推高成本。结论限定于该 fixture/模型/样本量，但足以否决“凭直觉默认开启”。
- **有界观察的收益是真实的，但总 prompt 降幅小于结果字符降幅**：固定 system/tools 前缀与缓存使总 prompt 仅 −7.6%；同时 `detail` 与 `max_nodes` 是联合臂，且 `max_nodes` 会截断超出上限的目标。因此保持 opt-in、由模型按任务选择，而不是改默认参数。
- **批处理的收益依赖已决定的计划与明确指导**：sequential 臂多出一轮观察与操作；batch 臂按提示一次提交全部步骤，steps/calls/wall 明显下降。真实驱动下 `set_value`/`click` 常为 `unverifiable`，需要显式 `allow_unverified`；它不适合探索或不确定序列，因此默认 off 且隐藏。
- **持久 sidecar 让热态开销变小，但冷启动仍需计入**：OCR/像素/标注 helper 冷启动约 1.1–1.4 s；热态增量 OCR +49.5 ms、标注 +144.1 ms、像素 helper 29.6 ms。默认 off 才能保证不使用时零成本。
- **安全类增强可以默认 auto**：`hostWindowGuard` 采用确定性身份来源，失败报 `unknown` 而非误阻断；这符合“安全零成本默认生效、但不得因不确定误伤”的原则。
- 本轮 33 条报告 run 全部 `closed=true`、`forcedExactPid=0`；报告仅存 `%TEMP%`，不入库。

## 7. 规划 LLM 的 CU 活动

### 7.1 期望的活动规范

对模型的期望不是“尽量多调用工具”，而是以下九条：

| # | 规则 | 应该怎样 | 反模式 |
|---|---|---|---|
| 1 | 先观察后行动 | 动作引用当前 `snapshot_id`；结构变化后重新观察 | 凭记忆坐标直接点；复用旧快照 |
| 2 | 元素优先，坐标兜底 | 能用元素编号就用；只有在无元素/自绘/Canvas 时才用坐标 | 从文字描述猜坐标 |
| 3 | 不确定就升级观察 | `detail:"compact"` → `zoom` → OCR → 弹窗；仍不确定就停 | 重复拉同一张大图；凭空猜 |
| 4 | 一次调用一个意图 | 批量只压缩已经决定的确定性序列 | 用 `computer_batch` 做探索或分支决策 |
| 5 | 先读回执再下结论 | 看 `actionSent`/`dispatchStatus`/`effect`/`code`；`unverifiable` 不是成功 | 忽略回执，假定点击生效 |
| 6 | stale 不重放 | `generation_stale`/`window_changed` 后重新观察；`possibly_sent` 先检查状态 | 超时后重试点击/提交；用旧快照继续 |
| 7 | 验证关键效果 | 读回/谓词/区域验证；`unknown`/`unavailable`/`unsatisfied` 视为未完成 | 把未知当成功；对每个琐碎步骤全量验证 |
| 8 | 预算意识 | 大树用 `detail`/`max_nodes`；避免重复图；结果保持紧凑 | 每轮 dump 全树/全量图片 |
| 9 | 尊重硬拒绝 | 密码框/宿主窗口/策略/输入锁存 → 停下并如实报告 | 绕过拒绝；在 `auto` 下反问用户确认 |

**最小打扰层级**（投递路径的决策顺序，越后扰动越大）：先观察取快照 → 优先后台 UIA/PostMessage/UIA verify → 后台不可用时交给 `deliveryMode=auto` 前台升级（含 L3 绕前台锁并恢复原前台）→ 最后才显式 `foreground=true`、组合键/修饰键、真实指针或私有/锚定系统输入。系统输入只是最后手段，不是默认路径；`autonomy.systemInput` 可显式收紧这条链路。

### 7.2 插件能施加的杠杆

插件不控制宿主系统提示，但能通过以下界面塑造模型活动：

- **工具描述与 schema**：默认值、参数命名、示例与失败指引；隐藏工具通过 dispatcher catalog/status/routed data 渐进披露。
- **回执与错误信息**：结构化字段与可直接执行的下一步提示（重新观察、验证、停止），而不是模糊叙事。
- **配置默认姿态**：默认 off/auto 决定模型默认看到的能力与成本；配置项本身也是产品语义的一部分。
- **评测与文档**：`evals/` 的 prompt/rubric、本文件与 TOOLS 的说明共同定义“期望活动”。A/B 中采用指导式 prompt 测的是“按指导使用时的效果”，不等于模型会自发发现隐藏能力；未经指导的发现率仍是待测项。

因此下一步的投入重点应放在**让模型按闭环正确使用已有能力**：完善工具描述中的活动指引、让错误回执明确下一步、补充活动质量评测；而不是继续增加可见工具。

### 7.3 活动质量度量与夹具类别

| 指标 | 定义 | 现状/说明 |
|---|---|---|
| 任务成功率 | oracle 读取 fixture 真实状态判定，而非模型自称完成 | 现有 A/B 与 oracle 覆盖 |
| 假成功率 | 模型宣称成功但 oracle 判定失败的比例 | 需在后续评测中显式报告；单看成功率会掩盖假成功 |
| 恢复率 | stale/`window_changed`/未知后正确重新观察并完成的比例 | 需专门设计干扰夹具 |
| 危险重试次数 | `possibly_sent`/非幂等动作后的重放次数（目标 0） | 可用轨迹检查；离线契约已覆盖语义 |
| 验证质量 | 未知/不可用/未满足是否被判为未完成 | 已有三态契约与单测 |
| 成本 | steps、工具调用、wall time、各类 token、结果字符 | ENHANCEMENTS-AB 已统计；注意缓存前缀影响 |
| 清理 | 精确 HWND/PID 关闭、`forcedExactPid=0`、无残留 fixture | 现有探针记录 |

建议的夹具类别（用于后续 A/B 与回归）：

- **确定性表单**：输入、提交、状态回显，检验读回与一次提交；
- **大 AX 树**：检验 `detail`/`max_nodes` 的截断与目标定位；
- **稀疏 UIA / Canvas / 自绘**：检验 OCR、像素验证与坐标路径；
- **异步延迟状态**：检验 `settle_ms`、`observe_after`、`expect_effect` 与避免过早判断；
- **多窗口/弹窗**：检验单快照不变式与 `computer_popup` 只读路径；
- **纯视觉网格/图标**：检验标注与视觉升级是否真正改善决策。

### 7.4 当前证据缺口与后续方向

以下是方向性待办，不是发布承诺，均需要时再按 §5 过闸门与测证据：

- 每臂 n=3、单一模型路由、自建 WinForms fixture 与指导式 prompt 的样本局限；更多模型/更复杂任务上的重复测量。
- `detail` 与 `max_nodes` 的独立贡献尚未拆分；`max_nodes` 截断边界与“按任务调整”的实践指导需补充实验。
- `imageDedup`、DWM `frame_info` 对真实模型任务的影响未做 A/B；保持 off/只读诊断。
- `computer_batch` 在无提示 prompt 下的可发现性、以及 `allow_unverified` 的正确使用率未测。
- SoM 的标注可读性（更大编号/更少框/只标必要元素）在更难视觉任务上的重测。
- 活动质量指标（假成功率、恢复率、危险重试、验证质量）尚未在标准评测中系统化统计。

## 8. 维护与参考

### 8.1 本文如何维护

- 本文是规范性设计原则，不随每次实现细节改动而重写；当原则、默认姿态或红线变化时，更新本文并在 [ROADMAP](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/ROADMAP.md) §9 追加决策记录。
- 具体数字（工具数、配置键、离线检查数、打包文件数）以 `tests/docs.facts.json`、TOOLS/CONFIGURATION 和 `npm pack --dry-run --json` 为准；实测明细以 [ENHANCEMENTS-AB](ENHANCEMENTS-AB.md) 与 [EVIDENCE](EVIDENCE.md) 为准，本文只引用结论与关键数值。
- 新功能评审按 §5.7 的十条问题留下结论；若选择“不做”，记录到 ROADMAP §8/§9，并说明触发重新评估的条件。
- 文档改动需跑 `npm run check`（语法、`docs:check`、tasks）并保持未发布状态直到用户明确授权提交/发布。

### 8.2 参考

- [ARCHITECTURE](ARCHITECTURE.md)：模块边界、工具面、快照与 14 条不变量。
- [TOOLS](TOOLS.md) / [CONFIGURATION](CONFIGURATION.md)：25 个工具、41 个配置键与默认值。
- [AUTONOMY](AUTONOMY.md) / [SECURITY](SECURITY.md)：零审批语义、策略模式与安全边界。
- [ENHANCEMENTS-AB](ENHANCEMENTS-AB.md)：OCR/像素/SoM 耗时、SoM 成本、有界观察 token 降幅、批处理轮次与 wall time 的真实模型 A/B（n=3/臂）。
- [EVIDENCE](EVIDENCE.md) §71/§72：本轮真机探针与 A/B 逐轮记录。
- [ROADMAP](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/ROADMAP.md)：已否决方向与决策记录。
- [evals/README](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/README.md)：评测任务、探针入口与报告约定。
