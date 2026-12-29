/**
 * driver.capabilities.mjs —— 版本解析、能力预设、请求映射与自适应学习。
 * 不 spawn 真实驱动：fake transport 的 runOnce 返回固定文本。
 */
import assert from 'node:assert/strict'
import {
  compareVersions, parseVersionText, parseContractText, baseCapabilities,
  capabilitiesFor, mapRequest, mapToolRequest, learnFromResponse, learnFromError,
  detectCapabilities, capabilitySummary,
} from '../lib/driver/capabilities.js'
import {
  configureDriver, ensureDriverInfo, resetDriverInfo, getDriverInfoSync,
} from '../lib/driver/info.js'
import { cropPng, readPngHeader } from '../lib/observe/png.js'
import { mapLocalZoomPoint, noteZoom, getLastZoom, clearZoom } from '../lib/observe.js'
import { roleKey, roleDisplay } from '../lib/roles.js'
import { crc32, deflateSync, inflateSync } from 'node:zlib'

let failures = 0
const check = (name, fn) => {
  try {
    fn()
    console.log(`✅ ${name}`)
  } catch (err) {
    failures++
    console.log(`❌ ${name} — ${String(err.message).slice(0, 200)}`)
  }
}
const checkAsync = async (name, fn) => {
  try {
    await fn()
    console.log(`✅ ${name}`)
  } catch (err) {
    failures++
    console.log(`❌ ${name} — ${String(err.message).slice(0, 200)}`)
  }
}

check('C1 版本解析：cua-driver 0.23.2 / v0.53.0 / 预发布', () => {
  assert.equal(parseVersionText('cua-driver 0.23.2'), '0.23.2')
  assert.equal(parseVersionText('cua-driver-rs v0.53.0'), '0.53.0')
  assert.equal(parseVersionText('cua-driver 0.52.13-beta.1'), '0.52.13')
  assert.equal(parseVersionText('no version here'), null)
})

check('C2 semver 比较', () => {
  assert.equal(compareVersions('0.23.2', '0.39.0'), -1)
  assert.equal(compareVersions('0.39.0', '0.39.0'), 0)
  assert.equal(compareVersions('0.53.0', '0.52.13'), 1)
  assert.equal(compareVersions('0.9.0', '0.10.0'), -1)
})

check('C3 0.23.2 → legacy，tree_format 可用但原生 drag 不可用', () => {
  const c = capabilitiesFor({ version: '0.23.2' })
  assert.equal(c.profile, 'legacy')
  assert.equal(c.treeFormat, true)
  assert.equal(c.dragModifier, false)
  assert.equal(c.pointerCapture, false)
  assert.equal(c.captureOnly, false)
  assert.equal(c.flatWindow, false)
  assert.equal(c.screenshotFrame, false)
})

check('C4 0.39.0 → modern，原生 drag modifier', () => {
  const c = capabilitiesFor({ version: '0.39.0' })
  assert.equal(c.profile, 'modern')
  assert.equal(c.dragModifier, true)
  assert.equal(c.pointerCapture, false)
  assert.equal(c.captureOnly, false)
  assert.equal(c.flatWindow, false)
})

check('C4b 0.52.13 → 像素动作需要截图上下文，支持 capture-only', () => {
  const c = capabilitiesFor({ version: '0.52.13' })
  assert.equal(c.pointerCapture, true)
  assert.equal(c.captureOnly, true)
  assert.equal(c.profile, 'modern')
})

