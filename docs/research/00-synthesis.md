# 00 — 交叉调研综合：测试提速/报错、输入所有权、拟真轨迹、CU 速度与测试策略

> 日期：2026-12-29｜状态：**研究综合（未实施代码改动）**｜基线：当前工作树（默认 `cua-driver 0.87.0`；25 工具、39 配置键、零审批默认；离线 42 套 / 1512 项）。
> 来源：5 份只读子调研 + 本综合交叉复核；关键决策详细展开见 [06 决策备忘录](06-decision-memo.md)，分阶段实施计划见 [07 实施规划](07-implementation-plan.md)：
> [01 测试套件审计（慢与报错）](01-test-suite-audit.md) · [02 输入所有权与控制权协作](02-input-contention.md) · [03 真人轨迹/输入拟真（含用户附件审阅附录）](03-human-like-motion.md) · [04 CU 速度（延迟/吞吐/资源/模型步数）](04-cu-speed.md) · [05 测试分层与裁剪策略](05-test-strategy.md)。
> 说明：各子报告标注了【实测】【代码】【证据】【估算】【假设】；本次综合没有运行新的真机/桌面/驱动/模型评测，所有数字均来自已有证据、已存在的日志产物或明示为估算。

---

## 1. 一页结论（TL;DR）

1. **“一次测试一个多小时”不是离线测试慢，而是把多个不同性质的重型项串在同一条桌面车道上。** 最近 0.87 升默认门禁约 **80–85 min**：两次全量 oracle（各 15.8 min，第二次因 3 个环境 ENV 整轮重跑）、L1 官方对比（约 15–17.5 min）、L2 真实模型双臂 3 轮（约 24–25 min）、perf 72（约 5 min）、release-live（约 1–2 min）与离线检查。**标准发布门禁 `PUBLISH.md` §3 本身只需约 19–25 min**；L1/L2 不在默认发布门禁中，是被加进“默认驱动切换”门禁里的，且 oracle 重跑使成本翻倍。
2. **测试存在真实的“基础设施缺陷”，而不只是环境波动。** 最需要先修的是：`release-live` notepad 阶段**从不关闭自己启动的 Notepad**（导致紧随其后的 `verify-oracles` TabState backup 直接 ENV，必须人工关窗）；`verify-oracles` 的 41 setup/41 cleanup/40 simulate/11 oracle catch-all 把**脚本异常误写成 ENV**，且 **ENV 时退出码仍为 0**（假绿风险）；L1 没有 `FOREGROUND_DENIED` 的 ENV 分支且把官方 WPF 已知限制记 FAIL，`combineVerdicts` 在 PASS+ENV 时返回 PASS（吞 ENV）；L2 把模型超时记 ENV、`modelEnv/daemonDown` 正则可能误判工具错误；perf 没有 ENV 类别，环境抖动必红；`host-probe` 超时不做进程树回收。详见 §2。
3. **测试提速最大杠杆是“分类分层”，不是砍掉安全断言。** 核心原则：**oracle AC2 不经过插件/驱动**（它验证的是评测任务/oracle 自身有效性），全量 41 条不应每次合并跑；把 `gate-core 16 条`（含 `sec01–04` 安全红线）放 merge，全量 41 放 nightly/release；oracle 的 284 次 PowerShell 冷启动（约 7 min 纯地板）按任务批处理 + 惰性加载可再省 3–6 min；perf 用 `default` 1 轮 + 3 个时序敏感用例 3 轮替代每次 72；L1 官方臂移出阻断、只跑插件臂；L2 不进阻断、每周 1 轮插件臂；离线 42 套并行。目标：PR ≤3–5 min，merge 8–11 min（批处理后 6.5–9.5），release 13–18 min，nightly 15–28 min/天（现状常规 19–25 min，完整切换门禁 80+ min）。
4. **输入所有权（①）目前是“通道避让 + 策略授权”，不是真正仲裁。** 没有 lease/互斥/抢占；默认 `auto` 会自动升 L2/L3 抢前台；`inputGapMs` 默认关、fail-open、只在 L1 之前检查、不在升级点复查；前台恢复是无条件恢复、无 CAS（用户中途切走会被切回旧窗）；`foreground_changed` 只记 warning；`systemInput=deny` 不覆盖 `computer_activate`/`app_launch(bring_to_front)`；B2 `BlockInput`/`ClipCursor` 与 B3 移窗会真实打扰用户；跨进程/多 Agent 无共享仲裁。**推荐**：先做 P0 文档/口径 + Phase 1 升级点复查/前台 CAS/抢占分类/移除重复恢复；再做进程内 `InputCoordinator`（real-input lease、per-target lock、自有注入账本、用户活动撤销 pending、TTL/心跳、不重试 possibly_sent）；跨进程 broker 与 focusPolicy 留 Phase 3。**用户优先级永远最高，检测到用户活动即让出，不反抢。**
5. **拟真轨迹（②）目前几乎不存在。** 只有装饰性 `cursorMotion`（`auto` 单点；`human` 固定 5 段线性 + 正弦弧 + 70ms）；键盘/滚动/点击/双击无时序，私有拖拽是匀速线性。公开文献指向：Fitts 时长、minimum-jerk/速度曲线、速度相关平滑噪声、过冲-修正、hold/flight、滚轮分簇+停顿、个体差异/种子化；但 0.87 驱动 `move_cursor/hover` 单点 + MCP 串行意味着**每多点一次 = 多一次串行往返**，拟真必须 opt-in、严格时长/点数上限、默认零变化（建议扩展现有 `cursorMotion: natural`，不新增配置键；`fastMode:balanced` 强制关闭）。**合规边界**：仅用于用户授权且条款允许的自动化/可访问性/降误判；不提供绕过反机器人/验证码/身份/限流/付费墙的方案（不实现反检测浏览器、指纹伪装、隐藏 CDP、CAPTCHA 求解、代理池等），遇到风控/验证挑战停止并交还用户。
6. **对用户补充的《AI-Agent-风控项目》资料的交叉审阅**：资料混合了可核验的公开概念（如 `isTrusted` 语义、Web Bot Auth 方向、HITL/官方 API 优先）与未核验/营销断言（如“97% 检出率”、部分项目名称与效果）及过度概括（“OS 级=100% 原生硬件输入”——实际 `SendInput` 在低层钩子带 injected 标志、UIA/PostMessage 无硬件事件；“MCP/官方 API 彻底绕开风控”——官方 API 有自己的鉴权/配额/条款）。可迁移到本仓库的是：桌面前台指针路径的完整事件链（不是给 UIA/PostMessage 通道补造假事件）、跨通道节奏一致、批量动作小停顿、overlay/截图副本标注（已做到不污染目标）、HITL 复用 `autonomy.guarded/systemInput/stop`、官方 API/结构化控件优先；**明确不采纳**资料中的规避/隐身操作细节。详见 [03 附录](03-human-like-motion.md#附录对用户提供ai-agent-风控项目资料的交叉审阅)。
7. **整体 CU 提速（③）由两个峰叠加**：**模型步数 × 每步往返**（最大杠杆；指导式 batch 实测 steps 11→3、wall −65.8%、billable −79.3%，但模型不会自发采纳），以及**每次工具调用的本地延迟**。0.87 下 MCP 单队列强制串行，所以“并发多个 driver 调用”不再降墙钟；能降的只有**减少 driver 调用次数 / 把非 driver 工作并行 / 缓存 / 减少数据量 / 压缩输出 / 事件等待**。最值得先做的 quick wins：`check_permissions` 有界超时（TTL 到期 1.1s 不可堵队首）、密码扫描 sidecar 与 `get_window_state` 并行（带结构签名校验，隐藏 0.19–0.38s）、`verifyLocal` 元素谓词快路径（2→1 driver）、`expect_effect` 复用树上结果、PTC 去掉冗余 `list_apps`、`screen_observe(window_id)` 快路径（需 windowMap 扩展与全分支回退）、0.87 native JPEG、`wait_for` 自适应 poll、埋点/p50/p95/driver 调用数断言。安全/可靠性固定等待（300ms 焦点、400ms paste 沉降、密码硬保护、TTL/stop 锁存）不得以速度名义去掉。
8. **交叉冲突的统一原则**：“更快/更像人”不得削弱“用户优先/安全/可验证”。默认路径保持快 + 后台 + UIA 语义通道；拟真只在 opt-in 前台路径且受 fastMode/时长上限门控；输入租约与活动探针必须廉价（只读 helper/缓存，不额外占 driver 串行队列）；缓存只影响读/选窗，不影响写/派发；测试裁剪先修真值与清理，再按风险分层，**密码/安全/投递链/契约/清理/ENV-SKIP 语义是不可削减红线**。
9. **测试质量保障靠度量闭环**：统一报告 schema 与退出码（0 通过 / 1 FAIL / 2 ENV；新增 `--strict` / `--strict-env`），FAIL 不自动重试、仅 ENV 可单次重试且记录 attempts，flaky 隔离清单，oracle mutation baseline（37/37），离线覆盖棘轮，门禁时长 SLO，每月全量与抽样审计被降频项，`GATE_FULL=1` 逃生开关。

---

## 2. 测试为什么超过 1 小时，以及“实际报错”清单

### 2.1 最近一次全门禁耗时重建（【实测/证据】来自 [01](01-test-suite-audit.md) §1.2）

| 阶段 | 耗时 | 说明 |
|---|---:|---|
| release-live 首轮 78/81（产品 verify 语义 bug） | ~1.2 min | 3 个 notepad `verify` 失败；已修复 |
| release-live 复跑 81/81 | ~1.2 min | 修复后 |
| CLI verify-runtime | ~10–20 s | 只读 |
| 全量 oracle 首轮（38/41 + 3 ENV） | 15.8 min | p01 Chrome 冷启动、t11 Paint 菜单未就绪、t13 TLS 中断；均为环境瞬时 |
| 单跑 p01/t11/t13 | ~1 min | p01/t11 PASS、t13 SKIP |
| 全量 oracle 重跑（40/41 + t13 SKIP） | 15.8 min | 干净通过 |
| L1 官方对比（双臂 ×3 轮） | ~15–17.5 min | 官方 10/17（前台锁/WPF 已知限制）；插件 17/17 |
| L2 真实模型（form/scroll/visual ×3 双臂） | ~24–25 min | 双臂各 9/9 |
| perf 72（default,ablation ×3） | ~5 min | 安装后 72/72 |
| 离线 check/test/pack 等 | ~1 min | — |
| **合计** | **约 80–85 min** | 其中 oracle 相关约 33 min（含重跑） |

**结论**：标准发布门禁（`PUBLISH.md` §3：check/test/release-live/CLI runtime/全量 oracle/perf 72/pack）实际约 **19–25 min**；额外 60 min 主要来自 **L1/L2 被加入默认切换门禁** 与 **3 个瞬时 ENV 导致全量 oracle 重跑**。因此“减少测试项目/次数”应先改**门禁编排与错误分类**，而不是删除核心覆盖。

### 2.2 必须先修的测试基础设施/报错（按风险优先级）

| ID | 问题 | 位置/证据 | 后果 | 建议修复 |
|---|---|---|---|---|
| **T8** | `release-live` notepad 阶段**从不关闭自己启动的 Notepad**，cleanup 恒 true；临时文件又删除，留下“已修改”标签 | `evals/lib/release-phases/notepad.mjs:124-127`；本日两次需要人工关闭 `LIVE-E2E-*.txt` | 阻塞紧随其后的 `verify-oracles`（`tabstate.ps1:30-34` 遇任意 Notepad exit 2）；无法无人值守连跑发布门禁 | 仅对**本次新启动 PID** 用精确 PID/HWND `CloseMainWindow`/UIA `WindowPattern.Close` 并验证 0 残留；复用已有进程时记 `residual/ok=false/dirty`；PowerShell 路径走 `DSH_POWERSHELL`/`S4_POWERSHELL`；角色匹配补英文 `Document/Edit` |
| **T1/T2** | 41 setup + 41 cleanup + 40 simulate + 11 oracle 的 catch-all 把未预期异常写成 `-EnvError`；`verify-oracles` 仅 ENV 时退出码 0；`envBlocked` 又用关键字正则二次判定 | `evals/verify-oracles.mjs:232,249-256,305`；各 `evals/{setup,cleanup,simulate,oracle}/*.ps1` | 脚本 bug 伪装成 ENV、假绿；同一超时/崩溃归因不一致 | 区分“显式环境探测失败”与“未预期异常（FAIL）”；去掉关键字正则；新增 `--strict-env`（ENV→退出 3/2），门禁同时解析 summary；`cleanup-initial` 按需/`--always-cleanup` 可配；ENV 自动单任务重试 1 次并记 `attempts` |
| **T3/T4/T15** | L1 无 `FOREGROUND_DENIED` ENV 分支；`show_activate` 无 ENV；`background_click` WPF 已知限制未标 known_limitation；`combineVerdicts` 在 PASS+ENV 时返回 PASS；L1/L2 恒 exit 0（含 FAIL） | `evals/probe-cu-compare.mjs:75-82,628,649,800-802,1130-1188,1329` | 官方臂稳定 FAIL 被当产品问题；子项 ENV 被吞；脚本不能直接作门禁 | 加 `FOREGROUND_DENIED→ENV(foreground_lock)`、`known_limitation` 分类；混合 PASS+ENV 不得算 PASS（应 ENV/部分通过）；加 `--strict`（FAIL→1、ENV→2） |
| **T5/T6** | L2 `TIMEOUT` 一律记 ENV（模型效率失败漂白为环境）；`modelEnv/daemonDown` 正则在 `!finalText` 时匹配最多 3 条 toolErrors，可能把 FAIL 误标 ENV；`report.env` 只留最后一条；tool errors 不影响判定也无标记 | `evals/probe-cu-compare-model.mjs:412-438,553-558,583-585` | 超时/工具错误语义失真，汇总看不到 PASS-with-toolErrors | 把 `MODEL_TIMEOUT` 设为独立类别（不记 PASS/不自动 ENV）；正则只在无 finalText 且无 tool 结果时匹配；`report.env` 数组化；记录 `toolErrors>0` 的 PASS 标记 |
| **T7** | perf 无 ENV 分类，`text_delivery_stalled`/fixture startup 超时/`list_apps` 30s 超时一律 exit 1；且**无延迟阈值断言**（只报告无中位） | `evals/probe-plugin-perf.mjs:693-697`（历史 §82 13 项环境失败） | 环境抖动必红；性能回退无自动门禁 | 加 ENV 分类（`--strict-env` 强制）与阈值/比率 golden（或 nightly 趋势）；保精确一次+清理硬断言 |
| **T10** | `verify-oracles` 无 `--resume`/单任务重试，3 个 ENV 就要整轮 15.8 min | `evals/verify-oracles.mjs:187-259`；§105 首轮 | 单次瞬时环境波动造成 15.8 min 重跑 | 单任务 ENV 自动重试 1 次（只重试该任务、报告 attempts）；`--resume summary.json`（校验脚本 hash/mtime）；把单跑重试纳入门禁 runner |
| **T12/T13/T17** | `host-probe.runHeadless` 超时仅 `child.kill()` 不做进程树回收；`.dsh-test` 未清理累积 75 目录/63MB；文档仍写旧计数（38 键等） | `evals/lib/host-probe.mjs:377`；`tests/lib/harness.mjs`；`docs/TESTING.md:428` | 可能残留 dsh 子进程；仓库垃圾与文档漂移 | 超时用 `taskkill /PID /T /F`；测试结束清理/复用工作副本；补文档计数并加 docs 检查 |
| **T11** | L1 `input_gap` 需要 5.6–6.0s 静默且两臂交替共享脏桌面；历史需单 case 复跑（4.1 min） | `evals/probe-cu-compare.mjs:670-735,759-784` | 合成/真实外部输入导致 ENV，门禁不稳定 | 桌面锁 + 专用测试会话；`input_gap` 静默阈值分档；外部输入 ENV 与真实 FAIL 分开；插件臂优先 |

**已修复的产品 bug（测试正确抓出，不是测试误报）**：0.87 本地 verify `null`/`untrusted_source` 缺口（§104）、`type_text` 丢失首字符、`bring_to_front` 十六进制 HWND、本地 zoom 坐标、`ptc_paste` 剪贴板争用 400ms 沉降、密码扫描缓存盲区。另：`oracle` 任务脚本不经过插件/驱动，其 p01/t11/t13 首轮 ENV 是真实应用/网络环境波动，不能当成 0.87 差异，但需要单任务重试/续跑机制。

---

## 3. 四个产品问题的交叉对照

| 轴 | 现状关键事实 | 推荐方向 | 主要风险 | 与其他方向的交叉约束 |
|---|---|---|---|---|
| ① 输入所有权 | 无 lease/仲裁；`auto` 可自动 L2/L3 抢前台；`inputGapMs` 默认 0/fail-open/不复查升级点；前台恢复无 CAS；`foreground_changed` 仅 warning；B0–B3 与 `activate`/`app_launch` 有旁路；跨进程无互斥 | 用户优先级最高：Phase 1 升级点活动复查、前台 CAS、抢占分类、去重复恢复、tick 修复；Phase 2 进程内 `InputCoordinator`（real-input lease/per-target lock/自有注入账本/撤销 pending/TTL 心跳）；跨进程 broker 延后；收窄自动 L3 | 收紧升级导致任务成功率下降；轮询误报/漏报；跨进程复杂度；破坏既有 `systemInput`/`inputGap` 语义 | 与 ③：协调器探针必须便宜、不能增加 driver 串行调用；与 ②：拟真延长真实输入持有时间，每段须检查抢占，被抢占只完成已发段、不点击不重试；与 ⑤：新测试需 fake clock + 合成输入探针，桌面串行 |
| ② 拟真轨迹/风控 | 仅装饰性 `cursorMotion`（auto 单点 / human 固定 5 段）；键盘/滚动/点击/双击无时序；拖拽线性；`inputGap` 不是节奏参数；0.87 串行且 hover 单点 | 扩展现有 `cursorMotion` 增 `natural`（默认不变、不新增 39 键）；纯函数 seeded 规划器（Fitts 时长 + minimum-jerk + 弧线 + 速度相关噪声 + 少量过冲修正）+ 注入时钟；点击/拖拽/滚动/键盘分批能力；批次小停顿；严格上限（建议每动作 ≤600ms、≤3 点）；**不伪造**推理空窗微动作、不补造 UIA/后台事件、不做反检测 | 延迟/测试 flaky/小目标误点；“半拟真”（鼠标自然、键盘瞬发）跨通道不一致；被误当作检测规避卖点 | 与 ①：真实输入持有窗更长，必须逐段让出；与 ③：每多一个点/调用都在 0.87 串行队列里付费，必须 opt-in 且不能进 fastMode 默认；与 ⑤：需固定 seed + 纯函数测试+真实任务 A/B，不测“能否过检测” |
| ③ CU 速度 | 端到端由模型步数×每步成本（P0）+ 每次调用内 driver 调用条数（P1，0.87 强制串行）+ UIA walk 长尾（P2）+ 密码 sidecar 串行（P3）决定；热态 observe 至少 2 driver 调用；`check_permissions` 1.1s/30s TTL；paste 400ms/type focus 300ms 是可靠性成本 | Phase 1 快赢：`check_permissions` 限时、密码扫描并行（带结构签名校验）、verifyLocal 元素谓词快路径/`expect_effect` 复用、PTC 去冗余 `list_apps`、observe(window_id) 快路径、native JPEG、wait_for 自适应 poll、阶段埋点/p50/p95/driver 调用断言；Phase 2 `max_depth` 下推/后处理合并；Phase 3 PTC `run_code` 真实模型 A/B、上游 revision/ROI/run_steps | 缓存陈旧/窗口复用/快照语义破坏；安全回退；性能测量污染；只在小 fixture 变快 | 与 ①：活动探针/lease 不排队在 driver 前；与 ②：拟真延迟必须可关且不进默认；与 ④：性能门禁不要每次全量 72；与驱动版本：0.52 兼容路径仍需走通 |
| ④ 测试裁剪/质量 | 发布阻断只有 8 步（19–25 min），但升默认门禁叠加 L1/L2/重跑达 80+ min；oracle AC2 不经插件/驱动却最耗时；大量重复入口、缺 strict/ENV/退出码统一；质量靠 1512 离线 + 真机 81 + 41 oracle + perf 72 | 分层：PR-fast（check/test/pack，≤3–5 min）、merge（release-live 81 + CLI runtime + gate-core 16 oracle + perf default 1 轮/敏感 3 轮，8–11 min）、nightly 分日轮转（全量 oracle/全量 L1/插件臂 L2/oracle-mutation/external-input/条件 canary，15–28 min/天）、release（保留全量 41+72，优化后 13–18 min）；先修 §2 真值/清理缺陷；度量闭环 | 削减过度漏掉真缺陷/破坏安全/兼容；ENV 重试规则被滥用；文档/门禁漂移 | 与 ①/②/③：所有新增能力需进对应小门禁（按变更选测试），安全/投递链/清理/契约红线不可降；性能与兼容 canary 仅条件/夜间触发；桌面车道必须串行（锁文件/专用会话） |

---

## 4. 测试门禁重构（建议落地顺序）

### 4.1 先修“真值/清理”（P0，本文最推荐的立即动作）

1. **`release-live` notepad 自清理**（T8）：只关闭本次启动的精确 PID/HWND；删除临时文件前完成关闭；若复用了用户 Notepad 进程则保守不关但记 `residual/dirty`。验收：`release-live` 后立刻 `verify-oracles --stage S1` TabState backup 成功。
2. **ENV/FAIL/退出码统一**（T1/T2/T3/T4/T5/T7/T15）：显式环境失败与脚本异常分开；`verify-oracles --strict-env`；`probe-cu-compare* --strict`；L2 新增 `MODEL_TIMEOUT`、固定 tool-error 语义、env 数组；perf 加 ENV 类别与阈值趋势；统一报告 schema。
3. **oracle 单任务 ENV 重试 + `--resume`**（T10）：3 个瞬时 ENV 不再导致 15.8 min 全量重跑；只重试 ENV、记录 attempts、保留首次失败原因。
4. **清理与进程树**（T12/T13/T17）：`host-probe` 超时 `taskkill /T /F`；清理 `.dsh-test`；修正文档旧计数；将 `docs/research/` 链接边界修正（目前已在本地修复 `05` 两处发布包外链接，`docs:check` 16/16 通过）。

### 4.2 分层门禁（来自 [05](05-test-strategy.md) §3，与 [01](01-test-suite-audit.md) §4 一致）

| 层 | 触发 | 必跑内容 | 目标墙钟 | 阻断规则 |
|---|---|---|---:|---|
| **PR-fast** | PR/push main（Ubuntu） | `npm run check`、`npm test`（或按路径分片并行）、`npm pack --dry-run`、theme sanity | **≤3–5 min**（现状 check ~14s + test 30–90s） | 退出码非 0 阻断 |
| **Merge/pre-release** | merge queue/手动 Windows 专用桌面会话 | check/test、`release-live` 81、CLI `verify-runtime` 18、**gate-core 16 条 oracle**（`sec01–04,t01,t05,t11,t14,t15,t16,t18,t20,p01,combo01,w01,a11y01`，实测 396.7s ≈6.6min）、perf `default` 1 轮（12 运行）+ `background_text,ptc_typeText,ptc_paste` 各 3 轮、按路径条件项 | **8–11 min**（oracle 批处理后 6.5–9.5） | FAIL/ENV/dirty 任一阻断；`t13` 不在此层 |
| **Nightly/full（分日轮转）** | 定时/手动（Windows 桌面 + Ubuntu 离线并行） | Day A：全量 oracle 41 + release-live + perf default 3 轮 + external-input 1 轮；Day B：gate-core + dirty isolation 6 条 + L1 插件臂 1 轮 + host 探针 2 mode + perf ablation 1 轮；Day C（周/隔周）：L1 插件臂 3 轮或双臂 1 轮 + L2 插件臂 form/scroll/visual 1 轮 + oracle-mutation 37 + 条件多版本 canary | **15–28 min/天**（<40） | 红项开 issue，阻断下一次 release；ENV 率告警 |
| **Release gate** | 干净 bump 提交 + 用户明确“发布” | `PUBLISH.md` §3 全部 8 步（全量 41 + 72）；dsh 升级/驱动阈值改动时条件加 host 探针/L1 插件臂/代表版本 canary | 常规 **19–25 min → 优化后 13–18 min**（批处理后） | **0 FAIL/0 ENV/0 dirty**；t13 SKIP 允许且必须明示 |

### 4.3 具体裁剪/降频清单（不改安全/契约红线）

- **oracle**：merge 只跑 gate-core 16 条（省约 9.15 min）；`t13` 真实网络任务降级 nightly/手动（省 50s 并去除 TLS ENV）；`oracle-pass-2` 仅保留 10 条产物/状态敏感任务（省约 50s）；`cleanup-initial` 在任务目录/state 不存在时可跳过（`--always-cleanup` 严格模式）；`t13/t18` 的 `oracle-empty` 等待逻辑自适应；**单主机按任务批处理步骤**（284→41 次，估算省 3.2–5.7 min）或保守 3 步/任务（284→123，省 2.7–3.8 min）；PowerShell 惰性加载 `image/office/sentinel/security-fixture` 与 `Add-Type`（估算再省 2.3–3.2 min）。**全量 41 保留 nightly/release**。
- **L1**：阻断层只跑插件臂 1 轮 + 5 个敏感用例（`input_gap,paste,coordinate_click,drag,show_activate`）3 轮（约 3.5–5 min）；官方臂移到月度/季度研究；插件臂 3 轮每周一次；等 `FOREGROUND_DENIED` 分类修复后再自动化。
- **L2**：不进任何阻断；每周插件臂 `form,scroll,visual` 1 轮（正常 2–5 min；最坏 12 min）；双臂 3 轮与综合任务 `workflow/formflow/dualwin` 月度/按需；`TIMEOUT` 不再漂白为 ENV。
- **perf**：merge/release 用 `default` 1 轮 + 3 个时序敏感用例 3 轮（约 1.5–2.5 min）；`ablation` 降 weekly/monthly；72 全量保留 release/nightly；增加 p50/p95、driver 调用数断言与延迟趋势 golden。
- **离线**：42 套可安全 4 路并行（各套件独立临时目录）；27 套 `makeWorkCopy` 可改基座共享；预计离线墙钟 −20–50%；`ci.yml` 补 npm cache。
- **其他**：宿主探针仅在 dsh 升级/宿主面改动时跑；`probe-external-input` merge 1 轮（约 113s）、nightly 3 轮；旧单 phase 兼容入口只作排障、门禁不重复调用；多版本 canary 仅在 `lib/driver/` 阈值/默认驱动变更时跑代表版本（其余理论支持）。

### 4.4 质量保障度量（必须一起上，否则裁剪无底）

- **测试分类**：每个 runner 输出 `counts{pass,fail,skip,env,blocked,dirty}`、`durationMs`、`phases[]`、`retries[]`、`envKinds[]`、`cleanup`；统一退出码 0/1/2。
- **重试规则**：仅 ENV 自动重试 1 次且记录 `attempt/firstFailure/retryReason`，重试通过仍计 ENV；FAIL 不重试；任何非幂等动作/paste/click 不盲目重试；flaky 14 天内 ≥2 次进入隔离清单。
- **不可削减红线**：密码/凭据硬拒、策略/审批/stop 锁存/快照 TTL、投递链与恰好一次、schema/工具面/宿主契约、驱动阈值兼容、cleanup 所有权与用户数据保护、`SKIP/ENV/dirty ≠ PASS`、`npm run check`、`npm pack` 文件核对。
- **抽样审计与棘轮**：oracle-mutation 周/月基线（37 条可变任务；目标 100% killed）；每月至少一次全量 oracle/L1/L2；覆盖率棘轮（核心 `lib/` 不降 >1%）；每周逐年抽样被降频项；缺陷逃逸触发对应测试晋升回 merge/release。
- **桌面车道硬约束**：全局只有一张桌面，oracle/release-live/perf/L1/L2/external-input/多版本 canary 必须串行（建议 `%TEMP%/dsh-desktop-eval.lock` 文件锁 + `concurrency: desktop-eval`）；最好使用专用测试 Windows 会话/账户（避免用户 Notepad、T3 Code 前台锁、剪贴板监听服务）；`release-live` 前做 NO_NOTEPAD/daemon/输入空闲预检。

---

## 5. 输入所有权（①）的交叉落地结论

**推荐路线（合并 [02](02-input-contention.md) §3/§5 与 [03](03-human-like-motion.md) 的收购点）**：

- **Phase 0（文档/口径，零代码风险）**：明确两个平面：*Agent Virtual Plane*（`move_cursor`/0.87 `hover(real=false)`/`glideCursor` 覆盖层，不移动真实指针）与 *User Input Plane*（驱动 L2/L3、`foreground=true`、组合键、privateDrag、`hover(real=true)`、B2 `BlockInput/ClipCursor`、B3 移窗、剪贴板覆盖）；修正 `computer_click` 工具说明中“虚拟光标不抢真实鼠标”与“foreground 会移动指针”的歧义；给出共享桌面收紧配置模板（`deliveryMode: background`、`systemInput: deny`、非空 `allowedApps`、`autonomy.realPointer: deny`、`subagents.realPointer: deny`、backgroundInput/syntheticPointer/anchoredInput 保持 off），并明确它拦不住 `computer_activate`/`app_launch(bring_to_front)`。
- **Phase 1（小改，性价比最高）**：① 在 L1→L2/L3 升级点与真实发送前复查用户活动（只读 helper，不排入 driver 队列）；② 前台恢复 CAS：仅当当前前台仍是代理激活的目标时才恢复 `previous_fg_hwnd`，用户中途切走不得切回；③ `foreground_changed` 映射为抢占事件 `FOREGROUND_PREEMPTED`/`USER_PREEMPTED`（不重试、保留快照要求重观察）；④ 私有拖拽去掉无条件二次恢复；⑤ 修复 `InputIdleMs` tick 非单调 wrap 分支可能 fail-open；⑥ B3 外部移窗降级为“用户抢占释放”而非无差别全局锁存；⑦ 回执增加标量 `userPreempted/foregroundBefore/After`。验收：合成外部输入探针扩展 + 真实 WPF/WinForms/Notepad 回归 + 0 抢回用户新前台。
- **Phase 2（进程内 `InputCoordinator`，推荐先落地）**：real-input lease（独占）+ per-target lock `(pid,windowId)` + 自有注入账本 + 用户活动撤销 pending leases + TTL/心跳 + 优先级（用户 > 系统安全 > 前台真实输入 > 全局阻塞/移窗 > 后台写 > 读）+ `possibly_sent/preempted` 绝不自动重试 + batch/PTC 每步前检查 + stop 硬中止。读操作不加独占 lease。默认先 observe/按配置逐步 enforce；与现有 `systemInput`/`inputCleanupSuspect`/`computer_stop`/`guard`/`policy` 顺序兼容。
- **Phase 3（按产品拍板）**：跨进程/会话级 broker（命名管道/锁文件/心跳/僵尸清理；跨供应商需宿主合作，未实现前不宣称覆盖官方 CU/第三方）；嵌套 `autonomy.focusPolicy: auto|quiet|deny`（不增顶层 39 键）与激活/`app_launch` 治理；B2 `BlockInput/ClipCursor` 与 B3 移窗继续降级为显式 opt-in 实验/或弃用；IME/剪贴板策略。
- **明确不做（安全/合规红线）**：不绕过锁屏/UAC/安全桌面、不启用 UIAccess、不装全局钩子/键盘记录、不做内核驱动/受管设备、不以 `BlockInput`/`ClipCursor` 长时间阻断用户、不反抢/锁定用户前台、不压制其他程序、不记录输入内容或外传活动数据。
- **验证指标（提案）**：输入抢占率、用户打断到代理停止后续输入的 p50/p95、错目标率/重复提交率（目标 0）、租约冲突/等待/孤儿数（0）、用户前台被恢复覆盖次数（0）、`USER_ACTIVE/INPUT_LEASE_BUSY/FOREGROUND_CONTENDED/SECURE_DESKTOP/SESSION_MISMATCH` 分布、清理/还原失败 0、误让出率（真实用户实验校准阈值）、动作 p50/p95 增量。离线用 fake-clock 状态机测试；`probe-external-input` 扩展合成抢占/跨进程/键盘活动用例（仍标注非真实用户证据）。

---

## 6. 拟真轨迹（②）与用户附件资料的综合判断

- **当前能力**：[03](03-human-like-motion.md) §3 已确认只有装饰性滑行；`human` 固定 5 段，非真实输入模型；`inputGapMs` 是门禁而非节奏；拖拽是唯一部分时序动作但线性匀速。**没有**键盘 hold/flight、滚动分簇、点击驻留/双点间隔实现。
- **设计建议（opt-in、默认零变化）**：扩展现有 `cursorMotion` 枚举 `natural`（不增 39 键）；纯函数规划器 + seeded PRNG + 注入时钟；Fitts 时长（建议 `Tmin=120ms,b=130ms/bit,Tmax=900ms`，需实验校准）、minimum-jerk 五次多项式 + 轻微弧线（`k=0.02–0.06`，≤24px）、速度相关平滑噪声（AR(1)，σ≈0.5–1.2px）、小概率（0.2–0.3）过冲+短修正、终点精确；受 0.87 单点 `hover`/串行约束默认 2–3 点、每动作硬顶 ≤600ms（上限 1200ms）；`fastMode:balanced`/`cursorMotion:off` 强制关闭；后台/UIA/PTC 元素路径不拟真；`from_zoom` 永不拟真。点击驻留 `settleBeforeClickMs≈40ms`（仅前台指针路径；点击按压参数依赖驱动 `click_hold` 能力，需先验证 0.87）；拖拽复用既有 steps/duration/dwell 接口但改曲线；滚动分簇 P2；键盘逐键时序最高风险，建议**向驱动上游请求 `type_text(interval/hold/jitter)` 或 `press_key(hold_ms)`**，不在插件层按字 sleep/拆调用（0.87 串行代价与丢字/焦点竞争风险，§95/§101）。未来 helper 内原子轨迹只作实验 opt-in。
- **对用户《AI-Agent-风控项目》附件的交叉结论**（完整逐条见 [03 附录 A–F](03-human-like-motion.md#附录对用户提供ai-agent-风控项目资料的交叉审阅)）：
  - **证据降级**：附件是 Gemini Chat 二手导出；ghost-cursor/Cloudflare Web Bot Auth/isTrusted 等属公开可查方向，但 Pointergeist/DMTG/Motorprint/cside 等名称与“97% 检出率”等无法在本次检索核验，按未核验/营销断言处理，不进入设计依据/KPI。
  - **纠偏**：OS 级 `SendInput` 并非“100% 原生硬件输入”（Windows 低层钩子有 `LLKHF_INJECTED`/`LLMHF_INJECTED`；UIA/PostMessage 不产生硬件事件/DOM 事件链）；“MCP/官方 API 彻底绕开风控”错误（官方 API 有鉴权/配额/条款）；“点击前必然有完整 pointermove→…→click 事件链”过度绝对。
  - **可采纳（合规、可迁移）**：前台指针通道做完整“移动→驻留→按下→抬起”；跨通道节奏一致（单一 MotionProfile + 明示当前哪些通道仅部分拟真）；batch 连续步骤 30–80ms 小停顿（仅显式 natural 档）；overlay/截图副本标注（本仓库已采用，继续禁止改目标 DOM）；遇到登录/支付/强验证码/条款禁止/风控提示 → 停止并交还用户（复用 `autonomy.guarded`/`systemInput=ask/deny`/`computer_stop` 锁存）；优先官方 API/结构化控件/合规身份通道；不伪造模型推理空窗中的微交互（会抢输入所有权、破坏 `inputGap`）。
  - **明确不采纳（合规红线）**：反检测浏览器/内核、CDP 隐藏、指纹伪装、住宅代理/IP 轮换、CAPTCHA 自动求解、会话复用躲避登录风控、“Live View 过完风控再交还 Agent”、针对检测器的对抗式轨迹/调参/测试。原因：法律/条款风险、道德与冒充、把风险转嫁用户账号、军备竞赛不可维护、违反本仓库确定性/授权式自动化纪律。文档/回执不得出现“不可检测/100% 原生/规避风控”类承诺。
- **验收**：纯函数与 seed 确定性/终点精确/单调/时长上限/点数断言；fake clock 注入；真实任务仅衡量任务成功率/延迟分布/可复现性，**不以“是否绕过检测”为指标**；与输入所有权联动：每段前检查用户活动/lease，用户抢占时只完成已发送段并返回 `possibly_sent/preempted`，不自动点击/重试。

---

## 7. 整体 CU 速度（③）的交叉落地结论

**优先序（影响 × 证据 × 风险，来自 [04](04-cu-speed.md) §2/§3/§5）**：

1. **P0 模型步数 × 每步往返**（最大端到端杠杆）：保持 dispatcher 前缀稳定；`fastMode:balanced` 保持 opt-in（实测 observe 字符 −71.6%、billable −47.2%，但边界恢复可吃掉收益）；提供 PTC `run_code` 真实模型 A/B（折叠多次模型往返为一次程序调用，当前 0.87 真实模型臂未测）；指导式 batch 需要任务/用户侧明确提示（模型不会自发采纳），不要偷偷默认开启。
2. **P1 每次工具调用的 driver 调用条数（0.87 串行下等价于串行延迟）**：
   - **D1 密码扫描与 `get_window_state` 并行**（sidecar 返回结构签名，签名不一致同步重扫；`timeoutFromEnqueue`/stop 清理不变；用 §101 动态翻转夹具 + safety 13/13 守门）：隐藏 0.19–0.38s/observe；
   - **A1 `check_permissions` 有界超时 ~2s**：只在 TTL 到期轮省 ~0.5–1s 队首阻塞，超时不写缓存、不误报低权限；
   - **F1 verifyLocal 元素谓词快路径**：pid 已知且仅元素谓词时直接 `get_window_state`，失败回退 `list_windows` 保持逐字段三态语义，每次 verify 省 1 次 driver（~0.2–0.5s）；**F4** `elements_complete` 感知限长（先 A/B）；**F2** `expect_effect` 复用动作后已抓的树；**F5** `wait_for` 自适应 poll（`max(pollMs,lastVerifyMs)`）；
   - **H1/H2 PTC 去冗余 `list_apps`**（显式 windowId + 身份充分时）；**B1 `screen_observe(window_id)` 快路径**（扩 `windowMap` 记录 + 0.87 `flatWindow` 元数据，缓存缺失/不一致/关闭一律回退 `list_windows`；快照仍必须由驱动 `get_window_state` 建立）；**G2** 合并动作后 `refreshSnapshotState`/读回/observe_after/expect_effect 为一次刷新；
   - **C1 0.87 native 展示图 JPEG**（`screenshotFormatArg` 门控，zoom 仍 PNG；传输/附件字节 −50–80% 为推测，需视觉准确率 A/B）；**A3** 能力探测 `--version`/`status` 并行（首调用顺手）。
3. **P2 UIA walk 长尾**：`max_depth` 下推需先做 0.87 新深度语义等价性验证；`max_elements` 是否短路 walk 未证实，先在大树夹具测量；`since`/`query` 主要省载荷/token 不省 walk；native/vision/OCR 默认 off 保持。
4. **P3 固定等待/安全成本**：type 焦点 300ms、paste 400ms、无 element 确认与前台预激活、密码保护、TTL/stop 锁存属于可靠性/安全红线，不缩短；`check_permissions` 超时/超时回执收窄仅限 advisory 信息面。
5. **资源**：默认仅 1 个常驻密码扫描 sidecar；0.87 MCP 子进程空闲 WS ~27MB/30 线程；PNG 流式裁剪峰值已约 17.7MB（旧 52MB）；`trajectoryFile` 关闭零 I/O。不新增第二条 MCP 连接（0.87 串行是 daemon 级风险且每连接 ~27MB）。
6. **度量**：`probe-plugin-perf` 增加 p50/p95、driver 调用计数断言、大/小/深树档（50/250/600 控件、PowerPoint/Notepad 大窗）、可选 `DSH_CU_PERF=1` 阶段计时（默认零开销）；性能正确性（72/72 精确一次+清理）与延迟趋势分开，避免为了保 PASS 掩盖回退。

---

## 8. 跨方向冲突与裁决（最关键的交叉思考）

| 冲突/张力 | 风险如果各做各的 | 裁决 |
|---|---|---|
| **拟真轨迹 ↔ 整体速度** | 每多一个轨迹点/停顿 = 0.87 MCP 队列多一次串行往返；30 步任务每步 +0.5s 会 +15s；若默认开启会抵消 fastMode/性能优化 | 拟真默认不变（`auto`），新 `natural` 显式 opt-in，硬上限 ≤600ms/≤3–5 点；`fastMode:balanced`/`off` 强制回退；轨迹规划/执行可被取消；速度和拟真指标分档报告（不混表） |
| **拟真轨迹 ↔ 输入所有权** | 前台真实输入持有时间被拉长（200–900ms/动作），期间用户输入可能被送到错误窗口；跨通道半拟真制造新不一致；覆盖层可能污染 verify_region/OCR | 每段前做活动/前台/lease 检查，用户抢占即放弃剩余段、不点击不重试；单一 MotionProfile 跨通道统一或 status 明示只覆盖哪些通道；不在推理空窗伪造微动作；overlay 不进入目标/验证基线（需测试补充） |
| **输入所有权 ↔ 整体速度** | 每条动作加 driver 级活动探测/锁会排队在 0.87 串行队列里，变成新的延迟源；`inputGapMs` 等待与快速路径冲突 | 活动探针只读、独立 sidecar/缓存、不占 driver 队列；只在真实输入/升级关键点检查；后台 UIA/读路径不加独占 lease；lease 只进程内本地微秒级；延迟增量进 p50/p95 SLO；不以速度绕过硬边界 |
| **测试裁剪 ↔ 安全/质量** | 直接删 oracle/L1/L2/安全测试或放宽 ENV 会掩盖真实 bug（如本日 verify 语义缺口、重复点击）；ENV 被当 PASS 或重试掩盖 FAIL | 先修真值/退出码/清理，再按风险分层；`sec01–04`/安全/契约/投递链/清理红线永不削减；oracle 全量进 nightly/release；ENV 只重试 1 次且记录，FAIL 不重试；mutation/覆盖率/flaky/逃逸率度量闭环；每月全量审计 |
| **测试提速 ↔ 性能测量** | 为省时间复用 fixture/reset 或并发，可能串扰准确测量；或者为了保 pass 把性能回归藏在无阈值报告里 | 桌面车道严格串行+锁；perf 的 72 次正确性断言与延迟中位报告拆分；fixture reset 仅作用于非性能测试或验证 reset 完全清状态；性能趋势用固定档位/n≥5 的 p50/p95，独立于正确性门禁 |
| **真实模型 L2 ↔ 门禁时长** | 24–38 min 且模型/额度方差大，放进每次阻断不可持续，仅仅“参考”又容易失控 | L2 不进阻断；插件臂每周 1 轮（2–5 min）、双臂/综合任务月度或按需；先修 timeout/ENV 分类，加 `--strict` 或报告解析后供夜间告警；真实模型成本/方差由研究预算承担 |
| **0.87 串行约束 ↔ 多版本兼容** | 为 0.52 写的并发优化/旧 verify_state/驱动 zoom 假设在 0.87 无效；新 driver-only 优化破坏回退兼容 | 所有优化按 `caps`/版本门控（`serializeMcp` 0.79+、`typeTextPreflight` 0.85+、`v087`/`hover`/`screenshotFormatArg`/`verifyStateTool`）；0.52.13 回退路径保持测试；代表版本 canary 仅在 `lib/driver` 阈值变化时跑，其余理论支持 |
| **拟真/风控资料 ↔ 产品合规** | 把附件中的反检测浏览/指纹/CDP 隐藏/CAPTCHA 方案带入产品，法律/条款/道德风险且检测对抗不可持续；对外宣称“不可检测”会误导用户 | 只吸收自然交互/可访问性/跨通道一致/HITL/官方 API 优先；不实现、不文档化、不测试任何检测规避；遇风控/验证码/条款禁止交还用户；报告/发布材料设置禁词审查 |

---

## 9. 建议推进顺序（综合 roadmap）

### 第 1 周（低风险高收益，可立即评审立项）
1. **测试真值与清理 P0**：修 `release-live` Notepad 自清理；统一并修复 ENV/FAIL/退出码（`verify-oracles --strict-env`、L1/L2 `--strict`、L2 timeout 类、perf ENV 类、`host-probe` 进程树）；oracle 单任务 ENV 重试/`--resume`；修文档旧计数/`.dsh-test` 卫生。
2. **门禁分层脚本 + 测量**：新增 `gate:pr` / `gate:merge` / `gate:nightly` / `gate:release`（先调用现有 runner 并汇总，不改断言）；落地 `gate-core 16` 与 perf default 1 轮+敏感 3 轮；给报告统一 schema；把 L1 官方臂/L2 移出默认阻断。
3. **输入所有权 Phase 0/1**：修文档口径与共享桌面收紧模板；升级点活动复查、前台恢复 CAS、`foreground_changed` 抢占映射、去私有拖拽重复恢复、`InputIdleMs` tick 修复；扩展 `probe-external-input`（发送前/中途抢占、前台 CAS、B0–B3 键盘活动）。
4. **CU 快赢第一批**：`check_permissions` 限时；`verifyLocal` 元素谓词快路径 + `expect_effect` 复用；PTC 去多余 `list_apps`；测量埋点/p50/p95/driver 调用数断言；密码扫描并行（带结构签名校验）做设计与小范围对照。

### 第 2–4 周（结构性收益）
1. **测试提速 P1**：oracle PowerShell 惰性加载/批处理、跳过空 `cleanup-initial`、`pass-2` 抽样；perf fixture reset 复用；L1 常驻 env helper + ENV 分类；离线 42 套并行；nightly 分日轮转 + flaky 清单 + golden/mutation 基线。
2. **输入 `InputCoordinator` Phase 2**（进程内）：lease/per-target lock/注入账本/取消/stop 集成 + fake-clock 单测；默认观察模式→按决策 enforce。
3. **CU 第二批**：`screen_observe(window_id)` 快路径（windowMap+flatWindow+全分支回退）、动作后刷新合并、0.87 native JPEG A/B、`max_depth` 等价性验证、`wait_for` 自适应 poll、PTC `run_code` 真实模型 A/B。
4. **拟真 `natural` 档 P0/P1**：纯函数规划器 + seeded PRNG + fake clock 测试；`cursorMotion: natural`（先仅前台 2–3 点短轨迹与拖拽曲线，严格上限/fastMode 降级/不默认）；文档明示延迟与部分通道限制。

### 第 2–3 月（按需/上游）
- 跨进程输入 broker + `autonomy.focusPolicy` 嵌套配置（需安全评审/产品拍板）；B2/B3 降级/弃用评估；IME/剪贴板策略。
- 0.87 上游请求：revision/`since` 真短路、ROI 裁剪、`run_steps`/`hover(path)`/键盘时序参数；`fastMode` 默认化仅在多任务/多模型数据证明 billable+步骤不劣化后讨论。
- 覆盖率/变异门禁常态化、每周/月全量审计、独立测试 Windows 专用会话（彻底消除用户 Notepad/前台锁/剪贴板争用）。

---

## 10. 需要用户/产品拍板的决策点

1. **测试门禁**：是否采用 PR/merge/nightly/release 四层？是否接受 merge 用 gate-core 16（全量 41 留 nightly/release）与 perf `default` 1 轮+敏感 3 轮、L1/L2 退出日常阻断？
2. **测试真值修复**：是否同意立即修 `release-live` 自清理、ENV/FAIL/退出码统一、oracle 单任务重试/`--resume`（这些会先暴露既有被 ENV 掩盖的问题，可能需要一次清理）？
3. **默认行为与兼容**：输入所有权 Phase 1 的“自动 L3/前台升级收紧 + 前台 CAS”是否可以作为默认改进（可能降低部分成功率但提升用户优先），还是先放在新配置/opt-in？是否新增嵌套 `autonomy.focusPolicy`（不增顶层 39 键）？
4. **输入协调器范围**：先做进程内 lease/per-target lock（推荐），跨进程 broker 是否立项？B2 `BlockInput/ClipCursor`/B3 移窗长期保留还是降级/弃用？
5. **拟真档位**：是否批准扩展 `cursorMotion` 枚举加 `natural`（保持 39 键、默认 `auto` 不变、fastMode 强制关闭）？接受每动作 +0.3–0.6s 的 opt-in 成本吗？键盘/滚动时序是否等驱动上游能力再做？
6. **模型调用预算**：是否批准 `PTC run_code` 真实模型 A/B（用于验证降低步数的实际收益）与 nightly L2 插件臂 1 轮？官方臂 L1/L2 是否仅保留月度研究？
7. **测试环境**：是否准备/使用专用 Windows 测试会话（避免用户 Notepad/前台锁/剪贴板监听）与固定桌面锁文件？是否接受 nightly 分日轮转而非每天全量？
8. **合规红线确认**：确认产品明确拒绝检测规避类能力（反检测浏览器/指纹伪装/CDP 隐藏/CAPTCHA 求解/代理池等）；对用户附件只采纳自然交互/可访问性/HITL/官方 API 优先部分，文档/回执禁用“不可检测/100% 原生/规避风控”措辞。

---

## 11. 本次调研的边界与未验证项

- 所有子报告为**只读调研**：没有运行真机/桌面/驱动/模型评测，没有修改产品代码或本机驱动/进程/配置；没有验证拟真 A/B、输入协调器、测试脚本修改的运行时效果。
- 5 份报告本身的耗时/错误证据来自仓库文档与已保留的 `evals/verify-runs/2026-12-29T03-39-50` 日志（以及历史 EVIDENCE §63–§105）；部分数字为估算并已在原报告标注假设。
- 本次仅新增 `docs/research/` 下 6 个 Markdown 文件（5 份子报告 + 本综合；均为未提交工作树文档），并修正研究文档内的发布包外链接与机器绝对路径；产品代码与默认配置未改。
- 待后续实施时验证的关键假设：oracle PowerShell 批处理的实际收益与语义等价、perf fixture reset 的零串扰、0.87 `max_depth`/`max_elements`/`ui_tree_revision` 语义、密码扫描并行签名校验的安全等价、`InputIdleMs` tick 行为、真实用户活动阈值、拟真模型参数与延迟/成功率的 A/B、L1 官方臂分类修复后的基线。
