# RUNTIME-PIPELINE — 运行时与执行链路

> 目的：把 dsh 宿主、插件工具面、观察/动作管线、cua-driver 传输、PowerShell sidecar、会话日志与 eval 串成一张可诊断的图。
> 读者：排障者、集成者、维护者。
> 状态：当前实现｜最后核对 2027-01-01（2027-01-01 框架/Runtime/Pipeline 复审见 [STRUCTURE-REVIEW](STRUCTURE-REVIEW.md) §14；当前基线 45 离线套件/1589 项、语法 130/130、pack 137 文件；以下保留历史增量记录。2026-12-29：适用 dsh 0.2.2-rc.1 与 0.3/0.4 路径；Windows 优先；0.4.0-rc.1 官方 CU 差异审计、链路核对与基础测试见 EVIDENCE §81；0.4.0-alpha.1 迁移与基础验证见 §77；rc.5 历史见 §76；rc.3 兼容、C28 与 C23 已提交推送 `4b87562`（未发版）；2026-12-17 对比重跑见 EVIDENCE §66）。
> 相关文档：[ARCHITECTURE](ARCHITECTURE.md) · [WINDOWS](WINDOWS.md) · [DRIVER-SDK](DRIVER-SDK.md) · [TESTING](TESTING.md) · [ERRORS](ERRORS.md) · [VERIFICATION](../VERIFICATION.md) · [EVIDENCE](EVIDENCE.md)。

> **2026-12-17 未发布工作树增量**：`apply`/`computer_stop`/`computer_resume` 递增会话 generation，`runGuarded`/`cuaCall`/`cuaDeliver`/`foreground`/`snapshot` 在派发与状态提交前校验，跨代返回 `[generation_stale]` 并清快照；动作后可选 `settle_ms`/`observe_after`/`expect_effect`/`verify_region` 经 `lib/readback.js` 顺序执行；`computer_batch`（`batchMode:on`）逐步骤调用包装后的隐藏工具并检查快照/generation；`visualEnhance:auto` 时 OCR/像素/弹窗 helper 懒启动并在 `lib/lifecycle.js` 清理；默认 off/auto 路径下新增 helper 零 spawn。

> **2027-01-01 框架/Runtime/Pipeline 复审增量**：PTC 只读解析统一走 `lib/appIdentity.js` 判定（无身份名单/窗口行有 app_name 时 `loadWindowsOnly`，不重复 `list_apps`；`getApp(pid)` 窗口行快路径）；`waitForInputGap` 对不可达 gap 立即返回 `USER_ACTIVE(early)`（判定结果不变）；PTC UIA sidecar `runner.warm` 发送只读 `{"cmd":"warm"}` 预热首业务请求，`warm.js`/`runner.warm` 跨 await 与 ensureReady 校验 `currentGeneration()`（stop/resume/apply/dispose 后取消且不发请求）；`lib/lifecycle.js`（apply/dispose）与 `lib/ops.js`（stop）重置 `activity.resetOwnInjections()` 自有注入账本；新增 `tests/architecture.test.mjs` 结构守门（详见 [STRUCTURE-REVIEW](STRUCTURE-REVIEW.md) §14 与 [EVIDENCE](EVIDENCE.md) §135）。

> **2026-12-29 增量**：0.87 观察/验证/PTC 路径——`screenZoom` 本地裁剪走 `lib/observe/png.js`（失败回退整窗；`cropPng` 异步流式 `createInflate` 逐行裁剪，仅保留上一行+裁剪区）；`verifyOnce` 在 `caps.verifyStateTool===false` 时调用 `lib/verifyLocal.js` 的本地只读三态等价（独立 session，不替换主快照 token；stop/dispose 尽力 `end_session`，下次验证按需 `start_session`）；PTC `paste` 在 `clipboard_write` 后等待 400ms 再 `Ctrl+V`（规避 Windows 剪贴板争用/WPF `CLIPBRD_E_CANT_OPEN`，不自动重试）；`fastMode:balanced` 仅在默认/ax、大树上自动有界观察（详见 CONFIGURATION §5.6）；密码扫描 5s 结构指纹短缓存（同窗口重复观察命中时跳过 sidecar 预热/扫描，任意 `INPUT_MUTATION_TOOLS` 动作前后与 stop/resume/apply 清空，失败不缓存；EVIDENCE §99/§100）；`stop`/`dispose` 的会话收尾由 `waitBounded` 限制总等待。

## 1. 总览

```text
dsh CLI
  -> profile + patch 叠加
  -> cordis Loader / ToolsService
  -> 插件 apply(ctx, config)
       -> resetSessionForApply（换代状态、停止旧 sidecar/MCP）
       -> 若 ctx.effect 可用：注册 disposePluginResources 卸载清理
       -> 归一化 Config / 驱动探测预热 / start_session + cursor theme
       -> 编译 25 个 defineTool（ptcBridge:on 时 PTC preset 额外 1 个）
       -> 只注册可见子集（dispatcher/hybrid）或 AgentToolRegistry（expand，仅 0.3）
  -> 模型 step
  -> tools.execute
       -> runWithRuntime(exec)（per-Agent RuntimeState）
       -> wrap：stop 锁存 → 全局输入安全锁存（输入类工具）→ 未知参数 → guard → autonomy 策略（含可选审批超时）→ 重复抑制
       -> 工具实现
            -> screen_observe / actions / ops / task / PTC
            -> lib/cua.js -> lib/driver（请求映射 / 传输 / 响应归一化 / 能力学习）
            -> cua-driver（Windows 0.52+ 持久 MCP stdio --socket；初始化失败/旧驱动回退每次 CLI call）
            -> Windows sidecar（按需：密码扫描 / 原生对话框/菜单/Button / 私有拖拽 / 后台输入 / PTC scroll/text）
       -> 输出 schema 校验（宿主）
  -> tool/result 写入 session
  -> 下一 step

eval（S1-S4）:
  cleanup -> setup（Notepad 标签集校验）-> dsh headless -> oracle -> cleanup（dirty/leftover）
  --stage S1..S4 只过滤任务成员；--tier 是旧调度标签
```

## 2. 宿主启动与工具面

### 2.1 apply 生命周期

- 启动器只解析 `--profile/--patch`；其余参数交给 headless app。
- patch 层序：profile bundles → profile `cordis.patch.yml` → `$DSH_HOME/cordis.patch.yml` → `--patch` overlays → telemetry disable。`evals/headless-patch.yml` 重新启用 `credentials` 并插入本插件。
- 插件从 profile 的 `node_modules/dsh-win-computer-use`（junction 到仓库）解析；`inject=['tools']` 使 fiber 等 ToolsService。
- `apply()` 顺序：
  1. `resetSessionForApply('plugin apply')`：`resetRuntimeState()`、`resetWindowMap()`、`resetCursorMotion()`、`resetBackgroundInput()`、`stopPersistentHelpers()`（stop privateDrag/nativeUia/passwordScan + stop MCP transport）、`resetNativeButtonTrigger()`、`resetPolicySession()`；
  2. 若宿主提供 `ctx.effect`，注册 `disposePluginResources('plugin dispose')` 卸载清理（先尽力 `end_session` 主/本地验证会话，再停止后台输入、重置运行时/窗口/光标/按钮/策略、停止 sidecar/MCP）；0.2.2/测试 fake ctx 无 `effect` 时安全跳过；
  3. 解析 `surfaceMode`（`expand` 在缺 `AgentToolRegistry`/`include` 时降级为 `dispatcher` 并记录 warning）；归一化 Config；
  4. `configureDriverProfile(cfg.driverProfile)` + fire-and-forget `cuaWarmup()`；异步 `cuaCall('start_session', {session: CUA_SESSION})` 与光标主题 `set_agent_cursor_theme`（失败回退 `cua.default`）；
  5. 创建 stop latch（`createOpsState`）、expand surface 状态机、`trajectoryStart({file: DSH_CU_TRAJECTORY_FILE || trajectoryFile})`、pipeline；
  6. 编译全部工具定义（五组 `defineTool(raw)` 返回值）；`ptcBridge:on` 时追加 `computer_cua` 并安装 preset 门控与 `ptc-cua` 系统提示段；
  7. 注册工具面：`dispatcher`/`hybrid` 只注册 `visibleToolsForMode(cfg.surfaceMode)`；`expand` 把 25 个原生定义交给 `AgentToolRegistry` 并按 Agent 同步初始 2 个稳定入口；
  8. 记录 `lastToolDefs` 与参数白名单。
