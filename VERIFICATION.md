# VERIFICATION — 当前验证矩阵

> 目的：把“声称支持”变成可复现的当前证据；区分最近一次重跑、完整通过基线、条件/历史验证与未验证项，逐轮原始记录见 [docs/EVIDENCE.md](docs/EVIDENCE.md)。
> 读者：使用者、集成者、维护者、安全审查者、评测者。
> 状态：当前参考｜最后核对 2026-12-24（npm `latest` 正式版 `v0.9.0`；**dev 预发布 `0.10.0-dev.0`**（tag `v0.10.0-dev.0`、npm dist-tag `dev`）对应 dsh `0.4.0-alpha.1`，仅 dsh rc 版本发布正式版；离线 **42 套 / 1507 项 / 0 失败**、语法 **123/123**、docs:check 16、tasks 907、pack **129 文件**；2026-12-24 本机 dsh 升级 **`0.4.0-alpha.1`** 后完成差异审计、作用链路核对与基础测试：`release-live` **81/81**、CLI `verify-runtime` **18/18**、host 探针 restart **12/12** / fork **10/10** / ptc **8/8** / rc3 **13/13** / task **6/6**，并完成 `autonomy.systemInput`/严格前置失败、PTC `normalized`/`moveBy`、Windows 键名规范化、provider alpha 提示与外部输入干扰探针 3 轮（**63 PASS / 0 FAIL**，合成输入）；并完成官方 CU alpha.1 对比复跑（L1 插件 **17/17**、官方 **15/17**；L2 默认三任务插件 **9/9**、官方 **8/9+1 ENV**；综合任务见 §1.11 与 [EVIDENCE §79](docs/EVIDENCE.md)）；dev 发布门禁见 §1.12/EVIDENCE §80；0.9.0 后历史与 rc.5 记录见 §1.8/§1.9/§1.10/§1.11 与 [EVIDENCE §71–§79](docs/EVIDENCE.md)；0.9.0 发布历史见 §1.7 与 EVIDENCE §69）。
> 相关：[docs/TESTING.md](docs/TESTING.md) · [docs/EVIDENCE.md](docs/EVIDENCE.md) · [docs/CU-COMPARE.md](docs/CU-COMPARE.md) · [docs/WINDOWS.md](docs/WINDOWS.md) · [docs/DRIVER-SDK.md](docs/DRIVER-SDK.md) · [MAINTAINING](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/MAINTAINING.md) · [PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md) · [evals/README](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/README.md)。

## 1. 当前基线、最近重跑与环境

- **代码/发布状态**：npm `latest` 正式版为 `dsh-win-computer-use@0.9.0`（tag `v0.9.0`）；`main` 与 npm `dev` 预发布为 **`0.10.0-dev.0`**（tag `v0.10.0-dev.0`，对应 dsh `0.4.0-alpha.1`，版本准备提交 `e0d5f5f`），包含 0.9.0 后能力、D1–D10 修复、dsh 0.4 alpha 迁移、官方 CU 0.4 吸收与对比复跑；按策略正式版仅在 dsh rc 版本发布。
- **部署状态**：全局 dsh 已于 2026-12-24 升级到 **`0.4.0-alpha.1`**；现有 web profile 中的 `dsh-win-computer-use@0.9.0` 是旧副本（`engines.dsh` 仍为旧范围，宿主 `--dump-config` 报 incompatible 并跳过），本轮未修改用户 `~/.dsh`/web profile；`0.10.0-dev.0` 未部署 web profile；正式版/部署需另行授权。
- **环境**：Windows 11 x64 · 双物理屏 150%+100% · cua-driver **0.23.2 基线 + 0.52.13 canary**（当前宿主实测 0.52.13）· dsh 兼容范围 **`>=0.2.2-rc.1 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`**（0.2.2/0.3 路径保留）/ 宿主 **0.4.0-alpha.1** · Node 22+。
- **测试方法**：详见 [docs/TESTING.md](docs/TESTING.md)；Windows 专项见 [docs/WINDOWS.md](docs/WINDOWS.md)；驱动层见 [docs/DRIVER-SDK.md](docs/DRIVER-SDK.md)。

### 1.1 0.8.0 发布前门禁与最近一次完整通过（2026-12-15，EVIDENCE §61）

> 0.8.0 发布前门禁在干净提交 `c30140b`（版本 bump）上执行；工作树代码与该提交一致。桌面无用户 Notepad 运行（`NO_NOTEPAD`）。

| 项 | 本轮结果 | 说明 |
|---|---|---|
| 离线检查/测试/pack | ✅ `npm run check` **907 项**（语法 100/100、docs 16）；`npm test` **37 套 / 1240 项 / 0 失败**；`npm pack` **108 文件** | exit 0；`git diff --check` 通过 |
| 真驱动运行时 | ✅ `verify-runtime` **18/18**（MCP）与 `CUA_DRIVER_TRANSPORT=cli` **18/18** | 0.52.13 |
| 真桌面/安全 | ✅ `live-action.e2e 3` **33/33**；`probe-safety-runtime` **13/13** | live 测试留下的两个 Notepad 窗口按精确 HWND/PID 用 UIA 关闭；复核 `NO_NOTEPAD` |
| eval oracle（S4） | ✅ **16/17 PASS + t13 SKIP** | `t17` 首次 ENV（Chrome PDF 文本未暴露），单跑 1/1 PASS 后重跑整套通过；日志 `2026-12-15T15-25-52` |
| eval oracle（全量） | ✅ **40/41 PASS + t13 SKIP** | 41 任务；`t13` 预期 SKIP；0 ENV/FAIL/dirty；日志 `2026-12-15T15-33-34` |
| 默认路径 perf | ✅ **72/72 PASS** | `default,ablation` ×3 轮；cleanupFailures=0、72 fixture 精确关闭、forced=0、剪贴板 6/6 |
| 官方 CUA 对比 L1/L2 | 未在 0.8.0 门禁重跑 | 官方来源/引用见 [docs/CU-COMPARE.md](docs/CU-COMPARE.md) §1.1；最新一轮数据见同文 §2–§4（EVIDENCE §59）；历史门禁与清理见 §1.2/§59 |

**发布判断**：0.8.0 发布前门禁通过并已完成发布：tag `v0.8.0`（`c04401b`）、npm `dsh-win-computer-use@0.8.0`（latest）、web profile 已安装 0.8.0 并重启（备份 `dsh-win-computer-use.0.7.0-kept`）；记录见 [PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md) §10 与 [EVIDENCE §61](docs/EVIDENCE.md)/§62。

### 1.2 最近一次完整通过基线（前序干净桌面轮次）

| 基线项（2026-12-15） | 结果 | 平台 | 证据 |
|---|---|---|---|
| 离线测试 | **37 套 / 1240 ✅ / 0 ❌** | Windows（Node 跨平台可跑；Ubuntu CI 跑 check/test） | `npm test; echo $?` |
| 检查/语法 | `npm run check` 通过：语法 **100/100** JS + `bash -n` 两脚本 + `docs:check` **16 项** + tasks 校验 **907 项** | 跨平台 | `npm run check` |
| 打包面 | `npm pack --dry-run --json` **108 文件**（无 tests/evals/node_modules） | — | `npm pack --dry-run --json`、[docs/store-evidence.md](docs/store-evidence.md) |
| 真驱动运行时 | `verify-runtime` **18/18**；默认 MCP transport 与 `CUA_DRIVER_TRANSPORT=cli` **各 18/18** | Windows 11 / cua-driver 0.52.13 | [EVIDENCE §56](docs/EVIDENCE.md)、[EVIDENCE §57](docs/EVIDENCE.md)、§59 |
| 真桌面动作闭环 | `live-action.e2e.mjs 3` **33/33 步**（0 失败；测试 Notepad 窗口按精确 HWND 关闭） | Windows 11 | [EVIDENCE §54](docs/EVIDENCE.md)、[EVIDENCE §57](docs/EVIDENCE.md)、§59 |
| 安全运行时探针 | `probe-safety-runtime` **13/13** | Windows 11 | [EVIDENCE §56](docs/EVIDENCE.md)、[EVIDENCE §57](docs/EVIDENCE.md)、§59 |
| eval oracle（全量） | **40/41 PASS + t13 SKIP**（0 FAIL/ENV/dirty；残留窗口/进程 0） | Windows 11 | [EVIDENCE §50](docs/EVIDENCE.md)（干净桌面基线；本轮因用户 Notepad 阻塞，见 §1.1） |
| eval oracle（S4 dirty） | **16/17 PASS + t13 SKIP**（0 FAIL/ENV/dirty；17 项 cleanup 全部通过） | Windows 11 | [EVIDENCE §50](docs/EVIDENCE.md)（同上） |
| 评测参数化/像素 | p01-p03 AC2 **3/3 PASS**；t21/t22/a11y01 × variant 1-3 AC2 **9/9 PASS** | Windows 11 | 历史记录（EVIDENCE）、`node tests/tasks.check.mjs` |
| 任务/阶段元数据 | 41 条任务：S1 10 / S2 5 / S3 26 / S4 17（成员 58）；`tasks.check` **907 项通过** | 跨平台（静态） | `node tests/tasks.check.mjs` |
| 官方 CUA 对比复验（官方来源/引用见 [docs/CU-COMPARE.md](docs/CU-COMPARE.md) §1.1） | 插件 **17/17 PASS**；官方 **16/17 PASS**（干净桌面前序轮次，仅 WPF `background_click` 已知限制）、**15/17**（本轮含用户 Notepad 前台环境，见 §1.1）；L2 双臂各 **9/9 PASS**（§59） | Windows 11 / dsh 0.3.0-rc.2 / opencode-go | [docs/CU-COMPARE.md](docs/CU-COMPARE.md) §2–§4、[EVIDENCE §53](docs/EVIDENCE.md)、[EVIDENCE §59](docs/EVIDENCE.md) |
| 默认路径优化（未发布工作树） | ✅ 默认路径中位 `ax_full` 4,543→762ms、`element_actions` 16,564→2,955ms、`coordinate_click` 14,351→1,541ms、`ptc_paste` 24,002→5,021ms；本轮复跑 72/72 PASS（default 中位 `ax_full` 741.9ms 等，见 §59） | Windows 11 / cua-driver 0.52.13 | `probe-plugin-perf.mjs`；[EVIDENCE §56](docs/EVIDENCE.md)、[EVIDENCE §59](docs/EVIDENCE.md)、[docs/CU-COMPARE.md](docs/CU-COMPARE.md) §5/§2–§3 |
| 持久进程/状态隔离复审修复（未发布工作树） | ✅ sidecar/MCP 代际与 stop/队列 deadline、lifecycle 清理、`lastClickTarget` 入 RuntimeState、移除 `lastActive`、request-scope 中性化与死代码清理；离线 37/1234、语法 100/100、pack 108、runtime MCP/CLI 18/18、safety 13/13、live 33/33 | Windows 11 / cua-driver 0.52.13 | [EVIDENCE §57](docs/EVIDENCE.md) |

