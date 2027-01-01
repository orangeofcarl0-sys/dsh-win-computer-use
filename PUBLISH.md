# PUBLISH — 发布与部署手册

> 目的：规范版本口径、发布前门禁、tag/npm 发布、web profile 部署、回滚与发布记录，避免把工作树或未发布改动当成已发布版本。
> 读者：本仓库维护者、部署者。
> 状态：维护｜最后核对 2027-01-01（最新正式版 **`v0.10.0`**，注解 tag 指向 `5702da5`，npm `dsh-win-computer-use@0.10.0` 已发布为 `latest`；对应 dsh 0.4.0-rc.1、默认驱动 cua-driver 0.87.0；发布前门禁 10/10 PASS：check 130/130 + docs 16 + tasks 907、离线 45 套/1589 项、release-live 85/85、CLI runtime 18/18、oracle 40/41 + t13 SKIP、perf 72/72、pack 137；全量对比 n=1/n=3 见 EVIDENCE §136，发布记录见 §3.6/§10/EVIDENCE §137；web profile 仍为 0.10.0-dev.0 未切换）。
> 相关：[CHANGELOG](CHANGELOG.md) · [VERIFICATION](VERIFICATION.md) · [MAINTAINING](MAINTAINING.md) · [ROADMAP](ROADMAP.md) · [docs/README](docs/README.md) · [docs/EVIDENCE](docs/EVIDENCE.md)。

> **授权规则**：push / tag / npm publish / 部署切换**只在用户明确说“发布”时执行**；本地提交自主。发布物是**干净提交 + 注解 tag**，不是工作区。`v0.9.0` 已按用户明确“发布”授权完成 tag/npm publish/部署；`v0.10.0-dev.0` 已按用户 2026-12-24 授权合并并发布 dev 预发布（tag/npm dist-tag `dev`），未部署 web profile；`v0.10.0` 已按用户 2027-01-01 明确“发布”授权在 n=3 对比与 `gate:release` 通过后完成 tag/push/npm publish（web profile 未切换）；后续改动在另行授权前不得 tag/npm publish/部署。

## 1. 当前状态