await checkAsync('C5 中间/0.86/0.87 版本能力边界与工具面映射', async () => {
  const c = capabilitiesFor({ version: '0.53.0' })
  assert.equal(c.profile, 'latest')
  assert.equal(c.dragModifier, true)
  assert.equal(c.flatWindow, true)
  assert.equal(c.screenshotFrame, true)
  assert.equal(c.captureOnly, true)
  const c87 = capabilitiesFor({ version: '0.87.0' })
  assert.equal(c87.v087, true)
  assert.equal(c87.hotkeyTool, false)
  assert.equal(c87.moveCursorTool, false)
  assert.equal(c87.hoverTool, true)
  assert.equal(c87.zoomTool, false)
  assert.equal(c87.verifyStateTool, false)
  assert.equal(c87.cursorThemeTool, false)
  assert.equal(c87.typeTextPreflight, true)
  assert.equal(c87.screenshotFormatArg, true)
  assert.equal(c87.serializeMcp, true)
  assert.equal(c87.moveCursorScreen, false)
  assert.equal(c87.screenshotFrame, false)
  // 中间代表性版本边界（0.53.1 / 0.70 / 0.77 / 0.79 / 0.85 / 0.86）
  const c53 = capabilitiesFor({ version: '0.53.1' })
  assert.equal(c53.profile, 'latest')
  assert.equal(c53.hotkeyTool, true)
  assert.equal(c53.zoomTool, true)
  assert.equal(c53.verifyStateTool, true)
  assert.equal(c53.serializeMcp, false)
  assert.equal(c53.typeTextPreflight, false)
  const c77 = capabilitiesFor({ version: '0.77.0' })
  assert.equal(c77.serializeMcp, false)
  assert.equal(c77.hotkeyTool, true)
  assert.equal(c77.zoomTool, true)
  const c79 = capabilitiesFor({ version: '0.79.0' })
  assert.equal(c79.serializeMcp, true)
  assert.equal(c79.hotkeyTool, true)
  assert.equal(c79.zoomTool, true)
  assert.equal(c79.verifyStateTool, true)
  assert.equal(c79.typeTextPreflight, false)
  const c85 = capabilitiesFor({ version: '0.85.0' })
  assert.equal(c85.serializeMcp, true)
  assert.equal(c85.typeTextPreflight, true)
  assert.equal(c85.hotkeyTool, true)
  assert.equal(c85.zoomTool, true)
  assert.equal(c85.verifyStateTool, true)
  assert.equal(c85.cursorThemeTool, true)
  const c86 = capabilitiesFor({ version: '0.86.0' })
  assert.equal(c86.v087, false)
  assert.equal(c86.serializeMcp, true)
  assert.equal(c86.typeTextPreflight, true)
  assert.equal(c86.hotkeyTool, false)
  assert.equal(c86.moveCursorTool, false)
  assert.equal(c86.hoverTool, false)
  assert.equal(c86.zoomTool, false)
  assert.equal(c86.verifyStateTool, true)
  assert.equal(c86.cursorThemeTool, false)
  assert.equal(c86.screenshotFormatArg, false)
  const hot86 = mapToolRequest('hotkey', { keys: ['ctrl', 's'] }, c86)
  assert.equal(hot86.tool, 'press_key')
  assert.deepEqual(hot86.args, { key: 's', modifiers: ['ctrl'] })
  assert.equal(mapToolRequest('move_cursor', { x: 1, y: 2 }, c86).tool, 'move_cursor')
  const hot = mapToolRequest('hotkey', { session: 's', pid: 1, window_id: 7, keys: ['ctrl', 'shift', 's'], delivery_mode: 'foreground' }, c87)
  assert.equal(hot.tool, 'press_key')
  assert.deepEqual(hot.args, { session: 's', pid: 1, window_id: 7, delivery_mode: 'foreground', key: 's', modifiers: ['ctrl', 'shift'] })
  const hov = mapToolRequest('move_cursor', { session: 's', x: 10, y: 20, scope: 'window' }, c87)
  assert.equal(hov.tool, 'hover')
  assert.deepEqual(hov.args, { session: 's', x: 10, y: 20, scope: 'window' })
  const hovT = mapToolRequest('move_cursor', { session: 's', x: 10, y: 20, scope: 'window', pid: 1, window_id: 7, target: { kind: 'window', pid: 1, window_id: 7 } }, c87)
  assert.equal(hovT.tool, 'hover')
  assert.deepEqual(hovT.args, { session: 's', x: 10, y: 20, target: { kind: 'window', pid: 1, window_id: 7 } })
  const old = mapToolRequest('hotkey', { keys: ['ctrl', 's'] }, capabilitiesFor({ version: '0.52.13' }))
  assert.equal(old.tool, 'hotkey')
  // 0.87 本地裁剪 zoom：PNG 裁剪 + 1:1 坐标映射（图内像素 → 窗口截图坐标）
  const fixture = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAECAIAAAA8r+mnAAAAbElEQVR4nGNgYGRiYWXj4OTi4eUTEBQSERWTkJSSkZVjUFBUUlFV09DU0tHVMzA0MjE1s7C0srG1Y3BwdHJxdfPw9PLx9QsIDAoJDYuIjIqJjWNISExKSU3LyMzKyc0rKCwqKS2rqKyqqa0DAA7xF6Hf6E6tAAAAAElFTkSuQmCC', 'base64')
  assert.equal(readPngHeader(fixture)?.width, 8)
  const cropped = await cropPng(fixture, { x: 2, y: 1, w: 3, h: 2 })
  const ch = readPngHeader(cropped.png)
  assert.equal(ch?.width, 3)
  assert.equal(ch?.height, 2)
  const idatLen = cropped.png.readUInt32BE(33)
  const raw = inflateSync(cropped.png.subarray(41, 41 + idatLen))
  // 源 RGB 像素值 = (y*8+x)*4+c；裁剪后应为 x=2..4,y=1..2
  assert.deepEqual([...raw.subarray(0, 10)], [0, 40, 41, 42, 44, 45, 46, 48, 49, 50])
  // 流式裁剪回归：跨 inflate chunk 边界 + 混合行滤波 0–4 + 多 IDAT 分片 + 像素等价
  {
    const w = 2048, h = 40, ch = 4, stride = w * ch
    const pix = Buffer.alloc(stride * h)
    for (let i = 0; i < pix.length; i++) pix[i] = (i * 131 + (i >> 7) * 17) & 0xff
    const paeth = (a, b, c) => {
      const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c)
      return pa <= pb && pa <= pc ? a : (pb <= pc ? b : c)
    }
    const rows = []
    for (let y = 0; y < h; y++) {
      const ft = y % 5
      const line = Buffer.alloc(stride + 1); line[0] = ft
      const cur = pix.subarray(y * stride, (y + 1) * stride)
      const prev = y ? pix.subarray((y - 1) * stride, y * stride) : Buffer.alloc(stride)
      for (let i = 0; i < stride; i++) {
        const a = i >= ch ? cur[i - ch] : 0; const b = prev[i]; const c = i >= ch ? prev[i - ch] : 0
        const pred = ft === 1 ? a : ft === 2 ? b : ft === 3 ? ((a + b) >> 1) : ft === 4 ? paeth(a, b, c) : 0
        line[i + 1] = (cur[i] - pred) & 0xff
      }
      rows.push(line)
    }
    const comp = deflateSync(Buffer.concat(rows), { level: 1 })
    const mkChunk = (type, data) => {
      const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, 'ascii')
      const tail = Buffer.alloc(4); tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0)
      return Buffer.concat([head, data, tail])
    }
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6
    const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const cut1 = Math.floor(comp.length / 3); const cut2 = Math.floor(comp.length * 2 / 3)
    const streaming = Buffer.concat([
      sig, mkChunk('IHDR', ihdr),
      mkChunk('IDAT', comp.subarray(0, cut1)), mkChunk('IDAT', comp.subarray(cut1, cut2)),
      mkChunk('IDAT', comp.subarray(cut2)), mkChunk('IEND', Buffer.alloc(0)),
    ])
    const rc = { x: 17, y: 5, w: 33, h: 11 }
    const out = await cropPng(streaming, rc, { level: 1 })
    assert.equal(out.width, 33); assert.equal(out.height, 11)
    const idatOut = out.png.readUInt32BE(33)
    const dec = inflateSync(out.png.subarray(41, 41 + idatOut))
    for (let y = 0; y < rc.h; y++) {
      assert.equal(dec[y * (rc.w * 4 + 1)], 0)
      const off = y * (rc.w * 4 + 1) + 1
      assert.ok(dec.subarray(off, off + rc.w * 4).equals(pix.subarray(((rc.y + y) * w + rc.x) * 4, ((rc.y + y) * w + rc.x + rc.w) * 4)))
    }
    // 截断压缩流（少 5 行）→ 拒绝，不返回半截图
    const shortRaw = Buffer.concat(rows.slice(0, h - 5))
    const truncated = Buffer.concat([sig, mkChunk('IHDR', ihdr), mkChunk('IDAT', deflateSync(shortRaw)), mkChunk('IEND', Buffer.alloc(0))])
    await assert.rejects(() => cropPng(truncated, { x: 0, y: 0, w: 1, h: 1 }), /图像数据不完整/)
    // 大 IDAT 背压 + 首行未知滤波 → 快速拒绝（不因 drain 等待挂起）
    const badRaw = Buffer.concat(rows); badRaw[0] = 9
    const badComp = deflateSync(badRaw, { level: 0 })
    const badPng = Buffer.concat([sig, mkChunk('IHDR', ihdr), mkChunk('IDAT', badComp), mkChunk('IEND', Buffer.alloc(0))])
    let badTimer = null
    try {
      await assert.rejects(() => Promise.race([
        cropPng(badPng, { x: 0, y: 0, w: 1, h: 1 }),
        new Promise((_, reject) => { badTimer = setTimeout(() => reject(new Error('cropPng timeout')), 2000) }),
      ]), /未知行滤波类型/)
    } finally {
      if (badTimer) clearTimeout(badTimer)
    }
  }
  await assert.rejects(() => cropPng(Buffer.from('not-png'), { x: 0, y: 0, w: 1, h: 1 }))
  assert.deepEqual(mapLocalZoomPoint({ local: true, imageW: 100, imageH: 50, windowRect: { x: 20, y: 10, w: 200, h: 100 } }, 50, 25), { x: 120, y: 60 })
  assert.equal(mapLocalZoomPoint({ imageW: 100, imageH: 50 }, 50, 25), null)
  assert.equal(mapLocalZoomPoint({ local: true, imageW: 100, imageH: 50, windowRect: { x: 20, y: 10, w: 200, h: 100 } }, NaN, 25), null)
  // 角色语义单一出口（roles.js）：本地化 UIA 角色与英文规范角色等价
  assert.equal(roleKey('按钮'), 'button')
  assert.equal(roleKey('button'), 'button')
  assert.equal(roleDisplay('输入框'), 'Edit')
  assert.equal(roleDisplay('unknownrole'), 'unknownrole')
  // noteZoom 必须保留本地裁剪窗口矩形（曾漏存导致 from_zoom 仍透传给 0.87 被拒）
  clearZoom(4242)
  noteZoom(4242, 7, { imageW: 160, imageH: 80, local: true, windowRect: { x: 228, y: 101, w: 160, h: 80 } })
  assert.deepEqual(mapLocalZoomPoint(getLastZoom(4242, 7), 80, 40), { x: 308, y: 141 })
  noteZoom(4242, 7, { imageW: 160, imageH: 80 })
  assert.equal(mapLocalZoomPoint(getLastZoom(4242, 7), 80, 40), null)
  clearZoom(4242)
})

