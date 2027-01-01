# MAINTAINING — 维护者手册

> 目的：让维护者在干净工作区重新开始时，凭本文件 + 仓库内文档获得足够上下文；集中记录项目状态、环境、硬知识、工作约定、部署现实与文档维护规则。
> 读者：本仓库维护者。
> 状态：维护｜最后核对 2027-01-01（当前 main 版本 **0.10.0** 正式版已发布（v0.10.0），对应 dsh 0.4.0-rc.1；离线 45 套/1589 项、语法 130/130、pack 137；全量对比 n=1/n=3 见 EVIDENCE §136；发布门禁与发布记录见 §3.6/§10/EVIDENCE §137；上一正式版 0.9.0，历史 dev 预发布 0.10.0-dev.0）。
> 相关：[docs/README](docs/README.md)（唯一文档索引与事实来源）· [CHANGELOG](CHANGELOG.md) · [docs/EVIDENCE](docs/EVIDENCE.md) · [docs/TESTING](docs/TESTING.md) · [VERIFICATION](VERIFICATION.md) · [PUBLISH](PUBLISH.md) · [ROADMAP](ROADMAP.md)。

## 1. 项目状态

- **名称**：`dsh-win-computer-use`（原名 `dsh-computer-use`，2026-11-10 更名）。
- **定位**：Windows-first Computer Use 插件，DeepSeek Harness（dsh）的桌面操作层；个人项目，MIT。
- **仓库**：`github.com/orangeofcarl0-sys/dsh-win-computer-use`，默认分支 `main`；由 `988hj7tczd-oss/dsh-computer-use` @ `07477f4`（MIT）派生并独立维护。
- **当前正式版（latest）**：`v0.9.0`（2026-12-17；npm `dsh-win-computer-use@0.9.0`，注解 tag `v0.9.0`）。0.9.0 内容：dsh 0.3.0-rc.3 官方 CU 兼容、`autonomy.approvalTimeoutMs`、全局输入安全锁存与清理语义、C28 残余延迟优化、C23 主路由探针，以及 2026-12-17 对比测试重跑与复杂综合任务对比扩展。
- **当前 main 版本（2026-12-27–2027-01-01 收口）**：**`0.10.0`**（正式版已发布（v0.10.0）；对应 dsh `0.4.0-rc.1`；Fast Mode 2.0、语义 UIA 模式、抢占策略、S4 双 Profile 与修复、PTC 延迟优化与只读 warm、架构守门；全量对比见 EVIDENCE §136，发布门禁/记录见 §137）。
- **历史 dev 预发布**：`v0.10.0-dev.0`（2026-12-24；版本准备提交 `e0d5f5f`；注解 tag `v0.10.0-dev.0`；npm dist-tag `dev`；对应 dsh `0.4.0-alpha.1`）。内容：合并 `005d2c9`（官方 CU 0.4 吸收、systemInput/严格失败/PTC normalized/键名规范化/外部输入探针、alpha.1 迁移与对比复跑）及 0.9.0 后未发布能力；dev 门禁 `check` 907、`test` 42/1507、`pack` 129、`release-live` 81/81、CLI `verify-runtime` 18/18（EVIDENCE §80）；`latest` 保持 0.9.0，正式版仅在 dsh rc 版本发布；未部署 web profile。
- **上一发布版本**：`v0.8.0`（2026-12-15；tag `v0.8.0` 指向 `c04401b`；发布后记录 `76c8db0`）。0.8.0 内容：默认路径持久 MCP/PowerShell sidecar 优化、生命周期/状态隔离复审修复、A22 `selectText` 策略与密码硬化、文档体系重写与对比统计。
- **0.9.0 发布内容（当前工作树干净，位于 `v0.9.0`）**：
  - dsh 0.3.0-rc.3 兼容/加固：官方 provider 冲突提示与关闭指引；`autonomy.approvalTimeoutMs`（`ASK_TIMED_OUT` fail-closed 不缓存）；全局输入安全锁存与清理语义（privateDrag/background-input/nativeDialogs）；持久 MCP/sidecar 空闲 unref/在途 ref。
  - C28 残余延迟：进程级 driverAccess 缓存/观察并行/密码 sidecar ready 预热；PTC 显式 windowId+新鲜快照直通；auto/background 非前台点击不滑行。
  - C23 主路由探针（`probe-cache-ab.mjs` 支持 official/多模型/轻重任务/wire 捕获；1 轮 smoke 因 API QUOTA ENV，正式矩阵延期）与 2026-12-17 对比扩展：L1 插件 17/17、官方 15/17（WPF 已知限制/环境）；L2 默认三任务双臂 9/9；复杂任务 `workflow`/`formflow`/`dualwin` 双臂各 9/9（总 wall −56.3%、总 token −58.8%；EVIDENCE §66/§67）。
  - 状态：`v0.9.0` 已 tag/push/npm publish 并部署到 web profile；`package.json` 版本为 `0.9.0`；发布前门禁见 EVIDENCE §69。

