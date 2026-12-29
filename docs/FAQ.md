# FAQ — 常见问题与易混概念

> 目的：集中回答使用者、评测者与新维护者最容易踩的坑和二义概念；本页只给结论与入口，细节链接到权威文档，不复制长文。
> 读者：使用者、集成者、评测者、新维护者。
> 状态：当前参考｜最后核对 2026-12-28（npm `latest` 正式版 `dsh-win-computer-use@0.9.0`；dev 预发布 `0.10.0-dev.0` 对应 dsh 0.4.0-alpha.1；本机 dsh 已升级 `0.4.0-rc.1`（官方 CU `0.4.0-rc.1`）并完成差异审计、链路核对与基础测试，见 [EVIDENCE §81](EVIDENCE.md)；快速模式 `fastMode: balanced` 与候选预设见 Q22 与 [CONFIGURATION](CONFIGURATION.md) §5.6；正式版仅在 dsh rc 版本发布）。
> 相关：[docs/README](README.md)（唯一文档索引与术语表） · [README](../README.md) · [TOOLS](TOOLS.md) · [WINDOWS](WINDOWS.md) · [ERRORS](ERRORS.md) · [TROUBLESHOOTING](TROUBLESHOOTING.md) · [SECURITY](SECURITY.md) · [VERIFICATION](../VERIFICATION.md)。

## 1. 启动应用为什么不要用 Win+R？

本机 Win+R 打开的是 Command Palette（`Microsoft.CmdPal.UI`），AX 树为空且拒绝前台激活/文本投递；`win` 组合键已 **fail-closed**（明确返回“不支持”，不再静默降级为单键 `win`）。启动应用用 `app_launch`（或必要时开始菜单），不要依赖 Win+R。详见 [WINDOWS](WINDOWS.md) §3 与 [TOOLS](TOOLS.md) §4.10。

## 2. 预填字段（如“另存为”文件名）怎么填？

优先 `computer_set_value(element=..., value=完整内容)` **覆盖**；`computer_type` 是追加语义，会把新文本接在旧值后面。`ctrl+a` 在 WinUI 对话框/无菜单栏窗口可能不可用，不要把它当通用清空手段。详见 [TOOLS](TOOLS.md) §4.3/§4.4。

## 3. Explorer 文件项单击后为什么打开了文件？

后台坐标点击会优先走 UIA hit-test/Invoke；在文件项上 Invoke 等于“打开”，还可能连锁打开 Photos/PDF。单选文件传 `foreground=true`；多选 Ctrl+click 因非空 `modifier` 在 Windows 已自动前台投递。详见 [WINDOWS](WINDOWS.md) §5 与 [TOOLS](TOOLS.md) §4.1。

## 4. 坐标为什么点偏了？预览图能用来量坐标吗？

`@(x,y)` 与 `computer_click(x,y)` 是窗口截图**原图像素**（`window-screenshot-px`）；宿主预览可能缩放显示，**不能**按预览显示尺寸估坐标。精确像素任务用 `screen_zoom` + `from_zoom=true`；不便估像素时可用 `relative: true`（0–999 窗口千分比，需快照截图尺寸）。详见 [WINDOWS](WINDOWS.md) §5 与 [TOOLS](TOOLS.md) §3.2/§4.1。

## 5. 第一次 `screen_observe` 失败或找不到窗口怎么办？

确认处于图形会话并有可见的普通应用窗口（headless/无桌面环境不适合桌面动作）；脚本会跳过 `0×0` shell 弹窗与驱动自身窗口。指定 `window` 未匹配时回执带候选，改用 `window_id` 重选；驱动未运行先看 [TROUBLESHOOTING](TROUBLESHOOTING.md) §2/§3。若 AX 树为空，可按模型能力选择 `native` 或 `vision`，见 [TOOLS](TOOLS.md) §3.1。

## 6. `ok:true` 就代表动作生效了吗？

