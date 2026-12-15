# ROADMAP — dsh-win-computer-use

> 状态基线：`v0.7.0` 已发布（2026-12-15；npm `dsh-win-computer-use@0.7.0`，tag `v0.7.0`）；`main` = 0.7.0（官方 CUA 兼容面 + opt-in `expand` 实验工具面）。
> 这是个人项目路线图，不是承诺清单。**触发条件**决定何时解冻；没有触发条件的事项不排期。
> 历史细节见 [CHANGELOG](CHANGELOG.md)；逐轮证据见 [docs/EVIDENCE.md](docs/EVIDENCE.md)。

## 1. 已交付（摘要）

| 版本 | 主题 | 关键结果 |
|---|---|---|
| 0.6.0 | PTC 对象桥接 L1/L2 + 自治策略契约 | `computer_cua`（`ptcBridge` 默认 off）、`autonomy`、relative 坐标、WPF scroll 实际滚动、驱动探测重试；发布前 18/18、live 33/33、oracle 40/41（S4 16/17） |
| 0.5.9 | 实验后台输入 + 原生菜单/按钮兜底 + UIPI 回执映射 | B0/B1/B2/B3（默认 off）、`nativeMenus`、`nativeButtonTrigger`、UIPI 拒绝分类；发布前 18/18、live 33/33、oracle 16/17+10/10、UAC 7/7 |
| 0.5.8 | t20 模态 30s 根因 + 原生对话框 + 回执/测试收口 | `nativeDialogs`（标准 `#32770` + `BM_CLICK`，9/9 PASS）；超时不再被前置动作吞掉；`win+r` fail-closed；`set_value` 新值回执/另存为提示；t05 副作用 oracle；评测预算语义 |
| 0.5.7 | 工具面收敛 + 安全边界 + 更名 + dsh 0.2.2 + 驱动兼容 | `dispatcher` 默认（2 可见/21 隐藏）；`dynamic` 删除；P0 无快照/窗口绑定/`suspected_noop`；`computer_set_value`；`computer_activate`；`startActivation`；`lib/driver/`；click modifier；私有拖拽；观察回执修复 |
| 0.5.6 | 委派降级阶梯 | `toolFilter` 被拒时只丢该约束，保住结构化输出；回执写明权限后果 |
| 0.5.5 | 动态工具面（已废弃） | 折叠 2 / 展开 21；工具面 −81%；因 cache 实测被 0.5.7 删除 |
| 0.5.4 | dsh 0.1.5 适配 + 坐标契约 + 上下文预算 | 点击坐标空间根治；观察降噪；紧凑回执；`computer_task`；eval 评测系统（原 S4）；结构治理 |
| 0.5.3 | 结构密码检测 | Windows UIA sidecar；结构位优先；快照新鲜度语义；视觉断言协议（原 S3a） |
| 0.5.2 | Windows 凭据保护 | `roles.js` 跨平台三态；修复 Windows 静默失效 |
| 0.5.1 | 结构重构 | `apply()` 384→44 行；图片持久化统一出口；移除家目录密钥扫描 |
| 0.5.0 | 工具改进包 | verify / wait_for / clipboard / menu / hover / stop / resume；12→19 工具 |
| 0.4.x | 无感自治 + zoom | 删除审批网关；三级投递链；`screen_zoom` 定位原语；虚拟光标主题 |

## 2. 当前优先（0.7.0 发布后）

