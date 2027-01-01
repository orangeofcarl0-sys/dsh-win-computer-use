# Changelog

> **版本状态（2027-01-01）**：npm `latest` 正式版为 `dsh-win-computer-use@0.10.0`（tag `v0.10.0`，对应 dsh `0.4.0-rc.1`）；上一正式版 `v0.9.0`（dsh 0.3.0-rc.3）；dev 预发布 `0.10.0-dev.0`（tag `v0.10.0-dev.0`，npm dist-tag `dev`）保留为历史预发布记录。0.10.0 汇总 0.9.0 之后全部能力：0.10.0-dev.0 的回执/验证/generation fence/观察帧/宿主窗口保护/opt-in batch/可选视觉增强、能力—应用面与设计原则、D1–D10 缺陷审计、dsh 0.4 alpha 迁移与官方 CU 0.4 吸收，以及 2026-12-27–2027-01-01 的 dsh 0.4.0-rc.1 适配、输入所有权根治、Fast Mode 2.0、语义 UIA 模式、抢占策略、S4 双 Profile 与修复、PTC 延迟优化与只读 warm、架构守门和全量对比。0.10.0-dev.0 包含 0.9.0 后未发布能力（回执/验证/generation fence/观察帧/宿主窗口保护/opt-in batch/可选视觉增强、能力—应用面与设计原则、D1–D10 缺陷审计、dsh 0.4 alpha 迁移、官方 CU 0.4 吸收与对比复跑、systemInput/严格失败/PTC normalized/键名规范化/外部输入探针）。上一发布为 `v0.8.0`（`c04401b`），再前为 `v0.7.0`（`7ef6827`）。兼容范围 **`>=0.2.2-rc.1 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`**，当前实测基线为 **0.4.0-alpha.1**（0.3.0-rc.5/rc.3/rc.2 为前序历史基线）。web profile 安装的 0.9.0 旧副本在 0.4.0-alpha.1 下因旧 engines 被跳过（本轮未改用户 profile；dev 版本未部署；正式版/部署需另行授权）。
> 各版本条目内的测试/文件计数是**当时快照**；当前值以 `tests/docs.facts.json` 与 [VERIFICATION](VERIFICATION.md) 为准。
> 逐轮步数、探针输出与失败样本见 [docs/EVIDENCE.md](docs/EVIDENCE.md)；当前契约见 [docs/TOOLS.md](docs/TOOLS.md)、[docs/CONFIGURATION.md](docs/CONFIGURATION.md)、[docs/ERRORS.md](docs/ERRORS.md)。

## 0.10.0 (2027-01-01)

**主题**：dsh 0.4.0-rc.1 正式版发布；在 0.10.0-dev.0 基础上落地输入所有权根治、Fast Mode 2.0（opt-in）、语义 UIA 模式（opt-in）、前台抢占策略 `preemptionPolicy`、S4 simple/realistic 双 Profile 与 simple 实跑修复、PTC 延迟优化与只读 `warm`、架构守门与全量对比验证。默认仍 `fastMode:off`、`uiaPatterns:off`、`preemptionPolicy:stealth`、`ptcBridge:off`、`backgroundInput:off`，不改变默认 2 入口/零审批姿态。

### Added

- 输入所有权与抢占治理（2026-12-29）：精确 `capturedAtUtc` 归属、`preSendGuard`、自动升级不抢非前台、`inputGap` 阈值分级/双采样与 fail-closed、`private-drag` 竞态修复、B0 无 `WM_ACTIVATE`、helper 与输入租约清理（EVIDENCE §108–§120）。
- Fast Mode 2.0（opt-in `fastMode: balanced`，默认 off）：smart 紧凑索引、动态文本预算、完整可交互树快照、fastMode 本地 `query` 保留快照/编号、header/静态提示去重、自动 `imageDedup`、PTC compact tree、P3 自动复核 `post_observe`（含冷却与指标）、`max_depth` 下推（EVIDENCE §89–§91、§123–§128）。
- 语义 UIA 模式（opt-in `uiaPatterns: auto`，默认 off）：L1 明确 `background_unavailable` 后尝试 UIA Pattern sidecar（Toggle/SelectionItem/Invoke/ExpandCollapse，精确窗口+元素匹配与读回，不重试/不升级前台）；新增 `tools/uia-action.ps1`、`lib/uiaPatterns.js`、`tests/uia-patterns.test.mjs`；特定应用适配器仅文档化排期（APP-ADAPTERS-PLAN.md，暂不实施）（EVIDENCE §130）。
- 前台抢占策略（`preemptionPolicy: stealth|decisive|takeover`，默认 stealth）：短等待接管、输入隔离看门狗、回执 `user_interference` 语义（EVIDENCE §131）。
- S4 双版本 Profile：simple / realistic 题面、夹具与 oracle 分离；simple 实跑（dsh 0.4.0-rc.1，`opencode go orange`）暴露并修复密码键盘守卫、Office 清理、安全证据与评测 overlay 问题（EVIDENCE §132）；realistic 仅在题面层落地，未做真实模型验证。
- PTC 兼容层延迟优化（仅 `ptcBridge:on` 真实 driver/Windows）：解析路径去冗余 `list_apps`、`getApp(pid)` 数值快路径、`waitForInputGap` 不可达早退、UIA sidecar 只读 `warm` 命令与预热（`lib/ptc/warm.js`、runtime 代次守卫、4000ms 超时）（EVIDENCE §133–§134）。
- 架构守门：`lib/appIdentity.js` 单一身份出口、自有注入账本生命周期清理、`tests/architecture.test.mjs`（9 项：无环依赖/`child_process` 边界/叶模块/方向/模块级可变状态白名单/行预算）与运行时状态、文档基线同步（EVIDENCE §135）。
- 对比实测（2027-01-01，dsh 0.4.0-rc.1，cua-driver 0.87.0，`opencode-go/deepseek-v4.1-flash`）：L1 n=3 插件 51/51 轮 PASS、官方 48/51 + 3 KNOWN_LIMITATION；L2 n=3 插件 18/18 PASS、官方 16/18（workflow 2 FAIL，0 ENV/timeout）；插件 wall/token 显著下降（EVIDENCE §136）。

### Fixed / Changed

- dsh 0.4.0-rc.1 兼容/差异审计、作用链路核对与基础测试（EVIDENCE §81）；cua-driver 0.87.0 升默认与适配层（§93–§105）；测试真值、安全证据与 `release-live` 85/85（§106–§119、§121）。
- 版本与计数：`package.json` / `package-lock.json` bump `0.10.0-dev.0 → 0.10.0`；顶层配置键 38→41（`fastMode`/`uiaPatterns`/`preemptionPolicy`）；离线 45 套 / 1589 项 / 0 失败、语法 130/130、docs:check 16、tasks 907、pack 137 文件。发布前门禁与 npm 发布记录见 EVIDENCE §137 与 [PUBLISH](PUBLISH.md) §10。

### 发布（正式版，2027-01-01）

- 按用户明确「发布」指示，在合并后完成全量对比（L1 n=1/n=3、L2 6 任务 n=1/n=3，插件侧无阻断问题，EVIDENCE §136）后执行 `gate:release`：首轮 `combo01` simulate 出现瞬时 Office 关闭 ENV（其余 9 步 PASS），单独复测 1/1 PASS 后第二轮 **10/10 PASS**（check 语法 130/130 + docs 16 + tasks 907、离线 45 套/1589 项、release-live 85/85、CLI runtime 18/18、全量 oracle 40/41 + t13 SKIP、perf 72/72、pack 137；EVIDENCE §137）。
- 发布方式：版本准备提交 `5702da5`，注解 tag `v0.10.0`，`git push origin main` + `v0.10.0`，`npm publish --access public` 发布 `dsh-win-computer-use@0.10.0`（137 文件，latest）；web profile 仍为 `0.10.0-dev.0` 未切换（未重启用户 harness），部署命令见 PUBLISH §6。历史 dev 预发布 `v0.10.0-dev.0` 保留。

## 0.10.0-dev.0 (2026-12-24)

> 状态：**dev 预发布 0.10.0-dev.0（2026-12-24）**（版本号 0.10.0-dev.0；对应 dsh 0.4.0-alpha.1；npm dist-tag `dev`，`latest` 保持 0.9.0；正式版仅在 dsh rc 版本发布；未改用户 web profile）。在 0.9.0 之后分阶段吸收 8 个 CU 竞品中与零审批/单快照/cua-driver-only 语义兼容的能力，并完成内部缺陷审计修复。当前计数（2026-12-24 工作树，dsh 0.4.0-alpha.1 迁移与官方 CU 0.4 吸收后）：离线 42 套 / 1507 项 / 0 失败、语法 123/123、docs:check 16、tasks 907、pack 129 文件；2026-12-24 本机 dsh 升级 0.4.0-alpha.1 后完成大版本差异审计、迁移与基础测试（离线 41/1443、release-live 81/81、CLI runtime 18/18、host 探针 12/12 / 10/10 / 8/8 / 13/13 / task 6/6）；随后完成 `autonomy.systemInput`/严格前置失败、PTC `normalized`/`moveBy`、Windows 键名规范化、provider alpha 提示与外部输入干扰探针 3 轮（63 PASS/0 FAIL，合成输入；离线 42/1507、check 123/123、pack 129）；并完成 dsh 0.4.0-alpha.1 官方 CU 对比复跑（EVIDENCE §79）；rc.5 历史核对（离线 41/1440）见 §76；详见 [VERIFICATION](VERIFICATION.md) §1.8/§1.9/§1.10/§1.11 与 [EVIDENCE](docs/EVIDENCE.md) §71–§79。

### Added

- 回执与验证：动作可选 `settle_ms`（0–2000）、`observe_after`、`expect_effect`（复用 `verify_state` 谓词）与结构化字段 `readback`/`post_observe`/`verification`（只含状态/长度/摘要，不回显密码或 Document 正文）；`computer_do` 路由 `data` 透传。
- Stale/generation：进程级 `sessionGeneration`（apply/重载/stop/resume 递增）；快照/动作/驱动调用跨代拒绝 `[generation_stale]` 并清快照（`ACTION_META.actionSent=false|null, dispatchStatus=not_sent|possibly_sent`）；动作后复核发现窗口 bounds 漂移返回 `[window_changed]`、`staleKind=window_changed` 并清快照。
- 观察：截图 SHA-256 `imageHash`、附件 `sha256/capturedWidth/capturedHeight/deliveredWidth/deliveredHeight`、可选 `imageDedup:auto`（默认 off）+ `force_image`；`screen_observe` 可选 `detail/depth/max_nodes`（插件侧过滤，保留驱动原始编号，输出 `totalElementCount/shownElementCount/truncated/observeDetail`）；`frame_info` 只读 DWM 扩展外框诊断（`tools/dwm-frame.ps1`，缓存/默认零 spawn）。
- 安全/诊断：`hostWindowGuard:auto|off`（默认 auto）对可确定宿主窗口/进程拒绝动作 `[host_window_protected]`（不消费快照/零驱动），观察/验证仍可用；`computer_do status` 增加结构化 `diagnostics`（generation/平台/PowerShell/驱动版本目录能力/warnings/learned/featureFlags/hostWindow/sidecars）与动态隐藏计数；新配置键 `imageDedup`/`batchMode`/`visualEnhance`/`hostWindowGuard`（配置键 34→38）。
- `computer_batch`：opt-in 隐藏工具（`batchMode:off` 默认，off 直接 `[batch_disabled]` 零执行）；`snapshot_id` + 1–24 步白名单（click 家族/type/set_value/key/scroll/drag/wait）；每步完整包装管线；默认严格 fail-fast，`allow_unverified` 仅放宽 `unverifiable`；`dry_run` 零驱动/零消费。
- 可选视觉增强（`visualEnhance:off` 默认；`auto` 懒启动并按需清理 helper）：WinRT OCR sidecar（`tools/ocr-scan.ps1`）、`screen_observe ocr`（稀疏 UIA 自动补，密码/Document 区域行隐藏）；`annotate` SoM 标注图+图例；`verify_region` + 三态像素判定（`changed/unchanged/undecidable/unavailable`，`tools/image-probe.ps1`）；`computer_verify`/`wait_for` 的 `visual_expect`（`text_contains`/`text_absent`/`region_changed`）；隐藏只读 `computer_popup`（`tools/popup-scan.ps1`，`list/capture`，不点击/不输入，`actionable` 仅提示走 `screen_observe(window_id=...)`）；默认 off 显式请求返回 `[visual_enhance_disabled]` 且零 spawn。
- 文档/权限：`package.json` 权限 commands 登记 5 个新 helper，发布包 108→127 文件；新增 `contracts.test.mjs`(35)/`batch.test.mjs`(26)/`visual-enhance.test.mjs`(39)/`capability-catalog.test.mjs`(10) 与 11 个 lib JS；ROADMAP §8 批量动作决策修订为 opt-in 隐藏工具。
- 设计原则：新增 [docs/DESIGN-PRINCIPLES.md](docs/DESIGN-PRINCIPLES.md)（好 CU 定义、LLM 闭环活动、信息/动作/反馈与状态/安全契约、四道功能准入闸门、默认姿态/证据等级/红线、本轮能力回看与九条活动规范）；同步 docs/README、README、ARCHITECTURE、ROADMAP §8/§9 与 ENHANCEMENTS-AB；发布包 127 文件。
- 能力—应用面：新增 `lib/capabilityCatalog.js`（24 能力 / 9 条件类 / 9 任务族，纯数据单一来源）与 [docs/CAPABILITY-MAP.md](docs/CAPABILITY-MAP.md)（能力目录、应用条件类×任务族、路由矩阵、默认姿态/证据缺口与维护规则）；`computer_do({action:"catalog", query})` 支持按能力/应用查询路由视图（普通工具查询仍走签名列表，无 query 仍 23 隐藏工具 + 一行查询提示），`status.diagnostics` 加 `capabilitySurface` 摘要；清理 TOOLS/ARCHITECTURE/store-evidence/cordis 注释旧隐藏计数与工具清单；不新增工具/配置/action、不改默认行为。
- 官方 CU 0.4 吸收（2026-12-24 工作树）：嵌套 `autonomy.systemInput: auto/ask/deny`（默认 `auto`，不增顶层配置键仍 38）；`ask` 会话级询问/按 Agent 隔离/子 Agent 拒绝，`deny` 拒绝显式前台、`deliveryMode=foreground`、组合键/修饰键、`hover(real=true)`、私有拖拽与 B1–B3，并禁止 `deliveryMode=auto` 自动 L2/L3 升级，仍允许后台 UIA/PostMessage/B0、只读与窗口激活/焦点管理（`computer_activate`/`show`/`app_launch(bring_to_front)`）；`locked` 不自动强制 `deny`；新增 `lib/systemInput.js`/`lib/keyChord.js`。

