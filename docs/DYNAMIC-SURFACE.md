# DYNAMIC-SURFACE — 动态工具面（dsh 0.3 工具更新协议）分析与实现

> 目的：核对 dsh 官方工具更新协议的真实能力与边界，复盘本插件 0.5.5 动态工具面被删除的原因，并给出/记录 opt-in 展开式工具面的设计、实现与验证。
> 读者：维护工具面/宿主兼容层、做发布决策的人。
> 状态：**已实现 opt-in 实验面 `surfaceMode=expand`（0.7.0 未发布）**。默认仍 `dispatcher`；`dispatcher` / `hybrid` 行为不变。离线契约测试 71 项通过（使用真实 `AgentToolRegistry`/`ToolStep`）；真实 dsh 0.3.0-rc.1 进程的 `tool-addition`、`Session.toolHistory()` 重启/fork 投影、PTC preset `run_code` 下一步 SDK 绑定，以及真实 dsh 0.2.2-rc.5 宿主降级均已有脚本化 mock provider 证据（§5.2，2026-12-14/15）。**2026-12-15 已按用户指定用真实 `opencode-go/deepseek-v4.1-flash`（ZCode provider_config key，未落盘）完成 3×3 真实模型缓存/成本实验**（§5.3，EVIDENCE §49）：9/9 pass；该自定义路由无 `toolUpdate` 声明（回退完整工具列表），expand 无重复步数/输入收益且总 token 更高，不能作为正面缓存证据；因此保持 opt-in、默认 `dispatcher`，不宣称缓存优化；真实 `deepseek-flash` addition-only 主路由仍未测；**2026-12-15 本机已升级 0.3.0-rc.2：完成差异审计与基础验证（工具/PTC/Session 契约无行为变化；host 探针 restart 12/12、fork 10/10、ptc 8/8，EVIDENCE §51）；真实模型 3×3 实验仍在 rc.1 上完成，rc.2 未重跑真实模型实验**。
> 证据等级：官方包源码/文档核对（本机 `dsh 0.3.0-rc.2` 与历史 `0.3.0-rc.1`；npm 全量临时安装与 tarball `0.3.0-rc.1` vs `0.3.0-rc.2` 逐文件对比）+ 本仓库历史记录 + 离线契约测试 + 临时隔离宿主 mock-provider 集成探针（2026-12-14/15；rc.2 复跑 2026-12-15）+ 真实模型 `opencode-go/deepseek-v4.1-flash` 3×3 实测（2026-12-15，回退路由，非主目标路由，在 rc.1 上完成）。
> 相关：[ARCHITECTURE](ARCHITECTURE.md) · [COMPATIBILITY](COMPATIBILITY.md) · [TOOLS](TOOLS.md) · [TESTING](TESTING.md) · [EVIDENCE](EVIDENCE.md) · [ROADMAP](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/ROADMAP.md)

## 1. 结论摘要

| 问题 | 结论 |
|---|---|
| dsh 是否提供会话中变更工具的正式机制？ | **是**。0.3 有 `AgentToolRegistry` + `ToolStep` + Session 的 `tool-addition`/`tool-removal` 历史 + `dsh-llm` 的 `projectToolUpdates`；`ToolUpdate` 分 `addition-only` 与 `in-history`。 |
| 这是 0.3.0-rc.2 才新增的“放开”吗？ | **不是**。`0.2.2-rc.1` 的 `dsh-llm`/`dsh-agent-loop`/`dsh-llm-deepseek` 已包含 `toolUpdate`/`deferLoading`/`tool-addition` 相关代码；`0.3.0-rc.1 → rc.2` 在这些包上没有该 API 的变更。0.3 更成型的是 `AgentToolRegistry`/`ToolStep`/`ctx.tools.include` 的 per-Agent 工具管理。 |
| 旧 `dynamic`（enter/exit、自动回落）能否直接恢复？ | **不能按旧语义直接恢复**。`addition-only` 不支持无代价删除（删除工具或从空集新增会重建 baseline）；新工具只在下一条模型请求生效；路由能力与缓存收益依路由而异。 |
| 是否应该把动态面改回默认？ | **不建议**。默认保持 `dispatcher`；如要重新引入，只作为 opt-in 的**展开式（append-only）**方案，先完成宿主集成测试与真机缓存测量。 |
| 本插件现在可以做什么？ | 已实现 opt-in `surfaceMode=expand`（默认模式、工具总数 23、配置键 34 均不变；0.2.2 降级 dispatcher）；离线契约测试 71 项通过；真实 dsh 0.3.0-rc.1 headless/Web（脚本化 mock provider）已验证初始 2 个可见工具、`expand` 后下一步请求工具数 25→26 含 `screen_zoom`、同一步不可直接调用、下一步执行进入插件实现；`Session.toolHistory()` 重启/fork 投影、PTC preset `run_code` 下一步 SDK 与 dsh 0.2.2-rc.5 真实宿主降级均通过（§5.2，2026-12-15）；真实 `opencode-go/deepseek-v4.1-flash` 3×3 实测 9/9 pass，但无重复收益/非 toolUpdate 路由，保持实验 opt-in、默认 `dispatcher`（§5.3/EVIDENCE §49）；0.3.0-rc.2 已完成基础兼容与 host mock 复跑（§5.2/EVIDENCE §51）。 |

## 2. 官方机制事实（本地包核对）