> 当前工作树基线为离线 `1507` 项（42 套）、语法 `123/123`、pack `129` 文件；历史基线 `1443`（2026-12-24 alpha 迁移工作树）/`1440`（2026-12-18 工作树）/`1273`（0.9.0 发布前）/`1240`（0.8.0 发布前）、`18/18`、`127 文件`/`108 文件`、`119/119`/`100/100`、`16 项`、`907 项` 保持历史口径，与各自轮次记录对齐；逐轮原始日志（`evals/verify-runs/`、`evals/headless-runs/`、`%TEMP%` 报告）不入库。

### 1.3 2026-12-16 dsh 0.3.0-rc.3 真机与全量验证（未发布工作树）

> 历史记录：本轮 rc.3 兼容/审批超时/输入锁存改动后已提交推送 `7bd0f4f`（未发版）；本地 dsh 与 devDependencies 已升至 0.3.0-rc.3 / 3.20.1；未 bump/tag/push/publish。真机/probe 全部使用临时隔离 `DSH_HOME`/profile/helper 副本与本地 mock provider，精确 HWND/PID 清理，报告写 `%TEMP%`。

| 项 | 本轮结果 | 说明 |
|---|---|---|
| 离线测试 | ✅ `npm test` **37 套 / 1273 项 / 0 失败** | 新增 26 项：policy +6、config +2、action-bounds +7、runtime-state +3、PTC +2、native-dialogs +3、background-input +3 |
| 检查/打包 | ✅ `npm run check` 907 项（语法 100/100、docs:check 16、tasks 907）；`npm pack --dry-run --json` 108 文件；`git diff --check` 通过 | 无新发布文件、无 tests/evals 入包 |
| 真驱动运行时 | ✅ `verify-runtime` **18/18**（MCP）与 `CUA_DRIVER_TRANSPORT=cli` **18/18** | dsh 0.3.0-rc.3 / cua-driver 0.52.13；unref 修复前后均通过 |
| 真桌面动作闭环 | ✅ `live-action.e2e 3` **33/33** | 测试 Notepad 窗口按精确 HWND/PID UIA 关闭；复核 `matches=0`、无 Notepad |
| 安全运行时 | ✅ `probe-safety-runtime` **13/13** | 密码拒绝/TTL/stop-resume 锁存/驱动错误恢复 |
| eval oracle（S4） | ✅ **16/17 PASS + t13 SKIP** | 日志 `2026-12-16T12-10-35`；0 FAIL/ENV/dirty |
| eval oracle（全量） | ✅ **40/41 PASS + t13 SKIP** | 41 任务；t13 预期 SKIP；0 FAIL/ENV/dirty；日志 `2026-12-16T12-18-37` |
| dsh host 探针（mock provider） | ✅ restart **12/12**、fork **10/10**、ptc **8/8**、rc3 **13/13** | rc3：Chat 仅 `web_search`/`web_fetch` 允许清单（mock 实测 `["web_fetch"]`，无插件/官方 CUA 工具）、默认 `Provider：dsh-cua` 冲突提示、`ui-cua.enabled:false` 后无提示且 hybrid 面正常；临时隔离 `DSH_HOME` |
| 默认路径 perf | ✅ **72/72 PASS** | default/ablation ×3；cleanupFailures=0、clipboardRestoreFailures=0；报告 %TEMP% 临时文件（不入库），fixture 精确关闭 |
| 官方 CUA 对比 L1/L2 | 后续已补跑（2026-12-17，见 §1.5） | 插件 L1 17/17、官方 15/17（WPF 已知限制 + `show_activate` 环境）；L2 双臂 9/9（EVIDENCE §66） |

**新增修复**：持久 MCP transport 与 sidecar 子进程/stdio 空闲 unref、在途 ref，修复 rc.3 headless 回合结束后被空闲持久进程挂住不退出。详细记录见 [EVIDENCE §63](docs/EVIDENCE.md)。

### 1.4 2026-12-16 C28 残余延迟优化与 C23 官方主路由 probe/smoke（未发布工作树）

> rc.3 兼容/审批超时/输入锁存已提交推送 `7bd0f4f`；C28/C23 改动随后提交推送 `4b87562`（均未发版）。2026-12-17 对比测试重跑与复杂任务扩展随后随 `c04e50f` 提交推送（未发版）。

| 项 | 本轮结果 | 说明 |
|---|---|---|
| 离线测试 | ✅ `npm test` **37 套 / 1273 项 / 0 失败** | C28 新增 7 项：runtime-state +3、PTC +1、human.click +1、posture +2 |
| 检查/打包 | ✅ `npm run check` **907 项**（语法 100/100、docs:check 16、tasks 907）；`npm pack --dry-run --json` **108 文件**；`git diff --check` 通过 | 无 tests/evals 入包 |
| 真驱动运行时 | CLI ✅ **18/18**；默认 MCP 2026-12-17 补跑 ✅ **18/18** | 此前 MCP 选到用户 `DOSBox.exe` 窗口导致 `screen_zoom`/坐标元数据 4 项失败（12/18 ENV）；2026-12-17 在普通窗口 `ZCode.exe`（pid=36984, window_id=986236）补跑 18/18，ENV 已关闭（EVIDENCE §68） |
| 真桌面/安全 | ✅ `live-action.e2e 3` **33/33**；`probe-safety-runtime` **13/13** | 测试 Notepad 窗口按精确 HWND/UIA 关闭，复核无残留 |
| eval oracle | S4 ✅ **16/17 PASS + t13 SKIP**（日志 `2026-12-16T15-04-26`）；全量 **40/41 PASS + t13 SKIP**（日志 `2026-12-16T15-13-09`） | 0 FAIL/ENV/dirty；t13 预期 SKIP |
| 默认路径 perf | ✅ **72/72 PASS**（default/ablation ×3；cleanupFailures=0、clipboardRestoreFailures=0） | 命令 `node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3 --out %TEMP%/c28-perf-final*.json`；报告仅 `%TEMP%`，fixture 精确关闭 |
| C23 官方主路由 | ⚠️ **ENV（QUOTA）** | `probe-cache-ab.mjs` 已支持 official 多模型/轻重任务/wire 捕获；1 轮 `deepseek-flash` × dispatcher/expand × light/heavy smoke 在首个模型请求处返回 `dsh: QUOTA: Insufficient Balance`（steps=1/calls=0/oracle=false；cleanup=true）；正式矩阵、heavy、v4-pro 对照与 expand 后 wire 未执行；`expand` 保持 opt-in、默认 `dispatcher` |
| 证据 | [EVIDENCE §64](docs/EVIDENCE.md) / §65 | C28 实现/审计/回归与 C23 探针/smoke 记录 |



### 1.5 2026-12-17 官方 CUA vs 插件对比测试重跑（dsh 0.3.0-rc.3，提交 4b87562）

> 仅重跑 L1/L2 对比探针并更新文档；无代码改动，未重跑离线/runtime/live/safety/oracle/perf；记录时尚未提交，后续文档随 `c04e50f` 提交推送；未 tag/npm publish/部署。

| 项 | 本轮结果 | 说明 |
|---|---|---|
| L1 无模型矩阵（17 用例 × 双臂 × 3 轮） | 插件 ✅ **17/17 PASS（51/51 轮）**；官方 **15/17 PASS（45/51 轮）**（[EVIDENCE §66](docs/EVIDENCE.md)） | 官方 `background_click` WPF 0/3（已知限制）+ `show_activate` 0/3（`FOREGROUND_DENIED`，前台停留 HWND 68816 环境）；其余 15 用例两臂 3/3；清理记录 114 条全部 `closed=true`、`forcedExactPid=0`；剪贴板 6/6 |
| L2 同模型端到端（3 任务 × 双臂 × 3 轮） | 两臂 ✅ **9/9 PASS**，0 FAIL/ENV/timeout，`fatal=null` | 路由 `opencode-go/deepseek-v4.1-flash`；18 个 fixture 全部精确关闭、`forcedExactPid=0`；无残留探针进程/窗口 |
| L2 对比（官方 / 插件） | 中位 wall **65.7s / 27.8s**（总 701.4s / 295.9s）；steps **97 / 59**；calls **88 / 50**；总 token **1,999,793 / 684,179**；输出 **23,236 / 6,121**；工具错误 **1 / 0**；auto-consent **72 / 0** | 总 wall −57.8%、总 token −65.8%、输出 −73.7%、非缓存输入 −30.6%；逐任务中位 wall form 71.8→27.2s、scroll 98.9→49.0s、visual 59.5→23.1s；官方 rc.3 每轮含 1 次 `skill` 调用与 8 次 consent |
| 证据 | [EVIDENCE §66](docs/EVIDENCE.md)、[CU-COMPARE](docs/CU-COMPARE.md) §2–§4 | 报告在 `%TEMP%/cu-compare-l1-rerun-2026-12-17.json`、`%TEMP%/cu-compare-l2-rerun-2026-12-17.json`，不入库；2026-12-15 rc.2 详细表见 EVIDENCE 附录 B |

### 1.6 2026-12-17 复杂综合任务对比扩展（workflow / formflow / dualwin）

> 插件运行时基线为提交 `4b87562`；在其上新增对比夹具/探针任务并运行真实模型对比（记录时尚未提交，随后随 `c04e50f` 提交推送）；未改插件运行时代码，未重跑离线/runtime/live/safety/oracle/perf；未 tag/npm publish/部署。

| 项 | 本轮结果 | 说明 |
|---|---|---|
| 夹具/探针扩展与自检 | ✅ `cu-compare-fixture.mjs` 新增 `form` WPF 夹具与窗口位置选项；`probe-cu-compare-model.mjs` 新增 `workflow`/`formflow`/`dualwin` 与多夹具支持（`fixtureSpecs`/`fixtureStates`） | 真实驱动 + 插件适配器夹具自检：form 达到 `APPROVED:Alice-7K2|CUA-42`；dualwin 两夹具 HWND/PID 不同；三者精确关闭 `closed=true,exitCode=0,forcedExactPid=false`；`node --check` 通过 |
| 复杂综合任务对比（3 任务 × 双臂 × 3 轮） | 两臂 ✅ **9/9 PASS**，0 FAIL/ENV/timeout，`fatal=null` | 路由 `opencode-go/deepseek-v4.1-flash`；`workflow`/`formflow`/`dualwin` 每任务 3/3；oracle 终态与精确一次副作用全部通过；24 个 fixture 全部精确关闭、`forcedExactPid=0` |
| 逐任务中位（官方 / 插件） | `workflow` 242.1s/20 steps/19 calls → **105.2s/19/18**；`formflow` 139.9s/15/14 → **46.0s/11/10**；`dualwin` 69.8s/12/11 → **55.5s/12/11** | wall −56.5% / −67.1% / −20.5%；steps −5.0% / −26.7% / 0%；calls −5.3% / −28.6% / 0%；`dualwin` 官方 r1 246.74s/24 steps 为长尾 |
| 合计（官方 / 插件） | 总 wall **1,410.6s / 616.4s**（−56.3%）；steps **153 / 122**；calls **144 / 113**；总 token **4,333,116 / 1,786,522**（−58.8%）；输出 **56,227 / 17,782**（−68.4%）；工具错误 **1 / 1**；auto-consent **81（9/轮）/ 0** | 单次中位 wall 150.9s / 55.5s；总 token 中位 435,458 / 157,618；官方 144 calls = 135 `cua_run_code` + 9 `skill`，插件 113 = 58 `screen_observe` + 55 `computer_do` |
| 证据 | [EVIDENCE §67](docs/EVIDENCE.md)、[CU-COMPARE](docs/CU-COMPARE.md) §3.1 | 报告在 `%TEMP%/cu-compare-l2-complex-2026-12-17.json`、`%TEMP%/cu-compare-l2-complex-2026-12-17.log`，不入库；无残留探针进程/窗口/临时目录 |

