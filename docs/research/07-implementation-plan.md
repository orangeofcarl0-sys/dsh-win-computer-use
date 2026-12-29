# 07 — 推荐方案实施规划（详细版）

> 日期：2026-12-29｜状态：**待拍板的实施规划（尚未改产品代码/未运行新真机门禁）**｜依据：[00 综合](00-synthesis.md)、[06 决策备忘录](06-decision-memo.md)、[01 测试审计](01-test-suite-audit.md)、[02 输入所有权](02-input-contention.md)、[03 拟真轨迹](03-human-like-motion.md)、[04 CU 速度](04-cu-speed.md)、[05 测试策略](05-test-strategy.md)。
> 视角：以插件语义（零审批默认、后台优先阶梯、per-Agent 快照 vs 桌面共享副作用、精确清理与证据真值、25 工具 / 39 配置键稳定）为不变量，按“先修根因/证据真值 → 再分层提效 → 再做新能力”的顺序执行；**不先动默认驱动和产品默认行为，除非通过明确的验收门**。

---

## 1. 总体目标与验收基线

| 维度 | 当前（2026-12-29 证据） | 目标 | 验收方式 |
|---|---|---|---|
| PR/离线门禁 | check ~14s；离线 `npm test` 约 30–90s（估算） | PR-fast **≤3–5 min** | `npm run gate:pr`（Ubuntu CI 同款） |
| Merge/pre-release 真机门禁 | 无独立入口；最近默认切换门禁 80–85 min（含重复 oracle/L1/L2） | **8–11 min**（oracle 批处理后 6.5–9.5） | `npm run gate:merge`，专用测试桌面/会话 |
| 正式 Release 门禁 | 常规 ~19–25 min | **13–18 min**（优化后；全量 41 + 72 保留） | `npm run gate:release` 在干净 bump 提交 |
| 全量 oracle | 15.8 min；284 次 PowerShell；3 ENV 导致整轮重跑 | **≤9 min**；ENV 单任务重试/续跑；0 FAIL/0 ENV/0 dirty（除 t13 SKIP） | `verify-oracles --strict-env` + `summary.json` |
| perf 72 | 约 5 min；只有报告无阈值 | **≤2.5 min**（复用 fixture/事件等待）；正确性断言与延迟趋势分开 | `probe-plugin-perf`（default 1 轮 + 敏感 3 轮进 merge；72 进 release/nightly） |
| L1 官方对比 | 双臂 ×3 轮 ~15–17.5 min；官方臂大量前台锁/WPF 限制 FAIL | 插件臂 1 轮 + 5 敏感用例 3 轮 **≤5 min**；官方臂月度研究 | `probe-cu-compare --strict`（插件臂门禁） |
| L2 真实模型 | 双臂 ×3 轮 24–38 min；非阻断 | 不进阻断；插件臂每周 1 轮 2–5 min；官方/综合任务月度 | 报告 JSON + `strict`/告警，不阻塞 PR/merge |
| 测试真值 | catch-all 混 ENV/脚本异常；ENV exit 0；release-live 留 Notepad；L1/L2 恒 exit 0；perf 无 ENV 类 | 0 假绿；ENV/FAIL/INFRA 严格分类；无人值守连跑 release-live→oracle；报告统一 schema | 契约测试 + 门禁退出码 + 连跑验收 |
| 输入安全 | auto 升级抢前台、恢复无 CAS、无 lease | 0 抢回用户新前台；外部输入即让出；错目标/重复动作 0；真实输入租约全程覆盖 | 合成外部输入探针扩展 + 离线状态机测试 + safety/release-live |
| CU 延迟 | 0.87 热 observe 至少 2 driver 调用；权限检查 1.1s；密码扫描 186–380ms 串行；PTC 多次调用 | Phase 1 快赢隐藏 0.2–0.5s/observe、verify/PTC 每次省 1–2 driver；p50/p95 与驱动调用数可测 | `probe-plugin-perf` p50/p95/调用数 + 专用会话对照 |
| 拟真轨迹 | 只有装饰性 5 段滑行 | `cursorMotion: natural` opt-in（默认 `auto` 不变）；有界 ≤600ms/2–3 点；纯函数可复现 | 单测/seed/fake clock；真实任务 A/B 延迟与成功率；不做检测规避测试 |

**不可变红线（贯穿全部阶段）**：25 工具、39 顶层配置键、默认值（除非单独评审并明确批准变更）、密码硬保护/`hostWindowGuard`/TTL/stop 锁存/`actionGuard`、精确 PID/HWND 清理、`ENV/SKIP/dirty != PASS`、不盲目重试非幂等动作、0.52.13 兼容基线、无机器绝对路径/密钥入库、用户 `~/.dsh`/web profile 不触碰、默认驱动 0.87.0 不随意升级（0.88.0 已提示但不动）。

---

## 2. 工作流总览与依赖

```text
M0 测量与基线（1–2 天）
  ├── A 测试真值/清理 P0（第 1 周）
  │     ├── A3 门禁分层/gate-core/离线并行
  │     ├── B1 oracle 提速（PS 惰性加载/批处理/续跑）
  │     ├── B2 perf fixture reset/事件等待
  │     ├── B3 L1 提速/分类（插件臂门禁）
  │     └── B4 测试环境：桌面锁/专用会话/夜间轮转
  ├── C CU 快赢（第 2–3 周；依赖 M0 埋点）
  │     ├── C1 check_permissions 限时
  │     ├── C2 verifyLocal/expect_effect/wait_for
  │     ├── C3 PTC 去冗余
  │     ├── C4 密码扫描并行（安全件，先离线+动态夹具）
  │     └── C5 第二批：observe(window_id) 快路径 / native JPEG / 合并刷新 / max_depth 验证
  ├── D 输入所有权
  │     ├── D1 Phase 1a 默认安全修复（第 1 周，依赖现有 helper）
  │     ├── D2 Phase 1b 自动升级收紧（第 2–3 周灰度/拍板）
  │     ├── D3 Phase 2 进程内 InputCoordinator（第 3–5 周）
  │     └── D4 跨进程 broker/focusPolicy/B2B3 评估（第 2–3 月，按需）
  ├── E 拟真轨迹 natural（第 3–5 周；依赖 D1 抢占钩子 + M0 测量）
  ├── F PTC run_code 真实模型 A/B（第 3–4 周，一次性研究预算）
  └── G 治理/上游（第 2–3 月：coverage/mutation、driver 上游请求、fastMode 默认化评估）
```

**并行原则**：A 组（测试基础设施）必须先行，因为后续所有改动都要靠它提供真实、可信、快速的门禁；C/D/E 可以按文件边界并行开发，但所有真机验证共用一张桌面，必须串行/锁。每个里程碑结束有明确 Gate（见 §9）。

