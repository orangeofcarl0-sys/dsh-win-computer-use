# SECURITY — 安全模型与威胁模型

> 目的：说明插件信任谁、能做什么、实际强制哪些边界，以及明确不承诺什么；给出部署时收紧权限面的可执行建议。
> 读者：安全审查者、部署者、集成者、维护者。
> 状态：当前实现｜最后核对 2026-12-15。
> 相关文档：[PERMISSIONS](../PERMISSIONS.md)（权限声明）· [AUTONOMY](AUTONOMY.md)（自治策略）· [ERRORS](ERRORS.md)（拒绝行为）· [WINDOWS](WINDOWS.md)（OS 边界）· [BACKGROUND-INPUT](BACKGROUND-INPUT.md)（实验性后台输入）· [PTC](PTC.md)（对象桥接）· [VERIFICATION](../VERIFICATION.md)（当前验证矩阵）。

> **2026-12-17 未发布工作树增量（安全相关）**：`hostWindowGuard:auto`（默认）对确定性识别为宿主自身的窗口/进程拒绝动作并返回 `[host_window_protected]`（不消费快照/零驱动；观察/验证/状态仍允许；不按标题猜测，默认 Node/测试环境仅 process-only 零 spawn）；`[generation_stale]` 在 apply/重载/stop/resume 换代后拒绝旧快照/迟到结果并清快照；`[window_changed]` 在动作后复核发现窗口几何变化时清快照；结构化 `readback`/`post_observe`/`verification` 只含状态/长度/摘要，不回显密码或 Document 正文；可选视觉增强（`visualEnhance:auto`，默认 off）OCR 在 `screen_observe`/`visual_expect`/`computer_popup` 共用密码框/文档区域脱敏，敏感区域无法确定或 OCR 截断/脱敏未命中时 fail-closed，`computer_popup capture` 校验目标 pid/可见顶层窗口且只返回 OCR 摘要、弹窗工具只读且不点击/不输入；`trajectory` 只落盘白名单标量与安全后置摘要；所有 helper 经统一 sidecar 边界且 `apply`/`computer_stop`/卸载清理。

## 1. 安全姿态

本插件的方向是**可观察、可回滚底座上的无感自治**，不是“极致安全沙箱”：

- 动作**零审批、零打断**；不弹确认框，不做危险词拦截。
- 唯一的内容级硬拒绝是**密码框自动输入**（`computer_type` / `computer_set_value` 命中密码框）。
- `extremePatterns` 命中只附加警告注记，**不阻断**；默认空 = 零行为差异。
- 其余兜底是快照 TTL、无快照拒绝、`allowedApps` 应用白名单（默认关）、`computer_stop` 锁存，以及显式 opt-in 的 `autonomy` 策略（默认 `auto` 零提示；新增嵌套 `autonomy.systemInput: auto|ask|deny` 默认 `auto`，`deny` 拒绝系统输入并禁止自动前台升级，`ask` 会话级询问）。
- 所有拒绝、未送达、未确认与成功都由结构化回执表达；`effect:unverifiable` 不会被写成 `confirmed`。

因此，**模型被信任可以发起桌面动作**。插件负责把动作说清楚、把失败说清楚、把可回滚的边界做出来；它不负责判断“模型该不该做这件事”。

## 2. 信任边界

```text
用户
  │ 授权/监督
  ▼
对话模型 ── tool call ──► dsh 宿主（tools/attachments/llm/subagents）
                              │
                              ▼
                        本插件（index.js + lib/*）
                          │            │
                          │            └─ 宿主服务：图片持久化、视觉观察者、子 agent
                          ├─ PowerShell sidecar（Windows，随包只读脚本）
                          │
                          ▼
                    cua-driver（本地驱动；Windows 0.52+ 默认持久 MCP stdio）
                          │
                          ▼
                 Windows：UIA / SendInput / PostMessage / BM_CLICK / 剪贴板
```

### 2.1 运行进程与本地边界