| # | 事项 | 状态 | 说明 |
|---|---|---|---|
| C6 | web profile 部署 | 0.7.0 已安装并重启 | 备份 `dsh-win-computer-use.0.6.0-kept`；3080 已监听（401 认证端点）；会话内冒烟待做。见 [PUBLISH](PUBLISH.md) §6 |
| C12 | eval 任务级复跑 + AC6 | 待排期 | 降噪/预算的 per-task token/步数对比；需空闲桌面与纯净 daemon |
| C13 | daemon 高完整性/清理 | 上游已关闭，保留观测 | #3607 已 completed；0.52.13 实测 daemon High 但 PowerShell 子进程 Medium，按实际 IL 清理 |
| C14 | #3908 实战影响面 | 跟踪 | WinUI3 hotkey/menu 不可达；已给控件指引 + 实验性回退 |
| C15 | macOS 回归 | 待环境 | 近期证据都在 Windows；macOS 仍是历史验证 |
| C16 | 驱动库存候补 | 待评估 | `browser_*`、`set_window_frame`、trajectory 录制/重放等 |
| C17 | 实验性后台输入（B0/B1/B2/B3） | 已实现，默认 off；真机提权轮 14/0 | 无交互 UIA 目标的消息/合成触控/光标/窗口锚定；B0/B1/B3 通过；`syntheticPointer:promote` 让普通 mouse-only 窗口收到 `MOUSEDOWN/MOUSEUP`；B1 光标用 helper 注入窗口内 `cursorDrift` 归因；严格 B2 默认非提权 BLOCKED，`--elevated`（UAC）125ms PASS；`cursor-clip`（ClipCursor 5×5）PASS；见 [BACKGROUND-INPUT](docs/BACKGROUND-INPUT.md) |
| C18 | 经典 HMENU 菜单兜底（nativeMenus） | 已实现，默认 off；真机通过 | 驱动 `invoke_menu` 结构化拒绝后 `GetMenu` 精确路径 + `PostMessage(WM_COMMAND)`；离线 18 项 + `probe-ops` SetMenu fixture 通过 |
| C19 | 原生 Button 触发（nativeButtonTrigger） | 已实现，默认 off；自建探针通过 | 标准 Win32/WinForms Button 唯一匹配 + `BM_CLICK`；t20 形态 1.2s、opened=1、latch 生效；t20 需显式 overlay 复跑 |
| C20 | Excel modifier drop 真机探针 | 分支已实现；复制仍 BLOCKED | `probe-modifier-drop --excel` 检测 Excel/COM/UIA、创建临时 xlsx、UIA `DataItem` 几何、Ctrl+drag、Ctrl+S、OOXML 校验、精确 HWND 关闭；当前拖拽已投递但 E2 未复制 → BLOCKED，不冒充 PASS |
| C21 | dsh 0.3.0-rc.1/rc.2 适配 | 已实现，待发布 | PTC 门控改为 `AgentToolRegistry`（0.2.2 保留 `when`）；离线 1205 / runtime 18/18；0.3 Web 门控实测；2026-12-15 升级 0.3.0-rc.2 差异审计与基础验证通过（host restart 12/12、fork 10/10、ptc 8/8；EVIDENCE §51）；真实 PTC `run_code` mock SDK 8/8（EVIDENCE §47） |
| C22 | 官方 CUA 兼容面（0.7.0） | 已实现，待发布 | PTC `actionSent/retry`、`useSystemInput`、`launchApp`、`getActionSchema`、`holdMs`（0.52.13 拒绝，fail-closed）、`paste`、`selectText`、`showDiff`、`aumid:/path:` 身份、可选 `inputGap`；离线 1205；selectText 真机 8/8，paste 真机 live 8/8，inputGap 真机 live 8/8（2026-12-15，EVIDENCE §47） |
| C23 | 动态展开工具面（`expand`） | 已实现（保持 opt-in 实验；离线 + host mock + opencode 真实模型实测；主 DeepSeek 路由未测） | 基于 dsh 0.3 `AgentToolRegistry`/`ToolStep`/`tool-addition` 的 opt-in append-only 展开面；默认仍 `dispatcher`；0.2.2 降级 dispatcher；离线 dynamic-surface 71 项通过；2026-12-14 真实 dsh 0.3.0-rc.1 headless mock 验证初始 25→下一步 26 工具（含 `screen_zoom`）、同一步不可用、下一步进入插件；2026-12-15 续测：`Session.toolHistory()` 重启 12/12、fork 10/10、PTC preset `run_code` 下一步 SDK 8/8、dsh 0.2.2-rc.5 真实宿主降级 8/8（EVIDENCE §47）；真实 `opencode-go/deepseek-v4.1-flash` 3×3 实测 9/9 pass、无成功率回退但无重复步数收益且 expand total token 更高（EVIDENCE §49）；该自定义路由未声明 `toolUpdate`（fallback），按规则不构成正面证据 → **保持 opt-in、默认 dispatcher**。**未完成**：真实 `deepseek-flash`（addition-only）/`deepseek-v4-pro` 主路由实验；2026-12-15 rc.2 host 探针已复跑通过（restart 12/12、fork 10/10、ptc 8/8，EVIDENCE §51）；见 [docs/DYNAMIC-SURFACE.md](docs/DYNAMIC-SURFACE.md) |
| C24 | 结构审查与收敛（P0/P1/P2） | 阶段 0–4 已实施（2026-12-14；zoom 仍在 observe.js） | P0：PTC 启动策略绕过、guarded 批准缓存、`apply` 重置/`DEDUP_STATE`、`inputGap` 覆盖、文档漂移；P1：sidecar/前台/capture 去重、`toolCatalog`、结构化错误、`expand` 抽取；P2：per-Agent `RuntimeState`；阶段 3：observe/PTC/index 拆分（组合根 314 行）。离线 37 套/1182 项、pack 105；见 [docs/STRUCTURE-REVIEW.md](docs/STRUCTURE-REVIEW.md) |
| C25 | 官方 CUA vs 本插件实测对比（0.7.0） | 已完成（2026-12-15）；P1–P5 已修并复验 | 初始 L1 17 用例 ×2 臂 ×3 轮两臂各 15/17 PASS（官方 WPF 后台点击/activate 前台锁；插件 element/后台点击重复——P1 已修）；L2 初始 form/scroll 两臂 3/3 PASS、visual 官方 3/3 PASS、插件 2 PASS + 1 ENV(timeout)。P2–P5 修复后：全量 L1 官方 16/17 PASS（仅 WPF `background_click` 已知限制）、插件 **17/17 PASS**（element_actions submits=1、background_click clicks=1、background_text keyReceiptOk、ax_diff changed=true）；L2 visual 两臂各 3/3 PASS 且均 `targetHits=1,status=TARGET-HIT`（官方中位 71.4s、插件 42.5s）；select_text 中位 1633→303.6ms；`probe-uia-text` 8/8；见 [docs/CU-COMPARE.md](docs/CU-COMPARE.md) §4/§6、EVIDENCE §52/§53；语法 97/97、离线 37/1205、docs 16、pack 106 |

