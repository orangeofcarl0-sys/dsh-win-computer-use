# ARCHITECTURE — 内部结构

> 目的：说明模块边界、工具面、请求/观察/动作管线、快照与状态隔离、投递链、委派、持久 helper 与扩展不变量。
> 读者：要改代码、做代码审查或排查行为的人。
> 状态：当前实现｜最后核对 2027-01-01（2027-01-01 框架/Runtime/Pipeline 复审见 [STRUCTURE-REVIEW](STRUCTURE-REVIEW.md) §14 与 [EVIDENCE](EVIDENCE.md) §135；当前基线 25 工具 / 41 配置键 / 45 离线套件 1589 项 / 语法 130/130 / pack 137 文件；以下保留历史增量记录。2026-12-29：0.9.0 已发布；含 dsh 0.3.0-rc.3 兼容/审批超时/输入锁存、C28、C23 探针与对比扩展；2026-12-27 dsh 0.4.0-rc.1 官方 CU 差异审计、链路核对与基础测试见 [EVIDENCE §81](EVIDENCE.md)；2026-12-24 dsh 0.4.0-alpha.1 迁移与基础验证见 §77，rc.5 历史见 §76；默认路径持久化与生命周期/状态隔离修复自 0.8.0 起；结构收敛阶段 0–4 已实施，阶段 3 中 `screenZoom` 仍保留在 `observe.js` 以共享降级链；2026-12-29 增量边界收敛见 [STRUCTURE-REVIEW](STRUCTURE-REVIEW.md) §12；同日性能优化（会话收尾/密码扫描短缓存/PNG 流式裁剪）见 EVIDENCE §99；同日输入所有权根治第一批（精确 capturedAt 归属/preSendGuard/自动升级不抢前台/helper 与 inputGap fail-closed）见 EVIDENCE §117；同日第二批（阈值分级 + 120ms 双采样/private-drag 单调 tick 与 skipActivate 修复/MCP 队列 guard 测试/release app_launch 独立见证/eval truth）见 EVIDENCE §119；同日 Fast Mode 2.0 核心（smart 紧凑索引/动态预算/完整快照与本地 query/提示去重/imageDedup/PTC compact tree）见 EVIDENCE §123）。
> 相关文档：[RUNTIME-PIPELINE](RUNTIME-PIPELINE.md) · [TOOLS](TOOLS.md) · [CONFIGURATION](CONFIGURATION.md) · [ERRORS](ERRORS.md) · [SECURITY](SECURITY.md) · [STRUCTURE-REVIEW](STRUCTURE-REVIEW.md) · [DESIGN-PRINCIPLES](DESIGN-PRINCIPLES.md) · [CAPABILITY-MAP](CAPABILITY-MAP.md) · [docs/README](README.md)。

> **2027-01-01 框架/Runtime/Pipeline 复审（STRUCTURE-REVIEW §14）**：应用身份名单判定提取为叶子模块 `lib/appIdentity.js`（`observe.js` 与 `ptc/tool-core.js` 共用，消除重复正则）；`lib/lifecycle.js`（apply/dispose）与 `lib/ops.js`（stop）重置 `activity.resetOwnInjections()` 自有注入账本；PTC sidecar 预热 `runner.warm` 发送只读 `{"cmd":"warm"}` 并在 `warm.js`/`runner.warm` 跨 await 与 ensureReady 校验 `currentGeneration()`（stop/resume/apply/dispose 后取消）；新增 `tests/architecture.test.mjs` 结构守门（import 图无环、child_process 仅 transport/sidecar、叶子模块无内部依赖、observe 不依赖 ptc、driver 不依赖上层、ptc 不依赖 actions/tool-defs/ops/pipeline、顶层可变状态白名单、大模块预算、appIdentity 单一出口）。当前基线：25 工具 / 41 配置键 / 45 离线套件（1589 项）/ 语法 130/130 / pack 137 文件；`lib/**/*.js` 84 个模块 / ~23.8k 行 / 0 循环依赖。

> **2026-12-17 未发布工作树增量**：新增 `lib/readback.js`（settle/observe_after/expect_effect/readback 共享后处理）、`lib/batch.js`（opt-in `computer_batch`）、`lib/pixelEffect.js` + `lib/visual/{ocr,pixel,popup,expect}.js`（默认 off 视觉增强）、`lib/hostWindow.js` + `lib/windowsFrame.js` + `lib/observe/frames.js`；`lib/runtimeState.js` 增加 `sessionGeneration`（apply/stop/resume 递增）与 per-Agent `frames/windowFrames/visualExpect`；`lib/pipeline.js` 在动作前后校验 generation 并在跨代时清快照；`lib/lifecycle.js` 的 `stopSidecarHelpers` 纳入 OCR/像素 helper；`lib/toolCatalog.js` 25 工具 / 6 组 23 隐藏（observe 2 / actions 10 / apps 3 / verify 2 / ops 5 / task 1）。

> **2026-12-29 输入所有权（EVIDENCE §108）**：新增 `lib/activity.js`（自有注入账本/活动判定纯函数，CONTENTION_META 隐藏 symbol）与 `lib/inputCoordinator.js`（进程内 real-input lease，AsyncLocalStorage 可重入，stop/resume/apply 代次取消等待者）；`lib/inputGap.js` 增加默认活动/前台准入；`lib/foreground.js` 前台 CAS/发送前复查/`foreground_changed` 抢占；`lib/cua.js` 显式/自动 L2/L3 复查与整段租约；`lib/actions.js`/`tools/private-drag.ps1` 去二次恢复 + `skipActivate` CAS；`lib/backgroundInput.js` B1–B3 活动让出 + B3 外部移窗不锁存 + 只读 `activity`；`lib/ptc/tool-interact.js` paste 租约原子化；`lib/receipt.js`/`lib/trajectory.js`/`lib/ptc/*` 投影争用/抢占标量；25 工具/39 顶层键不变。
>
> **2026-12-29 输入所有权根治第一批（EVIDENCE §117）**：`lib/activity.js` 改用 helper 同行 `capturedAtUtc` 精确 `lastInputAt` 与 `ownAmbiguous` fail-closed，`decideForegroundGate` 自动升级目标不在前台一律 `FOREGROUND_CONTENDED`；`lib/driver/transport.js` 新增 MCP 队列出队/child ready 后与 CLI spawn 前的 `preSendGuard`（`pre_send_rejected`→`not_sent`）及 `onSendStart/onSendEnd` 发送时刻自有注入账本；`lib/cua.js` 真实输入/bring 调用注入 guard；`lib/foreground.js` `restoreForeground` 用户活跃时跳过、mid-probe CAS 撤销；`tools/private-drag.ps1` 注入前/恢复前复查并透传 `previousFg/gateLastInputAt/minIdleMs`；`app_launch` 真实驱动路径启动前准入并持 `app-launch` 租约；`inputGapGate` 探针失败 fail-closed `ACTIVITY_UNAVAILABLE`；`tools/background-input.ps1` 移除 B0 伪造 `WM_ACTIVATE`。25 工具/39 键不变；独立自检 `tests/input-ownership.selftest.mjs`。
>
> **2026-12-29 输入所有权根治第二批与证据补强（EVIDENCE §119）**：`lib/activity.js`/`lib/inputGap.js` 阈值分级（显式/默认 1000ms、同窗自动与 private-drag 长手势 1500ms）并在 `preSendGuard`/private-drag midGate 做 120ms 双采样稳定确认；`tools/background-input.ps1` 的 `activity` 返回 `capturedTickMs/lastInputTickMs`；`tools/private-drag.ps1` 用 `GetTickCount` 单调 tick 校验 gate 与最后自有注入后的外部输入（`LastOwnSendTick` 锚定在真实 SendInput 返回时）、修复 `skipActivate` 前台检查误比 `previous` 的缺陷；扩展 `evals/probe-private-drag.mjs` 四场景；`tests/driver.transport.mjs` 补 serialize 队列 `preSendGuard` 顺序/拒绝零 stdin/无 hooks/队列恢复/child 重启后 guard/非 serialize 并发/超时 onSendEnd 断言；`evals/lib/release-phases/notepad.mjs` 为 `app_launch` 增加 UIA 独立窗口+回执绑定见证；`evals/lib/common.ps1` `Get-S4TaskTruth` 固定 t13 论文 SHA-256/大小，t12 oracle 去除 `seedHash` 依赖、t18 oracle/cleanup/mutate 用仓库 fixture 哈希并绑定 runId→downloadName。
>
> **2026-12-29 结构梳理与增量**：0.87 适配新增 `lib/observe/png.js`（纯 Node PNG 区域裁剪，`screenZoom` 本地回退调用）、`lib/verifyLocal.js`（0.87 本地 `verify_state` 三态等价，独立 `${CUA_SESSION}-verify` session 不替换主动作 token）、`lib/roles.js` 导出 `roleKey`/`roleDisplay`（本地化角色别名→规范键/显示名）；`lib/ptc/tool-interact.js` `paste` 在 `clipboard_write` 后加 400ms 有界沉降再 `Ctrl+V`；`lib/config.js` opt-in `fastMode`（39 键）。结构复审见 [STRUCTURE-REVIEW](STRUCTURE-REVIEW.md) §12；`lib/**/*.js` 80 文件 / ~20.3k 行 / 0 循环依赖，基线语法 127/127、pack 131 文件。

> **2026-12-29 性能与占用优化（EVIDENCE §99/§100）**：`lib/verifyLocal.js` 记录独立验证会话并在 stop/dispose 尽力 `end_session`、下次本地验证按需 `start_session`；`lib/passwordScan.js` 增加 per-Agent 短缓存（结构指纹 + 固定 5s TTL + 最多 16 条；存在未被启发式或缓存密码矩形覆盖的文本输入盲区时强制重扫；`stop/resume/apply` 与任意 `INPUT_MUTATION_TOOLS` 动作前后清空；失败不缓存）；`lib/observe/png.js` `cropPng` 改异步流式 `createInflate` 逐行裁剪（不保留整图 raw/rows，8-bit 非隔行/滤波 0–4 语义不变）；`lib/lifecycle.js`/`lib/ops.js` 用 `waitBounded` 限制 stop/dispose 的会话收尾总等待。默认值/工具面/配置键（25/39）不变。

## 1. 目标与非目标

设计哲学、功能准入与目标 LLM 活动规范见 [DESIGN-PRINCIPLES](DESIGN-PRINCIPLES.md)；本节目标/非目标与 §13 不变量是它的实现层落地。

**目标**

1. 把桌面操作拆成模型可组合的细粒度工具，而不是一个黑盒“computer use”循环。
2. 每次动作都基于**可验证的观察快照**；失败、拒绝、未验证必须有结构化语义。
3. Windows 上把前台锁、UIPI、XAML/WinUI 输入、坐标/DPI、模态对话框这些硬问题在插件层处理掉。
4. 工具列表在会话内稳定，避免工具层变化打断 prompt cache。
5. 持久子进程有明确的所有权、代际保护与清理入口，不因重载/停止/并发请求泄漏。

**非目标**

- 不做跨平台行为对齐；Windows 是深度实测目标，macOS 与 Linux 未验证。
- 不做审批网关；安全姿态是“零审批 + 基本兜底 + 全量注记”。
- 默认只保留 `dispatcher` / `hybrid` 两种稳定面（旧 enter/exit 动态面已删除）；另有 opt-in 实验面 `expand`（dsh 0.3+，按 Agent 追加展开、不自动回落），设计与限制见 [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md)。
- 不替代宿主的子 agent 沙箱；委派约束受宿主能力限制，插件如实报告降级。
- PTC 桥接不是 `computerUse` provider，不提供 `cuaAccess` 或逐应用同意 UI。

## 2. 运行时拓扑

