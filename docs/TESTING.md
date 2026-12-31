# TESTING — 测试体系与验证手册

> 目的：说明如何用最低成本、可复现地验证每一层行为：离线单元/契约、真实驱动运行时、真桌面闭环、任务级 eval 与真机探针。
> 读者：贡献者、维护者、评测者。
> 状态：当前参考｜最后核对 2026-12-29（**最新 2026-12-29 输入所有权根治第二批（EVIDENCE §119）：离线 42 套/1537 项、`npm run check` 通过（语法 127/127、docs 16、tasks 907）、`release-live` 85/85（runtime 18、features 17、safety 14、notepad 36）、`probe-external-input` 23 PASS/2 ENV/0 FAIL、`probe-private-drag` 4/4 PASS、独立 `tests/input-ownership.selftest.mjs` 13 项 PASS；** **2026-12-29 输入所有权根治第一批（EVIDENCE §117）：`probe-background-input` 6 PASS/8 BLOCKED/0 FAIL（外部光标活动）；** **2026-12-29 cua-driver 0.87.0 升默认门禁：隔离 release-live 81/81、CLI verify-runtime 18/18、oracle 40/41 + t13 SKIP、L1 插件 17/17（51/51）、L2 form/scroll/visual ×3 双臂 9/9、安装后 perf 72/72，见 [EVIDENCE §104/§105](EVIDENCE.md) 与 [VERIFICATION §1.24](../VERIFICATION.md)**；**2026-12-28 工作树（0.10.0-dev.0 dev 预发布，对应 dsh 0.4.0-alpha.1；本机 dsh 已升级 0.4.0-rc.1、官方 CU 0.4.0-rc.1；含 fastMode opt-in 实现）**：`npm test` **42 套 / 1537 项 / 0 失败**（2026-12-28 含 fastMode contracts +5）；`npm run check` 通过：语法 **125/125** + `docs:check` 16 项 + tasks 校验 **907 项**；rc.1 基础验证：`evals/release-live.mjs` **81/81**（runtime 18、features 17、safety 13、notepad 33）、`verify-runtime` MCP+CLI **18/18**、host 探针 restart **12/12** / fork **10/10** / ptc **8/8** / rc3 **13/13** / task **6/6**，官方臂只读/后台冒烟 3/3 PASS、前台 3 例环境 `FOREGROUND_DENIED`（EVIDENCE §81）；**2026-12-27 快速模式阶段 1（F0/F1）**：`probe-display` 每屏 DPI（本机 150%+100%）、`probe-plugin-perf` 新观察负载指标/快速候选 profile（E0 基线 59/72、快速候选 41/42，环境失败不记 PASS，见 EVIDENCE §82）；**2026-12-28 E1–E3 真实模型 A/B**：E1 快速预设无指导未自动生效（batchCalls=0）；E2 tree 观察压缩字符 -71.6%/billable -47.8%；E3 batch steps -72.7%/wall -65.8%/prompt -78.9%（sequential 2/3、batch 3/3），见 EVIDENCE §83；**2026-12-28 引导初筛 G-B/G-O（n=1）**：`guide-batch`/`guide-observe` 两模式中性提示下 catalog 提示与 observe 描述提示均未触发 `computer_batch`/`detail`/`max_nodes` 采纳（见 EVIDENCE §84）；**2026-12-28 引导扩展 B2/O2（n=3）**：`catalog-usage`（catalog 用法摘要）与 `observe-result-hint`（>60 元素动态提示）仍 0 次 batch/有界采纳（B2 3/3 重复提交失败；observe 3 臂全 PASS；见 EVIDENCE §85）；**2026-12-28 可见性/自动有界（n=3）**：`batch-visible` 直接可见仍 0 次 batch（两臂各 2/3）；`auto-bounded` 正向 3/3，observe 字符 -75.6%/billable -72.7%（见 EVIDENCE §86）；**2026-12-28 自动有界负向/边界（n=3）**：`guide-value` 与 tree 目标 31/70/95 各臂均 3/3 PASS；auto-bounded 边界中位 billable 2626 vs 3041、target70 显式 max_nodes300、target95 query 恢复；小窗口读值 auto-bounded 额外观察（billable 4705 vs 2459），adaptive≈baseline；无条件 compact+32 不直接默认（见 EVIDENCE §87）；**2026-12-28 adaptive-v2（n=3）**：小窗口 baseline 3/3、auto-bounded 2/3（r3 空答）、adaptive-v2 3/3；边界 tree 31/70/95 三臂均 3/3，adaptive-v2 字符 -58.3%/input -34.2%/billable -24.1%，target70/95 经显式 detail/query 恢复（见 EVIDENCE §88）；**2026-12-28 `fastMode: balanced` 已实现（39 键、默认 off）**：产品配置正向 tree 目标 0/7/15 baseline 3/3 vs fast-mode 3/3，observe 3700→1051 字符（-71.6%）、input 3161→1628（-48.5%）、billable 3345→1767（-47.2%），`npm test` 42 套/1537 项（见 EVIDENCE §89）；**2026-12-24 在 `0.4.0-alpha.1` 完成迁移与基础验证**，并完成 `autonomy.systemInput`/严格前置失败、PTC `normalized`/`moveBy`、Windows 键名规范化、provider alpha 提示与外部输入干扰探针（3 轮合成输入，EVIDENCE §78）；2026-12-24 完成官方 CU alpha.1 对比复跑（L1 插件 17/17、官方 15/17；L2 默认三任务插件 9/9、官方 8/9+1 ENV；综合任务见 EVIDENCE §79）；0.9.0 发布门禁、oracle/perf 与 rc.5 历史核对（离线 41/1440、§75/§76）保留；详见 §11 与 [EVIDENCE §69–§88](EVIDENCE.md)）。
> 相关：[VERIFICATION](../VERIFICATION.md) · [EVIDENCE](EVIDENCE.md) · [WINDOWS](WINDOWS.md) · [DRIVER-SDK](DRIVER-SDK.md) · [docs/README](README.md) · [MAINTAINING](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/MAINTAINING.md) · [evals/README](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/README.md)。

## 1. 原则

1. **按层测试**：纯逻辑用离线桩；驱动契约直接执行真实 `cuaDeliver` 并注入假 `call`；GUI 行为用真机探针/闭环；任务级能力用 eval oracle（S1-S4）。真机只验证“离线测不出来”的部分。
2. **看退出码**：`npm test` 用 `&&` 串联，某一套中途抛异常时，前面几套的输出仍然全绿。判据一律是 `npm test; echo $?`、`npm run check; echo $?`、`npm run gate:*` 的退出码或 `set -e`，不能只 grep 输出；`--strict-env` / `--strict` 下 0=通过、1=FAIL、2=ENV。
3. **拒绝“测复刻”**：投递链测试直接执行真实 `lib/cua.js`，通过 `opts.call` 注入假驱动；不复制一份实现来测。
4. **schema 严格校验**：宿主会对工具输出做 `additionalProperties: false` 校验；离线用与宿主语义对齐的校验器覆盖每种返回形态，新字段/新工具必须同时加场景。
5. **动作语义 fail-closed**：`unknown` 不是成功；结构化拒绝不能上报为成功；`suspected_noop` 为终态失败；`SKIP`/`BLOCKED`/`ENV` 都不计入 pass。
6. **测试窗口按标题/HWND 清理**：Win11 记事本单进程多标签，绝不按进程名杀；清理失败如实报告 `dirty`；测试与真值产物不进仓库。
7. **事实以源头为准**：工具数、配置键、测试数、runtime 数、打包文件数、评测任务数以 `tests/docs.facts.json` 为单一事实源，由 `npm run docs:check` 校验。

## 2. 测试层与探针

### 2.1 分层矩阵

| 层 | 阶段 | 命令 | 规模/最近结果 | 能抓住什么 |
|---|---|---|---|---|
| 语法/安装脚本/文档一致性 | S1 | `npm run check` | 127 JS（含 `lib/driver/`、`lib/lifecycle.js`、`request-scope.js`、`lib/keyChord.js`、`lib/systemInput.js`、外部输入探针、eval runner、`tasks.check` 与探针入口）+ `bash -n install.sh uninstall.sh` + `docs:check` 16 项 + tasks 校验 907 项 | 语法错误、Windows glob 失效、安装/卸载脚本语法、文档/工具/配置/错误码/链接/计数/标题漂移、评测元数据漂移 |
| 离线单元/契约 | S1 | `npm test` | 44 套 / **1578** 项检查（2027-01-01 工作树；新增 ptc +7：C26/C26b/C27/C28/C28b/K2c/K2d，background-input +3：H1g/H1h/H1i；2026-12-30 为 1568/44 套、含 `uia-patterns` 13、`preemption-policy` 13、posture 3；2026-12-28 为 42 套/1537 项；更早 1507/1443/1440 保持历史口径） | 守卫、快照、schema、投递链、配置接线、自治策略/审批超时、dispatcher、`expand` 动态展开面、边界、坐标一致性、观察值/差分、query 只读、元素点击 TTL、from_zoom、modifier/私有拖拽、capture-only、回执真实性、输入安全锁存/清理语义、eval 安全、驱动归一化/传输、原生对话框/菜单/按钮、实验后台输入、sidecar 生命周期 |
| 运行时（真驱动） | S1 | `node verify-runtime.mjs` | 18 项；2026-12-24 alpha.1：CLI **18/18**（EVIDENCE §77）；2026-12-16 rc.3：CLI **18/18**；默认 MCP 2026-12-17 补跑 **18/18**（此前 DOSBox 窗口 12/18 ENV 已关闭，EVIDENCE §68）；2026-12-24 rc.5：CLI **18/18**（EVIDENCE §76） | 引擎契约、真实截图/图片块、dispatcher 路由、坐标一致、native 快照 id |
| 真桌面动作闭环 | S1 | `node tests/live-action.e2e.mjs 3` | **33/33**（2026-12-16 C28 后复跑，EVIDENCE §64；前序 §63/§54/§57） | 真实输入/焦点/窗口选择/剪贴板/独立 UIA 回读/验证/等待 |
| 新特性真机探针 | S1 | `node evals/probe-features-live.mjs` | **17/17 PASS**（2026-12-17 工作树，EVIDENCE §71；自建 WinForms fixture + owned popup，精确 HWND/PID 清理） | OCR/SoM 标注/`verify_region`/`region_changed`/`visual_expect`/`computer_popup`/`computer_batch`/`observe_after`/`expect_effect` 与默认 off 拒绝 |
| 安全运行时 | S1/S4 | `node evals/probe-safety-runtime.mjs` | **13/13**（2026-12-17 工作树复跑，EVIDENCE §71；前序 §64/§63/§57） | 密码拒绝、TTL 过期、stop/resume 锁存、驱动错误恢复 |
| 外部输入干扰（合成输入，仅评测） | S1 | `node evals/probe-external-input.mjs --rounds 3` | 3 轮：**63 PASS / 0 FAIL**（2026-12-24 工作树，EVIDENCE §78；单轮 21 项；合成输入不作为真实用户证据） | `inputGapMs` 打断/observe 不计 idle/后台不受影响；B0–B3 `desktop_busy`/光标窗口 BlockInput 还原；foreground 恢复与 `SYSTEM_INPUT_ACTIVATION_FAILED`；多实例/stop 锁存/全局输入锁存 |
| 发布前真机聚合 | S1-S4 | `node evals/release-live.mjs` | **85/85**（2026-12-29 输入所有权根治后复跑，EVIDENCE §117：runtime 18/18、features 17/17、safety 14/14、notepad 36/36；2026-12-27 dsh 0.4.0-rc.1 复跑 **81/81**，EVIDENCE §81；2026-12-24 dsh 0.4.0-alpha.1 复跑 §77；rc.5 复跑 §76；初跑 §75） | 一次共享 fixture/插件进程：runtime 18 + features 17 + safety 14 + notepad 36（独立剪贴板、UIA 指纹复核、forced/residual 清理协议）；旧单命令保留兼容封装 |
| 任务级 eval oracle | S1-S4 | `node evals/verify-oracles.mjs` / `--stage S4` | 全量 **40/41 PASS + t13 SKIP**（日志 `2026-12-16T15-13-09`）；S4 **16/17 PASS + t13 SKIP**（日志 `2026-12-16T15-04-26`；0 FAIL/ENV/dirty，2026-12-16 C28 后，EVIDENCE §64） | setup 必 ok → 空跑必失败 → simulate 必过 → cleanup 干净（AC2 双向验证） |
| 评测任务运行 | S1-S4 | `node evals/headless-run.mjs --stage S1` | 41 条任务 | 多步任务收敛、步数/成本、模型行为（Web runner 已退役） |
| 默认路径性能 | S1 | `node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3`；快速候选 `--profiles fast-image,fast-brief,fast-batch,fast-preset --rounds 3` | 12 用例 × 配置 × 3 轮；C28 后最终 **72/72 PASS**（EVIDENCE §64；首轮高负载 71/72 记 ENV）；2026-12-27 阶段 1 新增观察负载指标/`observe_repeat_image`/`batch_three` 与快速候选 profile，结果见 EVIDENCE §82；报告 `%TEMP%`，不进包 | 默认/消融/PTC/快速候选延迟、精确一次副作用、驱动调用次数、结果字符/元素数/图片字节 |
| dsh host 探针（mock provider） | S1/S3 | `node evals/probe-expand-host.mjs --mode restart\|fork\|ptc\|rc3\|task`；`--mode downgrade` | 2026-12-27 rc.1：restart **12/12**、fork **10/10**、ptc **8/8**、rc3 **13/13**、task **6/6**（EVIDENCE §81）；2026-12-24 alpha.1：同组通过（EVIDENCE §77）；rc.5 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13（EVIDENCE §76）；2026-12-16 rc.3 同组通过（EVIDENCE §63）；0.2.2-rc.5 降级 8/8（EVIDENCE §47） | `expand` 的 toolHistory 重启/fork、PTC 下一步 SDK、rc.3 Chat 预设 allowlist 与官方 provider 冲突/关闭、0.2.2 降级、alpha `computer_task` 真实委派和最终 JSON 解析 |
| 官方 CUA 对比 | S1-S4 | `node evals/probe-cu-compare.mjs` / `probe-cu-compare-model.mjs` | **最新完整对比 2026-12-24 dsh 0.4.0-alpha.1**：L1 插件 **17/17**（51/51 轮）、官方 **15/17**（`background_click` WPF 已知限制 + `show_activate` 前台环境；`input_gap` 2/3+1 ENV）；L2 默认三任务插件 **9/9**、官方 **8/9 + 1 ENV**（form r1 6 分钟超时；10 分钟复查 1/1 PASS 92.5s）；综合任务官方 **5/9 PASS+4 FAIL**（workflow 0/3、formflow 3/3、dualwin 2/3）、插件 **8/9 PASS+1 FAIL**（workflow 2/3、formflow 3/3、dualwin 3/3）；**rc.1 冒烟 2026-12-27**：插件 coordinate_click/scroll/drag 3/3 PASS，官方只读/后台 3/3 PASS、前台 3 例 `FOREGROUND_DENIED` 环境（EVIDENCE §81）；历史 2026-12-17 rc.3：插件 L1 17/17、官方 15/17、L2 双臂 9/9、复杂任务双臂各 9/9（EVIDENCE §66/§67/§79） | 同机/同夹具 L1 确定性矩阵与 L2 同模型端到端对比、复杂任务/双窗口、回执/重复提交检查；官方来源/引用见 [CU-COMPARE](CU-COMPARE.md) §1.1 与 §0 |