- **任一 schema 非法会让整行 apply 失败**，dsh 只 warning，随后没有桌面工具；这就是必须使用 `defineTool()` 返回值、并跑 schema conformance 的原因。

### 2.2 工具注册与 dispatcher

- `dispatcher`：全局注册 `computer_do` + `screen_observe`（隐藏 23）。`hybrid`：再加 click/type/key/scroll/verify（隐藏 18）。`expand`（dsh 0.3+）：初始同 `dispatcher`，`computer_do({action:"expand", groups?})` 按组把隐藏工具追加进当前 Agent 的可见集（只增不减、幂等、下一步生效），插件重载回到折叠态。
- 隐藏工具只存在于 `computer_do` 的闭包；`computer_do({action:'call'})` 直接调用包装后的 `def.execute`，绕过宿主 output schema/timeout/post-execute，透传 `ok/result/image/data`，但内层仍执行 `wrap` 的锁存/未知参数/guard/policy/repeat/`settleAction`。
- `computer_do` 自身在 pipeline 中 `gateName=null`（stop 期间仍可进入以便 `computer_resume` 解锁）；它不是策略/动作的执行体，被路由的内层工具在各自的 `wrap` 中重新判定。
- 宿主把插件返回的 `{ok:false}` 仍看作成功的 tool result（`isError` 不置位）；只有参数/输出 schema 错误是 host error。**失败语义必须由回执文字自己承担**。
- 同一会话工具列表稳定；每步重建 system prompt 但工具列表不变，保护 prompt cache。
- 插件没有声明 `timeoutMs`；驱动挂死会一直占用 step，只有 runner 的 timeout/taskkill 能结束。
- `ptcBridge:on` 时 `computer_cua` 只对 PTC preset Agent 声明（0.3 通过 `AgentToolRegistry`，0.2.2 通过 `register(def,{when})`）；它不是 provider、不提供 `cuaAccess`，不进入 catalog/`computer_do` 路由。

## 3. 请求管线

### 3.1 wrap 闸门

```text
wrap(toolName, impl)
  -> runWithRuntime(exec, …)           # AsyncLocalStorage 绑定 per-Agent RuntimeState
  -> runTool(trajectory)               # 轨迹外壳；computer_do 透明
  -> opsGate（stop 锁存；computer_do 例外）
  -> 未知参数拒发（按 apply 生成的参数白名单；`_` 前缀保留）
  -> guard（无快照 / allowedApps / 密码三态 / inputUnconfirmed 保存门禁 / extremePatterns 注记）
  -> 全局输入安全锁存检查（INPUT_CLEANUP_SUSPECT，输入类工具）
  -> authorizeAction（evaluatePolicy → policy_decision 审计 → guarded resolvePolicyDecision，传入 autonomy.approvalTimeoutMs；ASK_TIMED_OUT → policy_approval_timeout 不缓存）
  -> checkRepeat（重复点击抑制）
  -> impl(args, cfg, exec)
  -> 合并 guard/policy note 到 result
```

- 任何异常都被归一化为 `{ok:false, result:"✗ …"}` 并带 `ACTION_META`（`actionSent`/`dispatchStatus`/`retry`/`code`），不向宿主抛原始错误。
- 驱动调用抛 `kind:'timeout'` 时：`markSuspect` + `markConsumed`，再等 500ms 用 2s 上限 `list_windows` 生成 `timeoutContextFor()`（目标是否消失/同 pid 候选），返回 `timeoutReceipt`，`ACTION_META` 为 `actionSent:true, dispatchStatus:'possibly_sent', retry:'reobserve', code:'OPERATION_TIMEOUT'`。
- `wrapPtc(toolName, impl)` 复用同一 `runGuarded`，但 `rethrow:true`：stop/guard/policy/repeat/超时/内层失败投影为 `PtcError`（带 `actionSent/dispatchStatus/retry/code`），让 PTC 程序侧收到 rejection。

### 3.2 请求作用域与预取

`lib/request-scope.js` 使用独立的 `AsyncLocalStorage`（与 `runtimeState` 无关）建立**单次调用**作用域：

```js
runWithRequestScope(() => dispatch(method, params, exec))
```

- `scopeLookup('apps' | 'windows', loader)` 在当前作用域内缓存 Promise；并发 `list_apps`/`list_windows` 只发起一次；loader 失败自动清空该 key；作用域外直接执行 loader（普通工具不改变行为）。
- `invalidateRequestScope()` 在 `launchApp`/`app_launch` 后清理 apps/windows，避免读到启动前缓存。
- `withPrefetchedWindows(windows, fn)` 把已取得的窗口列表传给同一次 `screen_observe`（`observe/target.js` 的 `currentPrefetchedWindows()` 优先复用），结束/异常后恢复 prev。
- `lib/ptc/tool-core.js` 动作类用 `scopeLookup` 并行 `loadAppAndWindows(pid)`；只读观察类 `getState`/`listWindows`/`screenshot` 用 `loadWindowsOnly(pid)` 正常只拉 `list_windows`（无窗口行回退 `appInfoFor`/`list_apps`）；`getApp` 运行中应用直接复用 `resolveApp` 结果，不再二次 `appRecord`；`getState`/`ensureSnapshot`/`typeText`/`click` 等通过 `withPrefetchedWindows` 避免重复 `list_windows`。
- **不跨调用保留缓存**：PTC 每次 `computer_cua` execute 新建作用域；普通 observe/actions 不在模块级缓存 apps/windows（`appIdentityCache` 是 per-Agent 3s 身份解析缓存，仅用于 `aumid:`/`path:` 名单）。

### 3.3 PTC 请求路径

```text
computer_cua({method, params})
  -> wrapPtc（同一 stop/guard/policy/repeat 管线，错误 → PtcError）
  -> validateRequest(method, params)（协议层拒绝未知键/越界值）
  -> logPtcCall（轨迹记录 method/app/window；computer_cua 外壳透明）
  -> runWithRequestScope
       -> dispatch(method)
            -> 应用方法（capabilities/listApps/findApps/getApp/launchApp/listWindows/getState/activate/listActions/getActionSchema/screenshot）
            -> 交互方法（invoke/setValue/typeText/pressKey/mouseMove/click/drag/show/scroll/selectText/performAction/paste）
            -> sendKeyEvent/未知方法：CAPABILITY_UNAVAILABLE（带替代路径）
```

- 输入类方法通过 `callInner` 调现有工具（`screen_observe`/`computer_click`/`computer_type`/`computer_key`/`computer_scroll`/`computer_clipboard` 等），继承 guard/policy/stop/repeat/Windows 投递链与密码保护。
- `show`/`scroll`/`paste`/`selectText` 是 direct native 动作：先 `authorizeNative` 用同一 `evaluatePolicy` 重新授权（`show` 按 `computer_activate`、`scroll` 按 `computer_scroll`、`paste` 与 `selectText` 按 `computer_key`；`selectText` 在 helper 前授权，策略拒绝不产生选区副作用）。 `paste` 的 `computer_clipboard(write)` 与 `Ctrl+V` 之间有 `PASTE_CLIPBOARD_SETTLE_MS=400` 的固定有界等待（不自动重试；根因/证据见 [EVIDENCE](EVIDENCE.md) §97/§98）。`selectText` 还拒绝 `is_password`/密码候选（`CAPABILITY_UNAVAILABLE`，`details.code=password_protected`），`tools/uia-text.ps1` 跳过 `IsPassword` 候选。`show` 复用 `tools/background-input.ps1` 的 `SW_SHOWNOACTIVATE`，`scroll`/`selectText` 通过持久 sidecar 调 `tools/uia-scroll.ps1`/`tools/uia-text.ps1`。
- 元素 ID 必须带 `<snapshotId>:<index>` 前缀；快照是 per-Agent 单例，切换窗口/应用后旧 ID → `STALE_SNAPSHOT`；无快照 → `OBSERVE_REQUIRED`。动作结果带 `actionSent`/`dispatchStatus`/`retry`/`effect`/`delivery`。
- PTC 解析快路径：`resolveWindowIdOnly` 直接 `loadWindowsOnly`；`resolveWindowTarget/AppWindowTarget/ShowTarget` 在 `lib/appIdentity.js` 判定名单不需要稳定身份且窗口行有 `app_name` 时走 `list_windows`（`loadTargetWindows`），身份名单（`aumid:/path:/*.exe`）或缺名且有应用名单回退 `loadAppAndWindows`；`getApp(pid)` 数值 selector 走窗口行快路径（dead pid/无窗口/缺名回退 `list_apps`）。`getState` 成功后异步预热 PTC UIA sidecar（`warmNativeUia` 仅未运行时触发；warm 只读 root UIA，不触碰目标窗口；跨代取消由 `currentGeneration()` 守卫）。

