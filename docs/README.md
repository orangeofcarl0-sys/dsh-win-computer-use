# 文档索引 — dsh-win-computer-use

> 目的：按“读者要做什么”组织全部文档，并明确每篇文档描述的是**当前实现**、**历史证据**还是**研究分析**。
> 读者：使用者、集成者、维护者、安全审查者、评测者。
> 状态：当前索引（最后核对 2026-12-29；npm `latest` 正式版 `0.9.0`（tag `v0.9.0`）；dev 预发布 **`0.10.0-dev.0`**（tag `v0.10.0-dev.0`、npm dist-tag `dev`）对应 dsh **`0.4.0-alpha.1`**，正式版仅在 dsh rc 版本发布；本机 dsh 已升级 **`0.4.0-rc.1`**（官方 CU `0.4.0-rc.1`）并完成差异审计、作用链路核对与基础测试（见 [EVIDENCE §81](EVIDENCE.md)）；快速模式 `fastMode: balanced`（opt-in，默认 off；39 键）与候选预设见 [CONFIGURATION §5.6](CONFIGURATION.md) 与 [FAST-MODE-PLAN](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/FAST-MODE-PLAN.md)，阶段 1 测量与 E1–E3 真实模型记录见 [EVIDENCE §82–§83](EVIDENCE.md)；只读 `--dump-config` 观察到用户 web profile 已安装 `0.10.0-dev.0`，本轮未修改）；2026-12-29 输入所有权根治第一批（精确 `capturedAtUtc` 归属/`preSendGuard`/自动升级不抢前台/helper 与 `inputGap` fail-closed/B0 无 `WM_ACTIVATE`）与测试真值、安全证据、浏览器隔离、UIA 指纹、release-live 85/85 见 [EVIDENCE §111–§117](EVIDENCE.md)、[VERIFICATION §1.29](../VERIFICATION.md) 与 [BACKGROUND-INPUT](BACKGROUND-INPUT.md)；由 `npm run docs:check` 校验关键事实与链接。

## 1. 先看这里

| 你是 | 先读 | 再读 |
|---|---|---|
| 第一次安装/使用 | [README](../README.md) → [INSTALL](INSTALL.md) | [FAQ](FAQ.md) · [TOOLS](TOOLS.md) · [CONFIGURATION](CONFIGURATION.md) · [TROUBLESHOOTING](TROUBLESHOOTING.md) |
| 把插件集成进宿主/产品 | [ARCHITECTURE](ARCHITECTURE.md) → [RUNTIME-PIPELINE](RUNTIME-PIPELINE.md) | [COMPATIBILITY](COMPATIBILITY.md) · [DRIVER-SDK](DRIVER-SDK.md) · [TOOLS](TOOLS.md) |
| 排查具体失败 | [TROUBLESHOOTING](TROUBLESHOOTING.md) | [ERRORS](ERRORS.md) · [WINDOWS](WINDOWS.md) · [DRIVER-SDK](DRIVER-SDK.md) |
| 安全/权限审查 | [SECURITY](SECURITY.md) → [PERMISSIONS](../PERMISSIONS.md) | [AUTONOMY](AUTONOMY.md) · [store-evidence](store-evidence.md) · [VERIFICATION](../VERIFICATION.md) |
| 维护/发布 | [MAINTAINING](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/MAINTAINING.md) | [ARCHITECTURE](ARCHITECTURE.md) · [TESTING](TESTING.md) · [PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md) |
| 评测/基准 | [TESTING](TESTING.md) | [ENHANCEMENTS-AB](ENHANCEMENTS-AB.md) · [evals/README](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/README.md) · [RETIRED](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/RETIRED.md) · [BLOCKED](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/BLOCKED.md) · [EVIDENCE](EVIDENCE.md) · [TRAJECTORY-ANALYSIS](TRAJECTORY-ANALYSIS.md) · [CU-COMPARE](CU-COMPARE.md) |
| 研究/方案对比 | [CU-RESEARCH](CU-RESEARCH.md) · [CU-COMPARE](CU-COMPARE.md) | [TRAJECTORY-ANALYSIS](TRAJECTORY-ANALYSIS.md) · [ARCHITECTURE](ARCHITECTURE.md) |
| 查看官方 CU 0.4 吸收与后续改进计划（阶段 1–4 已实施） | [IMPROVEMENT-PLAN](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/IMPROVEMENT-PLAN.md) | [AUTONOMY](AUTONOMY.md) · [PTC](PTC.md) · [ROADMAP](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/ROADMAP.md) |
| 了解快速模式候选预设与前期研究（官方 CU 0.4.0-rc.1 + Skydive 高速思想吸收；阶段 1 文档/测量底座已落地，运行时未改） | [FAST-MODE-PLAN](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/FAST-MODE-PLAN.md) | [CONFIGURATION](CONFIGURATION.md) §5.6 · [CU-COMPARE](CU-COMPARE.md) · [ROADMAP](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/ROADMAP.md) |
| 定方向/评审新功能/规划 LLM 活动 | [DESIGN-PRINCIPLES](DESIGN-PRINCIPLES.md) | [ARCHITECTURE](ARCHITECTURE.md) · [ENHANCEMENTS-AB](ENHANCEMENTS-AB.md) · [ROADMAP](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/ROADMAP.md) |
| 查能力—应用面/按目标或任务选路线 | [CAPABILITY-MAP](CAPABILITY-MAP.md) | [DESIGN-PRINCIPLES](DESIGN-PRINCIPLES.md) · [TOOLS](TOOLS.md) · [WINDOWS](WINDOWS.md) |

