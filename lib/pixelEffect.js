/**
 * pixelEffect.js —— 像素区域效果三态判定（纯函数，无 I/O / 无依赖）。
 *
 * 三态：changed / unchanged / undecidable（可选 unavailable）。
 * 与 windows-parallel/pixel-effect 同思路：不把闪烁/光标/抗锯齿噪声当成"生效"；
 * 中间带明确报告 undecidable，绝不强行归为成功。
 */
export const PIXEL_DEFAULTS = Object.freeze({
  channelTolerance: 8,
  changedAt: 0.002,
  noiseAt: 0.0002,
  minPixels: 16,
})

function finiteOr(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

export function evaluatePixelStats(stats, opts = {}) {
  const o = { ...PIXEL_DEFAULTS, ...(opts && typeof opts === 'object' ? opts : {}) }
  const totalPixels = Number(stats?.totalPixels) || 0
  const changedPixels = Number(stats?.changedPixels) || 0
  const minPixels = Math.max(1, finiteOr(o.minPixels, PIXEL_DEFAULTS.minPixels))
  const ratio = totalPixels > 0 ? changedPixels / totalPixels : 0
  const base = {
    changedPixels,
    totalPixels,
    ratio,
    bounds: stats?.bounds || null,
    maxDelta: Number(stats?.maxDelta) || 0,
    channelTolerance: finiteOr(o.channelTolerance, PIXEL_DEFAULTS.channelTolerance),
    changedAt: finiteOr(o.changedAt, PIXEL_DEFAULTS.changedAt),
    noiseAt: finiteOr(o.noiseAt, PIXEL_DEFAULTS.noiseAt),
  }
  if (!(totalPixels >= minPixels)) {
    return { ...base, status: 'unavailable', reason: 'too_few_pixels' }
  }
  if (ratio >= base.changedAt) return { ...base, status: 'changed', reason: 'ratio_at_or_above_changedAt' }
  if (ratio <= base.noiseAt) return { ...base, status: 'unchanged', reason: 'ratio_at_or_below_noiseAt' }
  return { ...base, status: 'undecidable', reason: 'ratio_between_thresholds' }
}
