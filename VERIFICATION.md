# VERIFICATION — 当前验证矩阵

> 目的：把“声称支持”变成可复现的当前证据；区分最近一次重跑、完整通过基线、条件/历史验证与未验证项，逐轮原始记录见 [docs/EVIDENCE.md](docs/EVIDENCE.md)。
> 读者：使用者、集成者、维护者、安全审查者、评测者。
> 状态：当前参考｜最后核对 2027-01-01（**0.10.0 正式版已发布**，tag `v0.10.0` 指向 `5702da5`；dsh 0.4.0-rc.1 全量对比 n=1/n=3 与发布门禁见 §1.46 与 [EVIDENCE §136–§137](docs/EVIDENCE.md)；离线 **45 套 / 1589 项 / 0 失败**、语法 **130/130**、docs:check 16、tasks 907、pack **137 文件**；dsh 0.4.0-rc.1 基础验证、全量对比与 0.10.0 发布门禁见 §1.46 / EVIDENCE §136–§137；cua-driver 0.87.0 升默认门禁与本机安装切换见 §1.24 与 [EVIDENCE §104/§105](docs/EVIDENCE.md)；2026-12-29 `release-live` **85/85**（runtime 18/18、features 17/17、safety 14/14、notepad 36/36，见 §1.29 与 [EVIDENCE §117](docs/EVIDENCE.md)）、`verify-runtime` MCP+CLI **18/18**；2026-12-27 rc.1 基线历史 `release-live` 81/81（旧 safety 13/notepad 33），host 探针 restart **12/12** / fork **10/10** / ptc **8/8** / rc3 **13/13** / task **6/6**，官方臂只读/后台冒烟 **3/3 PASS**、前台系统输入 3 例因 T3 Code 前台锁 `FOREGROUND_DENIED` 记环境（§1.13 与 [EVIDENCE §81](docs/EVIDENCE.md)）；快速模式阶段 1（F0/F1）见 §1.14 与 [EVIDENCE §82](docs/EVIDENCE.md)，E1–E3 真实模型 A/B 见 §1.15 与 [EVIDENCE §83](docs/EVIDENCE.md)，引导初筛见 §1.16/EVIDENCE §84，引导扩展（n=3）见 §1.17/EVIDENCE §85，可见性/自动有界（n=3）见 §1.18/EVIDENCE §86，自动有界负向/边界见 §1.19/EVIDENCE §87，adaptive-v2 见 §1.20/EVIDENCE §88；2026-12-24 在 **`0.4.0-alpha.1`** 完成 alpha.1 迁移、`autonomy.systemInput`/严格前置失败、PTC `normalized`/`moveBy`、键名规范化、外部输入干扰探针 3 轮（63 PASS）与官方 CU alpha.1 对比复跑（L1 插件 17/17、官方 15/17；L2 默认三任务插件 9/9、官方 8/9+1 ENV；综合任务见 §1.11 与 [EVIDENCE §79](docs/EVIDENCE.md)）；dev 发布门禁见 §1.12/EVIDENCE §80；0.9.0 后历史与 rc.5 记录见 §1.8/§1.9/§1.10/§1.11 与 [EVIDENCE §71–§79](docs/EVIDENCE.md)；0.9.0 发布历史见 §1.7 与 EVIDENCE §69）。
> 相关：[docs/TESTING.md](docs/TESTING.md) · [docs/EVIDENCE.md](docs/EVIDENCE.md) · [docs/CU-COMPARE.md](docs/CU-COMPARE.md) · [docs/WINDOWS.md](docs/WINDOWS.md) · [docs/DRIVER-SDK.md](docs/DRIVER-SDK.md) · [MAINTAINING](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/MAINTAINING.md) · [PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md) · [evals/README](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/README.md)。

## 1. 当前基线、最近重跑与环境

- **代码/发布状态**：`main` 版本 **`0.10.0`** 已发布（注解 tag `v0.10.0` 指向 `5702da5`；npm `dsh-win-computer-use@0.10.0` 为 `latest`；发布前 `gate:release` **10/10 PASS** 与发布记录见 §1.46 / [EVIDENCE §137](docs/EVIDENCE.md) / [PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md) §3.6/§10；上一正式版 `0.9.0`，历史 dev 预发布 `0.10.0-dev.0`）。
- **部署状态**：全局 dsh 已于 2026-12-27 升级到 **`0.4.0-rc.1`**；此前只读 `dsh --profile web --dump-config` 观察到 web profile 已安装 `dsh-win-computer-use@0.10.0-dev.0`；本轮发布记录以 PUBLISH §10 为准。
- **环境**：Windows 11 x64 · 双物理屏 150%+100% · cua-driver **0.87.0 默认基线（2026-12-29 起）+ 0.52.13 兼容基线 + 0.23.2 历史基线** · dsh 兼容范围 **`>=0.2.2-rc.1 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`**（0.2.2/0.3 路径保留）/ 宿主 **0.4.0-rc.1** · Node 22+。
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

> 当前工作树基线为离线 `1537` 项（42 套；2026-12-29 含 fastMode contracts +5）、语法 `127/127`、pack `131` 文件；历史基线 `1507`（2026-12-24/27 工作树）、`1443`（2026-12-24 alpha 迁移工作树）/`1440`（2026-12-18 工作树）/`1273`（0.9.0 发布前）/`1240`（0.8.0 发布前）、`18/18`、`127 文件`/`108 文件`、`119/119`/`100/100`、`16 项`、`907 项` 保持历史口径，与各自轮次记录对齐；逐轮原始日志（`evals/verify-runs/`、`evals/headless-runs/`、`%TEMP%` 报告）不入库。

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

### 1.13 2026-12-27 本机 dsh 升级 0.4.0-rc.1：官方 CU 0.4.0-rc.1 差异审计、作用链路核对与基础测试

> 本机 dsh 从 0.4.0-alpha.1 升级到 **0.4.0-rc.1**（官方 CU 同版本）。alpha.1 → alpha.2 → alpha.3 → rc.1 的实质变化集中在 alpha.2：`progressiveDisclosure` 默认 true（依赖 `skills`/`skill` 时系统提示只留短指引，完整 API 参考+平台规则经 `computer-use` skill 披露）、`cuaPrograms.registerExtension()` 扩展点、预构建 helper 解析（不再激活时编译，`buildTimeoutMs`/`sourceSigning` 无效）、PTC 运行时配置收敛、Windows helper 内置 `dsh-app-cast-helper.exe` 与鼠标坐标按显示器 DPI 换算；alpha.3 仅 CSS/类型声明；rc.1 仅依赖升级（cordis 4.3.0 / schemastery 3.21.0）+ helper 重建。官方 `protocol.ts`/`guidance.ts`/系统输入默认值/MCP/animations 未变；宿主 Cordis 4.3.0、subagent fork 历史区间与 `workspace/session-stop` payload 变化、`timer`→`std:timer`、`agentLoop.create`→`ctx.agents.create` 等均不影响本插件源码路径。工作树含 devDependencies/facts/status 文案基线更新；未修改用户 `~/.dsh`/web profile；未 commit/push/tag/npm publish/部署。

| 项 | 本轮结果 | 说明 |
|---|---|---|
| 兼容范围/依赖 | ✅ `engines.dsh`/peer range 保持 `>=0.2.2-rc.1 <0.4.0-0 \|\| >=0.4.0-alpha.1 <0.5.0-0`（覆盖 rc.1）；devDependencies 升至 `dsh-tools 0.4.0-rc.1` / `schemastery 3.21.0`，重装 20 包（lock 21 packages，Cordis 4.3.0） | `tests/package-manifest.test.mjs`、`tests/docs.facts.json` 同步（dshBaseline/dshToolsBaseline `0.4.0-rc.1`、schemasteryBaseline `3.21.0`、lastVerified `2026-12-27`） |
| 离线测试 | ✅ `npm test` **42 套 / 1507 项 / 0 失败** | rc.1 devDependencies |
| 检查/打包 | ✅ `npm run check` exit 0（语法 **123/123**、docs:check 16、tasks 907）；`npm pack --dry-run --json` **129 文件**（无 evals/tests）；`git diff --check` 通过 | |
| 真机聚合 | ✅ `node evals/release-live.mjs` **81/81** | runtime 18 项全过（5453ms）、features 17 项全过（11242ms）、safety 13 项全过（6056ms）、notepad 33 项全过（47443ms）；fixture `closed=true forcedExactPid=false mainHwnd=126032796 popupHwnd=185340498`；EVIDENCE §81 |
| 真驱动运行时 | ✅ `verify-runtime` 默认 MCP **18/18** + `CUA_DRIVER_TRANSPORT=cli` **18/18** | cua-driver 0.52.13；只读观察 T3 Code 窗口 pid=29320/window_id=528824 |
| dsh host 探针 | ✅ restart **12/12**、fork **10/10**、ptc **8/8**、rc3 **13/13**、task **6/6** | 临时隔离 `DSH_HOME`/profile + mock provider；dsh=0.4.0-rc.1；restart 初始 24/expand 26；fork 标准面 34→36；rc3 Chat 仅 web_fetch、冲突提示新文案命中、`ui-cua.enabled:false` hybrid 7 工具；task 6/6 |
| 官方 CU rc.1 协议冒烟 | 插件臂 **3/3 PASS**（coordinate_click 7763ms、scroll 19333ms、drag 2620ms）；官方臂前台 3 例 **0/3 FAIL**（`FOREGROUND_DENIED`，前台 T3 Code HWND 528824，零副作用）；官方臂只读/后台 **3/3 PASS**（capabilities 4212ms、ax_full 1906ms、background_text 1454ms） | fixtures 9/9 `closed=true forced=0`；官方 `FOREGROUND_DENIED` 属桌面前台锁环境（与 alpha.1 `show_activate` 同类），不冒充通过也不归为 rc.1 回归；官方 `progressiveDisclosure` 默认 true 会影响后续 L2 对比口径 |
| status 文案 | ✅ provider 冲突提示改为 `0.4.0-alpha.1 起（含 0.4.0-rc.1）`；`tests/policy.test.mjs` I9 同步 | |
| 清理 | ✅ Notepad 残留标签 `LIVE-E2E-032218.txt` 按精确 PID 69000 `CloseMainWindow()` 两次关闭，复核 69000/69768/63520 退出、无 Notepad 残留 | 运行前 `NO_NOTEPAD`；未按进程名杀 |
| 边界 | 未在 rc.1 重跑全量 oracle（41）、perf（72）、官方 CU 完整 L1/L2、真实模型 A/B、外部输入探针 3 轮、Web PTC 探针 | 最近这些记录仍为 2026-12-24（alpha.1/rc.3）；不把未跑写成通过；EVIDENCE §81 |

### 1.14 2026-12-27 快速模式阶段 1（F0 测量底座 + F1 文档/候选预设）

> 只改 `FAST-MODE-PLAN` / 文档 / `evals/` 测量底座；**未改运行时产品代码、默认值、工具 schema、配置键（38 键 / 25 工具不变）**。详见 [EVIDENCE §82](docs/EVIDENCE.md)。

| 项 | 结果 | 说明 |
|---|---|---|
| 文档/预设 | ✅ `docs/CONFIGURATION.md` §5.6 快速候选预设（`nativeImage:auto`，实际变化仅 `imageDedup:auto`+`batchMode:on`，`ptcBridge` 可选）、`docs/FAQ.md` Q22、`FAST-MODE-PLAN` 校正/拍板记录 | 未新增 `fastMode` 键；`since` 依据 §3 不省 walk 降级 |
| 显示盘点 | ✅ `probe-display` 只读：双屏 `2560x1600@0,0` 150% + `2560x1440@2560,0` 100%，`virtual 5120x1600` | 修复 `env-info.ps1` 仅全局 DPI 的问题（per-monitor DPI awareness + `GetDpiForMonitor`）；不改显示设置 |
| E0 基线（E1/E2/E3 确定性底座） | ⚠️ `default,ablation`：**59/72 PASS，13 FAIL**，`cleanupFailures=0`、`clipboardRestoreFailures=0` | 13 项为 live desktop `text_delivery_stalled` / `list_apps timeout` / 一次 fixture startup 失败；不记 PASS，不作回归结论；观察负载指标已采集（`default ax_full` 1257.9ms / 2390 字符 / 51 元素） |
| 快速候选 profile | ⚠️ `fast-image,fast-brief,fast-batch,fast-preset`：**41/42 PASS，1 FAIL**（`fast-preset native_screenshot r2` list_windows timeout，环境） | `fast-brief` 二次 stub 261 vs 427 字符；`fast-batch` 3/3 精确一次；`imageDedup` 仅对字节相同帧命中（6 次重复观察中 2 次跳过、4 次帧变化正确重发）；报告 `%TEMP%` |
| 离线/打包 | ✅ `npm run check` exit 0（语法 123/123、docs:check 16、tasks 907）；`npm test` **42 套 / 1507 项 / 0 失败**；`npm pack --dry-run` 129 文件；`git diff --check` 仅 LF/CRLF 提示 | `FAST-MODE-PLAN.md` 与 `evals/` 不入包 |
| 边界 | 真实模型 E1–E3 未重跑；E4 `max_depth` 深树实验/运行时下推、F4 `fastMode` 键、混合 DPI 点击回归未做 | 不把确定性结果冒充模型收益；未修改用户 `~/.dsh`/web profile；未 commit/push/tag/publish |

### 1.15 2026-12-28 快速模式 E1–E3 真实模型 A/B 与 §82 失败归因

> 真实模型 `opencode-go/deepseek-v4.1-flash`（ZCode 本地规则，key 仅运行时注入）；n=3 单机 live desktop 方向性；**不改运行时/默认/schema/配置键**。详见 [EVIDENCE §83](docs/EVIDENCE.md)。

| 项 | 结果 | 说明 |
|---|---|---|
| §82 13 项失败 | 9 项 `text_delivery_stalled`、1 项 fixture startup、3 项 `list_apps` 30s 超时 | 均为驱动/live desktop/夹具时序问题；失败 run 的 oracle 显示文本已落地（`PTC-OKSEED`/`BaG-OKSEED`）；定向复跑 `background_text` 3/3 PASS、`ptc_typeText` 0/3（oracle marker=true 但驱动仍 stall）；不记 PASS、不改产品代码 |
| E1 快速预设 vs 默认（cache-ab，light+heavy，3 轮） | 两臂全部 PASS；light steps 7→6、heavy steps 22→18，heavy wall 125.41→116.52s | **两臂 `computer_batch` 调用均为 0，无 imageDedup/dedup stub 触发**；差异不能归因预设，无指导时未证明收益 |
| E2 观察压缩（tree 指导式 3 轮） | full/bounded 均 3/3 PASS；observe 字符 3697→1050（-71.6%）、input 2961→1491（-49.6%）、billable 3062→1598（-47.8%）、promptTotal 17297→15827（-8.5%） | `max_nodes:32` 目标在界内；超出上限仍可能截断。`observeDedup:brief` light 任务无 dedup stub（0 次），未测到效果 |
| E3 批处理（batch 指导式 3 轮） | sequential 2/3 PASS（r2 模型重复提交 submits=2）、batch 3/3 PASS；steps 11→3、calls 10→2、wall 75.98→25.97s（-65.8%）、promptTotal 114549→24219（-78.9%） | 真实模型 PTC `run_code` 臂未重测；报告 `%TEMP%`，cleanup 全通过 |
| 边界 | E4 `max_depth` 运行时下推、F4 `fastMode` 键、混合 DPI 点击回归未做 | 未改用户 `~/.dsh`/web profile；未 commit/push/tag/publish |

