# DYNAMIC-SURFACE — 动态工具面（dsh 0.3 工具更新协议）与 opt-in 展开面

> 目的：说明 dsh 官方工具更新协议的能力与边界、旧 `dynamic` 工具面被删除的原因，以及当前 opt-in 实验面 `surfaceMode=expand` 的设计、实现与实测状态。
> 读者：维护工具面/宿主兼容层的维护者、做发布/启用决策的人、审查缓存与成本影响的评测者。
> 状态：当前实现（最后核对 2026-12-27，dsh `0.4.0-rc.1` 基线；alpha.1 历史基线；EVIDENCE §81）；`surfaceMode=expand` 为 opt-in 实验面，默认仍为 `dispatcher`。
> 相关：[TOOLS](TOOLS.md) · [CONFIGURATION](CONFIGURATION.md) · [COMPATIBILITY](COMPATIBILITY.md) · [ARCHITECTURE](ARCHITECTURE.md) · [TESTING](TESTING.md) · [EVIDENCE](EVIDENCE.md) · [ROADMAP](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/ROADMAP.md)。

## 1. 结论摘要

| 问题 | 结论 |
|---|---|
| dsh 是否提供会话中变更工具的正式机制？ | **是**。dsh 0.3 有 `AgentToolRegistry` + `ToolStep` + Session 的 `tool-addition`/`tool-removal` 历史 + `dsh-llm` 的 `projectToolUpdates`；`ToolUpdate` 分 `addition-only` 与 `in-history`。 |
| 这是 0.3.0-rc.2 才新增的吗？ | **不是**。`0.2.2-rc.1` 的 `dsh-llm`/`dsh-agent-loop`/`dsh-llm-deepseek` 已包含 `toolUpdate`/`deferLoading`/`tool-addition` 相关代码；0.3 更成型的是 `AgentToolRegistry`/`ToolStep`/`ctx.tools.include` 的 per-Agent 工具管理。0.3.0-rc.1 → rc.2 在这些包上没有该 API 的行为变化。 |
| 旧 `dynamic`（enter/exit、自动回落）能否直接恢复？ | **不能按旧语义直接恢复**。`addition-only` 不支持无代价删除（删除工具或从空集新增会重建 baseline）；新工具只在下一条模型请求生效；路由能力与缓存收益依路由而异。 |
| 是否应该把动态面改回默认？ | **不建议**。默认保持 `dispatcher`；动态面只作为 opt-in 的展开式（append-only）实验面存在。 |
| 本插件现在能做什么？ | `surfaceMode=expand`（dsh 0.3+）：初始仍 2 个稳定入口，经 `computer_do({action:"expand", groups?})` 按 Agent 追加隐藏工具（只增不减、幂等、下一步生效）；总工具数 25 不变；配置键数当时 38（现 39，新增 fastMode）；0.2.2 记录 warning 并降级为 `dispatcher`。离线 `dynamic-surface` 71 项通过；dsh 0.3.0-rc.1/rc.2/rc.3/rc.5/0.4.0-alpha.1 mock host 验证 tool-addition、`Session.toolHistory` 重启/fork、PTC 下一步 SDK 与 0.2.2 降级（[EVIDENCE](EVIDENCE.md) §47/§51/§63/§76/§77）；真实 `opencode-go/deepseek-v4.1-flash` 3×3 实测 9/9 pass，但该路由未声明 `toolUpdate`、无重复收益且总 token 更高，因此保持 opt-in、不宣称缓存收益。 |

## 2. 官方机制事实

核对对象：`@deepseek-ai/dsh-tools` / `dsh-llm` / `dsh-agent-loop` / `dsh-llm-deepseek` / `dsh-llm-pi-ai`（当前基线 `0.4.0-rc.1`；历史基线 `0.4.0-alpha.1`；曾对比 `0.3.0-rc.5`、`0.3.0-rc.3`、`0.3.0-rc.2`、`0.3.0-rc.1`、`0.2.2-rc.1`、`0.2.2-rc.5` 的 npm tarball）。

### 2.1 Per-Agent 工具集与步骤边界

- `@deepseek-ai/dsh-tools` 的 `AgentToolRegistry`（`@deepseek-ai/dsh-tools/pipeline` 导出）让 provider 按 Agent 维护可见工具集：
  - `registry.register(def)` 注册定义，`registry.set(agent, names)` 设置该 Agent 可见的名字集合；`ctx.tools.include(registry)` 把注册表并入 `ctx.tools`。
  - `ctx.tools.getAll(agent)` / `ToolStep.capture()` 在每个模型步骤开始前冻结该步骤声明集。
