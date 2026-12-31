# STRUCTURE-REVIEW — 结构复杂度审查与收敛记录

> 目的：把 2026-12-14 全仓结构审查与 2026-12-15 复审的问题、根因、修复与分阶段收敛记录固化成可追溯文档，避免后续功能继续堆在耦合点上。
> 读者：维护者、要改运行时/工具面/PTC 层的人、发布决策者。
> 状态：研究分析与实施记录（2026-12-14 阶段 0–4 已实施；2026-12-15 优化后复审与修复已实施，见 §11；2026-12-29 增量结构复审与边界收敛见 §12，当前基线 `npm test` 42 套 / 1512 项、`npm run check` 907 项（语法 125/125）、`docs:check` 16 项、`npm pack` 131 文件）。
> 相关：[ARCHITECTURE](ARCHITECTURE.md) · [RUNTIME-PIPELINE](RUNTIME-PIPELINE.md) · [AUTONOMY](AUTONOMY.md) · [PTC](PTC.md) · [TESTING](TESTING.md) · [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md) · [EVIDENCE](EVIDENCE.md) · [ROADMAP](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/ROADMAP.md)

## 1. 结论摘要

| 问题 | 2026-12-14 审查结论 | 当前状态（2026-12-15） |
|---|---|---|
| 项目是否已经“屎山化”？ | 不是。模块边界（`lib/driver/`、快照、回执、策略、PTC 协议/对象层）清楚，import 图无环；回执真实性、离线测试与文档/计数门禁是明显优点。 | 保持；新增 `lib/lifecycle.js` 与中性 `lib/request-scope.js` 后依赖方向仍为单向。 |
| 最大风险是什么？ | 会话级状态实际是进程/模块全局（快照、降噪/差分、loopGuard、策略批准、委派预算等），多 Agent/子 Agent、并发会话、热重载会串状态。 | 已迁移 per-Agent `RuntimeState`（`WeakMap<Agent>` + `AsyncLocalStorage`）；移除 `lastActive` 回退；`apply`/stop/dispose 统一清理。 |
| 已确认的正确性缺陷 | PTC `getApp`/`launchApp` 可绕过 `blockedApps`；guarded 主 Agent 批准被缓存后泄漏给子 Agent；`inputGapMs` 覆盖面与文档不一致。 | 均已修复并有回归断言（§9.1 阶段 0）。 |
| 最大维护性风险 | 巨型单文件/函数（审查时 `index.js` 1685 行、`observe.js` 1838 行、`createCuaToolDef` 978 行）；7 份重复 sidecar 启动器；工具名清单/错误契约靠多份手工列表与中文正则。 | 已拆出 config/tool-defs/pipeline/surface-expand/toolCatalog/observe 子模块/PTC 工厂；统一 `lib/sidecar.js`；结构化 `ACTION_META`；当前组合根 `index.js` 308 行、`lib/observe.js` 1073 行、`lib/ptc/tool.js` 140 行。 |
| `expand` 实现质量 | per-Agent 状态隔离、同一批包装定义、schema/guard/stop/降级测试较完整；关注输出 schema、启动时序、真机缓存。 | 默认模式输出 schema 不声明 expand 字段；`supportsAgentScopedTools` 不要求 `agents` 在 apply 时存在；host 集成与真实模型对比已完成，保持 opt-in，见 [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md)。 |
| 复审发现的新问题 | 2026-12-15 优化后复审发现持久 sidecar/MCP 代际缺陷、队列 deadline、清理缺口、状态隔离与分层债务。 | 已修复并有回归测试，见 §11。 |
| 建议顺序 | P0 正确性小修 → P1 去重/抽模块（行为不变）→ P2 per-Agent RuntimeState 与 observe/PTC 拆分。 | 阶段 0–4 全部完成；阶段 3 中 observe zoom 仍与 `screenObserve` 同文件（共享降级链），列为可接受保留项。 |

## 2. 审查基线与方法

### 2.1 初始审查基线（2026-12-14）

| 项 | 当时结果 |
|---|---|
| 生产 JS 模块 | 36 个（`index.js` + `lib/**/*.js`），约 13,458 行 |
| 最大模块 | `index.js` 1685 行、`lib/observe.js` 1838 行、`lib/actions.js` 1154 行、`lib/ptc/tool.js` 1105 行、`lib/backgroundInput.js` 846 行、`lib/ptc/protocol.js` 552 行 |
| 最大函数 | `apply()` 约 402 行、`createCuaToolDef()` 约 978 行、`humanAction()` 218 行、`screenObserve()` 153 行、`validateRequest()` 237 行、`connectCua()` 302 行 |
| import 图 | 36 个模块 **0 个循环依赖**；高扇入 `snapshot.js`/`cua.js` 各 9；高扇出 `index.js` 18、`actions.js` 13 |
| 测试/评测 | `tests/` 约 10k 行、34 套离线；`evals/` 约 60 个 `.mjs` 脚本 |
| 本地验证（审查时） | `npm test` 34 套 / 1131 项 / 0 失败；`npm run check` 907 项；`docs:check` 15 项；`pack` 78 文件 |

> 这些是审查时点数字，不代表当前规模；当前基线见 [ARCHITECTURE](ARCHITECTURE.md) §3 与 `tests/docs.facts.json`。

### 2.2 方法与限制

- 静态扫描：模块 import/export 图、模块级可变状态、`spawn` 调用点、工具名清单、导出使用情况、重复函数。
- 行为验证（纯函数，不触桌面）：用 `lib/policy.js` 的 `normalizeAutonomy`/`evaluatePolicy`/`resolvePolicyDecision` 直接验证策略绕过与批准泄漏路径。
- 审查阶段未做：重构后性能基准、真实多 Agent 并发压测、官方 DeepSeek `deepseek-flash` addition-only 主路由缓存实验。后续 mock host 探针、paste/inputGap live 与 opencode-go 真实模型 3×3 已补齐（[EVIDENCE](EVIDENCE.md) §47/§49）。
- 2026-12-15 复审基于新增的 persistent MCP transport、密码扫描持久 sidecar、PTC 请求作用域与坐标/输入链改动，增加了持久状态机时序与进程退出路径的复现检查（§11）。

## 3. 高优先级问题（正确性 / 安全）

### 3.1 P0-1：会话级状态实际是进程全局（已修复）

**当时问题**

| 状态 | 设计意图 | 当时实际作用域 |
|---|---|---|
| 当前快照 | 单会话单快照 | 全进程；`apply()` 未清空 |
| 降噪/差分/zoom/access 缓存 | 会话内复用 | 全进程；`dedupReset()` 不清 `APP_IDENTITY_CACHE` |
| loopGuard 重复点击记录 | 会话内去重 | 全进程 |
| guarded 会话批准 | 每会话一次 | 全进程、按 `app:<name>`/`pointer:real` 全局键 |
| 委派预算 `taskCalls` | 每会话上限 | 全进程 |
| 输入未确认门禁 | 跨快照输入状态 | 全进程 |

**影响**：多 Agent/子 Agent 串快照；跨会话权限/预算泄漏；热重载后旧快照在 TTL 内仍可用；`DEDUP_STATE` 无上限。

**修复**：新增 `lib/runtimeState.js`（`WeakMap<Agent, RuntimeState>` + `AsyncLocalStorage`，无上下文只读 `defaultRuntime`）；快照/输入门禁/降噪/差分/observeHistory/zoom/appIdentityCache/accessCache/loopGuard/taskCalls/lastClickTarget 迁入 RuntimeState；policy 批准缓存按 Agent 隔离；`apply` 经 `resetRuntimeState()` 换代；`DEDUP_STATE` 有 64 项上限与 TTL 淘汰。2026-12-15 复审移除 `lastActive` 回退，避免无上下文调用串到最近 Agent。