> 规模列中的 PASS/BLOCKED 为最近一次记录的日期与结果；逐轮历史、失败样本与环境态见 [EVIDENCE](EVIDENCE.md)。任务级 eval 的 41 条任务、阶段成员与脚本约定见 [evals/README](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/README.md)。

### 2.2 S1-S4 阶段

| 阶段 | 定义 | 非任务层 | 任务成员 |
|---|---|---|---|
| **S1 基础功能** | 单应用、确定性终态、基本 UI 原语 | 离线 44/1565、`verify-runtime` 18、`live-action` 33、`probe-winui-keys` | t01/t03/t04/t05/t06/t07/t09/t10/t21/wa2（10） |
| **S2 像素定位** | 坐标、像素、拖拽、zoom/from_zoom | `observe.coords`、`human.click`、`action-bounds` 坐标用例；from_zoom/modifier/private-drag/driver-shape/native-freshness 探针 | t11 / dpi01 / p01 / p02 / p03（5） |
| **S3 覆盖面任务集** | 多应用/文件/Office/浏览器/委派/导航/对话框/恢复/安全契约 | `probe-uia-text`、`probe-common-dialogs`、`probe-wpf-dialog`、`probe-cross-il` | t12–t20、t22、t23、w01/w02/sec01–sec04/rec01–rec03/combo01/combo02/b01/term01/a11y01/x1（26） |
| **S4 Dirty 能力任务集** | 脏桌面下的任务收敛、焦点、用户状态保留与清理 | `probe-combo-foreground`、`probe-modal-*` | t11–t18/t23/sec01–sec04/combo01/combo02/rec02/rec03（17） |

阶段是**成员标签，可重叠**：S1 10 / S2 5 / S3 26 / S4 17，成员合计 **58**，唯一任务 **41**。t11=S2+S4；t12–t18=S3+S4；t23/sec01–sec04/combo01/combo02/rec02/rec03 也含 S4；x1=S3。

边界：

- S2 的 p01-p03 需要 image 能力（native/zoom/vision）；text-only 路由失败，不记 `ENV`。
- S4 任务在 `isolation: dirty`/`both` 下使用测试自建 sentinel（窗口/身份/文件）；sentinel 失败即 fail；`both` 任务在 clean 模式不建 sentinel，在 dirty 模式建。
- t13 仍是真实网络 `ac2:none`；t18 是本地 HTTP 下载，`ac2:full`，覆盖下载链路的正向验证。
- 评测任务/阶段是静态可校验的：`node tests/tasks.check.mjs` 校验 stages、脚本四件套、AC2 与 variant、coverage 引用、P0 判定绑定。

### 2.3 真机探针最近记录（按日期）

> 本节汇总**最近一次有记录的真机探针结果**。日期不是当天时即为历史记录（仍可复现）；未重新运行的项不要当作当前发布门禁。完整输出见 [EVIDENCE](EVIDENCE.md)。

| 探针 | 最近记录（日期） | 结果 | 观察点 |
|---|---|---|---|
| `probe-winui-keys` | 历史记录（见 EVIDENCE） | 14 组 | Ctrl+A/Alt+F/Alt+Tab 的 hotkey/press_key/菜单回退可达性 |
| `probe-from-zoom` | 历史记录 | 1 项 | 真实 zoom padding/缩放后 `from_zoom` 点击命中按钮 |
| `probe-display` | 2026-12-27 | 1 项（2 屏，150%+100%） | 只读枚举 monitor/每屏 DPI+scale/virtual screen（`GetDpiForMonitor` + per-monitor DPI awareness）；单屏 BLOCKED，不改显示设置；结果见 EVIDENCE §82 |
| `probe-win-gaps` | 历史记录 | 1 项 | 只读 VS Code/VLC/Settings/WSL/CJK 语言；缺失记 BLOCKED |
| `probe-modifier` | 历史记录 | 3 项 | click element/坐标的 Ctrl 到达；0.23.2 driver drag modifier 不进入目标；0.52.13 原生 delivered |
| `probe-combo-foreground` | 历史记录 | 1 项 | blocker 前台时插件 `key()` 自动前台目标并把 Ctrl+V 送进 WinForms |
| `probe-scroll` | 2026-11-20 | 3/3 PASS | WinForms AutoScroll 向下/向上滚动与位置回读 |
| `probe-private-drag` | 2026-12-29 工作树 | **4/4 PASS**（S1 正常拖拽/S2 活跃拒绝/S3 helper stale gate/S4 注入后外部输入不恢复；EVIDENCE §119） | 真实插件 → helper → WinForms 几何/修饰键释放；`USER_ACTIVE`/`user_active` 零事件；`foregroundPreempted=true`、`foregroundRestored=false`、`userActiveAfterOwn=true`；外部干扰记 ENV |
| `probe-ops` | 2026-11-21 | 13 PASS / 0 BLOCKED | click/double/right/key/hover/verify/wait_for/activate/app_list；`nativeMenus:auto` 对 SetMenu fixture 通过（fixture 自检 GetMenu/menu-count，专用 marker）。默认 BLOCKED 退出 0；严格验收加 `--strict-blocked` |
| `probe-features-live` | 2026-12-17 工作树 | 17/17 PASS（EVIDENCE §71） | 自建 WinForms fixture + owned popup；OCR/SoM 标注/`verify_region`/`region_changed`/`visual_expect`/`computer_popup`/`computer_batch`/`observe_after`/`expect_effect` 与默认 off 拒绝 |
| `release-live` | 2026-12-18 工作树 | **81/81** PASS（EVIDENCE §75） | 聚合 `verify-runtime`/`probe-safety-runtime`/`probe-features-live`/Notepad live-action 四 phase；单 fixture/进程/驱动会话与阶段间 reset；旧入口保留薄封装 |
| `probe-enhancements-ab` | 2026-12-28 工作树 | 真实模型 A/B E2/E3 复跑（EVIDENCE §83）与引导初筛 G-B/G-O（EVIDENCE §84–§85）；历史 §72/[ENHANCEMENTS-AB](ENHANCEMENTS-AB.md) | tree full vs `detail:compact+max_nodes:32` 均 3/3，字符 3697→1050、billable 3062→1598；batch sequential 2/3（r2 重复提交）vs batch 3/3，steps 11→3、wall 75.98→25.97s、promptTotal 114549→24219；`guide-batch`/`guide-observe` 用 `%TEMP%` 插件变体副本（catalog/description/结果文本/可见性/默认参数）中性提示：n=1、n=3（B1/B2/O1/O2）、`batch-visible`、`auto-bounded` 均未通过“模型主动选择”触发 batch/有界参数（0 次）；`auto-bounded` 默认模拟正向 3/3、字符 -75.6%/billable -72.7%；负向/边界 `guide-value` 与 tree 31/70/95 各臂 3/3（auto-bounded 小窗口读值额外观察；边界可经显式 max_nodes/query 恢复；compact-only/adaptive 边界 billable 更差）；adaptive-v2（>60 元素、非 force/query/annotate/ocr/depth；detail/max_nodes 独立覆盖）小窗口 3/3、边界 3/3（字符 -58.3%/billable -24.1%）；见 EVIDENCE §84–§88；OCR/像素标注历史见 §72 |
| `probe-cache-ab`（E1/E2） | 2026-12-28 工作树 | 真实模型 dispatcher light/heavy n=3（EVIDENCE §83） | 默认 vs 快速预设（`imageDedup:auto`+`batchMode:on`）两臂全 PASS，但 `computer_batch` 调用 0、无 dedup 命中，差异不归因预设；`observeDedup:brief` light 无 dedup stub；`--plugin-config` 生效 |
| `probe-plugin-perf`（快速候选） | 2026-12-27 工作树 | 见 EVIDENCE §82 | 新增 `fast-image`/`fast-brief`/`fast-batch`/`fast-preset` profile、`observe_repeat_image`/`batch_three`、`details.toolCalls` 观察负载与 driver 按工具聚合；不改产品默认 |
| `probe-expand-host` | 2026-12-17 工作树 | restart 12/12、fork 10/10、ptc 8/8、rc3 13/13 PASS（EVIDENCE §71） | mock provider 临时宿主：expand observe 新增 2 工具（`screen_zoom`+`computer_popup`），初始 25 / 展开 27；toolHistory 重启/fork 投影、PTC 下一步绑定、Chat 预设与官方 provider 提示 |
| `probe-launch` | 2026-11-20 | 7/7 | app_launch pid/window、子进程 IL 实测、驱动侧 alt+F4/关闭按钮、基线窗口保留 |
| `probe-modifier-drop` | 2026-11-20；Excel 分支 2026-11-22 | 5/5 + Excel BLOCKED | Explorer Ctrl+drag 复制、普通 drag 移动、无卡键；Excel 分支已实现检测/临时 xlsx/UIA DataItem 几何/Ctrl+drag/Ctrl+S/OOXML 校验/精确 HWND 关闭，但 A2 不动、E2 为空 → 拖拽未启动，仍 BLOCKED；`--strict-blocked` 时 BLOCKED 为 exit 2 |
| `probe-modal-timeout` / `probe-modal-escapes` | 2026-11-20 | 10 PASS / 13 BLOCKED；6 PASS / 4 BLOCKED | MessageBox 期间 AX 树 0@1s/5s/15s、capture 1.5s、驱动 click/key/bring 阻塞、原生 WM_COMMAND 关闭、触发 click 随模态关闭返回；VK_ESCAPE 无效 |
| `probe-native-dialog` | 2026-11-20 | 9 PASS / 0 BLOCKED | UIA trigger → `screen_observe` native-dialog 2 按钮 → `computer_click(No)` BM_CLICK 关闭、state cancelled=1；double/key 明确拒绝 |
| `probe-common-dialogs` | 2026-11-22 | 6 PASS / 0 BLOCKED | WinForms Open/Save/Font/Color/Print：标准 `#32770`、`modal=owner-disabled`、Cancel `BM_CLICK`、state result=Cancel；不覆盖 WPF/WinUI/自定义 shell 对话框 |
| `probe-gesture-truth` | 2026-11-22 | private PASS；driver move BLOCKED | WinForms 记录 down/move/up + Ctrl：private 路径完整；driver 原生 drag 只看到 down/up、无中间 move，记 BLOCKED |
| `probe-wpf-dialog` | 2026-11-22 | 7 PASS / 0 BLOCKED | WPF 模态 class=`HwndWrapper[...]`、owner 主窗口 disabled、UIA 5 元素、capture-only 可用、native scan=null |
| `probe-chromium-dialogs` | 2026-11-22 | 1 PASS / 2 BLOCKED | Chrome 页面可加载；合成 click 未弹出 file chooser；Ctrl+P 未产生可识别 print 窗口 → BLOCKED |
| `probe-cross-il` | 2026-11-22 | 只读 PASS；UAC 复跑 7 PASS / 0 BLOCKED | 高 IL sink/拒绝有证据（sink RID 12288/rank 2；helper medium/rank 1；`uipi`/0 events）；`IntegrityRank` off-by-one 修正后复跑通过 |
| `probe-native-button` | 2026-11-21 | 4 PASS / 0 BLOCKED | 自建 WinForms Delete + MessageBox：原生触发 1.2s 返回、opened=1；native-dialog 点 No、cancelled=1；10s latch 阻止重复 |
| `probe-background-input` | 2026-11-21 | 默认 14 PASS / 1 BLOCKED；提权 14 PASS / 0 BLOCKED | 自建 native message/pointer/touch-only/mouse-only/cover：B0 click/text/key、B1 synthetic、B1 WM_TOUCH-only、B1 mouse-only 鼠标提升、B3 window 通过；B1 光标 helper `cursorDrift=0` 判定；严格 B2 非提权 `BlockInput` 被拒 → BLOCKED，`--elevated`（UAC）PASS；`cursor-clip` PASS；0 FAIL |
| `probe-background-input` / `probe-external-input`（B3 见证） | 2026-12-29 | 14 PASS/1 BLOCKED/0 FAIL；外部探针 22 PASS/2 ENV/0 FAIL | B3 window anchored 必须同时有独立见证：windowMoved=true、anchoredRect 与 cursorBefore-(50,50)-border 一致、夹具 WM_MOVE 日志匹配 anchoredClient、恰一次 MOUSEDOWN/MOUSEUP 落在请求客户区(50,50)、cursorStable=true；未移动/点击瞬间光标漂移记 BLOCKED/ENV，不记 PASS；夹具 DPI 逻辑坐标按窗口尺寸换算物理像素 | 见 EVIDENCE §109 |
| `probe-native-freshness` | 历史记录 | 2 项 | 文本变化后 driver 截图与插件 native 图的 hash/字节数是否更新；未复现“AX 已变而 PNG 不变” |
| `probe-driver-shape` | 0.52.13 记录 | 1 项 | 默认/显式 `tree_format`、window_bounds、frame/screenshot_frame、session、zoom MIME、click 回执 |
| `probe-platform` | 2026-11-21 | 1 项 PASS（win32） | win32 + PowerShell 5.1 + 41 条任务定义 → PASS；非 Windows 只报 BLOCKED（Linux 非门禁） |
| `probe-uia-text` | 2026-12-15 | 8/8 PASS | PTC `selectText` 持久协议（text/prefix+cursor/not_found）；自建 WPF TextBox；精确 HWND 关闭 |
| `probe-ptc-live` | 2026-12-15 | paste 8/8、inputgap 8/8 | 自建 WPF fixture 无模型真机验证（EVIDENCE §47） |
| `probe-expand-host` | 2026-12-27 | restart 12/12、fork 10/10、ptc 8/8、rc3 13/13、task 6/6（0.4.0-rc.1）；2026-12-24 alpha.1 同组；rc.5 同组无 task；downgrade 8/8（0.2.2-rc.5） | 临时 `DSH_HOME` + mock provider；不触碰用户会话（EVIDENCE §47/§63/§76/§77/§81） |
| `probe-cache-ab` | 2026-12-16 | opencode 3×3 = 9/9（2026-12-15）；official smoke ENV（QUOTA） | 探针支持 `--provider deepseek-official`、多模型、`--tasks light,heavy`、wire 捕获与脱敏/安全 junction 清理；2026-12-27 新增 `--plugin-config <file>` 覆盖插件配置；2026-12-28 E1/E2 真实模型 light/heavy n=3 已跑（两臂全 PASS，但无 batch/dedup 命中，见 EVIDENCE §83）；官方 `deepseek-flash` 1 轮 light smoke 在首个模型请求处因 `QUOTA: Insufficient Balance` ENV（EVIDENCE §65）；opencode 回退路由历史结果见 EVIDENCE §49；expand 仍 opt-in/默认 dispatcher |
| `probe-cu-compare` / `probe-cu-compare-model` | 2026-12-27 | rc.1 冒烟：插件 coordinate_click/scroll/drag 3/3 PASS；官方只读/后台（capabilities/ax_full/background_text）3/3 PASS，前台系统输入 3 例 `FOREGROUND_DENIED`（T3 Code 前台锁环境，EVIDENCE §81）；完整对比最近为 2026-12-24 dsh 0.4.0-alpha.1：插件 L1 17/17、官方 15/17（WPF `background_click` 已知限制 + `show_activate` 前台环境；L1 `input_gap` 1 次真实输入 ENV）；L2 默认三任务插件 9/9、官方 8/9+1 ENV(timeout)（PASS-only 总 wall 1,238.7s→658.7s、总 token 2,867,262→665,359）；综合任务官方 5/9 PASS+4 FAIL、插件 8/9 PASS+1 FAIL（总 wall 1,499.7s→660.1s、总 token 4,285,588→1,795,728；官方 workflow 0/3、dualwin r3 submits=2；插件 workflow r1 clicks=2） | 同一台 Windows 11/同一 fixture/同一模型（opencode-go/deepseek-v4.1-flash）；L1 探针加固 `waitQuiet`/input_gap setup 静默与 ENV 分类；官方 `background_click` WPF 已知限制（EVIDENCE §79/§81，详见 [CU-COMPARE](CU-COMPARE.md) §0）；官方 rc.1 `progressiveDisclosure` 默认 true 会影响后续 L2 口径 |

