# CU-COMPARE — 官方 Computer Use（dsh 0.3.0-rc.2）与本插件 0.7.0 实测对比

> 目的：在同一台 Windows 主机、同一组自建 WPF/WinForms fixture、同一真实模型路由与独立 oracle 下，
> 对 dsh 内置官方 Computer Use 与本插件（`dsh-win-computer-use` 0.7.0 + 0.7.0 后未发布优化工作树）做可复现的实际对比。
> 读者：维护者、评测者、关注官方 CU 对齐的人。
> 状态：研究/实测记录（最后核对 2026-12-15；包含修复前、P1–P5 修复后、性能优化后与当前工作树二次复跑四组数据，均标注测量时点；二次复跑受用户 Notepad 前台环境影响，见 §8）。
> 本文只记录本次实测；不把框架限制、单机环境或配置差异推广为通用结论。
> 环境：Windows 11 x64（10.0.26200），Node v24.22.3，dsh 0.3.0-rc.2，cua-driver 0.52.13（modern），
> 2026-12-15，未提权、脏桌面（仅自建 fixture 窗口；不触碰用户窗口）。探针：
> [probe-cu-compare.mjs](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/probe-cu-compare.mjs)、
> [probe-cu-compare-model.mjs](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/probe-cu-compare-model.mjs)、
> [cu-compare-fixture.mjs](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/lib/cu-compare-fixture.mjs)。

## 1. 测试臂与隔离

### L1：无模型、确定性操作矩阵

| 臂 | 实际接口与配置 |
|---|---|
| 官方 CUA | 临时 `DSH_HOME` 启动 `dsh --profile cua-mcp --patch <tmp-overlay>`（stdio MCP），探针调用 `cua_get_api_reference` / `cua_run_code`，走真实 `dsh-cua` + `dsh-cua-windows` helper（WGC 截图 + UIA + PostMessage/SendInput）与私有 PTC 运行时。`DSH_CUA_CONSENT=allow`、临时 `DSH_CUA_WORKSPACE`；overlay 设置 `blockSystemInput:false`、`requireSystemInputApproval:false`，helper 目录复制到临时目录并用 `helperPath` 指向，避免 helper 日志写回全局 npm 包。 |
| 本插件 | 当前工作树 `index.js` 进程内加载，真实 `cua-driver 0.52.13`；按 `probe-ptc-live.mjs` 方式直接执行 `computer_cua` 与原生工具，配置 `ptcBridge:on`、`surfaceMode:dispatcher`、`ttlMs:60000`、`maxElements:300`、`deliveryMode:auto`、`passwordScan:off`、`actionGuard:off`、`observeDedup:off`、`inputGapMs:0`。`inputGap` 用例另用 `inputGapMs:5000` 副本；官方 `inputGap` 用例用 `quietForMs:5000/maxWaitMs:1000` overlay。 |

- 共享 WPF fixture：`Input`、`Submit`、`ClickMe`、`Minimize`、`Status`、`ScrollArea`（30 个 `CUA-ITEM-xx` 项）、`Board`（红方块 + 鼠标事件）；WinForms fixture：`Input`、`Submit`、`ClickMe`、`Minimize`、`Status`、`Board`（`ShowWithoutActivation`）。唯一标题、状态 JSON 独立 oracle、记录精确 HWND/PID/启动时间。
- 每个用例每轮双臂交替顺序（奇数轮 official→plugin，偶数轮 plugin→official）；每臂一个全新 fixture；只按精确 HWND 关闭，不按进程名杀进程。
- L1 每项 3 轮。计时口径：官方含 MCP stdio + `cua_run_code` 程序往返，插件含进程内工具包装 + 真实驱动调用；**不是纯算法基准**，用于比较各自工具路径的实际操作耗时。冷启动/缓存命中差异在备注中注明。L1 表为修复前工作树结果；修复重复点击缺陷后的定向复核见 §4.1，P2–P5 修复后的复验见 §6。

### L2：同宿主、同模型真实端到端

- 两臂均为临时 `DSH_HOME` + `dsh-base` + `dsh-headless` profile，同一真实模型路由 `opencode-go/deepseek-v4.1-flash`（`opencode go 6649` 规则；key 只进子进程 env，不打印/不落盘/不入库；模型声明 `input:[text,image]`），`--permission-mode read-only --approval-policy never --json`，单次超时 6 分钟。
- 官方臂 overlay 插入 `@deepseek-ai/dsh-computer-use` 与 `@deepseek-ai/dsh-cua-windows`（`agentPreset:ptc`、`blockSystemInput:false`、`requireSystemInputApproval:false`、`helperPath` 指向临时副本），并安装临时 `probe-cua-consent` 插件作为 `user-questions/request` 的 `prepend` 应答器，自动批准 `cua-app-access`；headless Agent 因此获得直接 `cua_run_code`。不启用 Web 权限卡/预览 UI。
- 插件臂只插入 `dsh-win-computer-use` 行：`surfaceMode:dispatcher`、`ttlMs:60000`、`maxElements:300`、`passwordScan:off`、`deliveryMode:auto`、`inputGapMs:0`、`visionProvider:opencode-go`、`visionModel:deepseek-v4.1-flash`（与官方同模型路由，避免视觉模式误用未配置 provider）。
- 同一 neutral 提示词、同一 fixture oracle、3 个任务 × 2 臂 × 3 轮 = 18 次运行；逐任务逐轮交替臂顺序，同一时间仅一臂运行。提示词不指定产品工具名，只描述目标窗口与任务；禁止命令行/文件绕过、禁止向用户提问、只操作标题精确匹配的窗口。

## 2. L1 确定性操作矩阵结果（3 轮）