---

## 3. M0 — 基线与测量先行（1–2 天）

### 任务
1. **只读基线记录**：从已有 `evals/verify-runs/2026-12-29T03-39-50` 提取 oracle 每步/每任务耗时摘要；记录当前默认/兼容驱动的 `npm run check`、`npm test`、`release-live` 分 phase、perf 12 用例中位；不再重跑全量直到门禁改造完成。
2. **补齐 0.87 全量 perf 报告中位留档**（当前只有部分值）：在专用会话/无用户干扰时跑一次 `probe-plugin-perf --profiles default,ablation --rounds 3 --out <TEMP>`，保留 JSON 摘要到 `docs/EVIDENCE.md` 的后续新节（报告本体不入库）。不改产品代码。
3. **埋点设计（仅 evals 侧，默认零开销）**：
   - `probe-plugin-perf.mjs` 增加 p50/p95（n 可配）、按工具分解的 driver 调用数/耗时/结果字符/图片字节，输出 `summary` 稳定字段；
   - 规划可选环境变量 `DSH_CU_PERF=1`（只在显式开启时记录 observe 阶段时间：选窗/取树/密码扫描/渲染/附件，不改回执默认文本、不默认启用）；
   - 统一测试报告 schema 草案（`evals/lib/report-schema.mjs` 或文档约定）：`counts{pass,fail,skip,env,blocked,dirty}`、`durationMs`、`phases[]`、`retries[]`、`envKinds[]`、`cleanup{closed,forced,dirty}`、`driverVersion/sha`、`dshVersion`。
4. **建立专用测试会话/桌面锁方案**（M0 先写 runbook + 锁脚本草案）：`evals/lib/desktop-lock.mjs`（`%TEMP%/dsh-desktop-eval.lock`，含 pid/startTime/心跳/过期恢复），并定义门禁前预检（driver 版本/sha、daemon running、无用户 Notepad、前台空闲、输入空闲）。

### 验收
- M0 只读/工具性变更不改产品行为；`npm run check`/`npm test` 通过；
- 基线数字写入新 EVIDENCE 节（只在真实运行后）；报告 schema/锁脚本有最小自测。

---

## 4. M1 — 测试真值/清理 P0 + 门禁分层（第 1 周）

### A1. `release-live` Notepad 自清理（P0，最高优先）
**文件**：`evals/lib/release-phases/notepad.mjs`、`evals/lib/common.ps1`（复用/新增精确窗口关闭 helper）、必要测试 `tests/eval-safety.mjs`/`evals/README.md` 文档。
**改动**：
- 启动前记录已有 Notepad 进程/窗口；本次创建的每个 Notepad 窗口/标签记录精确 HWND/PID（现代 Notepad 可能一进程多窗口/标签：按记录的 PID 枚举窗口并逐个用 `CloseMainWindow`/UIA `WindowPattern.Close`，核验 `LIVE-E2E-*` 全部消失）。
- 仅关闭本次新启动 PID 的窗口；若复用既有进程，不关闭，记录 `reusedProcess:true/residual/ok:false/dirty:true`（门禁前预检应阻止复用）。
- cleanup 结果不再恒 `true`；`receipt`/summary 报残留列表与复核结果；
- PowerShell 调用统一 `DSH_POWERSHELL`/`S4_POWERSHELL` 回退 `powershell.exe`；`screen_observe` 角色匹配兼容英文 `Document`/`Edit`（保留中文 `文档`）。
**验收**：
- `node evals/release-live.mjs --phases notepad` 后：本次测试 PID/标题窗口 0 残留、无 Notepad 残留（运行前无用户 Notepad 前提下）；随后立刻 `node evals/verify-oracles.mjs --stage S1` 的 TabState backup 成功（无人工关闭）；不杀任何用户既有 Notepad。
- `release-live` 全量仍 81/81 在专用测试会话通过。

### A2. ENV/FAIL/INFRA 与退出码统一（P0；分两步）
**文件**：
- `evals/lib/common.ps1`：明确 `Out-Finish`/退出码约定，提供显式环境失败 helper（只允许预检调用）；批量检查 `evals/setup/*.ps1`、`evals/cleanup/*.ps1`、`evals/simulate/*.ps1`、`evals/oracle/*.ps1` 的 `catch` 块：未预期异常默认 FAIL（exit 1），只有显式预检（浏览器启动失败/无第二屏/Office/应用未安装/网络预检/权限等）走 ENV(exit 2) 并带 `envKind`。
- `evals/verify-oracles.mjs`：移除 `envBlocked` 关键词正则二次判定，完全信任脚本结构化 `env:true/envKind`；`--strict-env`（仅 ENV 时 exit 2 或 3，文档明确；建议 2）；新增单任务 ENV 自动重试 1 次（先验证 `cleanupDirty=false` 才重试，记录 `attempts/firstFailure/envKind`；重试通过仍计入 `env` 数，不写成 PASS）；新增 `--resume <summary.json>`（校验任务脚本 hash/mtime、`S4_ISOLATION`、driver/dsh/commit，只跳过已验证 PASS 的同配置任务）；`summary.json` 增加 schema 字段。
- `evals/probe-cu-compare.mjs`：`FOREGROUND_DENIED` → `ENV(foreground_lock)`；`background_click` WPF 子项标 `known_limitation`（保留结果可见但不计 FAIL；需确认不掩盖插件臂失败）；`show_activate` 增加 ENV 分支；`combineVerdicts` 混合 PASS+ENV 不允许返回 PASS（返回 `ENV/PARTIAL` 且计 env）；新增 `--strict`（有 FAIL→exit 1，仅 ENV→exit 2）；报告 `envKinds`/`counts`。
- `evals/probe-cu-compare-model.mjs`：`TIMEOUT` → `MODEL_TIMEOUT` 独立类别（不计 PASS/不自动 cheap ENV；门禁报告可见）；`modelEnv/daemonDown` 正则仅在无 finalText 且无 tool 结果时匹配；`report.env` 数组；`toolErrors>0` 的 PASS 显式标记 `passWithToolErrors`；新增 `--strict`；单次超时预算与预算记录不变。
- `evals/probe-plugin-perf.mjs`：新增 ENV 分类（`text_delivery_stalled`、fixture startup 超时、`list_apps/list_windows timeout` 等已知环境类，带 `envKind`）；`--strict-env` 可选；退出码 0/1/2；明确正确性断言（精确一次、cleanup、clipboard restore）与延迟指标分开输出；不默认放宽任何断言。
- `evals/lib/host-probe.mjs`：超时路径 `taskkill /PID <pid> /T /F`（复用 `evals/lib/run.mjs` 的方式），确保 dsh 子进程/MCP/sidecar 不残留。
**测试/验收**：
- 用临时/离线方式验证分类器：模拟 setup 未预期异常 → FAIL 非 ENV；模拟显式环境失败 → ENV 且 `--strict-env` 非零；`combineVerdicts` PASS+ENV 不等于 PASS；L2 timeout 记 `MODEL_TIMEOUT`；host-probe 超时无子进程残留。
- 在专用测试会话跑一次 `verify-oracles --scope` 受影响小任务与 `release-live`；记录结果与耗时到新 EVIDENCE 节。`docs/TESTING.md`/`evals/README.md` 同步退出码表。

