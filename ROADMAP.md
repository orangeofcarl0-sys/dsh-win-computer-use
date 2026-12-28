# ROADMAP — dsh-win-computer-use

> 目的：记录项目方向、已交付摘要、当前优先级、冻结实验、驱动/评测现状、明确不做与决策记录；作为路线讨论的可追溯入口，而不是承诺清单。
> 读者：维护者、贡献者、使用者、评测者。
> 状态：维护｜最后核对 2026-12-28（npm `latest` 正式版 `v0.9.0`；dev 预发布 **`0.10.0-dev.0`**（tag `v0.10.0-dev.0`、dist-tag `dev`）对应 dsh `0.4.0-alpha.1`，仅 dsh rc 版本发布正式版；2026-12-27 本机 dsh 升级 **`0.4.0-rc.1`**（官方 CU `0.4.0-rc.1`）完成差异审计、链路核对与基础测试（[EVIDENCE §81](docs/EVIDENCE.md)）；2026-12-24 完成 alpha.1 迁移、官方 CU 0.4 吸收与对比复跑（[EVIDENCE §77–§79](docs/EVIDENCE.md)）；dev 门禁见 [EVIDENCE §80](docs/EVIDENCE.md)；正式版门禁见 [EVIDENCE §69](docs/EVIDENCE.md)；快速模式前期分析、候选预设、阶段 1 测量、opt-in `fastMode` 实现与产品配置复核、0.87 canary 与 F5 混合 DPI 烟测见 [FAST-MODE-PLAN](FAST-MODE-PLAN.md) 与 [EVIDENCE §82–§91](docs/EVIDENCE.md)）。
> 相关：[CHANGELOG](CHANGELOG.md) · [docs/EVIDENCE](docs/EVIDENCE.md) · [docs/README](docs/README.md) · [docs/DYNAMIC-SURFACE](docs/DYNAMIC-SURFACE.md) · [docs/STRUCTURE-REVIEW](docs/STRUCTURE-REVIEW.md) · [docs/CU-COMPARE](docs/CU-COMPARE.md) · [VERIFICATION](VERIFICATION.md) · [PUBLISH](PUBLISH.md)。

> 这是个人项目路线图。**触发条件**决定何时解冻；没有触发条件的事项不排期。历史细节见 [CHANGELOG](CHANGELOG.md) 与 [docs/EVIDENCE](docs/EVIDENCE.md)，当前事实以 [VERIFICATION](VERIFICATION.md) 与 `tests/docs.facts.json` 为准。

## 1. 已交付（摘要）

| 版本 | 主题 | 关键结果 |
|---|---|---|
| 0.10.0-dev.0 | dsh 0.4.0-alpha.1 对应 dev 预发布：官方 CU 0.4 吸收 + systemInput/严格失败/PTC normalized/键名规范化/对比复跑 | 2026-12-24 发布（tag `v0.10.0-dev.0`，dist-tag `dev`，版本准备提交 `e0d5f5f`；`latest` 保持 0.9.0）；合并 `005d2c9`；dev 门禁 check 907、test 42/1507、pack 129、release-live 81/81、CLI runtime 18/18；正式版（oracle/perf 全量门禁）按策略留待 dsh rc；未部署 web profile；详见 [PUBLISH](PUBLISH.md) §3.5/§10 与 [EVIDENCE](docs/EVIDENCE.md) §80 |
| 0.9.0 | dsh 0.3.0-rc.3 兼容 + 审批超时/输入锁存 + C28 + 复杂任务对比扩展 | 2026-12-17 发布（tag `v0.9.0`，`cab2d14`）；dsh 0.3.0-rc.3 兼容、`autonomy.approvalTimeoutMs`、全局输入安全锁存与清理语义、C28 残余延迟优化、C23 主路由探针、对比测试重跑与 workflow/formflow/dualwin 复杂任务夹具扩展；发布前门禁 check 907、test 37/1273、pack 108、runtime 18/18（MCP+CLI）、live 33/33、safety 13/13、oracle 40/41（S4 16/17）、perf 72/72（EVIDENCE §69）。 |
| 0.8.0 | 默认路径持久化 + 生命周期/状态隔离修复 + A22 修复 + 文档/对比统计 | 2026-12-15 发布（tag `v0.8.0`）；MCP 持久 transport、密码扫描持久 sidecar、PTC 请求作用域、sidecar/MCP 代际与 deadline、`lib/lifecycle.js`/`ctx.effect`/privateDrag/`computer_stop` 停 MCP、`lastClickTarget` 入 `RuntimeState`、`selectText` 策略重授权与密码硬化、文档体系重写与 CU-COMPARE 最新数据/总体统计；发布前门禁结果见 [VERIFICATION](VERIFICATION.md) §1.1 与 [docs/EVIDENCE](docs/EVIDENCE.md) §61 |
| 0.7.0 | dsh 0.3 兼容 + 官方 CUA 兼容面 + P1–P5 对比修复 + opt-in `expand` | 2026-12-15 发布（tag `v0.7.0`，提交 `7ef6827`）；PTC 回执 `actionSent/retry`、`useSystemInput`、`launchApp`、`getActionSchema`、`holdMs`、`paste`、`selectText`、`showDiff`、`aumid:/path:` 身份、`inputGap`；`surfaceMode=expand`（仅 dsh 0.3、默认仍 dispatcher）；发布前门禁 18/18、live 33/33、oracle 40/41（S4 16/17，当时口径），发布时离线 1205 项、pack 106 文件（当时值）；官方 CUA 对比见 [docs/EVIDENCE](docs/EVIDENCE.md) 附录 A（插件 17 项全 PASS、官方 16/17；EVIDENCE §53） |
| 0.6.0 | PTC 对象桥接 L1/L2 + 自治策略契约 | `computer_cua`（`ptcBridge` 默认 off）、`autonomy`（auto/locked/guarded）、relative 坐标、WPF scroll 实际滚动、驱动探测重试；发布前当时 18/18、live 33/33、oracle 40/41（S4 16/17） |
| 0.5.9 | 实验后台输入 + 原生菜单/按钮兜底 + UIPI 回执映射 | B0/B1/B2/B3（默认 off）、`nativeMenus`、`nativeButtonTrigger`、UIPI 拒绝分类；发布前当时 18/18、live 33/33、oracle 16/17+10/10、UAC 7/7 |
| 0.5.8 | t20 模态 30s 根因 + 原生对话框 + 回执/测试收口 | `nativeDialogs`（标准 `#32770` + `BM_CLICK`，9/9 PASS）；超时不再被前置动作吞掉；`win+r` fail-closed；`set_value` 新值回执/另存为提示；t05 副作用 oracle；评测预算语义 |
| 0.5.7 | 工具面收敛 + 安全边界 + 更名 + dsh 0.2.2 + 驱动兼容 | `dispatcher` 默认（2 可见 / 21 隐藏）；`dynamic` 删除；P0 无快照/窗口绑定/`suspected_noop`；`computer_set_value`；`computer_activate`；`startActivation`；`lib/driver/`；click modifier；私有拖拽；观察回执修复 |
| 0.5.6 | 委派降级阶梯 | `toolFilter` 被拒时只丢该约束，保住结构化输出；回执写明权限后果 |
| 0.5.5 | 动态工具面（已废弃） | 折叠 2 / 展开 21；工具面 −81%；因 cache 实测被 0.5.7 删除 |
| 0.5.4 | dsh 0.1.5 适配 + 坐标契约 + 上下文预算 | 点击坐标空间根治；观察降噪；紧凑回执；`computer_task`；eval 评测系统（原 S4）；结构治理 |
| 0.5.3 | 结构密码检测 | Windows UIA sidecar；结构位优先；快照新鲜度语义；视觉断言协议（原 S3a） |
| 0.5.2 | Windows 凭据保护 | `roles.js` 跨平台三态；修复 Windows 静默失效 |
| 0.5.1 | 结构重构 | `apply()` 384→44 行；图片持久化统一出口；移除家目录密钥扫描 |
| 0.5.0 | 工具改进包 | verify / wait_for / clipboard / menu / hover / stop / resume；12→19 工具 |
| 0.4.x | 无感自治 + zoom | 删除审批网关；三级投递链；`screen_zoom` 定位原语；虚拟光标主题 |

## 2. 当前优先（0.10.0-dev.0 后）

