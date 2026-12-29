# 测试与评测体系审计（01-test-suite-audit）

> 目的：只读审计测试/评测体系，定位“完整门禁超过 1 小时”和“部分测试实际报错/不稳定”的根因，并给出可执行优化路线。
> 范围：`package.json` 脚本、`tests/*`、`evals/*`（`verify-oracles` / `release-live` / `probe-cu-compare*` / `probe-plugin-perf` / `evals/lib/*`）、`docs/TESTING.md`、`evals/README.md`、`docs/EVIDENCE.md` §63–§105、`docs/CU-COMPARE.md`、`PUBLISH.md`、`MAINTAINING.md`、`.github/workflows/*`。
> 方法：静态阅读 + 读取 `evals/verify-runs/2026-12-29T03-39-50` 的 `summary.json` 与 284 个步骤 `*.json` 的 `dur` 字段（只读）；仅运行了只读静态检查 `node tests/syntax.check.mjs` / `docs.check.mjs` / `tasks.check.mjs` 计时。**未运行**任何真机/桌面/驱动/模型探针，未修改除本文件外的任何仓库文件。
> 口径：默认驱动 `cua-driver 0.87.0`（2026-12-29 切换，`docs/EVIDENCE.md:2434-2451`），工具面 25、配置键 39、离线 42 套 / 1512 项、评测任务 41（`tests/docs.facts.json`）。
> 证据标记：【实测】本次从日志/文件时间戳/命令实测得到；【证据】来自已提交文档记录；【估算】按代码结构推算（附置信度）；【事实】/【假设】明确区分。

---

## 1. 测试地图与耗时分解

### 1.1 分层总表

| 层 / 入口 | 规模 | 桌面 | 驱动 | 模型 | 网络 | 串行约束 | 最近耗时 | 来源 / 置信度 |
|---|---|---|---|---|---|---|---|---|
| 静态检查 `npm run check` | 语法 125 JS + `bash -n` 2 + `docs:check` 16 + tasks 907 | 否 | 否 | 否 | 否 | 无 | **14.1s**（syntax 13.4s + docs 0.5s + tasks 0.2s） | 【实测】2026-12-29 本机；高 |
| 离线 `npm test` | 42 套 / 1512 项（Windows；Linux 跳过 `notepad-tabs` 10 项，实际 1502） | 否 | 否（全部 stub） | 否 | 否 | 套件 `&&` 串行 | 估算 30–60s | 【估算】代码结构：绝大多数为纯 Node + EventEmitter 假子进程；`notepad-tabs` 唯一真 spawn PowerShell；无大 sleep（见 §2 R11）；置信度中 |
| `evals/release-live.mjs`（聚合真机） | 81 项 = runtime 18 + features 17 + safety 13 + notepad 33 | 是 | 是 | 否 | 仅 GLM 被 stub 禁用 | 单进程、单 fixture、单驱动会话串行 | **49.5s**（2026-12-18）→ **76.2s**（rc.1）；phase：runtime 2.8–5.5s、features 7.7–11.2s、safety 5.2–6.1s、notepad 29.8–47.4s | 【证据】`docs/EVIDENCE.md:1887,1908,1951,1987,2013`；高 |
| `verify-runtime.mjs` 单跑 | 18 项（只读） | 是 | 是 | 否 | 否 | 只读选窗（最多 8 个候选 × 2s 超时） | 旧记录 7.7s；0.87 门禁仅记录 18/18 | 【证据】`docs/EVIDENCE.md:1890,2440`；中 |
| `evals/verify-oracles.mjs` 全量 | 41 任务 / 284 次 PowerShell 调用 | 是（浏览器/Office/Paint/Explorer/计算器/Notepad） | 否（完全不经插件/驱动） | 否 | t13 真实外网 | 严格串行；clean 任务需 TabState backup 且要求**无 Notepad 进程** | **15.8 min**（945.9s wall；步骤 `dur` 合计 873.3s） | 【实测】`evals/verify-runs/2026-12-29T03-39-50/summary.json` + 步骤 json 时间戳；高 |
| `probe-plugin-perf.mjs` default,ablation ×3 | 12 用例 × 2 profile × 3 轮 = **72 run** | 是 | 是 | 否 | 否 | 串行；每个 run 新建并关闭 1 个 WPF fixture（共 72 个） | 约 **5 min**（用户观测；`docs/EVIDENCE.md:2449` 仅记 72/72） | 【证据】+【估算】；中 |
| `probe-cu-compare.mjs`（L1） | 17 用例 × 2 臂 × 3 轮 = 102 arm-run；**108 个 fixture**（+6 个关闭窗口子用例） | 是 | 是 | 否 | 否 | 串行、每轮双臂交替；真实桌面输入会污染 | **约 17.5 min**（alpha.1 全量 12:56:55Z–13:14:25Z）；0.87 门禁用户观测 ~15 min | 【证据】`docs/EVIDENCE.md:1962`；高 |
| `probe-cu-compare-model.mjs`（L2 默认三任务） | 3 任务 × 2 臂 × 3 轮 = 18 run | 是 | 是 | **是**（opencode-go/deepseek-v4.1-flash） | 是 | 串行；每 run 独立 fixture + 独立 dsh headless 进程；单 run 超时 6 min | **约 24–25 min**（0.87 门禁：官方中位 103.3/135.8/99.9s，插件 28.8/57.6/56.2s，×3 合计约 24.1 min）；alpha.1 实测 38.6 min | 【证据】`docs/EVIDENCE.md:2443,1972`；高 |
| L2 综合任务（workflow/formflow/dualwin） | 3 任务 × 2 臂 × 3 轮 = 18 run | 是 | 是 | 是 | 是 | 串行；`--timeout-min 8` | **约 37 min**（alpha.1 14:02:05Z–14:39:10Z） | 【证据】`docs/EVIDENCE.md:1978`；高 |
| `probe-external-input.mjs --rounds 3` | 3 轮 × 21 项 | 是 | 是 | 否 | 否 | 串行；合成外部输入 | **338.5s（5.6 min）** | 【证据】`docs/EVIDENCE.md:1950`；高 |
| `probe-expand-host.mjs`（restart/fork/ptc/rc3/task） | 12/10/8/13/6 项 | 否（临时 DSH_HOME + mock provider） | 仅 task/部分模式 | 否（mock） | 否 | 各自独立进程 | 无公开计时（每个模式数十秒级） | 【假设】不在默认发布门禁（`PUBLISH.md` §3 未列）；低 |
| 真实模型实验（`probe-cache-ab` / `probe-enhancements-ab`） | 多臂 × n=3，单 run 20–210s | 是 | 是 | 是 | 是 | 串行、不并发两臂 | 单次实验常 20–60 min | 【证据】`docs/EVIDENCE.md:2046-2160`；按需，不进默认门禁 |

**结论（事实）**：默认发布门禁（`PUBLISH.md` §3）实际只包含 check / test / release-live / CLI verify-runtime / verify-oracles / perf 72 / pack；L1/L2 不在 `PUBLISH.md` §3，但在“驱动默认切换”门禁（§105）里被要求全量执行。真正让门禁超过 1 小时的是 **oracle（15.8 min）+ oracle 重跑（15.8 min）+ L1（15–17.5 min）+ L2（24–25 min）+ perf（5 min）**，而其中 **oracle 与 L1 的大头是 PowerShell 进程冷启动与 fixture 生命周期，而非被测逻辑本身**。

### 1.2 0.87 升默认门禁耗时重建（`docs/EVIDENCE.md:2438-2450`）