## 2. 按任务查文档

| 任务 | 文档 |
|---|---|
| 安装驱动、插件，升级/卸载 | [INSTALL](INSTALL.md) |
| 常见坑/易混概念速查（Win+R、预填、坐标、S4 双义） | [FAQ](FAQ.md) |
| 查某个工具的参数、默认值、前置、示例 | [TOOLS](TOOLS.md) |
| 改配置、查环境变量、看配置交互 | [CONFIGURATION](CONFIGURATION.md) |
| 配 auto/locked/guarded 策略、敏感应用与真实指针 | [AUTONOMY](AUTONOMY.md) |
| 在 PTC 中用对象层 / 原始协议 / 能力诊断 | [PTC](PTC.md) |
| 配置/评估 `surfaceMode=expand` 动态展开面（dsh 0.3 工具更新协议） | [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md) |
| 审查结构复杂度、耦合与分阶段重构规划 | [STRUCTURE-REVIEW](STRUCTURE-REVIEW.md) |
| 查错误码含义和下一步动作 | [ERRORS](ERRORS.md) |
| 按现象排查（驱动/窗口/快照/投递/复核） | [TROUBLESHOOTING](TROUBLESHOOTING.md) |
| 理解安全边界和外发面 | [SECURITY](SECURITY.md) · [PERMISSIONS](../PERMISSIONS.md) |
| 确认 dsh/驱动/Node/OS/模型兼容性 | [COMPATIBILITY](COMPATIBILITY.md) · [COMPATIBILITY-0.2.2](COMPATIBILITY-0.2.2.md)（历史别名页） |
| 改代码前理解模块和管线 | [ARCHITECTURE](ARCHITECTURE.md) · [RUNTIME-PIPELINE](RUNTIME-PIPELINE.md) |
| 改驱动适配层 | [DRIVER-SDK](DRIVER-SDK.md) |
| 处理 Windows 前台锁、UIPI、坐标、清理 | [WINDOWS](WINDOWS.md) |
| 启用/排障实验性后台输入（B0/B1/B2/B3） | [BACKGROUND-INPUT](BACKGROUND-INPUT.md) |
| 跑测试、加测试、看测试分层 | [TESTING](TESTING.md) |
| 了解官方 Computer Use（来源/版本/官方文档）并对比本插件实测结果 | [CU-COMPARE](CU-COMPARE.md)（官方来源与引用见 §1.1） |
| 看某次运行/探针的原始结果 | [EVIDENCE](EVIDENCE.md) |
| 看增强能力（OCR/像素/SoM/detail+bounded/batch）的真实模型 A/B 与耗时结果 | [ENHANCEMENTS-AB](ENHANCEMENTS-AB.md) |
| 判断一个功能该不该加、默认该开还是关，或规划 LLM 的 CU 活动 | [DESIGN-PRINCIPLES](DESIGN-PRINCIPLES.md) |
| 查看官方 CU 0.4 影响、三个已拍板设计点与后续改进计划 | [IMPROVEMENT-PLAN](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/IMPROVEMENT-PLAN.md) |
| 了解官方 CU 0.4.0-rc.1 与 Skydive 文档吸收决策、快速模式候选方案/实验计划/不吸收边界 | [FAST-MODE-PLAN](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/FAST-MODE-PLAN.md) |
| 查某类应用/任务的能力路线、默认姿态与限制 | [CAPABILITY-MAP](CAPABILITY-MAP.md) |
| 看模型在 t11/t12 等任务上的行为 | [TRAJECTORY-ANALYSIS](TRAJECTORY-ANALYSIS.md) |
| 看 STORE 安装/启动/卸载证据 | [store-evidence](store-evidence.md) |
| 看当前验证矩阵和未验证项 | [VERIFICATION](../VERIFICATION.md) |
| 看版本历史与 dev/发布记录 | [CHANGELOG](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/CHANGELOG.md) |
| 看长期方向、已否决方案与决策记录 | [ROADMAP](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/ROADMAP.md) |

