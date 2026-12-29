# 04 — CU 速度研究：端到端延迟、吞吐、资源占用与模型步数/token

> 产品问题③：**如何做到更快的整体 CU**。
> 性质：只读代码/文档/探针结构调研；未运行任何真机、桌面、驱动或模型评测，未修改仓库其它文件。
> 数据基准：仓库当前工作树（`index.js` 等，2026-12-29 状态；默认驱动已切到 cua-driver 0.87.0，见 `docs/EVIDENCE.md` §105）。
> 标注约定：
> - `【代码事实】`：直接来自源码（路径:行）。
> - `【实测】`：来自 `docs/EVIDENCE.md` / `docs/CU-COMPARE.md` 已有真机记录（注明章节；均为 n=3、单机、脏桌面的方向性数据，除非另注）。
> - `【推测】`：基于代码的估算/假设，**未经测量**。
> - `【提案】`：设计建议，未实现。
> 引用中的“§”指 `docs/EVIDENCE.md` 的节号（除非标明 CU-COMPARE）。

---

## 0. 结论摘要（TL;DR）

1. **端到端时间由两个峰叠加**：(a) 模型步数 × 每步模型往返（含 prompt 重新 prefill 与输出），(b) 每次工具调用内的本地延迟。证据：追踪 `t05` 中位 24 步/224s（§22 AC6 摘要，n=5）；`computer_batch` 指导式 A/B 把 steps 11→3、wall −65.8%、billable −79.3%（§83 E3）；而 L1 单次操作耗时插件仍约为官方 2.9×（CU-COMPARE 汇总，rc.3）。**要“整体更快”，减少模型步数与工具调用数优先于抠单次毫秒；但单次链路的每一毫秒在每个回合里都会重复支付。**
2. **0.87 默认驱动下，单次延迟的结构性约束是 MCP 单队列串行**：driver 0.79+（含 0.87）对同一连接上的并发 `tools/call` 返回 `A turn is in progress`，插件按版本置 `serializeMcp` 并把所有 driver 调用 FIFO 排队（`lib/driver/capabilities.js:104-109`、`lib/driver/transport.js:584-592`、`lib/cua.js:112-121`）。因此**“并发发起多个 driver 调用”不再降低墙钟**（0.52 的并发 id 配对才降），任何多一次 driver 调用 = 多一次串行往返。当前热态 observe 至少 2 次调用（`list_windows` + `get_window_state`），另加密码扫描 sidecar；30s TTL 到期时还会在最前面插一次 `check_permissions`（0.87 实测 1125ms，§101）。
3. **能真正减少串行等待的方向**（都是“减少调用次数 / 合并信息 / 把非 driver 工作移出关键路径 / 缓存”而不是“并发 driver”）：
   - 把独立进程的 PowerShell **密码扫描与 `get_window_state` 并行**（需给 sidecar 返回结构签名以保持安全性，见 §3.5/§3.6）；
   - 0.87 **本地 verify 元素谓词快路径**省掉 `list_windows`（每次 verify 2→1 次调用），并让 `expect_effect` 复用动作后已抓到的树；
   - `screen_observe(window_id=...)` 借助 `windowMap`（当前仅存 window_id→pid，需扩展记录）+ 0.87 `flatWindow` 顶层元数据**省掉 `list_windows`**；
   - PTC `getState`/`listWindows` **省掉与窗口解析无关的 `list_apps`**；
   - 给 `check_permissions` 设**有界超时**并避免它排在最前阻塞关键路径（它是信息性权限面，非门禁，`lib/observe.js:118-125`）。
4. **UIA 树 walk 是最大树上的长尾**：`get_window_state` 成本随控件数线性增长（0.52 实测 50/250/600 控件与 PowerPoint 321 元素，600 控件约 6.5s，`since` 不省 walk，§3 行 83-84）。`fastMode: balanced` 的 compact+32 是**取树后的输出裁剪**（`lib/observe.js:930-938`），**省 token 不省 walk**；真正的 walk 降本只能靠驱动侧 `max_depth` 下推（0.87 depth 语义已变，待验证）或上游 revision/增量能力。
5. **安全成本不要在速度名义下去掉**：`type_text` 前台预激活（0.87 丢首字符，§95）、无 element 输入的 300ms 焦点 settle（`lib/actions.js:36-59`）、PTC paste 的 400ms 剪贴板沉降（§97/§98）、5s 密码扫描 TTL 与盲区重扫（§100/§101）、快照 TTL/generation/stop 锁存/密码硬拒绝都是既有实测或安全红线；速度设计必须在不破坏它们的前提下做。
6. **可立即落地的“快速赢”**（低风险、不改安全语义，详见 §5）：密码扫描并行化（带签名校验）、verifyLocal 快路径、expect_effect 复用、PTC 去冗余 `list_apps`、`check_permissions` 限时、测量埋点与 SLO。

---

## 1. 当前延迟/资源预算（按链路分解）

### 1.1 口径与基线

- 默认配置（`lib/config.js`）：`surfaceMode: dispatcher`（2 个可见工具）、`ttlMs: 60000`、`maxElements: 120`、`observeDedup: summary`、`fastMode: off`、`imageDedup: off`、`batchMode: off`、`passwordScan: auto`（常驻密码 sidecar，默认唯一默认-on 的 PowerShell helper）、`actionGuard: on`、`deliveryMode: auto`、`verifyAfterAction: off`、`visualEnhance: off`、`inputGapMs: 0`、`cursorMotion: auto`、`ptcBridge: off`、`autonomy.systemInput: auto`。
- Windows 默认 transport：持久 MCP（`cua-driver mcp --socket \\.\pipe\cua-driver`），初始化失败/旧驱动回退每次 `cua-driver call` 的 CLI（`lib/driver/transport.js:643-648`）。
- 数据时点：0.87.0 安装后 `probe-plugin-perf --profiles default,ablation --rounds 3` **72/72 PASS**（§105，报告未入库，仅有部分中位：default `ax_full` 868ms、`background_text` 2019.7ms、`coordinate_click` 1293.9ms；`ptc_paste` default-ptc 2987.7ms / ablation 2735.5ms）。更完整的 12 项中位来自 0.52.13 的历史轮次（§56/§59/§64/§82，见 §1.3 汇总表）。

### 1.2 分环节预算表

