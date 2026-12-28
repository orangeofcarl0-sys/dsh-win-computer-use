# FAST-MODE-PLAN — 官方 CU 0.4.0-rc.1 与 Skydive 高速思想吸收分析 + 未来“快速模式”设计

> 目的：把 2026-12-27 对 **官方 CU 0.4.0-rc.1 更新**、外部材料 **《Skydive-高速实现原理.md》**（Gemini Chat 导出，7 Turns / 约 1,525 行）的吸收分析，以及未来专门的 **“快速模式”（fast mode）** 设计想法固化为可追溯文档，作为后续实验、拍板与实施的唯一入口。
> 读者：维护者、安全/策略审查者、评测者、发布决策者。
> 状态：**阶段 1（F0/F1）已落地 + E1–E3 真实模型 A/B + 引导/边界/adaptive-v2 评估完成；`fastMode: balanced` opt-in 已实现（39 键，默认 off）并完成产品配置正向/边界/小窗口复核（2026-12-27/28）**——F0 测量底座（`probe-plugin-perf` 观察负载指标/快速候选 profile/新 case、`probe-cache-ab --plugin-config`、`probe-display` 每屏 DPI 只读盘点）与 F1 文档/快速候选预设（`docs/CONFIGURATION.md` §5.6、`docs/FAQ.md` Q22）已实施；E1–E3 结果见 [docs/EVIDENCE.md](docs/EVIDENCE.md) §83（真实模型 `opencode-go/deepseek-v4.1-flash`，n=3 方向性）。除 opt-in `fastMode` 有界观察与默认 auto 坐标点击 UIA 路由防重复修复（§92）外，运行时行为、工具 schema、默认配置、零审批与安全不变量未改。F5 已完成 150%+100% 混合 DPI 真机烟测（临时脚本，未入库）；默认 `deliveryMode:auto` 坐标点击 WPF 双击问题已在 EVIDENCE §92 修复（accessibility/uia 路由不再 L3 重试）；0.87.0 适配层三轮 canary 已完成（§93–§96：MCP 串行化/CLI socket/hotkey→press_key/move_cursor→hover/本地 PNG 裁剪 zoom+from_zoom/HWND 归一化/type_text 前台预激活/本地只读 verify_state 等价；3 轮 72 矩阵 69/72，ptc_paste 剪贴板争用/WPF `CLIPBRD_E_CANT_OPEN`（§97 更正：非 press_key 丢键）已按 §98 加 400ms 沉降修复，0.87 完整 3 轮矩阵 72/72 PASS、定向 12/12、0.52 5/5；默认驱动仍 0.52.13）；F2 `max_depth` 运行时下推待 0.87 完整兼容与深树语义验证后再决策。
> 当前基线：25 工具、39 个顶层配置键（2026-12-28 新增 `fastMode`，默认 off）、零审批默认；`dsh 0.4.0-rc.1`（官方 CU `0.4.0-rc.1`）基础验证见 [docs/EVIDENCE.md](docs/EVIDENCE.md) §81（离线 42 套 / 1507 项历史；当前 1512 见 §89）；阶段 1 测量/评估/实现与产品复核见 §82–§91。当前工作树改动尚未 commit/push。
> 相关：[IMPROVEMENT-PLAN](IMPROVEMENT-PLAN.md)（官方 CU 0.4 吸收，阶段 1–4 已实施）· [DESIGN-PRINCIPLES](docs/DESIGN-PRINCIPLES.md) · [ARCHITECTURE](docs/ARCHITECTURE.md) · [RUNTIME-PIPELINE](docs/RUNTIME-PIPELINE.md) · [CONFIGURATION](docs/CONFIGURATION.md) · [TOOLS](docs/TOOLS.md) · [AUTONOMY](docs/AUTONOMY.md) · [PTC](docs/PTC.md) · [DYNAMIC-SURFACE](docs/DYNAMIC-SURFACE.md) · [TESTING](docs/TESTING.md) · [CU-COMPARE](docs/CU-COMPARE.md) · [EVIDENCE](docs/EVIDENCE.md) · [ROADMAP](ROADMAP.md)。

## 0. 结论摘要

1. **官方 CU 0.4 线最新仍为 `0.4.0-rc.1`**（2026-12-26 发布，尚无 0.4.0 正式版或 0.5 线）。alpha.1 → rc.1 的实质变化集中在 alpha.2：`progressiveDisclosure` 默认 `true`、`cuaPrograms.registerExtension()`、预构建 helper、PTC 配置收敛、Windows helper 内置 `dsh-app-cast-helper.exe` 与鼠标消息坐标按所在显示器 DPI 换算；rc.1 仅依赖升级 + helper 重建。官方 CU 的 `protocol.ts`/`guidance.ts`、系统输入默认值、MCP 协议、animations 逻辑均未变。
2. **对本插件而言官方更新无破坏性影响**：兼容范围已覆盖 rc.1，devDependencies 已同步 `dsh-tools 0.4.0-rc.1` / `schemastery 3.21.0`，基础测试全过（EVIDENCE §81）。可吸收的是 **progressive disclosure 的上下文/缓存哲学**、**多显示器 DPI 回归意识**；官方仍未采用流式 RIL/视频流，`registerExtension`/预构建 helper 与插件运行时无直接交叉。
3. **《Skydive-高速实现原理.md》是 AI 对话导出（Gemini Chat），不是一手技术文档**：其中 Skydive/FlashCUA/OpenSky/Freefall 的产品与评测数字（GPT-6.1 Terra、17×/26×、OSWorld 分数、100ms、$3.08/小时、额度 9× 等）无法在本次公开检索中核实，属于未验证二手叙述；通用工程原理（缩略图去重、UIA/AX 批量读取、Prompt/Prefix Cache 纪律、批处理、原生抓帧/输入、共享内存 SeqLock 环、软硬护栏分层）大多成立；Turn 4–7 的 Python/Rust/Prompt 是**示意性伪代码**，已发现多处具体缺陷（见 §2.3），不能直接上线。
4. **吸收边界**：插件层可吸收且优先考虑的是“**减少模型回合、压缩每次观察负载、减少无效等待与重复读取、保护 Prefix Cache**”；**不吸收** RIL 文本 DSL + 逐 Token 流式执行、连续视频流、插件内共享内存帧环（属于宿主/驱动层，且流式不可撤回会绕过本插件硬护栏）、自动像素轮询 settle 默认开启、以及未验证的评测数字。
5. **“快速模式”先以零 schema 变更的配置预设 + 测量 A/B 验证，再实现 opt-in 配置键**（2026-12-28 已按此流程完成 E1–E3、引导/负向/边界评估并实现 `fastMode: balanced`，默认仍 off；配置键 38→39；产品配置边界/小窗口复核见 [docs/EVIDENCE.md](docs/EVIDENCE.md) §91）；默认行为、零审批与所有安全不变量保持不变。
6. **阶段 1（2026-12-27）先落地文档/预设与 evals 测量底座；2026-12-28 按建议完成 E1–E3、引导/负向/边界与 adaptive-v2 评估后，实现了 opt-in `fastMode: balanced`**（配置键 38→39，默认仍 off；仅自动有界观察，不自动启用 batch/imageDedup；见 §4.5/§4.6 与 [EVIDENCE §89](docs/EVIDENCE.md)）；产品配置正向/边界/小窗口复核与混合 DPI 烟测见 [EVIDENCE §91](docs/EVIDENCE.md)；`max_depth` 运行时下推仍未做（0.87 canary 不兼容，见 §90）。

## 1. 官方 CU 0.4.0-rc.1 更新与吸收分析

### 1.1 版本时间线与包级变化

| 版本 | 发布时间（UTC） | 实质内容 |
|---|---|---|
| 0.4.0-alpha.1 | 12-23 14:24 | 上一轮基线（`normalized`、`moveBy`、系统输入审批、`simulateUserInput`、animations 暂停态、MCP elicitation） |
| 0.4.0-alpha.2 | 12-26 07:21 | **本轮绝大多数变化**：`progressiveDisclosure`、`cuaPrograms.registerExtension()`、预构建 helper 解析、PTC 配置收敛、Windows helper DPI 修正 + 内置 app-cast helper |
| 0.4.0-alpha.3 | 12-26 15:40 | 仅 `dsh-cua` 权限面板 CSS 小修、`@deepseek-ai/dsh-llm/types` 类型声明迁移；Windows helper 重建（commit `00c7f33d`，字符串级无功能变化） |
| 0.4.0-rc.1 | 12-26 16:16 | 仅版本/依赖升级（cordis `~4.3.0`、schemastery `~3.21.0`、cordis-plugin-loader `~1.3.0`、cordis-plugin-timer `~1.4.0`）+ helper 重建（commit `ffc697be`）；`dsh-cua` 源码与 alpha.3 相同 |

逐包变化（基于 npm tarball 全量 diff + helper 元数据/二进制字符串集）：

