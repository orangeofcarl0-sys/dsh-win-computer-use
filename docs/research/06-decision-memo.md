# 06 — 关键决策展开：从插件语义与根治角度的建议

> 日期：2026-12-29｜状态：**决策建议（研究延伸，未实施）**｜配套：[00 综合](00-synthesis.md)、[01 测试审计](01-test-suite-audit.md)、[02 输入所有权](02-input-contention.md)、[03 拟真轨迹](03-human-like-motion.md)、[04 CU 速度](04-cu-speed.md)、[05 测试策略](05-test-strategy.md)、[07 实施规划](07-implementation-plan.md)。
> 目的：把 [00 综合 §10](00-synthesis.md) 的 8 个待拍板问题展开为「根因 → 语义约束 → 选项 → 推荐 → 默认行为/配置影响 → 验收与回退」，避免用症状补丁换取表面变快。

---

## 1. 先立判据：本插件的语义不变量与根治视角

任何决策先过以下 10 条语义约束（违反其一就不是根治）：

| # | 语义不变量 | 具体含义（代码/文档事实） | 对决策的含义 |
|---|---|---|---|
| S1 | **零审批无感自治默认** | 默认 `autonomy.mode: auto`，不弹窗询问；只有密码框自动输入是唯一内容级硬拒绝；极危模式仅注记不阻断；询问是 opt-in (`guarded`/`systemInput:ask`) | 不能用“默认多弹确认”解决输入竞争；用户优先应靠自动检测、让出、结构化拒绝与可恢复观察，而不是增加默认审批 |
| S2 | **后台优先的投递阶梯与失败语义** | `deliveryMode:auto`：L1 后台（UIA/PostMessage）→ L2 前台（激活-动作-恢复）→ L3 `bring_to_front`（绕前台锁）；回执区分 `not_sent`/`possibly_sent`/`unverifiable`；未确认≠成功；非幂等动作不自动重试 | 收紧 L2/L3 属于**语义变更**（从“尽量成功”到“尽量成功且不抢用户”），要明确拍板；但前台 CAS 恢复、抢占分类、`possibly_sent` 不重试属于**修正既有语义缺陷**，应默认修 |
| S3 | **per-Agent 快照与进程级副作用的边界** | `RuntimeState` 按 Agent 隔离（快照/TTL/guard/repeat/passwordScanCache），但真实输入面、剪贴板、窗口几何、`sessionGeneration`、`inputCleanupSuspect` 是进程/桌面级共享 | 缺失的是“跨 Agent 的写互斥/真实输入租约”；租赁状态不能放 per-Agent，读操作不加独占锁，目标锁键必须是精确 `(pid,windowId)` |
| S4 | **安全默认与硬保护** | 密码硬保护；`hostWindowGuard` 宿主窗口保护；`stop` 锁存；快照 TTL；`actionGuard`；`inputCleanupSuspect` 全局锁存；`allowedApps`；`systemInput` 策略；`realPointer` 限制；清理只按精确 PID/HWND，禁止按进程名杀 | 任何提速/拟真/测试裁剪不得绕过这些；清理语义是不可削减红线；用户桌面优先不是“新安全边界”，而是与这些同级的运行不变量 |
| S5 | **默认行为与配置面稳定** | 25 工具、**39 顶层配置键**、默认 `cursorMotion:auto`、`inputGapMs:0`、`fastMode:off`、`batchMode:off`、`backgroundInput/syntheticPointer/anchoredInput:off`、`ptcBridge:off` 等；工具 schema 与默认值默认不变 | 决策优先复用现有键/枚举（如 `cursorMotion:natural`）、内部实现不暴露新配置；确需嵌套配置须有明确收益与三向 plumbing/docs/facts 同步 |
| S6 | **驱动版本能力边界** | `serializeMcp` 0.79+；`typeTextPreflight` 0.85+；0.86 整合工具面；0.87 无 `verify_state`/本地验证、`hover`、`screenshot_format`；0.52.13 为兼容基线、其余按理论支持 | 所有优化按 `caps` 门控并保留 0.52.13 回退测试；0.87 的 MCP 单队列串行是硬约束，不能设计依赖“并发 driver 调用”的方案 |
| S7 | **状态机与幂等优先** | `sessionGeneration`/stop 锁存/重复点击抑制/仅 ENV 可重试/不盲目重试 paste/type/click；`unknown` 永不等于成功 | 输入协调器/测试重试都必须遵守同一原则：只重试可证明无副作用者；`possibly_sent/preempted` 不自动重放 |
| S8 | **观察/验证真相与证据纪律** | `screen_observe` 新鲜快照；本地 verify 三态（含 `untrusted_source`/`null`）；`docs/EVIDENCE` append-only；`SKIP/ENV/dirty != PASS` | 测试“变快”不能以把 ENV 写成通过、把 FAIL 归成环境、少跑却记录全绿为代价；先修证据真相再裁剪 |
| S9 | **默认零开销、opt-in 增强** | 未启用的 helper/feature 零 spawn/零 I/O；`fastMode` 只压缩输出不改变安全/默认；`visualEnhance`/`backgroundInput`/`batchMode`/`ptcBridge` 默认 off | 拟真、活动探针、输入租约、测试优化都必须是“默认不拖累核心路径”；只有安全修复可在默认路径加入极廉价开销 |
| S10 | **可复现与可解释** | 离线可测试、纯函数优先、确定 seed/fake clock、日志脱敏、报告口径固定 | 拟真/租约/测试优化都要有确定性核心与可测状态机；没有可测状态机的“聪明调度”不应进入默认路径 |