### 2.4 分层门禁与测试真值（2026-12-29 M1）

| 入口 | 层级 | 命令/内容 | 目标/约束 |
|---|---|---|---|
| `npm run gate:pr` | PR/本地快检 | `node evals/gate.mjs --tier pr`：语法+docs+tasks（含 gate manifest 校验，`check` 脚本已串接 `gate:validate`）+ `tests/run-suites.mjs` 并行离线套件（默认并发 4，每套 120s 超时，44 套/1565 项断言不变）+ `npm pack --dry-run --json` 文件数校验 | 不占桌面；并行离线约 10–15s（旧串行约数十秒）；不缓存结果 |
| `npm run gate:merge` | merge/pre-release 真机 | 上述 + `release-live` 85 + CLI `verify-runtime` 18 + **gate-core 16 条 oracle**（`evals/lib/gate-core.mjs`：`sec01,sec02,sec03,sec04,t01,t05,t11,t14,t15,t16,t18,t20,p01,combo01,w01,a11y01`，`--strict-env`）+ perf `default` 1 轮 + 敏感用例（`background_text,ptc_typeText,ptc_paste`）3 轮（`--strict-env`） | 专用交互式桌面：预检无 Notepad/driver daemon/版本；`desktop-lock` 串行；不含全量 41/L1 官方臂/L2/t13；目标 8–11 min |
| `npm run gate:nightly -- --day A\|B\|C` | 夜间分日轮转 | Day A 全量 oracle 41 + release-live + perf default 3 轮 + external-input 1 轮；Day B gate-core + dirty isolation 6 条 + L1 插件臂 1 轮 + host restart/ptc + perf ablation 1 轮；Day C L1 插件臂 3 轮 + L2 插件臂 form/scroll/visual 1 轮 + oracle-mutation | 仍串行 + 桌面锁；ENV/FAIL 分列 |
| `npm run gate:release` | 正式发布 | `git diff --check` + check/test（并行）+ release-live + CLI runtime + **全量 oracle 41 (`--strict-env`)** + **perf 72 (`--strict-env`)** + pack | 等价于 `PUBLISH.md` §3 全量清单；正式发布仍需用户明确授权与干净 bump 提交 |

**错误真值/退出码**：`verify-oracles --strict-env` 中脚本 `exit 2`（或结构化 `envError/envKind`）与 runner 超时/启动失败为 ENV，普通非零/断言失败为 FAIL（外层 PowerShell catch 已不再把未预期异常写成 ENV）；仅 ENV 时自动单任务重试 1 次（先确认 cleanup 干净，记录 `attempts/envRetries/firstFailure`，重试通过仍保留标记，不隐藏），FAIL 不重试；`--resume <summary.json>` 仅复用任务脚本/helper/变体 hash 一致且原状态 PASS 的任务。`probe-cu-compare --strict`（FAIL→1、仅 ENV→2；`FOREGROUND_DENIED→ENV(foreground_lock)`，官方 WPF `background_click→KNOWN_LIMITATION` 不计 FAIL，`combineVerdicts` 混合 PASS+ENV 返回 ENV）；`probe-cu-compare-model --strict`（`MODEL_TIMEOUT` 独立于 ENV；正则只在无 finalText 且无 tool 结果时判模型/凭据 ENV；`env` 数组、`passWithToolErrors` 计数）；`probe-plugin-perf --strict-env`（已知白名单 `classifyEnvKind` → ENV，仍非零；p95 与每用例 `env` 输出；默认模式保持非 PASS 退出 1 兼容）；`release-live notepad` 只关闭本次新启动的精确 PID/HWND 窗口（`cleanup` 记录实际结果；复用用户进程时 `residual/ok=false/dirty`，不按进程名杀）；`host-probe` 超时 `taskkill /T /F` 回收进程树。

**测试产物**：报告写 `%TEMP%` / `evals/verify-runs/`（gitignored）；门禁只读退出码 + summary JSON，不读 `tail/grep` 判绿；研究文档 `docs/research/` 不进入 npm 包（`package.json` `files` 含 `!docs/research/`，pack 仍 131）。

**M2 提速/快赢（2026-12-29 已实现，详见 EVIDENCE §107）**：`evals/lib/common.ps1` 按 task id 惰性加载 `image.ps1`/`office.ps1`/`sentinel.ps1`/`security-fixture.ps1`（未知 task id 回退全载，避免每个 PowerShell 步骤编译 S4ImageMask/加载 office 程序集）；`verify-oracles` 默认把单任务内 oracle 步骤（`oracle-empty → simulate → oracle-pass → oracle-pass-2`）交给单个 `evals/lib/verify-batch-host.ps1` 顺序执行（`&` 调用保持每个脚本自己的 `exit`/JSON 回执；exit 2 停止后续；外层超时 `taskkill /T/F`；`--no-batch` 回退逐进程）；`oracle-pass-2` 默认仅对产物/状态敏感任务与 `sec01–04` 执行（14 条；其余记录 `repeat=skip` + `pass2Skipped`；`--full-pass2` 强制全量，`taskFingerprint` 含 batch host 与 common）；插件快赢：`check_permissions` 2s 有界超时（不写缓存；非 serialize 软超时不重置 child；0.79+ serialize 超时 reset 后由队列队首重新 `startChild` 并重启 MCP，避免 `mcp not ready`/`A turn is in progress`）；**2026-12-30 更新**：观察/截图/PTC capabilities 改为只读 `cachedDriverAccess()`，不自动触发 `check_permissions`（0.87 实测 1–14s 且占串行队列，EVIDENCE §128）；显式 `driverAccess()` 6s 超时/失败退避 15s；`verifyLocal` 元素谓词 pid 已知时直接 `get_window_state` 快路径（失败回退 `list_windows`，`tools.smoke` stub 断言调用次数与回退）；`wait_for` 自适应 `max(pollMs, lastVerifyMs)`。

**输入所有权 Phase 1a/2（2026-12-29 已实现，详见 EVIDENCE §108）**：新增纯函数 `lib/activity.js`（自有注入账本 + 活动判定）与进程内租约 `lib/inputCoordinator.js`；`lib/inputGap.js` 增加默认活动准入（`foregroundActivityAdmission`）；`tools/background-input.ps1` 新增只读 `activity` 命令并修复 `InputIdleMs` 32 位 tick 非单调/未知值 fail-closed；`lib/cua.js`/`lib/foreground.js` 居中接入显式前台/自动 L2/L3 复查、发送前复查、前台 CAS 恢复、`foreground_changed` 抢占映射与整段真实输入租约；`lib/actions.js` 私有拖拽去掉无条件二次恢复并传 `skipActivate`（`tools/private-drag.ps1` CAS 恢复/`foregroundPreempted` 回执）；`lib/ops.js` 真实指针悬停、`lib/backgroundInput.js` B1–B3 与 `lib/ptc/tool-interact.js` paste 同样接入；`lib/receipt.js`/`lib/trajectory.js`/`lib/ptc/*` 投影 `userPreempted/foregroundBefore/After/realPointerMoved/userActive` 与新错误码；`backgroundInput.js` B3 外部移窗归类 `[USER_PREEMPTED]` 不锁存。离线测试：`tests/delivery.foreground.mjs` F22–F42（活动/自有注入/延迟区间/CAS/抢占/租约互斥/等待/中止/TTL/并发前台串行）、`tests/background-input.test.mjs` I5c/I5d（B3 不锁存 + B1–B3 用户活跃让出）；真机 `evals/probe-external-input.mjs` 新增默认活动准入场景（外部活跃时前台点击/激活 `USER_ACTIVE` 零派发；静默后点击成功，若外部输入中途插入记 ENV）。

**输入所有权根治第一批（2026-12-29 已实现，详见 EVIDENCE §117）**：① `lib/activity.js` + `tools/background-input.ps1` 以 helper 同一时刻 `capturedAtUtc - idle` 精确计算 `lastInputAt`；长自有窗口（>1500ms）或旧响应无法完整证明区间属于自己时 `ownAmbiguous` fail-closed，不再按交集误扣用户输入；`decideForegroundGate` 自动 L2/L3 不再因 `ownInput` 视为无限空闲，且目标不在前台一律 `FOREGROUND_CONTENDED`（不再按 5000ms 空闲抢用户前台）。② `lib/driver/transport.js` 新增发送边界 `preSendGuard`（MCP 严格串行队列获权 + child ready 后、写 stdin 前；CLI spawn 前），拒绝抛 `pre_send_rejected` 并由 `cua.js` 转结构化 `not_sent`（不重试/不升级）；`onSendStart/onSendEnd` 在实际发送时刻登记自有注入，不再包含排队等待。③ `lib/foreground.js` `restoreForeground` 在 `userActive` 时跳过（含 timeout/stale）；`bringToFrontAndRun` mid-probe 用户活跃时按 CAS 撤销本次抢来的前台。④ `tools/private-drag.ps1` 注入前/恢复前独立检查用户活动（传 `previousFg/gateLastInputAt/minIdleMs`），用户抢占时不恢复旧前台，修复 `skipActivate` 路径无法恢复原前台的问题。⑤ `app_launch` 真实驱动路径启动前活动准入并持 `app-launch` 租约（stub 测试路径不变）；`inputGapGate` helper 不可用/探针失败 fail-closed `ACTIVITY_UNAVAILABLE`；B0 `PostClick` 移除伪造 `WM_ACTIVATE`。离线：`delivery.foreground` F23b 精确 capturedAt/歧义/外部输入断言、F22 扩展不抢非前台；新增独立 `tests/input-ownership.selftest.mjs`（10 项 PASS，未计入 npm test 42/1537）。真机：`release-live` **85/85**（runtime 18/18、features 17/17、safety 14/14、notepad 36/36）；`probe-background-input` 6 PASS / 8 BLOCKED / 0 FAIL（BLOCKED 为外部光标持续活动，不冒充 PASS）。