| 包 | 变化 |
|---|---|
| `@deepseek-ai/dsh-cua` | ① 新增 `progressiveDisclosure: boolean` 默认 `true`（挂载 `skills`、Agent 可见 `skill` 工具且 `computer-use` 解析为本 provider model-invocable skill 时，系统提示只留短指引，完整 API 参考+平台规则（`offerSkill:true` 时拼行为规范）经 `computer-use` skill 动态披露；缺失/覆盖/关闭时回退全量内联；`assets/computer-use.md` 删除开头强制声明）；② `cuaPrograms.registerExtension(extension)`：`CuaProgramExtension = { tool, initializer }`，在 `cua_run_code` 私有注册表绑定工具并拼接 `globalThis.cua` 初始化语句，首次注册/最后释放重建运行时栈，含 `stackTransition`/`failedRemoval` 重试、`FiberState.UNLOADING`、reload/卸载期间 `release(agent)` 可用等健壮性改造；③ PTC 配置收敛：`standaloneRunCode.runtime` 移除 `executionMode`/`scriptPersistence` 拒绝项（`disableNodeApi` 仍拒绝）、`ptcConfiguration()` 仅返回 `{ persistent }`、`enablePersistentPtc()` 抛 `cua/ptc-runtime-unavailable`/`cua/ptc-persistence-unsupported`；④ native helper 改为预构建选择（读 `native/.build/prepared/<arch>/selection.json`，`NATIVE_HELPER_UNAVAILABLE`/`NATIVE_HELPER_INVALID`，跳过构建警告且不注册；`buildTimeoutMs`/macOS `sourceSigning` 保留但无效；`native-build` 不再导出 `buildNativeExecutable`）；⑤ alpha.3 权限面板 CSS 修正、类型声明迁到 `@deepseek-ai/dsh-llm/types` |
| `@deepseek-ai/dsh-cua-windows` | ① `resolveNativeExecutable`（源码构建选择/安装包 `native/bin/win-x64/dsh-cua-windows.exe`），不再激活时 `dotnet` 编译；② 新增内置 `dsh-app-cast-helper.exe`（142,320 B，`sdk 0.2.5`，含 LICENSE/json）+ `cuaAppCastHelperPath` 服务；③ 鼠标消息坐标换算改为按窗口所在显示器 DPI（`GetDpiForMonitor`/`MonitorFromWindow`/`MDT_EFFECTIVE_DPI`/`MONITOR_DEFAULTTONEAREST` 取代 `GetDpiForSystem`；新增 DPI 不可用错误文案；README 新增“窗口跨多个显示器临界状态时鼠标消息位置可能计算不正确”）；④ `guidance.ts` catalog 改为公共指引在前、`## Platform rules` 在后；⑤ helper 元数据：alpha.1 `30555dc7` → alpha.2 `fcc13654` → alpha.3 `00c7f33d` → rc.1 `ffc697be`；exe 816,624 → 817,136 B，`CuaProtocol.dll` 93,680 B 不变（仅版本/时间戳/签名区差异） |
| `@deepseek-ai/dsh-computer-use` | 仅 package.json 版本/依赖变化，源码/README 不变 |
| `@deepseek-ai/dsh-cua-mcp` | 仅 README 更新（预构建 helper、`selection.json`、ARM64 helperPath）；源码/协议/consent 不变 |
| `@deepseek-ai/dsh-cua-animations` | 仅 package.json 版本/依赖变化，无逻辑变化 |

**明确未变化**：`dsh-cua/src/protocol.ts`、`src/guidance.ts`、授权/执行/native-client/native-observation；系统输入默认值（`DEFAULT_BLOCK_SYSTEM_INPUT=false`、`blockSystemInput` 默认 false、`requireSystemInputApproval` 默认 true、`simulateUserInput` 默认 false、`approvalTimeoutMs` 30s）；`normalized`/`moveBy` 语义；MCP 协议与 consent；animations 逻辑。

### 1.2 伴随的宿主变化（dsh 0.4.0-rc.1）

- Cordis `4.2.2-alpha.3` → `4.3.0`：新增 `ctx.std` namespace 访问器、Fiber `signal`/`task()` 生命周期；既有 API 保持。
- `dsh-subagent`：fork 改为继承截至最新父事件（排除进行中 step 及 tool batch，`inbox.clear()`）；`workspace/session-stop` 载荷 `sessionId` → `sessionIds` 并 dispose stopped activations；本插件 `computer_task` 的 `startActivation` spec 未变，不监听该事件。
- `dsh-tools` / `dsh-user-questions` / `dsh-user-approval` / `dsh-tool-registry-ptc` / `dsh-system-prompt`：仅类型声明迁移或无运行时 API 变化。
- `dsh-attachment`：新增可选 `coordinateSpace` 字段。
- `dsh-ptc-runtime-node`：`executionMode`/`scriptPersistence`/`replScoped`/`./configuration` 移除；`timer` 服务键 `std:timer`；`ctx.agentLoop.create()` → `ctx.agents.create()`。本插件均未使用。
- 升级指南：alpha.2 15 项 + alpha.3 1 项（llm type map declarations）。

### 1.3 对本插件的影响与已关闭项

| 项 | 状态/结论 | 证据 |
|---|---|---|
| 兼容范围 | `>=0.2.2-rc.1 <0.4.0-0 \|\| >=0.4.0-alpha.1 <0.5.0-0` 已覆盖 `0.4.0-rc.1` | `package.json`、`tests/package-manifest.test.mjs` |
| 依赖/基线 | devDependencies 升至 `@deepseek-ai/dsh-tools 0.4.0-rc.1` / `@deepseek-ai/schemastery 3.21.0`；重装 20 包（lock 21 packages，Cordis 4.3.0）；`tests/docs.facts.json` 同步（baseline `0.4.0-rc.1` / `3.21.0` / `lastVerified 2026-12-27`） | EVIDENCE §81 |
| 宿主契约 | `ctx.tools.register/include`、`AgentToolRegistry`、`agent/created`、`session/event`、`Session.toolHistory()`/`tool-addition`、重启/fork、PTC 下一步 SDK、Chat 预设过滤、provider 冲突提示与 `ui-cua.enabled:false` hybrid 面、attachments、真实 `computer_task` 委派均经宿主探针通过 | host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13 / task 6/6 |
| 基础测试 | `npm run check`（123/123、docs 16、tasks 907）、`npm test` 42 套/1507 项/0 失败、pack 129 文件、`release-live` 81/81、`verify-runtime` MCP+CLI 18/18、host 探针全过 | EVIDENCE §81 |
| 官方协议冒烟 | 插件臂 coordinate_click/scroll/drag 3/3 PASS；官方臂只读/后台 3/3 PASS；官方臂前台 3 例 `FOREGROUND_DENIED`（T3 Code 前台锁环境，零副作用，不冒充通过） | EVIDENCE §81 |
| 用户 web profile | 只读 `--dump-config` 观察到已安装 `0.10.0-dev.0`（engines 覆盖 rc.1，未跳过；无关旧插件仍被跳过）；本轮未修改用户 profile | EVIDENCE §81 |
| 对比口径 | 官方 rc.1 默认 `progressiveDisclosure:true` 会改变后续官方 L2 对比的提示词/token 计数；重跑需显式选择 `progressiveDisclosure:false`（同历史口径）或记录默认形态 | 本计划 §4.5 |
| 仍未做 | 未在 rc.1 重跑全量 oracle（41）、perf（72）、完整官方 CU L1/L2 对比、真实模型 A/B、外部输入干扰探针 3 轮、Web PTC 探针；dsh 已到 rc.1，正式版门禁待授权执行 | EVIDENCE §81 |

### 1.4 从官方更新吸收/不吸收的判断

| 官方变化 | 吸收判断 | 理由/落点 |
|---|---|---|
| `progressiveDisclosure` 默认 true（短提示 + `computer-use` skill 懒加载完整 API） | **吸收为设计原则** | 与本插件 `dispatcher` 静态 2 入口 + `computer_do catalog/expand` 按需详情同向；已满足“不把动态状态放系统前缀”，无需为此改工具面；后续 L2 对比须固定口径 |
| Windows 鼠标消息坐标按显示器 DPI 换算 | **吸收为回归场景** | 与 Skydive 文档反复强调的 Per-Monitor V2 坑一致；本插件走 `cua-driver` 独立实现，但应补混合 DPI 多屏真机回归（`probe-display.mjs` 等，见 §4.6 F5） |
| `cuaPrograms.registerExtension()` | 不直接吸收 | 官方 `cua_run_code` 私有运行时扩展点；本插件是纯工具面插件，`computer_cua` 桥接与其无交叉 |
| 预构建 helper / `selection.json` | 不直接吸收 | 官方 helper 分发/构建流程；对本插件的影响仅限官方对比探针递归复制 helper 目录（已兼容新增 app-cast 载荷） |
| PTC 配置收敛（`ptcConfiguration`/`enablePersistentPtc`） | 不吸收 | 本插件不调用官方 `CuaAccess`；宿主 `dsh-ptc-runtime-node` 移除 `executionMode` 等对本插件无影响（未使用） |
| 系统输入默认值/MCP/animations | 无需动作 | 未变；继续维持“与官方共存时只启用一套”的 status 提示 |
| 官方仍为工具回合制（无 RIL/连续视频流/SHM） | 确认边界 | 官方 CU 0.4.0-rc.1 没有采用 Skydive 式流式协议；本插件快速模式也应停留在工具回合内优化，而不是改写协议 |

## 2. 《Skydive-高速实现原理.md》详细分析与理解

### 2.1 来源、结构与可信度分级

