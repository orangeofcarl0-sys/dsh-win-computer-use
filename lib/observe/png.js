/**
 * observe/png.js —— 纯 Node PNG 区域裁剪（8-bit 非隔行灰度/RGB/灰度+α/RGBA）。
 *
 * 用途：cua-driver 0.87+ 移除 zoom 工具，screen_zoom 本地裁剪整窗 PNG 恢复区域直读。
 * 不新增依赖、不 spawn helper、不写临时文件；失败由调用方回退整窗截图。
 */
import { createInflate, deflateSync } from 'node:zlib'

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const CHANNELS = new Map([[0, 1], [2, 3], [4, 2], [6, 4]])

let crcTable = null
function crc32(buf) {
  if (!crcTable) {
    crcTable = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
      crcTable[n] = c >>> 0
    }
  }
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function paeth(a, b, c) {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  if (pa <= pb && pa <= pc) return a
  if (pb <= pc) return b
  return c
}

function chunk(type, data) {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(data.length, 0)
  head.write(type, 4, 'ascii')
  const tail = Buffer.alloc(4)
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0)
  return Buffer.concat([head, data, tail])
}

/** 读取 PNG 头（不校验 CRC）：返回 { width, height, bitDepth, colorType, interlace } 或 null。 */
export function readPngHeader(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 33) return null
  if (!buf.subarray(0, 8).equals(SIGNATURE)) return null
  if (buf.toString('latin1', 12, 16) !== 'IHDR') return null
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf[24],
    colorType: buf[25],
    compression: buf[26],
    filter: buf[27],
    interlace: buf[28],
  }
}

/**
 * 裁剪 PNG（异步流式解压：仅保留上一行重建缓冲 + 裁剪区输出，不落整图 raw/rows）。
 * rect = { x, y, w, h }（源图像素坐标，自动钳制到图内）。
 * @returns {Promise<{ png:Buffer, width:number, height:number, sourceWidth:number, sourceHeight:number, rect:{x:number,y:number,w:number,h:number} }>}
 */
