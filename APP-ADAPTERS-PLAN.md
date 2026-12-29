# APP-ADAPTERS-PLAN — 特定应用语义适配器（已文档化排期，暂不实施）

> 状态：**冻结 / 仅文档化排期（2026-12-30 用户决定）**。本文件只记录设计、排期、权限边界、评测口径与解冻触发条件，**不是当前实现承诺**，不进入 npm 包，不改变当前 25 工具面、40 个配置键或任何默认行为。
> 相关：[ROADMAP](ROADMAP.md) C32 / §3 A23 · [VERIFICATION](VERIFICATION.md) §1.40 · [docs/EVIDENCE](docs/EVIDENCE.md) §130 · [FAST-MODE-PLAN](FAST-MODE-PLAN.md)（同类根目录规划文档，不入包）。

## 1. 决策记录

- **2026-12-30**：用户决定暂时不做针对特定类型软件的额外适配；浏览器 CDP、Office COM、files、PDF 等应用边界适配器**暂缓实施**，仅文档化排期。
- 当前已落地且保留的是**通用语义根治第一阶段**：插件侧 UIA 控制模式（`uiaPatterns: off|auto`，默认 off）+ P0 语义/前台足迹指标（VERIFICATION §1.40，EVIDENCE §130）。它不针对特定软件，不引入文件写入/网络/COM，不改变默认路径。
- 在用户明确重新批准并满足 §6 触发条件前，**不在核心包加入特定应用适配器代码、`computer_app` 工具、适配器配置键或权限面**。

## 2. 背景与定位

L1/L2/L3、native-dialog/native-menu/native-button、B0–B3 与输入所有权治理已覆盖“有语义通道时如何不抢前台”。剩余前台压力来自三类：

1. 语义通道覆盖不足（驱动 L1 以 Invoke/Value 为主；应用对象模型无旁路）；
2. 必须真实输入的残余动作（组合键、modifier 点击、拖拽、Canvas/自绘、IME）；
3. 时间/串行独占（驱动 MCP 串行队列中的 UIA 30s 超时与队列级联）。

独立桌面/VM 因部署、授权、登录态同步与维护成本过高不采用。曾评估的折中路线是“应用边界自动化适配器”，本文件记录其设计，但**当前不实施**。

## 3. 三项已讨论的拍板结论（若未来恢复时沿用）

### 3.1 权限边界：核心与适配器分离（companion）

- **主包保持**：25 工具、无文件读写、`writePaths: []`、核心无网络（仅保留现有 sidecar/loopback 无关能力）；
- **适配器 companion 独立发布/声明权限**：文件 roots、浏览器自有 profile 与 loopback CDP、下载目录、Office COM PowerShell helper；
- 通过核心暴露的薄适配器宿主接口复用 `wrap/guard/policy/stop`、RuntimeState/generation、快照失效、回执与轨迹白名单；
- 若宿主不支持跨插件服务，才考虑单包可选模块方案，但必须完整更新 `PERMISSIONS.md`、`package.json` 的 `commands/writePaths/externalServices`、`docs/SECURITY.md` 与 STORE 证据。

### 3.2 评测口径：GUI 基线与 hybrid 双轨

- 现有 S4 `simple/realistic` 的 GUI 轨道题面、setup、oracle、门禁**一律不变**；
- 新增 `--track hybrid` 独立结果字段/日志后缀/汇总，**不得混算** GUI 基线；
- hybrid 可记录 `adapterCalls/uiaPatternCalls/foregroundMs/focusSteals/userActiveRefusals/stateConflicts/fallbackReasons`；
- `sec01–sec04` 与 t11 保留为安全/残余手势对照；适配器必须走同一 guard/policy/stop/密码与 roots 拒绝语义，并新增自己的负向测试；
- 对外只声称“混合自动化任务完成能力”，不把 API 完成说成纯 GUI CU 提升。

### 3.3 建议顺序（恢复时）