### A3. 门禁分层脚本 + gate-core manifest + 离线并行
**新增/修改**：
- `evals/lib/gate-core.mjs`（或 `evals/gate-core.mjs`）：定义 16 条 gate-core id 与覆盖的 hotspot 理由，并映射到 `evals/coverage.json`；`tests/tasks.check.mjs` 校验这些 id 存在、任务元数据合法，且 `coverage.json` 每个 hotspot 至少有一个 gate-core 或 nightly-only 标注（防止裁剪后覆盖空洞）。
- `evals/gate.mjs`：统一 runner（Node，无新依赖）：
  - `--tier pr`: `npm run check` + `node tests/run-suites.mjs`（并行离线，默认并发 4，单套件超时 120s）+ pack dry-run 文件数校验；
  - `--tier merge`: `check` + 离线并行 + `release-live.mjs` + `CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` + `verify-oracles --tasks <gate-core> --strict-env` + `probe-plugin-perf --profiles default --rounds 1` + `probe-plugin-perf --profiles default --cases background_text,ptc_typeText,ptc_paste --rounds 3`；支持 `--changed-from <git-ref>` 触发路径条件（`lib/driver/**`→canary/L1 条件、`index.js`/dispatcher→host 探针等），未知路径回退全量离线；
  - `--tier nightly:a|nightly:b|nightly:c`（或 `--day A|B|C`）：按报告 §3.4 轮转；
  - `--tier release`: 全量 `PUBLISH.md` §3 八步（与现有命令等价，不隐藏旧入口；旧单 phase 入口保留兼容）；
  - 统一：桌面锁（`evals/lib/desktop-lock.mjs`）、前置预检（driver version/sha、daemon、NO_NOTEPAD、input idle、前台、前台锁风险提示）、每步输出一行 `name status pass/total env fail durationMs exitCode`、末尾 `GATE: PASS|FAIL|ENV` + 失败原因；报告 JSON 写 `%TEMP%`/gitignored；**门禁不读 `tail/grep` 判绿**。
- `tests/run-suites.mjs`：并行跑 42 套（同步/并发 4、各套独立临时目录、汇总退出码、每套超时 120s）；保留 `npm test` 原 `&&` 行为，新增 `npm run test:parallel`。
- `package.json` scripts：`gate:pr`、`gate:merge`、`gate:nightly`、`gate:release`、`test:parallel`；不修改现有 `test` 命令和默认值；同步 `tests/package-manifest.test.mjs` 若其检查 scripts/字段。
- 文档：`PUBLISH.md` §3 拆出「merge pre-release」与「release（全量）」；`docs/TESTING.md`、`evals/README.md`、`MAINTAINING.md`、`VERIFICATION.md` 同步；不夸大未运行结果。
**验收**：
- `npm run gate:pr` 通过且时长 ≤5 min（离线并行后）。
- 专用会话执行 `npm run gate:merge` 通过（0 FAIL/0 ENV/0 dirty；t13 不在此层），墙钟 ≤11 min（基线；批处理后再评估 ≤9.5）。
- 同时启动第二个桌面门禁：锁拒绝/排队（exit 2），不并发跑坏桌面。
- `npm run gate:release` 命令清单与 `PUBLISH.md` 一致（先 dry-run/子集验证，全量由后续 release 授权轮次执行）。

### A4. 卫生与文档基线
- `.dsh-test/` 清理/共享基座（先在 `tests/lib/harness.mjs` 增清理函数并在 `npm test` 结束/`run-suites` 汇总清理；避免影响测试隔离）。
- 修正文档旧计数（`docs/TESTING.md` 38→39 键等）、`evals/README` 过期口径；`docs/research/` 已加入研究文档（已修 05 发布包外链与 03 机器路径，保持 `docs:check` 通过）。
- 不更改 `tests/docs.facts.json` 计数（本轮不新增离线套件）。

---

## 5. M2 — 测试提速 P1 + CU 快赢 + 输入 Phase 1a（第 2–3 周）

### B1. oracle 提速（先省时间，不改语义）
1. **PowerShell 惰性加载**：`evals/lib/common.ps1` 对 `image.ps1`/`office.ps1`/`sentinel.ps1`/`security-fixture.ps1` 仅在实际使用处 dot-source 或延迟 `Add-Type`；先测地板时间（目标单步 ≥1.5s 占比下降）。
2. **单主机按任务批处理（保守版先做）**：新增 `evals/lib/verify-host.ps1`/Node 调度；每个任务合并为 3 次进程调用（`cleanup-initial + setup`、`oracle-empty + simulate + oracle-pass×2`、`cleanup-final`），保留每步结构化输出、`finally` 清理语义、外层超时与 `taskkill /T /F`；先在 5 条任务（如 a11y01, t01, sec01, p01, w01）与逐进程结果逐字段对照，再全量启用；激进版单主机 41 次仅在对照通过后评估。
3. **步骤裁剪**：`cleanup-initial` 在任务目录/state 不存在且 `--always-cleanup` 未开启时跳过（需 tasks/check 或测试确保无残留）；`oracle-pass-2` 默认只保留 10 个产物/状态敏感任务（t11,t12,t14,t17,t18,combo01,combo02,w01,w02,a11y01），其余记录 `pass2_skipped`；t13/t18 `oracle-empty` 等待自适应（无候选文件 1.5s 返回、有候选才满 30s，不能改变真实运行判定）。
4. **任务预热/启动缓存**：fixture/WPF `Add-Type` 编译缓存（按脚本内容哈希，包含清理失效），先在 evals 侧评估；不缓存任务 verdict。
**验收**：全量 oracle 40/41 PASS + t13 SKIP，0 FAIL/0 ENV/0 dirty，阶段汇总一致；耗时目标 ≤9 min（逐项记录对照）。

