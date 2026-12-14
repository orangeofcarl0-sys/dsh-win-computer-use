# STRUCTURE-REVIEW — 结构复杂性与功能耦合审查及收敛规划

> 目的：把 2026-12-14 全仓结构审查的问题、根因、影响、目标设计与分阶段收敛计划固化成可执行文档，避免后续功能继续堆在已有耦合点上。
> 读者：维护者、要改运行时/工具面/PTC 层的人、发布决策者。
> 状态：**阶段 0–4 已实施（2026-12-14；阶段 3 除 observe zoom 仍留在 observe.js 编排外，其余拆分完成）**。代码基线为 `main` 0.7.0（未发布）工作树。当前门禁：`npm test` 37 套 / 1182 项、`npm run check` 907 项（语法 92/92）、`docs:check` 16 项、`npm pack` 105 文件；2026-12-15 mock host/live 续测见 EVIDENCE §47。
> 证据等级：只读静态审查（import 图、全局状态扫描、函数/文件规模统计）+ 两个策略路径的纯函数直接验证 + 现有离线测试/门禁；**未做**重构后性能基准、真实多 Agent 并发压测或真机重跑。
> 相关：[ARCHITECTURE](ARCHITECTURE.md) · [RUNTIME-PIPELINE](RUNTIME-PIPELINE.md) · [AUTONOMY](AUTONOMY.md) · [PTC](PTC.md) · [TESTING](TESTING.md) · [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md) · [ROADMAP](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/ROADMAP.md) · [EVIDENCE](EVIDENCE.md)

## 1. 结论摘要

| 问题 | 结论 |
|---|---|
| 项目是否已经“屎山化”？ | 不是。模块边界（`lib/driver/`、快照、回执、策略、PTC 协议/对象层）清楚，import 图无环；回执真实性、离线测试（当前 1182 项）与文档/计数门禁是明显优点，应保留。 |
| 最大风险是什么？ | **不是代码乱，而是“会话级状态”实际是进程/模块全局**（快照、降噪/差分、loopGuard、策略批准、委派预算等）：多 Agent/子 Agent、并发会话、热重载时会串状态，且 `apply()` 重置清单不完整。 |
| 已确认的正确性缺陷 | PTC `getApp` 自动启动与 `launchApp` 的 `blockedApps` 路径/名字匹配可绕过；guarded 模式下主 Agent 的缓存批准会被子 Agent 继承；`inputGapMs` 只覆盖 4 个调用点，与文档“前台/系统输入动作前”不符。 |
| 最大维护性风险 | 单点巨型文件/函数（`index.js` 1685 行、`observe.js` 1838 行、`createCuaToolDef` 978 行）；7 份重复 sidecar 启动器；工具名清单/错误码契约靠多份手工列表与中文文案正则维护。 |
| 本次 `expand` 实现如何？ | per-Agent 状态隔离、同一批包装定义、schema/guard/stop/降级测试做得较完整；但运行时状态继续塞进 `apply()`，且默认模式输出 schema 也新增了 expand 字段、启动时依赖 `agents` 服务已存在；真机 host/缓存实测仍未做。 |
| 建议顺序 | **P0 正确性小修 → P1 去重/抽模块（行为不变）→ P2 per-Agent/Session RuntimeState 与 observe/PTC 拆分**。每个阶段独立保持全部门禁通过，不做大爆炸重写。 |

## 2. 审查基线与方法

### 2.1 规模与结构度量

| 项 | 结果 |
|---|---|
| 生产 JS 模块 | 36 个（`index.js` + `lib/**/*.js`），约 **13,458 行** |
| 最大模块 | `index.js` 1685 行、`lib/observe.js` 1838 行、`lib/actions.js` 1154 行、`lib/ptc/tool.js` 1105 行、`lib/backgroundInput.js` 846 行、`lib/ptc/protocol.js` 552 行 |
| 最大函数 | `apply()` 约 402 行（`index.js:1282`）、`createCuaToolDef()` 约 978 行（`lib/ptc/tool.js:127`）、`humanAction()` 218 行（`lib/actions.js:299`）、`screenObserve()` 153 行（`lib/observe.js:1404`）、`validateRequest()` 237 行（`lib/ptc/protocol.js:231`）、`connectCua()` 302 行（`lib/ptc/facade.js:70`） |
| import 图 | 36 个模块 **0 个循环依赖**；高扇入：`snapshot.js`/`cua.js` 各 9、`windowMap.js`/`engine.js` 各 5；高扇出：`index.js` 18、`actions.js` 13、`observe.js`/`ops.js` 各 10、`ptc/tool.js` 8 |
| 测试/评测 | `tests/` 约 10k 行、34 套离线；`evals/` 60 个 `.mjs` 脚本约 11.9k 行 |
| 本地验证 | `npm test` 34 套 / 1131 项 / 0 失败；`npm run check` 907 项（语法 62/62）；`docs:check` 15 项；`pack` 78 文件（本文加入前） |

### 2.2 方法与限制

- 静态扫描：模块 import/export 图、模块级可变状态、`spawn` 调用点、工具名清单、导出使用情况、重复函数。
- 行为验证（纯函数，不触桌面）：用 `lib/policy.js` 的 `normalizeAutonomy` / `evaluatePolicy` / `resolvePolicyDecision` 直接验证 §3.2、§3.3 的两条策略路径。
- 未做：重构后的基准/延迟测量、并发 Agent 压测、DeepSeek 官方 `deepseek-flash` addition-only 主路由缓存实验；mock host 的 toolHistory 重启/fork、PTC 下一步 SDK、0.2.2 降级、paste/inputGap live（EVIDENCE §47）与 opencode-go/deepseek-v4.1-flash 3×3 实测（EVIDENCE §49，保持 opt-in）已于 2026-12-15 补齐。
- 行号以 2026-12-14 工作树为准；实施时以实际代码为准并同步本文件状态。

## 3. 高优先级问题（正确性 / 安全）

### 3.1 P0-1：会话级状态实际是进程全局

**现状清单**