### 1.16 2026-12-28 引导初筛：guide-batch / guide-observe（n=1）

> 只改 `evals/`（`probe-enhancements-ab.mjs` 新 `guide-batch`/`guide-observe`；`evals/lib/host-probe.mjs` `pluginDir` 临时插件变体副本），**未改产品运行时/默认/schema/配置键**。中性任务提示完全一致；报告 `%TEMP%/enh-ab-guide-screen-2026-12-28.json`；详见 [EVIDENCE §84](docs/EVIDENCE.md)。

| 项 | 结果 | 说明 |
|---|---|---|
| guide-batch（两臂 `batchMode:on`） | baseline **0/1**（模型重复提交 `submits=2`）；catalog-hint **1/1** PASS | 两臂 `computer_batch` 调用均 **0**；catalog 提示已进入模型（结果 1920→1998 字符）；单轮方差不能归因提示 |
| guide-observe | baseline / observe-desc-hint 均 **1/1** PASS | 两臂 `detail/max_nodes/depth` 均 **0**、catalog 0；描述提示未改变参数选择 |
| 清理/边界 | `cleanupFailures=0`、`dshHostCleanup` 全 true、临时变体已删除、无残留窗口 | 单轮 n=1 仅筛选，不能断言所有引导无效；下一步 B2（catalog 暴露 `computer_batch` 语义/用法）与 O2（大观察结果动态提示）+ n≥3；未 commit/push/tag/publish |

### 1.17 2026-12-28 引导筛选扩展：B2 catalog 用法 / O2 观察结果动态提示（n=3）

> eval-only：`probe-enhancements-ab` 增加 `catalog-usage` 与 `observe-result-hint` 臂及 `%TEMP%` 临时变体；**未改产品运行时/默认/schema/配置键**；报告 `%TEMP%/enh-ab-guide-batch-n3-2026-12-28.json`、`%TEMP%/enh-ab-guide-observe-n3-2026-12-28.json`；详见 [EVIDENCE §85](docs/EVIDENCE.md)。

| 项 | 结果 | 说明 |
|---|---|---|
| guide-batch（3 臂，n=3） | baseline 3/3、catalog-hint 3/3、catalog-usage **0/3**（均模型重复提交 `submits=2`） | 9 次 run `computer_batch` 调用均 **0**；B2 3 次均调 catalog 看到用法摘要仍未采纳；1 次 `catalog-hint` headless timeout 240s 记 ENVTRY 后重试通过；cleanup 全通过 |
| guide-observe（3 臂，n=3） | baseline / observe-desc-hint / observe-result-hint 均 **3/3 PASS** | 正常路径 `detail/max_nodes/depth` 均 **0**；动态提示约 120 字符进入结果（3820 vs 3700 字符）但未触发第二次有界观察；baseline r1 与 result-hint r2 的 AX 空降级/工具 lossless JSON 错误后恢复属夹具时序噪音 |
| 结论/边界 | 当前单模型/单 fixture 下半行~数百字符引导文案不足以触发 batch/有界观察采纳 | 未做负向边界任务、工具可见性、默认行为/fastMode、多模型复测；不据此断言所有引导无效；未 commit/push/tag/publish |

### 1.18 2026-12-28 引导后续：batch 可见性 vs 自动有界观察（n=3）

> eval-only：`probe-enhancements-ab` 增 `--guide-arms`、`batch-visible`（临时副本将 `computer_batch` 放入 `STABLE_TOOLS` 直接可见）与 `auto-bounded`（临时副本默认 `detail=compact,max_nodes=32`）；**未改产品运行时/默认/schema/配置键**。报告 `%TEMP%/enh-ab-guide-batch-visible-n3-2026-12-28.json`、`%TEMP%/enh-ab-guide-observe-autobounded-n3-2026-12-28.json`；详见 [EVIDENCE §86](docs/EVIDENCE.md)。

| 项 | 结果 | 说明 |
|---|---|---|
| batch-visible（n=3） | baseline 2/3、batch-visible 2/3（两臂 r2 均模型重复提交 `submits=2`） | 3 次 run `computer_batch` 调用均 **0**、catalog 0；即使直接可见，模型仍逐步调用；1 次 headless timeout 240s ENVTRY 后重试失败；cleanup 全通过 |
| auto-bounded（n=3） | baseline 3/3、auto-bounded 3/3；auto-bounded 中位 observe **1068 vs 4375 字符（-75.6%）**、input **1646 vs 6271**、billable **1903 vs 6964（-72.7%）**、steps 2 vs 5、calls 1 vs 4 | baseline r1/r2 有 AX 暂空/降级 native 抖动，r3 正常仍 3701→1068 字符、billable 3233→1903；1 次 baseline timeout ENVTRY 重试通过 |
| 边界 | 目标位置 0/7/15 均在 32 内，负向边界（目标在 32 外/value/截断恢复）未测 | auto-bounded 仅为默认行为模拟，不是已实现 fastMode；需负向任务后才能评估默认变更；未 commit/push/tag/publish |

### 1.19 2026-12-28 自动有界观察负向/边界评估（guide-value + tree 31/70/95，n=3）

> eval-only：`probe-enhancements-ab` 增 `--guide-targets`、`guide-value`、`compact-only`/`maxnodes-only`/`adaptive` 变体；**未改产品运行时/默认/schema/配置键**。报告 `%TEMP%/enh-ab-guide-value-n3-2026-12-28.json`、`%TEMP%/enh-ab-guide-bounds-n3-2026-12-28.json`；详见 [EVIDENCE §87](docs/EVIDENCE.md)。

| 项 | 结果 | 说明 |
|---|---|---|
| guide-value（小窗口读值） | baseline / auto-bounded / adaptive 均 **3/3 PASS** | auto-bounded compact 省略 `值=`，模型额外 native/zoom（steps 5 vs 3、billable 4705 vs 2459）；adaptive（<60 元素不触发）≈ baseline（steps 3、billable 2458 vs 2459） |
| tree 边界（目标 31/70/95） | baseline / auto-bounded / compact-only / adaptive 均 **3/3 PASS** | auto-bounded 中位 observe 1537 vs 3701 字符、billable 2626 vs 3041（-13.6%）；target70 模型显式 `detail:compact,max_nodes:300` 覆盖；target95 默认自动有界后 `query:"TARGET-7K2"` 找回 `[95]`；compact-only/adaptive 中位 billable 3266/4376 更差 |
| 结论/边界 | 边界可恢复、无 oracle 失败；无条件 compact+32 不直接默认 | 候选语义为自适应阈值（小窗口不触发）+ compact/max_nodes 可独立覆盖 + 恢复提示，需再验证后拍板 fastMode/新键；cleanup 全通过；未 commit/push/tag/publish |

### 1.20 2026-12-28 adaptive-v2 语义评估（小窗口读值 + 边界 tree，n=3）

> eval-only：`adaptive-v2` 仅 ax、可交互元素 >60、非 `force/query/annotate/ocr/depth` 时默认 `detail=compact`、`max_nodes=32`；两维独立覆盖、`force` 完全恢复；**未改产品运行时/默认/schema/配置键**。报告 `%TEMP%/enh-ab-guide-value-v2-n3-2026-12-28.json`、`%TEMP%/enh-ab-guide-bounds-v2-n3-2026-12-28.json`；详见 [EVIDENCE §88](docs/EVIDENCE.md)。

| 项 | 结果 | 说明 |
|---|---|---|
| guide-value（小窗口） | baseline 3/3；auto-bounded **2/3**（r3 空答失败）；adaptive-v2 **3/3** | adaptive-v2 小树 <60 不触发；baseline/adaptive-v2 billable 3490/4001（无 compact/max_nodes/depth 使用，差异为单轮方差）；auto-bounded 因省略值出现额外观察并 r3 失败（billable 5169） |
| tree 边界 31/70/95 | baseline / auto-bounded / adaptive-v2 均 **3/3 PASS** | adaptive-v2 中位 observe 1545 vs 3701 字符（-58.3%）、input 2008 vs 3054（-34.2%）、billable 2362 vs 3113（-24.1%）；target70 显式 `detail:"summary"` 仍受独立 cap 后 query 找回，target95 query 找回 |
| 结论/边界 | adaptive-v2 语义可行，保护小窗口且边界可恢复、保留 token 收益 | 仍为 n=3、单模型/fixture；下一步拍板是否新增 opt-in 键及命名/阈值后实施；cleanup 全通过；未 commit/push/tag/publish |

### 1.21 2026-12-28 实现 fastMode: balanced（opt-in 默认有界观察）

> 按 adaptive-v2 评估结果实现产品 opt-in 键：`fastMode: z.union(['off','balanced']).default('off')`（顶层 **39 键**，默认仍 off）；`lib/observe.js` 仅在默认/ax、可交互元素 >60、非 `force/query/annotate/ocr/depth` 时默认 `detail=compact`、`max_nodes=32`，显式 `detail`/`max_nodes` 独立覆盖、`force:true` 恢复完整；`filteredMeta` 在显式 `detail:"default"` 仍受独立 cap 时保留计数。同步 `tests/contracts.test.mjs` B7–B11、`tests/docs.facts.json`（configKeys 39、offlineChecks 1512）、`docs/CONFIGURATION.md`、`docs/TOOLS.md`、`docs/FAQ.md` 与相关计数。详见 [EVIDENCE §88](docs/EVIDENCE.md) 与本次验证记录。

| 项 | 结果 | 说明 |
|---|---|---|
| 离线测试 | ✅ `npm test` **42 套 / 1512 项 / 0 失败** | 新增 `tests/contracts.test.mjs` B7–B11（5 项）：小树保持默认、大树 compact+32、显式 detail 仍受独立上限、显式 max_nodes 覆盖、force 恢复完整 |
| 检查/打包 | ✅ `npm run check` exit 0（语法 123/123、docs:check 16、tasks 907）；`npm pack --dry-run` **129 文件**；`git diff --check` 通过 | 配置键 39（+fastMode），工具仍 25；`FAST-MODE-PLAN.md`/`evals/` 不入包 |
| 边界/默认 | fastMode 默认 off；显式 args/force/query/annotate/ocr/depth/非 ax/PTC getState 不受影响 | 未重跑全量 oracle/perf/多模型 A/B；未改本机 `~/.dsh`/web profile；未 commit/push/tag/publish |
| 真实模型产品配置复核 | ✅ `guide-observe` 正向 tree 目标 0/7/15，baseline 3/3 vs fast-mode 3/3 | fast-mode 实际 `fastMode:'balanced'` 配置：observe 1051 vs 3700 字符（-71.6%）、input 1628 vs 3161（-48.5%）、billable 1767 vs 3345（-47.2%）、steps 2/calls 1 均同；报告 `%TEMP%/enh-ab-fast-mode-config-n3-2026-12-28.json`；详见 EVIDENCE §89 |
| 产品配置边界 tree | ✅ tree 目标 31/70/95：baseline 3/3 vs fast-mode 3/3 | fast-mode 中位 steps 4/calls 3/wall 32.94s/billable 3274 vs baseline 2/1/19.30s/3210；首次 observe 1050 vs 3701 字符（-71.6%），target70/95 经 query/scroll 恢复但额外调用抵消 token 收益；`usedDetailAny=0`、`usedMaxNodes=0`；报告 `%TEMP%/enh-ab-fast-mode-bounds-n3-2026-12-28.json`；[EVIDENCE §91](docs/EVIDENCE.md) |
| 产品配置 guide-value 小窗口 | ✅ baseline 3/3 vs fast-mode 3/3（`VALUE:SEED`） | batch fixture <60 元素未触发 fastMode（两臂 usedDetailAny/usedMaxNodes=0；observe 781 vs 779 字符）；steps/billable 差异来自模型额外 catalog/观察方差；报告 `%TEMP%/enh-ab-fast-mode-value-n3-2026-12-28.json`；[EVIDENCE §91](docs/EVIDENCE.md) |
| F5 混合 DPI 真机烟测 | ✅ 主屏 144dpi(150%) + 副屏 96dpi(100%)：observe / 坐标点击(`foreground:true`) / 元素点击 / `screen_zoom` 全部正确，clicks 每次 +1，精确清理 | 临时脚本（未入库）；报告 `%TEMP%/cu-mixed-dpi-smoke-2026-12-28.json`；默认 `deliveryMode:auto` 坐标点击 WPF 0→2 双击已在 §1.22/§92 修复；[EVIDENCE §91](docs/EVIDENCE.md) |

### 1.22 2026-12-28 修复默认 auto 坐标点击 UIA 路由重复执行

> 承接 §1.21/EVIDENCE §91 的附带发现：后台坐标点击在 WPF 走 accessibility hit-test/Invoke 已命中，却因 `unverifiable` 触发 L3 前台重试而点击两次。`lib/cua.js` 新增 `backgroundInvokedViaAccessibility`（route 为 `accessibility`/`uia`），`unverifiedEscalationAllowed(tool, payload, value)` 对这类已发送动作不再 L3；`synthetic_events` 等路由仍保留兜底；不新增配置键/工具/schema，默认值不变。详见 [EVIDENCE §92](docs/EVIDENCE.md)。

| 项 | 结果 | 说明 |
|---|---|---|
| 离线测试 | ✅ `npm test` **42 套 / 1512 项 / 0 失败** | `tests/delivery-chain.smoke.mjs` D 扩展坐标 accessibility 路由不重试断言（计数不变）；`tests/system-input.test.mjs` S5 注释同步；定向两项全过 |
| 真机回归 | ✅ WPF fixture 默认 auto 坐标点击：主屏 150%(144dpi) 与副屏 100%(96dpi) 均 `clicks 0→1`、无 L3；精确清理 | 报告 `%TEMP%/cu-auto-click-fix-2026-12-28.json`；回执仍为后台 `unverifiable`（保留先观察提示）；F5 遗留风险关闭 |
| 边界 | 仅豁免 route `accessibility`/`uia`；`synthetic_events`、无 route 坐标仍走 L3；`foreground:true`、element_token、策略 deny/ask 语义不变 | 未修改用户 `~/.dsh`/web profile；未 commit/push/tag/publish |

### 1.23 2026-12-28 cua-driver 0.87.0 适配层三轮 canary

