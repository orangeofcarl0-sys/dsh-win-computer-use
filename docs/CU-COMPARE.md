# CU-COMPARE — 官方 Computer Use（dsh 0.4.0-alpha.1 / 0.3.0-rc.3）与本插件实测对比

> 目的：在同一台 Windows 主机、同一组自建 WPF/WinForms fixture、同一真实模型路由与独立 oracle 下，
> 对 dsh 内置官方 Computer Use（DeepSeek Harness 官方实现，引用来源见 §1.1）与本插件（`dsh-win-computer-use`）做可复现的实际对比。
> 读者：维护者、评测者、关注官方 CU 对齐的人。
> 状态：研究/实测记录（最新对比 **2027-01-01 dsh 0.4.0-rc.1 全量 n=1/n=3**，见 §0.6–§0.7 与 [EVIDENCE §136](EVIDENCE.md)；§1–§6 的明细表与历史说明保留 2026-12-17 dsh 0.3.0-rc.3 与 2026-12-24 alpha.1 记录；完整历史见 [EVIDENCE](EVIDENCE.md)）。
> 数据时点：最新一轮为 **2027-01-01 dsh 0.4.0-rc.1 合并后 `main`（`920d3f0`）全量对比**（L1 17 用例、L2 6 任务，n=1 与 n=3；`EVIDENCE §136`；报告 `%TEMP%/cu-compare-l1-full-{2027-01-01,2027-01-01-n3}.json` 与 `%TEMP%/cu-compare-l2-full-{orange-2027-01-01,n3-orange-2027-01-01}.json`，均不入库）。
> 上一轮（历史对照）：2026-12-17 dsh 0.3.0-rc.3 的 L1/L2 与复杂综合任务（[EVIDENCE §66/§67](EVIDENCE.md)）、2026-12-16 C28 后 §5 默认路径性能（[EVIDENCE §64](EVIDENCE.md)）；插件运行时基线为 `4b87562`，复杂任务夹具/探针扩展已随 `c04e50f` 提交。当前工作树（0.9.0 + 0.4 alpha 迁移 + systemInput 改进）未提交/未发布。
> 环境：Windows 11 x64（10.0.26200），Node v24.22.3，dsh **0.4.0-alpha.1**（最新一轮）/ 0.3.0-rc.3（历史表），cua-driver 0.52.13（modern）；L2 真实模型路由 `opencode-go/deepseek-v4.1-flash`（`opencode go 6649` 规则）；未提权、脏桌面（仅自建 fixture 窗口；用户 `dsh web` 进程及其 helper 在运行，全程未关闭/未操作；L1 期间偶发真实桌面输入，导致 `input_gap`/`drag`/`paste` 出现环境 `ENV`，见 §0；官方 `show_activate` 期间前台为 ZCode 窗口）。探针：
> [probe-cu-compare.mjs](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/probe-cu-compare.mjs)、
> [probe-cu-compare-model.mjs](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/probe-cu-compare-model.mjs)、
> [cu-compare-fixture.mjs](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/lib/cu-compare-fixture.mjs)。

## 0. 最新一轮：2026-12-24 dsh 0.4.0-alpha.1 复跑（当前）

> 口径：同一台 Windows 11 主机、同一组 WPF/WinForms fixture、独立 oracle；官方臂走 `dsh --profile cua-mcp`/官方 provider + 临时 consent 插件，插件臂为当前工作树进程内加载 + 真实 `cua-driver 0.52.13`；模型路由与上一轮相同（`opencode-go/deepseek-v4.1-flash`，`opencode go 6649`）。报告只写 `%TEMP%`，不入库；fixture 仅按精确 HWND/PID 关闭，未按进程名杀进程。详细记录见 [EVIDENCE §79](EVIDENCE.md)。

### 0.1 汇总（2026-12-24，alpha.1）