| 阶段 | 次数 | 耗时 | 说明 |
|---|---|---|---|
| `release-live` 首轮（78/81，产品 bug） | 1 | ~1.2 min | 3 项 notepad verify 语义失败（§104） |
| 修复后 `release-live` 复跑（81/81） | 1 | ~1.2 min | 报告 `%TEMP%/canary087-default-release-live-r2.json` |
| CLI `verify-runtime` | 1 | ~10–20s | 只读 T3 Code 窗口 |
| 全量 oracle 首轮（38/41 + 3 ENV：p01/t11/t13） | 1 | 15.8 min | 3 个 ENV 由环境波动造成，非 0.87 差异（§105） |
| 单跑 p01 / t11 / t13 | 3 | ~1 min | p01、t11 PASS，t13 SKIP |
| 全量 oracle 重跑（40/41 + t13 SKIP） | 1 | 15.8 min | 日志 `evals/verify-runs/2026-12-29T03-39-50` |
| L1 全量（插件 51/51、官方 30/51） | 1 | ~15–17.5 min | 报告 `%TEMP%/canary087-default-l1.json` |
| L2 默认三任务（双臂各 9/9） | 1 | ~24–25 min | 报告 `%TEMP%/canary087-default-l2.json` |
| perf 72（default,ablation ×3） | 1 | ~5 min | 报告 `%TEMP%/canary087-default-installed-perf.json` |
| 离线 `npm test` + `npm run check` + `git diff --check` + `npm pack` | 各 1 | ~1 min | — |
| **合计** | | **约 80–85 min** | 与“超过 1 小时”一致；其中 oracle 相关约 33 min（含重跑） |

### 1.3 oracle 全量逐步耗时（本次从 `verify-runs/2026-12-29T03-39-50` 实测，高置信度）

`verify-oracles.mjs` 对每个任务固定执行（`evals/verify-oracles.mjs:211-247`）：`cleanup-initial → setup → oracle-empty → simulate → oracle-pass → oracle-pass-2 → cleanup-final`，共 **41×7 − 1（t13 无 simulate/pass/pass-2，少 3 步）= 284 次** `powershell.exe -NoProfile -ExecutionPolicy Bypass -File <脚本> <taskId>` 子进程（`evals/verify-oracles.mjs:115-147`）。逐步骤 `dur` 聚合：

| 步骤 | 次数 | 合计 | 中位 | 最小 | 最大 | 备注 |
|---|---:|---:|---:|---:|---:|---|
| cleanup-initial | 41 | 69.6s | 1622ms | 1507ms | 2812ms | 几乎全是冷启动地板 |
| setup | 41 | 350.1s | 6796ms | 1582ms | 26729ms | t11 26.7s、combo01 23.8s、t17 16.0s、t12 15.8s（真实应用冷启动） |
| oracle-empty | 41 | 143.0s | 1667ms | 1359ms | 32306ms | t13 32.2s、t18 32.3s（`Wait-S4DownloadMatch -TimeoutSec 30` 空等） |
| simulate | 40 | 103.8s | 1739ms | 1515ms | 11050ms | t04 11.1s、t21 8.0s |
| oracle-pass | 40 | 70.3s | 1675ms | 1505ms | 2488ms | — |
| oracle-pass-2 | 40 | 70.3s | 1675ms | 1505ms | 2488ms | 与 pass 相同脚本重复执行（确定性检查） |
| cleanup-final | 41 | 136.4s | 3049ms | 1568ms | 8556ms | 关窗/关应用 |
| **合计** | **284** | **873.3s（14.6 min）** | 约 2.0s | 1359ms | 32306ms | wall 945.9s = 15.8 min（含 Node 启动与 TabState backup/restore） |

关键事实：**154 个步骤 < 2.5s，合计 264.0s，平均 1.71s**——这就是单次 PowerShell 调用的“地板”（与 `docs/EVIDENCE.md:1890` 的旧基线“284 步 781.664s”一致）。按 284 × 1.55s 估算，**约 420–440s（7.0–7.3 min，占全量 45–50%）是纯进程/脚本加载开销**，与任务逻辑无关。剩余约 430–450s 中：真实应用冷启动（setup 中的 Chrome/Office/Paint/Explorer/Notepad/Calculator）约 250–300s，t13/t18 空等 60s，其余为 oracle 计算与关窗。

### 1.4 release-live 的 phase 分解（`docs/EVIDENCE.md:1887,1908,1951,1987,2013`）

| phase | 条目 | 历史 ms | 构成 |
|---|---|---|---|
| runtime | 18 | 2804 / 3669 / 4067 / 4196 / 5453 | verify-runtime 只读 |
| features | 17 | 7726 / 9303 / 9972 / 10260 / 11242 | OCR/SoM/像素/弹窗/batch + 2 段固定 `delay(250/300)`（`evals/lib/release-phases/features.mjs:27,63`） |
| safety | 13 | 5216 / 5560 / 5652 / 5784 / 6056 | `delay(ttlMs+400)=2400ms` + `delay(300)`（`evals/lib/release-phases/safety.mjs:36,49`） |
| notepad | 33 | 29831 / 40194 / 40398 / 44065 / 47443 | 启动 Notepad + `delay(1200)` + 3 轮 ×（观察/输入/`delay(400)`/UIA 读回/verify/clipboard），UIA 读回每轮冷启动 1 次 PowerShell（`evals/lib/release-phases/notepad.mjs:40,64,69-82`） |

### 1.5 L1 / L2 / perf 的构成（证据 + 估算）

- **L1 `probe-cu-compare.mjs`**：17 用例 × 2 臂 × 3 轮 = 102 arm-run，`withFixture` 计数 108（`docs/EVIDENCE.md:1965`）。每个 arm-run 新建 1 个 WPF/WinForms fixture（`startFixture` 启动 PowerShell + 加载 PresentationFramework/Forms 程序集），结束后 `spawnSync` 再起 1 个 PowerShell 执行 `close.ps1`（加载 UIAutomation + `Add-Type` C#，`evals/lib/cu-compare-fixture.mjs:545-627,629-633`）。另有个案 `input_gap` 每 arm-run 至少 3 段静默等待（≥5.6s、≥5.6s、≥6.0s，`evals/probe-cu-compare.mjs:679-695,727-735,759-784`），5 个用例在主体前 `waitQuiet(2600, 8000)`（`:609,822,897,950,1078`），每次查询 `getInputIdleMs()`/`getForegroundWindow()`/`getElementMetrics()` 都各自起一次带 `Add-Type` 编译的 PowerShell（`evals/lib/cu-compare-fixture.mjs:646-813`）。
  - 估算（中置信度）：fixture 启停 108 × (2.0–2.5s) ≈ 3.6–4.5 min；辅助 PowerShell 约 180+ 次 × 0.7–1.0s ≈ 2–3 min；静默等待 ≈ 1.5–2 min；后置固定 `delay(250–500ms)` × 约 2/run ≈ 1 min；真实驱动/官方 MCP 调用为余下 7–9 min。合计 15–17.5 min 与证据吻合。
  - 官方臂（`cu-compare-official.mjs`）经 `dsh --profile cua-mcp` MCP/REPL 执行，`select(fx)` 每个新 fixture 都要一次 `cua_run_code`（`evals/lib/cu-compare-official.mjs:168-191`），每次 `rawRunCode` 默认 120s 超时。
- **L2 `probe-cu-compare-model.mjs`**：每 run 起 1 个（dualwin 为 2 个）fixture + 1 个 `dsh --profile headless` 子进程（`evals/lib/host-probe.mjs:336-407`），由真实模型驱动 `screen_observe`/`computer_do` 或官方 `cua_run_code`。**耗时主要等于模型步数与路由延迟**：0.87 门禁官方臂 3×(103.3+135.8+99.9)s ≈ 17.0 min、插件臂 3×(28.8+57.6+56.2)s ≈ 7.1 min（`docs/EVIDENCE.md:2443`）。官方臂每步还可能触发 12–16 次临时 consent（`docs/CU-COMPARE.md:41`）。单 run 超时默认 6 min（`evals/probe-cu-compare-model.mjs:35`），一旦超时即占满 6 分钟。
- **perf `probe-plugin-perf.mjs`**：`default,ablation` × 12 用例 × 3 轮 = 72 run；每个 run 在 `withFixture` 里新建/关闭 1 个 WPF fixture（`evals/probe-plugin-perf.mjs:122-131,566-590`），另每个 run 在动作后固定 `delay(250–400ms)`（`:213,236,258,285,320,339,344,348,374,379,383,407,425,484`）。估算（中置信度）：72 × fixture 启停（约 2.0–2.7s）≈ 2.4–3.2 min；固定 delay 约 25s；其余约 1.5–2 min 是驱动动作与 oracle 读取。
- **`probe-external-input.mjs --rounds 3`** 实测 338s（5.6 min，18 个 fixture + 3 个 background app，`docs/EVIDENCE.md:1950`），主要是每轮多段静默等待与 fixture 启停。

