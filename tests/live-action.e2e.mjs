/**
 * 真桌面动作闭环 E2E + 稳定性循环（兼容入口，已聚合到 evals/release-live.mjs 的 notepad phase）。
 *
 * 目标窗口：临时目录里一个唯一命名的 txt（LIVE-E2E-<stamp>.txt）由非提权 PS 打开；
 * 每轮复用同一个 Notepad 窗口执行 observe → type → UIA 独立读回 → verify → clipboard → wait；
 * 另覆盖 app_launch 真机启动路径。不按进程名杀、不强行关闭脏 Notepad 标签，残留标签由人工关闭。
 *
 * 运行：node tests/live-action.e2e.mjs [轮数，默认 3]
 */
import { runReleaseLive } from '../evals/release-live.mjs'

const rounds = Number(process.argv[2] || '3')
try {
  const report = await runReleaseLive({ phases: ['notepad'], rounds, standalone: true })
  process.exit(report.ok ? 0 : 1)
} catch (err) {
  console.error(`live-action: ${String(err?.message || err)}`)
  process.exit(1)
}