| # | 环节 | 代码位置（事实） | driver 调用 | 已有数据（实测/代码） | 性质 |
|---|---|---|---|---|---|
| 1 | `apply` 生命周期 | `index.js:133-188`；`lib/lifecycle.js:65-73` | 0（停止旧 helper、换代） | `resetSessionForApply` 停止旧 MCP/sidecar；`cuaWarmup()` fire-and-forget；`start_session` fire-and-forget；0.86+ 在能力探测后跳过主题调用（`index.js:180-187`） | 代码事实 |
| 2 | 能力探测 `ensureDriverInfo` | `lib/driver/info.js:31-66`；`lib/driver/capabilities.js:333-391` | 2 次 CLI `runOnce`：`--version`（超时 5s→重试 15s）+ `status`（5s），串行 | 0.52.13：`--version` 60/31ms、`status` 587/1261ms（§38）；首次 MCP 冷启动 `ax_full` r1 约 2.5s、后续约 0.7s（§56） | 实测 |
| 3 | `start_session` | `index.js:165`；`lib/cua.js:144-152` 自愈 | 1 | 0.87 首轮 99ms（§101）。0.87 串行下会占据队列头部 | 实测 |
| 4 | MCP `tools/call` 串行队列 | `lib/driver/transport.js:318,547-592,638`；`lib/cua.js:117-121` | 每个调用 1 次 | 0.87 daemon 拒绝并发（§90）；`enqueueRequest` 用 `queueTail.then(run, run)` 严格 FIFO | 代码事实 |
| 5 | `check_permissions` 权限面 | `lib/observe.js:127-152`；`lib/runtimeState.js:60-99` | 1（进程级 30s TTL + 在途合并） | 0.87 首轮 **1125ms**；TTL 过期后在 `native_screenshot r3` 等也出现 **~1.0–1.1s**（§101）；注释称驱动侧约 2s/次（`lib/observe.js:123`） | 实测 |
| 6 | `list_windows` | 主路径 `lib/observe/target.js:132-142`；另见 `lib/verifyLocal.js:239-242`、`lib/ops.js:302`、`lib/pipeline.js:41`、`lib/foreground.js:33`、`lib/actions.js:840` | 每次 observe 1 次；verify 每次 1 次 | 0.87 首轮 `list_windows` 1165ms（含串行排队）；缓存命中轮 `list_windows`+`get_window_state` 共 473/482ms（§101） | 实测 |
| 7 | `get_window_state`（树） | `lib/observe.js:628-661`；`lib/driver/capabilities.js:217-227` | 每次 observe 1 次（空树/缺图可能再 1 次） | 0.87 首轮 594ms（§101，fixture 51 元素）；0.52 合成 600 控件 **~6.5s**、50/250 控件同量级（§3 行 83-84）、PowerPoint 321 元素 ~1.7s；`since` 不省 walk（§3 行 84） | 实测（0.52 大树） |
| 8 | 观察后处理 | `lib/observe.js:927,995,1047-1097`；`lib/observe/diff.js:79-187,219-246` | 0 | 归一化/过滤/`diffObserve`（每元素 sha1+正则）/`dedupEvaluate`（对全量元素再 sha1）/渲染/JSON | 代码事实；耗时【推测】O(n) 数 ms 级 |
| 9 | 结构性密码扫描 sidecar | `lib/passwordScan.js:25-31,212-232`；`lib/observe.js:667-679,904-910,970-973` | 0 driver；PowerShell 持久进程 | 0.52 首次 observe（含冷启动/Add-Type）**7160ms**，第 2 次 379.6ms、第 3 次 356.7ms（§99）；盲区重扫 ~**186ms**（§101）；命中缓存且无盲区时跳过预热/扫描 | 实测 |
| 10 | 截图提交（native） | `lib/observe.js:301-354`；`lib/attach.js:15-25` | 随第 7 项 | fixture 940×799 PNG 约 39KB（CU-COMPARE §2）；真实窗口整窗 PNG 可达 ~1.45MB（§94）或 1906×1166（`lib/observe.js:780-782` 注释） | 实测 |
| 11 | 0.87 本地裁剪 zoom | `lib/observe.js:1423-1463,1301-1378`；`lib/observe/png.js:67-215` | 1 次 capture-only `get_window_state(screenshot_format:'png')` | 2560×1600 RGBA 3.1MB 裁 500×400：新流式 44.7–47.2ms / rssDelta~17.7MB（旧 60.3–65.3ms / ~52MB）（§99）；纯 JS 编解码 | 实测 |
| 12 | OCR / annotate / 像素 helper | `lib/visual/ocr.js`、`pixel.js`；`lib/observe.js:997-1033` | 0（默认 off） | 冷 1.23–1.40s，热 OCR +50ms / SoM +90–144ms / 像素比较 ~30ms（§72.2） | 实测 |
| 13 | native / vision | `lib/observe.js:499-541`；`lib/vision.js` | native：随第 7 项；vision：额外模型调用 | vision 走 `ctx.llm`（deepseek-flash）或 GLM HTTP（观察者模型往返），仓库**无**该项延迟实测 | 代码事实；时延【推测】百 ms–秒级 |
| 14 | 0.87 本地 verify | `lib/verifyLocal.js:234-301`；`lib/ops.js:119-216` | 每次 verify：1 `list_windows` +（元素谓词或要图）1 `get_window_state(max_elements:2000)`；stop 后首次另加 1 `start_session` | 无独立时延记录；0.52 驱动 `verify_state` 是 1 次调用 | 代码事实 |
| 15 | `wait_for` | `lib/ops.js:219-236` | 每轮 verify 的 2 次调用 | `pollMs` 下限 250、默认 1000；每次验证是完整 UIA 走查（注释“秒级”） | 代码事实 |
| 16 | 元素 click（后台 UIA） | `lib/actions.js:224-515`；`lib/human.js:131-192`；`lib/cua.js:227-329` | 1；若 `unverifiable` 且非 `element_token` 且路由不是 `accessibility`/`uia` 才 L3（+bring_to_front+click+restore） | §92 修复后 accessibility/uia 路由不 L3；`element_token` 不 L3 | 代码事实 |
| 17 | 坐标 click | `lib/capture.js:17-47`；`lib/actions.js:453-487`；`lib/human.js:55-112` | capture-only `get_window_state`（快照 `pointerCaptureReady` 恒 false，见 `lib/observe.js:485-491`）+ click；`foreground:true` 时 preflight = bring_to_front + click + restore | `probe` 的 `coordinate_click` 含 `observe + activate + click(relative,foreground:true)`；0.87 默认中位 1293.9ms（§105）；`move_cursor` 装饰移动仅确定前台且 0.86+ 无该工具时跳过，旧实测单次 2–3s（`lib/human.js:46-49`） | 实测/代码事实 |
| 18 | `type_text` | `lib/actions.js:556-639`；`lib/cua.js:220-243,289-299`；`lib/foreground.js:52-144` | 后台 1；0.85+ 前台/L2 预激活 = bring_to_front + type_text + restore（3）；失败/`text_delivery_stalled` 读回 = +1 `get_window_state` | 无 element 且 1s 内同窗口刚点击：最多等 300ms（`lib/actions.js:41-59`）；0.87 丢首字符修复（§95）；`text_delivery_stalled` 不重试（§101） | 实测/代码事实 |
| 19 | 组合键 `key` | `lib/actions.js:690-777`；`lib/driver/capabilities.js:186-200` | 1（0.87 `press_key+modifiers` 前台）；`foreground_unavailable` 时 L3 再 3 次 | 组合键一律前台（后台不更新修饰键态） | 代码事实 |
| 20 | 滚动/拖拽 | `lib/actions.js:781-833,849-1129`；`lib/ptc/native.js` | scroll（无 element）：capture-only + scroll；drag 依 steps/私有 helper；PTC scroll 走 UIA sidecar | UIA sidecar（`tools/uia-scroll.ps1` / `uia-text.ps1`）首次冷启动后中位 ~276–283ms（§53） | 实测/代码事实 |
| 21 | PTC `computer_cua` | `lib/ptc/tool.js:124-138`；`lib/ptc/tool-core.js:292-305`；`lib/ptc/tool-app.js:140-174`；`lib/ptc/tool-interact.js` | `getState`：`list_apps`+`list_windows`（Promise.all，0.87 下串行）+ `screen_observe(force:true)` 内 `get_window_state` + 密码扫描；动作走 `callInner`；paste 另 +clipboard_write、400ms、key | 0.52 中位（§64 后/§59）：`ptc_getState` 1.8–2.6s、`ptc_click` 2.0–2.7s、`ptc_typeText` 3.4–3.9s、`ptc_selectText` 7.1–8.4s、`ptc_paste` 2.7–5.0s；0.87 `ptc_paste` 2.99s（§105）；instrumented 调用数（C28 后）：typeText 5、selectText 9、paste 10、click 4（§64）；`paste` 固定 400ms 沉降（`lib/ptc/tool-interact.js:16,499-502`，§98） | 实测 |
| 22 | 固定等待/重试/超时回执 | `lib/pipeline.js:38-54`；`lib/driver/transport.js:51-54`；`lib/observe.js` 多处 | 超时：+500ms sleep + up to 2s `list_windows`；单次 driver 超时默认 30s | 超时 5 次/150s 占 549s 的 27.3% 于某历史长任务（§20 行 440） | 实测（历史） |
| 23 | 模型步数/token | `lib/observe/render.js`；`lib/observe.js:1052-1097`；`lib/dispatcher.js` | — | L2（alpha.1）：插件 9/9 PASS，总 wall 658.7s vs 官方 1238.7s（−46.8%），总 token 665,359 vs 2,867,262（−76.8%），steps 60 vs 116（CU-COMPARE §0.1）；0.87 L2：form 28.8s / scroll 57.6s / visual 56.2s vs 官方 103.3/135.8/99.9（§105）；观测负载：`ax_full` 51 元素 2196–2390 字符、`native_screenshot` 图 ~39KB（§82/§59） | 实测（n=3 方向性） |
| 24 | 常驻资源 | `lib/driver/transport.js`；`lib/sidecar.js:162-485`；`lib/visual/ocr.js:24-31` | — | 0.87 `cua-driver.exe mcp` 空闲：WS 27.2MB / private 3.7MB / 30 线程（§101）；默认仅密码扫描一个 PowerShell sidecar（`passwordScan:auto`，空闲 120s 退出）；OCR/像素/privateDrag 仅按需 | 实测/代码事实 |

### 1.3 历史 perf 数据汇总（同一探针，口径：每用例 3 轮中位 ms；脏桌面方向性）

| 用例 | 0.52.13 0.7.0 后首轮（§56/附录 A §7.2） | 0.52 复验（§59，行 1148） | 0.52 C28 后（§64 / CU-COMPARE §5） | 0.52 0.9.0 门禁（§61 行 1634） | 0.52 E0 基线（§82） | 0.87.0 升默认后（§105，仅列出的值） |
|---|---:|---:|---:|---:|---:|---:|
| default `ax_full` | 762 | 741.9 | 1021.5 | 959.3 | 1257.9 | 868 |
| default `ax_repeat` | 1366 | 1288.4 | 1889.3 | 1719 | — | — |
| default `native_screenshot` | 749 | 783 | 1192.6 | 856.9 | 853.5 | — |
| default `element_actions` | 2955 | 3096 | 3162 | 3573.2 | 2946.5 | — |
| default `background_click` | 1689 | 1596.4 | 1154.2 | 1710.9 | — | — |
| default `background_text` | 1913 | 1660.7 | 2998.6 | 1731.5 | — | 2019.7 |
| default `coordinate_click` | 1541 | 1548.1 | 1038.9 | 1858.7 | 1814.2 | 1293.9 |
| default-ptc `ptc_getState` | 2109 | 1811.2 | 2552.2 | 2309.6 | — | — |
| default-ptc `ptc_click` | 2131 | 2052.1 | 2668.8 | 2711.8 | — | — |
| default-ptc `ptc_typeText` | 3853 | 3414.2 | 3654.3 | 3898.9 | — | — |
| default-ptc `ptc_selectText` | 8102 | 7616.4 | 7139.7 | 8379.7 | — | — |
| default-ptc `ptc_paste` | 5021 | 4818.2 | 2691.5 | 4882.3 | — | 2987.7 |
| ablation `ax_full` | 434 | 556.2 | 645.2 | 554.2 | 714.8 | — |
| ablation `ptc_paste` | — | — | 2082.1 | 4999.4 | — | 2735.5 |

读表要点（事实）：
- 0.7.0 后的持久 MCP + 密码 sidecar + PTC 请求作用域把单次延迟从秒级降到百 ms 级（`ax_full` 4543→762ms，−83%），但**仍是脏桌面 n=3 波动数据**（同用例跨轮可差 30–100%）。
- C28 后的结构性收益有驱动调用数佐证（§64）：`ptc_typeText` 7→5、`ptc_selectText` 11→9、`ptc_paste` 14→10、`ptc_click` 5→4（显式 windowId 快照直通）；默认后台路径去掉装饰 `move_cursor`。
- `ablation`（`passwordScan/actionGuard/observeDedup:off`、`maxElements:300`、`ptcBridge:on`）与 default 的差就是默认安全/降噪项的价格：`ax_full` 约 +200–300ms（见各列 default vs ablation）。
- 0.87 升默认后的完整 12 项中位未在仓库留档（报告在 `%TEMP%` 已清），只有 §105 列出的 6 个值；**不能**把 0.52 的完整表当 0.87 的当前预算。

---

## 2. 最大瓶颈排序与根因（0.87 约束下）

### 2.1 排序（影响面 × 证据强度）

| 序 | 瓶颈 | 证据 | 影响面 | 现状判断 |
|---|---|---|---|---|
| P0 | **模型步数 × 每步往返**（模型延迟 + 每步 prompt 重发） | batch steps 11→3 使 wall −65.8%、billable −79.3%（§83）；t05 中位 24 步/224s、t01 12 步/114s（§22）；L2 端到端插件已靠更少步数/calls 领先官方（CU-COMPARE §0.1） | 端到端 | 最大杠杆；插件侧只能通过“减少每次观察负载、提供 PTC/批量、保持前缀稳定”间接影响 |
| P1 | **0.87 串行 MCP 队列下的“每次工具调用的 driver 调用条数”** | `check_permissions` 1125ms + `list_windows` 1165ms + `get_window_state` 594ms = 首轮 observe 2983ms（§101）；热态 473/482ms；verify ≥2 次；坐标 click 至少 2 次；PTC getState ≥3 次（list_apps+list_windows+get_window_state） | 每个工具调用 | 当前最大的**可控**单次延迟来源 |
| P2 | **UIA walk 随控件数线性** | 600 控件 ~6.5s、321 元素 ~1.7s、`since` 不省 walk（§3 行 83-84）；`max_depth` 仅客户端过滤（`lib/observe.js:977-979`）；`max_elements` 是否截断 walk 未知 | 大/深树 | 大树长尾；插件侧只能靠驱动下推/上游能力，或减少 observe 次数 |
| P3 | **密码扫描 sidecar 在关键路径** | 冷 7160ms（§99）；热 186–380ms/次（§99/§101）；`pipeline.js:184-191` 在**任何输入动作前后清空缓存** → observe→action→observe 循环中每次 observe 都重扫；盲区规则使含普通文本框的窗口即使无动作也重扫（§101） | 每次 Windows 观察 | 可通过并行化完全隐藏（sidecar 独立进程） |
| P4 | **固定等待/重试/超时** | paste 400ms（§98）；type settle 300ms（`actions.js:41-59`）；超时回执 +500ms+≤2s（`pipeline.js:38-54`）；`wait_for` poll ≥250ms；L2/L3 重试（3 次 bring_to_front+action+restore） | 特定路径/尾部 | 多数是可靠性与安全性所需；仅超时回执/有界权限面可收紧 |
| P5 | **重复/可省调用** | `screen_observe(window_id)` 仍 `list_windows`（`observe/target.js:132-142`）；PTC `getState` 每次 `loadAppAndWindows`（`tool-app.js:151`）；`expect_effect` 与 `observe_after` 各自再抓一次树（`lib/readback.js:222,291`）；`check_permissions` 到期插队（`observe.js:854` 先于 861） | 每次 observe/verify/PTC | 代码层可消 |
| P6 | **编码/传输/资源** | PNG base64 过 JSON-RPC 管道；本地 PNG 裁剪 45–65ms、17.7MB rssDelta；附件落盘；Node 侧 sha256/sha1/正则 | 视觉/大树 | 通常被 P1–P4 淹没；native 图 ~39KB 时影响小，整窗 ~1.4MB 时值得换 JPEG |