不。`ok:true` 只说明“没有拒绝/未送达”；`effect:unverifiable` 表示“已送达但未确认”，必须 `screen_observe` / `computer_verify` 复核。回执文本与 `effect` 字段是模型判断状态的依据。详见 [ERRORS](ERRORS.md) §1/§7 与 [TOOLS](TOOLS.md) §9。

## 7. 模态对话框把动作卡住 30s 怎么办？

模态打开期间该进程的 UIA provider 不服务跨进程请求，驱动动作会阻塞到模态关闭；把 `timeout_ms` 调大**不是**修复。先等待 5–10s 再 `screen_observe` 确认是否“延迟成功”；标准 `#32770` 对话框按钮由 `nativeDialogs:auto` 兜底（`BM_CLICK`），标准 WinForms Button 可由 `nativeButtonTrigger:auto`（默认 off）规避触发时超时。不要连续重试/换键/activate。完整指引见 [WINDOWS](WINDOWS.md) §6.1。

## 8. `computer_activate` 和 `foreground=true` 什么时候用？

`computer_activate` 把已存在窗口前置，不启动/关闭应用，也不恢复原前台；脏桌面多窗口切换优先用它（不要反复点任务栏/Alt+Tab）。`foreground=true` 是单次动作的强制前台投递，更慢且会短暂切换焦点；只在需要真实前台焦点时用。详见 [TOOLS](TOOLS.md) §4.11 与 §7。

## 9. “S4”到底指什么？`S4_TEMP` 是 S4 阶段的东西吗？

S1-S4 是**评测任务阶段**：S1 基础功能、S2 像素定位、S3 覆盖面任务集、S4 Dirty 能力任务集；任务可同时属于多个阶段（成员合计大于任务数）。`S4_TEMP`/`S4_POWERSHELL`/`~/.dsh/s4-evals/`/`S4 Bar` 等 `S4_*` 是 0.5.4 时代冻结的兼容名，与现在的 S4 阶段无关。详见 [docs/README](README.md) §6.1 与 [TESTING](TESTING.md) §2.2。

## 10. “后台投递”和“后台输入”是一回事吗？

不是同一层。**后台投递（L1）**是驱动/消息投递层的不抢焦点通道（UIA Invoke、PostMessage），是默认投递链的一部分；**后台输入（B0/B1/B2/B3）**是插件侧对“没有可交互 UIA 元素”目标的实验消息/合成触控/光标锚定/窗口锚定通道，默认全部 off，且 B1/B2/B3 需要显式 `allowedApps`。详见 [WINDOWS](WINDOWS.md) §2 与 [BACKGROUND-INPUT](BACKGROUND-INPUT.md) §1/§2。

## 11. `app_launch` 启动的窗口为什么可能关不掉？

daemon/子进程完整性级别取决于驱动版本与启动方式：0.52.13 主 CLI 清单是 `asInvoker`，daemon 是否 High 取决于启动方式，而实测 PowerShell 子进程为 Medium（见 [WINDOWS](WINDOWS.md) §1）。非提权客户端可能因 UIPI 关不掉 High IL 子窗口。优先操作已在运行的普通应用；残留提示用户手动关闭，**不要按进程名杀**。测试/探针的清理规则见 [WINDOWS](WINDOWS.md) §7。

## 12. 密码框是怎么保护的？坐标输入也保护吗？

唯一的内容级硬拒绝是密码框**自动输入**（`computer_type` / `computer_set_value` 且目标被标记为密码）。Windows 用 UIA sidecar 结构位（`IsPassword` ∨ `ES_PASSWORD`）优先识别，失败/超时降级启发式；密码扫描现为持久 sidecar。坐标输入或未指定 element 无法预知目标，保护不生效——这是明确的能力边界，不是缺陷。详见 [SECURITY](SECURITY.md) §4 与 [ERRORS](ERRORS.md) §2。

## 13. 快照是所有 Agent 共享的吗？换窗口或换 Agent 会怎样？

