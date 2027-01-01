# COMPATIBILITY — 兼容性矩阵

> 目的：一张表看清 Node、dsh、驱动、OS、模型的“已实测/理论支持/支持/预期/未验证”状态，以及驱动兼容层与传输形态的边界。
> 读者：部署者、集成者、升级审查者、维护者。
> 状态：当前实现｜最后核对 2027-01-01（当前 main 版本 **0.10.0** 正式版已发布（v0.10.0），对应 dsh **`0.4.0-rc.1`**（官方 CU `0.4.0-rc.1`）；cua-driver 默认基线 0.87.0，见 EVIDENCE §105；全量对比 n=1/n=3 见 EVIDENCE §136，发布门禁/记录见 §137；上一正式版 0.9.0，历史 dev 预发布 0.10.0-dev.0；2026-12-27 完成官方 CU 差异审计、作用链路核对与基础测试（EVIDENCE §81）；2026-12-24 alpha.1 迁移/基础验证/官方 CU 对比见 EVIDENCE §77–§79；0.9.0 的 rc.3 兼容/C28/C23 与 rc.5 历史核对见 EVIDENCE §63–§76）。
> 相关文档：[DRIVER-SDK](DRIVER-SDK.md) · [INSTALL](INSTALL.md) · [WINDOWS](WINDOWS.md) · [PTC](PTC.md) · [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md) · [VERIFICATION](../VERIFICATION.md) · [EVIDENCE](EVIDENCE.md)。

## 1. 支持级别

| 级别 | 含义 |
|---|---|
| **已实测** | 在本仓库真机/真实驱动上跑过，有日期化证据 |
| **理论支持** | 未逐版真机实测的中间/补丁版本，按能力阈值与已实测代表版本行为推断支持；不承诺逐版真机验证，发现偏差再补代表版本与阈值 |
| **支持** | 代码路径存在且离线测试覆盖，但没有当前版本的真机证据 |
| **预期** | 按发布说明/代码形态推断，未验证；不要据此承诺 |
| **未验证** | 没有证据，也没有代码路径保证 |

## 2. 总矩阵