| 用例 | 官方 CUA | 本插件 0.7.0 | 关键观察 |
|---|---|---|---|
| 能力清单 | PASS 3/3（中位 74.6ms；首冷 3708ms） | PASS 3/3（中位 0.5ms；首冷 1776ms） | 官方 25 方法（含 `toggleMouse`/`sendKeyEvent`）；插件 23 方法（缺二者）。两者 `systemInput:true`、`keyboard:["window"]`、`coordinateSpace:"screenshot-pixels"`、`appLevelAccessibility:false`；插件 `platform:"win32"`、`systemInputMode:"foreground"`。 |
| 应用/窗口发现与身份 | PASS 3/3（794ms） | PASS 3/3（10726ms） | 官方 app id 为 exe 路径、无 pid，windowId 为字符串（`"2430432"`）；插件有 `pid`/`bundleId`/`launchPath`，`appHandle:"pid:<pid>"`，windowId 为数字 HWND。两者都精确命中 fixture 标题；官方 `listApps` 返回 11、插件返回 16（系统应用清单口径不同）。 |
| AX 全量读取 | PASS 3/3（833ms） | PASS 3/3（6157ms） | 均找到 `Input/Submit/Status/ClickMe/CUA-ITEM-01`；官方 87 nodes / 8774 bytes；插件 51 elements / 2856 bytes（树更紧凑）。 |
| AX 差分读取 | PASS 3/3（720ms） | PASS 3/3（5502ms） | 修改 Input 为 `DIFF-1` 后：官方 `showDiff` 返回含新值且带变更/树（diffHeading=true）；插件树含新值，但 `changes.changed=false`、`summary:"无可见变化"`（`setValue` 内部回读刷新了基线），仍返回完整新树。 |
| 窗口截图 | PASS 3/3（503ms） | PASS 3/3（4527ms） | 官方 942×801 PNG / 约 23.3KB；插件 940×799 PNG / 约 39.1KB（`bounds` 942×801）；均为 `screenshot-pixels`。 |
| 元素 setValue + invoke | PASS 3/3（1319ms；`submits=1`） | **FAIL 0/3**（22427ms；`submits=2`） | `setValue` 两者均写入 `ELEM-1`；提交动作官方 invoke 一次；插件 element click 在默认 `deliveryMode:auto` 下后台结果 `effect:unverifiable` 后自动前台重试，实际点击两次（见 §4 缺陷）。 |
| 后台文本/按键 | PASS 3/3（766ms） | PASS 3/3（21927ms） | WPF 与 WinForms 均观察到文本 `BG-OK` 与 KeyDown（`keyEvents=1,lastKey=A`），前台 HWND 前后不变。官方回执正常；插件 `pressKey` 回执为 `DELIVERY_FAILED` 但按键事件已送达（回执异常，见 §4）。 |
| 后台点击 | **FAIL 0/3**（507ms） | **FAIL 0/3**（12334ms） | 官方：WinForms `clicks=1` 通过，WPF `clicks=0`（官方文档已知 WPF 后台鼠标限制，`dispatched:true` 但无效果）。插件：WPF/WinForms 均 `clicks=2`（默认 auto 升级重复投递，同 §4 缺陷）。 |
| 系统输入（前台点击） | PASS 3/3（518ms） | PASS 3/3（15597ms） | 两者均激活窗口并以前台/系统输入点击 `ClickMe` 一次，fixture 前台且 `clicks=1`。 |
| 输入空隙 `USER_ACTIVE` | PASS 3/3（拒绝 1042ms；静默后 55ms） | PASS 3/3（拒绝 2049ms；静默后 4410ms） | 受控 SendInput 鼠标 1px 往返后 `inputIdleMs` 降到约 850ms；立即系统点击均返回 `USER_ACTIVE`、`clicks=0`；静默后均成功 `clicks=1`。 |
| 相对/截图像素坐标点击 | PASS 3/3（1329ms） | PASS 3/3（32837ms） | 相对坐标 `(330,174)` 与截图坐标均命中 `ClickMe` 两次（`clicks=2`）；官方截图坐标 311,139（942×801），插件 310,139（940×799）。 |
| 滚动 | PASS 3/3（802ms） | PASS 3/3（16073ms） | 均激活后滚动 ScrollArea；官方 scroll offset=48；插件 UIA ScrollPattern 滚 10 项 offset=160（语义不同但均实际移动）。 |
| 拖拽 | PASS 3/3（1462ms） | PASS 3/3（19569ms） | WinForms Board 上相对坐标拖拽；官方与插件均记录 `dragCompleted=true`（移动 33/41 次事件）。 |
| `selectText` | PASS 3/3（44.7ms） | PASS 3/3（1633ms） | 两者均选中 `BETA`（`selectionStart=6, selectionLength=4`）。 |
| `paste` | PASS 3/3（1170ms） | PASS 3/3（21417ms） | 两者均写入 `SEEDPASTE-OK`；插件回执 `clipboardOverwritten:true`；6 次运行后剪贴板均恢复原文本（6/6）。 |
| `show`/`activate` | **FAIL 0/3**（149ms） | PASS 3/3（7296ms） | 最小化后 `show` 两者都恢复窗口（iconic=false）；官方 `app.activate()` 均返回 `FOREGROUND_DENIED: Windows refused foreground access`，前台未到 fixture；插件 `show`（约 4.3s）+ `activate`（约 4.1s）最终 fixture 在前台。 |
| 失败/错误语义 | PASS 3/3（833ms） | PASS 3/3（0.6ms） | 非法元素 id、非法 action、非法参数、关闭窗口：两者均结构化拒绝且 fixture 状态不变；官方 `INVALID_ELEMENT`/`WINDOW_CHANGED`/参数校验；插件 `STALE_SNAPSHOT`/`INVALID_ARGUMENT`/`APP_NOT_FOUND`。 |

L1 汇总：17 用例中两臂各 15 项 PASS、2 项 FAIL（官方：`background_click` WPF 子项、`show_activate` activate；插件：`element_actions`、`background_click`，均为默认 auto 升级重复点击）。108 个 fixture 窗口全部关闭（`forcedExactPid=0`），官方两个 MCP 进程正常退出（exit 0，无 stderr 尾），剪贴板 6/6 恢复。

**L1 性能口径阅读**：官方经 MCP stdio + REPL 往返，持久 helper 启动后单操作通常 0.5–1.3s；插件经真实 `cua-driver` CLI（0.52.13）逐次调用，多数元素/坐标动作 1.6–33s，明显慢于官方。这不是纯算法比较，但反映了本机两条产品路径的实际调用开销；高延迟也是模型任务墙钟与 token 增长的重要来源（见 §3）。

## 3. L2 真实模型端到端结果

L2 使用 3 任务 × 2 臂 × 3 轮；每轮记录 oracle 终态、wall、模型步数、工具调用数、工具错误数、usage、官方 auto-consent 批准次数。fixture oracle 均读取夹具状态 JSON，不以模型自述为准。

### 3.1 表单任务（form：改 Input → 点 Submit → 状态 `SUBMITTED:L2-FORM-7K2`）

| 臂 | 轮 | 结果 | oracle 终态 | wall(s) | steps | calls | 工具错误 | 非缓存 input | cacheRead | output | 官方 consent 批准 |
|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 官方 CUA | r1 | PASS | text/status 正确，submits=1 | 49.34 | 6 | 5 | 0 | 7,980 | 81,664 | 1,334 | 11 |
| 官方 CUA | r2 | PASS | text/status 正确，submits=1 | 60.54 | 7 | 6 | 0 | 20,570 | 90,112 | 2,179 | 11 |
| 官方 CUA | r3 | PASS（复跑） | text/status 正确，submits=1 | 67.28 | 9 | 8 | 0 | 10,164 | 128,640 | 2,104 | 10 |
| 本插件 | r1 | PASS | text/status 正确，**submits=2** | 42.02 | 6 | 5 | 0 | 11,940 | 50,048 | 565 | 0 |
| 本插件 | r2 | PASS | text/status 正确，**submits=2** | 44.93 | 7 | 6 | 0 | 13,597 | 60,160 | 641 | 0 |
| 本插件 | r3 | PASS | text/status 正确，**submits=2** | 62.75 | 6 | 5 | 0 | 5,564 | 56,320 | 526 | 0 |

- 官方 form r3 首次运行模型请求 6 分钟超时（无 step 输出，记为 ENV timeout），按同一提示词复跑通过；表格采用复跑结果。
- 插件三轮均出现 `submits=2`：默认 `deliveryMode=auto` 下 element click 重复投递（见 §4）；oracle 只要求最终状态与 `submits>=1`，故任务终态记为 PASS，但副作用记为缺陷。
- 官方模型每轮都通过 `listApps/getApp` 枚举运行中应用来定位目标，触发 10–11 次 `cua-app-access` 授权（由临时 consent 插件自动批准）；插件按标题直接 `screen_observe` 定位，0 授权询问。官方三轮 token/步数总体高于插件；插件三轮 wall 更快。

### 3.2 滚动任务（scroll：滚动找到 `CUA-ITEM-27` 并点击）

| 臂 | 轮 | 结果 | oracle 终态 | wall(s) | steps | calls | 工具错误 | 非缓存 input | cacheRead | output | consent 批准 |
|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 官方 CUA | r1 | PASS | selected/status 正确，offset=624 | 187.60 | 23 | 22 | 1 | 28,651 | 508,800 | 9,355 | 11 |
| 官方 CUA | r2 | PASS | selected/status 正确，offset=624 | 140.51 | 20 | 19 | 1 | 35,350 | 349,056 | 6,249 | 11 |
| 官方 CUA | r3 | PASS | selected/status 正确，offset=624 | 123.23 | 17 | 16 | 1 | 19,440 | 311,296 | 5,573 | 11 |
| 本插件 | r1 | PASS | selected/status 正确，offset=648 | 54.31 | 8 | 7 | 0 | 9,821 | 87,936 | 827 | 0 |
| 本插件 | r2 | PASS | selected/status 正确，offset=648 | 56.20 | 8 | 7 | 0 | 17,289 | 79,360 | 1,137 | 0 |
| 本插件 | r3 | PASS | selected/status 正确，offset=672 | 58.20 | 8 | 7 | 0 | 10,047 | 89,344 | 1,171 | 0 |