不是全局共享，而是 **per-Agent 单例**：每个 Agent（含子 Agent）在 `RuntimeState`（`WeakMap<Agent, RuntimeState>` + `AsyncLocalStorage`）中维护自己的当前快照。同一 Agent 内任意窗口的新全量观察都会替换其 `snapshot_id`；不同 Agent 互不影响；没有 Agent 上下文时只读 `defaultRuntime`，不会串到上一个 Agent。`query` 是只读过滤视图，会清除该 Agent 的旧动作快照，动作前仍需全量观察。详见 [ARCHITECTURE](ARCHITECTURE.md) §6.5 与 [docs/README](README.md) §5。

## 14. `dispatcher`、`hybrid` 和 `expand` 怎么选？隐藏工具怎么调用？

默认 `dispatcher`：直接可见 `computer_do` + `screen_observe`（2 个），隐藏 23 个经 `computer_do({action:"call", tool, args})` 路由；`action:"catalog"` 看签名，`action:"status"` 看当前模式。`hybrid` 直接暴露 2 + 5 个高频动作，隐藏 18 个；适合高频动作少一层包装。`expand` 是 dsh 0.3+ 的 opt-in 实验面（按组 per-Agent 追加、只增不减、下一条模型请求生效），默认仍 `dispatcher`。注意：PTC/`run_code` SDK 只绑定直接可见工具，隐藏工具仍需经 `computer_do`；`ptcBridge:on` 时 PTC preset 额外有 `computer_cua`。详见 [TOOLS](TOOLS.md) §1/§2 与 [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md)。

## 15. 怎么确认安装的是 0.9.0 还是 0.10.0-dev.0？工作树改动算发布了吗？

npm `latest` 正式版为 `dsh-win-computer-use@0.9.0`（tag `v0.9.0`），dev 预发布为 `dsh-win-computer-use@0.10.0-dev.0`（tag `v0.10.0-dev.0`，dist-tag `dev`，对应 dsh 0.4.0-alpha.1）；用 `npm view dsh-win-computer-use version dist-tags` 复核。2026-12-27 只读 `dsh --profile web --dump-config` 观察到用户 web profile 已安装 `0.10.0-dev.0`（engines 覆盖 rc.1，未被跳过；本轮未修改用户 profile）；**工作树改动不算发布**，以 tag/npm/发布记录为准；`package.json` 当前为 `0.10.0-dev.0`，与 tag 一致。正式版仅在 dsh 进入 rc 版本后发布。安装后可用 `node verify-runtime.mjs`（期望 18/18）自检；发布细节见 [PUBLISH](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/PUBLISH.md)。

## 16. “零审批”是什么意思？会自动提权或绕过 UAC 吗？

“零审批”指插件不弹审批/确认框、不阻塞危险动作；兜底是凭据硬保护、快照 TTL/无快照拒绝、`allowedApps` 白名单（默认关）、`computer_stop` 锁存与策略模式；`extremePatterns` 只加警告注记**不阻断**。“自动升级”指投递链从后台→前台→`bring_to_front`，以及窗口级观测失败降级桌面视觉，**不是**提权到管理员；Windows UIPI、管理员窗口、UAC 安全桌面仍由 OS 决定，插件不做 UAC 自动化。详见 [SECURITY](SECURITY.md) §1/§5 与 [AUTONOMY](AUTONOMY.md)。

## 17. 为什么工具列表在会话中途不能变？`expand` 为什么还是实验性？

稳定工具面保护 prompt cache：历史实测稳定 `dispatcher` 重复命中 99.5%，而工具层变更首击只剩 0%–18%，所以 `dispatcher`/`hybrid` 的工具列表在会话内不变，旧 `dynamic` enter/exit 已删除。`expand` 是基于 dsh 0.3 工具更新协议的 opt-in 实验面：离线 71 项与 mock host 探针通过，但 2026-12-15 在 `opencode-go/deepseek-v4.1-flash` 回退路由的 3×3 实测中没有重复步数收益、总 token 更高，且该路由未声明 `toolUpdate`；真实 DeepSeek 主路由（addition-only）未测。因此保持 opt-in、默认 `dispatcher`，不宣称缓存优化。详见 [DYNAMIC-SURFACE](DYNAMIC-SURFACE.md) §5.3 与 [EVIDENCE](EVIDENCE.md) §49。