### 2.2 0.87 下不再适用的旧方案（事实）

1. **“并发 driver 调用降墙钟”**：0.52 允许按 id 配对并发（`transport.js:586` 注释），插件曾用 `Promise.all` 并行 `driverAccess` 与 `list_windows`（§64）、并行 `list_apps`+`list_windows`（`lib/ptc/tool-core.js:131-138`）。0.79+ 起 `serializeMcp` 强制 FIFO；0.87 默认，这些 `Promise.all` 仍正确但**只改变排队顺序，不减少总等待**（§101 明确指出“调整调用顺序不减少总等待”）。
2. **驱动 `verify_state` 一次调用**：0.87 已移除（`capabilities.js:136` `verifyStateTool=false`）；本地等价每次 ≥2 次 driver 调用且 `max_elements:2000`。
3. **驱动 `zoom` 区域截图**：0.87 已移除（`zoomTool=false`）；本地整窗 PNG + 流式裁剪替代（需传输整窗 PNG，通常比 0.52 的 zoom 单次响应大）。
4. **依赖 `screenshot_frame`/帧空间校准**：0.87 `screenshotFrame=false`、`flatWindow=true`，`frameSpace` 退化为 screen；`zoomLocalCrop` 依赖本次 PNG 实际像素尺寸（`observe.js:1314-1316`）。
5. **`since` 差分降延迟**：0.52 实测不省 walk，仅省载荷（§3 行 83-84）；不能当主要提速手段。
6. **`max_depth` 客户端过滤当“省时”**：它只减少渲染/快照条目，不减少驱动 walk。

### 2.3 0.87 可利用的新能力

| 能力 | 来源 | 可用点 | 状态 |
|---|---|---|---|
| `flatWindow`：顶层 `window_bounds/window_title/app_name/pid/window_id`（无 `window` 对象/无 `screenshot_frame`） | `capabilities.js:129-137`；§90/§95 | observe 快路径的元数据来源（省 `list_windows` 后仍能拿到标题/bounds/pid） | 代码已用（`normalizeWindowState`） |
| `get_window_state` 的 `screenshot_format`/`screenshot_quality` | `capabilities.js:132` `screenshotFormatArg`；§90 | native 展示改 JPEG 降传输；zoom 裁剪仍需 PNG | 目前只在 zoom 传 `png`（`observe.js:1436`） |
| 响应字段 `elements_complete/truncated/ui_tree_revision/capture_coverage` | §90 响应键 | verifyLocal 限长后的 fail-closed（`elements_complete`）；revision 做缓存验证（语义待上游确认） | 未使用 |
| `hover`（取代 `move_cursor`）、`press_key` 带 modifiers | `capabilities.js:186-212` | 装饰动画/组合键 | 已适配 |
| 回执归一化（十六进制 HWND、`background_occluded`、`foreground_changed`） | `cua.js`/`normalize.js`/`classify.js`；§93/§95 | 减少失败重试 | 已适配 |
| 输入修复（CRLF type_text、重复末字符、2s 挂起拒绝、UIA 批量） | §90 | 可能减少 `text_delivery_stalled` 类失败重试 | 未量化 |
| `run_steps`（预读 token、整批校验） | §90 | 未来“一次 driver 调用多步”的候选 | 未集成 |

---

## 3. 设计方案（Effort / Impact / Risk / 正确性约束）

Effort：S ≤ 1 天，M 2–4 天，H > 1 周。Impact 以单次工具调用 p50 的预期改善或模型步数衡量；**均为提案，未实现**。

### 3.0 总表

| ID | 方案 | 作用点 | Effort | Impact | Risk |
|---|---|---|---|---|---|
| A1 | `check_permissions` 有界超时 + 不入关键路径队首 | `observe.js`/`cua.js` | S | 尾延迟 −0.5–1s（TTL 到期轮） | 低 |
| A3 | 能力探测 `--version`/`status` 并行 | `capabilities.js:377-382` | S | 首调用 −0.3–1s | 低 |
| B1 | `screen_observe(window_id)` 快路径（windowMap+flatWindow，失败回退 `list_windows`） | `observe/target.js`/`observe.js` | M | 每次显式 observe 省 1 次 driver（热态约 −0.15–0.4s【推测】） | 中 |
| C1 | native 展示图用 0.87 JPEG（`screenshot_format`/`screenshot_quality`） | `observe.js`/`captureWindowBytes` | S | 传输/附件字节 −50–80%【推测】 | 低–中 |
| D1 | 密码扫描与 `get_window_state` 并行（sidecar 返回结构签名，签名不符则同步重扫） | `observe.js`/`passwordScan.js`/`tools/uia-password-scan.ps1` | M | 每次 observe（文本窗口）隐藏 0.19–0.5s | 低（有签名校验）/中（脚本改动） |
| D2 | 无文本输入角色时跳过 sidecar 扫描（需跨框架安全认证） | `passwordScan.js`/`observe.js` | M | 每次 observe 省 0.19–0.5s | 中–高（安全，需认证） |
| F1 | verifyLocal 元素谓词快路径：pid 已知且仅元素谓词时直接 `get_window_state`，失败再回退原 `list_windows` 路径 | `verifyLocal.js:234-273` | S–M | verify/wait_for/expect_effect 每次 −1 driver（~0.2–0.5s） | 低–中（语义映射要测） |
| F2 | `expect_effect` 复用 `observe_after`/输入回读已抓的 `get_window_state` 结果 | `readback.js`/`ops.js`/`verifyLocal.js` | M | 组合后置参数时 −1–2 driver | 低 |
| F4 | verifyLocal 限长 + `elements_complete` 感知的 unknown（避免 2000 元素全树 walk） | `verifyLocal.js:263-269` | S | 大树 verify −树 walk 尾部 | 低（fail-closed） |
| G2 | 多个后置选项合并为一次 `get_window_state` 刷新 | `readback.js`/`actions.js` | M | opt-in 后置参数流 −1 driver | 低–中 |
| H1 | PTC `getState` 显式 windowId + 新鲜快照/身份缓存时跳过 `list_apps`/`list_windows` | `ptc/tool-app.js:140-160` | S–M | getState −1–2 driver（~0.2–0.6s） | 中（身份/策略） |
| H2 | PTC `listWindows`/facade `getWindows` 复用 3s 身份缓存，不重复 `list_apps` | `ptc/tool-core.js`/`tool-app.js` | S | −1 driver | 低 |
| I2 | `max_depth` 下推（0.87 新深度语义） | `observe.js`/`observe/*` | M–H | 深树 walk −30–70%【推测】 | 中（等价性） |
| J1 | PTC `run_code` 真实模型 A/B（把 N 次工具调用折叠成 1 次） | evals only→指引 | M | 步数/calls 大幅下降【推测】 | 低（评测） |
| K3 | 阶段耗时埋点（env 开关）+ p50/p95 + driver 调用数断言 | `evals/`+可选 `lib/` | S | 可测量性 | 低 |

### 3.1 能力/权限缓存与会话复用

- **A1 `check_permissions` 有界超时**：`driverAccess()` 当前用默认 30s 超时（`lib/observe.js:135` 调 `cuaCall('check_permissions', {})` 无 `timeoutMs`）。0.87 串行下它若卡住会把后面 `list_windows`/`get_window_state` 全堵住，最坏 30s；而且它在 `screenObserve` 里是**第一个入队**的（`observe.js:854` 在 861 之前）。它是信息性权限面（“非门禁”，§101），代码也只把它写进 `accessNote`。提案：给它单独的短超时（如 2000–2500ms，`{timeoutMs: 2000}`），超时返回 null 且不写缓存（现有语义）；并在三向测试中确认超时不影响 guard/policy/desktopFallback 的语义（`desktopFallback` 现 `await access`，放宽为 2s 上限后需确认降级路径仍能及时返回）。**正确性约束**：不能因为超时而把权限面误报成“低权限”；`access` 仍只增注记、不参与判断；30s TTL 语义不变（只缩短最坏等待，不延长陈旧期——超时后下次调用会重试探测）。
- **A2 会话复用 / lazy `start_session`**：仓库已评估并延后（§101/STRUCTURE-REVIEW §13.2）：`apply` 即发 `start_session` 与 `cursorTheme` 契约、测试 B9 耦合；空闲成本仅 ~27MB/30 线程。结论：**不建议**在无新测量下改 lazy；如做，需先量化 apply→首个工具调用的间隔。可做的小项：0.87 `apply` 已跳过主题调用（`index.js:180-187`）。
- **A3 能力探测并行**：`detectCapabilities` 中 `--version` 与 `status` 串行（`capabilities.js:368-382`）。两者都是独立 CLI 只读探测；`Promise.all` 可省约 min(两者耗时)，例如 0.52 的 587–1261ms `status` 与 60ms `--version` 并行 ≈ 省 60ms；若 `--version` 超时会拖慢——保持“version 超时则跳过 status”的语义需改为 race 逻辑。收益仅限首次调用（之后进程内缓存）。风险低，收益小，列为顺手项。
- **A4 不要在 0.87 上开第二条 MCP 连接做只读验证**：每个 `cua-driver mcp` 子进程 ~27MB WS；且 daemon 的 “A turn is in progress” 很可能在 daemon 实例级而非仅连接级（§90 消息）；即便可行也会与主队列竞争驱动器内部状态。**不做**。需向上游确认（见 §6）。

### 3.2 MCP 请求流水/并发与串行的边界