- 本任务初始原始运行的 oracle 用了旧夹具字段（列表项点击只更新 Status 文本框、未写 `state.status`，因此两臂 `selected=CUA-ITEM-27` 却被误判 FAIL）；已修正夹具 `state.status` 并完整复跑 6 格，上表为复跑结果；原始报告保留在 `%TEMP%`。
- 插件三轮均 8 步完成；官方三轮 17–23 步、140.5s 中位 vs 插件 56.2s 中位。官方每轮有 1 个工具错误（模型自恢复，如过期元素/参数）与 11 次 auto-consent；插件 0 consent、0 工具错误。插件滚动走 UIA ScrollPattern（offset 648/672 vs 官方系统滚轮 offset 624），终态均满足 oracle。

### 3.3 视觉任务（visual：点击白色画板上的红色方块）

| 臂 | 轮 | 结果 | oracle 终态（目标命中） | wall(s) | steps | calls | 工具错误 | 非缓存 input | cacheRead | output | consent 批准 |
|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 官方 CUA | r1 | PASS | hits=1, misses=0 | 37.22 | 5 | 4 | 0 | 3,818 | 60,928 | 885 | 11 |
| 官方 CUA | r2 | PASS | hits=1, misses=0 | 98.17 | 9 | 8 | 0 | 12,428 | 125,056 | 5,616 | 11 |
| 官方 CUA | r3 | PASS | hits=2, misses=0 | 74.80 | 10 | 9 | 0 | 11,790 | 152,832 | 2,794 | 11 |
| 本插件 | r1 | PASS | hits=1, misses=0 | 205.82 | 11 | 10 | 0 | 19,950 | 153,600 | 13,106 | 0 |
| 本插件 | r2 | ENV(timeout) | oracle hits=4, misses=0；模型 6 分钟未收尾 | 362.44 | 27 | 28 | 2 | 40,936 | 693,504 | 18,877 | 0 |
| 本插件 | r3 | PASS | hits=1, misses=0 | 51.28 | 8 | 7 | 0 | 7,417 | 78,080 | 1,100 | 0 |

- 视觉夹具的红色方块点击**不改变可见 Status 文本**（仅写状态 JSON）；模型点击后拿不到界面反馈，官方 r3 与插件 r2 都多次点击目标（hits=2/4）。插件 r2 实际命中 4 次但仍在循环验证，6 分钟超时按协议记 `ENV(timeout)`，不写成 PASS；oracle `targetHits>=1` 表明动作能力本身可用。
- 原始视觉插件运行的 r1 因 cua-driver daemon 停止（`ENV(driver_daemon)`）、r2 模型 6 分钟超时、r3 超时且已命中 2 次；按修正后的探针（daemon 预检+超时 partial events）完整复跑 3 轮，上表为复跑结果；官方 3 轮使用原始报告（与复跑相同夹具与提示词）。
- 官方 3/3 完成且更快（37–98s）；插件 2/3 在 6 分钟内完成（51–206s），1 次超时但目标命中。该任务对小目标截图坐标映射、缩放工具选择与模型循环控制敏感，样本 n=3 仅作方向性结果。

## 4. 对比中暴露的问题与根因

### 4.0 问题总览

| # | 问题 | 状态 | 直接证据 | 根因摘要 |
|---|---|---|---|---|
| P1 | `element_token` 的 click/scroll 在默认 `deliveryMode:auto` 下重复执行（双提交/双击） | **已修复并验证** | L1 `element_actions` 插件 `submits=2`、`background_click` 插件 `clicks=2`（3/3 轮）；L2 `form` 插件 3/3 轮 `submits=2`；修复后定向复核全部 `submits=1`/`clicks=1` | `cuaDeliver` 把后台 `effect:"unverifiable"` 一律视为可 L3 升级信号，但 element_token 动作已发送，前台重试实际执行两次 |
| P2 | `pressKey` 回执 `DELIVERY_FAILED` 但按键实际送达 | **已修复并验证** | 修复前 L1 `background_text` 插件 WPF/WinForms 3/3 轮 `keyEvents=1,lastKey=A` 但返回 `DELIVERY_FAILED`；修复后 3/3 PASS 且回执 `dispatched:true/possibly_sent/unverifiable` | driver 0.52.13 用 `escalation.reason:"delivery_failed"` 表示“已 PostMessage 但未验证、可前台重试”，而 `deliveryFailure()` 把精确 `delivery_failed` 当硬失败；现区分顶层硬信号与 advisory escalation |
| P3 | `setValue` 后下一次 `showDiff` 报 `changes.changed=false`（树里已有新值） | **已修复并验证** | 修复前 L1 `ax_diff` 插件 3 轮 `changed:false`；修复后 3/3 PASS，`changes=changed:true, [5] 输入框 “SEED” → “DIFF-1”` | `set_value` 的 `postInputVerify` → `refreshSnapshotState` 内部调用 `diffObserve`，提前刷新了差分历史基线；现内部回传 `commitHistory:false` |
| P4 | 单次操作延迟显著高于官方（典型 1.6–33s vs 0.5–1.3s） | **已做两项定向优化；残余为结构性成本** | L1 中位：官方/插件 screenshot 503ms/4527ms、AX 833ms/6157ms、selectText 44.7ms/1633ms、coordinate 1329ms/32837ms（修复前）；见 §4.4 与修复后复验 | 每次驱动调用 spawn `cua-driver` CLI；PTC 方法反复 `list_apps`/`list_windows`/`screen_observe`；部分动作依赖 PowerShell sidecar；已优化 PTC 预取去重与 UIA sidecar 持久化 |
| P5 | visual 任务插件 r2 6 分钟超时（目标已命中 4 次） | **已修复夹具反馈并验证** | 修复前官方 r3 `hits=2`、插件 r2 `hits=4` 超时；修复后 L2 visual 两臂各 3/3 PASS 且均 `singleHit=true,targetHits=1,status=TARGET-HIT`（官方中位 71.4s、插件 42.5s） | 夹具点击红方块不更新任何可见文本，模型无法确认成功；现命中时更新可见 Status，oracle 要求恰好命中一次，提示说明成功反馈 |

### 4.1 P1：element_token click/scroll 的重复执行（已修复）

**现象与失败样本（修复前工作树，3 轮一致）**

- L1 `element_actions`：插件 `computer_cua invoke` 后 fixture `submits=2`（官方 `submits=1`），`setValue` 和最终 `SUBMITTED:ELEM-1` 均正确；回执最终显示 `delivery:"foreground"`、`effect:"unverifiable"`。
- L1 `background_click`：插件在 WPF 与 WinForms 上均 `clicks=2`（官方 WinForms `clicks=1`，WPF 为官方已知后台鼠标限制 `clicks=0`），回执同样 `delivery:"foreground"`。
- L2 `form`：插件 3/3 轮 `submits=2`，终态 oracle 仍为 PASS（`SUBMITTED:L2-FORM-7K2`）；官方 3/3 轮 `submits=1`。
- 注意：L2 的插件 config 未设 `actionGuard:off`（默认 `on`），仍出现双提交——证明**重复点击不是模型重复调用工具**，而是单次工具调用内部的投递链重试。

**调用链与根因**