## 4. 观察 pipeline

```text
screenObserve(ctx, args, cfg, exec)
  -> pickObserveTarget：复用 request-scope 预取窗口，否则 list_windows(on_screen_only)
  -> 目标选择/排序/别名/过滤 overlay/shell；未匹配 fail-closed
  -> identityPatch（名单含 aumid:/path:/路径项时，scopeLookup('apps') + per-Agent appIdentityCache 3s）
  -> cachedDriverAccess（只读 30s 权限缓存；observe/zoom 不自动 check_permissions：0.87 该调用 1–14s 且占串行队列；显式 driverAccess() 6s 超时+失败退避 15s）
  -> fetchWindowTree：
       get_window_state(include_screenshot?, max_elements, query?)（总带 tree_format:"elements" + session）
       失败/空树且 nativeDialogs:auto：同 pid 标准 #32770 模态对话框 -> scanNativeDialog
       窗口级失败：get_desktop_state → desktop-visual 降级
  -> rawElements.filter(isActionable)
  -> query 非空？清除旧快照、只读分支（不缓存/不 diff/不 dedup，snapshotId=null）
  -> resolveObserveMode（ax / native / vision；树空/降级自动降级）
  -> markStructuralPasswords（Windows 持久 sidecar，max 5s；5s 结构指纹缓存命中且无“启发式/旧扫描未覆盖的文本输入盲区”时复用 scan 并跳过预热/扫描；否则重扫；未命中才与取树并行 ensurePasswordScanReady；失败→启发式；输入动作前后清缓存由 pipeline 负责）
  -> diffObserve（密码标记之后；默认 commitHistory=true）
  -> consumedBefore / suspectBefore（在 cacheSnapshot 之前捕获）
  -> cacheSnapshot（entries x/y 减 screenOrigin，替换当前 Agent 快照）
  -> mapElementsForModel / renderObserveText
  -> dedupEvaluate（同 pid/window/mode、哈希未变、consumedBefore=false、非 suspect、无 force/query）
  -> observePayload（changedSinceLast / changes）
```

### 4.1 目标选择与身份缓存

- `window` 参数纯数字按 pid 解释（不是 window_id）；`window_id` 精确匹配；否则按 pid、标题子串、应用名/中英别名匹配。
- 指定目标未找到：fail-closed，返回最多 8 个候选，不建新快照；已有新鲜旧快照保留并提示。
- 未指定目标：跳过 overlay 与 shell 表面（CmdPal/TextInputHost/PowerToys 等），取 z 序最前并注明；`z_index=null` 不发前台顺序推断。
- 同 pid 多窗口：`window_id` 精确优先，否则按 on-screen、z 序、标题具体度排序；同标题多窗口提示改用 `window_id`。
- `identityPatch` 只在 `autonomy`/`allowedApps` 含 `aumid:`/`path:`/可执行路径项时触发一次 `list_apps`（请求作用域内复用 + per-Agent 3s 缓存），在 `window` 上补充 `bundleId`/`launchPath`，避免每次观察固定多付调用。
- 无目标 observe 跳过 shell 表面；显式给 `window`/`window_id` 仍允许观察它们。显式指定插件光标 overlay 返回专门错误且不清旧快照。

### 4.2 抓取、降级与密码标记

- 文本 `@(x,y)`、结构化 `elements.x/y`、快照条目 x/y、`computer_click` 输入统一为 window-screenshot-px。
- 输入类角色（Edit/ComboBox/Spinner/Slider/AXTextField）同时输出 `value`：文本行 `值="..."`，结构化 `elements.value`；密码只显示 `值=•••`（实际为空），Document/AXTextArea 不展示正文。
- 状态差分只保留一行（标题/输入值/状态栏/元素增删）；时间/行列噪声按 `normalizeForHash` 归一；文档正文只报“文档内容变化”。`diff:full` 附最多 20 条变化元素行（`truncated` 标记）；`diff:false` 返回 `changes:null` 但仍更新基线。
- 缺 `bounds` 时：`screenOrigin=null`、`coordinateSpace=screen-physical-px`，头部明确警告“不要直接点击”。
- 模式自动降级：`ax` 树空/degraded → 当前 route 支持 image 则 `native`，否则 GLM key 已配置则 `vision`，否则留在 `ax` 标 `visualOnly`；`native` 要求 image 能力，截图经 attachments 落盘；窗口级失败降级 `desktop-visual`（桌面坐标，不能直接用于窗口动作）。
- 原生对话框：UIA 树空且目标为同 pid 标准 `#32770` 模态对话框（`nativeDialogs:auto`）→ 只读子控件扫描，返回 `mode:native-dialog` 按钮；不降级截图/视觉，不做 UIA 密码扫描。`nativeDialogs:off` 零 spawn。
- **快照是 per-Agent 单例**（`lib/runtimeState.js` + `lib/snapshot.js`）：同一 Agent 内任意成功全量观察（ax/vision/native，含其它窗口）都会替换该 Agent 的 `snapshot_id`；不同 Agent/子 Agent 的快照/降噪/loopGuard/委派预算隔离；无异步上下文只读 `defaultRuntime`，无 `lastActive` 回退。native/vision 文本回显当前 id；旧 id 在动作中会得到 `[snapshot_mismatch]`。
- 密码标记在差分之前完成；结构密码扫描失败/超时返回 null 并附“凭据保护运行于启发式”。`driverAccess` 为进程级 30s 缓存（observe/zoom 只读缓存）；`apply`/降级清空。

### 4.3 差分、快照与降噪

- `diffObserve` 返回 `{changed, titleChanged, added, removed, changedCount, summary, lines?, truncated?}`；`commitHistory:false` 时只计算差异不推进 `observeHistory` 基线（供 `postInputVerify` 使用）。
- `dedupEvaluate` 命中条件：`observeDedup !== 'off'`、同 `pid:window_id:mode`、指纹相同（含 value/is_password/frame 等，噪声归一）、`consumedBefore === false`、非 `suspectBefore`、无 `force`/`query`。命中返回 `summary` 或 `brief`，结构化 `elements` 复用上次映射，仍带差分与 `changedSinceLast`。
- `refreshSnapshotState(cfg, pid, windowId, {commitHistory})`：动作后复核/输入回读抓无截图状态，结构性变化清空逻辑快照或换新 token；`commitHistory:false` 不污染模型可见差分历史，下一次显式 observe 仍能看到变化。
- 去重仍发生在驱动工作之后，但 stub 带关键控件，模型不必为“编号在哪”再 force/native。

### 4.4 query 与失败快照策略

- `query` 非空是**只读过滤视图**：驱动返回过滤树后跳过 `diffObserve`/`cacheSnapshot`/`dedupEvaluate`，并 `clearSnapshot()`（query 调用已让旧 token 失效）；输出 `snapshotId=null`、`changes=null`，header/footer 明确“未建立动作快照（旧动作快照已清除）/编号不能用于动作/from_zoom”；`force` 不取消 query。需要动作时重新全量观察。
- 失败观察的快照策略：`picked.none` 清空；`picked.notFound` 保留新鲜旧快照并提示；桌面降级/`mode.fail` 只有失败目标与当前快照同 pid/window 时才清空；overlay 错误不清快照；query 即使失败/降级也清旧快照并注明。
- 未找到目标、窗口级观察失败、桌面降级、native 失败时，避免动作继续落到旧窗口。