---

## 2. “慢”的根因清单（按影响排序，尽量量化）

| # | 根因 | 量化 / 证据 | 置信度 |
|---|---|---|---|
| R1 | **PowerShell 进程冷启动 + 每次编译 C# + 加载程序集**：每条 setup/oracle/cleanup/simulate 脚本都 dot-source `common.ps1`（78KB），它**无条件** `Add-Type -TypeDefinition` 编译 `S4W32`，并 dot-source `image.ps1`（再编译 `S4ImageMask`，引用 System.Drawing）、`office.ps1`（顶层 `Add-Type -AssemblyName System.IO.Compression*`）、`sentinel.ps1`、`security-fixture.ps1`（`evals/lib/common.ps1:131-156,1402-1406`；`evals/lib/image.ps1:3-4`；`evals/lib/office.ps1:3-4`）。 | 284 步地板 1.55–1.7s → 约 420–440s（oracle 全量的 45–50%）。release-live 的 notepad 阶段每轮 UIA 读回也是 1 次冷启动 PowerShell（`notepad.mjs:27,65-86`）。 | 高（实测 `dur`） |
| R2 | **每任务 7 步固定管线、无跳过/无复用**：cleanup-initial（69.6s，几乎全是无操作）→ setup → oracle-empty → simulate → oracle-pass → oracle-pass-2（重复同一 oracle，70.3s）→ cleanup-final（136.4s）（`evals/verify-oracles.mjs:211-247`）。 | 可跳过/合并的步骤合计 ≥ 140–200s。 | 高 |
| R3 | **固定 sleep 与长等待**：`evals` 脚本内共 50 处 `Start-Sleep`（`common.ps1` 32 处）；`Open-TestAppWindow` 20s 轮询超时（每 400ms `Get-TopLevelWindows`）+ 找到窗口后固定 `Start-Sleep 1800ms`（`common.ps1:1120-1184`）；t13/t18 oracle 空跑固定等 30s（`evals/oracle/t13.ps1:11`、`evals/oracle/t18.ps1:11`；合计 64s）；`Wait-S4DownloadMatch` 轮询间隔 800ms。 | oracle 内可直接归因的固定等待约 90–130s；L1 `input_gap` 静默门槛 5.6/5.6/6.0s 设计使然。 | 高 |
| R4 | **每个任务都重新冷启动真实应用**：13 个 setup 调 `Open-TestBrowserWindow`（Chrome/Edge `--new-window`）、7 个 `Open-TestNotepad`、2 个 `Open-TestPaintDoc`、13 个 `Open-TestAppWindow`（Excel/PPT/Word/终端/计算器等），另 `Start-Calculator` 2 个、`Open-TestExplorer` 3 个。 | setup 合计 350.1s，其中 t11 26.7s、combo01 23.8s、t17 16.0s、t12/t22 15.8/12.5s、t01/t05/t10/t14 8–13s；baseline（≤2.5s）只占 41 个中的极小部分。 | 高（实测） |
| R5 | **fixture 一次性生命周期**：perf 72 个、L1 108 个（+6 个关闭窗口子用例）、L2 18–24 个 fixture，每个都是“起 PowerShell + 加载 WPF 程序集 → 跑 1 次 → `spawnSync` PowerShell close（UIAutomation + Add-Type 编译）”。 | perf：约 2.4–3.2 min / 5 min；L1：约 3.6–4.5 min / 17.5 min；每个 fixture 启停 ~1.7–2.5s。 | 中（按代码结构估算） |
| R6 | **辅助查询一次一个 PowerShell**：L1 的 `getInputIdleMs` / `getForegroundWindow` / `getElementMetrics` / `captureClipboard` / `restoreClipboard` / `windowAction` / `getWindowInfo` 每次 `spawnSync` 一个带 `Add-Type -TypeDefinition` 的 PowerShell（`evals/lib/cu-compare-fixture.mjs:629-813`）。 | L1 约 180+ 次 × 0.7–1.0s ≈ 2–3 min；`waitQuiet`/静默轮询每次 poll 本身就花 ~0.6–1s。 | 中 |
| R7 | **固定后置 delay**：L1 各用例 250–500ms × 102 run（约 60s）；perf 每 run 250–400ms（约 25s）；release-live features/safety/notepad 共约 4–6s。 | 总计约 1.5 min（不含等待型 sleep）。 | 高（代码可见） |
| R8 | **模型步数与路由延迟**：L2 24–25 min 中官方臂 ~17 min；官方每 run 12–16 次 consent + 1 次 `skill`；单 run 6–8 min 超时是硬上限；有超时样本即多花 6 分钟（`docs/EVIDENCE.md:1973` 官方 form r1 361.72s 超时）。 | L2 默认三任务 24–25 min；综合任务 37 min；真实模型实验单次 20–60 min。 | 高（证据） |
| R9 | **矩阵轮次与双臂交替**：L1 17×2×3=102；L2 3×2×3=18；perf 12×2×3=72；external-input 3 轮；rounds 默认都是 3（`probe-cu-compare.mjs:36`、`probe-cu-compare-model.mjs:33`、`probe-plugin-perf.mjs:43`）。 | 轮次是线性放大因子；n=3 对 `PASS/FAIL` 判定并无统计功效要求，只对延迟中位数/方差有意义。 | 事实 |
| R10 | **失败重跑代价极高**：`verify-oracles` 无重试/无断点续跑；首轮 3 个环境 ENV 导致 3 次单跑 + 整轮 15.8 min 重跑（`docs/EVIDENCE.md:2441`）；L1/L2 失败用例要手工重跑（§79 里 `input_gap,drag,paste` 重跑 4.1 min）。 | 0.87 门禁中重复执行浪费 ≥ 17 min。 | 高 |
| R11 | 离线测试的少量固定时延（非主要）：`tools.smoke` G4 3s stub 有界等待 ~1s、`runtime-state` RS11 3s stub 有界 ~1s、`tools.smoke` wait_for 2.5–5s、`visual-enhance` wait_for 1.5s、`ptc.test` E36 paste 沉降断言 ≥350ms、800ms 超时 stub；`npm run check` 的 syntax.check 对 125 个文件逐个 `node --check`。 | 离线合计估算 30–60s；check 实测 14.1s（其中 syntax 13.4s）。 | 中 |
| R12 | **启动/权限探测与重配置成本**：0.87 首轮 `check_permissions` 约 1.1s、`list_windows` 约 1.2s（`docs/EVIDENCE.md:2372`）；`release-live` 的 features `finalize` 重新 `apply` 插件（`evals/release-live.mjs:134-139,233-250`），`apply` 会停/起 sidecar 与驱动会话；L1 的 `createPluginAdapter` 每个 profile/探针各建一个真实插件实例。 | 每次约 1–3s；在 L1/perf/release-live 中重复出现（~10–20 次）。 | 中 |

---

## 3. “实际报错 / 不稳定”审计

### 3.1 点名项逐条核对