1. PTC 路径：`lib/ptc/tool-interact.js:14 invoke()`（或 `:148 click()` 的 element 模式）→ 内层 `computer_click({element, snapshot_id})`。
2. `lib/actions.js:264 humanAction()` / `:484 click()` 把 element 解析为 `element_token`，payload 带 `pid/window_id/element_token`，经 `lib/human.js:129 humanClick()` 进入 `cuaDeliver('click', payload, 'auto')`。
3. `lib/cua.js:167 cuaDeliver()` 先以 `delivery_mode:"background"` 调驱动；0.52.13 对 element click 返回 `effect:"unverifiable"`（驱动无法读回业务效果，属于正常回执，不是未送达）。
4. 修复前的 auto 分支（`lib/cua.js:190-193` 与 `:203-207`）在 `isUnverified(value) && payload.pid && UNVERIFIED_ESCALATE_TOOLS.has(tool)` 时调用 `escalateViaBringToFront()`（`bring_to_front` → 同 payload `delivery_mode:"foreground"` 重试）。
5. 该 L3 设计初衷是坐标/指针投递（`SendInput` 已入队但可能打到错误前台，静默空投）；但条件只按工具名 `{click, scroll, drag}` 判断，没有区分 **element_token 的 UIA/控件动作** 与坐标指针动作。element_token 在后台已经真正触发一次，前台重试又触发一次 → `submits=2`/`clicks=2`。
6. 证据闭合：修复前回执是 `delivery:"foreground"`（走了 L3）；修复后同一用例回执是 `delivery:"background"`、`effect:"unverifiable"`，fixture 计数为 1。原始说明也见 `lib/cua.js` 的“强制前台仍可能被前台锁拒绝...补一次 L3”注释与 `docs/RUNTIME-PIPELINE.md` §4.3。

**为什么现有门禁没有拦住**

- `tests/delivery-chain.smoke.mjs` 的 D 用例只用 `payload()`（`pid/window_id`，无 `element_token`）模拟 unverifiable，验证坐标/通用指针的 L3；未覆盖 element_token + auto。
- `tests/live-action.e2e.mjs` 的 33 步闭合只覆盖 observe/type/verify/clipboard/wait，**没有点击类动作及其副作用计数**。
- `tests/delivery.failures.mjs`、`tests/action.echo.mjs`、`tests/human.click.mjs`、`tests/action-bounds.mjs` 通过 `writeStubDriver` 替换了 `cuaDeliver`（或驱动调用），测不到真实 `cuaDeliver` 升级链与真实驱动 `effect:unverifiable` 的组合。
- `actionGuard` 的重复抑制是工具调用级（`checkRepeat` 在 `wrap` 管线、每次工具调用前），无法阻止 `cuaDeliver` 内部的二次投递。

**修复与验证**

- `lib/cua.js:163` 新增 `unverifiedEscalationAllowed(tool, payload)`：`UNVERIFIED_ESCALATE_TOOLS.has(tool) && !(payload && payload.element_token)`；`:200` 与 `:214` 两处 auto 升级条件改用它。坐标点击/滚动/拖拽的 L3 语义保留（`tests/delivery-chain.smoke.mjs` 的 D 坐标断言仍通过）。
- 扩展 `tests/delivery-chain.smoke.mjs` D 断言：验证坐标路径仍 L3（`bring_to_front` + 单次 click），同时 element_token 的 click/scroll 各只调用一次且无 `bring_to_front`；断言并入现有 D 检查（当时 37 套/1182 项；P2–P5 修复后当时 37 套/1205 项；本轮优化后见 §7）。
- 修复后验证：`node tests/delivery-chain.smoke.mjs` 全过；`npm test` exit 0；L1 `element_actions` 插件 3/3 PASS（`submits=1`，中位 18.8s）、`background_click` 插件 3/3 PASS（WPF/WinForms 均 `clicks=1`，中位 9.0s）；L2 `form` 插件复跑 1 轮 PASS、`submits=1`、39.3s。

**剩余风险与设计边界**

- 坐标路径的 unverifiable→L3 仍是两难：若驱动静默丢包需要前台重试，若实际已落地则同样有重复执行风险；本次仅收紧 element_token 这一确定已发送的离散动作，不宣称坐标路径已具备幂等性。
- element_token 动作不再自动前台重试后，若驱动报告 `unverifiable` 且实际未落地，模型需要按回执的“先观察”指引复核；这是以“可恢复的漏一次”换取“不可恢复的重复副作用”的取舍，需在模型提示/接收文案中保持明确。

### 4.2 P2：`pressKey` 回执 `DELIVERY_FAILED` 但按键已送达（已修复）

**现象**

- L1 `background_text`（插件，WPF 与 WinForms 各 3 轮）：`computer_cua pressKey` 返回 `DELIVERY_FAILED: 输入未送达目标；不要重复，先重新观察确认`；但夹具同时记录 `keyEvents=1,lastKey=A`，文本实际追加 `a`（WPF `SEEDBG-OKa` / WinForms 同）。官方对应 `pressKey` 回执 `dispatched:true`、效果一致。

**原始驱动回执（直接抓取，非轨迹摘要）**

在自建 WPF fixture 上直接执行 `cua-driver call press_key`（`key:"a"`, `delivery_mode:"background"`）：

```json
{
  "delivery": { "mode": "background" },
  "effect": "unverifiable",
  "escalation": { "reason": "delivery_failed", "target": "foreground" },
  "route": "synthetic_events",
  "hint": "The key was sent but its effect is not confirmed. Read what changed before sending it again.",
  "summary": "📨 Sent a to pid 43416 via PostMessage (not verified). If it didn't land, retry with delivery_mode:\"foreground\"."
}
```

随后 fixture 状态：`text:"aSEED"`、`keyEvents:1`、`lastKey:"A"`。

**调用链与根因**

1. `lib/actions.js:590 key()` 走 `cuaDeliver('press_key', payload, 'auto')`（`:643`）。
2. 驱动后台 `press_key`（`route:"synthetic_events"`，PostMessage 路径）返回 `effect:"unverifiable"`，并附 `escalation.reason:"delivery_failed"` 作为“建议前台重试”的元数据；`summary/hint` 明确说“已发送但未确认”。
3. `lib/receipt.js:198 settleAction()` 调用 `lib/classify.js:83 deliveryFailure(value)`；`outcomeStrings()` 把 `value.escalation.reason` 收进字段集合，`hasExactToken(fields, 'delivery_failed')`（`lib/classify.js:91`）命中，返回 `delivery_failed`，于是 `settleAction` 进入 `delivery` 失败分支（`:202-244`），输出 `ok:false` + “按键未送达：驱动报告投递失败（delivery_failed）...”，并带 `DELIVERY_FAILED` 元数据。
4. PTC `callInner()` 见到内层 `ok !== true`，`receiptToPtcError` 映射为 `PtcError('DELIVERY_FAILED', '输入未送达目标；不要重复，先重新观察确认')`，模型收到失败拒绝。
5. 附带诊断盲区：`lib/trajectory.js:125 driverValue()` 仅从 driver 回执挑 `effect/delivery/route/code/reason/ok/status`，**没有记录 `escalation`、`hint`、`summary`**，所以此前从轨迹只能看到“`effect:unverifiable` 却判 delivery_failed”，无法直接看到 `escalation.reason`；必须直接抓取 CLI 原始输出才能定位。

**为什么测试没有暴露**

- `tests/delivery.foreground.mjs` 的 F19 明确断言 `deliveryFailure({ escalation: { reason: 'delivery_failed' } }) === 'delivery_failed'`；`docs/RUNTIME-PIPELINE.md` §4.3 只描述了 `background_delivery_failed` 是“建议升级前台”，没有覆盖 0.52.13 在 `press_key` background 使用精确 `delivery_failed` 的现实形态。
- L1/L2 之前的真机探针没有把 `pressKey` 的回执与夹具按键计数同时对照；`background_text` 的 oracle 以夹具效果为准，所以功能效果 PASS 掩盖了回执错误。

