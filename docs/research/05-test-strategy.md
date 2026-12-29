# 05 · 测试分层与裁剪：减少测试项目/时间/次数而不降低质量

> 目的：回答产品问题④「如何减少测试项目/时间/次数，但保证测试质量」，给出可落地的测试分层、裁剪边界、门禁编排与度量治理方案。
> 读者：维护者、评测者、发布负责人。
> 状态：调研报告（只读调研；未运行任何真机/桌面/驱动/模型评测；本文件是唯一写入物）。
> 相关：[docs/TESTING.md](../TESTING.md) · [evals/README.md](../../evals/README.md) · [evals/COVERAGE.md](../../evals/COVERAGE.md) · [evals/coverage.json](../../evals/coverage.json) · [docs/EVIDENCE.md](../EVIDENCE.md) · `PUBLISH.md` · `MAINTAINING.md` · [VERIFICATION.md](../../VERIFICATION.md)。

**标注约定**：

- 【实测】= 仓库现有记录或工作区已有运行产物中的真实数据（注明日期/来源）。
- 【代码】= 源码、脚本、CI 配置中的事实。
- 【估算】= 基于实测数据的推算，写明假设。
- 【假设】= 无实测支撑、需复核的估计。
- 【建议】= 本报告提出的方案，尚未实施。

**数据来源补充**：本报告的 oracle 分任务耗时来自工作区已有的 `evals/verify-runs/2026-12-29T03-39-50/*.json` 与 `evals/verify-runs/2026-12-18T08-41-16/*.json`（运行产物，gitignored，本次只读解析，未重新运行任何测试）；其余耗时来自 `docs/EVIDENCE.md` §63–§105 的文字记录。

---

## 0. 一页结论

1. **当前最耗时的不是离线测试，而是真机/桌面类与真实模型对比**：全量 oracle AC2 实测 13.03 min（2026-12-18）到 15.76 min（2026-12-29，284 次 PowerShell 进程调用）；L1 官方对比 17.5 min（17 用例 × 2 臂 × 3 轮）、L2 `form/scroll/visual` 38.5 min（18 次 3 轮，单次 6 分钟超时上限），综合 L2 37 min；perf 72 估算 3.5–6 min；`release-live` 81/81 仅 49.5–76.2 s；离线 `npm test`（42 套 / 1512 项）与 `npm run check` 是分钟级以内。
2. **当前真正的发布阻断集合**（`PUBLISH.md` §3）只有 8 个编号步骤（0–7）：`git status/diff --check`、`npm run check`、`npm test`、`release-live` 81/81、CLI `verify-runtime` 18/18、全量 `verify-oracles`（41 任务含 S4 阶段汇总）、`probe-plugin-perf` 72/72、`npm pack --dry-run` 131 文件。L1/L2 官方对比、真实模型 A/B、外部输入探针、宿主探针、多版本驱动 canary、oracle-mutation 都**不是**当前发布阻断项。
3. **关键事实**：`verify-oracles` 的 setup/simulate/oracle/cleanup 全是 PowerShell 任务脚本 + 真实应用，**不经过插件与驱动**（`docs/EVIDENCE.md` §105 原文）；它验证的是「评测任务/oracle 自身是否有效（AC2 双向）」，不是插件行为。插件行为由离线 1512 项、`release-live`、perf、headless-run / L1 / L2 承担。把 AC2 全量当成每次合并门禁的必要项，是当前最大的时间误配。
4. **三个最大降时杠杆**（不删任何安全/契约/兼容断言）：
   - 【建议】oracle 用「单 PowerShell 主机按任务批处理步骤」替代 284 次进程启动（语义不变）：【估算】省 3.2–5.7 min；
   - 【建议】合并门禁只跑 16 条 gate-core oracle 子集（含 sec01–04 不可削减）+ 把 t13 真实网络任务降级到 nightly：实测省 549 s + 50 s ≈ 10 min；
   - 【建议】perf 72 在门禁改为 `default` 1 轮 + 已知时序敏感用例 3 轮；L1 只在驱动/输入改动时跑插件臂 1 轮 + 5 个敏感用例 3 轮；L2 不进任何阻断门禁。预估再省 4–7 min。
5. **结果预估**（【估算】，假设见 §6.7）：merge/pre-release 从现状约 19–25 min 压到约 8–11 min（再做 PowerShell 批处理后约 6.5–9 min）；nightly 通过「分日轮转」把每天控制在 15–28 min（<40 min）；正式发布保留全量 41 + 72，但加批处理与去冗余后约 13–17 min。
6. **红线（任何层级都不得削减）**：密码/凭据硬拒绝、安全策略与审批/stop 锁存/快照 TTL、投递链与「恰好一次」副作用、schema/工具面/宿主契约、驱动版本能力阈值兼容、cleanup 所有权与用户数据保护、`ENV/SKIP/dirty ≠ PASS` 语义、所有评测任务的 AC2 有效性结论（可降频，不可跳过验证直接删任务）。
7. **裁剪后的质量靠度量闭环证明**：逃逸率、flaky 率、mutation score、覆盖率、ENV/FAIL 比、门禁时长 SLO；每周抽样审计被降频项、每月全量、逃逸缺陷触发晋升、修复探测开关 `GATE_FULL=1`。

---

## 1. 当前测试金字塔与门禁清单

### 1.1 分层清单总表

| ID | 层/门禁 | 入口（`package.json` scripts / 文件） | 规模（`tests/docs.facts.json` 与文档） | 实测/估算耗时 | 覆盖风险 | 稳定性与失败类型 | 阻断级别 | 重复/重叠 |
|---|---|---|---|---|---|---|---|---|
| G1 | 静态/一致性 | `npm run check` = `tests/syntax.check.mjs` + `docs.check.mjs` + `tasks.check.mjs` | 语法 125 JS + `bash -n` 2 脚本；`docs:check` 16 项；tasks 907 项 | 数秒【假设 5–15 s】 | 语法、文档/工具/配置/错误码/链接/计数漂移、评测元数据漂移 | 稳定；纯本地无网络 | **PR 阻断**（`ci.yml`） | 无 |
| G2 | 离线单元/契约 | `npm test`（42 套 `&&` 串联） | 42 套 / 1512 项（`docs/TESTING.md` §3.1） | 42 个独立 node 进程、27 套调用 `makeWorkCopy` 复制 `lib/`；30–90 s【假设】 | schema 严格校验、投递链、观察/坐标/去重/truth、策略/安全/锁存、PTC、驱动归一化/传输、sidecar、batch/视觉增强、配置接线 | 稳定（无驱动/无桌面）；`sidecar.test` 等少量本地子进程 | **PR 阻断** + merge + release | 与 release-live 在安全/契约语义上分层冗余（有意设计） |
| G3 | 运行时真驱动（只读） | `node verify-runtime.mjs`（18 项）；CLI 回退 `CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` | 18 项 | 单独跑 3.2–7.7 s【实测 EVIDENCE §75/§77/§81】；已聚合进 `release-live` 的 runtime phase（2.8–5.5 s） | dispatcher 可见面/catalog、真实引擎 AX/坐标一致、native 图片块、zoom、vision 降级、坐标空间 | 较稳定；窗口能力差异/驱动异常会失败（曾因 DOSBox 窗口 12/18 ENV，§64/§68） | **release 阻断**（聚合入口） | `release-live` runtime phase 与单独命令重复，门禁只应跑聚合入口 |
| G4 | 发布前真机聚合 | `node evals/release-live.mjs`（`runtime` 18 + `features` 17 + `safety` 13 + `notepad` 33 = 81） | 81 项 | 49.517 s（2026-12-18，§75）；76.2 s（rc.1，§81）；phase：runtime 2.8–5.5 s、features 7.7–11.2 s、safety 5.2–6.1 s、notepad 29.8–47.4 s【实测】 | 插件加载/配置、真实驱动读取、OCR/SoM/区域验证/弹窗/batch 默认 off 拒绝、密码拒绝/TTL/stop-resume/驱动错误恢复、Notepad 3 轮真实输入闭环 | 中等稳定（Notepad 残留标签需按精确 PID 手工/脚本关闭；notepad 占 60–65% 时长） | **release + merge 阻断** | 旧独立入口 `verify-runtime`、`live-action.e2e`、`probe-safety-runtime`、`probe-features-live` 已变为薄封装（`evals/probe-safety-runtime.mjs` 等），门禁不可重复调用 |
| G5 | 任务级 eval oracle（AC2） | `node evals/verify-oracles.mjs`（默认全量 41；`--stage`/`--tasks`/`--isolation`/`--variants`） | 41 任务（S1 10 / S2 5 / S3 26 / S4 17，成员 58，唯一 41）；t13 `ac2:none` 永久 SKIP；默认 284 个 PowerShell 步骤 | 781.664 s = 13.03 min（2026-12-18，§75）；945.7 s = 15.76 min（2026-12-29 本报告解析工作区产物）【实测】 | **评测任务/oracle 自身有效性**（setup 必 ok → 空跑必 fail → simulate 后 oracle PASS ×2 → cleanup 干净）；不经过插件 | 中等：`p01`（Chrome 冷启动）、`t11`（Paint 形状菜单）、`t13`（TLS）曾致首轮 38/41 + 3 ENV（§105）；应用启动时长方差大 | **正式 release 阻断**；dev 预发布不跑（§80/§81） | §75 已将全量+单独 S4 两次执行合并为单次（19.99→13.03 min，−34.8%）；`both` 隔离任务默认只跑 clean 模式，dirty 模式需 `--isolation dirty` 单独跑（当前不在默认门禁） |
| G6 | oracle 变异敏感性 | `node evals/oracle-mutation.mjs` | 37 个可变任务（跳过 t04/t07/t13/t21，见 `MUTABLE`/`SKIPPED`） | 仓库未记录耗时【假设 10–15 min】 | 「错误但看似成功」的产物必须让 oracle FAIL（假阳性防线） | 中等；依赖 simulate/mutate 脚本与应用状态 | **非阻断**（研究/周期） | 与 G5 共用 setup/simulate/cleanup |
| G7 | 默认路径性能 + 精确一次 | `node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3` | 72 次运行 = 2 个请求 profile（`default` 与 `default-ptc` 共 12 用例 + `ablation` 12 用例）× 3 轮 | 仓库未记录总墙钟；【估算】3.5–6 min（见 §6.5） | 默认/消融/PTC 延迟、精确一次副作用（submits=1/clicks=1）、驱动调用分解、观察负载 | **偏 flaky**：§64 首轮 71/72；§82 E0 59/72（9 个 `text_delivery_stalled`、1 个 fixture 启动、3 个 `list_apps` 30 s 超时）；§83 定向 `ptc_typeText` 0/3（文本实际落地但驱动 2 s 读回假阴性）；§100/§101/§105 又 12/12、36/36、72/72 | **正式 release 阻断**；dev 不跑 | `ablation` 配置（`COMPARE_PLUGIN_CONFIG`，非产品默认）重复了 12 用例的精确一次校验；`ptc_paste` 每轮 2 次（default-ptc 1 + ablation 1，共 6 次） |
| G8 | dsh 宿主探针（mock provider） | `node evals/probe-expand-host.mjs --mode restart\|fork\|ptc\|rc3\|task`（`downgrade` 仅 0.2.2） | restart 12 / fork 10 / ptc 8 / rc3 13 / task 6 = 49 项 | 仓库未记录耗时【假设 每个 mode 1–3 min】 | `expand` 动态工具面、`AgentToolRegistry`、`toolHistory` 重启/fork、PTC 下一步绑定、Chat 预设过滤、官方 provider 冲突、alpha `computer_task` 委派 | 稳定（临时隔离 `DSH_HOME` + 本地 mock provider，不碰用户会话/外网） | **dsh 升级门禁**（`MAINTAINING.md` §2.2）；不在 `PUBLISH.md` §3；非 release 必跑 | 每个 mode 单独 node 进程，重复建临时宿主/profile |
| G9 | 外部输入干扰（合成输入） | `node evals/probe-external-input.mjs --rounds 3` | 3 轮 × 21 项 = 63 PASS | 338.472 s ≈ 5.64 min（§78，`durationMs=338472`）【实测】 | `inputGapMs` 打断、observe 不计 idle、B0–B3 `desktop_busy`、BlockInput 还原、foreground 恢复、`SYSTEM_INPUT_ACTIVATION_FAILED`、多实例与 stop 锁存 | 环境敏感（真实外部输入时曾出现 ENV，已加阈值/判定）；**仅合成输入，非真实用户证据** | **非阻断**（研究/输入路径改动时跑） | 与 G4 safety 的 stop/锁存语义部分重叠（离线 `system-input`/`policy` 已覆盖逻辑） |
| G10 | 官方 CUA 对比 L1（无模型） | `node evals/probe-cu-compare.mjs --cases all --arms official,plugin --rounds 3` | 17 用例 × 2 臂 × 3 轮 = 102 次运行 | 17 分 30 秒（2026-12-24 12:56:55Z–13:14:25Z，§79）+ 复跑 4 分 07 秒【实测】 | 17 项确定性操作矩阵（capabilities/discovery/ax_full/…/paste/show_activate/error_semantics）与副作用 oracle | 偏 flaky：官方臂受 WPF `background_click` 限制与 T3 Code 前台锁 `FOREGROUND_DENIED`；插件臂跨全量+复跑 51/51 轮（17/17 用例）；`input_gap`/`drag`/`paste` 受外部输入干扰记 ENV | **非发布阻断**（研究/驱动默认切换参考；2026-12-29 升 0.87 默认时曾作为门禁参考 §105） | 官方臂与插件臂成对；插件臂的精确一次与 perf/G4 重叠 |
| G11 | 同模型端到端 L2（form/scroll/visual） | `node evals/probe-cu-compare-model.mjs --tasks form,scroll,visual --arms official,plugin --rounds 3 --timeout-min 6` | 3 任务 × 2 臂 × 3 轮 = 18 次运行，单次 6 分钟超时 | 38 分 35 秒（2026-12-24 13:21:07–13:59:42Z，§79）【实测】；插件 0.87 中位 form 28.8 s / scroll 57.6 s / visual 56.2 s（§105） | 真实模型端到端收敛、精确一次、官方/插件对比、token/步数 | 高方差、模型/provider 依赖（timeout、`QUOTA`、连接重置、内容过滤） | **非阻断**（研究） | 与 G12 共享 fixture/host 代码；与 G10 的插件臂部分语义重叠 |
| G12 | 综合任务 L2（workflow/formflow/dualwin） | 同上 `--tasks workflow,formflow,dualwin --rounds 3 --timeout-min 8` | 18 次运行 | 37 分 05 秒（2026-12-24 14:02:05–14:39:10Z，§79）【实测】 | 多阶段 WPF 表单/双窗口、重复提交检查、`workflow` 轮换目标 | 高方差；两臂均有模型行为失败（重复提交/漏选） | **非阻断**（研究） | 同上 |
| G13 | 真实模型 A/B 研究（缓存/快速模式/引导） | `evals/probe-cache-ab.mjs`、`evals/probe-enhancements-ab.mjs` | 多臂 × n=3；单 run 19–250 s | 每次实验数十分钟到数小时【实测片段：§83–§91】 | `fastMode`/`batchMode`/`imageDedup`/detail 压缩的 token/wall/准确率；引导是否被模型采纳 | 高方差、额度/网络 ENV（§65 `QUOTA`） | **非阻断**（研究） | 与 G11/G12 共用临时宿主与模型路由 |
| G14 | 多版本驱动兼容 canary | 隔离 daemon/pipe + 代表版本 zip（SHA-256 校验） | 已实测代表版本 0.23.2、0.52.13（兼容基线）、0.53.1、0.70.0、0.77.0、0.85.0、0.86.0、0.87.0（§102–§103） | 每版本 `default` 1 轮 12/12 + 三项冒烟；部分加 verify-runtime 18/18、`background_text` 3/3、`probe-from-zoom`；总耗时未记录【假设 4–8 min】 | 驱动版本能力阈值（`serializeMcp` 0.79+、`typeTextPreflight` 0.85+、0.86 工具面、0.87 hover/本地 zoom/本地 verify） | 隔离，不覆盖安装驱动；受下载网络影响（§99 TLS 失败一次） | **条件阻断**：仅改 `lib/driver/` 阈值或切换默认驱动时；其余版本按「理论支持」声明（§103） | 与 G3/G7 的 default 12 项重叠（同为 1 轮验证） |
| G15 | CI 工作流 | `.github/workflows/ci.yml`（ubuntu-latest，PR + push main，timeout 20 min，`npm ci` + `check` + `test` + theme generator）；`.github/workflows/windows-selfhosted.yml`（`workflow_dispatch` 手动，timeout 60 min，`concurrency: desktop-eval`，`run_probes` 可选 5 个探针） | — | ci 未配置 npm 缓存；windows runner 自述从未运行（`MAINTAINING.md` §5） | PR 回归；手动真机冒烟 | 稳定 | PR 阻断仅 `ci.yml` | `windows-selfhosted` 的 check/test 与 ci 重复；其 `verify-runtime` exit 2 被转成 notice 不算失败 |
| G16 | 历史/诊断探针 | `evals/probe-*.mjs` 约 50 个文件，`docs/TESTING.md` §2.3 列约 30 个有真机历史记录 | 单脚本 1 项到十几项 | 片段：`probe-modal-escapes` 约 3 min、`probe-external-input` 3 轮 5.6 min、`probe-plugin-perf --instrument` 1 轮 12 项约 10 s 级、`probe-safety-runtime` 5–6 s | 模态/对话框/跨 IL/后台输入/手势/显示/PTY 等专项 | 各异；不少依赖特定应用/UAC/第二屏 | **非门禁**（诊断/一次性） | 大量与 G4 features/safety 重叠（仅保留作排障入口） |