- 文件为 **Gemini Chat 导出**（7 Turns，2026-12-27 02:19，Voyager 导出），不是 OpenAI/CMU/官方文档。7 轮依次为：① Skydive 高速原因；② Skydive vs FlashCUA vs OpenSky；③ 可迁移到传统文本 CU 的思想与 PCM/AX 批量/JPEG 去重解释；④ 调度循环架构与 Python 伪代码；⑤ macOS/Windows 原生实现与避坑；⑥ Python ↔ Native Sidecar 控制面 + 共享内存帧环协议；⑦ RIL System Prompt + 安全边界 + 增量补丁。
- **三层可信度**：

| 层级 | 内容 | 判断 | 使用方式 |
|---|---|---|---|
| 产品/评测事实 | Skydive 发布时间、GPT-6.1 Terra、17×/26×、OSWorld 2.1/50 分数、FlashCUA Qwen4-35B-A3B + NVIDIA B300 100ms、OpenSky 350ms、$3.08/小时、额度 9×、300 clicks/min 等 | **未验证**（本次 WebSearch 未返回可引用结果） | 只作背景，不写入仓库事实文档/发布材料；引用前需找一手来源 |
| 通用工程原理 | 缩略图去重、事件驱动静默等待、AX/UIA 批量读取、DXGI/ScreenCaptureKit 抓帧、SendInput Unicode、共享内存 SeqLock 环、Prompt/Prefix Cache 编排、ROI 裁剪、软硬护栏分层 | **多数成立/合理** | 按 Windows + `cua-driver` + 本插件安全模型筛选吸收 |
| 伪代码与 Prompt | Turn 4–7 的 Python、Rust、ctypes 与 RIL System Prompt | **示意性伪代码，存在确定性缺陷（见 §2.3）** | 仅作架构草图；不得直接复制到产品 |

### 2.2 七轮内容提要

1. **Turn 1（Skydive 为什么快）**：宣称抛弃“截图—推理—执行—再截图”回合制，改为 WebRTC 实时视频流持续推送 + 音频 Token 直连 + 云端流式多模态推理栈 + 本地低延迟控制层；宣称视觉响应 17×/26×、OSWorld 2.1 任务约 5× 提速；代价是算力/额度消耗高、应用加载/渲染成为真正瓶颈。
2. **Turn 2（三条路线）**：Skydive=云端原生流式闭源全栈；FlashCUA=本地单卡推理栈压榨（高频截帧 + 低开销通信 + 极简动作协议）；OpenSky/Freefall=应用层调度（350ms 预抓屏+帧差分、流式提前执行工具调用、本地零模型快路径）。
3. **Turn 3（可迁移思想）**：极简动作 DSL、流式边生成边执行、零模型快路径/大小模型分级、流水线重叠、空闲期异步上下文压缩；拆解 PCM 能量计算（RMS 简易 VAD，纯文本 CU 不需要）、辅助功能批量读取（macOS `AXUIElementCopyMultipleAttributeValues` / Windows UIA `CacheRequest`）、JPEG 去重与缩略图复用；另列动态静默等待、宏动作批处理、KV/Prefix Cache 友好上下文、原生内存零拷贝抓帧+硬件编码、动态分辨率/ROI 裁剪、GUI+CLI/CDP/AppleScript 逃生舱与动态思考预算。
4. **Turn 4（调度循环 + Python 伪代码）**：`ScreenWatcher`（64×36 灰度缩略图 MAD 判重、复用/变化时生成 full + mini JPEG、`wait_for_settle` 两阶段状态机）；`RILStreamParser`（`«...»` 定界微指令，`c`/`dc`/`rc`/`t`/`k`/`s`/`done`，`t` 流式分片、`»»` 转义）；`CacheFriendlyHistory`（静态系统提示、普通轮只追加、每 K 轮整批把旧高清降级为 mini/纯文本）；`FastCUHarness` 主循环（流式推理 → 立即执行 → 静默等待 ∥ 异步压缩）；4 个工程注意点（闪烁光标/动态组件、流式打字焦点安全、不同 API 的 cache 策略、坐标映射隔离）。
5. **Turn 5（原生实现）**：
   - macOS：`ScreenCaptureKit` `SCStream` 常驻拉流、`CVPixelBuffer` 行对齐 padding、`AXUIElementCopyMultipleAttributeValues`（不开启 StopOnError、短超时、`AXManualAccessibility`/`AXEnhancedUserInterface`、autorelease_pool）、`CGEvent` + `CGEventKeyboardSetUnicodeString`；Retina/坐标系/超时/子树限制避坑。
   - Windows：`DXGI Desktop Duplication`（`AcquireNextFrame` 超时=无新帧、DirtyRects、`DXGI_ERROR_ACCESS_LOST` 重建）、UIA `IUIAutomationCacheRequest` + `FindAllBuildCache` + 服务端 `IsOffscreen=False`、`SendInput`（`MOUSEEVENTF_ABSOLUTE|VIRTUALDESK`、`KEYEVENTF_UNICODE`）；Per-Monitor V2 DPI、多屏虚拟桌面、COM MTA、UIPI/安全桌面、长文本剪贴板折衷；生产演进为常驻 Native Sidecar。
6. **Turn 6（Sidecar 协议）**：控制面 UDS/Named Pipe（或 `127.0.0.1`+token TCP），长度前缀 + MessagePack，`ack=false` 流水线 + `FLUSH_BARRIER`，异步事件 `EV_STREAM_LOST/RESTORED/REMAP_SHM`；数据面 4 槽位覆写共享内存帧环（全局头 64B + 每槽 64B 头 + 64×36 缩略图 + 4096 对齐 BGRA），每槽 SeqLock（奇写偶读）+ `reader_pinned_slot` 提示；父进程 stdin EOF 自毁、macOS `shm_unlink`、`STREAM_LOST` 退避、心跳超时重启、控制面分级超时；`shared_memory` resource_tracker、`mmap` `BufferError`、结构体对齐等深坑。
7. **Turn 7（RIL System Prompt + 安全）**：100% 静态模板（仅启动填充 `{OS_NAME}`/`{MOD}`）、严格只输出 `«...»`、0–1000 归一化坐标、`«w ms»`/`«ask reason»`/`«done summary»`、可批处理 vs 必须停下观察、高危确认边界（金融/不可逆删除/外发通信/凭据/系统特权）、屏幕文本提示词注入防御、错误恢复；配套 `RILStreamParser`/`FastCUHarness` 增量与三道硬护栏（危险快捷键熔断、Enter 提交缓冲、reasoning/content 通道分离）。

### 2.3 技术点核对与批判性审查

#### 合理/值得吸收的部分

1. **Prompt/Prefix Cache 纪律**：静态系统提示 + 普通轮只追加 + **整批降级（epoch compaction）** 而非每轮滑动删图；解释清楚“每轮改历史会让 Prefix Cache 每轮失效，一次批量降级只付一次重新 Prefill”。这与本插件 `dispatcher` 稳定 2 工具面、官方 rc.1 `progressiveDisclosure` 同向。
2. **观察去重/ROI**：缩略图判重、静态帧复用 JPEG、历史低清缩略图、ROI/zoom 是成熟方向；本插件已有 `observeDedup`、`imageDedup`、`screen_observe(diff)`、`imageHash`、`screen_zoom`/`from_zoom`、`verify_region`。
3. **AX/UIA 批量读取**：`AXUIElementCopyMultipleAttributeValues`、`IUIAutomationCacheRequest` + `FindAllBuildCache`、服务端 `IsOffscreen=False`、MTA 线程、短消息超时、可见区域/深度限制——真实且收益明确；**`cua-driver` 的 `get_window_state` 说明已使用 `IUIAutomationCacheRequest`**，本插件无需自建 AX 读取器。
4. **原生层事实**：DXGI `AcquireNextFrame` 超时/脏矩形/`ACCESS_LOST` 重建；Per-Monitor V2 DPI 必要性（与官方 rc.1 DPI 修复互证）；`SendInput` 虚拟桌面坐标与 `KEYEVENTF_UNICODE`、长文本剪贴板折衷；macOS `CVPixelBuffer` row padding、`NSScreen` 左下 vs CG 左上、`AXUIElementSetMessagingTimeout`、`autorelease_pool`；共享内存 SeqLock/父进程 watchdog/UDS 名长度/`mmap` 导出指针 `BufferError`。
5. **安全分层意识**：明确“System Prompt 只是软约束”，需要代码层硬护栏；方向正确（但强度仍低于本插件现有硬护栏）。

#### 确定性缺陷与需打折扣的表述

