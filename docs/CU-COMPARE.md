# CU-COMPARE — 官方 Computer Use（dsh 0.3.0-rc.2）与本插件实测对比

> 目的：在同一台 Windows 主机、同一组自建 WPF/WinForms fixture、同一真实模型路由与独立 oracle 下，
> 对 dsh 内置官方 Computer Use 与本插件（`dsh-win-computer-use`）做可复现的实际对比。
> 读者：维护者、评测者、关注官方 CU 对齐的人。
> 状态：研究/实测记录（最后核对 2026-12-15；**本文只保留最新一轮二次复跑数据**；首轮、P1–P5 修复复验与优化前后性能等历史记录迁至 [EVIDENCE](EVIDENCE.md) 附录 A，不在本文重复）。
> 数据时点：2026-12-15 二次复跑（[EVIDENCE §59](EVIDENCE.md)）；报告在 `%TEMP%`：`cu-compare-l1-rerun.json`、`cu-compare-l2-rerun.json`、`cu-plugin-perf-rerun.json`。数据采集早于 A22 安全修复（`00971d5`）；A22 只影响显式策略/密码目标，默认配置下本对比路径未变，但 A22 后未重跑。
> 环境：Windows 11 x64（10.0.26200），Node v24.22.3，dsh 0.3.0-rc.2，cua-driver 0.52.13（modern），
> 未提权、脏桌面（仅自建 fixture 窗口；桌面存在用户 `无标题 - Notepad`，全程未关闭/未操作）。探针：
> [probe-cu-compare.mjs](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/probe-cu-compare.mjs)、
> [probe-cu-compare-model.mjs](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/probe-cu-compare-model.mjs)、
> [cu-compare-fixture.mjs](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/lib/cu-compare-fixture.mjs)。

## 1. 测试臂与隔离

### L1：无模型、确定性操作矩阵

| 臂 | 实际接口与配置 |
|---|---|
| 官方 CUA | 临时 `DSH_HOME` 启动 `dsh --profile cua-mcp --patch <tmp-overlay>`（stdio MCP），探针调用 `cua_get_api_reference` / `cua_run_code`，走真实 `dsh-cua` + `dsh-cua-windows` helper（WGC 截图 + UIA + PostMessage/SendInput）与私有 PTC 运行时。`DSH_CUA_CONSENT=allow`、临时 `DSH_CUA_WORKSPACE`；overlay 设置 `blockSystemInput:false`、`requireSystemInputApproval:false`，helper 目录复制到临时目录并用 `helperPath` 指向，避免 helper 日志写回全局 npm 包。 |
| 本插件 | 对比时点工作树（后提交为 `2de2ac9`）`index.js` 进程内加载，真实 `cua-driver 0.52.13`；按 `probe-ptc-live.mjs` 方式直接执行 `computer_cua` 与原生工具，配置 `ptcBridge:on`、`surfaceMode:dispatcher`、`ttlMs:60000`、`maxElements:300`、`deliveryMode:auto`、`passwordScan:off`、`actionGuard:off`、`observeDedup:off`、`inputGapMs:0`。`inputGap` 用例另用 `inputGapMs:5000` 副本；官方 `inputGap` 用例用 `quietForMs:5000/maxWaitMs:1000` overlay。 |

- 共享 WPF fixture：`Input`、`Submit`、`ClickMe`、`Minimize`、`Status`、`ScrollArea`（30 个 `CUA-ITEM-xx` 项）、`Board`（红方块 + 鼠标事件）；WinForms fixture：`Input`、`Submit`、`ClickMe`、`Minimize`、`Status`、`Board`（`ShowWithoutActivation`）。唯一标题、状态 JSON 独立 oracle、记录精确 HWND/PID/启动时间。
- 每个用例每轮双臂交替顺序（奇数轮 official→plugin，偶数轮 plugin→official）；每臂一个全新 fixture；只按精确 HWND 关闭，不按进程名杀进程。
- L1 每项 3 轮。计时口径：官方含 MCP stdio + `cua_run_code` 程序往返，插件含进程内工具包装 + 真实驱动调用；**不是纯算法基准**，用于比较各自工具路径的实际操作耗时。

### L2：同宿主、同模型真实端到端

