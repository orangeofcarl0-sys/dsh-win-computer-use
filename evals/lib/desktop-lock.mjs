/**
 * desktop-lock.mjs —— 真机桌面门禁的跨进程文件锁。
 *
 * 同一张交互式桌面只能跑一条真机车道（oracle/release-live/perf/L1/L2/多版本 canary 都必须串行）。
 * 锁文件写 pid/startTime/token/心跳时间；拿不到锁时返回持有者信息（调用方应排队/退出 2 而不是并发跑）。
 * 仅提供最小可靠实现（无第三方依赖）；锁文件默认放 %TEMP%/dsh-desktop-eval.lock，可用 DSH_DESKTOP_LOCK 覆盖。
 */
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { randomBytes } from 'node:crypto'

export const DEFAULT_DESKTOP_LOCK = process.env.DSH_DESKTOP_LOCK || join(tmpdir(), 'dsh-desktop-eval.lock')

function pidAlive(pid) {
  const n = Number(pid)
  if (!Number.isInteger(n) || n <= 0) return false
  try { process.kill(n, 0); return true } catch (err) { return err?.code === 'EPERM' }
}

function readLock(file) {
  try {
    const raw = readFileSync(file, 'utf8')
    const data = JSON.parse(raw)
    return data && typeof data === 'object' ? data : null
  } catch { return null }
}

/**
 * @param {{lockPath?:string, label?:string, staleMs?:number, forceStale?:boolean}} opts
 * @returns {{ok:boolean, lockPath:string, token?:string, holder?:object|null, staleRemoved?:boolean, error?:string, release?:()=>void, touch?:()=>void}}
 */
export function acquireDesktopLock(opts = {}) {
  const lockPath = opts.lockPath || DEFAULT_DESKTOP_LOCK
  const label = String(opts.label || 'gate')
  const staleMs = Math.max(60_000, Number(opts.staleMs) || 2 * 60 * 60 * 1000)
  try { mkdirSync(dirname(lockPath), { recursive: true }) } catch {}
  const token = randomBytes(12).toString('hex')
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(lockPath, 'wx')
      const data = {
        pid: process.pid,
        token,
        label,
        startedAt: new Date().toISOString(),
        heartbeatAt: new Date().toISOString(),
        host: process.env.COMPUTERNAME || process.env.HOSTNAME || '',
      }
      try { writeFileSync(fd, JSON.stringify(data, null, 2), 'utf8') } finally { closeSync(fd) }
      const release = () => {
        try {
          const cur = readLock(lockPath)
          if (!cur || cur.token !== token) return false
          unlinkSync(lockPath)
          return true
        } catch { return false }
      }
      const touch = () => {
        try {
          const cur = readLock(lockPath)
          if (!cur || cur.token !== token) return false
          cur.heartbeatAt = new Date().toISOString()
          writeFileSync(lockPath, JSON.stringify(cur, null, 2), 'utf8')
          return true
        } catch { return false }
      }
      return { ok: true, lockPath, token, release, touch }
    } catch (err) {
      if (err?.code !== 'EEXIST') return { ok: false, lockPath, error: String(err?.message || err) }
      const holder = readLock(lockPath)
      const mtime = (() => { try { return statSync(lockPath).mtimeMs } catch { return 0 } })()
      const ageMs = mtime ? Date.now() - mtime : Number.POSITIVE_INFINITY
      const alive = holder?.pid ? pidAlive(holder.pid) : false
      const stale = Boolean(opts.forceStale) || (!alive && ageMs > 5000) || ageMs > staleMs
      if (stale && existsSync(lockPath)) {
        try { unlinkSync(lockPath) } catch {}
        continue
      }
      return { ok: false, lockPath, holder, error: 'desktop lock held by another run' }
    }
  }
  return { ok: false, lockPath, holder: readLock(lockPath), error: 'desktop lock held by another run' }
}