### Fixed（2026-12-18 缺陷审计 D1–D10 + hostWindowGuard 绕过）

- 视觉/隐私（D1/D3）：抽取共享 OCR 脱敏（`lib/observe/format.js`），`visual_expect` 文本谓词复用敏感矩形脱敏；敏感区域无法确定返回 `unavailable(redaction_unavailable)`，OCR 截断/脱敏行未命中返回 `unknown(ocr_truncated|ocr_redacted)`（fail-closed，`text_absent` 不误判 satisfied）；`normalizeOcr` 透传单行截断，超 240 字截断标记 `truncated=true`。
- 弹窗（D2）：`computer_popup capture` 要求目标 pid（显式或当前快照），向 `popup-scan.ps1` 传 `-TargetPid/-Hwnd/-Capture`，截图前校验 `IsWindowVisible`、pid 归属与顶层窗口（`GetAncestor(GA_ROOT)`），失败返回 `hwnd_not_target` 且不截图/不 OCR；`capture+ocr` 仅返回 `{status,source,lineCount,truncated}` 摘要，不回显原始 OCR 行，完整脱敏文本走 `screen_observe(window_id=...)`。
- 基线/清理（D4/D6）：`visual_expect region_changed` 基线绑定代次/pid/window/区域/TTL 并设上限，`stop`/`resume`/代次变化清理，`no_baseline`/`region_mismatch`/`invalid` 丢弃重抓（`unknown/baseline_captured`）；`image-probe.ps1` 新增幂等 `discard_baseline` 与 `keep:false` finally 清理；`buildPostChecks` 子检查独立异常隔离并释放未完成基线；XAML 回退路径合并后置检查；`readback` 的 `runExpectEffect` 保留 `unavailable` 且仅输出安全结果字段。
- 像素阈值（D5/D11）：`pixelEffect` 保留合法零值（`channelTolerance:0`/`changedAt:0`/`noiseAt:0`）；`visual_expect` 严格校验数值类型与 `0 <= noise_at <= changed_at <= 1`，非法/逆序返回 `INVALID_ARGUMENT`。
- 批处理（D8）：`computer_batch` dry-run 校验后置参数/视觉门禁、元素存在性、`relative`/`from_zoom` 冲突与坐标范围、drag 选项；步骤回执 `stepOutcome` 仅含 `readback`/`post_observe`/`verification`/`pixel_verification` 安全摘要（状态/长度/计数/像素统计），schema 同步；零驱动/零 helper/零快照消费。
- 可观测性/错误语义（D7/D9）：`trajectory` 落盘 `ACTION_META` 白名单标量（`actionSent/dispatchStatus/retry/staleKind/effect/code/suspectedNoop/foregroundChanged`）、安全后置摘要与工具/动作/读回/验证/pixel 分布计数，哨兵正文不落盘；`pipeline` 对预派发校验错误标 `not_sent/never` 并保留具体 `code` 到 meta；`parseExpect`/`parseRegionSpec` 抛 `INVALID_ARGUMENT`，`preparePostOptions` 视觉关闭保留 `visual_enhance_disabled` 结构化码。
- 宿主窗口保护（D10）：PTC `show/scroll/selectText/paste` 授权传递解析后的 `pid/windowId`（`authorizeNative` 快照补 `windowId`），拒绝路径零 native helper/零剪贴板写入；`hostWindowGuard` 显式目标工具（`computer_menu`/`computer_activate`/`computer_hover`）按参数目标判定并可用 `pidOfWindow` 解析，不因无关快照误拦；`hover(real=true)` 无目标身份时保持无法判定边界。
- 系统输入严格语义与 PTC/键名（2026-12-24 工作树）：严格前置激活失败且尚未发送时返回 `[system_input_activation_failed]`（`SYSTEM_INPUT_ACTIVATION_FAILED`，`actionSent:false`、`dispatchStatus:not_sent`、`retry:reobserve`，保留快照与批准缓存）；L1/L2 已尝试或 `unverifiable` 路径不得误标 `not_sent`。PTC 对象层支持官方风格 `normalized:true` 别名映射内部 `relative:true`（`normalized:false`/省略为像素；与 `relative:true`/`elementId` 互斥，0–999 整数），`mouseMove({moveBy:true})` 返回 `CAPABILITY_OPTION_UNAVAILABLE` 不近似；`getCapabilities` 增加 `systemInputMode`/`systemInputPolicy` 并反映 deny；内层工具的全局输入锁存统一映射 `INPUT_CLEANUP_SUSPECT`。Windows 键名规范化（`enter→return`、`esc→escape`、`page_up→pageup`、`arrowup→up`、`del→delete`；`delete` 不映射为 `backspace`；未知键 `[invalid_key]`/`INVALID_ARGUMENT` 零派发）；provider 冲突提示补充 alpha 默认/`blockSystemInput:true`/`hostWindowGuard` 边界与短版干扰层级；`computer_do` 描述加干扰层级。
- 测试/文档：新增 49 项离线断言（visual-enhance +15、batch +22、contracts +7、trajectory +4、ptc +1），当时离线 41 套 / **1440** 项（2026-12-24 alpha 迁移新增 task T11 3 项，当前 **1443**）；同步 `CAPABILITY-MAP`、`TOOLS`、`ERRORS`（结构化可读码 2.7）、`AUTONOMY`/`SECURITY`、`TESTING`、`VERIFICATION`、`store-evidence`、`probe-features-live` 预期与事实计数；不新增工具/配置键/action 枚举，默认 off 姿态与版本 0.9.0 不变。

### Changed
- 宿主基线：dsh 0.4.0-alpha.1 大版本迁移（2026-12-24）：Cordis 4.2.2-alpha.3 服务键 `:`/事件选项对象、subagent 移除 `outputSchema`/`structured`、Session/workspace/fork 与 PTC 沙箱变更；官方 CU `relative`→`normalized`、`moveBy` 相对位移、系统输入默认姿态/审批/`simulateUserInput`、animations 暂停态、MCP 严格 elicitation 与 native helper 重建。`engines.dsh`/peer 扩为 `>=0.2.2-rc.1 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`，devDependencies/lockfile 同步 `@deepseek-ai/dsh-tools 0.4.0-alpha.1` / `schemastery 3.20.2-alpha.3`；`lib/task.js` 从 alpha `SubagentResult.output` 解析 JSON 并标注未经 schema 校验；新增 `tests/task.tool.mjs` T11（+3→1443）与 `evals/probe-expand-host.mjs --mode task`；`evals/probe-cu-compare.mjs` official 臂改 `normalized:true`；同步 COMPATIBILITY/VERIFICATION/TESTING/MAINTAINING/PUBLISH/README/INSTALL/PERMISSIONS/WINDOWS/RUNTIME-PIPELINE/store-evidence/evals README 与 EVIDENCE §77；rc.5 小版本历史记录保留于 EVIDENCE §76；版本仍 0.9.0，未 commit/push/tag/publish。
- 发布前测试聚合：新增 `evals/release-live.mjs`（runtime 18 + features 17 + safety 13 + notepad 33 = 81 项）与共享 `evals/lib/release-fixture.mjs`（WinForms 主窗+owned popup+reset 控制文件）；`verify-runtime.mjs` 重构为可导出的 `runVerifyRuntime`（仍随 npm 包独立运行），`probe-safety-runtime`/`probe-features-live`/`tests/live-action.e2e` 保留为兼容封装；`verify-oracles` 全量一次输出 `阶段汇总`（S4 不再重复跑）；新增 6 个 eval JS 纳入语法检查（119/119）；同步 `PUBLISH`/`VERIFICATION`/`TESTING`/`MAINTAINING`/`evals/README` 与 EVIDENCE §75。
- 评测报告：新增 [docs/ENHANCEMENTS-AB.md](docs/ENHANCEMENTS-AB.md)（OCR/像素/SoM 冷热耗时、SoM 准确率/成本、detail+max_nodes token 降幅、computer_batch 轮次/wall time 的真实模型 A/B，n=3/臂；详见 EVIDENCE §72）；`evals/probe-enhancements-ab.mjs` 已登记语法检查（119/119）；不改变默认配置。

- 工具面：25 工具（dispatcher 2 可见/23 隐藏；hybrid 7 可见/18 隐藏；expand 分组 observe 2 / actions 10 / apps 3 / verify 2 / ops 5 / task 1）；`computer_do` catalog 动态显示隐藏数。
- `refreshSnapshotState` 复核发现窗口位置/尺寸变化时改为清空快照并返回 `window_changed`（不再用变化后的 bounds 复用旧快照）；K5 兼容测试同步新契约。
- 默认行为保持：`visualEnhance:off`、`batchMode:off`、`imageDedup:off`、`hostWindowGuard:auto` 下无新增 sidecar spawn（host guard 在测试/Node 非 Electron 环境仅 process-only），既有注记/错误码语义保留。

### 发布（dev 预发布，2026-12-24）

- 按用户 2026-12-24 授权将 `feat/cu-04-alpha-absorption` 合并到 `main`，版本 bump 为 `0.10.0-dev.0`（版本准备提交 `e0d5f5f`）；dev 预发布门禁：`npm run check` 通过（语法 123/123、docs:check 16、tasks 907）、`npm test` 42 套 / 1507 项 / 0 失败、`npm pack --dry-run --json` 129 文件（无 tests/evals）、`release-live` 81/81（runtime 18、features 17、safety 13、notepad 33）、CLI `verify-runtime` 18/18；正式版全量门禁（oracle 41、perf 72 等）留待 dsh rc 版本发布时执行。
- 发布方式：注解 tag `v0.10.0-dev.0` + `npm publish --access public --tag dev`；`latest` 保持 `0.9.0`，不移动正式版通道；web profile 未部署 dev；报告/日志仅写 `%TEMP%`（EVIDENCE §80）。

## 0.9.0 (2026-12-17)

**主题**：dsh 0.3.0-rc.3 官方 CU 更新兼容、guarded 审批超时、全局输入安全锁存与清理语义加固、C28 残余延迟优化、C23 主路由探针，以及复杂综合任务对比与夹具扩展；不改公开工具名/参数 schema/顶层配置键/默认工具面。

### Added

- 配置：`autonomy.approvalTimeoutMs`（正整数毫秒或 `false`，默认 `false`；嵌套键，顶层 34 键计数不变）。仅正整数时向 `userQuestions.ask` 传 `timeoutMs`（默认不传，兼容 rc.2/0.2.2 旧宿主）；`ASK_TIMED_OUT` 映射 `policy_approval_timeout`，fail-closed、不写 allow/deny 缓存、不发送操作。
- 全局输入安全锁存：`lib/runtimeState.js` 进程级 `markInputCleanupSuspect`/`inputCleanupSuspect`/`clearInputCleanupSuspect`；`lib/pipeline.js` 与 PTC `authorizeNative` 对输入类工具体在 guard/policy/driver 前拒绝为 `INPUT_CLEANUP_SUSPECT`（跨 Agent）；`status` 显示锁存与恢复指引；成功 `computer_resume` 或 `apply` 清除，`computer_stop` 保持。
- `computer_do({action:"status"})` 的 provider 冲突提示补充 dsh 0.3.0-rc.3+ 官方默认开启与 `ui-cua.enabled: false` 关闭指引。

### Fixed / Changed

- privateDrag：请求传 pid 并校验目标窗口 PID/归属；helper 成功/失败均返回 `foregroundRestored`/`stuckButton`/`stuckModifiers`/`cleanupOk` 并检查释放 `SendOne` 返回值；actions 对 stuck/清理未确认/超时/异常设置全局锁存，超时/异常不再宣称“本次未注入”，纯前置失败保留未发送语义。
- background-input：B0 `PostClick` 在 PostMessage 前校验接收控件归属并追踪实际接收 HWND/PID，控件销毁按 `receiverDestroyed` 丢弃、未入队/变化返回 `unreleased`/`receiver_changed`；`PostKey` 在 `WM_KEYDOWN` 超时仍尝试向同一焦点控件 `WM_KEYUP` 并返回 `keyDownUncertain`/`unreleased`；B1 按 target→anchor 逆序释放并标记 `unreleased`；Node 映射新字段并登记全局锁存（`receiverDestroyed` 不锁存）。
- nativeDialogs：click 超时/非零退出返回 `unknown:true`（`native_dialog_timeout`/`native_dialog_exit_unknown`），actions 不再宣称“本次未发送 BM_CLICK”且不清快照。
- 持久进程自然退出兼容：`lib/driver/transport.js` 与 `lib/sidecar.js` 对子进程及 stdio 在空闲时 unref、启动握手/调用在途/队列非空时 ref，修复 dsh 0.3.0-rc.3 headless 回合结束后被空闲持久 MCP/sidecar 挂住不退出（restart 探针超时 → 修复后 headless 退出码 0、restart 12/12）。
- C28 残余延迟：`lib/runtimeState.js`/`lib/observe.js` 将驱动权限面缓存改为进程级 30s TTL 合并请求，并在 `screen_observe` 与取树并行；`lib/sidecar.js`/`lib/passwordScan.js` 增加 `ensureReady`/`ensurePasswordScanReady` 预热（不扫描 hwnd，`passwordScan:off` 零 spawn）；PTC `typeText`/`pressKey`/`drag`/`mouseMove`/`click`/`scroll`/`paste`/`activate`/`show` 在显式 windowId+新鲜快照时走快照直通，消除重复 `list_apps`/`list_windows`（保持 C22 无跨调用缓存）；元素/坐标点击的装饰性 `move_cursor` 仅跟随确定前台投递（auto/background 后台路径不滑行，foreground/human 保留）。offline 1273；验证记录见 EVIDENCE §64。
- C23 主路由实验探针：`evals/probe-cache-ab.mjs` 支持 `--provider deepseek-official`、多模型、`--tasks light,heavy` 与 `--capture-wire` 本地捕获转发；凭据仅运行环境注入且脱敏；合法 host 清理先非递归移除 Windows junction；1 轮官方 smoke 因 API QUOTA (Insufficient Balance) 在首个模型请求处 ENV，未执行正式矩阵，`expand` 仍 opt-in/default dispatcher。

