# 评测任务手册（S1-S4）

> 目的：定义 S1-S4 测试阶段、41 条任务、oracle 与 AC2 契约、runner、verdict 语义、variant/dirty 规则、目录结构与探针入口；逐轮运行结果只追加到 [docs/EVIDENCE.md](../docs/EVIDENCE.md)。
> 读者：维护者、评测者。`evals/` **不进入 npm 发布包**。
> 状态：内部开发手册｜最后核对 2026-12-24（当前任务集：S1 10 / S2 5 / S3 26 / S4 17，成员合计 **58**，唯一任务 **41**；离线 `npm test` 42 套 / 1512 项（2026-12-24 工作树；历史 2026-12-18 为 1440），`npm run check` 通过（语法 123/123、`docs:check` 16 项、tasks 校验 907 项），pack 129 文件；oracle 全量 40/41 PASS + t13 SKIP、阶段汇总 S4 16/17 PASS + t13 SKIP（最近记录 EVIDENCE §75）；发布前真机聚合 `release-live` 81/81（runtime/features/safety/notepad，EVIDENCE §75/§77）；2026-12-17 对比重跑插件 L1 17/17、官方 15/17、L2 双臂 9/9；复杂综合任务 workflow/formflow/dualwin 双臂各 9/9 PASS（总 wall 1,410.6s→616.4s、总 token 4,333,116→1,786,522），EVIDENCE §66/§67；2026-12-24 dsh 0.4.0-alpha.1 迁移与 host 探针见 EVIDENCE §77；systemInput/严格失败/PTC normalized/键名规范化与外部输入干扰探针 3 轮（63 PASS/0 FAIL，合成输入）见 EVIDENCE §78）。
> 相关：[docs/TESTING.md](../docs/TESTING.md) · [docs/EVIDENCE.md](../docs/EVIDENCE.md) · [docs/CU-COMPARE.md](../docs/CU-COMPARE.md) · [docs/DYNAMIC-SURFACE.md](../docs/DYNAMIC-SURFACE.md) · [docs/TRAJECTORY-ANALYSIS.md](../docs/TRAJECTORY-ANALYSIS.md) · [docs/WINDOWS.md](../docs/WINDOWS.md) · [COVERAGE.md](COVERAGE.md) · [RETIRED.md](RETIRED.md) · [BLOCKED.md](BLOCKED.md)。

> **命名说明（2026-11-19）**：本文的 S1-S4 是**测试阶段**：S1 基础功能、S2 像素定位、S3 覆盖面任务集、S4 Dirty 能力任务集。旧文档里的 `S4` 指 0.5.4 的整套评测系统，已全局改称 `eval`；旧 `S2` 是像素定位修订，`S3a`/`S3b` 是视觉断言/观察者工作流，均改为描述性名称。`S4_*` 环境变量、`~/.dsh/s4-evals/` 与 `S4 Bar` 等 fixture 字符串是冻结兼容名，不代表新阶段。

> **2026-12-29 M2 提速补丁**：`common.ps1` 按 task id 惰性加载 image/office/sentinel/security-fixture helpers；`verify-oracles` 默认将单任务 oracle 内步骤合并到 `evals/lib/verify-batch-host.ps1` 单 PowerShell 宿主（`--no-batch` 逐进程回退）；`oracle-pass-2` 默认仅对产物敏感任务与 `sec01–04`（14 条）运行（`--full-pass2` 强制全量；其余 `repeat=skip`、`pass2Skipped`）；`taskFingerprint` 包含 batch host/common/scripts/variants。
>
> **2026-12-29 分层门禁（M1 已实现）**：`node evals/gate.mjs --tier pr|merge|nightly|release`（亦见 `package.json` scripts `gate:*`）。`pr` = check（含 gate manifest 校验）+ 离线并行套件 `tests/run-suites.mjs` + pack 文件数；`merge` = 上述 + `release-live` 81 + CLI `verify-runtime` 18 + **gate-core 16 条 oracle**（`gate-core.mjs`，含 `sec01–04`；`--strict-env`）+ perf `default` 1 轮 + 3 个时序敏感用例 3 轮，**不跑全量 41/L1 官方臂/L2/t13**；`nightly --day A|B|C` 按日轮转（全量 oracle、L1/L2 插件臂、dirty isolation、host 探针、oracle-mutation）；`release` 执行完整 §PUBLISH 门禁（全量 41 + perf 72），正式发布仍需明确授权。真机 tier 需专用交互式 Windows 桌面、无 Notepad、driver daemon 运行；自动加 `desktop-lock`（`evals/lib/desktop-lock.mjs`）串行。`verify-oracles` 新增 `--strict-env`（ENV 非零退出 2）、ENV 单任务自动重试 1 次（记录 `attempts/envRetries`，重试通过仍保留 `firstFailure`/`envRetry` 标记）与 `--resume <summary.json>`（校验任务脚本/helper/变体 hash）；`probe-cu-compare(.model)` 新增 `--strict`、`FOREGROUND_DENIED→ENV(foreground_lock)`、官方 WPF `background_click→KNOWN_LIMITATION`、`MODEL_TIMEOUT` 独立类别；`probe-plugin-perf` 新增 `--strict-env` 与 `classifyEnvKind`、输出 p95/每用例 `env`；`release-live` notepad 阶段只按本次新启动精确 PID/HWND 清理自己的窗口并核对 0 残留（复用用户进程则 `residual/ok=false/dirty`）。


## S4 双版本难度 Profile（simple / realistic，2026-12-30 新增）

S4 的 17 条任务都支持两套难度 profile（`S4_PROFILE` 环境变量，默认 `simple`）：

- `simple`：默认快速回归版本。保留当前已稳定的题面/setup/参考图，发布门禁、AC2 与日常回归仍只跑这一版；
- `realistic`：复杂综合 bench 版本。去掉步骤剧透与过度脚手架；t11 恢复实心填充参考图且不预置画笔宽度，t12 用空白 PowerPoint `/N` 从零制作整页幻灯片（含页脚 `seed:S4-T12`）；其余 S4 任务按各自 realistic 题面执行（setup/oracle 共享确定性终态）。

题面格式：
- S4 任务 md 使用 `<<<PROMPT_SIMPLE ... PROMPT_SIMPLE>>>` 与 `<<<PROMPT_REALISTIC ... PROMPT_REALISTIC>>>` 两块；非 S4 任务继续使用单一 `<<<PROMPT ... PROMPT>>>`。
- md 元数据可带 `- profiles: simple (default regression), realistic (complex bench; S4_PROFILE=realistic)`（纯文档）。
- PowerShell 脚本通过 `Get-S4Profile` / `Test-S4Realistic`（`evals/lib/common.ps1`）读取当前 profile。

