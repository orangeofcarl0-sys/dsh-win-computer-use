/**
 * inputCoordinator.js —— 进程内真实输入租约（real-input lease）协调器。
 *
 * 目标：同一进程内的多个 Agent / PTC / batch 调用不会交错执行“真实输入面”手势
 *       （前台切换→动作→CAS 恢复、私有拖拽、真实指针悬停、B1–B3、前台激活/前置）。
 *
 * 边界：
 *  - 只协调本进程；不宣称跨进程互斥（跨进程 broker 留待后续）。
 *  - 后台读/后台 UIA/消息（L1 B0）不占真实输入租约，可并行。
 *  - 用户优先的抢占/活动检查由调用方在租约内执行（等待期间用户活动可能在获得
 *    租约后复查）；租约本身不发送输入、不修改桌面。
 *  - 可重入：同一异步上下文已持有租约时，嵌套调用直接执行（例如 cuaDeliver
 *    包裹整段 foreground 流程，内部 cuaCall(bring_to_front/click) 不重复排队）。
 *  - 等待有界（默认 2000ms），stop/resume/apply 代次变化时立刻拒绝等待者；
 *    执行体抛错/超时仍经 finally 释放，避免孤儿租约。
 */
import { AsyncLocalStorage } from 'node:async_hooks'
import { currentGeneration } from './runtimeState.js'

export class InputLeaseError extends Error {
  constructor(code, message, details = {}) {
    super(message)
    this.name = 'InputLeaseError'
    this.code = code
    this.actionSent = false
    this.dispatchStatus = 'not_sent'
    this.retry = 'reobserve'
    for (const [k, v] of Object.entries(details)) {
      if (v !== undefined) this[k] = v
    }
  }
}

function makeLeaseError(code, label, detail) {
  const name = label || '真实输入'
  if (code === 'INPUT_LEASE_ABORTED') {
    return new InputLeaseError(
      'INPUT_LEASE_ABORTED',
      `[INPUT_LEASE_ABORTED] 会话已停止/重载（${detail || 'generation changed'}）；${name}未发送。请重新观察后再操作，不要连续重试。`,
      { leaseLabel: name },
    )
  }
  return new InputLeaseError(
    'INPUT_LEASE_BUSY',
    `[INPUT_LEASE_BUSY] 另一个真实输入操作仍在进行（${detail || 'busy'}）；${name}未发送。请稍等并先重新观察，不要连续重试。`,
    { leaseLabel: name },
  )
}

/** 可独立实例化（测试）的进程内互斥租约。 */
export class InputLeaseCoordinator {
  constructor({ now = Date.now, defaultWaitMs = 2000, defaultTtlMs = 15000, pollMs = 25 } = {}) {
    this.now = typeof now === 'function' ? now : Date.now
    this.defaultWaitMs = Math.max(0, Number(defaultWaitMs) || 0)
    this.defaultTtlMs = Math.max(1, Number(defaultTtlMs) || 15000)
    this.pollMs = Math.max(0, Number(pollMs) || 25)
    this.owner = null
    this.waiters = []
    this.tokenSeq = 0
    this.stats = {
      acquired: 0, immediate: 0, conflicts: 0, waitTimeout: 0,
      aborted: 0, totalWaitMs: 0, reentrant: 0, released: 0, externalReleases: 0,
    }
  }

  snapshot() {
    return {
      active: this.owner
        ? {
          id: this.owner.id, label: this.owner.label, acquiredAt: this.owner.acquiredAt,
          expiresAt: this.owner.expiresAt, generation: this.owner.generation,
          expired: this.now() > this.owner.expiresAt,
        }
        : null,
      waiting: this.waiters.length,
      stats: { ...this.stats },
    }
  }

  _grant(label, startedAt, waitMs, ttlMs) {
    const now = this.now()
    const token = {
      id: ++this.tokenSeq,
      label: String(label || '真实输入'),
      acquiredAt: now,
      expiresAt: now + (Number(ttlMs) > 0 ? Number(ttlMs) : this.defaultTtlMs),
      ttlMs: Number(ttlMs) > 0 ? Number(ttlMs) : this.defaultTtlMs,
      generation: currentGeneration(),
      released: false,
      waitMs,
    }
    this.owner = token
    this.stats.acquired++
    if (waitMs <= 0) this.stats.immediate++
    else this.stats.totalWaitMs += Math.max(0, now - startedAt)
    return token
  }

  /** 等待期间续期（持有者心跳）；不改变所有权。 */
  heartbeat(token, extendMs = undefined) {
    if (!token || this.owner !== token) return false
    const add = Number(extendMs) > 0 ? Number(extendMs) : token.ttlMs
    token.expiresAt = this.now() + add
    return true
  }

