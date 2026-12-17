# ENHANCEMENTS-AB — 增强能力真实模型 A/B 与耗时测量

> 目的：把 2026-12-17 对新增增强能力的耗时与真实模型 A/B 测量整理成一份可读、可复现的评测报告，明确哪些收益已被量化、哪些没有。
> 读者：维护者、评测者、集成者、需要决定是否开启可选能力的部署者。
> 状态：评测报告（2026-12-17 工作树，`0.9.0` 后未发布改动；每臂 n=3；单模型/单 fixture 方向性结果，不是默认行为承诺）。逐轮原始记录见 [EVIDENCE §72](EVIDENCE.md)，当前验证矩阵见 [VERIFICATION](../VERIFICATION.md)，测试方法见 [TESTING](TESTING.md)。
> 相关：[TOOLS](TOOLS.md)（参数契约）· [CONFIGURATION](CONFIGURATION.md)（开关与默认值）· [DESIGN-PRINCIPLES](DESIGN-PRINCIPLES.md)（功能准入与默认姿态）· [CU-COMPARE](CU-COMPARE.md)（与官方 Computer Use 的对比方法）· [evals/README](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/README.md)（探针入口，不进入 npm 包）。

## 1. 结论摘要

| 能力 | 实测收益 | 实测代价 / 风险 | 建议 |
|---|---|---|---|
| OCR（`screen_observe ocr:true`） | WinRT OCR 真机可读出 fixture 文本；稀疏 UIA 时可自动补观察 | 热态 **+49.5 ms（+34.0%）**；首次冷启动 **1.23 s**（sidecar 启动 + OCR） | 默认 `visualEnhance:off`；需要 OCR 时开启 `auto`，接受冷启动或仅对稀疏树按需使用 |
| 像素区域（`verify_region`） | 可量化 `changedPixels/totalPixels/ratio/bounds`；真机判定 `changed` 与 `region_changed` 收敛 | 像素 helper 热态 **29.6 ms**、冷启动 **1.25 s**；比较不可用时只报 `unavailable`，不改变动作回执 | 默认 off；作为动作后的区域验证补充，需先建立基线（失败/越界在派发前拒绝） |
| SoM 标注（`annotate:true`） | 本次 4×4 色块任务 **plain 3/3 vs annotate 3/3**，未见准确率提升 | 热态 **+144.1 ms（+110.8%）**，冷启动 **1.40 s**；模型侧 wall **+622%**、billable tokens **+379%**、output tokens 约 **56×**（annotate 臂额外 zoom/多次观察） | **保持默认 off**；当前标注在简单均匀网格上未证明价值，先优化标注可读性/适用场景再评估 |
| `detail:"compact"` + `max_nodes:32` | 大 AX 树工具结果字符 **-71.6%**，未缓存输入 token **-32.4%**，billable **-31.1%**；检索 **3/3 vs 3/3** | 全 prompt 合计仅 **-7.6%**（固定 system/tools 前缀与缓存占主导）；wall 无显著下降 | 大 UI/上下文紧张时优先用有界观察；默认参数不变 |
| `computer_batch`（`batchMode:on`） | 3 步任务：模型 steps **-50%**、工具调用 **-60%**、wall **-36.9%**、prompt tokens 合计 **-53.7%**；任务 **3/3 vs 3/3** | 需显式 `batchMode:on`、明确的 dispatcher 路由引导；真机 `set_value`/`click` 为 `unverifiable`，任务需 `allow_unverified:true`；默认仍 off | 适合确定性多步序列且能接受无效化确认语义；默认保持 off |

## 2. 测试环境与方法

### 2.1 环境

- OS：Windows 11 x64（live dirty desktop）
- Node：v24.22.3；dsh：0.3.0-rc.3；cua-driver：0.52.13
- 真实模型路由：`opencode-go` / `deepseek-v4.1-flash`
- 凭据：运行时从本地 ZCode `provider_config.json` 的 `opencode go 6649` 规则读取并仅注入子进程环境变量；**不打印、不写入报告、不写入 overlay/临时目录**。
- 插件版本：`0.9.0` + 本轮未发布工作树改动（`visualEnhance`/`batchMode` 等默认 off，模型 A/B 中按实验需要显式启用）。