| 状态 | 位置 | 设计意图 | 实际作用域 |
|---|---|---|---|
| 当前快照 | `lib/snapshot.js:11` | 单会话单快照 | 全进程；`apply()` **未清空** |
| 降噪/差分/zoom/access 缓存 | `lib/observe.js:33,722,723,730,315` | 会话内复用 | 全进程；`dedupReset()`（`:971-976`）只清 `DEDUP_STATE`/`OBSERVE_HISTORY`/`LAST_ZOOM`/`ACCESS_CACHE`，**不清 `APP_IDENTITY_CACHE`** |
| 有上限缓存 | `OBSERVE_HISTORY_MAX=8`、`LAST_ZOOM` ≤8、`APP_IDENTITY_CACHE_MAX=64` | 防膨胀 | `DEDUP_STATE` **无上限、无 TTL**（`:722`） |
| loopGuard 重复点击记录 | `lib/loopGuard.js:18` | 会话内去重 | 全进程；`apply()` 清 |
| guarded 会话批准 | `lib/policy.js:37` | 每会话一次 | 全进程、按 `app:<name>`/`pointer:real` 全局键；`apply()`/`stop` 清 |
| 委派预算 `taskCalls` | `lib/task.js:63` | “每会话”上限（`docs/CONFIGURATION.md:56`） | 全进程；只在 `apply()` 清 |
| 输入未确认门禁 | `lib/snapshot.js:165` | 跨快照输入状态 | 全进程；`resetInputGuard` 清 |
| 其他 | `windowMap.js:9`、`human.js:27`、`nativeButtonTrigger.js:25`、`trajectory.js:19` | 缓存/防抖/轨迹 | 全进程；各自 `apply` 重置或生命周期管理 |

**影响**

1. **多 Agent/子 Agent 串快照**：父 Agent 观察窗口 A 后，子 Agent 观察窗口 B 会替换全局快照；父 Agent 不传 `snapshot_id` 的下一步会用 B 的编号/窗口。`computer_task` 确实会在同一进程创建子 Agent，`docs/PTC.md:124` 与 `docs/RUNTIME-PIPELINE.md:79` 已经承认“单会话单快照”，但代码没有阻止并发共享。
2. **跨会话权限/预算泄漏**：guarded 批准缓存与 `taskCalls` 没有 agent/session 键；一个会话的“允许本会话”会影响另一会话。
3. **热重载状态残留**：`apply()` 注释声称“每次 apply 视为全新会话状态”，但未 `clearSnapshot()`；旧快照在 TTL 内仍可被动作使用。
4. **内存增长**：`DEDUP_STATE` 按窗口/模式累积，保存整份映射元素数组；长期运行/大量窗口时不收敛。

**目标设计（P2 实施，先用 P0 止血）**

- 新增显式 `RuntimeState`（例如 `lib/runtimeState.js`）：
  ```text
  RuntimeState = {
    snapshot, inputGuards, dedup, observeHistory, lastZoom, appIdentityCache,
    loopGuard, policyApprovals, taskCalls, pendingInputGap...
  }
  ```
- 按 **Agent/session** 隔离（`WeakMap<Agent, RuntimeState>`；无 `exec.agent` 的场景退回一个显式 `defaultRuntime` 供测试/嵌入，不再散落模块全局）。`cfg`、driver info/capabilities、工具定义/注册表保持进程级。
- 状态函数改为接收显式 state（或由 `wrap/runGuarded` 绑定当前 runtime 后通过 context 传入），不再 import 模块级 `let snapshot`。
- `apply()` 只创建/替换 runtime，不再维护一长串手工 `resetXxx()` 清单。
- 迁移期间保留现有导出作兼容薄封装（只允许一个实现，不写双语义）；**不**用“再加一个 reset 函数”掩盖问题。

**P0 止血（在 P2 之前即可做）**

- `apply()` 补 `clearSnapshot()`、`APP_IDENTITY_CACHE.clear()`（或在 `dedupReset()` 中清）。
- `DEDUP_STATE` 增加容量上限（如 64）与按时间淘汰/未命中时清理。
- 明确并测试：`taskCalls` 与 `policy` 批准键至少加上 agent/session 作用域（见 §3.3）。
- 文档中“每会话”的表述在 P2 完成前保持如实（标注当前是单进程单活跃会话模型）。

**验收**

- 两个 Agent 对象交替 `screen_observe` 后，各自的 `resolveToken/resolveWindow` 只解析自己的快照（或明确失败 `snapshot_missing`），不会串窗。
- 同一进程再次 `apply()` 后旧快照立即失效（`snapshot_missing`）。
- 主 Agent 的 guarded 批准不影响子 Agent；另一 session 的委派预算独立计数。
- `DEDUP_STATE` 有界（测试插入 >N 个窗口/模式后 size ≤ 上限）。

### 3.2 P0-2：PTC 应用启动路径可绕过 `blockedApps`

**代码证据**

- `lib/ptc/tool.js:257-261` `launchAppRecord()`（`getApp()` 对未运行应用自动启动时使用）：
  - 有 `launchPath || bundleId` 时只传 `{ bundle_id: app.launchPath || app.bundleId }`，**不传 `name`**；
  - 否则才传 `{ name: app.name }`。
- `lib/ptc/tool.js:407-427` `launchApp()`：同时传 `name`，但把 `launchPath` 放进 `bundle_id`（`bundle_id: bundleId || launchPath`），没有 `launch_path` 字段。
- `lib/policy.js:87-104` `appIdentityRecord()`：对 `app_launch` 返回 `{ name: args.name, bundleId: args.bundle_id, launchPath: args.launch_path }`。
- `lib/policy.js:106-133` `matchesAppList()`：普通名字项只比 `identity.name`；`path:`/可执行路径项只比 `identity.launchPath`；`aumid:` 比 `identity.bundleId`。
- `index.js:848-863` `app_launch` 参数 schema 当前只有 `name` / `bundle_id` / `bring_to_front` / `creates_new_instance`，没有 `launch_path`。

**验证结果（纯函数直接调用）**

| 场景 | blockedApps | evaluatePolicy 结果 |
|---|---|---|
| 只传 `bundle_id` 路径 | `['Widget']`（按名字） | `allow`（`identity.name` 为空） |
| 传 `name:'Widget'` + 路径放入 `bundle_id` | `['path:C:\Tool\tool.exe']` | `allow`（`identity.launchPath` 为空） |
| 只传 `bundle_id` 同名 bundle | `['aumid:com.stub.App']` | `deny`（正常） |

**修复方案**