### B2. perf 72 提速与趋势化
- `evals/lib/cu-compare-fixture.mjs` 增加 `reset` 控制协议（复用 1–2 个 fixture/profile；逐字段验证 `text/submits/clicks/status/scrollOffset/drag*/targetHits` 清零）；先对 10 个用例做 A/B，确认无串扰后再用于 72/merge 的 default 1 轮+敏感 3 轮；release/nightly 72 可保持独立 fixture 作为高置信源。
- 把结果确认类固定 `delay(250–400ms)` 替换为 `fx.waitState(pred, timeout)`（保留 `input_gap` 静默/剪贴板沉降等语义等待）；性能测量轮保持固定序列保证可比性。
- 输出 p50/p95、driver 调用数断言；性能趋势另列（不默认硬阈值），发布前人工看中位变化；`text_delivery_stalled` 等环境类通过 A2 的 ENV 分类。
**验收**：72/72 PASS（release 模式）、`cleanupFailures=0`、`clipboardRestoreFailures=0`、中位漂移在噪声内（±15% 复核）；merge perf 子项 ≤2 min。

### B3. L1 提速与分类
- 常驻只读 env helper（复用 `lib/sidecar.js` 模式或扩展持久 PowerShell helper，提供 foreground/idle/metrics/window/clipboard），替代每次辅助 PowerShell 冷启动；fixture reset 复用（先在部分用例 A/B）。
- `probe-cu-compare.mjs` 支持 `--arms plugin|official,plugin`、`--rounds`、`--sensitive-cases` 模式；merge 默认插件臂 17×1 + 5 敏感用例（`input_gap,paste,coordinate_click,drag,show_activate`）×3；官方臂仅 nightly 月度研究；`input_gap` 静默阈值参数化（merge 可用较短门槛，release/nightly 用完整门槛）。
- 分类修复见 A2；报告分离 `PASS/FAIL/ENV/known_limitation`。
**验收**：插件臂 17/17（51/51 在 3 轮模式）全过；merge 子项 ≤5 min；官方臂不再产出无解释 FAIL。

### C. CU 速度快赢（按依赖顺序；每项独立 commit 可回滚）
**C0 测量（先做）**：`evals/probe-plugin-perf.mjs` p50/p95/调用数/阶段耗时（M0 已埋点），新增 driver 调用数断言（离线/真机 stub 按版本分叉）；`DSH_CU_PERF=1` 可选阶段计时（默认零开销）。
**C1 `check_permissions` 有界超时**：`lib/observe.js` 的 `driverAccess()` 调 `cuaCall('check_permissions', {}, {timeoutMs: 2000})`（或 2500ms），超时返回 null、不写缓存、不误报权限低；保持 30s TTL 与只增注记语义；离线 stub 测挂起不堵队首。
**C2 `verifyLocal` 快路径与复用**：
- `lib/verifyLocal.js`：`pid` 已知且仅 `element` 谓词时直接 `get_window_state`，成功即窗口存在，失败回退原 `list_windows` 路径保持逐字段三态语义（含 untrusted/observation unavailable）；`elements_complete`/`truncated` 感知的限长（先 A/B 500/2000，未匹配且 `elements_complete=false` 返回 `unknown(observation_unavailable)`）。
- `lib/ops.js`/`lib/readback.js`：`expect_effect` 可接受 `observe_after`/读回已抓取的 `state/elements` 复用（窗口谓词 bounds 仍用 `list_windows` 或可靠数据）；`wait_for` 每轮 sleep 自适应 `max(pollMs,lastVerifyMs)`。
- 测试：`tests/tools.smoke.mjs` B1/B4 增加“只有 1 次 get_window_state、失败回退 list_windows、tree truncation → unknown、expect_effect 不再取树”等断言（并入现有计数）。
**C3 PTC 去冗余**：`lib/ptc/tool-app.js`/`lib/ptc/tool-core.js` 在显式 windowId + 身份缓存/策略充分且不涉及 `aumid:/path:` 名单时跳过 `list_apps`（保留 `APP_NOT_FOUND`/`WINDOW_NOT_FOUND`/`STALE_SNAPSHOT` 语义回退）；`listWindows` 不加 `list_apps`；`tests/ptc.test.mjs` 断言调用数。
**C4 密码扫描并行（安全敏感，最后做，需独立评审/测试）**：
- `lib/observe.js` 目标 hwnd 确定且缓存不命中时并行发起 sidecar 扫描与 `get_window_state`；`lib/passwordScan.js` + `tools/uia-password-scan.ps1` 返回结构签名（title + 元素数 + 每元素 role/label/frame/IsPassword 的 hash/摘要）及扫描结果；返回后计算 `passwordScanFingerprint` 校验签名一致才采用；不一致/失败/盲区 `hasUnverifiedTextEntry` → 同步重扫一次；缓存命中丢弃并行结果；stop/dispose 取消在途；`passwordScan:off`/非 Windows 零 spawn 不变。
- 验证：离线 fake sidecar（签名一致/不一致/缓存命中/超时/stop）；`tests/posture.smoke.mjs` H5；动态翻转 WinForms 夹具；`probe-safety-runtime` 13/13；`release-live` safety 13/13；全量 72 perf 对照（目标 observe 文本窗口 −0.2–0.4s，检查无安全性回退）。
- 若安全评审认为风险 > 收益：降级为只保留“预热并行 + 同步扫描”，不做结果并行（记录决策）。
**C5 第二批（M2 末尾或 M3，需测量支持）**：
- `B1 screen_observe(window_id)` 快路径：`lib/windowMap.js` 扩展保存最近 `{pid,title,app_name,bounds,at}`（仅预判/元数据回填，不参与动作绑定）；`lib/observe/target.js`/`lib/observe.js` 命中 + 0.87 `flatWindow` 时直接 `get_window_state`，任一失败/pid 不一致/HWND 复用/overlay 预判失败回退 `list_windows`；离线 stub 覆盖所有回退分支；快照仍必须由 `get_window_state` 建立。
- `C1 native JPEG`：`lib/observe.js` native 展示路径在 `screenshotFormatArg` 时传 `screenshot_format:'jpeg'`（质量默认/可评），zoom 仍 PNG；A/B 看视觉准确率/传输/延迟，模型 image token 不宣称降低；`imageDedup` 仍按编码内哈希。
- `G2 刷新合并`：`lib/actions.js`/`lib/readback.js`/`lib/verifyLocal.js` 合并 `refreshSnapshotState`/读回/observe_after/expect_effect 为同一动作后一次树（保持 `commitHistory`、`inputUnconfirmed`、`structural change` 清快照语义；逐条对照回执文案/测试断言）。
- `I2 max_depth 下推`：先在专用夹具比较 0.87 客户端 `depth<=d` 与驱动 `max_depth=d` 的集合等价性（注意 0.87 depth 排除匿名 wrapper 的新语义），确认后仅在 `v087`/fastMode 路径启用；`max_elements` 是否截断 walk 先测 50/250/600 × 32/120/600。
- `B2 list_windows 短缓存` 默认不做；只有 B1 后仍有成串读调用才按最小范围评估。
**验收（每个 C 项）**：`npm test` 42/1512 全过；`release-live` 81/81（专用会话）；perf default+ablation 3 轮 72/72（正确性/cleanup）且中位不退化（对照基线，记录变化）；0.52.13 兼容路径 `verify_state`/driver zoom/CLI 回归不退化。