check('C6 显式 legacy 覆盖新版本能力', () => {
  const c = capabilitiesFor({ version: '0.53.0', profile: 'legacy' })
  assert.equal(c.profile, 'legacy')
  assert.equal(c.dragModifier, false)
  assert.equal(c.flatWindow, false)
  assert.equal(c.screenshotFrame, false)
})

check('C7 显式 latest 覆盖旧版本能力', () => {
  const c = capabilitiesFor({ version: '0.23.2', profile: 'latest' })
  assert.equal(c.profile, 'latest')
  assert.equal(c.dragModifier, true)
  assert.equal(c.flatWindow, true)
})

check('C8 contract 文本：mismatch 与 status 两形态', () => {
  const m = parseContractText('contract version 0.7.0 does not match SDK 0.8.0')
  assert.deepEqual(m, { daemonContract: '0.7.0', sdkContract: '0.8.0' })
  const s = parseContractText('daemon running\ncontract: 0.8.0\nSDK: 0.8.0')
  assert.equal(s.daemonContract, '0.8.0')
  assert.equal(s.sdkContract, '0.8.0')
  assert.equal(parseContractText('nothing'), null)
})

check('C9 响应学习：0.23.2 形态 → frameSpace=screen，无需 tree_format 重试', () => {
  const c = baseCapabilities()
  const legacy = {
    elements: [{ element_index: 0, frame: { x: 10, y: 20, w: 30, h: 40 } }],
    tree_markdown: '[0] Button',
  }
  const r = learnFromResponse(c, 'get_window_state', legacy)
  assert.equal(c.frameSpace, 'screen')
  assert.equal(r.retryTreeFormat, false)
})

