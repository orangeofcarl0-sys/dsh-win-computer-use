# CONFIGURATION — 配置与环境变量

> 目的：完整说明 41 个配置键、环境变量覆盖、加载优先级、配置间交互与已知陷阱。
> 读者：部署者、集成者、排障者、需要改配置或宿主 profile 的维护者。
> 状态：当前实现（最后核对 2026-12-28；由 `npm run docs:check` 校验配置键数量与 `docs/ERRORS.md` 错误码覆盖；`fastMode` 为 opt-in 快速模式，默认 `off`）。
> 相关：[INSTALL](INSTALL.md) · [TOOLS](TOOLS.md) · [AUTONOMY](AUTONOMY.md) · [PTC](PTC.md) · [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md) · [ERRORS](ERRORS.md) · [DRIVER-SDK](DRIVER-SDK.md) · [WINDOWS](WINDOWS.md)。

## 1. 加载与优先级

配置来自 `apply(ctx, config)`，按 dsh 的 patch 层序合成，后加载的层覆盖同一键：

```text
插件包 cordis.patch.yml（默认值）
  → profile cordis.patch.yml
  → $DSH_HOME/cordis.patch.yml（install.sh 写这里）
  → --patch <file>（评测/探针 overlay，最高）
```

`apply()` 通过 `normalizeConfig(config, { surfaceMode })` 把配置归一化成内部 `cfg`：

- 补齐默认值与数组形态；
- 把 `extremePatterns` 编译成正则；非法正则会让 `apply()` 抛错，导致整棵插件树不加载；
- `verboseReceipts` 只有严格布尔 `true` 才生效；
- `surfaceMode=expand` 在缺少 dsh 0.3 能力（`AgentToolRegistry` / `ctx.tools.include` / `ctx.on`）时由 `apply()` 降级为 `dispatcher`，并记录 warning 与 `status` 提示。

当前版本为 0.9.0 已发布 + 2026-12-28 未发布工作树（含 `fastMode: balanced` opt-in）（2026-12-27 本机 dsh 升级 `0.4.0-rc.1`（官方 CU `0.4.0-rc.1`）的差异审计/链路核对/基础测试与基线同步，见 [EVIDENCE §81](EVIDENCE.md)；2026-12-24 dsh 0.4.0-alpha.1 兼容迁移、alpha subagent 输出解析、嵌套 `autonomy.approvalTimeoutMs` 与 `autonomy.systemInput`（默认 `auto`）、严格系统输入前置失败语义、PTC `normalized` 别名/`moveBy` 诊断、Windows 键名规范化、全局输入安全锁存与清理语义、C28 残余延迟优化、C23 主路由探针与复杂任务对比、回执/验证/generation fence/观察帧与有界/宿主窗口保护/opt-in `computer_batch`/可选视觉增强；默认路径持久 MCP/PowerShell sidecar 优化、生命周期收敛与 per-Agent 状态修复自 0.8.0 起）；版本历史见 [CHANGELOG](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/CHANGELOG.md)。以下 41 个顶层键均为当前实现（`systemInput` 是 `autonomy` 嵌套子键，不增加顶层键数）。

## 2. 配置键总表

41 个顶层键按域分组列出。`autonomy` 的嵌套子键在 §2.7 单独列出，不改变顶层键计数。

### 2.1 观察与工具面

| 键 | 类型 | 默认 | 枚举/范围 | 作用 |
|---|---|---|---|---|
| `ttlMs` | number | `60000` | 任意毫秒 | 每个 Agent 当前观察快照的有效期；过期动作 `[snapshot_expired]`。过大增加陈旧风险；`0` 会立即使快照过期 |
| `maxElements` | number | `120` | 任意正整数 | 单次观察最多编号元素数；调用级 `maxElements` 可覆盖。过大增加上下文成本 |
| `observeDedup` | string | `summary` | `brief`/`summary`/`off` | 同窗口未变时的降噪：`summary` 带关键控件与编号摘要，`brief` 只回一行，`off` 每次全量 |
| `fastMode` | string | `off` | `off`/`balanced` | **opt-in 快速模式（Fast Mode 2.0）**：`balanced` 时，默认/`ax` 观察且非 `force`/`query`/`annotate`/`ocr`/`depth` 时，小树与大 AX 树都默认 `detail=smart`（紧凑索引：编号/角色/短标签、值角色短值、状态标记、紧凑坐标 `@x,y`），按估算文本预算（约 4200 字符 / 32–200 节点）展示（预算内全部保留）；完整可交互树仍写入快照；fastMode 下 `query` 本地过滤并保留快照/编号可直接动作；header 条件提示按窗口去重，坐标空间/权限面等静态说明按 Agent 去重；native/vision 自动 `imageDedup`；PTC `getState` 的 `tree` 用 compact 渲染且 elements/token 完整。显式 `detail` 只覆盖行格式，显式 `max_nodes` 覆盖展示上限，`force:true` 恢复完整树；其他模式保持默认。 |
| `imageDedup` | string | `off` | `off`/`auto` | 截图去重（默认 off）：`auto` 时同 Agent/窗口/模式/裁剪/尺寸且上一帧字节相同跳过重复附件并返回 `imageSkipped:true`；`force_image:true` 强制重发；不替代 AX 降噪/快照语义 |
| `surfaceMode` | string | `dispatcher` | `dispatcher`/`hybrid`/`expand` | 工具面：`dispatcher` 2 可见/23 隐藏；`hybrid` 2+5 热工具/18 隐藏；`expand`（实验性，dsh 0.3+）初始 2 可见/23 隐藏，经 `computer_do({action:"expand", groups?})` 按 Agent 追加隐藏工具（只增不减、幂等、下一条模型请求生效；0.2.2 降级为 `dispatcher`） |
| `verboseReceipts` | boolean | `false` | 只有 `true` 生效 | 动作回执附原始 JSON，排障用；字符串 `"true"` 不生效 |

### 2.2 动作与投递