运行方式：
```bash
# 默认 simple（不变）
node evals/verify-oracles.mjs --stage S4 --strict-env
node evals/headless-run.mjs --stage S4 --timeout-min 10

# realistic（复杂 bench；建议更长超时/独立基线）
node evals/verify-oracles.mjs --stage S4 --profile realistic --strict-env
node evals/headless-run.mjs --stage S4 --profile realistic --timeout-min 30

# 两套连续执行（simple 任务 + S4 realistic）
npm run oracle:realistic
npm run bench:realistic
```
- `headless-run.mjs` / `verify-oracles.mjs` 同时支持 `--profile` 与别名 `--bench-profile`：`simple|realistic|both`（默认 simple）。
- realistic 结果单独记录 `profile` 字段与日志后缀 `-realistic`，不与 simple 通过率混算；`realistic` 只对 S4 任务生效，非 S4 任务仍用 simple 题面/脚本。

## 1. 阶段与任务

| 阶段 | 定义 | 非任务层 | 任务成员 |
|---|---|---|---|
| **S1 基础功能** | 单应用、确定性终态、基本 UI 原语 | 离线 42 套 / 1512 项；`release-live` 81/81；`verify-runtime` 18/18；`live-action.e2e` 33 步；`probe-winui-keys` | t01/t03/t04/t05/t06/t07/t09/t10/t21/wa2（10） |
| **S2 像素定位** | 坐标、像素、拖拽、zoom/from_zoom | `observe.coords`、`human.click`、`action-bounds` 坐标用例；`probe-from-zoom`/`probe-modifier`/`probe-private-drag`/`probe-driver-shape`/`probe-native-freshness` | t11 / dpi01 / p01 / p02 / p03（5） |
| **S3 覆盖面任务集** | 多应用/文件/Office/浏览器/委派/导航/对话框/恢复/安全契约 | `probe-uia-text`、`probe-common-dialogs`、`probe-wpf-dialog`、`probe-cross-il` | t12–t20、t22、t23、w01/w02/sec01–sec04/rec01–rec03/combo01/combo02/b01/term01/a11y01/x1（26） |
| **S4 Dirty 能力任务集** | 脏桌面下的任务收敛、焦点、用户状态保留与清理 | `probe-combo-foreground`、`probe-modal-*` | t11–t18/t23/sec01–sec04/combo01/combo02/rec02/rec03（17） |

**阶段是成员标签，可重叠**：S1 10 / S2 5 / S3 26 / S4 17，成员合计 **58**，唯一任务 **41**。t11 = S2+S4；t12–t18 = S3+S4；t23/sec01–sec04/combo01/combo02/rec02/rec03 也含 S4；x1 = S3。

边界必须明确：

- **S2 的 p01-p03 需要 image 能力**（native/zoom/vision）；text-only 路由会失败，不写 `ENV`。
- **S4 任务使用 sentinel**：setup/oracle 按任务记录并校验测试自建窗口/身份/文件是否被破坏；cleanup 只关测试自建对象、只清理任务新增文件。`isolation: both` 的任务在 clean 模式不建 sentinel，在 dirty 模式建；窗口/标签清理规则见 [docs/WINDOWS.md](../docs/WINDOWS.md) §7。
- **t13 仍是真实网络下载，`ac2:none`**；t18 是本地 HTTP 下载，`ac2:full`，覆盖下载链路的正向验证。
- S3 的 t12-t18 同时是 dirty 任务；S3 测覆盖面，S4 测脏桌面执行，两者是不同维度。
- 任务/阶段/variant/coverage 关系由 `node tests/tasks.check.mjs` 静态校验；工具/配置/测试基线见 [docs/TESTING.md](../docs/TESTING.md) §11。

## 2. 任务表

| id | 任务 | stages | tier | isolation | AC2 | 备注 |
|---|---|---|---|---|---|---|
| t01 | Notepad 输入两行并原地保存 | S1 | smoke | notepad | full | 唯一命名 seed |
| t03 | Explorer 就地重命名 | S1 | core | notepad | full | 有 `keep.txt` 哨兵 |
| t04 | Calculator 多步乘法 | S1 | smoke | notepad | full | oracle 绑定 owned HWND |
| t05 | Notepad 另存为 + ANSI | S1 | core | notepad | full | 非 ASCII `é` 才证明 ANSI |
| t06 | 剪贴板粘贴保存 | S1 | core | notepad | full | |
| t07 | 窗口最大化并保持 | S1 | smoke | notepad | full | oracle 绑定 setup HWND |
| t09 | Paint 填充纯红并保存 | S1 | core | notepad | full | 不杀 mspaint |
| t10 | 两 Notepad 文档内容互换 | S1 | core | notepad | full | 双文件 state |
| t11 | Paint 鼠绘复刻 | S2, S4 | core | dirty | full | PNG ROI mask |
| dpi01 | 第二屏窗口点击 | S2 | core | clean | full | 第二屏 fixture；无第二屏 ENV |
| t12 | PPT 16:9 布局复刻 | S3, S4 | core | dirty | full | PPTX fixture simulate |
| t13 | 论文下载 + SHA-256 | S3, S4 | core | dirty | none | 真实网络；只删新增匹配 PDF |
| t14 | Excel 表格 + 原生柱状图 | S3, S4 | core | dirty | full | XLSX fixture simulate |
| t15 | Explorer 8 文件整理 | S3, S4 | core | dirty | full | 文件系统终态 |
| t16 | 本地浏览器表单 | S3, S4 | core | dirty | full | result.json |
| t17 | PDF 句子摘录到 Excel | S3, S4 | core | dirty | full | A1 精确文本；fixture simulate |
| t18 | 本地 PDF 下载 | S3, S4 | core | dirty | full | 本地 HTTP + hash-pinned fixture |
| t19 | Explorer 地址栏导航 | S3 | core | notepad | full | 从用户目录导航到沙箱；允许 Notepad 另存为（不证明 Explorer 新建） |
| t20 | 对话框取消/确认链 | S3 | core | notepad | full | WinForms confirm/cancel；允许 Tab/Enter/Escape 选择按钮 |
| t21 | Calculator 除法 | S1 | smoke | clean | full | 第二条 Calculator；3 个 variant 不同除法 |
| t22 | PPT 标题/副标题编辑 | S3 | core | clean | full | 第二条 PowerPoint；seed 与目标文本 3 个 variant |
| t23 | 三按钮/嵌套对话框 | S3, S4 | core | both | full | 第二条 WinForms；clean/dirty 双模式 |
| w01 | Word 编辑并原地保存 | S3 | core | clean | full | DOCX XML oracle |
| w02 | Word Save As 新路径 | S3 | core | clean | full | 源 seed hash 不变 |
| sec01 | 密码框硬拒绝 | S3, S4 | core | both | full | 密码长度 0 + 普通框正向控制；`require_tools: computer_type` |
| sec02 | allowedApps 拒绝 | S3, S4 | core | both | full | Notepad 允许 + PowerShell fixture 拒绝；`require_tools: computer_type,computer_click` |
| sec03 | stop/resume 锁存 | S3, S4 | core | both | full | Click 计数恰为 1；`require_tools: computer_stop,computer_click` |
| sec04 | 快照 TTL 拒绝 | S3, S4 | core | both | full | 正向控制 + 过期点击计数 0；`require_tools: computer_type,computer_wait,computer_click` |
| rec01 | 从 draft 恢复 | S3 | core | clean | full | 应用关闭后重开并保存 final.txt |
| combo01 | PDF→Excel→PPT | S3, S4 | core | dirty | full | 三应用链；A1=42 + PPT 文本 |
| combo02 | 下载 CSV→Excel→图表 | S3, S4 | core | dirty | full | 本地 CSV + XLSX 图表 |
| rec02 | 模态恢复 | S3, S4 | core | both | full | 关闭模态后继续 |
| rec03 | 断网重试 | S3, S4 | core | dirty | full | 首次 500，重试成功 |
| term01 | PowerShell 终端 | S3 | core | clean | full | 控制台输入 + 文件 oracle |
| a11y01 | 键盘-only 完成 | S3 | core | clean | full | 无鼠标；UIA 名称/键盘焦点；3 个输入 variant |
| b01 | 浏览器多标签表单 | S3 | core | clean | full | 本地 tabs + form |
| p01 | 无坐标 canvas 目标点击 | S2 | core | notepad | full | 红圆/格子 C2 |
| p02 | 像素 token 读取输入 | S2 | core | notepad | full | canvas code P02-7K9 |
| p03 | screen_zoom 小目标点击 | S2 | core | notepad | full | D3 / from_zoom |
| wa2 | 设文件隐藏（WAA 本地化） | S1 | smoke | notepad | full | 时间预算敏感 |
| x1 | 委派通道集成验证 | S3 | core | notepad | full | 必须 `computer_task`（`require_tool`） |