| 盘点项 | 结论 | 依据 |
|---|---|---|
| oracle 首轮 3 ENV（p01/t11/t13）与重跑通过 | **是环境波动，不是插件/驱动差异，也不算测试脚本 bug**；但被记为 ENV 后整轮重跑 15.8 min（无重试/无续跑）。具体：p01 Chrome 冷启动新窗未在 20s（`Open-TestAppWindow -TimeoutSec 20`）内出现；t11 Paint 首次形状菜单未就绪（`Set-TestPaintShapeWidths` 失败 → setup 走 `-EnvError`）；t13 网络 TLS 暂时中断。 | `docs/EVIDENCE.md:2441`；`evals/lib/common.ps1:1120-1184`；`evals/setup/t11.ps1:29-57`；`evals/setup/t13.ps1:19-25` |
| release-live 首轮 verify 语义缺口已修 | **真实产品 bug，已被测试正确抓出**：0.87 本地 `verify_state` 未把 `null` 可选字段当缺省、未识别 Document/TextArea 为不可信区域 → 3 项 notepad verify 返回 `unknown(invalid_predicate)`；`lib/verifyLocal.js` 修复后复跑 81/81。 | `docs/EVIDENCE.md:2420-2431`；`evals/lib/release-phases/notepad.mjs:97-104` |
| L1 官方臂 `FOREGROUND_DENIED` 与 `background_click` 归因 | **归因不一致的测试基础设施问题**：探针只把 `USER_ACTIVE|FOREGROUND_REQUIRED|INPUT_GAP` 归 ENV（`evals/probe-cu-compare.mjs:628,649,800-802`），**完全没有 `FOREGROUND_DENIED` 分支**；`show_activate` 没有 ENV 分支（`:1130-1188`），所以官方臂前台锁被记成 FAIL；`background_click` 是官方公开的 WPF mouse-in-pointer 已知限制，但探针没有结果标签，整体记 FAIL。文档事后把它们写成“环境/已知限制”（`docs/CU-COMPARE.md:56-57`），但探针输出、汇总和报告里都是 FAIL；且 `combineVerdicts` 在同时存在 PASS 与 ENV 时返回 PASS（`:75-82`），会吞掉子项 ENV（如 `background_text` 的 WinForms 子项 ENV 会在 WPF 子项 PASS 后整项记 PASS）。 | `evals/probe-cu-compare.mjs:75-82,628-652,800-802,1130-1188`；`docs/EVIDENCE.md:2016-2018,2442` |
| L2 中的 tool errors 是否影响判定 | **不影响**：`verdict = envError ? 'ENV' : (oracle.ok ? 'PASS' : 'FAIL')`（`evals/probe-cu-compare-model.mjs:438`），`toolErrorCount` 只记录与打印（`:421,580`），不设阈值。历史上官方 scroll r1/r3 各 1 次工具错误仍记 PASS（模型自行恢复，`docs/CU-COMPARE.md:41`）。**但有反向漏洞**：`modelEnv` 正则（`QUOTA|402|401|...|fetch failed|api key`）在 `!finalText` 时对 `rawErrorText`（含最多 3 条 toolErrors 文本）做匹配，`daemonDown` 正则（`守护进程未运行|daemon not running|...`）对 toolErrors 文本与 finalText 都做匹配（`:412-413,424`），工具错误文本里若出现这些字样会把 FAIL 误标 ENV；EOF 以外的 `report.env` 每次覆盖，只保留最后一条（`:583-585`）。 | `evals/probe-cu-compare-model.mjs:412-438,553-558,583-585` |
| 报告与 exit code 语义 | 见 §3.3：**L1/L2 即使有 FAIL 也 exit 0**（仅 fatal 才 1）；**`verify-oracles` 有 ENV 也 exit 0**（只 `FAIL` 计入 `failed`）；`headless-run` 对 `fail`/`env` 不置 1；`perf` 对任何非 PASS（无 ENV 分类）都 exit 1。 | 见 §3.3 表 |
| 清理是否可靠 | fixture 清理本身精确（UIA `WindowPattern.Close` + 精确 PID；`forcedExactPid=0` 历史记录）。**但 `release-live` 的 notepad 阶段从不关闭自己启动的 Notepad 标签**（`evals/lib/release-phases/notepad.mjs:124-127`：cleanup 记录恒为 `true`，只在 `finally` 删除临时文件，残留“已修改”的 `LIVE-E2E-*.txt` 标签留在 Notepad 中供人工 Ctrl+W）；随后运行 `verify-oracles` 时 `tabstate.ps1 backup` 检测到**任何 notepad 进程**就 `exit 2`（`evals/lib/tabstate.ps1:30-34`）。按 `PUBLISH.md` §3 的顺序（#3 release-live → #5 verify-oracles）**无法无人值守连续跑完**，必须先人工关 Notepad。另外 `host-probe.runHeadless` 超时只 `child.kill()` 不做进程树回收（`evals/lib/host-probe.mjs:377`），与 `evals/lib/run.mjs:31-42` 的 `taskkill /T /F` 不一致，L2 超时后可能残留 dsh 子进程。 | 见 §3.4 |

### 3.2 分类清单（产品 bug / 测试基础设施 bug / 环境波动 / 请求本身）

**A. 已修复的产品 bug（测试正确抓到，不是测试误报）**

| ID | 问题 | 抓出者 | 状态 |
|---|---|---|---|
| P1 | 0.87 本地 `verify_state` 语义缺口（可选 null 字段 / untrusted_source）→ `release-live` 首轮 78/81 | release-live notepad | 已修（`docs/EVIDENCE.md:2420-2431`，守门并入 `tests/tools.smoke.mjs`） |
| P2 | 0.87 `bring_to_front` 返回十六进制 HWND 字符串 → 前台恢复失败 | L1/perf | 已修（§95，`tests/driver.normalize.mjs` N20） |
| P3 | 0.87 前台 `type_text` 激活时序丢首字符（`BG-OK`→`G-OK`） | perf `background_text` | 已修（§95，`tests/delivery-chain.smoke.mjs` F） |
| P4 | 0.87 无 `zoom` → 本地 PNG 裁剪/`from_zoom` 映射坐标偏差 1–2px、`noteZoom` 未持久化 | perf 烟测 | 已修（§95，`tests/driver.capabilities.mjs` C5） |
| P5 | PTC `paste` 的 `CLIPBRD_E_CANT_OPEN` 竞态（0.52 同样存在，基线失败率 20–33%） | perf `ptc_paste` | 已修：`clipboard_write` 后 400ms 有界沉降（§97/§98，`tests/ptc.test.mjs` E36） |
| P6 | 密码扫描短缓存盲区（原地切换为原生密码框 5s 内漏标） | 动态 WinForms 夹具（§101） | 已修（`tests/posture.smoke.mjs` H5） |

**B. 测试基础设施 / 归因缺陷（未修，会间歇误报或掩盖问题）**