1. `app_launch` 增加可选 `launch_path`（schema/实现/文档/权限说明同步）；`launchApp` 调用时传 `{ name?, bundle_id?, launch_path? }`，其中 `launchPath` 单独放在 `launch_path`。
2. `launchAppRecord()` 与 `launchApp()` 共用同一个 `launchArgs(app)` 构造函数，永远把可用身份字段一起传（至少 `name` + 可用的 `bundle_id`/`launch_path`）。
3. `lib/policy.js` 的 `appIdentityRecord` 保持只读参数；可额外对“路径形状的 `bundle_id`”做 `launchPath` 兼容映射（防御旧调用方），但 UI/文档主路径用 `launch_path`。
4. 测试：`getApp` 自动启动、`launchApp` 显式启动 × `blockedApps` 三类项（`name` / `aumid:` / `path:`）全部 `POLICY_DENIED`；同时保留 `E32` 现有 name 拒绝用例。

### 3.3 P0-3：guarded 主 Agent 批准被缓存后泄漏给子 Agent

**代码证据**

- `lib/policy.js:275-293` `resolvePolicyDecision()`：先查 `sessionDecisions.get(approval.key)`（`:283-284` 命中 `allow` 直接返回 `{ok:true}`），之后才在 `:290` 判断 `origin === 'subagent'` 并拒绝。
- `lib/policy.js:37` 的缓存键来自 `evaluatePolicy` 的 `approval.key: app:${app}`（`:209` 附近）或 `pointer:real`（`:235` 附近），不含 agent/session 标识。
- `docs/AUTONOMY.md:24` 策略矩阵明确：`guarded` 下 `sensitiveApps` 是“主 Agent 询问；子 Agent 拒绝”。

**验证结果（纯函数直接调用）**

1. 主 Agent 对 `sensitiveApps: ['Stub']` 的点击产生 `ask`，`resolvePolicyDecision` 用 stub `userQuestions` 批准（`asks=1`，`ok:true`）。
2. 同一进程内子 Agent（`origin:'subagent'`）再触发同一 `ask`，`evaluatePolicy` 仍返回 `ask`，但 `resolvePolicyDecision` 命中缓存直接返回 `{ok:true}`，**没有询问也没有拒绝**。

**修复方案**

1. 把 `origin === 'subagent'` 检查移到缓存查询之前（子 Agent 一律不继承/不询问），或在 `evaluatePolicy` 第 4/5 步对 guarded 的 ask 直接检查 `subagent` 并返回 `policy_subagent_*` 拒绝。
2. `sessionDecisions` 的键加入 session/agent 作用域（如 `agentKey:app:<name>` / `agentKey:pointer:real`，或直接放进 per-Agent `RuntimeState`，见 §3.1）。
3. 测试：主 Agent 批准后子 Agent 对同一敏感应用必须失败（`policy_subagent_*`/`policy_approval_unavailable`）且不增加 `asks`；两个主 Agent（不同 session）批准互不影响；`resetPolicySession()` 行为保持现有 P26 用例。

### 3.4 P1-1：`inputGapMs` 覆盖与文档不一致

- `docs/CONFIGURATION.md:44`：">0 时，前台/系统输入动作前等待最近键鼠输入空闲至少该毫秒数"。
- 实际仅 4 处调用 `inputGapGate()`：`lib/actions.js:483`（click 的 foreground/modifier）、`:587`（type 的 foreground）、`:673`（key 的 forceForeground）、`:1072`（activate）。
- 未覆盖：`drag()` 的 foreground/modifier 路径、`scroll()`、`hover({real:true})`、`launchApp({bring_to_front:true})`、`cuaDeliver()` auto 模式下的 L2/L3 前台升级（`lib/cua.js:255+`）。

**方案（二选一，推荐 A）**

- **A（推荐，行为一致）**：把 input gap 检查收口到“真正要发前台/系统输入”的公共出口（`cuaDeliver` 的 foreground/升级分支 + `humanClick` 的 foreground 路径 + native helper 前），`inputGapMs=0` 时零调用/零开销。需要把 `inputGapGate` 结果映射为统一错误（`USER_ACTIVE`/`INPUT_GAP_TIMEOUT`），并明确不是安全边界。
- **B（文档如实收窄）**：文档改为“仅 click/type/key/activate 的显式前台路径”，其他路径不承诺。

**验收**：为 drag/scroll/hover real/launch bring_to_front 增加 inputGap 阈值拒绝用例（fake probe），并确认默认 0 时没有额外 probe 调用。

## 4. 结构复杂性与耦合热点

### 4.1 P1-2：`index.js` 组合根膨胀与双源参数白名单

- `index.js` 1685 行；`apply()` 1282-1683 约 402 行，混合：配置、状态重置、工具注册/降级、PTC 系统提示、`computer_do` 路由、`expand` 状态机与事件、日志。
- 本次 `expand` 在 `apply()` 内新增：`expandedByAgent` / `visibleNamesForSet` / `syncExpandAgent` / `expandForAgent` / `surfaceRuntime`（`index.js:1379-1424`）和注册/事件（`:1646-1668`）。
- 参数白名单双源：模块级 `toolParamNames`（`index.js:39`，在顶层 `defineTool` 写入 `:53`）与 per-apply `allowedParamNames`（`:1426`、`:1489`）。
- 模块级 `lastToolDefs`（`:147`）被每次 `apply` 覆盖；多实例/测试并行依赖“最后一次 apply”。

**目标拆分（不改变行为）**

| 新模块 | 职责 | 来源 |
|---|---|---|
| `lib/config.js` | `Config` schema、`normalizeConfig()`、默认值/校验 | `index.js` 配置区与 `apply` 前半 |
| `lib/tool-defs/*.js` | 观察/动作/运营/委派/元工具定义（纯数据 + 极薄 `wrap` 绑定） | `observeToolDefs`/`actionToolDefs`/`opsToolDefs`/`taskToolDefs`/`metaToolDefs` |
| `lib/pipeline.js` | `createWrap()` / `runGuarded()` / 参数白名单/异常与 `ACTION_META` | `index.js:1445-1582` |
| `lib/surface-expand.js` | `createExpandSurface({cfg, registryFactory, agents, on})`：per-Agent WeakMap、`expand`/`visible`/`groups`、事件同步 | `index.js:1379-1424,1646-1668` |
| `index.js` | 组合根：构建服务、注册、PTC 桥接、日志 | 约 200-300 行 |

**验收**：`toolDefinitions()` 仍返回 23 个定义且对象身份/ schema 不变；`npm test` 全绿；`expand` 测试可直接单测 `surface-expand`；删除 `toolParamNames` 双源（`defineTool` 返回值携带参数白名单或由 pipeline 从定义读取）。