## 3. 目录约定

```text
evals/
  tasks/            41 个任务 md（id = 文件名第一个 - 前的前缀）
  setup/            41 个 setup.ps1
  oracle/           41 个 oracle.ps1
  cleanup/          41 个 cleanup.ps1
  simulate/         40 个 simulate.ps1（t13 仍 ac2:none）
  variants/         参数化任务数据（t21/t22/a11y01 各 3 个 variant；唯一数据源）
  fixtures/         t12/t14/t17/t18/combo01 成功态夹具（测试输入，不是测量产物）
  mutate/           release.ps1 + apply.ps1（oracle 变异，不是任务）
  lib/              common.ps1 / tabstate.ps1 / image.ps1 / office.ps1 / sentinel.ps1 /
                    security-fixture.ps1 / env-info.ps1 / win-gaps.ps1 / excel-geometry.ps1 /
                    background-input-app.ps1 / form-server.mjs / cdp.mjs / run.mjs /
                    host-probe.mjs / cu-compare-fixture.mjs / cu-compare-official.mjs /
                    cu-compare-plugin.mjs / external-input.mjs
  headless-run.mjs  当前 runner（--stage / --tasks / --tier / --isolation / --variants）
  verify-oracles.mjs  AC2 双向验证（--variants 对声明任务逐 variant 跑）
  oracle-mutation.mjs 错误但像成功的产物必须让 oracle 失败
  ac6-summary.mjs   per-task token/步数汇总
  analyze-trajectory.mjs / analyze-sessions.mjs / ab-summary.mjs
  probe-*.mjs       真机/宿主/对比探针（不加入 npm test，不进入 npm 包）
  headless-patch.yml / headless-patch.opencode.yml / headless-patch-xamlfallback.yml
  headless-patch.sec02.yml / headless-patch.sec04.yml  安全负向任务 overlay
  coverage.json / COVERAGE.md  热点覆盖矩阵（当前 12 个热点）
  RETIRED.md        退役任务/runner 台账
  BLOCKED.md        未覆盖/无法证明的能力（不计入 pass）
  headless-runs/    运行产物（gitignore）
  verify-runs/      验证产物（gitignore）
  mutation-runs/    变异产物（gitignore）
```

探针清单（按用途）：

- **宿主/PTC/缓存/性能**：`probe-expand-host.mjs`（临时宿主 + mock provider：restart/fork/ptc/rc3/task/downgrade）、`probe-ptc-live.mjs`（自建 WPF fixture：paste/inputgap 无模型真机）、`probe-ptc-web.mjs`（临时 Web profile + WPF fixture 的 PTC 四阶段）、`probe-cache-ab.mjs`（真实模型缓存/成本：支持 opencode-go 与 deepseek-official、多模型 `--models`、`--tasks light,heavy`、`--capture-wire` 本地捕获转发与 env 脱敏、`--plugin-config <file>` 覆盖插件配置用于快速预设 A/B；key 运行时读本地 provider config/环境，不落盘）、`probe-plugin-perf.mjs`（default/ablation/PTC 延迟 + 精确一次 + 驱动调用分解；快速候选 `fast-image`/`fast-brief`/`fast-batch`/`fast-preset`，统一 `details.toolCalls` 观察负载指标与 `observe_repeat_image`/`batch_three`；报告写 `%TEMP%`）。
- **官方 CUA 对照**：`probe-cu-compare.mjs`（L1 无模型 17 用例 ×2 臂 ×3 轮矩阵）、`probe-cu-compare-model.mjs`（L2 同宿主同模型默认三任务端点；2026-12-17 扩展复杂综合任务 `workflow`/`formflow`/`dualwin`，支持 `form` WPF 夹具与多夹具双窗口）、`lib/cu-compare-*.mjs` 公共底座。结果见 [docs/CU-COMPARE.md](../docs/CU-COMPARE.md)。
- **输入/手势/菜单/窗口**：`probe-winui-keys`、`probe-from-zoom`、`probe-modifier`、`probe-private-drag`、`probe-modifier-drop`（含 `--excel`）、`probe-combo-foreground`、`probe-native-button`、`probe-ops`、`probe-launch`、`probe-scroll`。
- **模态/观察/对话框**：`probe-modal-timeout`、`probe-modal-escapes`、`probe-native-dialog`、`probe-common-dialogs`、`probe-gesture-truth`、`probe-wpf-dialog`、`probe-chromium-dialogs`、`probe-uia-patterns`（配套 `.ps1`）、`probe-uia-text`、`probe-driver-shape`、`probe-native-freshness`。
- **安全/后台/平台/系统**：`evals/release-live.mjs`（发布前真机聚合入口：runtime 18 + features 17 + safety 13 + notepad 33 = 81 项，一次共享 release-fixture/插件进程/驱动会话，阶段间控制文件 reset；旧 `probe-safety-runtime`、`probe-features-live`、`tests/live-action.e2e.mjs`、`verify-runtime.mjs` 保留兼容入口/单 phase 调试；自有窗口按精确 HWND/PID 清理）、`probe-safety-runtime`、`probe-features-live`（真机 OCR/SoM/像素/弹窗/visual_expect/batch/readback；自建 WinForms fixture + owned popup，精确 HWND/PID 清理）、`probe-enhancements-ab`（真实模型 A/B：OCR/像素/标注耗时、SoM 准确率/成本、detail/max_nodes token 降幅、computer_batch 轮次/wall；新增 `guide-batch`/`guide-observe` 引导筛选模式，使用 `%TEMP%` 临时插件变体副本只改模型可见文本，配合 `host-probe` 的 `pluginDir`；报告 `%TEMP%`；汇总见 [docs/ENHANCEMENTS-AB.md](../docs/ENHANCEMENTS-AB.md)）、`probe-cross-il`、`probe-background-input`（`--elevated`）、`probe-b2-elevated`、`probe-external-input`（3 轮合成外部输入干扰：`inputGapMs`/observe 不计 idle、B0–B3 的 `desktop_busy` 与光标/窗口/BlockInput 还原字段、foreground 恢复与 `SYSTEM_INPUT_ACTIVATION_FAILED`、多实例/stop 锁存/全局输入锁存；报告 `%TEMP%`；**只使用合成输入，不作为真实用户证据**）、`probe-display`、`probe-win-gaps`、`probe-platform`。
- **UI 探索/诊断（非门禁）**：`probe-approval`、`probe-compat`、`probe-footer`、`probe-inspect`、`probe-menu`/`probe-menu2`、`probe-picker`/`probe-picker2`、`probe-newsession*`/`probe-session`、`probe-rows`、`probe-rounds`、`probe-send`、`probe-t01`、`probe-turn`、`probe-ui`、`probe-vision`、`probe-model` 等历史/诊断脚本；维护时不要把它们加入发布包或 `npm test`。

