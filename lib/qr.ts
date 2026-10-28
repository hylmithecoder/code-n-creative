// ISO/IEC 18004 QR Code generator (Byte mode, Error Correction Level L/M, Versions 1–10).
// Self-contained, zero external dependencies, renders crisp SVG & PNG.

// Total codewords per version (1..10)
const TOTAL_CODEWORDS = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346]

// Error Correction Level L: [ecCodewordsPerBlock, numBlocksGroup1, dataCodewordsGroup1, numBlocksGroup2, dataCodewordsGroup2]
const EC_LEVEL_L: readonly [number, number, number, number, number][] = [
  [0, 0, 0, 0, 0],
  [7, 1, 19, 0, 0],   // v1: 17 bytes max
  [10, 1, 34, 0, 0],  // v2: 32 bytes max
  [15, 1, 55, 0, 0],  // v3: 53 bytes max
  [20, 1, 80, 0, 0],  // v4: 78 bytes max
  [26, 1, 108, 0, 0], // v5: 106 bytes max
  [18, 2, 68, 0, 0],  // v6: 134 bytes max
  [20, 2, 78, 0, 0],  // v7: 154 bytes max
  [24, 2, 97, 0, 0],  // v8: 192 bytes max
  [30, 2, 116, 0, 0], // v9: 230 bytes max
  [18, 2, 68, 2, 69], // v10: 271 bytes max
]

// Alignment pattern center coordinates per version (1..10)
const ALIGNMENT_COORDS: readonly number[][] = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
]

// GF(256) log/exp tables with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
;(() => {
  let x = 1
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x
    GF_LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255]
})()

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a] + GF_LOG[b]]
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1])
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1)
    const root = GF_EXP[i]
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]
      next[j + 1] ^= gfMul(poly[j], root)
    }
    poly = next
  }
  return poly
}

function rsEncode(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGeneratorPoly(ecLen)
  const rem = new Uint8Array(ecLen)
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0]
    rem.copyWithin(0, 1)
    rem[ecLen - 1] = 0
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor)
      }
    }
  }
  return rem
}

function pickVersion(byteLength: number): number {
  for (let v = 1; v <= 10; v++) {
    const [, b1, d1, b2, d2] = EC_LEVEL_L[v]
    const totalData = b1 * d1 + b2 * d2
    const headerBytes = v <= 9 ? 2 : 3 // 4-bit mode + (8 or 16)-bit length + 4-bit terminator
    if (byteLength + headerBytes <= totalData) return v
  }
  throw new Error('Data terlalu panjang untuk QR Code (maks 271 byte).')
}

function buildCodewords(bytes: Uint8Array, version: number): Uint8Array {
  const [ecLen, b1, d1, b2, d2] = EC_LEVEL_L[version]
  const totalData = b1 * d1 + b2 * d2
  const bits: number[] = []
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1)
  }

  // Byte mode indicator: 0100
  pushBits(0b0100, 4)
  pushBits(bytes.length, version <= 9 ? 8 : 16)
  for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8)

  // Terminator (up to 4 zero bits)
  const maxBits = totalData * 8
  const term = Math.min(4, maxBits - bits.length)
  pushBits(0, term)
  while (bits.length % 8 !== 0) bits.push(0)

  const dataBytes = new Uint8Array(totalData)
  for (let i = 0; i < bits.length / 8; i++) {
    let b = 0
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j]
    dataBytes[i] = b
  }
  let padToggle = true
  for (let i = bits.length / 8; i < totalData; i++) {
    dataBytes[i] = padToggle ? 0xec : 0x11
    padToggle = !padToggle
  }

  // Split into blocks and compute RS error correction
  const dataBlocks: Uint8Array[] = []
  const ecBlocks: Uint8Array[] = []
  let offset = 0
  for (let i = 0; i < b1; i++) {
    const block = dataBytes.subarray(offset, offset + d1)
    dataBlocks.push(block)
    ecBlocks.push(rsEncode(block, ecLen))
    offset += d1
  }
  for (let i = 0; i < b2; i++) {
    const block = dataBytes.subarray(offset, offset + d2)
    dataBlocks.push(block)
    ecBlocks.push(rsEncode(block, ecLen))
    offset += d2
  }

  // Interleave data and EC codewords
  const out = new Uint8Array(TOTAL_CODEWORDS[version])
  let pos = 0
  const maxDataLen = Math.max(d1, d2)
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out[pos++] = blk[i]
    }
  }
  for (let i = 0; i < ecLen; i++) {
    for (const blk of ecBlocks) {
      out[pos++] = blk[i]
    }
  }
  return out
}

function formatBits(ecIndicator: number, mask: number): number {
  const data = (ecIndicator << 3) | mask
  let rem = data << 10
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10)
  }
  return ((data << 10) | rem) ^ 0x5412
}