**边界**：任务仍为自建 WPF 夹具（`dualwin` 为同屏两窗口，非多应用/Office/浏览器任务）；n=3 单机脏桌面仅方向性；L2 路由为 `opencode-go/deepseek-v4.1-flash`（回退路由），不代表官方 DeepSeek API `deepseek-flash` addition-only 主路由结论；对比文档与 `evals/` 夹具/探针扩展已随 `c04e50f` 提交推送（插件运行时基线仍为 `4b87562`）。

### 1.7 0.9.0 发布前门禁与最近一次完整通过（2026-12-17，EVIDENCE §69）

> 0.9.0 发布前门禁在干净提交 `99d4351`（版本 bump）上执行；工作树与发布代码一致；桌面无用户 Notepad（`NO_NOTEPAD`）；live-action 留下的测试 Notepad 窗口按精确 HWND/PID 用 UIA `WindowPattern.Close` 关闭并复核无残留。

| 项 | 本轮结果 | 说明 |
|---|---|---|
| 离线检查/测试/pack | ✅ `npm run check` **907 项**（语法 100/100、docs 16、tasks 907）；`npm test` **37 套 / 1273 项 / 0 失败**；`npm pack` **108 文件** | exit 0；`git diff --check` 通过；`version=0.9.0` |
| 真驱动运行时 | ✅ `verify-runtime` **18/18**（默认 MCP）与 `CUA_DRIVER_TRANSPORT=cli` **18/18** | cua-driver 0.52.13；默认 MCP 测试窗口 `ZCode.exe` |
| 真桌面/安全 | ✅ `live-action.e2e 3` **33/33**；`probe-safety-runtime` **13/13** | live 测试留下的 Notepad 窗口按精确 HWND/PID UIA 关闭；复核无 Notepad 残留 |
| eval oracle（S4） | ✅ **16/17 PASS + t13 SKIP** | 日志 `evals/verify-runs/2026-12-17T05-36-59`；0 FAIL/ENV/dirty |
| eval oracle（全量 41 任务） | ✅ **40/41 PASS + t13 SKIP** | 日志 `evals/verify-runs/2026-12-17T05-44-24`；0 FAIL/ENV/dirty |
| 默认路径 perf | ✅ **72/72 PASS** | default/ablation ×3；cleanupFailures=0、fixture 72/72 精确关闭、forced=0、剪贴板 6/6；报告 `%TEMP%/rel09-perf.json` |
| 官方 CUA 对比 | 非发布门禁；2026-12-17 已重跑 L1/L2 与复杂综合任务 | 插件 L1 17/17、官方 15/17（WPF `background_click` 已知限制 + `show_activate` 环境）；L2 双臂 9/9；复杂任务双臂各 9/9（EVIDENCE §66/§67） |

**发布判断**：0.9.0 发布前门禁通过并已完成发布：tag `v0.9.0`（`cab2d14`）、npm `dsh-win-computer-use@0.9.0`（latest，108 文件）、web profile 已安装 0.9.0 并重启（备份 `dsh-win-computer-use.0.8.0-kept`，PID 20032 监听 3080，HEAD `/` 401）；记录见 [PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md) §10 与 [EVIDENCE §69/§70](docs/EVIDENCE.md)。
### 1.8 2026-12-17/18 工作树（0.9.0 后，未发布、未提交）

> 在 `v0.9.0` 之后新增阶段 1/2/3/4：回执/验证/generation fence/观察帧与有界/DWM 诊断/宿主窗口保护/诊断、opt-in `computer_batch`、可选视觉增强（OCR/像素/SoM/弹窗/visual_expect，默认 off）；2026-12-18 完成能力—应用面与内部缺陷审计修复（D1–D10：OCR 共享脱敏/截断 fail-closed、弹窗范围与 OCR 摘要、region 基线生命周期、像素零阈值、`verify_region` 清理/回退后置、batch dry-run 完整校验与安全步骤回执、trajectory 结构化字段、pipeline 错误 meta、hostWindowGuard 显式目标与 PTC 授权修复）；版本仍为 0.9.0，未 commit/push/tag/npm publish/部署。

| 项 | 本轮结果 | 说明 |
|---|---|---|
| 离线测试 | ✅ `npm test` **41 套 / 1443 项 / 0 失败**（2026-12-24 工作树；历史 2026-12-17/18 为 1440） | 能力—应用面：`capability-catalog.test.mjs` 10、`dispatcher.test.mjs` +6、`contracts.test.mjs` +1；缺陷修复（D1–D10）：`visual-enhance` 39→54（+15）、`batch` 26→48（+22）、`contracts` +7、`trajectory` 20→24（+4）、`ptc` 212→213（+1），合计 +49；41 套全部通过 |
| 检查/语法 | ✅ `npm run check` 通过：语法 **119/119** JS + `bash -n` 2 脚本 + `docs:check` 16 项 + tasks 校验 **907 项** | 新增 11 个 lib JS + 6 个 evals 发布聚合 JS（release-live/release-fixture/4 phase） |
| 打包 | ✅ `npm pack --dry-run --json` **127 文件**（无 tests/evals/node_modules） | 新增 5 个只读/可选 `tools/*.ps1`、11 个 lib 模块、docs/DESIGN-PRINCIPLES.md 与 docs/CAPABILITY-MAP.md；`package.json` 权限 commands 同步 |
| 设计原则 | ✅ 新增 [docs/DESIGN-PRINCIPLES.md](docs/DESIGN-PRINCIPLES.md)，同步 docs/README、README、ARCHITECTURE、ROADMAP §8/§9 与 ENHANCEMENTS-AB | 规范性文档；不改变默认行为、工具/配置/错误码 |
| 能力—应用面 | ✅ 新增 [docs/CAPABILITY-MAP.md](docs/CAPABILITY-MAP.md)（24 能力 / 9 条件类 / 9 任务族）与 `lib/capabilityCatalog.js`；`computer_do` catalog 支持能力/应用查询、status diagnostics 加 `capabilitySurface` | 新套件 `capability-catalog.test.mjs` 10 项、dispatcher +6、contracts +1；不新增工具/配置/action，默认行为不变 |
| 缺陷审计修复（D1–D10） | ✅ 视觉 OCR 共享脱敏/截断 fail-closed、`computer_popup` pid/可见顶层校验+OCR 摘要、region_changed 基线代次/TTL/清理/重抓、像素零阈值与逆序拒绝、`verify_region` discard/fallback 后置合并/子检查隔离、`expect_effect` 安全结果、batch dry-run 完整校验+安全步骤摘要、trajectory 白名单结构化/计数、pipeline 错误 meta not_sent、hostWindowGuard 显式目标与 PTC 授权 | 离线 +49 项（visual-enhance +15、batch +22、contracts +7、trajectory +4、ptc +1）；默认 off/25 工具/38 配置键/action 枚举不变；详见 EVIDENCE §74 |
| 发布前真机聚合 | ✅ `evals/release-live.mjs` **81/81**（runtime 18/18、features 17 项全过、safety 13/13、notepad 33/33；共享 release-fixture/插件进程/驱动会话，fixture cleanup closed=true；EVIDENCE §75） | 旧 `verify-runtime.mjs`/`probe-safety-runtime`/`probe-features-live`/`live-action.e2e` 保留兼容封装；oracle 全量一次输出 S4 阶段汇总；详见 EVIDENCE §75 |
| 真机运行时 | ✅ `verify-runtime` **18/18**（默认 MCP）与 `CUA_DRIVER_TRANSPORT=cli` **18/18** | exit 0；测试窗口 `T3 Code (Beta).exe` pid=58004 window_id=199872；cua-driver 0.52.13 |
| 真桌面/安全 | ✅ `live-action.e2e.mjs 3` **33/33**；`probe-safety-runtime` **13/13**（2026-12-18 复跑 13/13，EVIDENCE §74） | exit 0；live 目标窗口按精确 HWND（2559784/2363098，pid 35264）UIA `WindowPattern.Close` 清理并复核无 Notepad 残留；运行前无用户 Notepad |
| eval oracle | ✅ 全量单次 **40/41 PASS + t13 SKIP**（阶段汇总 S4 **16/17 PASS + t13 SKIP**） | exit 0；0 FAIL/ENV/dirty；日志 `evals/verify-runs/2026-12-18T08-41-16`（gitignored）；发布门禁不再重复跑 `--stage S4`；详见 EVIDENCE §75 |
| 新特性真机探针 | ✅ `evals/probe-features-live.mjs` **17/17 PASS**（2026-12-18 复跑，EVIDENCE §74；初跑 §71） | 自建 WinForms 主窗+owned popup，精确 HWND/PID 清理（复跑 fixture pid=8796 已退出）；OCR/SoM 标注/`verify_region`/`region_changed`/`visual_expect`/`computer_popup`（capture 仅 OCR 摘要）/`computer_batch`/`observe_after`/`expect_effect`/默认 off 拒绝 |
| 默认路径性能 | ✅ `probe-plugin-perf --profiles default,ablation --rounds 3` **72/72 PASS** | `runs=72 failures=0 cleanupFailures=0 clipboardRestoreFailures=0`；报告 `%TEMP%/cu-plugin-perf-features-2026-12-17.json` |
| host 探针（mock provider） | ✅ restart **12/12**、fork **10/10**、ptc **8/8**、rc3 **13/13**（EVIDENCE §71） | 临时 `DSH_HOME`/profile；expand observe 现新增 2 工具（`screen_zoom`+`computer_popup`），初始可见工具数 25 / 展开后 27 |
| 真实模型增强 A/B（2026-12-17，[ENHANCEMENTS-AB](docs/ENHANCEMENTS-AB.md) / EVIDENCE §72） | ✅ SoM：plain/annotate 均 3/3（annotate wall +622%、billable +379%）；tree：full/bounded 均 3/3（结果字符 -71.6%、uncached input -32.4%、billable -31.1%）；batch：sequential/batch 均 3/3（steps -50%、calls -60%、wall -36.9%、promptTokens -53.7%） | 3 轮/臂、opencode-go/deepseek-v4.1-flash、自建 WinForms fixture；ENV 重试剔除；33 run 全部精确清理；OCR +50ms / annotate +90–144ms 热态，pixel helper ~30ms |