| 位置 | 问题 | 影响/结论 |
|---|---|---|
| Turn 6 `ShmFrameReader.encode_latest_zero_copy` | `SLOT_META_FMT = "<QIIIIHHIIIII"` 产生 12 个值（1×Q+4×I+2×H+5×I），而解包只接收 11 个变量；正确应为 `<QIIIIHHIIII`（44 字节） | 伪代码运行即 `ValueError`；不可直接复制 |
| Turn 6 `publish_frame` | 没有检查 `bgra.len()` ≤ 槽位容量（`slot_stride - 4096`）；无 `row_stride` 与帧尺寸一致性校验 | 超过预分配上限（如 4K）会越界写共享内存；正文仅以 `epoch` 重建叙述，代码未实现保护 |
| Turn 6 Rust 写端 | 通过 `&mut *(... as *mut SlotHeader)` 同时写非原子字段并操作 `Atomic` 字段；`slot_seq` 未处理异常残留奇数；`fence(Release)` 冗余 | 示意可，非生产级并发实现 |
| Turn 4/7 `RILStreamParser` | `_pending_close` 为真且下一字符既非 `»` 也非 `«` 时该字符被静默丢弃；`finalize()` 不处理尾部挂起状态；`_compile_action` 非法参数/未知命令静默 `return []`；`type_flush` 仅每次 `feed(chunk)` 末尾发出（若 chunk 是整段文本则失去流式输入意义） | 模型无失败反馈、易盲操作；需错误回执与更严格状态机（若将来做类似解析器） |
| Turn 4 `ScreenWatcher` | `wait_for_settle` 每 50ms 调 `capture_raw()`；Windows `dxcam.grab()` 语义下可能阻塞等待新帧而非读取缓存；`capture_dedup` 复用帧时不更新 `_last_packet`，连续低于阈值的微小累计变化可能永不触发；全局 MAD 对光标闪烁/视频/大动画不鲁棒 | 文档自己也提出 ROI/像素占比改进；本插件已有 `computer_wait_for` 条件验证，不应默认自动像素 settle |
| Turn 4 `CacheFriendlyHistory` | `compact_epoch_batch` 标 `async` 但只是同步改 `image_tier`，"后台压缩"并未真正省时；`dropped` 只留文本无摘要生成，可能丢失任务状态；文本/RIL 记录无 token 预算/淘汰；`cache_control` 只适用显式断点缓存 API，`image_b64` 不是真实 API 字段 | 架构思想可借鉴，代码仅为示意 |
| Turn 6 控制面 | `ack=false` 流水线无背压/流控；UDS 路径 `/tmp/cu_{pid}.sock` 未提权限/校验；Windows Named Pipe 客户端在 asyncio 下需额外 Proactor/Overlapped 实现（文档已指出）；`read_thumb_only` 返回循环前捕获的 `gseq` 可能滞后 | 生产需重新设计错误/安全/背压语义 |
| Turn 6 SeqLock | `reader_pinned_slot` 仅在写端选槽时读一次，存在 writer 选槽后 reader 才 pin 的竞态（SeqLock 重试可兜底正确性，但 pin 的避免覆盖目的不保证）；ARM64 内存序需原生 atomic helper，Python 裸读依赖底层不重排 | 思路成立，细节是示意 |
| Turn 5 技术表述 | “`CGDisplayPixelsWide` 返回逻辑点”在缩放/Retina 模式下表述不严谨（需 `CGDisplayModeGetWidth/GetPixelWidth`、`backingScaleFactor` 核对）；“SCStream 画面静止时不触发回调”取决于配置（`showsCursor`/帧间隔等）；“UIPI 静默丢弃 SendInput”过于绝对（返回值/错误依场景） | 需实测核对，不能照搬 |
| Turn 7 安全 | RIL 流式执行不可撤回；`ask`/高危边界只是 Prompt 软约束；硬护栏仅 3 条，缺快照新鲜度、窗口/目标绑定、密码框保护、停止锁存、输入干扰检测等 | 与本插件安全模型冲突；仅在未来宿主级流式协议时参考熔断/提交缓冲/通道分离 |

### 2.4 与本插件安全模型的差异

| 维度 | Skydive 文档方案 | 本插件现状 |
|---|---|---|
| 动作依据 | 模型流式输出 0–1000 坐标 + 当前画面 | 必须先 `screen_observe` 建快照；动作绑定快照窗口/TTL/generation；无新鲜快照拒绝 |
| 不可撤回输入 | 逐 Token 流式 `«t ...»`/点击立即注入 | 回合制完整工具调用；每个动作经过参数校验、回执语义、`actionSent`/`dispatchStatus` |
| 凭据 | Prompt 要求不输入密码/CAPTCHA | 密码框硬拒绝（UIA 结构位 `IsPassword ∨ ES_PASSWORD` + 启发式） |
| 宿主/窗口保护 | 未提 | `hostWindowGuard` 保护宿主自身窗口；`allowedApps`/blocked/sensitive/guarded 策略 |
| 停止/锁存 | 未提 | `computer_stop`/`computer_resume` 锁存；全局输入安全锁存与清理语义 |
| 系统输入 | 仅 Prompt 高危边界 | `autonomy.systemInput: auto/ask/deny`、`realPointer`、严格前置失败 `SYSTEM_INPUT_ACTIVATION_FAILED`/`not_sent` |
| 用户干扰 | 未提 | `inputGapMs`、外部输入干扰探针（合成输入仅评测） |
| 审批 | `«ask ...»` 自行暂停 | 默认零审批；`guarded` opt-in 会话审批；`approvalTimeoutMs` fail-closed |
| 流式护栏 | 快捷键黑名单/Enter 缓冲/reasoning 通道 | 当前无流式执行，因此天然不存在流式误输入路径 |

## 3. 吸收决策矩阵

| 思想/能力 | 文档机制 | 当前状态（本插件/驱动/宿主） | 决策 | 快速模式中的角色 |
|---|---|---|---|---|
| 静态短提示 + 按需详情 | 静态 System Prompt | `dispatcher` 2 可见 + `catalog/expand`；官方 rc.1 `progressiveDisclosure` | ✅ 已吸收，保持 | 禁止动态前缀；快速模式不改变工具面 |
| 极小动作 DSL/RIL + 流式执行 | `«...»` 逐 Token 执行 | DSH 工具协议/宿主控制，插件无法改 | ❌ 不吸收（插件层） | 未来仅由宿主级协议评估；需硬护栏 |
| 宏动作批处理 | `[click,type,key]` 一次输出 | `batchMode:on` 启用 `computer_batch`（每步仍走完整守卫/策略/快照）；`ptcBridge:on` 支持 PTC | ✅ 可吸收为快速模式核心选项 | `fast` 预设可建议 `batchMode:on`；需 A/B |
| 观察去重/低清复用 | 64×36 缩略图 MAD、full/mini JPEG | `observeDedup: brief/summary/off`、`imageDedup: auto`、`diff`、`imageHash`、`nativeImage: auto/full/compact` | ✅ 已有，可组合调优 | 快速模式核心：组合去重/compact；A/B 验证 |
| UIA/AX 批量读取 | CacheRequest/批量属性 | `cua-driver` `get_window_state` 已用 `IUIAutomationCacheRequest`；插件传 `max_elements`/`query`；`maxDepth` 目前客户端过滤；未用驱动 `since` | ✅ 驱动已吸收；插件可增量评估 | F2：下推 `max_depth`、评估 `since`/`include_screenshot:false` |
| 动态静默等待 | 像素 MAD 状态机替代 sleep | 无自动 settle；`verifyAfterAction:auto` 实测 +2s 无收益保持 off；有 `computer_wait_for` + 条件/视觉验证 | ⚠️ 谨慎：不默认开启 | 仅用显式 `computer_wait_for` 条件；未来驱动流后再评估 |
| ROI 裁剪/局部放大 | ROI crop / zoom | `screen_zoom`/`from_zoom`、`verify_region`、`nativeImage` | ✅ 已具备 | 文档/描述引导目标区 zoom；不新增默认行为 |
| Prompt Cache 批量降级历史图 | epoch compaction | 会话历史由 DSH 宿主管理，插件不能回写旧消息 | ❌ 插件层不可直接做 | 只压缩新输出（短回执、少图、少 AX 文本） |
| Native Sidecar + 共享内存 | DXGI/SCK + SHM ring | `cua-driver` 持久 MCP（命名管道/socket）；插件 PowerShell sidecar 持久 JSON-lines；无 SHM API | ❌ 插件层不可单独做（上游能力） | 不新建进程/帧环；减少调用次数即可 |
| 原生零拷贝抓帧/硬件编码 | SCStream/DXGI + turbojpeg | 由 `cua-driver` 内部实现 | ❌ 插件层不实现 | 如需更优抓帧需上游 `cua-driver` |
| 软提示 + 硬护栏 | Prompt 约束 + 快捷键熔断/Enter 缓冲/reasoning 分离 | 本插件硬护栏更完整；无流式执行 | ⚠️ 原则吸收；细节留待未来流式 | 快速模式绝不放松现有不变量 |
| 工作文档/外部产品数字 | 17×/26×/OSWorld 等 | 本次 WebSearch 无可引用结果 | ❌ 不写入事实文档 | 不进 README/发布材料 |

## 4. 未来“快速模式”设计提案

### 4.1 目标、非目标与不变量

**目标**：在保持当前安全/策略/快照不变量与默认行为不变的前提下，提供一个 **opt-in** 的快速模式，优先降低：

1. **模型回合数**：确定性连续动作在一次工具调用内完成（`computer_batch` / PTC `run_code`）；
2. **每次观察负载**：短回执、AX 差分/投影、图片去重、紧凑/ROI 截图；
3. **无效等待/重复读取**：不自动复核；显式 `computer_wait_for` 条件；不重复拉相同截图；
4. **前缀缓存破坏**：静态工具定义/顺序/描述；按需 `catalog`；不把动态状态放进系统前缀。

**非目标**：
- 不在插件层实现 RIL/逐 Token 流式执行（宿主协议不支持且不可撤回风险高）；
- 不在插件层自建 DXGI/ScreenCaptureKit 捕获流或共享内存帧环；
- 不默认开启自动像素轮询 settle（已有负向数据且无驱动帧流接口）；
- 不以降低安全默认值换取速度。