- 步骤边界：
  - 模型响应期间新增/替换的工具，**从下一条模型请求起**可见与可调用；
  - 当前步骤的批次调用只接受该步骤声明的定义，调用刚新增的工具会以 `UNKNOWN_TOOL` 失败；
  - 一个已声明工具若在响应期间被 provider 移除/撤下，调用也会 `UNKNOWN_TOOL`。
- PTC root 下模型面只有 `run_code`，SDK 绑定按步骤固定：响应期间新增的绑定同样要等下一步，当前步调用失败为 `UNKNOWN_TOOL`。

### 2.2 Session 记录与 LLM 投影

- `dsh-agent-loop` 在相邻请求的声明集发生变化时记录：
  - `request/header` 变化；
  - `developer/message`，内容为 `tool-addition` / `tool-removal` 块；有新增时带 `headerSeq` 引用之前 `request/header`（历史定义跨重启、fork、surface replacement 仍可用）。
  - `Session.toolHistory()` 提供初始 `tools` 与有序 `updates`（`messageId` + 历史 header 解析出的 `additions`）。
- `dsh-llm` 的 `projectToolUpdates()` 按路由能力投影：
  - `toolUpdate` 缺失：不支持会话中工具变更的路由——剥掉 developer 更新、发送当前完整工具列表，并去掉 `deferLoading`；工具变化仍会重写声明列表。
  - `addition-only`：初始 tools + 后续新增工具以 `deferLoading: true` 声明，靠 `tool-addition` 块激活；移除工具或把工具加到空集时 `rebaseAdditionOnlyHistory()` 重建 baseline，`tool-removal` 被忽略；未激活的声明保持 deferred。
  - `in-history`：额外保留被移除工具的定义，并支持 `tool-removal` 块在历史中按顺序生效。
  - 历史缺失或前缀省略了已记录的更新时，退回当前声明且不带 developer 更新。
- `deferLoading` 是独立的工具声明标记（保留于 `defineTool()`/schema 投影/`systemPrompt` 装配），**不自动等于缓存安全**：还要满足路由的更新语义并由 provider 接受。

### 2.3 路由能力矩阵

| 路由/模型 | 默认声明 | 线格式与行为 | 缓存/限制 |
|---|---|---|---|
| `dsh-llm-deepseek` · `deepseek-flash`（默认 catalog） | `systemPromptUpdate: 'in-history'`；`toolUpdate: 'addition-only'` | 新增工具以 `defer_loading: true` 声明；developer 更新转为 system 角色 `tool_addition`/`tool_removal` 块；含这些块的请求带 beta 头 `mid-conversation-tool-changes-2026-07-01` | README 明确 system prompt 追加可复用缓存，但 **“a tool-schema change still prevents reuse from the first altered token”**；真实缓存收益未测 |
| `dsh-llm-deepseek` · `deepseek-v4-pro`（默认 catalog） | 未声明 `toolUpdate` | 按 `dsh-llm` 回退：发送完整当前工具列表、剥掉 developer 更新 | 工具变化等同于旧行为，打断缓存 |
| `dsh-llm-pi-ai` · `anthropic-messages`（需 compat） | `compat.supportsMidConvoSystemMessages: true` + `compat.supportsMidConvoToolChanges: true` → `in-history` | 顶层 `tools` 列表保持不变；变更以 system 消息里的 `toolsAdded`/`toolsRemoved` 发送；需 `inline-tools-2026-09-15` beta | 设计上为 append-only；网关/端点不支持 beta 时会拒绝，需设 `supportsMidConvoToolChanges:false` 回退 |
| `dsh-llm-pi-ai` · `openai-completions` / `openai-responses` 等（需 compat） | `supportsMidConvoToolAdditions` 或 `supportsAdditionalTools`/`supportsToolSearch` → `addition-only` | 配合 provider 的增量工具能力 | 取决于端点实现；未声明则回退完整列表 |
| 其他自定义 provider / opencode 等 | 通常未声明 | 完整当前工具列表 | 真实实验中使用的 opencode 路由属于此类（回退路由） |
| PTC preset（`run_code`） | 模型面固定 `run_code` | 变化的是生成 SDK/提示段中的绑定，不是顶层 tools 列表 | 与顶层 `toolUpdate` 不是同一路径；已用 mock host 验证下一步 SDK，缓存行为未测 |

### 2.4 版本基线