**根治 vs 症状的判别**：
- **症状补丁**：加长超时/多等 sleep、默认加确认弹窗、把失败测试移出 CI 但记录为 PASS、用“再加一个 try/catch 吞掉”、把轨迹抖动调大、禁止所有前台/所有并发。
- **根治**：把混在一起的语义层拆开（插件契约 vs 评测自证 vs 研究对比；读 vs 写；虚拟光标 vs 真实输入；ENV vs FAIL；能力 vs 时机），在资源边界建立统一状态机/协议，用最小必要 API 和可测不变量约束，再按风险分层降频。

---

## 2. 决策 D1：测试门禁是否采用四层分级，merge 用 gate-core 16 条？

### 根因
- 当前把四种性质完全不同的验证绑成一个“全量”心智：① 离线契约（秒级）；② 插件真机契约（`release-live` 81/秒级分钟）；③ 评测任务/oracle 自证（AC2 41 条/15.8 min，**不经过插件/驱动**）；④ 研究对比（L1/L2/真实模型 A-B，高方差、分钟到小时）。用同一频次跑四层，导致每次门禁占用桌面一个多小时。
- 不是“测试太多”，而是**测试风险频率不匹配**：评测脚本几个月不变，却每天跑全量 AC2；模型对比是研究测量，却成为默认切换阻断。

### 建议
**采用四层；merge 用 gate-core 16；全量 41 保留 nightly + release（非删除）。**
- 不是按“看起来重要”挑 16 条，而是按**风险等价类代表**覆盖：`sec01–04`（密码/白名单/TTL/stop-resume 安全四类）、`t01/t05`（Notepad 保存/编码）、`t11`（Paint 像素/ROI）、`t14/w01/combo01`（Excel/Word/PPT/OOXML 与多应用链）、`t15/t16/t18`（Explorer/本地浏览器表单/本地下载 hash）、`t20`（原生对话框链）、`p01`（canvas 像素坐标）、`a11y01`（纯键盘/UIA 名称）。并在 `coverage.json`/`tasks.check` 中绑定代表关系，由测试验证“每个 hotspot 至少有代表或夜间覆盖”，防止以后漂移。
- **触发式补全**：改动 `evals/tasks|setup|oracle|cleanup|simulate|variants/<id>` → 只跑对应任务 + `oracle-mutation --tasks`；改 `lib/driver/**` → 代表版本 canary + L1 插件臂 + perf default 3 轮；改 `lib/policy.js`/安全 → 永远已经包含 `sec01–04` + `release-live safety`；改 `index.js`/dispatcher → host 探针。
- **判定规则**：merge `FAIL/ENV/dirty` 任一非零阻断；release 0 FAIL/0 ENV/0 dirty，`t13` SKIP 允许且必须明示；nightly 红项开 issue，阻断下一次 release，不阻断 PR；`t13` 真实网络任务从默认门禁移到 nightly/手动（它 `ac2:none` 且永远 SKIP，只保留任务文件/覆盖率引用，不删除任务）。

### 语义与根治理由
- `EVAL` 自证与 `PLUGIN` 契约分离：oracle AC2 的失败说明评测脚本本身无效，不说明插件行为；它应在脚本改动时立即跑、每晚全量跑，而不是每次改插件都跑 15.8 min。
- 保留 `sec01–04` 在 merge 是 S4 安全红线；全量保留 release 维持证据纪律；不是用速度换质量。
- 与 `zero-approval/默认稳定` 一致：门禁改动不改产品默认行为。

### 决策边界/回退
- 若你更保守，merge 可先跑 `gate-core 16 + perf default 1 + release-live`，nightly 全量；**不建议**把全量 41 从 release 拿掉。
- 若 16 条仍有 ~6.6 min 影响日常，可进一步按变更路径跑子集（例如只改 `docs/**` 不跑桌面）；但 merge 默认保留 16。
- 需要同步更新 `PUBLISH.md` §3（明确两档：merge vs release）、`evals/README.md`、`docs/TESTING.md`；`gate:release` 仍按“用户明确发布”才跑，不自动 tag/publish。

---

## 3. 决策 D2：是否立即修测试真值与清理缺陷？

### 根因
1. **清理不拥有自己的进程**：`release-live` notepad 阶段 “cleanup 恒 true、不关 Notepad” 与插件核心语义（清理只按精确 PID/HWND、必报 dirty）相违背，导致连续门禁被自己的测试残留阻断（TabState backup 见到任意 Notepad 就 ENV）。这不是小不便，是测试把自己的清理责任外包给人。
2. **错误分类把 bug 藏起来**：setup/cleanup/simulate/oracle 的 catch-all `-EnvError` 把脚本 bug 归到环境；`verify-oracles` ENV exit 0；L1/L2 完成即 exit 0；perf 无 ENV 类。结果既有假绿也有假红（官方前台锁当 FAIL、模型超时当 ENV）。
3. **测试没有状态机边界**：测试等待仍在依赖固定 `delay`/窗口标题/人为不关窗，而非“状态谓词 + 精确资源所有权”。