核对对象：本机全局与 `node_modules` 中的 `@deepseek-ai/dsh-tools` / `dsh-llm` / `dsh-agent-loop` / `dsh-llm-deepseek` / `dsh-llm-pi-ai`（当前 `0.3.0-rc.2`；2026-12-12 曾核对 `0.3.0-rc.1`），以及 npm 下载/临时全量安装的 `0.3.0-rc.1`、`0.3.0-rc.2`、`0.2.2-rc.1`、`0.2.2-rc.5` 对比。

### 2.1 Per-Agent 工具集与步骤边界

- `@deepseek-ai/dsh-tools` 的 `AgentToolRegistry`（`src/agent-tools.ts`，`@deepseek-ai/dsh-tools/pipeline` 导出）让 provider 按 Agent 维护可见工具集：
  - `registry.register(def)` 注册定义，`registry.set(agent, names)` 设置该 Agent 可见的名字集合；`ctx.tools.include(registry)` 把注册表并入 `ctx.tools`。
  - `ctx.tools.getAll(agent)` / `ToolStep.capture()` 在每个模型步骤开始前冻结该步骤声明集（`src/step.ts`）。
- 步骤边界（`dsh-tools/README.md` 与 `src/step.ts` 注释）：
  - 模型响应期间新增/替换的工具，**从下一条模型请求起**可见与可调用；
  - 当前步骤的批次调用只接受该步骤声明的定义，调用刚新增的工具会以 `UNKNOWN_TOOL` 失败；
  - 一个已声明工具若在响应期间被 provider 移除/撤下，调用也会 `UNKNOWN_TOOL`。
- PTC root 下模型面只有 `run_code`，SDK 绑定按步骤固定（`dsh-tool-registry-ptc/README.md`）：响应期间新增的绑定同样要等下一步，当前步调用失败为 `UNKNOWN_TOOL`。

### 2.2 Session 记录与 LLM 投影

- `dsh-agent-loop` 在相邻请求的声明集发生变化时记录：
  - `request/header` 变化；
  - `developer/message`，内容为 `tool-addition` / `tool-removal` 块；有新增时带 `headerSeq` 引用之前 `request/header`（历史定义跨重启、fork、surface replacement 仍可用）。
  - `Session.toolHistory()` 提供初始 `tools` 与有序 `updates`（`messageId` + 历史 header 解析出的 `additions`）。
- `dsh-llm` 的 `projectToolUpdates()`（`src/content.ts`）按路由能力投影：
  - `toolUpdate` 缺失：不支持会话中工具变更的路由——剥掉 developer 更新、发送当前完整工具列表，并去掉 `deferLoading`；工具变化仍会重写声明列表。
  - `addition-only`：初始 tools + 后续新增工具以 `deferLoading: true` 声明，靠 `tool-addition` 块激活；移除工具或把工具加到空集时 `rebaseAdditionOnlyHistory()` 重建 baseline，`tool-removal` 被忽略；未激活的声明保持 deferred。
  - `in-history`：额外保留被移除工具的定义，并支持 `tool-removal` 块在历史中按顺序生效。
  - 历史缺失或前缀省略了已记录的更新时，退回当前声明且不带 developer 更新。
- `deferLoading` 是独立的工具声明标记（`ToolSchema.deferLoading`，保留于 `defineTool()`/schema 投影/`systemPrompt` 装配），**不自动等于缓存安全**：要满足路由的更新语义并由 provider 接受。

### 2.3 路由能力矩阵

| 路由/模型 | 默认声明 | 线格式与行为 | 缓存/限制 |
|---|---|---|---|
| `dsh-llm-deepseek` · `deepseek-flash`（默认 catalog） | `systemPromptUpdate: 'in-history'`；`toolUpdate: 'addition-only'` | 新增工具以 `defer_loading: true` 声明；developer 更新转为 system 角色 `tool_addition`/`tool_removal` 块；含这些块的请求带 beta 头 `mid-conversation-tool-changes-2026-07-01` | README 明确：system prompt 变更可追加在缓存历史后，但 **“a tool-schema change still prevents reuse from the first altered token”**；缓存是否真正复用需真机实测 |
| `dsh-llm-deepseek` · `deepseek-v4-pro`（默认 catalog） | 未声明 `toolUpdate` | 按 `dsh-llm` 回退：发送完整当前工具列表、剥掉 developer 更新 | 工具变化等同于旧行为，打断缓存 |
| `dsh-llm-pi-ai` · `anthropic-messages`（需 compat） | `compat.supportsMidConvoSystemMessages: true` + `compat.supportsMidConvoToolChanges: true` → `in-history` | 顶层 `tools` 列表保持不变；变更以 system 消息里的 `toolsAdded`/`toolsRemoved` 发送；需 `inline-tools-2026-09-15` beta | 设计上为 append-only，缓存最有利；网关/端点不支持 beta 时会拒绝，需设 `supportsMidConvoToolChanges:false` 回退 |
| `dsh-llm-pi-ai` · `openai-completions` / `openai-responses` 等（需 compat） | `supportsMidConvoToolAdditions` 或 `supportsAdditionalTools`/`supportsToolSearch` → `addition-only` | 配合 provider 的增量工具能力 | 取决于端点实现；未声明则回退完整列表 |
| 其他自定义 provider / opencode 等 | 通常未声明 | 完整当前工具列表 | 旧 `dynamic` 的 0–18% 首击命中场景即属于此类/未验证路由 |
| PTC preset（`run_code`） | 模型面固定 `run_code` | 变化的是生成 SDK/提示段中的绑定，不是顶层 tools 列表 | 与顶层 `toolUpdate` 不是同一路径；必须单独验证 |