| 版本 | 相关事实 |
|---|---|
| `0.2.2-rc.1` / `0.2.2-rc.5` | `dsh-llm` / `dsh-agent-loop` / `dsh-llm-deepseek` 已有 `toolUpdate`、`deferLoading`、`tool-addition`/`tool-removal` 代码与 `deepseek-flash` 的 `addition-only` 声明；旧 `dynamic` 删除时并非因为宿主没有协议 |
| `0.3.0-rc.1` | 新增 `AgentToolRegistry` / `ToolStep` / `ctx.tools.include/restrict` 等 per-Agent 接口；曾作为 host 探针与真实模型实验环境 |
| `0.3.0-rc.2` | 历史基线；工具更新协议相关包 diff 仅注释/文档链接与 `agent-loop.agents` 废弃配置处理，另含内置 CUA 设置化/profile 迁移（与本插件工具面无关）；**没有新增动态工具 API**；host 探针复跑通过（[EVIDENCE](EVIDENCE.md) §51） |
| `0.3.0-rc.3` | 历史基线；工具更新协议保持（`AgentToolRegistry`/`ToolStep`/`tool-addition` 未变）；host 探针 restart 12/12、fork 10/10、ptc 8/8、rc3 13/13 通过（[EVIDENCE](EVIDENCE.md) §63）；官方 CU 默认开启与 Chat 预设仅 `web_search`/`web_fetch` 见 §63 |
| `0.3.0-rc.5` | 历史基线；rc.3 → rc.5 仅 shell 工具 `description` 可选与 Web 终端卡片显示修复，工具更新协议相关包无源码变化；host 探针 restart 12/12、fork 10/10、ptc 8/8、rc3 13/13 通过（[EVIDENCE](EVIDENCE.md) §76） |
| `0.4.0-rc.1` | 当前 devDependency 与兼容基线（dsh-tools 0.4.0-rc.1、schemastery 3.21.0、Cordis 4.3.0；官方 CU 0.4.0-rc.1）；`AgentToolRegistry`/`ToolStep`/`ctx.tools.include`/`tool-addition`/`toolHistory` 沿用（alpha.1→rc.1 仅类型声明迁移）；宿主初始工具数 24/expand 后 26，host 探针 restart 12/12、fork 10/10、ptc 8/8、rc3 13/13、task 6/6 通过（[EVIDENCE](EVIDENCE.md) §81） |
| `0.4.0-alpha.1` | 历史基线；Cordis 4.2.2-alpha.3、subagent 移除 `outputSchema`/`structured`、Session/workspace 重构；`AgentToolRegistry`/`ToolStep`/`ctx.tools.include`/`tool-addition`/`toolHistory` 沿用；alpha 宿主初始工具数 24/expand 后 26，host 探针 restart 12/12、fork 10/10、ptc 8/8、rc3 13/13、task 6/6 通过（[EVIDENCE](EVIDENCE.md) §77） |

## 3. 旧动态工具面复盘

### 3.1 旧设计（已删除）

- 折叠态始终可见 `computer_do` + `screen_observe`；`computer_do` 的 `enter` 通过 `agent.ctx.tools.register(def)` 把隐藏工具注册进会话作用域；`exit` 或连续 2 次非桌面工具调用自动 dispose 回落。
- 实现保留“无 agent 作用域时退化注册到全局”的兜底；这会让没有 agent 的调用看到展开工具，属于跨会话泄漏风险。
- 2026-11-09 历史 A/B（opencode/deepseek-v4.1-flash）：`dispatcher` 稳定面旧前缀命中 92%–99.5%；动态 enter/exit 或 lazy search 改变 tools 时首击仅 0%–18%（历史测量见 [EVIDENCE](EVIDENCE.md) §27）。该结果属于旧实现/旧路由，不直接外推到 `addition-only` 路由。
- `dynamic`、旧 `lib/surface.js` 与旧 `tests/surface.mjs` 已删除，默认 `dispatcher` 固定；`hybrid` 作为少量热工具直出的折中保留。

### 3.2 仍然成立的约束

- 稳定工具面（`dispatcher` 2 个可见）仍是最稳默认，不依赖路由能力。
- 旧 `enter/exit` 的**移除**在 `addition-only` 路由上会触发 baseline 重建；自动回落反复触发工具变化，缓存不可能稳定。
- 新工具只能从下一步调用；“先 enter、下一步再用”多一次模型步骤；按需展开增加状态机、Agent 隔离与测试成本。
- 若展开后不收回工具，长会话最终仍会把 23 个隐藏工具都暴露出来（只是渐进暴露）。

## 4. 当前实现：`surfaceMode=expand`

### 4.1 目标与非目标

**目标**

1. 在模型明确需要大量细粒度桌面动作时，减少 `computer_do({action:"call", ...})` 的 JSON 包装层，让工具走直接调用。
2. 默认工具面保持 `dispatcher`，`hybrid` 行为不变。
3. 展开是 **per-Agent**、显式、幂等、可测试的；隐藏工具在未展开前不可被模型调用。
4. 所有展开工具仍走现有 `wrap()` 管线（stop 锁存、未知参数、guard、policy、repeat、回执、`ACTION_META`）。