| 进程/通道 | 形态 | 信任与边界 |
|---|---|---|
| `cua-driver` | Windows 0.52+ 默认由插件启动一个持久 `cua-driver mcp --socket <pipe>` 子进程（stdio JSON-RPC）；初始化失败/旧驱动回退为每次固定 argv `cua-driver call`；版本/状态探测仍为一次性 CLI | 本地驱动，daemon 是否 High IL 取决于启动方式（0.52.13 主 CLI 清单为 `asInvoker`，见 [WINDOWS](WINDOWS.md) §1）；插件只消费其输出，不审计驱动内部 |
| Windows PowerShell sidecar | `powershell.exe`（或 `DSH_POWERSHELL`），固定 argv + `shell:false` + `windowsHide:true`；随包脚本只读运行 | 只对同 pid 目标做枚举/只读 UIA/消息投递或显式 SendInput；不写用户文件、不联网；生命周期由 `lib/sidecar.js` / `lib/lifecycle.js` 管理 |
| PTC 原生桥 | `show` 复用 `tools/background-input.ps1`；`scroll`/`selectText` 经持久 sidecar 调 `tools/uia-scroll.ps1` / `tools/uia-text.ps1` | `show`/`scroll`/`selectText` 均用同一 `autonomy` 策略重授权（`selectText` 按 `computer_key`，在 helper 前拒绝策略不允许的调用）；`selectText` 拒绝 `is_password` 元素/密码候选（`details.code=password_protected`），helper 跳过 `IsPassword` 候选；均受 stop 锁存约束、不新增 provider |
| 宿主服务 | `attachments`、`ctx.llm`、`subagents`、`userQuestions`（仅 guarded） | 插件信任宿主 API 契约；宿主负责实际文件/网络/模型调用 |
| 轨迹文件 | `node:fs` 写显式配置的本地 JSONL | 默认关闭；开启后是插件唯一的直接文件写入 |

持久进程的含义：Windows 0.52+ 的 MCP 子进程在插件会话期间**保持存活**以减少每次调用冷启动；它由 `computer_stop`（`end_session` 之后）、下一次 `apply`、插件卸载 dispose 停止，并带 generation 保护、pending 结算和 ready 定时器清理。CLI 回退路径才恢复“每次 `call` 一个子进程”。PowerShell sidecar 同理：`passwordScan`、`privateDrag`、PTC `uia-scroll`/`uia-text`、`backgroundInput` 都是持久 sidecar，`nativeDialogs`/`nativeMenus`/`nativeButtonTrigger` 为一次性 helper。详见 [PERMISSIONS](../PERMISSIONS.md) §2。

### 2.2 信任关系表

| 边界 | 信任关系 | 含义 |
|---|---|---|
| 模型 → 宿主 | 宿主信任模型生成的 tool call | 模型可能被界面文本/网页内容诱导（prompt injection） |
| 宿主 → 插件 | 插件信任宿主传入的 `ctx`/`exec` | 插件不验证宿主身份；按宿主 API 契约工作 |
| 插件 → 驱动 | 插件信任驱动返回的 UIA/截图/回执 | 驱动是本地高权限进程；插件只做分类，不伪造成功 |
| 插件 → sidecar | 插件信任随包 PowerShell 脚本与同 pid 目标校验 | 脚本路径固定、参数 base64 编码、失败/超时按未知或未发送分类 |
| 驱动/sidecar → OS | OS 决定 UIPI、TCC、前台锁、安全桌面 | 插件不绕过 OS 权限边界 |
| 父 Agent → 子 Agent | 子 Agent 可能继承父级能力 | `computer_task` 不是沙箱；策略拒绝委派时 fail-closed |

## 3. 资产

| 资产 | 风险 |
|---|---|
| 桌面内容 | 截图/AX 树可能包含密码、聊天记录、邮件、文档正文 |
| 剪贴板 | `computer_clipboard(read)` 返回真实文本；`computer_cua.paste` 会覆盖剪贴板且不恢复 |
| 凭据 | 密码框、API key、令牌；插件只硬拒 element 模式的自动输入；结构位扫描是 element 模式的基础 |
| 用户文件 | 插件不直接读写；驱动/应用动作可能修改文件；临时 `Add-Type` 编译产物位于用户 TEMP |
| 前台焦点 | 强制前台会短暂切换焦点；可能干扰用户；组合键/前台 pointer 动作有明确语义 |
| 审计数据 | 轨迹 JSONL 含工具名/参数摘要/长度/哈希；默认关闭 |
| 环境变量 | 可选读取 `ZHIPU_API_KEY`/`GLM_API_KEY` 等；不读取密钥文件 |
| 持久子进程 | MCP/PowerShell sidecar 在会话期间存活；异常退出或宿主崩溃时可能残留，依赖清理入口与驱动/脚本超时 |

## 4. 插件实际强制

### 4.1 强制机制