**必须保持的不变量（快速模式红线）**：
- 25 工具面、默认 2 可见入口、工具名与参数 schema 不变（除非后续单独评审）；
- 39 个顶层配置键（2026-12-28 经单独拍板由 38→39 新增 `fastMode`，默认 off；未来新增任何键仍必须单独拍板并同步 `tests/docs.facts.json`、文档与测试）；
- 零审批默认、`autonomy`（auto/locked/guarded）、`systemInput: auto/ask/deny`、`realPointer` 语义不变；
- 先观察后动作、快照绑定/TTL/generation、`supersession`、`actionGuard`、密码框硬拒绝、`hostWindowGuard`、`computer_stop`/`resume` 锁存、全局输入安全锁存、`inputGapMs` 语义不变；
- 逐项动作仍走完整守卫/策略/回执，`batch` 仍 fail-fast、`dry_run` 零副作用；
- 清理按精确 HWND/PID，不按进程名杀；报告/证据不把 ENV/SKIP/dirty 冒充通过；
- 默认行为不变：快速模式必须 opt-in，默认 `off`。

### 4.2 落地形态选择（推荐顺序）

#### 形态 A：零 schema 变更的“快速配置预设”（建议先做）

作为文档/配置片段提供，不新增配置键、不改默认值：

```yaml
# 示例：可在 profile 的插件 config 中手动采用（opt-in，不代表默认）
surfaceMode: dispatcher      # 保持 2 个稳定入口与稳定前缀
observeDedup: summary        # 默认；brief 仅作单独 A/B 候选
imageDedup: auto             # 同帧跳过重复附件（需要当前画面传 force_image:true）
nativeImage: auto            # compact 当前驱动必然报错，不列入预设（2026-12-27 校正）
batchMode: on                # 允许显式 snapshot_id 的 computer_batch 多步
verifyAfterAction: off       # 不自动复核；使用显式 computer_wait_for 条件
deliveryMode: auto           # 保留自动升级，不用速度换可靠性
inputGapMs: 0                # 默认；如担心用户输入干扰保持 >0
# ptcBridge: on              # 可选：模型/任务适合 PTC run_code 程序化多步时
```

> 2026-12-27 校正：`nativeImage: compact` 在当前驱动（0.52.13 及历史基线）无法整窗缩放，必然报错（见 `lib/observe.js` 与 `docs/CONFIGURATION.md` §6.1），因此从快速预设候选中移除，改为 `auto`；只有未来驱动支持整窗缩放后才重新评估。

**注意**：`imageDedup:auto`、`nativeImage:compact`、`batchMode:on`、`observeDedup:brief` 均有能力/准确率权衡，必须通过 A/B 实测后才写入“推荐快速预设”；在证明前只提供候选清单，不承诺收益。

#### 形态 B：插件内部快速路径（有 A/B 数据后实施）

1. **观察链路**：
   - 把 `max_depth` 下推给 `get_window_state`（目前 `lib/observe.js` 对结果做客户端过滤；驱动支持 `max_depth` 可减少遍历与回传）；
   - 评估在安全场景使用驱动 `since` 差分读取或 `include_screenshot:false` 的便宜重索引（注意驱动快照/index map 与插件快照/token/差分基线语义，需完整回归）；
   - 快速模式下增强短回执/未变化短路（强化已有 `observeDedup`），避免整棵 AX 树反复进入历史。
2. **动作批处理**：复用现有 `computer_batch`；快速模式可把 `batchMode:on` 作为预设建议，但不新增绕过快照/守卫的直通路径。
3. **等待/验证**：不新增自动 `sleep`/像素 settle；引导用 `computer_wait_for` 条件（存在/文本/region_changed）；`verifyAfterAction` 保持默认 off。
4. **可选配置开关**：2026-12-28 经单独拍板实现 opt-in `fastMode: 'off' | 'balanced'`（默认 `off`；未实现 `max`），同步文档/facts/测试；仅在默认/ax、>60 可交互元素、非 force/query/annotate/ocr/depth 时自动 compact+32，detail/max_nodes 独立覆盖。

#### 形态 C：宿主/驱动协作（未来）

- 若 `cua-driver` 未来暴露连续捕获/帧流/共享内存/事件驱动 settle 或 ROI 原生接口，再评估“最新帧零拷贝复用”与像素级静默等待；
- 若 DSH 宿主未来支持流式工具参数/自定义模型协议，才评估 RIL 类流式执行；届时必须配套硬护栏（危险快捷键熔断、Enter 提交缓冲、焦点确认、提示词注入防御），且仍不能绕过快照/策略/密码保护；
- 官方 CU 0.4.0-rc.1 当前未提供此类流式接口，只可借鉴其 `progressiveDisclosure`/预构建 helper/DPI 经验。

### 4.3 杠杆详解

| 杠杆 | 具体做法 | 预期收益 | 风险 | 现有基础/验证 |
|---|---|---|---|---|
| 批处理 / PTC 程序化 | 快速预设 `batchMode:on`；复杂确定性流程用 `ptcBridge:on` + `run_code` | 减少模型回合与工具调用次数，最大收益来源 | 模型盲批导致重复/错误；`computer_batch` 每步仍守卫/fail-fast，需提示约束 | `computer_batch` 已有测试/文档；`ptcBridge` 已有对象桥接与探针 |
| 观察图片/文本压缩 | `imageDedup:auto`、`observeDedup`、`nativeImage:compact`、`diff=summary`、`query` | 降附件字节/Token、提高 cache 命中 | 跳图/缩图/降噪可能漏看关键变化；`query` 只读视图清空旧动作快照 | `imageDedup`/`observeDedup`/`nativeImage` 已实现；`observe.dedup`/`tools.smoke` 等离线测试 |
| 驱动读取下推 | `max_depth` 下推；评估 `since`/`include_screenshot:false` | 降低 UIA 遍历/回传延迟 | `get_window_state` 每次替换驱动 index/snapshot；语义/测试需完整回归 | `cua-driver` 已用 `IUIAutomationCacheRequest`；插件 `lib/observe.js` 目前只传 `max_elements`/`query` |
| 等待/复核 | 保持 `verifyAfterAction:off`；使用 `computer_wait_for` 条件/视觉断言 | 避免固定 sleep 与 +2s 自动复核 | 过早动作会失败；需模型遵守观察条件 | `verifyAfterAction` 已有 A/B（无收益保持 off）；`computer_wait_for` 已有 |
| Prompt/Cache 纪律 | 保持 dispatcher 静态前缀；`catalog/expand` 按需；不动态改描述 | 提升 cache 命中，降低重复 prefill | 工具面若动态变化会击穿缓存 | `dispatcher` 默认；`DYNAMIC-SURFACE` 真实模型实验（expand 无重复收益保持 opt-in） |
| 投递可靠性 | 保持 `deliveryMode=auto`；不因快速跳过 L2/L3 | 避免后台失败导致更多回合/重试 | 跳过升级会降低成功率 | 现有投递链/安全测试 |
| 未来驱动能力 | 帧流/ROI/SHM/事件 settle | 极限延迟/更低编码开销 | 上游接口不存在；自建风险高 | 仅作为上游需求，不在插件内伪实现 |

### 4.4 安全护栏与红线

- 快速模式**不得**关闭/弱化：快照 TTL/新鲜度、`actionGuard`、`supersession`、密码硬拒绝、`hostWindowGuard`、`computer_stop` 锁存、全局输入安全锁存、`autonomy.systemInput`、`allowedApps`/blocked/sensitive、逐项 batch 守卫与 fail-fast、精确清理。
- 快速模式可选的“速度”不包含跳过观察或复用过期快照；`imageDedup` 跳过的只是附件重复，不改变快照/TTL/token。
- 若未来出现流式执行（仅宿主/上游支持后），必须实现 Turn 7 提到的硬护栏思想：危险快捷键熔断（如 `Alt+F4`、`Win+L` 等）、Enter 提交缓冲（终端/聊天/邮件窗口）、焦点验证后再输入、提示词注入防御；并继续受本插件策略/防止密码输入约束。当前回合制插件不需要这些，也不能借此把 RIL 引入插件层。
- 不在文档/发布材料引用未验证的 Skydive/FlashCUA/OpenSky 评测数字。

### 4.5 指标、基线与实验计划

**指标（所有实验必须同时看成功率与成本，不能只看速度）**：

| 类别 | 指标 |
|---|---|
| 正确性/安全 | 任务 oracle 通过率、`submits/clicks` 精确一次、失败/误操作分类、安全回归（release-live/safety/external-input） |
| 模型成本 | 模型 steps、tool calls、toolErr、总 token（非缓存输入 / cacheRead / 输出）、每成功任务 token |
| 时间 | 任务 wall p50/p95、每工具/每阶段耗时（observe、action、wait_for、verify）、driver 调用数 |
| 观察负载 | 每次观察 AX 字符数/元素数、图片字节、imageDedup/imageHash 命中率、observe:action 比 |
| 缓存 | cacheRead 比例/前缀命中（真实模型路由需确认是否声明 `toolUpdate`/缓存语义） |

**现有探针/命令（复用，不新建重复体系）**：