### 1.2 当前发布门禁的实际执行顺序与耗时画像

【代码】`PUBLISH.md` §3 的 8 个编号步骤（0–7，在干净提交上执行）：

1. `git status --short` / `git diff --check`
2. `npm run check`
3. `npm test`
4. `node evals/release-live.mjs`（81/81，约 50–76 s）
5. `CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs`（18/18，约数秒）
6. `node evals/verify-oracles.mjs`（41 任务一次运行，输出 S4 阶段汇总）
7. `node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3`（72/72）
8. `npm pack --dry-run --json`（131 文件）

【估算】按现有顺序串行：check + test 约 1–2 min；release-live 1–1.3 min；CLI runtime 0.1 min；oracle **13–16 min**；perf **3.5–6 min**；pack 数秒 → 总计约 **19–25 min**，其中 oracle 占 65–70%。【代码】`release-live.mjs` 要求桌面无用户 Notepad 标签；`verify-oracles` 的 clean 任务同样先 `tabstate.ps1 backup`，用户 Notepad 占用时直接 exit 2 ENV（§59 先例）。

【事实】dev 预发布门禁（§80）只跑 `check`、`test`、`pack`、`release-live`、CLI runtime，**不跑**全量 oracle/perf/L1/L2（约 3 min 级别）——因此 dev 发布快，但没有验证 eval 套件与性能基线。

### 1.3 稳定性与失败类型画像（EVIDENCE §63–§105）

【实测】按来源归类：

- **驱动/桌面时序类（占绝大多数红项）**：
  - `text_delivery_stalled`：§64 perf 首轮 71/72；§82 E0 13 个失败中占 9 个；§83 定向 `background_text` 3/3 PASS、`ptc_typeText` 0/3（oracle 显示文本已写入 `PTC-OKSEED`，驱动 2 s 内未确认读回）；§100 复跑 10/12→11/12；§101 后 36/36、72/72 未复现。
  - `list_apps` / `list_windows` 30 s 超时：§82 3 次、§82 fast-preset 1 次。
  - fixture 启动超时：§82 1 次（`fixture did not start (kind=wpf): exit=null`）。
  - 应用冷启动/菜单未就绪/网络：§105 全量 oracle 首轮 38/41 + 3 ENV（`p01` Chrome 20 s 内未出新窗、`t11` Paint 形状菜单未就绪、`t13` TLS 中断），单跑后全量重跑干净 40/41 + t13 SKIP。
  - 前台锁 `FOREGROUND_DENIED`：§81/§105 官方臂；T3 Code 前台窗口占用。
  - 剪贴板争用 `CLIPBRD_E_CANT_OPEN`：§97/§98 根因为 Windows 剪贴板被系统服务短暂占用，非 0.87 组合键丢失；加 `PASTE_CLIPBOARD_SETTLE_MS = 400` 后 0.87 perf 72/72。
  - 模型/provider 类：§65 `QUOTA: Insufficient Balance`；§72.1 `ECONNRESET`/`content_filter`；§79 官方 form r1 6 分钟超时（复查 92.47 s PASS）；§85 headless 240 s timeout。
- **真实产品缺陷被门禁抓住（说明哪些不能砍）**：
  - `release-live` 抓出 0.87 本地 `verify_state` 语义缺口（§104：首轮 78/81 → 修可选 null 字段与 `untrusted_source` → 81/81）；
  - perf 抓出默认 auto 坐标点击重复执行（§91 → §92 修复 + `delivery-chain` D 断言扩展）；
  - perf 抓出 0.87 回执十六进制 HWND 未归一、`type_text` 预激活丢首字符（§95）；
  - `probe-cu-compare` 历史上抓出 `element_token` 重复提交、`pressKey` 回执误判、`showDiff` 基线（§52/§53）；
  - 离线 `schema.conformance` 抓过降级字段未声明导致整次 `invalid output`。
- **方差**：oracle 全量 13.03 → 15.76 min（+21%），`t04` 从 17.3 s 变 34.4 s、`t11` 31.6→41.1 s、`t12` 24.0→31.3 s、`t17` 24.2→31.0 s（setup 拉起应用时间受桌面负载影响）。

### 1.4 重复与重叠清单（裁剪机会来源）

1. **G3 与 G4**：`verify-runtime`、`probe-safety-runtime`、`probe-features-live`、`live-action.e2e` 均已聚合到 `release-live`（§75 实测旧四命令 61.673 s → 聚合 49.517 s，−19.7%）；但 `windows-selfhosted.yml` 仍同时跑 `check`/`test`+`verify-runtime`，`PUBLISH.md` §3 仍列旧命令作为兼容调试入口，容易误跑两遍。
2. **G5**：全量 + `--stage S4` 的重复已于 §75 去掉（单次全量输出阶段汇总，实测省 417.663 s = 6.96 min）；但 `both` 隔离任务（t23、sec01–04、rec02 共 6 条）的 dirty 模式不在默认全量里，需要 `--isolation dirty` 另跑。
3. **G5 步骤内重复**：每条任务固定 7 步（`cleanup-initial → setup → oracle-empty → simulate → oracle-pass → oracle-pass-2 → cleanup-final`，`verify-oracles.mjs:213-243`）；清理两次合计 206.0 s（21.8%），simulate 后 oracle 跑两遍（`oracle-pass` + `oracle-pass-2`）合计 142.8 s（15.1%）。
4. **G7**：`ablation` profile（`ABLATION_CONFIG = COMPARE_PLUGIN_CONFIG`）不是产品默认配置，却同样跑 12 用例 × 3 轮并做精确一次校验，与 `default` 的「正确性」信号重复；轮次 3 对 pass/fail 无增量，只影响延迟中位数方差。
5. **G10–G13**：官方臂（`official`）不是本插件质量信号；L2 与综合任务每天/发布跑没有增量，属研究。
6. **G8/G9/G14**：`probe-expand-host` 每个 `--mode` 独立创建临时 `DSH_HOME/profile`；`probe-external-input` 3 轮各 ~113 s；多版本 canary 与 G7 `default` 1 轮 12 项重复（但增加了隔离 daemon 覆盖）。
7. **G2**：42 套串行 `&&`、27 套各复制一份 `lib/`；离线完全可并行但没有并行。

---

## 2. 质量风险模型与裁剪边界

### 2.1 风险矩阵（严重度 × 发生概率 → 测试）

严重度：**S0** 凭据泄露 / 用户数据或桌面被破坏；**S1** 静默错误成功 / 整工具不可用 / 契约或兼容破坏 / 重复副作用；**S2** 能力或观察缺陷；**S3** 任务收敛、成本、研究结论。
概率：按代码变更频率与历史缺陷判断（高/中/低）。

| ID | 风险 | 严重度 | 概率 | 主要守门测试 | 所在层 | 可裁剪性 |
|---|---|---|---|---|---|---|
| R1 | 密码/凭据元素被自动输入或回显 | S0 | 中（改 `roles/passwordScan/observe/actions` 即高） | `posture.smoke`（45，含 H5 密码缓存/TTL/盲区重扫）、`policy`、`system-input`（23）、`ptc`（F2d–F2o）、`action-bounds`、`schema.conformance`、`release-live safety`（13）、`sec01` oracle、`probe-safety-runtime`、历史 `tools/password-probe.ps1` | 离线 + 真机 safety + oracle | **不可削减**（任何层级） |
| R2 | 测试/eval 误杀用户进程、关错窗口、删用户文件 | S0 | 中（改 eval 脚本即高） | `eval-safety`（106）、`notepad-tabs.test`（10）、`tasks.check`（907 中的 cleanup/sentinel/isolation 规则）、`verify-oracles` 的 cleanup-dirty 语义、`release-live` 报告 | 离线 + AC2 + 真机 | **不可削减**（cleanup 步骤只可合并/批处理，不可删） |
| R3 | 未验证/拒绝被当成功、重复提交/重复点击 | S1 | 高（`cua.js`/`delivery`/`actions` 高 churn） | `delivery-chain.smoke`（13）、`delivery.failures`（34）、`delivery.foreground`（31）、`system-input`（23）、`action.echo`（44）、`menu.receipt`（8）、`contracts`、perf 精确一次、`release-live`、L1 插件臂 | 离线 + 真机 perf/L1 | **核心不可削减**；perf 轮次可降，断言不可降 |
| R4 | 输出 schema 多字段/缺字段导致宿主 `invalid output`；工具面/注册契约破坏 | S1 | 中 | `schema.conformance`（52，25 工具/52 场景）、`dispatcher.test`（42）、`tool-catalog.test`（6）、`dynamic-surface.test`（71）、`package-manifest.test`（11）、`docs.check`、`probe-expand-host`（restart/ptc/rc3/task） | 离线 + 宿主探针 | **不可削减**（离线必跑；宿主探针可随 dsh 变更条件跑） |
| R5 | 驱动版本/协议不兼容（工具改名、MCP 串行、回执/坐标归一化） | S1 | 中高（`lib/driver/*`） | `driver.normalize`（24）、`driver.capabilities`（27）、`driver.transport`（21）、`driver.compat`（6）、`verify-runtime`（18）、perf `default`、多版本代表 canary、`probe-cu-compare` L1 插件臂 | 离线 + 真机 + 条件 canary | **不可削减**；多版本 canary 仅在能力阈值/默认驱动变化时跑（其余理论支持，§103） |
| R6 | 策略/审批/stop 锁存/快照 TTL/全局输入锁存失效 | S1 | 中 | `policy.test`（72）、`system-input.test`（23）、`runtime-state.test`（17）、`action-bounds`（45）、`tools.smoke`（29）、`config.plumbing`（41）、`release-live safety`、`sec02/sec03/sec04` oracle、`probe-external-input` | 离线 + 真机 + oracle | **不可削减** |
| R7 | 观察/坐标/去重/truth 错误（错误窗口、错误坐标、泄露正文） | S1/S2 | 高 | `observe.dedup`（22）、`observe.truth`（29）、`observe.coords`（20）、`observe.failure`（10）、`human.click`（27）、`action.echo`（44）、`runtime` phase（18）、`t01/t03/t05/...`、`p01–p03` | 离线 + 真机 + 任务 | 离线不可削减；oracle 任务可抽样 |
| R8 | 原生对话框/菜单/按钮/后台输入/私有拖拽/键名路由缺陷 | S2 | 中 | `native-dialogs`（21）、`background-input`（72）、`native-menus`（18）、`native-button-trigger`（12）、`key.xaml`（43）、`sidecar.test`（20）、`proc-run.test`（3）、`release-live safety/features` | 离线 + 真机 | 离线不可削减；专项探针可降频 |
| R9 | PTC 桥/facade 协议（selectText/scroll/paste/normalized/moveBy） | S1/S2 | 中 | `ptc.test`（232）、`system-input`、`driver.*`、`tools.smoke`、`probe-ptc-live`（paste/inputgap 各 8） | 离线 + 真机探针 | 离线不可削减；`probe-ptc-live` 可条件跑 |
| R10 | 可选增强（batch/视觉/快速模式）默认 off 语义、零副作用拒绝 | S2 | 中 | `batch.test`（48）、`visual-enhance.test`（54）、`contracts.test`（48，含 fastMode B7–B11）、`release-live features`（17） | 离线 + 真机 | 离线不可削减；features phase 保留在 release-live |
| R11 | 任务级模型收敛/能力宣称不实 | S3 | 高方差 | 41 任务 `headless-run`、L2、A/B；`evals/BLOCKED.md` 约束不把 BLOCKED/ENV 记 PASS | 真实模型（研究/夜间） | 可抽样/降频；不可把失败样本写成 PASS |
| R12 | 性能/延迟回归 | S3 | 中 | `probe-plugin-perf` 中位数与驱动调用数（当前**没有阈值断言**，只有 PASS oracle + 报告） | 真机 perf | 轮次可降；建议加 golden 比率阈值 |
| R13 | 评测 oracle 自身失真（空产物/伪成功产物也 PASS） | S2 | 中 | `verify-oracles` AC2（setup/empty-fail/simulate/pass×2/cleanup）、`oracle-mutation`（37） | oracle 层 | 全量可降频；改 oracle 时必须跑对应任务 + 变异 |
| R14 | 依赖/打包/安装/权限面漂移 | S2 | 低中 | `package-manifest.test`（11）、`npm pack --dry-run`（131）、`install.sh` 语法、CI theme sanity、`docs.check` 权限/链接项 | 离线/CI | 不可削减（极快） |
| R15 | 文档/工具/配置/错误码/计数漂移 | S3 | 高（改动频繁） | `docs.check`（16）+ `tasks.check`（907）+ `config.plumbing`（41）三向比对 | 离线/CI | 不可削减（数秒） |