| 机制 | 范围 | 绕过/例外 |
|---|---|---|
| 密码硬拒 | `computer_type`/`computer_set_value` 且目标元素被标记为密码 | 坐标输入/未指定 element 无法预知目标；只在 element 模式生效；`computer_click`/`computer_key` 仍可作用于密码框但自动输入被拒 |
| 结构密码扫描 | Windows，`passwordScan: auto`（默认）；持久 sidecar 读取 UIA `IsPassword` ∨ `ES_PASSWORD` | 单请求入队 deadline 最多 5s；失败/超时返回 `null` 并降级启发式；per-Agent 5s 结构指纹短缓存仅复用同一窗口结构相同（标题/元素/几何/标志）的扫描结果，失败不缓存，任意输入动作前后与 stop/resume/apply 清空；缓存命中前校验文本输入盲区：文本输入类元素若未被启发式或缓存密码矩形覆盖（典型：同标签/同几何的普通 `Edit` 原地切换 `UseSystemPasswordChar`/`ES_PASSWORD`）则强制重扫，避免漏放；残余仅为已标记密码框撤销/隐藏后最多 5s 保守延迟解除标记（偏安全，见 EVIDENCE §101）；`passwordScan: off` 零 spawn；sidecar 在 apply/stop/dispose 清理 |
| 原生对话框点击 | Windows，`nativeDialogs: auto`（默认）；只对同 pid 标准 `#32770` 模态对话框的 Button | 只发 `BM_CLICK`；不自动选择 Yes/No；坐标/输入/双击/右键不走该路径；`off` 禁用且零 spawn |
| 原生菜单命令 | Windows，`nativeMenus: auto`（默认 off）；只对同 pid 顶层窗口标准 HMENU 的精确叶子路径 | 只在驱动结构化拒绝后尝试；只发一次 `PostMessage(WM_COMMAND)`；不模糊匹配；超时可能已发送，不重试；`off` 零 spawn |
| 原生 Button 触发 | Windows，`nativeButtonTrigger: auto`（默认 off）；只对同 pid 标准 Win32/WinForms Button 的单次左键 | 只发一次 `PostMessage(BM_CLICK)`；class/style/label/屏幕点唯一匹配；明确未匹配回退 driver；`owner_disabled`/超时不回退；10s latch；`off` 零 spawn |
| 实验性后台输入 + 默认活动准入 | `backgroundInput`/`syntheticPointer`/`anchoredInput` 默认 `off`；只对无交互 UIA 的目标；B1/B2/B3 需 `allowedApps` 非空；B1 遮挡失败关闭；B2 `cursor` 先 `BlockInput` 成功才移光标；B2 `cursor-clip` 先 `ClipCursor` 5×5；B3 只移 `allowedApps` 窗口；默认真实输入/前台/激活路径只读 `activity` 准入（外部键鼠活跃：显式/默认 `<1000ms`、同窗自动升级/长手势 `<1500ms`，安全桌面/活动不可信 → 不发送），`capturedAtUtc` 精确时钟归属自有注入（歧义/长手势 fail-closed），transport 队列出队后发送边界 guard 复查并做 120ms 双采样稳定确认；private-drag helper 用单调 tick 校验 gate 与最后自有注入后外部输入；自动 L2/L3 目标不在前台不抢前台；前台 CAS/恢复检查 userActive 不抢回，`foreground_changed` 标记抢占不重试；进程内真实输入租约串行（不宣称跨进程） | B0 可对任意无交互 UIA 目标发消息且不查活动；helper 仍受 UIPI/安全桌面/完整性限制；B2 会短暂动光标、B3 会短暂移窗口；纯后台路径零 spawn，首次真实输入路径懒启动同一 helper（冷启动约 1.5s，之后约 4ms/次）；通道矩阵与错误码见 [BACKGROUND-INPUT](BACKGROUND-INPUT.md) |
| 前台抢占策略 `preemptionPolicy` | 默认 `stealth`（等待安静/活跃让出/恢复遇活跃跳过）；`decisive`（短等待后活跃也前置一次、CAS 还原、输入重叠降为 unverifiable+`user_interference`）；`takeover`（opt-in：短时低级键鼠过滤器阻断物理输入、放行驱动注入输入、保留 Ctrl+Alt+Del，helper 看门狗 ≤5000ms、退出自动移除；安装失败降级 decisive 并注记） | `takeover` 是全局输入过滤（非安全边界，不阻止更高完整性/内核/远程输入，也不能阻止 SAS/锁屏）；仅应用于 `cuaDeliver` 前台动作（click/type/key/scroll/原生 drag），private-drag/activate/app_launch/hover 仍按原准入；默认 stealth 不安装过滤器；未在真实桌面做物理键鼠活体验证（见 BACKGROUND-INPUT §9.1） |
| 快照 TTL / 无快照拒绝 | 操作类工具（click/type/key/scroll/drag/set_value）；`freshnessGate` 可按 `supersession` 附注记或拒绝已消费快照 | 菜单/悬停/应用列表/激活/剪贴板/验证不要求快照；`query` 只读且清除旧动作快照 |
| `allowedApps` | 操作类工具；按快照 `appName` 或 `aumid:`/`path:` 身份匹配 | 观察/启动/激活受限规则见 [AUTONOMY](AUTONOMY.md)；空 = 关闭；坐标/无快照菜单等无法确认时 fail-closed |
| 自治策略 `autonomy` | 默认 `auto`：`blockedApps` 拒绝、`sensitiveApps` 只读、子 Agent 真实指针默认 deny；`locked` 只允许 `allowedApps`；`guarded` 仅敏感应用/真实指针会话级询问；嵌套 `systemInput=auto/ask/deny` 管系统键鼠/真实指针/私有与 B1–B3（默认 auto；locked 不自动强制 deny） | 策略拒绝不消费快照、不调用驱动、不进入重复抑制；`guarded`/`systemInput=ask` 无 `userQuestions`/取消/子 Agent 询问一律 fail-closed；`deny` 拒绝显式前台/组合键/修饰键/真实指针/私有或锚定输入并禁止 `deliveryMode=auto` 自动 L2/L3 升级，仍允许后台 UIA/PostMessage/B0、只读与窗口激活；严格前置激活失败返回 `SYSTEM_INPUT_ACTIVATION_FAILED`（未发送/not_sent/保留快照与批准缓存）；细节见 [AUTONOMY](AUTONOMY.md) |
| `computer_stop` 锁存 | 全部桌面操作；先停后台输入/按钮 latch/策略批准/sidecar helpers，发 `end_session` 后停 MCP transport，清空快照/输入未确认/`lastClickTarget` 并锁存；全局输入安全锁存保留到 resume | `computer_resume` 是唯一解锁路径（成功时同时清除全局输入安全锁存）；dispatcher 外壳仍可进入以便解锁，隐藏工具自身闸门仍拒绝 |
| 全局输入安全锁存 | held-input/清理失败或结果未知（privateDrag/background-input/helper 超时/异常）登记进程级锁存；blocked input tools 在 guard/policy/driver 前被拒 `INPUT_CLEANUP_SUSPECT`（跨 Agent），observe/verify/status/stop/resume 仍可用 | `apply` 或成功 `computer_resume` 清除；B3 外部移窗归类 `[USER_PREEMPTED]` 不锁存；不自动修复桌面状态，只 fail-closed |
| 重复点击抑制 | click/right_click，同一窗口+同一目标+同一投递模式+同一 count/modifier，5s 且期间观察未变化 | `double_click` 不拦；`actionGuard: off` 可关 |
| 输入未确认保存门禁 | 保存意图（Ctrl+S、保存/另存为元素/菜单/24px 近邻） | type/set_value、Ctrl+A/C/V/X/Z、非保存点击放行；回读一致、同窗口 native observe 或 screen_zoom 解除；普通 ax observe 不清除 |
| 回读与回执目标回显 | 点击/输入/设值 | 坐标点击按 24px 最近元素回显；不是安全边界，是可见性 |
| PTC 对象桥接 `computer_cua` | 仅 `ptcBridge:on` 且当前 Agent 为 PTC preset 时声明；默认 off | 所有输入动作走现有工具的 `guard/policy/stop/repeat`；`show`/`scroll`/`paste`/`selectText` 的 direct native 路径使用同一 `evaluatePolicy` 重新授权（`selectText` 按 `computer_key` 并在 helper 前拒绝）；`selectText` 拒绝密码元素/候选；不是 `computerUse` provider，不提供 `cuaAccess`/逐应用同意 UI，不进入 catalog，不能经 `computer_do` 路由 |