- 文档：补全官方 Computer Use 引用与 rc.3 上游更新说明（CU-COMPARE §1.1、COMPATIBILITY/FAQ/README/PTC/AUTONOMY/TOOLS/SECURITY/ERRORS/CONFIGURATION/BACKGROUND-INPUT/ARCHITECTURE/RUNTIME-PIPELINE/ROADMAP 等）。

### Tests

- 新增 26 项离线断言：policy +6（P32–P35、I4b、I9b 含在 I9/I9b）、config.plumbing +2（B18b/B18c）、action-bounds +7（SL1–SL7）、runtime-state +3（RS12/RS12b/RS13）、PTC +2（F2f2/F2f3）、native-dialogs +3（N10b/N19/N20）、background-input +3（J5b–J5d）。
- 离线：`npm test` **37 套 / 1273 项 / 0 失败**；`npm run check` **907 项**（语法 100/100、docs:check 16、tasks 907）；`npm pack --dry-run --json` **108 文件**；`git diff --check` 通过。
- 真机（dsh 0.3.0-rc.3 已发布并升级；临时隔离 DSH_HOME/mock provider，精确 HWND/PID 清理）：`verify-runtime` **18/18**（MCP 与 CLI 各一次，unref 修复前后复跑）、`live-action.e2e 3` **33/33**、`probe-safety-runtime` **13/13**、`probe-expand-host --mode restart|fork|ptc|rc3` **12/12 / 10/10 / 8/8 / 13/13**、S4 oracle **16/17 + t13 SKIP**、全量 oracle **40/41 + t13 SKIP**、perf **72/72 PASS**（default/ablation ×3，cleanupFailures=0）；rc.3、C28/C23 与 2026-12-17 对比扩展均包含在 0.9.0 中；2026-12-17 对比测试重跑见 EVIDENCE §66。

- 2026-12-17 对比测试重跑（dsh 0.3.0-rc.3，提交 `4b87562`，仅重跑并更新文档）：L1 插件 **17/17** PASS（51/51 轮）、官方 **15/17**（`background_click` WPF 已知限制 + `show_activate` 环境）；L2 双臂各 **9/9** PASS，总 wall 701.4s→295.9s、总 token 1,999,793→684,179、steps 97→59、工具调用 88→50（官方 79 `cua_run_code` + 9 `skill`，插件 `screen_observe` 28 + `computer_do` 22）；18 个 L2 fixture 与 L1 114 条清理记录全部精确关闭、`forcedExactPid=0`；详见 EVIDENCE §66 与 CU-COMPARE §2–§4。

- 2026-12-17 复杂综合任务对比扩展（dsh 0.3.0-rc.3，插件运行时基线提交 `4b87562`，夹具/探针改动包含在 0.9.0 中）：`probe-cu-compare-model.mjs` 新增 `workflow`/`formflow`/`dualwin` 与多夹具支持；`cu-compare-fixture.mjs` 新增 `form` WPF 夹具与可选窗口位置；两臂各 **9/9 PASS**（0 FAIL/ENV/timeout），总 wall 1,410.6s→616.4s（−56.3%）、总 token 4,333,116→1,786,522（−58.8%）、steps 153→122、calls 144→113；24 个 fixture 全部精确关闭、`forcedExactPid=0`；详见 EVIDENCE §67 与 CU-COMPARE §3.1。

## 0.8.0 (2026-12-15)

**主题**：默认路径持久化与调用链优化、持久进程生命周期/状态隔离修复、A22 `selectText` 策略与密码硬化、文档体系重写与对比统计；不改变公开工具名/参数 schema/配置键/默认配置/审批/安全/快照/投递语义。

### Changed

- 驱动 transport：Windows 0.52+ 默认走官方 `cua-driver mcp --socket \\.\pipe\cua-driver` 持久 stdio JSON-RPC（请求 id 并发、per-call timeout kill/reset、结构化/session 分类、子进程退出重建）；初始化失败/旧驱动自动回退 CLI，`CUA_DRIVER_TRANSPORT=cli` 可强制旧路径。MCP 截图 image content 归一化为 CLI 的 `screenshot_png_b64`。
- `CUA_SESSION` 默认改为 `dsh-win-computer-use-<pid>`（仍可被环境变量覆盖），避免 0.52.13 MCP transport lease 对固定标签历史会话返回 `session_unavailable`。
- 密码扫描：`tools/uia-password-scan.ps1` 持久 sidecar（ready + 逐行 JSON、Add-Type 一次），`lib/passwordScan.js` 复用 `createPersistentSidecar`；失败/超时仍 `null`；`apply`/`computer_stop` 调 `stopPasswordScan()`。
- PTC：请求内共享并并行 `list_apps`/`list_windows`（请求作用域现位于中性 `lib/request-scope.js`）；`getApp` 不再二次 `appRecord`；launch 后失效；无跨调用缓存。
- 坐标/输入：`previous_fg_hwnd == 目标 window_id` 时跳过恢复自己；坐标点击的 `move_cursor` 与 capture-only 并行；无 element `type_text` 在最近同窗口点击后最多 300ms 焦点 settle（MCP 快速路径暴露 WPF 丢首字符）。
- 测量：新增 `evals/probe-plugin-perf.mjs`（默认/消融/PTC 配置 + 精确一次 oracle + `--instrument` 驱动调用分解）；默认路径中位（3 轮）`ax_full` 4,543→762ms、`element_actions` 16,564→2,955ms、`coordinate_click` 14,351→1,541ms、`ptc_getState` 7,014→2,109ms、`ptc_paste` 24,002→5,021ms；详见 [docs/EVIDENCE.md](docs/EVIDENCE.md) §56 与附录 A。

### Fixed / Structure