- 两臂均为临时 `DSH_HOME` + `dsh-base` + `dsh-headless` profile，同一真实模型路由 `opencode-go/deepseek-v4.1-flash`（`opencode go 6649` 规则；key 只进子进程 env，不打印/不落盘/不入库；模型声明 `input:[text,image]`），`--permission-mode read-only --approval-policy never --json`，单次超时 6 分钟。
- 官方臂 overlay 插入 `@deepseek-ai/dsh-computer-use` 与 `@deepseek-ai/dsh-cua-windows`（`agentPreset:ptc`、`blockSystemInput:false`、`requireSystemInputApproval:false`、`helperPath` 指向临时副本），并安装临时 `probe-cua-consent` 插件作为 `user-questions/request` 的 `prepend` 应答器，自动批准 `cua-app-access`；headless Agent 因此获得直接 `cua_run_code`。不启用 Web 权限卡/预览 UI。
- 插件臂只插入 `dsh-win-computer-use` 行：`surfaceMode:dispatcher`、`ttlMs:60000`、`maxElements:300`、`passwordScan:off`、`deliveryMode:auto`、`inputGapMs:0`、`visionProvider:opencode-go`、`visionModel:deepseek-v4.1-flash`（与官方同模型路由，避免视觉模式误用未配置 provider）。
- 同一 neutral 提示词、同一 fixture oracle、3 个任务 × 2 臂 × 3 轮 = 18 次运行；逐任务逐轮交替臂顺序，同一时间仅一臂运行。提示词不指定产品工具名，只描述目标窗口与任务；禁止命令行/文件绕过、禁止向用户提问、只操作标题精确匹配的窗口。

## 2. 最新 L1 确定性操作矩阵结果（17 用例 × 双臂 × 3 轮）

| 用例 | 官方 CUA | 本插件 | 关键观察 |
|---|---|---|---|
| 能力清单 | PASS 3/3（中位 76.3ms；首轮 4342.6ms） | PASS 3/3（中位 0.3ms；首轮 733.9ms） | 官方 25 方法（含 `toggleMouse`/`sendKeyEvent`）；插件 23 方法（缺二者）。两者 `systemInput:true`、`coordinateSpace:"screenshot-pixels"`、`keyboard:["window"]`；插件 `platform:"win32"`、`systemInputMode:"foreground"`、driver `modern`（`pointerCapture:true`、`moveCursorScreen:true`）。 |
| 应用/窗口发现与身份 | PASS 3/3（906.1ms） | PASS 3/3（3458.5ms） | 官方 appCount=12、app id 为 exe 路径且无 pid、windowId 字符串；插件 appCount=16、`pid:<pid>` handle、windowId 数字且 `matchesByHwnd:true`；插件 stepMs：`listApps` 1507、`getApp` 1152.1、`listWindows` 1113.2。 |
| AX 全量读取 | PASS 3/3（828.2ms） | PASS 3/3（1456.4ms） | 均找到 `Input/Submit/Status/ClickMe/CUA-ITEM-01`；官方 87 nodes / 8765 bytes；插件 51 elements / 2856 bytes。 |
| AX 差分读取 | PASS 3/3（932ms） | PASS 3/3（1658.9ms） | 修改 Input 为 `DIFF-1`：官方 `hasNewValue=true,hasDiffHeading=true`；插件 `setValue` 429.3ms，`changes.changed=true`（`[5] 输入框 “SEED” → “DIFF-1”`）且树含新值。 |
| 窗口截图 | PASS 3/3（579.9ms） | PASS 3/3（1292.1ms） | 官方 942×801 PNG / 23054 bytes；插件 940×799 PNG / 39519 bytes（bounds 942×801）、attachment 存在。 |
| 元素 setValue + invoke | PASS 3/3（1761.4ms） | PASS 3/3（5173.3ms） | 两者均 `submits=1`、终态 `SUBMITTED:ELEM-1`；插件 invoke 回执 `delivery:"background"`、`effect:"unverifiable"`，未重复执行。 |
| 后台文本/按键 | PASS 3/3（966.5ms） | PASS 3/3（4989.9ms） | WPF 与 WinForms 均观察到文本 `BG-OK` 与 `keyEvents=1,lastKey=A`；插件 `keyReceiptOk=true`、前台 HWND 前后不变。 |
| 后台点击 | FAIL 0/3（691ms） | PASS 3/3（2417.7ms） | 官方 WPF `clicks=0`（已知 PostMessage 鼠标限制），WinForms 子项通过；插件 WPF/WinForms 均 `clicks=1`。 |
| 系统输入（前台点击） | PASS 3/3（758.6ms） | PASS 3/3（2477.8ms） | 两者均激活窗口并以前台/系统输入点击 `ClickMe` 一次；foreground HWND 前后一致（恢复原前台）。 |
| 输入空隙 `USER_ACTIVE` | PASS 3/3（1044.7ms） | PASS 3/3（2054.7ms） | 立即点击均被拒绝 `clicks=0`（官方 rejectMs 1050、插件 2014.2）；静默后均成功 `clicks=1`（官方 acceptMs 68.5、插件 176）。 |
| 相对/截图像素坐标点击 | PASS 3/3（1677ms） | PASS 3/3（6896.1ms） | 相对与截图坐标均命中 `ClickMe`；官方 px 311,139（942×801），插件 px 310,139（940×799）。 |
| 滚动 | PASS 3/3（1103.8ms） | PASS 3/3（5394.2ms） | 均实际滚动；官方 scrollOffset=48；插件 UIA ScrollPattern `moved:true,attempted:10,scrolled:10`，offset 0→160（percent 0→23.81）。 |
| 拖拽 | PASS 3/3（1708.3ms） | PASS 3/3（4767.7ms） | 相对坐标拖拽均 `dragCompleted=true`（官方 33 moves / 插件 40 moves）。 |
| `selectText` | PASS 3/3（56.5ms） | PASS 3/3（263.7ms；首轮 1704.5ms） | 均选中 `BETA`（selectionStart=6, selectionLength=4）；插件持久 UIA sidecar 首轮冷启动后中位 263.7ms。 |
| `paste` | PASS 3/3（1418.4ms） | PASS 3/3（4070.2ms） | 均写入 `SEEDPASTE-OK`；插件 `clipboardOverwritten:true`；6 次运行后剪贴板 6/6 恢复。 |
| `show`/`activate` | **FAIL 0/3**（247.9ms） | PASS 3/3（2175.5ms） | 官方 `show` 恢复原位但 `activate` 均返回 `FOREGROUND_DENIED`（fixture 未到前台，前台停在用户 Notepad HWND 35395202）；插件 `show` 2400.3ms + `activate` 1097.9ms，fixture 到前台。 |
| 失败/错误语义 | PASS 3/3（980.9ms） | PASS 3/3（0.6ms） | 非法元素/未知方法/非法参数/关闭窗口：两者均结构化拒绝且 fixture 状态不变；插件 `STALE_SNAPSHOT`/`INVALID_ARGUMENT`/`APP_NOT_FOUND`，官方 `INVALID_ELEMENT`/`WINDOW_CHANGED`。 |