| 维度 | 官方 CUA | 本插件 | 差异 / 说明 |
|---|---|---|---|
| L1 确定性矩阵（17 用例 ×3 轮） | **15/17 用例具备通过能力**（14 例 3/3 PASS；`input_gap` 2/3 PASS + 1 次真实桌面输入 ENV） | **17/17 用例 PASS（51/51 轮）** | 官方 `background_click` WPF 0/3（官方已知 mouse-in-pointer 限制）、`show_activate` 0/3（ZCode 窗口占前台 `FOREGROUND_DENIED`）；插件两项均 3/3。L1 报告：官方 44 PASS + 1 ENV + 6 已知失败（51 轮），详见 §0.2 |
| L2 默认三任务（3 任务 ×3 轮） | **8/9 PASS + 1 ENV**（form r1 6 分钟超时；同任务 10 分钟复查 1/1 PASS 92.5s） | **9/9 PASS** | 官方滚动/视觉 3/3；插件 form/scroll/visual 全部 3/3，无 tool error/ENV |
| L2 端到端时间（仅 PASS 运行） | 合计 1,238.7s；各任务中位：form 243.4s（n=2）、scroll 149.6s、visual 74.1s | **合计 658.7s；中位：form 196.6s、scroll 43.1s、visual 27.7s** | 总 wall **−46.8%**（含官方超时 ENV 的全部 9 次运行为 1,600.4s vs 658.7s，−58.8%）；模型/路由延迟波动大（form 插件 29–202s），仅作方向性 |
| L2 Token（仅 PASS 运行） | 总 2,867,262（非缓存输入 211,856 / cacheRead 2,619,231 / 输出 36,175） | **总 665,359（83,976 / 574,384 / 6,999）** | 总 token **−76.8%**、输出 **−80.7%**、非缓存输入 **−60.4%**、cacheRead **−78.1%**（含 ENV 的全部运行：官方 3,111,934 vs 插件 665,359，−78.6%） |
| L2 steps / 工具调用（仅 PASS 运行） | steps 116（中位 14）；工具调用 108（中位 13；8 `skill` + 100 `cua_run_code`） | **steps 60（中位 6）；工具调用 51（中位 5；`screen_observe` 30 + `computer_do` 21）** | steps **−48.3%**、调用 **−52.8%**；全部 9 次官方运行含 ENV 为 127 steps / 119 calls（9 skill + 110 cua） |
| L2 工具错误 / auto-consent | 2（scroll r1/r3 各 1）/ 113（仅 PASS 运行；每次 12–16，临时 consent 插件自动批准） | **0 / 0** | 官方 ENV 超时 r1 另有 16 consent；插件侧副作用均精确一次（form `submits=1`、visual `targetHits=1`、scroll 选中 `CUA-ITEM-27`） |
| 复杂综合任务（workflow/formflow/dualwin ×3 轮） | **5/9 PASS + 4 FAIL**（workflow 0/3、formflow 3/3、dualwin 2/3） | **8/9 PASS + 1 FAIL**（workflow 2/3、formflow 3/3、dualwin 3/3） | 本轮按 `--timeout-min 8` 复跑；官方 workflow 三次未选中列表项 + dualwin r3 重复 Submit；插件 workflow r1 重复点击 ClickMe；总 wall 1,499.7s→660.1s（−56.0%）、总 token 4,285,588→1,795,728（−58.1%）；24 fixture 全关（§0.4、EVIDENCE §79） |
| 清理 | L1 全量 108 fixture + 目标复跑 18 fixture + L2 默认 18 fixture（+ 复查 1） | 同左 | 全部 `closed=true`、`forcedExactPid=0`；剪贴板 6/6 恢复；无残留探针进程/临时目录（用户 `dsh web` 进程未操作） |

### 0.2 L1 确定性操作矩阵（2026-12-24，dsh 0.4.0-alpha.1）

- 全量运行：`node evals/probe-cu-compare.mjs --cases all --arms official,plugin --rounds 3 --out %TEMP%/cu-compare-l1-alpha-2026-12-24.json`（2026-12-24T12:56:55Z–13:14:25Z，102 轮次，exit 0）。全量中 `input_gap`/`drag`/`paste` 受真实桌面输入干扰各 1 轮（`USER_ACTIVE`/quiet 未达成/粘贴未观测），已在探针加固后单独复跑 `--cases input_gap,drag,paste`（2026-12-24T13:16:38Z–13:20:45Z，报告 `%TEMP%/cu-compare-l1-rerun-cases-alpha.json`）。下表使用：未受影响用例取全量；受影响用例取加固后复跑（`drag`/`paste`）或最新带 ENV 分类的复跑（`input_gap`），并在备注说明。
- 探针加固（2026-12-24）：`waitQuiet` 阈值 1600→2600ms（超时 8s）；`input_gap` 在前置 activate 前等待 5600ms 静默并单独返回 setup ENV；reject 后静默未达 6000ms 或 accept 遇 `USER_ACTIVE` 归为 ENV，不再误记 FAIL。真实桌面输入活跃时仍可能如实产生 ENV（不作为 PASS）。