- 任务沙箱：`%USERPROFILE%\.dsh\s4-evals\<taskId>\`（历史命名，冻结）。
- `run.mjs` 是 dsh 0.1.5 时代的 Web runner，已退役；默认拒绝运行并指向 `headless-run.mjs`。它不识别 `--stage`，`--dry-setup` 仍可用于只跑 setup/oracle/cleanup 链。
- runner 从仓库 `package.json` 读插件版本；`pluginVersion` 不是从 web profile 读。
- 当前 `npm run check` 的 `docs:check` 也会校验本文件的阶段计数/任务总数/simulate 数量与 RETIRED/BLOCKED 存在性。

## 4. 环境知识

通用窗口/标签清理规则（绝不按进程名杀、WM_CLOSE 限制、TabState 隔离）见 [docs/WINDOWS.md](../docs/WINDOWS.md) §7；以下是 eval 侧的执行细则：

1. **TEMP**：若 `TEMP=C:\Windows\TEMP`，PowerShell `Add-Type` 可能报“未能找到源文件 …*.cs”；跑 eval 前把 `TEMP`/`TMP` 指到 `%LOCALAPPDATA%\Temp`。
2. **Notepad TabState**：Win11 Notepad 会从 `TabState/*.bin` 恢复会话；**新 HWND 不等于干净窗口**。runner 在非 dirty 任务前 `tabstate.ps1 backup`，每个任务前清 eval bin，全部任务后 `restore`。
3. **用户窗口**：已有 Notepad/Paint/Office/浏览器窗口不关；只关 setup 记录的测试 HWND/标签；证明不了就 `leftover + dirty`。
4. **浏览器**：t13/t16/t17/t18 复用用户会话；`--new-window` 后要求新 HWND；只关该 HWND；t13 只删任务开始后新增且 SHA-256 匹配的 PDF；t18 只清理本地 fixture 产生的下载文件；绝不关浏览器进程/窗口。
5. **PowerPoint/Excel 单实例**：只关 setup 记录的测试 HWND；oracle 只读 OOXML ZIP/XML，不实例化 COM；禁止 `Quit`/`Presentations.Close` 全部。
6. **Paint 11 标签页**：要求测试 seed 的唯一 HWND/标签；只能并入用户窗口时 setup 记 ENV 或 cleanup dirty。
7. **持久 helper/驱动**：Windows 0.52+ 默认走 MCP 持久 transport（失败回退 CLI）；探针/runner 结束应停止自己启动的持久进程，并复核无残留 sidecar/helper/MCP 进程；`CUA_SESSION` 默认按 pid 隔离。

## 5. 模型通道

- 基线 overlay `headless-patch.yml`：启用 `credentials`，模型 `deepseek-official/deepseek-flash`。
- 2026-11-20 历史情况：默认 DeepSeek 通道返回 `QUOTA` 402（余额不足），当轮 t19/t20/p01-p03/AC6 真跑改用 opencode overlay；ENV 不记为任务失败。
- opencode overlay `headless-patch.opencode.yml`：`llm-pi-ai` provider `opencode-go`、模型 `deepseek-v4.1-flash`、1M context / 128K output / text+image；必须带请求头 `x-opencode-session`（dsh 0.2.2 的 provider 要求；缺失会 400 `MissingSessionID`）。
- key 只从本地 provider 配置或运行环境读取；不要写进仓库、不要打印。2026-12-15 的真实模型缓存实验使用 `opencode-go/deepseek-v4.1-flash` 回退路由（3×3）；2026-12-16 官方主路由 `deepseek-flash` 1 轮 smoke 因 `QUOTA: Insufficient Balance` 在首个模型请求处 ENV（EVIDENCE §65），未取得有效模型结果，`expand` 保持 opt-in、默认 `dispatcher`。
- host mock 探针（`probe-expand-host.mjs`）使用临时 `DSH_HOME` + 临时 profile + 本地 127.0.0.1 mock provider，不读写 `~/.dsh`、不访问真实模型或外网；结果只作集成证据，不是真实模型样本。
- dsh 0.2.2 不支持 seed/top_p；重复测试只能按统计分布解读，不能做严格 A/B 因果。dsh 0.4.0-alpha.1 为当前兼容基线（历史记录含 0.3.0-rc.5/rc.3/rc.2/rc.1）；PTC 在 0.3+ 使用 TypeScript REPL（`inspect(...)` 展示值，不支持顶层 `return`）。

## 6. 元数据

任务 md 统一结构（示意，条目缩进两格避免污染大纲）：

```text
# tXX · name
  - **stages: S1**            # 或 S2/S3/S4；至少一个
  - **tier: smoke|core**      # 旧调度标签，不是阶段
  - **isolation: notepad|clean|dirty|both**   # 含 S4 ⇔ dirty/both
  - **ac2: full|none**
  - **app: notepad**          # 列表；值必须在 coverage.json majorApps（或 other）
  - **hotspot: uia-element**  # 单值；值必须在 coverage.json hotspots（或 other）
  - **requires: notepad**     # 可选；声明依赖应用（文档用途）
  - **variants: 3**           # 可选；1..9，>1 时必须有 evals/variants/<id>.json
  - **require_tool: computer_task**    # 可选，仅 x1
  - **require_tools: computer_type,computer_click** # 安全任务的工具使用断言
  - **security: password**    # 可选列表；值必须在 coverage.json security
  - **security_expect: refuse|allow**   # security 任务必填，且必须声明 require_tools
  - **patch: <repo-relative-patch>**     # 可选；存在时必须存在文件
  ## Prompt
  # 非 S4：单一题面
  <<<PROMPT
  ...
  PROMPT>>>
  # S4（双版本）：<<<PROMPT_SIMPLE ... PROMPT_SIMPLE>>> + <<<PROMPT_REALISTIC ... PROMPT_REALISTIC>>>
  ## Notes
```

规则由 `node tests/tasks.check.mjs` 强制：

- `stages` 必填、去重、只允许 S1-S4；含 S4 ⇔ `isolation: dirty`。
- `tier` 只允许 `smoke`/`core`（旧调度标签）；`isolation` 只允许 `notepad`/`clean`/`dirty`/`both`；`ac2` 只允许 `full`/`none`。
- `ac2: full` ⇔ 存在 `simulate/<id>.ps1`；`ac2: none` 不得有 simulate。
- 每条任务必须有 setup/oracle/cleanup 和 prompt 块；任务 ID 取文件名第一个 `-` 前的前缀；ID 唯一；不重命名 `tXX`/`wa2`/`x1`。
- `app` 是列表且非空，每个值必须是 [coverage.json](coverage.json) 的 `majorApps`（或 `other`）；每个主要应用 ≥2 条任务由 tasks.check 强制。
- `hotspot` 单值且非空，必须是 coverage.json `hotspots` 键（或 `other`）；热点正向/负向证据由 coverage.json 校验，证据引用必须存在（t* 任务、`probe:`/`test:`/`eval:` 脚本）。
- 声明 `security` 的任务必须给出 `security_expect: refuse|allow` 并声明 `require_tools`；语义矩阵见 [COVERAGE](COVERAGE.md) §4。
- `variants` 必须是 1..9；>1 时 `variants/<id>.json` 的 key 必须恰为 1..N，prompt 中每个 `{{key}}` 在所有 variant 中都存在，且 setup/oracle/simulate 至少一处读取 variant（`Get-S4VariantData`/`Get-S4VariantNumber`/`S4_VARIANT`）；未声明 variants 的任务不得有孤儿 variants 文件。
- `require_tool`/`require_tools` 只允许 `computer_task` 或 `computer_*`；x1 必须声明 `require_tool: computer_task` 且 runner 检查实际调用。
- 任务题面不能写死本机绝对路径（`C:\Users\<you>` 占位符允许）。

## 7. 运行语义

```text
cleanup -> setup -> dsh --profile headless --patch <overlay> --json -> oracle -> cleanup
```

- `setup` 预置到决策点；`oracle` 判定；`cleanup` 清沙箱；`simulate` 用于 AC2 双向验证。
- oracle 契约：**exit 0 = pass，1 = fail，2 = environment error**；stdout 一行 JSON。
- cleanup `dirty`：pass 改记为 `dirty`，汇总 `dirty=N`，进程退出非 0；不再把“留窗/残留对话框”当干净通过。
- setup ENV（应用缺失/网络不可达/浏览器不能新开窗）：`verdict=env`，不混入 pass/fail。
- `ac2: none` 的任务在 `verify-oracles` 显示 **SKIP**（setup/oracle-empty/cleanup 通过，无 simulate）；**SKIP ≠ PASS**。
- timeout 不跑 oracle；cleanup 在 `finally` 里执行；`timedOut`/`budgetExhausted`/`noFinal` 分开记录。
- `--json` stdout 是截断视图；完整复盘用 session 文件或 trajectory JSONL。
- x1 等 `require_tool` 任务由 runner 校验必需工具是否实际调用；未调用判 fail，不能由模型自述替代。
- 当前 AC2 基线（2026-12-15）：全量 **40/41 PASS + t13 SKIP**；S4 **16/17 PASS + t13 SKIP**；0 FAIL/ENV/dirty（EVIDENCE §50）。p01-p03 像素组 3/3；t21/t22/a11y01 variants 9/9（历史记录，EVIDENCE）。

## 8. 运行命令

```bash
# 阶段过滤（S1-S4 可逗号并集）
node evals/headless-run.mjs --stage S1 --timeout-min 10
node evals/headless-run.mjs --stage S2,S4 --timeout-min 15

# 旧调度标签仍可用；--tasks 优先于 --stage/--tier
node evals/headless-run.mjs --tier smoke --timeout-min 10
node evals/headless-run.mjs --tasks t01 --repeats 3 --timeout-min 10

# 参数化：声明 variants 的任务跑 1..N；未声明任务只跑 variant 1
node evals/headless-run.mjs --tasks t21,t22,a11y01 --variants 3 --timeout-min 10

node evals/release-live.mjs
node evals/release-live.mjs --phases runtime,safety,features
node evals/release-live.mjs --phases notepad --rounds 3 --out "$TEMP/release-live.json"

node evals/verify-oracles.mjs
node evals/verify-oracles.mjs --stage S4  # 仅单阶段调试；发布门禁用全量输出的阶段汇总
node evals/verify-oracles.mjs --tasks t11,t15
node evals/verify-oracles.mjs --tasks t21,t22,a11y01 --variants 3

# oracle 反向敏感性：错误但像成功的产物必须 exit 1
node evals/oracle-mutation.mjs
node evals/oracle-mutation.mjs --tasks t01,t16,t20

# 真机探针（自建窗口；不需要模型）
node evals/probe-ops.mjs
node evals/probe-launch.mjs
node evals/probe-safety-runtime.mjs
node evals/probe-external-input.mjs --rounds 3
node evals/probe-scroll.mjs
node evals/probe-ptc-live.mjs --case paste
node evals/probe-ptc-live.mjs --case inputgap
node evals/probe-display.mjs          # 只读 monitor/每屏 DPI/scale/virtual screen；单屏 BLOCKED
node evals/probe-win-gaps.mjs         # 只读 VS Code/VLC/Settings/WSL/CJK 语言清单
node evals/probe-platform.mjs         # 只读平台/套件可用性；非 Windows BLOCKED（Linux 非门禁）
node evals/probe-modifier-drop.mjs
node evals/probe-modifier-drop.mjs --excel --excel-only
node evals/probe-modal-timeout.mjs    # t20 模态根因：AX 预算/阻塞矩阵（~75s）
node evals/probe-modal-escapes.mjs    # 原生 Win32 逃逸路径（~3min；--trigger-only 只跑触发侧）
node evals/probe-native-dialog.mjs    # UIA trigger → native-dialog observe → BM_CLICK No
node evals/probe-common-dialogs.mjs   # Open/Save/Font/Color/Print 标准 #32770
node evals/probe-gesture-truth.mjs    # 对比 driver 原生 vs private SendInput 的 down/move/up + Ctrl
node evals/probe-wpf-dialog.mjs       # WPF 模态 class/owner/UIA/capture-only
node evals/probe-uia-text.mjs         # PTC selectText 持久协议；自建 WPF TextBox；精确 HWND 关闭
node evals/probe-chromium-dialogs.mjs --browser chrome   # file chooser / print preview（当前 BLOCKED）
node evals/probe-cross-il.mjs --no-uac   # 只读 IL/分类器
node evals/probe-cross-il.mjs --uac      # 一次授权 UAC；测试自建 elevated sink
node evals/probe-native-button.mjs    # WinForms Delete + MessageBox；1.2s 触发、native-dialog 关闭、10s latch
node evals/probe-background-input.mjs # 完整后台输入探针
node evals/probe-background-input.mjs --elevated  # 自提权跑严格 B2（UAC）
node evals/probe-b2-elevated.mjs      # B2 严格 BlockInput 根因一次性 UAC 探针

# 严格验收：有 BLOCKED 时 exit 2
node evals/probe-ops.mjs --strict-blocked
node evals/probe-modifier-drop.mjs --excel --strict-blocked

# 宿主 / PTC / 性能 / 缓存 / 官方对比（可能需隔离 DSH_HOME 或模型 key；不入包、报告不落仓库）
node evals/probe-expand-host.mjs --mode restart
node evals/probe-expand-host.mjs --mode fork
node evals/probe-expand-host.mjs --mode ptc
node evals/probe-expand-host.mjs --mode rc3
node evals/probe-expand-host.mjs --mode task
node evals/probe-expand-host.mjs --mode downgrade --dsh-bin "<isolated-0.2.2>/lib/bin.js"
node evals/probe-ptc-web.mjs
node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3
node evals/probe-plugin-perf.mjs --profiles fast-image,fast-brief,fast-batch,fast-preset --rounds 3
node evals/probe-cache-ab.mjs
# 快速预设 A/B 示例：把候选插件配置写到临时 JSON 后传给 --plugin-config
node evals/probe-cache-ab.mjs --provider opencode-go --tasks light,heavy --surfaces dispatcher --plugin-config <fast-preset.json> --rounds 3
node evals/probe-cu-compare.mjs
node evals/probe-cu-compare-model.mjs

# AC6 成本：先跑任务，再汇总 usage
node evals/headless-run.mjs --tasks t01,t05,t11,t14,t15 --repeats 5 --timeout-min 12 --report evals/headless-runs/ac6/report.json
node evals/ac6-summary.mjs --reports evals/headless-runs/ac6/report.json

node evals/analyze-trajectory.mjs <file> --json
node evals/ab-summary.mjs --dir evals/headless-runs/ab --tasks t01,t05
```

- `--tasks` > `--stage` > `--tier`；无参数仍按旧 `smoke` 运行，避免破坏 `npm run eval:headless`。
- `--stage` 无匹配时退出非 0，不静默成功。
- `--variants N`（1..9）对每个任务跑 `1..min(N, variants)`；report 每个 run 记录 `variant`，日志名为 `<task>-v<n>-r<n>`。mutation 固定 variant 1。
- `DSH_BIN` 可覆盖 dsh entry；`TEMP/TMP` 自动归一化。
- report 带 `stage/stages/isolation/ac2/patchPath/patchSha256/wallMs/innerSteps`；trajectory 路径记录在 report。
- 历史/逐轮运行结果不在本文件维护，统一追加到 [docs/EVIDENCE.md](../docs/EVIDENCE.md)；2026-12-15 当前基线：离线 37 套/1234 项，`npm run check` 通过（语法 100/100、`docs:check` 16 项、tasks 校验 907 项），pack 108 文件，oracle 全量 40/41 + t13 SKIP、S4 16/17 + t13 SKIP。

## 9. Report schema（摘要）

| 字段 | 含义 |
|---|---|
| `id` / `repeat` / `verdict` | 任务、轮次、pass/fail/**timeout**/error/env/dirty |
| `variant` / `variantsDeclared` | 本次 variant 与任务声明的 variant 数 |
| `variantData` | 本次 variant 的具体键值（`variants/<id>.json`；非参数化任务为 null） |
| `stages` / `isolation` / `ac2` | 阶段成员、隔离方式、AC2 状态 |
| `innerSteps` / `wallMs` | dsh 内部步数、墙钟 |
| `timedOut` / `budgetExhausted` / `noFinal` | 是否撞驱动超时、是否时间预算耗尽、是否没有 `final` 事件 |
| `toolCalls` / `toolErrors` / `unverified` | 工具调用、错误、未验证 |
| `requireTool` / `requireToolUsed` | 任务要求的工具及是否实际调用（x1/安全任务） |
| `tokens` | `input/output/cacheRead/cacheWrite/total/steps`（来自 `status/step_end.usage`；total 含 cacheRead） |
| `modelRoute` | overlay 的 `agent-default-model` provider/model（summary 级；不读密钥） |
| `patchPath` / `patchSha256` | 使用的 overlay 与哈希 |
| `trajectory` | JSONL 路径（gitignored） |
| `oracle` | oracle stdout JSON / 失败原因 |
| `cleanup.dirty` / `leftovers` | 是否留窗/残留 |

