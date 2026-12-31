# store-evidence — 安装 / 启动 / 卸载证据

> 目的：提供 DSH STORE 审查所需的一次性 profile 安装、启动、卸载证据、权限面与可复现步骤。
> 读者：DSH STORE 审查者、部署维护者、安全审查者。
> 状态：当前参考｜最后核对 2027-01-01（当前离线基线 **45 套 / 1589 项**、语法 **130/130**、pack **137 文件**，见 §2；2027-01-01 框架/Runtime/Pipeline 复审见 [docs/STRUCTURE-REVIEW §14](STRUCTURE-REVIEW.md) 与 [docs/EVIDENCE §135](EVIDENCE.md)。以下保留历史记录：包名 `dsh-win-computer-use`；npm `latest` 正式版 `0.9.0`，tag `v0.9.0`；dev 预发布 **`0.10.0-dev.0`**，tag `v0.10.0-dev.0`，npm dist-tag `dev`，对应 dsh **`0.4.0-alpha.1`**；0.9.0 后新增回执/验证/generation fence/观察帧/宿主窗口保护/opt-in batch/可选视觉增强、设计原则与能力—应用面、D1–D10 修复、alpha.1 迁移与官方 CU 0.4 吸收；当前离线基线 42 套 / 1537 项（含 fastMode contracts +5）、语法 127/127、pack 131 文件；2026-12-27 本机 dsh 升级 `0.4.0-rc.1`（官方 CU `0.4.0-rc.1`）后完成差异审计、链路核对与基础测试：`release-live` 81/81、`verify-runtime` MCP+CLI 18/18、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13 / task 6/6（EVIDENCE §81）；dev 门禁 `release-live` 81/81、CLI runtime 18/18 见 EVIDENCE §80；2026-12-29 输入所有权根治后 `release-live` **85/85**（runtime 18/18、features 17/17、safety 14/14、notepad 36/36）与 `probe-background-input` 6 PASS/8 BLOCKED/0 FAIL 见 EVIDENCE §117；正式版仅在 dsh rc 版本发布）。
> 相关：[PERMISSIONS](../PERMISSIONS.md) · [VERIFICATION](../VERIFICATION.md) · [INSTALL](INSTALL.md) · [docs/README](README.md) · [docs/EVIDENCE](EVIDENCE.md) · [PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md) · [MAINTAINING](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/MAINTAINING.md).

## 1. 一次性 profile 步骤（在 DSH 宿主执行）

```bash
# 0) 隔离环境（不触碰 ~/.dsh；用完整体删除即可彻底卸载）
export DSH_HOME=$(mktemp -d /tmp/dsh-cu-profile-XXXXXX)

# 1) 安装（任选其一）
#    A. npm 发布包（需宿主支持 plugin add）：
#       dsh plugin --profile cu-demo add dsh-win-computer-use@0.9.0
#    B. 本地目录（当前开发/评测推荐）：
#       dsh plugin --profile cu-demo add <repo>
#    C. 手动：把包链接/复制到
#       $DSH_HOME/profiles/cu-demo/node_modules/dsh-win-computer-use
#       并在 $DSH_HOME/cordis.patch.yml 写入 insert 块（参考包内 cordis.patch.yml）

# 2) 启动冒烟：profile 应正常启动，配置中出现插件
dsh --profile cu-demo --dump-config | grep dsh-win-computer-use

# 3) 实机只读冒烟（可选，需图形会话与模型通道）
dsh --profile cu-demo "调用 computer_do(action='status')，把返回原文贴出来"
#    期望：surface=dispatcher；直接可见 computer_do, screen_observe；隐藏 23 个

# 4) 卸载
dsh plugin --profile cu-demo remove dsh-win-computer-use
#    重启后工具清单不再含 screen_observe / computer_*；
#    DSH_HOME 是临时目录，可整体删除实现彻底卸载
rm -rf "$DSH_HOME"
```

> npm **`latest` 正式版**为 **`dsh-win-computer-use@0.9.0`**（tag `v0.9.0`）；**dev 预发布**为 **`dsh-win-computer-use@0.10.0-dev.0`**（tag `v0.10.0-dev.0`，dist-tag `dev`，对应 dsh 0.4.0-alpha.1）；可用 `npm view dsh-win-computer-use version dist-tags` 复核。发布步骤与历史发布记录见 [PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md) §7/§10。

## 2. 证据（离线等价 + 真机加载）