**输入所有权根治第二批与证据补强（2026-12-29 已实现，详见 EVIDENCE §119）**：① 阈值分级：显式/默认 `DEFAULT_USER_ACTIVE_MS=1000`，同窗自动 L2/L3 与 private-drag 长手势 `AUTO_SAME_FOREGROUND_ACTIVE_MS`/`LONG_GESTURE_ACTIVE_MS=1500`；`foregroundActivityAdmission({settleMs})` 双采样（`ACTIVITY_SETTLE_MS=120`）：二次 idle 必须单调增长且前台不变，否则 `USER_ACTIVE`；应用于 transport `preSendGuard` 与 private-drag midGate。② `tools/private-drag.ps1`：`SendOne` 记录 `LastOwnSendTick`；helper 在 up 后 70ms 等待前/清理后分别检测最后自有注入后的外部输入，`userActiveAfterOwn` 时跳过恢复并标 `foregroundPreempted`；gate 改用 `gateLastInputTick`（helper `activity` 返回 `capturedTickMs/lastInputTickMs`，单调 tick 容差 10ms），修复 `skipActivate` 分支误把 `previous` 与目标比较导致带 previousFg 时失败；兼容旧 `gateLastInputAt` 回退。③ `evals/probe-private-drag.mjs` 四场景：正常拖拽、活跃用户插件拒绝、helper stale gate、F24 持续输入后不恢复旧前台；本机静默桌面 4/4 PASS（脏桌面记 ENV 不冒充 PASS）。④ `evals/probe-external-input.mjs` 新增场景 6 `runAutoNoSteal`：非前台目标+长空闲（≥1700ms 等待，覆盖旧 5000ms 语义）下以空白坐标触发 `synthetic_events/unverifiable` 自动 L2/L3 路径，断言 `FOREGROUND_CONTENDED`/阻止自动前台升级、`safetyClicks=0`、前台不变；外部切换前台记 ENV。⑤ `tests/driver.transport.mjs` T13/T16c 补 serialize 队列 `preSendGuard` 在队首完成/child ready 后运行、拒绝零 stdin 写入/零 hooks/队列恢复、guard 抛出→`ACTIVITY_UNAVAILABLE`、非 serialize 并发隔离、超时 `onSendEnd` 恰好一次（断言并入现有 check，离线计数不变）。⑥ `evals/lib/release-phases/notepad.mjs` `app_launch` 增加 UIA 独立枚举 before/after 新 Notepad 窗口/进程 + 回执 pid/window 绑定 + scratch 不变见证；`--phases notepad --rounds 1` 14/14 步通过，全量 `release-live` 仍 85/85；外部输入探针新增场景 6 自动升级非前台不抢占（见 EVIDENCE §120，`--rounds 1` 23 PASS/2 ENV/0 FAIL）。⑦ eval truth：`evals/lib/common.ps1` 新增 `Get-S4TaskTruth` 固定 t13 论文 SHA-256/大小（上游漂移→setup ENV），t13 oracle/cleanup 改用仓库真值；t12 oracle 去除 `seedHash` 依赖；t18 setup/oracle/cleanup/mutate 使用仓库 fixture 哈希并移除 state 哈希字段，oracle 绑定 `runId → downloadName`。

**Eval oracle 回归修复（2026-12-30，详见 EVIDENCE §121）**：全量 `verify-oracles --strict-env` 首次在 9bcac92 暴露 §110–§113 后的 5 个回归：`simulate/rec02,t20,t23` 未写 oracle 要求的 `events` 顺序数组 → 已补；`oracle/rec03.ps1` 在 PowerShell 5.1 把行首 `-and` 续行解析为命令名 → 改为行尾 `-and` 并在 catch 记录 `oracle exception`；`dpi01` cleanup-initial 遇陈旧 sandbox state 失败，清理后定向通过。第二轮全量 39/41 PASS + t13 SKIP + 1 瞬时 FAIL（t21 计算器读回 0，定向重跑 PASS）；尚未取得单次全量 40/41 + t13 SKIP 干净记录。perf 72 在外部输入活跃桌面出现 `USER_ACTIVE`/`OBSERVE_REQUIRED`/`OPERATION_TIMEOUT` 后停止，需静默桌面复跑。

**S4 双版本 Profile（2026-12-30 已实现，尚未运行时验证；见 EVIDENCE §122）**：17 条 S4 任务均拆为 `simple`（默认快速回归）与 `realistic`（复杂综合 bench）两套题面（`<<<PROMPT_SIMPLE` / `<<<PROMPT_REALISTIC`）。通过 `S4_PROFILE=simple|realistic` 与 runner `--profile`（别名 `--bench-profile`，`simple|realistic|both`，默认 simple）选择；`verify-oracles`/`headless-run` 默认行为不变，realistic 日志带 `-realistic` 后缀并写入 `profile` 字段；`npm run oracle:realistic` / `npm run bench:realistic` 为 optional 入口。t11 realistic 恢复实心参考图且不预置画笔宽度，t12 realistic 使用空白 PowerPoint `/N` + 页脚 `seed:S4-T12` 参考图/题面 + AC2 fixture 页脚；其余 S4 任务 realistic 先落题面差异（setup/oracle 共用确定性终态）。**本批按用户要求未运行任何运行时/模型/oracle 测试**，仅做静态语法校验。

**Fast Mode 2.0（2026-12-30 已实现核心 P1/P2；见 EVIDENCE §123）**：`fastMode: balanced` 下默认/`ax` 观察（非 force/query/annotate/ocr/depth）的小树与大树都默认 `detail=smart`（紧凑索引保留短标签、值角色短值、密码 `***`、状态标记与紧凑 `@x,y`），按约 4200 字符/32–200 节点动态预算展示（预算内全部保留）；完整可交互树仍写入快照，fastMode 下的 `query` 在本地快照过滤并保留 `snapshot_id`/编号可直接动作；header 条件提示按窗口去重、坐标/权限静态说明按 Agent 去重；自动启用 `imageDedup`；PTC `getState.tree` 在 fastMode 下用 compact 渲染且 `elements`/token 完整。显式 `detail` 只覆盖格式、`max_nodes` 覆盖展示上限、`force:true` 恢复完整树；`fastMode:off` 行为不变。本批离线 contracts B7–B11 已同步验证（B7 更新为小树 smart + 静态说明去重）；随后 P3.0/P3.1 落地 `fastMetrics`（per-Agent RuntimeState + trajectory summary）与 fastMode 下 unverified/suspected click/key 自动 `post_observe`（B11 验证），PTC `getState` compact tree 已计入 `ptcCompactStates`；P3.3 已完成 `evals/probe-fastmode-v2.mjs` 真机实验并在 fastMode+0.87 显式 depth 上门控 `max_depth` 下推（`depthPushdowns`）；真实模型 P3.5 仅完成 n=1 冒烟（深目标 70/95 fast-mode 2 steps/1 call/22.51s vs baseline 5 steps/4 calls/56.41s，均 PASS；见 EVIDENCE §126），另做代表性真实任务 trajectory 分析（t23 基线/fast 均 PASS、t15 fast 超时受环境干扰、t16 fast PASS 并验证 `fastMetrics` 写入与 3 次冷却跳过，见 EVIDENCE §127）；小树 19 元素真机对照首条 1235→1191 字符、第二次 1247→970 字符（-22.2%，两次合计 -12.9%，全部元素/值保留）与前景自适应等待真机探针见 EVIDENCE §128；`trajectory.js` 在每工具结束同步 `fastMetrics`，`postDiffCooldown` 在同窗口 `unavailable` 后 60 秒内跳过自动复核，n≥3/多模型与 S4 simple/realistic 全任务 A/B 仍未执行。

## 3. 离线套件（`npm test`）

### 3.1 套件清单

> 套件按 `package.json` 的 `npm test` 顺序串联；断言数取自 2026-12-30 工作树实际输出，合计 **1578**（44 套；2027-01-01 新增 ptc +7：C26/C26b/C27/C28/C28b/K2c/K2d 与 background-input +3：H1g/H1h/H1i；2026-12-30 为 1568，新增 `uia-patterns` 13 项 + `preemption-policy` 13 项 + posture 3 项；2026-12-29 为 1537/42 套；较 2026-12-24 的 1507 新增 contracts fastMode B7–B11 共 5 项；2026-12-24 较 2026-12-18 基线 1440 新增 task T11 alpha 最终文本解析 3 项、systemInput/严格失败/PTC normalized/键名规范化 64 项：`system-input` 23、`policy` +15、`ptc` +19、`config.plumbing` +3、`key.xaml` +4；历史 1440 含缺陷修复 trajectory +4、contracts +7、batch +22、visual-enhance +15、ptc +1，共 +49，及能力—应用面新增 `capability-catalog` 10、`dispatcher` +6、`contracts` +1）。新增/删除断言后以实际输出为准，并同步 `tests/docs.facts.json`。