### 1.9 2026-12-24 本机 dsh 升级 0.4.0-alpha.1：差异审计、作用链路核对与基础测试

> 大版本更新：dsh 0.4.0-alpha.1 升级 Cordis 4.2.2-alpha.3（关联服务键 `:`、监听器选项对象）、Agent/SubAgent（移除 `outputSchema`/`structured`、`agentCarrier`/`parentAgentOptionsForDelegation` 等）、Session/workspace 环境与被 fork 重构、PTC 沙箱提权；官方 CU 升级 `relative`→`normalized`、新增 `mouseMove(...,{moveBy:true})`、系统输入默认开启与首次审批、`simulateUserInput`、animations 暂停态、MCP elicitation 严格化并重建 native helper。插件将兼容范围扩为显式覆盖 alpha 的 `>=0.2.2-rc.1 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`，同步 devDependencies `@deepseek-ai/dsh-tools 0.4.0-alpha.1` / `schemastery 3.20.2-alpha.3`，修复 `computer_task` 从 alpha `SubagentResult.output` 解析 JSON，并把官方对比探针改用 `normalized:true`。未修改用户 `~/.dsh`/web profile；未重跑全量 oracle/perf/对比/A-B；未 commit/push/tag/publish。

| 项 | 本轮结果 | 说明 |
|---|---|---|
| 版本变化审计 | ✅ 宿主 Cordis/事件/Subagent/Session/workspace/PTC/官方 CU 变更已逐项核对 | 升级指南 13 项（agent-carrier、auxiliary-models、cordis-associate-colon、cordis-event-options、job-registry-detach、new-file-preview-removal、pi-ai 1.11 catalog、subagent-parent-options、workspace-* 等）；官方 CU：`normalized`/`moveBy`、系统输入默认开启、`requireSystemInputApproval` 默认 true、审批失败 `SYSTEM_INPUT_APPROVED`、`simulateUserInput`、`cua/operation-submit` 仅 Agent 提交操作、animations 暂停态、MCP 严格 form elicitation；EVIDENCE §77 |
| 兼容范围/依赖 | ✅ `engines.dsh` 与 peer 显式扩到 `>=0.2.2-rc.1 <0.4.0-0 \|\| >=0.4.0-alpha.1 <0.5.0-0`；devDeps `dsh-tools 0.4.0-alpha.1` / `schemastery 3.20.2-alpha.3` | 旧 `>=0.2.2-rc.1 <0.4.0-0` 不匹配 prerelease `0.4.0-alpha.1`；`package-lock.json` 20 包同步 |
| `computer_task` | ✅ unit T11（3 项新断言）+ 真实宿主 `--mode task` **6/6** | alpha 移除 `outputSchema`/`structured`；回执从 `SubagentResult.output` 文本解析 JSON 并明确标注“未经宿主 schema 校验”，仍保留旧宿主 `structured` 路径；真实 host 观察到 parent/child/parent 3 次 mock 请求 |
| 离线测试 | ✅ `npm test` **41 套 / 1443 项 / 0 失败** | 新增 task T11 3 项；历史 1440 为 2026-12-18 基线 |
| 检查/打包 | ✅ `npm run check` 通过（语法 **119/119**、docs:check 16、tasks 907）；`npm pack --dry-run --json` **127 文件** | exit 0；evals/tests 不入包 |
| 真机聚合 | ✅ `node evals/release-live.mjs` **81/81** | runtime 18/18（4196ms）、features 17 项全过（9972ms）、safety 13/13（5652ms）、notepad 33/33（44065ms）；fixture `closed=true` |
| 真驱动 CLI | ✅ `CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` **18/18** | cua-driver 0.52.13；只读观察 T3 Code 窗口 |
| 官方 CU alpha 协议冒烟 | ✅ official 臂 coordinate_click/scroll/drag 各 **1/1 PASS** | `probe-cu-compare.mjs` 迁移 `normalized:true` 后实测；fixture 精确关闭；未跑完整 L1/L2 |
| dsh host 探针 | ✅ restart **12/12**、fork **10/10**、ptc **8/8**、rc3 **13/13**、task **6/6** | 临时隔离 `DSH_HOME`/profile + 本地 mock provider；alpha 宿主初始工具数 24、expand observe 后 26（比 rc.5 少 1 个宿主内置工具）；expand/toolHistory/重启/fork/PTC 下一步 SDK/Chat 过滤/官方 provider 冲突与关闭/真实 `computer_task` 委派均通过 |
| 清理 | ✅ fixture `closed=true forcedExactPid=false`；Notepad 精确 PID 28024 `CloseMainWindow()` 两次（启动/关联 PID 55164、37876 随同退出），复核 `NO_NOTEPAD` | 未按进程名杀；运行前 `NO_NOTEPAD` |
| 边界 | 未在 alpha.1 重跑全量 oracle/perf/官方 CU 对比/真实模型 A/B；未直接触发 guarded 审批；未修改用户 profile | 最近完整历史记录为 rc.3/0.3.0-rc.5（EVIDENCE §63–§76） |


### 1.10 2026-12-24 官方 CU 0.4 吸收与改进（阶段 1–4，未发布）

> 按 [IMPROVEMENT-PLAN](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/IMPROVEMENT-PLAN.md) 与三个拍板设计点实施：嵌套 `autonomy.systemInput:auto/ask/deny`（默认 auto，不增顶层 38 配置键，`locked` 不自动强制 deny）、系统输入与窗口激活/焦点分离、严格前置失败语义、测试专用外部输入干扰探针、PTC `normalized` 别名/`moveBy` 诊断、Windows 键名规范化、provider alpha 提示/短版干扰层级。版本仍 0.9.0；未 commit/push/tag/npm publish/部署；未修改用户 `~/.dsh`/web profile。

| 项 | 本轮结果 | 说明 |
|---|---|---|
| 配置/策略 | ✅ `autonomy.systemInput` 嵌套默认 `auto`；`ask` 会话级审批（`system-input` 缓存、子 Agent 拒绝/不继承）；`deny` 拒绝显式前台/组合键/修饰键/真实指针/私有拖拽/B1–B3 并禁止 `deliveryMode=auto` 自动 L2/L3；后台 UIA/PostMessage/B0、只读与 `computer_activate`/`show`/`app_launch(bring_to_front)` 仍可用 | `lib/systemInput.js`/`lib/keyChord.js`/`lib/roles.js`；`policy.js` 多 approvals 顺序审批；`pipeline.js` 单次工具上下文 + `cuaDeliver` 升级前门禁；`locked` 语义不回归 |
| 严格失败/回执 | ✅ 已批准/允许的前置激活失败且未发送 → `SYSTEM_INPUT_ACTIVATION_FAILED` / `[system_input_activation_failed]`（`actionSent:false`、`dispatchStatus:not_sent`、`retry:reobserve`），保留快照与批准缓存；L1/L2 已尝试或 `unverifiable` 路径不误标 `not_sent` | `lib/foreground.js`/`lib/cua.js`；`bring_to_front` 超时仍 `OPERATION_TIMEOUT` |
| PTC/键名 | ✅ PTC `normalized` 别名（`normalized:true`→内部 `relative:true`、`false`/省略像素、与 `relative:true`/`elementId` 互斥、0–999 整数）；`mouseMove({moveBy:true})` `CAPABILITY_OPTION_UNAVAILABLE` 零派发；键名别名归一（`enter→return`/`esc→escape`/`page_up→pageup`/`arrowup→up`/`del→delete`，`delete` 不映射 `backspace`；未知键 `[invalid_key]`/`INVALID_ARGUMENT`）；内层 `INPUT_CLEANUP_SUSPECT` PTC 映射修复 | `lib/ptc/{protocol,facade,tool-interact,tool-app,tool-core}.js`、`facade.d.ts`；`cua-driver 0.52.13 describe press_key/hotkey` 词表核对 |
| 离线测试 | ✅ `npm test` **42 套 / 1507 项 / 0 失败**（新增 64 项：system-input 23、policy +15、ptc +19、config +3、key.xaml +4） | `tests/system-input.test.mjs`（真实 pipeline/cuaDeliver/foreground + 假 transport）；`tests/policy.test.mjs` P36–P44/I17–I22；`tests/ptc.test.mjs` F2j–F2o/F3a–F3m；`tests/config.plumbing.mjs` B18d–f；`tests/key.xaml.mjs` K37–K40 |
| 检查/打包 | ✅ `npm run check` exit 0（语法 **123/123** JS + `bash -n` 2 脚本 + `docs:check` 16 项 + tasks **907 项**）；`npm pack --dry-run --json` **129 文件**；`git diff --check` 通过 | 新增 `lib/keyChord.js`/`lib/systemInput.js`；evals/tests 不入包 |
| 外部输入干扰探针 | ✅ `node evals/probe-external-input.mjs --rounds 3` **63 PASS / 0 BLOCKED / 0 ENV / 0 FAIL**（每轮 21 项；durationMs≈338s；报告 `%TEMP%`） | 合成外部输入（不作为真实用户证据）：inputGap/observe 不计 idle、B0–B3 `desktop_busy` 与还原字段、foreground 恢复与严格失败、两实例快照/stop/全局输入锁存；fixture 18/18 `closed=true forcedExactPid=false`；background app 3/3 closed；motion 9/9 restored |
| 真机聚合/运行时 | ✅ `evals/release-live.mjs` **81/81**（runtime 18/18（3203ms）、features 17 项全过（8805ms）、safety 13/13（5513ms）、notepad 33/33 29588ms；fixture `closed=true forcedExactPid=false`）；CLI `verify-runtime.mjs` **18/18** | Notepad 残留测试标签 `LIVE-E2E-541092.txt` 按精确 PID 15704 `CloseMainWindow()` 两次关闭并确认进程退出、无 Notepad 残留（不按进程名杀）；运行前无用户 Notepad |
| dsh host 探针 | ✅ restart **12/12**、fork **10/10**、ptc **8/8**、rc3 **13/13**、task **6/6** | 临时隔离 `DSH_HOME`/profile + mock provider；alpha 初始工具 24、expand 后 26；toolHistory 重启/fork、PTC 下一步 SDK、Chat 过滤、provider 冲突/关闭、真实 task 委派 |
| 未做/边界 | ⏳ 未重跑全量 oracle/perf/官方 API 主路由/真实模型 A/B；P3 `agent/paused` 未实施 | 官方 CU alpha.1 L1/L2 与综合任务对比见 §1.11/EVIDENCE §79（2026-12-24）；不把未跑写成通过；旧 EVIDENCE §77 记录保留 |