**验收**：`tests/runtime-state.test.mjs` RS1–RS11（两个 Agent 交替观察/动作互不串窗、快照 id 隔离、预算隔离、apply 重载清空、`lastClickTarget` 隔离/清零、无上下文只读 defaultRuntime、apply 注册卸载清理）。

### 3.2 P0-2：PTC 应用启动路径可绕过 `blockedApps`（已修复）

**当时问题**：`getApp` 自动启动只传 `{ bundle_id: launchPath || bundleId }` 不传 `name`；`launchApp` 把 `launchPath` 放进 `bundle_id` 且无 `launch_path` 字段；`policy.appIdentityRecord` 对 `app_launch` 只按 `name`/`args.bundle_id`/`args.launch_path` 读取，导致 `blockedApps` 的 name/path 名单均可绕过。

**修复**：`app_launch` 新增可选 `launch_path`；PTC `launchArgsFor` 与 `getApp` 自动启动共用同一构造，同时传 `name`/`bundle_id`/`launch_path`；policy 对路径形状 `bundle_id` 做 `launchPath` 兼容映射；`name`/`aumid:`/`path:` 三类名单测试覆盖（`policy.test` P27–P28、`ptc.test` E31/E32b–E32e）。

### 3.3 P0-3：guarded 主 Agent 批准被缓存后泄漏给子 Agent（已修复）

**当时问题**：`resolvePolicyDecision()` 先查全局 `sessionDecisions` 缓存，命中 `allow` 直接允许，之后才判断 `origin === 'subagent'`；缓存键不含 Agent。

**修复**：`origin === 'subagent'` 检查提前到缓存命中前，敏感应用子 Agent 直接 `policy_subagent_app` 拒绝；批准缓存改为 per-Agent WeakMap；`policy.test` P29–P31 覆盖主批准后子拒绝且不增加询问、双主 Agent 隔离。

### 3.4 P1-1：`inputGapMs` 覆盖与文档不一致（已修复）

**当时问题**：文档声明“前台/系统输入动作前等待最近键鼠输入空闲”，实际仅 4 处调用 `inputGapGate()`；drag/scroll/hover real/launch bring_to_front 与 auto 升级路径未覆盖。

**修复**：新增 `lib/inputGap.js`，覆盖 click/type/key/scroll/drag/activate/hover real/app_launch bring_to_front；`inputGapMs=0` 时零 probe 调用；不足返回 `USER_ACTIVE` 且不投递；`background-input.test` J1–J9 与 `tests/policy.test.mjs` 验证。

## 4. 结构复杂性与耦合热点

### 4.1 组合根与双源参数白名单（已收口）

**当时问题**：`index.js` 1685 行，`apply()` 混合配置/重置/注册/降级/PTC 提示/dispatcher 路由/expand 状态机；参数白名单有模块级 `toolParamNames` 与 per-apply `allowedParamNames` 双源。

**修复**：拆出 `lib/config.js`、`lib/tool-defs/*.js`、`lib/pipeline.js`、`lib/surface-expand.js`；`index.js` 收至 308 行（组合根）；`allowedParamNames` 仅由本次 apply 的定义派生；`toolDefinitions()` 仍返回 23 个工具定义（含隐藏，不含 PTC-only）。

### 4.2 sidecar / 子进程基础设施重复（已收口）

**当时问题**：nativeDialogs/nativeMenus/nativeButtonTrigger/passwordScan/ptc native 各自 one-shot 包装，backgroundInput/privateDrag 各自 persistent 状态机；UTF-8/`DSH_POWERSHELL`/超时/错误语义不一致；部分 `out += d` 拼 Buffer 未设编码。

**修复**：新增 `lib/sidecar.js` 作为唯一 PowerShell 边界：
- `runSidecarJson`：统一 `DSH_POWERSHELL`、固定 argv、UTF-8、超时 kill、单行 JSON 解析；
- `createPersistentSidecar`：统一 ready/逐行 JSON/串行队列/inflight 超时/空闲退出/生成代际；
- 2026-12-15 复审补齐启动 token、stop 结算 pending start、ready 前非 JSON reset、队列入队 deadline（`timeoutFromEnqueue`）与代际保护（§11）。
- `passwordScan` 跟随 `DSH_POWERSHELL` 并改用入队 deadline（最坏约 5s、失败/超时 `null`）。

### 4.3 前台恢复与 capture 预取重复（已收口）

**当时问题**：`cua.js` preflight 与 escalate 前半段几乎相同；`actions.js` 与 `observe.js` 的 capture-only 预取重复，`markTokensStale` 条件不一致。

**修复**：抽出 `lib/classify.js`、`lib/foreground.js`（preflight/escalate 共用 `bring_to_front → 动作 → 恢复`，2026-12-15 合并重复分支）、`lib/capture.js`（pointer capture 预取共用）；`delivery.foreground`/`delivery.failures`/`action-bounds`/`observe.coords` 保持测试覆盖。

### 4.4 工具元数据与错误契约散落（已收口）

**当时问题**：工具名清单散落 7–8 处；`guard` 与 `policy` 集合已有意不同，容易策略分歧；`receiptToPtcError` 与 `trajectory.errorFlags` 依赖中文/英文正则；测试大量匹配 `.result` 文案。

**修复**：新增 `lib/toolCatalog.js` 作为纯数据单一来源，派生 `EXPAND_GROUPS`/`OPERATION_TOOLS`/`APP_ACTION_TOOLS`/`LOCKED_DENY_TOOLS`/`DRIVER_ACTION_TOOLS`；`tests/tool-catalog.test.mjs` TC1–TC6 守住覆盖；`ACTION_META` 抽到无依赖 `lib/actionMeta.js`，`receiptToPtcError` 优先读结构化 `meta.code`，`trajectory.errorFlags` 读取结构化 meta，文案正则仅作旧路径兜底；`lib/authorize.js` 统一 runGuarded 与 PTC native 授权。

### 4.5 大文件体量（已拆分，保留合理边界）

- `observe.js` 拆出 `observe/{format,target,diff,render}.js`；`screenZoom` 与 `screenObserve` 保留在同一文件以共享降级链（当前 1073 行）。
- `ptc/protocol.js` 的 `validateRequest` 改为 `VALIDATORS` 表；`ptc/tool.js` 拆为 `tool-core.js`/`tool-app.js`/`tool-interact.js`/`tool-support.js`，组合入口 140 行。
- `index.js` 拆出 config/pipeline/tool-defs/surface-expand，组合根 308 行。
- 2026-12-15 复审将请求作用域迁到中性 `lib/request-scope.js`，`observe` 不再反向依赖 `ptc`；删除 `listWindowsFor`、`currentPtcScope`、`__logWarning` 死代码。

## 5. 目标模块边界与设计约束

### 5.1 依赖方向

