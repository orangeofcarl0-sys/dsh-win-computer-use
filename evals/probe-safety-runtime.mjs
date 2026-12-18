/**
 * probe-safety-runtime.mjs — 兼容入口：真机安全运行时探针（13 项）。
 *
 * 已聚合到 evals/release-live.mjs 的 safety phase；保留本脚本用于单独运行/排障。
 * 共享 release-fixture 与统一插件配置；精确 HWND/PID 清理。
 *
 * Run: node evals/probe-safety-runtime.mjs
 */
import { runReleaseLive } from './release-live.mjs'

const report = await runReleaseLive({ phases: ['safety'], standalone: true })
process.exit(report.ok ? 0 : 1)
