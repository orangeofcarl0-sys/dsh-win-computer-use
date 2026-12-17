# COMPATIBILITY — 兼容性矩阵

> 目的：一张表看清 Node、dsh、驱动、OS、模型的“已实测/支持/预期/未验证”状态，以及驱动兼容层与传输形态的边界。
> 读者：部署者、集成者、升级审查者、维护者。
> 状态：当前实现｜最后核对 2026-12-17（npm `0.9.0` 已发布（tag `v0.9.0`）；含 dsh 0.3.0-rc.3 兼容、审批超时、输入锁存、C28 与 C23 探针/对比扩展；发布前门禁见 EVIDENCE §69）。
> 相关文档：[DRIVER-SDK](DRIVER-SDK.md) · [INSTALL](INSTALL.md) · [WINDOWS](WINDOWS.md) · [PTC](PTC.md) · [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md) · [VERIFICATION](../VERIFICATION.md) · [EVIDENCE](EVIDENCE.md)。

## 1. 支持级别

| 级别 | 含义 |
|---|---|
| **已实测** | 在本仓库真机/真实驱动上跑过，有日期化证据 |
| **支持** | 代码路径存在且离线测试覆盖，但没有当前版本的真机证据 |
| **预期** | 按发布说明/代码形态推断，未验证；不要据此承诺 |
| **未验证** | 没有证据，也没有代码路径保证 |

## 2. 总矩阵

| 依赖/平台 | 版本 | 级别 | 说明 |
|---|---|---|---|
| Node.js | `>=22.18.0` | 已实测 | `engines` 与 `dsh.compatibility.node`；CI 目标 Node 22；2026-12-15 本机证据为 Node 24.22.3，离线测试与真机均通过 |
| dsh | `0.3.0-rc.3` | 已实测（当前基线） | 兼容范围 `>=0.2.2-rc.1 <0.4.0-0`；npm latest 2026-12-16；离线 41/1440、`verify-runtime` 18/18（MCP+CLI）、`live-action` 33/33、`probe-safety-runtime` 13/13、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13、全量 oracle 40/41 + t13 SKIP、S4 16/17 + t13 SKIP、perf 72/72（EVIDENCE §63）；详见 §1.3 |
| dsh | `0.3.0-rc.2` | 已实测（历史基线） | 兼容范围 `>=0.2.2-rc.1 <0.4.0-0`；0.3 的 `ctx.tools.register` 无 `when`，PTC 门控走 `AgentToolRegistry`；2026-12-15 rc.2 差异审计与基础验证通过（EVIDENCE §51） |
| dsh | `0.2.2-rc.1` / `rc.5` | 支持（兼容路径） | 0.2.2 走 `register(def,{when})`；离线与真实宿主降级路径覆盖，0.3 不再使用该选项 |
| `@deepseek-ai/dsh-tools` | `0.3.0-rc.3` | 已实测（当前基线） | peer `>=0.2.2-rc.1 <0.4.0-0`；devDependencies 固定 `0.3.0-rc.3`；rc.2 为前序基线 |
| `@deepseek-ai/schemastery` | `3.20.1` | 已实测（当前基线） | peer `>=3.19.0 <4`；devDependencies 固定 `3.20.1`；3.20.0 为前序基线 |
| cua-driver | `0.23.2` | 已实测（基线） | 旧请求/响应形态；无 `mcp` 子命令 → transport 回退每次固定 argv `call`；像素缩放不能整窗；modifier drag 不读取（走私有） |
| cua-driver | `0.52.13` | 已实测（canary） | 默认 markdown、session 归属、capture-only、原生 modifier drag、公开 `mcp --socket` 持久 stdio（Windows 默认 transport）、`hold_ms` schema 拒绝 |
| cua-driver | `0.53.x` | 预期 | 按发布说明预留 `screenshot_frame`/flat window；未真机验证 |
| Windows 10/11 x64 | 11 深度实测 | 已实测 | 前台锁、UIPI、XAML/WinUI、结构密码扫描、DPI；Windows 10 路径同源但未单独回归 |
| macOS | — | 未验证 | 仅 0.1–0.2 有基础路径记录；近期未回归；需 Accessibility/Screen Recording |
| Linux | — | 未验证 | 桌面/accessibility 栈差异大；不在承诺范围 |
| 模型 image 输入 | 由 route 声明 | 已实测 | `native`/`screen_zoom` 要求 `inputModalities` 含 `image` |
| 模型工具调用 | 宿主要求 | 已实测 | 没有工具调用能力的模型无法使用 |