### 建议（P0，立即做，与门禁分级独立）
1. **`release-live` 自清理**：启动前记录已有 Notepad 进程/窗口；若本次创建了新 PID/窗口，在 finally 中按**精确 HWND/PID** 关闭全部属于本次测试的窗口（现代 Notepad 可能一进程多窗口/标签，需要枚举并逐个 Close，核验 `LIVE-E2E-*` 窗口/进程残留=0）；若复用已有用户 Notepad 进程则禁止自动关闭，记 `residual/ok=false/dirty`（门禁前预检应已避免）。当前 `notepad-tabs` 等已有经验可复用；PowerShell 路径支持 `DSH_POWERSHELL/S4_POWERSHELL`；角色匹配补英文 `Document/Edit`。
2. **统一错误真值**：
   - PowerShell 脚本约定：`0` 通过、`1` 断言/脚本逻辑失败（FAIL）、`2` **仅在显式环境探测失败**时使用（ENV）；所有普通 `catch` 默认归 FAIL，除非调用明确的环境分类函数。
   - `verify-oracles` 删除 `envBlocked` 关键词正则二次判断（由脚本显式 `env:true` 决定）；新增 `--strict-env`（ENV 退出 2/3），默认门禁使用；报告保留 `summary.json` 作为 CI 判定依据，禁止 `tail/grep` 判绿。
   - L1：新增 `FOREGROUND_DENIED` → `ENV(foreground_lock)`；官方 `background_click` WPF 计 `known_limitation`；`combineVerdicts` 混合 PASS+ENV 不再返回 PASS（改 `PARTIAL/ENV` 或独立计数）；加 `--strict`（FAIL→1、ENV→2）。
   - L2：`MODEL_TIMEOUT` 独立类别（不自动算 ENV）；`modelEnv/daemonDown` 只在无 finalText 且无工具结果时判定；`report.env` 数组化；PASS 但 `toolErrors>0` 显式标注。
   - perf：加 ENV 类别（`text_delivery_stalled`/fixture startup/`list_apps` timeout 记 ENV；`--strict-env` 可强制）且**区分正确性断言与延迟趋势**（见 D1）。
3. **ENV 单任务重试 + 续跑**：仅 ENV 允许单任务自动重试 1 次（先确认 cleanup 干净），记录 `attempts/firstFailure/envKind`，重试通过仍计 ENV（不掩盖）；FAIL 不自动重试；`--resume <summary.json>` 复用 PASS 任务时校验任务脚本 hash/mtime/driver/dsh/isolation，避免旧结果冒充新提交。
4. **进程树与卫生**：`host-probe.runHeadless` 超时走 `taskkill /PID /T /F`；`.dsh-test` 测试结束清理/共享只读基座；修 `docs/TESTING.md`/`evals/README` 旧计数与 `docs/research` 外链边界（已修本地研究文档两处发布包外链接）。
5. **L2/测试输出不隐藏**：`toolErrors` 数量、ENV 重试次数、cleanup/dirty 都进统一报告 schema；测试报告写 `%TEMP%` 或 gitignored 目录。

### 语义与根治理由
- 直接对应 S4（清理所有权/精确 PID）、S7（不自动重试副作用、失败语义）、S8（ENV/SKIP≠PASS）；修的是测试与产品共享的同一套语义，不是“为快而快”。
- 先修真值再裁剪（D1），否则裁剪会让藏起来的假绿/假红更难发现；建议把“修测试语义”作为独立小 PR，先跑一轮暴露全部被 ENV 掩盖的脚本问题，再启用 strict 门禁。

### 风险/回退
- 严格化后短期可能暴露既有被 ENV 掩盖的脚本 bug（需要一轮清理）；这是收益不是倒退。
- 重试仅 ENV 一次，且必须先 cleanup 干净；禁止对 `ptc_paste`/click/type 等有副作用任务盲重试（与产品 R7/S7 一致）。
- Notepad 自清理只关闭本次新建 PID 的窗口；复用用户进程时必须 dirty/residual，不冒犯用户标签。

---

## 4. 决策 D3：输入所有权 Phase 1 是否改默认？前台/升级如何收？

### 根因
- **语义错位**：`deliveryMode:auto` 的本意是“后台不行时尽量完成任务”，但它把“用户正在用桌面/切窗”错误当成“目标窗口不足”，自动 L2/L3 用真实输入抢焦点；`systemInput` 管的是“允许不允许真实输入”，不是“此刻用户是否让出”；`inputGapMs` 是可选低置信度等待，不是所有权，且在 L1 前查、升级点不查。
- **恢复错误**：`foreground.js` 无条件恢复 `previous_fg_hwnd` 没有 CAS（当前前台仍是代理目标吗？用户是否已经切走？）；用户中途切到别的窗口会被“恢复旧前台”再次抢走。
- **视角错位**：把“虚拟光标 overlay”与“真实指针/系统输入”混在同一工具说明里；`hover(real=false)`、`glideCursor` 不移动真实指针，而 L2/L3、组合键、privateDrag、B2/B3 会。
- **旁路**：`systemInput=deny` 不覆盖 `computer_activate`/`app_launch(bring_to_front)`；B0/B1–B3 不与统一活动探针协调；Windows 前台锁 `foreground_changed` 只 warning。

### 建议（分「不改语义的明确 bug 修复」与「需要拍板的语义收口」两类）

**A. 无争议、可直接默认修（Phase 1a）**
1. **前台恢复 CAS**：恢复 `previous_fg_hwnd` 前检查当前前台是否仍是代理刚激活的目标（或同目标）；若用户/其他程序已切换前台，停止恢复，返回 `FOREGROUND_PREEMPTED/USER_PREEMPTED` 并保留当前用户窗口。这是修复“被用户抢/反抢用户”的根因，默认应生效。
2. **`foreground_changed` 抢占语义**：0.87 回执中 `foreground_changed` 不再只做 warning；映射为“发送后可能已送达但被抢占”（`possibly_sent`/`preempted`），不重试、要求重新观察；与 `move_cursor`/`hover` 虚拟面无关。
3. **移除私有拖拽无条件二次恢复**：helper 已有恢复，插件不要再盲目再恢复一次；统一以 CAS 语义收口。
4. **修复 `InputIdleMs` tick 异常处理**：`GetLastInputInfo` `dwTime` 不保证单调；当前 helper wrap 分支可能钳成极大空闲导致 fail-open；改为单调化/双读校验，失败返回 unknown（不当作 idle）。
5. **L1 活动复查**：在自动升级 L2/L3 之前与真实前台发送前各做一次只读活动检查（复用现有 sidecar probe 或轻量只读 helper，不排在 B0 动作队列后、不新增 driver 调用）；仅把**外部输入**判为用户活跃（自有注入账本扣除自身 `SendInput`/B1 触碰的 idle 变化），无外部输入时保持自动化能力。
6. **B3 外部移窗分类**：外部移动目标窗口导致 `complete=false` 时不应无差别触发全局锁存，应区分“用户抢占/外部干扰”与清理失败；前者释放、dirty 报告、让出。
7. **文案与回执**：明确区分虚拟光标平面 vs 真实输入平面；回执标 `realPointerMoved/foregroundUsed`。