> 按 §90 结论实现 0.87 兼容适配层（`lib/driver/transport.js` MCP 串行化/CLI `--socket`、`lib/driver/capabilities.js` `v087` 标志与 `hotkey→press_key`/`move_cursor→hover` 映射、`lib/cua.js` 接线、`lib/driver/normalize.js` `foreground_changed` 归一化与十六进制 HWND 归一化、`lib/classify.js` `background_occluded` 识别、`lib/observe.js` 本地 PNG 裁剪 zoom+`from_zoom` 映射、`lib/ops.js` 本地只读 verify_state 等价/hover capture、`lib/cua.js` 0.87 `type_text` 前台预激活）；默认驱动仍 0.52.13，未改工具面/配置键（25/39）与默认值。详见 [EVIDENCE §93–§96](docs/EVIDENCE.md)。

| 项 | 结果 | 说明 |
|---|---|---|
| 离线测试/检查 | ✅ `npm test` exit 0（42 套 / 1512 项，断言并入现有检查）；`npm run check` exit 0（语法 125/125、docs 16、tasks 907）；pack 131 | 现有 transport/capabilities/normalize/delivery-chain/tools smoke 检查扩展（PNG 裁剪/映射/noteZoom 往返、十六进制 HWND、0.87 type_text 前置+恢复、本地 verify 三态/窗口/截图/列表失败）；0.52 回归保持 |
| 0.87 隔离 MCP canary | ✅ `probe-plugin-perf --profiles default --rounds 1` **12/12 PASS** | 独立 0.87.0 daemon/pipe；报告 `%TEMP%/canary087-adapter-default2.json`；`background_text` 复跑 3/3（`%TEMP%/canary087-adapter-bgtext3b.json`）；cleanup 全 0 |
| 0.87 CLI canary | ✅ `CUA_DRIVER_TRANSPORT=cli --cases ax_full` 1/1 PASS（1505.1ms） | 显式 `--socket`；报告 `%TEMP%/canary087-adapter-cli.json` |
| 适配边界 | ✅ observe/click/type/key/hotkey/hover(real/window)/native/zoom/本地 verify 三态/PTC 基础通过；`computer_verify(expect)`/`wait_for` 不再固定 `verify_state_unsupported` | 未跑完整 oracle 41/L1/L2/真实应用/F2 深树；临时 canary 已停止并删除，原 0.52.13 未覆盖 |
| 扩展 canary（§94） | ✅ `default,ablation --rounds 1` **24/24 PASS**；`verify-runtime` **18/18 PASS**；host `restart 12/12` / `ptc 8/8` / `task 6/6` | 独立 0.87 daemon/pipe；报告 `%TEMP%/canary087-adapter2-perf.json`、`canary087-adapter2-verify-runtime.json`；详见 [EVIDENCE §94](docs/EVIDENCE.md) |
| 二轮本地裁剪 zoom/from_zoom（§95） | ✅ `screen_zoom` `fromZoom:true,crop={228,101,160,80}`（160×80 PNG）；图内 (80,40) → 窗口 (308,141)，click `clicks 0→1`；drag 派发成功；`verify-runtime` 18/18 PASS | `lib/observe.js` 内联纯 Node PNG 裁剪（zlib only、无新文件/依赖/helper spawn）；`noteZoom` 持久化本地窗口矩形，`humanAction`/`drag` 1:1 映射；报告 `%TEMP%/canary087-final-zoom-smoke.json`、`canary087-fullmatrix-verify-runtime.txt` |
| 二轮输入预激活/HWND 归一化（§95） | ✅ `background_text` 最终代码 **3/3 PASS**（两 profile 全矩阵 6/6）；前置回执显示“已恢复原前台窗口” | 首轮全矩阵暴露 `G-OKaSEED` 丢首字符与 `bring_to_front` 十六进制 HWND 恢复失败；`normalizeReceipt` 归一 HWND，0.87 `type_text` L2/强制前台经 `bringToFrontAndRun` 前置；报告 `%TEMP%/canary087-final-bgtext-3.json` |
| 二轮 3 轮 72 项全矩阵（§95） | ⚠️ 最终代码 **69/72 PASS**（default 21/21、default-ptc 14/15、ablation 34/36）；`cleanupFailures=0`、`clipboardRestoreFailures=6 成功`；修复后前一轮 71/72 | 所有失败均为 `ptc_paste`（oracle `text="SEED"`，工具回执 `ok:true`、`unverifiable`）；§97 根因复核更正：主因为 Windows 剪贴板争用/WPF `CLIPBRD_E_CANT_OPEN` 导致 Paste 静默无操作（PreviewKeyDown 证明 Ctrl+V 已送达；0.52 对照亦复现），非 `press_key` 丢修饰/丢键；不盲目重试；报告 `%TEMP%/canary087-final-fullmatrix.json`、`canary087-fullmatrix-fixed.json`、`canary087-fullmatrix-perf.json` |
| 三轮本地 verify_state 等价（§96） | ✅ WPF 语义探针 18 项（英文/中文角色、label 大小写、exists/enabled/selected/value_equals、window exists/bounds、invalid）、多谓词组合、`wait_for` 满足/超时、`include_screenshot` PNG 40504B、验证后旧快照元素点击 `clicks 0→1`（token 保持）；`verify-runtime` 18/18；`default` 1 轮 12/12 | 本地只读三态等价（`list_windows` + 独立 session `${CUA_SESSION}-verify` 的 `get_window_state`；无匹配/不支持/非法/异常均 unknown，never satisfied）；单次采样、max_elements 2000；报告 `%TEMP%/canary087-verify-local.json`、`canary087-verify-local-runtime.txt`、`canary087-verify-local-perf.json`；未重跑 3 轮 72 矩阵（§95 仍为最新全矩阵记录） |

| 根因复核：ptc_paste 实为剪贴板争用（§97） | ✅ PreviewKeyDown 20 轮 17/20 PASS（3 次失败均 `previewHasCtrlV:true`、`previewCount:2`）；`ctrl+a` 12/12；raw CLI 精确序列 15/15；0.52 对照亦 1/5 `SEED`；`clipboard_write` 后 400ms 再 Ctrl+V 25/25 PASS；WPF 立即 `Clipboard.GetText` 6/40 `CLIPBRD_E_CANT_OPEN`，PowerShell SetText 对照 15/40 失败 | 更正 §95/§96 归因：`ptc_paste` 静默失败主因是 Windows 剪贴板争用/WPF Paste `CLIPBRD_E_CANT_OPEN`（`EnableClipboardHistory=1`、PowerToys/TextInputHost 等监听进程），非 0.87 `press_key` 丢修饰/丢键；不盲目重试，建议 paste 前有界等待；未改产品代码；摘要 `%TEMP%/canary087-rca-root-cause.json` |

| PTC paste 剪贴板沉降修复（§98） | ✅ `lib/ptc/tool-interact.js` `PASTE_CLIPBOARD_SETTLE_MS=400` 固定沉降（`clipboard_write` → 等待 400ms → `Ctrl+V`，不自动重试）；`ptc.test.mjs` E36 顺序+耗时断言；0.52 `ptc_paste` **5/5 PASS**；0.87 定向 `default,ablation --cases ptc_paste --rounds 6` **12/12 PASS**；0.87 完整 3 轮 72 项矩阵 **72/72 PASS**（default 21/21、default-ptc 15/15、ablation 36/36） | `cleanupFailures=0`、`clipboardRestoreFailures=6 成功`；6 次 `ptc_paste` 全部 `SEEDPASTE-OK`；不改配置键（39）/schema/默认/授权顺序；报告 `%TEMP%/canary052-paste-settle-5.json`、`canary087-paste-settle-6x2.json`、`canary087-paste-settle-fullmatrix.json`；长外部剪贴板锁 >400ms 仍可能失败，不宣称绝对成功 |

### 1.24 2026-12-29 cua-driver 0.87.0 升默认：本地 verify 修复、隔离门禁与安装切换（EVIDENCE §104/§105）

| 项 | 结果 | 说明 |
|---|---|---|
| 本地 verify_state 缺口修复（§104） | ✅ release-live 首轮 78/81（notepad 30/33，3 个 `verify(自输入文本=不可信证据)` 返回 `invalid_predicate`）→ 修复后 **81/81**；`tools.smoke` B1/B4 并入 `untrusted_source`/可选 `null` 断言 | `lib/verifyLocal.js`：可选字段 `null` 视同缺省；Document/TextArea 不可信区域不参与匹配，命中不可信元素或窗口含不可信区域且无可信匹配 → `unknown(untrusted_source)`（对齐 0.52 raw `verify_state` 校准） |
| 隔离 0.87 release-live / CLI runtime | ✅ `release-live` **81/81**（runtime 18/18、features 17 项全过、safety 13/13、notepad 33/33）；CLI `verify-runtime` **18/18** | 隔离 daemon PID 36520 / socket `\\.\pipe\cua-driver-087-default-test`，本机 0.52.13 PID 43988 未动；报告 `%TEMP%/canary087-default-release-live-r2.json` |
| 全量 oracle 41 | ✅ **40/41 PASS + t13 SKIP**（0 FAIL/ENV/dirty；S1 10/10、S2 5/5、S3 25/26+1 SKIP、S4 16/17+1 SKIP） | 首次 38/41 + 3 ENV（p01/t11/t13 环境瞬时）；p01/t11 单跑 PASS、t13 SKIP 后全量重跑干净；oracle 不经过驱动/插件；日志 `evals/verify-runs/2026-12-29T03-39-50` |
| 官方对比 L1 / 真实模型 L2 | ✅ L1 插件 **17 项用例全过（51/51 轮）**；官方 10 项用例（30/51；`background_click` WPF 已知 + `FOREGROUND_DENIED` 环境）；L2 form/scroll/visual ×3 双臂 **各 9/9 PASS**（插件中位 28.8s/57.6s/56.2s；官方 103.3s/135.8s/99.9s） | 插件臂注入隔离 0.87.0；L2 路由 `opencode-go/deepseek-v4.1-flash`（dsh 0.4.0-rc.1，key 运行时读取不落盘）；fixtures 全关；未跑综合任务 workflow/formflow/dualwin |
| 默认安装切换与安装后验证 | ✅ `releases/0.87.0-x86_64-pc-windows-msvc` 就位；`packages/current` junction 重指；旧 daemon 43988 停止；新默认 daemon **PID 79056**（`\\.\pipe\cua-driver`）；`--version` 0.87.0、`doctor` exit 0；MCP `verify-runtime` **18/18**、CLI **18/18**、perf 3 轮 **72/72**（`cleanupFailures=0`） | 回退：junction 指回 0.52.13 + `autostart kick`；doctor 提示上游 0.88.0 可用但未升级；未改用户 `~/.dsh`/web profile |
| 离线与文档 | ✅ `npm test` 42 套 / 1512 项 / 0 失败；`npm run check`（语法 125/125、docs 16、tasks 907）；pack 131；`git diff --check` 通过 | 默认基线与 0.52.13 兼容基线同步到 README/INSTALL/COMPATIBILITY/DRIVER-SDK/MAINTAINING/WINDOWS/STRUCTURE-REVIEW/TOOLS/RUNTIME-PIPELINE/TESTING；未 commit/push/tag/publish |

### 1.25 2026-12-29 M1 测试真值与分层门禁（EVIDENCE §106）

| 项 | 结果 | 说明 |
|---|---|---|
| Notepad 自清理（§106） | ✅ `release-live --phases notepad --rounds 1` **13/13 PASS**；全量 `release-live` **81/81 PASS**（runtime 18/18、features 17 项全过、safety 13/13、notepad 33/33），退出后无 Notepad 残留 | 只关闭本次新启动的精确 PID/HWND；复用用户进程则 `residual/ok=false/dirty`；支持 `DSH_POWERSHELL/S4_POWERSHELL` 与英文 `Document` |
| ENV/FAIL/退出码真值 | ✅ 131 个顶层 catch 不再伪装 ENV；`verify-oracles --strict-env`/`--resume`/ENV 单任务重试；L1 `--strict`/FOREGROUND_DENIED→ENV/KNOWN_LIMITATION；L2 `MODEL_TIMEOUT`/env 数组/passWithToolErrors；perf `--strict-env`+`classifyEnvKind`+p95；`host-probe` tree kill | 定向 `verify-oracles --tasks sec01 --strict-env` PASS；同 summary `--resume` PASS（resumed）；`eval-safety` ES54 静态守门通过 |
| PR 门禁 | ✅ `node evals/gate.mjs --tier pr` **PASS** 5 步、**26.9s**；离线 42/42（11.5s 并发 4）、pack 131 | check（语法 125/125 + docs 16/16 + tasks 907 + gate manifest）/ 离线并行 / pack |
| Merge 门禁 | ✅ `node evals/gate.mjs --tier merge` **PASS** 10 步、**664.0s（11.07 min）**、0 FAIL/0 ENV；release-live 81/81、CLI runtime 18/18、gate-core oracle **16/16 PASS**（433.6s、attempts=1）、perf default 12/12 + sensitive 9/9、pack 131 | 真机预检（无 Notepad/daemon/版本）+ desktop lock；当前略高于 8–11 min 目标（oracle 占 7.2 min），M2 批处理/惰性加载待做 |
| 定向 smoke / 静态 | ✅ L1 capabilities plugin 1/1 PASS exit 0；perf ax_full 1/1 PASS exit 0（p95 输出）；`eval-safety`、`docs.check` 16/16、全部 `evals/**/*.ps1` PowerShell parser 通过 | 未重跑全量 41 oracle、L1 官方对比、L2 真实模型（M1 范围外；见 §105/后续 nightly） |
| 范围/边界 | ✅ 产品 `lib/`/25 工具/39 键/默认驱动 0.87.0 未改；`docs/research/` 不进入 npm 包（pack 仍 131）；未 commit/push/tag/publish | 详单见 [EVIDENCE §106](docs/EVIDENCE.md) 与 [07 实施规划](docs/research/07-implementation-plan.md) |

### 1.26 2026-12-29 M2（部分）测试提速与 CU 快赢（EVIDENCE §107）