## 3. dsh 契约（0.2.2 / 0.3）

| 契约 | 事实 | 插件处理 | 状态 |
|---|---|---|---|
| `defineTool` | 作者面 schema 投影为宿主强制子集 | 只用返回值注册；直接传字面量会导致整树加载失败 | ✅ |
| 输出 schema | `additionalProperties:false` 严格校验 | 所有工具声明 output；降级字段也声明 | ✅ |
| 参数校验 | `defineTool` 先校验，`wrap()` 再拒绝未知键 | 双重校验；未知参数附纠正提示 | ✅ |
| 工具注册 | 全局/作用域；`run_code` 保留名 | 只注册可见子集；隐藏工具经 dispatcher | ✅ |
| `ToolRunContext` | `agent`/`signal`/`deferContext`/`concludeTurn` | 只读 `agent`/`signal`；按 Agent 隔离 RuntimeState | ✅ |
| attachments | `maxImageDimension`/`maxImagePixels`/`saveImage` | native/zoom 判定覆盖；PTC 截图走同一附件服务 | ✅ |
| llm | `resolveModelInfo`/`stream` | native/vision 真机通过 | ✅ |
| subagents | `startActivation(spec)` 扁平 spec | `delivery:'caller'`；结果映射；`outputSchema` 降级 | ✅ |
| `toolFilter` | 0.2.2 没有 | 不假装限制；回执写“同级能力”；严格限制用宿主 Agent Preset | ✅ 明确限制 |
| PTC / `run_code` | SDK 只绑定可见工具 | 隐藏工具走 `tools.computer_do`；`ptcBridge:on` 时 PTC preset 额外有 `computer_cua` 对象层（非 provider） | ✅ 离线 1440 项；0.3 Web 门控实测（Standard 无 `computer_cua`/`run_code`；PTC 工具声明含 `computer_cua`） |
| Web runner | 基于 0.1.5 UI，0.2.2 失效 | `evals/run.mjs` 默认拒绝，指向 `headless-run.mjs` | ⛔ 退役 |

### 3.1 dsh 0.3 契约与差异