- **事实**：串行在 `createMcpTransport.enqueueRequest`（`transport.js:587-592`）实现；`cuaCall` 首次看到 `caps.serializeMcp` 时 `setSerialize(true)`（`cua.js:119-121`）；0.52（<0.79）不串行，保持并发配对。所以任何“把两个 driver 调用并行”的设计对 0.52 可能仍有效，对 0.87 无效。
- **能做的**：(a) 减少调用次数（见 §3.3–3.9）；(b) 让**非 driver** 的工作（PowerShell sidecar、Node 计算、附件写入）与 driver 调用并行——这是 0.87 下唯一真正的并行面；(c) 收紧 advisory 调用的超时（A1；`list_windows` 用于提示的 2000ms 上限已存在于 `ops.menu`/`pipeline.timeoutContextFor`），避免队首长阻塞；(d) `wait_for` 轮询间隔按“上一次 verify 耗时”自适应（至少 `pollMs`，或 `max(pollMs, lastVerifyMs)`），避免队列积压（每轮 2 次串行调用，10s 等待可能压入 10+ 条请求）。
- **不建议**：把 `list_windows` 与 `get_window_state` 并发（0.87 无效且改变顺序）；在 `cuaCall` 层做请求合并（逻辑强耦合、易破坏 token/语义）；跨 `computer_cua` 调用缓存（违反 `request-scope.js` 的 C22 不变量：单次请求作用域、不跨调用缓存，`docs/CONFIGURATION.md` §2.8）。
- **上游候选（Deep/H）**：0.87 的 `run_steps`（预读 token、整批校验，§90）或未来真正的批处理工具，能让一次 driver 调用完成多步；插件侧需要先在 `capabilities.js` 定义能力标志、再评估快照/token 语义，不能绕过现有每步守卫（batch 的每步仍走完整管线，`lib/batch.js` 头注释）。

### 3.3 window/snapshot 缓存与增量 diff/query

- **B1 `screen_observe(window_id)` 快路径（建议 M）**：
  - 现状：`pickObserveTarget` 无条件 `list_windows({on_screen_only:true})`（`observe/target.js:132-142`），即使调用方给了 `window_id`；随后 `fetchWindowTree` 再 `get_window_state`。0.87 串行下这是 2 次驱动往返。
  - 设计：当 `args.window_id` 显式给出且 `windowMap` 中有该窗口的 `pid` 时，直接调 `get_window_state(pid, window_id)`；用 0.87 `flatWindow` 返回的 `window_bounds/window_title/app_name/pid` 刷新 target 元数据。**注意**：`lib/windowMap.js` 当前只存 `window_id → pid`（注释明确“只做缓存，不参与目标选择”）；B1 需要把它扩展为记录最近一次 `list_windows` 的 `{pid, title, app_name, bounds, at}`（仅供预判/元数据回填，不参与动作目标绑定），或接受在 `get_window_state` 返回后再做 overlay/shell 判定。以下任一情况回退原 `list_windows` 路径（fail-closed，结果与现状一致）：(1) windowMap 无该 window_id；(2) `args.window` 也给了且与 pid 不一致；(3) `get_window_state` 报窗口不存在/pid 不匹配/返回 pid 与缓存 pid 不同（HWND 复用）；(4) 需要 `frontWindow` 做 `foregroundHint` 时可省略提示（提示是 advisory；或回退）。`is_on_screen`、overlay/shell 过滤：0.87 响应含 `app_name`/`window_title`，可用与现 `isAgentOverlayWindow` 相同的判定在取树后兜底；显式给 overlay 的错误语义需保持一致（先按扩展记录预判，命中则回退 list_windows 走原路径；记录缺失也回退）。
  - 正确性约束：**快照仍必须由驱动 `get_window_state` 的 `snapshot_id`/element_token 建立**，缓存只替代“选窗”，不替代“取树”；`notFound` 回执列表与快照保留/清空规则不变（缓存失败→回退原路径→原逻辑）。验证：为每个错误分支写离线 stub 断言（窗口被复用、窗口已关、pid 不一致、title 变化）。
  - 预期：每次显式 observe 省 1 次 driver 调用（热态 `list_windows` 单独耗时未单列；参考 0.87 热态 list_windows+get_window_state ≈ 473ms，省 0/3–1/2 即约 150–300ms【推测】）。
- **B2 短 TTL `list_windows` 读缓存（S，风险中）**：为纯读路径（`menu` 的候选窗口、`verifyLocal` 的窗口 exists 判定、`activate` 的 pid 查询）提供 250–500ms 单飞缓存，**任何** `INPUT_MUTATION_TOOLS` 动作完成、`screen_observe` 失败、`app_launch`、stop/resume/apply 立即失效。不得用于建立/校验动作目标（动作目标必须来自快照绑定）。收益有限（只对同一时刻的多读调用），风险是窗口列表陈旧导致提示/候选错；只在能证明“不改变任何判定语义”时才做。**默认建议不做**，除非 B1 落地后仍有成串 list_windows。
- **B3 `query` 只读视图**：驱动侧传 `query`（`observe.js:636`），只读且清旧快照（`observe.js:940-941`、`RUNTIME-PIPELINE` §4.4）。它降 token/省模型阅读，不改变驱动 walk 次数；保持现状，不建议用它替代动作前 observe。
- **B4 `ui_tree_revision` 增量**：0.87 响应含 `ui_tree_revision`（§90）。如果 `get_window_state` 支持传入 revision/since 并在未变时短路（未知，需读 0.87 SDK/源码确认；0.52 的 `since` 不省 walk，§3），可做“revision 未变且快照未消费 → 直接返回原快照 + 短回执”。**前置**：确认接口语义与 snapshot_id/element_token 轮换规则（§3 记录每次响应都铸造新 snapshot_id，不能复用旧 token）。列入上游/研究，未确认前不写产品代码。
- **B5 快照条目补字段**：`cacheSnapshot` 只存 token/role/label/value/is_password/actions（`observe.js:441-455`），没有 `enabled/selected`。若补存（不进模型输出），verifyLocal 的 `enabled/selected` 谓词可在“新鲜且未消费”的快照上零调用求值；但典型 `observe→action→verify` 循环里快照已被消费，收益窄，且“用模型看过的快照当验证证据”削弱验证独立性。**不建议默认启用**。

### 3.4 局部裁剪/减少数据量

- **C1 0.87 native 图改 JPEG（S）**：0.87 `get_window_state` 支持 `screenshot_format(png|jpeg)` 和 `screenshot_quality`（§90；`screenshotFormatArg` 只在 0.87 为 true，0.86 传会被拒，`capabilities.js:132`）。当前 `native`/`captureWindowBytes` 都只要 PNG（`observe.js:374-379, 642`；`commitScreenshot` 按 `state.screenshot_mime_type` 保存）。提案：native 展示路径在 0.87 传 `screenshot_format:'jpeg'`（默认质量），`zoom` 裁剪路径保持 PNG（`cropPng` 只吃 PNG）。收益：整窗 PNG 实拍可达 1.45MB → base64 约 1.93MB 过 JSON-RPC 管道、Node 解码/落盘/模型输入；JPEG 通常 50–80% 更小【推测，未在 0.87 实测】。风险：(1) 模型图像 token 计量按尺寸而非字节（多数 provider），省的是传输/附件/时延，不是 token——需真实模型 A/B 验证视觉准确率不降（小字/抗锯齿/二维码场景）；(2) `imageDedup` 的字节哈希语义随编码变（仍是同编码内比较，OK）；(3) 0.52/0.53–0.86 不能传该参数（`screenshotFormatArg` 门控）。正确性约束：`mediaType` 与附件 MIME 已按 `image/jpeg` 处理（`normalize.js` 已归一化）；`from_zoom`/`screen_zoom` 不受影响。
- **C2 本地 PNG 裁剪微优化（S，收益小）**：`cropPng` 已是流式 `createInflate` + 两行缓冲（`lib/observe/png.js`），§99 实测 44.7–47.2ms/2560×1600→500×400、rssDelta 17.7MB。可选：`deflateSync` level 6→3（缩略图大小略增，CPU 略降）——需先测是否在噪声内；不建议为此改代码除非埋点证明它占 zoom 路径显著比例（zoom 还需 1 次整窗 PNG 驱动调用，通常更大）。
- **C3 观察文本负载**：`fastMode: balanced` 已有（大树 >60 元素默认 compact+32，实测 observe 字符 −71.6%、billable −47.2%，§89；边界恢复可能吃掉收益，§91）；`observeDedup` summary stub 427 字符 vs 2390（§82）。保持默认 off；不要新增“全局 compact”（小窗口读值任务曾 2/3 失败，§88）。
- **C4 OCR/annotate/像素**：默认 off（`visualEnhance: off`）零 spawn；开启时首次冷启动 1.2–1.4s，做 `ensureReady` 预热只在预测会触发时（如 degraded 或 <5 元素）才值得，否则把冷启动成本转嫁给普通观察。保持现状，不新增默认预 heat。

### 3.5 sidecar 常驻/合并/预编译

- **D1 密码扫描与取树并行（S–M，本轮最推荐的观察端快速赢）**：
  - 现状：`screenObserve` 在目标确定后、`fetchWindowTree` 之前只做 `ensurePasswordScanReady`（仅启动进程，不发 `{hwnd}`，`observe.js:904-906`），真正的 `scanPasswordsCached` 在 `get_window_state` 返回之后串行 await（`observe.js:971-973` → `passwordScan.js:212-232`）。它们完全是两个进程：driver（MCP）和 PowerShell sidecar，**不受 0.87 MCP 串行约束**。
  - 设计：在目标 hwnd 确定（`window_id` 已知，或 `list_windows` 刚选出 target）且本次不是缓存命中时，**立即**向 sidecar 发一个扫描请求（与 `get_window_state` 并行）；返回后计算 `passwordScanFingerprint(title, elements)` 与缓存判定：
    - 若缓存仍有效（TTL+指纹+无盲区）→ 丢弃并行扫描结果，用缓存（与现状一致）；
    - 若需要新扫描 → 采用并行扫描结果，但**必须校验 sidecar 返回的结构签名**（title + 元素数 + 每元素 role/label/rect/IsPassword 的摘要，或脚本返回其扫描到的 UIA 树摘要）与本次 `passwordScanFingerprint` **一致**；不一致说明扫描与取树之间 UI 变了 → 同步重扫一次（保持“扫描不早于取树”的既有时序安全性）；仍不一致/失败 → 返回 null 降级启发式。
    - 顺带把 `hasUnverifiedTextEntry` 的盲区判定改为基于“本次元素 + 采用的结果”：若采用的是并行扫描且该文本输入未被扫描覆盖且启发式未判密码 → 同样强制同步重扫（与 §101 修复一致）。
  - 预算：典型扫描 186–380ms（§99/§101），并行后完全落在 `get_window_state`（热态 ~300–500ms）之内，实质把 observe 的串行链缩短约 0.19–0.38s；冷启动（7.16s 首次）仍主要取决于 `Add-Type`，预 warm 已部分遮蔽。
  - 正确性约束（红线）：(1) 凭据硬保护不得因“旧扫描”漏标——签名校验 + 不一致重扫把窗口压到接近零（只有扫描与取树之间变化且签名恰好一致才可能，概率与现状“取树后扫描期间变化”同级）；(2) 失败/超时仍返回 null 走启发式（`passwordScan.js` 头注释）；(3) `passwordScan:off`/非 Windows 零 spawn 不变；(4) 任何输入动作前后 `clearPasswordScanCache` 不变（`pipeline.js:184-191`）；(5) sidecar 仍由 `lib/sidecar.js` 统一管理（超时从入队计时、stop/dispose 清理）。
  - 测试：离线 fake scanner 断言“并行结果签名一致才采用、不一致触发第二次同步扫描、缓存命中时丢弃结果”；真机用 §101 的动态翻转夹具（首轮观察后外部切 `UseSystemPasswordChar=true`）验证仍硬拒 `computer_type`。