### 1.11 2026-12-24 官方 CU alpha.1 对比复跑（L1 + L2 默认三任务 + 综合任务）

> 环境：Windows 11 x64 / dsh 0.4.0-alpha.1 / cua-driver 0.52.13 / Node v24.22.3；L2 路由 `opencode-go/deepseek-v4.1-flash`（`opencode go 6649`，key 运行时读本地配置、不打印/不落盘）；脏桌面、用户 `dsh web`/helper 未操作；报告只写 `%TEMP%`，未入库；工作树未 commit/push/tag/publish。EVIDENCE §79、[CU-COMPARE](docs/CU-COMPARE.md) §0。探针加固（`evals/probe-cu-compare.mjs`）：`waitQuiet` 1600→2600ms/8000ms；`input_gap` setup 前等 5600ms 静默（不达 ENV）、reject 后 quiet2 12s、quiet2 未达/accept `USER_ACTIVE` 归 ENV；不改产品默认/协议，`node --check` 通过。

| 项 | 本轮结果 | 说明 |
|---|---|---|
| L1 全量矩阵（17 用例 ×2 臂 ×3 轮） | 官方 42/51 轮 PASS（12 例 3/3；`background_click` 0/3、`show_activate` 0/3；`input_gap` r3/`drag` r1/`paste` r3 各 1 次真实桌面输入干扰）；插件 50/51（仅 `input_gap` r2 setup-activate 被上一臂残留输入 `USER_ACTIVE` 拒绝） | 102 轮次，报告 `%TEMP%/cu-compare-l1-alpha-2026-12-24.json`；108 个 `withFixture` 清理（114 条记录）全部 `closed=true forcedExactPid=0`；剪贴板 6/6；官方 MCP `exitCode=0` |
| L1 加固复跑（input_gap,drag,paste ×3 轮） | `input_gap` 官方 2/3 PASS+1 ENV、插件 **3/3**；`drag` 双方 **3/3**；`paste` 官方 **3/3**、插件 2/3+1 ENV（实时输入 idle=15ms；全量轮次插件 3/3） | 18 条清理记录全部 `closed=true forcedExactPid=0`；剪贴板 6/6；报告 `%TEMP%/cu-compare-l1-rerun-cases-alpha.json`；综合口径插件 **17 个用例全过**、官方 **15/17 具备通过能力**（14 例 3/3 + `input_gap` 2/3+ENV） |
| L2 默认三任务（form/scroll/visual ×3 轮） | 官方 **8/9 PASS + 1 ENV**（form r1 360s 超时：11 steps/10 `cua_run_code`，模型误选 Firefox 窗口反复搜索；同任务 `--timeout-min 10` 复查 **1/1 PASS 92.47s**）；scroll/visual 官方 3/3；插件 **9/9 PASS**（form 3/3、scroll 3/3、visual 3/3，0 toolErr/0 consent） | 报告 `%TEMP%/cu-compare-l2-alpha-2026-12-24.json`（2026-12-24T13:21:07Z–13:59:42Z，exit 0）；18 fixture 全部精确关闭；复查报告 `%TEMP%/cu-compare-l2-form-r1-retry-alpha.json`（1 fixture 关闭） |
| L2 指标（仅 PASS 运行） | 官方 wall 1,238.7s / steps 116 / calls 108（8 skill + 100 cua_run_code）/ toolErr 2 / consent 113 / 总 token 2,867,262（非缓存 211,856、cacheRead 2,619,231、输出 36,175）；插件 wall 658.7s / steps 60 / calls 51（observe 30 + do 21）/ toolErr 0 / consent 0 / 总 token 665,359（83,976 / 574,384 / 6,999） | 插件总 token −76.8%、输出 −80.7%、wall −46.8%、steps −48.3%、calls −52.8%；含官方 ENV 全部 9 次：wall 1,600.4s、steps 127、calls 119（9 skill+110 cua）、总 token 3,111,934、consent 129；n=3 单机脏桌面、模型延迟波动大，仅方向性 |
| 综合任务（workflow/formflow/dualwin ×3 轮） | 官方 **5/9 PASS + 4 FAIL**（workflow 0/3 三次 `selected=""`；formflow 3/3；dualwin 2/3 r3 窗口 A `submits=2`）；插件 **8/9 PASS + 1 FAIL**（workflow 2/3 r1 `clicks=2`；formflow 3/3；dualwin 3/3）；24 fixture 全关（`closed=true forcedExactPid=0`）；官方 wall 1,499.7s→插件 660.1s、总 token 4,285,588→1,795,728；报告 `%TEMP%/cu-compare-l2-complex-alpha-2026-12-24.json` | 2026-12-24T14:02:05Z–14:39:10Z，18 次运行，exit 0；两臂 0 ENV/timeout；详见 EVIDENCE §79、CU-COMPARE §0.4 |
| 边界 | 未重跑官方 API 主路由（`deepseek-flash`/`deepseek-v4-pro`，历史 QUOTA）、`probe-plugin-perf` 72、全量 oracle、Web PTC 探针、真实模型 A/B；官方 `background_click` WPF 0/3 为已知限制、`show_activate` 0/3 为 ZCode 前台锁环境；L1 ENV 不冒充 PASS | 详见 EVIDENCE §79、CU-COMPARE §0 |

### 1.12 2026-12-24 0.10.0-dev.0 dev 预发布门禁（对应 dsh 0.4.0-alpha.1）

> 按用户 2026-12-24 决策：dsh alpha 对应 **dev 预发布**（npm dist-tag `dev`），**仅在 dsh rc 版本发布正式版**（更新 `latest` 并执行 §3 全量门禁）。版本准备提交 `e0d5f5f` 干净工作树上执行；报告/日志只写 `%TEMP%`，详见 EVIDENCE §80 与 [PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md) §3.5。

| 门禁 | 结果 | 说明 |
|---|---|---|
| `npm run check` | ✅ 语法 **123/123**、`docs:check` 16 项、tasks **907** 项 | exit 0 |
| `npm test` | ✅ **42 套 / 1507 项 / 0 失败** | exit 0 |
| `npm pack --dry-run --json` | ✅ `version=0.10.0-dev.0`，**129 文件**，无 tests/evals/node_modules | 发布包面不变 |
| `evals/release-live.mjs` | ✅ **81/81**（runtime 18/18 4067ms、features 17 项全过 10260ms、safety 13/13 5784ms、notepad 33/33 40398ms） | fixture `closed=true forcedExactPid=false`；Notepad 测试标签按精确 PID 34392 关闭，复核无残留 |
| CLI `verify-runtime.mjs` | ✅ **18/18** | `CUA_DRIVER_TRANSPORT=cli` |
| 正式版全量门禁（oracle 41 / perf 72 等） | ⏳ 未在 dev 阶段重跑 | 按策略留待 dsh rc 正式版发布；不把未跑写成通过 |

## 2. 当前验证矩阵（功能与契约）