### 4.2 P1-3：sidecar / 子进程基础设施重复

| 文件 | 形式 | 失败契约 | 不一致点 |
|---|---|---|---|
| `lib/nativeDialogs.js:64` | one-shot | 失败 → `null` | 用 `out += d` 拼 Buffer，无 `setEncoding('utf8')` |
| `lib/nativeMenus.js:35` | one-shot | `{status:'ok'|'timeout'|'unavailable'|'error'}` | 同上；有自己的 `defaultSpawn` |
| `lib/nativeButtonTrigger.js:58` | one-shot | 同上 | 与 nativeMenus 几乎逐行重复 |
| `lib/passwordScan.js:30` | one-shot | 失败 → `null` | **spawn 写死 `'powershell.exe'`，不读 `DSH_POWERSHELL`**；无 `setEncoding` |
| `lib/backgroundInput.js:83` | 持久客户端（213 行） | `Error.code` 分类 | 与 `privateDrag.js` 的持久状态机重复 |
| `lib/privateDrag.js:21-164` | 持久客户端 | 文本错误 | 类似 backgroundInput，但无 generation 语义/错误码不完全一致 |
| `lib/ptc/native.js:21/117` | one-shot ×2 | `{ok,code,error}` | `runScroll`/`runText` 两个几乎相同的 Promise 包装 |

**方案：`lib/sidecar.js`**

- `runSidecarJson({ scriptPath, args, timeoutMs, spawnFn, platform, exists, failure })`：统一 `DSH_POWERSHELL`（可 env 注入）、固定 argv、`setEncoding('utf8')`、超时 kill、单行 JSON 解析；返回统一的 `{ status: 'ok'|'timeout'|'unavailable'|'error', value?, error?, code? }`；各调用方只做结果映射以保留现有外部语义。
- `createPersistentSidecar({ scriptPath, args, spawnFn, platform, exists, idleMs, extraEnv })`：统一 persistent child 状态机（`child/buffer/inflight/queue/idleTimer/stderrTail/starting/generation`），`backgroundInput` 与 `privateDrag` 迁移。
- 保留每个模块现有的 `spawnFn` 注入与 fake-spawn 测试接口；迁移时先写 parity 测试再替换实现。
- 修复：`passwordScan` 跟随 `DSH_POWERSHELL`；所有 runner 统一 UTF-8 解码。

**验收**：新增 `sidecar.test.mjs`（超时/非零/坏 JSON/缺脚本/UTF-8 多字节/`DSH_POWERSHELL` 透传/冷启动/空闲退出）；原 native-dialogs/native-menus/native-button/background-input/private-drag 测试全绿。

### 4.3 P1-4：前台恢复与 capture 预取逻辑重复

- `lib/cua.js:345-390` `preflightForegroundAction()` 与 `:392-435` `escalateViaBringToFront()` 前半段几乎相同（bring_to_front → 前台动作 → 恢复原前台 → note），差异只是失败后是否重试。
- `lib/actions.js:262-291` `ensurePointerCapture()` 与 `lib/observe.js:1759-1789` screenZoom 的 capture-only 预取几乎相同，且两处 `markTokensStale()` 条件不完全一致。

**方案**：抽 `lib/foreground.js` 的 `bringToFrontAndRun({ tool, payload, call, onUnavailable })`，由两种策略传入是否重试；抽 `lib/capture.js` 的 `ensureCaptureContext(caps, pid, windowId, snap, { fromZoom })` 或把 observe 侧委托给 actions 的同名实现（保持单向依赖）。新增/保留 delivery.foreground 与 capture 相关测试作为 parity 守门。

### 4.4 P1-5：工具元数据与错误契约散落

**工具名清单散落**

| 位置 | 内容 |
|---|---|
| `index.js` | 工具定义、`PARAM_HINTS`、`computer_do` 描述 |
| `lib/dispatcher.js:43-60` | `EXPAND_GROUPS`（21 个隐藏工具分组） |
| `lib/guard.js:47-51` | `OPERATION_TOOLS` |
| `lib/policy.js:20-24` | `APP_ACTION_TOOLS` + `LOCKED_DENY_TOOLS` |
| `lib/driver/normalize.js:15-19` | `ACTION_TOOLS` |
| `lib/trajectory.js:115` | 可记录驱动参数白名单 |
| `lib/ptc/tool.js` | 约 20 处硬编码工具名 + 方法 dispatch |
| 文档/测试 | `docs/TOOLS.md` / `tests/docs.facts.json` / 多套测试 |

后果：新增/改名工具需要同时改 7-8 处，且 `guard` 与 `policy` 的集合已有意不同（menu/activate/hover 只在 policy），容易出现“一个入口拦了、另一个入口没拦”的策略分歧。

**错误语义靠文案解析**

- `lib/ptc/protocol.js:493-548` `receiptToPtcError()` 用中文/英文正则识别 `[snapshot_missing]`、`停止|computer_stop`、`未送达|delivery_failed`、`超时|timeout` 等；
- `lib/trajectory.js:52-60` `errorFlags()` 解析 `未送达[：:]`、`被引擎拒绝`；
- 测试里 300+ 处匹配 `.result` / `.message` 文本。

**方案**

- 引入 `lib/toolCatalog.js`（纯数据）：每个工具一条记录 `{ name, domain, group, snapshotRequired, policy: 'app'|'clipboard'|'delegate'|null, ptcRoute }`，`EXPAND_GROUPS`/`OPERATION_TOOLS`/`APP_ACTION_TOOLS`/`ACTION_TOOLS` 由它派生（保留显式测试断言集合完全一致，防止某天误改）。
- 结构化错误：在 `runGuarded`/`settleAction`/`PtcError` 路径继续扩展 `ACTION_META` 的 `code`（已有雏形），建立 `ErrorCode -> PtcCode` 表；`receiptToPtcError` 先看 `meta.code`/显式 `code`，文案正则仅作旧路径兜底；`trajectory.errorFlags` 同理优先结构化字段。
- 保持给模型的中文回执不变或仅追加说明，避免破坏模型行为与现有断言；迁移时分批替换正则分支并保留测试。

### 4.5 P2-1：`observe.js` 与 PTC 层体量