### D. 输入所有权 Phase 1a（默认安全修复，可与 M1 并行设计、M2 实施）
**文件**：`lib/foreground.js`、`lib/cua.js`、`lib/actions.js`、`lib/inputGap.js`、`lib/backgroundInput.js`、`lib/privateDrag.js`、`lib/receipt.js`、`tools/background-input.ps1`（`InputIdleMs` tick 修复/活动探针）、`lib/pipeline.js`（如需要挂接前检）、新增纯函数活动判定模块（如 `lib/activity.js`，无副作用、可 fake clock/状态注入）。
**改动**：
1. **前台 CAS 恢复**：`foreground.js` 恢复 `previous_fg_hwnd` 前只读比较当前前台；若用户/外部已切走，跳过恢复并回执 `foregroundPreempted/userPreempted`，保留用户窗口。`previous_fg_hwnd` 的 hex 归一化保持。
2. **`foreground_changed` 抢占映射**：0.87 回执/`normalize.js`/`cua.js` 把 `foreground_changed` 标为 `possibly_sent + foreground_preempted`；不自动重试；`deliveryMode:auto` 不再把它当普通 warning 继续后续步骤；保持 `not_sent/possibly_sent/unverifiable` 不变。
3. **去重复恢复**：`actions.js` 私有拖拽 helper 返回后不再无条件再次 `bring_to_front(previous)`；统一由 helper CAS + 回执字段。
4. **InputIdleMs tick 修复**：`tools/background-input.ps1` 中 `GetLastInputInfo` 非单调（`dwTime` wrap/相同 tick）处理：双读/单调化/异常返回 unknown，不钳成极大空闲（避免 fail-open）；离线 stub/真机对照。
5. **活动探针与自有注入账本**：纯函数 `activity` 判定（session/desktop/secure、foreground、focus、geometry、idle、own injection window）；读取尽量复用低成本只读 helper（先测一次性 `probe` 开销，必要时只读常驻 sidecar；不占 driver 串行队列）；记录自己 `SendInput`/B1 触碰的注入时间账本（仅内存标量/哈希，不存内容），避免自己的输入造成误判。
6. **自动升级点复查（Phase 1b 灰度/拍板）**：在 `cua.js`/`foreground.js` 的 L1→L2/L3 升级与显式 foreground 发送前做活动/前台/几何复查；无外部用户活动时沿用自动路径；外部用户活跃/前台被抢则 `not_sent` 拒绝 + `reobserve`。先用内部对照/feature 开关灰度（不暴露新的用户配置键），A/B 后决定默认收紧；回滚采用 revert/内部开关。
7. **激活/启动入口**：`computer_activate`/`app_launch(bring_to_front)` 纳入活动/外部前台检查（不改 `systemInput` 文档契约；后续若要显式策略再评估嵌套 `autonomy.focusPolicy`）。
8. **B3 外部移窗分类**：`backgroundInput.js` 对 `window_changed_externally` 区分用户抢占（释放/报告/让出）vs 清理失败（才登记 `inputCleanupSuspect`）；保持 `stop/resume` 硬锁存。
9. **回执与文案**：`receipt.js` 增加标量 `foregroundBefore/After`、`realPointerMoved`、`userPreempted`；修正 `tool-defs/actions.js` 虚拟光标说明；文档/测试同步。
**测试/验收**：
- 离线：`tests/delivery.foreground.mjs`（CAS 不恢复用户新前台、抢占不重试）、`tests/delivery-chain.smoke.mjs`（foreground_changed）、`tests/system-input.test.mjs`、`tests/background-input.test.mjs`（tick/外部移窗）、`tests/runtime-state.test.mjs`（注入账本/清理）、新纯函数单测（可并入现有或新套件并同步计数）。
- 真机：扩展 `evals/probe-external-input.mjs`（输入前/门禁后外部输入、前台切走、B0–B3 键盘活动、外部移窗）1 轮/3 轮；专用测试会话 `release-live` 81/81、`probe-safety-runtime` 13/13。
- 验收指标：用户前台被恢复覆盖 0；外部输入抢占后不发送/不重试；无外部输入时 automation 成功率不下降（A/B 记录）；p95 延迟增量可测且可接受。

---

## 6. M3 — 进程内协调器、拟真 natural、CU 第二批、PTC A/B（第 3–6 周）

### E1. InputCoordinator Phase 2（进程内）
**新增/修改**：新增纯状态机模块（如 `lib/inputCoordinator.js`，不引入新依赖）、与 `lib/pipeline.js`/`lib/cua.js`/`lib/foreground.js`/`lib/actions.js`/`lib/ops.js`/`lib/ptc/*`/`lib/batch.js`/`lib/backgroundInput.js`/`lib/privateDrag.js` 接线；`lib/runtimeState.js` 存 per-Agent opSeq/租约引用；`lib/trajectory.js` 仅记录 lease/preempt 标量事件（不记内容）。
**协议**：
- `real-input lease`（独占）+ `target lock (pid,windowId)` + `clipboard lease`（粘贴相邻）；读操作不加独占；自有注入账本；`leaseId/owner/scope/target/mode/priority/ttl/heartbeat/preconditions/state/recovery`（细节见 [02](02-input-contention.md) §3.2）。
- 顺序：现有 `guard → policy → repeat` 之后再 acquire；`stop` abortEpoch 拒绝全部等待者；用户活动撤销 pending；非幂等 `possibly_sent/preempted` 不重试；`batch`/PTC 每步重新检查；TTL 不跨模型轮次；失败/冲突返回结构化 `INPUT_LEASE_BUSY/USER_ACTIVE/USER_PREEMPTED`（`not_sent`，保留快照与批准缓存）。
- 先 observe/log-only 模式记录冲突与潜在拒绝，再按门禁逐步 enforce；不新增默认配置键。
**测试**：新 `tests/input-coordinator.test.mjs`（或并入现有系统输入/运行时套件，决定后同步 `tests/docs.facts.json` 与文档计数）；fake clock 覆盖：同目标互斥/不同目标并行/优先级/TTL/心跳/孤儿清理/stop 取消/用户活动撤销/自有注入不误判/possibly_sent 不重放；扩展 `probe-external-input.mjs` 双 Agent、跨目标、驱动与 sidecar 并发；指标：冲突率/等待 p95/孤儿 lease 0/错目标 0/重复提交 0。
**决策点**：enforce 范围（先真实输入/privateDrag/paste；B0–B3 后续）与默认收紧采用 A/B 数据确认；若回滚保留旧路径开关（内部）。