- **工具面**：25 工具 = 24 桌面能力 + 1 dispatcher；默认 `dispatcher` 可见 2 / 隐藏 23；`hybrid` 可见 7 / 隐藏 18；`expand`（实验，dsh 0.3+）初始 2 / 隐藏 23，按组 per-Agent 追加；`ptcBridge:on` 时 PTC preset 额外有 `computer_cua`（默认 off）。
- **安全姿态**：无感自治——零审批、零打断；凭据硬保护是唯一内容级硬拒绝；极危只注记。
- **测试/验证基线（2026-12-17 0.9.0 发布前门禁，bump 提交 `99d4351`，EVIDENCE §69）**：`npm test` 37 套 / **1273** 项 / 0 失败；`npm run check` 通过（语法 **100/100** + `docs:check` 16 项 + tasks 校验 **907 项**）；`npm pack --dry-run --json` **108 文件**；dsh 0.3.0-rc.3 真机/全量：`verify-runtime` 18/18（MCP+CLI）、`live-action` 33/33、`probe-safety-runtime` 13/13、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13、全量 oracle 40/41 + t13 SKIP、S4 16/17 + t13 SKIP、perf 72/72（default/ablation ×3，cleanupFailures=0）；2026-12-17 对比测试重跑（dsh 0.3.0-rc.3，运行时基线 `4b87562`）：插件 L1 17/17、官方 15/17（WPF `background_click` 已知限制 + `show_activate` 环境），L2 双臂 9/9；复杂综合任务 workflow/formflow/dualwin 两臂各 9/9 PASS（总 wall 1,410.6s→616.4s、总 token 4,333,116→1,786,522）；C23 官方主路由 smoke 因 QUOTA ENV（用户决定延期，EVIDENCE §65）；详见 EVIDENCE §63–§69 与 [VERIFICATION](VERIFICATION.md) §1.7。
- **部署**：web profile 已安装 0.9.0（备份 `dsh-win-computer-use.0.8.0-kept`；更早 0.7.0/0.6.0 备份保留）并重启（3080 监听），会话内冒烟待用户侧执行。详见 [PUBLISH](PUBLISH.md) §10。

## 2. 环境

| 项 | 值 |
|---|---|
| 工作副本 | `<repo>`（Git 仓库，分支 `main`） |
| cua-driver | `C:\Users\<user>\.cua-driver\packages\current\cua-driver.exe`（默认 **0.87.0**，2026-12-29 起；兼容基线 0.52.13 与历史基线 0.23.2 在 `packages/releases/`；daemon 由 `autostart kick` 的 `serve` 持有；Windows 0.52+ 默认走 `mcp --socket` 持久 transport，旧驱动/初始化失败回退 CLI） |
| dsh | 全局 `0.4.0-alpha.1`（自带 `@deepseek-ai/dsh-tools 0.4.0-alpha.1` / `schemastery 3.20.2-alpha.3`）；兼容范围 `>=0.2.2-rc.1 <0.4.0-0 \|\| >=0.4.0-alpha.1 <0.5.0-0` |
| 重启 harness | 本机脚本（不入库）；把当前 boot 的 tokened URL 落盘 |
| URL/token | `~/.dsh/web-latest.log` 最后一条 |
| 模型通道 | `~/.dsh/settings.yaml`：`agent-default-model` 可指向 `opencode-go / deepseek-v4.1-flash / high`；`llm-pi-ai.providers.opencode-go` 需 `baseURL=https://opencode.ai/zen/go/v1` + 请求头 `x-opencode-session` |
| 凭据 | `~/.dsh/.credentials.yaml`（`OPENCODE_GO_API_KEY` 可能过期 401；默认 DeepSeek 通道可用或余额耗尽）；GLM 兜底需 `ZHIPU_API_KEY`（当前未配） |
| eval 沙箱 | `%USERPROFILE%\.dsh\s4-evals\<taskId>\`（历史命名，冻结） |
| 测试临时产物 | `.dsh-test/`、`evals/headless-runs/`、`evals/verify-runs/`、`evals/mutation-runs/`（gitignore）；一次性报告优先写 `%TEMP%` |
| 一次性探针 | 工作区 `_probe-*.yml`、`_parity-*.mjs`、`_tool-surface.mjs`（不入库） |

**不要**把 key、token、实验产物写进仓库。模型通道的 key 只从本地配置读取，测试脚本不打印。

### 2.1 cua-driver 升级 / 回退

```powershell
# 安装指定版本（官方 installer；版本 pin 走环境变量）
$env:CUA_DRIVER_RS_VERSION = "0.87.0"
powershell -NoProfile -ExecutionPolicy Bypass -File <install.ps1>

# installer 若在临时目录清理阶段中止：版本目录已装好，手动完成切换
cua-driver stop
# current 是 junction：先删链接，再指向新版本（不要删 releases 目录）
cmd /c rmdir "$env:USERPROFILE\.cua-driver\packages\current"
cmd /c mklink /J "$env:USERPROFILE\.cua-driver\packages\current" `
  "$env:USERPROFILE\.cua-driver\packages\releases\0.87.0-x86_64-pc-windows-msvc"
cua-driver autostart kick
```

- **CLI 与 daemon 必须一起升级**；contract 不匹配会明确报 `contract version X does not match SDK Y`，插件给同步升级指引。
- 升级后顺序：`cua-driver --version` → `cua-driver status` → `cua-driver doctor` → `node verify-runtime.mjs`（MCP）→ `CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` → `node evals/probe-driver-shape.mjs` → `probe-modifier` / `probe-combo-foreground` / `probe-private-drag` / `probe-from-zoom` / `probe-native-freshness` → t11/t14/t15/t17。
- 回退：把 `current` junction 指回 `releases/0.52.13-x86_64-pc-windows-msvc`（兼容基线；更早可指回 `releases/0.23.2-x86_64-pc-windows-msvc`），再 `stop --expected-pid <精确 PID>` + `autostart kick`。
- 插件侧回退：配置 `driverProfile: legacy`（不发 `tree_format`、私有 modifier drag）；原生 drag 异常时 `dragEngine: private`；`CUA_DRIVER_TRANSPORT=cli` 强制旧 CLI 路径。
- 每个版本目录不可变；不要覆盖 `releases/<version>/`，也不要把测量产物提交。

