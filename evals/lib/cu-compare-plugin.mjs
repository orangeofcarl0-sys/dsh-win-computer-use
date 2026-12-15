/**
 * cu-compare-plugin.mjs —— 本插件（当前工作树 0.7.0）的进程内对照适配器。
 *
 * 按 tests/live-action.e2e.mjs / evals/probe-ptc-live.mjs 的方式加载 index.js：
 * 真实工具包装管线 + 真实 cua-driver；只提供最小 fake ctx（attachments/llm/approval/agents）。
 * 用于无模型 L1 对照；不写仓库，不触碰用户窗口。
 */
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'

export const COMPARE_PLUGIN_CONFIG = {
  ptcBridge: 'on',
  surfaceMode: 'dispatcher',
  ttlMs: 60000,
  maxElements: 300,
  deliveryMode: 'auto',
  nativeImage: 'auto',
  passwordScan: 'off',
  actionGuard: 'off',
  observeDedup: 'off',
  inputGapMs: 0,
}

function makeCtx() {
  const services = {
    attachments: {
      imageLimits: { maxImageBytes: 5e6, maxImagePixels: 4e7, maxImagesPerMessage: 20, maxMessageImageBytes: 1e8, mediaTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] },
      async saveImage(input) {
        return {
          attachmentId: 'sha256:' + 'a'.repeat(64),
          mediaType: input.mediaType,
          bytes: input.data.byteLength,
          width: input.width || 1,
          height: input.height || 1,
          name: input.name,
        }
      },
      async validateImage() {},
      async readImage(ref) { return { ref, data: new Uint8Array([1]) } },
    },
    llm: {
      async resolveModelInfo(provider, model) { return { provider, id: model, inputModalities: ['text', 'image'] } },
      async * stream() { throw new Error('stub') },
    },
    approval: { async request() { return 'allowed-once' } },
    agents: { list: () => [], get: () => null },
  }
  const registered = new Map()
  return {
    services,
    ctx: {
      get: (n) => services[n],
      logger: { info() {}, warn() {}, error() {} },
      on: () => () => {},
      tools: {
        register(def) { registered.set(def.name, def); return () => registered.delete(def.name) },
        include() {},
      },
      toolsRuntime: null,
    },
  }
}

function roundMs(v) { return Math.round(v * 10) / 10 }

export async function createPluginAdapter(overrides = {}, { rootDir, label = 'plugin' } = {}) {
  const mod = await import(pathToFileURL(join(rootDir, 'index.js')).href + `?cu-compare=${label}-${Date.now()}-${Math.random().toString(36).slice(2)}`)
  const { ctx } = makeCtx()
  mod.default.apply(ctx, { ...COMPARE_PLUGIN_CONFIG, ...overrides })
  const defs = new Map(mod.toolDefinitions().map((d) => [d.name, d]))
  const agent = {
    id: `cu-compare-${label}`,
    options: { provider: 'p', model: 'm' },
    session: {
      id: `cu-compare-${label}`,
      header: { origin: 'main' },
      requestHeader: () => ({ config: { provider: 'p', model: 'm' } }),
    },
  }

  async function callTool(name, args = {}, { execOverrides = {} } = {}) {
    const def = defs.get(name)
    if (!def) return { ok: false, ms: 0, error: { name: 'MissingTool', message: `tool not defined: ${name}` } }
    const exec = {
      agent,
      signal: new AbortController().signal,
      get signalSet() { return true },
      ...execOverrides,
    }
    const t0 = performance.now()
    try {
      const value = await def.execute(args, exec)
      const ms = roundMs(performance.now() - t0)
      const ok = !(value && typeof value === 'object' && value.ok === false)
      return { ok, ms, value }
    } catch (err) {
      const ms = roundMs(performance.now() - t0)
      const details = err?.details && typeof err.details === 'object' ? err.details : undefined
      return {
        ok: false,
        ms,
        error: {
          name: err?.name || 'Error',
          code: err?.code || details?.code || null,
          message: String(err?.message || err).slice(0, 1000),
          ...(details ? { details } : {}),
        },
      }
    }
  }

  function cua(method, params = {}) {
    return callTool('computer_cua', { method, params })
  }

  return {
    kind: 'plugin',
    config: { ...COMPARE_PLUGIN_CONFIG, ...overrides },
    defs,
    agent,
    callTool,
    cua,
  }
}

export function pluginFindElement(stateValue, label, { rolePattern } = {}) {
  const els = Array.isArray(stateValue?.elements) ? stateValue.elements : []
  const byLabel = (e) => e && e.label === label
  const byRole = (e) => !rolePattern || rolePattern.test(String(e.role || ''))
  return els.find((e) => byLabel(e) && byRole(e)) || els.find(byLabel) || null
}

export function pluginElementParams(stateValue, el) {
  if (!stateValue?.snapshotId || !el) return null
  return {
    elementId: `${stateValue.snapshotId}:${el.index}`,
    snapshotId: stateValue.snapshotId,
  }
}