| 依赖/平台 | 版本 | 级别 | 说明 |
|---|---|---|---|
| Node.js | `>=22.18.0` | 已实测 | `engines` 与 `dsh.compatibility.node`；CI 目标 Node 22；2026-12-15 本机证据为 Node 24.22.3，离线测试与真机均通过 |
| dsh | `0.4.0-rc.1` | 已实测（当前基线） | 兼容范围 `>=0.2.2-rc.1 <0.4.0-0 \|\| >=0.4.0-alpha.1 <0.5.0-0`（semver 覆盖 0.4.0-rc.1）；2026-12-27 官方 CU 0.4.0-rc.1 差异审计、链路核对与基础验证：离线 42/1507、`release-live` 81/81、`verify-runtime` MCP+CLI 18/18、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13 / task 6/6（EVIDENCE §81）；宿主 Cordis 4.3.0 / dsh-tools 0.4.0-rc.1 / schemastery 3.21.0；官方 CU 变化见 §3.3；未重跑全量 oracle/perf/完整对比/真实模型 A/B（最近完整记录为 rc.3/alpha.1，EVIDENCE §63–§79） |
| dsh | `0.4.0-alpha.1` | 已实测（历史基线） | 兼容范围同左；2026-12-24 alpha.1 大版本核对与基础验证：离线 42/1507、`release-live` 81/81、CLI `verify-runtime` 18/18、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13 / task 6/6（EVIDENCE §77）；systemInput/PTC normalized/外部输入探针与官方 CU alpha.1 对比复跑见 §78/§79；当前基线已升至 rc.1 |
| dsh | `0.3.0-rc.5` | 已实测（历史基线） | 兼容范围 `>=0.2.2-rc.1 <0.4.0-0`；2026-12-24 小版本升级核对与基础验证：离线 41/1440、`release-live` 81/81、CLI `verify-runtime` 18/18、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13（EVIDENCE §76）；rc.3 → rc.5 仅 shell 工具 description 可选与终端 UI 显示修复，无宿主 API 变化；官方 CU 无 JS/API 变化，仅 native helper 重建/重签 |
| dsh | `0.3.0-rc.3` | 已实测（历史基线） | 兼容范围 `>=0.2.2-rc.1 <0.4.0-0`；npm latest 2026-12-16；离线 41/1440、`verify-runtime` 18/18（MCP+CLI）、`live-action` 33/33、`probe-safety-runtime` 13/13、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13、全量 oracle 40/41 + t13 SKIP、S4 16/17 + t13 SKIP、perf 72/72（EVIDENCE §63）；详见 §1.3；rc.3 → rc.5/alpha.1 差异见 §76/§77 |
| dsh | `0.3.0-rc.2` | 已实测（历史基线） | 兼容范围 `>=0.2.2-rc.1 <0.4.0-0`；0.3 的 `ctx.tools.register` 无 `when`，PTC 门控走 `AgentToolRegistry`；2026-12-15 rc.2 差异审计与基础验证通过（EVIDENCE §51） |
| dsh | `0.2.2-rc.1` / `rc.5` | 支持（兼容路径） | 0.2.2 走 `register(def,{when})`；离线与真实宿主降级路径覆盖，0.3/0.4 不再使用该选项 |
| `@deepseek-ai/dsh-tools` | `0.4.0-rc.1` | 已实测（当前基线） | peer `>=0.2.2-rc.1 <0.4.0-0 \|\| >=0.4.0-alpha.1 <0.5.0-0`；devDependencies 固定 `0.4.0-rc.1`；`defineTool`/`AgentToolRegistry`/`include`/`ToolStep` 沿用（alpha.1→rc.1 仅类型声明迁移）；EVIDENCE §81 |
| `@deepseek-ai/dsh-tools` | `0.4.0-alpha.1` | 已实测（历史基线） | peer 范围同左；当时 devDependencies 固定 `0.4.0-alpha.1`；alpha 兼容验证（EVIDENCE §77） |
| `@deepseek-ai/dsh-tools` | `0.3.0-rc.5` | 已实测（历史基线） | peer 旧范围 `>=0.2.2-rc.1 <0.4.0-0`；devDependencies 当时固定 `0.3.0-rc.5`；rc.3 → rc.5 包内容仅 `package.json` 版本变化（EVIDENCE §76） |
| `@deepseek-ai/schemastery` | `3.21.0` | 已实测（当前基线） | peer `>=3.19.0 <4`；devDependencies 固定 `3.21.0`；随 dsh 0.4.0-rc.1 引入（3.20.2-alpha.3 为 alpha.1 历史基线） |
| cua-driver | `0.23.2` | 已实测（历史基线） | 旧请求/响应形态；无 `mcp` 子命令 → transport 回退每次固定 argv `call`；像素缩放不能整窗；modifier drag 不读取（走私有） |
| cua-driver | `0.52.13` | 已实测（兼容基线，非默认） | 默认 markdown、session 归属、capture-only、原生 modifier drag、公开 `mcp --socket` 持久 stdio（Windows 默认 transport）、`hold_ms` schema 拒绝；2026-12-29 起默认切到 0.87.0，0.52.13 保留为兼容/回退基线 |
| cua-driver | `0.53.1` / `0.70.0` / `0.77.0` | 已实测（代表版本） | 旧工具面（hotkey/move_cursor/zoom/verify_state/set_agent_cursor_theme 可用）；0.79 前 MCP 允许并发 id 配对：三版本 `default` 1 轮 12/12 PASS、hover/verify/hotkey 烟测通过（EVIDENCE §102） |
| cua-driver | `0.79.0`–`0.85.x` | 已实测（0.85.0 代表；0.79 起需串行） | 旧工具面 + 0.79 起 MCP `tools/call` busy 门禁（0.77/0.78 无，0.79 源码新增；插件 `serializeMcp` 从 0.79.0 启用）；0.85.0 `default` 12/12、`verify-runtime` 18/18、`background_text` 3/3（0.85+ 需 `type_text` 前台预激活） |
| cua-driver | `0.86.0` | 已实测（过渡工具面） | 0.86 breaking：移除 `hotkey/move_cursor/zoom/set_agent_cursor_theme` 等旧工具，保留 `verify_state`，无 `hover`，`get_window_state` 无 `screenshot_format`；插件：MCP 串行、`press_key+modifiers` 映射、本地裁剪 `zoom`（不带 `screenshot_format`）、`type_text` 预激活、`hover` 明确 `[hover_unavailable]`；`default` 12/12、`verify-runtime` 18/18、from_zoom/background_text 3/3 通过（EVIDENCE §102） |
| cua-driver | `0.87.0` | 已实测（默认驱动基线，2026-12-29 起） | 工具面：移除 `zoom/verify_state/move_cursor/hotkey`、新增 `hover` 与 `screenshot_format`；适配层完成 MCP 串行化、CLI `--socket`、`hotkey→press_key`、`move_cursor→hover`、`zoom` 本地流式 PNG 裁剪 + `from_zoom` 1:1 映射、`verify_state` 本地只读谓词等价（含 `untrusted_source`/可选 `null` 字段语义；独立 session 不替换快照 token、stop/dispose 收尾）、`foreground_changed/background_occluded` 归一化、`bring_to_front` 十六进制 HWND 归一化、`type_text` 前台预激活、`paste` 400ms 沉降；3 轮 72 项全矩阵 **72/72 PASS**、`verify-runtime` 18/18、`probe-safety-runtime` 13/13、from_zoom/verify 会话真机通过（[EVIDENCE](EVIDENCE.md) §97/§98/§101/§102/§104）；**2026-12-29 升默认门禁**：`release-live` 81/81、CLI `verify-runtime` 18/18、oracle 40/41 + t13 SKIP、L1 插件 17/17（51/51）、L2 真实模型对比（见 EVIDENCE §105）；默认安装已切换（`packages/current`→0.87.0） |
| cua-driver | 未逐个实测的中间/补丁版本 | 理论支持（未逐版实测） | 兼容区间内未逐一真机测试的版本（含 0.53–0.85 区间内未列出的补丁版）按 §4.3 能力阈值与代表版本行为推断支持，不等同于已实测；不再逐补丁版安排真机测试（EVIDENCE §103） |
| Windows 10/11 x64 | 11 深度实测 | 已实测 | 前台锁、UIPI、XAML/WinUI、结构密码扫描、DPI；Windows 10 路径同源但未单独回归 |
| macOS | — | 未验证 | 仅 0.1–0.2 有基础路径记录；近期未回归；需 Accessibility/Screen Recording |
| Linux | — | 未验证 | 桌面/accessibility 栈差异大；不在承诺范围 |
| 模型 image 输入 | 由 route 声明 | 已实测 | `native`/`screen_zoom` 要求 `inputModalities` 含 `image` |
| 模型工具调用 | 宿主要求 | 已实测 | 没有工具调用能力的模型无法使用 |