```text
index.js（组合根：配置、宿主注册、PTC 桥接、生命周期 hook）
  ├─ lib/pipeline.js（wrap / guard / policy / repeat / error / ACTION_META）
  ├─ lib/lifecycle.js（apply / 卸载 / stop 清理集中入口）
  ├─ lib/surface-*.js（dispatcher / expand 注册表视图）
  ├─ lib/tool-defs/*.js（纯工具定义，按域）
  ├─ lib/actions.js / observe.js / ops.js / task.js（域实现）
  │    ├─ lib/policy.js / guard.js / receipt.js / snapshot.js（核心语义；会话状态仅经 RuntimeState）
  │    └─ lib/ptc/*（PTC 协议/对象层）
  ├─ lib/request-scope.js（单次请求内缓存与预取上下文；observe 与 PTC 共用）
  ├─ lib/cua.js → lib/driver/*（唯一驱动 I/O；纯函数归一化/能力）
  └─ lib/sidecar.js（唯一 PowerShell 子进程出口）
```

### 5.2 约束

1. 无循环依赖；域模块不反向依赖 `index.js`；`observe` 不依赖 `ptc`；`runtimeState.js`/`request-scope.js`/`toolCatalog.js` 等为低层叶子。
2. 会话状态只来自显式 `RuntimeState`；模块顶层只允许不可变常量与进程级缓存（driver info、配置、windowMap、光标滑行、原生按钮 latch、策略会话缓存、轨迹）；`apply`/stop/dispose 清理清单集中在 `lib/lifecycle.js`。
3. 所有 PowerShell 子进程调用走 `lib/sidecar.js`；固定 argv、`shell:false`、`windowsHide:true`；不得新增独立 spawn 包装（测试桩除外）。
4. 同一动作语义只有一个实现：驱动版本差异只在 `lib/driver/`；`cuaDeliver` 的三级投递链只有一份；`normalize` 不伪造成功。
5. 错误语义以结构化 `code`/`meta` 为准，中文/英文文案负责给模型的可读回执。
6. 保留 fail-closed、`unknown != success`、`suspected_noop`、凭据硬保护、快照 TTL/消费语义与 `ACTION_META`。
7. 公开工具名/参数 schema/配置键/默认值/审批/安全/快照/投递语义变更必须走评审并同步 [TOOLS](TOOLS.md)/[CONFIGURATION](CONFIGURATION.md)/[ERRORS](ERRORS.md)/[CHANGELOG](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/CHANGELOG.md)。

## 6. 分阶段执行计划（历史计划，均已完成）

| 阶段 | 内容 | 状态/验收 |
|---|---|---|
| 0 | PTC 应用启动身份、guarded 子 Agent、`apply` 清快照/身份缓存、`DEDUP_STATE` 有界、`inputGap` 收口、PTC 文档漂移门禁 | ✅ `policy.test`/`ptc.test`/`observe.dedup`/`background-input.test`/`docs.check` |
| 1 | `lib/sidecar.js` 统一 one-shot + persistent；`lib/foreground.js`/`lib/capture.js`/`lib/classify.js` 去重 | ✅ `sidecar.test` + 原 native/background/ptc 测试全绿 |
| 2 | `lib/toolCatalog.js` 派生根集合；`lib/surface-expand.js` 抽出；`ACTION_META`/`authorizeAction` 结构化错误 | ✅ `tool-catalog.test`、`dynamic-surface.test`、PTC/trajectory/schema 全绿 |
| 3 | `observe.js` 拆子模块；PTC 方法工厂拆分；`index.js` 拆 config/pipeline/tool-defs | ✅ zoom 保留在 observe 编排；组合根 308 行 |
| 4 | per-Agent `RuntimeState` 迁移；`apply` 换代；策略批准 per-Agent | ✅ `runtime-state.test` RS1–RS11；多 Agent 隔离 |

原则：每个阶段独立保持门禁绿色；不把行为修复与机械搬移混在一起；不改变默认 `surfaceMode`/安全默认。

## 7. 验证与门禁

当前基线（2026-12-15，未发布工作树）：

- `npm test`：**37 套 / 1240 项 / 0 失败**（exit 0）。
- `npm run check`：**907 项**（语法 **100/100** + docs/tasks 一致性；`docs:check` **16 项**）。
- `npm pack --dry-run --json`：**108 文件**（含 `lib/lifecycle.js`、`lib/request-scope.js`，无 `tests/`/`evals/`）。
- 真机：`verify-runtime` 18/18（MCP 与 `CUA_DRIVER_TRANSPORT=cli` 各一次）、`probe-safety-runtime` 13/13、`live-action.e2e 3` 33/33；全量 oracle 40/41 PASS + t13 SKIP（S4 16/17 + t13 SKIP）；见 [EVIDENCE](EVIDENCE.md) §57。

历史审查/实现时点的门禁数字保留在 §2.1、§9、§11 的日期记录里，不当作当前基线。

## 8. 风险、开放问题与不做清单

### 8.1 风险与缓解

| 风险 | 影响 | 缓解 |
|---|---|---|
| RuntimeState 迁移面大 | 回归难定位 | 分状态迁移、全量测试 + 双 Agent 隔离测试；无上下文只读 defaultRuntime |
| 策略修复改变既有行为 | 自动化断言变化 | 新回归用例保留 allow 路径；CHANGELOG/ROADMAP 记录 |
| sidecar 抽取改变超时/错误语义 | 回退/重试判断错误 | 每模块 parity 断言；统一 UTF-8/超时语义显式测试；S18–S20 覆盖启动/停止/队列 |
| toolCatalog 过度抽象 | 新增中央清单 | 只派生已有集合，字段最小，加一致断言 |
| 结构化错误迁移 | 旧文案兼容性 | 保留文本兜底；分阶段替换并保留旧测试 |
| 拆分大文件 | 大量机械 diff | 只搬不改语义；parity/测试守门；迭代提交 |

### 8.2 已定稿决策

- 隔离键：按 Agent（`WeakMap<Agent, ...>`），子 Agent 工具可见面走 `AgentToolRegistry`，快照/预算/批准独立；`computer_task` 显式不继承快照。
- guarded 子 Agent：不继承主 Agent 批准，直接拒绝（符合 AUTONOMY 矩阵）。
- `inputGapMs` 收口：覆盖所有显式前台/系统输入入口与 launch bring_to_front；auto 升级路径仍留给投递链与 `InputGap` 预检设计后续评估（当前 `inputGap` 覆盖多次入口，`0` 时零开销）。
- `expand` 默认模式输出 schema：仅 `expand` 模式声明 `expand`/`groups`/`addedTools`/`effective`，默认模式不变。
- `launch_path` 成为 `app_launch` 公开参数；`name`/`bundle_id`/`launch_path` 同时传策略。
- 持久客户端：`backgroundInput` 与 `privateDrag` 仍各自保留客户端状态机（idle/错误语义不同），但共享 `lib/sidecar.js` 的进程边界与 generation/deadline 行为。

### 8.3 明确不做

- 不做大爆炸重写或一次性全文件重排；不在同一提交混入功能/行为变更与机械搬移。
- 不恢复旧 `dynamic` enter/exit 自动回落；不改默认 `surfaceMode=dispatcher`。
- 不合并 PTC 与 native 工具的业务语义；不绕过 `defineTool`/`wrap`/`guard`/`policy`/`stop`/`ACTION_META`。
- 不把文案正则长期当协议；不放松 fail-closed。
- 不做 `pipeline.js → ptc/protocol.js` 错误层进一步重构、不做 `actions.js`/`observe.js`/`backgroundInput.js` 整体拆分（后续独立评估）。
- observe zoom 仍保留在 `observe.js` 与 `screenObserve` 同文件以共享降级链；不为了行数机械拆开。

## 9. 实施记录与文档同步

### 9.1 2026-12-14 实施记录（阶段 0–4）