| 检查 | 命令 | 结果 |
|---|---|---|
| 语法 + 安装脚本 + 文档/任务一致性 | `npm run check` | 通过：语法 **130/130** JS + `bash -n install.sh uninstall.sh` + `docs:check` 16 项 + tasks 校验 **907 项** |
| 入口可加载 | `node -e "import('./index.js')"` | 成功（导出 `name` / `inject` / `Config` / `apply` / `toolDefinitions`） |
| 离线测试 | `npm test; echo $?` | **45 套 / 1589 ✅ / 0 ❌**（2027-01-01 工作树；新增 architecture 9 项 + runtime-state RS16/RS16b；2027-01-01 早先新增 ptc +7、background-input +3；2026-12-30 为 44 套/1568；历史 1537/42、1440） |
| dsh 真机加载（历史） | `dsh --profile headless --patch <overlay> ...` | 2026-11-12 当时 dsh 0.2.2-rc.1、1 轮 5 步、2 个可见、20 个隐藏（历史，EVIDENCE §26.1）；真实 `screen_observe` + dispatcher 路由 |
| dsh 0.3 真机加载 | `dsh --profile web --patch <overlay> ...` | 2026-12-12（0.3.0-rc.1）：Standard 35 工具（含 `computer_do`/`screen_observe`）、无 `computer_cua`/`run_code`；PTC `run_code` + `computer_cua` 工具声明。2026-12-15 升级 0.3.0-rc.2 后基础门禁/`verify-runtime`/`live-action`/host 探针复跑通过（EVIDENCE §51）；2026-12-16 升级 0.3.0-rc.3 后离线 37/1273（C28 后）、`verify-runtime` 18/18（MCP+CLI）、`live-action` 33/33、`probe-safety-runtime` 13/13、host 探针 restart 12/12/fork 10/10/ptc 8/8/rc3 13/13、全量 oracle 40/41 + t13 SKIP、S4 16/17 + t13 SKIP 通过（EVIDENCE §63/§64）；2026-12-24 升级 0.4.0-alpha.1 后离线 41/1443、`release-live` 81/81、CLI `verify-runtime` 18/18、host 探针 12/12/10/10/8/8/13/13/6/6 通过（EVIDENCE §77）；2026-12-27 升级 0.4.0-rc.1（官方 CU 0.4.0-rc.1）后离线 42/1507、`release-live` 81/81、`verify-runtime` MCP+CLI 18/18、host 探针 12/12/10/10/8/8/13/13/6/6 通过（EVIDENCE §81）；rc.5 历史 41/1440 记录见 §76；临时 mock host 补验 `expand` 的 toolHistory 重启/fork、PTC `run_code` 下一步 SDK（EVIDENCE §47） |
| 2026-12-24 系统输入/PTC/键名/外部输入工作树 | `npm test` / `npm run check` / `evals/probe-external-input.mjs --rounds 3` / `evals/release-live.mjs` / `verify-runtime` | 离线 **42 套 / 1507 项 / 0 失败**、`npm run check` 通过（语法 **123/123**、docs:check 16、tasks 907）、pack **129 文件**；`autonomy.systemInput`（auto/ask/deny 嵌套子键，默认 auto）与严格前置失败 `SYSTEM_INPUT_ACTIVATION_FAILED`、PTC `normalized` 别名/`moveBy` 诊断、Windows 键名规范化、provider alpha 提示；`release-live` **81/81**、CLI `verify-runtime` **18/18**、host 探针全过、`probe-external-input --rounds 3` **63 PASS / 0 FAIL**（EVIDENCE §78） |
| 工具定义面 | `toolDefinitions()`（测试/诊断） | **25 个**：`computer_do` / `screen_observe` / `screen_zoom` / `computer_popup` / click / double / right / type / set_value / key / scroll / drag / `computer_batch` / wait / verify / wait_for / clipboard / menu / hover / stop / resume / app_list / app_launch / computer_activate / computer_task；`ptcBridge:on` 时 +`computer_cua`（仅 PTC preset） |
| 默认注册面 | `apply()` + 假注册表 | `dispatcher` 只注册 `computer_do` + `screen_observe`；隐藏 23 个经 dispatcher 路由；`hybrid` 注册 7 个（2 + 5 热工具） |
| 安全护栏 | `guard()` / `wrap()` / `policy` | 凭据硬保护、无快照/过期拒绝、`allowedApps`、极危注记、stop/resume 锁存；`autonomy` 的 blocked/sensitive/locked/guarded 策略 |
| 权限声明 | `PERMISSIONS.md` + `package.json dsh.permissions` | spawn 固定 argv、`shell:false`；核心无网络；可选 GLM 外呼如实声明；无 npm install/postinstall/prepare；插件运行时由 `lib/lifecycle.js` + `ctx.effect` 清理持久 helper |
| 文档/任务一致性 | `npm run check` | 工具/配置/错误码/链接/计数/标题结构 + S1-S4 阶段/脚本/AC2/coverage |
| 当前工作树真机复核 | `node evals/release-live.mjs`（聚合 runtime/features/safety/notepad）/ `verify-runtime.mjs`（MCP+CLI）/ `verify-oracles` | `release-live` **85/85**（2026-12-29 输入所有权根治后：runtime 18/18、features 17/17、safety 14/14、notepad 36/36；共享 fixture/进程，EVIDENCE §117；历史 2026-12-27 dsh 0.4.0-rc.1 基础复跑 **81/81**，EVIDENCE §81；2026-12-24 alpha.1 **81/81**，§77；rc.5 §76；初跑 §75 为旧 safety 13/notepad 33）；runtime **18/18**（MCP+CLI，rc.1 2026-12-27 复跑；alpha.1 2026-12-24 CLI 复跑）；全量 oracle **40/41 PASS + t13 SKIP**（阶段汇总 S4 **16/17 PASS + t13 SKIP**，0 FAIL/ENV/dirty，最近记录 rc.3 EVIDENCE §75/§63） |
| 打包面 | `npm pack --dry-run --json` | **137 文件**，清单见 §4，无 `tests/`/`evals/`/`node_modules/` |