### E2. `cursorMotion: natural`（拟真 P0/P1）
**新增/修改**：新增纯函数模块 `lib/motion.js`（轨迹规划/seed PRNG/采样/参数，无 I/O）；`lib/config.js` `cursorMotion` 枚举加 `'natural'`（不增 39 键）；`lib/human.js`/`lib/actions.js` 仅在确定前台真实指针路径接入；`tools/private-drag.ps1` 接受曲线参数（保留 6px 阈值/清理/锁存）；`lib/receipt.js`/`status` 明示档位与通道范围；`docs/CONFIGURATION.md`/`docs/TOOLS.md`/`docs/WINDOWS.md`/`docs/TESTING.md` 同步。
**范围**：
- 轨迹规划核心：Fitts 时长（初值 Tmin 120ms, b 130ms/bit, Tmax 900ms）+ minimum-jerk + 轻弧线（≤24px）+ AR(1) 速度相关噪声 + 小概率过冲修正；终点精确；默认 2–3 点、硬顶 ≤600ms、点数 ≤5、可取消；seed = FNV-1a(session/agent/opSeq/pid/windowId/目标坐标)，测试可覆盖 seed + 注入时钟；
- 点击驻留 30–90ms 等 `caps.clickHold` 实测支持后启用；双击不拆 click；键盘/滚动等上游驱动时序能力，不在插件层按字 sleep/拆调用；
- `fastMode:balanced`、`cursorMotion:off/auto`、后台/UIA/PostMessage/from_zoom 路径不拟真；`natural` 显式 opt-in，默认不变；文档声明“非全通道拟真/不保证任何检测结果/仅授权合规场景”。
**测试/验收**：纯函数单测（同 seed 同轨迹/终点精确/单调/上限/点数/无副作用）；`tests/human.click.mjs` 扩展 H4/H5（`natural` 前台移动次数上限/后台 0 次/off 0 次/fastMode 降级）；`tests/action-bounds.mjs` D11 系列；真机 A/B 在专用会话用少量坐标/拖拽任务对比延迟与成功率（每动作增量与 04 SLO 对照）；不改 `inputGapMs`；不测检测规避。

### E3. CU 第二批
- 完成 C5 的 `B1 observe(window_id)`、`C1 native JPEG`、`G2 刷新合并`、`I2 max_depth` 等价验证/启用（受 `caps`/配置门控，默认行为仅在验证后按小步 PR 合入）。
- PTC `getState`/`listWindows` 快路径已属 C3；`PTC run_code` A/B 见 F1。
- 可选：`D2 无文本输入跳过密码扫描`仅当跨框架认证（WPF/WinForms/WinUI/Win32/Chromium/Office）通过才做，否则保持“总是扫”；不建议。
- 基线记录：`probe-plugin-perf` 保持 72/72、p50/p95、driver 调用数；100 次/真实窗口大树的阶段数据进 EVIDENCE。

### F1. PTC `run_code` 真实模型 A/B（研究预算，非默认）
- 新增/复用 eval 脚本（扩展 `evals/probe-enhancements-ab.mjs`/`probe-cache-ab.mjs` 或独立 `evals/probe-ptc-ab.mjs`）：固定路由 `opencode-go/deepseek-v4.1-flash`（key 运行时读本地配置、不打印/不落盘）、固定 WPF fixture 任务集与中性提示、两臂交替顺序、n≥3（最好 5）；对比 dispatcher 默认臂 vs `ptcBridge:on` 的 `run_code` 臂：steps/calls/wall/prompt/cache/billable tokens、成功率、重复提交、错误类型。
- 预算上限（单次运行费用/超时/token 上限）；失败样本如实记 EVIDENCE；**不改默认 `ptcBridge:off`/工具面/提示默认**；若明确正向，再单独评审是否增加文档/预设/提示（不自动默认化）。
- L2：调整 `probe-cu-compare-model.mjs` 调度与分类（A2 之后）：夜间插件臂每周 1 轮、官方臂月度、双臂/综合任务月度或按需；报告 JSON 解析告警；不阻塞 PR/merge/release（除非宣布发布门禁另行决定）。

### G1. 夜间轮转、CI 与测试环境落地
- `evals/gate.mjs --tier nightly` 实现 Day A/B/C 轮转（本地状态账本 gitignored；每项最长间隔/上次运行时间）；`GATE_FULL=1`/`gate:full` 强制全量。
- `.github/workflows/ci.yml`：加 npm cache、离线并行/分片（保持 Ubuntu 只能跑离线/check；不假装 Windows 真机）；`windows-selfhosted.yml`（若使用）改为调用 gate runner/桌面锁，明确专用测试会话前置，不把 `verify-runtime` exit 2 静默转 notice。
- 专用 Windows 交互式测试会话/测试机 runbook（`MAINTAINING.md`/`docs/TESTING.md`）：独立测试账号/桌面、无用户 Notepad/T3 前台锁/剪贴板监听，固定 DPI/显示；测试前预检 driver version/SHA/daemon/NO_NOTEPAD/前台/输入空闲；会话级串行锁。不修改用户日常 profile。
- 统一报告 schema/目录约定：所有 runner 输出 JSON 到 `%TEMP%`/gitignored；`evals/FLAKY.md`（或 json）记录已知 flaky（`ptc_typeText`/`background_text` 高负载、`input_gap`/`drag`/`paste` 外部输入、官方后台点击/前台锁等）及 owner/到期日。
- 质量闭环：`oracle-mutation` 全量基线（37 条可变任务）周/月运行；离线覆盖率棘轮（Node V8 coverage 或 c8，核心 `lib/` 不降 >1%）；golden 汇总比较（预期 PASS 变 SKIP/ENV/FAIL 检测；耗时单列不设硬阈）。

---

## 7. M4 — 长线/按需（第 2–3 月+）

1. **输入跨进程协调**：只有在明确多实例/官方 CU 共存场景且宿主愿意提供/接入会话级 broker 时立项；定义命名管道/锁文件/心跳/`pid+startTime`/孤儿清理/fail-closed；无 broker 前不宣称跨进程互斥；继续保留“只启用一套 CU”提示与单实例检测。
2. **`autonomy.focusPolicy` 嵌套配置**：若需要显式 `deny` 激活或 `unattended` 放宽模式，在 Phase 2 数据后评审添加嵌套子键（不增顶层 39；必须补 config plumbing/facts/docs/tests）；默认策略与兼容需要在发布说明明确。
3. **B2/B3 长期策略**：安全/产品评审 `BlockInput`/`ClipCursor`/移窗是否降级为专用环境实验或弃用；默认继续 off，不做隐性放宽。
4. **驱动上游请求**：`get_window_state` 真正短路 walk 的 revision/`since`、ROI/裁剪参数、`run_steps` 安全集成、`hover(path,duration)`/`type_text` 键盘时序、`clickHold` 实测/`capture_id` 复用研究；跟踪在 ROADMAP/EVIDENCE，不绕过插件守卫。
5. **PTC/键盘拟真与 fastMode 默认化**：仅在有驱动参数 + 多任务/多模型真实数据证明 billable/步骤不劣化、无安全回归后讨论；默认继续 `fastMode:off`、`ptcBridge:off`。
6. **正式发布**：版本 bump、CHANGELOG、文档同步、干净提交上全量 `gate:release` + 条件 canary/L1 插件臂，取得用户明确发布授权后才 tag/npm publish/部署；本规划不自动触发。