## 3. 三条阅读路径

### 10 分钟上手

1. [README](../README.md)：定位、设计立场、2 个稳定入口。
2. [INSTALL](INSTALL.md)：装 `cua-driver` 与插件，跑第一次观察。
3. [TOOLS](TOOLS.md) 的“观察 → 动作 → 复核”三节：只用 `screen_observe`、`computer_do`、`computer_click` 也能完成第一轮。

### 排障

1. [TROUBLESHOOTING](TROUBLESHOOTING.md) 的决策树，定位失败阶段。
2. 用 [ERRORS](ERRORS.md) 查具体码的 `ok`/快照影响/下一步。
3. Windows 前台锁/UIPI/坐标问题转 [WINDOWS](WINDOWS.md)；驱动形态问题转 [DRIVER-SDK](DRIVER-SDK.md)。

### 改代码

1. [DESIGN-PRINCIPLES](DESIGN-PRINCIPLES.md)：新增能力或改默认值前，先过功能准入与默认姿态闸门。
2. [CAPABILITY-MAP](CAPABILITY-MAP.md)：能力目录、条件类/任务族与路由；新增/调整能力或应用时同步 `lib/capabilityCatalog.js`。
3. [ARCHITECTURE](ARCHITECTURE.md)：模块、工具面、请求/观察管线、不变量。
4. [RUNTIME-PIPELINE](RUNTIME-PIPELINE.md)：宿主到驱动的完整链路、日志、失败语义。
5. [TESTING](TESTING.md)：先加离线测试，再跑真机；[MAINTAINING](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/MAINTAINING.md) 有硬知识和检查清单；改完文档跑 `npm run docs:check`。

## 4. 文档状态与事实来源