```mermaid
flowchart LR
  M["对话模型"] -->|tool call| H["DSH 宿主<br/>tools / attachments / llm / subagents"]
  H --> P["index.js<br/>注册 + apply 生命周期 + wrap 管线"]
  P --> L["lib/lifecycle.js<br/>apply / stop / dispose 清理"]
  P --> OBS["lib/observe.js<br/>screenObserve / screenZoom"]
  P --> ACT["lib/actions.js<br/>动作"]
  P --> OPS["lib/ops.js<br/>verify / menu / stop / resume"]
  P --> TASK["lib/task.js<br/>computer_task"]
  P --> PTC["lib/ptc/*<br/>computer_cua（ptcBridge:on）"]
  ACT --> HUMAN["lib/human.js<br/>虚拟光标 / 点击瞄准"]
  ACT --> PRIV["lib/privateDrag.js<br/>私有 SendInput 拖拽"]
  ACT --> BG["lib/backgroundInput.js<br/>B0-B3 实验后台输入"]
  ACT --> NBTN["lib/nativeButtonTrigger.js<br/>原生 Button"]
  OBS --> SNAP["lib/snapshot.js"]
  ACT --> SNAP
  OPS --> SNAP
  OBS --> VIS["lib/vision.js"]
  OBS --> ATT["lib/attach.js"]
  OBS --> PS["lib/passwordScan.js<br/>持久密码 sidecar"]
  OBS --> ND["lib/nativeDialogs.js<br/>标准 #32770 对话框"]
  ACT --> RECEIPT["lib/receipt.js"]
  OPS --> RECEIPT
  OBS --> RS["lib/request-scope.js<br/>单次请求缓存/预取"]
  PTC --> RS
  OBS --> CUA["lib/cua.js"]
  ACT --> CUA
  OPS --> CUA
  TASK --> SUB["宿主 subagents"]
  VIS --> LLM["宿主 llm"]
  ATT --> ATTS["宿主 attachments"]
  CUA --> DRV["lib/driver/*<br/>MCP 持久 transport / CLI 回退"]
  DRV -->|"Windows 0.52+ mcp --socket stdio"| DAEMON["cua-driver daemon"]
  CUA --> SIDECAR["lib/sidecar.js<br/>PowerShell 唯一进程边界"]
  SIDECAR --> SCRIPTS["tools/*.ps1<br/>uia-password-scan / private-drag / native-* / background-input / uia-scroll / uia-text"]
  DAEMON --> OS["Windows: UIA / SendInput / PostMessage / 剪贴板"]
  SCRIPTS --> OS
```

依赖方向单向：`index.js → lib/* → cua-driver / PowerShell`；低层叶子包括 `runtimeState.js`、`request-scope.js`、`toolCatalog.js`、`classify.js`、`actionMeta.js`、`attach.js`、`roles.js`。所有驱动物理 I/O 收口在 `lib/driver/transport.js`，所有 PowerShell 进程收口在 `lib/sidecar.js`，所有持久 helper/transport 清理收口在 `lib/lifecycle.js`。

## 3. 模块地图