L1 汇总：**本插件 17/17 PASS；官方 15/17 PASS**。官方两处失败分别为 `background_click` 的 WPF 子项（官方已知 PostMessage 鼠标限制）与 `show_activate`（受桌面前台被用户 Notepad 占用影响，是环境方差；插件对应项 3/3 PASS）。**108 个 fixture 窗口全部精确关闭**（`forcedExactPid=0`）、剪贴板 **6/6** 恢复、残留 helper/MCP 进程检查干净。

**L1 性能口径阅读**：官方经 MCP stdio + REPL 往返，插件经进程内包装 + 真实 `cua-driver 0.52.13`（MCP 持久 transport）；不是纯算法基准。最新一轮中单次延迟官方仍低于插件（如 AX 828ms vs 1456ms、截图 580ms vs 1292ms、`selectText` 56.5ms vs 263.7ms、坐标点击 1677ms vs 6896ms），差距较早期轮次已明显收窄；插件默认路径的最新独立性能数据见 §4。

## 3. 最新 L2 同模型端到端结果（3 任务 × 双臂 × 3 轮）

- 合计 **两臂各 9/9 PASS**，无 ENV/timeout；18 个 fixture 全部精确关闭、`forcedExactPid=0`、`fatal=null`。
- 模型消耗方向：插件 steps/calls 更低、非缓存输入更少；详细 usage 见 `%TEMP%/cu-compare-l2-rerun.json`（不入库）。

| 任务 | 官方 CUA（3 轮中位） | 本插件（3 轮中位） | 插件收益（中位） |
|---|---|---|---|
| form（改 Input → Submit → `SUBMITTED:L2-FORM-7K2`） | 3/3 PASS；95.6s / 10 steps / 9 calls；13 consent/轮 | **3/3 PASS；35.9s / 6 steps / 5 calls；0 consent** | wall −62%，steps −40% |
| scroll（滚动找 `CUA-ITEM-27` 并点击） | 3/3 PASS；155.3s / 15 steps / 14 calls；13 consent/轮 | **3/3 PASS；54.7s / 8 steps / 7 calls；0 consent** | wall −65%，steps −47% |
| visual（点击画板红方块） | 3/3 PASS；91.2s / 9 steps / 8 calls；13 consent/轮 | **3/3 PASS；31.7s / 4 steps / 3 calls；0 consent** | wall −65%，steps −56% |