### 2.2 dsh 升级 / 回退

- 兼容基线以 `tests/docs.facts.json`、`docs/COMPATIBILITY.md` 与 `package.json` 的 `peerDependencies`/`engines` 为准；devDependency 固定实测版本（当前 `@deepseek-ai/dsh-tools 0.4.0-alpha.1`、`schemastery 3.20.2-alpha.3`）。
- 升级后至少跑：`npm test`、`npm run check`、`node evals/release-live.mjs`（聚合 runtime/features/safety/notepad；兼容入口 `verify-runtime`/`live-action.e2e`/`probe-safety-runtime` 仍可用）、`CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs`、`node evals/probe-expand-host.mjs --mode restart|fork|ptc|rc3|task`（dsh 0.3/0.4）；0.2.2 降级路径需在隔离临时安装上跑 `--mode downgrade`。
- 分层门禁（2026-12-29 起）：日常 `npm run gate:pr`（离线并行 + pack，不占桌面）；Windows 专用交互式测试会话上 `npm run gate:merge`（release-live 81 + CLI runtime 18 + gate-core 16 oracle + perf default 1 轮/敏感 3 轮；约 8–11 min）；夜间 `npm run gate:nightly -- --day A|B|C`；正式发布 `npm run gate:release` 并仍按 `PUBLISH.md` §3 与用户授权。真机门禁需无用户 Notepad、driver daemon running，`evals/gate.mjs` 自动加 `%TEMP%/dsh-desktop-eval.lock` 桌面锁并预检。
- 0.3 的 `AgentToolRegistry`/`ctx.tools.include`/`toolHistory` 与 0.2.2 的 `{ when }` 门控都要保留兼容；内置官方 CUA 的迁移（`ui-cua.enabled`/profile 迁移）与本插件无 API 交叉。
- dsh 0.3.0-rc.3 已发布并升级：官方 `ui-cua`/`offerSkill` 默认开启、first-use/`approvalTimeoutMs`、Windows held-input 修复、Chat 预设仅 `web_search`/`web_fetch`；本插件兼容/吸收与真机/全量验证见 ROADMAP C29、EVIDENCE §63（含持久 MCP/sidecar 空闲 unref/在途 ref 修复 rc.3 headless 自然退出）；注意同时启用两套官方/本插件共享桌面，以及 Chat 模式会过滤本插件工具。
- dsh 0.4.0-alpha.1 已升级（2026-12-24 本机核对并迁移工作树）：Cordis 4.2.2-alpha.3（关联服务键 `:`、事件选项对象）、subagent 移除 `outputSchema`/`structured`、Session/workspace/fork 与 PTC 沙箱变更；官方 CU `relative`→`normalized`、`moveBy`、系统输入默认开启/审批/`simulateUserInput`、animations 暂停态、MCP 严格 elicitation 并重建 helper。兼容范围显式增加 `>=0.4.0-alpha.1 <0.5.0-0`，devDependencies 升至 `dsh-tools 0.4.0-alpha.1` / `schemastery 3.20.2-alpha.3`；`lib/task.js` 解析 alpha 最终文本 JSON，新增 T11 与 host task 探针；官方对比探针改 `normalized:true`。基础验证：离线 41/1443、check 907、pack 127、release-live 81/81、CLI runtime 18/18、host 探针 12/12 / 10/10 / 8/8 / 13/13 / 6/6（EVIDENCE §77）；随后 systemInput/严格失败/PTC normalized/键名规范化/外部输入探针：离线 42/1507、语法 123/123、pack 129、release-live 81/81、CLI 18/18、host 探针全过、外部输入 3 轮（EVIDENCE §78）；rc.5 历史核对见 §76。现有 web profile 旧 0.9.0 副本因旧 engines 被 alpha 宿主跳过，未改用户 profile；全局 `dsh-permission-presets` 既有 WSL bash 本地补丁保留（备份 `.bak-20261224-133504`），未改动。

## 3. 硬知识（实验实证，勿凭直觉推翻）

### 3.1 坐标空间

- `computer_click(x,y)` = **窗口矩形左上角为原点的物理像素**（= 窗口截图空间）。2026-09-16 自绘探针逐点最小二乘，残差 ≤0.55px。
- 驱动元素 `frame` / sidecar rect = **屏幕物理像素**（A6 复核：标题栏 y=806 vs 窗口原点 y=780）。
- 截图 = 窗口 `bounds` 的 **1:1 物理像素裁剪**（同窗口 1906×1166 == 截图 1906×1166）→ `screenOrigin = bounds.x/y`。
- observe 输出时减去 `screenOrigin`，元素坐标进入点击空间；快照内部保留原始屏幕坐标给密码标记。
- `screen_zoom`：驱动对裁剪做约 **1.2× 上采样**，裁剪宽 ≤500px；`scale` 必须用驱动返回图尺寸算，不能用 attachments 归一化尺寸。
- **A7**：驱动 0.23.2 文档契约与实测在混合 DPI 下有矛盾；screen/bounds-local/client-local 三假设均有反例。结论：element 路径可靠，像素路径 best-effort；不要写“零标定命中”。

### 3.2 Windows 输入通道