**B. 需要拍板的语义收口（Phase 1b）**
- **自动 L2/L3 升级条件**：建议默认改为“**仅当无外部用户活动、当前前台/焦点仍符合预期、目标可见几何未变、策略允许、已有 real-input lease** 时才允许 L2/L3；否则返回结构化 `USER_ACTIVE/FOREGROUND_CONTENDED/STALE_TARGET`（`not_sent`，保留快照要求重观察）”。这会降低“用户正在用其他窗口时”的自动成功率，但这是插件从“最大成功率”走向“不抢用户”的核心语义升级，符合 S1/S2/S4。
- **L3 绕前台锁**：不建议一刀切禁止；建议只在“无外部用户活动 + 目标/会话满足 + lease”时保留自动 L3，因为 Windows 的前台拒绝在空闲桌面也可能由其他空闲窗口/T3 Code 持锁引起；但**用户活跃/用户切窗时绝不绕锁**。若在专用 unattended 环境要恢复旧最大成功率，可用既有嵌套配置或后续 `focusPolicy`。
- **激活/启动入口**：`computer_activate`、`app_launch(bring_to_front)` 应纳入同一个活动/租约门禁（它们当前绕过 `systemInput=deny`）；不改变 `systemInput` 既有“不包含窗口管理”的文档语义（避免破坏用户已有 `deny` 预期），而作为独立 focus/activity 检查。
- **新增嵌套 `autonomy.focusPolicy`？** **建议暂不新增配置键**：先用内部 Phase 1/2 行为覆盖 95% 场景（不增加 39 顶层键，也不扩 `autonomy` schema）。若后续需要显式 `deny` 激活或 `unattended` 模式，再作为嵌套子键（不增顶层 39）评审加入；默认 `auto/quiet` 保持与现有配置兼容需产品确认。理由：先根治状态机，不要先扩配置表面。

### 语义与根治理由
- 用户是环境所有者，不是代理的审批者；默认零审批（S1）意味着不应把“用户活跃”变成弹窗询问，而应自动让出并给出明确回执，由模型/上层重观察或 `computer_stop/resume`。
- “background first”与安全硬拒绝（密码/TTL/stop）都是既有不变量；给用户输入同样的最高优先级，不引入新的默认确认流。
- 活动探针要区分自有注入与外部输入（[02](02-input-contention.md) §3.1），否则自己的 `SendInput` 会触发 `GetLastInputInfo` 使自动升级自我阻断；在专用测试/无人环境，无外部输入则照常工作。

### 验收
- 合成外部输入探针扩展：发送前/门禁通过后外部输入 → 不发送；长滑行/拖拽中途输入 → 停止剩余段、返回 `possibly_sent/preempted`；用户切窗后 → 不恢复旧前台；`foreground_changed` → 抢占；私有拖拽只恢复一次且 CAS；B3 外部移窗不锁存。
- 离线 fake clock 状态机测试；WPF/WinForms/Notepad 回归；`probe-safety-runtime` 13/13、`release-live` 81/81（专用测试会话下）。

---

## 5. 决策 D4：输入协调器做多大？B2/B3 是否保留？

### 根因
- OS 只有一张桌面/一个真实输入队列；`RuntimeState` 的 per-Agent 隔离只保护快照，不保护真实副作用。0.87 MCP 串行只保护同一 transport 的 driver 调用；sidecar（B0–B3/privateDrag）与主 driver、多 Agent、多插件实例之间仍可交错。
- 当前没有任何“谁现在拥有真实输入”的进程内/跨进程事实源；停止与清理是事后锁存而非事前仲裁。

### 建议
1. **Phase 2 做进程内 `InputCoordinator`（推荐先做）**：不新增默认配置/不暴露 lease 配置，作为内部状态机接入 `wrap`/`cuaDeliver`/`actions`/`ops`/`ptc`/`batch`/`backgroundInput`/`privateDrag`/`foreground`/`activate/app_launch`：
   - `real-input lease` 独占（仅真实指针/键盘/前台/全局阻塞/移窗/剪贴板覆盖动作）；`target lock` per `(pid, windowId)`（不同目标可并行语义）；读操作不加独占锁但记录 epoch；`clipboard lease` 与 paste 相邻。
   - 自有注入账本（记录本进程每次 `SendInput`/B1 触碰的时间/类型，避免把自己的输入误判为用户）；用户活动撤销所有 pending leases；在途原子动作结束后不续租；非幂等 `possibly_sent/preempted` 不重试；`stop` 设全局 abortEpoch；TTL/心跳仅覆盖一个原子步骤，不跨模型轮次持锁。
   - 先以观察/日志模式上线评估冲突率，再对真实输入路径 enforce；失败回执与清理锁存沿用现有语义（不新增默认询问）。