### 2.4 版本时间线核对

| 版本 | 相关包中的工具更新机制 | 说明 |
|---|---|---|
| `0.2.2-rc.1` | `dsh-llm` / `dsh-agent-loop` / `dsh-llm-deepseek` 已有 `toolUpdate`、`deferLoading`、`tool-addition`/`tool-removal` 代码与 `deepseek-flash` 的 `addition-only` 声明 | 不是 0.3 才出现 |
| `0.2.2-rc.5` | 同上 | 旧 `dynamic` 在 0.5.7（2026-11-10，当时基于 0.2.2 路径）删除；删除依据是当时的 cache 实测，不是“宿主没有协议” |
| `0.3.0-rc.1` | 2026-12-12 本地/项目基线（历史） | 新增 `AgentToolRegistry` / `ToolStep` / `ctx.tools.include/restrict` 等更明确的 per-Agent 接口 |
| `0.3.0-rc.2` | 2026-12-15 起本地实际安装/项目 devDependency 基线 | 工具更新协议相关包 diff 仅注释/文档链接与 `agent-loop.agents` 废弃配置处理，另含内置 Computer Use 设置化/profile 迁移（与本插件工具面无关）；**没有新增动态工具 API**；host 探针复跑通过（EVIDENCE §51） |

> 核对方法（可复现）：`npm pack @deepseek-ai/<pkg>@<version>` 分别解包，对比 `src/`/`lib/` 中 `toolUpdate`、`deferLoading`、`tool-addition`、`AgentToolRegistry`、`ToolStep` 的出现与差异。实施前以实际安装版本的源码与 `ctx.llm.resolveModelInfo()` 的路由能力为准。

## 3. 旧动态工具面复盘

### 3.1 0.5.5 的设计（已删除）

- 折叠态始终可见 `computer_do` + `screen_observe`；`computer_do` 的 `enter` 动作通过 `agent.ctx.tools.register(def)` 把 19 个工具注册进该会话作用域；`exit` 或连续 2 次非桌面工具调用自动 dispose 回落。
- 工具面字符数约 18846 → 3532（-81%）；当时 `verify-runtime` 16/16、真桌面 e2e 23/23（历史口径，不等于当前测试计数）。
- 实现中保留了“无 agent 作用域时退化注册到全局”的兜底；这会让没有 agent 的调用看到展开工具，属于跨会话泄漏风险。

### 3.2 0.5.7 删除依据

- 2026-11-09 实测（opencode/deepseek-v4.1-flash）：`dispatcher` 稳定面旧前缀命中 92%–99.5%；动态 enter/exit 或 lazy search 改变 tools 时首击仅 0%–18%。
- `dynamic`、`lib/surface.js` 与 `tests/surface.mjs` 在 0.5.7 删除，默认 `dispatcher` 固定；`hybrid` 作为少量热工具直出的折中保留至当前。

### 3.3 哪些结论仍成立，哪些必须重测

仍成立：
- 稳定工具面（`dispatcher` 2 个可见）仍是默认最稳方案；不依赖路由能力。
- 旧 `enter/exit` 的**移除**在 `addition-only` 路由上会触发 baseline 重建；自动回落会反复触发工具变化，缓存不可能稳定。
- 新工具只能从下一步调用；“先 enter、下一步再用”多一次模型步骤；工具面按需展开会增加状态机、Agent 隔离和测试成本。
- 若展开后不收回工具，长会话最终仍会把 21 个工具都暴露出来（只是渐进暴露）。

必须重测：
- 当时测得 0–18% 的路由与当前 `deepseek-flash`（`addition-only`）不是同一条件；`tool-addition`/`deferLoading` 是否能带来实际缓存收益，官方文档仍有相反警告，只能以真实 `usage` 数据判定。
- 旧方案用 `agent.ctx.tools.register` + dispose；在 0.3 应改为 `AgentToolRegistry.set()`，行为、步骤边界与恢复/重复会话语义都需要新测试。

## 4. 目标方案（opt-in，append-only 展开）——已实现

> 实现状态：2026-12-14 已落地代码与离线测试（`lib/dispatcher.js`、`index.js`、`tests/dynamic-surface.test.mjs`）；2026-12-15 补齐 mock-provider host 探针（restart/fork/ptc/downgrade），见 §5.2；真实模型缓存/成本实验已在 `opencode-go/deepseek-v4.1-flash` 回退路由完成（§5.3，EVIDENCE §49），结论为保持 opt-in、不默认启用。

### 4.1 目标与非目标

**目标**

1. 在模型明确需要大量细粒度桌面动作时，减少 `computer_do({action:"call", ...})` 的 JSON 包装层，让工具走直接调用。
2. 默认工具面保持 `dispatcher`，且 `hybrid` 行为不变。
3. 展开是 **per-Agent** 的、显式的、幂等的、可测试的；隐藏工具在未展开前绝不可被模型调用。
4. 所有展开工具仍走现有 `wrap()` 管线（stop 锁存、未知参数、guard、policy、repeat、回执、`ACTION_META`）。

**非目标**