- 持久 sidecar（`lib/sidecar.js`）：ready 前非 JSON 统一 kill/reset 不泄漏旧子进程；readyTimer/代际保护使 stop/restart 后旧 timer 不重置新进程；stop 结算 pending start；`request(...,{timeoutFromEnqueue:true})` 支持入队 deadline 与队列条目取消；`lib/passwordScan.js` 改用单一入队 deadline（最坏仍约 5s、失败→`null`）。
- MCP transport（`lib/driver/transport.js`）：握手/stop/readiness 超时 generation 保护，显式 stop reject pending 且不触发 CLI 回退；真正初始化失败仍回退 CLI 并记忆；删除 `__logWarning` 死调用；`mode` getter 反映回退状态。
- 生命周期：新增 `lib/lifecycle.js` 集中 apply/卸载/stop 清理；`ctx.effect` 注册卸载清理（无 effect 的宿主/测试安全跳过）；`stopPrivateDrag` 接入 apply/stop/unload；`computer_stop` 在 `end_session` 后停止 MCP transport，`resume` 重建会话/transport。
- 状态归属：`lastClickTarget` 迁入 per-Agent `RuntimeState`（apply/stop 清零；主路径与 native-dialog/native-button/backgroundInput 点击均记录；注释修正为 300ms）；移除 `runtimeState.lastActive` 回退，无上下文只读 `defaultRuntime`；相关测试改用无 Agent 上下文或显式 RuntimeState。
- 分层/死代码：`lib/ptc/request-scope.js` 迁为中性 `lib/request-scope.js`（`runWithRequestScope`/`scopeLookup`/`invalidateRequestScope`/`withPrefetchedWindows`），`observe` 不再反向依赖 `ptc`；删除 `listWindowsFor`、`currentPtcScope`、`__logWarning`；合并 `foreground.js` 重复 preflight 分支。
- A22 修复（2026-12-15）：PTC `selectText` 在调用 UIA helper 前按 `computer_key` 规则走 `authorizeNative`（`blockedApps`/`sensitiveApps`/`locked`/`allowedApps`/guarded/策略审计全部覆盖，策略拒绝不产生选区副作用）；对 `is_password`/密码候选返回 `CAPABILITY_UNAVAILABLE`（`details.code=password_protected`）；`tools/uia-text.ps1` 跳过 `UIA Current.IsPassword` 候选。新增 `tests/ptc.test.mjs` F2d–F2i（203→209 项），离线 37 套/**1240** 项。

### Tests / Docs

- `npm test` **37 套 / 1240 项 / 0 失败**（posture 43、tools 29、sidecar 20、driver.transport 21、runtime-state 11、PTC 209）；`node tests/syntax.check.mjs` **100/100**；`npm pack --dry-run --json` **108 文件**（含新增 `lib/lifecycle.js` / `lib/request-scope.js`，无 tests/evals）。
- 真机：`verify-runtime` **18/18**（MCP 与 `CUA_DRIVER_TRANSPORT=cli` 均通过）、`live-action.e2e 3` **33/33**、`probe-safety-runtime` **13/13**、`probe-ptc-live paste/inputgap` 各 **8/8**、对比探针选定插件用例 3/3 全 PASS；测试 Notepad 窗口按精确 HWND 关闭，用户 Notepad 窗口保留，未按进程名杀；无残留 helper/MCP 进程；见 EVIDENCE §56/§57。
- 工具面文案修正：`screen_observe` 描述/native/vision 回执由“全局单例”改为 `per-Agent 单例`（与 RuntimeState 实现一致）；`computer_drag.modifier` 参数描述改为“驱动支持 dragModifier 时优先原生，旧驱动/`dragEngine:private`/`dwell_ms>0` 走私有 helper”，与 `computer_drag` 工具描述一致。
- 文档体系重写（2026-12-15）：以 [docs/README.md](docs/README.md) 为唯一索引建立“当前参考/维护/历史证据/研究分析”分层与事实来源表；重写 README、安装、工具、配置、安全/权限、架构、运行时、驱动、兼容、Windows、后台输入、PTC、动态面、错误、排障、测试、验证、打包证据与维护/发布/路线图文档；修正 INSTALL 过期版本、全局单例表述、过时计数与过期链接；历史 EVIDENCE 保持 append-only 并在文末记录本次文档重写验证。
- 对比/发布前门禁重跑（2026-12-15，EVIDENCE §59，当时工作树 1234 项；A22 修复后离线 1240 见 EVIDENCE §60）：check 907、test 37/1234、pack 108、verify-runtime 18/18（MCP+CLI）、safety 13/13、live 33/33、perf 72/72 均通过；官方 CUA 对比 L1 插件 17/17（官方 15/17：WPF `background_click` 已知限制 + 用户 Notepad 前台环境导致 `show_activate` 0/3）、L2 双臂各 9/9 通过。eval oracle 默认 S4/全量因用户 Notepad 运行被 TabState 备份保护阻塞（S4 dirty 兼容替代跑 13 PASS + t13 SKIP + 2 ENV + 1 FAIL），未计入 pass；详见 [docs/EVIDENCE.md](docs/EVIDENCE.md) §59、[VERIFICATION](VERIFICATION.md) §1.1、[docs/CU-COMPARE.md](docs/CU-COMPARE.md) §2–§4。该轮工作树未达干净提交上的完整发布前门禁；后续优化/复审修复/文档重写已推送 `2de2ac9`（未发布），A22 修复已推送 `00971d5`（未发布，见 EVIDENCE §60）。
- 0.8.0 发布前门禁（2026-12-15，EVIDENCE §61）：`npm run check` **907 项**；`npm test` **37 套 / 1240 项**；`npm pack` **108 文件**；`verify-runtime` **18/18**（MCP 与 CLI）；`live-action` **33/33**；`probe-safety-runtime` **13/13**；oracle 默认 S4 **16/17 PASS + t13 SKIP**、全量 **40/41 PASS + t13 SKIP**；`probe-plugin-perf` default/ablation ×3 **72/72 PASS**（cleanupFailures=0、72 fixture 精确关闭、forced=0、剪贴板 6/6）。
- 发布状态：见 [PUBLISH](PUBLISH.md) §10 与 [docs/EVIDENCE.md](docs/EVIDENCE.md) §61。

## 0.7.0 (2026-12-15)

**主题**：dsh 0.3.0-rc.1/rc.2 兼容 + 官方 CUA 兼容面（PTC 结构化回执/useSystemInput/launchApp/getActionSchema/holdMs/paste/selectText/showDiff）；默认工具面不变。

### Added

- PTC 动作回执新增 `actionSent`/`dispatchStatus`/`retry`/`effect`/`delivery`/`foregroundChanged`（`ACTION_META` symbol，不改变宿主输出 schema）；超时按 `possibly_sent`，拒绝/未送达按 `not_sent`。
- PTC 新增 `launchApp`/`getActionSchema`；`paste`（text-only，写剪贴板 + Ctrl+V，覆盖不恢复）；`selectText`（`tools/uia-text.ps1`，UIA TextPattern）；`click.holdMs` 协议接线（`maxClickHoldMs` 默认 5000）；真机 0.52.13 的 click schema 不接受 `hold_ms`，已知版本 `clickHold=false`，返回 `CAPABILITY_OPTION_UNAVAILABLE` 且不降级为普通点击。
- `useSystemInput`/`systemInput`：动作映射前台，mouseMove 映射真实指针；`mouseMove` 虚拟覆盖层改报 `hoverRoute:'virtual-overlay'`，不再虚报 accessibility；`show.foregroundChanged` 缺省返回 `null`。
- `screen_observe({diff:'full'})` 输出 `changes.lines`（≤20，`truncated`）；PTC `getState` 返回 `elements`/`changes`，支持 `showDiff`/`disableDiffing`。
- 策略身份支持 `aumid:`/`path:` 名单项；快照在需要时补充 `bundleId`/`launchPath`（3s 缓存，普通 name 名单不额外查询）。
- 可选 `inputGapMs`（默认 0）：`background-input.ps1` 返回 `inputIdleMs`，前台/系统输入动作前可等待键鼠空闲；不足返回 `USER_ACTIVE`。
- opt-in `surfaceMode: expand`（实验性，仅 dsh 0.3）：初始仍只有 `computer_do` + `screen_observe`；`computer_do({action:"expand", groups?})` 按 `observe`/`actions`/`apps`/`verify`/`ops`/`task` 组把 21 个隐藏工具追加进当前 Agent 的 `AgentToolRegistry` 可见集（只增不减、幂等、per-Agent、无自动回落）；新工具从下一条模型请求起生效，当前步骤调用新增工具会 `UNKNOWN_TOOL`。`status` 返回 `surface=expand`/`groups`/仍隐藏清单；`catalog`/`call` 按当前可见集计算；回执返回 `addedTools`/`effective`。默认仍 `dispatcher`；0.2.2 缺 `AgentToolRegistry`/`include` 时 warning + 降级 `dispatcher`。真实 dsh 0.3.0-rc.1 mock host 已验证 `tool-addition`、toolHistory 重启/fork、PTC `run_code` 下一步 SDK 与 0.2.2-rc.5 真实宿主降级（EVIDENCE §47）；2026-12-15 升级 dsh 0.3.0-rc.2 后复跑同组 host 探针通过（restart 12/12、fork 10/10、PTC 8/8，EVIDENCE §51）；2026-12-15 按用户指定改用 `opencode-go/deepseek-v4.1-flash`（ZCode `provider_config.json` key，未落盘）完成 3×3 实测：9/9 pass，expand 无重复收益、total token 更高且自定义路由无 `toolUpdate` → 保持 opt-in、默认 dispatcher（EVIDENCE §49；原 7866 代理仍不可用，DeepSeek 官方 addition-only 主路由未测），见 `docs/DYNAMIC-SURFACE.md`。

### Changed

- 0.3 的 `ctx.tools.register()` 不再接受 `{ when }`；`computer_cua` 改走 `AgentToolRegistry` + `ctx.tools.include()`，在 `agent/created` 与 `session/event: agent-preset/selected` 时按 `agentPresets.composedPreset()` 增删。0.2.2 继续使用 `{ when }`；`ptcBridge` 仍默认 off。
- `peerDependencies` 扩到 `>=0.2.2-rc.1 <0.4.0-0`，`engines.dsh` 同步；devDependencies 切到 `@deepseek-ai/dsh-tools 0.3.0-rc.2` / `schemastery 3.20.0`（2026-12-15 随宿主机升级由 rc.1 升至 rc.2）。
- PTC `run_code` 在 0.3 为 TypeScript REPL：不支持顶层 `return`，用 `inspect(...)` 展示值，`console` 不可用；`docs/PTC.md` 与桥接提示迁移。
- `computer_click` 新增 `hold_ms`；`maxClickHoldMs`/`inputGapMs` 为 0.7.0 新配置键（共 34 键；`surfaceMode=expand` 不新增配置键）。
- `surfaceMode` 枚举新增 `expand`（仅 dsh 0.3）；`dispatcher`/`hybrid` 行为与 prompt 不变，默认仍是 `dispatcher`。PTC `computer_cua` 与 expand 注册表分别按 Agent 管理，可共存。

### Fixed / Structure（2026-12-14 结构收敛）

- **P0 正确性**：PTC `launchApp`/`getApp` 自动启动同时传 `name`/`bundle_id`/`launch_path`，`app_launch` 新增 `launch_path`，`blockedApps` 的 name/aumid/path 名单不再可绕过；guarded 子 Agent 检查提前到缓存命中前，批准缓存按 Agent 隔离；`apply()` 经 `RuntimeState` 换代清空快照/身份缓存，`DEDUP_STATE` 上限 64 + TTL；`inputGapMs` 收口到 click/type/key/scroll/drag/activate/hover real/app_launch 前置（0 时零 probe）；修正 CONFIGURATION/AUTONOMY 的 `selectText/paste` 状态漂移并加入 `docs:check` 断言。
- **结构收敛**：新增 `lib/sidecar.js`（one-shot/persistent PowerShell 统一边界，所有 native sidecar/背景输入/私有拖拽/PTC native 迁移，`passwordScan` 跟随 `DSH_POWERSHELL` + UTF-8）；抽出 `lib/classify.js`/`lib/foreground.js`/`lib/capture.js`/`lib/inputGap.js`/`lib/toolCatalog.js`/`lib/surface-expand.js`/`lib/actionMeta.js`/`lib/runtimeState.js`；dispatcher/guard/policy/driver 工具集合由 `toolCatalog` 派生；`computer_do` 默认模式输出 schema 不再声明 expand 字段；`supportsAgentScopedTools` 不再要求 `agents` 在 apply 时已存在；删除 `toolParamNames` 双源。
- **per-Agent RuntimeState**：快照/输入门禁/降噪/差分/zoom/身份缓存/access 缓存/loopGuard/委派预算迁入 `WeakMap<Agent, RuntimeState>`（AsyncLocalStorage 绑定 `wrap`/`wrapPtc`）；`apply()` 一次换代；不同 Agent/子 Agent 观察与动作互不串窗；policy 批准缓存保持 per-Agent。
- **结构化错误**：`receiptToPtcError` 优先使用 `ACTION_META.code` 映射，文案正则仅兜底；`trajectory.errorFlags` 读取结构化 meta；PTC/guard 既有回执文案保持兼容。
- 阶段 3 拆分：`observe.js` 拆出 `observe/{format,target,diff,render}.js`（zoom 保留在 observe 编排）；`ptc/protocol.js` validateRequest 改 `VALIDATORS` 表；`ptc/tool.js` 拆为 `tool-core/app/interact/support`（139 行组合）；`index.js` 拆出 `lib/config.js`、`lib/pipeline.js`、`lib/tool-defs/*.js`（314 行组合根）；`lib/authorize.js` 统一授权；`tests/posture`/`docs.check`/`config.plumbing`/`tool-catalog` 适配新文件位置。
- 真实 `dsh 0.3.0-rc.1` headless host 集成探针（临时隔离 `DSH_HOME` + 脚本化 mock OpenAI-completions provider）：验证 `expand` 前 25 工具/无 `screen_zoom`，同一步 expand+`screen_zoom` 时后者 `UNKNOWN_TOOL`，下一步 26 工具含 `screen_zoom` 且直接调用进入插件实现；真实模型缓存实验仍未做（本地代理 7866 ECONNREFUSED，记 ENV），见 [docs/EVIDENCE.md](docs/EVIDENCE.md) §46。
- 2026-12-15 官方 CUA vs 本插件实测对比（L1 无模型 17 用例 ×2 臂 ×3 轮；L2 同宿主同模型 3 任务 ×2 臂 ×3 轮；见 [docs/CU-COMPARE.md](docs/CU-COMPARE.md)、EVIDENCE §52）：新增 `evals/lib/cu-compare-*.mjs`、`evals/probe-cu-compare*.mjs`（不入包）；暴露并修复 `cuaDeliver` 在默认 `deliveryMode:auto` 下 element_token click/scroll 后台 `unverifiable` 误触发前台 L3 重试导致的重复点击/双提交（`submits=2`/`clicks=2`）；扩展 `delivery-chain.smoke` D 断言；语法 97/97（+5 evals 文件），离线 37 套/1182 项、docs 16、pack 106（新增 `docs/CU-COMPARE.md`）。
- 2026-12-15 对比问题修复（P2–P5，P1 已在前条）：`lib/classify.js` 区分顶层硬 `delivery_failed` 与 `effect:"unverifiable"` + `escalation:{reason:"delivery_failed",target:"foreground"}` advisory escalation，`pressKey` 不再假报 `DELIVERY_FAILED`；`trajectory.driverValue` 记录结构化 `escalation` + `hasHint/hasSummary`（不落原文）；`diffObserve/refreshSnapshotState` 支持 `commitHistory:false`，内部输入回读不消费模型可见差分基线（`postInputVerify` 使用，`verifyAfterAction` 保持提交语义）；PTC `getState`/`ensureSnapshot` 单次调用内复用窗口列表预取（`getState` list_windows 2→1），`uia-text.ps1`/`uia-scroll.ps1` 改持久 sidecar（按行 JSON、Add-Type 复用、超时重置、空闲退出、stop/apply 清理）；visual 夹具命中更新可见 Status=`TARGET-HIT`，visual oracle 改为恰好命中一次；测试 37 套/1205 项、语法 97/97、docs 16、pack 106；L1 定向/全量与 L2 visual 复验见 EVIDENCE §53。
- 离线测试 **37 套 / 1182 项 / 0 失败**（新增 `sidecar` 17、`tool-catalog` 6、`runtime-state` 7、P0 回归 21）；`npm run check` **907 项**（语法 92/92，含新增 4 个 evals 探针/底座文件）；`docs:check` **16 项**；`pack` **105 文件**。真实 dsh 0.3 host/PTC/toolHistory 与 0.2.2 降级、`paste`/`inputGap` live 已补齐（EVIDENCE §47）；真实 opencode-go/deepseek-v4.1-flash 3×3 缓存/成本实验已完成（9/9 pass；保持 opt-in）；DeepSeek 官方主路由未测；2026-12-15 升级 0.3.0-rc.2 后完成差异审计与基础验证（EVIDENCE §51）。

### Tests / Docs

- 新增 PTC 兼容/回执/selectText/runner 用例与 diff/identity/inputGap 用例：PTC 166→185，离线 1027→1060，配置键 32→34，pack 76→77。
- 新增 `tests/dynamic-surface.test.mjs` 71 项（真实 `AgentToolRegistry`/`ToolStep` 契约、per-Agent 展开/隔离/幂等、`status/catalog/call`、stop/guard/schema、PTC 共存、0.2.2 降级）；离线 33→34 套、1060→1131 项；`docs/DYNAMIC-SURFACE.md` 从规划更新为实现与待办。
- 新增 `docs/STRUCTURE-REVIEW.md`：结构复杂度/耦合审查与 P0/P1/P2 收敛规划（审查与规划；同版本后续已实施阶段 0/1/2/4，阶段 3 部分，见上方 Fixed / Structure）；ROADMAP C24、ARCHITECTURE/docs/README/store-evidence（pack 78→79）同步。
- 0.3 Web 门控探针：Standard 35 工具且无 `computer_cua`/`run_code`；PTC header `run_code`，系统提示工具声明含 `computer_cua`；`evals/probe-ptc-web.mjs` 按宿主版本自适应（0.3 `inspect` + `description` / 0.2.2 `return`）。
- `verify-runtime` 18/18（0.3 依赖）；COMPATIBILITY/EVIDENCE/VERIFICATION/TESTING/PTC/TOOLS/CONFIGURATION 同步。
- selectText 真机已在 WPF TextBox 通过（text/prefix+cursor/not_found，8/8 probe）；`hold_ms` 真机被 0.52.13 schema 拒绝，已 fail-closed；2026-12-15 `paste` 与 `inputGap` 自建 WPF fixture 真机 live 各 8/8（EVIDENCE §47）。

## 0.6.0 (2026-11-23)

**主题**：契约化自治策略（auto/locked/guarded）+ 相对坐标 + 图像预检错误码 + PTC 对象桥接（L1/L2，默认 off）；默认行为除子 Agent 真实指针收紧外不变。

### Added

- 新增 `autonomy` 配置与 `lib/policy.js` 纯策略引擎：`auto`（默认零提示）、`locked`（只允许 `allowedApps`）、`guarded`（仅 `sensitiveApps`/真实指针会话级询问）；`blockedApps`/`sensitiveApps`/`subagents.realPointer`/`subagents.delegation`。
- 策略拒绝码 `policy_*`；`computer_do status` 显示策略与官方 CU provider 冲突；trajectory 新增 `policy_decision` 审计事件。
- click 家族/drag/hover 支持 `relative: true`（0–999 窗口千分比）；错误码 `relative_coordinate_invalid`/`relative_coordinate_unavailable`/`relative_from_zoom_conflict`。
- native/screen_zoom 图像预检错误码 `model_image_unsupported`。
- 子 Agent 真实指针默认 deny；`computer_task` 委派受 `subagents.delegation`/locked/子 Agent 限制。
- 新增 `ptcBridge`（默认 off）与 `computer_cua`（仅 PTC preset）：官方风格 raw 方法核心子集 + `lib/ptc/facade.js` 的 `connectCua` 对象层；截图返回 bytes + attachment。
- `show`（Win32 `SW_SHOWNOACTIVATE` 非激活恢复）、`scroll`（UIA ScrollPattern 点滚动，无 pattern 诊断）、`performAction`（Invoke/ValuePattern.SetValue 窄子集）已接入；`selectText/paste/sendKeyEvent` 仍返回结构化 `CAPABILITY_UNAVAILABLE` + 替代路径。
- 新增只读 UIA pattern 探针（`evals/probe-uia-patterns.*`，不入包）；`ptc_call` 轨迹事件；`wrapPtc` 让 PTC 错误 rejection，普通 `wrap` 回执不变。

### Changed

- **兼容性**：`autonomy.subagents.realPointer` 默认由允许收紧为 `deny`；依赖子 Agent 移动真实指针的配置需显式设为 `inherit`。主 Agent 默认 `realPointer: auto`，零提示语义不变。

### Tests / Docs

- 新增 `tests/policy.test.mjs`（42 项）、`tests/ptc.test.mjs`（160 项）；`schema.conformance` 52 场景；离线 33 套 / 1021 项，语法 62/62。
- PTC 失败面补测：preset gating（含 boot-order 延迟解析）、`ptc_call` 轨迹（脱敏/目标/origin/外壳透明）、截图错误与尺寸基准、show/scroll native 错误矩阵、scroll 参数/relative 边界、performAction action 列表与 `set_value` 别名、listActions 字符串数组 schema、scroll moved/percent/axis 与 `scroll_no_effect`/`scroll_unverified`/subtree 诊断、facade emit、native runner fake spawn。
- 小修：`ATTACHMENTS_UNAVAILABLE`/`SCREENSHOT_REQUIRED`/`INVALID_ARGUMENT` 回执映射；`show` 透传 `effect`/`warningCode`；`ptc_call` 记录 app/windowId 并修正 null→0；scroll relative 非法值与快照缺失分开报错；`when` 延迟到激活时解析 `agentPresets`，避免 Web 组合把 `computer_cua` 全局注册。
- PTC 真机 dogfood（2026-11-23）：headless `run_code` 38/38 检查通过（setValue/performAction/typeText/invoke/screenshot/show/stop+resume；WinForms scroll 无 UIA ScrollPattern，按 capability 记录）；Web `agentPreset: ptc` gating 通过（PTC 可见 `computer_cua`，Standard header 不可见）。
- 闭合（2026-11-23）：WPF `ScrollViewer` 上 PTC `scroll` 返回 `moved:true`，percent 与 fixture offset/hOffset 双 oracle 变化；at-limit 返回 `scroll_no_effect`；多轴按 1×/5× 分别步进。`uia-scroll.ps1` 增加 root/ancestor/subtree 发现、轴过滤、分轴循环、before/after 百分比与诊断；WinForms target 明确 capability。驱动 `--version` 超时重试（5s→15s）与 info generation guard；Web 状态恢复 `0.52.13 (modern)`。新增 `evals/probe-ptc-web.mjs`：Web 四阶段 **25/25**（截图 `onImage`/image block、实际滚动、show from minimized、stop/resume、Standard 负例）。
- 新增 [docs/AUTONOMY.md](docs/AUTONOMY.md)、[docs/PTC.md](docs/PTC.md)；CONFIGURATION/TOOLS/ERRORS/ARCHITECTURE/SECURITY/TESTING/VERIFICATION 同步。

## 0.5.9 (2026-11-22)

**主题**：实验性插件侧 Windows 后台输入（B0/B1/B2/B3）+ 经典 HMENU 菜单兜底 + UIPI 回执映射与评测证据探针（手势真值 / WPF / Chromium / 跨 IL）。不改驱动、不改变默认行为。

### Added

- 新增 `backgroundInput`（B0，默认 off）：无交互 UIA 目标上 click 走 `WM_*`/`BM_CLICK`，plain key 走 `WM_KEYDOWN/UP`，text 走 `WM_CHAR`；鼠标异步 PostMessage，键盘/文本同步 `SendMessageTimeout`。
- 新增 `syntheticPointer`（B1，默认 off）：`auto` 用 `InjectSyntheticPointerInput(PT_TOUCH)` + 4×4 anchor；`promote` 对普通 message 窗口用无 anchor 单点触控，由系统提升为鼠标消息；不移动光标/前台；遮挡失败关闭，不借 Z 序/透明度；只左单击；需 `allowedApps`。
- 新增 `anchoredInput`（B2/B3，默认 off）：`cursor` 临时移光标 + `BlockInput`；`cursor-clip` 用 `ClipCursor` 把光标限制在目标 5×5（免提权、不阻塞键盘）；`window` 临时移窗口使目标点落在光标下；只左单击；需 `allowedApps`；失败关闭/还原。
- 新增 `lib/backgroundInput.js`、`tools/background-input.ps1`、`tests/background-input.test.mjs`（50 项）、`evals/probe-background-input.mjs`、`docs/BACKGROUND-INPUT.md`。
- B2 诊断：`BlockInput`/`SetCursorPos`/`ClipCursor`/`SetWindowPos`/`InjectSyntheticPointerInput` 采集 `GetLastError`；`probe` 回传 helper elevation/UIAccess/session/active console session/window station/desktop/前台 IL；拒绝回执带 `win32_error`/`diagnostics`。新增 `evals/probe-b2-elevated.mjs`（一次性 UAC 根因探针，不进入生产路径）。
- B1/B3 静默预检与外部改动：helper 增加 300ms 光标静止检查（`desktop_busy`，带 `drift`）和注入窗口内 `cursorBefore/cursorAfter/cursorDrift`；B3 在请求位置=原位置时也检测外部移动，点击后外移不还原并返回 `warning_code=window_changed_externally`；探针增加 `waitQuiet()`、mouse-only 普通窗口实验与 `--elevated` 自提权轮次。
- `probe-modifier-drop.mjs --excel` 分支：Excel/COM 检测、临时 xlsx、UIA `DataItem` 几何（`"A" 2`/`"E" 2`）、Ctrl+drag、Ctrl+S、OOXML 校验、精确 HWND 关闭；当前真机 E2 未复制 → BLOCKED，不冒充 PASS。
- 新增 `nativeMenus`（经典 Win32 HMENU，默认 off）：驱动 `invoke_menu` 结构化拒绝后，`GetMenu` 精确路径解析 + 一次 `PostMessage(WM_COMMAND)`；只叶子命令、同 pid、不自动选择；`effect:unverifiable`；MenuStrip/WPF/WinUI 返回 `no_hmenu`。新增 `lib/nativeMenus.js`、`tools/native-menu.ps1`、`tests/native-menus.test.mjs`（18 项）；`probe-ops` SetMenu fixture 真机通过。
- 新增 `nativeButtonTrigger`（标准 Win32/WinForms Button，默认 off）：`computer_click(element=Button)` 单次左键时，重新枚举同 pid 标准 Button，严格 class/style/label/屏幕点唯一匹配后 `BM_CLICK`；t20 形态 1.2s 返回；10s latch；pre-delivery 回退 driver，owner_disabled/超时不回退。新增 `lib/nativeButtonTrigger.js`、`tools/native-button.ps1`、`tests/native-button-trigger.test.mjs`（12 项）、`evals/probe-native-button.mjs`（4/4 PASS）。
- 回执新增投递标签：后台消息/控件消息/合成触控/光标锚定/窗口锚定；拒绝码 `background_input_*`。
- `computer_drag` 回执新增 `engine: 'private_sendinput' | 'driver_native'`，输出 schema 同步；描述修正为“驱动支持 `dragModifier` 时 modifier 走原生；`dwell_ms>0`/`dragEngine:private`/旧驱动走私有 SendInput”。
- UIPI 回执映射：`lib/cua.js`/`lib/engine.js` 显式识别 `background_uipi_blocked`/`uipi_blocked`/`higher_integrity`/`background_secure_desktop`，分类为拒绝（不再落入 `unverifiable`）；`lib/receipt.js` 给出“先 screen_observe、改前台投递或放弃高完整性目标”指引。
- 评测证据探针：`evals/probe-gesture-truth.mjs`（WinForms 手势真值）、`evals/probe-wpf-dialog.mjs`（WPF 模态/MessageBox）、`evals/probe-chromium-dialogs.mjs`（Chrome 临时 profile 文件选择器/打印）、`evals/probe-cross-il.mjs`（`--no-uac` 只读 + `--uac` 测试自建 elevated sink）。
- `evals/lib/excel-geometry.ps1` 增强：`AccessibleObjectFromWindow` 回退、UIA `SelectionItemPattern` 选中证明、`GetCursorPos`/`GetAsyncKeyState` 光标与修饰键状态。
- `lib/nativeDialogs.js` 支持 `DSH_POWERSHELL` 覆盖 spawn；`tools/native-dialog.ps1` 补 Per-Monitor V2 DPI 感知。

### Notes

- 三键全 off：零 PowerShell spawn，行为与 0.5.8 一致。
- 真机探针 2026-11-21：默认 **14 PASS / 1 BLOCKED / 0 FAIL**（严格 B2 非提权）；`--elevated`（UAC）**14 PASS / 0 BLOCKED / 0 FAIL**，严格 B2 125ms PASS（`inputBlocked=true`、`cursorRestored=true`、`inputUnblocked=true`）；`cursor-clip` PASS；B1 mouse-only 经 `syntheticPointer:promote` 收到 `MOUSEDOWN/MOUSEUP`；B1 光标用 helper 注入窗口内 `cursorDrift=0` 归因，外部漂移（348–766px）不再误判；B3 PASS。
- 离线 31 套 / 774 项；语法 57/57；任务元数据检查 907 项；`npm test`/`npm run check` 通过；发布前真机 `verify-runtime` 18/18、`live-action` 33/33 步、oracle S4 16/17 PASS + t13 SKIP、S1+x1 10/10。已发布 `v0.5.9` / npm `dsh-win-computer-use@0.5.9`（2026-11-22；release CI run 44956657353 success）。
- 评测 P2（2026-11-21）：`variants` 参数化落地（t21/t22/a11y01 × variant 1-3，AC2 **9/9 PASS**，mutation **2/2 PASS**）；新增只读 `evals/probe-platform.mjs`；虚拟桌面因无驱动原语 + `win` 组合键 fail-closed 记 BLOCKED。
- 评测 P2（2026-11-22）：`dpi01` 真实模型跨屏点击 **pass**（3 步，双物理屏 150%+100%）；新增 `probe-common-dialogs.mjs`，Open/Save/Font/Color/Print 标准 `#32770` 后端 **6/6 PASS**。
- `nativeMenus` 真机已 PASS：`probe-ops` 的 SetMenu fixture 自检 `GetMenu`/menu-count 后通过；MenuStrip/WPF/WinUI 仍明确不支持。
- `nativeButtonTrigger` 真机探针：自建 WinForms Delete + MessageBox **4 PASS / 0 BLOCKED / 0 FAIL**（1.2s、opened=1、native-dialog 关闭、latch）；默认 off，t20 需显式开启 overlay 复跑。
- 评测证据（2026-11-22）：Excel 双引擎矩阵 private/native/无 Ctrl **36 PASS / 6 BLOCKED / 0 FAIL**——A2 经 UIA `SelectionItemPattern` 证实选中、hover/光标/边框证据齐全，但两引擎与无 Ctrl 对照均未启动拖拽 → **保持 BLOCKED，不冒充 PASS**；WPF 模态 **7/7 PASS**（`HwndWrapper` class、owner 禁用、UIA 5 元素、capture-only 14,100B、native scan null）；Chromium 文件选择器/打印预览合成输入打不开 → **1 PASS / 2 BLOCKED**；`probe-cross-il --no-uac` 2 PASS / 1 BLOCKED，授权一次 `--uac`：测试 sink RID 12288、Medium helper `{"ok":false,"code":"uipi","delivered":false}`、0 events。
- PE 清单复核（2026-11-22，只读字节扫描）：0.52.13 `cua-driver.exe` 全二进制仅一处 `requestedExecutionLevel`，`level="asInvoker" uiAccess="false"`；另一处 `requireAdministrator` 字节命中不属于任何清单（正是此前误判来源）。daemon High 取决于启动方式。
- `evals/BLOCKED.md` 重构为环境型/能力型（A 输入手势 / B 观察原生 UI / UIPI 跨 IL）/证据型三类；已解的 dpi01、标准常见对话框移出能力型。

### Fixed

- **Linux CI 平台守卫**：`scanPasswords` / `runNative` 在调用方注入 `spawnFn` 时不再按宿主平台短路；`observe.js` 的 native-dialog 闸门改用 `nativeDialogs` 导出的 `IS_WINDOWS`。修复 0.5.8 后 ubuntu `npm test` 在 H1/H2、N1/N15-N18 的失败（本地 WSL Ubuntu 26.04 / Node 24 30 套全过；ubuntu CI 已转绿）。
- **后台输入回执真实性**：透传 `complete`/`warning_code`/`cursor_restored`/`window_restored`/`input_blocked_ms`/`input_unblocked`；BM_CLICK 标为 `win32-control`；B2/B3 还原失败在结构化字段与 note 中同时可见；部分投递升级为 `background_input_partial_delivery`。
- **错误码/ fail-closed**：新增 `block_input_denied`/`synthetic_unavailable`/`injection_failed`/`window_not_available`/`window_changed_externally`；完整性未知（99）不再当成同级；`elementCount=0` 但仍存在可交互 entries 时不再接管。
- **B0/B1/B2/B3 清理**：B0 down/up/KEYUP 失败补发并标 partial；B2 复核光标位置、检查 `BlockInput(false)`、失败分支携带还原状态；B3 有界轮询 + 还原校验 + 不抢回外部位移；B1 修正 `WM_POINTER*` 常量、补发 target up、关闭 worker 超时污染、测量前台变化。
- **sidecar 生命周期**：子进程 generation 隔离，旧 `exit` 不再误杀新进程；ready 后非 JSON 立即 `bad_response`；长文本按长度缩放超时。
- **B3 外部改动判定**：不再只在请求位置与原点不同时检测；请求位置=原位置时也会识别外部移动；点击后窗口被外部移动时不还原，返回 `ok:true` + `warning_code=window_changed_externally`，不再和用户抢窗口。探针把 `desktop_busy`/`window_changed_externally`/`window_not_movable` 归为 BLOCKED。
- **B2 失败诊断**：`block_input_failed` 现在带 `win32_error` 和 `diagnostics`；严格 B2 仍 fail-closed，不自动回退；`cursor-clip` 是独立的免提权通道，默认 off。
- **IntegrityRank off-by-one**（2026-11-22）：`tools/background-input.ps1` 的 RID 阈值修正——medium 8192 曾被误标为 high，system/high 曾同为 rank 3；现映射 `0x1000=low / 0x2000=medium / 0x3000=high / 0x4000=system`。修正后 Medium→High UAC 复跑 **7 PASS / 0 BLOCKED / 0 FAIL**（sink RID 12288/rank 2；helper medium/rank 1；`uipi`/0 events）。
- **UIPI fail-closed 离线断言**：`tests/background-input.test.mjs` 新增 G5b（`background_uipi_blocked → deliveryFailure='uipi'`）与 I6b（高 IL profile 使 `tryBackgroundClick/Type/Key` 返回 null），并清理 profile 缓存污染。

## 0.5.8 (2026-11-20)

**主题**：t20 模态 30s 超时根因定位 + 插件侧 Win32 原生对话框后端；回执与测试收口。不改驱动。

### Changed

- **预填字段优先 `computer_set_value`**：`computer_type`/`computer_set_value`/`computer_key` 描述、观察输入框提示、`keyFallback` 的 ctrl+a 失败/无菜单栏指引统一改为“先 set_value 覆盖；type 是追加”。修复 t05 r4 因路径追加导致 12→43 步、1.25M total 的根因。
- **click 驱动超时回执**：`wrap` 捕获 `DriverCallError.kind=timeout`，`markSuspect`+`markConsumed`，等 500ms 后用 2s `list_windows` 判断“目标已消失/出现新对话框”，回执带候选 `window_id` 与键盘优先指引。
- **超时不再被吞**：`preflightForegroundAction`/`escalateViaBringToFront`/`activate` 保留 `timeout`，bring 超时不再继续 click；`move_cursor` 使用 3s per-call 超时；`restoreForeground` 3s 上限。
- **win 组合键 fail-closed**：`win+r` 不再静默降级为单 `win`（打开开始菜单）；明确报“不支持，用 app_launch/开始菜单”。
- **另存为正确性**：`computer_set_value` 回执显示“旧值→新值”；observe 检测 `保存类型` 给出“默认源目录/绝对路径”提示；检测 `SuggestionsList` 给出“Ctrl+L 后直接 type、不要先 Enter”；`ctrl+shift+s` 指引补完整路径。
- **t05 oracle 副作用检查**：`src\out-ansi.txt` 不得残留，防止“先保存错目录再重存”被当干净 pass。
- **评测隔离**：`headless-run` 每个 run 前在 TabState marker 存在时清理 eval bins，避免 t19 第二轮恢复上一轮 Notepad 标签。
- **`computer_menu` 路径归一化**：新增 `lib/menuPath.js`，支持 `/`、`›`、`>`、`->`、`→`；`guard` 共用同一解析器识别保存意图。
- **无目标观察跳过 shell 表面**：`screen_observe` 自动选窗跳过 CmdPal/TextInputHost/PowerToys/StartMenu/Search/ShellExperienceHost，并提示显式传 `window`/`window_id`；显式目标不受限。
- **标题栏拖拽语义**：观察时缓存 `titleBarRect`；`computer_drag` 起点命中标题栏时回执明确“移动窗口、不是点击/落点证据”并清空快照；描述同步。
- **eval 预算语义**：`evals/lib/run.mjs` 修 `timedOut` 与 `close` 竞争；`headless-run` 增加 `budgetExhausted`/`noFinal`，预算耗尽记 `verdict=timeout`；`ac6-summary`/`ab-summary` 同步。
- **t20 模态 30s 超时根因定位**：新增 `evals/probe-modal-timeout.mjs` / `probe-modal-escapes.mjs`。实测 MessageBox 打开期间同 pid 的 AX 树在 **1s/5s/15s** 预算下均为 0 元素（capture-only 1.5s 成功）；驱动的 `click`/`press_key`/`bring_to_front` 阻塞到模态关闭；原生 `WM_COMMAND`/`BM_CLICK` 可 ~1s 关闭。`timeout_ms` 调大**不是**修复；驱动根因保持 BLOCKED，不盲改 observe 默认。
- **原生 Win32 对话框后端（私有实现，Windows）**：新增 `nativeDialogs: auto|off`（默认 auto）。UIA 树为空且目标是同 pid 标准 `#32770` 模态对话框时，`screen_observe` 通过 Win32 子控件枚举返回 `native-dialog` 按钮；`computer_click(element=编号)` 走 `BM_CLICK`（异步/未验证），只支持单次左键，不自动选择 Yes/No。触发模态的 UIA click 仍可能 30s；本后端消除模态内按钮的重复 30s。
- **模态超时回执修正**：不再建议 `Escape=No` / `Enter=默认` / `foreground 普通键` 作为快速路径（实测在模态中同样 30–60s，Escape 在 Yes/No 无效）；改为“等待 5–10s → screen_observe（capture/ax）确认延迟成功 → 必要时按加速键只发一次”。守门断言在 `tests/delivery.failures.mjs`。
- **题面**：t20 允许 Tab/Enter/Escape 选择对话框按钮并强调始终回到 `S4-T20-DIALOG`；t19 明确允许 Notepad 另存为。
- **COMMON**：真实模型运行统一要求显式指定任务窗口，不依赖无目标“最前窗口”，不跟随无关前台窗口。

### Tests / Docs

- 新增 `tests/proc-run.test.mjs`（3 项）；`npm test` **28 套 / 692 项**，语法 **43/43**，`npm pack` **59 文件**。
- 新增模态根因探针 `evals/probe-modal-timeout.mjs`（~75s）与 `evals/probe-modal-escapes.mjs`（~3min，`--trigger-only` 快速验证触发侧）；不加入 `npm test`。
- 新增原生对话框后端 `lib/nativeDialogs.js` + `tools/native-dialog.ps1`；`tests/native-dialogs.test.mjs` 18 项；真机 `evals/probe-native-dialog.mjs` 9 PASS。
- `tests/tasks.check.mjs` 增加 t19/t20 题面守卫与 t05 副作用守卫（332 项）。
- 文档同步：TOOLS/CONFIGURATION/WINDOWS/ARCHITECTURE/TESTING/VERIFICATION/PERMISSIONS/evals README；EVIDENCE §17（重组前 §1.5）与 TRAJECTORY-ANALYSIS §11.11 记录私有实现。
- 2026-11-20 复跑：t20 **2/2 pass**（inner 27/25，626/601s；30s 超时仍多、候选 window_id 出现）、t19 **2/2 pass**（inner 70/48；`win+r` 归零，但 r1 从 40→70 回归）、t05 **2/2 pass**（inner 10/15；零 `type` 改文件名、无 `src` 残留）。

## 0.5.7 (2026-11-19)

**主题**：Windows-first 更名、dispatcher 默认、P0/P1 安全边界、dsh 0.2.2 兼容、驱动兼容层、手势与输入真实性、观察回执状态、文档体系重写。

### Added

- **dispatcher 工具面**：默认只注册 `computer_do` + `screen_observe`，其余 21 个工具经 `computer_do({action:"call",tool,args})` 路由；`catalog` 返回紧凑签名（最多 24 条），`status` 查看模式。`hybrid` 额外直接暴露 click/type/key/scroll/verify（7 可见/16 隐藏）。`dynamic` enter/exit 因 prompt cache 实测（稳定 dispatcher 85–99.5% vs 工具变化首击 0–18%）删除。
- **`computer_set_value`**：UIA `ValuePattern` 直连设值；进入 `OPERATION_TOOLS` 与密码硬拒。
- **`computer_activate`**：按 `window_id`（可带 pid）前置已存在窗口；不启动/关闭、不恢复原前台；脏桌面多窗口切换原语。
- **`computer_task` 迁移到 dsh 0.2.2 `startActivation`**：扁平 spec、`delivery:'caller'`、`outputSchema` 降级、`maxDepth:1`、每会话 `maxTaskCalls`；回执明确“子 agent 拥有与父会话同级能力”（0.2.2 无 `toolFilter`）。
- **驱动兼容层 `lib/driver/`**：`transport`（唯一 spawn/超时/退出码/JSON/contract/session/结构化拒绝）、`capabilities`（版本/能力/请求映射/学习）、`normalize`（0.23.2/0.52/0.53 → 内部规范）、`info`（进程级缓存）。`cuaCall` 保留 facade，45 个调用点不改。
- **0.52+ 形态适配**：总是显式 `tree_format:"elements"`；`get_window_state` 注入 `CUA_SESSION`；像素 click/drag/scroll/zoom 前补 capture-only（保留 token）；原生 modifier drag（0.39+）；`driverProfile: auto|legacy|latest`、`dragEngine: auto|private`。
- **手势**：click 家族 `modifier`（ctrl/shift/alt/win，Windows 自动前台）；drag `from_zoom`、`steps`（1–200）、`button`（left/right/middle）、`dwell_ms`（0–2000）、`modifier`。`modifier`/`dwell_ms` 走持久 PowerShell + C# SendInput helper（原子手势、modifier 持有到 drop、失败路径释放、恢复前台）；0.39+ 原生可用。
- **XAML/WinUI 回退**：`xamlKeyFallback: auto` 对白名单组合自动“点唯一菜单栏项 → 点唯一菜单项”；`xamlPressFallback: auto` 对 `ctrl+a`/`alt+f` 允许一次前台 `press_key`；`lib/menu.js` 统一菜单角色/状态判定；歧义/缺失即停，不自动处理另存为/覆盖对话框。
- **输入真实性**：`computer_type`/`computer_set_value` 在失败/未验证时逐字回读（只报长度与一致/不一致/无法回读）；`inputUnconfirmed` 保存门禁只拦保存意图；无 Document/TextArea 的聚焦输入保留快照，避免每格 observe；Document/TextArea 不展示正文，不要求星号置脏。
- **观察状态**：`query` 改为只读过滤视图（清除旧动作快照、`snapshotId:null`）；快照明确全局单例；native/vision 文本回显当前 `snapshot_id`；`snapshot_mismatch` 带当前 app/title/pid/window_id；数字 `window`/`window_id` 提示按来源区分；密码框点击回执输出 `值（已隐藏）`。
- **动作回执**：目标回显（编号/角色/标签/当前值/最近元素）、紧凑回执、`verboseReceipts`、`verifyAfterAction`（实验性，默认 off）、`actionGuard` 5s 重复抑制、`cursorMotion`（auto 单次/human 5 段/off）、`windowMap` 恢复原前台、`trajectoryFile` JSONL 脱敏轨迹。
- **评测**：dirty 套件 t11–t17（Paint/PPT/论文/Excel/Explorer/表单/PDF）；TabState 备份/恢复、ExpectedTabs 标签校验、owned 模态对话框关闭、dirty/leftover 语义；`headless-run.mjs` 取代退役的 Web runner；`verify-oracles` AC2 双向验证；`analyze-trajectory`/`ab-summary` 指标。
- **文档体系**：新增 [docs/README](docs/README.md) 索引、[INSTALL](docs/INSTALL.md)、[TOOLS](docs/TOOLS.md)、[CONFIGURATION](docs/CONFIGURATION.md)、[ERRORS](docs/ERRORS.md)、[TROUBLESHOOTING](docs/TROUBLESHOOTING.md)、[SECURITY](docs/SECURITY.md)、[COMPATIBILITY](docs/COMPATIBILITY.md)、[EVIDENCE](docs/EVIDENCE.md)；新增 `npm run docs:check` 防漂移。

### Changed

- **默认工具面**：`surfaceMode: dispatcher`；工具总数 22 → 23；默认 `ttlMs: 60000`、`maxElements: 120`；`deliveryMode: auto`。
- **dsh 基线**：`>=0.2.2-rc.1 <0.3.0`；peer 依赖同步；不再维护 0.1.5 兼容层；`computer_task` 只走 `startActivation`。
- **视觉默认**：`visionModel` 改为 `deepseek-flash`（0.2.2 目录）；删除 legacy 模型分支。
- **回执语义**：结构化拒绝/投递失败/`suspected_noop` 一律 `ok:false`；`unverifiable` 保持“已送达但未验证”；`unknown` 永不算成功；`background_delivery_failed` 是升级建议而非硬失败。
- **坐标/缩放**：`screen_observe` 文本、结构化 elements、快照条目、点击输入统一 window-screenshot-px；`screen_zoom` 输出 `zoom-image-px` + `fromZoom`，不再手算 `crop.scale`；`nativeImage: compact` 明确失败。
- **更名**：包名/仓库名 `dsh-computer-use` → `dsh-win-computer-use`；旧 GitHub URL redirect；npm 已发布 `dsh-win-computer-use@0.5.7`。
- **测试阶段 S1-S4**：S1 基础功能、S2 像素定位、S3 覆盖面任务集、S4 Dirty 能力任务集；任务用 `stages` 多标签（t11=S2+S4，t12-t18=S3+S4）。runner 新增 `--stage`；`--tasks`/`--tier` 保持兼容。旧系统级 `S4` 全局改称 `eval`；`S3a/S3b` 改为视觉断言协议/独立观察者。
- **P0 判定绑定**：t04/t07 按 setup 记录的 HWND 判定；t05 payload 加非 ASCII `é`；t03 加 `keep.txt` 与无多余文件检查；x1 改为必须 `computer_task` 并由 runner 校验调用。
- **测试补全**：新增 p01-p03（无坐标像素/OCR/zoom）、t18（本地下载 AC2）、t19（地址栏导航）、t20（对话框链）；t12/t14/t17 补 fixture simulate；t11-t18 全部加 sentinel；新增 `probe-safety-runtime`（13 项）与 `probe-scroll`（3 项）。

### Fixed

- **P0 盲发/错窗口**：`type`/`key` 不再在无快照时退回 desktop；`scroll`/`drag` 透传 `window_id`；指定窗口未匹配 fail-closed；`suspected_noop` 终态失败；`scroll`/`drag` 校验 `snapshot_id`。
- **观察/坐标**：`renderLine` 与结构化 elements 同空间；`cacheSnapshot` 存点击空间；`resolveClickTarget` 检查 TTL；滑行起点减窗口原点；缺 bounds 显式 `screen-physical-px`；overlay 过滤；同 pid 多窗口 `window_id` 优先。
- **投递**：`deliveryFailure` 统一 `ok:false`；L3 重试失败不写“完成”；`ok:true + effect:"refused"` 按拒绝；恢复原前台查 pid；强制前台指针动作前置单次，避免重复点/画。
- **输入**：另存为文件名盲区（`label || value`）修复；部分输入/错字不再被当成功；`inputUnconfirmed` 只拦保存；`set_value` 不暗示已持久化；XAML 对话框不再误导 `foreground`。
- **驱动 0.52**：裸 `screenshot_context_missing` 不再写成“点击完成”；native 截图不再冒充 click capture；capture-only 保留 token；`stale_element_token` 清快照；结构化非零退出当回执值。
- **观察回执**：native/vision 文本补 snapshot id；query 明确“旧动作快照已清除”；跨窗口旧 id 的 mismatch 从 2 次降到 0；密码框值不回显。
- **评测安全**：删除按进程名杀 Notepad/Paint/Office/浏览器；`Open/Close-TestNotepad` 精确标签集/ExpectedTabs/owned 对话框；TabState 隔离；`app_launch`/dirty leftover 如实报告；t04/t06 环境阻塞收敛。
- **其他**：`computer_do` 透传 `data`；`app_launch` 前置失败不再当启动失败；`computer_menu` 只有 confirmed 成功；`clipboard/hover/stop/resume` 不再假成功；轨迹计数不再翻倍；`check_permissions` 30s 缓存。

### Security

- 凭据硬保护是唯一内容级硬拒绝：密码框（结构位 `IsPassword` ∨ `ES_PASSWORD` + 启发式）拒绝 `computer_type`/`computer_set_value`；坐标输入无法预知目标，回执注记。
- 密码框点击回执不再回显明文；观察文本只显示 `值=•••`；Document/AXTextArea 不展示正文。
- 只从环境变量读取 GLM key，不读密钥文件；核心无网络，GLM 兜底会把截图外发到配置端点。
- `PERMISSIONS.md` 补充 `DSH_CU_TRAJECTORY_FILE`/`DSH_POWERSHELL`/`S4_TEMP`/`DSH_TEMP` 与轨迹写文件的例外。

### Verification

- 离线 **26 套 / 646 项检查**；语法 **32/32**；`verify-runtime` **18/18**（0.23.2 + 0.52.13）；`tests/tasks.check.mjs` **323 项**（S1-S4 阶段/脚本/计数/P0 绑定）。
- `verify-runtime` 选窗改为探测候选窗口（要求有可定位 AX 元素），排除 CmdPal/输入法等 0 元素 shell 表面；避免把“无 AX 树”误报为坐标不一致。
- 0.52.13 canary：`live-action` 33/33；driver-shape/modifier/combo/private-drag/from-zoom/native-freshness 全通过；t17 capture-only **29 步 pass**。
- 观察回执修复后：t11 **70 步 pass**（oracle 22/22，`snapshot_mismatch` 0）、t12 **100 步 pass**（oracle 13/13，`snapshot_mismatch` 0）。
- 逐轮详情、失败样本与原始 run id 见 [docs/EVIDENCE.md](docs/EVIDENCE.md)。

## 0.5.6 (2026-09-17)

### Fixed

- **委派的能力降级阶梯（0.5.5 引入的安全相关回归）**：`toolFilter` 在宿主内部是 scoped `tools.restrict()`，其名字校验**只认全局层**；0.5.5 的动态工具面把 19 个工具注册进会话作用域后，`toolFilter` 必然被拒（`tools.restrict() names unknown global tools`）→ 子 agent 不受限（实测它跑了 bash）。旧实现一次丢掉 toolFilter+outputSchema 并只说“已降级”，既不安全也误导（结构化结果其实还能用）。改为**三级阶梯**：全量 → 只丢 toolFilter（保住结构化输出与深度限制）→ 再丢 outputSchema → 全失败则明确报错；每级把**拒绝原因与权限后果**写进回执（“子 agent 拥有与父会话同级的能力”）。README 新增“委派的能力边界”一节，去掉“只能用桌面工具”这一在本机部署上不成立的声明。

## 0.5.5 (2026-09-17)

**动态工具面**（PLAN-meta-tool，拍板 2026-09-17）：诉求不是省 token，而是**避免 20 个工具的 schema 常驻造成的注意力负担**。

### Added

- **两态工具面**：折叠态（默认）只暴露 `computer_do` + 精简版 `screen_observe`；`computer_do({action:'enter'})` 后把另外 19 个工具**注册进该会话自己的 agent 作用域**，`exit` 或“连续 2 次非桌面工具调用”自动收起。工具面重量 **18846 → 3532 字符（−81%）**；展开态的 19 个工具与 v0.5.4 完全一致（细粒度 schema、宿主严格输出校验、未知参数拒发、工具级 guard 全部保留）。机制依据与真机取证见 PLAN-meta-tool §6.2：注册表**按请求**投影，所以展开/回落都在下一请求生效（探针逐步实测：折叠→不可调用、enter→下一请求可调用、exit→unknown tool）。
- `lib/surface.js`（两态状态机 + 作用域注册/dispose + 幂等 + 清单常量）、`tests/surface.mjs`（23 断言：折叠/展开/回落/幂等/作用域隔离/能力兜底/自动回落/清单一致性/注意力预算/锁存/事件接线）。
- `screen_observe` 描述精简化（534→322 字符，参数说明 510→405）：折叠态常驻工具必须轻；**输出 schema 不动**（宿主严格校验要求实现返回的字段都已声明，砍 schema 就得砍返回值）。

### Fixed

- **注册时丢失 schema 投影（加载失败级回归）**：P1-7 结构重构把 `defineTool()` 的返回值丢了，注册的是未投影的原始字面量 → dsh 0.1.5-rc.2 的 `assertSupportedJsonSchema` 拒绝（属性级 `required:true` 不在强制子集里）→ **整棵插件树加载失败**。离线假注册表不做该校验，171 断言全绿也漏掉了；真机探针一次命中。已修，并记入 HANDOFF 硬知识。
- **误订阅 waterfall 事件导致所有工具调用失败**：非桌面活动兜底最初挂 `tools/post-execute`（cordis waterfall，末位参数是 `next`），监听器不调 `next` 返回 undefined → 注册表读 `decision.kind` 崩溃 → 每次调用都报 `Cannot read properties of undefined (reading 'kind')`（探针 6/6 步同一报错）。改用仅观测事件 `tools/result`，并在测试里禁止再订阅 waterfall 事件。

## 0.5.4 (2026-09-17)

**主题**：dsh 0.1.5 大版本适配、点击坐标契约根治（所见即所点）、观察降噪与上下文预算 A–F、eval 评测回归系统（原 S4）、测试与代码结构治理。

### Added

- **observe 降噪**（工作区 PLAN-observe-noise，拍板 2026-09-16）：同一窗口 + 同一模式，且**上次观察后无任何动作**（快照未被消费）时，重复观察回极简回执——`observeDedup: summary`（默认，含“编号:角色”摘要）/ `brief`（单行）/ `off`（每次全量）；新增 `screen_observe(force=true)` 强制全量。判定用严格哈希并忽略时间/行列类噪声（实测：真实 35 元素记事本树 1586→250 字符，**降幅 84%**；brief 单行 95%）。注意本项省的是**上下文 token**，不减少工具调用步数（步速另由提示层“同一快照内无需重复观察”引导）。`maxElements` 默认 500→120（实测常见任务 30-70 个元素）。新增专项测试 `tests/observe.dedup.mjs`（13 断言：AC1 降幅 / AC2 变化必全量 / AC3 force / AC4 动作后必全量 / AC5 off 与 brief / D2 时间噪声）。
- **上下文预算 A–F**（工作区 PLAN-context-budget，拍板 2026-09-16）：A 观察/缩放描述写入成本阶梯（ax < zoom ~200 tok < native ~3K tok）与用途对应；B schema 瘦身 **10176→9486 字符**；C 新增紧凑动作回执 + `verboseReceipts`（正常路径 click 299→~90 字符，不可验证路径仍附明细）；D 树标签 100→48 字符 + 多行折首行；E `app_list` 紧凑化 491→418 字符；F **新增第 20 个工具 `computer_task`**——把一段桌面操作委派给一次性子 agent（`ctx.subagents` + `toolFilter` 限定 19 个桌面工具 + `outputSchema` 强制 {ok,summary,evidence} + `maxDepth=1` + 超时），主上下文只吃一条 ≤400 字符回执，宿主无该能力时回委派配方。新增 `tests/task.tool.mjs`（14 断言）并入 npm test（全库 101 断言）。
- **坐标换算基准元数据**：observe/zoom 输出 `screenOrigin`（= `list_windows` 的 bounds；实测截图与该 bounds 逐像素相同）+ `coordinateSpace`，使“图内像素 × crop.scale + crop 原点 + screenOrigin = 屏幕物理像素”可算（zoom 实测为恒定 1.2× 上采样，裁剪宽 ≤500px）。
- **未知参数拒发**：宿主参数表编译后不含 additionalProperties，参数名写错会被静默忽略并可能回退“z 序最前窗口”（实测踩坑：给 screen_observe 传 `app=` 观察到了别的应用）→ `wrap()` 单点拒绝并列明可接受参数；observe 未指定 window 时结果显式注明“已取最前窗口”。
- **测试面**：`tests/schema.conformance.mjs`（把实现可能返回的每种形态——正常/守卫拒绝/观测降级/驱动错误——对着声明 schema 严格校验；本版收尾时覆盖 20 个工具 / 42 个场景）、`tests/live-action.e2e.mjs`（真桌面动作闭环 + 稳定性循环）、`tests/syntax.check.mjs`（修 `npm run check` 的 Windows glob 失效）。
- **eval 评测回归系统（原 S4）**（仓库 `evals/`）：9 条任务（冒烟 4 + 核心 5）、PS oracle 四件套（setup/oracle/cleanup/simulate）、AC2 双向独立验证、零依赖 CDP runner（`--tier/--max-steps/--pin-model/--pin-effort`）、maintain/stop-stale/hygiene 运维脚本；坐标标定与键盘通道诊断脚本一并入库。

### Fixed

- **结构化拒绝被当成功上报（同类缺陷第三、四处）**：`scroll`/`drag` 此前未识别驱动的 `{refusal:{code}}` 回执，把拒绝当成功上报——与 menu 同一坑。新增 `lib/receipt.js` 把“判拒绝 → 标快照消费 → 出回执”收成唯一出口，新增工具只要走它就不会再漏（`tests/schema.conformance.mjs` 的拒绝形态场景矩阵即是该类的回归网）。
- **坐标契约不一致导致点击整体偏移（根因修复）**：可控探针逐点标定（最小二乘残差 ≤0.55px）测出 `computer_click(x,y)` 的空间是**窗口矩形相对物理像素**（= 窗口截图空间），而 `screen_observe` 元素坐标是**屏幕物理像素**——两者差一个窗口原点向量（本机可达 1906×1166），模型“看到坐标直接点”必然打偏。观察输出已换算到点击空间（截图/元素/点击三者统一），文案与 `coordinateSpace` 同步更正；密码扫描/标记仍用原始屏幕坐标。
- **dsh 0.1.5 严格输出校验下观察工具整次失败**：观测降级回执（`window/elementCount/mode/elements/visualOnly/driverAccess`）未在 output schema 声明 → `screen_zoom`/`screen_observe` 的降级路径报 invalid output（工具等于不可用）。抽出 `DESKTOP_FALLBACK_FIELDS` 供两者共用。
- **驱动结构化拒绝被当成功上报**：`{"refusal":{code,message}}` 回执此前未识别 → `computer_menu` 对 `menu_path_unavailable` 仍回“已调用菜单路径”，模型据此继续下一步。抽出 `lib/engine.js` 统一识别四种拒绝形态（refusal/effect/error/code）。
- **zoom 的脆弱点与比例错误**：zoom 曾为取窗口尺寸做带 UIA 扫描的 `get_window_state`（WinUI 应用 4s 超时会把整次 zoom 拖进桌面降级）→ 改用 `list_windows` 的 bounds（实测其与截图逐像素相同）；scale 曾用 attachments 归一化后的尺寸（会算出错误比例）→ 改用驱动返回的图尺寸，并输出非等比缩放提示。
- **hotkey 的 UIA 加速器超时**不再抛原始引擎错误，改为可执行指引（改用控件点击/稍后重试）——上游 [trycua/cua#3908](https://github.com/trycua/cua/issues/3908)。
- verify-runtime 三处测试脆弱点：Windows 动态 import 需 `file://` URL、驱动自身窗口排除用了不存在的进程名（实际是 `cua-driver.exe`）、工具数断言写死 12-13（现改为下限 + 关键工具在册）。

### Changed（结构治理 P0/P1，2026-09-17）

代码屎山审计后的落地，全部以机械证据收口（parity 逐字节比对或测试断言），不含行为猜测。

- **测试脚手架去重（P0-1）**：新增 `tests/lib/harness.mjs`（临时工作副本 / 可编程驱动桩 / 假 ctx·exec / 与 dsh 严格语义对齐的 schema 校验器 / 断言记录器），`schema.conformance`、`observe.dedup`、`task.tool` 三套测试改为引用，删掉各自复制的 ~90 行脚手架。
- **schema 覆盖 13/20 → 20/20 工具（P0-3）**：22 → 42 场景，补齐 `computer_double_click`/`right_click`/`wait_for`/`hover`/`stop`/`resume`/`computer_task`（后者含结构化成功 / 无结构化 / 宿主无服务三形态），并按驱动真实形态补全“结构化拒绝”（`{refusal:{code}}`）场景矩阵——该矩阵直接暴露并修掉了 Fixed 节里那条 scroll/drag 缺陷。
- **配置接线测试（P0-2）**：新增 `tests/config.plumbing.mjs`——schema 键 ↔ `apply()` 组装的 cfg ↔ 实际读取点三向比对（含 `extremePatterns→extremeRes` 重命名白名单），外加 11 组行为哨兵（maxElements/observeDedup/verboseReceipts/supersession/ttlMs/deliveryMode/allowedApps/extremePatterns/cursorTheme/maxTaskCalls/visionProvider+nativeImage）；观测成本过高的 `passwordScan`/`taskTimeoutMin` 显式登记为静态兜底，不假装测过。
- **删死代码（P0-4）**：`dedupInvalidate`（降噪失效已由“快照消费”闸门覆盖）、`taskCallCount`、`runAction`（被 humanAction 取代后无人调用）。
- **拆超大函数（P1-5）**：`screenObserve`（194 行）→ 目标选择 / 抓树（含补抓与桌面降级短路）/ 结构性密码标记 / 元素映射 / 文本渲染 / 结果封装六个阶段函数；`screenZoom`（106 行）→ 目标解析 / 裁剪钳制 / 整窗回退。单函数 ≤66 行。**29 场景受控桩 parity 逐字节一致**。
- **回执统一（P1-6）**：新增 `lib/receipt.js`（`receipt` / `refusalReceipt` / `settleAction`），点击/双击/右键/输入/按键/滚动/拖拽/菜单全部走同一出口——`scroll`/`drag` 从 JSON 内联改为紧凑回执（与 click 同形），“引擎拒绝”判断从 6 处收敛到 1 处（该类缺陷已在 menu/scroll/drag 三处实际发生过）。
- **注册结构数据化（P1-7）**：四组工具改为返回定义数组的纯数据函数，注册与参数名登记收敛到 `apply()` 单处循环。**20 个工具的工具面 JSON 快照（描述/参数表/输出 schema/render/execute arity）逐字节一致**。如实说明：工具描述与 schema 是内容而非样板，`index.js` 体积基本未变（726→738 行），本项收益是“新增工具 = 加一项数据” + 工具面可机械校验。
- **测试量**：`npm test` 148 断言（原 103）；真桌面闭环 `tests/live-action.e2e.mjs` 3 轮 30/30。

## 0.5.3 (2026-09-06)

**结构性密码检测（Windows）**——PLAN-credential-guard 第二期：凭据硬保护从启发式升级为读取系统真实属性（结构位），补齐“无标签 + 空值”密码框盲区。探针实证关键前提：经典 Win32 `ES_PASSWORD` 样式位在两种 UIA 客户端均映射 `IsPassword=false`，样式位才是系统真值（已作为 follow-up 反馈上游 [#3576](https://github.com/trycua/cua/issues/3576#issuecomment-5554919425)）。

### Added

- **快照新鲜度语义**（PLAN-snapshot-freshness Phase A；REVERSE 逆向三点合流）：失效原因三分类 `[snapshot_expired]`（带快照 id）/`[snapshot_mismatch]`/`[snapshot_consumed]`；`supersession` 配置 off/note/enforce（默认 note：同快照连击附一致性注记不阻断）；动作工具新增可选 `snapshot_id` 显式证据基线参数（7 个 mutate 工具 + observe 输出 schema 增 snapshotId）；unverifiable 动作触发状态可疑注记（干预 P0 降级版，只注记不阻断）。上游需求已提：trycua/cua #3586（树版本+条件请求）、#3587（干预信号）。
- **视觉断言协议（原 S3a）**（PLAN-s3-model-verifier）：A5 实证（可读 PNG 证据上 dsv4fv 数字转述噪声≈0、zoom JPEG 对小字号不可读、模型证据不足时 2/2 诚实拒答、同会话历史回声风险）落为工具描述协议——数字断言逐字双向校验不做编辑距离放宽、文字模糊子串+同义对照、只认本轮新鲜证据、不可读=unknown 不得编造；注入 `screen_observe`/`screen_zoom`/`computer_verify` 描述。零新工具零新权限；独立观察者（原 S3b；screen_assert 工具/裁决）待观察者条件成熟。
- **UIA sidecar**（`tools/uia-password-scan.ps1` + `lib/passwordScan.js`）：`screen_observe` 时遍历目标窗口元素，密码 = `IsPassword`（现代框架 provider）∨ `ES_PASSWORD` 样式位（经典 Win32，`NativeWindowHandle` + `GetWindowLongW` 实测）→ 标记快照 entry → guard **结构位优先**硬拒。失败/超时（3s）自动降级启发式并在结果注记；误差方向安全（坐标错配只会漏标不会误标）。
- `tools/password-probe.ps1` 自包含探针（A6）：WinForms 密码框 + UIA 自扫 + Win32 样式真值三重交叉验证；出货版 sidecar 已对活体探针窗口端到端命中（无标签空值密码框，count=1）。

### Changed

- Config 新增 `passwordScan: 'auto' | 'off'`（默认 auto；off = 零 spawn，凭据保护退回启发式）。权限面新增 powershell 固定 argv spawn（随包脚本、只读、无网络），PERMISSIONS/summary/命令清单如实更新；承诺矩阵 Windows 凭据行升级为「结构位」。

### Fixed

- **结构密码标记坐标系错误**（A6 运行时端到端发现，2026-09-06）：`markElementsFromScan` 按“元素中心=窗口本地 + 原点换算”旧假设设计，而 cua-driver 0.23.2 的 frame 与 sidecar rect 同为**屏幕锚定物理像素**（同一密码框两套独立系统读数逐像素相等，探针 E2E 实证）——原点换算使标记整体偏移一个窗口原点向量，实测**标错相邻元素**（真密码框漏标 → guard 放行；上方普通框误标 → 误拒）。改为屏幕坐标直配，废弃双原点候选。sidecar 由 node 派生继承 DPI 感知返回物理 px（bash 直跑探针得逻辑 px，仅影响独立实验，部署路径一致）。E2E 9/9：注记/guard 硬拒/零误拒/sidecar 时延 1.4-1.6s/crop 元数据全通过。

## 0.5.2 (2026-09-06)

**Windows 凭据硬保护静默失效根治**（规格 PLAN-credential-guard；发现于 dsv4fv 定位实验真值交叉检查）。

### Fixed

- **凭据硬保护在 Windows 上静默失效**：cua-driver 元素投影按平台原生命名 role（Windows = UIA 原生 `Edit/Button/…`，无 AX 前缀）且无密码标志位，guard 匹配 macOS AX 命名（`AXSecureTextField`）在 Windows 上永假——密码框检测整体失效且无任何注记。
- 新增 `lib/roles.js` 跨平台角色语义层（单一出口）：密码**三态判定** `isPasswordCandidate`（结构化 AX 角色 ∪ Windows 启发式：文本输入类角色 × 密码词/掩码值，'显示密码'按钮等非输入类仅注记不硬拒）、`isActionableRole` 跨平台集合（**Windows 纯图标无标签按钮恢复编号**；AXSecureTextField 原遗漏补齐）。

### Changed

- 快照 entry 增加 `value` 字段（掩码判定数据源；`label` 不再合并 value）；`ROLE_SHORT` 补 Windows UIA 中文映射（Button→按钮 等）。

### Security

- PERMISSIONS.md 新增**「承诺验证矩阵」**（承诺 × 平台 × 验证载体 × 状态）——安全承诺自此按平台实测，杜绝“代码看起来对”式声明。
- 上游契约缺口已提回：[trycua/cua#3576](https://github.com/trycua/cua/issues/3576)（请求元素投影增加 `is_password`）；补齐前 Windows 保护以启发式运行，误报面与语义见 PLAN-credential-guard §5/§6。

## 0.5.1 (2026-09-06)

结构与复杂度优化（纯结构重构，**零行为变化**——19 工具注册面经 parity 脚本逐字段验证一致）。

### Changed

- **index.js `apply()` 384 → 44 行**：19 个工具注册拆为模块级三组工厂 `registerObserveTools` / `registerActionTools` / `registerOpsTools`（apply 只剩配置装配 + 会话初始化 + wrap + 三次调用）。
- **observe.js `screenObserve` 188 → 117 行**：抽出 `missingTreeFallback`（补抓判定）、`cacheSnapshot`（快照缓存）、`resolveObserveMode`（native/vision/ax 模式决策与降级链）三个纯函数。
- **图片持久化收敛**：新增 `lib/attach.js saveImageAttachment` 统一出口，5 处 `attachments.saveImage` + 输出块装配调用点归一（尺寸回退语义逐点保留）。

### Security

- **权限面修正**：`vision.js loadKey` 移除家目录密钥文件扫描（`~/.zhipu-key` 等，上游继承的死代码），仅保留 `ZHIPU_API_KEY` / `GLM_API_KEY` 环境变量；PERMISSIONS.md / package.json / docs/store-evidence.md 如实声明（凭据信号从“未命中”改为“轻微命中（可选）”）。

## 0.5.0 (2026-09-06)

工具改进包（规格 PLAN-tools-v0.5，拍板：D1 独立工具 / D2 锁存+resume / D3 hover 入包）。12 → **19 工具**。

### Added

- **`computer_verify`**：确定性验证——driver `verify_state` 包装，1-8 条结构化谓词（element: role/label_contains × exists/enabled/selected/value_equals；window: exists/bounds±tolerance）AND 求值；satisfied / unsatisfied / **unknown**（unknown 永不视为成功，fail-closed）；可选截图证据。
- **`computer_wait_for`**：谓词轮询等待，满足即返回（含等待时长/次数），超时结构化失败（不伪装成功）——替代盲等。
- **`computer_clipboard`**：剪贴板读写；`write` + `ctrl+v` 组成可靠“粘贴流”。
- **`computer_menu`**：菜单路径直调（driver `invoke_menu`，fail-closed，绝不回退像素）。
- **`computer_hover`**（实验性）：移动虚拟光标；`real=true` 移动真实 OS 指针（scope=desktop）。真实 hover 效果取决于应用，未验证。
- **`computer_stop` / `computer_resume`**：强杀开关——stop 结束驱动会话 + 清观察快照 + **锁存全部桌面操作**（观察/动作/应用一律拒绝）；resume 唯一解锁路径并预热会话。验证工作流（原 S3）的确定性半边就此补齐。

### Security

- 锁存闸门位于守卫之前（锁存优先级最高）；stop/resume 均带审计注记；凭据硬保护与极危注记不受影响。

## 0.4.1 (2026-09-05)

依据 dsv4fv 像素定位实验（SURVEY 附录A：整窗裸定位 median>300px、先验驱动的布局重建、目标主导小裁剪 13-80px）落地像素定位修订（原 S2）。

### Added

- **`screen_zoom` 定位原语**：结果新增结构化 `crop` 元数据（原点 x/y、尺寸 w/h、换算比例 scale），结果文本给出换算公式（图内坐标 × scale + crop.x/y = 整窗截图像素）——支撑树空/像素目标的“裁剪 → 语义确认 → 换算 → 点击”定位环。

### Changed

- `screen_zoom` 工具描述改写为双用法（放大细看 / 定位环），并写明“整窗裸定位不可依赖、裁剪务必让目标占画面主导”的实验结论。

## 0.4.0 (2026-09-05)

**安全立场切换：无感自治**——不追求极致安全；在“后台优先 + 升级链 + 恢复原前台 + 审计注记”底座上做到“易用无感、自动提权、极危敏感警告、仅作基本兜底”（规格见 PLAN-usability-first）。

### Removed

- **危险词审批网关**：`computer_*` 动作不再向用户征询（零打断）；`guard()` 不再依赖 approval 服务，插件 `inject` 移除 `approval`。密码框 `click` 由“审批”改为“放行 + 凭据注记”。
- **`permissionMode` 配置**（三档坍缩）：观测降级链（桌面级采集兜底 / `visualOnly` 标注 / `driverAccess` 权限面探测）**常开**，不再受模式开关控制。

### Changed

- **默认值翻转**：`deliveryMode` 默认 `auto`（原 `background`——后台不可用自动升级并恢复原前台）；快照 `ttlMs` 默认 `60000`（原 `30000`）。
- 极危注记层扩展位落为配置 `extremePatterns`（正则源数组，默认空 = 零差异），命中元素标签时在结果附加警告注记、不阻断。

### Security

- 凭据硬保护不变且为唯一硬拒绝：密码框（AXSecureTextField 等）`computer_type` 依旧直接拒绝自动输入。
- 兜底护栏不变：`allowedApps` 区域白名单、快照 TTL、无快照拒绝、engineRefusal 拦截、三级链恢复原前台、全量投递注记（归因审计）。

## 0.3.0 (2026-09-05)

基于上游 `07477f4` 的维护分支（Windows 深度实测）。

### Fixed

- `get_window_state`：AX 模式非降级路径返回 `image: null` 时触发宿主 schema 校验失败（`"value.image" must be an object`）——`image` 字段现仅在 native 模式输出。
- `resolveBin`：新增 cua-driver 官方安装器默认位置 `~/.cua-driver/packages/current/` 探测（此前无 PATH 环境直接 ENOENT）。
- `computer_type` / `computer_key`：引擎拒绝结构不再伪装成功（`ok: false` + 拒绝原因）。
- `diff`/观测类示例脚本：`New-Object System.Drawing.Bitmap($var)` 在 `-File` 模式下产生 String 伪装（假阳性断言）的根因说明与类型断言范例。

### Added

- **组合键 hotkey 通道**：`computer_key` 组合键改走 driver `hotkey`（目标感知派发）——XAML/WinUI/UWP 目标自动匹配 UIA `AcceleratorKey`（无焦点窃取、无需系统输入队列）；无修饰键维持 `press_key`（PostMessage 后台）。
- **`permissionMode`**（默认 `standard`）：`full-access` 观测失败自动降级桌面级采集（视觉仅读）+ AX 空树 `visualOnly` 标注 + `driverAccess` 驱动权限面探测；`unrestricted` 额外放行危险词审批（密码框保护与白名单不受影响）。
- **`deliveryMode`**（默认 `background`）：三级投递升级链——background → foreground（驱动自带激活+恢复）→ `bring_to_front`（AttachThreadInput 绕 Windows 前台锁）→ 重试 → 恢复原前台；工具级 `foreground: true` 单次覆盖。
- **`unverifiable` 回执注记**：引擎仅返回投递回执时显式标注「未验证目标响应」，不再伪装成功。

### Security

- 密码框保护、`allowedApps` 区域白名单、快照 TTL、无快照拒绝等护栏在所有模式下保持不变（`unrestricted` 仅放行危险词审批一项）。