- `node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3`：确定性延迟/精确一次（72 项，最近记录见 EVIDENCE §64）。
- `node evals/probe-cache-ab.mjs`：真实模型缓存/成本/步数实验（注意官方主路由 QUOTA 延期与 fallback 路由限制，EVIDENCE §49/§65）。
- `node evals/probe-cu-compare.mjs` / `node evals/probe-cu-compare-model.mjs`：官方 vs 插件 L1/L2 对比；rc.1 官方 `progressiveDisclosure` 默认 true，重跑时需显式选择 `progressiveDisclosure:false` 或记录默认口径。
- `node evals/release-live.mjs`、`node verify-runtime.mjs`（MCP+CLI）、`node evals/probe-external-input.mjs --rounds 3`、`node evals/probe-expand-host.mjs --mode restart|fork|ptc|rc3|task`：回归门禁。
- `npm test` / `npm run check`：离线 42 套 / 1507 项、语法 125/125、docs 16、tasks 907（当前基线）。

**实验序列（按顺序，每步先测量后改代码）**：

| 编号 | 实验 | 对比 | 通过/停止条件 |
|---|---|---|---|
| E0 | 基线测量 | 当前默认配置，在 `probe-plugin-perf`/L2 任务上采集上述指标，并加延迟分解（observe/driver/encoding/wait） | 形成可比基线；不把 ENV/单轮噪声当结论 |
| E1 | 快速配置预设 A/B | 默认 vs 形态 A 候选（逐项开关，不要一次全开） | 任务成功率不降、无安全回归；wall/token 有可重复改善才进入下一步；否则保持文档候选 |
| E2 | 观察压缩组合 | `imageDedup:auto` / `observeDedup` / `nativeImage:compact` 单独与组合 | 确认不漏关键画面/小字、Token 与 wall 改善；无收益则保持默认 off/auto |
| E3 | 批处理/PTC | `batchMode:on` 与 `ptcBridge:on` 的确定性任务 | 减少回合/调用且精确一次不回归、失败可诊断；不强制所有任务 |
| E4 | 驱动读取优化 | `max_depth` 下推、`since`/`include_screenshot:false` 评估（先离线+宿主探针；`since` 已由 EVIDENCE §3 实测不省 walk，仅可能省响应载荷，不再作为主要提速候选） | 快照/token/差分基线语义不变；深/大树驱动延迟下降；否则不改 |
| E5 | 混合 DPI 多屏回归 | 多显示器/不同缩放（如 150%+100%）下 observe/click/zoom 坐标 | 与官方 rc.1 DPI 修复同步关注；坐标系不回退；失败如实记录 ENV |
| E6 | 可选 `fastMode` 配置键 | 若 E1–E4 证明稳定收益且用户需要一键开关 | 单独拍板，更新 facts/docs/tests，默认 off；否则保持预设文档 |

**证据纪律**：只将实际运行结果写入 EVIDENCE（新节），不把计划/推测写成已通过；合成输入不作为真实用户证据；正式版门禁（oracle 41、perf 72、L1/L2 真实模型对比）仍按既有发布策略执行。

**2026-12-28 实测摘要（详见 [EVIDENCE §83](docs/EVIDENCE.md)）**：

- **E1 快速预设 vs 默认**（`probe-cache-ab`，dispatcher，light/heavy，n=3，`opencode-go/deepseek-v4.1-flash`）：两臂全部 PASS；快速预设（`imageDedup:auto`+`batchMode:on`）light 中位 steps 6 vs 7、heavy 18 vs 22、heavy wall 116.52s vs 125.41s，但**两臂 `computer_batch` 调用数均 0、无 imageDedup 触发/无 dedup stub**，差异不能归因于预设，属于模型方差；无指导时快速预设未自动生效/未证明收益。
- **E2 观察压缩**：指导式 `tree` A/B（full vs `detail:"compact",max_nodes:32`）两臂 3/3 PASS；observe 字符 3697→1050（-71.6%）、未缓存 input 2961→1491（-49.6%）、billable 3062→1598（-47.8%）、promptTotal 17297→15827（-8.5%）、wall 无显著下降。`observeDedup:brief` 在 light 任务无 dedup stub 命中（0 次），未测到效果；`imageDedup` 仅在字节相同帧命中（E0 6 次重复观察 2 次跳过、4 次帧变化重发）。
- **E3 批处理**：指导式 `batch` A/B：sequential 2/3 PASS（r2 模型重复提交 `submits=2`）、batch 3/3 PASS；steps 11→3、calls 10→2、wall 75.98→25.97s（-65.8%）、promptTotal 114549→24219（-78.9%）、billable 10064→2082（-79.3%）；真实模型 PTC `run_code` 臂未重测。
- §82 的 13 项环境失败已归因：9 项 `text_delivery_stalled`（驱动/WPF 文本确认超时，文本实际落地；`background_text` 定向复跑 3/3 PASS，`ptc_typeText` 定向 0/3 仍返回 stall 但 oracle `containsMarker=true`）、1 项 fixture startup、3 项 `list_apps` 30s 超时；不记 PASS、不改产品代码。
- **引导筛选 G-B/G-O（2026-12-28，n=1 初筛，见 [EVIDENCE §84](docs/EVIDENCE.md)）**：在 `evals/` 新增 `guide-batch`/`guide-observe` 模式与 `%TEMP%` 插件变体副本（`host-probe.mjs` `pluginDir`），中性任务提示完全一致；`guide-batch` 两臂 `batchMode:on`，`catalog-hint` 的 catalog 结果 1920→1998 字符（提示已进入模型）但 `computer_batch` 调用仍 **0**；`guide-observe` 的 `observe-desc-hint` 臂仍未使用 `detail/max_nodes/depth`。单轮不能断言所有引导无效，但一行提示不足以触发采纳。
- **引导扩展 B2/O2（2026-12-28，n=3，见 [EVIDENCE §85](docs/EVIDENCE.md)）**：`guide-batch` 增加 `catalog-usage`（catalog 追加 batch 完整用法/风险摘要）与 `guide-observe` 增加 `observe-result-hint`（`screen_observe` 结果 >60 元素时动态提示 compact/max_nodes）。结果：`guide-batch` 3 臂 9 次 run 中 `computer_batch` 调用 **0 次**（B2 3 次均调 catalog 看到提示仍不用 batch，且 3/3 因模型重复提交失败；B1 3/3 pass；baseline 3/3 pass；1 次 ENV timeout 重试）；`guide-observe` 3 臂 9 次 run 正常路径均未使用 `detail=compact/max_nodes/depth`（动态提示约 120 字符已进入结果但未触发第二次有界观察；2 次 AX 空降级/错误恢复与提示无关），全部 PASS。结论：当前单模型/单 fixture 下仅靠 catalog/观察结果一行~数百字符文案不足以让模型稳定选择 batch/有界观察；下一步应评估**工具可见性**（直接暴露 `computer_batch`）、**fastMode/默认自动有界观察**或更强多步引导/其他模型，并补负向边界任务；不能据此断言所有引导方式无效。
- **可见性 / 自动有界（2026-12-28，n=3，见 [EVIDENCE §86](docs/EVIDENCE.md)）**：
  - `batch-visible` 臂（eval-only 临时副本把 `computer_batch` 加入 dispatcher 可见工具）：baseline 2/3、batch-visible 2/3（两臂 r2 均模型重复提交 `submits=2`）；`batch-visible` 3 次 run 中 `computer_batch` 调用仍 **0 次**、catalog 调用 0；即使可见也未采纳，当前模型中性 3 步任务仍倾向逐步调用。
  - `auto-bounded` 臂（eval-only 临时副本默认 `detail=compact,max_nodes=32`）：baseline 3/3 vs auto-bounded 3/3（目标位置 0/7/15 均在 32 内）；auto-bounded 中位 observe 1068 字符 vs baseline 4375（**-75.6%**）、input 1646 vs 6271（-73.8%）、billable 1903 vs 6964（-72.7%）、steps 2 vs 5、calls 1 vs 4；baseline r1/r2 有夹具 AX 暂空降级噪音，但与无噪声 r3 比压缩收益仍明显（3701→1068 字符、billable 3233→1903）。
- **负向/边界评估（2026-12-28，n=3，见 [EVIDENCE §87](docs/EVIDENCE.md)）**：
  - `guide-value`（小窗口读 Input 值）：baseline/auto-bounded/adaptive 均 **3/3 PASS**；adaptive（<60 元素不触发）与 baseline 一致（billable 2458 vs 2459）；auto-bounded 因 compact 省略 `值=` 增加额外 native/zoom 观察（steps 5 vs 3、billable 4705 vs 2459），无失败但小窗口成本上升。
  - 边界 tree（目标 31/70/95）：baseline/auto-bounded/compact-only/adaptive 均 **3/3 PASS**；auto-bounded 中位 observe 1537 vs 3701 字符、billable 2626 vs 3041（-13.6%）；target70 模型显式 `detail:compact,max_nodes:300` 覆盖，target95 先自动有界后 `query:"TARGET-7K2"` 找回 `[95]`，证明**边界外可恢复**；compact-only/adaptive 因额外观察/游走中位 billable 3266/4376，不优于 baseline/auto-bounded。结论：无条件 compact+32 不适合直接默认；更合理候选是**自适应阈值（小窗口不触发）+ compact 与 max_nodes 上限可独立覆盖 + 明确恢复提示**；尚未实现 fastMode/新键，需再验证改进语义。