| 验证面 | 当前结果 | 平台 | 证据 |
|---|---|---|---|
| 自治策略 (`policy.test`) | 2026-12-24 当前工作树 **72 项**；auto 零提示、locked fail-closed、guarded 会话缓存与按 Agent 隔离、`approvalTimeoutMs` 透传/超时 fail-closed 不缓存、子 Agent 真实指针 deny、relative 坐标/图像预检、`aumid:`/`path:` 身份；`systemInput` auto/ask/deny 纯矩阵、组合审批、B1–B3 分类与升级策略；集成 deny/ask 零派发 | Windows（离线） | `node tests/policy.test.mjs`、[docs/AUTONOMY.md](docs/AUTONOMY.md) |
| 系统输入策略与严格失败 (`system-input.test`) | 2026-12-24 当前工作树 **23 项**：真实 pipeline/cuaDeliver/foreground；deny 零派发/保留快照/后台仍可用；auto 升级拒绝与 unverified 不误标 not_sent；ask 批准缓存/拒绝/子 Agent；严格前置失败 `SYSTEM_INPUT_ACTIVATION_FAILED`/not_sent/reobserve 保留快照与批准缓存；`config.plumbing` B18d–f 3 项 | Windows（离线） | `node tests/system-input.test.mjs`、[docs/AUTONOMY.md](docs/AUTONOMY.md)、[docs/ERRORS.md](docs/ERRORS.md) |
| 外部输入干扰（合成输入，仅评测） | 2026-12-24 3 轮 **63 PASS / 0 FAIL**（单轮 21 项）：inputGap 打断/observe 不计 idle/后台不受影响；B0–B3 desktop_busy 与光标/窗口/BlockInput 还原；foreground 恢复/严格失败；多实例快照隔离/stop 锁存/全局输入锁存；fixture 精确 HWND/PID 清理 | Windows 11 / 0.52.13 | `node evals/probe-external-input.mjs --rounds 3`、[EVIDENCE §78](docs/EVIDENCE.md) |
| 全局输入安全锁存/清理语义 | 离线 **action-bounds SL1–SL7**、**background J5b–J5d**、**native N10b/N19/N20**、**runtime-state RS12/RS12b/RS13**、**PTC F2f2/F2f3** 通过；真机待复验 | Windows（离线） | `docs/TESTING.md` §3.1、[EVIDENCE §63](docs/EVIDENCE.md) |
| PTC 兼容面（0.7.0） | 离线 PTC 185→203 项；`selectText` 真机 **8/8**；`paste` 真机 live **8/8**；`inputGap` 真机 live **8/8**；`hold_ms` 被 0.52.13 schema 拒绝并 fail-closed（`CAPABILITY_OPTION_UNAVAILABLE`）；`probe-uia-text` 8/8 PASS | Windows 11 / cua-driver 0.52.13 | [EVIDENCE §42](docs/EVIDENCE.md)、[EVIDENCE §47](docs/EVIDENCE.md)、[EVIDENCE §53](docs/EVIDENCE.md)、[docs/PTC.md](docs/PTC.md) |
| PTC selectText 策略/密码硬化、systemInput/normalized/moveBy/键名（当前工作树） | 离线 PTC **232 项**（含 C20b 快照直通；F2f2/F2f3 guided 超时与输入锁存、F2d–F2i selectText 策略/密码；F2j–F2o systemInput deny/ask 与 capabilities；F3a–F3m normalized 别名/互斥/越界、moveBy 诊断、键名规范化与 facade 透传；内层 INPUT_CLEANUP_SUSPECT 映射）；`selectText` 按 `computer_key` 重授权且密码元素返回 `password_protected`；helper `uia-text.ps1` 跳过 `IsPassword`；`tests/ptc.test.mjs` 全过 | Windows（离线） | `node tests/ptc.test.mjs`、[EVIDENCE §60](docs/EVIDENCE.md)、[EVIDENCE §63](docs/EVIDENCE.md) |
| 动态展开面 `surfaceMode=expand`（实验性、opt-in） | 离线 `dynamic-surface.test` **71 项**；2026-12-16 dsh 0.3.0-rc.3 host 探针 restart **12/12**、fork **10/10**、ptc **8/8**、rc3 **13/13**（前序 rc.2 见 §51）；**2026-12-24 dsh 0.4.0-alpha.1 复跑 restart 12/12、fork 10/10、ptc 8/8、rc3 13/13、task 6/6（§1.9）**；dsh 0.2.2-rc.5 真实宿主降级 **8/8**；真实模型 `opencode-go/deepseek-v4.1-flash` 3×3 缓存/成本实验 **9/9 pass**（dispatcher/hybrid/expand 中位 hit 94.91%/96.13%/97.34%；expand 无重复步数收益且 total token 更高；该路由无 `toolUpdate` 声明 → 保持 opt-in、默认 `dispatcher`）；DeepSeek 官方 `deepseek-flash` addition-only 主路由未测 | Windows 11 / dsh 0.4.0-alpha.1 / 0.2.2-rc.5 | [EVIDENCE §46](docs/EVIDENCE.md)、[EVIDENCE §47](docs/EVIDENCE.md)、[EVIDENCE §49](docs/EVIDENCE.md)、[EVIDENCE §51](docs/EVIDENCE.md)、[EVIDENCE §77](docs/EVIDENCE.md)、[docs/DYNAMIC-SURFACE.md](docs/DYNAMIC-SURFACE.md) §5 |
| dsh 兼容基线 | 兼容范围 `>=0.2.2-rc.1 <0.4.0-0 \|\| >=0.4.0-alpha.1 <0.5.0-0`；当前 0.4.0-alpha.1 已实测基础链路（离线 42/1507、release-live 81/81、CLI verify-runtime 18/18、host restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13 / task 6/6；外部输入探针 3 轮 63 PASS/0 FAIL，EVIDENCE §78）；0.3.0-rc.3 全量门禁（含 oracle/perf）见 §1.3/§1.8 与 EVIDENCE §63/§75；rc.2/rc.5 历史验证见 §51/§1.9 与 EVIDENCE §76；0.2.2 路径保留（`{ when }` 门控） | Windows 11 / dsh 0.4.0-alpha.1 | [EVIDENCE §77](docs/EVIDENCE.md)、[EVIDENCE §76](docs/EVIDENCE.md)、[EVIDENCE §63](docs/EVIDENCE.md)、[docs/COMPATIBILITY.md](docs/COMPATIBILITY.md) |
| 驱动兼容层 | 0.23.2 与 0.53 fixtures 归一化一致；MCP 持久 transport 与 CLI 回退均通过；0.52.13 canary 形态（默认 markdown/显式 elements、session 归属、capture-only 截图上下文、结构化非零退出） | Windows 11 / cua-driver 0.52.13（0.53 仅 fixtures） | `tests/driver.*.mjs`、[EVIDENCE §56](docs/EVIDENCE.md)、[docs/DRIVER-SDK.md](docs/DRIVER-SDK.md) |
| 手势与组合键 | click element/坐标 Ctrl 到达；0.52.13 原生 modifier drag delivered；私有拖拽 3/3；from_zoom 命中；blocker 前台时 `key()` 自动前台目标并送达 Ctrl+V | Windows 11 | `probe-modifier` / `probe-private-drag` / `probe-from-zoom` / `probe-combo-foreground` |
| native freshness | 未复现“AX 已变而 PNG 不变” | Windows 11 | `probe-native-freshness.mjs` |
| 原生对话框/菜单/按钮兜底 | `nativeDialogs:auto` 标准 `#32770` 9/9、常见对话框 6/6；`nativeMenus:auto`（默认 off）离线 18 项 + SetMenu fixture 通过；`nativeButtonTrigger:auto`（默认 off）离线 12 项 + 自建探针 4/4 | Windows 11 / 0.52.13 | [docs/TESTING.md](docs/TESTING.md) §2.3/§3.1、[EVIDENCE](docs/EVIDENCE.md) |
| 实验性后台输入（默认 off） | 默认 `probe-background-input` 14 PASS / 1 BLOCKED；`--elevated` 14 PASS / 0 BLOCKED；B0/B1/B3、`cursor-clip`、`syntheticPointer:promote`、严格 B2（UAC 125ms）真机通过；离线 **72 项**（含清理字段/锁存映射） | Windows 11 / 0.52.13 | [docs/BACKGROUND-INPUT.md](docs/BACKGROUND-INPUT.md)、[docs/TESTING.md](docs/TESTING.md) §2.3 |
| 官方 CU 对比（alpha.1 2026-12-24） | 插件 L1 **17/17**（51/51 轮）、官方 **15/17**（`background_click` WPF + `show_activate` 环境；`input_gap` 1 ENV）；L2 默认三任务插件 **9/9**、官方 **8/9+1 ENV**（form r1 超时，10 分钟复查 1/1）；综合任务见 §1.11 | Windows 11 / dsh 0.4.0-alpha.1 / 0.52.13 / opencode-go | [EVIDENCE §79](docs/EVIDENCE.md)、[CU-COMPARE](docs/CU-COMPARE.md) §0 |
| 发布与部署面 | npm `latest` 正式版 `0.9.0`（tag `v0.9.0`）；dev 预发布 **`0.10.0-dev.0`**（tag `v0.10.0-dev.0`、dist-tag `dev`，对应 dsh 0.4.0-alpha.1）；web profile 仍安装 0.9.0 并重启（3080 监听），dev 未部署；正式版仅在 dsh rc 版本发布 | — | `npm view dsh-win-computer-use version dist-tags`、[PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md) §10 |

### 2.1 安全与审计相关实现要点

- `lib/lifecycle.js` 集中 apply/卸载/`computer_stop` 的持久 helper 清理：privateDrag、UIA scroll/text、password scan、background input、MCP transport、native button latch、policy 缓存；`ctx.effect` 在支持的宿主上注册卸载处理。
- 快照与状态为 **per-Agent 单例**：`RuntimeState` + `AsyncLocalStorage` 隔离每个 Agent/子 Agent；无上下文调用只读 `defaultRuntime`；`lastClickTarget` 也在 per-Agent 状态内，移除 `lastActive` 回退避免无上下文串到上一个 Agent。
- `lib/request-scope.js` 仅提供**单次请求内**的 apps/windows 预取共享（无跨调用缓存，launch 后失效），`observe` 不再反向依赖 `ptc`。

## 3. 条件与历史验证

> 本节记录**有日期、环境条件或已不再复跑**的验证结果；它们仍可复现，但不应与 §1 的当前基线混比。完整原始输出见 [docs/EVIDENCE.md](docs/EVIDENCE.md)。

### 3.1 真机探针记录（2026-11-20～22，历史日期）

| 探针 | 日期/结果 | 说明 |
|---|---|---|
| `probe-ops` | 2026-11-21：**13 PASS / 0 BLOCKED** | double/right/key/hover/verify/wait_for/activate/app_list；`nativeMenus:auto` 对 SetMenu fixture 通过（fixture 自检 GetMenu + 专用 marker）；默认 BLOCKED 退出 0，`--strict-blocked` 严格验收 |
| `probe-launch` | 2026-11-20：**7/7** | daemon High、PowerShell 子进程 Medium；alt+F4 关闭、无残留、基线窗口保留 |
| `probe-modifier-drop` | 2026-11-20：**5/5**；2026-11-22 Excel 分支 **BLOCKED** | Explorer Ctrl+drag 复制、普通 drag 移动、无卡键；Excel `CellDragAndDrop=true`、边框/中心/无 Ctrl 均投递成功但 A2 不动、E2 为空 → 拖拽未启动，不冒充 PASS |
| `probe-modal-timeout` / `probe-modal-escapes` | 2026-11-20：**10 PASS / 13 BLOCKED**；**6 PASS / 4 BLOCKED** | 模态期间 AX 树 0@1s/5s/15s、capture 1.5s、驱动 click/key/bring 阻塞；原生 `WM_COMMAND`/`BM_CLICK` 关闭成功；`timeout_ms` 调大被证伪；`VK_ESCAPE` 无效 |
| `probe-native-dialog` | 2026-11-20：**9 PASS / 0 BLOCKED** | UIA trigger → native-dialog observe → `computer_click(No)` BM_CLICK 关闭、state cancelled=1；double/key 明确拒绝 |
| `probe-common-dialogs` | 2026-11-22：**6 PASS / 0 BLOCKED** | WinForms Open/Save/Font/Color/Print 标准 `#32770`、`modal=owner-disabled`、Cancel BM_CLICK；不覆盖 WPF/WinUI/自定义 shell |
| `probe-gesture-truth` | 2026-11-22：private **PASS**；driver move **BLOCKED** | WinForms 记录 down/move/up + Ctrl：private 完整；driver 原生 drag 只有 down/up、无中间 move |
| `probe-wpf-dialog` | 2026-11-22：**7 PASS / 0 BLOCKED** | class=`HwndWrapper[...]`、owner disabled、UIA 5 元素、capture-only 可用、native scan=null |
| `probe-chromium-dialogs` | 2026-11-22：**1 PASS / 2 BLOCKED** | 页面加载 PASS；合成 click 未弹出 file chooser；Ctrl+P 无可识别 print 窗口 |
| `probe-cross-il` | 2026-11-22：只读 PASS；UAC 复跑 **7 PASS / 0 BLOCKED** | sink RID 12288/rank 2；helper medium/rank 1；`uipi`/`delivered:false`/events=0；`IntegrityRank` off-by-one 修正后复跑 |
| `probe-native-button` | 2026-11-21：**4 PASS / 0 BLOCKED** | 自建 WinForms Delete + MessageBox：原生触发 1.2s、opened=1；native-dialog 点 No、cancelled=1；10s latch 阻止重复 |
| `probe-background-input` | 2026-11-21：默认 **14 PASS / 1 BLOCKED**；提权 **14 PASS / 0 BLOCKED** | 严格 B2 非提权 `BlockInput` 被拒 → BLOCKED；`--elevated` 125ms PASS（`inputBlocked=true`、`cursorRestored=true`、`inputUnblocked=true`）；`cursor-clip` PASS；B1 mouse-only 经 `syntheticPointer:promote` 收到 `MOUSEDOWN/MOUSEUP`；B3 PASS |
| `probe-scroll` | 2026-11-20：**3/3 PASS** | WinForms AutoScroll 向下/向上与位置回读 |
| `probe-safety-runtime` | 2026-11-20：**13/13 PASS**（2026-12-15 复跑 13/13） | 密码拒绝、TTL 过期、stop/resume、驱动错误恢复；root 由 `import.meta.url` 推导 |
| `probe-platform` | 2026-11-21：win32 + PowerShell 5.1 + 41 任务定义 → **PASS** | 非 Windows 只报 BLOCKED（Linux 非门禁） |

### 3.2 模型任务样本（历史，2026-11-18～22）

> 这些是当时环境/模型路由下的单次或小样本记录，只作方向性证据，不是通过率承诺。

