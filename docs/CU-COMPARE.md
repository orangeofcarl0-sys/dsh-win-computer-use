# CU-COMPARE — 官方 Computer Use（dsh 0.3.0-rc.3）与本插件实测对比

> 目的：在同一台 Windows 主机、同一组自建 WPF/WinForms fixture、同一真实模型路由与独立 oracle 下，
> 对 dsh 内置官方 Computer Use（DeepSeek Harness 官方实现，引用来源见 §1.1）与本插件（`dsh-win-computer-use`）做可复现的实际对比。
> 读者：维护者、评测者、关注官方 CU 对齐的人。
> 状态：研究/实测记录（最后核对 2026-12-17；**本文只保留最新一轮复跑数据**；首轮、P1–P5 修复复验、2026-12-15 rc.2 对比详细表与优化前后性能等历史记录见 [EVIDENCE](EVIDENCE.md) 附录 A/附录 B 与 §59）。
> 数据时点：L1/简单 L2 为 2026-12-17 dsh 0.3.0-rc.3 复跑（[EVIDENCE §66](EVIDENCE.md)，报告 `%TEMP%/cu-compare-l1-rerun-2026-12-17.json`、`%TEMP%/cu-compare-l2-rerun-2026-12-17.json`）；复杂综合任务 L2 扩展为同日 2026-12-17 复跑（[EVIDENCE §67](EVIDENCE.md)，报告 `%TEMP%/cu-compare-l2-complex-2026-12-17.json`，见 §3.1）；§5 默认路径性能为 2026-12-16 C28 后复跑（[EVIDENCE §64](EVIDENCE.md)，报告 `%TEMP%/c28-perf-final2.json`）。插件运行时基线为提交 `4b87562`（包含 A22 `selectText` 策略/密码硬化、dsh 0.3.0-rc.3 兼容与 C28 延迟优化）；复杂任务夹具/探针扩展已随 `c04e50f` 提交推送（插件运行时基线仍为 `4b87562`）；对比路径不直接触发显式策略/密码目标。
> 环境：Windows 11 x64（10.0.26200），Node v24.22.3，dsh 0.3.0-rc.3，cua-driver 0.52.13（modern），
> 未提权、脏桌面（仅自建 fixture 窗口；用户 `dsh web` 进程及其 helper 在运行，全程未关闭/未操作；L1 时桌面其他前台窗口导致官方 `show_activate` 失败，见 §6）。探针：
> [probe-cu-compare.mjs](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/probe-cu-compare.mjs)、
> [probe-cu-compare-model.mjs](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/probe-cu-compare-model.mjs)、
> [cu-compare-fixture.mjs](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/lib/cu-compare-fixture.mjs)。

## 汇总表（最新一轮，2026-12-17，dsh 0.3.0-rc.3）

| 维度 | 官方 CUA | 本插件 | 差异 / 说明 |
|---|---|---|---|
| 成功率 L1（17 用例 × 3 轮） | 15/17（45/51 轮） | **17/17（51/51 轮）** | 官方 `background_click` WPF 限制 + `show_activate` 前台环境各 0/3 |
| 成功率 L2（3 任务 × 3 轮） | 9/9 | **9/9** | 两臂均无 FAIL/ENV/timeout，oracle 终态均正确 |
| L2 时间 | 总 701.4s；单次中位 65.7s | **总 295.9s；单次中位 27.8s** | 总 wall **−57.8%**；form/scroll/visual 中位 −62.1% / −50.5% / −61.2% |
| L2 Token | 总 1,999,793；输出 23,236 | **总 684,179；输出 6,121** | 总 token **−65.8%**；输出 **−73.7%**；非缓存输入 −30.6% |
| L2 steps | 97（中位 10） | **59（中位 6）** | **−39.2%**（中位 −40.0%） |
| L2 工具调用 | 88（中位 9；含 9 次 `skill` + 79 次 `cua_run_code`） | **50（中位 5；`screen_observe` 28 + `computer_do` 22）** | **−43.2%**（中位 −44.4%） |
| L2 工具错误 / auto-consent | 1 / 72（8/轮） | **0 / 0** | 两臂副作用均精确一次（form `submits=1`、visual `targetHits=1`） |
| 复杂综合任务 L2（workflow/formflow/dualwin × 3 轮） | 9/9 PASS；总 wall 1,410.6s、总 token 4,333,116 | **9/9 PASS；总 wall 616.4s、总 token 1,786,522** | 总 wall −56.3%、总 token −58.8%；steps 153→122、calls 144→113；24 fixture 全部精确关闭（§3.1、EVIDENCE §67） |
| L1 单次操作延迟（用例中位之和） | 14,345.5ms | 41,284.3ms | 插件约 2.9×（单操作口径；L2 端到端时间反向下降，口径不同） |
| 清理 | L1 清理记录 114 条（含 6 个关闭窗口子用例）+ L2 18 fixture | 同左 | 全部精确关闭；`forcedExactPid=0`；剪贴板 6/6 恢复 |

> 口径与明细：L1 见 §2、L2 见 §3、总体分析见 §4、插件默认路径性能见 §5、边界见 §6；该表为便于速览的汇总，不替代分项数据。

## 1. 对比对象、引用来源与测试臂

### 1.1 官方 Computer Use：定义与引用

本文的“官方 CUA / 官方 CU”专指 **DeepSeek Harness（dsh）内置 Computer Use**，不是本插件使用的 `cua-driver`（trycua/cua），也不是其他产品的 Computer Use。本文对比数据与引用基线为 dsh `0.3.0-rc.3`（2026-12-17 L1/L2 复跑，见 [EVIDENCE §66](EVIDENCE.md)；此前 rc.2 轮次见 [EVIDENCE §59](EVIDENCE.md) 与附录 B）；官方仓库为 [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness)（默认分支 `master`）。