| 套件 | 断言 | 主要覆盖 |
|---|---:|---|
| `posture.smoke.mjs` | 45 | 零审批姿态、密码硬保护（AX/UIA/结构位/掩码）、极危注记、桌面降级、快照新鲜度、执行侧接线、zoom pid/500px/fromZoom、compact 明确失败；持久密码扫描 sidecar 复用/并发/失败降级；扫描短缓存命中/失效/5s TTL/16 条 FIFO/盲区强制重扫 |
| `tools.smoke.mjs` | 29 | stop/resume 锁存（含 stop 清理 privateDrag/MCP；end_session 失败/超时有界等待与注记）、verify unknown≠成功、0.87 本地 verify 会话 end/start、本地 verify untrusted_source（Document/TextArea）与可选 null 字段缺省、wait_for 超时、clipboard/menu/hover、失败回执、engineRefusal、menu 路径指引（`/`、`->`、`→`） |
| `delivery-chain.smoke.mjs` | 13 | 真实 `cuaDeliver`：三级链/恢复、hotkey 不 L3、background/foreground 模式、无 pid、未确认恢复、L3 重试失败不假报完成；element_token 不 L3；press_key advisory escalation 不升级；element_token click/scroll 不重复执行 |
| `schema.conformance.mjs` | 52 | 25 个工具 / 52 个场景，按声明 schema 严格校验正常/拒绝/驱动错误/降级/query 只读/窗口激活/modifier click/relative 坐标形态（click/double/right/drag/hover） |
| `observe.dedup.mjs` | 22 | summary/brief/off、force、动作后全量、标题/值/enabled/selected/actions 变化、filter/差分全量与关闭、时间噪声、apply 重置快照/身份缓存、DEDUP 缓存有界 ≤64 |
| `observe.truth.mjs` | 29 | 输入值外显/预填字段优先 set_value、密码隐藏、标题/值/字符数差分、降噪 stub 关键控件、同标题多窗口警告、中英别名、Document 正文不泄露、顶层菜单栏、文档不置脏、query 只读/旧快照已清除、无目标跳过 shell 表面、另存为默认目录提示、地址栏建议提示 |
| `observe.coords.mjs` | 20 | 文本 `@(x,y)` == 结构化 `elements.x/y` == 减窗口原点；window_id 精确匹配；同 pid 多窗口 z 序；缺 bounds 降级；overlay 过滤；z 序提示；源图尺寸提示；native 快照 id + **per-Agent 单例**；跨窗口旧 id 拒绝 |
| `key.xaml.mjs` | 43 | XAML 无 AcceleratorKey 指引；auto 两次 token 点击；歧义/缺失/非白名单不回退；投递失败不 ok:true；对话框 press_key 回退并指向 set_value 覆盖；alt+f/ctrl+a 的 xamlPressFallback；组合键默认前台；win+r fail-closed；Windows 键名别名归一（enter/esc/page_up/arrowup/del/delete）、组合键归一、未知键 `[invalid_key]` 零派发 |
| `menu.receipt.mjs` | 8 | `effect:unverifiable`/effect 缺失必须 ok:false + 先观察；confirmed 成功；数组 path 可用 |
| `human.click.mjs` | 27 | 元素点击 TTL、background 不滑行、auto 单次/human 5 段/off 零移动、同目标跳过、tokenless 回退、from_zoom 映射/缺失/跨窗口拒绝、modifier 规范化/自动前台/非法值、hold_ms 透传/上限/驱动 clickHold=false 拒绝 |
| `action.echo.mjs` | 44 | 坐标/元素回显、密码值隐藏、重复点击抑制、观察变化放行、actionGuard=off、double_click 不拦、modifier 签名区分、app_launch 语义、activate、stale 清快照、verifyAfterAction、输入回读/保存门禁、set_value、Document 不泄露、菜单注记、无 Document type 保留快照、标题栏拖动注记/清快照；内部回读不消费差分基线（set_value/type_text） |
| `delivery.failures.mjs` | 34 | background/foreground/delivery_failed 对 click/type/scroll/drag/set_value 全部 ok:false；纯 unverifiable 仍 ok:true；`background_delivery_failed` 与 0.52.13 press_key advisory 形状按未验证成功；click/key/type 驱动超时回执分别指向对话框/不重复按键/部分写入；`text_delivery_stalled` 失败回执提示先观察勿重试；候选 window_id、目标已消失、enforce 消费 |
| `delivery.foreground.mjs` | 31 | 真实 `cuaDeliver`：force + foreground_unavailable → 精确 window_id 的 L3 → 恢复；重试失败如实报未送达；hotkey 升级；非 foreground 异常保持抛出；force + unverified 指针前置单次；type 不前置；preflight bring/click 超时透传；0.52.13 press_key advisory 分类/settleAction/PTC 映射 |
| `observe.failure.mjs` | 10 | notFound/不同窗口降级保留旧快照；同窗口降级清空；overlay 拒绝保留；suspect 后去重强制全量 |
| `trajectory.test.mjs` | 24 | 文本脱敏、驱动归属、AX 树不落盘、computer_do 透明、unverified/stub/suppressed/移动数、动作后复核不误报、modifier 独立签名、driver 手势参数保留、policy_decision 审计事件；driver escalation/hint/summary 隐私摘要；T20–T23 结构化 `ACTION_META` 白名单/安全后置摘要/计数器/哨兵不落盘/meta 优先 |
| `eval-safety.mjs` | 106 | 禁止按进程名杀；Explorer/Paint/Office/浏览器状态化 Open/Close；Notepad ProtectHwnd/orphan seed；标签枚举/ExpectedTabs/owned 对话框/UIA 关闭/测试标签丢弃；同 pid 模态归属；dirty helper/Downloads hash 清理 |
| `notepad-tabs.test.mjs` | 10 | 纯标签分类：精确/额外用户标签/已修改/未知后缀/双标签/数量不符；Save As 后允许的最终标签；TabState 只清测试路径 |
| `task.tool.mjs` | 21 | 子 agent 请求构造、结构化结果、alpha 最终文本 JSON 解析（T11）、超时、无服务配方、outputSchema 降级、预算、delegation deny |
| `config.plumbing.mjs` | 41 | **39 个 Config 键** ↔ `cfg` ↔ 读取点三向比对（39 项断言覆盖 39 键；`autonomy.systemInput` 是嵌套子键不增顶层计数）；行为哨兵；数字 window/window_id 提示归属；autonomy blockedApps、`approvalTimeoutMs` 透传/默认不传与 `systemInput=deny` 哨兵；ptcBridge on/off 注册哨兵 |
| `policy.test.mjs` | 72 | auto/locked/guarded 矩阵；blockedApps/sensitiveApps/allowlist；aumid:/path: 身份与路径前缀；真实指针/子 Agent/委派；guarded 询问/缓存/按 Agent 隔离/取消/无服务 fail-closed；默认不传/配置透传 `timeoutMs`、`ASK_TIMED_OUT` fail-closed 不缓存（管线级）；`systemInput` auto/ask/deny 纯矩阵与组合审批（sensitive+system-input、hover real 覆盖）、B1–B3 分类、升级策略；集成 deny/ask/子 Agent 零派发与缓存；relative 0/999/越界与 double/right 坐标；图像预检；status provider 冲突/alpha 默认提示/无有效 provider 提示 |
| `system-input.test.mjs` | 23 | 真实 pipeline/cuaDeliver/foreground + 假 transport：默认 auto；deny 显式前台/组合键/修饰键/真实指针/私有拖拽零派发与保留快照、后台 UIA/单键/虚拟悬停仍可用；deny 不拦 activate/app_launch；deliveryMode=foreground+deny 拒绝；auto 后台不可用+deny 禁止 L2/未验证不得误标 not_sent；ask 批准缓存/拒绝/子 Agent 不询问；严格前置激活失败 `SYSTEM_INPUT_ACTIVATION_FAILED`/not_sent/reobserve/保留快照与批准缓存；L1/L2 已尝试后前置失败语义 |
| `action-bounds.mjs` | 45 | 无快照/窗口绑定/window_id 透传/suspected_noop/指定窗口 fail-closed/set_value/密码硬拒；drag steps/duration/from_zoom/zoom 缺失/非法参数；modifier/dwell 私有路由、屏幕坐标、modifier+from_zoom 拒绝、缺 frame 拒绝；privateDrag stuck/超时/前置失败语义、全局输入安全锁存与 stop→resume 解锁、status 锁存显示 |
| `dispatcher.test.mjs` | 42 | dispatcher/hybrid 注册面、catalog、隐藏工具不可直调、guard/stop/resume、参数校验、图片透传、data 字段、工具面稳定、宿主 schema、click modifier/drag from_zoom+steps、通用快照前置描述；能力—应用面 catalog 路由查询/无 query 提示/工具名优先（E1–E6） |
| `dynamic-surface.test.mjs` | 71 | `expand` 分组枚举/校验、真实 `AgentToolRegistry` per-Agent 展开与隔离、`ToolStep` 步骤捕获边界、幂等/追加/顺序、`status/catalog/call`、展开工具仍走 `wrap/guard/stop/schema`、`agent/created`/`agent-preset/selected`/重载重置、PTC 双注册表共存、0.2.2 降级 dispatcher 与 warning/status |
| `driver.normalize.mjs` | 24 | 0.23.2 与 0.53 fixtures 归一化一致；未知字段保留；坐标空间校准；0.52.13 press_key escalation/hint/summary 保留 |
| `driver.capabilities.mjs` | 27 | 版本/能力/请求映射/自适应学习；`--version` 超时重试（5s→15s）、spawn 不重试、generation guard、clickHold 学习/已知版本 false；中间/0.86/0.87 版本能力边界（0.79+ 串行、0.85+ type_text 预激活、0.86 整合工具面、0.87 hover/verify 标志）与 hotkey/move_cursor 映射；0.87 本地 zoom 映射、PNG 流式裁剪（混合滤波/多 IDAT/跨 chunk/截断/背压错误拒绝） |
| `driver.transport.mjs` | 21 | fake spawn：超时/非 JSON/contract/session/结构化退出；per-call 超时覆盖；MCP 持久复用/并发 id/初始化失败回退/stop 期间握手与 readiness timeout/stop 不误回退；CLI 兼容 |
| `driver.compat.mjs` | 6 | 真实 observe/refresh + 注入 transport 的端到端兼容 |
| `package-manifest.test.mjs` | 11 | 包名/仓库、peer/dev 依赖、dsh 兼容范围、发布文件、权限声明（含 `uia-scroll.ps1`/`uia-text.ps1`/`dwm-frame.ps1`/`host-window-scan.ps1`/`ocr-scan.ps1`/`image-probe.ps1`/`popup-scan.ps1`）、测试脚本 |
| `proc-run.test.mjs` | 3 | 子进程超时（close 抢跑不丢 `timedOut`）、正常退出、spawn 失败不误报超时 |
| `native-dialogs.test.mjs` | 21 | 空 AX→native-dialog 合成按钮；native click 不走驱动；坐标/键盘/滚动/双击/右键拒绝；off/非模态回退；失败不消费；allowedApps/snapshot_id/UIA 复核；sidecar JSON/base64/超时；点击超时/非零退出结果未知不宣称未发送 |
| `background-input.test.mjs` | 72 | 实验后台输入：click/type/key 接入；off/foreground/modifier/组合键回退；拒绝不重试；回执字段/错误码；client 就绪/超时/坏响应/旧进程 exit 竞态；show 请求与 native 字段透传；showWindowNative 工厂；inputIdleMs/inputGap 门禁；分类器/坐标/VK；B0/B1/B2/B3 路由、遮挡不降级、密码拒绝；`cursor-clip`/`desktop_busy`/诊断透传；B3 外部移动回执；`syntheticPointer:promote` 路由与 pointer 契约不接管；UIPI 拒绝不落入 `unverifiable`、高 IL profile fail-closed；清理字段映射/锁存与 receiverDestroyed 丢弃 |
| `native-menus.test.mjs` | 18 | 经典 HMENU 兜底：off 零调用；驱动拒绝后才回退；confirmed/unverifiable/effect 缺失/超时不回退；no_hmenu/timeout；resolve/invoke/base64/超时/非零退出；resolved hwnd/stage/诊断 |
| `native-button-trigger.test.mjs` | 12 | 原生 Button 触发：off 零调用；Button 命中不走 driver；非 Button/坐标/多击/modifier/foreground 不触发；pre-delivery 回退；owner_disabled/timeout/latch 不回退 |
| `sidecar.test.mjs` | 20 | 统一 PowerShell sidecar：last-JSON/UTF-8/DSH_POWERSHELL/固定 argv/超时/非零/坏 JSON/缺脚本/非 Windows；persistent ready/请求/stop/空闲冷启动/超时/坏响应 hook；ready 前非 JSON 清理旧子进程/stop 期间启动与旧 readyTimer/队列 deadline |
| `contracts.test.mjs` | 48 | 阶段 1/2 新契约 + `fastMode: balanced` Fast Mode 2.0 smart 预算/完整快照/本地 query/提示去重/独立覆盖/force 恢复（B7–B11）：帧 hash/尺寸/`imageDedup`/`force_image`、`detail/depth/max_nodes` 原始编号、`settle_ms`/`observe_after`/`expect_effect`/结构化 `readback`、动作期间 `[generation_stale]` 清快照、bounds 变化 `[window_changed]`、DWM 外框 mock+缓存、宿主窗口保护/`off`/process-only（F3b/F3c 显式目标不被无关快照误拦）、`status` 诊断（含 `capabilitySurface`）与 routed data 透传；H1–H5 错误 meta not_sent/never、`expect_effect` 安全结果与 `unavailable` 保留、`visualEnhance:off` 的 `verify_region` 拒绝 |
| `batch.test.mjs` | 48 | `computer_batch` opt-in 隐藏工具：`batchMode:off` 零执行、`dry_run` 零调用/不消费、白名单/参数/快照/元素/坐标校验、严格 fail-fast、`allow_unverified` 边界、快照/generation/策略/stop 锁存逐层生效、输出 schema；E1–E7 dry-run 补齐后置参数/视觉门禁/元素存在性/relative/from_zoom/drag 边界与安全步骤摘要 |
| `capability-catalog.test.mjs` | 10 | 能力—应用面数据/文档同步：24 能力/9 条件类/9 任务族枚举与 ID 唯一、25 工具全覆盖、路由引用/primary/别名唯一、查询解析与工具名优先级、docs/CAPABILITY-MAP 与 facts 同步 |
| `uia-patterns.test.mjs` | 13 | `uiaPatterns: off/auto`：角色规划/排除条件；真实 cuaDeliver+actions 链（fake transport+runner）语义接管 confirmed/unverifiable/超时不升级、安全不适用回退 L2、off 零调用；回执 `语义模式`、指标 `uiaPatternCalls/Confirmed/Unverified/FallbackReasons/deliveryLayers`；runner 非 Windows unavailable |
| `preemption-policy.test.mjs` | 13 | `preemptionPolicy: stealth/decisive/takeover`：纯策略 profile/输入重叠检测；`allowWhileUserActive` 准入（安全桌面/探针不可用仍拒绝）；`bringToFrontAndRun` fake call/probe/filter：decisive 活跃直取+CAS 还原、输入重叠降 unverifiable+`user_interference`、切走不抢回；takeover 隔离先启后停/生效不降级/失败降级并注记；stealth 保持 USER_ACTIVE；`cuaDeliver` 端到端接线 |
| `visual-enhance.test.mjs` | 54 | 可选视觉增强：默认 off 零 helper 拒绝、OCR 行/密码重叠行隐藏/稀疏自动/`ocr:false`/不可用、SoM 标注与模型 image 能力、像素三态/阈值（D10/D11 零阈值与逆序拒绝）、`verify_region` 基线/越界/不可用与 D9 discard、`visual_expect` OCR 共享脱敏/截断与脱敏 fail-closed（E11–E16）、region 基线重抓/generation/stop-resume 清理（E17–E20）、`computer_popup` 只读/actionable/捕获范围与 OCR 摘要/schema（F3/F7/F8）、`[popup_scan_unavailable]` |
| `tool-catalog.test.mjs` | 6 | `toolCatalog` 覆盖 25 工具；分组互斥覆盖 23 隐藏工具（observe 2/actions 10）；guard/policy/driver 派生集合与旧集合一致 |
| `runtime-state.test.mjs` | 17 | per-Agent RuntimeState：两个 Agent 交替观察各自窗口/不串窗、快照 id 隔离、委派预算字段隔离、apply 重载清空旧快照、无 lastActive 串扰、lastClickTarget 隔离/清零、apply 注册卸载清理（有界 end_session、动作清缓存、观察不清缓存）；全局输入安全锁存跨 Agent 生效/observation 仍可用/apply 清除 |
| `ptc.test.mjs` | 232 | `ptcBridge` off/on、`when` preset gating（含 boot-order 延迟解析）、0.3 `AgentToolRegistry` 门控（Standard/PTC/新建/preset 切换）、computer_cua schema、应用/窗口/快照、元素 ID 生命周期、动作映射、show/scroll/performAction（含 `set_value`/ValuePattern.SetValue 别名、moved/percent/axis、scroll_no_effect/unverified/subtree 诊断）、show/scroll native 错误矩阵、scroll 参数/relative 边界、截图错误与尺寸基准、策略/stop 继承、hostWindowGuard 对 show/scroll/selectText/paste 拒绝且零 native/剪贴板副作用（F1b）、selectText 策略重授权（blocked/sensitive/guarded/locked/审计）与密码保护（F2d–F2i）、guarded 超时/全局输入锁存（F2f2/F2f3）、`ptc_call` 轨迹、能力诊断、facade 对象层、pressKey advisory、setValue→showDiff 顺序、请求级预取去重（不跨调用缓存）、持久 UIA/密码 sidecar 生命周期/超时/停止；`systemInput` deny/ask 继承与 capabilities 字段（F2j–F2o）；`normalized` 别名/互斥/越界、`moveBy` 诊断、键名规范化、`INPUT_CLEANUP_SUSPECT` 内层映射与 facade 透传（F3a–F3m） |

### 3.2 共享脚手架

`tests/lib/harness.mjs` 提供：

- `makeWorkCopy()`：把 `index.js` + `lib/` 复制到 `.dsh-test/<prefix>-*`，保证 `@deepseek-ai/schemastery` 能沿目录树解析；
- `writeStubDriver()`：用可编程源码覆盖工作副本的 `lib/cua.js`；
- `makeCtx()`：捕获注册、提供假 `attachments`/`llm`/`approval` 服务与 `exec`；支持 `agent:null` 无上下文场景；
- `validateSchema()`：与宿主严格语义对齐（`additionalProperties:false`、`required`、`type`、`oneOf`、`enum`、`items`），且按 JSON 往返后的值校验；
- `makeChecks()`：统一 `✅/❌` 记录与失败计数。

### 3.3 为什么 schema conformance 与投递链测试很重

宿主会对工具输出做严格校验。观测降级回执曾漏声明 `window/elementCount/mode/elements/visualOnly/driverAccess`，导致 `screen_zoom` 的降级路径整次 `invalid output`——工具等于不可用。`schema.conformance` 把实现可能返回的每种形态都对着声明 schema 校验；新增字段/新工具必须同时加场景。

`delivery-chain` 曾经用一份复刻的 `cuaDeliver` 测复刻，真实实现改动测不出来；现在通过 `opts.call` 注入假驱动，直接覆盖真实函数。对比复验进一步暴露了 element_token 在 `deliveryMode:auto` 下后台 `unverifiable` 误触发 L3 重试导致重复提交，已有 D/J 断言守门。

## 4. 运行时验证（真驱动）

### 4.1 `verify-runtime` 的 18 项

```bash
node verify-runtime.mjs
# 强制回退旧 CLI transport 复验
CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs
```

前提：`cua-driver` 可用；当前桌面有可见普通窗口；Node 22+。脚本只读观察，不执行桌面动作；窗口每次从 `list_windows(on_screen_only)` 发现，不写死 PID；选择时跳过 `0×0` shell 弹窗、驱动自身窗口与 CmdPal/TextInputHost 等 shell 表面，并优先选择有可定位 AX frame 的窗口。

检查项（18）：

1. dispatcher 可见工具 = `computer_do` + `screen_observe`；
2. catalog 覆盖 23 个隐藏工具；
3. 注册面仍只有 2 个；
4. `screen_observe` 含 native 模式；
5. `screen_zoom` 在 catalog 中；
6. 无快照动作被拒（`[snapshot_missing]`）；
7. `screen_observe(ax)` 真实引擎返回树；
8. 文本 `@(x,y)` 与结构化 `elements` 坐标一致；
9. `native` + text-only route 优雅拒绝；
10. `native` + image route 图片落盘；
11. native 文本回显当前快照 id；
12. native render 产出 `{type:"image"}` 内容块；
13. `screen_zoom` 区域截图；
14. `screen_zoom` 经 dispatcher 的 render 图片块；
15. vision 无 key 优雅降级；
16. 坐标语义标注（窗口截图原图像素）；
17. `coordinateSpace === 'window-screenshot-px'`；
18. `screenOrigin` 元数据存在。