---

## 8. 文件改动地图（便于拆分 PR/评审）

| 工作流 | 主要修改/新增文件 | 测试/文档 |
|---|---|---|
| A 测试真值/清理 | `evals/lib/release-phases/notepad.mjs`、`evals/lib/common.ps1`、`evals/{setup,cleanup,simulate,oracle}/*.ps1`（catch/退出码审计）、`evals/verify-oracles.mjs`、`evals/probe-cu-compare.mjs`、`evals/probe-cu-compare-model.mjs`、`evals/probe-plugin-perf.mjs`、`evals/lib/host-probe.mjs` | `tests/eval-safety.mjs`（或新契约单测，计费同步）、`docs/TESTING.md`、`evals/README.md`、`PUBLISH.md`、EVIDENCE 新节 |
| A3/B4 门禁/环境 | 新增 `evals/lib/gate-core.mjs`、`evals/gate.mjs`、`evals/lib/desktop-lock.mjs`、`tests/run-suites.mjs`、`package.json` scripts；`.github/workflows/ci.yml`/`windows-selfhosted.yml` | `tests/package-manifest.test.mjs`、`tests/tasks.check.mjs`/`docs.check.mjs` 校验、`PUBLISH.md`/`MAINTAINING.md`/`VERIFICATION.md`/`docs/TESTING.md` |
| B1 oracle 提速 | `evals/lib/common.ps1`、`evals/verify-oracles.mjs`、新增 `evals/lib/verify-host.ps1`（批处理）、`evals/setup|cleanup|oracle|simulate`（如需等待/清理调整） | `tests/tasks.check.mjs`、EVIDENCE（前后耗时/结果对照） |
| B2/B3 L1/perf 提速 | `evals/lib/cu-compare-fixture.mjs`、`evals/probe-plugin-perf.mjs`、`evals/probe-cu-compare.mjs`、`evals/lib/cu-compare-plugin.mjs`/`official.mjs`（如需 helper） | 现有 evals 探针/报告、`evals/README.md` |
| C CU 快赢 | `lib/observe.js`、`lib/observe/target.js`、`lib/windowMap.js`、`lib/verifyLocal.js`、`lib/ops.js`、`lib/readback.js`、`lib/actions.js`、`lib/ptc/tool-app.js`、`lib/ptc/tool-core.js`、`lib/passwordScan.js`、`tools/uia-password-scan.ps1`、`lib/config.js`（capture options?不新增键随驱动能力） | `tests/tools.smoke.mjs`、`tests/ptc.test.mjs`、`tests/posture.smoke.mjs`、`tests/observe.*`、`evals/probe-plugin-perf.mjs`、`evals/probe-safety-runtime.mjs`、`docs/DRIVER-SDK.md`/`TOOLS.md`/`ERRORS.md` |
| D 输入所有权 | `lib/foreground.js`、`lib/cua.js`、`lib/actions.js`、`lib/inputGap.js`、`lib/backgroundInput.js`、`lib/privateDrag.js`、`lib/receipt.js`、`lib/pipeline.js`、`lib/runtimeState.js`、新增 `lib/activity.js`/`lib/inputCoordinator.js`、`tools/background-input.ps1`、`lib/tool-defs/actions.js`、`lib/config.js`（仅后续 focusPolicy 如获批） | `tests/delivery.foreground.mjs`、`tests/delivery-chain.smoke.mjs`、`tests/system-input.test.mjs`、`tests/background-input.test.mjs`、`tests/runtime-state.test.mjs`、`tests/input-coordinator.test.mjs`（如新增同步计数）、`evals/probe-external-input.mjs`、`docs/AUTONOMY.md`/`WINDOWS.md`/`BACKGROUND-INPUT.md`/`CONFIGURATION.md` |
| E 拟真 natural | 新增 `lib/motion.js`、`lib/config.js`（枚举）、`lib/human.js`、`lib/actions.js`、`lib/receipt.js`、`tools/private-drag.ps1`（曲线参数） | `tests/human.click.mjs`、`tests/action-bounds.mjs`、新增纯函数单测（计费/文档同步）、`docs/CONFIGURATION.md`/`TOOLS.md`/`WINDOWS.md`/`TESTING.md` |
| F PTC A/B/L2 | `evals/probe-cu-compare-model.mjs`、新增/扩展 `evals/probe-ptc-ab.mjs`（或 `probe-enhancements-ab.mjs`） | 报告 `%TEMP%`/EVIDENCE、`docs/CU-COMPARE.md`/`TESTING.md` |
| G 治理 | `evals/oracle-mutation.mjs`（已有）、覆盖率脚本/配置（新增或 evals 工具）、`evals/FLAKY.md`/gate manifest/ledger | docs/TESTING/MAINTAINING/VERIFICATION/EVIDENCE |

**计数约定**：早期改动优先把断言并入现有套件以保持离线 42 套 / 1512 项与 `docs.facts.json` 稳定；若新增独立套件（`input-coordinator`/`motion`/`gate-contract`），必须同步更新 `tests/docs.facts.json`、`docs/TESTING.md`、`VERIFICATION.md`、`docs/store-evidence.md`（以及 README/verification 中涉及离线数）并在同一提交完成；`25 工具 / 39 顶层配置键`不变（`cursorMotion` 为既有键枚举扩展；未来 `focusPolicy` 仅嵌套不增顶层计数，仍需 plumbing 测试）。

---

## 9. 风险与回滚矩阵