- `lib/observe.js` 1838 行混合：窗口选择/别名、AX 映射与渲染、差分、降噪、密码扫描、native-dialog、native/vision 决策、zoom、应用身份缓存；`actions.js`（`refreshSnapshotState`/`getLastZoom`/`isDocumentRole`）与 `ptc/tool.js`（`captureWindowBytes`/`driverAccess`）反向依赖其内部 helper。
- `lib/ptc/tool.js:127` `createCuaToolDef` 单函数 978 行包含 25 个方法与全部闭包状态；`lib/ptc/protocol.js:231` `validateRequest` 237 行大 switch；`lib/ptc/facade.js:70` `connectCua` 302 行。
- `lib/ptc/tool.js` 的 `authorizeNative()` 与 `index.js::runGuarded()` 各自做 policy 评估/审批/审计，规则变更需同步两处。

**渐进方案**

- `observe.js` 先按纯函数/有状态拆分：`observe/diff.js`（`contentFingerprint`/`diffObserve`/`compactForHistory`）、`observe/render.js`（`renderLine`/`renderObserveText`/`mapElementsForModel`）、`observe/target.js`（`pickObserveTarget`/`rankWindows`/别名）、`observe/zoom.js`；`observe.js` 只保留 `screenObserve` 编排与稳定导出。拆分前先加纯函数 fixture（已有 `observe.*` 测试作回归）。
- PTC：`protocol.js` 的 `validateRequest` 改为方法校验表（或按方法小函数）；`tool.js` 按 app/lifecycle/actions/native 拆分方法工厂；`authorizeNative` 与 `runGuarded` 共用一个 `authorizeAction()`。
- 不在 P0/P1 阶段动这些大文件，避免行为变化与机械搬移混在一起；每次只拆一个域，测试与文档同步。

### 4.6 P2-2：文档漂移与测试/评测卫生

**已发现文档漂移**

- `docs/CONFIGURATION.md:111`：仍写“`selectText/paste/sendKeyEvent` 仍返回 `CAPABILITY_UNAVAILABLE` + 替代路径”，与 0.7.0 已实现 `selectText`/`paste` 矛盾；
- `docs/AUTONOMY.md:123`：同样写“`selectText/paste/sendKeyEvent` 不近似，返回能力诊断”；
- `docs:check` 目前没有断言这类 PTC 方法状态，导致漂移未被抓出。

**建议**

- 把 PTC 方法状态（core/probe/不支持）加入 `docs.check.mjs` 的机器断言或由 `tests/docs.facts.json` + 文档片段校验；修正上述两处。
- 测试 harness：`tests/dynamic-surface.test.mjs` 自带 fake host，`tests/lib/harness.mjs`、`tests/dispatcher.test.mjs`、`tests/ptc.test.mjs` 各有近似 `makeCtx/session`；抽通用的 `makeAgentHost({agents, include, ptcPreset})` 到 `tests/lib/harness.mjs`（保持现有测试 API）。
- `tests` 里大量 `.result`/`.message` 子串匹配在 §4.4 结构化错误落地后可逐步改为断言 `code`；保留关键文案防回归测试。
- `evals/` 60 个脚本中有一次性/重复命名（`probe-menu.mjs`/`probe-menu2.mjs`、`probe-newsession{,2,3}.mjs`、`probe-picker{,2}.mjs` 等）与重复的 runner 逻辑；不进 npm 包，低优先级，建议在 `evals/RETIRED.md` 标注或在后续实验中合并通用 helper。

### 4.7 本次 `surfaceMode=expand` 实现的自审项

| 项 | 现状/证据 | 处理建议 |
|---|---|---|
| 默认模式输出 schema 变化 | `index.js:1150-1159` 把 `groups`/`addedTools`/`effective` 无条件加入所有模式的 `computer_do` output schema；默认输入 schema 未变 | 若严格坚持“默认 schema 不变”，改成仅 `expand` 模式声明或放入 `data`；否则在 `DYNAMIC-SURFACE` 与 `TOOLS` 明确记录 |
| 启动时序依赖 | `supportsAgentScopedTools()`（`index.js:70-80`）要求 `agents.list` 在 `apply()` 时已存在；晚挂载时仅 warning 降级 dispatcher | 将能力判定/降级提示延后到首次 `agent/created`/`agents.list()` 可用时；或文档明确宿主需先提供 agents |
| 双层校验 | `groups` 未知值先被 `defineTool` schema enum 拒绝；`resolveExpandGroups` 的中文错误只在直接调用/空数组路径可达 | 保留一层或统一错误映射；简化测试预期 |
| `tools` 字段过载 | `catalog`/`status` 返回隐藏工具、`call` 返回路由工具、`expand` 返回新增工具（`index.js:1155` schema 描述） | 后续新增字段而不是复用，或拆成 `hiddenTools`/`addedTools` |
| 共享快照 | expand 只隔离工具可见面，快照仍全局（§3.1）；并发/子 Agent 仍受影响 | 依赖 P2 RuntimeState；在 `DYNAMIC-SURFACE` 限制中明确 |
| 真机验证 | 真实 dsh 0.3 `tool-addition` 探针与 `deepseek-flash` 缓存实验未做 | 保持默认 `dispatcher` 与实验 opt-in 表述，完成 §6 阶段后再评估 |

## 5. 目标模块边界与设计约束

### 5.1 目标依赖方向

```text
index.js（组合根：配置、宿主注册、PTC 桥接）
  ├─ lib/pipeline.js（wrap / guard / policy / repeat / error / ACTION_META）
  ├─ lib/surface-*.js（dispatcher / expand 注册表视图）
  ├─ lib/tool-defs/*.js（纯工具定义，按域）
  ├─ lib/actions.js / observe.js / ops.js / task.js（域实现）
  │    ├─ lib/policy.js / guard.js / receipt.js / snapshot.js（核心语义；仅通过 RuntimeState 访问会话状态）
  │    └─ lib/ptc/*（PTC 协议/对象层）
  ├─ lib/cua.js → lib/driver/*（唯一驱动 I/O；纯函数归一化/能力）
  └─ lib/sidecar.js（唯一 PowerShell 子进程出口；供 native*/backgroundInput/privateDrag/ptc.native 使用）
```

约束：