## 18. 测试/探针留下窗口怎么办？为什么不能按进程名杀？

Win11 记事本单进程多窗口/多标签，进程可能同时持有用户未保存文档；按进程名杀会误杀用户文档。测试/探针按唯一标题、精确 HWND、task state 与启动时间判断归属，只关闭自己创建的对象；证明不了就如实报告 leftover/dirty。`live-action.e2e` 与探针清理只按精确 HWND 用 UIA `WindowPattern.Close` 或任务专属规则处理，绝不按进程名杀。详见 [WINDOWS](WINDOWS.md) §7 与 [TESTING](TESTING.md) §5。

## 19. `ax`、`native` 和 `vision` 三种观察方式怎么选？

`ax`（默认）读 AX/UIA 树并输出编号与坐标，零视觉 token，适合原生应用；`native` 返回窗口截图像素直读，需要当前模型支持 image 输入，适合 Canvas/游戏/Electron 或树为空；`vision` 走宿主 `llm` 视觉观察者（无 key/不支持时可回退 GLM），用于主模型不支持图片输入时。窗口级观测被拒绝时可能降级为桌面级视觉采集（`mode=desktop-visual`，桌面像素，不能直接用于窗口动作）。详见 [README](../README.md) 与 [TOOLS](TOOLS.md) §3。

## 20. 验证/测试数字应该看哪里？历史数字为什么和当前不同？

当前事实只以 [tests/docs.facts.json](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/tests/docs.facts.json)、[VERIFICATION](../VERIFICATION.md) 与 [TESTING](TESTING.md) 为准；每类事实的单一权威来源见 [docs/README](README.md) §4。当前离线基线（2026-12-29 工作树，0.9.0 后未发布改动；含 `fastMode: balanced` 实现与输入所有权根治第一批）是：42 套 / 1537 项离线检查，`npm run check` 通过（语法 127/127、`docs:check` 16 项、tasks 校验 907 项），pack 131 文件；dsh 0.4.0-rc.1 真机已验证：`release-live` 85/85（runtime 18/features 17/safety 14/notepad 36；[EVIDENCE §117](EVIDENCE.md)）、`verify-runtime` MCP+CLI 18/18、host 探针 restart 12/12 / fork 10/10 / ptc 8/8 / rc3 13/13 / task 6/6；历史 rc.1 基础真机 `release-live` 81/81、官方臂只读/后台冒烟 3/3 PASS、前台 3 例环境 `FOREGROUND_DENIED`（[EVIDENCE §81](EVIDENCE.md)）；alpha.1 的 systemInput/PTC normalized/键名规范化与外部输入探针见 [EVIDENCE §78](EVIDENCE.md)；历史全量 oracle 40/41 + t13 SKIP、perf 72/72 与 rc.5 基础记录见 [EVIDENCE §63/§69/§75/§76](EVIDENCE.md)，alpha.1 迁移见 [EVIDENCE §77](EVIDENCE.md)。带日期的旧数字（例如当时任务集 23 条的 22/23、或 0.7.0 发布前的旧计数）只在 [EVIDENCE](EVIDENCE.md) 与明确标注“当时/历史”的上下文中有效，不应当作当前基线。逐轮探针输出与失败样本统一追加在 [EVIDENCE](EVIDENCE.md)。

## 21. 官方 Computer Use 是什么？本插件和它是什么关系？