**非目标**

- 不改默认 `surfaceMode`；不恢复旧 `enter/exit` 自动回落；不删除 `dispatcher` 路由。
- 不承诺跨所有路由的缓存优化；不把 `tool-addition` 当“缓存免费”。
- 不支持同一步展开后立刻调用刚展开的工具。
- 当前实现不提供工具移除/收回（`in-history` 路由的 `collapse` 未实现）。

### 4.2 模式、配置与分组

- `surfaceMode` 取值：`dispatcher`（默认）/`hybrid`（稳定面）/`expand`（opt-in 实验面）。
- `expand` 初始可见面仍是 `computer_do` + `screen_observe`；不新增工具、不改变 `toolDefinitions()` 的 25 个工具总数；新增 4 个配置键（当时共 38 键，均为 opt-in/诊断/保护；后续新增 opt-in `fastMode` 后当前共 39 键）。
- `computer_do` 在 `expand` 模式下额外接受 `action: "expand"`（默认模式 schema 不变）；可带可选 `groups`（参数 schema 枚举校验；空数组由 `resolveExpandGroups` 拒绝）：

| 分组 | 工具（互斥覆盖 23 个隐藏工具） |
|---|---|
| `observe` | `screen_zoom`、`computer_popup` |
| `actions` | `computer_click`、`computer_double_click`、`computer_right_click`、`computer_type`、`computer_set_value`、`computer_key`、`computer_scroll`、`computer_drag`、`computer_batch`、`computer_wait` |
| `apps` | `app_list`、`app_launch`、`computer_activate` |
| `verify` | `computer_verify`、`computer_wait_for` |
| `ops` | `computer_clipboard`、`computer_menu`、`computer_hover`、`computer_stop`、`computer_resume` |
| `task` | `computer_task` |

- 省略 `groups` = 全部分组；未知 group/空数组/非数组返回明确错误且不做部分应用（未知枚举还会被 `defineTool` 参数 schema 拒绝）。
- 回执：成功返回 `{ok:true, surface:'expand', groups, addedTools, effective:'next-step'}` + 紧凑文本；无新增（重复 expand）返回 `effective:'already-expanded'` 而非错误；并提示“下一条模型请求起可直接调用；当前步骤新增调用会 `UNKNOWN_TOOL`，必要时先用 `computer_do` 路由”。
- 展开后：新工具可被模型直接调用；未展开的隐藏工具仍经 `computer_do({action:"call"})` 路由；已直接可见的工具按现有规则不能再经 dispatcher 路由（提示直接调用）。
- 无自动回落/回收；`computer_do({action:"status"})` 显示 `surface=expand`、累计 `groups` 与当前直接可见工具；`catalog` 只列仍隐藏工具。

### 4.3 状态与生命周期

- **0.3 实现路径**：用一个 `AgentToolRegistry` 注册全部 23 个原生工具（不含 PTC-only `computer_cua`），`ctx.tools.include(registry)` 引入；对每个 Agent 通过 `registry.set(agent, names)` 维护可见集：
  - 初始 `names = ["computer_do","screen_observe"]`；
  - `expand` 动作把分组工具名合并进该 Agent 的可直接可见集合；
  - `agent/created`、`session/event: agent-preset/selected`、`agents.list()` 初始化/恢复时同步；
  - 状态在 `lib/surface-expand.js` 的 per-Agent `WeakMap<Agent, Set<group>>`，不落全局 `SESSIONS` 映射；
  - 插件 `apply` 重置状态；进程重启/恢复/插件重载后回到折叠态。
- **PTC preset**：`computer_cua` 由独立 `AgentToolRegistry` 管理且只对 PTC preset 可见；展开工具在 PTC root 下表现为 `run_code` SDK 绑定（下一步生效）。两套注册表可同时 `include`，Standard/PTC 可见集互不污染（离线 `dynamic-surface` D1-D6）；0.3 PTC 的下一步 SDK 绑定已用 mock host 验证（§5.2），缓存行为未验证；`expand` 不禁用 PTC。
- **0.2.2 兼容**：`AgentToolRegistry` / `ToolStep` / `ctx.tools.include` 是 0.3 API；0.2.2 不实现 `expand`（不恢复旧 `surface.js` 的全局兜底）。配置 `expand` 在 0.2.2 下 apply 记录 warning 并**降级为 `dispatcher`**，`status` 明示降级；不报错退出。
- **非 Agent 上下文**：拒绝 `expand` 并提示 per-Agent 语义，不落全局状态。
- **回执形状**：`addedTools` 为本次新增工具名；`groups` 为累计分组；`effective` 为 `next-step` 或 `already-expanded`；未知/非法输入返回 `ok:false`。