## 5. 动作、投递与回执

### 5.1 动作前置与分流

```text
humanAction / type / key / scroll / drag / set_value
  -> validateSnapshotId
  -> freshnessGate（必须在投递前；note/enforce/off）
  -> resolveToken / resolveWindow / resolveClickTarget（元素点击也检查 TTL）
  -> describeClickTarget（回执回显：编号/角色/标签/最近元素）
  -> 分流：
       native-dialog 快照按钮：只 computer_click(element) 单次左键 → clickNativeDialog(BM_CLICK)
       nativeButtonTrigger:auto：Button 单次左键 → tryNativeButtonClick（唯一匹配 BM_CLICK）
       backgroundInput 实验通道：tryBackgroundClick / tryBackgroundType / tryBackgroundKey（命中不进 cuaDeliver）
       inputGapMs>0：needsInputGap → inputGapGate（USER_ACTIVE 拒绝未发送）
  -> humanClick: glideCursor（auto 单次 / human 5 段 / off 不动；仅确定前台投递滑行，auto/background 的后台优先路径不滑行）
  -> cuaDeliver（真实输入段持有进程内 real-input lease，可重入）
       显式/强制前台：活动准入（显式 <1000ms；同窗自动/长手势 <1500ms；USER_ACTIVE、SECURE_DESKTOP、ACTIVITY_*；实际发送时刻登记的精确自有注入账本）→
                      bring_to_front 前后复查（目标不再前台/USER_ACTIVE → not_sent，不恢复；mid-probe 用户活跃按 CAS 撤销本次抢来的前台）→
                      动作 → CAS 恢复（仅当前前台仍是目标且无用户抢占；restoreForeground 在 userActive 时跳过；否则 userPreempted/foregroundBefore/After）
       L1 background（不占真实输入租约，不查活动，可与用户并行）
       L2 foreground（background_unavailable；策略通过后租约内复查：自动升级要求目标已在前台且无外部活跃，否则 FOREGROUND_CONTENDED/USER_ACTIVE；不按空闲时长抢非前台）
       L3 bring_to_front + foreground retry + CAS restore（租约内整段串行；foreground_changed → FOREGROUND_PREEMPTED/possibly_sent，不重试）
       （强制前台指针动作 preflight 一次；force 遇到 foreground_unavailable 也走 L3；private-drag helper 注入前/恢复前独立复查用户活跃，用户抢占时不恢复旧前台）
  -> driver transport 发送边界 preSendGuard（MCP 严格串行队列入队获权 + child ready 后、写 stdin 前 / CLI spawn 前；复查活动/安全桌面并做 120ms 双采样稳定确认（二次 idle 单调增长且前台不变），非 bring 动作目标不在前台 → pre_send_rejected → not_sent/FOREGROUND_PREEMPTED；onSendStart/onSendEnd 在实际发送时刻登记自有注入）
  -> normalizeMcp
  -> engineRefusal / deliveryFailure / isUnverified / isForegroundPreempted
  -> settleAction
       -> receipt / refusalReceipt（含目标回显）
       -> ACTION_META（含 userPreempted/foregroundBefore/After/realPointerMoved/userActive）
       -> markConsumed / markSuspect
       -> postActionVerify / postInputVerify（可选/按失败路径）
```

- `humanAction` 里 native-dialog / native-button / backgroundInput 分支命中后都会 `rememberClickTarget`（更新 per-Agent `lastClickTarget`）并直接 `settleAction`，不走 `cuaDeliver`，避免 L2/L3 重复投递。
- `computer_press_key` 之类不经过 `humanClick`；`type/key/scroll/drag/set_value` 各自构造 payload，统一走 `cuaDeliver`/`cuaCall` 与 `settleAction`。
- `lastClickTarget` 在 RuntimeState：记录最近同窗口点击的时间，用于无 element `type_text` 的焦点 settle（最多 300ms；MCP 快速路径下 WPF 可能丢前两字符）。停止/重置时清零。

### 5.2 投递链与升级

- **`preemptionPolicy`**（默认 `stealth`；`decisive` / `takeover`）：`stealth` 保持原自适应等待、活跃 `USER_ACTIVE`、恢复遇活跃让出；`decisive` 准入等待约 120ms 后允许活跃继续，mid-probe 不因活跃拒绝，动作后只要当前前台仍是代理目标就 CAS 恢复原前台（即使 `userActive`；用户切到别的窗口仍让出），并用 `inputOverlappedAction` 检测动作窗口内的 deliberate 输入重叠，重叠时把 `confirmed` 降为 `unverifiable` + `user_interference`（`settleAction` 标 suspect）；`takeover` 在 `bringToFrontAndRun` 前半段通过 `background-input.ps1` 的 `inputFilterStart` 安装短时低级键鼠过滤器（物理输入吞掉、带 INJECTED 标志的驱动输入放行、Ctrl+Alt+Del 由 Windows 安全注意序列保留；`inputFilterStop` 解除，helper 看门狗 ≤5000ms，helper 退出自动移除），再前置/动作/恢复；安装失败明确降级 `decisive` 并在回执 note 标注。`cuaCall` 的 `preSendGuard` 在 `decisive/takeover` 下 `allowWhileUserActive:true`、`settleMs:0`，仍检查安全桌面/探针可用性/非 bring 动作目标仍在前台。
- `deliveryMode: auto`：L1 background（UIA Invoke/PostMessage，不抢焦点）→（`uiaPatterns:auto` 且 L1 明确 `background_unavailable` 时，先经 `cuaDeliver` 的 `nonExclusiveFallback` 尝试插件侧 UIA Pattern：唯一 role/name/rect 匹配，Toggle/SelectionItem/ExpandCollapse 状态读回确认；安全不适用继续 L2/L3，已派发未确认/超时只 unverifiable 不重试不升级）→ `background_unavailable` 时 L2 foreground（仅当目标已在前台且无外部活跃输入；驱动自带激活→SendInput→恢复）→ `foreground_unavailable` 时 L3 `bring_to_front`（AttachThreadInput 绕 Windows 前台锁）→ 前台动作 → `bring_to_front(previous_fg_hwnd)` 恢复原前台。自动 L2/L3 前的租约内复查统一要求目标已在前台，目标不在前台一律 `FOREGROUND_CONTENDED`，不再按 5000ms 空闲抢占用户前台；`ownInput` 也不再被当作无限外部空闲。
- `unverifiable` 的指针动作（click/scroll/drag）仅在**非 element_token 且回执 route 不是 `accessibility`/`uia`** 且有 pid 时触发 L3；**element_token 与 accessibility/uia 路由已发送的动作不再前台重试**（避免重复提交/双击）。强制前台 pointer 动作先 `bring_to_front` 再执行一次并恢复，不走失败后重试。
- `hotkey`/组合键：组合键一律自动前台（后台 synthetic 不更新 OS 修饰键状态，`Ctrl+V` 只落 `v`）；`hotkey` 的 XAML 先验拒绝/超时不走 unverified L3。
- 无 pid 的 desktop scope 无锁可绕，不升级；`bring_to_front` 返回 `ok:true + effect:"refused"` 按拒绝处理；`previous_fg_hwnd == 目标 window_id` 时跳过恢复自己；恢复 pid 依赖 `windowMap`（`list_windows` 时记录，未知补查），失败/未知在回执如实说明。
- 0.87 的 `background_occluded`（`effect:"refused"` + 建议 foreground）按 `background_unavailable` 参与 L2 自动前台重试；`foreground_changed`（`effect:"unverifiable"` + error 文案说明动作已发送/勿重复）在 `v087` 归一化时保留 unverifiable、把 error 降为 warning，不误判为引擎拒绝；`settleAction` 将其映射为 `[FOREGROUND_PREEMPTED]`（`ok:false`、`actionSent:true`、`dispatchStatus:"possibly_sent"`、`retry:"reobserve"`、`userPreempted:true`、`foregroundChanged:true`），不自动重试、不恢复旧前台。
- 默认活动准入/租约不改变 `systemInput` 授权契约：后台 L1/读不占租约；策略/guard/repeat 仍在租约前执行；租约等待超时 `INPUT_LEASE_BUSY`、代次变化取消 `INPUT_LEASE_ABORTED`（PTC 映射 `OPERATION_LOCKED`）；PTC `paste` 在租约内完成 clipboard_write→沉降→Ctrl+V。
- **精确归属与发送边界守卫**：helper `activity` 返回与空闲值同一时刻的 `capturedAtUtc`，Node 以 `capturedAtUtc - idle` 得精确 `lastInputAt`；自有窗口 `[start-50, end+5]` 仅当旧响应区间可完全证明位于短自有窗口内才 own，长/交叠/歧义（`ownAmbiguous`）fail-closed。`preSendGuard` 位于 transport 实际出队/启动边界（`pre_send_rejected`→`not_sent`，不重试/不升级），并做 120ms 双采样稳定确认（`ACTIVITY_SETTLE_MS`；二次 idle 必须单调增长且前台不变，否则 `USER_ACTIVE`）；阈值分级为显式/默认 1000ms、同窗自动升级与 private-drag 长手势 1500ms（`LONG_GESTURE_ACTIVE_MS`），private-drag midGate 同样双采样；`restoreForeground` 用户活跃时跳过，`bringToFrontAndRun` mid-probe 用户活跃按 CAS 撤销；`private-drag` helper 注入前/恢复前复查并透传 `previousFg/gateLastInputAt/minIdleMs`；`app_launch` 真实驱动路径启动前准入并持 `app-launch` 租约；`inputGapGate` helper 不可用/探针失败 fail-closed `ACTIVITY_UNAVAILABLE`；B0 不发送 `WM_ACTIVATE`。
- `deliveryFailure(value)` 识别 `background_unavailable`、`foreground_unavailable`、硬 `delivery_failed`。顶层 `code/reason/message/detail/status/refusal` 中的 `delivery_failed`（词边界）判硬失败；`escalation.reason` 是升级建议，不单独判硬失败。
- `background_delivery_failed` 与 0.52.13 `press_key` background 的 `effect:"unverifiable"` + `escalation:{reason:"delivery_failed",target:"foreground"}`（`route:"synthetic_events"`）属于“已发送但未验证 + 建议前台升级”，按 advisory 处理：`ok:true`、`actionSent:true`、`dispatchStatus:"possibly_sent"`、`retry:"reobserve"`，文案提示先观察勿重复。裸 escalation（无 `unverifiable` 证据）或顶层硬信号仍报 `DELIVERY_FAILED`。
- `settleAction` 对硬投递失败返回 `ok:false`，不消费快照；`delivery_failed` 另标 suspect。普通 `effect:unverifiable` 仍是“已送达但未验证”：`ok:true` + `UNVERIFIED_NOTE`。
- `stale_element_token`：驱动报告编号失效时 `clearSnapshot()`，回执要求重新 observe，不再用旧编号重试；`keyFallback` 点菜单栏前用 `windowState` 重新取唯一菜单栏 token。