| 阶段 | 状态 | 关键改动 | 验收/证据 |
|---|---|---|---|
| 0.1 PTC 启动策略 | ✅ | `app_launch` 新增 `launch_path`；PTC `launchArgsFor` 同传 name/bundle_id/launch_path；policy 对路径形状 `bundle_id` 兼容映射 launchPath | `tests/policy.test.mjs` P27–P28；`tests/ptc.test.mjs` E31/E32b–E32e |
| 0.2 guarded 子 Agent | ✅ | subagent 检查提前到缓存命中前；批准缓存改为 per-Agent WeakMap；敏感应用子 Agent 直接 `policy_subagent_app` 拒绝 | policy P29–P31 |
| 0.3 apply/DEDUP | ✅ | `resetRuntimeState()` + 清快照语义；`APP_IDENTITY_CACHE` 随 `dedupReset`/RuntimeState 清空；`DEDUP_STATE` 上限 64 + 30min TTL | observe.dedup R1–R3 |
| 0.4 inputGap 收口 | ✅ | 新增 `lib/inputGap.js`；覆盖 click/type/key/scroll/drag/激活/hover real/app_launch bring_to_front；`inputGapMs=0` 零 probe | background-input J1–J9 |
| 0.5 文档漂移门禁 | ✅ | 修正 CONFIGURATION/AUTONOMY 的 selectText/paste/sendKeyEvent 漂移；`docs.check` 增加 `METHOD_SUPPORT` core 方法状态断言（16 项） | `npm run docs:check` |
| 1.1 sidecar 收敛 | ✅ | 新增 `lib/sidecar.js`；迁移 nativeDialogs/nativeMenus/nativeButtonTrigger/passwordScan/ptc/native/backgroundInput/privateDrag；passwordScan 跟随 `DSH_POWERSHELL` + UTF-8 | `tests/sidecar.test.mjs`；原 native/background/ptc 测试全绿 |
| 1.2 foreground/capture | ✅ | 抽出 `lib/classify.js`、`lib/foreground.js`、`lib/capture.js` | delivery.foreground/failures、action-bounds、observe/coords 全绿 |
| 2.1 toolCatalog | ✅ | `lib/toolCatalog.js` 单一来源派生 dispatcher/guard/policy/driver 集合 | `tests/tool-catalog.test.mjs` TC1–TC6 |
| 2.2 surface-expand | ✅ | 抽出 `lib/surface-expand.js`；默认/非 expand 输出 schema 不声明 expand 字段；`agents` 晚挂载安全；删除 `toolParamNames` 双源 | dynamic-surface 71 项、legacy 降级 |
| 2.3 结构化错误 | ✅ | `lib/actionMeta.js` 破环；`receiptToPtcError` 优先映射 `meta.code`；`trajectory.errorFlags` 读结构化 meta；`lib/authorize.js` 统一授权 | PTC 209、trajectory、schema 全绿 |
| 3 大文件拆分 | ✅（zoom 保留 observe 编排） | `observe.js` 拆 `observe/{format,target,diff,render}.js`；`ptc/protocol.js` VALIDATORS；`ptc/tool.js` 拆四模块；`index.js` 拆 config/pipeline/tool-defs（308 行组合根） | 全量测试 |
| 4 per-Agent RuntimeState | ✅ | `lib/runtimeState.js`（WeakMap<Agent> + AsyncLocalStorage）；snapshot/inputGuards/dedup/observeHistory/lastZoom/appIdentityCache/accessCache/loopGuard/taskCalls 迁移；`wrap`/`wrapPtc` 绑定；`apply()` 一次换代 | `tests/runtime-state.test.mjs` RS1–RS11 |

### 9.2 文档同步清单

| 改造 | 同步文档 |
|---|---|
| 阶段 0 正确性修复 | [ARCHITECTURE](ARCHITECTURE.md)、[RUNTIME-PIPELINE](RUNTIME-PIPELINE.md)、[AUTONOMY](AUTONOMY.md)、[PTC](PTC.md)、[CONFIGURATION](CONFIGURATION.md)、[TOOLS](TOOLS.md) |
| 测试计数/新增套件 | `tests/docs.facts.json`、[TESTING](TESTING.md)、[VERIFICATION](../VERIFICATION.md)、[store-evidence](store-evidence.md) |
| 新增发布文件 | [store-evidence](store-evidence.md) 打包清单、`tests/package-manifest.test.mjs` |
| 历史运行/探针 | 只追加 [EVIDENCE](EVIDENCE.md) |
| 版本/发布状态 | [CHANGELOG](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/CHANGELOG.md)、[ROADMAP](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/ROADMAP.md)、[PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md) |

## 10. 参考与证据

- 初始审查代码证据（2026-12-14 行号，历史）：`index.js:39,147,1140-1160,1282-1683`；`lib/snapshot.js:11,165,202`；`lib/observe.js:33,315,722-730,971-976,1759-1789`；`lib/policy.js:20-24,37,87-133,157-260,275-293`；`lib/guard.js:47-51`；`lib/task.js:63`；`lib/loopGuard.js:18`；`lib/human.js:27`；`lib/nativeButtonTrigger.js:25`；`lib/windowMap.js:9`。
- 重复实现（历史）：`lib/nativeDialogs.js:64`、`lib/nativeMenus.js:35`、`lib/nativeButtonTrigger.js:58`、`lib/passwordScan.js:30`、`lib/backgroundInput.js:83`、`lib/privateDrag.js:21-164`、`lib/ptc/native.js:21,117`、`lib/cua.js:345-435`、`lib/actions.js:262-291`。
- 规划与真机证据：[DYNAMIC-SURFACE](DYNAMIC-SURFACE.md)、[TESTING](TESTING.md)、[EVIDENCE](EVIDENCE.md) §42/§43/§47/§49/§51。
- 当前实现基线：[ARCHITECTURE](ARCHITECTURE.md)、`tests/docs.facts.json`。

## 11. 2026-12-15 优化后复审与修复记录

### 11.1 触发与复现

0.7.0 后默认路径优化新增 persistent MCP transport、密码扫描持久 sidecar、PTC 请求作用域与坐标/输入链调整；离线门禁全绿但未覆盖持久进程停止/重启代际、队列 deadline、卸载清理与新增状态隔离。复审复现的 P1 问题：

1. `lib/sidecar.js` ready 前非 JSON 不 kill/reset 旧子进程；`stop()` 期间旧 `readyTimer` 无 generation 保护会重置新子进程并泄漏；队列超时只从出队开始计时且无法取消（`passwordScan.withDeadline` 会遗留队列条目）。
2. `lib/driver/transport.js` MCP transport 有同类握手/stop/readiness timeout 代际缺陷；stop 期间旧 timeout 会重置新 child、泄漏新进程，旧调用挂到 30s 超时；另有 `__logWarning` 死调用。
3. 生命周期清理不完整：`stopPrivateDrag()` 从未接入 apply/`computer_stop`；apply 未注册插件卸载清理；MCP 子进程卸载后可能残留。
4. `lastClickTarget` 是 `lib/actions.js` 模块级可变状态，未进 RuntimeState、apply/stop 不重置、注释 200ms 与实际 300ms 不一致、点击提前返回路径未记录；`runtimeState.lastActive` 回退会让无上下文调用串到上一个 Agent。
5. 分层倒置与死代码：`observe.js` 依赖 `lib/ptc/request-scope.js`；请求缓存与 `withPrefetchedWindows` 分散在不同 ALS；`listWindowsFor`、`currentPtcScope` 无调用点；`foreground.js` 有重复 preflight 分支。