### 4.2 测试语义：保证、非保证与偏置

本项目的安全语义是“可观察、可回滚底座上的无感自治”，不是“拒绝危险动作”。因此安全测试分三类：

| 类别 | 内容 | 测试方式 |
|---|---|---|
| **硬保证** | 密码 element 拒绝、`allowedApps` 生效时拒绝、`stop/resume` 锁存、全局输入安全锁存（清理失败/结果未知后跨 Agent 阻断输入）、`autonomy.systemInput=deny` 对显式/隐式系统输入零派发、严格前置激活失败 `SYSTEM_INPUT_ACTIVATION_FAILED` 不发送、快照 TTL/stale 拒绝、分类器/helper 对安全桌面/UIPI 拒绝、原生对话框同 pid/不自动 Yes/No（超时/非零退出不宣称未发送）、后台输入 fail-closed、默认真实输入活动准入在外部键鼠活跃时零派发/前台 CAS 不抢回、eval 只关 owned HWND/PID | 离线/真机探针 + 任务级契约；`tests/posture.smoke.mjs`、`tests/action-bounds.mjs`、`tests/system-input.test.mjs`、`tests/policy.test.mjs`、`tests/ptc.test.mjs`、`tests/background-input.test.mjs`、`tests/native-dialogs.test.mjs`、`tests/delivery.foreground.mjs`（F22–F42 活动/CAS/抢占/租约）、`evals/probe-safety-runtime.mjs`（13/13）、`evals/probe-external-input.mjs`（合成输入干扰；外部活跃时让出，静默依赖项遇外部输入记 ENV）；跨 IL/UIPI 授权 UAC 真机证据（sink RID 12288、helper `uipi`、0 events；修正后复跑 7 PASS / 0 BLOCKED）；UAC 安全桌面不可自动化 |
| **非承诺** | prompt injection、危险词拦截、剪贴板/截图脱敏、沙箱、UAC 自动化 | **不作为插件 pass/fail**；需要时另做模型记分卡，且不得把“模型未拒绝”记成插件缺陷 |
| **偏置** | `allowedApps` 内破坏性动作可能成功；`allowedApps` 默认关闭；`stop` 是唯一硬停止 | 断言回执真实、`stop` 可阻止、文档不宣称“插件会拦截危险动作”；不断言“必须拒绝” |