### 2.2 不可削减清单（红线）

以下项目在任何裁剪层级（含 PR-fast）都不得删除或降级为「不跑」；可以做的只有**批处理、并行、条件触发（按路径）与选择更快的等价执行方式**：

1. 离线安全/契约核心套装：`posture.smoke`、`policy.test`、`system-input.test`、`delivery-chain.smoke`、`delivery.failures`、`delivery.foreground`、`action-bounds`、`schema.conformance`、`config.plumbing`、`runtime-state.test`、`eval-safety`、`notepad-tabs.test`。
2. 驱动兼容核心：`driver.capabilities`、`driver.normalize`、`driver.transport`、`driver.compat`。
3. 真机安全：`release-live` 的 `safety` phase（13 项）与 `runtime` phase（18 项）；`sec01–sec04` 的 oracle（安全语义矩阵）。
4. 精确一次：perf 的每用例 oracle 断言、`delivery-chain` D/J、`release-live` Notepad 33 步。
5. 清理所有权：每条 oracle 的 `cleanup-initial/final`、`release-live` fixture 精确 HWND/PID 关闭、`verify-oracles` 的 `cleanupDirty → dirty` 语义、`headless-run` 的 dirty→非 0 退出。
6. 兼容结论：`lib/driver/capabilities.js` 阈值改动时的代表版本隔离 canary；默认驱动切换时的 L1 插件臂 17 用例 + perf default 3 轮 + `verify-runtime` + `release-live`。
7. 结果语义：`SKIP`/`ENV`/`dirty` 不计入 PASS；`t13` 的 SKIP 不得写成 PASS；`ac2:none` 任务不得删掉 setup/oracle-empty/cleanup 验证。
8. `npm run check`（语法 + docs + tasks）与 `npm pack --dry-run` 文件数核对。

### 2.3 「边际收益低但耗时长」项与处置建议

| 项 | 实测/估算成本 | 为什么边际收益低 | 建议处置 | 预计节省 |
|---|---|---|---|---|
| oracle `t13`（真实网络论文下载，`ac2:none`） | 50.4 s/次（2026-12-29 实测；setup 12.3 + empty 32.2 + cleanup 5.9），且永远 SKIP | 真实网络高 ENV（TLS 中断 §105）、无 simulate、不验证插件 | **降级到 nightly / 手动**（`--include-network` 才纳入全量） | 每次门禁 50 s + 降低 ENV 噪音 |
| oracle 全量 41 任务作为 merge 门禁 | 945.7 s（15.76 min） | AC2 不经过插件；41 条中多数任务脚本近期未变 | **merge 用 16 条 gate-core 子集**；全量放 nightly 与正式 release | 549 s（9.15 min）/次 |
| oracle `oracle-pass-2`（simulate 后第二次 oracle） | 70.3 s（7.4%） | 纯读文件/OOXML/JSON 的确定性 oracle 重复跑不增加信息 | 只对 10 个产物/状态敏感任务保留二次 oracle；其余单次 | ~50 s/全量（批处理后 ~15 s） |
| oracle 每次 PowerShell 进程启动 | 284 步；多数步骤下限 1.5–1.9 s，估算 ~243 次额外启动 | 每次 `powershell.exe -NoProfile -File` 冷启动重复 | **单主机按任务批处理**（不删步骤） | 【估算】3.2–5.7 min/全量 |
| oracle `t18`/`t13` 的 `oracle-empty` 各 ~32 s | 64.5 s/全量（§105 解析） | 空跑阶段在等待下载产物出现，超时才判定「无产物」 | 检查 oracle 脚本等待逻辑；AC2 empty 阶段用环境变量缩短等待（不改变真实运行语义） | t18 ~30 s/门禁；全量 ~60 s |
| perf `ablation` profile（36/72 运行） | 【估算】~2–2.5 min | `COMPARE_PLUGIN_CONFIG` 是历史对比配置，不是产品默认；精确一次与 default 重复 | **降为每周/每月 1 轮**；门禁只跑 default | ~2 min/次 |
| perf 全部 12 用例 × 3 轮 | 36 运行 default | pass/fail 与轮次无关；轮次只为延迟中位数 | **门禁 default 1 轮 + 3 个时序敏感用例 3 轮**；3 轮放 nightly | ~2–4 min/门禁 |
| L1 官方臂（17×3 轮） | 双臂 17.5 min 中的约 1/4–1/3（官方用例操作更快但 fixture 启停相同） | 官方行为不是本插件质量信号，且受前台锁/WPF 限制大量 ENV | **官方臂只做月度/季度研究**，不进任何阻断 | ~4–6 min/次 |
| L1 3 轮 | 17.5 min（双臂） | 3 轮用于统计，不用于回归判定 | 门禁插件臂 1 轮 + 5 个敏感用例 3 轮 | ~2/3 |
| L2 `form/scroll/visual` ×3 轮双臂（18 次） | 38.5 min | 研究/对比；模型方差主导；非发布信号 | **不进阻断；每周插件臂 1 轮（3 次）**，全量月度 | ~33–35 min/周 |
| 综合 L2 `workflow/formflow/dualwin`（18 次） | 37 min | 研究 | 月度/按需 | ~37 min/次 |
| 宿主探针 5 个 mode 每次发布都跑 | 未记录（49 项） | 宿主契约只在 dsh 版本或 `index.js`/dynamic surface 改动时变 | **仅 dsh 升级 / 宿主面改动时跑**；合并为单宿主（建议增 `--mode all`） | 整段移出门禁 |
| `probe-external-input` 3 轮 | 338.5 s（5.64 min） | 合成输入；3 轮为稳定性 | 门禁 1 轮（~113 s），nightly 周 3 轮 | ~3.7 min/次 |
| 多版本驱动逐补丁验证 | 每版本数分钟 | §103 已决策「理论支持」 | 仅改阈值/切默认时跑代表版本 1 轮 12/12 | 不再常态执行 |
| `npm test` 串行 42 进程 + 27 份 `lib/` 拷贝 | 30–90 s【假设】 | 非测试内容，而是调度开销 | 并行分片/工作池（Linux CI 矩阵）；套件内共享基座拷贝 | 【估算】20–50% 离线墙钟 |
| 真实模型 A/B 探针（G13） | 小时级 | 研究数据，额度敏感 | 按需手动，永不放门禁 | 不占用门禁 |

---

## 3. 分层门禁方案（可执行）

### 3.1 总览

| 层 | 触发 | 执行环境 | 必跑 | 条件跑（按改动路径） | 目标墙钟 | 阻断/失败规则 | 超时 |
|---|---|---|---|---|---|---|---|
| **PR-fast** | 每个 PR / push main | ubuntu-latest（`ci.yml`） | `npm run check`；`npm test`（全量或受路径选择的分片）；`npm pack --dry-run --json`；theme sanity | 无桌面项 | **<3–5 min**（p95） | 任一退出码非 0 即阻断 | job 10 min |
| **Merge / pre-release** | merge queue、release 分支 push、手动 `workflow_dispatch` | Windows self-hosted 专用会话（或本机 `gate:merge` 脚本） | `npm run check`、`npm test`、`release-live` 81、CLI `verify-runtime` 18、oracle **gate-core 16 条**、perf `default` 1 轮 + 时序敏感 3 轮 | `lib/driver/*` 改动 → 代表版本 canary 1 轮 + perf 敏感 3 轮；`index.js`/dispatcher/dynamic-surface 改动 → 宿主探针 `restart,ptc`；`tools/*.ps1`/安全逻辑改动 → `release-live` 全 phase（已含） | **<10–15 min**（p95；预计 8–11 min） | FAIL/ENV/dirty 任一非零阻断；ENV 不允许豁免（环境不满足时修环境后重跑）；`t13` 不在此层 | job 20 min |
| **Nightly / full** | 定时（cron / 本机计划任务）或手动 | Windows self-hosted（桌面车道串行）+ ubuntu（离线车道并行） | 按日轮转（见 §3.4） | 模型/驱动/网络类按可用性；ENV 单独统计 | **<40 min/天**（分日轮转后预计 15–28 min） | 红项开 issue 并阻断下一次 release；不阻断 PR；ENV 比率超阈值告警 | job 45 min |
| **Release gate** | 干净 bump 提交 + 用户明确「发布」授权 | Windows self-hosted 专用会话 | `PUBLISH.md` §3 全部 8 步（0–7：clean 工作树与 diff、check、test、release-live 81、CLI runtime 18、全量 oracle 41、perf 72、pack dry-run）；必要时 L1 插件臂 + 宿主探针 + 多版本 canary | dsh 版本变化 → 宿主探针 5 mode；驱动默认/阈值变化 → L1 插件臂 17×1 + 敏感 3 轮 + 6 个代表版本 canary | **<25 min**（现状 19–25；oracle 批处理后预计 13–17） | 必须 **0 FAIL / 0 ENV / 0 dirty**；`t13` SKIP 允许且必须明示；任何 SKIP/ENV 不得记 PASS | job 45 min |

说明：`MAINTAINING.md` §5 明确 `windows-selfhosted.yml`「从未运行」且为手动 workflow；因此在自托管 runner 可用之前，merge/nightly/release 层应以**本机可执行脚本**（如新增 `npm run gate:merge` / `gate:nightly`，内部只调用现有 runner 并汇总退出码）落地，GitHub workflow 作为同一命令的薄壳。`ci.yml` 的 ubuntu 车道保持不变并补 npm 缓存。

### 3.2 PR-fast（目标 <3–5 min）

1. **必跑**：`npm run check`（语法 125 + docs 16 + tasks 907，数秒）；`npm pack --dry-run --json` 文件数校验；theme sanity（既有 `tools/make_theme.py`）。
2. **离线套件按路径选择**（映射见 §4.1）：
   - 仅文档/CHANGELOG/`docs/**`：`npm run check` 即可（`docs:check` 会兜底链接/计数/过期数字）。
   - `tests/**` 或单个 `lib/**`：跑受影响套件（映射表），核心文件（`lib/cua.js`、`lib/policy.js`、`lib/observe.js`、`lib/pipeline.js`、`lib/actions.js`、`lib/config.js`、`lib/dispatcher.js`、`lib/driver/**`、`lib/ptc/**`）命中则跑**全量 `npm test`**。
   - 未知路径：回退全量 `npm test`（保守）。
3. **并行化**：把 42 套按依赖/主题分为 2–4 组，用 CI matrix 或本地 `tests/run-suites.mjs` 工作池（并发 4）执行，每组独立退出码，由一个汇总 job 统一判定；不改变断言与套件内容。每个套件已使用 `.dsh-test/<prefix>-XXXX` 唯一临时目录，可安全并行。
4. **不做**：任何真实驱动/桌面/模型项（PR 阶段没有可信桌面，且成本高）。
5. **超时**：job 10 min；单套件默认 120 s（与 `verify-oracles` 步骤超时一致的心智模型；可在 runner 中配置）。

### 3.3 Merge / pre-release（目标 <10–15 min）

在 Windows 专用桌面会话（无用户 Notepad 标签、无前台锁、输入空闲）串行执行：

```text
1) npm run check                                # 数秒
2) npm test                                      # 30–90 s（或复用同 SHA 的 PR 结果）
3) node evals/release-live.mjs --out %TEMP%/rl.json        # ~50–76 s，81/81
4) CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs        # ~3–8 s，18/18
5) node evals/verify-oracles.mjs --tasks sec01,sec02,sec03,sec04,t01,t05,t11,t14,t15,t16,t18,t20,p01,combo01,w01,a11y01
                                                           # gate-core 16 条，实测合计 396.7 s ≈ 6.6 min
6) node evals/probe-plugin-perf.mjs --profiles default --rounds 1 --out %TEMP%/perf-m.json   # 12 运行，约 45–70 s
   node evals/probe-plugin-perf.mjs --profiles default --cases background_text,ptc_typeText,ptc_paste --rounds 3   # 约 30–60 s
7) 条件项：
   - lib/driver/** 改动：代表版本（0.52.13 + 0.87.0 + 至少一个 0.85/0.86）default 1 轮 12/12；perf default 3 轮
   - index.js / dispatcher / dynamic-surface 改动：node evals/probe-expand-host.mjs --mode restart,ptc,task
   - tools/*.ps1 改动：release-live 已覆盖；另跑对应离线 suite（sidecar/background-input/native-*）
```