### 4.4 安全与不变量

1. 展开工具定义与当前 `toolDefinitions()` 完全同一对象（经 `defineTool` 包装），不绕过 `wrap()`、`guard()`、`evaluatePolicy()`、`checkRepeat()`、`computer_stop` 锁存或 `ACTION_META`。
2. 未展开工具对 Agent 不可解析：`AgentToolRegistry.getAll(agent)` 不含它；模型直接调用是 `UNKNOWN_TOOL`（在 policy/pre-execute 之前由 ToolStep 拒绝）；不能通过 `computer_do.call` 间接绕过（`call` 仍走包装后的 def，且展开后对直接可见工具执行现有“直接调用”提示）。
3. 不新增 `userQuestions`/审批；`autonomy`、子 Agent 限制、真实指针限制保持不变。
4. 多 Agent/子 Agent 状态隔离；父 Agent 展开不影响子 Agent；无显式共享。
5. 不新增风险面/权限/文件/网络操作；`computer_do` 的 `expand` 自身不能递归路由 `computer_do`；非 Agent 调用 `expand` 明确拒绝。

### 4.5 与 PTC / 动态工具协议的关系

- `expand` 仅依赖宿主原生工具注册与 `tool-addition` 过程；不依赖 PTC。
- PTC `run_code` 的 SDK 绑定是步骤固定的；`expand` 后的下一步 SDK 会包含新绑定（mock host 已验证），不能承诺与 native root 相同的缓存语义。
- `ptcBridge` 的 `computer_cua` 可见性（`ptcBridge:on` + PTC preset）保持不变；两套注册表共存已覆盖命名无冲突与路由提示。

## 5. 验证与实验状态

### 5.1 离线测试

- `tests/dynamic-surface.test.mjs`（**71 项**，`npm test` 已接入；使用真实 `@deepseek-ai/dsh-tools/pipeline` 的 `AgentToolRegistry`/`ToolStep` + 假 events/agents）覆盖：
  - `surfaceMode` 枚举/默认值：`dispatcher`/`hybrid` 计数不变；`expand` 初始可见 2/隐藏 23、总工具 25；分组互斥覆盖 23 个隐藏工具；`resolveExpandGroups` 缺省/子集/去重/未知/空数组/非数组。
  - `expand` 行为：全部分组/子集/幂等/未知 group/非 agent 调用；`computer_do` schema 在默认模式不暴露 `expand`/`groups`，在 `expand` 模式暴露 `groups` 枚举；`status`/`catalog`/`call` 随可见集变化；回执字段通过输出 schema。
  - 工具面隔离：展开前后 `AgentToolRegistry` 名字集合与 `ToolStep` 步骤捕获边界（旧 step 看不到新增工具）；隐藏工具直接调用不可解析；展开工具仍是 `toolDefinitions()` 同一对象，仍走未知参数/guard/stop 管线；`computer_do.call` 对可见工具提示直接调用。
  - 生命周期：`agent/created`、preset 切换、已有 agent 初始化、apply 重置、多 Agent 隔离、非预设事件无副作用；PTC 两套注册表共存；0.2.2 缺 `include` 的 warning + dispatcher 降级路径。
- `tests/dispatcher.test.mjs` 覆盖 surfaceMode 枚举断言（`dispatcher/hybrid/expand`，无 `dynamic`）。
- 当前离线基线（2026-12-29 工作树）：42 套 / 1537 项 / 0 失败；`npm run check` 通过（语法 127/127、docs:check 16、tasks 907）；`npm pack --dry-run --json` 131 文件（无测试/探针入包）；dsh 0.4.0-rc.1 真机：`release-live` 85/85（runtime 18/18、features 17 项、safety 14/14、notepad 36/36；EVIDENCE §117）、`verify-runtime` MCP+CLI 18/18、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13 / task 6/6（EVIDENCE §81）；alpha.1 复跑见 EVIDENCE §77；rc.5 复跑 §76；rc.3 全量记录（含 oracle/perf）见 EVIDENCE §63/§75。

### 5.2 宿主集成探针（dsh 0.3 mock provider）

使用真实 dsh 进程 + 临时隔离 `DSH_HOME`/profile + 本地脚本化 OpenAI-completions mock provider（不是真实模型，不证明缓存）：