2026-12-15 真机结果：默认 MCP transport 18/18，`CUA_DRIVER_TRANSPORT=cli` 18/18（EVIDENCE §56/§57；0.52.13）。版本假设/回退说明见 [DRIVER-SDK](DRIVER-SDK.md) §1.1。

### 4.2 dsh 真机加载与 host 探针

基础 headless 加载（只读任务）：

```bash
dsh --profile headless --patch "<repo>/evals/headless-patch.yml" \
  --permission-mode read-only --approval-policy never \
  "调用 computer_do(action='status')，把返回原文贴出来"
```

- `headless` 默认禁用 `credentials`；overlay 必须显式启用，否则会在 LLM 路由报 `MISSING_CREDENTIAL`，不是插件加载错误。
- 当前 headless 期望：`surface=dispatcher`；直接可见 `computer_do, screen_observe`；隐藏 23 个。
- 2026-11-12 历史记录：dsh 0.2.2-rc.1 + 默认 DeepSeek 通道，1 轮 5 步完成 `status` / `screen_observe` / `catalog` / 隐藏 `computer_wait`；当时为 2 个可见、20 个隐藏（历史，见 EVIDENCE §26.1）。
- dsh 0.3/0.4 host 探针（临时 `DSH_HOME` + mock provider，不触碰用户会话）：`node evals/probe-expand-host.mjs --mode restart|fork|ptc|rc3|task`；2026-12-27 在 dsh 0.4.0-rc.1 上复跑 restart **12/12**、fork **10/10**、ptc **8/8**、rc3 **13/13**、task **6/6**（EVIDENCE §81）；2026-12-24 在 dsh 0.4.0-alpha.1 上同组通过（EVIDENCE §77）；rc.5 上 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13（EVIDENCE §76）；2026-12-16 在 dsh 0.3.0-rc.3 上同组通过（EVIDENCE §63；rc.2 记录见 §47/§51）；0.2.2-rc.5 降级 8/8（EVIDENCE §47）。
- `expand` 验证状态：离线 `dynamic-surface.test.mjs` 71 项通过（真实 `AgentToolRegistry`/`ToolStep` 契约，**不等于**真实 dsh 0.3 进程缓存实测）；mock host 已验证 toolHistory/重启/fork/PTC 下一步 SDK/0.2.2 降级；真实模型 3×3 缓存/成本实验在 `opencode-go/deepseek-v4.1-flash` 回退路由完成 9/9 pass，expand 无重复步数收益且 total token 更高，且该路由无 `toolUpdate` 声明 → 保持 opt-in、默认 `dispatcher`（EVIDENCE §49、[DYNAMIC-SURFACE](DYNAMIC-SURFACE.md) §5.3）。DeepSeek 官方 `deepseek-flash` addition-only 主路由未测。

### 4.3 headless eval smoke 与 Web runner 退役

```bash
node evals/headless-run.mjs --tier smoke --timeout-min 10
```

复用 setup/oracle/cleanup，逐条保存 `evals/headless-runs/<stamp>/<task>-r<n>.jsonl`，统计 pass/fail、工具错误、未验证、超时。`timedOut`/`budgetExhausted`/`noFinal` 分开记录；撞满 `--timeout-min` 且没有 `final` 的样本记 `verdict=timeout`，不混成普通 fail。前置：headless profile 可解析 `dsh-win-computer-use`；`DSH_BIN` 可覆盖 dsh entry；`TEMP/TMP` 自动归一化。2026-11-12 两轮 smoke **7/8**（Round 2 4/4，历史，见 EVIDENCE §26.3）。

> **Web runner 已退役**：`evals/run.mjs` 的 UI 选择器/发送路径基于 dsh 0.1.5；在 0.2.2 上创建空会话、`steps` 误读。现在默认拒绝运行并提示改用 headless runner（`--allow-legacy-web` 仅旧 UI 调试，`--dry-setup` 仍可用）。

## 5. 真桌面闭环

```bash
node evals/release-live.mjs
# 兼容/单 phase 调试入口（仍可用）：node tests/live-action.e2e.mjs 3
```

> `eval` 的 notepad phase 现承载原 live-action 流程（`tests/live-action.e2e.mjs` 保留兼容封装）；一次共享 fixture/插件进程，并复用同一 Notepad 窗口 3 轮。

设计要点：

- 用**唯一命名临时文件**打开记事本，做确定性窗口选择，避免桌面已有多个记事本时选错；
- 流程：observe(ax) → 找文档元素 → `computer_type`（`effect:confirmed`）→ **脚本自读 UIA 文档文本含标记**（独立见证）→ `computer_verify` 窗口谓词 satisfied / 自输入文本 `unknown+untrusted_source` → 未知参数拒绝 → 剪贴板往返 → `computer_wait`；
- 不杀进程：Win11 记事本可能同时持有用户未保存文档；脚本只报告残留标签，由人工关闭；需要清理时仅按精确 HWND + UIA `WindowPattern.Close` 关闭测试窗口并复核 0 残留；
- 2026-12-15 当前工作树复跑 **33/33 步通过，0 失败**（EVIDENCE §54/§57）；0.52.13 canary 33/33（EVIDENCE §22.2）。2026-09-17 重设计后的 23/23 为历史记录。

### 5.1 密码框冒烟（`tools/password-probe.ps1`）

```powershell
powershell -ExecutionPolicy Bypass -File tools/password-probe.ps1
```

期望：结构位标记命中；`computer_type` / `computer_set_value` 对密码框硬拒；普通输入框零误拒。结构位扫描现由持久 UIA sidecar 提供（`passwordScan: auto`；失败/超时降级启发式）。

> **不再使用的旧验收项**：旧版 `WINDOWS_TEST.md` 曾要求“危险词按钮 → 触发审批”。审批网关在 0.4.0 已删除；现在的正确验收是 `extremePatterns` 命中 → 结果附警告注记但**动作仍执行**、密码框硬拒、快照 TTL/无快照结构化拒绝、`computer_stop` 全工具锁存。

## 6. 任务级评测（S1-S4，`evals/`）

```bash
node evals/headless-run.mjs --stage S1 --timeout-min 10
node evals/headless-run.mjs --stage S2,S4 --timeout-min 15
node evals/headless-run.mjs --tasks t01 --repeats 3 --timeout-min 10
node evals/headless-run.mjs --tier smoke --timeout-min 10   # 旧调度标签
node evals/verify-oracles.mjs --stage S4
node evals/verify-oracles.mjs
```

### 6.1 oracle 与 AC2 口径

- 任务集 **41** 条：S1 10（t01/t03/t04/t05/t06/t07/t09/t10/t21/wa2）+ S2 5（t11/dpi01/p01/p02/p03）+ S3 26（t12–t20、t22、t23、w01/w02/sec01–sec04/rec01–rec03/combo01/combo02/b01/term01/a11y01/x1）+ S4 17（t11–t18/t23/sec01–sec04/combo01/combo02/rec02/rec03）；成员合计 58，任务可重叠。`tier`（smoke/core）是旧调度标签，不是阶段。
- `--tasks` > `--stage` > `--tier`；`--stage` 无匹配时退出非 0；无参数仍按旧 smoke 运行。退役任务见 [evals/RETIRED](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/RETIRED.md)，未覆盖能力见 [evals/BLOCKED](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/BLOCKED.md)。
- oracle 一律 PowerShell/Win32 确定性读，不用模型自评；`setup` 预置到决策点，`oracle` 判定，`cleanup` 清沙箱，`simulate` 用于 AC2 双向验证。
- 判据：setup 必 ok → oracle 空跑必失败 → simulate 后必通过 → cleanup 干净；`cleanup` 不能证明干净时记 `dirty`，不当作通过。
- **2026-12-15 当前基线**：全量 `verify-oracles` **40/41 PASS + t13 SKIP**（0 FAIL/ENV/dirty）；`--stage S4` **16/17 PASS + t13 SKIP**（0 FAIL/ENV/dirty；17 项 cleanup 全部通过）。t13 为真实网络 `ac2:none` 预期 SKIP，**SKIP 不是 PASS**（EVIDENCE §50）。
- 历史基线：2026-11-20 当时任务集为 23 条，结果为 22/23 PASS + t13 SKIP（0 FAIL/ENV/dirty，历史口径，不与当前 41 条混比，见 EVIDENCE §50 之前的记录）。
- 若 PowerShell 报 `Add-Type` 找不到 `C:\Windows\TEMP\*.cs`，先把 `TEMP`/`TMP` 指到 `%LOCALAPPDATA%\Temp`。
- 报告（`evals/report-last*.json`、`evals/headless-runs/`、`evals/verify-runs/`）是**真值/运行产物，不入库**；仓库只进 runner/任务/oracle/探针脚本。
- 基线不是通过率承诺；逐轮结果见 [EVIDENCE](EVIDENCE.md)。参数化回归 t21/t22/a11y01 × variant 1-3 AC2 **9/9 PASS**（2026-11-21）；oracle 变异抽样历史见 EVIDENCE。

### 6.2 verifyAfterAction A/B（历史实验）

只改配置，不改插件默认值（默认 `verifyAfterAction: off`）。两份 patch 除 `verifyAfterAction` 外必须完全一致；实验 patch 放 `evals/headless-runs/ab/`（gitignore），不提交。

```bash
node evals/headless-run.mjs --tasks t01 --repeats 5 --timeout-min 12 \
  --patch evals/headless-patch.yml --report evals/headless-runs/ab/off-t01.json
node evals/headless-run.mjs --tasks t01 --repeats 5 --timeout-min 12 \
  --patch evals/headless-runs/ab/verify-auto.yml --report evals/headless-runs/ab/auto-t01.json
node evals/ab-summary.mjs --dir evals/headless-runs/ab --tasks t01,t05
```

- 交替跑 off/auto（每轮 `--repeats 1` 最稳）抵消机器漂移；两臂不要并发。两臂 patch 必须都固定 `agent-default-model`；dsh 0.2.2 不支持 seed/top_p，重复测试只能按统计分布解读。
- report 带 `patchPath/patchSha256/wallMs/innerSteps`；trajectory 分析用 `node evals/analyze-trajectory.mjs <file> --json`。
- 决策规则：pass 不下降；median steps/duration 不恶化超过约 15%；p90 不恶化超过约 25%（n<8 标 `p90Unstable`）；没有新增 dirty/timeout；strategy 分布不更偏 exploratory。否则保持 `off`。
- 2026-11-16 首轮 **10/10 pass**；auto 中位略优但有 533s 尾部、每轮多 2–12 次复核，默认保持 `off`（历史实验，EVIDENCE §24.3）。

### 6.3 S4 脏桌面套件（t11-t18）

这组任务不建干净 VM/专用 Windows 用户，直接使用当前桌面和用户已打开的应用；通过 task md 的 `- **isolation: dirty**` 跳过 Notepad TabState backup。用户已有 Notepad/Paint/Office/浏览器窗口不关；只关闭 setup 记录的“测试新建 HWND/文档”，证明不了就 `leftover + dirty`。

| id | 任务 | 依赖 | oracle |
|---|---|---|---|
| t11 | Paint 鼠绘复刻 | Paint + 浏览器参考窗 | PNG 800x600 + 三色 ROI mask/bbox/覆盖率容差 |
| t12 | PPT 布局复刻 | PowerPoint + 浏览器参考窗 | 单页 16:9 + 标题/副标题 + 三色 bar/Q1-Q3；fixture simulate 后 oracle 通过 |
| t13 | 论文下载 | 用户浏览器 + 网络 | 用户 Downloads 中新增 PDF 的 SHA-256；真实网络，`ac2:none` |
| t14 | Excel 数据+柱状图 | Excel | XLSX XML 24 单元格 + chart part；fixture simulate |
| t15 | Explorer 多文件整理 | Explorer | 精确文件系统终态（8 文件，先重命名再移动） |
| t16 | 本地浏览器表单 | 用户浏览器 + 本地 server | result.json 精确字段 |
| t17 | PDF 定位+摘录 | 浏览器 PDF + Excel | XLSX A1 精确文本（不 Trim）；fixture simulate |
| t18 | 本地 PDF 下载 | 用户浏览器 + 本地 server | 新增 PDF 的 SHA-256 == fixture hash；AC2 full |

```bash
node evals/verify-oracles.mjs --tasks t11,t12,t13,t14,t15,t16,t17,t18
node evals/headless-run.mjs --tasks t15 --repeats 5 --timeout-min 20 --patch evals/headless-patch.yml
```

- `ac2: none` 只剩 t13（真实网络）在 `verify-oracles` 中显示 **SKIP**，表示 setup/oracle-empty/cleanup 已验，但无 simulate；不是假 PASS。t12/t14/t17/t18 均有 simulate。
- setup ENV（应用缺失/网络不可达/浏览器不能新开窗口）在 `headless-run` 记 `verdict=env`，不混入 pass/fail。
- t13 复用用户浏览器：下载目录是真实 Downloads；oracle/cleanup 只考虑任务开始后新增且哈希匹配的 PDF，绝不删除用户已有文件。
- 逐轮步数与失败样本见 [EVIDENCE](EVIDENCE.md) §2 与 §22–§24；模型行为分析见 [TRAJECTORY-ANALYSIS](TRAJECTORY-ANALYSIS.md)。

### 6.4 S2 像素任务（p01-p03）

| id | 任务 | 依赖 | oracle |
|---|---|---|---|
| p01 | 无坐标 canvas 红圆点击 | 浏览器 + 本地 pixel server | 点击 cell == C2 |
| p02 | 像素 token 读取输入 | 浏览器 + canvas + 输入框 | server token == P02-7K9 |
| p03 | screen_zoom 小目标点击 | 浏览器 + 密集 canvas | 点击 cell == D3 |