1. 无循环依赖；域模块不得反向依赖 `index.js`；`observe.js`/`actions.js` 不再导出供其他域直接调用的内部 helper，改为独立子模块导出。
2. 所有会话状态只能来自显式 `RuntimeState`（P2 后），模块顶层只允许不可变常量与进程级缓存（driver info、配置）。
3. 所有子进程调用只能走 `lib/sidecar.js`；不得新增独立 `spawn` 包装（tests spawn 桩除外）。
4. 同一个动作语义只能有一个实现：兼容只做参数/返回值投影，不写第二套业务逻辑（`lib/driver/` 仍是唯一驱动版本兼容层）。
5. 错误语义以结构化 `code`/`meta` 为准，中文/英文文案只负责给模型的可读回执。
6. 保留 fail-closed、`unknown != success`、`suspected_noop`、凭据硬保护和 `ACTION_META` 现有语义。

### 5.2 关键数据模型（草案）

- `RuntimeState`：`{ snapshot, inputGuards, dedup, observeHistory, lastZoom, appIdentityCache, loopGuard, policyApprovals, taskCalls }`；由 `WeakMap<Agent, RuntimeState>` + `defaultRuntime` 管理；`getRuntime(exec)` 在 `wrap` 绑定。
- `ToolCatalogEntry`：`{ name, domain, group, snapshotRequired, policyClass, ptcRoute?, risk }`；派生 dispatcher 分组、guard/policy 工具集合、driver 归一化 action 集合。
- `SidecarResult`：`{ status: 'ok'|'timeout'|'unavailable'|'error', value?, error?, code? }`；模块内再映射到 `null`/拒绝回执/`Error.code` 以保持现有外部行为。

## 6. 分阶段执行计划

> 原则：每个阶段独立可合并、全部门禁保持绿色；不把“行为修复”和“机械搬移”放同一个提交；不改变默认 `surfaceMode`/安全默认。

### 阶段 0：P0 正确性小修（优先）

| 步骤 | 改动 | 测试/验收 |
|---|---|---|
| 0.1 | PTC `launch_path`/`launchArgs` 修复（§3.2，含 `getApp` 自动启动） | `policy.test`/`ptc.test` 新增 name/aumid/path 拒绝矩阵；`TOOLS`/`PTC` 同步 |
| 0.2 | guarded 子 Agent 检查提前 + 批准缓存作用域（§3.3） | `policy.test`：主批准后子拒绝；双 session 隔离；P22-P26 仍过 |
| 0.3 | `apply()` 补清 `snapshot` 与 `APP_IDENTITY_CACHE`；`DEDUP_STATE` 有界（§3.1 止血） | 新增重载清快照测试、DEDUP 上限测试 |
| 0.4 | `inputGap` 收口或文档收窄（§3.4，推荐 A） | 新增 drag/scroll/hover/launch fake probe 用例或更新 CONFIGURATION |
| 0.5 | 修正 `docs/CONFIGURATION.md:111`、`docs/AUTONOMY.md:123` 并加 `docs:check` 断言 | `docs:check` 通过；后续漂移可被门禁发现 |

### 阶段 1：重复基础设施收敛（行为不变）

1. `lib/sidecar.js` 落地，迁移 7 个 runner；先为每个模块写现有 fake-spawn 行为 parity 断言。
2. 抽 `lib/foreground.js` 与共享 capture 预取；迁移 `cua.js`/`actions.js`/`observe.js`。
3. 验收：`npm test`（新增 `sidecar.test.mjs` 后更新 `docs.facts.json` 的 `offlineSuites/offlineChecks`、`TESTING`/`VERIFICATION`/`store-evidence` 计数）；`npm pack` 更新新增 `lib/sidecar.js`/`foreground.js` 等文件数与 `store-evidence` 清单。

### 阶段 2：工具目录、expand 抽取与结构化错误

1. 新增 `lib/toolCatalog.js`，派生已有集合；加“覆盖全部 23 工具、与 dispatcher 分组/guard/policy 一致”的测试。
2. 抽 `lib/surface-expand.js` 出 `index.js`；处理 §4.7 的输出 schema/boot-order/重复校验决定。
3. `ACTION_META`/`PtcError` 结构化 `code` 映射，`receiptToPtcError` 改为优先 `meta.code`；`trajectory.errorFlags` 读结构化字段；逐步减少文案正则。
4. 验收：`dynamic-surface.test` 可单测 surface 模块；PTC 185 项与全部 dispatcher/schema 测试通过；文档更新（`TOOLS`/`CONFIGURATION`/`PTC`/`DYNAMIC-SURFACE`/`ARCHITECTURE`）。

### 阶段 3：按域拆分大文件

1. `observe.js` 拆出 diff/render/target/zoom 子模块（先搬纯函数，保持导出）。
2. `ptc/protocol.js` validateRequest 表驱动；`ptc/tool.js` 方法工厂按域拆分；`authorizeNative` 与 `runGuarded` 共用 `authorizeAction`。
3. `index.js` 拆出 config/tool-defs/pipeline（若阶段 2 未完成则一并做到组合根 < ~400 行）。
4. 验收：行为零变化（所有现有测试 + 新增 parity fixtures）；文档模块地图更新。

### 阶段 4：per-Agent/Session RuntimeState（最大变更，独立提案）

1. 新增 `lib/runtimeState.js`，先在测试/新路由上并行验证（旧全局导出保留薄适配，但只调用同一实现）。
2. 按顺序迁移：snapshot → inputGuards → dedup/history/zoom → loopGuard → policyApprovals → taskCalls；每迁一项补隔离测试并跑全量。
3. 清理 `apply()` 的手工 reset 清单；更新 `ARCHITECTURE`/`RUNTIME-PIPELINE`/`TOOLS`/`AUTONOMY`/`PTC` 的状态语义（单会话→per-agent）。
4. 验收：两个 Agent 交替观察/动作互不串窗；子 Agent 与父 Agent 快照/预算/批准隔离；所有现有 34+ 套测试通过；`npm pack`/文档计数同步。

## 7. 验证与门禁