- **D2 无文本输入时跳过扫描（M，安全需认证）**：当前 `markStructuralPasswords` 只要 `elements.length>0` 就扫（`observe.js:668`），即使窗口里没有任何文本输入控件（如纯按钮/列表窗口）。提案：仅当 `elementsAll` 中存在 `isTextEntryRole` 或启发式密码候选、或角色不在“已认证不含密码”集合时才需要扫描；**但这必须由跨框架探针证明**（经典 Win32 Edit、WPF PasswordBox/TextBox、WinUI PasswordBox、WinForms TextBox、Win32 ComboBox/Edit 子类、Electron/Chromium input[type=password]、Office 等），否则一个 role 非文本但实为密码的控件会漏标。未认证前不做。
- **D3 不合并 sidecar**：默认仅密码扫描一个常驻 helper；OCR/像素/privateDrag/background-input 默认 off（`STRUCTURE-REVIEW` §13.2 延后决策：合并会耦合生命周期/超时/失败隔离，收益不足）。保持。
- **D4 侧车预编译/常驻**：`createPersistentSidecar` 已“一次 `Add-Type` + 逐行 JSON”（`lib/sidecar.js:162-485`；`passwordScan.js:7-11`），空闲 120s 退出、`ensureReady` 预热（`sidecar.js:446-457`）。可做的小项：`ensurePasswordScanReady` 在“缓存命中可跳过”时已跳过（`observe.js:904`）；无需新增。

### 3.6 密码扫描与缓存盲区

- 现状（事实，安全性优先的取舍，§100/§101）：TTL 5s 固定不滑动；16 条 FIFO；失败不缓存；`hasUnverifiedTextEntry` 使“含未被启发式/缓存矩形覆盖的文本输入”的窗口**每次观察都重扫**（实测重扫 186.3ms）；任何 `INPUT_MUTATION_TOOLS` 动作前后清空整个 per-Agent 缓存（`pipeline.js:184-191`）→ 真实 agent 循环（observe→act→observe）里缓存几乎总是 miss，5s TTL 主要惠及“连续观察无动作”（dedup/stub）的情形。
- **结论**：不要尝试放宽 TTL/盲区规则换速度（安全红线，且 §101 刚收紧）；把成本并行化（D1）是正确方向。若需要进一步降本，只能做 D2（需认证）或优化 `tools/uia-password-scan.ps1` 本身（如 UIA CacheRequest/减少跨进程往返；属 PowerShell 侧改动，需等价性测试 + 安全探针 13/13 + 动态翻转夹具）。
- 另一个可测点：`scanPasswordsCached` 的 `scanner({hwnd, timeoutMs})` 超时 5000ms 从入队计时（`passwordScan.js:88`）；并行化后要确保超时仍涵盖等待（P1 已用 `timeoutFromEnqueue`），且 stop/dispose 能取消在途扫描（`sidecar.request` 的 stop 语义已处理 `resetChild`）。

### 3.7 verify 复用/快照校验

- **F1 verifyLocal 元素谓词快路径（S–M）**：`verifyStateLocal` 无条件先 `list_windows({})`（`verifyLocal.js:239-242`），再按需 `get_window_state`（`255-269`，`max_elements:2000`，独立 session `${CUA_SESSION}-verify`，不碰主动作 token）。当 `pid>0` 且所有谓词都是 `element` 类型时，`list_windows` 只用于确认窗口存在（以及省略 pid 时解析 pid）。提案：直接带 `pid + window_id` 调 `get_window_state(tree_format:'elements', max_elements:…, include_screenshot:false)`；成功 → 窗口存在，按 `evaluateLocalElement` 求值（与现状逐字段一致）；失败 → 回退调用 `list_windows` 并走**现状原逻辑**，保证逐字段一致（注意现状：窗口不存在时 `hit=null → state=null → elements=null`，元素谓词得到 `unknown(observation_unavailable)` 而非 unsatisfied；只有 `window` 谓词才由 `evaluateLocalWindow` 判 unsatisfied；窗口存在但取树失败同样是 `unknown(observation_unavailable)`）。含 `window` 谓词或 `pid` 缺失时保留原路径。正确性约束：三态聚合（unknown 永不算成功）不变；`include_screenshot` 仍走 capture-only PNG；独立 session 的 start/end 生命周期不变（stop 后首次要 `start_session`，会多 1 次调用，原路径同样存在）。测试：`tests/tools.smoke.mjs` B1/B4 的 stub 需新增断言“元素谓词只发 1 次 get_window_state、失败时才补 list_windows 回退”，并保留 0.52 驱动 `verify_state` 分支不动。
- **F2 `expect_effect` 复用（M）**：`runActionObserve`（`readback.js:222`）与 `runExpectEffect`（`readback.js:291` → `verifyOnce` → verifyLocal 或 verify_state）在同一次动作后各自取树。提案给 `verifyOnce/verifyStateLocal` 接受可选的 `{state, rawElements, windowList}` 快照数据；当 `observe_after:true` 已抓到树时直接求值，不再调 `get_window_state`（窗口谓词仍需要 `list_windows` 的 bounds，除非动作前快照的 `screenOrigin` 可用——注意 bounds 语义是窗口外框，不能拿 screenshotOrigin 顶替）。没有现成树时保持原路径。约束：密码/Document 不可信区域规则、`observed_json` 形状、`unknown_reason` 取值不变；`include_screenshot` 的 verify 仍需单独调用。
- **F4 verifyLocal 限长（S）**：`max_elements: 2000` 对大树等价于整树 walk（可能数秒，§3 行 83-84）。0.87 响应有 `elements_complete`/`truncated`（§90）。提案：默认上限降到如 500，且当“未匹配 + `elements_complete===false`”时返回 `unknown(observation_unavailable)`（而非 `unsatisfied`/`satisfied`），保持 fail-closed；`include_screenshot` 不受影响。风险：真实目标在 500 之外时从 satisfied 变 unknown（对 `wait_for` 表现为超时、对 `computer_verify` 表现为 unknown），需在 WPF 大树夹具上量化命中率与代价；作为可选配置前先 A/B。
- **F5 `wait_for` 自适应 poll（S）**：`pollMs` 现有下限 250/默认 1000（`ops.js:220-221`）；每次 verify ≥2 次 driver 调用。改为每轮结束后 `await sleep(Math.max(pollMs, lastVerifyMs))`，避免在慢环境里把队列排满。不改语义。
- **F3 快照派生验证**：见 B5，默认不做。

### 3.8 动作后验证开销

- 默认值保持：`verifyAfterAction: off`（A/B 无收益且尾部 533s，`lib/config.js:65-72` 注释与 §24.3 行 581）；输入回读只在 delivery 失败/`unverifiable`/`suspected_noop`/已有 `inputUnconfirmed` 时执行（`lib/readback.js:107-125`）；`settle_ms`/`observe_after`/`expect_effect`/`verify_region` 均 opt-in。
- **G2 合并且仅一次刷新（M）**：`buildPostChecks`（`actions.js:65-112`）按顺序执行 `waitSettleMs` → `finishRegionProbe` → `runInputReadback`（可能 `refreshSnapshotState`）→ `runActionObserve`（又 `refreshSnapshotState`）→ `runExpectEffect`（`verifyOnce` 再取树）。若调用方同时传 `observe_after+expect_effect` 或读回后再 `observe_after`，会重复 `get_window_state`。提案：一次 action 内维护 `postState` 缓存：`runInputReadback` 与 `runActionObserve` 共享同一次 `refreshSnapshotState` 结果（保持 `commitHistory` 语义：若两者都要，先以 `false` 计算读回与差异，再在动作后观察需要时提交历史一次）；`expect_effect` 用 F2 复用该 `rawElements`。约束：结构性变化清快照、`inputUnconfirmed` 门禁、回执文案顺序与既有测试断言（`tests/` 中 `postInputVerify`、observe/actions 相关断言）需逐个核对。
- **G3 300ms type settle**：MCP 持久后 WPF 快速 click→type 丢前缀是实测（§56，300ms 5/5 稳定，注释 `actions.js:36-40`）；保留。仅当同一进程内能证明“驱动已确认焦点”才可提议替代——目前无此信号。
- **G4 原生对话框/按钮/菜单 fallback**：`nativeDialogs:auto` 只在空树模态时触发；`nativeButtonTrigger`/`nativeMenus` 默认 off。保持；`runSidecarJson` 每次 spawn（`sidecar.js:54-156`）在开启后是 1.2s 级成本（`CONFIGURATION.md` §4），不在默认路径。

### 3.9 PTC 预取/去重

- **H1 `getState` 去冗余（S–M）**：`getState` 无条件 `loadAppAndWindows(pid)`（`ptc/tool-app.js:151`）→ `Promise.all(list_apps, list_windows)`（`ptc/tool-core.js:131-138`，0.87 下串行 2 次）→ 再 `screen_observe(force:true, window_id, maxElements, ...)`（`withPrefetchedWindows` 只省 `screen_observe` 内的 list_windows，前面已付过）。提案：当 `params.windowId` 显式给出且 `appIdentityCache`（`observe.js:43-80`，3s TTL，per-Agent）命中该 pid、且 `windowMap`/快照能给出该 window（且策略身份充分 `snapshotIdentitySufficient`，`tool-core.js:157-163`）时，跳过 `list_apps`：直接 `screen_observe(window_id: windowId, force:true, maxElements …)`，records 由 `windowMap` 记录或 observe 响应的 target 字段合成；无命中/身份不足/策略含 `aumid:`/`path:` 时走原路径。约束：`WINDOW_NOT_FOUND`（windowId 不属于当前应用）、`APP_NOT_FOUND`、`STALE_SNAPSHOT`、策略身份（policy 需要 bundleId/launchPath 的名单）语义不变；不引入跨调用可变缓存（3s `appIdentityCache` 已是 per-Agent 既有设施）；请求作用域仍只活一次调用。收益：PTC 循环 `getState→click→getState` 每次 getState 省 1–2 次串行 driver（~0.2–0.5s【推测】，结合 B1 再省 `list_windows`）。
- **H2 `listWindows`/facade `getWindows`（S）**：`listWindows` 调 `loadAppAndWindows`（list_apps+list_windows）；`getApp` 已复用 `resolveApp` 的结果（§64）。可让 `listWindows` 只用 `list_windows` + 传入的 appName，不再 `list_apps`。低风险。
- **H3 PTC `screenshot`**：`captureWindowBytes` 走 capture-only `get_window_state`（`observe.js:365-396`）+ `routeImageCapable`（无 driver 调用）+ `commitScreenshot`（附件写入 + sha256）。无冗余；可套用 C1 的 JPEG（但 PTC 程序要 `bytes` 原始数据，若调用方按 PNG 解析会破坏——保持 PNG，除非新增参数）。
- **H4 PTC `paste` 400ms**：§97/§98 实测必要的剪贴板沉降（0.52 5/5、0.87 12/12）；不缩短、不重试。若做配置键（`pasteSettleMs`）需单独评审新增键并同步 `tests/docs.facts.json`；现阶段不做。
- **H5 PTC `getState` 的 `force:true`**：绕过了 `observeDedup` 与 `fastMode`；这是有意的（PTC 需要完整 `tree` 文本与 `elements`）。不建议改默认；可评估在 `showDiff:true` 时用 `diff:'full'`/`disableDiffing:false` 已支持的参数（现状：`diff` 只传 `summary` 或默认，`tool-app.js:154-160`），不减少调用。
- **H6 `computer_cua` 外壳**：`wrapPtc` 同一管线（stop/guard/policy/repeat）；`validateRequest` 纯计算；`logPtcCall` 仅在轨迹开启时写文件。开销可忽略。请求作用域不跨调用是契约（C22，`tests/ptc.test.mjs` 守门），不要为速度打破。