| # | 事项 | 状态 | 说明 |
|---|---|---|---|
| C6 | web profile 部署 | 0.9.0 已安装并重启 | 备份 `dsh-win-computer-use.0.8.0-kept`（更早 0.7.0/0.6.0 备份保留）；3080 已监听（401 认证端点）；`--dump-config` 含插件块；**会话内冒烟待用户侧执行**。见 [PUBLISH](PUBLISH.md) §6/§10 |
| C12 | eval 任务级复跑 + AC6 | 待排期 | 降噪/预算的 per-task token/步数对比；需空闲桌面与纯净 daemon；AC6 长任务 t11/t14/t15 待跑 |
| C13 | daemon 高完整性/清理 | 上游已关闭，保留观测 | #3607 已 completed；0.52.13 实测 daemon High 但 PowerShell 子进程 Medium，按实际 IL 清理 |
| C14 | #3908 实战影响面 | 跟踪 | WinUI3 hotkey/menu 不可达；已给控件指引 + 实验性回退 |
| C15 | macOS 回归 | 待环境 | 近期证据都在 Windows；macOS 仍是历史验证 |
| C16 | 驱动库存候补 | 待评估 | `browser_*`、`set_window_frame`、trajectory 录制/重放等 |
| C17 | 实验性后台输入（B0/B1/B2/B3） | 已实现，默认 off；真机提权轮 14/0 | 无交互 UIA 目标的消息/合成触控/光标/窗口锚定；B0/B1/B3 通过；`syntheticPointer:promote` 让普通 mouse-only 窗口收到 `MOUSEDOWN/MOUSEUP`；B1 光标用 helper 注入窗口内 `cursorDrift` 归因；严格 B2 默认非提权 BLOCKED，`--elevated`（UAC）125ms PASS；`cursor-clip`（ClipCursor 5×5）PASS；见 [BACKGROUND-INPUT](docs/BACKGROUND-INPUT.md) |
| C18 | 经典 HMENU 菜单兜底（nativeMenus） | 已实现，默认 off；真机通过 | 驱动 `invoke_menu` 结构化拒绝后 `GetMenu` 精确路径 + `PostMessage(WM_COMMAND)`；离线 18 项 + `probe-ops` SetMenu fixture 通过 |
| C19 | 原生 Button 触发（nativeButtonTrigger） | 已实现，默认 off；自建探针通过 | 标准 Win32/WinForms Button 唯一匹配 + `BM_CLICK`；t20 形态 1.2s、opened=1、latch 生效；t20 需显式 overlay 复跑 |
| C20 | Excel modifier drop 真机探针 | 分支已实现；复制仍 BLOCKED | `probe-modifier-drop --excel` 检测 Excel/COM/UIA、创建临时 xlsx、UIA `DataItem` 几何、Ctrl+drag、Ctrl+S、OOXML 校验、精确 HWND 关闭；当前拖拽已投递但 E2 未复制 → BLOCKED，不冒充 PASS |
| C21 | dsh 0.3.0-rc.1/rc.2 适配 | **已随 0.7.0 发布（2026-12-15）** | PTC 门控改为 `AgentToolRegistry`（0.2.2 保留 `when`）；0.3 Web 门控实测；2026-12-15 升级 0.3.0-rc.2 差异审计与基础验证通过（host restart 12/12、fork 10/10、ptc 8/8；EVIDENCE §51）；真实 PTC `run_code` mock SDK 8/8（EVIDENCE §47）；发布时离线 1205 项为当时值 |
| C22 | 官方 CUA 兼容面（0.7.0） | **已随 0.7.0 发布（2026-12-15）** | PTC `actionSent/retry`、`useSystemInput`、`launchApp`、`getActionSchema`、`holdMs`（0.52.13 拒绝，fail-closed）、`paste`、`selectText`、`showDiff`、`aumid:/path:` 身份、可选 `inputGap`；`selectText` 真机 8/8；`paste` 真机 live 8/8；`inputGap` 真机 live 8/8（2026-12-15，EVIDENCE §42/§47） |
| C23 | 动态展开工具面（`expand`） | 已实现并随 0.7.0 发布为 **opt-in 实验面**；保持默认 `dispatcher` | 基于 dsh 0.3 `AgentToolRegistry`/`ToolStep`/`tool-addition` 的 append-only 展开面；离线 `dynamic-surface` 71 项通过；2026-12-14 真实 dsh 0.3.0-rc.1 headless mock 验证；2026-12-15 续测 toolHistory 重启 12/12、fork 10/10、PTC `run_code` 下一步 SDK 8/8、0.2.2-rc.5 真实宿主降级 8/8（EVIDENCE §47）；rc.2 复跑 restart 12/12、fork 10/10、ptc 8/8（EVIDENCE §51）；rc.3 复跑同组通过（EVIDENCE §63）；2026-12-24 alpha.1 复跑 restart 12/12、fork 10/10、ptc 8/8、rc3 13/13、task 6/6（EVIDENCE §77）；真实 `opencode-go/deepseek-v4.1-flash` 3×3 实测 9/9 pass、无成功率回退但无重复步数收益且 expand total token 更高；该自定义路由未声明 `toolUpdate`（fallback），按规则不构成正面证据（EVIDENCE §49）→ **保持 opt-in、默认 dispatcher**。2026-12-16 探针已支持官方主路由/多模型/轻重任务/wire 捕获；1 轮 flash light smoke 因官方 API `QUOTA: Insufficient Balance` 在首个模型请求处 ENV，未执行正式矩阵（EVIDENCE §65）。**未完成/延期**：有余额后的 `deepseek-flash` addition-only 正式矩阵与 `deepseek-v4-pro` 对照；用户 2026-12-16 决定官方 API 相关实验暂时延期（暂无可用余额），不阻塞本轮改动；见 [DYNAMIC-SURFACE](docs/DYNAMIC-SURFACE.md) §5 |
| C24 | 结构审查与收敛（P0/P1/P2） | **已完成（2026-12-14；zoom 仍在 observe.js）** | P0：PTC 启动策略绕过、guarded 批准缓存、`apply` 重置/`DEDUP_STATE`、`inputGap` 覆盖、文档漂移；P1：sidecar/前台/capture 去重、`toolCatalog`、结构化错误、`expand` 抽取；P2：per-Agent `RuntimeState`；阶段 3：observe/PTC/index 拆分（组合根 314 行）。当时门禁：离线 37 套/1182 项、pack 105 文件；后续复审修复见 C27；见 [docs/STRUCTURE-REVIEW](docs/STRUCTURE-REVIEW.md) §11 |
| C25 | 官方 CUA vs 本插件实测对比（0.7.0） | **已完成（2026-12-15）；随 0.7.0 发布；P1–P5 已修并复验** | 初始 L1 17 用例 ×2 臂 ×3 轮两臂各 15/17 PASS（官方 WPF 后台点击/activate 前台锁；插件 element/后台点击重复——P1 已修）；L2 初始 form/scroll 两臂 3/3 PASS、visual 官方 3/3 PASS、插件 2 PASS + 1 ENV(timeout)。P2–P5 修复后：全量 L1 官方 16/17 PASS（仅 WPF `background_click` 已知限制）、插件 17 项全 PASS（element_actions submits=1、background_click clicks=1、background_text keyReceiptOk、ax_diff changed=true）；L2 visual 两臂各 3/3 PASS 且均 `targetHits=1,status=TARGET-HIT`（官方中位 71.4s、插件 42.5s）；select_text 中位 1633→303.6ms；`probe-uia-text` 8/8；见 [docs/EVIDENCE](docs/EVIDENCE.md) 附录 A、EVIDENCE §52/§53；发布前当时门禁：语法 97/97、离线 37/1205、docs 16、pack 106 |
| C26 | 默认路径优化 | **已随 0.8.0 发布（2026-12-15）** | 官方 `cua-driver mcp --socket` 持久 transport（旧驱动/失败回退 CLI）、密码扫描持久 sidecar、PTC 请求级 apps/windows 并行去重、坐标 restore 跳过 + capture/move 并行、无 element type 焦点 settle；默认路径中位 `ax_full` 4,543→762ms、`element_actions` 16,564→2,955ms、`coordinate_click` 14,351→1,541ms、`ptc_paste` 24,002→5,021ms；实现阶段当时门禁 37 套/1223 项、语法 99/99、pack 107，合入 C27 复审修复后当前工作树为 37 套/1240 项、语法 100/100、pack 108；`verify-runtime` 18/18（MCP+CLI）、live 33/33、safety 13/13；见 [docs/CU-COMPARE](docs/CU-COMPARE.md) §5、EVIDENCE §56 |
| C27 | 优化复审修复（持久进程/状态隔离/分层） | **已随 0.8.0 发布（2026-12-15）** | sidecar/MCP 代际与 stop/队列 deadline、privateDrag + `ctx.effect` 卸载清理、`computer_stop` 停 MCP、`lastClickTarget` 入 RuntimeState、移除 `lastActive`、request-scope 中性化与死代码清理；当前工作树 37 套/1240 项、语法 100/100、pack 108；runtime 18/18（MCP+CLI）、safety 13/13、live 33/33；见 EVIDENCE §57；文档重写与 A22 修复另见 `2de2ac9`/`00971d5` |
| C28 | 延迟归因与后续优化（P0+P1+P2） | **已随 0.9.0 发布（2026-12-17）** | 2026-12-15 分析：默认路径已持久化 MCP transport + PowerShell sidecar，剩余长延迟**不是每次调用重启进程**，主要是：(a) 首轮冷启动（MCP 握手、PowerShell `Add-Type`/sidecar 启动；如 `ax_full` r1 2460.5ms → 热 741.9/680.9ms、`ptc_getState` r1 3963.2ms → 热 1649.4/1811.2ms、`selectText` 冷 select 1590.8ms → 热 250.4/399.4ms）；(b) 单场景多次串行 driver 请求与 setup（`element_actions` 4 次调用；`ptc_click` 2.05s 中 getState ~1.81–1.98s；`ptc_paste` 4.82s = getState + activate 1.25s + click + paste；`ptc_selectText` 7.62s 中 setup 5.28–5.96s）；(c) 单次驱动语义耗时（getState/activate/type/paste ~0.5–2s）；(d) 回退/低频一次性进程（CLI transport 回退、nativeDialogs/Menus/Button、旧驱动/初始化失败）。下一步：减少串行 driver 请求/重复 getState/activate 等待、评估冷启动预热与 sidecar 生命周期；不得破坏快照/策略/安全语义。详见 [docs/CU-COMPARE](docs/CU-COMPARE.md) §4/§5 与 [docs/EVIDENCE](docs/EVIDENCE.md) §59/§60。2026-12-16 已实现 P0/P1/P2：进程级 driverAccess 缓存+观察并行+密码 sidecar ready 预热；PTC 快照直通（typeText 7→5、selectText 11→9、paste 14→10、click 5→4 driver 调用）；auto/background 非前台点击不滑行；离线 37 套/1273 项、CLI runtime 18/18、live 33/33、safety 13/13、S4 16/17+t13、全量 oracle 40/41+t13、C28 perf 最终复跑 72/72 PASS（首轮高负载 71/72 记 ENV）见 EVIDENCE §64 |
| C29 | 官方 CU 0.3.0-rc.3 更新兼容与吸收 | **已随 0.9.0 发布（2026-12-17）** | 上游 master/0.3.0-rc.3 源码分析：官方 `ui-cua.enabled`/`offerSkill` 默认开启、first-use 与 `approvalTimeoutMs`、Windows held-input 清理加固、Chat preset 仅 `web_search`/`web_fetch`、`cua`/`cua-mcp` API 不变；本插件：status provider 冲突提示+关闭指引、`autonomy.approvalTimeoutMs`（默认 false，`ASK_TIMED_OUT` fail-closed 不缓存）、全局输入安全锁存（runtimeState + pipeline/PTC gate + stop/resume/apply 清除）、privateDrag/background-input 清理字段与 B0/B1/key 语义、nativeDialogs 超时/未知不宣称未发送、持久进程空闲 unref/在途 ref 修复 rc.3 headless 自然退出、官方引用/文档同步；dsh 0.3.0-rc.3 升级并验证：离线 37/1266、check 907、pack 108、runtime 18/18 MCP+CLI、live 33/33、safety 13/13、host restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13、全量 oracle 40/41 + t13 SKIP、S4 16/17 + t13 SKIP、perf 72/72（EVIDENCE §63）；当前基线切至 0.3.0-rc.3（随 0.9.0 发布） |
| C30 | 官方 CU 0.4 吸收与后续改进 | **阶段 1–4 已实施；P2-D/P3 待评估** | 已实施：嵌套 `autonomy.systemInput:auto/ask/deny`（默认 auto，不自动改 locked；ask 会话级/子 Agent 拒绝；deny 禁显式与隐式系统输入但保留后台/激活）、严格前置失败 `SYSTEM_INPUT_ACTIVATION_FAILED` 与 `not_sent` 语义、外部输入干扰 `probe-external-input`（3 轮 63 PASS/0 FAIL，合成输入）、PTC `normalized` 别名/`moveBy` 诊断、Windows 键名规范化/`[invalid_key]`、provider alpha 提示/短版干扰层级；离线 42/1507、check 123/123、pack 129（[EVIDENCE §78](docs/EVIDENCE.md)）。未完成：P2-D 真实模型对比/事件口径回归（需凭据与桌面条件；未重跑不冒充通过）、P3 `agent/paused` 状态感知（可选，收益不明确保持现状）；详见 [IMPROVEMENT-PLAN](IMPROVEMENT-PLAN.md) |
| C31 | 快速模式前期研究与阶段 1（官方 CU 0.4.0-rc.1 + Skydive 文档吸收分析） | **阶段 1 F0/F1 + E1–E3 + 引导/边界/adaptive-v2 评估完成；已实现 opt-in `fastMode: balanced`（39 键，默认 off）并完成产品配置正向/边界/小窗口复核；F5 混合 DPI 烟测与 auto 坐标 UIA 重复修复完成；0.87.0 适配层两轮 canary 完成（本地裁剪 zoom/from_zoom、type_text 预激活、HWND 归一化；3 轮矩阵 69/72 仅 ptc_paste 上游组合键残余，默认驱动仍 0.52.13）；F2 `max_depth` 下推待 0.87 完整兼容/深树验证** | 完成官方 CU 0.4.0-rc.1 差异审计与基础验证（[EVIDENCE §81](docs/EVIDENCE.md)）；《Skydive-高速实现原理.md》批判性审查并落地 [FAST-MODE-PLAN](FAST-MODE-PLAN.md)；阶段 1：候选预设（[CONFIGURATION §5.6](docs/CONFIGURATION.md)）、`probe-plugin-perf` 观察负载/快速 profile、`probe-cache-ab --plugin-config`、`probe-display` 每屏 DPI（150%+100%）；E1–E3 真实模型 n=3（[EVIDENCE §83](docs/EVIDENCE.md)：E1 无指导快速预设未自动生效；E2 tree 字符 -71.6%/billable -47.8%；E3 batch steps -72.7%/wall -65.8%/prompt -78.9%，sequential r2 重复提交）；§82 13 项环境失败归因（9 `text_delivery_stalled`、1 startup、3 `list_apps` 超时，不记 PASS）；引导实验（[§84–§85](docs/EVIDENCE.md)）：catalog/描述/结果提示均未让模型自选 batch/有界；可见性 `batch-visible` 仍 0 次 batch、两臂 2/3（[§86](docs/EVIDENCE.md)）；负向/边界（[§87](docs/EVIDENCE.md)）：value 与 tree 31/70/95 各臂 3/3，auto-bounded 边界可经 max_nodes/query 恢复、小窗口读值额外观察；adaptive-v2（[§88](docs/EVIDENCE.md)）：小窗口 baseline/adaptive-v2 3/3、auto-bounded 2/3，边界三臂 3/3，adaptive-v2 字符 -58.3%/billable -24.1%。**实现**：`fastMode: 'off' \| 'balanced'`（默认 off，键 38→39；仅默认/ax、>60 元素、非 force/query/annotate/ocr/depth 自动 compact+32；detail/max_nodes 独立覆盖；force 恢复；PTC getState 不受影响）；`tests/contracts.test.mjs` B7–B11、`npm test` 42 套/1512、真实模型产品配置正向 3/3（3700→1051 字符、billable 3345→1767，[EVIDENCE §89](docs/EVIDENCE.md)）。产品配置边界 tree 31/70/95 baseline/fast-mode 均 3/3，首次观察压缩 -71.6%，但 target70/95 经 query/scroll 恢复使中位 billable 3274 vs 3210（额外调用抵消收益）；小窗口 `guide-value` 两臂 3/3 且 <60 元素不触发 fastMode（[EVIDENCE §91](docs/EVIDENCE.md)）。不吸收 RIL 流式/视频流/插件 SHM/自动像素 settle/未验证数字；F2 `max_depth` 下推未实施。2026-12-28 驱动 canary（[EVIDENCE §90](docs/EVIDENCE.md)）：最新 0.87.0 与 0.52.13 不兼容（移除 `zoom`/`verify_state`/`move_cursor`/`double_click`/`right_click`/`hotkey` 等工具、`get_window_state` 深度/响应形态变化、MCP 并发烟测失败），不直接升级；先做适配层 canary，F2 按 0.87 语义重设计。F5 混合 DPI 真机烟测（150%+100%）observe/坐标点击(`foreground:true`)/元素点击/zoom 坐标正确且精确清理（临时脚本未入库，[EVIDENCE §91](docs/EVIDENCE.md)）；附发现默认 `deliveryMode:auto` 坐标点击在 WPF 因既有 L3 unverified 升级出现单次 0→2 双击，已在 [EVIDENCE §92](docs/EVIDENCE.md) 修复 accessibility/uia 路由（`lib/cua.js`；`npm test` 42/1512；主副屏默认 auto 坐标点击均 `clicks 0→1`），synthetic 等路由仍保留 L3。2026-12-28 0.87.0 适配层首轮：MCP `tools/call` 串行化、CLI `--socket`、`hotkey→press_key(modifiers)`/`move_cursor→hover` 映射、`background_occluded` L2、`foreground_changed` unverifiable 归一化、zoom 整窗回退（无裁剪/from_zoom）、verify_state fail-closed unknown；隔离 canary `probe-plugin-perf default` 12/12 PASS、CLI `ax_full` 1/1、background_text 3/3（[EVIDENCE §93](docs/EVIDENCE.md)）；扩展 canary `default,ablation` 24/24、`verify-runtime` 18/18、host restart 12/12/ptc 8/8/task 6/6（[EVIDENCE §94](docs/EVIDENCE.md)）；二轮适配（[EVIDENCE §95](docs/EVIDENCE.md)）：0.87 本地 PNG 裁剪 zoom+`from_zoom` 1:1 映射（`noteZoom` 保存 windowRect、`humanAction`/`drag` 映射，失败回退整窗）、`bring_to_front` 十六进制 HWND 归一化、`type_text` 前台预激活（bring_to_front→输入→恢复原前台）修复 `background_text` 丢首字符；`background_text` 6/6 PASS；3 轮 72 项全矩阵最终 69/72（default 21/21、default-ptc 14/15、ablation 34/36，3 项均为 `ptc_paste`），诊断确认 0.87 上游 foreground `press_key` 组合键偶发丢修饰/丢键（background 被拒，插件不自动重试热键）；`verify-runtime` 18/18；未默认升级驱动、未跑完整 oracle 41/L1/L2/真实应用 |