| 探针 | 宿主 | 结果与观察 |
|---|---|---|
| tool-addition / restart | dsh 0.3.0-rc.1；rc.2/rc.3/rc.5/alpha.1/rc.1 复跑 | 初始请求 24 工具（alpha.1/rc.1；rc.5 为 25；`computer_do`/`screen_observe` 在、无 `screen_zoom`）；expand observe 后下一步请求 26 工具（rc.5 为 27；含 `screen_zoom`、`computer_popup`）；同一 assistant step 调用新增工具被宿主以 `UNKNOWN_TOOL` 拒绝；下一步直接调用进入插件实现返回 `[model_image_unsupported]`（非宿主未知工具）（EVIDENCE §76/§77/§81） |
| `Session.toolHistory()` 重启 | rc.1（12/12）；rc.2/rc.3/rc.5/alpha.1 复跑（12/12） | 首轮后历史记录基线 24（alpha.1；rc.5 为 25）+ addition `screen_zoom`/`computer_popup`（同一 messageId）；进程退出后 `--session-id` 重启，`agent/created(source=resume)` 重建 `tools=24` + addition，无 state 错误；恢复请求回到折叠态 24 工具并记录 tool-removal，`additions:[]` 保留（EVIDENCE §77） |
| `Session.toolHistory()` fork | rc.1 Web（10/10）；rc.2/rc.3/rc.5/alpha.1 复跑（10/10） | alpha.1 Web standard 基线 34 → 父 expand observe 后 36 工具含 `screen_zoom`/`computer_popup`；子会话继承 `tools=34` + 父 addition，子会话独立折叠为 34 工具；父日志末 seq 不变；rc.5 基线 35 → 37 亦通过（EVIDENCE §76/§77） |
| PTC `run_code` 下一步 SDK | rc.1（8/8）；rc.2/rc.3/rc.5/alpha.1 复跑（8/8） | 根 `request/header` 仅 `run_code`；step 1 `computer_do expand observe` 成功（`addedTools:["screen_zoom"]`、`effective:"next-step"`、本步 `typeof tools.screen_zoom === "undefined"`）；step 2 `typeof tools.screen_zoom === "function"`，调用进入插件实现返回 `[model_image_unsupported]`；`tool/ptc-dispatch` 记录 `computer_do`/`screen_zoom` |
| rc.3+ Chat 预设 / 官方 provider | dsh 0.3.0-rc.3、rc.5、0.4.0-alpha.1 与 0.4.0-rc.1（13/13） | Chat 预设模型工具仅 `web_fetch`（allowlist 子集；mock 路由非 search-ready 故 `web_search` 被上游 readiness 隐藏），无插件/官方 CUA 工具；默认 `Provider：dsh-cua` 冲突提示（rc.1 文案含 `0.4.0-alpha.1 起（含 0.4.0-rc.1）`）；`ui-cua.enabled:false` 后无提示且 hybrid 面 7 个可见工具正常（EVIDENCE §63/§76/§77/§81） |
| `computer_task` 真实委派 | dsh 0.4.0-alpha.1 与 0.4.0-rc.1（6/6） | 真实 `subagents.startActivation` 启动子 Agent，parent→child→parent 3 次 mock 请求；alpha/rc 无 `outputSchema`/`structured`，插件从最终 `output` 解析 JSON，回执标注未经宿主 schema 校验且子 Agent 同级能力（EVIDENCE §77/§81） |
| 0.2.2 真实宿主降级 | dsh 0.2.2-rc.5 隔离安装（8/8） | 插件正常加载；`computer_do status` 返回 `dispatcher`（2 可见/21 隐藏）+“需要 dsh 0.3 ... 已降级为 dispatcher 稳定面”提示；`computer_do` schema 的 `action` 枚举仅 `call/catalog/status`、无 `groups`/`expand`；首请求工具数 25 |

记录见 [EVIDENCE](EVIDENCE.md) §47（rc.1 与 0.2.2-rc.5）、§51（0.3.0-rc.2 复跑）、§63（0.3.0-rc.3 复跑）、§76（0.3.0-rc.5）、§77（0.4.0-alpha.1 含 task 模式）与 §81（0.4.0-rc.1）。探针脚本位于 `evals/`（不进入 npm 包）：`evals/probe-expand-host.mjs`、`evals/lib/host-probe.mjs`。

### 5.3 真实模型缓存/成本实验

**环境与矩阵**：自建 WPF fixture（固定标题 `CUA-CACHE-AB-FIXTURE`，目标文本 `CUA-TARGET-7K2`），3 个工具面（`dispatcher`/`hybrid`/`expand`）× 3 轮，dsh 0.3.0-rc.1 + `opencode-go/deepseek-v4.1-flash`（key 仅运行时注入子进程，不打印/不落盘）。实测见 [EVIDENCE](EVIDENCE.md) §49。

