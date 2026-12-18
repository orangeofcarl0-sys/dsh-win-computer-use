/**
 * probe-features-live.mjs — 兼容入口：阶段 1–3 新特性真机探针（17 项）。
 *
 * 已聚合到 evals/release-live.mjs 的 features phase；保留本脚本用于单独运行/排障。
 * 共享 release-fixture（主窗 + owned popup）与统一插件配置；精确 HWND/PID 清理。
 *
 * Run: node evals/probe-features-live.mjs
 */
import { runReleaseLive } from './release-live.mjs'

const report = await runReleaseLive({ phases: ['features'], standalone: true })
process.exit(report.ok ? 0 : 1)