| 用例 | 官方 CUA（3 轮） | 本插件（3 轮） | 关键观察（alpha.1） |
|---|---|---|---|
| 能力清单 | PASS 3/3（中位 108.6ms；首轮 3194.9ms） | PASS 3/3（中位 0.5ms；首轮 1385.9ms） | 官方 25 方法（含 `toggleMouse`/`sendKeyEvent`）；插件 23 方法；`systemInput:true`、`coordinateSpace:"screenshot-pixels"`、`keyboard:["window"]`；插件 `systemInputMode:"foreground"`、driver `modern` |
| 应用/窗口发现 | PASS 3/3（2097.4ms） | PASS 3/3（4274ms） | 官方 appCount=15、app id 为 exe 路径且无 pid、windowId 字符串；插件 appCount=21、`pid:<pid>` handle、含 bundleId/launchPath、windowId 数字且 `matchesByHwnd:true` |
| AX 全量读取 | PASS 3/3（1535.9ms） | PASS 3/3（1839ms） | 均找到 Input/Submit/Status/ClickMe/CUA-ITEM-01；官方 87 nodes（8740 chars），插件 51 elements（2196 chars） |
| AX 差分读取 | PASS 3/3（1633.9ms） | PASS 3/3（2019.7ms） | 修改 Input 为 `DIFF-1`：官方 `hasNewValue/hasDiffHeading`；插件 `changes.changed`、`treeHasNewValue` |
| 窗口截图 | PASS 3/3（645.6ms） | PASS 3/3（1674.1ms） | 官方 942×801 PNG 23,188B；插件 940×799 PNG 39,164B、attachment 与 screenshot-pixels 坐标空间 |
| 元素 setValue + invoke | PASS 3/3（3338.3ms） | PASS 3/3（6135.5ms） | 两者 `text=ELEM-1, submits=1, status=SUBMITTED:ELEM-1`；插件后台 invoke `effect:"unverifiable"` 不重复执行 |
| 后台文本/按键 | PASS 3/3（1388ms） | PASS 3/3（4175.4ms） | WPF/WinForms 文本 `BG-OK`、KeyDown=1/`lastKey=A`、前台不变 |
| 后台点击 | **FAIL 0/3**（1194ms） | PASS 3/3（2377.5ms） | 官方 WPF 子项 `clicks=0`（`dispatched:true`，官方 mouse-in-pointer WPF 已知限制），WinForms 子项通过；插件双夹具 `clicks=1` |
| 系统输入（前台点击） | PASS 3/3（1247ms） | PASS 3/3（2849.6ms） | 两者均激活并点击 ClickMe 一次（`clicks=1, fixtureForeground:true`） |
| 输入空隙 `USER_ACTIVE` | **2/3 PASS + 1 ENV**（中位 1047ms） | **PASS 3/3**（2058.3ms） | 最新加固复跑：官方 r1 setup 前真实输入活跃→ENV（之前全量 r3 quiet=2579ms 未达）；插件全量 r2 setup-activate 曾因上一臂点击残留输入被拒（环境），加固复跑 3/3；静默后均点击一次 |
| 相对/截图像素坐标点击 | PASS 3/3（2560.9ms） | PASS 3/3（3827.2ms） | 官方 `normalized:true` 相对点击与截图像素点击均命中（942×801；311,139）；插件 `relative:true` 与截图坐标（940×799；310,139）均 `clicks=2` |
| 滚动 | PASS 3/3（2108.9ms） | PASS 3/3（3523.8ms） | 官方 `normalized:true` scrollOffset=48；插件 UIA ScrollPattern `moved:true, attempted:10, scrolled:10`，0→160 |
| 拖拽 | PASS 3/3（2151.5ms） | PASS 3/3（2278.2ms） | 复跑两者均 `dragCompleted=true`；全量官方 r1 曾因真实输入 `USER_ACTIVE` 未执行（环境） |
| `selectText` | PASS 3/3（68.9ms） | PASS 3/3（512.2ms） | 两者选中 `BETA`（start=6,len=4）；插件首轮含 setup 2131ms |
| `paste` | PASS 3/3（2462ms） | PASS 3/3（3210.5ms） | 复跑官方 3/3、插件全量 3/3（复跑插件 r1 因实时输入 idle=15ms ENV）；均写入 `SEEDPASTE-OK`，剪贴板 6/6 恢复 |
| `show`/`activate` | **FAIL 0/3**（445.2ms） | PASS 3/3（2631.2ms） | 官方 show 恢复窗口但 activate 返回 `FOREGROUND_DENIED`（前台 HWND 528824 为 ZCode 窗口）；插件 show+activate 均到 fixture 前台 |
| 失败/错误语义 | PASS 3/3（1474.8ms） | PASS 3/3（0.6ms） | 非法元素/参数/关闭窗口均结构化拒绝且 fixture 不变；官方 `INVALID_ELEMENT`/`WINDOW_CHANGED`，插件 `STALE_SNAPSHOT`/`INVALID_ARGUMENT`/`APP_NOT_FOUND` |