## 3. dsh 契约（0.2.2 / 0.3 / 0.4）

| 契约 | 事实 | 插件处理 | 状态 |
|---|---|---|---|
| `defineTool` | 作者面 schema 投影为宿主强制子集 | 只用返回值注册；直接传字面量会导致整树加载失败 | ✅ |
| 输出 schema | `additionalProperties:false` 严格校验 | 所有工具声明 output；降级字段也声明 | ✅ |
| 参数校验 | `defineTool` 先校验，`wrap()` 再拒绝未知键 | 双重校验；未知参数附纠正提示 | ✅ |
| 工具注册 | 全局/作用域；`run_code` 保留名 | 只注册可见子集；隐藏工具经 dispatcher | ✅ |
| `ToolRunContext` | `agent`/`signal`/`deferContext`/`concludeTurn` | 只读 `agent`/`signal`；按 Agent 隔离 RuntimeState | ✅ |
| attachments | `maxImageDimension`/`maxImagePixels`/`saveImage` | native/zoom 判定覆盖；PTC 截图走同一附件服务 | ✅ |
| llm | `resolveModelInfo`/`stream` | native/vision 真机通过 | ✅ |
| subagents | `startActivation(spec)` 扁平 spec | `delivery:'caller'`；结果映射；旧宿主 `outputSchema` 降级；0.4 alpha 从最终 `output` 文本解析 JSON 并标注未经 schema 校验 | ✅ 离线 + alpha host task 6/6（EVIDENCE §77） |
| `toolFilter` | 0.2.2 没有 | 不假装限制；回执写“同级能力”；严格限制用宿主 Agent Preset | ✅ 明确限制 |
| PTC / `run_code` | SDK 只绑定可见工具 | 隐藏工具走 `tools.computer_do`；`ptcBridge:on` 时 PTC preset 额外有 `computer_cua` 对象层（非 provider） | ✅ 离线 1507 项；0.3/0.4 Web 门控与 PTC 下一步 SDK host 探针实测（Standard 无 `computer_cua`；PTC 工具声明含 `computer_cua`/`run_code`） |
| Web runner | 基于 0.1.5 UI，0.2.2 失效 | `evals/run.mjs` 默认拒绝，指向 `headless-run.mjs` | ⛔ 退役 |

### 3.1 dsh 0.3 契约与差异

| 契约 | 0.3 事实 | 插件处理 | 状态 |
|---|---|---|---|
| 工具注册 | `ctx.tools.register(tool)` 只接受一个参数；按 Agent 的工具用 `AgentToolRegistry` + `ctx.tools.include()` | 0.3 走 `AgentToolRegistry`：`computer_cua` 按 preset 增删；`surfaceMode=expand` 时 23 个原生工具进入同一 per-Agent 注册表，`agent/created` 与 `session/event: agent-preset/selected` 时 `set(agent,names)`；0.2.2 保留 `{when}`（`expand` 降级 dispatcher） | ✅ 离线 + Web 门控 + dynamic-surface 用例 |
| `defineTool` | 参数/输出 schema 投影保留；0.3+ 的 `ToolDefinition` 必带 canonical `output` | 现有定义全部经 `defineTool` 返回值注册；`assertSupportedJsonSchema` 通过 | ✅ 离线 1507 项全过 |
| PTC `run_code` | TypeScript REPL；不支持顶层 `return`；用 `inspect(...)` 展示值；`console` 不可用 | 对象层 facade 不变；提示/文档改用 `inspect`，不再示例 `console.log` | ✅ 代码；文档已迁移 |
| `systemPrompt` | `section()` / `getSectionOrder()` 保留 | `ptc-cua` 段继续注册 | ✅ 0.3 Web 系统提示可见 |
| attachments / llm / subagents | `saveImage`/`imageLimits`、`resolveModelInfo`/`stream`、`startActivation` 保留 | 无行为改动 | ✅ 类型与运行时核对 |
| 工具更新协议 | `ToolUpdate`（`addition-only`/`in-history`）、`deferLoading`、Session 的 `tool-addition`/`tool-removal`、`ToolHistory`；`deepseek-flash` 默认 `addition-only`，`deepseek-v4-pro` 默认未声明；`AgentToolRegistry`/`ToolStep` 按步骤冻结声明 | 0.7.0 提供 opt-in `surfaceMode=expand`（仅 0.3）：初始 2 个稳定入口，`computer_do({action:"expand", groups?})` 按组追加（只增不减、幂等、per-Agent、下一步生效；不自动回落）；默认仍 `dispatcher`。机制、分组与验证计划见 [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md) | ✅ 离线 dynamic-surface + 真实 dsh 0.3.0-rc.1/rc.2 mock-provider host 探针（tool-addition、`toolHistory` 重启/fork、PTC 下一步 SDK、0.2.2 降级，EVIDENCE §47/§51）+ opencode-go/deepseek-v4.1-flash 3×3 实测 9/9 pass（fallback 路由，无重复收益、保持 opt-in，EVIDENCE §49）；2026-12-16 probe 已支持官方 deepseek-official 路由/多模型/轻重任务/wire 捕获；1 轮 flash smoke 因官方 API QUOTA ENV，未有有效模型结果（EVIDENCE §65），主路由仍待复跑 |
### 3.2 dsh 0.4.0-alpha.1 适配