- 不改默认 `surfaceMode`；不恢复旧 `enter/exit` 自动回落；不删除 `dispatcher` 路由。
- 不承诺跨所有路由的缓存优化；不把 `tool-addition` 当“缓存免费”。
- 不支持同一步展开后立刻调用刚展开的工具。
- 不在首期实现工具移除/收回（`in-history` 路由的 `collapse` 另行评估）。

### 4.2 模式与配置（已实现）

- 新增 `surfaceMode` 取值 **`expand`**（最终定名，避免与已删除的 `dynamic` 混淆）：`dispatcher` / `hybrid` 保持为稳定面，`expand` 为 opt-in 实验面。
- `expand` 的初始可见面仍为 `computer_do` + `screen_observe`；不新增工具、不改变 `toolDefinitions()` 的 23 个工具总数；不新增配置键（仍 34 键）。
- `computer_do` 在 `expand` 模式下额外接受 `action: "expand"`（默认模式 schema 不变，避免影响现有 stable 面）；可带可选 `groups`（参数 schema 枚举校验；空数组由 `resolveExpandGroups` 拒绝）：
  - `observe`: `screen_zoom`
  - `actions`: `computer_click`、`computer_double_click`、`computer_right_click`、`computer_type`、`computer_set_value`、`computer_key`、`computer_scroll`、`computer_drag`、`computer_wait`
  - `apps`: `app_list`、`app_launch`、`computer_activate`
  - `verify`: `computer_verify`、`computer_wait_for`
  - `ops`: `computer_clipboard`、`computer_menu`、`computer_hover`、`computer_stop`、`computer_resume`
  - `task`: `computer_task`
  - 共 21 个隐藏工具；省略 `groups` 等价于全部分组。
- `expand` 行为：按组累加、幂等；返回本次新增工具名（`addedTools`），并明确提示“**下一条模型请求起可直接调用；当前步骤新增调用会 UNKNOWN_TOOL，必要时先用 computer_do 路由**”。
- 展开后：新工具可被模型直接调用；未展开的隐藏工具仍经 `computer_do({action:"call"})` 路由；已经是直接可见的工具按现有规则不能再经 dispatcher 路由（提示直接调用）。
- 首期**不做自动回落，不提供回收**；`computer_do({action:"status"})` 显示 `surface=expand`、`groups`（已展开分组）与当前直接可见工具；`catalog` 只列仍隐藏工具。
- 工具数量仍为 23；配置键数不因枚举取值增加而变化。

### 4.3 状态与生命周期（已实现）

- **0.3 实现路径**：使用一个 `AgentToolRegistry` 注册全部 23 个原生工具（不含 PTC-only `computer_cua`），`ctx.tools.include(registry)` 引入；对每个 Agent 通过 `registry.set(agent, names)` 维护可见集：
  - 初始 `names` = `["computer_do","screen_observe"]`；
  - `expand` 动作把分组工具名合并进该 Agent 的 set；
  - `agent/created`、`session/event: agent-preset/selected`、`agents.list()` 初始化/恢复时同步；状态放在 apply 闭包的 per-Agent `WeakMap<Agent, Set<group>>`，不使用旧的全局 `SESSIONS` 映射；
  - 插件 `apply` 重置状态；进程重启/恢复/插件重载后回到折叠态（2026-12-15 真实 dsh 0.3.0-rc.1 headless `--session-id` 探针已验证：恢复后 `agent/created(source=resume)` 的 `Session.toolHistory()` 保留基线 + addition，下一请求回到 25 工具折叠态并记录 tool-removal，见 §5.2/EVIDENCE §47；2026-12-15 在 dsh 0.3.0-rc.2 复跑 restart 12/12 同构通过，EVIDENCE §51）。
- **PTC preset**：`computer_cua` 仍由现有独立 `AgentToolRegistry` 管理且只对 PTC preset 可见；展开工具在 PTC root 下表现为 `run_code` SDK 绑定（下一步生效）。离线已验证两套注册表均可 `include` 且 Standard/PTC 可见集互不污染（`dynamic-surface` D1-D6）；真实 0.3 PTC `run_code` 的下一步 SDK 绑定已于 2026-12-15 用临时 Web profile + mock provider 验证（根仅 `run_code`；下一步 `tools.screen_zoom` 为 function 且进入插件实现，见 §5.2/EVIDENCE §47）；**缓存行为仍未验证**（§5.3 ENV）。首期不因 PTC 禁用 `expand`。
- **0.2.2 兼容（已定稿）**：`AgentToolRegistry` / `ToolStep` / `ctx.tools.include` 是 0.3 API；0.2.2 不实现 `expand`（不恢复旧 `surface.js` 的全局兜底）。配置 `expand` 在 0.2.2 下 apply 记录 warning + **降级为 `dispatcher`**，`status` 明示降级；不再报错退出。
- **回执**：`expand` 成功返回 `{ok:true, surface:'expand', groups, addedTools, effective:'next-step'}` + 紧凑文本；无新增（重复 expand）返回 `effective:'already-expanded'` 而非错误；未知 group/空数组/非数组返回明确错误（未知枚举还会被 `defineTool` 参数 schema 拒绝）；非 Agent 上下文拒绝（不落全局状态）。

### 4.4 安全与不变量

