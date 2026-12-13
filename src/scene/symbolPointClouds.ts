/**
 * Igloo Inc. tarzı 3D hacimsel nokta bulutu sembol üreteci (0 ek draw call):
 * 20.000 korteks nöron parçacığını keskin, döndürülebilir 3D `?` (Biz Kimiz / SSS),
 * `𝕏` ve `Instagram` heykellerine dönüştürmek için deterministik 3D koordinatlar üretir.
 */

export type FinaleSymbol = 'brain' | 'question' | 'x' | 'instagram'

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** İki nokta arasında hacimsel 3D silindirik/kabuk yoğunluklu şerit örnekler */
function sampleSegment3D(
  rand: () => number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  halfWidth: number,
  halfDepth: number,
  out: Float32Array,
  idx3: number,
) {
  const t = rand()
  const cx = ax + (bx - ax) * t
  const cy = ay + (by - ay) * t
  const dx = bx - ax
  const dy = by - ay
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len

  // Kabuk ağırlıklı 3D eliptik kesit: dış kenarlar kristal gibi keskin okunur
  const ang = rand() * Math.PI * 2
  const rBias = Math.pow(rand(), 0.28)
  const wOff = Math.cos(ang) * halfWidth * rBias
  const zOff = Math.sin(ang) * halfDepth * rBias

  out[idx3] = cx + nx * wOff
  out[idx3 + 1] = cy + ny * wOff
  out[idx3 + 2] = zOff
}

/** 3D küre yüzey ağırlıklı nokta örneklemesi */
function sampleSphere3D(
  rand: () => number,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  out: Float32Array,
  idx3: number,
) {
  const u = rand() * Math.PI * 2
  const v = Math.acos(2 * rand() - 1)
  const r = radius * Math.pow(rand(), 0.25)
  out[idx3] = cx + Math.sin(v) * Math.cos(u) * r
  out[idx3 + 1] = cy + Math.cos(v) * r
  out[idx3 + 2] = cz + Math.sin(v) * Math.sin(u) * r
}

/** Çevresel ince nöron tozu (Igloo tarzı atmosferik derinlik) */
function sampleAmbientDust(rand: () => number, out: Float32Array, idx3: number) {
  const u = rand() * Math.PI * 2
  const v = Math.acos(2 * rand() - 1)
  const r = 1.28 + rand() * 0.65
  out[idx3] = Math.sin(v) * Math.cos(u) * r
  out[idx3 + 1] = Math.cos(v) * r * 0.92
  out[idx3 + 2] = Math.sin(v) * Math.sin(u) * r * 0.65
}

/** 1. 3D Soru İşareti (?) — Biz Kimiz & Sıkça Sorulanlar */
function buildQuestionCloud(count: number): Float32Array {
  const rand = mulberry32(910001)
  const arr = new Float32Array(count * 3)

  // Klasik editoryal '?' eğrisi için zarif poliline omurga (üst kanca + S boyun + dikey gövde)
  const spine: Array<[number, number]> = []
  // Üst kemer: soldan başlayıp tepeye, sağa ve içe kıvrılır
  for (let i = 0; i <= 28; i++) {
    const f = i / 28
    const ang = Math.PI * 0.94 - f * Math.PI * 1.18 // ~170° -> -42°
    const rx = 0.56
    const ry = 0.48
    spine.push([Math.cos(ang) * rx - 0.02, 0.54 + Math.sin(ang) * ry])
  }
  // Sağ kıvrımdan merkeze zarif S-inişi
  const lastArc = spine[spine.length - 1]
  const neckPts: Array<[number, number]> = [
    lastArc,
    [0.24, 0.08],
    [0.04, -0.05],
    [0.0, -0.22],
    [0.0, -0.4],
  ]
  for (let i = 1; i < neckPts.length; i++) {
    const a = neckPts[i - 1]
    const b = neckPts[i]
    for (let s = 1; s <= 6; s++) {
      const u = s / 6
      spine.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u])
    }
  }

  // Kümülatif uzunluk tablosu (eşit yoğunluklu örnekleme için)
  const segLens: number[] = [0]
  let totalLen = 0
  for (let i = 1; i < spine.length; i++) {
    totalLen += Math.hypot(spine[i][0] - spine[i - 1][0], spine[i][1] - spine[i - 1][1])
    segLens.push(totalLen)
  }

  for (let i = 0; i < count; i++) {
    const i3 = i * 3
    const roll = rand()

    if (roll < 0.75) {
      // Kanca ve gövde tüpü
      const targetD = rand() * totalLen
      let seg = 1
      while (seg < segLens.length - 1 && segLens[seg] < targetD) seg++
      const d0 = segLens[seg - 1]
      const d1 = segLens[seg]
      const localT = (targetD - d0) / Math.max(0.0001, d1 - d0)
      const ax = spine[seg - 1][0]
      const ay = spine[seg - 1][1]
      const bx = spine[seg][0]
      const by = spine[seg][1]
      const cx = ax + (bx - ax) * localT
      const cy = ay + (by - ay) * localT
      const dx = bx - ax
      const dy = by - ay
      const l = Math.hypot(dx, dy) || 1
      const nx = -dy / l
      const ny = dx / l

      const normAlong = targetD / totalLen
      // Uçlarda hafifçe zarif incelen tipografik ağırlık
      const tubeR = 0.138 * (0.86 + 0.22 * Math.sin(normAlong * Math.PI))
      const ang = rand() * Math.PI * 2
      const rBias = Math.pow(rand(), 0.26)
      arr[i3] = cx + nx * Math.cos(ang) * tubeR * rBias
      arr[i3 + 1] = cy + ny * Math.cos(ang) * tubeR * rBias
      arr[i3 + 2] = Math.sin(ang) * (tubeR * 1.15) * rBias
    } else if (roll < 0.93) {
      // Alt küresel nokta
      sampleSphere3D(rand, 0.0, -0.84, 0.0, 0.165, arr, i3)
    } else {
      sampleAmbientDust(rand, arr, i3)
    }
  }

  return arr
}