| 契约 | 0.4 alpha 事实 | 插件处理 | 状态 |
|---|---|---|---|
| 版本/依赖门槛 | `<0.4.0-0` 按 semver 不匹配 prerelease `0.4.0-alpha.1`；宿主 runtime 为 Cordis `4.2.2-alpha.3` / dsh-tools `0.4.0-alpha.1` / schemastery `3.20.2-alpha.3` | `engines.dsh` 与 peer 显式扩为 `>=0.2.2-rc.1 <0.4.0-0 \|\| >=0.4.0-alpha.1 <0.5.0-0`；devDeps/lockfile/tests/facts 同步 | ✅ 依赖树 20 包 + 离线 42/1507（EVIDENCE §77/§78） |
| Cordis 事件/服务键 | 关联服务键改用 `:`；`ctx.on/once` 第三参为 `EventOptions` 对象，不再支持布尔 `prepend` | 插件只使用简单服务名（`tools`/`llm`/`subagents`/`userQuestions` 等）且无布尔第三参；无需改名 | ✅ 宿主探针加载/事件/dynamic-surface |
| 工具注册/PTC | `defineTool`、`AgentToolRegistry`、`ctx.tools.register/include`、`ToolStep`、`PtcToolRegistry` 保留；PTC 新增沙箱提权协议 | `surfaceMode=dispatcher/hybrid/expand` 与 `ptcBridge` 逻辑不变；`systemPrompt.section({name,order,text})` 保留 | ✅ restart 12/12、fork 10/10、ptc 8/8、rc3 13/13（EVIDENCE §77） |
| Subagent 结果 | 移除 `outputSchema` 与 `result.structured`；返回 `{output, stopReason, diagnostic?}`；`parentAgentOptionsForDelegation` 移除；spawn/fork provider 保留 | `computer_task` 第一次仍按旧契约发送 `outputSchema`；若结果无 `structured`，仅解析完整/围栏 JSON 文本，失败仍报未结构化；回执标注“未经宿主 schema 校验”与同级能力说明 | ✅ unit T11 + 真实 host task 6/6（EVIDENCE §77） |
| Session/workspace/UI 大改 | workspace v3 environment、schedule/webhook workspaceId、JobRegistry.detach、newFilePreview 移除、auxiliary-model 等属宿主/UI 变更 | 本插件不读写 workspace/schedule 存储、不引用 presentation 包；`Session.toolHistory()`/`session/fork` RPC 在宿主探针中验证 | ✅ restart/fork host 探针通过 |
| 官方 CU 0.4 API | `relative` → `normalized`；新增 `mouseMove([dx,dy],{moveBy:true})` 相对位移；系统输入默认开启、`requireSystemInputApproval` 默认 true、`simulateUserInput` 默认 false；animations `agent/paused`/`agent/resumed`；MCP 严格 elicitation；Windows/macOS native helper 重建 | 插件自有的 `computer_click(relative:true)` 等工具协议保持不变；官方 CU 对比探针的 official 臂改用 `normalized:true`；插件与官方 provider 仍可共存/关闭（`ui-cua.enabled:false` hybrid） | ✅ rc3 host 探针 13/13；官方对比探针代码已改（未在 alpha.1 跑真机对比）；官方 skill/MCP/helper 细节见 EVIDENCE §77 |

### 3.3 dsh 0.4.0-rc.1 适配（官方 CU 0.4.0-rc.1）