- 经典 Win32（regedit）：`ctrl+f` 3/3 送达。
- WinUI3（Win11 记事本）：`hotkey` 有两种失败——UIA 加速器扫描 **4s 超时**（稳定复现，9/10）和 `could not find a UIA AcceleratorKey`（命令在关闭菜单里）；`press_key` 静默不达（`effect:unverifiable`）；`invoke_menu` 报 `menu_path_unavailable`。
- 替代路径：**点控件（element 编号）** 是可靠通道；保存类操作先点菜单栏项，再观察弹出菜单点具体项。
- 组合键必须前台注入：后台 synthetic 不更新 OS 修饰键状态，`Ctrl+V` 只落 `v`；插件自动前台并恢复原前台。
- 不要把原始引擎错误（尤其 `get_window_state` 建议）直接抛给模型。
- 0.52.13 的 pressKey 可返回 `effect:"unverifiable"` + `escalation.reason:"delivery_failed"`：这是“已 PostMessage 但未验证”的 advisory escalation，不是硬失败；`lib/classify.js` 已区分，不要改回按 `delivery_failed` 判硬失败。

### 3.3 密码框结构位

- 经典 Win32 `ES_PASSWORD` 在两种 UIA 客户端都映射 `IsPassword=false`；样式位才是系统真值（上游 #3576）。
- Windows sidecar 用 `NativeWindowHandle` + `GetWindowLongW` 读样式位；坐标与驱动 frame 同为屏幕 px，**直接匹配**。
- 旧实现按“窗口本地 + 原点换算”标记，实测标错相邻元素；0.5.3 已改为屏幕坐标直配。
- 误差方向安全：坐标错配只会漏标，不会误标；漏标时启发式接管。
- 密码硬拒只在 `element` 模式生效；坐标输入无法预知目标。
- 密码扫描现为持久 sidecar（`tools/uia-password-scan.ps1`，启动 ready + 逐行 JSON + 一次 `Add-Type`）；失败/超时返回 `null` 降级启发式；`apply`/`computer_stop`/卸载必须清理（`lib/lifecycle.js`）。不要假设每次扫描都新 spawn；也不要把 sidecar 清理遗漏当无害残留。

### 3.4 完整性级别与清理

- 0.23.2（当时）清单为 `requireAdministrator` → daemon High IL；**0.52.13 清单实测为 `asInvoker`**（2026-11-22 PE 复核：全二进制仅一处 `requestedExecutionLevel`；见 [docs/EVIDENCE](docs/EVIDENCE.md) §3）——daemon 是否 High 取决于启动方式，不是主 CLI 清单强制；`app_launch` 子进程 IL 取决于驱动/启动路径（0.52.13 实测 PowerShell 为 Medium；对照：同一 shell `Start-Process notepad` 也为 Medium）。
- 驱动**能**操作自己启动的 High IL 窗口（提权记事本 `computer_type` 成功且 confirmed）；非提权客户端**清不掉**（UIPI 拒绝 taskkill/Stop-Process/WM_CLOSE）。
- WinUI 目标上 `alt+f4` 撞 #3908、`invoke_menu` 不可用 → 只能人工收尾。
- 测试/评测优先操作已在运行的普通应用；`app_launch` 任务接受人工关闭成本。
- 清理一律按精确 HWND/PID/标题归属；**绝不按进程名杀**。

### 3.5 dsh 工具注册与事件

- **必须用 `defineTool()` 的返回值注册**。它把作者面 schema 投影成宿主强制子集；直接传原始字面量会被 `assertSupportedJsonSchema` 拒绝 → **整棵插件树加载失败**（离线假注册表不校验，所以必须真机探针）。
- **不要订阅 waterfall 事件做观测**。`tools/post-execute` 是 cordis waterfall，监听器不调用 `next()` 就返回 undefined，注册表读 `decision.kind` 崩 → 每次工具调用都失败。仅观测挂 `tools/result`。
- 宿主参数表编译后不含 `additionalProperties`；写错的参数名会被静默丢弃。插件在 `wrap()` 单点拒绝未知参数。
- 宿主对工具输出严格校验（`additionalProperties:false`）；返回字段必须在 output schema 声明，降级路径也不例外。
- 依赖：`dsh-tools`/`schemastery` 放 peerDependencies，devDependencies 固定实测版本；不要把宿主包放进 dependencies。
- dsh 0.3 的 `ctx.tools.register()` 不再接受 `{ when }`：`computer_cua` 走 `AgentToolRegistry` + `ctx.tools.include()`，在 `agent/created` 与 `session/event: agent-preset/selected` 时按 `agentPresets.composedPreset()` 增删；0.2.2 继续使用 `{ when }`。`surfaceMode=expand` 也依赖 0.3 的 `AgentToolRegistry`/`ToolStep`/`tool-addition`；0.2.2 必须 warning + 降级 `dispatcher`，不要复活旧全局动态兜底。
- 工具面在稳定模式下会话内不变（prompt cache 约束）；`expand` 是按 Agent append-only 的 opt-in 实验面，不回退成默认。

### 3.6 子 agent 能力

- `ctx.subagents.startActivation(spec)` 使用**扁平 spec**：`{ provider, label, prompt, parent, signal, delivery:'caller', maxDepth, outputSchema, agentOptions }`。0.2.2-rc.2 类型声明写成嵌套 `request`，运行时读扁平字段——以运行时为准；`list()` 在 rc.2 运行时也不存在，provider 用 `getProvider` 探测。
- `outputSchema`/`maxDepth` 在 spawn-in-process provider 上可用；降级阶梯：全量 → 去 `outputSchema` → 报错。
- 每次降级/成功都要把**权限后果**写进回执（“子 agent 拥有与父会话同级的能力”）；0.2.2 即使全量成功也要写，因为它没有工具限制参数。
- 子 agent 默认不能再派生：`maxDepth=1`；工具集由宿主 Preset 决定，插件不维护白名单。