### 5.3 回执、输入回读与保存门禁

- 每次点击回执回显目标：`（目标 ≈ [3] 按钮 "否(N)" @(465,171)）`。坐标点击按快照条目中心 24px 内取最近元素；元素点击回显编号/角色/标签/当前值（密码值隐藏）。
- 输入/设值同样回显目标元素或窗口焦点。回执文字是模型唯一可靠的状态证据：目标回显 + 下一次观察差分共同承担“动作是否生效”。
- `verifyAfterAction=auto`（实验性，默认 off）：对 `click/double_click/right_click`（含坐标）与 `key`，在 `unverifiable`/`suspected_noop` 后抓一次无截图 `get_window_state`，把差分写进回执；结构性变化清空快照，只有值/标题变化时保留逻辑 snapshot_id 并换新 token。复核刷新 `at`（延长 TTL）与差分历史；`supersession=enforce` 下可能与 `markConsumed` 组合出 `[snapshot_consumed]`。
- **输入回读（默认开启，仅失败/未验证路径）**：`type_text`/`set_value` 结果为 delivery 失败、unverifiable、suspected_noop，或该窗口已有 `inputUnconfirmed` 时，抓一次无截图窗口状态，用 Document/AXTextArea/Edit 的 value 与请求文本做 **CRLF→LF 逐字比较**（set_value 精确相等；type_text 允许已有正文下的 contains）。回执只报“一致/不一致/无法回读”和长度，不打印正文；不一致/无法回读（投递失败时）设置 `inputUnconfirmed`。内部回读调用 `refreshSnapshotState(...,{commitHistory:false})`：只做验证与结构变化检测，不推进模型可见差分历史，因此下一次显式 `screen_observe(diff)`/`getState(showDiff:true)` 仍能看到本次输入变化（P3 修复）。
- **无回读控件的聚焦输入**：`type_text` 未指定 element 且快照没有 Document/TextArea（Excel 网格、PowerPoint 画布）时，非硬失败的 unverified 结果不调用 `refreshSnapshotState`、不清快照、不设保存门禁；回执提示“未刷新快照，连续输入可继续 Tab/Enter，完成一块后统一核对”。
- **保存门禁**：`guard` 在 `inputUnconfirmed` 时只拦保存意图（Ctrl+S/Ctrl+Shift+S、保存/另存为元素或 24px 近邻、保存菜单路径）；type/set_value、Ctrl+A/C/V/X/Z、非保存点击放行。回读一致、同窗口 native observe 或 screen_zoom 清除门禁；普通 ax observe 不清除。
- `app_launch`：启动成功即 `ok:true`，前置失败只写“启动成功，但前置未确认”，并输出 `window_id`（可见主窗）；避免把可选前置失败误判为启动失败而重复启动。启动时同时把 `name`/`bundle_id`/`launch_path` 传给策略。
- `computer_menu`：path 支持 `"/"`/`"->"`/`"→"` 等；`menu_path_unavailable` 时若快照里有对应顶层菜单栏项，回执给出具体 `element=<编号>`。
- `computer_click(element=Button)`：`nativeButtonTrigger:auto` 时先尝试同 pid 标准 Win32/WinForms Button 的唯一匹配 + `BM_CLICK`；成功只报 `effect:unverifiable`，明确未匹配回退 driver；`owner_disabled`/helper 超时不回退；10s latch 防重复。`nativeMenus:auto` 时，驱动结构化拒绝后再尝试顶层标准 HMENU 的精确路径 + `PostMessage(WM_COMMAND)`；成功只报 `effect:unverifiable`，`no_hmenu` 明确 MenuStrip/WPF/WinUI 不支持。

### 5.4 菜单 / 对话框 / 原生 Button

- `computer_menu` 调驱动 `invoke_menu`；驱动结构化拒绝（`refusal`）才可能走 `nativeMenus` 兜底；`unverifiable`/超时/`effect` 缺失可能已执行，不二次投递。
- 原生对话框由 `screen_observe` 的 `native-dialog` 后端建立；点击只支持 `computer_click(element)` 单次左键 `BM_CLICK`；双击/右键/modifier/hold_ms/count>1/from_zoom 一律拒绝。点击后先 observe 确认对话框是否关闭；不要自动选择 Yes/No。
- 原生 Button 触发要求 `nativeButtonTrigger:auto`、非 native-dialog、非 foreground/deliveryMode=foreground、无 modifier/hold_ms、单次左键、快照 role 为 `Button`/`按钮` 且有 label/screenOrigin；`owner_disabled`/超时不回退 driver；明确未匹配回退 driver。
- 模态期间 UIA provider 饥饿；完整操作指引见 [WINDOWS](WINDOWS.md) §6.1。

### 5.5 快照语义与 zoom