**影响评估与修复（2026-12-15 已实施）**

- 影响：修复前模型可能因“未送达”而重复按同一个键（例如重复回车/删除）；PTC 场景直接抛错，状态判断失真。
- 修复：`lib/classify.js` 增加窄判定 `isAdvisoryDeliveryEscalation(value)`（对象且 `effect:"unverifiable"`、`escalation.reason:"delivery_failed"`、`escalation.target:"foreground"`）。`deliveryFailure()` 仅在顶层硬字段（`code/error_code/refusal/reason/message/detail/status`，排除 `escalation.reason`）命中 `delivery_failed` 时判硬失败；advisory 形状返回 `null`，落入普通 `unverified` 成功路径（`ok:true`、`actionSent:true`、`dispatchStatus:"possibly_sent"`、`retry:"reobserve"`）。裸 escalation（无 `unverifiable` 证据）或顶层硬信号仍报 `DELIVERY_FAILED`。
- 诊断：`lib/trajectory.js driverValue()` 记录结构化 `escalation`（字符串截断）及 `hasHint/hasSummary` 布尔，不落 `hint/summary` 原文（保持动作文本只记长度/哈希的隐私边界）。
- 测试与验证：`tests/fixtures/driver/shapes.json` 固化 0.52.13 press_key raw 响应；`tests/driver.normalize.mjs` N15b、`tests/delivery.foreground.mjs` F19a–F19g、`tests/delivery.failures.mjs`、`tests/delivery-chain.smoke.mjs` J、`tests/ptc.test.mjs` D13 和 `tests/trajectory.test.mjs` T19 覆盖分类/回执/PTC/轨迹；真机 L1 `background_text` 插件 WPF+WinForms 3 轮均 PASS（`keyReceiptOk` 与 `keyEvents=1`，中位 19.1s），回执见 `dispatched:true/actionSent:true/dispatchStatus:possibly_sent/retry:reobserve/effect:unverifiable`。

### 4.3 P3：`setValue` 后显式 `showDiff` 报无变化（已修复）

**现象**

L1 `ax_diff` 插件（3 轮一致）：先 `getState(disableDiffing:true)` → `setValue('Input','DIFF-1')`（回执 `effect:"unverifiable"`、`delivery:"unknown"`）→ fixture `text` 已变为 `DIFF-1`；随后 `getState({showDiff:true, disableDiffing:false})` 返回 `changes:{changed:false, summary:"无可见变化", lineCount:0}`，但 `tree` 中已包含 `DIFF-1`。官方 `showDiff` 同时返回 `hasNewValue:true` 与 `hasDiffHeading:true`。

**调用链与根因**

1. PTC `setValue` → `lib/actions.js:971 setValue()`；`cuaCall('set_value')`（`:985`）通常返回 `effect:"unverifiable"`/`delivery:"unknown"`。
2. `postInputVerify()`（`lib/actions.js:110`）因结果不确定调用 `refreshSnapshotState()`（`lib/observe.js:840`）抓一次无截图 `get_window_state` 做输入回读。
3. `refreshSnapshotState()` 在回读同时调用 `diffObserve(target, raw)`（`lib/observe.js:880`）；`lib/observe/diff.js:136` 的 `history.set(key, {..., els: next})` 把差分历史基线推进到“动作后的值”，且用同一个 logical snapshot id 重新 `cacheSnapshot`。
4. 模型下一次显式 `screen_observe`/`getState(showDiff:true)` 再调用 `diffObserve`（`lib/observe.js:762`），此时比较的是已经被内部回读写过的基线（`DIFF-1` vs `DIFF-1`）→ `changed:false`、`summary:"无可见变化"`。
5. 换言之，`postInputVerify` 的“内部验证”与模型可见的“观察差分历史”共用同一份 `observeHistory`，内部验证的副作用消费了用户可见差分。官方没有这层内部刷新，所以 showDiff 能看到变化。

**影响与修复（2026-12-15 已实施）**

- 影响：修复前模型若按工具说明用 `set_value` 设置字段后再 `screen_observe(diff)` 确认，会得到“无可见变化”，可能怀疑未生效并重复输入；`computer_cua getState` 的 `changes` 也失去对刚完成 `setValue` 的指示。
- 修复：`lib/observe/diff.js diffObserve()` 增加 `{ commitHistory = true }` 选项；`commitHistory:false` 只计算差异（含 title/added/removed/changedCount/lines）并保持首访不建基线，不写 `observeHistory`，默认行为与 `diff:false` 仍更新基线不变。`lib/observe.js refreshSnapshotState()` 传递该选项；`lib/actions.js postInputVerify()` 调用 `refreshSnapshotState(..., { commitHistory: false })`，使内部输入回读不消费模型可见差分；`postActionVerify()`/`verifyAfterAction=auto` 保持默认提交行为（文档既有语义）。
- 测试与验证：`tests/action.echo.mjs` E19c/E19d/E30b 覆盖 `set_value`/`type_text` 回读后显式 observe 报告变化、再次观察提交基线；`tests/ptc.test.mjs` C7d/C7e 覆盖 `getState(disableDiffing:true) → setValue → getState(showDiff:true)`；真机 L1 `ax_diff` 插件 3 轮 PASS，`changes={changed:true, summary:"[5] 输入框 “SEED” → “DIFF-1”", lineCount:1}`，树含新值（中位 5.06s）。

### 4.4 P4：单次操作延迟的结构性成本（非单点 bug）

- 实测中位（L1，3 轮）：官方 vs 插件 — AX 全量 833ms vs 6157ms；截图 503ms vs 4527ms；`selectText` 44.7ms vs 1633ms；`coordinate_click` 1329ms vs 32837ms；系统点击 518ms vs 15597ms；滚动 802ms vs 16073ms；插件 `discovery` 10.7s（`listApps` 2.6s、`getApp` 4.6s、`listWindows` 3.5s）vs 官方 0.79s。
- 根因分层：
  1. **每调用一次 CLI 进程**：`lib/driver/transport.js:127` 每次调用 `spawnImpl(bin, ['call', tool, JSON.stringify(args)])` 启动 `cua-driver.exe`；官方是持久 helper 进程 + named pipe 通信（见官方 `dsh-cua-windows` README），单次往返显著更低。
  2. **PTC 对象层重复解析**：`lib/ptc/tool-app.js:128 getState()` 先 `listWindowsFor`（`lib/ptc/tool-core.js:34` → driver `list_windows`），随后 `screen_observe` 内再 `list_windows` + `get_window_state`；轨迹实测一次 `getState` 触发 `list_apps` 2.3s + `list_windows` 1.1s + `list_windows` 1.1s + `get_window_state` 1.4s（约 5.8s）。`screenshot`（`tool-app.js:200`）、`invoke`/`click` 等也会重新解析 app/window 或确保快照。
  3. **PowerShell sidecar**：`selectText`/`scroll`/`inputGap`/实验后台输入等依赖 `tools/uia-text.ps1`/`uia-scroll.ps1`/`background-input.ps1`，每次启停/PowerShell 启动成本进一步放大。
  4. **调用语义包含安全/校验工作**：每次动作仍检查策略、快照、回执等；这些是插件定位的一部分，不应简单删除。