### 3.7 PowerShell / Windows 脚本

- PowerShell 5.1 把无 BOM 脚本按 ANSI 解析：`.ps1` 必须 **ASCII-only**，中文用码点构造。
- `TEMP=C:\Windows\TEMP` 时 `Add-Type -TypeDefinition` 可能报“未能找到源文件 …*.cs”；跑 `evals/` 前把 `TEMP`/`TMP` 指到 `%LOCALAPPDATA%\Temp`。
- 变量大小写不敏感，注意遮蔽；单元素数组会被解包，解析时做 `Array.isArray` 防御。
- sidecar 由 node 派生，继承 DPI 感知，返回物理 px；bash 直跑探针可能得逻辑 px，仅影响独立实验。
- 运行时 spawn 用固定 argv、`shell:false`、`windowsHide:true`；不要拼命令串；`DSH_POWERSHELL` 可覆盖解释器。
- 持久 sidecar 协议（`lib/sidecar.js`）：ready 信号 + 逐行 JSON；必须管理启动 token/代际（gen/proc/timer/finish）、`stop` 结算 pending start 并拒绝 inflight/queue、`request(...,{timeoutFromEnqueue:true})` 入队 deadline；ready 前非 JSON 走 reset/kill 旧子进程；超时/坏响应可恢复。改协议时先补 `tests/sidecar.test.mjs` 的 S13–S20 与 `tests/posture.smoke.mjs` H4f。

### 3.8 Node / 测试

- Windows 上动态 `import()` 必须用 `pathToFileURL()`（绝对路径 `F:\...` 会被 ESM 拒绝）。
- `npm test` 用 `&&` 串联；必须看 `$?`，不能只 grep 输出。
- 工作副本放 `.dsh-test/`（已 gitignore）；测试结束清理。
- 驱动 daemon 偶发挂死/静默退出：重启 daemon 后复跑，先排除环境态再改代码。
- `npm run check` 现在包含 `tests/syntax.check.mjs` + `tests/docs.check.mjs` + `tests/tasks.check.mjs`；文档漂移、任务计数/AC2/coverage 引用漂移都会以 file:line 报错。
- 新增测试文件（lib/模块或 evals 探针）要同步 `tests/syntax.check.mjs` 的 `extraFiles`（如适用）与 `tests/docs.facts.json` 的 `syntaxFiles`。
- 对比/性能探针若创建持久 MCP transport，结束时必须 `stopDefaultTransport()`，否则 Node 命令会被子进程挂住。
- 发布前真机聚合入口是 `evals/release-live.mjs`（共享 release-fixture + 单一插件/驱动进程，阶段间控制文件 reset；`--phases`/`--rounds`/`--out`）；旧 `verify-runtime.mjs`、`evals/probe-safety-runtime.mjs`、`evals/probe-features-live.mjs`、`tests/live-action.e2e.mjs` 保留兼容封装。`verify-oracles` 全量运行自动输出 `阶段汇总`（含 S4），发布门禁不再重复跑 `--stage S4`。

### 3.9 记事本清理

- Win11 记事本单进程多窗口/多标签，进程可能同时持有用户未保存文档；**绝不按进程名杀**。
- WM_CLOSE 会先弹“另存为”，该对话框 UIA 子树可能为空；无人值守时比不清理更危险。
- UIA “关闭标签页” `Invoke` 实测 no-op（#3908 同源）。
- `Start-Process -PassThru` 的 pid 是启动器，可能已退出；据此判断“已关闭”是假阳性。
- 结论：测试只报告残留标签，人工关闭；`live-action.e2e` 用唯一命名临时文件 + 标题匹配；需要自动收尾时仅按精确 HWND 用 UIA `WindowPattern.Close` 并复核 0 残留。
- 新 HWND 不等于干净窗口：Win11 会把 `TabState/*.bin` 恢复进新窗口；`Open/Close-TestNotepad` 必须按 UIA `TabItem` 校验精确 ExpectedTabs、无 modified/unknown；不安全就 fail closed/留窗。
- 运行 GUI eval 前先确认 Notepad 没有用户标签；标签白名单会拒绝污染窗口，但那只保护数据，不会让任务通过。

### 3.10 缓存与工具面

- 2026-11-09 opencode/deepseek-v4.1-flash 实测：稳定 dispatcher 重复 99.5%、首 tool_call 后 92.1%、第二次后 85.4%；tools 变化首击 0–18%。
- 因此：不要在会话中途注册/注销工具；不要复活 dynamic/lazy search；`hybrid` 也只是“更少隐藏”，可见面仍需稳定。
- 2026-12-15 真实模型 3×3 实验（`opencode-go/deepseek-v4.1-flash`，opencode 回退路由）：dispatcher/hybrid/expand 9/9 pass；中位 cache hit 94.91%/96.13%/97.34%；expand 无重复步数收益且 total token 更高，且该路由无 `toolUpdate` 声明 → 继续 opt-in、默认 `dispatcher`；DeepSeek 官方 `deepseek-flash` addition-only 主路由与 `deepseek-v4-pro` 对照未取得有效模型结果（2026-12-16 1 轮 smoke 因 API `QUOTA: Insufficient Balance` ENV，EVIDENCE §65）。
- `catalog` 是文本签名，复杂参数先查签名；必要时 system prompt 给示例。