> 0.5.7 的 C1–C5、C7–C11 已完成（文档体系、install 配置、task 描述、toolFilter 删除、scroll/drag snapshot_id、headless 加载、zoom 坐标语义、Web runner 退役、wa2 归因、dsh 0.2.2 升级）；细节见 CHANGELOG 与 EVIDENCE。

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
| S1-S4 任务集 41 条 | ✅ 已落地 | S1 10 / S2 5 / S3 26 / S4 17（成员 58，可重叠）；含 x1 委派通道；oracle 见 [TESTING](docs/TESTING.md) |
| S2 像素任务 | ✅ 已补 | p01 无坐标点击、p02 像素 token、p03 screen_zoom；2026-11-20 opencode image 路由 3/3 pass（6/11/8 步）；text-only 路由未验证 |
| S4 用户状态 | ✅ 已补 | t11-t18 全部加 sentinel 窗口/身份/文件校验；cleanup 只关测试自建对象 |
| S4 真实用户窗口 | 未做 | sentinel 是测试自建 decoy；真实用户窗口/未保存文档的保留仍靠 cleanup 约束 |
| 任务级复跑 | 待排期 | 桌面空闲、daemon 纯净时跑 `--stage S1 --timeout-min 8` |
| AC6（A–F 的 per-task token/步数对比） | 部分完成 | `headless-run` 采 `status/step_end.usage`，`ac6-summary` 出中位数/p90；2026-11-20 t01/t05 各 5 轮（全 pass）；t11/t14/t15 待空闲桌面 |
| observe:action 比例 | 已知瓶颈 | eval 基线约 2–3:1，历史单回合输入曾达 8.5M tok（任务已退役） |
| 降噪收益 | ✅ 离线 | summary 958→187 字符（80%）、brief 958→81（92%） |
| 参数化 / 有效样本量 | ✅ 已实现（3 条） | `variants: N` + `evals/variants/<id>.json`；`headless-run --variants N` / `verify-oracles --variants N`；t21/t22/a11y01 各 3 个 variant，AC2 9/9 PASS；mutation 固定 variant 1 |
| 可访问性 | 部分完成 | `a11y01` 键盘-only + UIA 名称 + 3 个输入 variant；高对比度/Narrator 全量验收未做 |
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
| 旧动态工具面（enter/exit 自动回落） | 0.5.7 已删除；不恢复旧语义 | tools 变化使 cache 首击 0–18%；稳定 dispatcher 85–99%；新的 append-only 展开方案 `surfaceMode=expand` 已实现为 opt-in 实验面（默认仍 dispatcher；host 集成与 opencode 真实模型 3×3 已测，无重复收益、主 DeepSeek 路由未测 → 保持 opt-in），见 [DYNAMIC-SURFACE](docs/DYNAMIC-SURFACE.md) |
| 审批网关 / 危险词确认 | 已删除（0.4.0） | 与“无感自治”冲突；归因靠注记 + 日志 |
| observe delta / 批量动作 | 暂缓 | 动作消费快照后必全量；驱动索引是位置编号，结构变化时复用旧索引不安全 |
| 兼容层 / 双实现 | 禁止重复语义；版本差异单点收口 | 不允许为同一动作写两套业务实现；驱动版本差异集中在 `lib/driver/` |
| 按进程名清理测试窗口 | 禁止 | Win11 记事本单进程多标签，会误杀用户文档 |
| 跨平台行为对齐 | 不作为目标 | Windows 是深度实测目标；macOS 与 Linux 未验证 |
| 把 22 工具收成一个元工具 | 不做 | 细粒度工具是模型选择能力的基础；dispatcher 已解决可见面问题 |