| 键 | 类型 | 默认 | 枚举/范围 | 作用 |
|---|---|---|---|---|
| `deliveryMode` | string | `auto` | `background`/`auto`/`foreground` | 后台优先；`auto` 命中 `background_unavailable` 自动前台，必要时 L3 绕前台锁并恢复原前台 |
| `uiaPatterns` | string | `off` | `off`/`auto` | **语义化非独占投递（opt-in）**：`auto` 时驱动 L1 对元素点击明确 `background_unavailable` 后，在 L2/L3 前尝试插件侧 UIA Pattern sidecar（CheckBox→Toggle、RadioButton/TabItem/ListItem/TreeItem→SelectionItem.Select、Button/SplitButton/Hyperlink/MenuItem→Invoke、ComboBox→ExpandCollapse）；按 pid/hwnd+role+name+快照矩形唯一匹配，Toggle/SelectionItem/ExpandCollapse 读回状态确认；已派发未确认/超时只报 `unverifiable`，不重试、不升级前台；`off` 零 spawn、行为不变 |
| `preemptionPolicy` | string | `stealth` | `stealth`/`decisive`/`takeover` | **前台抢占策略（opt-in；默认 `stealth` 保持原让出优先行为）**：`stealth` 等待用户安静、仍活跃则 `USER_ACTIVE` 不发送、恢复时活跃则跳过（任务可延长、不阻断用户）；`decisive` 短等待约 120ms 后即使仍检测到活跃也直接前置接管一次、动作后只要前台仍是代理目标就 CAS 还原（用户切到别的窗口则让出），若用户键入/点击与动作窗口重叠则把 `confirmed` 降为 `unverifiable` + `user_interference` 并标可疑（不谎报成功）；`takeover` 不等待，动作期间启用短时输入隔离（低级键鼠过滤器仅放行注入输入，保留 Windows 安全注意键 Ctrl+Alt+Del；看门狗 ≤5000ms、helper 退出/异常自动移除），前置→动作→CAS 恢复→解除隔离；隔离不可用时明确降级 `decisive` 并在回执注记。作用域：经 `cuaDeliver` 的前台动作（click/type/key/scroll/原生 drag）；private-drag/activate/app_launch/hover/后台通道沿用原准入 |
| `maxClickHoldMs` | number | `5000` | `0`–`5000` | `computer_click.hold_ms` 的插件侧上限；超过直接拒绝，不静默退化为普通点击。驱动是否接受 `hold_ms` 由能力标志 `clickHold` 决定（0.52.13 为 `false`） |
| `inputGapMs` | number | `0` | `0`–`10000` | `>0` 时，在可能发送前台/系统输入的入口（click/type/key/scroll/drag、activate、hover real、app_launch bring_to_front）前等待最近键鼠输入空闲至少该毫秒数；默认 `0`＝关闭等待式门禁（默认活动准入仍生效，见 §7/§3 说明）。`GetLastInputInfo` 不是安全边界；实测记录见 [EVIDENCE](EVIDENCE.md) §47 |
| `actionGuard` | string | `on` | `on`/`off` | 同窗口、同目标、同投递模式等签名在 5s 内重复且期间观察未报告界面变化 → `[repeat_suppressed]`；只作用于 `computer_click`/`computer_right_click` |
| `batchMode` | string | `off` | `off`/`on` | 可选隐藏 `computer_batch`（默认 off，off 时直接 `[batch_disabled]` 且零步骤执行）；`on` 时仍需显式 `snapshot_id`，逐项走完整守卫/策略/回执，默认 fail-fast，`allow_unverified` 仅放行 `ok:true+unverifiable+actionSent:true` |
| `verifyAfterAction` | string | `off` | `off`/`auto` | 实验性：click 家族/key 的 unverifiable/suspected_noop 后抓一次无截图状态，把差分写进回执；每次约 +2s，会刷新快照 token/TTL |
| `supersession` | string | `note` | `off`/`note`/`enforce` | 同快照连击：`note` 附一致性注记，`enforce` 第二次动作拒绝 `[snapshot_consumed]`，`off` 全关 |
| `cursorTheme` | string | `cua.default` | 主题 id | 虚拟光标主题；设置失败回退 `cua.default` |
| `cursorMotion` | string | `auto` | `off`/`auto`/`human` | `auto` 仅确定前台投递最多 1 次移动（auto/background 的后台优先路径不滑行）；`human` 保留 5 段弧线；`off` 不滑行 |

### 2.3 委派与安全

| 键 | 类型 | 默认 | 枚举/范围 | 作用 |
|---|---|---|---|---|
| `taskTimeoutMin` | number | `5` | 调用级 1–60 | `computer_task` 默认超时；调用方 `timeout_min` 覆盖 |
| `maxTaskCalls` | number | `3` | 正整数 | 每会话委派次数上限；`0`/非正数仍回退 `3` |
| `allowedApps` | string[] | `[]` | 应用名/`aumid:`/`path:`/可执行路径 | 应用白名单；空＝不限制。约束操作类工具（click/type/key/scroll/drag/set_value）、`computer_menu`/`computer_hover`/`computer_activate`/`app_launch`；观察与 `app_list` 不受限 |
| `passwordScan` | string | `auto` | `auto`/`off` | Windows UIA 结构密码扫描；`auto` 使用持久 sidecar（`off`＝零 spawn，退回启发式）。同窗口重复观察在 5s 结构性指纹短缓存内复用上次扫描结果并跳过预热/扫描（最多 16 条、固定 TTL、失败不缓存；若存在未被启发式或缓存密码矩形覆盖的文本输入盲区则强制重扫；输入动作前后与 stop/resume/apply 清空）；扫描失败/超时返回 `null` 并降级启发式，不阻塞观察 |
| `extremePatterns` | string[] | `[]` | 正则源字符串 | 命中元素标签时附警告注记，**不阻断**；非法正则会在 `apply` 抛错 |

### 2.4 输入回退与驱动

| 键 | 类型 | 默认 | 枚举/范围 | 作用 |
|---|---|---|---|---|
| `xamlKeyFallback` | string | `off` | `off`/`auto` | 实验性：XAML 组合键失败时自动“点菜单栏项 → 点唯一菜单项”；歧义/缺失即停 |
| `xamlPressFallback` | string | `off` | `off`/`auto` | 实验性：`ctrl+a`/`alt+f` 允许一次前台 `press_key`；不含 Alt+Tab |
| `driverProfile` | string | `auto` | `auto`/`legacy`/`latest` | `auto` 按版本推断并自适应；`legacy` 强制旧形态；`latest` 强制新形态。排障/回退用 |
| `dragEngine` | string | `auto` | `auto`/`private` | `auto` 驱动 ≥0.39 且探测可用走原生 modifier drag；`private` 强制私有 helper；`dwell_ms` 始终私有 |