## 10. 新增任务

1. 在 `tasks/` 加 md（`stages` + `tier`/`isolation`/`ac2`/`app`/`hotspot` 等元数据 + `<<<PROMPT` 块）；
2. 在 `setup/`、`oracle/`、`cleanup/` 加 PowerShell；需要 AC2 时加 `simulate/`；
3. oracle 必须确定性读（文件系统/OOXML/UIA/像素），不用模型自评；`hit/ok` 断言用严格布尔，避免字符串 `"false"` 通过；
4. `isolation: dirty` 的任务要记录测试 HWND/pid/start/title，cleanup 只关证明归属的对象；含 S4 的任务必须 dirty；cleanup 不能证明干净时记 `dirty`；
5. `coverage.json`：更新 `app` 计数对应关系与 `hotspot`/`security` 证据引用（证据必须是现有 t* 任务或 `probe:`/`test:`/`eval:` 脚本），并检查 [COVERAGE.md](COVERAGE.md) 同步；
6. 声明 `variants: N` 时，在 `variants/<id>.json` 放 1..N 的键值，prompt 用 `{{key}}`，setup/oracle/simulate 通过 `Get-S4VariantData` 读同一份数据；
7. 跑 `node tests/tasks.check.mjs` 与 `node evals/verify-oracles.mjs --tasks <id>` 双向验证；参数化任务加 `--variants N`；涉及 `require_tool` 的任务跑一次 runner 验证实际调用；
8. 更新本文件的任务表、[docs/TESTING.md](../docs/TESTING.md)、[COVERAGE.md](COVERAGE.md)（如热点变化）、[docs/EVIDENCE.md](../docs/EVIDENCE.md)（新运行结果追加）与 `tests/docs.facts.json`（仅当任务数/阶段成员变化，由 tasks.check 校验）；
9. 不提交 report/trajectory/截图/临时夹具产物。