check('C10 空 elements + markdown → 建议补 tree_format 重试', () => {
  const c = baseCapabilities()
  const r = learnFromResponse(c, 'get_window_state', { elements: [], tree_markdown: '# tree' })
  assert.equal(r.retryTreeFormat, true)
})

check('C11 响应学习：window_bounds / screenshot_frame 标志', () => {
  const c = baseCapabilities()
  learnFromResponse(c, 'get_window_state', {
    window_bounds: { x: 100, y: 100, width: 800, height: 600 },
    elements: [{ frame: { x: 120, y: 130, w: 10, h: 10 }, screenshot_frame: { x: 20, y: 30, w: 10, h: 10 } }],
  })
  assert.equal(c.flatWindow, true)
  assert.equal(c.screenshotFrame, true)
  assert.equal(c.frameSpace, 'screen')
})

check('C12 错误学习：tree_format 无效 → 关闭并记录', () => {
  const c = baseCapabilities()
  const changed = learnFromError(c, 'get_window_state', new Error('invalid_arguments: unknown field tree_format'))
  assert.equal(changed, true)
  assert.equal(c.treeFormat, false)
  assert.ok(c.learned.length > 0)
})

check('C13 错误学习：drag modifier 不支持 → 关闭原生 drag', () => {
  const c = capabilitiesFor({ version: '0.39.0' })
  const changed = learnFromError(c, 'drag', new Error('modifier is not supported for background drag'))
  assert.equal(changed, true)
  assert.equal(c.dragModifier, false)
})