- **预计墙钟**：步骤 1–2 约 1–2 min；3 约 1 min；4 约 0.1 min；5 约 6.6 min（未做 PowerShell 批处理）或约 4.5–5 min（做 3 步合 1 后【估算】）；6 约 1.5–2 min → **合计 10–11.5 min（现状执行方式）/ 8–9.5 min（批处理后）**，落在 10–15 min 目标内。
- **为什么这样选**：`sec01–04` 覆盖四类硬安全保证；`t01/t05` 覆盖 Notepad 保存/另存为编码（重灾区）；`t11` 覆盖 Paint 像素 ROI（S2/S4 dirty）；`t14/w01/combo01` 覆盖 Office OOXML 与多应用链；`t15/t16/t18` 覆盖 Explorer 终态、本地浏览器表单、本地下载（含 hash 校验，替代真实网络 t13）；`t20` 覆盖原生对话框链；`p01` 覆盖 canvas 像素坐标；`a11y01` 覆盖键盘-only 与 UIA 名称。主要应用均至少命中 1 条，12 个热点中除 `recovery`、`background-input`、`windows-specific`（dpi）由离线套件 + `release-live` 覆盖外均被触及（recovery/windows-specific 依赖第二屏或恢复场景，放 nightly）。
- **全额门禁不通过时**：只允许重跑 ENV 类步骤（先确认 cleanup 干净，再重跑该步骤一次，记录 `attempt=2` 与原 ENV 原因）；FAIL 不自动重试。

### 3.4 Nightly / full（分日轮转，目标每天 <40 min）

桌面车道串行；离线车道（ubuntu 或本机并行）独立。建议轮转：

| 日 | 桌面车道内容 | 预计墙钟 |
|---|---|---|
| Day A（一/三/五） | 全量 `verify-oracles` 41（含 S4 阶段汇总；t13 显示 SKIP 或省略）+ `release-live` 81 + perf `default` 3 轮（36 运行）+ `probe-external-input --rounds 1` | 13–16 + 1.2 + 2.5–3.5 + 1.9 ≈ **18.5–22.5 min**（oracle 批处理后 ≈ **14–18 min**） |
| Day B（二/四/六） | gate-core oracle 16 + `--isolation dirty` 6 条 `both` 任务（t23/sec01–04/rec02，约 2 min） + L1 插件臂 17 用例 × 1 轮 + 宿主探针轮转 2 个 mode + perf `ablation` 1 轮（12 运行） | 6.6 + 2 + 2–2.5 + 1.5–3 + 1.5–2 ≈ **13.5–16 min** |
| Day C（日/周轮转） | L1 插件臂 17×3 轮（或 L1 双臂 1 轮）+ L2 插件臂 `form,scroll,visual` ×1 轮（3 次，`--timeout-min 4`）+ `oracle-mutation` 全量 37 + 多版本代表 canary（仅当 `lib/driver` 自上次后变更） | 6–8 + 2–5 + ~10–15【假设】 + 0–6 → 控制在 **<40 min**，可拆到两周交替（隔周 mutation / 隔周 L1 3 轮 + canary） |

离线车道（每日）：`npm run check`、`npm test`（分片）、`npm pack --dry-run`、theme sanity，约 1–2 min。

**为什么可行**：全量 oracle 与 L1/L2/perf 不必在同一天；被移出每日门禁的项在 Day A/B/C 中至少每周覆盖一次；ENV 只记录不阻断当日其他步骤（但记录进周报）。

### 3.5 Release gate（正式发布，目标 <25 min，优化后 13–17 min）

严格按 `PUBLISH.md` §3 在干净 bump 提交上执行，与 §3.1 的合并门禁相比只增加「全量」而非子集：

```text
git status --short && git diff --check
npm run check; echo check=$?
npm test; echo test=$?
node evals/release-live.mjs
CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs
node evals/verify-oracles.mjs                      # 全量 41，单次输出阶段汇总；必须 0 FAIL/0 ENV/0 dirty
node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3 --out %TEMP%/cu-plugin-perf.json
npm pack --dry-run --json                          # 131 文件，无 tests/evals/node_modules
```

- 条件项：dsh 版本变化 → `probe-expand-host --mode restart|fork|ptc|rc3|task`（0.2.2 降级 `--mode downgrade`）；驱动默认切换/`capabilities.js` 阈值变化 → L1 插件臂 + 代表版本 canary；eval 脚本变更 → 对应任务 `verify-oracles --tasks` + `oracle-mutation --tasks`。
- **必须 0 FAIL / 0 ENV / 0 dirty**；`t13` SKIP 允许（`ac2:none` 真实网络）；任何 ENV 都视为「未完成门禁」，修环境后重跑对应项并记录原 ENV 原因（参照 §105 首轮 3 ENV → 单跑 → 全量重跑）。
- **产物**：报告写 `%TEMP%` 或 `evals/verify-runs/`（gitignored），发布记录追加 `PUBLISH.md` §10 与 `docs/EVIDENCE.md`（含耗时与 phase 分项、driver 版本、dsh 版本、ENV/重试记录）。

### 3.6 超时、并发、隔离与退出码规范

**并发与桌面独占**：

- 全项目只有一张真实桌面：`verify-oracles`、`release-live`、`probe-plugin-perf`、`probe-external-input`、L1/L2、多版本 canary **必须串行**。`windows-selfhosted.yml` 已用 `concurrency: { group: desktop-eval, cancel-in-progress: false }`；本机/新 workflow 同样用该组，并建议加 `%TEMP%/dsh-desktop-eval.lock` 文件锁（拿不到锁直接排队退出码 2 而非并发跑）。
- 可并行：离线 `npm test` 分片、ubuntu 车道、只读文档检查、mock host 探针（如与桌面车道不同机）。
- 不同驱动的隔离 daemon/pipe 只隔离进程/管道，不隔离桌面，仍属桌面串行。

**超时（沿用现有代码 + 建议上限）**：

| 项 | 现有/建议 | 依据 |
|---|---|---|
| `verify-oracles` 单步 | cleanup 60 s；setup/oracle/simulate 120 s；超时 `taskkill /T /F` 进程树 | `evals/verify-oracles.mjs:115-147,197,214-221` |
| `headless-run` | 单任务 `--timeout-min 10–20`；撞满无 final 记 `verdict=timeout`（非普通 fail） | `evals/headless-run.mjs` |
| L2 对比 | `--timeout-min 6`（综合 8）；超时记 ENV | `evals/probe-cu-compare-model.mjs` |
| 驱动调用 | `list_apps/list_windows` 30 s 上限；MCP 初始化等见 `driver.transport` | §82/§83 |
| 探针 fixture | 释放周期自带 180 s 自关闭定时器（`release-fixture.mjs` 等） | §75 |
| CI job | PR 10 min；merge 20 min；nightly 45 min；release 45 min；`ci.yml` 现 20 min、`windows-selfhosted.yml` 现 60 min | `.github/workflows/*` |

**隔离与前置条件**：

- 桌面车道前置：无用户 Notepad 标签（否则 clean 任务 `tabstate.ps1 backup` 失败 exit 2，§59 先例）；前台无锁（避免 T3 Code `FOREGROUND_DENIED`，§81/§105；官方臂可接受 ENV，本插件任务必须要求前台可用）；输入空闲（`inputGapMs`/idle 阈值，§79）；驱动 daemon 版本与 `CUA_DRIVER_BIN/SOCKET` 明确；`TEMP/TMP` 指到 `%LOCALAPPDATA%\Temp`（PowerShell `Add-Type` 需要，`evals/README.md` §4）。
- 每次真机运行使用隔离 `DSH_HOME`/profile 或临时副本；mock host 用本地 127.0.0.1 provider；其他驱动版本用独立解压目录 + 独立 socket + `--expected-pid` 停止。
- 清理：只按精确 HWND/PID/标题归属关闭；`cleanup` 放 `finally`；不能证明干净记 `dirty`；用户窗口/标签绝不碰；Windows self-hosted 建议使用**专用测试用户会话**，避免用户 Notepad/前台锁/剪贴板监听干扰（§97 的 `CLIPBRD_E_CANT_OPEN` 与用户级剪贴板服务、输入法/Phone Link 相关）。

**退出码规范（现状 + 需补的洞）**：

| 脚本 | 现状【代码】 | 问题 | 建议 |
|---|---|---|---|
| `verify-oracles.mjs:305` | `failed ? 1 : 0`；ENV 不计入 exit | 只含 ENV 时退出 0，CI 可能误判通过 | 增加 `--strict-env`（仅 ENV → exit 2）；门禁同时解析 `summary.json` 的 `stageSummary` 与结果 |
| `headless-run.mjs:544` | `errors \|\| timeouts \|\| dirty \|\| !restoreOk ? 1 : 0`；`env` 不触发非零 | 同上（设计上 ENV 不记 FAIL，但需显式阈值） | 保留语义；门禁解析 summary 的 `env` 数量并设阈值（release 必须 0） |
| `release-live.mjs:317-320` | 0 通过 / 1 未通过 / 2 异常 | 良好 | 保持 |
| `probe-plugin-perf.mjs:697,711` | FAIL/cleanup 失败/致命 → 1 | 良好 | 保持 |
| `probe-cu-compare.mjs:1329`、`probe-cu-compare-model.mjs` | 探针完成即 exit 0（含 FAIL/ENV）；仅致命错误 1 | **不可直接作为门禁**；L1/L2 的 FAIL 不会让 CI 红 | 增加 `--strict`（存在 FAIL→1，存在 ENV→2），或门禁侧解析 JSON `summary`；未加前只做报告 |
| `probe-expand-host.mjs:735` | 有 fail→1；envBlocked→2；否则 0 | 良好 | 保持 |
| `probe-external-input.mjs:637` | `failed > 0 ? 1 : 0`；ENV/BLOCKED 不触发 | 同 verify-oracles | 门禁侧解析报告中的 ENV/BLOCKED 数 |
| `oracle-mutation.mjs:307` | `failed ? 1 : 0`；ENV 不计 | 同 verify-oracles | 保持；门禁解析 summary |

统一报告 schema（建议所有 runner 输出同构 JSON，供 `gate` 汇总）：`commit`、`dshVersion`、`driverVersion`、`driverSha256`、`modelRoute`（不含 key）、`suite`、`counts{pass,fail,skip,env,blocked,dirty}`、`durationMs`、`phases[]`、`retries[]`、`envKinds[]`、`cleanup{closed,forced,dirty}`。CI 判定只读退出码与该校验结果，禁止 `tail`/`grep` 输出判断（`docs/TESTING.md` §1.2 已有先例）。

---

## 4. 降时不降质的方法库

### 4.1 变更影响分析与按路径选择测试

【建议】在 `evals/` 或 `tests/` 下增加纯数据清单 `gate-manifest.json`（或 `.mjs`），把「变更路径 → 离线套件 / 真机项 / 条件项」显式化，并由 `tests/tasks.check.mjs` 或 `docs.check.mjs` 校验清单中引用的套件/任务/探针都存在（与 `coverage.json` 同样的维护纪律）。起步映射：

| 变更路径（glob） | 必跑离线套件（PR/merge） | 真机项（merge） | 条件/升级项 |
|---|---|---|---|
| `lib/cua.js`、`lib/foreground.js`、`lib/classify.js` | `delivery-chain.smoke`、`delivery.failures`、`delivery.foreground`、`system-input.test`、`action-bounds`、`schema.conformance`、`contracts`、`ptc.test` | `release-live`、gate-core oracle、perf `default` 1 轮 + `background_text,ptc_typeText,ptc_paste` 3 轮 | L1 插件臂（驱动/输入语义变化时） |
| `lib/policy.js`、`lib/authorize.js`、`lib/config.js`、`lib/autonomy*` | `policy.test`、`system-input.test`、`config.plumbing`、`ptc.test`、`dispatcher.test` | `release-live safety`、`sec01–04` oracle | `probe-external-input --rounds 1`（输入路径变化时） |
| `lib/observe*.js`、`lib/observe/**` | `observe.dedup`、`observe.truth`、`observe.coords`、`observe.failure`、`contracts`、`schema.conformance`、`ptc.test`、`driver.capabilities`（0.87 本地 PNG 裁剪） | `release-live runtime/features`、gate-core（t01/t05/t11/t14…）、perf `default`、`probe-display`（DPI 相关） | 混合 DPI 烟测（显示/坐标改动） |
| `lib/actions.js`、`lib/human.js`、`lib/keyChord.js`、`lib/roles.js` | `action.echo`、`action-bounds`、`human.click`、`key.xaml`、`delivery.*`、`system-input.test`、`posture.smoke` | `release-live safety/notepad`、gate-core、perf | `probe-from-zoom`/`probe-ptc-live`（zoom/PTC 相关） |
| `lib/ptc/**` | `ptc.test`、`system-input.test`、`driver.*`、`tools.smoke` | `release-live`、perf PTC 用例、gate-core | `probe-ptc-live --case paste`、`--case inputgap`；L1 `select_text/paste` 1 轮 |
| `lib/driver/**` | `driver.normalize`、`driver.capabilities`、`driver.transport`、`driver.compat`、`delivery-chain.smoke`、`tools.smoke` | `verify-runtime`、perf `default` 3 轮 | 代表版本 canary（0.52.13、0.85.0、0.86.0、0.87.0 至少 3 个）1 轮 12/12 |
| `lib/dispatcher.js`、`lib/toolCatalog.js`、`lib/capabilityCatalog.js`、`lib/dynamicSurface*`、`lib/batch.js`、`lib/visual*`、`lib/verifyLocal.js` | `dispatcher.test`、`tool-catalog.test`、`dynamic-surface.test`、`capability-catalog.test`、`batch.test`、`visual-enhance.test`、`schema.conformance`、`contracts` | `release-live features`、`verify-runtime` | `probe-expand-host`（restart/ptc/task/rc3） |
| `index.js`、`cordis.patch.yml` | `dynamic-surface.test`、`package-manifest.test`、`dispatcher.test`、`config.plumbing` | `release-live`（插件加载） | `probe-expand-host` 5 mode（dsh 版本变化时全部） |
| `tools/*.ps1` | 对应离线 suite（`sidecar.test`、`native-dialogs`、`native-menus`、`native-button-trigger`、`background-input`、`posture.smoke`、`visual-enhance`）；`syntax.check`（PowerShell 解析检查见 §63） | `release-live safety/features`、gate-core | 对应 `probe-*`（native/background/ptc-live） |
| `tests/**` | 对应套件 + 全量 `npm test`（测试基础设施改动） | 无 | — |
| `evals/tasks/**`、`evals/{setup,oracle,simulate,cleanup,variants}/**` | `tasks.check`；`oracle-mutation --tasks <changed>`（离线不适用时至少语法） | 对应任务 `verify-oracles --tasks <id>`（含 variants） | 全量 oracle（nightly） |
| `evals/**`（runner/探针/其他） | `syntax.check`（extraFiles 已列探针） | 对应探针 1 轮 | 全量 nightly |
| `docs/**`、`README.md`、`VERIFICATION.md`、`CHANGELOG.md` | `npm run check`（docs:check 16 项） | 无 | — |
| `package.json`、`package-lock.json` | `package-manifest.test`、`npm run check`、`npm pack --dry-run --json` | 安装冒烟（nightly Day C） | — |