### 11.2 修复内容

1. **sidecar/passwordScan**：启动 token（gen/proc/timer/finish）与 `request(...,{timeoutFromEnqueue:true})` 队列 deadline；reset/stop 清理 timer、kill proc、结算 pending start、拒绝 inflight/queue；ready 前非 JSON 走 `resetChild`；passwordScan 使用单一入队 deadline（最坏约 5s、失败→`null`）。
2. **MCP transport**：`resetChild` 清理 start timer、结算 pending start、generation 保护；显式 stop 产生的错误带 `stopped`，不置 `disabled` 也不回退 CLI；真正初始化失败仍回退 CLI 并记忆；删除死调用与修正 `mode` getter。
3. **生命周期**：新增 `lib/lifecycle.js`；`index.js apply` 调 `resetSessionForApply`，若有 `ctx.effect` 注册 `disposePluginResources` 卸载清理（0.2.2/测试无 effect 安全跳过）；`ops.stop` 在 `end_session` 后 `stopDriverTransport('computer_stop')` 并接入 `stopPrivateDrag`；`resume` 重建会话/transport。
4. **状态**：`lastClickTarget` 迁入 per-Agent `RuntimeState`（主路径 + native-dialog/native-button/backgroundInput 点击均记录；注释修正 300ms）；移除 `lastActive` 回退；相关测试改用无 Agent 上下文或显式 RuntimeState；RS8–RS11 覆盖 defaultRuntime 隔离、lastClickTarget 隔离/清零、apply 注册卸载清理与 dispose 清状态。
5. **分层/死代码**：`lib/ptc/request-scope.js` 迁为中性 `lib/request-scope.js`（`runWithRequestScope`/`scopeLookup`/`invalidateRequestScope`/`withPrefetchedWindows`/`currentPrefetchedWindows`，单次请求共享，无跨调用缓存）；`observe` 不再反向依赖 `ptc`；删除 `listWindowsFor`、`currentPtcScope`、`__logWarning`；合并 `foreground.js` 重复 preflight 分支；工具面文案同步修正 `per-Agent 单例` 与 drag modifier 引擎描述（本次文档重写同批）。

### 11.3 验证与结论

- 回归测试：`tests/sidecar.test.mjs` 17→**20**（S18 ready 前非 JSON 清理、S19 stop 期间启动/旧 timer、S20 队列 deadline）；`tests/driver.transport.mjs` 19→**21**（T18 握手期间 stop、T19 readiness timeout fallback）；`tests/posture.smoke.mjs` 42→**43**（H4f 并发/排队密码扫描）；`tests/tools.smoke.mjs` 28→**29**（A1b stop 清理 privateDrag/MCP）；`tests/runtime-state.test.mjs` 7→**11**（RS8–RS11）；`tests/observe.coords.mjs` C19 更新为 per-Agent 单一断言。
- 门禁：`npm test` **37 套 / 1240 项 / 0 失败**；`npm run check` 907 项（语法 **100/100**）；`docs:check` 16 项；`npm pack --dry-run --json` **108 文件**；`git diff --check` 通过。
- 真机：`verify-runtime` 18/18（MCP 与 `CUA_DRIVER_TRANSPORT=cli` 各一次）、`probe-safety-runtime` 13/13、`live-action.e2e 3` 33/33（测试 Notepad 窗口按精确 HWND 关闭，用户 Notepad 窗口保留，未按进程名杀）；无残留 helper/MCP 进程；详见 [EVIDENCE](EVIDENCE.md) §57。
- 未做：可选 perf 探针 `probe-plugin-perf.mjs` 未重跑（改动为生命周期/状态/分层清理，不改变默认路径调用次数）；未 commit/push/tag/npm publish/部署。

## 12. 2026-12-29 增量结构复审与边界收敛（0.87 适配 / 本地 verify / PNG 裁剪 / paste 沉降之后）

### 12.1 触发与复审基线

- 2026-12-28/29 为 cua-driver 0.87 增加本地 PNG 裁剪、本地 `verify_state` 谓词等价、十六进制 HWND 归一化与 `type_text` 预激活，并为 PTC `paste` 增加 400ms 剪贴板沉降。功能正确（72/72 canary）但出现新的局部堆叠信号：`lib/observe.js` 内联纯 PNG 编解码（~160 行，与观察编排无关）；`lib/ops.js` 内联 ~260 行本地 verify 求值器并自带一份中文/英文角色映射（与 `lib/roles.js` 的“角色语义单一出口”重复）；`lib/ops.js` 从 ~430 行涨到 ~690 行，职责混合。
- 复审基线（重构前实测）：`index.js` 308 行 + `lib/**/*.js` 76 个文件、约 20,500 行；其中 `lib/observe.js` 1687、`lib/actions.js` 1307、`lib/capabilityCatalog.js` 981、`lib/backgroundInput.js` 718、`lib/ops.js` 690、`lib/driver/transport.js` 653；模块 import 图 **0 个循环依赖**；离线 `npm test` 42 套 / 1512 项 / 0 失败。

### 12.2 设计逻辑 / 运行逻辑 / 架构与管线梳理

| 层 | 单一职责与入口 | 关键约束 |
|---|---|---|
| 组合根 | `index.js`（`apply` / `toolDefinitions` / `Config`） | 只装配配置、编译 `defineTool`、注册可见面与生命周期清理；不承载动作语义 |
| 请求管线 | `lib/pipeline.js`（`createPipeline`/`wrap`/`runGuarded`）+ `guard`/`authorize`/`policy`/`loopGuard` | 闸门顺序固定：stop 锁存 → 全局输入安全锁存 → 未知参数 → guard → 策略/审批 → 重复抑制 → 实现 → 回执注入；异常归一化为结构化回执 |
| 运行时状态 | `lib/runtimeState.js`（per-Agent `WeakMap` + `AsyncLocalStorage`）与 `lib/request-scope.js`（单次请求缓存） | 会话态按 Agent 隔离；请求级缓存不跨调用；进程级事实（驱动权限面 30s TTL、全局输入安全锁存）显式标注并随 apply/reset 清除；`sessionGeneration` 在 apply/stop/resume 递增 |
| 观察/快照 | `lib/observe.js` + `observe/{format,target,diff,frames,render,png}.js`、`lib/snapshot.js` | `observe.js` 负责 `screenObserve`/`screenZoom` 编排与降级链；纯几何/编码/差分/渲染放 `observe/*`；快照 per-Agent 单例、坐标统一为 window-screenshot-px |
| 动作/投递 | `lib/actions.js` + `lib/human.js` + `lib/cua.js` + `lib/driver/*` + `lib/foreground.js` + `lib/capture.js` | 动作只构造目标与 payload；L1/L2/L3 升级、generation 校验、重试豁免收口在 `cua.js`/`classify.js`/`foreground.js`；驱动物理 I/O 唯一在 `lib/driver/transport.js` |
| 验证 | `lib/ops.js`（编排/回执/等待）+ `lib/verifyLocal.js`（0.87 本地三态求值）+ `lib/roles.js`（角色规范化） | 0.52 `verify_state` 走驱动；0.87 走独立 session `${CUA_SESSION}-verify` 只读 `list_windows`/`get_window_state`，不替换主动作 token；unknown 永不算成功 |
| 运营/PTC | `lib/ptc/*`、`lib/task.js`、`lib/batch.js`、`lib/clipboard`（ops）、`lib/readback.js` | PTC 经 `callInner` 复用工具管线；`paste` 写剪贴板后固定 400ms 沉降再 Ctrl+V，不自动重试；`authorizeNative` 先于副作用 |
| 持久进程边界 | `lib/sidecar.js`（唯一 PowerShell 边界）、`lib/driver/transport.js`（唯一驱动进程边界）、`lib/lifecycle.js`（唯一清理收口） | 固定 argv/`shell:false`、UTF-8、超时/代际、空闲 unref/在途 ref；新增 helper 必须走 unified sidecar 并纳入生命周期 |
| 元数据/契约 | `lib/toolCatalog.js`、`lib/tool-defs/*`、`lib/config.js`、`lib/capabilityCatalog.js` | 25 工具 / 6 隐藏组 / 39 配置键 / 9 能力—应用面均为数据单一来源；schema 必须来自 `defineTool()` 返回值 |