### 2.5 视觉与诊断

| 键 | 类型 | 默认 | 枚举/范围 | 作用 |
|---|---|---|---|---|
| `nativeImage` | string | `auto` | `auto`/`full`/`compact` | `auto` 超附件限额回退 ax/vision；`full` 始终原图；`compact` 当前驱动必然报错（不能整窗缩放） |
| `visionProvider` | string | `deepseek-official` | provider id | `vision` 观察者 provider |
| `visionModel` | string | `deepseek-flash` | 模型 id | `vision` 观察者模型；必须声明 image 输入 |
| `visualEnhance` | string | `off` | `off`/`auto` | 可选视觉增强模块（默认 off）：`auto` 才允许 `screen_observe` 的 `ocr`/`annotate`（稀疏 UIA 自动补 OCR）、动作 `verify_region`、`computer_verify`/`wait_for` 的 `visual_expect`、隐藏只读 `computer_popup`；按需懒启动 WinRT OCR/像素/弹窗 helper，失败返回 `unavailable` 不改动作成功；off 时显式请求 `[visual_enhance_disabled]` 且零 spawn |
| `hostWindowGuard` | string | `auto` | `auto`/`off` | 宿主自身窗口保护：`auto` 对可确定识别的宿主窗口/进程拒绝动作工具（`[host_window_protected]`，不消费快照、零驱动调用）；观察/验证/等待/状态仍允许；身份只用显式宿主信息/测试注入/同族进程扫描，不按标题猜测；默认测试/Node 环境零侧车 spawn |
| `trajectoryFile` | string | `''` | 文件路径 | 非空时写 CU 轨迹 JSONL；`DSH_CU_TRAJECTORY_FILE` 可覆盖。开启后插件会写本地文件 |

### 2.6 实验性后台输入

| 键 | 类型 | 默认 | 枚举/范围 | 作用 |
|---|---|---|---|---|
| `backgroundInput` | string | `off` | `off`/`auto` | B0：快照没有可交互 UIA 元素时，click 走 `WM_*`/`BM_CLICK`，plain key/text 走 `WM_KEY*`/`WM_CHAR`；不移动光标/前台，未验证 |
| `syntheticPointer` | string | `off` | `off`/`auto`/`promote` | B1：`auto` 对无 UIA 的 pointer/触控目标注入带 anchor 的合成触控左单击；`promote` 对普通 message 窗口注入无 anchor 单点触控，由系统提升为鼠标消息；不移动光标/前台；遮挡失败关闭；需要 `allowedApps` 非空 |
| `anchoredInput` | string | `off` | `off`/`cursor`/`cursor-clip`/`window` | B2/B3：`cursor` 临时移光标 + `BlockInput`；`cursor-clip` 免提权，用 `ClipCursor` 把光标限制在目标 5×5 区域（不阻塞键盘）；`window` 临时移窗口。只左单击；需要 `allowedApps` 非空；会动光标/窗口 |

三键全 `off` 时 B0/B1–B3 插件后台路由不启用，纯后台路径零 PowerShell spawn；但默认活动准入在首次真实输入/前台/激活路径会懒启动同一 helper 的只读 `activity` 命令（不占 driver 串行队列，空闲 120s 退出；冷启动约 1.5s，之后约 4ms/次）。B1/B2/B3 只对“没有可交互 UIA 元素”的快照生效；有 Button/Edit/MenuItem 等仍走 driver/UIA。组合键/modifier/`foreground=true`/`deliveryMode=foreground`/`from_zoom` 一律跳过本功能。详见 [BACKGROUND-INPUT](BACKGROUND-INPUT.md)。

### 2.7 自治与策略

| 键 | 类型 | 默认 | 枚举/范围 | 作用 |
|---|---|---|---|---|
| `autonomy` | object | `{}` | 见下 | 自治策略；默认 `mode:auto`，零提示 |
| `autonomy.mode` | string | `auto` | `auto`/`locked`/`guarded` | auto 零提示；locked 只允许 `allowedApps`；guarded 仅敏感应用/真实指针会话级询问 |
| `autonomy.blockedApps` | string[] | `[]` | 应用名/`aumid:`/`path:` | 永久拒绝该应用的操作；观察仍可用 |
| `autonomy.sensitiveApps` | string[] | `[]` | 应用名/`aumid:`/`path:` | auto/locked 只读；guarded 首次操作询问 |
| `autonomy.realPointer` | string | `auto` | `auto`/`deny` | 主 Agent 真实指针；`deny` 时虚拟悬停仍可用 |
| `autonomy.systemInput` | string | `auto` | `auto`/`ask`/`deny` | 系统输入策略：`auto` 保持现状；`ask` 会话级询问（批准按 Agent 缓存、子 Agent 拒绝）；`deny` 拒绝显式前台/组合键/修饰键/真实指针/私有拖拽/B1–B3 并禁止 `deliveryMode=auto` 自动 L2/L3 升级，仍允许后台 UIA/PostMessage/B0、只读与窗口激活/焦点管理；`locked` 不自动强制 `deny` |
| `autonomy.subagents.realPointer` | string | `deny` | `deny`/`inherit` | 子 Agent 真实指针；默认 deny（有意的安全收紧） |
| `autonomy.subagents.delegation` | string | `allow` | `allow`/`deny` | 是否允许 `computer_task`；locked 强制 deny |
| `autonomy.approvalTimeoutMs` | number / false | `false` | `false` 或 1–2147483647 | guarded 询问超时毫秒；仅正整数时向宿主 `userQuestions.ask` 传 `timeoutMs`（需 dsh 0.3.0-rc.3+ 支持）；超时 fail-closed 不缓存；默认 `false` 不改变旧宿主行为 |

策略在 `guard` 之后、动作之前判定；拒绝不消费快照、不进入重复抑制、不调用驱动。应用身份按快照 `appName`/稳定身份（`aumid:` 匹配 bundleId，`path:` 匹配 launchPath）匹配；`app_launch` 同时读取 `name`/`bundle_id`/`launch_path`（旧调用方把路径放进 `bundle_id` 时兼容映射到 launchPath）；无快照的 menu/hover/activate 无法套用应用级规则。`locked` 且 `allowedApps` 为空时 fail-closed（观察仍可用）。guarded 需要宿主 `userQuestions` 服务；缺失/取消/超时/子 Agent 一律拒绝；`autonomy.approvalTimeoutMs` 默认 `false`（不向旧宿主传 `timeoutMs`）。`autonomy.systemInput` 在显式系统输入请求前判定，并在 `deliveryMode=auto` 隐式 L2/L3 升级前按需复用同一策略/批准缓存；严格前置激活失败返回 `[system_input_activation_failed]`（未发送、保留快照与批准缓存）。完整语义见 [AUTONOMY](AUTONOMY.md)。