| 契约 | rc.1 事实 | 插件处理 | 状态 |
|---|---|---|---|
| 版本/依赖门槛 | `0.4.0-rc.1` 被既有范围 `>=0.4.0-alpha.1 <0.5.0-0` 覆盖；宿主 runtime 为 Cordis `4.3.0` / dsh-tools `0.4.0-rc.1` / schemastery `3.21.0` | 范围不变；devDependencies/lockfile/`tests/package-manifest.test.mjs`/`tests/docs.facts.json` 升到 rc.1/3.21.0/2026-12-27 | ✅ 依赖树 20 包（Cordis 4.3.0）+ 离线 42/1507（EVIDENCE §81） |
| Cordis 4.3.0 | 新增 `ctx.std` namespace 访问器、Fiber `signal`/`task()` 生命周期；既有服务/事件 API 保持 | 插件只用简单服务名与已有 `ctx.on`/`inject`/`tools` API，无迁移动作 | ✅ host 探针 restart/fork/ptc/rc3/task 全过 |
| Host 其他变化 | `dsh-subagent` fork 继承截至最新父事件（排除进行中 step/tool batch）、`workspace/session-stop` 改 `sessionIds` 并 dispose stopped activations；`dsh-tools`/`dsh-user-questions`/`dsh-user-approval`/`dsh-tool-registry-ptc` 仅类型声明迁移（`@deepseek-ai/dsh-llm/types`）；`dsh-attachment` 新增可选 `coordinateSpace`；`timer`→`std:timer`、`agentLoop.create`→`ctx.agents.create`、`dsh-ptc-runtime-node` 移除 `executionMode`/`scriptPersistence`/`replScoped` | 插件不使用被移除 API/事件；`computer_task` 的 `startActivation` spec 未变，真实宿主 task 6/6 通过；`attachments.saveImage` 兼容可选 `coordinateSpace` | ✅ 离线 + host 探针（EVIDENCE §81） |
| 官方 CU 0.4.0-rc.1 | alpha.2 主体：`progressiveDisclosure` 默认 true（`skills`+`skill` 可用时系统提示只留短指引，API 参考+平台规则经 `computer-use` skill 按需披露）、`cuaPrograms.registerExtension()` 扩展点、预构建 helper 选择（`selection.json`/`NATIVE_HELPER_*`，`buildTimeoutMs`/`sourceSigning` 无效，跳过构建不注册）、PTC 配置收敛（`ptcConfiguration()` 仅 `{persistent}`、`enablePersistentPtc()` 失败码）、Windows 内置 `dsh-app-cast-helper.exe`（sdk 0.2.5）+ `cuaAppCastHelperPath`、鼠标消息坐标按窗口所在显示器 DPI 换算（多显示器临界状态限制）；alpha.3 仅 CSS/类型；rc.1 仅版本/依赖 + helper 重建；`protocol.ts`/`guidance.ts`/系统输入默认值/MCP/animations 未变 | 插件不消费官方 JS 包/工具 schema；`progressiveDisclosure` 只影响官方 L2 对比口径（后续重跑需明确 overlay 配置）；对比探针递归复制 helper 目录兼容新增 app-cast 载荷；官方臂 rc.1 只读/后台冒烟 3/3 PASS，前台系统输入 3 例因 T3 Code 前台锁 `FOREGROUND_DENIED` 记环境（EVIDENCE §81） | ✅ 官方只读/后台冒烟 3/3；插件 coordinate_click/scroll/drag 3/3；完整 L1/L2 未在 rc.1 重跑 |
| status 冲突提示 | 官方默认仍 `blockSystemInput=false`、`requireSystemInputApproval=true`、`simulateUserInput=false` | 提示文案改为 `0.4.0-alpha.1 起（含 0.4.0-rc.1）`；`tests/policy.test.mjs` I9 同步 | ✅ 离线 + rc3 host 探针命中 |

## 4. cua-driver 兼容层

所有驱动 I/O 经 `lib/driver/`；`lib/cua.js` 是 facade。详见 [DRIVER-SDK](DRIVER-SDK.md)。

### 4.1 传输形态：持久 MCP 与 CLI 回退

| 条件 | 行为 |
|---|---|
| Windows 且驱动支持 `mcp --socket`（0.52+ 实测） | 默认启动持久 `cua-driver mcp --socket \\.\pipe\cua-driver` stdio JSON-RPC；`initialize` → `notifications/initialized` → `tools/call`；id 并发配对；per-call 超时 kill/reset；`structuredContent` 与 `content[type=image]` 归一化为 CLI 形态 |
| 旧驱动（无 `mcp` 子命令）或 MCP 初始化/握手失败 | 自动回退固定 argv `cua-driver call <tool> <json>` 并记忆；CLI 路径每次调用一个子进程；真实初始化失败仍回落 CLI |
| `CUA_DRIVER_TRANSPORT=cli` | 强制每次固定 argv `call`（测试/排障/旧驱动） |
| `CUA_DRIVER_TRANSPORT=mcp` | 在支持的平台强制 MCP；初始化失败仍按上述规则回退 CLI |
| 非 Windows | 默认 CLI transport |
| 显式 `stop()` / dispose（`computer_stop` 的 `end_session` 之后、apply、卸载） | 结算 pending start、清理 readiness timer、generation 保护、reject pending/inflight；stop 产生的错误不置 `disabled`、不触发 CLI 回退；下一次 `resume` 或驱动调用重新握手 |
| 版本/状态探测 | 始终一次性 CLI `cua-driver --version` / `status`（`runOnce`），不常驻 |

`CUA_DRIVER_SOCKET` 可覆盖命名管道端点；`CUA_SESSION` 默认按进程生成 `dsh-win-computer-use-<pid>`，MCP 与 CLI 共用。

### 4.2 能力标志