> 0.5.7 的 C1–C5、C7–C11 已完成（文档体系、install 配置、task 描述、toolFilter 删除、scroll/drag snapshot_id、headless 加载、zoom 坐标语义、Web runner 退役、wa2 归因、dsh 0.2.2 升级）；细节见 [CHANGELOG](CHANGELOG.md) 与 [docs/EVIDENCE](docs/EVIDENCE.md)。

## 3. 事实澄清 / 实验（冻结，按触发条件解冻）

| # | 事项 | 状态/结论 | 触发条件 |
|---|---|---|---|
| A1 | dsv4fv 真实通道 native/vision | ✅ 2026-09-06：ax ✓、native ✓、vision 观察者半通；GLM 无 key 优雅降级 | — |
| A2 | GLM agent 跨 run 漂移 + SoM 标号绑定 | 未闭环；SoM 方案已因数据否决暂缓 | 像素路径要升级为常规路径时 |
| A3 | qwen3-vl 坐标帧错位根因 | 未闭环（代理缩图 vs 模型不确定） | 本地代理账号池稳定时 |
| A4 | 运行时验证（用户层覆盖退役/driverAccess/L3 恢复/crop 换算） | ✅ 2026-09-06 | — |
| A5 | dsv4fv OCR 数字噪声 | ✅ 可读 PNG 上 93 位零错误；zoom JPEG 小字不可读；模型 2/2 诚实拒答 | 独立观察者设计输入（原 S3b） |
| A6 | Windows 密码框投影探针 | ✅ 9/9（结构标记/硬拒/零误拒/时延/crop） | — |
| A7 | 坐标语义落点实验 | ✅ 六轮完成；0.23.2 混合 DPI 三假设均有反例 → 像素 best-effort；element 可靠 | 上游修复或换驱动版本时重测 |
| A10 | native freshness | ✅ 探针未复现“AX 已变而 PNG 不变” | 在 Paint/Office 复现时 |
| A20 | 经典 HMENU 菜单后端 | ✅ 离线 18 项 + 真机 SetMenu fixture 通过；MenuStrip/WPF/WinUI 明确不支持 | 用 regedit/MFC 交叉验证 |
| A21 | 原生 Button 触发 | ✅ 离线 12 项 + 自建 WinForms Delete/MessageBox 探针 4/4；默认 off | t20 overlay 复跑；WPF/WinUI/ToolStrip 仍回退 driver |
| 独立观察者 | 独立观察者裁决 / screen_assert（原 S3b） | 未做；视觉断言协议（原 S3a）已注入描述 | ZHIPU_API_KEY 或 dsv4fv 观察者文本输出修复 |