- **adaptive-v2 评估（2026-12-28，n=3，见 [EVIDENCE §88](docs/EVIDENCE.md)）**：仅 ax、>60 可交互元素、非 force/query/annotate/ocr/depth 时默认 compact+32；detail/max_nodes 独立覆盖，force 完全恢复。
  - `guide-value`：baseline 3/3（billable 3490）、**auto-bounded 2/3**（r3 final 空/失败；billable 5169）、adaptive-v2 **3/3**（billable 4001；小树 <60 未触发、无 compact/max_nodes/depth；与 baseline 差异为单轮方差）。
  - 边界 tree 31/70/95：baseline/auto-bounded/adaptive-v2 均 **3/3 PASS**；adaptive-v2 中位 observe 1545 vs 3701 字符（-58.3%）、input 2008 vs 3054（-34.2%）、billable 2362 vs 3113（-24.1%）；target31 直接命中，target70 显式 `detail:"summary"` 仍受独立 cap 后 `query` 找回，target95 默认有界后 `query` 找回。
  - 结论：adaptive-v2 既保护小窗口读值（避免无条件 compact 的失败风险），又在边界目标上可恢复并保留 token 收益；候选语义可行。
- **驱动 canary（2026-12-28，见 [EVIDENCE §90](docs/EVIDENCE.md)）**：最新 `cua-driver 0.87.0`（stable 频道最新）与当前 0.52.13 存在 breaking：移除插件使用的 `zoom`/`verify_state`/`move_cursor`/`double_click`/`right_click`/`hotkey` 等，`get_window_state` 的 `max_depth` 改为排除匿名 wrapper 且响应形态变化，插件 MCP 烟测报 `A turn is in progress. No actions queued.`；不能直接升级，需先适配层/canary；F2 `max_depth` 下推需按 0.87 语义重设计，暂不实施。
- **0.87 适配层首轮 canary（2026-12-28，见 [EVIDENCE §93](docs/EVIDENCE.md)）**：MCP `tools/call` 串行化、CLI `--socket`、`hotkey→press_key(modifiers)`、`move_cursor→hover`、`background_occluded` L2 识别、`foreground_changed` 保留 unverifiable、`verify_state` fail-closed `unknown(verify_state_unsupported)`；隔离 0.87 daemon 上 `probe-plugin-perf default` **12/12 PASS**、CLI `ax_full` 1/1 PASS、`background_text` 3/3；扩展 canary `default,ablation` 24/24、`verify-runtime` 18/18、宿主 restart 12/12/ptc 8/8/task 6/6（[EVIDENCE §94](docs/EVIDENCE.md)）。
- **0.87 适配层二轮 canary（2026-12-28，见 [EVIDENCE §95](docs/EVIDENCE.md)）**：本地 PNG 裁剪 `screen_zoom` + `from_zoom` 1:1 映射（`lib/observe.js` 内联纯 Node zlib 裁剪、`noteZoom` 保存窗口矩形、`humanAction`/`drag` 映射；首测修复 `local/windowRect` 漏存与 bounds/截图 2px 偏移，最终烟测 click `clicks 0→1` + drag 成功）；`bring_to_front` 十六进制 HWND 归一化为数字；`type_text` 前台预激活（0.87 `background_occluded` → L2 经 `bringToFrontAndRun` 先激活再输入并恢复原前台）修复 WPF 丢首字符；3 轮 72 项全矩阵首轮 65/72 → 修复后 71/72 → 最终代码 **69/72 PASS**（default 21/21、default-ptc 14/15、ablation 34/36；3 项均 `ptc_paste` 静默未粘贴（§97 根因复核：Windows 剪贴板争用/WPF `CLIPBRD_E_CANT_OPEN`，非 `press_key` 组合键丢失；0.52 对照亦复现）→ §98 在 PTC `paste` 加 400ms 沉降后 0.87 完整 3 轮矩阵 **72/72 PASS**（定向 `ptc_paste` 12/12、0.52 5/5））；`verify-runtime` 18/18；默认驱动仍 0.52.13，未跑完整 oracle 41/L1/L2/真实应用/真实模型，F2 继续暂缓。
- **0.87 适配层三轮 canary（2026-12-28，见 [EVIDENCE §96](docs/EVIDENCE.md)）**：`lib/ops.js` `verifyStateLocal` 本地只读 verify_state 等价（caps.verifyStateTool=false）：元素 selector role/label_contains/exists/enabled/selected/value_equals + window exists/bounds/tolerance_px；`list_windows` + 独立 session `get_window_state`（不替换主动作 token，单次采样、max_elements 2000）；无匹配/不支持/非法/异常均 unknown，enabled/value 不符与窗口不存在 unsatisfied；`include_screenshot` 附 PNG；WPF 语义探针 18 项与 0.52 对齐（中文角色别名本地增强）、多谓词/wait_for/截图/token 保持通过；`verify-runtime` 18/18、default 1 轮 12/12；未重跑完整 3 轮 72 矩阵（§95 仍为最新全矩阵记录）。
- **产品实现（2026-12-28，见 [EVIDENCE §89](docs/EVIDENCE.md)）**：新增 opt-in 顶层键 `fastMode: 'off' | 'balanced'`（默认 `off`，配置键 38→39）；`lib/observe.js` 按 adaptive-v2 语义实现（默认/ax、>60 元素、非 force/query/annotate/ocr/depth；detail/max_nodes 独立覆盖；force 恢复；PTC getState 不受影响）；`tests/contracts.test.mjs` 新增 B7–B11 5 项；`npm test` **42 套 / 1512 项 / 0 失败**；真实模型产品配置正向 tree 0/7/15：baseline 3/3 vs fast-mode 3/3，observe **3700→1051 字符（-71.6%）**、input **3161→1628（-48.5%）**、billable **3345→1767（-47.2%）**（n=3 方向性）。
- **产品配置边界/小窗口复核与 F5 混合 DPI 烟测（2026-12-28，见 [EVIDENCE §91](docs/EVIDENCE.md)）**：产品 `fastMode:'balanced'` 边界 tree 31/70/95 baseline 3/3 vs fast-mode 3/3；fast-mode 中位 steps 4/calls 3/wall 32.94s/billable 3274 vs baseline 2/1/19.30s/3210，首次 observe 1050 vs 3701 字符（-71.6%），target70/95 经 query/scroll 恢复但额外调用抵消 token 收益；小窗口 `guide-value` 两臂 3/3，batch fixture <60 元素未触发 fastMode（`usedDetailAny/MaxNodes=0`，observe 781 vs 779 字符），steps/billable 差异为模型观察方差；F5 混合 DPI（150%+100%）真机烟测 observe/坐标点击(`foreground:true`)/元素点击/zoom 坐标均正确、clicks 每次 +1、精确清理通过（临时脚本未入库）；附带发现默认 `deliveryMode:auto` 坐标点击在 WPF 出现单次 0→2 双击（既有 L3 unverified 升级行为、非 DPI）。
- **默认 auto 坐标点击 UIA 路由防重复修复（2026-12-28，见 [EVIDENCE §92](docs/EVIDENCE.md)）**：根因为后台坐标点击经 accessibility/UIA hit-test Invoke 已命中但回执 `unverifiable`，触发 L3 前台重试再次点击；`lib/cua.js` 对 `route:accessibility|uia` 跳过 L3（与 element_token 同理），其他后台路由保留兜底；`tests/delivery-chain.smoke.mjs` D 断言扩展、`tests/system-input.test.mjs` 注释同步；`npm test` 42 套/1512 项通过；WPF 真机主屏 150%（144dpi）+副屏 100%（96dpi）默认 auto 坐标点击均 `clicks 0→1`、精确清理（报告 `%TEMP%/cu-auto-click-fix-2026-12-28.json`）。

### 4.6 工作包拆解（草案）

| 工作包 | 内容 | 涉及文件（预期） | 测试/门禁 | 风险 | 进入下一阶段条件 |
|---|---|---|---|---|---|
| F0 测量底座 | 为 E0 增加延迟分解/观察负载统计（只落在 evals/），记录基线 | `evals/probe-plugin-perf.mjs`、`evals/README.md`、EVIDENCE | 探针 dry-run/小样本；不改变产品代码 | 低 | 基线数据可复现 |
| F1 文档/预设 | 把形态 A 候选与注意事项写入配置/使用文档（明确是候选，不作为默认），提供可复制片段 | `docs/CONFIGURATION.md`、`docs/FAQ.md`（或快速模式章节）、本计划 | `npm run check`/`docs:check` | 低 | 用户可手动试验并回收数据 |
| F2 观察快速路径 | 若 E2/E4 有正收益：`max_depth` 下推、短回执/去重强化、评估 `since`/`include_screenshot:false` | `lib/observe.js`、`lib/cua.js`、对应测试 | 离线全套 + 真机 + host 探针；快照/token/差分回归 | 中 | 默认行为不变，opt-in 开关/预设可用 |
| F3 批处理/PTC 指引 | 快速预设文档化 `batchMode:on`/PTC 使用边界与示例；不新增工具 | 文档、`evals`（A/B） | 离线 batch/PTC 测试 + 真机精确一次 | 中低 | 实测成功率不降 |
| F4 可选 `fastMode` 键 | 仅在数据支持后评估新增顶层键（38→39）与语义表 | `lib/config.js`、`tests/docs.facts.json`、docs | `npm run check`、config plumbing、package-manifest、docs.check | 中 | 单独拍板；保持默认 off |
| F5 驱动/上游 | 向 `cua-driver` 反馈候选需求：`since`/深度下推/ROI/帧流；补混合 DPI 真机回归 | `evals/probe-display.mjs`（或新探针，先不改产品） | 真机探针精确清理；结果写 EVIDENCE | 低（本仓库）/待上游 | 上游接口可用后再设计插件路径 |