依赖方向保持单向：`index.js → tool-defs/pipeline → actions/observe/ops/task/ptc → domain helpers → runtimeState/snapshot/cua/driver`；`roles.js`、`classify.js`、`toolCatalog.js`、`runtimeState.js` 等为叶子模块。

### 12.3 本次重构（行为不变、边界更清晰）

1. **角色语义归一口到 `lib/roles.js`**：把本地 verify 引入的 `ROLE_CANON`/`ROLE_DISPLAY`/`roleKey`/`roleDisplay` 迁入 `roles.js` 并导出（`roleKey` 把本地化别名归一为规范小写键；`roleDisplay` 输出规范英文显示名）。不改变 `isActionableRole`/密码三态的原生命名匹配语义。
2. **本地 verify 独立成 `lib/verifyLocal.js`**：从 `lib/ops.js` 抽出 `parseLocalPredicate`/`evaluateLocalElement`/`evaluateLocalWindow`/`verifyStateLocal`（约 238 行）；仅依赖 `cua.js`（`cuaCall`/`CUA_SESSION`）与 `roles.js`（`roleKey`/`roleDisplay`），无 I/O 之外的全局状态；`lib/ops.js` 仅保留 `verifyOnce`/`waitFor` 编排与回执映射，行数 **690 → 429**。
3. **PNG 编解码独立成 `lib/observe/png.js`**：把内联在 `lib/observe.js` 的纯 Node PNG 头解析/区域裁剪/行滤波/CRC32 重编码（约 158 行，仅 `node:zlib`）迁入 `observe/png.js`；`observe.js` 通过 `readPngHeader`/`cropPng` 调用，行数 **1687 → 1533**；测试改从 `lib/observe/png.js` 直接导入并新增 `roles.js` 角色映射断言。
4. **文档/事实同步**：`docs/ARCHITECTURE.md`、`docs/RUNTIME-PIPELINE.md`、`docs/STRUCTURE-REVIEW.md`、`docs/DRIVER-SDK.md`、`docs/store-evidence.md` 与 `tests/docs.facts.json` 更新模块边界与基线计数（`syntaxFiles` 123→**125**、`packFiles` 129→**131**）；未改任何配置键（39）、工具 schema、默认值、安全/审批语义或驱动行为。

### 12.4 重构后基线与守门

- 模块：`lib/**/*.js` **78 个文件**、约 20,344 行；`index.js` 308 行；import 图 **0 个循环依赖**；最大文件 `lib/observe.js` 1533、`lib/actions.js` 1308（保留编排边界，不做机械拆分）。
- 测试：`npm test` exit 0（**42 套 / 1512 项 / 0 失败**，断言计数不变）；`npm run check` exit 0（语法 **125/125**、docs:check 16、tasks 907）；`npm pack --dry-run --json` **131 文件**（新增 `lib/verifyLocal.js`、`lib/observe/png.js`）。
- 防回流规则（后续新增功能遵循）：①物理 I/O 只进 `driver/transport.js` 或 `sidecar.js`；②驱动版本兼容只在 `cua.js`/`driver/{capabilities,normalize}`/明确 fallback 层；③角色语义只进 `roles.js`；④纯编解码/几何放 `observe/*`，不放 `observe.js` 编排；⑤验证谓词求值放 `verifyLocal.js`，`ops.js` 只做工具编排；⑥不新增模块级可变会话状态（必须进 `runtimeState.js`）；⑦不新增配置/工具/权限清单的手工副本（以 `config.js`/`toolCatalog.js`/`capabilityCatalog.js` 为源）；⑧新文件必须同步 `tests/docs.facts.json`、`docs/store-evidence.md` 清单与本文基线。
- 未做/暂缓：`lib/actions.js`/`lib/backgroundInput.js`/`lib/ptc/protocol.js` 等大文件按 2026-12-15 结论继续保留编排边界，仅在出现新的正交职责时再拆；本次未重跑真机 perf/canary（纯模块搬迁与文档同步，行为路径不变），也未 commit/push（等待用户指示）。


## 13. 2026-12-29 边界清理收口与延后决策

### 13.1 本轮边界清理（P1）

1. **密码扫描缓存盲区强制重扫**：`lib/passwordScan.js` 新增 `hasUnverifiedTextEntry(elements, scan)`（`lib/roles.js` 导出 `isTextEntryRole`）：缓存命中前要求所有文本输入类元素要么已被启发式判为密码，要么落在缓存扫描的密码矩形内；否则（典型：同 label/同几何的普通 `Edit` 原地切换 `UseSystemPasswordChar`/`ES_PASSWORD`）强制重扫并覆盖缓存。动态 WinForms 夹具实测：修复前第二次 `screen_observe` 命中缓存（~155ms）未重标、`computer_type` 被允许；修复后第二次重扫标记 1 项、`computer_type` 硬拒。取舍：含普通文本输入框的窗口每次观察都会重扫（安全优先），无盲区文本输入或已覆盖密码框的窗口仍可命中缓存。
2. **`text_delivery_stalled` 产品提示**：`lib/actions.js` `typeText` 在驱动返回 `text_delivery_stalled` 时保持 `ok:false`/不自动重试，并追加“文本可能已部分或全部写入；不要直接重试，先 screen_observe 核对，仅补缺失部分”注记；`tests/delivery.failures.mjs` 在现有 D 检查内并入断言。
3. **探针稳定性与真机复核**：`evals/probe-plugin-perf.mjs` `ptc_typeText` 先显式激活 fixture 并等待前台归属再输入；0.52.13 连续 3 轮 default **36/36 PASS**；0.87.0 隔离 canary 完整 3 轮 `default,ablation` **72/72 PASS**、`verify-runtime` **18/18**、`probe-safety-runtime` **13/13**（EVIDENCE §101）。
4. **文档与测试卫生**：`tests/docs.facts.json` `lastVerified` 更新为 `2026-12-29`；`docs/TESTING.md` 同步 H5/C5/G4/RS11/D 检查说明；TOOLS/PTC/ERRORS/CONFIGURATION/SECURITY/ARCHITECTURE/RUNTIME-PIPELINE 同步盲区重扫与 `text_delivery_stalled` 提示。

### 13.2 评估后延后（不实施）