  async acquire({ label = '真实输入', waitTimeoutMs, ttlMs, shouldAbort } = {}) {
    const started = this.now()
    if (!this.owner) return this._grant(label, started, 0, ttlMs)
    this.stats.conflicts++
    const waitMs = Math.max(0, Number.isFinite(Number(waitTimeoutMs)) ? Number(waitTimeoutMs) : this.defaultWaitMs)
    const startGeneration = currentGeneration()
    const abortCheck = typeof shouldAbort === 'function'
      ? shouldAbort
      : () => currentGeneration() !== startGeneration
    if (abortCheck() === true) {
      this.stats.aborted++
      throw makeLeaseError('INPUT_LEASE_ABORTED', label, '会话代次已变化')
    }
    if (waitMs === 0) {
      throw makeLeaseError('INPUT_LEASE_BUSY', label, `持有者=${this.owner.label}`)
    }
    return await new Promise((resolve, reject) => {
      const waiter = {
        label, started, resolve, reject, done: false, waitMs, abortCheck,
        timer: null, abortTimer: null, ttlMs,
      }
      const cleanup = () => {
        waiter.done = true
        if (waiter.timer) { clearTimeout(waiter.timer); waiter.timer = null }
        if (waiter.abortTimer) { clearInterval(waiter.abortTimer); waiter.abortTimer = null }
        const i = this.waiters.indexOf(waiter)
        if (i >= 0) this.waiters.splice(i, 1)
      }
      const finish = (ok, value) => {
        if (waiter.done) return
        cleanup()
        if (ok) resolve(value)
        else reject(value)
      }
      waiter.finish = finish
      waiter.timer = setTimeout(() => {
        this.stats.waitTimeout++
        finish(false, makeLeaseError('INPUT_LEASE_BUSY', label, `等待 ${waitMs}ms 超时；持有者=${this.owner?.label || 'unknown'}`))
      }, waitMs)
      if (this.pollMs > 0) {
        waiter.abortTimer = setInterval(() => {
          let abort = false
          try { abort = waiter.abortCheck() === true } catch { abort = false }
          if (abort) {
            this.stats.aborted++
            finish(false, makeLeaseError('INPUT_LEASE_ABORTED', label, '会话代次已变化/已停止'))
          }
        }, this.pollMs)
      }
      this.waiters.push(waiter)
    })
  }

  release(token) {
    if (!token) return false
    if (this.owner !== token) {
      if (!token.released) this.stats.externalReleases++
      return false
    }
    token.released = true
    this.owner = null
    this.stats.released++
    this._pump()
    return true
  }

  _pump() {
    while (!this.owner && this.waiters.length > 0) {
      const waiter = this.waiters[0]
      if (!waiter) break
      let abort = false
      try { abort = waiter.abortCheck() === true } catch { abort = false }
      if (abort) {
        this.stats.aborted++
        waiter.finish(false, makeLeaseError('INPUT_LEASE_ABORTED', waiter.label, '会话代次已变化/已停止'))
        continue
      }
      const waitMs = Math.max(0, this.now() - waiter.started)
      const token = this._grant(waiter.label, waiter.started, waitMs, waiter.ttlMs)
      waiter.finish(true, token)
      break
    }
  }

  /** 仅测试/生命周期收尾：拒绝全部等待者并清空持有者（不发送输入）。 */
  reset(reason = 'reset') {
    const owner = this.owner
    this.owner = null
    if (owner) owner.released = true
    for (const waiter of this.waiters.slice()) {
      waiter.finish(false, makeLeaseError('INPUT_LEASE_ABORTED', waiter.label, reason))
    }
    this.waiters.length = 0
  }
}

export const realInputLease = new InputLeaseCoordinator()
const leaseContext = new AsyncLocalStorage()

/**
 * 在真实输入租约内执行 fn；同一异步上下文可重入。
 * @param {InputLeaseCoordinator} coordinator
 * @param {string} label 人类可读操作名（用于错误/统计）
 * @param {() => Promise<any>} fn
 * @param {{waitTimeoutMs?:number, ttlMs?:number, shouldAbort?:()=>boolean}} opts
 */
export async function runWithLease(coordinator, label, fn, opts = {}) {
  const held = leaseContext.getStore()
  if (held && held.coordinator === coordinator && held.token && !held.token.released) {
    coordinator.stats.reentrant++
    return await fn(held.token)
  }
  const startGen = currentGeneration()
  const token = await coordinator.acquire({
    label,
    waitTimeoutMs: opts.waitTimeoutMs,
    ttlMs: opts.ttlMs,
    shouldAbort: typeof opts.shouldAbort === 'function'
      ? opts.shouldAbort
      : () => currentGeneration() !== startGen,
  })
  return await leaseContext.run({ coordinator, token }, async () => {
    try {
      return await fn(token)
    } finally {
      coordinator.release(token)
    }
  })
}

export async function withRealInputLease(label, fn, opts = {}) {
  return runWithLease(realInputLease, label, fn, opts)
}

/** 当前异步上下文是否已持有某个真实输入租约（诊断/测试）。 */
export function heldRealInputLease() {
  const held = leaseContext.getStore()
  return held && held.coordinator === realInputLease && held.token && !held.token.released
    ? { id: held.token.id, label: held.token.label }
    : null
}