function versionBits(version: number): number {
  let rem = version << 12
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) rem ^= 0x1f25 << (i - 12)
  }
  return (version << 12) | rem
}

/**
 * Encodes a string into a boolean 2D QR matrix (`true` = dark module).
 */
export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text)
  const version = pickVersion(bytes.length)
  const size = version * 4 + 17
  const modules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false))
  const isFunction: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false))

  const setFunction = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      modules[r][c] = dark
      isFunction[r][c] = true
    }
  }

  // Finder patterns + separators
  const drawFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6
        const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4
        setFunction(r0 + dr, c0 + dc, inOuter && (onBorder || inInner))
      }
    }
  }
  drawFinder(0, 0)
  drawFinder(0, size - 7)
  drawFinder(size - 7, 0)

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunction(6, i, i % 2 === 0)
    setFunction(i, 6, i % 2 === 0)
  }

  // Alignment patterns
  const align = ALIGNMENT_COORDS[version]
  for (let i = 0; i < align.length; i++) {
    for (let j = 0; j < align.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === align.length - 1) || (i === align.length - 1 && j === 0)) continue
      const cr = align[i]
      const cc = align[j]
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          setFunction(cr + dr, cc + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1)
        }
      }
    }
  }

  // Reserve format info areas & dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunction(8, i, false)
      setFunction(i, 8, false)
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunction(8, size - 1 - i, false)
    setFunction(size - 1 - i, 8, false)
  }
  setFunction(size - 8, 8, true)

  // Version info (v >= 7)
  if (version >= 7) {
    const vBits = versionBits(version)
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >>> i) & 1) === 1
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      setFunction(a, b, bit)
      setFunction(b, a, bit)
    }
  }

  // Place data bits in zigzag upward/downward pairs
  const codewords = buildCodewords(bytes, version)
  let bitIdx = 0
  const totalBits = codewords.length * 8
  let upward = true
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert
      for (let j = 0; j < 2; j++) {
        const c = right - j
        if (!isFunction[r][c]) {
          const dark = bitIdx < totalBits ? ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1 : false
          modules[r][c] = dark
          bitIdx++
        }
      }
    }
    upward = !upward
  }

  // Apply mask 0 ((r + c) % 2 === 0) and write format info (EC Level L indicator = 01)
  const mask = 0
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!isFunction[r][c] && (r + c) % 2 === 0) {
        modules[r][c] = !modules[r][c]
      }
    }
  }

  const fBits = formatBits(0b01, mask)
  for (let i = 0; i <= 5; i++) modules[8][i] = ((fBits >>> i) & 1) === 1
  modules[8][7] = ((fBits >>> 6) & 1) === 1
  modules[8][8] = ((fBits >>> 7) & 1) === 1
  modules[7][8] = ((fBits >>> 8) & 1) === 1
  for (let i = 9; i < 15; i++) modules[14 - i][8] = ((fBits >>> i) & 1) === 1

  for (let i = 0; i < 8; i++) modules[8][size - 1 - i] = ((fBits >>> i) & 1) === 1
  for (let i = 8; i < 15; i++) modules[size - 15 + i][8] = ((fBits >>> i) & 1) === 1
  modules[size - 8][8] = true

  return modules
}

/**
 * Generates an SVG path string (`Mx y h1 v1 h-1 z`) for a QR code with the given quiet zone.
 */
export function buildQrSvg(text: string, quietZone = 2): { viewBoxSize: number; path: string } {
  const matrix = encodeQrMatrix(text)
  const n = matrix.length
  const viewBoxSize = n + quietZone * 2
  const parts: string[] = []
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        parts.push(`M${c + quietZone} ${r + quietZone}h1v1h-1z`)
      }
    }
  }
  return { viewBoxSize, path: parts.join('') }
}

/**
 * Renders the QR code to a PNG data URL in the browser and triggers a file download.
 */
export function downloadQrPng(text: string, filename = 'qr-absensi.png', pixelSize = 720) {
  const matrix = encodeQrMatrix(text)
  const quiet = 3
  const total = matrix.length + quiet * 2
  const canvas = document.createElement('canvas')
  canvas.width = pixelSize
  canvas.height = pixelSize
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, pixelSize, pixelSize)
  const scale = pixelSize / total
  ctx.fillStyle = '#111111'
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix.length; c++) {
      if (matrix[r][c]) {
        const x = Math.floor((c + quiet) * scale)
        const y = Math.floor((r + quiet) * scale)
        const w = Math.ceil((c + quiet + 1) * scale) - x
        const h = Math.ceil((r + quiet + 1) * scale) - y
        ctx.fillRect(x, y, w, h)
      }
    }
  }
  const link = document.createElement('a')
  link.download = filename
  link.href = canvas.toDataURL('image/png')
  link.click()
}