| 状态 | 含义 | 文档 |
|---|---|---|
| **当前参考** | 描述现在为真的行为；数字与代码一致；由 `npm run docs:check` 校验；`DYNAMIC-SURFACE` 另含实验验证状态 | [README](../README.md)、[INSTALL](INSTALL.md)、[FAQ](FAQ.md)、[TOOLS](TOOLS.md)、[CONFIGURATION](CONFIGURATION.md)、[AUTONOMY](AUTONOMY.md)、[PTC](PTC.md)、[DYNAMIC-SURFACE](DYNAMIC-SURFACE.md)、[ERRORS](ERRORS.md)、[TROUBLESHOOTING](TROUBLESHOOTING.md)、[SECURITY](SECURITY.md)、[COMPATIBILITY](COMPATIBILITY.md)、[ARCHITECTURE](ARCHITECTURE.md)、[RUNTIME-PIPELINE](RUNTIME-PIPELINE.md)、[DRIVER-SDK](DRIVER-SDK.md)、[WINDOWS](WINDOWS.md)、[BACKGROUND-INPUT](BACKGROUND-INPUT.md)、[TESTING](TESTING.md)、[PERMISSIONS](../PERMISSIONS.md)、[VERIFICATION](../VERIFICATION.md)、[store-evidence](store-evidence.md) |
| **维护** | 环境、发布、路线、版本历史；部分文件不进入 npm 包 | [MAINTAINING](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/MAINTAINING.md)、[PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md)、[ROADMAP](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/ROADMAP.md)、[CHANGELOG](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/CHANGELOG.md) |
| **历史证据** | 按日期追加，描述当时环境与结果，不代表当前行为 | [EVIDENCE](EVIDENCE.md)、[COMPATIBILITY-0.2.2](COMPATIBILITY-0.2.2.md)（别名页） |
| **设计原则** | 规范性：好 CU 定义、目标活动、接口契约、功能准入、默认姿态与红线；不是运行证据 | [DESIGN-PRINCIPLES](DESIGN-PRINCIPLES.md) |
| **能力—应用面** | 规范性分类 + 机器可读单一来源：24 能力 / 9 条件类 / 9 任务族、路由角色、默认姿态与限制；与 eval 分类并行 | [CAPABILITY-MAP](CAPABILITY-MAP.md) |
| **研究分析** | 对模型行为、社区方案、内部结构的分析/规划；结论可能随版本变化 | [TRAJECTORY-ANALYSIS](TRAJECTORY-ANALYSIS.md)、[CU-RESEARCH](CU-RESEARCH.md)、[STRUCTURE-REVIEW](STRUCTURE-REVIEW.md)（审查与实施记录：阶段 0–4 已实施；2026-12-15 复审修复见 §11）、[IMPROVEMENT-PLAN](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/IMPROVEMENT-PLAN.md)（官方 CU 0.4 吸收：阶段 1–4 已实施，阶段 5 待评估）、[FAST-MODE-PLAN](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/FAST-MODE-PLAN.md)（官方 CU 0.4.0-rc.1 + Skydive 高速思想吸收与未来快速模式规划：阶段 1 F0/F1 文档/测量底座与 E1–E3 真实模型 A/B 已落地，F2 运行时与 F4 配置键未实施） |
| **内部** | 评测/开发手册，不进入 npm 包 | [evals/README](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/README.md) |
| **评测报告** | 单次真实模型/耗时测量结果与限制；不作为默认配置承诺 | [ENHANCEMENTS-AB](ENHANCEMENTS-AB.md) |

**每类事实只有一个权威来源**（其他文档引用它，不复制易漂移细节）：

| 事实 | 权威文档/数据 |
|---|---|
| 工具名、参数、默认值、工具数（25/23/18） | [TOOLS](TOOLS.md) + `tests/docs.facts.json` |
| 配置键、默认值、环境变量（41 键） | [CONFIGURATION](CONFIGURATION.md) + `lib/config.js` |
| 插件方括号码/驱动码/失败语义 | [ERRORS](ERRORS.md) + `lib/*` 源码 |
| 当前验证矩阵与未验证项 | [VERIFICATION](../VERIFICATION.md) |
| 当前历史证据 | [EVIDENCE](EVIDENCE.md)（按日期追加，不改写旧结果） |
| 权限面（spawn/网络/env/文件） | [PERMISSIONS](../PERMISSIONS.md) + `package.json dsh.permissions` |
| 打包文件清单 | [store-evidence](store-evidence.md) + `npm pack --dry-run --json` |
| 版本与发布状态 | [CHANGELOG](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/CHANGELOG.md) + `package.json` + npm/tag |
| 官方 Computer Use 定义/版本/官方引用 | [CU-COMPARE](CU-COMPARE.md) §1.1 + [官方计算机操作子系统文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/computer-use.zh.md)（外部权威来源） |
| 测试/文档计数基线 | `tests/docs.facts.json`（`npm run check` 校验） |
| 能力—应用分类与路由 | [CAPABILITY-MAP](CAPABILITY-MAP.md) + `lib/capabilityCatalog.js` |
| 设计原则与功能准入（规范性） | [DESIGN-PRINCIPLES](DESIGN-PRINCIPLES.md) |

## 5. 术语表