### 3.10 fastMode/自动有界观察

- **事实**：`fastMode: balanced` 只在默认/ax、>60 可交互元素、非 `force/query/annotate/ocr/depth` 时默认 `detail=compact`+`max_nodes=32`，`detail`/`max_nodes` 独立覆盖、`force` 恢复（`lib/observe.js:928-938`；`docs/CONFIGURATION.md` §5.6）。实测正向 −71.6% observe 字符、billable −47.2%（§89）；边界目标在 32 外时恢复路径使中位 billable +2%（§91）；小窗口不触发（§91）。
- **I2 驱动侧 `max_depth` 下推（M–H）**：`maxDepth` 目前客户端过滤（`observe.js:977-979`）；FAST-MODE-PLAN F2 因 0.87 深度语义变更（“excluding anonymous Group/Pane/Custom wrappers，raw depth 上限 25”，§90）延后。提案：为 0.87 单独做等价性验证（同一夹具客户端按 `depth<=d` 过滤 vs 驱动 `max_depth=d` 的返回集合逐项比较），确认后再在 ax 默认路径传 `max_depth`（或仅在 `fastMode: balanced` 时）；保留客户端过滤作双保险。收益取决于树深度分布【推测，需大树/深树基准】。
- **I3 `max_elements` 是否短路 walk**：未知。若 0.87 的 `max_elements` 在遍历中即可停止收集，则降 `maxElements` 也会降时延；若不是（0.52 的 `since` 实证投影过滤不省 walk 的机制暗示投影/上限可能都在 walk 后），则 bounded 观察**只省 token**。这是基线测量（§4）要回答的第一个问题（用 50/250/600 控件夹具 × `maxElements` 32/120/600 对比 driver `dur`）。
- **I4 把“省调用”做成无条件**：B1/A1/F1 与 `fastMode` 无关，应默认生效（不新增键）；`fastMode` 只负责输出压缩。不要把 B1 绑到 `fastMode` 上。
- **I5 不自动启用 batch/imageDedup/ptcBridge**：真实模型在 catalog 提示、结果提示、可见性四条路径都 0 次采纳 batch（§84–§86）；`imageDedup` 只在字节完全相同的帧命中（WPF 每帧约 32 字节差异导致命中率低，§82/§83）；默认保持 off。

### 3.11 批量/模型指引降低步数

- **J1 PTC `run_code` 真实模型 A/B（M，评测优先）**：E1–E3 的真实模型实验只覆盖默认工具面（dispatcher）与指导式 batch；PTC `run_code` 真实模型臂“未重测”（§83）。PTC 把“多次 `computer_cua` 调用 = 多次模型往返”折叠成 1 次 `run_code` 调用内的程序循环（facade `connectCua` + `getAccessibilityTree` + 动作），是已知能大幅降 steps/token 的路径（对照官方 `cua_run_code` 在 0.3.0-rc.3 L2 中每轮平均 5.43 操作/次调用，CU-COMPARE §4.4；官方臂 8 次 auto-consent/轮是官方实现的开销，插件 PTC 无审批）。插件 `ptcBridge: on` 只在 PTC preset 声明 `computer_cua`（`index.js:236-272`）。提案：用 `probe-enhancements-ab`/`probe-cache-ab --plugin-config` 或宿主探针跑 n≥3 的 PTC 臂（同模型、同 fixture、中性提示），测量 steps/calls/wall/billable 与成功率；若正向，再评估提示/文档指引（不新增默认）。
- **J2 批处理指引来自用户/任务侧**：`computer_batch` 需显式 `snapshot_id`、每步走完整管线（`lib/batch.js` 头）；指导式 A/B 收益巨大（§83）但模型不会自发用（§84–§86）。插件无法强制模型选择；能做的只是保证 `batchMode:on` 时候选可用、`catalog` 文案正确（已有）。不建议为速度把 batch 设为默认可见/默认开。
- **J3 观察/动作比**：历史 2–3:1（`observe.js:551-553` 注释，单回合输入曾 8.5M token）；默认 `supersession: note` 已允许“同一快照连续动作”，且完整 observe 回执尾部已有“同一快照内可连续执行多个动作，无需每个动作前重新观察”（`observe.js:1091`）。轨迹的可观测标记：`repeat_observe`/`repeat_action`/`observe_burst`/`relocate_ratio`（`RUNTIME-PIPELINE` §9.2；`lib/trajectory.js`）——用于 A/B 前后比较，而不是改默认。
- **J4 前缀缓存纪律**：`dispatcher` 2 个稳定入口、工具列表会话内不变（`lib/dispatcher.js:12-16` 注释：历史实测 92–99% 前缀命中；动态改 tools 时首击 0–18%）；`expand` 真实模型无重复收益保持 opt-in。任何速度方案都不得往工具描述/结果里注入动态变化的长文本。
- **J5 回执长度**：`verboseReceipts` 默认 false（一行要点）；`observeDedup` stub 427 字符；保持。

### 3.12 硬件/并行化与测量

- **K1 剩余并行面**：driver 串行下，可与 driver 调用重叠的只有 PowerShell sidecar（D1）、附件写入（`attachments.saveImage` 在 `commitScreenshot` 内；native 模式下需等它落盘才能返回 image 块——与耗时无法重叠，因为 payload 需要它）、Node 计算（渲染/哈希，几 ms 级）。`ensureCaptureContext` 必须 click 之前完成（不能并行 click）；`glideCursor`（前台时）已与 capture-only 并行（`actions.js:453-479`）。`ensurePasswordScanReady` 已与取树并行（预热）；D1 是把**扫描本身**也并行。
- **K2 Node CPU/GC**：大树 JSON.parse（600 元素约百 KB–MB 级）、`normalizeWindowState` 每元素克隆与矩形换算、`diffObserve`/`dedupEvaluate` 两次全量哈希（sha1 + regex）、`renderDetailLines` 字符串拼接。无 O(n²) 迹象；【推测】600 元素合计 <10–20ms，不是瓶颈；用 K3 埋点确认后再优化。PNG 裁剪是 zlib 流式（`png.js:150-190`），已从 60ms/52MB 降到 45ms/18MB（§99）。
- **K3 测量（S，先做）**：现有 `probe-plugin-perf --instrument` 已从轨迹读 driver 事件并汇总 `msByTool`/`getWindowState{calls,elementCountSum,screenshotCount}`（`evals/probe-plugin-perf.mjs:538-566`），`details.toolCalls` 记录工具耗时/结果字符/图片字节/`imageSkipped`（同上 606-616、90-116）；但：轮次默认 3（p95 不稳定）、无阶段分解（选窗/取树/扫描/渲染/附件各自耗时）、无真实应用/大树扩档。提案：仅在 evals 侧加“按 toolCall 分解 + p50/p95（n≥5）+ 大小树档位”；若需产品内阶段耗时，用显式环境变量 `DSH_CU_PERF=1` 在 `screenObserve` 记录阶段时间（默认零开销），写入轨迹事件或回执 `perf` 字段（不进模型可见文本除非模型测试需要）。
- **K4 资源预算建议值（提案）**：默认常驻 PowerShell sidecar ≤1（密码扫描）；MCP 子进程 ~27MB WS 不因其改变；Node 插件进程 10 次 observe 后 RSS 增量 ≤ 80MB；PNG 裁剪峰值 ≤ 25MB（§99 实测 17.7MB）；`trajectoryFile` 关闭时零文件 I/O（`lib/trajectory.js:270` 仅在开启时 `appendFileSync`）。

---

## 4. 实验与验收

### 4.1 基准矩阵

| 层 | 工具/命令（不在此运行） | 变体 | 样本 | 指标 | 门槛/备注 |
|---|---|---|---|---|---|
| L0 微基准（确定性） | `evals/probe-plugin-perf.mjs --profiles default,ablation --rounds N [--instrument]` | 每项改动独立开关（env/分支），default vs ablation vs candidate | N≥5（现状 N=3 只够方向性；p95 需 N≥10 或改报 max） | 每用例 p50/p95、driver 调用数与 `msByTool`、`getWindowState` 元素/截图、toolCalls 结果字符/图片字节 | 72/72 PASS；cleanupFailures=0、clipboardRestoreFailures=0；**调用数下降或持平**作为结构性证据 |
| L0b 大小树/深树档 | 同上，加 50/250/600 控件与深树夹具（已有 100 按钮 tree 夹具可扩；PowerPoint 321 元素参考 §3 行 83-84） | `maxElements` 32/120/600 × `fastMode` off/balanced × depth | 每格 N≥5 | driver `get_window_state` dur、返回元素数、`truncated/elements_complete`、返回字节 | 回答 I3（`max_elements` 是否短路 walk）与 I2 收益 |
| L1 操作矩阵 | `evals/probe-cu-compare.mjs --cases all --arms official,plugin --rounds 3` | plugin 默认 0.87；官方臂仅作参照（非纯算法基准） | 3 | 每用例中位、PASS | plugin 17/17；官方结果只记录不设门槛 |
| L2 真实模型（默认任务） | `evals/probe-cu-compare-model.mjs --tasks form,scroll,visual,workflow,formflow,dualwin --arms official,plugin --rounds 3 --timeout-min 6` | 插件 default vs 候选（`--plugin-config`） | n=3（重要决策建议 5） | 成功率（oracle）、steps、calls、wall、token（非缓存/cacheRead/输出/billable）、toolErr、consent | 成功率不降；steps/billable 不劣于基线；PTC/batch 臂 steps 目标 ≥−30% |
| L2b 模型配置/指引 A/B | `evals/probe-cache-ab.mjs --plugin-config ...`；`evals/probe-enhancements-ab.mjs --modes guide-batch,guide-observe,guide-value,tree,batch --guide-arms ...` | default vs `fastMode:balanced`、`batchMode:on`、`imageDedup:auto`、`observeDedup:brief`；以及指导式 batch/PTC 臂 | n=3 | 同上 + observe 字符、usedDetail/max_nodes、overtime 恢复步数 | 边界/负向任务（target 31/70/95、value 读值）成功率 3/3；恢复成本不逆转 token 收益 |
| L2c 真实应用 | `evals/verify-oracles.mjs`（Notepad/Paint/Explorer/Office/浏览器）加耗时/steps 采集（仅 evals） | 插件 default vs 候选 | 现有任务集 | 通过率、wall、steps、calls、observe 次数、driver dur | 0 FAIL/ENV 伪通过；大树真实应用（Notepad 大文档、PowerPoint、Chrome）单独分层 |
| 安全/回归门 | `npm test`（42 套/1512）、`npm run check`、`evals/release-live.mjs`（81/81）、`evals/probe-safety-runtime.mjs`（13/13）、`node verify-runtime.mjs`（MCP+CLI 18/18）、动态密码翻转夹具（§101）、`probe-external-input` | 每项改动 | — | 全绿 | 任一红即回退；不得靠“性能开关”绕过 |

