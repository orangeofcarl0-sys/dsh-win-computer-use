/**
 * runtimeState.js —— 会话/Agent 级运行时状态容器。
 *
 * 用 WeakMap<Agent, RuntimeState> 隔离各 Agent 的快照、输入门禁、观察缓存、
 * 重复抑制、委派预算；无 Agent 的调用使用 defaultRuntime。
 * AsyncLocalStorage 让深层模块（snapshot/observe/loopGuard/task）无需显式传 exec：
 * 工具 wrap 入口调用 runWithRuntime(exec, fn)，内部 currentRuntime() 即当前 Agent 状态。
 *
 * 模块顶层只保留不可变常量与进程级缓存（驱动能力/配置）；会话状态都在这里。
 */
import { AsyncLocalStorage } from 'node:async_hooks'

function createRuntimeState() {
  return {
    snapshot: null,
    inputGuards: new Map(),
    dedup: new Map(),
    observeHistory: new Map(),
    lastZoom: new Map(),
    appIdentityCache: new Map(),
    accessCache: null,
    loopGuard: new Map(),
    taskCalls: 0,
  }
}

let defaultRuntime = createRuntimeState()
let byAgent = new WeakMap()
let lastActive = defaultRuntime
const storage = new AsyncLocalStorage()

/** 取 exec 对应 Agent 的运行时（无 Agent 时返回 defaultRuntime）。 */
export function runtimeFor(exec) {
  const agent = exec?.agent
  if (!agent || typeof agent !== 'object') return defaultRuntime
  let runtime = byAgent.get(agent)
  if (!runtime) {
    runtime = createRuntimeState()
    byAgent.set(agent, runtime)
  }
  return runtime
}

/** 当前异步上下文绑定的运行时；无上下文时回退到最近活跃运行时（兼容直接模块调用/测试）。 */
export function currentRuntime() {
  return storage.getStore() || lastActive || defaultRuntime
}

/** 在指定 Agent 运行时上下文中执行 fn。 */
export function runWithRuntime(exec, fn) {
  const agent = exec?.agent
  if (!agent || typeof agent !== 'object') {
    return storage.run(defaultRuntime, fn)
  }
  const runtime = runtimeFor(exec)
  lastActive = runtime
  return storage.run(runtime, fn)
}

/** 插件 apply/重载：丢弃全部旧运行时（旧 Agent 下次访问得到全新状态）。 */
export function resetRuntimeState() {
  defaultRuntime = createRuntimeState()
  byAgent = new WeakMap()
  lastActive = defaultRuntime
}