| 标志 | 0.23.2 | 0.52.13 | 0.53 | 消费点 |
|---|---|---|---|---|
| `treeFormat` | ✅ | ✅（默认 markdown，必须显式） | ✅ | `mapRequest` |
| `flatWindow` | ❌ | ✅ | ✅ | 元数据标志，运行时未消费 |
| `screenshotFrame` | ❌ | ❌ | ✅（0.53 起；0.87 不设） | 元数据标志，运行时未消费 |
| `dragModifier` | ❌ | ✅ | ✅ | drag 引擎选择 |
| `pointerCapture` | ❌ | ✅ | ✅ | 像素动作预检 |
| `captureOnly` | ❌ | ✅ | ✅ | capture 读形态 |
| `moveCursorScreen` | ❌ | ✅ | ✅ | hover/滑行坐标（0.86+ false） |
| `frameSpace` | `screen` | `screen` | 首次响应校准 | `normalizeElement` |
| `clickHold` | ❌（已知版本为 false） | ❌（schema 不接受 `hold_ms`） | 预期（未知版本学习） | `hold_ms` 选项诊断 |
| `zoomMime` | ✅ | ✅ | ✅ | 元数据，运行时未消费 |

> `flatWindow`/`screenshotFrame`/`zoomMime` 当前只写入能力信息，不被运行时分支读取；不要把它们当行为开关。`hold_ms` 已知版本返回 `[click_hold_unavailable]`（工具错误码 `CLICK_HOLD_UNAVAILABLE`；PTC 侧映射为 `CAPABILITY_OPTION_UNAVAILABLE`），不会退化为普通点击。

行为能力标志（按版本推断 + 自适应）：`serializeMcp`（0.79+ 串行 MCP `tools/call`）、`typeTextPreflight`（0.85+ 前台 `type_text` 先 `bring_to_front`，规避激活丢首字符）、`hotkeyTool`/`moveCursorTool`/`zoomTool`/`cursorThemeTool`（<0.86 为 true；0.86+ 移除对应旧工具）、`hoverTool`/`screenshotFormatArg`/`v087`（0.87+）、`verifyStateTool`（<0.87 true，0.87+ 改本地只读等价）。详细映射见 [DRIVER-SDK](DRIVER-SDK.md) §3。

### 4.3 版本阈值与 profile

| 阈值 | 行为 |
|---|---|
| `>=0.39.0` | 原生 drag modifier |
| `>=0.52.0` | pointer capture、capture-only、`move_cursor` 屏幕坐标；MCP transport 可用（按 `mcp` 子命令实测回退） |
| `>=0.53.0` | flat window、screenshot frames、profile `latest`（0.87+ 不设 screenshotFrame） |
| `>=0.79.0` | `serializeMcp=true`（live transport 拒绝并发 `tools/call`：`A call is in progress`） |
| `>=0.85.0` | `typeTextPreflight=true`（前台 `type_text` 激活丢首字符，先 `bring_to_front`） |
| `>=0.86.0` | 工具面整合：`hotkeyTool/moveCursorTool/zoomTool/cursorThemeTool=false`、`moveCursorScreen=false`；`verify_state` 仍在；无 `hover`、无 `screenshot_format` |
| `>=0.87.0` | `v087=true`：`hoverTool/screenshotFormatArg=true`、`verifyStateTool=false`、`flatWindow=true`、`screenshotFrame=false`、profile `modern` |
| `<0.39.0` | profile `legacy` |

`driverProfile` 显式覆盖版本推断：`legacy` 清空现代标志；`latest` 启用全部；`auto` 按 `--version`/环境推断并学习。显式档位优先于 `CUA_DRIVER_PROFILE`；`CUA_DRIVER_VERSION` 优先于 `--version`。

### 4.4 contract 与真实差异（0.52.13）

- 兼容层**不做 contract 版本白名单**；解析 `contract version A does not match SDK B` 和 `contract: X`/`SDK: Y`。
- daemon/SDK 不一致只警告，并要求 CLI 与 daemon 一起升级；不硬失败。
- 文档里的 `0.7.0`/`0.8.0` 是真实不匹配示例，不是支持矩阵。

| 现象 | 处理 |
|---|---|
| `get_window_state` 默认 `tree_format:"markdown"` | 总是显式请求 `elements` |
| element_token/zoom 按 session 归属 | `get_window_state` 注入 `CUA_SESSION` |
| 像素 click/drag/scroll/zoom 需要截图上下文 | 0.52+ 补 capture-only（保留 token）；0.23.2 退回 `max_elements:1` 并标 token 失效 |
| 裸 `code` 拒绝（`screenshot_context_missing`） | `FAILURE_CODES` 按拒绝上报，不写成成功 |
| 结构化拒绝非零退出 | 解析为回执值，继续前台升级 |
| 前台 click 校验目标 HWND | 既有 `bring_to_front` 前置/绕锁链 |
| `move_cursor` window scope 用屏幕坐标 | 用快照原点换算，去掉 `origin` 字段 |
| `hold_ms` 被 0.52.13 schema 拒绝 | 已知版本 `clickHold=false`，工具返回 `[click_hold_unavailable]`（PTC 为 `CAPABILITY_OPTION_UNAVAILABLE`），不静默降级为普通点击 |
| `press_key` 后台 `unverifiable` + `escalation.reason:"delivery_failed"` | 作为 advisory escalation：按 `unverifiable` 成功回执 + 先观察，不报硬 `DELIVERY_FAILED`（P2 修复） |

## 5. 模型 image 能力

`native` 与 `screen_zoom` 需要当前 route 声明 image 输入：