### 3.11 持久进程与状态隔离（2026-12-15 复审硬知识）

- 所有会话状态在 `lib/runtimeState.js`：`WeakMap<Agent, RuntimeState>` + `AsyncLocalStorage`；无上下文只读 `defaultRuntime`。**不要新增模块级会话可变状态**；`lastClickTarget` 已在 per-Agent 状态内，不要再引入 `lastActive` 式“上一个 Agent”回退。
- 请求内共享状态放中性 `lib/request-scope.js`（`runWithRequestScope`/`scopeLookup`/`invalidateRequestScope`/`withPrefetchedWindows`）；只活一次调用、无跨调用缓存、launch 后失效；低层 `observe` 不依赖 `ptc`。
- 持久 helper 清单一律走 `lib/lifecycle.js`：`resetSessionForApply`（apply 换代 + 停上一轮 helper）、`disposePluginResources`（卸载；`ctx.effect` 不存在时安全跳过）、`stopPersistentHelpers`、`stopSidecarHelpers`、`stopDriverTransport`。新增持久子进程必须接入这里并有 stop/restart/卸载断言。
- `computer_stop` 先经 transport 发 `end_session`，再由 `ops` 调 `stopDriverTransport`；`computer_resume` 重建会话/transport。不要绕过顺序。
- MCP transport（`lib/driver/transport.js`）：初始化失败/旧驱动自动回退 CLI 并记忆；显式 stop 的错误带 `stopped` 且**不**触发 CLI 回退/不置 disabled；重置子进程需清理 start timer、结算 pending start、generation 保护；`mode` getter 反映回退。`CUA_SESSION` 默认 `dsh-win-computer-use-<pid>`，避免 0.52.13 MCP lease 与固定旧标签冲突。
- 密码扫描/scroll/text 持久 sidecar 失败时按降级处理（`null`/结构化错误），不得让测试或宿主挂起；每轮验证后确认无残留 helper/MCP/sidecar 进程。

## 4. 工作约定

1. **spec 先行**：详细推演 → 规范落文档（背景/目标/规格/AC/风险/分歧/审计）→ 分歧点用 AskUserQuestion → 拍板后逐阶段实现，每阶段审计测试。
2. **结构直接简洁，严禁兼容层**；重构零行为变化需机械验证（parity/JSON diff）。唯一的兼容层是 `lib/driver/`（驱动版本差异），不要为业务动作写第二套语义。
3. **测量驱动**：方案先实验；被数据否决的果断放弃（SoM、双原点、坐标三假设、动态工具面）。不要凭直觉复活。
4. **权限面诚实**：PERMISSIONS / summary / 矩阵与实现一致；条件性网络不能写成“无网络”。
5. **发布 gated**：push/tag/npm/部署切换只在用户明确授权时执行；本地提交自主；0.9.0 正式版已按用户明确“发布”授权完成 tag/npm publish/部署；0.10.0-dev.0 按用户 2026-12-24 授权合并并发布 dev 预发布（tag/npm `dev`），未部署；正式版仅在 dsh rc 版本发布。
6. **文档中文**；提交信息中文一句话（版本 + 主题）；LF/CRLF 警告忽略。
7. **真值/实验产物不进仓库**：报告、探针、截图、`dsv4fv-exp/` 一律工作区/`%TEMP%`；仓库只进脚本与文档。
8. **测试窗口用完即清**：探针自带超时自关 + 脚本末尾清理 + 复核残留；清理按**标题/HWND**匹配，绝不按进程名。
9. **验证看退出码**：`npm test; echo $?` 或 `set -e`；`tail`/grep 会掩盖失败。
10. **禁止在 bash 命令里用反引号**（含内联 `node -e`）：反引号先被 shell 展开，会静默吞掉 Markdown/代码片段。写文件用编辑工具；必须内联时用 heredoc + 引号且内容不放反引号。

## 5. 部署现实

- **web profile 是拷贝，不是链接**：发布 tag 不会自动进入用户 harness；必须重新安装/链接并重启。
- 当前：`~/.dsh/profiles/web/node_modules/dsh-win-computer-use` = **0.9.0**（2026-12-17 经 `dsh plugin --profile web add` 安装并重启；备份 `dsh-win-computer-use.0.8.0-kept`；更早 `0.7.0-kept`/`0.6.0-kept` 保留）；旧 `dsh-computer-use` 0.5.6 已移除，`dsh-computer-use.0.5.5-kept` 保留为备份。
- 切换版本：用新名重装/改目录名 → 重启 harness → 会话内 `computer_do(action="status")` 冒烟（期望 dispatcher / 2 可见 / 21 隐藏）→ 一次 `screen_observe`。
- **headless 探针通道**（不影响 web 客户端）：
  - `~/.dsh/profiles/headless/node_modules/dsh-win-computer-use` 建 junction → 本仓库。
  - overlay：仓库内 `evals/headless-patch.yml`（推荐；启用 `credentials` + insert 本插件）或工作区 `_probe-win-cu-deepseek.yml`；模型走 dsh 默认 `deepseek-official/deepseek-flash`。
  - **headless 默认禁用 `credentials`**；不启用会报 `MISSING_CREDENTIAL`，这不是插件加载错误。
  - 用法：`dsh --profile headless --patch "<repo>/evals/headless-patch.yml" --permission-mode read-only --approval-policy never "<任务>"`；headless 是“答一个任务即退出”的 profile。
  - eval headless 直跑：`node evals/headless-run.mjs --stage S1 --timeout-min 10`（日志在 `evals/headless-runs/`，gitignore）；旧 `--tier smoke` 仍可用。