- 默认 `supersession: note`：同一快照可连续动作，只附一致性注记；`enforce`：已消费快照的第二次动作被拒绝；`off`：关闭注记/拒绝。所有动作应在投递前求值。
- 元素点击同样受 TTL 约束；过期直接 `[snapshot_expired]`。`markConsumed` 只记录最后一次动作；`markSuspect` 表示状态不确定，不阻断后续动作。
- `screen_zoom` 不再手算 `crop.scale`：驱动 0.23.2 会加约 20% padding 并可能缩放，正常 zoom 输出 `fromZoom=true/coordinateSpace=zoom-image-px`，点击/拖拽必须加 `from_zoom=true`；插件按 pid 记录最近 zoom（per-Agent `lastZoom`），要求与当前快照同 pid/window 且晚于当前观察。0.87 无 `zoom` 时插件本地裁剪整窗 PNG（无 padding/缩放，`noteZoom` 保存 `local/windowRect`，`mapLocalZoomPoint` 1:1 映射 `from_zoom` 坐标后再按普通坐标派发）。整窗回退图 `fromZoom=false`，坐标为 window-screenshot-px。请求区域宽 >500px 在插件侧直接失败，不调用驱动。0.52+ zoom 前若缺 capture，会先 `ensureCaptureContext`。
- 动作回执不携带 snapshot id，观察回执是唯一 id 来源；native/vision 全量观察在文本中回显当前 id，query 回执明确旧快照已清除。
- `nativeImage=auto/compact` 不做整窗 zoom：驱动 zoom 区域宽上限 500px，无法整窗缩放；超限时明确失败并提示改 ax/vision 或 screen_zoom。

### 5.6 实验性后台输入

- `backgroundInput`/`syntheticPointer`/`anchoredInput` 默认 off；只对快照没有可交互 UIA 元素的目标生效（`hasNoActionableUia`）。`syntheticPointer:promote` 只对 `message` 契约使用无 anchor 单点触控，pointer/touchWindow 仍走 `auto`。
- 命中后由 `lib/backgroundInput.js` 直接返回 driver 形状回执并走 `settleAction`，**不进入 `cuaDeliver`**：避免 L2/L3 重复投递。未命中返回 null，继续原 driver 路径。
- B0 鼠标 `PostMessage` 异步；plain key/text `SendMessageTimeout` 同步；B1 合成触控、B2 光标锚定（`cursor`=`BlockInput`，`cursor-clip`=`ClipCursor` 5×5）、B3 窗口锚定都返回 `unverifiable`（B0 文本可回读 `confirmed`）；B1 遮挡失败关闭；B2/B3 在 helper 内 finally 还原；helper 动作前有 300ms 光标静止预检（`desktop_busy`）。
- 拒绝/超时/未验证不自动换通道、不自动前台；回执提示先观察。投递标签与错误码见 [BACKGROUND-INPUT](BACKGROUND-INPUT.md)。


### 5.7 验证管线（computer_verify / computer_wait_for / expect_effect）

```text
verifyOnce(ctx, { pid?, window_id, expect, include_screenshot? }, cfg, runtime)
  -> parseExpect 校验（JSON/数组 1–8 条，AND）
  -> cuaDriverCapabilities()
       verifyStateTool !== false（0.52 及以前）：
         -> cuaCall('verify_state', withSession({pid, window_id, expect, include_screenshot?}))
         -> 驱动返回 predicates[{index,status,unknown_reason,observed_json}] + status/stable
       verifyStateTool === false（0.87+）：
         -> lib/verifyLocal.js verifyStateLocal：
              pid 已知且仅 element 谓词 → 直接 get_window_state 快路径（省一次 list_windows；失败回退）
              否则 list_windows({})（窗口存在/bounds 以窗口外框为准）
              -> 有元素谓词或 include_screenshot 时，用独立 session `${CUA_SESSION}-verify` 调 get_window_state
                 （stop/dispose 后首次使用先按需 start_session 重建验证会话；end_session 不触碰主会话）
                 （tree_format:"elements" 或 capture-only PNG；不替换主动作 session 的 element token）
              -> parseLocalPredicate 严格校验（空 selector/未知字段/越界 tolerance 等 → invalid_predicate；可选字段 null 视同缺省）
              -> evaluateLocalWindow / evaluateLocalElement：
                  不可信区域（Document/TextArea）不参与匹配：命中不可信元素，或窗口含不可信区域且无可信匹配 → unknown(untrusted_source)
                  可信元素无匹配 exists:true → unknown(observation_unavailable)
                  缺字段/不支持值（有效字段不足）→ unknown(unsupported_predicate)
                  enabled/value_equals 不符 → unsatisfied；窗口不存在 → unsatisfied
                  异常/观测失败 → unknown(observation_unavailable)
         -> 三态聚合：全 satisfied → satisfied/stable:true；任一 unsatisfied → unsatisfied；否则 unknown
  -> 统一回执映射 results[]/driver{ok,status,stable}/image（include_screenshot 走 attachments）
  -> 可选 visual_expect 本地 OCR/像素谓词（visualEnhance:auto；仅 visual_expect 时不调 verify_state）
  -> waitFor 按 timeoutMs/pollMs 循环 verifyOnce；超时返回最后一次状态且 ok:false
```

- 本地 verify 为单次只读采样（不模拟驱动 stable_samples/timeout_ms 等待），元素上限 2000；`unknown` 永不视为成功；`wait_for` 每轮间隔 `max(pollMs, 上次验证耗时)`，避免 0.87 串行队列积压。
- 角色匹配经 `lib/roles.js` 的 `roleKey` 统一规范（英文大小写不敏感 + 中文本地化别名），`roleDisplay` 用于回执 observed 的规范英文显示。
- 验证不消费/不替换主动作快照 token；include_screenshot 证据图仍经 `lib/attach.js` 保存。

## 6. 驱动兼容层与传输

### 6.1 cuaCall 流程

```text
ensureDriverInfo（--version/status，进程级缓存 + generation guard）
  -> mapRequest（get_window_state: tree_format:"elements" + session）
  -> transport.rawCall（唯一驱动 I/O；Windows 0.52+ 持久 MCP stdio，初始化失败/旧驱动回退固定 argv call）
  -> normalizeResponse / unwrapDriverPayload（window/elements/zoom/receipt → 内部规范）
  -> learnFromResponse / learnFromError（frameSpace、flatWindow、tree_format/clickHold 兼容）
```

- 0.52+ 默认 `tree_format:"markdown"`，不显式请求就没有 `elements`；兼容层总是带 `tree_format:"elements"`。
- 0.52+ 的 element_token/zoom 按 session 归属；`get_window_state` 注入 `CUA_SESSION`，否则动作端 `current_snapshots:[]` / `stale_element_token`。
- 0.52+ 的**像素** click/drag/scroll 与 `zoom` 需要截图上下文：快照无 capture 时先发 `get_window_state(include_accessibility_tree:false, include_screenshot:true)` 的 capture-only 读。它只截图、不 walk UIA，**保留 snapshot/token**；0.23.2 没有该参数，退回 `max_elements:1`（会替换 index map，`markTokensStale`）。native 观察的截图只用于模型展示，不算 click capture；`pointerCaptureReady` 只由显式 capture-only/旧预取/zoom 置 true。
- 非零退出 + JSON（如 `background_unavailable`）解析成 `DriverCallError.value`；动作类当回执值继续升级，观察类仍抛错走降级。
- 持久 MCP 与 sidecar 子进程/stdio 在空闲时 unref、启动握手或有请求在途时 ref：dsh 0.3.0-rc.3 起 headless 等宿主在回合结束后自然退出，不会被空闲持久进程挂住，同时等待驱动响应期间事件循环保持存活（EVIDENCE §63）。
- 观察侧取消自动 `check_permissions`（`cachedDriverAccess` 只读 30s 缓存；避免 0.87 daemon 上每次观察 1–14s 排队/重置，EVIDENCE §128）与密码 sidecar ready 预热（`ensurePasswordScanReady`，不提前扫描 hwnd；`passwordScan:off` 零 spawn；若当前窗口在 5s 密码扫描短缓存内则跳过预热；输入动作前后由 pipeline 清缓存）用于隐藏 Add-Type 冷启动；PTC 显式 windowId+新鲜快照时直接复用快照应用/窗口身份，不引入跨调用缓存（EVIDENCE §64/§99）。
- `cuaCall` 的异常处理：`session_ended`（非 start_session）→ 重新 `start_session` 自愈一次并重发；`get_window_state` 的 `tree_format` 不识别 → 学习后去掉字段重试一次；结构化值工具 → 把 `err.value` 归一化返回；其余学习错误后抛出。
- 完整能力矩阵与错误分类见 [DRIVER-SDK](DRIVER-SDK.md)。