### 2.2 fixture 与 A/B 设计

模型 A/B 由 `evals/probe-enhancements-ab.mjs` 驱动，经临时 `DSH_HOME`/profile + `dsh --profile ... --patch ... --json` 执行真实模型任务；每轮新建自建 WinForms fixture，oracle 读取 fixture 状态文件；每臂 3 轮、交替臂序；每轮结束按精确 HWND/PID 清理。

| 实验 | fixture | 任务 / 对比臂 | oracle |
|---|---|---|---|
| `perf` | 带大号文本与按钮的 WinForms 窗口 | 无模型：`native` vs `native+ocr`、`ax` vs `ax+annotate`、像素 helper baseline+compare；测冷启动首次与 5 次热样本中位 | 工具结果/helper 成功状态 |
| `som` | 4×4 无标签色块按钮（16 个同形按钮，唯一绿色，位置随轮换） | plain：`screen_observe(mode:"native")`；annotate：`screen_observe(mode:"native", annotate:true)` 并以红框编号点击 | `greenHits=1, wrongClicks=0, status=HIT-GREEN` |
| `tree` | 100 按钮大 AX 树（`TARGET-7K2` 位置轮流 0/7/15/23） | full：默认 `screen_observe(mode:"ax")`；bounded：`screen_observe(mode:"ax", detail:"compact", max_nodes=32)`；只回答编号不点击 | 回复 `DONE:<编号>` 等于目标元素编号 |
| `batch` | Input + Submit + ClickMe + 状态 | sequential：逐步 `computer_set_value`/`computer_click`；batch：观察后一次 `computer_do({action:"call",tool:"computer_batch",args:{...,allow_unverified:true,steps:[...]}})` | `text=BATCH-7K2, submits=1, clicks=1, status=DONE:BATCH-7K2` |

说明：A/B 是**指导式 A/B**——prompt 明确告知模型应使用的观察参数或 `computer_batch` 路由（该工具是隐藏工具，需经 dispatcher）；因此测量的是“按指导使用该能力”的端到端效果，不是模型盲发现能力的概率。`perf` 的 `verify_region` 采用 helper 直接基线+比较计时（不含 click 本身）。

### 2.3 复现命令

```bash
# 1) 本地耗时（无模型，约 5–10 秒）
node evals/probe-enhancements-ab.mjs --modes perf --perf-samples 5 --out %TEMP%/enh-ab-perf.json

# 2) 真实模型 A/B（每次 3 轮/臂；需本地 ZCode opencode-go 规则）
node evals/probe-enhancements-ab.mjs --modes som --rounds 3 --timeout-min 4 --out %TEMP%/enh-ab-som.json
node evals/probe-enhancements-ab.mjs --modes tree --rounds 3 --timeout-min 4 --out %TEMP%/enh-ab-tree.json
node evals/probe-enhancements-ab.mjs --modes batch --rounds 3 --timeout-min 4 --out %TEMP%/enh-ab-batch.json
```

报告写 `%TEMP%` 或 gitignored 目录；不要提交含本地路径/凭据的报告。探针会创建自建窗口并以精确 HWND/PID 关闭（不使用按进程名杀）。

### 2.4 Provider 环境与重试

测量期间 `opencode-go` 端点出现间歇网络错误：`ECONNRESET`、10 秒连接超时（`UND_ERR_CONNECT_TIMEOUT`）以及一次 `content_filter`。探针自动重试（最多 5 次，1.5s×attempt 退避）并**剔除 ENV 尝试**；`b` 报告记录 8 次 ENV 尝试，最终每臂有效 n=3。一次 sequential 探索轮也因 `content_filter` 被剔除并由干净轮补齐。

## 3. 测量结果

### 3.1 OCR / 像素 / SoM 标注耗时（`perf`，无模型）

最新一次完整 `perf` 报告（5 个热样本）：