2. **跨进程 broker（Phase 3，按需，不建议现在做）**：真正的桌面级互斥需要同一 Windows 会话内所有自动化共享一个 broker（命名管道/锁文件/心跳/`pid+startTime` 判活/僵尸清理），且需要其他提供方（包括官方 CU）主动遵守。当前仓库文档已推荐“一套 CU 同时启用”，没有宿主合作时宣称跨进程互斥是虚假保证。建议先做**单实例检测/提示**（已有多套时明确警示），把 broker 保留为宿主/企业集成选项。
3. **B2/B3 的长期定位**：
   - `syntheticPointer/anchoredInput` 默认 off 的现状保持；B2 `BlockInput`/`ClipCursor` 对交互式用户桌面本质违背“不抢用户”（全局阻断物理键鼠/限制光标），建议**降级为实验/专用环境能力**：必须显式 `allowedApps` + lease + 外部无输入 + 不隐藏提示/审计；`BlockInput` 不建议在普通共享桌面启用，作为产品长期评估是否弃用，优先 B0/B1/前台 consent。
   - B3 移窗是打扰性较小的路径但会改用户窗口几何；保留 opt-in，加“目标窗口不能含当前用户焦点/不被用户拖动/用户活跃则让出”，外部移动归 `USER_PREEMPTED`；清理失败才锁存。
4. **不改的产品默认**：`backgroundInput:off`、`syntheticPointer:off`、`anchoredInput:off`、`ptcBridge:off`、`fastMode:off`；输入协调器只让默认动作更安全、不改变默认启用项。

### 语义与根治理由
- 把“读快照”与“写真实输入”的并发域分开，是 S3/S4/S7 的直接推论；目标锁粒度贴合快照窗口语义，避免跨 Agent 互踩同一窗口；真实输入独占贴合 OS 单输入队列。
- 在进程内做可实现、可测试、可回滚；跨进程需改变资源所有权边界，不能靠“约定”冒充实现。
- B2/B3 不是主路径，不能用它们为“后台输入”名义默认扩大权限；安全/合规边界（不阻断用户物理输入、不隐藏安全控制）优先。

### 验收与指标
- 离线状态机测试（租约互斥/优先级/TTL/心跳/孤儿/stop 取消/fake clock/自有注入账本）；`probe-external-input` 扩展（两 Agent 同目标、不同目标、发送前/中途抢占、键盘活动、B0–B3、外部移窗、跨进程仅作检测/不宣称互斥）；指标：抢占率、恢复时间、错目标/重复动作 0、租约冲突/孤儿 0、用户前台被恢复覆盖 0、p50/p95 增量。

---

## 6. 决策 D5：拟真档位 `cursorMotion: natural` 是否批准？边界与默认如何定？

### 根因
- 当前 `human` 档是固定 5 段线性插值+正弦弧+固定 70ms，`auto` 仅在确定前台做一次终点移动；没有运动学模型/种子/噪声/过冲/修正/键盘/滚动时序。它不是“真人轨迹”，只是装饰。
- 0.87 驱动 `move_cursor/hover` 一次仅接受一个点且 MCP 串行；逐点多次调用会与“整体 CU 更快”直接冲突；插件层逐字拆分 `type_text` 会重新引入焦点/丢字/串行往返/失败语义问题（§95/§101）。
- `inputGapMs` 是输入空闲门禁，语义上不能当拟真节奏参数。

### 建议
1. **批准扩展 `cursorMotion` 枚举加 `natural`**：不新增顶层键（满足 39），默认仍是 `auto`（现状完全不变），`human` 保留为 legacy；`off` 0 调用；`fastMode:balanced` 强制 `natural→auto`；只在确定的**真实前台指针路径**生效（坐标点击、拖拽、前台 hover real），后台/UIA/PostMessage/PTC element/from_zoom 一律不拟真。
2. **实现边界（P0/P1）**：
   - 纯函数规划器（无 I/O/时钟依赖）+ seeded PRNG（`FNV-1a(CUA_SESSION|agent|opSeq|pid|windowId|目标坐标)` 派生，测试可用 env 覆盖）+ 注入 faked clock；同 seed 同轨迹、终点精确、单调、时长/点数上限。
   - 轨迹：Fitts 时长（初值 `Tmin=120ms,b=130ms/bit,Tmax=900ms`）、minimum-jerk 五次多项式 + 轻弧线（`k=0.02–0.06`，≤24px）、速度相关 AR(1) 平滑噪声（σ≈0.5–1.2px）、小概率（0.2–0.3）过冲+短修正；每动作硬顶 **≤600ms**（最大可配 1200ms）、最多 **2–3 个中间点/≤5 点**；0.87 串行下新增加点成本需在 perf 中实测标注，不承诺零成本。
   - 点击：若 0.87 驱动 `clickHold` 真支持 `hold_ms`，前台可加 30–90ms 驻留/按压分布（**先验证**，不凭推测）；双击不拆成两次独立 click（守卫/重复抑制/失败语义）；拖拽复用已有 `steps/duration_ms/dwell_ms` 接口，在私有 helper 内换曲线（保留 6px 阈值/清理/锁存语义）或驱动原生参数，不新增 PowerShell sidecar。
   - 键盘/滚动时序：**建议等驱动上游**提供 `type_text(interval/hold/jitter)`、`press_key(hold_ms)` 或 helper 原子能力；插件层不按字 sleep/拆调用；滚动分簇+惯性 P2，且不做鼠标滚轮惯性冒充触控板。若驱动未支持，文档/status 明示“仅指针通道拟真，非全通道拟真”，避免跨通道不一致误导。
   - 不为省延迟/复杂度在模型推理空窗伪造微交互；不改变 `inputGapMs`/`systemInput`/`fastMode` 语义。