- npm 已发布 `dsh-win-computer-use@0.9.0`；`dsh plugin add dsh-win-computer-use` 可用（需宿主支持）。
- CI：Ubuntu Actions 跑 `npm ci` + `npm run check` + `npm test`；Windows self-hosted 为手动 workflow（同一套 + `verify-runtime`，exit 2 记 ENV；可选 safety/scroll/ops/modifier-drop/launch probes）。两个 workflow 都已在 `origin/main`；**Windows self-hosted 从未运行**，需要 runner + 人工 `workflow_dispatch`。Ubuntu `npm test` 在 0.5.8 后因平台守卫失败，2026-11-20 已修；此后连续 success（截至 2026-11-22 已核 run 44956657353 / `1505db6`）。
- 详细步骤与发布记录见 [PUBLISH](PUBLISH.md) §6/§10。

## 6. 已知缺口

> 这些是当前真实状态。要么修代码，要么在文档中保留限制；不要写成“已支持”。

缺口清单**统一维护在 [ARCHITECTURE](docs/ARCHITECTURE.md) §15**（A7 像素落点、A8 drag/modifier、A10 native observe freshness、A11 手势原语、A12–A19 动作/观察/拖拽/启动/后台输入边界、G6 平台、G7 部署；A22 已于 2026-12-15 修复关闭，见 EVIDENCE §60）；解除阻塞后先在 §15 删行，再同步 [VERIFICATION](VERIFICATION.md) 与 [docs/EVIDENCE](docs/EVIDENCE.md)。当前未验证项另见 [VERIFICATION](VERIFICATION.md) §5；无法证明的能力不入 pass，见 [evals/BLOCKED](evals/BLOCKED.md)。

## 7. 待办

| 优先级 | 事项 |
|---|---|
| P1 | web profile 已安装 0.9.0（备份 `dsh-win-computer-use.0.8.0-kept`）并重启（3080 监听）；会话内 `computer_do(status)` / `screen_observe` 冒烟待用户侧执行 |
| P1 | 0.9.0 已发布（tag `v0.9.0`，EVIDENCE §69）；后续改动按 [PUBLISH](PUBLISH.md) 做新版本 bump、干净提交门禁并取得用户“发布”授权 |
| P2 | AC6 长任务 5 轮（t01/t05 已完成；t11/t14/t15 待空闲桌面/模型额度）；C23 官方主路由需账户余额后重跑 smoke/正式矩阵（用户 2026-12-16 决定暂时延期） |
| P2 | 真实模型 `deepseek-flash` addition-only 主路由与 `deepseek-v4-pro` 对照（`expand` 保持 opt-in；opencode 回退路由 3×3 已完成） |
| P2 | daemon 提权/清理问题（#3607 上游已关闭）；0.52.13 实测 PowerShell 子进程 Medium，按实际 IL 判断 |
| P2 | #3908 WinUI3 实战影响面；把“路径受阻→改点控件”写进提示层 |
| P3 | macOS 回归；Linux 不在承诺范围 |
| P3 | 驱动库存候补（`browser_*`、`set_window_frame`、trajectory…） |
| P3 | 独立观察者裁决（原 S3b；需 ZHIPU key 或 dsv4fv 文本修复） |
| P3 | awesome-dsh-plugin 收录提交（草稿见 [PUBLISH](PUBLISH.md) §8） |
| P3 | 0.4.0-alpha.1 上重跑真实模型 Web PTC 四阶段探针（`probe-ptc-web.mjs`） |

## 8. 文档维护规则

**唯一文档索引与事实来源是 [docs/README](docs/README.md)**：每类事实只有一个权威来源，其他文档只引用、不复制易漂移细节；文档开头统一用引用块写清目的、读者、状态（当前/维护/内部｜最后核对日期）与相关文档。修改文档时按以下规则同步：

| 改动 | 必须同步 |
|---|---|
| 工具名/参数/默认值/输出 schema/可见性 | `docs/TOOLS.md`、`docs/ARCHITECTURE.md` 组计数、`CHANGELOG.md`、`tests/docs.facts.json`（`toolCount`/`dispatcherHidden`/`hybridHidden`）；跑 `schema.conformance`/`dispatcher.test`/`tool-catalog.test`；`npm run docs:check` |
| Config 键/默认值/环境变量 | `lib/config.js`、`docs/CONFIGURATION.md`、`tests/docs.facts.json` 的 `configKeys`、`tests/config.plumbing.mjs`（当前 41 项断言覆盖 38 个顶层键，含嵌套 `autonomy.approvalTimeoutMs` 与 `autonomy.systemInput` 哨兵） |
| 错误码/回执语义 | `docs/ERRORS.md`、`docs/TROUBLESHOOTING.md`、`docs/RUNTIME-PIPELINE.md` §8；`tests/docs.check.mjs` 会校验插件方括号码覆盖 |
| 权限面（spawn/网络/env/文件/生命周期） | `PERMISSIONS.md`、`package.json dsh.permissions`、`docs/SECURITY.md`、`docs/store-evidence.md` |
| 发布文件/版本/依赖/部署 | `package.json files`、`docs/store-evidence.md` §4 清单、`tests/docs.facts.json`（`packFiles`）、`tests/package-manifest.test.mjs`、`docs/COMPATIBILITY.md`、`PUBLISH.md`（含发布记录） |
| 测试数/runtime 数/pack 数/工具与配置总数 | 先改 `tests/docs.facts.json`（唯一事实源），再同步 `VERIFICATION.md`、`docs/TESTING.md`、`docs/store-evidence.md`、`README.md`（涉及处）与 `ROADMAP.md` |
| 评测任务/阶段/变体/覆盖矩阵 | `evals/tasks/*.md` 的 `stages`/`isolation`/`ac2`/`app`/`hotspot`/`variants`、`tests/tasks.check.mjs`、`evals/README.md`（保留 `S1 10 / S2 5 / S3 26 / S4 17`、`成员合计 **58**`、`唯一任务 **41**`、`simulate/ 40 个` 等受检字符串）、`docs/TESTING.md`、`ROADMAP.md`、`tests/docs.facts.json` |
| 历史运行/探针结果/一次性结论 | 只追加 `docs/EVIDENCE.md`（保留日期、环境、失败样本）；当前参考文档不写日期化步数；旧读数被新版本推翻时在新日期节说明，不回溯改写旧结果 |
| 版本状态/发布记录/部署状态 | `CHANGELOG.md`、`PUBLISH.md`、`ROADMAP.md`、`MAINTAINING.md`、`README.md`；以 npm registry、Git tag/commit 与 web profile 实际状态为准；未发布工作树必须明确标注 |