## 4. 驱动与上游

| 项 | 状态 | 影响/下一步 |
|---|---|---|
| [#3576](https://github.com/trycua/cua/issues/3576) 元素投影 `is_password` | 已提 | 插件用 sidecar 结构位兜底；上游落地后可简化 |
| [#3586](https://github.com/trycua/cua/issues/3586) 树 revision + 条件请求 | 已提 | 落地后快照 TTL 可退役为上限保险，`supersession` 可升 enforce |
| [#3587](https://github.com/trycua/cua/issues/3587) 结构化干预信号 | 已提 | 落地后可疑状态由真实干预驱动 |
| [#3607](https://github.com/trycua/cua/issues/3607) 驱动高完整性/清理 | 上游已关闭（completed） | 0.52.13 实测 daemon High、PowerShell 子进程 Medium；按实际 IL 清理，不按进程名杀 |
| [#3908](https://github.com/trycua/cua/issues/3908) WinUI3 hotkey 超时 | 已提 | 插件翻译为“改点控件”；观察实战影响面 |
| [#5012](https://github.com/trycua/cua/issues/5012) 模态期间 UIA/动作阻塞 | open | t20 触发 click 仍可能 30s；插件侧仅有 native-dialog/超时回执兜底 |
| [#5046](https://github.com/trycua/cua/pull/5046) bounded semantic click | closed-unmerged PR | 不是可用修复；引用时以 #5012 为准 |
| 像素点击落点（A7） | 素材已备，未单独提 | 文档定性 best-effort；等上游或换版本重测 |
| 0.53 `screenshot_frame` | 预期 | 有 0.53 时跑 `probe-driver-shape`；未真机前不写成已支持 |

## 5. 驱动库存候补（未暴露）

已确认 cua-driver 存在、插件未包装；按价值排序：

- `browser_*` 全家桶（navigate/click/type/hover/set_input_files/dialog/download，CDP）——浏览器域动作面；与 ZCode/Browser Use 的边界先想清楚。
- `set_window_frame`——窗口移动/缩放 + 读回验证。
- `get_accessibility_tree`——桌面级轻量快照（进程+窗口+bounds）。
- `start/stop/replay_trajectory`——轨迹录制/重放；与快照语义的交互需设计。
- `kill_app`——强杀进程；若暴露必须进极危注记清单，且与 UIPI 清理规则冲突。
- `middle_click` / `triple_click` / `mouse_down-up`——长按、精细拖拽分解。
- 多显示器枚举/切换（`get_screen_size` 仅主屏）。
- 真实指针 hover（`move_cursor` 语义待验证）。

## 6. 评测与成本

| 项 | 状态 | 说明 |
|---|---|---|
| S1-S4 任务集 **41** 条 | ✅ 已落地 | S1 10 / S2 5 / S3 26 / S4 17（成员 58，可重叠）；含 x1 委派通道；当前全量 oracle 40/41 PASS + t13 SKIP、S4 16/17 PASS + t13 SKIP（2026-12-15，EVIDENCE §50）；oracle 见 [docs/TESTING](docs/TESTING.md) |
| S2 像素任务 | ✅ 已补 | p01 无坐标点击、p02 像素 token、p03 screen_zoom；AC2 3/3 PASS；2026-11-20 opencode image 路由历史 3/3 pass（6/11/8 步）；text-only 路由未验证 |
| S4 用户状态 | ✅ 已补（sentinel） | t11-t18 全部有 sentinel 窗口/身份/文件校验（t12/t14/t17/t18 等）；cleanup 只关测试自建对象；`both` 任务在 clean 模式不建 sentinel、dirty 模式建 |
| S4 真实用户窗口 | 未做 | sentinel 是测试自建 decoy；真实用户窗口/未保存文档的保留仍靠 cleanup 约束 |
| 任务级复跑 | 待排期 | 桌面空闲、daemon 纯净时跑 `--stage S1 --timeout-min 8` |
| AC6（per-task token/步数对比） | 部分完成 | `headless-run` 采 `status/step_end.usage`，`ac6-summary` 出中位数/p90；2026-11-20 t01/t05 各 5 轮（全 pass，历史值）；t11/t14/t15 待空闲桌面 |
| observe:action 比例 | 已知瓶颈 | eval 基线约 2–3:1，历史单回合输入曾达 8.5M tok（任务已退役） |
| 降噪收益 | ✅ 离线 | summary 958→187 字符（80%）、brief 958→81（92%） |
| 参数化 / 有效样本量 | ✅ 已实现（3 条） | `variants: N` + `evals/variants/<id>.json`；`headless-run --variants N` / `verify-oracles --variants N`；t21/t22/a11y01 各 3 个 variant，AC2 9/9 PASS；mutation 固定 variant 1 |
| 可访问性 | 部分完成 | `a11y01` 键盘-only + UIA 名称 + 3 个输入 variant；高对比度/Narrator 全量验收未做 |
| 官方 CUA 对比 | ✅ 已完成（2026-12-15） | L1 无模型矩阵 + L2 同模型三任务；P1–P5 修复后插件 17 项全 PASS、官方 16/17（WPF `background_click` 限制）、L2 visual 两臂各 3/3（EVIDENCE §53、[docs/CU-COMPARE](docs/CU-COMPARE.md) §2）；n=3/单机仅方向性 |
| 新增探针（2026-12-15） | ✅ 已落地 | `probe-expand-host`（restart/fork/ptc/downgrade）、`probe-ptc-live`（paste/inputgap）、`probe-cache-ab`（真实模型缓存/成本 3×3）、`probe-plugin-perf`（默认/消融/PTC 延迟 + 精确一次 + 调用分解）、`probe-cu-compare*`（官方/插件 L1/L2）；均不入 npm 包，见 [evals/README](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/README.md) |
| 虚拟桌面 | BLOCKED | 无驱动/插件原语，`win` 组合键 fail-closed，无法按 ID 精确回收；见 [BLOCKED](evals/BLOCKED.md) |
| Linux | 可选，非门禁 | Ubuntu CI 只跑 `npm run check` / `npm test`；`probe-platform` 非 Windows 只报 BLOCKED；无 Linux 任务套件，不写“已支持” |

## 7. 平台

| 平台 | 目标 | 状态 |
|---|---|---|
| Windows | 深度实测、Windows 专属行为闭环 | ✅ 主目标 |
| macOS | 未验证，不阻塞 | 仅 0.1–0.2 有基础路径记录；近期未回归 |
| Linux | 不在承诺范围 | 未验证 |

## 8. 明确不做 / 已否决

| 方向 | 结论 | 原因 |
|---|---|---|
| 旧动态工具面（enter/exit 自动回落） | 0.5.7 已删除；不恢复旧语义 | tools 变化使 cache 首击 0–18%；稳定 dispatcher 85–99%；新的 append-only 展开方案 `surfaceMode=expand` 已随 0.7.0 作为 opt-in 实验面发布（默认仍 dispatcher；host 集成与 opencode 真实模型 3×3 已测，无重复收益、主 DeepSeek 路由未测 → 保持 opt-in），见 [DYNAMIC-SURFACE](docs/DYNAMIC-SURFACE.md) |
| 审批网关 / 危险词确认 | 已删除（0.4.0） | 与“无感自治”冲突；归因靠注记 + 日志 |
| observe delta / 批量动作 | 批量动作已解冻为 **opt-in 隐藏工具 `computer_batch`**（默认 `batchMode:off`；`on` 时才可经 dispatcher 调用，显式 `snapshot_id`，每步走完整守卫/策略/快照/回执，默认严格 fail-fast、不重试非幂等动作；`dry_run` 零副作用；不接受 observe/verify/task/stop/resume） | 2026-12-17 竞品调研后按本插件零审批/单快照语义收敛：批量不绕过管线；默认仍 dispatcher 2 入口；参数/边界/schema 见 [TOOLS](docs/TOOLS.md) 与 [CONFIGURATION](docs/CONFIGURATION.md) |
| 改变交互范式/状态模型的能力（审批/HITL、隐藏桌面/VM、持久工作流/宏、多客户端安装器、浏览器通道） | 不做（非本插件范围；浏览器等为独立 lane） | 与“零审批 + 单快照 + Windows-first”的语义不兼容；完整判据、准入闸门与默认姿态见 [docs/DESIGN-PRINCIPLES](docs/DESIGN-PRINCIPLES.md) |
| 兼容层 / 双实现 | 禁止重复语义；版本差异单点收口 | 不允许为同一动作写两套业务实现；驱动版本差异集中在 `lib/driver/` |
| 按进程名清理测试窗口 | 禁止 | Win11 记事本单进程多标签，会误杀用户文档 |
| 跨平台行为对齐 | 不作为目标 | Windows 是深度实测目标；macOS 与 Linux 未验证 |
| 把 22 工具收成一个元工具 | 不做 | 细粒度工具是模型选择能力的基础；dispatcher 已解决可见面问题 |
| 插件层 RIL/逐 Token 流式执行、连续视频流、共享内存帧环 | 不做（仅当宿主/驱动未来提供接口并单独评审后再评估） | 插件无权改宿主模型/工具协议；流式不可撤回会绕过快照/策略/密码/锁存护栏；连续捕获/SHM 属 `cua-driver` 上游能力；快速模式先做工具回合内优化（见 [FAST-MODE-PLAN](FAST-MODE-PLAN.md)） |

## 9. 决策记录

| 日期 | 决策 | 依据 |
|---|---|---|
| 2026-09-16 | 坐标统一为窗口截图物理像素；observe 输出时换算 | 探针残差 ≤0.55px |
| 2026-09-16 | 观察降噪默认 `summary`；`force=true` 全量 | 真实树 1586→250 字符（84%） |
| 2026-09-16 | 默认 `maxElements` 500→120 | 常见任务 30–70 个元素 |
| 2026-09-17 | 上下文预算 A–F；新增 `computer_task` | 单回合输入曾达 8.5M tok（历史） |
| 2026-09-17 | `toolFilter` 降级阶梯 | 宿主能力独立；不能一次全丢 |
| 2026-11-09 | P0 边界修复（快照/窗口绑定/`suspected_noop`/fail-closed） | 五条风险可串成“观察错窗口→输入错窗口→假成功” |
| 2026-11-10 | `dispatcher` 默认；`dynamic` 删除 | 真实渠道 cache 99.5% vs 0–18% |
| 2026-11-10 | 更名 `dsh-win-computer-use` | 与同名插件区分；Windows-first 定位 |
| 2026-11-17 | modifier/dwell drag 走私有 SendInput helper | 0.23.2 schema 声明 modifier 但不读取 |
| 2026-11-18 | 驱动 I/O 收口到 `lib/driver/` | 0.52 默认 markdown、session 快照、像素截图上下文三处破坏 |
| 2026-11-18 | 文档改为读者/任务导向 + 证据拆分 + docs:check | 此前工具/计数/链接漂移反复出现（历史案例，详见 EVIDENCE/CHANGELOG） |
| 2026-12-14 | 动态工具面仅重启为 opt-in 规划，默认仍 dispatcher | dsh 0.3 有 tool-addition/deferLoading 但缓存依路由而异、addition-only 不支持无代价删除；先实测，见 [DYNAMIC-SURFACE](docs/DYNAMIC-SURFACE.md) |
| 2026-12-14 | 实现 opt-in `surfaceMode=expand`（append-only、per-Agent、无自动回落），默认不变 | 离线 `dynamic-surface` 71 项（真实 `AgentToolRegistry`/`ToolStep`）通过；0.2.2 明确降级 dispatcher；真实 host 集成与缓存测量后补验证（见 2026-12-15 各行） |
| 2026-12-14 | 记录结构审查与分阶段收敛规划（P0→P1→P2），随后实施 | 审查发现全局会话状态、PTC 启动策略绕过、guarded 子 Agent 继承批准、sidecar/工具清单/错误契约重复；见 [STRUCTURE-REVIEW](docs/STRUCTURE-REVIEW.md) |
| 2026-12-17 | 8 竞品调研后分阶段吸收：回执验证/generation fence/观察帧与有界/DWM 诊断/宿主窗口保护/诊断 + opt-in `computer_batch` + 可选视觉增强（默认 off） | 保持零审批默认、2 个稳定入口、单快照/TTL 与 cua-driver-only；不吸收审批/多模式/工作流配方/隐藏桌面/浏览器通道；离线 40/1374、真机复跑见 EVIDENCE §71；未发版 |
| 2026-12-17 | 建立 CU 设计原则与功能准入文档 [docs/DESIGN-PRINCIPLES.md](docs/DESIGN-PRINCIPLES.md)（未发布工作树） | 竞品吸收后补齐总体逻辑：以 LLM 闭环活动为中心，定义六条质量线、信息/动作/反馈与状态/安全契约、四道功能准入闸门、默认姿态/证据等级/红线；按此回看本轮（SoM 默认 off、detail/max_nodes 与 batch 保持 opt-in、truth/safety 默认生效）；后续 feature intake 按 §5.7 十个问题评审 |
| 2026-12-18 | 建立能力—应用面（数据+文档+运行时轻量暴露）：`lib/capabilityCatalog.js`（24 能力/9 条件类/9 任务族）、[docs/CAPABILITY-MAP.md](docs/CAPABILITY-MAP.md)、`computer_do catalog` 应用/能力查询与 `status.diagnostics.capabilitySurface` | 用户选定“数据+文档+运行时”与“条件类×任务族”两层应用面；不新增工具/配置/action、不改默认行为；清理 TOOLS/ARCHITECTURE/store-evidence/cordis 注释的旧 21/16 隐藏数与工具清单；能力/应用数据与文档由新测试+docs:check 校验 |
| 2026-12-14 | 执行结构收敛阶段 0–4 | 修复 PTC 启动策略/guarded 批准/inputGap 覆盖与文档漂移；sidecar/foreground/capture 去重；toolCatalog/surface-expand/结构化错误；per-Agent RuntimeState；observe/PTC/index 拆分（zoom 仍与 observe 编排同文件）；当时门禁 37 套/1182 项、语法 88/88、pack 105 |
| 2026-12-15 | 补齐 0.7.0 剩余真机验证（mock host/fixture） | `probe-expand-host.mjs`：toolHistory 重启 12/12、fork 10/10、PTC `run_code` 下一步 SDK 8/8、dsh 0.2.2-rc.5 降级 8/8；`probe-ptc-live.mjs`：paste 8/8、inputGap 8/8；当时 0.3.0-rc.2 暂缓（当日升级后补测，见下行）；当时语法 92/92 |
| 2026-12-15 | 真实模型缓存/成本实验（按用户指定改 opencode/deepseek-v4.1-flash） | `probe-cache-ab.mjs` 3×3：9/9 pass；dispatcher/hybrid/expand 中位 hit 94.91%/96.13%/97.34%、估算 $0.000940/$0.001155/$0.000853（总约 $0.0121）；expand 无重复步数收益、total token 更高且 fallback 路由无 `toolUpdate` → 保持 opt-in、默认 dispatcher（EVIDENCE §49） |
| 2026-12-15 | S4/全量 oracle 环境清理后复跑 | S4 16/17 PASS + t13 SKIP；全量 40/41 PASS + t13 SKIP；0 FAIL/ENV/dirty，残留窗口/进程 0，tabstate 正常恢复（EVIDENCE §50） |
| 2026-12-15 | 本机 dsh 升级 0.3.0-rc.2：差异审计与基础测试 | rc.1→rc.2 插件依赖契约无行为变化；内置 CUA 改为 `ui-cua.enabled`/profile 迁移（与本插件无交叉）；devDependency 升至 dsh-tools rc.2；当时离线 37/1182、语法 92/92、tasks 907、docs 16、pack 105、verify-runtime 18/18、live-action 33/33；host 探针 restart 12/12、fork 10/10、ptc 8/8；真实模型实验未在 rc.2 重跑（EVIDENCE §51） |
| 2026-12-15 | 官方 CUA vs 本插件实测对比（L1/L2）与重复点击修复 | 新增 `evals/probe-cu-compare.mjs` / `probe-cu-compare-model.mjs` 与 `docs/CU-COMPARE.md`；L1 17×2×3、L2 3×2×3（opencode/deepseek-v4.1-flash）；修复 `cuaDeliver` 对 element_token unverifiable 误做前台重试（`submits=2`/`clicks=2`）；修复后 L1 定向 3/3、L2 form 插件 1 轮 `submits=1`；当时语法 97/97、离线 37/1182、docs 16、pack 106（新增 docs/CU-COMPARE.md）（EVIDENCE §52） |
| 2026-12-15 | 对比问题 P2–P5 修复与复验 | P2 区分硬 `delivery_failed` 与 advisory escalation（pressKey 不再假报未送达）；P3 内部输入回读不消费差分基线；P4 PTC 窗口预取去重 + UIA sidecar 持久化（select_text 中位 1633→303.6ms）；P5 visual 夹具可见反馈与恰好一次 oracle；全量 L1 官方 16/17、插件 17 项全 PASS，L2 visual 两臂各 3/3 PASS；当时离线 37 套/1205、语法 97/97、docs 16、pack 106；`probe-uia-text` 8/8（EVIDENCE §53） |
| 2026-12-15 | 0.7.0 发布：npm/tag + web profile 更新 | push main（`7ef6827`）、注解 tag `v0.7.0`、npm publish `dsh-win-computer-use@0.7.0`（当时 106 文件，latest=0.7.0）；web profile 经 `dsh plugin --profile web add` 安装 0.7.0 并重启（备份 `dsh-win-computer-use.0.6.0-kept`）；EVIDENCE §55 |
| 2026-12-15 | 0.7.0 后默认路径优化（工作树，未发布） | 新增 `createMcpTransport`（官方 `cua-driver mcp --socket` stdio，旧驱动/失败回退 CLI）、密码扫描持久 sidecar、PTC 请求作用域并行预取、坐标 restore 跳过/capture+move 并行、type 焦点 settle；新增 `evals/probe-plugin-perf.mjs`；默认路径中位大幅下降（`ax_full` 4,543→762ms、`coordinate_click` 14,351→1,541ms、`ptc_paste` 24,002→5,021ms）；实现阶段当时门禁 37 套/1223 项、语法 99/99、pack 107，verify-runtime 18/18（MCP+CLI）、live 33/33、safety 13/13（EVIDENCE §56）；未 commit/push/tag/publish |
| 2026-12-15 | 0.7.0 后优化复审修复（工作树，未发布） | 修复 persistent sidecar/MCP 握手代际与停止/队列 deadline 缺陷；新增 `lib/lifecycle.js` 集中 apply/卸载/stop 清理并接入 privateDrag、`ctx.effect`、`computer_stop` 停 MCP；`lastClickTarget` 进 RuntimeState、移除 `lastActive` 回退；`request-scope` 移至中性模块并删除死代码；当前工作树 37 套/1240 项、语法 100/100、pack 108，runtime 18/18（MCP+CLI）、safety 13/13、live 33/33（EVIDENCE §57）；未 commit/push/tag/publish；本次文档重写同样未提交 |
| 2026-12-15 | 0.8.0 发布（tag/npm/web profile） | 发布提交 `c04401b`，注解 tag `v0.8.0`；npm `dsh-win-computer-use@0.8.0`（latest，108 文件）；web profile 安装 0.8.0 并重启（备份 `dsh-win-computer-use.0.7.0-kept`），3080 监听/401；发布前门禁见 EVIDENCE §61，发布记录见 EVIDENCE §62 |
| 2026-12-15 | 持久化后的残余延迟归因与排期 | 默认路径已非每调用 spawn；剩余为冷启动、多步串行 driver 请求/观察/激活等待、单次驱动语义耗时与回退 one-shot；记入 C28 后续专门优化，不作为本次发布阻断项（[docs/CU-COMPARE](docs/CU-COMPARE.md) §4/§5） |
| 2026-12-16 | C28 残余延迟优化（P0+P1+P2） | 进程级 `driverAccess` 缓存/观察并行/密码 sidecar ready 预热；PTC 显式 windowId+新鲜快照直通（typeText 7→5、selectText 11→9、paste 14→10、click 5→4 驱动调用，保持 C22 无跨调用缓存）；点击装饰性 `move_cursor` 仅跟随确定前台投递（auto/background 后台路径不滑行）；离线 37 套/1273 项；CLI runtime 18/18（MCP 当时因 DOSBox 窗口能力 ENV 12/18；后续 2026-12-17 补跑 18/18，EVIDENCE §68）、live 33/33、safety 13/13、S4 16/17+t13、全量 oracle 40/41+t13、perf 最终 72/72（首轮高负载 71/72 记 ENV）；EVIDENCE §64；后续随 `4b87562` 提交推送（未发版） |
| 2026-12-16 | 官方 CU 0.3.0-rc.3 更新兼容与吸收（已推送 `7bd0f4f`，未发版） | 上游源码/文档分析后实现操作项并升级 dsh/devDeps 至 0.3.0-rc.3 / dsh-tools rc.3 / schemastery 3.20.1：status provider 提示增强；`autonomy.approvalTimeoutMs` 默认 false + `ASK_TIMED_OUT` fail-closed 不缓存；全局输入安全锁存（runtimeState + pipeline/PTC gate + stop→resume/apply 清除）；privateDrag PID/cleanupOk/结果未知回执；background-input 接收控件/key-up/B1 target pointer 清理字段与 Node 映射；nativeDialogs 超时/非零→unknown；持久 MCP/sidecar 空闲 unref/在途 ref 修复 rc.3 headless 自然退出；`probe-expand-host --mode rc3` 13/13；离线 37/1266、check 907、pack 108；verify-runtime 18/18 MCP+CLI、live 33/33、safety 13/13、host restart 12/12 / fork 10/10 / ptc 8/8、全量 oracle 40/41 + t13 SKIP、S4 16/17 + t13 SKIP、perf 72/72（EVIDENCE §63）；已提交并推送 `7bd0f4f`（未发版） |
| 2026-12-24 | 本机 dsh 升级 0.3.0-rc.5 差异审计与基础测试（历史） | rc.3 → rc.5 仅 `tool-bash`/`tool-pwsh` 执行可省 `description` 与 Web 终端卡片显示修复（4 个源码文件），无宿主 API/CUA 变化；devDeps/lock 同步 `@deepseek-ai/dsh-tools 0.3.0-rc.5`；离线 41/1440、check 907、pack 127、release-live 81/81、CLI runtime 18/18、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13；EVIDENCE §76 |
| 2026-12-24 | 本机 dsh 升级 0.4.0-alpha.1 迁移与基础测试 | 显式 alpha 兼容范围、dsh-tools/schemastery alpha 依赖；Cordis 事件/服务键核对；`computer_task` 解析 alpha 最终输出 JSON 并标注未经 schema 校验；官方对比探针 `normalized:true`；离线 41/1443、check 907、pack 127、release-live 81/81、CLI runtime 18/18、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13 / task 6/6；未重跑 oracle/perf/对比/真实模型；未 commit/push/tag/publish；EVIDENCE §77 |
| 2026-12-24 | 拍板官方 CU 0.4 吸收与后续改进计划 | 三个设计点：①嵌套 `autonomy.systemInput:auto/ask/deny` 默认 auto，顶层 38 配置键不变、`locked` 不自动强制 deny；②系统输入策略与窗口激活/焦点分离，本轮不新增 focusPolicy；③PTC facade 先做 `normalized` 别名映射 `relative`，`moveBy` 仅诊断不可用、不改公开工具 schema。实施顺序：P2-C 提示/文档 → P1-B 外部输入干扰 eval → P1-A 系统输入策略与严格失败语义 → P2-A/B PTC/按键 → P2-D 模型对比回归；详见 [IMPROVEMENT-PLAN](IMPROVEMENT-PLAN.md) |
| 2026-12-24 | 实施官方 CU 0.4 吸收阶段 1–4 | 嵌套 `autonomy.systemInput`（顶层配置键仍 38）+ `lib/systemInput.js`/`lib/keyChord.js`；严格前置激活失败 `SYSTEM_INPUT_ACTIVATION_FAILED`（not_sent/reobserve、保留快照与批准缓存，已尝试 L1/L2/未验证不误标）；`probe-external-input.mjs --rounds 3` **63 PASS / 0 FAIL**（inputGap/observe 不计 idle、B0–B3 desktop_busy/还原、foreground 恢复与严格失败、多实例/锁存；合成输入不作为真实用户证据）；PTC `normalized` 别名（0–999 整数/互斥）+ `moveBy` 诊断；键名规范化（enter→return/esc→escape/page_up→pageup/arrowup→up；delete 保持；未知键 `[invalid_key]`）；provider alpha 提示/短版干扰层级；离线 42 套/1507 项、语法 123/123、pack 129、release-live 81/81、CLI runtime 18/18、host 探针全过；EVIDENCE §78 |

| 2026-12-17 | 官方 CUA vs 本插件对比测试重跑（dsh 0.3.0-rc.3，提交 `4b87562`） | 插件 L1 `17/17`（51/51 轮）、官方 `15/17`（`background_click` WPF 已知限制 + `show_activate` 环境）；L2 双臂 `9/9`，总 wall 701.4s→295.9s、总 token 1,999,793→684,179、steps 97→59、calls 88→50；18 个 L2 fixture + 114 条 L1 清理记录全精确关闭；重跑并更新文档，已随 `c04e50f` 提交推送；EVIDENCE §66、CU-COMPARE §2–§4 |

| 2026-12-17 | 复杂综合任务对比扩展（workflow/formflow/dualwin ×2 臂×3 轮，dsh 0.3.0-rc.3，插件运行时基线 `4b87562`） | 两臂各 `9/9` PASS（0 FAIL/ENV/timeout）；总 wall 1,410.6s→616.4s（−56.3%）、总 token 4,333,116→1,786,522（−58.8%）、steps 153→122、calls 144→113；`workflow`/`formflow` 插件 wall −56.5%/−67.1%，`dualwin` −20.5% 且 steps/calls 持平；24 fixture 全部精确关闭；新增 `form` WPF 夹具与多夹具支持（`evals/` 夹具/探针及文档已随 `c04e50f` 提交推送）；EVIDENCE §67、CU-COMPARE §3.1 |

| 2026-12-17 | 0.9.0 发布（tag/npm/web profile） | 发布前门禁（bump 提交 `99d4351`，EVIDENCE §69）：check 907、test 37/1273、pack 108、runtime 18/18 MCP+CLI、live 33/33、safety 13/13、oracle 40/41（S4 16/17）、perf 72/72；npm `dsh-win-computer-use@0.9.0`（tag `v0.9.0`）；web profile 安装 0.9.0 并重启（备份 `dsh-win-computer-use.0.8.0-kept`）；发布记录见 EVIDENCE §70、PUBLISH §10 |
| 2026-12-27 | 本机 dsh 升级 0.4.0-rc.1 差异审计与基础测试 | 官方 CU alpha.1→alpha.2/alpha.3/rc.1 逐包 diff：alpha.2 主体（`progressiveDisclosure` 默认 true、`cuaPrograms.registerExtension`、预构建 helper、PTC 配置收敛、Windows 内置 app-cast helper + 鼠标消息显示器 DPI 换算），alpha.3 仅 CSS/类型声明，rc.1 仅依赖升级+helper 重建；协议/系统输入默认/MCP/animations 未变；宿主 Cordis 4.3.0/subagent fork 区间等核对无插件 API 破坏；基线同步 devDeps `dsh-tools 0.4.0-rc.1`/`schemastery 3.21.0`、facts、status 文案；离线 42/1507、check 123/123、pack 129、release-live 81/81、verify-runtime MCP+CLI 18/18、host 探针全过、插件臂协议冒烟 3/3、官方臂只读/后台 3/3（前台 3 例环境 `FOREGROUND_DENIED`）；EVIDENCE §81；未 commit/push/tag/publish |
| 2026-12-27 | 记录官方 CU 0.4.0-rc.1 + Skydive 高速思想吸收分析与未来快速模式规划 | 新建 [FAST-MODE-PLAN](FAST-MODE-PLAN.md)：官方更新吸收判断（progressive disclosure 原则、DPI 回归；不照搬 extension/预构建 helper）；Skydive 文档批判性审查（未验证产品数字不写入事实；合理工程原则；伪代码缺陷清单）；吸收矩阵；快速模式提案（目标/非目标/不变量、形态 A 配置预设 → B 内部路径 → C 宿主/驱动；杠杆、安全红线、E0–E6 指标与实验、F0–F5 工作包、待拍板设计点）；仅文档，不改代码/默认/工具/配置键；ROADMAP 新增 C31 |
| 2026-12-27 | 快速模式阶段 1（F0/F1）落地：文档候选预设 + evals 测量底座 | 按“先分析运行时收益、再按建议顺序推进”执行：修正 `FAST-MODE-PLAN`（`nativeImage:auto`、`since` 不省 walk、4.7 拍板结论）；`docs/CONFIGURATION.md` 新增 §5.6 快速候选预设（默认不变/38 键不变）、`docs/FAQ.md` Q22、`evals/README.md`/`docs/TESTING.md` 更新；`probe-plugin-perf` 增加 `details.toolCalls` 观察负载、driver 按工具耗时/get_window_state 统计、`observe_repeat_image`/`batch_three`、`fast-image`/`fast-brief`/`fast-batch`/`fast-preset`；`probe-cache-ab --plugin-config`；`probe-display`/`env-info.ps1` 每屏 DPI+scale（本机 2560x1600@150% + 2560x1440@100%）；确定性结果与边界见 EVIDENCE §82；未改运行时/工具 schema/默认/配置键；未 commit/push/tag/publish |
| 2026-12-28 | 快速模式 E1–E3 真实模型 A/B 与 §82 失败归因 | `probe-cache-ab`（E1 回退路由 opencode-go）：默认 vs `imageDedup:auto`+`batchMode:on`，light/heavy n=3 全 PASS；但两臂 `computer_batch` 调用 0、无 dedup 命中，差异不归因预设（E1 无指导未自动生效）。`probe-enhancements-ab`（E2 tree/E3 batch，n=3）：full vs `detail:compact+max_nodes:32` 均 3/3 PASS，字符 3697→1050（-71.6%）、billable 3062→1598（-47.8%）；sequential 2/3 PASS（r2 重复提交 submits=2）vs batch 3/3 PASS，steps 11→3、wall 75.98→25.97s、promptTotal 114549→24219（-78.9%）。`observeDedup:brief` light 无 stub 命中。§82 13 项失败归因：9 `text_delivery_stalled`（文本已落地；`background_text` 定向 3/3 PASS、`ptc_typeText` 定向 0/3 仍 stall 但 oracle marker=true）、1 fixture startup、3 `list_apps` 30s 超时；报告 `%TEMP%`，cleanup 全通过；EVIDENCE §83；未改产品代码/默认/配置键；未 commit/push/tag/publish |
| 2026-12-28 | 引导筛选（guide-batch / guide-observe，n=1 初筛） | 仅 evals：`host-probe.mjs` 增 `pluginDir`、`probe-enhancements-ab.mjs` 新增两模式与 `%TEMP%` 插件变体（只改副本的 catalog/description 文本，实验后清理）；中性提示完全一致。结果：guide-batch baseline 0/1（模型重复提交 submits=2）、catalog-hint 1/1 但 `computer_batch` 调用均 0（catalog 1920→1998 字符证实提示进入）；guide-observe 两臂均 1/1 且 `detail/max_nodes/depth` 均 0；cleanup 全通过；报告 `%TEMP%`；结论为单轮筛选未触发采纳，下一步 B2（catalog 暴露 batch 语义/用法）与 O2（大观察结果动态提示）+ n≥3；EVIDENCE §84；未改产品代码 |
| 2026-12-28 | 引导筛选扩展（B2 catalog 用法摘要 / O2 观察结果动态提示，n=3） | 仅 evals：`probe-enhancements-ab` 新增 `catalog-usage` 与 `observe-result-hint` 臂/临时变体；结果 `guide-batch` 3 臂 9 run `computer_batch` 均 0 次（B2 3/3 重复提交失败，B1/baseline 各 3/3；1 次 ENV timeout 重试），`guide-observe` 3 臂 9 run 全 PASS 但正常路径 `detail/max_nodes/depth` 均 0（动态提示约 120 字符已进入；2 次夹具启动/协议噪音恢复）；报告 `%TEMP%`、cleanup 全通过；EVIDENCE §85；结论当前单行~数百字符引导不足，下一步可见性/默认行为/其他模型与负向任务；未改产品代码 |
| 2026-12-28 | 引导后续：batch 可见性 vs 自动有界观察（n=3） | 仅 evals：`probe-enhancements-ab` 增 `--guide-arms`、`batch-visible`（临时副本 `STABLE_TOOLS` 加 `computer_batch`）与 `auto-bounded`（临时副本默认 `detail=compact,max_nodes=32`）。结果：`batch-visible` 与 baseline 均 2/3（r2 模型重复提交 submits=2），batch 调用均 0；`auto-bounded` 3/3 vs baseline 3/3，中位 observe 字符 1068 vs 4375（-75.6%）、input 1646 vs 6271、billable 1903 vs 6964（-72.7%）、steps 2 vs 5（baseline 有 AX 暂空抖动；无噪声 r3 仍 3701→1068 字符）；负向边界未测；报告 `%TEMP%`、cleanup 全通过；EVIDENCE §86；未改产品代码/默认/配置键 |
| 2026-12-28 | 自动有界观察负向/边界评估（guide-value / 边界 tree，n=3） | 仅 evals：`probe-enhancements-ab` 增 `--guide-targets`、`guide-value`、`compact-only`/`maxnodes-only`/`adaptive` 变体。结果：`guide-value` 3 臂均 3/3 PASS（auto-bounded 额外 native/zoom，steps 5 vs 3、billable 4705 vs 2459；adaptive≈baseline 2458/2459）；tree 目标 31/70/95 四臂均 3/3 PASS（auto-bounded 中位 chars1537 vs 3701、billable2626 vs 3041；target70 显式 max_nodes300、target95 query 找回；compact-only/adaptive billable3266/4376 更差）；结论：边界可恢复但无条件 compact+32 不直接默认，候选为自适应阈值+独立覆盖+恢复提示；报告 `%TEMP%`、cleanup 全通过；EVIDENCE §87；未改产品代码/默认/配置键 |
| 2026-12-28 | adaptive-v2 语义评估（小窗口读值 + 边界 tree，n=3） | 仅 evals：`adaptive-v2` 变体（ax、>60 元素、非 force/query/annotate/ocr/depth 时默认 compact+32；detail/max_nodes 独立覆盖）。`guide-value`：baseline 3/3（billable 3490）、auto-bounded 2/3（r3 空答失败；billable 5169）、adaptive-v2 3/3（billable 4001，小树不触发）；tree 31/70/95：baseline/auto-bounded/adaptive-v2 均 3/3，adaptive-v2 中位字符 1545 vs 3701（-58.3%）、input 2008 vs 3054、billable 2362 vs 3113（-24.1%），target70 显式 summary 仍受独立 cap 后 query、target95 query 恢复；报告 `%TEMP%`、cleanup 全通过；EVIDENCE §88；候选语义可行，下一步拍板 opt-in 键命名/阈值；未改产品代码 |
| 2026-12-28 | 实现 opt-in `fastMode: balanced`（默认 off） | `lib/config.js` 新增顶层 `fastMode`（38→39 键）；`lib/observe.js` 按 adaptive-v2 语义实现大 AX 树自动有界观察（默认/ax、可交互元素 >60、非 force/query/annotate/ocr/depth；detail/max_nodes 独立覆盖；force 恢复）；`tests/contracts.test.mjs` B7–B11 5 项、`tests/docs.facts.json` configKeys 39/offlineChecks 1512；文档/facts/排障同步（CONFIGURATION §2.1/§5.6/#31、TOOLS、FAQ、README、ARCHITECTURE、AUTONOMY、COMPATIBILITY、TESTING、VERIFICATION、store-evidence、evals README）；`npm test` 42 套/1512/0 失败、`npm run check` 通过、pack 129；真实模型产品配置 tree 0/7/15 baseline 3/3 vs fast-mode 3/3（observe 3700→1051 字符 -71.6%、input 3161→1628 -48.5%、billable 3345→1767 -47.2%）；EVIDENCE §89；未 commit/push/tag/publish |
| 2026-12-28 | 0.87 驱动 canary、fastMode 产品配置边界/小窗口复核与 F5 混合 DPI 烟测 | 0.87.0 隔离 canary（不覆盖 0.52.13）：工具移除/改名、`get_window_state` schema/depth 变化、MCP 并发失败，不能直接升级（EVIDENCE §90）。产品 `fastMode:'balanced'` 边界 tree 31/70/95 baseline/fast-mode 均 3/3，fast-mode 首次 observe 1050 vs 3701 字符但中位 billable 3274 vs 3210（target70/95 经 query/scroll 恢复）；小窗口 `guide-value` 两臂 3/3、<60 元素未触发（observe 781 vs 779 字符）；F5 混合 DPI 150%+100% 烟测 observe/坐标点击(`foreground:true`)/元素点击/zoom 通过且精确清理，附带发现默认 auto 坐标点击 WPF 单次 0→2 双击（既有 L3 升级语义、非 DPI）；EVIDENCE §91；未改产品代码/未 commit/push/tag/publish |
| 2026-12-28 | 实现 cua-driver 0.87.0 首轮适配层并隔离 canary | 传输：MCP `serialize`/`setSerialize` 按 `caps.serializeMcp` 串行化 `tools/call`（0.52 保持并发），CLI `call --socket`；能力/映射：`v087` 标志、`hotkey→press_key(key,modifiers)`、`move_cursor→hover`（清理 target 冲突字段）；归一化：`foreground_changed` 的 error 降 warning 保留 unverifiable，`background_occluded` 归入后台不可用 L2；观察/验证：zoom 整窗截图回退（fromZoom:false）、verify_state fail-closed unknown(verify_state_unsupported)、hover 补 capture；测试并入现有检查（42 套/1512 项）；隔离 0.87 daemon `probe-plugin-perf default` 12/12 PASS、`background_text` 3/3、CLI `ax_full` 1/1（报告 `%TEMP%/canary087-adapter-*.json`）；临时 canary 已停止/删除，安装 0.52.13 未覆盖；EVIDENCE §93；未改默认/工具面/配置键；未 commit/push/tag/publish |
| 2026-12-28 | 0.87 适配层扩展 canary（default+ablation / verify-runtime / 宿主探针） | `probe-plugin-perf --profiles default,ablation --rounds 1` 24/24 PASS（`%TEMP%/canary087-adapter2-perf.json`）；`verify-runtime` 18/18 PASS（`%TEMP%/canary087-adapter2-verify-runtime.json`，只读 Firefox）；宿主探针 restart 12/12、ptc 8/8、task 6/6；临时 0.87 canary 已停止/删除，安装 0.52.13 未覆盖；EVIDENCE §94；未改代码/未 commit/push/tag/publish |
| 2026-12-28 | 0.87 适配层二轮：本地裁剪 zoom/from_zoom、输入预激活与 HWND 归一化、3 轮 72 项矩阵 | `lib/observe.js` 内联纯 Node PNG 裁剪（zlib only，8-bit 非隔行灰度/RGB/GA/RGBA，滤波器 0–4）+ `zoomLocalCrop`/`mapLocalZoomPoint`，`noteZoom` 保存 `local/windowRect`，`humanAction`/`drag` 映射 `from_zoom` 1:1 到窗口坐标后普通派发（0.87 click 不接受 from_zoom；PNG 失败回退整窗）；`lib/driver/normalize.js` `normalizeReceipt` 十六进制 HWND → 数字；`lib/cua.js` 0.87 `type_text` 强制前台/L2 经 `bringToFrontAndRun` 前置激活+恢复原前台；测试并入现有检查（42 套/1512）；首轮矩阵 65/72→修复后 71/72→最终代码 69/72（default 21/21、default-ptc 14/15、ablation 34/36；3 项 `ptc_paste` 失败）；诊断 0.87 foreground `press_key` 组合键偶发丢修饰/丢键（`vSEED`/`input_delivery_stalled`，background 8/8 `background_unavailable`），不自动重试；`verify-runtime` 18/18；本地 zoom 烟测 click `clicks 0→1` + drag 成功；临时 canary 已停止/删除，0.52.13 未覆盖；EVIDENCE §95；未改默认/工具面/配置键 |
| 2026-12-28 | 修复默认 auto 坐标点击 UIA 路由重复执行 | §91 发现的后台坐标点击经 `accessibility` hit-test/Invoke 已命中却因 `unverifiable` 触发 L3 前台重试（`clicks 0→2`）；`lib/cua.js` 新增 `backgroundInvokedViaAccessibility`（route `accessibility`/`uia`）并在 `unverifiedEscalationAllowed(tool,payload,value)` 跳过 L3，其他后台路由仍保留兜底；`tests/delivery-chain.smoke.mjs` D 断言扩展、`tests/system-input.test.mjs` S5 注释同步；`npm test` 42 套/1512 项通过；WPF 真机主屏 150%(144dpi)+副屏 100%(96dpi) 默认 auto 坐标点击均 `clicks 0→1`、精确清理（`%TEMP%/cu-auto-click-fix-2026-12-28.json`）；EVIDENCE §92；未改默认/schema/配置键；未 commit/push/tag/publish |

## 10. 触发条件速查

- **像素路径要常规化** → 先解 A2/A3/A7；否则保持 element 优先。
- **上游 #3586/#3587 落地** → 重评快照 TTL/supersession/suspect。
- **要发布/默认启用 `expand`** → 先完成支持 `toolUpdate` 的主路由（`deepseek-flash` addition-only）与更重桌面任务实测，并确认缓存/成本收益；当前 host mock 与 opencode 3×3 已完成但不足以默认启用，默认保持 `dispatcher`。
- **要严格限制子 agent** → 先确认宿主 `tools.restrict()` 是否接受作用域工具名；否则用宿主自己的子 agent 配置。
- **后续版本发布** → 按 [PUBLISH](PUBLISH.md) 门禁：先确定新版本号并 bump、同步文档、干净提交上重跑 §3 全量门禁并取得用户“发布”授权；0.9.0 已完成发布（EVIDENCE §69/§70），后续改动不得当作 0.9.0 已发布内容。
- **要扩到 macOS/Linux** → 先补目标平台的真机验证与承诺矩阵，不要直接改 README 状态。
- **要新增驱动工具** → 先过 [DRIVER-SDK](docs/DRIVER-SDK.md) §6 的分层/归一化/错误码/测试步骤。
- **要改运行时状态模型、工具清单或拆分大模块** → 先按 [STRUCTURE-REVIEW](docs/STRUCTURE-REVIEW.md) 的阶段顺序、验收与不做清单执行；P0 正确性修复优先于机械重构；持久进程/状态改动需同步 `lib/lifecycle.js` 与 `runtime-state`/`sidecar`/`driver.transport` 断言。