| 术语 | 含义 |
|---|---|
| **观察** | `screen_observe`：读取目标窗口的 AX/UIA 树、native 截图或视觉描述。 |
| **官方 Computer Use（官方 CUA / 官方 CU）** | DeepSeek Harness 内置的 Computer Use：官方包 `@deepseek-ai/dsh-computer-use` + `@deepseek-ai/dsh-cua` + Windows `@deepseek-ai/dsh-cua-windows` + MCP profile `@deepseek-ai/dsh-cua-mcp`（实测基线 dsh 0.3.0-rc.3，默认开启）；默认值/限制以[官方用户指南](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/guide/computer-use.zh.md)与[子系统文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/computer-use.zh.md)为准；来源与实测对比口径见 [CU-COMPARE](CU-COMPARE.md) §1.1。同时启用官方 provider 与本插件会共享桌面，建议只启用一套；dsh 0.3.0-rc.3+ Chat 预设只允许 `web_search`/`web_fetch`，会过滤本插件工具。 |
| **官方 computerUse provider** | dsh 的 `ctx.computerUse` 单槽位注册，由官方 `@deepseek-ai/dsh-computer-use` 提供；本插件不注册该槽位（见 [PTC](PTC.md) §1）；dsh 0.3.0-rc.3+ 默认启用，使用本插件时需在 profile 设置 `ui-cua.enabled: false`。 |
| **快照** | 一次成功全量观察建立的编号表 + 窗口元数据；动作依赖它。默认 TTL 60s。 |
| **per-Agent 单快照** | 每个 Agent 只有一个快照（`RuntimeState` + `AsyncLocalStorage` 隔离）；同一 Agent 内任意窗口的新全量观察都会替换 `snapshot_id`，不同 Agent/子 Agent 互不影响；无上下文时只读 `defaultRuntime`。 |
| **编号** | `screen_observe` 输出的 `[N]`，即 `element_index`；动作里用 `element: N`。 |
| **`element_token`** | 驱动侧的稳定元素句柄；编号动作最终走它，不依赖坐标。 |
| **回执** | 工具返回给模型的文本/结构化结果；成功、拒绝、未送达、未验证都在这里表达。 |
| **auto / locked / guarded** | 自治策略模式：auto 零提示；locked 只允许 `allowedApps`；guarded 仅敏感应用/真实指针会话级询问。 |
| **blockedApps / sensitiveApps** | 永久拒绝操作 / 只读（auto、locked）或询问（guarded）的应用名单。 |
| **投递 L1/L2/L3** | 后台 → 前台 → `bring_to_front` 绕前台锁；详见 [WINDOWS](WINDOWS.md)。 |
| **后台投递（L1）** | 驱动/消息投递层的不抢焦点通道（UIA Invoke、PostMessage），默认投递链的一部分；与“后台输入 B0-B3”是两层不同机制。 |
| **后台输入 B0/B1/B2/B3** | 插件侧对“没有可交互 UIA 元素”目标的实验通道：B0 窗口消息、B1 合成触控、B2 光标锚定、B3 窗口锚定；默认 off，见 [BACKGROUND-INPUT](BACKGROUND-INPUT.md)。B4 = 真实前台 SendInput（现有默认链）；B5 = 全局键/驱动级注入（明确不实现）。 |
| **window-screenshot-px** | 窗口截图原图像素；`screen_observe` 的 `@(x,y)` 与 `computer_click(x,y)` 同空间。 |
| **screen-physical-px** | 屏幕物理像素；元素 `frame`、密码 sidecar rect、`screenOrigin` 用这个空间。 |
| **zoom-image-px** | `screen_zoom` 返回图的像素；必须配 `from_zoom=true` 使用。 |
| **降噪** | 同窗口、同模式、界面哈希未变时的极简观察回执（`summary`/`brief`）。 |
| **输入未确认** | `computer_type`/`computer_set_value` 回读不一致或无法回读时的状态；只拦保存意图。 |
| **动作后复核** | `verifyAfterAction: auto` 的 opt-in 行为；默认关闭。 |
| **S1-S4（阶段）** | 评测任务阶段：S1 基础功能、S2 像素定位、S3 覆盖面任务集、S4 Dirty 能力任务集；成员可重叠。与冻结兼容名 `S4_*` 无关（见 §6.1）。 |
| **tier（smoke/core）** | 旧调度标签，不是阶段；`--tier` 仍可用，`--stage`/`--tasks` 优先。 |
| **variant** | 参数化任务的取值序号：`evals/variants/<id>.json` 的 1..N，经 `S4_VARIANT` 注入 setup/oracle/simulate。 |
| **hotspot** | 热点覆盖矩阵（[COVERAGE](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/COVERAGE.md)）的最小风险单元；每热点至少一条正向 + 一条负向证据。 |
| **AC2 / AC6** | AC2 = oracle 双向验证（setup ok → 空跑必 fail → simulate 必过 → cleanup 干净）；AC6 = 成本/步数统计轮。 |
| **P0/P1/P2/P3** | 工作优先级（P0 最高）；与能力缺口编号 A#/G# 无关。 |
| **A# / G#** | 已知缺口编号（A = 能力、G = 全局），统一列在 [ARCHITECTURE](ARCHITECTURE.md) §15。 |
| **dirty** | 评测 cleanup 未能证明测试窗口可安全关闭时的状态；不算干净通过。 |