> 2026-12-27/28 状态：**F0/F1 已落地**（`probe-plugin-perf` 观察负载指标 + `fast-image`/`fast-brief`/`fast-batch`/`fast-preset` 与 `observe_repeat_image`/`batch_three`；`probe-cache-ab --plugin-config`；`probe-display` 每屏 DPI/scale；`docs/CONFIGURATION.md` §5.6 与 `docs/FAQ.md` Q22）；**E1–E3 真实模型 A/B 已运行**（§83）；**F4 `fastMode` 键已实现**（§89，产品配置正向/边界/小窗口复核见 §91）；**F5 已完成混合 DPI 真机烟测**（临时脚本未入库，§91）；**F2 `max_depth` 运行时下推未实施**（0.87 canary 不兼容，§90；E4 深树基准待兼容性决策后做）。运行 `probe-display` 在本机确认双屏 150%+100%（混合 DPI 环境可用）。E0 确定性基线与候选 profile 结果见 [EVIDENCE §82](docs/EVIDENCE.md)；真实模型 E1–E3 结果与限制见 [EVIDENCE §83](docs/EVIDENCE.md)（n=3 单机/单路由方向性，非默认承诺）。

### 4.7 待拍板设计点（建议；2026-12-27 已按建议方向推进第一批）

1. **快速模式先做“配置预设”还是立即新增 `fastMode` 配置键？**
   - **拍板（2026-12-27）**：先做形态 A（零 schema 变更）+ E0 测量与确定性候选 profile；本轮不改运行时、不新增配置键。只有 E1–E4 数据证明稳定收益且需要一键启用时，再单独评估 `fastMode`（39 键）。
2. **`batchMode:on` / `ptcBridge:on` 是否纳入快速预设？**
   - **拍板（2026-12-27）**：`batchMode:on` 纳入文档候选预设；`ptcBridge:on` 保持可选，不作为强制项。文档明确 `computer_batch` 需模型实际选择，不承诺自动提速。
3. **`observeDedup:brief`、`imageDedup:auto`、`nativeImage:compact` 的默认组合？**
   - **拍板（2026-12-27）**：默认值保持现状；`imageDedup:auto` 进入候选预设并做确定性测量，`observeDedup:brief` 单独候选 A/B；`nativeImage:compact` 从候选中移除（当前驱动必失败），保持 `auto`。
4. **快速模式是否允许自动像素 settle / 跳过等待？**
   - **拍板（2026-12-27）**：不允许默认开启；保持 `verifyAfterAction:off`，只用显式 `computer_wait_for` 条件。
5. **是否推动驱动级 `since`/`max_depth` 下推？**
   - **拍板（2026-12-27）**：`since` 基于既有 EVIDENCE §3（不省 walk）不再作为主要提速候选；`max_depth` 下推作为 E4 待验证项，先补深/大树测量，确认语义一致后再决定是否改 `lib/observe.js`；不通过自建 PowerShell UIA/Capture 绕过驱动。

## 5. 明确不吸收/不做

| 项 | 决策 | 原因 |
|---|---|---|
| RIL 文本 DSL + 逐 Token 流式执行 | 插件层不做 | 与 DSH 工具协议/审计/审批/快照模型冲突；流式不可撤回，绕过本插件硬护栏 |
| 连续 WebRTC/DXGI/ScreenCaptureKit 视频流 | 插件层不做 | 属驱动/模型推理栈能力；`cua-driver` 未暴露接口；插件不应自建原生捕获进程 |
| 插件内共享内存帧环（SHM/SeqLock） | 插件层不做 | 同上；现有 `cua-driver` 持久 MCP + PowerShell 持久 sidecar 已足够，帧环需上游 |
| 自动像素轮询 settle 默认开启 | 不做默认 | 已有 `verifyAfterAction` 负向数据；闪烁/动画/视频误判；需驱动帧流与 ROI 设计 |
| 用未验证的 Skydive/FlashCUA/OpenSky 评测数字做事实 | 不做 | WebSearch 无可引用来源；仅能作为研究背景 |
| 把文档伪代码直接迁入 | 不做 | §2.3 列出格式字符串/越界/解析器/并发/安全缺陷 |
| 为了快速模式新增工具、改 schema/默认值、放宽安全不变量 | 不做（除非单独评审拍板） | 与 DESIGN-PRINCIPLES 功能准入与默认姿态闸门冲突 |
| 修改用户 `~/.dsh`/web profile 或自动发布 | 不在本计划内 | 由用户显式授权决定 |

## 6. 参考与记录

- 官方 CU 0.4.0-rc.1 差异审计与基础测试：[docs/EVIDENCE.md](docs/EVIDENCE.md) §81；对比历史见 [docs/CU-COMPARE.md](docs/CU-COMPARE.md) §0/§1.1；兼容矩阵见 [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md) §3.3。
- 既有官方 CU 0.4 吸收计划与实施：[IMPROVEMENT-PLAN.md](IMPROVEMENT-PLAN.md)（阶段 1–4 已实施；P2-D/P3 待条件）；[ROADMAP.md](ROADMAP.md) C30/C31。
- 本插件设计原则/配置/工具/测试：[docs/DESIGN-PRINCIPLES.md](docs/DESIGN-PRINCIPLES.md)、[docs/CONFIGURATION.md](docs/CONFIGURATION.md)、[docs/TOOLS.md](docs/TOOLS.md)、[docs/TESTING.md](docs/TESTING.md)。
- 外部材料：《Skydive-高速实现原理.md》（Gemini Chat 导出，2026-12-27，7 Turns / 约 1,525 行）——本文档只引用其公开的工程概念并标注批判性审查；产品/评测事实未验证，不进入仓库事实来源。
- 变更记录：2026-12-27 创建本规划文档；2026-12-27 阶段 1 落地（F0 测量底座 + F1 候选预设文档/FAQ；`probe-plugin-perf` 新指标与快速候选 profile、`probe-cache-ab --plugin-config`、`probe-display` 每屏 DPI；`npm run check`/`npm test` 通过；确定性测量结果、环境失败与未做项见 [docs/EVIDENCE.md](docs/EVIDENCE.md) §82）；2026-12-28 完成真实模型 E1–E3 与 §82 失败归因（[EVIDENCE §83](docs/EVIDENCE.md)；E1 无指导快速预设未自动生效、E2 tree 观察压缩明确降字符/计费 token、E3 batch 减少 steps/wall/prompt tokens 且精确一次；仅评估与文档，无运行时/默认/按键改动）；2026-12-28 新增 eval-only 引导筛选 `guide-batch`/`guide-observe` 与临时插件变体支持并跑 n=1 初筛（[EVIDENCE §84](docs/EVIDENCE.md)：一行 catalog 提示/一行 observe 描述提示未触发 batch/有界参数采纳；下一步候选 B2/O2 + n≥3）；2026-12-28 完成 B2/O2 扩展 n=3（[EVIDENCE §85](docs/EVIDENCE.md)：B2 catalog 用法摘要 + O2 动态结果提示仍 0 次 batch/有界采纳；B2 3/3 重复提交失败、1 次 ENV timeout；observe 3 臂全 PASS；未做负向任务/可见性/默认行为）；2026-12-28 完成可见性/自动有界 n=3（[EVIDENCE §86](docs/EVIDENCE.md)：batch-visible 直接可见仍 0 次 batch，2/3 通过；auto-bounded 正向 3/3 且字符 -75.6%/billable -72.7%）；2026-12-28 完成负向/边界评估（[EVIDENCE §87](docs/EVIDENCE.md)：value 与 tree 31/70/95 各臂均 3/3 PASS；auto-bounded 边界可经显式 max_nodes/query 恢复，小窗口读值额外观察导致成本上升；无条件 compact+32 不直接默认）与 adaptive-v2 评估（[EVIDENCE §88](docs/EVIDENCE.md)：小窗口 3/3、auto-bounded 2/3；边界 31/70/95 3/3，字符 -58.3%/billable -24.1%；detail/max_nodes 独立覆盖生效）；2026-12-28 实现 `fastMode: balanced`（39 键、默认 off；contracts B7–B11、`npm test` 42 套/1512、真实模型产品配置正向验证，[EVIDENCE §89](docs/EVIDENCE.md)）；2026-12-28 完成 0.87.0 隔离 canary（不兼容、不升级，[EVIDENCE §90](docs/EVIDENCE.md)）、产品配置边界/小窗口复核与 F5 混合 DPI 真机烟测（[EVIDENCE §91](docs/EVIDENCE.md)；附带记录默认 auto 坐标点击既有双击风险）；2026-12-28 修复默认 `deliveryMode:auto` 坐标点击经 accessibility/uia 路由已发送却再走 L3 的重复执行（[EVIDENCE §92](docs/EVIDENCE.md)；`npm test` 42 套/1512、WPF 主副屏 `clicks 0→1`）；2026-12-28 实现 0.87.0 首轮适配层并完成隔离 canary（[EVIDENCE §93](docs/EVIDENCE.md)：MCP 串行化、CLI `--socket`、hotkey/move_cursor 映射、zoom/verify 回退、foreground_changed/background_occluded 处理；default 12/12 + CLI 1/1 + background_text 3/3；默认驱动仍 0.52.13，未跑全量回归）；**未修改除此之外的运行时行为/工具 schema；未 commit/push/tag/publish**。后续执行 F2/F5 时继续在 EVIDENCE append-only 记录。