- L1 汇总：官方 **15/17 用例具备通过能力**（14 例 3/3 PASS；`input_gap` 2/3 PASS + 1 ENV；`background_click`、`show_activate` 0/3 失败）；插件 **17/17 用例 PASS、51/51 轮**（跨全量+目标复跑，所有失败/ENV 均为已解释的真实桌面输入干扰）。清理：全量 108 个 `withFixture` 清理记录（114 条含关闭窗口子用例）与复跑 18 条全部 `closed=true forcedExactPid=0`；剪贴板 6/6 恢复；`officialClose`/`officialGapClose` 均 `closed=true exitCode=0`。
- 口径：官方经 MCP stdio/REPL 与 `normalized:true`（alpha 已移除 `relative:true`），插件经进程内包装 + 真实驱动 + `relative:true`（插件自身 schema 不变）；延迟不是纯算法基准。`background_click` 失败对应官方公开 WPF 限制；`show_activate` 失败由脏桌面前台窗口导致，不写成插件差异。

### 0.3 L2 同模型端到端（2026-12-24，默认三任务）

- 命令：`node evals/probe-cu-compare-model.mjs --tasks form,scroll,visual --arms official,plugin --rounds 3 --timeout-min 6 --out %TEMP%/cu-compare-l2-alpha-2026-12-24.json`（2026-12-24T13:21:07Z–13:59:42Z，18 次运行，exit 0；报告 `%TEMP%/cu-compare-l2-alpha-2026-12-24.json`，不入库）。官方 form r1 在 360s 超时（11 steps / 10 `cua_run_code`，模型在 `listApps`/`findApps`/`getApp` 探索中误入 Firefox 窗口并反复搜索目标标题；消息/工具均正常，无 driver/model 报错）；用 `--tasks form --arms official --rounds 1 --round-start 1 --timeout-min 10` 复查 `1/1 PASS`（92.47s，12 steps，11 calls，报告 `%TEMP%/cu-compare-l2-form-r1-retry-alpha.json`）。
- 结果：官方 **8/9 PASS + 1 ENV(timeout)**；插件 **9/9 PASS**，0 FAIL/ENV。18 个 fixture 全部精确关闭（`closed=true forcedExactPid=0`）；临时 host 目录/探针进程清理完成；用户 `dsh web` 及 helper 未操作。

| 任务 | 官方 CUA | 本插件 | 插件收益（仅 PASS 运行中位） |
|---|---|---|---|
| form（改 Input→Submit→`SUBMITTED:L2-FORM-7K2`） | 2/3 PASS +1 ENV；PASS 中位 243.4s / 14.5 steps / 13.5 calls；16 consent/次 | **3/3 PASS；196.6s / 6 steps / 5 calls；0 consent** | wall −19.2%（n 不等，波动大）；steps −58.6%、calls −63.0% |
| scroll（滚动找 `CUA-ITEM-27`） | 3/3 PASS；149.6s / 17 steps / 16 calls；toolErr 2、consent 12/次 | **3/3 PASS；43.1s / 8 steps / 7 calls；0 consent** | wall −71.2%、steps −52.9%、calls −56.3% |
| visual（点击红方块） | 3/3 PASS；74.1s / 8 steps / 7 calls；consent 15/次 | **3/3 PASS；27.7s / 5 steps / 4 calls；0 consent** | wall −62.6%、steps −37.5%、calls −42.9% |