### 6.2 MCP 持久 transport 与 CLI 回退

- Windows 0.52+ 默认：`spawn(CUA_BIN, ['mcp','--socket',sock], {stdio:['pipe','pipe','pipe'], windowsHide:true, shell:false})`；`initialize` → `notifications/initialized` → 并发 `tools/call`（id 配对）；per-call 超时 kill/reset；`structuredContent` 与 `content[type=image]` 归一化为 CLI 形态。
- 初始化失败/旧驱动（0.23.2 无 `mcp`）→ 自动回退固定 argv `cua-driver call <tool> <json>` 并记忆；`CUA_DRIVER_TRANSPORT=cli` 强制旧路径；`CUA_DRIVER_TRANSPORT=mcp` 强制 MCP；`CUA_DRIVER_SOCKET` 指定管道。
- 显式 stop/dispose（`computer_stop` 在 `end_session` 后、apply/dispose）结算 pending start、清 readiness timer、generation 保护、reject pending；stop 错误带 `stopped`，不触发 CLI 回退；真正的初始化失败/超时仍回退 CLI。`mode` getter 反映当前是 `mcp` 还是 `cli-fallback`。
- 版本/status 探测仍走一次性 CLI `runOnce`；MCP 会话标签按进程生成（`CUA_SESSION` 可覆盖），避免旧 lease `session_unavailable`。MCP 初始化/冷启动仍有一次进程启动成本（`ax_full` 首轮约 2.5s，后续约 0.7s）；CLI 回退路径每次调用 spawn。

### 6.3 会话与失败语义

- 驱动会话由 `lib/cua.js` 的 `CUA_SESSION` 统一；`start_session` 失败不阻塞插件加载（fire-and-forget），`computer_resume` 则以 `start_session` 成功为解锁条件（失败保持锁存）。
- 驱动/ daemon contract 不一致只警告并要求一起升级；不硬失败。
- 被 `engineRefusal`/`deliveryFailure` 识别的拒绝/未送达都走结构化回执；`unknown` 永不当作成功。

## 7. 快捷键 / XAML

