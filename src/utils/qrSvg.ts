/**
 * Sıfır bağımlılıklı gerçek ISO/IEC 18004 QR Kod (Version 3-L, 29×29, Byte modu) üreticisi.
 * Telefon kamerasıyla doğrudan taranabilir (53 byte'a kadar URL/metin destekler).
 */

const VERSION = 3
const SIZE = 29 // 17 + 4 * 3
const DATA_CODEWORDS = 55
const EC_CODEWORDS = 15

// GF(256) log / exp tabloları (polinom 0x11d)
const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
{
  let x = 1
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x
    GF_LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255]
}

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]
}

function rsGenerator(degree: number): Uint8Array {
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

function rsRemainder(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGenerator(ecLen)
  const res = new Uint8Array(ecLen)
  for (const b of data) {
    const factor = b ^ res[0]
    res.copyWithin(0, 1)
    res[ecLen - 1] = 0
    for (let j = 0; j < ecLen; j++) {
      res[j] ^= gfMul(gen[j + 1], factor)
    }
  }
  return res
}

function encodeCodewords(text: string): Uint8Array {
  const raw = new TextEncoder().encode(text.slice(0, 52))
  const bits: number[] = []
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1)
  }

  pushBits(0b0100, 4) // Byte mode
  pushBits(raw.length, 8)
  for (const b of raw) pushBits(b, 8)

  const maxBits = DATA_CODEWORDS * 8
  pushBits(0, Math.min(4, maxBits - bits.length))
  while (bits.length % 8 !== 0) bits.push(0)

  const data = new Uint8Array(DATA_CODEWORDS)
  let byteIdx = 0
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j]
    data[byteIdx++] = v
  }
  const pad = [0xec, 0x11]
  let p = 0
  while (byteIdx < DATA_CODEWORDS) {
    data[byteIdx++] = pad[p++ % 2]
  }

  const ec = rsRemainder(data, EC_CODEWORDS)
  const full = new Uint8Array(DATA_CODEWORDS + EC_CODEWORDS)
  full.set(data, 0)
  full.set(ec, DATA_CODEWORDS)
  return full
}

/** Verilen metin için 29×29 boolean QR matrisi üretir. */
export function buildQrMatrix(text: string): boolean[][] {
  const modules: boolean[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(false))
  const isFunc: boolean[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(false))

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < SIZE && c >= 0 && c < SIZE) {
      modules[r][c] = dark
      isFunc[r][c] = true
    }
  }

  // 3 Finder pattern (7×7 + 1 separator)
  const drawFinder = (tr: number, tc: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6
        const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3))
        setFunc(tr + dr, tc + dc, inOuter && dist !== 2)
      }
    }
  }
  drawFinder(0, 0)
  drawFinder(0, SIZE - 7)
  drawFinder(SIZE - 7, 0)

  // Version 3 alignment pattern @ (22, 22)
  const ac = 22
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      setFunc(ac + dr, ac + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1)
    }
  }

  // Timing patterns
  for (let i = 8; i < SIZE - 8; i++) {
    setFunc(6, i, i % 2 === 0)
    setFunc(i, 6, i % 2 === 0)
  }

  // Dark module + format bilgi alanı rezervasyonu
  setFunc(4 * VERSION + 9, 8, true)
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      isFunc[8][i] = true
      isFunc[i][8] = true
    }
  }
  for (let i = SIZE - 8; i < SIZE; i++) {
    isFunc[8][i] = true
    isFunc[i][8] = true
  }

  // Veri bitlerini zigzag yerleştir + Mask 0 ((r + c) % 2 === 0) uygula
  const codewords = encodeCodewords(text)
  let bitIdx = 0
  let upward = true

  for (let right = SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let step = 0; step < SIZE; step++) {
      const r = upward ? SIZE - 1 - step : step
      for (let offset = 0; offset < 2; offset++) {
        const c = right - offset
        if (isFunc[r][c]) continue
        let bit = false
        if (bitIdx < codewords.length * 8) {
          bit = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1
          bitIdx++
        }
        modules[r][c] = (r + c) % 2 === 0 ? !bit : bit
      }
    }
    upward = !upward
  }

  // Format bits: EC level L (01) + Mask 0 (000) -> 0b111011111000100 (0x77C4)
  const format = 0x77c4
  for (let i = 0; i < 15; i++) {
    const dark = ((format >>> i) & 1) === 1
    // Sol-üst dikey & alt-sol dikey
    if (i < 6) modules[i][8] = dark
    else if (i < 8) modules[i + 1][8] = dark
    else modules[SIZE - 15 + i][8] = dark

    // Sağ-üst yatay & sol-üst yatay
    if (i < 8) modules[8][SIZE - 1 - i] = dark
    else if (i < 9) modules[8][15 - i] = dark
    else modules[8][14 - i] = dark
  }

  return modules
}
