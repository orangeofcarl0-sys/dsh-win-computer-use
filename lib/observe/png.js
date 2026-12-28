/**
 * observe/png.js —— 纯 Node PNG 区域裁剪（8-bit 非隔行灰度/RGB/灰度+α/RGBA）。
 *
 * 用途：cua-driver 0.87+ 移除 zoom 工具，screen_zoom 本地裁剪整窗 PNG 恢复区域直读。
 * 不新增依赖、不 spawn helper、不写临时文件；失败由调用方回退整窗截图。
 */
import { inflateSync, deflateSync } from 'node:zlib'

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
 * 裁剪 PNG。rect = { x, y, w, h }（源图像素坐标，自动钳制到图内）。
 * @returns {{ png:Buffer, width:number, height:number, sourceWidth:number, sourceHeight:number, rect:{x:number,y:number,w:number,h:number} }}
 */
export function cropPng(buf, rect, opts = {}) {
  if (!Buffer.isBuffer(buf)) throw new Error('cropPng: 输入不是 Buffer')
  const header = readPngHeader(buf)
  if (!header) throw new Error('cropPng: 不是有效 PNG')
  const { width, height, bitDepth, colorType, interlace } = header
  if (bitDepth !== 8) throw new Error(`cropPng: 仅支持 8-bit PNG（收到 ${bitDepth}-bit）`)
  if (interlace !== 0) throw new Error('cropPng: 不支持隔行 PNG')
  const channels = CHANNELS.get(colorType)
  if (!channels) throw new Error(`cropPng: 不支持的颜色类型 ${colorType}`)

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

  const bpp = channels
  const stride = width * bpp
  const raw = inflateSync(Buffer.concat(idat))
  if (raw.length < (stride + 1) * height) throw new Error('cropPng: 图像数据不完整')

  // 逐行反滤波（PNG 规范允许每行不同 filter）。
  const rows = new Array(height)
  let prev = Buffer.alloc(stride)
  let p = 0
  for (let y = 0; y < height; y++) {
    const ft = raw[p++]
    const line = Buffer.from(raw.subarray(p, p + stride))
    p += stride
    if (ft === 1) {
      for (let i = bpp; i < stride; i++) line[i] = (line[i] + line[i - bpp]) & 0xff
    } else if (ft === 2) {
      for (let i = 0; i < stride; i++) line[i] = (line[i] + prev[i]) & 0xff
    } else if (ft === 3) {
      for (let i = 0; i < stride; i++) {
        const a = i >= bpp ? line[i - bpp] : 0
        line[i] = (line[i] + ((a + prev[i]) >> 1)) & 0xff
      }
    } else if (ft === 4) {
      for (let i = 0; i < stride; i++) {
        const a = i >= bpp ? line[i - bpp] : 0
        const b = prev[i]
        const c = i >= bpp ? prev[i - bpp] : 0
        line[i] = (line[i] + paeth(a, b, c)) & 0xff
      }
    } else if (ft !== 0) {
      throw new Error(`cropPng: 未知行滤波类型 ${ft}`)
    }
    rows[y] = line
    prev = line
  }

  const rx = Math.max(0, Math.min(width - 1, Math.floor(Number(rect?.x) || 0)))
  const ry = Math.max(0, Math.min(height - 1, Math.floor(Number(rect?.y) || 0)))
  const rw = Math.max(1, Math.min(width - rx, Math.floor(Number(rect?.w) || (width - rx))))
  const rh = Math.max(1, Math.min(height - ry, Math.floor(Number(rect?.h) || (height - ry))))
  const outStride = rw * bpp
  const filtered = Buffer.alloc((outStride + 1) * rh)
  for (let y = 0; y < rh; y++) {
    const base = y * (outStride + 1)
    filtered[base] = 0
    rows[ry + y].copy(filtered, base + 1, rx * bpp, (rx + rw) * bpp)
  }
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