## 6. 文档约定

1. **当前 vs 历史**：当前参考文档只写“现在为真”；逐轮步数、探针输出、一次性结论进 [EVIDENCE](EVIDENCE.md)。版本历史进 [CHANGELOG](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/CHANGELOG.md)。
2. **证据等级**：`已实测`（真机/真实驱动）、`仅离线`（单测/桩）、`未验证`、`预期`（按发布说明/代码路径推断）。不把“代码存在”写成“已支持”，不把 `BLOCKED`/`SKIP`/`ENV` 写成 pass。
3. **数字来源**：工具数、配置键、测试数、runtime 数、打包文件数、评测任务数以 `tests/docs.facts.json` 为准；`npm run docs:check` 会校验。更新数字时先改源头与 facts，再同步各文档。
4. **链接规则**：发布包内文档（`README.md`、`VERIFICATION.md`、`PERMISSIONS.md`、`docs/**`）只能相对链接到发布包内文件；指向 `MAINTAINING.md`、`ROADMAP.md`、`PUBLISH.md`、`CHANGELOG.md`、`evals/` 时使用 GitHub 绝对 URL。
5. **标题结构**：一篇一个 H1；H2 为 `## N. 标题`；H3 为 `### N.M 标题`；不重复编号，不用 `## 7.1`。每篇开头用引用块写清目的、读者、状态、相关文档。
6. **命令**：用 `<repo>`/`<path>` 占位符，标注 bash/PowerShell；不写本机绝对路径；破坏性步骤明确写“不要”。
7. **中文与事实**：文档用中文；代码标识符、工具名、配置键、错误码保持英文原样。修改文档时必须保持事实、日期与证据边界一致，不把分析推测写成实测。

### 6.1 术语变更（2026-11-19）

S1-S4 现在表示**测试阶段**：S1 基础功能、S2 像素定位、S3 覆盖面任务集、S4 Dirty 能力任务集。任务可同时属于多个阶段（t11=S2+S4，t12-t17=S3+S4）。

| 旧标签 | 旧含义 | 现称呼 |
|---|---|---|
| S4 | 0.5.4 的整套评测系统 | **eval** |
| S2 | 像素定位修订 | **像素定位修订（历史）** |
| S3a | 视觉断言协议 | **视觉断言协议** |
| S3b | 独立观察者裁决 | **独立观察者** |

冻结标识：`S4_TEMP`/`S4_POWERSHELL` 等环境变量、`~/.dsh/s4-evals/`、fixture 字符串（`S4 Bar`、`S4-T01`、`S4 Sales`）是历史兼容名，不代表新 S4 阶段。历史文档（EVIDENCE/CHANGELOG）只改标签，不改日期、命令与结果。

## 7. 维护文档体系

```bash
npm run docs:check    # 工具/配置/错误码覆盖、链接、过期数字、标题结构
npm run check         # 语法 127/127 + 文档/任务一致性
```

改工具、配置键、错误码、权限面或发布文件时，按 [MAINTAINING](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/MAINTAINING.md) 的检查清单同步文档，并更新 `tests/docs.facts.json`。历史证据只追加、不改写；若历史结论被新版本推翻，在新日期节说明并更新当前参考文档，而不是回溯修改旧日期记录。