- Token（仅 PASS 运行合计）：官方 2,867,262（非缓存输入 211,856 / cacheRead 2,619,231 / 输出 36,175）；插件 665,359（83,976 / 574,384 / 6,999）。插件总 token −76.8%、输出 −80.7%。全量 9 次（含官方 ENV）：官方 3,111,934 vs 插件 665,359（−78.6%）；官方 steps 127（中位 14）/ calls 119（中位 13，含 9 次 skill）/ toolErr 2 / consent 129；插件 steps 60（中位 6）/ calls 51（中位 5；`screen_observe` 30 + `computer_do` 21）/ toolErr 0 / consent 0。
- Oracle 终态：两臂所有 PASS 运行均精确一次（form `submits=1`、`text=L2-FORM-7K2`、`status=SUBMITTED:L2-FORM-7K2`；scroll `selected=CUA-ITEM-27`、`status=SELECTED:CUA-ITEM-27`、官方 offset 624–672 / 插件 648–672；visual `targetHits=1, targetMisses=0, singleHit=true, status=TARGET-HIT`）。模型路由延迟波动大（form 插件 r1/r2 ~200s、r3 29s；官方 92–362s），n=3 仅方向性。

### 0.4 复杂综合任务（2026-12-24，workflow/formflow/dualwin）

- 命令：`node evals/probe-cu-compare-model.mjs --tasks workflow,formflow,dualwin --arms official,plugin --rounds 3 --timeout-min 8 --out %TEMP%/cu-compare-l2-complex-alpha-2026-12-24.json`（2026-12-24T14:02:05Z–14:39:10Z，18 次运行，exit 0；报告 `%TEMP%/cu-compare-l2-complex-alpha-2026-12-24.json`，不入库）。24 个 fixture 记录（workflow 6 + formflow 6 + dualwin 12）全部 `closed=true forcedExactPid=0`；无残留探针进程/临时目录。
- 结果：官方 **5/9 PASS + 4 FAIL**；插件 **8/9 PASS + 1 FAIL**；两臂均 0 ENV/timeout，`fatal=null`。

| 任务 | 官方 CUA | 本插件 | 说明 |
|---|---|---|---|
| `workflow` | **0/3 PASS**（三次 oracle 均 `selected=""`，其余 `text=CUA-FLOW-7K2`/`submits=1`/`clicks=1`/`targetHits=1`/`targetMisses=0`/`status=TARGET-HIT` 正确） | **2/3 PASS**（r1 `clicks=2` 失败；r2/r3 全部精确一次） | 官方三次均未选中 `CUA-ITEM-27`；插件 r1 调用序列出现重复点击 ClickMe 一次（非内部重复投递）；中位：官方 247.1s / 25 steps / 24 calls，插件 108.3s / 18 steps / 17 calls |
| `formflow` | **3/3 PASS** | **3/3 PASS** | oracle 均 `name=Alice-7K2, code=CUA-42, agreed=true, submits=1, status=APPROVED:Alice-7K2&#124;CUA-42`；中位：官方 80.0s / 11 steps / 10 calls，插件 43.8s / 11 steps / 10 calls |
| `dualwin` | **2/3 PASS**（r3 窗口 A `submits=2` 失败） | **3/3 PASS** | 官方中位 117.9s / 14 steps / 13 calls、工具错误 2；插件 53.5s / 11 steps / 10 calls；r1/r2 两臂双窗口均精确一次 |

- 合计（全部 18 次）：官方总 wall **1,499.7s**（中位 121.0s）/ steps 159（中位 16）/ 工具调用 150（中位 15；9 `skill` + 136 `cua_run_code` + 5 `todo_write`）/ 工具错误 2 / auto-consent 122 / 总 token **4,285,588**（非缓存输入 289,260 / cacheRead 3,934,690 / 输出 61,638）；插件总 wall **660.1s**（中位 53.5s）/ steps 125（中位 11）/ 工具调用 117（中位 11；`screen_observe` 60 + `computer_do` 57）/ 工具错误 0 / consent 0 / 总 token **1,795,728**（142,435 / 1,630,723 / 22,570）。插件相对官方：wall −56.0%、总 token −58.1%、steps −21.4%、calls −22.0%（含失败运行；n=3、模型/路由延迟波动大，仅方向性）。
- 对比上一轮 rc.3（双臂各 9/9 PASS）：alpha.1 上两臂均出现模型执行错误（官方 workflow 三次未选中列表项 + dualwin 1 次重复 Submit；插件 workflow 1 次重复点击 ClickMe），不能仅按总 wall/token 判定产品回归或提升；按任务分项见上表。