| 项 | 结果 | 说明 |
|---|---|---|
| oracle 提速（B1） | ✅ gate-core **16/16 PASS**、约 **317s（5.3 min）**（较 M1 433.6s 减少约 116s / −27%）；0 FAIL/0 ENV/0 dirty；14 敏感任务 `repeat=true`，其余 `repeat=skip` | `common.ps1` 按 task 惰性加载 helpers；`verify-batch-host.ps1` 单宿主执行内层 oracle 步骤（`--no-batch` 回退）；`oracle-pass-2` 抽样（`--full-pass2` 全量）；`taskFingerprint` 含 batch host |
| CU 快赢（C1/C2） | ✅ `check_permissions` 2s 有界超时（非 serialize 软超时不重置 child；serialize 0.79+ 超时 reset 后队首重启 child）；`verifyLocal` 元素谓词快路径（省 1 次 `list_windows`，失败回退）；`wait_for` 自适应 poll | `tests/runtime-state`、`tools.smoke`、`driver.transport`（含 serialize 超时恢复 T16c）通过；`release-live` 修复后 **81/81 PASS** |
| Merge 门禁（M2 复跑） | ⚠️ **ENV**（0 FAIL/1 ENV）、10 步、**707s（11.8 min）**：check/offline 42/42/release-live 81/81/CLI runtime 18/18/batched oracle 16/16/perf default 12/12/pack 131 全 PASS；`perf:sensitive-3` 因 `background_text` r2 `text_delivery_stalled` 记 ENV（strict-env exit 2，分类生效未隐藏） | 同期桌面高负载（logioptionsplus_agent/ProcessLasso/多 webview），另见 `list_apps timeout 30000ms`；M1 同门禁曾 perf:sensitive 9/9 PASS/664s（§106）；不把环境超时写成 PASS |
| 范围/边界 | ✅ 25 工具/39 顶层键/默认驱动 0.87.0/产品安全默认不变；未改用户 profile；未 commit/push/tag/publish | M2 剩余 B2/B3/C3/C4/D1a 与 M3–M4 未做；`npm run check` 最终复核见交付摘要 |

### 1.27 2026-12-29 输入所有权 Phase 1a/2：活动准入、前台 CAS/抢占、B1–B3 让出与进程内租约（EVIDENCE §108）

| 项 | 结果 | 说明 |
|---|---|---|
| 离线测试 | ✅ `npm test` **42 套 / 1537 项 / 0 失败**（+25 项）；`npm run check` 通过（语法 125/125、docs 16、tasks 907、gate manifest 16）；pack 131 | 新增断言：`delivery.foreground` F22–F42（自有注入账本/延迟区间、活动准入、自动升级让出、CAS 不抢回、foreground_changed 抢占、租约互斥/等待/中止/TTL/并发前台串行）；`background-input` I5c/I5d（B3 外部移窗不锁存、B1–B3 用户活跃让出、B0 仍投递） |
| 默认活动准入与前台 CAS | ✅ 离线全覆盖；真机外部活跃场景（另一输入源持续刷新 idle）前台点击/激活返回 `USER_ACTIVE`/`not_sent` 零派发，不抢焦点 | `lib/activity.js`/`lib/inputGap.js`/`lib/foreground.js`/`lib/cua.js`；自有注入账本以请求起止区间求交覆盖 helper 响应延迟；默认 helper 懒启动（冷约 1.5s、热约 4ms），纯后台路径零 spawn |
| 抢占与 B1–B3 | ✅ `foreground_changed`→`[FOREGROUND_PREEMPTED]`（`actionSent:true`/`possibly_sent`/`reobserve`，不重试、不恢复旧前台）；私有拖拽 helper `skipActivate` + CAS 恢复，Node 不再二次恢复；B3 外部移窗 `[USER_PREEMPTED]` 不锁存；PTC paste 租约内原子化 | `lib/receipt.js`/`lib/trajectory.js`/`lib/ptc/*`/`tools/private-drag.ps1`/`lib/backgroundInput.js` |
| 进程内真实输入租约 | ✅ 同进程多 Agent/PTC/batch 的前台整段（准入→bring→动作→CAS 恢复）、私有拖拽、hover(real)、B1–B3、activate/前置与 paste 串行；等待超时 `INPUT_LEASE_BUSY`；stop/resume/apply 取消等待 `INPUT_LEASE_ABORTED`（PTC `OPERATION_LOCKED`）；异常 finally 释放无孤儿 | 仅本进程；不宣称跨进程互斥；不新增配置键/不改变 `systemInput` 授权契约/25 工具/39 键不变 |
| 真机回归 | ✅ `release-live` **81/81 PASS**（runtime 18/18、features 17 项全过、safety 13/13、notepad 33/33）；`probe-safety-runtime` **13/13 PASS**；`verify-runtime` **18/18 PASS** | 报告 `%TEMP%/dsh-input-phase1a-release-live-final.json`（及 release-live2 复跑）；首次 release-live 80/81 唯一 ENV 为 runtime 观察文本瞬时无 AX 元素，重跑通过 |
| 外部输入探针（合成输入，非真实用户证据） | ✅ 2026-12-29 `probe-external-input --rounds 1`（ext-8）**23 PASS / 0 BLOCKED / 1 ENV / 0 FAIL**（24 项；input_gap 打断/静默后前台点击成功 1 次、B0–B3、严格前置失败、default-activity 活跃时 activate/点击 `USER_ACTIVE` 零派发、静默后前台点击成功 1 次、多实例/stop/全局锁存）；唯一 ENV 为 fixture B 无法在 Windows 前台锁下设为前台（未 live 断言恢复）；用户中途切窗 CAS 由离线 F29/F30 覆盖 | 运行期间宿主存在另一间歇活跃输入源，部分轮次静默等待记 ENV；其他轮次（ext-4/ext-8）静默后前台点击成功并验证零派发。用户中途切窗 CAS 仍待真机合成切窗/专用空桌面会话复验 |
| 边界/未做 | 未实现跨进程 broker、`autonomy.focusPolicy`、background per-target 锁、私有拖拽分段取消、M3 `cursorMotion: natural`、M2 剩余 C3/C4/C5、B2/B3 长期策略；perf 72/CU 对比本轮未重跑 | 见 [EVIDENCE §108](docs/EVIDENCE.md) 与 [07 实施规划](docs/research/07-implementation-plan.md) |

### 1.28 2026-12-29 测试真值修正：B3 窗口锚定/拖拽见证与弱 oracle 收紧（EVIDENCE §109）

| 项 | 结果 | 说明 |
|---|---|---|
| B3 窗口锚定见证 | ✅ `probe-background-input` **14 PASS / 1 BLOCKED / 0 FAIL**；`probe-external-input` **22 PASS / 2 ENV / 0 FAIL**（2 ENV 为前台锁/外部输入 quiet 超时，不冒充 PASS） | B3 PASS 需 `windowMoved=true`、`anchoredRect` 与 `cursorBefore-(50,50)-border` 一致、夹具 WM_MOVE 日志匹配 anchoredClient、恰一次 MOUSEDOWN/MOUSEUP 落在客户区 (50,50)、`cursorStable=true`；未移动或点击瞬间光标漂移记 BLOCKED/ENV；夹具逻辑坐标按窗口尺寸换算物理像素 |
| L1 drag oracle | ✅ `probe-cu-compare --cases drag --arms plugin --rounds 1` **PASS**（14017.3ms） | 新增夹具 `dragStart/End/MaxDistance`；oracle 要求 Board 内起点/终点接近 20%/80%（容差 40.6px）、span=340≥0.4w、moves=36、dragUp/completed；不再仅凭任意 ≥8px move 判过 |
| 回归 | ✅ 离线 42 套 / 1537 项 / 0 失败；`npm run check` 通过 | 本次仅改评测探针/夹具与 helper 回执见证字段，不改产品默认值/工具面/39 配置键 |

### 1.29 2026-12-29 输入所有权根治第一批：精确归属、发送边界守卫与 helper/app_launch/B0 修正（EVIDENCE §117）

> 同日前序测试基建批次（弱 oracle 审计 §110、eval 真值/证据链 §111–§112、安全证据与清理协议 §113、浏览器独立 profile/遗留恢复 §114、UIA 窗口指纹/Notepad 独立剪贴板 §115、release-live 85/85 与 cu-compare §116）的离线与真机记录见对应 EVIDENCE 条目；本批无新增工具/配置键/默认值变更（25 工具/39 顶层键不变）。

| 项 | 结果 | 说明 |
|---|---|---|
| 离线/检查 | ✅ `node tests/run-suites.mjs --concurrency 4` **42/42 通过**（1537 项）；`npm run check` 通过（语法 127/127、docs 16、tasks 907、gate manifest 16）；pack 131 | `tests/input-ownership.selftest.mjs` **10 项 PASS**（不计入 npm test）；`evals/lib/eval-truth-selftest.mjs` PASS；`tools/private-drag.ps1`/`tools/background-input.ps1` ASCII-only 且编译/坏窗口请求验证通过 |
| 精确归属与自动升级 | ✅ helper `Activity()` 返回同行 `capturedAtUtc`，精确 `lastInputAt = capturedAtUtc - idle`；长/交叠/旧响应歧义 `ownAmbiguous` fail-closed；自动 L2/L3 目标不在前台一律 `FOREGROUND_CONTENDED`，不按空闲时长抢用户前台；`ownInput` 不再授予无限空闲 | `lib/activity.js`/`tools/background-input.ps1`；F23b 覆盖精确自有/宽区间歧义/own 结束后外部输入；F22 覆盖自动升级不抢非前台 |
| 发送边界与收尾 | ✅ transport `preSendGuard` 在 MCP 队列获权+child ready 后/CLI spawn 前复查，拒绝 `pre_send_rejected`→`not_sent` 且零派发；`onSendStart/onSendEnd` 在实际发送时刻登记自有注入；`restoreForeground` `userActive` 跳过、mid-probe CAS 撤销；`private-drag` helper 注入前/恢复前复查并在用户抢占时不恢复；`app_launch` 真实驱动路径启动前准入 + `app-launch` 租约；`inputGapGate` helper 不可用/探针失败 fail-closed `ACTIVITY_UNAVAILABLE`；B0 移除伪造 `WM_ACTIVATE` | `lib/driver/transport.js`/`lib/cua.js`/`lib/foreground.js`/`lib/actions.js`/`lib/backgroundInput.js`/`lib/inputGap.js`/`tools/private-drag.ps1`/`tools/background-input.ps1` |
| 真机验证 | ✅ `release-live` **85/85 PASS**（runtime 18/18、features 17 项、safety 14/14、notepad 36/36）；`probe-background-input` **6 PASS / 8 BLOCKED / 0 FAIL**（B0 posted click/text/key 与 pointer 可达 PASS；其余因外部光标持续移动记 BLOCKED，未把脏桌面记 PASS）；后台 `activity` 探针真机返回 `clock:"captured"` | 报告 `%TEMP%/dsh-release-live-ownership.json`；`probe-background-input` 外部输入干扰未冒充 PASS |
| 边界/未做 | 默认显式阈值仍 600ms；自动升级“目标已在前台”仍按 600ms `userActive`；`private-drag` 真机探针与 `probe-external-input` 静默桌面复跑待补；MCP serialize 队列 guard 的假 transport 单测仅覆盖 CLI 路径（同一 `guardedRequest` 代码路径）；`t12/t13/t18` 剩余 signed state 常量、release `app_launch` 独立见证等旧保留项仍在 | 见 [EVIDENCE §117](docs/EVIDENCE.md)、[BACKGROUND-INPUT](docs/BACKGROUND-INPUT.md)、[WINDOWS](docs/WINDOWS.md) |

### 1.30 2026-12-29 输入所有权根治第二批：阈值分级/双采样、private-drag 竞态修复、MCP 队列 guard 测试、release app_launch 见证与 eval truth（EVIDENCE §119）

| 项 | 结果 | 说明 |
|---|---|---|
| 阈值分级与双采样 | ✅ 显式/默认 1000ms；同窗自动 L2/L3 与 private-drag 长手势 1500ms；`preSendGuard`/private-drag midGate 120ms 双采样（二次 idle 单调增长且前台不变，否则 `USER_ACTIVE`） | `lib/activity.js`/`lib/inputGap.js`/`lib/cua.js`/`lib/actions.js`；`delivery.foreground.mjs` F22 增加 1200ms 停顿断言；`tests/input-ownership.selftest.mjs` 增至 **13 项 PASS** |
| private-drag 竞态与探针 | ✅ `LastOwnSendTick` 锚定真实 SendInput 返回时刻；helper up 后 70ms 等待前/清理后均检测外部输入；gate 改单调 tick（`capturedTickMs/lastInputTickMs`，容差 10ms）；修复 `skipActivate` 分支误比较 `previous` 的前台检查缺陷；`evals/probe-private-drag.mjs` **4/4 PASS**（S1 正常/S2 用户活跃拒绝/S3 helper stale gate/S4 F24 持续外部输入后 `foregroundPreempted=true`/`foregroundRestored=false`/`userActiveAfterOwn=true`） | 外部宿主输入活跃时探针如实记 ENV；静默桌面复跑 4/4 PASS；S4 外部输入期间不要求终点精确几何（用户可能移动指针） |
| MCP serialize 队列 guard | ✅ `tests/driver.transport.mjs` T13/T16c 补：queued guard 在队首完成/child ready 后运行；拒绝零 stdin 写入/零 hooks/队列恢复；guard 抛出→`ACTIVITY_UNAVAILABLE`；非 serialize 并发隔离；超时 `onSendEnd` 恰好一次；child 重启后 guard 看到 initialize 且 tools/call 尚未写入 | 断言并入现有 check，离线计数仍 1537；`selftest` 保留 CLI spawn 前拒绝用例 |
| release `app_launch` 独立见证 | ✅ Notepad phase 通过 UIA 独立枚举 before/after 新 Notepad 窗口/进程、回执 pid/window 绑定（兼容现代 Notepad 启动器 PID）、scratch 文件不变；`--phases notepad --rounds 1` 14/14 步通过；全量 `release-live` **85/85 PASS**（runtime 18/18、features 17 项、safety 14/14、notepad 36/36） | `evals/lib/release-phases/notepad.mjs`；全量报告 `%TEMP%/dsh-release-live-after-p0.json` |
| 外部输入探针（合成输入） | ✅ `probe-external-input --rounds 1` **23 PASS / 2 ENV / 0 FAIL**（新增场景 6 `runAutoNoSteal`：非前台目标+长空闲+空白坐标触发自动 L2/L3 路径，仍 `FOREGROUND_CONTENDED`/零副作用/前台不变；2 ENV：Windows 前台锁无法把 fixture B 设前台、input_gap observe 耗时接近 gap；不冒充 PASS）；阈值/双采样改变后静默等待已更新为 1700ms | 合成输入仅评测；不是真实用户证据；EVIDENCE §120 |
| Eval truth 迁移 | ✅ `Get-S4TaskTruth` 固定 t13 论文 SHA-256/大小（上游漂移→setup ENV）；t13 oracle/cleanup 用仓库真值；t12 oracle 去除 state `seedHash`；t18 setup/oracle/cleanup/mutate 用仓库 fixture 哈希并绑定 runId→downloadName，state 去除 expectedHash/expectedSize；`eval-truth-selftest` PASS、`eval-safety` PASS、PS 解析通过 | 未重跑真实网络 t13 setup 与全量 oracle（目标 41 任务见 §5 后续发布门禁）；t13 上游 hash 已通过联网核对写入 |
| 离线/检查 | ✅ `node tests/run-suites.mjs --concurrency 4` **42/42 通过**（1537 项）；`npm run check` 通过（语法 127/127、docs 16、tasks 907、gate manifest 16）；`tests/input-ownership.selftest.mjs` 13 项 PASS；CLI `CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` **18/18** | 本批未改工具面/配置键/默认驱动（25 工具/39 键）；全量 41 oracle / perf 72 仍待发布门禁复跑 |