1. P0 指标与任务通道矩阵（已部分落地：`fastMetrics` 语义/前台指标）；
2. P1 核心 UIA Pattern（已落地，见 VERIFICATION §1.40）；
3. P2 companion 适配器宿主 + browser owned CDP（临时 profile、语义 snapshot/ref、fill/select/check/click/download/waitFor、密码脱敏、仅精确自有 PID 清理）；
4. P3 Office attach-only COM：Excel（`setRange/readRange/addChart/saveAs`）→ PowerPoint → Word；绑定新鲜快照 pid/hwnd + `Application.Hwnd` 校验，多实例歧义 fail-closed；永不 Quit/Close 用户文档；超时只 kill 自己的 helper；修改后失效快照并读回 proof；
5. P4 files（roots 白名单、无 delete/覆盖、`moveMany` 全量预检）、PDF 只读（依赖 spike）、`slowWindow` 熔断、batch 单租约。

## 4. 未来若恢复的设计要点（摘录）

- **显式 vs 透明**：应用适配器只能通过显式 `computer_app` 调用，不把现有 `computer_click/type/key` 静默改道；UIA Pattern 仍只作为驱动 L1 明确 `background_unavailable` 后的透明补位（已实现）。
- **协议**：`status` 区分 `confirmed/unverifiable/not_applicable/unavailable/stale_target/conflict/denied/failed`；仅 `dispatched:false` 且安全状态可回退原 GUI 链；已派发未确认/超时永不自动重试或换通道。
- **语义目标**：UIA 控件指纹（role+name+automationId+rect）、浏览器 `documentId/loaderId+ref`、Office 文档 key + 对象路径、规范化文件路径；每个 Agent 独立槽位，stop/apply/resume 清理。
- **状态级并发**：语义写前读 CAS 基线、写后读回 proof、按目标加锁（不占全局输入租约，不阻塞用户）；用户并发修改返回 `STATE_CONFLICT` 且不写；修改后让屏幕快照/浏览器 ref 失效。
- **权限与安全**：适配器不绕过密码框/密码文档保护；`allowedApps/blockedApps/sensitiveApps/locked/guarded` 复用；files/office 路径限制在配置 roots；不暴露任意 JS eval / 任意 COM 方法 / shell。
- **残余物理动作**：拖拽、Canvas/自绘、自由笔迹、IME、无 API 快捷键仍走现有 L2/L3、自适应等待与 CAS 恢复；不因适配器重启而移除。

## 5. 未做事件（截至冻结日）

- 无 `computer_app` 工具、无适配器配置键、无 companion 包、无 `tools/office-com.ps1`、无 CDP provider、无 PDF 解析依赖；
- 未跑真实模型 S4 GUI/hybrid 对照、perf72；现有默认仍 `uiaPatterns: off`。

## 6. 解冻触发条件（与 ROADMAP A23 一致）

全部满足才恢复讨论与实施：

1. 用户明确重新批准“做特定应用语义适配器”；
2. 非适配器路径的轨迹指标（`foregroundMs/foregroundActions/userActiveRefusals`）证明残余前台占比值得投入，且明确目标 provider；
3. 确认权限隔离方案（优先 companion 独立权限）与混合评测口径（GUI 基线不变、hybrid 独立统计）；
4. 选定单个 provider 完成独立设计评审（权限、超时/清理、目标绑定、读回 proof、失败边界与回退规则），再按 provider 逐个落地。

## 7. 复现/核对入口

- 当前实现状态：[VERIFICATION §1.40](VERIFICATION.md) · [docs/EVIDENCE §130](docs/EVIDENCE.md)
- 路线与触发条件：[ROADMAP](ROADMAP.md) §2 C32、§3 A23、§9 决策记录、§10 触发条件速查
- 权限边界：[PERMISSIONS.md](PERMISSIONS.md) · [docs/SECURITY.md](docs/SECURITY.md)
- 通用语义模式（已实现、默认 off）：[docs/CONFIGURATION.md](docs/CONFIGURATION.md) `uiaPatterns` · [docs/TOOLS.md](docs/TOOLS.md) §4.2 · [docs/RUNTIME-PIPELINE.md](docs/RUNTIME-PIPELINE.md) §5.2