| 改动 | 主要风险 | 缓解/回滚 |
|---|---|---|
| release-live Notepad 自清理 | 误关用户 Notepad/标签 | 仅关本次新启动且精确 PID/HWND；复用进程不关标 residual/dirty；用不可变记录验证；单测与手动复核 |
| ENV/严格退出码 | 短期暴露历史被掩盖脚本 bug；某些环境误报 FAIL | 先单任务/子集试跑；显式预检白名单；FAIL 不重试；保留原 ENV 原因与报告；逐步启用 strict-env |
| gate-core/分层 | 漏掉非代表任务的回归 | coverage.json/hotspot 绑定校验；全量 41 nightly/release；改动 evaluator 任务触发对应任务+mutation；每月全量审计 |
| oracle 批处理 | PowerShell 进程内状态残留/exit 语义改变 | 先 5 任务逐字段对照；保守 3 次/任务；保留外层超时/taskkill；cleanup 放 finally；失败回退原逐进程 |
| 密码扫描并行 | 漏标密码/扫描与树不同步 | 结构签名强校验+不一致同步重扫+盲区重扫；`posture.smoke`/dynamic flip/safety 13/13/release-live；不通过则退化为仅预热并行 |
| verifyLocal 快路径/expect_effect 复用 | 三态语义变化（窗口不存在/unknown/unsatisfied） | 逐字段回退 old path；B1/B4 stub 分支全覆盖；0.52 verify_state 分支不触碰 |
| 输入 CAS/活动检查/Coordinator | 误让出降低成功率；自己的输入被误判；lease 泄漏阻塞 | 自有注入账本+只读探针；fake clock 全分支；observe→enforce 灰度；TTL/stop 清理；A/B 对照；保留旧路径开关/revert |
| natural 拟真 | 延迟/误点/flaky/跨通道不一致 | opt-in 默认不变；≤600ms/2–3 点/可关/fastMode 禁用；纯函数+固定 seed；先只指针通道并明示；A/B 后才考虑扩展 |
| PTC A/B / 模型调用 | 费用/额度/数据泄露 | 预算/超时硬顶；key 仅子进程 env 不落盘/不打印；报告脱敏；不进阻断；单次研究性运行 |
| 专用测试会话/夜间轮转 | 环境差异导致结果不可比/漏测 | 固定 OS/驱动 SHA/DPI/会话；环境进报告；每项最大间隔账本；每月全量；`GATE_FULL=1` |
| 合规文案/能力 | 被误解为检测规避 | 文档/回执禁用词；只采纳自然交互/HITL/官方 API 优先；验收不测检测规避 |

---

## 10. 执行 Gate（每阶段必须通过才进下一步）

- **Gate 0（M0 完成）**：基线/埋点/报告 schema/锁脚本可运行；无产品行为变更。
- **Gate 1（M1 完成）**：`gate:merge` 在专用会话通过（0 FAIL/0 ENV/0 dirty），耗时符合目标；`release-live` 后无需人工关 Notepad；`verify-oracles --strict-env` 语义契约测试通过；L1/L2/perf 分类修复；`npm run check`/`npm test` 全过；docs/EVIDENCE 更新（仅写实际结果）。
- **Gate 2（M2 完成）**：CU 快赢逐项回归通过；`release-live` 81/81、release-live 后接 `verify-oracles` 无人工；perf 72/72 且延迟/调用数有记录；输入 Phase 1a 合成抢占探针通过（0 抢回、0 重复）；`npm test` 42/1512（或同步后的新计数）全过。
- **Gate 3（M3 完成）**：InputCoordinator 离线/并发/stop/用户抢占测试通过；`natural` 单测/可复现/延迟预算达标且 A/B 通过；PTC `run_code` A/B 报告完成；nightly 轮转首轮跑通且每项耗时/账本正确；无 flaky 新增（或已登记）。
- **Gate 4（正式发布前，另行授权）**：干净 bump 提交上 `gate:release` 全量（oracle 40/41+t13 SKIP、perf 72、release-live 81、CLI runtime 18、pack）、必要 canary/L1 插件臂/宿主探针；docs/CONFIG/CHANGELOG/VERSION 同步；取得用户明确发布授权后才 tag/publish/部署。

---

## 11. 建议的提交拆分（不自动提交/推送；仅在授权时）

1. `test-infra: 修复 release-live Notepad 自清理与测试 ENV/退出码真值`
2. `test-infra: 新增 gate-core manifest、分层门禁与离线并行 runner`（含 PUBLISH/TESTING/README 文档）
3. `test-infra: oracle 批处理/惰性加载与 perf/L1 分类与提效`（可拆 2–3 个提交）
4. `perf: CU 快赢（权限超时、verifyLocal 快路径、PTC 去冗余、埋点）`
5. `fix: 输入所有权 Phase 1a（前台 CAS/抢占/tick/重复恢复/活动复查）`（+ 可选 Phase 1b 单独）
6. `perf: 密码扫描并行（结构签名校验）`（独立安全评审）
7. `feat: 进程内 InputCoordinator`
8. `feat: cursorMotion natural（opt-in）`
9. `perf: observe(window_id) 快路径 / native JPEG / 刷新合并 / max_depth 验证`（按项拆）
10. `eval: PTC run_code A/B 与 L2 夜间调度`
11. `docs: 证据/兼容/配置/文档计数同步` + 后续治理
> 每个提交前跑对应最小门禁：离线改动 `npm test`/`npm run check`；产品真机改动 `release-live`/相关 probe；尽量小步提交便于 revert；EVIDENCE 只在真实运行后追加。

---

## 12. 立即开始清单（建议第一周执行顺序）

1. 建立专用测试会话/桌面锁 runbook 与 `evals/lib/desktop-lock.mjs` 草案；记录 M0 基线（不重跑全量 oracle）。
2. 修 `evals/lib/release-phases/notepad.mjs` 自清理（先做，解除连跑阻塞）。
3. 实现 A2 分类/退出码/重试/resume 的离线契约与 PowerShell catch 审计（可在分支逐脚本；先不启用 strict-env 阻断，用一次子集/全量对照确认）。
4. 实现 A3 gate-core manifest + `evals/gate.mjs`（PR/merge 先可用；nightly/release 配置落地）；跑一次 `gate:pr` 和专用会话 `gate:merge` 对照耗时。
5. 并行推进 D1 Phase 1a（CAS/foreground_changed/去重复恢复/tick/活动复查纯函数与离线测试）；C0/C1（`check_permissions` 限时、verifyLocal 快路径设计/stub 测试）；B1 PS 惰性加载的先导测量。

---

## 13. 明确不在本规划首期范围（避免范围膨胀）

- 不修改 25 工具 schema、不新增顶层配置键、不改变默认驱动 0.87.0、不自动升级 0.88.0。
- 不默认开启 `natural`/`fastMode`/`batchMode`/`ptcBridge`/`backgroundInput`/`syntheticPointer`/`anchoredInput`。
- 不删除全量 oracle/L1/L2/安全测试；不把检测规避/反检测浏览器/指纹/CDP 隐藏/CAPTCHA 解决列入产品。
- 不实现跨进程 broker、`autonomy.focusPolicy`、`run_code` 默认化、fastMode 默认化、键盘逐键拟真——这些需要 Phase 3/4 的数据与单独拍板。
- 不执行 tag/npm publish/部署；正式发布仍需另行授权。