1. 展开工具定义与当前 `toolDefinitions()` 完全同一对象（经 `defineTool` 包装），不绕过 `wrap()`、`guard()`、`evaluatePolicy()`、`checkRepeat()`、`computer_stop` 锁存或 `ACTION_META`（离线 B21/B31/B32/B36 覆盖）。
2. 未展开工具对 Agent 不可解析：`AgentToolRegistry.getAll(agent)` 不含它；模型直接调用是 `UNKNOWN_TOOL`（在 policy/pre-execute 之前由 ToolStep 拒绝）；不能通过 `computer_do.call` 间接绕过（`call` 仍走包装后的 def，且展开后对直接可见工具执行现有“直接调用”提示）。
3. 不新增 `userQuestions`/审批；`autonomy`、子 Agent 限制、真实指针限制保持不变。
4. 多 Agent/子 Agent 状态隔离；父 Agent 展开不影响子 Agent（离线 B19/B43/B45 覆盖；首期无显式共享）。
5. 不新增风险面/权限/文件/网络操作；`computer_do` 的 `expand` 自身不能递归路由 `computer_do`；非 Agent 调用 `expand` 明确拒绝。

### 4.5 与 PTC / 动态工具协议的关系

- `expand` 仅依赖宿主原生工具注册与 `tool-addition` 过程；不依赖 PTC。
- PTC `run_code` 的 SDK 绑定是步骤固定的；`expand` 后的下一步 SDK 会包含新绑定（离线注册表契约已验证，真实宿主待 §5.2 验证），不能承诺与 native root 相同的缓存语义。
- `ptcBridge` 的 `computer_cua` 可见性（`ptcBridge:on` + PTC preset）保持不变；两套 `AgentToolRegistry` 可同时 `include`，离线已覆盖命名无冲突与路由提示（`dynamic-surface` D1-D6）。

## 5. 验证与实验计划

### 5.1 离线测试（已实现，2026-12-14）

- `tests/dynamic-surface.test.mjs`（**71 项**，`npm test` 已接入；使用真实 `@deepseek-ai/dsh-tools/pipeline` 的 `AgentToolRegistry`/`ToolStep` + 假 events/agents）覆盖：
  - `surfaceMode` 枚举/默认值：`dispatcher`/`hybrid` 计数不变；`expand` 初始可见 2/隐藏 21、总工具 23；分组互斥覆盖 21 个隐藏工具；`resolveExpandGroups` 缺省/子集/去重/未知/空数组/非数组。
  - `expand` 行为：全部分组/子集/幂等/未知 group/非 agent 调用；`computer_do` schema 在默认模式不暴露 `expand`/`groups`，在 `expand` 模式暴露 `groups` 枚举；`status`/`catalog`/`call` 随可见集变化；回执字段通过输出 schema。
  - 工具面隔离：展开前后 `AgentToolRegistry` 名字集合与 `ToolStep` 步骤捕获边界（旧 step 看不到新增工具）；隐藏工具直接调用不可解析；展开工具仍是 `toolDefinitions()` 同一对象，仍走未知参数/guard/stop 管线；`computer_do.call` 对可见工具提示直接调用。
  - 生命周期：`agent/created`、preset 切换、已有 agent 初始化、apply 重置、多 Agent 隔离、非预设事件无副作用；PTC 两套注册表共存；0.2.2 缺 `include` 的 warning + dispatcher 降级路径。
- `tests/dispatcher.test.mjs` 更新 surfaceMode 枚举断言（`dispatcher/hybrid/expand`，仍无 `dynamic`）。
- 离线总数：**37 套 / 1205 项 / 0 失败**（`npm test`）；`npm run check` 907 项（语法 97/97）；`npm pack --dry-run --json` 106 文件（含 `docs/STRUCTURE-REVIEW.md`、`docs/CU-COMPARE.md`；无测试/探针入包）。
- 文档/事实：已同步 `tests/docs.facts.json`、`docs/TOOLS.md`、`docs/CONFIGURATION.md`、`docs/COMPATIBILITY.md`、`docs/ARCHITECTURE.md`、`docs/TESTING.md`、`VERIFICATION.md`、`docs/store-evidence.md`、`CHANGELOG.md`、`docs/EVIDENCE.md` §43。

### 5.2 宿主集成探针（dsh 0.3，**部分完成**）

> 2026-12-14 已用真实 `dsh 0.3.0-rc.1` headless 进程 + 临时隔离 `DSH_HOME` + 临时 profile（junction 当前工作树）+ 本地脚本化 OpenAI-completions mock provider 完成核心 `tool-addition` 验证（不是真实模型，不证明缓存；mock 模型声明 `input:[text]` 使 `screen_zoom` 在插件内返回 `[model_image_unsupported]` 以证明已进入实现而非宿主未知工具）。观察结果：
> - 初始请求 `tools` 25 个（host 基础工具 + `computer_do`/`screen_observe`），不含 `screen_zoom`；
> - 同一 assistant step 发出 `computer_do({action:"expand",groups:["observe"]})` + `screen_zoom(...)`：expand 回执成功（新增 1 个 `screen_zoom`），同一步 `screen_zoom` 被宿主以 `ToolNotFoundError code=UNKNOWN_TOOL` 拒绝；
> - 下一步 agent 请求 `tools` 26 个含 `screen_zoom`，直接调用 `screen_zoom` 进入插件实现并返回 `[model_image_unsupported]`（证明下一步可直接解析/执行）；
> - 未验证（当时）：真实模型路由/缓存（§5.3）、`Session.toolHistory()` 重启恢复/fork 投影、PTC preset 下 `run_code` 下一步 SDK 绑定与缓存、0.2.2 真实宿主降级、0.3.0-rc.2（当时本机仅安装 0.3.0-rc.1；后续 2026-12-15 已升级并补测 rc.2，见 §5.2 末段/EVIDENCE §51）。

