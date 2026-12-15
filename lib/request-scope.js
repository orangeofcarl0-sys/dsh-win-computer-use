/**
 * request-scope.js —— 单次请求内的只读解析缓存与预取上下文（AsyncLocalStorage）。
 *
 * 供 PTC computer_cua 与 observe 身份解析共用：同一次调用内复用 apps/windows
 * Promise（失败自动清空缓存），并可预取窗口列表避免重复 list_windows；
 * 不跨调用保留，不改变公开参数/schema。
 */
import { AsyncLocalStorage } from 'node:async_hooks'

const store = new AsyncLocalStorage()

/** 在全新请求作用域内执行 fn；返回 Promise 或值原样传递。 */
export function runWithRequestScope(fn) {
  return store.run({ apps: null, windows: null, prefetchedWindows: null }, fn)
}

/**
 * 读取当前请求作用域内的惰性缓存 key（'apps' / 'windows'）。
 * 作用域外直接执行 loader（保持普通工具调用路径不变）；loader 失败会清空缓存避免污染后续调用。
 */
export function scopeLookup(key, loader) {
  const scope = store.getStore()
  if (!scope) return Promise.resolve().then(loader)
  const existing = scope[key]
  if (existing) return existing
  let p
  try {
    p = Promise.resolve(loader())
  } catch (err) {
    return Promise.reject(err)
  }
  p = p.catch((err) => {
    if (scope[key] === p) scope[key] = null
    throw err
  })
  scope[key] = p
  return p
}

/** 使当前请求作用域内的 apps/windows 缓存失效（launch 后调用）；key 省略则全部失效。 */
export function invalidateRequestScope(key = null) {
  const scope = store.getStore()
  if (!scope) return
  if (key === null || key === 'apps') scope.apps = null
  if (key === null || key === 'windows') scope.windows = null
}

/** 预取窗口列表上下文：仅在同一次请求/观察内生效，结束自动恢复。 */
export function withPrefetchedWindows(windows, fn) {
  if (!Array.isArray(windows)) return fn()
  const scope = store.getStore()
  if (!scope) return store.run({ apps: null, windows: null, prefetchedWindows: windows }, fn)
  const prev = scope.prefetchedWindows
  scope.prefetchedWindows = windows
  let result
  try {
    result = fn()
  } catch (err) {
    scope.prefetchedWindows = prev
    throw err
  }
  if (result && typeof result.then === 'function') {
    return result.finally(() => { scope.prefetchedWindows = prev })
  }
  scope.prefetchedWindows = prev
  return result
}

export function currentPrefetchedWindows() {
  return store.getStore()?.prefetchedWindows || null
}