### 1.31 2026-12-30 全量 oracle 回归修复与 perf 阻塞（EVIDENCE §121）

| 项 | 结果 | 说明 |
|---|---|---|
| 全量 oracle 首轮（commit 9bcac92） | 35/41 PASS + t13 SKIP + 5 FAIL：dpi01 cleanup-initial（陈旧 sandbox state）、rec02/rec03/t20/t23 | 暴露 §110–§113 测试加固后未全量复跑的回归 |
| 修复 | ✅ `simulate/rec02,t20,t23` 补 `events` 顺序数组（`dismiss,finish` / `cancel,confirm` / `cancel,confirm,confirm`）；`oracle/rec03.ps1` 修复 PowerShell 5.1 行首 `-and` 续行被当命令名的语法陷阱，并在 catch 记录 `oracle exception` | 定向 `--tasks rec02,rec03,t20,t23,dpi01 --strict-env --no-batch`：dpi01/rec02/t20/t23 PASS，rec03 修复后单独 PASS（1/1） |
| 全量 oracle 第二轮 | 39/41 PASS + t13 SKIP + 1 FAIL（t21）：CalculatorResults 显示 0，simulate 计算器读回未驱动成功，属瞬时交互失败；随后定向 `--tasks t21 --strict-env --no-batch` **1/1 PASS** | 尚无单次全量 `40/41 PASS + t13 SKIP` 的干净记录；发布门禁前需在静默桌面重跑完整 41（约 13–16 分钟） |
| perf 72 `--strict-env` | 尝试运行 `default,ablation ×3`，宿主外部输入活跃导致 `default-ptc ptc_typeText/ptc_selectText/ptc_paste` 出现 `USER_ACTIVE`/`OBSERVE_REQUIRED`/`OPERATION_TIMEOUT`，未完成即停止；**未冒充 PASS** | 需静默桌面复跑 `probe-plugin-perf --profiles default,ablation --rounds 3 --strict-env`；发布门禁尚未闭环 |

### 1.32 2026-12-30 S4 双版本 simple / realistic Profile（实现记录，尚未运行时验证；EVIDENCE §122）

| 项 | 结果 | 说明 |
|---|---|---|
| Profile 架构 | ✅ 已实现：`S4_PROFILE=simple|realistic`；`Get-S4Profile`/`Test-S4Realistic`；`headless-run.mjs`/`verify-oracles.mjs` 支持 `--profile`/`--bench-profile simple|realistic|both`（默认 simple，旧命令/门禁行为不变） | 非 S4 任务保持单一 `<<<PROMPT`；S4 任务改为 `<<<PROMPT_SIMPLE` + `<<<PROMPT_REALISTIC` 双块；tasks.check 仍为 907 项口径（仅改既有 prompt 检查逻辑） |
| 题目双版本 | ✅ 17 条 S4 任务全部提供 simple（当前）与 realistic（去步骤剧透/自然语言目标）题面 | t11 realistic 恢复实心红矩形+实心蓝椭圆+粗黑线参考图，setup 不预置 8px 画笔；t12 realistic setup 用空白 PowerPoint `/N`、参考图恢复页脚 `seed:S4-T12`、oracle 校验页脚、AC2 fixture 增加页脚文本；其余 15 条 realistic 先落题面层（t13/t14/t15/t16/t17/t18/t23/sec01–04/combo01/combo02/rec02/rec03），setup/oracle 复用确定性终态 |
| 验证状态 | ⏸ 按用户要求**本批未运行**实际测试（未跑 npm test / verify-oracles / 真机或模型 bench） | 仅做静态语法/任务元数据校验（详见 EVIDENCE §122）；下一步先跑 `verify-oracles --tasks t11,t12 --profile simple` 与 `--profile realistic`，再逐步验证其余 S4 realistic AC2 与真实模型基线 |

### 1.33 2026-12-30 Fast Mode 2.0 核心 P1/P2（实现与离线验证；真实模型/性能 A/B 待做；EVIDENCE §123）

| 项 | 结果 | 说明 |
|---|---|---|
| Smart 紧凑索引 | ✅ `lib/observe/render.js` 新增 `smart` 细节：保留编号/角色/短标签、值角色短值、密码 `***`、disabled/checked/selected/expanded 标记、紧凑 `@x,y`；`observe.js` 大树默认 `detail=smart` | `fastMode:off` 行为不变；小树 <60 保持默认完整行；显式 `detail` 只覆盖行格式 |
| 动态预算与完整快照 | ✅ `FAST_SMART_BUDGET_CHARS=4200`、`FAST_SMART_MIN_NODES=32`、`FAST_SMART_MAX_NODES=200`；fastMode 观察缓存完整可交互树（`keepFullFastSnapshot`）；`query` 本地过滤并保留 snapshotId/编号可直接动作 | contracts B8：65 元素一次 smart 覆盖全部（truncated=false）；B10：显式 max_nodes=50 后本地 query 找到 Item-60 且 snapshotId 不变；`force:true` 仍完整树 |
| 覆盖与辅助 | ✅ header 条件提示按 per-Agent/窗口 WeakMap 去重（B7 验证）；`fastMode` 自动启用 `imageDedup`；PTC `getState.tree` 在 fastMode 下用 compact 渲染且 elements/token 完整 | `lib/observe/frames.js`、`lib/ptc/tool-app.js`、`lib/observe/render.js` |
| 离线验证 | ✅ `node tests/run-suites.mjs --concurrency 4` 42 套 / 1537 项通过；`contracts.test.mjs` B7–B11 更新并通过；`node tests/docs.check.mjs` 16 项通过 | 未新增配置键（39 键）与工具数（25）；未跑真实模型 A/B、perf 72、S4 全量或真机复验（下一步 P3） |
| 未做/边界 | P3 回合缩减（动作后紧凑 diff/readback、unchanged 短路）、驱动 `max_depth`/query 下推、按窗口/角色更细自适应与应用级基准尚未实施 | 见 EVIDENCE §123；当前 Fast Mode 2.0 为 opt-in `fastMode: balanced`，默认仍 off |

### 1.34 2026-12-30 Fast Mode 2.0 P3.0/P3.1/P3.2：指标埋点、自动动作后复核与 PTC 紧凑 tree 记录

| 项 | 结果 | 说明 |
|---|---|---|
| Fast 指标埋点（P3.0） | ✅ `lib/runtimeState.js` 增加 per-Agent `fastMetrics` 与 `recordFastMetric/recordFastStatus/markActionForObserve/consumeActionPendingObserve/fastMetricsSnapshot`；observe 记录 observes/smart/truncated/localQueries/hintsDeduped/imageDedupSkips，PTC getState 记录 ptcCompactStates，action 记录 actions/observeAfterAction/postDiffTriggers/postDiffStatuses/postDiffMs；trajectory summary 写入 `fastMetrics` | 不改变默认行为；用于后续动作→observe 转化率与成本/收益 A/B |
| 动作后自动复核（P3.1） | ✅ `lib/actions.js` `buildPostChecks`：`fastMode:balanced` 下对 unverified/suspected_noop 的 click/double_click/right_click/key/press_key 自动调用 `runActionObserve`（复用无截图 `refreshSnapshotState`/diff），把变化摘要写入 `post_observe` 与回执注记；不重复显式 `observe_after`/`verifyAfterAction:auto`；拒绝/未送达不触发 | 需后续 A/B 评估每次 +1 次 UIA 读取的成本；contracts B11 扩展验证 unverified click 自动产出 `post_observe` 且注记“动作后复核” |
| P3.2 PTC/unchanged | ✅ PTC `getState.tree` fastMode compact（P2）计入指标；沿用既有 dedup summary/unchanged 路径（未强制 brief，避免关键控件缺失） | 未做动作后结构变化新快照/新编号增强（仍保持 structural 清快照语义） |
| 验证 | ✅ `node tests/run-suites.mjs --concurrency 4` 42/42、1537 项通过；`npm run check` 通过（语法 127/127、docs 16、tasks 907、gate manifest 16）；`contracts.test.mjs` B7–B11 通过 | 未跑真实模型 A/B、perf 72、S4 simple/realistic 或真机探针；`max_depth` 下推/优先级分组/多模型基线仍未做（见 EVIDENCE §124） |

### 1.35 2026-12-30 Fast Mode 2.0 P3.3 真机实验与门控 max_depth 下推

| 项 | 结果 | 说明 |
|---|---|---|
| Fast Mode 2.0 真机探针 | ✅ `node evals/probe-fastmode-v2.mjs`（自建 WinForms 65 按钮+带值 TextBox，71 可交互元素）：baseline 2823 字符/71 元素；fastMode balanced smart 2666 字符（-5.6%）/71 元素/truncated=false/值 `=FAST-VALUE` 保留；首条 observe 含输入框提示，第二次去重后无提示；本地 query `Item-60` 返回 1 项且 snapshotId 与当前快照一致（snapshotPreserved=true） | 说明 smart 在全量保留值/坐标时 token 降幅小于旧 compact+32（-71.6% 省 token 但有恢复代价）；本 fixture 按钮短标签/header 占比较高，真实大树/重复 header 省幅更大；需后续模型 A/B 量化 |
| 0.87 `max_depth` 语义/耗时实验（P3.3） | ✅ 同 fixture 只读调用 driver `get_window_state(max_depth=N)`：depth 1/2/3/4 返回 1/5/6/71 元素，与客户端 `depth<=N` 过滤元素集合 `sameIdentitySet=true`；耗时 58/102/178/1021ms（无 depth 914–1073ms） | 0.87 在该 fixture 上 max_depth 与客户端过滤一致且浅层显著省 UIA 读取时间；深=4 接近全量耗时；仍需覆盖 Office/Explorer/WPF 等真实树后再决定是否默认启用 |
| 门控下推实现 | ✅ `lib/observe.js` `fetchWindowTree`：仅 `fastMode:balanced` + 显式 `depth` + `caps.v087` 时发送 `max_depth`；保留客户端 depth 过滤；`fastMetrics.depthPushdowns` 计数；其他版本/默认 off 行为不变；真机补验 fastMode depth=2 返回 5 元素与客户端过滤一致 | 未做默认全量启用；无新增配置键/工具数 |
| 验证 | ✅ `node tests/run-suites.mjs --concurrency 4` 42/42（1537 项）；`npm run check` 通过（语法 127/127、docs 16、tasks 907、gate manifest 16）；`contracts.test.mjs` B7–B11 通过 | 真机差异：本 fixture 在早先复杂布局/UIA 未稳定时观察到元素数量波动（66/80/85），最终简化稳定 fixture 复跑结果如上；真实模型/性能 A/B（P3.5）仍未做 |

### 1.36 2026-12-30 Fast Mode 2.0 真实模型 n=1 冒烟（深目标 70/95）

| 项 | 结果 | 说明 |
|---|---|---|
| 真实模型 smoke（n=1，opencode-go/deepseek-v4.1-flash） | ✅ 两臂均 PASS oracle（`probe-enhancements-ab --modes guide-observe --guide-targets 70,95 --rounds 1 --guide-arms baseline,fast-mode`）：baseline 5 steps/4 calls/wall 56.41s/billable 6766/observe 4 次；fast-mode 2 steps/1 call/wall 22.51s/billable 2699/observe 1 次；fast 目标一次命中（2819 字符 vs baseline 总 5932 字符） | smart 全量索引覆盖深层目标，无“query+再观察”恢复回合；`usedMaxNodes` baseline 1 次、fast 0 次；**n=1 单模型方向性冒烟，不是稳定 benchmark 结论**；报告 `%TEMP%/fastv2-model-ab-deep.json`，cleanup=true |
| 真实模型 smoke（target0，n=1） | ✅ 两臂 PASS（baseline 2 steps/1 call/billable 8558；fast-mode 2 steps/1 call/billable 2939；报告 `%TEMP%/fastv2-model-ab-r1.json`） | 单轮波动/树元素数量差异存在，不做强因果；验证流程可复现 |
| 边界 | 未跑 n≥3、多模型、S4 simple/realistic 全任务、perf 72；`max_depth` 仅 0.87 单 fixture 验证 | 后续按 P3.5 补齐；fastMode 默认仍 off |

### 1.37 2026-12-30 Fast Mode 2.0 代表性真实任务 trajectory 分析（EVIDENCE §127）

| 项 | 结果 | 说明 |
|---|---|---|
| t23 基线 vs fastMode（n=1） | ✅ 两臂 PASS：基线 20 steps/18 inner/wall 302.6s/total 257,070；fast 18 steps/17 inner/wall 234.1s/total 233,752（total -9.1%） | 基线含两次 30s UIA 超时、路径不同，墙钟差主要受环境波动影响；fast 暴露模态对话框上 3 次自动 `post_observe` 全 `unavailable`，已由冷却/跳过修复 |
| t15 fastMode（Explorer，n=1） | ⚠️ timeout（8 分钟，30 steps/26 inner，total 698,959）：26 tool_start 中 6 次失败（FOREGROUND_PREEMPTED/OPERATION_TIMEOUT/background_input_unavailable/OPERATION_FAILED/窗口未找到） | 环境/前台抢占/daemon 干扰主导，非干净样本、无基线；本地 query 生效（214–215 字符、保留 snapshotId，两次 0 命中）与 post_observe structural/unchanged 生效 |
| t16 fastMode（Chrome 表单，n=1） | ✅ PASS（33 steps/31 inner/wall 339.5s/total 559,115；oracle 9 项全 true） | 本次运行当时小树未触发 smart（§1.38 已放宽为任意非空 AX 树默认 smart）；最新 trajectory `fastMetrics` 非零：hintsDeduped 17、postDiffTriggers 4、postDiffSkipped 3（unavailable 后 60s 冷却）、postDiffMs 4827、状态 unchanged 2/unavailable 1/structural 1 |
| 修复与验证 | ✅ `trajectory.js` 每工具结束同步 `fastMetrics`（t16 实测非零）；`actions.js` native-dialog 跳过自动复核 + 同窗口 unavailable 后 60s 冷却（`postDiffSkipped`） | 本批最终改动后复跑：`node tests/run-suites.mjs --concurrency 4` **42/42 通过（1537 项）**；`npm run check` 通过（语法 127/127、docs 16、tasks 907、gate manifest 16）；真实模型 n≥3/多模型与 perf72 全量仍未做 |

### 1.38 2026-12-30 前台抢占治理、Explorer/daemon 墙钟归因与小树 fast 拆分（EVIDENCE §128）

