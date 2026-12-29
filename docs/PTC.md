# PTC — 对象桥接、协议子集与能力诊断

> 目的：说明 `ptcBridge` 的当前实现：`computer_cua` 协议子集、`connectCua` 对象层、能力矩阵、缺口诊断、只读探针与验证边界。
> 读者：在 PTC / `run_code` 中使用对象层的集成者、维护 `lib/ptc/*` 的维护者、审计能力边界的评测者。
> 状态：当前实现（最后核对 2026-12-24；由 `npm run docs:check` 校验对象桥接/能力诊断/探针/非 provider 定位与 PTC 方法状态）。
> 相关：[TOOLS](TOOLS.md) · [CONFIGURATION](CONFIGURATION.md) · [AUTONOMY](AUTONOMY.md) · [ERRORS](ERRORS.md) · [COMPATIBILITY](COMPATIBILITY.md) · [ARCHITECTURE](ARCHITECTURE.md) · [EVIDENCE](EVIDENCE.md)。

> **2026-12-17 未发布工作树增量**：`ptcBridge:on` 时工具定义为 25 + `computer_cua` = 26；新增的隐藏工具（`computer_batch`/`computer_popup`）与观察/动作新参数/输出不改变 PTC 对象方法矩阵；PTC 原生动作仍经 `authorizeAction` 共用 `hostWindowGuard` 与 `autonomy`；PTC 动作回执元数据保持 `actionSent`/`dispatchStatus`/`retry`/`effect` 等稳定字段（跨代 `[generation_stale]` 映射同现有操作失败/策略拒绝语义）。

## 1. 定位与边界

`ptcBridge` 默认 `off`。开启后只对 PTC preset 的 Agent 注册 `computer_cua`；默认工具面仍是 25 个工具（dispatcher 2 可见 / 23 隐藏）。