| 测量 | 冷启动首次 | 热中位（范围） | 相对基线 |
|---|---:|---:|---:|
| `screen_observe(mode:native)` | — | **145.6 ms**（139.9–156.1） | 基线 |
| `screen_observe(mode:native, ocr:true)` | **1229.4 ms** | **195.1 ms**（193.4–206.0） | **+49.5 ms（+34.0%）** |
| `screen_observe(mode:ax)` | — | **130.0 ms**（123.0–141.4） | 基线 |
| `screen_observe(mode:ax, annotate:true)` | **1396.0 ms** | **274.1 ms**（230.4–279.0） | **+144.1 ms（+110.8%）** |
| 像素 helper（`capture_before`+`compare_after`） | **1245.0 ms** | **29.6 ms**（26.7–33.0） | ≈`verify_region` 附加工作（不含 click） |

复测一次（另一份 `perf` 报告）结果接近：native 151.7 ms、OCR 热 198.1 ms（+46.4 ms）、冷 1237.1 ms；ax 129 ms、annotate 热 220.1 ms（+91.1 ms）、冷 1343.7 ms；像素 helper 热 33.0 ms、冷 1077.8 ms。

- 冷启动成本来自 PowerShell/`Add-Type`/WinRT/System.Drawing 初始化与 sidecar 首次请求；OCR/像素 helper 为持久 sidecar，热态增量小。
- `perf` 中 OCR 读到 2 行文本（`AB-PERF...` 标题/标签）；annotate 在当前 fixture 返回 6 个标注框（含标题栏等）；像素 helper 比较状态 `unchanged`（无动作前后变化）。

### 3.2 SoM 对模型准确率与成本的影响（`som`，3 轮/臂）

| 指标（中位，n=3/臂） | plain（native 截图） | annotate（native+annotate:true） | 变化 |
|---|---:|---:|---:|
| 任务成功率 | **3/3** | **3/3** | 无提升 |
| 模型请求 steps | 3 | 7 | +133.3% |
| 工具调用次数 | 2 | 6 | +200% |
| wall 时间（含 dsh 启动） | **18.89 s**（18.55–22.14） | **136.39 s**（55.01–193.56） | **+622.0%（+117.5 s）** |
| 首次 observe 结果字符 | 1054 | 1727 | +63.9% |
| 未缓存 `usage.inputTokens` | 3968 | 6856 | +72.8% |
| `promptTokensTotal`（各步合计） | 27,889 | 55,523 | +99.1% |
| `billableTokens`（input+output+cacheWrite） | 4,178 | 20,018 | **+379.1%** |
| `outputTokens` | 233 | 13,162 | **+5548.9%** |
| 单步最大 prompt tokens | 9,881 | 25,450 | +157.6% |

逐轮观察：

| 臂 / 轮 | 结果 | wall | steps | tools | output tokens | 备注 |
|---|---|---:|---:|---:|---:|---|
| plain r1/r2/r3 | pass/pass/pass | 18.89/22.14/18.55 s | 3/3/3 | 2/2/2 | 177/279/233 | 观察后按元素编号直接点击 |
| annotate r1 | pass | 55.01 s | 3 | 2 | 624 | 观察+点击 |
| annotate r2 | pass | 136.39 s | 7 | 6 | 13,162 | 额外 `screen_zoom`×3、重复观察等 |
| annotate r3 | pass | 193.56 s | 10 | 9 | 22,147 | 额外 `screen_zoom`/`catalog`/重复观察等 |

**解读**：在该简单 4×4 均匀网格任务上，plain 模型已能通过 AX 坐标与 native 截图映射到目标；annotate 臂并未提升成功率，反而出现大量额外推理/验证调用，显著推高成本与耗时。该结果**只说明当前标注实现/该任务/该模型下默认 off 合理**，不能外推为所有视觉任务无收益。后续若要启用 SoM，应先改进标注可读性（如更大字号/更清晰编号/只标必要元素），并在更复杂视觉任务上重测。

早期被中止的探索运行中，一条 SoM `plain` 有效轮曾 `wrongClicks=1`（未计入上表正式 n=3），提示 n=3 对准确率差异的统计力很有限；报告中的失败样本已保留在 `%TEMP%` 临时文件中，不写入仓库。

### 3.3 `detail` + `max_nodes` 的 token 降幅（`tree`，3 轮/臂）