### 0.5 与上一轮（rc.3）对比的边界

- 最新一轮 L1/默认 L2 在 dsh 0.4.0-alpha.1 上重跑；官方 API 主路由（`deepseek-flash` / `deepseek-v4-pro`）对比仍延期（账户 QUOTA，历史 EVIDENCE §65），L2 仍为 `opencode-go/deepseek-v4.1-flash` 回退路由，不代表官方主路由结论。
- 脏桌面上真实用户输入是环境噪声：探针已将静默未达成/`USER_ACTIVE` 归为 ENV 或 setup ENV，不冒充 PASS；`show_activate` 官方 0/3 是前台锁环境（ZCode 窗口在前台），`background_click` WPF 0/3 是官方已知限制。
- 本节数据来自当前未提交工作树（0.9.0 + 0.4 alpha 迁移 + systemInput/PTC/键名改进）；探针加固修改了 `evals/probe-cu-compare.mjs`（未入 npm 包）。未重跑 perf、oracle、官方 API 主路由或 Web PTC 探针。

### 0.6 2027-01-01 dsh 0.4.0-rc.1 L1 n=1 与 PTC 兼容层延迟优化（EVIDENCE §133）

- **L1 n=1（17 用例×双臂）**：首轮 `%TEMP%/cu-compare-l1-n1-2027-01-01.json`，插件 11 PASS + 6 ENV（实时桌面输入不安静，补测 6/6 PASS），官方 11 PASS + 1 KNOWN_LIMITATION（`background_click` WPF `clicks=0`）+ 3 ENV + 2 FAIL；补测后官方 16 PASS + 1 KNOWN_LIMITATION（前台锁下用 `CU_COMPARE_PREFOCUS_FIXTURE=1` 预置自建 fixture 前台，`evals/probe-cu-compare.mjs` 未提交改动；`error_semantics` 同时修正识别 rc.1 `WINDOW_CHANGED: ... no longer available`）。优化前插件有效耗时合计 41,381.7ms vs 官方 n=1 有效 27,450.7ms（不含已知限制行）。
- **优化（PTC 兼容层，仅 `ptcBridge:on` 真实 driver/Windows；默认配置/投递/策略不变）**：P0-1 解析路径去冗余 `list_apps`（`resolveWindowIdOnly/Target/AppWindowTarget/ShowTarget` 在无身份名单时走 `loadWindowsOnly`；`getApp(pid)` 数值快路径）；P0-2 `waitForInputGap` 不可达立即拒绝；P1-1 sidecar 预热（UIA scroll/text + background helper，`warmNativeUia/warmBackgroundHelper`，PTC `getState` 成功后异步触发）。详见 EVIDENCE §133。
- **优化后 plugin-only L1 n=1 有效 17/17 PASS、有效耗时合计 17,476.4ms**（15 PASS + 2 ENV 实时桌面输入，安静后补测 `background_text` 2,057.5ms、`system_input` 831.2ms；`cu-compare-l1-n1-plugin-after-opt-2027-01-01.json`、`cu-compare-l1-plugin-after-opt-env-retest-2027-01-01.json`）：`show_activate` 4,552.8→292.5ms、`input_gap` 拒绝 2,038.7→3.9ms、`discovery` `getApp` 1,015–1,561→46.9–139ms、`scroll` 3,704→2,102.1ms、`select_text` 2,130.9→1,085.2ms（首次 UIA TextPattern 业务请求残余 ~0.7–0.9s）；warmcheck 3 轮 `…-opt-2027-01-01.json` / `…-opt2-2027-01-01.json`（opt2 paste 2/3 ENV 因实时输入）。n=1 单机方向性，含运行间波动；`list_apps` driver 1–4s 波动仍在。
- **L2 n=1（同 rc.1，`opencode-go/deepseek-v4.1-flash`，规则 `opencode go orange`）**：`%TEMP%/cu-compare-l2-n1-{default,complex}-orange-2027-01-01.json`；两臂 6/6 PASS；插件总 wall 321.9s vs 官方 729.8s（−55.9%）、总 token 930,935 vs 2,176,310（−57.2%）、steps 67 vs 92、工具调用 61 vs 86（`screen_observe`33+`computer_do`28 vs `skill`6+`cua_run_code`80）、工具错误 0 vs 4、auto-consent 0 vs 60。`opencode go 6649` 月度额度用尽记为 ENV（`cu-compare-l2-n1-default-rc1-2027-01-01.json`）。未改 L2 默认路径。