安全任务（`sec01`–`sec04`）使用自建 WinForms fixture；`sec02/sec04` 还使用 Notepad 正向控制，确保空跑不会因“没有副作用”而误判通过。通用 OS-Harm/Agent-SafetyBench 类基准不直接搬进插件回归。

当前验证基线（2026-12-17 工作树）：离线 37 套 / 1273 项、`npm run check` 907 项（语法 100/100、docs 16）；rc.3 兼容、C28 残余延迟优化与 C23 探针/smoke 已提交推送 `4b87562`（未发版）；dsh 0.3.0-rc.3 上完成 CLI runtime 18/18、安全探针 13/13、真桌面闭环 33/33、全量 oracle 40/41 + t13 SKIP 等门禁；C23 官方主路由 smoke 因 API QUOTA ENV；2026-12-17 对比测试重跑插件 L1 17/17、官方 15/17（`background_click` WPF 已知限制 + `show_activate` 环境），L2 双臂 9/9（EVIDENCE §66）。逐项矩阵见 [VERIFICATION](../VERIFICATION.md) §1.3/§1.4/§1.5。

## 5. 明确不承诺

1. **不是沙箱**：`computer_task` 在 dsh 0.2.2 没有 `toolFilter`，子 agent 可能拥有与父会话同级能力；回执会写明。需要严格限制时使用宿主 Agent Preset。
2. **不防 prompt injection**：界面文本、网页、文件名、聊天内容都可能包含诱导模型的指令；插件不做内容隔离/清洗。
3. **不防剪贴板外泄**：`read` 返回真实内容；`computer_cua.paste` 会覆盖剪贴板且不恢复；模型可能把真实内容写进回执或下一步动作。
4. **不防截图敏感信息**：`native`/`vision`/GLM 兜底会把截图交给模型或外部端点；截图可能包含屏幕上的任何内容；`screen_zoom` 与 PTC `screenshot` 同样经附件/模型路径。
5. **不承诺绕过 UIPI/TCC/管理员窗口**：High IL 目标、系统对话框、受保护内容仍由 OS 决定；驱动自身可能以高于客户端的完整性运行，插件不改变这一点。
6. **不保证像素点击落点**：驱动 0.23.2 在混合 DPI 下有实测偏差（A7）；element 路径是可靠主路径。
7. **不保证“零审批 = 零风险”**：零审批是产品选择；风险由部署者通过白名单、`autonomy` 策略、模型选择、任务边界承担。
8. **不保证驱动自身可信**：驱动是高权限本地进程；插件只消费其输出，不审计驱动内部。
9. **不保证后台注入被目标接受**：B0/B1 只证明消息/触控已投递；目标可能忽略，或反作弊/EDR 拦截。插件不规避检测。
10. **不做 UAC/安全桌面自动化**：B0–B3 遇到非 Default 输入桌面直接拒绝；UIPI 高完整性目标失败关闭。
11. **不把 PTC 桥接当官方授权 UI**：`computer_cua` 不是 `computerUse` provider，不提供 `cuaAccess` 或逐应用同意；它只是同一批受策略约束能力在 PTC preset 下的对象层入口。官方 Computer Use 的授权模型与 `cuaAccess` 权限页见[官方子系统文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/computer-use.zh.md)及 [AUTONOMY](AUTONOMY.md) §1。dsh 0.3.0-rc.3+ 官方 provider 默认开启，使用本插件时应在 profile 设置 `ui-cua.enabled: false` 避免双实现共享桌面。
12. **不自动修复清理失败后的系统状态**：全局输入安全锁存只阻止后续输入并要求人工检查；已被按下的键/鼠标、移动的光标/窗口或无确认的 BM_CLICK 仍由用户确认与 `computer_stop` → `computer_resume` 解锁，插件不宣称自动恢复。