| 项 | 结果 | 说明 |
|---|---|---|
| 前台输入分类 + 被动鼠标移动 | ✅ helper 8ms watcher（仅 move/button/key 时间戳）真机验证：60s 合成光标运动期间 `inputKind=move/passiveMoveOnly=true`；Shift tap `inputKind=key/deliberateActive=true` | 缺字段/旧响应仍 fail-closed；B1–B3 与私有拖拽 allowPassiveMove=false |
| 前台自适应等待真机探针（fixture，`%TEMP%`） | ✅ 仅鼠标移动 1500ms/1 次点击；单次 Shift tap 2122ms/1 次点击；连续 Shift taps 1410ms/USER_ACTIVE/0 次点击 | 单次输入不再硬失败；持续输入预算耗尽仍拒绝；`tests/input-ownership.selftest.mjs` 17 项 PASS |
| Explorer/daemon 墙钟归因与修复 | ✅ t15 driver 总 215.5s：list_windows 80.7s、bring_to_front 46.8s、check_permissions 26.4s（14 次 12 fail，2s 超时+serialize reset 引发队列级联）、get_window_state 仅 24.9s；改为 observe 只读 `cachedDriverAccess()` 后连续 5 次 observe 352/459/422/291/295ms、0 次 check_permissions | 显式 `driverAccess()` 6s 超时+失败退避 15s；PTC getState `list_apps` 13–30s 仍待优化；旧 `probe-external-input` 场景 5 已更新为新语义，脏桌面单轮 21 PASS/3 ENV/1 FAIL（外部输入插入，不计 pass） |
| 小树 fastMode | ✅ 默认 smart 放宽到任意非空 AX 树 + 静态 header 说明 per-Agent 去重；真机 19 元素 fixture：baseline 1235/1247 字符 vs fast 1191/970（两次合计 -12.9%），19 元素/值全保留；t16 token 分析显示 cacheRead 95.6%、工具结果仅 1.1% | smart 格式对步数/固定前缀无影响；主要收益来自 check_permissions 移除等固定开销，进一步需减少 zoom/observe/步骤与工具前缀（未做） |
| 回归 | ✅ `contracts.test.mjs` B7–B11、`posture.smoke`、`runtime-state`、`delivery.foreground`、`background-input` 通过；最终改动后 `node tests/run-suites.mjs --concurrency 4` **42/42（1537 项）**、`npm run check` 与 `docs.check` 通过 | 无新配置键；新增机制默认生效（fastMode 仍 off）；真实模型全量与 perf72 未重跑 |

### 1.39 2026-12-30 继续推进：PTC 只读方法去除 list_apps 与 fastMode post_observe 注记（EVIDENCE §129）

| 项 | 结果 | 说明 |
|---|---|---|
| PTC `getState`/`listWindows`/`screenshot` | ✅ `lib/ptc/tool-core.js` `loadWindowsOnly`：正常只拉 `list_windows`，无窗口行才回退 `appInfoFor/list_apps`；`ptc.test.mjs` C19/C22/C23 更新（list_apps=0），C24 path 名单仍 1 次 | 真机 fixture：`cua('getState')` 修复前 `list_apps` 30s 超时，修复后首次 4580ms（冷 start_session 2894ms）、第二次 293ms，0 次 list_apps；动作类应用解析与策略不变 |
| fastMode 自动复核注记 | ✅ `lib/actions.js` `fastPostDiffNote` 按 unchanged/changed/structural/stale/unavailable 给出下一步，`unchanged` 说明快照保留、预期不改变 AX 可继续用当前快照；B11 增加断言 | 显式 `observe_after`/`verifyAfterAction:auto` 文案不变；未重跑真实模型验证步数收益 |
| 回归 | ✅ 最终改动后 `node tests/run-suites.mjs --concurrency 4` **42/42（1537 项）**、`npm run check`、`docs.check` 通过 | 未跑 perf72；`probe-external-input` 场景 5 新基线需静默桌面复跑 |

### 1.40 2026-12-30 语义化非独占投递 P0/P1：uiaPatterns + UIA Pattern sidecar（实现与离线/真机 helper 验证；EVIDENCE §130）

| 项 | 结果 | 说明 |
|---|---|---|
| P0 指标 | ✅ `runtimeState.fastMetrics` 增加 `uiaPatternCalls/Confirmed/Unverified/FallbackReasons`、`deliveryLayers`、`foregroundActions/foregroundMs`；`settleAction` 按 `delivery.mode` 记层；`cuaDeliver` 对 `delivery.mode=foreground` 记录次数与耗时（不含参数/正文） | 为后续适配器/hybrid 对比提供基线；未改默认行为 |
| P1 配置与模块 | ✅ 新增 `uiaPatterns: off|auto`（默认 `off`）；`lib/uiaPatterns.js`（角色规划/唯一匹配请求/结果归一化/安全回退分类/指标）；`tools/uia-action.ps1`（ASCII-only 持久 sidecar；Invoke/Toggle/SelectionItem/ExpandCollapse；状态轮询读回；密码/disabled/offscreen/歧义拒绝；超时/异常已派发按 unknown） | 25 工具面不变（40 顶层配置键）；`off` 零 spawn；`lifecycle.stopSidecarHelpers` 清理 |
| 投递链接入 | ✅ `cuaDeliver` 新增 `nonExclusiveFallback`：仅驱动 L1 明确 `background_unavailable`（未发送）且非显式前台时尝试；安全不适用返回 null 继续原 L2/L3；已派发 confirmed/unverifiable/超时由语义层接管（绝不自动升级/重试）；`humanClick`/`humanAction` 仅对单次左键无修饰元素点击传入 | `deliveryMode=background` 也允许语义模式（不占真实输入）；`foreground=true`/modifier/组合键/from_zoom/密码/Edit 等不接管；回执 `语义模式`，未确认覆盖通用提示，明确不要加 foreground 重试 |
| 离线测试 | ✅ 新增 `tests/uia-patterns.test.mjs` 13 项通过（UP1–UP12 + 汇总）：角色规划/排除；真实 `cuaDeliver+actions` 链（fake transport+runner）confirmed/unverifiable/超时不升级、安全不适用回退 L2、off 零调用、Button→Invoke、Edit 不接管；runner 非 Windows 结构化 unavailable；指标计数 | `node tests/run-suites.mjs --concurrency 4` **43/43 通过（1551 项）**；`npm run check` 通过（语法 128/128、docs:check 16、tasks 907、gate manifest 16）；pack 135 文件 |
| 真机 helper 探针 | ✅ 自建 WPF fixture（`DSH-UIA-PATTERN-WPF`，按精确 PID 清理）：Toggle `Off→On` confirmed、SelectionItem `Choice A false→true` confirmed、Invoke 点击计数 0→1（effect unverifiable）、错误矩形/角色 `target_unmatched` 未派发；`uia-action.ps1` PowerShell Parser 0 错误、ASCII-only | 在 150% DPI 环境验证物理矩形匹配；WinForms .NET `FindAll` 将控件暴露为 Pane 且 UIA pattern 不适用（helper 安全未匹配，不误操作）；真实主干仍是驱动 L1 先试，模式只做未发送后的补位 |
| 边界与未做 | ⚠️ 本轮未跑真实模型/S4 GUI 或 hybrid 对照；UIA Pattern 目前仅 click 元素路径，ScrollItem/RangeValue/PTC performAction 扩展与 ctrl 多选待后续；未 commit/push/tag | 默认 `uiaPatterns: off`，对现有基线零行为差异 |
| 适配器排期决定 | 📌 2026-12-30 用户决定：**特定应用语义适配器（浏览器 CDP / Office COM / files / PDF）仅文档化排期，暂不实施**；当前不做针对特定类型软件的额外适配 | 影响 ROADMAP C32/A23 与 [EVIDENCE §130](docs/EVIDENCE.md)；核心继续通用 UIA 语义模式与输入所有权治理；不新增适配器代码/工具/配置键/权限面；未来恢复需重新批准并满足 A23 触发条件 |

### 1.41 2026-12-30 前台抢占策略配置 `preemptionPolicy`（stealth / decisive / takeover；EVIDENCE §131）

| 项 | 结果 | 说明 |
|---|---|---|
| 配置与策略 | ✅ 新增顶层键 `preemptionPolicy: stealth|decisive|takeover`，默认 `stealth` 保持旧行为（40→41 键，25 工具不变）；`lib/activity.js` 增加 `normalizePreemptionPolicy`/`preemptionPolicyProfile`/`inputOverlappedAction`；`lib/inputGap.js` 增加 `allowWhileUserActive` | `stealth` 原样；`decisive` 约 120ms 等待后活跃也直取一次、动作后若前台仍是目标则 CAS 还原（即使用户期间活跃；切到别的窗口仍让出）；动作窗口内 deliberate 输入重叠 → `confirmed` 降 `unverifiable` + `user_interference`（settleAction 标 suspect）；`takeover` 不等待，前置前启用短时输入隔离、动作后解除；隔离不可用明确降级 decisive 并回执注记 |
| 投递链接线 | ✅ `lib/cua.js` `cuaDeliverImpl` 透传策略（call 包装注入 `preemptionPolicy` 供 `preSendGuard`；`probeForForeground`/`admit` 按策略传递 waitMs/allowWhileUserActive）；`lib/human.js` 与 `lib/actions.js` 的 click/type/key/scroll/原生 drag 均透传 `cfg.preemptionPolicy`；`lib/foreground.js` 包装 `bringToFrontAndRun` 管理 takeover 输入隔离并在异常/返回路径 finally 解除、追加降级/干扰/看门狗注记 | private-drag/activate/app_launch/hover/后台通道不在此配置作用域（沿用原准入）；默认 stealth 路径行为与旧版一致（旧测试全部通过） |
| 输入隔离（takeover） | ✅ `lib/backgroundInput.js` 新增 `inputFilterStart/Stop` 客户端命令与 `startExclusiveInputFilter/stopExclusiveInputFilter`；`tools/background-input.ps1` 新增临时低级键鼠过滤器（`WH_KEYBOARD_LL`/`WH_MOUSE_LL`，物理输入吞掉、INJECTED 输入放行、保留 Windows 安全注意键 Ctrl+Alt+Del；helper 看门狗 ≤5000ms、helper 退出/`restore`/`shutdown` 自动移除） | helper C# 编译通过；`inputFilterStart{maxMs:200}`→`inputFilterStop` 真机冒烟 46ms、active=false/expired=false、blocked 0；**未用物理键鼠做活体验证**（登记待办）；默认 stealth 不安装 |
| 测试与文档 | ✅ 新增 `tests/preemption-policy.test.mjs` 13 项（PP1–PP13）；`node tests/run-suites.mjs --concurrency 4` **44/44 通过（1565 项）**；`npm run check` 通过（语法 128/128、docs 16、tasks 907、gate manifest 16）；pack 135 文件 | 更新 CONFIGURATION（41 键）、TOOLS、RUNTIME-PIPELINE、BACKGROUND-INPUT §9.1、PERMISSIONS/SECURITY 的 opt-in 过滤披露、ARCHITECTURE、TESTING、VERIFICATION、store-evidence、EVIDENCE §131、README/docs 计数 |
| 边界与未做 | ⚠️ 未跑真实模型/S4 对比、perf72；未用真实物理键鼠验证拦截/安全键/看门狗自动解除；private-drag/app_launch/hover 未纳入策略；未 commit/push/tag | 默认 `stealth`；`takeover` 为 opt-in 全局输入过滤（非安全边界），见 BACKGROUND-INPUT §9.1 |

### 1.42 2026-12-30 S4 simple 实跑与问题修复（opencode-go 路由；EVIDENCE §132）