- Oracle 终态：form 两臂均 `submits=1`、`text=L2-FORM-7K2`、`status=SUBMITTED:L2-FORM-7K2`；scroll 两臂均 `selected=CUA-ITEM-27`、`status=SELECTED:CUA-ITEM-27`（官方 scrollOffset=624，插件 672）；visual 两臂均 `singleHit=true,targetHits=1,targetMisses=0,status=TARGET-HIT`。
- 工具错误：官方 form 三轮 `[1,1,0]`（中位 1 次，模型自恢复），scroll/visual 0；插件全部任务 0 次。
- 非缓存输入 token 中位：官方 form 19,900 / scroll 27,162 / visual 20,645；插件 form 12,841 / scroll 16,202 / visual 5,439。
- 官方每轮 13 次 auto-consent（由临时 consent 插件自动批准，仅用于对齐能力）；插件 0 次。

## 4. 插件默认路径性能（最新复跑）

`node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3`（2026-12-15，[EVIDENCE §59](EVIDENCE.md)）：**72/72 PASS**，`cleanupFailures=0`、剪贴板恢复失败 0、72 个 fixture 全部精确关闭、`forcedExactPid=0`。默认配置指 `lib/config.js` 默认值（`passwordScan:auto`、`actionGuard:on`、`observeDedup:summary`、`maxElements:120`、`ptcBridge:off`）；`default-ptc` 仅额外打开 `ptcBridge`；`ablation` 为原对比探针的消融配置（`passwordScan/actionGuard/observeDedup:off`、`maxElements:300`、`ptcBridge:on`）。

| 配置/用例 | 3 轮中位（ms） |
|---|---:|
| default `ax_full` | 741.9 |
| default `ax_repeat`（同窗口两次） | 1288.4 |
| default `native_screenshot` | 783 |
| default `element_actions` | 3096 |
| default `background_click` | 1596.4 |
| default `background_text` | 1660.7 |
| default `coordinate_click` | 1548.1 |
| default-ptc `ptc_getState` | 1811.2 |
| default-ptc `ptc_click` | 2052.1 |
| default-ptc `ptc_typeText` | 3414.2 |
| default-ptc `ptc_selectText` | 7616.4 |
| default-ptc `ptc_paste` | 4818.2 |

- ablation 同轮 72/72 PASS：`ax_full` 556.2ms、`element_actions` 2464.4ms、`coordinate_click` 866.2ms、`ptc_selectText` 7046.6ms。
- 以上为单机、脏桌面、n=3 的方向性数据，不构成对其他机器/驱动版本的承诺；报告在 `%TEMP%/cu-plugin-perf-rerun.json`，不入库。

## 5. 边界与未计入 pass 项

- 本轮 L1/L2 只覆盖自建 WPF/WinForms fixture；不比较 Web 权限卡/预览/动画 UI，也不覆盖多显示器/跨 IL/远程桌面。
- 单机脏桌面、n=3 仅作方向性；官方 `background_click` WPF 失败为已知 PostMessage 限制；官方 `show_activate` 失败与用户 Notepad 前台（HWND 35395202）相关，不写成插件差异，也不覆盖历史干净环境记录。
- eval oracle 默认 S4/全量因用户 Notepad 运行被 TabState 备份保护阻塞；`--isolation dirty` 替代跑为 13 PASS + t13 SKIP + 2 ENV + 1 FAIL（t23 cleanup dirty），未计入 pass。详见 [EVIDENCE §59](EVIDENCE.md) 与 [VERIFICATION](../VERIFICATION.md) §1.1。
- 数据采集早于 A22 修复（`00971d5`）；A22 只影响显式策略/密码目标，默认配置下本对比路径未变，但 A22 后未重跑本对比。
- 历史首轮对比、P1–P5 缺陷根因与修复复验、优化前后性能见 [EVIDENCE](EVIDENCE.md) 附录 A（原 `docs/CU-COMPARE.md` §2–§7）；最新一轮完整门禁与清理记录见 [EVIDENCE §59](EVIDENCE.md)。所有报告在 `%TEMP%`，未入库；所有 fixture 仅按精确 HWND/PID 清理，未按进程名杀进程。