补充约定：

1. **当前 vs 历史**：当前参考文档只写“现在为真”；逐轮步数、探针输出、一次性结论进 [docs/EVIDENCE](docs/EVIDENCE.md)；版本历史进 [CHANGELOG](CHANGELOG.md)。
2. **证据等级**：`已实测`（真机/真实驱动）、`仅离线`（单测/桩）、`未验证`、`预期`（按发布说明/代码路径推断）。不把“代码存在”写成“已支持”，不把 `BLOCKED`/`SKIP`/`ENV`/`dirty` 写成 pass。
3. **数字规则**：当前文档不写未标注历史的旧数字；`docs:check` 拦截过期模式（隐藏数、旧测试数、旧文件数、旧 Config 数等）。历史数字只在含“当时/历史/EVIDENCE/CHANGELOG”的上下文中保留。
4. **链接规则**：发布包内文档（`README.md`、`VERIFICATION.md`、`PERMISSIONS.md`、`docs/**`）只能相对链接到发布包内文件；指向 `MAINTAINING.md`、`ROADMAP.md`、`PUBLISH.md`、`CHANGELOG.md`、`evals/` 时必须用 GitHub 绝对 URL（`https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/...`）。非发布包文档（本文件、`PUBLISH.md`、`ROADMAP.md`、`evals/README.md`）用相对链接。
5. **标题结构**：一篇一个 H1；H2 为 `## N. 标题`；H3 为 `### N.M 标题`；编号不重复，父级 H2 必须存在，不用 `## 7.1`。
6. **路径与命令**：用 `<repo>`/`<path>`/`C:\Users\<user>` 占位符，不写机器绝对路径；标注 bash/PowerShell；破坏性步骤明确写“不要”。
7. **中文与事实**：文档用中文；代码标识符、工具名、配置键、错误码保持英文原样；修改文档必须保持事实、日期、证据边界与发布状态一致。
8. **校验**：改完跑 `npm run docs:check`（16 项：工具/配置/错误码/链接/过期数字/关键事实/标题/机器路径等）与 `npm run check`（语法 100/100 + docs + tasks）。

## 9. 改代码前的检查清单

- [ ] 是否先写了 spec/AC？分歧是否问过用户？
- [ ] 是否改变了工具面（描述/参数/输出 schema/可见性/expand 分组）？更新了 `docs/TOOLS.md`/`ARCHITECTURE.md`/`CHANGELOG.md`/`ROADMAP.md` 与工具面 diff？
- [ ] 是否新增了配置键？`config.plumbing` 是否覆盖 schema↔cfg↔读取点？`tests/docs.facts.json` 与 `docs/CONFIGURATION.md` 是否更新？
- [ ] 是否新增了操作类工具？`OPERATION_TOOLS` / `settleAction` / 快照绑定是否覆盖？
- [ ] 是否新增了返回字段/降级形态？`schema.conformance` 是否覆盖？
- [ ] 是否改了权限面（spawn/网络/env/文件）？`PERMISSIONS.md` + `package.json dsh.permissions` + `docs/store-evidence.md` 是否同步？
- [ ] 是否新增/修改持久子进程、MCP transport、sidecar 或跨调用状态？`lib/lifecycle.js`、停止/重启/队列 deadline、per-Agent `RuntimeState` 与 `sidecar.test`/`driver.transport`/`runtime-state` 断言是否覆盖？是否验证无残留 helper/MCP 进程？
- [ ] 是否改了 dsh 版本/注册/expand/PTC 门控？0.2.2 与 0.3 路径是否都验证（含 `probe-expand-host` 与 0.2.2 降级）？
- [ ] `npm test; echo $?`、`npm run check`、`node evals/release-live.mjs`（或单 phase 兼容入口）、`CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs`、全量 `node evals/verify-oracles.mjs`（看阶段汇总 S4）是否全绿？
- [ ] 测试窗口是否按标题/HWND 清理、没有按进程名杀？
- [ ] 真值/实验产物是否仍在工作区/`%TEMP%`，没有进仓库？
- [ ] 发布状态是否写清楚：已发布 = 0.9.0（tag/npm/web profile）；后续工作树改动未发布前不得当作 0.9.0 已发布内容？
- [ ] `npm run check` 是否通过（语法 + docs + tasks），`tests/docs.facts.json` 是否仍为权威值？