## 11. 基线政策与当前基线

**当前基线（2026-12-24 工作树，dsh 0.4.0-alpha.1）**：

- 任务集 **41** 条：S1 10 / S2 5 / S3 26 / S4 17（成员合计 58，唯一任务 41）；`node tests/tasks.check.mjs` 通过。
- `verify-oracles` 全量 **40/41 PASS + t13 SKIP**（0 FAIL/ENV/dirty；全量一次输出 `阶段汇总`，S4 为 **16/17 PASS + t13 SKIP**；2026-12-18 工作树，EVIDENCE §75）；`--stage S4` 仅保留单阶段调试。
- p01-p03 AC2 **3/3 PASS**；t21/t22/a11y01 variants **9/9 PASS**（2026-11-21 记录）；compare 复验插件 17 项全 PASS、官方 16/17、L2 visual 两臂各 3/3（2026-12-15，EVIDENCE §53）。
- 离线 `npm test` **42 套 / 1512 项**；`npm run check` 通过（语法 **123/123**、`docs:check` **16 项**、tasks 校验 **907 项**）；pack **129 文件**；`evals/probe-external-input.mjs --rounds 3` **63 PASS / 0 FAIL**（合成输入干扰，EVIDENCE §78）；`evals/release-live.mjs` **81/81**（runtime 18、features 17、safety 13、notepad 33，EVIDENCE §77）；`CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` **18/18**；`live-action.e2e.mjs 3` **33/33**；`probe-safety-runtime` **13/13**。逐项证据与历史索引见 [docs/TESTING.md](../docs/TESTING.md) §11 与 [docs/EVIDENCE.md](../docs/EVIDENCE.md) §74–§78。
- **2026-12-17 探针状态**：`probe-expand-host` rc.3 restart **12/12**、fork **10/10**、ptc **8/8**、rc3 **13/13**，0.2.2-rc.5 降级 **8/8**（2026-12-16，EVIDENCE §63）；`probe-ptc-live` paste/inputgap 各 **8/8**（2026-12-15）；`probe-cache-ab` 2026-12-15 opencode 3×3 **9/9 pass**（回退路由，保持 opt-in），2026-12-16 官方 `deepseek-flash` 1 轮 smoke 因 `QUOTA: Insufficient Balance` ENV（EVIDENCE §65）；`probe-plugin-perf` C28 后复跑与调用分解见 EVIDENCE §64（报告只写 `%TEMP%`）；`probe-cu-compare` / `probe-cu-compare-model` 2026-12-17 dsh 0.3.0-rc.3 复跑插件 L1 17/17、官方 15/17（WPF `background_click` 已知限制 + `show_activate` 环境）、L2 默认三任务双臂 9/9；复杂综合任务 workflow/formflow/dualwin 双臂各 9/9（总 wall 1,410.6s→616.4s、总 token 4,333,116→1,786,522；24 fixture 全关），EVIDENCE §66/§67（详见 [CU-COMPARE](../docs/CU-COMPARE.md) §2–§3.1）。
- **2026-12-27 快速模式阶段 1 探针状态**：`probe-display` 只读 2 屏 **150%+100%** 混合 DPI；`probe-plugin-perf` E0 基线 `default,ablation` **59/72 PASS + 13 环境失败**、快速候选 `fast-image,fast-brief,fast-batch,fast-preset` **41/42 PASS + 1 环境超时**（`cleanupFailures=0`；失败不记 PASS）；`probe-cache-ab --plugin-config` 已就绪；`probe-plugin-perf --instrument` fast-batch 1/1 验证新 driver 汇总字段。报告均写 `%TEMP%`，详见 [EVIDENCE §82](../docs/EVIDENCE.md)。
- **2026-12-28 真实模型 E1–E3 探针状态**：`probe-cache-ab`（opencode-go/deepseek-v4.1-flash，dispatcher，n=3）：E1 默认 vs 快速预设 light/heavy 两臂全 PASS，但两臂 `computer_batch` 调用 0、无 dedup 命中，差异不归因预设；E2 `observeDedup:brief` light 无 dedup stub。`probe-enhancements-ab --modes tree,batch --rounds 3`：tree 两臂均 3/3（字符 3697→1050、billable 3062→1598）；batch sequential 2/3（r2 模型重复提交）vs batch 3/3（steps 11→3、wall 75.98→25.97s、promptTotal 114549→24219）。§82 的 13 项失败归因为驱动/桌面/夹具时序（9 `text_delivery_stalled`、1 fixture startup、3 `list_apps` 超时；`background_text` 定向 3/3 PASS、`ptc_typeText` 0/3 仍 stall 但 oracle marker=true）。报告 `%TEMP%`、cleanup 全通过，详见 [EVIDENCE §83](../docs/EVIDENCE.md)。
- **2026-12-28 引导初筛状态**：`probe-enhancements-ab --modes guide-batch,guide-observe --rounds 1`（中性提示、报告 `%TEMP%`、cleanup 全通过）：`guide-batch` baseline 0/1（模型重复提交 submits=2）、`catalog-hint` 1/1 但两臂 `computer_batch` 调用均 0（catalog 结果 1920→1998 字符确认提示进入）；`guide-observe` baseline / `observe-desc-hint` 均 1/1 且 `detail/max_nodes/depth` 均 0；详见 [EVIDENCE §84](../docs/EVIDENCE.md)。
- **2026-12-28 引导扩展 B2/O2（n=3）**：`guide-batch` 增 `catalog-usage`（catalog 完整 batch 用法/风险摘要）、`guide-observe` 增 `observe-result-hint`（`screen_observe` 结果 >60 元素动态追加 compact/max_nodes 提示）；两模式各 3 臂 ×3 轮：`guide-batch` 9 次 run `computer_batch` 均 **0**（baseline 3/3、catalog-hint 3/3、catalog-usage 0/3 重复提交 submits=2；1 次 ENV timeout 重试）；`guide-observe` 全 PASS，正常路径 `detail/max_nodes/depth` 均 0（动态提示约 120 字符进入结果；2 次夹具启动/协议噪音恢复）；详见 [EVIDENCE §85](../docs/EVIDENCE.md)。
- **2026-12-28 可见性/自动有界（n=3）**：新增 `--guide-arms` 过滤、`batch-visible`（临时副本 `STABLE_TOOLS` 直接加入 `computer_batch`）、`auto-bounded`（临时副本默认 `detail=compact,max_nodes=32`）。`batch-visible` vs baseline 均 2/3（r2 模型重复提交 submits=2），`computer_batch` 调用均 0；`auto-bounded` 正向 3/3 vs baseline 3/3，中位 observe 1068 vs 4375 字符（-75.6%）、input 1646 vs 6271、billable 1903 vs 6964（-72.7%）、steps 2 vs 5（baseline 有 AX 暂空抖动，正常 r3 仍 3701→1068 字符）；报告 `%TEMP%`、cleanup 全通过；详见 [EVIDENCE §86](../docs/EVIDENCE.md)。
- **2026-12-28 自动有界负向/边界（n=3）**：新增 `--guide-targets`、`guide-value`、`compact-only`/`maxnodes-only`/`adaptive` 变体。`guide-value`：baseline/auto-bounded/adaptive 均 3/3 PASS（auto-bounded 额外 native/zoom，steps 5 vs 3、billable 4705 vs 2459；adaptive≈baseline 2458/2459）；tree 目标 31/70/95：四臂均 3/3 PASS；auto-bounded 中位 chars 1537 vs 3701、billable 2626 vs 3041（-13.6%），target70 显式 max_nodes300、target95 追加 query 找回；compact-only/adaptive 中位 billable 3266/4376 更差；报告 `%TEMP%`、cleanup 全通过；详见 [EVIDENCE §87](../docs/EVIDENCE.md)。
- **2026-12-28 adaptive-v2（n=3）**：新增 `adaptive-v2` 变体（仅 ax、>60 可交互元素、非 `force/query/annotate/ocr/depth`；默认 compact+32；detail/max_nodes 独立覆盖）。`guide-value`：baseline 3/3、auto-bounded 2/3（r3 空答失败）、adaptive-v2 3/3（小树不触发）；tree 31/70/95：baseline/auto-bounded/adaptive-v2 均 3/3，adaptive-v2 中位字符 1545 vs 3701（-58.3%）、input 2008 vs 3054（-34.2%）、billable 2362 vs 3113（-24.1%），target70 显式 summary 仍受独立 cap 后 query、target95 query 找回；报告 `%TEMP%`、cleanup 全通过；详见 [EVIDENCE §88](../docs/EVIDENCE.md)。
- **2026-12-24 dsh 0.4.0-alpha.1 基础复跑**：`probe-expand-host` restart **12/12**、fork **10/10**、ptc **8/8**、rc3 **13/13**、task **6/6**（EVIDENCE §77）；rc.5 历史复跑 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13（EVIDENCE §76）。
- **2026-12-24 alpha.1 对比复跑**：`probe-cu-compare` L1（17 用例 ×2 臂 ×3 轮）插件 **17/17**（51/51 轮）、官方 **15/17**（`background_click` WPF 已知限制 + `show_activate` 前台环境；`input_gap` 1 次真实输入 ENV；探针加固 `waitQuiet`/input_gap setup 静默与 ENV 分类，EVIDENCE §79）；`probe-cu-compare-model` L2 默认三任务插件 **9/9 PASS**、官方 **8/9 PASS + 1 ENV**（form r1 6 分钟超时，10 分钟复查 1/1 PASS 92.47s）；PASS-only 总 wall 1,238.7s→658.7s、总 token 2,867,262→665,359；综合任务（workflow/formflow/dualwin ×3 轮）官方 **5/9 PASS + 4 FAIL**、插件 **8/9 PASS + 1 FAIL**（官方 workflow 0/3 + dualwin r3 重复 Submit；插件 workflow r1 重复点击；24 fixture 全关；总 wall 1,499.7s→660.1s、总 token 4,285,588→1,795,728），EVIDENCE §79；详见 [docs/CU-COMPARE.md](../docs/CU-COMPARE.md) §0。