## 9. 决策记录

| 日期 | 决策 | 依据 |
|---|---|---|
| 2026-09-16 | 坐标统一为窗口截图物理像素；observe 输出时换算 | 探针残差 ≤0.55px |
| 2026-09-16 | 观察降噪默认 `summary`；`force=true` 全量 | 真实树 1586→250 字符（84%） |
| 2026-09-16 | 默认 `maxElements` 500→120 | 常见任务 30–70 个元素 |
| 2026-09-17 | 上下文预算 A–F；新增 `computer_task` | 单回合输入曾达 8.5M tok |
| 2026-09-17 | `toolFilter` 降级阶梯 | 宿主能力独立；不能一次全丢 |
| 2026-11-09 | P0 边界修复（快照/窗口绑定/`suspected_noop`/fail-closed） | 五条风险可串成“观察错窗口→输入错窗口→假成功” |
| 2026-11-10 | `dispatcher` 默认；`dynamic` 删除 | 真实渠道 cache 99.5% vs 0–18% |
| 2026-11-10 | 更名 `dsh-win-computer-use` | 与同名插件区分；Windows-first 定位 |
| 2026-11-17 | modifier/dwell drag 走私有 SendInput helper | 0.23.2 schema 声明 modifier 但不读取 |
| 2026-11-18 | 驱动 I/O 收口到 `lib/driver/` | 0.52 默认 markdown、session 快照、像素截图上下文三处破坏 |
| 2026-11-18 | 文档改为读者/任务导向 + 证据拆分 + docs:check | 20/21、629/634、17/18、32/47 等漂移反复出现 |
| 2026-12-14 | 动态工具面仅重启为 opt-in 规划，默认仍 dispatcher | dsh 0.3 有 tool-addition/deferLoading 但缓存依路由而异、addition-only 不支持无代价删除；先实测，见 DYNAMIC-SURFACE |
| 2026-12-14 | 实现 opt-in `surfaceMode=expand`（append-only、per-Agent、无自动回落），默认不变 | 离线 `dynamic-surface` 71 项（真实 `AgentToolRegistry`/`ToolStep`）通过；0.2.2 明确降级 dispatcher；真实 host 集成与缓存测量仍待完成，见 DYNAMIC-SURFACE §5 |
| 2026-12-14 | 记录结构审查与分阶段收敛规划（P0→P1→P2），暂不实施 | 审查发现全局会话状态、PTC 启动策略绕过、guarded 子 Agent 继承批准、sidecar/工具清单/错误契约重复；先保默认行为与门禁，按 [STRUCTURE-REVIEW](docs/STRUCTURE-REVIEW.md) 分阶段收敛 |
| 2026-12-14 | 执行结构收敛阶段 0–4 | 修复 PTC 启动策略/guarded 批准/inputGap 覆盖与文档漂移；sidecar/foreground/capture 去重；toolCatalog/surface-expand/结构化错误；per-Agent RuntimeState；observe/PTC/index 拆分（zoom 仍与 observe 编排同文件）；门禁 37 套/1182 项、语法 88/88、pack 105 |
| 2026-12-15 | 补齐 0.7.0 剩余真机验证（mock host/fixture） | `evals/probe-expand-host.mjs`：toolHistory 重启 12/12、fork 10/10、PTC `run_code` 下一步 SDK 8/8、dsh 0.2.2-rc.5 降级 8/8；`evals/probe-ptc-live.mjs`：paste 8/8、inputGap 8/8；当时 0.3.0-rc.2 暂缓（2026-12-15 升级后补测，见下行）；语法 92/92，其余门禁不变 |
| 2026-12-15 | 真实模型缓存/成本实验（按用户指定改 opencode/deepseek-v4.1-flash） | `evals/probe-cache-ab.mjs` 3×3：9/9 pass；dispatcher/hybrid/expand 中位 hit 94.91%/96.13%/97.34%、估算 $0.000940/$0.001155/$0.000853（总约 $0.0121）；expand 无重复步数收益、total token 更高且 fallback 路由无 `toolUpdate` → 保持 opt-in、默认 dispatcher（EVIDENCE §49） |
| 2026-12-15 | S4/全量 oracle 环境清理后复跑 | S4 16/17 PASS + t13 SKIP；全量 40/41 PASS + t13 SKIP；0 FAIL/ENV/dirty，残留窗口/进程 0，tabstate 正常恢复（EVIDENCE §50） |
| 2026-12-15 | 本机 dsh 升级 0.3.0-rc.2：差异审计与基础测试 | rc.1→rc.2 插件依赖契约无行为变化；内置 CUA 改为 `ui-cua.enabled`/profile 迁移（与本插件无交叉）；devDependency 升至 dsh-tools rc.2；离线 37/1182、check 907（语法 92/92）、docs 16、pack 105、verify-runtime 18/18、live-action 33/33；host 探针 restart 12/12、fork 10/10、ptc 8/8；真实模型实验未在 rc.2 重跑（EVIDENCE §51） |
| 2026-12-15 | 官方 CUA vs 本插件实测对比（L1/L2）与重复点击修复 | 新增 `evals/probe-cu-compare.mjs` / `probe-cu-compare-model.mjs` 与 `docs/CU-COMPARE.md`；L1 17×2×3、L2 3×2×3（opencode/deepseek-v4.1-flash）；修复 `cuaDeliver` 对 element_token unverifiable 误做前台重试（`submits=2`/`clicks=2`），D 断言扩展；修复后 L1 定向 3/3、L2 form 插件 1 轮 `submits=1`；语法 97/97，离线 37/1182、docs 16、pack 106（新增 docs/CU-COMPARE.md）（EVIDENCE §52） |
| 2026-12-15 | 对比问题 P2–P5 修复与复验 | P2 区分硬 `delivery_failed` 与 advisory escalation（pressKey 不再假报未送达）；P3 内部输入回读不消费差分基线；P4 PTC 窗口预取去重 + UIA sidecar 持久化（select_text 中位 1633→303.6ms）；P5 visual 夹具可见反馈与恰好一次 oracle；全量 L1 官方 16/17、插件 17/17 PASS，L2 visual 两臂各 3/3 PASS；离线 37 套/1205、语法 97/97、docs 16、pack 106；`probe-uia-text` 8/8（EVIDENCE §53） |
| 2026-12-15 | 0.7.0 发布：npm/tag + web profile 更新 | push main（`7ef6827`）、注解 tag `v0.7.0`、npm publish `dsh-win-computer-use@0.7.0`（106 文件，latest=0.7.0）；web profile 经 `dsh plugin --profile web add` 安装 0.7.0 并重启（备份 `dsh-win-computer-use.0.6.0-kept`）；EVIDENCE §55 |

## 10. 触发条件速查

- **像素路径要常规化** → 先解 A2/A3/A7；否则保持 element 优先。
- **上游 #3586/#3587 落地** → 重评快照 TTL/supersession/suspect。
- **要发布/默认启用 `expand`** → 先按 [DYNAMIC-SURFACE](docs/DYNAMIC-SURFACE.md) 完成真实 dsh 0.3 host 测试与真机缓存测量；默认保持 `dispatcher`。
- **要严格限制子 agent** → 先确认宿主 `tools.restrict()` 是否接受作用域工具名；否则用宿主自己的子 agent 配置。
- **要发布 npm** → 跑 PUBLISH 全量检查（含 `docs:check`），并取得用户“发布”授权。
- **要扩到 macOS/Linux** → 先补目标平台的真机验证与承诺矩阵，不要直接改 README 状态。
- **要新增驱动工具** → 先过 [DRIVER-SDK](docs/DRIVER-SDK.md) §6 的分层/归一化/错误码/测试步骤。
- **要改运行时状态模型、工具清单或拆分大模块** → 先按 [STRUCTURE-REVIEW](docs/STRUCTURE-REVIEW.md) 的阶段顺序、验收与不做清单执行；P0 正确性修复优先于机械重构。