- 三条任务都要求 image 能力（native/zoom/vision）；text-only 路由失败，不记 ENV。
- p01/p02/p03 的 oracle 只读 server 写入的 `out/result.json`，不依赖模型自评；`hit/ok/cell` 使用严格布尔与 `-ceq`，字符串 `"false"` 不能通过。
- 2026-11-19 AC2 `node evals/verify-oracles.mjs --tasks p01,p02,p03` **3/3 PASS**。
- 2026-11-20 opencode 真跑历史样本：p01 pass 6 步、p02 pass 11 步、p03 pass 8 步（EVIDENCE）。

### 6.5 S3 导航与对话框（t19/t20）

| id | 任务 | 依赖 | oracle |
|---|---|---|---|
| t19 | Explorer 地址栏导航 | Explorer | 从用户目录导航到 `{task_dir}\nav` 并写 `NAV-OK` |
| t20 | 确认/取消对话框链 | 本地 WinForms app | result.json 有 cancelled=1、confirmed=1、deleted=true |

- t19 的 setup 不预置到目标目录；地址栏/Ctrl+L 是任务本身。
- t20 第一次 Delete 必须选 No/否，第二次选 Yes/是；只读 result.json 判定。
- 2026-11-20 题面修改后 AC2 `verify-oracles --tasks t19,t20` **2/2 PASS**。
- 2026-11-20 模型真跑历史样本：t19 2/2（inner 70/48，steps 71/49，652/454s；`win+r` 归零）；t20 2/2（inner 27/25，steps 30/27，626/601s；30s 超时仍多，候选 `window_id` 已出现）；t05 2/2（inner 10/15，steps 10/16，86/106s；零 `type` 改文件名、无 `src` 残留）。更早的题面修复后轮次保留在 EVIDENCE，不与最新结果混比。
- t19/t20 cleanup 会关闭模型自开的测试 Notepad；t20 先关 owned Confirm 模态，close 仍失败时按 pid+start 证明后结束测试进程；不按进程名杀。

## 7. 回归守门（代表性缺陷）

| # | 缺陷 | 根因 | 守门 |
|---|---|---|---|
| 1 | 插件整棵树加载失败 | 丢了 `defineTool()` 返回值；原始字面量被 `assertSupportedJsonSchema` 拒 | 真机 headless 探针（离线假注册表无校验） |
| 2 | 所有工具调用报 `reading 'kind'` | 订阅 `tools/post-execute` waterfall 却不调 `next()` | 真机探针 + 约定：只订阅 `tools/result` |
| 3 | 观测降级整次 `invalid output` | 降级回执字段未声明 | `schema.conformance` 降级场景 |
| 4 | 结构化拒绝被当成功 | `{refusal:{code}}`/`effect:refused` 分散判断 | `receipt.js` 单一出口 + schema 拒绝场景 |
| 5 | 坐标点击整体偏移 | 元素 frame 是屏幕 px，点击是窗口截图 px | 坐标标定 + observe 输出换算 |
| 6 | Windows 密码框保护静默失效 | guard 只匹配 macOS 角色 | `roles.js` 三态 + sidecar 结构位 |
| 7 | 结构密码标记标错相邻元素 | 旧假设“窗口本地+原点换算” | A6 端到端 + 屏幕坐标直配 |
| 8 | `type`/`key` 盲发前台 | 无 element/无快照时退回 desktop | `action-bounds` P0-1/2 |
| 9 | `suspected_noop` 报成功 | `engineRefusal` 未识别 | `action-bounds` P0-4 + `receipt` |
| 10 | 指定窗口未匹配却观察最前窗口 | 静默回退 | `action-bounds` P0-5 |
| 11 | 观察降噪误判“未变” | 旧哈希只看 label | `observe.dedup` 值/enabled/selected/actions |
| 12 | 投递链测试测的是复刻 | 测试替换整个 `lib/cua.js` | `delivery-chain` 真实函数 + `opts.call` |
| 13 | 文本元素坐标与点击空间不一致 | `renderLine` 用原始 frame，结构元素已减原点 | `observe.coords` + `verify-runtime` #8 |
| 14 | `menu` 把 `effect:unverifiable` 报成功 | 只判 refusal | `menu.receipt` |
| 15 | eval setup/cleanup 危及用户 Notepad | 按进程名/宽匹配杀 | `eval-safety` + `Open/Close-TestNotepad` |
| 16 | 元素点击绕过 TTL + 滑行偏移 | 快照存屏幕坐标；resolve 不查 freshness | `human.click` + `observe.coords` |
| 17 | 投递失败被当成功 | `engineRefusal` 不认 delivery codes | `delivery.failures` + `delivery-chain` |
| 18 | 新 Notepad 窗口恢复用户标签 | 只比较 HWND 新旧 | `notepad-tabs` + `eval-safety` |
| 19 | 元素点击滑行跨屏大弧线 | 屏幕坐标起点未减窗口原点 | `human.click` + trajectory |
| 20 | 另存为文件名盲区导致保存循环 | observe 用 `label || value`，隐藏旧值 | `observe.truth` + `action.echo` |
| 21 | 强制前台失败后无路可走 | force 直接返回，不尝试 `bring_to_front` | `delivery.foreground` + `delivery-chain` |
| 22 | 连续点击同一目标 | 回执 unverifiable + 无重复抑制 | `action.echo` + `loopGuard` |
| 23 | 5 段滑行 15–18s/点击 | 驱动单次移动 2–3s；旧 auto 仍 5 段 | `human.click` + `cursorMotion` |
| 24 | 轨迹工具计数翻倍 | 外壳与内层都记 `tool_end` | `trajectory.test` |
| 25 | 裸 `screenshot_context_missing` 假成功 | `engineRefusal` 不认裸 code | `action.echo` E31/E32 + `action-bounds` D11/D12 |
| 26 | native 观察无 snapshot id | 只 ax 分支打印 id | `observe.coords` C19/C20 + `verify-runtime` #11 |
| 27 | 密码框点击回显值 | `describeClickTarget` 未查 `is_password` | `action.echo` E33 |
| 28 | element_token 点击/滚动重复执行 | 后台 `unverifiable` 误触发 L3 前台重试 | `delivery-chain` D/J + `probe-cu-compare`（EVIDENCE §52/§53） |
| 29 | pressKey 假报 `DELIVERY_FAILED` | 把 advisory escalation 当硬失败 | `delivery.failures` + `delivery.foreground` F19 + `driver.normalize` |
| 30 | setValue 后 showDiff 报无变化 | 内部回读刷新了差分基线 | `action.echo` E19c/E30b + `ptc.test` C7d/C7e |
| 31 | 持久 sidecar/MCP 代际与队列 deadline | stop/restart 旧 timer 重置新进程、不 kill 旧子进程、排队超时无法取消 | `sidecar.test` S18–S20 + `driver.transport` T18/T19 + `posture` H4f |
| 32 | 卸载/stop 未清理持久 helper | privateDrag/MCP/UIA/password sidecar 残留 | `lib/lifecycle.js` + `tools.smoke` A1b + `runtime-state` RS11 |

## 8. 新增测试/工具

新增工具时至少补：

1. `schema.conformance`：正常/守卫拒绝/驱动拒绝/降级等返回形态；
2. `dispatcher.test` 与 `tool-catalog.test`：若隐藏/热工具/分组有变，校正 catalog 与可见/隐藏数量；
3. `action-bounds`：无快照、窗口绑定、参数缺失/未知参数；
4. `config.plumbing`：若新增配置键，补 schema↔cfg↔读取点与行为哨兵，并更新 `tests/docs.facts.json` 的 `configKeys`；
5. `package-manifest`：若新增发布文件/依赖/权限，更新断言、`docs/store-evidence.md` 清单与 `packFiles`；
6. `docs/TOOLS.md` / `docs/CONFIGURATION.md` / `docs/ERRORS.md`：同步契约；跑 `npm run check`；
7. 新增/移动评测任务：更新 `stages` 元数据与 `tests/tasks.check.mjs`；跑 `node evals/verify-oracles.mjs --tasks <id>`；
8. 真机：`node evals/release-live.mjs`（聚合 runtime/features/safety/notepad）；需要单 phase 调试时用 `verify-runtime` / `live-action.e2e` / `probe-safety-runtime` / `probe-features-live` 兼容入口或对应探针；系统输入/外部输入干扰用 `node evals/probe-external-input.mjs --rounds 3`（合成输入，仅评测用）；
9. 持久进程/状态改动：补 `sidecar.test` / `driver.transport` / `runtime-state` 的代际、deadline 或隔离断言。

改工具描述/参数时，建议在**仓库外**跑一次性工具面 JSON dump（描述/参数/输出 schema/render/execute arity），改前存基线、改后 diff；工具面是模型看到的全部接口，漂移即回归。

## 9. 排障

| 现象 | 原因 | 处理 |
|---|---|---|
| `ERR_MODULE_NOT_FOUND @deepseek-ai/schemastery` | `node_modules/@deepseek-ai` 为空 | `npm install`（peer/dev 依赖已声明） |
| `npm test` 输出全绿但退出码非 0 | 只看了前面套件输出 | `npm test; echo $?`；用 `set -e` |
| schema 测试报 `undeclared property` | 输出多返回了字段 | 补 schema 或删字段；保持 `additionalProperties:false` |
| 真机 native 整次失败 | 宿主严格输出校验 + 降级字段漏声明 | 跑 `schema.conformance` 的降级场景 |
| live e2e 选错窗口 | 桌面有同名/残留记事本 | 用唯一命名临时文件；按标题精确匹配，不按进程名 |
| 截图断言 0B | 选中 `0×0` shell 弹窗 | 选择窗口要求 `bounds > 0` |
| `verify-runtime` 失败 | 驱动自身/0 元素 shell 表面被选中；MCP session 冲突 | 脚本已排除 `cua-driver`、CmdPal/输入法等 shell 表面与 `0×0` 窗口；必要时用 `CUA_DRIVER_TRANSPORT=cli` 对比、重启 daemon |
| evals 某个任务超时 | 残留窗口/驱动 daemon 挂死 | 先 `maintain.mjs`/`stop-stale.mjs`；清理残留后复跑 |
| MCP transport 初始化失败 | 旧驱动（<0.52 无 `mcp`）或 socket 不可用 | 自动回退 CLI；可用 `CUA_DRIVER_TRANSPORT=cli` 强制并确认回退路径 |
| Windows 动态 import 报绝对路径 | ESM 需要 URL | 用 `pathToFileURL()` |
| `docs:check` 报链接/数字不一致 | 文档漂移 | 按 file:line 修；数字以 `tests/docs.facts.json` 为准 |

## 10. P2 设计与未闭合

- **参数化（已实现，3 条任务）**：`variants: N` + `evals/variants/<id>.json` 是唯一数据源；runner 通过 `S4_VARIANT` 传给 setup/oracle/simulate/cleanup，prompt 用 `{{key}}` 渲染。`headless-run --variants N` 与 `verify-oracles --variants N` 对声明任务跑 1..N；未声明任务只跑 variant 1。当前 t21（Calculator 除法）、t22（PPT 标题/副标题）、a11y01（键盘-only 文本）各 3 个 variant；mutation 固定 variant 1（case 按 variant 1 编写）。仍以 41 条任务为分母，variant 用于统计功效而非新增任务数；2026-11-21 AC2 9/9 PASS。
- **可访问性**：`a11y01` 已实现键盘-only + UIA 名称 + 3 个输入 variant；高对比度/Narrator 全量验收仍未做。
- **Linux**：仅 Ubuntu CI 跑 `npm run check` / `npm test`；`probe-platform.mjs` 在非 Windows 只报 BLOCKED。无 Linux 任务套件，`verify-runtime` 可选；Linux 不作为发布门禁，文档不写“已支持”。
- **Windows 专项**：`probe-display` 已记录 2 屏/混合 DPI；`dpi01` AC2 已过，真实模型跨屏点击 2026-11-22 PASS（历史样本）；`probe-common-dialogs` 对 Open/Save/Font/Color/Print 标准 `#32770` 6/6 PASS；`probe-wpf-dialog` WPF 模态 7/7 PASS；`probe-gesture-truth` private PASS、driver 中间 move BLOCKED；Chromium file chooser/print preview 仍 BLOCKED；虚拟桌面无驱动原语且 `win` 组合键 fail-closed → BLOCKED；UAC/安装器、Protected View、IME、Electron、Settings、VLC 仍在 [evals/BLOCKED](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/BLOCKED.md)。
- **真实模型缓存/成本**：`expand` 的 opencode 回退路由 3×3 已完成；2026-12-16 `probe-cache-ab.mjs` 已支持 official 多模型/轻重任务/wire 捕获；官方 `deepseek-flash` 1 轮 light smoke 因 `QUOTA: Insufficient Balance` 在首个请求处 ENV（EVIDENCE §65），`deepseek-v4-pro` 对照未测；默认仍 `dispatcher`、`expand` opt-in。
- **当前版本/分支**：`main` / dev 预发布 `0.10.0-dev.0`（tag `v0.10.0-dev.0`，对应 dsh 0.4.0-alpha.1）；正式 latest `0.9.0`（tag `v0.9.0`）；离线 1537、PTC 232；2026-12-17 对比测试重跑插件 L1 17/17、官方 15/17、L2 双臂 9/9，复杂综合任务 workflow/formflow/dualwin 双臂各 9/9（总 wall 1,410.6s→616.4s、总 token 4,333,116→1,786,522）；发布前门禁见 EVIDENCE §69；见 EVIDENCE §63/§64/§65/§66/§67/§69。

## 11. 当前基线（2026-12-24）与历史索引

### 11.1 最近一次完整通过基线（2026-12-24 工作树，0.10.0-dev.0 dev 预发布；systemInput/严格失败/PTC normalized/键名规范化/外部输入探针见 EVIDENCE §78；官方 CU alpha.1 对比复跑见 EVIDENCE §79；2026-12-24 dsh 0.4.0-alpha.1 迁移与基础验证见 EVIDENCE §77；离线/能力/缺陷修复与 rc.5 历史见 EVIDENCE §71–§76；0.9.0 发布前门禁见 EVIDENCE §69）