- **Phase 3 调用链**：`serializeMcp` 为 0.87 协议必需，保持不变；`lazy start_session` 因默认 `cursorTheme:'cua.default'` 与 apply 即下发主题/首动作零延迟契约耦合，且未测出明确收益，暂不实施；observe 的 `driverAccess` 30s 进程级缓存/调用顺序保持不动（见 EVIDENCE §101 测量结论）。
- **Phase 5 sidecar 合并与轨迹异步**：默认仅 `passwordScan` 一个常驻 sidecar，其余 helper 默认 off/按需；合并会耦合生命周期/超时/失败隔离，收益不足。轨迹默认关闭时零开销，开启时同步追加保持顺序/崩溃可见性。两者暂不实施；重新评估门槛：同时常驻 ≥2 个 sidecar 或轨迹单次 append 阻塞可测。
- **0.87 晋级结果（2026-12-29）**：0.87.0 已完成升默认门禁并成为默认驱动（隔离门禁 `release-live` 81/81、CLI `verify-runtime` 18/18、oracle 40/41 + t13 SKIP、L1 插件 17/17（51/51）、L2 真实模型 form/scroll/visual ×3 见 EVIDENCE §105；本地 verify 增加 `untrusted_source`/可选 `null` 字段语义，EVIDENCE §104）；`packages/current` 已切到 0.87.0，0.52.13 保留为兼容/回退基线；不自动 tag/publish/部署。

## 14. 2027-01-01 全仓框架 / Runtime / Pipeline 复审与架构守门（Fast Mode 2.0 / 抢占策略 / UIA 语义模式 / PTC 延迟优化之后）

### 14.1 触发与复审基线

- 2026-12-29 之后陆续加入 Fast Mode 2.0 P3（`fastMode:balanced` smart 索引/本地 query/imageDedup）、`preemptionPolicy`（stealth/decisive/takeover）、`uiaPatterns` 语义模式、S4 实跑修复、PTC 延迟优化（`loadWindowsOnly` 快路径、`getInputGap` 早退、sidecar `warm`）等；`lib/observe.js` 1648 行（+115）、`lib/actions.js` 1540 行（+232）、`lib/backgroundInput.js` 907 行、`lib/ptc/protocol.js` 703 行、`lib/cua.js` 677 行，出现新的局部堆叠信号（身份名单正则两处重复、模块级状态清单未登记项、预热门控缺代次守卫、测试/架构文档计数漂移）。
- 复审基线（2027-01-01，本轮重构前）：`lib/**/*.js` 82 文件 / ~23.3k 行 + `index.js` 317 行，共 83 个模块；**import 图 0 个循环依赖**；离线套件 44 套 / 1578 项；语法 129/129；`npm pack` 136 文件。
- 复审方法：静态扫描全仓顶层 `let/var` 与空 `Map/WeakMap/Set` 状态、import 图与 fan-in、`child_process`/`spawn` 出现点、`void` 火发即忘、`ctx.observer`/sidecar 生命周期的代次校验；逐层核对 `index.js → tool-defs/pipeline → actions/observe/ops/task/ptc → domain helpers → runtimeState/snapshot/cua/driver`；对照 ARCHITECTURE §11/§12 与 RUNTIME-PIPELINE §3/§10 的实际代码。

### 14.2 当前框架 / Runtime / Pipeline 单一职责地图

| 层 | 单一职责与入口 | 当前不变量 / 细节 |
|---|---|---|
| 组合根 | `index.js`（316 行：`apply` / `toolDefinitions` / `Config`） | 只装配配置、创建 pipeline、编译并注册 25 工具 + opt-in `computer_cua`、expand/dispatcher 注册面与生命周期；不承载动作语义；`lastToolDefs` 为有界的诊断快照 |
| 请求管线 | `lib/pipeline.js`（`createPipeline`/`wrap`/`wrapPtc`/`runGuarded`） | 顺序固定：stop 锁存 → 全局输入安全锁存 → 未知参数 → guard → 策略/审批 → 重复抑制 → 实现 → 回执；PTC 经 `wrapPtc` 走同一路径（错误映射 `PtcError`）；`computer_stop/resume/do/batch` 为代次边界；`generation_stale` 清快照 |
| 工具契约 | `lib/toolCatalog.js`、`lib/tool-defs/*`、`lib/config.js`、`lib/capabilityCatalog.js` | 25 工具 / 41 配置键 / 24 能力—应用面数据单一来源；schema 必须来自 `defineTool()` 投影；tool-defs 只依赖定义与实现 API，不反向被实现依赖 |
| 运行时状态 | `lib/runtimeState.js` + `lib/request-scope.js` + `lib/inputCoordinator.js` + `lib/activity.js` | per-Agent `RuntimeState`（WeakMap+ALS）承载快照/门禁/降噪/观察历史/视觉基线/loopGuard/任务预算/fastMetrics；进程级：`sessionGeneration`、`driverAccess` 30s 缓存、全局输入安全锁存、真实输入租约（`InputLeaseCoordinator`）、自有注入账本 `ownInjections`（桌面级共享，只存时间标量）；生命週期 apply/stop/dispose 重置账本与代次 |
| 观察/快照 | `lib/observe.js` + `lib/observe/{format,target,diff,frames,render,png}.js`、`lib/snapshot.js`、`lib/appIdentity.js` | `observe.js` 仅编排 `screenObserve`/`screenZoom`、降级链与 fastMode smart/本地 query；目标选择/格式/差分/渲染/PNG 编解码在子模块；名单身份判定单一出口 `appIdentity.js`（`observe` 身份补全与 PTC `loadTargetWindows` 共用） |
| 动作/投递 | `lib/actions.js` + `lib/human.js` + `lib/cua.js` + `lib/driver/{transport,normalize,capabilities,info}.js` + `lib/foreground.js` + `lib/backgroundInput.js` + `lib/inputGap.js` + `lib/uiaPatterns.js` | 动作只构造目标/payload；L1/L2/L3、代次、重试豁免、活动准入与抢占策略在 `cua.js`/`foreground.js`/`inputGap.js`/`backgroundInput.js`；投递层故障归 `classify.js`/`engine.js`；物理 I/O 唯一在 `transport.js`/`sidecar.js`；默认 `backgroundInput:off`、`uiaPatterns:off`、`preemptionPolicy:stealth` |
| 验证/运营 | `lib/ops.js` + `lib/verifyLocal.js` + `lib/readback.js` + `lib/task.js` + `lib/batch.js` + `lib/trajectory.js` + `lib/roles.js` | `ops.js` 只编排 verify/wait/clipboard/menu/hover/stop/resume；本地三态求值独立在 `verifyLocal.js`；角色语义只在 `roles.js`；轨迹默认关闭时零开销 |
| PTC 兼容层 | `lib/ptc/{tool,protocol,tool-core,tool-app,tool-interact,tool-support,native,warm,facade}.js` | 协议校验（protocol）→ 解析/授权（tool-core：`appIdentity` 判定身份需求、`loadWindowsOnly` 快路径、`section` app 记录）→ 应用/交互方法 → 原生桥（`native`：UIA scroll/text + background helper show）；`warm.js` 仅 PTC 真实 driver/Windows 预热，跨 await/ensureReady 校验代次；`ptc` 不依赖 actions/tool-defs/ops/pipeline（经 `callInner` 继承管线） |
| 持久进程边界 | `lib/sidecar.js`、`lib/driver/transport.js`、`lib/lifecycle.js`、`lib/ptc/native.js`、`lib/backgroundInput.js`、`lib/passwordScan.js`、`lib/privateDrag.js`、`lib/uiaPatterns.js`、`lib/visual/{ocr,pixel}.js` | 唯一 PowerShell 边界 `sidecar.js`（持久/one-shot、ready 状态机、空闲 unref、超时/代次）；唯一驱动进程边界 `transport.js`（MCP 持久 + CLI 回退、serialize、preSendGuard）；停止统一由 `lifecycle.js`（apply/dispose）与 `ops.stop` 调用；sidecar 只由对应模块持有并在 stop/apply 停止 |
| 元数据/守门 | `tests/architecture.test.mjs`、`tests/docs.check.mjs`、`tests/tasks.check.mjs`、`tests/docs.facts.json`、`evals/gate.mjs` | 架构守门（本轮新增）：import 无环、child_process 边界、叶子模块、依赖方向、顶层状态白名单、模块预算、appIdentity 单一出口；docs.check 校验工具/配置/文档/计数/标题/链接；tasks.check 校验 41 任务（S1 10/S2 5/S3 26/S4 17，成员 58） |