> **2026-12-15 续测结果（脚本化 mock provider，不是真实模型；真实模型缓存/成本见 §5.3 的 opencode 路由实测）**：
> - `Session.toolHistory()` 重启（headless `--session-id`）：首轮 expand 后历史记录基线 25 / update addition `screen_zoom`；重启后 `agent/created(source=resume)` 的 `toolHistory()` 重建为 `tools=25` + 同一 messageId 的 addition `screen_zoom`，无 state 错误；恢复请求进入折叠态（25 工具）并记录 tool-removal developer message（additions 为空的历史更新保留）。
> - `Session.toolHistory()` fork（临时 Web profile + 真实 `session/fork` RPC）：父会话 34→35 工具（Web 内置工具 34 + expand 1）；子会话 `agent/created(source=startup)` 继承 `tools=34` + 父 addition `screen_zoom`，子会话独立折叠为 34 工具，父日志 seq 不变。
> - PTC preset（`ptcBridge:on` + `surfaceMode:expand`，Web profile）：根 header 仅 `run_code`；step 1 run_code 调用 `computer_do expand observe` 成功（`addedTools:["screen_zoom"]`、`effective:"next-step"`、本步 `typeof tools.screen_zoom === "undefined"`）；step 2 SDK 出现 `typeof tools.screen_zoom === "function"` 且调用进入插件返回 `[model_image_unsupported]`（非宿主 UNKNOWN_TOOL）；`tool/ptc-dispatch` 记录 `computer_do`/`screen_zoom`。
> - dsh 0.2.2-rc.5 真实宿主（隔离临时安装）：插件正常加载，`status` 为 `dispatcher`（2 可见/21 隐藏）+ “需要 dsh 0.3 ... 已降级为 dispatcher 稳定面”提示；`computer_do` schema 的 `action` 枚举仅 `call/catalog/status`、无 `groups`/`expand`。
> - **0.3.0-rc.2**：当时本机未安装、按用户决定暂缓；2026-12-15 已升级并复跑上述 mock 探针通过（restart 12/12、fork 10/10、ptc 8/8，EVIDENCE §51）。
>
> 以下为原定完整探针清单（rc.1 与 rc.2 均已覆盖；rc.2 复跑见上）：

在真实 `dsh 0.3.0-rc.1` 上（真实模型实验未在 rc.2 重跑）用固定 fixture 记录：
- `request/header` 变化与 `developer/message` 中的 `tool-addition` 内容/`headerSeq`；
- 展开后的下一步可见性、同一步 `UNKNOWN_TOOL` 行为；
- `Session.toolHistory()` 在重启恢复/fork 后的投影；
- 子 Agent 不受父 Agent 展开影响（或确认实际隔离模型）；
- PTC preset（`ptcBridge:on` + `run_code`）下 SDK 绑定与 `UNKNOWN_TOOL`；
- 0.2.2 上配置 `expand` 的真实降级/拒绝行为。

### 5.3 真机缓存与成本实验（2026-12-15 完成 opencode 回退路由实测；主目标路由未测）

> 2026-12-14/15 早先复核：本机 OmniGate 代理 `127.0.0.1:7866` 连接被拒（ECONNREFUSED）；按用户后续指令改用 `opencode-go/deepseek-v4.1-flash`（key 运行时从 `~/.zcode/v2/provider_config.json` 的 `opencode go 6649` 规则读取，不打印/不落盘），并用真实模型完成 3×3 矩阵（EVIDENCE §49）。

**实测结果（固定自建 WPF fixture `CUA-CACHE-AB-FIXTURE`，目标 `CUA-TARGET-7K2`，3 工具面 × 3 轮，dsh 0.3.0-rc.1 + opencode-go/deepseek-v4.1-flash）**：
- 9/9 pass（oracle 全部通过，全部只调用桌面工具）；无成功率回退。
- 中位数（每格 n=3）：dispatcher 步数 7 / wall 56.29s / 非缓存 input 3351 / cacheRead 62848 / hit 94.91% / 估算 $0.000940；hybrid 6 / 53.08s / 3651 / 57216 / 96.13% / $0.001155；expand 7 / 52.68s / 2323 / 84992 / 97.34% / $0.000853；九轮合计约 $0.012103（本地模型目录快照价格估算，非账单）。
- expand 每次只展开 `actions`（9 工具）1 次，之后直接调用 `computer_set_value`/`computer_click` 成功；展开工具定义使 total tokens 中位数 87647，高于 dispatcher 66346；hybrid r1 与 expand r1 出现冷缓存首步（hit 83.1%/77.6%），其余高命中；步数无可重复收益，单简单任务 + n=3 + 跨轮缓存冷热差异。
- 路由限制：opencode 自定义 overlay 未声明 `supportsMidConvoToolAdditions`/`toolUpdate`，按完整工具列表回退路由记录；按上方判定规则，**自定义/回退路由不能作为 "expanded works" 正面证据**。`deepseek-flash` addition-only 主路由与 `deepseek-v4-pro` 对照未跑（用户指定 opencode 通道；7866 不可用）。