| 项 | 当前值 |
|---|---|
| 工具/配置 | 25 个工具（dispatcher 2 可见 / 23 隐藏；hybrid 7 可见 / 18 隐藏）；39 个 Config 键（含 opt-in `fastMode`） |
| 离线 | `npm test` **44 套 / 1578 项 / 0 失败**（2027-01-01 当前工作树；新增 ptc +7/C26-28/K2c/K2d、background-input +3/H1g-i；2026-12-30 为 1568/44 套；2026-12-28 为 42 套/1537 项；历史 1507/1443/1440） |
| 检查/语法 | `npm run check` 通过：语法 **129/129** JS + `bash -n` 两脚本 + `docs:check` 16 项 + tasks 校验 **907 项** |
| 运行时 | dsh 0.4.0-alpha.1（2026-12-24）：`CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` **18/18**（EVIDENCE §77）；rc.5 CLI 18/18（§76）；rc.3 默认 MCP 18/18（§68） |
| 发布前聚合 live | `node evals/release-live.mjs` **81/81**（runtime 18 / features 17 / safety 13 / notepad 33；2026-12-24 alpha.1 复跑 EVIDENCE §77；rc.5 §76；初跑 §75）；旧单入口兼容封装保留 |
| dsh host 探针 | alpha.1 2026-12-24：restart **12/12**、fork **10/10**、ptc **8/8**、rc3 **13/13**、task **6/6**（EVIDENCE §77）；rc.5 §76；rc.3 记录见 EVIDENCE §63 |
| 真桌面/安全 | `live-action.e2e.mjs 3` **33/33**；`probe-safety-runtime` **13/13**（2026-12-24 alpha.1 聚合中 notepad 33/33、safety 13/13）；`probe-external-input --rounds 3` **63 PASS / 0 FAIL**（合成输入干扰，EVIDENCE §78） |
| 聚合/清理 | 单 fixture `closed=true`、精确 HWND/PID；Notepad 残留唯一标题标签按脚本提示人工 Ctrl+W（不按进程名杀）；alpha.1 复跑后按精确 PID 28024 关闭测试 Notepad 并复核 `NO_NOTEPAD` |
| 打包 | `npm pack --dry-run --json` **136 文件**（无 tests/evals/node_modules；新增 `lib/ptc/warm.js`、`lib/uiaPatterns.js`、`tools/uia-action.ps1` 等） |
| oracle | 全量单次 **40/41 PASS + t13 SKIP**（阶段汇总输出 S4 **16/17 PASS + t13 SKIP**）；0 FAIL/ENV/dirty；日志 `evals/verify-runs/2026-12-18T08-41-16`（gitignored，EVIDENCE §75） |
| 评测参数化/像素 | p01-p03 AC2 **3/3**；t21/t22/a11y01 variants **9/9** |
| 对比复验（2026-12-24 dsh 0.4.0-alpha.1 复跑，EVIDENCE §79） | 插件 L1 **17/17** PASS（51/51 轮）；官方 **15/17**（WPF `background_click` 已知限制 + `show_activate` 前台环境；`input_gap` 1 次真实输入 ENV）；L2 默认三任务插件 **9/9**、官方 **8/9 + 1 ENV**（form r1 超时；10 分钟复查 1/1 PASS 92.5s；PASS-only wall 1,238.7s→658.7s、token 2,867,262→665,359）；探针加固见 §95 | [EVIDENCE](EVIDENCE.md) §79、[CU-COMPARE](CU-COMPARE.md) §0 |
| 上一轮对比（2026-12-17 dsh 0.3.0-rc.3，历史） | 插件 L1 17/17、官方 15/17；L2 两臂各 9/9（wall 701.4s→295.9s、token 1,999,793→684,179）；rc.2 历史见 EVIDENCE §53/§59 | [EVIDENCE](EVIDENCE.md) §66、[CU-COMPARE](CU-COMPARE.md) §2–§4 |
| 官方 CU rc.1 协议冒烟（2026-12-27，EVIDENCE §81） | 插件臂 coordinate_click/scroll/drag **3/3 PASS**；官方臂只读/后台 capabilities/ax_full/background_text **3/3 PASS**；官方臂前台 3 例 `FOREGROUND_DENIED`（T3 Code 前台锁环境，零副作用）；9 fixtures 全关 | dsh 0.4.0-rc.1 / 官方 CU 0.4.0-rc.1；完整 L1/L2 未重跑；官方 `progressiveDisclosure` 默认 true 会影响后续 L2 提示词口径 |
| 复杂综合任务对比（2026-12-24 alpha.1 复跑，EVIDENCE §79） | 官方 **5/9 PASS + 4 FAIL**（workflow 0/3 均 `selected=""`；formflow 3/3；dualwin 2/3 r3 `submits=2`）；插件 **8/9 PASS + 1 FAIL**（workflow 2/3 r1 `clicks=2`；formflow 3/3；dualwin 3/3）；总 wall 1,499.7s→660.1s、总 token 4,285,588→1,795,728；24 fixture 全关 | 路由 `opencode-go/deepseek-v4.1-flash`；自建 WPF 夹具（form 新夹具 + 双窗口）；n=3 脏桌面，非 Office/浏览器任务 |
| 复杂综合任务对比（2026-12-17 rc.3 扩展，EVIDENCE §67，历史） | 两臂各 **9/9** PASS；总 wall 1,410.6s→616.4s（−56.3%）、总 token 4,333,116→1,786,522（−58.8%）、steps 153→122、calls 144→113；24 个 fixture 全部精确关闭 | 路由 `opencode-go/deepseek-v4.1-flash`；自建 WPF 夹具 |
| 版本/部署 | npm `latest` 正式版 `0.9.0`；dev 预发布 `0.10.0-dev.0`（tag `v0.10.0-dev.0`，dist-tag `dev`，对应 dsh 0.4.0-alpha.1）；全局 dsh 已升级 `0.4.0-rc.1`；2026-12-27 只读 `--dump-config` 观察到用户 web profile 已安装 `0.10.0-dev.0`（engines 覆盖 rc.1，未跳过；本轮未修改用户 profile）；正式版仅在 dsh rc 版本发布（rc.1 基础验证见 EVIDENCE §81，正式版门禁待授权） |

### 11.2 前序当前工作树门禁重跑（2026-12-15，EVIDENCE §59；历史）

| 项 | 本轮结果 | 说明 |
|---|---|---|
| 离线/检查/打包 | ✅ check 907、test 37/1240、pack 123（A22 修复后；前一轮 §59 为 1234） | 全过 |
| 运行时/真桌面/安全 | ✅ runtime MCP/CLI 18/18、live 33/33、safety 13/13、perf 72/72 | 测试 Notepad 窗口按精确 HWND 关闭；用户 Notepad 未动 |
| 对比测试（官方来源/引用见 [CU-COMPARE](CU-COMPARE.md) §1.1） | 插件 L1 17/17；官方 L1 15/17（WPF `background_click` 已知 + 用户 Notepad 前台导致 `show_activate` 0/3）；L2 双臂 9/9（EVIDENCE §59） | 108+18 fixture 全部精确关闭；详见 [CU-COMPARE](CU-COMPARE.md) §2–§4 与 [VERIFICATION](../VERIFICATION.md) §1.1 |
| eval oracle | ⛔ 默认 S4 exit 2 / 全量未运行（TabState 备份因用户 Notepad 运行被拒） | 替代跑 `--stage S4 --isolation dirty`：13 PASS + t13 SKIP + 2 ENV（sec02/sec04）+ 1 FAIL（t23 cleanup dirty）；不冒充 pass |
| 发布结论 | **未达完整发布前门禁** | A22 修复已推送但未发布；需关闭用户 Notepad、bump + 干净提交后重跑默认 oracle 全部门禁并取得发布授权 |

### 11.3 历史索引（旧数字只在原日期上下文有效）

| 日期 | 里程碑/证据 | 位置 |
|---|---|---|
| 2026-12-24 | 官方 CU 对比复跑（dsh 0.4.0-alpha.1）：L1 全量+复跑插件 17/17、官方 15/17（`background_click` WPF + `show_activate` 环境；`input_gap` 1 ENV）；L2 默认三任务插件 9/9、官方 8/9+1 ENV（form r1 超时；10min 复查过）；综合任务官方 5/9 PASS+4 FAIL、插件 8/9 PASS+1 FAIL（总 wall 1,499.7s→660.1s、总 token 4,285,588→1,795,728）；探针 `waitQuiet`/input_gap ENV 加固；报告 `%TEMP%` | [EVIDENCE](EVIDENCE.md) §79 |
| 2026-12-24 | 官方 CU 0.4 吸收与改进：`autonomy.systemInput`（auto/ask/deny 嵌套默认 auto）+ 严格前置失败 `SYSTEM_INPUT_ACTIVATION_FAILED`、PTC `normalized` 别名/`moveBy` 诊断、Windows 键名规范化/`[invalid_key]`、provider alpha 提示/短版干扰层级、`probe-external-input` 3 轮 63 PASS/0 FAIL；离线 42/1507、check 123/123、pack 129 | [EVIDENCE](EVIDENCE.md) §78 |
| 2026-12-24 | 本机 dsh 升级 0.4.0-alpha.1 大版本迁移与基础测试：显式 alpha 兼容范围、dsh-tools/schemastery alpha 依赖、`computer_task` 最终文本解析、官方对比探针 `normalized`；离线 41/1443、check 907、pack 127、release-live 81/81、CLI runtime 18/18、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13 / task 6/6；未重跑 oracle/perf/对比/真实模型 | [EVIDENCE](EVIDENCE.md) §77 |
| 2026-12-24 | 本机 dsh 升级 0.3.0-rc.5 差异审计与基础测试：离线 41/1440、check 907、pack 127、release-live 81/81、CLI runtime 18/18、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13（历史） | [EVIDENCE](EVIDENCE.md) §76 |
| 2026-12-17 | 默认 MCP `verify-runtime` 补跑：普通窗口 `ZCode.exe` 上 **18/18**，关闭 C28 后 DOSBox 窗口 12/18 ENV | [EVIDENCE](EVIDENCE.md) §68 |
| 2026-12-17 | 0.9.0 发布前门禁（bump 提交 `99d4351`）：离线 40/1374、check 907、pack 108、runtime MCP/CLI 18/18、live 33/33、safety 13/13、S4 16/17+t13、全量 40/41+t13、perf 72/72；发布记录见 EVIDENCE §69/§70 | [EVIDENCE](EVIDENCE.md) §69 |
| 2026-12-17 | 复杂综合任务对比扩展（workflow/formflow/dualwin，dsh 0.3.0-rc.3，提交 `4b87562` 基线）：两臂各 9/9 PASS；总 wall 1,410.6s→616.4s、总 token 4,333,116→1,786,522、steps 153→122、calls 144→113；24 fixture 全关；夹具/探针改动已随 `c04e50f` 提交推送 | [EVIDENCE](EVIDENCE.md) §67、[CU-COMPARE](CU-COMPARE.md) §3.1 |
| 2026-12-17 | 官方 CUA vs 插件对比测试重跑（dsh 0.3.0-rc.3，提交 `4b87562`）：
| 2026-12-15 | 对比与发布前门禁重跑（当前工作树）：离线/runtime/live/safety/perf/L1/L2 通过；oracle 因用户 Notepad 环境阻塞 |
| 2026-12-15 | 0.7.0 发布前门禁复核：18/18、33/33、oracle 40/41（S4 16/17）、离线 1205 | [EVIDENCE](EVIDENCE.md) §54、§55 |
| 2026-12-15 | A22 修复：selectText 策略重授权与密码硬化；离线 37/1240、PTC 209、语法 112/112、pack 108 | [EVIDENCE](EVIDENCE.md) §60 |
| 2026-12-16 | 官方 CU rc.3 兼容/审批超时/输入安全锁存实现（已推送 `7bd0f4f`，未发版）；dsh 0.3.0-rc.3 升级；离线 37/1266、PTC 211、语法 112/112、pack 108；verify-runtime 18/18 MCP+CLI、live 33/33、safety 13/13、host restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13、全量 oracle 40/41 + t13 SKIP、S4 16/17 + t13 SKIP、perf 72/72 | [EVIDENCE](EVIDENCE.md) §63 |
| 2026-12-16 | C28 残余延迟优化（P0+P1+P2）与 C23 官方主路由 probe/smoke：离线 40/1374、PTC 212；CLI runtime 18/18、live 33/33、safety 13/13、S4 16/17+t13、MCP runtime DOSBox ENV 12/18、C23 smoke QUOTA ENV、清理通过 | [EVIDENCE](EVIDENCE.md) §64、§65 |
| 2026-12-15 | 0.7.0 后默认路径优化与复审修复：37/1234、语法 112/112、pack 108、runtime 18/18（MCP+CLI） | [EVIDENCE](EVIDENCE.md) §56、§57、[CU-COMPARE](CU-COMPARE.md) §5 |
| 2026-12-15 | 官方 CUA vs 本插件 L1/L2 对比与 P1–P5 修复复验 | [EVIDENCE](EVIDENCE.md) §52、§53、[CU-COMPARE](CU-COMPARE.md) |
| 2026-12-15 | S4/全量 oracle 清理环境后复跑；host 探针；真实模型缓存实验 | [EVIDENCE](EVIDENCE.md) §47–§51 |
| 2026-12-13/14 | 0.7.0 官方 CUA 兼容面、结构收敛阶段 0–4、expand 离线实现 | [EVIDENCE](EVIDENCE.md) §42–§46 |
| 2026-11-23 | 0.6.0 发布前 PTC/Web/scroll 闭合；离线 33 套/1021 项 | [EVIDENCE](EVIDENCE.md) §38–§40 |
| 2026-11-20～22 | 0.5.7–0.5.9 探针与发布：oracle 22/23（当时任务集）、安全/模态/WPF/UIPI/后台输入 | [EVIDENCE](EVIDENCE.md) §14–§25 |
| 2026-11-16 | verifyAfterAction A/B 首轮 10/10 | [EVIDENCE](EVIDENCE.md) §24.3 |
| 2026-11-12 | dsh 0.2.2 真机加载与 headless smoke 7/8（历史） | [EVIDENCE](EVIDENCE.md) §26 |
| 2026-09-17 | live-action 重设计后 23/23（历史） | [EVIDENCE](EVIDENCE.md) §22.2 |

> 逐轮时间线、工具计数、失败模式见 [EVIDENCE](EVIDENCE.md)；模型行为分析见 [TRAJECTORY-ANALYSIS](TRAJECTORY-ANALYSIS.md)；当前矩阵见 [VERIFICATION](../VERIFICATION.md)。