/** 2. 3D X (Twitter) Logosu — İkonik İçi Boş Çift Şerit + Çapraz Kesme */
function buildXLogoCloud(count: number): Float32Array {
  const rand = mulberry32(910002)
  const arr = new Float32Array(count * 3)

  // Modern 𝕏 geometrisi: sol üstten sağ alta paralel çift ray + üst/alt kapak + sağ üstten sol alta net şerit
  const topY = 0.88
  const botY = -0.88
  const halfSpan = 0.78
  const railGap = 0.25

  for (let i = 0; i < count; i++) {
    const i3 = i * 3
    const roll = rand()

    if (roll < 0.25) {
      // Çift şerit sol kenar
      sampleSegment3D(rand, -halfSpan, topY, halfSpan - railGap, botY, 0.052, 0.15, arr, i3)
    } else if (roll < 0.5) {
      // Çift şerit sağ kenar
      sampleSegment3D(rand, -halfSpan + railGap, topY, halfSpan, botY, 0.052, 0.15, arr, i3)
    } else if (roll < 0.56) {
      // Üst yatay kapak
      sampleSegment3D(rand, -halfSpan, topY, -halfSpan + railGap, topY, 0.048, 0.15, arr, i3)
    } else if (roll < 0.62) {
      // Alt yatay kapak
      sampleSegment3D(rand, halfSpan - railGap, botY, halfSpan, botY, 0.048, 0.15, arr, i3)
    } else if (roll < 0.93) {
      // Sağ üst -> sol alt keskin çapraz çizgi
      sampleSegment3D(rand, halfSpan - 0.04, topY, -halfSpan + 0.04, botY, 0.068, 0.13, arr, i3)
    } else {
      sampleAmbientDust(rand, arr, i3)
    }
  }

  return arr
}

/** 3. 3D Instagram Kamera Amblemi — Yuvarlatılmış Kare Çerçeve + Lens Halkası + Flaş Noktası */
function buildInstagramCloud(count: number): Float32Array {
  const rand = mulberry32(910003)
  const arr = new Float32Array(count * 3)

  const half = 0.84
  const cornerR = 0.28
  const innerStraight = half - cornerR // 0.56

  // 4 düz kenar + 4 çeyrek daire köşe
  const corners: Array<[number, number, number]> = [
    [innerStraight, innerStraight, 0], // sağ üst: 0 -> π/2
    [-innerStraight, innerStraight, Math.PI * 0.5], // sol üst
    [-innerStraight, -innerStraight, Math.PI], // sol alt
    [innerStraight, -innerStraight, Math.PI * 1.5], // sağ alt
  ]

  for (let i = 0; i < count; i++) {
    const i3 = i * 3
    const roll = rand()

    if (roll < 0.48) {
      // Yuvarlatılmış dış kamera çerçevesi
      const part = rand()
      const tubeR = 0.072
      const depthR = 0.15
      if (part < 0.62) {
        // 4 düz kenardan biri
        const side = Math.floor(rand() * 4)
        if (side === 0) sampleSegment3D(rand, -innerStraight, half, innerStraight, half, tubeR, depthR, arr, i3)
        else if (side === 1) sampleSegment3D(rand, half, innerStraight, half, -innerStraight, tubeR, depthR, arr, i3)
        else if (side === 2) sampleSegment3D(rand, innerStraight, -half, -innerStraight, -half, tubeR, depthR, arr, i3)
        else sampleSegment3D(rand, -half, -innerStraight, -half, innerStraight, tubeR, depthR, arr, i3)
      } else {
        // 4 köşe yayından biri
        const c = corners[Math.floor(rand() * 4)]
        const a = c[2] + rand() * (Math.PI * 0.5)
        const ringAng = rand() * Math.PI * 2
        const rBias = Math.pow(rand(), 0.28)
        const rad = cornerR + Math.cos(ringAng) * tubeR * rBias
        arr[i3] = c[0] + Math.cos(a) * rad
        arr[i3 + 1] = c[1] + Math.sin(a) * rad
        arr[i3 + 2] = Math.sin(ringAng) * depthR * rBias
      }
    } else if (roll < 0.83) {
      // Merkez dairesel objektif halkası (hafif öne çıkık Leica lens derinliği!)
      const theta = rand() * Math.PI * 2
      const phi = rand() * Math.PI * 2
      const rBias = Math.pow(rand(), 0.26)
      const majorR = 0.37
      const minorR = 0.082 * rBias
      const r = majorR + Math.cos(phi) * minorR
      arr[i3] = Math.cos(theta) * r
      arr[i3 + 1] = Math.sin(theta) * r
      arr[i3 + 2] = 0.05 + Math.sin(phi) * (0.145 * rBias)
    } else if (roll < 0.93) {
      // Sağ üst vizör/flaş noktası
      sampleSphere3D(rand, 0.46, 0.46, 0.06, 0.095, arr, i3)
    } else {
      sampleAmbientDust(rand, arr, i3)
    }
  }

  return arr
}

export interface SymbolCloudSet {
  question: Float32Array
  x: Float32Array
  instagram: Float32Array
}

export function buildFinaleSymbolClouds(count: number): SymbolCloudSet {
  return {
    question: buildQuestionCloud(count),
    x: buildXLogoCloud(count),
    instagram: buildInstagramCloud(count),
  }
}