### 14.3 本轮重构与修复（行为不变、边界更清晰）

1. **应用身份名单判定单一出口 `lib/appIdentity.js`**：抽出 `identityEntryNeeded` / `appIdentityLists` / `identityListsNeed`（兼容别名 `policyNeedsIdentity`）/ `policyUsesAppLists` 到叶子模块；`lib/observe.js` 身份补全与 `lib/ptc/tool-core.js` `loadTargetWindows` 共用，删除两份重复正则与列表拼装，避免 `aumid:`/`path:`/`.exe` 规则漂移。无行为变化（ptc C20/C25/C26/C26b/C27/C28 与 policy 全部通过）。
2. **Runtime 清理补口：自有注入账本随 apply/stop/dispose 重置**：`lib/lifecycle.js`（`resetSessionForApply`、`disposePluginResources`）与 `lib/ops.js stop` 调用 `activity.resetOwnInjections()`；`tests/runtime-state.test.mjs` 新增 RS16（apply）/RS16b（dispose）断言。`ownInjections` 保持进程级桌面账本（真实输入由 `inputCoordinator` 租约串行，跨 Agent 协作需共享自有归属；只存时间标量、60s 修剪），已在 ARCHITECTURE §11.2 明确标注为非 per-Agent 的理由。
3. **异步预热的 runtime 管理补强（延续 `add4aa1`）**：`lib/ptc/warm.js` 在每个 `await import` 前后校验 `currentGeneration()`；`runner.warm` 在 `ensureReady()` 后再次校验代次且 warm 超时 4000ms；`warmNativeUia()` 仅在 `!isRunning()` 时触发；`ptc.test` K2c/K2d 覆盖 warm 命令顺序与跨代取消（ensureReady 期间 bump 代次 → warm=false、spawn 1 次但 0 请求）。
4. **架构守门套件 `tests/architecture.test.mjs`（9 项，新增到 `npm test` 的第 27 套）**：① import 图无循环依赖；② `child_process` 仅 `lib/driver/transport.js` 与 `lib/sidecar.js`；③ 叶子模块无内部依赖（`runtimeState/roles/classify/engine/toolCatalog/actionMeta/request-scope/sidecar/observe/png/ptc/protocol/ptc/facade/appIdentity`）；④ `observe` 不依赖 `ptc`；⑤ `driver` 不依赖上层 actions/observe/ptc/tool-defs/pipeline/ops；⑥ `ptc` 不依赖 actions/tool-defs/ops/pipeline；⑦ 模块级可变状态白名单（20 文件 / 41 个变量，新增顶层状态必须显式审查登记）；⑧ 模块预算（既有编排大文件上限 + `lib/**/*.js` 通用 ≤1000 行，`capabilityCatalog.js` 数据表 ≤1100）；⑨ `appIdentity` 单一出口与纯函数语义。
5. **文档事实与基线同步**：修正 `docs/ARCHITECTURE.md` 当前配置键 **39→41**、§11.1 RuntimeState 字段列表与 §11.2 进程级状态清单（补 `ownInjections`、PTC warm、background `profileCache`、`stopSidecarHelpers` 全清单）、§16 基线；`docs/RUNTIME-PIPELINE.md` 补 §3.3 PTC 快路径/预热/早退与 §11 当前基线；`docs/TESTING.md` 套件断言数按实际输出校正并新增 `architecture.test.mjs` 行、修正 `config.plumbing` 41 键说明；`tests/docs.facts.json` 更新 `offlineSuites 44→45`、`offlineChecks 1578→1589`、`syntaxFiles 129→130`、`packFiles 136→137`、`lastVerified 2027-01-01`；`docs/store-evidence.md` 打包清单补 `lib/appIdentity.js`。

### 14.4 复审后基线与守门

- 模块：`lib/**/*.js` **83 个文件 / 23,366 行** + `index.js` 316 行 = **84 个模块**；import 图 **0 个循环依赖**；最大文件 `lib/observe.js` 1648、`lib/actions.js` 1540；`lib/capabilityCatalog.js` 数据表 982（预算 1100）。
- 测试：`npm test` / `node tests/run-suites.mjs --concurrency 4` **45/45 通过（1589 项）**；`tests/input-ownership.selftest.mjs` PASS；`npm run check` 通过（语法 **130/130**、docs 16、tasks 907、gate manifest 16）；`npm pack --dry-run --json` **137 文件**；`git status` 仅本轮修改（未 commit/push）。
- 行为/契约：未改任何配置键（41）、工具 schema、默认值、安全/审批/抢占语义、驱动行为或投递链；新增仅 1 个叶子模块 `lib/appIdentity.js` 与 1 个守门测试。

### 14.5 防回流规则（在 §12.4 八条基础上补充）

9. 应用名单“是否需要身份”的判定只能引用 `lib/appIdentity.js`，禁止在 observe/PTC 或其他模块复制 `aumid:/path:` 正则；
10. 新增模块级可变状态（顶层 `let/var` 或空 `Map/WeakMap/Set`）必须优先放入 `runtimeState.js`（per-Agent）或进程级清单并在 `tests/architecture.test.mjs` 白名单登记原因与清理路径；
11. 物理 I/O 只能进 `lib/driver/transport.js`（驱动进程）或 `lib/sidecar.js`（PowerShell）；其他模块只做协议/映射/路由；
12. 既有大编排文件不得超过 `tests/architecture.test.mjs` 的模块预算；需要增长时在复审中显式上调并说明正交职责是否应拆出；
13. 任何异步预热/后台 helper 必须捕获 `currentGeneration()` 并在每个 `await`（含 `ensureReady`）后复核；生命周期 stop/resume/apply/dispose 后不得再向 sidecar 发请求或拉起新进程；审批/代次/全局锁存清理统一走 `lib/lifecycle.js`/`lib/ops.js`；
14. 进程级账本（自有注入、输入清理锁存、真实输入租约、driverAccess 缓存）必须在 ARCHITECTURE §11.2 有位置/理由/重置入口；新增进程级状态同步登记。

### 14.6 未做与边界

- 不机械拆分仍属“编排边界”的大文件（`observe.js` 1648 / `actions.js` 1540 / `backgroundInput.js` 907 / `ptc/protocol.js` 703）；本轮仅设预算与方向守门，触发拆分条件为出现新的正交职责或超过预算。
- 未改 `policy.sessionDecisions`（按 Agent WeakMap 语义需跨实例重置）、`verifyLocal` 会话标志、`trajectory` 运行态等既有进程级状态；它们已登记在白名单并在既有生命周期测试覆盖中。
- 本轮为离线静态/单测与架构守门，未重跑真机 runtime/live/oracle/perf/L1/L2；最近真机证据保留在 EVIDENCE §132/§133/§134，不把未跑写成通过。未 commit/push（等待用户指示）。