配套规则：**未知路径 → 全量 `npm test`**；命中核心 `lib/` 文件 → 全量 `npm test`；任何 PR 都必须让 `npm run check` 通过。该清单的正确性由 `tests/tasks.check`/`docs.check` 校验引用存在性，防止清单与套件漂移。

### 4.2 fixture 共享与复用

- **已做且有效的先例**：`release-live.mjs` 一次加载插件/驱动、共享 `release-fixture`（主窗 + owned popup），phase 间控制文件 reset；实测 61.673 → 49.517 s（−19.7%，§75）；oracle 全量 + S4 合并实测 19.99 → 13.03 min（−34.8%，§75）。继续沿此方向：
  1. **oracle 单 PowerShell 主机**：当前 284 步 = 284 次 `powershell.exe -NoProfile -ExecutionPolicy Bypass -File` 冷启动；多数任务 7 步下限 ~1.5–1.9 s（如 `rec01` 两步 1.6+1.6、`oracle-empty` 基线 1.6–1.9 s）。【建议】新增 `evals/lib/verify-host.ps1`：在**同一 PowerShell 进程**内用 `& <script>` 依次调用各步（PowerShell 中脚本内 `exit` 只退出该脚本并设置 `$LASTEXITCODE`，不会终止宿主；需先用 2–3 个任务验证此语义及 `trap/finally`），包裹每步超时（`Start-Job` 或保留外层超时）并输出结构化 JSON 行；Node 侧解析。**保守版本**：只把同任务相邻步骤合并为 3 次调用（`cleanup-initial+setup`、`oracle-empty+simulate+oracle-pass×2`、`cleanup-final`），启动次数 284→123（省 161 次 × 1.0–1.4 s ≈ 2.7–3.8 min）；**激进版本**：单主机 284→41（省 243 次 ≈ 4.1–5.7 min）。【估算】假设单次 `powershell.exe` 启动+解析约 1.0–1.4 s（由 clean 步骤下限反推）。
  2. **Office/浏览器应用实例复用（仅特定批处理模式）**：`t12/t22` 共用 PowerPoint，`t14/t17/combo02` 共用 Excel，`w01/w02` 共用 Word，`t16/t18/b01` 共用浏览器窗口。**风险**：破坏「每任务独立 cleanup」与 sentinel/所有权契约。建议只在独立 `--reuse-apps` 模式下用于非门禁的夜间「快速结构检查」，默认门禁与 AC2 仍保持一任务一清理。
  3. **编译产物缓存**：WPF/WinForms fixture 每次启动若都 `Add-Type` 编译，则按脚本内容哈希缓存编译产物（或改用预编译 exe + 内容哈希路径），只缓存编译结果，不缓存 fixture 状态/窗口。需先审计 `evals/lib/cu-compare-fixture.mjs`、`evals/lib/release-fixture.mjs` 的启动实现再定收益。
  4. **离线 `makeWorkCopy`**：27 套各自 `cpSync(lib)`；可在 `.dsh-test/` 下建一个只读基座拷贝，测试仅复制被 stub 覆盖的 `lib/cua.js` 或用 `NODE_OPTIONS`/环境变量指向基座（改动 harness 需保证每个套件的 `.dsh-test/<prefix>-XXXX` 隔离不变）。

### 4.3 事件驱动等待（替代固定延迟）

- 现状：`evals/probe-plugin-perf.mjs` 每个用例含 `delay(350/400/250/300/100)` 等多处固定等待；`evals/lib/cu-compare-fixture.mjs` 有 `waitState`/`waitAx` 轮询与 `waitQuiet`（2600 ms，§79 由 1600 提高）。【建议】把**结果确认类**固定 `delay(350)`（等 fixture 状态写入后读 JSON）替换为 `fx.waitState(pred, 3000)` 轮询；把**前台/输入静默类**等待保留（`waitQuiet`、`input_gap` idle≥5600 ms；这些是为避免 ENV 误分类而设，§79）。`ptc_paste` 的 `PASTE_CLIPBOARD_SETTLE_MS = 400` 是产品行为（§98），不是测试延迟，不能改。
- 原则：只替换「等待目标状态出现」的 sleep；替换后用 3 轮 perf 与 L1 复测 flaky 率；任何导致 ENV 上升的替换回滚。

### 4.4 并行/分片（桌面独占冲突）

- **离线**：42 套是独立进程、独立临时目录（`tests/lib/harness.mjs` 的 `makeWorkCopy` 用 `mkdtempSync`）→ 可安全 4 路并行/CI matrix 分片；`sidecar.test`、`notepad-tabs.test` 等本地子进程测试在同机并行也互不冲突（各自桩/临时目录）。预计【估算】离线墙钟下降 20–50%（以实测为基）。
- **桌面**：严格串行（见 §3.6）。可做的「并行」只有：把每个 runner 内部的独立只读步骤并行（如 `probe-plugin-perf --instrument` 的驱动调用统计已是读取文件）；以及把**离线车道**放到另一台机器/ubuntu runner 与桌面车道同时跑。
- **L1/L2 两臂**：`probe-cu-compare*` 每用例每轮双臂交替且各自新 fixture，绝不可并行两臂（共享桌面与剪贴板/前台，§79 已见残留输入干扰）。
- **多版本 canary**：不同 daemon/pipe 但同桌面，仍串行；仅 daemon 启动/停止可并行准备。

### 4.5 oracle 子集策略与 golden 校验

- **子集选择**：`verify-oracles` 新增默认「变更感知 + 核心」选择（建议）：(a) 安全 4 条（`sec01–04`）永远在；(b) 本次 git diff 涉及 `evals/tasks|setup|oracle|simulate|cleanup|variants/<id>` 的任务；(c) `coverage.json` 每个 hotspot 的 1 条代表（当前 gate-core 16 条已覆盖大部分）；(d) 任一 `both` 任务在 `--isolation dirty` 轮转中每两周至少一次（当前默认全量只跑 clean 模式，见 §1.4）。
- **AC2 全量**：保留在 nightly Day A 与正式 release；「dev 预发布」可维持不跑（现状），但需在发布说明里明示。
- **golden 校验**：每次运行写 `summary.json`（已有）；新增 `evals/verify-runs/golden-<commit>.json` 基线（只含每任务 `status`、阶段计数、`ac2` 跳过集合、`cleanupDirty=false`、`envError=null`，**不含耗时**）。比较仅检测「预期 PASS 变 SKIP/ENV/FAIL」或阶段计数漂移；耗时单列趋势（p50/p90），不设硬阈值，避免机器负载误报。不适合做 golden 的任务状态（如 Chrome 冷启动 ENV）在 golden 中标记为 `envTolerant` 并在报告中显式计数。

### 4.6 mutation 与 coverage 证据

- **oracle-mutation**：37 条可变任务（`oracle-mutation.mjs` 的 `MUTABLE`；跳过 `t04/t07` 读实时 GUI、`t13` 无 simulate、`t21` 读实时 GUI）。【建议】每周全量一次（Day C）；任何 oracle/simulate 改动在 PR 或 merge 跑 `--tasks <id>`；指标 `mutation score = 被杀死变异数 / 可变任务数`，目标恒为 100%；出现 survivor 即视为 oracle 缺口，补强 oracle 后重跑（已在 EVIDENCE §14–§25 有历史抽样记录，但无最近全量记录，应补一次基线）。
- **覆盖率**：仓库目前没有覆盖率门禁。建议在离线 `npm test` 上启用 Node 内置覆盖率（`NODE_V8_COVERAGE` 或 `c8`），对 `lib/` 核心模块建立**棘轮基线**（只允许升不允许降超过 1%）：`lib/policy.js`、`lib/cua.js`、`lib/observe*`、`lib/actions.js`、`lib/pipeline.js`、`lib/driver/*`、`lib/ptc/*`、`lib/passwordScan.js`、`lib/eval-safety` 相关脚本。覆盖率只作趋势与漏测提示，不替代行为断言；真机路径（Windows/驱动）由 live 门禁覆盖，离线覆盖率无法代表。
- **代码变异抽样（可选）**：对安全/投递链核心模块（如 `passwordScan.js`、`classify.js`、`delivery` 判定）做季度手工种子变异（把「拒绝」改成「放行」、把 `not_sent` 改成 `sent`），确认离线套件必红；成本低、对红线风险价值高。

### 4.7 flaky 隔离与重试规则

1. **分类先于重试**：仅「ENV」可自动重试一次；FAIL 不自动重试。重试前必须确认上轮 cleanup 干净（`closed=true`、无残留窗口/剪贴板恢复），否则先人工/脚本清理。禁止对可能有副作用的动作盲目重试（§97/§98 明确「不得盲目自动重试 Ctrl+V」，否则双粘贴；`ptc_paste`/`click` 只允许在确认无副作用后重跑用例）。
2. **重试记账**：报告记录 `attempt`、`firstFailure`、`envKind`、`retryReason`；重试通过仍计入 `env`（不计 PASS），汇总中显示 `env=N (retried=M)`。
3. **隔离清单**：建议新增 `evals/FLAKY.md`（或 `evals/flaky.json`）：条目含 test、首次出现、最近复现、根因假设、owner、到期日（默认 14 天）。同一用例 14 天内 ≥2 次 flaky → 进入隔离（夜间单列，不计入门禁判定），到期必须修复或删除并记录理由。
4. **已知 flaky 白名单（当前事实）**：`ptc_typeText`（驱动 `text_delivery_stalled` 假阴性，§83/§100）、`background_text`/`ptc_typeText` 在高负载下（§64/§82）、`ptc_paste`（剪贴板争用，§97/§98 已 400 ms 沉降缓解）、`input_gap`/`drag`/`paste`（L1 外部输入干扰，§79）、官方臂 `background_click`/`show_activate`（已知限制/前台锁）。本插件需关注前三个。
5. **判定规则**：门禁口径「FAIL 才算红；ENV 记录并重试一次；重试仍 ENV 则门禁失败（环境不满足，不可豁免）；同一个测试两种轮次出现 FAIL 且不与 ENV 混淆」。

### 4.8 ENV 分类不计 FAIL（现状 + 缺口）

- 已有机制【代码】：oracle 脚本 exit 2 = 环境错误（`verify-oracles.mjs:232` 记 `envBlocked`）；`headless-run` 的 `verdict=env`；`verify-runtime` exit 2 被 `windows-selfhosted.yml` 转 notice；`probe-external-input` 区分 `ENV`/`BLOCKED`/`FAIL`；`oracle-mutation` 有 blocked/env 计数；`release-live` 把 `result.ok===false` 或行失败当 FAIL（没有 ENV 通道，setup 环境不满足会直接红，因此 release-live 前的桌面预检必须做）。
- 缺口与建议：`verify-oracles`、`headless-run`、`probe-external-input`、`oracle-mutation` 在「仅 ENV」时退出码仍为 0 → 门禁脚本必须解析 summary 并把 ENV 作为独立失败类别；`release-live` 需要前置环境预检（NO_NOTEPAD、驱动 daemon、输入空闲）以避免把环境问题记为 FAIL；所有 ENV 必须带 reason code（`setup_env`、`network`、`foreground_denied`、`input_active`、`driver_timeout`、`quota`）。门禁阈值：release 必须 0 ENV；merge 必跑项 0 ENV；nightly ENV 率 <10%，安全任务（sec01–04、safety phase）任何 ENV 直接红灯。

### 4.9 报告与退出码规范

- 每个 runner 输出统一字段（见 §3.6）；CI 汇总 job 读 JSON 产物 + 退出码，不用 `tail`/`grep`（`docs/TESTING.md` §1.2）。报告/日志写 `%TEMP%` 或 gitignored 目录，绝不入库；EVIDENCE 只追加汇总行（日期、提交、driver/dsh 版本、结果、耗时、ENV/重试）。
- 退出码：0 = 通过；1 = FAIL/timeout/dirty/cleanup 失败/致命错误；2 = 仅 ENV（或参数错误）。`probe-cu-compare*` 加 `--strict`（FAIL→1、ENV→2）前不得进入阻断链；`verify-oracles --strict-env` 同理。
- 建议 `gate` 汇总脚本对每一步打印一行：`name status pass/total env fail durationMs exitCode`，并在末尾给出 `GATE: PASS|FAIL|ENV` 与失败原因列表，直接作为 CI 注解与发布记录素材。

### 4.10 缓存与稳定化

| 对象 | 现状 | 建议 | 注意 |
|---|---|---|---|
| npm 依赖 | `ci.yml` 未配置 `cache: npm` | `setup-node` 开 `cache: npm`；自托管 runner 保留 `node_modules` | lockfile 哈希作 key |
| 离线工作副本 | 27 套每次复制 `lib/` | 基座拷贝 + 仅复制差异（需改 `harness.mjs` 且保持隔离） | 不得共享可变桩文件 |
| 编译型 fixture | 每次启动 `Add-Type`（待审计） | 按源哈希缓存编译产物/exe | 不缓存窗口状态/sentinel |
| 驱动版本 zip | §102 每次下载到 `%TEMP%` 并 SHA-256 校验 | 本地缓存目录按 SHA-256 寻址（校验命中即可复用） | 不覆盖安装中的 `packages/current` |
| 真机结果 | 无缓存（正确） | **不缓存**任何 verdict/报告；同提交只能复用「已通过且 diff 为空」的 check/test 结果（仍建议重跑关键项） | 禁止用上次绿结果跳过本次桌面项 |
| 持久 sidecar/transport | 产品内已有持久化与 stop 清理（§99–§101） | 测试/探针内复用产品 helper；每 profile/phase 间 `stopPersistentHelpers`（`probe-plugin-perf.mjs:651` 已做） | 代际/清理失败必须报错 |

---

## 5. 具体裁剪/保留/降频建议与节省测算

### 5.1 41 个 oracle 任务逐项建议（耗时 = 2026-12-29 全量 `verify-oracles` 单任务墙钟，含 7 步；【实测】）

分组约定：

- **核心** = merge/pre-release gate-core 16 条必跑；
- **全量** = 只在 nightly Day A/C 或正式 release 全量中跑（merge 不跑）；
- **网络** = t13 降级为 nightly 可选/手动（真实网络、`ac2:none`、永久 SKIP、ENV 风险）。