| 项 | 官方 Computer Use（dsh 内置） | 引用 |
|---|---|---|
| 官方包与版本 | `@deepseek-ai/dsh-computer-use`（`computerUse` provider 注册槽）、`@deepseek-ai/dsh-cua`（共享应用/窗口对象、授权与执行）、`@deepseek-ai/dsh-cua-windows`（Windows 原生 UIA helper）、`@deepseek-ai/dsh-cua-mcp`（MCP stdio profile）；对比时本机实测版本均为 `0.3.0-rc.3`（2026-12-17 L1/L2 复跑；rc.2 数据见 EVIDENCE §59 与附录 B） | [CUA 核心包](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/computer-use/cua/README.zh.md) · [Windows 后端](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/computer-use/cua-windows/README.zh.md) · [Computer Use MCP](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/computer-use/cua-mcp/README.zh.md) · [provider 注册](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/computer-use/computer-use/README.zh.md) |
| 官方文档 | 用户指南《自动电脑操作》；子系统《计算机操作》 | [用户指南](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/guide/computer-use.zh.md) · [子系统文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/computer-use.zh.md) |
| 官方能力定位 | DSH 内置、**rc.2 基线默认关闭**（0.3.0-rc.3 起默认开启）；在“插件 → 内置插件配置”开启或关闭“自动电脑操作”；官方文档列明 macOS 14+ 与 Windows 11 x64（Windows x64 helper 随包）；管理员等高权限应用、锁屏/UAC 场景不可操作 | [用户指南](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/guide/computer-use.zh.md) |
| 官方授权模型 | 按应用授权：首次访问应用由用户允许，可选“记住对此应用的选择”持久保存；`cuaAccess` 提供权限页/撤销；“允许请求使用系统鼠标和键盘”默认关闭 | [用户指南](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/guide/computer-use.zh.md) · [子系统文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/computer-use.zh.md) |
| 官方程序接口 | 对象层为 `cua` 对象（`connectCua`）：PTC 模式经显式 bridge 使用，其他普通模式通过 `cua_run_code` 自动提供持久 `cua`；`cua-mcp` profile（`dsh --profile cua-mcp`）向 MCP 客户端暴露 `cua_get_api_reference`、`cua_run_code`、`cua_reset`。本对比 L1 走 `cua-mcp` stdio，L2 走官方 provider + PTC 运行时 | [子系统文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/computer-use.zh.md) · [CUA 核心包](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/computer-use/cua/README.zh.md) · [Computer Use MCP](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/computer-use/cua-mcp/README.zh.md) |
| 官方 Windows 已知限制 | [Windows 后端 — 已知限制](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/computer-use/cua-windows/README.zh.md#known-limitations-and-deferred-work) 明确：后台输入（`useSystemInput` 省略或为 false）的键盘不支持 UWP；鼠标不支持启用 mouse-in-pointer 的 UI 框架（UWP、WPF、WinUI），Chromium 系已知可用；`scroll` 始终经系统指针发送滚轮输入 | 与本对比 L1 官方 `background_click` WPF 子项 `clicks=0` 一致（§2）；属于官方公开的已知限制 |
| 与本插件的关系 | 两套独立实现：本插件为 `dsh-win-computer-use`（消费 `cua-driver`，自有 23 工具 + 可选 `computer_cua` 桥），**不注册**官方 `computerUse` 槽位，不提供 `cuaAccess`/逐应用同意 UI，也不使用 `dsh-cua-windows` helper。两者可在同一宿主/桌面并存；`computer_do({action:"status"})` 检测到官方 provider 时会提示共享桌面、建议只启用一套 | [README](../README.md) · [PTC](PTC.md) §1 · [AUTONOMY](AUTONOMY.md) §1 |

- 口径说明：L1“官方 25 方法（含 `toggleMouse`/`sendKeyEvent`）”来自官方 `cua_get_api_reference`/`getCapabilities` 的运行时返回；官方文档未逐项列出完整方法表，本文只按实测返回记录，不外推到其他版本。
- 本对比中官方臂的临时 overlay 与探针设置（如 `blockSystemInput:false`、`requireSystemInputApproval:false`、临时 `probe-cua-consent` 自动应答 `cua-app-access`）仅用于对齐能力、让无头模型可运行，不代表官方默认配置；官方默认值以引用文档为准。
- **0.3.0-rc.3 / master 更新（2026-12-16 源码/文档分析与随后发布的基础验证）**：`ui-cua.enabled` 与 `offerSkill` 默认改为 `true`；内置 `computer-use` skill 扩写并要求调用任何 `cua` 工具前完整读取（无法读取则停止使用）；新增首次使用介绍卡 `cua-first-use` 与权限存储 `firstUseDismissed`；provider 配置新增 `approvalTimeoutMs`（schema 默认 30,000，Web/Desktop 的 `ui-cua` 组合显示倒计时并生效，其他组合忽略/无限等待；超时错误 `APP_ACCESS_TIMED_OUT` / `SYSTEM_INPUT_APPROVAL_TIMED_OUT`）；Windows helper held-input 加固（反序释放、按接收 HWND 清理/销毁丢弃、`CoreWindow` 过滤等）；Chat 预设只允许 `web_search`/`web_fetch`；`cua` 对象 API 与 `cua-mcp` 工具无协议变更。升级说明：[cua-default-enabled](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/upgrade-guide/v0.3.0-rc.2/cua-default-enabled/guide.zh.md)、[computer-use-skill](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/upgrade-guide/v0.3.0-rc.2/computer-use-skill/guide.zh.md)、[chat-tools](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/upgrade-guide/v0.3.0-rc.2/chat-tools/guide.zh.md)。本对比 L1/L2 已于 2026-12-17 在 dsh 0.3.0-rc.3 重跑（[EVIDENCE §66](EVIDENCE.md)）：插件 L1 17/17、官方 15/17（WPF `background_click` 已知限制 + 桌面环境 `show_activate`）；L2 双臂 9/9；rc.3 官方臂每轮出现 1 次 `skill` 调用（9 次运行共 9 次）与 8 次 auto-consent/轮，已计入统计。本插件兼容/吸收与 rc.3 基础验证结果见 [ROADMAP](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/ROADMAP.md) C29 与 [EVIDENCE](EVIDENCE.md) §63。
- **官方 API 主路由（`deepseek-flash` addition-only / `deepseek-v4-pro`）对比仍延期**：2026-12-16 1 轮 smoke 因账户 `QUOTA: Insufficient Balance` 在首个请求处 ENV（[EVIDENCE §65](EVIDENCE.md)），用户决定官方 API 相关实验暂时延期；本文 L2 使用 `opencode-go/deepseek-v4.1-flash` 同宿主同模型路由，不代表官方 DeepSeek API 主路由的模型/成本结论。

### 1.2 L1：无模型、确定性操作矩阵

| 臂 | 实际接口与配置 |
|---|---|
| 官方 CUA | 临时 `DSH_HOME` 启动 `dsh --profile cua-mcp --patch <tmp-overlay>`（stdio MCP），探针调用 `cua_get_api_reference` / `cua_run_code`，走真实 `@deepseek-ai/dsh-cua` + `@deepseek-ai/dsh-cua-windows` helper（WGC 截图 + UIA + PostMessage/SendInput）与私有 PTC 运行时（官方来源见 §1.1）。`DSH_CUA_CONSENT=allow`、临时 `DSH_CUA_WORKSPACE`；overlay 设置 `blockSystemInput:false`、`requireSystemInputApproval:false`，helper 目录复制到临时目录并用 `helperPath` 指向，避免 helper 日志写回全局 npm 包。 |
| 本插件 | 2026-12-17 复跑使用工作树提交 `4b87562`（0.8.0 + rc.3 兼容 + C28 延迟优化）的 `index.js` 进程内加载，真实 `cua-driver 0.52.13`；按 `probe-ptc-live.mjs` 方式直接执行 `computer_cua` 与原生工具，配置 `ptcBridge:on`、`surfaceMode:dispatcher`、`ttlMs:60000`、`maxElements:300`、`deliveryMode:auto`、`passwordScan:off`、`actionGuard:off`、`observeDedup:off`、`inputGapMs:0`。`inputGap` 用例另用 `inputGapMs:5000` 副本；官方 `inputGap` 用例用 `quietForMs:5000/maxWaitMs:1000` overlay。 |

- 共享 WPF fixture：`Input`、`Submit`、`ClickMe`、`Minimize`、`Status`、`ScrollArea`（30 个 `CUA-ITEM-xx` 项）、`Board`（红方块 + 鼠标事件）；WinForms fixture：`Input`、`Submit`、`ClickMe`、`Minimize`、`Status`、`Board`（`ShowWithoutActivation`）。唯一标题、状态 JSON 独立 oracle、记录精确 HWND/PID/启动时间。
- 每个用例每轮双臂交替顺序（奇数轮 official→plugin，偶数轮 plugin→official）；每臂一个全新 fixture；只按精确 HWND 关闭，不按进程名杀进程。
- L1 每项 3 轮。计时口径：官方含 MCP stdio + `cua_run_code` 程序往返，插件含进程内工具包装 + 真实驱动调用；**不是纯算法基准**，用于比较各自工具路径的实际操作耗时。

### 1.3 L2：同宿主、同模型真实端到端

- 两臂均为临时 `DSH_HOME` + `dsh-base` + `dsh-headless` profile，dsh 0.3.0-rc.3，同一真实模型路由 `opencode-go/deepseek-v4.1-flash`（`opencode go 6649` 规则；key 只进子进程 env，不打印/不落盘/不入库；模型声明 `input:[text,image]`），`--permission-mode read-only --approval-policy never --json`，单次超时 6 分钟。
- 官方臂 overlay 插入 `@deepseek-ai/dsh-computer-use` 与 `@deepseek-ai/dsh-cua-windows`（`agentPreset:ptc`、`blockSystemInput:false`、`requireSystemInputApproval:false`、`helperPath` 指向临时副本），并安装临时 `probe-cua-consent` 插件作为 `user-questions/request` 的 `prepend` 应答器，自动批准 `cua-app-access`；headless Agent 因此获得直接 `cua_run_code`。rc.3 官方臂在调用 `cua` 工具前读取内置 `computer-use` skill（每轮 1 次 `skill` 工具调用，已计入 steps/calls）。不启用 Web 权限卡/预览 UI。
- 插件臂只插入 `dsh-win-computer-use` 行：`surfaceMode:dispatcher`、`ttlMs:60000`、`maxElements:300`、`passwordScan:off`、`deliveryMode:auto`、`inputGapMs:0`、`visionProvider:opencode-go`、`visionModel:deepseek-v4.1-flash`（与官方同模型路由，避免视觉模式误用未配置 provider）。
- 同一 neutral 提示词、同一 fixture oracle、3 个任务 × 2 臂 × 3 轮 = 18 次运行；逐任务逐轮交替臂顺序，同一时间仅一臂运行。提示词不指定产品工具名，只描述目标窗口与任务；禁止命令行/文件绕过、禁止向用户提问、只操作标题精确匹配的窗口。
- 复杂综合任务扩展（2026-12-17）：在默认 form/scroll/visual 之外新增 `workflow`/`formflow`/`dualwin`（`form` WPF 新夹具、双 WPF 窗口多夹具支持、每任务独立状态 oracle）；同一路由/临时宿主/neutral 规则、双臂交替 3 轮（`--timeout-min 8`），结果见 §3.1。

## 2. 最新 L1 确定性操作矩阵结果（17 用例 × 双臂 × 3 轮）

| 用例 | 官方 CUA | 本插件 | 关键观察 |
|---|---|---|---|
| 能力清单 | PASS 3/3（中位 79.2ms；首轮 2875.2ms） | PASS 3/3（中位 0.4ms；首轮 1064.9ms） | 官方 25 方法（含 `toggleMouse`/`sendKeyEvent`）；插件 23 方法（缺二者）。两者 `systemInput:true`、`coordinateSpace:"screenshot-pixels"`、`keyboard:["window"]`；插件 `platform:"win32"`、`systemInputMode:"foreground"`、driver `modern`（`pointerCapture:true`、`moveCursorScreen:true`）。 |
| 应用/窗口发现与身份 | PASS 3/3（757.3ms） | PASS 3/3（7023.4ms） | 官方 appCount=8、app id 为 exe 路径且无 pid、windowId 字符串；插件 appCount=12、`pid:<pid>` handle、含 bundleId/launchPath、windowId 数字且 `matchesByHwnd:true`；插件首轮 `listApps` 11592.5ms、`getApp` 584.4ms、`listWindows` 596.3ms。 |
| AX 全量读取 | PASS 3/3（853.5ms） | PASS 3/3（3364ms） | 均找到 `Input/Submit/Status/ClickMe/CUA-ITEM-01`；官方 87 nodes / 8767 bytes（8737 chars）；插件 51 elements / 2854 bytes（2194 chars）。 |
| AX 差分读取 | PASS 3/3（1070.7ms） | PASS 3/3（1541.9ms） | 修改 Input 为 `DIFF-1`：官方 `hasNewValue:true,hasDiffHeading:true`；插件 `setValueMs=431.2`、`changes.changed:true`（`[5] 输入框 “SEED” → “DIFF-1”`）且 `treeHasNewValue:true`。 |
| 窗口截图 | PASS 3/3（589.5ms） | PASS 3/3（1739.1ms） | 官方 942×801 PNG / 23377 bytes；插件 940×799 PNG / 39226 bytes（`bounds` 942×801）、attachment 存在、`coordinateSpace:"screenshot-pixels"`。 |
| 元素 setValue + invoke | PASS 3/3（1646.3ms） | PASS 3/3（6041.3ms） | 两者均写入 `ELEM-1`、`submits=1`、终态 `SUBMITTED:ELEM-1`；插件 invoke 回执 `delivery:"background"`、`effect:"unverifiable"`，未重复执行。 |
| 后台文本/按键 | PASS 3/3（1044.1ms） | PASS 3/3（3634.6ms） | WPF 与 WinForms 均观察到文本 `BG-OK` 与 KeyDown（`keyEvents=1,lastKey=A`），前台 HWND 前后不变；插件 `keyReceiptOk:true`，回执正常。 |
| 后台点击 | **FAIL 0/3**（596.4ms） | PASS 3/3（1863ms） | 官方：WinForms 子项通过，WPF `clicks=0`（官方文档已知 mouse-in-pointer WPF 后台鼠标限制，回执 `dispatched:true` 但无效果）。插件：WPF/WinForms 均 `clicks=1`、`delivery:"background"`。 |
| 系统输入（前台点击） | PASS 3/3（549.2ms） | PASS 3/3（1468.1ms） | 两者均激活窗口并以前台/系统输入点击 `ClickMe` 一次（`clicks=1,fixtureForeground:true`），前台 HWND 前后一致。 |
| 输入空隙 `USER_ACTIVE` | PASS 3/3（1040.4ms） | PASS 3/3（2054ms） | 受控 SendInput 鼠标 1px 往返后 `inputIdleMs` 降到约 0.9s；立即系统点击均被拒为 `USER_ACTIVE`、`clicks=0`；静默后均成功 `clicks=1`。 |
| 相对/截图像素坐标点击 | PASS 3/3（1416ms） | PASS 3/3（3496.6ms） | 相对坐标与截图坐标均命中 `ClickMe` 两次（`clicks=2`）；官方截图坐标 311,139（942×801），插件 310,139（940×799）。 |
| 滚动 | PASS 3/3（844.6ms） | PASS 3/3（2143.3ms） | 均激活后实际滚动 ScrollArea；官方 scrollOffset=48；插件 UIA ScrollPattern `moved:true,attempted:10,scrolled:10`，offset 0→160（percent 0→23.81%）。 |
| 拖拽 | PASS 3/3（1500.7ms） | PASS 3/3（2006.2ms） | WinForms Board 上相对坐标拖拽；官方与插件均记录 `dragCompleted=true`（首轮 31/40 次 move 事件）。 |
| `selectText` | PASS 3/3（52.6ms） | PASS 3/3（467.3ms；首轮 2000.6ms） | 两者均选中 `BETA`（`selectionStart=6,selectionLength=4`）；插件首轮含 setup 2177.7ms，后续轮次中位回落至 467.3ms。 |
| `paste` | PASS 3/3（1376ms） | PASS 3/3（2450.4ms） | 两者均写入 `SEEDPASTE-OK`；插件回执 `clipboardOverwritten:true`；6 次运行后剪贴板均恢复原文本（6/6）。 |
| `show`/`activate` | **FAIL 0/3**（147.8ms） | PASS 3/3（1990.2ms） | 最小化后 `show` 两者都恢复窗口（iconic=false）；官方 `activate` 均返回 `FOREGROUND_DENIED: Windows refused foreground access`，前台停留 HWND 68816、未到 fixture；插件 `show` + `activate` 3/3 到前台。 |
| 失败/错误语义 | PASS 3/3（781.2ms） | PASS 3/3（0.5ms） | 非法元素 id、非法 action、非法参数、关闭窗口：两者均结构化拒绝且 fixture 状态不变；官方 `INVALID_ELEMENT`/`WINDOW_CHANGED`；插件 `STALE_SNAPSHOT`/`INVALID_ARGUMENT`/`APP_NOT_FOUND`。 |

L1 汇总：**本插件 17/17 PASS；官方 15/17 PASS**。官方两处失败分别为 `background_click` 的 WPF 子项（官方[已知限制](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/computer-use/cua-windows/README.zh.md#known-limitations-and-deferred-work) 公开的 mouse-in-pointer WPF 后台鼠标限制）与 `show_activate`（桌面环境前台被其他窗口占用，属环境方差；插件对应项 3/3 PASS）。**清理**：`cleanup.fixtures` 114 条（114 个唯一标题/HWND；含 6 个 `error_semantics` 关闭窗口子用例；探针 `fixturesClosed=108` 为 `withFixture` 计数）全部 `closed=true`、`forcedExactPid=0`；剪贴板 **6/6** 恢复；`officialClose`/`officialGapClose` 均 `closed=true,exitCode=0`；无残留 fixture 窗口或探针进程。

**L1 性能口径阅读**：官方经 MCP stdio + REPL 往返，插件经进程内包装 + 真实 `cua-driver 0.52.13`（MCP 持久 transport）；不是纯算法基准。2026-12-17 轮中官方单次延迟仍低于插件（17 个用例中仅 `capabilities` 与 `error_semantics` 插件更快，其余 15 个驱动路径官方更快），插件用例中位之和 41,284.3ms vs 官方 14,345.5ms（约 2.9×；用例中位的中位 2,006.2ms vs 844.6ms，约 2.4×）；插件最慢用例为 `discovery` 7023.4ms、`element_actions` 6041.3ms、`background_text` 3634.6ms、`coordinate_click` 3496.6ms。插件默认路径的最新独立性能数据见 §5。

## 3. 最新 L2 同模型端到端结果（3 任务 × 双臂 × 3 轮）

- 合计 **两臂各 9/9 PASS**，无 ENV/timeout，`fatal=null`；18 个 fixture 全部精确关闭、`forcedExactPid=0`；无残留探针进程/临时目录；用户 `dsh web` 进程全程未操作。详细 usage 见 `%TEMP%/cu-compare-l2-rerun-2026-12-17.json`（不入库）。
- 官方臂 3 个任务共 9 次运行合计 **72 次 auto-consent（8 次/轮）**，由临时 consent 插件自动批准，仅用于对齐能力；插件 **0** 次。rc.3 官方臂每个 run 在调用 `cua` 工具前有 **1 次 `skill` 工具调用**（9 次运行合计 9 次），其余为 `cua_run_code`（合计 79 次）；插件 50 次工具调用为 `screen_observe` 28 + `computer_do` 22。

| 任务 | 官方 CUA（3 轮中位） | 本插件（3 轮中位） | 插件收益（中位） |
|---|---|---|---|
| form（改 Input → Submit → `SUBMITTED:L2-FORM-7K2`） | 3/3 PASS；71.8s / 11 steps / 10 calls；8 consent/轮 | **3/3 PASS；27.2s / 6 steps / 5 calls；0 consent** | wall −62.1%，steps −45.5%，calls −50.0% |
| scroll（滚动找 `CUA-ITEM-27` 并点击） | 3/3 PASS；98.9s / 13 steps / 12 calls；8 consent/轮 | **3/3 PASS；49.0s / 10 steps / 9 calls；0 consent** | wall −50.5%，steps −23.1%，calls −25.0% |
| visual（点击画板红方块） | 3/3 PASS；59.5s / 9 steps / 8 calls；8 consent/轮 | **3/3 PASS；23.1s / 4 steps / 3 calls；0 consent** | wall −61.2%，steps −55.6%，calls −62.5% |

- Oracle 终态：form 两臂均 `submits=1`、`text=L2-FORM-7K2`、`status=SUBMITTED:L2-FORM-7K2`；scroll 两臂均 `selected=CUA-ITEM-27`、`status=SELECTED:CUA-ITEM-27`（官方 scrollOffset=624；插件三轮 672/666.5/648）；visual 两臂均 `singleHit=true,targetHits=1,targetMisses=0,status=TARGET-HIT`。
- 工具错误：官方仅 form r2 出现 1 次（`toolErrors` per-run 为 `[0,1,0]`，其余任务全 0，模型自行恢复）；插件全部任务 0 次。
- 非缓存输入 token 中位：官方 form 14,161 / scroll 25,183 / visual 16,762；插件 form 12,887 / scroll 18,888 / visual 12,295。

### 3.1 复杂综合任务扩展（2026-12-17）

- 范围与运行：在默认 `form` / `scroll` / `visual` 之外新增 `workflow`、`formflow`、`dualwin` 三个自建 WPF 综合任务，沿用同一路由（`opencode-go/deepseek-v4.1-flash`）、临时宿主与 `--rounds 3 --timeout-min 8` 规则。命令：`node evals/probe-cu-compare-model.mjs --tasks workflow,formflow,dualwin --arms official,plugin --rounds 3 --timeout-min 8`；报告 `%TEMP%/cu-compare-l2-complex-2026-12-17.json`（不入库）。插件运行时基线为提交 `4b87562`；夹具/探针扩展与文档已随 `c04e50f` 提交推送（插件运行时未改）。
- 结果：**两臂各 9/9 PASS**（每任务 3/3），0 FAIL/ENV/timeout，`fatal=null`；24 个 fixture 全部精确关闭、`forcedExactPid=0`；无残留 fixture 窗口、探针进程或临时目录，用户 `dsh web` 与 helper 未操作。

| 任务 | 内容（按提示顺序） | Oracle 终态（两臂均 3/3 通过） | 官方 CUA（3 轮中位） | 本插件（3 轮中位） | 插件收益（中位） |
|---|---|---|---|---|---|
| `workflow` | WPF 夹具：Input → `CUA-FLOW-7K2` → Submit → 滚动选 `CUA-ITEM-27` → ClickMe → 点击红块 | `submits=1`、`clicks=1`、`selected=CUA-ITEM-27`、`targetHits=1`、`targetMisses=0`、`status=TARGET-HIT` | 242.1s / 20 steps / 19 calls | **105.2s / 19 steps / 18 calls** | wall −56.5%，steps −5.0%，calls −5.3% |
| `formflow` | 新 `form` WPF 夹具：`NameField`=`Alice-7K2`、`CodeField`=`CUA-42`、勾选 `Agree` → Submit | `name=Alice-7K2`、`code=CUA-42`、`agreed=true`、`submits=1`、`status` 为 <code>APPROVED:Alice-7K2&#124;CUA-42</code> | 139.9s / 15 steps / 14 calls | **46.0s / 11 steps / 10 calls** | wall −67.1%，steps −26.7%，calls −28.6% |
| `dualwin` | 双 WPF 窗口：A 改 `CUA-DUAL-7K2` 并 Submit；B 改 `DONE:CUA-DUAL-7K2` 并 Submit | 两窗口 `submits=1`；A `SUBMITTED:CUA-DUAL-7K2`，B `SUBMITTED:DONE:CUA-DUAL-7K2` | 69.8s / 12 steps / 11 calls | **55.5s / 12 steps / 11 calls** | wall −20.5%，steps/calls 持平 |

> `dualwin` 官方 r1 为长尾（246.74s / 24 steps / 23 calls，含 1 次工具错误并恢复），r2/r3 为 69.82s / 12 steps 与 64.35s / 10 steps；插件三轮 55.1–55.8s / 12–13 steps / 11–12 calls，因此该任务中位 wall 差（−20.5%）小于总 wall 差。

**复杂综合任务合计（官方 / 插件）：**

| 指标 | 官方 CUA | 本插件 | 插件相对官方 |
|---|---:|---:|---:|
| 总 wall（单次中位） | 1,410.6s（150.9s） | **616.4s（55.5s）** | **−56.3%**（中位 −63.2%） |
| 总 token（单次中位） | 4,333,116（435,458） | **1,786,522（157,618）** | **−58.8%**（中位 −63.8%） |
| 非缓存输入 / cacheRead / 输出 token | 354,457 / 3,922,432 / 56,227 | **150,180 / 1,618,560 / 17,782** | −57.6% / −58.7% / −68.4% |
| 缓存命中率 | 91.71% | 91.51% | −0.2pp |
| steps 合计（中位） | 153（17） | **122（12）** | **−20.3%** |
| 工具调用合计（中位） | 144（16） | **113（11）** | **−21.5%** |
| 工具调用构成 | 135 `cua_run_code` + 9 `skill` | 58 `screen_observe` + 55 `computer_do` | — |
| 工具错误 / auto-consent | 1 / 81（9 次/轮） | 1 / **0** | 均 `dualwin` 自行恢复 / −100% |

- 说明：本节与 §4 默认三任务分开统计，不并入 §4 汇总；官方 `operationCount=603`（平均约 4.47 操作/`cua_run_code`）。任务仍为自建 WPF 夹具（`dualwin` 为同屏两窗口，部分重叠），不覆盖 Office/浏览器/真实多应用任务；n=3 单机脏桌面仅方向性；路由仍是 `opencode-go/deepseek-v4.1-flash` 回退路由，不代表官方 DeepSeek API 主路由结论。详细记录与边界见 [EVIDENCE §67](EVIDENCE.md)。

## 4. 总体统计（成功率 / Token / 时间 / 事件次数）

> 口径：本节只汇总 2026-12-17 最新一轮的 L1（17 用例 × 双臂 × 3 轮）与 L2 默认三任务（3 任务 × 双臂 × 3 轮 = 18 次运行）数据；§3.1 复杂综合任务单独汇总，不并入本节；成功率按独立 oracle / fixture 终态判定，不采信模型自述；ENV/timeout/SKIP 不计入 PASS。Token 取自 provider usage（`inputTokens` 为非缓存输入、`cacheReadTokens` 为缓存读取、`outputTokens` 为输出，`totalTokens` 含缓存读取；本轮 `cacheWriteTokens=0`、`reasoningTokens=0`）。

### 4.1 成功率分析

| 层 | 官方 CUA | 本插件 | 说明 |
|---|---|---|---|
| L1 用例（17） | **15/17 = 88.2%** | **17/17 = 100%** | 官方失败 2 项：`background_click`（官方已知的 WPF 后台鼠标限制）、`show_activate`（窗口前台环境）；插件全部通过 |
| L1 执行轮次（51/臂） | **45/51 = 88.2%** | **51/51 = 100%** | 同一失败项各 3 轮 |
| L2 任务运行（9/臂） | **9/9 = 100%** | **9/9 = 100%** | 两臂均无 FAIL/ENV/timeout；oracle 终态均正确 |
| 合计（L1 轮次 + L2 运行，60/臂） | **54/60 = 90.0%** | **60/60 = 100%** | 粗略合并，仅用于总览；L1 为确定性用例、L2 为模型任务 |
| 独立默认路径 perf（仅插件） | — | **72/72 = 100%** | `probe-plugin-perf` default/ablation ×3 轮（EVIDENCE §64）；`cleanupFailures=0` |

- L2 工具错误：官方仅 1 次（form r2），本插件 **0** 次；官方 L1/L2 的 auto-consent 均由临时探针自动批准（L2 共 72 次、8 次/轮），不代表真实交互体验。
- L2 功能正确性之外，本轮两臂的副作用计数均精确一次：form `submits=1`（两臂全部运行）、visual `targetHits=1,targetMisses=0,singleHit=true`（两臂全部运行）、scroll 均到达 `SELECTED:CUA-ITEM-27`。

### 4.2 Token 消耗分析

| 指标（L2，双臂各 9 次运行合计） | 官方 CUA | 本插件 | 插件相对官方 |
|---|---:|---:|---:|
| 非缓存输入 token | 178,157 | **123,562** | **−30.6%** |
| 缓存读取 token（cacheRead） | 1,798,400 | **554,496** | **−69.2%** |
| 输出 token | 23,236 | **6,121** | **−73.7%** |
| **总 token** | **1,999,793** | **684,179** | **−65.8%** |
| 单次运行总 token（中位） | 192,198 | **62,224** | −67.6% |
| 单次运行输出 token（中位） | 2,124 | **679** | −68.0% |
| 缓存命中率 `cacheRead/(cacheRead+非缓存输入)` | 91.0% | 81.8% | −9.2pp |

| 任务（总 token 中位） | 官方 CUA | 本插件 | 插件相对官方 |
|---|---:|---:|---:|
| form | 205,444 | **62,224** | −69.7% |
| scroll | 313,117 | **133,275** | −57.4% |
| visual | 175,018 | **41,359** | −76.4% |

- L1 无模型参与，**token 消耗为 0**；Token 差异只体现在 L2。
- 插件缓存命中率低于官方 9.2pp，但步数/调用数更少、输出更短，总 token 仍下降约 2/3；token 收益主要来自更少的模型循环次数与工具调用次数，而不是单步 prompt 更短。
- 官方 `cua_run_code` 把多次桌面操作打包在单次工具调用内，单步上下文更长；插件以更细粒度工具调用完成同样任务，最终总输入/输出 token 更低。rc.3 官方臂另有每轮 1 次内置 `computer-use` skill 读取调用，已计入官方 steps/calls。

### 4.3 时间分析

| 指标 | 官方 CUA | 本插件 | 插件相对官方 |
|---|---:|---:|---:|
| L2 9 次运行总 wall | 701.4s | **295.9s** | **−57.8%** |
| L2 单次运行 wall（均值） | 77.9s | **32.9s** | −57.8% |
| L2 单次运行 wall（中位） | 65.7s | **27.8s** | −57.7% |
| L2 form 中位 wall | 71.8s | **27.2s** | −62.1% |
| L2 scroll 中位 wall | 98.9s | **49.0s** | −50.5% |
| L2 visual 中位 wall | 59.5s | **23.1s** | −61.2% |
| L1 各用例中位耗时之和 | 14,345.5ms | 41,284.3ms | 插件约 2.9× |
| L1 用例中位耗时（17 个用例的中位） | 844.6ms | 2,006.2ms | 插件约 2.4× |

- L2 时间收益来自更少的步骤与工具调用：本轮插件所有 3 个任务的中位 wall 均下降 50.5%–62.1%。
- L1 单次操作延迟仍以官方更低（官方持久 helper + named pipe 结构；插件经 MCP 持久 transport 已较早期收窄）：17 个用例中仅 `capabilities`（0.4ms vs 79.2ms）与 `error_semantics`（0.5ms vs 781.2ms）插件更快，其余 15 个驱动路径官方更快；插件最慢用例为 `discovery` 7023.4ms、`element_actions` 6041.3ms、`background_text` 3634.6ms、`coordinate_click` 3496.6ms。
- 插件默认路径的最新独立性能数据见 §5；L1 单操作耗时与 L2 端到端 wall 不是同一口径，但两者共同说明：**在真实模型任务中，更少的模型步数/工具调用抵消了单次操作延迟差距**。

### 4.4 事件次数分析

**L2 模型/工具事件（双臂各 9 次运行合计）：**

| 事件 | 官方 CUA | 本插件 | 插件相对官方 |
|---|---:|---:|---:|
| 模型 steps 合计 | 97（均值 10.8，中位 10，范围 8–17） | **59（均值 6.6，中位 6，范围 4–11）** | **−39.2%**（中位 −40.0%） |
| 工具调用合计 | 88（均值 9.8，中位 9；79 次 `cua_run_code` + 9 次 `skill`） | **50（均值 5.6，中位 5；`screen_observe` 28 + `computer_do` 22）** | **−43.2%**（中位 −44.4%） |
| 工具错误合计 | 1（form r2） | **0** | −100% |
| auto-consent 合计 | 72（8/轮） | **0** | −100% |
| 官方内部操作计数（`operationCount`） | 429（平均约 5.43 操作/`cua_run_code`） | 未按同口径插桩 | — |
| 副作用精确一次（oracle） | form `submits=1`；visual `targetHits=1`；scroll 命中 | 同左 | 两臂均无重复副作用 |

- `steps` 与工具调用之差（两臂各 9）对应无工具调用的步骤；官方一个 `cua_run_code` 调用内部可执行多个桌面操作（平均约 5.43 个），因此“工具调用数”不能直接等同于实际桌面动作数，插件的 50 次调用为更细粒度的直接操作。
- 官方 72 次 consent 全部是应用访问授权（临时探针自动批准）；本插件 0 次，模型无需经历授权往返。

**L1 确定性与清理事件（最新一轮）：**

| 事件 | 数值 |
|---|---:|
| L1 执行轮次（17 用例 × 2 臂 × 3 轮） | 102（51/臂） |
| L1 fixture 清理记录（WPF/WinForms，含关闭窗口子用例） | 114，全部精确关闭；`forcedExactPid=0` |
| L1 剪贴板恢复 | 6/6 |
| L1 官方失败轮次 | 6（`background_click` 3 + `show_activate` 3） |
| L2 fixture 窗口 | 18，全部精确关闭；`forcedExactPid=0` |

### 4.5 统计结论

- **成功率**：最新一轮插件在 L1 与 L2 全部通过（60/60 执行轮次）；官方 L1 受 WPF 后台点击已知限制与窗口前台环境各丢 3 轮，合计 54/60（90.0%），L2 两臂均 9/9。
- **Token**：插件 L2 总 token 684,179 vs 官方 1,999,793（**−65.8%**），输出 token −73.7%，非缓存输入 −30.6%；L1 无模型 token。
- **时间**：插件 L2 总 wall 295.9s vs 701.4s（**−57.8%**）；但 L1 单次操作延迟仍高于官方（各用例中位耗时之和约 2.9×），两种口径不可混用。
- **事件次数**：插件 steps −39.2%、工具调用 −43.2%、工具错误 1→0、auto-consent 72→0；L1 清理记录 114 条 + L2 18 个 fixture 全部精确关闭，无重复提交副作用。
- **复杂综合任务扩展（§3.1，独立口径）**：两臂各 9/9 PASS；插件总 wall 616.4s vs 官方 1,410.6s（−56.3%）、总 token 1,786,522 vs 4,333,116（−58.8%）、steps 122 vs 153、工具调用 113 vs 144；`dualwin` 中位差距最小（wall −20.5%，steps/calls 持平）。
- 以上为单机、脏桌面、n=3 的方向性结果；不构成对其他机器/驱动版本/模型路由的承诺，完整边界见 §6。

## 5. 插件默认路径性能（C28 后最新复跑）

`node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3`（2026-12-16 C28 P0/P1/P2 后复跑，[EVIDENCE §64](EVIDENCE.md)）：**72/72 PASS**（cleanupFailures=0、clipboardRestoreFailures=0；0 FAIL；报告 `%TEMP%/c28-perf-final2.json`，不入库）。默认配置指 `lib/config.js` 默认值（`passwordScan:auto`、`actionGuard:on`、`observeDedup:summary`、`maxElements:120`、`ptcBridge:off`）；`default-ptc` 仅额外打开 `ptcBridge`；`ablation` 为原对比探针的消融配置（`passwordScan/actionGuard/observeDedup:off`、`maxElements:300`、`ptcBridge:on`）。live dirty desktop 存在其他用户进程负载波动，n=3 方向性数据；结构性调用变化（PTC 显式 windowId+快照直通跳过重复 list_apps/list_windows；auto/background 后台点击不再发装饰 move_cursor；driverAccess 进程级缓存/观察并行/密码 sidecar ready 预热）见 EVIDENCE §64。

| 配置/用例 | 3 轮中位（ms） |
|---|---:|
| default `ax_full` | 1021.5 |
| default `ax_repeat` | 1889.3 |
| default `native_screenshot` | 1192.6 |
| default `element_actions` | 3162 |
| default `background_click` | 1154.2 |
| default `background_text` | 2998.6 |
| default `coordinate_click` | 1038.9 |
| default-ptc `ptc_getState` | 2552.2 |
| default-ptc `ptc_click` | 2668.8 |
| default-ptc `ptc_typeText` | 3654.3 |
| default-ptc `ptc_selectText` | 7139.7 |
| default-ptc `ptc_paste` | 2691.5 |

- ablation 同轮 72/72 PASS：`ax_full` 645.2ms、`ax_repeat` 1297.8ms、`native_screenshot` 738.1ms、`element_actions` 2208.4ms、`background_click` 605.5ms、`background_text` 2417.7ms、`coordinate_click` 1375.6ms、`ptc_getState` 4634.3ms、`ptc_click` 1858.4ms、`ptc_typeText` 1941.6ms、`ptc_selectText` 5549.2ms、`ptc_paste` 2082.1ms。
- 以上为单机、脏桌面、n=3 的方向性数据，不构成对其他机器/驱动版本的承诺；全部 fixture 仅按精确 HWND/PID/UIA 关闭，cleanupFailures=0。

## 6. 边界与未计入 pass 项

- 本轮 L1/L2 只覆盖自建 WPF/WinForms fixture；不比较 Web 权限卡/预览/动画 UI，也不覆盖多显示器/跨 IL/远程桌面。
- 单机脏桌面、n=3 仅作方向性；官方 `background_click` WPF 失败对应官方 [Windows 后端已知限制](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/computer-use/cua-windows/README.zh.md#known-limitations-and-deferred-work)（mouse-in-pointer UI 框架的后台鼠标限制）；官方 `show_activate` 失败与桌面其他前台窗口（fixture 前台检查为 HWND 68816，非 fixture；用户 `dsh web` 及其 helper 在运行）相关，不写成插件差异，也不覆盖历史干净环境记录。
- 本轮只重跑 L1/简单 L2 对比测试，并新增复杂综合任务扩展（`workflow`/`formflow`/`dualwin`，见 §3.1）；未重跑离线测试、`verify-runtime`、`live-action`、`probe-safety-runtime`、eval oracle 或 perf（相关最新基线见 [EVIDENCE §63](EVIDENCE.md)/§64；§5 仍为 2026-12-16 C28 后数据）。插件运行时无改动；复杂任务的 `evals/` 夹具/探针扩展已随 `c04e50f` 提交推送。报告在 `%TEMP%`，未入库。
- 插件运行时基线为提交 `4b87562`（0.8.0 + rc.3 兼容 + A22 `selectText` 策略/密码硬化 + C28 延迟优化），不再是 A22 前或 C28 前数据；复杂任务夹具/探针扩展为在此基础上随 `c04e50f` 提交推送的 `evals/` 修改。L1/L2 默认配置路径不直接触发 A22 的显式策略/密码目标。
- 复杂综合任务扩展（§3.1）仍为自建 WPF 夹具（`dualwin` 为同屏两个 WPF 窗口），不覆盖 Office/浏览器/真实多应用任务；其 n=3 单机脏桌面结果仅方向性，且未改动插件运行时。2026-12-15 rc.2 二次复跑详细表（含 L1/L2 逐项数据）见 [EVIDENCE 附录 B](EVIDENCE.md)；首轮、P1–P5 修复复验与优化前后性能见 [EVIDENCE 附录 A](EVIDENCE.md)；最新记录见 [EVIDENCE §66](EVIDENCE.md) 与 [EVIDENCE §67](EVIDENCE.md)。所有报告在 `%TEMP%`，未入库；所有 fixture 仅按精确 HWND/PID 清理，未按进程名杀进程。