### 2.8 PTC 对象桥接

| 键 | 类型 | 默认 | 枚举/范围 | 作用 |
|---|---|---|---|---|
| `ptcBridge` | string | `off` | `off`/`on` | `on` 时对 PTC preset 的 Agent 额外声明 `computer_cua`（工具面 25 → 26），并提供 `lib/ptc/facade.js` 对象层；默认 25 工具面不变 |

- `on` 只影响 PTC preset；没有 `agentPresets` 服务的 standalone 组合会全局注册（便于嵌入式/测试）。
- `computer_cua` 不进入 dispatcher catalog；不能经 `computer_do({action:"call"})` 路由。
- PTC 与 observe 共用中性 `lib/request-scope.js` 请求作用域：单次请求内复用 `apps`/`windows` 解析与预取窗口（无跨调用缓存）；`apply`/`computer_stop`/卸载通过 `lib/lifecycle.js` 统一清理 sidecar 与 MCP transport。
- `show` 复用 `tools/background-input.ps1`（`SW_SHOWNOACTIVATE`）；`scroll`/`selectText` 使用持久 UIA sidecar（`tools/uia-scroll.ps1` / `tools/uia-text.ps1`，按行 JSON、单请求超时重置、空闲退出、`apply`/`computer_stop`/卸载清理）；`performAction` 只支持 Invoke/ValuePattern.SetValue；`paste` 为 text-only 且覆盖剪贴板；`sendKeyEvent` 返回 `CAPABILITY_UNAVAILABLE` 与替代路径。
- 完整契约、方法矩阵、错误码与探针见 [PTC](PTC.md)。

## 3. 环境变量

| 变量 | 默认 | 作用 | 优先级 |
|---|---|---|---|
| `CUA_DRIVER_BIN` | — | 显式指定 `cua-driver` 路径 | 高于 PATH/常见路径 |
| `CUA_DRIVER_VERSION` | — | 覆盖版本探测（离线测试/排障） | 高于 `--version` |
| `CUA_DRIVER_PROFILE` | — | 覆盖兼容档 `auto/legacy/latest` | **低于**配置 `driverProfile` |
| `CUA_CALL_TIMEOUT_MS` | `30000` | 单次驱动调用超时（最小 1000） | — |
| `CUA_SESSION` | `dsh-win-computer-use-<pid>` | 驱动会话 id；默认按进程生成，避免持久 MCP transport lease 残留冲突；element_token/zoom 快照按 session 归属 | 高于默认 |
| `CUA_DRIVER_TRANSPORT` | Windows 默认 `mcp`；其它平台 `cli` | `cli` 强制每次 `cua-driver call`；`mcp` 启用持久 MCP（初始化失败/旧驱动仍回退 CLI 并记忆到进程结束）；默认 Windows 平台优先 MCP | 高于默认 |
| `CUA_DRIVER_SOCKET` | `\\.\pipe\cua-driver`（Windows） | MCP/daemon 命名管道端点；仅自定义安装时覆盖 | 高于默认 |
| `DSH_CU_TRAJECTORY_FILE` | — | 轨迹 JSONL 路径 | **高于**配置 `trajectoryFile` |
| `DSH_POWERSHELL` | `powershell.exe` | 指定 PowerShell 可执行文件（所有 sidecar 共用） | — |
| `S4_TEMP` / `DSH_TEMP` | 用户 TEMP | 私有拖拽 `Add-Type` 编译临时目录；`S4_TEMP` 是历史命名，保留兼容 | — |
| `ZHIPU_API_KEY` / `GLM_API_KEY` | — | GLM 视觉兜底；未配置则该路径停用 | — |
| `GLM_API_BASE` | 智谱官方端点 | GLM 端点 | — |
| `GLM_VISION_MODEL` | `glm-4.6v-flash` | GLM 首选模型 | — |

不读取任何密钥文件；key 只从环境变量读取，不写入日志/回执。

## 4. 交互矩阵