本页描述的是 **PTC 对象层与原始协议子集**，**不是官方 Computer Use provider**。这里“官方 Computer Use”指 DeepSeek Harness 内置实现（`@deepseek-ai/dsh-computer-use` + 共享库 `@deepseek-ai/dsh-cua` + Windows 后端 `@deepseek-ai/dsh-cua-windows`；对象层为 `cua` 对象/`connectCua`，非 PTC 下经 `cua_run_code` 提供；引用见 [CU-COMPARE](CU-COMPARE.md#11-官方-computer-use定义与引用) 与[官方子系统文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/computer-use.zh.md)）。本插件不注册 `computerUse` provider，不提供 `cuaAccess` 或逐应用同意 UI，也不占用官方单槽位。PTC 程序通过 `tools.computer_cua` 使用桥接；普通 Agent 看不到它。官方 Computer Use 在 dsh 0.3.0-rc.3+ 默认开启（`ui-cua.enabled` 默认 true），同时启用会共享同一桌面；建议只启用一套（用本插件时设 `ui-cua.enabled: false`）。

下表左侧为官方 Computer Use 文档/对象层（[CUA 核心包](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/computer-use/cua/README.zh.md)）的契约纪律；右侧是本插件刻意不照搬的官方 provider 机制。

| 借鉴的契约纪律 | 不照搬的部分 |
|---|---|
| app/window 对象模型 | 每应用逐次同意 |
| 元素 ID 绑定最新快照 | `cuaAccess` 持久授权 UI |
| `{method, params}` 原始协议子集 | 官方 provider 单槽位注册 |
| `dispatched` 结果语义 | 真实指针的隐式放行 |
| 能力声明与替代路径 | 用近似动作冒充缺口方法 |

## 2. 配置与可见性

```js
ptcBridge: 'off'   // 默认：25 工具、2 可见
ptcBridge: 'on'    // PTC preset Agent 额外声明 computer_cua（23 → 24）
```

- `apply()` 始终构建 25 个静态工具定义；`computer_cua` 只在 `on` 时追加，因此默认 `toolDefinitions()` 仍是 25。
- `on` 时通过 `agentPresets.composedPreset(agent.ctx) === 'ptc'` 过滤；没有 `agentPresets` 服务的 standalone 组合会全局注册（便于测试/嵌入式）。
- 0.3 使用独立 `AgentToolRegistry`（`registry.set(agent, ...)`）按 Agent 增删；0.2.2 使用 `ctx.tools.register(def, { when })`；两条路径共用同一 preset 判定。
- `computer_cua` 不进入 dispatcher catalog；`computer_do({action:'call'})` 不能路由它；`computer_do({action:'status'})` 会显示 `PTC: on/off`。
- `on` 时向宿主 `systemPrompt` 注册 `ptc-cua` 段，提示对象层用法、核心方法与缺口边界。

## 3. 使用对象层

PTC 程序内：

```ts
var { connectCua } = await import("<plugin>/lib/ptc/facade.js");
var cua = connectCua(() => tools.computer_cua);

var app = await cua.getApp("Notepad");
var windows = await app.getWindows({ emit: false });
var win = await app.getWindow(windows[0].windowId);
var tree = await win.getAccessibilityTree({ emit: false });
await win.click([120, 80]);
await win.typeText("hello");
var shot = await win.getScreenshot({ emit: false });
// dsh 0.3：inspect(tree); inspect(shot.pixelWidth, shot.pixelHeight, shot.bytes.length)
// dsh 0.2.2：console.log(...)
```

- `run_code` 的程序契约：dsh 0.3 是 TypeScript REPL，不支持顶层 `return`，用 `inspect(...)` 展示值，`console` 不可用；dsh 0.2.2 仍可用 `console.log`。`connectCua` 对象层不变。
- `getWindows()` 返回窗口元数据数组，不是窗口对象；元素/动作方法在 `getWindow(windowId)` 返回的对象上。
- `getAccessibilityTree()` 建立/替换当前快照；元素 ID 为 `<snapshotId>:<index>`，其中 `snapshotId` 在树头 `快照 <id>` 中，`index` 是行首 `[index]`。
- 同一 Agent 内切换应用/窗口后旧 ID 失效；重新 `getAccessibilityTree()`。不同 Agent/子 Agent 的快照隔离。
- `emit:false` 只抑制 `onText`/`onImage`，返回值不变。
- `screenshot()` 的 `bytes` 是 `Uint8Array`；截图需要当前模型路由声明 `image` 输入，否则 `IMAGE_UNSUPPORTED`。

## 4. 方法参考

`METHOD_SUPPORT`（`lib/ptc/protocol.js`）是方法状态的单一来源：当前 23 个 core 方法已实现；`sendKeyEvent` 为缺口，返回 `CAPABILITY_UNAVAILABLE`。完整错误码见 §7。

| raw 方法 | 对象层 | 说明 |
|---|---|---|
| `getCapabilities` | `cua.getCapabilities()` | 平台/权限/`methods`/`methodSupport`/`systemPointer`/`systemInput`（反映 `autonomy.realPointer`/`systemInput`）/`systemInputMode`（`foreground`/`approval`/`disabled`）/`systemInputPolicy`（`auto`/`ask`/`deny`）/`driver` |
| `listApps` | `cua.listApps()` | 仅运行中应用 |
| `findApps` | `cua.findApps(query)` | 运行中 + 已安装 |
| `getApp` | `cua.getApp(selector)` | 精确 name/pid/bundle/path；stopped 可 `app_launch` |
| `launchApp` | `app.launch(opts)` | 显式启动/重启；同时传 `name`/`bundle_id`/`launch_path`，autonomy 的 name/aumid/path 名单均可拦截 |
| `listWindows` | `app.getWindows()` | bounds / isOnScreen / appName |
| `getState` | `app/window.getAccessibilityTree()` | 树文本 + snapshotId + windows + elements + changes；支持 `maxElements`、`showDiff`、`disableDiffing`；`fastMode:balanced` 时 `tree` 文本使用 compact 渲染（elements/token 仍完整）；`maxDepth`/`includeMenus`/`details` 为选项缺口 |
| `activate` | `app.activate()` | 明确前置 |
| `listActions` | `surface.listActions(id)` | 返回快照中保存的 actions（最多 64 个） |
| `getActionSchema` | `surface.getActionSchema(action)` | `Invoke.Invoke` / `ValuePattern.SetValue` 静态 schema；其他 action 返回缺口诊断与 `availableActions` |
| `invoke` | `surface.invoke(id)` | 映射到 `computer_click(element)` |
| `setValue` | `surface.setValue(id, value)` | 字符串/数字/布尔 |
| `selectText` | `surface.selectText(id, text, opts)` | UIA TextPattern 查找并 Select；支持 `prefix`/`suffix`/`selectionType`（`text`/`cursor_before`/`cursor_after`）；按 `computer_key` 走同一 `autonomy` 重授权；密码控件拒绝（`password_protected`）；无 pattern/找不到文本时诊断 |
| `paste` | `surface.paste(text, opts)` | text-only：先授权目标应用，再写剪贴板 + 400ms 有界沉降（规避 Windows 剪贴板争用/WPF `CLIPBRD_E_CANT_OPEN`，见 EVIDENCE §97/§98）+ Ctrl+V；覆盖且不恢复，不自动重试，回执 `clipboardOverwritten:true` |
| `typeText` | `surface.typeText(text)` | 无快照时自动观察绑定窗口；`useSystemInput:true` 映射前台；无 element 入参时依赖当前焦点（先点击/聚焦输入框更稳）；`text_delivery_stalled` 保持失败且不自动重试（先观察核对再补缺失） |
| `pressKey` | `surface.pressKey(key, mods, opts)` | `control→ctrl`、`option→alt`；`command/fn` 选项诊断；组合键由 `computer_key` 处理；键名按共享 Windows 词表归一（`enter`→`return`、`esc`→`escape`、`page_up`→`pageup`、`arrowup`→`up`；`delete` 保持删除；未知键 `INVALID_ARGUMENT`） |
| `mouseMove` | `window.mouseMove(target)` | 默认虚拟覆盖层（`hoverRoute:'virtual-overlay'`，`effect:'unverified'`）；`useSystemPointer`/`useSystemInput` 映射真实指针路径；`normalized:true` 映射内部 `relative`；`moveBy:true` 返回 `CAPABILITY_OPTION_UNAVAILABLE`（驱动无原生相对位移能力） |
| `click` | `window.click(target, opts)` | 左/右/双击；`relative` 与官方风格别名 `normalized`/modifier/holdMs/useSystemInput 透传；`normalized` 与 `relative:true`/`elementId` 互斥且坐标须 0–999 整数；middle、holdMs+双击、右键双击等选项会诊断 |
| `drag` | `window.drag(from, to, opts)` | 坐标/relative/`normalized`/button/modifier/useSystemInput；无元素源 |
| `screenshot` | `window.getScreenshot()` | base64 + attachment + bytes/像素尺寸；capture-only 不替换 AX token |
| `show` | `app/window.show()` | Win32 `SW_SHOWNOACTIVATE` 非激活恢复；返回 `windowId`/`foregroundChanged`/`effect`/`warningCode` |
| `scroll` | `window.scroll(opts)` | UIA `ScrollPattern` 点滚动；返回 `moved/percentBefore/percentAfter/axisMoved` 等；无可用 pattern 时输出缺口错误与替代路径 |
| `performAction` | `surface.performAction(id, action, arg)` | 仅 `Invoke` / `ValuePattern.SetValue`；其他 action 附 `availableActions` 与替代路径 |

补充说明：

- 所有输入动作经现有隐藏工具执行，因此 `autonomy`、`computer_stop` 锁存、重复点击抑制、UIPI/投递阶梯、密码保护全部继承。输入类 hidden 工具与 direct native 动作在 guard/policy/driver 前还检查全局输入安全锁存（`INPUT_CLEANUP_SUSPECT`）；guarded 询问遵循 `autonomy.approvalTimeoutMs`（超时 fail-closed，`POLICY_APPROVAL_TIMEOUT`，不缓存）。
- `show`、`scroll`、`paste`、`selectText` 是 direct native 动作，在桥接层使用同一 `evaluatePolicy` 重新授权（`show` 套 `computer_activate` 规则、`scroll` 套 `computer_scroll` 规则、`paste` 与 `selectText` 套 `computer_key` 规则；`paste` 在写剪贴板前授权，`selectText` 在调用 helper 前授权）。`selectText` 还拒绝 `is_password` 元素/密码候选控件（`details.code=password_protected`）；此时返回 `CAPABILITY_UNAVAILABLE`，helper 侧跳过 `UIA IsPassword` 候选。
- `typeText`/`pressKey`/`click`/`drag` 的 `useSystemInput:true` 映射为前台投递；`mouseMove` 的 `useSystemPointer` 或 `useSystemInput` 映射为 `computer_hover(real=true)`，因此受 `autonomy.realPointer`、`autonomy.systemInput`、子 Agent 真实指针/系统输入限制与 guarded/ask 询问约束；`paste` 的 Ctrl+V 组合键同样受 `systemInput` 约束；缺少 `screenOrigin` 时返回缺口错误。
- `normalized` 是官方 `0.4.0-alpha.1` 引入、`0.4.0-rc.1` 保持的坐标风格别名，只存在于 PTC 对象层：`normalized:true` 映射到插件内部 `relative:true`（0–999 窗口千分比），`normalized:false`/省略为截图像素；`normalized` 与 `relative:true` 或 `elementId` 同时出现、或比例坐标非 0–999 整数时返回 `INVALID_ARGUMENT`；`click`/`drag`/`scroll`/`mouseMove` 均支持。
- `moveBy` 只做诊断：`mouseMove({moveBy:true})` 返回 `CAPABILITY_OPTION_UNAVAILABLE`（`details.option='moveBy'`，替代路径：绝对坐标或 `normalized:true`），不调用 `move_cursor`/绝对坐标近似。
- `click.holdMs` 在驱动 `clickHold=false`（0.52.13）时返回 `CAPABILITY_OPTION_UNAVAILABLE`，不会静默降级为普通点击。
- `getCapabilities` 的 `methodSupport` 为非官方扩展字段；官方 `connectCua`/bridge（见[官方 CUA 核心包](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/computer-use/cua/README.zh.md)）解析时会忽略它。facade 用它解释缺口。

## 5. 缺口与选项诊断

`sendKeyEvent` 不近似，返回 `CAPABILITY_UNAVAILABLE`，`details` 含 `method/status/reason/alternatives/probe`。替代路径：`pressKey()`。

| 方法 | 原因（摘要） | 替代 |
|---|---|---|
| `sendKeyEvent` | 需要单次 key-down/up；现有按键成对发送，不能拆成半事件 | `pressKey()` |

部分能力与缺口：

- `performAction` 只支持 `Invoke` 与 `ValuePattern.SetValue`；`Expand/Collapse/SelectionItem/Toggle/Focus` 等未映射 action 带 `availableActions` 与替代路径。
- `scroll` 依赖目标点可命中的 UIA `ScrollPattern`；实现按请求轴分别执行 `Small` 步进，并在前后读取 `Vertical/HorizontalScrollPercent`：`moved:true` 才算实际移动；`moved:false` 返回 `OPERATION_FAILED`（`[scroll_no_effect]`）；百分比不支持时返回 `dispatched:true, moved:null, effect:'unverified'`，不当作 pass。WinForms/PowerShell 托管目标可能对 PowerShell UIA 不暴露 pattern，此时是目标能力限制；WPF `ScrollViewer` 已实测可滚。
- `selectText` 依赖 UIA `TextPattern`；`text_pattern_missing`/`text_not_found` 明确诊断，不回退坐标拖选。
- `paste` 为 text-only；`format:'html'` 返回选项诊断且不改变剪贴板/文本。
- `show` 对少数应用可能仍触发前台变化，如实返回 `foregroundChanged`；`effect` 与 `warningCode`（如 `show_incomplete`）直接透传 native 结果。
- 成功/失败动作回执带 `actionSent`、`dispatchStatus`（accepted/possibly_sent/not_sent）、`retry`（reobserve/retry/never）、`effect`、`delivery`；`dispatched:true` 只表示已派发，不等于效果发生。

选项级缺口（`CAPABILITY_OPTION_UNAVAILABLE`）：

- `click.mouseButton: 'middle'`
- `click.clickCount: 2` + `mouseButton: 'right'`（右键只支持单次）
- `click.holdMs` + `clickCount > 1`（hold 仅单次点击）
- `click.holdMs`（驱动 `clickHold=false`，0.52.13 不接受 `hold_ms`）
- `getState.maxDepth` / `getState.includeMenus` / `getState.details`
- `pressKey`/`click`/`drag` 的 `command`/`fn` 修饰键，或不支持的修饰键
- `paste.format: 'html'`（当前 text-only）
- `mouseMove.moveBy: true`（当前驱动无原生相对位移/鼠标捕获能力；不近似实现）

## 6. 快照与坐标

- 每个 Agent 单快照（`RuntimeState` per-Agent 隔离，`AsyncLocalStorage` 绑定）：同一 Agent 内任何新的 `getAccessibilityTree()`（含其它窗口）替换当前 `snapshotId`；不同 Agent/子 Agent 快照互不影响；无上下文只读 `defaultRuntime`。
- 元素 ID 必须带 snapshot 前缀；旧 ID 或不属于当前快照的元素 → `STALE_SNAPSHOT`。
- 坐标默认为窗口截图原图像素（`coordinateSpace:'screenshot-pixels'`）；`relative:true`（或官方风格别名 `normalized:true`）使用 0–999 千分比；`normalized:false`/省略为像素坐标。
- 元素中心坐标来自当前观察；没有 frame/bounds 时不能可靠坐标操作。
- 应用级 AX 不支持：`app.getAccessibilityTree()` 会选择该应用的一个窗口（可见窗口按 z 序优先，否则第一个窗口）。
- `getScreenshot()` 使用 capture-only 读取，不替换 AX token；会更新 relative 的截图尺寸基准。
- PTC 只读观察方法（`getState`/`listWindows`/`screenshot`）正常路径只调用 `list_windows`（窗口行自带 `app_name`/`pid`/`window_id`），不再为每次调用 `list_apps`（0.87 实测 4–30s 且占用串行 daemon 队列）；仅当该 pid 没有任何窗口行时回退 `appInfoFor`/`list_apps` 保留 `APP_NOT_FOUND`/无窗口应用语义；窗口列表经 `lib/request-scope.js` 与 `withPrefetchedWindows` 传给 `screen_observe`，不跨调用缓存，launch 后失效；动作类方法仍按策略需要解析应用身份（`aumid:`/`path:` 名单观察时由 `identityPatch` 触发一次 `list_apps` 并在请求内复用）。

## 7. 错误码

facade 把协议错误包装成 `CuaError`（`code`、`details`，可选 `actionSent`/`dispatchStatus`/`retry`）；`computer_cua` 自身抛出 `PtcError`，`message` 形如 `CODE: message`。

| 代码 | 含义 |
|---|---|
| `INVALID_ARGUMENT` | 参数格式/范围无效（未知键、缺少必填、坐标越界等） |
| `OBSERVE_REQUIRED` | 没有快照；先 `getAccessibilityTree()` |
| `STALE_SNAPSHOT` | 快照过期/被替换/元素不在快照/相对坐标基准缺失 |
| `SCREENSHOT_REQUIRED` | 需要同窗口截图上下文 |
| `IMAGE_UNSUPPORTED` | 模型路由未声明 image |
| `ATTACHMENTS_UNAVAILABLE` | 组合未挂载 attachments |
| `APP_ACCESS_REQUIRED` | `appHandle` 缺失/格式无效 |
| `APP_NOT_FOUND` / `APP_AMBIGUOUS` / `APP_LAUNCH_FAILED` | 应用解析/启动失败 |
| `WINDOW_NOT_FOUND` | 窗口不属于应用或已关闭 |
| `POLICY_DENIED` | autonomy 策略拒绝（`details.receipt` 保留 `[policy_*]` 原文；direct native 重授权可能带 `POLICY_APPROVAL_DENIED`/`POLICY_APPROVAL_UNAVAILABLE`） |
| `APPROVAL_DENIED` / `APPROVAL_UNAVAILABLE` | 兼容错误形状的审批拒绝/不可用；当前 ask 失败通常经策略错误映射 |
| `OPERATION_LOCKED` | `computer_stop` 锁存 |
| `CAPABILITY_UNAVAILABLE` | 缺口方法/目标能力缺失（见 §5 与 `details`）；`sendKeyEvent` 属于此列 |
| `CAPABILITY_OPTION_UNAVAILABLE` | 选项不支持（见 §5） |
| `USER_ACTIVE` | 默认活动准入/发送前 `preSendGuard`（外部键鼠活跃默认 <1000ms、同窗自动升级/长手势 <1500ms；精确 `capturedAtUtc` 归属，长/交叠/歧义窗口 fail-closed；发送边界双采样不稳定同样拒绝）或 `inputGapMs>0` 空闲不足；真实输入/前台操作未发送，等待并重新观察 |
| `FOREGROUND_CONTENDED` / `SECURE_DESKTOP` / `ACTIVITY_UNAVAILABLE` | 自动升级目标不在前台一律让出（不按空闲时长抢前台）/安全桌面/活动探针不可用或空闲值不可信（含 `inputGapGate` fail-closed）；未发送 |
| `FOREGROUND_PREEMPTED` / `USER_PREEMPTED` | 发送后前台/窗口被用户或外部抢占（`details.actionSent:true`/`possibly_sent`）；不自动重试、不恢复旧前台，先重新观察；发送前 guard 目标不再前台则为 `not_sent`/`actionSent:false` |
| `INPUT_LEASE_BUSY` | 同进程另一真实输入操作持有租约且等待超时；未发送（`INPUT_LEASE_ABORTED` 映射 `OPERATION_LOCKED`） |
| `OPERATION_FAILED` | 其他执行失败；含 `scroll_no_effect`、`scroll_partial`、`text_not_found`、重复点击抑制（回执保留 `[repeat_suppressed]` 原文）等 |
| `OPERATION_TIMEOUT` / `DELIVERY_FAILED` | 执行超时/结果未知、输入未送达 |

滚动失败的细分原因在 `details.code`：`no_scroll_pattern` / `no_scroll_pattern_in_subtree` / `not_scrollable` / `point_not_in_target` / `no_element`（缺口码为 `CAPABILITY_UNAVAILABLE`）；`scroll_no_effect`/`scroll_partial`（`OPERATION_FAILED`）；百分比不可用时成功返回 `dispatched:true, moved:null, effect:'unverified'`（`details`/回执标注 `scroll_unverified`）。

`window.scroll` 还要求 `x`/`y` 在窗口截图范围内、`deltaLinesX`/`deltaLinesY` 为 `-10..10` 的整数且至少一个非零；`scroll` 需要快照带 `screenOrigin`。

## 8. 只读 UIA pattern 探针

`probe-uia-patterns` 用于只读统计目标窗口的 UIA pattern 覆盖，不注入输入：

```bash
node evals/probe-uia-patterns.mjs --window Notepad
node evals/probe-uia-patterns.mjs --pid 4242 --window-id 77 --max 300 --json
```

脚本：[probe-uia-patterns.mjs](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/probe-uia-patterns.mjs)、
[probe-uia-patterns.ps1](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/probe-uia-patterns.ps1)。

- 读取 ScrollPattern / TextPattern / Invoke / ExpandCollapse / SelectionItem / Toggle / Value 覆盖率；不截图、不点击、不写仓库。
- 探针用于决定哪些能力有忠实的 UIA 路径：当前实现据此提供 `scroll`（ScrollPattern）、`selectText`（TextPattern）、`performAction` 的窄子集（Invoke/ValuePattern.SetValue）；滚动与文本能力依赖目标控件实际暴露的 pattern。
- 历史只读样本与逐轮结论见 [EVIDENCE](EVIDENCE.md) §34（2026-11-22 探针）与 §42（selectText 真机验证）；不在当前参考文档中复用历史计数。

## 9. 安全、生命周期与边界

- `ptcBridge` 默认 `off`；普通 Agent 的工具面/prompt 不变。`on` 时只对 PTC preset 生效（standalone 无 `agentPresets` 时全局注册）。
- `computer_cua` 不直接调驱动做输入；输入经现有工具与 `guard/policy/stop/repeat`。`show`/`scroll`/`paste`/`selectText` 的 native 路径重新走策略；`selectText` 另拒绝密码元素/候选（`password_protected`）。`show`/`scroll`(UIA)/`selectText`(UIA) 不属于 `autonomy.systemInput` 范围；`paste`/组合键与 `useSystemInput` 路径受其约束。
- 子 Agent 默认不能移动真实指针；`useSystemPointer`/`useSystemInput` 的真实指针路径仍受 `autonomy.realPointer`/`autonomy.systemInput` 与子 Agent 限制约束。
- 内层工具与 direct native 的全局输入安全锁存统一映射为 `INPUT_CLEANUP_SUSPECT`；系统输入严格前置激活失败映射为 `SYSTEM_INPUT_ACTIVATION_FAILED`（`details` 保留 `actionSent:false`/`dispatchStatus:'not_sent'`/`retry:'reobserve'`）。
- 截图经 attachments 限额检查；render 不输出 base64。
- 没有新增可执行文件；`show` 复用 `tools/background-input.ps1`；`scroll`/`selectText` 使用持久 sidecar `tools/uia-scroll.ps1` / `tools/uia-text.ps1`（固定 argv、`shell:false`、按行 JSON 请求/响应、same-pid 校验、单请求超时重置、空闲退出）。`apply` / `computer_stop` / 卸载通过 `lib/lifecycle.js` 停止 UIA/密码/privateDrag sidecar 与 MCP transport。
- 请求作用域：`lib/request-scope.js` 是中性 `AsyncLocalStorage` 模块，PTC 与 observe 共用；同一次请求内惰性复用 `apps`/`windows` Promise，`getState`/自动观察可预取窗口列表；不跨调用保留，不新增工具参数/schema。
- 快照直通：`typeText`/`pressKey`/`mouseMove`/`click`（坐标）/`drag`/`scroll`/`paste`/`activate`/`show` 在显式 `windowId` 与当前 per-Agent 新鲜快照匹配 pid/window 时直接复用快照窗口与应用身份，跳过重复 `list_apps`/`list_windows`；无快照/不匹配/策略身份不足时回退原解析路径，保留 `WINDOW_NOT_FOUND`/`STALE_SNAPSHOT`/`POLICY_DENIED` 语义，不引入跨调用缓存（C20b）。
- 不是官方 provider：不注册 `computerUse`，不提供 `cuaAccess`/权限页/持久授权；官方 provider 与本插件可同时检测到桌面时 `status` 会提示只启用一套。
- 已知限制：单快照（per-Agent）、无应用级 AX、缺口方法不冒充、`sendKeyEvent` 不可用、`paste` 覆盖剪贴板（写后固定 400ms 沉降，较长外部剪贴板锁仍可能静默失败）、`performAction` 窄子集、`moveBy` 不可用（仅诊断）。

## 10. 验证与证据

| 范围 | 当前状态 |
|---|---|
| 离线 PTC | `tests/ptc.test.mjs` 232 项：门控/preset、协议校验、快照生命周期、动作映射、show/scroll/performAction/selectText/paste、selectText 策略重授权/sensitive/guarded/locked 与密码保护（F2d–F2i）、guarded 超时与全局输入锁存（F2f2/F2f3）、`systemInput` deny/ask 与 capabilities（F2j–F2o）、`normalized` 别名/互斥/越界、`moveBy` 诊断、键名规范化、`INPUT_CLEANUP_SUSPECT` 映射与 facade 透传（F3a–F3m）、缺口与选项错误矩阵、facade、策略/stop 继承、请求作用域与持久 UIA sidecar 生命周期 |
| 离线基线 | 42 套 / 1537 项（2026-12-29 工作树；历史 1507/1440；另独立 `tests/input-ownership.selftest.mjs` 10 项 PASS 不计入）；`npm run check` 通过（语法 127/127、docs:check 16、tasks 907）；`npm pack --dry-run --json` 131 文件 |
| 真机基线 | `node verify-runtime.mjs` 18/18；`node evals/probe-safety-runtime.mjs` 13/13；`node tests/live-action.e2e.mjs 3` 33/33；`release-live` 85/85（2026-12-29，EVIDENCE §117） |
| 真机 PTC | 自建 WPF fixture + 真实驱动：selectText（[EVIDENCE](EVIDENCE.md) §42）；paste 8/8、inputGap 8/8（§47）；WPF scroll 7/7 与 0.2.2 headless `run_code` 38/38、Web 四阶段 25/25（§38） |
| 宿主集成 | dsh 0.3.0-rc.1/rc.2/rc.3/rc.5、0.4.0-alpha.1 与 0.4.0-rc.1 mock host 的 PTC `run_code` 下一步 SDK 绑定 8/8（[EVIDENCE](EVIDENCE.md) §47/§51/§63/§76/§77/§81）；0.2.2 门控与降级见 §47 |
| 边界 | 真实模型端点上的 0.3 `run_code` 动作未在 rc.2 复跑；不把门控/离线当真实模型动作 pass；`expand` 的缓存结论仅见 [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md) §5.3 |

常用检查命令：

```bash
npm run check
npm test
node verify-runtime.mjs
node tests/live-action.e2e.mjs 3
node evals/probe-uia-patterns.mjs --window <benign>
npm pack --dry-run --json
```

PTC dogfood：`ptcBridge:on` + image-capable 模型；运行 §3 示例；确认 PTC preset 工具面 24 个、Standard 工具面不含 `computer_cua`、无 `userQuestions`、`computer_stop` 后 `computer_cua` 得到 `OPERATION_LOCKED`、`computer_resume` 后重新建立会话。

## 11. 参考

- [TOOLS](TOOLS.md) §11：`computer_cua` 参数与精简契约。
- [AUTONOMY](AUTONOMY.md) §10.1：PTC 对象层与策略边界。
- [COMPATIBILITY](COMPATIBILITY.md)：dsh 0.2.2/0.3 契约与 PTC 门控。
- [ARCHITECTURE](ARCHITECTURE.md)：`lib/ptc/*` 模块地图与请求作用域。
- 源码：`lib/ptc/protocol.js`（`METHOD_SUPPORT`/`METHOD_NAMES`/错误映射）、`lib/ptc/facade.js`（对象层）、`lib/ptc/tool*.js`（协议执行）、`lib/ptc/native.js`（show/scroll/selectText 桥）。
- 官方 Computer Use 引用：[CU-COMPARE](CU-COMPARE.md#11-官方-computer-use定义与引用) · [官方子系统文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/computer-use.zh.md) · [官方 CUA 核心包](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/computer-use/cua/README.zh.md) · [官方 Windows 后端](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/computer-use/cua-windows/README.zh.md)。