3. **默认与配置**：默认 `auto` 不变；`natural` 是显式 opt-in（用户为自然交互/可访问性/特定允许场景开启），每动作 +0.3–0.6s 成本在文档/回执中明示；可一键 `cursorMotion: off/auto` 关闭。

### 合规边界（与用户附件资料的关系）
- 附件中可采纳的**合规设计启示**：前台指针路径完整事件链（不是给结构化通道伪造事件）、跨通道节奏一致原则、batch 步骤 30–80ms 小停顿、overlay/截图副本标注不污染目标（已实现）、HITL/遇到登录支付验证码或条款禁止交还用户、优先官方 API/结构化控件/合规身份通道。
- **明确不采纳**：反检测浏览器/内核（Camoufox/Patchright 类）、CDP 特征隐藏、Canvas/WebGL/硬件指纹伪装、住宅代理/IP 轮换、CAPTCHA 自动求解、会话复用躲避登录风控、“过完风控再交回 Agent”、针对检测器的对抗性轨迹生成（扩散/GAN 轨迹库）/对抗测试；附件中“97% 检出率”等未核验数字不采信；对外不宣称“不可检测/100% 原生/规避风控”。
- **纠偏**：OS 级 `SendInput` 在 Windows 低层钩子带 injected 标志，并非 100% 原生硬件输入；UIA/PostMessage 不产生硬件/ DOM 事件链；“MCP/官方 API 彻底绕开风控”错误（官方 API 有鉴权/配额/条款）。验收不以“能否通过检测”为指标，只测任务成功率/延迟/可访问性/可复现性。

### 验收
- 纯函数单测（固定 seed/fake clock）与 `tests/human.click.mjs`/`action-bounds` 回归（`auto`/`off`/后台 0 次移动、`natural` 上限/快速模式降级）；真机 A/B 仅比较延迟与任务成功/可访问性；不在真实平台/账号做检测规避测试。
- 跨方向联动：`natural` 只在前台真实输入路径，必须先拿到输入租约并每段前检查用户活动；用户抢占即只完成已发段、不点击/不重试；与 [02](02-input-contention.md) 的 `lastGlide` 进程级状态迁 per-Agent/lease 心跳对齐。

---

## 7. 决策 D6：是否批准 PTC `run_code` 真实模型 A/B 与夜间 L2？

### 根因
- 端到端 CU 时间最大项是**模型步数 × 每步成本**（每步重发 prompt/输出/往返），而不是单次 driver 毫秒；指导式 batch 已实测 steps 11→3、wall −65.8%、billable −79.3%，但模型不会自发采纳；`fastMode:balanced` 已证明大窗口可省 token，但边界恢复会吃掉收益。
- PTC `run_code` 把“多次模型往返调用工具”折叠为“一次模型调用内程序循环调用 `computer_cua`”，是当前最有希望减步数的路径；但当前真实模型臂未测，不能凭推测默认化或改提示。
- L2 真实模型对比耗时长、方差大（24–38 min、超时/额度/环境），不是产品行为回归门禁的合适信号；但它对模型工具选择/收敛仍有研究价值。

### 建议
1. **批准一次受控的 PTC `run_code` 真实模型 A/B（研究性，不默认开启）**：固定同一路由/model、同一 WPF fixture 任务集、同中性提示、交替臂序、n≥3（最好 n=5 看方差）；对比默认 dispatcher 臂与 `ptcBridge:on` 的 `run_code` 臂：steps、tool calls、wall、prompt/cache/billable token、成功率/重复提交、错误类型；凭据运行时从本地配置读入子进程 env，不打印/不落盘；报告只写 `%TEMP%`/EVIDENCE 汇总。只有数据明确正向且无安全/语义回归后，才讨论是否给 PTC 增加文档/提示或预设；**不改默认 `ptcBridge:off`、工具面/默认值**。
2. **L2 分层**：默认不进任何阻断门禁；每周/隔周夜间插件臂 `form,scroll,visual` 1 轮（3 次，`--timeout-min 4–6` 预算），官方臂月度/季度 1 轮（研究）；双臂 3 轮与综合任务 `workflow/formflow/dualwin` 月度或变更时按需；超时归 `MODEL_TIMEOUT` 独立类别、不伪装 ENV；PASS-with-toolErrors 单独计数；外部严格 JSON 解析告警，不用 exit 0 假通过。
3. **模型成本治理**：为真实模型探针设定每次/每日调用预算与 `--max-tokens`/超时硬顶；ENV（额度/网络）不重试或只显式允许 1 次；报告保留路由/模型/版本/token，不存 key/原始敏感内容；所有真实模型实验默认手动/夜间，不进入 PR/merge。
4. **不推荐**：把真实模型 A/B 当每次门禁；把 batch/fastMode/PTC 直接默认开；因 24–38 min 噪音而删掉 L2 任务——降频+分臂+分类即可。

### 语义与根治理由
- 与 S5（默认行为不变）、S9（opt-in 零开销）、S8（证据可复现）一致：先用真实数据证明再改默认。
- 先测量再优化是根治；[04](04-cu-speed.md) 已指出 PTC `run_code` 是最大未验证杠杆，花一次性预算获取结论远胜凭直觉改默认。

---

## 8. 决策 D7：专用测试会话、桌面锁与夜间轮转是否建设？