check('C14 错误学习：无关错误不改变能力', () => {
  const c = baseCapabilities()
  const changed = learnFromError(c, 'click', new Error('timeout after 30000ms'))
  assert.equal(changed, false)
  assert.equal(c.treeFormat, true)
})

check('C14b 错误学习：click hold_ms 未知字段 → clickHold=false', () => {
  const c = baseCapabilities()
  assert.equal(c.clickHold, null)
  const changed = learnFromError(c, 'click', new Error('unknown field hold_ms'))
  assert.equal(changed, true)
  assert.equal(c.clickHold, false)
})

check('C14c 已知驱动版本 clickHold=false（0.52.13 schema 不接受 hold_ms）', () => {
  assert.equal(capabilitiesFor({ version: '0.52.13' }).clickHold, false)
  assert.equal(capabilitiesFor({ version: '0.53.0' }).clickHold, false)
  assert.equal(capabilitiesFor({ profile: 'latest' }).clickHold, false)
})

const fakeTransport = (versionText, statusText = '') => ({
  bin: 'fake-cua',
  async runOnce(argv) {
    if (argv[0] === '--version') return { code: 0, stdout: versionText, stderr: '' }
    if (argv[0] === 'status') return { code: 0, stdout: statusText, stderr: '' }
    return { code: 1, stdout: '', stderr: 'unknown' }
  },
})