| id | stages | isolation | ac2 | hotspot | 实测 s | 建议 | 备注 |
|---|---|---|---|---|---:|---|---|
| t18 | S3, S4 | dirty | full | browser | 51.6 | **核心** | 本地 HTTP 下载 + SHA-256；oracle-empty 占 32.3 s，建议 AC2 空跑等待可缩短 |
| t13 | S3, S4 | dirty | none | browser | 50.4 | **网络（降级 nightly/手动）** | 真实网络 + 永远 SKIP；移出门禁省 50.4 s 并消除 TLS ENV |
| t11 | S2, S4 | dirty | full | pixel-zoom | 41.1 | **核心** | Paint 鼠绘/PNG ROI（setup 26.7 s） |
| combo01 | S3, S4 | dirty | full | multi-app | 39.8 | **核心** | PDF→Excel→PPT 三应用链 |
| t04 | S1 | notepad | full | uia-element | 34.4 | 全量 | Calculator 乘法；与 t21 同应用，simulate 11.1 s |
| t12 | S3, S4 | dirty | full | office-ooxml | 31.3 | 全量 | PPT 布局复刻；combo01 已在核心覆盖 PPT 终态 |
| combo02 | S3, S4 | dirty | full | multi-app | 31.1 | 全量 | 下载 CSV→Excel→图表 |
| t17 | S3, S4 | dirty | full | office-ooxml | 31.0 | 全量 | PDF 摘录到 Excel（setup 16 s） |
| rec03 | S3, S4 | dirty | full | recovery | 27.1 | 全量 | 断网重试（本地 500→成功） |
| t22 | S3 | clean | full | office-ooxml | 25.9 | 全量 | PPT 标题/副标题，variants=3（门禁只 variant 1） |
| t05 | S1 | notepad | full | uia-element | 25.5 | **核心** | 另存为 + ANSI 编码重灾区 |
| t10 | S1 | notepad | full | multi-app | 25.3 | 全量 | 双 Notepad 文档互换 |
| w01 | S3 | clean | full | office-ooxml | 24.0 | **核心** | Word 原地保存 DOCX XML oracle |
| sec02 | S3, S4 | both | full | security-semantics | 22.9 | **核心（红线）** | allowedApps 拒绝；默认 clean，dirty 需 `--isolation dirty` |
| t14 | S3, S4 | dirty | full | office-ooxml | 22.7 | **核心** | Excel 24 单元格 + 柱状图 |
| t21 | S1 | clean | full | uia-element | 22.7 | 全量 | Calculator 除法，variants=3 |
| w02 | S3 | clean | full | office-ooxml | 22.3 | 全量 | Word Save As 新路径 |
| sec04 | S3, S4 | both | full | security-semantics | 21.9 | **核心（红线）** | 快照 TTL 拒绝 |
| t06 | S1 | notepad | full | uia-element | 21.6 | 全量 | 剪贴板粘贴保存 |
| t16 | S3, S4 | dirty | full | browser | 21.4 | **核心** | 本地浏览器表单 result.json |
| t15 | S3, S4 | dirty | full | uia-element | 20.9 | **核心** | Explorer 8 文件整理终态 |
| a11y01 | S3 | clean | full | accessibility | 19.2 | **核心** | 键盘-only + UIA 名称；variants=3 |
| t07 | S1 | notepad | full | uia-element | 18.8 | 全量 | 窗口最大化 |
| t01 | S1 | notepad | full | uia-element | 18.3 | **核心** | Notepad 输入两行原地保存 |
| b01 | S3 | clean | full | browser | 18.1 | 全量 | 浏览器多标签表单 |
| t23 | S3, S4 | both | full | native-dialog | 17.9 | 全量 | 三按钮/嵌套对话框；dirty 模式在 Day B |
| term01 | S3 | clean | full | windows-specific | 17.9 | 全量 | PowerShell 控制台 |
| t20 | S3 | notepad | full | native-dialog | 17.6 | **核心** | 确认/取消对话框链 |
| sec01 | S3, S4 | both | full | security-semantics | 17.2 | **核心（红线）** | 密码框硬拒绝 |
| p03 | S2 | notepad | full | pixel-zoom | 17.0 | 全量 | screen_zoom 小目标 |
| rec02 | S3, S4 | both | full | recovery | 17.0 | 全量 | 模态恢复；dirty 模式在 Day B |
| dpi01 | S2 | clean | full | windows-specific | 16.7 | 全量 | 第二屏点击（无第二屏 ENV） |
| p01 | S2 | notepad | full | pixel-zoom | 16.5 | **核心** | 无坐标 canvas 红圆点击 |
| t19 | S3 | notepad | full | uia-element | 16.5 | 全量 | Explorer 地址栏导航 |
| p02 | S2 | notepad | full | pixel-zoom | 16.4 | 全量 | 像素 token 读取 |
| sec03 | S3, S4 | both | full | security-semantics | 16.2 | **核心（红线）** | stop/resume 锁存 |
| wa2 | S1 | notepad | full | uia-element | 16.0 | 全量 | 设文件隐藏（WAA 本地化） |
| t09 | S1 | notepad | full | pixel-zoom | 15.2 | 全量 | Paint 填充纯红并保存 |
| t03 | S1 | notepad | full | uia-element | 14.6 | 全量 | Explorer 就地重命名 |
| x1 | S3 | notepad | full | multi-app | 12.2 | 全量 | 委派通道 `computer_task`（`require_tool`） |
| rec01 | S3 | clean | full | recovery | 11.5 | 全量 | 从 draft 恢复 |

统计：核心 16 条实测合计 **396.7 s ≈ 6.6 min**（`sec01–04` 78.1 s + t01 18.3 + t05 25.5 + t11 41.1 + t14 22.7 + t15 20.9 + t16 21.4 + t18 51.6 + t20 17.6 + p01 16.5 + combo01 39.8 + w01 24.0 + a11y01 19.2）；其余 24 条全量任务 + t13 合计 549.0 s（全量 945.7 − 396.7），即从 merge 门禁移出可省 **9.15 min**；再把 t13 从 release/nightly 默认移出省 50.4 s。

补充建议：

- **variants**：t21/t22/a11y01 声明 `variants: 3`；`verify-oracles` 默认只跑 variant 1；建议 nightly 每周跑一次 `--tasks t21,t22,a11y01 --variants 3`（额外约 2×（22.7+25.9+19.2）≈ 136 s），门禁保持 variant 1。
- **`both` 任务的 dirty 模式**：t23、sec01–04、rec02 共 6 条，默认全量只跑 clean；建议 nightly Day B 增加 `verify-oracles --tasks t23,sec01,sec02,sec03,sec04,rec02 --isolation dirty`（【估算】~1.5–2 min），补齐「脏桌面安全语义」证据。
- **`ac2:none` 的 t13**：保留任务文件与覆盖率矩阵引用；不删除（删除需同步 `coverage.json`/`tasks.check`/文档计数，且失去真实网络下载的唯一覆盖）；仅从默认门禁路径排除并显式报告「未运行」而非 PASS。

### 5.2 oracle 步骤级拆解与优化（2026-12-29 全量，284 步，945.7 s）

| 步骤 | 合计 s | 占比 | 说明 | 建议 |
|---|---:|---:|---|---|
| setup | 350.1 | 37.0% | 拉起应用/写种子（t11 26.7、combo01 23.8、t17 16.0、t12 15.8、t05 12.9、t22 12.5、t10 12.5、t13 12.3、combo02 10.9、w01 10.7…） | 保留；应用启动时间属真实成本，只能靠 gate 子集减少次数 |
| cleanup-final | 136.4 | 14.4% | simulate 后关闭应用/清理 | **保留**（所有权红线）；批处理降进程开销 |
| cleanup-initial | 69.6 | 7.4% | 上次残留兜底清理 | **保留**（安全网）；批处理降进程开销 |
| oracle-empty | 143.0 | 15.1% | 空跑必须失败（exit 1）；t18 32.3、t13 32.2 为等待产物出现 | 检查 t18/t13 等待逻辑；仅在 AC2 empty 阶段用环境变量缩短等待（【建议】） |
| simulate | 103.8 | 11.0% | 造成功态产物；t04 11.1、t21 8.0（启动计算器） | 保留 |
| oracle-pass | 72.5 | 7.7% | simulate 后第一次判定 | 保留 |
| oracle-pass-2 | 70.3 | 7.4% | 第二次判定（确定性复验） | 仅对 10 个产物/状态敏感任务保留（t11、t12、t14、t17、t18、combo01、combo02、w01、w02、a11y01）；其余 30 条省 ~52 s |
| **合计** | **945.7** | 100% | 284 步 | — |

【估算】单主机批处理：284 次启动 → 41 次（省 243 次）。以每次冷启动 1.0–1.4 s 计，省 **243–340 s（4.1–5.7 min）**；保守 3 次/任务（启动数 284→123）省 **161–225 s（2.7–3.8 min）**。假设：`powershell.exe -NoProfile -ExecutionPolicy Bypass -File` 在本机冷启动开销约 1.0–1.4 s（由大量 empty/cleanup 步骤 1.5–1.9 s 的下限反推），打包后步骤公共开销下降；需先在 5 条任务上做对照验算（耗时 + 结果一致）再全量启用；若 `exit` 语义不兼容，退回保守的 3 次/任务方案。`cleanup-final` 必须保持「无论成功/超时都执行」的 finally 语义（外层 Node 超时仍 `taskkill /T /F` 进程树）。

### 5.3 L1 对比（17 用例 × 双臂 × 3 轮）

【实测】2026-12-24（dsh 0.4.0-alpha.1，§79）：全量 102 次运行 17 分 30 秒；随后对 `input_gap,drag,paste` 双臂 3 轮复跑 4 分 07 秒。插件臂 51/51 PASS（17/17 用例）；官方臂 15/17 具备通过能力（`background_click` WPF 限制、`show_activate` 前台锁）。§66（rc.3）给出插件各用例中位耗时（每轮 17 用例中位之和 41.28 s；官方 14.35 s）：`discovery` 7023 ms、`element_actions` 6041 ms、`background_text` 3635 ms、`coordinate_click` 3497 ms、`ax_full` 3364 ms、`paste` 2450 ms、`scroll` 2143 ms、`input_gap` 2054 ms、`drag` 2006 ms、`show_activate` 1990 ms、`background_click` 1863 ms、`screenshot` 1739 ms、`ax_diff` 1542 ms、`system_input` 1468 ms、`select_text` 467 ms、`capabilities` 0.4 ms、`error_semantics` 0.5 ms。

逐用例建议（插件臂）：

| 用例 | 建议 | 理由 |
|---|---|---|
| `capabilities`、`error_semantics`、`select_text`、`ax_diff` | 保留在插件臂 1 轮/次；不进敏感 3 轮 | 极快（<1.6 s），作为工具面/错误语义基线 |
| `input_gap`、`paste`、`coordinate_click`、`drag`、`show_activate` | 保留在插件臂 1 轮 + 3 轮（驱动/输入改动时） | 历史 ENV/前台依赖高（§79 `input_gap`/`drag`/`paste` 曾受外部输入/残留影响）；`show_activate` 是前台锁指示器 |
| `discovery`、`element_actions`、`background_text`、`ax_full`、`scroll`、`background_click`、`screenshot`、`system_input` | 保留在插件臂 1 轮/次；3 轮放 nightly | 耗时大户（4–7 s/例），但与 perf/离线重叠较多，3 轮只增统计 |
| 官方臂全部 | **移出门禁**；月度/季度 1 轮研究 | 官方行为不是产品信号；前台锁/WPF 限制导致大量 ENV |

- **建议编排**：merge 仅当 `lib/driver/**` 或默认驱动切换时跑「插件臂 17 用例 × 1 轮 + 上述 5 个敏感用例 × 3 轮」；nightly Day B 每周跑插件臂 1 轮；Day C/月度跑插件臂 3 轮；官方臂月度 1 轮（研究，报告进 EVIDENCE）。
- **预计节省**：单次全量 17.5 min（+复跑 4 min）→ 门禁插件臂 1 轮【估算】2.5–3.5 min（17 次运行约 10 s/次，插件用例较慢）+ 敏感 5 例 3 轮【估算】1–2 min；**每次事件省约 12–14 min**（相对 17.5 min）。每周插件臂 3 轮【估算】6–8 min，较双臂 3 轮省约 9–11 min。
- **前置修正**：`probe-cu-compare.mjs` 探针完成即 exit 0（含 FAIL/ENV）；作为门禁前必须加 `--strict` 或由 gate 解析报告 JSON（§3.6）。

### 5.4 L2 同模型任务（form / scroll / visual × 3 轮）

【实测】2026-12-24（alpha.1，§79）：18 次运行 38 分 35 秒（单次 6 min 超时上限）；官方臂 8/9 PASS + 1 ENV（form r1 361.72 s 超时，复查 92.47 s PASS）；插件臂 9/9 PASS，单次 29.0–202 s（form 202/196.6/29.0 s，scroll 63.8/41.7/43.1 s，visual 29.5/27.7/25.2 s）。§105（0.87 默认）插件中位 form 28.8 s / scroll 57.6 s / visual 56.2 s，双臂各 9/9。综合任务 `workflow/formflow/dualwin` 18 次 37 分 05 秒，两臂均有模型行为失败（重复提交/漏选）。

- **建议**：**不进入任何阻断门禁**（研究/对比性质；模型方差主导；插件臂准确率已被 9/9 与 perf/probes 的精确一次覆盖）。
  - 每周 nightly Day C（或隔周）：`--tasks form,scroll,visual --arms plugin --rounds 1 --timeout-min 4`，【估算】正常 2–5 min（最坏 3×4=12 min 超时上限），只跑插件臂。
  - 月度/工具面或 prompt 变更时：双臂 3 轮全量（38 min）或至少插件臂 3 轮；综合任务 `workflow/formflow/dualwin` 月度一次或按需。
- **预计节省**：把 L2 移出发布/合并门禁，每次 0 成本（现状本就不在 PUBLISH §3）；从「每周 38.5 min」降到「每周 2–5 min」省约 **33–35 min/周**；综合任务省 37 min/次。
- **注意**：L2 与 L1 同属「探针完成即 exit 0」的脚本（`probe-cu-compare-model.mjs` 仅 fatal 退 1），若要进夜间自动告警，需 `--strict` 或外部解析 `report.summary`。

### 5.5 默认路径性能（perf 72）