### 0.7 2027-01-01 dsh 0.4.0-rc.1 合并后 `main` 全量对比（n=1 与 n=3，EVIDENCE §136）

- 环境：dsh 0.4.0-rc.1、cua-driver 0.87.0、Node v24.22.3、Windows 11 x64、自建 WPF/WinForms fixture；L1 官方臂启用 `CU_COMPARE_PREFOCUS_FIXTURE=1`（不改变官方输入路径），L2 路由 `opencode-go/deepseek-v4.1-flash`（`opencode go orange`），`--timeout-min 8`；报告写 `%TEMP%`，不入库。

**L1（17 用例 × 双臂）**

| 指标 | 官方 CUA | 本插件 | 说明 |
|---|---:|---:|---|
| n=1 通过 | 16 PASS + 1 KNOWN_LIMITATION | **17 用例全部 PASS**（17/17 轮，EVIDENCE §136） | 官方 `background_click` WPF `clicks=0` |
| n=3 通过 | 48/51 轮 + 3 KNOWN_LIMITATION | **51/51 轮 PASS**（17 用例均 3/3） | 0 ENV / 0 FAIL |
| n=1 PASS 项耗时合计 | 23,420.0ms | **15,853.1ms** | 插件 13/17 项更快；慢于官方：`background_text`/`scroll`/`select_text`/`paste` |
| n=3 用例中位耗时之和 | 19,828.0ms | **15,837.3ms** | 同上 4 项较慢；单机方向性 |
| 清理 | — | — | n=1 36 fixture、n=3 108 fixture 全关，`forced=0`，剪贴板 2/2 与 6/6 恢复 |

**L2（6 任务 × 双臂）**

| 指标 | 官方 CUA n=1 / n=3 | 本插件 n=1 / n=3 | 插件相对官方（n=3，含失败运行） |
|---|---|---|---|
| 通过率 | 6/6 / 16/18（workflow 2 FAIL） | **6/6 / 18/18** | 插件 18/18 全 PASS；官方 2 次为官方臂模型执行失败（r1 未找到窗口、r3 未选中列表项） |
| 总 wall | 585.0s / 2,039.8s | **279.8s / 848.1s** | **−58.4%**（仅 PASS −50.7%） |
| 总 token | 2,019,660 / 6,557,710 | **977,403 / 2,988,539** | **−54.4%**（非缓存输入 −55.1%、cacheRead −54.2%、输出 −64.8%） |
| steps | 88 / 274 | **68 / 210** | −23.4% |
| 工具调用 | 82 / 256（`skill`+`cua_run_code`） | **62 / 192**（`screen_observe`+`computer_do`） | −25.0% |
| 工具错误 / auto-consent | 6 / 57；17 / 188 | **0 / 0；0 / 0** | 均 −100% |
| 清理 | — | — | n=1 14、n=3 42 条 fixture 全关、`forced=0` |

- n=3 分任务 wall 中位（官方→插件）：form 77.1→25.8s、scroll 119.8→45.8s、visual 98.7→35.7s、workflow 175.3→105.6s、formflow 94.8→33.7s、dualwin 119.3→38.1s。
- 边界：n=1/n=3 单机脏桌面 + 真实模型路由，仅方向性；官方主路由对比仍延期；官方 L1 使用 prefocus 环境适配；两臂接口不同，耗时不是纯算法基准。


