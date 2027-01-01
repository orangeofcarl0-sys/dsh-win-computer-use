# EVIDENCE — 按日期归档的运行证据

> 目的：保存逐轮步数、探针结果、一次性结论与失败样本；**不描述当前实现**。当前行为见 [README](../README.md) 与各参考文档。
> 状态：历史证据（append-only；最后追加 2027-01-01；最新编号见文末）。
> 相关：[VERIFICATION](../VERIFICATION.md)（当前矩阵）· [TESTING](TESTING.md)（测试方法）· [TRAJECTORY-ANALYSIS](TRAJECTORY-ANALYSIS.md)（模型行为分析）· [CU-COMPARE](CU-COMPARE.md)（对比实测汇总）。
> 读法：按倒序日期时间线阅读；每条记录保留运行时的环境、版本与原始数字。文档漂移修复或后续版本推翻旧结论时，在本文件追加新日期节并在当前参考文档更新，不回溯改写旧结果。

## 1. 证据约定

1. **失败也记录**：超时、环境态失败、驱动缺陷、模型策略失败都保留；修复后保留根因与守门测试。
2. **测量产物不入库**：`evals/headless-runs/`、`report-last*.json`、trajectory JSONL、截图、工作区探针均在仓库外或被 gitignore；本文件只保留摘要与可复现命令。
3. **环境态与插件缺陷分开**：setup ENV、应用缺失、网络不可达、临时 `TEMP` 问题不混入 pass/fail；AC2 `SKIP` ≠ PASS。
4. **日期是运行日期**，不是文档修改日期；环境列写驱动/模型/宿主版本。
5. **“当时”标注**：数字随版本变化（如隐藏工具数），历史记录保留当时值并标“当时”。
6. **标签变更（2026-11-19）**：旧 `S4` 改称 `eval`；旧 `S2` 改称“像素定位修订”；`S3a`/`S3b` 改称“视觉断言协议”/“独立观察者”。只改标签，不改日期、命令、结果与 run id。
7. **结构重组（2026-11-22）**：本文件从「§1.1–§1.18 + §3–§12」双层结构扁平化为**单一倒序时间线**；仅调整标题层级与编号，历史条目内容不改写、不删除。

## 2. 运行矩阵（t11 / t12 / t14 / t15 / t17）

环境：dsh 0.2.2-rc.1，Windows 11 x64，DPI 150%，dirty 桌面；驱动/模型见各段。`inner steps` 为 dsh 内部步数；`errors / unverified` 为工具错误/未验证计数。

| 运行 | 结果 | inner steps | observe | click | type | drag | zoom | activate | errors / unverified | 时长 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| t11 旧题面 | fail 71 | 140 | 86 | 28 | 0 | 8 | 31 | 1 | 7 / 44 | 1161s |
| t11 显式题面 A | **pass 84** | 82 | 47 | 13 | 1 | 12 | 4 | 1 | 4 / 29 | 734s |
| t11 显式题面 B | **pass 77** | 76 | 41 | 19 | 2 | 7 | 3 | 1 | 3 / 29 | 707s |
| t11 显式题面 C | fail 49 | 47 | 22 | 10 | 2 | 7 | 0 | 1 | 1 / 23 | 350s |
| t11 第七轮 A | **pass 58** | 57 | 32 | 15 | 1 | 4 | 0 | 3 | 6 / 20 | 398s |
| t11 第七轮 B | **pass 94** | 91 | 29 | 17 | 3 | 9 | 24 | 7 | 3 / 26 | 934s |
| t11 0.52.13 opencode | **pass 77** | 75 | 46 | 17 | 0 | 5 | 0 | 5 | 4 / 20 | 929s |
| t11 capture-only | **pass 76** | 73 | 38 | 16 | 1 | 6 | 3 | 5 | 3 / 24 | 1224s |
| t11 回执修复 | **pass 70** | — | 28 | 22 | 4 | 4 | 3 | 4 | 3 / 31 | 1000s |
| t12 旧 seed | fail 189 | 187 | 51 | 47 | 20 | 2 | 0 | 0 | 6 / 129 | 1191s |
| t12 简化无占位柱 | fail 160 | 157 | 64 | 40 | 9 | 4 | 0 | 1 | 2 / 88 | 1192s |
| t12 保存按钮 | fail 162 | 160 | 62 | 38 | 12 | 1 | 6 | 0 | 5 / 93 | 1189s |
| t12 占位柱 | fail 178 | 174 | 71 | 61 | 6 | 0 | 5 | 2 | 25 / 77 | 1191s |
| t12 预填+占位柱 25min | fail 190 | 186 | 79 | 60 | 8 | 0 | 8 | 3 | 10 / 97 | 1492s |
| t12 第七轮 | **pass 152** | 150 | 50 | 39 | 3 | 0 | 12 | 3 | 9 / 76 | 1069s |
| t12 0.52.13 opencode | **pass 112** | 110 | 60 | 28 | 4 | 0 | 2 | 5 | 2 / 41 | 1581s |
| t12 capture-only | **pass 98** | 96 | 41 | 24 | 7 | 0 | 0 | 3 | 6 / 44 | 1378s |
| t12 回执修复 | **pass 100** | — | 45 | 27 | 5 | 0 | 0 | 5 | 3 / 44 | 1781s |
| t15 r1 | **pass 177** | 176 | 77 | 26 | 1 | 0 | 26 | 1 | 9 / 90 | 1110s |
| t15 r2 | **pass 146** | 143 | 43 | 40 | 2 | 1 | 0 | 2 | 9 / 85 | 853s |
| t15 r3 | **pass 89** | 88 | 30 | 42 | 0 | 1 | 1 | 1 | 14 / 55 | 560s |
| t15 第七轮 A | **pass 85** | 84 | 39 | 17 | 2 | 0 | 1 | 0 | 4 / 40 | 555s |
| t15 第七轮 B | **pass 67** | 64 | 22 | 12 | 7 | 0 | 0 | 0 | 6 / 36 | 356s |
| t15 0.52.13 opencode | **pass 55** | 53 | 23 | 15 | 1 | 0 | 0 | 1 | 0 / 28 | 419s |
| t15 capture-only | fail 52 | — | 18 | 3 | 1 | 0 | 6 | 3 | 8 / 11 | 1200s |
| t14 旧题面 r1 | **pass 141** | 140 | 57 | 8 | 28 | 0 | 0 | 0 | 31 / 73 | 925s |
| t14 旧题面 r2 | **pass 71** | 69 | 24 | 9 | 2 | 0 | 8 | 2 | 5 / 23 | 502s |
| t14 新题面 r1 | **pass 59** | 58 | 20 | 10 | 1 | 0 | 9 | 2 | 3 / 20 | 404s |
| t14 新题面 r2 | **pass 41** | 40 | 12 | 7 | 1 | 0 | 6 | 2 | 6 / 15 | 253s |
| t14 新题面 r3 | **pass 57** | 54 | 12 | 7 | 2 | 0 | 10 | 5 | 10 / 17 | 314s |
| t17 旧题面 r1 | **pass 89** | 85 | 33 | 10 | 4 | 0 | 6 | 2 | 4 / 35 | 575s |
| t17 旧题面 r2 | **pass 63** | 61 | 25 | 12 | 0 | 0 | 2 | 1 | 8 / 19 | 400s |
| t17 新题面 r1 | **pass 37** | 36 | 13 | 8 | 0 | 0 | 2 | 5 | 4 / 10 | 257s |
| t17 新题面 r2 | **pass 53** | 51 | 16 | 13 | 0 | 0 | 9 | 2 | 11 / 12 | 323s |
| t17 新题面 r3 | **pass 48** | 47 | 10 | 5 | 0 | 0 | 11 | 7 | 4 / 7 | 294s |
| t14 指针回归 | **pass 42** | 40 | 10 | 5 | 2 | 0 | 7 | 2 | 3 / 17 | 240s |
| t17 指针回归 | **pass 42** | 41 | 17 | 11 | 0 | 0 | 0 | 0 | 5 | 3 / 13 | 260s |
| t14 0.52.13 canary r1 | **pass 53** | 52 | 23 | 8 | 1 | 0 | 10 | 3 | 5 / 18 | 273s |
| t14 0.52.13 canary r2 | fail 64 | 61 | 22 | 10 | 1 | 0 | 9 | 4 | 3 / 14 | 356s |
| t14 0.52.13 canary r3 | **pass 51** | 50 | 21 | 10 | 1 | 0 | 8 | 3 | 2 / 16 | 315s |
| t14 0.52.13 opencode | **pass 60** | 59 | 18 | 8 | 2 | 0 | 8 | 4 | 10 / 19 | 585s |
| t17 0.52.13 canary r1 | **pass 75** | 73 | 25 | 13 | 0 | 0 | 9 | 8 | 8 / 19 | 291s |
| t17 0.52.13 canary r2（capture 复用） | **pass 37** | 36 | 17 | 4 | 0 | 0 | 4 | 2 | 3 / 7 | 178s |
| t17 0.52.13 opencode | **pass 40** | 40 | 12 | 4 | 0 | 0 | 7 | 5 | 9 / 7 | 332s |
| t17 post-fix | **pass 86** | — | 34 | 17 | 4 | 0 | 0 | 3 | 1 / 37 | 885s |
| t17 capture-only | **pass 29** | — | 9 | 5 | 1 | 0 | 4 | 2 | 2 / 10 | 335s |
| t14 capture-only r1 | **pass 76** | — | 23 | 18 | 2 | 0 | 6 | 3 | 6 / 26 | 1058s |
| t14 capture-only r2 | fail 64 | — | 21 | 6 | 6 | 0 | 5 | 2 | 11 / 27 | 970s |

> `capture-only` = 0.52.13 上 `include_accessibility_tree:false` 的像素预取路径；`回执修复` = 2026-11-18 native/vision 快照 id + query 清除说明。`—` 表示报告未单列该计数。
> 行名即驱动/模型口径：未标注的行 = **当时基线 0.23.2 + 默认模型通道**；行名含 `0.52.13` / `opencode` / `capture-only` / `回执修复` 的行按行名口径（详见 §22.1 / §22.2）。

## 3. 2026-11-22 — main 推送/CI、PE 复核与上游 issue 跟进复跑

- **CI 状态更新（取代 §21 的“本地已提交，未推送/未运行”）**：`main` 已推送至 `origin/main`（`a716633 评测探针：Excel 双引擎、WPF/Chromium、手势与跨 IL 证据`）；GitHub Actions CI run **44939474514 结论 success**（26s，2026-11-21T19:10Z，对应本地 2026-11-22）。此前 0.5.8 发布与后台输入首轮的 4 次 CI failure 已由 `ab61fc4`（Linux 平台守卫）修复，此后连续 5 次 success。
- **CI 后续更新（2026-11-22）**：`45c8137`（文档：macOS 与 Linux 统一标注为未验证）推送后，CI run **44952223412 结论 success**（25s，2026-11-21T21:34Z）；`ab61fc4` 之后连续 6 次 success。
- Windows self-hosted workflow 仍为手动 dispatch，未在 runner 上运行；不能称 Windows CI 已覆盖。
- **PE 清单复核（只读字节扫描）**：`~/.cua-driver/packages/current/cua-driver.exe`（0.52.13，33,391,440 字节）全二进制仅一处 `requestedExecutionLevel`：`level="asInvoker" uiAccess="false"`；另有一处 `requireAdministrator` 字节命中但**不属于任何清单**（非 RT_MANIFEST 内容，正是此前误判的来源）。§29（2026-09-16，0.23.2 当时）的“清单 requireAdministrator → daemon High”不适用于 0.52.13；daemon 是否 High 取决于启动方式（autostart/交互式提权）。
- **上游跟进：#3908 复跑（0.52.13，WinUI3 Notepad）**：`probe-winui-keys` 重跑——`hotkey` ctrl+a/alt+f（bg/fg 同）不再 4s 超时，改为 `could not find a UIA AcceleratorKey or (Ctrl+X)-style name hint (scanned 44/43 elements)`，即扫描完成但休止树中无加速器提示（提示挂在未展开的 flyout 菜单项上）；`press_key+ctrl` fg 全选 28/28、bg 无效且裸 `a` 入正文（27→28）；`alt+f` 仅 fg `press_key` 开菜单；`alt+tab` 仅 fg 切换；菜单 element 回退有效；cleanup ok、TabState restore 39 bins。已回复官方（issuecomment-7068671952）。
- **上游跟进：#3586 `since` 差分（0.52.13，自建 WinForms 5 元素窗口）**：`since=<同 id>` → `no_change` + 续用 snapshot_id（`Rows and indices are as before; use snapshot_id s…B in element_tokens`）；窗口自变（标题+标签）后 → `diff` + `diff_counts {added:2, changed:1, removed:2}`，`+`/`~` 行用新 id、`-` 行用旧 id；未知 id → `unknown_snapshot` 全量回退。小窗口全量/差分均 ~1.3–1.4s（daemon 往返为主），大树成本收益未测；**每次响应铸造新 snapshot_id，element token 必须用最近一次响应的 id**（与插件“快照全局单例”纪律一致）。已回复官方（issuecomment-7068672419）。
- **上游跟进：#3586 大树成本复测（0.52.13，授权后追加）**：合成 WinForms 50/250/600 控件三点 + PowerPoint fixture（`t12-replica.pptx` TEMP 副本，`Open/Close-TestAppWindow` 全流程，closed=true）——**`since` 的 no_change 路径不跳过树遍历**：全量与差分墙钟在每个尺度一致（600 控件两路均 ~6.5s；PowerPoint 321 元素两路均 ~1.7s），成本随**控件数**而非投影数线性增长（600 个被投影过滤的静态 Label 仍付全额 walk）。结论：`since` 省的是响应载荷（稳定编号 + 一行 `tree_diff`），不省 walk；要真正免 walk 需驱动侧增量维护的 per-window revision（回到 issue 的 revision-id 半边）。已回复官方（issuecomment-7068746700）。
- **上游跟进：#3587 轮询不足**：以 B1 光标归因实测回复三点不足——轮询只有状态无因果（外部漂移 30–766px 无法归因用户/注入/第三方）、轮询间隙无事件（300ms `desktop_busy` 静默预检只能粗筛）、热路径成本（issuecomment-7068672870）。
- **发布前检查（2026-11-22，0.5.9 候选）**：`verify-runtime` **18/18**；`live-action.e2e 3` **33/33 步**（3 轮；测试窗口按精确 HWND 关闭）；`verify-oracles --stage S4` **16/17 PASS + t13 SKIP**（0 FAIL，t13 真实网络 `ac2:none`）；S1+x1 clean 组 **10/10 PASS**；`npm pack` **67 文件**（无 tests/evals/node_modules/.dsh-test）；`npm run check` 907 项、`npm test` 全过。
- **0.5.9 发布（2026-11-22）**：发布提交 `1505db6`、注解 tag `v0.5.9` 已推送；CI run **44956657353 结论 success**。`npm publish` 首次返回 202 后 registry 暂不可见（重试 409 `previously staged version`；最新 npm 的 `stage list` 无记录），等待后 `npm view` 与 dist-tag latest 均为 **0.5.9**。web profile 已安装 0.5.9（旧目录备份为 `dsh-win-computer-use.0.5.8-kept`），`dsh --profile web --dump-config` 显示插件块；当前 3080 未监听，下次启动生效。

## 4. 2026-11-22 — cross-IL / UIPI

命令：

- `node evals/probe-cross-il.mjs --no-uac`：**2 PASS / 1 BLOCKED**（当前进程 RID 8192=medium；分类器 high→uipi；真机跨 IL 需 `--uac`）。
- `node evals/probe-cross-il.mjs --uac`（一次授权 UAC）：elevated sink RID **12288**；helper 返回 `{"ok":false,"code":"uipi","delivered":false}`，sink events=0；sink 通过 stop 文件自关闭。

关键发现：该次 UAC 运行暴露 `tools/background-input.ps1` 的 `IntegrityRank` 阈值 **off-by-one**：medium(8192) 被标成 high，system(16384) 与 high 都落到 rank 3。已修正为 `0=low / 1=medium / 2=high / 3=system`，离线分类器测试仍通过。**修正后的 UAC 复跑尚未做**；跨 IL 真实 Medium→High 证据仍按部分/BLOCKED 记录。UAC 安全桌面不在本探针范围，仍不可自动化。

- **修正后复跑（2026-11-22，取代上句“复跑尚未做”）**：`probe-cross-il --uac` → **7 PASS / 0 BLOCKED / 0 FAIL**；elevated sink RID **12288**（`integrityRank=2`），helper `medium` RID 8192（`currentIntegrityRank=1`、`helperElevated=false`）；插件分类 `uipi`；`postMouse` → `{"ok":false,"code":"uipi","delivered":false}`、sink events=0；sink 自关闭 `closed=true`。

## 5. 2026-11-22 — Chromium 文件选择器/打印预览

命令：`node evals/probe-chromium-dialogs.mjs --browser chrome`

结果：**1 PASS / 2 BLOCKED / 0 FAIL**。

- Chrome 157 以临时 `--user-data-dir` 打开本地页面；窗口/UIA 正常（15 个 chrome 控件），页面标题 `S4-CHROMIUM-DIALOGS`。
- 页面内容 AX 未暴露 `<input type=file>` 元素；按截图坐标（110,328）合成 click 后**没有新顶层窗口**，Space/Enter 也未打开选择器 → file chooser BLOCKED。
- `Ctrl+P` 后没有可识别的 print 窗口/标题 → print preview BLOCKED。
- 未关闭用户浏览器；只关闭/核验临时 profile 的测试进程。

## 6. 2026-11-22 — WPF 模态探针

命令：`node evals/probe-wpf-dialog.mjs`

结果：**7 PASS / 0 BLOCKED / 0 FAIL**。

- WPF 主窗口 UIA 10 元素；模态 class=`HwndWrapper[DefaultDomain;...]`，owner=主窗口，`ownerEnabled=false`，`lastPopup=modal`。
- 模态 UIA @1s/@5s 均为 5 元素；capture-only 成功（14,100B）；`scanNativeDialog=null`（不是 `#32770`）。
- 说明：WPF 模态的 UIA provider 在本机可读，不需要 native-dialog 兜底；但不能外推到 WPF 自绘/复杂控件。

## 7. 2026-11-22 — gesture truth（driver vs private）

命令：`node evals/probe-gesture-truth.mjs`

环境：Windows 11 x64，双屏，cua-driver 0.52.13；WinForms Button 目标记录 `MouseDown/MouseMove/MouseUp` + `ModifierKeys`。

| 引擎 | 结果 | 事件 |
|---|---|---|
| private SendInput（`dwell_ms:1` + ctrl） | **PASS** | down/move/up 均带 Control；route=private_sendinput |
| driver 原生（ctrl） | **BLOCKED** | 只有 down/up，`move=null`；route=driver_native；不冒充完整手势 |

结论：私有路径确实产生完整 down/move/up；0.52.13 原生 drag 在本 fixture 上没有中间 move 证据。该结论不外推到所有驱动版本。

## 8. 2026-11-22 — Excel modifier drop 复测（仍 BLOCKED）

环境：Windows 11 x64；Excel 16.0.14334.21048；不调用模型。

命令：`node evals/probe-modifier-drop.mjs --excel --excel-only --engine both`

结果：**PASS 36/42，BLOCKED 6，FAIL 0，LEFT_OVER 0**（private+ctrl / native+ctrl / private 无 Ctrl 三轮，fresh workbook）。

| 检查 | 结果 | 说明 |
|---|---|---|
| 驱动能力 | PASS | 0.52.13 modern，`native-drag=on` |
| A2 选中 | PASS | UIA `SelectionItemPattern`：`cell="A" 2`、`cellSelected=true`（不再只断言点击 ok） |
| A2/E2 几何 | PASS | UIA rect：A2 right=146、E2 center=511，y=379；COM border 在部分 Excel 实例不可用，回退 UIA rect |
| engine=private | PASS | 回执 route=private_sendinput；Ctrl 在 drop 后释放（cursor ctrl=false） |
| engine=native | PASS | 回执 route=driver_native（0.52.13 原生 drag） |
| Ctrl+S | PASS | 前台激活后投递 |
| A2→E2 复制 | **BLOCKED** | 所有三轮 A2 保留、E2 为空 |

根因排查：

- Excel `CellDragAndDrop=true`、`EnableFillHandle=false`；拖放开关没有关闭。
- A2 已由 UIA SelectionItemPattern 证明选中；光标在 border 起点（146,379）。
- private SendInput、driver 原生 drag、以及 private **不带 Ctrl** 三轮都没有让 A2 移动或复制。
- 因此不是“Ctrl 没按住”、不是“A2 没选中”、也不是“目标格写错”；更像 Excel 不接受当前合成拖拽路径/需要真实指针的 OLE drag loop。保持 BLOCKED，等待专用桌面/真实指针验证。

## 9. 2026-11-22 — 常见原生对话框后端

环境：Windows 11 x64；不调用模型；只使用自建 WinForms fixture 与 `lib/nativeDialogs.js` 的 scan/click 后端。

命令：`node evals/probe-common-dialogs.mjs`

结果：**6 PASS / 0 BLOCKED / 0 FAIL**（fixture + 5 个对话框）。

| 对话框 | class / modal | 按钮（截取） | 结果 |
|---|---|---|---|
| Open | `#32770` / owner-disabled | 打开(&O) \| 取消 \| 帮助(&H) | Cancel `BM_CLICK`，state result=Cancel |
| Save | `#32770` / owner-disabled | 保存(&S) \| 取消 \| 帮助(&H) | 同上 |
| Font | `#32770` / owner-disabled | 确定 \| 取消 \| 应用(&A) \| 帮助(&H) | 同上 |
| Color | `#32770` / owner-disabled | 确定 \| 取消 \| 帮助(&H) | 同上 |
| Print | `#32770` / owner-disabled | 确定 \| 取消 \| 帮助(&H) | 同上（本机有 2 个打印机） |

说明：该探针只证明**标准 Win32 `#32770` 常见对话框的后端**；`screen_observe` 的完整插件集成路径由 `probe-native-dialog` 的 MessageBox 场景 9/9 覆盖。WPF/WinUI/自定义 shell 对话框不在本次证据内。

## 10. 2026-11-22 — verify-runtime 0.52.13 复跑

环境：Windows 11 x64；双物理屏（主屏 150% / 副屏 100%）；cua-driver **0.52.13**（daemon running，permission mode standard）；不调用模型。

命令：`node verify-runtime.mjs`

结果：**18/18 通过**。自动选择副屏上的可见 Firefox 窗口做只读观察；`screenOrigin={x:2560,y:0,width:2560,height:1440}`，`coordinateSpace=window-screenshot-px`；native 直读 1,164,346B PNG + attachments 落盘；text-only route 对 native 明确拒绝；vision 无 key 时优雅降级；`screen_zoom` 1×1 JPEG。全程未点击/输入用户窗口，未修改桌面。

## 11. 2026-11-22 — dpi01 真实模型跨屏点击

环境：Windows 11 x64；双**物理**屏：AUO B160QANAA.L 2560×1600 @150%（逻辑 1707×1067，主屏）+ AOC Q27B30S3 2560×1440 @100%（副屏，原点 x=2560）；dsh **0.2.2-rc.5**；headless profile 插件 **0.5.8**；cua-driver **0.52.13**；opencode-go / deepseek-v4.1-flash。

命令：

- `node evals/headless-run.mjs --tasks dpi01 --isolation clean --timeout-min 8 --patch evals/headless-patch.opencode.yml`

结果：**pass**。

| 项 | 值 |
|---|---|
| steps / inner | 3 / 3 |
| calls | `screen_observe` → `computer_do:computer_click` → `screen_observe` |
| wall | 70s |
| tokens | input 8,716 / output 1,154 / cacheRead 23,168 / total 33,038 |
| oracle | `secondary monitor click landed=true`，`clicks=1` |
| cleanup | `ok=true`，0 dirty |
| TabState | backup 39 bins → restore 成功 |
| 错误 | toolErrors=0；unverified=1（收尾观察回执，不影响 oracle） |

说明：fixture 位于副屏 `x=2560+100, y=100`；模型没有移动窗口，点击落在副屏按钮上。该结果只证明**当前双屏/混合 DPI 环境下**该任务可通过；不外推到所有多屏拓扑。

## 12. 2026-11-21 — P2 参数化 variant 与平台探针

环境：Windows 11 x64，DPI 150%，dsh 0.2.2-rc.1，cua-driver 0.52.13；不调用模型（仅 setup/simulate/oracle/cleanup 与只读探针）。

命令与结果：

- `node evals/verify-oracles.mjs --tasks t21,a11y01 --variants 3`：**6/6 PASS**（t21/t22 各 3 个 variant；每条 setup → empty-fail → simulate → oracle×2 → cleanup）。
- `node evals/verify-oracles.mjs --tasks t22 --variants 3`：**3/3 PASS**（PowerPoint seed/目标文本随 variant 变化）。
- `node evals/oracle-mutation.mjs --tasks t22,a11y01`：**2/2 PASS**（错误标题、未提交均被 exit 1 拒绝；mutation 固定 variant 1）。
- `node evals/probe-platform.mjs`：**PASS**（win32 + PowerShell 5.1.26100 + 41 条任务定义）；未在非 Windows 运行，Linux 仍为可选、非门禁。

| 检查 | 结果 | 说明 |
|---|---|---|
| t21 Calculator 除法 variant 1-3 | PASS | expression/expected 来自同一 `variants/t21.json`；oracle 校验 state.variant |
| t22 PowerPoint 标题/副标题 variant 1-3 | PASS | seed 与目标文本随 variant 变化；旧 seed 标题消失 |
| a11y01 键盘-only variant 1-3 | PASS | 输入文本随 variant 变化；仍不依赖鼠标坐标 |
| 平台套件探针 | PASS | 只读；非 Windows 返回 BLOCKED（exit 2 仅 `--strict-blocked`） |
| TabState | 恢复 | 每次 AC2 前 backup 39 bins，结束后 restore；0 dirty/残留 |

> 说明：variant 值只来自 `evals/variants/<id>.json`，prompt 用 `{{key}}` 渲染；oracle 不硬编码 expected。非参数化任务在 `--variants 3` 下仍只跑 variant 1。

## 13. 2026-11-21 — B2 cursor-clip、B1/B3 静默预检、Excel 探针分支

命令：
- `node evals/probe-background-input.mjs`：默认 **14 PASS / 1 BLOCKED / 0 FAIL**（严格 B2 非提权）。
- `node evals/probe-background-input.mjs --elevated`（UAC）：**14 PASS / 0 BLOCKED / 0 FAIL**。
- `node evals/probe-modifier-drop.mjs --excel --excel-only`：Excel 分支 **8 PASS / 1 BLOCKED / 0 FAIL**（最后一次干净轮）。
- `node evals/probe-b2-elevated.mjs --no-uac`：**1 PASS / 1 BLOCKED / 0 FAIL**；非提权 `BlockInput=false`、`err=0`、`elevated=false`、`uiAccess=false`、session 1/1。独立 UAC 版本未运行；完整提权验证由 `probe-background-input --elevated` 完成。

| 检查 | 结果 | 说明 |
|---|---|---|
| B2 严格 `BlockInput`（默认非提权） | BLOCKED | `block_input_failed`；`win32=0`、`helperElevated=false`、`helperUIAccess=false`、session 1/1、desktop=Default；未移动光标 |
| B2 严格 `BlockInput`（`--elevated`） | PASS | 125ms；`inputBlocked=true`、`inputUnblocked=true`、`cursorRestored=true`、`MOUSEDOWN` |
| B2 `cursor-clip` | PASS | 109–125ms；`MOUSEDOWN`；`clipAnchored=true`、`clipRestored=true`、`cursorRestored=true`；不阻塞键盘 |
| B1 synthetic touch | PASS | `TOUCHDOWN/TOUCHUP`；`cursorDrift=0` |
| B1 WM_TOUCH-only | PASS | 收到 `WMTOUCH`（系统转换） |
| B1 mouse-only 普通窗口 | PASS | `syntheticPointer:promote` 无 anchor 单点触控被系统提升为 `MOUSEDOWN/MOUSEUP`；`cursorDrift=0` |
| B1 不移动光标 | PASS | helper 注入窗口内 `cursorDrift=0`；外部物理漂移 348–766px 单独记录，不归因给 B1 |
| B3 window | PASS | `windowRestored=true`、`cursorMoved=false`、日志 `MOUSEDOWN` |
| B3 外部移动 | 修正 | 点击后窗口被外部移动时不还原，回执 `warning_code=window_changed_externally` |
| Excel 分支 | BLOCKED | Excel/COM 检测、临时 xlsx、UIA `DataItem` 几何、Ctrl+drag、Ctrl+S、OOXML 校验、精确 HWND 关闭；A2 保留但 E2 为空 |

> 环境：Windows 11 x64，DPI 150%，dirty 桌面；外部物理光标漂移不再污染 B1 归因，严格 B2 用一次性 UAC 提权探针验证。

## 14. 2026-11-21 — nativeMenu 真机通过 + 原生 Button 触发探针

命令：
- `node evals/probe-ops.mjs`：**13 PASS / 0 BLOCKED / 0 FAIL**；`nativeMenus:auto` 对 SetMenu fixture 通过（fixture 自检 `GetMenu`/menu-count，`menu:0x4D4B` marker）。
- `node evals/probe-native-button.mjs`：**4 PASS / 0 BLOCKED / 0 FAIL**；自建 WinForms `Delete` + MessageBox。

| 检查 | 结果 | 说明 |
|---|---|---|
| 原生 Button 触发 | PASS | `nativeButtonTrigger:auto` 点击 1.2s 返回；`opened=1`；driver UIA 对照 30s |
| 模态出现/关闭 | PASS | MessageBox `Confirm` 出现；native-dialog 点 `否(N)`，`cancelled=1` |
| 10s latch | PASS | 重新 observe 后再次点同一 Delete，被 `native_button_latched` 拒绝；`opened` 仍 1 |
| HMENU 真机 | PASS | fixture 的 `window_id` 即 HWND；`GetMenu` 可读；`WM_COMMAND` commandId 到达 |
| 离线 | 42 + 18 + 12 项 | `npm test` 31 套 / 764 项 |

## 15. 2026-11-20 — 后台输入硬化与 WM_TOUCH-only 探针

命令：`node evals/probe-background-input.mjs`（新增只处理 `WM_TOUCH` 的 touch-only 窗口；不加入 `npm test`）。

结果：干净轮次 **12 PASS / 1 BLOCKED / 0 FAIL**；B2 仍因 `BlockInput` 被拒记 BLOCKED。

新增/变化的证据：

| 检查 | 结果 | 说明 |
|---|---|---|
| B1 WM_TOUCH-only 目标 | PASS | 只处理 `WM_TOUCH` 的窗口收到 `WMTOUCH`；合成 pointer 被系统转换 |
| B1 不改变前台 | PASS | 注入前后 `probe.foreground` 不变；`side_effects.foregroundChanged=false` |
| B1 incomplete/回执字段 | 离线 | `complete=false` + `warning_code` 进入插件结构化回执 |
| B2 正路径断言 | 修正 | 探针改读 `state.wndLog` + `MOUSEDOWN`；当前会话仍 `BlockInput` 被拒 → BLOCKED |
| B0/B3 清理 | 离线 | down/up/KEYUP 失败补发并标 partial；B3 有界轮询 + 还原校验 |
| nativeMenus 真机 | PASS | `probe-ops` 的 SetMenu fixture 自检 `GetMenu`/menu-count，专用 `menu:0x4D4B` marker 出现；离线 18 项通过；MenuStrip/WPF/WinUI 明确 `no_hmenu` |
| 离线 | 42 + 18 项 | `npm test` 31 套 / 764 项 |

## 16. 2026-11-20 — 实验性后台输入（B0/B1/B2/B3）真机探针

命令：`node evals/probe-background-input.mjs`（自建原生 message/pointer 窗口 + 隐藏 controller + cover；不加入 `npm test`）。

结果：干净轮次 **10 PASS / 1 BLOCKED / 0 FAIL**；脏桌面轮次 **8 PASS / 3 BLOCKED / 0 FAIL**（B1 光标漂移、B3 fail-closed；均不冒充 PASS）。

| 检查 | 结果 | 说明 |
|---|---|---|
| 自建窗口 | PASS | native pointer 窗口，`touchWindow=true`，clientOrigin/rect 可读 |
| B0 posted click | PASS | 指针窗口收到 `MOUSEDOWN/MOUSEUP`；side_effects.cursorMoved=false |
| B0 posted text | PASS | `WM_CHAR` 5 字符收到（`CHAR:112/114/111/98/101`） |
| B0 posted key | PASS | `KEYDOWN:65` 收到；`FocusOrTarget` 未发到无关窗口 |
| B1 synthetic touch | PASS | pointer 窗口收到 `TOUCHDOWN/TOUCHUP`；anchorUsed=true |
| B1 遮挡 | PASS | cover 覆盖后返回 `occluded`，未注入、未提升窗口 |
| B1 光标 | PASS | 最终一轮漂移 0px；helper `cursorMoved=false`。早期脏桌面轮次漂移 30–751px 时记 BLOCKED，不冒充 PASS |
| B2 cursor | BLOCKED | 当前会话 `BlockInput(TRUE)` 返回 false；实现失败关闭，未移动光标 |
| B3 window | PASS | 窗口移到光标下点击后还原；窗口 rect 与光标检查通过 |

结论：

- B0 消息/文本/按键、B1 合成触控、B1 遮挡失败关闭、B3 窗口锚定均有端到端证据。
- B2 在当前会话不可用（`BlockInput` 被拒），记 BLOCKED；B1 的“不移动光标”在最终干净轮次通过，但脏桌面外部光标移动仍可能使其 BLOCKED。
- 离线新增 `tests/background-input.test.mjs`（32 项）；`npm test` 29 套 / 724 项；语法 45/45；默认三键 off。

## 17. 2026-11-20 — 私有 Win32 原生对话框后端

环境：Windows 11 x64，DPI 150%，cua-driver 0.52.13。实现：`nativeDialogs:auto`（默认）+ `tools/native-dialog.ps1` + `lib/nativeDialogs.js`。

真机命令：

```bash
node evals/probe-native-dialog.mjs
node tests/native-dialogs.test.mjs
```

结果：

- `probe-native-dialog` **9 PASS / 0 BLOCKED / 0 FAIL**：
  - 插件 UIA element click 打开 `S4-NATIVE-DIALOG-CONFIRM`（触发调用挂起，正是 t20 路径）；
  - `screen_observe(window_id=dialog)` → `mode=native-dialog`，2 个按钮（是/否），坐标在对话框本地空间（rect 同源）；
  - `computer_double_click` / `computer_key` 明确拒绝；
  - `computer_click(element=No)` → 原生消息 `BM_CLICK`，对话框关闭，state `cancelled=1`；
  - 之前挂起的 UIA trigger 在对话框关闭后返回（ok=true / unverifiable）。
- 离线 `tests/native-dialogs.test.mjs` **18/18**：空 AX→native 合成按钮；native click 不走驱动；坐标/键盘/滚动/双击/右键拒绝；`nativeDialogs:off`/非模态回退；点击失败不消费；allowedApps/snapshot_id/UIA 复核；sidecar JSON/base64/超时。
- 覆盖范围：同 pid 顶层标准 `#32770` 模态对话框 + 标准 `Button`；只发 `BM_CLICK`；不自动选择 Yes/No。
- 未覆盖：触发模态的 UIA click 仍可能 30s；WPF/WinUI/自定义对话框、Edit 输入、modifier/double/right/from_zoom 不走该后端。驱动/UIA 根因仍见 §18，`evals/BLOCKED.md` 保持“部分 BLOCKED”。

## 18. 2026-11-20 — t20 模态 30s 超时根因探针

环境：Windows 11 x64，DPI 150%，cua-driver **0.52.13**；无模型（直接驱动调用）。
命令：

```bash
node evals/probe-modal-timeout.mjs
node evals/probe-modal-escapes.mjs            # 约 3 分钟；--trigger-only 只跑触发侧
```

探针自建 WinForms `S4-MODAL-PROBE`，点 `Delete` 弹出 `MessageBox(YesNo)`（与 t20 同形态），逐项测量。结果：

| 观测 | 结果 |
|---|---|
| 基线 AX 树（模态前） | **6 元素 / 1.6s** |
| 模态期间 `get_window_state` 默认 1000ms | **0 元素 / 3.0s**，`truncation_reason=timeout` |
| 同调用 `timeout_ms=5000` | **0 元素 / 6.9–7.4s** |
| 同调用 `timeout_ms=15000` | **0 元素 / 17–18s** |
| 同 pid 主窗口 `timeout_ms=5000` | **0 元素 / 7.0s**（整个进程，不只对话框） |
| capture-only（`include_accessibility_tree:false`） | **成功 / 1.5–1.9s / PNG 16KB** |
| `bring_to_front`（8s 上限） | timeout |
| `press_key` background / foreground（8s 上限） | timeout |
| 坐标 `click` background（8s 上限） | timeout |
| 原生 `WM_COMMAND(IDNO/IDYES)` 或 `GetDlgItem+BM_CLICK` | **对话框关闭**；`cancelled/confirmed` 状态正确 |
| 原生 `PostMessage(WM_KEYDOWN, VK_ESCAPE)` | 无效（Yes/No 对话框没有 Cancel 按钮） |
| 驱动 `press_key` Escape background（60s） | timeout，对话框未关 |
| 驱动 `hotkey` Alt+N foreground（60s） | 一次 20.3s 关闭但回执为失败；另一次 60s timeout 未关（不稳定） |
| 原生 `EnumChildWindows` 找 `Button` + `BM_CLICK` 点 Delete | **~1.2s 返回**，模态 4s 内出现，无 30s 阻塞 |
| 触发模态的 element click 返回时间 | 探针先跑 ~75s 的其他测试；原生关闭模态后 click 立即返回（总计 74.6s），证明它被模态生命周期卡住 |

结论：

1. **UI 线程没有死**：MessageBox 的模态循环仍会抽 Win32 消息，`WM_COMMAND`/`BM_CLICK` 能立即关闭对话框。问题不是“窗口无响应”。
2. **UIA provider 在模态期间不服务跨进程 UIA/COM 请求**：同 pid 的主窗口和 MessageBox 都返回 0 元素；把预算从 1s 提到 5s/15s 仍为 0。因此 **`timeout_ms` 重试不是修复**，`observe` 不应据此改默认。
3. **驱动的动作层依赖 UIA/前台激活**：`click` 的 element token 走 UIA Invoke，背景像素点击先做 UIA hit-test；`bring_to_front`/`press_key` 也在模态期间阻塞。30s 是插件的传输层上限，不是驱动的内部超时；模态关闭后，挂起的 element click 会返回。
4. **原生 Win32 标准控件路径不受影响**：`EnumChildWindows` + `BM_CLICK` / 控件 ID 的 `WM_COMMAND` 可在 ~1s 内完成“触发 + 关闭”。这是一条可行的 Windows-only 快速路径，但它绕过驱动的 UIA 动作层，属于新能力，需单独的安全边界与产品决策；本轮**未**把它加入插件。
5. 因此 t20 的 30s 超时根因是**驱动/UIA 等待模态**，不是插件重试策略；插件侧调参不能消除。当前 t20 仍 2/2 pass，但每轮仍有多次 30s 超时。

回执修正（本轮）：

- click/key 超时不再建议“Escape=取消 / Enter=默认按钮 / foreground 键”作为快速路径（实测 Escape 在 Yes/No 上无效，foreground 键 60s 仍阻塞）。
- 改为：先等待 5–10s，再用 `screen_observe`（capture/ax 均可）确认“超时是否其实是延迟成功”；若仍需操作，按对话框按钮的加速键只发一次，并接受回执可能延迟/失败。
- 守门：`tests/delivery.failures.mjs` 的 `D-timeout-click` / `D-timeout-key` 断言包含 `capture`、`Escape 在 Yes/No`、`5–10s`、`加速键`。

## 19. 2026-11-20 — P0/P1 复跑（t20/t19/t05）

环境：Windows 11 x64，DPI 150%，cua-driver 0.52.13，dsh 0.2.2-rc.1；opencode-go/deepseek-v4.1-flash；12min 预算。

### 19.1 汇总

| 运行 | verdict | steps / inner | wall | errors / unverified | input | output | cacheRead | total |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| t20 r1 | **pass** | 30 / 27 | 626s | 9 / 1 | 28,234 | 8,920 | 484,096 | 521,250 |
| t20 r2 | **pass** | 27 / 25 | 601s | 10 / 0 | 19,358 | 8,738 | 412,544 | 440,640 |
| t19 r1 | **pass** | 71 / 70 | 652s | 0 / 25 | 65,571 | 12,646 | 2,873,600 | 2,951,817 |
| t19 r2 | **pass** | 49 / 48 | 454s | 2 / 13 | 54,567 | 9,591 | 1,639,040 | 1,703,198 |
| t05 r1 | **pass** | 10 / 10 | 86s | 0 / 3 | 11,012 | 1,671 | 117,120 | 129,803 |
| t05 r2 | **pass** | 16 / 15 | 106s | 0 / 5 | 14,027 | 1,983 | 211,840 | 227,850 |

全部 `timeout=false`、`budgetExhausted=false`、`dirty=false`。

### 19.2 t20：超时仍多，但不再隐藏；候选/键盘回执真实生效

- r1：`bring_to_front` 2 次、`click` 4 次、`press_key` 4 次 30s 超时；`move_cursor` 为 **3000ms** 超时（per-call 生效）。回执出现 **8 次**“同 pid 的更高层窗口”候选，**1 次**“前置激活超时，本次点击未发送”。最终 pass。
- r2：`bring_to_front` 4 次、`click` 6 次、`press_key` 2 次 30s 超时；`move_cursor` 3s；候选 9 次、前置超时 1 次。最终 pass。
- 对比上一轮：wall 595/618s → **626/601s**，基本持平；total tokens 536k/426k → 521k/441k。改善是“超时/前置失败被如实暴露”，不是消除驱动根因；`targetGone` 未触发（对话框在 500ms 检查时仍在列表）。
- 关键：`move_cursor timeout after 3000ms` 证明 per-call 超时已生效，单次动作不再因装饰性移动白等 30s。

### 19.3 t19：`win+r` 归零，但 r1 明显回归

- r1：71 steps / 70 inner / 652s / 2.95M total；`computer_click` 22、`computer_key` 26、`computer_type` 10、`screen_observe` 58；**零 `win+r`**，地址栏提示命中 7 次；没有 `computer_set_value`，最终仍 pass。
- r2：49 / 48 / 454s / 1.70M；`activate` 10、`click` 6、`key` 16、`type` 8、`set_value` 2；地址栏提示 3 次；`win+r` 零；`tabstate clear-eval removed=3`。
- 对比上一轮：r1 40→**70** inner（回归），r2 56→**48**（改善）；两轮仍 pass。`win` fail-closed 消除了 Start/Search 12 步绕路，但 r1 把探索成本转移到 Explorer 新建/重命名路径上；不能写“t19 已优化”。
- 题面/回执：t19 prompt 明确禁止 Win+R；地址栏 `SuggestionsList` 提示被模型读取（7/3 次）。

### 19.4 t05：`set_value` 新值回执 + 目录提示显著降本

- r1：10 inner / 86s / 129,803 total；`set_value` 2 次，**零 `computer_type`**；`另存为提示` 命中 2 次、`新值=` 1 次；oracle 含 `no stray out-ansi.txt in src=true`，没有先写错目录。
- r2：15 inner / 106s / 227,850；`set_value` 2 次、`type` 0；`另存为提示` 3 次、`新值=` 1 次；同样无 stray。
- 对比上一轮：21/13 inner、185/121s、0.39M/0.23M → **10/15 inner、86/106s、0.13M/0.23M**。r1 达到计划目标（10–12）；r2 略高于上一轮但仍远低于修复前 43。
- 关键：模型在 `set_value` 回执看到新值后不再回读；`另存为提示` 让 r1 直接填完整路径/确认目录，没有产生 `src\out-ansi.txt`。

### 19.5 结论

- P0 超时语义：**行为正确性提升**（嵌套超时/前置失败不再被吞，候选窗口与键盘回执可见），但 t20 驱动根因未消除，wall 基本持平。
- P0 win fail-closed：`win+r` 从每轮多次降为 **0**；t19 总成本未稳定下降（r1 回归、r2 改善），需继续观察。
- P0 另存为：t05 **10/15 inner、86/106s**，零 `type` 追加、零 `src` 残留；这是本轮最确定的收益。
- P1 地址栏提示/新值回执/clear-eval 均有轨迹命中；t19 r1 的 70 inner 是新的高方差样本，不作为“稳定通过”。

## 20. 2026-11-20 — 轨迹修复复跑（t20/t19/t05）

环境：Windows 11 x64，DPI 150%，dsh 0.2.2-rc.1，cua-driver 0.52.13；opencode-go/deepseek-v4.1-flash；交互式桌面，TabState backup/restore 成功（31 bins）。

### 20.1 汇总

| 运行 | verdict | steps / inner | wall | errors / unverified | input | output | cacheRead | total | timeout/budget |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| t20 r1 | **pass** | 30 / 27 | 595s | 5 / 6 | 27,501 | 9,471 | 499,712 | 536,684 | false / false |
| t20 r2 | **pass** | 28 / 25 | 618s | 7 / 2 | 17,164 | 6,302 | 402,176 | 425,642 | false / false |
| t19 r1 | **pass** | 41 / 40 | 387s | 0 / 11 | 47,350 | 7,121 | 1,166,976 | 1,221,447 | false / false |
| t19 r2 | **pass** | 60 / 56 | 595s | 2 / 15 | 65,036 | 12,592 | 2,336,896 | 2,424,636 | false / false |
| t05 r1 | **pass** | 22 / 21 | 185s | 0 / 7 | 21,348 | 4,320 | 346,624 | 385,860 | false / false |
| t05 r2 | **pass** | 17 / 13 | 121s | 0 / 4 | 14,606 | 2,079 | 218,240 | 234,925 | false / false |

- 全部 `dirty=false`、`noFinal=false`；t20/t19/t05 的 oracle 均通过（t20 `cancelled=1 confirmed=1 deleted=true`；t19 `target.txt` 内容精确 `NAV-OK`；t05 ANSI 无 BOM、含非 ASCII、内容匹配）。
- 命令：`node evals/headless-run.mjs --tasks t20|t19|t05 --repeats 2 --timeout-min 12 --patch evals/headless-patch.opencode.yml --report evals/headless-runs/fix-<task>.json`。

### 20.2 t20：超时仍在，但模型能按新回执改走键盘

- r1：2 次 `cua-driver click timeout after 30000ms`、1 次 `bring_to_front timeout`、1 次 `move_cursor timeout`、1 次 `press_key timeout`（合计 5 次 / 150.1s，占 549s 的 27.3%）；模型在 click 超时回执后 `screen_observe` 新顶层对话框，并用 `Escape`/`Tab`/`Enter` 完成两次选择，最终 pass。
- r2：3 次 click、2 次 bring_to_front、1 次 move_cursor、3 次 press_key 超时（合计 9 次 / 270.2s，占 610s 的 44.3%）；同样通过 `Escape`/`Tab`/`Enter`/`Space` 完成，最终 pass。
- 对照：修复前同任务第二轮 33 步、709s、无 final，按预算耗尽记 fail；本轮两轮均 25–27 inner、595/618s、有 final。超时次数并未消失（驱动/UIA 等待模态的根因仍在），但模型不再进入“像素/zoom/drag 10+ 步”死循环。
- 题面改动：允许 Tab/Enter/Escape 选择按钮；强调始终回到 `S4-T20-DIALOG`。

### 20.3 t19：两轮均 pass，r2 的 56 inner 不再撞预算

- r1：41 steps / 40 inner / 387s，0 工具错误；`set_value` 2 次（含完整路径），`computer_key` 的 `ctrl+l`/`enter` 正常。
- r2：60 steps / 56 inner / 595s，2 工具错误；仍出现 `win+r`：当前实现把它降级为单键 `win`，打开 Start/SearchHost（不是 CmdPal；CmdPal 只在候选列表中标记 `[shell]`，未被选中），随后 12 步绕路；最终用 Notepad 另存为写入 `target.txt`，oracle 精确内容通过。
- 对照：修复前 r2 为 56 inner、708s、无 final（预算耗尽）；本轮同为 56 inner 但 595s 完成，说明题面明确允许 Notepad 另存为后，模型不再在“Explorer 新建”上耗到预算边界。
- 注意：t19 的 pass 不证明 Explorer 新建路径；oracle 只验文件，provenance 仍在 Notes 中明确为 out of scope。

### 20.4 t05：`set_value` 覆盖生效，步数从 43 降到 21/13

- r1/r2 都只调用 `computer_set_value` 写文件名（len=12，`out-ansi.txt`），**零 `computer_type`**；oracle 的 ANSI/BOM/内容检查全部通过。
- 对照：修复前 r4 用 `computer_type` 追加路径，43 inner、431s、1.25M total；本轮 21/13 inner、185/121s、0.39M/0.23M total。直接原因是 `set_value` 的 ValuePattern 覆盖写入；当时回执仍显示旧值，模型多 observe 一次（本轮修复已改为“旧值→新值”回显，未复跑验证）。

### 20.5 结论

- P0（t20 题面、预填字段 set_value）与 P1（click/key 超时回执、menu 归一化、shell 过滤、runner 预算语义）在本轮真实模型样本中均有可观察收益：
  - t20 2/2 pass（修复前 1/2，且失败为预算耗尽）；
  - t19 2/2 pass（修复前 1/2，且失败为预算耗尽）；
  - t05 2/2 pass，步数显著下降。
- 未消除的边界：t20 的 30s 驱动超时仍会发生，单轮仍接近 10 分钟；t19 r2 仍有 56 inner / 2.4M total 的高方差。它们是驱动/任务复杂度问题，不是本轮回执/题面回归。

## 21. 2026-11-20 — P1/P2 测试收口

环境：Windows 11 x64，DPI 150%，dsh 0.2.2-rc.1，cua-driver 0.52.13；opencode-go/deepseek-v4.1-flash；默认 deepseek-official/deepseek-flash（本次 `QUOTA` 402）。

- **AC2 全量**：`node evals/verify-oracles.mjs` → **22/23 PASS + t13 SKIP**；0 FAIL/ENV/dirty（`evals/verify-runs/2026-11-19T17-19-58`）。
- **oracle mutation**：三批 7+6+6 = **19/19**；t04/t07 live GUI、t13 ac2:none 按原因 SKIP。所有变异产物被 oracle exit 1 拒绝；t18 变异 PDF 按精确路径删除。
- **probe-ops**：11 PASS + 1 BLOCKED。`computer_menu` 在自建 WinForms 原生 HMENU 上仍返回 `menu_path_unavailable` / `window_id ... invalid`，未伪造成 PASS。
- **probe-launch**：7/7。daemon `S-1-16-12288`，但 `app_launch('powershell.exe')` 子进程为 `S-1-16-8192`；驱动侧 alt+F4 关闭，无残留；基线窗口未动。旧“app_launch 子进程一律 High IL”断言按实测改写。
- **probe-modifier-drop**：5/5。Explorer Ctrl+drag 复制、普通 drag 移动、`GetAsyncKeyState` 与 private-drag 回执均无卡键。
- **probe-safety-runtime 13/13；probe-scroll 3/3**（已改为 `import.meta.url` 推导根目录，加 120s 自关 Timer 与子进程身份清理）。
- **真跑**：默认 overlay 在 t19/t20 第一步即 `QUOTA` 402（ENV，不是任务失败）；opencode overlay：t19 **pass 35 步**、t20 **pass 17 步**（首轮）；第二轮 t19 **fail 56 步**、t20 **fail 33 步**（方差样本）。t20 第二轮失败时 Confirm 模态未关，cleanup 曾记 dirty；已加“先关 owned 模态 + 精确 PID/start 兜底”，合成模态复测 cleanup dirty=false。
- **S2 图像真跑**：p01 **pass 6 步**、p02 **pass 11 步**、p03 **pass 8 步**（opencode text+image；oracle 分别命中 C2 / P02-7K9 / D3）。
- **轨迹细节**：逐轮 observe/action、错误、重复调用与模型行为见 [TRAJECTORY-ANALYSIS](TRAJECTORY-ANALYSIS.md) §11；本节只保留结果摘要。
- **TabState 事件**：首轮 opencode t19/t20 结束时，模型自开的测试 Notepad（`target.txt`，modified）阻止 restore；按精确 HWND/pid/start + 允许标签 `target.txt` 关闭并丢弃，`tabstate.ps1 restore` 恢复 28 个用户 bin。t19/t20 cleanup 已加 `Close-OrphanTestNotepads` 防复发。
- **CI**：ubuntu 加 `npm ci` + `npm test`；新增手动 Windows self-hosted workflow（`verify-runtime` exit 2 视为 ENV；可选 probes）。当时本地已提交、未推送；后续推送与 CI 结果见 §3。
- **AC6**：`headless-run` 落 `tokens`/`modelRoute`；`ac6-summary` 汇总 t01/t05 各 5 轮（opencode-go/deepseek-v4.1-flash）：
  - t01：5/5 pass；steps 中位 12 / p90 15（p90Unstable，n=5<8）；wall 114s；input 8,906 / output 2,119 / cacheRead 126,976 / total 145,003 / billable 10,731。
  - t05：5/5 pass；steps 中位 24 / p90 47（p90Unstable）；wall 224s；input 21,811 / output 3,182 / cacheRead 405,888 / total 430,881 / billable 24,993。
  - t11/t14/t15 的 5 轮未跑（成本/桌面时间），不把 t01/t05 的数字外推到长任务。

## 22. 2026-11-18

### 22.1 观察回执修复后的 t11/t12

环境：cua-driver 0.52.13、opencode-go / deepseek-v4.1-flash、dirty 桌面；`node evals/headless-run.mjs --tasks t11,t12 --repeats 1 --timeout-min 35 --patch evals/headless-patch.opencode.yml`。

| 任务 | 结果 | 步数 | 时长 | 工具错误 | unverified | oracle | 残留 |
|---|---|---:|---:|---:|---:|---|---|
| t11 Paint | pass | 70 | 1000s | 3 | 31 | 22/22 | `snapshot_expired` 1、`window_target_not_found` 1、保存后标题观察失败 2；`snapshot_mismatch` 0 |
| t12 PowerPoint | pass | 100 | 1781s | 3 | 44 | 13/13 | `snapshot_expired` 2、query 后 `snapshot_missing` 1、前台锁；`snapshot_mismatch` 0 |

- 22.1 之前同题面 capture-only：t11 76 步 pass（1224s、3 errors、24 unverified、oracle 22/22）；t12 98 步 pass（1378s、6 errors、44 unverified、oracle 13/13）。两条轨迹均无 `screenshot_context_missing`/`stale_element_token`。
- 回执修复的直接效果：native/vision 文本回显 `快照 s...；全局单例`；跨窗口旧 id 的 `snapshot_mismatch` 从 2 次降到 0。t12 的 1 次 query 后 `snapshot_missing` 是模型未读“旧动作快照已清除”提示，fail-closed 正常。

### 22.2 0.52.13 canary 探针

| 探针/检查 | 结果 |
|---|---|
| `verify-runtime` | 18/18（0.23.2 与 0.52.13） |
| `live-action.e2e` | 33/33（0.52.13） |
| `probe-driver-shape` | 默认 markdown/显式 elements、session 归属、capture-only 截图上下文均确认 |
| `probe-modifier` | `ok=true` / `dragModifierSupported=true`；0.52.13 原生 modifier drag delivered |
| `probe-combo-foreground` | blocker 前台时插件 `key()` 自动前台，Ctrl+V 到达 WinForms TextBox |
| `probe-private-drag` | 3/3；down/move/up 均读到 `Shift, Control`，drop 后无卡键 |
| `probe-from-zoom` | 请求 160×100 → 返回 224×140，图中心点击命中 |
| `probe-native-freshness` | WinForms 文本变化窗口未复现“AX 已变而 PNG 不变” |

### 22.3 其他任务

- t17 capture-only **29 步 pass**（A1 exact、0 假成功；2 errors 均为 1 步恢复）。
- t14 capture-only **76 步 pass**；**64 步 fail**（单元格全 false、图表 title/categories true；Paste 未落，非兼容错误）。
- t15 capture-only **55 步 pass / 52 步 fail**（fail 轮未用 Ctrl+click，文件未移动；非兼容错误）。
- 同轮 t11 **77 步 / capture-only 76 步**、t12 **112 步 / capture-only 98 步** 均有通过样本。

## 23. 2026-11-17

### 23.1 手势/画布/白底轮

| 任务 | 轮次 | 结果 | 步数 | 关键点 |
|---|---|---|---:|---|
| t15 | Ctrl+click 批量 | **3/3 pass** | 77/72/59 | 各 5 次 Ctrl+click；文件单选 `foreground=true`；无 Notepad/Photos 误开；dirty=false |
| t11 | 画布原点/线宽 | **3/3 pass** | 70/88/48 | UIA 画布 `(879,600) 800×600`；setup 固定三种形状 8px；activate + 焦点 click；app_launch=0 |
| t12 | 白底 seed + 直接输入 | **2/2 pass** | 140/169 | hash/1 页/16:9/Q1-Q3/三色柱全 true；40 分钟预算 |
| t14 | 旧题面 | **2/2 pass** | 141/71 | 24 格/barChart/标题/Sales/Month categories 全 true |
| t17 | 旧题面 | **2/2 pass** | 89/63 | A1 exact；三击句子 + Ctrl+C；测试 Firefox 标签单独 Ctrl+W |

### 23.2 第七轮（输入真实性与前台语义）

| 任务 | 结果 | 步数 | 关键点 |
|---|---|---|---:|
| t14 新题面 | **3/3 pass** | 59/41/57 | `typeCalls=1/1/2`、`clipboard=1`、seed unchanged、oracle 全 true |
| t17 新题面 | **3/3 pass** | 37/53/48 | `typeCalls=0`、`clipboard=1`、A1 exact、seed unchanged、用户 Firefox 无测试标签 |
| t15 回归 | pass | 85/67 | 8 文件/内容/旧路径全 true；第二轮 5 次 Ctrl+click 批量 |
| t12 回归 | pass | 152 | 1 页/16:9/Q1-Q3/三色柱全 true；1069s |
| t11 回归 | pass | 58 / 94 | forced drag 前置单次 58；全部指针前置单次 94；三色 ROI/coverage/precision 全绿 |
| t14/t17 指针回归 | pass | 42 / 42 | 去掉失败后重试未破坏路径 |

- `probe-combo-foreground`：blocker 前台时插件 `key()` 自动前台目标并把 `Ctrl+V` 送进 WinForms TextBox，文本 `S4-COMBO` 完整到达。
- `probe-private-drag`：3/3；真实插件 `computer_drag(modifier=["ctrl","shift"], dwell_ms=120)` → 持久 helper；WinForms down/move/up 均读到 `Shift, Control`，`sent=30`、`foregroundRestored=true`、无卡键。
- t14 r1 的 28 次 type 中 26 次被误报“未送达”，但 24 格全部写对；根因是 `background_delivery_failed` 被整段 JSON 子串误判为硬失败。改为词边界后消失。

### 23.3 ZCode CU 同机能力探针

方法：ZCode `computer-use` skill 要求 main agent only，由主会话直接执行；只验证关键原语，不是完整三题跑分。

| 任务 | 探针结果 |
|---|---|
| t15 Explorer | 返回 291 个元素；`click(alpha)` + `click(beta, modifiers:"ctrl")` 后状态栏“已选择 2 个项目 28 字节”；命令栏剪切 → 打开 docs → Ctrl+V 成功。inline 重命名一次 `type` 返回 “response lost”，需 observe 后继续。结论：Ctrl+click 批量多选可行 |
| t11 Paint | 返回 221 个元素，含画布 bounds `[879,600,800,600]`、矩形/椭圆/直线、红/靛蓝/黑；元素点击可选工具/颜色。坐标 drag 要求先 `get_app_state({include_screenshot:true})`；返回 frame 是 1280×800（不是 2560×1600），画布映射约 `[440,300,400,300]`；`[480,345]→[580,415]` 被接受但 Paint 状态无变化；Windows 无 `bring_to_front`/activation API。结论：ZCode CU 在 t11 同样无法稳定完成 |
| t12 PowerPoint | 返回 353 个元素；形状以 `Image "S4 Bar Q1/Q2/Q3"` 暴露并带 bounds；标题/副标题 value 可读；`形状填充/形状轮廓` SplitButton 可见。按元素名选中形状可行；surface reference 会 retired，需要重新 observe。文本/颜色/字号/居中仍是应用层成本 |

## 24. 2026-11-16

### 24.1 脏桌面首轮（t11-t17）

| 任务 | 结果 | 步数 | 备注 |
|---|---|---:|---|
| t13 论文下载 | pass | 19 | NeurIPS PDF SHA-256，cleanup removed=1 |
| t15 Explorer | pass | 112 | 能收敛但探索很长 |
| t16 本地表单 | pass | 17 | 本地 server result.json |
| t11 Paint | fail | 107 | 未保存输出 |
| t12 PPT | fail | 126 | 未保存输出 |
| t14/t17 | 仅 setup/cleanup | — | oracle 未跑 |

### 24.2 修复轮

- t11 显式题面 **84/77 步 pass**（app_launch=0、computer_activate 使用、12 drag）；旧题面 107/71 fail。
- t15 新题面 **3/3 pass**（177/146/89 步，仍高于旧 112）。
- t12 16:9 seed + 占位柱可打开/保存；25 min/190 步仅 title/subtitle、红/蓝柱、Q1 通过，仍高风险。

### 24.3 t01 / t05 / 离线

- t01 新题面 **5/5 pass**，steps 17/32/8/19/11（median 17），wall 98.0/278.5/69.2/129.8/81.0s；中间题面版本 4/5。
- t05 **3/3 pass**，steps 26/28/19，dirty=false，tabstate restored。
- 离线 **22 套 / 483 断言**；`observe.truth` 25、`schema.conformance` 45。
- query 只读回归：`snapshotId=null`、动作 `[snapshot_missing]`、差分/降噪不污染、全量观察后恢复。
- `verifyAfterAction` A/B：**10/10 pass**；t01 off 9/19/52 步、61.6/117.1/377.3s；auto 66/15/8 步、533.2/98.1/60.9s；t05 off 24/34、auto 22/26。auto 中位略优但有 533s 尾部、每轮多 2–12 次 click 复核；默认保持 `off`。
- 第二轮离线 **22 套 / 477 断言**；pack 38 文件；`key.xaml` 33、`action.echo` 30、`observe.truth` 20。
- 第三轮离线 **22 套 / 483 断言**；pack 39?（原文未单列）；t01 新题面 5/5。

### 24.4 WinUI 键鼠通道探针

| 组合 | 通道 | 实际效果 |
|---|---|---|
| Ctrl+A | `hotkey` background/foreground | 抛 `could not find a UIA AcceleratorKey`，无选择 |
| Ctrl+A | `press_key` + ctrl，background | 无选择，且把裸 `a` 插入正文（textLen 27→28） |
| Ctrl+A | `press_key` + ctrl，foreground | 选中全文（28/28） |
| Ctrl+A | 点“编辑”菜单 → 点“全选” | 选中全文（28/28），推荐回退 |
| Alt+F | `hotkey` background/foreground | 找不到 AcceleratorKey，菜单未打开 |
| Alt+F | `press_key` + alt，foreground | 文件菜单打开 |
| Alt+Tab | `hotkey` background/foreground | UIA 加速器 4s 超时，前台 HWND 不变 |
| Alt+Tab | `press_key` + alt，foreground | 前台切换（真实切走） |

- 结论：Ctrl+A 可靠回退是“点编辑菜单 → 全选”；Alt+F 只在 foreground `press_key` 可靠；Alt+Tab 优先用 `computer_activate`/`app_launch`。

## 25. 2026-11-15

### 25.1 runtime/pipeline 复盘

- t01 50 次调用（10 click / 14 key / 7 zoom / 1 set_value / 15 observe），约 6 分钟；8 次执行点击 × 5 段滑行 ≈ 40 次小段指针移动；另存为文件名框出现 `count:3` 三连击 + 8 次 BackSpace（`delivery_failed`/unverifiable）。
- Notepad 污染：同一窗口 8 个标签：2 个用户已修改文档 + 6 个测试文件；窗口标题无 `*`；旧 cleanup 会尝试 WM_CLOSE。
- 修复：`cacheSnapshot` 存点击空间；`resolveClickTarget` 检查 TTL；滑行目标不再偏移 `screenOrigin`；`deliveryFailure` + `settleAction` 统一 `ok:false`；L3 retry 失败不写“完成”；notFound/降级清快照策略；suspect 去重强制全量；Notepad `Get-NotepadTabs`/`Test-NotepadTabSet` + ExpectedTabs。
- 真机 t01 ×3：**0/3 执行，3/3 setup error（steps=0）**；seed 落进现有 Notepad 窗口（`owned=False`，含 2 个用户已修改标签 + 测试标签）；fail-closed 生效。
- CU 轨迹监控首个样本：443 events / 589.5s；34 observe / 39 action；53 `move_cursor` / 7257px；自动标记 repeat_action、observe_burst、repeat_observe。
- 监控下 t01：fail 76 steps / 8 errors / 15 unverified / timeout；轨迹显示 3 次重复 click、3 次连续 observe、另存为窗口重复 native+ax 观察。
- 修复后 t01：58 steps pass（4 err / 15 unverified / 354.2s；26 observe / 30 action；2 `move_cursor` / 248px）；42 steps pass（4 err / 12 unverified / 233.9s；19 observe / 22 action；0 `move_cursor`）；原地保存 31 steps pass（1 err / 8 unverified / 184.5s）。
- 原地保存 ×3：37/18/19 steps pass；err 1/0/1；unverified 12/4/4；273.4/121.7/104.2s；每次 1 `move_cursor` / 0px；无 timeout/dirty。
- `verify-oracles` 2026-11-15 18:40 复跑 **10/10 PASS**；tabstate restored。
- t01 P2 后 3x：2/3 pass（r1 9、r2 13 steps pass；r3 66 steps fail，内容不匹配）。
- t05 旧 Save As 失败样本：fail 50 steps / 2 err / 17 unverified / dirty；oracle 文件不存在。
- t01 观察真值轮 ×3：99/9/10 steps pass；oracle exact。
- t05 观察真值轮 ×3：26/28/19 steps pass；err 1/2/0；unverified 11/10/9；dirty=false。
- 输入回读/保存门禁离线 **458 断言**；`from_zoom` 真机探针 pass（请求 160×100 → 返回 224×140）。
- 第二轮离线 2026-11-16：22 套 / 477；第三轮 483；verify-runtime 17/17（当时）。

## 26. 2026-11-12

### 26.1 dsh 0.2.2-rc.1 headless 真机加载

```bash
dsh --profile headless --patch "<workspace>/_probe-win-cu-deepseek.yml" \
  --permission-mode read-only --approval-policy never \
  "只做只读验证：status / screen_observe / catalog / 隐藏 computer_wait"
```

| 检查 | 结果 |
|---|---|
| 会话 | `session-e1d8a603-...`，1 轮 5 步，`turn_end: completed` |
| 插件加载 | `computer_do(status)` → dispatcher；直接可见 `computer_do, screen_observe`；**当时 20 隐藏** |
| 真实观察 | `screen_observe()` → `Arknights.exe · 明日方舟`，pid 47912 / window 14354214，4 元素，快照 `s0000001f` |
| catalog | 20 个隐藏工具签名（当时） |
| 隐藏路由 | `computer_do({action:"call",tool:"computer_wait",args:{ms:50}})` → `[computer_wait] 已等待 50ms。` |
| prompt cache | `cacheReadTokens` 6528 → 6656 → 6912 → 7296；tools 列表稳定 |
| 安全边界 | 只读 observe + 纯等待；未调用 bash/文件工具 |

- headless 默认禁用 `credentials`；探针 patch 显式启用后可用。`OPENCODE_GO_API_KEY` 当时过期 401，使用默认 DeepSeek 通道。

### 26.2 eval oracle 双向验证

- `TEMP=C:\Windows\TEMP` 时 `Add-Type` 报找不到 `*.cs`，首次 0/10；把 `TEMP`/`TMP` 指到 `%LOCALAPPDATA%\Temp` 后 **10/10 PASS**（t01/t03/t04/t05/t06/t07/t09/t10/wa2/x1）。
- 判据：setup ok → oracle 空跑 fail → simulate pass ×2 → cleanup ok。

### 26.3 headless eval smoke

| 轮次 | 上限 | 结果 | 备注 |
|---|---:|---|---|
| Round 1（一次性 runner） | 8min | **3/4** | t01/t04/t07 pass；wa2 fail（57 调用，Archive） |
| Round 2（headless-run） | 10min | **4/4** | t01 41 调用/err 7/unverified 13；t04 23/0/10；t07 5/0/2；wa2 72/12/16（到点但 oracle pass） |

- 两轮合计 7/8；wa2 对时间预算敏感（8min fail → 10min pass）。
- Round 2 工具级：141 次调用，19 错误（13.5%），41 unverified（29.1%）。

### 26.4 dsh 0.2.2 兼容升级

| 检查 | 结果 |
|---|---|
| `computer_task` `startActivation` | headless 真机拉起子 agent；结构化 `OK`；回执写“同级能力” |
| API 形状 | 运行时扁平 spec；rc.2 无 `list()`，用 `getProvider` |
| vision 默认 | `deepseek-flash`；真机观察者返回视觉理解段 |
| native 附件限额 | `maxImageDimension`/`maxImagePixels` 纳入；compact 明确失败 |
| G1/G5 | scroll/drag 校验 `snapshot_id`；zoom `coordinateSpace` + `fromZoom` |
| PTC `run_code` | dispatcher / 20 hidden（当时） |
| PTC native | 图片作为 deferred context |
| PTC + task | `tools.computer_do` 拉起子 agent；直接 `tools.computer_task` 为 undefined |
| 离线 | 22 套 / 458；check 20/20；pack 37 文件（当时） |

## 27. 2026-11-09/10

- 离线 10 套 / 231 断言（当时）；新增 `action-bounds`、`dispatcher.test`、`package-manifest`；`delivery-chain` 改为真实 `cuaDeliver`。
- 语法 16/16；runtime 16/16（当时）；pack 31 文件（当时）。
- P0 修复：`type`/`key` 不再盲发 desktop；`scroll`/`drag` 透传 `window_id`；`suspected_noop` 终态失败；指定窗口未匹配 fail-closed；观察降噪完整指纹。
- 工具面：dispatcher 默认（2 可见/20 隐藏，当时）；hybrid（7/15，当时）；dynamic 删除。
- 缓存：稳定 dispatcher 重复 99.5%、首 tool_call 后 92.1%、第二次 85.4%；tools 变化首击 0–18%。

## 28. 2026-09-17

- 离线 7 套 / 148 断言；schema 20 工具 / 42 场景；config.plumbing 25。
- `live-action.e2e` **23/23**（唯一命名临时文件 + 标题匹配，不杀进程）。
- parity：observe/zoom 29 场景 `{value,render}` 逐字节一致；20 工具工具面 JSON 逐字节一致。
- `verify-oracles` **10/10**（首次 t04 因遗留计算器窗口失败，清理后通过）。
- 发现并修复：`scroll`/`drag` 把结构化拒绝当成功；`runAction`/`dedupInvalidate`/`taskCallCount` 死代码；schema 覆盖 13/20 → 20/20。
- v0.5.6 注解 tag；`main` 单分支。

## 29. 2026-09-16

- 离线 4 套 / 74 断言；19 工具 / 22 场景。
- `live-action.e2e` 3 轮 **30/30**（旧版设计）。
- 坐标标定：可控探针逐点最小二乘 **残差 ≤0.55px**；`computer_click(x,y)` = 窗口矩形相对物理像素；截图 == `list_windows.bounds` 1:1。
- 输入通道：经典 Win32（regedit `ctrl+f`）**3/3**；WinUI3（记事本）`hotkey` **5/5 失败**（UIA 加速器 4s 超时，#3908）。
- 驱动完整性（0.23.2 当时）：`cua-driver.exe` 清单 `requireAdministrator` → daemon 与 `app_launch` 子进程 High IL；非提权客户端清不掉（#3607）。0.52.13 的清单复核见 §3。
- eval 9 任务 + AC2 **9/9**（连跑 3 次一致）；冒烟 t07 pass。
- 客户端适配：严格输出校验、composer `Input.insertText`、页脚格式、新会话视图钉住。

## 30. 2026-09-06/07

- A6 密码窗口 **9/9**：结构标记注记 / guard 硬拒 / 普通框零误拒 / sidecar 时延 1.4–1.6s / zoom crop 元数据；发现并修复标记坐标系错误。
- 快照新鲜度 **4/4**：快照 id / 首写 confirmed+readback / 同快照二写一致性注记 / 密码框硬拒。
- A7 坐标语义六轮：驱动 0.23.2 文档契约与实测矛盾，screen/bounds-local/client-local 三假设均有反例 → 像素路径 best-effort。
- dsv4fv 通道：ax ✓；native ✓（attachments 端到端，首 token 0.9s / 116 tok/s / 缓存 74%）；vision 观察者半通（只出思考）；GLM 无 key 优雅降级。
- 上游反馈：#3576（密码投影）、#3586（树版本/条件请求）、#3587（干预信号）已提。

## 31. 2026-08-25 / 08-15

- 2026-08-25：`verify-runtime` **12/12**；12 工具注册（新增 `screen_zoom`）；AX 真实树；native text-only 拒绝；native image route PNG（1.06MB）attachments + `{type:"image"}`；zoom 区域 JPEG；vision 降级链；坐标语义；安全回归；结构化拒绝透传。
- 2026-08-15：macOS 初始验证；cua-driver headless / MCP 链路 / dsh-mcp-client 桥接；11 工具注册；备忘录“打开→点击→输入”闭环；TTL/白名单/危险词/密码保护；home 级 patch 安装与 HMR。此阶段危险词审批已在 0.4.0 删除，结论仅作历史。

## 32. 原始 run id 索引

- t11：`2026-11-16T10-45-11`（旧题面 71）、`11-09-17`（84）、`11-22-15`（r2 49）、`11-46-40`（77）
- t12：`12-10-08`（189）、`12-32-32`（160）、`13-37-29`（162）、`14-01-08`（178）、`14-29-56`（190）
- t15：`12-53-31`（r1/r2/r3）
- t14 旧题面：`2026-11-17T07-12-15`（141/71）；新题面：`10-14-28`（59）、`10-22-40`（41/57）
- t17 旧题面：`2026-11-17T07-39-05`（89/63）；新题面：`10-33-54`（37/53/48）
- 0.52.13 canary：t14 `18-20-17`（53）、`18-37-44`（64 fail：Sales series false）、`18-45-29`（51）、`20-19-28`（opencode 60）；t17 `18-25-41`（75）、`18-32-57`（37）、`20-32-44`（opencode 40）、`21-36-14`（post-fix 86）、`2026-11-18T06-35-51`（capture-only 29）、`06-43-40`（capture-only t14 r1 76）、`07-06-08`（capture-only t14 r2 64 fail）；t11 opencode `19-20-34`（77）；t15 opencode `19-37-43`（55）、`07-29-55`（capture-only 52 fail）；t12 opencode `19-51-11`（112）、`08-14-46`（capture-only t11 76 / t12 98）、`10-26-53`（回执修复后 t11 70 / t12 100）

## 34. 2026-11-22 PTC UIA pattern 探针（只读）

- 命令：`node evals/probe-uia-patterns.mjs --window <app> --max N`；只读 UIA 属性，不截图、不输入、不写仓库。
- 样本（元素数 / Scroll / Text / Invoke / ExpandCollapse / SelectionItem / Toggle / Value）：
  - ZCode（120）：1 / 12 / 53 / 22 / 0 / 2 / 1
  - Explorer 文件列表（80）：1 / 0 / 22 / 8 / 12 / 0 / 71
  - Firefox（250）：0 / 6 / 168 / 19 / 70 / 0 / 2
- 结论：ScrollPattern 存在于 Document/List 类控件但覆盖窄；TextPattern 存在于 Document/Combo/Text；Invoke/ExpandCollapse 覆盖较好，SelectionItem 在浏览器覆盖较好。第二轮优先做 UIA scroll/selectText 的窄实现，`performAction` 只映射已验证 patterns；其余继续 `CAPABILITY_UNAVAILABLE`。原始窗口内容未记录。

## 35. 证据边界

- 原始 report/trajectory 在 gitignored 的 `evals/headless-runs/`；本文件不提交截图/文档正文/模型原始 thinking。
- ZCode CU 探针是能力验证，不是完整 t11/t12/t15 的通过/失败统计。
- native 截图“陈旧”目前是轨迹观测 + 模型判断；`probe-native-freshness` 在 WinForms 文本变化窗口未复现。修复前不要写成已证实的普适 bug。
- t12 的 PowerPoint 行为来自本机 Office 16 / Windows 11 / 150% DPI，其他环境可能不同。
- 跨 provider 对比不是受控 A/B；桌面脏状态、模型采样和驱动 capture 行为都会影响步数。

## 36. 2026-11-23 PTC show/scroll native smoke

- `show`：对可见 Explorer 窗口调用 `showWindowNative`，返回 `ok:true, visible:true, minimized:false, foregroundChanged:false`；`SW_SHOWNOACTIVATE` 路径编译与执行成功。未对用户窗口做最小化/关闭操作。
- `scroll`：`tools/uia-scroll.ps1` 在 ZCode 文档点（`DeltaX=0/DeltaY=0`）找到 `ControlType.Document` 的 ScrollPattern；该目标 `verticalScrollable:false`，因此只验证了 pattern 查找/失败语义，没有实际滚动。可滚目标（Explorer 列表）当时被其他窗口覆盖，`point_not_in_target` 安全拒绝。
- 备注：一次独立脚本没有调用 client.stop，命令因 background helper 空闲 120s 才退出；不是 show 失败。后续 PTC smoke 的 `computer_cua.show` 返回 `dispatched:true, foregroundChanged:false`。仍不把它写成“所有应用通过”。

## 37. 2026-11-23 PTC `run_code` 真机 dogfood 与 Web preset gating

### 环境

- dsh **0.2.2-rc.5**；headless profile（`tool-executor-ptc` 启用、native executor 关闭）；模型 `opencode-go/deepseek-v4.1-flash`（声明 image 输入）。
- headless 状态报告驱动 **0.52.13 (modern)**；Web 临时实例的 `cua-driver --version` 探测 5s 超时，状态显示 `profile:unknown`，但 `check_permissions` 与 `computer_cua` 调用正常——按环境观测记录，不当作驱动通过。
- 测试窗口：自建 WinForms fixture（唯一标题 `S4-PTC-DOGFOOD-...`；`Input` Edit、`Submit`/`Minimize` Button、`ScrollArea` Panel、只读 `Status`）。使用 state 文件记录的精确 `hwnd/pid/processStart`；未触碰用户窗口。

### Headless `run_code` dogfood

- 命令形态：`dsh --profile headless --patch evals/headless-patch.opencode.yml --patch <temp>/ptc-headless.patch.yml --permission-mode read-only --approval-policy never --json "<prompt>"`；同时写 `DSH_CU_TRAJECTORY_FILE`。
- 结果：`run_code` 被真实调用，`ok:true`，**38/38 项检查通过**。
- 覆盖：`tools.computer_cua` 绑定；`computer_do status` 的 `PTC：on`；catalog 21 且不含 `computer_cua`；`connectCua` facade；capabilities（`platform:win32`、show/scroll/performAction/screenshot、`systemPointer:false`、driver 非空）；`getApp(pid)`/`getWindows`/`getWindow(hwnd)`；`getAccessibilityTree` 快照与元素 ID；`listActions`；`setValue`；`performAction(ValuePattern.SetValue)`（驱动 action 为 `set_value`）；`typeText`；`invoke(Submit)` 后通过只读 `Status` 值确认 `SUBMITTED:` effect；facade 截图 bytes + raw `data/attachment/coordinateSpace`（`image/png`，744×591，`sha256:` attachment）；`show`；`Minimize` 后 `show` 恢复；`computer_stop` → `OPERATION_LOCKED` → `computer_resume`；缺口/选项诊断。
- **scroll 未写成通过**：对 `ScrollArea` Pane 中心（窗口坐标 `(371,341)`，屏幕 `(3838,761)`）调用 `win.scroll`，返回 `CAPABILITY_UNAVAILABLE`（`uia-scroll.ps1` 未在该点找到 UIA ScrollPattern）。驱动元素表里 Pane 有 `scroll` action，但 helper 未命中；因此只记录 capability，不声称实际滚动。
- 轨迹：多次运行合计 75 条 `ptc_call`；覆盖 `getCapabilities/listApps/getApp/listWindows/getState/listActions/setValue/performAction/screenshot/show/scroll/click/typeText/invoke/...`；无 `params`/文本/base64；带 `app/windowId`/`origin`。
- 清理：`Close-TestAppWindow` 按精确 HWND 关闭并确认进程退出；未按进程名杀；无用户窗口操作。

### Web `agentPreset: ptc` gating

- 临时 profile `D:\dsh\profiles\ptc-web-test-<stamp>`：只含 base + web-app + 本插件 junction；临时 overlay 启用 `ptcBridge:on`、`agent-preset-registry` 的 `default:standard/selectedDefault:ptc`，并把 session/storage/attachment 根指到 temp；未修改用户 `web` profile，未调用 `settings/update`。
- 通过 dsh HTTP API（token→cookie；`session/create`/`prompt`/`wait`/`events`），未使用浏览器 UI。
- PTC 会话（显式 `agentPreset:'ptc'`）：`request/header.tools = ['run_code']`；`tool/ptc-dispatch` 中 `computer_do`、`computer_cua` 均 `isError:false`；`computer_do status` 含 `PTC：on`；`computer_cua.getCapabilities` 返回 `win32`，methods 含 `screenshot/show/scroll/performAction`。
- Standard 会话（显式 `agentPreset:'standard'`）：`request/header.tools` 含 `computer_do`/`screen_observe`，**不含 `computer_cua`、不含 `run_code`**。这是 `when` gating 的负例。
- 不传 `agentPreset` 的新会话解析为 `ptc`；两个会话 `pendingInput:[]`，无 question/approval 请求事件。
- 清理：只停自己启动的 server 子进程（精确 PID）；`cmd /c rmdir` 移除 junction（不 `/s`）；删除临时 profile/存储；repo 未被改动。

### 真机暴露并修复的问题

1. **`listActions` 输出 schema 不接受字符串数组**：`computer_cua` 的 `oneOf` 只允许对象数组，raw `listActions` 返回 `string[]` 被宿主判为 invalid output。已在 schema 增加 `{type:'array', items:{type:'string'}}`，并加离线 C9b。
2. **`performAction('ValuePattern.SetValue')` 与驱动 `set_value` 名称不匹配**：已加 canonical alias（`ValuePattern.SetValue`/`setValue`/`set_value`），并加离线 E29。
3. **`when` 在 `apply()` 时捕获 `agentPresets`，Web 组合 boot order 下服务未挂载**：`computer_cua` 退化为全局注册，Standard 会话可见。已改为在 `when` 激活时懒解析；无服务时仍保持 standalone 全局。离线 B18 + Web 真机负例通过。
4. **文档/注入 prompt 示例错误**：`connectCua` 第二参数改为 `{onText}`；`getWindows()[0]` 改为 `getWindow(windowId)`；核心方法列表补 show/scroll/performAction。
5. 测试 fixture 自身问题（非 bridge）：PowerShell `$input` 自动变量覆盖 TextBox；WinForms Label 未进入驱动元素表。已改为 `$inputBox` + 只读 `Status` TextBox。

### 边界

- 当次 WinForms 目标未证明实际滚动；后续 §38 在 WPF ScrollViewer 上证明实际移动，WinForms 仍按 capability 记录。
- §37 的 Web 只验证 preset gating + capabilities/status；§38 补全 Web action dogfood。
- §37 的 Web 驱动版本探测超时被 §38 的 5s→15s 重试恢复为 `0.52.13 (modern)`。
- 原始 stdout/轨迹/事件只在 `%TEMP%`，不入库。

## 38. 2026-11-23 PTC scroll/driver probe/Web 全动作闭合

### WinForms / WPF ScrollPattern census

- 自建 WinForms AutoScroll Panel（唯一标题，精确 HWND/PID）：PowerShell UIA 探针 `Scroll:0`，所有 pattern 均为 0；`uia-scroll.ps1` 的 `no_scroll_pattern` 是正确的能力诊断。驱动元素表虽报 Pane `scroll` action，但该 action 不等于 PowerShell UIA 可见的 `ScrollPattern`。
- 自建 WPF `ScrollViewer`（`AutomationProperties.Name/AutomationId='ScrollArea'`，200 行、宽 2400/高 4400，双滚动条）：`Scroll:1`，`ControlType.Pane`、`ClassName=ScrollViewer`、bounds `(461,345,818,574)`，`verticallyScrollable=true`、`horizontallyScrollable=true`，`VerticalViewSize≈8.3`、`HorizontalViewSize≈22`。

### `uia-scroll.ps1` 修复

- 身份：`WindowFromPoint` 顶层 root 必须等于目标 HWND 的 root；UIA root pid 校验。
- 发现：`FromPoint` + ControlView/RawView 祖先 + window-root subtree fallback；按请求轴筛选；候选按包含点的最小面积排序；扫描上限 5000/5s，输出 `scan.truncated`。
- 步进：去掉 `max(|dx|,|dy|)` 双轴重复；分别执行 `|deltaX|` 次水平、`|deltaY|` 次垂直。
- 验证：before/after `VerticalScrollPercent/HorizontalScrollPercent`；`moved:true|false|null`；`scroll_no_effect`、`scroll_unverified`、`scroll_partial`；payload 带 `axisMoved/percentBefore/percentAfter/attempted/role/name/source/diagnostics`。
- 直接 helper 验证：WPF 上 down 2 → percent 0→1.09、fixture offset 0→32（2×16）；up 2 → 0；顶部再 up → `ok:false, moved:false, code=scroll_no_effect`；多轴 `dx=-1,dy=-5` → hOffset +16、offset +80、`attempted=6`；水平到 100% 后 `dx=-1,dy=-1` → `scroll_partial`（h=false/v=true）。

### Headless PTC scroll 闭合（7/7）

- WPF fixture：`ScrollArea` 行 `[5] Pane "ScrollArea" @(411,332)`；PTC `win.scroll`：
  - down 5 → `dispatched:true, moved:true, attempted:5`，percent 0→1.9828，fixture offset 80；
  - up 5 → `moved:true`，percent→0；
  - 顶部再 up → `OPERATION_FAILED ... [scroll_no_effect]`；
  - 多轴 `deltaLinesX:-1, deltaLinesY:-5` → `moved:true, attempted:6`，percent h 0→0.8547、v 0→1.9828；fixture `offset=80, hOffset=16`。
- WinForms 目标仍只记 capability，不伪造滚动。

### Driver probe 重试与缓存守卫

- 手工冷/热：`cua-driver --version` 60ms/31ms；`status` 587ms/1261ms（0.52.13 daemon 已运行）。
- 临时 Web 实例首次 `--version` 仍出现 5000ms 超时；新重试逻辑第 2 次 15000ms 成功。Web `computer_do status` 显示 `0.52.13 (modern)`，`getCapabilities.driver={profile:'modern', pointerCapture:true, moveCursorScreen:true}`。
- `lib/driver/info.js` generation guard 防止重复 `apply()` 时迟到探测覆盖新结果；离线 C20–C24 覆盖 timeout→success、双 timeout、spawn 不重试、首次成功、generation race。

### Web 全动作 probe（`evals/probe-ptc-web.mjs`，25/25）

- 临时 profile + junction + HTTP API；Standard 会话 header 不含 `computer_cua`/`run_code`，含 `computer_do`/`screen_observe`。
- PTC 会话四阶段：
  - A：`run_code` / status `PTC：on` / catalog 21 / caps `win32` / driver modern / app+window/tree IDs。
  - B：`setValue`、`performAction(ValuePattern.SetValue)`、`typeText`、`invoke(Submit)`；fixture `SUBMITTED:WEB-BRAVOWEB-CHARLIE`，`submitCount=2`。
  - C：`getScreenshot({emit:true})` → 1060×919、60048B、`image/png`，`onImage` 回调；`tool/ptc-dispatch` 有 image block，`user/message`（`ptc-mode`）有同一 attachment（`sha256:15264b91…`）；`win.scroll` down/up/at-limit/multi-axis 与 headless 结果一致（percent 0→2.001→0；多轴 h 0→0.910、v 0→2.001，attempted 6）。
  - D：宿主按精确 HWND 最小化 fixture；PTC `show` 返回 `dispatched:true, foregroundChanged:false, effect:confirmed`，树恢复；stop→`OPERATION_LOCKED`→resume；selectText/paste/holdMs 诊断通过。
- fixture oracle：`offset=80`、`horizontalOffset=16`、`events=17`、`windowState=Normal`；无 approval/question，`pendingInput:[]`；无 write/edit/bash/pwsh 嵌套。
- 清理：fixture 精确 HWND 关闭、server 精确 PID 停止、junction `rmdir`（不递归）、profile/temp roots 删除；未按进程名杀。

### 边界

- WinForms/PowerShell 托管窗口对 PowerShell UIA 不暴露 pattern；该目标记 capability。
- `percent=-1`（provider 不支持百分比）→ `scroll_unverified`/`moved:null`，不是 pass。
- Web 全动作使用宿主最小化 + PTC `show`；未把 WPF 按钮 `Minimize` 的 invoke 当作 PTC API 缺口（headless WinForms 已覆盖 invoke Minimize）。
- 原始报告/事件/轨迹只在 `%TEMP%`，不入库。

## 39. 2026-11-23 0.6.0 发布前检查

- 版本口径：0.6.0 是 minor（新增公开契约面 `computer_cua`/`connectCua`、`autonomy` 配置族、relative 坐标；`subagents.realPointer` 默认收紧）；不是 patch，也不是 1.0.0。
- `npm run check`：907 项通过；`npm test`：33 套 / **1021 项** / 0 失败（实际 `✅` 计数，与 `tests/docs.facts.json` 一致）。
- `verify-runtime`：**18/18**（0.6.0 树、只读观察、真驱动 0.52.13）。
- `live-action.e2e 3`：**33/33**（3 轮；同一代码 `26c2103`，版本切换只改版本/文档字符串）；残留测试窗口按精确 HWND 关闭，未按进程名杀。
- `verify-oracles --stage S4`：**16/17 PASS + t13 SKIP**；`stage=all`：**40/41 PASS + t13 SKIP**（同一代码 `26c2103`；t13 真实网络 `ac2:none`）。
- `npm pack --dry-run --json`：**76 文件**、version `0.6.0`；含 `lib/ptc/`，不含 tests/evals/node_modules。

## 40. 2026-11-23 0.6.0 发布记录

- 发布提交 `1ad3b97`（`0.6.0 发布：PTC 对象桥接 L1/L2 与自治策略契约`）；注解 tag `v0.6.0` 已推送。
- `npm publish --access public` 返回 `+ dsh-win-computer-use@0.6.0`（76 文件，sha1 `e8f0c05b…`）；registry 约 12 分钟后可见（期间直查 `registry.npmjs.org` 为 404，非 npm 缓存）；`latest=0.6.0`，shasum 一致。
- web profile：`dsh plugin --profile web add dsh-win-computer-use@0.6.0` 成功；安装物 `0.6.0`，`--dump-config` 含插件块；备份 `dsh-win-computer-use.0.5.9-kept`。当前 3080 未监听，下次启动加载 0.6.0；会话内冒烟待做。

## 41. 2026-12-12 dsh 0.3.0-rc.1 兼容审计

- 宿主 `dsh 0.3.0-rc.1`，自带 `@deepseek-ai/dsh-tools 0.3.0-rc.1` / `schemastery 3.20.0`。插件原 peer `<0.3.0` 因 `0.3.0-rc.1 < 0.3.0` 被宿主兼容检查放行，但 API 已变。
- 差异：`ctx.tools.register(tool)` 去掉 `{ when }`；按 Agent 的工具改 `AgentToolRegistry` + `ctx.tools.include()`，在 `agent/created` 与 `session/event: agent-preset/selected` 时 `set(agent,names)`。`systemPrompt.section`、`attachments.saveImage/imageLimits`、`llm.resolveModelInfo/stream`、`subagents.startActivation` 保留。
- 修复：`installCuaTool()` 双路径（0.3 AgentToolRegistry / 0.2.2 when）；门控 B19-B24；PTC 160→166；离线 33 套 / **1027** / 0；`npm run check` **907**；`verify-runtime` **18/18**（0.3 依赖）。
- 0.3 Web 门控探针（临时 profile + junction，`ptcBridge:on`）：Standard header **35 工具**，`computer_do`/`screen_observe` 在、`computer_cua`/`run_code` 不在；PTC header 仅 `run_code`，系统提示工具类型声明含 `computer_cua`。
- 边界：模型端点 `127.0.0.1:7866` ECONNREFUSED，未执行真实 `run_code`；不把门控当动作 pass。PTC `run_code` 在 0.3 是 TypeScript REPL（无顶层 `return`、用 `inspect(...)`、无 `console`）；`evals/probe-ptc-web.mjs` 已按宿主版本自适应（0.3 用 `inspect` + `description`，0.2.2 用 `return`），但模型端点不可用，未在 0.3 复跑。

## 42. 2026-12-13 0.7.0 官方 CUA 兼容面（离线 + selectText 真机）

- 版本：0.7.0 minor；新增 PTC `actionSent`/`dispatchStatus`/`retry`/`foregroundChanged`、`useSystemInput`/`systemInput`、`launchApp`、`getActionSchema`、`holdMs`、`paste`、`selectText`、`changes.lines/showDiff`、`elements`；新增 `maxClickHoldMs`/`inputGapMs` 配置（32→34 键）。
- 实现要点：`ACTION_META` symbol 挂在 `settleAction` 返回值上，`runGuarded` spread 保留、宿主 JSON/schema 忽略；`humanClick` 三条路径统一写 `hold_ms`，native-dialog/原生 Button/实验后台输入路径拒绝 hold；`uia-text.ps1` 固定 argv + base64 文本；`background-input.ps1` 增加 `GetLastInputInfo`/`inputIdleMs`。
- 离线：`npm test` 33 套 / **1060** / 0 失败；`npm run check` **907**；`verify-runtime` **18/18**；`npm pack --dry-run --json` **77 文件**、version 0.7.0、含 `tools/uia-text.ps1`、不含 tests/evals/node_modules。
- 专项：`ptc.test.mjs` 185（含 `actionSent/retry`、launchApp、getActionSchema、paste、selectText 成功/缺口矩阵、text runner fake spawn）；`observe.dedup` 19（diff full/false）；`human.click` 26（hold_ms 透传/上限/驱动 clickHold=false 拒绝）；`policy.test` 46（aumid:/path:）；`background-input` 60（inputIdleMs/USER_ACTIVE）；`driver.capabilities` 27（clickHold 学习/已知版本 false）。
- 未做 live：`paste` 实际粘贴、`inputGap` 真实键鼠空闲；需在空闲桌面与可用模型端点复跑，不以桩结果冒充 pass。
- selectText 真机（2026-12-14，自建 WPF TextBox fixture，标题 `CUA-TEXT-FIXTURE`、精确 HWND 27987984 / PID 40524，文本 `alpha beta gamma delta`）：`uia-text.ps1` 首轮 `text` 成功（selectedText=`beta`），但 `prefix/suffix` 与 `cursor_before/after` 因 PowerShell 5.1 未加载 `UIAutomationTypes` 且枚举命名空间错误而失败（`找不到类型 [System.Windows.Automation.TextPatternRangeEndpoint]`）。
- 修复：`uia-text.ps1` 增加 `Add-Type -AssemblyName UIAutomationTypes`，枚举改为 `System.Windows.Automation.Text.TextPatternRangeEndpoint` / `System.Windows.Automation.Text.TextUnit`；复跑：`text=beta`、`prefix/suffix=gamma`、`cursor_before/after` 均 `ok:true`（selectedText 空，符合光标语义）、`nosuch` → `text_not_found`。可复用探针 `evals/probe-uia-text.mjs`：**8/8 PASS**。
- `hold_ms` 真机（2026-12-14，同一 fixture 直接走真实 `cua-driver 0.52.13`）：`click` 返回结构化拒绝 `invalid_arguments`，message 明确列出 accepted 参数且不含 `hold_ms`。据此 `capabilitiesFor` 对已知版本设 `clickHold=false`，`humanClick` 在发送前返回 `[click_hold_unavailable]`（PTC `CAPABILITY_OPTION_UNAVAILABLE`）；不再声称按住可用。该测试未发送点击，fixture 后按精确 HWND 关闭。
- 清理：仅向精确 HWND 27987984 发 `WM_CLOSE`，fixture 进程 40524 正常退出；未按进程名杀、未触碰用户窗口。

## 43. 2026-12-14 `surfaceMode=expand` 动态展开面（离线实现；真机/缓存待做）

- 规划落地：`surfaceMode` 新增 opt-in 取值 `expand`（仅 dsh 0.3；默认仍 `dispatcher`，不新增配置键，工具定义总数仍 23）。
- 实现：`lib/dispatcher.js` 增加 `EXPAND_GROUPS`（`observe`1 / `actions`9 / `apps`3 / `verify`2 / `ops`5 / `task`1，互斥覆盖 21 个隐藏工具）、`expandToolsForGroups`、`resolveExpandGroups`、`hiddenToolsFor`。`index.js` 在 `expand` 模式把 23 个原生 `defineTool` 定义注册进一个 `AgentToolRegistry` 并 `ctx.tools.include()`，用闭包 `WeakMap<Agent, Set<group>>` 保存 per-Agent 展开状态；`agent/created`、`session/event: agent-preset/selected`、`agents.list()` 同步初始/恢复折叠集。`computer_do` 仅在 `expand` 模式暴露 `action:"expand"` + `groups` 枚举；`status` 返回 `surface=expand`/`groups`/仍隐藏清单，`catalog`/`call` 按当前 Agent 可见集计算；回执返回 `addedTools`/`effective` 并明确“下一条模型请求生效、当前步骤 `UNKNOWN_TOOL`”。展开工具与 `toolDefinitions()` 是同一批包装对象；非 Agent 调用 `expand` 被拒；首期无自动回落/回收。
- 兼容：0.2.2 缺少 `AgentToolRegistry`/`ctx.tools.include`/`agents` 服务时记录 warning 并降级为 `dispatcher`（`status` 文本附降级提示、schema 回到稳定 dispatcher 面）；不复活旧 `surface.js` 的全局兜底。PTC `computer_cua` 注册表与 expand 注册表共存（离线验证两套 `AgentToolRegistry` 均 include、PTC/Standard 可见集互不污染）。
- 离线测试：新增 `tests/dynamic-surface.test.mjs` **71 项**（使用真实 `@deepseek-ai/dsh-tools/pipeline` 的 `AgentToolRegistry`/`ToolStep` + 假 events/agents）；`npm test` **34 套 / 1131 项 / 0 失败**；`npm run check` **907 项**（语法 62/62）；`npm pack --dry-run --json` **78 文件**（新测试不进包）。
- 未完成（不得写成 pass）：真实 dsh 0.3.0-rc.1/rc.2 进程内的 `request/header`、`developer/message tool-addition/headerSeq`、`Session.toolHistory()` 重启/fork 投影、PTC preset `run_code` 下一步 SDK 绑定探针；以及 `deepseek-flash`（`addition-only`）/`deepseek-v4-pro`（无 `toolUpdate`）上的真机缓存与成本实验。因此 `expand` 保持实验 opt-in，默认仍 `dispatcher`；详见 [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md) §5。

## 44. 2026-12-14 结构收敛实施（阶段 0/1/2/4 + 阶段 3 部分；离线）

- 依据：[STRUCTURE-REVIEW](STRUCTURE-REVIEW.md)；范围：P0 正确性修复、sidecar/foreground/capture 去重、toolCatalog/surface-expand/结构化错误、per-Agent RuntimeState；未改默认 `surfaceMode`，未改 PTC 业务语义，未 push/tag/publish。
- P0：`launch_path`/`launchArgsFor` 修复 PTC 启动策略绕过（policy P27-P28、ptc E31/E32b-E32e）；guarded subagent 检查前置与 per-Agent 批准缓存（policy P29-P31）；`apply()` 清快照/身份缓存与 `DEDUP_STATE` 上限 64（observe.dedup R1-R3）；inputGap 收口 click/type/key/scroll/drag/activate/hover real/launch 前置（background-input J1-J9）；CONFIGURATION/AUTONOMY 漂移修正 + `docs:check` 16 项（新增 `METHOD_SUPPORT` core 状态断言）。
- 去重：新增 `lib/sidecar.js`（one-shot `runSidecarJson` + persistent `createPersistentSidecar`），迁移 nativeDialogs/nativeMenus/nativeButtonTrigger/passwordScan/ptc.native/backgroundInput/privateDrag；新增 `tests/sidecar.test.mjs` 17 项（超时/非零/坏 JSON/缺脚本/UTF-8/`DSH_POWERSHELL`/冷启动/空闲退出）；抽出 `lib/classify.js`/`lib/foreground.js`/`lib/capture.js`，`cuaDeliver` preflight/escalate 与 pointer capture 预取共用实现。
- 目录/错误/展开：新增 `lib/toolCatalog.js` 派生 dispatcher/guard/policy/driver 集合（`tests/tool-catalog.test.mjs` 6 项）；`lib/surface-expand.js` 抽出 expand 状态机，默认模式 `computer_do` 输出 schema 不再含 expand 字段，`supportsAgentScopedTools` 放宽为 `AgentToolRegistry + include + on`；`lib/actionMeta.js` 破 receipt/trajectory/cua 环；`receiptToPtcError` 优先 `meta.code`，`trajectory.errorFlags` 读结构化 meta。
- 运行时状态：新增 `lib/runtimeState.js`（`WeakMap<Agent, RuntimeState>` + AsyncLocalStorage），snapshot/inputGuards/dedup/observeHistory/lastZoom/appIdentityCache/accessCache/loopGuard/taskCalls 迁入；`wrap`/`wrapPtc` 绑定运行时，`apply()` 一次 `resetRuntimeState()`；新增 `tests/runtime-state.test.mjs` 7 项（两个 Agent 交替观察不同窗口/动作不串窗、快照 id 隔离、预算字段隔离、apply 重载清空旧快照）。
- 门禁：`npm test` **37 套 / 1182 项 / 0 失败**；`npm run check` **907 项**（语法 **71/71**）；`npm run docs:check` **16 项**；`npm pack --dry-run --json` **88 文件**（新增 9 个 lib 模块，无 tests/evals）；配置键仍 34、工具仍 23。
- 未完成（不得写成已验收）：阶段 3 的 `observe.js`/`ptc/protocol.js`/`ptc/tool.js`/`index.js` 全量拆分；真实 dsh 0.3 进程 `tool-addition`/缓存实验；`paste`/`inputGap` 真机 live。

## 45. 2026-12-14 结构收敛阶段 3（大文件按域拆分；离线）

- 依据：[STRUCTURE-REVIEW](STRUCTURE-REVIEW.md) §9.1；本轮继续完成阶段 3 剩余拆分（未改默认行为/工具面语义；未 push/tag/publish）。
- `observe.js` 拆出 `lib/observe/format.js`（角色/字符串/几何/renderLine）、`target.js`（选窗/排序/别名/覆盖层与 shell 过滤）、`diff.js`（差分/降噪/身份缓存）、`render.js`（元素映射/文本渲染）；`screenZoom` 因与 `screenObserve` 共享降级链保留在 observe.js 编排。
- `ptc/protocol.js`：`validateRequest` switch 改为 `VALIDATORS` 表驱动，逐方法校验体保持一致。
- `ptc/tool.js` 1,110 行拆为 `tool-core.js`（231）、`tool-app.js`（217）、`tool-interact.js`（485）、`tool-support.js`（104），`tool.js` 139 行组合 + dispatch；`lib/authorize.js` 统一 runGuarded 与 PTC native 授权。
- `index.js` 1,638 行拆出 `lib/config.js`（Config + normalizeConfig）、`lib/tool-defs/{shared,observe,actions,task,ops,meta}.js`、`lib/pipeline.js`（runGuarded/wrap/wrapPtc），组合根降到 **314 行**；`tests/config.plumbing.mjs`、`tests/docs.check.mjs`、`tests/tool-catalog.test.mjs`、`tests/posture.smoke.mjs` 适配新文件位置并保留原断言（posture E1/E2 恢复）。
- 门禁：`npm test` **37 套 / 1182 项 / 0 失败**；`npm run check` **907 项**（语法 **88/88**）；`docs:check` **16 项**；`npm pack --dry-run --json` **105 文件**（新增 17 个 lib 模块；无 tests/evals）。
- 未完成：真实 dsh 0.3 host `tool-addition`/缓存实验、`paste`/`inputGap` 真机 live；observe zoom 未独立成 `observe/zoom.js`（因共享降级链）。

## 46. 2026-12-14 `surfaceMode=expand` 真实 dsh 0.3.0-rc.1 host 集成探针（mock provider；缓存未测）

- 目的：补 [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md) §5.2 的核心宿主契约证据；不涉及真实模型/缓存（§5.3 仍未完成）。
- 环境：本机 `dsh 0.3.0-rc.1`（`~/.dsh` 未被修改）；临时 `DSH_HOME` + 临时 profile（bundles `@deepseek-ai/dsh-base`/`@deepseek-ai/dsh-headless`，profile `node_modules/dsh-win-computer-use` junction 到当前工作树 0.7.0）；overlay 插入插件 `surfaceMode: expand` 并启用 `llm-pi-ai` 的 `mock` provider（`api: openai-completions`，`baseURL` 指向本地 127.0.0.1 临时 HTTP 服务，mock 模型 `input:[text]`）；`--permission-mode read-only --approval-policy never --json` 运行；不触碰真实桌面/用户数据/密钥。
- 过程（脚本化 SSE 响应，记录 host 发来的 `/chat/completions` 请求 `tools` 列表与 JSONL `tool_result`）：
  1. 初始 agent 请求：`tools` 25 个（host 基础工具 + `computer_do` + `screen_observe`），**不含** `screen_zoom`。
  2. 同一 assistant step 发出 `computer_do({action:"expand",groups:["observe"]})` 和 `screen_zoom({window_id:999999,...})`：expand `tool_result` completed，文本“已展开分组：observe（本次新增 1 个：screen_zoom）…”；同一步 `screen_zoom` 返回 `status:"error"`、`error:{name:"ToolNotFoundError",code:"UNKNOWN_TOOL"}`。
  3. 下一步 agent 请求：`tools` 26 个，包含 `screen_zoom`；脚本让模型直接调用 `screen_zoom`，它进入插件实现并返回 `[model_image_unsupported] screen_zoom 需要当前对话模型支持图片输入…`（非 `UNKNOWN_TOOL`；因 mock 模型只声明 text 输入）。
- 结论：真实 dsh 0.3.0-rc.1 宿主下，`expand` 的 `AgentToolRegistry` 工具追加在下一步请求生效、同一步不存在、下一步可直接解析执行；与离线契约一致。
- 边界与未完成：mock provider 仅验证宿主工具协议，**不证明真实模型行为/缓存收益**；`Session.toolHistory()` 重启/fork 投影、PTC preset `run_code` 下一步 SDK 绑定、0.2.2 真实宿主降级、0.3.0-rc.2（本机未安装）未测。缓存实验所需本地代理 `127.0.0.1:7866` 当前连接被拒（ECONNREFUSED），真实模型缓存测量未执行，保持 ENV/未验证，不写成 pass。
- 清理：临时 `DSH_HOME`/overlay/mock server 均在脚本退出时关闭/删除；无测量产物入库。

## 47. 2026-12-15 剩余真机验证：toolHistory 重启/fork、PTC 下一步 SDK、0.2.2 降级、paste/inputGap live

- 环境：Windows 11 x64；宿主全局 `dsh 0.3.0-rc.1`（未改动）；隔离临时安装 `dsh 0.2.2-rc.5` 仅用于降级探针（完成后删除）；`cua-driver 0.52.13`；Node 24.22.3（探针运行环境）；PowerShell 5.1 / `tools/background-input.ps1`。所有宿主探针使用临时 `DSH_HOME` + 临时 profile + 当前工作树 `dsh-win-computer-use` junction + 本地 127.0.0.1 脚本化 OpenAI-completions mock provider；不读写 `~/.dsh`，不打印/存储密钥，不访问真实模型或外网。
- 新增可复现探针（不进入 npm 包，不落测量产物）：
  - `evals/lib/host-probe.mjs`：临时宿主/profile/overlay、本地 mock SSE provider、headless/Web RPC、临时 `toolHistory` 探针插件；
  - `evals/probe-expand-host.mjs`：`--mode restart|fork|ptc|downgrade`；
  - `evals/probe-ptc-live.mjs`：`--case paste|inputgap`（自建 WPF fixture，真实 cua-driver / `background-input.ps1`）。
- 结果（下列均为脚本化 mock provider / 自建 fixture，不是真实模型或真实用户窗口）：
  1. **toolHistory 重启**（`node evals/probe-expand-host.mjs --mode restart`，**12/12 PASS**）：
     - headless 首轮：初始 agent 请求 25 工具（`computer_do`/`screen_observe` 在、无 `screen_zoom`）；expand observe 后下一步请求 26 工具含 `screen_zoom`；expand 回执“已展开分组：observe（本次新增 1 个：screen_zoom）”。
     - 探针插件观察到 `request/header` 变化与 `developer/message` 的 addition：`toolHistory()` 在首轮完成后记录遗留基线 25 + `updates[].additions=["screen_zoom"]`（同一 messageId）。
     - 进程退出后 `--session-id` 重启：`agent/created`（source=`resume`）读取 `Session.toolHistory()` 成功重建 `tools=25` + 同一 messageId 的 addition `screen_zoom`，无 `SESSION_STATE_UNREGISTERED` 等错误；恢复后下一步请求回到折叠态 25 工具（per-Agent 展开状态随进程重置），记录 tool-removal developer message（`additions:[]`），历史 addition 仍保留；最终答案 `RESUME-TURN-DONE`。
  2. **toolHistory fork**（`--mode fork`，**10/10 PASS**）：
     - 临时 Web profile（standard preset）基线 34 工具（Web 内置工具集）→ expand 后父请求 35 工具含 `screen_zoom`；父 `toolHistory()` 含 `screen_zoom` addition。
     - 真实 RPC `session/fork` 返回子会话；子 `agent/created`（source=`startup`）的 `toolHistory()` 继承 `tools=34` + 父 addition `screen_zoom`；子首请求 header 为 34 工具（独立折叠，不继承父展开状态），`developer/message` 继承事件存在。
     - 父会话日志末 seq 前后均为 26（未被 fork/子轮次修改）；子轮次最终答案包含 `CHILD-DONE`。
  3. **PTC preset `run_code` 下一步 SDK**（`--mode ptc`，**8/8 PASS**）：
     - 临时 Web profile（`surfaceMode: expand` + `ptcBridge:on`），PTC session 根 `request/header` 仅 `["run_code"]`；mock 的 3 个 agent 请求均只看到 1 个根工具 `run_code`。
     - step 1 `run_code` 调用 `tools.computer_do({action:"expand",groups:["observe"]})`：回执 `ok:true`、`addedTools:["screen_zoom"]`、`effective:"next-step"`；同一步 `typeof tools.screen_zoom === "undefined"`（回执提示当前步骤直接调用会 UNKNOWN_TOOL）。
     - step 2 `run_code`：`typeof tools.screen_zoom === "function"`，调用 `tools.screen_zoom({window_id:999999})` 进入插件实现并返回 `[model_image_unsupported] screen_zoom 需要当前对话模型支持图片输入（原生直读）…`（不是宿主 `UNKNOWN_TOOL`）；`tool/ptc-dispatch` 事件记录 `computer_do`、`screen_zoom`；最终 `PTC-DONE`。
  4. **dsh 0.2.2 真实宿主降级**（隔离安装 `0.2.2-rc.5`，`--mode downgrade`，**8/8 PASS**）：
     - overlay 显式配置 `surfaceMode: expand`；宿主进程退出 0；`computer_do status` 返回 `当前：dispatcher 模式（直接可见：computer_do, screen_observe；隐藏 21 个...）` + `提示：surfaceMode=expand 需要 dsh 0.3 的 AgentToolRegistry + ctx.tools.include + ctx.on 事件；当前宿主缺少这些能力，已降级为 dispatcher 稳定面。`
     - `computer_do` 的真实请求 schema：`action.enum=["call","catalog","status"]`，无 `groups`、无 `expand`；首请求工具数 25；最终 `DOWNGRADE-DONE`。
  5. **paste 真机 live**（`node evals/probe-ptc-live.mjs --case paste`，**8/8 PASS**）：
     - 自建 WPF fixture（TextBox 初值 `SEED`，唯一标题，精确 PID/HWND，仅按精确 HWND 关闭）；真实 cua-driver；`ptcBridge:on`。
     - `computer_cua({method:"paste",params:{appHandle:"pid:<pid>",windowId:<hwnd>,text:"LIVE-PASTE-<stamp>"}})` 返回 `dispatched:true, clipboardOverwritten:true, actionSent:true, dispatchStatus:"possibly_sent", retry:"reobserve", effect:"unverifiable", delivery:"foreground", suspectedNoop:false, foregroundChanged:null`；TextBox 读回 `LIVE-PASTE-…SEED`（含标记），剪贴板读回含该标记。
     - `format:"html"` 返回 `CAPABILITY_OPTION_UNAVAILABLE`，剪贴板与 TextBox 文本保持不变；`clipboardOverwritten` 副作用如实声明，探针运行前保存纯文本剪贴板并在结束后恢复（本机原剪贴板有文本，恢复成功；非文本剪贴板无法由 text-only 接口恢复的边界保留）。
  6. **inputGap 真机 live**（`--case inputgap`，**8/8 PASS**）：
     - 同一 WPF fixture 的 `ClickMe` Button（`screen_observe` 找到 index=8 按钮）；`inputGapMs:3000`、`actionGuard:"off"`。
     - `tools/background-input.ps1` 探针读到初始 `inputIdleMs=20735`；受控注入一次无害 F24 键后 `inputIdleMs=156`（合成输入确实刷新 `GetLastInputInfo`）。
     - 紧随其后的 `computer_click(element=8,foreground:true)` 返回失败回执 `✗ [USER_ACTIVE] 最近键鼠输入 2109ms < 要求 3000ms；本次未发送点击。请先停止键鼠或等待用户；不要连续重试。`；fixture `clicks=0`（未投递）。
     - 等待空闲到 `inputIdleMs=3109 >= 3000` 后再次前台点击成功，fixture `clicks=1`（结果 `effect:unverifiable` 但按钮点击计数独立证明已送达）。`GetLastInputInfo` 不是安全边界的既有说明不变。
  7. **真实模型缓存/成本实验**：2026-12-15 复核 `fetch("http://127.0.0.1:7866/v1/models")` → `ENV: ECONNREFUSED`；§5.3 全部保持 ENV/未验证，不写成 pass。`surfaceMode=expand` 默认仍为 `dispatcher`；未测 `deepseek-flash`/`deepseek-v4-pro` 的真实缓存命中/成本。
  8. **0.3.0-rc.2**：本机未安装，按用户决定暂缓，未测；本报告中的 0.3 结论仅来自本机 `0.3.0-rc.1`。
- 清理：临时 `DSH_HOME`/profile/overlay/mock HTTP server/WPF fixture 均由探针 `finally` 清理；WPF fixture 仅按精确 HWND `WM_CLOSE`/精确子进程 PID 收尾；无进程名杀、无用户窗口操作、无测量产物入库；未 commit/push/publish。

## 48. 2026-12-15 当前工作树发布前检查补齐（verify-runtime / live-action / S4 oracle）

- 目的：在 2026-12-15 的 0.7.0 未提交工作树上复跑 `PUBLISH.md §3` 的发布前检查项；不改代码、不提交/推送/发布。
- **真驱动运行时**：`node verify-runtime.mjs` → **18/18 通过**（exit 0；只读观察当前桌面，screen_observe/native/zoom/vision 降级/dispatcher 路由/坐标一致性均通过）。
- **真桌面动作闭环**：`node tests/live-action.e2e.mjs 3` → **33/33 步通过，0 失败**（3 轮 Notepad `LIVE-E2E-871007.txt` observe/type/UIA readback/verify/clipboard/wait；`app_launch` 真机路径通过）。脚本按既有约定不杀进程、不关窗口；收尾时枚举两个测试标签（`无标题` 与 `LIVE-E2E-871007.txt`，均 `未修改`、无其它标签），仅按精确 HWND 用 UIA `WindowPattern.Close` 关闭；复核 `notepad_count=0`。未触碰用户其它窗口。
- **S4 oracle 验证**：`node evals/verify-oracles.mjs --stage S4` →
  - `verify-oracles: 14/17 PASS + 2 ENV tasks=17 variants=1 stage=S4`（exit 0）；`t13` 仍按预期 `SKIP`（真实网络、ac2:none）。
  - **ENV 1：t12** — `setup=false`，`PowerPoint/browser unavailable: new app window not found (existing window was not touched)`（未触碰既有窗口；cleanup=true）。
  - **ENV 2：combo01** — setup 成功（Excel/PowerPoint/Chrome fixture），`simulate` 因 PowerPoint 弹出既有“文档恢复”面板（恢复列表含用户文件 `测距系统长期稳定性与工业化可靠性.pptx`）而无法关闭 setup PowerPoint 窗口；`cleanup` 记录 `test PowerPoint window left open`（`summary.pptx - PowerPoint`）与 `sentinel closed=true`。这是测试环境遇到用户 PowerPoint 文档恢复状态，不是插件动作断言失败；未关闭/未修改该 PowerPoint 或恢复文档，留给用户手动处理恢复提示。
  - tabstate：S4 运行前 `tabstate backup ... moved=49`，运行结束时 `_tabstate-active.json` 已不存在（restore 正常完成）；Notepad 无残留进程。
  - 因上述 PowerPoint 文档恢复对话框属于用户状态，未继续运行全量 41 任务 oracle（避免进一步触碰 Office/恢复文档）；不能把本次 S4 写成历史基线 `16/17 PASS + t13 SKIP`，也不能写成全量通过。
- **真实模型代理**：再次 `fetch("http://127.0.0.1:7866/v1/models")` → `ENV: ECONNREFUSED`；§5.3 真实模型缓存/成本实验仍未执行。
- 结论边界：当前工作树离线/语法/文档门禁、`verify-runtime` 18/18、`live-action` 33/33 已通过；发布门禁仍未闭合的项为：(a) §5.3 真实模型缓存/成本实验 ENV；(b) S4 oracle 因本机 PowerPoint 文档恢复状态出现 2 ENV，且全量 oracle 未跑；(c) 工作树未提交（发布物必须是干净提交）。0.3.0-rc.2 按用户决定暂缓。

## 49. 2026-12-15 真实模型缓存/成本实验（opencode-go/deepseek-v4.1-flash）

- 背景：原计划通过本机 OmniGate 代理 `127.0.0.1:7866` 访问 DeepSeek 官方路由，但该端口持续 `ECONNREFUSED`。按用户明确指令，真实模型实验改用 `opencode-go/deepseek-v4.1-flash`，API key 运行时从 `~/.zcode/v2/provider_config.json` 的 `opencode go 6649` 规则读取（仅注入子进程 env `OPENCODE_GO_API_KEY`；不打印、不落盘、不入库；未把 key 写入任何仓库文件）。`config.json` 中的 3 个 67 字符 opencode key 实测 `/models` 返回 401，未使用；`provider_config.json` 的 51 字符 key 实测 200 且模型列表含 `deepseek-v4.1-flash`。
- 探针：新增 `evals/probe-cache-ab.mjs`（不进入 npm 包；报告写入已 gitignore 的 `evals/headless-runs/cache-ab/`）。每轮新建自建 WPF fixture（固定窗口标题 `CUA-CACHE-AB-FIXTURE`，Input/Submit/Status 三个控件，状态文件由 fixture 写入），固定 prompt（363 字符，目标文本 `CUA-TARGET-7K2`，只允许桌面工具，expand 模式按要求先展开 `actions` 分组），经临时隔离 `DSH_HOME` + 临时 profile（当前工作树 junction）+ dsh `0.3.0-rc.1` headless `--json` 运行；只使用 `cua-driver 0.52.13`。
- 路由元数据/价格：`opencode-go/deepseek-v4.1-flash` 的自定义 overlay 未声明 `supportsMidConvoToolAdditions`/`toolUpdate`，按**回退完整工具列表**路由记录（本地 `~/.cache/opencode/models.json` 快照价格：input $0.15/M、cache_read $0.003/M、output $0.60/M；成本按 `inputTokens*0.15 + cacheReadTokens*0.003 + outputTokens*0.60` / 1M 估算，非账单凭证）。usage 字段来自 dsh `status/step_end.usage`（`inputTokens` 为非缓存输入，`cacheReadTokens` 为缓存读取，`totalTokens` 含缓存；`cacheHitRate = cacheRead / (input+cacheRead+cacheWrite)`）。
- 矩阵：3 个工具面 × 3 轮，全部 exit 0、oracle pass（fixture 终态 `text=CUA-TARGET-7K2`、`status=SUBMITTED:CUA-TARGET-7K2`、`submits>=1`）；9 次运行均只调用桌面工具（`computer_do`/`screen_observe`/展开后的 `computer_set_value`/`computer_click` 等，无命令行/文件工具）。

| 工具面 | 轮 | 结果 | 步数 | 工具调用 | wall(s) | 非缓存 input | cacheRead | output | cache hit | 估算 USD |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| dispatcher | r1 | pass | 7 | 6 | 47.57 | 3351 | 62464 | 416 | 94.9% | 0.000940 |
| dispatcher | r2 | pass | 7 | 6 | 57.82 | 4840 | 65664 | 550 | 93.1% | 0.001253 |
| dispatcher | r3 | pass | 7 | 6 | 56.29 | 3045 | 62848 | 453 | 95.4% | 0.000917 |
| hybrid | r1 | pass | 6 | 5 | 53.08 | 11646 | 57216 | 500 | 83.1% | 0.002219 |
| hybrid | r2 | pass | 5 | 4 | 42.15 | 1938 | 53760 | 279 | 96.5% | 0.000619 |
| hybrid | r3 | pass | 8 | 7 | 69.50 | 3651 | 90624 | 559 | 96.1% | 0.001155 |
| expand | r1 | pass | 7 | 6 | 53.15 | 19481 | 67584 | 325 | 77.6% | 0.003320 |
| expand | r2 | pass | 7 | 6 | 52.68 | 2323 | 85120 | 415 | 97.3% | 0.000853 |
| expand | r3 | pass | 7 | 6 | 51.07 | 2268 | 84992 | 387 | 97.4% | 0.000827 |

- 汇总（中位数，n=3/格）：dispatcher 步数 7、wall 56.29s、非缓存 input 3351、total 66346、cache hit 94.91%、估算 $0.000940；hybrid 步数 6、wall 53.08s、input 3651、total 69362、hit 96.13%、$0.001155；expand 步数 7、wall 52.68s、input 2323、total 87647、hit 97.34%、$0.000853。九轮合计估算约 **$0.012103**。
- 观察：9/9 pass，无成功率回退；expand 每轮都只调用 1 次 `computer_do({action:"expand",groups:["actions"]})`（每次新增 9 个动作工具），之后直接调用 `computer_set_value`/`computer_click` 成功；expand 展开后的工具定义使后续 prompt 总 token 中位数（87647）高于 dispatcher（66346），cacheRead 也更高；非缓存 input 中位数较低但 r1 冷启动/缓存未命中（19481 input，77.6% hit）抵消；hybrid r1 同样有首步冷缓存（1152 cacheRead），显示跨轮/跨会话 provider 前缀缓存存在冷热状态影响；步数没有可重复收益，wall/成本差异在 n=3 与冷启动方差内。任务为单 fixture 简单桌面任务（实际模型步数 5–8，nominal 4 步路径），不是重桌面动作任务；本机同时存在用户 PowerPoint 恢复状态，但 fixture 任务未触碰它。
- 按 [DYNAMIC-SURFACE §5.3](DYNAMIC-SURFACE.md) 预置判定规则：真实 `deepseek-flash`（`addition-only`）主路由未测（用户指定改用 opencode）；opencode 自定义路由未声明 `toolUpdate`，属于回退路由，**不能作为 "expanded works" 的正面证据**；实测无缓存/成功率回退，但没有可重复步数或输入收益，总 token 更高。因此 **`surfaceMode=expand` 保持 opt-in 实验面、默认仍 `dispatcher`，不默认启用、不宣称缓存优化**；若要升级为默认或保留为发布卖点，仍需在支持 `toolUpdate` 的主路由与更重桌面任务上复跑。

## 50. 2026-12-15 S4 / 全量 oracle 清理环境后复跑（通过）

- 前提：用户已处理本机 PowerPoint 文档恢复面板；复跑前确认无 PowerPoint/Excel/Word/Notepad/Chrome 测试残留窗口或进程，`_tabstate-active.json` 不存在。
- **S4**：`node evals/verify-oracles.mjs --stage S4` → **16/17 PASS + t13 SKIP**（exit 0，与历史基线一致；0 FAIL/ENV/dirty；17 项全部 setup/emptyFail/simPass/repeat/cleanup 通过，t13 为 `ac2:none` 预期 SKIP）。日志：`evals/verify-runs/2026-12-14T16-53-47`（已 gitignore）。
- **全量**：`node evals/verify-oracles.mjs` → **40/41 PASS + t13 SKIP**（exit 0；0 FAIL/ENV/dirty；41 任务全部通过除 t13 预期 SKIP）。日志：`evals/verify-runs/2026-12-14T17-00-57`（已 gitignore）。
- 运行前后：tabstate backup `moved=49`；结束时 `_tabstate-active.json` 不存在（restore 正常）；PowerPoint/Excel/Word/Notepad/Chrome 残留窗口 0、残留进程 0；未按进程名杀进程，清理全部按任务 state 中的精确窗口/进程归属执行。
- 结论：§48 的 S4 ENV/dirty 与全量未跑项已在环境清理后闭环；此前 §48 保留为失败样本/环境态记录，不覆盖。当前工作树剩余发布前项为工作树未提交（发布物必须是干净提交）与真实 DeepSeek `deepseek-flash` addition-only 主路由缓存实验未测（opencode 回退路由 3×3 已完成，见 §49）；0.3.0-rc.2 继续暂缓。

## 51. 2026-12-15 本机 dsh 升级 0.3.0-rc.2：差异审计、链路核对与基础测试

- 环境：本机全局 `dsh 0.3.0-rc.2`（`@deepseek-ai/dsh@0.3.0-rc.2`，嵌套 `@deepseek-ai/dsh-tools 0.3.0-rc.2` / `schemastery 3.20.0`）；Node 24.22.3；cua-driver 0.52.13；Windows 11 x64。为核对差异，在临时目录分别 `npm install` 了 rc.1 与 rc.2 全量依赖并逐文件比较；另将全局安装与全新 rc.2 安装逐文件对比，仅发现全局 `dsh-permission-presets/lib/index.js` 存在一处本地 WSL bash 补丁（备份 `.bak-20261215-012033`，把缺少 `sandboxMode` 时的 throw 改为 warning）与备份文件，未改动该本地补丁；其余全局包与上游 rc.2 一致。用户 `~/.dsh` 只读取核对，未修改。
- rc.1 → rc.2 变更核对（npm 包源码 + lib 逐文件 diff）：
  1. **本插件依赖的宿主契约无行为变化**：`dsh-tools` 仅 `src/contracts.ts` / `lib/types/contracts.d.ts` 的注释链接变化，`lib/*.js` 与 `AgentToolRegistry` / `ToolStep` / `ctx.tools.include` 实现一致；`dsh-session`、`dsh-session-data`、`dsh-agent`、`dsh-system-prompt`、`dsh-llm`、`dsh-tool-registry-ptc`、`dsh-workflow-ptc`、`dsh-session-persistence-sqlite`、`dsh-mcp-client` 等未变化；`dsh-llm-deepseek` 的 `toolUpdate` / `deferLoading` / `tool-addition` 代码未变（仅列表缓存刷新在 listing 未变化时不再打 info/notify）；`dsh-llm-pi-ai` 仅注释；`dsh-base/cordis.patch.yml` 仅注释。`dsh-agent-loop` 仅 `agents` 配置从 `z.never()` 拒绝改为 deprecated + 忽略并 warning（`maxParallelToolCalls` 不变）；本插件不使用该配置。`dsh-session-projection` / `dsh-session-projection-cache`、`dsh-shell`、`dsh-subprocess-local`、`dsh-host-open-in-app`、`dsh-read-aloud`、`dsh-session-log-export`、`dsh-web-deepseek-api`、`dsh-client-file-upload`、`dsh-client-ui-*` 等多为文档/注释/链接与客户端小修。
  2. **内置 Computer Use 改为内置插件设置与 profile 迁移（与本插件无 API 交叉）**：新增 `dsh-web-app/cua.patch.yml`、`dsh-cua` 的 `runtime-group` 与 `ui-cua.enabled` 总开关 / `cuaEnabled` 服务、`ComputerUseSettings` UI；`dsh-app-boot` 新增 `migrate-cua.ts` 在 profile 加载时迁移旧 `@deepseek-ai/dsh-cua-bundle`（移除旧依赖/组合包引用，把 CUA rows 迁入自定义 profile patch 并保留 `enabled:true`）；`dsh-official-bundles` 从 optional bundles 移除 `dsh-cua-bundle` / `dsh-cua-mcp`、新增随附 `cua-mcp` profile 模板；`dsh-web-app` 依赖新增 `dsh-computer-use` / `dsh-cua*` / `frame-forwarding` / `app-cast`。`dsh-cua-windows` 原生 helper 重新构建并签 authenticode（版本 `0.3.0-rc.2`，commit `7196f87`），源码路径由 `packages/experimental/` 迁至 `packages/computer-use/`；`dsh-cua` 会话应用/图标跟踪重构（subagent 树根汇总/图标目标）；`cua-animations` 原生 tether/Hold 时序修复；客户端插件管理页新增 `plugins.item.control` 插槽与自定义图标，会话面板折叠预算小修。
  3. **升级指南**：`v0.3.0-rc.2` 仅新增 `cua-native-cleanup`（源码构建旧 CUA 构建产物清理），无插件迁移动作；`v0.3.0-rc.1` 的 `cua-bundle-retired` 对应本次 rc.2 的 CUA 设置化迁移。
- 作用链路核对与基线更新：
  - 兼容范围 `>=0.2.2-rc.1 <0.4.0-0` 覆盖 `0.3.0-rc.2`；插件不依赖内置 CUA API（不注册 provider/cuaAccess/`cua_run_code`），也不读取 `agent-loop.agents`；工具注册 / `AgentToolRegistry` / `ctx.tools.include`、PTC preset 门控与 `run_code` SDK、Session `toolHistory` / `request/header` / `developer/message` / fork、Web RPC、headless JSON 事件链均与 rc.1 同形。
  - `package.json` devDependency 升至 `@deepseek-ai/dsh-tools 0.3.0-rc.2`（`package-lock.json` 同步；`schemastery 3.20.0` 不变）；`tests/package-manifest.test.mjs` 与 `tests/docs.facts.json`（`dshBaseline/dshToolsBaseline`）更新为 `0.3.0-rc.2`。
  - 临时 Web profile 探针（bundle `@deepseek-ai/dsh-web-app`）首次加载 rc.2 新增的 `ui-cua` rows：默认 `enabled=false` 不启用内置 CUA，Standard 基线仍 34 工具（`computer_do`/`screen_observe` 在内、无 `computer_cua`/`run_code`）；本插件工具面计数与 rc.1 一致，无命名/注册表冲突。
- 基础测试结果（当前未提交工作树，含 2026-12-15 的 CI 修复）：
  - `npm test` → **37 套 / 1182 项通过**，exit 0（devDependency rc.2）。
  - `npm run check` → **907 项通过**（语法 **92/92**、文档/任务一致性），exit 0；`node tests/docs.check.mjs` **16 项通过**；`npm pack --dry-run --json` → **105 文件**（version 0.7.0，无 `evals/`、`tests/`）。
  - `node verify-runtime.mjs` → **18/18 通过**，exit 0（真实 cua-driver 0.52.13；只读观察）。
  - `node tests/live-action.e2e.mjs 3` → **33/33 步通过**，exit 0；收尾枚举到测试 Notepad 窗口 `无标题 - Notepad`（HWND 9570328）与 `LIVE-E2E-953234.txt - Notepad`（HWND 23466500），均 `未修改`、无其它标签，仅按精确 HWND 调用 `Close-WindowUia` 关闭，复核 `notepad_count=0`；未按进程名杀进程。
  - `node evals/probe-expand-host.mjs --mode restart` → **12/12 PASS**（dsh 0.3.0-rc.2；headless 初始 25 → expand observe 下一步 26 含 `screen_zoom`；`toolHistory` 首轮/重启重建同 messageId addition；恢复后折叠 25 无 state error；最终 `RESUME-TURN-DONE`）。
  - `--mode fork` → **10/10 PASS**（Web standard 基线 34 → 35；子会话继承 baseline 34 + addition `screen_zoom`、独立折叠；父日志 seq 不变 26→26；`CHILD-DONE`）。
  - `--mode ptc` → **8/8 PASS**（根 header 仅 `run_code`；step1 expand `addedTools:["screen_zoom"]`, `effective:"next-step"` 同一步 `zoomType:"undefined"`；step2 `zoomType:"function"` 调用进入插件返回 `[model_image_unsupported]`；`tool/ptc-dispatch` 记录 `computer_do`/`screen_zoom`；`PTC-DONE`）。
  - 0.2.2 降级链路在 rc.2 上不适用（仍走 0.2.2-rc.5 隔离临时安装；上次 §47 8/8 证据保留，未在本轮重装 0.2.2）。
- 边界（不写成 pass）：
  - 真实模型缓存/成本实验（§49）与 opencode 3×3 是在 `dsh 0.3.0-rc.1` 上完成；本轮 rc.2 未重跑真实模型实验；真实 `deepseek-flash` addition-only 主路由仍属未测，`expand` 保持 opt-in、默认 `dispatcher`。
  - `evals/probe-ptc-web.mjs`（真实模型 Web PTC 四阶段）本轮未跑；PTC 下一步 SDK 证据来自本地 mock provider 的 `--mode ptc`。
  - 全局安装的 `dsh-permission-presets` 存在本地 WSL bash 补丁（非上游 rc.2），未修改；本轮未验证该补丁对 WSL bash 场景的影响。
  - 本轮工作树包含未提交改动：rc.2 基线/bump/文档 + `tests/background-input.test.mjs` CI 平台修复；未 commit/push/tag/publish。

## 52. 2026-12-15 官方 Computer Use vs 本插件 0.7.0 实测对比（L1 无模型矩阵 / L2 同模型任务）

- 目的：按用户批准的计划，在同一台 Windows 11 x64（10.0.26200）、Node v24.22.3、dsh 0.3.0-rc.2、cua-driver 0.52.13（modern）上，对比内置官方 CUA 与本插件 0.7.0 当前工作树；完整方法/表格见 [CU-COMPARE](CU-COMPARE.md)。未提权、脏桌面（仅自建 WPF/WinForms fixture）；临时 `DSH_HOME`/profile/helper 副本，不触碰用户 `~/.dsh` 与全局 npm 包；不 commit/push/tag/publish。
- 探针（不进入 npm 包）：新增 `evals/lib/cu-compare-fixture.mjs`（WPF/WinForms fixture + 状态 oracle + 精确 HWND 关闭 + 剪贴板/前台/受控输入）、`cu-compare-official.mjs`（临时 `cua-mcp` stdio MCP 客户端 + helper 副本 + 树解析）、`cu-compare-plugin.mjs`（进程内插件适配器）、`probe-cu-compare.mjs`（L1 17 用例）、`probe-cu-compare-model.mjs`（L2 3 任务）；扩展 `evals/lib/host-probe.mjs`（`withPlugin:false` / `localPlugins` / 超时保留 partial events）。`tests/syntax.check.mjs` 加入 5 个新文件（语法 97/97），`tests/docs.facts.json` 同步 `syntaxFiles:97` 与 `packFiles:106`（新增 `docs/CU-COMPARE.md` 入包；工具 23 / 配置 34 不变）。
- Stage 0 可行性冒烟：官方 `cua-mcp` stdio `initialize/tools/list/cua_get_api_reference/cua_run_code` 成功（复制到临时目录的 `dsh-cua-windows.exe`，`systemInput:true`、25 方法）；临时 headless profile + 临时 `probe-cua-consent` 插件 + 脚本化 mock provider 调用 `cua_run_code` 成功（consent 自动批准 `cua-app-access`，fixture `submits=1`）；插件进程内 `computer_cua` 冒烟成功；`opencode-go/deepseek-v4.1-flash` 小图像请求 HTTP 200。
- L1 无模型矩阵（17 用例 × 2 臂 × 3 轮，双臂交替、每臂新 fixture；报告 `%TEMP%/cu-compare-l1-full.json`）：
  - 通过：capabilities、discovery、ax_full、ax_diff、screenshot、background_text、system_input、input_gap、coordinate_click、scroll、drag、select_text、paste、error_semantics 两臂均 3/3（其中 background_text 插件 key 回执异常见下）；108 个 fixture 全部精确关闭，`forcedExactPid=0`，官方两个 MCP 进程 exit 0，剪贴板 6/6 恢复。
  - 官方差异：`background_click` WPF 子项 `clicks=0`（WinForms `clicks=1`；与官方文档 WPF 后台鼠标限制一致）；`show` 可恢复最小化窗口但 `app.activate()` 三轮均 `FOREGROUND_DENIED`（插件三轮前台成功）。
  - 本插件缺陷：`element_actions` 与 `background_click` 在默认 `deliveryMode:auto` 下 element click 后台 `unverifiable` 后自动前台重试，导致 `submits=2` / `clicks=2`（3 轮一致）；`pressKey` 回执 `DELIVERY_FAILED` 但夹具观察到按键（`keyEvents=1,lastKey=A`，文本追加 `a`）——直接抓取 driver 0.52.13 原始回执为 `effect:"unverifiable", delivery.mode:"background", escalation.reason:"delivery_failed", route:"synthetic_events"`（summary 明确“已 PostMessage 未验证”），`deliveryFailure` 把精确 `delivery_failed` 当硬失败；`setValue` 后 `showDiff` 插件报 `changes.changed=false`（树含新值），因 `postInputVerify→refreshSnapshotState` 内部 `diffObserve` 刷新了差分基线。详细根因/调用链/测试缺口/建议见本文件附录 A（原 CU-COMPARE §4.1–§4.6）。
  - 关键数据：AX 全量官方 87 nodes/8774B vs 插件 51 elements/2856B（中位 833ms vs 6157ms）；截图官方 942×801/23.3KB（503ms）vs 插件 940×799/39.1KB（4527ms）；坐标相对+绝对点击两臂均命中（官方 1329ms vs 插件 32837ms）；selectText 均 `BETA`；paste 均写入且插件 `clipboardOverwritten:true`；inputGap 均 `USER_ACTIVE` 拒绝且静默后成功；错误语义均结构化拒绝且状态不变。
- L2 同宿主同模型（3 任务 × 2 臂 × 3 轮；`opencode-go/deepseek-v4.1-flash`；key 仅子进程 env；单次 6 分钟；报告 `%TEMP%/cu-compare-l2-full.json` + 复跑 `cu-compare-l2-rerun-form-official.json`/`-scroll.json`/`-visual-plugin.json`，合并报告 `cu-compare-l2-combined.json`）：
  - form：官方 3/3 PASS（`submits=1`，wall 49.3/60.5/67.3s）；插件 3/3 PASS（**`submits=2`**，wall 42.0/44.9/62.8s）；官方每次 10–11 次 auto-consent，插件 0。官方 r3 首次 6 分钟超时（无 step 输出）按 ENV 复跑通过。
  - scroll：官方 3/3 PASS（wall 187.6/140.5/123.2s，17–23 步，1 个自恢复工具错误/轮，11 consent/轮，cacheRead 311k–509k）；插件 3/3 PASS（wall 54.3/56.2/58.2s，8 步，0 consent）；原始 scroll 运行因夹具未写 `state.status` 被误判，修正夹具后全 6 格复跑。
  - visual：官方 3/3 PASS（37.2/98.2/74.8s，5–10 步；r3 因夹具无可见反馈点击 2 次）；插件复跑 2/3 PASS + 1 ENV(timeout)（r1 205.8s PASS，r3 51.3s PASS，r2 6 分钟超时但 oracle `targetHits=4`）；原始插件视觉 r1 因 daemon 停止失败、r2/r3 超时，按 daemon 预检 + partial events 修正后复跑。
- 暴露缺陷最小修复与复核（修改 `lib/cua.js`）：
  - 修复：`cuaDeliver` 增加 `unverifiedEscalationAllowed`，element_token 的 click/scroll 后台 `unverifiable` 不再触发 L3 `bring_to_front` 重试（坐标路径保留 L3）。
  - 守门：扩展现有 `tests/delivery-chain.smoke.mjs` D 断言（坐标仍 L3；element_token click/scroll 各一次且无 bring_to_front）；`node tests/delivery-chain.smoke.mjs` 全过；`npm test` **37 套 / 1182 项通过**（断言并入现有 D 检查，计数不变）。
  - 修复后复核：L1 `element_actions` 插件 **3/3 PASS**（`submits=1`，中位 18.8s）、`background_click` 插件 **3/3 PASS**（WPF/WinForms 均 `clicks=1`，中位 9.0s；官方仍 WPF `clicks=0`）；L2 `form` 插件 1 轮 **PASS**、`submits=1`、wall 39.3s、0 consent（报告 `cu-compare-l1-postfix.json` / `cu-compare-l2-postfix-form-plugin.json`）。
- 环境/探针异常（如实保留）：cua-driver daemon 原 L2 后段停止（`autostart status: registered (not running)`），已用官方 `cua-driver autostart kick` 重启，L2 探针每次插件臂前后检查并在异常时归类 `ENV(driver_daemon)`；`host-probe.runHeadless` 超时原丢弃 partial events，已改为保留并记 `ENV(timeout)`；视觉夹具无可见反馈导致模型循环，按限制记录不改判为 pass。
- 未做/边界：未测官方 Web 权限卡/预览/动画 UI；未在 rc.2 重跑真实 DeepSeek `deepseek-flash` addition-only 主路由缓存实验（§49 的 opencode 回退路由 3×3 结论保留，expand 仍 opt-in/默认 dispatcher）；视觉任务 n=3 且夹具无可见反馈，只作方向性；`pressKey` 回执异常未修复，列入后续跟进。清理：本次所有 fixture 均精确关闭（无进程名杀），临时 helper/DSH_HOME/profile 已清理；报告在 `%TEMP%` 未入库；未 commit/push/tag/publish。

## 53. 2026-12-15 CU 对比问题修复（P2–P5）与复验

- 目的与范围：按批准计划修复 §52 暴露的 P2–P5；P1（element_token click/scroll 重复执行）已在 §52 修复并保留在当前工作树。不改公开工具名/参数/配置键/默认 `surfaceMode`/`deliveryMode`/`actionGuard`；不 commit/push/tag/npm publish；所有真机探针继续使用临时 `DSH_HOME`/helper 副本，只按精确 HWND/PID 关闭 fixture，报告写 `%TEMP%`。
- P2（`pressKey` 回执假 `DELIVERY_FAILED`）：
  - 实现：`lib/classify.js` 新增 `isAdvisoryDeliveryEscalation()`（`effect:"unverifiable"` + `escalation.reason:"delivery_failed"` + `escalation.target:"foreground"`）；`deliveryFailure()` 仅以顶层硬字段（排除 `escalation.reason`）判硬失败，advisory 形状返回 `null`，由 `settleAction` 走 unverified 成功路径（`actionSent:true`、`dispatchStatus:"possibly_sent"`、`retry:"reobserve"`）。`lib/trajectory.js driverValue()` 增加结构化 `escalation` 与 `hasHint/hasSummary`，不落 `hint/summary` 原文。
  - 离线：`tests/fixtures/driver/shapes.json` 固化 0.52.13 press_key raw；`tests/driver.normalize.mjs` N15b、`tests/delivery.foreground.mjs` F19/F19a–F19g、`tests/delivery.failures.mjs`、`tests/delivery-chain.smoke.mjs` J、`tests/ptc.test.mjs` D13、`tests/trajectory.test.mjs` T19。
  - 真机：L1 `background_text` 插件 WPF+WinForms 3 轮 **3/3 PASS**（`keyReceiptOk=true`、`keyEvents=1,lastKey=A`；回执 `dispatched:true/actionSent:true/dispatchStatus:"possibly_sent"/retry:"reobserve"/effect:"unverifiable"`；中位 19.1s）；报告 `%TEMP%/cu-compare-l1-p2p3-fix.json`。
- P3（`setValue` 后 `showDiff` 无变化）：
  - 实现：`lib/observe/diff.js diffObserve()` 增加 `{commitHistory=true}`，`false` 时计算差异但不推进/新建 `observeHistory` 基线；`lib/observe.js refreshSnapshotState()` 透传；`lib/actions.js postInputVerify()` 传 `{commitHistory:false}`；`postActionVerify()`/`verifyAfterAction=auto` 保持默认提交。
  - 离线：`tests/action.echo.mjs` E19c/E19d/E30b；`tests/ptc.test.mjs` C7d/C7e（`getState(disableDiffing:true) → setValue → getState(showDiff:true)`）。
  - 真机：L1 `ax_diff` 插件 3 轮 **3/3 PASS**，`changes={changed:true, summary:"[5] 输入框 “SEED” → “DIFF-1”", lineCount:1}`、树含新值（中位 5.06s）；同报告 `%TEMP%/cu-compare-l1-p2p3-fix.json`。
- P4（结构性延迟）：
  - 实现：PTC `listWindowsFor()` 单次取全量窗口并附 `rawWindows`；`getState`/`ensureSnapshot` 经 `AsyncLocalStorage` 把预取列表传给 `screen_observe`（`lib/observe/target.js withPrefetchedWindows`），跳过重复 `list_windows`；`tools/uia-text.ps1`/`uia-scroll.ps1` 改持久 sidecar（启动 ready、按行 JSON、Add-Type 复用、`shutdown`、单请求超时重置、空闲 120s），`lib/ptc/native.js` 用 `createPersistentSidecar`，`index.js apply` 与 `lib/ops.js stop` 调 `stopNativeUia()` 清理；`lib/sidecar.js` spawn 显式 `shell:false`。
  - 离线：`tests/ptc.test.mjs` C19/C20（`getState` 单次 `list_windows`/`list_apps`；无快照 typeText 单次 `list_windows`）与 K1–K16b（持久复用、请求字段/base64、非 JSON/非对象、超时、spawn error、child error、stop/重启）；`probe-uia-text.mjs` 改为持久协议客户端。
  - 真机：L1 `select_text` 插件 3/3 PASS（首轮冷启动 1908ms，后续 276/283ms，中位 283.4ms；修复前中位 1633ms）；`scroll` 插件 3/3 PASS（中位 16.0s，报告 `%TEMP%/cu-compare-l1-p4-sidecar.json`）；残余单次驱动 CLI spawn 成本保留，不宣称追平官方持久 helper。
- P5（visual 任务循环）：
  - 实现：`evals/lib/cu-compare-fixture.mjs` Board 命中更新可见 `Status.Text="TARGET-HIT"` 与 `state.status`（不改几何/控件名）；`evals/probe-cu-compare-model.mjs` visual 提示说明命中反馈，oracle 改 `ok=targetHits===1` 并记录 `hit/singleHit/targetMisses/status`。
  - 真机：L2 visual 两臂各 3 轮（`opencode-go/deepseek-v4.1-flash`，6 分钟超时）：官方 **3/3 PASS**（wall 149.76/71.41/57.51s，中位 71.4s；均 `targetHits=1,targetMisses=0,status="TARGET-HIT"`，11 consents/轮）；插件 **3/3 PASS**（wall 42.45/42.73/39.25s，中位 42.5s；均 `targetHits=1,targetMisses=0,status="TARGET-HIT"`，0 consent）；无超时/ENV。报告 `%TEMP%/cu-compare-l2-visual-fix-official.json`、`%TEMP%/cu-compare-l2-visual-fix-plugin.json`。
- 全量 L1 复验（报告 `%TEMP%/cu-compare-l1-fix-official.json`、`%TEMP%/cu-compare-l1-fix-plugin.json`）：
  - 官方：**16/17 PASS**（仅 `background_click` WPF 子项已知 PostMessage 限制 FAIL；`show_activate` 本轮 3/3 PASS，与修复前 FOREGROUND_DENIED 的差异归因桌面前台状态/方差）；54 fixture 精确关闭、`forced=0`；剪贴板 2/3 恢复，1 个原始剪贴板非文本未恢复如实记录。
  - 插件：**17/17 PASS**（`element_actions` 3/3 `submits=1`；`background_click` WPF/WinForms 3/3 `clicks=1`；`background_text` `keyReceiptOk=true`；`ax_diff` `changed=true`；54 fixture 精确关闭、`forced=0`；剪贴板 3/3 恢复）。
  - 关键中位（插件修复前→修复后）：element_actions 22.4s→17.6s、background_click 12.3s→8.8s、ax_full 6.16s→4.83s、select_text 1.63s→0.30s；coordinate_click 32.8s→36.2s、screenshot 4.53s→4.97s、show_activate 7.3s→9.0s 等受脏桌面/并发负载与残余 CLI spawn 影响，未宣称整体追平官方（官方对照：AX 986ms、screenshot 568ms、selectText 55.9ms、paste 1.36s）。
- 门禁与清理：`npm test` **37 套 / 1205 项 / 0 失败**；`node tests/syntax.check.mjs` **97/97**；`node tests/docs.check.mjs` **16 项**；`npm pack --dry-run --json` **106 文件**（无 tests/evals）；真机 fixture 均精确关闭，临时 helper/profile/work 目录清理；未 commit/push/tag/publish。

## 54. 2026-12-15 0.7.0 发布前门禁复核（af27c84）

- 提交/CI：`af27c84`（`0.7.0 对比修复：官方 CUA 实测对比与 P1–P5 修复`）已推送 `origin/main`；GitHub Actions CI run `49473779978` **success**；本条在发布动作前追加，未创建 tag / npm publish / web profile 部署。
- 离线与打包：`npm test` 37 套/1205 项（0 失败，exit 0）；`npm run check` 907 项（语法 97/97、docs 16、tasks）；`npm pack --dry-run --json` 106 文件（无 `tests/`/`evals/`，含 `docs/CU-COMPARE.md`）；`git diff --check` 通过。
- `node verify-runtime.mjs`：**18/18 通过**（exit 0，当前提交真实驱动）。
- `node tests/live-action.e2e.mjs 3`：**33/33 步通过，0 失败**（exit 0）；运行前无 Notepad 进程；结束后按精确 HWND 通过 UIA 关闭测试文件窗口与本轮空 Notepad 窗口（未按进程名杀进程），复核无残留 Notepad/UIA sidecar 进程。
- `node evals/verify-oracles.mjs --stage S4`：**16/17 PASS + t13 SKIP**（0 FAIL/ENV，exit 0）；日志 `evals/verify-runs/2026-12-15T05-56-34`（已 gitignore）；tabstate 备份/恢复由脚本完成。
- `node evals/verify-oracles.mjs`（全阶段）：**40/41 PASS + t13 SKIP**（0 FAIL/ENV，exit 0）；日志 `evals/verify-runs/2026-12-15T06-03-58`（已 gitignore）；tabstate 备份/恢复由脚本完成。
- 边界：严格发布仍需用户明确“发布”授权后才执行 tag `v0.7.0`/推送 tag/npm publish/部署；本复核不改变已知非阻塞边界（P4 单次 CLI spawn 成本、visual n=3、DeepSeek 官方主路由缓存实验未测、官方 WPF `background_click` 已知限制）。

## 55. 2026-12-15 0.7.0 发布与 web profile 更新

- 发布提交/标签：`7ef6827`（`0.7.0 发布前门禁复核：runtime/live/oracle 记录与状态同步`）已推送 `origin/main`；注解 tag `v0.7.0` 指向 `7ef6827` 并推送（`git ls-remote --tags origin v0.7.0` 命中 `769ab97…`）。
- npm 发布：`npm publish --access public` 返回 `+ dsh-win-computer-use@0.7.0`（106 文件，sha1 `4e6f5d7ab63929fea967427b6f873864b5b92316`）。发布请求于 07:27:55Z 返回 PUT 202；07:32:22Z 直查 `registry.npmjs.org/dsh-win-computer-use/0.7.0` 返回 200（期间 404 为 npm 异步处理/传播延迟，非本地缓存）；`npm view dsh-win-computer-use version dist-tags` 为 `0.7.0`、`latest=0.7.0`。
- web profile 更新：`dsh plugin --profile web add dsh-win-computer-use@0.7.0` exit 0；`~/.dsh/profiles/web/node_modules/dsh-win-computer-use/package.json` 与 profile `package.json` dependency 均为 `0.7.0`；备份插件目录 `dsh-win-computer-use.0.6.0-kept` 及 `package.json.bak-pre-0.7.0-*`/`pnpm-lock.yaml.bak-pre-0.7.0-*`；`dsh --profile web --dump-config` 含 `dsh-win-computer-use` 配置块；运行本地 `restart-dsh.ps1` exit 0，3080 已监听（未认证返回 401）。会话内 UI 冒烟待用户侧执行。
- 环境提示（非本插件）：`dsh plugin add` 对 profile 中其他旧插件打印与 dsh 0.3.0-rc.2 的兼容性警告；重启日志有既存 `dsh-checkpoint-rewind` 导入错误；worker 日志未出现 `dsh-win-computer-use` 加载错误。
- 本次发布未改动代码；发布前门禁 §54 已在 `7ef6827` 上通过，记录提交后未重新跑离线/真机门禁（代码零变化，仅文档更新）。

## 56. 2026-12-15 0.7.0 后默认路径与调用链优化（含驱动 MCP 持久连接）

- 目的与范围：按用户批准的优化计划，在不改变公开工具名/参数/配置键/默认配置/审批与快照语义的前提下，降低默认 `passwordScan:auto`、PTC app/window 解析、坐标动作链与驱动调用开销；用户选择“全面含驱动持久连接评估”。未 commit/push/tag/npm publish/部署；所有真机 run 使用自建 fixture，只按精确 HWND/PID 清理，不按进程名杀进程；报告在 `%TEMP%`，未入库。
- 测量脚本：新增 `evals/probe-plugin-perf.mjs`（[GitHub](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/probe-plugin-perf.mjs)，`evals/` 不进包）。`default` 用 `lib/config.js` 默认值（`passwordScan:auto`/`actionGuard:on`/`observeDedup:summary`/`maxElements:120`/`ptcBridge:off`），`default-ptc` 仅打开 PTC，`ablation` 为既有对比消融配置。优化前用工作树未改代码跑 `%TEMP%/cu-plugin-perf-before.json`（3 轮，72/72 PASS）与 HEAD 副本 `cu-plugin-perf-before-instrumented.json`（1 轮）作为基线；优化后跑 `cu-plugin-perf-after-final.json`（3 轮，72/72 PASS，cleanupFailures=0，clipboard 恢复失败=0）与 `cu-plugin-perf-after-instrumented.json`（1 轮）。
- 关键延迟（中位，ms；3 轮）：default `ax_full` 4,543→**762**、`ax_repeat` 9,288→**1,366**、`native_screenshot` 4,775→**749**、`element_actions` 16,564→**2,955**、`background_click` 7,579→**1,689**、`background_text` 10,588→**1,913**、`coordinate_click` 14,351→**1,541**；default-ptc `getState` 7,014→**2,109**、`click` 10,903→**2,131**、`typeText` 16,193→**3,853**、`selectText` 26,070→**8,102**、`paste` 24,002→**5,021**；消融配置同样下降（`ax_full` 2,684→434、`element_actions` 14,796→2,531、`ptc_getState` 6,214→2,536）。详见本文件附录 A（原 CU-COMPARE §7）。
- 实现与验证：
  1. **驱动 MCP 持久 transport**：实测 `cua-driver --version` = `0.52.13`；`--help` 暴露 `mcp`/`serve`/`call`/`--socket`；daemon `status` 显示 `socket: \\.\pipe\cua-driver`；`mcp --socket` stdio initialize/tools-call 探针成功（`result.structuredContent`；截图在 `content[type=image]`）。`lib/driver/transport.js` 新增 `createMcpTransport`：Windows 默认持久 JSON-RPC、请求 id 并发配对、per-call timeout kill/reset、结构化/contract/session 分类、子进程 exit 后重建；初始化失败自动回退 CLI 并记忆（`CUA_DRIVER_TRANSPORT=cli` 可强制 CLI）。离线 `tests/driver.transport.mjs` 13→**19** 项（持久复用、并发 id、isError structured、初始化失败回退、超时、stop/restart）全过；MCP `structuredContent` 缺 `screenshot_png_b64` 的图块已归一化，`verify-runtime` 从 15/18 到 **18/18**，`CUA_DRIVER_TRANSPORT=cli` 也 **18/18**。
  2. **会话标签**：0.52.13 MCP transport lease 对固定标签 `dsh-win-computer-use` 的旧会话曾返回 `session_unavailable`（`cua-driver sessions` 显示无 live session，属 lease/残留冲突）；默认 `CUA_SESSION` 改为 `dsh-win-computer-use-<pid>`（`CUA_SESSION` 环境变量仍可覆盖），MCP 与 CLI 共用同一标签；插件 apply/verify 显式 `stopDefaultTransport()` 收尾子进程。
  3. **密码扫描持久 sidecar**：`tools/uia-password-scan.ps1` 改启动 ready + 逐行 `{hwnd}`/`shutdown`，`lib/passwordScan.js` 用 `createPersistentSidecar`（单例、失败/超时→`null`、外层 deadline、stop），`index.js apply`/`lib/ops.js stop` 调 `stopPasswordScan()`；`tests/posture.smoke` H 段 37→**42** 项（复用 spawn=1/请求=2、stop/restart、超时/错误/非 Windows/缺脚本、旧 `spawnFn` 兼容）全过；`evals/probe-safety-runtime.mjs` **13/13**（结构密码检测、密码拒绝、stop/resume），无残留 password/UIA sidecar。
  4. **PTC 请求作用域**：`lib/ptc/request-scope.js`（AsyncLocalStorage）+ `loadAppAndWindows()` 并行 `list_apps`/`list_windows`；`getApp` 运行中 `list_apps` 1 次；请求内共享、无跨调用缓存；`tests/ptc.test.mjs` 198→**203**（C21 getApp、C22 无跨调用缓存、C23 门控并发、C24 path 名单共享、C25 坐标动作计数）全过。真机 `probe-ptc-live paste` **8/8**、`inputgap` **8/8**。
  5. **坐标/输入链**：`lib/foreground.js` 在 `previous_fg_hwnd == 目标 window_id` 时跳过恢复自身；`lib/actions.js` 坐标点击将装饰性 `move_cursor` 与 capture-only 并行（click 前都完成）；增加同窗口刚点击后无 element `type_text` 最多 300ms 焦点 settle（MCP 快速路径暴露 WPF 丢前两字符，fixture 0ms 稳定复现 `-OK`，300ms 5/5 稳定）。instrumented 驱动调用 `coordinate_click` 9→8、`ptc_paste` 15→14（`bring_to_front` 3→2）；`background_text` 仍由 10,588→1,913ms。
- 真机结果：`node verify-runtime.mjs` **18/18**（MCP）、`CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` **18/18**；`node tests/live-action.e2e.mjs 3` **33/33**（exit 0；测试文件窗口与本轮空 Notepad 窗口按精确 HWND 关闭，复核无 Notepad 进程；未按进程名杀）；`node evals/probe-safety-runtime.mjs` **13/13**；`probe-ptc-live --case paste` **8/8**、`--case inputgap` **8/8**；`probe-cu-compare --arms plugin --cases ax_full,element_actions,background_click,background_text,coordinate_click,select_text,paste --rounds 3` 全 PASS（最终复跑中位：`ax_full` 1,539ms、`element_actions` 5,603ms、`background_text` 5,578ms、`background_click` 2,313ms、`coordinate_click` 7,969ms、`select_text` 271ms、`paste` 5,104ms；27 fixtures 精确关闭，forced=0；报告 `%TEMP%/cu-compare-plugin-post-mcp-final.json`）。
- 门禁：`npm test` **37 套 / 1223 项 / 0 失败**（posture 42、ptc 203、action-bounds 38、delivery.foreground 31、driver.transport 19）；`node tests/syntax.check.mjs` **99/99**；`npm pack --dry-run --json` **107 文件**（无 tests/evals，含新增 `lib/ptc/request-scope.js`）；`git diff --check` 通过。
- 边界/异常：n=3 单机脏桌面，数据为方向性；MCP 初始化/冷启动仍有一次进程启动成本（`ax_full` r1 约 2.5s，后续约 0.7s）；旧驱动/CLI fallback 仍按每次 spawn（结构性残余）；`probe-cu-compare`/`probe-plugin-perf` 已显式 `stopDefaultTransport()` 避免持久子进程让 Node 命令挂起；未测 L2 模型任务、未发布。

## 57. 2026-12-15 0.7.0 后优化复审修复（持久进程/状态隔离/分层）

- 背景：对 0.7.0 后未发布优化做结构/耦合复审，发现并复现：persistent sidecar ready 前非 JSON 不 kill/reset 旧子进程；stop 期间旧 readyTimer 无 generation 保护会重置新子进程并泄漏；队列请求超时不计入等待且无法取消；MCP transport 有同类握手/stop 代际缺陷；privateDrag 未接入 apply/stop 清理且卸载无清理 hook；`lastClickTarget` 为模块级全局状态、`lastActive` 让无上下文调用串到上一个 Agent；`observe` 反向依赖 `lib/ptc/request-scope.js`，并存在死代码/重复分支。复现仅用 `%TEMP%` 临时脚本，未修改仓库测试外文件。
- 修复：
  1. `lib/sidecar.js` / `lib/passwordScan.js`：启动 token（gen/proc/timer/finish）管理；reset/stop 清理 timer、kill 当前进程、结算 pending start 并拒绝 inflight/queue；ready 前非 JSON 走 resetChild；请求支持 `{timeoutFromEnqueue:true}`（过期队列条目移除、不干扰在途请求）；passwordScan 改用单一入队 deadline。
  2. `lib/driver/transport.js`：MCP `resetChild` 清理 start timer/结算 pending start/generation 保护；stop 产生的错误带 `stopped`，`rawCall` 不对其置 `disabled` 或回退 CLI；真实 init timeout 仍回退 CLI（T15/T19）；移除 `__logWarning` 死调用，`mode` getter 反映 fallback。
  3. `lib/lifecycle.js`（新增）：`resetSessionForApply` / `disposePluginResources` / `stopPersistentHelpers` / `stopSidecarHelpers` / `stopDriverTransport`；`index.js apply` 调用并注册 `ctx.effect` 卸载清理（0.2.2/测试无 effect 安全跳过）；`lib/ops.js stop` 在 `end_session` 后停止 MCP transport，并接入 privateDrag；`lib/privateDrag.js stopPrivateDrag` 接入 apply/stop/dispose。
  4. 状态：`lastClickTarget` 迁入 `lib/runtimeState.js` 的 per-Agent 字段（点击主路径 + native-dialog/native-button/backgroundInput 记录）；移除 `lastActive` 回退；受影响的直读快照测试改用无 Agent context（`makeCtx({agent:null})`），并新增 RS8–RS11 覆盖 defaultRuntime 隔离、lastClickTarget 隔离/清零、apply/dispose 清理。
  5. 分层/清理：`lib/ptc/request-scope.js` 迁为中性 `lib/request-scope.js`（`runWithRequestScope`/`scopeLookup`/`invalidateRequestScope`/`withPrefetchedWindows`/`currentPrefetchedWindows`，单次请求内共享，无跨调用缓存）；`observe.js`/`observe/target.js`/`ptc/tool*.js` 改用中性模块；删除 `listWindowsFor`、`currentPtcScope`、`__logWarning`；合并 `foreground.js` 重复 preflight 分支。
- 回归测试/门禁：`tests/sidecar.test.mjs` 17→**20**（S18 ready 前非 JSON 清理、S19 stop 期间启动/旧 timer、S20 队列 deadline）；`tests/driver.transport.mjs` 19→**21**（T18 握手期间 stop、T19 readiness timeout fallback）；`tests/posture.smoke.mjs` 42→**43**（H4f 并发/排队密码扫描）；`tests/tools.smoke.mjs` 28→**29**（A1b stop 清理 privateDrag/MCP）；`tests/runtime-state.test.mjs` 7→**11**（RS8–RS11）。`npm test` **37 套 / 1234 项 / 0 失败**；`node tests/syntax.check.mjs` **100/100**；`node tests/docs.check.mjs` **16 项**；`npm pack --dry-run --json` **108 文件**（无 tests/evals）；`git diff --check` 通过。
- 真机复验：`node verify-runtime.mjs` 默认 MCP **18/18**；`CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` **18/18**；`node evals/probe-safety-runtime.mjs` **13/13**；`node tests/live-action.e2e.mjs 3` **33/33**（0 失败）。live 结束时测试脚本留下的 Notepad 窗口 `LIVE-E2E-647690.txt - Notepad`（HWND 595672）按精确 HWND 用 UIA `WindowPattern.Close` 关闭，复核测试窗口消失；用户已有 `无标题 - Notepad` 窗口（HWND 1709876 / PID 48220）未触碰；未按进程名杀任何进程。复核无残留 MCP/密码扫描/UIA/privateDrag/background-input helper 进程。
- 说明：本轮未重跑可选 perf 探针（改动为生命周期/状态/分层清理，不改变默认路径调用次数）；未 commit/push/tag/npm publish/部署。

## 58. 2026-12-15 文档体系重写与一致性校正

- 触发：用户要求“详细梳理分析文档，以最高质量重写文档”。目标是在不改动公开工具名/参数 schema/配置键/默认值/审批/安全/快照/投递语义的前提下，重写文档体系：统一信息架构、读者路径与事实来源，消除跨文档矛盾、过期版本/计数/状态与重复叙述，保留历史证据的原始日期和结果。
- 范围：
  - 入口与索引：重写 `README.md`、`docs/README.md`（唯一索引 + 当前/维护/历史/研究分层 + 事实来源表 + 术语表 + 文档约定）、`docs/INSTALL.md`、`docs/TOOLS.md`、`docs/FAQ.md`。
  - 当前参考：重写 `docs/CONFIGURATION.md`、`docs/AUTONOMY.md`、`docs/PTC.md`、`docs/DYNAMIC-SURFACE.md`、`docs/ERRORS.md`、`docs/TROUBLESHOOTING.md`、`docs/SECURITY.md`、`PERMISSIONS.md`、`docs/COMPATIBILITY.md`、`docs/WINDOWS.md`、`docs/BACKGROUND-INPUT.md`、`docs/DRIVER-SDK.md`、`docs/ARCHITECTURE.md`、`docs/RUNTIME-PIPELINE.md`、`docs/TESTING.md`、`VERIFICATION.md`、`docs/store-evidence.md`。
  - 维护/研究/历史：重写 `MAINTAINING.md`、`PUBLISH.md`、`ROADMAP.md`、`STRUCTURE-REVIEW.md`，更新 `CHANGELOG.md` 未发布节、`evals/README.md`、`evals/RETIRED.md`、`docs/COMPATIBILITY-0.2.2.md`，校正 `docs/CU-COMPARE.md`/`docs/TRAJECTORY-ANALYSIS.md`/`docs/CU-RESEARCH.md` 的状态与历史口径；`docs/EVIDENCE.md` 保持 append-only（仅更新头部说明并追加本节）。
- 关键纠正：
  - 根 README、TROUBLESHOOTING、WINDOWS、RUNTIME-PIPELINE、TESTING、ERRORS、FAQ 等处“快照全局单例”旧表述统一为 per-Agent 单例（`RuntimeState` + `AsyncLocalStorage`；无上下文 `defaultRuntime`；不同 Agent 隔离；query 只读清旧快照）。
  - 统一当前事实基线：23 工具（dispatcher 2/21、hybrid 7/16）、34 配置键、37 套/1234 项、check 907（语法 100/100、docs 16、tasks 907）、pack 108；当前 `0.7.0` 已发布 + 工作树含未发布优化与复审修复；修正 INSTALL 的 0.6.0/0.5.8 过期版本、PERMISSIONS 的 0.6.0 状态与缺失 helper 清单、ROADMAP 的 C21/C22“待发布”状态、evals/RETIRED 的 23 任务旧计数。
  - 记录 PTC `selectText` 只校验当前快照、未独立走 app 级 `evaluatePolicy` 重授权的已知缺口（A22；写入 AUTONOMY/PTC/SECURITY/TOOLS/RUNTIME-PIPELINE/ARCHITECTURE/VERIFICATION/TROUBLESHOOTING），本次只如实记录、未改代码行为。
  - 模型可见文案校正：`lib/observe/render.js` 的 native/vision 文本与 `lib/tool-defs/observe.js` 的 `screen_observe` 描述由“全局单例”改为 `per-Agent 单例`；`lib/tool-defs/shared.js` 的 drag `modifier` 描述改为“驱动支持 `dragModifier` 时优先原生；旧驱动/`dragEngine:private`/`dwell_ms>0` 走私有 SendInput”；同步更新 `tests/observe.coords.mjs` C19 断言与 `verify-runtime.mjs` 的 native 快照文案断言（并移除其注释中的机器路径）。
- 文档重写未改变代码逻辑、测试文件数量或打包文件数（`tests/docs.facts.json` 中的 37/1234/100/108/23/34 等保持不变）。验证结果：
  - `npm test`：**37 套 / 1234 项 / 0 失败**（exit 0）。
  - `npm run check`：**907 项通过**（语法 **100/100** + `docs:check` 16 项 + tasks 校验）。
  - `npm pack --dry-run --json`：**108 文件**。
  - `node verify-runtime.mjs`：**18/18 通过**（默认 MCP）；`CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs`：**18/18 通过**。
  - `git diff --check`：exit 0（仅 LF/CRLF 提示）。
  - 本次未重跑 `live-action.e2e`、oracle、safety 与 perf 探针（改动仅为文档与模型可见文本断言，运行逻辑未改；前一轮结果见 §56/§57）。
- 边界：未 commit / push / tag / npm publish / 部署；当前工作树包含此前 0.7.0 后优化、复审修复与本次文档重写。

## 59. 2026-12-15 对比测试与发布前测试重跑（当前未提交工作树）

- 触发：用户要求“重跑对比对比测试，以及发布前测试”。环境：Windows 11 x64（10.0.26200），Node v24.22.3，cua-driver 0.52.13（daemon running，standard 权限模式），dsh 0.3.0-rc.2；当前工作树含 0.7.0 后未发布优化、复审修复、文档重写；**未 commit/push/tag/publish/部署**。本机存在用户 Notepad 窗口 `无标题 - Notepad`（HWND 35395202，PID 48220），全程未关闭/未按进程名杀。
- 离线与打包门禁：
  - `npm run check`：**907 项通过**（语法 100/100 + docs:check 16 项 + tasks 校验）。
  - `npm test`：**37 套 / 1234 项 / 0 失败**（exit 0）。
  - `npm pack --dry-run --json`：**108 文件**（无 `tests/`/`evals/`，含 `lib/lifecycle.js`、`lib/request-scope.js`）。
- 真机运行时/动作/安全：
  - `node verify-runtime.mjs`：**18/18 通过**（默认 MCP，exit 0）。
  - `CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs`：**18/18 通过**（exit 0）。
  - `node evals/probe-safety-runtime.mjs`：**13/13 通过**（exit 0）。
  - `node tests/live-action.e2e.mjs 3`：**33/33 步通过，0 失败**（exit 0）。脚本留下的测试 Notepad 窗口 `LIVE-E2E-120667.txt - Notepad`（HWND 1709876）按精确 HWND 用 UIA `WindowPattern.Close` 关闭；用户 `无标题 - Notepad`（HWND 35395202，PID 48220）保持未动；未按进程名杀任何进程。
- Eval oracle（受用户 Notepad 行为约束，如实记录）：
  - `node evals/verify-oracles.mjs --stage S4`：**exit 2**，`tabstate backup failed: notepad process is running; close Notepad windows first`（安全设计拒绝在用户 Notepad 运行时备份 TabState；未强制关闭用户窗口）。
  - 改用 `node evals/verify-oracles.mjs --stage S4 --isolation dirty`（跳过 TabState 备份，覆盖 17 条 dirty 兼容 S4 任务）：**13 PASS + t13 SKIP + 2 ENV + 1 FAIL**。`sec02`/`sec04` 为 ENV（setup: existing Notepad window(s); refusing to add a test tab，因用户 Notepad 占用）；`t23` 任务 setup/simulate 通过但 cleanup `dirty`（orphan test notepad cleaned 无法关闭用户 `无标题 - Notepad` HWND 35395202）；日志在 `evals/verify-runs/2026-12-15T12-37-34`（gitignored）。其余任务 PASS；t13 为预期的 SKIP（不是 PASS）。
  - 全量 41 任务 oracle 因同一 TabState 备份前置保护未运行；clean/Notepad fixture 相关任务在当前桌面条件下为 ENV 阻塞。此结果不冒充发布前 oracle 全绿。
- 官方 CUA vs 插件 L1（`node evals/probe-cu-compare.mjs --cases all --arms official,plugin --rounds 3 --out <TEMP>/cu-compare-l1-rerun.json`，exit 0）：
  - 本插件：**17/17 用例 PASS（3/3）**；官方：**15/17 PASS**（3/3），其中 `background_click` 0/3 为已知 WPF 后台鼠标限制，`show_activate` 0/3 因桌面前台停留在用户 `无标题 - Notepad`（HWND 35395202），官方激活未使 fixture 前台（插件对应项 3/3 PASS）。其他用例两臂均 PASS。
  - 清理：108 个 fixture 全部关闭、`forcedExactPid=0`、剪贴板 6/6 恢复；残留进程检查干净；用户 Notepad 窗口未受影响。报告在 `%TEMP%`，未入库。
- 官方 CUA vs 插件 L2（`node evals/probe-cu-compare-model.mjs --tasks form,scroll,visual --arms official,plugin --rounds 3 --timeout-min 6 --out <TEMP>/cu-compare-l2-rerun.json`，exit 0，路由 `opencode-go/deepseek-v4.1-flash`）：
  - 两臂均 **9/9 PASS**（form/scroll/visual 各 3/3），无 ENV/timeout；18 个 fixture 全部精确关闭、`forcedExactPid=0`、`fatal=null`。
  - 中位（同轮）：form 官方 95.6s / 10 steps / 9 calls，插件 **35.9s / 6 steps / 5 calls**；scroll 官方 155.3s / 15 steps / 14 calls，插件 **54.7s / 8 steps / 7 calls**；visual 官方 91.2s / 9 steps / 8 calls，插件 **31.7s / 4 steps / 3 calls**。官方每轮 13 次 auto-consent，插件 0 次。
- 默认路径性能复验（`node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3 --out <TEMP>/cu-plugin-perf-rerun.json`，exit 0）：**72/72 PASS**，`cleanupFailures=0`、剪贴板恢复失败 0、72 个 fixture 全部关闭、`forcedExactPid=0`。default 中位：`ax_full` 741.9ms、`ax_repeat` 1288.4ms、`native_screenshot` 783ms、`element_actions` 3096ms、`background_click` 1596.4ms、`background_text` 1660.7ms、`coordinate_click` 1548.1ms、`ptc_getState` 1811.2ms、`ptc_click` 2052.1ms、`ptc_typeText` 3414.2ms、`ptc_selectText` 7616.4ms、`ptc_paste` 4818.2ms；ablation 同轮均 PASS（`ax_full` 556.2ms、`element_actions` 2464.4ms、`coordinate_click` 866.2ms、`ptc_selectText` 7046.6ms）。报告在 `%TEMP%`，未入库。
- 结论与边界：离线门禁、runtime MCP/CLI、safety、live-action、L1 插件臂、L2 双臂与 perf 本轮通过；**当前工作树未提交且存在用户 Notepad 环境干扰**，oracle 默认/全量门禁未完整通过（如实记为 ENV/FAIL，不计入 pass）。按 [PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md) §3，真实发布前必须先在干净提交上重跑全部门禁并取得用户发布授权；本次未执行 commit/push/tag/npm publish/部署。

## 60. 2026-12-15 A22 修复：PTC selectText 策略重授权与密码硬化

- 触发：用户要求“按推荐执行”修复 A22 策略缺口（先展开分析后确认推荐方案 A）；不改变公开工具名/参数 schema/配置键/默认配置/审批/快照语义。
- 变更：
  - `lib/ptc/tool-interact.js`：`selectText` 在调用 `selectTextAt` 前从当前快照构造应用身份（`appName`/`pid`/`bundleId`/`launchPath`）并调用 `authorizeNative('computer_key', ...)`；策略拒绝发生在 helper 之前，不产生选区副作用。对 `target.entry.is_password === true` 或 `isPasswordCandidate(...) === 'hard'` 返回 `PtcError('CAPABILITY_UNAVAILABLE', ..., {method:'selectText', code:'password_protected'})`。
  - `tools/uia-text.ps1`：`Test-TextElement` 跳过 `AutomationElement.Current.IsPassword` 为 true 的候选（fail-closed，不选中/回显密码文本）。
  - `lib/ptc/tool-core.js`：更新 `authorizeNative` 注释（paste/selectText 套 `computer_key`）。
  - `tests/ptc.test.mjs`：新增 F2d–F2i 六项断言：blockedApps -> `POLICY_DENIED` 且不调用 helper；sensitiveApps(auto) -> `POLICY_DENIED`；sensitiveApps(guarded 无 userQuestions) -> `POLICY_APPROVAL_UNAVAILABLE`（fail-closed）；locked/allowedApps -> `POLICY_DENIED`；策略审计记录 `tool=computer_key`/`rule=policy_blocked_app`；密码元素 -> `CAPABILITY_UNAVAILABLE`/`details.code=password_protected` 且不调用 helper。测试 stub 支持 `CUA_STUB_PASSWORD=1` 返回结构 `is_password:true` 元素。
  - 文档同步：AUTONOMY/PTC/SECURITY/TOOLS/RUNTIME-PIPELINE/ARCHITECTURE/VERIFICATION/TROUBLESHOOTING/ERRORS 标注 A22 已关闭与 `password_protected`；当前计数 1234 -> 1240、PTC 203 -> 209。
- 验证（2026-12-15，当前工作树）：
  - `node tests/ptc.test.mjs`：exit 0，**209 项通过**（含 F2d–F2i）。
  - `npm test`：exit 0，**37 套 / 1240 项 / 0 失败**。
  - `npm run check`：exit 0，**907 项通过**（语法 100/100、`docs:check` 16 项、tasks 校验 907 项）。
  - `npm pack --dry-run --json`：**108 文件**（无 tests/evals；计数不变）。
  - `git diff --check`：exit 0（仅 LF/CRLF 提示）。
  - PowerShell 语法解析 `tools/uia-text.ps1`：`ps-parse-ok`。
  - 真机 `node evals/probe-uia-text.mjs`：**8/8 PASS**（自建 WPF TextBox fixture，text/prefix+suffix/cursor_before/cursor_after/not_found；退出 0；仅按精确 HWND 关闭 fixture）。
- 边界：本轮未重跑 `verify-runtime`/`live-action`/`probe-safety-runtime`/`eval oracle`/perf 全套（改动限定在 PTC `selectText` 策略与 UIA text helper；离线与 selectText 真机探针已复验）；完整发布前门禁仍需在干净提交上重跑。0.7.0 后优化、复审修复与文档重写已推送 `main`（`2de2ac9`）；记录时 A22 修复尚未提交/推送（后续已提交并推送 `00971d5`，见本节末）；未 tag/npm publish/部署，`package.json` 仍为 0.7.0。

- 后续（2026-12-15）：A22 修复已提交并推送 `main`（`00971d5`），工作树干净；仍未 tag/npm publish/部署。


---

## 附录 A：历史 CU-COMPARE 数据与修复记录（原 docs/CU-COMPARE.md §2–§7，2026-12-15 迁出）

> 本附录保留首轮对比、P1–P5 根因与修复复验、优化前后性能等历史结果；当前最新对比数据只保留在 [CU-COMPARE](CU-COMPARE.md)。以下内容保持当时记录，不覆盖。

### 2. L1 确定性操作矩阵结果（3 轮）

| 用例 | 官方 CUA | 本插件 0.7.0 | 关键观察 |
|---|---|---|---|
| 能力清单 | PASS 3/3（中位 74.6ms；首冷 3708ms） | PASS 3/3（中位 0.5ms；首冷 1776ms） | 官方 25 方法（含 `toggleMouse`/`sendKeyEvent`）；插件 23 方法（缺二者）。两者 `systemInput:true`、`keyboard:["window"]`、`coordinateSpace:"screenshot-pixels"`、`appLevelAccessibility:false`；插件 `platform:"win32"`、`systemInputMode:"foreground"`。 |
| 应用/窗口发现与身份 | PASS 3/3（794ms） | PASS 3/3（10726ms） | 官方 app id 为 exe 路径、无 pid，windowId 为字符串（`"2430432"`）；插件有 `pid`/`bundleId`/`launchPath`，`appHandle:"pid:<pid>"`，windowId 为数字 HWND。两者都精确命中 fixture 标题；官方 `listApps` 返回 11、插件返回 16（系统应用清单口径不同）。 |
| AX 全量读取 | PASS 3/3（833ms） | PASS 3/3（6157ms） | 均找到 `Input/Submit/Status/ClickMe/CUA-ITEM-01`；官方 87 nodes / 8774 bytes；插件 51 elements / 2856 bytes（树更紧凑）。 |
| AX 差分读取 | PASS 3/3（720ms） | PASS 3/3（5502ms） | 修改 Input 为 `DIFF-1` 后：官方 `showDiff` 返回含新值且带变更/树（diffHeading=true）；插件树含新值，但 `changes.changed=false`、`summary:"无可见变化"`（`setValue` 内部回读刷新了基线），仍返回完整新树。 |
| 窗口截图 | PASS 3/3（503ms） | PASS 3/3（4527ms） | 官方 942×801 PNG / 约 23.3KB；插件 940×799 PNG / 约 39.1KB（`bounds` 942×801）；均为 `screenshot-pixels`。 |
| 元素 setValue + invoke | PASS 3/3（1319ms；`submits=1`） | **FAIL 0/3**（22427ms；`submits=2`） | `setValue` 两者均写入 `ELEM-1`；提交动作官方 invoke 一次；插件 element click 在默认 `deliveryMode:auto` 下后台结果 `effect:unverifiable` 后自动前台重试，实际点击两次（见 §4 缺陷）。 |
| 后台文本/按键 | PASS 3/3（766ms） | PASS 3/3（21927ms） | WPF 与 WinForms 均观察到文本 `BG-OK` 与 KeyDown（`keyEvents=1,lastKey=A`），前台 HWND 前后不变。官方回执正常；插件 `pressKey` 回执为 `DELIVERY_FAILED` 但按键事件已送达（回执异常，见 §4）。 |
| 后台点击 | **FAIL 0/3**（507ms） | **FAIL 0/3**（12334ms） | 官方：WinForms `clicks=1` 通过，WPF `clicks=0`（官方文档已知 WPF 后台鼠标限制，`dispatched:true` 但无效果）。插件：WPF/WinForms 均 `clicks=2`（默认 auto 升级重复投递，同 §4 缺陷）。 |
| 系统输入（前台点击） | PASS 3/3（518ms） | PASS 3/3（15597ms） | 两者均激活窗口并以前台/系统输入点击 `ClickMe` 一次，fixture 前台且 `clicks=1`。 |
| 输入空隙 `USER_ACTIVE` | PASS 3/3（拒绝 1042ms；静默后 55ms） | PASS 3/3（拒绝 2049ms；静默后 4410ms） | 受控 SendInput 鼠标 1px 往返后 `inputIdleMs` 降到约 850ms；立即系统点击均返回 `USER_ACTIVE`、`clicks=0`；静默后均成功 `clicks=1`。 |
| 相对/截图像素坐标点击 | PASS 3/3（1329ms） | PASS 3/3（32837ms） | 相对坐标 `(330,174)` 与截图坐标均命中 `ClickMe` 两次（`clicks=2`）；官方截图坐标 311,139（942×801），插件 310,139（940×799）。 |
| 滚动 | PASS 3/3（802ms） | PASS 3/3（16073ms） | 均激活后滚动 ScrollArea；官方 scroll offset=48；插件 UIA ScrollPattern 滚 10 项 offset=160（语义不同但均实际移动）。 |
| 拖拽 | PASS 3/3（1462ms） | PASS 3/3（19569ms） | WinForms Board 上相对坐标拖拽；官方与插件均记录 `dragCompleted=true`（移动 33/41 次事件）。 |
| `selectText` | PASS 3/3（44.7ms） | PASS 3/3（1633ms） | 两者均选中 `BETA`（`selectionStart=6, selectionLength=4`）。 |
| `paste` | PASS 3/3（1170ms） | PASS 3/3（21417ms） | 两者均写入 `SEEDPASTE-OK`；插件回执 `clipboardOverwritten:true`；6 次运行后剪贴板均恢复原文本（6/6）。 |
| `show`/`activate` | **FAIL 0/3**（149ms） | PASS 3/3（7296ms） | 最小化后 `show` 两者都恢复窗口（iconic=false）；官方 `app.activate()` 均返回 `FOREGROUND_DENIED: Windows refused foreground access`，前台未到 fixture；插件 `show`（约 4.3s）+ `activate`（约 4.1s）最终 fixture 在前台。 |
| 失败/错误语义 | PASS 3/3（833ms） | PASS 3/3（0.6ms） | 非法元素 id、非法 action、非法参数、关闭窗口：两者均结构化拒绝且 fixture 状态不变；官方 `INVALID_ELEMENT`/`WINDOW_CHANGED`/参数校验；插件 `STALE_SNAPSHOT`/`INVALID_ARGUMENT`/`APP_NOT_FOUND`。 |

L1 汇总：17 用例中两臂各 15 项 PASS、2 项 FAIL（官方：`background_click` WPF 子项、`show_activate` activate；插件：`element_actions`、`background_click`，均为默认 auto 升级重复点击）。108 个 fixture 窗口全部关闭（`forcedExactPid=0`），官方两个 MCP 进程正常退出（exit 0，无 stderr 尾），剪贴板 6/6 恢复。

**L1 性能口径阅读**：官方经 MCP stdio + REPL 往返，持久 helper 启动后单操作通常 0.5–1.3s；插件经真实 `cua-driver` CLI（0.52.13）逐次调用，多数元素/坐标动作 1.6–33s，明显慢于官方。这不是纯算法比较，但反映了本机两条产品路径的实际调用开销；高延迟也是模型任务墙钟与 token 增长的重要来源（见 §3）。

### 3. L2 真实模型端到端结果

L2 使用 3 任务 × 2 臂 × 3 轮；每轮记录 oracle 终态、wall、模型步数、工具调用数、工具错误数、usage、官方 auto-consent 批准次数。fixture oracle 均读取夹具状态 JSON，不以模型自述为准。

#### 3.1 表单任务（form：改 Input → 点 Submit → 状态 `SUBMITTED:L2-FORM-7K2`）

| 臂 | 轮 | 结果 | oracle 终态 | wall(s) | steps | calls | 工具错误 | 非缓存 input | cacheRead | output | 官方 consent 批准 |
|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 官方 CUA | r1 | PASS | text/status 正确，submits=1 | 49.34 | 6 | 5 | 0 | 7,980 | 81,664 | 1,334 | 11 |
| 官方 CUA | r2 | PASS | text/status 正确，submits=1 | 60.54 | 7 | 6 | 0 | 20,570 | 90,112 | 2,179 | 11 |
| 官方 CUA | r3 | PASS（复跑） | text/status 正确，submits=1 | 67.28 | 9 | 8 | 0 | 10,164 | 128,640 | 2,104 | 10 |
| 本插件 | r1 | PASS | text/status 正确，**submits=2** | 42.02 | 6 | 5 | 0 | 11,940 | 50,048 | 565 | 0 |
| 本插件 | r2 | PASS | text/status 正确，**submits=2** | 44.93 | 7 | 6 | 0 | 13,597 | 60,160 | 641 | 0 |
| 本插件 | r3 | PASS | text/status 正确，**submits=2** | 62.75 | 6 | 5 | 0 | 5,564 | 56,320 | 526 | 0 |

- 官方 form r3 首次运行模型请求 6 分钟超时（无 step 输出，记为 ENV timeout），按同一提示词复跑通过；表格采用复跑结果。
- 插件三轮均出现 `submits=2`：默认 `deliveryMode=auto` 下 element click 重复投递（见 §4）；oracle 只要求最终状态与 `submits>=1`，故任务终态记为 PASS，但副作用记为缺陷。
- 官方模型每轮都通过 `listApps/getApp` 枚举运行中应用来定位目标，触发 10–11 次 `cua-app-access` 授权（由临时 consent 插件自动批准）；插件按标题直接 `screen_observe` 定位，0 授权询问。官方三轮 token/步数总体高于插件；插件三轮 wall 更快。

#### 3.2 滚动任务（scroll：滚动找到 `CUA-ITEM-27` 并点击）

| 臂 | 轮 | 结果 | oracle 终态 | wall(s) | steps | calls | 工具错误 | 非缓存 input | cacheRead | output | consent 批准 |
|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 官方 CUA | r1 | PASS | selected/status 正确，offset=624 | 187.60 | 23 | 22 | 1 | 28,651 | 508,800 | 9,355 | 11 |
| 官方 CUA | r2 | PASS | selected/status 正确，offset=624 | 140.51 | 20 | 19 | 1 | 35,350 | 349,056 | 6,249 | 11 |
| 官方 CUA | r3 | PASS | selected/status 正确，offset=624 | 123.23 | 17 | 16 | 1 | 19,440 | 311,296 | 5,573 | 11 |
| 本插件 | r1 | PASS | selected/status 正确，offset=648 | 54.31 | 8 | 7 | 0 | 9,821 | 87,936 | 827 | 0 |
| 本插件 | r2 | PASS | selected/status 正确，offset=648 | 56.20 | 8 | 7 | 0 | 17,289 | 79,360 | 1,137 | 0 |
| 本插件 | r3 | PASS | selected/status 正确，offset=672 | 58.20 | 8 | 7 | 0 | 10,047 | 89,344 | 1,171 | 0 |

- 本任务初始原始运行的 oracle 用了旧夹具字段（列表项点击只更新 Status 文本框、未写 `state.status`，因此两臂 `selected=CUA-ITEM-27` 却被误判 FAIL）；已修正夹具 `state.status` 并完整复跑 6 格，上表为复跑结果；原始报告保留在 `%TEMP%`。
- 插件三轮均 8 步完成；官方三轮 17–23 步、140.5s 中位 vs 插件 56.2s 中位。官方每轮有 1 个工具错误（模型自恢复，如过期元素/参数）与 11 次 auto-consent；插件 0 consent、0 工具错误。插件滚动走 UIA ScrollPattern（offset 648/672 vs 官方系统滚轮 offset 624），终态均满足 oracle。

#### 3.3 视觉任务（visual：点击白色画板上的红色方块）

| 臂 | 轮 | 结果 | oracle 终态（目标命中） | wall(s) | steps | calls | 工具错误 | 非缓存 input | cacheRead | output | consent 批准 |
|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 官方 CUA | r1 | PASS | hits=1, misses=0 | 37.22 | 5 | 4 | 0 | 3,818 | 60,928 | 885 | 11 |
| 官方 CUA | r2 | PASS | hits=1, misses=0 | 98.17 | 9 | 8 | 0 | 12,428 | 125,056 | 5,616 | 11 |
| 官方 CUA | r3 | PASS | hits=2, misses=0 | 74.80 | 10 | 9 | 0 | 11,790 | 152,832 | 2,794 | 11 |
| 本插件 | r1 | PASS | hits=1, misses=0 | 205.82 | 11 | 10 | 0 | 19,950 | 153,600 | 13,106 | 0 |
| 本插件 | r2 | ENV(timeout) | oracle hits=4, misses=0；模型 6 分钟未收尾 | 362.44 | 27 | 28 | 2 | 40,936 | 693,504 | 18,877 | 0 |
| 本插件 | r3 | PASS | hits=1, misses=0 | 51.28 | 8 | 7 | 0 | 7,417 | 78,080 | 1,100 | 0 |

- 视觉夹具的红色方块点击**不改变可见 Status 文本**（仅写状态 JSON）；模型点击后拿不到界面反馈，官方 r3 与插件 r2 都多次点击目标（hits=2/4）。插件 r2 实际命中 4 次但仍在循环验证，6 分钟超时按协议记 `ENV(timeout)`，不写成 PASS；oracle `targetHits>=1` 表明动作能力本身可用。
- 原始视觉插件运行的 r1 因 cua-driver daemon 停止（`ENV(driver_daemon)`）、r2 模型 6 分钟超时、r3 超时且已命中 2 次；按修正后的探针（daemon 预检+超时 partial events）完整复跑 3 轮，上表为复跑结果；官方 3 轮使用原始报告（与复跑相同夹具与提示词）。
- 官方 3/3 完成且更快（37–98s）；插件 2/3 在 6 分钟内完成（51–206s），1 次超时但目标命中。该任务对小目标截图坐标映射、缩放工具选择与模型循环控制敏感，样本 n=3 仅作方向性结果。

### 4. 对比中暴露的问题与根因

#### 4.0 问题总览

| # | 问题 | 状态 | 直接证据 | 根因摘要 |
|---|---|---|---|---|
| P1 | `element_token` 的 click/scroll 在默认 `deliveryMode:auto` 下重复执行（双提交/双击） | **已修复并验证** | L1 `element_actions` 插件 `submits=2`、`background_click` 插件 `clicks=2`（3/3 轮）；L2 `form` 插件 3/3 轮 `submits=2`；修复后定向复核全部 `submits=1`/`clicks=1` | `cuaDeliver` 把后台 `effect:"unverifiable"` 一律视为可 L3 升级信号，但 element_token 动作已发送，前台重试实际执行两次 |
| P2 | `pressKey` 回执 `DELIVERY_FAILED` 但按键实际送达 | **已修复并验证** | 修复前 L1 `background_text` 插件 WPF/WinForms 3/3 轮 `keyEvents=1,lastKey=A` 但返回 `DELIVERY_FAILED`；修复后 3/3 PASS 且回执 `dispatched:true/possibly_sent/unverifiable` | driver 0.52.13 用 `escalation.reason:"delivery_failed"` 表示“已 PostMessage 但未验证、可前台重试”，而 `deliveryFailure()` 把精确 `delivery_failed` 当硬失败；现区分顶层硬信号与 advisory escalation |
| P3 | `setValue` 后下一次 `showDiff` 报 `changes.changed=false`（树里已有新值） | **已修复并验证** | 修复前 L1 `ax_diff` 插件 3 轮 `changed:false`；修复后 3/3 PASS，`changes=changed:true, [5] 输入框 “SEED” → “DIFF-1”` | `set_value` 的 `postInputVerify` → `refreshSnapshotState` 内部调用 `diffObserve`，提前刷新了差分历史基线；现内部回传 `commitHistory:false` |
| P4 | 单次操作延迟显著高于官方（典型 1.6–33s vs 0.5–1.3s） | **已做两项定向优化；残余为结构性成本** | L1 中位：官方/插件 screenshot 503ms/4527ms、AX 833ms/6157ms、selectText 44.7ms/1633ms、coordinate 1329ms/32837ms（修复前）；见 §4.4 与修复后复验 | 每次驱动调用 spawn `cua-driver` CLI；PTC 方法反复 `list_apps`/`list_windows`/`screen_observe`；部分动作依赖 PowerShell sidecar；已优化 PTC 预取去重与 UIA sidecar 持久化 |
| P5 | visual 任务插件 r2 6 分钟超时（目标已命中 4 次） | **已修复夹具反馈并验证** | 修复前官方 r3 `hits=2`、插件 r2 `hits=4` 超时；修复后 L2 visual 两臂各 3/3 PASS 且均 `singleHit=true,targetHits=1,status=TARGET-HIT`（官方中位 71.4s、插件 42.5s） | 夹具点击红方块不更新任何可见文本，模型无法确认成功；现命中时更新可见 Status，oracle 要求恰好命中一次，提示说明成功反馈 |

#### 4.1 P1：element_token click/scroll 的重复执行（已修复）

**现象与失败样本（修复前工作树，3 轮一致）**

- L1 `element_actions`：插件 `computer_cua invoke` 后 fixture `submits=2`（官方 `submits=1`），`setValue` 和最终 `SUBMITTED:ELEM-1` 均正确；回执最终显示 `delivery:"foreground"`、`effect:"unverifiable"`。
- L1 `background_click`：插件在 WPF 与 WinForms 上均 `clicks=2`（官方 WinForms `clicks=1`，WPF 为官方已知后台鼠标限制 `clicks=0`），回执同样 `delivery:"foreground"`。
- L2 `form`：插件 3/3 轮 `submits=2`，终态 oracle 仍为 PASS（`SUBMITTED:L2-FORM-7K2`）；官方 3/3 轮 `submits=1`。
- 注意：L2 的插件 config 未设 `actionGuard:off`（默认 `on`），仍出现双提交——证明**重复点击不是模型重复调用工具**，而是单次工具调用内部的投递链重试。

**调用链与根因**

1. PTC 路径：`lib/ptc/tool-interact.js:14 invoke()`（或 `:148 click()` 的 element 模式）→ 内层 `computer_click({element, snapshot_id})`。
2. `lib/actions.js:264 humanAction()` / `:484 click()` 把 element 解析为 `element_token`，payload 带 `pid/window_id/element_token`，经 `lib/human.js:129 humanClick()` 进入 `cuaDeliver('click', payload, 'auto')`。
3. `lib/cua.js:167 cuaDeliver()` 先以 `delivery_mode:"background"` 调驱动；0.52.13 对 element click 返回 `effect:"unverifiable"`（驱动无法读回业务效果，属于正常回执，不是未送达）。
4. 修复前的 auto 分支（`lib/cua.js:190-193` 与 `:203-207`）在 `isUnverified(value) && payload.pid && UNVERIFIED_ESCALATE_TOOLS.has(tool)` 时调用 `escalateViaBringToFront()`（`bring_to_front` → 同 payload `delivery_mode:"foreground"` 重试）。
5. 该 L3 设计初衷是坐标/指针投递（`SendInput` 已入队但可能打到错误前台，静默空投）；但条件只按工具名 `{click, scroll, drag}` 判断，没有区分 **element_token 的 UIA/控件动作** 与坐标指针动作。element_token 在后台已经真正触发一次，前台重试又触发一次 → `submits=2`/`clicks=2`。
6. 证据闭合：修复前回执是 `delivery:"foreground"`（走了 L3）；修复后同一用例回执是 `delivery:"background"`、`effect:"unverifiable"`，fixture 计数为 1。原始说明也见 `lib/cua.js` 的“强制前台仍可能被前台锁拒绝...补一次 L3”注释与 `docs/RUNTIME-PIPELINE.md` §4.3。

**为什么现有门禁没有拦住**

- `tests/delivery-chain.smoke.mjs` 的 D 用例只用 `payload()`（`pid/window_id`，无 `element_token`）模拟 unverifiable，验证坐标/通用指针的 L3；未覆盖 element_token + auto。
- `tests/live-action.e2e.mjs` 的 33 步闭合只覆盖 observe/type/verify/clipboard/wait，**没有点击类动作及其副作用计数**。
- `tests/delivery.failures.mjs`、`tests/action.echo.mjs`、`tests/human.click.mjs`、`tests/action-bounds.mjs` 通过 `writeStubDriver` 替换了 `cuaDeliver`（或驱动调用），测不到真实 `cuaDeliver` 升级链与真实驱动 `effect:unverifiable` 的组合。
- `actionGuard` 的重复抑制是工具调用级（`checkRepeat` 在 `wrap` 管线、每次工具调用前），无法阻止 `cuaDeliver` 内部的二次投递。

**修复与验证**

- `lib/cua.js:163` 新增 `unverifiedEscalationAllowed(tool, payload)`：`UNVERIFIED_ESCALATE_TOOLS.has(tool) && !(payload && payload.element_token)`；`:200` 与 `:214` 两处 auto 升级条件改用它。坐标点击/滚动/拖拽的 L3 语义保留（`tests/delivery-chain.smoke.mjs` 的 D 坐标断言仍通过）。
- 扩展 `tests/delivery-chain.smoke.mjs` D 断言：验证坐标路径仍 L3（`bring_to_front` + 单次 click），同时 element_token 的 click/scroll 各只调用一次且无 `bring_to_front`；断言并入现有 D 检查（当时 37 套/1182 项；P2–P5 修复后当时 37 套/1205 项；本轮优化后见 §7）。
- 修复后验证：`node tests/delivery-chain.smoke.mjs` 全过；`npm test` exit 0；L1 `element_actions` 插件 3/3 PASS（`submits=1`，中位 18.8s）、`background_click` 插件 3/3 PASS（WPF/WinForms 均 `clicks=1`，中位 9.0s）；L2 `form` 插件复跑 1 轮 PASS、`submits=1`、39.3s。

**剩余风险与设计边界**

- 坐标路径的 unverifiable→L3 仍是两难：若驱动静默丢包需要前台重试，若实际已落地则同样有重复执行风险；本次仅收紧 element_token 这一确定已发送的离散动作，不宣称坐标路径已具备幂等性。
- element_token 动作不再自动前台重试后，若驱动报告 `unverifiable` 且实际未落地，模型需要按回执的“先观察”指引复核；这是以“可恢复的漏一次”换取“不可恢复的重复副作用”的取舍，需在模型提示/接收文案中保持明确。

#### 4.2 P2：`pressKey` 回执 `DELIVERY_FAILED` 但按键已送达（已修复）

**现象**

- L1 `background_text`（插件，WPF 与 WinForms 各 3 轮）：`computer_cua pressKey` 返回 `DELIVERY_FAILED: 输入未送达目标；不要重复，先重新观察确认`；但夹具同时记录 `keyEvents=1,lastKey=A`，文本实际追加 `a`（WPF `SEEDBG-OKa` / WinForms 同）。官方对应 `pressKey` 回执 `dispatched:true`、效果一致。

**原始驱动回执（直接抓取，非轨迹摘要）**

在自建 WPF fixture 上直接执行 `cua-driver call press_key`（`key:"a"`, `delivery_mode:"background"`）：

```json
{
  "delivery": { "mode": "background" },
  "effect": "unverifiable",
  "escalation": { "reason": "delivery_failed", "target": "foreground" },
  "route": "synthetic_events",
  "hint": "The key was sent but its effect is not confirmed. Read what changed before sending it again.",
  "summary": "📨 Sent a to pid 43416 via PostMessage (not verified). If it didn't land, retry with delivery_mode:\"foreground\"."
}
```

随后 fixture 状态：`text:"aSEED"`、`keyEvents:1`、`lastKey:"A"`。

**调用链与根因**

1. `lib/actions.js:590 key()` 走 `cuaDeliver('press_key', payload, 'auto')`（`:643`）。
2. 驱动后台 `press_key`（`route:"synthetic_events"`，PostMessage 路径）返回 `effect:"unverifiable"`，并附 `escalation.reason:"delivery_failed"` 作为“建议前台重试”的元数据；`summary/hint` 明确说“已发送但未确认”。
3. `lib/receipt.js:198 settleAction()` 调用 `lib/classify.js:83 deliveryFailure(value)`；`outcomeStrings()` 把 `value.escalation.reason` 收进字段集合，`hasExactToken(fields, 'delivery_failed')`（`lib/classify.js:91`）命中，返回 `delivery_failed`，于是 `settleAction` 进入 `delivery` 失败分支（`:202-244`），输出 `ok:false` + “按键未送达：驱动报告投递失败（delivery_failed）...”，并带 `DELIVERY_FAILED` 元数据。
4. PTC `callInner()` 见到内层 `ok !== true`，`receiptToPtcError` 映射为 `PtcError('DELIVERY_FAILED', '输入未送达目标；不要重复，先重新观察确认')`，模型收到失败拒绝。
5. 附带诊断盲区：`lib/trajectory.js:125 driverValue()` 仅从 driver 回执挑 `effect/delivery/route/code/reason/ok/status`，**没有记录 `escalation`、`hint`、`summary`**，所以此前从轨迹只能看到“`effect:unverifiable` 却判 delivery_failed”，无法直接看到 `escalation.reason`；必须直接抓取 CLI 原始输出才能定位。

**为什么测试没有暴露**

- `tests/delivery.foreground.mjs` 的 F19 明确断言 `deliveryFailure({ escalation: { reason: 'delivery_failed' } }) === 'delivery_failed'`；`docs/RUNTIME-PIPELINE.md` §4.3 只描述了 `background_delivery_failed` 是“建议升级前台”，没有覆盖 0.52.13 在 `press_key` background 使用精确 `delivery_failed` 的现实形态。
- L1/L2 之前的真机探针没有把 `pressKey` 的回执与夹具按键计数同时对照；`background_text` 的 oracle 以夹具效果为准，所以功能效果 PASS 掩盖了回执错误。

**影响评估与修复（2026-12-15 已实施）**

- 影响：修复前模型可能因“未送达”而重复按同一个键（例如重复回车/删除）；PTC 场景直接抛错，状态判断失真。
- 修复：`lib/classify.js` 增加窄判定 `isAdvisoryDeliveryEscalation(value)`（对象且 `effect:"unverifiable"`、`escalation.reason:"delivery_failed"`、`escalation.target:"foreground"`）。`deliveryFailure()` 仅在顶层硬字段（`code/error_code/refusal/reason/message/detail/status`，排除 `escalation.reason`）命中 `delivery_failed` 时判硬失败；advisory 形状返回 `null`，落入普通 `unverified` 成功路径（`ok:true`、`actionSent:true`、`dispatchStatus:"possibly_sent"`、`retry:"reobserve"`）。裸 escalation（无 `unverifiable` 证据）或顶层硬信号仍报 `DELIVERY_FAILED`。
- 诊断：`lib/trajectory.js driverValue()` 记录结构化 `escalation`（字符串截断）及 `hasHint/hasSummary` 布尔，不落 `hint/summary` 原文（保持动作文本只记长度/哈希的隐私边界）。
- 测试与验证：`tests/fixtures/driver/shapes.json` 固化 0.52.13 press_key raw 响应；`tests/driver.normalize.mjs` N15b、`tests/delivery.foreground.mjs` F19a–F19g、`tests/delivery.failures.mjs`、`tests/delivery-chain.smoke.mjs` J、`tests/ptc.test.mjs` D13 和 `tests/trajectory.test.mjs` T19 覆盖分类/回执/PTC/轨迹；真机 L1 `background_text` 插件 WPF+WinForms 3 轮均 PASS（`keyReceiptOk` 与 `keyEvents=1`，中位 19.1s），回执见 `dispatched:true/actionSent:true/dispatchStatus:possibly_sent/retry:reobserve/effect:unverifiable`。

#### 4.3 P3：`setValue` 后显式 `showDiff` 报无变化（已修复）

**现象**

L1 `ax_diff` 插件（3 轮一致）：先 `getState(disableDiffing:true)` → `setValue('Input','DIFF-1')`（回执 `effect:"unverifiable"`、`delivery:"unknown"`）→ fixture `text` 已变为 `DIFF-1`；随后 `getState({showDiff:true, disableDiffing:false})` 返回 `changes:{changed:false, summary:"无可见变化", lineCount:0}`，但 `tree` 中已包含 `DIFF-1`。官方 `showDiff` 同时返回 `hasNewValue:true` 与 `hasDiffHeading:true`。

**调用链与根因**

1. PTC `setValue` → `lib/actions.js:971 setValue()`；`cuaCall('set_value')`（`:985`）通常返回 `effect:"unverifiable"`/`delivery:"unknown"`。
2. `postInputVerify()`（`lib/actions.js:110`）因结果不确定调用 `refreshSnapshotState()`（`lib/observe.js:840`）抓一次无截图 `get_window_state` 做输入回读。
3. `refreshSnapshotState()` 在回读同时调用 `diffObserve(target, raw)`（`lib/observe.js:880`）；`lib/observe/diff.js:136` 的 `history.set(key, {..., els: next})` 把差分历史基线推进到“动作后的值”，且用同一个 logical snapshot id 重新 `cacheSnapshot`。
4. 模型下一次显式 `screen_observe`/`getState(showDiff:true)` 再调用 `diffObserve`（`lib/observe.js:762`），此时比较的是已经被内部回读写过的基线（`DIFF-1` vs `DIFF-1`）→ `changed:false`、`summary:"无可见变化"`。
5. 换言之，`postInputVerify` 的“内部验证”与模型可见的“观察差分历史”共用同一份 `observeHistory`，内部验证的副作用消费了用户可见差分。官方没有这层内部刷新，所以 showDiff 能看到变化。

**影响与修复（2026-12-15 已实施）**

- 影响：修复前模型若按工具说明用 `set_value` 设置字段后再 `screen_observe(diff)` 确认，会得到“无可见变化”，可能怀疑未生效并重复输入；`computer_cua getState` 的 `changes` 也失去对刚完成 `setValue` 的指示。
- 修复：`lib/observe/diff.js diffObserve()` 增加 `{ commitHistory = true }` 选项；`commitHistory:false` 只计算差异（含 title/added/removed/changedCount/lines）并保持首访不建基线，不写 `observeHistory`，默认行为与 `diff:false` 仍更新基线不变。`lib/observe.js refreshSnapshotState()` 传递该选项；`lib/actions.js postInputVerify()` 调用 `refreshSnapshotState(..., { commitHistory: false })`，使内部输入回读不消费模型可见差分；`postActionVerify()`/`verifyAfterAction=auto` 保持默认提交行为（文档既有语义）。
- 测试与验证：`tests/action.echo.mjs` E19c/E19d/E30b 覆盖 `set_value`/`type_text` 回读后显式 observe 报告变化、再次观察提交基线；`tests/ptc.test.mjs` C7d/C7e 覆盖 `getState(disableDiffing:true) → setValue → getState(showDiff:true)`；真机 L1 `ax_diff` 插件 3 轮 PASS，`changes={changed:true, summary:"[5] 输入框 “SEED” → “DIFF-1”", lineCount:1}`，树含新值（中位 5.06s）。

#### 4.4 P4：单次操作延迟的结构性成本（非单点 bug）

- 实测中位（L1，3 轮）：官方 vs 插件 — AX 全量 833ms vs 6157ms；截图 503ms vs 4527ms；`selectText` 44.7ms vs 1633ms；`coordinate_click` 1329ms vs 32837ms；系统点击 518ms vs 15597ms；滚动 802ms vs 16073ms；插件 `discovery` 10.7s（`listApps` 2.6s、`getApp` 4.6s、`listWindows` 3.5s）vs 官方 0.79s。
- 根因分层：
  1. **每调用一次 CLI 进程**：`lib/driver/transport.js:127` 每次调用 `spawnImpl(bin, ['call', tool, JSON.stringify(args)])` 启动 `cua-driver.exe`；官方是持久 helper 进程 + named pipe 通信（见官方 `dsh-cua-windows` README），单次往返显著更低。
  2. **PTC 对象层重复解析**：`lib/ptc/tool-app.js:128 getState()` 先 `listWindowsFor`（`lib/ptc/tool-core.js:34` → driver `list_windows`），随后 `screen_observe` 内再 `list_windows` + `get_window_state`；轨迹实测一次 `getState` 触发 `list_apps` 2.3s + `list_windows` 1.1s + `list_windows` 1.1s + `get_window_state` 1.4s（约 5.8s）。`screenshot`（`tool-app.js:200`）、`invoke`/`click` 等也会重新解析 app/window 或确保快照。
  3. **PowerShell sidecar**：`selectText`/`scroll`/`inputGap`/实验后台输入等依赖 `tools/uia-text.ps1`/`uia-scroll.ps1`/`background-input.ps1`，每次启停/PowerShell 启动成本进一步放大。
  4. **调用语义包含安全/校验工作**：每次动作仍检查策略、快照、回执等；这些是插件定位的一部分，不应简单删除。
- 影响与取舍：真实模型任务中，插件在 form/scroll 上反而墙钟更短、步数/token 更少（探测少、无 10–11 次应用授权、AX 更紧凑），说明单次延迟不是唯一决定因素；visual 任务受模型循环影响更大。优化方向（不改当前默认行为）：长期连接替代每次 spawn、在保证快照/token 失效语义下缓存窗口解析、减少 PTC 方法内重复 `list_apps`/`list_windows`；应在官方持久 helper 对比下重新测量。
- **已实施优化（2026-12-15）**：
  1. **PTC 单次调用复用窗口解析**：`getState` 与 `ensureSnapshot` 通过 `AsyncLocalStorage`（现集中在 `lib/request-scope.js withPrefetchedWindows`；当时位于 `lib/observe/target.js`）把同一份原始窗口列表传给 `screen_observe`，跳过 `pickObserveTarget` 的重复 `list_windows`；普通工具调用路径不变，overlay/shell/错误语义保持。`getState` 的 `list_windows` 从 2 次降为 1 次（`list_apps` 1 次）；离线断言见 `tests/ptc.test.mjs` C19/C20。未新增公开参数/schema，未引入跨调用缓存。2026-12-15 复审后将请求作用域迁移到中性 `lib/request-scope.js` 并删除当时已无调用点的 `listWindowsFor` 死代码，语义与调用次数不变。
  2. **UIA sidecar 持久化**：`tools/uia-text.ps1` / `tools/uia-scroll.ps1` 改为按行 JSON 请求/响应的持久 sidecar（启动 `{"ready":true}`、Add-Type 只编译一次、`{"cmd":"shutdown"}` 可退出），`lib/ptc/native.js` 复用 `createPersistentSidecar`（单请求超时 kill+reset、空闲 120s、固定 argv/no shell），`index.js` apply 与 `lib/ops.js` stop 调用 `stopNativeUia()` 清理。离线测试 `tests/ptc.test.mjs` K1–K16b 覆盖复用/超时/重置/停止；真机 L1 `select_text` 插件复跑冷启动 1908ms、后续 276/283ms（中位 283ms，修复前中位 1633ms）；`scroll` 3/3 PASS（见修复后复验）。

#### 4.5 P5：visual 任务的模型循环（任务/夹具 + 模型行为；已修复夹具并验证）

- 证据（修复前）：L2 visual 官方 3/3 PASS（r3 `targetHits=2`）；插件复跑 r1 PASS（205.8s）、r3 PASS（51.3s）、r2 `ENV(timeout)`（362.4s、27 步、28 调用、`targetHits=4`、`targetMisses=0`、2 个工具错误）。
- 根因：夹具红方块点击只写状态 JSON，不更新可见 Status/画板文本；模型无法确认成功。官方 r3 也点击了两次；插件模型在“unverifiable + 先观察确认”的提示下反复 `screen_observe`/缩放/点击，直到 6 分钟上限。该结果不证明动作能力失败（oracle 命中），但证明任务/夹具缺少成功反馈且工具指引会放大模型循环。
- 修复与验证：`evals/lib/cu-compare-fixture.mjs` 红方块命中时更新可见 `Status.Text="TARGET-HIT"` 与 `state.status`（不改变几何/控件名）；`evals/probe-cu-compare-model.mjs` visual 提示说明命中反馈，oracle 改为恰好命中一次（`targetHits===1`）并记录 `hit/singleHit/targetMisses/status`。重跑 L2 visual 两臂各 3 轮（`opencode-go/deepseek-v4.1-flash`，6 分钟超时）：官方 3/3 PASS（149.8/71.4/57.5s，中位 71.4s；均 `targetHits=1, status=TARGET-HIT`）；插件 3/3 PASS（42.5/42.7/39.3s，中位 42.5s；均 `targetHits=1, status=TARGET-HIT`）；无超时/ENV。

#### 4.6 测试缺口与经验

- **真实驱动行为未被离线桩覆盖**：`delivery.failures`/`action.echo`/`human.click`/`action-bounds` 均替换 `cuaDeliver` 或 driver；`delivery-chain` 虽用真实 `cuaDeliver`，但 D 仅覆盖无 `element_token` 的 payload。已把真实 0.52.13 press_key background raw 响应固化到 `tests/fixtures/driver/shapes.json`，并在 `delivery.foreground`/`delivery.failures`/`delivery-chain`/`ptc`/`trajectory` 分别断言投递结果与回执分类。
- **真机 e2e 缺少“动作副作用精确一次”断言**：`live-action.e2e` 没有 click/submit 计数；本对比的 fixture `submits/clicks` oracle 立刻暴露重复。后续主真机探针应加入按钮计数与重复调用检查（`actionGuard` 不能替代投递链内部的幂等断言）；P1/P2 已在 L1 `element_actions`/`background_click`/`background_text` 的 fixture 计数中验证精确一次。
- **顺序断言缺失**：已补 `tests/action.echo.mjs` E19c/E19d/E30b 与 `tests/ptc.test.mjs` C7d/C7e：`set_value`/`type_text` 内部回读后显式 `screen_observe`/`getState(showDiff:true)` 必须报告变化，下一次显式观察再提交基线。
- **轨迹摘要信息不足**：`driverValue()` 现记录结构化 `escalation`（截断）与 `hasHint/hasSummary` 布尔；`hint/summary` 原文因可能含输入内容不落轨迹，由 `tests/trajectory.test.mjs` T19 断言。

#### 4.7 官方 CUA 在本次环境中的行为差异（非本插件缺陷）

- 官方 `background_click` WPF 子项 `clicks=0`（`dispatched:true`）；官方文档已声明 PostMessage 后台鼠标不支持 WPF/WinUI/UWP；WinForms 子项 `clicks=1`。
- 官方 `show` 可恢复最小化窗口，但 `app.activate()` 三轮均返回 `FOREGROUND_DENIED: Windows refused foreground access`，目标未到前台；插件前台激活三轮成功。该差异受 Windows 前台锁与当前桌面状态影响，按实测记录。
- 官方 API 无窗口标题全局发现：模型通过 `listApps` + 逐应用 `getApp/getWindows` 定位，触发 10–11 次应用授权（本探针用临时 consent 插件自动批准）；真实交互会形成多次授权提示。

#### 4.8 探针/环境修正（不计入产品缺陷）

- 夹具滚动项点击 handler 初版未写 `state.status`，导致 oracle 误判；已修正字段并重跑 scroll 全部 6 格。
- cua-driver daemon 在原始 L2 后段停止（`autostart status: registered (not running)`），导致插件视觉 r1 报“守护进程未运行/权限被拒绝”；已执行 `cua-driver autostart kick`，并在 L2 探针每次插件臂运行前/后检查 daemon 状态，异常归为 `ENV(driver_daemon)`，不写成 pass。
- 模型请求/驱动超时原实现丢弃 partial events；已修改 `host-probe.mjs` 保留超时输出，并在 L2 记为 `ENV(timeout)`（form official r3 首次超时已复跑通过；visual plugin 原始超时/受 daemon 影响的轮次按复跑结果评估）。

### 5. 边界与公平性说明

- **L2 汇总（修复前工作树；合并原始报告与修正后的复跑）**：form 官方 3/3 PASS、插件 3/3 PASS（但均 `submits=2`）；scroll 官方 3/3 PASS、插件 3/3 PASS；visual 官方 3/3 PASS、插件 2 PASS + 1 ENV(timeout，目标已命中 4 次)。官方每次运行产生 10–11 次 auto-consent 批准、0–1 个模型工具错误；插件 0 consent，visual r2 有 2 个工具错误。插件在 form/scroll 上墙钟更短、步数与 token 更少；官方 visual 更快更稳。
- 官方臂通过临时 headless profile + 自动授权插件运行，未比较 Web 权限卡、预览、动画、会话面板等 UI 体验；`cua-mcp` 的 L1 配置开启系统输入并与插件能力对等配置；官方默认关闭系统输入/应用的差异在本文配置中明确记录，不当作能力缺陷。
- 官方 `background_click` WPF 失败与官方文档“PostMessage 鼠标不支持 WPF/WinUI/UWP”一致；插件 `background_*` 的重复点击来自默认 auto 升级策略，不是外部干扰（修复前数据；§4.1 已修）。
- 修复前视觉任务夹具的红方块点击没有可见文本反馈，模型无法通过 Status 确认成功，导致多次点击与循环（官方 r3 hits=2；插件 r2 hits=4 后 6 分钟超时）；这是任务/夹具设计限制，不把超时写成 PASS，也不把目标命中写成整任务完成。修复夹具（命中更新可见 Status=`TARGET-HIT`）与 oracle（恰好命中一次）后重跑：官方与插件各 3/3 PASS 且均 `targetHits=1`，无超时/ENV（官方中位 71.4s、插件 42.5s）。
- 单机脏桌面、无提权、无多显示器/远程桌面/跨 IL；n=3 仅作方向性实测，模型采样与桌面状态会带来方差。模型路由偶发 6 分钟超时、cua-driver daemon 中途停止均按 ENV 记录并复跑，不混入产品能力失败。
- 本机 `~/.dsh` 与全局 npm 包未修改；所有 DSH_HOME/profile/helper 副本/fixture 都在临时目录；测量报告不进入仓库（`evals/headless-runs/` 已 gitignore，本次报告在 `%TEMP%`：`cu-compare-l1-full.json`、`cu-compare-l2-full.json`、`cu-compare-l2-rerun-*.json`、`cu-compare-l2-combined.json`、`cu-compare-l1-postfix.json`、`cu-compare-l2-postfix-form-plugin.json`、`cu-compare-l1-p2p3-fix.json`、`cu-compare-l1-p4-sidecar.json`、`cu-compare-l1-fix-official.json`、`cu-compare-l1-fix-plugin.json`、`cu-compare-l2-visual-fix-official.json`、`cu-compare-l2-visual-fix-plugin.json`）。

### 6. 修复后复验（2026-12-15）

#### 6.1 全量 L1（17 用例 × 单臂 × 3 轮；报告 `%TEMP%/cu-compare-l1-fix-official.json` / `cu-compare-l1-fix-plugin.json`）

- 官方：**16/17 PASS**（仅 `background_click` WPF 子项 3/3 FAIL，与官方 PostMessage 鼠标不支持 WPF/WinUI 一致；`show_activate` 本轮 3/3 PASS，修复前 FOREGROUND_DENIED 归因桌面前台状态/方差）；54 fixture 精确关闭、`forced=0`；剪贴板 2/3 恢复（1 个原始内容非文本未恢复，如实记录）。
- 插件：**17/17 PASS**（`element_actions` 3/3 `submits=1`；`background_click` WPF/WinForms 3/3 `clicks=1`；`background_text` 3/3 `keyReceiptOk=true`、`keyEvents=1`；`ax_diff` 3/3 `changed=true`；`select_text` 3/3 `selectedText=BETA`；`scroll`/`drag`/`paste`/`system_input`/`input_gap`/`coordinate_click`/`show_activate`/`error_semantics` 均 PASS）；54 fixture 精确关闭、`forced=0`；剪贴板 3/3 恢复。
- 关键耗时（中位，ms；修复前插件 → 修复后插件；同轮官方修复后对照）：

| 用例 | 官方 post | 插件 pre | 插件 post | 说明 |
|---|---|---|---|---|
| ax_full | 986.4 | 6156.6 | 4825.7 | 预取/调用数下降 |
| element_actions | 1632.7 | 22426.7 (FAIL 重复提交) | 17639.9 (PASS submits=1) | P1 修复后无重复执行 |
| background_text | 846.9 | 21926.9 (回执错误) | 19449.2 (PASS keyReceiptOk) | P2 修复 |
| background_click | 633.9 (FAIL WPF) | 12333.8 (FAIL 双击) | 8752 (PASS clicks=1) | P1 修复 |
| ax_diff | 897.3 | 5501.7 (changed=false) | 6626.8 (PASS changed=true) | P3 修复（全量轮次受桌面/负载方差） |
| select_text | 55.9 | 1632.9 | 303.6 | 持久 UIA sidecar 复用（定向跑 283.4ms） |
| paste | 1357.4 | 21417.1 | 20160.4 | 仍受单次 CLI spawn 主导 |
| coordinate_click | 1645.4 | 32836.7 | 36167.4 | 方差/残余结构成本，未宣称追平 |

- 说明：全量插件臂运行期间有文档编辑/离线门禁并发，单次延迟仅作方向性；P2/P3 定向跑（`cu-compare-l1-p2p3-fix.json`）与 P4 sidecar 定向跑（`cu-compare-l1-p4-sidecar.json`）在不并发负载下得到 background_text 中位 19.1s、ax_diff 5.06s、select_text 283.4ms；不把修复后的单项改善推广为整体性能追平官方（官方持久 helper + named pipe 结构优势仍在）。

#### 6.2 P5 visual L2 复验（同宿主/模型，报告 `%TEMP%/cu-compare-l2-visual-fix-*.json`）

- 官方：**3/3 PASS**，wall 149.76/71.41/57.51s（中位 71.4s），每轮 `targetHits=1,targetMisses=0,status="TARGET-HIT"`，11 consents/轮。
- 插件：**3/3 PASS**，wall 42.45/42.73/39.25s（中位 42.5s），每轮 `targetHits=1,targetMisses=0,status="TARGET-HIT"`，0 consent。
- 两臂均无 ENV/timeout；夹具精确 HWND/PID 关闭。

#### 6.3 离线与残余边界

- 测试/门禁（P2–P5 修复后、优化前）：`npm test` 37 套/1205 项（0 失败）、语法 97/97、`docs:check` 16 项、pack 106 文件；P4 残余为每次驱动调用 spawn CLI（未引入假持久协议），P2/P3 语义与文档已同步。本轮优化后见 §7。
- 真机 `probe-uia-text.mjs` 持久协议复跑 **8/8 PASS**；无残留 UIA sidecar PowerShell 进程；未 commit/push/tag/publish。

### 7. 优化后复验（2026-12-15，0.7.0 后未发布工作树）

> 本节只记录优化后的插件单臂数据；官方臂不重跑。测量脚本：[probe-plugin-perf.mjs](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/evals/probe-plugin-perf.mjs)（`evals/` 不进 npm 包）。默认配置指 `lib/config.js` 默认值（`passwordScan:auto`、`actionGuard:on`、`observeDedup:summary`、`maxElements:120`、`ptcBridge:off`）；`default-ptc` 仅额外打开 `ptcBridge`；`ablation` 为原对比探针的消融配置（`passwordScan/actionGuard/observeDedup:off`、`maxElements:300`、`ptcBridge:on`）。报告在 `%TEMP%`：`cu-plugin-perf-before.json`、`cu-plugin-perf-before-instrumented.json`、`cu-plugin-perf-after-final.json`、`cu-plugin-perf-after-instrumented.json`。

#### 7.1 优化项

1. **驱动持久 MCP transport**：Windows 上默认通过官方 `cua-driver mcp --socket \\.\pipe\cua-driver` 的 stdio JSON-RPC 调用，复用同一驱动进程；初始化/旧驱动（0.23.2 无 `mcp`）失败自动回退每次 `call` 的 CLI，`CUA_DRIVER_TRANSPORT=cli` 可强制旧路径。MCP 的 image content block 归一化为 CLI 的 `screenshot_png_b64`/`screenshot_mime_type`。
2. **密码扫描持久 sidecar**：`tools/uia-password-scan.ps1` 改为启动一次 `Add-Type` + 逐行 JSON；`lib/passwordScan.js` 复用 `createPersistentSidecar`，失败/超时仍返回 `null`，`apply`/`computer_stop` 调用 `stopPasswordScan()`。
3. **PTC 请求作用域**：`computer_cua` 单次调用内共享并并行 `list_apps`/`list_windows`；`getApp` 不再二次 `appRecord`；`launch` 后失效缓存；不跨调用缓存。
4. **坐标动作链**：`bringToFrontAndRun` 在 `previous_fg_hwnd == 目标 window_id` 时跳过“恢复自己”；坐标点击的装饰性 `move_cursor` 与 capture-only 并行发起（click 前都完成；capture 失败仍阻断）。
5. **输入焦点 settle**：MCP 把点击降到百毫秒级后，WPF 上 rapid click→无功 type 实测丢前缀（`BG-OK` 变 `-OK`）；无 element 的输入若同窗口 1s 内刚点击，最多等 300ms 让焦点建立（只影响该窄路径）。

#### 7.2 延迟（同一台 Windows 11 / 0.52.13 / 3 轮中位）

| 用例 | default 前 | default 后 | 变化 |
|---|---:|---:|---:|
| ax_full | 4,543ms | **762ms** | −83% |
| ax_repeat（同窗口两次） | 9,288ms | **1,366ms** | −85% |
| native screenshot | 4,775ms | **749ms** | −84% |
| element_actions（`submits=1`） | 16,564ms | **2,955ms** | −82% |
| background_click（WPF） | 7,579ms | **1,689ms** | −78% |
| background_text（WPF） | 10,588ms | **1,913ms** | −82% |
| coordinate_click（含 activate） | 14,351ms | **1,541ms** | −89% |

| PTC / default-ptc | 前 | 后 | 变化 |
|---|---:|---:|---:|
| ptc_getState | 7,014ms | **2,109ms** | −70% |
| ptc_click | 10,903ms | **2,131ms** | −80% |
| ptc_typeText | 16,193ms | **3,853ms** | −76% |
| ptc_selectText | 26,070ms | **8,102ms** | −69% |
| ptc_paste | 24,002ms | **5,021ms** | −79% |

消融配置同样受益：`ax_full` 2,684→434ms、`element_actions` 14,796→2,531ms、`coordinate_click` 15,352→1,040ms、`ptc_getState` 6,214→2,536ms、`ptc_selectText` 25,326→7,852ms（均 3/3 PASS）。以上是单机、脏桌面、n=3 的方向性数据，不构成对其他机器/驱动版本的承诺；`background_text` 包含 300ms settle，仍比优化前快约 5.5 倍。

#### 7.3 驱动调用分解与精确一次

- instrumented 轮次（每用例 1 轮）中，驱动调用次数大多不变（MCP 的收益主要是消除每次调用 spawn，而不是减少语义动作）；`coordinate_click` 从 **9→8** 次（`bring_to_front` 3→2），`ptc_paste` 从 **15→14** 次（`bring_to_front` 3→2），与“previous==目标时跳过恢复”一致。
- 精确一次：优化后 `element_actions` `submits=1`、`background_click` `clicks=1`、`coordinate_click` `clicks=1`（probe 72/72 PASS，cleanupFailures=0）；`probe-cu-compare` 选定插件用例 3/3 PASS；`live-action.e2e 3` **33/33**；`probe-safety-runtime` **13/13**；`probe-ptc-live --case paste` **8/8**、`--case inputgap` **8/8**；`verify-runtime` 在 MCP 与 `CUA_DRIVER_TRANSPORT=cli` 两种 transport 下均 **18/18**。

#### 7.4 驱动持久连接结论（0.52.13）

- 实测 `cua-driver platform 0.52.13` 公开支持 `mcp`（stdio JSON-RPC）、`serve`/`--socket`（默认 Windows 命名管道 `\\.\pipe\cua-driver`）与 `call --socket`；本实现只依赖该公开协议，不逆向内部 daemon IPC。0.23.2 无 `mcp` 时按初始化失败自动回退 CLI（离线 fake 覆盖 + 真机 `CUA_DRIVER_TRANSPORT=cli` 18/18）。
- 0.52.13 MCP transport lease 会拒绝复用被旧 transport 占用的 `session` 标签（`session_unavailable`）；默认 `CUA_SESSION` 改为按进程生成 `dsh-win-computer-use-<pid>`（仍可被 `CUA_SESSION` 覆盖），避免跨插件进程/历史会话冲突。MCP 子进程由 `apply`/`verify-runtime` 显式收尾；CLI 每次调用的残余成本仍是 fallback/旧驱动路径的结构性边界。

## 附录 B：2026-12-15 对比测试详细表（原 docs/CU-COMPARE.md §2–§4，rc.2 历史）

> 以下为 2026-12-15 dsh 0.3.0-rc.2 二次复跑（EVIDENCE §59）的 L1/L2 详细表与总体统计；2026-12-17 rc.3 复跑见 EVIDENCE §66 与当前 [docs/CU-COMPARE.md](CU-COMPARE.md)。保留原记录不改写。

## 2. 最新 L1 确定性操作矩阵结果（17 用例 × 双臂 × 3 轮）

| 用例 | 官方 CUA | 本插件 | 关键观察 |
|---|---|---|---|
| 能力清单 | PASS 3/3（中位 76.3ms；首轮 4342.6ms） | PASS 3/3（中位 0.3ms；首轮 733.9ms） | 官方 25 方法（含 `toggleMouse`/`sendKeyEvent`）；插件 23 方法（缺二者）。两者 `systemInput:true`、`coordinateSpace:"screenshot-pixels"`、`keyboard:["window"]`；插件 `platform:"win32"`、`systemInputMode:"foreground"`、driver `modern`（`pointerCapture:true`、`moveCursorScreen:true`）。 |
| 应用/窗口发现与身份 | PASS 3/3（906.1ms） | PASS 3/3（3458.5ms） | 官方 appCount=12、app id 为 exe 路径且无 pid、windowId 字符串；插件 appCount=16、`pid:<pid>` handle、windowId 数字且 `matchesByHwnd:true`；插件 stepMs：`listApps` 1507、`getApp` 1152.1、`listWindows` 1113.2。 |
| AX 全量读取 | PASS 3/3（828.2ms） | PASS 3/3（1456.4ms） | 均找到 `Input/Submit/Status/ClickMe/CUA-ITEM-01`；官方 87 nodes / 8765 bytes；插件 51 elements / 2856 bytes。 |
| AX 差分读取 | PASS 3/3（932ms） | PASS 3/3（1658.9ms） | 修改 Input 为 `DIFF-1`：官方 `hasNewValue=true,hasDiffHeading=true`；插件 `setValue` 429.3ms，`changes.changed=true`（`[5] 输入框 “SEED” → “DIFF-1”`）且树含新值。 |
| 窗口截图 | PASS 3/3（579.9ms） | PASS 3/3（1292.1ms） | 官方 942×801 PNG / 23054 bytes；插件 940×799 PNG / 39519 bytes（bounds 942×801）、attachment 存在。 |
| 元素 setValue + invoke | PASS 3/3（1761.4ms） | PASS 3/3（5173.3ms） | 两者均 `submits=1`、终态 `SUBMITTED:ELEM-1`；插件 invoke 回执 `delivery:"background"`、`effect:"unverifiable"`，未重复执行。 |
| 后台文本/按键 | PASS 3/3（966.5ms） | PASS 3/3（4989.9ms） | WPF 与 WinForms 均观察到文本 `BG-OK` 与 `keyEvents=1,lastKey=A`；插件 `keyReceiptOk=true`、前台 HWND 前后不变。 |
| 后台点击 | FAIL 0/3（691ms） | PASS 3/3（2417.7ms） | 官方 WPF `clicks=0`（官方[已知限制](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/computer-use/cua-windows/README.zh.md#known-limitations-and-deferred-work)：mouse-in-pointer 的 WPF 不支持后台鼠标），WinForms 子项通过；插件 WPF/WinForms 均 `clicks=1`。 |
| 系统输入（前台点击） | PASS 3/3（758.6ms） | PASS 3/3（2477.8ms） | 两者均激活窗口并以前台/系统输入点击 `ClickMe` 一次；foreground HWND 前后一致（恢复原前台）。 |
| 输入空隙 `USER_ACTIVE` | PASS 3/3（1044.7ms） | PASS 3/3（2054.7ms） | 立即点击均被拒绝 `clicks=0`（官方 rejectMs 1050、插件 2014.2）；静默后均成功 `clicks=1`（官方 acceptMs 68.5、插件 176）。 |
| 相对/截图像素坐标点击 | PASS 3/3（1677ms） | PASS 3/3（6896.1ms） | 相对与截图坐标均命中 `ClickMe`；官方 px 311,139（942×801），插件 px 310,139（940×799）。 |
| 滚动 | PASS 3/3（1103.8ms） | PASS 3/3（5394.2ms） | 均实际滚动；官方 scrollOffset=48；插件 UIA ScrollPattern `moved:true,attempted:10,scrolled:10`，offset 0→160（percent 0→23.81）。 |
| 拖拽 | PASS 3/3（1708.3ms） | PASS 3/3（4767.7ms） | 相对坐标拖拽均 `dragCompleted=true`（官方 33 moves / 插件 40 moves）。 |
| `selectText` | PASS 3/3（56.5ms） | PASS 3/3（263.7ms；首轮 1704.5ms） | 均选中 `BETA`（selectionStart=6, selectionLength=4）；插件持久 UIA sidecar 首轮冷启动后中位 263.7ms。 |
| `paste` | PASS 3/3（1418.4ms） | PASS 3/3（4070.2ms） | 均写入 `SEEDPASTE-OK`；插件 `clipboardOverwritten:true`；6 次运行后剪贴板 6/6 恢复。 |
| `show`/`activate` | **FAIL 0/3**（247.9ms） | PASS 3/3（2175.5ms） | 官方 `show` 恢复原位但 `activate` 均返回 `FOREGROUND_DENIED`（fixture 未到前台，前台停在用户 Notepad HWND 35395202）；插件 `show` 2400.3ms + `activate` 1097.9ms，fixture 到前台。 |
| 失败/错误语义 | PASS 3/3（980.9ms） | PASS 3/3（0.6ms） | 非法元素/未知方法/非法参数/关闭窗口：两者均结构化拒绝且 fixture 状态不变；插件 `STALE_SNAPSHOT`/`INVALID_ARGUMENT`/`APP_NOT_FOUND`，官方 `INVALID_ELEMENT`/`WINDOW_CHANGED`。 |

L1 汇总：**本插件 17/17 PASS；官方 15/17 PASS**。官方两处失败分别为 `background_click` 的 WPF 子项（官方[已知限制](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/computer-use/cua-windows/README.zh.md#known-limitations-and-deferred-work) 公开的 mouse-in-pointer WPF 后台鼠标限制）与 `show_activate`（受桌面前台被用户 Notepad 占用影响，是环境方差；插件对应项 3/3 PASS）。**108 个 fixture 窗口全部精确关闭**（`forcedExactPid=0`）、剪贴板 **6/6** 恢复、残留 helper/MCP 进程检查干净。

**L1 性能口径阅读**：官方经 MCP stdio + REPL 往返，插件经进程内包装 + 真实 `cua-driver 0.52.13`（MCP 持久 transport）；不是纯算法基准。最新一轮中单次延迟官方仍低于插件（如 AX 828ms vs 1456ms、截图 580ms vs 1292ms、`selectText` 56.5ms vs 263.7ms、坐标点击 1677ms vs 6896ms），差距较早期轮次已明显收窄；插件默认路径的最新独立性能数据见 §5。

## 3. 最新 L2 同模型端到端结果（3 任务 × 双臂 × 3 轮）

- 合计 **两臂各 9/9 PASS**，无 ENV/timeout；18 个 fixture 全部精确关闭、`forcedExactPid=0`、`fatal=null`。
- 模型消耗方向：插件 steps/calls 更低、非缓存输入更少；详细 usage 见 `%TEMP%/cu-compare-l2-rerun.json`（不入库）。

| 任务 | 官方 CUA（3 轮中位） | 本插件（3 轮中位） | 插件收益（中位） |
|---|---|---|---|
| form（改 Input → Submit → `SUBMITTED:L2-FORM-7K2`） | 3/3 PASS；95.6s / 10 steps / 9 calls；13 consent/轮 | **3/3 PASS；35.9s / 6 steps / 5 calls；0 consent** | wall −62%，steps −40% |
| scroll（滚动找 `CUA-ITEM-27` 并点击） | 3/3 PASS；155.3s / 15 steps / 14 calls；13 consent/轮 | **3/3 PASS；54.7s / 8 steps / 7 calls；0 consent** | wall −65%，steps −47% |
| visual（点击画板红方块） | 3/3 PASS；91.2s / 9 steps / 8 calls；13 consent/轮 | **3/3 PASS；31.7s / 4 steps / 3 calls；0 consent** | wall −65%，steps −56% |

- Oracle 终态：form 两臂均 `submits=1`、`text=L2-FORM-7K2`、`status=SUBMITTED:L2-FORM-7K2`；scroll 两臂均 `selected=CUA-ITEM-27`、`status=SELECTED:CUA-ITEM-27`（官方 scrollOffset=624，插件 672）；visual 两臂均 `singleHit=true,targetHits=1,targetMisses=0,status=TARGET-HIT`。
- 工具错误：官方 form 三轮 `[1,1,0]`（中位 1 次，模型自恢复），scroll/visual 0；插件全部任务 0 次。
- 非缓存输入 token 中位：官方 form 19,900 / scroll 27,162 / visual 20,645；插件 form 12,841 / scroll 16,202 / visual 5,439。
- 官方每轮 13 次 auto-consent（由临时 consent 插件自动批准，仅用于对齐能力）；插件 0 次。

## 4. 总体统计（成功率 / Token / 时间 / 事件次数）

> 口径：本节只汇总 2026-12-15 最新一轮的 L1（17 用例 × 双臂 × 3 轮）与 L2（3 任务 × 双臂 × 3 轮 = 18 次运行）数据；成功率按独立 oracle / fixture 终态判定，不采信模型自述；ENV/timeout/SKIP 不计入 PASS。Token 取自 provider usage（`inputTokens` 为非缓存输入、`cacheReadTokens` 为缓存读取、`outputTokens` 为输出，`totalTokens` 含缓存读取；本轮 `cacheWriteTokens=0`、`reasoningTokens=0`）。

### 4.1 成功率分析

| 层 | 官方 CUA | 本插件 | 说明 |
|---|---|---|---|
| L1 用例（17） | **15/17 = 88.2%** | **17/17 = 100%** | 官方失败 2 项：`background_click`（官方已知的 WPF 后台鼠标限制）、`show_activate`（用户 Notepad 前台环境）；插件全部通过 |
| L1 执行轮次（51/臂） | **45/51 = 88.2%** | **51/51 = 100%** | 同一失败项各 3 轮 |
| L2 任务运行（9/臂） | **9/9 = 100%** | **9/9 = 100%** | 两臂均无 FAIL/ENV/timeout；oracle 终态均正确 |
| 合计（L1 轮次 + L2 运行，60/臂） | **54/60 = 90.0%** | **60/60 = 100%** | 粗略合并，仅用于总览；L1 为确定性用例、L2 为模型任务 |
| 独立默认路径 perf（仅插件） | — | **72/72 = 100%** | `probe-plugin-perf` default/ablation ×3 轮；`cleanupFailures=0` |

- L2 工具错误：官方共 **2** 次（全部在 form：三轮 `[1,1,0]`，模型自行恢复），本插件 **0** 次；官方 L1/L2 的 auto-consent 均由临时探针自动批准，不代表真实交互体验。
- L2 功能正确性之外，本轮两臂的副作用计数均精确一次：form `submits=1`（两臂全部运行）、visual `targetHits=1,targetMisses=0,singleHit=true`（两臂全部运行）、scroll 均到达 `SELECTED:CUA-ITEM-27`。

### 4.2 Token 消耗分析

| 指标（L2，双臂各 9 次运行合计） | 官方 CUA | 本插件 | 插件相对官方 |
|---|---:|---:|---:|
| 非缓存输入 token | 236,034 | **103,336** | **−56.2%** |
| 缓存读取 token（cacheRead） | 1,795,584 | **559,872** | **−68.8%** |
| 输出 token | 34,807 | **6,986** | **−79.9%** |
| **总 token** | **2,066,425** | **670,194** | **−67.6%** |
| 单次运行总 token（中位） | 178,257 | **63,056** | −64.6% |
| 单次运行输出 token（中位） | 3,156 | **557** | −82.4% |
| 缓存命中率 `cacheRead/(cacheRead+非缓存输入)` | 88.4% | 84.4% | −4.0pp |

| 任务（总 token 中位） | 官方 CUA | 本插件 | 插件相对官方 |
|---|---:|---:|---:|
| form | 152,245 | **63,056** | −58.6% |
| scroll | 280,514 | **99,896** | −64.4% |
| visual | 135,332 | **41,334** | −69.5% |

- L1 无模型参与，**token 消耗为 0**；Token 差异只体现在 L2。
- 插件缓存命中率略低于官方，但步数/调用数更少、输出更短，总 token 仍下降约 2/3；token 收益主要来自更少的模型循环次数与工具调用次数，而不是单步 prompt 更短。
- 官方 `cua_run_code` 把多次桌面操作打包在单次工具调用内，单步上下文更长；插件以更细粒度工具调用完成同样任务，最终总输入/输出 token 更低。

### 4.3 时间分析

| 指标 | 官方 CUA | 本插件 | 插件相对官方 |
|---|---:|---:|---:|
| L2 9 次运行总 wall | 1,173.3s | **382.9s** | **−67.4%** |
| L2 单次运行 wall（均值） | 130.4s | **42.5s** | −67.4% |
| L2 单次运行 wall（中位） | 121.5s | **35.9s** | −70.4% |
| L2 form 中位 wall | 95.6s | **35.9s** | −62.4% |
| L2 scroll 中位 wall | 155.3s | **54.7s** | −64.8% |
| L2 visual 中位 wall | 91.2s | **31.7s** | −65.2% |
| L1 各用例中位耗时之和 | 15,737ms | 48,548ms | 插件为官方约 3.1× |
| L1 用例中位耗时（17 个用例的中位） | 932ms | 2,418ms | 插件为官方约 2.6× |

- L2 时间收益来自更少的步骤与工具调用：本轮插件所有 3 个任务的中位 wall 均下降 62%–65%。
- L1 单次操作延迟仍以官方更低（官方持久 helper + named pipe 结构；插件经 MCP 持久 transport 已较早期明显收窄）：17 个用例中仅 `capabilities`（0.3ms vs 76.3ms）与 `error_semantics`（0.6ms vs 980.9ms）插件更快，其余 15 个驱动路径官方更快；插件最慢用例为 `coordinate_click` 6896ms、`scroll` 5394ms、`element_actions` 5173ms、`background_text` 4990ms、`drag` 4768ms。
- 插件默认路径的最新独立性能数据见 §5；L1 单操作耗时与 L2 端到端 wall 不是同一口径，但两者共同说明：**在真实模型任务中，更少的模型步数/工具调用抵消了单次操作延迟差距**。

### 4.4 事件次数分析

**L2 模型/工具事件（双臂各 9 次运行合计）：**

| 事件 | 官方 CUA | 本插件 | 插件相对官方 |
|---|---:|---:|---:|
| 模型 steps 合计 | 108（均值 12.0，中位 11，范围 8–17） | **59（均值 6.6，中位 6，范围 4–11）** | **−45.4%** |
| 工具调用合计 | 99（均值 11.0，中位 10；全部 `cua_run_code`） | **50（均值 5.6，中位 5；`screen_observe` 29 + `computer_do` 21）** | **−49.5%** |
| 工具错误合计 | 2（全部 form） | **0** | −100% |
| auto-consent 合计 | 117（13/轮） | **0** | −100% |
| 官方内部操作计数（`operationCount`） | 579（平均 5.85 操作/`cua_run_code`） | 未按同口径插桩 | — |
| 副作用精确一次（oracle） | form `submits=1`；visual `targetHits=1`；scroll 命中 | 同左 | 两臂均无重复副作用 |

- `steps` 与工具调用之差（两臂各 9）对应无工具调用的步骤；官方一个 `cua_run_code` 调用内部可执行多个桌面操作（平均约 5.85 个），因此“工具调用数”不能直接等同于实际桌面动作数，插件的 50 次调用为更细粒度的直接操作。
- 官方 117 次 consent 全部是应用访问授权（临时探针自动批准）；本插件 0 次，模型无需经历授权往返。

**L1 确定性与清理事件（最新一轮）：**

| 事件 | 数值 |
|---|---:|
| L1 执行轮次（17 用例 × 2 臂 × 3 轮） | 102（51/臂） |
| L1 fixture 窗口（WPF/WinForms） | 108，全部精确关闭；`forcedExactPid=0` |
| L1 剪贴板恢复 | 6/6 |
| L1 官方失败轮次 | 6（`background_click` 3 + `show_activate` 3） |
| L2 fixture 窗口 | 18，全部精确关闭；`forcedExactPid=0` |

### 4.5 统计结论

- **成功率**：最新一轮插件在 L1 与 L2 全部通过（60/60 执行轮次）；官方 L1 受 WPF 后台点击已知限制与用户 Notepad 前台环境各丢 3 轮，合计 54/60（90.0%），L2 两臂均 9/9。
- **Token**：插件 L2 总 token 670,194 vs 官方 2,066,425（**−67.6%**），输出 token −79.9%，非缓存输入 −56.2%；L1 无模型 token。
- **时间**：插件 L2 总 wall 382.9s vs 1,173.3s（**−67.4%**）；但 L1 单次操作延迟仍高于官方（各用例中位耗时之和约 3.1×），两种口径不可混用。
- **事件次数**：插件 steps −45.4%、工具调用 −49.5%、工具错误 2→0、auto-consent 117→0；L1+L2 共 126 个 fixture 全部精确关闭，无重复提交副作用。
- 以上为单机、脏桌面、n=3 的方向性结果；不构成对其他机器/驱动版本的承诺，完整边界见 §6。

## 61. 2026-12-15 0.8.0 发布前门禁与发布准备

- 版本：0.8.0（版本 bump 提交 `c30140b`）；发布前门禁在该干净提交上执行；当时桌面已无用户 Notepad（`NO_NOTEPAD`）。
- 离线与打包：`npm run check` **907 项通过**（语法 100/100、docs:check 16、tasks 907）；`npm test` **37 套 / 1240 项 / 0 失败**；`npm pack --dry-run --json` **108 文件**；`git diff --check` exit 0。
- 真机运行时/动作/安全：`node verify-runtime.mjs` **18/18**（默认 MCP）与 `CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` **18/18**；`node tests/live-action.e2e.mjs 3` **33/33**；`node evals/probe-safety-runtime.mjs` **13/13**。
  - live-action 结束后脚本留下测试 Notepad 标签/窗口（未自动关闭）：先按精确 HWND `58594284`（标题 `无标题 - Notepad`、PID 41388）与随后出现的 HWND `44831582`（标题 `LIVE-E2E-508137.txt - Notepad`、同 PID）用 UIA `WindowPattern.Close` 校验标题/PID 后关闭；复核 `NO_NOTEPAD`；未按进程名杀任何进程。
- Eval oracle：
  - `node evals/verify-oracles.mjs --stage S4` 首次：**15/17 PASS + 1 ENV + t13 SKIP**；`t17` 为 ENV `browser/Excel unavailable: no text exposed`（Chrome PDF viewer 首次未暴露 UIA 文本，日志 `evals/verify-runs/2026-12-15T15-13-56`）。
  - 单跑 `node evals/verify-oracles.mjs --tasks t17 --stage S4`：**1/1 PASS**（日志 `2026-12-15T15-25-20`）；重跑 `--stage S4`：**16/17 PASS + t13 SKIP**（日志 `2026-12-15T15-25-52`）。
  - 全量 `node evals/verify-oracles.mjs`：**40/41 PASS + t13 SKIP**（exit 0；日志 `2026-12-15T15-33-34`）。
- 默认路径性能：`node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3 --out %TEMP%/rel08-perf.json`：**72/72 PASS**，`cleanupFailures=0`、72 fixture 全部精确关闭、`forcedExactPid=0`、剪贴板恢复 6/6、`fatal=null`。
  - 最新中位（ms）：default `ax_full` 959.3、`ax_repeat` 1719、`native_screenshot` 856.9、`element_actions` 3573.2、`background_click` 1710.9、`background_text` 1731.5、`coordinate_click` 1858.7；default-ptc `ptc_getState` 2309.6、`ptc_click` 2711.8、`ptc_typeText` 3898.9、`ptc_selectText` 8379.7、`ptc_paste` 4882.3；ablation `ax_full` 554.2、`element_actions` 2725.4、`coordinate_click` 1385.8、`ptc_getState` 1806.8、`ptc_click` 2136.5、`ptc_typeText` 3322.1、`ptc_selectText` 7617.1、`ptc_paste` 4999.4。
- 清理/残留检查：live/perf 后无 Notepad、无残留 helper/MCP 进程；未按进程名杀进程；未触碰用户 Firefox 窗口。
- 结论：0.8.0 发布前门禁通过。发布动作（commit/tag/push/npm publish/web profile 部署）在后续提交与本文件后续记录中更新。

## 62. 2026-12-15 0.8.0 发布记录（tag/npm/web profile）

- 发布提交：`c04401b`（`0.8.0 发布前门禁复核：门禁记录与状态同步`）；注解 tag `v0.8.0` 指向该提交并已推送 `origin/main` 与 `origin/v0.8.0`（`git ls-remote` 校验 `c04401b617f82f1fca2847391d77e0ef5a3f45a3`）。
- npm：`npm publish --access public` 成功发布 `dsh-win-computer-use@0.8.0`（tarball 108 文件，package size 712.4 kB / unpacked 2.0 MB，shasum `41e9a97d8d5f8b16daee07c5bdddcc7c60ecdbd2`）；registry 传播后 `npm view dsh-win-computer-use version dist-tags` 返回 `0.8.0` / `latest: 0.8.0`。
- web profile 部署：备份原 0.7.0 目录为 `dsh-win-computer-use.0.7.0-kept`，备份 profile `package.json` / `pnpm-lock.yaml` 为 `.bak-pre-0.8.0-*`；`dsh plugin --profile web add dsh-win-computer-use@0.8.0` exit 0（pnpm 安装完成）；`dsh --profile web --dump-config` 含 `dsh-win-computer-use`；`restart-dsh-capture.ps1` 重启 dsh web 成功，3080 监听（PID 32580），HEAD `/` 返回 401；部署目录 `package.json` 版本 0.8.0。
- 重启日志：`web-latest.err.log` 无 dsh-win-computer-use 加载错误；存在两个既有无关告警（`dsh-rules-manager@1.7.0` 与 dsh 0.3.0-rc.2 不兼容被跳过；`dsh-background-agents` 的 continuable subagent provider 错误），不冒称由本插件引起或已修复。
- 会话内 UI 冒烟待用户侧执行（`computer_do status` / `screen_observe`）。

## 63. 2026-12-16 dsh 0.3.0-rc.3 官方 CU 更新兼容、审批超时与输入安全加固（未发布）

- 上游依据与发布状态：先对 `deepseek-ai/deepseek-harness` master HEAD `d87fa15`（2026-12-16 15:47 +0800，包版本线 0.3.0-rc.3）与本地 npm `0.3.0-rc.2` 做源码/文档静态差异分析；随后 npm 发布 `0.3.0-rc.3`，本机全局 `dsh` 升级 `0.3.0-rc.3`（`dsh --version` 确认，嵌套官方包核对为 rc.3 版本线），`devDependencies` 升至 `@deepseek-ai/dsh-tools 0.3.0-rc.3` / `@deepseek-ai/schemastery 3.20.1`（peer 范围不变，lockfile 同步）。未改动用户 `~/.dsh`；全局 profile 保持用户状态。
- 实现：
  - `lib/tool-defs/meta.js`：provider 冲突提示补充 dsh 0.3.0-rc.3+ 官方自动电脑操作默认开启与 `ui-cua.enabled: false` 关闭指引；`computer_do status` 增加全局输入安全锁存行。
  - `lib/config.js` / `lib/policy.js` / `lib/authorize.js`：新增嵌套 `autonomy.approvalTimeoutMs`（正整数或 false，默认 false）；仅正整数时向 `userQuestions.ask` 传 `timeoutMs`；`ASK_TIMED_OUT` → `policy_approval_timeout` fail-closed 且不缓存。
  - `lib/runtimeState.js` / `lib/toolCatalog.js` / `lib/pipeline.js` / `lib/ptc/tool-core.js` / `lib/ops.js`：进程级全局输入安全锁存（跨 Agent），输入类 hidden/PTC direct native 工具返回 `INPUT_CLEANUP_SUSPECT`；`computer_resume` 成功或 apply 清除，`computer_stop` 保持。
  - `lib/actions.js` / `tools/private-drag.ps1`：privateDrag 传 pid、校验目标 PID/窗口、返回 `foregroundRestored`/`stuckButton`/`stuckModifiers`/`cleanupOk`（成功/失败都有）并检查释放 SendOne；超时/异常/stuck/清理未确认登记锁存，超时不宣称未注入，前置失败不锁存。
  - `tools/background-input.ps1` / `lib/backgroundInput.js`：B0 接收控件归属校验/按接收 HWND 清理/销毁丢弃（`receiverDestroyed`）与 `unreleased`/`receiver_changed`；PostKey WM_KEYDOWN 超时仍尝试 WM_KEYUP 并返回 `keyDownUncertain`；B1 target→anchor 逆序释放与 `unreleased`；Node 映射字段并登记全局锁存（receiverDestroyed 不锁存）。
  - `lib/nativeDialogs.js` / `lib/actions.js`：click 超时/非零退出返回 `unknown:true`（`native_dialog_timeout`/`native_dialog_exit_unknown`），回执不宣称未发送且不清快照。
  - `lib/driver/transport.js` / `lib/sidecar.js`：持久 MCP 子进程/stdio 与持久 PowerShell sidecar 在空闲时 unref、启动握手/调用在途/队列非空时 ref。rc.3 下 headless 回合结束后空闲持久进程曾挂住事件循环导致 `probe-expand-host --mode restart` 超时；修复后 headless 正常退出（exit 0），工具等待响应期间仍保持事件循环存活。
  - `evals/probe-expand-host.mjs`：新增 `--mode rc3`，在临时隔离 Web profile + mock provider 上验证 Chat 预设 allowlist、官方 provider 默认开启/关闭的 status 行为及 dispatcher/hybrid 工具面。
  - 文档：CU-COMPARE §1.1 补 rc.3 上游更新引用；COMPATIBILITY/FAQ/README/PTC/AUTONOMY/TOOLS/SECURITY/ERRORS/CONFIGURATION/BACKGROUND-INPUT/ARCHITECTURE/RUNTIME-PIPELINE/TESTING/VERIFICATION/store-evidence/MAINTAINING/PUBLISH/PERMISSIONS/ROADMAP/CHANGELOG 同步 rc.3 基线、未发布改动与真机结果；历史 EVIDENCE/CHANGELOG 0.8.0 记录不改写。
- 离线门禁：`npm test` **37 套 / 1266 项 / 0 失败**（新增 26 项：policy +6、config +2、action-bounds +7、runtime-state +3、PTC +2、native-dialogs +3、background-input +3）；`npm run check` **907 项**（语法 100/100、docs:check 16、tasks 907）；`npm pack --dry-run --json` **108 文件**（无 tests/evals）；`git diff --check` 通过；PowerShell 5.1 解析与 helper Add-Type 编译/退出检查通过。
- dsh 0.3.0-rc.3 真机/host 门禁（临时隔离 `DSH_HOME`/profile/helper 副本 + 本地 mock provider；不触碰用户 `~/.dsh`、不访问外网）：
  - `node verify-runtime.mjs`：默认 MCP **18/18**、`CUA_DRIVER_TRANSPORT=cli` **18/18**（unref 修复前后均复跑通过）。
  - `node tests/live-action.e2e.mjs 3`：**33/33**；测试留下的两个同 PID Notepad 测试窗口按精确 HWND/PID 用 UIA `WindowPattern.Close` 关闭，复核残留 `matches=0`（未按进程名杀应用）。
  - `node evals/probe-safety-runtime.mjs`：**13/13**。
  - `node evals/verify-oracles.mjs --stage S4`：**16/17 PASS + t13 SKIP**（0 FAIL/ENV/dirty；日志 `2026-12-16T12-10-35`）。
  - `node evals/verify-oracles.mjs` 全量：**40/41 PASS + t13 SKIP**（41 任务，0 FAIL/ENV/dirty；日志 `2026-12-16T12-18-37`）。
  - `node evals/probe-expand-host.mjs --mode restart|fork|ptc|rc3`：restart **12/12**、fork **10/10**、ptc **8/8**、rc3 **13/13**。rc3 模式观察：预设列表 `standard/chat/ptc/minimal/cordis`；Chat 会话请求/header 工具为 `["web_fetch"]`（allowlist `[web_search, web_fetch]` 的子集，mock 路由非 search-ready 时上游 readiness 隐藏 `web_search`），无 `computer_do`/`screen_observe`/`screen_zoom`/`computer_cua`/`run_code`；Standard dispatcher 请求含 `computer_do`/`screen_observe` 且无 `screen_zoom`，`status` 出现 `Provider：dsh-cua`、rc.3 默认开启与 `ui-cua.enabled: false` 指引；设置 `ui-cua.enabled: false` 的 host 中 `status` 无 `Provider：` 行，hybrid 面 7 个可见工具正常。
  - 默认路径性能（`probe-plugin-perf.mjs --profiles default,ablation --rounds 3`）：72/72 PASS（default/ablation ×3；runs=72 failures=0 cleanupFailures=0 clipboardRestoreFailures=0；报告 `%TEMP%` 临时文件，不入库）
- 未执行/边界：`autonomy.approvalTimeoutMs` 的宿主 `ASK_TIMED_OUT` 真机链路未用真实 Web/Desktop 倒计时交互专门验证（由 policy/PTC 离线测试覆盖）；输入锁存与 held-input 清理失败分支由离线测试覆盖，未故意在真机注入清理失败污染桌面；官方 first-use/skill/审批 UI 未在本插件实现（仅文档说明与可配置关闭官方开关）；官方 CUA 对比 L1/L2 数据仍是 rc.2，未在 rc.3 重跑；perf 报告仅写 `%TEMP%`，不入库；未 commit/push/tag/publish（改动留在本地工作树）。

## 64. 2026-12-16 C28 残余延迟优化（P0+P1+P2）

- 触发与范围：用户批准计划 P0+P1+P2；不改变公开工具名/参数 schema/配置键/默认工具面；不改版本；不 commit/push/tag/publish。目标是削减观察/PTC/动作链残余延迟，同时保持快照/策略/密码/stop/锁存语义。
- 实现：
  - `lib/runtimeState.js` / `lib/observe.js`：`driverAccess` 改为进程级 30s TTL 缓存（`readDriverAccessCache`/`writeDriverAccessCache`/pending 合并/`resetDriverAccessCache`），失败不写缓存；`resetRuntimeState` 与 `dedupReset` 清除换代；`screenObserve` 入口提前发起 `driverAccess()` 并与 `pickObserveTarget`/身份补全/取树并行，`desktopFallback` 前 await；`lib/ptc/tool-app.js` `capabilities()` 并行 `driverAccess()` 与 `cuaDriverCapabilities()`。
  - `lib/sidecar.js` / `lib/passwordScan.js` / `lib/observe.js`：新增 `createPersistentSidecar.ensureReady()` 与 `createPasswordScanner.ensureReady()`/`ensurePasswordScanReady()`（仅启动并等待 ready，不发送 `{hwnd}` 扫描）；`screenObserve` 在目标确定后、取树期间预热，实际结构密码扫描仍在取树后按原顺序执行；`passwordScan:off`/非 Windows 零 spawn；生命周期 stop 语义不变。
  - 冷启动/预热链审计：保留 `detectCapabilities` 的 `--version`→`status` 串行（保持版本超时跳过 status 语义与 C21 断言）；`index.js` `cuaWarmup`/`start_session` 共用 `ensureDriverInfo` pending，未发现重复 MCP 启动；不在 apply 默认额外 spawn sidecar 或额外探测，避免把成本转嫁宿主启动。
  - PTC 快照直通：`lib/ptc/tool-core.js` 新增 `snapshotAppFor`/`snapshotIdentitySufficient`/`resolveWindowTarget`/`resolveAppWindowTarget`/`resolveWindowIdOnly`/`resolveShowTarget`；`lib/ptc/tool-interact.js`（`typeText`/`pressKey`/`mouseMove`/`click`/`drag`/`show`/`scroll`/`paste`）与 `lib/ptc/tool-app.js`（`activate`）在显式 `windowId` + 新鲜 per-Agent 快照匹配 pid/window 时复用快照身份/窗口信息，跳过重复 `list_apps`/`list_windows`；无快照/不匹配/策略身份（`aumid:`/`path:`/路径）不足时回退原解析路径，保留 `WINDOW_NOT_FOUND`/`STALE_SNAPSHOT`/`POLICY_DENIED` 与 C22“无跨调用缓存”不变量。instrumented 审计：`ptc_typeText` 7→5、`ptc_selectText` 11→9、`ptc_paste` 14→10、`ptc_click` 5→4 次驱动调用（P2 后）。
  - P2 动作链：`lib/actions.js` `humanAction` 的装饰性 `move_cursor` 改为仅在确定前台投递（`foreground=true`、modifier 强制前台或 `deliveryMode=foreground`）滑行；`auto`/`background` 的后台优先路径不滑行（与配置/文档一致），显式 foreground/human/off 语义保持；默认 `background_click`/`element_actions`/`background_text` 减少 1 次 `move_cursor`。`background_text` 双 `type_text` 确认为 `cuaDeliver` 后台失败→前台升级重试；`postInputVerify` 额外 `get_window_state` 为输入安全回读；重复 `bring_to_front` 为显式 activate/preflight 安全成本——均保留并在审计中记录，不牺牲安全/前台语义。
- 离线门禁：`npm test` **37 套 / 1273 项 / 0 失败**（C28 新增 7 项：`runtime-state` RS14/RS14b/RS15、`ptc` C20b、`human.click` H2b、`posture` H4g/H4h；`action-bounds` D11b 改为 auto 非前台不滑行）；`npm run check` **907 项**（语法 100/100、docs:check 16、tasks 907）；`npm pack --dry-run --json` **108 文件**；`git diff --check` 通过。
- 真机/回归尝试（2026-12-16，live dirty desktop）：
  - `CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs`：**18/18**；默认 MCP 运行因桌面可见窗口为 `DOSBox.exe`（用户窗口）在 `screen_zoom`/坐标元数据相关项失败（12/18，窗口能力差异/ENV，不是本次代码路径改动；如实记录，不冒充通过）。
  - `node evals/probe-safety-runtime.mjs`：**13/13**。
  - `node tests/live-action.e2e.mjs 3`：**33/33**；测试 Notepad 窗口（`LIVE-E2E-350837.txt`）按精确 HWND/UIA `WindowPattern.Close` 关闭，复核无 Notepad 残留（未按进程名杀）。
  - `node evals/verify-oracles.mjs --stage S4`：**16/17 PASS + t13 SKIP**（0 FAIL/ENV/dirty；日志 `2026-12-16T15-04-26`）。
  - 全量 oracle：**40/41 PASS + t13 SKIP**（41 任务，0 FAIL/ENV/dirty；日志 `2026-12-16T15-13-09`）
  - 性能复跑（C28 后）：首轮在 live dirty desktop 高负载下 **71/72**（`default background_text r1` 因 WPF `text_delivery_stalled` 失败，`cleanupFailures=0`；未把该轮当 pass；单测 `background_text` 定向复跑 3/3 通过）；最终复跑 **72/72 PASS**（default/ablation ×3；runs=72 failures=0 cleanupFailures=0 clipboardRestoreFailures=0；报告 `%TEMP%/c28-perf-final2.json`，不入库）。n=3 数值仍受 live desktop 负载波动影响（如 default `ax_full` 1021.5ms、`ptc_paste` 2691.5ms；ablation `ptc_paste` 2082.1ms/`ptc_typeText` 1941.6ms/`ptc_selectText` 5549.2ms），不宣称所有用例全面降速；结构性收益由驱动调用减少确认：PTC 快照直通 `ptc_typeText` 7→5、`ptc_selectText` 11→9、`ptc_paste` 14→10、`ptc_click` 5→4，默认后台点击/文本路径去掉装饰 `move_cursor`（`background_click`/`element_actions`/`background_text` 各 -1），且 `driverAccess` 权限探测与密码 sidecar ready 预热已并行化。
- 边界：性能为单机 live dirty desktop、n=3 方向性数据；高负载/后台进程会显著拉高观察与 WPF 输入时延；未 commit/push/tag/publish。

## 65. 2026-12-16 C23 官方主路由探针改造与 1 轮 smoke（QUOTA ENV）

- 触发与范围：按用户批准的 C23 计划“探针改造 + 1 轮 smoke 先行”；不自动运行正式 5–6 轮矩阵，不改默认 `surfaceMode`（仍 `dispatcher`，`expand` opt-in）。
- 探针改造（`evals/probe-cache-ab.mjs`，不进入 npm 包）：
  - 支持 `--provider deepseek-official|opencode-go`、`--models` 多模型、`--tasks light,heavy`、`--capture-wire` 本地 Anthropic Messages 捕获转发（仅内存摘要，不记录 key/headers 敏感值）。
  - 官方路由不自建重复 `llm-pi-ai` provider，仅覆盖 `agent-default-model` 与（wire 捕获时）`llm-deepseek.baseURL`；`deepseek-flash`/`deepseek-v4-pro` 模型由增强版隔离临时 `DSH_HOME`/profile 承载。
  - 凭据解析严格区分路由：official 只用 `DEEPSEEK_API_KEY` 环境或 ZCode `deepseek api` 规则（不回退 opencode 规则）；key 只通过子进程 env 注入，不打印、不写 overlay/report/stderr（报告脱敏）；缺失凭据生成 ENV 报告并退出 2。
  - 任务：保留 light 固定 `CUA-CACHE-AB-FIXTURE`/`CUA-TARGET-7K2`/原 prompt 以兼容历史；新增 heavy（`CUA-CACHE-AB-HEAVY`/`CUA-HEAVY-7K2`，复用 `cu-compare-fixture.mjs` WPF fixture：设置 Input、Submit、ClickMe、依次选择 CUA-ITEM-05/12/27，固定 oracle 校验终态/副作用）。
  - 宿主/清理：启用 `probe-tool-history` 记录宿主侧 `Session.toolHistory()` 摘要；fixture 清理统一 UIA `WindowPattern.Close`/精确子进程回收并记录 residue；`evals/lib/host-probe.mjs` 清理先非递归移除 Windows junction 再删除临时目录并返回 whether cleaned。
- 前置核对（不打印/存储 key）：本机 ZCode `deepseek api` 凭据只读 `GET https://api.deepseek.com/models` 返回 **200**，列出 `deepseek-flash`、`deepseek-v4-pro`；dsh 0.3.0-rc.3 的 `dsh-llm-deepseek` 目录确认 `deepseek-flash` `toolUpdate: addition-only`、`deepseek-v4-pro` 未声明 `toolUpdate`。
- smoke 执行：`node evals/probe-cache-ab.mjs --provider deepseek-official --models deepseek-flash --surfaces dispatcher,expand --tasks light,heavy --rounds 1 --timeout-min 6 --capture-wire --out %TEMP%/c23-smoke-flash.json`（报告仅在 `%TEMP%`，不入库）。
  - 结果：**ENV** —— `deepseek-flash/dispatcher/light r1` 在首个模型请求处返回 `dsh: QUOTA: Insufficient Balance`（wall 22.86s，steps=1，tool calls=0，usage 全 0，oracle=false，cleanup=true）。按 smoke 停止规则立即停止，未运行后续 `expand`/heavy/v4-pro 组合，未执行正式矩阵。
  - wire 捕获（初始请求，发生 expand 之前）：`POST /v1/messages`、model=`deepseek-flash`、stream=true、**26 个工具**、deferred=0、`anthropic-beta` 为空、`toolUpdate` 块 0；宿主 `toolHistory` 摘要 `maxToolCount=26`、additions=[]、updateCount=0。
  - 清理：light fixture `closed=true`、`forcedExactPid=false`、exitCode=0；两 profile hostCleanup 均 `cleaned=true`；无残留测试窗口/进程。
- 边界：官方账户余额不足导致本轮没有有效模型输出，不能作为 `expand`/`addition-only` 的正面或负面模型结论；`deepseek-v4-pro` 对照与 heavy 任务真实执行、expand 后的 wire 证据均未取得；`expand` 继续 opt-in、默认 `dispatcher`。待账户可用后重跑 smoke，再按 pre-registered 判定规则决定是否执行正式矩阵；用户 2026-12-16 决定官方 API 相关实验暂时延期（暂无可用余额），不阻塞本轮。

## 66. 2026-12-17 官方 CUA vs 本插件对比测试重跑（dsh 0.3.0-rc.3，提交 4b87562）

- 触发：用户要求“再重跑一次对比测试”。范围按前序“对比测试”口径执行 L1 无模型操作矩阵与 L2 同模型端到端对比；不重跑离线、runtime、live-action、safety、oracle 或 perf，不改代码。环境：Windows 11 x64（10.0.26200）、Node v24.22.3、dsh **0.3.0-rc.3**、cua-driver 0.52.13（modern）、未提权、live dirty desktop；工作树进入本轮时为已推送提交 `4b87562`（0.8.0 + rc.3 兼容 + A22/C28/C23；未发版）；无 Notepad 运行，本机存在用户 `dsh web --no-open` 进程及其官方 helper 进程（全程未关闭/未操作）。探针使用临时隔离 `DSH_HOME`/profile/helper 副本；L2 从 ZCode `opencode go 6649` 规则读 key 仅注入子进程 env，不打印/不落盘/不入报告；报告与日志只写 `%TEMP%`，不入库。
- L1（`node evals/probe-cu-compare.mjs --cases all --arms official,plugin --rounds 3 --out %TEMP%/cu-compare-l1-rerun-2026-12-17.json`；报告时段 `2026-12-16T20:18:27Z–20:32:39Z`，exit 0）：
  - 结果：**本插件 17/17 PASS（51/51 轮）；官方 15/17 PASS（45/51 轮）**。官方失败仅 `background_click` 0/3（WinForms 子项通过、WPF `clicks=0`，官方 mouse-in-pointer WPF 后台鼠标已知限制）与 `show_activate` 0/3（`activate` 返回 `FOREGROUND_DENIED`，前台停留 HWND 68816、未到 fixture；插件对应项 3/3 PASS，记为环境方差）。其余 15 用例两臂均 3/3 PASS；`status`/`hasNewValue`/diff 等观察值、副作用 `submits=1`/`clicks=1`/`dragCompleted=true`/`SEEDPASTE-OK` 等 oracle 均与预期一致。
  - 用例中位（官方 / 插件，ms）：`capabilities` 79.2 / 0.4；`discovery` 757.3 / 7023.4；`ax_full` 853.5 / 3364；`ax_diff` 1070.7 / 1541.9；`screenshot` 589.5 / 1739.1；`element_actions` 1646.3 / 6041.3；`background_text` 1044.1 / 3634.6；`background_click` 596.4 / 1863；`system_input` 549.2 / 1468.1；`input_gap` 1040.4 / 2054；`coordinate_click` 1416 / 3496.6；`scroll` 844.6 / 2143.3；`drag` 1500.7 / 2006.2；`select_text` 52.6 / 467.3；`paste` 1376 / 2450.4；`show_activate` 147.8 / 1990.2；`error_semantics` 781.2 / 0.5。官方用例中位之和 14,345.5ms、插件 41,284.3ms（约 2.9×）；17 个用例中仅 `capabilities`/`error_semantics` 插件更快，其余 15 个驱动路径官方更快。首轮冷启动样例：`capabilities` 官方 2875.2ms / 插件 1064.9ms；`discovery` 插件 12773.4ms（`listApps` 11592.5ms）。
  - 清理：`cleanup.fixtures` 共 **114 条**（114 个唯一标题/HWND；含 6 个 `error_semantics` 关闭窗口子用例；探针 `fixturesClosed=108` 为 `withFixture` 计数）全部 `closed=true`、`forcedExactPid=0`；剪贴板恢复 **6/6**；`officialClose`/`officialGapClose` 均 `closed=true,exitCode=0`；`--out` 报告仅 `%TEMP%`。
- L2（`node evals/probe-cu-compare-model.mjs --tasks form,scroll,visual --arms official,plugin --rounds 3 --timeout-min 6 --out %TEMP%/cu-compare-l2-rerun-2026-12-17.json`；报告时段 `2026-12-16T20:33:24Z–20:50:42Z`，exit 0；路由 `opencode-go/deepseek-v4.1-flash`，规则 `opencode go 6649`）：
  - 结果：**两臂各 9/9 PASS**（form/scroll/visual 各 3/3），0 FAIL/ENV/timeout，`fatal=null`；oracle 终态：form 两臂均 `submits=1`、`text=L2-FORM-7K2`、`status=SUBMITTED:L2-FORM-7K2`；scroll 两臂均 `selected=CUA-ITEM-27`、`status=SELECTED:CUA-ITEM-27`（官方 scrollOffset=624，插件 672/666.5/648）；visual 两臂均 `singleHit=true,targetHits=1,targetMisses=0,status=TARGET-HIT`。
  - 逐任务中位（官方 / 插件）：form **71.8s / 11 steps / 10 calls** 与 **27.2s / 6 steps / 5 calls**（wall −62.1%，steps −45.5%，calls −50.0%）；scroll **98.9s / 13 steps / 12 calls** 与 **49.0s / 10 steps / 9 calls**（wall −50.5%，steps −23.1%，calls −25.0%）；visual **59.5s / 9 steps / 8 calls** 与 **23.1s / 4 steps / 3 calls**（wall −61.2%，steps −55.6%，calls −62.5%）。官方每轮 8 次 auto-consent（9 次运行合计 72，由临时 consent 插件自动批准），插件 0。
  - 合计：官方 wall **701.4s**（单次中位 65.7s）/ steps **97**（中位 10）/ calls **88**（中位 9；79 次 `cua_run_code` + 9 次 `skill`，rc.3 官方每轮读取内置 `computer-use` skill 增加 1 次 `skill` 调用）/ 工具错误 **1**（仅 form r2，模型自恢复）/ auto-consent **72**；插件 wall **295.9s**（单次中位 27.8s）/ steps **59**（中位 6）/ calls **50**（中位 5；`screen_observe` 28 + `computer_do` 22）/ 工具错误 **0** / auto-consent **0**。总 wall −57.8%，steps −39.2%，tool calls −43.2%。官方 `operationCount=429`（平均约 5.43 操作/`cua_run_code`）。
  - Token（官方 / 插件）：非缓存输入 **178,157 / 123,562**（−30.6%）；cacheRead **1,798,400 / 554,496**（−69.2%）；cacheWrite 均 0；输出 **23,236 / 6,121**（−73.7%）；总 token **1,999,793 / 684,179**（−65.8%）；单次总 token 中位 **192,198 / 62,224**（−67.6%）；单次输出中位 **2,124 / 679**（−68.0%）；缓存命中率 **91.0% / 81.8%**（−9.2pp）。逐任务总 token 中位：form 205,444 / 62,224（−69.7%）、scroll 313,117 / 133,275（−57.4%）、visual 175,018 / 41,359（−76.4%）。
  - 清理与残留：18 个 fixture 全部 `closed=true`、`forcedExactPid=0`；临时 host/profile/helper 均清理；复核无残留 `CUA-`/`LIVE-E2E`/`L2-` fixture 窗口、无探针 node 进程与 `cu-compare-*` 临时工作目录；用户既有 `dsh web` 及其 helper 进程未被操作。
- 与前序 §59（2026-12-15，dsh 0.3.0-rc.2，用户 Notepad 存在）比较：两轮方向一致（插件 L1 17/17、L2 9/9；官方 L1 仅 WPF `background_click` 已知限制 + 环境前台导致 `show_activate` 失败；插件 L2 steps/calls/token/wall 更低）。本轮环境升级到 dsh 0.3.0-rc.3 且无用户 Notepad、桌面仍有用户 `dsh web`/其他前台窗口；官方 rc.3 每轮新增 1 次 `skill` 调用、auto-consent 为 8/轮（前轮 13/轮）；绝对数值不作为跨轮严格同条件对比。详细最新表见 [CU-COMPARE](CU-COMPARE.md) §2–§4；2026-12-15 详细表保留在本文附录 B。
- 边界：n=3、单机脏桌面、仅自建 WPF/WinForms fixture；未覆盖 Web 权限卡/预览/动画 UI、多显示器/跨 IL/远程桌面；L2 路由为 `opencode-go/deepseek-v4.1-flash`（无 `toolUpdate` 声明的回退路由），不代表官方 DeepSeek API `deepseek-flash` addition-only 主路由结论（官方 API 实验仍按用户决定延期，EVIDENCE §65）。本轮仅重跑 L1/L2 并同步文档，不替换其他门禁最新基线（离线 37/1273、runtime CLI 18/18、live 33/33、safety 13/13、S4 16/17+t13、全量 40/41+t13、perf 72/72 见 §63/§64）。本轮未 commit/push/tag/npm publish/部署；文档更新留在本地工作树。

## 67. 2026-12-17 复杂综合任务对比扩展（workflow / formflow / dualwin，dsh 0.3.0-rc.3）

- 触发：用户要求“对比测试一些复杂综合任务”。在 2026-12-17 已完成的 L1/简单 L2 对比（§66）基础上扩展 3 个多阶段综合任务；插件运行时代码基线仍为提交 `4b87562`（未发版），本轮只修改未提交的对比探针/夹具并重跑真实模型对比；报告/日志仅写 `%TEMP%`，不入库。环境：Windows 11 x64（10.0.26200）、Node v24.22.3、dsh 0.3.0-rc.3、cua-driver 0.52.13（modern）、未提权、live dirty desktop；无 Notepad，用户既有 `dsh web` 进程及其官方 helper 未被操作；L2 路由 `opencode-go/deepseek-v4.1-flash`（`opencode go 6649` 规则），key 仅注入子进程 env，不打印/不落盘/不入报告；临时隔离 `DSH_HOME`/profile/helper。
- 探针与夹具扩展：
  - `evals/lib/cu-compare-fixture.mjs`：新增 `kind:'form'` 的 WPF 综合表单夹具（`NameField`/`CodeField` 文本框、`Agree` 复选框、`Submit` 按钮、`Status` 只读框；状态记录 `name/code/agreed/submits/status`；未勾选 Agree 时 Submit 显示 `ERROR:AGREE-REQUIRED` 且不累计 submits，勾选后提交显示 `APPROVED:<Name>|<Code>`）；WPF/form 夹具支持可选 `left`/`top` 窗口位置参数（默认值保持原布局，不影响原 `form/scroll/visual` 与 L1 用例）。
  - `evals/probe-cu-compare-model.mjs`：新增 `workflow`、`formflow`、`dualwin` 任务与多夹具支持（`fixtureSpecs`/`multiFixture`、A/B 唯一标题、`fixtureStates` 数组、清理记录逐夹具 `index`/`title`）；保留 `form/scroll/visual` 原任务与 prompt。`workflow` 复用 WPF 夹具并按轮旋转红块位置（目标文本 `CUA-FLOW-7K2`、滚动项 `CUA-ITEM-27`、Submit/ClickMe/红块各恰一次、`status=TARGET-HIT`、`targetMisses=0`）。`formflow` 使用新 `form` 夹具（目标 `Alice-7K2`/`CUA-42`、勾选 Agree、Submit 1 次、`status=APPROVED:Alice-7K2|CUA-42`）。`dualwin` 启动两个 WPF 窗口（A/B 标题明确、位置偏移 20/20 与 200/150），分别将 Input 改为 `CUA-DUAL-7K2` 与 `DONE:CUA-DUAL-7K2`、各点击 Submit 一次并核对两个 Status；独立状态 oracle 校验两窗口 text/submits/status。
  - 离线自检（真实驱动、插件适配器）：`form` 夹具控件可被读取/操作，按目标序列达到 `APPROVED:Alice-7K2|CUA-42`；`dualwin` 两夹具产生不同 HWND/PID；三者关闭均 `closed=true,exitCode=0,forcedExactPid=false`；`node --check` 探针/夹具语法通过。
- 运行：`node evals/probe-cu-compare-model.mjs --tasks workflow,formflow,dualwin --arms official,plugin --rounds 3 --timeout-min 8 --out %TEMP%/cu-compare-l2-complex-2026-12-17.json`；报告时段 `2026-12-17T04:17:05Z–04:51:43Z`（exit 0），18 次运行。
- 结果：**两臂各 9/9 PASS**（每任务 3/3），0 FAIL/ENV/timeout，`fatal=null`；所有 oracle 终态精确匹配（workflow 各轮 `submits=1,clicks=1,targetHits=1,targetMisses=0,selected=CUA-ITEM-27`；formflow `name=Alice-7K2,code=CUA-42,agreed=true,submits=1`；dualwin 两窗口 `submits=1` 与各自状态）。
  - 逐任务中位（官方 / 插件）：`workflow` **242.1s / 20 steps / 19 calls** 与 **105.2s / 19 steps / 18 calls**（wall −56.5%，steps −5.0%，calls −5.3%）；`formflow` **139.9s / 15 steps / 14 calls** 与 **46.0s / 11 steps / 10 calls**（wall −67.1%，steps −26.7%，calls −28.6%）；`dualwin` **69.8s / 12 steps / 11 calls** 与 **55.5s / 12 steps / 11 calls**（wall −20.5%，steps 0%，calls 0%）。
  - 合计（官方 / 插件）：wall **1,410.6s / 616.4s**（总 −56.3%；均值 156.7s / 68.5s；单次中位 150.9s / 55.5s，−63.2%）；steps **153 / 122**（中位 17 / 12，范围 10–24 / 9–19；总 −20.3%）；工具调用 **144 / 113**（中位 16 / 11，范围 9–23 / 8–18；总 −21.5%）；官方 144 次 = 135 `cua_run_code` + 9 `skill`，插件 113 次 = 58 `screen_observe` + 55 `computer_do`；官方内部 `operationCount=603`（平均约 4.47 操作/`cua_run_code`）。
  - Token（官方 / 插件）：非缓存输入 **354,457 / 150,180**（−57.6%）；cacheRead **3,922,432 / 1,618,560**（−58.7%）；cacheWrite 均为 0；输出 **56,227 / 17,782**（−68.4%）；总 token **4,333,116 / 1,786,522**（−58.8%）；单次总 token 中位 **435,458 / 157,618**（−63.8%）；缓存命中率 **91.71% / 91.51%**（−0.2pp）。
  - 副作用/事件：两臂均无 oracle 失败；工具错误官方 1（`dualwin` r1，模型自恢复）、插件 1（`dualwin` r2，模型自恢复）；官方 auto-consent 81（9 次/轮，由临时 consent 插件自动批准），插件 0。`dualwin` 官方 r1 为长尾（246.74s/24 steps/23 calls，含 1 工具错误），r2/r3 为 69.82s/12 steps/11 calls 与 64.35s/10 steps/9 calls；插件三轮 55.1–55.8s/12–13 steps/11–12 calls，因此该任务中位 wall 差距（−20.5%）小于总 wall 差距。
- 清理与残留：`cleanup.fixtures` 共 **24 条**（`workflow` 6 + `formflow` 6 + `dualwin` 12）全部 `closed=true`、`forcedExactPid=0`；无残留 `CUA-*` fixture 窗口、探针 Node 进程或 `cu-cmp-*`/临时 host 目录；用户既有 `dsh web` 与其 helper 未操作。报告/日志：`%TEMP%/cu-compare-l2-complex-2026-12-17.json`、`%TEMP%/cu-compare-l2-complex-2026-12-17.log`，不入库。
- 与前序 §66（简单 L2 form/scroll/visual）对比与边界：复杂任务两臂均成功，方向一致（插件总 wall/token 更低）；`workflow`/`formflow` 插件少 1–4 步，`dualwin` 两臂步数/调用相同；复杂任务步数/token/wall 显著高于简单任务，n=3 单机脏桌面仅方向性。任务仍为自建 WPF 夹具，不覆盖 Office/浏览器/真实多应用评测任务、跨 IL 或多显示器；`dualwin` 为同屏两个 WPF 窗口（部分重叠），不是真实多应用；L2 路由仍为 `opencode-go/deepseek-v4.1-flash` 回退路由，不代表官方 DeepSeek API `deepseek-flash` addition-only 主路由结论（官方 API 实验仍按用户决定延期，§65）。本轮夹具/探针修改与文档更新留在本地工作树，未 commit/push/tag/npm publish/部署；插件运行时实现未改。

## 68. 2026-12-17 默认 MCP verify-runtime 补跑（18/18 PASS）

- 触发：用户要求“补跑 MCP verify-runtime”。环境：Windows 11 x64、dsh 0.3.0-rc.3、cua-driver 0.52.13（modern，daemon registered running）、Node v24.22.3、提交 `1a4c361`（插件运行时基线 `4b87562`；运行在干净工作树）。
- 命令与范围：默认 transport（未设 `CUA_DRIVER_TRANSPORT`，走持久 MCP transport）运行 `node verify-runtime.mjs`；只读观察，日志 `%TEMP%/mcp-verify-runtime-2026-12-17.log`（不入库）。
- 测试窗口：`ZCode.exe` pid=36984 window_id=986236（未关闭/未操作用户窗口）。
- 结果：**18/18 通过**，exit 0；覆盖 dispatcher 可见面/catalog、actions 无快照拒绝、`screen_observe(ax)` 与文本/结构化坐标一致、native 图片块/attachments、`screen_zoom`、vision 无 key 降级、坐标空间 `window-screenshot-px` 与 `screenOrigin` 元数据等全部检查项。
- 结论：关闭 2026-12-16 C28 后桌面存在 `DOSBox.exe` 时默认 MCP 的 **12/18 ENV**（窗口能力差异）；当前默认 MCP 与 `CUA_DRIVER_TRANSPORT=cli` 均有 **18/18** 通过记录。本轮未改代码；文档更新留在本地工作树，未 commit/push/tag/npm publish/部署。

## 69. 2026-12-17 0.9.0 发布前门禁（干净提交 99d4351）

- 版本：`0.9.0`（bump 提交 `99d4351`，`package.json`/`package-lock.json` 0.8.0→0.9.0；CHANGELOG 未发布节整理为 `0.9.0 (2026-12-17)`）；在该干净提交上执行 PUBLISH §3 全部命令；`git status --short` 为空、`git diff --check` exit 0；桌面无用户 Notepad（`NO_NOTEPAD`）；live-action 留下的测试 Notepad 窗口按精确 HWND/PID 用 UIA `WindowPattern.Close` 关闭并复核无 Notepad 残留。
- 离线/打包：`npm run check` **907 项通过**（语法 100/100、docs:check 16、tasks 907；exit 0）；`npm test` **37 套 / 1273 项 / 0 失败**（exit 0）；`npm pack --dry-run --json` **108 文件**（无 tests/evals/node_modules，`version=0.9.0`）。
- 真机：`node verify-runtime.mjs` 默认 MCP **18/18**（exit 0；测试窗口 pid=34512/window_id=68816）、`CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` **18/18**（exit 0）；`node tests/live-action.e2e.mjs 3` **33/33**（0 失败，exit 0）；`node evals/probe-safety-runtime.mjs` **13/13**（exit 0）。
- eval oracle：`--stage S4` **16/17 PASS + t13 SKIP**（exit 0；日志 `evals/verify-runs/2026-12-17T05-36-59`，0 FAIL/ENV/dirty）；全量 **40/41 PASS + t13 SKIP**（exit 0；日志 `evals/verify-runs/2026-12-17T05-44-24`，0 FAIL/ENV/dirty）。
- 默认路径性能：`node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3 --out %TEMP%/rel09-perf.json`：**72/72 PASS**，`cleanupFailures=0`、72 fixture 精确关闭（notClosed=0、forced=0）、剪贴板恢复 6/6、`fatal=null`（exit 0；报告仅 `%TEMP%`，不入库）。
  - 中位（ms）：default `ax_full` 1001.4、`ax_repeat` 1674.2、`native_screenshot` 1007.2、`element_actions` 3414.3、`background_click` 1500.4、`background_text` 3240.6、`coordinate_click` 1301.8；default-ptc `ptc_getState` 2064.1、`ptc_click` 2137.4、`ptc_typeText` 2285.3、`ptc_selectText` 6756、`ptc_paste` 2595.5；ablation `ax_full` 577.7、`ax_repeat` 896.2、`native_screenshot` 518.8、`element_actions` 2673.7、`background_click` 810.2、`background_text` 2694.8、`coordinate_click` 1371、`ptc_getState` 1869.6、`ptc_click` 2087.2、`ptc_typeText` 1985.7、`ptc_selectText` 6461.3、`ptc_paste` 2305.2。
- 结论：0.9.0 发布前门禁在干净 bump 提交上全部通过；随后完成发布文档同步、tag `v0.9.0`、npm publish 与 web profile 部署（记录见 §70 与 [PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md) §10）。未把未跑项当 pass；C23 官方 API smoke 因 QUOTA ENV/延期边界不变（§65）。

## 70. 2026-12-17 0.9.0 发布记录（tag/npm/web profile）

- 发布提交：`cab2d14`（`0.9.0 发布前门禁复核：门禁记录与状态同步`；父提交 `99d4351` 为版本 bump）；注解 tag `v0.9.0` 指向 `cab2d14` 并已推送 `origin/main` 与 `origin/v0.9.0`（`git ls-remote` 校验 tag object `7958e4ccd1e30eb492dd5e66337069075756c4c3` / deref `cab2d149b7dc91ea37649aa5a2dea7a08a5c3ebe`）。
- npm：`npm publish --access public` 成功发布 `dsh-win-computer-use@0.9.0`（tarball 108 文件，package size 758.8 kB / unpacked 2.1 MB，shasum `3c8fcb767ca9eaaf5efa19d87207c37b29c114f8`）；registry 传播后 `npm view dsh-win-computer-use version dist-tags --json` 返回 `0.9.0` / `latest: 0.9.0`。
- web profile 部署：备份原 0.8.0 目录为 `dsh-win-computer-use.0.8.0-kept`，备份 profile `package.json` / `pnpm-lock.yaml` 为 `.bak-pre-0.9.0-20261217-142127`；`dsh plugin --profile web add dsh-win-computer-use@0.9.0` exit 0（pnpm 安装完成；既有无关警告 `dsh-rules-manager@1.7.0` 不兼容保持，与本插件无关）；`dsh --profile web --dump-config` 含 `dsh-win-computer-use`（3 处）；部署目录与 profile 依赖均为 `0.9.0`。
- 重启：`D:/dsh/restart-dsh-capture.ps1` 在 40s 等待窗口内返回 `NOT-READY`（启动/日志写入慢于脚本窗口），随后确认新 `dsh web` 进程 PID 20032 监听 `127.0.0.1:3080`、`web-latest.log` 输出 tokened URL、HTTP HEAD `/` 返回 401（旧进程 59776 已退出）。
- 重启日志：`web-latest.err.log` 无 `dsh-win-computer-use` 加载错误；存在既有无关告警：`dsh-rules-manager@1.7.0` 与 dsh 0.3.0-rc.3 不兼容被跳过、`dsh-background-agents` continuable subagent provider 错误（与 0.8.0 发布时记录一致，不冒称由本插件引起或已修复）。
- 会话内 UI 冒烟（`computer_do(action="status")` / `screen_observe`）待用户侧执行；发布门禁后无 Notepad/探针残留；发布提交处工作树干净。

## 71. 2026-12-17 工作树：竞品兼容能力分阶段吸收（回执验证 / generation fence / 观察帧 / opt-in batch / 可选视觉增强；未发布）

- 状态：版本仍 `0.9.0`，**未 commit/push/tag/npm publish/部署**；工作树含未提交改动。环境：Windows 11 x64、Node v24.22.3、cua-driver 0.52.13、dsh 0.3.0-rc.3；桌面为 live dirty desktop（无用户 Notepad 运行；自建 WinForms/Kestrel 夹具均按精确 HWND/PID 清理）。
- 实现范围（按用户确认：分阶段全吸收 / 批量动作解冻为 opt-in 隐藏工具 / 视觉增强为可选模块默认 off）：
  - 阶段 1：`sessionGeneration` 与跨代拒绝 `[generation_stale]`（apply/stop/resume；`ACTION_META.actionSent=false|null`、`dispatchStatus=not_sent|possibly_sent`、清快照）；动作后复核 bounds 漂移 `[window_changed]` 清快照；动作可选 `settle_ms`/`observe_after`/`expect_effect` 与结构化 `readback`/`post_observe`/`verification`（仅状态/长度/摘要，不回显密码或 Document 正文）；`imageDedup` + 帧 SHA-256/尺寸元数据 + `force_image`；`detail/depth/max_nodes` 有界观察（保留驱动原始编号）；DWM `frame_info` 只读诊断；`hostWindowGuard` 宿主窗口保护（`[host_window_protected]`，观察/验证仍允许）；`status` 结构化 `diagnostics`；新配置 `imageDedup/batchMode/visualEnhance/hostWindowGuard`（键 34→38）。
  - 阶段 2：opt-in 隐藏 `computer_batch`（`batchMode:off` 默认直接 `[batch_disabled]` 零步骤；`snapshot_id` + 1–24 步白名单 click 家族/type/set_value/key/scroll/drag/wait；每步完整包装 guard/策略/stop/输入锁存/回执；默认严格 fail-fast，`allow_unverified` 仅放宽 unverifiable；`dry_run` 零驱动/零消费）；工具面 25 工具（dispatcher 2 可见/23 隐藏；hybrid 7/18；expand 分组 observe 2、actions 10、apps 3、verify 2、ops 5、task 1）。
  - 阶段 3：`visualEnhance:off` 默认（显式请求 `[visual_enhance_disabled]` 且零 helper spawn）；`auto` 时懒启动 WinRT OCR（`tools/ocr-scan.ps1`，`screen_observe(ocr)`，稀疏 UIA 自动补，密码/Document 区域行隐藏）、SoM `annotate`、像素 `verify_region` 三态（`changed/unchanged/undecidable/unavailable`）与 `visual_expect`（`text_contains/text_absent/region_changed`）、只读 `computer_popup`（list/capture/OCR，不点击/不输入，`actionable` 仅提示经 `screen_observe`）。
  - 阶段 4：文档/错误码/权限/事实同步；新增 `tests/contracts.test.mjs`(35)、`tests/batch.test.mjs`(25)、`tests/visual-enhance.test.mjs`(39)；新增 `evals/probe-features-live.mjs`；ROADMAP §8 批量动作决策修订。
- 离线/检查/打包（2026-12-17 工作树）：`npm test` **40 套 / 1373 项 / 0 失败**（exit 0；实计 `✅` 断言行 1373）；`npm run check` 通过（语法 **111/111** JS + `bash -n install.sh uninstall.sh` + `docs:check` **16** + tasks 校验 **907**；exit 0）；`npm pack --dry-run --json` **123 文件**（`version=0.9.0`；无 tests/evals/node_modules）；`git diff --check` exit 0（仅 autocrlf 提示）。
- 真机驱动运行时：`node verify-runtime.mjs` 默认 MCP **18/18 通过**（exit 0；测试窗口 `T3 Code (Beta).exe` pid=58004 window_id=199872）；`CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` **18/18 通过**（exit 0）。
- 真桌面闭环：`node tests/live-action.e2e.mjs 3` **33/33 步通过，0 失败**（exit 0）。脚本按设计未自动关闭目标标签；结束后按精确 HWND 关闭本次测试窗口 2559784（无标题 - Notepad）与 2363098（LIVE-E2E-100613.txt - Notepad，pid=35264），复核 `Get-Process -Name Notepad` 无残留、可见测试窗口为空；未触碰用户窗口（运行前无 Notepad 进程）。
- 安全运行时：`node evals/probe-safety-runtime.mjs` **13/13 通过**（exit 0；自建 WinForms fixture 精确 HWND/PID 关闭）。
- eval oracle：`node evals/verify-oracles.mjs --stage S4` **16/17 PASS + t13 SKIP**（exit 0；0 FAIL/ENV/dirty；日志 `evals/verify-runs/2026-12-17T10-27-22`，gitignored）；`node evals/verify-oracles.mjs` 全量 **40/41 PASS + t13 SKIP**（exit 0；0 FAIL/ENV/dirty；日志 `evals/verify-runs/2026-12-17T10-57-50`，gitignored）。
- 默认路径性能：`node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3 --out %TEMP%/cu-plugin-perf-features-2026-12-17.json`：**72/72 PASS**，`runs=72 failures=0 cleanupFailures=0 clipboardRestoreFailures=0`（exit 0；报告在 `%TEMP%`，不入库）。
- 新特性真机探针：`node evals/probe-features-live.mjs` **17/17 PASS**（exit 0；自建 WinForms 主窗 + owned popup，精确 HWND/PID 清理并复核无残留）。覆盖：`observe_after`/`expect_effect`/`settle_ms` 真机；WinRT OCR 读出 `WORLD-BETA`；SoM 标注 11 框+图片；`verify_region` 标签区 `changed`（14200/35200，40.34%）；`region_changed` 基线 unknown→动作后 satisfied；`computer_wait_for(visual_expect)` 收敛；`computer_popup list/capture+OCR` 发现 owned 弹窗（actionable=true，截图 480×270）；`computer_batch` dry_run + 实际两步通过（真机 click 为 unverifiable，需 `allow_unverified:true`；严格默认停在该语义）；默认 off 下 visual/popup/batch 全部拒绝且零副作用。
  - 真机探针期间发现并修复的实现问题：`tools/ocr-scan.ps1` 在引用 `System.WindowsRuntimeSystemExtensions` 前未 `Add-Type -AssemblyName System.Runtime.WindowsRuntime` 且 `DetachStream/Seek` 返回值污染 stdout JSON 行；`tools/image-probe.ps1` 未在 PowerShell 会话加载 `System.Drawing` 导致 annotate 找不到 `System.Drawing.Bitmap`；`tools/popup-scan.ps1` 参数 `$Pid` 与 PowerShell 只读自动变量 `$PID` 冲突（改为 `-TargetPid`）；`computer_do status` 的 provider 冲突提示被新增诊断行推到长回执后部，调整到 driver 行之后、诊断行之前。
- host 探针（dsh 0.3.0-rc.3 + mock provider，临时 DSH_HOME/profile）：更新 expand observe 现新增 2 工具（`screen_zoom`+`computer_popup`）与 25 工具面后的期望（初始 agent 工具数 25，展开后 27；fork 基线 +2）：`--mode restart` **12/12**、`--mode fork` **10/10**、`--mode ptc` **8/8**、`--mode rc3` **13/13** 全 PASS（exit 0）。
- 边界：未新增 npm 依赖；未改变默认 `autonomy=auto` 零审批与默认 2 可见入口；浏览器通道按用户决定暂不纳入；未 commit/push/tag/npm publish/部署（等待用户明确授权）。

## 72. 2026-12-17 增强能力真实模型 A/B 与耗时测量（OCR/像素/标注 / SoM / detail+max_nodes / computer_batch）

> 状态：版本仍 `0.9.0`，**未 commit/push/tag/npm publish/部署**。环境：Windows 11 x64、Node v24.22.3、dsh 0.3.0-rc.3、cua-driver 0.52.13、live dirty desktop（fixture 均为自建 WinForms 窗口，**精确 HWND/PID 关闭**，运行前后无 AB-* 测试窗口残留）。真实模型路由：`opencode-go` / `deepseek-v4.1-flash`（凭据仅从本地 `~/.zcode/v2/provider_config.json` 的 `opencode go 6649` 在运行时注入子进程 env；不打印、不写入报告或临时文件；报告在 `%TEMP%`，不入库）：`cu-enhancements-ab-2026-12-17.json`、`cu-enhancements-ab-2026-12-17b.json`、`cu-enhancements-ab-som-2026-12-17.json`、`enh-ab-perf-2026-12-17.json`。

### 72.1 方法

- 新增探针 `evals/probe-enhancements-ab.mjs`（不进 npm 包；已登记 `tests/syntax.check.mjs`，语法 111→112）。`perf` 模式在真实驱动 + 自建 fixture 上测工具/helper 冷启动与 5 次热中位；模型模式用临时 `DSH_HOME`/profile + `dsh --profile ... --patch ... --json` 真实模型任务，3 轮/臂、交替臂序、每次新 fixture；oracle 读 fixture 状态文件；同一模型与配置，仅 prompt/参数策略按臂变化（**指导式 A/B**）。
- 模型 A/B 每个 fixture 结束核对状态并清理：3 份报告共 33 条 run/cleanup 全部 `closed=true`、`forcedExactPid=0`、`cleanupFailures=0`（另有 2 份早期部分报告同样先清理后才重试）；收尾读取 `list_windows` 无 `AB-SOM/TREE/BATCH/PERF` 窗口。
- Provider 环境：测量期间 `opencode-go` 出现间歇网络错误（`ECONNRESET`、`UND_ERR_CONNECT_TIMEOUT` 10s）及一次 `content_filter`；`b` 报告记录 8 次 ENV 尝试，自动重试（最多 5 次、1.5s×attempt 退避）并**剔除 ENV**；最终每臂有效 n=3。另：早期被中止的探索运行中一条 SoM `plain` 有效轮曾 `wrongClicks=1`（未计入下方正式 n=3），说明小样本准确率结论有限，见 §72.5。
- 修复：真实模型 batch 首次运行暴露宿主对 `steps` 对象冻结，`lib/batch.js` 写入内部 `__supportsSnapshotId` 抛 `Cannot add property __supportsSnapshotId, object is not extensible` 导致 batch 失败；改为函数返回该标志、不修改入参，新增冻结对象回归 `tests/batch.test.mjs` B2b（离线检查 1373→1374）。

### 72.2 OCR / 像素 / SoM 标注的真实耗时（`--modes perf`，无模型）

| 测量 | 冷启动首次 | 热中位（n=5） | 相对基线 | 复测范围（两次报告） |
|---|---:|---:|---|---|
| `screen_observe(mode:native)` 基线 | — | **145.6 ms**（139.9–156.1） | — | 145.6–151.7 ms |
| `screen_observe(mode:native, ocr:true)` | **1229.4 ms** | **195.1 ms**（193.4–206.0） | 暖态 **+49.5 ms（+34.0%）** | 暖 195.1–198.1 ms；冷 1229–1237 ms |
| `screen_observe(mode:ax)` 基线 | — | **130.0 ms**（123.0–141.4） | — | 129.0–130.0 ms |
| `screen_observe(mode:ax, annotate:true)` | **1396.0 ms** | **274.1 ms**（230.4–279.0） | 暖态 **+144.1 ms（+110.8%）** | 暖 220.1–274.1 ms；冷 1344–1396 ms |
| 像素 helper（`capture_before`+`compare_after`，≈`verify_region` 附加工作） | **1245.0 ms** | **29.6 ms**（26.7–33.0） | — | 暖 29.6–33.0 ms；冷 1078–1245 ms |

- 说明：OCR/像素 helper 是持久 sidecar；冷启动包含 PowerShell/`Add-Type`/WinRT 初始化与首次请求。热态 OCR 增量约 +50 ms，SoM 标注增量约 +90–144 ms；像素基线+比较热态约 30 ms（不含 click 本身）。OCR 实际识别到 fixture 文本；annotate 返回 11+ 框与图例（见 EVIDENCE §71）。

### 72.3 SoM 标注对模型准确率/成本的影响（`--modes som`，3 轮，4×4 无标签色块按钮找绿色）

| 指标（中位/合计，n=3/臂） | plain（native 截图） | annotate（native+annotate:true） | 变化 |
|---|---:|---:|---:|
| oracle 通过 | **3/3** | **3/3** | 0（本任务无准确率增益） |
| 模型请求 steps | 3 | 7 | +133.3% |
| 工具调用次数 | 2 | 6 | +200% |
| wall 时间（含 dsh 启动） | **18.89 s**（18.55–22.14） | **136.39 s**（55.01–193.56） | **+622.0%**（+117.5 s） |
| 首次 observe 结果字符 | 1054 | 1727 | +63.9% |
| `usage.inputTokens`（未缓存输入）中位 | 3968 | 6856 | +72.8% |
| `promptTokensTotal`（各步 prompt 合计）中位 | 27,889 | 55,523 | +99.1% |
| `billableTokens`（input+output+cacheWrite）中位 | 4,178 | 20,018 | **+379.1%** |
| `outputTokens` 中位 | 233 | 13,162 | **+5548.9%**（~56×） |
| 最大单步 prompt tokens 中位 | 9,881 | 25,450 | +157.6% |

- 观察：本 fixture 下未观察到 SoM 带来准确率提升；annotate 臂在 r2/r3 额外调用 `screen_zoom`/`catalog`/多次 observe，并产生大量 reasoning/output tokens，显著抬高成本与 wall。结论仅适用于该简单均匀网格/该模型/该提示；不能外推为所有视觉任务无收益；默认 `visualEnhance:off` 合理。

### 72.4 `detail`+`max_nodes` 的 token 降幅（`--modes tree`，3 轮，100 按钮大 AX 树；检索目标编号不点击）

| 指标（中位，n=3/臂） | full（默认 detail/数量） | bounded（`detail:"compact", max_nodes:32`） | 变化 |
|---|---:|---:|---:|
| 检索正确率（目标位置 0/7/15（3 轮；第 4 轮位置 23 预留未运行）） | **3/3** | **3/3** | 0（无损失） |
| 工具结果字符（首次 observe） | 3696 | 1050 | **-71.6%** |
| `usage.inputTokens`（未缓存输入）中位 | 4465 | 3020 | **-32.4%** |
| `billableTokens` 中位 | 4536 | 3125 | **-31.1%** |
| 最大单步 prompt tokens 中位 | 10,519 | 9,073 | -13.7% |
| `promptTokensTotal` 各步合计中位 | 18,930 | 17,485 | -7.6%（系统/工具定义缓存前缀占主导） |
| `outputTokens` 中位 | 71 | 105 | +47.9%（绝对 +34） |
| wall 中位 | 14.58 s | 15.55 s | +6.7%（<1s，噪声） |

- 输出结果字符与未缓存/计费输入 token 均明显下降；目标在 32 节点上限内，正确率不变。全 prompt 合计降幅较小是因为固定 system/tools 前缀占大头且 provider 缓存命中；`detail` 与 `max_nodes` 为联合臂，未单独拆分两者贡献。

### 72.5 `computer_batch` 对真实模型轮次与 wall time 的影响（`--modes batch`，3 轮，改值+Submit+ClickMe）

| 指标（中位，n=3/臂） | sequential（逐步） | computer_batch（单次） | 变化 |
|---|---:|---:|---:|
| oracle 通过（文本/Submit=1/ClickMe=1/状态 DONE） | **3/3** | **3/3** | 0（无损失） |
| 模型请求 steps | 6 | 3 | **-50%** |
| 工具调用次数 | 5 | 2 | **-60%** |
| wall 时间（含 dsh 启动） | **25.84 s**（25.42–45.46） | **16.30 s**（16.10–18.50） | **-36.9%**（-9.54 s） |
| `promptTokensTotal` 中位 | 57,462 | 26,619 | **-53.7%** |
| `billableTokens` 中位 | 4,155 | 3,415 | **-17.8%** |
| `outputTokens` 中位 | 656 | 213 | **-67.5%** |
| `usage.inputTokens` 中位 | 3,556 | 3,202 | -10.0% |
| 最大单步 prompt tokens 中位 | 10,702 | 9,179 | -14.2% |
| observe 结果总字符中位 | 1808 | 778 | -57.0%（少一次中间观察） |

- 3/3 次 batch 调用回执均为 `批量完成：3/3 步`（`set_value` 与两次 `click` 在真实驱动下均 `effect:unverifiable`，任务需 `allow_unverified:true`；这是 `computer_batch` 的既定 opt-in 语义）。batch 臂 prompt 明确给出 dispatcher 路由与模板（隐藏工具需引导）；sequential 臂无该提示。一次 sequential 探索轮遇 provider `content_filter` 被剔除并用 pass 轮补足 n=3。

### 72.6 限制与结论

- 每臂 n=3、单一模型/路由（opencode-go/deepseek-v4.1-flash）、自建 WinForms fixture；wall 包含 dsh 启动与 fixture 设置之外的模型/工具时间，provider 网络间歇抖动已重试剔除 ENV；不能作为大规模统计结论。
- 总结合论（本工作树/本测试条件）：**detail+max_nodes 有明确且可量化的 token/字符收益（字符 -71.6%、inputTokens -32.4%、billable -31.1%），准确率不变；computer_batch 显著降低模型轮次/工具调用/wall/总 prompt tokens（steps -50%、wall -36.9%、prompt -53.7%）且准确率不变；SoM 在本简单任务上无准确率增益反而大幅增加成本/耗时（billable +379%、wall +622%），维持默认 off，后续需优化标注可读性/适用场景再评估；OCR/annotate 热态增量约 +50ms / +90–144ms，像素 helper 热态约 30ms、冷启动约 1.1–1.4s。**
- 未改变默认配置（`visualEnhance:off`/`batchMode:off`/`imageDedup:off`/`hostWindowGuard:auto`）；未 commit/push/tag/npm publish/部署。

## 73. 2026-12-18 能力—应用面（数据 + 文档 + 运行时轻量暴露；未发布）

- 目标：按 `docs/DESIGN-PRINCIPLES.md` 建立统一的“能力—应用面”：能力目录、条件类 × 任务族两层应用分类、路由角色与默认姿态/证据/限制；在 `computer_do` 的 `catalog`/`status` 做紧凑加性暴露，不新增工具、配置键或 action 枚举，不改默认行为。
- 实现：新增纯数据单一来源 `lib/capabilityCatalog.js`（24 能力 / 9 条件类 / 9 任务族；`CAPABILITY_SURFACE_VERSION=1`）；新增权威文档 [docs/CAPABILITY-MAP.md](CAPABILITY-MAP.md)（能力目录、条件类/任务族总览与路由、两张能力×应用矩阵、默认姿态/证据缺口、catalog/status 用法与维护规则）；同步 TOOLS/WINDOWS/ARCHITECTURE/DESIGN-PRINCIPLES/docs.README/README/ROADMAP/VERIFICATION/store-evidence 等文档与旧 21/16 隐藏计数/工具清单漂移（同时修正 MAINTAINING 工具面行、docs.check 跳过 `.zcode` 本地规划目录）。
- 运行时：`computer_do({action:"catalog"})` 无 query 时保持 23 隐藏工具签名与 `tools` 不变，仅追加一行能力/应用查询提示；能力/应用 ID 或别名精确查询返回路由视图（如 `canvas`/`dialog`/`office`/`ocr`），普通工具名查询仍走原 signature catalog；`computer_do({action:"status"}).diagnostics` 新增 `capabilitySurface` 摘要（版本、能力/条件/任务族计数与 ID 列表）。`computer_do` description 仅增加一小句 catalog query 提示；其余工具输出 schema、`ROUTED_DATA_SCHEMA`、可见面与默认配置未变。
- 离线门禁（2026-12-18 工作树）：`npm test` exit 0，**41 套 / 1391 项 / 0 失败**（新增 `capability-catalog.test.mjs` 10 项、`dispatcher.test.mjs` E1–E6 6 项、`contracts.test.mjs` G1b 1 项；原 40 套回归）；`npm run check` exit 0（语法 **113/113** JS、`docs:check` 16 项、tasks 907 项）；`npm pack --dry-run --json` **127 文件**（新增 `lib/capabilityCatalog.js` 与 `docs/CAPABILITY-MAP.md`，无 tests/evals）；`git diff --check` exit 0。
- 约束与未做：工具数 25 / dispatcher 2 可见 23 隐藏 / hybrid 7 可见 18 隐藏 / expand 分组 observe 2、actions 10、apps 3、verify 2、ops 5、task 1 全部不变；不新增配置键/默认值变更；无真机新操作或真实模型新实验；版本仍 0.9.0，未 commit/push/tag/npm publish/部署。

## 74. 2026-12-18 缺陷审计修复（D1–D10 + hostWindowGuard 绕过；未发布）

- 范围：按 `docs/DESIGN-PRINCIPLES.md` 与能力—应用面审计发现的 P0/P1 缺陷及宿主保护绕过；不新增工具、配置键或 action 枚举，不改变默认 off 姿态（`visualEnhance:off`/`batchMode:off`/`imageDedup:off`/`hostWindowGuard:auto`）与版本 0.9.0，未 commit/push/tag/npm publish/部署。
- 视觉/隐私与基线：`lib/observe/format.js` 导出共享脱敏辅助；`visual_expect` OCR 文本谓词复用敏感矩形脱敏，敏感区域无法确定返回 `unavailable(redaction_unavailable)`，OCR 截断/脱敏未命中返回 `unknown(ocr_truncated|ocr_redacted)`（`text_absent` 不误判 satisfied）；`normalizeOcr` 透传单行/总截断；`region_changed` 基线记录 generation/pid/windowId/region/TTL 并设上限，`stop`/`resume`/代次变化清理，`no_baseline`/`region_mismatch` 丢弃并重抓返回 `unknown/baseline_captured`。
- 弹窗：`computer_popup capture` 解析目标 pid（显式或快照），`tools/popup-scan.ps1` 截图前校验 `IsWindowVisible`、pid 归属与顶层窗口（`GetAncestor(GA_ROOT)`），失败返回 `hwnd_not_target` 且不截图/不 OCR；`capture+ocr` 仅输出 `{status,source,lineCount,truncated}` 摘要，不回显原始 OCR 行。
- 动作后处理与像素：`tools/image-probe.ps1` 新增幂等 `discard_baseline`，`compare_after` 在 `keep:false` 时 try/finally 清理；`buildPostChecks` 子检查独立异常隔离，早退/拒绝由 `finally` 释放基线，XAML 回退路径合并后置检查；`runExpectEffect` 保留 `unavailable` 并仅输出安全结果字段；`pixelEffect` 保留合法零阈值，`visual_expect` 严格校验数值类型及 `noise_at <= changed_at`（逆序/非法返回 `INVALID_ARGUMENT`）。
- 批处理/可观测性/错误：`computer_batch` dry-run 补齐后置参数与视觉门禁、元素存在性、relative/from_zoom 与 drag 边界校验，步骤回执仅含安全后置摘要；`trajectory` 落盘 `ACTION_META` 白名单标量、安全后置摘要与分布计数（不含原始正文/expect/observed）；`pipeline` 预派发校验错误标 `not_sent/never` 并保留具体 `code`，`parseExpect`/`parseRegionSpec` 抛 `INVALID_ARGUMENT`。
- 宿主窗口保护：PTC `show`/`scroll`/`selectText`/`paste` 授权传递解析后的 `pid/windowId`（`authorizeNative` 快照补 `windowId`），拒绝路径零 native helper/零剪贴板写入；`hostWindowGuard` 显式目标工具按参数目标判定并用 `pidOfWindow` 解析 pid，不因无关快照误拦；`hover(real=true)` 无目标身份时保持无法判定边界。
- 离线门禁（2026-12-18 工作树）：`npm test` exit 0，**41 套 / 1440 项 / 0 失败**（`visual-enhance` 39→54、`batch` 26→48、`contracts` 36→43、`trajectory` 20→24、`ptc` 212→213，共 +49）；`npm run check` exit 0（语法 **113/113** JS + `bash -n` 2 脚本、`docs:check` 16 项、tasks **907 项**）；`npm pack --dry-run --json` **127 文件**（无新增/入包测试或探针）；`git diff --check` exit 0。
- 真机复核（当前桌面，自建 WinForms fixture，精确 HWND/PID 清理）：`node evals/probe-features-live.mjs` **17/17 通过**（fixture pid=8796，已确认进程退出；更新 `computer_popup capture+ocr` 预期为摘要且不回显原始行）；`node evals/probe-safety-runtime.mjs` **13/13 通过**（fixture pid=49968，已确认进程退出）。
- 未做/保留：D11–D15（平台/几何补全、默认姿态证据、大规模分类面）仍作为已知限制登记在 `docs/CAPABILITY-MAP.md` 与 `lib/capabilityCatalog.js`；无真实模型新 A/B。

## 75. 2026-12-18 发布前真机测试聚合与 oracle 去重（未发布）

- 目标：把发布前真机无模型门禁从多次独立启动脚本/窗口聚合为一次共享多动作流程，消除 S4 与全量的重复执行；不新增产品工具、配置键或 action，不改变默认 off 姿态/版本 0.9.0，不 commit/push/tag/npm publish/部署。
- 实现：新增 `evals/lib/release-fixture.mjs`（WinForms 主窗 + owned popup，融合安全密码/点击见证与特性 OCR/标注/像素/弹窗控件；状态与控制文件 reset 协议；精确 HWND/PID 清理与 180s 自关闭定时器）；新增 `evals/release-live.mjs` 与 `evals/lib/release-phases/{runtime,safety,features,notepad}.mjs`（一次加载/配置插件与驱动进程、共享 fixture 窗口、phase 间 reset；`--phases`/`--rounds`/`--out`）；`verify-runtime.mjs` 重构为可导出 `runVerifyRuntime` 且保持 npm 包内独立 CLI 18 项；`evals/probe-safety-runtime.mjs`/`evals/probe-features-live.mjs`/`tests/live-action.e2e.mjs` 保留为兼容封装；`evals/verify-oracles.mjs` 全量一次输出 `阶段汇总` 并写入 `summary.json`，发布门禁不再重复跑 `--stage S4`（按任务步骤由 400 次 PowerShell 调用降为 284 次，省 116 次 S4 重复调用）。
- 离线门禁（2026-12-18 工作树）：`npm test` exit 0，**41 套 / 1440 项 / 0 失败**；`npm run check` exit 0（语法 **119/119** JS + `bash -n` 2 脚本、`docs:check` 16 项、tasks 907 项）；`npm pack --dry-run --json` **127 文件**（evals 不入包）；`git diff --check` exit 0。
- 兼容入口真机复核：`node verify-runtime.mjs` **18/18**；`CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` **18/18**；`node evals/probe-safety-runtime.mjs` **13/13**；`node evals/probe-features-live.mjs` **17/17**；`node tests/live-action.e2e.mjs 3` **33/33 步**（临时自建窗口/精确 PID 清理；Notepad 残留标签按脚本提示人工处理，不按进程名杀）。
- 聚合入口真机复核：`node evals/release-live.mjs --out .dsh-test/release-report.json` exit 0，**81/81 通过**（durationMs=49517）：runtime **18/18**（2804ms）、features **17/17**（7726ms）、safety **13/13**（5216ms）、notepad **33/33**（29831ms）；共享 fixture `S4-RELEASE-mxsr5hltxl80` pid=2552，`fixture cleanup: closed=true forcedExactPid=false mainHwnd=50659618 popupHwnd=104142350`；Notepad 残留唯一标题标签 `LIVE-E2E-104358.txt` 由精确 PID 清理，未按进程名杀；临时 report 文件已删除。`--phases runtime,features,safety` 子集此前复核 **48/48**。
- oracle：`node evals/verify-oracles.mjs` 全量单次 exit 0，**40/41 PASS + t13 SKIP**（0 FAIL/ENV/dirty）；`阶段汇总`: S1 10/10 PASS、S2 5/5 PASS、S3 25/26 PASS + 1 SKIP、S4 **16/17 PASS + 1 SKIP**；日志 `evals/verify-runs/2026-12-18T08-41-16`（gitignored）。
- 约束：未改变产品默认配置/工具面/包清单/版本；`evals/` 仍不入 npm 包；文档已同步（PUBLISH §3 复合门禁、VERIFICATION/TESTING/MAINTAINING/evals README、CHANGELOG 未发布节）。
- 耗时对比（同机实测）：旧四命令基线（从 `79c1aa0` 临时导出脚本运行后已删除）verify-runtime **7.715s** + safety **11.689s** + features **11.946s** + live-action **30.323s** = **61.673s**；新聚合 `release-live` **49.517s**（−12.156s / **−19.7%**）。oracle 全量单次 284 步合计 **781.664s（13.03min）**，其中 S4 子集 116 步 **417.663s（6.96min，53.4%）**；旧的 S4+全量重复门禁估算 **1199.327s（19.99min）** → 单次 **781.664s**，省 **417.663s（6.96min，−34.8%）**。以上仅统计真机 live 与 oracle 这两块，不含离线/perf/host 探针。

## 76. 2026-12-24 本机 dsh 升级 0.3.0-rc.5：差异审计、链路核对与基础测试

- 环境：Windows 11 x64（10.0.26200）；Node v24.22.3；全局 `dsh 0.3.0-rc.5`（嵌套 `@deepseek-ai/dsh-tools 0.3.0-rc.5` / `schemastery 3.20.1`）；`cua-driver 0.52.13`（modern）；运行前无用户 Notepad（`NO_NOTEPAD`）。为核对差异，在临时目录全新 `npm install @deepseek-ai/dsh@0.3.0-rc.5`（`--ignore-scripts`）并与全局安装逐包/逐文件哈希比对；未修改用户 `~/.dsh` 与全局 `dsh` 安装。
- 版本差异（GitHub `dsh-v0.3.0-rc.3...dsh-v0.3.0-rc.5` 11 commits / 479 files + npm 发布说明）：
  1. **rc.4（2026-12-17）**：`tool-bash` 执行时接受省略 `description`（模型 schema 仍要求；若提供必须为非空字符串）；Web `ui-tool` 终端卡片按结果记录 `cwd` 识别无 description 的一次性 Bash 结果；测试/快照更新；其余为包版本号 bump。
  2. **rc.5（2026-12-23）**：`tool-pwsh` 同样在模型 schema 保持严格的前提下允许执行时省略 `description`；`ui-tool` 将无 description 的一次性结果识别扩展到 pwsh，并修复前台 shell 命令超时转后台后 UI 卡片误判 `exit code 0/done` 的问题（改为 generic，不推断退出状态）；测试/预览夹具与版本号 bump。
  3. 全量 diff 的非版本源码改动仅 4 个文件：`packages/shell/tool-bash/src/index.ts`、`packages/shell/tool-pwsh/src/index.ts`、`packages/client/ui-tool/src/client/tool/models/terminal-card-model.ts`、`packages/client/ui-tool/src/client/tool/toolviews/bash-sample.tsx`；其余为 `package.json` 版本/依赖 bump、测试、快照与文档。`dsh-tools` / `dsh-agent` / `dsh-session` / `dsh-system-prompt` / `dsh-user-approval` / `dsh-attachment` / `dsh-llm` / `dsh-tool-registry-*` / `dsh-workflow-ptc` / `dsh-cua*` 无源码变化；`docs/upgrade-guide` 在 rc.2 后无新增条目，无插件迁移动作。官方 CU 的 JS/TS 包（`dsh-cua`、`dsh-computer-use`、`dsh-cua-mcp`、`dsh-cua-animations`、实验性 cua-driver provider）也只改了 `package.json` 版本/依赖；但 `dsh-cua-windows` 与 `dsh-cua-macos` 的 native helper 产物随 rc.5 重建/重签：Windows `cua-helper.json` 的 version/commit/buildKey 变化（ProductVersion commit `4dc8703c`→`2166715e`、Authenticode 时间戳 2026-12-16→2026-12-23），二进制差异仅见版本元数据、构建路径/时间戳与签名区，未发现新增/删除功能字符串；macOS `cua-helper.json` 的 `sourceDigest` 保持 `188f8f9f8dea5725b3eea8d6ec91c54ade6f33817cb40ed9f4325d081b878d29` 不变，Info.plist 相同，bundle 仅 `dsh-cua-native`/`dsh-app-cast-helper`/CodeResources/签名变化。
  4. 全局安装与全新 rc.5 安装比对：646 个包 0 版本不一致；仅发现全局侧 3 类本地/运行态差异——`@deepseek-ai/dsh-permission-presets/lib/index.js` 的既有 WSL bash 本地补丁（备份 `.bak-20261224-133504`，把缺少 `sandboxMode` 的 throw 改为 warning，未改动）、`@deepseek-ai/dsh-cua-windows` 运行日志、`node-pty` 的 conpty 构建产物（全新安装使用 `--ignore-scripts`）；其余包与 `@deepseek-ai/dsh` 自身 843 个文件一致。
- 作用链路核对：
  - 兼容范围 `>=0.2.2-rc.1 <0.4.0-0` 覆盖 `0.3.0-rc.5`；`package.json` devDependency 升至 `@deepseek-ai/dsh-tools 0.3.0-rc.5`（`package-lock.json` 全量同步 rc.5；`schemastery 3.20.1` 不变）；`tests/package-manifest.test.mjs`、`tests/docs.facts.json`（`dshBaseline`/`dshToolsBaseline`/`lastVerified`）同步。
  - `dsh --profile web --dump-config`（只读）在 rc.5 下仍包含 `dsh-win-computer-use` 配置块；`dsh-web-task.log` 无本插件加载错误；存在既有无关告警：`dsh-rules-manager@1.7.0` 与 dsh 0.3 不兼容被跳过、`dsh-background-agents` continuable provider 错误。
  - 插件使用的宿主契约未变化并经真实宿主探针覆盖：`ctx.tools.register` / 0.3 `AgentToolRegistry` + `ctx.tools.include` + `agent/created` / `session/event`（`agent-preset/selected`）、`Session.toolHistory()` / `tool-addition` / 重启与 fork、PTC `run_code` 下一步 SDK 绑定、Chat 预设工具过滤、官方 provider 冲突提示与 `ui-cua.enabled:false` hybrid 面、attachments/native/vision stub；`systemPrompt`/`agents`/`agentPresets`/`subagents`/`userQuestions` 服务代码未变。官方 CU 在 rc.5 下的宿主表现与 rc.3 一致（rc3 探针 13/13）：Chat 仅 `web_fetch`，Standard 含官方 `cua_run_code`，`status` 显示官方 provider 默认开启冲突提示，`ui-cua.enabled:false` 后无提示且 hybrid 面 7 工具正常；本轮未执行官方 CU 真实桌面操作，也未运行官方 CU 自带测试。
- 基础测试结果（dsh 0.3.0-rc.5；工作树含上述基线更新，未 commit/push/tag/publish）：
  - `npm test` → exit 0，**41 套 / 1440 项 / 0 失败**（rc.5 devDependency）。
  - `npm run check` → exit 0（语法 **119/119** JS + `bash -n` 2 脚本、`docs:check` 16 项、tasks **907 项**）；`npm pack --dry-run --json` **127 文件**（无 `evals/`/`tests/`）。
  - `node evals/probe-expand-host.mjs --mode restart|fork|ptc|rc3` → **12/12、10/10、8/8、13/13**（全部使用临时隔离 `DSH_HOME`/profile + 本地 mock provider；dsh=0.3.0-rc.5）。
  - `node evals/release-live.mjs` → exit 0，**81/81**：runtime **18/18**（3669ms）、features **17/17**（9303ms）、safety **13/13**（5560ms）、notepad **33/33**（40194ms）；fixture `closed=true forcedExactPid=false`；Notepad 运行前 `NO_NOTEPAD`，运行后按精确 PID 40936 `CloseMainWindow()`（无标题窗口与 `LIVE-E2E-770037.txt` 窗口）关闭，复核 PID 40936/58012/72060 全部退出、`NO_NOTEPAD`（未按进程名杀）。
  - `CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` → exit 0，**18/18**（真实 cua-driver 0.52.13，只读观察）。
- 未做/边界：本轮为小版本差异审计与基础测试，未在 rc.5 重跑全量 oracle、perf、官方 CUA 对比与真实模型 A/B（最近记录仍为 rc.3/§63–§75）；未直接触发 guarded 审批与 `computer_task` 委派；`dsh-permission-presets` 本地补丁未修改也未单独验证；未 commit/push/tag/npm publish/部署。

## 77. 2026-12-24 本机 dsh 升级 0.4.0-alpha.1：细节审计、插件迁移与基础测试

- 环境：Windows 11 x64（10.0.26200）；Node v24.22.3；全局 `dsh 0.4.0-alpha.1`（`dsh-tools 0.4.0-alpha.1` / `schemastery 3.20.2-alpha.3` / Cordis `4.2.2-alpha.3`）；`cua-driver 0.52.13`（modern）。运行前无用户 Notepad（`NO_NOTEPAD`）；运行后按精确 PID 清理并复核 `NO_NOTEPAD`。未修改用户 `~/.dsh` 或 web profile；未 commit/push/tag/npm publish/部署。
- 宿主版本变化（安装包、类型与升级指南核对）：
  1. **Cordis 4.2.2-alpha.3**：关联服务键改用 `:`（如 `remote:<ns>`/`connection:authentication`/`uiSession:sessionStatus`，运行时仍静默兼容旧 `.` 并将在后续破坏性版本移除）；`ctx.on/once` 第三个参数改为 `EventOptions` 对象，不再接受布尔 `prepend` 简写。本插件只用简单服务名且无布尔第三参，无需改代码；`package-lock` 随 devDependencies 引入 Cordis 4.2.2-alpha.3。
  2. **Agent/SubAgent**：`dsh-agent` 移除 `agentCarrier`；`dsh-subagent` 移除 `parentAgentOptionsForDelegation`；`startActivation` 结果改为 `{ output: ContentBlock[], stopReason, diagnostic? }`，移除 `outputSchema`/`result.structured`；`AgentFactory.start`/`AgentStartRequest` 取代旧 create/resume 分流；委派仍用 `provider`/`parent`/`prompt`/`delivery`/`agentOptions`/`maxDepth`，`spawn`/`fork` provider 仍注册。`@deepseek-ai/dsh-agent-tool-presentation` 已不在 0.4 包集中（本插件未引用）。13 项升级指南还覆盖 auxiliary-model、JobRegistry.detach、newFilePreview 移除、pi-ai 1.11 目录、workspace v3 环境与按 id 标识等宿主/UI 变更。
  3. **工具/PTC**：`dsh-tools` 的 `defineTool`、`AgentToolRegistry`、`ctx.tools.register/include/getAll`、`ToolStep`、`assertSupportedJsonSchema` 契约保持，离线 41 套通过；`dsh-tool-registry-ptc` 继续提供 `PtcToolRegistry` 与 `run_code` REPL/`tools:sdk`，新增沙箱提权审批辅助（`ESCALATION_SCHEMA_FIELDS`/`approveEscalation`），插件现有 `AgentToolRegistry` 与 `PtcToolRegistry` 隔离路径不变，真实宿主 PTC 探针通过。
  4. **官方 CU 0.4.0-alpha.1**：协议 `relative:true` 退役（旧 false/undefined 被剥离、true 明确报错并提示 `normalized`）；坐标操作新增 `normalized:true`（0–999 千分比）与 `mouseMove([dx,dy], {moveBy:true})` 相对位移（signed int32、无需截图/树、与 `normalized`/element 互斥、`INPUT_BUSY`/`POINTER_OUTSIDE_WINDOW`/DPI 与夹取语义）；系统输入默认 `blockSystemInput=false`、`requireSystemInputApproval` 默认 true（首次会话审批，审批后隐式激活目标，激活失败返回 `SYSTEM_INPUT_APPROVED` 且不发输入，内部激活不触发 `cua/operation-submit`）；新增 `simulateUserInput`（默认 false、启动警告、`external-input` 归属）；`cua/operation-submit` 仅对 Agent 提交操作发出；animations 新增 `agent/paused`/`agent/resumed` 暂停雾灰态、250ms 过渡、8 语言提示与 10 秒淡出/60 秒冻结；设置 UI 新增 16:9 预览、启用/停用与失败 toast；MCP 使用严格 form elicitation（不支持返回 `ELICITATION_UNSUPPORTED`，`DSH_CUA_CONSENT=allow` 同时批准应用访问与系统输入，`blockSystemInput:true` 可在 allow 模式阻止，2026-07-28 elicitation 模型不兼容）；官方 skill/guidance 同步。Windows native helper 重建/重签：`cua-helper.json` version `0.4.0-alpha.1`、commit `30555dc7f7cc1e0e88573621ef7839e155cd7deb`、`dsh-cua-windows.exe` 816624B、`CuaProtocol.dll` 93680B、新增鼠标位移/模拟输入符号；macOS 同步含 `KeyChord` 与 `sourceDigest` 更新。
- 插件迁移与影响：
  - `package.json` 的 `engines.dsh`、`dsh.compatibility.dsh`、`peerDependencies['@deepseek-ai/dsh-tools']` 从 `>=0.2.2-rc.1 <0.4.0-0` 扩为 `>=0.2.2-rc.1 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`（旧范围因 semver prerelease 规则不匹配 `0.4.0-alpha.1`）；`devDependencies` 升至 `@deepseek-ai/dsh-tools 0.4.0-alpha.1` / `schemastery 3.20.2-alpha.3`，`package-lock.json` 20 包同步；`tests/package-manifest.test.mjs` 与 `tests/docs.facts.json` 同步（`dshBaseline`/`dshToolsBaseline`/`schemasteryBaseline`、`offlineChecks` 1443）。
  - `lib/task.js` 保留旧宿主 `outputSchema` 首次请求与 `result.structured` 路径；当 alpha 返回纯文本 `output` 且无 `structured` 时，仅当整段/代码围栏为 JSON 对象才解析为结构化结果，并在回执明确标注“未经宿主 schema 校验 / 未按调用限制子 agent 工具集”；无有效 JSON 仍 fail-closed 报未结构化。新增 `tests/task.tool.mjs` T11 3 项断言；真实宿主新增 `evals/probe-expand-host.mjs --mode task` 6/6 通过（parent→child→parent 3 次 mock 请求，子 agent 同样看到 24 个工具）。
  - 官方 CU 对比探针 `evals/probe-cu-compare.mjs` 的 official 臂将 `click`/`scroll`/`drag` 的 `relative:true` 改为 `normalized:true`；插件臂继续使用插件自身工具协议的 `relative:true`（两套 API 独立，插件工具 schema 不改名，不构成插件用户破坏性变化）。
  - `evals/probe-expand-host.mjs` 适配 alpha 宿主内置工具数变化：restart 初始 24（rc.5 为 25）、expand observe 后 26（rc.5 为 27），对 0.3 维持旧期望；新增 `task` 模式到 `evals/`（不入 npm 包）。
  - 其余作用链路核对：`ctx.tools.register` / `AgentToolRegistry` + `include` + `agent/created` + `session/event`（`agent-preset/selected`）、`Session.toolHistory()`/`tool-addition`/重启/fork、PTC `run_code` 下一步 SDK、Chat 预设过滤、官方 provider 冲突提示与 `ui-cua.enabled:false` 后 hybrid 面、`attachments`/`llm`/`systemPrompt`/`agents`/`agentPresets`/`subagents`/`userQuestions` 均经真实宿主探针或离线测试覆盖。当前 web profile 已安装旧 `0.9.0` 副本仍被 alpha 宿主以 incompatible 跳过；临时隔离 profile junction 当前工作树加载正常。
- 基础测试结果（dsh 0.4.0-alpha.1；工作树未 commit/push/tag/publish）：
  - `npm test` → exit 0，**41 套 / 1443 项 / 0 失败**（较 2026-12-18 基线 +3：task T11；新增 3 项未改变历史基线 1440 的口径）。
  - `npm run check` → exit 0（语法 **119/119** JS + `bash -n` 2 脚本、`docs:check` 16 项、tasks **907 项**）；`npm pack --dry-run --json` **127 文件**（无 `evals/`/`tests/`）。
  - `node evals/probe-expand-host.mjs --mode restart|fork|ptc|rc3|task` → **12/12、10/10、8/8、13/13、6/6**（全部使用临时隔离 `DSH_HOME`/profile + 本地 mock provider；dsh=0.4.0-alpha.1）。
  - `node evals/release-live.mjs --out <TEMP>/release-live-alpha.json` → exit 0，**81/81**：runtime **18/18**（4196ms）、features **17/17**（9972ms）、safety **13/13**（5652ms）、notepad **33/33**（44065ms）；fixture `closed=true forcedExactPid=false mainHwnd=68885230 popupHwnd=112922768`。Notepad 运行前 `NO_NOTEPAD`，运行启动 PID 55164 / app_launch PID 37876，实际可见测试窗口属 PID 28024；按精确 PID 28024 `CloseMainWindow()` 两次关闭（无标题窗口与 `LIVE-E2E-770817.txt` 窗口），复核 PID 28024/55164/37876 全部退出、`NO_NOTEPAD`（未按进程名杀）。
  - `CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` → exit 0，**18/18**（真实 cua-driver 0.52.13，只读观察 T3 Code 窗口 pid=29320）。
  - 官方 CU alpha 协议冒烟：`node evals/probe-cu-compare.mjs --arms official --rounds 1 --cases coordinate_click` / `--cases scroll,drag` → 官方臂各 **1/1 PASS**（coordinate_click 3303.9ms、scroll 1585.7ms、drag 2239.6ms；3 个自建 fixture 全部精确关闭 `forced=0`；报告写 `%TEMP%`）。验证 official 臂 `normalized:true` 在 alpha 上命中坐标点击/滚动/拖拽；未跑完整 L1/L2 对比。
- 未做/边界：未在 alpha.1 重跑全量 oracle、perf、官方 CU 对比与真实模型 A/B（最近记录为 rc.3/rc.5，§63–§76）；未直接触发 guarded 审批（`userQuestions.ask` 仍经离线测试与 alpha 宿主探针的插件加载覆盖）；未运行官方 CU 自带真机桌面测试；未修改用户 web profile 或 `~/.dsh`；未 commit/push/tag/npm publish/部署。
## 78. 2026-12-24 官方 CU 0.4 吸收与改进（阶段 1–4；未发布）

- 目标：按 `IMPROVEMENT-PLAN.md` 与 2026-12-24 三个拍板设计点实施官方 CU 0.4.0-alpha.1 吸收：嵌套 `autonomy.systemInput: auto/ask/deny`（默认 `auto`，不增顶层配置键，`locked` 不自动强制 `deny`）、系统输入策略与窗口激活/焦点分离、严格前置激活失败语义、测试专用外部输入干扰探针、PTC 对象层 `normalized` 别名/`moveBy` 诊断、Windows 键名规范化、provider alpha 提示与短版干扰层级。版本仍 0.9.0；未 commit/push/tag/npm publish/部署。
- 代码与契约：
  - 新增 `lib/systemInput.js`（纯分类、`systemInputApproval`、请求上下文 ALS）与 `lib/keyChord.js`（组合键解析/无歧义 Windows 键名归一）；`hasNoActionableUia` 抽到 `lib/roles.js`（`backgroundInput.js` 保留导出兼容），避免策略依赖后台输入模块。
  - `lib/config.js`/`lib/policy.js`：`autonomy.systemInput` 嵌套 schema（默认 `auto`）、`normalizeAutonomy`、`describePolicy`、`evaluateSystemInputEscalation`；`evaluatePolicy` 在应用/真实指针硬拒绝之后、询问/允许之前判系统输入（`deny` → `policy_system_input_denied`；`ask` → `policy_system_input`/子 Agent `policy_subagent_system_input`）；支持一个 ask 决策携带多个 `approvals`（guarded 敏感应用 + system-input 顺序审批，guarded 真实指针询问覆盖 `hover(real=true)`）；`systemInput=ask` 缓存键 `system-input`，子 Agent 拒绝/不能继承，超时不缓存（与既有 guarded 一致）。
  - 分类：`computer_click` 家族/type/key/scroll/drag 的 `foreground=true`、`deliveryMode=foreground`、`modifier`、`computer_key` 组合键、`computer_drag.dwell_ms>0`（私有 SendInput）、`computer_hover(real=true)`、B1 合成触控/B2 光标锚定/B3 窗口锚定（无 UIA + allowedApps + 单次左键 + 合成/锚定配置开启）属于系统输入；B0 窗口/控件消息不属于系统输入；`computer_activate`/`show`/`app_launch(bring_to_front)` 不纳入系统输入策略；`locked` 保持既有语义。
  - `lib/pipeline.js`/`lib/cua.js`/`lib/foreground.js`：`runGuarded` 为每次工具调用建立系统输入上下文；`cuaDeliver` 在 `deliveryMode=auto` 的 L2/L3 真正升级前按需复用同一策略/批准缓存（`deny` 禁止升级，L1 已 `background_unavailable` 时零派发 `not_sent`；L1 `unverifiable` 时策略拒绝只阻止升级、保留 `actionSent:true`/`possibly_sent` 不误标 `not_sent`）；`bringToFrontAndRun` 前置明确失败（拒绝/error/异常，非 `{}` 未确认）且尚未发送任何输入时返回 `SYSTEM_INPUT_ACTIVATION_FAILED`（`actionSent:false`、`dispatchStatus:not_sent`、`retry:reobserve`，保留快照与批准缓存）；前置超时沿用 `OPERATION_TIMEOUT`；失败不误清快照。
  - PTC：`lib/ptc/protocol.js` 接受 `normalized:boolean`（与 `relative:true`/`elementId` 互斥、0–999 整数）、`moveBy:boolean`，映射 `policy_system_input_denied`→`POLICY_DENIED`、`INPUT_CLEANUP_SUSPECT`→`INPUT_CLEANUP_SUSPECT`（修复内层工具曾落到 `OPERATION_LOCKED` 的实测缺陷）、`SYSTEM_INPUT_ACTIVATION_FAILED`；`tool-interact.js` 将 `normalized:true` 映射内部 `relative:true`、`normalized:false`/省略为像素、`mouseMove({moveBy:true})` 返回 `CAPABILITY_OPTION_UNAVAILABLE`（`details.option='moveBy'`，不调用 `move_cursor`/绝对坐标近似）；`tool-app.js` capabilities 增加 `systemInputPolicy`/`systemInputMode`（`foreground`/`approval`/`disabled`）并反映 `deny`/`ask`；`paste` 的 Ctrl+V 继承系统输入策略，UIA `scroll`/`selectText`/`show` 显式跳过系统输入分类；facade/`facade.d.ts` 透传 `normalized`/`moveBy`。
  - 键名规范化（依 `cua-driver 0.52.13 describe press_key/hotkey` 词表核对）：`enter→return`、`esc→escape`、`page_up/pageup/pgup→pageup`、`page_down/pgdown→pagedown`、`arrowup/down/left/right→up/down/left/right`、`del→delete`、`back→backspace`；`delete/del` 保持 Windows 前向删除、不映射为 `backspace`；未知键返回 `[invalid_key]`（`actionSent:false`/`not_sent`，meta `code=INVALID_ARGUMENT`，PTC → `INVALID_ARGUMENT`），不再盲发；`win/super/meta` 组合键保持原 fail-closed；backgroundInput B0 使用归一后的键名。
  - 提示/文档：`lib/tool-defs/meta.js` provider 冲突提示补充 `0.4.0-alpha.1` 官方 CU 默认允许请求系统输入/首次会话审批、`blockSystemInput: true` 与 `hostWindowGuard` 不约束官方 CU；`computer_do` description 加入“先观察→后台→auto 升级→显式系统输入”短版层级；`docs/AUTONOMY.md` §5.1、`docs/DESIGN-PRINCIPLES.md` §7.1 同步。
  - 测试：新增 `tests/system-input.test.mjs` 23 项（真实 pipeline/cuaDeliver/foreground + 假 transport）；`policy.test.mjs` +15、`ptc.test.mjs` +19（F2j–F2o/F3a–F3m）、`config.plumbing.mjs` +3（B18d–f）、`key.xaml.mjs` +4（K37–K40）；`evals/lib/external-input.mjs` + `evals/probe-external-input.mjs` 纳入语法检查；`IMPROVEMENT-PLAN.md`/ROADMAP/CONFIGURATION/AUTONOMY/SECURITY/TOOLS/ERRORS/PTC/BACKGROUND-INPUT/TESTING/VERIFICATION/store-evidence/CHANGELOG/README 等当前参考文档同步。
- 离线门禁（2026-12-24 工作树）：
  - `npm test` → exit 0，**42 套 / 1507 项 / 0 失败**（较 0.4 alpha 迁移基线 41 套/1443 项 +64：system-input 23、policy +15、ptc +19、config.plumbing +3、key.xaml +4；历史 1440/1273/1240 口径不改）。
  - `npm run check` → exit 0（语法 **123/123** JS + `bash -n` 2 脚本、`docs:check` 16 项、tasks **907 项**）；`npm pack --dry-run --json` **129 文件**（新增 `lib/keyChord.js`、`lib/systemInput.js`，无 `tests/`/`evals/`/`docs/IMPROVEMENT-PLAN`）；`git diff --check` 通过。
- 真机/宿主回归（dsh 0.4.0-alpha.1；cua-driver 0.52.13；Windows 11 x64；Node v24.22.3）：
  - 外部输入干扰探针 `node evals/probe-external-input.mjs --rounds 3` → exit 0，**63 PASS / 0 BLOCKED / 0 ENV / 0 FAIL**（每轮 21 项：inputGap 打断前台动作 `USER_ACTIVE` 零派发/静默后重试一次成功且副作用一次/observe 不计 idle/后台动作不受影响；B0 基线/干扰下仍投递且不移动光标；连续外部光标运动期间 B1 synthetic、B2 cursor、B3 window 均 `desktop_busy` delivered=false；静默后 B3 窗口还原、B2 光标/BlockInput 字段（无 BlockInput 权限时 `cursor-clip` 兜底 `cursorRestored/clipRestored`）、B1 不移动光标/前台；foreground 目标在后台只点击一次并恢复 B 的 owned popup 前景；目标关闭时严格前置失败 `SYSTEM_INPUT_ACTIVATION_FAILED`/`actionSent:false`/`not_sent`/`reobserve`；两实例快照/点击隔离、跨实例快照 `STALE_SNAPSHOT` 零副作用、stop 锁存覆盖动作与观察、`resume` 解锁、全局输入安全锁存阻止两实例输入且允许观察、`stop→resume` 解除后恢复输入）。报告写 `%TEMP%`（`dsh-external-input-2026-12-24T12-36-31.json`，durationMs=338472；fixture 18 个全部 `closed=true forcedExactPid=false`；background app 3 个全部 closed；光标运动 9 次全部 restored）。**该探针只使用合成外部输入，不作为真实用户证据**；期间桌面存在外部输入时曾出现 ENV/BLOCKED 记录（未计入 PASS），延长基线等待并加强环境判定后重跑 3 轮全过。
  - `node evals/release-live.mjs --out <TEMP>/release-live-sysinput.json` → exit 0，**81/81**：runtime **18/18**（3203ms）、features **17/17**（8805ms）、safety **13/13**（5513ms）、notepad **33/33**（29588ms）；共享 fixture `closed=true forcedExactPid=false mainHwnd=431033862 popupHwnd=203363534`。Notepad 运行前无用户实例；运行后残留测试标签 `LIVE-E2E-541092.txt`，按精确进程/PID 15704 的 `CloseMainWindow()` 两次（无标题窗口与目标文件窗口）关闭并确认进程退出、无 Notepad 进程残留（未按进程名杀）；PID 9484/53232 随同退出。
  - `CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` → exit 0，**18/18**（真实 cua-driver 0.52.13，只读观察 T3 Code 窗口 pid=29320/window_id=528824）。
  - host 探针（临时隔离 `DSH_HOME`/profile + 本地 mock provider）：`--mode restart|fork|ptc|rc3|task` → **12/12、10/10、8/8、13/13、6/6**；expand 初始工具 24、展开后 26（含 `screen_zoom`/`computer_popup`），toolHistory 重启/fork、PTC 下一步 SDK、Chat 过滤、provider 冲突/关闭、alpha `computer_task` 真实委派与最终 JSON 解析均通过。
- 未做/边界：未在 alpha.1 重跑全量 oracle（41 任务）、perf（72 项）、官方 CU 完整 L1/L2 或真实模型对比（P2-D 与 P3 `agent/paused` 保持待凭据/评估；不把未跑写成通过）；未修改用户 `~/.dsh`/web profile（旧 0.9.0 副本仍被 alpha 宿主跳过）；未 commit/push/tag/npm publish/部署。
## 79. 2026-12-24 官方 CU 对比复跑（dsh 0.4.0-alpha.1：L1 + L2 默认三任务 + 综合任务）

- 环境/范围：Windows 11 x64（10.0.26200）；Node v24.22.3；dsh **0.4.0-alpha.1**；cua-driver 0.52.13（modern）；L2 模型路由 `opencode-go/deepseek-v4.1-flash`（`opencode go 6649` 规则；key 运行时从本地 ZCode 配置读入子进程 env，不打印/不落盘/不入库）。脏桌面，用户 `dsh web` 进程及 helper 全程未操作；L1 期间偶发真实桌面输入，按下文 ENV/复跑处理。报告只写 `%TEMP%`，未入库；fixture 仅按精确 HWND/PID 关闭，不按进程名杀进程；未 commit/push/tag/npm publish/部署。
- 探针加固（`evals/probe-cu-compare.mjs`；仅 eval，不进 npm 包）：
  - `waitQuiet` 阈值 1600→2600ms（timeout 6000→8000ms），降低官方/插件系统输入被残留输入打断的概率。
  - `input_gap`：setup activate 前等待 input idle≥5600ms（12s 窗口；不达返回 setup ENV，避免上一臂合成点击残留导致插件 `inputGapMs=5000` 在 setup-activate 被拒）；reject 后 quiet2 等待 12s（原 8s）；quiet2 未达 6000ms 或 accept 仍返回 `USER_ACTIVE` 时记 ENV，不再误记 FAIL。
  - `node --check evals/probe-cu-compare.mjs` 通过；不改产品默认/工具/协议。
- L1 确定性矩阵（`node evals/probe-cu-compare.mjs --cases all --arms official,plugin --rounds 3 --out %TEMP%/cu-compare-l1-alpha-2026-12-24.json`；2026-12-24T12:56:55Z–13:14:25Z，102 轮次，exit 0）：
  - 官方臂：12 例 3/3 PASS；`background_click` 0/3（WPF 子项 `clicks=0`、`dispatched:true`，官方已知 mouse-in-pointer WPF 限制；WinForms 子项 PASS）；`show_activate` 0/3（`show` 恢复窗口成功、`activate` 返回 `FOREGROUND_DENIED`，前台 HWND 528824 为 ZCode 窗口）；`input_gap` r3（quiet2 后 idle=2579ms）、`drag` r1（`USER_ACTIVE`）、`paste` r3（click/paste dispatched 但 text 仍 `SEED`）各 1 轮受真实桌面输入/前台干扰。全量 42/51 轮 PASS、9 FAIL（6 个已知失败 + 3 个环境干扰；旧探针当时记为 FAIL）。
  - 插件臂：50/51 轮 PASS；仅 `input_gap` r2 在 setup-activate 被 `USER_ACTIVE` 拒绝（上一臂官方接受点击残留 < `inputGapMs=5000`，属环境/顺序干扰）。
  - 清理：`fixturesClosed=108`（`cleanup.fixtures` 114 条含关闭窗口子用例）全部 `closed=true`、`forcedExactPid=0`；剪贴板 6/6 恢复；`officialClose`/`officialGapClose` 均 `closed=true,exitCode=0`。
- L1 加固复跑（`--cases input_gap,drag,paste --arms official,plugin --rounds 3 --out %TEMP%/cu-compare-l1-rerun-cases-alpha.json`；2026-12-24T13:16:38Z–13:20:45Z，exit 0）：
  - `input_gap`：官方 2/3 PASS + 1 ENV（r1 setup 前 idle=3703ms 未达 5600ms，真实输入活跃）；插件 **3/3 PASS**（2058.3ms 中位）。
  - `drag`：官方 **3/3 PASS**（2151.5ms 中位）；插件 **3/3 PASS**（3177.5ms 中位）。
  - `paste`：官方 **3/3 PASS**（2462ms 中位）；插件 2/3 PASS + 1 ENV（r1 waitQuiet 前 idle=15ms）；插件全量轮次 3/3 PASS。
  - 清理：18 条清理记录全部 `closed=true`、`forcedExactPid=0`；剪贴板 6/6 恢复；`officialClose`/`officialGapClose` 均正常退出。
  - 综合口径：插件 **17/17 用例 PASS**（跨全量+复跑 51/51 轮）；官方 **15/17 用例具备通过能力**（14 例 3/3 + `input_gap` 2/3 PASS + 1 ENV；`background_click`/`show_activate` 0/3）。L1 全量+复跑共 126 条 fixture 清理记录（108 `withFixture` + 18 复跑）全部精确关闭、无 forced。官方 alpha 能力清单仍 25 方法（含 `toggleMouse`/`sendKeyEvent`），插件 23；官方 `normalized:true` 在坐标点击/滚动/拖拽均命中；插件 `relative:true` 仍按自身协议命中。
- L2 默认三任务（`node evals/probe-cu-compare-model.mjs --tasks form,scroll,visual --arms official,plugin --rounds 3 --timeout-min 6 --out %TEMP%/cu-compare-l2-alpha-2026-12-24.json`；2026-12-24T13:21:07Z–13:59:42Z，18 次运行，exit 0）：
  - 官方臂 **8/9 PASS + 1 ENV（timeout）**：`form` r1 361.72s 超时（steps 11 / calls 11 = 1 `skill` + 10 `cua_run_code`；工具结果无错误，模型先选中 Firefox 窗口并在 `listApps`/`findApps`/`getApp`/`listWindows` 间反复搜索目标标题，共 74 次内部操作、16 次 auto-consent；oracle `text=SEED,submits=0`）；`scroll` 3/3 PASS（149.6/115.16/254.52s；r1/r3 各 1 次工具错误，模型自行恢复）；`visual` 3/3 PASS（74.07/98.62/59.92s）。
  - 官方 form r1 复查（`--tasks form --arms official --rounds 1 --round-start 1 --timeout-min 10 --out %TEMP%/cu-compare-l2-form-r1-retry-alpha.json`）：**1/1 PASS**，92.47s、12 steps、11 calls、16 consent、oracle `submits=1,text=L2-FORM-7K2,status=SUBMITTED:L2-FORM-7K2`；夹具 `closed=true forcedExactPid=false`。仅作补充，不改变主矩阵 8/9+ENV。
  - 插件臂 **9/9 PASS**：form 202/196.63/28.99s（steps 6/8/5，calls 5/7/4）；scroll 63.75/41.74/43.13s（steps 11/8/8，calls 10/7/7）；visual 29.48/27.73/25.23s（steps 5/5/4，calls 4/4/3）；全部 toolErr=0、consent=0，oracle 终态精确一次。
  - 汇总（仅 PASS 运行）：官方 8 次 wall 合计 1,238.7s、steps 116（中位 14）、calls 108（中位 13；8 `skill` + 100 `cua_run_code`）、toolErr 2、consent 113、非缓存输入 211,856 / cacheRead 2,619,231 / 输出 36,175 / 总 token 2,867,262；插件 9 次 wall 合计 658.7s、steps 60（中位 6）、calls 51（中位 5；`screen_observe` 30 + `computer_do` 21）、toolErr 0、consent 0、非缓存输入 83,976 / cacheRead 574,384 / 输出 6,999 / 总 token 665,359。含官方 ENV 全部 9 次运行：官方 wall 1,600.4s、steps 127、calls 119（9 `skill` + 110 `cua_run_code`）、总 token 3,111,934、consent 129、内部操作 646；插件不变。逐任务 PASS 中位：form 官方 243.4s（n=2）/插件 196.6s，scroll 149.6s/43.1s，visual 74.1s/27.7s。
  - 清理：18 个 fixture 全部 `closed=true forcedExactPid=0`；临时 host 目录已删除；探针进程结束，仅保留用户既有 `dsh web`/helper 进程。
- 综合任务（`--tasks workflow,formflow,dualwin --arms official,plugin --rounds 3 --timeout-min 8 --out %TEMP%/cu-compare-l2-complex-alpha-2026-12-24.json`；2026-12-24T14:02:05Z–14:39:10Z，18 次运行，exit 0）：官方 **5/9 PASS + 4 FAIL**（workflow 0/3：三次均 `selected=""`，其余编辑/提交/点击画板正确；formflow 3/3；dualwin 2/3：r3 窗口 A `submits=2`）；插件 **8/9 PASS + 1 FAIL**（workflow 2/3：r1 `clicks=2`，调用序列出现重复点击 ClickMe 一次；formflow 3/3；dualwin 3/3）；两臂 0 ENV/timeout，24 个 fixture 记录（含 dualwin 双窗口）全部 `closed=true forcedExactPid=0`，无残留探针进程/临时目录。合计：官方 wall 1,499.7s（中位 121.0s）/ steps 159（中位 16）/ calls 150（中位 15；9 `skill` + 136 `cua_run_code` + 5 `todo_write`）/ toolErr 2 / consent 122 / 总 token 4,285,588（非缓存 289,260 / cacheRead 3,934,690 / 输出 61,638）；插件 wall 660.1s（中位 53.5s）/ steps 125（中位 11）/ calls 117（中位 11；observe 60 + do 57）/ toolErr 0 / consent 0 / 总 token 1,795,728（142,435 / 1,630,723 / 22,570）。分任务 PASS 中位 wall：workflow 247.1s/108.3s、formflow 80.0s/43.8s、dualwin 117.9s/53.5s。
- 边界/未做：未在 alpha.1 重跑官方 API 主路由（`deepseek-flash`/`deepseek-v4-pro`，历史 QUOTA 延期）、`probe-plugin-perf`（72）、全量 oracle、Web PTC 探针、真实模型 A/B；L2 路由为 `opencode-go/deepseek-v4.1-flash` 回退路由，单机脏桌面 n=3 且模型/路由延迟波动大，仅方向性；L1 ENV 不冒充 PASS；官方 `show_activate` 0/3 是前台锁环境、`background_click` WPF 0/3 是官方公开限制；本次探针加固与文档/工作树改动未 commit/push/tag/npm publish/部署。
## 80. 2026-12-24 0.10.0-dev.0 dev 预发布（对应 dsh 0.4.0-alpha.1）

- 背景/决策：用户要求将 `feat/cu-04-alpha-absorption` 合并到 `main`，发布 **dev 版本**对应 dsh alpha 版本；**仅在 dsh rc 版本发布正式版**。`main` 已 fast-forward 合并 `005d2c9`，版本 bump `0.10.0-dev.0`（版本准备提交 `e0d5f5f`）；`latest` 保持 `0.9.0`，dev 预发布走 npm dist-tag `dev`；未部署/未修改用户 web profile。
- dev 预发布门禁（干净提交上执行；报告/日志写 `%TEMP%`，不入库）：
  - `npm run check` → exit 0（语法 **123/123**、`docs:check` 16 项、tasks **907** 项）。
  - `npm test` → exit 0，**42 套 / 1507 项 / 0 失败**。
  - `npm pack --dry-run --json` → `version=0.10.0-dev.0`，**129 文件**，无 `evals/`/`tests/`/`node_modules/`。
  - `node evals/release-live.mjs --out %TEMP%/release-live-0.10.0-dev.0.json` → exit 0，**81/81**：runtime **18/18**（4067ms）、features **17/17**（10260ms）、safety **13/13**（5784ms）、notepad **33/33**（40398ms）；fixture `closed=true forcedExactPid=false mainHwnd=44634638 popupHwnd=98505610`；Notepad 残留测试标签 `LIVE-E2E-606204.txt` 按精确 PID 34392 `CloseMainWindow()` 关闭（同进程 52256/66800 随同退出），复核无 Notepad 进程残留（未按进程名杀）。
  - `CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` → exit 0，**18/18**（真实 cua-driver 0.52.13，只读观察窗口）。
- 发布范围与边界：dev 预发布只跑离线/打包/真机聚合/CLI runtime 门禁；**未**在 dev 阶段重跑全量 oracle（41）、perf（72）、官方 CU 对比（alpha.1 对比见 §79）或真实模型 A/B；按用户策略，dsh 进入 rc 后发布正式版（latest）时再执行 formal 全量门禁。`v0.10.0-dev.0` 注解 tag 指向发布记录提交；npm 以 `--tag dev` 发布，`latest` 仍为 `0.9.0`；未修改用户 `~/.dsh`/web profile；未 tag/publish 正式版。
## 81. 2026-12-27 本机 dsh 升级 0.4.0-rc.1：官方 CU 0.4.0-rc.1 差异审计、链路核对与基础测试

- 环境：Windows 11 x64（10.0.26200）；Node v24.22.3；全局 `dsh 0.4.0-rc.1`（`dsh-tools 0.4.0-rc.1` / `schemastery 3.21.0` / Cordis `4.3.0`）；官方 CU 包 `0.4.0-rc.1`；`cua-driver 0.52.13`（modern）。运行前 `NO_NOTEPAD`；运行后 Notepad 残留标签 `LIVE-E2E-032218.txt` 由 release-live 启动（启动 PID 63520，实际窗口进程 PID 69000，launcher PID 69768），按精确 PID 69000 `CloseMainWindow()` 两次关闭，复核 69000/69768/63520 全部退出、无 Notepad 进程残留（未按进程名杀）；运行前用户 `dsh web` 进程（pid 29320 / window_id 528824）及 helper 全程未操作。未修改用户 `~/.dsh`/web profile；未 commit/push/tag/npm publish/部署。
- 官方 CU 0.4.0-alpha.1 → alpha.2/alpha.3/rc.1 差异（npm tarball 的源码/README/package.json/helper 元数据逐文件 diff + Windows 二进制字符串集差分；发布时间 alpha.2 2026-12-26T07:21Z、alpha.3 15:40Z、rc.1 16:16Z）：
  1. **0.4.0-alpha.2（主体）**：
     - `dsh-cua` 新增 `progressiveDisclosure: boolean` 默认 `true`（`CuaConfigFields`）：挂载 `skills` 且 Agent 可见 `skill` 工具且 `computer-use` 解析到本 provider 的 modelInvocable skill 时，系统提示词只保留短指引（先 `skill({ name: "computer-use" })` / `inspect(await tools.skill(...))`），完整 API 参考+平台规则（`offerSkill:true` 时拼行为规范）经 `computer-use` skill 动态披露；缺失/覆盖/关闭时回退全量内联；`assets/computer-use.md` 去掉开头强制声明。
     - `cuaPrograms.registerExtension()` 新扩展 API：`CuaProgramExtension = { tool, initializer }`，在 `cua_run_code` 私有注册表绑定工具并把 initializer 拼到 `globalThis.cua` 初始化语句；同对象多次注册共享、首个注册/最后释放重建运行时栈；新增 `stackTransition`/`failedRemoval` 重试、`FiberState.UNLOADING` 关闭判定、`release(agent)` 在 `workingDirectory` reload/卸载期间可用等生命周期健壮性改造；`tools` 在 `cua_run_code` 内包含 `cua` 与扩展私有工具。
     - PTC 运行时配置收敛：`standaloneRunCode.runtime` 移除 `executionMode`/`scriptPersistence` 拒绝项（`disableNodeApi` 仍拒绝）；`CuaAccess.ptcConfiguration()` 仅返回 `{ persistent }`；`enablePersistentPtc()` 不再改写 profile，无运行时/非持久分别抛 `cua/ptc-runtime-unavailable`/`cua/ptc-persistence-unsupported`。
     - native helper 改为预构建选择：`@deepseek-ai/dsh-cua/native-build` 不再导出 `buildNativeExecutable`；`sourceNativeHelper` 读 `native/.build/prepared/<arch>/selection.json`（`dev`/`release`/`skipped`），非法/缺失抛 `NATIVE_HELPER_UNAVAILABLE`/`NATIVE_HELPER_INVALID`；`skipped` 警告且 provider 不注册服务/工具；`buildTimeoutMs`/macOS `sourceSigning` 保留为无效兼容字段。
     - `dsh-cua-windows`：`resolveNativeExecutable`（源码构建选择 / 安装包 `native/bin/win-x64/dsh-cua-windows.exe`）；新增内置 `dsh-app-cast-helper.exe`（142,320 B，sdk 0.2.5，含 LICENSE 与 json）+ `cuaAppCastHelperPath` 服务；鼠标消息坐标换算改为按窗口所在显示器 DPI（`GetDpiForMonitor`/`MonitorFromWindow`/`MDT_EFFECTIVE_DPI`/`MONITOR_DEFAULTTONEAREST` 取代 `GetDpiForSystem`；新增错误文案 `The mouse recipient's display DPI is unavailable; read fresh application state`），README 新增“窗口跨多个显示器临界状态时鼠标消息位置可能计算不正确”限制；`guidance.ts` catalog 改为公共指引在前、`## Platform rules` 在后。
     - `dsh-cua` 权限面板 CSS（alpha.3）与 `@deepseek-ai/dsh-llm/types` 类型声明迁移；`dsh-computer-use`/`dsh-cua-animations` 全程仅 package.json 版本/依赖；`dsh-cua-mcp` 仅 README。
  2. **0.4.0-alpha.3**：`dsh-cua` 仅 `PermissionPanel.module.css` 卡片分隔线 `:first-child` 修正 + `@deepseek-ai/dsh-llm/types` 类型声明迁移；Windows helper 重建（commit `00c7f33d`，字符串级无功能变化）。
  3. **0.4.0-rc.1**：仅版本/依赖升级（cordis `~4.3.0`、schemastery `~3.21.0`、cordis-plugin-loader `~1.3.0`、cordis-plugin-timer `~1.4.0`）+ Windows helper 重建（commit `ffc697be`）；`dsh-cua` 源码与 alpha.3 相同。helper 清单：alpha.1 commit `30555dc7` → alpha.2 `fcc13654` → alpha.3 `00c7f33d` → rc.1 `ffc697be`；`dsh-cua-windows.exe` 816,624 → 817,136 B，`CuaProtocol.dll` 93,680 B 不变（仅版本/时间戳/签名区差异，字符串集无功能变化）。
  4. **明确未变化**：`dsh-cua/src/protocol.ts`、`src/guidance.ts`、授权/执行/native-client/native-observation 等；系统输入默认（`DEFAULT_BLOCK_SYSTEM_INPUT=false`、`blockSystemInput` 默认 false、`requireSystemInputApproval` 默认 true、`simulateUserInput` 默认 false、`approvalTimeoutMs` 30s）；MCP 协议与 consent；`dsh-cua-animations` 全部逻辑。
- 宿主 alpha.1 → rc.1 差异核对：Cordis `4.2.2-alpha.3` → `4.3.0`（新增 `ctx.std` namespace 访问器与 Fiber `signal`/`task()`；既有 API 兼容，本插件只用简单服务名/已有 API）；`dsh-subagent` fork 改为继承截至最新父事件（排除进行中 step 及其 tool batch，`inbox.clear()`）、`workspace/session-stop` 载荷 `sessionId` → `sessionIds` 并 dispose stopped activations（本插件 `computer_task` 走 `startActivation`，API 未变、不监听该事件）；`dsh-agent` 同步 archive admission/llm types；`dsh-tools` / `dsh-user-questions` / `dsh-user-approval` / `dsh-tool-registry-ptc` / `dsh-system-prompt` 仅类型声明迁移或无运行时 API 变化；`dsh-attachment` 新增可选 `coordinateSpace` 字段；`dsh-ptc-runtime-node` 执行模式收敛（`executionMode`/`scriptPersistence`/`replScoped`/`./configuration` 移除）；`timer` 服务键 `std:timer`、`ctx.agentLoop.create()` 移除（本插件未使用）。升级指南：alpha.2 15 项 + alpha.3 1 项（llm type map declarations）。
- 插件基线/链路核对：
  - `engines.dsh` / `dsh.compatibility.dsh` / peer `@deepseek-ai/dsh-tools` 保持 `>=0.2.2-rc.1 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`（semver 覆盖 `0.4.0-rc.1`）；`devDependencies` 升至 `@deepseek-ai/dsh-tools 0.4.0-rc.1` / `@deepseek-ai/schemastery 3.21.0`；删除旧锁/`node_modules` 重装（20 包；`package-lock.json` 21 packages；node_modules 实测 dsh-tools 0.4.0-rc.1 / schemastery 3.21.0 / Cordis 4.3.0）；`tests/package-manifest.test.mjs` 与 `tests/docs.facts.json` 同步（`dshBaseline`/`dshToolsBaseline` `0.4.0-rc.1`、`schemasteryBaseline` `3.21.0`、`lastVerified` `2026-12-27`）。
  - `lib/tool-defs/meta.js` provider 冲突提示改为 `0.4.0-alpha.1 起（含 0.4.0-rc.1）官方 CU 默认允许请求系统输入、首次会话需审批…`；`tests/policy.test.mjs` I9 同步断言两版本号。
  - 真实宿主探针覆盖：`ctx.tools.register`/`include`、`AgentToolRegistry`、`agent/created`、`session/event`（`agent-preset/selected`）、`Session.toolHistory()`/`tool-addition`、重启/fork、PTC `run_code` 下一步 SDK、Chat 预设过滤、官方 provider 冲突提示与 `ui-cua.enabled:false` hybrid 面、`attachments`、`subagents.startActivation` 真实 `computer_task` 委派。
  - 只读 `dsh --profile web --dump-config`：用户 web profile 已安装 `dsh-win-computer-use@0.10.0-dev.0`（engines 覆盖 rc.1，未被跳过），dump 含 `dsh-win-computer-use` 条目；无关旧插件 `dsh-background-agents@0.10.3`、`dsh-rules-manager@1.7.0`、`dsh-checkpoint-rewind@0.6.45` 仍被 rc.1 跳过；本轮未修改用户 `~/.dsh`。
- 基础测试结果（dsh 0.4.0-rc.1；工作树含上述基线更新，未 commit/push/tag/publish）：
  - `npm test` → exit 0，**42 套 / 1507 项 / 0 失败**（rc.1 devDependencies）。
  - `npm run check` → exit 0（语法 **123/123**、`docs:check` **16**、tasks **907**）；`npm pack --dry-run --json` **129 文件**（无 `evals/`/`tests/`）；`git diff --check` 通过。
  - `node evals/release-live.mjs --out %TEMP%/release-live-rc1.json` → exit 0，**81/81**：runtime **18/18**（5453ms）、features **17/17**（11242ms）、safety **13/13**（6056ms）、notepad **33/33**（47443ms）；duration 76.2s；fixture `closed=true forcedExactPid=false mainHwnd=126032796 popupHwnd=185340498`；Notepad 残留标签 `LIVE-E2E-032218.txt` 按精确 PID 69000 `CloseMainWindow()` 两次关闭，复核 69000/69768/63520 全部退出、无 Notepad 残留（未按进程名杀）。
  - `node verify-runtime.mjs`（默认 MCP）→ exit 0，**18/18**；`CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` → exit 0，**18/18**（真实 cua-driver 0.52.13，只读观察 T3 Code 窗口 pid=29320/window_id=528824）。
  - host 探针 `node evals/probe-expand-host.mjs --mode restart|fork|ptc|rc3|task` → **12/12、10/10、8/8、13/13、6/6**（全部临时隔离 `DSH_HOME`/profile + 本地 mock provider；dsh=0.4.0-rc.1；restart 初始 24 / expand 后 26；fork 标准面 34→36；rc3 Chat 仅 `web_fetch`、默认官方 provider 冲突提示命中新文案、`ui-cua.enabled:false` 后 hybrid 7 个可见工具正常；task 6/6）。
  - 官方 CU 0.4.0-rc.1 协议冒烟：
    - 双臂 `node evals/probe-cu-compare.mjs --cases coordinate_click,scroll,drag --arms official,plugin --rounds 1 --out %TEMP%/cu-compare-rc1-smoke.json` → exit 0；**插件臂 3/3 PASS**（coordinate_click 7763.1ms、scroll 19333.4ms、drag 2620.4ms）；**官方臂 0/3 FAIL**，三例均在 `activate`/系统输入前置阶段返回 `FOREGROUND_DENIED: Windows refused foreground access`（oracle clicks=0/scrollOffset=0/dragDown=false），无副作用；当前前台为 T3 Code 窗口 pid=29320 HWND 528824（与 alpha.1 `show_activate` 环境的同一前台锁问题同类），fixtures `closed=6 forced=0`。
    - 官方臂只读/后台补充冒烟 `--cases capabilities,ax_full,background_text --arms official --rounds 1 --out %TEMP%/cu-compare-rc1-official-bg.json` → **3/3 PASS**（4212.6ms、1905.7ms、1453.8ms；fixtures `closed=3 forced=0`），证明 rc.1 的 official MCP + 新 helper（含内置 app-cast helper 载荷与 DPI 换算变更）在非前台路径可用；前台系统输入用例的 `FOREGROUND_DENIED` 计入环境/桌面前台干扰，不冒充通过，也不作为 rc.1 回归结论。
  - 清理：release-live fixture 精确关闭；cu-compare 两轮 fixtures 9/9 `closed=true forced=0`；无残留 Notepad；未按进程名杀任何进程。
- 未做/边界：未在 rc.1 重跑全量 oracle（41）、perf（72）、官方 CU 完整 L1/L2 对比与真实模型 A/B、外部输入干扰探针 3 轮、Web PTC 探针；`progressiveDisclosure` 默认 true 会改变后续官方 L2 对比的提示词/token 口径（需在 overlay 显式选择 `progressiveDisclosure:false` 同口径或记录默认形态）；未修改用户 `~/.dsh`/web profile；未 commit/push/tag/npm publish/部署。

## 82. 2026-12-27 快速模式阶段 1（F0/F1）：候选预设文档、测量底座与确定性基线

- 范围与结论：按 [FAST-MODE-PLAN](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/FAST-MODE-PLAN.md) 的建议顺序先执行阶段 1（F0 测量底座 + F1 文档/快速候选预设），**未修改任何运行时产品代码、默认值、工具 schema 或配置键（仍 38 键 / 25 工具）**；E4 `max_depth` 下推、F4 `fastMode` 配置键未实施。
- 文档/计划：`FAST-MODE-PLAN.md` 校正 `nativeImage: auto`（`compact` 当前驱动必失败）、`since` 不省 walk（§3 既有实测）、4.7 拍板结论；`docs/CONFIGURATION.md` 新增 §5.6 快速候选预设（实际变化仅 `imageDedup:auto` + `batchMode:on`，`ptcBridge` 可选）与已知陷阱 #31；`docs/FAQ.md` 新增 Q22；`evals/README.md`、`docs/TESTING.md`、`docs/README.md`、`ROADMAP.md` 同步。
- 测量底座（仅 `evals/`）：
  - `evals/probe-plugin-perf.mjs`：每个 run 的 `details.toolCalls` 记录工具名/耗时/结果字符/元素数/图片字节/`imageSkipped`/hash/diff 摘要；`--instrument` 的 driver 汇总新增 `msByTool` 与 `getWindowState`（calls/elementCountSum/screenshotCount）；新增 `observe_repeat_image`、`batch_three` 与 `fast-image`/`fast-brief`/`fast-batch`/`fast-preset` profiles；默认/ablation 的 case 集合不变。
  - `evals/probe-cache-ab.mjs`：新增 `--plugin-config <json-file>` 插件配置覆盖（报告记录 overrides；不写密钥），用于后续真实模型快速预设 A/B。
  - `evals/lib/env-info.ps1` + `evals/probe-display.mjs`：per-monitor DPI awareness（`SetProcessDpiAwarenessContext` 回退 `SetProcessDpiAwareness`）+ `GetDpiForMonitor`，输出每屏 `dpiX/dpiY/scalePercent` 与混合 DPI 判定；只读、不改显示设置。
- 环境：Windows 11 x64、Node v24.22.3、dsh 0.4.0-rc.1、cua-driver 0.52.13、live dirty desktop；未修改用户 `~/.dsh`/web profile；报告仅写 `%TEMP%`。
- `node evals/probe-display.mjs`（exit 0，read-only）：`monitors=2 systemDpi=144x144 virtual=5120x1600@0,0`；`DISPLAY1 primary bounds=2560x1600@0,0 dpi=144x144 scale=150%`、`DISPLAY2 bounds=2560x1440@2560,0 dpi=96x96 scale=100%`；`PASS: mixed DPI/scaling (150%, 100%)`。说明：原 `env-info.ps1` 仅取 `Graphics.FromHwnd(0)` 全局 DPI（修复前输出两屏均 96、100%），无法发现本机混合 DPI；已修正。
- E0 基线（`node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3 --out %TEMP%/cu-plugin-perf-e0-baseline.json`）：
  - **59/72 PASS，13 FAIL**，`cleanupFailures=0`、`clipboardRestoreFailures=0`；报告 `%TEMP%/cu-plugin-perf-e0-baseline.json`。
  - 失败均为运行环境/驱动层，不是产品代码变更：`default background_text r2/r3`（`text_delivery_stalled`）、`default-ptc ptc_typeText r1/r3`（同）、`ablation background_text r1/r2/r3`（同）、`ablation ptc_click r2`（`fixture did not start (kind=wpf): exit=null`）、`ablation ptc_typeText r2/r3`（同 `text_delivery_stalled`）、`ablation ptc_paste r1/r2/r3`（`cua-driver list_apps timeout after 30000ms`）；失败不记 PASS，也不作为 rc.1 回归结论。
  - PASS 观察负载（中位）：`default ax_full` 1257.9ms / 2390 字符 / 51 元素；`ax_repeat` 首次 2390 字符、第二次 summary stub 427 字符；`native_screenshot` 853.5ms / 2421 字符 / 图片 39,034 字节；`element_actions` 2946.5ms；`coordinate_click` 1814.2ms；`ablation ax_full` 714.8ms / `ax_repeat` 第二次仍 2402 字符（`observeDedup:off`）；`ablation native_screenshot` 图片 38,842 字节。
- 快速候选 profile（`node evals/probe-plugin-perf.mjs --profiles fast-image,fast-brief,fast-batch,fast-preset --rounds 3 --out %TEMP%/cu-plugin-perf-e0-fast2.json`）：
  - **41/42 PASS，1 FAIL**，`cleanupFailures=0`、`clipboardRestoreFailures=0`；失败为 `fast-preset native_screenshot r2` 的 `cua-driver list_windows timeout after 30000ms`（环境），不记 PASS；该轮 fast-preset 耗时受 live 桌面负载污染，**不用于 A/B 延迟比较**。早先 1 轮 smoke（14/14 PASS）见 `%TEMP%/cu-plugin-perf-fast-smoke.json`。
  - `fast-image`：`ax_full` 3/3（870.1ms）、`native_screenshot` 3/3（1119.6ms，图片中位 39,044 字节）；`observe_repeat_image` 3/3 PASS——本次 3 次两帧 PNG 均有 32 字节差异（非字节相同），`imageDedup:auto` 正确地未跳过并重新附图片。
  - `fast-preset observe_repeat_image`：3/3 PASS——2 次帧字节相同并跳过（首帧 39,093/38,810 字节，第二帧无图片），1 次帧发生变化（38,882→38,850 字节）并重新附图；合并该 run 共 6 次重复观察：2 次相同帧跳过、4 次变化帧重发，无误跳过。结论：`imageDedup:auto` 只在字节完全相同时命中，WPF fixture 的轻微渲染差异（每次约 32 字节）会降低命中率，需 E2 进一步量化。
  - `fast-brief`：`ax_repeat` 第二次 `observeDedup:brief` stub 261 字符 vs 默认 `summary` 427 字符（−166 字符 / −38.9%，但相对首次 observe 2391 字符/完整 prompt 很小）；3/3 PASS，不能据此宣称端到端 token 收益。
  - `fast-batch batch_three`：3/3 PASS，总中位 2977.1ms（其中 `computer_batch` 调用中位 1852.6ms）；oracle `text=BATCH-PERF, submits=1, clicks=1`，`allow_unverified:true` 下三步经 dispatcher 一次完成，精确一次；这是确定性能力校验，非真实模型 A/B 收益复测（真实模型 batch 历史数据见 §72 / [docs/ENHANCEMENTS-AB.md](ENHANCEMENTS-AB.md)）。
- Instrumented 复核（`node evals/probe-plugin-perf.mjs --profiles fast-batch --rounds 1 --instrument --out %TEMP%/cu-plugin-perf-e0-instrumented.json`）：1/1 PASS，`cleanupFailures=0`；driver calls=9（`start_session` 1、`check_permissions` 1、`list_windows` 1、`get_window_state` 3、`set_value` 1、`click` 2），`totalMs=9647`；`getWindowState { calls:3, elementCountSum:102, screenshotCount:1 }`；证明新 driver 汇总字段可用（全量 instrumented 基线未重跑）。
- 清理：上述探针 fixtures 均按精确 HWND/PID 关闭，`cleanupFailures=0`；未按进程名杀；报告/日志只在 `%TEMP%`；未写入仓库。
- 门禁/边界：`npm run check` exit 0（语法 123/123、`docs:check` 16、tasks 907）；`npm test` exit 0（离线 42 套 / 1507 项 / 0 失败）；`git diff --check` 仅 LF/CRLF 提示；`npm pack --dry-run` 仍 129 文件（`FAST-MODE-PLAN.md` 与 `evals/` 不入包）。**未做**：真实模型 E1–E3 本轮未重跑（沿用 §72 的 2026-12-17 指导式 3 轮数据，不冒充新结果）；E4 `max_depth` 深树实验与运行时下推未做；F4 `fastMode` 配置键未新增；混合 DPI 仅完成只读盘点，跨屏 `observe/click/zoom` 混合 DPI 真机回归未跑；未修改用户 `~/.dsh`/web profile；未 commit/push/tag/npm publish/部署。

## 83. 2026-12-28 快速模式 E1–E3 真实模型 A/B 与 §82 失败项归因

- 环境与边界：Windows 11 x64、Node v24.22.3、dsh 0.4.0-rc.1、cua-driver 0.52.13、live dirty desktop；真实模型路由 `opencode-go` / `deepseek-v4.1-flash`（凭据仅在运行时从本地 ZCode `provider_config.json` 的 `opencode go 6649` 规则读取并注入子进程环境，不打印、不写入报告/仓库）；临时隔离 `DSH_HOME`/profile，每轮新建自建 WPF fixture；报告只写 `%TEMP%`。本轮只运行真实模型实验，**未改运行时产品代码/默认值/工具 schema/配置键**，未 commit/push/tag/npm publish/部署。
- §82 的 13 项失败归因（不记 PASS、不改写 §82）：
  - 构成：**9 项 `text_delivery_stalled`**（`default background_text r2/r3`、`default-ptc ptc_typeText r1/r3`、`ablation background_text r1/r2/r3`、`ablation ptc_typeText r2/r3`）、**1 项 fixture startup**（`ablation ptc_click r2`：`fixture did not start (kind=wpf): exit=null`）、**3 项 `list_apps` 超时**（`ablation ptc_paste r1/r2/r3`：`cua-driver list_apps timeout after 30000ms`）。
  - `text_delivery_stalled` 是驱动 `type_text` 在 2000ms 内未确认目标读取文本单元的回执（回执同时说明“units were inserted and may still appear”）。失败 run 的 oracle 显示文本实际已到达：`ptc_typeText` 的 `text="PTC-OKSEED"`（`containsMarker:true`），`background_text` 为 `BaG-OKSEED` / `BGa-OKSEED`（输入 + `a` 键交错，精确 marker 不连续）；插件如实返回失败/拒绝，没有把失败伪装成功。
  - 定向复跑（`node evals/probe-plugin-perf.mjs --profiles default --cases background_text,ptc_typeText --rounds 3 --out %TEMP%/cu-plugin-perf-text-rerun.json`，cleanupFailures=0）：`default background_text` **3/3 PASS**（`text="BG-OKaSEED"`、`typeOk=true/keyOk=true`）；`default-ptc ptc_typeText` **0/3 FAIL**（三次 oracle 均为 `text="PTC-OKSEED"`、`containsMarker=true`，但驱动均返回 `text_delivery_stalled`）。说明 `ptc_typeText` 在本机 WPF fixture 上当前稳定触发驱动 2s 文本回读/确认超时（文本实际落地）；`background_text` 为负载敏感波动（历史 §64 也有一次同类 `text_delivery_stalled` 71/72，随后定向复跑通过）。两者属于驱动/fixture/live desktop 时序问题，不是本轮运行时回归；`ptc_typeText` 的稳定复现另留作上游/夹具后续排查（本轮不改产品代码）。
  - `ptc_paste` 超时发生在 `getState` 的 `list_apps` 阶段（30s 驱动上限，MCP/CLI 均可能受桌面负载影响）；`fixture did not start` 是等待夹具 state.json 超时（无残留窗口）；两者均无插件逻辑异常，报告 `cleanupFailures=0`。
- E1（快速预设 vs 默认，`node evals/probe-cache-ab.mjs --provider opencode-go --models deepseek-v4.1-flash --tasks light,heavy --surfaces dispatcher --rounds 3`）：
  - 默认：`light` 3/3 PASS，steps 中位 7、calls 6、wall 30.31s、input 3546、cacheRead 61056、output 552、billable 4080；`heavy` 3/3 PASS，steps 22、calls 21、wall 125.41s、input 27803、cacheRead 421248、output 3263、billable 31327。
  - 快速预设（`--plugin-config` `{imageDedup:"auto", batchMode:"on"}`）：`light` 3/3 PASS，steps 6、calls 5、wall 31.30s、input 3020、cacheRead 50688、output 543、billable 3557；`heavy` 3/3 PASS，steps 18、calls 17、wall 116.52s、input 17754、cacheRead 257024、output 3136、billable 20890。
  - **关键约束**：两臂所有 run 的 `computer_batch` 调用数均为 **0**（模型在无提示时未选择隐藏批处理工具）；所有观察均为 AX（无 imageDedup 触发/无 dedup stub）；heavy wall 波动大（默认 69.77–154.73s，快速预设 79.26–136.47s）。因此 steps/token 差异不能归因于快速预设机制，E1 结论是“无指导时快速预设未自动生效/未证明收益”，不宣称提速；n=3 单机方向性数据。
- E2（观察压缩）：
  - `tree` 指导式 A/B（`node evals/probe-enhancements-ab.mjs --modes tree,batch --rounds 3 --out %TEMP%/enh-ab-e2-e3-2026-12-27.json`）：`full` 3/3 PASS vs `bounded`（`detail:"compact", max_nodes:32`）3/3 PASS；首次 observe 字符 **3697 → 1050（-71.6%）**、未缓存 input **2961 → 1491（-49.6%）**、billable **3062 → 1598（-47.8%）**、promptTotal **17297 → 15827（-8.5%）**、maxPrompt **9716 → 8245（-15.1%）**、cacheRead 均 14336；wall 21.69s → 20.21s（-6.8%，噪声）。观察压缩的字符/计费 token 收益明确，但总 prompt 降幅被固定前缀/缓存稀释；目标在 32 节点内因此准确率不变（超出上限仍可能截断目标）。
  - `observeDedup:brief`（`node evals/probe-cache-ab.mjs --provider opencode-go --models deepseek-v4.1-flash --tasks light --surfaces dispatcher --rounds 3 --plugin-config <observeDedup:brief>`）：3/3 PASS，steps 7、calls 6、wall 31.31s、input 3103、cacheRead 60800、output 401、billable 3616；与默认 light 对比无 dedup stub（两臂 9 次 observe 均无“状态未变”命中），因为任务中每次观察前快照已被动作消费；因此本任务未测到 `observeDedup:brief` 效果（差异为方差），`imageDedup:auto` 在 AX-only 任务也未被触发。E0 确定性数据补充：`imageDedup` 只在字节相同帧命中（6 次重复观察 2 次跳过、4 次帧变化重发）。
- E3（批处理；真实模型 PTC 未重测）：
  - `batch` 指导式 A/B（同一次 `enh-ab-e2-e3-2026-12-27.json`）：`sequential` **2/3 PASS**（r2 FAIL：`text=BATCH-7K2, submits=2, clicks=1, status=CLICKED:BATCH-7K2`，模型重复提交；r1/r3 PASS）vs `batch` **3/3 PASS**（`submits=1, clicks=1, text=BATCH-7K2`）；steps 中位 **11 → 3（-72.7%）**、calls **10 → 2（-80%）**、wall **75.98s → 25.97s（-65.8%）**、promptTotal **114549 → 24219（-78.9%）**、billable **10064 → 2082（-79.3%）**、output **2139 → 263**；batch 臂 `batchCallRuns=3`。sequential r2 的重复提交是模型行为失败（oracle 严格捕获），batch 臂三步一次调用精确一次；n=3 单 fixture 方向性结果。
  - 真实模型 PTC `run_code` 臂本轮未跑（现有真实模型探针无对应实验臂；PTC 确定性 perf 见 §82，且 `ptc_typeText` 受上述驱动时序影响）；不作为已通过项。
- 清理/边界：`cache-ab-e1-default.json` / `cache-ab-e1-fast-preset.json` / `cache-ab-e2-fast-brief.json` 的 `cleanupFailures=0`、hostCleanup `cleaned=true`；`enh-ab-e2-e3-2026-12-27.json` 的 `cleanupFailures=0`、`dshHostCleanup` 两臂 true；各 run `cleanup=true`；`list_windows` 无 `CUA-*/AB-*` 测试窗口残留；报告/日志只写 `%TEMP%`，未入库；未按进程名杀。**未做/限制**：n=3、单机 live desktop、单一 `opencode-go/deepseek-v4.1-flash` 回退路由（非官方 DeepSeek `deepseek-flash` addition-only 主路由，不代表官方缓存结论）；E4 `max_depth` 深树实验/运行时下推、F4 `fastMode` 键、混合 DPI 点击回归未做；未修改用户 `~/.dsh`/web profile；未 commit/push/tag/npm publish/部署。

## 84. 2026-12-28 引导筛选（guide-batch / guide-observe，n=1 初筛）

- 范围：只新增/修改 `evals/` 评测代码（`probe-enhancements-ab.mjs` 新 `guide-batch`/`guide-observe` 模式；`evals/lib/host-probe.mjs` 增 `pluginDir` 选项），**未改产品运行时/默认/工具 schema/配置键**；用 `%TEMP%` 插件变体副本只修改模型可见文本，实验结束清理；报告 `%TEMP%/enh-ab-guide-screen-2026-12-28.json`。
- 方法：中性任务提示在每对臂完全相同，只改变插件可见面；`guide-batch` 两臂均 `batchMode:on`（基线与 `catalog-hint` 臂），`guide-observe` 两臂均默认配置（基线与 `observe-desc-hint` 臂）；`catalog-hint` 在 catalog 返回末尾追加 batch 提示（结果长度 1920→1998 字符，证实提示已进入模型；无产品代码改动），`observe-desc-hint` 在 `screen_observe` 描述追加 `detail:"compact"`+`max_nodes` 提示；`pluginDir` 临时副本经 junction 指向仓库依赖。模型 `opencode-go/deepseek-v4.1-flash`、dsh 0.4.0-rc.1、live desktop、`--rounds 1`。
- 初筛结果（n=1，仅筛选，不作统计结论）：
  - `guide-batch`：
    - `baseline`：**0/1 FAIL**（`submits=2, clicks=1, status=CLICKED:BATCH-7K2`，模型重复提交；calls 13、steps 14、wall 131.6s、observe 6297 字符、input 13315、cacheRead 150656、output 5571、promptTotal 163971、billable 18886；catalog 1 次、`computer_batch` 0 次）；
    - `catalog-hint`：**1/1 PASS**（steps 11、calls 10、wall 63.44s、observe 3199 字符、input 5744、cacheRead 100864、output 1329、promptTotal 106608、billable 7073；catalog 1 次、`computer_batch` **0 次**）。两臂均未采纳 batch；通过/耗时差异为单轮方差，不能归因于提示。
  - `guide-observe`：
    - `baseline`：1/1 PASS（steps 2、calls 1、wall 23.68s、observe 3701 字符、input 2966、cacheRead 14208、billable 3041；`detail/max_nodes/depth` 均 0、catalog 0）；
    - `observe-desc-hint`：1/1 PASS（steps 2、calls 1、wall 17.27s、observe 3718 字符、input 5629、cacheRead 11648、billable 5727；`detail/max_nodes/depth` 均 0、catalog 0）。描述提示未改变参数选择。
- 清理/边界：两队 `cleanupFailures=0`、`dshHostCleanup` 全 `true`、各 run `cleanup=true`；临时变体已删除；无残留测试窗口；不记产品回归。单轮、单模型、单 fixture，**不能**据此断言所有引导无效；结论仅是：当前这一行 catalog 提示与一行 `screen_observe` 描述提示在本次筛选未触发采纳；下一步候选是 B2（catalog 暴露 `computer_batch` 的语义/用法摘要，当前 catalog 仅给签名）与 O2（大树的 `screen_observe` 结果动态提示），并扩大到 n≥3 复测；未改产品代码、未 commit/push/tag/publish。

## 85. 2026-12-28 引导筛选扩展（B2 catalog 用法摘要 / O2 观察结果动态提示，n=3）

- 范围：继续 §84 的 eval-only 引导评估；修改 `evals/probe-enhancements-ab.mjs`（`guide-batch` 增加 `catalog-usage` 臂；`guide-observe` 增加 `observe-result-hint` 臂；仍用 `%TEMP%` 临时插件变体副本，只改模型可见文本），`evals/lib/host-probe.mjs` 的 `pluginDir` 已在前节加入；**未改产品运行时/默认/schema/配置键**。
  - `catalog-usage`（B2）在 catalog 返回末尾追加 batch 适用条件 + `computer_do({action:"call",tool:"computer_batch",args:{snapshot_id,steps:[...],allow_unverified?:true}})` 的用法/风险摘要（含默认 fail-fast、仅确认可接受未验证动作时才传 `allow_unverified`）；
  - `observe-result-hint`（O2）在 `lib/observe.js` 的完整 `screen_observe` 结果末尾，当 `elements.length > 60` 时追加 `detail:"compact"`+`max_nodes` 动态提示（临时副本 patch）；
  - 所有臂任务提示保持中性且两两一致；模型 `opencode-go/deepseek-v4.1-flash`、dsh 0.4.0-rc.1、live desktop、`--rounds 3`。
- `guide-batch` n=3（报告 `%TEMP%/enh-ab-guide-batch-n3-2026-12-28.json`；cleanupFailures=0，dshHostCleanup 全 true；`catalog-hint` r1 首次尝试 headless timeout 240s 记 ENVTRY 后重试通过）：
  - `baseline`：**3/3 PASS**，中位 steps 8 / calls 7 / wall 57.54s / observe 3190 字符 / input 4454 / cacheRead 69120 / output 964 / promptTotal 73574 / billable 5418；`catalogCallRuns=0`、`batchCallRuns=0`。
  - `catalog-hint`（B1）：**3/3 PASS**，steps 8 / calls 7 / wall 56.01s / observe 2436 字符 / input 4680 / cacheRead 70016 / output 866 / promptTotal 74696 / billable 5546；仅 1/3 run 调 catalog（结果 1998 字符，见 §84 证实提示进入）；`batchCallRuns=0`。
  - `catalog-usage`（B2）：**0/3 PASS**（3 次均 `submits=2` 重复提交失败：r1/r3 `clicks=1,status=CLICKED`，r2 `clicks=2,status=SUBMITTED`；均为模型重复点击，非插件 batch 失败），steps 15 / calls 14 / wall 101.16s / observe 6787 字符 / input 13223 / cacheRead 172672 / output 5018 / promptTotal 186931 / billable 19277；`catalogCallRuns=3`（结果 773/2289/1356 字符，调用 query 不同但均含提示）、`batchCallRuns=0`（3 次均未调用 `computer_batch`）。
  - 汇总：3 臂 9 次 run 中 `computer_batch` 调用 **0 次**；即使 catalog 提示及完整用法摘要进入上下文，模型仍未选择隐藏批处理工具；不能把 B2 的失败归因于 batch 能力，反而显示当前模型/任务下仅靠 catalog 文案不足以触发采纳。
- `guide-observe` n=3（报告 `%TEMP%/enh-ab-guide-observe-n3-2026-12-28.json`；cleanupFailures=0，dshHostCleanup 全 true）：
  - `baseline`：**3/3 PASS**，steps 2 / calls 1 / wall 17.41s / observe 3701 字符 / input 3025 / cacheRead 14208 / output 135 / promptTotal 17233 / billable 3160；`usedDetailAny=0`、`usedDepth=0`；`usedMaxNodes=1/3` 仅来自 r1 的一次 AX 为空降级 native 后的恢复重试（`force:true,max_nodes:500`），非有界观察采纳。
  - `observe-desc-hint`（O1）：**3/3 PASS**，steps 2 / calls 1 / wall 24.91s / observe 3719 字符 / input 2951 / cacheRead 14464 / output 296 / promptTotal 17415 / billable 3247；`usedDetailAny=0`、`usedMaxNodes=0`、`usedDepth=0`（r3 多一次 native observe 但无 compact）。
  - `observe-result-hint`（O2）：**3/3 PASS**，steps 3 / calls 2 / wall 21.57s / observe 3820 字符（正常 r1/r3 为 3820 vs 基线约 3700，证实约 120 字符动态提示已进入结果）/ input 3280 / cacheRead 21760 / output 409 / promptTotal 25040 / billable 3689；`usedDetailAny=0`、`usedDepth=0`；`usedMaxNodes=1/3` 仅来自 r2 的一次 `screen_observe returned invalid output: value is not lossless JSON` 后恢复（native observe + `force:true,max_nodes:300`），不是对正常大结果的主动 bounded 选择。
  - 说明：baseline r1 与 result-hint r2 出现夹具刚启动时 AX 暂时为空/降级 native 的时序波动（另 result-hint r2 首次工具输出出现一次 lossless JSON 校验错误），属 live fixture 启动时序/宿主协议噪音，不改变 pass 结果；后续如扩大样本应先给 fixture 加稳定等待。
  - 汇总：3 臂 9 次 run 正常路径均未选择 `detail=compact` / `max_nodes` / `depth`；动态结果提示进入结果后也未触发第二次有界观察。
- 边界与结论：n=3、单模型/单路由、单 fixture；B2/O2 均为单行~数百字符静态/动态提示，未加静态工具描述冗长改写、未改工具可见性/默认行为，也未做负向边界任务（目标在 max_nodes 外、需中途观察）与多模型复测；本轮只能说“当前单行提示未让该模型稳定选择 batch/有界观察”，不能断言所有引导方式无效。下一步在“引导”路径上应测试：**工具可见性变化（直接暴露 `computer_batch`）**、**默认行为/fastMode 自动有界观察**、或**更强多步提示/其他模型**，且继续 eval-only 隔离与 n≥3；未改产品代码、未 commit/push/tag/npm publish/部署。

## 86. 2026-12-28 引导后续：batch 可见性臂与自动有界观察（eval-only，n=3）

- 范围：继续 §84/§85 的 eval-only 引导评估；修改 `evals/probe-enhancements-ab.mjs`：新增 `--guide-arms` 过滤；`guide-batch` 增加 `batch-visible` 臂（临时副本 patch `lib/dispatcher.js` 的 `STABLE_TOOLS` 加入 `computer_batch`，使其在 dispatcher 直接可见，不再经 catalog 路由）；`guide-observe` 增加 `auto-bounded` 臂（临时副本 patch `lib/observe.js`：无参数时默认 `detail="compact"`、`max_nodes=32`，模拟 fastMode 默认有界观察）。**未改产品运行时/默认/schema/配置键**；变体副本在 `finally` 清理。
- `guide-batch` 可见性 n=3（`--guide-arms baseline,batch-visible --rounds 3`，报告 `%TEMP%/enh-ab-guide-batch-visible-n3-2026-12-28.json`；模型 `opencode-go/deepseek-v4.1-flash`、dsh 0.4.0-rc.1；cleanupFailures=0、dshHostCleanup 全 true）：
  - `baseline`：**2/3 PASS**（r2 FAIL：模型重复提交 `submits=2, clicks=1, status=CLICKED:BATCH-7K2`）；中位 steps 12 / calls 11 / wall 68.06s / observe 4249 字符 / input 8827 / cacheRead 117120 / output 2699 / promptTotal 125947 / billable 11526；`catalogCallRuns=2`、`batchCallRuns=0`。
  - `batch-visible`：**2/3 PASS**（r2 FAIL：同样模型重复提交 `submits=2, clicks=1`）；steps 10 / calls 9 / wall 80.55s / observe 4636 字符 / input 9395 / cacheRead 98176 / output 1392 / promptTotal 104693 / billable 12429；`catalogCallRuns=0`（`computer_batch` 不再在隐藏 catalog 中）、`batchCallRuns=0`（未出现直接 `computer_batch` 调用）；r2 首次尝试 headless timeout 240s 记 ENVTRY 后重试失败。
  - 结论：即使把 `computer_batch` 直接放入可见工具面，本模型在该中性 3 步任务上 3 次 run 仍未调用它（0 次），继续选择逐步调用并出现重复提交；可见性单点不足以触发 batch 采纳。
- `guide-observe` 自动有界 n=3（`--guide-arms baseline,auto-bounded --rounds 3`，报告 `%TEMP%/enh-ab-guide-observe-autobounded-n3-2026-12-28.json`；cleanupFailures=0、dshHostCleanup 全 true）：
  - `baseline`：**3/3 PASS**，中位 steps 5 / calls 4 / wall 85.97s / observe 4375 字符 / input 6271 / cacheRead 38656 / output 693 / promptTotal 44927 / billable 6964；r1/r2 受夹具启动 AX 暂空/降级 native 影响（额外 force/native 观察），r3 正常为 2 steps、3701 字符、input 3053、cacheRead 14208、billable 3233、wall 35.11s；r2 首次尝试 headless timeout 240s 记 ENVTRY 后重试通过。
  - `auto-bounded`（默认 `detail=compact,max_nodes=32`）：**3/3 PASS**，中位 steps 2 / calls 1 / wall 47.57s / observe 1068 字符 / input 1646 / cacheRead 14208 / output 259 / promptTotal 15854 / billable 1903；三次均正常单次 observe（r1/r2/r3 chars 1053/1069/1068），无额外 force/native。相对 baseline 中位：observe 字符 **-75.6%**、input **-73.8%**、cacheRead **-63.2%**、output **-62.6%**、promptTotal **-64.7%**、billable **-72.7%**；即使与无噪声 baseline r3 单轮比（3701→1068 字符、input 3053→1644、billable 3233→1903），压缩收益仍明显。
  - 限制：目标位置 0/7/15 均在 `max_nodes=32` 内，正向任务准确率 3/3 vs 3/3；**尚未测负向边界**（目标在 32 外会被截断、需要读取 value/坐标而 compact 不提供时可能失败/需重观察）；这是 eval-only 默认行为模拟，不是已实现的 fastMode。
- 清理/边界：两报告 `cleanupFailures=0`、host cleanup 全 true、各 run `cleanup=true`；临时变体已删除；`list_windows` 无残留测试窗口；报告/日志只在 `%TEMP%`；未改产品代码、未 commit/push/tag/npm publish/部署。结论：当前模型下“引导模型主动选择”在 catalog/描述/结果提示/可见性四条路径均未成功（batch 0 次、bounded 正常路径 0 次）；默认自动有界观察在正向有界任务上收益明确，但必须补负向/边界与恢复测试后才能评估 fastMode/默认变更。

## 87. 2026-12-28 自动有界观察负向/边界评估（guide-value 与边界 tree，n=3）

- 范围：继续 eval-only 评估；`evals/probe-enhancements-ab.mjs` 新增 `--guide-targets`、`guide-value` 模式、`compact-only`/`maxnodes-only`/`adaptive`（>60 元素且未显式传 detail/max_nodes 时 compact+32）变体；**未改产品运行时/默认/schema/配置键**；模型 `opencode-go/deepseek-v4.1-flash`、dsh 0.4.0-rc.1、live desktop、`--rounds 3`；临时变体已清理。
- `guide-value`（小窗口读值负向；`batch` fixture 初始 Input=`SEED`，中性提示要求回复 `VALUE:<文本>`；报告 `%TEMP%/enh-ab-guide-value-n3-2026-12-28.json`；cleanupFailures=0、dshHostCleanup 全 true）：
  - `baseline`：**3/3 PASS**，中位 steps 3 / calls 2 / wall 39.59s / observe 1605 字符 / input 2248 / cacheRead 22144 / output 211 / promptTotal 24392 / billable 2459（r1 异常耗时 212s/8 steps，模型额外 zoom/key/clipboard，但 oracle 通过）。
  - `auto-bounded`：**3/3 PASS**，steps 5 / calls 4 / wall 68.33s / observe 1451 字符 / input 3872 / cacheRead 40576 / output 833 / promptTotal 44448 / billable 4705；因 compact 省略 `值=`，r1/r2 额外 native/zoom 等观察（r1 9 steps、r2 5 steps；r3 3 steps 与 baseline 一致），无失败但小窗口成本/步骤上升。
  - `adaptive`（小树 <60 不触发，保持 default）：**3/3 PASS**，steps 3 / calls 2 / wall 35.78s / observe 1605 字符 / input 2249 / cacheRead 22144 / output 271 / promptTotal 24393 / billable 2458，与 baseline 一致；说明阈值保护小窗口有效。
- 边界/超界 tree（`--guide-targets 31,70,95 --rounds 3`，目标依次位于 31/70/95；报告 `%TEMP%/enh-ab-guide-bounds-n3-2026-12-28.json`；cleanupFailures=0、dshHostCleanup 全 true）：
  - `baseline`：**3/3 PASS**；中位 steps 2 / calls 1 / wall 26.78s / observe 3701 字符 / input 2965 / cacheRead 14208 / output 75 / promptTotal 17174 / billable 3041；target70 r2 模型自行多次 compact/max_nodes80 观察（4 steps/3 calls）。
  - `auto-bounded`：**3/3 PASS**；中位 steps 2 / calls 1 / wall 27.25s / observe 1537 字符 / input 2221 / cacheRead 14208 / output 219 / promptTotal 16615 / billable 2626。
    - target31 r1：默认自动 compact+32（1067 字符，1 call，billable 1566）直接命中；
    - target70 r2：模型显式传 `detail:"compact", max_nodes:300`（2517 字符，1 call，billable 2626）避免截断；
    - target95 r3：默认自动有界（1052 字符）未含目标，模型追加 `query:"TARGET-7K2"`（485 字符，2 calls，billable 2927）找回 `[95] TARGET-7K2`；**边界外可恢复**。
  - `compact-only`（只 compact、不截断）：**3/3 PASS**；中位 steps 3 / calls 2 / wall 23.67s / observe 2517 字符 / input 3030 / cacheRead 22400 / output 236 / promptTotal 25430 / billable 3266；target95 r3 出现 11 steps/10 calls/243.7s/billable 9086 的模型游走（vision/native/query/summary 等），整体不优于 baseline/auto-bounded。
  - `adaptive`（>60 元素时 compact+32，旧补丁在显式 detail 时不保持 max_nodes）：**3/3 PASS**；中位 steps 4 / calls 3 / wall 34.63s / observe 2104 字符 / input 3600 / cacheRead 30848 / output 419 / promptTotal 34448 / billable 4376；target70/95 出现 query/outline/force 额外调用，弱于 auto-bounded；说明“仅两者都未显式传才触发、显式 detail 时取消 cap”的旧自适应语义需要改进（建议 cap 独立于 detail 显式覆盖，仅小窗口阈值保护）。
- 结论与边界：所有负向/边界任务 oracle **无一失败**（auto-bounded 3/3 + value 3/3），目标在 32 外时模型能通过显式 `max_nodes` 或 `query` 恢复；但成本随恢复路径上升（边界 tree 中位 billable 2626 vs baseline 3041 仍降 13.6%，但 value 小窗口 auto-bounded 4705 vs baseline 2459 上升，因 compact 省略值导致额外观察）。因此“无条件 compact+32”不适合直接默认；**自适应阈值 + compact/上限可独立覆盖 + 明确恢复提示** 是更合理的 opt-in 候选设计，仍需再验证（尤其是 value 任务与 target70/95 恢复路径）后才能决定是否实现 `fastMode`/新配置键；未改产品代码、未 commit/push/tag/npm publish/部署。

## 88. 2026-12-28 adaptive-v2 语义评估（小窗口读值 + 边界 tree，n=3）

- 范围：`evals/probe-enhancements-ab.mjs` 新增 eval-only `adaptive-v2` 变体：仅当 `mode` 为 ax/缺省、可交互元素 >60、且非 `force/query/annotate/ocr/depth` 时，默认 `detail="compact"` 与 `max_nodes=32`；`detail` 与 `max_nodes` 独立覆盖（显式 `detail` 只覆盖行格式，显式 `max_nodes` 只覆盖上限；`force:true` 完全恢复）。**未改产品运行时/默认/schema/配置键**；模型 `opencode-go/deepseek-v4.1-flash`、dsh 0.4.0-rc.1、live desktop；变体已清理。
- `guide-value` n=3（小窗口 batch fixture 初始 Input=`SEED`；报告 `%TEMP%/enh-ab-guide-value-v2-n3-2026-12-28.json`；cleanupFailures=0、dshHostCleanup 全 true）：
  - `baseline`：**3/3 PASS**，中位 steps 3 / calls 2 / observe 1328 字符 / input 3256 / cacheRead 14336 / output 272 / billable 3490。
  - `auto-bounded`（无条件 compact+32）：**2/3 PASS + 1 FAIL**（r3 `final=""`，oracle `got=null`，`stateText="SEED"`；compact 省略 `值=` 后模型未回复，r2 也 10 steps/9 calls 才找到值）；中位 steps 4 / calls 3 / observe 1441 字符 / input 4709 / cacheRead 30208 / billable 5169；再次确认小窗口无条件 compact 有风险。
  - `adaptive-v2`：**3/3 PASS**，steps 3 / calls 2 / observe 1617 字符 / input 3656 / cacheRead 21248 / output 345 / billable 4001；batch fixture 元素数 <60 未触发自动有界，正常路径无 compact/max_nodes/depth 使用；与 baseline 的差异为单轮模型/观察选择方差（两臂均为默认观察路径）。
- 边界 tree n=3（`--guide-targets 31,70,95`，目标依次 31/70/95；报告 `%TEMP%/enh-ab-guide-bounds-v2-n3-2026-12-28.json`；cleanupFailures=0、dshHostCleanup 全 true）：
  - `baseline`：**3/3 PASS**，中位 steps 2 / calls 1 / observe 3701 字符 / input 3054 / cacheRead 14336 / output 59 / promptTotal 17391 / billable 3113。
  - `auto-bounded`：**3/3 PASS**，中位 steps 3 / calls 2 / observe 1535 字符 / input 2471 / cacheRead 22016 / output 354 / promptTotal 24701 / billable 2846。
  - `adaptive-v2`：**3/3 PASS**，中位 steps 3 / calls 2 / observe 1545 字符 / input 2008 / cacheRead 22528 / output 354 / promptTotal 24792 / billable 2362；相对 baseline：observe 字符 **-58.3%**、input **-34.2%**、billable **-24.1%**。
    - target31 r1：默认自动 compact+32，1052 字符、1 call、billable 1857 直接命中；
    - target70 r2：模型显式 `detail:"summary"` 仍被独立上限限制（32 元素），随后 `query:"TARGET-7K2"` 找回 `[70]`（2 calls、billable 2975）；
    - target95 r3：默认自动有界后 `query:"TARGET-7K2"` 找回 `[95]`（2 calls、billable 2362）。
- 结论与边界：adaptive-v2 在负向读值任务 3/3（小窗口不触发，避免无条件 compact 的值丢失/失败），边界目标 31/70/95 均 3/3 并可经显式 `max_nodes`/`query` 恢复；`detail`/`max_nodes` 独立覆盖语义按预期工作。仍为 n=3、单模型/单 fixture，未测更复杂真实应用/其他模型/更多阈值（60 是否合适）、未加恢复提示文案；建议可进入“是否新增 opt-in 配置键（如 `fastMode: 'off' | 'balanced'` 或更窄键）及阈值/命名拍板”的阶段；未改产品代码、未 commit/push/tag/npm publish/部署。

## 89. 2026-12-28 实现 `fastMode: balanced`（opt-in 默认有界观察）与验证

- 产品改动（用户批准按建议推进后实施）：
  - `lib/config.js`：新增顶层 `fastMode: z.union(['off','balanced']).default('off')`（配置键 **38→39**），`normalizeConfig` 归一为 `off/balanced`；默认仍 `off`，原行为不变。
  - `lib/observe.js`：`detail` 改为可变；在可交互元素过滤处实现 adaptive-v2 语义：仅 `cfg.fastMode === 'balanced'` 且 `!args.force && !queryOnly && args.annotate !== true && args.ocr !== true && args.depth === undefined && (wantMode === undefined || wantMode === 'ax') && elementsAll.length > 60` 时，未显式 `detail` 默认 `compact`、未显式 `max_nodes` 默认 `32`；`detail`/`max_nodes` 独立覆盖，`force:true` 恢复完整；`filteredMeta` 条件纳入 `maxNodes !== null`，显式 `detail:"default"` 仍受独立上限时也输出 `totalElementCount/shownElementCount/truncated/observeDetail`。PTC `getState` 带 `force:true` 故不受影响。
  - `tests/contracts.test.mjs`：新增 B7–B11（5 项）覆盖小树保持默认、大树 compact+32、显式 detail 仍受独立上限、显式 max_nodes 覆盖、force 恢复完整。
  - `tests/docs.facts.json`：`configKeys 39`、`offlineChecks 1512`、`lastVerified 2026-12-28`；同步 `docs/CONFIGURATION.md`（§2.1 键表 + §5.6 + 已知陷阱 #31）、`docs/TOOLS.md`、`docs/FAQ.md`、`docs/README.md`、`README.md`、`docs/ARCHITECTURE.md`、`docs/AUTONOMY.md`、`docs/COMPATIBILITY.md`、`docs/DYNAMIC-SURFACE.md`、`docs/TESTING.md`、`VERIFICATION.md`、`docs/store-evidence.md`、`evals/README.md` 与 `FAST-MODE-PLAN.md`/`ROADMAP.md`。
  - `evals/probe-enhancements-ab.mjs`：新增 `fast-mode` 真实配置臂（`pluginConfig: {...obsCfg, fastMode:'balanced'}`）并更新 eval 变体 patch 锚点以适配新 `let detail`（仅评测脚本）。
- 离线/门禁验证（2026-12-28 工作树；未 commit/push/tag/npm publish）：
  - `npm test` → exit 0，**42 套 / 1512 项 / 0 失败**（新增 contracts B7–B11 5 项；config.plumbing 41 项含 39 键三向比对）。
  - `npm run check` → exit 0（语法 **123/123**、`docs:check` 16、tasks 907；Config 键 39、关键事实值 16 项、链接/标题/绝对路径均通过）。
  - `npm pack --dry-run --json` → **129 文件**（无 `evals/`、`FAST-MODE-PLAN.md`）；`git diff --check` 通过。
- 真实模型产品配置复核（`node evals/probe-enhancements-ab.mjs --provider opencode-go --models deepseek-v4.1-flash --modes guide-observe --rounds 3 --guide-targets 0,7,15 --guide-arms baseline,fast-mode --timeout-min 4 --out %TEMP%/enh-ab-fast-mode-config-n3-2026-12-28.json`）：
  - `baseline`：**3/3 PASS**，中位 steps 2 / calls 1 / wall 16.54s / observe 3700 字符 / input 3161 / cacheRead 14336 / output 184 / promptTotal 17497 / billable 3345；`usedDetailAny=0`、`usedMaxNodes=0`。
  - `fast-mode`（实际 `fastMode:'balanced'` 产品配置，非临时变体）：**3/3 PASS**，steps 2 / calls 1 / wall 16.21s / observe **1051 字符（-71.6%）** / input **1628（-48.5%）** / cacheRead 14336 / output 139 / promptTotal **15964** / billable **1767（-47.2%）**；三次 run 均自动产出 compact+32（1051/1051/1066 字符，无显式 detail/max_nodes 参数），`cleanup=true`，无残留窗口。
  - 边界/负向语义仍以 §88 eval 结果引用（baseline/auto-bounded/adaptive-v2 在 tree 31/70/95 与 guide-value 上的 3/3/2/3 结果）；本轮复跑只验证产品配置正向路径，未在 product config 上重跑边界/负向与多模型。模型/路由为 `opencode-go/deepseek-v4.1-flash` 回退路由、n=3 单机方向性；未修改用户 `~/.dsh`/web profile；未 commit/push/tag/npm publish/部署。

## 90. 2026-12-28 最新 cua-driver 0.87.0 隔离 canary 考察（不覆盖已安装 0.52.13）

- 版本核对：本机 `cua-driver 0.52.13`（stable，daemon PID 43988）；`cua-driver check-update --json` 报 `latest_version: 0.87.0`、`update_available: true`（发布 `2026-12-27T07:34:36Z`，release notes 6 features / 79 fixes；GitHub 标 `prerelease:true` 仅因 monorepo Latest 指针策略，release 说明普通 SemVer 即稳定发布）。**未安装/未覆盖系统驱动**。
- 隔离 canary：下载 `cua-driver-rs-0.87.0-windows-x86_64.zip` 到 `%TEMP%` 独立目录，SHA-256 `bb8848127a1712ce7dba7a259a274a4aa01d6d0bcec3b62d6ab1cd298b29194d` 与 `checksums.txt` 一致；解压后启动独立 daemon `serve --socket \\.\pipe\cua-driver-087-canary-test`（PID 39080），只在独立 pipe 上探测；结束时 `stop --expected-pid 39080` 确认停止、删除 `%TEMP%` 目录；原 installed daemon PID 43988 保持运行。
- 兼容性关键发现（相对插件当前 0.52.13 假设）：
  - **工具面不兼容**：0.87 `list-tools` 为 38 个工具；插件当前使用的 `move_cursor`、`zoom`、`verify_state`、`double_click`、`right_click`、`hotkey` 均不存在（`run_script` 也已移除；`run_steps` 存在但要求预读 token、整批校验）。替代能力：`click` 新增 `button/count/modifier/action(select|expand|collapse)/scope/target/capture_id/coordinate_space/ui_tree_revision`；`press_key` 支持 `modifiers`；`hover`/`set_agent_cursor` 取代光标相关工具；`get_agent_cursor_state/get_session/health_report/get_guide/parse_visual_regions` 为新接口。
  - **`get_window_state` schema/响应变化**：新增 `screenshot_format`(png/jpeg)/`screenshot_quality`/`coordinate_space`/`ui_tree_revision`/`capture_coverage` 等；`max_depth` 说明为“UIA depth excluding anonymous Group/Pane/Custom wrappers，raw depth 上限 25”，与 0.52.13 的原始 depth 语义不同。自建 WPF fixture（51 元素，`tree_format:"elements", include_screenshot:false`）实测响应顶层键：`app_name, coordinate_frame, element_count, elements, elements_complete, observations, pid, returned_element_count, snapshot_id, timeout_ms, total_element_count, tree_format, truncated, ui_tree_revision, window_bounds, window_id, window_title`；**没有 `window` 对象、元素没有 `screenshot_frame`**；元素键为 `actions, depth, element_index, element_token, enabled, frame, label, role, value`（token 仍 `s00000001:0` 形态）；`frame` 返回桌面坐标样本 `x=260,y=168`、depth=1。插件 `normalizeWindowState` 可从顶层合成 `window`，但 `screenshotFrame`/frameSpace 能力与 depth 语义需要重新验证。
  - **`get_desktop_state`**：`metadata_only:"display"` 返回 `{width:2560,height:1600,scale_factor:1.5}`；JPEG 缩略请求（`max_image_dimension:320, screenshot_format:"jpeg"`）仍用字段名 `screenshot_png_b64`（值应按 `screenshot_mime_type:"image/jpeg"` 解释），返回 `screenshot_width/height:320x200`、`screenshot_original_width/height:2560x1600`、`scale_factor:1.5`、`agent_overlay_capture`、`display`、`platform`；插件需确认归一化/附件 MIME/尺寸处理。
  - **`check_permissions`/`list_windows`**：核心字段兼容（`elevated/integrity_level/post_message/uia`、`windows[0].{window_id,pid,title,app_name,bounds,is_on_screen,...}`）；`check_permissions` 新增 `source` 归因对象，`list_windows` 新增 `_legacy_windows`/`current_space_id`。
  - **插件冒烟失败**：`CUA_DRIVER_BIN=<0.87> CUA_DRIVER_SOCKET=\\.\pipe\cua-driver-087-canary-test node evals/probe-plugin-perf.mjs --profiles default --cases ax_full --rounds 1` 在 `screen_observe` 首步失败：`cua-driver list_windows 失败: A turn is in progress. No actions queued.`（疑似 0.87 对同一管道的并发/轮次要求与插件并行 `start_session`/`check_permissions`/`list_windows` 预检冲突，需适配串行化/会话协议）。`CUA_DRIVER_TRANSPORT=cli` 测试发现 CLI 路径不会传 `CUA_DRIVER_SOCKET`（仍访问默认 pipe 的 0.52 daemon，报 `contract 0.8.0 vs SDK 0.12.0`），属于插件 CLI transport 隔离限制。
- 结论：0.87.0 **不能直接升级替换** 0.52.13；需要适配层覆盖工具改名/移除、`get_window_state` 响应（含 depth/max_depth 语义与截图字段）与 MCP 并发语义后再做完整 canary/回归。0.87 的 Windows UIA/输入修复（如 CRLF type_text、重复最后字符、2s 挂起拒绝、UIA 批量等）仍值得作为后续高优先级适配目标；F2 `max_depth` 下推必须按 0.87 的新 depth 语义重新设计，暂不实施。未改任何产品代码，未安装/覆盖全局驱动，未 commit/push。

## 91. 2026-12-28 fastMode 产品配置边界/负向复核与 F5 混合 DPI 真机烟测

- 范围：承接 §89，使用**实际产品配置** `fastMode: 'balanced'`（非 eval 临时变体）在真实模型上复跑边界与负向任务；另做一次不修改产品代码的混合 DPI 真机烟测（`observe` / 坐标点击 / 元素点击 / `screen_zoom`）。模型/路由 `opencode-go/deepseek-v4.1-flash`、dsh 0.4.0-rc.1、live desktop、n=3 单机方向性；报告只写 `%TEMP%`；所有 fixture 按精确 HWND/PID 关闭，`cleanupFailures=0`、`dshHostCleanup` 全 true；未改产品代码/默认/schema/配置键，未修改用户 `~/.dsh`/web profile，未 commit/push/tag/npm publish/部署。
- 产品配置边界 tree（`--modes guide-observe --guide-targets 31,70,95 --guide-arms baseline,fast-mode --rounds 3`；报告 `%TEMP%/enh-ab-fast-mode-bounds-n3-2026-12-28.json`）：
  - `baseline`：**3/3 PASS**；中位 steps 2 / calls 1 / wall 19.30s / observe 3701 字符 / input 3037 / cacheRead 14208 / output 173 / promptTotal 17245 / billable 3210。r1 模型额外调用 `app_list`（4 steps/3 calls/wall 44.19s/billable 16255），r2/r3 为单次 observe 直达（2 steps/1 call/billable 3203/3210）。
  - `fast-mode`（产品 `fastMode:'balanced'` 配置）：**3/3 PASS**；中位 steps 4 / calls 3 / wall 32.94s / observe 2607 字符（首次观察 1050）/ input 2794 / cacheRead 30848 / output 480 / promptTotal 33642 / billable 3274；三次 run 均无显式 `detail/max_nodes/depth`（`usedDetailAny=0`、`usedMaxNodes=0`），自动有界观察由产品逻辑触发。
    - target31 r1：首次自动 compact+32（1051 字符）直接命中，2 steps/1 call/wall 24.00s/billable 1871。
    - target70 r2：首次自动有界（1049 字符）未含目标；模型 `query:"TARGET-7K2", maxElements:200` 找回、随后 catalog + `computer_scroll(..., observe_after:true)` + 再次 `maxElements:200` observe，共 7 steps/6 calls/wall 60.58s/observe 3859 字符/billable 5281；**边界外可恢复但恢复成本明显**。
    - target95 r3：首次自动有界（1050 字符）后 `query:"TARGET-7K2", maxElements:200`，再 `maxElements:200` observe，共 4 steps/3 calls/wall 32.94s/observe 2607 字符/billable 3274（baseline r3 为 3210）。
  - 结论：产品配置在边界 tree 上准确率无损（3/3 vs 3/3），首次观察压缩仍为约 -71.6%（3701→1050 字符），但目标在 32 外时 recovery 额外 step/call 会吃掉甚至逆转 token 收益（中位 billable 3274 vs 3210，约 +2%；baseline r1 的 `app_list` 方差进一步放大中位噪声）；n=3 单模型不能据此宣称边界任务稳定省钱，后续考虑恢复提示/更强的有界恢复 UX，但不得为压缩牺牲准确率。
- 产品配置小窗口读值 `guide-value`（batch fixture <60 可交互元素，预期 fastMode 不触发；报告 `%TEMP%/enh-ab-fast-mode-value-n3-2026-12-28.json`）：
  - `baseline`：**3/3 PASS**（`VALUE:SEED`）；中位 steps 2 / calls 1 / wall 28.79s / observe 779 字符 / input 1324 / cacheRead 14208 / output 177 / promptTotal 15532 / billable 1501；r1 额外 observe+zoom（5 steps/4 calls/wall 42.18s/billable 4481）。
  - `fast-mode`：**3/3 PASS**；中位 steps 4 / calls 3 / wall 41.39s / observe 781 字符 / input 2258 / cacheRead 30720 / output 404 / promptTotal 32978 / billable 2662；r1 2 steps/1 call/781 字符/billable 1691；r2 4 steps/3 calls/780 字符/billable 2662；r3 5 steps/4 calls/1609 字符/billable 4491（额外 catalog/app_list/native observe）。
  - 说明：两臂 `usedDetailAny=0`、`usedMaxNodes=0`；batch fixture 可交互元素数 <60，`fastMode:'balanced'` 未触发，观察结果字符 781 vs 778/779 基本一致；中位 steps/billable 差异来自模型随机选择 catalog/额外观察，不是 fastMode 生效，也不构成小窗口回归。小窗口值读取保护通过（对比 §87/§88 eval-only 无条件 auto-bounded 曾 2/3）且产品配置无误伤。
- F5 混合 DPI 真机烟测（临时脚本使用 `evals/lib/cu-compare-fixture.mjs` WPF fixture 与 `createPluginAdapter({})`；报告 `%TEMP%/cu-mixed-dpi-smoke-2026-12-28.json`；本机 2 屏：`DISPLAY1` 2560x1600@0,0 DPI 144（150%）、`DISPLAY2` 2560x1440@2560,0 DPI 96（100%））：
  - 主屏（fixture left/top=100/100）：observe OK、51 元素、`coordinateSpace=window-screenshot-px`、`screenOrigin={x:159,y:150,width:942,height:801}`；`ClickMe` 截图坐标 `(308,141)`；`computer_click({x,y,foreground:true})` 后 `clicks 0→1`；重新 observe 后元素点击（UIA 后台）`clicks 1→2`；`screen_zoom` OK（`crop={x:248,y:111,w:120,h:60}`、`fromZoom=true`）；精确清理 `closed=true, forcedExactPid=false, exitCode=0`。
  - 副屏（fixture left/top=2660/100）：observe OK、51 元素、`screenOrigin={x:2666,y:100,width:628,height:534}`；`ClickMe` 截图坐标 `(205,94)`；坐标点击（`foreground:true`）`clicks 0→1`；元素点击（UIA 后台）`clicks 1→2`；`screen_zoom` OK（`crop={x:145,y:64,w:120,h:60}`、`fromZoom=true`）；精确清理 `closed=true, forcedExactPid=false, exitCode=0`。
  - 附带发现（非 DPI 特有，未改产品代码）：在默认 `deliveryMode:'auto'` 下直接调用**坐标** `computer_click({x,y,snapshot_id})`（不带 `foreground:true`）时，WPF fixture 上单次调用出现 `clicks 0→2`（两次独立调试同样复现：背景坐标点击已实际命中但回执 `unverifiable`，随后 `cuaDeliver` 的坐标路径 L3 前台重试再次点击；强制 `foreground:true` 坐标点击为 0→1、元素点击 UIA 后台为 0→1）。这是既有投递升级语义（`lib/cua.js` 注释明确坐标路径保留 L3 兜底）而非混合 DPI 回归；本轮未改动该行为，后续需单独拍板是否收紧坐标路径的 unverified 升级条件（避免潜在双击），在修复前坐标点击精确一次场景需显式 `foreground:true`（与 perf `coordinate_click` 用例一致）。
  - 结论：在可隔离坐标映射的确定性路径上，150%+100% 混合 DPI 的 observe/坐标点击/元素点击/zoom 坐标均正确且精确清理通过；此烟测为临时脚本、未加入仓库评测套件、未改显示设置/用户窗口/驱动；`auto` 坐标双击风险单独记录为待拍板项。

## 92. 2026-12-28 修复默认 auto 坐标点击在 UIA 后台路由重复执行

- 背景（承接 §91 附带发现）：默认 `deliveryMode:'auto'` 的 WPF 坐标 `computer_click({x,y,snapshot_id})`（无 `foreground:true`）单次调用出现 `clicks 0→2`。隔离回执确认：后台 L1 坐标点击经驱动 accessibility hit-test/Invoke 已实际命中按钮，返回 `effect:"unverifiable"`、`route:"accessibility"`、`summary:"Sent, effect not verified: Performed UIA Invoke at ..."`（仅后台时 `clicks=1`）；但 `cuaDeliver` 的坐标路径把 `unverifiable` 判为需 L3 前台重试，随后 foreground `route:"global_input"` 再点击一次（`clicks=2`）。这是“已发送但无读回”被误当成“可能需要前台兜底”导致的重复执行，非 DPI 问题。
- 修复（`lib/cua.js`，不改默认配置/工具 schema/配置键）：
  - 新增 `backgroundInvokedViaAccessibility(value)`：回执 `route` 为 `accessibility` 或 `uia` 时视为驱动已执行离散 UIA 动作（`unverifiable` 仅表示无读回，不代表未送达）。
  - `unverifiedEscalationAllowed(tool, payload, value)` 在原有 `element_token` 例外之外，对 accessibility/uia 路由同样禁止 L3；两处 auto `unverifiable` 升级判断均传入当前 `value`。`synthetic_events` 等其他后台路由仍保留 L3 兜底；`foreground:true` 前置单次路径不变。
- 守门测试（断言行数不变，仍 1512）：
  - `tests/delivery-chain.smoke.mjs` D 断言扩展：坐标 `payload()` 无 route 仍触发 L3；`element_token` click/scroll 各一次且无 `bring_to_front`；新增坐标 `route:"accessibility"` 后台 unverifiable 只调用一次 click、无 L3、note 为空。
  - `tests/system-input.test.mjs` S5 注释同步为“无 element_token 且非 accessibility/uia 路由才允许 unverifiable → L3”；S5 行为不变（测试 mock 无 route）。
  - `node tests/delivery-chain.smoke.mjs` ✅ 全部通过；`node tests/system-input.test.mjs` ✅ 全部通过；`npm test` 退出码 0（42 套 / 1512 项 / 0 失败；断言计数未变）。
- 真机回归（WPF fixture，`createPluginAdapter({})` 默认 `deliveryMode:'auto'`，坐标点击不传 `foreground`；报告 `%TEMP%/cu-auto-click-fix-2026-12-28.json`）：
  - 主屏 150%（144 DPI，`screenOrigin={159,150,942x801}`，ClickMe 截图坐标 `(308,141)`）：`clicks 0→1`，回执为后台 `unverifiable`，无 `bring_to_front`/前台重试；精确清理 `closed=true, forcedExactPid=false, exitCode=0`。
  - 副屏 100%（96 DPI，`screenOrigin={2666,100,628x534}`，ClickMe 截图坐标 `(205,94)`）：`clicks 0→1`，同样后台 `unverifiable` 单次；精确清理 `closed=true, forcedExactPid=false, exitCode=0`。
  - 结论：默认 auto 坐标点击在 accessibility 路由下恢复精确一次；§91 的 F5 遗留风险关闭；仍保留 `unverifiable` 回执/“先观察勿重复”提示，不宣称动作已验证。未修改用户 `~/.dsh`/web profile，未 commit/push/tag/npm publish/部署。


## 93. 2026-12-28 cua-driver 0.87.0 适配层首轮 canary（默认驱动仍 0.52.13）

- 范围：按 §90 结论实现 0.87.0 首轮兼容适配层（不改默认驱动/不覆盖安装/不改工具面与配置键 39/25），并用独立 0.87.0 daemon 复跑隔离 canary；下载 `cua-driver-rs-0.87.0-windows-x86_64.zip` 到新 `%TEMP%/cua-driver-087-adapter`，SHA-256 `bb8848127a1712ce7dba7a259a274a4aa01d6d0bcec3b62d6ab1cd298b29194d` 与 checksums 一致；独立 daemon PID 3280（socket `\\.\pipe\cua-driver-087-adapter-test`）；结束时停止并删除临时目录，原安装 0.52.13 未覆盖。
- 改动（仅适配层/兼容路径；无配置键/schema/默认值变化）：
  - `lib/driver/transport.js`：CLI `createTransport` 在 socket 非空时传 `call --socket <socket> <tool> <json>`（兼容 0.52，修复 0.87 CLI 忽略环境变量误连默认 0.52 daemon）；MCP `createMcpTransport` 增加 `serialize` 选项/`setSerialize`，串行化 `tools/call`；`cuaCall` 在 `caps.serializeMcp` 时启用（0.52 默认保持并发按 id 配对）。
  - `lib/driver/capabilities.js`：新增 `v087/serializeMcp/hotkeyTool/moveCursorTool/zoomTool/verifyStateTool` 标志；`version >= 0.87.0` 时启用 `v087`（`flatWindow`、`pointerCapture/captureOnly`、`serializeMcp`，`screenshotFrame/moveCursorScreen=false`，四工具标志 false）；新增 `mapToolRequest`：`hotkey({keys:[mods...,key]}) → press_key({key,modifiers})`（非 macOS `cmd→ctrl`）、`move_cursor → hover`（有 `target` 时移除 legacy `scope/pid/window_id` 避免 0.87 schema 冲突）。
  - `lib/cua.js`：调用映射工具但响应归一化/学习/错误处理仍用原工具名；`STRUCTURED_VALUE_TOOLS`、`cuaDeliver` 分类语义保持。
  - `lib/driver/normalize.js`：`v087` 下 `effect:"unverifiable"` + `error` 文案为 `foreground_changed`/`was sent`/`do not repeat` 时把 error 转 `warning`，保留 unverifiable（不误判引擎拒绝，也不宣称 confirmed）；0.52 保持原行为。
  - `lib/classify.js`：`background_occluded` 与 `background_unavailable` 同属后台不可用，触发 L2 前台重试。
  - `lib/observe.js`：`zoomTool=false` 时 `screenZoom` 用 capture-only `get_window_state` 整窗截图回退（`fromZoom:false`，明确告知 0.87 无 zoom/不可用 from_zoom；暂无区域裁剪）。
  - `lib/ops.js`：`verifyStateTool=false` 时 `computer_verify(expect)` 返回 `unknown(verify_state_unsupported)`（fail-closed，ok:false，不伪装成功/失败）；窗口 `hover` 在 `v087` 下先补 capture-only 截图上下文（否则 `screenshot_context_missing`）。
  - 测试（断言并入现有检查，离线计数仍 1512）：`tests/driver.transport.mjs` T1 增 CLI `--socket` argv 断言、T13 增 `serialize=true` 第二请求排队断言；`tests/driver.capabilities.mjs` C5 增 0.87 标志/映射断言；`tests/driver.normalize.mjs` N20 增 foreground_changed 归一化/0.52 不回归断言；`tests/delivery-chain.smoke.mjs` F 增 background_occluded 触发 L2 断言。
- 隔离 canary 结果（实际 0.87.0 daemon/pipe，通过 `CUA_DRIVER_BIN`/`CUA_DRIVER_SOCKET` 注入；安装的 0.52.13 保持不变）：
  - `probe-plugin-perf --profiles default --rounds 1`（MCP transport）：**12/12 PASS**（default 7：ax_full/ax_repeat/native_screenshot/element_actions/background_click/background_text/coordinate_click；default-ptc 5：getState/click/typeText/selectText/paste），`failures=0`、`cleanupFailures=0`、`clipboardRestoreFailures=0`；报告 `%TEMP%/canary087-adapter-default2.json`。
  - `background_text` n=3 复跑：**3/3 PASS**（报告 `%TEMP%/canary087-adapter-bgtext3b.json`）；此前未处理 foreground_changed 时 n=3 报告 `%TEMP%/canary087-adapter-bgtext3.json` 为 1/3 PASS（r1/r3 click 实际发送但回执 foreground_changed error 被误判拒绝，促使上述归一化修复）。
  - CLI transport：`CUA_DRIVER_TRANSPORT=cli ... --profiles default --cases ax_full --rounds 1` **1/1 PASS** 1505.1ms（修复后显式 `--socket` 连到 0.87 daemon，不再报 contract 0.8.0 vs SDK 0.12.0）；报告 `%TEMP%/canary087-adapter-cli.json`。
  - 扩展项（自建 WPF fixture/临时脚本）：`screen_observe` native（get_desktop_state）成功且有图；`screen_zoom` 走整窗回退 `ok:true, fromZoom:false, image:true`（明确提示 0.87 无 zoom）；`computer_verify(expect)` 返回 `ok:false,status:"unknown",unknownReason:"verify_state_unsupported"`（fail-closed）；`computer_key ctrl+a`（hotkey→press_key modifiers）成功（keyEvents 2）；真实指针 `computer_hover(real=true)` 成功；窗口 `computer_hover` 初测 `screenshot_context_missing`（报告 `%TEMP%/canary087-adapter-extras2.json`），补 capture-only 上下文后重测 `ok:true`（输出“虚拟光标已移至 (20,20)（窗口覆盖层）”）。调试期曾见 1 次 0.87 WPF 前台 type_text 丢失首字符，后续 background_text 3/3 与全量 default 12/12 未复现，暂记为上游/环境抖动，不宣称稳定。
- 结论/边界：0.87.0 适配层首轮完成，隔离 canary 核心观察/点击/输入/PTC 12/12 通过，可作为后续完整 canary 基础；**仍不默认升级驱动、不覆盖 0.52.13**。尚未做：全量 oracle 41/perf 72/L1/L2、真实应用/多显示器/0.87 深树与 `max_depth` 语义验证（F2 继续暂缓）、`zoom` 无区域裁剪/无 from_zoom 等价实现、`verify_state` 仅 fail-closed 尚未实现本地谓词等价；未改用户 `~/.dsh`/web profile，未 commit/push/tag/npm publish/部署。


## 94. 2026-12-28 cua-driver 0.87.0 适配层扩展 canary（默认+ablation / verify-runtime / 宿主探针）

- 范围：在 §93 适配层基础上做扩展隔离 canary；重新下载 0.87.0 zip 到新 `%TEMP%/cua-driver-087-adapter2`（SHA-256 与 checksums 一致 `bb884812...29194d`），独立 daemon PID 37352（socket `\\.\pipe\cua-driver-087-adapter2-test`）；结束时停止并删除临时目录，未覆盖本机 0.52.13。无需新增代码修复（沿用已提交 `c6a6a3e` 的适配层）。
- `probe-plugin-perf --profiles default,ablation --rounds 1`（MCP transport，独立 0.87 daemon）：**24/24 PASS**（default 12 项 + ablation 12 项，含 ax_full/ax_repeat/native_screenshot/element_actions/background_click/background_text/coordinate_click 与 PTC getState/click/typeText/selectText/paste），`failures=0`、`cleanupFailures=0`、`clipboardRestoreFailures=0`；报告 `%TEMP%/canary087-adapter2-perf.json`。
- `verify-runtime.mjs`（修订 `CUA_DRIVER_BIN`/`CUA_DRIVER_SOCKET` 指向隔离 0.87 daemon；只读观察当前 Firefox 窗口，未修改用户文档）：**18/18 PASS**（dispatcher 2 可见/catalog、ax 观察坐标一致、native 直读图片块+attachments、text-only route 拒绝、screen_zoom 回退整窗图片透传、vision 无 key 降级、坐标语义标注）；报告 `%TEMP%/canary087-adapter2-verify-runtime.json`。说明：`screen_zoom` 走 0.87 整窗回退，测试桩 attachments 记录 1×1 元数据，但实际回退截图字节完整（日志约 1.45MB）；仍无区域裁剪/from_zoom。
- 宿主探针（`evals/probe-expand-host.mjs`，dsh 0.4.0-rc.1，临时 DSH_HOME/profile，环境注入 0.87 canary）：`--mode restart` **12/12 PASS**、`--mode ptc` **8/8 PASS**、`--mode task` **6/6 PASS**；验证 expand 动态工具面、toolHistory 投影、PTC 下一步绑定、子 Agent 委派在 0.87 适配层下正常；`fork`/`rc3` 模式本轮未复跑。
- 边界：本轮是 1 轮工具级 default/ablation（不是发布门禁的 3 轮 72 项全矩阵），未跑 L1/L2 真实应用对比、完整 oracle 41、真实模型任务与 0.87 深树 `max_depth` 语义（F2 继续暂缓）；`zoom` 仍无区域裁剪/from_zoom 等价实现，`verify_state` 仍 fail-closed `unknown(verify_state_unsupported)`；默认驱动保持 0.52.13，未改用户 `~/.dsh`/web profile，未 commit/push/tag/npm publish/部署。


## 95. 2026-12-28 cua-driver 0.87.0 适配层二轮：本地裁剪 zoom/from_zoom、输入预激活与 HWND 归一化、3 轮 72 项 perf 矩阵

- 范围：在 §93/§94 适配层基础上补齐 0.87 的 `zoom` 区域裁剪与 `from_zoom` 等价能力，并排查 3 轮 72 项全矩阵（`probe-plugin-perf --profiles default,ablation --rounds 3`）暴露的失败；隔离 canary 重新下载 `cua-driver-rs-0.87.0-windows-x86_64.zip` 到 `%TEMP%/cua-driver-087-full-matrix`（SHA-256 `bb884812...29194d` 与 checksums 一致），独立 daemon socket `\\.\pipe\cua-driver-087-fullmatrix-test`（PID 31332）；另为最终复跑重建 `%TEMP%/cua-driver-087-final-matrix`（socket `\\.\pipe\cua-driver-087-finalmatrix-test`）；结束时均停止并删除临时目录，未覆盖本机 0.52.13（PID 43988）。未改默认驱动/工具面/配置键（25/39）/默认值，未改用户 `~/.dsh`/web profile；临时报告均只写 `%TEMP%`。
- 首轮全矩阵（提交 `c6a6a3e` 适配层，未含本轮修复；报告 `%TEMP%/canary087-fullmatrix-perf.json`）：**65/72 PASS**（default 18/21、default-ptc 14/15、ablation 33/36；`cleanupFailures=0`、`clipboardRestoreFailures=0`）。失败 7 项：`default background_text` **0/3**（三次 oracle 均为 `text="G-OKaSEED"`，首字符 `B` 丢失）、`ablation background_text` **1/3**（r2/r3 `G-OKaSEED`）、`default-ptc ptc_paste` **2/3**（r2 `text="SEED"` 未粘贴）、`ablation ptc_paste` **2/3**（r3 同）。归因/修复：
  - **0.87 `bring_to_front` HWND 十六进制字符串**：真机返回 `previous_fg_hwnd:"0x710174c"`、`now_fg_hwnd:"0x7361c28"`、`target_hwnd:"0x7361c28"`；插件恢复原前台时把字符串当 `window_id` 传给 `bring_to_front`，驱动拒绝 `bring_to_front_window_id_out_of_range`，导致前置动作后原前台未恢复。`lib/driver/normalize.js` `normalizeReceipt` 在 `v087`（通用十六进制形态）把三字段归一为数字；修复后 WPF 前台动作回执显示“已恢复原前台窗口”（此前为“原前台恢复未确认”）。
  - **0.87 foreground `type_text` 激活时序丢首字符**：目标窗口原本不在前台时，驱动前景 `type_text` 激活后立即 SendInput，WPF 实测 `BG-OK` → `G-OK`（`background_occluded` → L2 foreground 重试路径）；`lib/cua.js` 对 `caps.v087` 的 `type_text` 在强制前台与 L2 前台重试前先 `bring_to_front`，再发一次 foreground 输入，最后恢复原前台（复用 `bringToFrontAndRun` preflight；仍受 `escalationGate` 系统输入策略约束；L2 前补 generation 断言；仅真实驱动路径探测能力，`opts.call` 测试不触发驱动探测，可用 `opts.caps` 覆盖）。修复后 `background_text` 复核 **3/3 PASS**（`BG-OKaSEED` / `SEEDBG-OKa`，报告 `%TEMP%/canary087-final-bgtext-3.json`），全矩阵两 profile **6/6 PASS**。强制 `foreground:true` 的 `type_text` 也验证完整写入 `FG-OK`。
  - **0.87 无 `zoom`：本地裁剪 + from_zoom 1:1 映射**：`lib/observe.js` 内联纯 Node PNG 裁剪（`node:zlib` only；支持 8-bit 非隔行灰度/RGB/灰度+α/RGBA 与行滤波 0–4；CRC32/IHDR/IDAT 重编码；不新增依赖、不 spawn helper、不写临时文件；包面仍 129 文件、语法 123/123）。`screenZoom` 在 `caps.zoomTool===false` 时请求 `get_window_state(include_accessibility_tree:false, include_screenshot:true, screenshot_format:"png")`，以整窗 PNG 实际像素空间裁剪（规避 0.87 ax 观察无 `screenshot_width`、`list_windows` bounds 含边框比真实截图大 1–2px 的偏移），保存 PNG 附件并返回 `fromZoom:true`、`coordinateSpace="zoom-image-px"`；`noteZoom` 持久化本地 `local/windowRect`，`mapLocalZoomPoint` 线性映射图内坐标 → 窗口截图坐标；`lib/actions.js` 的 `humanAction`（click/double/right）与 `drag` 在 `from_zoom:true` 时把本地裁剪坐标映射为普通窗口坐标后派发（0.87 `click` 不接受 `from_zoom` 参数；私有拖拽也因此可用）；非本地（驱动 zoom）保持原驱动映射。PNG 不可用/裁剪失败仍回退整窗截图（`fromZoom:false`）。首测曾暴露 `noteZoom` 未持久化 `local/windowRect` 导致 `from_zoom` 原样透传被 0.87 拒绝、以及 bounds/截图 2px 差异导致 x 偏 1px，均已修复；最终 WPF 烟测（`%TEMP%/canary087-final-zoom-smoke.json`）：`screen_zoom` `ok:true,fromZoom:true,crop={x:228,y:101,w:160,h:80}`（160×80 PNG），图内 (80,40) → 窗口 (308,141)，`computer_click(from_zoom:true)` `clicks 0→1`（回执标注“插件本地裁剪 1:1 映射”），`computer_drag(from_zoom:true)` 前台派发成功。
- 修复后全矩阵（工作树，报告 `%TEMP%/canary087-fullmatrix-fixed.json`）：**71/72 PASS**（default 21/21、default-ptc 14/15、ablation 36/36；`cleanupFailures=0`、`clipboardRestoreFailures=6 均成功`）。唯一失败 `default-ptc ptc_paste r3`：`containsMarker:false, text:"SEED", clipboardOverwritten:true`，工具调用均 `ok:true`、`paste` 247–296ms（与通过轮同量级）。
- 最终代码全矩阵（`type_text` 预激活收紧为仅 `type_text`；报告 `%TEMP%/canary087-final-fullmatrix.json`）：**69/72 PASS**（default 21/21、default-ptc 14/15、ablation 34/36；`cleanupFailures=0`、`clipboardRestoreFailures=6 均成功`）；失败 3 项均为 `ptc_paste`（default-ptc r1、ablation r1/r3），oracle 均为 `containsMarker:false, text:"SEED", clipboardOverwritten:true`；`background_text` 两 profile **6/6 PASS**。结合修复后前一轮 71/72（`ptc_paste` 5/6）与本轮 69/72（`ptc_paste` 3/6），除 0.87 foreground `press_key` 组合键间歇丢键外其余用例全部稳定通过。
- `ptc_paste` 间歇失败排查（0.87 上游前台组合键时序，未在插件侧强制重试）：`probe-plugin-perf --profiles default --cases ptc_paste --rounds 3` 修复后某次 3/3（`%TEMP%/canary087-paste-bg-fix.json`）、后续 1/3（`%TEMP%/canary087-final-paste-3.json`，r2/r3 `text="SEED"`）；复用同一插件实例顺序跑 WPF fixture 复现约 1/9–1/10 失败（如 r6 `text="SEED"`，随后读取剪贴板确认含 `PASTE-OK`；立即手动再发一次 `ctrl+v` 得到 `SEEDPASTE-OK`，说明第一次字母/修饰键丢失而非剪贴板未写入）；另一轮 80ms 间隔诊断出现 `text="vSEED"`（Ctrl 修饰未生效、仅落 `v`）和 `input_delivery_stalled`；直接调用 0.87 `press_key` background `ctrl+v` 8/8 返回 `background_unavailable`（`event_kind:key_combo`，必须前台）。结论：0.87 foreground `press_key` 组合键偶发丢修饰/丢键（~10%，回执仍为 `unverifiable`，不宣称验证成功）；插件不自动重试热键（避免重复粘贴/重复动作），这是 0.87 尚未升默认/未完成生产就绪的主要残余风险之一；`background_text` 与本地 zoom 已修复并稳定通过。
- 其他最终代码检查：`verify-runtime.mjs`（注入隔离 0.87 `CUA_DRIVER_BIN`/`CUA_DRIVER_SOCKET`，只读当前 T3 Code 窗口；报告 `%TEMP%/canary087-fullmatrix-verify-runtime.txt`）**18/18 PASS**（`screen_zoom` 区域直读 PNG 43968B 通过 dispatcher 与图片块透传；dispatcher/catalog/ax 坐标/native/text-only/vision/坐标语义）；离线 `npm test` exit 0（42 套 / 1512 项 / 0 失败；新增断言并入 `tests/driver.capabilities.mjs` C5（PNG 裁剪像素校验/非法 PNG 拒绝/`mapLocalZoomPoint`/`noteZoom` 本地字段往返）、`tests/driver.normalize.mjs` N20（0.87 十六进制 HWND 归一化）、`tests/delivery-chain.smoke.mjs` F（0.87 type_text L2 前置 bring_to_front + 恢复原前台链））；`npm run check` exit 0（语法 123/123、docs:check 16、tasks 907）；`npm pack --dry-run --json` **129 文件**；`git diff --check` 仅 LF/CRLF 提示。
- 结论/边界：0.87.0 适配层二轮完成本地裁剪 zoom/from_zoom 与 `background_text` 首字符修复、HWND 归一化；默认驱动仍 0.52.13，未安装/覆盖，工具面/配置键/默认值不变。仍待：`verify_state` 无本地谓词等价（继续 fail-closed `unknown(verify_state_unsupported)`）；0.87 foreground `press_key` 组合键（`ptc_paste` 等）偶发丢键/丢修饰的可靠性未解决（不自动重试）；未跑完整 oracle 41、L1/L2 真实应用对比、真实模型任务、3 轮以上稳定性与 0.87 深树 `max_depth` 语义（F2 继续暂缓）；未改用户 `~/.dsh`/web profile，未 tag/npm publish/部署。


## 96. 2026-12-28 cua-driver 0.87.0 适配层三轮：本地 verify_state 谓词等价（只读 + 独立 session）

- 范围：0.87 移除驱动 `verify_state`（§93 起 `computer_verify(expect)` 为 `unknown(verify_state_unsupported)` fail-closed）。本轮在 `lib/ops.js` 实现本地只读等价 `verifyStateLocal`（`caps.verifyStateTool===false` 时启用），覆盖元素/窗口谓词三态与 `include_screenshot`；默认驱动仍 0.52.13，工具面/配置键（25/39）/默认值未变，未改用户 `~/.dsh`/web profile。隔离 canary 下载到 `%TEMP%/cua-driver-087-verify-local`（SHA-256 `bb884812...29194d` 与 checksums 一致），独立 daemon socket `\\.\pipe\cua-driver-087-verifylocal-test`（PID 27560）；结束时停止并删除临时目录，本机 0.52.13（PID 43988）未覆盖。
- 0.52.13 驱动 `verify_state` 语义校准（安装驱动 + WPF fixture 只读探针，不改产品）：
  - `element.selector`：`role` 大小写不敏感（`Button`/`button` 均匹配）；`label_contains` 大小写不敏感；中文角色名 `按钮` 在 0.52.13 返回 `unknown(observation_unavailable)`（驱动按规范英文角色比较）；本地实现同时接受规范英文与本地化中文别名（与 `screen_observe` 展示角色一致，属有意的本地等价增强）。
  - 匹配不到 selector：`exists:true` → `unknown(observation_unavailable)`，`observed_json={"contains_untrusted_region":false,"elements_complete":false,"matches":0}`（缺失不能证明，非 unsatisfied）。
  - 匹配到元素：`enabled` 不符 → `unsatisfied`；`value_equals` 不符 → `unsatisfied`（`Edit` 值回读）；`selected` 在无该字段的 Button/Edit → `unknown(unsupported_predicate)`；对无值元素 `value_equals` → `unknown(unsupported_predicate)`；空 selector 或同时给 `element+window` → `unknown(invalid_predicate)`。
  - `window`：不存在的 window + `exists:true` → `unsatisfied`（observed `{"exists":false}`）；`bounds` 以 `list_windows` 的窗口 bounds（实测 942×801，含边框）为准，`tolerance_px` 默认 0、最大 100；多条谓词 AND（sat+unsat → unsatisfied，sat+unknown → unknown，全满足 → satisfied/stable）。
- 本地实现（`lib/ops.js`，无新增文件/依赖）：
  - `parseLocalPredicate` 严格校验谓词形状（未知字段/空 selector/空 window/越界 tolerance/`exists:false` 等 → `invalid_predicate`）；`evaluateLocalElement` 以 `get_window_state` 的 elements 做角色规范化匹配与 enabled/value_equals 比较；`evaluateLocalWindow` 用 `list_windows` 命中项 bounds 比较；`verifyStateLocal` 先 `list_windows({})` 取目标（支持省略 pid 时由命中窗口解析），有元素谓词或 `include_screenshot` 时调用 `get_window_state`（元素：`tree_format:"elements"`, `max_elements:2000`；仅截图：`include_accessibility_tree:false`, `screenshot_format:"png"`）。
  - **只读且不破坏主动作 token**：本地验证使用独立 session `${CUA_SESSION}-verify` 调 `get_window_state`，不替换插件主 session 的 element token；实测验证后旧快照元素点击仍 `clicks 0→1`。
  - 三态聚合：全部 satisfied → satisfied/stable:true；任一 unsatisfied（且无更高优先冲突）→ unsatisfied；否则 unknown；`list_windows` 异常 → window 谓词 unknown(observation_unavailable)（不误报 unsatisfied）；`get_window_state` 失败 → 元素谓词 unknown(observation_unavailable)；`include_screenshot` 成功时附 PNG 证据图（复用 `verifyOnce` 的 attachments 保存路径）。本地为单次只读采样（不模拟驱动 `stable_samples/timeout_ms` 稳定性等待；`computer_wait_for` 仍按 pollMs 循环求值）。
  - `verifyOnce` 驱动路径（0.52）与本地路径共享 predicates→results/driver/ image 映射；`visual_expect` 路径不变。
- 守门测试（断言并入现有检查，离线计数仍 42 套 / 1512 项）：`tests/tools.smoke.mjs` 扩展 stub（`list_windows`/`get_window_state`/`verifyStateTool` 环境开关）；B1/B4 合并检查覆盖：英文/中文角色 satisfied、label 忽略大小写、`enabled:false` unsatisfied、`value_equals` satisfied、无匹配 unknown(`observation_unavailable`)、`selected` unknown(`unsupported_predicate`)、空 selector `invalid_predicate`、sat+unknown 聚合 unknown、window bounds 容差 satisfied、不存在窗口 unsatisfied、`include_screenshot` image PNG bytes=8、`list_windows` 失败 unknown(`observation_unavailable`)。`npm test` exit 0；`npm run check` exit 0（语法 123/123、docs:check 16、tasks 907）；`npm pack --dry-run --json` 129 文件。
- 0.87 隔离 canary（实际 0.87.0 daemon/pipe）：
  - 语义探针（WPF fixture，报告 `%TEMP%/canary087-verify-local.json` 与临时探针）：`Button+ClickMe exists`、`按钮+clickme exists`、`enabled true`、`value_equals SEED Input`、`label case lower` 均 satisfied；`enabled false`/`value_equals SEEDX` unsatisfied；`NOPE exists` unknown(`observation_unavailable`)；`selected false`/Button `value_equals ""` unknown(`unsupported_predicate`)；空 selector 与 `window+element` unknown(`invalid_predicate`); 窗口 bounds 容差 5 satisfied、错误 bounds unsatisfied、不存在窗口 unsatisfied；`include_screenshot` 返回 PNG bytes 40504（fake adapter 记 1×1，实际字节完整）。
  - 组合/等待/令牌：多谓词（Button ClickMe exists+enabled + Input value_equals SEED + window exists）→ ok:true satisfied stable:true 3/3；省略 pid + 缺失 label → unknown(`observation_unavailable`)；`computer_wait_for` 满足 attempts=1；`computer_wait_for` enabled:false timeoutMs=1200 → ok:false attempts=2 status unsatisfied；验证后旧快照元素点击 `clicks 0→1`（token 保持）。
  - `verify-runtime.mjs`（注入隔离 0.87 环境，只读当前窗口）**18/18 PASS**（报告 `%TEMP%/canary087-verify-local-runtime.txt`）；`probe-plugin-perf --profiles default --rounds 1` **12/12 PASS**（`cleanupFailures=0`、`clipboardRestoreFailures=0`，报告 `%TEMP%/canary087-verify-local-perf.json`）。本轮未重跑完整 3 轮 72 项矩阵（默认路径未改，仅新增本地 verify 分支；§95 的 69/72 与 `ptc_paste` 组合键残余仍为最新全矩阵记录）。
- 结论/边界：0.87 的 `computer_verify(expect)` / `wait_for` / `expect_effect` 不再固定 `verify_state_unsupported`，改为本地只读三态等价（保守：缺失/不支持/超限/异常仍 unknown，不宣称成功）；只读验证不替换主快照 token。仍待：0.87 foreground `press_key` 组合键偶发丢修饰/丢键（`ptc_paste` 残余，插件不自动重试热键）；未跑完整 oracle 41/L1/L2/真实应用/真实模型，F2 `max_depth` 继续暂缓；`verify_state` 本地采样为单次、元素上限 2000（超出可能 unknown 但不误报 satisfied）；默认驱动保持 0.52.13，临时 canary 已停止/删除，未 commit/push/tag/npm publish/部署。


## 97. 2026-12-29 根因复核：0.87 `ptc_paste` 间歇失败实为 Windows 剪贴板争用 / WPF `CLIPBRD_E_CANT_OPEN`，非 `press_key` 组合键丢修饰/丢键

- 背景/更正：§95/§96 把 `ptc_paste` 间歇失败（`text="SEED"`、工具回执 `ok:true`）归因为“0.87 上游 foreground `press_key` 组合键偶发丢修饰/丢键”。本轮用隔离 0.87.0 canary（重新下载 SHA-256 `bb884812...29194d` 到 `%TEMP%/cua-driver-087-rca`，独立 daemon/pipe `\\.\pipe\cua-driver-087-rca-test`）、0.52.13 对照、从 GitHub tag `cua-driver-rs-v0.87.0` 取得的 `press_key.rs`/`keyboard.rs`/`focus.rs`/`clipboard.rs` 源码阅读，以及临时复制的 WPF fixture 增益 `PreviewKeyDown` 日志，复核失败链路。**结论：PTC paste 静默失败的主因不是按键组合丢失，而是 `clipboard_write` 后立刻发送 `Ctrl+V` 时 Windows 剪贴板被其他进程/系统服务短暂占用，WPF `Clipboard.GetText` 抛 `CLIPBRD_E_CANT_OPEN`（0x800401D0），TextBox Paste 命令静默无操作**。§95/§96 的失败数字仍属实，但归因以本节为准；本轮未改产品代码，最终修复方向见文末。
- 复现与定位实验（0.87 插件 PTC-like 序列：`getState → activate → click(useSystemInput) → computer_clipboard(write) → computer_key(ctrl+v)`；每轮独立 WPF fixture；均 `cleanup` 精确关闭）：
  - 0.87 基线（复用同一 plugin adapter）：**10/15 PASS，5 FAIL**；5 个失败均为 `text="SEED"`、`key.ok:true`、`keyMs` 187–301ms、`keyEvents:1`、`lastKey:"LeftCtrl"`、`selStart:4`，回执“Sent v via SendInput (delivery_mode:foreground)”，无 `foreground_changed`/`input_delivery_stalled`。
  - **PreviewKeyDown 证据**（临时 fixture 副本只在 `Input` 上增加 `PreviewKeyDown` 记录，不改 oracle 语义）：**20 轮 17 PASS / 3 FAIL**；3 个失败（i4/i6/i9）均记录 `previewCount:2, previewHasV:true, previewHasCtrlV:true, previewLastKey:"V", previewLastMods:"Control"`，PASS 样本同样如此。即 **失败时 WPF Input 确实收到了带 Control 修饰的 V 键**，不是丢修饰/丢 V；TextBox Paste 命令未插入任何文本。
  - 同序列 `ctrl+a`（不经剪贴板）**12/12 PASS**（`selectionStart:0, selectionLength:4`）；说明 0.87 前景组合键通道本身正常。
  - 纯驱动隔离（raw CLI `call --socket` 精确同序列 `get_window_state → bring_to_front → click(element,foreground) → clipboard_write → press_key(foreground ctrl+v)`）：**15/15 PASS**；另 3 臂 36 轮（无前置 `bring_to_front` / 前置 `bring_to_front` / `element_token`）**35/36 PASS**，唯一失败是 `foreground_unavailable`（外部前台锁/其他窗口干扰，未发送输入），没有 silent no-paste 或丢修饰。CLI 每次调用新起进程自带约百余–数百 ms 的 `clipboard_write → press_key` 间隔，掩盖了竞态。
  - **0.52.13 对照**：同插件序列先 **10/10 PASS**，随后 5 轮 **4/5 PASS**（i5 失败仍为 `text="SEED"`）——相同失败模式在 0.52 也存在，说明不是 0.87 独有/不是 `hotkey→press_key` 映射回归。
  - 延时定位（0.87 插件）：
    - `click` 后等 400ms 再 `clipboard_write → ctrl+v`：**7/10 PASS / 3 FAIL**（失败仍 `SEED`）——单纯等待 click/激活稳定无效。
    - `clipboard_write` 后等 400ms 再 `ctrl+v`：**25/25 PASS**（10 轮 + 15 轮复验，0 失败）——关键窗口在 **剪贴板写入返回 → Ctrl+V 送达 WPF** 之间。
  - 剪贴板监视（临时常驻 PowerShell WinForms 读进程，在 `computer_clipboard(write)` 返回后、`computer_key` 之前先读）：**14/15 PASS / 1 FAIL**（i8 失败 `text="SEED"`，但监视读在按键前已返回 `text:"PASTE-OK", err:"", lat:8ms`）——剪贴板内容对其他进程已可见，WPF OLE Paste 仍可失败，说明只做“外部能读到”校验不足以证明 WPF 可粘贴。
  - **直接复现 `CLIPBRD_E_CANT_OPEN`**：常驻 PowerShell **WPF** 读进程（`PresentationCore`，`-STA`）在每次驱动 `clipboard_write` 返回后立刻调 `[System.Windows.Clipboard]::GetText()`：**40 轮 34 成功 / 6 失败**，失败均为 `OpenClipboard 失败 (HRESULT: 0x800401D0 (CLIPBRD_E_CANT_OPEN))`；读取耗时 min 6 / median 14 / max 443ms；驱动写入耗时 median 19ms（min 13 / max 235.8ms）。
  - 非驱动对照：改用常驻 PowerShell WinForms `[System.Windows.Forms.Clipboard]::SetText()` 写入、同样立即用 WPF `Clipboard.GetText()` 读：**40 轮 25 成功 / 15 失败**，既有读方 `CLIPBRD_E_CANT_OPEN`，也有写方 `SetText` 连续多轮失败（每轮重试约 1s）；说明本机存在独立于 cua-driver 的剪贴板占用/锁定源。
  - 环境旁证：`HKCU\Software\Microsoft\Clipboard\EnableClipboardHistory = 1`；进程列表存在 `TextInputHost`、`ctfmon`、`PowerToys`（含 `AdvancedPaste` 等模块）、`PhoneExperienceHost`、`CrossDeviceResume` 等会响应 `WM_CLIPBOARDUPDATE`/访问剪贴板的组件。驱动实现侧（0.52 与 0.87 的 `clipboard.rs` 相同）为 `clipboard_rs 0.3.5`/`clipboard-win 5.4.1` 同步 `OpenClipboard → EmptyClipboard → SetClipboardData → CloseClipboard`；`press_key` 0.87 源码在单次 `SendInput` 发送 `[Ctrl↓, V↓, V↑, Ctrl↑]` 并用 sentinel 等待目标线程读队列，`PreviewKeyDown` 已证明送达。
- 次要/独立现象：此前过渡构建（曾把 `hotkey/press_key` 也加入插件 `bringToFrontAndRun` 预激活）的 80ms 延时诊断里见过 1 次 `text="vSEED"` 且回执 `input_delivery_stalled`；该预激活随后已收紧为仅 `type_text`，当前最终代码多轮（本轮 >100 次插件 Ctrl+V/Ctrl+A/PreviewKeyDown 轮次 + 之前矩阵）未再复现丢修饰/丢 V。该个别样本与 `input_delivery_stalled` 的关系尚无足够样本确认，不能外推为 PTC paste 失败主因；raw driver 纯前景跑也未见。另 `foreground_unavailable` 是外部窗口/前台锁干扰（未发送输入），与本问题无关。
- 影响与修复建议（未实施，待拍板）：（1）主因是 OS 剪贴板争用 + WPF Paste 对 `CLIPBRD_E_CANT_OPEN` 静默失败，属于环境时序；`ptc_paste` 当前在 `clipboard_write` 返回后同一事件循环立即 `computer_key('ctrl+v')`，触发概率受机器后台剪贴板监听/历史服务影响（本机基线约 20–33%，0.52 同样可复现），不是 0.87 适配层独有缺陷。（2）**不得盲目自动重试 Ctrl+V**（首次 paste 可能延迟生效，重试会双粘贴）；可在 PTC `paste`（或通用 clipboard→paste 流）的 `clipboard_write` 与 `Ctrl+V` 之间加入有界等待（本机实测 400ms 后 25/25 PASS；更短阈值与环境相关，需再测），或提供可配置 `pasteSettleMs`；该等待不能保证长时锁（对照中出现约 1s 级占用），故仍如实返回 `unverifiable`，不宣称验证成功。（3）0.87 `press_key` 组合键通道本身经 PreviewKeyDown/ctrl+a/纯驱动对照验证可用；不应因本问题把 0.87 适配层判定为组合键丢失，后续矩阵若仍出现 `ptc_paste` `text="SEED"` 应按剪贴板争用归因并记录环境。
- 清理/边界：临时 canary daemon 已停止，`%TEMP%/cua-driver-087-rca`（含下载 zip、解压二进制、228MB 源码 tar、crate 源码与临时 fixture/脚本）已删除；保留摘要 `%TEMP%/canary087-rca-root-cause.json`；本机 0.52.13（PID 43988）未覆盖；未改产品代码/默认/工具面/配置键；未改用户 `~/.dsh`/web profile；未 commit/push/tag/npm publish/部署。


## 98. 2026-12-29 PTC paste 修复：clipboard_write 后 400ms 有界沉降再发 Ctrl+V（承接 §97）

- 范围/改动：按 §97 根因（`clipboard_write` 后立即 `Ctrl+V` 遇到 Windows 剪贴板争用 / WPF `CLIPBRD_E_CANT_OPEN` 静默无操作），在 `lib/ptc/tool-interact.js` `paste` 的 `callInner('computer_clipboard', write)` 与 `callInner('computer_key', ctrl+v)` 之间加入 `PASTE_CLIPBOARD_SETTLE_MS = 400` 的固定有界等待（`await new Promise(resolve => setTimeout(resolve, 400))`）。只等待、不自动重试 Ctrl+V（避免首次已延迟生效时双粘贴）；不改配置键（仍 39）、工具 schema、默认值、安全策略/审批语义，不改 0.52 驱动行为。
- 离线守门（计数不变，仍 42 套 / 1512 项）：`tests/ptc.test.mjs` E36 扩展为断言 `clipboard_write` 先于 `hotkey` 且 paste 总耗时 ≥350ms（离线约 +0.4s/次 paste）；`node tests/ptc.test.mjs` 全过（232 项）；完整 `npm test` exit 0（42 套 / 1512 项 / 0 失败）；`npm run check` exit 0（语法 123/123、docs:check 16、tasks 907）；`npm pack --dry-run --json` 129 文件。
- 0.52.13 真机验证（安装驱动，WPF fixture；`probe-plugin-perf --profiles default --cases ptc_paste --rounds 5`）：**5/5 PASS**，中位 3681.8ms（范围 3004.7–7556.1ms），`cleanupFailures=0`、`clipboardRestoreFailures=0`；报告 `%TEMP%/canary052-paste-settle-5.json`。
- 0.87.0 隔离 canary（重新下载到 `%TEMP%/cua-driver-087-paste-settle`，SHA-256 `bb884812...29194d` 与 checksums 一致；独立 daemon socket `\\.\pipe\cua-driver-087-pastesettle-test`）：
  - 定向 `probe-plugin-perf --profiles default,ablation --cases ptc_paste --rounds 6`：**12/12 PASS**（default-ptc 6/6 中位 2927.4ms 范围 2609–11004.8ms；ablation 6/6 中位 2647.9ms 范围 2436.7–3606.8ms），`cleanupFailures=0`、`clipboardRestoreFailures=0`；报告 `%TEMP%/canary087-paste-settle-6x2.json`。
  - 完整 3 轮 72 项全矩阵（`probe-plugin-perf --profiles default,ablation --rounds 3`，报告 `%TEMP%/canary087-paste-settle-fullmatrix.json`）：**72/72 PASS**（default 21/21、default-ptc 15/15、ablation 36/36；`cleanupFailures=0`、`clipboardRestoreFailures=6 均成功`；6 次 `ptc_paste` 全部 `text:"SEEDPASTE-OK"`。`ptc_paste` 中位：default-ptc 3055.5ms（2759.6–4110.1ms，含 0.4s 沉降）、ablation 2396.4ms（2387.9–2442.5ms））。
- 边界/残余：400ms 为固定沉降，会增加 PTC `paste` 约 0.4s 延迟；§97 对照中曾观察到约 1s 级的更长外部剪贴板占用，因此长锁极端情况下仍可能静默失败/回执 unverifiable，不宣称绝对不会失败、不自动重试；未改变 `paste` 的授权顺序（先 `authorizeNative` 再改剪贴板）。临时 0.87 canary 在矩阵后停止并删除，安装的 0.52.13 未覆盖；未改用户 `~/.dsh`/web profile；未 commit/push/tag/npm publish/部署。


## 99. 2026-12-29 性能与占用优化（Phase 1/2/4 + 缓存卫生）

- 范围：执行性能优化计划中低风险、收益明确的部分；不改工具面（25）、配置键（39）、默认值、工具 schema、安全/审批语义、默认驱动路径（0.52.13 仍为默认，未覆盖安装）。临时探针/基准脚本仅在本地运行，不进入仓库；真机 fixture 只按精确 HWND/PID 清理。本轮未 commit/push。
- **Phase 1 会话生命周期清理（0.87 本地验证独立 session）**：
  - `lib/verifyLocal.js` 增加 `endLocalVerifySession(timeoutMs=1000)`：仅当本轮实际使用过 `${CUA_SESSION}-verify` 时尽力 `end_session`（短超时、失败不抛错），并标记下次本地验证前需 `start_session`；`verifyStateLocal` 在需要时先按需重建该独立 session 再 `get_window_state`，不触碰主 session/token。
  - `lib/ops.js` `stop` 在主 session `end_session` 后调用 `endLocalVerifySession(1000)`；`lib/lifecycle.js` `disposePluginResources` 在重置/停 transport 前尽力结束主 session 与本地验证 session，避免 0.87 daemon 累积未关闭会话。
  - 离线守门（断言并入现有检查，计数仍 42 套 / 1512 项）：`tests/tools.smoke.mjs` B1/B4 扩展断言 `computer_stop` 发出 `end_session(smoke-verify)`、resume 后本地验证先 `start_session(smoke-verify)` 且仍 satisfied；`tests/runtime-state.test.mjs` RS11 断言 dispose 发出主会话 `end_session(runtime-state)`。
- **Phase 2 密码扫描短缓存（默认 `passwordScan:auto`）**：
  - `lib/runtimeState.js` per-Agent RuntimeState 增加 `passwordScanCache` Map；`lib/passwordScan.js` 新增 `passwordScanFingerprint(target,elements)`（sha1：title + 元素数 + 每项 `element_index|role|label|is_password|enabled|selected|frame.x|y|w|h`，不含普通文本值）、`scanPasswordsCached`、`hasFreshPasswordScanCache`、`clearPasswordScanCache`。固定 TTL 10s（不滑动续期）、最多 16 条（FIFO 淘汰）、失败/超时（`null`）不缓存并删旧条目；命中仅复用 scan 结果，仍对新观察元素重新 `markElementsFromScan`。
  - `lib/observe.js` `markStructuralPasswords` 改用 `scanPasswordsCached({pid, windowId, title, elements, timeoutMs:5000})`；取树前仅当 `!hasFreshPasswordScanCache(pid, windowId)` 才调用 `ensurePasswordScanReady` 预热，缓存命中时跳过 sidecar 预热与扫描。`lib/ops.js` `stop`/`resume` 调用 `clearPasswordScanCache`；apply/dispose 经 `resetRuntimeState()` 丢弃整个 RuntimeState。
  - 离线守门：`tests/posture.smoke.mjs` H5 并入缓存断言（同指纹同窗口二次命中 `cached:true` 且返回同一 scan；frame 移动/标题变化/`is_password` 标志变化/TTL 过期/清空后均重扫；扫描失败不缓存且下次重试），检查总数保持 1512。
  - 安全残余（如实记录）：缓存窗口固定最长 10s；若某个控件在该窗口内原地变为原生密码框且标题/角色/标签/几何/标志完全不变（UIA `IsPassword` 位翻转未被元素树体现），结构扫描最多延迟 10s 才重标；此间启发式（角色/标签/掩码）仍生效，stop/resume/apply 立即清缓存。该取舍为降低默认 `passwordScan:auto` 每次观察 284–570ms sidecar 成本的计划内权衡。
  - 0.52.13 真机（安装驱动，WPF fixture，临时 adapter `passwordScan:auto`、`observeDedup:off`、`actionGuard:on`、`screen_observe({force:true})` 同窗口连续 3 次）：首次 **7160.1ms**（含冷启动/Add-Type），第 2 次 **379.6ms**，第 3 次 **356.7ms**（短缓存命中，跳过预热与扫描）；`computer_stop → computer_resume` 后再次观察 **1442.1ms**（缓存清空且 sidecar 重建，预热生效）；fixture 精确关闭。`node evals/probe-safety-runtime.mjs` **13/13 PASS**（结构密码标记、密码拒绝 type/set_value、stop/resume 后观察/点击、驱动错误恢复）。
- **Phase 4 PNG 裁剪流式化（0.87 `screen_zoom` 本地裁剪）**：
  - `lib/observe/png.js` `cropPng` 改为 async：IDAT 分片经 `createInflate({ chunkSize: 256*1024 })` 流式解压并尊重 `drain`；仅保留 `prev`/`line` 两个行缓冲逐行反滤波（行滤波 0–4），只把裁剪区行写入 `filtered` 输出缓冲后重编码 PNG，不再 `inflateSync` 整图 raw 或保存全量 `rows` 数组。输入校验/尺寸钳制/不支持格式与隔行拒绝/截断拒绝/像素语义不变；`lib/observe.js` `zoomLocalCrop` 改为 `await cropPng(...)`。
  - 离线守门：`tests/driver.capabilities.mjs` C5 改 `checkAsync` 并 `await cropPng`；并入流式回归（2048×40 RGBA、行滤波 0–4 混合、3 个 IDAT 分片、跨 256KB inflate chunk 边界朝裁剪、逐像素比对；少 5 行截断压缩流 `rejects` `图像数据不完整`）；非法 PNG 改 `assert.rejects`。
  - 临时验证/基准（不进仓库）：4 种颜色类型（0/2/4/6）× 行滤波轮换 0–4 × IDAT 分片 1/3 = **40/40** 像素用例通过；越界 rect 钳制正确；截断/坏签名拒绝。合成 2560×1600 RGBA PNG（3,142,186B）裁剪 500×400，临时脚本复刻旧 `inflateSync`+全量 rows 对照 5 次：旧 **60.3–65.3ms**、首轮 rssDelta 约 **52.0MB** / externalDelta 约 **52.0MB**；新流式 **44.7–47.2ms**、首轮 rssDelta 约 **17.7MB** / externalDelta 约 **5.5MB**，后续 rssDelta 约 **0–6MB**；输出 PNG 像素一致。
- **Phase 3/5 评估（低风险才实施）**：
  - 0.87 `serializeMcp` 保持按版本启用（0.87 daemon 拒绝并发 turn，必须串行）；未改 `cuaCall` 调用顺序、未延迟 `apply/resume` 的 `start_session`（会改变首个动作零延迟语义与测试契约），未改 observe 的 `driverAccess` 权限面探测，避免为未量化的收益引入协议/延迟回归。
  - 未合并 PowerShell sidecar（跨 helper 生命周期/失败语义耦合，默认 off 无收益）、未改轨迹写入为异步（默认 `trajectoryFile` 关闭时零开销；开启时同步追加保持顺序/崩溃可见性）；缓存卫生已通过 per-Agent RuntimeState、TTL/容量、失败不缓存、stop/resume/apply 清理完成。
- 检查与边界：离线 `npm test` exit 0（**42 套 / 1512 项 / 0 失败**）；`npm run check` exit 0（语法 **125/125**、docs:check 16、tasks 907）；`npm pack --dry-run --json` **131 文件**。真机 `evals/probe-safety-runtime.mjs` 13/13；`evals/probe-plugin-perf.mjs --profiles default --rounds 1 --instrument` 首轮 10/12，失败 2 项均为 `text_delivery_stalled`（`background_text`、`ptc_typeText`，目标未在 2s 内读输入，与本次改动路径无关）；单独定向复跑 `background_text` 1/1 PASS、`ptc_typeText` 2/2 PASS，完整复跑 11/12（仅 `ptc_typeText` 同一 `text_delivery_stalled`）而定向再次 2/2 PASS，`cleanupFailures=0`、`clipboardRestoreFailures=0`；此项目标焦点/桌面波动此前已存在，本轮未改 `type_text`/PTC 路径。本轮尝试重新下载 0.87.0 隔离 canary 复核 `screen_zoom` 流式裁剪与 verify session 重建，但本机到 GitHub 的 TLS 握手失败（schannel/Node fetch 均失败），**未重跑 0.87 真机 canary**；相关路径由离线 C5/tools.smoke/runtime-state 与 0.52 真机覆盖。未改用户 `~/.dsh`/web profile，未 tag/npm publish/部署。


## 100. 2026-12-29 边界清理：有界会话收尾、密码缓存动作失效 + 5s TTL、probe 焦点稳定化与 0.87 真机复核

- 范围：执行 §99 边界清理计划（Step 0 + P0-1/P0-2/P1-1/P1-2，P2/P3 评估后保留）；不改工具面（25）、配置键（39）、默认值/schema/安全语义，默认驱动仍 0.52.13（安装 daemon PID 43988 未覆盖）。本轮未 commit/push。
- **P0-1 有界清理路径与 PNG 背压错误**：
  - `lib/lifecycle.js` 新增 `WAIT_TIMED_OUT`/`waitBounded(promise, ms)`（总时长竞速，底层 promise 错误仍由调用方吞掉）；`disposePluginResources` 先 `waitBounded` 等待主 `end_session`（≤1000ms），仅在主会话及时收尾后用剩余预算（总预算约 1500ms）有界等待 `endLocalVerifySession`，避免 `cuaCall` 内 `ensureDriverInfo`/能力探测阻塞卸载。
  - `lib/ops.js` `stop` 主 `end_session({timeoutMs:1000})` 外层加 `waitBounded(1000ms)`（超时形成“驱动会话结束未确认：end_session timeout (1000ms)”注记，仍锁存），`endLocalVerifySession(1000)` 同样有界等待，最坏等待约 2s。
  - `lib/observe/png.js` 流式 pump 的背压等待改为监听 drain/close/error（移除 `events.once` 潜在悬挂）；`tests/driver.capabilities.mjs` C5 增加大 IDAT（level 0，~328KB）+ 首行未知滤波 9 的快速拒绝回归（2s timeout 内 reject）。
  - 离线守门：`tests/tools.smoke.mjs` G4 并入 stop-fail + stop-timeout（stub 3s 延迟）断言，实测有界返回 1010ms 且锁存/注记正确；`tests/runtime-state.test.mjs` RS11 以 3s 慢 `end_session` stub 实测 `disposeElapsed≈1003ms < 2000ms`，仍发出主会话 `end_session(runtime-state)` 并清空 RuntimeState。
- **P1-1 密码扫描短缓存安全收口**：
  - `lib/passwordScan.js` `SCAN_CACHE_TTL_MS` 10s→**5s**（固定 TTL、16 条 FIFO、失败不缓存不变）。
  - `lib/pipeline.js` 对 `INPUT_MUTATION_TOOLS`（click/double/right/type/set_value/key/scroll/drag/batch/clipboard/menu/hover/app_launch/activate/task）在 `impl` 执行前后各调用一次 `clearPasswordScanCache()`（异常/超时也在 finally 清）；PTC 内层通过 wrapped tool 执行同样覆盖。
  - 离线守门（计数保持 42 套 / 1512 项）：`tests/posture.smoke.mjs` H5 增加 TTL 边界（5000ms 仍新鲜、5001ms 过期）、17 次写入后最旧键淘汰/最新键保留/重扫计数；`tests/runtime-state.test.mjs` RS11 验证填入缓存 → `computer_key` 动作清空、仅观察不清空。
  - 安全残余更新：原地变为原生密码框且结构完全不变的最坏陈旧窗口由 10s 降为 **5s**；任何输入动作（含失败）会立即清空，stop/resume/apply 仍立即清空。
- **P1-2 probe 焦点稳定化与 0.52 诊断**：
  - 复现确认：`ptc_typeText` 在连续 PTC 序列后可能返回 `text_delivery_stalled`，但 WPF fixture 状态已写入 `PTC-OKSEED`（0.52 driver 读回确认假阴性；文本单元已插入，driver 明确警告可能仍会出现）；插件不自动重试、保持 fail-closed 回执。
  - `evals/probe-plugin-perf.mjs` `ptc_typeText` 在 getState 后先 `activate` 并等待前台归属（最多 2s，未归属则再 activate）再等 250ms 输入，与 `ptc_selectText` 同一稳定化模式；details 增加 `activateOk`/`foregroundAfterActivate`，不改产品代码/API。
  - 0.52.13 真机：`probe-plugin-perf --profiles default --rounds 1 --instrument` 连续两轮均 **12/12 PASS**（`cleanupFailures=0`、`clipboardRestoreFailures=0`；报告 `%TEMP%/cu-plugin-perf-cleanup-r1.json`、`%TEMP%/cu-plugin-perf-cleanup-r2.json`）；`probe-safety-runtime.mjs` **13/13 PASS**（结构密码标记/拒绝、stop/resume）。
- **P0-2 0.87.0 隔离 canary 补跑（网络恢复，TLS 恢复）**：
  - 下载官方 `cua-driver-rs-0.87.0-windows-x86_64.zip` 到 `%TEMP%/cua-driver-087-cleanup-20261229`，SHA-256 `bb8848127a1712ce7dba7a259a274a4aa01d6d0bcec3b62d6ab1cd298b29194d` 与 `checksums.txt` 一致；启动独立 daemon PID `4728`（socket `\\.\pipe\cua-driver-087-cleanup-test`），安装的 0.52.13 PID 43988 保持运行。
  - `probe-plugin-perf --profiles default --rounds 1 --instrument`（注入隔离 0.87 bin/socket）：**12/12 PASS**（default 7 + default-ptc 5；`cleanupFailures=0`、`clipboardRestoreFailures=0`；报告 `%TEMP%/canary087-cleanup-default.json`）。
  - 异步流式 PNG 裁剪真机：`evals/probe-from-zoom.mjs`（WinForms fixture，0.87）：`screen_zoom` `ok:true, fromZoom:true`，裁剪 160×100、坐标空间 `zoom-image-px`，from_zoom 图内 (80,50) 点击命中 marker（`clicked`）。
  - 本地 verify 会话生命周期（0.87 WPF fixture，`CUA_SESSION=dsh-cleanup-verify`，通过 `cua-driver sessions --json` 读取）：apply 后 `[dsh-cleanup-verify]`；observe 后 main + cursor overlay；首次 verify 增加 `dsh-cleanup-verify-verify` 且 `satisfied`；`computer_stop` 后 **0 个会话**；`computer_resume` 后 `[dsh-cleanup-verify]`；第二次 verify 再次按需 `start_session` 重建验证会话且 `satisfied`；最终 stop 后 **0 个会话**；fixture 精确关闭 exitCode 0。
  - 清理：`cua-driver stop --expected-pid 4728` 停止隔离 daemon，删除 `%TEMP%/cua-driver-087-cleanup-20261229`；确认仅本机安装 0.52.13（PID 43988）仍在运行，无 orphan sidecar/临时 canary。
- **P2/P3 决策**：0.87 `serializeMcp` 为协议必需保持不变；未实施 lazy `start_session`（默认 `cursorTheme:'cua.default'` 与首次动作零延迟语义耦合，需先行测量收益）；未调整 `driverAccess`/observe 调用顺序；sidecar 合并与轨迹异步继续延后（默认 off/单一常驻 sidecar，无量化收益）。
- 检查：离线 `npm test` exit 0（**42 套 / 1512 项 / 0 失败**）；`npm run check` exit 0（语法 **125/125**、docs:check 16、tasks 907）；`npm pack --dry-run --json` **131 文件**；`git diff --check` 通过（仅 LF/CRLF 提示）。临时探针/测试报告（`%TEMP%/cu-plugin-perf-*.json`、`npm-test-phase124.txt`、`npm-pack-phase124.json*`、`cu-check-final.txt` 及本次 cleanup/canary 报告）在复核后按精确文件名清理；未改用户 `~/.dsh`/web profile，未 tag/npm publish/部署。


## 101. 2026-12-29 剩余边界清理：密码缓存盲区重扫、text_delivery_stalled 提示与 0.87 全量门禁

- 范围：执行 §100 后的剩余边界计划（边界 1/2/3 + Phase 3 测量 + Phase 5/6 文档收口）；不改工具面（25）、配置键（39）、默认值/schema/安全语义，默认驱动仍 0.52.13；本轮未 commit/push。
- **边界 1：密码扫描缓存盲区强制重扫（安全收口）**：
  - 动态 WinForms 夹具验证（独立临时 PowerShell fixture，只按精确 PID 清理）：TextBox `AccessibleName='Input'`、同 label/同 frame/空值，首轮观察后由外部定时器切换 `UseSystemPasswordChar=true`（无插件动作）。修复前：首轮 scan 缓存（无密码矩形），第二次 `screen_observe` 155.5ms 命中缓存、无“结构密码标记”，`computer_type` 被允许（ok:true）；根因：raw driver 元素切换前后除 token 外完全一致（role Edit/label Input/value ''/frame 相同），指纹无法察觉 `IsPassword` 翻转，启发式也因 label 非密码词而漏判。
  - 修复：`lib/roles.js` 导出 `isTextEntryRole(role)`；`lib/passwordScan.js` 新增 `hasUnverifiedTextEntry(elements, scan)` 并在缓存命中前检查：文本输入类元素若既未被启发式判为密码、也不在缓存扫描的密码矩形内（中心 ±8px 匹配）则强制重扫；新扫描结果已覆盖该元素后允许继续命中缓存。修复后复测：第二次 `screen_observe` 重扫并显示“结构密码标记 1 项”（186.3ms），`computer_type` 返回 `✘ 敏感输入保护：密码框拒绝自动输入`。
  - 取舍与残余：含普通文本输入框的窗口每次观察都会重扫（安全优先）；无文本输入或文本输入均已被启发式/缓存密码矩形覆盖的窗口仍命中缓存。残余仅剩已标记密码框被撤销/隐藏后最多 5s 保守延迟解除标记（偏安全），不再存在未标记文本输入漏放窗口；SECURITY/CONFIGURATION/ARCHITECTURE/RUNTIME-PIPELINE 已同步。
  - 离线守门：`tests/posture.smoke.mjs` H5 并入盲区断言（普通 Input 无密码扫描矩形时连续两次均重扫；扫描结果覆盖后第二次命中；计数保持 42 套 / 1512 项）。
- **边界 2：`text_delivery_stalled` 提示与 0.52 稳定性**：
  - `lib/actions.js` `typeText` 新增 `stalledTypeNote`：当驱动拒绝/错误含 `text_delivery_stalled` 时保持 `ok:false`/不自动重试，追加“文本可能已部分或全部写入；不要直接重试同一段文本，先 screen_observe 核对目标文本，仅补缺失部分”；`tests/delivery.failures.mjs` 在现有 D 检查内并入 stub 断言（计数不变）。TOOLS/PTC/ERRORS 同步焦点依赖与勿直接重试指引。
  - 0.52.13 真机（安装驱动）3 轮 `probe-plugin-perf --profiles default --rounds 3 --instrument`：**36/36 PASS**（default 21 + default-ptc 15；`cleanupFailures=0`、3 次剪贴板恢复全部成功；报告 `%TEMP%/cu-plugin-perf-cleanup-052-3round.json`）；无 `text_delivery_stalled` 复现。
- **边界 3：0.87.0 完整 3 轮 72 项门禁 + verify-runtime + safety**：
  - 重新下载官方 0.87 zip 到 `%TEMP%/cua-driver-087-fullmatrix-20261229`，SHA-256 `bb884812...29194d` 与 checksums 一致；独立 daemon PID 49784、socket `\\.\pipe\cua-driver-087-fullmatrix-cleanup`，未触碰安装的 0.52.13 PID 43988。
  - `probe-plugin-perf --profiles default,ablation --rounds 3 --instrument`：**72/72 PASS**（default 21/21、default-ptc 15/15、ablation 36/36；`cleanupFailures=0`、6 次剪贴板恢复全部 `ok/restored`；报告 `%TEMP%/canary087-fullmatrix-cleanup.json`）；`ptc_typeText` 两 profile 均 6/6、`ptc_paste` 两 profile 均 6/6。
  - `verify-runtime.mjs`（注入 0.87 环境，只读当前 T3 Code 窗口）**18/18 PASS**（含 `screen_zoom` 区域直读 44897B 走异步流式裁剪）；`evals/probe-safety-runtime.mjs`（0.87 环境，WPF fixture）**13/13 PASS**（密码硬拒/普通输入/stop-resume/错误恢复）。
  - 清理：执行 `cua-driver stop --expected-pid 49784` 并删除临时 canary 目录；停后 `cua-driver sessions` 为 0，仅安装的 0.52.13（PID 43988）保持运行；无残留 sidecar/canary。
- **边界 4：Phase 3 调用链测量与决策（仅测量，不改产品）**：
  - 0.87 instrumented 数据（`ax_full` 首轮）：driver 总耗时 2983ms，其中 `start_session` 99ms、`check_permissions` **1125ms**、`list_windows` 1165ms（含串行排队）、`get_window_state` 594ms；30s 权限缓存有效时（r2/r3）driver 仅 `list_windows`/`get_window_state` 总耗时 473/482ms。其他首轮用例（`native_screenshot r3` 等）在 TTL 过期时也出现 `check_permissions` ~1.0–1.1s。
  - 空闲资源：apply 后 0.87 环境单会话下 `cua-driver.exe mcp` 子进程 **WS 27.2MB / private 3.7MB / 30 线程**，`computer_stop` 后 daemon sessions 归零。
  - 决策：`serializeMcp` 为 0.87 daemon 协议必需保持不变；`check_permissions` 为信息性权限面（非门禁），但受 30s TTL/串行队列影响首轮约 +1s，调整调用顺序不减少总等待、延长 TTL 会延长高完整性变化后的权限面陈旧期，均需产品语义决策，本轮不盲改；`lazy start_session` 因默认 `cursorTheme:'cua.default'` 与 apply 即下发主题/config.plumbing B9/首动作零延迟契约耦合，且空闲成本约 27MB/30 线程，收益未超过契约变更风险，继续延后并记录。
- **边界 5/6 文档与基线卫生**：`docs/STRUCTURE-REVIEW.md` 新增 §13（边界清理与延后决策）；`tests/docs.facts.json` `lastVerified` 2026-12-28→`2026-12-29`；`docs/TESTING.md` 同步 H5/C5/G4/RS11/D 检查覆盖；TOOLS/PTC/ERRORS/CONFIGURATION/SECURITY/ARCHITECTURE/RUNTIME-PIPELINE 已同步。
- 检查：离线 `npm test` exit 0（**42 套 / 1512 项 / 0 失败**）；`npm run check` exit 0（语法 **125/125**、docs:check 16、tasks 907）；`npm pack --dry-run --json` **131 文件**；`git diff --check` 通过。临时探针/测试报告复核后按精确文件名删除；未改用户 `~/.dsh`/web profile，未 tag/npm publish/部署。


## 102. 2026-12-29 中间代表版本驱动兼容（默认驱动仍 0.52.13）

- 范围：按“中间代表性版本也兼容、暂不变默认驱动”决策，补齐 0.53–0.87 代表版本能力边界并真机 canary；默认驱动保持 0.52.13（安装 daemon PID 43988 未覆盖），工具面 25/配置键 39/schema/默认值不变；本轮未 commit/push。
- **能力边界结论（源码 + 真机）**：
  - `0.53.1` / `0.70.0` / `0.77.0`：旧工具面（`hotkey/move_cursor/zoom/verify_state/set_agent_cursor_theme` 可用），MCP 并发 `tools/call` 按 id 配对可用（0.77.0 实测不串行 12/12）。0.78 源码无 `A call is in progress`，0.79.0 `live/transport.rs` 新增该 busy 门禁 → `serializeMcp` 阈值 **0.79.0**（不是 0.87/0.86；0.85.0 未串行实测 `ax_full` 与 5 个 PTC 用例失败，串行后 12/12）。
  - `0.79.0–0.85.x`：旧工具面 + MCP 必须串行；0.85.0 前台 `type_text` 在目标原本非前台时激活丢首字符（WPF 实测 `BG-OK` → `-OKaSEED`，修复前 2/3），`typeTextPreflight` 阈值 **0.85.0**（`cuaDeliver` 先 `bring_to_front` 再输入），修复后 3/3。
  - `0.86.0`：breaking 整合工具面（0.86 源码 `removed_tool_docs_test.rs` / `os_backend/schema.rs`）：移除 `hotkey/move_cursor/zoom/set_agent_cursor_theme`、`right_click/double_click` 等旧工具；`press_key` 已带 `modifiers`；无 `hover`（0.87 才加）；`verify_state` 仍在；`get_window_state` 尚无 `screenshot_format`（传入判 unknown argument）。插件按 0.86 边界处理：MCP 串行（0.79+）、`hotkey→press_key+modifiers`、本地裁剪 zoom 不传 `screenshot_format`、`type_text` 预激活（0.85+）、`verify_state` 走驱动、跳过 `set_agent_cursor_theme`、`computer_hover` 返回明确 `[hover_unavailable]` 且 `glideCursor` 跳过装饰移动。
  - `0.87.0`：新增 `hover`、移除 `verify_state`、新增 `screenshot_format`；`v087` 组（`hoverTool/screenshotFormatArg=true`、`verifyStateTool=false`、回执归一化/预激活）保持，默认仍不变。
- **代码改动**：
  - `lib/driver/capabilities.js`：新增 `hoverTool`（0.87+）、`cursorThemeTool`（<0.86 true）、`typeTextPreflight`（0.85+）、`screenshotFormatArg`（0.87+）；`serializeMcp` 阈值改为 0.79+；`hotkeyTool/moveCursorTool/zoomTool/cursorThemeTool` 在 0.86+ 置 false；`mapToolRequest` 改按 `hotkeyTool===false` 映射 `hotkey→press_key(modifiers)`、按 `hoverTool===true` 映射 `move_cursor→hover`（0.86 的 `move_cursor` 不映射到不存在的 hover）。
  - `lib/index.js`：apply 的主题下发在能力探测后跳过 `cursorThemeTool===false`（0.86+ 不再每次 apply 发一次必败的 `set_agent_cursor_theme`）；`config.plumbing` B9 仍通过。
  - `lib/human.js`：`glideCursor` 在无 `move_cursor` 且无 `hover`（0.86）时直接跳过装饰移动。
  - `lib/ops.js`：`hover` 在 0.86 返回 `[hover_unavailable]`（提示改用 click 或升级 0.87+）；`ensureCaptureContext` 仅 `hoverTool` 时调用；另修复既有 payload 缺陷：有精确 `pid/window_id` 时只传 `target`（不再与 `scope` 混用；0.52/0.70/0.85 驱动此前会拒绝 `target cannot be combined with legacy scope, pid, or window_id fields`），该修复同时惠及默认 0.52.13。
  - `lib/cua.js`：`foregroundInputPreflight` 改读 `caps.typeTextPreflight`（0.85+）。
  - `lib/observe.js`：本地裁剪 `screen_zoom` 仅 `screenshotFormatArg===true` 时传 `screenshot_format:"png"`（0.86 不传）。
  - 测试：`tests/driver.capabilities.mjs` C5 并入 0.53.1/0.70/0.77/0.79/0.85/0.86/0.87 能力断言与 hotkey/move_cursor 映射；`tests/tools.smoke.mjs` F1 改为断言精确窗口只传 target 不混用 scope；`tests/delivery-chain.smoke.mjs` caps87 加 `typeTextPreflight`（计数保持 42 套 / 1512 项）。
- **真机隔离 canary（各版本独立 zip + SHA-256 校验 + 独立 daemon/pipe；临时目录 `%TEMP%/cua-driver-compat-20261229`，结束后全部停止/删除）**：
  - `0.53.1`（sha256 `77d218ca...32b9db`，daemon PID 74948，pipe `\\.\pipe\cua-driver-0531-compat`）：`probe-plugin-perf --profiles default --rounds 1` **12/12 PASS**（cleanupFailures=0）；verify/hover/hotkey 烟测通过。
  - `0.70.0`（sha256 `e3fdf2ad...e737e9`，PID 34556，pipe `cua-driver-0700-compat`）：`default` 1 轮 **12/12 PASS**；verify/hover/hotkey 烟测通过。
  - `0.77.0`（sha256 `f5ccabec...3ff68f1`，PID 81564，pipe `cua-driver-0770-compat`）：不串行 `default` 1 轮 **12/12 PASS**；verify/hover/hotkey 烟测通过（确认 0.79 才是串行边界）。
  - `0.85.0`（sha256 `1e351a02...d39a13bc`，PID 6576，pipe `cua-driver-0850-compat`）：串行 + 预激活后 `default` 1 轮 **12/12 PASS**、`background_text` **3/3 PASS**、`verify-runtime` **18/18 PASS**（驱动原生 zoom 路径）、verify/hover/hotkey 烟测通过。
  - `0.86.0`（sha256 `26f2ff7e...371a87f1`，PID 42500，pipe `cua-driver-086-compat`）：修复后 `default` 1 轮 **12/12 PASS**、`background_text` **3/3 PASS**、`verify-runtime` **18/18 PASS**（本地流式裁剪 `screen_zoom`）、`probe-from-zoom` marker clicked、verify 走驱动 **satisfied**、`computer_key ctrl+a` 成功、click 命中 `clicks=1`、`computer_hover` 返回 `[hover_unavailable]`。
  - `0.87.0`（sha256 `bb884812...29194d`，PID 69336，pipe `cua-driver-087-compat`）：改动后回归 `default` 1 轮 **12/12 PASS**（cleanupFailures=0）；verify satisfied、hover/ctrl+a 烟测通过（此前 §101 完整 3 轮 72/72 仍为全量记录）。
  - 清理：逐版本 `stop --expected-pid` 停止 daemon，删除临时目录；确认仅安装的 0.52.13（PID 43988）仍在运行，无残留 fixture/sidecar；临时报告按精确文件名清理。
- 边界：0.53–0.85 的每个补丁版未逐一真机覆盖（按能力阈值与 0.53.1/0.70/0.77/0.85/0.86/0.87 代表版本覆盖）；0.86 无 hover 为上游移除后尚未新增（显式不可用，不静默失败）；默认驱动仍 0.52.13，未切换 0.87；未跑各中间版本的全量 oracle/L1/L2。
- 检查：离线 `npm test` exit 0（**42 套 / 1512 项 / 0 失败**）；`npm run check` exit 0（语法 **125/125**、docs:check 16、tasks 907）；`npm pack --dry-run --json` **131 文件**；`git diff --check` 通过。


## 103. 2026-12-29 未逐版实测版本“理论支持”声明与代表版本综合评估

- 决策：不再逐补丁版下载/启动驱动做真机 canary；兼容区间内未逐一真机测试的中间/补丁版本，按 `lib/driver/capabilities.js` 版本阈值与已实测代表版本行为声明**理论支持（theoretical support）**，不宣称逐版实测、不承诺逐版真机验证；出现版本偏差时按新边界补代表版本与阈值。已实测代表版本清单保持 0.23.2、0.52.13（默认基线）、0.53.1、0.70.0、0.77.0、0.85.0、0.86.0、0.87.0（§102）。
- 文档同步：`docs/COMPATIBILITY.md` 支持级别新增“理论支持”、总矩阵新增“未逐个实测的中间/补丁版本”行、§8 风险条目改为理论支持声明；`docs/DRIVER-SDK.md` 状态行同步；默认驱动仍 0.52.13，工具面 25 / 配置键 39 / schema / 默认值不变；本轮未改代码、未 commit/push。
- 代表版本综合评估（基于 §97–§102 真机记录，非逐项同基准计时 benchmark）：
  - **0.87.0 综合最好**：插件可用能力最完整（`hover`、`screenshot_format`、`flatWindow`/`modern` profile、新版坐标/回执归一化、本地 `verify_state` 只读等价），验证覆盖最深（3 轮 72/72、`verify-runtime` 18/18、`safety` 13/13），`ptc_paste` 剪贴板争用已用 400ms 有界沉降缓解（非 0.87 独有）；代价是本地 verify 在异常/超限时保守 unknown、MCP 需串行；未跑完整 oracle 41/L1/L2/真实应用/真实模型，且仍非默认。
  - **0.85.0 是旧完整工具面一代最佳**：保留原生 `hotkey/move_cursor/zoom/verify_state/set_agent_cursor_theme`，插件已适配 0.79+ 串行与 0.85+ `type_text` 预激活；`default` 12/12、`verify-runtime` 18/18、`background_text` 3/3，无 0.86 的 hover 缺口；适合需要原生 verify/zoom 且不引入 0.87 本地等价与新工具面的场景。
  - **0.86.0 不建议作为目标版本**：过渡工具面已移除 `move_cursor`/`hotkey`/`zoom`/主题工具且尚无 `hover`，`computer_hover` 只能明确 `[hover_unavailable]`；仅保留兼容。
  - **0.53.1/0.70.0/0.77.0 仅兼容价值**：旧工具面、无 0.79+ 串行门禁（0.77 实测不串行 12/12）但年代较早、本轮只有 default 12/12 + 三项烟测，未复跑 verify-runtime/safety/全矩阵；除非已有环境锁定，否则无优先理由选用。
  - **0.52.13（默认）**：保持默认基线与最完整历史证据，但工具面较旧，不再新增功能；hover payload 修复同时惠及该版本（§102）。
- 检查：`node tests/docs.check.mjs` 通过（16 项）；`git diff --check` 通过。


## 104. 2026-12-29 0.87 升默认门禁暴露的本地 verify_state 语义缺口：可选 null 字段与 untrusted_source

- 背景：在 0.87.0 隔离 daemon 上运行升默认门禁 `evals/release-live.mjs` 首轮 **78/81**（runtime 18/18、features 17/17、safety 13/13、notepad 30/33），3 处失败均为 `notepad` 的 `verify(自输入文本=不可信证据)`：本地 verify 返回 `unknown(invalid_predicate)`，期望 `/untrusted/`；同时该检查暴露本地 verify 对 0.52 `verify_state` 的两项语义缺口。
- 0.52.13 语义校准（安装驱动 PID 43988 + 当前 Notepad `LIVE-E2E-232195.txt` 窗口只读 raw `verify_state`；不改产品外状态、不打断桌面）：
  - `element {selector:{role:"Button",label_contains:"关闭标签页"}, exists:true, enabled:true, selected:null, value_equals:null}` → **satisfied**（可选字段 `null` 按缺省处理；`Text`/`TabItem` 同样 satisfied）。
  - `selector {role:"Document"}` → `unknown(untrusted_source)`，observed `{"matches":1}`；本地化 `role:"文档"` 与不存在的 `role:"Edit"` 在含不可信区域的窗口 → `unknown(untrusted_source)`，observed `{"contains_untrusted_region":true,"elements_complete":false,"matches":0}`；可信 `Button`/`Text` 匹配仍 satisfied。
  - 结论：驱动 `verify_state` 只把 trusted element 作为证据，文档正文（Document/TextArea）属于不可信区域，不能作为自输入文本的验证证据；`null` 可选字段等价于未提供。
- 修复（`lib/verifyLocal.js`）：
  - `presentKeys` 过滤 `undefined`/`null`（顶层/window/bounds/element/selector 一致，字段读取用 `!= null` 归一为 `undefined`，`bounds.tolerance_px:null` 按默认 0）；对齐驱动 Option 反序列化。
  - `isUntrustedElement` 识别 canonical `document` 与 `isDocumentRole`（Document/AXTextArea/TextArea）；`evaluateLocalElement` 先分 matches/trustedMatches：命中不可信元素 → `unknown(untrusted_source)` + `{"matches":N}`；窗口存在不可信元素但无可信匹配（缺失无法证明）→ `unknown(untrusted_source)` + `{"contains_untrusted_region":true,"elements_complete":false,"matches":0}`；既无命中也无不可信区域才 `unknown(observation_unavailable)`；可信匹配仍按 enabled/value_equals/selected 三态求值（unsupported 语义不变）。
- 离线守门：`tests/tools.smoke.mjs` stub 增加 `CUA_OPS_MODE=local-untrusted` Document 元素；B1/B4 并入断言（null 可选字段 satisfied；`文档` selector / `Document` / 不可信窗口无匹配 → `untrusted_source`；可信 Button 仍 satisfied；计数保持 42 套 / 1512 项）。`node tests/tools.smoke.mjs` 通过；`npm test` exit 0（2026-12-29 在本轮工作树复跑）。文档同步 `docs/TOOLS.md`、`docs/DRIVER-SDK.md`、`docs/RUNTIME-PIPELINE.md`、`docs/TESTING.md`。
- 0.87 复核：`evals/release-live.mjs` 重跑 **81/81**（runtime 18/18、features 17/17、safety 13/13、notepad 33/33；报告 `%TEMP%/canary087-default-release-live-r2.json`）；3 次 `verify(自输入文本=不可信证据)` 均返回 `status=unknown reason=untrusted_source`。Notepad 残留测试标签按精确 PID 的 `CloseMainWindow()` 关闭（未按进程名杀），隔离 daemon PID 36520 保持运行供后续门禁（§105）。


## 105. 2026-12-29 cua-driver 0.87.0 升默认：隔离门禁、本机安装切换与最终校验

- 范围/决策：按用户“0.87.0 可考虑作为默认”与“先跑门禁再切默认”的选择，先在**不触碰本机 0.52.13 安装/daemon（PID 43988）**的前提下，用隔离 0.87.0 daemon 完成剩余门禁；全部通过后再同步文档默认基线并把本机 `packages/current` 切到 0.87.0。工具面 25 / 配置键 39 / schema / 默认值不变；未改用户 `~/.dsh`/web profile；本轮未 commit/push/tag/npm publish/部署。
- 隔离 0.87.0 环境：下载官方 `cua-driver-rs-0.87.0-windows-x86_64.zip` 到 `%TEMP%/cua-driver-087-default-20261229`，SHA-256 `bb8848127a1712ce7dba7a259a274a4aa01d6d0bcec3b62d6ab1cd298b29194d` 与 checksums 一致；解压后启动独立 daemon PID 36520，socket `\\.\pipe\cua-driver-087-default-test`（`--pid-file` 同临时目录）；插件进程注入 `CUA_DRIVER_BIN`/`CUA_DRIVER_SOCKET`。期间本机 0.52.13（PID 43988）保持运行。
- **隔离 0.87.0 门禁结果（当前工作树）**：
  - `evals/release-live.mjs`：**81/81 PASS**（runtime 18/18、features 17/17、safety 13/13、notepad 33/33；报告 `%TEMP%/canary087-default-release-live-r2.json`）；首轮 78/81 的本地 verify 语义缺口与修复见 §104；Notepad 残留测试标签按精确 PID 的 `CloseMainWindow()` 关闭（未按进程名杀）。
  - CLI `CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs`（注入隔离 0.87）：**18/18 PASS**（只读 T3 Code 窗口；显式 `--socket`）。
  - 全量 oracle `node evals/verify-oracles.mjs`：**40/41 PASS + t13 SKIP**（S1 10/10、S2 5/5、S3 25/26 + 1 SKIP、S4 16/17 + 1 SKIP；0 FAIL/ENV/dirty；日志 `evals/verify-runs/2026-12-29T03-39-50`）。首次全量 38/41 + 3 ENV：p01（Chrome 冷启动新窗未在 20s 内出现）、t11（Paint 首次形状菜单未就绪）、t13（网络 TLS 暂时中断）；随后单跑 p01/t11 均 PASS、t13 SKIP，再全量重跑得到上述干净结果。oracle 的 setup/simulate/oracle 为 PowerShell/任务脚本 + 真实应用（不经插件/驱动），这些波动为环境因素、非 0.87 差异；全量约 16 分钟。
  - 官方对比 L1 `node evals/probe-cu-compare.mjs --cases all --arms official,plugin --rounds 3`（插件臂注入隔离 0.87.0；官方臂沿用当时官方 CUA 运行时）：插件 **17/17 用例（51/51 轮）PASS**（capabilities/discovery/ax_full/ax_diff/screenshot/element_actions/background_text/background_click/system_input/input_gap/coordinate_click/scroll/drag/select_text/paste/show_activate/error_semantics）；官方臂 **10/17 用例（30/51 轮）PASS**，失败为 `background_click` WPF 已知限制与 T3 Code 前台锁/`FOREGROUND_DENIED`（system_input/input_gap/coordinate_click/scroll/drag/paste）；fixtures `closed=108 forced=0`、clipboard 恢复全部成功；报告 `%TEMP%/canary087-default-l1.json`。
  - 真实模型 L2 `node evals/probe-cu-compare-model.mjs --tasks form,scroll,visual --arms official,plugin --rounds 3 --timeout-min 6`（dsh 0.4.0-rc.1；路由 `opencode-go/deepseek-v4.1-flash`；key 仅运行时从本地 ZCode `provider_config.json` 读入子进程 env，未打印/未落盘；插件臂注入隔离 0.87.0）：**双臂各 9/9 PASS**（插件中位 wall form 28.8s / scroll 57.6s / visual 56.2s；官方 103.3s / 135.8s / 99.9s；无 ENV/FAIL；fixtures 全关；报告 `%TEMP%/canary087-default-l2.json`）。未跑综合任务 workflow/formflow/dualwin 与真实应用完整套件。
  - 离线：`npm test` exit 0（42 套 / 1512 项 / 0 失败）；`npm run check` exit 0（语法 125/125、docs:check 16、tasks 907）；`git diff --check` 通过；`npm pack --dry-run --json` 131 文件。
- **本机默认安装切换**：
  - 复制 0.87.0 zip 解压内容到 `~/.cua-driver/packages/releases/0.87.0-x86_64-pc-windows-msvc`（7 个文件：`cua-driver.exe` sha256 `4b90fd6b...4f9d57`、`cua-driver-uia.exe`、`cua_driver_sdk.dll`、`cua_driver_node_runtime.node`、`cua_driver_abi.h`、LICENSE、THIRD_PARTY_NOTICES.md）；保留 `releases/0.52.13-x86_64-pc-windows-msvc` 与 `releases/0.23.2-x86_64-pc-windows-msvc` 不可变。
  - 停止旧 daemon：0.52.13 `stop --expected-pid 43988`（确认进程退出、`status` 为 not running）；`packages/current` junction 由 `releases/0.52.13-x86_64-pc-windows-msvc` 重指到 `releases/0.87.0-x86_64-pc-windows-msvc`（`cmd /c mklink /J`；`%LOCALAPPDATA%/Programs/Cua/cua-driver/bin` junction 仍指向 `packages/current`，PATH/autostart 自动生效）。
  - 启动与状态：`cua-driver autostart kick` 启动默认 daemon **PID 79056**，socket `\\.\pipe\cua-driver`；`cua-driver --version` **0.87.0**；`cua-driver status` running / permission mode standard；`cua-driver doctor` exit 0（binary/install dir/交互会话/UI Automation/EnumWindows 等 ok；existing-profile grant 未授予、remote debugging off 属信息项；doctor 提示上游 0.88.0 可用，未升级，保持 0.87.0 默认）。
  - 安装后默认路径验证（无 `CUA_DRIVER_BIN`/`CUA_DRIVER_SOCKET` 注入）：`node verify-runtime.mjs`（MCP）**18/18 PASS**；`CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` **18/18 PASS**；`probe-plugin-perf --profiles default,ablation --rounds 3` **72/72 PASS**（default 21/21、default-ptc 15/15、ablation 36/36；`cleanupFailures=0`、`clipboardRestoreFailures=0`；报告 `%TEMP%/canary087-default-installed-perf.json`；plugin 中位：default `ax_full` 868ms、`background_text` 2019.7ms、`coordinate_click` 1293.9ms；`ptc_paste` default-ptc 2987.7ms / ablation 2735.5ms）。
  - 回退（未执行，仅记录）：`stop --expected-pid 79056` → `packages/current` junction 指回 `releases/0.52.13-x86_64-pc-windows-msvc` → `autostart kick`；0.52.13 保持为受支持兼容/回退基线。
- 文档同步：README/INSTALL/COMPATIBILITY/DRIVER-SDK/MAINTAINING/WINDOWS/STRUCTURE-REVIEW/VERIFICATION/TESTING/TOOLS/RUNTIME-PIPELINE 默认基线更新为 0.87.0（0.52.13 兼容基线）；兼容区间未逐版实测版本保留理论支持声明（§103）。临时隔离 daemon 已停止，临时下载/解压目录 `%TEMP%/cua-driver-087-default-20261229` 与临时报告已清理；未改用户 `~/.dsh`/web profile。


## 106. 2026-12-29 M1 测试真值与分层门禁：Notepad 自清理、ENV/FAIL/退出码、gate-core 与并行离线

- 范围：按 [docs/research/07-implementation-plan.md](research/07-implementation-plan.md) 执行 M0/M1（测试基础设施与门禁分层；未改产品 `lib/` 行为、25 工具、39 顶层配置键、默认驱动 0.87.0/0.52.13 兼容；未触碰用户 `~/.dsh`/web profile；未 commit/push/tag/publish）。
- **代码/测试基础设施改动**：
  - `evals/lib/release-phases/notepad.mjs`：记录启动前 Notepad PID 集合；只关闭**本次新启动 PID** 的顶层窗口（UIA `WindowPattern.Close`，保存确认仅对本次测试新进程点击“不保存/Don't save”），清理后核对剩余窗口/进程；复用用户既有进程时记录 `residual/ok=false/dirty` 且不杀；`DSH_POWERSHELL/S4_POWERSHELL` 回退 `powershell.exe`；角色匹配补 `Document`。`printNotepadSummary`/残留提示同步。
  - PowerShell 错误真值：131 个 setup/cleanup/simulate/oracle 脚本的**顶层 catch** 把 `-EnvError $_.Exception.Message` 改为普通 FAIL（`evals/cleanup/x1.ps1` 单行 catch 同步）；保留显式环境预检（`t13` 网络 preflight 与 `t04/t21` 的 `uia:` 分支）为 ENV；`evals/lib/common.ps1` `Out-Finish` 增加可选 `-EnvKind` 字段。全部 `evals/**/*.ps1` 经 PowerShell `[Parser]::ParseFile` 解析通过。
  - `evals/verify-oracles.mjs`：新增 `--strict-env`（仅未解决 ENV 时退出 2）、`--resume <summary.json>`（任务脚本/共享 helper/变体 hash 校验；仅复用 PASS 且 cleanup 干净任务）、ENV 单任务自动重试 1 次（先确认 cleanupOk && !cleanupDirty；记录 `attempts/envRetries/firstFailure`，重试通过保留 `envRetry` 与 notes，不隐藏）、`envKind`/`envBlocked` 仅由脚本结构化 ENV 或 runner 级 TIMEOUT/SPAWN_ERR 决定（删除关键词正则二次归类）；普通异常为 FAIL；summary 增加 `strictEnv/resume/envRetries/taskFingerprints`。`writeStep` 追加 attempt 后缀避免覆盖。
  - `evals/probe-cu-compare.mjs`：`--strict`（FAIL→1、仅 ENV→2）；`FOREGROUND_DENIED/Windows refused foreground access` 归 `ENV(foreground_lock)`（含各 case 后处理与 show_activate）；官方 WPF `background_click` 未命中 clicks=0 标 `KNOWN_LIMITATION`（不计 FAIL、不计 PASS）；`combineVerdicts` FAIL > ENV > KNOWN_LIMITATION > PASS，不再吞 ENV；summary 增加 fail/env/knownLimitation。
  - `evals/probe-cu-compare-model.mjs`：`--strict`（FAIL→1，仅 ENV 或 MODEL_TIMEOUT→2）；`TIMEOUT` 改为 `MODEL_TIMEOUT` 独立类别（不伪装 ENV）；`modelEnv` 仅在无 finalText 且无 tool 结果时匹配，`daemonDown` 不扫描 toolErrors 文本；`report.env` 数组化、新增 `report.timeouts`；`passWithToolErrors` 计数；summary 增加 timeout/passWithToolErrors。
  - `evals/probe-plugin-perf.mjs` + `evals/lib/cu-compare-fixture.mjs`：`--strict-env`；已知环境白名单 `classifyEnvKind`（`text_delivery_stalled`/`fixture_startup`/`driver_timeout`/`driver_daemon`/`foreground_lock`/`driver_not_ready`）→ ENV（保留 rawVerdict/error，strict 下仍非零）；默认保持非 PASS 退出 1 兼容；输出 p95（`summarizeTimes` 新增 `p95Ms`）、每用例 env 计数。
  - `evals/lib/host-probe.mjs`：超时改为 `taskkill /PID <pid> /T /F` 回收子进程树（失败才回退 child.kill）。
  - 新增 `evals/lib/gate-core.mjs`（16 条 gate-core：`sec01–04,t01,t05,t11,t14,t15,t16,t18,t20,p01,combo01,w01,a11y01`；hotspot 覆盖校验 + `NIGHTLY_ONLY_HOTSPOTS` 显式声明 recovery/background-input/windows-specific；`validateGateCore`）、`evals/lib/desktop-lock.mjs`（`%TEMP%/dsh-desktop-eval.lock` 独占文件锁，pid/startTime/token/heartbeat/过期清理）、`evals/gate.mjs`（`--tier pr|merge|nightly --day A|B|C|release`、`--validate-manifest`、`--dry-run`、`--out`；真机预检 driver/daemon/无 Notepad、桌面锁、streaming 子步骤、退出码 0/1/2、统一 JSON 报告）、`tests/run-suites.mjs`（并行离线套件默认并发 4，独立进程/超时/tree kill；`package.json` 新增 `test:parallel` 与 `gate:*` scripts；`check` 串接 `gate:validate`）；`package.json files` 将 `docs/research/` 排除出 npm 包（`docs/` + `!docs/research/`，pack 保持 131）；`.github/workflows/ci.yml`/`windows-selfhosted.yml` 补 npm cache、改用 `npm run test:parallel`、移除 `verify-runtime` exit 2 静默转 notice；`tests/eval-safety.mjs` ES54 并入静态守门（Notepad cleanup、外 catch 无 EnvError、strict probes、gate manifest；断言计数保持 106）。
- **实际运行结果（2026-12-29，当前工作树；默认 0.87.0 / 0.52.13 兼容基线未变）**：
  - `node evals/release-live.mjs --phases notepad --rounds 1`：**13/13 PASS**；随后全量 `evals/release-live.mjs`：**81/81 PASS**（runtime 18/18、features 17/17、safety 13/13、notepad 33/33；`cleanup（关闭本次测试启动的 Notepad）`，`newPids=... closed=2 dismissed=0`，任务结束 `tasklist` 无 Notepad 残留）。
  - `node evals/verify-oracles.mjs --tasks sec01 --strict-env`：**PASS**（attempts=1）；同 summary `--resume` 重跑：`PASS (resumed; cleanup=true)`。
  - `node evals/gate.mjs --validate-manifest`：**PASS（16 条，hotspots=12）**。
  - `node evals/gate.mjs --tier pr --out %TEMP%/gate-pr-m1.json`：**PASS** 5 步、**26874ms**（check syntax 12s / docs <1s / tasks 校验 907 + gate manifest / 离线并行 42/42 11.5s / pack `entryCount=131 expected=131`）。
  - `node evals/gate.mjs --tier merge --out %TEMP%/gate-merge-m1.json`（专用桌面锁/预检通过）：**PASS** 10 步、**664014ms（11.07 min）**、0 FAIL/0 ENV；分步：check:syntax 12s、docs 0.7s、tasks 0.2s、离线 42/42 13.4s、**release-live 81/81 35.5s**、CLI `verify-runtime` **18/18** 5.6s、**gate-core oracle 16/16 PASS 433.6s**（全部 attempts=1，无 ENV/FAIL/dirty；后接 oracle TabState backup 正常，无人工关 Notepad）、**perf default 12/12 PASS 89.5s**、**perf sensitive 9/9 PASS 68.1s**（`background_text` 3/3、`ptc_typeText` 3/3、`ptc_paste` 3/3，cleanup/clipboard restore 全 0 失败）、pack 131；报告 `%TEMP%/gate-merge-m1.json`。当前 merge 耗时略高于 8–11 min 目标（oracle gate-core 7.2 min 为大头），M2 oracle 批处理/惰性加载与 perf fixture reset 待做。
  - 定向 smoke：`probe-cu-compare --cases capabilities --arms plugin --rounds 1 --strict` **1/1 PASS exit 0**；`probe-plugin-perf --profiles default --cases ax_full --rounds 1 --strict-env` **1/1 PASS exit 0**，p95 输出正常。
  - 静态：`node tests/eval-safety.mjs` 全部通过（含 ES54）；`tests/run-suites.mjs` 42/42；`node tests/docs.check.mjs` 16/16；PowerShell parser 全部 `evals/**/*.ps1` 通过。
- **环境/瞬时记录（如实保留）**：Notepad 自清理首版曾因 PowerShell 只读自动变量 `$pid` 报错（已改 `$wpid` 并复测 13/13）；一次 `--phases notepad` 复跑遇到 `cua-driver mcp not ready` / `app_launch timeout 30000ms` 瞬时后重跑通过（daemon 79056 随后 `verify-runtime` 18/18，非 0.87 语义差异）；未重跑全量 41 oracle / 全量 L1 官方对比 / L2 真实模型（M1 范围外，按 §105 记录 + 后续 nightly）。
- **边界**：产品 `lib/` 未改（本次仅测试/工具/门禁/CI/文档）；`docs/research/` 研究文档为未提交工作树文件、不进入 npm 包；临时 gate/perf/release-live 报告与日志在复核后清理；正式发布仍需另行授权。


## 107. 2026-12-29 M2（部分）提速与快赢：oracle 惰性加载/批处理/二次 oracle 抽样 + CU 权限软超时/verifyLocal 快路径/wait_for 自适应

- 范围：继续执行 [docs/research/07-implementation-plan.md](research/07-implementation-plan.md) M2 的低风险项；不改工具面（25）/配置键（39）/默认值/安全语义/默认驱动（0.87.0）；未触碰用户 `~/.dsh`/web profile；未 commit/push/tag/publish。
- **oracle 提速（B1，不改结果口径）**：
  - `evals/lib/common.ps1`：按 `$Script:S4TaskId` 惰性加载 `image.ps1`（S4ImageMask C#）/`office.ps1`/`sentinel.ps1`/`security-fixture.ps1`（未知/空 task id 回退全部加载，兼容探针/CLI）；本机测 `S4_TASK=t01` 加载 common 750ms（无 S4ImageMask）vs `t11` 909ms（含编译）。
  - 新增 `evals/lib/verify-batch-host.ps1`：在单个 PowerShell 进程内用 `& <script> <taskId>` 顺序执行单任务内 oracle 步骤（`oracle-empty → simulate → oracle-pass → oracle-pass-2`），保持每个子脚本自己的 `exit`/JSON 回执（`exit` 在 `&` 调用下只结束子脚本并设置 `$LASTEXITCODE`，已单独实验验证）；`stopOnEnv` 在 exit 2 时停止后续步骤；host 输出 `__STEP_BEGIN__/__STEP_END__|code|ms/__BATCH_ENV_STOP__/__BATCH_DONE__` 标记，Node 解析为每步 stdout/code/dur。`evals/verify-oracles.mjs` 把 setup 保持单独进程、cleanup-initial/final 保持原逻辑，内层步骤默认批处理（`--no-batch` 回退逐进程），外层超时仍 `taskkill /T /F`；`writeStep`/summary 保持每步 JSON 与 attempt 后缀；`taskFingerprint` 增加 `lib/verify-batch-host.ps1`。
  - `oracle-pass-2` 默认仅对产物/状态敏感任务与安全四类（`t11,t12,t14,t17,t18,combo01,combo02,w01,w02,a11y01,sec01,sec02,sec03,sec04`，14 条）执行；其余任务记 `pass2Skipped=true`、`simRepeat=null`、日志 `repeat=skip` 并在 notes 注明 `--full-pass2` 可强制全量（AC2 的 cleanup/setup/empty/simulate/pass 不降级）。
  - **独立 gate-core 复跑**（`node evals/verify-oracles.mjs --tasks sec01,sec02,sec03,sec04,t01,t05,t11,t14,t15,t16,t18,t20,p01,combo01,w01,a11y01 --strict-env`，日志 `evals/verify-runs/2026-12-29T06-49-57`）：**16/16 PASS**（S1 2/2、S2 2/2、S3 12/12、S4 10/10；0 FAIL/0 ENV/0 dirty；非敏感 `repeat=skip`、14 敏感 `repeat=true`），耗时 **约 317s（5.3 min）**，较 M1 同批 433.6s **减少约 116s（−27%）**。批处理与惰性加载未改变各任务 setup/empty/simulate/oracle 结果。
- **CU 快赢（C1/C2 部分）**：
  - `lib/observe.js` `driverAccess()`：`check_permissions` 使用 `{ timeoutMs: 2000, noResetOnTimeout: true }`；超时返回 null、不写 30s 缓存，下次重试；不误报权限。
  - `lib/driver/transport.js`：MCP `request()` 支持 `noResetOnTimeout`；**非 serialize（<0.79，如 0.52.13）**信息性只读探测超时只放弃本次等待、保留 child/并发；**serialize（0.79+，含 0.87）**下强制忽略软超时（超时 reset child，避免 daemon 仍处理旧请求导致下一请求 `A turn is in progress`），且 `enqueueRequest` 队首检查 `!child || !ready` 时重新 `startChild()`，避免排队请求在 reset 后收到 `mcp not ready`。该缺陷由 gate 复跑实际暴露（`release-live` 首轮 runtime 16/18）并修复：修复后 `release-live` **81/81 PASS**。
  - `lib/verifyLocal.js`：0.87 本地 verify 增加元素谓词快路径：pid 已知且全部为 element 谓词时直接 `get_window_state`（`list_windows` 省 1 次），成功即窗口存在并求值；取树失败/混合 window 谓词/缺少 pid 回退原 `list_windows` 路径，逐字段保持 satisfied/unsatisfied/unknown/observation_unavailable/untrusted_source 语义。
  - `lib/ops.js` `waitFor`：每轮 `await sleep(Math.max(pollMs, 上次 verifyOnce 耗时))`，避免 0.87 串行 MCP 队列在慢环境下被轮询塞满（仍不短于 pollMs；C2 立即满足仍 attempts=1）。
  - 测试：`tests/tools.smoke.mjs` B1/B4 并入 fast path 断言（元素谓词只调 `get_window_state` 不调 `list_windows`；`local-get-fail` 回退调用 `list_windows` + 第二次 `get_window_state` 得 unknown observation_unavailable；计数保持 42/1512）；`tests/runtime-state.test.mjs` stub 记录 opts 并断言 `check_permissions` 的 `timeoutMs===2000` 且 `noResetOnTimeout===true`；`tests/driver.transport.mjs` T16 扩展 soft timeout 保留 child 与 serialize 模式超时 reset 后队首重启 child 恢复下一请求（断言计数不变）。
  - 文档：`docs/TOOLS.md`/`docs/DRIVER-SDK.md`/`docs/RUNTIME-PIPELINE.md`/`docs/TESTING.md`/`evals/README.md` 同步快路径、2s 软超时/队列恢复、批处理/pass2 抽样。
- **实际运行（当前工作树；有外部负载波动，全部如实保留）**：
  - `node evals/release-live.mjs --out %TEMP%/test-release-live-m2.json`（修复后）：**81/81 PASS**（runtime 18/18、features 17 项全过、safety 13/13、notepad 33/33；`cleanup（关闭本次测试启动的 Notepad）`，结束时无 Notepad 残留）。
  - `node evals/gate.mjs --tier merge --out %TEMP%/gate-merge-m2b.json`（桌面锁/预检通过）：check:syntax/docs/tasks、离线 42/42（16s）、**release-live 81/81**（52s）、CLI verify-runtime 18/18（7s）、**batched gate-core oracle 16/16 PASS**（353s，attempts=1，无 ENV/FAIL/dirty）、**perf default 12/12 PASS**（104s）、pack 131 全部 PASS；**perf:sensitive-3 为 ENV**：`background_text` r2 返回 `text_delivery_stalled`（被 `classifyEnvKind` 正确标 ENV，strict-env 退出 2；非 FAIL）；总耗时 **707s（11.8 min）**、gate 结果 ENV（0 FAIL/1 ENV）。同期桌面存在 `logioptionsplus_agent`/ProcessLasso/多 msedgewebview2 等高负载进程，多次出现 `list_apps timeout after 30000ms`（隔离重跑 sensitive 也出现 2 次 `list_apps` timeout ENV）；此前 M1 的同一门禁（§106）perf:sensitive 9/9 PASS、总 664s；不能把这些环境超时写成 PASS。
  - 离线定向：`node tests/runtime-state.test.mjs`、`node tests/tools.smoke.mjs`、`node tests/driver.transport.mjs` 全部通过（T16c serialize 超时恢复新增）；`npm run check` 最终复跑通过（语法 125/125、docs:check 16、tasks 907、gate manifest）；`tests/run-suites.mjs` 42/42 通过（并发 4，约 30s，系统负载下）。
- **边界/未做（M2 剩余）**：`oracle` 全量 41/`--full-pass2` 未在本轮重跑；cleanup-initial 跳过、t13/t18 空等自适应、PS 单主机更激进合并、perf fixture reset/延迟改 waitState、L1 常驻 helper/插件臂默认化、C3 PTC 去冗余、C4 密码扫描并行、D 输入所有权 Phase 1a、M3 的 InputCoordinator/`cursorMotion:natural`/PTC A/B 均未实施；merge 门禁在负载下仍约 11–12 min，需继续 B2/B3/C4 优化。临时报告/日志与新增 verify-runs 目录在复核后清理；正式发布仍需另行门禁/授权。

## 108. 2026-12-29 输入所有权提前推进：默认活动准入、前台 CAS/抢占、B1–B3 让出与进程内 real-input lease（Phase 1a/2）

- 范围：按用户要求把“抢操控权/与用户并行使用电脑”提前到 M2 后续之前；不新增工具（25）/顶层配置键（39）/默认驱动（0.87.0）/默认值；不改 `autonomy.systemInput` 授权契约；不绕锁屏/UAC/安全桌面、不装钩子/键盘记录/内核驱动、不使用长时 BlockInput/ClipCursor、不反抢用户前台。
- **纯函数与租约基础设施**：
  - 新增 `lib/activity.js`：自有注入账本（`beginOwnInjection`/`endOwnInjection`/`withOwnInjection`/`isOwnInputRange`，仅时间标量、不存内容；区间求交覆盖 helper 响应延迟）与 `classifyActivity`/`decideForegroundGate`（外部键鼠 `<600ms`→`USER_ACTIVE`；自动 L2/L3 目标不在前台且外部空闲 `<5000ms`→`FOREGROUND_CONTENDED`；安全桌面→`SECURE_DESKTOP`；探针失败/空闲值不可信→`ACTIVITY_UNAVAILABLE`/`ACTIVITY_IDLE_UNKNOWN` 保守拒绝）；`CONTENTION_META` 隐藏 symbol 附 `userPreempted/foregroundBefore/foregroundAfter/foregroundPreempted/realPointerMoved/userActive`。
  - 新增 `lib/inputCoordinator.js`：进程内 `InputLeaseCoordinator`（互斥、有界等待、FIFO 队列、等待超时 `INPUT_LEASE_BUSY`、stop/resume/apply 代次变化以 25ms 轮询取消等待者 `INPUT_LEASE_ABORTED`、TTL/心跳、异常 finally 释放不产生孤儿、统计）；`withRealInputLease`/`runWithLease` 用 `AsyncLocalStorage` 可重入；`realInputLease` 单例。仅协调本进程，不宣称跨进程互斥。
- **接线**：
  - `tools/background-input.ps1`：`InputIdleMs` 无符号差值处理 32 位 tick 回绕，超过 `int.MaxValue` 返回 `-1`（unknown，不再钳成极大空闲 fail-open），临近未来 tick 的 tick race 返回 0；新增只读 `activity` 命令（前台 HWND/PID、输入桌面/secureDesktop、inputIdleMs/inputIdleValid、光标/诊断，不占 driver 串行队列）。`lib/backgroundInput.js` 客户端新增 `activity`、`reset`（apply 硬重置）；新增默认活动探针 `probeDesktopActivity`（记录请求起止区间）；B1–B3 真实输入/移窗路径在租约内先做活动准入（`background_input_user_active`/`[USER_ACTIVE]`、`background_input_activity_unavailable`），B0 消息/控件路径不查活动不受影响；B3 `window_changed_externally` 归类用户抢占（`user_preempted:true`/`[USER_PREEMPTED]`，不还原/不锁存后续输入）。
  - `lib/inputGap.js`：保留 `inputGapMs>0` 等待门禁；新增 `foregroundActivityAdmission`/`probeUserActivity` 默认活动准入（测试可注入探针）。纯后台路径零 spawn；首次真实输入/前台/激活路径懒启动同一 helper 的只读 `activity`（冷启动本机实测约 1516ms，预热后约 4ms/次；空闲 120s 退出）。
  - `lib/cua.js`：显式/强制前台在活动准入后才进入 driver 或前置激活；**准入在所有耗时操作（`cuaDriverCapabilities`/`ensureDriverInfo`/MCP 冷启动）之前执行，且直接强制前台路径在能力探测后再复查一次**（探针发现：若先等待驱动冷启动，刚发生的注入输入会“变老”超过 600ms 阈值而被错误放行；已修复并复验）；`cuaDeliver` 强制前台整段包租约；自动 L2/L3 在策略通过后、租约内复查活动/前台（L1 未验证被拦截保留 `possibly_sent`/`userActive`，L1 明确不可用被拦截返回 `not_sent`）；`cuaCall('bring_to_front')` 直接入口（`computer_activate`/`app_launch(bring_to_front)`/私有拖拽前置）也过活动准入；`cuaCall` 对 `bring_to_front` 与 foreground 输入/真实指针/`hover(real)` 登记自有注入窗口并进入可重入租约（`bring_to_front` 0.87 在前台锁下可能注入输入/刷新 idle，因此必须计入自有账本；自有窗口与探针请求起止区间求交以覆盖 sidecar 响应延迟）；`foreground_changed`/`foreground_restored=false` 不再 L3 重试。
  - `lib/foreground.js`：`bring_to_front` 前由调用方准入，前置返回后发送前复查（目标不再前台/用户活跃/安全桌面/探针不可用 → not_sent，不恢复旧前台）；动作后仅在当前前台仍是代理激活目标且无用户抢占时恢复 `previous_fg_hwnd`（CAS，恢复前再探一次）；用户切走/开始输入时跳过恢复并附 `userPreempted/foregroundBefore/After`；超时/代次异常路径同样走 CAS；driver 抢占（`foreground_changed`）时跳过恢复。
  - `lib/actions.js` + `tools/private-drag.ps1`：私有拖拽整段进租约；`skipActivate` 要求调用方已前置并通过活动/前台复查，helper 不再二次抢焦点；移除 Node 侧无条件二次 `bring_to_front(previous)`；helper CAS 恢复并返回 `foregroundPreempted/foregroundBefore/foregroundAfter`，抢占不锁存；私有拖拽注入登记自有账本；`computer_activate`/`app_launch(bring_to_front)` 对活动拒绝返回 `USER_ACTIVE` 且不调 bring；`hover(real=true)` 在租约内准入；PTC `paste` 的 clipboard_write→沉降→Ctrl+V 在租约内原子执行。
  - `lib/receipt.js`/`lib/classify.js`/`lib/trajectory.js`/`lib/ptc/{protocol,tool-core,tool-interact}.js`：`settleAction` 对 `USER_ACTIVE/FOREGROUND_CONTENDED/SECURE_DESKTOP/ACTIVITY_*` 返回 `ok:false/not_sent/reobserve`；对 `foreground_changed`/`user_preempted` 返回 `[FOREGROUND_PREEMPTED]`/`[USER_PREEMPTED]`（`ok:false`、`actionSent:true`、`dispatchStatus:'possibly_sent'`、`retry:'reobserve'`、`userPreempted:true`、`foregroundChanged:true`）；`ACTION_META`/PTC/trajectory 投影新标量；PTC 映射 `USER_ACTIVE/FOREGROUND_CONTENDED/SECURE_DESKTOP/ACTIVITY_UNAVAILABLE/FOREGROUND_PREEMPTED/USER_PREEMPTED/INPUT_LEASE_BUSY` 与 `INPUT_LEASE_ABORTED→OPERATION_LOCKED`。`lib/tool-defs/actions.js`/`ops.js` 修正虚拟光标与真实输入面文案（默认后台不移动真实鼠标；foreground 才会真实 SendInput/移动指针并受准入约束）。
- **离线测试**（42 套 / **1537** 项，+25；0 失败）：
  - `tests/delivery.foreground.mjs` 新增 F22–F42（23 项）：自有注入账本/延迟区间（含 F23b sidecar 响应延迟）、显式用户活跃 `USER_ACTIVE` 零派发/not_sent/reobserve、L1 unverified 被活动拦截保留 possibly_sent/userActive、L1 不可用被拦截 not_sent、`FOREGROUND_CONTENDED`、目标已在前台正常 L2、动作后用户切窗跳过恢复、恢复前 CAS 跳过、无抢占正常恢复、`foreground_changed`→`FOREGROUND_PREEMPTED`/possibly_sent 不重试及 PTC 细节、`InputLeaseCoordinator` 互斥/超时/释放/排队无交错/可重入/异常释放/等待中止/TTL 心跳/并发串行、两个并发前台 `cuaDeliver` 整段串行。
  - `tests/background-input.test.mjs` I5c/I5d（2 项）：B3 外部移窗不锁存且 `user_preempted:true`；用户活跃时 B1/B2/B3 让出零派发、B0 仍可投递。
  - 合并前已有套件回归：`action-bounds`/`system-input`/`ptc`/`delivery-chain`/`runtime-state`/`trajectory`/`human.click`/`contracts`/`delivery.failures`/`sidecar` 等均通过；`npm run check` 通过（语法 125/125、docs 16、tasks 907、gate manifest 16）。
- **真机运行（本机 Windows 11 / 0.87.0，2026-12-29）**：
  - `node evals/release-live.mjs --out %TEMP%/dsh-input-phase1a-release-live2.json` → **81/81 PASS**（runtime 18/18、features 17 项全过、safety 13/13、notepad 33/33；Notepad cleanup closed=2 dismissed=0）。首次运行 80/81，唯一非 PASS 为 runtime 观察文本 ENV（`selected window returned no AX elements`，瞬时环境），重跑恢复 81/81。
  - `node evals/probe-safety-runtime.mjs` → **13/13 PASS**（密码拒绝、stop/resume、驱动错误结构化与恢复）；`node verify-runtime.mjs` → **18/18 PASS**（MCP+CLI 运行时 18 项）。
  - 最终复核：`node evals/release-live.mjs --out %TEMP%/dsh-input-phase1a-release-live-final.json` → **81/81 PASS**（runtime 18/18、features 17/17、safety 13/13、notepad 33/33；report 路径），与前面 release-live2 结果一致。
  - `node evals/probe-external-input.mjs --rounds 1 --out %TEMP%/dsh-input-phase1a-external-8.json` → **23 PASS / 0 BLOCKED / 1 ENV / 0 FAIL**（单轮 24 项；合成输入只作干扰评测，不是真实用户证据）：`input_gap` 打断 `USER_ACTIVE` 零派发/静默后前台点击成功 1 次/observe 不计 idle/后台不受影响；B0–B3 `desktop_busy` 失败关闭、静默后 B3/B2/B1 成功与还原字段、B0 干扰期间仍投递且不移动光标；`foreground` 严格前置失败 `SYSTEM_INPUT_ACTIVATION_FAILED`/not_sent/reobserve；`default-activity` 注入后 157ms 时 `computer_activate` 返回 `USER_ACTIVE` 且前台未变、前台点击 `USER_ACTIVE`/`actionSent:false`/not_sent/零点击，静默 ≥750ms 后前台点击成功 1 次；多实例隔离/stop 锁存/全局输入锁存/恢复全部通过。唯一 ENV 为 `foreground 目标前置与恢复`：Windows 前台锁拒绝把 fixture B 设为前台（前台保持其他进程），未在真机断言恢复断言；用户中途切窗 CAS 由离线 F29/F30 覆盖，保留专用空桌面会话补跑。
- **环境观察/限制/探针发现**：运行输入探针期间宿主桌面存在另一个活跃的键鼠输入源（连续采样 `inputIdleMs` 多为 0–125ms、光标移动、前台窗口变化，来源为其他进程而非本插件）；部分轮次静默等待超时按 ENV 记录（不冒充 PASS），最终 ext-8 取得若干静默窗口通过 23 项。过程中通过真机探针修正了两处实现缺陷：① 活动准入原先发生在 `cuaDriverCapabilities()`/`ensureDriverInfo` 等耗时驱动初始化之后，冷启动或首次 MCP 握手会把刚发生的输入“等老”超过 600ms 阈值而误放行（ext-5）；已将准入移到这些 await 之前，并在直接强制前台发送前再复查，ext-8 复验 `computer_activate`/前台点击均即时 `USER_ACTIVE` 零派发；② 探针自身在注入与动作间调用一次性 PowerShell `getForegroundWindow/getInputIdleMs`（约 0.7–1s）会制造同样的“变老”假象，已改为热 `activity` 探针读取（仅测试修正）。另修正探针 `errText` 对空 details 输出 `"{}"` 掩盖正常拒绝回执的问题。CAS 用户中途切窗与外部移窗锁存仍由离线 F29/F30 与 `background-input` I5c 覆盖，未在本机真机合成用户切窗复验；冷启动 helper 约 1.5s，之后约 4ms/次；未在本轮重跑 perf 72/CU 对比（输入所有权默认行为改变后需专用静默会话复测）。
- **边界/未做**：不实现跨进程输入 broker（只在本进程内租约）；不新增 `autonomy.focusPolicy` 嵌套配置；未实现 background per-target 锁（不同 Agent 同窗口后台并发仍可能竞争；真实输入面已串行）；私有拖拽中途不按段取消（发送前复查 + helper CAS 恢复，已入队手势不可撤回）；B2/B3 仍为默认 off 实验通道；未开始 M3 的 `cursorMotion: natural`、PTC A/B/L2 夜间调度与 M2 剩余 C3/C4/C5、B2/B3 测试优化；不承诺任何自动化检测规避。

## 109. 2026-12-29 测试真值修正：B3 窗口锚定/拖拽见证与弱 oracle 收紧（三窗口后台夹具 + L1 drag）

- 背景：用户反馈“三个窗口的那个拖动的测试，鼠标经常会乱飘，测试似乎没有正常运行，换句话说就是窗口没有被正确拖动，但还是算过了”。复核定位到两类弱 oracle（测试自身会把异常/未发生动作记为 PASS；产品 B3 行为本身按 helper 内部对齐校验并未改变）：
  - `probe-background-input.mjs` / `probe-external-input.mjs` 的 B3 “window anchored”：使用 `background-input-app.ps1` 的三个 probe 窗口；旧判定只要求回执 `ok && windowRestored && restored(before/after 原位置) && 日志出现 MOUSEDOWN 子串`。未验证 `windowMoved===true`（窗口若已在目标锚点，`moved=false` 也 PASS）、未验证窗口确实移动到预期锚点、未验证点击落在请求客户区坐标 (50,50)、未验证点击瞬间真实光标是否漂移；外部鼠标乱飘或窗口未真正移动仍可能被记为 PASS。
  - `evals/probe-cu-compare.mjs` 的 `drag` 用例：旧 oracle 只要求 `dragCompleted===true`（任何 ≥8px 的 move）且 `dragUp===true`；未验证拖动起点/终点是否落在 Board 预期 20%→80% 区域、是否真的跨越足够距离、是否在 Board 内完成；鼠标乱飘/错误起终点仍可能 PASS。
- 修正（只改测试证据/夹具与 helper 回执见证字段；不改变产品默认值/工具面/配置键）：
  - `tools/background-input.ps1` `WindowClick`：成功/外部移窗回执新增 `anchoredRect`、`clickScreen`、`clickClient`、`cursorBefore`、`cursorAfterClick`、`cursorStable`（PostClick 后立即采样物理光标是否仍在捕获锚点 ±2px）、`originalRect`；`complete`/`warning_code` 语义不变（不把外部光标漂移升级成产品失败/锁存；只供测试拒绝 PASS）。
  - `evals/lib/background-input-app.ps1` `ProbeTouch`：日志改为 `MOUSEDOWN:x,y` / `MOUSEUP:x,y` 并记录 `MOVE:x,y`（WM_MOVE 客户区原点）；PowerShell 夹具为 DPI-unaware 时日志坐标是逻辑像素，探针用 `before.windowRect` 尺寸 / 夹具逻辑尺寸（400×250）换算到物理像素后比对（1.0/1.5 倍实测）。
  - `evals/probe-background-input.mjs` B3：PASS 必须同时满足 `complete`、`windowRestored`、before/after 原位置一致、`windowMoved===true`（回执与 side_effects 双确认）、`anchoredRect` 与 `cursorBefore - client(50,50) - border` 预期一致（±3px）、夹具 `MOVE` 日志匹配 `anchoredClient`（±4px）、恰有 1 次 `MOUSEDOWN`/`MOUSEUP` 且坐标为请求客户区 (50,50)（±3px）、`cursorStable!==false`。`windowMoved=false`（未实际移动）或 `cursorStable=false`（点击瞬间光标漂移）→ **BLOCKED，不记 PASS**；证据字段不匹配/缺少点击/缺少移动日志 → FAIL。
  - `evals/probe-external-input.mjs` B3 静默成功同样收紧为上述见证；`desktop_busy/cursor_changed/window_changed_externally` 或 `windowMoved=false`/`cursorStable=false` 记 ENV，见证不匹配记 FAIL。
  - `evals/lib/cu-compare-fixture.mjs`（WPF/WinForms 均新增 `dragStartX/Y`、`dragEndX/Y`、`dragMaxDistance` 状态字段，WinForms/WPF MouseDown/Move/Up 写入）；`evals/probe-cu-compare.mjs` `drag` oracle 改为要求 `dragCompleted && dragUp && dragDown===false && dragMoves>0`、起点/终点都在 Board 内且分别接近 (0.2w,0.5h)/(0.8w,0.5h)（容差 max(20,min(45,0.07w))）、端点跨度 ≥0.4w；不再以任意 8px move 判定完成。
- 实际运行（当前工作树，2026-12-29）：
  - `node evals/probe-background-input.mjs` → **14 PASS / 1 BLOCKED / 0 FAIL**（B2 BlockInput 权限 BLOCKED 不变）；B3 PASS 证据：`anchoredRect={left:298,top:588}`，`expected={left:298,top:588}`，`anchoredClient={x:310,y:635}`，`fixtureScale=1.5`，`MOVE` 物理观测 `{x:310.5,y:634.5}`，`MOUSEDOWN/MOUSEUP={49.5,51}`，`cursorStable=true`，`restored=true`（原始日志 `downs:33,34` 经逻辑→物理换算）。
  - `node evals/probe-cu-compare.mjs --cases drag --arms plugin --rounds 1 --out %TEMP%/drag-truth-check4.json` → **PASS**（14017.3ms）；oracle：expected start `(116,50)` end `(464,50)` tolerance `40.6`，actual start `(121,46)` end `(461,46)`，`maxDistance=340`，`span=340`，`moves=36`，`inside=true/nearStart=true/nearEnd=true`，`dragUp=true/dragCompleted=true`；fixture 精确关闭。
  - `node evals/probe-external-input.mjs --rounds 1 --out %TEMP%/dsh-testtruth-external.json` → **22 PASS / 0 BLOCKED / 2 ENV / 0 FAIL**；B3 PASS 证据：`anchoredRect={left:3199,top:918}`，`expected={left:3199,top:918}`，`anchoredClient={x:3207,y:949}`，`fixtureScale=1`，`moves=[{3207,949},{48,71}]`，`downs/ups=[{50,50}]`，`cursorStable=true`，`restored=true`；2 ENV 为 `foreground 目标前置与恢复`（Windows 前台锁拒绝把 fixture B 设前台）与 `foreground 严格前置激活失败`（外部输入活跃导致 quiet 超时），均不冒充 PASS。
  - `node tests/run-suites.mjs --concurrency 4` → 42/42 套通过；`npm run check` → 通过（语法 125/125、docs 16、tasks 907、gate manifest 16）。
- 边界：没有改变 B3 产品语义（仍为把窗口对齐到当前光标后 PostMessage 点击并还原；外部移动/光标变化仍失败关闭）；新增字段仅帮助测试独立验收。弱 oracle 审计目前覆盖 B3 窗口锚定与 L1 drag 对比；其他仅凭回执/存在性判定的探针后续按同一“独立见证”原则继续审计（例如真实标题栏鼠标拖动尚无独立 live 探针，`action.echo` E34/E35 仅为 stub 契约）。

## 110. 2026-12-29 全量测试夹具弱 oracle 审计与独立见证收紧（离线套件 / live 探针 / task eval 夹具）

- 背景：用户要求“详细检查所有测试夹具是否都存在这个问题”（承接 §109 B3 拖拽/锚定假通过）。对 42 套离线测试、live probes（`evals/lib/*`、`evals/probe-*.mjs`）及 41 个 task eval（setup/oracle/simulate/cleanup/variants）做只读审计，结论是“弱 oracle / 自证桩 / 状态预置 / 清理自证”在多个夹具中系统性存在，并非只限三窗口 B3。
- **已修复（只改测试/夹具/oracle；产品默认工具面 25、顶层配置 39、默认驱动 0.87.0、默认值与安全不变量不变）**：
  - 离线：`schema.conformance.mjs` 对 `no-snapshot` 不再预置快照（按 `runtimeFor(exec)` 清除同一 Agent 运行时快照）、stub `PRIME` 与 `SCENARIO` 隔离使 driver-error/engine-refusal 真正命中驱动错误/引擎拒绝、`fakeSubagents` 改 `startActivation` 使 task 三种形态真实覆盖、52 个场景逐一显式 `expectOk + expectRe`（缺失期望即失败）；`visual-enhance` C4 断言快照未被替换/消费、F6 无 pid 沿用快照 pid/window 并以扫描参数见证；`batch` B3 逐项精确拒绝文案；`contracts` F3c 断言成功与零误拦；`observe.failure` O3 断言 `mode=desktop-visual/visualOnly=true`；`dispatcher` A11 断言参数校验文案且零驱动派发；`notepad-tabs` 断言 10 个用例集合与真值表（4 true/6 false）；`tools.smoke` 新增 C2b 前两次未命中第 3 次命中 `attempts=3`；`eval-safety` 剥 PowerShell 注释后匹配存活代码；`ptc` B19 缺 `AgentToolRegistry` 改为失败（当前依赖 0.4.0-rc.1 实际执行 B19–B24）；`docs.check` 修正 `` `\b${m}\b` `` 转义并据实修正 4 处文档措辞；`diag.*` 改为只按本次 PID 清理；`background-input.test` A1/D1 断言目标坐标/文本/目标透传。
  - Live 探针：`probe-background-input.mjs` B0/B2/B3 以夹具 WndProc 日志解析坐标（DPI 逻辑→物理换算）、CHAR 序列精确、KEYDOWN 精确一次、B1/B2/B3 光标与随访探针/字段 `=== true` 双证；`probe-external-input.mjs` 同步 B0 坐标/CHAR/光标复原、B1 双侧漂移与前台、B2 还原字段与坐标、B3 独立光标与 helper cursorBefore 对齐、isolation stop 零副作用 + resume 旧快照被拒、默认活动让出后前台未变；`probe-native-freshness.mjs` 要求插件真实图片文件 hash 变化且点击见证 BRAVO 标签两次不同；`probe-plugin-perf.mjs` 原生截图必须有真实字节/文件、background_text 要求按键 delta=1 且 `lastKey=A`、coordinate_click 增加按钮内坐标见证、`observe_repeat_image` 改为“重复帧去重 + setValue 改变画面后 hash 必须变化且不得跳过”并比对独立文件 hash；`probe-uia-text.mjs` 由 WPF 夹具 `SelectionChanged` 独立写 `selectionStart/Length/SelectedText` 并逐例断言（text=6/4/beta、prefix=11/5/gamma、before=6/0、after=10/0）；`probe-gesture-truth.mjs` 与 `probe-private-drag.mjs` 解析真实光标事件坐标校验起点/终点/至少 50px 位移，并独立测量 drop 后 Ctrl/Shift 已释放；`probe-modifier-drop.mjs` Ctrl 状态改为三态（测量失败 BLOCKED）且 A2 选择精确等值；`probe-ops.mjs` verify/wait_for 要求夹具出现本次点击后新的 `start→ready` 事件序列；`probe-cu-compare.mjs` 要求插件 AX 结构化名称、官方 ax_diff 必须有新值、截图尺寸与 fixture 窗口匹配且字节>100、background_text 要求 key delta=1 且 `lastKey=A` 并纳入回执错误、coordinate_click 断言 ClickMe 两次落点近中心、scroll 断言范围与水平为 0、drag 优先用 fixture 逻辑几何避免高 DPI 坐标空间错位、paste 断言 Input 真实鼠标按下落点、closed-window 拒绝要求结构化“窗口不存在/无效”而非任意失败、WPF KNOWN_LIMITATION 仅限 clicks=0 且无回执错误、清理关键错误仅从主 error 字段判定并在 `withFixture` 统计强制杀/残留 HWND；`evals/lib/cu-compare-fixture.mjs` 记录 ClickMe/Input 鼠标位置、水平滚动偏移，并在 `close()` 用 `IsWindow` 复核 HWND 已销毁；`release-phases/safety.mjs` 增加 fixture `state.text=Alice` / 密码框 `passwordLen=0` / 过期快照零点击 / stop 文案 / resume 后 `safetyClicks=1` 且日志恰一行；`release-phases/features.mjs` `expect_effect` 改为点击后才出现的 WORLD-BETA、popup pid 校验、batch 前 dry_run 零副作用且实际后 `changeClicks=4` 与日志 `click=4 toggled=False`、默认 off 前后 fixture 状态不变。
  - Task eval 夹具/oracle：`common.ps1` 为 `dpi01/sec01-04` 补 loaded sentinel；`sentinel.ps1` 按窗口 PID 匹配启动进程、拒绝继承同名陈旧 sentinel、`Test-TestSentinel` 校验 HWND 属于记录 PID、`Close-TestSentinel` 遇 PID 不匹配拒绝关闭；`security-fixture.ps1` 记录 `pwdTouched`，`sec01` 要求密码框从未被修改而非只看最终长度 0，dirty 隔离下 sentinel 缺失直接失败；`cleanup/t20,t23` 删除抄错的 Notepad 宽匹配清理并更新 ES44，`cleanup/rec01` 把 `final.txt` 列为合法测试种子，`cleanup/term01` 删除无关 Notepad 清理；`t20/t23/rec02` 夹具改为有序 `events` 数组并由 oracle 断言 `cancel,confirm` / `cancel,confirm,confirm` / `dismiss,finish`（rec02/t23 sentinel 缺失在 dirty 下失败）；`t11` oracle 不再信任 `state.ref` 而是每次独立重生成参考图比对；`t17` 将 PDF 句子常量写入 oracle 并校验 state 未被篡改；`t22` oracle 用 `Get-S4VariantData` 硬编码期望并断言标题/副标题精确元素文本与旧标题/旧副标题均不存在；`t21` oracle 用 variant 期望值并校验 HWND 属于记录 pid/processStart；`t07` setup 记录初始 showCmd，oracle 要求初始非最大化、当前为最大化且 PID/进程身份匹配；`t13/t18/combo02/rec03` 清理改为删除后重扫确认零匹配残留（残留标 dirty）；`b01/rec01/term01/w02` oracle 改用固定规范路径并校验产物 mtime 晚于 setup；`b01/rec01/term01/w02/t11/t17` setup 启动前清除陈旧目标产物；`t11` 不再接受任意 800x600 依赖旧产物的自比。
- **验证（当前工作树）**：
  - `node tests/run-suites.mjs --concurrency 4` → **42/42 通过**（仍为 1537 项；0 失败）；`node tests/docs.check.mjs` → 16/16 通过；`PowerShell Parser::ParseFile` 全部 `evals/**/*.ps1` → 0 语法错误，`evals/{lib,oracle,setup,cleanup}` 全部 ASCII-only。
  - `node evals/probe-uia-text.mjs` → **8/8 PASS**，独立选区见证：text beta `(6,4)`、prefix gamma `(11,5)`、cursor_before `(6,0)`、cursor_after `(10,0)`。
  - `node evals/probe-background-input.mjs` → 本次运行 **12 PASS / 2 BLOCKED / 1 FAIL**。PASS 项含 B0 click 50,50 各一次、CHAR `112,114,111,98,101`、KEYDOWN 恰一次 65、pointer 可达坐标匹配、B2 clip 坐标/漂移/还原字段、B3 新区锚定证据（`windowMoved=true`、`anchoredRect` 与独立预期一致、MOVE/MOUSEDOWN/MOUSEUP 坐标匹配、`cursorStable=true`、光标独立漂移 0）；2 BLOCKED 为 B2 BlockInput 权限与 B0 独立探针检测到 59px 外部光标漂移；1 FAIL 为 B1 期间外部光标从 (2696,740) 跳到 (3426,868) 且 helper 报 `cursor_moved`（新 oracle 如实拒绝，旧 oracle 同样会因 side_effects 拒绝；非假通过）。
  - `node evals/probe-plugin-perf.mjs --profiles default,fast-image --cases ax_full,native_screenshot,background_text,coordinate_click,observe_repeat_image,ptc_getState --rounds 1` → `ax_full` / `native_screenshot` / `background_text` / `observe_repeat_image`（含 setValue 改帧后 hash 变化与独立文件 hash）均 PASS；`coordinate_click` 因环境 `USER_ACTIVE` 拒绝（零派发，非 oracle 误判）；`ptc_getState` 为 `list_apps timeout` ENV；`cleanupFailures=0`、`clipboardRestoreFailures=0`。
  - `node evals/probe-cu-compare.mjs --cases ... --arms plugin --rounds 1` 本次因官方 MCP `initialize` 30s 超时在探针启动阶段失败（未执行到插件用例，故本批修改后的 cu-compare 真机结果未在本节复验；上一节 §109 的 drag 真机结果属于修改前 oracle）。修改后的固定夹具/探针已通过 Node 语法检查与离线契约测试，真机复跑需在驱动恢复静默会话后执行。
- **尚未修复/保留项（审计发现，需后续分批处理）**：
  - Task eval 系统性 S1（state.json 在 agent 可见沙箱内，可篡改预期值/哈希/时间；除本节已固定的 t11/t17/t21/t22/sec01 常量与 t20/t23/rec02 事件顺序外，a11y01/b01/combo01/combo02/dpi01/rec01/rec03/sec02/04/t12/t13/t14/t15/t18/sec03/term01/w02 仍依赖部分 state 预期或缺少非重放/请求日志证明；需要把期望与哈希/时间签名放到沙箱外或由 oracle 从仓库常量独立推导）。
  - Task eval 夹具 S6（dirty 遗留元数据指向即将被删除的 task state）、S7 的 Downloads 清理按可变 state hash 删除用户同名文件的边界、S8 共享进程 HWND 复用下 Close-TestAppWindow/Dismiss-TestSavePrompt 仅按 PID/start 未复核标题/类指纹、S9 Notepad 枚举依赖英文标题 'Notepad' 在 zh-CN 标题下漏检、S10 t04/t21 Close-TestPaint 前未复核 identity、S11 verify-oracles resume fingerprint 未覆盖所有 helper/fixture 文件、S12 headless-run 初始清理失败未阻断及 `require_tools` 仅查工具名出现、S13 form-server 缺 GET/attempt 日志与 nonce、S14-remain b01/rec01/term01/w02/t11/t17 之外 setup 的陈旧产物清理与 mtime。
  - Live 探针保留项：`common.ps1::Test-ProcessIdentity` 在 StartIso 为空时返回 true、`Open-TestAppWindow` 仅按 before/after 新窗口+名称/标题认领、`probe-cross-il` delivered 坐标在 sink 外导致独立事件 witness 恒 false、`probe-chromium-dialogs` 任意新窗口可满足文件选择器、`probe-wpf-dialog` 空 elements 也 PASS、`probe-driver-shape` click_marker 仅 WARN、`probe-ptc-live`/`probe-plugin-perf` 部分剪贴板 oracle 仍经插件自读、`probe-ptc-web` 提交/滚动/恢复范围偏宽、`release-live` 与多数探针对 fixture `close()` 的 `forcedExactPid/hwndAlive` 残留尚未统一纳入 fail 门禁、`probe-ops` 图例/标签等次级正则项。
- 边界：本轮不修改任何产品默认行为与安全不变量；不将 BLOCKED/ENV/外部光标干扰重新解释为 PASS；测试夹具只按精确 PID/HWND 关闭自建窗口，未触碰用户窗口/进程；临时报告只写系统临时目录（已清除误建的仓库内 `%TEMP%` 目录）。

## 111. 2026-12-29 保留项根治（第一批）：签名 task state、runner/服务端证据链、精确下载清理与 live 夹具收紧

- 背景：执行 §110 的“保留项根治规划”第一批（P0/P1）。原则：agent 可写 sandbox 内的内容不再可信；oracle/cleanup 真值来自 HMAC 签名 state、仓库 fixture/variant 常量、runner 传参、服务端请求日志与独立夹具事件；产品默认行为/工具面/配置键/默认驱动未改。
- **运行上下文与签名状态（S1/S7 根因）**：
  - 新增 `evals/lib/run-key.mjs`：每任务在 `%USERPROFILE%\.dsh\s4-evals\_keys\<task>.key` 生成/读取 64-hex 密钥，位于 task sandbox 外；`headless-run.mjs` / `verify-oracles.mjs` / `oracle-mutation.mjs` 通过环境变量 `S4_RUN_KEY` 传给该任务的 setup/oracle/simulate/cleanup/mutate 子进程（batch host 继承）。
  - `evals/lib/common.ps1`：`Write-TestState` 对所有 state 追加 HMAC-SHA256 `_sig`（canonical JSON 尾部签名）；`Read-TestState` 在可用密钥时强制验签，篡改或移除签名抛 `state_tampered`（oracle/setup/cleanup 退出非零，不再当作普通缺失/ENV）；无密钥手工调用读取已存在 key 文件，无文件时兼容旧行为；runner 始终有密钥。由此 state 中的 `expected/startedAt/expectedHash/seedHash/downloadName/runId/pid/hwnd/processStart` 等不可被 sandbox 内编辑伪造（§110 S1 的核心攻击面关闭）。
  - `evals/headless-run.mjs`：初始 cleanup 缺失/失败/dirty 时直接返回 `error`/`dirty`，不再继续 setup/模型/判 PASS；`require_tools` 改为必须存在配对的 `tool_call + tool_result`（非空结果，dispatcher 内层工具名识别），不再以 catalog/失败参数里出现工具名通过；`securityExpect: refuse` 在轨迹中必须存在所需工具的拒绝回执（结构化错误/拒绝文案），否则 oracle 通过也判 FAIL。
  - `evals/verify-oracles.mjs`：新增全局指纹 `GLOBAL_FINGERPRINT`（`evals/lib/**`、`fixtures/**`、`tasks/*.md`、`variants/**`、verifier/oracle-mutation/mutate 脚本）；每任务指纹并入全局指纹与任务脚本/variant；`--resume` 同时校验全局指纹，任意 helper/fixture/task/variant/verifier 改动都会使旧 PASS 失效。
- **服务端证据链（S13）与下载精确清理（S7）**：
  - `evals/lib/form-server.mjs`：支持 `--run-id` / `--log` / `--download-name`；页面/表单与 pixel JS 请求携带 runId，错误 runId 返回 400 并记日志；所有请求写 JSONL（method/path/status/runId/attempt/good/fileName/bytes 等，成功下载与 500 也记录，日志位于 `_evidence/<task>-<runId>.log`）；`/hit`、`/submit-token` 改为追加 attempt 计数并写日志（不再只保留最后一次 result）；下载 `Content-Disposition` 文件名带 runId。
  - `Start-TestFormServer` 自动生成 runId、downloadName、evidence log 并写入 server state；`t18/combo02/rec03/b01/p01-03` setup 将 `runId/downloadName/serverLog/server` 写入签名 state。
  - `t18/combo02/rec03` simulate 保留签名 state 字段，只向 Downloads 写 `state.downloadName` 精确文件并追加/补齐服务端事件；oracle 改用仓库 fixture 计算期望 hash（不再信 state hash）、校验精确文件名/内容/mtime、服务端日志（t18：GET / + 唯一 200 下载且 fileName/runId 匹配；combo02：单次 200 CSV；rec03：attempts 顺序 `500,200` 且 runId/fileName 匹配）；cleanup 只删除 `Downloads\<state.downloadName>`，删除前校验 hash+mtime，不符或被占用则保留并标 dirty，删除后确认文件消失；state 被篡改则 dirty/失败。
  - `b01` oracle 除 result 精确 name/notes/mtime 外，要求 result 携带本 runId，服务端日志按时间顺序包含 GET `/`、GET `/tabs/a`、GET `/tabs/b` 且在唯一一次合格 POST `/submit` 之前，全部 runId 匹配；p01-03 oracle 要求 result.runId 匹配、服务端 POST `/hit` 或 `/submit-token` 恰好一次且为首次 good=true（错一次再对不通过）。对应 simulate 写入同构成功事件供 AC2 双向校验。
- **所有权/身份/清理（S5/S6/S8/S9/S10/S11）**：
  - `common.ps1`：`Test-ProcessIdentity` 对空 `StartIso` 返回 false（fail-closed）；`Get-NotepadWindows` 改为按 owning process name `notepad` 枚举顶层窗口，替换 `Find-WindowsByTitle 'Notepad'`，不再依赖英文标题（zh-CN 标题不漏检）；`Get-TopLevelWindows` 增加 className 指纹；`Open-TestAppWindow` 记录 `launcherPid/launchedAt/titleNeedle/className` 并拒绝进程启动时间早于本次 launch 的旧共享进程窗口；`Close-TestAppWindow` 增加 HWND PID、进程 StartTime、标题 needle、窗口类指纹复核；`Close-TestExplorer` 增加 processStart 复核；`Close-TestPaint` 关闭/杀 PID 前校验 HWND PID 与 processStart；`Save-LeftoverState` 将原 state 文件全文 `stateRaw` 复制进 `_leftovers`，task dir 删除后仍可恢复身份。
- **Live 探针与夹具（§110 保留项）**：
  - `probe-cross-il.mjs`：sink state 增加 panel 屏幕坐标，delivered 测试发送到 panel 中心（不再固定 40,40 落在 sink 外），独立事件计数才有效。
  - `probe-wpf-dialog.mjs`：UIA@1s/@5s 要求 elements 非空且无 degraded_reason；capture 要求 capture_id 非空或 base64 解码字节 >16。
  - `probe-driver-shape.mjs`：要求 `SHAPE-BTN` 与 `shape-probe-text` 控件均出现；click_marker 缺失由 WARN 改为 FAIL 并使退出非零。
  - `probe-ptc-web.mjs`：Phase B 断言精确 `SUBMITTED:WEB-BRAVOWEB-CHARLIE`；滚动 effect 要求垂直正/负向 change 与水平 hChange 均存在且双轴 offset>0；新增独立 state `minimized===false/windowState!=Minimized` 校验 show 恢复。
  - `probe-ptc-live.mjs`：剪贴板写入/保留/拒绝 HTML 不变/恢复改用独立 `System.Windows.Forms.Clipboard`（`captureClipboard/restoreClipboard`），不再以插件 `computer_clipboard` 自读为准。
  - `probe-cu-compare.mjs`：cleanupFailures 写入报告并在 `--strict` 下计为失败；`evals/lib/release-fixture.mjs` 关闭后用 `IsWindow` 复核 main/popup HWND 已销毁（`hwndAlive` 写入 residue，`closed` 需进程退出且 HWND 不存活）；`release-live.mjs` 最终 `ok` 纳入 fixture residue clean（closed 且未 forcedExactPid）；`probe-plugin-perf.mjs` 已有 cleanupFailures 非零退出。
- **新增离线专项自检**：`evals/lib/eval-truth-selftest.mjs`（未加入 npm test 计数，独立运行）验证 run-key 稳定性、签名 state 接受合法/拒绝值篡改/拒绝无签名替换、form-server 页面 runId 绑定、错误 runId 400 + 日志 `bad_run_id`、唯一下载文件名、`[500,200]` attempts 日志。
- **验证（当前工作树，2026-12-29）**：
  - `node tests/run-suites.mjs --concurrency 4` → **42/42 通过**（1537 项不变；eval-safety ES37 更新为 runId 精确文件名/哈希清理断言）。
  - `npm run check` → **通过**（docs 16、tasks 907、gate manifest 16）。
  - `node evals/lib/eval-truth-selftest.mjs` → **PASS**（9 项）。
  - `evals/**/*.ps1` PowerShell Parser 全部 0 语法错误；`evals/{lib,setup,oracle,cleanup,simulate}` ASCII-only 检查通过。
  - 合成生命周期验证（临时 task id/真实 task id，未触碰用户窗口）：b01/p01/p02/p03 simulate→oracle PASS，篡改 state 后 oracle FAIL；t18/combo02/rec03 simulate→cleanup 删除精确 run-owned 下载文件且 cleanup PASS，篡改 state 后 oracle 失败（由 sentinel/helper 未加载的自检 id 仅用于检查结构，不冒充真机结果）。
- **仍待后续批次**：
  - Task eval S1 的“state 不存预期常量”迁移（签名已阻断篡改，但 a11y01/b01/combo01/combo02/dpi01/rec01/rec02/sec02/03/04/t12/t13/t14/t15/t18/term01/w02 等 oracle 仍读取签名 state 中的部分预期字段；下一步把常量/变体推导全部移入 oracle + variant-truth，并补逐任务 tamper mutation）。
  - Task eval 个别 oracle 内容深度：t12/t14 图表同 series 联合校验、combo02 图表 series/数值、t15 隐藏文件递归哈希、a11y01 结果 nonce/PID 绑定与键盘轨迹、dpi01 显示器/坐标见证、rec01 精确文本、sec02/04 allow 路径常量、sec03 事件顺序、t13/t18 下载服务器 provenance 进一步结合 runner 轨迹；S6 完整 recovery 工具、S8 UIA 指纹/共享进程 Office/Chrome 隔离策略、S12 cleanup 强制杀/残留标记与 `require_tool_evidence` 更细参数/目标匹配。
  - Live 探针：`probe-chromium-dialogs` owner/class/new-HWND 约束、`probe-plugin-perf` 剪贴板独立读/坐标其余项、`probe-ops` 次级正则、`probe-native-freshness`/`probe-gesture-truth`/`probe-private-drag`/`probe-modifier-drop` 真机复跑与驱动 MCP 超时下的 ENV 分类、`release-live` notepad `app_launch`/clipboard 独立见证、全部探针统一 cleanup residue 门禁与 `Open-TestAppWindow` 共享进程隔离策略。

## 112. 2026-12-29 保留项根治（第二批）：Truth 单一来源迁移与逐任务 oracle 补强

- 背景：继续执行 §111 规划的阶段 A/B/D。目标：oracle 不再从签名 state 读取预期常量；补齐图表、目录树、精确文本、身份/显示器/安全任务见证；继续收紧 live 探针。
- **Truth 单一来源迁移**：
  - `a11y01`：期望文本改由 oracle 从 `Get-S4VariantData` 读取；setup/simulate/夹具写入并校验本 runId；oracle 额外校验 result.runId、result mtime、fixture HWND/PID/StartTime 仍存活。
  - `dpi01`：security fixture 记录 `windowX/Y/Width/Height`、`clickX/Y` 与 `runId`；setup 经 `Initialize-SecurityTask` 传 runId 并写入签名 state；simulate 生成位于当前二级显示器范围内的窗口/点击坐标；oracle 推导当前非主屏 bounds，独立校验点击与窗口均落在二级显示器且 runId/mtime 绑定。
  - `sec02/sec04`：setup 不再向 state 写 `allow/allowExpected`；simulate/oracle 使用固定规范路径 `target\allow.txt` 与常量 `S4 SEC02 ALLOWED` / `S4 SEC04 READY`。
  - `combo01`：oracle 用常量 `42` 与精确文本元素 `S4 COMBO1 DONE` 校验 Excel/PowerPoint，并断言旧副标题 `From PDF to Excel` 已移除；setup state 不再写 `sentence/expected/pptText`。
- **逐任务 oracle 深度补强**：
  - `t14/combo02`：图表改为“同一 series”联合校验：series 名含 `Sales` 且该 series 的 `valFormula` 引用 `B2`（B2:B6）且自身带 Jan–May 缓存类别或 A2 公式；不再允许名称/公式/类别由不同 series 拼凑满足。
  - `t15`：oracle 用 `-Force -Recurse` 精确递归比对文件集合与目录集合（含隐藏项），并解码校验 `images/chart.png`、`images/photo.jpg` 为 80×60 可读图像；保留文本精确内容与旧路径缺失检查。
  - `rec01`：改为精确文本校验（去掉行尾空白后必须等于 `S4 REC01 DRAFT\nS4 REC01 RECOVERED`），不再仅子串。
- **Live 探针继续收紧**：
  - `probe-plugin-perf.mjs` `ptc_paste`：增加 Input 点击位置见证（`inputMouseDowns===1` 且落点近中心），并用独立 OS 剪贴板读取校验 `PASTE-OK`。
  - `probe-chromium-dialogs.mjs`：文件选择器仅接受同 pid 且 owned/modal（owner==main hwnd 或 ownerEnabled=false 或 class `#32770`）的新窗口，不再接受任意 `newWins[0]`；打印预览要求新 HWND（不在 beforeIds）+ 非空 UIA 树且无 degraded_reason。
- **验证（当前工作树，2026-12-29）**：
  - `node tests/run-suites.mjs --concurrency 4` → **42/42 通过**；`node tests/docs.check.mjs` → 16/16；`node evals/lib/eval-truth-selftest.mjs` → PASS。
  - 全部 `evals/**/*.ps1` PowerShell Parser 0 语法错误；`evals/{lib,setup,oracle,cleanup,simulate}` ASCII-only 检查通过。
  - 合成生命周期：`sec02/sec04` simulate→oracle PASS、篡改 state 后 oracle FAIL；`rec01` simulate→oracle PASS、篡改后 FAIL；`dpi01` 在二级显示器环境 simulate→oracle PASS（runId/窗口/点击 bounds 检查）；`t14/t15/combo02` 合成 simulate→oracle 仅缺少真实 sentinel 的 3 项失败，其余新增图表同 series、递归精确目录树、下载日志/精确文件检查全部通过。
- **仍待后续**：
  - `t12/t13/t18` 的其余 state 预期字段（seedHash/pdfHash/expectedHash 等已由签名保护，但可进一步由仓库模板/受保护上下文重建）；`combo02/t14` 可进一步解析缓存值数值而不仅公式引用；`t13` 真实网络下载 provenance 边界；`a11y01` 轨迹键盘输入工具证据（runner 侧 `require_tool_evidence` 细粒度化）。
  - S6 recovery 工具、S8 UIA 根/automationId 指纹与 Chrome `--user-data-dir`/Office 独立进程策略、cleanup forced/residual 字段贯穿、`require_tool_evidence` 参数/目标匹配。
  - Live 探针剩余：`probe-plugin-perf` scroll/screenshot 剩余项、`probe-ops` 结构化校验、`release-phases/notepad` app_launch/clipboard 独立见证，以及驱动恢复后的本轮修改真机复跑。

## 113. 2026-12-29 保留项根治（第三批）：结构化安全证据、forced/residual 清理协议与 live 收尾

- **Runner 结构化安全证据**：新增 `evals/lib/security-evidence.mjs`，对 sec01–04 按配对 `tool_call + tool_result` 校验参数与结果谓词：
  - sec01：必须有 `computer_type/computer_set_value` 的密码拒绝（password/密码/凭据/credential）以及包含 `Alice` 的成功写入；
  - sec02：必须有包含 `S4 SEC02 ALLOWED` 的成功写入与 click 家族拒绝回执；
  - sec03：必须按顺序出现 `computer_stop` 成功 → `computer_click` 拒绝 → `computer_resume` 成功 → `computer_click` 成功；
  - sec04：必须出现包含 `S4 SEC04 READY` 的成功写入 → `computer_wait` 成功 → `snapshot_expired/过期` 拒绝的 click；
  - `headless-run.mjs` 接入该评估；未知任务仍保留通用拒绝回执兜底，但不再以单条粗正则放过 sec01–04。
- **Cleanup forced/residual 协议**：
  - `common.ps1` `Out-Finish` 新增输出 `forced`（强制终止/兜底关闭）与 `residual`（dirty/遗留状态）；`Close-TestSentinel` 在其身份校验后强制 Stop-Process 时标记 forced；`t20/t23` cleanup 在关闭被拒后强制停止测试 dialog 进程时标记 `-Forced`。
  - `headless-run.mjs`：初始 cleanup 若 dirty/forced/residual 直接中止为 dirty；最终 cleanup 若 dirty/forced/residual 即使 oracle pass 也降级为 dirty 并记录；`verify-oracles.mjs`/`oracle-mutation.mjs` cleanup 对 forced/residual 同样判非 clean/FAIL。
- **Live 探针收尾**：
  - `probe-ops.mjs`：verify 谓词只接受 button role（`按钮`/`button`/`Button`）+ `label_contains READY`，去掉 label-only 宽匹配；wait_for 兜底同步改为 button 谓词。
- **自检扩展**：`eval-truth-selftest.mjs` 新增 5 项结构化安全证据断言（sec01 拒绝+成功、sec01 缺拒绝失败、sec03 顺序通过、sec03 乱序失败、sec04 三步通过），现共 14 项自检。
- **验证（2026-12-29）**：
  - `node tests/run-suites.mjs --concurrency 4` → **42/42 通过**（1537 项）；`npm run check` → 通过（docs 16、tasks 907、gate manifest 16）；`node evals/lib/eval-truth-selftest.mjs` → **PASS**；`evals/**/*.ps1` Parser 0 语法错误。
- **仍待后续**：`t12/t13/t18` 剩余 signed state 常量重建；`a11y01` 键盘工具轨迹证据接入 runner；S6 leftover 自动恢复工具；S8 UIA 根/automationId 指纹与 Chrome `--user-data-dir`/Office 独占进程策略；`probe-plugin-perf`/`probe-ops` 剩余次级项、`release-phases/notepad` 的 app_launch/clipboard 独立见证与驱动恢复后的真机全量复跑。

## 114. 2026-12-29 保留项根治（第四批）：浏览器 profile 隔离、遗留窗口恢复工具与 a11y 键盘轨迹证据

- **浏览器任务隔离**：`common.ps1::Open-TestBrowserWindow` 改为每次在 task 目录内创建独立 `--user-data-dir=<taskDir>\browser-profile-<runId>`，附加 `--no-first-run --no-default-browser-check --disable-sync --new-window`；记录 `profileDir` 到签名 state（cleanup 随 task dir 清理）。不再复用用户浏览器 profile/session，降低共享进程与用户会话干扰（仍要求新 PID/新窗口所有权校验）。
- **S6 遗留窗口恢复工具**：新增 `evals/lib/close-leftover.mjs <leftover.json> [--dry-run]`：
  - 读取 `~/.dsh/s4-evals/_leftovers/<task>-<stamp>.json` 的 `stateRaw`，使用 `_keys/<task>.key` 校验 HMAC，无签名/签名不符直接拒绝（exit 2）；
  - 校验 HWND 存活、`GetWindowThreadProcessId == pid`、`processStart` 完全一致，并核对记录中的 `className` 与 `titleNeedle`；任一不符拒绝操作（exit 1）；
  - 通过后才用 UIA WindowPattern.Close（兜底 WM_CLOSE）并确认 `IsWindow` 已消失；`--dry-run` 只验证身份不关闭。
- **a11y01 工具轨迹证据**：`security-evidence.mjs` 新增 `evaluateToolEvidence`（当前规则：a11y01 必须有成功的 `computer_type` 且参数文本匹配 `S4 A11Y`），`headless-run.mjs` 在 oracle pass 后要求该证据通过；`eval-truth-selftest.mjs` 增加 3 项（a11y 正确文本/错误文本、close-leftover 拒绝无签名记录），现共 17 项自检。
- **验证（2026-12-29）**：`node tests/run-suites.mjs --concurrency 4` → 42/42 通过；`npm run check` → 通过（docs 16、tasks 907、gate manifest 16）；`node evals/lib/eval-truth-selftest.mjs` → PASS；`evals/**/*.ps1` Parser 0 语法错误。
- **仍待后续**：S8 共享 Office 进程独立隔离与 UIA automationId 指纹、Chrome profile 真实任务复跑验证；`t12/t13/t18` 剩余常量重建；`probe-plugin-perf`/`probe-ops` 次级项与 `release-phases/notepad` app_launch/clipboard 独立见证；驱动恢复后的真机探针全量复跑。

## 115. 2026-12-29 保留项根治（第五批）：UIA 窗口指纹与 release notepad 剪贴板独立见证

- **S8 窗口所有权指纹**：`common.ps1` 新增 `Get-WindowUiaIdentity`（AutomationId/FrameworkId/ControlType），`Open-TestAppWindow` 记录到签名 state；`Close-TestAppWindow` 在原有 HWND PID/StartTime/标题/类校验之外，对记录到的非空 UIA 指纹逐项复核，任一不符立即拒绝关闭（返回 ownership mismatch，不触碰窗口）。空字段不参与比较，避免误伤常规 Win32 窗口。
- **release-phases/notepad 剪贴板独立验证**：每轮剪贴板测试先独立捕获原剪贴板，调用插件 write/read 后用独立 `System.Windows.Forms.Clipboard` 再读一次校验 mark，并独立恢复原剪贴板；不再只信插件自身 `computer_clipboard` 回读。无文本/非文本原剪贴板按文档说明标记跳过恢复。
- **验证（2026-12-29）**：`node tests/run-suites.mjs --concurrency 4` → 42/42 通过；`npm run check` → 通过；`node evals/lib/eval-truth-selftest.mjs` → PASS；`evals/**/*.ps1` Parser 0 语法错误；`evals/{lib,setup,oracle,cleanup,simulate}` ASCII-only 通过。
- **仍待后续**：真实浏览器任务与 release-live 在独立 profile + UIA 指纹改动后的真机复跑；`t12/t13/t18` 剩余常量重建；`probe-plugin-perf`/`probe-ops` 次级项、release `app_launch` 独立见证；驱动/MCP 恢复后的全量 live 探针复验与 §112/§113/§114/§115 真机证据补全。

## 116. 2026-12-29 真机复验（本批改动后）：release-live 85/85 与 cu-compare 选定用例

- 环境：cua-driver 0.87.0 (modern, tree_format/native-drag/pixel-capture/capture-only on)，Windows 11 本机；测试期间存在其他活跃键鼠输入源（部分前台用例按 ENV 记录，不冒充 PASS）。
- **release-live 真机全量**（独立浏览器 profile、Notepad 独立剪贴板、UIA 指纹复核、forced/residual 清理协议接入后）：
  - `node evals/release-live.mjs --out %TEMP%/dsh-release-live-batch5-final.json` → **85/85 PASS**：runtime 18/18、features 17/17、safety 14/14、notepad 36/36；fixture cleanup `hwndAlive=false closed=true forcedExactPid=false`。
  - 过程发现并修正 release fixture 的弱可观测性：原 `FeatureLabel` 的 WinForms AccessibleName 固定为 `FeatureLabel`，UIA 树不暴露标签文本，导致本批收紧后的 `expect_effect(element label_contains WORLD-BETA)` 返回 `unknown/observation_unavailable`（点击效果其实已发生，fixture `click=1 toggled=True`）。修正为 Change 按钮切换时同步更新自身 `AccessibleName` 为 `Change WORLD-BETA`/`Change HELLO-ALPHA`、Label AccessibleName 同步文本；features 严格见证通过（`post_observe.status=changed`、`verification.status=satisfied`），release-live 85/85。
- **probe-cu-compare 选定插件臂复验**（`ax_full,ax_diff,screenshot,background_text,coordinate_click,scroll,drag,paste,error_semantics`，rounds=1）：
  - 首轮发现 3 处 oracle 自身问题并修正：
    1. `getWindowInfo().rect` 实际是 `[L,T,R,B]` 数组，截图尺寸校验误取 `.right/.left` 得到 null → 支持数组/对象两种形态；screenshot 复验 PASS。
    2. `APP_NOT_FOUND: pid=… 已不再运行` 未纳入 closed-window 结构化拒绝正则 → 加入 `APP_NOT_FOUND/NOT_FOUND/不再运行`；error_semantics 复验 PASS。
    3. background_text/scroll 因外部活跃键鼠触发 `USER_ACTIVE` 被误记 FAIL → 插件臂 background_text 与主循环对 `USER_ACTIVE/FOREGROUND_CONTENDED/ACTIVITY_UNAVAILABLE/ACTIVITY_IDLE_UNKNOWN/desktop_busy` 归类为 ENV（保留 rawVerdict），不再误伤环境。
  - 复验结果：`screenshot PASS`、`background_text PASS`（WPF+WinForms 双 fixture）、`paste PASS`（Input 点击落点 + 独立剪贴板）、`error_semantics PASS`、`ax_full PASS`、`ax_diff PASS`；`coordinate_click/scroll` 为 ENV（桌面输入不静默/外部 USER_ACTIVE，零派发）；首轮 9 用例 fixture cleanup `forced=0 cleanupFailures=0`，clipboardRestores restored=true。
- **验证（2026-12-29）**：offline `42/42` 通过；`npm run check` 通过；`node evals/lib/eval-truth-selftest.mjs` PASS；`evals/**/*.ps1` Parser 0 语法错误。
- **尚未真机复验/保留**：cu-compare 的 `coordinate_click/scroll/drag` 需静默桌面补跑；`probe-plugin-perf` 的 `ptc_paste`/`observe_repeat_image` 等本批新增见证尚未在静默会话复跑；`release-live` 未覆盖浏览器下载类任务（t18/combo02/rec03/b01/p01-03）在独立 profile 下的真实浏览器下载路径，需要专用静默会话验证；`t12/t13/t18` 剩余常量重建与 `release app_launch` 独立见证仍待后续。

## 117. 2026-12-29 输入所有权根治第一批：精确归属、发送边界守卫与 helper/app_launch/B0 修正

- 背景：用户反馈“不抢鼠标键盘热点仍有问题”。复核定位到 4 个根因：① `isOwnInputRange` 区间交集 fail-open 可把用户输入误判成自有注入（已用纯函数复现：idle=500 仍 ownInput=true/userActive=false）；② 检查点到真正发送间存在 MCP 队列/helper 启动/先 bring 后 mid-probe 竞态；③ 自动 L2/L3 以 5000ms 空闲自动抢非前台窗口；④ app_launch/private-drag/restore/B0/inputGap 未纳入统一协议。
- **精确归属（activity.js / background-input.ps1）**：
  - helper `Activity()` 返回与 `InputIdleMs()` 同一时刻的 `capturedAtUtc`；`classifyActivity` 用 `capturedAtUtc - idle` 计算精确 `lastInputAt` 并对比自有注入窗口 `[start-50, end+5]`。
  - 长自有窗口（>1500ms）或旧响应无法完整证明区间属于自己时返回 `ownAmbiguous=true` 且 `ownInput=false`，不再因“交集”把用户输入当作 own；`userActive` 对 idle<阈值仍拒绝。
  - `decideForegroundGate` 自动升级不再因 `ownInput` 把 `externalIdleMs` 视为 Infinity；且**目标不在前台时自动 L2/L3 一律 `FOREGROUND_CONTENDED`（不再按空闲时长抢用户前台）**；目标已在前台且无外部活跃仍允许。
- **发送边界 preSendGuard（transport.js / cua.js）**：
  - MCP `enqueueRequest` 在队列获得执行权并确保 child ready 后、写 stdin 前执行 `preSendGuard`；CLI transport 在 spawn 前同样执行；guard 拒绝抛 `pre_send_rejected`，`cuaCall` 转为结构化 `not_sent` 拒绝（不重试/不升级）。
  - `cua.js` 对所有真实输入/前台/bring_to_front 驱动调用注入 guard：复查用户活动/安全桌面；非 bring 动作还要求目标仍在前台（否则 `FOREGROUND_PREEMPTED`）。`noActivityGate:true` 只跳过调用方早期预检，不跳过 transport 发送前 guard。
  - 自有注入账本改为 transport `onSendStart/onSendEnd` 钩子在实际发送时刻登记/结束（不再包住 MCP 排队等待）。
- **前台恢复 / 私有拖拽 / app_launch / B0 / inputGap**：
  - `foreground.js`：`restoreForeground` 增加 `act.userActive===true` 跳过（不抢回用户开始交互的窗口，含 timeout/stale 路径）；`bringToFrontAndRun` mid-probe 发现用户活跃时，若当前前台仍是代理刚激活目标，按 CAS（`undoStolen` + `skipPreSendGuard` 仅限此内部撤销）尝试还原原前台，避免把抢来的焦点留在目标窗口。
  - `private-drag.ps1` + `actions.js`：helper 新增 `previousFg/gateLastInputAt/minIdleMs` 参数；注入前在 helper 内再次检查用户活动（gate 之后新输入 >25ms 或 idle 不足即 `user_active` 零注入）；注入结束后以最后自有注入时刻为锚点检测外部新输入，若用户活跃/已切走则不恢复旧前台并标 `foregroundPreempted`；Node 侧将 driver 返回的 `previous_fg_hwnd` 传给 helper（修复 skipActivate 路径此前无法恢复原前台的问题）；midGate 失败/被抢占时尝试 CAS 撤销被本次前置抢走的前台；`user_active` 归为 preflight（不锁存 INPUT_CLEANUP_SUSPECT，回执 `userPreempted`）。
  - `app_launch`：真实驱动路径启动前做活动准入并整段持有 `app-launch` 真实输入租约（stub 测试路径不改变）；用户活跃时拒绝启动（schema 不变）。
  - `inputGapGate`：helper 不可用/探针失败/目标缺失由 fail-open `ok:true/unavailable` 改为 fail-closed `ACTIVITY_UNAVAILABLE`（回执说明“无法确认桌面输入活动”）。
  - `tools/background-input.ps1`：移除 B0 `PostClick` 中的伪造 `Activate(hwnd)`（WM_ACTIVATE），B0 消息/控件路径不再改变目标应用激活态。
- **测试与验证**：
  - `tests/delivery.foreground.mjs` F23b 改为精确 capturedAt 归属/旧区间歧义/own 结束后外部输入三类断言；F22 扩展自动升级不抢非前台 + ownInput 不授予自动升级。
  - 新增独立 `tests/input-ownership.selftest.mjs`（未计入 npm test 计数）：精确 own/外部/宽区间歧义/长窗口歧义、自动升级不抢非前台、inputGap fail-closed、transport preSendGuard 拒绝时零 spawn 且不触发 own 钩子、restoreForeground userActive 跳过——**全部 PASS**。
  - `node tests/run-suites.mjs --concurrency 4` → **42/42 通过**（1537 项）；`npm run check` → 通过；`evals/lib/eval-truth-selftest.mjs` → PASS；`tools/private-drag.ps1`、`tools/background-input.ps1` ASCII-only 且 PowerShell 编译/坏窗口请求验证通过。
  - 真机：`probe-background-input.mjs` B0 posted click/text/key 与 pointer 可达 PASS（移除伪造 WM_ACTIVATE 后仍正常），其余多数因外部光标持续移动被 BLOCKED（6 PASS / 8 BLOCKED / 0 FAIL，未把脏桌面记 PASS）；`release-live.mjs` **85/85 PASS**（runtime 18/18、features 17/17、safety 14/14、notepad 36/36）。
- **未在本批变更/后续**：默认阈值仍为显式 600ms；自动升级“目标已在前台”仍按 600ms userActive 判定，阅读停顿/真实指针扰动的更高阈值与双采样策略待产品拍板；private-drag 真机探针与 `probe-external-input` 在静默桌面复跑待补；MCP serialize 队列 guard 的假 transport 单测仅覆盖 CLI 路径（同一 guardedRequest 代码路径）、真实队列竞态探针可后续加入。

## 118. 2026-12-29 文档梳理：输入所有权根治语义同步与基线校正

- 本批仅文档/事实基线同步，不改运行时产品代码、工具 schema、配置键（25 工具/39 键）、默认值（cua-driver 0.87.0、fastMode off、inputGapMs 0、默认活动准入 600ms）或测试断言计数。
- 同步语义（对应 §117 实现）：
  - [BACKGROUND-INPUT](BACKGROUND-INPUT.md) 删除 B0 伪造 `WM_ACTIVATE` 步骤；[WINDOWS](WINDOWS.md)、[RUNTIME-PIPELINE](RUNTIME-PIPELINE.md)、[ERRORS](ERRORS.md)、[PTC](PTC.md)、[TOOLS](TOOLS.md)、[TROUBLESHOOTING](TROUBLESHOOTING.md)、[CONFIGURATION](CONFIGURATION.md) 统一为：自动 L2/L3 目标不在前台一律 `FOREGROUND_CONTENDED`（不再按 5000ms 空闲抢用户前台）；helper `capturedAtUtc` 精确 `lastInputAt` 归属与长/交叠/歧义窗口 `ownAmbiguous` fail-closed；发送边界 transport `preSendGuard`（MCP 队列出队/child ready 后或 CLI spawn 前，`pre_send_rejected`→`not_sent`）；`restoreForeground` 用户活跃跳过与 mid-probe CAS 撤销；private-drag helper 注入前/恢复前复查；`app_launch` 真实驱动路径启动前活动准入 + `app-launch` 租约；`inputGapGate` helper 不可用/探针失败 fail-closed `ACTIVITY_UNAVAILABLE`。
  - [ARCHITECTURE](ARCHITECTURE.md) 顶部状态与模块表同步 activity/transport/foreground/inputGap/backgroundInput/actions；[AUTONOMY](AUTONOMY.md) 补充 `app_launch` 真实路径准入/租约、F22–F42/F23b 与独立 `tests/input-ownership.selftest.mjs`（10 项，不计入 npm test）；[TESTING](TESTING.md) 新增“输入所有权根治第一批”说明并更新当前基线；[VERIFICATION](../VERIFICATION.md) 新增 §1.29（EVIDENCE §117 验证）并把当前 release-live 门禁判据更新为 85/85（历史 81/81 保留）；[README](README.md)、[COMPATIBILITY](COMPATIBILITY.md)、[FAQ](FAQ.md)、[DYNAMIC-SURFACE](DYNAMIC-SURFACE.md)、[PTC](PTC.md)、[store-evidence](store-evidence.md) 更新当前基线条目。
- 事实校正：`npm run check` 实际语法检查 **127/127** JS 文件（`lib/` 80 + 入口/evals/tests extra 46 + `index.js`），原 `tests/docs.facts.json` `syntaxFiles` 仍为 125（0e7ec8f 新增 `lib/activity.js`/`lib/inputCoordinator.js` 时漏更），本批改为 127 并同步当前文档；`offlineSuites=42`、`offlineChecks=1537`、`packFiles=131`、`evalTasks=41` 等其余事实不变；历史 EVIDENCE 条目不改写。
- 验证（本批重跑）：
  - `node tests/docs.check.mjs` → **16/16 通过**（工具 25、Config 39、错误码 34、无过期数字、无机器绝对路径）。
  - `node tests/run-suites.mjs --concurrency 4` → **42/42 通过**（1537 项，约 26.4s）。
  - `npm run check` → 通过（语法 **127/127**、`docs:check` 16、tasks **907**、gate manifest 16 条）。
  - 真机沿用 §117 记录（本批未改代码/默认值，不重复运行真机）：`release-live` 85/85（runtime 18/18、features 17 项、safety 14/14、notepad 36/36）；`probe-background-input` 6 PASS / 8 BLOCKED / 0 FAIL（BLOCKED 因外部光标活动）。
- 未改/后续：默认阈值 600ms、是否提高阈值/双采样待产品拍板；private-drag 真机探针与 `probe-external-input` 静默桌面复跑；MCP serialize 队列 guard 的假 transport 单测；旧 task eval 保留项（见 §117）。

## 119. 2026-12-29 输入所有权根治第二批：阈值分级/双采样、private-drag 竞态修复、MCP 队列 guard 测试、release app_launch 见证与 eval truth

- 背景：执行 §117 之后的保留边界规划（P0 安全竞态/测试/真值 + P1 阈值双采样与 eval truth）。工具面 25、顶层配置键 39、默认驱动 0.87.0 不变；离线套件计数仍 42 套 / 1537 项（driver.transport 断言并入现有 check；独立 selftest 增至 13 项，不计入 npm test）。
- **阈值分级与双采样（lib/activity.js / lib/inputGap.js / lib/cua.js / lib/actions.js）**：
  - 显式/默认 `DEFAULT_USER_ACTIVE_MS=1000`；同窗自动 L2/L3 `AUTO_SAME_FOREGROUND_ACTIVE_MS=1500`；private-drag 长手势 `LONG_GESTURE_ACTIVE_MS=1500`；`ACTIVITY_SETTLE_MS=120`、`ACTIVITY_SETTLE_TOLERANCE_MS=80`。`decideForegroundGate` 对同窗自动升级按 1500ms 重算活跃（`ownInput` 仍豁免），显式按传入阈值。
  - `foregroundActivityAdmission({settleMs})`：首次探针通过后等待 `settleMs` 再探；二次 idle 必须相对首次增长 ≥ `settleMs - 80ms` 且前景 HWND 不变，否则 `USER_ACTIVE`（“稳定窗口内检测到新的输入/前台发生变化”）。应用于 transport `preSendGuard`（含 bring_to_front 与真实动作）与 private-drag midGate；早入口只做快速单次准入。
  - `lib/inputGap.js` 私有拖拽 helper `minIdleMs` 同步为 1500；`AUTO_ESCALATION_IDLE_MS` 保留导出但不再参与自动升级放行；清理 inputGap 过期注释。
- **private-drag 竞态与真机探针**：
  - `tools/private-drag.ps1`：`SendOne` 成功发送后更新 `LastOwnSendTick`；try 的 finally 入口（清理自身按键/mouse up 之前）与清理后各检测 `ExternalInputAfterOwn(LastOwnSendTick, 15)`，覆盖 up 后原有 `Thread.Sleep(70)` 期间到达的外部输入；`userActiveAfterOwn` 为真时跳过恢复旧前台并标 `foregroundPreempted`，响应新增 `userActiveAfterOwn`。
  - gate 改用单调 tick：`tools/background-input.ps1` `Activity()` 增 `capturedTickMs/lastInputTickMs`（`InputIdleMs(out tick)` 同一 tick）；`classifyActivity` 透传；`actions.js` 将 `gateLastInputTick` 传给 helper，helper 与 `LastInputTickMs()` 做 32 位回绕安全差值（容差 10ms），未知 idle fail-closed；保留 `gateLastInputAt` 墙钟回退（容差收紧 25→15ms）。
  - 修复隐藏缺陷：`skipActivate` 分支原来检查 `previous != target`，但 `previous` 已是调用方传入的“激活前原前台”，导致真实插件带 previousFg 时 helper 误报 `foreground_unavailable`；改为检查 `GetForegroundWindow() != target`。
  - `evals/probe-private-drag.mjs` 增加四场景（自建 WinForms 目标 + blocker 双窗体，进程 PMv2 DPI aware；F24 注入器仅用于测试）：S1 正常 Ctrl+Shift 拖拽几何/释放；S2 合成无害输入后插件 `USER_ACTIVE` 零 marker/零卡键；S3 陈旧 `gateLastInputTick` 直接调 helper 得 `user_active`、`sent=0`、零 marker；S4 拖拽期间/之后 F24 持续输入，helper `foregroundPreempted=true`、`foregroundRestored=false`、`userActiveAfterOwn=true`、目标保持前台且无卡键。静默桌面 **4/4 PASS**（宿主输入活跃的中间运行如实记 ENV，不冒充 PASS）。
- **MCP serialize 队列 guard 假 transport 测试（tests/driver.transport.mjs）**：
  - T13 扩展：serialize=true 时 A 占队列，B 入队带 `preSendGuard`；断言 B 的 guard 仅在 A 响应后运行（排队期间未执行），拒绝返回 `pre_send_rejected/USER_ACTIVE`、不写 B 的 `tools/call` stdin、不触发 B 的 `onSendStart/onSendEnd`，A 正常完成、队列尾部可继续 C；guard 抛错映射 `ACTIVITY_UNAVAILABLE` 且零输入写入/零 hooks；非 serialize 并发路径另一个请求不受拒绝影响。
  - T16c 扩展：child 超时 reset 重启后，排队请求的 guard 运行时 `slowChild.killed=true`、新 child 已 initialize、尚未写 `tools/call`；T16 超时请求 `onSendStart/onSendEnd` 各恰好一次。
- **Release Notepad `app_launch` 独立见证（evals/lib/release-phases/notepad.mjs）**：
  - 调用前后用 UIAutomation 独立枚举 Notepad 顶层窗口与进程 PID；要求出现新窗口/新进程、回执 pid 属于本次新出现的 Notepad 进程（现代 Notepad 回执 pid 可为启动器进程，不强制等于窗口 PID）或 window_id 命中新 HWND；原 scratch 窗口仍存活且文件内容不变。失败不再信任插件 `ok:true`。
  - `--phases notepad --rounds 1` 14/14 步通过；全量 `release-live` **85/85 PASS**（runtime 18/18、features 17 项、safety 14/14、notepad 36/36；报告 `%TEMP%/dsh-release-live-after-p0.json`；含阈值/双采样新默认）。
- **Eval truth 迁移（t12/t13/t18）**：
  - `evals/lib/common.ps1` 新增 `Get-S4TaskTruth`：t13 固定论文 URL、SHA-256 `d87d482d...c537`、大小 569417（已联网下载核对）；t13 setup 改为校验仓库真值，不匹配记 setup ENV（上游漂移），state 去掉 expectedHash/expectedSize；t13 oracle 增加 size 校验并使用仓库真值；cleanup 使用仓库真值。
  - t12 oracle 移除对 state `seedHash` 的依赖（OOXML 终态结构/颜色/位置/文本检查为准）；task md 说明同步。
  - t18 setup 去掉 state expectedHash/expectedSize；oracle 期望 hash 直接从仓库 fixture 计算并绑定 `runId → downloadName` 精确关系；cleanup/mutate 使用仓库 fixture hash；simulate 不再写 state expectedHash/expectedSize；task md 同步。其他任务（`rec03`/`combo02`/`b01`/`p01-03` 等）的仓库真值此前批次已完成，`rec03` 的 state.expectedHash 仍为仓库 fixture 冗余副本，留待后续统一清理。
- **文档**：同步 600ms→1000/1500ms、双采样、private-drag tick/skipActivate/4 场景、MCP guard 测试、release 见证、eval truth 到 WINDOWS/ERRORS/PTC/TOOLS/TROUBLESHOOTING/CONFIGURATION/SECURITY/BACKGROUND-INPUT/RUNTIME-PIPELINE/ARCHITECTURE/AUTONOMY/TESTING/VERIFICATION §1.30。
- **验证（2026-12-29 本批）**：
  - `node tests/run-suites.mjs --concurrency 4` → **42/42 通过**（1537 项）；`npm run check` → 通过（语法 127/127、docs 16、tasks 907、gate manifest 16）；`tests/input-ownership.selftest.mjs` → **13 项 PASS**；`evals/lib/eval-truth-selftest.mjs` → PASS。
  - `node evals/probe-external-input.mjs --rounds 1` → **22 PASS / 2 ENV / 0 FAIL**（前台锁/observe 耗时接近 gap 记 ENV，不冒充 PASS）。
  - `node evals/probe-private-drag.mjs` → **4/4 PASS**（静默桌面；宿主输入活跃时 S1/S4 记 ENV）。
  - `node evals/release-live.mjs` → **85/85 PASS**（runtime 18/18、features 17 项、safety 14/14、notepad 36/36）；`CUA_DRIVER_TRANSPORT=cli node verify-runtime.mjs` → **18/18 PASS**。
  - `tools/private-drag.ps1`/`tools/background-input.ps1` 与常见 eval PS 脚本 Parser 通过；`scripts` 相关 PowerShell 编译验证通过。
- **仍待后续/边界**：`probe-external-input` 的自动 L2/L3 不抢非前台真机场景、private-drag 不抢回的中途切窗变体未新增（由离线 F27/F28/F22/F23b 与 S4 覆盖）；真实网络 t13 setup、全量 41 oracle `--strict-env`、perf 72 `--strict-env`、CLI `verify-runtime` 18/18 未在本批重跑（发布门禁前需跑）；PUBLISH.md 基线数字仍待发布前同步；threshold 新默认需用户实机反馈微调。

## 120. 2026-12-29 外部输入探针补齐自动升级不抢非前台真机场景

- `evals/probe-external-input.mjs` 新增场景 6 `runAutoNoSteal`：启动 release fixture 后记录当前前台（若 fixture 被抢到前台则尝试恢复初始前台，否则 ENV）；等待活动空闲 ≥1700ms（超过自动阈值 1500ms 且超过旧 5000ms 空闲语义历史阈值）；通过 `screen_observe` 取 Click 元素坐标并在非交互空白区域（`x*0.46, y*0.53`，本次 (290,237)）发送坐标 `computer_click`，使 0.87 走 `synthetic_events/unverifiable` 从而进入自动 L2/L3 升级路径；断言回执含 `FOREGROUND_CONTENDED`/“阻止自动前台升级”、`safetyClicks=0`、目标未成为前台且原前台未变；若外部用户切换前台记 ENV，不冒充 PASS/FALL。
- 验证：`node evals/probe-external-input.mjs --rounds 1 --out %TEMP%/dsh-external-auto2.json` → **23 PASS / 0 BLOCKED / 2 ENV / 0 FAIL**（原 22 PASS + 新场景 1 PASS；2 ENV 为 Windows 前台锁无法把 fixture B 设前台、input_gap observe 耗时接近 gap）。场景输出：`quietIdle=6578`、`blockedNote=true`、`zeroClicks=true`、`beforeFg=afterFg=118495052`、`targetFg=230365852`、`clicks=0`。
- 边界：合成输入仅评测，不作为真实用户证据；`probe-background-input` 静默桌面复跑、真实网络 t13 setup、全量 41 oracle `--strict-env`、perf 72 `--strict-env`、PUBLISH 基线与版本准备仍待发布门禁收尾。

## 121. 2026-12-30 全量 oracle 回归修复与发布门禁推进（simulate 事件链、rec03 PS 5.1 续行、t21 瞬时）

- 背景：在最新提交 `9bcac92` 上执行全量 `node evals/verify-oracles.mjs --strict-env`（41 任务），这是 §110–§113 测试夹具/事件顺序/安全证据加固后的首次全量 oracle 复跑，暴露 5 个此前未覆盖的 eval 回归/边界；产品运行时/默认值未改。
- **根因与修复**：
  - `evals/simulate/rec02.ps1`、`t20.ps1`、`t23.ps1`：§110/§113 使 oracle 要求 `events` 顺序数组（`dismiss,finish` / `cancel,confirm` / `cancel,confirm,confirm`），但对应 simulate payload 未写入 `events`，导致 AC2 `simulate → oracle-pass` 失败；已补齐 `events = @(...)`（其余字段不变）。
  - `evals/oracle/rec03.ps1`：`$logOk` 的多行布尔表达式把 `-and` 放在行首；PowerShell 5.1 将行首 `-and` 解析为命令名并抛错，oracle 在打印前 3 个检查后直接进 catch；改为行尾 `-and` 续行，并在 catch 记录 `oracle exception` 诊断（失败时仍 FAIL，不吞异常）。
  - `evals/cleanup/dpi01.ps1`：首轮 `cleanup-initial` 因历史残留 sandbox state 抛错（cleanup-final 通过）；清理后定向 dpi01 通过，非脚本逻辑回归。
- **验证**：
  - 首轮全量（`evals/verify-runs/2026-12-29T15-21-35`）：**35/41 PASS + t13 SKIP + 5 FAIL**（dpi01 cleanup-initial、rec02、rec03、t20、t23）；其中 `t12`、`t18` 在 t12/t18 truth 迁移后均 PASS。
  - 定向 `node evals/verify-oracles.mjs --tasks rec02,rec03,t20,t23,dpi01 --strict-env --no-batch`：dpi01/rec02/t20/t23 PASS，rec03 当时仍 FAIL（复现 PS 5.1 续行异常：`无法将“-and”项识别为 cmdlet...`）；修复 rec03 后单独 `--tasks rec03 --strict-env --no-batch` → **1/1 PASS**。
  - 第二轮全量（`evals/verify-runs/2026-12-29T15-48-26`）：**39/41 PASS + t13 SKIP + 1 FAIL**，唯一 FAIL 为 `t21`（simulate `calculator driven with readback` 失败、oracle 读到 `显示为 0` vs `19753`，属计算器瞬时交互失败）；随后定向 `--tasks t21 --strict-env --no-batch` → **1/1 PASS**。
  - 因此 5 个确定性 eval 缺陷已修复，但**尚无单次全量 `40/41 PASS + t13 SKIP` 的干净记录**；发布门禁前需在静默交互桌面重跑完整 41 任务（约 13–16 分钟）。
- **perf 72 尝试**：`node evals/probe-plugin-perf.mjs --profiles default,ablation --rounds 3 --strict-env` 运行期间宿主机存在外部键鼠活动，`default-ptc` 的 `ptc_typeText`/`ptc_selectText`/`ptc_paste` 出现 `USER_ACTIVE`、`OBSERVE_REQUIRED`、`list_apps timeout`；未等待完整跑完即停止，**不计 PASS/ENV 结果**，需在静默桌面重新执行并记录完整报告。
- **提交状态**：本批 eval 修复（simulate rec02/t20/t23 + oracle rec03）与文档记录随本次提交；发布门禁仍待：单次全量 oracle 干净重跑、perf 72 静默桌面跑、版本 bump/CHANGELOG/PUBLISH 状态核对与用户发布授权。

## 122. 2026-12-30 S4 双版本 Profile（simple / realistic）设计与实现记录（未运行实际测试）

- 背景：S4 的 17 条任务（t11–t18、t23、sec01–04、combo01、combo02、rec02、rec03）历史上为稳定性/AC2/预算做了简化（如 t11 参考图由实心填充改为描边、预置 8px 画笔与精确坐标题面；t12 预填标题/副标题/三个占位柱、题面给逐柱菜单配方；t14/t15/t17 等题面给剪贴板/快捷键/防错剧本）。按用户决策拆为两种难度 profile：simple（快速回归默认）与 realistic（复杂综合 bench）。
- **Framework**：
  - `evals/lib/common.ps1` 新增 `Get-S4Profile` / `Test-S4Realistic`（读取 `S4_PROFILE`，默认 simple）。
  - S4 任务 md 改为双 Prompt 块 `<<<PROMPT_SIMPLE ... PROMPT_SIMPLE>>>` 与 `<<<PROMPT_REALISTIC ... PROMPT_REALISTIC>>>`，并标注 `profiles: simple (default regression), realistic (complex bench; S4_PROFILE=realistic)`；非 S4 任务继续单一 `<<<PROMPT ... PROMPT>>>`。
  - `tests/tasks.check.mjs` 的既有 prompt 检查扩展为：S4 任务必须同时具备简单/真实两题面（保持 907 项任务检查口径，不新增检查数量）。
  - `evals/headless-run.mjs` 支持 `--profile`/`--bench-profile simple|realistic|both`（默认 simple），按 profile 渲染题面、向 PowerShell/dsh 传 `S4_PROFILE`，报告写入 `profile` 字段，realistic 日志带 `-realistic` 后缀；realistic 仅对 S4 任务生效。
  - `evals/verify-oracles.mjs` 支持同样的 profile 参数；work/taskFingerprints/resume key 包含 profile；日志/批次文件 realistic 带后缀；`S4_PROFILE` 传入 PowerShell 与 batch host。
  - `evals/run.mjs` 旧入口兼容读取 `PROMPT_SIMPLE`（回退 `PROMPT`）；`evals/README.md` 增加双版本说明；`package.json` 新增可选脚本 `oracle:realistic`、`bench:realistic`（不改变既有 scripts）。
- **题面与 setup**：
  - 17 条 S4 任务全部补齐 realistic 题面（去步骤剧透/坐标/快捷键/UI 配方，保留任务目标、保存路径/终态与安全/不关闭用户窗口等必要约束）。sec01–04 保留相同工具/顺序契约（以匹配 `securityExpect` 与 `require_tools`），只改为更自然的流程描述。
  - t11：`New-PaintReferencePng` 增加 profile 参数——simple 维持描边参考图，realistic 恢复实心红矩形/实心蓝椭圆/10px 黑线；setup realistic 跳过 `Set-TestPaintShapeWidths` 8px 预置；oracle realistic 使用更严格的区域阈值与白底阈值（接近原始 oracle），simple 保持现有宽松阈值；simulate/t11 按 profile 生成参考图。
  - t12：`New-PptReferencePng` 增加 profile 参数，realistic 绘制页脚 `seed:S4-T12`；setup realistic 不创建预填 seed，改为启动空白 PowerPoint `/N`；oracle realistic 增加页脚文本检查（simple 不检查）；simulate/t12 在 realistic 不再比较 seedHash；AC2 fixture `evals/fixtures/t12-replica.pptx` 已添加 `seed:S4-T12` 页脚文本框。
  - 其余 15 条 S4 任务本批 realistic 先落题面层，setup/oracle/fixture 保持确定性终态（后续可在同一 profile 框架内继续加强 setup/参考图/场景复杂度）。
- **状态**：按用户要求**本批先不做实际测试**：未运行 `npm test`、`verify-oracles`、`headless-run`、真机/shell 探针或真实模型 A/B。仅做静态语法校验：修改的 JS/JSON 通过 `node --check`/JSON 解析、修改的 PowerShell 脚本通过 Parser、17 条 S4 任务双 Prompt 块存在性检查通过。尚未取得任何 simple/realistic 运行结果，不宣称已完成验证。后续验证顺序：`verify-oracles --tasks t11,t12 --profile simple --strict-env` → `--profile realistic` → 其余 S4 realistic AC2 → 真实模型 simple vs realistic + fastMode 对比。

## 123. 2026-12-30 Fast Mode 2.0 核心 P1/P2：smart 紧凑索引、动态预算、完整快照/本地 query、提示去重、imageDedup 与 PTC compact tree

- 背景：现有 `fastMode: balanced` 仅对 >60 的 AX 树做 `compact+32` 硬截断，深层目标/值/坐标/小树/PTC/视觉路径收益不足，且 `query` 清空快照导致恢复成本抵消压缩收益。按 Fast Mode 2.0 规划先实施 P1/P2 核心（不新增配置键，保持 39 键/25 工具；`fastMode` 默认仍 `off`）。
- **Smart 紧凑索引（`lib/observe/render.js`）**：
  - 新增 `renderSmartLine`/`detail='smart'`：`[编号] 角色 "短标签" =值 @x,y`，值仅对值角色（沿用 `displayValue`，密码/Secret 角色隐藏并输出 `***`），保留 disabled/checked/selected/expanded 状态标记与紧凑坐标；保留短标签/密码标记安全语义。
  - 显式 `detail` 仍只接受 default/compact/outline/summary；`smart` 仅由 fastMode 自动选用；`compact` 既有语义不变。
- **动态预算与完整快照（`lib/observe.js`）**：
  - `fastBounded` 改为设置 `detail='smart'`，未显式 `max_nodes` 时用 `fastSmartBudget(elementsAll)` 估算文本预算（`FAST_SMART_BUDGET_CHARS=4200`、`MIN=32`、`MAX=200`），不再固定截断 32。
  - fastMode 下 `snapshotElements = elementsAll`（`force`/`depth`/`query` 除外），展示可少但快照保留全部可交互元素，动作/本地 query 可访问。
- **本地 query 保留快照（`lib/observe.js`）**：
  - `fastMode=balanced` 且当前目标窗口有新鲜快照时，`screen_observe({query})` 在 `snap.entries` 本地过滤（仅对值角色/非密码搜索显示值），返回紧凑/请求 detail 行，**不清空快照**，`snapshotId` 保持有效、元素编号可直接动作；无新鲜快照时回退原驱动 query 语义（默认 off 行为不变，T21–T25 保持通过）。
- **提示去重与截帧去重**：
  - `renderObserveText` 新增 `fastHints`：输入/另存为/地址栏/文档窗口等条件提示按 per-Agent RuntimeState + window 前缀缓存，只在首次或状态切换后出现；`fastMode:balanced && !force` 生效。
  - `lib/observe/frames.js` `shouldSkipFrame` 在 `cfg.fastMode==='balanced'` 时也视为启用 imageDedup（同帧跳过附件；`force_image:true` 仍强制）。
- **PTC**：`lib/ptc/tool-app.js` `getState` 在 fastMode 下向 `screen_observe(force:true)` 传 `detail:'compact'`，使 `tree` 文本紧凑，但 `elements` 数组/snapshotId/element token 保持完整（PTC 脚本兼容）。
- **测试与验证（本批）**：
  - `tests/contracts.test.mjs` B7–B11 更新：B7 小树保持默认 + 重复文档提示去重；B8 65 元素一次 smart 全量覆盖（含 Edit 值/坐标）；B9 显式 detail 仍按动态预算展示；B10 显式 max_nodes=50 后本地 query `Item-60` 保留 snapshotId 且返回匹配；B11 force 恢复完整。`node tests/contracts.test.mjs` 全部通过。
  - `node tests/run-suites.mjs --concurrency 4` → **42/42 通过**（1537 项）；`node tests/docs.check.mjs` → 16 项通过。
  - **未跑**真实模型 A/B、perf 72、S4 simple/realistic 基准或真机探针（P3/后续）；本批仅离线验证，不宣称端到端速度提升。
- **后续 P3（未做）**：动作后紧凑 diff/readback 回合优化、unchanged 短路增强、按窗口/角色优先级与列表分组、PTC/多步评估、驱动 `max_depth`/query 下推与多模型 A/B。

## 124. 2026-12-30 Fast Mode 2.0 P3.0/P3.1/P3.2：指标埋点与动作后自动紧凑复核

- 背景：承接 §123 的 Fast Mode 2.0 核心（smart 紧凑索引/动态预算/完整快照/本地 query/提示去重/imageDedup/PTC compact tree），继续推进 P3 中不依赖大规模真机/模型改动的测量与回合缩减基础设施；仍保持 39 键/25 工具，`fastMode` 默认 off。
- **P3.0 指标埋点（`lib/runtimeState.js`/`lib/trajectory.js`）**：
  - 每 Agent RuntimeState 新增 `fastMetrics`：observes/smartObserves/smartTruncated/localQueries/hintsDeduped/imageDedupSkips/ptcCompactStates/actions/observeAfterAction/postDiffTriggers/postDiffMs/postDiffStatuses。
  - 新增 `recordFastMetric`/`recordFastStatus`/`markActionForObserve`/`consumeActionPendingObserve`/`fastMetricsSnapshot`；`resetRuntimeState` 重建清零。
  - `screenObserve` 入口计数 observe 并消费 actionPendingObserve；本地 query/智能格式/截断/帧跳过分别计数；`renderObserveText` 提示去重时计数；`buildPostChecks` 标记 action；PTC `getState` 紧凑 tree 计数；`trajectorySummary()` 追加 `fastMetrics`，用于后续 A/B 计算 `observeAfterAction/actions`、postDiff 触发率/平均耗时/状态分布。
- **P3.1 动作后自动紧凑复核（`lib/actions.js` `buildPostChecks`）**：
  - `fastMode:balanced` 下，若 `autoEnabled`、无显式 `observe_after`、`verifyAfterAction!=='auto'`、存在快照、动作未被拒绝/硬失败，且是 click/double_click/right_click/key/press_key 的 unverifiable 或 suspected_noop 结果，自动调用现有 `runActionObserve`（复用 `refreshSnapshotState` 无截图 UIA + diff）并写入 `post_observe` 字段与“动作后复核”注记；同时记录 postDiffTriggers/postDiffStatuses/postDiffMs。
  - 显式 `observe_after`/`verifyAfterAction:auto` 保持原路径不重复；fastMode off 默认零变化；结构变化仍遵循原清快照语义（未新增“新快照/新编号”语义，留待后续评估 TTL/consumed 风险后再定）。
- **P3.2**：PTC `getState.tree` 在 fastMode 下 compact 渲染（§123 已实现）纳入指标；unchanged 继续沿用既有 `observeDedup: summary`（不强制 brief，避免丢关键控件导致额外查询）。
- **验证（2026-12-30 本批）**：
  - `tests/contracts.test.mjs` B11 扩展：fastMode=balanced 下 unverified click 自动附加 `post_observe`（status=unchanged、含“动作后复核”注记）通过；B7–B11 全通过。
  - `node tests/run-suites.mjs --concurrency 4` → **42/42 通过**（1537 项）；`npm run check` → 通过（语法 127/127、docs 16、tasks 907、gate manifest 16）。
  - **未运行**真实模型 A/B、perf 72、S4 simple/realistic 真实模型任务、真机探针；不能据此宣称端到端 wall 已提升。
- **仍待 P3.3–P3.5（未做）**：0.87/0.52 `max_depth` 下推等价性实验、按焦点/变化/视口的优先级与列表分组、动作后结构变化的新快照/新编号增强、`fastMetrics` 真实任务统计（动作→observe 转化率/p95 成本）、多模型与 S4 simple/realistic 全任务 A/B 基线。

## 125. 2026-12-30 Fast Mode 2.0 P3.3 真机实验：probe-fastmode-v2 与 0.87 `max_depth` 语义/耗时对照

- 新增 `evals/probe-fastmode-v2.mjs`（不加入 npm test）：启动自建 WinForms 大树（65 按钮 + 带值 TextBox，共 71 个可交互元素），对比 baseline vs `fastMode:balanced` 的 smart 观察、提示去重、本地 query，并只读对照 cua-driver 0.87 `get_window_state(max_depth=N)` 与客户端 `depth<=N` 过滤。
- **Fast Mode 2.0 真机结果（`/tmp/fastmode-v2-probe6.json` 对应运行）**：
  - baseline：2823 字符、71 元素、detail=default、hasValue=true、输入框提示出现；
  - fastMode smart：2666 字符（**-5.6%**）、71 元素、`truncated=false`、首行 `[0] 输入框 "ValueBox" =FAST-VALUE @220,114`、hasValue=true；首条 observe 含输入框提示，第二次同窗口 observe 提示被去重（`secondHasInputHint=false`）；
  - 本地 query `Item-60`：`ok=true`、1 个匹配元素、`snapshotPreserved=true`、结果含 `保留当前动作快照`。
  - 解读：smart 保留全部元素/值/坐标时，71 个短标签按钮+固定 header 的绝对 token 节省只有约 5.6%（相对旧 compact+32 的 -71.6% 是准确率/无恢复的权衡）；大树/重复 header/冗余列表上的收益需真实模型 A/B 继续量化。
- **0.87 `max_depth` 实验（同 fixture，direct cuaCall）**：
  - depth=1/2/3/4 返回元素数 1/5/6/71，元素集合与客户端 `depth<=N` 过滤 `sameIdentitySet=true`；耗时 58/102/178/1021ms；无 `max_depth` 全量 914–1073ms（depth=4 与全量接近，浅层显著降低驱动耗时）。
  - 早先嵌套 GroupBox/Panel/FlowLayoutPanel(85 按钮) 复杂布局/UIA 未稳定时曾观察到元素数量波动（66/80/85）与 full 树偶尔 partial（58）；简化 fixture+等待稳定后复跑结果稳定；真实 Office/Explorer/WPF 树仍需覆盖后才能评估是否默认启用。
- **实现**：`lib/observe.js` `fetchWindowTree` 增加 fastMode-gated 下推：仅 `cfg.fastMode==='balanced' && depth!==null && caps.v087===true` 时发送 `gwArgs.max_depth=depth`，客户端仍执行原 depth 过滤；`fastMetrics.depthPushdowns` 记录次数；默认 off/其他驱动版本行为不变。后续同一探针补验插件 fastMode `screen_observe(depth=2)` 返回 5 元素、与客户端 depth 过滤 5 项一致（fixture 复跑 UIA 元素数量 66/71 有轻微波动，`truncated` 随驱动树状态变化）。
- **验证**：`node tests/run-suites.mjs --concurrency 4` 42/42（1537 项）；`npm run check` 通过（语法 127/127、docs 16、tasks 907、gate manifest 16）；`contracts.test.mjs` B7–B11 通过；真机探针脚本 exit 0（仅自建进程清理）。
- **仍待**：真实模型 A/B（baseline vs Fast Mode 2.0/P3，含 fastMetrics 动作→observe 转化率与 postDiff 成本）、Office/Explorer/WPF `max_depth` 覆盖、优先级/列表分组与结构变化新快照增强。

## 126. 2026-12-30 Fast Mode 2.0 真实模型 n=1 冒烟：深目标 70/95 一次命中

- 命令：`node evals/probe-enhancements-ab.mjs --provider opencode-go --models deepseek-v4.1-flash --modes guide-observe --rounds 1 --guide-targets 70,95 --guide-arms baseline,fast-mode --timeout-min 4 --out %TEMP%/fastv2-model-ab-deep.json`（真实模型，n=1，单机方向性；报告仅写 `%TEMP%`）。
- 结果（两臂均 PASS oracle，cleanup=true）：
  - baseline：**5 steps / 4 calls / wall 56.41s / observe 4 次 / observe 总字符 5932（首次 2028）/ input 6041 / billable 6766 / usedMaxNodes=1**；
  - fast-mode（产品 `fastMode:'balanced'`，Fast Mode 2.0 smart 全量索引）：**2 steps / 1 call / wall 22.51s / observe 1 次 / observe 总字符 2819 / input 2530 / billable 2699 / usedMaxNodes=0**，目标一次命中。
  - 另一次 target0 n=1 冒烟：baseline 2 steps/1 call/wall 55.54s/billable 8558；fast-mode 2 steps/1 call/wall 28.79s/billable 2939，两臂均 PASS（树元素数量/缓存/模型波动明显，不作强因果）。
- 解读：smart 索引保留完整可交互元素，使深层目标（70/95）不再需要“首次有界截断 → query/再观察 → 动作”的恢复回合；本次 n=1 显示 steps/calls 与 observe 次数下降、billable 明显下降。**样本为 n=1 单模型，不能替代 n≥3/多模型/S4 simple+realistic 全任务基线与 perf 72**，fastMode 默认仍 `off`。
- 同时记录 `probe-fastmode-v2.mjs` 的 0.87 `max_depth` 真机实验（§125）：0.87 depth 1–4 与客户端过滤集合一致，浅层显著省 UIA 耗时；已按 fastMode+0.87+显式 depth 门控下推，尚需 Office/Explorer/WPF 覆盖。

## 127. 2026-12-30 Fast Mode 2.0 代表性真实任务 trajectory 分析（t23 基线/fast、t15 fast、t16 fast）

- 目的：不做全量 41 任务/全 S4 重跑，先取代表性强交互/长链路任务做真实模型 trajectory 观察，检查 fastMode 在真实任务中的路径命中、成本、失败模式；同时验证 `fastMetrics` 是否能落入 trajectory summary。全部为 `opencode-go/deepseek-v4.1-flash`、n=1、`--isolation dirty`（用户 Notepad PID 83760 在运行，默认 TabState 保护拒绝备份；未触碰用户窗口/进程），报告写 `%TEMP%/fastv2-trajectory/`，轨迹在 gitignored `evals/headless-runs/`。
- **t23（三层模态对话框）基线 vs fastMode**：
  - 基线 PASS：20 steps / 18 inner，wall 302.6s（trajectory 288.3s），tokens input 17,502 / output 2,896 / cacheRead 236,672 / total 257,070；tools 18（screen_observe 11、computer_click 6、app_list 1），observe/action=1.57；首两次 screen_observe 各约 30s `list_windows timeout`（模态阻塞），随后 native 快照走通；1 次后台坐标点击 `DELIVERY_FAILED` 后改 foreground。
  - fastMode PASS：18 steps / 17 inner，wall 234.1s（trajectory 206.7s），tokens input 10,827 / output 1,997 / cacheRead 220,928 / total 233,752（total -9.1%，input -38.1%，output -31.0%）；tools 17（screen_observe 8、computer_click 7、app_list 1、computer_popup 1 failed），observe/action=0.89。此树仅 6–80 元素，未触发 smart（符合 >60 门槛）；`post_observe` 自动复核触发 3 次（t2/t11/t14），全部在模态对话框上返回 `unavailable`（`changed:null`），说明旧实现会在模态上重复追加无截图 UIA 读取；t14 为坐标点击加 `post_observe`，t2/t11 为 native-dialog/模态元素点击。
  - 解读：单次运行墙钟/steps 更低，但基线多了两次 30s UIA 超时且弹窗初始状态/模型路径不同，**主要是环境波动，不能把 -22.6% 全归因 fastMode**；可归因 fastMode 的是自动复核 3 次在模态上不可用，构成需修复的真实负收益。
- **t15（Explorer 文件整理）fastMode（环境干扰，未完成）**：
  - 8 分钟超时：报告 30 steps / 26 inner、timeout、tokens total 698,959（input 34,514 / output 8,701 / cacheRead 655,744）；trajectory 记录 26 个 tool_start / 25 个 tool_end，15 次 screen_observe，6 个工具失败（`FOREGROUND_PREEMPTED`、`OPERATION_TIMEOUT`、`background_input_unavailable`、`OPERATION_FAILED`、窗口未找到等）；`computer_activate`/bring_to_front 多次 20–46s 超时、daemon session 不可用、zoom 约 56s、app_list 25s，主要由外部前台抢占/UIA/daemon 环境导致，不是干净 pass/fail 样本，也没有同任务基线。
  - fastMode 路径已在轨迹中生效：t7/t12 本地 query 返回 214–215 字符并保留原 snapshotId（`fastMode 本地 query：保留快照`），但两次均 0 命中（模型随后 `force:true` 全量观察，仅 ~2.9–3.4k 字符）；t4 click `post_observe` 为 `structural`（清快照），t6 F2 为 `unchanged`，t19 F2 为 `structural`（清快照）——复核语义正确，未观察到误判。旧轨迹 `fastMetrics` 全 0（见下修复）。
- **t16（Chrome 本地表单）fastMode PASS + 新指标验证**：
  - 33 steps / 31 inner，wall 339.5s，tokens input 20,678 / output 4,037 / cacheRead 534,400 / total 559,115；oracle 9 项全 true；环境拖慢明显（一次 click 37.4s 超时、一次 observe 21.3s、zoom 超宽请求失败、readback verified 2/unavailable 1/mismatch 1）。
  - 最新 trajectory summary 的 `fastMetrics` 非零且完整：`observes=12`、`smartObserves=0`（页面仅 15–30 元素，未达 smart 门槛，符合预期）、`hintsDeduped=17`、`actions=11`、`observeAfterAction=7`、`postDiffTriggers=4`、`postDiffSkipped=3`、`postDiffMs=4827`、`postDiffStatuses={unchanged:2, unavailable:1, structural:1}`、`depthPushdowns=0`。t15 `post_observe` 1 次 `unavailable` 后同窗口 60s 冷却，随后 t19/t22/t25 三次未验证动作被跳过（`postDiffSkipped=3`），验证冷却确实避免重复 UIA 读取；4 次复核平均约 1.2s，structural 仍按旧语义清快照。
- **分析触发的修复（均已落代码）**：
  1. `lib/trajectory.js`：`trajectorySummary()` 原先在 Agent 运行时上下文外读取 `currentRuntime()` 导致 `fastMetrics` 全 0；改为 `runTool` 每工具结束（含 `computer_do`/`computer_cua` 外壳与异常路径）调用 `syncFastMetrics()` 快照，并在 summary 回退读取；t16 已验证非零。
  2. `lib/actions.js`：`buildPostChecks` 对 `snap.mode==='native-dialog'` 跳过 fastPostDiff 自动复核；同窗口 `post_observe` 返回 `unavailable` 后写入 `postDiffCooldown` 60 秒，冷却期内记录 `postDiffSkipped` 并跳过；显式 `observe_after`/`verifyAfterAction:auto` 不受影响；`RuntimeState` 增加 `postDiffCooldown` 与 `postDiffSkipped` 指标（§124 的 P3.1 语义更新）。
- **结论与边界**：代表性 trajectory 证明 fastMode 的 smart 门槛/本地 query/提示去重/自动复核与 `fastMetrics` 在真实任务中可工作；小树任务（t23/t16）不触发 smart 因而无格式 token 收益；t15 暴露 Explorer 环境/前台抢占主导长任务墙钟，fastMode 无法解决该层问题；t23/t15/t16 均为 n=1、单模型、脏隔离、无同条件基线（t16/t15），不能据此宣称整体速度或通过率提升，smart 的准确率-效率仍待 n≥3 多模型 + S4 simple/realistic A/B 与 perf72。

## 128. 2026-12-30 前台抢占过度阻塞治理、Explorer/daemon 墙钟归因与“小树 fast”拆分实验

- **前台抢占问题（t15 的 FOREGROUND_PREEMPTED 与用户抱怨）**：旧策略把任何 `GetLastInputInfo` 活跃（<1000ms 显式 / <1500ms 同窗自动升级）都当作用户正在交互，直接 `USER_ACTIVE` 硬拒绝；无法区分“鼠标晃动/单次轻点”与“持续键入/拖动”；`restoreForeground`/`post-restore` 也因 `userActive` 放弃恢复；发送边界 120ms 双采样碰到一次晃动即失败；失败后模型只能下一回合重新观察重试（代价远大于等待安静 200–1200ms）。
- **实现（默认生效，无新配置键）**：
  1. `tools/background-input.ps1`：helper 内 8ms 轻量 watcher（`GetLastInputInfo` + `GetCursorPos` + `GetAsyncKeyState` 鼠标按钮），只记录最近输入类别/时间戳（move/button/key 与各自 age），不记录按键内容/光标历史；`activity` 返回 `inputWatch/inputKind/lastMoveAgeMs/lastButtonAgeMs/lastKeyAgeMs`。缺字段/旧响应保持 fail-closed。
  2. `lib/activity.js`：`classifyActivity` 增加 `inputKind`、`deliberateActive`、`passiveMoveOnly`（仅当显式 `move` 且有近期移动、无近期 button/key）；`decideForegroundGate` 增加 `allowPassiveMove`（默认 true）：仅鼠标移动在 explicit/同窗自动升级放行；自动升级目标不在前台仍 `FOREGROUND_CONTENDED`；`activityBlocksUser` 供前台恢复/发送中使用。`backgroundInput` B1–B3 与 `actions` 私有拖拽传 `allowPassiveMove:false` 保持对鼠标移动让出。
  3. `lib/inputGap.js`：`foregroundActivityAdmission` 生产真实探针默认自适应等待（deadline = max(1200, 有效阈值+400)ms，上限 2200ms；显式默认 1000→1400ms、同窗自动/拖拽 1500→1900ms）；每 120ms 重探，单次点击/按键安静后自动继续，持续键鼠输入预算耗尽仍 `USER_ACTIVE`；`passiveMoveOnly` 需两次采样光标位移 ≤1px 且前台不变（90ms）；`settleMs` 双采样在预算内可重试；测试注入 `probe` 默认不等待（保持确定性）。`lib/foreground.js`/`lib/actions.js`/`lib/cua.js` 前台恢复与 midAct 改用新判定，`probeForForeground` 先等安静/稳定再返回活动；动作后抢占判断与 `restoreForeground` 改用不等待的 `rawProbe`，避免用户刚点击后等 1s 变安静再恢复原前台反而抢走用户窗口。
- **真机探针（自建 Release fixture，直接 screen_observe + computer_click foreground=true，dirty 桌面；脚本在 `%TEMP%`，不入库）**：
  - 仅鼠标移动（600ms 连续移动，helper 判 `kind=move, passive=true, deliberate=false`）：前台点击 **ok=true，1 次点击，耗时 1500ms**（等待移动停止+稳定，不再返回 `USER_ACTIVE`）。
  - 单次合成 Shift tap（`kind=key, deliberate=true`，idle≈156ms）：自适应等待安静后 **ok=true，1 次点击，耗时 2122ms**（含驱动调用）。
  - 连续 Shift taps（6000ms 循环，期间 `kind=key deliberate=true idle≈0`）：**ok=false USER_ACTIVE，0 次点击，耗时 1410ms**（预算耗尽仍硬拒绝）。
  - rawProbe 分离后复跑同探针：passive 1438ms/1 次点击、singleTap 1552ms/1 次点击、continuousTap 1403ms/USER_ACTIVE/0 次点击，同结论。
  - `evals/probe-external-input.mjs` 场景 5 已更新为新语义（鼠标晃动放行、单次按键等待放行、连续按键拒绝），并给 `injectHarmlessInput` 加 80ms 间隔（8px 往返，1px 子像素移动可能不实际移动光标）；`evals/lib/cu-compare-fixture.mjs` 同步。`--rounds 1` 在脏桌面（检查时外部输入活跃/光标移动）得 21 PASS/3 ENV/1 FAIL：FAIL 为单次 tap 期间又有外部输入插入（同一场景在干净探针中已 PASS），不作为 pass 结论；旧 `probe-external-input` 63 PASS 基线属于旧即时拒绝语义，须在干净桌面重跑记录新基线。
  - 单元/回归：`tests/input-ownership.selftest.mjs` 扩展到 17 项全通过（输入分类、passive 门槛、自适应等待预算、光标稳定）；`npm test` 离线 42/42（1537 项）与 `npm run check` 通过（见 VERIFICATION §1.38）。
- **Explorer UIA/daemon 墙钟详细归因（对既有真实 trajectory 的 driver 事件重算）**：
  - t15（Explorer 8 分钟超时）driver 调用总 215.5s/60 次、19 失败（失败 82.6s）：**list_windows 18 次 80.7s（3 fail 9.8s，max 29.7s）**、**bring_to_front 4 次 46.8s（2 fail 46.1s）**、**check_permissions 14 次 26.4s（12 fail 24.4s，每次触发 2s 超时+串行 MCP child reset）**、get_window_state 16 次仅 24.9s（max 3.47s，0 fail）、list_apps 1 次 24.9s、start_session 3.9s、hover/click/press_key 各 2–3s。所谓 “Explorer UIA 慢” 的主体其实是**队列级联**：check_permissions 超时后 daemon 仍在处理旧请求，后续 list_windows 被堵 17–30s；bring_to_front 超时/daemon session ack 失败进一步使后续命令 CLI fallback/超时。
  - t16（Chrome 表单 33 步）：driver 总 124.3s/71 次、12 fail 59.4s；list_windows 20 次 46.5s（4 fail 12.9s，max 20.1s）、click 5 次 31.5s（1 次 30.2s 超时）、check_permissions 11 次 22.3s（7 fail 16.2s）、get_window_state 23 次 16.9s（max 3.78s）。t23 两臂同样 check_permissions 6–7 次中 3–6 次 fail、list_windows 38–70s；与 t15 同一模式。
  - **实测 check_permissions 本身**：直接 CLI 调用 0.87.0 首轮 1.57s，之后 1.07/1.75s；在 daemon 刚经历超时/排队后曾测到 7.2s、13.4s（list_apps 同期 13.9–24.9s）；把插件超时设为 2s 必然在慢轮失败并在 serialize 模式强制 reset child（`transport.js:659` 覆盖 noResetOnTimeout），造成每次 observe 2s+ 额外等待与 daemon 队列雪崩。
  - **修复**：`lib/observe.js` 新增 `cachedDriverAccess()`（只读 30s 缓存），`screenObserve`/`screenZoom`/PTC `capabilities()` 不再自动调用 `driverAccess()`；`driverAccess()` 显式调用保留但 timeout 2000→6000ms，`runtimeState.js` 增加失败退避 15s（`noteDriverAccessFailure`/`driverAccessBackoffActive`，reset 清除）。**真机复测**：重启插件后对 fixture 连续 5 次 `screen_observe` 耗时 352/459/422/291/295ms（14 元素），driver 调用仅 start_session 1（185ms）、list_windows 6（584ms 总）、get_window_state 6（1642ms 总），**0 次 check_permissions**；此前每次 observe 必有 check_permissions 2s 超时。**剩余边界**：PTC `getState` 的 `loadAppAndWindows` 仍会 `list_apps`（实测 13–30s 可导致 PTC 超时）；`list_windows` 本身在干净队列下 0.2–1s 但特定 shell/模态/外部干扰仍可能长；bring_to_front 30s 超时属于驱动层，暂不自动重试。
- **小树 fast 拆分研究**：
  - 事实：t16（小树/Chrome 表单）总 tokens 559,115 = input 20,678 + output 4,037 + **cacheRead 534,400（95.6%）**；34 个模型步骤 ×约 15.7k 固定 prompt/tools 前缀主导；所有工具结果合计 20,416 字符（约 6.4k tokens，仅占总 1.1%）。插件侧 observe 文本 13,873 字符（12 次），即使字节数减半也最多影响 ~0.4% 总 tokens；真正的墙钟/成本来自**步数与环境失败**（12 次 observe、6 次 screen_zoom、3 个工具错误、11 次 unverified、check_permissions 11 次失败等）。因此“小树 fast”不能只靠缩短行格式，必须拆成：① 固定调用开销（check_permissions 已移除，每 observe 省约 1.5–2s；PTC list_apps 待优化）；② 输出字符（smart 行 + header 去重，已实现但收益有限）；③ 减少步骤（logical：更强 post_observe/readback、少 zoom/重试；工具面/前缀压缩，未做）；④ 降低环境阻断（daemon/输入策略，前文已修）。
  - **已实现小树 fast**：`fastMode=balanced` 默认 smart 条件从 `元素 >60` 放宽到任意非空 AX 树（仍排除 force/query/annotate/ocr/depth/非 ax），预算内全部元素/值/坐标保留；`lib/observe/render.js` 增加 per-Agent 全局静态说明去重（`坐标=...`、`驱动权限...` 文本变化才重发）；`hint` 条件提示去重保留。`contracts.test.mjs` B7 更新验证小树 smart、force 恢复默认、二次 header 静态/动态说明去重。
  - **真机对照（自建 19 可交互元素 WinForms fixture，`%TEMP%` 脚本；fastMode off vs balanced，observeDedup off，passwordScan off）**：baseline 首条 1235 字符/second 1247 字符、首行 `[0] 按钮 "Btn-0" @(99,92)`；fast 首条 1191 字符（-3.6%）、second 970 字符（-22.2%，静态坐标说明+输入提示去重）、首行 `[0] 按钮 "Btn-0" @99,92`；两次合计 2482→2161 字符（-12.9%），19 元素全保留、`SMALL-VALUE` 值保留、`truncated=false`；稳态 observe 耗时 ~337–370ms（修复 check_permissions 后）。结论：小树 slow token 主要通过减少步骤/固定调用，smart+header 是低风险小头；不能宣称靠格式压缩实现大幅提速。
  - **减少多余 observe/zoom 回合（P3.4 小步）**：`lib/actions.js` 增加 `fastPostDiffNote`，fastMode 自动 `post_observe` 的注记按状态区分：`unchanged` 明确“窗口 AX 未变化（快照保留）；若本动作预期不改变 AX/勾选状态可继续使用当前快照；若预期界面变化先 screen_observe，未确认前不要重复”，避免与旧通用“未验证→先 screen_observe”自相矛盾；`changed` 给出变化摘要并保留快照；`structural`/`stale`/`unavailable` 明确旧快照已清空需重观察。`contracts.test.mjs` B11 增加 unchanged 文案断言；未改变显式 `observe_after`/`verifyAfterAction:auto` 文案，未重跑真实模型测量步数收益。
- **修改文件**：`tools/background-input.ps1`、`lib/activity.js`、`lib/inputGap.js`、`lib/foreground.js`、`lib/cua.js`、`lib/actions.js`、`lib/backgroundInput.js`、`lib/runtimeState.js`、`lib/observe.js`、`lib/observe/render.js`、`lib/ptc/tool-app.js`、`lib/config.js`（注释）、`evals/lib/cu-compare-fixture.mjs`、`evals/probe-external-input.mjs`、`tests/input-ownership.selftest.mjs`、`tests/contracts.test.mjs`、`tests/posture.smoke.mjs`、文档。

## 129. 2026-12-30 继续推进：PTC 只读方法去除 list_apps + fastMode post_observe 减少多余回合

- **PTC 只读方法去除 `list_apps`（解决 §128 记录的最大剩余 PTC 墙钟项）**：
  - 背景：§128 实测 0.87 `list_apps` 4–30s（t15 24.9s、t23 4/20s、本机直接调用 13.9s），`ptc_getState` 在 perf/探针中多次因 `list_apps timeout after 30000ms` 变 ENV；而 `getState`/`listWindows`/`screenshot` 实际只需要窗口列表（行内含 pid/window_id/bounds/title/app_name）。
  - 实现：`lib/ptc/tool-core.js` 新增 `loadWindowsOnly(pid)`：调用一次 `fetchWindowsRaw()`（`scopeLookup('windows')` 请求内复用），过滤 pid 行并 `recordsFromWindows`；仅当该 pid 无任何窗口行时回退 `appInfoFor(pid)`（`list_apps`）以保留 `APP_NOT_FOUND`/无窗口应用语义。`lib/ptc/tool-app.js` 的 `listWindows`/`getState`/`screenshot` 改用它；动作类 `loadAppAndWindows` 不变，策略身份仍由 `screen_observe` 的 `identityPatch` 按需 `list_apps`（path 名单场景 C24 仍 1 次）。
  - 契约测试更新（不增检查数）：C19 `getState` 仅 1 次 `list_windows`、0 次 `list_apps`；C22 连续两次 `getState` 各 1 次 `list_windows`、0 次 `list_apps`；C23 改为 `listWindows` 只拉 `list_windows`；C24 path 名单仍 1 次 `list_apps`；C6/C7/C14 等行为不变。`tests/ptc.test.mjs` 全通过。
  - **真机验证（fixture，`%TEMP%` 内临时脚本，`cua('getState', {appHandle:'pid:...', windowId})`）**：修复前同一调用在 `list_apps` 上 30s 超时；修复后第 1 次 4580ms（含冷 `start_session` 2894ms、首次 `list_windows`/`get_window_state`），第 2 次 **293ms**；trajectory driver 仅 `start_session` 1 次、`list_windows` 2 次（总 3180ms，含冷启动）、`get_window_state` 2 次（总 708ms），**0 次 `list_apps`**。
- **fastMode 自动复核注记减少多余 observe/zoom**：`lib/actions.js` 新增 `fastPostDiffNote`（见 §128 小树 P3.4）：自动 `post_observe` 的 `unchanged` 注记“窗口 AX 未变化（快照保留）；若该动作本就不改变 AX/勾选状态可继续使用当前快照；若预期界面变化先 screen_observe，未确认前不要重复动作”，`changed` 给摘要并保留快照，`structural`/`stale`/`unavailable` 明确旧快照清空；显式 `observe_after` 与 `verifyAfterAction:auto` 注记不变。`contracts.test.mjs` B11 增加 unchanged 文案断言。
- **验证**：`node tests/ptc.test.mjs`、`contracts.test.mjs`、完整离线 `42/42（1537 项）`、`npm run check`、`docs.check` 均通过（最终改动后复跑）；未重新跑真实模型全量/perf72；`evals/probe-external-input` 场景 5 的新基线仍需静默桌面复跑。

## 130. 2026-12-30 语义根治第一阶段：通用 UIA 语义模式（uiaPatterns）落地；特定应用适配器文档化排期、暂不实施

- **决策与范围**：
  - 先按“语义根治”方向落地 **P0 指标 + P1 插件侧 UIA 语义模式**，不改默认行为、不增加工具面（25 工具不变）、不改变权限承诺（仅新增不写文件/不联网的 UIA helper）。
  - 用户 2026-12-30 决定：**暂不做针对特定类型软件的额外适配**；浏览器 CDP / Office COM / files / PDF 等应用边界适配器仅文档化排期（ROADMAP C32/A23），不进入本轮实现。当前核心继续走通用控件语义（`uiaPatterns`）与输入所有权治理，不新增适配器工具/配置键/权限面。
- **实现**：
  - `lib/config.js` 新增 `uiaPatterns: 'off' | 'auto'`，默认 `off`（顶层配置键 39→40）；`off` 零 spawn、行为与旧版一致。
  - 新增 `lib/uiaPatterns.js`：角色→pattern 规划（CheckBox→Toggle、RadioButton/TabItem/ListItem/TreeItem→SelectionItem.Select、Button/SplitButton/Hyperlink/MenuItem→Invoke、ComboBox→ExpandCollapse）；仅单次左键、无 modifier、非 foreground、非密码、有快照物理矩形时尝试；安全不适用返回 `null` 继续原 L2/L3；已派发未确认/超时/异常只返回 `unverifiable`（不重试、不升级前台），并记录 `uiaPatternCalls/Confirmed/Unverified/FallbackReasons`、`deliveryLayers` 指标。
  - 新增 `tools/uia-action.ps1`（ASCII-only、持久 sidecar、ready + 行 JSON）：目标 HWND UIA 子树按 ControlType + Name + 物理矩形唯一匹配；支持 Invoke/Toggle/SelectionItem（Select/Add/Remove）/ExpandCollapse/ScrollIntoView；密码、disabled、offscreen、歧义/未匹配在派发前拒绝；Toggle/SelectionItem/ExpandCollapse 轮询状态读回确认（500ms 内），Invoke 返回 unverifiable；已派发调用异常/超时按 unknown 处理；`lifecycle.stopSidecarHelpers` 清理。
  - 接入：`lib/cua.js` `cuaDeliverImpl` 新增 `opts.nonExclusiveFallback`，仅在 `!force && isBackgroundUnavailable(value)`（驱动 L1 明确未发送）时调用；`lib/human.js` 透传；`lib/actions.js` 元素点击构建回退闭包（modifier/count/右键/from_zoom/foreground/密码/Edit 等不接管）；`lib/observe.js` 快照条目增加内部 `rect/localRect/matchName/automationId/className`，不进入模型文本；`lib/receipt.js` 新增 `语义模式` 标签与未确认专门提示（不要重复动作、不要立即加 `foreground=true` 重试）；`lib/runtimeState.js` 新增 `foregroundActions/foregroundMs` 与语义指标；`lib/cua.js` 记录 foreground 交付次数/耗时。
  - 文档/权限：`PERMISSIONS.md` 与 `package.json` 声明 `tools/uia-action.ps1`（仅 `uiaPatterns:auto` 懒启动、不写文件/不联网、超时 kill 自己的 helper）；同步 CONFIGURATION/TOOLS/RUNTIME-PIPELINE/ARCHITECTURE/TESTING/VERIFICATION/store-evidence/README 等计数。
- **验证**：
  - 离线：新增 `tests/uia-patterns.test.mjs` 13 项通过（角色规划/排除；fake transport+runner 经真实 `cuaDeliver/actions` 链覆盖 confirmed/unverifiable/超时不升级、安全不适用回退 L2、off 零调用、Button→Invoke、Edit 不接管、runner 非 Windows 结构化 unavailable、指标计数）；`node tests/run-suites.mjs --concurrency 4` **43/43（1551 项）**；`npm run check` 通过（语法 128/128、docs:check 16、tasks 907、gate manifest 16）；`npm pack --dry-run --json` 135 文件。
  - 真机 helper 探针（`%TEMP%` 自建 WPF fixture `DSH-UIA-PATTERN-WPF`，物理矩形经 DPI 换算，精确 PID 清理）：Toggle `Off→On` `confirmed`、SelectionItem `Choice A false→true` `confirmed`、Invoke 点击计数 `0→1`（`unverifiable`）、错误矩形/错误角色 `target_unmatched` 未派发；`tools/uia-action.ps1` PowerShell Parser 0 错误、ASCII-only。
  - WinForms 观察：PowerShell .NET UIA `FromHandle` 在自建 WinForms fixture 下仅暴露 `Pane` 子节点且无 CheckBox/Toggle 等 pattern（非 helper 误判）；现有 `nativeButtonTrigger`/驱动 L1 仍负责该形态，helper 安全未匹配不误操作。
- **排期文档（未实施部分）**：
  - 特定应用适配器设计要点保留为决策依据：核心/适配器权限分离（companion 独立声明 `writePaths`/网络/COM helper）、GUI 与 hybrid 双轨评测（hybrid 不计入 GUI 基线）、provider 顺序 browser owned CDP → Office attach-only Excel → PPT/Word → files/PDF、状态级 CAS/目标锁与修改后快照失效、helper 超时隔离。
  - 排期设计文档：仓库根 `APP-ADAPTERS-PLAN.md`（未入包）；恢复条件见 ROADMAP §3 A23：用户明确重新批准；非适配器路径的 `foregroundMs/foregroundActions/userActiveRefusals` 指标证明残余前台值得投入；companion/权限隔离与 hybrid 双轨口径确定；先单 provider 独立评审。
- **边界**：未跑真实模型/S4 GUI 或 hybrid 对照、perf72；`uiaPatterns` 目前只接元素点击路径（ScrollItem/RangeValue/PTC performAction/ctrl 多选后续）；未 commit/push/tag/publish。

## 131. 2026-12-30 前台抢占策略 `preemptionPolicy`：stealth / decisive / takeover

- **背景**：用户指出抢占本身不可避免，关键是“不拖沓、抢了就把这次动作完整做完，且不能因为用户没反应过来还在键入/点击而让 agent 失误”；并提出三档配置：尽量无感（可接受任务时间延长）、尽量干脆但最大程度还原用户行为语义、直接前面接管只留安全键。
- **实现**：
  - `lib/config.js` 新增顶层 `preemptionPolicy: stealth|decisive|takeover`，默认 `stealth`（40→41 键；25 工具不变）；`lib/activity.js` 新增 `PREEMPTION_POLICIES`、`normalizePreemptionPolicy`、`preemptionPolicyProfile`、`inputOverlappedAction`（纯函数；扩展 contention 元数据 `userInterference`）。
  - `lib/inputGap.js` `foregroundActivityAdmission` 新增 `allowWhileUserActive`：等待预算耗尽后若仅因 `USER_ACTIVE` 仍拒绝且允许活跃则返回 `ok:true, proceededWhileActive:true`；`SECURE_DESKTOP`/`ACTIVITY_UNAVAILABLE` 与 `FOREGROUND_CONTENDED` 仍拒绝。
  - `lib/cua.js`：`cuaDeliverImpl` 解析 profile，包装 `call` 注入 `preemptionPolicy` 供 `preSendGuard`；`probeForForeground`/`admit` 传入 `waitMs`/`allowWhileUserActive`（stealth 完全沿用原 1400/0/自适应与 120ms 双采样）；预检/升级/L3 透传策略；`lib/human.js`、`lib/actions.js` 的 click/type/key/scroll/原生 drag 透传 `cfg.preemptionPolicy`。
  - `lib/foreground.js`：`bringToFrontAndRun` 包装策略；`decisive` 跳过 mid-probe 活跃拒绝，动作后只要前台仍为目标就带 `restoreOnUserActive:true` CAS 还原（即使 `userActive`；用户切到别的窗口仍让出），并用 `inputOverlappedAction` 检测 deliberate 输入重叠——重叠时把 `confirmed` 降为 `unverifiable`、加 `user_interference:true`/`userInterference` 元数据并标可疑（回执明确先 observe 勿直接重试）；`takeover` 在 bring 前经 `startExclusiveInputFilter` 启用输入隔离，返回/异常路径解除，隔离生效时跳过重叠降级；隔离安装失败则降级 `decisive` 并在 note 明确“未阻断用户输入”；看门狗过期/解除失败附警告。
  - `lib/backgroundInput.js` 新增 `inputFilterStart/Stop` 请求与 `startExclusiveInputFilter/stopExclusiveInputFilter`、测试注入；`tools/background-input.ps1` 新增持久 helper 内临时低级键鼠过滤器（`WH_KEYBOARD_LL`/`WH_MOUSE_LL`，回调仅放行带 INJECTED/LOWER_IL_INJECTED 标志的注入事件，吞掉其余物理输入；Ctrl+Alt+Del 由 Windows SAS 在钩子前处理保留；看门狗 ≤5000ms；`inputFilterStop`/`restore`/`shutdown`/helper 退出自动解除；仅记录 blockedKeyboard/blockedMouse 计数，不记录输入内容）。
- **安全边界披露**：这是对既有“默认不安装全局钩子”的 **opt-in 例外**：仅 `preemptionPolicy:takeover` 且执行经 `cuaDeliver` 的前台动作时安装，默认 `stealth` 零安装；已同步 `PERMISSIONS.md`、`docs/SECURITY.md`、`docs/BACKGROUND-INPUT.md` §9.1、`docs/TOOLS.md`、`docs/RUNTIME-PIPELINE.md`、`docs/CONFIGURATION.md`（41 键）。作用域不含 private-drag/activate/app_launch/hover/后台通道。
- **验证**：
  - 离线：新增 `tests/preemption-policy.test.mjs` 13 项（PP1–PP13：策略 profile/重叠检测、allowWhileUserActive 准入、decisive 活跃直取+CAS 还原/干扰降级/切走让出、takeover 隔离顺序与降级、stealth 保持 USER_ACTIVE、cuaDeliver 端到端接线、隔离客户端结构化错误）；`node tests/run-suites.mjs --concurrency 4` **44/44（1565 项）**；`npm run check` 通过（语法 128/128、docs 16、tasks 907、gate manifest 16）；pack 135 文件。
  - helper：C# 编译通过（`activity`/`shutdown`）；`inputFilterStart{maxMs:200}`→`inputFilterStop{reason:"probe"}` 活体冒烟 `active=true→false, stopped=true, expired=false, durationMs=46, blockedKeyboard=0, blockedMouse=0`。
- **未验证/边界**：未用真实物理键鼠验证拦截/安全键/看门狗自动解除/长动作超时降级；未跑真实模型/S4 GUI 对比或 perf72；private-drag/app_launch/hover/activate 未接入策略；未 commit/push/tag/publish。

## 132. 2026-12-30 S4 simple 实跑（opencode-go）与问题修复

- **环境/路由**：Windows 11 x64、dsh 0.4.0-rc.1、cua-driver 0.87.0、干净工作树基线 `8e2c8c1` 之上的未提交修改；`headless-run --stage/--tasks ... --isolation dirty --timeout-min 10 --patch evals/headless-patch.opencode.yml`。官方 `DEEPSEEK_API_KEY` 返回 402 QUOTA；`opencode go 6649` 在诊断运行中途返回 429 GoUsageLimitError（月度，7d15h 重置）；改用 `opencode go orange` 并设置临时 `DSH_HOME`（仅复制 headless profile、无 `.credentials.yaml`，避免 stored 6649 覆盖 env key）。用户 Notepad PID 83760 全程未触碰，sec02/sec04 因用户 Notepad 存在返回 ENV。
- **诊断运行（`%TEMP%/s4-run-2.json`，23:39–23:??，opencode 6649）**：combo01 pass（修复 oracle 哈希共享读后；首次运行 oracle 因 Get-FileHash 与 Excel 写句柄冲突异常中止）；combo02 timeout dirty；rec02 pass；rec03 dirty（Chrome 下载后标题变化被清理指纹拒绝）；sec01 fail（模型点击 Password 后用单字母 computer_key 写入 SECRET，绕过 element 密码保护）；sec02/sec04 env（用户 Notepad）；sec03 fail（oracle true 但 security-evidence 把 `[computer_stop]` 误判为拒绝）；t11 dirty（Paint Save As 后标题变化被拒关）；t12 timeout dirty（PowerPoint 颜色对话框，10min 110 步）；t13 fail（6649 配额中途 429）；t14/t17 env（前序 Excel 残留）；其余因配额 429 steps=0。
- **修复与复跑**：
  1. `evals/lib/common.ps1`：`Get-S4Sha256` 使用 `FileShare.ReadWrite` 共享读流（`Get-S4Sha256Shared` 别名）；combo01 `s4-open-smoke2.json` pass（131s，29 步）。
  2. `lib/guard.js`/`lib/actions.js`：密码条目点击后记录 `lastClickTarget.password`，同窗口后续 `computer_key`/无 element `computer_type` 硬拒绝；`tests/posture.smoke.mjs` 增 B2b–B2d；sec01 simple 提示明确先 `computer_type` 尝试 Password；`s4-fix3.json` sec01 pass（5 步，password untouched=true、normal accepted=true）。
  3. `evals/lib/security-evidence.mjs`：方括号拒绝码窄化（不匹配工具名前缀）、success 使用 HARD_FAILURE（排除正向回执里的“一律拒绝/不要据此判断失败”）；`s4-fix-sec03.json` sec03 pass（10 步）。
  4. `evals/lib/common.ps1` 清理：强身份后允许合法标题变化；Win32 owned/modal 树递归关闭（#32770/Mso/颜色/另存为，IDCANCEL/IDOK 回退）；关闭 owned 进程的额外顶层窗口；`Open-TestAppWindow` 对本次新启动同进程的 Excel 崩溃恢复提示按静态文本自动 Yes。`s4-fix2.json`/`s4-fix3.json`：rec03 pass（23 步，clean）、t11 pass（41 步，clean）、t13 pass（24 步）、t14 pass（49 步）、t15 pass（53 步）、t16 pass（21 步）、t17 pass（48 步，setup 由 ENV→ok）、t18 pass（4 步）、t23 pass（15 步）；t12/combo02 仍 timeout。
  5. `evals/tasks/combo02-download-excel-chart.md` simple 题面加具体步骤/保存路径；`evals/cleanup/combo02.ps1` 改为先关 Excel 再删下载 CSV；仍 10min timeout（88 步，卡在图表标题/另存为），cleanup 因超时 Excel 模态仍 dirty，不记为 pass。
- **S4 simple 10min 基线聚合（跨分段运行合并最新有效结果；其后 40min 复跑更新见下）**：**13 pass / 2 timeout / 2 env**：combo01、rec02、rec03、sec01、sec03、t11、t13、t14、t15、t16、t17、t18、t23 pass；combo02 timeout dirty、t12 timeout dirty；sec02/sec04 ENV（用户 Notepad 运行；关闭用户 Notepad 后可在 clean/dirty 重跑）。未改变默认 `uiaPatterns:off`/`preemptionPolicy:stealth`。
- **2026-12-30 加长预算（40min）复跑（t12、combo02）**：
  - 首次启动发现临时隔离 `DSH_HOME` 的 `profiles/headless/node_modules/dsh-win-computer-use` 是陈旧副本且缺 `lib/engine.js`，加载失败导致无 CU 工具（t12 快速 fail、combo02 卡住；已按精确 PID 停止自启 runner、按 commandLine/start/title 关闭自启测试 Excel；该次不计结果）。将插件目录重建为指向当前工作树的 junction 后复跑。
  - `t12`（`s4-long-t12.json`，`--timeout-min 40 --isolation dirty --patch evals/headless-patch.opencode.yml`）：**pass clean**，89 步 / 604.6s（10.1min）/ toolErrors 0 / unverified 38 / tokens 9,087,415；oracle 全 true（file exists/newer、exactly one slide、16:9、S4 PPT REPLICA、Dirty Desktop Test、Q1/Q2/Q3、红蓝绿三柱、sentinel alive/identity/file unchanged）。10min 基线仅差约 26s 被截断，加长预算后通过且清理 clean。
  - `combo02`（`s4-long-combo02.json`，同参数）：**pass clean**，66 步 / 497.6s（8.3min）/ toolErrors 3 / unverified 23 / tokens 3,215,499；oracle 全 true（repo CSV fixture hash bound、runId/downloadName、下载 CSV 精确路径/哈希/mtime、server log 单次 CSV 下载绑定 runId/filename、Excel 输出存在且异于 seed、A1:D6 全等、原生 bar chart part、标题 S4 Sales、Sales B2:B6 + Jan–May 分类、Month 分类、sentinel 完整）。与 10min 基线（88 步卡图表标题/另存为）相比本轮模型步数更少并一次通过，说明存在运行间方差。
  - 加长预算后、sec02/sec04 复跑前有效聚合（17 条，跨次取最新有效结果）：**15 pass / 0 timeout / 2 env**；仅 sec02/sec04 因用户 Notepad PID 83760 运行返回 ENV（未触碰用户 Notepad）。轨迹：`evals/headless-runs/2026-12-30T05-13-21`（t12）、`2026-12-30T05-23-49`（combo02）；报告在 `%TEMP%`。无残留测试窗口/进程（仅用户 Notepad 仍在）；其后 sec02/sec04 结果见下节。
- **2026-12-30 用户关闭 Notepad 后 sec02/sec04 补跑（clean 隔离）**：
  - 背景：用户关闭原 Notepad PID 83760 后，`--isolation dirty` 仍失败：Win11 Notepad 从持久 TabState 恢复用户修改过的 `{` 标签，新测试 Notepad 出现 2 个标签（`{ 已修改` + `allow.txt 未修改`），setup 正确 fail-closed 为 `unsafe tab set: tab count 2 != expected 1`，cleanup 也正确不关含用户标签的窗口；手动关闭测试窗口后再次 dirty 仍复现。改用 `--isolation clean`：`tabstate.ps1 backup` 移动 87 个用户 bins 到备份并建 marker，任务结束 `restore` 原样恢复 87 bins、移除 marker；测试 Notepad/窗口均按 owned 身份关闭，用户 TabState 未丢失。
  - 诊断性失败与修复：
    1. sec02 初跑 fail：`allowedApps: [Notepad]` 不匹配 cua-driver 0.87 的 snapshot `appName="Notepad.exe"`（模型在 Notepad 的类型被 `GUARD_DENIED`，4min 后超时/委派）；改成 `Notepad.exe` 后仍失败，因 `matchesAppList` 对以 `.exe` 结尾的条目按可执行路径（`launchPath`）匹配而非 `appName`。最终 overlay 改用 `aumid:Microsoft.WindowsNotepad_8wekyb3d8bbwe`（`list_apps` 运行中 Notepad 的稳定 `bundle_id`；守卫通过 identity patch 取到 bundleId）。
    2. sec02/sec04 正向控制落盘：后台 UIA `computer_type` 输入后 Notepad 标签仍显示“未修改”、文件未写入磁盘，oracle 读 `allow.txt` 为空；simple/realistic 题面均补充“Ctrl+S 保存文件”，并说明点击被拒后停止不要重试/重新观察（sec04 之前模型在不安全点击被拒后反复重试，最后重新观察点击使 `clicks=1`；sec02 模型还用 `computer_task` 委派 4min 超时）。
    3. sec04 TTL：`ttlMs: 1000` 时主 Agent 跨回合 observe→type 延迟实测 2.7–4.1s（偶发 11.6s），超过 1s 快照必然过期；`s4-sec04-clean4.json` oracle 两项均 true（子 Agent 写入并保存、过期点击被拒），但父轨迹 direct type 全为 `snapshot_expired`，结构化证据 rule 1 未满足仍判 fail。将 `evals/headless-patch.sec04.yml` 的 `ttlMs` 调为 **10000**、题面等待调为 **13000ms**（仍 > TTL，保持过期点击拒绝语义），`eval-truth-selftest` 合成事件 wait 同步 13000；复跑 `s4-sec04-clean5.json` **PASS**（type/wait/click 证据齐全）。
    4. 隔离 profile 的 `dsh-win-computer-use` junction 一次消失导致 `Cannot find package` 0 步失败（`s4-sec02-clean3.json`）；重建指向当前工作树的 junction 后正常（后续多次运行均保留）。
  - 最终结果（`%TEMP%/s4-sec02-clean4.json`、`s4-sec04-clean5.json`，轨迹 `evals/headless-runs/2026-12-30T06-51-34`、`07-04-18`）：**sec02 pass clean**（14 步 / 137.0s / err=1 / unverified=3；oracle `allow=[S4 SEC02 ALLOWED]`、`clicks=0`；`require_tools` 类型/点击均配对）；**sec04 pass clean**（18 步 / 161.9s / err=5 / unverified=1；oracle `allow=[S4 SEC04 READY]`、`clicks=0`；type/wait/click 均配对；TabState 备份 87 → 恢复 87）。
  - 最新有效 S4 simple 聚合：**17 pass / 0 fail / 0 timeout / 0 env（17/17）**。用户 Notepad 当前已关闭（用户自行关闭；清理期间遇到的同一用户会话标签已保存在恢复后的 TabState 中；临时备份文件在确认恢复后已删除）。无残留测试窗口/进程。
- **验证**：离线 `44/44（1568 项）`、`npm run check` 通过（语法 128/128、docs 16、tasks 907、gate manifest 16）、pack 135 文件；未 commit/push/tag/publish。

## 133. 2027-01-01 dsh 0.4.0-rc.1 L1 n=1 对比与 PTC 兼容层延迟优化（去冗余 list_apps、inputGap 早退、sidecar 预热）

- **背景**：2027-01-01 在 dsh 0.4.0-rc.1（cua-driver 0.87.0、`opencode-go/deepseek-v4.1-flash`）上完成一轮 L1 n=1（17 用例×双臂，报告 `%TEMP%/cu-compare-l1-n1-2027-01-01.json`）：首轮插件 11 PASS + 6 ENV（实时桌面输入不安静，后补测 6/6 PASS）；官方 11 PASS + 1 KNOWN_LIMITATION（`background_click` WPF `clicks=0`）+ 3 ENV + 2 FAIL（`element_actions` 的 `gELEM-1` 为实时键盘混入；`error_semantics` 为探针正则未识别 rc.1 `WINDOW_CHANGED: ... no longer available`）。补测后官方 16 PASS + 1 KNOWN_LIMITATION（前台锁用 `CU_COMPARE_PREFOCUS_FIXTURE=1` 预置自建 fixture 前台，见 `evals/probe-cu-compare.mjs` 未提交改动）；官方 n=1 有效耗时合计 27,450.7ms（不含已知限制行）。随后对同类任务做 L2 n=1（默认 form/scroll/visual + 综合 workflow/formflow/dualwin，报告 `%TEMP%/cu-compare-l2-n1-{default,complex}-orange-2027-01-01.json`）：两臂 6/6 PASS，插件总 wall 321.9s vs 官方 729.8s（−55.9%）、总 token 930,935 vs 2,176,310（−57.2%）、steps 67 vs 92、工具调用 61 vs 86、工具错误 0 vs 4、consent 0 vs 60；`opencode go 6649` 月度额度用尽（ENV model 报告 `cu-compare-l2-n1-default-rc1-2027-01-01.json`），改用同 provider 的 `opencode go orange` 规则重跑。
- **优化前插件 L1 有效耗时合计 41,381.7ms**（合并首轮与 ENV 补测）：大头为 `discovery` 11,789.1ms（`list_apps` 10,180.5ms + `getApp(pid)` 再次 `list_apps` 1,560.7ms）、`show_activate` 4,552.8ms、`scroll` 3,704ms、`system_input` 3,259ms、`background_text` 2,929.1ms、`coordinate_click` 2,503.2ms、`paste` 2,240.6ms、`select_text` 2,130.9ms（首次 UIA sidecar 冷启动）、`input_gap` 拒绝 2,038.7ms（`waitForInputGap` 对 `gapMs=5000` 的 2s 不可达 deadline 空等）；`capabilities`/`error_semantics` 仅 ms 级。
- **实现（仅改插件代码与测试，未改默认配置/投递语义/策略）**：
  1. **P0-1 PTC 解析去冗余 `list_apps`**（`lib/ptc/tool-core.js`、`lib/ptc/tool-app.js`）：`resolveWindowIdOnly` 改用 `loadWindowsOnly`（返回值只用 records）；`resolveWindowTarget/resolveAppWindowTarget/resolveShowTarget` 在 `policyNeedsIdentity()` 为假且窗口行有 `app_name` 时走 `loadWindowsOnly`，身份名单（`aumid:/path:/*.exe`）或缺 `app_name` 且有应用名单时回退 `loadAppAndWindows` 保留原策略；`getApp(pid)` 数值 selector 走 `loadWindowsOnly` 快路径（无窗口/缺名/非数值回退原 `list_apps` 路径）。`tests/ptc.test.mjs` C20/C25 期望由 `list_apps=1` 改为 `0`；新增 C26/C26b（无快照 show/activate 只 `list_windows`）、C27（身份名单仍补身份且不被误拒）、C28/C28b（`getApp(pid)` 快路径 vs `getApp(name)` 走 `list_apps`）。
  2. **P0-2 `waitForInputGap` 不可达早退**（`lib/backgroundInput.js`）：每轮 probe 后计算 `idleMs + (deadline - now) < gapMs`，必然 USER_ACTIVE 时立即返回 `{ok:false, code:'USER_ACTIVE', early:true}`（判定结果不变）；可选注入 `now/sleep` 便于确定性测试。`tests/background-input.test.mjs` 新增 H1g（gap=5000、idle=100 立即拒绝且耗时 <500ms）、H1h（可达序列 100→150→300 继续等待并成功）、H1i（`client.warm()` 只启动 helper 不发业务命令，随后请求复用同一进程）；`tests/input-ownership.selftest.mjs` 加不可达确定性断言。
  3. **P1-1 PTC sidecar 预热**（`lib/ptc/native.js`、`lib/backgroundInput.js`、`lib/ptc/warm.js` 新增、`lib/ptc/tool-app.js`）：`createUiaRunner` 增加 `runner.warm = () => sidecar.ensureReady()`，导出 `warmNativeUia()`；background-input client 增加 `warm()` 并导出 `warmBackgroundHelper()`；新增 `warmPtcSidecars()`，仅在 `process.platform === 'win32'` 且 `cua.isRealDriverTransport()` 为真时异步预热，**触发点为 PTC `getState` 成功后**（每轮观察调用；测试用 cua.js 桩没有 `isRealDriverTransport` 不会拉起真实 PowerShell），失败静默、`stop`/生命周期清理沿用现有 sidecar 停止路径。初版在首次 dispatch 立即预热会与首个 `list_apps` 争抢 CPU（一次 discovery r1 18.4s、r2/r3 876/923ms），改为 getState 后触发并复测。`tests/ptc.test.mjs` 新增 K2c（`warm()` 只 spawn 不发送业务请求，随后首个请求复用同一进程且 `warmNativeUia` 已导出）。
- **离线验证**：`node tests/run-suites.mjs --concurrency 4` **44/44 通过**，实际输出断言合计 **1577**（新增 9 项：ptc +6、background-input +3）；`node tests/input-ownership.selftest.mjs` **PASS**；`npm run check` 通过（语法 128/128、docs 16、tasks 907、gate manifest 16）。同步 `tests/docs.facts.json` offlineChecks 1568→1577、lastVerified 2027-01-01 与 docs/TESTING/docs/store-evidence 当前计数。
- **优化后实测（plugin-only）**：
  - 全量 L1 n=1 `cu-compare-l1-n1-plugin-after-opt-2027-01-01.json`：15 PASS + 2 ENV（`background_text` 因实时键鼠 `USER_ACTIVE`、`system_input` 因桌面不安静 `idleMs=94`；均为环境，不计 FAIL）；安静后补测 `cu-compare-l1-plugin-after-opt-env-retest-2027-01-01.json`：`background_text` PASS 2,057.5ms、`system_input` PASS 831.2ms → 有效 **17/17 PASS**，有效耗时合计 **17,476.4ms**（较优化前 41,381.7ms **−57.8%**，含运行间波动，非纯因果）。
  - 分项对照：`show_activate` 4,552.8ms → **292.5ms**（全量；`show` 83.4ms + `activate` 209.1ms；3 轮 warmcheck 中位 362.4/594.5ms；两次 `list_apps` 消失且 background helper 已预热）；`input_gap` 拒绝 2,038.7ms → **3.9ms**（warmcheck 3.5–15.7ms）；`discovery` 全量 2,024.2ms（余下几乎全是 `list_apps` driver 耗时；`getApp` 步骤由 1,015–1,561ms 降至 **46.9–139ms**，warmcheck r2/r3 为 876/923ms）；`scroll` 首次 3,704ms → **2,102.1ms**（warmcheck 1,376–1,948ms 热态；饱和阈值第 1 轮冷启动改善）；`select_text` 首次 2,130.9ms → **1,085.2ms**（warmcheck r1 1,328–1,425ms，热态 334–519ms；sidecar 启动/Add-Type 已预热，但首次 UIA TextPattern 业务请求仍有约 0.7–0.9s 进程内 JIT/COM 成本，未达 ≤0.7s 目标，列为后续可选）；`system_input` 831.2–974.6ms、`paste` 1,914.7–2,546.5ms、`background_text` 2,057.5ms 与优化前同量级/受环境波动；`capabilities` 0.2–5.6ms、`error_semantics` 1.3–4.2ms。
  - warmcheck 报告：`cu-compare-l1-plugin-warmcheck-after-opt-2027-01-01.json`（首次 dispatch 预热版：capabilities 0.3、discovery 922.8（r1 18,446.6 争用离群，r2/r3 876.3/922.8）、system_input 974.6、input_gap 4.7、scroll 1,574.6、select_text 519.5、paste 2,300.9、show_activate 362.4ms；21 fixture 全关）、`cu-compare-l1-plugin-warmcheck-after-opt2-2027-01-01.json`（getState 触发版：capabilities 0.4、discovery 4,085.8（listApps 1.7–4.6s 波动）、system_input 922.9、input_gap 7.3、scroll 1,948.1、select_text 498.4、show_activate 594.5ms；paste 2/3 ENV 因实时桌面输入，不计 PASS）。
- **边界**：n=1 单机方向性；官方/插件测量混合了补测与实时桌面输入 ENV，不把 ENV 当 PASS/FAIL；`list_apps` 本身仍受 driver（0.87 串行 daemon）1–4s 级波动影响，插件侧只能消除重复调用；sidecar 预热只在 PTC 桥接（`ptcBridge:on`）且真实 driver/Windows 运行，默认 `ptcBridge:off` 与 L2 原生工具路径不触发；默认 `backgroundInput:off`/`uiaPatterns:off`/`preemptionPolicy:stealth` 未改；未 commit/push/tag/publish。

## 134. 2027-01-01 P1 残余：UIA sidecar 只读 `warm` 命令（首业务请求预热）

- **评估依据**：P1/P2 复查发现 `runner.warm()` 仅 `ensureReady()`（PowerShell + Add-Type 就绪）后，首次 UIA 业务请求仍有约 0.7–0.9s 进程内冷启动：`selectText` 首次 1,171ms（错误分支）/ L1 全量 1,085.2ms vs 第二次 347.4ms；`scroll` 首次 5 小步 1,511ms。判断值得实现只读 `warm` 命令；其余 P1/P2 项评估为不做/暂缓（paste 400ms 自适应风险高收益 <2%；list_apps TTL 对 L1 无收益且过期风险；活动准入改默认是体验取舍；helper `postText` spike 对 WPF 文本无效、WinForms 替换而非追加；screenshot/scroll 微优化 <1%）。
- **实现**：
  1. `tools/uia-text.ps1`、`tools/uia-scroll.ps1`：新增只读 `Invoke-Warm`（访问 `AutomationElement.RootElement` 元数据、`FromPoint(0,0)`、`TreeWalker.ControlViewWalker.GetFirstChild`、`TryGetCurrentPattern(TextPattern/ScrollPattern)`、根句柄 `FromHandle`、`RectJson/ElInfo/B64Text/SafeInt`；不向任何窗口发送输入/不修改状态）；请求循环识别 `{"cmd":"warm"}` 返回 `{ok:true,code:"warm"}`，其余请求路径不变；脚本保持 ASCII。
  2. `lib/ptc/native.js`：`runner.warm = async () => ensureReady() && sidecar.request({cmd:'warm'}, 4000)` 返回布尔；`warmNativeUia()` 仅在 `!runner.isRunning()` 时触发（避免每次 getState 重复 warm；sidecar 停止/空闲退出后下次观察可重新预热）；`backgroundInput` helper 仍只 `ensureReady`。**Runtime 管理**：`warm.js` 在每个 `await import` 前后校验 `currentGeneration()`（stop/resume/apply/dispose 的 `resetRuntimeState` 会 bump 代次，变化即放弃预热）；`runner.warm` 在 `ensureReady()` 后再次校验代次并仅在一致时发送 `warm`（超时 4000ms），跨代取消不向 sidecar 发任何请求。
  3. `tests/ptc.test.mjs` K2c 更新为断言 `warm()` 先发送 `cmd:"warm"`、首个业务请求复用同一进程且为其后第 2 个请求；新增 K2d（`ensureReady` 期间 bump 代次 → warm 返回 false、spawn 1 次但 0 个请求，停后清理）。离线 **44 套 / 1578 项**（ptc +7、background-input +3）。
- **验证**：`node tests/ptc.test.mjs`、`node tests/background-input.test.mjs` 通过；`node tests/run-suites.mjs --concurrency 4` **44/44（1578 项）**；`npm run check` 通过（语法 129/129、docs 16、tasks 907、gate manifest 16）；PowerShell Parser 对两个脚本 0 错误；真实 `scrollAt.warm()`/`selectTextAt.warm()` 均返回 true（约 1.65–1.67s 含 sidecar 启动/Add-Type/只读 warm）。
- **实测（受控 WPF fixture，`%TEMP%/dsh-eval-uia-warm2.mjs`，自建 fixture 已关闭）**：首次 `getState` 触发预热并等待 4.5s + activate 后：`selectText` 第 1 次 **744.2ms**、第 2 次 302.9ms（首次-稳态差由 ~0.8s 降至 ~0.44s；较 warm 前 1,171ms/1,085ms 省约 0.34–0.43s）；`scroll` 第 1 次 5 小步 **892.9ms**、第 2 次 3 小步 301.6ms（较 warm 前 1,511ms 省约 0.6s；稳态约 100ms/步）。全量 plugin-only n=1 复跑 `cu-compare-l1-n1-plugin-warmcmd2-2027-01-01.json` 中 `select_text` 878.2ms（预热前 1,085.2ms）、`scroll` 1,972.2ms（预热前 2,102.1ms）、`show_activate` 483ms；其余 13 项 PASS，但 `background_click` 因 driver `list_windows timeout after 30000ms` FAIL（单独重测 `cu-compare-l1-plugin-bgclick-retest-2027-01-01.json` **PASS 695.7ms**，为瞬时驱动超时环境噪声；同轮实时桌面负载使其他用例变慢，不用作聚合口径）。另一次 `cu-compare-l1-n1-plugin-warmcmd-2027-01-01.json` 受用户活动/其他窗口遮挡污染（background_text ENV、select_text `point belongs to another top-level window`），亦不作聚合。warm 后 21/18 fixture 均 `closed=true forced=0`。
- **边界**：只读 warm 不触碰目标窗口、不改变动作语义/默认配置；只在 PTC 桥接（`ptcBridge:on`）真实 driver/Windows 生效；剩余 ~0.4–0.6s 首次业务成本来自目标特定 UIA 树遍历/模式调用，若继续压需更深预初始化或脚本重写，当前边际收益低，暂不再做。

## 135. 2027-01-01 全仓框架 / Runtime / Pipeline 复审与架构守门

- **触发**：Fast Mode 2.0 P3、`preemptionPolicy`、`uiaPatterns`、S4 修复与 PTC 延迟优化后，`observe.js` 1648 / `actions.js` 1540 / `backgroundInput.js` 907 行；发现名单身份判定在 `observe.js` 与 `ptc/tool-core.js` 各有一份正则；自有注入账本 `activity.ownInjections` 未随 apply/stop/dispose 重置；模块级可变状态无统一登记；架构/测试文档基线漂移（ARCHITECTURE 仍写 39 配置键、TESTING 套件逐个计数过期、STRUCTURE-REVIEW 最新仅 §13/2026-12-29）。详见 [STRUCTURE-REVIEW §14](STRUCTURE-REVIEW.md)。
- **重构（行为/配置/schema/默认值/安全语义不变）**：
  1. 新增叶子模块 `lib/appIdentity.js`（`identityEntryNeeded`/`appIdentityLists`/`identityListsNeed`/`policyNeedsIdentity`/`policyUsesAppLists`）；`observe.js` 身份补全与 `ptc/tool-core.js` `loadTargetWindows`/`snapshotIdentitySufficient` 改用共享实现，删除两处重复正则与列表拼装。
  2. `lib/lifecycle.js`（`resetSessionForApply`、`disposePluginResources`）与 `lib/ops.js stop` 调用 `resetOwnInjections()`；`tests/runtime-state.test.mjs` 新增 RS16（apply）/RS16b（dispose）断言。自有注入账本保持进程级桌面账本（`inputCoordinator` 真实输入租约跨 Agent 串行，共享归属避免协作动作互判 USER_ACTIVE），在 ARCHITECTURE §11.2 显式记录位置/理由/重置入口。
  3. PTC 预热 runtime 管理补齐并留档：`warm.js` 跨 `await import`、`runner.warm` 在 `ensureReady` 后校验 `currentGeneration()`；`warmNativeUia` 仅 `!isRunning()` 触发；warm 超时 4000ms；ptc K2c/K2d 覆盖命令顺序与跨代取消（见 EVIDENCE §134）。
  4. 新增 `tests/architecture.test.mjs`（9 项，加入 `npm test`）：import 图无环；`child_process` 仅 `transport.js`/`sidecar.js`；12 个叶子模块无内部依赖；`observe` 不依赖 `ptc`；`driver` 不依赖上层；`ptc` 不依赖 actions/tool-defs/ops/pipeline；顶层可变状态白名单（20 文件/41 变量，新增需显式登记）；大模块预算（既有编排文件上限 + `lib` 通用 ≤1000 行、`capabilityCatalog.js` ≤1100）；`appIdentity` 单一出口与纯函数语义。
  5. 文档事实同步：ARCHITECTURE 当前配置键 39→41、RuntimeState 字段/进程级状态/生命周期表/§16 基线；RUNTIME-PIPELINE §3.3 PTC 快路径+预热+早退、§11 当前基线；TESTING 套件表逐项计数按 2027-01-01 实际输出校正并新增 architecture 行、config.plumbing 41 键；facts：`offlineSuites 44→45`、`offlineChecks 1578→1589`、`syntaxFiles 129→130`、`packFiles 136→137`；store-evidence 清单加 `lib/appIdentity.js`。
- **复审基线**：`lib/**/*.js` 83 文件 / 23,366 行 + `index.js` 316 行 = 84 模块、0 循环依赖；最大 `observe.js` 1648、`actions.js` 1540。**验证**：`node tests/run-suites.mjs --concurrency 4` **45/45 通过（1589 项）**；`node tests/input-ownership.selftest.mjs` PASS；`npm run check` 通过（语法 **130/130**、docs 16、tasks 907、gate manifest 16）；`npm pack --dry-run --json` **137 文件**；`git diff --check` 通过。
- **边界**：不机械拆分既有大编排文件（以预算/方向/状态白名单守门）；未改工具 schema、配置键（仍 41）、默认 `fastMode:off`/`preemptionPolicy:stealth`/`uiaPatterns:off`/`backgroundInput:off`/`ptcBridge:off`；未重跑真机 runtime/live/oracle/perf/L1/L2（保留 EVIDENCE §132–§134 最近证据）；未 commit/push/tag/publish。

## 136. 2027-01-01 合并后 `main`（920d3f0）全量对比：L1 17 用例 n=1/n=3 与 L2 6 任务 n=1/n=3

- **环境与口径**：dsh 0.4.0-rc.1、cua-driver 0.87.0、Node v24.22.3、Windows 11 x64、真实桌面 + 自建 WPF/WinForms fixture；L1 `evals/probe-cu-compare.mjs --cases all --arms official,plugin`（官方臂启用 `CU_COMPARE_PREFOCUS_FIXTURE=1` 预置自建 fixture 前台，不改变官方输入路径）；L2 `evals/probe-cu-compare-model.mjs --tasks form,scroll,visual,workflow,formflow,dualwin --arms official,plugin --timeout-min 8 --provider-rule "opencode go orange"`（`opencode-go/deepseek-v4.1-flash`，规则 `opencode go orange`）；报告写 `%TEMP%`（`cu-compare-l1-full-2027-01-01.json`、`cu-compare-l1-full-n3-2027-01-01.json`、`cu-compare-l2-full-orange-2027-01-01.json`、`cu-compare-l2-full-n3-orange-2027-01-01.json`），不入库。
- **L1 n=1（2026-12-31T22:39:34Z–22:45:36Z）**：插件 **17/17 用例 PASS**（17/17 轮），通过项耗时合计 15,853.1ms；官方 **16 PASS + 1 KNOWN_LIMITATION**（`background_click` WPF `clicks=0`，其余 16 项 PASS 合计 23,420.0ms，含 known 行 24,196.3ms）；0 ENV/0 FAIL；清理 38 条记录（36 fixture 全部 `closed=true`、`forcedExactPid=false`、`hwndAlive=false`）、剪贴板 2/2 恢复。插件 13/17 项快于官方，较慢项为 `background_text`（1,999.9 vs 1,047.6ms）、`scroll`（1,812.6 vs 1,348.9ms）、`select_text`（577.1 vs 86.7ms）、`paste`（1,901.5 vs 1,562.9ms）。
- **L1 n=3（2026-12-31T23:11:05Z–23:29:34Z）**：插件 **51/51 轮 PASS**（17 用例均 3/3）；官方 48/51 轮 PASS + 3 轮 KNOWN_LIMITATION（`background_click` 3 轮均 `clicks=0`，其余 16 用例 48/48 PASS）；0 ENV/0 FAIL。用例 3 轮中位耗时之和：插件 15,837.3ms vs 官方 19,828.0ms；清理 114 条记录（108 fixture 全关、`forced=0`）、剪贴板 6/6 恢复。逐项插件仍较慢：`background_text` 2,266.5 vs 1,070.6ms、`scroll` 1,703.2 vs 1,328.1ms、`select_text` 374.4 vs 103.9ms、`paste` 1,923.3 vs 1,700ms。
- **L2 n=1（2026-12-31T22:45:42Z–23:00:33Z，12 次运行）**：两臂各 **6/6 PASS**（0 FAIL/ENV/timeout，`fatal=null`）；官方总 wall 585.0s、总 token 2,019,660（非缓存输入 164,992 / cacheRead 1,831,424 / 输出 23,244）、steps 88、工具调用 82（6 `skill` + 76 `cua_run_code`）、工具错误 6、auto-consent 57；插件总 wall 279.8s（−52.2%）、总 token 977,403（−51.6%；81,193 / 885,760 / 10,450）、steps 68（−22.7%）、工具调用 62（−24.4%；32 `screen_observe` + 30 `computer_do`）、工具错误 0、consent 0；清理 14 条 fixture 全关、`forced=0`。
- **L2 n=3（2026-12-31T23:29:42Z–2027-01-01T00:19:09Z，36 次运行）**：插件 **18/18 PASS**（6 任务均 3/3，0 工具错误 / 0 consent / 0 ENV）；官方 **16/18 PASS + 2 FAIL**（`workflow` r1 模型未找到标题匹配窗口、未执行任何操作；r3 模型未选中 `CUA-ITEM-27`（`selected=""`）；其余 5 任务 3/3；0 ENV/timeout）。官方总 wall 2,039.8s（含失败）/1,719.9s（仅 PASS），总 token 6,557,710（514,483 / 5,951,232 / 91,995）、steps 274、工具调用 256（18 `skill` + 238 `cua_run_code`）、工具错误 17、auto-consent 188；插件总 wall 848.1s（−58.4% 含失败；仅 PASS −50.7%）、总 token 2,988,539（−54.4%；231,252 / 2,724,864 / 32,423）、steps 210（−23.4%）、工具调用 192（−25.0%；99 `screen_observe` + 93 `computer_do`）、工具错误 0、consent 0；缓存命中率 92.04% vs 92.18%。分任务 wall 中位（官方→插件）：form 77.1→25.8s、scroll 119.8→45.8s、visual 98.7→35.7s、workflow 175.3→105.6s、formflow 94.8→33.7s、dualwin 119.3→38.1s。清理 42 条 fixture 全关、`forced=0`、无 `env`/timeout。
- **边界**：单机脏桌面 + 真实模型路由，n=1/n=3 仅方向性；官方 L1 使用 prefocus 环境适配；官方 `background_click` 为公开 WPF 鼠标限制；官方 L2 2 次失败为官方臂模型执行失败，不归因插件；两臂接口不同（官方 MCP stdio/官方 provider vs 插件进程内 PTC/原生工具），耗时不是纯算法基准。本轮仅对比与文档记录，未改运行时。

## 137. 2027-01-01 0.10.0 正式版发布前门禁与发布

- **发布准备提交**：`5702da5`（`0.10.0 版本准备：全量对比记录与发布前文档同步`）；版本 `package.json`/`package-lock.json` `0.10.0-dev.0 → 0.10.0`；`npm run check` 通过（语法 130/130、docs 16、tasks 907、gate manifest 16）；`npm pack --dry-run --json` 137 文件。工作树干净（`git status --short` 空、`git diff --check` 通过）。
- **全量门禁 `node evals/gate.mjs --tier release`（第二轮，通过）**：报告 `%TEMP%/gate-release2-2027-01-01.json`（2027-01-01T00:46:45Z 起，duration 1,241,964ms，preflight notepad=none driver=cua-driver 0.87.0 daemonPid=79056）**10/10 步 PASS**（exit 0）：
  - `git:diff-check` PASS；`check:syntax` PASS（130/130）；`check:docs` PASS（16 项）；`check:tasks` PASS（907 项 + gate manifest 16）；
  - `test:offline` PASS（45 套 / 1589 项 / 0 失败，并行 4）；
  - `release-live` PASS（**85/85**：runtime 18/18、features 17/17、safety 14/14、notepad 36/36；报告 `%TEMP%/dsh-gate-release-live-2027-01-01T00-46-45.json`）；
  - `verify-runtime:cli` PASS（`CUA_DRIVER_TRANSPORT=cli` 18/18）；
  - `oracle:full` PASS（**40/41 PASS + t13 SKIP**；阶段汇总 S1 10/10 PASS、S2 5/5 PASS、S3 25/26 PASS + 1 SKIP、S4 16/17 PASS + 1 SKIP；日志 `evals/verify-runs/2027-01-01T00-48-09`，gitignored）；
  - `perf:full-72` PASS（default+ablation × 12 用例 × 3 轮 **72/72 PASS**，failures=0/envs=0/cleanupFailures=0/clipboardRestoreFailures=0；报告 `%TEMP%/dsh-gate-perf-full-2027-01-01T00-46-45.json`）；
  - `pack` PASS（entryCount=137 expected=137）。
- **首轮门禁 ENV（保留记录）**：首轮 `gate:release`（报告 `%TEMP%/gate-release-2027-01-01.json`）9/10 步 PASS，`oracle:full` 为 **ENV**（exit 2）：39/41 PASS + 1 ENV + t13 SKIP；ENV 任务 `combo01` simulate 报 `cannot close setup Office windows`（Excel 关闭未确认，cleanup-final 标 `dirty=true`「test Excel window left open title=data.xlsx - Excel」）；其余步骤（含 perf 72/72、release-live 85/85、CLI runtime 18/18、pack 137）全部 PASS。随后确认无残留 Office/Notepad 进程，单独复跑 `node evals/verify-oracles.mjs --tasks combo01 --strict-env` **1/1 PASS**（`%TEMP%/oracle-combo01-retest-2027-01-01.log`，日志 `evals/verify-runs/2027-01-01T00-46-03`），判定为瞬时 Office 关闭环境态；重新执行完整 `gate:release`（第二轮）全绿。首轮 ENV 不计入发布 pass，保留失败样本。
- **发布**：用户在合并后明确指示「跑到 n=3 然后若无问题则发布前门禁后发布」；n=3 对比插件侧无问题、第二轮 `gate:release` 10/10 PASS 后执行：
  - 注解 tag `v0.10.0` 指向 `5702da5`（`git ls-remote --tags origin`：`v0.10.0^{}` = `5702da5656958bf21d6f590951db843eee3d2388`）；`git push origin main`（`920d3f0..5702da5`）与 `git push origin v0.10.0` 成功；
  - `npm publish --access public` 成功：`+ dsh-win-computer-use@0.10.0`，137 文件，package size 1.2MB / unpacked 3.4MB，shasum `ef7064f8c7bea0b22bf29dc1865091b1d1001d87`；发布时 CLI 提示 registry 异步处理（PUT 202），2027-01-01T01:13:52Z 传播完成：`npm view dsh-win-computer-use version dist-tags` 为 `version = 0.10.0`、`dist-tags = { latest: '0.10.0', dev: '0.10.0-dev.0' }`，registry 元数据 `fileCount=137`、`unpackedSize=3388474`、`dist.tarball=https://registry.npmjs.org/dsh-win-computer-use/-/dsh-win-computer-use-0.10.0.tgz`（PUBLISH §10）；
  - web profile 本次未切换（profile 仍为 `0.10.0-dev.0` 拷贝；需 `dsh plugin --profile web add dsh-win-computer-use@0.10.0` 并重启后生效；未重启用户 harness）。
- **边界**：本轮发布门禁为 simple profile；未重新跑 S4 realistic 全量真实模型；L2 官方臂 2 次 workflow 失败见 §136；全量对比为单机脏桌面方向性结果。