- **结果**：9/9 pass，oracle 全部通过，所有运行只调用桌面工具；expand 每轮只展开 `actions` 一次，之后直接调用 `computer_set_value`/`computer_click` 成功。
- **关键观察（中位数，n=3）**：dispatcher 步数 7、总 token 66346、cache hit 94.91%；hybrid 步数 6、总 token 69362、cache hit 96.13%；expand 步数 7、总 token 87647、cache hit 97.34%。expand 没有可重复的步数/输入收益，总 token 更高；九轮合计估算约 $0.012103（本地模型目录快照价格估算，非账单）。
- **路由限制**：`opencode-go` 自定义 overlay 未声明 `supportsMidConvoToolAdditions`/`toolUpdate`，按完整工具列表回退路由记录；按实验判定规则，自定义/回退路由**不能作为“expanded works”的正面证据**。
- **未测/ENV**：DeepSeek 官方 `deepseek-flash`（`addition-only`）主路由与 `deepseek-v4-pro` 对照尚无有效模型结果：2026-12-16 官方 smoke 因账户 `QUOTA: Insufficient Balance` 在首个请求处 ENV（EVIDENCE §65）；真实 opencode 实验在 dsh 0.3.0-rc.1 上完成，未在 0.3.0-rc.2/rc.3 重跑。
- **官方主路由 probe 就绪与 smoke（2026-12-16）**：`evals/probe-cache-ab.mjs` 已支持 `--provider deepseek-official --models deepseek-flash,deepseek-v4-pro --tasks light,heavy --capture-wire`；官方 `deepseek-flash` 1 轮 light smoke 在首个模型请求处因 `dsh: QUOTA: Insufficient Balance` 返回 ENV（无模型步数/工具调用/oracle；wire 捕获到初始 `/v1/messages` 请求、26 工具、无 deferred/beta；fixture 与 host 清理均通过），按规则停止，未执行正式矩阵或 v4-pro 对照。
- **判定**：`expand` 保持 **opt-in 实验面**，默认仍 `dispatcher`；不默认启用、不宣称缓存收益。

### 5.4 判定与回滚

- 默认保持 `dispatcher`；`expand` 必须有明确实验标记、路由支持说明与回退说明。
- 若后续要在主路由推广/默认启用，需在支持 `toolUpdate` 的主路由（`deepseek-flash` `addition-only`）与更重桌面任务上复跑：只有宿主集成通过、无缓存命中/成功率回退、并带来可重复步数或输入 token 收益时才考虑保留为默认或主推特性。
- 回滚路径：移除 `expand` 枚举/动作/注册路径，恢复 `dispatcher`/`hybrid` 稳定面即可；`dispatcher`/`hybrid` 代码路径不被修改以保证回滚简单。
- 真实结果只写进 [EVIDENCE](EVIDENCE.md) 对应日期节；未做的实验保持“未验证”，不把分析当实测。

## 6. 风险与开放问题

| 风险 | 影响 | 缓解 |
|---|---|---|
| 路由不支持 `toolUpdate` 或 `addition-only` 删除触发 baseline 重建 | 工具变化打断缓存，首击命中下降 | 默认不启用；`expand` 只增不减；按路由实测；文档标出支持矩阵 |
| DeepSeek `addition-only` 缓存收益与 README 警告不一致 | 预期收益落空 | 主路由真实 `usage` 实验前置于推广；不达标不推广 |
| 展开需额外一步；同一步调用新工具失败 | 延迟/模型挫败/重试 | 回执明确“下一条模型请求生效”；测试覆盖；catalog/status 说明 |
| 插件重载/会话恢复/preset 切换导致展开状态漂移 | 可见面与历史不一致、缓存抖动 | per-Agent 状态 + 事件同步；恢复场景测试；恢复后回到折叠态并记录 tool-removal |
| PTC preset 下 SDK/提示段变化或与 `computer_cua` 注册冲突 | PTC 用户工具面异常 | 独立注册表与离线共存测试；mock host 验证下一步 SDK；缓存未测 |
| 0.2.2 无 `AgentToolRegistry` | 兼容范围回退/旧宿主报错 | warning + dispatcher 降级，`status` 明示；不复活全局兜底 |
| 展开多工具增加注意力/token | 收益被成本抵消 | 分组展开；只对重桌面任务使用；实测总 token 已上升 |
| 旧 `dynamic` 经验被误用为结论 | 重现缓存回归 | §3 明确旧测量条件与局限；以新实验为准 |

**开放问题（当前未验证项）**