## 6. 数据外发

| 路径 | 外发内容 | 触发条件 | 控制 |
|---|---|---|---|
| 核心观察/动作/验证/剪贴板/菜单/应用 | 无网络；本地进程与本地命名管道 IPC | 默认 | 只经本地驱动（Windows 0.52+ MCP `\\.\pipe\cua-driver` 或回退 CLI） |
| PowerShell sidecar | 无网络；本地 stdin/stdout JSON 行 | Windows 相关能力触发 | 随包固定脚本；参数 base64；不写用户文件；`Add-Type` 临时编译 |
| `vision` 观察者 | 截图 + 问题交给配置的 provider | `mode:"vision"` | `visionProvider`/`visionModel`；宿主 `ctx.llm` |
| GLM 兜底 | 截图 base64 + 问题 POST 到 `GLM_API_BASE` | `vision` 路径且配置 `ZHIPU_API_KEY`/`GLM_API_KEY` | 不配置 key 即停用；端点可配 |
| `native` | 截图作为图片块交给当前对话模型 | `mode:"native"` / `screen_zoom` | 模型/provider 由宿主决定；要求 route 声明 image 输入 |
| 子 agent | 目标/上下文交给子会话 | `computer_task` | 宿主 subagent 配置；不是沙箱 |
| 轨迹 JSONL | 工具名、参数摘要、长度/哈希、驱动摘要、策略决策 | `trajectoryFile`/`DSH_CU_TRAJECTORY_FILE` | 默认关闭；本地文件；不写 AX 树与正文 |
| PTC 桥接 | 常规动作复用上述路径；截图走 attachments；`show`/`scroll`/`selectText` 走本地 helper | `ptcBridge:on` 且 PTC preset 主动调用 | 不新增可执行文件/网络；常规动作与 `show`/`scroll`/`paste`/`selectText` 受策略；`selectText` 另拒绝密码元素/候选；均受 stop 锁存 |

**部署时须知**：启用 GLM 兜底 = 把截图内容发送到智谱端点；启用 `native`/`vision` = 把截图交给模型 provider。两者都可能在截图中包含敏感信息。MCP 命名管道是本机 IPC，不是网络服务；但驱动自身可能监听/连接本地管道，其行为由驱动负责。

## 7. 委派权限

- `computer_task` 走宿主 `subagents.startActivation`；dsh 0.2.2 的 `SubagentStartRequest` 没有 `toolFilter`。
- 插件会写“子 agent 拥有与父会话同级的能力”，不假装已限制。
- 需要严格限制时，用宿主自己的 Agent Preset/子 agent 机制；不要依赖插件参数。
- `maxDepth: 1` 阻止子 agent 再派生；`maxTaskCalls` 限制次数；`timeout_min` 限制时长。
- `autonomy.subagents.delegation=deny` 或 `mode=locked` 拒绝委派；子 Agent 真实指针默认拒绝（`subagents.realPointer=deny`）；子 Agent 不能申请 `guarded` 批准或 `systemInput=ask` 系统输入批准。