## 3. STORE 信号与权限边界

| 信号 | 响应 |
|---|---|
| 规范仓库 | `package.json` `repository` → `git+https://github.com/orangeofcarl0-sys/dsh-win-computer-use.git` |
| Node 兼容性 | `engines.node >= 22.18.0` + `dsh.compatibility.node`；dsh 兼容范围 `>=0.2.2-rc.1 <0.4.0-0 \|\| >=0.4.0-alpha.1 <0.5.0-0`（当前实测基线 `0.4.0-rc.1`；EVIDENCE §81） |
| 供应链 | 运行时 peer 依赖仅 `@deepseek-ai/dsh-tools` + `@deepseek-ai/schemastery`（宿主提供）；无第三方 runtime/optional 依赖；devDependencies 只用于测试与构建校验 |
| 文件权限 | 有 `spawn`（`cua-driver`；Windows 按需 `powershell.exe` 跑 UIA 密码扫描/滚动/文本/私有拖拽/原生对话框/菜单/Button/实验后台输入）——插件核心能力；`writePaths: []`，默认无用户文件读写；轨迹开启时写指定 JSONL；仅 `existsSync` 探测驱动；`Add-Type` 临时编译在用户 `TEMP` |
| 命令权限 | 固定 argv、`shell:false`：Windows 0.52+ 优先 `cua-driver mcp --socket <pipe>`（持久 stdio JSON-RPC；初始化失败/旧驱动回退固定 argv `call`；`CUA_DRIVER_TRANSPORT=cli` 可强制 CLI）；`powershell.exe -File` 运行 `tools/uia-password-scan.ps1`（持久 JSON-lines sidecar，只读）、`tools/uia-scroll.ps1` / `tools/uia-text.ps1`（PTC scroll/selectText，持久 sidecar，同 pid/point 校验）、`tools/private-drag.ps1`（按需私有 SendInput 拖拽）、`tools/native-dialog.ps1`（标准 `#32770` 扫描 + `BM_CLICK`，按需）、`tools/native-menu.ps1`（经典 HMENU 解析 + `WM_COMMAND`，默认 off）、`tools/native-button.ps1`（标准 Button 唯一匹配 + `BM_CLICK`，默认 off）、`tools/background-input.ps1`（实验 B0/B1/B2/B3 与 PTC show，默认 off） |
| 网络权限 | 核心无网络；可选 GLM 视觉兜底在配置 `ZHIPU_API_KEY`/`GLM_API_KEY` 后向 `GLM_API_BASE` 外呼（含截图）；`native`/DeepSeek 观察者经宿主模型通道 |
| 凭据权限 | 仅环境变量：`CUA_DRIVER_BIN`、`CUA_DRIVER_VERSION`、`CUA_DRIVER_PROFILE`、`CUA_DRIVER_TRANSPORT`、`CUA_DRIVER_SOCKET`、`CUA_CALL_TIMEOUT_MS`、`CUA_SESSION`（默认 `dsh-win-computer-use-<pid>`，可覆盖）、`DSH_CU_TRAJECTORY_FILE`、`DSH_POWERSHELL`、`S4_TEMP`/`DSH_TEMP`（`S4_TEMP` 为历史命名）、`ZHIPU_API_KEY`/`GLM_API_KEY`、`GLM_API_BASE`、`GLM_VISION_MODEL`；不读密钥文件 |
| 生命周期脚本 | `package.json` 无 `install`/`postinstall`/`prepare`；插件运行时持久 helper 由 `apply`/`computer_stop`/卸载清理（`lib/lifecycle.js`）；无卸载前需要迁移的数据 |
| 外部服务 | 核心无；可选 GLM 视觉端点；宿主 `llm`/`attachments`/`subagents` 服务 |