**判定**：`expand` 保持 **opt-in 实验面**，默认仍 `dispatcher`；不默认启用、不宣称缓存优化。若后续要在主路由上推广/默认启用，需复跑真实 `deepseek-flash` addition-only 路由与更重桌面任务。


| 因素 | 取值 |
|---|---|
| 路由 | 主：`deepseek-official` / `deepseek-flash`（`addition-only`）；对照：`deepseek-v4-pro`（无 `toolUpdate`，回退）；如部署启用 pi-ai Anthropic 且支持 `in-history`，另测其 compat 路由 |
| 工具面 | `dispatcher`（基线）/`hybrid`/`expand`（首轮仅 expand 全量或 actions 组，按最终分组定） |
| 任务 | 固定设备/固定 fixture 的 4–6 轮桌面任务脚本（避免真实用户窗口与状态漂移）；同一模型、提示词、思考等级、路由 |
| 记录 | 每步/每轮 `usage` 中的 uncached input、cache read/hit（以实际 provider 返回字段为准）、output tokens、wall time、步数、任务 pass/fail、Session 事件 |
| 复跑 | 每格至少 3 轮；端点不可用/无 key 时记录 ENV，**不得写成 pass** |

**判定规则（实验前排期时定稿，不事后改口径）**：
- 只有宿主集成测试通过、且主目标路由（`deepseek-flash`）上 `expand` 相比 `dispatcher`/`hybrid` **没有缓存命中/成功率回退**、并在重桌面动作任务上带来可重复的步数或输入 token 收益时，才保留为 opt-in 特性；
- 若主路由缓存回退、或只在未支持 `toolUpdate` 的路由上工作、或 PTC 冲突不可控：保持 `expand` 为实验/删除，默认与文档不引入；
- `deepseek-v4-pro` 与自定义路由的回退行为单独记录，不能作为“expanded works”证据。

### 5.4 落地门槛与回滚

- 默认保持 `dispatcher`；`expand` 必须有明确实验标记、路由支持说明与回退说明。
- 回滚路径：移除 `expand` 枚举/动作/注册路径，恢复 `agent.ctx.tools.register` 旧稳定面即可；`dispatcher`/`hybrid` 代码路径不被修改以保证回滚简单。
- 真实结果只写进 [EVIDENCE](EVIDENCE.md) 对应日期节；未做的实验保持“规划/未验证”，本文与 ROADMAP 不把分析当实测。

## 6. 风险与开放问题

| 风险 | 影响 | 缓解 |
|---|---|---|
| 路由不支持 `toolUpdate` 或 `addition-only` 删除触发 baseline 重建 | 工具变化打断缓存，首击命中下降 | 默认不启用；`expand` 只增不减；按路由实测；文档标出支持矩阵 |
| DeepSeek `addition-only` 缓存收益与 README 警告不一致 | 预期收益落空 | 真机 `usage` 实验前置于发布；不达标不推广 |
| 展开需额外一步；同一步调用新工具失败 | 延迟/模型挫败/重试 | 回执明确“下一条模型请求生效”；测试覆盖；catalog/status 说明 |
| 插件重载/会话恢复/preset 切换导致展开状态漂移 | 可见面与历史不一致、缓存抖动 | per-Agent 状态 + 事件同步；恢复场景测试；必要时明确重置为折叠态 |
| PTC preset 下 SDK/提示段变化或与 `computer_cua` 注册冲突 | PTC 用户工具面异常 | 独立测试；必要时 `expand` 仅 native root 可用或默认 off |
| 0.2.2 无 `AgentToolRegistry` | 兼容范围回退/旧宿主报错 | 明示不支持或 warning+dispatcher 降级；不复活全局兜底 |
| 展开多工具增加注意力/token | 收益被成本抵消 | 分组展开、先全量再评估分组；只对重桌面任务使用 |
| 旧 `dynamic` 经验被误用为结论 | 重现缓存回归 | 本文 §3 明确旧测量条件与局限；以新实验为准 |

**开放问题（实现已定稿项 + 仍待实测项）**

1. ~~配置值最终叫 `expand` 还是复用/另起名称；`computer_do` 的 `expand` 动作是否只在 `expand` 模式 schema 中出现。~~ → 已定稿：`expand`；`expand` 动作与 `groups` 仅出现在 `expand` 模式 schema。
2. ~~默认展开全量 21 还是必须显式分组；分组边界与 catalog/status 展示。~~ → 已定稿：省略 `groups` = 全部分组；6 个分组互斥覆盖 21 个工具；`catalog` 只列仍隐藏，`status` 显示累计 `groups` 与直接可见。
3. ~~是否需要在支持 `in-history` 的路由上提供 `collapse`。~~ → 首期不做；无回收/自动回落。
4. ~~PTC preset 下 `expand` 的取舍。~~ → 离线共存已测；2026-12-15 真实 0.3 PTC `run_code` 下一步 SDK 绑定已验证（§5.2/EVIDENCE §47）；缓存仍待 §5.3；首期不禁用。
5. ~~0.2.2 上配置 `expand` 的处理。~~ → 已定稿：warning + 降级 `dispatcher`，`status` 明示。
6. `deferLoading` 是否用于静态定义或仅由 `projectToolUpdates` 自动附加；需结合路由实测而非假设（仍未测）。
7. ~~实现基线选 `0.3.0-rc.1` 还是同时验证 `0.3.0-rc.2`。~~ → devDependency 基线先为 `0.3.0-rc.1`；2026-12-15 本机升级后已升至 `0.3.0-rc.2` 并复跑基础/host mock 探针（EVIDENCE §51）；真实模型实验仍在 rc.1 上完成，未在 rc.2 重跑。