- 每个提交/阶段：`npm test; echo $?`（当前 37 套 / 1182 项）、`npm run check`（907 项；语法 92/92）、`npm run docs:check`（16 项）、`npm pack --dry-run --json` 与 `tests/docs.facts.json`/`docs/store-evidence.md` 对齐。
- 新增测试优先放在现有套件；新增文件必须同步 `package.json` 的 `scripts.test`、`tests/docs.facts.json` 的 `offlineSuites`/`offlineChecks`、`docs/TESTING.md` 套件表与 `VERIFICATION.md`/`store-evidence.md` 的计数。
- 涉及发布文件的改动（新增 `lib/*.js`、`docs/*.md`）必须同步 `docs/store-evidence.md` 打包清单与 `packFiles`；`tests/`/`evals/` 不进包。
- 正确性修复必须配可复现的失败测试（先红后绿）；不把“仅离线桩通过”写成真机/缓存已验收。
- 文档门禁增强：把本次发现的两处 PTC 方法状态漂移纳入 `docs.check`（例如校验 `CONFIGURATION`/`AUTONOMY` 不再声称已实现方法不可用，或引用 `METHOD_SUPPORT` 状态表）。

## 8. 风险、开放问题与不做清单

### 8.1 风险与缓解

| 风险 | 影响 | 缓解 |
|---|---|---|
| RuntimeState 迁移面大（snapshot 等被 9+ 模块 import） | 回归难定位 | 分状态迁移、每步薄适配、全量测试 + 双 Agent 隔离测试；不一次替换所有调用 |
| 策略修复改变既有行为/测试 | 既有自动化断言变化 | 明确这是安全修复；新增回归用例；保留现有 allow 路径；在 CHANGELOG/ROADMAP 记录 |
| sidecar 抽取改变超时/错误语义 | 回退/重试判断错误 | 每个模块先写 parity 断言；保留原结果映射；统一 UTF-8/超时语义需显式测试 |
| toolCatalog 过度抽象 | 新增一个必须同步的“中央清单” | 只派生已有集合，字段保持最小；加一致断言；不引入运行时动态注册 |
| 结构化错误迁移 | 旧文案兼容性 | 保留 `receiptToPtcError` 文本兜底；分阶段替换并保留旧测试 |
| 拆分 `index.js`/`observe.js`/PTC | 大量机械 diff | 只搬不改语义；先加 parity 快照（schema/工具描述/回执样例）后搬移 |

### 8.2 开放问题（实施前定稿）

1. RuntimeState 的隔离键：按 **Agent**（`WeakMap<Agent, ...>`）还是按 session id？子 Agent 是否应与父 Agent 共享工具可见面但独立快照？建议：工具可见面走 `AgentToolRegistry`，快照/预算/批准独立 per-Agent；`computer_task` 显式决定是否继承。
2. guarded 下子 Agent 对主 Agent 已批准应用的策略：默认拒绝（符合 `AUTONOMY` 矩阵）；若产品要“继承”，必须显式配置并写文档/测试。
3. `inputGapMs` 收口范围：是否覆盖所有前台/系统动作（包括 auto 升级），还是仅显式前台参数？需确认对性能/时延的影响。
4. `expand` 默认模式输出 schema 是否严格保持 0.7.0 之前形态（把 `groups/addedTools/effective` 仅放 expand 或 `data`）？需在发布 0.7.0 前定稿。
5. `launch_path` 成为 `app_launch` 公开参数后的权限/文档兼容性；是否允许仅传 `launch_path` 启动。
6. 阶段 1 sidecar 抽取是否合并 `backgroundInput` 与 `privateDrag` 的持久客户端（两者 idle/错误语义有细微差别，建议先统一接口再统一实现）。

### 8.3 明确不做

- 不做大爆炸重写或一次性全文件重排；不在同一提交混入功能/行为变更与机械搬移。
- 不恢复旧 `dynamic` enter/exit 自动回落；不改默认 `surfaceMode=dispatcher`。
- 不合并 PTC 与 native 工具的业务语义；不绕过 `defineTool`/`wrap`/`guard`/`policy`/`stop`/`ACTION_META`。
- 不把文案正则长期当协议；不在 `actionSent`/未验证/拒绝语义上放松 fail-closed。
- 不为单一调用点新增抽象；不因重构改变驱动的归一化/能力学习或安全边界。

## 9. 实施记录与文档同步清单

实施某阶段时同步：

| 文件 | 何时 |
|---|---|
| 本文件（状态/已完成项/实测结果） | 每阶段开始/结束 |
| `docs/ARCHITECTURE.md`（模块地图、运行时状态、工具目录/管线） | 拆分与 RuntimeState |
| `docs/RUNTIME-PIPELINE.md`（状态归属、错误契约） | P0/P2 |
| `docs/AUTONOMY.md` / `docs/PTC.md`（策略/方法修复与状态） | P0/P1/P2 |
| `docs/CONFIGURATION.md` / `docs/TOOLS.md`（inputGap、launch_path、schema） | 阶段 0/2 |
| `docs/TESTING.md` / `VERIFICATION.md` / `docs/EVIDENCE.md`（新测试计数、真实结果） | 每阶段测试变更 |
| `docs/store-evidence.md` / `tests/docs.facts.json`（打包文件与计数） | 新增/删除发布文件或测试后 |
| `CHANGELOG.md` / `ROADMAP.md`（C24 状态、决策） | 阶段交付/发布 |

当前状态：**阶段 0–4 已实施**（阶段 3 除 observe zoom 保留在 observe.js 编排外均完成，见 §9.1）；真机 host mock 探针/重启/fork/PTC/0.2.2 降级、paste/inputGap live（EVIDENCE §47）与 opencode-go/deepseek-v4.1-flash 3×3 实测（EVIDENCE §49）已于 2026-12-15 补齐；DeepSeek 官方主路由未测。

### 9.1 实施记录（2026-12-14）