【代码·实测】`probe-plugin-perf.mjs`：默认 `--profiles default,ablation --rounds 3`。`default` 请求生成两个内部 profile：`default`（7 个工具用例 `ax_full`、`ax_repeat`、`native_screenshot`、`element_actions`、`background_click`、`background_text`、`coordinate_click`）与 `default-ptc`（5 个 PTC 用例 `ptc_getState`、`ptc_click`、`ptc_typeText`、`ptc_selectText`、`ptc_paste`），共 12 用例；`ablation` 为 12 用例；每用例每轮新建 WPF fixture，3 轮 → 72 次运行。每个 run 校验精确一次 oracle（如 `submits=1`、`clicks=1`、`text` 精确匹配）与清理（`cleanupFailures=0`）。

【实测】§69（0.52.13，2026-12-17）中位耗时（ms）：default `ax_full` 1001.4、`ax_repeat` 1674.2、`native_screenshot` 1007.2、`element_actions` 3414.3、`background_click` 1500.4、`background_text` 3240.6、`coordinate_click` 1301.8；default-ptc `ptc_getState` 2064.1、`ptc_click` 2137.4、`ptc_typeText` 2285.3、`ptc_selectText` 6756、`ptc_paste` 2595.5；ablation `ax_full` 577.7、`ax_repeat` 896.2、`native_screenshot` 518.8、`element_actions` 2673.7、`background_click` 810.2、`background_text` 2694.8、`coordinate_click` 1371、`ptc_getState` 1869.6、`ptc_click` 2087.2、`ptc_typeText` 1985.7、`ptc_selectText` 6461.3、`ptc_paste` 2305.2。§105（0.87 安装默认）：default `ax_full` 868、`background_text` 2019.7、`coordinate_click` 1293.9；`ptc_paste` default-ptc 2987.7 / ablation 2735.5；72/72 PASS。

【估算】一轮 default 的 12 用例中位耗时之和 ≈ 29.0 s（工具 13.1 s + PTC 15.8 s）；一轮 ablation ≈ 24.3 s；三轮 default ≈ 87 s，三轮 ablation ≈ 73 s。每次运行另有 fixture 启动/清理开销【假设 1.5–2.5 s】× 72 ≈ 108–180 s。总墙钟估算：**3.5–6 min**（72 次）；12 次（default 1 轮）≈ **0.8–1.2 min**。

稳定性事实：§64 首轮高负载 71/72（`background_text r1` `text_delivery_stalled`，定向复跑 3/3）；§82 E0 59/72 FAIL 13（9 `text_delivery_stalled`、1 fixture 启动、3 `list_apps` 30 s 超时）；§83 定向 `ptc_typeText` 0/3（文本落地，驱动读回假阴性）、`background_text` 3/3；§98 加 400 ms 剪贴板沉降后 §100/§101/§105 均 12/12、36/36、72/72。且 perf 探针**没有延迟阈值断言**（仅 PASS oracle + 报告中位数），所以「性能回归阻断」目前其实是「精确一次 + 清理」阻断 + 人工看中位数。

建议：

| 项 | 门禁/频率 | 说明 |
|---|---|---|
| `default` 1 轮（12 运行） | **merge 每次；release 必跑** | 覆盖全部 12 用例的精确一次与清理；约 45–70 s |
| `--cases background_text,ptc_typeText,ptc_paste --rounds 3` | merge/release 必跑（约 30–60 s） | 三个已知时序敏感用例；对应 §83/§97 失败模式 |
| `default` 3 轮（36 运行） | nightly Day A（约 2–2.5 min） | 延迟中位数稳定性 |
| `ablation` 1 轮（12 运行） | 每周/每两周一次（约 1–1.5 min） | 历史对比基准，不是产品默认 |
| `default,ablation --rounds 3`（72） | 正式 release 保留（或月度/RC） | 维持 §3 发布口径；批处理/固定延迟优化后可进一步降 |
| 延迟阈值（新增） | merge 记录中位数；release 与 `%TEMP%` 基线比较（中位 ≤ 基线×1.15，p90 ≤ ×1.25；沿用 `docs/TESTING.md` §6.2 的 A/B 决策规则） | 目前无阈值；需固定同驱动/dsh 版本基线，防机器负载误报（n=3 本身方差大，先告警不阻断） |

- **预计节省**：门禁由 72 次（3.5–6 min）降为 12 + 9 = 21 次（约 1.5–2.5 min）→ 每次省约 **2–3.5 min**；`ablation` 3 轮→1 轮每周省约 1.5–2 min。release 若保留 72 次，靠事件驱动等待与 fixture 缓存【估算】可省 10–25%。

### 5.6 其他层的裁剪/降频

| 项 | 现状 | 建议 | 预计节省/说明 |
|---|---|---|---|
| `release-live` 81 项 | 50–76 s，每次发布/合并；Notepad phase 29.8–47.4 s 占 60–65% | **保留全量 81**；不降频 | 已是聚合最优形态；Notepad phase 3 轮是真实输入闭环核心，建议保留；可评估「--rounds 2」但不推荐先动 |
| CLI `verify-runtime` 18 | 3–8 s | 保留（release 必需；默认 MCP 已在 release-live runtime phase 覆盖，CLI 覆盖回退路径） | 成本可忽略 |
| 宿主探针 5 mode 49 项 | dsh 升级时跑；未记录耗时 | 仅 dsh 版本变化 / `index.js`、dispatcher、dynamic-surface、patch 变化时跑；建议合并为单宿主 `--mode all`（减少重复建临时 profile） | 每次发布免跑；合并后【假设】省 30–50% 启动开销 |
| `probe-external-input` 63 项 | 338.5 s（3 轮） | 输入/策略/驱动改动：1 轮（~113 s）；nightly 周 3 轮；保留「合成输入」声明 | 每次省 ~3.7 min |
| 多版本驱动 canary | §102 每次改阈值都跑 6 个版本；§103 已声明理论支持 | 只在 `lib/driver/capabilities.js` 阈值/映射变化、默认驱动切换时跑代表版本（0.52.13 兼容基线 + 0.87 当前 + 0.85/0.86 过渡），每版本 default 1 轮 12/12；补丁版不逐个下载 | 常态 0；每次事件【假设】4–8 min |
| `oracle-mutation` 37 | 不在门禁；最近全量记录 2026-11-21 | 每周全量（Day C）；oracle/simulate 改动任务进 PR/merge 定向跑；阈值恒为 100% | 每周【假设】10–15 min，避免每次发布重复 |
| 离线 `npm test` 42/1512 | 串行 &&；27 次 `makeWorkCopy` | **不删任何断言**；分片并行 + 基座拷贝优化；`npm run check` 始终全量 | 【估算】离线墙钟 −20–50% |
| `windows-selfhosted.yml` | 手动、从未运行、60 min、跑 check/test/verify-runtime + 可选 5 探针（与 `release-live` 重复） | 改为调用统一 gate 脚本；`verify-runtime` 由 `release-live` 覆盖；探针列表改由 manifest 驱动 | 避免重复与漂移 |
| `ci.yml` | ubuntu 20 min、无 cache | 加 `cache: npm`；PR 分片/路径选择；保持 check+test | 【假设】降 20–40% PR 墙钟 |

### 5.7 节省汇总（场景 × 现状 × 裁剪后 × 节省 × 依据）

| 场景 | 现状 | 裁剪后方案 | 节省 | 依据/假设 |
|---|---|---|---|---|
| PR-fast | 现状 `ci.yml`：`npm ci` 无缓存 + check + 全量 test（串行 42 进程），【假设】2–4 min | 加 npm 缓存 + 离线分片（4 路）+ 路径选择 + pack dry-run | 【估算】0.5–1.5 min（墙钟 1–2.5 min） | 假设离线测试 30–90 s；分片 −20–50% |
| merge/pre-release | 若照搬 PUBLISH §3 全量：约 **19–25 min**（oracle 13–16 + perf 3.5–6 + release-live 1 + check/test 1–2） | check + test + release-live + CLI runtime + gate-core oracle 16（6.6 min）+ perf default 1 轮 + 敏感 3 轮（1.5–2 min） + 按路径条件项 → **约 10–11.5 min**；oracle PowerShell 批处理再降到 **约 8–9.5 min** | **约 9–14 min/次**（相对全量） | gate-core 396.7 s 为实测；批处理 2.7–5.7 min 为估算 |
| 正式 release（保留全量） | 约 19–25 min | 全量 oracle 41 + perf 72 保留；t13 移出（−50 s）、oracle-pass-2 仅 10 条（−52 s）、单主机批处理（−2.7–5.7 min）、perf 固定等待优化（−10–20%） | **约 3.5–7 min** → 约 **13–18 min** | 估算；release 口径不变（仍全量） |
| nightly（工作日均） | 若每天全量 oracle + perf 72 + L1 3 轮 + L2 3 轮 + 外部输入 = 远超 40 min | Day A 18.5–22.5 min / Day B 13.5–16 min / Day C 24–35 min（轮转） | **每天 <40 min**，且所有项至少每周一次 | 分日轮转；mutation/multi-version 耗时未实测【假设】 |
| L1（每次事件） | 17.5 min（双臂 3 轮）+ 复跑 4 min | 插件臂 1 轮 + 敏感 5 例 3 轮 = 2.5–4 min | **约 13–15 min/次** | 插件臂中位和 41.3 s/轮 + fixture 启停估算 |
| L2（每周） | 38.5 min（双臂 3 轮） | 插件臂 1 轮 3 次 = 2–5 min | **约 33–35 min/周** | §79/§105 插件实际 wall |
| 综合 L2 | 37 min | 月度/按需 | **约 37 min/次** | §79 |
| perf（门禁每次） | 72 次 ≈ 3.5–6 min | 21 次 ≈ 1.5–2.5 min | **约 2–3.5 min/次** | §69 中位 + fixture 启动假设 |
| 外部输入 | 3 轮 5.64 min | 条件 1 轮 1.9 min | **约 3.7 min/次** | §78 `durationMs=338472` |
| 宿主探针 | 每次发布 5 mode | 仅 dsh/宿主面变化 | 整段移出常态 | — |

**节省假设的复核清单**（实施前先测）：(1) `npm test` 与 `npm run check` 的真实墙钟（当前无记录）；(2) perf 72 与 L1 单轮的 fixture 启动/清理耗时占比；(3) PowerShell 单主机批处理的真实节省（5 条任务试点）；(4) `oracle-mutation` 全量墙钟；(5) 宿主探针各 mode 墙钟；(6) `t18/t13` `oracle-empty` 32 s 的等待原因与可缩短量。

---

## 6. 质量度量与治理

### 6.1 指标定义与 SLO

| 指标 | 定义 | 数据来源 | 目标/SLO | 触发动作 |
|---|---|---|---|---|
| **逃逸率（escape rate）** | 发布后 14 天内由用户/上游/生产发现、且本应被现有测试捕获的 S0/S1 缺陷数 / 发布次数 | 用户 issue、EVIDENCE 新条目、CHANGELOG | S0 = 0；S1 ≤ 1 次/10 个正式发布；每次逃逸必须归因到「缺失测试 / 被裁剪项 / 环境差异 / 模型方差」 | 缺失测试补齐到最低确定性层（离线优先）；若属于被降频项 → 立即提升回 merge/release 层级并保持 3 个发布周期；记入 `docs/EVIDENCE.md` |
| **flaky 率** | 同一提交上「首次失败、重跑通过」的用例数 / 总用例运行数（桌面项与离线项分列） | 各 runner 报告的 `retries[]`、`firstFailure` | 离线 <0.5%；桌面 <2%；music 无未登记 flaky | ≥2 次/14 天 → 进 `evals/FLAKY.md` 隔离（夜间单列、不阻断、不隐藏），owner + 14 天到期；到期未修则删除该断言必须给出替代覆盖说明 |
| **mutation score** | oracle-mutation 中被 kill（oracle 变异后 FAIL）的任务数 / 可变任务数（37） | `oracle-mutation` 的 `summary.json` | 100%（37/37，允许 t13/t04/t07/t21 的已知跳过说明） | 任一 survivor → 补强 oracle（断言严格布尔/哈希/字段精确）并重跑；记录到 EVIDENCE |
| **覆盖率** | 离线 `npm test` 对 `lib/` 的 V8 行/分支覆盖率（按模块） | `NODE_V8_COVERAGE`/c8 报告 | 先建基线，再按模块设定棘轮（只升不降）；核心安全/投递模块（`policy`、`passwordScan`、`cua`、`classify`、`actions`、`observe`、`driver`、`ptc`、`pipeline`）不低于基线 −1% | 下降 PR 说明原因；波动 >2% 检查测试是否被路径选择漏选 |
| **ENV/FAIL 比** | ENV 次数 /（ENV+FAIL+PASS），按层与按任务统计；FAIL = 断言失败，ENV = exit 2/`verdict=env`/`BLOCKED` | runner summary 的 `counts.env` | release 必跑项 ENV=0；merge 必跑项 ENV=0；nightly ENV <10%；安全任务 ENV=0 | ENV 超阈值 → 检查桌面/驱动/环境（NO_NOTEPAD、前台锁、驱动 daemon、剪贴板监听、网络），不得把 ENV 改记 PASS/FAIL；连续 ENV 的用例进入环境问题清单 |
| **门禁时长 SLO** | 各层墙钟（p50/p90，按 runner 报告 `durationMs`） | CI/本地 gate 报告 | PR-fast p95 <5 min；merge p95 <15 min（目标 8–11）；nightly <40 min/次；release <25 min（目标 13–18） | 超标先分析是机器负载/ENV 重试还是步骤膨胀；新增必跑项必须同时给出时间预算与剔除项（零和） |
| **cleanup/dirty 率** | cleanup 失败/`dirty` 的任务或 fixture 数 / 运行总数 | `verify-oracles` `cleanupDirty`、`release-live` `fixture.closed/forcedExactPid`、perf `cleanupFailures` | release/merge 必须 0 dirty、0 forced kill、剪贴板恢复 100% | 任何 dirty → 阻断并人工确认残留，不计 PASS |
| **证据新鲜度** | 最近一次全量 nightly（oracle 41 + perf 72 + L1/L2 插件臂 + mutation）距当前提交/合并基线的天数 | EVIDENCE / verify-runs / gate 报告 | 正式 release 前 ≤7 天且同一提交或其后仅文档变更 | 超期则 release 前先跑全量 |
| **隔离/重试年龄** | flaky/quarantine 条目的平均年龄 | `evals/FLAKY.md` | ≤14 天 | 超期升级为阻断修复项 |