### 根因
- 桌面类测试的共享资源不是 daemon/pipe，而是**整个交互式 Windows 会话的桌面、焦点、剪贴板、Notepad 状态、输入队列与 DPI**；不同 0.87 socket/隔离 daemon 不能隔离它们。当前在用户日常会话中跑测试，会遇到 T3 Code 前台锁 `FOREGROUND_DENIED`、用户 Notepad 阻塞 TabState、Phone Link/TextInputHost 等剪贴板争用、真实鼠标移动干扰 `input_gap`，以及冷启动/应用更新漂移。
- 每天跑全部重型测试既超时又无必要；没有轮转就会演变成“要么天天 80 分钟要么不跑”。

### 建议
1. **专用测试会话（推荐，release/nightly 必须）：官方界面的 Windows 交互式测试账户/专用机**（同一台物理机可用单独本地用户会话或测试 VM），不挂用户日常应用，关闭或避免 Notepad 会话恢复、Phone Link/剪贴板历史监听、T3 Code 前台锁；固定显示配置（DPI/双屏）或显式标记为差异；仍遵守不覆盖用户环境。若暂时不可建，门禁前**预检** `driver version/sha+daemon`、无用户 Notepad、前台空闲、桌面锁可用，并接受本机 merge 偶发 ENV（严格区分，不记 PASS）。
2. **桌面锁 + 串行车道**：`%TEMP%/dsh-desktop-eval.lock` 文件锁（含 pid/startTime/心跳/过期恢复），拿不到锁退出码 2 而非并发；`windows-selfhosted.yml` 和本机 `gate` 共用；离线/宿主 mock 车道可并行；`concurrency: desktop-eval` 保留并扩展。
3. **nightly 分日轮转 + 账本**（[05](05-test-strategy.md) §3.4）：Day A/B/C 轮转，每项最长间隔有上限（如 7/30 天）；生成 `gate-manifest`/上次运行账本，变更路径可提前触发对应项；nightly 红项开 issue 并阻断下一次 release；提供 `GATE_FULL=1`/`gate:full` 一键全量逃生；不缓存任何桌面 verdict（同提交复用 check/test 仅限离线）。
4. **测试数据/环境版本记录**：报告统一记录 driver 版本+SHA、dsh 版本、OS/DPI/会话、commit、route（无 key）、耗时/计数；变异/覆盖率趋势单列；不要以“测试通过”掩盖版本/环境未固定。
5. **不推荐**：在 Session 0/无交互桌面跑 GUI/UIA 断言（无法真实模拟前台/输入，结果无意义）；并发跑两条桌面车道；用不同 daemon pipe 冒充当桌面隔离。

### 语义与根治理由
- 资源边界决定隔离边界：桌面独占就是 OS 会话级，承认它并给它专用环境/锁，比在共享会话中加更多 sleep/重试更根治。
- 测试执行环境是证据质量的一部分；`ENV != PASS` 要求先消除已知可避免的环境噪声，否则门禁要么常红要么被忽略。

---

## 9. 决策 D8：是否把合规红线产品化？

### 根因
- 用户附件大量篇幅讨论“规避风控”和反检测基础设施；若把这些带进插件，会把产品从“授权的桌面自动化工具”变成检测对抗工具：违反条款/法律风险、把账号风险转嫁给用户、形成无法稳定验收的军备竞赛，并破坏本仓库确定性/默认稳定/可验证的工程语义（S5/S8）。

### 建议（明确确认红线）
- **产品能力边界**：仅做用户授权设备/账号、目标条款允许的桌面自动化；不实现、不宣传、不测试反检测浏览器/内核、指纹伪装、CDP 隐藏、住宅代理/IP 轮换、CAPTCHA/人机验证自动求解、会话复用规避登录风控、规避限流/付费墙/封禁/实名；“规避风控”只作为风险说明与不做事项。
- **可采纳部分**：自然交互/可访问性（稳定驻留、按压、可取消）；完整前台事件链（仅前台指针通道，不是 UIA/PostMessage 伪造）；跨通道一致性/模拟节奏原则；batch 小停顿；overlay 不污染目标（已实现）；HITL（遇到登录/支付/强验证码/条款禁止/风控提示停止并交还用户，复用 `guarded`/`systemInput:ask|deny`/`stop` 锁存，不自动恢复）；优先官方 API/UIA 结构化控件/合规身份通道。
- **文档/回执/发布纪律**：禁用“不可检测/100% 原生/规避风控/绕过风控”等措辞；status/文档说明自然档位只是交互自然度（且默认关闭、非全通道），不承诺检测结果；如在 docs.check 增加宣传措辞检查可作为后续小项；轨迹默认不落盘原始键值/文本，不记录敏感内容。
- **不做法**：不自动检测/绕过验证码；不提供反检测浏览器/代理/指纹清单；不做“测试能否通过风控”的评测；不把用户附件当作产品需求直接实现，按 [03 附录](03-human-like-motion.md) 审阅结论逐条筛选。

### 语义与根治理由
- 与 S1（零审批但不欺骗用户/不绕过安全）、S4（不绕过安全桌面/安全控制）、S8（可复现证据、不把未验证写成成功）一致；把合规边界当产品不变量而不是事后审查，能避免路线漂移。

---

## 10. 八个决策的推荐汇总