| 阶段 | 状态 | 已完成 | 验收/证据 |
|---|---|---|---|
| 0.1 PTC 启动策略 | ✅ | `app_launch` 新增 `launch_path`；PTC `launchArgsFor` 同传 name/bundle_id/launch_path；`getApp` 自动启动同一路径；policy 对路径形状 `bundle_id` 兼容映射 launchPath | `tests/policy.test.mjs` P27-P28；`tests/ptc.test.mjs` E31/E32b-E32e（name/path/aumid 与 getApp 自动启动） |
| 0.2 guarded 子 Agent | ✅ | subagent 检查提前到缓存命中前；批准缓存改为 per-Agent WeakMap；guarded 敏感应用子 Agent 直接 `policy_subagent_app` 拒绝 | policy P29-P31（主批准后子拒绝且不增加询问、双主 Agent 隔离） |
| 0.3 apply/DEDUP | ✅ | `apply()` 调 `resetRuntimeState()` + `clearSnapshot` 语义；`APP_IDENTITY_CACHE` 随 `dedupReset`/RuntimeState 清空；`DEDUP_STATE` 上限 64 + 30min TTL 淘汰 | observe.dedup R1-R3（重载清快照/身份缓存、size≤64） |
| 0.4 inputGap 收口 | ✅ | 新增 `lib/inputGap.js`；覆盖 click/type/key/scroll/drag/激活/hover real/app_launch bring_to_front；`inputGapMs=0` 零 probe | background-input J1-J9（fake probe 阈值拒绝/未调 driver/默认零调用） |
| 0.5 文档漂移门禁 | ✅ | 修正 CONFIGURATION/AUTONOMY 的 selectText/paste/sendKeyEvent 漂移；`docs.check` 增加 `METHOD_SUPPORT` core 方法状态断言（16 项） | `npm run docs:check` 通过；后续漂移可失败 |
| 1.1 sidecar 收敛 | ✅ | 新增 `lib/sidecar.js`（one-shot `runSidecarJson` + persistent `createPersistentSidecar`）；迁移 nativeDialogs/nativeMenus/nativeButtonTrigger/passwordScan/ptc/native、backgroundInput/privateDrag；passwordScan 跟随 DSH_POWERSHELL + UTF-8 | `tests/sidecar.test.mjs` 17 项；原 native/background/ptc 测试全绿 |
| 1.2 foreground/capture | ✅ | 抽出 `lib/classify.js`、`lib/foreground.js`（preflight/escalate 共用 bring_to_front→动作→恢复）、`lib/capture.js`（pointer capture 预取共用） | delivery.foreground/failures、action-bounds、observe/coords 等全绿 |
| 2.1 toolCatalog | ✅ | 新增 `lib/toolCatalog.js` 单一来源；dispatcher `EXPAND_GROUPS`、guard `OPERATION_TOOLS`、policy `APP_ACTION_TOOLS`/`LOCKED_DENY_TOOLS`、driver `ACTION_TOOLS` 由它派生 | `tests/tool-catalog.test.mjs` TC1-TC6 |
| 2.2 surface-expand | ✅ | 抽出 `lib/surface-expand.js`；默认/非 expand 的 `computer_do` 输出 schema 不再声明 expand 字段；`supportsAgentScopedTools` 不再要求 `agents` 在 apply 时已存在；删除 `toolParamNames` 双源 | dynamic-surface 71 项全绿；E 节 legacy 降级仍通过 |
| 2.3 结构化错误 | ✅ | `ACTION_META` 抽到无依赖 `lib/actionMeta.js` 破环；`receiptToPtcError` 优先映射 meta.code；`trajectory.errorFlags` 读取结构化 meta；`runGuarded` 保留 err.code；`lib/authorize.js` 统一 runGuarded 与 PTC native 授权 | PTC 185、trajectory、schema 全绿 |
| 3 大文件按域拆分 | ✅（zoom 保留在 observe 编排） | `observe.js` 拆出 `observe/format.js`/`target.js`/`diff.js`/`render.js`（1071 行，screenZoom 仍与 screenObserve 同文件以共享降级链）；`ptc/protocol.js` validateRequest → `VALIDATORS` 表；`ptc/tool.js` 拆为 `tool-core.js`/`tool-app.js`/`tool-interact.js`/`tool-support.js`（139 行组合）；`index.js` 拆出 `config.js`/`pipeline.js`/`tool-defs/*.js`（314 行组合根） | 全量 37 套 / 1182 项绿；语法 92/92；pack 105 |
| 4 per-Agent RuntimeState | ✅ | 新增 `lib/runtimeState.js`（WeakMap<Agent> + AsyncLocalStorage）；snapshot/inputGuards/dedup/observeHistory/lastZoom/appIdentityCache/accessCache/loopGuard/taskCalls 迁移；`wrap`/`wrapPtc` 绑定运行时；`apply()` 一次换代；policy 批准缓存保持 per-Agent 隔离 | `tests/runtime-state.test.mjs` RS1-RS7；全量 37 套 / 1182 项通过 |

当前门禁：`npm test` **37 套 / 1182 项 / 0 失败**；`npm run check` **907 项**（语法 92/92）；`docs:check` **16 项**；`npm pack --dry-run --json` **105 文件**（无 tests/evals）。未完成项如实保留：DeepSeek 官方 `deepseek-flash` addition-only 主路由缓存实验未测（opencode 回退路由 3×3 实测 9/9 pass，保持 opt-in）；2026-12-15 已升级 dsh 0.3.0-rc.2 并完成差异审计与基础验证（EVIDENCE §51）；observe zoom 仍在 observe.js（与 screenObserve 共用降级链）。

## 10. 参考与证据

- 本次审查基线文件：`index.js:39,147,1140-1160,1282-1683`；`lib/snapshot.js:11,165,202`；`lib/observe.js:33,315,722-730,971-976,1759-1789`；`lib/policy.js:20-24,37,87-133,157-260,275-293`；`lib/guard.js:47-51`；`lib/task.js:63`；`lib/loopGuard.js:18`；`lib/human.js:27`；`lib/nativeButtonTrigger.js:25`；`lib/windowMap.js:9`。
- 重复实现：`lib/nativeDialogs.js:64`、`lib/nativeMenus.js:35`、`lib/nativeButtonTrigger.js:58`、`lib/passwordScan.js:30`、`lib/backgroundInput.js:83`、`lib/privateDrag.js:21-164`、`lib/ptc/native.js:21,117`、`lib/cua.js:345-435`、`lib/actions.js:262-291`。
- PTC/错误契约：`lib/ptc/tool.js:127,257-261,407-427,999-1027`；`lib/ptc/protocol.js:231,493-548`；`lib/ptc/facade.js:70`；`lib/trajectory.js:52-60`；`lib/driver/normalize.js:15-19`。
- 文档漂移：`docs/CONFIGURATION.md:111`、`docs/AUTONOMY.md:123`。
- 现有规划：[DYNAMIC-SURFACE](DYNAMIC-SURFACE.md)（`expand` 实现与待做真机/缓存验证）、[TESTING](TESTING.md)、[EVIDENCE](EVIDENCE.md) §42/§43。
- 审查方法补充：import 图统计（36 模块 0 环）、模块级状态与 `spawn` 扫描、长函数/长行统计、`evaluatePolicy`/`resolvePolicyDecision` 纯函数直接验证（§3.2/§3.3）；当前门禁输出见 `tests/docs.facts.json`。