const main = async () => {
  const c = await detectCapabilities({
    transport: fakeTransport('cua-driver 0.53.0\n', 'contract: 0.8.0\nSDK: 0.8.0'),
  })
  check('C15b detectCapabilities：--version/status 探测', () => {
    assert.equal(c.version, '0.53.0')
    assert.equal(c.profile, 'latest')
    assert.equal(c.contract.daemonContract, '0.8.0')
  })

  const u = await detectCapabilities({
    transport: { bin: 'fake', rawCall: async () => ({}) },
    env: {},
  })
  check('C16b runOnce 缺失时退 unknown 而不抛错', () => {
    assert.equal(u.version, null)
    assert.equal(u.profile, 'unknown')
    assert.equal(u.dragModifier, false)
  })

  const e = await detectCapabilities({
    transport: fakeTransport('cua-driver 0.23.2\n'),
    env: { CUA_DRIVER_VERSION: '0.39.0' },
  })
  check('C17 env 版本覆盖优先', () => {
    assert.equal(e.version, '0.39.0')
    assert.equal(e.dragModifier, true)
  })

  const mismatch = await detectCapabilities({
    transport: fakeTransport('cua-driver 0.53.0\n', 'contract version 0.7.0 does not match SDK 0.8.0'),
  })
  check('C18 contract mismatch 进入 warnings', () => {
    assert.ok(mismatch.warnings.some((w) => /contract 不一致/.test(w)))
  })

  check('C19 capabilitySummary 带 contract', () => {
    const s = capabilitySummary({
      version: '0.53.0', profile: 'latest', treeFormat: true, dragModifier: true,
      contract: { daemonContract: '0.8.0' },
    })
    assert.match(s, /contract=0\.8\.0/)
  })

  await checkAsync('C20 --version 超时一次后重试成功（5s→15s）', async () => {
    const calls = []
    const transport = {
      bin: 'fake-timeout-then-ok',
      async runOnce(argv, opts = {}) {
        calls.push({ name: argv[0], timeoutMs: opts.timeoutMs })
        if (argv[0] === '--version') {
          if (calls.filter((c) => c.name === '--version').length === 1) {
            const err = new Error('timeout after 5000ms')
            err.kind = 'timeout'
            throw err
          }
          return { code: 0, stdout: 'cua-driver 0.52.13\n', stderr: '' }
        }
        return { code: 0, stdout: '', stderr: '' }
      },
    }
    const c = await detectCapabilities({ transport, env: {} })
    assert.equal(c.version, '0.52.13')
    assert.equal(c.profile, 'modern')
    assert.equal(c.pointerCapture, true)
    const versionCalls = calls.filter((c) => c.name === '--version')
    assert.equal(versionCalls.length, 2)
    assert.deepEqual(versionCalls.map((c) => c.timeoutMs), [5000, 15000])
  })

  await checkAsync('C21 连续两次 --version 超时 → unknown，跳过 status', async () => {
    const calls = []
    const transport = {
      bin: 'fake-timeout-twice',
      async runOnce(argv) {
        calls.push(argv[0])
        if (argv[0] === '--version') {
          const err = new Error('timeout')
          err.kind = 'timeout'
          throw err
        }
        return { code: 0, stdout: '', stderr: '' }
      },
    }
    const c = await detectCapabilities({ transport, env: {} })
    assert.equal(c.version, null)
    assert.equal(c.profile, 'unknown')
    assert.equal(calls.filter((n) => n === '--version').length, 2)
    assert.equal(calls.filter((n) => n === 'status').length, 0)
    assert.ok(c.warnings.some((w) => /第1次超时 5000ms/.test(w)))
    assert.ok(c.warnings.some((w) => /第2次超时 15000ms/.test(w)))
  })

  await checkAsync('C22 spawn 失败不重试', async () => {
    const calls = []
    const transport = {
      bin: 'fake-spawn-error',
      async runOnce(argv) {
        calls.push(argv[0])
        if (argv[0] === '--version') {
          const err = new Error('spawn ENOENT')
          err.kind = 'spawn'
          throw err
        }
        return { code: 0, stdout: '', stderr: '' }
      },
    }
    const c = await detectCapabilities({ transport, env: {} })
    assert.equal(c.version, null)
    assert.equal(calls.filter((n) => n === '--version').length, 1)
  })

  await checkAsync('C23 首次 --version 成功只探测一次', async () => {
    const calls = []
    const transport = {
      bin: 'fake-ok',
      async runOnce(argv) {
        calls.push(argv[0])
        if (argv[0] === '--version') return { code: 0, stdout: 'cua-driver 0.53.0\n', stderr: '' }
        return { code: 0, stdout: '', stderr: '' }
      },
    }
    const c = await detectCapabilities({ transport, env: {} })
    assert.equal(c.version, '0.53.0')
    assert.equal(calls.filter((n) => n === '--version').length, 1)
  })

  await checkAsync('C24 迟到的旧探测不覆盖新缓存（generation guard）', async () => {
    configureDriver({ profile: 'auto' })
    let resolveSlow
    const slowVersion = new Promise((resolve) => { resolveSlow = resolve })
    const slow = {
      bin: 'slow',
      async runOnce(argv) {
        if (argv[0] === '--version') return slowVersion
        return { code: 0, stdout: '', stderr: '' }
      },
    }
    const fast = {
      bin: 'fast',
      async runOnce(argv) {
        if (argv[0] === '--version') return { code: 0, stdout: 'cua-driver 0.53.0\n', stderr: '' }
        return { code: 0, stdout: '', stderr: '' }
      },
    }
    const pSlow = ensureDriverInfo({ transport: slow })
    configureDriver({ profile: 'auto' })
    const pFast = ensureDriverInfo({ transport: fast })
    const fastInfo = await pFast
    resolveSlow({ code: 0, stdout: 'cua-driver 0.23.2\n', stderr: '' })
    const slowInfo = await pSlow
    assert.equal(fastInfo.version, '0.53.0')
    assert.equal(slowInfo.version, '0.23.2')
    assert.equal(getDriverInfoSync().version, '0.53.0')
    resetDriverInfo()
  })

  console.log(`\n结果：${failures ? `❌ ${failures} 项失败` : '✅ 全部通过'}`)
  process.exit(failures ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