## 汇总表（上一轮，2026-12-17，dsh 0.3.0-rc.3）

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
- **0.4.0-alpha.1 官方 CU 更新（2026-12-24 安装包核对；本文对比数据仍为 rc.3，未在 alpha.1 重跑）**：坐标协议用 `normalized:true`（0–999 千分比）取代 `relative:true`（旧 `relative:false`/省略被剥离、`true` 明确报错并提示改用 `normalized`）；新增 `mouseMove([dx,dy], { moveBy: true })` 相对位移（signed int32、无需截图/树、与 `normalized`/element 互斥、`INPUT_BUSY`/`POINTER_OUTSIDE_WINDOW` 等语义）；系统输入 `DEFAULT_BLOCK_SYSTEM_INPUT=false`、`blockSystemInput` 默认 false、`requireSystemInputApproval` 默认 true（首次会话审批，审批后隐式激活目标，激活失败返回 `SYSTEM_INPUT_APPROVED` 且不发输入，内部激活不触发 `cua/operation-submit`）；新增 `simulateUserInput`（默认 false、启动警告、`external-input` 归属）；`cua/operation-submit` 仅对 Agent 提交操作发出；animations 新增 `agent/paused`/`agent/resumed` 暂停雾灰态、250ms 过渡、8 语言提示、10 秒淡出与 60 秒冻结；设置 UI 新增 16:9 预览/启用停用与失败 toast；MCP 使用严格 form elicitation（不支持返回 `ELICITATION_UNSUPPORTED`，`DSH_CUA_CONSENT=allow` 同时批准应用访问与系统输入，`blockSystemInput:true` 可在 allow 模式阻止，2026-07-28 elicitation 模型不兼容）；Windows helper 重建/重签（`cua-helper.json` version `0.4.0-alpha.1`、commit `30555dc7...`、`dsh-cua-windows.exe` 816624B、`CuaProtocol.dll` 93680B）。**探针迁移**：`evals/probe-cu-compare.mjs` 的 official 臂 `click`/`scroll`/`drag` 已从 `relative:true` 改为 `normalized:true`；插件臂仍使用插件工具自身协议 `relative:true`（两套 API 独立）；官方 0.4 alpha 完整对比未重跑；仅官方臂 `coordinate_click`/`scroll`/`drag` 各 1 轮协议冒烟通过（1/1，fixture 精确关闭，[EVIDENCE §77](EVIDENCE.md)）。
- **0.4.0-rc.1 官方 CU 更新（2026-12-27 安装包核对，详见 [EVIDENCE §81](EVIDENCE.md) 与 [FAST-MODE-PLAN](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/FAST-MODE-PLAN.md) §1）**：0.4 线最新为 rc.1（alpha.1 → alpha.2/alpha.3/rc.1）；alpha.2 主体：`progressiveDisclosure` 默认 true（skills/skill 可用时系统提示只留短指引、完整 API 参考与平台规则经 `computer-use` skill 按需披露，`offerSkill` 独立）、`cuaPrograms.registerExtension()`、预构建 helper（`selection.json`/`NATIVE_HELPER_*`，`buildTimeoutMs`/macOS `sourceSigning` 无效）、PTC 配置收敛（`ptcConfiguration()` 仅 `{persistent}`、`enablePersistentPtc()` 失败码）、Windows 内置 `dsh-app-cast-helper.exe`（sdk 0.2.5）+ 鼠标消息坐标按窗口所在显示器 DPI 换算（多显示器临界状态限制）；alpha.3 仅 CSS/类型声明；rc.1 仅依赖升级（Cordis 4.3.0 / schemastery 3.21.0）+ helper 重建；`protocol.ts`/`guidance.ts`/系统输入默认值/MCP/animations 未变。rc.1 冒烟：插件臂 coordinate_click/scroll/drag 3/3 PASS，官方臂只读/后台 3/3 PASS、前台 3 例因 T3 Code 前台锁 `FOREGROUND_DENIED` 记环境；完整 L1/L2 未在 rc.1 重跑，且 `progressiveDisclosure` 默认会改变 L2 口径。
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

## 2. 上一轮 L1 确定性操作矩阵结果（2026-12-17，dsh 0.3.0-rc.3，17 用例 × 双臂 × 3 轮）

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

## 3. 上一轮 L2 同模型端到端结果（2026-12-17，dsh 0.3.0-rc.3，3 任务 × 双臂 × 3 轮）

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

## 4. 上一轮总体统计（2026-12-17，dsh 0.3.0-rc.3）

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