## 4. 打包内容

> 本节以 `npm pack --dry-run --json` 的实际输出为准；当前基线为 **131 文件**。新增/删除发布文件后必须同步本清单、`tests/docs.facts.json`（`packFiles`）与 `tests/package-manifest.test.mjs`。

```text
LICENSE
PERMISSIONS.md
README.md
VERIFICATION.md
assets/demo-verified.png
cordis.patch.yml
docs/ARCHITECTURE.md
docs/AUTONOMY.md
docs/BACKGROUND-INPUT.md
docs/CAPABILITY-MAP.md
docs/COMPATIBILITY-0.2.2.md
docs/COMPATIBILITY.md
docs/CONFIGURATION.md
docs/CU-COMPARE.md
docs/CU-RESEARCH.md
docs/DESIGN-PRINCIPLES.md
docs/DRIVER-SDK.md
docs/DYNAMIC-SURFACE.md
docs/ENHANCEMENTS-AB.md
docs/ERRORS.md
docs/EVIDENCE.md
docs/FAQ.md
docs/INSTALL.md
docs/PTC.md
docs/README.md
docs/RUNTIME-PIPELINE.md
docs/SECURITY.md
docs/STRUCTURE-REVIEW.md
docs/TESTING.md
docs/TOOLS.md
docs/TRAJECTORY-ANALYSIS.md
docs/TROUBLESHOOTING.md
docs/WINDOWS.md
docs/store-evidence.md
index.js
lib/actionMeta.js
lib/appIdentity.js
lib/actions.js
lib/attach.js
lib/authorize.js
lib/backgroundInput.js
lib/batch.js
lib/capabilityCatalog.js
lib/capture.js
lib/classify.js
lib/config.js
lib/cua.js
lib/dispatcher.js
lib/driver/capabilities.js
lib/driver/info.js
lib/driver/normalize.js
lib/driver/transport.js
lib/engine.js
lib/foreground.js
lib/guard.js
lib/human.js
lib/hostWindow.js
lib/inputGap.js
lib/keyChord.js
lib/keyFallback.js
lib/lifecycle.js
lib/loopGuard.js
lib/menu.js
lib/menuPath.js
lib/nativeButtonTrigger.js
lib/nativeDialogs.js
lib/nativeMenus.js
lib/observe.js
lib/observe/diff.js
lib/observe/format.js
lib/observe/frames.js
lib/observe/png.js
lib/observe/render.js
lib/observe/target.js
lib/ops.js
lib/passwordScan.js
lib/pixelEffect.js
lib/pipeline.js
lib/policy.js
lib/privateDrag.js
lib/readback.js
lib/ptc/facade.d.ts
lib/ptc/facade.js
lib/ptc/native.js
lib/ptc/protocol.js
lib/ptc/tool-app.js
lib/ptc/tool-core.js
lib/ptc/tool-interact.js
lib/ptc/tool-support.js
lib/ptc/tool.js
lib/ptc/warm.js
lib/receipt.js
lib/request-scope.js
lib/roles.js
lib/runtimeState.js
lib/sidecar.js
lib/snapshot.js
lib/surface-expand.js
lib/systemInput.js
lib/task.js
lib/tool-defs/actions.js
lib/tool-defs/meta.js
lib/tool-defs/observe.js
lib/tool-defs/ops.js
lib/tool-defs/shared.js
lib/tool-defs/task.js
lib/toolCatalog.js
lib/trajectory.js
lib/verifyLocal.js
lib/vision.js
lib/visual/expect.js
lib/visual/ocr.js
lib/visual/pixel.js
lib/visual/popup.js
lib/windowMap.js
lib/windowsFrame.js
package.json
tools/background-input.ps1
tools/dwm-frame.ps1
tools/host-window-scan.ps1
tools/image-probe.ps1
tools/make_theme.py
tools/native-button.ps1
tools/native-dialog.ps1
tools/native-menu.ps1
tools/ocr-scan.ps1
tools/password-probe.ps1
tools/popup-scan.ps1
tools/private-drag.ps1
tools/uia-password-scan.ps1
tools/uia-scroll.ps1
tools/uia-text.ps1
verify-runtime.mjs
```