| 决策 | 推荐结论 | 是否改变默认行为/配置 | 何时做 | 核心验收 |
|---|---|---|---|---|
| D1 门禁分级/gate-core 16 | 采用 PR-fast / merge / nightly / release 四层；merge 只跑 gate-core 16 + release-live 81 + CLI runtime + perf default 1 轮+敏感 3 轮；全量 41/72 留 nightly/release；L1 官方臂/L2 移出阻断 | 否（仅测试/文档） | 立即 | PR≤3–5min；merge 8–11min；release 13–18min（优化后）；0 FAIL/0 ENV/0 dirty |
| D2 测试真值/清理 P0 | 立即修 `release-live` Notepad 自清理、ENV/FAIL/退出码/严格模式、oracle 重试+resume、host-probe tree kill、L2/perf/L1 分类 | 否（测试基础设施） | 立即（先于门禁裁剪） | 连跑 release-live→oracle 无人工；仅 ENV 时非零/可追踪；脚本异常=FAIL |
| D3 输入所有权 Phase 1 | 默认修 CAS 恢复、`foreground_changed` 抢占、去重复恢复、tick 修复、升级点活动复查（自有注入账本）；自动 L2/L3 改为无外部用户活动才升级（需拍板）；激活/启动入口纳入活动检查；暂不新增配置键 | **是**（自动升级收紧可能降部分场景成功率；bug 修复默认生效） | 第一周 | 合成抢占探针 0 抢回；`release-live` 81、safety 13/13；无外部输入时照常自动化 |
| D4 协调器/B2B3 | 先做进程内 InputCoordinator（real-input lease、per-target lock、注入账本、TTL/心跳、stop 撤销）；跨进程 broker 按产品需要后期做且不虚假承诺；B2/B3 保持 opt-in 实验，BlockInput 长期评估降级/弃用 | 内部实现，不新增默认配置；B2/B3 默认仍 off | 2–4 周 | 并发/抢占/stop 离线测试；错目标/重复 0；孤儿 lease 0 |
| D5 `cursorMotion: natural` | 扩展枚举（不增 39 键），默认 `auto` 不变；`natural` 仅前台指针路径、opt-in、≤600ms/2–3 点、fastMode 关闭、seed+fake clock；键盘/滚动时序等驱动上游 | 否（opt-in） | 2–4 周起分阶段 | 纯函数单测/固定 seed；真实任务 A/B 成功/延迟/可访问性；不做检测规避测试 |
| D6 PTC A/B 与夜间 L2 | 批准一次受控 PTC `run_code` 真实模型 A/B（研究，不改默认）；L2 不进阻断，插件臂周/隔周 1 轮，官方臂/综合任务月度；修 timeout/ENV 分类 | 否（研究预算） | A/B 在 2–4 周内；L2 每周 | A/B 报告 steps/calls/wall/tokens/成功率；L2 不伪装 ENV；预算可控 |
| D7 测试环境/夜间轮转 | 建专用 Windows 交互式测试会话（或测试机）+ 桌面锁文件 + nightly 分日轮转/账本；不缓存在线 verdict | 否（流程/环境） | 立即准备，持续使用 | 桌面车道严格串行；每晚覆盖有上限；ENV 可解释可消除 |
| D8 合规红线 | 产品化禁止检测规避能力；只采纳自然交互/可访问性/HITL/官方 API 优先；禁词/文档口径/日志最小化 | 否（产品边界） | 立即写入文档/发布纪律 | 文档/回执不含误导承诺；遇验证/条款禁止交还用户；附件仅作不可信参考审阅 |

---

## 11. 从根治角度的“不要做”清单（与“要做”同等重要）

1. **不要**为了快把 `sleep` 调短/删掉安全等待（paste 400ms、type 焦点 300ms、密码扫描盲区、TTL/stop 锁存、前台预激活）。
2. **不要**用默认审批/弹窗修复输入竞争（违背 S1 零审批）；用户优先靠自动让出与可恢复拒绝。
3. **不要**给每个动作/测试加更多 `block_for`/长超时/无条件重试；重试只能针对 ENV/可证明无副作用者，且记录尝试。
4. **不要**用 `BlockInput`/`ClipCursor`、全局钩子、UIAccess、内核驱动或内核级反检测来“解决”输入/拟真问题（越过安全与合规边界，不可维护）。
5. **不要**为拟真在插件层逐字拆分 `type_text` 或逐点调用 `hover` 默认化（0.87 串行/焦点/丢字/清理/失败语义成本不可控）；要等驱动单调用能力或保持 opt-in 有界。
6. **不要**新增顶层配置键或改变默认（39 键/25 工具/默认 off）；优先复用 `cursorMotion` 枚举与既有策略/嵌套语义；任何新增必须先证明收益与 plumbing。
7. **不要**删除全量 oracle、L1/L2 任务或安全测试来省时间；它们应降频/分类/保留证据，不能变成“不存在”。
8. **不要**把 ENV/SKIP/超时/工具错误写成 PASS 或隐藏；不要按 `tail/grep` 判绿；抓到的真实产品 bug（如 verify 语义）要保留对应真机回归。
9. **不要**在共享用户桌面并发跑桌面测试；不要用不同 daemon socket 假装桌面隔离；不要用 Session 0 无交互桌面跑 UIA/GUI 门禁。
10. **不要**引入反检测浏览器/指纹伪装/CDP 隐藏/CAPTCHA 求解/代理池等资料中的规避手段，也不要把“检测规避”当验收指标。

---

## 12. 建议的拍板方式

- 若只能先批三件事：**① D2 测试真值/清理 P0 + D1 门禁分级**；**② D3 输入所有权 Phase 1a（CAS/抢占/tick/升级点复查）**；**③ D5 `cursorMotion: natural` 仅作为 opt-in 研究/小范围实现 + D6 一次 PTC A/B 预算**。
- D3 的“自动 L2/L3 默认收紧”与 D4 的进程内 lease 是产品语义升级，建议单独列出默认变更评审与回滚开关（即使不新增顶层键，也应有内部/环境级回退到旧行为的方案），先小范围 A/B 再默认。
- 所有实施项先以离线测试+fake clock+报告指标落地，再在**专用测试会话**跑一次完整门禁对照；不要直接在当前用户桌面做不可回退的大规模并发实验。