| 项 | 值 |
|---|---|
| 仓库 | `https://github.com/orangeofcarl0-sys/dsh-win-computer-use`（public，MIT） |
| 默认分支 | `main`（单分支；旧 `v0.3` 已合并/删除） |
| 最新正式版 tag | **`v0.10.0`**（注解 tag，指向 `5702da5`；npm `latest`）；上一正式版 `v0.9.0` |
| 最新 dev 预发布 tag | **`v0.10.0-dev.0`**（注解 tag，对应 dsh `0.4.0-alpha.1`；npm dist-tag `dev`；历史） |
| `main` HEAD | 以 `git log -1` 为准；不要写死提交号 |
| `package.json` version | `0.10.0`（正式版；与 tag `v0.10.0` 一致）；历史 dev 预发布 `0.10.0-dev.0` |
| npm | `dsh-win-computer-use@0.10.0`（latest，本次）；`dsh-win-computer-use@0.9.0`（上一正式版）；`dsh-win-computer-use@0.10.0-dev.0`（dev，对应 dsh 0.4.0-alpha.1）；`npm view dsh-win-computer-use version dist-tags` 复核 |
| 当前工作树（committed HEAD） | **干净**：0.10.0 版本准备提交 `5702da5` 已 tag/push 并 npm publish；发布记录提交随后；web profile 未切换；以 `git status`/`git log -1` 为准 |
| 部署 | 全局 dsh 为 `0.4.0-rc.1`；web profile 仍安装 `dsh-win-computer-use@0.10.0-dev.0` 拷贝（备份目录保留）；本次正式版未切换/未重启用户 harness；部署需 `dsh plugin --profile web add dsh-win-computer-use@0.10.0` 并重启后生效；会话内冒烟待用户侧执行 |
| 派生 | 由 [988hj7tczd-oss/dsh-computer-use](https://github.com/988hj7tczd-oss/dsh-computer-use) @ `07477f4`（MIT）派生，独立维护 |

## 2. 版本口径

| 项 | 约定 |
|---|---|
| 版本号 | `package.json` / `package-lock.json` 的 `version` = tag 名去掉 `v`；当前为 `0.10.0`（正式版；历史 dev 预发布 `0.10.0-dev.0`） |
| 发行通道/版本策略 | **dsh alpha → dev 预发布**：版本形如 `0.10.0-dev.N`，npm dist-tag `dev`，不移动 `latest`；**仅当 dsh 进入 rc 版本后发布正式版**（无 prerelease 后缀、更新 `latest`、执行 §3 全量门禁） |
| 新版本 bump | 发布前必须先确定新版本号（dev 预发布或正式版）并同步 bump `package.json`、`package-lock.json`、`CHANGELOG.md`（以及涉及版本状态的 `README`/`ROADMAP`/`PUBLISH`/`MAINTAINING`/`VERIFICATION`）；**不要在未 bump 时打 tag 或发布** |
| CHANGELOG | 顶部为最新一节；当前顶部是 `## 0.10.0 (2027-01-01)`（正式版），其下保留 `## 0.10.0-dev.0 (2026-12-24)`、`## 0.9.0 (2026-12-17)` 及更早已发布记录与“当时快照”说明 |
| tag | **注解 tag**：`git tag -a v<新版本> -m "<新版本>：<发布说明首行>"`；tag 必须指向发布提交；dev 预发布同样使用注解 tag `v0.10.0-dev.N` |
| 分支 | 只推 `main`（发布分支合并后删除）；不再维护发布分支 |
| 发布物 | 提交 + 注解 tag + npm tarball；不是工作区，也不包含 `tests/`、`evals/`、`node_modules/` |
| 授权 | push / tag / npm publish / 部署切换只在用户明说“发布”时执行 |
| main 状态 | `main` 可领先 npm；发布前必须重新核对 `package.json`、CHANGELOG、tag 与 npm latest，不能把工作树或 main 上未发布的功能当成已发布 |

## 3. 发布前检查（逐项跑，看退出码）

> 发布前必须 `git status --short` 为空（发布物 = 干净提交）；若把当前工作树作为新版本发布，先完成 commit 并确认工作树干净，再在干净提交上重跑本门禁（只验文档/计数变更也要核对 `docs:facts` 与 pack 清单）。

> **2026-12-29 起分层门禁**：日常/合并使用 `npm run gate:pr`（静态 + 离线并行，不占桌面）与 `npm run gate:merge`（release-live 85 + CLI runtime 18 + **gate-core 16 条 oracle** + perf default 1 轮+3 敏感用例 3 轮；约 8–11 min，需专用交互式桌面，不含全量 oracle/L1/L2/t13）；nightly 用 `npm run gate:nightly`（Day A/B/C 轮转，见 [docs/TESTING](docs/TESTING.md)）；正式发布仍用下面的完整 §3 清单（或等价的 `npm run gate:release`，它按本清单逐项执行）。`verify-oracles`/`probe-plugin-perf` 在门禁中使用 `--strict-env`（未解决 ENV 退出码 2，不再静默通过）；全量 41 + perf 72 不因 merge 裁剪而删除。

```bash
# 0. 工作树必须干净（发布物 = 提交，不是工作区）
git status --short
git diff --check

# 1. 语法 + 安装脚本 + 文档/任务一致性（语法 127/127、docs:check 16 项、tasks 校验 907 项 + gate manifest）
npm run check; echo "check=$?"

# 2. 离线测试（42 套 / 1537 项；&& 串联，必须看 $?；或并行 `npm run test:parallel`，失败判定相同）
npm test; echo "test=$?"

# 3. 真机发布聚合门禁（一次共享 fixture/进程：runtime 18 + features 17 + safety 14 + notepad 36 = 85/85）
node evals/release-live.mjs
#    兼容/单 phase 调试入口（旧命令仍可用）：
#    node verify-runtime.mjs
#    node tests/live-action.e2e.mjs 3
#    node evals/probe-safety-runtime.mjs
#    node evals/probe-features-live.mjs

# 4. CLI transport 回退（18/18；默认 MCP 已在 release-live 的 runtime phase 覆盖）
CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs

# 5. eval oracle 双向验证（全量 41 任务一次运行，输出现 S4 阶段汇总：16/17 PASS + t13 SKIP；全量 40/41 PASS + t13 SKIP）
node evals/verify-oracles.mjs --strict-env
#    仅调试单阶段时才单独跑，不用于发布门禁重复执行：
#    node evals/verify-oracles.mjs --stage S4

# 6. 默认路径优化复验（只写 $TEMP%，不进仓库；精确一次 oracle + 驱动调用分解）
node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3 --strict-env --out "$TEMP/cu-plugin-perf.json"

# 7. 打包面（当前 131 文件；确认没有 node_modules/.dsh-test/tests/evals）
npm pack --dry-run --json
```

Windows PowerShell 中报告路径可写 `%TEMP%\cu-plugin-perf.json`；其余命令在 Git Bash / PowerShell 中按实际解释器调整路径即可。真实驱动与真桌面项需要可见图形会话与可用 `cua-driver`；报告/日志写 `evals/headless-runs/`、`evals/verify-runs/` 或 `%TEMP%`，均不入库。

文档/计数一致性：

```bash
npm run check; echo "check=$?"
node -e "const f=require('./tests/docs.facts.json'); console.log(f)"
```

当前受检基线（2027-01-01 合并后 main `920d3f0` + 0.10.0 版本准备，dsh 0.4.0-rc.1 + cua-driver 0.87.0）：工具 25（dispatcher 2 可见/23 隐藏、hybrid 7 可见/18 隐藏）、配置 41、离线 **45 套 / 1589 项**、`npm run check` 通过（语法 **130/130**、`docs:check` 16 项、tasks 校验 907 项）、pack **137 文件**；dsh 0.4.0-rc.1 全量对比（L1 n=1/n=3、L2 6 任务 n=1/n=3）见 EVIDENCE §136；本次发布门禁见 §3.6 / EVIDENCE §137。以下为历史受检基线（2026-12-29 工作树，dsh 0.4.0-rc.1 + cua-driver 0.87.0 默认；含 fastMode opt-in 与输入所有权两批改动）：工具 25（dispatcher 2 可见/23 隐藏、hybrid 7 可见/18 隐藏）、配置 39（含嵌套 `autonomy.systemInput` 与 opt-in `fastMode`）、离线 42 套/**1537** 项、`npm run check` 通过（语法 127/127、`docs:check` 16 项、tasks 校验 907 项）、pack 131 文件；`evals/release-live.mjs` **85/85**（runtime 18/18、features 17 项全过、safety 14/14、notepad 36/36，EVIDENCE §117/§119）、`CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` 18/18、`probe-private-drag` 4/4 PASS、`probe-external-input --rounds 1` 23 PASS / 2 ENV / 0 FAIL；全量 oracle 40/41 + t13 SKIP、perf 72/72 最近干净记录早于本批 test 夹具/输入所有权改动（EVIDENCE §105）；发布前按 §3 复跑全量 oracle 与 perf，并更新本节。任何计数变化先改 `tests/docs.facts.json` 与源头，再同步文档。

### 3.1 最近一次工作树门禁重跑（2026-12-15，EVIDENCE §59）

> 在含未提交改动的当前工作树上按用户要求重跑；桌面有用户 `无标题 - Notepad` 运行。**本轮不是干净提交上的发布门禁，不能据此发布。**

| 门禁 | 本轮结果 | 判定 |
|---|---|---|
| `npm run check` / `npm test` / `npm pack` | 907 项 / 37 套 1234 项 0 失败 / 108 文件（A22 修复后离线 1240；见 EVIDENCE §60） | ✅ |
| `verify-runtime` MCP + CLI | 18/18 + 18/18 | ✅ |
| `live-action.e2e 3` / `probe-safety-runtime` | 33/33 / 13/13 | ✅ |
| `probe-plugin-perf` default,ablation ×3 | 72/72 PASS，cleanupFailures=0 | ✅ |
| 官方 CUA L1 | 插件 17/17；官方 15/17（WPF `background_click` 已知限制 + 用户 Notepad 前台导致 `show_activate` 0/3；[EVIDENCE §59](docs/EVIDENCE.md)） | ✅ 插件 / ⚠️ 官方环境 |
| 官方 CUA L2（form/scroll/visual ×3） | 双臂各 9/9 PASS，无 ENV/timeout | ✅ |
| `verify-oracles --stage S4` / 全量 | 默认 S4 exit 2（TabState 备份因 Notepad 运行被拒）；全量未运行 | ⛔ ENV 阻塞 |
| `verify-oracles --stage S4 --isolation dirty`（替代定位） | 13 PASS + t13 SKIP + 2 ENV（sec02/sec04）+ 1 FAIL（t23 cleanup dirty，用户 Notepad） | ⚠️ 不计入发布 pass |

**要完成发布前门禁**：保存并关闭用户 Notepad → 确定新版本并 bump `package.json`/`package-lock.json`/`CHANGELOG.md` → 干净提交（`git status --short` 为空）→ 在干净提交上重跑 §3 全部命令，默认 S4 与全量 oracle 必须达到 `16/17 PASS + t13 SKIP` 与 `40/41 PASS + t13 SKIP`（0 FAIL/ENV/dirty）→ 再取得用户明确的发布授权。详细记录见 [docs/EVIDENCE.md](docs/EVIDENCE.md) §59 与 [VERIFICATION.md](VERIFICATION.md) §1.1。

### 3.2 A22 修复后的离线/定向复验（2026-12-15，EVIDENCE §60）

| 项 | 结果 | 判定 |
|---|---|---|
| `npm run check` / `npm test` / `npm pack` | 907 项 / 37 套 **1240** 项 0 失败 / 108 文件 | ✅ |
| `node tests/ptc.test.mjs` | **209** 项（新增 F2d–F2i） | ✅ |
| `node evals/probe-uia-text.mjs` | **8/8 PASS**（真实 WPF TextBox；精确 HWND 关闭） | ✅ |
| 完整发布前门禁 | 未在 A22 修复后的干净提交上重跑 runtime/live/safety/oracle/perf | 发布前必须重跑 |

### 3.3 0.8.0 发布前门禁（2026-12-15，EVIDENCE §61）

> 在 0.8.0 版本 bump 干净提交 `c30140b` 上执行；桌面无用户 Notepad。

| 门禁 | 结果 | 判定 |
|---|---|---|
| `npm run check` / `npm test` / `npm pack` | 907 项 / 37 套 **1240** 项 0 失败 / 108 文件 | ✅ |
| `verify-runtime` MCP + CLI | 18/18 + 18/18 | ✅ |
| `live-action.e2e 3` / `probe-safety-runtime` | 33/33 / 13/13（测试 Notepad 窗口按精确 HWND 关闭，复核无残留） | ✅ |
| `verify-oracles --stage S4` | 16/17 PASS + t13 SKIP | ✅ |
| `verify-oracles`（全量 41 任务） | 40/41 PASS + t13 SKIP | ✅ |
| `probe-plugin-perf` default,ablation ×3 | 72/72 PASS，cleanupFailures=0、fixture 72/72 关闭、forced=0 | ✅ |
| 打包面 | 108 文件，无 tests/evals | ✅ |

### 3.4 0.9.0 发布前门禁（2026-12-17，EVIDENCE §69）

> 在 0.9.0 版本 bump 干净提交 `99d4351` 上执行；桌面无用户 Notepad（`NO_NOTEPAD`）；live-action 留下的测试 Notepad 窗口按精确 HWND/PID 用 UIA 关闭，复核无残留。

| 门禁 | 结果 | 判定 |
|---|---|---|
| `npm run check` / `npm test` / `npm pack` | 907 项 / 37 套 **1273** 项 0 失败 / 108 文件（`version=0.9.0`） | ✅ |
| `verify-runtime` MCP + CLI | 18/18 + 18/18 | ✅ |
| `live-action.e2e 3` / `probe-safety-runtime` | 33/33 / 13/13 | ✅ |
| `verify-oracles --stage S4` | 16/17 PASS + t13 SKIP（日志 `2026-12-17T05-36-59`） | ✅ |
| `verify-oracles`（全量 41 任务） | 40/41 PASS + t13 SKIP（日志 `2026-12-17T05-44-24`） | ✅ |
| `probe-plugin-perf` default,ablation ×3 | 72/72 PASS，cleanupFailures=0、fixture 72/72 关闭、forced=0、剪贴板 6/6 | ✅ |
| 打包面 | 108 文件，无 tests/evals/node_modules | ✅ |

### 3.5 0.10.0-dev.0 dev 预发布门禁（2026-12-24，EVIDENCE §80）

> 在版本准备提交 `e0d5f5f` 之后、发布记录提交之前执行（干净工作树；报告/日志只写 `%TEMP%`）。按用户 2026-12-24 决策，**dsh alpha 阶段只发布 dev pre-release**；正式版（latest）全量门禁（含 `verify-oracles` 与 `probe-plugin-perf` 等 §3 全部项目）在 **dsh 进入 rc 版本** 时执行。

| 门禁 | 结果 | 判定 |
|---|---|---|
| `npm run check` | 语法 **125/125**、`docs:check` 16 项、tasks **907** 项 | ✅ |
| `npm test` | **42 套 / 1507 项 / 0 失败** | ✅ |
| `npm pack --dry-run --json` | `version=0.10.0-dev.0`，**131 文件**，无 `tests/`/`evals/`/`node_modules/` | ✅ |
| `release-live` | **81/81**（runtime 18/18 4067ms、features 17 项全过 10260ms、safety 13/13 5784ms、notepad 33/33 40398ms）；fixture `closed=true forcedExactPid=false` | ✅ |
| CLI `verify-runtime` | **18/18**（`CUA_DRIVER_TRANSPORT=cli`） | ✅ |
| 清理 | Notepad 残留测试标签 `LIVE-E2E-606204.txt` 按精确 PID 34392 `CloseMainWindow()` 关闭，复核无 Notepad 残留（未按进程名杀） | ✅ |
| 正式版全量门禁（oracle 41 / perf 72 等） | 未在 dev 阶段重跑；按策略留待 dsh rc 正式版发布 | ⏳ 延期 |

### 3.6 0.10.0 正式版发布前门禁（2027-01-01，EVIDENCE §137）

> 在版本准备提交 `5702da5`（干净工作树）上执行 `node evals/gate.mjs --tier release`；dsh 0.4.0-rc.1 + cua-driver 0.87.0。首轮 `oracle:full` 因 `combo01` simulate 瞬时 Excel 关闭未确认记 ENV（39/41 PASS + 1 ENV + 1 SKIP），其余 9 步 PASS；单独复跑 `combo01 --strict-env` 1/1 PASS 后重新执行完整 gate，第二轮 **10/10 PASS**（报告 `%TEMP%/gate-release2-2027-01-01.json`）。

| 门禁 | 结果 | 判定 |
|---|---|---|
| `gate:release`（第二轮） | **10/10 步 PASS**，exit 0，1,241,964ms | ✅ |
| `git:diff-check` | 通过（clean） | ✅ |
| `npm run check`（syntax/docs/tasks + manifest） | 语法 **130/130**、`docs:check` 16 项、tasks **907** 项、gate manifest 16 | ✅ |
| `npm test`（并行 4） | **45 套 / 1589 项 / 0 失败** | ✅ |
| `release-live` | **85/85**（runtime 18/18、features 17 项全过、safety 14/14、notepad 36/36） | ✅ |
| CLI `verify-runtime` | **18/18**（`CUA_DRIVER_TRANSPORT=cli`） | ✅ |
| `verify-oracles --strict-env` | **40/41 PASS + t13 SKIP**（S1 10/10、S2 5/5、S3 25/26 + 1 SKIP、S4 16/17 + 1 SKIP） | ✅ |
| `probe-plugin-perf` default+ablation ×3 | **72/72 PASS**，failures=0/envs=0/cleanupFailures=0/clipboardRestoreFailures=0 | ✅ |
| `npm pack --dry-run --json` | `version=0.10.0`，**137 文件**，无 tests/evals/node_modules | ✅ |
| 首轮 ENV 保留记录 | `combo01` simulate `cannot close setup Office windows`（Excel 关闭未确认），首轮 oracle ENV exit 2；单独复跑 1/1 PASS；不计入 pass | ⚠️ 环境态 |

历史上真正抓出过问题的检查：

- **schema 严格校验**：抓过输出 schema 缺口、结构化拒绝误报成功；
- **真机 live e2e**：抓过 Windows 前台锁与 XAML 输入通道；
- **真机 headless 探针**：抓过 `defineTool` 投影丢失导致整棵树加载失败；
- **退出码**：只 grep 输出会把“某套中途崩溃、前面全绿”误判为通过（实际踩过）；
- **docs:check**：抓过工具/配置/错误码/链接/计数漂移；
- **官方 CUA 对比探针**：抓过 element_token 重复提交、pressKey 回执误判、showDiff 基线问题（已在 0.7.0 修复并复验）；
- **持久进程复审**：抓过 sidecar/MCP 代际与队列 deadline、卸载清理与 `lastActive` 串扰（已随 0.9.0 发布）。

## 4. 发布步骤

```bash
# 1. 版本号与 CHANGELOG（<旧版本> -> <新版本>；package-lock 同步）
#    手动编辑 package.json / package-lock.json / CHANGELOG.md，并更新涉及版本状态的文档
#    若测试/文档/打包计数变化，先同步 tests/docs.facts.json 与各参考文档

# 2. 在干净工作树上跑完 §3 门禁；确认 git status --short 为空

# 3. 收尾提交（中文一句话：版本 + 主题）
git add -A
git commit -m "<新版本> 实现：<本版主题>"

# 4. 注解 tag（标题即发布说明首行；必须指向发布提交）
git tag -a v<新版本> -m "<新版本>：<本版发布说明首行>"

# 5. 推送 main 与 tag（需用户明确“发布”授权）
git push origin main
git push origin v<新版本>

# 6. 复核 tag 指向与远端
git ls-remote --tags origin | grep v<新版本>
git log --oneline -1
```

不要：

- 不要推 `v0.3`（分支已不存在）；
- 不要在未 bump 版本时打 tag；
- 不要用 `--force` 推 `main`；
- 不要带着未提交工作树发布；不要把 0.9.0 后的新工作树直接按 `0.9.0` 发布；
- 不要把 `tests/`、`evals/`、`node_modules/`、`.dsh-test/` 或真值报告加入 `files`/发布包。

## 5. 发布后

| 项 | 命令/动作 |
|---|---|
| npm | 正式版：`npm publish --access public`；**dev 预发布**：`npm publish --access public --tag dev`（需 2FA/token；见 §7）；发布后 `npm view dsh-win-computer-use version dist-tags` 复核 `latest`/`dev` 未串线（registry 异步传播时短暂 404 属正常，稍后重查 registry，不要误判为发布失败） |
| GitHub Release | 可选；tag 已含说明 |
| 部署 | 按 §6 重新安装/链接并重启 |
| 公告 | 更新 README 版本徽章/状态段、GitHub description/topics |
| 复核 | `npm view dsh-win-computer-use version`；`dsh --profile web --dump-config`；会话内 `computer_do(action="status")` |
| 记录 | 在 §10 追加版本记录（日期、提交、主题、当时门禁值、部署结果）；同步 CHANGELOG/ROADMAP/MAINTAINING/VERIFICATION |

## 6. 部署到 web profile

**现状**：web profile 跑的是**拷贝**，不是指向仓库的链接；发布 tag 不会自动进入用户 harness。切换必须重新安装/链接并重启。当前 web profile 是 **0.9.0**（已部署并重启）。

```bash
# 1. 备份当前目录（不要直接覆盖旧版；保留回滚能力）
#    当前插件目录：~/.dsh/profiles/web/node_modules/dsh-win-computer-use
#    保留备份示例：dsh-win-computer-use.0.8.0-kept
#    （旧名 dsh-computer-use 请确认是否仍被 profile 启用；不要同时启用两个 id）

# 2. 安装新版本（任选其一）
#    A. npm 发布包（需宿主支持；正式 latest 为 0.9.0，dev 预发布为 @dev / 0.10.0-dev.0）：
#       dsh plugin --profile web add dsh-win-computer-use@0.9.0
#       # dsh 0.4 alpha 对应 dev 预发布（不移动 latest）：
#       # dsh plugin --profile web add dsh-win-computer-use@0.10.0-dev.0
#    B. 源码安装（链接仓库；会得到工作树而不是 npm 0.9.0）：
#       DSH_HOME=<path/to/dsh-home> ./install.sh
#    C. 手动 junction/拷贝 + 确认 cordis.patch.yml insert 块

# 3. 确认合成配置含插件
dsh --profile web --dump-config | grep dsh-win-computer-use

# 4. 重启 harness（token 会轮换；本机重启脚本不入库）
#    当前部署已重启，3080 监听（未认证返回 401）

# 5. 会话内冒烟（待用户侧执行）
#    computer_do(action="status") -> surface=dispatcher / 2 可见 / 21 隐藏
#    screen_observe(window="Notepad") -> 编号树 + 快照 id
```

注意：

- `install.sh` 会写 home 级 `cordis.patch.yml`；如果已有同名块会跳过（幂等）。改配置请直接编辑 profile/home patch。
- 不要在未确认旧目录内容时 `rm -rf`；先重命名保留回滚。
- 旧版 `dsh-computer-use` 与新版可并存于 `node_modules`，但 profile 配置只能启用一个 id。
- 部署后若工具未出现：先查 `--dump-config` 与宿主日志；不要先怀疑模型。
- 部署成功 ≠ 会话内验收；以 `computer_do(status)` 与一次 `screen_observe` 为准（当前待用户侧完成）。

## 7. npm 发布

> dsh-market 优先走 npm tarball；`dsh plugin add <包名>` 从 npm 解析。`dsh-win-computer-use@0.10.0` 为正式 latest（2027-01-01，137 文件）；`dsh-win-computer-use@0.9.0` 为上一正式版（2026-12-17，108 文件）；`dsh-win-computer-use@0.10.0-dev.0` 为对应 dsh 0.4.0-alpha.1 的历史 dev 预发布（dist-tag `dev`，129 文件）。下一次发布必须走新版本 bump + 对应门禁。

```bash
npm pack --dry-run --json        # 先看实际文件清单（以输出为准；当前 137 文件）
npm login                        # 按实际账号登录
npm publish --access public      # 正式版（更新 latest）
npm publish --access public --tag dev   # dev 预发布（dsh alpha 对应；不移动 latest）
npm view dsh-win-computer-use version dist-tags
```

发布后（新版本）：

```bash
dsh plugin --profile web add dsh-win-computer-use@<新版本>
```

`package.json` 已声明 `files`（`index.js` / `lib/` / `tools/` / `cordis.patch.yml` / `README.md` / `VERIFICATION.md` / `LICENSE` / `PERMISSIONS.md` / `docs/` / `assets/` / `verify-runtime.mjs`）；不要加入 `tests`、`evals`、`node_modules`、`.dsh-test`。`docs/store-evidence.md` 的 §4 清单与 `tests/package-manifest.test.mjs` 必须与 `npm pack --dry-run --json` 同步。

## 8. awesome-dsh-plugin 收录（待做）

1. Fork [awesome-dsh-plugin/awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)；
2. 在 `README.md` 与 `README.zh.md` 的合适分类各加一行（候选 `Tools & Capabilities` / 新增 `Computer Use`）：

```markdown
- [orangeofcarl0-sys/dsh-win-computer-use](https://github.com/orangeofcarl0-sys/dsh-win-computer-use) — Windows-first 桌面操作插件：AX/UIA 编号树 + 原生截图直读，后台优先三级投递链，凭据硬保护
```

3. 提交 PR（仓库已有 `dsh-plugin` topic）。

## 9. 回滚

- **代码**：切回上一个 tag（用干净 clone 或 `git revert`；不要用 `git checkout v0.5.6 -- .` 覆盖工作树），重新打 tag 需用户授权。
- **部署**：把 profile 的 `node_modules/dsh-win-computer-use` 指回备份目录（如 `dsh-win-computer-use.0.8.0-kept`；更早 0.7.0/0.6.0 备份保留），重启 harness；旧 `dsh-computer-use.0.5.5-kept` 仅作历史保留。
- **npm**：`npm unpublish` 有 72 小时/依赖限制；优先发 patch 版本，不要删版本。
- **数据**：插件默认不写用户文件、不建数据库；开启 trajectory 时只写指定 JSONL，回滚无需数据迁移；持久 helper 在插件卸载/重启后由 `lib/lifecycle.js` 清理。
- **驱动**：驱动升级出问题时按 [MAINTAINING](MAINTAINING.md) §2.1 将 `current` junction 指回旧版本目录并重启 daemon；`CUA_DRIVER_TRANSPORT=cli` 可临时强制旧 CLI 路径。

## 10. 发布记录

| 版本 | 日期 | 提交 | 主题与当时门禁 |
|---|---|---|---|
| v0.10.0 | 2027-01-01 | `5702da5`（版本准备；tag `v0.10.0`；发布记录提交见 main） | 正式版（latest，对应 dsh 0.4.0-rc.1）：汇总 0.10.0-dev.0 全部能力 + dsh 0.4.0-rc.1 适配、输入所有权根治、Fast Mode 2.0（opt-in）、语义 UIA 模式（opt-in）、抢占策略 `preemptionPolicy`、S4 双 Profile 与 simple 修复、PTC 延迟优化与只读 warm、架构守门、全量对比 n=1/n=3（EVIDENCE §136）；发布前 `gate:release` **10/10 PASS**（check 语法 130/130 + docs 16 + tasks 907、离线 45 套/1589 项、release-live 85/85、CLI runtime 18/18、oracle 40/41 + t13 SKIP、perf 72/72、pack 137；首轮 combo01 Excel 关闭 ENV 单独复测 PASS 后全量重跑；报告 `%TEMP%/gate-release2-2027-01-01.json`，EVIDENCE §137）；已推送 main + 注解 tag `v0.10.0`，`npm publish --access public` 成功（137 文件）；web profile 仍为 0.10.0-dev.0 未切换 |
| v0.10.0-dev.0 | 2026-12-24 | `e0d5f5f`（版本准备；发布记录见 tag） | dsh `0.4.0-alpha.1` 对应 dev 预发布（dist-tag `dev`；`latest` 保持 0.9.0）：合并官方 CU 0.4 吸收（systemInput/严格失败/PTC normalized/键名规范化/外部输入探针）、alpha.1 迁移与对比复跑；dev 门禁 check 907（语法 125/125、docs 16）、test 42/1507、pack 129、release-live 81/81、CLI runtime 18/18；Notepad 残留按精确 PID 34392 关闭无残留；正式版全量门禁（oracle/perf）按策略待 dsh rc；报告 `%TEMP%`、EVIDENCE §80；未部署 web profile |
| v0.9.0 | 2026-12-17 | `cab2d14` | dsh 0.3.0-rc.3 兼容/审批超时/输入锁存、C28 残余延迟优化、C23 主路由探针与复杂任务对比扩展；发布前门禁 check 907、test 37/1273、pack 108、runtime 18/18（MCP+CLI）、live 33/33、safety 13/13、oracle 40/41（S4 16/17）、perf 72/72；npm 已发布 `dsh-win-computer-use@0.9.0`（latest，108 文件）；web profile 已安装 0.9.0 并重启（备份 `dsh-win-computer-use.0.8.0-kept`，3080 监听/401）；发布记录见 EVIDENCE §70 |
| v0.8.0 | 2026-12-15 | `c04401b` | 默认路径持久 MCP/PowerShell sidecar 优化 + 生命周期/状态隔离修复 + A22 修复 + 文档/对比统计；发布前门禁 check 907、test 37/1240、pack 108、runtime 18/18（MCP+CLI）、live 33/33、safety 13/13、oracle 40/41（S4 16/17）、perf 72/72；web profile 已安装 0.8.0 并重启（备份 `dsh-win-computer-use.0.7.0-kept`） |
| v0.7.0 | 2026-12-15 | `7ef6827` | dsh 0.3 兼容 + 官方 CUA 兼容面 + P1–P5 对比修复；发布前当时 18/18、live 33/33、oracle 40/41（S4 16/17）、离线 1205、pack 106；web profile 已安装并重启（备份 `dsh-win-computer-use.0.6.0-kept`） |
| v0.6.0 | 2026-11-23 | `1ad3b97` | PTC 对象桥接 L1/L2 + 自治策略契约；发布前当时 18/18、live 33/33、oracle 40/41（S4 16/17）、离线 1021 |
| v0.5.9 | 2026-11-22 | `1505db6` | 实验后台输入 B0-B3 + nativeMenus/nativeButtonTrigger + UIPI 回执映射；发布前当时 18/18、live 33/33、oracle 16/17+10/10、UAC 7/7 |
| v0.5.8 | 2026-11-20 | — | t20 模态 30s 根因 + Win32 原生对话框后端（nativeDialogs）+ 回执/测试收口 |
| v0.5.7 | 2026-11-19 | — | S1-S4 测试体系、S4 哨兵、AC2 夹具、p01-p03/t18/t19/t20、npm 首发 |
| v0.5.6 | 2026-09-17 | `68772fd` | 委派能力降级修复（toolFilter/scoped restrict/三级阶梯）+ 文档修正 |
| v0.5.5 | 2026-09-17 | — | 动态工具面（已废弃） |
| v0.5.4 | 2026-09-17 | — | dsh 0.1.5 适配、坐标契约、观察降噪、上下文预算、eval（原 S4） |
| v0.5.3 | 2026-09-06 | — | 结构密码检测、快照新鲜度、视觉断言协议（原 S3a） |
| v0.5.2 | 2026-09-06 | — | Windows 凭据保护 |
| v0.5.1 | 2026-09-06 | — | 结构重构 |
| v0.5.0 | 2026-09-06 | — | 工具改进包（12→19） |

> 历史 tag 均为注解 tag；更早版本见 `git tag`。上表“当时门禁”只是对应版本发布时的快照，不能替代当前基线。
>
> **0.8.0（2026-12-15）**：默认路径持久化优化、生命周期/状态隔离复审修复、A22 修复、文档体系重写与对比统计已随 0.8.0 发布；离线 **37 套 / 1240 项**、语法 **100/100**、pack **108 文件**，发布前门禁见 §3.3 与 [docs/EVIDENCE](docs/EVIDENCE.md) §61。

> **0.9.0（2026-12-17）**：dsh 0.3.0-rc.3 兼容/审批超时/输入锁存、C28、C23 探针与复杂任务对比扩展已随 0.9.0 发布；离线 **37 套 / 1273 项**、语法 **100/100**、pack **108 文件**，发布前门禁见 §3.4 与 [docs/EVIDENCE](docs/EVIDENCE.md) §69；tag/npm/web profile 发布记录见 §70。