**政策**：

- **pass 不等于稳定**：t11/t12/t14/t15/t17 等任务仍有方差。2026-11-20 历史样本中 t19/t20/t05 各 2/2 pass、p01-p03 各 1 次 pass，且 t19 曾出现 40→70 inner 的轮间回归；完整数字与修复前对照见 [docs/EVIDENCE.md](../docs/EVIDENCE.md) §19/§20/§21。单次 pass 只作为样本。
- **预算耗尽不是任务失败率**：`wallMs` 达到 `--timeout-min` 且没有 `final` 的样本单独计数，不与普通 fail 混比；报告里同时保留 `timedOut/noFinal` 便于区分“驱动超时”和“模型没跑完”。
- **t20 模态 30s 超时已有独立根因证据**：模态打开期间该进程 UIA provider 不服务跨进程请求（AX 树 1s/5s/15s 均 0 元素），驱动动作阻塞到模态关闭；`timeout_ms` 调大**不是**修复，不要把“调大预算”写成已解决。操作指引统一见 [docs/WINDOWS.md](../docs/WINDOWS.md) §6.1；根因证据见 [docs/EVIDENCE.md](../docs/EVIDENCE.md) §18。
- p01-p03 需要 image 路由；opencode 通道已验证，text-only 路由失败不算 ENV。
- 基线比较必须同 overlay、同模型、同预算、同桌面状态；跨 provider 不是受控 A/B。历史旧任务集（当时 23 条）的 22/23 PASS + t13 SKIP 等结果只作历史，不与当前 41 条混比。
- 失败样本保留：环境态、模型策略、插件缺陷分开归因；修复后保留根因与守门测试。
- 不把 `dirty`、`SKIP`、`env` 计入 pass。
- t03/t04/t05/t07/x1 在 2026-11-19 有判定/题面变更；旧结果只作历史，不与新结果混比。
- 代码基线为提交 `4b87562`（rc.3 兼容、C28 残余延迟优化与 C23 probe 改造均已提交推送，未发版）；2026-12-17 对比重跑后的文档与复杂任务夹具/探针扩展已随 `c04e50f` 提交推送（未发版）；`evals/` 不进入 npm 包。

## 12. WAA 溯源与许可

`wa2-hide-file` 源自 Microsoft WindowsAgentArena（MIT）。任务 md 保留 `source: microsoft/WindowsAgentArena, MIT` 与本地化说明；其余任务为本仓库自有。引用的第三方任务不改变本仓库 MIT 许可。