```text
exec.agent.session.requestHeader().config
  → ctx.llm.resolveModelInfo(provider, model).inputModalities includes 'image'
```

没有 `llm`/`attachments` 时 native 不可用；`vision` 走观察者，失败回退 GLM（需 key）。模型目录、provider、key 由宿主负责，插件不内置模型列表。PTC `screenshot` 同样受当前 route 的 image 能力约束（否则 `IMAGE_UNSUPPORTED`/`[model_image_unsupported]`）。

## 6. 平台

| 平台 | 状态 | 边界 |
|---|---|---|
| Windows 11 | 深度实测 | 前台锁、UIPI、XAML/WinUI、结构密码扫描、DPI 1:1 观测、原生对话框/菜单/Button、私有拖拽、实验后台输入 |
| Windows 10 | 支持 | 同源路径；未单独回归；PowerShell 5.1 脚本需保持 ASCII（脚本已按此编写） |
| macOS | 未验证 | 仅 0.1–0.2 有基础路径记录；TCC/Accessibility；近期未回归；Windows 专属 helper/行为不适用 |
| Linux | 未验证 | 不在承诺范围；不要写成“已支持” |

## 7. 升级/回退

```powershell
# 驱动：安装指定版本后确认 CLI/daemon 一致
cua-driver --version
cua-driver status
cua-driver doctor
node verify-runtime.mjs

# 验证持久 MCP 与 CLI 回退两条路径（环境变量在 PowerShell 中设置）
$env:CUA_DRIVER_TRANSPORT = "cli"; node verify-runtime.mjs
Remove-Item Env:CUA_DRIVER_TRANSPORT
```

```bash
# 隔离 profile / headless 可使用仓库提供的 overlay
node verify-runtime.mjs
node tests/live-action.e2e.mjs 3
```

- 插件回退：`driverProfile: legacy` / `dragEngine: private`；或把 junction 指回旧版本；`CUA_DRIVER_TRANSPORT=cli` 可临时绕过 MCP 传输做排障。
- 升级顺序：驱动 CLI+daemon → `verify-runtime`（MCP/CLI 各一次）→ `probe-driver-shape` → 手势/组合键/私有拖拽/from_zoom/native freshness 探针 → t11/t14/t15/t17。
- 不要覆盖 `~/.cua-driver/packages/releases/<version>/`；每个版本目录不可变。

## 8. 已知不兼容/风险