- 组合键 → `hotkey`；无修饰键 → `press_key`。组合键一律自动前台并恢复原前台（即使 `deliveryMode:background`）：后台 synthetic 不更新 OS 修饰键状态，实测 `Ctrl+V` 只落 `v`；回执注明“组合键需前台注入”。
- 两类 XAML 失败：4s UIA 超时；`could not find a UIA AcceleratorKey`（命令在关闭菜单）。
- 默认 `xamlKeyFallback: off`：返回“点菜单栏项 → 点菜单项”的可执行指引。
- `auto`：白名单组合；快照中唯一菜单栏项 → 后台 token 点击 → 轮询同 pid 窗口 → 唯一菜单项点击；歧义/缺失即停；成功后清空快照；不处理另存为/覆盖对话框。
- 没有菜单栏的对话框（另存为/打开/属性）不再误报“没有编辑菜单”：
  - 未前台：先建议 `foreground:true` 重试一次；
  - 已前台：不再重复“用 foreground”，改为“点击输入框（element=编号）→ computer_type(element=编号, text=完整内容）”；
  - `xamlKeyFallback=auto` 且已前台时，对 ctrl+a/c/v/x/z 额外尝试一次 `press_key`（带 modifiers + window_id，前台）作为实验性回退；成功/未验证回执要求先观察输入框当前值。
- `xamlPressFallback: auto`（实验性，默认 off）：对 `ctrl+a` / `alt+f` 允许一次前台 `press_key`。两者都开时 `ctrl+a` 仍菜单优先，仅菜单栏/菜单项不可用或打开点击失败时 press；`xamlKeyFallback=off` 可强制 press 优先。`alt+f` 直接 press、成功后清快照；快照已显示弹出菜单时拒绝，避免关菜单。press 失败明确写“前台 press_key 也未能发送”，不再建议 `foreground=true`。不含 Alt+Tab。
- 顶层菜单栏点击的 `unverifiable` 用菜单专用注记（可能已开/未开，不要重复点同一项）；`verifyAfterAction=auto` 时同窗口复核报告“检测到弹出菜单项/未检测到”，不额外扫描独立 popup 窗口。
- 对话框里 hotkey 的失败是“UIA 加速器不存在”，与 `foreground_unavailable` 是两类问题；后者仍走 force 前台 L3。

## 8. Eval 生命周期

```text
cleanup -> setup -> dsh headless -> oracle -> cleanup
```

- `Open-TestNotepad`：
  - **preflight**：若已存在任何 Notepad 窗口（且不是本任务显式允许的第一个 HWND），直接 fail closed，**不启动**——避免把测试文档作为标签加进用户窗口；
  - 先 `Close-OrphanTestNotepads` 回收上次遗留的测试窗口；
  - 启动 seed；等待标题与标签集稳定；
  - 记录 pid、process start、tabs、expectedTabs、safeToClose；
  - 必须是新 HWND、精确标签集、全部未修改；否则 setup fail closed。
- `Close-TestNotepad`：
  - 按精确 HWND 查找（不看标题）；校验 pid/start time；
  - 重新枚举标签，必须等于 expectedTabs 且无 modified/unknown；cleanup 传 `-AllowDiscardTestOnlyModified` 时，允许丢弃“全部标签都在任务 allowedTabs 内”的测试修改（用户标签仍失败并留窗）；
  - 通过后先关闭测试模态对话框（`Get-ModalTestWindows`：直接 owned + 同 pid 顶层窗口的 owner 链/主窗 disabled+GetLastActivePopup 证明；标签已证明全是测试文件），否则主窗关闭会被忽略、`另存为` 残留；未证明归属的同 pid 窗口一律留窗；
  - 关闭优先 `UIA WindowPattern.Close`，WM_CLOSE 仅兜底：Win11 Notepad 对非提权客户端的 WM_CLOSE 会静默忽略；修改中的测试文档由 `Dismiss-TestSavePrompt` 点“不保存”；
  - 只有 safeToClose 才关闭；否则留窗并写 `_leftovers/<task>-<stamp>.json`。
- `Close-OrphanTestNotepads`：全局测试文件名白名单 + **至少一个唯一 seed**；只有全部标签都是测试文件才关闭，用户标签/未知后缀/通用名单独出现时留窗报告。`-ProtectHwnd` 保护当前 setup 已开的窗口；不再仅凭 `evalOwned` 关闭通用文件名窗口。空的无标题窗口仅在 eval 期间创建时才关。
- `Open-TestExplorer`/`Close-TestExplorer`、`Open-TestPaint`/`Close-TestPaint`：状态化 HWND/PID/start 生命周期；t03/wa2/t09 不再用 `Close-TaskWindows` 宽匹配或按 `mspaint` 进程名杀。Paint 已有用户进程时 fail closed，不杀。
- Win11 Notepad 会从 `TabState/*.bin` 恢复上次会话；**新 HWND 不等于干净窗口**。`evals/lib/tabstate.ps1 backup|restore`：eval 前把用户 TabState 全部 bin 备份到 `~/.dsh/s4-evals/_tabstate-backup/`，每个任务启动前删除上一个任务留下的 eval bin（`Clear-TestTabStateForLaunch`），跑完 restore。没有这层隔离，任务 N 的 seed/draft/workfile 会被任务 N+1 恢复，形成跨任务污染。
- `Close-TaskWindows` 只接受显式 patterns；无 patterns 不关闭任何窗口。
- cleanup JSON 带 `dirty`；留窗不会删 state 副本（leftover 文件在任务沙箱外）。`headless-run.mjs` 消费 `cleanup.dirty`：记录 `rec.dirty`，pass 改记为 `dirty`，汇总打印 `dirty=N`，退出码非 0——不再把“留窗/残留对话框”当干净通过。
- `headless-run.mjs` / `verify-oracles.mjs` 只在选中任务包含非 dirty 任务时调用 `tabstate.ps1 backup`，全部任务后 `restore`；全 dirty 组跳过并记录 `tabState.skipped=true`，用户 Notepad 不被触碰。备份失败（Notepad 正在运行）直接退出 2，restore 失败保留 backup 路径并退出非 0。
- **dirty 组（t11-t17）**：md 标记 `- **isolation: dirty**`；setup 用 `Open-TestAppWindow`/`Open-TestPaintDoc`/`Open-TestBrowserWindow` 记录测试 HWND/pid/start/title；cleanup 只关这些对象，证明不了就 `Save-LeftoverState` + dirty。setup ENV（应用缺失/网络/浏览器不能新开窗）在 headless 记 `verdict=env`，不计入 pass/fail；Office/PPT/XLSX oracle 只读 ZIP/XML，不启动 COM。

## 9. 会话日志与轨迹

### 9.1 宿主会话日志

- 权威日志：`~/.dsh/sessions/<projectKey>/<sessionId>/session.v4.jsonl.zstd`。
- 文件是**多 zstd frame 拼接**；逐 frame 解压后按行 JSON 解析。`zstdDecompressSync` 一次性解多 frame 的行为不可依赖。
- 关键事件：`tool/call`（`data.name` + `data.arguments`）、`tool/result`（`data.message.toolCallId` + `content`）、`assistant/message`（模型文本/工具调用块）、`step/start|end`、`request/header`（工具列表快照）。
- 隐藏工具没有嵌套 `tool/call`；从 `computer_do` 的 `arguments.tool` 归因。
- `--json` stdout 是截断视图（8KiB 字符串/32KiB 行，丢图片、丢 replacement）；完整复盘用 session 文件。
- 命令：`node evals/analyze-sessions.mjs`（支持 v4 多 frame + 隐藏工具归因）；手工解压：逐帧 `zstdDecompressSync` 后拼接。

### 9.2 CU 轨迹监控（trajectory）

- 开启：`trajectoryFile: <path>.jsonl` 或环境变量 `DSH_CU_TRAJECTORY_FILE`；默认关闭；`apply` 调 `trajectoryStart`。
- 写入端简化（避免把用户文档/长树写进日志）：
  - `type`/`set_value`/`clipboard`/`computer_task` 的文本只记 `len` + 12 位 SHA-1；
  - `get_window_state` 只记元素数/快照 id/是否有截图，不记整棵树；
  - `list_windows` 只记数量 + 前 8 个窗口的 pid/id/app/title/z（title 截断）；
  - 动作回执摘要只记 `effect/delivery/route/code/reason/ok/status` 与结构化 `escalation`（字符串截断 64），另记 `hasHint/hasSummary` 布尔，不落 `hint/summary` 原文；
  - 每个工具一个 id，驱动调用通过 `AsyncLocalStorage` 归属到父工具；策略决策写 `policy_decision`，PTC 写 `ptc_call`（`computer_cua` 外壳透明）。
- 事件：`session_start`、`tool_start`、`tool_end`、`driver`、`loop`、`session_end`、`policy_decision`、`ptc_call`。
- `computer_do` 外壳透明：只记录内层真实工具；`summary.tools` 不把 58 次调用显示成 115。
- `tool_end` 带 `unverified` / `observeStub` 标记；摘要增加 `unverified`、`observeStubs`、`toolAvgMs`、`deliveryModes`、`movesPerClick`。
- 自动 loop 标记：
  - `repeat_observe`：连续、同一 windowId/mode、且 `changedSinceLast !== true` 的观察≥3 次；动作后的复核观察不算 loop；
  - `repeat_action`：只统计真实执行的动作（排除 refusal/deliveryFailure/snapshotMismatch/suppressed），签名含 text hash、modifier 与投递模式；
  - `observe_burst`：连续≥3 次观察没有动作；
  - `relocate_ratio`：观察/动作≥2.5 且动作≥5；
  - `pointer_burst`：3s 内≥20 次 `move_cursor`。
- 分析：`node evals/analyze-trajectory.mjs <file>`（或 `npm run trajectory:analyze`）；输出观察/动作、stub、unverified、拖慢工具、每次点击移动数。
- eval 集成：`headless-run.mjs` 为每次 dsh 运行设置 `DSH_CU_TRAJECTORY_FILE=<task>-r<n>.trajectory.jsonl`，报告里记录 `trajectory` 路径。

## 10. 失败语义速查

完整错误码表见 [ERRORS](ERRORS.md)。

| 驱动回执 | `ok` | 快照 | 模型应做什么 |
|---|---|---|---|
| `effect:confirmed` | true | consumed | 继续 |
| `effect:unverifiable` | true | consumed + suspect | 先 observe 确认 |
| `suspected_noop` | false | suspect（不 consume） | 先 observe |
| `background_unavailable` | false | 不 consume | foreground=true 重试 |
| `foreground_unavailable` | false | 不 consume | 先让目标前台/换控件 |
| 硬 `delivery_failed`（顶层信号） | false | suspect | 先 observe，必要时 foreground |
| `effect:unverifiable` + `escalation.reason:"delivery_failed"`/`target:"foreground"` | true | consumed + suspect | 已发送但未确认；先 observe，勿重复 |
| `refusal` / `error` | false | 不 consume | 按拒绝原因处理 |
| `snapshot_missing` | false | 无 | 全量 observe（query 只读且会清除旧快照） |
| `snapshot_mismatch` | false | 不清空 | 用最新 observe 的 id；每个 Agent 快照单例 |
| `snapshot_expired` | false | cleared | 重新 observe |

## 11. 当前验证基线与复现

| 检查 | 当前结果（2027-01-01 工作树） | 命令/证据 |
|---|---|---|
| 离线测试 | 45 套 / 1589 项（2027-01-01 工作树；历史 1568/44、1537/42、1507/42、1440/41） | `npm test; echo $?`；[EVIDENCE §135](EVIDENCE.md) |
| 语法/文档/任务一致性 | `npm run check` 通过（语法 130/130、docs:check 16、tasks 907） | `npm run check` |
| 打包面 | 137 文件（无 `tests/`/`evals/`） | `npm pack --dry-run --json`；[store-evidence](store-evidence.md) |
| 真驱动运行时 | 18/18（MCP 与 `CUA_DRIVER_TRANSPORT=cli` 各 18/18） | `node verify-runtime.mjs`；[EVIDENCE §56/§57](EVIDENCE.md) |
| 安全运行时探针 | 13/13 | `node evals/probe-safety-runtime.mjs`；[EVIDENCE §57](EVIDENCE.md) |
| 真桌面动作闭环 | 33/33（3 轮） | `node tests/live-action.e2e.mjs 3`；[EVIDENCE §57](EVIDENCE.md) |
| 官方 CUA 对比（[官方来源与引用](CU-COMPARE.md#11-官方-computer-use定义与引用)） | 2026-12-17 dsh 0.3.0-rc.3 复跑插件 L1 17/17、官方 15/17（WPF `background_click` 已知限制 + `show_activate` 环境），L2 双臂 9/9；总 wall 701.4s→295.9s、总 token 1,999,793→684,179（EVIDENCE §66）；历史 rc.2 见 EVIDENCE §53/§59 | `evals/probe-cu-compare.mjs` / `probe-cu-compare-model.mjs` |
| 当前验证矩阵 | [VERIFICATION](../VERIFICATION.md) | 逐项证据与未验证项 |

> 说明：`evals/` 与 `tests/` 不进入 npm 发布包；上面命令中的路径是仓库工作树路径。历史逐轮步数/探针输出见 [EVIDENCE](EVIDENCE.md)；版本记录见 [CHANGELOG](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/CHANGELOG.md)。