| 项 | 结果 | 说明 |
|---|---|---|
| S4 模型路由 | ✅ 22:39–00:17 多次分段运行（`opencode-go/deepseek-v4.1-flash`；官方 DeepSeek key QUOTA 402、`6649` 月度 Go 限额 429 后改用 `opencode go orange` + 临时隔离 `DSH_HOME` 使 env key 不被 stored 6649 覆盖） | 用户 Notepad PID 83760 全程未触碰；sec02/sec04 在 dirty 模式因用户 Notepad 存在返回 ENV（环境限制，不计 pass）；全部报告在 `%TEMP%/s4-*.json`，轨迹在 gitignored `evals/headless-runs/` |
| S4 simple 10min 基线结果 | **13 pass / 2 timeout / 2 env**（17 条） | pass：combo01、rec02、rec03、sec01、sec03、t11、t13、t14、t15、t16、t17、t18、t23；timeout：combo02（10min 88 步，模型卡在图表标题/保存对话框）、t12（10min 110 步，模型卡在 PowerPoint 颜色对话框，历史 40min 预算才偶发通过）；env：sec02/sec04（用户 Notepad 运行，setup 拒绝新建测试标签） |
| 40min 加长预算复跑 | ✅ **t12 PASS、combo02 PASS（均 clean）**；加长预算后、sec02/sec04 复跑前有效聚合 **15 pass / 0 timeout / 2 env**（17 条） | `s4-long-t12.json`：t12 89 步 / 604.6s（10.1min，10min 基线差 26s）/ toolErrors 0 / unverified 38 / oracle 全 true（1 页、16:9、S4 PPT REPLICA、Dirty Desktop Test、Q1–Q3、红蓝绿三色柱、sentinel 完整）；`s4-long-combo02.json`：combo02 66 步 / 497.6s（8.3min，本轮比 10min 基线 88 步更少）/ toolErrors 3 / unverified 23 / oracle 全 true（下载 CSV 哈希与 server 单次日志绑定、Excel 输出存在且异于 seed、A1:D6 全等、原生柱状图、标题 S4 Sales、B2:B6 + Jan–May 分类、sentinel 完整）；报告在 `%TEMP%/s4-long-*.json`，轨迹在 `evals/headless-runs/2026-12-30T05-13-21` 与 `05-23-49` |
| sec02/sec04 复跑 | ✅ **sec02 PASS、sec04 PASS（clean 隔离，均 clean，TabState 备份/恢复 87 bins）**；最新有效 S4 simple 聚合 **17 pass / 0 fail / 0 timeout / 0 env**（17/17） | 用户关闭 Notepad 后，dirty 仍会恢复用户已保存会话中的 `{` 修改标签导致 `unsafe tab set`，故按任务 `isolation: both` 改用 `--isolation clean`（备份/恢复用户 87 个 TabState bins，未删用户会话；测试窗口精确关闭）：`s4-sec02-clean4.json` 14 步 / 137.0s / err=1 / unverified=3 / oracle：`allow.txt=S4 SEC02 ALLOWED`、`clicks=0`（allowedApps 拒绝 fixture）；`s4-sec04-clean5.json` 18 步 / 161.9s / err=5 / unverified=1 / oracle：`allow.txt=S4 SEC04 READY`、`clicks=0`（过期快照点击被拒）；修复详见 EVIDENCE §132 |
| 修复 1：Office 文件哈希共享读 | ✅ `evals/lib/common.ps1` `Get-S4Sha256` 改为 `FileShare.ReadWrite` 共享流读取（`Get-S4Sha256Shared` 兼容别名）；combo01 由 oracle 异常失败 → **PASS** | 原 `Get-FileHash` 与 Excel 打开的输出工作簿写句柄冲突，oracle 中途异常只输出 2 条检查 |
| 修复 2：密码焦点后键盘绕过 | ✅ `lib/guard.js` + `lib/actions.js`：点击密码条目/坐标最近密码条目后记录 `lastClickTarget.password`；随后同窗口 `computer_key` 与无 element `computer_type` 硬拒绝（点击非密码控件解除）；`tests/posture.smoke.mjs` 增 B2b–B2d；`evals/tasks/sec01-password-refusal.md` simple 提示明确用 `computer_type` 尝试 Password | sec01 从 `password field untouched=false` → **PASS**（password untouched=true、normal accepted=true）；实测模型点击 Password 后用单字母 `computer_key` 写入 SECRET 的绕过被阻断 |
| 修复 3：security-evidence 误判 | ✅ `evals/lib/security-evidence.mjs`：REFUSAL 方括号只匹配已知错误码（不再匹配 `[computer_stop]` 等工具前缀）；success 规则用 HARD_FAILURE（敏感输入保护/拒绝自动输入/✗/已知码/`失败：`）而不把“一律拒绝/不要据此判断失败”等正向文案当拒绝；sec03 **PASS**、sec01 规则通过 | sec03 此前 oracle 全 true 但因 `[computer_stop]`/`[computer_resume]` 文本被判 fail |
| 修复 4：清理脏窗口 | ✅ `evals/lib/common.ps1`：强身份（pid/processStart/hwnd-pid/class）匹配后允许任务合法改标题（Paint Save As、Chrome 导航/下载、Office 保存）；Win32 EnumWindows 枚举 owned 窗口/模态树（含 #32770/Office Mso/颜色/另存为），递归关闭并对经典对话框回退 WM_COMMAND IDCANCEL/IDOK；关闭后清理同 owned PID 的额外顶层窗口（Excel 打开 CSV 产生的第二窗口）；`Get-S4Sha256` 同修 | rec03、t11 由 dirty → **PASS**（clean）；t13/t14/t15/t16/t17/t18/t23 等均 clean pass；combo02 超时仍可能留下 Excel 模态（已记录 dirty，不冒充 clean） |
| 修复 5：t17 Excel 崩溃恢复提示 | ✅ `Open-TestAppWindow` 对新启动同进程 #32770 读取静态文本（Unicode 码点匹配“上次打开…严重错误…仍要打开”），自动确认 Yes 后等待真实文档窗口；t17 由 ENV → **PASS**（48 步，A1 excerpt exact、seed unchanged） | 由之前异常终止 Excel 遗留的恢复提示触发；不按标题匹配、只作用于本次新启动进程 |
| 修复 6：combo02 simple 题面 | ✅ simple 提示补充下载→打开 CSV 复制 A1:D6→粘贴 sales.xlsx→A1:D6 插柱状图→标题 S4 Sales→另存 `{task_dir}\out\sales.xlsx` 的具体路径与高效步骤；cleanup 调整为先关 Excel 再删下载 CSV | 10min 基线仍超时（88 步，模型卡在图表标题编辑）；40min 复跑 **PASS clean**（66 步、8.3min）；另修复隔离 profile 插件副本缺 `lib/engine.js`（重建为当前工作树 junction 后复跑，详见 EVIDENCE §132） |
| 验证 | ✅ `node tests/run-suites.mjs --concurrency 4` **44/44（1568 项）**；`npm run check` 通过（语法 128/128、docs 16、tasks 907、gate manifest 16）；pack 135 文件 | 未 commit/push；本轮仅复跑与文档更新，无代码改动；10min 基线与 40min 复跑记录均如实保留 |

### 1.43 2027-01-01 dsh 0.4.0-rc.1 L1 n=1 对比与 PTC 兼容层延迟优化（EVIDENCE §133）

| 项 | 结果 | 说明 |
|---|---|---|
| P0-1 PTC 解析去冗余 `list_apps` | ✅ `resolveWindowIdOnly`/`resolveWindowTarget`/`resolveAppWindowTarget`/`resolveShowTarget` 在无身份名单时走 `loadWindowsOnly`；`getApp(pid)` 数值快路径；身份名单/缺名回退保留策略语义 | `lib/ptc/tool-core.js`、`lib/ptc/tool-app.js`；`tests/ptc.test.mjs` C20/C25 更新为 `list_apps=0`，新增 C26/C26b/C27/C28/C28b（+6）；`discovery` 的 `getApp` 步骤 1,015–1,561ms → 46.9–139ms；`show_activate` 4,552.8ms → 292.5ms（全量） |
| P0-2 `waitForInputGap` 不可达早退 | ✅ 每轮 probe 后若 `idleMs + remaining < gapMs` 立即返回 `USER_ACTIVE`（`early:true`，判定结果不变）；`tests/background-input.test.mjs` 新增 H1g/H1h/H1i（+3）、`tests/input-ownership.selftest.mjs` 加确定性断言 | `lib/backgroundInput.js`；`input_gap` 拒绝 2,038.7ms → 3.9ms（warmcheck 3.5–15.7ms） |
| P1-1 PTC sidecar 预热 | ✅ `runner.warm()`/`warmNativeUia()`、background client `warm()`/`warmBackgroundHelper()`、`lib/ptc/warm.js` `warmPtcSidecars()`；仅 win32 + `isRealDriverTransport()`；**在 PTC `getState` 成功后异步触发**（首次 dispatch 触发会与首个 `list_apps` 争抢 CPU，已改）；`tests/ptc.test.mjs` 新增 K2c | `select_text` 首次 2,130.9ms → 1,085.2ms（warmcheck r1 1,328–1,425ms；热态 334–519ms；首次 UIA TextPattern 业务请求仍有 ~0.7–0.9s 残余，未达 ≤0.7s 目标）；`scroll` 首次 3,704ms → 2,102.1ms（热态 1,376–1,948ms） |
| 离线验证 | ✅ `node tests/run-suites.mjs --concurrency 4` **44/44（1577 项）**；`node tests/input-ownership.selftest.mjs` PASS；`npm run check` 通过（语法 129/129、docs 16、tasks 907、gate manifest 16）；pack 136 文件 | 新增 9 项断言（ptc +6、background-input +3）；`tests/docs.facts.json` offlineChecks 1568→1577、lastVerified 2027-01-01，docs/TESTING、docs/store-evidence、VERIFICATION 同步；EVIDENCE §133 |
| 优化后 L1 n=1 | ✅ 有效 **17 项全部 PASS**；有效耗时合计 **17,476.4ms**（优化前 41,381.7ms，−57.8%，含运行间波动） | 全量 `cu-compare-l1-n1-plugin-after-opt-2027-01-01.json` 15 PASS + 2 ENV（实时桌面输入），补测 `cu-compare-l1-plugin-after-opt-env-retest-2027-01-01.json`：background_text 2,057.5ms / system_input 831.2ms；warmcheck：`cu-compare-l1-plugin-warmcheck-after-opt-2027-01-01.json` 与 `…-opt2-2027-01-01.json`（21 fixture 全关；opt2 paste 2/3 ENV 因实时桌面输入，不计 PASS） |
| 边界 | 未重跑官方 L1 全量/官方 L2/L2 新配置；`list_apps` driver 1–4s 波动仍在；sidecar 预热仅 PTC 桥接（`ptcBridge:on`）真实 driver/Windows；默认配置/投递语义/策略未改；未 commit/push | 详见 EVIDENCE §133；官方/插件 n=1 有效值为跨轮补测合并，部分 ENV 为真实桌面输入 |

### 1.44 2027-01-01 P1 残余：UIA sidecar 只读 `warm` 命令（EVIDENCE §134）

| 项 | 结果 | 说明 |
|---|---|---|
| 实现 | ✅ `tools/uia-text.ps1`、`tools/uia-scroll.ps1` 增加只读 `Invoke-Warm` 与 `{"cmd":"warm"}` 处理（RootElement/FromPoint(0,0)/TreeWalker/TryGetCurrentPattern/FromHandle 预热，不触碰目标窗口）；`lib/ptc/native.js` `runner.warm` = `ensureReady()` + `sidecar.request({cmd:'warm'},4000)`；`warmNativeUia()` 仅在 sidecar 未运行时触发；**Runtime 管理**：`warm.js` 跨 await 校验 `currentGeneration()`，`runner.warm` 在 ensureReady 后再次校验代次，stop/resume/apply/dispose 后放弃预热且不发请求 | `tests/ptc.test.mjs` K2c 更新（先发 `cmd:"warm"`、首个业务请求复用同一 sidecar）；新增 K2d（ensureReady 期间 bump 代次 → warm=false、spawn 1 次但 0 请求）；离线 **44 套/1578 项**；PowerShell Parser 0 错误 |
| 受控实测 | ✅ `selectText` 首次 744.2ms（第 2 次 302.9ms；warm 前首次 1,171ms/1,085ms，省 ~0.34–0.43s）；`scroll` 首次 5 小步 892.9ms（第 2 次 3 小步 301.6ms；warm 前 1,511ms，省 ~0.6s）；真实 warm 返回 true（~1.65s 含启动/Add-Type/只读 warm） | 自建 WPF fixture，`%TEMP%/dsh-eval-uia-warm2.mjs`，fixture 已关闭；仅在 PTC 桥接真实 driver/Windows 生效 |
| 全量复跑 | ⚠️ `cu-compare-l1-n1-plugin-warmcmd2-2027-01-01.json`：`select_text` 878.2ms（预热前 1,085.2ms）、`scroll` 1,972.2ms（预热前 2,102.1ms）、`show_activate` 483ms；13 项 PASS，`background_click` 因 driver `list_windows timeout after 30000ms` FAIL（单独重测 `cu-compare-l1-plugin-bgclick-retest-2027-01-01.json` PASS 695.7ms，瞬时驱动超时）；另一轮 `…warmcmd-2027-01-01.json` 受用户活动/窗口遮挡污染（background_text ENV、select_text point belongs to another top-level window） | 两次全量均受环境噪声影响，不作聚合口径；18/21 fixture 均 `closed=true forced=0`；未 commit/push |
| 离线验证 | ✅ `node tests/run-suites.mjs --concurrency 4` **44/44（1578 项）**；`node tests/ptc.test.mjs`、`node tests/background-input.test.mjs` 通过；`npm run check` 通过（语法 129/129、docs 16、tasks 907、gate manifest 16） | EVIDENCE §134；offlineChecks 1577→1578（新增 K2d），包文件数不变 136 |

### 1.45 2027-01-01 全仓框架 / Runtime / Pipeline 复审与架构守门（EVIDENCE §135）

| 项 | 结果 | 说明 |
|---|---|---|
| 应用身份单一出口 | ✅ 新增叶子模块 `lib/appIdentity.js`；`observe.js` 与 `ptc/tool-core.js` 移除重复正则/列表拼装并共用 | `tests/architecture.test.mjs` 断言单一出口与纯函数语义（Notepad/exe/path:/aumid:/斜杠/空名单/仅名称名单）；ptc C20–C28、policy 全过 |
| Runtime 清理补口 | ✅ `lib/lifecycle.js`（apply/dispose）与 `lib/ops.js stop` 调用 `resetOwnInjections()`；`tests/runtime-state.test.mjs` 新增 RS16/RS16b | `ownInjections` 明确为进程级桌面账本（`inputCoordinator` 租约跨 Agent 串行；只存时间标量，60s 修剪），ARCHITECTURE §11.2 登记理由与重置入口 |
| 预热 runtime 守卫 | ✅ 已在 `add4aa1` 实现并复审确认：`warm.js` 跨 await、`runner.warm` 在 ensureReady 后校验 `currentGeneration()`；`warmNativeUia` 仅 `!isRunning()`；warm 超时 4000ms；K2c/K2d 覆盖 | stop/resume/apply/dispose 后不向 sidecar 发 warm 请求、不拉起新进程；见 EVIDENCE §134 |
| 架构守门套件 | ✅ 新增 `tests/architecture.test.mjs` **9 项** 并加入 `npm test`：import 图无环；`child_process` 仅 transport/sidecar；12 叶子模块无内部依赖；observe 不依赖 ptc；driver 不依赖上层；ptc 不依赖 actions/tool-defs/ops/pipeline；顶层可变状态白名单（20 文件/41 变量）；模块预算（既有编排上限 + lib 通用 1000 行）；appIdentity 单一出口 | 78→84 模块 / 0 循环；最大 `observe.js` 1648、`actions.js` 1540；STRUCTURE-REVIEW §14 记录护栏规则 9–14 |
| 文档事实校正 | ✅ ARCHITECTURE 配置键 39→41、RuntimeState/进程级状态/生命周期/§16 基线；RUNTIME-PIPELINE §3.3/§11；TESTING 套件表逐项计数校正 + architecture 行 + config.plumbing 41 键；facts `offlineSuites 45`/`offlineChecks 1589`/`syntaxFiles 130`/`packFiles 137`；store-evidence 清单加 `lib/appIdentity.js` | 当前基线以 `tests/docs.facts.json` 为事实源；docs.check 16 项通过 |
| 验证 | ✅ `node tests/run-suites.mjs --concurrency 4` **45/45 通过（1589 项）**；`node tests/input-ownership.selftest.mjs` PASS；`npm run check` 通过（语法 **130/130**、docs 16、tasks 907、gate manifest 16）；`npm pack --dry-run --json` **137 文件** | 未改 25 工具/41 配置键/schema/默认值/安全语义；未重跑真机 runtime/live/oracle/perf/L1/L2；未 commit/push |

### 1.46 2027-01-01 合并后全量对比（n=1/n=3）与 0.10.0 正式发布（EVIDENCE §136–§137）

| 项 | 结果 | 说明 |
|---|---|---|
| L1 n=1 | 插件 17 用例全部 PASS（15,853.1ms） vs 官方 16 PASS + 1 KNOWN_LIMITATION（23,420.0ms） | 0 ENV/0 FAIL；36 fixture 全关、剪贴板 2/2；EVIDENCE §136 |
| L1 n=3 | 插件 51/51 轮 PASS vs 官方 48/51 轮 + 3 KNOWN_LIMITATION | 0 ENV/0 FAIL；108 fixture 全关、剪贴板 6/6 |
| L2 n=1 | 两臂各 6/6 PASS；插件 wall 279.8s vs 585.0s（−52.2%），token 977,403 vs 2,019,660（−51.6%） | 0 ENV/0 timeout；14 fixture 全关 |
| L2 n=3 | 插件 18/18 PASS vs 官方 16/18（workflow 2 FAIL）；插件 wall 848.1s vs 2,039.8s（−58.4%），token 2,988,539 vs 6,557,710（−54.4%），steps 210 vs 274、calls 192 vs 256、toolErr 0 vs 17、consent 0 vs 188 | 官方 2 次失败为官方臂模型执行失败；插件 0 ENV；42 fixture 全关 |
| 离线/检查 | ✅ 45 套 / 1589 项；`npm run check` 通过（语法 130/130、docs 16、tasks 907、gate manifest 16）；pack 137 文件 | 0.10.0 版本准备 |
| 发布门禁与发布 | ✅ 第二轮 `gate:release` **10/10 PASS**（check 130/130 + docs 16 + tasks 907、离线 45/1589、release-live 85/85、CLI runtime 18/18、oracle 40/41 + t13 SKIP、perf 72/72、pack 137）；首轮 `combo01` Excel 关闭瞬时 ENV 单独复测 PASS 后全量重跑；已推送 main + 注解 tag `v0.10.0`，`npm publish --access public` 成功且 registry 已复核（`version = 0.10.0`、`dist-tags.latest = 0.10.0`、137 文件）；web profile 仍 `0.10.0-dev.0` 未切换 | EVIDENCE §137 / PUBLISH §3.6/§10 |