| ID | 缺陷 | 位置 | 严重度 | 影响 |
|---|---|---|---|---|
| T1 | **setup/cleanup/simulate 的 catch-all 把任何未捕获异常写成 `-EnvError`（exit 2）**：41/41 setup、41/41 cleanup、40/40 simulate，以及 11/41 oracle（t01,t03,t05,t06,t07,t09,t10,t11,t21,wa2,x1） | 例：`evals/setup/p01.ps1:25-27`；`evals/cleanup/t01.ps1:16-18`；`evals/simulate/t01.ps1:8-10`；`evals/oracle/t01.ps1:17-19` | 高 | 脚本 bug（空引用、JSON 解析、路径错误）会被标为 ENV；在 `verify-oracles` 中 ENV 不计 `failed` 且退出码仍为 0（`evals/verify-oracles.mjs:253-256,305`）→ 假绿 + 掩盖真 bug |
| T2 | `verify-oracles` 用关键字正则 `/calculator|clipboard|...|browser|edge|chrome/i` 判断超时/SPAWN_ERR 是否 ENV；而 exit 2 直接置 ENV，不要求文本匹配 | `evals/verify-oracles.mjs:232,249-250` | 中 | 同一类超时/崩溃在不同任务里可能一会 ENV 一会 FAIL，归因不一致；不含关键字的真环境错误会被记 FAIL |
| T3 | L1 没有 `FOREGROUND_DENIED` 的 ENV 分类；`show_activate` 无 ENV 分支；`background_click` 无 known-limitation 标签 | `evals/probe-cu-compare.mjs:628,649,1130-1188` | 中 | 官方臂在脏桌面/前台锁时稳定产出 FAIL（`docs/EVIDENCE.md:2017,2442`），报告不可直接作门禁；只能人工解释 |
| T4 | `combineVerdicts` 在 PASS+ENV 混合时返回 PASS | `evals/probe-cu-compare.mjs:75-82` | 中 | `background_text`/`background_click` 双子项（WPF/WinForms）中一个 ENV 被另一个 PASS 掩盖 |
| T5 | L2 把 `res.code === 'TIMEOUT'`（模型 6/8 分钟没跑完）一律记 `ENV(timeout)`；`modelEnv`/`daemonDown` 对 toolErrors/finalText 文本做正则匹配；`report.env` 只保留最后一条 | `evals/probe-cu-compare-model.mjs:412-413,553-558,583-585` | 中 | 模型效率失败被记成环境（`docs/EVIDENCE.md:1973` 官方 form r1 就是模型在 listApps/getApp 里打转 74 次后超时，复查 92s 通过）；工具错误文本可能误触发 ENV |
| T6 | L2 的 tool errors 不影响 PASS/FAIL，也没有 “PASS with toolErrors” 标记或阈值 | `evals/probe-cu-compare-model.mjs:438,620` | 低 | 通过运行里可能隐藏大量工具错误（如官方 scroll r1/r3 各 1 次），无法在汇总层直接看到 |
| T7 | `probe-plugin-perf` 没有 ENV 类别，任何非 PASS 均 `exit 1`；`text_delivery_stalled`、`fixture did not start`、`list_apps timeout 30s` 全部按 FAIL 计 | `evals/probe-plugin-perf.mjs:693-697` | 高（对 CI 门禁） | 环境抖动直接红（§82 的 13 项即如此）；文档只能事后人工改写成“环境失败”（`docs/EVIDENCE.md:2033-2034,2049-2053`） |
| T8 | **`release-live` notepad 阶段永不关闭 Notepad，且每条 cleanup 记录恒为 `true`**；临时文件在 `finally` 被删；已修改的测试标签留在桌面 | `evals/lib/release-phases/notepad.mjs:119-128` | 高 | 每次 release-live 都留一个脏标签；阻塞紧随其后的 `verify-oracles`（TabState backup 因任意 notepad 进程 exit 2，`evals/lib/tabstate.ps1:30-34`）；必须人工清理（`docs/EVIDENCE.md:2431,2439`） |
| T9 | notepad 阶段硬编码中文角色 `/文档\|Edit\|text/i` 与 `'powershell'`（不走 `DSH_POWERSHELL`/`S4_POWERSHELL`） | `evals/lib/release-phases/notepad.mjs:27,57` | 中 | 非中文 Windows 上找不到“文档”角色时回退 `elements[0]`（可能是标题栏/标签项），可能误判；自定义 PowerShell 路径不生效 |
| T10 | `verify-oracles` 无重试、无断点续跑、无 `--resume`；3 个 ENV 就要整轮重跑 15.8 min | `evals/verify-oracles.mjs:187-259` | 高（成本） | 0.87 门禁为此多花 ~17 min |
| T11 | L1 对真实桌面输入高度敏感（`input_gap` 需要 ≥5.6s/≥6.0s 静默；`waitQuiet(2600,8000)`），且两臂交替会互相污染（`docs/EVIDENCE.md:1960,1964`） | `evals/probe-cu-compare.mjs:670-735,759-784` | 中 | 脏桌面必出 ENV，需单 case 复跑（4.1 min）；`docs/CU-COMPARE.md:90` 有记录 |
| T12 | `host-probe.runHeadless` 超时仅 `child.kill()`，不杀进程树 | `evals/lib/host-probe.mjs:377` | 低–中 | L2 超时可能留下 dsh 的子进程（MCP/sidecar） |
| T13 | 离线测试几乎都不清理 `.dsh-test/` 工作副本（`harness.mjs:170-173` 有清理函数但测试未普遍调用） | `tests/lib/harness.mjs`；实测 `.dsh-test` 已累积 75 目录 / 63MB | 低 | 仓库内垃圾累积（gitignored） |
| T14 | 研究/审计文档放在 `docs/` 下会被 `docs.check` 当作发布包内文档做链接边界校验 | `tests/docs.check.mjs:120-145`；实测当前 `docs/research/05-test-strategy.md:6` 链接 `PUBLISH.md`/`MAINTAINING.md` 导致 `docs:check` 1 项失败 | 低（流程） | 会弄红 `npm run check`；建议 `docs/research/` 加入 `docs.check` 的跳过目录，或研究文档不写相对链接 |
| T15 | L1/L2 探针“完成即 exit 0（含 FAIL/ENV）”，只能解析报告 | `evals/probe-cu-compare.mjs:1329`；`evals/probe-cu-compare-model.mjs:639-644` | 中 | 脚本退出码不能直接作门禁；需要外层解析 report JSON |
| T16 | `verify-runtime` 依赖桌面存在带可定位 AX 元素的可见窗口（最多试 8 个候选 × 2s）；桌面只有 DOSBox 等窗口时历史 ENV 12/18 | `verify-runtime.mjs:84-115`；`docs/EVIDENCE.md:1681` | 低（已缓解） | release-live 里改用自有 fixture 窗口规避；单跑仍受桌面影响 |
| T17 | 文档数字漂移：`docs/TESTING.md:428` 仍写“38 个 Config 键”（facts 为 39）；`evals/README.md:5,326` 仍是“pack 129 文件 / 语法 123/123 / 离线 1507 项”的 2026-12-24 口径（当前为 131 文件 / 125 语法 / 1512 项） | 文档 | 低 | 人工读文档误判基线；`docs:check` 未覆盖这些点 |

**C. 环境波动（非测试脚本缺陷，但会真实报错/重跑）**

- Chrome 冷启动 > 20s（p01）、Chrome 首次新窗/会话恢复（`Open-TestAppWindow` 20s 上限，`common.ps1:1130`）；
- Paint 首次形状菜单未就绪（t11 `Set-TestPaintShapeWidths`）、Office “正在打开...” splash（`common.ps1:1168-1175` 的 1800ms 等待即为此）；
- t13 外网 TLS 中断（`evals/setup/t13.ps1:19-25`）、t18 本地 PDF 下载；
- 0.52 的 `text_delivery_stalled`（驱动 2s 文本读回确认假阴性，文本实际已写入：`docs/EVIDENCE.md:2051-2052,2342`）；
- Windows 剪贴板被 TextInputHost/ctfmon/PowerToys/PhoneExperienceHost 等占用导致 `CLIPBRD_E_CANT_OPEN`（`docs/EVIDENCE.md:2286-2288`）；
- 前台锁 `FOREGROUND_DENIED`（其他窗口占前台，`docs/EVIDENCE.md:2017,2442`）；
- 真实用户/后台程序输入（`USER_ACTIVE`、input idle 达不到阈值；L1 多轮 ENV，`docs/EVIDENCE.md:1963-1964`）；
- 驱动 daemon 中途停止、`list_apps/list_windows timeout after 30000ms`（`docs/EVIDENCE.md:2034,2037`）。

**D. 请求本身（设计如此，非缺陷）**

- t13 `ac2:none` → SKIP（`docs/TESTING.md:313`）；S2 p01–p03 要求 image 路由；dirty 任务不关闭用户窗口；官方臂 `background_click` WPF 为官方公开限制（`docs/CU-COMPARE.md:124`）；`--phases` 子集本身不跑其它 phase。

### 3.3 报告与 exit code 语义对照