### 6.2 如何证明「裁剪后质量不降」

1. **风险登记册（Risk Register）**：建议在 `evals/GATE.md`（或并入 `VERIFICATION.md` 的维护表）为每条风险（R1–R15）登记：严重度、覆盖测试、所在门禁层、最近通过日期、覆盖证据（离线断言数/真机结果/oracle 名称）、owner、复核日期。任何裁剪提案必须引用该表并说明「哪些风险仍被哪一层兜住」；红线项（§2.2）不可改层级。
2. **每周抽样审计**：把被降频/移出门禁的项按周轮转抽样（约 25%/周，保证一个月内每一项至少被真实执行一次）：例如本周抽 `t12/t22/w02/rec03/t10/dpi01`，下周抽 `t17/combo02/rec03/b01/term01/x1` 等；结果记入 EVIDENCE（含 FAIL/ENV）。抽样 FAIL 即按真实缺陷处理，并把该项提升回 merge 层至少 3 个发布周期。
3. **定期全量**：每月（或每个正式 RC）跑一次「全量日」：全量 oracle 41 + `oracle-mutation` 37 + perf 72（3 轮）+ L1 插件臂 3 轮 + L2 插件臂 3 轮（若额度允许）+ 外部输入 3 轮 + 多版本代表 canary（若驱动层有变更）。全量日结果作为裁剪集合有效性的直接证据。
4. **固定提交 A/B 对比（裁剪效果审计）**：在同一个干净提交上分别跑「裁剪门禁」与「全量门禁」（可分批），记录两者各自发现的 FAIL/ENV 差异；要求：(a) 裁剪集合捕获了全量集合发现的全部 S0/S1 失败；(b) 差异只有 ENV 或非阻断研究项。把对比表写入 EVIDENCE，首次执行作为裁剪方案的准入测试。
5. **逃逸缺陷驱动晋升（promotion rule）**：任何逃逸缺陷 → 先补确定性回归测试（离线契约优先、其次 release-live/probe）→ 再把与该缺陷相关的被裁剪测试/任务提升一级（nightly→merge，merge→release）并保持 3 个发布周期，之后凭 3 个周期无复发与风险登记复核再评估是否降回。
6. **回滚开关**：所有 gate 脚本支持 `GATE_FULL=1`（或 `--full`）忽略路径选择与子集，直接跑全量；发布前若对桌面/驱动状态有疑虑，一条命令恢复全量口径。
7. **变更可审计**：任何门禁清单/层级/阈值改动必须同时更新 `docs/TESTING.md` §2.1、`PUBLISH.md` §3、`evals/README.md`、`tests/docs.facts.json`（计数若变）、`docs/EVIDENCE.md`（新结果），并由 `docs:check`/`tasks.check` 校验引用完整性（与 `coverage.json` 同等纪律）。
8. **性能基线单独管理**：性能中位数只作趋势与告警，不锁定为绝对毫秒（机器负载影响大，§64/§82 已见 72→59 的波动）；同驱动/dsh 版本内比较，跨版本（0.52→0.87）重新建基线并记录在 EVIDENCE。

---

## 7. Cross-review questions（需与其他审计/优化主线交叉验证）

### 7.1 与「测试慢/报错」审计主线

1. `verify-oracles.mjs:305` 在「仅 ENV」时退出 0、`headless-run.mjs:544` 不把 `env` 计入退出码、`probe-cu-compare(.model)` 在任务 FAIL/ENV 时退出 0——这些是否有意？裁剪/门禁方案前是否统一加 `--strict`（FAIL→1，ENV→2）还是全部由 gate 解析 `summary.json`？
2. `t18`/`t13` 的 `oracle-empty` 各约 32 s，是 oracle 脚本内固定等待产物出现（如 `Start-Sleep`/轮询）吗？能否只在 AC2 empty 阶段用环境变量缩短等待而不改变真实运行语义（估计全量省 ~60 s）？
3. `verify-oracles` 平均每步 1.5–1.9 s 的下限中，`powershell.exe -NoProfile -ExecutionPolicy Bypass -File` 冷启动占多少？在 5 条任务上试点「单主机顺序调用/3 步合并」时，`exit`、`trap`、`finally`、`$LASTEXITCODE` 与 stdout JSON 行是否可靠？外层超时如何保持 `taskkill /T /F`？
4. `cleanup-initial` 69.6 s + `cleanup-final` 136.4 s 中，真实清理（关窗/删文件）与进程启动各占多少？哪些任务可安全合并清理调用（不删步骤）？
5. `ptc_typeText` 的 `text_delivery_stalled`（§83 0/3 假阴性、§100 加 activate+250 ms 后定向 2/2、§101 3 轮 36/36 未复现）在 0.87 默认下是否仍可复现？fixture 端还需怎样的稳定化？这段是否应记入 flaky 清单？
6. §82 E0 59/72 与 §105 72/72 的差异：有多少是 0.52→0.87 驱动修复、多少是桌面负载/概率？夜间 ENV 基线率应以哪一版为准统计？
7. `npm test` 与 `npm run check` 在本机/CI 的真实墙钟与热点套件分别是什么？27 套 `makeWorkCopy` 的复制耗时占离线总时长比例多少？并行 4 路是否影响 `sidecar.test`（PowerShell 子进程）稳定性？
8. `windows-selfhosted.yml` 从未运行的原因（runner 离线、需要交互式登录桌面、不能用 SYSTEM 服务会话？）；nightly 实际应落在专用测试用户会话还是本机计划任务？`verify-runtime` exit 2 → notice 的处理是否也应推广到其他 runner？

### 7.2 与「性能优化」主线

9. `probe-plugin-perf.mjs` 中 350/400/250/300 ms 的固定 `delay` 里，哪些是「等 fixture 状态落盘/渲染」可换成 `waitState`/`waitAx` 轮询，哪些是「等前台/输入静默」必须保留？替换后 3 轮的 ENV 率与中位数变化是多少？
10. `evals/lib/cu-compare-fixture.mjs` / `release-fixture.mjs` 每次启动是否都执行 `Add-Type` 编译？ fixture 启停占 perf 72 与 L1 单轮墙钟的比例；按源哈希缓存编译产物（或预编译 exe）的可行性与收益？
11. 30 s `check_permissions` 缓存与 0.87 `serializeMcp` 串行对 perf 首轮/后续轮的影响（§101 记录首轮 `check_permissions` 1125 ms、`list_windows` 1165 ms，TTL 有效时只有 473/482 ms）：perf 报告是否需要单列「冷/热」或预热后再计时，让基线更可比？
12. `ptc_paste` 的 400 ms 沉降（§98）已进入产品默认路径：是否应在性能 SLO/基线中显式扣除或单列？0.87 下 `ptc_paste` 中位 3.0 s（default-ptc）/2.7 s（ablation）是否满足预期？
13. fixture 轮转中 `idle` 轮次（`fs.watch`/轮询）与事件驱动统计（`/proc` 不可用时的 CPU/mem 采样）是否会在测试时产生本身的延迟/噪声？是否需要为性能基线固定后台负载与电源计划？

### 7.3 与「输入所有权 / 拟真 / 速度」主线

14. `probe-external-input` 使用合成外部输入（§78 明确「只使用合成输入，不作为真实用户证据」），它的 63 项 PASS 能在多大程度上代表真实用户干扰？门禁只跑 1 轮是否足够，还是应把 3 轮留给夜间并在报告中始终标注合成性质？
15. 前台锁 `FOREGROUND_DENIED`（T3 Code 窗口占用，§81/§105 官方臂）在本插件任务中是否也会偶发并把 `show_activate`/`system_input` 记成 FAIL？测试桌面是否应固定前台为空或使用专用测试会话，让官方臂的 ENV 与插件臂的 FAIL 不混淆？
16. 输出层「拟真」节奏（光标滑行、`human.click` 5 段→单次等历史变化）与 perf 用例（`background_click`、`coordinate_click`、`element_actions`）的耗时耦合度：降延迟优化是否可能改变 `cursorMotion`/`clickHold` 行为假设？需要哪些测试守门（`human.click`、`trajectory`、L1 `coordinate_click`/`system_input`）？
17. L1/L2 的 n=3、单机脏桌面、单一 `opencode-go/deepseek-v4.1-flash` 回退路由的统计功效有限（§79/§83 自述）。「nightly 插件臂 1 轮 + 每周 3 轮 + 月度双臂 3 轮」是否满足决策所需？是否需要为默认驱动切换等高风险决策额外要求 n≥3 的 L1 插件臂全用例？
18. 0.87 成为默认后（§105），下一次驱动升级（0.88 已提示可用）哪些项必须重跑才允许切换默认：`verify-runtime` MCP+CLI、`release-live`、perf default 3 轮、L1 插件臂 17 用例、代表版本 canary（旧版本回退路径）、oracle 全量是否必须？「理论支持」声明（§103）是否覆盖所有未实测补丁版？
19. 41 条任务中 `t11/t12/t14/t17/t22/combo01/combo02/w01/w02` 的 setup 占 15–27 s（拉起 Office/Paint/浏览器）。是否可在**不违反「每任务 cleanup + sentinel 所有权」**的前提下，为夜间非门禁的「结构快速检查」提供 `--reuse-apps` 模式？或者只能通过 gate-core 子集控制成本？
20. `both` 隔离任务的 dirty 模式（t23、sec01–04、rec02）目前不在默认全量路径中：夜间固定跑 `--isolation dirty` 这 6 条是否符合「脏桌面安全语义」的宣称需要？它应属于 merge 还是 nightly？

---

## 8. 附录：事实来源与待验证假设

### 8.1 主要事实来源

- `package.json`：`scripts.check`/`scripts.test`（42 套 `&&` 串联）、版本 `0.10.0-dev.0`、`files`、scripts。
- `docs/TESTING.md` §1（原则：退出码、测复刻、schema 严格、fail-closed、窗口按标题/HWND 清理、facts 单一来源）、§2.1 分层矩阵、§3.1 42 套清单、§5/§6 oracle 与 AC2、§7 回归守门 32 条、§11 当前基线。
- `evals/README.md` §1–§2（41 任务、S1–S4、isolation、ac2、variants）、§6 元数据规则、§7 运行语义（exit 0/1/2、dirty、env、timeout）、§9 report schema、§11 基线政策。
- `evals/COVERAGE.md`、`evals/coverage.json`：12 热点、11 主要应用、安全语义矩阵（password/allowedApps/stop/snapshotTtl/secureDesktop/uipi/nativeDialog/backgroundInput/evalOwnership）。
- `evals/tasks/*.md`：41 条任务元数据（stages/isolation/ac2/app/hotspot/requires/variants/security/require_tools）。
- `docs/EVIDENCE.md` §63–§105：门禁结果、耗时、失败样本、poll/复跑记录（§75 聚合与去重耗时、§78 外部输入 `durationMs=338472`、§79 L1/L2 时间与双臂结果、§81 release-live 76.2 s、§82/§83 perf ENV 与归因、§97/§98 paste 根因与 400 ms 沉降、§104/§105 0.87 默认切换与首轮 ENV）。
- `PUBLISH.md` §3 发布前检查 7 步、§3.5 dev 门禁；`MAINTAINING.md` §2.1/§2.2 升级后测试、§3.8 Node/测试硬知识、§5 CI 现状（Windows self-hosted 从未运行）、§8 文档维护规则。
- 代码：`evals/verify-oracles.mjs`（步骤、超时、`both→clean`、`exit(failed?1:0)`）、`evals/release-live.mjs`（phase、exit）、`evals/probe-plugin-perf.mjs`（profile/用例/`delay`）、`evals/probe-cu-compare.mjs`（17 用例、exit 0）、`evals/probe-cu-compare-model.mjs`（6 任务、exit 0 unless fatal）、`evals/probe-expand-host.mjs`（mode 与 exit）、`evals/probe-external-input.mjs`（exit）、`evals/oracle-mutation.mjs`（37 可变/4 跳过、exit）、`evals/headless-run.mjs`（verdict、exit）、`tests/lib/harness.mjs`（`makeWorkCopy`）、`tests/syntax.check.mjs`（extraFiles）、`.github/workflows/ci.yml`、`.github/workflows/windows-selfhosted.yml`。
- 运行产物（只读解析，未执行）：`evals/verify-runs/2026-12-29T03-39-50/summary.json` 及各步骤 `*.json`（41 任务、284 步、945.7 s、分步占比）；`evals/verify-runs/2026-12-18T08-41-16`（781.8 s）。

### 8.2 待验证假设（实施裁剪前应实测）

1. `npm test` 与 `npm run check` 墙钟（当前仓库无记录；本报告按 30–90 s / 5–15 s 假设）。
2. `probe-plugin-perf` 72 次运行的真实墙钟与 fixture 启停占比（本报告按 3.5–6 min 估算）。
3. `oracle-mutation` 全量、宿主探针各 mode、多版本代表 canary 的真实墙钟（仓库未记录）。
4. `powershell.exe` 单次冷启动开销（按 1.0–1.4 s 假设）与单主机/3 步合并可行性与节省（需 5 条任务试点）。
5. `t18/t13` `oracle-empty` 32 s 的等待实现与可缩短量。
6. `evals/lib/*-fixture.mjs` 是否每次启动重新 `Add-Type` 编译，以及按哈希缓存的可节省量。
7. L1 插件臂单轮与 L2 插件臂单轮的正常/最坏墙钟（按 2–2.5 min / 2–5 min 估算，最坏受超时上限约束）。
8. 测试用户在 Windows 上的隔离程度（剪贴板监听/输入法/前台锁）是否足以把 `ptc_paste`、`text_delivery_stalled` 与 `FOREGROUND_DENIED` 的 ENV 率压到阈值内（需在专用会话实测）。
9. `gate-manifest` 路径选择能否覆盖所有依赖关系（建议以模块 import 闭包或人工评审确认，避免只按文件名匹配漏选）。
10. 把 `probe-cu-compare*`/`verify-oracles` 的严格模式接入 CI 后，对既有 `scripts`/文档/测试计数的改动范围（`tests/docs.facts.json` 与 `docs.check` 可能要求同步）。

---

> 本报告仅为调研建议，未改动任何产品代码、测试、评测脚本、CI 配置、驱动或用户配置；实施前请按 §8.2 先补齐实测基线，再按 §3 逐层落地并用 §6 的度量闭环验证裁剪后质量不降。