export async function cropPng(buf, rect, opts = {}) {
  if (!Buffer.isBuffer(buf)) throw new Error('cropPng: 输入不是 Buffer')
  const header = readPngHeader(buf)
  if (!header) throw new Error('cropPng: 不是有效 PNG')
  const { width, height, bitDepth, colorType, interlace } = header
  if (bitDepth !== 8) throw new Error(`cropPng: 仅支持 8-bit PNG（收到 ${bitDepth}-bit）`)
  if (interlace !== 0) throw new Error('cropPng: 不支持隔行 PNG')
  const channels = CHANNELS.get(colorType)
  if (!channels) throw new Error(`cropPng: 不支持的颜色类型 ${colorType}`)
  if (!(width > 0) || !(height > 0)) throw new Error('cropPng: 图像尺寸无效')

  const idat = []
  let off = 8
  while (off + 12 <= buf.length) {
    const len = buf.readUInt32BE(off)
    const type = buf.toString('latin1', off + 4, off + 8)
    if (off + 12 + len > buf.length) throw new Error('cropPng: 数据块截断')
    if (type === 'IDAT') idat.push(buf.subarray(off + 8, off + 8 + len))
    if (type === 'IEND') break
    off += 12 + len
  }
  if (idat.length === 0) throw new Error('cropPng: 缺少 IDAT')

  const rx = Math.max(0, Math.min(width - 1, Math.floor(Number(rect?.x) || 0)))
  const ry = Math.max(0, Math.min(height - 1, Math.floor(Number(rect?.y) || 0)))
  const rw = Math.max(1, Math.min(width - rx, Math.floor(Number(rect?.w) || (width - rx))))
  const rh = Math.max(1, Math.min(height - ry, Math.floor(Number(rect?.h) || (height - ry))))
  const bpp = channels
  const stride = width * bpp
  const outStride = rw * bpp
  const filtered = Buffer.alloc((outStride + 1) * rh)

  // 流式逐行反滤波：line/prev 双缓冲轮换，仅复制裁剪区行到 filtered。
  let prev = Buffer.alloc(stride)
  let line = Buffer.alloc(stride)
  let rowFill = 0
  let rowFilter = -1
  let y = 0
  const consume = (chunk) => {
    let pos = 0
    while (pos < chunk.length && y < height) {
      if (rowFilter < 0) {
        rowFilter = chunk[pos++]
        if (rowFilter > 4) throw new Error(`cropPng: 未知行滤波类型 ${rowFilter}`)
        rowFill = 0
        if (pos >= chunk.length) break
      }
      const take = Math.min(stride - rowFill, chunk.length - pos)
      chunk.copy(line, rowFill, pos, pos + take)
      rowFill += take
      pos += take
      if (rowFill < stride) continue
      if (rowFilter === 1) {
        for (let i = bpp; i < stride; i++) line[i] = (line[i] + line[i - bpp]) & 0xff
      } else if (rowFilter === 2) {
        for (let i = 0; i < stride; i++) line[i] = (line[i] + prev[i]) & 0xff
      } else if (rowFilter === 3) {
        for (let i = 0; i < stride; i++) {
          const a = i >= bpp ? line[i - bpp] : 0
          line[i] = (line[i] + ((a + prev[i]) >> 1)) & 0xff
        }
      } else if (rowFilter === 4) {
        for (let i = 0; i < stride; i++) {
          const a = i >= bpp ? line[i - bpp] : 0
          const b = prev[i]
          const c = i >= bpp ? prev[i - bpp] : 0
          line[i] = (line[i] + paeth(a, b, c)) & 0xff
        }
      }
      if (y >= ry && y < ry + rh) {
        const base = (y - ry) * (outStride + 1)
        // filtered[base] = 0（Buffer.alloc 已置零）
        line.copy(filtered, base + 1, rx * bpp, (rx + rw) * bpp)
      }
      const tmp = prev
      prev = line
      line = tmp
      rowFilter = -1
      rowFill = 0
      y++
    }
  }

  const inf = createInflate({ chunkSize: 256 * 1024 })
  await new Promise((resolve, reject) => {
    let settled = false
    const fail = (err) => {
      if (settled) return
      settled = true
      try { inf.destroy() } catch { /* ignore */ }
      reject(err instanceof Error ? err : new Error(String(err)))
    }
    inf.on('data', (chunk) => {
      if (settled) return
      try { consume(chunk) } catch (err) { fail(err) }
    })
    inf.on('error', fail)
    inf.on('end', () => {
      if (settled) return
      if (y < height) { fail(new Error('cropPng: 图像数据不完整')); return }
      settled = true
      resolve()
    })
    const waitDrain = () => new Promise((resolve) => {
      const done = () => {
        inf.off('drain', done)
        inf.off('close', done)
        inf.off('error', done)
        resolve()
      }
      // drain/close/error 任一发生都继续/退出，避免 destroy() 无 error 事件时永久悬挂。
      inf.once('drain', done)
      inf.once('close', done)
      inf.once('error', done)
    })
    const pump = async () => {
      for (const part of idat) {
        if (settled) return
        if (!inf.write(part)) await waitDrain()
      }
      if (!settled) inf.end()
    }
    pump().catch(fail)
  })

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(rw, 0)
  ihdr.writeUInt32BE(rh, 4)
  ihdr[8] = 8
  ihdr[9] = colorType
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  const level = Number.isFinite(Number(opts?.level)) ? Number(opts.level) : 6
  const png = Buffer.concat([
    SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(filtered, { level })),
    chunk('IEND', Buffer.alloc(0)),
  ])
  return {
    png,
    width: rw,
    height: rh,
    sourceWidth: width,
    sourceHeight: height,
    rect: { x: rx, y: ry, w: rw, h: rh },
  }
}