| 组合 | 行为 |
|---|---|
| `supersession: enforce` × `verifyAfterAction: auto` | 复核会刷新快照并换新 token，但 `markConsumed` 仍在；同一快照的下一步可能 `[snapshot_consumed]`。A/B 用默认 `note` |
| `xamlKeyFallback: auto` × `xamlPressFallback: auto` | `ctrl+a` 仍菜单优先，菜单不可用才 press；`alt+f` 直接 press。想让 press 优先可把 `xamlKeyFallback` 设为 `off` |
| `nativeImage: auto` × 模型 image 能力 | 当前 route 不声明 image：`native` 直接拒绝；`screen_zoom` 也不可用。`vision` 可作替代 |
| `driverProfile: legacy` × `dragEngine: auto` | legacy 清空现代能力标志，drag modifier 默认走私有 helper |
| `dragEngine: private` × `from_zoom` | 私有拖拽不支持 `from_zoom`，明确报 `[private_drag_zoom_unsupported]` |
| `allowedApps` × 观察/启动 | 只约束操作类与 app 类工具；`screen_observe`/`app_list` 不受限；`app_launch` 受 `allowedApps` 与策略名单约束 |
| `nativeDialogs: auto` × 标准 MessageBox | 空 AX + 同 pid `#32770` modal → `native-dialog` 按钮；点击走 `BM_CLICK`（异步/未验证）；触发模态的 UIA click 仍可能 30s |
| `nativeDialogs: off` × 模态 | 不 spawn Win32 对话框 helper；UIA 树为 0 时回到原有 30s/桌面降级路径 |
| `nativeMenus: auto` × 经典 HMENU | 只在驱动结构化拒绝后解析 `GetMenu` 路径并 `PostMessage(WM_COMMAND)`；`effect:unverifiable`，不要重复 |
| `nativeMenus: auto` × MenuStrip/WPF/WinUI | `GetMenu` 为 0 → `no_hmenu`；明确不支持，不回退像素/坐标 |
| `nativeButtonTrigger: auto` × 标准 Button | 只对唯一匹配的 Win32/WinForms Button 发 `BM_CLICK`；1.2s 级返回；10s latch 防重复；`effect:unverifiable` |
| `nativeButtonTrigger: auto` × WPF/WinUI/ToolStrip | 没有独立标准 BUTTON 子 HWND → `no_match`，回退 driver；不会误点相邻同名控件 |
| `nativeButtonTrigger: auto` × 模态已打开 | 主窗口 owner 被禁用 → `owner_disabled`，不回退 driver；先 observe 同 pid 对话框 |
| `supersession: enforce` × `computer_batch` | 每步仍消费快照；`enforce` 下后续步骤可能 `[snapshot_consumed]` 而 fail-fast 停止；需要批量时用默认 `note` 或重新观察 |
| `imageDedup: auto` × `screen_observe`/`screen_zoom` | 同帧跳过附件但 `imageHash` 照常返回；`force_image:true` 强制重发；与 AX `observeDedup` 独立 |
| `batchMode: on` × `supersession/actionGuard/autonomy` | 每步仍经完整管线：重复抑制/策略/stop 锁存/宿主保护照常生效，任一步失败/未确认即停（`allow_unverified` 仅放宽 `unverifiable`） |
| `visualEnhance: off` × OCR/像素/弹窗/visual_expect/verify_region | 直接 `[visual_enhance_disabled]`，零 helper spawn、零快照/动作副作用；`auto` 才懒启动 sidecar，`apply`/`computer_stop`/卸载清理 |
| `hostWindowGuard: auto` × 宿主窗口动作 | 动作拒绝 `[host_window_protected]` 且不调用驱动；观察/验证/状态仍可用；身份未知时放行（仅 `process` pid 不按标题误拦） |
| `backgroundInput: auto` × 有可交互 UIA | 不接管；继续 driver/UIA。只有快照没有 Button/Edit/MenuItem 等可交互角色时才走插件消息通道 |
| `syntheticPointer: auto` × `allowedApps: []` | 不接管（B1/B2/B3 的强制安全闸）；B0 不受此限制 |
| `syntheticPointer: promote` × 普通 message 窗口 | 无 anchor 单点合成触控被系统提升为鼠标消息；探针 `MOUSEDOWN/MOUSEUP`；不移动光标/前台；应用语义未验证 |
| `syntheticPointer: promote` × pointer/touchWindow | 不接管；pointer 契约继续 `auto` 或 driver |
| `anchoredInput: cursor/window` × 脏桌面 | 光标/窗口被外部改动时失败关闭（`background_input_cursor_changed` / 还原失败），不抢回用户改动 |
| `anchoredInput: cursor` × `BlockInput` 被拒 | 失败关闭并返回 `background_input_block_input_denied` + `win32_error`/`diagnostics`；不移动光标、不回退 driver。可改用 `cursor-clip` 或前台 |
| `anchoredInput: cursor-clip` × 光标仍在移动 | 300ms 静默预检失败 → `background_input_desktop_busy`；未移动光标、未发送。停止动鼠标后重试 |
| `anchoredInput: cursor-clip` × `ClipCursor` 被拒 | `background_input_clip_anchor_failed`；未移动光标、未发送。改用 `cursor` 或前台 |
| `backgroundInput: auto` × 组合键/modifier/foreground | 一律跳过插件通道；组合键继续前台，modifier 继续前台 |
| `passwordScan: off` × `computer_type` | 结构位扫描关闭，只剩角色/标签/掩码启发式；经典 Win32 `ES_PASSWORD` 可能漏标 |
| 默认活动准入（无新配置键）× 真实输入/前台入口 | 显式前台/组合键/modifier/私有拖拽/hover(real)/B1–B3/activate/`app_launch` 真实驱动路径前读取桌面活动（helper `activity` 返回 `capturedAtUtc` 精确换算 `lastInputAt`；仅可完全证明在本进程短自有注入窗口内的输入才扣除，长/交叠/歧义 fail-closed；helper 8ms watcher 记录最近输入类别 `inputKind` move/button/key，仅存类别/时间戳不存按键内容）；仅外部鼠标移动（`passiveMoveOnly`，无近期按键/键盘）在 explicit/同窗自动升级下不阻塞，但需 90ms 光标稳定确认；点击/键盘/未知旧响应按 deliberate，阈值显式/前台 <1000ms、同窗自动 L2/L3 与长手势 <1500ms；真实探针默认自适应等待（显式约 max(1200, 阈值+400)ms、上限 2200ms；持续输入预算耗尽仍 `USER_ACTIVE`；单次点击/按键安静后自动继续）；发送前 transport `preSendGuard` 复查（队列出队/child ready 或 CLI spawn 前，拒绝→`not_sent`）并做 120ms 双采样稳定确认（新 deliberate 输入/光标移动/前台变化拒绝）；B1–B3 与私有拖拽对鼠标移动仍让出（`allowPassiveMove:false`）；自动 L2/L3 目标不在前台一律 `FOREGROUND_CONTENDED`；前台恢复采用 CAS，`restoreForeground` 仅 deliberate 活跃时跳过、不抢回；`app_launch` 持 `app-launch` 租约。仅需真实输入时才懒启动 helper，纯后台路径零 spawn |
| 自动 L2/L3 升级（`deliveryMode=auto`）× 用户活动 | 策略通过后再做活动/前台复查：用户活跃 → `USER_ACTIVE`；目标不在前台时自动升级一律 `FOREGROUND_CONTENDED`（不按空闲时长抢前台，需显式 `computer_activate`/`foreground=true`）；L1 未验证（可能已发送）被拦截时保留 `possibly_sent`/`userActive`，不冒充 not_sent |
| 进程内真实输入租约（无新配置键） | 同进程多 Agent/PTC/batch 的前台流程、私有拖拽、真实指针悬停、B1–B3、activate/前置与 PTC paste 整段串行；等待超时 `INPUT_LEASE_BUSY`，stop/resume/apply 取消等待者 `INPUT_LEASE_ABORTED`；后台 L1/读不占租约。只覆盖本进程，不宣称跨进程互斥 |
| `inputGapMs: >0` × 前台/系统输入入口 | 在 click/type/key/scroll/drag、activate、hover(real)、app_launch bring_to_front 之前等待最近输入空闲；不满足返回 `✗ [USER_ACTIVE]` 且本次未发送。`inputGapMs=0` 时不做等待式轮询（仍有上面的默认活动准入）；输入空隙 helper 不可用/探针失败时 fail-closed 返回 `ACTIVITY_UNAVAILABLE`，不静默放行 |
| `passwordScan: auto` × 持久 sidecar | 同一 PowerShell 进程复用 `Add-Type`；请求超时从入队计时；同窗口 5s 结构指纹短缓存命中时跳过预热/扫描（标题/元素结构/几何/标志、TTL 变化、文本输入盲区或输入动作前后清空即重扫）；失败/超时降级启发式；`apply`/`computer_stop`/卸载停止并清缓存 |
| `CUA_DRIVER_TRANSPORT` × 旧驱动或初始化失败 | 首次调用失败后自动回退固定 argv `cua-driver call` 并记忆；显式 `stop` 不触发 CLI 回退并 reject pending；`computer_resume` 重新握手/建会话 |
| `ptcBridge: on` × `surfaceMode: expand` | 两套 `AgentToolRegistry` 可共存：PTC preset 额外有 `computer_cua`；expand 隐藏工具在 PTC 中以 `run_code` SDK 绑定于下一步出现；互不污染可见集 |
| `surfaceMode: expand` × dsh 0.2.2 | 记录 warning 并降级 `dispatcher`；`status` 明示降级，不复活旧全局兜底 |

