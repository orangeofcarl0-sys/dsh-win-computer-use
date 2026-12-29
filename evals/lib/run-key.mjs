/**
 * Per-task eval state-signing key.
 *
 * The key lives outside the agent-writable task sandbox
 * (%USERPROFILE%/.dsh/s4-evals/_keys/<task>.key) and is passed to
 * setup/oracle/cleanup/simulate via S4_RUN_KEY. common.ps1 signs every
 * Write-TestState with HMAC-SHA256 and Read-TestState rejects tampered state.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'

export function runKeyPath(taskId) {
  const id = String(taskId || 'default').toLowerCase()
  return join(homedir(), '.dsh', 's4-evals', '_keys', `${id}.key`)
}

export function getRunKey(taskId) {
  const p = runKeyPath(taskId)
  try {
    if (existsSync(p)) {
      const k = readFileSync(p, 'utf8').trim()
      if (/^[0-9a-f]{64}$/.test(k)) return k
    }
  } catch {}
  mkdirSync(join(homedir(), '.dsh', 's4-evals', '_keys'), { recursive: true })
  const k = randomBytes(32).toString('hex')
  try { writeFileSync(p, k + '\n', { encoding: 'utf8' }) } catch {}
  return k
}