## 7. 改动清单（已落地 vs 待做）

| 文件 | 状态/改动 |
|---|---|
| `lib/dispatcher.js` | ✅ 已实现：`EXPAND_GROUPS`/`EXPAND_GROUP_NAMES`、`expandToolsForGroups`、`resolveExpandGroups`、`hiddenToolsFor`；`dispatcher`/`hybrid` 计数与行为不变 |
| `index.js` | ✅ 已实现：`surfaceMode` 枚举含 `expand`；0.3 分支创建并 `include` 全部原生定义的 `AgentToolRegistry`，按 Agent `set`；`computer_do` 的 `expand`/`catalog`/`status`/`call` 按可见集；0.2.2 warning + dispatcher 降级；回执字段与输出 schema；per-apply 参数白名单 |
| `tests/dynamic-surface.test.mjs` + `tests/dispatcher.test.mjs` | ✅ 已实现：71 项动态面测试 + 枚举断言；`tests/config.plumbing.mjs` 无需改动（无新配置键） |
| `evals/`（不进入 npm 包） | ✅ 已新增 `evals/lib/host-probe.mjs`、`evals/probe-expand-host.mjs`（restart/fork/ptc/downgrade）、`evals/probe-ptc-live.mjs`（paste/inputgap）与 `evals/probe-cache-ab.mjs`（真实模型 3×3 缓存/成本矩阵）；结果见 EVIDENCE §47/§49 |
| `docs/TOOLS.md` / `CONFIGURATION.md` / `COMPATIBILITY.md` / `ARCHITECTURE.md` / `TESTING.md` / `VERIFICATION.md` / `CHANGELOG.md` / `docs/DYNAMIC-SURFACE.md` / `docs/EVIDENCE.md` / `docs/store-evidence.md` | ✅ 已同步动作/分组/计数/限制与离线证据（EVIDENCE §43） |
| `ROADMAP.md` | ✅ C23 更新为“已实现（opt-in 实验；host 续测与 opencode 真实模型缓存实验完成，保持 opt-in；主路由未测；2026-12-15 升级 rc.2 后 host 探针复跑通过，EVIDENCE §51）” |
| `tests/docs.facts.json` | ✅ 离线 37 套 / 1205 项；工具 23 / 配置 34；pack 106（含结构收敛新增 lib 模块与 CU-COMPARE） |

## 8. 参考来源

- 本机 `@deepseek-ai/dsh-tools@0.3.0-rc.1`：`src/agent-tools.ts`、`src/step.ts`、`README.md`（工具步骤边界、`AgentToolRegistry`、`deferLoading` 保留）；`src/index.ts`（`ToolsService.include/getAll` 与冲突检查）。
- 本机 `@deepseek-ai/dsh-llm@0.3.0-rc.1`：`src/types.ts`（`ToolUpdate`、`ToolSchema.deferLoading`、`ToolHistory`）、`src/content.ts`（`projectToolUpdates`、`rebaseAdditionOnlyHistory`）、`README.md`（工具更新需要会话历史）。
- 本机 `@deepseek-ai/dsh-agent-loop@0.3.0-rc.1`：`src/agent.ts`（`ToolStep.capture`、`request/header`、`developer/message` 的 `tool-addition`/`tool-removal`）。
- 本机 `@deepseek-ai/dsh-llm-deepseek@0.3.0-rc.1`：`src/models.ts`（`deepseek-flash` 的 `toolUpdate: 'addition-only'`）、`src/serialize.ts`（`defer_loading`、`tool_addition`）、`README.md`（beta 头、KV Cache 注意）。
- 本机 `@deepseek-ai/dsh-llm-pi-ai@0.3.0-rc.1`：`src/models.ts`（`conversationUpdates`）、`src/context.ts`（`toolsAdded`/`toolsRemoved`）、`README.md`（Anthropic compat 与 `inline-tools-2026-09-15`）。
- npm tarball 对比：`@deepseek-ai/dsh-llm`、`dsh-agent-loop`、`dsh-tools`、`dsh-llm-deepseek` 的 `0.2.2-rc.1`、`0.2.2-rc.5`、`0.3.0-rc.1`、`0.3.0-rc.2`。
- 2026-12-15 在 `0.3.0-rc.2` 复核：上述工具更新协议实现无行为变化（`dsh-tools` 仅注释链接；`dsh-agent-loop` 仅 `agents` 废弃配置处理），详见 [EVIDENCE](EVIDENCE.md) §51。
- 仓库历史：`ROADMAP.md` 0.5.5/0.5.7 条目与决策记录；`docs/EVIDENCE.md` §27（2026-11-09/10 工具面测量）、§43（2026-12-14 离线实现）；旧 `lib/surface.js`（git 历史）。
- 本仓库实现：`lib/dispatcher.js`（`EXPAND_GROUPS`/`resolveExpandGroups`）、`index.js`（`supportsAgentScopedTools`/`expandForAgent`/`syncExpandAgent`/`metaToolDefs`）、`tests/dynamic-surface.test.mjs`。