## 5. 示例

### 5.1 最小（默认）

```yaml
- id: dsh-win-computer-use
  name: dsh-win-computer-use
  config:
    surfaceMode: dispatcher
    ttlMs: 60000
    maxElements: 120
    deliveryMode: auto
```

### 5.2 `hybrid` 工具面

```yaml
- id: dsh-win-computer-use
  name: dsh-win-computer-use
  config:
    surfaceMode: hybrid      # 2 + click/type/key/scroll/verify 直接可见
    ttlMs: 60000
    maxElements: 120
```

### 5.3 `expand` 实验工具面（dsh 0.3+）

```yaml
- id: dsh-win-computer-use
  name: dsh-win-computer-use
  config:
    surfaceMode: expand      # 初始仍 2 个稳定入口；需要时 computer_do({action:"expand", groups:["actions"]})
    ttlMs: 60000
    maxElements: 120
```

- 默认仍是 `dispatcher`；`expand` 仅 dsh 0.3+ 支持（`AgentToolRegistry` + `ctx.tools.include` + `ctx.on`），只增不减、无自动回落/回收；新工具从下一条模型请求起可调用（当前步骤调用会 `UNKNOWN_TOOL`）。
- 0.2.2 缺少上述能力时记录 warning 并降级为 `dispatcher`；`status` 会明示。
- 状态与证据：离线 `dynamic-surface` 71 项；dsh 0.3.0-rc.1/rc.2/rc.3/rc.5/0.4.0-alpha.1 mock host 验证 tool-addition、`Session.toolHistory` 重启/fork、PTC 下一步 SDK、0.2.2 降级（[EVIDENCE](EVIDENCE.md) §47/§51）；真实 `opencode-go/deepseek-v4.1-flash` 3×3 实测 9/9 pass，但无重复收益、总 token 更高且该路由未声明 `toolUpdate` → 保持 opt-in、默认 `dispatcher`，不宣称缓存收益；DeepSeek 官方 `addition-only` 主路由 2026-12-16 1 轮 smoke 因 QUOTA ENV（EVIDENCE §65），用户决定官方 API 实验暂时延期，正式矩阵未执行。详见 [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md)。

### 5.4 排障/回退

```yaml
- id: dsh-win-computer-use
  name: dsh-win-computer-use
  config:
    driverProfile: legacy    # 不发 tree_format；modifier drag 走私有
    dragEngine: private      # 原生 modifier 异常时
    deliveryMode: foreground # 目标必须真实前台时（更慢）
    observeDedup: off        # 怀疑降噪掩藏变化时
    verboseReceipts: true    # 看原始回执
```

### 5.5 评测/诊断

```yaml
- id: dsh-win-computer-use
  name: dsh-win-computer-use
  config:
    surfaceMode: dispatcher
    observeDedup: off        # 避免降噪影响逐轮对比
    passwordScan: off        # 离线/无 PowerShell 环境零 spawn
    trajectoryFile: <path>/run.trajectory.jsonl
```

### 5.6 快速模式（`fastMode: balanced` 与手动候选预设）

**`fastMode` 是 opt-in 默认行为开关（默认 `off`；顶层 41 键）**：

```yaml
- id: dsh-win-computer-use
  name: dsh-win-computer-use
  config:
    fastMode: balanced   # 仅大 AX 树自动有界观察；默认 off
```

`fastMode: balanced` 的实际语义（Fast Mode 2.0，2026-12-30 实现；基于 [EVIDENCE §86–§88](EVIDENCE.md) 与 §123）：

- 对 **`mode` 为默认/`ax`、存在可交互元素且未显式传 `force`/`annotate`/`ocr:true`/`depth`** 的观察统一启用 smart 紧凑索引（小树也默认 smart）；`force:true` 完全恢复完整树；
- 未显式传 `detail` → 默认 `smart`（保留所有可交互元素的紧凑行：短角色/标签、值角色的短值、密码 `***`、disabled/checked/selected/expanded 标记、紧凑 `@x,y`）；未显式传 `max_nodes` → 按估算文本预算（约 4200 字符；最少 32、最多 200 节点）动态决定展示数量；
- **展示可以截断，能力层不截断**：fastMode 观察仍把完整可交互树写入快照；`screen_observe({query})` 在 fastMode 下优先在本地快照内过滤并保留当前快照/编号（可直接动作、不清快照）；只有无匹配快照时才回退驱动 query（旧语义清除快照）；
- header 条件提示（输入/另存为/文档/地址栏等）按 per-Agent/窗口指纹去重；坐标空间/权限面等静态说明按 per-Agent 全局去重（文本变化时重新发送）；fastMode 自动启用 `imageDedup`（同帧跳过附件，`force_image:true` 仍可强制）；
- PTC `getState` 保持完整 `elements`/token，但 `tree` 在 fastMode 下使用 compact 文本渲染；
- 显式 `detail` 只覆盖行格式（仍受动态预算），显式 `max_nodes` 只覆盖展示上限；结果返回 `totalElementCount/shownElementCount/truncated/observeDetail`；
- P3 自动复核：fastMode 下对未验证/疑似空操作的 click 家族/key/press_key 动作自动附加 `post_observe`（复用 `runActionObserve`，+1 次无截图 UIA 读取，返回 changed/unchanged/structural/摘要，不改变默认 off 行为）；`unchanged` 注记明确快照保留且若本动作预期不改变 AX 可继续使用当前快照（减少多余 observe/zoom），`structural`/`stale`/`unavailable` 明确需重新观察；`native-dialog` 快照跳过自动复核（模态对话框 AX 常不可用）；同一窗口 `unavailable` 后进入 60 秒冷却（冷却期内跳过并计 `postDiffSkipped`，避免模态/无响应 UIA 连续追加超时）。`fastMode:balanced` + 显式 `depth` + cua-driver 0.87+ 时把 `max_depth` 下推给驱动（客户端仍保留 depth 过滤；0.87 实测与客户端过滤元素集合一致；其他版本/默认 off 仅客户端过滤）；每 Agent 统计 `fastMetrics`（observe/smart/truncated/localQueries/hintsDeduped/imageDedupSkips/ptcCompactStates/actions/observeAfterAction/postDiffTriggers/postDiffSkipped/postDiffStatuses/postDiffMs/depthPushdowns 等），每工具结束同步写入 trajectory summary 供 A/B 分析；
- 不自动启用 `batchMode`、`ptcBridge` 或工具可见性变更；这些仍按下述手动候选单独配置。