| 指标（中位，n=3/臂） | full（默认 detail/数量） | bounded（`detail:"compact", max_nodes:32`） | 变化 |
|---|---:|---:|---:|
| 检索正确率（目标位置 0/7/15） | **3/3** | **3/3** | 无损失 |
| 首次 observe 结果字符 | 3696 | 1050 | **-71.6%** |
| 未缓存 `usage.inputTokens` | 4465 | 3020 | **-32.4%** |
| `billableTokens` | 4536 | 3125 | **-31.1%** |
| 单步最大 prompt tokens | 10,519 | 9,073 | -13.7% |
| `promptTokensTotal` 各步合计 | 18,930 | 17,485 | -7.6% |
| `outputTokens` | 71 | 105 | +47.9%（绝对 +34） |
| wall 时间 | 14.58 s | 15.55 s | +6.7%（<1 s，噪声） |

逐轮观察：

| 臂 / 轮 | 结果 | wall | observe 字符 | 未缓存 input | billable | prompt 合计 |
|---|---|---:|---:|---:|---:|---:|
| full r1/r2/r3 | pass/pass/pass（0/7/15） | 14.58/14.56/16.01 s | 3701/3696/3696 | 4479/3044/4465 | 4552/3115/4536 | 18,944/18,930/18,930 |
| bounded r1/r2/r3 | pass/pass/pass（0/7/15） | 15.55/14.38/16.39 s | 1050/1050/1050 | 3020/3020/1599 | 3125/3125/1802 | 17,485/17,485/17,485 |

**解读**：字符与计费 token 降幅明确，且目标在 32 个节点上限内时准确率不变；总 prompt 合计降幅较小是因为 system/tools 固定前缀较大且 provider 缓存命中。`detail` 与 `max_nodes` 为联合臂，未拆分单独贡献；`max_nodes` 按展示元素截断，超过上限的目标会被截掉，使用时应按任务调整 `max_nodes`/先确认目标范围。

### 3.4 `computer_batch` 对模型轮次与 wall time 的影响（`batch`，3 轮/臂）

| 指标（中位，n=3/臂） | sequential（逐步） | computer_batch（单次） | 变化 |
|---|---:|---:|---:|
| 任务成功率 | **3/3** | **3/3** | 无损失 |
| 模型请求 steps | 6 | 3 | **-50.0%** |
| 工具调用次数 | 5 | 2 | **-60.0%** |
| wall 时间（含 dsh 启动） | **25.84 s**（25.42–45.46） | **16.30 s**（16.10–18.50） | **-36.9%（-9.54 s）** |
| `promptTokensTotal` | 57,462 | 26,619 | **-53.7%** |
| `billableTokens` | 4,155 | 3,415 | **-17.8%** |
| `outputTokens` | 656 | 213 | **-67.5%** |
| 未缓存 `inputTokens` | 3,556 | 3,202 | -10.0% |
| 单步最大 prompt tokens | 10,702 | 9,179 | -14.2% |
| observe 结果总字符 | 1808 | 778 | -57.0% |

逐轮观察：

| 臂 / 轮 | 结果 | wall | steps | tools | observe 字符 | prompt 合计 | billable |
|---|---|---:|---:|---:|---:|---:|---:|
| sequential r1/r2/r3 | pass/pass/pass | 45.46/25.42/25.84 s | 7/6/6 | 6/5/5 | 2418/1616/1808 | 68,412/56,762/57,462 | 4771/4120/4155 |
| batch r1/r2/r3 | pass/pass/pass | 16.30/16.10/18.50 s | 3/3/3 | 2/2/2 | 777/778/778 | 26,616/26,632/26,619 | 1990/3435/3415 |

- 3/3 次 batch 调用回执均为 `批量完成：3/3 步`（`computer_set_value` 与两次 `computer_click` 在真实驱动下均为 `effect:unverifiable`，因此任务使用 `allow_unverified:true`；这是既定 opt-in 语义，不是静默放宽）。
- sequential 臂多出一次中间 `screen_observe` 和多轮模型请求；batch 臂按提示在观察后一次提交全部步骤。真实使用中 `allow_unverified` 应仅在确认允许 `unverifiable` 步骤继续时开启，否则默认严格模式会在该语义处停止。