## 2. 当前验证矩阵（功能与契约）

| 验证面 | 当前结果 | 平台 | 证据 |
|---|---|---|---|
| 自治策略 (`policy.test`) | 2026-12-24 当前工作树 **72 项**；auto 零提示、locked fail-closed、guarded 会话缓存与按 Agent 隔离、`approvalTimeoutMs` 透传/超时 fail-closed 不缓存、子 Agent 真实指针 deny、relative 坐标/图像预检、`aumid:`/`path:` 身份；`systemInput` auto/ask/deny 纯矩阵、组合审批、B1–B3 分类与升级策略；集成 deny/ask 零派发 | Windows（离线） | `node tests/policy.test.mjs`、[docs/AUTONOMY.md](docs/AUTONOMY.md) |
| 系统输入策略与严格失败 (`system-input.test`) | 2026-12-24 当前工作树 **23 项**：真实 pipeline/cuaDeliver/foreground；deny 零派发/保留快照/后台仍可用；auto 升级拒绝与 unverified 不误标 not_sent；ask 批准缓存/拒绝/子 Agent；严格前置失败 `SYSTEM_INPUT_ACTIVATION_FAILED`/not_sent/reobserve 保留快照与批准缓存；`config.plumbing` B18d–f 3 项 | Windows（离线） | `node tests/system-input.test.mjs`、[docs/AUTONOMY.md](docs/AUTONOMY.md)、[docs/ERRORS.md](docs/ERRORS.md) |
| 外部输入干扰（合成输入，仅评测） | 2026-12-24 3 轮 **63 PASS / 0 FAIL**（单轮 21 项）：inputGap 打断/observe 不计 idle/后台不受影响；B0–B3 desktop_busy 与光标/窗口/BlockInput 还原；foreground 恢复/严格失败；多实例快照隔离/stop 锁存/全局输入锁存；fixture 精确 HWND/PID 清理 | Windows 11 / 0.52.13 | `node evals/probe-external-input.mjs --rounds 3`、[EVIDENCE §78](docs/EVIDENCE.md) |
| 全局输入安全锁存/清理语义 | 离线 **action-bounds SL1–SL7**、**background J5b–J5d**、**native N10b/N19/N20**、**runtime-state RS12/RS12b/RS13**、**PTC F2f2/F2f3** 通过；真机待复验 | Windows（离线） | `docs/TESTING.md` §3.1、[EVIDENCE §63](docs/EVIDENCE.md) |
| PTC 兼容面（0.7.0） | 离线 PTC 185→203 项；`selectText` 真机 **8/8**；`paste` 真机 live **8/8**；`inputGap` 真机 live **8/8**；`hold_ms` 被 0.52.13 schema 拒绝并 fail-closed（`CAPABILITY_OPTION_UNAVAILABLE`）；`probe-uia-text` 8/8 PASS | Windows 11 / cua-driver 0.52.13 | [EVIDENCE §42](docs/EVIDENCE.md)、[EVIDENCE §47](docs/EVIDENCE.md)、[EVIDENCE §53](docs/EVIDENCE.md)、[docs/PTC.md](docs/PTC.md) |
| PTC selectText 策略/密码硬化、systemInput/normalized/moveBy/键名（当前工作树） | 离线 PTC **232 项**（含 C20b 快照直通；F2f2/F2f3 guided 超时与输入锁存、F2d–F2i selectText 策略/密码；F2j–F2o systemInput deny/ask 与 capabilities；F3a–F3m normalized 别名/互斥/越界、moveBy 诊断、键名规范化与 facade 透传；内层 INPUT_CLEANUP_SUSPECT 映射）；`selectText` 按 `computer_key` 重授权且密码元素返回 `password_protected`；helper `uia-text.ps1` 跳过 `IsPassword`；`tests/ptc.test.mjs` 全过 | Windows（离线） | `node tests/ptc.test.mjs`、[EVIDENCE §60](docs/EVIDENCE.md)、[EVIDENCE §63](docs/EVIDENCE.md) |
| 动态展开面 `surfaceMode=expand`（实验性、opt-in） | 离线 `dynamic-surface.test` **71 项**；2026-12-16 dsh 0.3.0-rc.3 host 探针 restart **12/12**、fork **10/10**、ptc **8/8**、rc3 **13/13**（前序 rc.2 见 §51）；**2026-12-27 dsh 0.4.0-rc.1 复跑 restart 12/12、fork 10/10、ptc 8/8、rc3 13/13、task 6/6（§1.13）**；2026-12-24 dsh 0.4.0-alpha.1 同组通过（§1.9）；dsh 0.2.2-rc.5 真实宿主降级 **8/8**；真实模型 `opencode-go/deepseek-v4.1-flash` 3×3 缓存/成本实验 **9/9 pass**（dispatcher/hybrid/expand 中位 hit 94.91%/96.13%/97.34%；expand 无重复步数收益且 total token 更高；该路由无 `toolUpdate` 声明 → 保持 opt-in、默认 `dispatcher`）；DeepSeek 官方 `deepseek-flash` addition-only 主路由未测 | Windows 11 / dsh 0.4.0-rc.1 / 0.2.2-rc.5 | [EVIDENCE §81](docs/EVIDENCE.md)、[EVIDENCE §46](docs/EVIDENCE.md)、[EVIDENCE §47](docs/EVIDENCE.md)、[EVIDENCE §49](docs/EVIDENCE.md)、[EVIDENCE §51](docs/EVIDENCE.md)、[EVIDENCE §77](docs/EVIDENCE.md)、[docs/DYNAMIC-SURFACE.md](docs/DYNAMIC-SURFACE.md) §5 |
| dsh 兼容基线 | 兼容范围 `>=0.2.2-rc.1 <0.4.0-0 \|\| >=0.4.0-alpha.1 <0.5.0-0`；当前 0.4.0-rc.1 已实测基础链路（离线 42/1507、release-live 81/81、verify-runtime MCP+CLI 18/18、host restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13 / task 6/6；官方只读/后台冒烟 3/3 PASS、前台 3 例环境 FOREGROUND_DENIED；EVIDENCE §81）；alpha.1 基础验证与外部输入探针 3 轮 63 PASS/0 FAIL 见 EVIDENCE §77/§78；0.3.0-rc.3 全量门禁（含 oracle/perf）见 §1.3/§1.8 与 EVIDENCE §63/§75；rc.2/rc.5 历史验证见 §51/§1.9 与 EVIDENCE §76；0.2.2 路径保留（`{ when }` 门控） | Windows 11 / dsh 0.4.0-rc.1 | [EVIDENCE §81](docs/EVIDENCE.md)、[EVIDENCE §77](docs/EVIDENCE.md)、[EVIDENCE §76](docs/EVIDENCE.md)、[EVIDENCE §63](docs/EVIDENCE.md)、[docs/COMPATIBILITY.md](docs/COMPATIBILITY.md) |
| 驱动兼容层 | 0.23.2 与 0.53 fixtures 归一化一致；MCP 持久 transport 与 CLI 回退均通过；0.52.13 canary 形态（默认 markdown/显式 elements、session 归属、capture-only 截图上下文、结构化非零退出） | Windows 11 / cua-driver 0.52.13（0.53 仅 fixtures） | `tests/driver.*.mjs`、[EVIDENCE §56](docs/EVIDENCE.md)、[docs/DRIVER-SDK.md](docs/DRIVER-SDK.md) |
| 手势与组合键 | click element/坐标 Ctrl 到达；0.52.13 原生 modifier drag delivered；私有拖拽 3/3；from_zoom 命中；blocker 前台时 `key()` 自动前台目标并送达 Ctrl+V | Windows 11 | `probe-modifier` / `probe-private-drag` / `probe-from-zoom` / `probe-combo-foreground` |
| native freshness | 未复现“AX 已变而 PNG 不变” | Windows 11 | `probe-native-freshness.mjs` |
| 原生对话框/菜单/按钮兜底 | `nativeDialogs:auto` 标准 `#32770` 9/9、常见对话框 6/6；`nativeMenus:auto`（默认 off）离线 18 项 + SetMenu fixture 通过；`nativeButtonTrigger:auto`（默认 off）离线 12 项 + 自建探针 4/4 | Windows 11 / 0.52.13 | [docs/TESTING.md](docs/TESTING.md) §2.3/§3.1、[EVIDENCE](docs/EVIDENCE.md) |
| 实验性后台输入（默认 off） | 默认 `probe-background-input` 14 PASS / 1 BLOCKED；`--elevated` 14 PASS / 0 BLOCKED；B0/B1/B3、`cursor-clip`、`syntheticPointer:promote`、严格 B2（UAC 125ms）真机通过；离线 **72 项**（含清理字段/锁存映射） | Windows 11 / 0.52.13 | [docs/BACKGROUND-INPUT.md](docs/BACKGROUND-INPUT.md)、[docs/TESTING.md](docs/TESTING.md) §2.3 |
| 官方 CU 对比（alpha.1 2026-12-24；rc.1 冒烟 2026-12-27） | 插件 L1 **17/17**（51/51 轮）、官方 **15/17**（`background_click` WPF + `show_activate` 环境；`input_gap` 1 ENV）；L2 默认三任务插件 **9/9**、官方 **8/9+1 ENV**（form r1 超时，10 分钟复查 1/1）；综合任务见 §1.11；**rc.1 冒烟**：插件 coordinate_click/scroll/drag **3/3 PASS**，官方臂只读/后台 **3/3 PASS**、前台系统输入 3 例 `FOREGROUND_DENIED`（T3 Code 前台锁，环境） | Windows 11 / dsh 0.4.0-rc.1（对比数据 alpha.1）/ 0.52.13 / opencode-go | [EVIDENCE §81](docs/EVIDENCE.md)、[EVIDENCE §79](docs/EVIDENCE.md)、[CU-COMPARE](docs/CU-COMPARE.md) §0 |
| 发布与部署面 | npm `latest` 正式版 `0.9.0`（tag `v0.9.0`）；dev 预发布 **`0.10.0-dev.0`**（tag `v0.10.0-dev.0`、dist-tag `dev`，对应 dsh 0.4.0-alpha.1）；2026-12-27 只读 `--dump-config` 观察到用户 web profile 已安装 `0.10.0-dev.0`（engines 覆盖 rc.1，未跳过；本轮未修改用户 profile）；正式版仅在 dsh rc 版本发布（当前 dsh 已到 rc.1，正式版门禁待授权执行） | — | `npm view dsh-win-computer-use version dist-tags`、[PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md) §10 |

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

- `npm test` 退出码 0，且最后每套都打印“全部通过”；总数 **1565**（44 套；2026-12-30 当前工作树；新增 uia-patterns 13 项 + preemption-policy 13 项；2026-12-29 为 1537/42 套；含 fastMode contracts +5；2026-12-24 为 1507，systemInput/PTC/键名 +64，较 alpha 迁移 1443；历史 1440/1273/1240 保持历史口径；各套断言数见 [docs/TESTING.md](docs/TESTING.md) §3.1；EVIDENCE §78）。
- `npm run check` 退出码 0：语法 **129/129** JS（含 6 个 evals 发布聚合 JS、keyChord/systemInput、uiaPatterns、ptc/warm 与外部输入探针）+ 2 bash `-n` + `docs:check` 16 项 + tasks 校验 **907 项**（S1-S4 阶段、脚本、AC2、variant、coverage 引用）。
- `release-live` 输出 **85/85 通过**（runtime 18、features 17、safety 14、notepad 36；2026-12-29 工作树，EVIDENCE §117；历史 81/81 为旧 safety 13/notepad 33）；共享 fixture 按精确 HWND/PID/UIA 指纹清理并复核 forced/residual；notepad 残留标签按脚本报告人工关闭。
- `verify-runtime` 输出 `结果：18/18 通过`；默认 MCP 与 `CUA_DRIVER_TRANSPORT=cli` 都必须通过。
- `live-action` 输出 **33/33**（会打开临时记事本窗口；按精确 HWND 清理，不按进程名杀，残留需如实报告）。
- `probe-safety-runtime` 输出 **13/13**；`node evals/probe-external-input.mjs --rounds 3` 输出 **63 PASS / 0 FAIL**（3 轮 × 21 项合成外部输入干扰，仅评测用，不作为真实用户证据；EVIDENCE §78）。
- `verify-oracles` 全量 **40/41 PASS + t13 SKIP**，输出 `阶段汇总` 中 S4 为 **16/17 PASS + t13 SKIP**；SKIP 不是 PASS，dirty/ENV 不计入 pass。若桌面有用户 Notepad 运行，默认门禁会因 TabState 保护拒绝备份（exit 2）；不要关闭用户窗口，保存后重跑。`--isolation dirty` 的替代结果用于定位，不冒充默认/全量门禁通过（§1.1、EVIDENCE §59）。
- 对比/性能探针：2026-12-17 dsh 0.3.0-rc.3 复跑插件 L1 17/17（51/51 轮）、官方 15/17（WPF `background_click` 已知限制 + `show_activate` 环境）；L2 默认三任务两臂均 9/9、无 ENV/timeout，插件 wall/token/steps/calls 更低；复杂综合任务扩展（workflow/formflow/dualwin）两臂各 9/9 PASS，总 wall 1,410.6s→616.4s、总 token 4,333,116→1,786,522、steps 153→122、calls 144→113（EVIDENCE §67）；perf **72/72 PASS**、cleanupFailures=0。详见 [docs/CU-COMPARE.md](docs/CU-COMPARE.md) §2–§5 与 EVIDENCE §66/§67（历史 rc.2 轮次见 §53/§59）。
- 阶段成员：S1 10 / S2 5 / S3 26 / S4 17（成员合计 58，唯一 41）；`node tests/tasks.check.mjs` 必须通过。
- `npm pack --dry-run --json` 的文件数与 `tests/docs.facts.json` / [docs/store-evidence.md](docs/store-evidence.md) 一致（当前 **136 文件**）。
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
