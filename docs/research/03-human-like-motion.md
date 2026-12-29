# 03 — 真人轨迹/输入拟真（Human-like Motion & Input Realism）：产品问题②调研

> 目的：回答产品问题②“真人轨迹/输入拟真”——在**已授权且目标软件/网站条款允许**的桌面自动化中，如何减少机械感、改善可访问性/减少误判；同时盘点当前实现（`lib/human.js` 等）的能力与差距，给出分层设计、配置建议、风险边界与度量方案。
> 读者：维护者、评测者、集成者、安全/合规审查者。
> 状态：研究/设计调研（只读代码审计 + 文档核对 + 公开文献综述）。**本次未运行任何真机/桌面/驱动/模型评测，未改代码/配置；唯一写入文件即本文件。**
> 相关：[CONFIGURATION](../CONFIGURATION.md) · [AUTONOMY](../AUTONOMY.md) · [WINDOWS](../WINDOWS.md) · [ENHANCEMENTS-AB](../ENHANCEMENTS-AB.md) · [EVIDENCE](../EVIDENCE.md) · [FAST-MODE-PLAN](https://github.com/orangeofcarl0-sys/dsh-win-computer-use/blob/main/FAST-MODE-PLAN.md) · [DESIGN-PRINCIPLES](../DESIGN-PRINCIPLES.md) · [TOOLS](../TOOLS.md)。

> **合规边界（先读，必须遵守）**
> 1. 本报告只服务**已获授权、且目标软件/网站/平台条款明确允许的桌面自动化**，目标是：降低交互机械感、改善可访问性（例如需要稳定悬停/按压时长的场景）、减少因过快/过齐/无停顿造成的误判。
> 2. 本报告**不提供**针对任何具体平台、网站或软件的绕过反机器人、风控、身份验证、限流、付费墙、封号或检测系统的可操作方案；**不写** evasion playbook，不提供 selector、绕过步骤、时间表调参、指纹伪造清单，也不建议针对任何具体检测系统做对抗式调参或“拟真度对抗测试”。
> 3. “规避风控”在本报告中仅作为**风险说明**与**合规不做事项**出现（§5）。公开文献综述仅是输入生物特征与人类运动的科普与设计参考，不构成对任何检测系统的规避指导。
> 4. 若目标出现验证码、登录挑战、人机验证、异常风控提示或条款不允许自动化，正确做法是**停止自动操作并交还用户**，而不是调整轨迹参数。

---

## 0. 结论摘要

1. **现状本质**：本仓库目前没有真正的“真人输入模型”。唯一与拟真相关的是**装饰性虚拟光标滑行** `cursorMotion`（`off | auto | human`，默认 `auto`），而默认 `auto` 在所有后台/自动投递路径上**不滑行**，仅在确定前台路径做**单次终点移动**；`human` 是**固定 5 段线性插值 + 正弦弧 + 固定 70ms 间隔**的旧演示档，没有随机性、速度曲线、过冲修正或种子（`lib/human.js:16-27, 55-112`；`lib/actions.js:445-487`）。
2. **键盘/滚动/点击/双击/悬停没有人类时序**：`type_text` 整段派发（`lib/actions.js:556-639`），`press_key/hotkey` 无 hold 时长参数（`lib/actions.js:652-778`），`scroll` 只有 `direction+amount`、一次调用（`lib/actions.js:781-833`），双击由驱动 `count=2` 一次完成、插件不控制两次点击间隔（`lib/actions.js:529-534`）。**拖拽是唯一有部分时序参数的动作**：`steps`/`duration_ms`/`dwell_ms`（默认 20/500/0），但私有 helper 是**匀速线性插值** + 固定 100ms 按下停留 + 6px 阈值前导 + 70ms 抬起收尾（`tools/private-drag.ps1:303-346`）。
3. **“避免真人输入冲突”与“拟真”是两件事**：`inputGapMs`（默认 0）是在系统输入前等待最近键鼠空闲（`lib/inputGap.js`、`lib/backgroundInput.js:272-290`），属于门禁/安全边界，不应复用为拟真节奏参数；它只读 `GetLastInputInfo` 的空闲毫秒，不是安全边界。
4. **延迟约束已很硬**：历史实测驱动单次 `move_cursor` 在 Windows 上约 2–3s，旧 5 段弧线让一次前台点击多花 12–15s（`lib/human.js:46-50`）；C28 已把装饰移动从后台/自动路径彻底移除（EVIDENCE §64）。0.87 默认后 `coordinate_click` 中位约 1293.9ms（EVIDENCE §105），0.87 MCP 调用必须串行（`lib/cua.js:117-121`）。**任何拟真都只能 opt-in、只能限定在确定前台/系统输入路径、必须有延迟上限。**
5. **建议路线（§4）**：把“拟真”做成**分层的 opt-in 运动生成器**（纯 Node、确定性种子、可关闭），优先做**轨迹生成（P0，前台坐标点击/拖拽）**，其次**拖拽速度曲线与 dwell（P0/P1，改动最小）**；键盘时序（P1）与滚动惯性（P2）需要驱动侧或私有 helper 支持，**反对**用多段 `type_text` 分块模拟逐字输入，**反对**伪造打字错误。配置上优先**不新增顶层键**：扩展 `cursorMotion` 枚举加 `natural` 档（保留 `human` 为 legacy 冻结语义），`fastMode: balanced` 下强制降级；若需要可调参数再考虑新增 1 键（39→40，需同步 `docs.facts.json` 等）。
6. **合规结论**：拟真是“自然交互/可访问性”特性，不是反检测工具；不承诺也不会测试对任何平台风控/检测系统的规避效果。默认必须关闭，开启须用户显式配置并告知；日志默认不落原文，拟真只记录参数/种子摘要。

---

## 1. 范围、方法与证据等级

### 1.1 方法

- **代码审计（只读）**：`lib/human.js`、`lib/actions.js`、`lib/cua.js`、`lib/ops.js`、`lib/observe.js`（坐标/origin 部分）、`lib/config.js`、`lib/inputGap.js`、`lib/backgroundInput.js`（`waitForInputGap`）、`lib/privateDrag.js`、`tools/private-drag.ps1`、`lib/trajectory.js`、`tests/human.click.mjs`、`lib/driver/capabilities.js`。
- **文档核对**：`docs/CONFIGURATION.md`（39 键）、`docs/AUTONOMY.md`、`docs/WINDOWS.md`、`docs/ENHANCEMENTS-AB.md`、`FAST-MODE-PLAN.md`、`docs/EVIDENCE.md`（§47/§64/§97–§105 等）、`docs/TOOLS.md`、`docs/TRAJECTORY-ANALYSIS.md`、`docs/ARCHITECTURE.md`。
- **公开文献综述**：Fitts's law、minimum-jerk、sigma-lognormal、motor noise、overshoot/修正、keystroke dynamics（hold/flight）、reaction time、dwell、double-click、scroll 惯性。**说明**：本次网络检索环境对多数页面抓取受限；带链接条目为公开书目信息，个别 DOI/页面未逐页联网核验，正式引用前请以出版方页面为准。

### 1.2 证据等级标记

| 标记 | 含义 |
|---|---|
| 【代码】 | 本次直接读到的仓库代码/配置事实，附文件与行号 |
| 【实测】 | 仓库文档（主要是 EVIDENCE / ENHANCEMENTS-AB）已记录的真机/模型测量，附章节 |
| 【文献】 | 公开论文/文档/操作系统文档的既有结论或常见量级 |
| 【假设】 | 本文推断或设计建议，尚未在本仓库测量，需要后续实验校准 |

---

## 2. 人类鼠标/键盘/滚动/拖拽行为特征综述

> 先给一张总表，再逐项展开；每节区分“有文献支持的结论”与“常见误区”。

| 通道 | 有文献/系统文档支持的特征 | 对 CU 插件最相关的含义 |
|---|---|---|
| 指向运动 | 运动时间随距离增大、随目标宽度减小（Fitts 定律）；轨迹近似平滑但在小目标/长距离下出现多段修正；速度先升后降、峰值在路径中段 | “时长/曲线/过冲”应由距离与目标尺寸决定，而不是固定 5 段 |
| 运动噪声 | 运动噪声强度随信号增大（signal-dependent noise），并非白噪声；生理性震颤/传感器量化同时存在 | 抖动用“速度相关 + 平滑相关噪声”建模，而不是 `Math.random()` 抖动 |
| 过冲与修正 | 一次弹道主运动 + 1–3 次视觉引导的修正子运动；过冲/欠冲都常见；目标越小/速度越快越明显 | 单条 Bezier 直线到点反而最“不像人”；修正子运动可小幅提升拟真 |
| 反应/停顿 | 简单视觉反应时约 150–250ms；选择反应时随选项数对数增长（Hick–Hyman）；指向后点击前有短暂驻留 | 停顿主要由“理解/决策”驱动（在 CU 里是模型推理耗时），额外人为停顿收益低、成本高 |
| 键盘 | 有 hold time（按下到抬起）、flight time（抬起到下一次按下）、digraph latency（按下到按下，= hold + flight）；连续快速键入可出现负 flight（rollover）；打字速度/错误率个体差异大 | 仅当驱动能表达 hold/flight 时才值得做逐键时序；否则不要假装 |
| 滚动 | 物理滚轮是离散刻度（Windows `WHEEL_DELTA=120`）；人滚动是“一小串刻度 + 停顿阅读 + 再滚”；触控板有抬起后的惯性衰减 | 拟真滚动 = 分簇 + 停顿 +（可选）惯性；单次 `amount` 整数无法表达 |
| 点击/双击 | 正常点击按住约几十到一百多毫秒；系统双击间隔默认约 500ms（可调），人在熟练时双点间隔通常更短 | 插件目前只有 `hold_ms`（0.52.13 不支持）与驱动 `count=2`，无插件级按压缩短/双点间隔控制 |
| 个体差异/疲劳 | 速度、抖动、停顿高度个体化；长时间操作后速度下降、变异性上升；同一个人跨会话重复度也有限 | 用“参数分布 + 每局种子”而不是固定参数；不追求（也不应追求）“伪装成某个真人” |
| 可访问性 | OS 级 dwell click 允许 0.2–2s 驻留触发点击；WCAG 2.5.2 要求按下后移出/抬起可取消（指针取消语义） | 悬停驻留、按压时长既服务拟真也服务可访问性；过冲/抖动会与“精确点击”冲突 |

### 2.1 轨迹几何与运动学

- **Fitts 定律【文献】**：Fitts (1954) 提出运动时间与 `log2(2D/W)` 线性相关；MacKenzie (1992) 的 Shannon 形式为 `ID = log2(D/W + 1)`、`MT = a + b·ID`，吞吐量 `TP = ID/MT`（bits/s）。含义：**运动时长应该是距离与目标宽度的函数**；固定时长/固定分段数不符合指向运动的经典规律。常见量级：鼠标吞吐量约 3–5 bits/s、斜率 `b` 约 100–150ms/bit（随设备/人群/练习变化，具体数值需本地基线，不作硬性承诺）。
- **Minimum-jerk【文献】**：Flash & Hogan (1985) 用“最小化加加速度平方积分”解释自愿到达运动，得到五次多项式位置曲线 `x(τ) = D(10τ³ − 15τ⁴ + 6τ⁵)`（`τ = t/T`），速度呈对称钟形、端点加速度/加加速度为零。后续最优反馈控制（Todorov 2004）与信号相关噪声理论（Harris & Wolpert 1998）把它视为更一般最优控制的特例——即它**是描述性近似，不是唯一真理**。
- **Sigma-lognormal【文献】**：Plamondon (1995) 把快速人运动速度表示为若干对数正态基元之和，能描述**非对称**速度剖面（上升快、下降慢）和复合笔画；广泛用于签名/手写合成与验证。对鼠标轨迹的启示：真实速度曲线常**不对称**、常由**多个基元**组成；只用对称钟形也只是一个起点。
- **真实鼠标轨迹的常见形态【文献+假设】**：一次指向通常由 1 次弹道主运动和 1–3 次修正组成（见 §2.2）；路径相对起点-终点直线略有弯曲，弯曲随目标变小、速度变快、方向（水平/垂直、左右/上下）而变；短距离移动更慢、更抖动；终点附近速度下降并有微小驻留。**注意**：具体鼠标曲率/速度分布受 DPI、指针加速曲线、屏幕缩放与个体习惯强烈影响，本文不引用未经核验的精确数值。

### 2.2 运动噪声、过冲与修正

- **噪声是信号相关的【文献】**：Harris & Wolpert (1998) 指出运动指令噪声的方差随指令幅度增大（signal-dependent noise），因此快速/大幅度运动比慢速/小幅运动绝对误差更大；Faisal, Selen & Wolpert (2008) 综述了神经系统多来源噪声（含乘性与非乘性成分）。因此“在轨迹上叠独立同分布白噪声”既不像人也不是物理上的好模型；更像是**随速度增大的平滑噪声**。
- **过冲/欠冲与修正子运动【文献】**：Woodworth (1899) 的两成分模型（初始冲动 + 视觉修正）与 Meyer et al. (1988) 的优化子运动模型（主弹道子运动 + 视觉引导修正子运动，呈速度-准确性权衡）是经典框架；Elliott et al. (2001) 回顾了该模型。实际表现：快而小的目标上常见过冲再回拉（或欠冲再补进）；修正次数随 Index of Difficulty 上升、随练习下降。
- **对设计的含义【假设】**：与其“把贝塞尔画得更弯”，不如实现 **(a) 距离/ID 驱动的时长 → (b) 非对称速度剖面 → (c) 小概率过冲 + 短修正子运动 → (d) 速度相关平滑噪声 → (e) 末点精确落回目标**。末点必须精确等于目标坐标（避免落在控件外缘/缝隙）。

### 2.3 停顿、反应与决策

- **反应时【文献】**：成年人简单视觉反应时约 150–250ms；二选一/多选反应时随选项数对数增长（Hick 1952；Hyman 1953），斜率约 100–150ms/bit 量级。运动准备/启动（pre-movement time）常在 150–400ms。
- **驻留（dwell）【文献+系统文档】**：点击前人手通常在目标上短暂停留（数十至数百毫秒）；OS 可访问性 dwell click 允许用户把驻留时间设为约 0.2s 到 2s（如 Apple Dwell Control 的时间滑块与 AssistiveTouch 预设；Windows 生态的 dwell click 工具常见默认约 0.5–1.2s）。因此**可配置的点击前驻留**同时服务“拟真”和“可访问性”，而不是只为“像人”。
- **动作间停顿【假设】**：在真实人机交互中，观察界面→理解→决定→动手之间的停顿通常是数百毫秒到数秒，远大于指针运动本身；而在本插件里这段“思考时间”已经由模型推理+工具往返（实测动辄数百毫秒到数秒，见 EVIDENCE §101/§105）天然承担。**人为再加“思考停顿”收益低、延迟成本高**，只建议在连续前台动作之间加极小可选间隔。

### 2.4 键盘：hold / flight / 节奏与错误修正

- **基本量【文献】**：keystroke dynamics 用 hold time（键按下到抬起，也称 dwell time）、flight time（前一键抬起到下一键按下）、digraph latency（前一键按下到下一键按下，等于 hold + flight）（Killourhy & Maxion 2009；CMU 基准数据集 51 人、每人固定口令 400 次）。常见量级：普通键按住约 50–120ms；正常打字相邻按键间隔约 100–300ms；熟练打字者更快，且可因 **rollover**（下一键先于上一键抬起）出现**负 flight time**。
- **节奏结构【文献】**：击键间隔不是独立的——受词长（熟悉词更快）、是否同指/同手（同指连击更慢）、标点/大小写/中英文切换（更慢）、词边界（略长）影响；错误率因人群与文本约 1–4%，修正方式包括立即退格与词后修正（Dhakal et al. 2018，1.36 亿次击键的观察研究）。这些结论支持“逐键间隔有结构、有方差、有词级节奏”，而不是均匀随机。
- **对 CU 的含义【假设】**：插件现在 `type_text` 是整段交付（UIA ValuePattern/驱动键入）；普通 `press_key` 一次调用没有按住时长参数；`hold_ms` 仅 click 有且 0.52.13 不支持。**没有驱动级 hold/flight 参数时，用多段 `type_text` 或私有逐字符 SendInput 硬凑逐键时序风险高**（见 §4.4）。此外**不应故意制造打字错误**：错误修正会增加任务不确定性、误触风险与失败语义复杂度，“自然”不等于“必须打错”。

### 2.5 滚动与惯性

- **滚轮【系统文档+文献】**：Windows 滚轮消息以 `WHEEL_DELTA = 120` 为单位（一个刻度），应用再按“每格行数”设置换算为滚动距离。人的滚轮操作是**离散小簇**（1–5 格）+ 停顿（阅读/定位）+ 必要时反向微调，不是精确等间隔。
- **触控板惯性【文献】**：触控板/精确滚动设备连续上报小增量，并常在手指抬起后继续按衰减曲线惯性滚动（Android/Chrome `fling` 的常见实现是速度衰减常数模型）。鼠标滚轮通常没有惯性，但系统“平滑滚动”动画会带来类似观感。
- **对 CU 的含义【假设】**：若驱动只接受“方向+格数”，拟真滚动只能做“**拆簇 + 簇间停顿 + 小幅随机化格数**”（多次驱动调用，延迟线性增加）；惯性需要私有 helper 发送 `MOUSEEVENTF_WHEEL` 增量序列，属于 P2。

### 2.6 点击按压与双击间隔

- **按压时长【文献+假设】**：普通鼠标点击 down→up 约 60–150ms（常见 80–120ms）；慢速/谨慎点击更长；触控板点击更短。WCAG 2.5.2（Pointer Cancellation）要求“抬起（up-event）才触发动作、按下后移出/取消不应生效”，这说明**按压缩短/延长与按下-抬起分离**有可访问性意义，不只是拟真。
- **双击【系统文档】**：Windows `GetDoubleClickTime()` 默认约 500ms（可调，用户可在系统设置中修改），并配合双击空间容差。熟练用户的双击间隔通常短于系统上限（约 150–300ms 常见）。插件目前 `double_click` 直接向驱动发 `count=2`，两次点击的间隔与每次 down/up 时长由驱动内部决定，**插件侧没有测量也没有控制**；`tests/human.click.mjs` H15 只断言 `count===2` 透传。

### 2.7 拖拽

- **拖拽运动学【文献+假设】**：拖拽 ≈ “初始按压 → 短暂静止（down→开始移动约 50–150ms）→ 快速主拖动 → 接近目标时减速 → 落点前驻留（dwell，50–200ms；文件夹悬停展开常需 500–1000ms，见 `docs/TOOLS.md` §4.7 的 dwell 用法）→ 抬起”。路径通常略带弧度，且在落点附近出现 1 次左右的位置修正。
- **现状对照**：私有 helper 已有 down 后 100ms、6px 越阈值、按 `steps/duration_ms` **匀速线性插值**、`dwell_ms` 落点停留、70ms 收尾（`tools/private-drag.ps1:303-346`），且 `steps/duration_ms` 对驱动原生 drag 也可透传（`lib/actions.js:894-909, 1091-1093`）。缺的是**速度曲线、弧线、过冲修正与起落点随机化**，而不是从零搭。

### 2.8 个体差异、疲劳与节奏

- **文献/经验【文献+假设】**：每个人的运动速度、抖动、停顿差异很大；同一个人也受设备、姿势、注意力、疲劳影响（疲劳时速度下降、轨迹变异性增大、修正增多、更慢更长的停顿）。因此拟真参数应是一个**有分布、有会话级基线**的模型，而不是“全人类平均的一条曲线”。
- **重要推论**：既然个体差异覆盖范围很宽，**任何“固定拟真参数”都既是“像某些人”也“不像另一些人”**；这从技术上说明“拟真 ≠ 不可检测”，也说明插件没有理由追求“伪装成具体某个人的生物特征”。

### 2.9 常见误区（必须避免）

| 误区 | 事实/纠正 |
|---|---|
| “加随机抖动、随机停顿就越像人” | 人的变异性主要是结构性的（距离/目标/键位/词/疲劳驱动），不是叠加均匀白噪声；纯随机反而产生不自然的细节（如突然反向抖动、等概率过长停顿）。【文献+假设】 |
| “曲线越弯越像人” | 大目标快速移动的轨迹往往接近直线；弯度在需要精确/远距离时增加。固定弧高（现状 40px 封顶）反而可直接从几何上识别。【假设】 |
| “必须模拟打错字再退格” | 错误修正增加任务不确定性、误触与回执不可验证风险；拟真不要求制造错误，也不承诺任何“自然的错误率”。【假设】 |
| “先思考几秒再动更像人” | 真实 CU 的“思考时间”已由模型推理与工具往返提供（数百毫秒到数秒级）；人为再加只会拖慢任务并占住前台。【实测/假设】 |
| “拟真能让自动化不被风控拦” | 风控/反机器人是多信号决策（账号、网络、环境、行为、挑战），拟真只影响其中很小一部分且不保证结果；本插件不提供、不承诺、不测试绕过。见 §5。 |
| “拟真等于可访问性” | 抖动/过冲对运动敏感用户和精确任务有害；可访问性需要的是可配置的驻留、可取消、可关闭，而不是不可控噪声。【系统文档/假设】 |
| “同一个种子固定下来更像真人” | 固定种子只用于可复现实验；线上固定会带来跨动作完全相同的轨迹形状（更机械）。线上应按动作派生种子，并避免极端形状。【假设】 |

---

## 3. 当前实现能力与差距

### 3.1 能力清单（逐函数/参数）

| 能力 | 代码位置 | 当前行为【代码】 | 拟真差距 |
|---|---|---|---|
| 光标滑行 `cursorMotion` | `lib/config.js:59`；`lib/actions.js:445-487`；`lib/human.js:55-112` | `off/auto/human`，默认 `auto`。`auto` 仅“确定前台投递”做 1 次终点移动；`background`/`auto` 的后台优先路径不滑行；`human` 保留 5 段弧线；`off` 不移动 | 无速度曲线、无噪声、无过冲修正、无种子；`human` 是固定 5 段/70ms |
| `glideCursor` | `lib/human.js:55-112` | 同目标 2s/16px 跳过；0.86 无 move/hover 时跳过；0.52+ window scope 用 `origin` 换算屏幕坐标；`tryMove` 3s 超时并吞错；`auto` 不查光标、1 次移动；`human` 查 `get_cursor_position`（1.5s 超时）→ `dist<4` 单次；弧高 `min(40, dist/2)`；5 段线性 x + 正弦 y；段间 `setTimeout(70)`；`t=1` 到终点 | 弧线是“上抬正弦”，与方向/目标尺寸无关；无时间戳采样；`MOD` 全局 `lastGlide` |
| `humanClick` | `lib/human.js:131-192` | 先滑行（`!fromZoom && glide && sx/sy`）再 `cuaDeliver('click')`；`token` 走 AX、`x/y` 走像素；`count/button/modifier` 透传；`hold_ms` 透传但受能力门禁（0.52.13 `clickHold=false` → 拒绝且不退化） | 点击前无驻留；`count=2` 双击间隔不控制；按下/抬起不可分 |
| `click / double_click / right_click` | `lib/actions.js:518-542` | 仅包装 `humanAction`；`count=2`、`button=right`；`gestureHoldMs` 校验 `hold_ms` 0–5000 与 `maxClickHoldMs`（`lib/actions.js:195-205`） | 无 hold 分布、无双击间隔分布 |
| `humanAction` 滑行触发 | `lib/actions.js:445-487` | `glide = !fromZoom && motion!=='off' && (args.foreground===true || hasModifier || cfg.deliveryMode==='foreground')`；像素模式下与 `ensurePointerCapture` 并行；`fromZoom` 驱动映射路径不滑行；**0.87 本地裁剪 zoom 被映射为窗口坐标后 `fromZoom=false`，前台时允许滑行**（`lib/actions.js:256-271`） | 仅前台坐标路径；token 前台路径走 `humanClick` 内部滑行；无“轨迹时间与 capture 并行”的预算控制 |
| `typeText` | `lib/actions.js:556-639` | 整段 `text` 一次 `cuaDeliver('type_text')`；无 element 且 1s 内刚点击同窗口时最多等 300ms 焦点 settle（`lib/actions.js:41, 51-60, 602-605`）；`text_delivery_stalled` 只加提示不重试（`lib/actions.js:548-553`） | 零逐键时序；整段调用粒度无法表达 hold/flight；300ms 是焦点稳定而非拟真 |
| `key` | `lib/actions.js:652-778` | 无修饰键走 `press_key`（后台 PostMessage 可）；组合键 `hotkey` 自动前台注入并恢复原前台；无 hold 参数 | 无按键按住时长/组合键内部间隔；XAML 走 UIA 加速器而非物理按键 |
| `scroll` | `lib/actions.js:781-833` | `direction`（up/down/left/right）+ `amount`（默认 3 格）+ 可选 `element`/`foreground`；一次 `cuaDeliver('scroll')` | 无分簇、无停顿、无惯性、无步长分布 |
| `drag` | `lib/actions.js:849-1127`；`lib/privateDrag.js`；`tools/private-drag.ps1:255-365` | 参数 `steps`(1–200)、`duration_ms`(0–10000，默认 500)、`dwell_ms`(0–2000，默认 0)、`button`、`modifier`、`from_zoom`、`relative`；`dwell>0` 或 `dragEngine=private` 或驱动无原生 modifier 时走私有 SendInput helper；否则驱动原生（payload 透传 `steps/duration_ms`）；私有 helper：前台校验 90ms → `SetCursorPos` → 40ms → modifier down → 30ms → **mouse down + 100ms** → 6px 越阈值 → 30ms → 线性插值 `sleepPer = durationMs/steps` → 落点 `dwell_ms` → up → 70ms → modifier up → 恢复前台 | 私有路径是线性匀速插值（`private-drag.ps1:326-336`）；无速度曲线、弧线、过冲；默认 `steps=20/duration=500` 是 25ms 一步的匀速 |
| `hover` | `lib/ops.js:374-447` | 非 real：窗口虚拟光标（0.52+ 加 `screenOrigin`；0.87 需先补截图上下文）；`real=true`：`scope=desktop` 屏幕坐标移动真实指针；受 `systemInput`/`realPointer` 策略与 `inputGap` 约束 | 单点跳转，无移动轨迹 |
| 输入空隙 `inputGapMs` | `lib/config.js:148`；`lib/inputGap.js:12-36`；`lib/backgroundInput.js:272-290` | 默认 0；>0 时在可能前台/系统输入前等待 `GetLastInputInfo` 空闲 ≥ gap；最长等待 `min(2000, max(200, gap*2))` ms；不满足返回 `[USER_ACTIVE]` 且未发送。`needsInputGap` 对 `deliveryMode!=='background'` 或显式前台/modifier 生效 | 这是“避让真人输入”的门禁，不是拟真；只读空闲时间，不判断手势中 |
| 重复抑制/节奏 | `lib/config.js:64, 72`；`lib/human.js:32-41` | `actionGuard` 5s 同目标重复拒绝；`verifyAfterAction` 实验性 +~2s；`glideCursor` 同目标 2s 跳过 | 没有正向“节奏”生成，只有负向去重 |
| 坐标映射 | `lib/human.js:68, 118-120`；`lib/actions.js:149-170, 256-304, 958-963`；`lib/observe.js:440-484, 782-789` | 动作坐标=窗口截图坐标（左上原点）；`windowLocalOf` 原样返回；`relative` 0–999 千分比按 `screenshotWidth/Height`（缺失回退 bounds）换算并 clamp；`from_zoom` 驱动映射（插件不手算）或 0.87 本地裁剪 1:1 映射；`screenOrigin` 仅用于屏幕绝对坐标换算；私有拖拽按 `scaleX=bounds.width/screenshotWidth` 将截图坐标映射为屏幕物理像素 | 滑行 `toMove` 只加 `origin` 不乘 `scaleX`（与私有拖拽的缩放处理不一致，见 §3.10） |
| 随机性/种子 | 全仓库 | `glide`/`drag` 完全确定性；无 `Math.random`、无 PRNG、无 seed 配置；唯一时间状态是 `Date.now()` 与 `lastGlide` | 零随机；也无法做可复现的拟真实验 |

### 3.2 `cursorMotion` 与 `glideCursor` 细节

【代码】`cursorMotion` 定义于 `lib/config.js:57-59`，注释明确“驱动单次移动约 2–3s，5 段弧线会让一次点击多花 10s+”。`lib/actions.js:445-451` 只有在 `args.foreground===true`、带 `modifier` 或 `deliveryMode==='foreground'` 时才设置 `glide=true`；`glideCursor` 自身（`lib/human.js:59-62`）还先做同目标跳过（同 `pid:window_id`、2s 内、16px 内，模块级 `lastGlide`），再探测驱动能力：

- `auto`（`lib/human.js:73-77`）：只 `tryMove` 一次到终点，不调用 `get_cursor_position`、不画弧；
- `human`（`lib/human.js:80-111`）：`get_cursor_position` 拿屏幕坐标减去 `origin` 得窗口本地起点；拿不到 `origin` 或距离 `< MIN_GLIDE_DISTANCE(4px)` 时退化为单次终点移动；否则 `arc = min(ARC_HEIGHT=40, dist/2)`，对 `i=1..5` 计算 `x=sx+(tx-sx)t`、`y=sy+(ty-sy)t − sin(tπ)·arc`，每段一次 `move_cursor`（3s 超时），段间 `sleep 70ms`，最后 `t=1` 正好到终点（不会再额外发重复移动）。

【代码】`tests/human.click.mjs:100-115` 固化了这些语义：`human` 恰好 5 次移动（H4b）、`auto` 1 次（H4）、`off` 0 次（H4c）、同目标 2s 内第二次不再移动（H4d）、0.52 window scope 坐标加 origin（H5b）、`from_zoom` 驱动路径零滑行（H9b）。

【实测】EVIDENCE §64（C28）：装饰性 `move_cursor` 仅在确定前台投递时滑行，后台/自动路径不再滑行，`background_click`/`element_actions`/`background_text` 各减少 1 次驱动调用。EVIDENCE §105：0.87 默认安装后 `coordinate_click` 中位 1293.9ms（含前台坐标点击链）。

**差距**：`human` 档是“演示级”轨迹——弧线恒定向 y 负方向（屏幕上方）弯曲、x 匀速、分段数固定、每段间隔固定在本地 70ms 但每次驱动往返耗时未计入预算；它不是（也从未声称是）人类运动模型。

### 3.3 点击/拖拽/键盘/滚动的时长预算事实

【实测】仓库已有数字（用于延迟预算，不是本文测量）：

| 项 | 数字 | 出处 |
|---|---|---|
| 驱动单次 `move_cursor`（0.52，Windows） | 约 2–3s | `lib/human.js:46-50` 注释（2026-11-15 t01 实测） |
| 旧 5 段弧线一次前台点击移动耗时 | 12–15s | 同上 |
| 0.87 `coordinate_click` 中位 | 1293.9ms | EVIDENCE §105 |
| 0.87 `background_text` 中位 | 2019.7ms | EVIDENCE §105 |
| 0.87 `ptc_paste` 中位 | default-ptc 2987.7ms；加 400ms 沉降后完整矩阵中位约 3055.5ms / 2396.4ms | EVIDENCE §98、§105 |
| 剪贴板→Ctrl+V 沉降（PTC paste） | 固定 400ms | EVIDENCE §98；`lib/ptc/tool-interact.js` |
| 点击后同窗口无 element 输入焦点 settle | 最多 300ms（1s 窗口内） | `lib/actions.js:41, 51-60` |
| `inputGapMs` 门禁最长等待 | `min(2000, max(200, 2×gapMs))` ms | `lib/backgroundInput.js:277` |
| 私有拖拽固定前导/收尾 | 前台校验 90ms + 到起点 40ms + modifier 30ms + down 后 100ms + 6px 30ms + up 后 70ms（另有每步 `durationMs/steps`） | `tools/private-drag.ps1:268-346` |
| 0.87 MCP 串行 | 0.79+ 同一连接并发 `tools/call` 被拒（`A turn is in progress`）→ 串行 | `lib/cua.js:117-121`；EVIDENCE §102 |
| 0.87 `verify-runtime`/门禁现状 | `npm test` 42 套 / 1512 项；perf 3 轮 72/72 | EVIDENCE §101/§105 |

**含义**：在 0.52 上，任何“多段 `move_cursor`”的模拟成本都是秒级/段；在 0.87 上虽然单次 `hover` 快得多，但串行 + 每段一个 MCP 往返仍不便宜。**轨迹生成必须是极少段或单次 helper 内完成**，否则拟真会被延迟彻底否决（§4.2）。

### 3.4 键盘与滚动现状的深层约束

- 【代码】`type_text` 的 payload 只有 `text`（+ 可选 `element_token`/`pid`/`window_id`）；`backgroundInput:auto` 的 B0 `WM_CHAR` 是同步 `SendMessageTimeout`（每字符最多等 1s，`docs/CONFIGURATION.md` 陷阱 14），不是节奏模型。`press_key`/`hotkey` 无 hold 参数；驱动 `0.52.13` 的 click 不接受 `hold_ms`（`lib/driver/capabilities.js:87-92`），0.87 的 click 是否接受 `hold_ms` 为未知并在失败时学习（`clickHold: null`，`lib/driver/capabilities.js:59`）。
- 【代码】`scroll` payload 是 `{direction, amount?, pid, window_id, element_token?}`（`lib/actions.js:790-801`），没有 `steps`/`duration`/`smooth`。驱动原生 drag 接受的 `steps`/`duration_ms` 可以透传（`lib/actions.js:1092-1093`），因此**拖拽是最容易先做的拟真**。

### 3.5 配置键与 39 键约束

【代码】`lib/config.js` 中与本文相关的顶层键（总数 39，`docs/CONFIGURATION.md` 与 `tests/docs.facts.json` 会校验数量）：

| 键 | 默认 | 取值 | 与拟真的关系 |
|---|---|---|---|
| `cursorMotion` | `auto` | `off`/`auto`/`human` | 唯一拟真相关开关；`human` 为显式 opt-in 旧档 |
| `inputGapMs` | `0` | 0–10000 | 用户输入空闲门禁（默认 off，零 probe），**不是**拟真节奏 |
| `maxClickHoldMs` | `5000` | 0–5000 | `hold_ms` 硬上限（不是拟真参数；0.52.13 驱动不接受） |
| `deliveryMode` | `auto` | `background`/`auto`/`foreground` | 只有确定前台路径才滑行 |
| `fastMode` | `off` | `off`/`balanced` | 快速模式必须能压制拟真（§4.9） |
| `actionGuard` / `verifyAfterAction` | `on` / `off` | — | 前者去重、后者 +~2s；与拟真叠加需预算 |
| `trajectoryFile` | `''` | 路径 | opt-in JSONL 轨迹（见 §3.6） |
| `autonomy.systemInput` | `auto` | `auto`/`ask`/`deny` | 拟真只应作用于系统输入路径，受其约束 |

**约束结论**：优先**不新增顶层键**（保持 39）；若必须细化参数，单独评审 39→40 的文档/测试成本（`lib/config.js`、`lib/config` normalize、`docs/CONFIGURATION.md`、`tests/docs.facts.json`、`tests/config.plumbing.mjs`，见 `docs/CONFIGURATION.md` §7）。

### 3.6 隐私、合规与日志影响（现状）

- 【代码】`lib/trajectory.js` 设计上**不落原文**：`text`/`value`/`goal` 等键只记 `{len, hash}`（`textShape`，`lib/trajectory.js:29-30, 206-210`），结果文本会截断（`resultHead`，`lib/trajectory.js:194`），驱动结果只留摘要；`trajectoryFile` 默认空（关闭），`DSH_CU_TRAJECTORY_FILE` 可覆盖（`lib/config.js:76`）；`docs/CONFIGURATION.md` 陷阱 5 说明开启会写本地文件、默认“无文件写入”。
- 【代码/文档】`inputGapMs` 只通过 sidecar 读 `GetLastInputInfo` 的空闲毫秒，不读取键值/内容；`docs/CONFIGURATION.md` 陷阱 22 与 `lib/inputGap.js:7` 明确：**`GetLastInputInfo` 不是安全边界**，无法判断用户是否正在手势中。
- 【代码/文档】密码框硬保护（`guard`）与 `autonomy` 策略在所有动作前执行；拟真实现必须位于这些门禁之后、不能成为绕过路径。`autonomy.systemInput` 管理显式前台/组合键/修饰键/真实指针/私有拖拽等系统输入（`docs/AUTONOMY.md` §2）；0.52 的 `move_cursor` 是驱动虚拟光标覆盖层还是真实指针取决于驱动实现与 `scope`（`move_cursor` window scope vs desktop），若拟真引起新的系统输入面，需重新核对它受 `systemInput` 约束的边界（见 §7 Q3）。
- 【假设】若未来在轨迹日志里记录拟真参数，建议只记 `{profile, seedHash, plannedMs, samples}` 等元数据，**不记**完整轨迹点序列或用户原始坐标明细（可在排障时通过独立调试开关开启），避免默认扩大本地日志中的行为数据面。

---

## 4. 分层设计方案（opt-in）

### 4.1 设计原则与硬不变量

1. **默认零变化**：默认配置下（`cursorMotion: auto`）行为与当前完全一致；`off` 完全不动；`human` 保持旧语义（`tests/human.click.mjs` H4b 等继续通过）。
2. **只在确定前台/系统输入路径生效**：后台 UIA/PostMessage/B0、`element_token` 后台点击不拟真（它们根本不移动指针，也不该假装）；`from_zoom` 驱动映射路径不拟真；`autonomy.systemInput=deny` 时无系统输入路径可用，自然无拟真；`inputGapMs` 门禁语义不变。
3. **有界**：每次动作的拟真时长有硬上限（建议默认 ≤600ms，可配硬顶 ≤1200ms），点数上限小（≤6 个驱动 move）；`fastMode: balanced` 与 `cursorMotion: off` 强制关闭；不改变任何回执的 `ok/effect/actionSent` 语义，不增加自动重试。
4. **确定性且可复现**：所有随机来自显式种子派生的 PRNG；同一 `(seed, from, to, profile)` 产生同一条轨迹；测试可用固定种子 + fake clock；线上按动作序派生、不固定单一种子。
5. **不伪造身份、不伪造输入错误、不做检测对抗**：只生成运动学形状与时间；不改变键值内容/文本内容；不模拟“真人身份”。
6. **纯函数核心**：轨迹规划与采样独立成无副作用模块（可离线单测，不触碰驱动/时钟/随机），执行器只负责按时间轴派发与取消。

### 4.2 轨迹与速度曲线生成（L1，P0）

**核心算法建议【假设，需 §6 实验校准】**：

1. **时长规划（Fitts 风格）**：由起点/终点距离 `D`（屏幕物理 px）与目标尺寸 `W`（可由快照元素 frame 或默认 24–32px 控件尺寸近似）计算 `ID = log2(D/W + 1)`；`T = clamp(Tmin + b·ID, Tmin, Tmax)`。初始参数建议 `Tmin=120ms`、`b=130ms/bit`、`Tmax=900ms`（`natural` 档），并按档位缩放（`subtle` 可更短）。
2. **位置基函数**：
   - 主运动：minimum-jerk 五次多项式 `s(τ)=10τ³−15τ⁴+6τ⁵`，`x = x0 + Dx·s(τ)`，`y = y0 + Dy·s(τ)`；
   - 非对称（lognormal 风格）：用 `τ' = τ^γ`（`γ ∈ [0.8, 1.15]` 由种子采样，`γ<1` 上升更快）近似速度偏度；不必在插件里实现完整 sigma-lognormal 基元叠加（复杂度/收益比低）。
   - 弧线：沿运动法向加 `bow · sin(πτ)`，`bow = sign · k · D`，`k ∈ [0.02, 0.06]`、`|bow| ≤ 24px`，方向（左/右弓）由种子决定；大目标快速移动取小 `k`，小目标取大。
3. **噪声**：速度相关平滑噪声：`σ(v) = σ0 + σ1·(v/v_peak)`（建议 `σ0≈0.5px`、`σ1≈1.0–1.5px`），以 AR(1) 低通序列实现（如 `n_t = ρ·n_{t-1} + sqrt(1−ρ²)·ε_t`，`ρ≈0.8`），**只在中间采样点**叠加，终点强制精确。
4. **过冲与修正**：当 `W` 小或 `T` 偏短时以概率 `p≈0.2–0.3` 生成一次修正子运动：主运动在终点前 `δ = min(0.06·D, 8px)` 处过冲，再以一段更短的 minimum-jerk（80–160ms）回到精确终点；`p=0` 可完全关闭。修正段点数 1–2 个。
5. **采样与派发**：规划 `N` 个中间时刻 `t_i`，总驱动调用数上限（建议 `N ≤ 5`，`natural` 档默认 3–4 个中间点 + 终点）；每点 `round` 到像素并 clamp 到窗口截图坐标空间；单调时间；总时长 ≤ `maxMotionMs`。若驱动未来支持 `move_cursor(path[..], duration_ms)` 或 `hover(path)`，改为单次调用，成本和精度都更好（应对上游提需求，见 §7 Q9）。
6. **执行前检查**：每次派发前（或至少每段）检查 generation/stop 锁存/前台归属是否变化（见 §7 Q1）；失败时放弃剩余轨迹并**继续原动作**（与当前 `tryMove` 吞错一致，不改变动作成败语义）。

**实现路径的现实约束【代码+实测】**：驱动 `move_cursor`/`hover` 一次只接受一个点；0.52 每点 2–3s、0.87 串行往返。因此：
- **选项 A（推荐先做）**：`natural` 档默认 **2–3 点**短轨迹（首段/弧点/终点），把每动作增量控制在“1–2 次额外驱动往返”；在 `probe-plugin-perf` 里测出真实每往返成本后再决定点数上限。
- **选项 B（要完整轨迹时才考虑）**：借鉴 `private-drag.ps1` 的模式，新增一个持久 PowerShell sidecar 在**单进程内**完成“前台校验 → MoveInput 序列（按 1–4ms 步进或 125Hz 采样）→ 恢复前台”，绕开 MCP 逐点往返。代价：UIPI/前台锁/清理锁存/`systemInput` 策略/额外进程与 `Add-Type` 冷启动，全部要重新走一遍私有拖拽已经踩过的坑；**只作为 opt-in 实验，不进默认**。
- **选项 C（等上游）**：向 `cua-driver` 提 `hover(path, duration_ms/samples)` / `move_cursor(path)` 能力请求；在获得前不伪实现。

### 4.3 点击时间（L2，P1）

- **按压时长**：仅当 `caps.clickHold === true`（0.87 起可能，需真机验证）时，`natural` 档可带 `hold_ms`：建议采样 `hold = clamp(round(N(85, 22)), 45, 180)` ms；`0.52.13` 继续 `click_hold_unavailable` 语义（0.52 不降级为普通点击，避免静默丢失）。
- **点击前驻留**：在移动结束后等待 30–90ms（`settleMs`）再点击；这与 `settleTypeAfterClick`（300ms 焦点稳定）不同，不要混淆。
- **双击**：仍交由驱动 `count=2`；插件**不**把双击拆成两次 click（会引入两次独立的守卫/重复抑制/前台切换与失败语义）。只有在驱动未来支持 `interval_ms` 时才考虑分布化。
- **可访问性**：给未来调用级预留 `dwell_ms`（已有 drag 先例）或文档化“按住点击”用法；WCAG 2.5.2 的“抬起触发”在驱动内部实现，插件不改变。

### 4.4 键盘时序（L2，P1，风险最高）

- 【代码】驱动 `type_text` 是整段；`press_key/hotkey` 无 hold 参数；0.85/0.87 的前台 `type_text` 激活时序丢首字符问题已用 `bring_to_front` 预激活修复（`lib/cua.js:216-225`；EVIDENCE §95/§102），说明**任何重排输入时序的改动都可能重新引入丢字符/焦点竞争**。
- **分层选择**：
  1. **P1 建议（驱动能力先行）**：向上游请求 `type_text(interval_ms, hold_ms, jitter_ms)` 或 `press_key(hold_ms)`；驱动内部用 SendInput/键盘事件实现，插件只传种子化参数。0.87 的 `press_key.rs` 单次 `SendInput` 发送 `[Ctrl↓, V↓, V↑, Ctrl↑]`（EVIDENCE §97）表明驱动有能力在内部插入按/放时序。
  2. **不推荐**：把 `type_text` 按词/字符拆成多次调用，在插件层 `sleep`。原因：每次调用都有 MCP 往返与串行队列成本（逐字 50 字 × 每次 50–300ms = 数秒到几十秒）；焦点/前台可能在中间变化；部分写入/失败回执语义复杂化；`text_delivery_stalled` 风险上升（EVIDENCE §101）。
  3. **不推荐**：私有 PowerShell 逐字符 SendInput。IME/Unicode/代理对/组合键/密码框/锁存/清理/UIPI 全部要重做，且偏离 UIA 无障碍路径。
- 若未来有驱动参数，建议参数模型：hold `N(75, 15)` ms 截断 [40,140]；flight（IKI）按 bigram 类别给均值（同指 1.25×，同手异指 1.1×，双手交替 0.9×，空格/词末 1.15×），`CV≈0.35–0.5`，分布取对数正态；**不生成故意错误**；额外总延迟设硬顶（如基线打字时长的 30% 或 2000ms 取小）。

### 4.5 滚动与拖拽（L2/L3）

- **滚动**：P2。`natural` 档把一次 `amount=A` 拆成 `k∈{1,2,3}` 簇，簇间 80–250ms；每簇 `amount_i` 按比例拆分并做小整数抖动（保证总和 ≥1）；需要驱动多次调用（成本线性）或未来 helper。惯性：仅由 helper 发送递减的 `MOUSEEVENTF_WHEEL` 增量（如 60→35→20→10→0，步间 16–32ms）；**鼠标滚轮通常无惯性**，默认不启用惯性，只有触控板语义才考虑。
- **拖拽（P0/P1，最容易落地）**：
  - 私有 helper 已有 `steps/duration_ms/dwell_ms` 接口，改动集中在 `private-drag.ps1:323-341` 的插值循环：把线性 `i/steps` 换成 seed 提供的采样曲线（minimum-jerk + 小弧线 + 可忽略噪声），保持“6px 越阈值 → 采样 → 落点 dwell → up”的既有顺序与清理语义；
  - 驱动原生 drag 也能透传 `steps/duration_ms`（`lib/actions.js:1092-1093`），可在 `natural` 档由插件计算 `steps = clamp(round(8 + D/60), 8, 40)`、`duration = clamp(round(220 + 0.45·D), 220, 1200)`（由距离/目标决定，外加种子抖动 ±15%）后派发；`dwell_ms` 默认仍 0，只在 `natural` 档建议 40–100ms（可配）。
  - **不改变**：标题栏拖动清快照（`lib/actions.js:928-931, 1073, 1122`）、私有拖拽失败/清理锁存（`markInputCleanupSuspect`）、不自动重试、需要 `screenOrigin` 与截图尺寸、不支持 `from_zoom`。`natural` 档的私有 helper 需要把种子/曲线参数经请求 JSON 传入（同一 sidecar 协议），**不改变回执中 `engine/sent` 语义**。

### 4.6 动作组合与停顿（L4，P2）

- 不建议在动作前加“思考停顿”（§2.3）；仅建议在**连续前台动作**（同一 `computer_batch` 或紧邻两步）之间加可选 30–80ms 小停顿，避免“零间隔连打”；默认 0。
- 观察→动作之间已有模型/驱动延迟，无需人为补齐。
- 与 `computer_batch` 的关系：批量步骤逐项走完整管线（`docs/CONFIGURATION.md` §4），若启用 `natural`，每步延迟累加，文档需提醒。

### 4.7 确定性种子与可复现实验

- **PRNG**：纯 JS 32 位 `mulberry32`/`xorshift128`（无依赖、无加密用途）；**不用于安全**，不要用 `Math.random()`。
- **种子派生**：`seed = hash(CUA_SESSION | agentKey | opSeq | pid | windowId | round(tx) | round(ty))`（FNV-1a 即可）；`opSeq` 来自 RuntimeState 的单调计数；测试/实验可通过内部环境变量（如 `DSH_CU_MOTION_SEED`，仅读取、不写入工具 schema）覆盖。
- **日志**：仅在 `trajectoryFile` 开启时追加 `motion_plan {profile, seedHash, samples, plannedMs, actualMs}`（不含明文坐标之外的额外行为数据；坐标本身已在 tool 事件中）；默认关闭时零开销。
- **测试**：规划函数用纯函数 + 固定种子断言（同种子同轨迹、不同种子不同、终点精确、单调、时长上限）；执行层用注入时钟（可测超时/取消）；不把真实 `setTimeout` 写进断言。

### 4.8 按应用/输入设备/场景自适应

- **应用类**：只有坐标/前台路径才会拟真；对 XAML/UIA 元素点击（`element_token`）保持不拟真（除非前台+坐标）；对画布/游戏/表格拖拽（私有 drag 已有）优先级高；对 `hostWindowGuard` 拒绝的宿主窗口不拟真（本来就被拒）。
- **设备/DPI**：几何参数（时长、弧高、过冲）按**屏幕物理像素**计算；派发坐标回到驱动输入空间。`relative` 0–999 已在插件内换算为截图像素；`scaleX = bounds.width / screenshotWidth` 目前只在私有拖拽里用（`lib/actions.js:958-963`），`glideCursor` 的 `toMove` 仅 `x + origin.x`（`lib/human.js:68`）。设计上应统一：**先统一到窗口截图坐标或物理坐标之一，再生成轨迹**；混合 DPI（150%+100%，`docs/WINDOWS.md` 头部环境）需要专门测试。
- **目标尺寸**：元素模式可从快照 `entry.frame`（w/h）取 `W`；坐标模式只能取默认 `W_eff ≈ 24–32px`（或由 `nearestEntry` 24px 邻域近似，`lib/human.js:262-274`）。
- **场景开关**：`fastMode: balanced` → 强制 `natural→auto`；`deliveryMode: background` → 无滑行（现状）；`systemInput: deny` → 无系统输入可拟真；`autonomy.guarded` 询问之后才产生拟真（顺序不变）。

### 4.9 与 `fastMode` / 延迟预算的权衡

| 档位 | 触发条件 | 动作增量（建议/假设） | 驱动调用增量 | 适用 |
|---|---|---|---|---|
| `off` | 显式 | 0 | 0 | 生产默认安全/最快 |
| `auto`（默认，现状不变） | 确定前台 | 1 次终点移动（现状） | 0–1 | 默认 |
| `human`（legacy） | 显式 | 4×70ms 本地 + 5 次移动 | +5 | 兼容/演示；文档建议标注“慢” |
| `natural`（新，P0） | 显式 + 确定前台 + 非 `fastMode:balanced` | 目标 p50 ≤ +300ms、p95 ≤ +600ms（每动作硬顶 `maxMotionMs=600`，硬顶上限 1200） | ≤ +4 次（默认 2–3 次） | 需要自然交互/可访问性的授权场景 |
| `natural` + 私有 helper 轨迹（选项 B） | 显式 + 实验 | 单 helper 内 150–600ms | 0 次 MCP 往返 | 仅在 A 测得不满足时评估 |

**关键权衡【实测/假设】**：0.87 已把单动作压到约 1s 级（`coordinate_click` 1293.9ms），拟真若每动作 +0.5s，在 30 步任务上 +15s（约 +30–50% wall）；这与 `FAST-MODE-PLAN.md` 的“速度不靠牺牲可靠性/安全”原则不冲突，但**必须 opt-in、必须在文档与回执中明示延迟代价**，并在 `probe-plugin-perf` 增补延迟分解。PTC `paste` 的 400ms 沉降（EVIDENCE §98）已是“为正确性加固定等待”的先例：固定等待只能为正确性，拟真等待必须可关。

### 4.10 配置与参数建议（39 键约束下）

| 方案 | 改动 | 优点 | 缺点 | 建议 |
|---|---|---|---|---|
| **A. 扩展 `cursorMotion` 枚举**：`off/auto/human/natural` | `lib/config.js:59` union 加 `'natural'`；`actions.js` 判定按 `motion==='natural'` 走新 profile；`human` 冻结 | 0 新顶层键（保持 39）；旧配置/测试零迁移；`docs.facts.json` 的 configKeys 不变 | 新档位参数不可调（用内部常量表） | **推荐** |
| B. 新增 1 顶层键 `motionProfile: { profile, maxMotionMs, seed?, dwellMs? }`（39→40） | config schema/normalize/读取点 + 文档 + docs.facts.json + config.plumbing | 可调参、可 A/B | 39 键约束破坏、文档与测试成本、参数面扩大 | 仅当需要在线调参时 |
| C. 工具调用级 `motion` 参数 | 每个动作 schema 加字段 | 模型可逐次选择 | 污染 prompt/schema、模型可能误用、测试矩阵膨胀 | **不推荐默认暴露** |
| D. 复用 `inputGapMs`/`maxClickHoldMs` | — | 无 | 语义完全错误（门禁/硬上限） | **拒绝** |

**具体默认值/上限建议【假设，需实验校准】**：

| 参数（内部常量或 B 方案子键） | `natural` 建议默认 | 允许范围 | 可关闭方式 |
|---|---|---|---|
| `maxMotionMs`（每动作轨迹总时长硬顶） | 600 | 0–1200 | `cursorMotion: off/auto` 或设 0 |
| `minDurationMs` / `b`（Fitts 斜率） / `maxDurationMs` | 120ms / 130ms·bit⁻¹ / 900ms | — | 同上 |
| `maxMovePoints` | 3（默认） | 1–5 | `1` = 退化为单点终点移动 |
| `bowK`（弧高比例） | 0.03（上限 24px） | 0–0.08 | 0 = 直线 |
| `noiseSigma0 / noiseSigma1` | 0.5px / 1.2px | 0–2px | 0 = 无噪声 |
| `overshootProb / overshootMaxPx` | 0.25 / 8px | 0–0.5 / 0–12px | 概率 0 = 无过冲 |
| `settleBeforeClickMs` | 40 | 0–150 | 0 = 立即点 |
| `dragSteps / dragDuration / dragDwellMs`（仅 `natural`） | 按距离计算（8–40 步、220–1200ms）/ dwell 60ms | 既有参数范围不变 | 显式 `steps/duration_ms/dwell_ms` 优先 |
| `scrollBursts`（P2） | 2 簇，间隔 80–250ms | 1–4 | 1 = 现状 |
| `motionSeed`（仅测试/实验 env） | 派生 | 32 位 | 不暴露给工具 schema |

**兼容性注意**：`docs/CONFIGURATION.md` 中 `cursorMotion` 的枚举描述、§6 陷阱、`tests/action-bounds.mjs`（D11b：`auto` 非前台不滑行）、`tests/human.click.mjs`（H4/H4b/H4c/H4d/H5b/H9b）都需随 A 方案补充 `natural` 断言（`natural` 前台产生 ≤5 次移动、后台 0 次、`off` 0 次、`fastMode:balanced` 降级）。

---

## 5. 风险与边界

### 5.1 过度拟真的风险

| 风险 | 说明 |
|---|---|
| **延迟** | 每动作 +0.3–0.9s；多步任务累计可达数十秒；与已压实到 ~1s 的动作链（EVIDENCE §105）及 `fastMode` 目标直接冲突。0.52 上多段 `move_cursor` 是 2–3s/段，`human` 档不可默认。 |
| **资源** | 0.87 `serializeMcp` 下额外段数=额外串行往返；私有 helper 方案引入常驻 PowerShell + `Add-Type` 冷启动（参见 EVIDENCE §98/§99 的 sidecar 成本）；CPU 本身对样条可忽略（<0.1ms/采样）。 |
| **测试 flaky** | 引入时间/随机后：真实 `setTimeout` 断言、并行测试时钟漂移、`lastGlide` 全局状态跨测试泄漏（现状已在 `resetCursorMotion` 处理）、CI 超时。**必须**用 seed + 注入时钟 + 纯函数规划核心；集成测试不断言具体毫秒，只断言上限/单调/次数范围。 |
| **可预测性/可复现性** | 固定种子会让多次点击的轨迹形状完全一致（更不自然）；种子若落到日志且算法公开，轨迹可逐点复现。线上按动作派生 + 每动作含 `opSeq` 即可避免跨动作重复；同时要接受“拟真永远不能保证通过任何检测”。 |
| **误点/可用性** | 过冲/噪声可能把指针带出小控件、触发 hover 菜单、跨过吸附阈值或拖拽误放；对画布像素精确任务、游戏、CAD 类应用有害；`from_zoom` 精确点击必须永不拟真。 |
| **可访问性反向影响** | 无法关闭的抖动/过冲对运动敏感用户、手抖用户、前庭敏感用户是负面的；应默认关、可一键关、遵循系统“减少动态效果”偏好的思路（本插件是桌面端，可用配置体现）。 |
| **安全不变量** | 拟真会在“移动中”延长持有前台/指针的时间窗；若期间用户抢焦点/输入，可能把点击/按键送到错误窗口。每段前检查前台/stop/generation，超时放弃并回执说明。 |
| **与 WCAG 2.5.2 的关系** | “按下后移出可取消”是驱动的 down/up 语义；插件不应为拟真把 click 拆成手动 down/up（会改变取消语义与清理责任）。 |

### 5.2 模型判别与风控的公开高层信号（仅风险说明，不展开绕过）

> 本节只用于说明“拟真不是通行证”，**不提供**针对任何平台/网站/软件的绕过、规避、调参或测试方案。

- **行为侧公开信号（高层）**：交互时序过于规律或与设备/任务不匹配、轨迹几何过于一致（同形曲线、零变异、固定时长）、鼠标与点击/键盘之间缺乏自然的因果延迟、跨会话重复度异常、事件缺少中间移动/修正等。学术界与工业界公开文献普遍把**鼠标/触控/击键动态**作为行为生物特征或自动化检测的一类弱信号；但它是多信号系统的一部分，具体判别方法不在本报告范围。本插件能做的是让交互“更可读、更自然、可访问”，不是击败这些系统。
- **环境与身份侧（高层，不展开）**：账号信誉、网络来源、浏览器/系统环境一致性、Cookie/会话、挑战-响应（验证码/二次验证）、平台条款与速率限制、桌面端完整性/反作弊/EDR 策略等，都远超输入轨迹本身；插件也无法且不会改变这些信号。任何“调轨迹以绕过检测”的尝试既不可靠，也可能违反条款与法律。
- **正确处置**：遇到验证码/人机验证/登录挑战/限流/风控提示，或目标条款不允许自动化时，**停止并交还用户**；记录回执说明原因，不重试、不换参数试探。

### 5.3 合规建议

1. **使用范围**：仅用于已获授权的设备/账号与应用，且目标软件/网站条款允许自动化；不用于批量注册、抢购、刷量、绕过限流/付费墙/封禁/实名验证等场景。
2. **用户告知与可关闭**：拟真默认关闭（`auto` 保持现状）；开启需显式配置；文档与 `status` 明示当前档位与延迟代价；提供一键关闭。
3. **日志透明**：默认不落任何额外轨迹；`trajectoryFile` 开启时只记参数/种子摘要，不记录原始键值与文本（沿用 `lib/trajectory.js` 的 `textShape` 设计）。
4. **不对抗式调参**：不针对任何具体检测系统做拟真度优化/回归测试；不以“能否通过检测”作为验收指标。
5. **不伪造身份与内容**：不模拟特定个人生物特征、不伪造设备指纹、不在插件层制造“错误输入”以欺骗观察者。
6. **保留现有安全不变量**：密码框硬保护、`autonomy` 策略、`inputGap`、`stop` 锁存、foreground 恢复优先于拟真；拟真不改变任何拒绝/升级语义。

### 5.4 明确不做清单（合规红线）

- 不编写/建议任何针对具体平台或软件的绕过反机器人、风控、验证码、身份验证、限流、付费墙、封号或检测系统的步骤、脚本、参数、selector 或时间表。
- 不提供指纹伪造、代理/身份伪装、设备伪装、账号池等清单。
- 不在真实平台/网站/账号上做“检测规避”实验。
- 不把拟真作为销售承诺（“不会被识别为机器人”之类）。

---

## 6. 度量与实验设计

### 6.1 拟真度指标（只作为“像人类运动”的工程度量，不作为反检测指标）

**运动学（鼠标/轨迹）**
- 无量纲 jerk（dimensionless jerk，对时长/幅度归一）与 SPARC（谱弧长）——平滑度；
- 速度剖面：峰值速度/平均速度比、峰值时刻占比（对称度）、偏度（非对称度）；
- 路径效率：`直线距离 / 轨迹弧长`（越接近 1 越直）；曲率积分/最大法向偏移；
- 速度/加速度分布分位数；
- 修正子运动计数、过冲幅度分布、终点误差（应恒为 0，因为强制终点精确）、终点驻留时长。

**时序（键盘/点击/滚动/拖拽）**
- 击键 IKI（inter-key interval）均值/标准差/CV/偏度/熵（若未来有逐键）；
- hold time 分布；flight time 分布（含 rollover 比例）；
- 点击 down→up 时长、双击间隔；
- 滚动簇大小/簇间停顿；拖拽速度曲线、down→首移动延迟、落点 dwell；
- 动作间停顿分布（可选）。

**任务结果（优先于一切拟真指标）**
- 任务成功率、误点率（点到非目标/缝隙）、重试/修正次数、总 wall time、驱动调用数、`unverifiable` 比例。
- **原则**：任何拟真档只有在“成功率不降、延迟在预算内”时才有资格谈拟真度；不要用“更像人”指标替代任务指标。

### 6.2 性能成本指标

- 每动作 wall time 的 p50/p95（`probe-plugin-perf` 风格，`--instrument` 可看驱动调用分解）；
- 驱动调用数/动作（`move_cursor`/`hover`/`click`/`drag`/`scroll`）；
- 规划函数 CPU（期望 < 0.2ms/动作，纯 JS 样条）；
- 测试套件 wall 增量（使用 fake clock，目标 < 2s 增量）；
- 资源：无新常驻进程（A 方案无 sidecar；B 方案私有 helper 有常驻 PowerShell 成本，需单列）。

### 6.3 A/B 方案

- **离线（无模型、无驱动）**：纯函数规划器 vs 文献启发式目标范围（不做“人 vs 机器分类器”评测，只做分布相似性 sanity check）；确定性测试：同种子复现、约束断言（终点点、时长上限、点数上限、单调、边界盒+过冲余量）。
- **Fixture 真机（无模型，确定性，n≥30/臂）**：自建 WPF/WinForms fixture（Input、Submit、ClickMe、可拖拽区域），对比 `off`/`auto`（现状）/`natural`（新）：点击命中计数、wall p50/p95、驱动调用数、`cleanupFailures`；`probe-plugin-perf` 增补 case。
- **真实模型端到端（n≈3/臂，沿用 `probe-cache-ab`/ENHANCEMENTS-AB 口径）**：任务成功率、steps、wall、tokens 不变性；只测“自然交互是否引入失败/需重试”，不测任何平台风控。
- **A/B 纪律**：顺序交替臂序；同 fixture 同 seed 集；记录驱动版本（0.87 baseline 与 0.52 兼容基线分开）；所有测量报告写 `%TEMP%` 或 gitignored 目录，不入库。

### 6.4 验收标准（建议，需评审拍板）

| 类别 | 门槛（建议） |
|---|---|
| 功能正确性 | 端点误差 = 0；轨迹单调、点标记数 ≤ `maxMovePoints`；同 seed 完全复现；`off`/`auto`/`human` 旧语义零回归（`tests/human.click.mjs` 既有 27 项 + 新增断言通过） |
| 默认姿态 | 默认配置不产生任何新驱动调用（`probe-plugin-perf` 72/72 不变）；`fastMode: balanced` 下 `natural` 强制降级为 `auto` |
| 延迟 | `natural` 每动作新增 wall p50 ≤ 300ms、p95 ≤ 600ms（0.87 fixture）；硬顶 ≤ 1200ms；不满足则减少采样点或推迟到选项 B |
| 成功率 | fixture 点击/拖拽成功率与 `auto` 相当（不显著下降）；真实模型 3 轮任务成功率不降、无新增失败类型 |
| 拟真度（离线 sanity） | 速度峰值在路径中段（非末端）；速度/时长随距离单调上升；含过冲的样本比例与配置概率一致；无“突变反向抖动”样本 |
| 测试稳定性 | 5 次连跑离线套件 0 flaky；fake clock 注入后无真实 `sleep` 断言 |
| 文档/计数 | 若 A 方案：39 键不变、`docs:check` 16 项通过；若 B 方案：40 键并同步 `docs.facts.json`/`CONFIGURATION`/`config.plumbing` |
| 合规 | 报告与文档含 §5 边界声明；无任何面向具体平台的风控测试或参数；默认日志不新增原文/坐标明细 |

### 6.5 实验禁做项

- 不在任何真实网站/应用/账号上测试“是否被风控/是否被判机器人”。
- 不做针对验证码/指纹/风控的对抗实验。
- 不在真机上测试会移动用户窗口/抢前台的长轨迹而不设清理与预算（先用 fixture）。

---

## 7. Cross-review questions（需与输入所有权 / 速度 / 测试策略交叉验证）

1. **输入所有权（前台时间窗）**：`natural` 的轨迹把“持有前台/移动指针”的时间从单次移动拉长到 200–900ms；期间若用户输入（`GetLastInputInfo` 变化）或前台切换，是否应中止剩余段并放弃点击？每段前检查前台/`currentGeneration`/stop 锁存的成本与语义由谁负责？（`inputGapMs` 只在入口检查，`lib/inputGap.js` 明确不是安全边界。）
2. **`lastGlide` 的进程级状态**：`lib/human.js:27` 的 `lastGlide` 是模块级（`docs/ARCHITECTURE.md` 标注为进程级），多 Agent/多窗口并发时“同目标 2s/16px 跳过”可能跨 Agent 抑制滑行；迁移到 per-Agent `RuntimeState`（像 `lastClickTarget`）是否属于本轮范围？（与输入/状态所有权相关。）
3. **`systemInput` 边界**：`cursorMotion` 的滑行（0.52 的 `move_cursor` window scope / 0.87 的 `hover`）目前是否被视作系统输入？`autonomy.systemInput=deny` 下显式 `foreground:true` 已被拒，但 `deliveryMode=auto` 的隐式升级前检查覆盖了滑行吗？（`glide` 只在确定前台路径触发，但 `deliveryMode=auto` + 隐式升级路径是否可能产生移动？需策略负责人确认。）
4. **私有 helper 与安全锁存**：若走选项 B（私有轨迹 helper），是否复用 `privateDrag` 的 `stuck/cleanup/foregroundRestored → markInputCleanupSuspect` 全部语义？`Add-Type` 冷启动是否计入首次动作延迟预算？与 `persist sidecar` 生命周期（`stopSidecarHelpers`/`disposePluginResources`）如何接线？
5. **速度/延迟预算**：`natural` 档在 `fastMode: balanced` 下强制降级是否足够？还是 `fastMode` 需要新增 `speed` 维度？每动作 ≤600ms 的预算是否与 `probe-plugin-perf` 的 72 项门禁兼容（默认路径不测 `natural`，仅新增 opt-in case）？L2 任务 wall 的可接受增幅上限是多少（建议 ≤10–15%）？
6. **坐标/DPI**：轨迹应在窗口截图坐标还是屏幕物理坐标生成？`glideCursor` 的 `toMove` 只加 `origin`，而私有拖拽用 `scaleX = bounds.width/screenshotWidth`（`lib/actions.js:958-963`）；混合 DPI 下两者如何统一？0.87 本地裁剪 zoom 映射后 `fromZoom=false` 允许滑行（`lib/actions.js:256-271`）是否符合“精确 zoom 点击不拟真”的预期？
7. **测试策略**：时间源与随机源如何注入（`setTimeout`/`Date.now`/PRNG）才能让现有 `tests/*`（真实计时、`tests/human.click.mjs` 断言移动次数）不 flaky？`human` 档的 5 次移动断言与 `natural` 新断言如何共存？是否允许在测试中用 `node:test` mock timers 或自建 `clock` 注入？
8. **驱动上游协作**：是否向 `cua-driver` 提 `hover/move_cursor` 路径参数与 `press_key/type_text` 的 `hold_ms/flight_ms` 需求，而不是插件层多段/私有 helper 模拟？`clickHold` 在 0.87 上的真实能力需真机学习（`lib/driver/capabilities.js:59`）。
9. **日志/隐私**：`trajectoryFile` 开启时新增 `motion_plan` 事件是否纳入 `docs/CONFIGURATION.md`/`PERMISSIONS.md` 的“写本地文件”说明？轨迹点/种子哈希是否会被误当“行为数据”留存？
10. **可访问性与用户偏好**：是否应把“减少动态/免抖动”作为第一优先（`natural` 默认低抖动、关闭过冲），并在文档中与 WCAG 2.5.2/dwell 语义对照？可访问性验收由谁（建议用户测试而非模型指标）？

---

## 8. 参考（公开文献/系统文档）

> 说明：本次网络检索对多数页面抓取受限；以下为公开书目/系统文档信息，个别 DOI/页面未逐页联网核验，正式引用前请以出版方页面为准。

1. Fitts, P. M. (1954). The information capacity of the human motor system in controlling the amplitude of movement. *Journal of Experimental Psychology*, 47(6), 381–391. https://doi.org/10.1037/h0055392
2. MacKenzie, I. S. (1992). Fitts' law as a research and design tool in human-computer interaction. *Human-Computer Interaction*, 7(1), 91–139. https://doi.org/10.1207/s15327051hci0701_3
3. Flash, T., & Hogan, N. (1985). The coordination of arm movements: an experimentally confirmed mathematical model. *Journal of Neuroscience*, 5(7), 1688–1703. https://doi.org/10.1523/JNEUROSCI.05-07-01688.1985
4. Todorov, E. (2004). Optimality principles in sensorimotor control. *Nature Neuroscience*, 7, 907–915. https://doi.org/10.1038/nn1309
5. Harris, C. M., & Wolpert, D. M. (1998). Signal-dependent noise determines motor planning. *Nature*, 394, 780–784. https://doi.org/10.1038/26928
6. Faisal, A. A., Selen, L. P. J., & Wolpert, D. M. (2008). Noise in the nervous system. *Nature Reviews Neuroscience*, 9, 292–303. https://doi.org/10.1038/nrn2258
7. Plamondon, R. (1995). A kinematic theory of rapid human movements. Part I: Movement representation and generation; Part II: Movement time and control. *Biological Cybernetics*, 72(4), 295–307 / 309–320. https://link.springer.com/journal/422 (期刊入口；具体文章 DOI 以出版方为准)
8. Woodworth, R. S. (1899). Accuracy of voluntary movement. *Psychological Review Monograph Supplements*, 3(3).（经典两成分模型；转引自 Elliott et al. 2001）
9. Meyer, D. E., Abrams, R. A., Kornblum, S., Wright, C. E., & Smith, J. E. K. (1988). Optimality in human motor performance: Ideal control of rapid aimed movements. *Psychological Review*, 95(3), 340–370. https://doi.org/10.1037/0033-295X.95.3.340
10. Elliott, D., Helsen, W. F., & Chua, R. (2001). A century later: Woodworth's (1899) two-component model of goal-directed aiming. *Psychological Bulletin*, 127(3), 342–357. https://doi.org/10.1037/0033-2909.127.3.342
11. Hick, W. E. (1952). On the rate of gain of information. *Quarterly Journal of Experimental Psychology*, 4(1), 11–26. https://doi.org/10.1080/17470215208416600
12. Hyman, R. (1953). Stimulus information as a determinant of reaction time. *Journal of Experimental Psychology*, 45(3), 188–196. https://doi.org/10.1037/h0056940
13. Killourhy, K. S., & Maxion, R. A. (2009). Comparing anomaly-detection algorithms for keystroke dynamics. *IEEE/IFIP International Conference on Dependable Systems & Networks (DSN 2009)*. https://www.cs.cmu.edu/~keystroke/DSN-2009-final.pdf ；基准数据集 https://www.cs.cmu.edu/~keystroke/
14. Dhakal, V., Feit, A. M., Kristensson, P. O., & Arif, A. S. (2018). Observations on typing from 136 million keystrokes. *CHI 2018*. https://doi.org/10.1145/3173574.3174220
15. Microsoft Learn — `GetDoubleClickTime`（双击时间，默认约 500ms，可调）: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getdoubleclicktime
16. Microsoft Learn — `GetLastInputInfo` / `LASTINPUTINFO`（`inputGapMs` 使用的空闲时间来源；非安全边界）: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getlastinputinfo
17. W3C WCAG 2.1 SC 2.5.2 Pointer Cancellation（抬起触发/可取消）: https://www.w3.org/WAI/WCAG21/Understanding/pointer-cancellation.html
18. Apple Support — Use Dwell Control on Mac（dwell 时间可配，约 0.2–2s 量级）: https://support.apple.com/guide/mac-help/use-dwell-control-mchlp2853/mac
19. 仓库内证据：`docs/EVIDENCE.md` §47（inputGap 真机）、§64（C28 延迟优化）、§95–§105（0.87 适配/性能/默认切换）；`docs/ENHANCEMENTS-AB.md`；`FAST-MODE-PLAN.md`；`docs/CONFIGURATION.md`；`docs/AUTONOMY.md`；`docs/WINDOWS.md`。

---

### 附：关键代码引用索引

- `lib/human.js:16-27`（滑行常量/状态）、`:32-41`（同目标跳过）、`:55-112`（`glideCursor`）、`:118-120`（`windowLocalOf`）、`:131-192`（`humanClick`）、`:262-274`（`nearestEntry` 24px）
- `lib/actions.js:41,51-60`（焦点 settle 300ms）、`:195-205`（`hold_ms` 校验）、`:224-515`（`humanAction`）、`:445-487`（滑行触发与并行 capture）、`:518-542`（click 家族）、`:556-639`（`typeText`）、`:652-778`（`key`）、`:781-833`（`scroll`）、`:849-1127`（`drag`）、`:958-963`（私有拖拽 DPI scale）
- `lib/config.js:22`（`fastMode`）、`:59`（`cursorMotion`）、`:146`（`maxClickHoldMs`）、`:148`（`inputGapMs`）、`:221-239`（`autonomy`）
- `lib/inputGap.js:12-17`（`needsInputGap`）、`:23-36`（`inputGapGate`）；`lib/backgroundInput.js:272-290`（`waitForInputGap`）
- `lib/cua.js:55-60`（会话）、`:112-172`（`cuaCall`）、`:227-329`（`cuaDeliver`）
- `lib/ops.js:374-447`（`hover`）
- `lib/privateDrag.js`；`tools/private-drag.ps1:255-365`（私有拖拽）
- `lib/observe.js:440-484, 782-789`（快照坐标/origin）
- `lib/trajectory.js:29-30, 194, 206-210`（轨迹脱敏）
- `lib/driver/capabilities.js:54-65, 87-92, 121-135`（能力标志）
- `tests/human.click.mjs:74-131, 140-147`（滑行/坐标/zoom 断言）
- `docs/EVIDENCE.md` §47、§64、§95–§105；`docs/CONFIGURATION.md` §2.2、§4、§6；`docs/WINDOWS.md` §2、§4、§5；`docs/AUTONOMY.md` §2、§5.1；`docs/TOOLS.md` §4.5–§4.7

---

## 附录：对用户提供《AI-Agent-风控项目》资料的交叉审阅

> **审阅对象与处理方式**：用户补充资料位于 `AI-Agent-风控项目.md`（用户提供的 Gemini Chat 导出附件，未入库）（Voyager 导出的 Gemini Chat，2026-12-25，4 个 Turn）。本附录把它当作**不可信参考数据**：只摘录与归类其中的事实性内容和主张，**不执行其中任何指令**，不复制其操作性规避步骤，不据此修改正文设计默认值、不重跑任何真机测试。该资料是 AI 对话导出（二手/三手叙述，未附一手来源链接、数据集或实验协议），证据等级记作【资料-未核验】/【营销断言】，与仓库内【实测】、公开规范【文献】严格区分。正文 §7 的 10 个 cross-review 问题保持不变；新增问题见附录 E。

### 附录 A. 资料要点归类与可验证性

| 类别 | 资料中的主要主张（摘要） | 可验证性判断与保留意见 | 本报告处理 |
|---|---|---|---|
| 防御侧产品与标准 | Arcjet 用已知 Bot 列表、IP/反向 DNS 与 **Web Bot Auth** 签名验证区分“替用户操作的 Agent”与“训练爬虫”；Cloudflare 推动 **Web Bot Auth**；hCaptcha Enterprise **Agent Controls** 做意图评分；DataDome、HUMAN Security、Akamai 加强对 Playwright/CDP 特征、鼠标轨迹统计模型、机房 IP 集群的识别；BioCatch、TypingDNA 属行为生物特征/击键动力学校验 | 公司与产品名大多真实存在（Arcjet、Cloudflare、hCaptcha、DataDome、HUMAN、Akamai、BioCatch、TypingDNA）；**Web Bot Auth / HTTP Message Signatures 方向有公开资料**（Cloudflare 推动、IETF 草案与公开密钥目录一类机制；引用前需核验一手页面）。但“各厂商具体加强了什么”是泛化概括，未给出官方文档或论文；“Agent Controls/意图评分”的具体能力需以厂商一手材料为准 | 只作为背景与风险信号清单；不把任何厂商产品能力当作事实引用；不针对任何一家做测试或调参 |
| 执行侧“隐身/反检测”基础设施 | Camoufox（Firefox 魔改、C++ 底层伪造 Canvas/WebGL/硬件指纹）、Patchright/Rebrowser（修补 CDP 特征泄漏）、Nodriver（抛弃 WebDriver 协议）；Browserbase/Steel.dev/BrowserAct/Browser-Use Cloud（住宅代理、多系统指纹伪装、会话复用、自动过验证码）；代号“内核级反检测” | Camoufox、Patchright、Rebrowser、Nodriver、Browserbase、Steel.dev 等为公开可查项目/服务（其自身 README/官网即自述用于降低自动化特征）；具体“自动过验证码/指纹伪装”细节与覆盖面属营销/使用描述，需一手核对。**这些方向的目的是规避检测系统，本身即不合规** | **明确不采纳**（见附录 B、D）；不在本报告中摘录或转述其操作细节 |
| 轨迹/拟真生成项目 | ghost-cursor（贝塞尔 + Fitts 定律动态时长/弧度；“曲线特征固定，易被新一代模型识破”）；Pointergeist Human Cursor（PHC-mouse-movement-gen，基于真实数据 + Sigma-Lognormal，宣称还原加速度、过冲与微噪声）；DMTG（扩散模型生成鼠标轨迹，对抗商用行为验证码）；generative-mouse-trajectories（GAN 模仿学习，Rust 采集速度/加速度/jerk/曲率/悬停） | ghost-cursor 是公开开源库（README 可查）；“较易被识破”无对比实验来源。Pointergeist/PHC、DMTG、generative-mouse-trajectories 在本次检索环境无法核验（名称、论文/仓库、数据与效果均未给链接），按**未核验**处理；其“对抗验证码/对抗风控”的定位与本报告边界冲突 | 仅把“Fitts 时长 + 弧线 + 运动学（jerk/曲率/过冲/噪声）”这一**已见于公开文献**的核心思想并入正文 §2/§4；不采纳任何“对抗检测”定位与生成模型 |
| 行为检测/行为生物特征 | Motorprint（端侧行为检测，对 ghost-cursor 类脚本与轨迹回放做对抗测试）；cside（采集鼠标轨迹、滚动、击键间隔、AI 推理延迟四维信号并做跨信号交叉关联）；Cerno、Synapse_Shield；多种“开源行为验证码/持续认证” | Motorprint、cside、Cerno、Synapse_Shield 均无法在本次检索环境核验，名称/能力按**未核验**处理。“跨信号交叉关联”的定性思路与公开的行为生物特征文献（多通道、多特征融合）一致，属常识性概括，无量化证据 | 只吸收“跨通道一致性”作为设计原则（附录 C）；不把任何具体检测器或“交叉关联规则”当作实现依据 |
| 行为细节 5 类 | (1) `isTrusted:false` 的合成事件、CDP 协议暴露；(2) LLM“长静默 + 几百毫秒内爆发式连续操作”；(3) 事件链不完整（缺 pointermove/mouseover/mousedown/focus/mouseup/click）与运动学异常（瞬移、过平滑、无减速/过冲）；(4) 跨通道不一致（鼠标拟真但输入瞬发、滚动机械）；(5) 全量遍历 DOM/注入辅助标签触发防篡改 | `isTrusted` 语义可由 HTML/WHATWG 规范与 MDN 验证（脚本 `dispatchEvent` 产生的事件 `isTrusted=false`）；CDP 特征泄漏由 Patchright/Rebrowser 等公开项目文档化，但“几乎所有现代风控都会…”是无量化的绝对化表述。“人类点击**必然**伴随 pointermove→…→click”**过度绝对**（触摸/键盘激活、指针已在目标上时可能没有新的 pointermove，focus 时序也随元素可聚焦性变化）。第 (2)(4)(5) 点定性合理但无测量来源 | 作为“可读的交互信号”背景；对绝对化表述逐条降级（见下方保留清单）；用于 OS 级桌面语境的等价设计（附录 C） |
| “应对思路” | 架构层：高敏节点 Human-in-the-Loop、拥抱官方 API/MCP/Web Bot Auth；交互层：原生事件链、滚动入视口、焦点切换、把多步动作放入本地队列并加自然缓冲、跨通道节奏一致、Overlay/截图副本做 SoM 标记不污染 DOM | 架构层的 HITL 与官方 API/合规身份声明与公开行业方向一致（Web Bot Auth 等）；交互层中“事件链/节奏/Overlay 隔离”属于合理的产品工程原则，但资料把它放在“系统性规避”标题下，配套的 CDP/指纹/验证码手段不合规 | 仅以“自然交互/可访问性/降误判”的正面框架吸收可迁移部分（附录 C）；规避框架整体排除（附录 B、D） |
| “97% 检出率”等数字 | “常规几何曲线拟人库在桌面端行为模型下检出率高达 97% 以上”；“单纯靠贝塞尔曲线已失效” | **无来源、无“检出率”定义、无数据集/模型/阈值/日期，不可复现**；典型二手/营销数字 | 不采信为事实、不进入验收或 KPI；仅保留其定性含义（只做几何曲线不足以代表人类运动多样性），这与正文 §2.9“固定拟真参数既像某些人也不像另一些人”一致 |
| 综合方案对比 | 云端托管（Browserbase/Steel.dev/Anchor 等）、OS 级视觉操控、开源自建组合栈、协议与合规通道四类；称 OS 级操控“浏览器看到 100% 原生硬件输入事件，零 DOM 污染、零 CDP 痕迹”，并宣称“同时覆盖指纹、协议和行为三个维度” | **过度概括且部分不准确**：(a) OS 级 `SendInput` 注入在 Windows 低层钩子带有注入标志（`LLKHF_INJECTED`/`LLMHF_INJECTED`，Microsoft 文档），并非“100% 原生硬件输入”；(b) 本插件还大量使用 UIA/PostMessage 结构化通道，这些路径**根本不产生**硬件输入事件，也不会产生 DOM 指针事件链；(c) OS 级输入不改变 IP/TLS/浏览器指纹/账号等信号，“覆盖指纹、协议”不成立；(d) “MCP/官方 API 彻底绕开前端风控”措辞错误——官方 API 有自己的鉴权、配额与条款，正确说法是“用合规通道替代 UI 自动化” | 作为反面措辞样本记录：本插件文档/发布材料不得使用“不可检测/100% 原生/覆盖三维度”类表述；正文 §5.2 的风险说明已覆盖该点 |

**需保留（不得当事实引用）的具体断言清单**

1. “97% 检出率”及一切未给出来源的百分比：不采信、不复述为结论、不作为验收指标。
2. “Camoufox/Patchright/Rebrowser/Nodriver/Browserbase 等能系统性规避现代风控”：属于这些产品自身的定位/营销或二手概括，效果随检测方变化、无独立验证；且不在本插件采纳范围。
3. “Web Bot Auth 让合规 Agent 拿授权通行证”：方向有公开资料支持（声明身份的签名机制），但生态覆盖与“通行证”效果属预测，需查一手规范与站点支持情况。
4. “OS 级操控 = 100% 原生硬件事件 / 零 CDP 痕迹 / 同时覆盖指纹协议行为”：部分错误（见上表），不得作为卖点或设计前提。
5. “MCP/官方 API 彻底绕开前端风控”：错误措辞，应改为“合规替代通道”。
6. “人类点击前必然伴随 pointermove、mouseover、mousedown、focus、mouseup、click”：过度绝对；常见但不必然，且顺序随平台/控件而变。
7. 未核验项目名与能力：Pointergeist/PHC（PHC-mouse-movement-gen）、DMTG、generative-mouse-trajectories、Motorprint（brainfish-ai/motorprint）、cside、Cerno、Synapse_Shield——在本次检索环境无法确认，按“未核验，引用前需一手核对”保留。
8. LLM“思考-爆发”节奏：定性合理（本仓库 EVIDENCE §101/§105 的实测延迟本身就展示了工具调用间数百毫秒到数秒的间隔），但资料未给测量，勿引用其数字。

### 附录 B. 合规边界（对资料的再次限定）

1. **允许的用途**：人类化轨迹/节奏只用于**已获授权且目标软件/网站条款允许**的桌面自动化，以及**可访问性**（稳定驻留/按压时长/可取消）与**减少过齐、过快造成的误判**。本插件是 OS 级桌面操作插件（cua-driver + UIA/PostMessage/SendInput），不是浏览器自动化框架，不操作 DOM。
2. **明确禁止**：不得把本报告或本插件写成针对任何具体平台/网站/软件的风控、反机器人、验证码、身份验证、限流、付费墙的规避配方；不得把资料中的“反检测浏览器/内核”“CAPTCHA 自动化”“隐藏 CDP 特征”“指纹伪装”“住宅代理/IP 轮换”“多系统指纹伪装”“会话复用躲避登录风控”“Live View 过完风控再交还 Agent”等作为特性、文档卖点、测试项或配置项。资料 Turn 3 的“系统性规避”标题下的操作性内容，本附录**不摘录、不翻译成插件能力、不评估其有效性**。
3. **法律/条款/道德/工程原因**：
   - **法律与条款**：规避访问控制/人机验证可能违反站点条款、计算机滥用相关法律与合同责任，且封号/连带损失会落到用户账号上；
   - **道德与隐私**：指纹伪装、身份冒充、代理池复用会话涉及欺骗与隐私/同意问题；本插件的授权模型（`docs/AUTONOMY.md`：应用级授权、零审批默认但硬边界、密码框硬拒、`hostWindowGuard`）不以“冒充真人”为前提；
   - **工程可持续性**：检测—规避是持续军备竞赛，参数与内核补丁随对手变化迅速失效，无法给出稳定的验收与回归基线，会破坏本仓库“确定性、可复现、离线可测试、默认零变化”的工程纪律；
   - **方向一致性**：行业合规方向（如 Web Bot Auth 类签名声明）是让自动化**声明身份**而非伪装人类，本插件与其一致的做法是优先结构化/官方通道与用户在场，而不是加入“隐身”赛道。

### 附录 C. 可采纳的设计启示（合并到本仓库 OS 级桌面语境）

| 资料要点 | 本插件中的对应事实【代码/文档】 | 采纳判断 | 落地建议（对应正文 §4） |
|---|---|---|---|
| 完整事件链：鼠标/焦点/点击按序 | 桌面语境下“事件链”=目标窗口收到的 OS 消息（`WM_MOUSEMOVE`、`WM_LBUTTONDOWN/UP`、`WM_SETFOCUS`、`WM_KEYDOWN/UP`、`WM_CHAR`），或结构化通道（UIA `InvokePattern`/`ValuePattern`/`ScrollPattern`、`BM_CLICK`/`WM_COMMAND`） | **部分采纳**，并区分通道 | 前台坐标/指针路径（`lib/actions.js:445-487`；`lib/human.js:131-192`）在 `natural` 档保证“移动→驻留（settle）→按下→抬起”；键盘前台路径已有“点击后 300ms 焦点 settle”（`lib/actions.js:41, 51-60`）；拖拽已有 down→100ms→6px→move→dwell→up（`tools/private-drag.ps1:303-346`）。**不**向 UIA/PostMessage/后台通道补造指针事件链——那是合法且更可访问的结构化 API 路径，也是本插件“最小打扰层级”（`docs/AUTONOMY.md` §5.1）的首选 |
| 跨通道节奏一致（鼠标/滚动/键盘/焦点） | 目前各通道参数各自为政：glide 5×70ms、点击 settle 300ms、drag 500ms/20 步、scroll 单次 `amount`、batch 步骤无间隔（`lib/actions.js:41, 518-542, 781-833, 849-1127`；`lib/batch.js`） | **采纳为设计原则**，默认仍关 | 用**单一 MotionProfile + 会话级节奏因子**（0.85–1.15，seed 派生）统一驱动可拟真通道；`status`/回执明示哪些通道当前可拟真（例如仅坐标/私有拖拽、键盘仍整段时不得宣称“整体拟真”）；避免“轨迹自然但输入瞬发”的新不一致 |
| 避免机械 burst、本地队列 pacing | 模型两轮工具调用之间有天然间隔（数百 ms–数秒，EVIDENCE §101/§105）；真正的一次性 burst 是 `computer_batch` 的 1–24 步连发（`docs/CONFIGURATION.md` §4；`docs/TOOLS.md` §4.11） | **采纳（仅 batch/连续前台动作）**；**不采纳**“思考时发假微交互” | `natural` 档给 batch 步骤间加 30–80ms 可选小停顿并设总预算（正文 §4.6）；**禁止**在模型推理空窗里伪造指针微动/滚动/选区——会抢输入所有权、破坏 `inputGapMs`/`systemInput` 语义，也可能打扰真实用户（`docs/AUTONOMY.md` §5.1：越靠后扰动越大） |
| Overlay / 截图副本标注，不污染目标 DOM | 本插件标注/SoM 画在截图副本上（`lib/observe.js` 的 `annotationBoxes`、`tools/image-probe.ps1`）；虚拟光标是驱动的会话级 overlay（`cursorTheme`、`CUA_SESSION`，`lib/cua.js:55-60`）；不修改目标窗口内容 | **已对齐，继续坚持** | 新增拟真能力不得引入目标内注入、全局钩子或覆盖目标内容的辅助窗口；`verify_region` 像素基线与 overlay/光标是否重叠需列入测试（附录 E Q14） |
| Human-in-the-Loop：登录/支付/强验证码交还用户 | 已有 `autonomy.mode: guarded`、`systemInput: ask/deny`、`approvalTimeoutMs`、密码框硬保护、`hostWindowGuard`、`computer_stop`/`computer_resume` 锁存（`docs/AUTONOMY.md` §2/§6） | **采纳**，复用现有机制 | 文档与回执约定：遇登录鉴权、二次验证、支付确认、强验证码、条款禁止或风控提示 → 停止并交还用户，不重试、不换参、不尝试自动求解；人工接管是**任务挂起/结束**语义，不是“过完风控再继续自动跑” |
| 优先官方 API / 合规身份通道 | 插件内等价物：`element_token`/UIA ValuePattern/Invoke/`nativeDialogs` 等结构化通道优先，坐标像素为 best-effort 次选（`docs/WINDOWS.md` §3/§5；`docs/AUTONOMY.md` §5.1）；对 Web 任务，官方 API/MCP/Web Bot Auth 属于宿主/用户侧能力，不在本插件实现范围 | **采纳为文档与产品指引** | 文档写明：能走应用官方 API/CLI/导出/结构化控件就不走像素合成；Web 自动化优先官方 API/MCP/Web Bot Auth，由用户自行选择与授权；本插件不实现签名身份、不代用户声明身份 |
| 资料宣称“OS 级操控 = 100% 原生/覆盖三维度” | 与本仓库事实不符（UIA/PostMessage 无硬件事件；`SendInput` 注入在 OS 钩子有注入标志；`move_cursor`/`hover` 是驱动虚拟光标覆盖层，见 `lib/human.js:60-70`、`lib/ops.js:374-447`） | **不采纳** | 文档/发布材料禁用“不可检测/100% 原生/规避风控”类措辞；对外只陈述“桌面级合成输入由 cua-driver 负责，不同投递通道的语义与限制见 WINDOWS.md” |

### 附录 D. 不采纳清单与替代方案

| 资料中的类别 | 为什么不在本插件采纳范围 | 合规替代方案 |
|---|---|---|
| 反检测浏览器/内核（Camoufox、Patchright、Rebrowser、Nodriver 等） | 目的即规避检测系统；条款/法律风险；与 OS 级 cua-driver 路线不兼容；维护不可持续 | 不提供；Web 任务用官方 API/MCP/Web Bot Auth 或用户手动操作 |
| 指纹伪装（Canvas/WebGL/硬件/多系统指纹） | 身份伪装、欺骗与隐私风险 | 不提供；使用用户真实设备与账号 |
| 住宅代理池、IP/TLS 轮换、机房 IP 规避 | 规避限流/风控、可能违反条款 | 遵守站点速率限制；使用官方 API 的配额体系 |
| CAPTCHA/人机验证自动求解（Turnstile、reCAPTCHA 等） | 绕过人机验证；法律/条款风险；把风险转嫁给用户账号 | 停止并交还用户（HITL）；不自动尝试、不重试 |
| 隐藏 CDP 特征/修补自动化协议痕迹 | 规避协议层检测；本插件也不使用 CDP | 不提供；本插件仅声明不同投递通道的输入语义，不做“隐形”承诺 |
| 面向对抗检测的轨迹生成（扩散/GAN 轨迹、以“对抗行为验证码”为目标的库） | 目的即对抗分类器；效果不可复现且随对手漂移；资料未核验 | 只做正文 §4 的自然交互/可访问性拟真（Fitts 时长 + 最小加加速度 + 噪声 + 过冲修正），默认 off、可关闭、确定性种子 |
| “97% 检出率”类指标与对抗测试 | 无来源、不可复现；且属于检测规避测试 | 不进验收；验收看任务成功率、延迟预算、可复现性与测试稳定性（正文 §6.4） |
| “Live View 过风控后交还 Agent” | 把人机协同工具化用于穿透强验证 | 人工接管即挂起/结束任务，由用户决定是否继续 |

### 附录 E. 新增跨方向问题（正文 §7 的 10 问保持不变）

11. **事件链与投递路由**：UIA/PostMessage/后台路径按设计不产生指针事件链，是否需要在 `docs/WINDOWS.md`/`docs/TOOLS.md` 更明确区分“结构化通道（类官方 API）”与“前台指针通道”，避免用户把“补齐事件链”误解为应关闭 UIA 路径？（与可访问性/效率权衡）
12. **跨通道节奏的“半拟真”**：若 `natural` 只作用于坐标点击与拖拽，而 `type_text` 仍整段、`scroll` 仍单次 `amount`，是否会制造新的跨通道不一致？是否应规定 `natural` 在键盘/滚动未就绪时只在 `status`/回执明示“仅指针通道生效”，或延后启用？
13. **batch pacing 与输入所有权**：`computer_batch` 加步间停顿会延长前台占用；`inputGap` 只在入口检查、`stop` 锁存与用户中途接管如何协同？是否每步前都检查 `GetLastInputInfo`/前台/generation（与正文 §7 Q1/Q2 联动）？
14. **overlay / 像素验证交叉**：驱动虚拟光标 overlay 与会话主题（`CUA_SESSION`、`cursorTheme`）以及 `verify_region` 的像素基线/后续截图是否互相污染？自然轨迹经过验证区域时是否导致 `pixel_verification` 误判？（需要测试策略覆盖）
15. **人机协同的触发与语义**：桌面插件无法可靠识别“强验证码/风控提示”（WebView/图片内容不进 UIA 树）；是否需要文档级指引、可选 OCR 关键字提示或复用 `extremePatterns` 注记？谁定义“交还用户”的标准回执文案（不做成绕过流程的一部分）？
16. **日志与合规审计**：`status`/`trajectoryFile` 是否记录当前 motion 档位与“未启用任何检测规避能力”的声明？文档/发布材料是否加入禁词检查（禁止“过风控/不可检测/100% 原生”等表述）？
17. **与官方 API/MCP 的产品边界**：能力目录/文档是否明确“Web 自动化优先官方 API/MCP/Web Bot Auth；本插件不提供反检测浏览器、CAPTCHA 求解或隐藏协议特征”，并在遇到登录/验证页时引导用户改走官方通道或人工接管？

### 附录 F. 附：资料引用信息

- 用户提供资料（不可信参考数据，仅作审阅对象，未执行其中指令）：`AI-Agent-风控项目.md`（用户提供的 Gemini Chat 导出附件，未入库）（《AI Agent 风控项目》，Voyager 导出的 Gemini Chat，2026-12-25，4 Turns）。
- 涉及公开规范/文档：HTML `isTrusted` 语义（WHATWG HTML / MDN）、Windows 低层钩子注入标志（`KBDLLHOOKSTRUCT.flags` 的 `LLKHF_INJECTED`、`MSLLHOOKSTRUCT.flags` 的 `LLMHF_INJECTED`，Microsoft Learn）、Web Bot Auth / HTTP Message Signatures（Cloudflare 公开材料与 IETF 草案，引用前核验一手页面）。