- 影响与取舍：真实模型任务中，插件在 form/scroll 上反而墙钟更短、步数/token 更少（探测少、无 10–11 次应用授权、AX 更紧凑），说明单次延迟不是唯一决定因素；visual 任务受模型循环影响更大。优化方向（不改当前默认行为）：长期连接替代每次 spawn、在保证快照/token 失效语义下缓存窗口解析、减少 PTC 方法内重复 `list_apps`/`list_windows`；应在官方持久 helper 对比下重新测量。
- **已实施优化（2026-12-15）**：
  1. **PTC 单次调用复用窗口解析**：`getState` 与 `ensureSnapshot` 通过 `AsyncLocalStorage`（现集中在 `lib/request-scope.js withPrefetchedWindows`；当时位于 `lib/observe/target.js`）把同一份原始窗口列表传给 `screen_observe`，跳过 `pickObserveTarget` 的重复 `list_windows`；普通工具调用路径不变，overlay/shell/错误语义保持。`getState` 的 `list_windows` 从 2 次降为 1 次（`list_apps` 1 次）；离线断言见 `tests/ptc.test.mjs` C19/C20。未新增公开参数/schema，未引入跨调用缓存。2026-12-15 复审后将请求作用域迁移到中性 `lib/request-scope.js` 并删除当时已无调用点的 `listWindowsFor` 死代码，语义与调用次数不变。
  2. **UIA sidecar 持久化**：`tools/uia-text.ps1` / `tools/uia-scroll.ps1` 改为按行 JSON 请求/响应的持久 sidecar（启动 `{"ready":true}`、Add-Type 只编译一次、`{"cmd":"shutdown"}` 可退出），`lib/ptc/native.js` 复用 `createPersistentSidecar`（单请求超时 kill+reset、空闲 120s、固定 argv/no shell），`index.js` apply 与 `lib/ops.js` stop 调用 `stopNativeUia()` 清理。离线测试 `tests/ptc.test.mjs` K1–K16b 覆盖复用/超时/重置/停止；真机 L1 `select_text` 插件复跑冷启动 1908ms、后续 276/283ms（中位 283ms，修复前中位 1633ms）；`scroll` 3/3 PASS（见修复后复验）。

### 4.5 P5：visual 任务的模型循环（任务/夹具 + 模型行为；已修复夹具并验证）

- 证据（修复前）：L2 visual 官方 3/3 PASS（r3 `targetHits=2`）；插件复跑 r1 PASS（205.8s）、r3 PASS（51.3s）、r2 `ENV(timeout)`（362.4s、27 步、28 调用、`targetHits=4`、`targetMisses=0`、2 个工具错误）。
- 根因：夹具红方块点击只写状态 JSON，不更新可见 Status/画板文本；模型无法确认成功。官方 r3 也点击了两次；插件模型在“unverifiable + 先观察确认”的提示下反复 `screen_observe`/缩放/点击，直到 6 分钟上限。该结果不证明动作能力失败（oracle 命中），但证明任务/夹具缺少成功反馈且工具指引会放大模型循环。
- 修复与验证：`evals/lib/cu-compare-fixture.mjs` 红方块命中时更新可见 `Status.Text="TARGET-HIT"` 与 `state.status`（不改变几何/控件名）；`evals/probe-cu-compare-model.mjs` visual 提示说明命中反馈，oracle 改为恰好命中一次（`targetHits===1`）并记录 `hit/singleHit/targetMisses/status`。重跑 L2 visual 两臂各 3 轮（`opencode-go/deepseek-v4.1-flash`，6 分钟超时）：官方 3/3 PASS（149.8/71.4/57.5s，中位 71.4s；均 `targetHits=1, status=TARGET-HIT`）；插件 3/3 PASS（42.5/42.7/39.3s，中位 42.5s；均 `targetHits=1, status=TARGET-HIT`）；无超时/ENV。

### 4.6 测试缺口与经验

- **真实驱动行为未被离线桩覆盖**：`delivery.failures`/`action.echo`/`human.click`/`action-bounds` 均替换 `cuaDeliver` 或 driver；`delivery-chain` 虽用真实 `cuaDeliver`，但 D 仅覆盖无 `element_token` 的 payload。已把真实 0.52.13 press_key background raw 响应固化到 `tests/fixtures/driver/shapes.json`，并在 `delivery.foreground`/`delivery.failures`/`delivery-chain`/`ptc`/`trajectory` 分别断言投递结果与回执分类。
- **真机 e2e 缺少“动作副作用精确一次”断言**：`live-action.e2e` 没有 click/submit 计数；本对比的 fixture `submits/clicks` oracle 立刻暴露重复。后续主真机探针应加入按钮计数与重复调用检查（`actionGuard` 不能替代投递链内部的幂等断言）；P1/P2 已在 L1 `element_actions`/`background_click`/`background_text` 的 fixture 计数中验证精确一次。
- **顺序断言缺失**：已补 `tests/action.echo.mjs` E19c/E19d/E30b 与 `tests/ptc.test.mjs` C7d/C7e：`set_value`/`type_text` 内部回读后显式 `screen_observe`/`getState(showDiff:true)` 必须报告变化，下一次显式观察再提交基线。
- **轨迹摘要信息不足**：`driverValue()` 现记录结构化 `escalation`（截断）与 `hasHint/hasSummary` 布尔；`hint/summary` 原文因可能含输入内容不落轨迹，由 `tests/trajectory.test.mjs` T19 断言。

### 4.7 官方 CUA 在本次环境中的行为差异（非本插件缺陷）

- 官方 `background_click` WPF 子项 `clicks=0`（`dispatched:true`）；官方文档已声明 PostMessage 后台鼠标不支持 WPF/WinUI/UWP；WinForms 子项 `clicks=1`。
- 官方 `show` 可恢复最小化窗口，但 `app.activate()` 三轮均返回 `FOREGROUND_DENIED: Windows refused foreground access`，目标未到前台；插件前台激活三轮成功。该差异受 Windows 前台锁与当前桌面状态影响，按实测记录。
- 官方 API 无窗口标题全局发现：模型通过 `listApps` + 逐应用 `getApp/getWindows` 定位，触发 10–11 次应用授权（本探针用临时 consent 插件自动批准）；真实交互会形成多次授权提示。

### 4.8 探针/环境修正（不计入产品缺陷）

- 夹具滚动项点击 handler 初版未写 `state.status`，导致 oracle 误判；已修正字段并重跑 scroll 全部 6 格。
- cua-driver daemon 在原始 L2 后段停止（`autostart status: registered (not running)`），导致插件视觉 r1 报“守护进程未运行/权限被拒绝”；已执行 `cua-driver autostart kick`，并在 L2 探针每次插件臂运行前/后检查 daemon 状态，异常归为 `ENV(driver_daemon)`，不写成 pass。
- 模型请求/驱动超时原实现丢弃 partial events；已修改 `host-probe.mjs` 保留超时输出，并在 L2 记为 `ENV(timeout)`（form official r3 首次超时已复跑通过；visual plugin 原始超时/受 daemon 影响的轮次按复跑结果评估）。

## 5. 边界与公平性说明