- cua-driver 已实测代表版本：0.23.2（历史基线）、0.52.13（兼容基线）、0.53.1、0.70.0、0.77.0、0.85.0、0.86.0、0.87.0（默认驱动，2026-12-29 起；EVIDENCE §102/§105）；兼容区间内未逐一真机实测的版本（含 0.53–0.85 区间内未列出的补丁版）按能力阈值与代表版本行为**理论支持**（theoretical support），不宣称逐版实测、不承诺逐版真机验证；不再逐补丁版安排真机测试（EVIDENCE §103）。
- 0.86.0 已移除 `move_cursor` 且 0.87 才提供 `hover`：该版本 `computer_hover` 返回明确 `[hover_unavailable]`，`glideCursor` 跳过装饰移动；需要 hover 请用 0.87+ 或 <0.86 驱动。
- 0.87.0 自 2026-12-29 起为默认驱动（升默认门禁与安装切换见 EVIDENCE §105）；0.52.13 保留为兼容基线，回退/升级步骤见 §7；默认切换不自动 tag/npm publish/部署。
- 0.52 的截图与 `window_bounds` 仍可能差 1–2px；精确像素任务用 `screen_zoom + from_zoom`。
- 0.23.2 混合 DPI 像素点击有实测偏差（A7）；element 路径可靠；CLI 回退路径每次调用 spawn 一个进程，延迟高于 MCP 持久路径。
- dsh 0.2.2 没有 `toolFilter`；委派工具集无法按调用限制。
- dsh 0.3 的 `ctx.tools.register()` 不再接受 `when`；本插件 0.3 走 `AgentToolRegistry`，0.2.2 走 `when`。0.3 的 `run_code` 不支持顶层 `return`/`console`，程序需用 `inspect(...)`。
- PTC SDK 只绑定可见工具；隐藏工具必须经 `computer_do`。
- `surfaceMode=expand` 仅支持 dsh 0.3（`AgentToolRegistry` + `ctx.tools.include` + `agents` 服务）；0.2.2 记录 warning 并降级为 `dispatcher`。展开后新工具从下一条模型请求起生效；同一步调用会 `UNKNOWN_TOOL`；首期无回收/自动回落；默认仍 `dispatcher`。
- 真实模型 3×3 缓存/成本实验在 `opencode-go/deepseek-v4.1-flash`（无 `toolUpdate` 声明的回退路由）完成：9/9 pass 但无重复步数收益且 expand total token 更高，保持 opt-in；DeepSeek 官方 addition-only 主路由 2026-12-16 1 轮 smoke 因 QUOTA ENV（EVIDENCE §49/§65）。2026-12-15 在 dsh 0.3.0-rc.2 复跑离线 1234、runtime 18/18、live-action 33/33 与 host 探针 restart 12/12、fork 10/10、PTC 8/8（EVIDENCE §51）；A22 修复后离线 1240。
- PTC 对象桥接 `computer_cua` 默认 off；开启后仅 PTC preset 可见（Web gating 实测），单快照、无应用级 AX；`show` 已实现；`scroll` 依赖目标点 UIA `ScrollPattern`（WPF `ScrollViewer` 实测移动；WinForms/PowerShell 托管目标可能不暴露 pattern，按 capability 记录）；`selectText` 依赖 `TextPattern`（WPF TextBox 真机 8/8）；`paste` 为 text-only 覆盖剪贴板；`performAction` 仅 Invoke/SetValue；`sendKeyEvent` 仍返回能力诊断；不是官方 provider（官方 Computer Use 来源/引用见 [CU-COMPARE](CU-COMPARE.md#11-官方-computer-use定义与引用)）。`holdMs` 在 0.52.13 被拒绝并返回选项诊断（EVIDENCE §42）。
- 官方 CUA 对比（官方对象与引用见 [CU-COMPARE](CU-COMPARE.md#11-官方-computer-use定义与引用)）：2026-12-17 dsh 0.3.0-rc.3 复跑插件 L1 17/17（51/51 轮）、官方 15/17（`background_click` WPF 已知限制 + `show_activate` 环境；45/51 轮），L2 双臂各 9/9；插件总 wall 295.9s vs 701.4s、总 token 684,179 vs 1,999,793、steps 59 vs 97、工具调用 50 vs 88（EVIDENCE §66）；历史 2026-12-15 rc.2 二次复跑（官方 15/17、用户 Notepad 前台）见 EVIDENCE §59，前序干净环境官方 16/17 见 EVIDENCE §53；L2 同 opencode 模型插件中位更快，不等同于所有真实模型/provider 的全面性能承诺。
- **dsh 0.3.0-rc.3+ 宿主变化**：官方 `ui-cua.enabled` 默认 `true`（Web/Desktop）——与本插件同时启用会共享桌面，`status` 会提示只启用一套，需在 profile 的 `cordis.patch.yml` 设置 `ui-cua.enabled: false`（本插件不自动禁用官方）；Chat 预设仅允许 `web_search`/`web_fetch`，会过滤全局注册/`ctx.tools.include` 的本插件工具，Chat 模式下应改用 Standard/PTC；guarded 询问超时 `autonomy.approvalTimeoutMs` 依赖宿主支持 `userQuestions.ask({ timeoutMs })`（dsh 0.3.0-rc.3+），默认 `false` 不向旧宿主传字段。以上已在 npm 发布的 dsh 0.3.0-rc.3 上完成基础/真机/host 探针验证（EVIDENCE §63）；rc3 host 模式已覆盖 Chat 预设 allowlist 与官方 provider 默认/关闭冲突；官方主路由真实模型 smoke 因 API QUOTA ENV，不把未跑项当 pass（EVIDENCE §65）。
- macOS/Linux 的 Windows 专属行为不适用或未验证；macOS 近期未回归。

## 9. 复现

```bash
npm test; echo "test=$?"
npm run check; echo "check=$?"
node verify-runtime.mjs
CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs
node tests/live-action.e2e.mjs 3
node evals/probe-driver-shape.mjs
node evals/probe-uia-text.mjs
node evals/probe-modifier.mjs
node evals/probe-private-drag.mjs
node evals/verify-oracles.mjs --stage S4
node evals/probe-expand-host.mjs --mode task
```

当前基线（2026-12-29 工作树，dsh 0.4.0-rc.1 已升级并完成差异审计、链路核对与基础验证；含 fastMode opt-in 与输入所有权根治第一批）：离线 42 套 / 1537 项、`npm run check` 通过（语法 127/127、docs:check 16、tasks 907）、pack 131 文件；能力—应用面见 [CAPABILITY-MAP](CAPABILITY-MAP.md)；rc.1 真机（2026-12-29）：`release-live` 85/85（runtime 18/features 17/safety 14/notepad 36；EVIDENCE §117）、`verify-runtime` MCP+CLI 18/18、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13 / task 6/6；历史 rc.1 基础真机（EVIDENCE §81）：`release-live` 81/81（旧 safety 13/notepad 33）、`verify-runtime` MCP+CLI 18/18、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13 / task 6/6；插件臂 coordinate_click/scroll/drag 3/3 PASS，官方臂只读/后台冒烟 3/3 PASS、前台系统输入因 T3 Code 前台锁 `FOREGROUND_DENIED` 记环境；alpha.1 的 systemInput/PTC normalized/外部输入探针与官方 CU 对比见 EVIDENCE §78/§79；全量 oracle 40/41 + t13 SKIP、perf 72/72、官方 CUA 对比与增强 A/B 最近完整记录仍为 dsh 0.3.0-rc.3/alpha.1（EVIDENCE §63/§64/§66/§67/§71/§72/§75/§79）；rc.5 历史基础验证见 EVIDENCE §76；历史升级报告与逐轮证据见 [EVIDENCE](EVIDENCE.md)；旧 `COMPATIBILITY-0.2.2.md` 保留为别名页；版本记录见 [CHANGELOG](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/CHANGELOG.md) 与 [VERIFICATION](../VERIFICATION.md)。