1. DeepSeek 官方 `deepseek-flash` `addition-only` 主路由的缓存/成本收益；`deepseek-v4-pro` 对照未测。
2. `deferLoading` 是否用于静态定义或仅由 `projectToolUpdates` 自动附加；需结合路由实测而非假设。
3. PTC preset 下 `expand` 的缓存语义未测；已用 mock host 验证下一步 SDK 绑定与 `UNKNOWN_TOOL` 边界。
4. `in-history` 路由上的 `collapse`/回收未实现；当前只增不减，长会话最终暴露全部 23 个隐藏工具。
5. 真实模型实验未在 dsh 0.3.0-rc.2/rc.3/rc.5/0.4.0-alpha.1 重跑（这些版本已跑 host mock 探针，见 EVIDENCE §51/§63/§76/§77）。

## 7. 实现文件与当前状态

| 文件 | 当前状态 |
|---|---|
| `lib/dispatcher.js` | `SURFACE_MODES` 含 `expand`；`EXPAND_GROUPS`/`EXPAND_GROUP_NAMES`、`expandToolsForGroups`、`resolveExpandGroups`、`hiddenToolsFor`；`dispatcher`/`hybrid` 行为不变 |
| `lib/surface-expand.js` | per-Agent 展开状态机：`WeakMap<Agent, Set<group>>`、`expand`、`syncAgent`、`visibleForAgent`、`expandedGroupsOf`；非 Agent 拒绝；不落全局状态 |
| `lib/toolCatalog.js` | 工具元数据单一来源；生成 6 个分组，互斥覆盖 23 个隐藏工具 |
| `index.js` | `surfaceMode` 枚举含 `expand`；0.3 分支创建并 `include` 全部原生定义的 `AgentToolRegistry`，按 Agent `set`；`computer_do` 的 `expand`/`catalog`/`status`/`call` 按可见集；0.2.2 warning + dispatcher 降级；回执字段与输出 schema |
| `tests/dynamic-surface.test.mjs` / `tests/dispatcher.test.mjs` | 71 项动态面测试 + 枚举断言；`tests/config.plumbing.mjs` 无需改动（无新配置键） |
| `evals/`（不进入 npm 包） | `evals/lib/host-probe.mjs`（安全 junction 清理）、`evals/probe-expand-host.mjs`（restart/fork/ptc/rc3/task/downgrade）、`evals/probe-cache-ab.mjs`（官方/opencode 路由、多模型、light/heavy 任务、wire 捕获）；记录见 [EVIDENCE](EVIDENCE.md) §47/§49/§51/§63/§65/§76/§77 |
| `docs/` 与发布记录 | 工具面/配置/兼容/测试/验证/证据/CHANGELOG 已同步；事实基线由 `tests/docs.facts.json` 与 `npm run check` 校验 |

## 8. 参考来源

- 当前 `@deepseek-ai/dsh-tools@0.4.0-rc.1`：`AgentToolRegistry`、`ToolStep`、`ctx.tools.include/getAll`、`deferLoading` 保留；历史基线 `0.4.0-alpha.1`，历史对比 `0.3.0-rc.5`、`0.3.0-rc.3`、`0.3.0-rc.2`、`0.3.0-rc.1`、`0.2.2-rc.1`、`0.2.2-rc.5` 的对应包。
- 当前 `@deepseek-ai/dsh-llm@0.4.0-rc.1`：`ToolUpdate`、`ToolSchema.deferLoading`、`ToolHistory`、`projectToolUpdates`、`rebaseAdditionOnlyHistory`。
- 当前 `@deepseek-ai/dsh-agent-loop@0.4.0-rc.1`：`ToolStep.capture`、`request/header`、`developer/message` 的 `tool-addition`/`tool-removal`；rc.2 差异见 [EVIDENCE](EVIDENCE.md) §51，rc.3/rc.5/alpha.1/rc.1 host 探针复跑见 §63/§76/§77/§81。
- `@deepseek-ai/dsh-llm-deepseek`：`deepseek-flash` 的 `toolUpdate: 'addition-only'`、`defer_loading`、`tool_addition` 与 README 的 KV Cache 警告；`deepseek-v4-pro` 未声明 `toolUpdate`。
- `@deepseek-ai/dsh-llm-pi-ai`：`conversationUpdates`、`toolsAdded`/`toolsRemoved` 与 Anthropic compat/beta 说明。
- 仓库记录：[EVIDENCE](EVIDENCE.md) §27（旧工具面测量）、§43（离线实现）、§47/§51（host 探针）、§49（真实模型实验）；[ROADMAP](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/ROADMAP.md) 的 0.5.5/0.5.7 决策与 C23 状态；[CHANGELOG](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/CHANGELOG.md) 版本历史。
- 本仓库实现：`lib/dispatcher.js`、`lib/surface-expand.js`、`lib/toolCatalog.js`、`index.js`、`tests/dynamic-surface.test.mjs`。