| 入口 | PASS 判据 | ENV 处理 | 退出码 | 风险 / 备注 |
|---|---|---|---|---|
| `npm run check` | 3 个检查脚本各自 `failures=0` | 无 | 0/1（`&&` 串联） | 正常 |
| `npm test` | 42 套各自 `failures=0` | 无（`notepad-tabs` 非 Windows 跳过） | 0/1（`&&`） | 正常；必须 `echo $?` |
| `verify-oracles.mjs` | setup ok ∧ oracle-empty=1 ∧ simulate=0 ∧ oracle×2=0 ∧ cleanup ok ∧ 非 dirty ∧ 无 envError；ac2:none 为 SKIP | 任一脚本 exit 2 / `envError` / 超时→ENV，**不加 `failed`** | **有 ENV 仍 exit 0**；有 FAIL 才 1（`:255-256,305`） | 只靠退出码会放过 ENV；TabState backup/restore 失败 exit 2 |
| `release-live.mjs` | 所有 phase 所有 row ok 且无 fatal | 无 ENV 概念；`runtime` 的 `env` 会让 phase 失败（`evals/lib/release-phases/runtime.mjs:15`） | 0/1；fatal→2（`release-live.mjs:313-321`） | notepad 残留不计入 ok（T8） |
| `verify-runtime.mjs` | 18/18 | 选不到窗口→`env:true` | 0/1/**2(ENV)**（`verify-runtime.mjs:327-339`） | 唯一正确区分 ENV 的 |
| `probe-plugin-perf.mjs` | 每个 run `verdict=PASS` ∧ `cleanupFailures=0` ∧ 剪贴板恢复 ok | **无 ENV 分类** | 0/1（任何非 PASS→1） | 环境抖动必红（T7） |
| `probe-cu-compare.mjs`（L1） | 每用例每轮 verdict 汇总到 report | 部分分支 ENV（缺 FOREGROUND_DENIED） | **恒 exit 0**（除 fatal，`:1329,1334`） | 不能作退出码门禁 |
| `probe-cu-compare-model.mjs`（L2） | `oracle.ok`（除非 envError） | timeout/daemon/模型错误→ENV | **恒 exit 0**（除 fatal） | 同上；timeout 语义混淆（T5） |
| `headless-run.mjs` | oracle exit 0 且 require_tools 已调用 | setup/oracle exit 2→`env` | **`fail`/`env` 都不置 1**；仅 error/timeout/dirty/restore 失败→1（`evals/headless-run.mjs:544`） | 研究 runner 语义，不宜作门禁 |

### 3.4 清理可靠性

| 对象 | 机制 | 评价 |
|---|---|---|
| oracle 任务窗口/进程 | 每任务 `cleanup-final` 在 `finally` 执行；只按 state 中记录的 HWND/PID/startTime；`dirty` 如实记录；超时 `taskkill /T /F`（`evals/verify-oracles.mjs:105-142,195-247`） | 可靠；但依赖 `cleanup-*.ps1` 自身正确，其 catch-all 会把异常记 ENV（T1） |
| TabState | backup 要求无 Notepad 进程；restore 要求运行结束后无 Notepad 进程，否则 `exit 2` 且保留备份与 marker（`evals/lib/tabstate.ps1:30-42,82-120`） | 安全但硬性依赖“跑前跑后无 Notepad” |
| release-live fixture | 精确 HWND/PID 关闭 + 180s 自动关闭定时器（`evals/lib/release-fixture.mjs:186-191,319-346`） | 可靠 |
| release-live Notepad | **不关闭**，只打印残留标签；cleanup 记录恒 `true`；`finally` 删除临时附件目录（`notepad.mjs:124-128`） | **不可靠（T8）**：每次遗留脏标签，阻塞后续 verify-oracles |
| L1/L2/perf fixture | 精确 HWND 关闭；`forcedExactPid` 记录；失败计入 `cleanupFailures`（perf） | 可靠；`runHeadless` 超时不做树杀（T12） |
| 离线测试 | 工作副本留在 `.dsh-test/`（75 目录 / 63MB 实测）；`ptc.test`/`trajectory.test` 会自清 | 仅卫生问题（T13） |
| 持久 MCP / sidecar | 探针末尾 `stopDefaultTransport()`；`release-live` 末尾 `stopPersistentHelpers`（`evals/release-live.mjs:261`） | 可靠 |

---

## 4. 优化方案（按优先级 / 投入 / 收益 / 风险）

> 收益以“当前 0.87 完整门禁 ~80 min”为基线估算；所有目标值需在改后实测校准。

### P0（先做；低风险、直接改变门禁语义或消除人工步骤）

| 项 | 改动 | 投入 | 收益 | 风险 | 验收 |
|---|---|---|---|---|---|
| P0-1 | **修正 ENV/退出码语义**：`verify-oracles` 新增 `--strict`（默认门禁开启）：ENV 计入非零退出（建议 exit 3）或至少 `--fail-on-env`；把 41 个 setup / 41 个 cleanup / 40 个 simulate 的 catch-all 区分“环境探测点显式 EnvError”与“未预期异常”（后者应 `Out-Finish -Ok $false` 即 FAIL）；去掉 `envBlocked` 的关键字正则，改由脚本输出的结构化 `env:true` 字段决定；其余 30 个 oracle 的 catch 统一为 FAIL。 | S（半天） | 消除假绿；把真实脚本 bug 暴露为 FAIL；门禁可只看 `$?` | 低：会立刻暴露既有被 ENV 掩盖的问题，需预留一次清理 | `verify-oracles --strict` 对 3 个环境 ENV 返回非 0；单测：人为让某 setup 抛异常 → 记 FAIL 而非 ENV |
| P0-2 | **修复 `release-live` notepad 清理**：当 `launchedPid` 是新建的独立 Notepad 进程（`reusedProcess===false`）时，按精确 PID/HWND 用 UIA `WindowPattern.Close`（或 `CloseMainWindow()`）关闭测试窗口并复核 0 残留；复用既有进程时报告 `residual` 并让 `ok=false`/`dirty=true`；cleanup 记录不再恒 `true`；把 `execFileSync('powershell')` 改为 `DSH_POWERSHELL`/`S4_POWERSHELL` 回退 `powershell.exe`；角色匹配增加英文 `Document`/`Edit`。 | S（半天） | 去掉 0.87 门禁里 2 次人工关 Notepad；`release-live → verify-oracles` 连续无人值守可跑；防 `notepad-tabs` 英文环境误判 | 低：仅新启动进程才自动关，复用进程仍保守 | 连跑 `release-live` 后立刻 `verify-oracles --stage S1`，TabState backup ok 且桌面无 `LIVE-E2E` 标签 |
| P0-3 | **分层门禁脚本**：新增 `scripts/gate.mjs`（或 npm scripts）分三档：`gate:pr` = check + test（Ubuntu，≤90s）；`gate:quick-win` = check + test + `release-live --phases runtime,features,safety` + 轻量 oracle 子集；`gate:release` = 全量（oracle + perf + L1 插件臂 + L2 插件臂）。把 `PUBLISH.md` §3 按档改写。 | S–M（1 天） | 日常 PR 从 ~80 min 降到 ≤ 4 min；发布门禁不再混入对比/实验项 | 低 | 文档与脚本一致；PR 用 Ubuntu CI 保持 check+test |
| P0-4 | **按变更选测试**：新增 `tests/affected.mjs`（读 `git diff --name-only` → 套件/门禁映射），`npm run test:affected` 与 `node evals/verify-oracles.mjs --tasks <受影响>`。映射示例见下表 4.2。 | M（1 天） | 单文件改动只跑相关 3–10 套（<10s）+ 1–5 条 oracle（<2 min） | 低–中：映射不全需默认回退全量 | 映射表覆盖 `lib/`、`tools/`、`evals/`、`docs/` 顶层目录；未知路径→全量 |

### P1（主要减时；中风险，需要对照基线）

| 项 | 改动 | 投入 | 收益 | 风险 | 验收 |
|---|---|---|---|---|---|
| P1-1 | **oracle PowerShell 惰性加载**：`common.ps1` 不再无条件 dot-source `image.ps1`/`office.ps1`/`sentinel.ps1`/`security-fixture.ps1`；把 `S4ImageMask` `Add-Type` 移入 `image.ps1` 内按需调用（函数首次使用时编译）；`office.ps1` 的 `Add-Type -AssemblyName` 移入函数。实测单次地板 1.55s，预计降到 ~0.9–1.0s。 | S（半天） | oracle 284 次调用省约 140–190s（−2.3 至 −3.2 min）；所有 release-live/其他 eval 调用同样受益 | 低：纯加载时机变化，不改变逻辑 | 全量 oracle 40/41+t13 SKIP、0 FAIL/ENV/dirty；地板 ≥1.5s 的步骤占比下降；`docs/TESTING.md` 同步 |
| P1-2 | **oracle 步骤裁剪**：(a) `cleanup-initial` 在任务目录与该任务 state 均不存在时跳过（保留 `--always-cleanup` 严格模式）；(b) t13/t18 的 oracle 空跑等待自适应：`Wait-S4DownloadMatch` 在无新候选文件时 1.5s 内返回，有候选再等满 30s（真实运行不缩水）；(c) `oracle-pass-2` 默认抽样或只在 `--strict`/发布档执行；(d) 单任务 ENV 自动单跑重试 1 次并写入 `attempts`（不改 PASS 判据，只拯救环境波动）。 | M（1 天） | (a) −55s，(b) −55s，(c) −70s，(d) 消除 16 min 级全量重跑；合计 oracle 从 ~15.8 min → 约 11–12 min（叠加 P1-1 后约 9–10 min） | 中：跳过 cleanup 前须确认任务目录无残留；pass-2 抽样会弱化“同输入二次 oracle 一致”的守门；重试须只针对 ENV 且报告标注 | 连跑 2 次全量干净；`summary.json` 记录 `attempts` 与 skipped 步骤；S4 汇总仍 16/17+t13 |
| P1-3 | **perf 探针减 fixture 与 sleep**：仿 `release-fixture` 的 `command.json` reset 协议给 `cu-compare-fixture` 加 `reset`，同一 profile 内复用 1–2 个 fixture（72 → 2–4 次启动）；动作后的固定 `delay(250–400ms)` 改为在已有 `waitState` 谓词之后最多再等 50–100ms（保留 `observe_repeat_image` 的 300ms 首帧稳定常识）；新增 ENV 分类（`text_delivery_stalled`、fixture startup 超时、`list_apps timeout` 记 ENV 且不导致 exit 1，`--strict-env` 可强制）；`--rounds` 默认对 PR 档用 1。 | M（1–1.5 天） | 72 项从 ~5 min → 约 2–2.5 min；环境抖动不再误红 | 中：复用 fixture 需证明 `reset` 能清空 `text/submits/clicks/status/scrollOffset/drag*` 等全部状态；否则会引入串扰 | 72/72 PASS、`cleanupFailures=0`、`clipboardRestoreFailures=0`；中位数与旧基线漂移 <15% |
| P1-4 | **L1 提速与归因**：(a) 新增一个常驻 PowerShell “env helper” sidecar（JSON lines 协议，复用 `lib/sidecar.js` 模式），提供 foreground/idle/metrics/clipboard/windowInfo，替代每次 `psCommand` 冷启动；(b) `cu-compare-fixture` 复用 reset（每 case 每臂 1 个 fixture，跨轮 reset）→ 108 → 约 34–68 个；(c) ENV 分类加入 `FOREGROUND_DENIED`（→ ENV(foreground_lock)）、`background_click` WPF 子项标 `known_limitation`（不计 FAIL 但仍展示）；(d) 官方臂默认只在 `gate:release` 跑，PR/quick 只跑插件臂；(e) 把 `input_gap` 的静默门槛做成参数（默认 5.6s 仅发布档，quick 档 1.5s 或 `--skip-input-gap`）。 | M–L（2–3 天） | 插件臂 51/51 从 ~15–17.5 min → 约 6–8 min；官方臂结果不再“总是 FAIL” | 中：sidecar 需接 `lifecycle`/退出清理；reset 复用要逐字段验证；ENV 放宽不能变成遮羞布（保留 `--strict`） | 插件臂 51/51，官方臂报告 `ENV(foreground_lock)` 与 `known_limitation` 分开计数；fixtures 计数下降且全关 |
| P1-5 | **L2 提速与语义**：`--arms` 默认拆分（`gate:release` 默认 plugin；official 单独 job）；`--rounds` quick=1、release=3；`TIMEOUT` 不再记 ENV，改为 `MODEL_TIMEOUT` 独立类别（不计 PASS，可`--allow-model-timeout` 时单列）；`modelEnv` 只在无 `finalText` 且**无 tool 结果**时匹配，`daemonDown` 不扫描 finalText；`report.env` 改数组；只跑默认 3 任务，综合任务 `workflow/formflow/dualwin` 留 `gate:full`。 | M（1 天） | 插件臂 9/9 约 7 min（已接近 3×(28.8+57.6+56.2)s）；官方臂从 17 min 移出门禁；超时不再伪装环境 | 低–中：类别变化会影响历史对比口径（需文档说明） | 插件臂 9/9 无 ENV；官方臂只在发布档；`MODEL_TIMEOUT` 与 `ENV` 在 summary 分开 |
| P1-6 | **修复 T12/T14**：`runHeadless` 超时用 `taskkill /PID <pid> /T /F`（与 `evals/lib/run.mjs` 一致）；`docs.check` 跳过 `docs/research/`（或研究文档不写相对链接）；补 `docs/TESTING.md` 38→39 键等旧数字。 | S（1 小时） | 无残留 dsh 子进程；`npm run check` 不再被研究文档弄红 | 低 | `npm run check` 16 项全过；L2 超时后 `Get-Process node` 无孤儿 |

### P2（进一步收益；可选）

| 项 | 改动 | 投入 | 收益 | 风险 |
|---|---|---|---|---|
| P2-1 | **oracle 持久 PowerShell 调度器**：去掉 `Out-Finish` 的 `exit`，改为返回 `{code,payload}` 的调度脚本在 1 个 PowerShell 进程内按任务依次执行 step（或每任务 1 个进程 6 步），`common.ps1` 只加载一次 | L（2–3 天） | 再省 ~5–6 min（oracle → 6–7 min） | 中–高：进程内 `$ErrorActionPreference`/全局状态/类型残留可能掩盖 bug；需先在非门禁上对照两轮 |
| P2-2 | **报告复用/断点续跑**：`verify-oracles --resume <summary.json>` 复用 PASS 任务（校验任务脚本 mtime/sha 与 `S4_ISOLATION`），只重跑非 PASS/受影响任务；统一 `gate-manifest.json` 汇总各阶段耗时与判据 | M（1 天） | 失败后续跑成本从分钟级降到只跑失败项 | 中：hash 校验必须覆盖 `evals/setup|oracle|cleanup|simulate|lib` |
| P2-3 | **启动缓存/预热**：oracle 侧预编译一次 `S4W32`/`S4ImageMask` 到 `%TEMP%` 缓存 DLL（或维持懒编译）；L1 helper 常驻；WPF fixture 改用预编译 C# 窗（比每次 `Add-Type` 省 ~0.5–1s/fixture） | M | fixture 启停再省 0.3–0.5s/次（perf 72 次 ≈ 25–35s；L1 108 次 ≈ 35–55s） | 中：缓存失效/杀软误报需处理 |
| P2-4 | **文档基线同步**：`docs/TESTING.md:428` 的“38 个 Config 键”、`evals/README.md:5,326` 的 pack 129/语法 123/离线 1507 等旧口径统一回 `tests/docs.facts.json`；`docs/TESTING.md:105-148` 的断言计数由脚本生成或核对 | S | 消除人工误读 | 低 |

### 4.2 按变更选择测试（建议映射）

| 变更路径 | 必须离线套件 | 真机/驱动 | 评测 |
|---|---|---|---|
| `docs/**`、`*.md` | `npm run check`（docs/tasks/syntax） | 无 | 无 |
| `lib/observe*`、`lib/passwordScan.js`、`lib/roles.js`、`lib/sidecar.js` | `posture.smoke`、`observe.*`、`tools.smoke`、`schema.conformance`、`sidecar.test` | `release-live --phases runtime,features,safety`；`verify-runtime` | 无（可选 perf `ax_full` 1 轮） |
| `lib/actions.js`、`lib/cua.js`、`lib/foreground.js`、`lib/pipeline.js`、`lib/classify.js` | `delivery-chain.smoke`、`delivery.failures`、`delivery.foreground`、`action.echo`、`human.click`、`action-bounds`、`background-input.test`、`system-input.test`、`policy.test` | `release-live`（全部） | L1 插件臂 `system_input,input_gap,coordinate_click,scroll,drag,paste,background_text,background_click,show_activate` |
| `lib/verifyLocal.js`、`lib/ops.js`、`lib/ptc/*` | `tools.smoke`、`contracts.test`、`ptc.test`、`batch.test`、`visual-enhance.test` | `release-live --phases notepad,features` | perf `default` 1 轮（`ptc_*`） |
| `lib/driver/*`、`index.js`、`lib/tool-defs/*`、`lib/dispatcher.js`、`lib/config.js` | `driver.*`、`dispatcher.test`、`tool-catalog.test`、`schema.conformance`、`config.plumbing`、`dynamic-surface.test`、`package-manifest.test` | `verify-runtime`（MCP+CLI）、`release-live` | perf `default` 1 轮；L1 插件臂全量 |
| `lib/task.js` | `task.tool` | `probe-expand-host --mode task` | 无 |
| `tools/*.ps1` | `native-dialogs.test`、`native-menus.test`、`native-button-trigger.test`、`background-input.test`、`sidecar.test`、`posture.smoke` | 对应单一 probe（如 `probe-background-input`、`probe-native-button`） | 无 |
| `evals/tasks|setup|oracle|cleanup|simulate|variants` | `tasks.check` | 仅 `verify-oracles --tasks <id>` + `--variants` | 无 |
| `evals/probe-*`、`evals/release-live.mjs`、`evals/lib/release-*` | `syntax.check` | 对应单个 probe 或 `release-live --phases <单 phase>` | 无 |

### 4.3 目标耗时与验收指标

| 档位 / 入口 | 现状 | 目标 | 验收指标 |
|---|---|---|---|
| PR 静态检查 `npm run check` | 14.1s【实测】 | ≤ 20s | exit 0；16 项 docs 全过 |
| PR 离线 `npm test` | 30–60s（估） | ≤ 60s | 42 套 / 1512 项 / 0 失败（Linux 1502 跳过项需接受） |
| **PR 门禁（Ubuntu CI）** | check + test | **≤ 90s** | 仅静态 + 离线；无需桌面 |
| **快速 Windows 门禁** | 无独立入口 | **≤ 4 min**：check+test（~1 min）+ release-live runtime/features/safety（~0.4 min）+ 受影响 oracle 1–5 条（≤ 2 min） | 0 FAIL；ENV 显式列出且 `--strict` 时非 0 |
| `release-live` 全量 | 49.5–76.2s | ≤ 90s，且**不留任何测试 Notepad 标签** | 81/81；紧随其后的 `verify-oracles` TabState backup 成功 |
| oracle 全量 | 15.8 min | **≤ 9 min**（P1-1+P1-2 后）；P2-1 后 ≤ 7 min | 40/41 PASS + t13 SKIP；0 FAIL/ENV/dirty；`--strict` 下 ENV 退出非 0；连跑 2 次结果一致 |
| perf 72 | ~5 min | **≤ 2.5 min** | 72/72 PASS；`cleanupFailures=0`；`clipboardRestoreFailures=0`；中位数漂移 <15% |
| L1 插件臂 | ~15–17.5 min（双臂） | **≤ 8 min**（插件臂 51/51）；官方臂独立档 | 17/17 用例 PASS；ENV 与 `known_limitation` 分开计数 |
| L2 插件臂（默认三任务） | ~24–25 min（双臂） | **≤ 8 min**（插件臂 9/9，n=3） | 9/9 PASS；0 ENV；`MODEL_TIMEOUT` 独立计数 |
| 完整发布门禁（0.87 场景） | ~80–85 min（含重跑） | **≤ 30 min**（oracle 9 + perf 2.5 + L1 8 + L2 8 + release-live 1 + 离线 1 + 缓冲） | 所有档位全绿，无需人工关窗/TabState 人工干预 |

---

## 5. 需与其他方向交叉验证的问题（Cross-review questions）

**与“速度 / fastMode / 批量”方向（`docs/research/04-*`）**
1. `lib/config.js` 新增 `fastMode` 后，`probe-plugin-perf.mjs` 的 `DEFAULT_CONFIG` 是否同步？性能基线（`ax_full` 868ms 等）是否需要按默认配置变化重定？
2. 若产品在 `observe`/`click` 内引入事件等待或更短延迟，测试探针里的固定 `delay(250–400ms)`、`waitQuiet(2600)` 能否被统一替换为状态谓词等待（由测试侧还是产品侧提供）？
3. `batchMode:on` 的 `computer_batch` 已被 perf 的 `batch_three` 覆盖，但 `fast-batch` profile 的 42 项结果未进入发布门禁；是否要纳入？

**与“类人运动 / cursorMotion”方向（`docs/research/03-*`）**
4. `cursorMotion` 的 5 段滑行/轨迹变化会直接改变 L1 `coordinate_click`/`scroll`/`drag`/`element_actions` 的延迟中位数；测试里是否有最大时延断言会因此失败？需要同步更新 perf/L1 基线口径吗？
5. 滑行引入的额外 sleep/过渡是否与 L1 `input_gap` 的输入空闲检测（`GetLastInputInfo`）冲突（滑行本身算不算输入）？

**与“驱动 0.87 / 版本适配”方向**
6. 0.87 的 MCP 串行门禁（`serializeMcp`，0.79+）是否允许同时起多个 daemon（不同 socket）以支撑并行 fixture/并行任务？如果允许，oracle 的“非 GUI 任务并行”才可行。
7. 0.87 `FOREGROUND_DENIED` 的触发条件是否可由驱动/系统状态预判（如 `get_foreground_window` 或权限查询），以便测试侧稳定归 ENV 而不是 FAIL？
8. `text_delivery_stalled`（0.52 `type_text` 2s 读回假阴性）是否有驱动层确定性替代信号（例如插入完成事件），否则 perf 的 `background_text`/`ptc_typeText` 无法作为稳定门禁？
9. 本地 `verify_state` 语义（`untrusted_source`、可选 `null`、`invalid_predicate`）是否应从 `tools.smoke` 的 stub 升级为 `release-live notepad` 类的真机契约项，避免修复回归？
10. 0.87 默认后，0.52.13 的回退兼容验证（`CUA_DRIVER_TRANSPORT=cli verify-runtime` + `release-live`）是否保留在发布门禁里，还是接受“仅理论支持”？

**与“测试策略 / 发布策略 / 文档”方向（`docs/research/05-*`）**
11. 发布门禁是否应拆为 PR / quick / release / full 四档（本报告 §4），并把 L1 官方臂、L2 官方臂、综合任务、真实模型实验从默认 release 档移出？
12. `docs/research/*.md` 应否从 `docs.check` 的发布包链接校验中排除（当前 `05-test-strategy.md` 已让 `docs:check` 失败 1 项）？`docs/TESTING.md:428` 的旧数字（38 键 vs 39）与 `evals/README.md` 的旧口径（pack 129/离线 1507）由谁统一？
13. `verify-oracles` 的 `oracle-pass-2`（重复 oracle 确定性）与 `cleanup-initial` 默认跳过是否可接受（改由 `--strict` 开启）？若不可接受，替代的确定性守门是什么？

**与“产品 / 安全 / 性能”方向**
14. 密码扫描短缓存盲区重扫（§101）使“含普通输入框的窗口每次 observe 都重扫 sidecar（284–570ms）”，perf 的 `ax_full`/`ax_repeat` 在 0.87 上的新基线是否已重测？测试是否需要区分“带文本输入窗口”和“无文本输入窗口”两种性能场景？
15. `release-live` notepad 阶段是否应改造成“自动清理新进程 + 复用进程保守留窗”，从而去掉人工步骤（这会改变 `tests/live-action.e2e.mjs` 的既有契约说明）？
16. Windows self-hosted CI workflow（`.github/workflows/windows-selfhosted.yml`）从未运行且 probes 列表（safety/scroll/ops/modifier-drop/launch）与 `release-live` 聚合重叠——是否改为调用 `release-live` + 按需 probe 输入，并给 runner 准备“无用户 Notepad、无前台锁”的环境？

---

### 附：本次只读审计未覆盖/未验证项

- 未运行 `npm test`（会写 `.dsh-test/`，与只读约束冲突），离线耗时 30–60s 为估算；未运行任何 `probe-*`、`release-live`、`verify-oracles`、`verify-runtime`。
- 未读取被清理的 oracle 首轮（38/41 + 3 ENV）原始日志（`evals/verify-runs/` 仅剩干净的 `2026-12-29T03-39-50`），其 p01/t11/t13 细节引自 `docs/EVIDENCE.md:2441`。
- 未逐条审查 41 个任务的 setup/oracle/cleanup 实现（只抽查 p01/t01/t11/t13/t18/sec01 与共享 helper）；任务脚本层面的其他隐性缺陷可能仍存在，建议后续按 `tests/affected.mjs` 逐任务补测。