下面的手动候选预设用于 `imageDedup: auto`/`batchMode: on` 等独立能力（非默认；真实收益需按 [FAST-MODE-PLAN](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/FAST-MODE-PLAN.md) 的 E1–E3 测量确认，确定性测量与结果见 [EVIDENCE](EVIDENCE.md) §82–§88）：

```yaml
# 手动候选预设（非默认；与 fastMode 可独立组合）
- id: dsh-win-computer-use
  name: dsh-win-computer-use
  config:
    surfaceMode: dispatcher      # 保持 2 个稳定入口与稳定前缀
    observeDedup: summary        # 默认；brief 仅作单独 A/B 候选
    imageDedup: auto             # 同帧跳过重复附件；需要当前画面传 force_image=true
    nativeImage: auto            # compact 当前驱动必然报错，不列入预设
    batchMode: on                # 允许显式 snapshot_id 的 computer_batch 多步
    verifyAfterAction: off       # 不自动复核；改用显式 computer_wait_for
    deliveryMode: auto           # 保留自动升级，不用可靠性换速度
    inputGapMs: 0                # 默认；担心用户输入干扰时保持 >0
    # ptcBridge: on              # 仅会写 PTC run_code 的模型/任务可选
```

候选理由与边界：

- 相比默认配置，实际变化只有 `imageDedup: auto` 与 `batchMode: on`（其余是显式写出的默认值）；`ptcBridge: on` 为可选，只影响 PTC preset。
- `imageDedup: auto` 自动生效，不需要模型配合；只跳过同 Agent/窗口/模式/裁剪/尺寸且上一帧字节完全相同的附件，不改变快照 TTL/编号/token。要强制当前画面传 `force_image: true`。
- `batchMode: on` 只解除隐藏工具 `computer_batch` 的配置门；仍需显式 `snapshot_id`，每步走完整守卫/策略/快照/回执，默认 fail-fast。真实模型 A/B 中 `computer_batch` 在 3 步任务上降低 steps/wall/prompt tokens（[ENHANCEMENTS-AB](ENHANCEMENTS-AB.md) §3.4）；与 `supersession: enforce` 组合时每步仍消费快照，批量可能 `[snapshot_consumed]`，需要默认 `note` 或重新观察。真实模型 E1/可见性实验表明 `batchMode:on` 不会让模型自动选择 `computer_batch`，需要用户/任务提示或显式引导。
- `observeDedup: brief` 只作为单独 A/B 候选，不默认写入预设；它省略关键控件摘要，可能在模型需要回查编号时多一次观察。
- `detail`/`max_nodes`/`imageDedup`/`batchMode`/PTC 的收益、样本与限制见 [ENHANCEMENTS-AB](ENHANCEMENTS-AB.md) 与 [FAST-MODE-PLAN](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/FAST-MODE-PLAN.md)；`nativeImage: compact` 当前不可用（见 §6 第 1 条）。

## 6. 已知陷阱