## 4. 采用建议

1. **`detail`/`max_nodes`**：在大型 AX 树、上下文预算紧张时优先采用 `detail:"compact"` + 合适 `max_nodes`（需保证目标元素在上限内）；默认参数不变。
2. **`computer_batch`**：对确定性、顺序依赖少的 3+ 步动作序列可开启 `batchMode:on` 并使用批量；默认保持 off；提示中明确隐藏工具路由；若步骤可能产生 `unverifiable`，显式评估是否接受 `allow_unverified:true`，否则保留严格 fail-fast。
3. **OCR/像素验证**：保留默认 `visualEnhance:off`；在 Canvas/自绘/稀疏 UIA 需要读字或区域效果确认时按需开启 `auto`，并考虑首次 sidecar 冷启动（>1 s）及持久 helper 生命周期。
4. **SoM 标注**：当前不默认启用；先优化标注可读性（更大编号/少而清晰框）并在更难视觉任务上重测后再决定是否推荐。
5. 本次测量**不改变任何默认配置**：`visualEnhance:off`、`batchMode:off`、`imageDedup:off`、`hostWindowGuard:auto`。

本节的采用建议对应 [DESIGN-PRINCIPLES](DESIGN-PRINCIPLES.md) §5–§6 的准入与默认姿态原则：影响模型成本/决策的能力保持 opt-in，不因单次测量改变默认配置。

## 5. 异常、修复与限制

- **修复记录**：首次真实模型 `computer_batch` 运行暴露宿主对 `steps` 对象冻结，`lib/batch.js` 写入内部 `__supportsSnapshotId` 字段抛 `Cannot add property __supportsSnapshotId, object is not extensible`。已改为校验函数返回标志、不修改入参，并在 `tests/batch.test.mjs` 增加冻结对象回归（B2b）；离线检查基线由 1373 更新为 1374。
- **Provider 异常**：`opencode-go` 端点间歇性 `ECONNRESET`/10 秒连接超时/一次 `content_filter`；已自动重试并剔除 ENV，保留原始报告中的 `envAttempts` 计数。网络异常不属于模型/插件失败，也不计入 pass。
- **样本与外部效度**：每臂 n=3、单一模型/路由、自建 WinForms fixture、指导式 prompt；wall 含 dsh 启动与 fixture 之外的模型交互时间；token 统计来自 dsh 会话 `usage`（包含 reasoning/output），provider 缓存命中会显著影响 `promptTokensTotal` 与 `inputTokens`。因此结果用于方向性决策，不是大样本统计或所有应用的绝对承诺。
- **SoM 早期探索**：在正式 3 轮前，曾被中止的探索运行中有一次有效 plain 轮 `wrongClicks=1`，未计入正式 n=3；这进一步说明小样本准确率结论需谨慎。
- **清理**：33 条报告 run 的 fixture 清理全部 `closed=true`、`forcedExactPid=0`；收尾 `list_windows` 无 `AB-SOM/TREE/BATCH/PERF` 测试窗口；报告位于 `%TEMP%`，不入库、不进入 npm 包。

## 6. 原始数据与证据

| 文件（仅在测量机器 `%TEMP%`） | 内容 |
|---|---|
| `cu-enhancements-ab-2026-12-17.json` | 第一次全量运行：`perf`、`tree`（完整 3 轮）、`batch`（含 r2/r3）、`som`（部分受 ENV 影响） |
| `cu-enhancements-ab-2026-12-17b.json` | 重试运行：`perf`、`tree`（完整 3 轮）、`batch` sequential r1、`som` 部分轮 |
| `cu-enhancements-ab-som-2026-12-17.json` | 完整 SoM 3 轮/臂（本报告 §3.2 采用） |
| `enh-ab-perf-2026-12-17.json` | 首次单独 `perf` 耗时报告 |

汇总与逐轮记录见 [EVIDENCE §72](EVIDENCE.md)；当前工作树验证矩阵见 [VERIFICATION](../VERIFICATION.md) §1.8；探针源码见 `evals/probe-enhancements-ab.mjs`（不进入 npm 包）。