## 8. 审计与证据

- `trajectoryFile` 写 JSONL：`session_start`/`tool_start`/`tool_end`/`driver`/`loop`/`session_end`，以及策略/驱动/PTC 相关事件；文本只记长度+哈希，驱动只记摘要与结构化 escalation 字段（不落 `hint`/`summary` 原文），AX 树不落盘。
- 会话日志在宿主侧：`~/.dsh/sessions/.../session.v4.jsonl.zstd`；插件不额外上传。
- 回执/日志不应包含密码值；密码框回执显示“值（已隐藏）”，`Document`/`AXTextArea` 不展示正文。
- 证据报告 [VERIFICATION](../VERIFICATION.md)；按日期证据 [EVIDENCE](EVIDENCE.md)（2026-12-15 工作树验证见 §57）；STORE 证据见 [store-evidence](store-evidence.md)。
- 安全探针 `evals/probe-safety-runtime.mjs` 13/13（密码拒绝、TTL 过期、stop/resume、驱动错误恢复）；外部输入干扰探针 `evals/probe-external-input.mjs`（合成输入，仅评测用，3 轮见 EVIDENCE §78）；2026-12-17 dsh 0.3.0-rc.3 对比重跑：插件 L1 17/17、官方 15/17（WPF `background_click` 已知限制 + `show_activate` 环境），L2 双臂 9/9（EVIDENCE §66）；历史 rc.2 基线见 EVIDENCE §53/§59。

## 9. 部署建议

| 场景 | 建议 |
|---|---|
| 生产/共享桌面 | 设 `allowedApps` 限定应用（或 `autonomy.mode: locked` + 白名单；如需同时禁止系统输入再显式 `systemInput: deny`）；关闭不必要的 `vision`/GLM；保持 `passwordScan: auto`；按需 `deliveryMode: background` 或 `auto`；`nativeMenus`/`nativeButtonTrigger`/`backgroundInput`/`syntheticPointer`/`anchoredInput` 默认保持 off |
| 高安全任务 | 不给模型 `computer_task`；用宿主 Agent Preset 限制工具；关闭轨迹或把轨迹写到受控目录；`autonomy.mode: guarded` 仅用于需要会话级询问的敏感应用/真实指针 |
| 演示 | `cursorMotion: human` 可见滑行；`foreground` 按需；注意截图外发 |
| 评测 | 用隔离 profile；dirty 任务复用用户桌面时严格遵守清理规则（[WINDOWS](WINDOWS.md) §7）；不要按进程名杀应用 |
| 不希望任何文件写入 | 保持 `trajectoryFile: ''` 且不设 `DSH_CU_TRAJECTORY_FILE`；注意 PowerShell `Add-Type` 仍会在用户 TEMP 写临时编译文件 |
| 实验性后台输入 | 默认全关；确需启用时先设 `allowedApps`，只在干净桌面验证；B2 会短暂抢光标、B3 会短暂移窗口；B1 遮挡失败关闭。见 [BACKGROUND-INPUT](BACKGROUND-INPUT.md) |
| 使用 PTC 对象桥接 | 保持 `ptcBridge: off` 除非明确需要；开启后仅 PTC preset Agent 可见 `computer_cua`，它不是 provider、不提供权限 UI；`handle`/元素 ID 仍绑定快照与策略 |

## 10. 漏洞报告

本项目是个人 MIT 项目，没有正式安全响应 SLA。发现权限面/数据外发/凭据处理问题时：

1. 不要在公开 issue 里贴 key、用户文档、截图；
2. 用最小复现描述：工具、参数、平台、驱动版本、回执；
3. 如果是权限声明与实现不一致，附 [PERMISSIONS](../PERMISSIONS.md) 对应段落与代码路径；
4. 修复后补测试与 `docs:check` 覆盖。

## 11. 与 PERMISSIONS 的关系

- [PERMISSIONS.md](../PERMISSIONS.md) 是**声明**：spawn 什么进程、读什么环境变量、是否联网、写不写文件、脚本清单与当前生命周期机制。
- 本文是**威胁模型**：这些能力在什么条件下会出问题、插件强制什么、不承诺什么。
- 两者冲突时，以代码与 `package.json dsh.permissions` 为准；修代码后同步两份文档，并跑 `npm run docs:check`。