| 文件 | 关键导出/职责 | 依赖/备注 |
|---|---|---|
| `index.js` | `Config`、`apply`、`toolDefinitions`：组合根；apply 生命周期、工具编译/注册、expand 与 PTC 桥接、日志 | 全部 lib |
| `lib/config.js` | `Config`、`normalizeConfig`：41 个配置键 schema 与内部 cfg 归一化（默认值/正则/autonomy） | dispatcher / policy |
| `lib/pipeline.js` | `createPipeline`：stop 锁存 → 全局输入安全锁存检查（输入类工具）→ 未知参数 → guard → 策略（authorizeAction）→ 重复抑制 → 实现 → 注记；超时/异常回执与 PTC rejection；`runWithRuntime` 包裹；`INPUT_MUTATION_TOOLS` 执行前后清空密码扫描短缓存 | runtimeState / toolCatalog / guard / authorize / loopGuard / receipt / ptc.protocol / cua / ops / passwordScan |
| `lib/authorize.js` | `authorizeAction`：`evaluatePolicy` → 审计日志 → `resolvePolicyDecision`（传入 `autonomy.approvalTimeoutMs`）的共享授权入口（普通工具与 PTC native 共用） | policy / trajectory |
| `lib/tool-defs/*.js` | 五组工具定义（`observe`/`actions`/`task`/`ops`/`meta`）与共享 schema 常量 | observe / actions / task / ops / cua / policy / dispatcher |
| `lib/observe.js` | `screenObserve`、`screenZoom`（编排与降级链）、`refreshSnapshotState`、`dedupEvaluate`、`dedupReset`、`driverAccess`（显式权限探测：6s 超时/失败退避 15s/30s 缓存）、`cachedDriverAccess`（observe/zoom/PTC capabilities 只读缓存，不自动探测）、`captureWindowBytes`、`noteZoom`/`clearZoom`/`getLastZoom`/`mapLocalZoomPoint` | cua / snapshot / attach / vision / passwordScan / roles / capture / runtimeState / request-scope / observe.* / observe/png |
| `lib/observe/png.js` | `readPngHeader`、`cropPng`：纯 Node PNG 流式裁剪（异步 `createInflate` 逐行反滤波，双缓冲仅保留上一行+裁剪区输出；仅 8-bit 非隔行灰度/RGB/灰度+α/RGBA，行滤波 0–4，zlib only；无依赖/helper/临时文件） | node:zlib |
| `lib/observe/format.js` | 角色缩写、安全字符串、坐标/几何与格式化纯函数 | roles |
| `lib/observe/target.js` | `pickObserveTarget`、排序/别名、覆盖层与 shell 表面过滤、`currentPrefetchedWindows` 复用 | cua / windowMap / snapshot / request-scope / format |
| `lib/observe/diff.js` | `diffObserve`（`commitHistory` 可关）、`dedupEvaluate`、`dedupReset`、`dedupStateSize`、`clearAppIdentityCache`（RuntimeState 存储） | crypto / runtimeState / snapshot / format |
| `lib/observe/render.js` | `mapElementsForModel`、`renderObserveText` | menu / format / target |
| `lib/actions.js` | `click`/`doubleClick`/`rightClick`/`typeText`/`setValue`/`key`/`scroll`/`drag`/`wait`/`listApps`/`launchApp`/`activate`；快照/窗口解析、目标回显、投递、回执、`postInputVerify`/`postActionVerify`、点击焦点 settle（RuntimeState `lastClickTarget`）；`launchApp` 真实驱动路径启动前活动准入 + `app-launch` 租约 | cua / human / receipt / snapshot / runtimeState / engine / privateDrag / nativeDialogs / nativeButtonTrigger / backgroundInput / inputGap / capture |
| `lib/human.js` | `glideCursor`、`humanClick`、`resolveClickTarget`、`screenPointOf`、`windowLocalOf`、`describeClickTarget`、`nearestEntry`、`resetCursorMotion` | cua / snapshot；进程级 `lastGlide` |
| `lib/privateDrag.js` | `privateDrag`、`stopPrivateDrag`：持久 PowerShell helper 的 stdin/stdout JSON 封装（经 sidecar）；惰性启动、串行队列、超时/崩溃恢复、空闲退出 | sidecar / `tools/private-drag.ps1` |
| `lib/nativeDialogs.js` | `scanNativeDialog`、`clickNativeDialog`：标准 `#32770` 模态对话框的 Win32 子控件扫描（Button/Static）与 `BM_CLICK` | sidecar / `tools/native-dialog.ps1` |
| `lib/nativeMenus.js` | `resolveNativeMenu`、`invokeNativeMenu`、`tryNativeMenu`：经典 Win32 HMENU 的只读路径解析与 `PostMessage(WM_COMMAND)`；只在驱动结构化拒绝后兜底 | sidecar / `tools/native-menu.ps1` |
| `lib/nativeButtonTrigger.js` | `tryNativeButtonClick`、`resetNativeButtonTrigger`：标准 Win32/WinForms Button 唯一匹配与 `BM_CLICK`；默认 off；10s latch | sidecar / `tools/native-button.ps1` |
| `lib/backgroundInput.js` | `tryBackgroundClick`、`tryBackgroundType`、`tryBackgroundKey`、`stopBackgroundInput`、`resetBackgroundInput`、`createBackgroundInputClient`、`createActivityProbe`、`probeDesktopActivity`（`activity` 含 `capturedAtUtc`）、`createShowWindowNative`、`screenPointOfTarget`；B0 不含 `WM_ACTIVATE` | sidecar / `tools/background-input.ps1` |
| `lib/activity.js` | 纯函数：精确自有注入归属（`capturedAtUtc - idle`、`OWN_LONG_WINDOW_MS=1500`、`ownAmbiguous` fail-closed）、`classifyActivity`（透传 `capturedTickMs/lastInputTickMs`）、阈值常量（显式 `DEFAULT_USER_ACTIVE_MS=1000`、同窗自动 `AUTO_SAME_FOREGROUND_ACTIVE_MS=1500`、长手势 `LONG_GESTURE_ACTIVE_MS=1500`、`ACTIVITY_SETTLE_MS=120`）、`decideForegroundGate`（自动升级目标不在前台一律 `FOREGROUND_CONTENDED`）、`attachContention`/`contentionOf`（CONTENTION_META symbol）；无 I/O | 无 |
| `lib/inputCoordinator.js` | 进程内真实输入租约：`InputLeaseCoordinator`（等待超时/中止/TTL 心跳/统计/无孤儿）、`withRealInputLease`/`runWithLease`（AsyncLocalStorage 可重入）、`realInputLease` 单例 | runtimeState（generation） |
| `lib/inputGap.js` | `needsInputGap`、`inputGapGate`（helper 不可用/探针失败 fail-closed `ACTIVITY_UNAVAILABLE`）、`foregroundActivityAdmission`（阈值分级 + 可选 `settleMs` 双采样：二次 idle 单调增长且前台不变）、`probeUserActivity`：可选 `inputGapMs` 等待门禁 + 默认真实输入活动/前台准入（USER_ACTIVE/SECURE_DESKTOP/ACTIVITY_*/FOREGROUND_CONTENDED） | backgroundInput / activity |
| `lib/passwordScan.js` | `scanPasswords`、`createPasswordScanner`、`ensurePasswordScanReady`、`stopPasswordScan`、`markElementsFromScan`、`passwordScanFingerprint`、`hasUnverifiedTextEntry`、`scanPasswordsCached`、`hasFreshPasswordScanCache`、`clearPasswordScanCache`：持久 UIA sidecar 的结构密码扫描与坐标标记、仅启动就绪预热；per-Agent 5s/TTL+结构指纹短缓存（失败不缓存、最多 16 条；存在未被启发式/缓存矩形覆盖的文本输入盲区时强制重扫；动作前后与 stop/resume/apply 清空）；失败/超时→null | sidecar / `tools/uia-password-scan.ps1` / roles |
| `lib/sidecar.js` | `runSidecarJson`、`createPersistentSidecar`（含 `ensureReady` 仅启动预热）、`powershellArgv`、`powershellExecutable`、`helperTempDir`、`IS_WINDOWS`：唯一 PowerShell 进程边界；持久子进程/stdio 空闲时 unref、有请求时 ref（不阻止 rc.3+ 宿主自然退出） | node:child_process |
| `lib/lifecycle.js` | `stopSidecarHelpers`、`stopDriverTransport`、`stopPersistentHelpers`、`resetSessionForApply`、`disposePluginResources`（卸载前有界等待结束主/本地验证 session，总预算约 1.5s）、`waitBounded`/`WAIT_TIMED_OUT` | runtimeState / windowMap / human / backgroundInput / ptc.native / passwordScan / privateDrag / driver.transport / nativeButtonTrigger / policy / cua / verifyLocal |
| `lib/runtimeState.js` | `runtimeFor`、`currentRuntime`、`runWithRuntime`、`resetRuntimeState`：per-Agent `WeakMap<Agent, RuntimeState>` + `AsyncLocalStorage`；无上下文只用 `defaultRuntime`（无 `lastActive` 回退）；RuntimeState 含 `passwordScanCache` 短缓存；另含进程级全局输入安全锁存 `markInputCleanupSuspect`/`inputCleanupSuspect`/`clearInputCleanupSuspect`（清理失败跨 Agent 阻断输入，apply 清除）与进程级驱动权限面缓存（30s TTL/在途合并，reset 清除） | node:async_hooks |
| `lib/request-scope.js` | `runWithRequestScope`、`scopeLookup`、`invalidateRequestScope`、`withPrefetchedWindows`、`currentPrefetchedWindows`：单次请求 apps/windows 缓存与预取窗口上下文；observe 与 PTC 共用；无跨调用缓存 | node:async_hooks |
| `lib/snapshot.js` | `setSnapshot`、`resolveToken`、`resolveWindow`、`validateSnapshotId`、`markConsumed`、`markSuspect`、`freshnessGate`、`markInputUnconfirmed`/`getInputUnconfirmed`/`clearInputUnconfirmed`、`noteScreenshotSize`、`relativeFrame`/`relativeToPixels` | runtimeState |
| `lib/loopGuard.js` | `checkRepeat`、`noteObserveChange`、`resetLoopGuard`：同窗口/目标/投递模式 5s 重复点击抑制；状态在 RuntimeState | human / runtimeState |
| `lib/toolCatalog.js` | `TOOL_CATALOG`、`TOOL_NAMES`、`EXPAND_GROUPS`、`OPERATION_TOOLS`、`APP_ACTION_TOOLS`、`LOCKED_DENY_TOOLS`、`DRIVER_ACTION_TOOLS`：25 工具元数据单一来源 | — |
| `lib/capabilityCatalog.js` | `CAPABILITIES`、`APPLICATION_CONDITIONS`、`APPLICATION_TASK_FAMILIES`、`resolveSurfaceQuery`、`routeToolsOf`、`capabilitySummary`：能力—应用面单一来源（纯数据；供 docs/测试/`computer_do` catalog/status） | toolCatalog（工具名） |
| `lib/dispatcher.js` | `SURFACE_MODES`、`STABLE_TOOLS`、`HOT_TOOLS`、`PTC_ONLY_TOOLS`、`visibleToolsForMode`、`hiddenToolNames`、`hiddenToolsFor`、`expandToolsForGroups`、`resolveExpandGroups`、`catalogOf` | toolCatalog |
| `lib/surface-expand.js` | `createExpandSurface`：expand per-Agent WeakMap 状态机、分组累加/幂等、AgentToolRegistry 同步、非 Agent 拒绝 | dispatcher |
| `lib/task.js` | `runComputerTask`、`resetTaskCalls`、`DELEGATION_RECIPE`：子 agent 委派、能力降级、超时/预算（RuntimeState per-Agent）、结构化结果 | 宿主 subagents / runtimeState |
| `lib/guard.js` | `guard`、`extremeNote`：无快照拒绝、白名单、密码三态、极危注记、`inputUnconfirmed` 保存意图门禁 | snapshot / roles / keyFallback / human / menuPath / toolCatalog |
| `lib/policy.js` | `normalizeAutonomy`、`evaluatePolicy`、`resolvePolicyDecision`、`resetPolicySession`、`describePolicy`：auto/locked/guarded；blocked/sensitive/allowlist、真实指针、子 Agent、委派；`autonomy.approvalTimeoutMs` 条件传 `timeoutMs`，`ASK_TIMED_OUT` fail-closed 不缓存；guarded 批准按 Agent 隔离 | snapshot / roles / toolCatalog |
| `lib/cua.js` | `CUA_BIN`、`CUA_SESSION`、`cuaCall`、`cuaDeliver`、`isUnverified`、`normalizeMcp`、`cuaDriverCapabilities`、`configureDriverProfile`、`cuaWarmup` | driver/* / classify / foreground |
| `lib/driver/transport.js` | `resolveBin`、`createTransport`、`createMcpTransport`、`DriverCallError`、`defaultTransport`、`stopDefaultTransport`：唯一驱动 I/O；Windows 0.52+ 持久 MCP stdio，初始化失败/旧驱动回退 CLI；发送边界 `preSendGuard`（MCP 队列出队+child ready / CLI spawn 前，`pre_send_rejected`）与 `onSendStart/onSendEnd`；超时/退出码/JSON/contract/session 分类；MCP 子进程/stdio 空闲 unref、在途调用（含启动握手）ref | node:child_process |
| `lib/driver/capabilities.js` | `parseVersionText`、`capabilitiesFor`、`mapRequest`、`learnFromResponse`、`learnFromError`、`capabilitySummary`、`detectCapabilities` | — |
| `lib/driver/normalize.js` | `normalizeWindowState`、`normalizeWindowList`、`normalizeZoom`、`normalizeReceipt`、`unwrapDriverPayload` | — |
| `lib/driver/info.js` | `configureDriver`、`ensureDriverInfo`、`driverStatusLine`、`resetDriverInfo`：进程级驱动信息缓存、generation guard | transport / capabilities |
| `lib/foreground.js` | `bringToFrontAndRun`、`restoreForeground`：bring_to_front → 动作 → 恢复原前台（preflight/escalate 共用）；用户活跃时跳过恢复，mid-probe 用户活跃按 CAS 撤销本次抢来的前台 | classify / engine / windowMap |
| `lib/capture.js` | `ensureCaptureContext`：0.52+ 像素动作截图上下文预取 | cua / snapshot |
| `lib/classify.js` | `isBackgroundUnavailable`、`isForegroundUnavailable`、`isUipiBlocked`、`isUnverified`、`deliveryFailure`、`isAdvisoryDeliveryEscalation`、`firstLine` | — |
| `lib/engine.js` | `engineRefusal`、`isSuspectedNoop`、`uiaAcceleratorTimeout`、`FAILURE_CODES` | — |
| `lib/receipt.js` | `receipt`、`refusalReceipt`、`timeoutReceipt`、`settleAction`、`UNVERIFIED_NOTE`、`SUSPECTED_NOOP_NOTE`、`INPUT_UNVERIFIED_NOTE`、`SET_VALUE_NOTE`、`ACTION_META` | cua / engine / snapshot |
| `lib/menu.js` / `lib/menuPath.js` | 菜单角色/顶层菜单判定；路径解析（`/`、`›`、`>`、`->`、`→`） | — |
| `lib/keyFallback.js` | `canonicalKey`、`isFallbackKey`、`tryXamlKeyFallback`、`xamlKeyGuidance` | cua / snapshot / windowMap |
| `lib/ops.js` | `createOpsState`、`gate`、`stop`、`resume`、`verifyOnce`、`waitFor`、`clipboard`、`menu`、`hover`；`verifyOnce` 按能力选择驱动 `verify_state` 或 `verifyStateLocal` 并统一回执映射；`stop` 以 `waitBounded` 有界等待结束主会话（1000ms）与本地验证会话并清密码扫描缓存；成功 `resume` 清缓存与全局输入安全锁存 | cua / snapshot / attach / engine / receipt / menuPath / nativeMenus / lifecycle / backgroundInput / inputGap / runtimeState / verifyLocal / passwordScan |
| `lib/verifyLocal.js` | `verifyStateLocal`、`endLocalVerifySession`、`parseLocalPredicate`、`evaluateLocalElement`、`evaluateLocalWindow`：0.87 本地只读三态谓词求值（`list_windows` + 独立 session `get_window_state`，不替换主动作 token；无匹配/不支持/非法/异常→unknown，enabled/value/窗口不存在→unsatisfied）；记录独立会话占用，stop/dispose 尽力 `end_session`，下次验证按需 `start_session` | cua / roles |
| `lib/windowMap.js` | `rememberWindows`、`pidOfWindow`、`resetWindowMap`：list_windows 的 window_id→pid 缓存（进程级） | — |
| `lib/attach.js` / `lib/vision.js` | 宿主 attachments 保存截图；route image 能力探测、DeepSeek 观察者、GLM 兜底 | 宿主 llm；GLM fetch |
| `lib/trajectory.js` | `trajectoryStart`、`runTool`、`logDriverCall`、`logPolicyDecision`、`logPtcCall`、`trajectorySummary`、`sanitizeArgs`：JSONL、脱敏、驱动归属、loop/耗时/未验证/移动数 | node:fs / node:async_hooks |
| `lib/roles.js` / `lib/actionMeta.js` | 跨平台角色语义单一出口（密码三态、可交互过滤、`isTextEntryRole`、`roleKey`/`roleDisplay` 本地化角色规范化与显示名）；动作隐藏元数据 symbol | — |
| `lib/ptc/protocol.js` | `PtcError`、`validateRequest`、`parseAppHandle`、`parseElementId`、`receiptToPtcError`、`METHOD_SUPPORT`、`CORE_METHODS` | — |
| `lib/ptc/tool.js` | `createCuaToolDef`：`computer_cua` 组合入口、`runWithRequestScope`、protocol dispatch、工具定义 | protocol / trajectory / tool-core / tool-app / tool-interact |
| `lib/ptc/tool-core.js` | `createCoreRuntime`：内层 callInner/ACTION_META、窗口选择、authorizeNative、应用解析、快照绑定；请求级 app/window 预取与并行、显式 windowId+新鲜快照的 `resolveWindowTarget`/`resolveAppWindowTarget`/`resolveWindowIdOnly`/`resolveShowTarget` 直通；无跨调用缓存与死代码 | cua / snapshot / authorize / receipt / protocol / tool-support / request-scope |
| `lib/ptc/tool-app.js` | capabilities/listApps/findApps/getApp/launchApp/listWindows/getState/listActions/getActionSchema/activate/screenshot | cua / observe / request-scope / protocol / tool-support |
| `lib/ptc/tool-interact.js` | invoke/setValue/typeText/pressKey/mouseMove/click/drag/show/scroll/selectText/performAction/paste（`paste` 写剪贴板后 400ms 有界沉降再 Ctrl+V，不自动重试） | snapshot / native / protocol / tool-support |
| `lib/ptc/native.js` | `showWindow`、`scrollAt`、`selectTextAt`、`createShowWindow`、`createScrollRunner`、`createTextRunner`、`stopNativeUia`：show 复用 background-input helper；scroll/selectText 经持久 sidecar 调 `tools/uia-scroll.ps1`/`tools/uia-text.ps1` | backgroundInput / sidecar |
| `lib/ptc/facade.js` | `connectCua`、`connectWinCua`、`CuaError`：PTC 对象层（app/window 对象、元素 ID 前缀、截图 bytes） | node:buffer |

## 4. 工具面：数据、注册、路由

### 4.1 工具面即数据

`index.js` 把五组定义编译为 **25 个静态工具**（配置 41 个键；`ptcBridge:on` 时另追加 PTC 专用 `computer_cua`，默认不改变 25 工具面）：

| 组 | 工具 | 数量 |
|---|---|---:|
| 观察 | `screen_observe`、`screen_zoom` | 2 |
| 动作 | `computer_click`、`computer_double_click`、`computer_right_click`、`computer_type`、`computer_set_value`、`computer_key`、`computer_scroll`、`computer_drag`、`computer_wait`、`app_list`、`app_launch`、`computer_activate` | 12 |
| 运营 | `computer_verify`、`computer_wait_for`、`computer_clipboard`、`computer_menu`、`computer_hover`、`computer_stop`、`computer_resume` | 7 |
| 委派 | `computer_task` | 1 |
| 元工具 | `computer_do` | 1 |
| PTC（可选） | `computer_cua`（仅 `ptcBridge:on`；仅 PTC preset） | +1 |

`apply()` 做四件事：

1. 把配置装配成内部 `cfg`（`extremePatterns` → `extremeRes` 等）；`surfaceMode=expand` 在缺少 0.3 注册能力时先降级为 `dispatcher` 并记录 warning；
2. 用 `defineTool(raw)` 包装每个定义（**必须使用返回值**，见 §13 第 8 条）；
3. `dispatcher`/`hybrid` 按 `visibleToolsForMode(cfg.surfaceMode)` 全局注册可见工具；`expand`（dsh 0.3+）把 23 个原生定义注册进一个 `AgentToolRegistry` 并 `ctx.tools.include()`，按 Agent `set()` 初始 2 个稳定入口；
4. 把全部定义存到 `lastToolDefs`，通过 `toolDefinitions()` 暴露给测试/诊断（不面向前台模型）；`ptcBridge:on` 时另外声明 `computer_cua` 并注册 `ptc-cua` 系统提示段。

### 4.2 工具面模式

| 模式 | 初始可见 | 隐藏 | 说明 |
|---|---|---:|---|
| `dispatcher`（默认） | `computer_do`、`screen_observe` | 23 | 所有动作经 dispatcher 路由 |
| `hybrid` | 上面 2 个 + `HOT_TOOLS` 5 个 | 18 | 热工具直接调用，长尾路由 |
| `expand`（实验性，仅 0.3） | `computer_do`、`screen_observe` | 23 | `computer_do({action:"expand",groups?})` 按组追加为直接可见；per-Agent、只增不减、幂等、下一步生效 |

`HOT_TOOLS = [computer_click, computer_type, computer_key, computer_scroll, computer_verify]`。`screen_zoom` 与 `computer_activate` 在三种模式下初始都隐藏。`catalogOf` 生成 `name(required,optional?)` 紧凑签名，最多 24 条。`PTC_ONLY_TOOLS = [computer_cua]` 被排除在可见/隐藏清单与 catalog 之外。

`expand` 的 23 个隐藏工具分为 `observe`(2)/`actions`(10)/`apps`(3)/`verify`(2)/`ops`(5)/`task`(1)。`lib/surface-expand.js` 在 `WeakMap<Agent, Set<group>>` 中保存展开状态；`expand` 动作把各组的工具名并入该 Agent 的 `AgentToolRegistry.set()` 可见集；`agent/created`、`session/event: agent-preset/selected` 与 `agents.list()` 初始化/恢复时同步；插件重新 `apply`/重载后回到折叠态。展开工具就是 `toolDefinitions()` 里的同一批 `defineTool()` 对象，仍走 `wrap`/`guard`/`policy`/`repeat`/`stop`/`ACTION_META`。0.2.2 没有 `AgentToolRegistry`/`include`，配置 `expand` 时记录 warning 并降级为 `dispatcher`。机制、分组与实测状态见 [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md)。

### 4.3 隐藏工具仍然走完整管线

`computer_do` 的 `action:"call"` 执行：

```js
const def = defsRef().get(name)
const r = await def.execute(hiddenArgs, exec)
```

`def` 是 `defineTool()` 包装后的定义，其 `execute` 已经是最外层的 `wrap(...)`。因此隐藏工具不会绕过：

- 锁存闸门（`computer_stop` 后拒绝）；
- 未知参数检查；
- `guard()`（快照/白名单/密码/极危/保存门禁）；
- `autonomy` 策略、重复抑制、工具自己的快照解析、投递与 `settleAction`；
- per-Agent RuntimeState 上下文（`runWithRuntime` 仍在包装后的 `execute` 内建立）。

`computer_do` 自身在 `wrap` 中有一个特例：`gateName = null`，即 stop 期间 dispatcher 仍可进入。这是为了让 `computer_resume` 能经 dispatcher 解锁；隐藏工具自己的 `wrap` 仍会拒绝；`computer_do` 也不单独做策略判定，策略由内层工具执行。

### 4.4 路由约束

- 不能路由 `computer_do` 自身（禁止递归）。
- 不能路由当前模式（`expand` 下为当前 Agent）已直接可见的工具（提示直接调用）。
- 未知工具返回可用清单；`expand` 下清单只含仍隐藏的工具。
- `expand` 动作只在 `expand` 模式的 schema 中出现；默认模式的 `computer_do` 参数仍只有 `action`/`tool`/`args`/`query`。非 Agent 上下文的 `expand` 被拒（不展开全局工具面）。
- `screen_zoom` 的 `image` 字段经 dispatcher 透传，`renderWithImage` 生成图片块。
- `action` 缺省按 `catalog` 处理（schema 仍要求显式 `action`）；`args` 非普通对象会被静默当成 `{}`。
- PTC / `run_code` 模式下，SDK 只绑定直接可见的工具；隐藏工具仍需 `tools.computer_do({action:'call', tool, args})` 路由（`tools.computer_task` 为 `undefined` 是预期行为，不是注册失败）。
- `ptcBridge:on` 的 `computer_cua` 不进入 catalog，也不能经 `computer_do` 路由；只对 PTC preset Agent 声明。

## 5. 请求管线

### 5.1 外层 `wrap()`

```text
runWithRuntime(exec, …)
  → runTool（轨迹外壳，computer_do 透明）
    → gate（stop 锁存；computer_do 除外）
      → 未知参数拒发（宿主参数表不含 additionalProperties，写错的键会被静默丢弃）
      → guard（无快照/白名单/密码/保存门禁/极危）
      → authorizeAction（evaluatePolicy；拒绝不消费快照、不进入重复抑制；guarded 询问）
      → checkRepeat（重复点击抑制）
      → impl(args, cfg, exec)
      → 把 guard/policy 的 note 追加到 result
```

任何异常都被归一化为 `{ ok:false, result:"✗ …" }`，不向宿主抛原始错误（PTC 外壳除外）。`toolParamNames` 在 `defineTool` 包装时登记每个工具的参数名；`wrap()` 用它拒绝未知键，避免“给 `screen_observe` 传 `app=` 被静默丢弃、回退到最前窗口”这类错目标问题。

`wrapPtc()` 复用同一 `runGuarded()`，但 `rethrow:true`：stop/guard/policy/repeat/超时/内层回执都转成 `PtcError`，让 PTC 里的 `tools.computer_cua` rejection。普通 `wrap()` 的回执语义不变。

### 5.2 动作内部（以 click 为例）

```mermaid
sequenceDiagram
  autonumber
  participant M as 模型
  participant W as wrap
  participant G as guard
  participant A as actions.humanAction
  participant S as snapshot
  participant R as receipt
  participant H as humanClick
  participant C as cuaDeliver
  participant D as cua-driver

  M->>W: computer_click(element=12)
  W->>W: 锁存闸门 / 未知参数
  W->>G: 快照·白名单·密码·极危·保存门禁
  G-->>W: 通过（可附注记）
  W->>A: click(args, cfg)
  A->>S: validateSnapshotId / freshnessGate
  A->>A: native-dialog / native-button / backgroundInput 分流
  A->>S: resolveClickTarget(element)
  A->>H: humanClick(token, pid, windowId)
  H->>H: 虚拟光标滑行（best-effort；background 不滑行）
  H->>C: click payload
  C->>D: L1 background
  alt background_unavailable
    C->>D: L2 foreground
    alt foreground_unavailable
      C->>D: L3 bring_to_front → foreground → restore
    end
  end
  C-->>H: value + note
  H-->>A: value + note
  A->>R: settleAction（规范化 / 判拒绝）
  R->>S: markConsumed / markSuspect
  A-->>W: { ok, result }
  W-->>M: 紧凑回执 + 注记
```

不是所有动作都走 `humanClick`：`type/key/scroll/drag/set_value` 各自构造 payload；但它们都走 `cuaDeliver`（`set_value` 直接 `cuaCall`，因为它是单次 UIA 设值）和 `settleAction`。`key` 在 `settleAction` 之前多一层 XAML 组合键特判：4s 超时 / `could not find a UIA AcceleratorKey` 会走指引或实验性 `keyFallback`，因为这两类不是普通拒绝。

### 5.3 回执状态

`settleAction` 是 click/double/right/type/key/scroll/drag/set_value 的唯一出口；menu/verify/clipboard/task/activate/launch/hover 有各自的回执。

| 输入形态 | `ok` | 快照标记 | 文本 |
|---|---|---|---|
| 正常 + `effect:confirmed` | `true` | `markConsumed` | 一行要点 |
| `unverifiable` | `true` | `markConsumed` + `markSuspect` | 附“先观察”注记 |
| `background_unavailable` / `foreground_unavailable` / 硬 `delivery_failed` | `false` | 不消费；`delivery_failed` 另标 suspect | “未送达；不要重复，必要时 foreground=true 重试” |
| `unverifiable` + advisory `escalation.reason:"delivery_failed"` | `true` | `markConsumed` + `markSuspect` | 已发送但未确认；先 observe，勿重复 |
| `refusal` / `error` / `code` | `false` | 不消费（除非 `suspected_noop`） | 拒绝原因 |
| `effect:suspected_noop` | `false` | `markSuspect`，不 `markConsumed` | 附“不要立即重放” |
| `menu_path_unavailable` 等 | `false` | — | `refusalReceipt` |
| 驱动调用 `timeout` | `false` | `markSuspect` | `timeoutReceipt`：click 先等待 5–10s 再 observe 新模态/capture 确认；type 指向“可能已部分写入”；并附带 500ms 后 `list_windows` 的候选/目标消失信息 |

> 模态补充：MessageBox 打开期间，该进程 UIA provider 不服务跨进程请求——同 pid 的 AX 树在 1s/5s/15s 预算下都是 0 元素；驱动的 click/press_key/bring_to_front 会阻塞到模态关闭。`timeoutReceipt` 已按此修正，不再建议 Escape/Enter/foreground 键作为快速路径；完整操作指引见 [WINDOWS](WINDOWS.md) §6.1，根因证据见 [EVIDENCE](EVIDENCE.md) §18。

XAML/WinUI 组合键例外（`lib/actions.js key()` + `lib/keyFallback.js`）：

1. 驱动抛错或返回 `could not find a UIA AcceleratorKey` / 4s 超时；
2. `xamlKeyFallback: off`（默认）→ 直接返回“点菜单栏项 → 点菜单项”的指引，不透传 `get_window_state`；
3. `xamlKeyFallback: auto` → 只对白名单组合，先找同 pid 窗口里现成的唯一菜单项，否则点快照里唯一的菜单栏项，轮询弹出菜单，点唯一的 enabled 目标项；全部 token 点击、后台投递；歧义/缺失立即停止；成功后清空快照并要求重新观察；不自动处理另存为/覆盖对话框；
4. `xamlPressFallback: auto` → 对 `ctrl+a` / `alt+f` 允许一次前台 `press_key`（带 pid/window_id，forceForeground）。两者都开时 `ctrl+a` 仍菜单优先，菜单不可用才 press；`alt+f` 直接 press、成功后清快照。只在前台通道发送（background 会把裸键插入 WinUI 正文）；不含 Alt+Tab；press 失败明确返回 `ok:false`，不再建议 `foreground=true`。

`engineRefusal` 统一识别 `effect`（refused/rejected/suspected_noop）、`error`、`refusal.code`、`code=invalid_arguments/unavailable/not_supported` 以及 `FAILURE_CODES`（`screenshot_context_missing` 等）；`deliveryFailure` 单独识别 `background_unavailable`/`foreground_unavailable`/硬 `delivery_failed`，并在 `settleAction` 的 refusal 分支之前把 `ok` 置为 false。`isAdvisoryDeliveryEscalation` 把 `effect:"unverifiable"` + `escalation.reason:"delivery_failed"` 保留为 advisory，不误报硬失败。新增动作只要走 `settleAction`，就不会再出现“拒绝/未送达被当成功”的同类缺陷。

**输入回读与保存门禁**：`type/set_value` 在失败/未验证时抓一次无截图窗口状态，用 Document/AXTextArea/Edit 的 value 做逐字比较（不打印正文，只报一致/不一致/无法回读与长度）；不一致/无法回读设置 `inputUnconfirmed`（与快照分离、按 `pid:windowId`、TTL 10 分钟），`guard` 只拦保存意图，回读一致或同窗口 `native`/zoom 观察清除。回读调用 `refreshSnapshotState(...,{commitHistory:false})`，只验证与检测结构变化，不推进模型可见差分历史。

## 6. 观察管线

```mermaid
flowchart TD
  A["screen_observe(window?, window_id?, mode?, query?)"] --> B["pickObserveTarget<br/>优先复用 request-scope 预取窗口，否则 list_windows(on_screen_only)"]
  B --> C{"指定 window / window_id?"}
  C -->|是| D{"匹配?"}
  D -->|否| E["fail-closed：候选列表，不建快照；保留未过期旧快照"]
  D -->|是| F["目标窗口"]
  C -->|否| G["跳过 overlay/shell 表面，z 序最前 + pickedFrontmost 注记"]
  F --> I["identityPatch（仅名单含 aumid:/path: 时查 apps，请求作用域+3s 缓存）"]
  G --> I
  I --> H["cachedDriverAccess（只读 30s 缓存；不自动 check_permissions）"]
  H --> J["get_window_state(include_screenshot?, max_elements, query?)"]
  J -->|失败| X["native-dialog 扫描（同 pid #32770 模态对话框）"]
  X -->|找到按钮| O2["native-dialog：Win32 按钮树（BM_CLICK）"]
  X -->|否| K["get_desktop_state → desktop-visual 降级"]
  J -->|树空| X
  J --> L["原始元素 → isActionable 过滤"]
  L --> M{"树空 / degraded_reason?"}
  M -->|是| N["native → vision → ax 自动降级决策"]
  M -->|否| N
  N --> R["结构密码标记（Windows 持久 sidecar；query/native-dialog 跳过）"]
  R --> S["query 非空？只读分支：clearSnapshot、snapshotId=null、跳过 diff/cache/dedup"]
  R --> T["diffObserve（密码标记之后；commitHistory 默认 true）"]
  T --> U["记录 consumedBefore / suspectBefore"]
  U --> V["cacheSnapshot（x/y 已减 screenOrigin；替换该 Agent 快照）"]
  V --> W["mapElementsForModel + renderObserveText"]
  W --> Z{"dedupEvaluate 命中?"}
  Z -->|是| V2["极简 stub（summary/brief）"]
  Z -->|否| W2["全量 elements + 文本"]
```

### 6.1 目标选择

- `window` 依次按 `pid` 精确、标题子串、应用名/中英别名匹配；纯数字按 pid 解释，不是 window_id。
- 指定了 `window` 但没有匹配：**fail-closed**，返回最多 8 个候选，不建立快照。不会回退到最前窗口；若已有新鲜旧快照则保留并提示。
- 未指定 `window`：取 `z_index` 最前，结果头注明“已取最前窗口”；跳过插件自己的 `Cua.AgentCursorOverlay*` 与 shell 表面（CmdPal/TextInputHost/PowerToys 等）；显式指定 overlay 返回专门错误，显式指定 shell 窗口仍允许观察。
- 同 pid 多窗口：`window_id` 精确匹配优先；否则按 on-screen、z_index、标题具体度排序。同标题匹配多个窗口时头部/降噪 stub 都提示改用 `window_id`。
- 过滤标题/应用名时使用 NFKC 归一与常见中英别名（记事本/计算器/画图/资源管理器），只用于找不到时的匹配扩展。
- `pickObserveTarget` 优先使用 `currentPrefetchedWindows()`（由 PTC `getState`/`ensureSnapshot` 或 observe 自身预取提供），避免额外 `list_windows`；没有预取时按需 `list_windows` 并 `rememberWindows`。

### 6.2 模式决策

| 请求模式 | 行为 |
|---|---|
| `ax`（默认） | 树可用 → 文本编号树；树空/降级 → 若当前 route 支持 image → `native`；否则若 GLM key 已配置 → `vision`；否则 `ax` + `visualOnly` |
| `native` | 要求当前 route 声明 image 输入；否则直接失败并提示换模型/用 `vision`。截图经 attachments 落盘；超单图限额或 `nativeImage=compact` 时明确失败，提示改 ax/vision 或 screen_zoom |
| `vision` | 用 `ctx.llm` 调 `visionProvider/visionModel` 观察者；失败回退 GLM；两者都失败返回错误文本，不崩溃 |
| `native-dialog` | 同 pid 标准 `#32770` 模态对话框（UIA 树空且 `nativeDialogs:auto`）；只返回标准按钮，不做密码扫描（UIA 不可读），不降级视觉 |

`routeImageCapable` 从 `exec.agent.session.requestHeader().config` 取当前 provider/model，再查 `llm.resolveModelInfo` 的 `inputModalities`。没有 `llm`/`attachments` 时 native 不可用。`captureWindowBytes` 为 PTC `screenshot` 提供 capture-only 读取（不替换 AX token），并更新 `noteScreenshotSize`。

### 6.3 坐标换算

- 驱动 `get_window_state` 的截图是窗口 `bounds` 的 1:1 物理像素裁剪（实测同尺寸）。
- 原始元素 `frame` 是屏幕物理像素；`mapElementsForModel` 在输出时减去 `screenOrigin`（`bounds.x/y`），得到 window-screenshot-px。
- 快照条目 x/y 存**点击空间**（已减 `screenOrigin`）；原始 frame 只在当次观察内用于密码标记/渲染。模型看到的文本、结构化 elements、快照条目、点击输入四者同空间。
- 输入类元素的当前值进入文本 `值="..."` 与 `elements.value`（密码/文档正文除外）；每次观察附 `自上次观察` 差分（标题/值/状态栏/元素增删），供 unverifiable 动作确认。
- `screen_zoom` 输出 `crop{x,y,w,h}`（请求区域）与 `fromZoom`：正常 zoom 的 `coordinateSpace=zoom-image-px`，图内坐标必须用 `computer_click(x,y,from_zoom=true)` 让驱动换算（驱动会加约 20% padding 并可能缩放）；0.87 无 `zoom` 工具时插件对整窗 PNG 做本地裁剪（无 padding/缩放，`from_zoom` 由 `mapLocalZoomPoint` 按 `noteZoom` 保存的 `windowRect` 1:1 映射回窗口截图坐标，再按普通坐标派发）；整窗回退图 `fromZoom=false`，坐标为 window-screenshot-px。`screenOrigin` 只用于再换算到屏幕绝对坐标。
- `from_zoom` 对 click/double/right 与 drag 开放；drag 的起终点都按 zoom 图坐标解释。插件按 `pid` 记录最近 zoom（per-Agent `lastZoom`），要求与当前快照同 pid/window 且 zoom 晚于当前观察，否则返回 `[zoom_missing]/[zoom_stale]`。
- `relative: true` 把 click/drag/hover(real=false) 坐标按快照截图宽高的 0–999 整数千分比换算并 clamp；缺尺寸返回 `[relative_coordinate_unavailable]`；与 `from_zoom`/`element` 互斥（`[relative_from_zoom_conflict]`/`[relative_coordinate_invalid]`）。
- click 家族的 `modifier` 在 Windows 上必须前台 SendInput；插件在 modifier 非空时自动 `forceForeground` 并恢复原前台。drag 的 `modifier` 在 0.39+ 驱动原生可用；0.23.2/`dragEngine:private`/`dwell_ms` 走私有 helper。

### 6.4 降噪与 query

`dedupEvaluate` 的条件：

1. `observeDedup !== 'off'`；
2. 同一 `pid:window_id:mode`；
3. 原始元素指纹相同（`element_index/role/label/value/enabled/selected/actions/is_password/parent/depth/frame`，时间/行列噪声归一化）；
4. 上次观察后没有动作消费快照（`consumedBefore === false`）；
5. 没有 `force`、没有 `query`；且当前快照不是 suspect。

`query` 观察是**只读过滤视图**：不参与降噪、不更新差分/快照，并会 `clearSnapshot()`（query 的 `get_window_state` 已让旧 token 失效）；输出 `snapshotId=null`、`changes=null`，header/footer 要求动作前重新全量观察。这样 query 的子集不会削弱保存门禁、菜单栏判断或动作后复核。

命中时返回 `summary`（前 10 个 `index:role` 摘要 + 关键控件 `[编号] 角色 "标签" 值=...`）或 `brief`（单行）；结构化 `elements` 复用上次映射结果，模型不必为“编号在哪”再 force/native。全量与 stub 都带 `自上次观察` 差分和 `changedSinceLast`；`force=true` 走全量并刷新哈希。`dedupReset()`/`clearAppIdentityCache()` 等状态在 per-Agent RuntimeState，`apply` 时由 `resetRuntimeState` 清空。

### 6.5 快照是 per-Agent 单例

`lib/runtimeState.js` 用 `WeakMap<Agent, RuntimeState>` + `AsyncLocalStorage` 为每个 Agent 维护独立 `snapshot`（无 Agent 的嵌入/测试调用使用 `defaultRuntime`；模块顶层不再有全局可变 snapshot，也没有 `lastActive` 回退）。同一 Agent 内任意成功全量观察（ax/vision/native，含其它窗口）都会替换该 Agent 的 `snapshot_id`；不同 Agent/子 Agent 的快照、降噪/差分、loopGuard、委派预算、`lastClickTarget` 互不影响。另有一个**进程级全局输入安全锁存**（非 per-Agent）：privateDrag/background-input 清理失败或结果未知时登记，`runGuarded` 与 PTC direct native 对输入类工具体返回 `INPUT_CLEANUP_SUSPECT`，只允许观察/验证/状态/stop/resume；成功 `computer_resume` 或 `apply` 清除。插件重载 `resetRuntimeState()` 后旧快照/焦点状态与全局锁存立即失效。native/vision 文本会回显当前 id，`snapshot_mismatch` 拒绝文本带当前快照的 app/title/pid/window_id。动作回执不携带 snapshot id；观察回执是唯一 id 来源。

### 6.6 失败观察与密码/原生对话框

- 失败观察的快照策略：`picked.none` 清空；`picked.notFound` 保留新鲜旧快照并提示；桌面降级/`mode.fail` 只有失败目标与当前快照同 pid/window 时才清空；overlay 错误不清快照。
- `query` 非空即使失败/降级也清空旧动作快照并注明。
- 结构密码扫描在差分之前执行，避免差分把密码框旧值显示出来；query 与 native-dialog 不执行 UIA 密码扫描。扫描失败/超时返回 null 并附“凭据保护运行于启发式”。
- `driverAccess` 来自 `check_permissions`（只读，0.87 daemon 实测 1–14s 且占用串行队列）：30s 进程级缓存、显式调用 6s 超时、失败退避 15s；`screenObserve`/`screenZoom`/PTC `capabilities()` 只读缓存 `cachedDriverAccess()`，不在观察主路径自动调用；`apply`/降级清空。
- `refreshSnapshotState`（动作后复核/输入回读）抓无截图窗口状态，使用 `commitHistory:false` 时不推进差分历史；结构性变化清空逻辑快照或换新 token。

## 7. 快照与新鲜度

每 Agent 单窗口模型：`snapshot = { at, ttlMs, pid, windowId, appName, bundleId?, launchPath?, snapshotId, entries, mode, backend, nativeDialog?, titleBarRect, screenOrigin, screenshotWidth/Height, captureId, pointerCaptureReady, consumedBy?, suspect?, … }`。

| 函数 | 行为 |
|---|---|
| `resolveToken(index, ttl)` | 无快照 → `[snapshot_missing]`；过期 → `[snapshot_expired]`（含快照 id）；native-dialog → `[native_dialog_unsupported]`；编号不存在 → `[index_out_of_range]`；token 已失效 → `[snapshot_stale_tokens]` |
| `resolveWindow(ttl)` | 同上，返回 `pid/windowId`；坐标模式不再回退 `scope:desktop` |
| `validateSnapshotId(id)` | 传入且与当前快照不一致 → `[snapshot_mismatch]`；未传/无快照不报 |
| `markConsumed(tool)` | 成功投递后记录 `consumedBy` |
| `markSuspect(tool)` | `unverifiable` / `suspected_noop` 后记录 `suspect` |
| `markTokensStale()` | 0.23.2 像素预取替换 index map 后标记 token 失效；坐标动作仍可继续 |
| `freshnessGate(cfg)` | `off` 零注记；`note` 附一致性提示；`enforce` 对已消费快照抛 `[snapshot_consumed]` |
| `markInputUnconfirmed`/`getInputUnconfirmed`/`clearInputUnconfirmed` | 输入未确认保存门禁，与快照分离，按 `pid:windowId`，TTL 10 分钟 |
| `noteScreenshotSize` | PTC capture-only/screenshot 后更新同窗口截图尺寸，更新 `relative` 基准 |

`markConsumed` 与 `markSuspect` 可同时存在。`suspected_noop` 不消费（避免复用旧快照），但标记可疑；回执会提示先观察再重试。输入未确认状态与快照分离，不因观察替换丢失。快照 `backend: native-dialog` 只能通过 `computer_click(element)` 点标准 Button。

## 8. 投递链

```mermaid
stateDiagram-v2
  [*] --> Background: deliveryMode=auto/background
  Background --> Foreground: background_unavailable
  Background --> BringToFront: unverifiable + 指针类 + pid + 非 element_token + 非 accessibility/uia 路由
  Foreground --> BringToFront: foreground_unavailable
  Foreground --> BringToFront: unverifiable + 指针类 + pid + 非 element_token + 非 accessibility/uia 路由
  BringToFront --> Restore: bring_to_front 成功 + 目标动作完成
  Restore --> [*]
  Background --> [*]: 成功
  Foreground --> [*]: 成功
```

| 条件 | 结果 |
|---|---|
| `deliveryMode: foreground` 或单次 `foreground:true` | 直接 L2；指针动作（click/scroll/drag）改为先 `bring_to_front` → 只执行一次 → 恢复原前台（不做失败后重试） |
| L1 命中 `background_unavailable` | L2 重试；回执注明“已前台重试一次” |
| L2 命中 `foreground_unavailable` | L3（`hotkey` 或无 `pid` 除外） |
| L1/L2 返回 `unverifiable` 且工具 ∈ `{click, scroll, drag}`、有 `pid`、无 `element_token` 且回执 route 非 `accessibility`/`uia` | L3；**element_token 与 accessibility/uia 路由的已发送动作不重试**（避免重复点击/双提交） |
| 强制前台（`foreground:true`）的 click/scroll/drag | 不走失败后重试：先 `bring_to_front`，只执行一次，再恢复原前台；避免重复点击/滚动/画形状 |
| `hotkey` 命中前台锁 | 不 L3（XAML 先验拒绝重试同样失败），回执说明；组合键本身自动前台 |
| 无 `pid`（desktop scope） | 不 L3（无锁可绕） |
| L3 的 `bring_to_front` 未返回 `previous_fg_hwnd` | 不回写恢复，回执明确“原前台未恢复，请检查”；`previous_fg_hwnd == 目标 window_id` 时跳过恢复自己 |
| `bring_to_front` 返回 `ok:true + effect:"refused"` | 按拒绝处理，不继续假称成功 |
| `stale_element_token` | 清空快照并要求重新 observe，不用旧编号重试 |

`cuaDeliver` 的 `opts.call` 可注入，测试直接覆盖真实升级链（`tests/delivery-chain.smoke.mjs`），而不是复刻实现。`windowMap` 在 `list_windows` 时记录 `window_id→pid`；恢复原前台时按 `previous_fg_hwnd` 查 map，未知补一次 `list_windows`。`previous_fg_hwnd` 就是目标 `window_id` 时跳过恢复自身。

## 9. 委派

`computer_task` 通过宿主 `ctx.get('subagents')` 启动一次性子 agent：

| API | 请求 | 结果 |
|---|---|---|
| `startActivation(spec)` | `spec = { provider, label, prompt, parent, signal, delivery:'caller', maxDepth, outputSchema, agentOptions }` | `activation.result` / `activation.dispose()` |

> **运行时优先**：`dsh-subagent` 0.2.2-rc.2 的类型声明把字段写在嵌套 `request` 里，但运行时 `startActivation` 读扁平 `spec.parent/prompt/...`。实现与测试以运行时为准。

- provider 选 `spawn` / `in-process`；
- `outputSchema = {ok, summary, evidence}`，`required: [ok, summary]`；
- `maxDepth: 1`，子 agent 不能再派生；
- 超时 `timeout_min || taskTimeoutMin`（默认 5，clamp 1–60）；
- 每 Agent `maxTaskCalls`（默认 3）预算（RuntimeState 字段）；
- 主上下文回执：`summary` ≤300 字，`evidence` 最多 5 条、每条 ≤200 字；
- 自治策略拒绝：`subagents.delegation=deny`、`mode=locked`、子 Agent 再次委派 → `[policy_delegation_denied]`；子 Agent 真实指针默认 deny，不能申请 guarded 批准。

**工具集限制**：0.2.2 的 `SubagentStartRequest` 没有 `toolFilter`，工具集由 Agent Preset/宿主组合决定；启动成功的回执始终写“子 agent 拥有与父会话同级的能力”。需要严格限制时使用宿主 Agent Preset。

能力降级阶梯：

| 宿主拒绝 | 重试 | 回执 |
|---|---|---|
| `outputSchema` | 去掉 `outputSchema` 再启动 | “结果未结构化”，附拒绝原因 |
| 全部失败 | 不启动 | `ok:false` + provider 与错误 |

## 10. 安全姿态与自治策略

`guard()` 的顺序：

1. **无快照拒绝**：`OPERATION_TOOLS`（click/double/right/type/key/scroll/drag/set_value）没有快照 → `[snapshot_missing]`。
2. **白名单**：`allowedApps` 非空时，操作类工具的快照窗口应用必须在名单内（匹配 `appName`、`aumid:`→bundleId、`path:`→launchPath）。
3. **输入未确认保存门禁**：`inputUnconfirmed` 存在时只拦保存意图（Ctrl+S/Ctrl+Shift+S、保存/另存为元素或 24px 近邻、保存菜单路径）；type/set_value、Ctrl+A/C/V/X/Z、非保存点击放行。
4. **元素级检测**（仅 `element` 模式）：
   - `entry.is_password === true`（结构位）→ `hard`；
   - `isPasswordCandidate({role,label,value})`：AX 密码角色 / 文本输入角色 × 密码词或掩码值 → `hard`；非输入类命中 → `note`；
   - `hard` 时 `computer_type` / `computer_set_value` 直接拒绝；其它动作放行 + 注记；
   - `extremePatterns` 命中 → 放行 + 警告注记。

`computer_stop` 的锁存在 `wrap()` 最前面，先于 `guard()`；`computer_resume` 是唯一例外。`computer_do` 的外层闸门被跳过（见 §4.3），隐藏工具自己的闸门仍然生效。

`guard()` 之后是 `lib/policy.js` 的 `evaluatePolicy`：默认 auto 零提示；blockedApps 拒绝、sensitiveApps 只读、allowedApps 非空时补齐 menu/hover/activate/launch、子 Agent 真实指针默认 deny；locked 只允许 allowedApps 并禁真实指针/委派；guarded 仅对 sensitiveApps/真实指针走 `userQuestions` 会话级询问（批准按 Agent 隔离，子 Agent 不能询问，服务缺失/取消 fail-closed）。策略拒绝发生在动作前，不消费快照、不调用驱动；审计事件见 `lib/trajectory.js` 的 `policy_decision`。完整规则见 [AUTONOMY](AUTONOMY.md)。

## 11. 运行状态与生命周期

### 11.1 per-Agent RuntimeState

`lib/runtimeState.js`：

```js
RuntimeState = {
  snapshot: null,               // per-Agent 单快照
  inputGuards: new Map(),       // pid:windowId → 输入未确认门禁（TTL 10min）
  dedup: new Map(),             // 降噪缓存
  observeHistory: new Map(),    // 差分历史
  frames: new Map(),            // 观察帧 hash/尺寸元数据
  windowFrames: new Map(),      // 窗口 DWM 外框缓存
  visualExpect: {},             // 视觉谓词区域基线
  hostWindowInfo: null,         // 宿主窗口保护解析缓存
  lastZoom: new Map(),          // pid → 最近 zoom 元数据
  appIdentityCache: new Map(),  // pid → bundleId/launchPath（3s）
  passwordScanCache: new Map(), // 结构密码扫描短缓存（5s / 16 条）
  loopGuard: new Map(),         // 重复点击抑制
  taskCalls: 0,                 // 委派预算
  lastClickTarget: null,        // 最近点击目标/时间（typing 焦点 settle）
  actionPendingObserve: false,  // 动作后待观察标记
  postDiffCooldown: new Map(),  // 动作后自动复核冷却
  fastMetrics: { /* observes/smartObserves/smartTruncated/localQueries/hintsDeduped/imageDedupSkips/ptcCompactStates/actions/observeAfterAction/postDiff*/ uiaPattern*/deliveryLayers/foregroundActions/foregroundMs */ },
}
```

说明：`runtimeState.js` 模块级还持有**进程级**代次（`sessionGeneration`）、`driverAccess` 30s 缓存与全局输入安全锁存（`inputCleanupState`），见 §11.2；其余会话态均按 Agent 隔离。`lib/appIdentity.js` 是名单身份判定的纯函数叶子模块（observe 身份补全与 PTC `loadTargetWindows` 共用，避免两处正则漂移）。

- `runtimeFor(exec)` 按 `exec.agent` 从 `WeakMap` 取/建；无 Agent 使用 `defaultRuntime`。
- `runWithRuntime(exec, fn)` 在 `wrap`/`wrapPtc` 入口调用 `storage.run(runtime, fn)`，深层模块（snapshot/observe/loopGuard/task/actions）无需显式传 exec 即可读到当前 Agent 状态。
- 无异步上下文时 `currentRuntime()` 只读 `defaultRuntime`，**不回退到最近活跃 Agent**（`lastActive` 已移除，避免无上下文调用串到上一个 Agent）。
- `resetRuntimeState()` 在 `apply` 时替换 `defaultRuntime` 与 `WeakMap`，旧 Agent 下次访问得到全新状态。

### 11.2 进程级状态

以下是模块级/进程级状态，需在 `apply`/`stop`/dispose 时按语义重置：

| 状态 | 位置 | 重置/清理 |
|---|---|---|
| `windowMap`（window_id→pid） | `lib/windowMap.js` | `resetWindowMap()`（apply/dispose） |
| 自有注入账本 `ownInjections/ownSeq`（桌面级进程账本：真实输入由 `inputCoordinator` 租约串行，跨 Agent 共享避免协作动作互判 `USER_ACTIVE`；只存时间标量） | `lib/activity.js` | `resetOwnInjections()`（apply/stop/dispose；`lib/lifecycle.js`、`lib/ops.js`） |
| PTC sidecar 预热与只读 `warm` | `lib/ptc/warm.js` + `native.js` + `tool-app.js getState` | 仅真实 driver/Windows；`warm.js` 跨 `await import`、`runner.warm` 在 `ensureReady` 后校验 `currentGeneration()`；stop/resume/apply/dispose 后放弃且不发请求；`warmNativeUia()` 仅在 sidecar 未运行时触发；空闲退出后下次观察可重新预热 |
| `backgroundInput.profileCache`（3s 目标契约缓存） | `lib/backgroundInput.js` | `clearProfileCache()` / `stopBackgroundInput()` / `resetBackgroundInput()` |
| 光标滑行 `lastGlide` | `lib/human.js` | `resetCursorMotion()`（apply/dispose） |
| 原生按钮 latch（10s） | `lib/nativeButtonTrigger.js` | `resetNativeButtonTrigger()`（apply/stop/dispose） |
| guarded 策略批准缓存 | `lib/policy.js`（按 Agent WeakMap + 匿名表） | `resetPolicySession()`（apply/stop/dispose） |
| 轨迹运行态 | `lib/trajectory.js` | `trajectoryStart()` 在 apply 重新开始；`DSH_CU_TRAJECTORY_FILE`/配置路径 |
| 驱动信息/能力缓存 | `lib/driver/info.js` | `configureDriverProfile`/`configureDriver` 在 apply 重置；generation guard |
| 驱动 transport/MCP 子进程 | `lib/driver/transport.js` | `stopDefaultTransport()`（apply/stop/dispose）；`resume`/下一次调用重建 |
| PowerShell sidecar 客户端/子进程 | `lib/sidecar.js` + `privateDrag`/`passwordScan`/`ptc.native`/`backgroundInput` | `stopSidecarHelpers()`、`stopBackgroundInput()`、`resetBackgroundInput()` |
| 密码扫描短缓存（5s / 16 条，盲区强制重扫） | RuntimeState `passwordScanCache`（`lib/passwordScan.js`） | `clearPasswordScanCache()`（`INPUT_MUTATION_TOOLS` 动作前后、stop/resume）；`resetRuntimeState()`（apply/dispose 丢弃整个 RuntimeState） |
| PTC 请求作用域 | `lib/request-scope.js` | 每次 `runWithRequestScope` 新建；无跨调用缓存 |

### 11.3 apply / stop / resume / dispose

`lib/lifecycle.js` 集中管理，避免 `index.js`/`ops.js` 各自维护易漂移的清理清单：

| 入口 | 行为 |
|---|---|
| `resetSessionForApply(reason)` | `resetRuntimeState()` → `resetOwnInjections()` → `resetWindowMap()` → `resetCursorMotion()` → `resetBackgroundInput()` → `stopPersistentHelpers(reason)`（sidecar + MCP transport）→ `resetNativeButtonTrigger()` → `resetPolicySession()` |
| `disposePluginResources(reason)` | 启动 `stopBackgroundInput()`（失败忽略）→ `waitBounded` 有界结束主会话（≤1000ms；主会话及时收尾后再用剩余预算 ≤约 500ms 结束本地验证会话，总预算约 1.5s，失败忽略）→ `resetRuntimeState()` → `resetOwnInjections()` → 重置 windowMap/cursor/原生按钮/策略 → `stopPersistentHelpers(reason)` → `await background` |
| `stopSidecarHelpers()` | `stopPrivateDrag()`、`stopNativeUia()`、`stopUiaPatterns()`、`stopPasswordScan()`、`stopOcr()`、`stopPixelProbe()`（各自 try/catch） |
| `stopDriverTransport(reason)` | `stopDefaultTransport(reason)` |
| `stopPersistentHelpers(reason)` | `stopSidecarHelpers()` + `stopDriverTransport(reason)` |
| `index.js apply` | 先 `resetSessionForApply('plugin apply')`；若宿主提供 `ctx.effect`，注册卸载清理 `disposePluginResources('plugin dispose')`（0.2.2/测试 fake ctx 无 `effect` 时跳过）；随后归一化 Config、配置 driver profile/warmup、发起 `start_session` 与光标主题、建立 pipeline、编译并注册工具 |
| `computer_stop`（`lib/ops.js stop`） | `bumpSessionGeneration('computer_stop')`、`resetOwnInjections()`、`resetNativeButtonTrigger()`、`resetPolicySession()`、await `stopBackgroundInput()`、`stopSidecarHelpers()`；经当前 transport 以 `waitBounded(1000ms)` 等待 `cuaCall('end_session', { session: CUA_SESSION }, { timeoutMs: 1000 })`（超时记 `end_session timeout`），再 `waitBounded(1000ms)` 等待 `endLocalVerifySession(1000)` 与 `clearPasswordScanCache()`；`stopDriverTransport('computer_stop')`；`clearSnapshot()`、`clearInputUnconfirmed()`、`currentRuntime().lastClickTarget = null`；最后 `state.stopped = true`（即使 `end_session` 未确认/超时也锁存并注明） |
| `computer_resume` | `cuaCall('start_session')`（若 MCP 已停，则先重新初始化握手）；若驱动拒绝/异常则保持锁存并返回 `ok:false`；成功则清锁存、`clearPasswordScanCache()`、清快照/输入未确认，要求先观察再操作 |

`computer_stop` 在 `end_session` 后停止 MCP transport，因此下一次 `computer_resume` 会重建 MCP/CLI 会话；`apply` 与 dispose 停止旧持久进程，避免重载后残留。

### 11.4 单次请求作用域 request-scope

`lib/request-scope.js` 是中性（不依赖 PTC/observe）的 `AsyncLocalStorage` 请求上下文：

```js
scope = { apps: null, windows: null, prefetchedWindows: null }
```

- `runWithRequestScope(fn)`：为 `computer_cua` 的一次 `execute` 建立全新作用域；返回 Promise/值原样传递。
- `scopeLookup(key, loader)`：在当前作用域内缓存 `apps`/`windows` 的 Promise；并发调用共享；loader 失败会清空该 key 避免污染；作用域外直接执行 loader（普通工具路径不变）。
- `invalidateRequestScope(key?)`：`app_launch`/`launchApp` 后失效 apps/windows 缓存（避免启动后读到旧列表）。
- `withPrefetchedWindows(windows, fn)`：把已取得的窗口列表作为单次观察上下文传给 `screen_observe`，避免重复 `list_windows`；同步/异步结束（含异常/`finally`）恢复 prev。
- `currentPrefetchedWindows()`：`observe/target.js` 读取预取列表；没有则回退 `list_windows`。

PTC 与 observe 共用同一模块：`lib/ptc/tool-core.js` 用 `scopeLookup` 并行加载 `list_apps`/`list_windows`（`loadAppAndWindows`，动作类使用）；只读观察类 `getState`/`listWindows`/`screenshot` 使用 `loadWindowsOnly` 正常只拉 `list_windows`（无窗口行时才回退 `appInfoFor`/`list_apps`）；`getApp` 不再为运行中应用二次 `appRecord`；`tool-app.js`/`tool-core.js` 的 `ensureSnapshot`/`getState` 通过 `withPrefetchedWindows` 传给 `screen_observe`。**不跨调用保留缓存**；`observe` 不依赖 `lib/ptc/*`，PTC 侧删除 `listWindowsFor`/`currentPtcScope` 死代码。

## 12. 持久 helper 与 sidecar 边界

### 12.1 PowerShell sidecar

`lib/sidecar.js` 统一 one-shot 与 persistent：

- 固定 argv：`-NoProfile -NonInteractive -ExecutionPolicy Bypass -File <script>`；可执行文件 `DSH_POWERSHELL || powershell.exe`；`shell:false`、`windowsHide:true`、UTF-8 解码。
- 一次性：读 stdout 最后一行 JSON；超时/非零/坏 JSON/缺脚本/spawn 失败映射为结构化状态；用于 `native-dialog.ps1`、`native-menu.ps1`、`native-button.ps1`。
- 持久：ready 握手（可关闭）、按行 JSON、`inflight`/`queue`、`idleMs`（默认 120s）、`stderrTail`、generation；启动 token（proc/gen/timer/finish）结算 pending start；stop 清理 timer/kill/拒绝 inflight/queue；ready 前非 JSON kill/reset；`timeoutFromEnqueue:true` 让按入队计时（如 `passwordScan` 的 5s deadline）在排队超时后直接从队列移除，不影响在途请求；超时/坏响应按配置重置子进程（`privateDrag` 的 `killOnBadResponse:false` 保留兼容）。
- 调用方：
  - `passwordScan.js`：持久、ready、5s 入队 deadline、失败→`null`；`scanPasswordsCached` 以窗口 `pid:windowId` + 结构指纹（标题/元素数/index/role/label/is_password/enabled/selected/frame）做 5s 固定 TTL 短缓存（最多 16 条，FIFO 淘汰，不滑动续期，失败不缓存）；`hasUnverifiedTextEntry` 检查文本输入类元素：若既非启发式密码、也不在缓存扫描的密码矩形内（如普通 `Edit` 原地切换 `UseSystemPasswordChar`/`ES_PASSWORD`），强制重扫而不复用缓存；`observe` 命中时跳过 `ensurePasswordScanReady` 预热与 sidecar 扫描，仍对新取树逐元素重新 `markElementsFromScan`；`pipeline` 在任意 `INPUT_MUTATION_TOOLS` 执行前后清缓存（含 PTC 内层调用），`stop`/`resume` 清缓存；支持旧 `spawnFn` 测试兼容（每次创建并 stop）。
  - `privateDrag.js`：持久、无 ready、`killOnBadResponse:false`、15s 请求超时；`stopPrivateDrag`。
  - `ptc/native.js`：`uia-scroll.ps1`/`uia-text.ps1` 各一个持久 runner（ready，默认请求 8s、空闲 120s），`stopNativeUia`。
  - `backgroundInput.js`：持久、ready、各命令独立超时、`restore`+`shutdown`；`stopBackgroundInput`/`resetBackgroundInput`。
  - `nativeDialogs.js`/`nativeMenus.js`/`nativeButtonTrigger.js`：一次性；失败/超时按调用方映射（观察回退、菜单结构化拒绝后兜底、按钮 pre-delivery 回退 driver 或 unknown 不回退）。

### 12.2 PTC 原生桥

- `show`：`lib/ptc/native.js` 的 `createShowWindow` 默认复用 `backgroundInput.js` 的 `showWindowNative`（`tools/background-input.ps1` 的 `SW_SHOWNOACTIVATE`），不进 `cuaDeliver`；由 `computer_activate` 同一 `autonomy` 规则授权；返回 `windowId`/`foregroundChanged`/可选 `effect`/`warningCode`。
- `scroll`/`selectText`：持久 sidecar 调 `tools/uia-scroll.ps1`/`tools/uia-text.ps1`；固定 argv、同 pid + 点命中校验（`WindowFromPoint`/`GetAncestor`/pid）、DPI awareness；无文件/网络；超时/失败映射为 PTC 错误；`stopNativeUia()` 在 apply/stop/dispose 清理。`scroll` 先用 `computer_scroll` 规则重授权；`selectText` 在调用 helper 前按 `computer_key` 规则重授权，并拒绝 `is_password`/密码候选（`CAPABILITY_UNAVAILABLE`，`details.code=password_protected`），`uia-text.ps1` 跳过 `IsPassword` 候选（A22 已关闭）。
- `computer_cua` 默认 off；仅 `ptcBridge:on` 且当前 Agent 为 PTC preset 时声明；不是 `computerUse` provider，不注册 `cuaAccess`，不进入 dispatcher catalog；输入动作仍经现有工具（继承 guard/policy/stop/repeat/windows 投递链）。

### 12.3 驱动传输

`lib/driver/transport.js` 是唯一物理 I/O，详细规范见 [DRIVER-SDK](DRIVER-SDK.md)。架构要点：`lib/cua.js` 的 `cuaCall` 依次 `ensureDriverInfo` → `mapRequest` → `transport.rawCall` → `learnFromResponse`/`normalizeResponse`，异常按 `session_ended` 自愈一次/`tree_format` 兼容重试/结构化值返回/错误分类；`cuaDeliver` 只负责投递链与升级，不直接 spawn；`lib/lifecycle.js` 在 apply/stop/dispose 调 `stopDefaultTransport`。MCP 持久子进程的生命周期/代际/回退语义与 CLI 回退路径的区分是硬约束。持久 MCP 与 PowerShell sidecar 子进程/stdio 在空闲时 unref、有请求在途时 ref：dsh 0.3.0-rc.3 起 headless 等宿主在回合结束后自然退出，不会被空闲持久子进程挂住，同时工具调用等待响应期间仍保持事件循环存活（EVIDENCE §63）。

## 13. 不变量

1. **依赖单向**：`index.js → lib → cua-driver/PowerShell`，lib 内无环；`observe` 不依赖 `ptc`，`request-scope` 保持中性。
2. **闸门顺序恒定**：锁存 → 未知参数 → 守卫 → 策略 → 重复抑制 → 实现 → 注记；新工具自动继承。
3. **禁止盲发 desktop scope**：`type`/`key`/`scroll`/`drag` 必须绑定快照窗口的 `pid + window_id`。
4. **回执单一出口**：click/double/right/type/key/scroll/drag/set_value 统一走 `settleAction`。
5. **unknown ≠ 成功**：`computer_verify` / `wait_for` 的 `unknown` 永不计为成功。
6. **工具列表稳定**：默认会话内不注册/注销工具；只注册 `visibleToolsForMode` 的结果（`expand` 是显式 opt-in 的仅追加实验面）。
7. **隐藏工具不裸奔**：dispatcher 路由到的是包装后的 `def.execute`，不是裸实现。
8. **注册必须用 `defineTool()` 返回值**：它把作者面 schema 投影成宿主强制子集；直接传原始字面量会被 `assertSupportedJsonSchema` 拒绝，导致整棵插件树加载失败。
9. **不要订阅 waterfall 事件**：`tools/post-execute` 是 cordis waterfall，监听器不调用 `next()` 会让工具注册表崩溃；仅观测用 `tools/result`。
10. **快照 per-Agent 单例**：同一 Agent 任意成功全量观察替换 id；动作/回执不得假设“每窗口一个快照”；跨 Agent 不共享快照；无上下文只用 `defaultRuntime`。
11. **工具面可机械校验**：描述/参数/输出 schema/render 的变更要过 schema conformance、dispatcher 测试与 `npm run docs:check`。
12. **策略纯函数**：`evaluatePolicy` 不读全局快照、不 spawn、不网络、不询问；auto/locked 零 `userQuestions`，guarded 只在 `resolvePolicyDecision` 询问。
13. **持久进程必须可结算**：任何新持久 sidecar/transport 必须有 stop、启动 token/generation、pending 清理，并接入 `lib/lifecycle.js` 的 apply/stop/dispose（以及 `ctx.effect` 卸载）。
14. **请求作用域不跨调用**：`request-scope` 的 apps/windows 缓存只在单次 `runWithRequestScope` 或显式 `withPrefetchedWindows` 内有效；不在模块级缓存。

## 14. 扩展指南

新增能力/工具前先过 [DESIGN-PRINCIPLES](DESIGN-PRINCIPLES.md) §5 的功能准入闸门与 §5.7 评审清单；以下为代码层步骤。

新增一个工具：

1. 在对应组（观察/动作/运营/委派/元工具）的定义数组里加一项；
2. 决定它是否属于 `STABLE_TOOLS` / `HOT_TOOLS`；默认应隐藏在 dispatcher 后；
3. 如果它是操作类工具，加进 `lib/toolCatalog.js` 的 `guardOperation`/策略元数据，并确保走 `settleAction`；
4. 在 `tests/schema.conformance.mjs` 加正常/拒绝/未验证等返回形态；
5. 在 `tests/dispatcher.test.mjs` 校正可见/隐藏数量与 catalog；在 `tool-catalog.test.mjs` 保持集合一致；
6. 在 `tests/action-bounds.mjs` 加边界（无快照/窗口绑定/参数校验）；
7. 更新 [TOOLS](TOOLS.md)、[ERRORS](ERRORS.md)（如有新码）、[CONFIGURATION](CONFIGURATION.md)（如有新键）、[AUTONOMY](AUTONOMY.md)（如涉及策略）、[CHANGELOG](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/CHANGELOG.md)；
8. 跑 `npm test`（看退出码）、`npm run check`；有真机时跑 `verify-runtime.mjs`。
9. 若新增/调整能力、应用路由或默认姿态分类，同步 `lib/capabilityCatalog.js` 与 [CAPABILITY-MAP](CAPABILITY-MAP.md)（校验：`tests/capability-catalog.test.mjs`）。

新增持久 helper/transport：

1. 进程边界放在 `lib/sidecar.js`（PowerShell）或 `lib/driver/transport.js`（驱动），不要在业务模块直接 spawn；
2. 实现 ready/启动 token/generation/stop/pending/queue 结算；
3. 在 `lib/lifecycle.js` 增加停止入口，并在 `apply`/`computer_stop`/dispose 中接入；
4. 加离线 fake spawn 测试（stop 并发、ready 前非 JSON、超时/回队、重启）与 `package-manifest` 权限面更新。

改工具描述/参数名时，建议同时生成工具面 JSON 快照做前后 diff（工作区一次性脚本，不入库）；工具面是模型看到的全部接口，漂移即回归。

## 15. 已知缺口

以下问题是**当前实现的真实状态**，不是文档遗漏；修复前不要按“已支持”宣传。历史运行结果见 [EVIDENCE](EVIDENCE.md)。

| # | 位置 | 现象 | 影响 | 方向 |
|---|---|---|---|---|
| A7 | `lib/actions.js` 像素路径 | 驱动 0.23.2 在混合 DPI 下像素点击落点有实测偏差（三种语义假设均有反例） | 像素点击 best-effort；element 路径不受影响 | 等上游修复；文档已降级表述 |
| A8 | `computer_drag` schema/payload | 0.23.2 的 drag `modifier` 不读取；0.39+ 驱动原生支持 modifier，插件优先原生；`dragEngine:private`/旧驱动/`dwell_ms>0` 走私有 SendInput helper，无 modifier 仍走 driver | 私有路径不支持 `from_zoom`（明确报错）；`modifier` 是原子手势，不做失败后重试 | WinForms 探针通过；Explorer Ctrl+drag 已由 `probe-modifier-drop` 回归；Excel/PPT drop 仍 BLOCKED |
| A10 | native observe | `probe-native-freshness` 在 WinForms 文本变化窗口未复现“AX 已变而 PNG hash 不变”；t11 轨迹里的陈旧感可能是特定应用/去重路径 | 不能把一次轨迹现象当成普适缓存 bug | 保留探针；若后续在 Paint/Office 复现，再按 `force`/去重键定位 |
| A11 | 手势原语 | PTC `selectText` 已用 UIA TextPattern；`hold_ms` 被 0.52.13 schema 拒绝并 fail-closed；仍无 `key hold`、`mouse_down/up`；drag 无元素源 | PowerPoint 文本选择/格式、Paint 自由笔迹、PPT 形状拖拽仍靠坐标；t17 的单行 PDF 句子已用三击 + Ctrl+C 覆盖 | 评估 key hold/down-up；drag 支持 from_element |
| A12 | 前台手势 | foreground 动作结束恢复原前台；多步画布/格式操作要反复 activate | t11 用 activate+画布焦点 click 后通过；t15 文件单选用 foreground=true 后不再误开应用 | 保持“显式 activate + 焦点 click + foreground 单选”的题面纪律，暂不新增 keep-foreground 原语 |
| A13 | 组合键前台语义 | background synthetic 不更新 OS 修饰键状态，`Ctrl+V` 只落 `v`；插件对组合键自动前台并恢复原前台 | 普通按键仍可后台；XAML hotkey 失败仍走原指引 | 回归 t12/t15；真机探针 `probe-combo-foreground` |
| A14 | 输入真实性 | 无 Document/TextArea 的聚焦输入保留快照，避免每格 observe；有回读控件仍逐字复核 | Excel/PPT 连续输入不再 snapshot churn | 单测 D-bg/F17-F20/E29-E30；t14/t17 复跑观察 |
| A15 | 观察提示 | 目标 z 序落后时提示 `computer_activate`；坐标行带源图尺寸并警告预览缩放；网格/画布用 `screen_zoom`+`from_zoom` | z 序不是 OS 前台，文案保守；`z_index=null` 不提示 | 单测 C15-C18；t14/t17 复跑 |
| A16 | 强制前台指针 | `foreground:true` 的 click/scroll/drag 改为前置单次（bring_to_front → 动作一次 → 恢复），不再失败后 L3 重试 | 避免同一文件点两遍/同一形状画两遍；代价是每次强制动作多一次前置 | 单测 F14/F14b/F16；t11/t15/t14/t17 回归 |
| A17 | 私有拖拽 | 旧驱动/`dragEngine:private`/`dwell_ms>0` 时 `modifier`/`dwell_ms` 走持久 PowerShell + C# P/Invoke SendInput；PMv2、virtual desk、4px 阈值、插值、modifier 持有到 drop、finally 释放、恢复前台；驱动支持 `dragModifier` 时默认优先原生 | 私有路径不支持 `from_zoom`；UIPI 高权限目标会失败；不自动重试 | `probe-private-drag` 通过；Explorer Ctrl+drag 已回归；Excel 分支仍 BLOCKED（[EVIDENCE §8](EVIDENCE.md)）；PPT 无分支 |
| A18 | `app_launch` 子进程 | 完整性级别取决于驱动版本与启动路径；实测 0.52.13 daemon 为 High，但 powershell.exe 子进程为 Medium | 不能一律假定 High；清理能力按实际 IL 判断 | `probe-launch` 记录子进程/daemon IL；高完整性残留写 leftover |
| A19 | 实验性后台输入 | `backgroundInput`/`syntheticPointer`/`anchoredInput` 默认 off；只对无交互 UIA 的目标；B1 遮挡失败关闭；B2 `cursor` 依赖 `BlockInput`，`cursor-clip` 用 `ClipCursor` 免提权；B3 会移窗口 | B0/B1/B3 真机通过；严格 B2 默认非提权失败关闭、提权后 PASS、`cursor-clip` PASS；实测见 [BACKGROUND-INPUT](BACKGROUND-INPUT.md) | 生产不自动提权；不把 BLOCKED 当 PASS |
| A22 | PTC `selectText` 策略 | **已修复（2026-12-15，提交 `00971d5`）**：`selectText` 在 helper 前调用 `authorizeNative('computer_key', ...)`，并拒绝 `is_password`/密码候选（`password_protected`）；`tools/uia-text.ps1` 跳过 `IsPassword` 候选；`blockedApps`/`sensitiveApps`/`locked`/`allowedApps`/guarded/策略审计均覆盖 | 修复前缺口已关闭；回归见 `tests/ptc.test.mjs` F2d–F2i 与 [EVIDENCE](EVIDENCE.md) §60 | 保留历史记录；不再作为当前已知缺口 |
| A23 | 应用边界自动化适配器 | **2026-12-30 文档化排期，暂不实施**：特定应用语义适配（浏览器 CDP/Office COM/files/PDF）按用户决定冻结；当前仅保留通用 UIA 语义模式 `uiaPatterns`（默认 off）与 P0 指标 | 不新增特定软件适配代码/工具/配置/权限面；核心包不引入文件写入/网络 | 见仓库根 `ROADMAP.md` C32/A23；恢复需重新批准并满足触发条件 |
| G6 | 平台 | macOS 近期未回归；Linux 未验证 | 不要把“能加载”当“已验收” | 见 [COMPATIBILITY](COMPATIBILITY.md) |
| G7 | 部署 | web profile 已安装 `dsh-win-computer-use@0.9.0`（备份 `dsh-win-computer-use.0.8.0-kept`；更早 0.7.0/0.6.0 备份保留）并已重启 dsh web；3080 监听 | 会话内冒烟待做 | 会话内冒烟（`computer_do status` → 2 可见 / 23 隐藏） |

## 16. 测试与证据

- 离线：45 套、1589 项检查（2027-01-01 工作树：新增 `architecture.test.mjs` 9 项结构守门 + runtime-state RS16/RS16b 2 项；2027-01-01 早先新增 ptc +7、background-input +3；2026-12-30 为 44 套/1568 项，新增 `uia-patterns` 13 + `preemption-policy` 13 + posture 3；schema 52 场景；PTC 239 项；capability-catalog 10；dynamic-surface 71；sidecar 20、runtime-state 19、driver.transport 21、posture 48、tools 30、policy 72、action-bounds 45、human.click 27、config.plumbing 41、background-input 77、native-dialogs 21、system-input 23、key.xaml 43；结构收敛、复审修复与防回流守门见 [STRUCTURE-REVIEW](STRUCTURE-REVIEW.md) §14）。分层、失败模式与新增测试方法见 [TESTING](TESTING.md)；驱动版本兼容层见 [DRIVER-SDK](DRIVER-SDK.md)；完整运行时链路见 [RUNTIME-PIPELINE](RUNTIME-PIPELINE.md)。
- 语法/文档/打包：`npm run check` 通过（语法 130/130、docs:check 16、tasks 907）；`npm pack --dry-run --json` 137 文件（无 `tests/`、`evals/`）；`git diff --check` 通过。
- 真机与发布门禁：2026-12-17 在 dsh 0.3.0-rc.3 上完成 0.9.0 发布前门禁（bump 提交 `99d4351`，EVIDENCE §69）：`verify-runtime` 18/18（MCP 与 CLI 各一次）、`live-action.e2e 3` 33/33、`probe-safety-runtime` 13/13、全量 oracle 40/41 + t13 SKIP、S4 16/17 + t13 SKIP、perf 72/72（default/ablation ×3）、离线 37 套/1273 项、pack 108 文件；此前 2026-12-16 rc.3 兼容与 C28 验证见 EVIDENCE §63/§64/§68；前序 rc.2 记录见 §51/§56/§57。
- 对比基准（官方 CUA 来源与引用见 [CU-COMPARE](CU-COMPARE.md#11-官方-computer-use定义与引用)）：2026-12-17 dsh 0.3.0-rc.3 复跑插件 L1 17/17（51/51 轮）、官方 15/17（`background_click` WPF 已知限制 + `show_activate` 环境；45/51 轮），L2 双臂各 9/9，总 wall 701.4s→295.9s、总 token 1,999,793→684,179、steps 97→59、工具调用 88→50（EVIDENCE §66）；历史 2026-12-15 rc.2 二次复跑官方 15/17（用户 Notepad 前台）与 2026-12-15 前序干净环境官方 16/17 见 EVIDENCE §59/§53；历史 0.2.2-rc.1 headless 5 步（2 可见 / 21 隐藏，2026-11-12 当时为 20）。
- 评测：`evals/` 41 条任务，S1 10 / S2 5 / S3 26 / S4 17（成员 58，可重叠）；oracle 双向验证；未覆盖项见 [evals/BLOCKED](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/BLOCKED.md)。
- 当前矩阵：[VERIFICATION](../VERIFICATION.md)；按日期证据：[EVIDENCE](EVIDENCE.md)；模型行为：[TRAJECTORY-ANALYSIS](TRAJECTORY-ANALYSIS.md)。

## 17. 参考

- [docs/README](README.md) — 唯一文档索引
- [RUNTIME-PIPELINE](RUNTIME-PIPELINE.md) — 宿主到驱动的完整链路
- [TOOLS](TOOLS.md) — 工具契约
- [CONFIGURATION](CONFIGURATION.md) — 41 个配置键与环境变量
- [ERRORS](ERRORS.md) — 错误码
- [WINDOWS](WINDOWS.md) — Windows 工程细节
- [BACKGROUND-INPUT](BACKGROUND-INPUT.md) — 实验性后台输入
- [PTC](PTC.md) — PTC 对象桥接
- [TESTING](TESTING.md) — 测试体系
- [STRUCTURE-REVIEW](STRUCTURE-REVIEW.md) — 结构审查与实施记录