- **S4 真机（2026-11-18，0.52.13 + opencode-go）**：t11 **70 步 pass**（oracle 22/22）、t12 **100 步 pass**（oracle 13/13）；同轮 `snapshot_mismatch` 均为 0（EVIDENCE §22.1）。
- **S1 clean 组（2026-11-16 历史）**：t01 新题面 **5/5 pass**（17/32/8/19/11 步）；t05 **3/3 pass**（26/28/19 步，dirty=false，历史 dsh 0.2.2-rc.1 环境，见 EVIDENCE §24.3）。
- **P0/P1 后复跑（2026-11-20，opencode-go）**：t20 **2/2 pass**（inner 27/25，626/601s；30s 超时仍多，候选 `window_id` 已出现）、t19 **2/2 pass**（inner 70/48，652/454s；`win+r` 归零，但 r1 相对上一轮更慢）、t05 **2/2 pass**（inner 10/15，86/106s；零 `type` 改文件名、无 `src` 残留）；0 timeout/dirty（EVIDENCE §19）。
- **上一轮/修复前对照（保留为历史）**：上一轮 t20 inner 27/25（595/618s）、t19 inner 40/56（387/595s）、t05 inner 21/13（185/121s）；修复前 t19/t20 各 1 pass / 1 预算耗尽（EVIDENCE §20/§21、[docs/TRAJECTORY-ANALYSIS.md](docs/TRAJECTORY-ANALYSIS.md) §11）。
- **P0/P1 新增模型 smoke（2026-11-21）**：t21 **1/1 pass**（16 步，oracle 19753）；sec02 1 次 12min timeout（模型在 Notepad/fixture 间反复观察）；term01 1 次 8min timeout（模型打开 Notepad 而非控制台）；两者 AC2 均 PASS、cleanup 恢复 TabState。
- **跨屏模型跑（2026-11-22）**：dpi01 **1/1 pass**（3 步、inner 3、oracle clicks=1、0 dirty；plugin 0.5.8 + dsh 0.2.2-rc.5 + opencode-go/deepseek-v4.1-flash；wall 70s、total 33,038 tokens）。
- **AC6 成本工具（2026-11-20）**：t01/t05 各 5 轮（opencode）全 pass；t01 steps 中位 12/p90 15（`p90Unstable`，n=5<8）、billable 10,731；t05 steps 24/p90 47（`p90Unstable`）、billable 24,993；t11/t14/t15 未跑。
- **eval smoke（2026-11-12 历史）**：两轮 **7/8**（Round 2 4/4，dsh 0.2.2-rc.1，见 EVIDENCE §26.3）。

- **PTC 真机历史（2026-11-23）**：headless `run_code` **38/38**；WPF scroll **7/7**；Web 四阶段 **25/25**（gating/onImage/实际滚动/show、stop/resume）；驱动 `--version` 超时重试后恢复 `0.52.13 (modern)`（EVIDENCE §38）。
- **dsh 0.2.2-rc.1 兼容历史（2026-11-12）**：`startActivation` / vision 默认 / 附件限额 / PTC 的 P0/P1/P2 兼容项通过；更早的 dsh 加载口径为当时 2 个可见、20 个隐藏（历史记录，EVIDENCE §26.4/§26.1）。

### 3.3 旧任务集与 oracle 历史口径

- 2026-11-20 基线（当时任务集为 23 条）：全量 **22/23 PASS + t13 SKIP**（0 FAIL/ENV/dirty）；旧 S4 16/17+10/10 等记录仅对当时任务集有效。
- 2026-11-21 P0/P1 新增任务：**19/19 模式运行 PASS**（t21/t22/t23 clean+dirty、w01/w02/sec01–sec04/rec01/rec02/combo01/combo02/rec03/dpi01/term01/b01/a11y01；每条 setup→empty-fail→simulate→oracle×2→cleanup）。
- 2026-11-21 参数化：t21/t22/a11y01 × variant 1-3 AC2 **9/9 PASS**；mutation t22/a11y01 **2/2 PASS**（固定 variant 1；t21 无产物按原因 SKIP）。
- oracle 变异（2026-11-20 基线）：**19/19** 变异被 exit 1 拒绝；t04/t07 live GUI、t13 `ac2:none` SKIP；2026-11-21 P0/P1 抽样 **13/13 PASS**（其余新增待补跑）。这些是当时抽样口径，不替代当前全量 `verify-oracles`。
- 当前任务集已扩展为 **41 条**：S1 10 / S2 5 / S3 26 / S4 17（成员 58），oracle 当前基线见 §1（40/41 + t13 SKIP；S4 16/17 + t13 SKIP）。

### 3.4 提示缓存 A/B（设计依据，2026-11-09 历史测量）

opencode / deepseek-v4.1-flash，重复请求同一前缀：

| 工具面 | 结果 |
|---|---|
| `dispatcher` 稳定 tools | 重复 **99.5%**；首次 tool_call 后 **92.1%**；第二次后 **85.4%** |
| 旧 `dynamic` / lazy search 工具层变化 | 首击 **0%–18%**（+1 工具 0%，+4 工具 17.7%） |

结论：**tools 列表必须稳定**。这是 `dispatcher` 成为默认、`dynamic` 被删除的直接依据。测试脚本在仓库外，key 只从本地配置读取、未打印；原始记录见 [EVIDENCE](docs/EVIDENCE.md) §27。2026-12-15 的 `opencode-go/deepseek-v4.1-flash` 3×3 实验进一步比较 dispatcher/hybrid/expand，结论仍是默认 `dispatcher`、`expand` 保持 opt-in（EVIDENCE §49）。

### 3.5 模型可发现性（历史）

在不执行真实桌面动作的前提下，验证模型能否正确生成 dispatcher 调用：

- `computer_click` / `computer_type`（带观察上下文）、`computer_key`、`computer_verify`（带 `expect` 示例）、`computer_clipboard`、`computer_task`、`catalog`：均能生成 `computer_do({action:'call',...})`。
- 无上下文时倾向先 `screen_observe`；`scroll` 与“无示例的 verify”需要多一轮或更大 `max_tokens`。
- 结论：复杂参数建议先 `catalog`，必要时在 system prompt 给一个示例。

### 3.6 轨迹/回执修复历史（2026-11-19～20）

- 2026-11-20 P0/P1 轨迹行为修复：预填字段优先 `set_value`、超时不再被 preflight/activate/move_cursor 吞掉、超时候选/延迟成功、win 组合键 fail-closed、另存为目录提示/新值回执、菜单路径 `->`/`→`、无目标跳过 shell、TabState 隔离、runner `budgetExhausted`/`timeout`。当时离线口径为 31 套 / 764 项（历史值，EVIDENCE）。
- 2026-11-19 P0 判定绑定变更：t03/t04/t05/t07/x1 的判定/题面修改后 oracle **5/5 PASS**；更早结果只作历史，不与新结果混比。

## 4. 安全承诺矩阵

> 安全语义的保证/非保证/偏置边界见 [docs/SECURITY.md](docs/SECURITY.md) §4.1；权限声明见 [PERMISSIONS.md](PERMISSIONS.md)；设计约束见 [docs/WINDOWS.md](docs/WINDOWS.md)。

| 承诺 | Windows | macOS | Linux | 验证载体 |
|---|---|---|---|---|
| 凭据硬保护（密码框拒自动输入） | ✅ 结构位（UIA sidecar `IsPassword` ∨ `ES_PASSWORD`）+ 启发式降级 | ✅ AX 结构化角色（0.1–0.2 时期记录） | 未验证 | `posture.smoke` G/H 系列 + `probe-safety-runtime` + A6 探针 |
| 极危注记（不阻断） | ✅ | ✅ | ✅ 离线 | `posture.smoke` |
| `allowedApps` 白名单 | ✅ | ✅ 离线 | ✅ 离线 | `posture.smoke` / `config.plumbing` |
| 快照 TTL / 无快照拒绝 | ✅ | ✅ 离线 | ✅ 离线 | `posture.smoke` / `action-bounds` |
| 三级投递链 + 恢复原前台 | ✅ 真机 | 仅离线 | 仅离线 | `delivery-chain.smoke`（真实 `cuaDeliver`） |
| 强杀锁存（stop/resume） | ✅ 离线/真机探针 | ✅ 离线 | ✅ 离线 | `tools.smoke` / `dispatcher.test` / `probe-safety-runtime` |
| `unknown ≠ 成功` | ✅ | ✅ 离线 | ✅ 离线 | `tools.smoke` / `schema.conformance` |
| 结构密码扫描 | ✅ 真机 9/9（A6，历史）+ 持久 sidecar 离线/真机 | 不适用 | 不适用 | A6 探针 + `posture.smoke` + `probe-safety-runtime` |
| WinUI3 输入通道 | ⚠️ 已定性（hotkey 无 AcceleratorKey/4s 超时，改点控件；可实验性自动回退） | 不适用 | 不适用 | 受控窗口实验 + #3908 |
| 观察坐标一致性 | ✅ 文本 `@(x,y)` == 结构化 `elements` == 点击空间 | — | — | `observe.coords` + `verify-runtime` #8/#17 |
| 菜单未确认 | ✅ `effect:unverifiable` 不再报成功 | — | — | `menu.receipt` |
| 原生对话框/Button 兜底 | ✅ 标准 `#32770`/标准 Button；同 pid、不自动选择 Yes/No | 不适用 | 不适用 | `native-dialogs.test`、`native-button-trigger.test`、探针记录 |
| 实验性后台输入 fail-closed | ✅ 默认 off；B1 遮挡失败关闭；B2 `BlockInput` 失败关闭；高 IL 不接管 | 不适用 | 不适用 | `background-input.test`、`probe-background-input` |
| 像素点击落点 | ⚠️ best-effort（A7） | 未标定 | 未标定 | 六轮实验，见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §13 |

## 5. 未验证 / 未完成