1. **`nativeImage: compact` 当前必然失败**：驱动 zoom 不能整窗缩放（宽 ≤500px）。需要整窗图用 `full`，或改 ax/vision/`screen_zoom`。
2. **`maxTaskCalls: 0` 不禁用委派**：非正数回退 3。
3. **`taskTimeoutMin` 有两层默认**：schema 默认 5；若 `cfg` 缺失，`task.js` 内部回退 10。正常 `apply` 不会走到 10。
4. **`ttlMs` 不做上限**：设得过大不会报错，但界面变化后旧快照仍可用，风险由调用方承担。
5. **`trajectoryFile` 会写本地文件**：默认 `PERMISSIONS.md` 的“无文件写入”指默认路径；开启轨迹是显式 opt-in。
6. **`extremePatterns` 非法正则会让 `apply` 失败**：整棵插件树不加载；先在本地验证正则。
7. **`verboseReceipts` 只有严格 `true` 才生效**：字符串 `"true"` 不算。
8. **`cursorTheme` 失败静默回退**：回执/状态里可能只看到 `cua.default`；自定义主题先用 `cua-driver cursor-theme` 安装。
9. **`actionGuard` 不拦 `double_click`**：双击有明确语义；重复抑制只覆盖 click/right_click，且签名包含目标/投递模式/count/modifier/from_zoom/hold_ms。
10. **`verifyAfterAction` 会延长 TTL**：复核刷新 `at`；长流程中可能让快照“看起来没过期”，但界面可能已经变了。
11. **`allowedApps` 不是标题子串**：支持应用名精确匹配以及 `aumid:`/`path:`/可执行路径等稳定身份项；观察/`app_list` 不受限。
12. **`driverProfile: latest` 不保证驱动真的支持**：它强制新请求形态；不支持时由错误学习/回执暴露。
13. **`backgroundInput` 不是“所有后台通道”总开关**：它只覆盖 B0；B1/B2/B3 由 `syntheticPointer`/`anchoredInput` 单独控制。
14. **B0 文本/按键是同步 `SendMessageTimeout`**：目标窗口过程卡住时每个字符最多等 1s；鼠标仍是异步 `PostMessage`。超时/未知不要重复输入。
15. **`nativeMenus` 只认经典 HMENU**：WinForms `MenuStrip`、WPF/WinUI 的 `GetMenu` 为 0，返回 `no_hmenu`；不要把它当成“WinForms 菜单已支持”。
16. **`nativeMenus` 的成功是未验证**：`WM_COMMAND` 只证明消息已投递；回执 `effect=unverifiable`，不要重复同一路径。
17. **`nativeButtonTrigger` 只对唯一匹配生效**：同 label 多按钮/点在 rect 外/非标准 Button 都会回退 driver；不要把它当成“所有 Button 都能原生触发”。
18. **`nativeButtonTrigger` 的 BM_CLICK 是异步的**：等待 1–3s 再观察模态；10s 内重复点击会被 latch 拒绝，超时/异常不回退 driver。
19. **`surfaceMode: expand` 不是“缓存免费”**：真实模型 3×3 在未声明 `toolUpdate` 的 opencode 路由上无重复收益、总 token 更高；DeepSeek 官方 `addition-only` 主路由 2026-12-16 1 轮 smoke 因 QUOTA ENV（EVIDENCE §65），正式矩阵暂缓；保持 opt-in、默认 `dispatcher`，先看 [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md)。
20. **`surfaceMode: expand` 在 0.2.2 上会降级为 `dispatcher`**：不是错误退出，但日志/`status` 会明确写降级；若必须确认扩展面，请先核对宿主版本与 `status` 输出。
21. **`maxClickHoldMs` 不改变驱动能力**：只限制插件接受的上限；0.52.13 驱动声明 `clickHold=false`，带 `hold_ms` 的点击会失败且不发送普通点击（原生工具 `[click_hold_unavailable]`，PTC 为 `CAPABILITY_OPTION_UNAVAILABLE`）。
22. **`inputGapMs` 不是安全边界**：它只读 `GetLastInputInfo` 等待空闲；无法判断用户是否正在手势中，也不代表目标窗口已就绪。
23. **`passwordScan: auto` 的 sidecar 是持久子进程**：首次观察可能付启动/`Add-Type` 成本；失败/超时降级启发式；`apply`/`computer_stop`/卸载会停止，但异常退出宿主前可能留下空闲进程（120s 空闲退出）。
24. **`CUA_DRIVER_TRANSPORT=mcp` 不是强制不回退**：初始化失败会回退 CLI 并记忆到进程结束；`CUA_DRIVER_TRANSPORT=cli` 才是排障用的纯 CLI 路径。显式 `stop`/`computer_stop` 停止 transport 时不会回退 CLI，待处理请求被 reject。
25. **`ptcBridge: on` 的可见范围依赖 preset**：只对 PTC preset Agent 声明 `computer_cua`；standalone 无 `agentPresets` 时全局注册（测试/嵌入便利）。
26. **`computer_batch` 默认关闭且不是“批量审批豁免”**：必须显式 `batchMode:"on"`；每步仍走完整 stop/输入锁存/guard/策略/重复抑制/快照校验；默认严格确认（unverified/拒绝/快照变化即停），`allow_unverified` 只放宽 unverifiable；`dry_run:true` 零驱动调用/零快照消费。
27. **`visualEnhance:"auto"` 才会启动视觉 helper**：OCR/像素/弹窗 helper 持久 sidecar 首次请求有启动/`Add-Type` 成本，空闲 120s 退出；失败/无 OCR 引擎/超时返回结构化 `unavailable`，不会伪装成功；默认 off 时零 spawn。
28. **`verify_region` 的坐标是窗口截图像素**：动作派发前抓基线；基线失败/越界在派发前拒绝（零发送）；动作后比较不可用只标记 `pixel_verification.status=unavailable`，不改动作成功语义；不要把它当作动作成功的唯一证据。
29. **`hostWindowGuard` 只做确定性身份**：无法确定宿主窗口时放行；`auto` 不按标题“DSH”猜测，默认 Node/测试进程仅 process-only；Electron 或 `DSH_HOST_WINDOW_SCAN=1` 才扫描同族进程窗口；宿主可通过 `hostWindowInfo` 服务提供显式身份。
30. **`imageDedup:auto` 只比较上一帧同 key 的字节**：不改变快照 TTL/编号/token，不替代 AX 差分；需要当前画面/标注/OCR 时传 `force_image:true` 或 `force:true`。
31. **`fastMode: balanced` 是 Fast Mode 2.0（不是全局强制截断）**：默认/`ax` 模式（非显式 `force`/`annotate`/`ocr`/`depth`）的小树与大 AX 树都默认 `detail=smart` 并按约 4200 字符/32–200 节点动态预算展示；完整可交互树上仍缓存进快照，fastMode 下本地 `query` 保留快照/编号可直接动作；header 提示/静态坐标权限说明去重；自动 `imageDedup`；PTC `getState.tree` 紧凑渲染（elements/token 完整）；显式 `detail` 只覆盖行格式、显式 `max_nodes` 只覆盖展示上限、`force:true` 恢复完整树；native/vision、annotate/ocr、PTC elements 数组不受截断。小树 token 收益有限（固定 prompt/cacheRead 主导，见 EVIDENCE §128），主要靠减少 observe/重试步数。`fastMode` 不自动启用 `batchMode`/`ptcBridge`；`nativeImage: compact` 当前驱动必失败；`batchMode:on` 不会自动让模型使用 `computer_batch`，收益以 [ENHANCEMENTS-AB](ENHANCEMENTS-AB.md) 与 [FAST-MODE-PLAN](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/FAST-MODE-PLAN.md) 为准。

## 7. 配置变更检查

改配置键或默认值时：

1. 更新 `lib/config.js` 的 `Config` 与 `normalizeConfig`（以及读取点）；
2. 更新本文件与 `tests/docs.facts.json` 的 `configKeys`；
3. 在 `tests/config.plumbing.mjs` 补 schema ↔ `cfg` ↔ 读取点三向断言；
4. 跑 `npm test`、`npm run check`（含 `docs:check`）；
5. 有真机时跑 `node verify-runtime.mjs`；涉及动作/投递时跑 `node tests/live-action.e2e.mjs 3`。