### 4.2 目标 SLO（提案值，当前基线见 §1；非承诺）

| 指标（环境：0.87 默认、Windows 11、WPF 51 元素夹具、热态、干净桌面层；脏桌面单列） | 现状基线（参考） | 目标 |
|---|---|---|
| 首次 observe 端到端（apply 后首个 `screen_observe`，含能力探测/会话/权限/树/扫描） | 0.87 首轮 driver 合计 2983ms + 扫描/冷启动（§101/§99） | p95 ≤ 4s（去重/并行后）；冷启动扫描 ≤ 2s（需 sidecar 优化，另立项） |
| `screen_observe` ax 热态（显式 window_id，≤60 元素，含密码扫描） | 0.52 740–1020ms；0.87 `ax_full` 868ms（§105）；消融 434–645ms | p50 ≤ 500ms，p95 ≤ 1100ms（A1+B1+D1 后）【推测可达】 |
| `screen_observe` native 热态 | 0.52 749–1193ms；0.87 未列 | p50 ≤ 600ms，p95 ≤ 1300ms |
| 大树 observe（600 控件，`maxElements:120`） | 0.52 实测 ~6.5s（§3） | 先测量 0.87；若 I2 落地目标 ≤4s（【推测】），否则只承诺 token（fastMode） |
| 元素 click（后台 UIA，单次调用） | 探针 `background_click` 含 observe；纯 click 未单列 | p50 ≤ 400ms，p95 ≤ 900ms |
| `type_text` 后台 / 前台预激活 | `background_text` 0.87 2019.7ms（含 observe/click/key） | 后台 p50 ≤ 700ms；L2 预激活（3 次 driver）p50 ≤ 1500ms |
| 坐标 click（`foreground:true`，含 capture-only） | `coordinate_click` 0.87 1293.9ms（含 observe+activate） | 单动作（不含 observe）p50 ≤ 1000ms（复用 capture 成功时 ≤ 700ms） |
| `computer_verify`（元素谓词 satisfied，0.87 本地） | 2 次 driver（list_windows + get_window_state）≈0.8–1.5s【推测】 | 1 次 driver：p50 ≤ 600ms，p95 ≤ 1200ms |
| `wait_for` 单轮成本 | 同 verify×2 调用 | 与 verify 同比例下降；poll 不积压 |
| PTC `getState`（显式 windowId） | 0.52 1.8–2.6s；0.87 未列 | p50 ≤ 1.0s，p95 ≤ 2.0s |
| PTC `ptc_paste` | 0.87 2987.7ms（§105） | p50 ≤ 2500ms（400ms 沉降不可删） |
| L2 模型任务 | 0.87：form 28.8s / scroll 57.6s / visual 56.2s；alpha.1 插件 steps 6/8/5 | 同任务 steps 不增；wall/billable 不劣化；PTC/指导式 batch 臂 steps −30% 以上 |
| 观察负载（大树） | fastMode 1051 字符 vs 3701（§89） | 默认不变；`fastMode` 路径 ≤ 1200 字符且恢复提示更清晰（目标 billable 中位不高于 baseline） |
| 资源 | MCP 子进程 ~27MB WS（§101）；裁剪峰值 17.7MB（§99） | 默认常驻 sidecar ≤1；Node RSS 增量 ≤80MB/10 次 observe；裁剪峰值 ≤25MB |
| 安全 | 全门禁绿 | 零回归（硬约束，高于任何性能目标） |

### 4.3 如何避免“只在小 fixture 变快”

1. **尺寸阶梯 + 真实应用**：50/250/600 控件与深树夹具 + PowerPoint（321 元素，0.52 实测 ~1.7s）+ Notepad 大文档 + 浏览器页面 + WinUI/Office 窗口；只在小 fixture（51 元素）上快不算数（大树是 walk 主导，结论可能相反）。
2. **把驱动调用数与 `msByTool` 当一等指标**：单次工具耗时受脏桌面/模型方差影响大，调用数减少是可复现的结构性证据（§64 的方法论）。
3. **清洁层与脏桌面层分开报告**：`probe-plugin-perf` 在脏桌面跑（用户窗口/服务在后台），数值方差大；同时记录环境（窗口数、后台负载、是否有用户输入）；层内对比前后，不跨层比较。
4. **同时看成功率、步数、token、wall**：每次改动都跑 L1/L2 与 oracle；token 收益可能被恢复路径吃掉（fastMode 边界，§91）；速度改动可能诱发重复动作（如 L3 重试），必须用 `submits=1/clicks=1` oracle 守住。
5. **负向/边界任务**：target 31/70/95、value 读值、小窗口、模态对话框、密码翻转夹具——防止“省了普通路径、坏了边界”。
6. **n 与分位数**：确定性探针 N≥5（趋势决策 N≥10 报 p95），真实模型 n≥3（交替臂序、剔除 ENV 记录并保留剔除日志）；不把单轮 533s 尾部当典型值，但要报告尾部。
7. **多模型/多路由**：历史真实模型实验只有 `opencode-go/deepseek-v4.1-flash` 回退路由（官方 DeepSeek 主路由 QUOTA 延期，§65）；至少要有一个第二路由/模型验证“模型是否采纳”类假设（batch/PTC）。
8. **不把 ENV 当 PASS**：fixture 启动失败、`text_delivery_stalled`、`list_apps` 30s 超时等按 §83 的归因方式单列，不混入基线。

---

## 5. 分阶段 roadmap 与风险

### Phase 0 — 测量先行（1–2 天，全在 evals 与现有探针）
- P0-1：`probe-plugin-perf` 增加 p50/p95 汇总与 n 可配；把 driver 调用数写成断言（离线 stub 也可断言）。
- P0-2：大小树/深树档（50/250/600 + 深树）、PowerPoint/Notepad 大窗只读测量；回答“`max_elements` 是否短路 walk”“0.87 walk 与 0.52 对比”。
- P0-3：可选 `DSH_CU_PERF=1` 阶段计时（选窗/取树/密码扫描/渲染/附件），默认零开销。
- 风险：测量本身引入噪声；不改产品默认行为。

### Phase 1 — Quick wins（低风险，约 1 周）
1. **D1 密码扫描并行化 + 结构签名校验**（改 `lib/observe.js`、`lib/passwordScan.js`、`tools/uia-password-scan.ps1`；离线 fake 契约 + 动态翻转夹具 + `probe-safety-runtime` 13/13）。
2. **A1 `check_permissions` 有界超时（~2s）**，超时不写缓存、不阻塞队列头部；确认 `desktopFallback`/`accessNote` 语义。
3. **F1 verifyLocal 元素谓词快路径**（pid 已知 + 仅元素谓词 → 直接 `get_window_state`，失败回退 `list_windows` 定 exists/unknown）；**F4 `elements_complete` 感知限长**（先 A/B）。
4. **F2 `expect_effect` 复用 `observe_after`/读回的树**（同一 `verifyOnce`/`verifyLocal` 接受已抓取状态）。
5. **H1/H2 PTC 去冗余 `list_apps`**（显式 windowId + 身份充分时）与 `listWindows` 省 `list_apps`。
6. **A3 能力探测并行**（顺手，首调用）。
- 验证：72/72 perf、`npm test` 42/1512、`npm run check`、`release-live` 81/81、0.52.13 兼容路径（CLI/MCP、`verify_state`、driver zoom）不回归；0.87 canary/已安装 0.87 复跑。
- 预期：observe（文本窗口）−0.2–0.4s；verify/wait_for 每次 −0.2–0.5s；PTC getState/click 循环 −0.2–0.6s；首调用 −0.3–1s（均在【推测】范围内，以 Phase 0 数据复核）。

### Phase 2 — Medium（2–3 周）
1. **B1 `screen_observe(window_id)` 快路径**（windowMap+flatWindow，全分支回退与离线 stub 验证；0.52 也受益：仍省调用）。
2. **G2 动作后多选项合并为一次 `refreshSnapshotState`**（读回/observe_after/expect_effect 共享）。
3. **C1 native 展示图 0.87 JPEG**（`screenshotFormatArg` 门控；视觉准确率与图像 token A/B）。
4. **I2 `max_depth` 下推**（0.87 等价性验证后，`fastMode` 门控或默认 ax）；若 Phase 0 证明 `max_elements` 截断 walk，则把 `fastMode` 的 32 上限与 walk 截断对齐。
5. **D2 无文本输入跳过扫描**（跨框架安全认证通过才做；否则搁置）。
6. **F5 `wait_for` 自适应 poll**；**B2 读路径短 TTL `list_windows`**（仅在 B1 后仍存在成串 list_windows 时）。
- 风险：B1 的 HWND 复用/窗口关闭/pid 不一致回退路径要覆盖；I2 的 0.87 深度语义与 0.52 兼容（只在 `v087`/新版本启用）；C1 的视觉回归。

### Phase 3 — Deep / 上游（1–2 月，按上游响应）
1. **J1 PTC `run_code` 真实模型 A/B**（含官方对照口径：`progressiveDisclosure:false` 或记录默认）与任务级指引模板；若正向，更新 `docs/PTC.md`/`FAQ`/预设文档（不改默认）。
2. **上游请求**：`get_window_state` 的 revision/`since` 真正短路 walk（或 `ui_tree_revision` 语义确认）；`get_window_state` ROI/裁剪参数（替代整窗 PNG+本地裁剪）；`run_steps` 或服务端批处理能力在插件侧的安全集成（每步仍走守卫/策略）；`capture_id`/`coordinate_space` 复用以免除 capture-only 预取（研究项，先读 0.87 SDK 确认能力；`lib/observe.js:485-491` 的 t17 实测是 0.52 行为，不直接外推）。
3. **fastMode 默认化决策**：只在真实模型多任务/多模型数据证明 billable 与步骤不劣化、恢复提示完善后讨论；默认保持 off。
4. **lazy `start_session`/主题**：需先测 apply→首调用间隔；非必要不做。