不包含：`tests/`、`evals/`、`node_modules/`、`.dsh-test/`、工作区探针、真值报告。`package.json` 的 `files` 是唯一白名单；新增发布文件必须同步本清单与 `tests/package-manifest.test.mjs`。

## 5. 安装后自检

```bash
node verify-runtime.mjs
# 可选：验证旧 CLI transport 回退路径
CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs
```

期望：`结果：18/18 通过`（2026-12-15 记录：默认 MCP 与 CLI 各 18/18）。该脚本要求 `cua-driver` 可用且有可见窗口；只读观察，不执行桌面动作。若失败：

- `cua-driver not found` → 设 `CUA_DRIVER_BIN`；
- 没有可见窗口 → 打开一个普通应用窗口；
- 选中 `0×0` shell 弹窗 → 脚本已跳过 `bounds` 为 0 的窗口与 shell 表面；仍有问题看 [WINDOWS](WINDOWS.md) §3；
- MCP 初始化失败 → 检查驱动版本与 `CUA_DRIVER_SOCKET`；可用 `CUA_DRIVER_TRANSPORT=cli` 对比并确认自动回退路径。

## 6. 已知限制与版本/部署状态

- **npm**：`latest` 正式版 `dsh-win-computer-use@0.9.0`（tag `v0.9.0`）；dev 预发布 `dsh-win-computer-use@0.10.0-dev.0`（2026-12-24；tag `v0.10.0-dev.0`；dist-tag `dev`；对应 dsh 0.4.0-alpha.1）；正式版仅在 dsh rc 版本发布。`dsh-market`/`dsh plugin add dsh-win-computer-use` 的 npm tarball 安装路径可用（需宿主支持）。当前发布包清单为 **129 文件**（含 `lib/lifecycle.js`、`lib/request-scope.js`、`lib/keyChord.js`、`lib/systemInput.js` 等）。
- **当前分支/工作树**：`main` 已合并 0.10.0-dev.0（dev 预发布，对应 dsh 0.4.0-alpha.1；版本准备提交 `e0d5f5f`）；含回执/验证/generation/opt-in batch/可选视觉增强、设计原则与能力—应用面、D1–D10 缺陷审计修复、dsh 0.4.0-alpha.1 兼容迁移与 systemInput/严格失败/PTC normalized/键名规范化/外部输入探针/官方 CU 对比复跑（42 套 / 1512 项、语法 125/125、docs:check 16、pack 131 文件；EVIDENCE §73–§80）；2026-12-27 工作树含 dsh 0.4.0-rc.1 基线同步（devDeps rc.1/3.21.0、facts、status 文案）与官方 CU 差异审计/基础测试（EVIDENCE §81，未 commit）；dsh 已到 rc.1，正式版门禁待授权执行。
- **web profile 部署**：全局 dsh 已升级 `0.4.0-rc.1`；2026-12-27 只读 `dsh --profile web --dump-config` 观察到 web profile 已安装 `dsh-win-computer-use@0.10.0-dev.0`（engines 覆盖 rc.1，dump 含插件条目；无关旧插件 `dsh-background-agents`/`dsh-rules-manager`/`dsh-checkpoint-rewind` 仍被 rc.1 跳过）；本轮未修改用户 profile；会话内工具冒烟待用户侧执行。
- **headless profile**：默认禁用 `credentials`；不启用 overlay 会报 `MISSING_CREDENTIAL`，不是插件加载错误。2026-11-12 当时已在 dsh 0.2.2-rc.1 上完成真机加载与 5 步只读调用（当时 2 个可见、20 个隐藏，EVIDENCE §26.1）。
- **平台**：Windows 深度实测；macOS 仅在 0.1–0.2 有基础路径记录、近期未回归；Linux 不在承诺范围。不要把“安装成功”当成“平台已验收”。
- **驱动版本**：`0.23.2` 基线、`0.52.13` canary 已实测；`0.53` 仅按发布说明预留 `screenshot_frame`、未真机验证。
- **依赖/模型**：`native`/`screen_zoom` 需要当前模型声明 image 输入；`ptcBridge` 默认 off；`expand` 为 dsh 0.3 opt-in 实验面，默认仍 `dispatcher`。