| 项 | 状态 | 原因/影响 | 下一步 |
|---|---|---|---|
| web profile 会话内冒烟 | **待用户侧执行** | 0.9.0 已安装并重启（3080 监听、`--dump-config` 含插件块、无加载错误），但会话内 `computer_do status`/观察未在重启后验证 | 用户侧会话执行 `computer_do(action="status")`（期望 dispatcher / 2 可见 / 21 隐藏）与一次 `screen_observe` |
| 当前工作树提交/发布 | **0.10.0-dev.0 dev 预发布（工作树干净）** | `v0.10.0-dev.0` 已 tag/push/npm `dev`；dev 门禁见 §1.12/EVIDENCE §80；`latest` 保持 0.9.0；web profile 未部署；正式版全量门禁（oracle/perf 等）留待 dsh rc | 按 [PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md) 做正式版 bump/全量门禁并取得发布授权 |
| macOS 近期回归 | 未做 | 近期测试都在 Windows；macOS 证据多为 0.1–0.2 时期 | 有 macOS 环境时跑离线 + `verify-runtime` 并更新承诺矩阵 |
| Linux | 未验证 | 桌面/accessibility 栈差异大；仅 Ubuntu CI 跑 check/test | 不在当前承诺范围 |
| cua-driver 0.53 | 预期 | 只按发布说明预留 `screenshot_frame` 与 fixtures；未真机 | 有 0.53 时跑 `probe-driver-shape` + 全量探针并更新兼容矩阵 |
| 像素点击 A7 | best-effort | 驱动 0.23.2 混合 DPI 落点缺陷；插件层不可判定 | 等上游；element 路径优先 |
| WinUI3 hotkey/menu | 部分可达 | 4s 超时 + 找不到 AcceleratorKey（#3908）；`invoke_menu` 可能不可用 | 默认给控件指引；`xamlKeyFallback: auto` 实验性；上游跟踪 |
| `app_launch` 清理 | 路径相关 | 0.52.13 实测 daemon High 但 PowerShell 子进程 Medium；alt+F4 可关闭、无残留；旧版本/其他路径仍可能 High | 按实际子进程 IL 决定清理；高完整性残留写 leftover，不按进程名杀 |
| 委派工具约束 | 宿主相关 | 0.2.2 `startActivation` 没有 `toolFilter` | 插件如实说明；严格限制用宿主 Agent Preset |
| 真实模型缓存/成本实验（主路由） | 部分完成 | `opencode-go/deepseek-v4.1-flash` 回退路由 3×3 已完成（9/9 pass，expand 无重复收益、total token 更高，路由无 `toolUpdate` → 保持 opt-in、默认 dispatcher）；`deepseek-flash` addition-only 主路由与 `deepseek-v4-pro` 对照未测 | 若要把 `expand` 升级/默认启用，需在主路由与更重桌面任务复跑 |
| 真实模型 Web PTC 四阶段探针 | 0.3.0-rc.2/rc.3/rc.5/0.4.0-alpha.1 未重跑 | `probe-ptc-web.mjs` 的 2026-11-23 结果保留，rc.2/rc.3/rc.5/alpha.1 上未复跑（EVIDENCE §51/§63/§76/§77）；PTC 下一步 SDK 证据来自 mock host | 有需要时在当前基线复跑并补记 EVIDENCE |
| A11 手势原语 | 部分 | `selectText` 已实现并真机 8/8；`hold_ms` 被 0.52.13 schema 拒绝并 fail-closed；`sendKeyEvent`/key hold/mouse down-up 未实现 | 评估；见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §15 |
| A22 PTC `selectText` 策略 | ✅ 已修复（2026-12-15，当前工作树） | `selectText` 在 helper 前按 `computer_key` 重授权（`blockedApps`/`sensitiveApps`/`locked`/`allowedApps`/guarded 均覆盖）；拒绝 `is_password`/密码候选（`password_protected`）；`uia-text.ps1` 跳过 `IsPassword`；回归 `tests/ptc.test.mjs` F2d–F2i 通过 | 见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §15、[EVIDENCE §60](docs/EVIDENCE.md) |
| A17 私有拖拽 drop 真机 | 部分 | WinForms 探针 + Explorer Ctrl+drag 已回归；Excel `--excel` 分支已实现但 E2 未复制 → BLOCKED；PPT 无分支 | 下一轮真机项：Excel 边框拖拽命中点/手势 |
| 模态 click/press_key 30s 超时 | 根因已定位；标准通道已有兜底 | t20 历史 2/2 pass；标准 WinForms Button 可 `nativeButtonTrigger:auto` 1.2s 返回（默认 off）；标准 MessageBox 按钮由 `nativeDialogs:auto` 处理；WPF/WinUI/自定义 Button 仍走 driver，可能 30s | 上游 #5012/#5046 见 [docs/WINDOWS.md](docs/WINDOWS.md) §9；t20 需显式 overlay 复跑 |
| 其他已知 BLOCKED | 见清单 | Chromium file chooser/print preview、WPF/WinUI/自定义模态边界、虚拟桌面、UAC/安装器、Protected View、IME、Electron、Settings、VLC 等 | 统一维护在 [evals/BLOCKED](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/BLOCKED.md)，不计入 pass |

## 6. 复现方式

```bash
npm install
npm run check; echo "check=$?"
npm test; echo "test=$?"
node evals/release-live.mjs
CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs
# 兼容/单 phase 调试：node verify-runtime.mjs | node tests/live-action.e2e.mjs 3 | node evals/probe-safety-runtime.mjs | node evals/probe-features-live.mjs
node evals/verify-oracles.mjs
# 仅单阶段调试：node evals/verify-oracles.mjs --stage S4（发布门禁用全量输出的阶段汇总，不重复跑）
npm pack --dry-run --json

# dsh 0.2.2+ 真机加载（headless 默认禁用 credentials；overlay 需启用）
dsh --profile headless --patch "<repo>/evals/headless-patch.yml" \
  --permission-mode read-only --approval-policy never \
  "调用 computer_do(action='status')，把返回原文贴出来"

# 2026-12-15 新增可复现探针（不入 npm 包；报告/临时 fixture 不落仓库）
node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3
node evals/probe-cu-compare.mjs --cases all --arms official,plugin --rounds 3 --out "$TEMP/cu-compare-l1.json"
node evals/probe-cu-compare-model.mjs --tasks form,scroll,visual --arms official,plugin --rounds 3 --timeout-min 6 --out "$TEMP/cu-compare-l2.json"
node evals/probe-expand-host.mjs --mode restart
node evals/probe-expand-host.mjs --mode fork
node evals/probe-expand-host.mjs --mode ptc
node evals/probe-expand-host.mjs --mode task
node evals/probe-expand-host.mjs --mode downgrade --dsh-bin "<isolated-0.2.2>/.../lib/bin.js"
node evals/probe-ptc-live.mjs --case paste
node evals/probe-ptc-live.mjs --case inputgap
```

判据：

- `npm test` 退出码 0，且最后每套都打印“全部通过”；总数 **1507**（42 套；2026-12-24 当前工作树；systemInput/PTC/键名 +64，较 alpha 迁移 1443；历史 1440/1273/1240 保持历史口径；各套断言数见 [docs/TESTING.md](docs/TESTING.md) §3.1；EVIDENCE §78）。
- `npm run check` 退出码 0：语法 **123/123** JS（含 6 个 evals 发布聚合 JS、keyChord/systemInput 与外部输入探针）+ 2 bash `-n` + `docs:check` 16 项 + tasks 校验 **907 项**（S1-S4 阶段、脚本、AC2、variant、coverage 引用）。
- `release-live` 输出 **81/81 通过**（runtime 18、features 17、safety 13、notepad 33）；共享 fixture 按精确 HWND/PID 清理；notepad 残留标签按脚本报告人工关闭。
- `verify-runtime` 输出 `结果：18/18 通过`；默认 MCP 与 `CUA_DRIVER_TRANSPORT=cli` 都必须通过。
- `live-action` 输出 **33/33**（会打开临时记事本窗口；按精确 HWND 清理，不按进程名杀，残留需如实报告）。
- `probe-safety-runtime` 输出 **13/13**；`node evals/probe-external-input.mjs --rounds 3` 输出 **63 PASS / 0 FAIL**（3 轮 × 21 项合成外部输入干扰，仅评测用，不作为真实用户证据；EVIDENCE §78）。
- `verify-oracles` 全量 **40/41 PASS + t13 SKIP**，输出 `阶段汇总` 中 S4 为 **16/17 PASS + t13 SKIP**；SKIP 不是 PASS，dirty/ENV 不计入 pass。若桌面有用户 Notepad 运行，默认门禁会因 TabState 保护拒绝备份（exit 2）；不要关闭用户窗口，保存后重跑。`--isolation dirty` 的替代结果用于定位，不冒充默认/全量门禁通过（§1.1、EVIDENCE §59）。
- 对比/性能探针：2026-12-17 dsh 0.3.0-rc.3 复跑插件 L1 17/17（51/51 轮）、官方 15/17（WPF `background_click` 已知限制 + `show_activate` 环境）；L2 默认三任务两臂均 9/9、无 ENV/timeout，插件 wall/token/steps/calls 更低；复杂综合任务扩展（workflow/formflow/dualwin）两臂各 9/9 PASS，总 wall 1,410.6s→616.4s、总 token 4,333,116→1,786,522、steps 153→122、calls 144→113（EVIDENCE §67）；perf **72/72 PASS**、cleanupFailures=0。详见 [docs/CU-COMPARE.md](docs/CU-COMPARE.md) §2–§5 与 EVIDENCE §66/§67（历史 rc.2 轮次见 §53/§59）。
- 阶段成员：S1 10 / S2 5 / S3 26 / S4 17（成员合计 58，唯一 41）；`node tests/tasks.check.mjs` 必须通过。
- `npm pack --dry-run --json` 的文件数与 `tests/docs.facts.json` / [docs/store-evidence.md](docs/store-evidence.md) 一致（当前 **129 文件**）。
- headless 探针的 `status` 返回 `dispatcher` / 2 可见 / 23 隐藏（`expand` 仅在 dsh 0.3 上显式设 `surfaceMode: expand` 并核对；0.2.2 会显示降级提示）。
- 若 `verify-oracles` 的 PowerShell 报 `Add-Type` 找不到 `C:\Windows\TEMP\*.cs`，先设 `TEMP`/`TMP` 到 `%LOCALAPPDATA%\Temp`。

## 7. 证据约定

- **当前 vs 历史**：本文件 §1/§2 描述当前基线与当前契约；§3 是带日期/条件的验证记录；§5 是未验证/未完成项。逐轮步数、探针输出、一次性结论与失败样本只在 [docs/EVIDENCE.md](docs/EVIDENCE.md) 按日期追加，不改写旧结果。
- **真值/实验产物不进仓库**：`evals/report-last*.json`、`evals/headless-runs/`、`evals/verify-runs/`、`evals/mutation-runs/`、`%TEMP%` 报告、工作区 `_*.mjs` 探针均不入库；仓库只进可复现脚本与文档。
- **测量驱动**：被数据否决的方案要记录（SoM、双原点、坐标三假设、动态工具面）；不要凭直觉复活。`expand` 的结论按当前真实模型实验保持 opt-in。
- **平台分列**：安全承诺按平台实测；`unverified` 不写成 `supported`；macOS 仅历史基础路径，Linux 不在承诺范围。
- **失败也记录**：超时、环境态失败、驱动缺陷都写进 EVIDENCE；修复后保留根因与守门测试。
- **失败样本不是通过率承诺**：长任务仍有高方差；单次 pass 不等于稳定；n=3 只作方向性结果。
- **版本与发布边界**：`tag`/npm/部署状态以 npm registry、Git 与 [PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md) 发布记录为准；当前 npm `latest` 正式版为 `0.9.0`，dev 预发布为 `0.10.0-dev.0`（dist-tag `dev`，对应 dsh 0.4.0-alpha.1）；正式版仅在 dsh rc 版本发布，未发布改动不得当作已发布内容。