- **L2 汇总（修复前工作树；合并原始报告与修正后的复跑）**：form 官方 3/3 PASS、插件 3/3 PASS（但均 `submits=2`）；scroll 官方 3/3 PASS、插件 3/3 PASS；visual 官方 3/3 PASS、插件 2 PASS + 1 ENV(timeout，目标已命中 4 次)。官方每次运行产生 10–11 次 auto-consent 批准、0–1 个模型工具错误；插件 0 consent，visual r2 有 2 个工具错误。插件在 form/scroll 上墙钟更短、步数与 token 更少；官方 visual 更快更稳。
- 官方臂通过临时 headless profile + 自动授权插件运行，未比较 Web 权限卡、预览、动画、会话面板等 UI 体验；`cua-mcp` 的 L1 配置开启系统输入并与插件能力对等配置；官方默认关闭系统输入/应用的差异在本文配置中明确记录，不当作能力缺陷。
- 官方 `background_click` WPF 失败与官方文档“PostMessage 鼠标不支持 WPF/WinUI/UWP”一致；插件 `background_*` 的重复点击来自默认 auto 升级策略，不是外部干扰（修复前数据；§4.1 已修）。
- 修复前视觉任务夹具的红方块点击没有可见文本反馈，模型无法通过 Status 确认成功，导致多次点击与循环（官方 r3 hits=2；插件 r2 hits=4 后 6 分钟超时）；这是任务/夹具设计限制，不把超时写成 PASS，也不把目标命中写成整任务完成。修复夹具（命中更新可见 Status=`TARGET-HIT`）与 oracle（恰好命中一次）后重跑：官方与插件各 3/3 PASS 且均 `targetHits=1`，无超时/ENV（官方中位 71.4s、插件 42.5s）。
- 单机脏桌面、无提权、无多显示器/远程桌面/跨 IL；n=3 仅作方向性实测，模型采样与桌面状态会带来方差。模型路由偶发 6 分钟超时、cua-driver daemon 中途停止均按 ENV 记录并复跑，不混入产品能力失败。
- 本机 `~/.dsh` 与全局 npm 包未修改；所有 DSH_HOME/profile/helper 副本/fixture 都在临时目录；测量报告不进入仓库（`evals/headless-runs/` 已 gitignore，本次报告在 `%TEMP%`：`cu-compare-l1-full.json`、`cu-compare-l2-full.json`、`cu-compare-l2-rerun-*.json`、`cu-compare-l2-combined.json`、`cu-compare-l1-postfix.json`、`cu-compare-l2-postfix-form-plugin.json`、`cu-compare-l1-p2p3-fix.json`、`cu-compare-l1-p4-sidecar.json`、`cu-compare-l1-fix-official.json`、`cu-compare-l1-fix-plugin.json`、`cu-compare-l2-visual-fix-official.json`、`cu-compare-l2-visual-fix-plugin.json`）。

## 6. 修复后复验（2026-12-15）

### 6.1 全量 L1（17 用例 × 单臂 × 3 轮；报告 `%TEMP%/cu-compare-l1-fix-official.json` / `cu-compare-l1-fix-plugin.json`）

- 官方：**16/17 PASS**（仅 `background_click` WPF 子项 3/3 FAIL，与官方 PostMessage 鼠标不支持 WPF/WinUI 一致；`show_activate` 本轮 3/3 PASS，修复前 FOREGROUND_DENIED 归因桌面前台状态/方差）；54 fixture 精确关闭、`forced=0`；剪贴板 2/3 恢复（1 个原始内容非文本未恢复，如实记录）。
- 插件：**17/17 PASS**（`element_actions` 3/3 `submits=1`；`background_click` WPF/WinForms 3/3 `clicks=1`；`background_text` 3/3 `keyReceiptOk=true`、`keyEvents=1`；`ax_diff` 3/3 `changed=true`；`select_text` 3/3 `selectedText=BETA`；`scroll`/`drag`/`paste`/`system_input`/`input_gap`/`coordinate_click`/`show_activate`/`error_semantics` 均 PASS）；54 fixture 精确关闭、`forced=0`；剪贴板 3/3 恢复。
- 关键耗时（中位，ms；修复前插件 → 修复后插件；同轮官方修复后对照）：

| 用例 | 官方 post | 插件 pre | 插件 post | 说明 |
|---|---|---|---|---|
| ax_full | 986.4 | 6156.6 | 4825.7 | 预取/调用数下降 |
| element_actions | 1632.7 | 22426.7 (FAIL 重复提交) | 17639.9 (PASS submits=1) | P1 修复后无重复执行 |
| background_text | 846.9 | 21926.9 (回执错误) | 19449.2 (PASS keyReceiptOk) | P2 修复 |
| background_click | 633.9 (FAIL WPF) | 12333.8 (FAIL 双击) | 8752 (PASS clicks=1) | P1 修复 |
| ax_diff | 897.3 | 5501.7 (changed=false) | 6626.8 (PASS changed=true) | P3 修复（全量轮次受桌面/负载方差） |
| select_text | 55.9 | 1632.9 | 303.6 | 持久 UIA sidecar 复用（定向跑 283.4ms） |
| paste | 1357.4 | 21417.1 | 20160.4 | 仍受单次 CLI spawn 主导 |
| coordinate_click | 1645.4 | 32836.7 | 36167.4 | 方差/残余结构成本，未宣称追平 |

- 说明：全量插件臂运行期间有文档编辑/离线门禁并发，单次延迟仅作方向性；P2/P3 定向跑（`cu-compare-l1-p2p3-fix.json`）与 P4 sidecar 定向跑（`cu-compare-l1-p4-sidecar.json`）在不并发负载下得到 background_text 中位 19.1s、ax_diff 5.06s、select_text 283.4ms；不把修复后的单项改善推广为整体性能追平官方（官方持久 helper + named pipe 结构优势仍在）。

### 6.2 P5 visual L2 复验（同宿主/模型，报告 `%TEMP%/cu-compare-l2-visual-fix-*.json`）

- 官方：**3/3 PASS**，wall 149.76/71.41/57.51s（中位 71.4s），每轮 `targetHits=1,targetMisses=0,status="TARGET-HIT"`，11 consents/轮。
- 插件：**3/3 PASS**，wall 42.45/42.73/39.25s（中位 42.5s），每轮 `targetHits=1,targetMisses=0,status="TARGET-HIT"`，0 consent。
- 两臂均无 ENV/timeout；夹具精确 HWND/PID 关闭。

### 6.3 离线与残余边界

- 测试/门禁（P2–P5 修复后、优化前）：`npm test` 37 套/1205 项（0 失败）、语法 97/97、`docs:check` 16 项、pack 106 文件；P4 残余为每次驱动调用 spawn CLI（未引入假持久协议），P2/P3 语义与文档已同步。本轮优化后见 §7。
- 真机 `probe-uia-text.mjs` 持久协议复跑 **8/8 PASS**；无残留 UIA sidecar PowerShell 进程；未 commit/push/tag/publish。

## 7. 优化后复验（2026-12-15，0.7.0 后未发布工作树）

> 本节只记录优化后的插件单臂数据；官方臂不重跑。测量脚本：[probe-plugin-perf.mjs](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/probe-plugin-perf.mjs)（`evals/` 不进 npm 包）。默认配置指 `lib/config.js` 默认值（`passwordScan:auto`、`actionGuard:on`、`observeDedup:summary`、`maxElements:120`、`ptcBridge:off`）；`default-ptc` 仅额外打开 `ptcBridge`；`ablation` 为原对比探针的消融配置（`passwordScan/actionGuard/observeDedup:off`、`maxElements:300`、`ptcBridge:on`）。报告在 `%TEMP%`：`cu-plugin-perf-before.json`、`cu-plugin-perf-before-instrumented.json`、`cu-plugin-perf-after-final.json`、`cu-plugin-perf-after-instrumented.json`。

### 7.1 优化项

1. **驱动持久 MCP transport**：Windows 上默认通过官方 `cua-driver mcp --socket \\.\pipe\cua-driver` 的 stdio JSON-RPC 调用，复用同一驱动进程；初始化/旧驱动（0.23.2 无 `mcp`）失败自动回退每次 `call` 的 CLI，`CUA_DRIVER_TRANSPORT=cli` 可强制旧路径。MCP 的 image content block 归一化为 CLI 的 `screenshot_png_b64`/`screenshot_mime_type`。
2. **密码扫描持久 sidecar**：`tools/uia-password-scan.ps1` 改为启动一次 `Add-Type` + 逐行 JSON；`lib/passwordScan.js` 复用 `createPersistentSidecar`，失败/超时仍返回 `null`，`apply`/`computer_stop` 调用 `stopPasswordScan()`。
3. **PTC 请求作用域**：`computer_cua` 单次调用内共享并并行 `list_apps`/`list_windows`；`getApp` 不再二次 `appRecord`；`launch` 后失效缓存；不跨调用缓存。
4. **坐标动作链**：`bringToFrontAndRun` 在 `previous_fg_hwnd == 目标 window_id` 时跳过“恢复自己”；坐标点击的装饰性 `move_cursor` 与 capture-only 并行发起（click 前都完成；capture 失败仍阻断）。
5. **输入焦点 settle**：MCP 把点击降到百毫秒级后，WPF 上 rapid click→无功 type 实测丢前缀（`BG-OK` 变 `-OK`）；无 element 的输入若同窗口 1s 内刚点击，最多等 300ms 让焦点建立（只影响该窄路径）。