“官方 Computer Use（官方 CUA）”指 DeepSeek Harness（dsh）内置的 Computer Use：`@deepseek-ai/dsh-computer-use` provider 槽 + 共享库 `@deepseek-ai/dsh-cua` + Windows 后端 `@deepseek-ai/dsh-cua-windows`（MCP profile 为 `@deepseek-ai/dsh-cua-mcp`）；官方文档见[自动电脑操作](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/guide/computer-use.zh.md)与[计算机操作子系统](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/computer-use.zh.md)。本插件 `dsh-win-computer-use` 是独立实现（消费 `cua-driver`），**不注册**官方 `computerUse` 槽位、不提供 `cuaAccess`/逐应用同意 UI，也不使用 `dsh-cua-windows` helper。**dsh 0.3.0-rc.3+ 官方自动电脑操作默认开启**（`ui-cua.enabled` 默认 true）：若同时启用本插件会共享同一桌面，`computer_do({action:"status"})` 会提示只启用一套，建议在 profile 的 `cordis.patch.yml` 设置 `ui-cua.enabled: false`；官方 provider 默认开启且 Chat 预设只允许 `web_search`/`web_fetch`，会过滤本插件在 Chat 模式的工具，桌面任务请用 Standard/PTC 模式。当前兼容实测基线为 dsh 0.4.0-rc.1（官方 CU 0.4.0-rc.1；差异审计与基础验证见 EVIDENCE §81；0.4 alpha 官方 CU 的 API/系统输入/动画/MCP 变化见 §77，alpha.1 对比见 §79）；同机同模型对比最近记录于 2026-12-24 在 dsh 0.4.0-alpha.1（插件 L1 17/17、官方 15/17 含 WPF `background_click` 已知限制与 `show_activate` 环境，L2 默认三任务插件 9/9、官方 8/9+1 ENV，综合任务见 EVIDENCE §79/CU-COMPARE §0）；rc.1 仅完成双方协议冒烟（插件 3/3、官方只读/后台 3/3、前台环境 `FOREGROUND_DENIED`），完整对比未在 rc.1 重跑；同机同模型实测与官方来源/版本引用见 [CU-COMPARE](CU-COMPARE.md#11-官方-computer-use定义与引用) 与 §2–§4。

## 22. 有没有“快速模式”？怎么在不改默认的情况下提速？

有 **opt-in 的 `fastMode` 配置键**（默认 `off`；顶层 39 键、25 工具面、零审批默认均不变）。设为 `fastMode: balanced` 后，仅对默认/`ax` 且可交互元素 >60 的大 AX 树自动启用 `detail=compact` + `max_nodes=32`；小窗口保持默认；显式 `detail`/`max_nodes` 独立覆盖，`force:true` 恢复完整树；query/annotate/ocr/depth/native/vision 与 PTC `getState` 不受影响。注意 compact 省略值/坐标，读值或需要坐标时用 `detail:"default"`/`force:true`；目标在 32 外可用显式 `max_nodes`/`query` 找回。另有手动候选预设（独立于 `fastMode`）：`imageDedup: auto`、`batchMode: on`、可选 `ptcBridge: on`；`observeDedup: brief` 仅作 A/B 候选。真实模型结果：`detail+max_nodes` 指导式 A/B 字符降约 71.6%、billable 降约 47.8%；`computer_batch` 指导式 A/B steps -50%、wall -36.9%、prompt tokens -53.7%（[ENHANCEMENTS-AB](ENHANCEMENTS-AB.md) §3.4）；但 E1 无指导快速预设未自动生效（两臂均未调用 `computer_batch`），引导实验也未能让模型稳定自选，故 `batchMode:on` 仍需用户/任务提示；`imageDedup:auto` 仅同字节帧命中，尚未在真实模型任务中量化（E0 6 次重复观察仅 2 次跳过）。`fastMode: balanced` 的负向/边界评估见 [EVIDENCE](EVIDENCE.md) §86–§88：小窗口读值 3/3、边界目标 31/70/95 3/3，目标在外可经显式 `max_nodes`/`query` 恢复；无条件 compact+32 小窗口有失败风险（2/3）。规划、指标与实验见 [FAST-MODE-PLAN](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/FAST-MODE-PLAN.md) 与 [CONFIGURATION §5.6](CONFIGURATION.md)。