### 风险清单
- **安全**：密码扫描并行/跳过的漏标（用签名校验与跨框架夹具守门）；verify 快路径改变 `unknown`/`unsatisfied` 语义（三态测试）；B1 用到陈旧窗口元数据（pid+回退）；任何缓存不得绕过 `clearPasswordScanCache`、快照 TTL/generation、stop 锁存、hostWindowGuard。
- **兼容**：所有改动必须对 0.52.13（默认回退基线）与 0.53–0.87 兼容区间降级正确（`serializeMcp`、`verifyStateTool`、`zoomTool`、`screenshotFormatArg`、`flatWindow` 门控，`capabilities.js` 已有先例）；`tests/docs.facts.json` 计数（42 套/1512 项、配置键 39）与文档同步。
- **模型行为方差**：真实模型 n=3、单路由；batch 不被采纳的历史事实提醒我们不要把“模型没选”当“机制无效”，也不要把单轮差异当结论。
- **上游漂移**：0.87 之后 0.88 已宣布（§105 提及 doctor 提示 0.88.0），新能力（`run_steps`、revision）语义可能再变。
- **测试污染**：perf 运行与 oracle/真机测试并发会相互干扰 UIA/PowerShell/焦点；CI 里性能任务与正确性任务分开、性能不阻塞发布或以趋势看门。

---

## 6. Cross-review questions（需与测试策略 / 输入所有权 / 拟真轨迹交叉验证）

### 6.1 与测试策略
1. verifyLocal 快路径把 `list_windows` 从元素谓词常路径拿掉后，**窗口不存在**的语义从 `list_windows`→`unsatisfied` 改为“get_window_state 失败→回退 list_windows”。谁负责 0.52 `verify_state` 与 0.87 本地等价的 **conformance 夹具**（satisfied/unsatisfied/unknown × 元素/窗口/不可信区域/完整性截断）？B1/B4 的 stub 能否覆盖所有回退分支？
2. 密码扫描并行化需要 sidecar 返回“结构签名”：**签名的字段集合**（title、元素数、每项 role/label/rect/IsPassword）与 `passwordScanFingerprint` 必须同源，否则会出现“签名一致但结构不同”的漏标。测试策略上由谁拥有这份跨进程契约的黄金样例（PowerShell 输出 vs Node 指纹）？
3. D2“无文本角色即跳过扫描”需要跨框架认证：WPF/WinForms/WinUI/经典 Win32（Edit/ComboBox/ES_PASSWORD）/Electron/Chromium/Office/终端。哪些框架的驱动元素 role 会稳定落在 `isTextEntryRole`？没有认证前是否保持“总是扫”？
4. 性能探针（`probe-plugin-perf`）同时承担“正确性门禁（72/72）”和“延迟测量”：应否拆成两个 job，避免慢/抖导致 72/72 误报失败，或为了保 pass 而掩盖性能回退？p95 的 N 与剔除规则如何写进 `evals/README`？
5. 离线测试里能否为每个场景断言**驱动调用次数**（instrumented 计数）而不只是结果？0.52 与 0.87 的调用数不同（0.52 verify_state 1 次 vs 0.87 ≥2 次、zoom vs 本地裁剪），断言是否按版本分叉？
6. 现有 42 套/1512 项与 `docs.facts.json` 的计数守门：新增测试若并入现有文件需保持计数，或走单独变更评审？

### 6.2 与输入所有权（input ownership / 安全与策略归属）
1. B1 依赖 `windowMap`（当前只有 `window_id → pid`，B1 需扩展为含 title/app_name/bounds 的最近记录）：**谁拥有“缓存窗口身份可信”的判定**？`get_window_state` 0.87 返回的 pid/app_name 是否可作为权威（HWND 复用检测），以及它与 `hostWindowGuard`/`guard` 的 appName 判定、policy 的 `bundleId/launchPath` 名单是否一致？失败时是否必须回退 `list_windows` 才清/保留快照？
2. `check_permissions` 缩短超时：这是信息性权限面（§101），但由谁确认“超时=NULL”不会影响任何 guard/policy/desktopFallback 行为与高完整性变化后的陈旧期承诺（30s TTL 原本已经允许陈旧）？
3. 密码硬保护的所有权：并行扫描若与取树之间 UI 翻转，我们的签名重扫能否把窗口压到与现状同级？由谁定义“可接受的残余窗口”（现状：缓存盲区 5s；动作前后清空；stop/resume/apply 清空）并在 `SECURITY.md` 记录？
4. 快照/输入锁存语义：新增并行/缓存不得改变 `INPUT_CLEANUP_SUSPECT`、`inputUnconfirmed` 保存门禁、`actionGuard` 与 `supersession`；谁负责在设计评审中确认“缓存只影响读/选择，不影响写/派发”？
5. 0.87 `capture_id`/`coordinate_space` 复用（免 capture-only）若成立，是否会与 `ensureCaptureContext` 的“native 截图不算点击上下文”（t17 实测）冲突？需要输入所有权方与驱动 SDK 方共同确认。

### 6.3 与拟真轨迹（realistic trajectories / 真实任务）
1. **拟真延迟 vs 速度**：我们的固定等待（type 焦点 300ms、paste 沉降 400ms、超时回执 500ms+2s、CUA 调用 30s 超时）哪些是“可靠性必需”，哪些可被事件/条件替代？在真实轨迹里，这些等待占多少（按工具类型、按步数）？需要先把 `trajectory` 的 `toolAvgMs`、`observeStubs`、`unverified`、`repeat_observe`/`observe_burst` 等指标（`RUNTIME-PIPELINE` §9.2、`lib/trajectory.js`）用于“等待/循环/失败”归因，再决定改什么。
2. **真实应用的真实树**：小 fixture（51 元素）到真实应用（Notepad 文档、PowerPoint 321 元素 ~1.7s、600 控件 ~6.5s）延迟增长非线性（walk 主导）；`fastMode` 的 token 收益在边界任务被恢复路径吃掉（§91）。拟真轨迹评估应把“大树/深树/慢 provider”作为主场景，而不是补充场景。
3. **长轨迹的 TTL 与步骤**：默认 `ttlMs=60000`；多步任务中快照过期→重新 observe→旧编号失效；`wait_for`/PTC 循环下观察/动作比 2–3:1。拟真轨迹应统计：每任务 observe 次数、每次 observe 的 driver 调用与耗时占比、平均步骤时间、p95 步骤时间、因快照过期/重复抑制/未确认导致的额外步数；用这些验证“减少调用/并行扫描”是否转化为端到端收益。
4. **模型侧拟真**：真实模型（opencode-go fallback 路由）在无指导时不采纳 batch（§84–§86）；PTC 真实模型臂未测（§83）。拟真轨迹 A/B 必须固定中性提示、同 fixture、交替臂序、报告 ENV 剔除；PTC 臂要同时看 steps/calls/wall/token/成功率。
5. **测试降频 vs 性能测量**：哪些测试可以降频/抽样（如 `probe-safety-runtime`、oracle 全量）而 perf 基线必须每变更重跑？谁拥有“性能基线在 CI 中是否阻塞”的决策？建议：正确性门禁每 PR 全量；perf 作为定时/夜间非阻塞趋势 + 发布前手动门槛（与现有 PUBLIC 流程一致）。
6. **跨版本/跨桌面**：0.52.13 兼容基线与 0.87 默认基线的 perf 不能混表（本报告 §1.3 已分开列）；混合 DPI（150%+100%，§91）下坐标/capture 相关优化需要复测（`evals/probe-display.mjs` 只读盘点）。

---

## 附录 A：本报告引用清单（按主题）

- 管线与阶段：`index.js:133-188`、`lib/pipeline.js:38-54,114-198,250-255`、`docs/RUNTIME-PIPELINE.md` §3–§6。
- 传输/能力：`lib/driver/transport.js:51-53,108-253,309-641`、`lib/driver/capabilities.js:44-74,80-170,186-228,284-391`、`lib/driver/info.js:31-66`、`lib/cua.js:112-172,227-329`。
- 观察：`lib/observe.js:127-152,301-354,438-493,499-541,628-679,815-1098,1124-1198,1301-1540`、`lib/observe/target.js`、`lib/observe/diff.js`、`lib/observe/render.js`、`lib/observe/png.js`、`lib/observe/frames.js`。
- 密码扫描/sidecar：`lib/passwordScan.js`、`lib/sidecar.js`、`lib/observe.js:667-679,904-910,970-973`、`lib/pipeline.js:184-191`。
- 验证：`lib/verifyLocal.js`、`lib/ops.js:119-236`、`lib/readback.js`。
- 动作：`lib/actions.js:36-59,213-216,224-515,556-639,652-777,781-833,849-1129`、`lib/human.js:55-112,131-192`、`lib/capture.js`、`lib/foreground.js`。
- PTC：`lib/ptc/tool.js`、`lib/ptc/tool-core.js`、`lib/ptc/tool-app.js`、`lib/ptc/tool-interact.js:16,496-503`、`lib/ptc/facade.js`、`lib/request-scope.js`。
- 数据来源：`docs/EVIDENCE.md` §3（行 83-84）、§20（行 440）、§22（行 481-482）、§24.3（行 581）、§38（行 810）、§56（行 1080-1090）、§59（行 1148）、§61（行 1634）、§64（行 1670-1687）、§72（行 1783-1859）、§82–§92（行 2022-2207）、§95–§105（行 2238-2451）；`docs/CU-COMPARE.md` §0–§6；`FAST-MODE-PLAN.md` §4；`docs/CONFIGURATION.md` §2/§5.6/§6；`docs/STRUCTURE-REVIEW.md` §12–§13；`docs/RUNTIME-PIPELINE.md` §4–§6；`evals/probe-plugin-perf.mjs`（配置 54-72、采样 90-116、instrument 538-579、profile 511-536）；`evals/probe-cu-compare.mjs`、`evals/probe-cu-compare-model.mjs`（CLI 选项与用例结构，未运行）。

## 附录 B：明确未做/未证实的假设

- 所有 0.87 下的单次耗时均无可直接引用的完整 12 项中位（§105 只有 6 个值），本报告的“0.87 热态 list_windows 约 0.15–0.3s”“verify 0.8–1.5s”“PTC getState ≤1.0s”等均为【推测】，须由 Phase 0 测量替换。
- 0.87 `get_window_state` 的 `max_elements` 是否在 walk 中途截断、`ui_tree_revision` 是否可用于增量、`run_steps` 的准确语义，均**未核实**（需读 0.87 SDK/源码或真机测量）。
- 0.87 `capture_id`/`coordinate_space` 能否复用 observe 响应建立的截图上下文以省去 capture-only 预取，**未核实**（`lib/observe.js:485-491` 的 t17 实测是 0.52 行为）。
- `screenshot_format:'jpeg'` 对 0.87 native 展示的图像 token/视觉准确率影响**未测**。
- 本报告未运行任何探针/测试，所有命令示例仅作复现指引。