| 契约 | 0.3 事实 | 插件处理 | 状态 |
|---|---|---|---|
| 工具注册 | `ctx.tools.register(tool)` 只接受一个参数；按 Agent 的工具用 `AgentToolRegistry` + `ctx.tools.include()` | 0.3 走 `AgentToolRegistry`：`computer_cua` 按 preset 增删；`surfaceMode=expand` 时 23 个原生工具进入同一 per-Agent 注册表，`agent/created` 与 `session/event: agent-preset/selected` 时 `set(agent,names)`；0.2.2 保留 `{when}`（`expand` 降级 dispatcher） | ✅ 离线 + Web 门控 + dynamic-surface 用例 |
| `defineTool` | 参数/输出 schema 投影保留；0.3 的 `ToolDefinition` 必带 canonical `output` | 现有定义全部经 `defineTool` 返回值注册；`assertSupportedJsonSchema` 通过 | ✅ 离线 1440 项全过 |
| PTC `run_code` | TypeScript REPL；不支持顶层 `return`；用 `inspect(...)` 展示值；`console` 不可用 | 对象层 facade 不变；提示/文档改用 `inspect`，不再示例 `console.log` | ✅ 代码；文档已迁移 |
| `systemPrompt` | `section()` / `getSectionOrder()` 保留 | `ptc-cua` 段继续注册 | ✅ 0.3 Web 系统提示可见 |
| attachments / llm / subagents | `saveImage`/`imageLimits`、`resolveModelInfo`/`stream`、`startActivation` 保留 | 无行为改动 | ✅ 类型与运行时核对 |
| 工具更新协议 | `ToolUpdate`（`addition-only`/`in-history`）、`deferLoading`、Session 的 `tool-addition`/`tool-removal`、`ToolHistory`；`deepseek-flash` 默认 `addition-only`，`deepseek-v4-pro` 默认未声明；`AgentToolRegistry`/`ToolStep` 按步骤冻结声明 | 0.7.0 提供 opt-in `surfaceMode=expand`（仅 0.3）：初始 2 个稳定入口，`computer_do({action:"expand", groups?})` 按组追加（只增不减、幂等、per-Agent、下一步生效；不自动回落）；默认仍 `dispatcher`。机制、分组与验证计划见 [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md) | ✅ 离线 dynamic-surface + 真实 dsh 0.3.0-rc.1/rc.2 mock-provider host 探针（tool-addition、`toolHistory` 重启/fork、PTC 下一步 SDK、0.2.2 降级，EVIDENCE §47/§51）+ opencode-go/deepseek-v4.1-flash 3×3 实测 9/9 pass（fallback 路由，无重复收益、保持 opt-in，EVIDENCE §49）；2026-12-16 probe 已支持官方 deepseek-official 路由/多模型/轻重任务/wire 捕获；1 轮 flash smoke 因官方 API QUOTA ENV，未有有效模型结果（EVIDENCE §65），主路由仍待复跑 |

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
| `screenshotFrame` | ❌ | ❌ | 预期 | 元数据标志，运行时未消费 |
| `dragModifier` | ❌ | ✅ | ✅ | drag 引擎选择 |
| `pointerCapture` | ❌ | ✅ | ✅ | 像素动作预检 |
| `captureOnly` | ❌ | ✅ | ✅ | capture 读形态 |
| `moveCursorScreen` | ❌ | ✅ | ✅ | hover/滑行坐标 |
| `frameSpace` | `screen` | `screen` | 首次响应校准 | `normalizeElement` |
| `clickHold` | ❌（已知版本为 false） | ❌（schema 不接受 `hold_ms`） | 预期（未知版本学习） | `hold_ms` 选项诊断 |
| `zoomMime` | ✅ | ✅ | ✅ | 元数据，运行时未消费 |

> `flatWindow`/`screenshotFrame`/`zoomMime` 当前只写入能力信息，不被运行时分支读取；不要把它们当行为开关。`hold_ms` 已知版本返回 `[click_hold_unavailable]`（工具错误码 `CLICK_HOLD_UNAVAILABLE`；PTC 侧映射为 `CAPABILITY_OPTION_UNAVAILABLE`），不会退化为普通点击。

### 4.3 版本阈值与 profile

| 阈值 | 行为 |
|---|---|
| `>=0.39.0` | 原生 drag modifier |
| `>=0.52.0` | pointer capture、capture-only、`move_cursor` 屏幕坐标；MCP transport 可用（按 `mcp` 子命令实测回退） |
| `>=0.53.0` | flat window、screenshot frames、profile `latest` |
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

- cua-driver 0.53 未真机验证；`screenshot_frame` 只按发布说明预留。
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
```

当前基线（2026-12-18 工作树，dsh 0.3.0-rc.3 已升级并实测）：离线 41 套 / 1440 项、`npm run check` 通过（语法 113/113、docs:check 16、tasks 907）、pack 127 文件；能力—应用面见 [CAPABILITY-MAP](CAPABILITY-MAP.md)；真机 runtime 18/18（MCP 与 CLI）、安全探针 13/13、真桌面闭环 33/33、新特性真机探针全部通过、全量 oracle 40/41 + t13 SKIP、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13、perf 72/72 均通过（EVIDENCE §63/§64/§71）；C28 残余延迟与 C23 探针/smoke 见 EVIDENCE §64/§65；真实模型增强 A/B 见 [ENHANCEMENTS-AB](ENHANCEMENTS-AB.md) / EVIDENCE §72；细节见 §1.3。历史升级报告与逐轮证据见 [EVIDENCE](EVIDENCE.md)；旧 `COMPATIBILITY-0.2.2.md` 保留为别名页；版本记录见 [CHANGELOG](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/CHANGELOG.md) 与 [VERIFICATION](../VERIFICATION.md)。