### 7.2 延迟（同一台 Windows 11 / 0.52.13 / 3 轮中位）

| 用例 | default 前 | default 后 | 变化 |
|---|---:|---:|---:|
| ax_full | 4,543ms | **762ms** | −83% |
| ax_repeat（同窗口两次） | 9,288ms | **1,366ms** | −85% |
| native screenshot | 4,775ms | **749ms** | −84% |
| element_actions（`submits=1`） | 16,564ms | **2,955ms** | −82% |
| background_click（WPF） | 7,579ms | **1,689ms** | −78% |
| background_text（WPF） | 10,588ms | **1,913ms** | −82% |
| coordinate_click（含 activate） | 14,351ms | **1,541ms** | −89% |

| PTC / default-ptc | 前 | 后 | 变化 |
|---|---:|---:|---:|
| ptc_getState | 7,014ms | **2,109ms** | −70% |
| ptc_click | 10,903ms | **2,131ms** | −80% |
| ptc_typeText | 16,193ms | **3,853ms** | −76% |
| ptc_selectText | 26,070ms | **8,102ms** | −69% |
| ptc_paste | 24,002ms | **5,021ms** | −79% |

消融配置同样受益：`ax_full` 2,684→434ms、`element_actions` 14,796→2,531ms、`coordinate_click` 15,352→1,040ms、`ptc_getState` 6,214→2,536ms、`ptc_selectText` 25,326→7,852ms（均 3/3 PASS）。以上是单机、脏桌面、n=3 的方向性数据，不构成对其他机器/驱动版本的承诺；`background_text` 包含 300ms settle，仍比优化前快约 5.5 倍。

### 7.3 驱动调用分解与精确一次

- instrumented 轮次（每用例 1 轮）中，驱动调用次数大多不变（MCP 的收益主要是消除每次调用 spawn，而不是减少语义动作）；`coordinate_click` 从 **9→8** 次（`bring_to_front` 3→2），`ptc_paste` 从 **15→14** 次（`bring_to_front` 3→2），与“previous==目标时跳过恢复”一致。
- 精确一次：优化后 `element_actions` `submits=1`、`background_click` `clicks=1`、`coordinate_click` `clicks=1`（probe 72/72 PASS，cleanupFailures=0）；`probe-cu-compare` 选定插件用例 3/3 PASS；`live-action.e2e 3` **33/33**；`probe-safety-runtime` **13/13**；`probe-ptc-live --case paste` **8/8**、`--case inputgap` **8/8**；`verify-runtime` 在 MCP 与 `CUA_DRIVER_TRANSPORT=cli` 两种 transport 下均 **18/18**。

### 7.4 驱动持久连接结论（0.52.13）

- 实测 `cua-driver platform 0.52.13` 公开支持 `mcp`（stdio JSON-RPC）、`serve`/`--socket`（默认 Windows 命名管道 `\\.\pipe\cua-driver`）与 `call --socket`；本实现只依赖该公开协议，不逆向内部 daemon IPC。0.23.2 无 `mcp` 时按初始化失败自动回退 CLI（离线 fake 覆盖 + 真机 `CUA_DRIVER_TRANSPORT=cli` 18/18）。
- 0.52.13 MCP transport lease 会拒绝复用被旧 transport 占用的 `session` 标签（`session_unavailable`）；默认 `CUA_SESSION` 改为按进程生成 `dsh-win-computer-use-<pid>`（仍可被 `CUA_SESSION` 覆盖），避免跨插件进程/历史会话冲突。MCP 子进程由 `apply`/`verify-runtime` 显式收尾；CLI 每次调用的残余成本仍是 fallback/旧驱动路径的结构性边界。

## 8. 2026-12-15 二次复跑（当前未提交工作树）

> 触发：用户要求重跑对比测试与发布前测试。环境：Windows 11 x64、Node v24.22.3、dsh 0.3.0-rc.2、cua-driver 0.52.13、`opencode-go/deepseek-v4.1-flash`（key 仅子进程 env）。桌面存在用户 `无标题 - Notepad`（HWND 35395202 / PID 48220），全程未关闭/未按进程名杀。完整门禁记录见 [EVIDENCE §59](EVIDENCE.md)。

### 8.1 L1 确定性矩阵（17 用例 × 双臂 × 3 轮）

| 臂 | 结果 | 失败/异常说明 |
|---|---|---|
| 本插件 | **17/17 PASS**（全部 3/3） | 无 |
| 官方 CUA | **15/17 PASS** | `background_click` 0/3：WPF 后台鼠标已知限制（WinForms 通过）；`show_activate` 0/3：桌面前台停留在用户 Notepad（`fg=35395202`），官方 activate 未使 fixture 前台；插件对应项 3/3 PASS |

- 清理：**108 个 fixture 全部精确关闭**、`forcedExactPid=0`、剪贴板 **6/6** 恢复；残留 helper/MCP 进程检查干净。
- 结论：插件臂与修复后基线一致；官方 `show_activate` 的失败随桌面前台状态变化，是环境方差，不改写为插件差异，也不覆盖 §6.1 干净环境 16/17 的历史记录。

### 8.2 L2 同模型端到端（form/scroll/visual × 双臂 × 3 轮）

| 任务 | 官方 | 插件 | 插件收益（中位） |
|---|---|---|---|
| form | 3/3 PASS，95.6s / 10 steps / 9 calls | **3/3 PASS，35.9s / 6 steps / 5 calls** | wall −62%，steps −40% |
| scroll | 3/3 PASS，155.3s / 15 steps / 14 calls | **3/3 PASS，54.7s / 8 steps / 7 calls** | wall −65%，steps −47% |
| visual | 3/3 PASS，91.2s / 9 steps / 8 calls | **3/3 PASS，31.7s / 4 steps / 3 calls** | wall −65%，steps −56% |

- 合计：两臂各 **9/9 PASS**，无 ENV/timeout；18 个 fixture 全部精确关闭、`forcedExactPid=0`、`fatal=null`。
- 授权交互：官方 13 次 auto-consent/轮，插件 0 次/轮（探针临时 consent 自动批准，仅用于对齐能力）。
- 模型消耗方向：插件 steps/calls 更低、输入 token 更少；详细 usage 见 `%TEMP%/cu-compare-l2-rerun.json`（不入库）。

### 8.3 边界与未计入 pass 项

- 本轮 L1/L2 只覆盖自建 WPF/WinForms fixture；不比较 Web 权限卡/预览/动画 UI，也不覆盖多显示器/跨 IL/远程桌面。
- 单机脏桌面、n=3 仅作方向性；官方 `show_activate` 失败与用户 Notepad 前台相关，官方 `background_click` 为已知 WPF 限制。
- eval oracle 默认 S4/全量因用户 Notepad 运行被 TabState 备份保护阻塞，`--isolation dirty` 替代跑为 13 PASS + t13 SKIP + 2 ENV + 1 FAIL（t23 cleanup dirty），未计入 pass；详见 EVIDENCE §59 与 [VERIFICATION](../VERIFICATION.md) §1.1。
- 本次未 commit / push / tag / npm publish / 部署。
