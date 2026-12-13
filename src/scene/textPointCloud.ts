import * as THREE from 'three'

export interface CorridorWordSpec {
  text: string
  /** 0..1 spline üzerindeki konum */
  splineU: number
  /** Yatay ofset (- sol duvar, + sağ duvar, 0 tam merkez) */
  lateralOffset: number
  /** Dikey ofset */
  verticalOffset: number
  /** 3D dünya genişliği */
  worldWidth: number
  /** Renk tonu etiketi (0: botanik adaçayı, 1: sıcak amber, 2: platin beyaz) */
  tone: number
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Geniş harf aralıklı (architectural tracking) keskin Türkçe tipografiyi
 * offscreen 2D Canvas'tan örnekleryip kamera yaklaşma açısına tam dönük,
 * yüksek çözünürlüklü, sığ rölyefli 3D nokta bulutlarına dönüştürür (tek THREE.Points draw call).
 */
export function buildCorridorWordsGeometry(
  curve: THREE.CatmullRomCurve3,
  specs: ReadonlyArray<CorridorWordSpec>,
): THREE.BufferGeometry {
  const rand = mulberry32(772026)
  const positions: number[] = []
  const anchors: number[] = []
  const metas: number[] = [] // [seed, tone, edgeBrightness]

  const upRef = new THREE.Vector3(0, 1, 0)
  const pt = new THREE.Vector3()
  const approachPt = new THREE.Vector3()
  const faceNormal = new THREE.Vector3()
  const right = new THREE.Vector3()
  const up = new THREE.Vector3()
  const worldP = new THREE.Vector3()

  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null
  const ctx = canvas?.getContext('2d', { willReadFrequently: true }) ?? null

  for (const spec of specs) {
    curve.getPointAt(spec.splineU, pt)
    // Kelime, kullanıcının bir önceki virajdan yaklaşma konumuna tam dik baksın (asla yana yatık siluet olmaz!)
    const approachU = Math.max(0.02, spec.splineU - 0.095)
    curve.getPointAt(approachU, approachPt)

    // faceNormal: kelimeden yaklaşan kameraya bakan vektör
    faceNormal.subVectors(approachPt, pt).normalize()
    // Ekranın sağı: upRef × faceNormal (kamera -Z'ye bakarken faceNormal = +Z, up × +Z = +X -> soldan sağa doğru okuma!)
    right.crossVectors(upRef, faceNormal).normalize()
    up.crossVectors(faceNormal, right).normalize()

    const anchor = pt
      .clone()
      .addScaledVector(right, spec.lateralOffset)
      .addScaledVector(up, spec.verticalOffset)

    if (canvas && ctx) {
      const W = 1024
      const H = 224
      canvas.width = W
      canvas.height = H
      ctx.clearRect(0, 0, W, H)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'

      // Okunaklı geometrik sans + geniş harf aralığı (her harf arası nefes alır, asla beyaz bloğa karışmaz!)
      const chars = Array.from(spec.text)
      const fontSize = chars.length <= 5 ? 118 : chars.length <= 8 ? 96 : 82
      const tracking = Math.round(fontSize * 0.24)
      ctx.font = `600 ${fontSize}px "IBM Plex Sans", -apple-system, BlinkMacSystemFont, sans-serif`

      const widths = chars.map((ch) => ctx.measureText(ch).width)
      const totalWidth =
        widths.reduce((sum, w) => sum + w, 0) + Math.max(0, chars.length - 1) * tracking
      let cursorX = (W - totalWidth) * 0.5
      const centerY = H * 0.52

      for (let i = 0; i < chars.length; i++) {
        ctx.fillText(chars[i], cursorX, centerY)
        cursorX += widths[i] + tracking
      }

      const img = ctx.getImageData(0, 0, W, H).data
      const edgeHits: Array<[number, number]> = []
      const fillHits: Array<[number, number]> = []

      // 2px ızgarada kenar (kontur) ve iç dolgu piksellerini ayırarak harf keskinliğini katla
      const step = 2
      for (let y = step; y < H - step; y += step) {
        for (let x = step; x < W - step; x += step) {
          const alpha = img[(y * W + x) * 4 + 3]
          if (alpha > 140) {
            const leftA = img[(y * W + (x - step)) * 4 + 3]
            const rightA = img[(y * W + (x + step)) * 4 + 3]
            const upA = img[((y - step) * W + x) * 4 + 3]
            const downA = img[((y + step) * W + x) * 4 + 3]
            const isEdge = leftA < 90 || rightA < 90 || upA < 90 || downA < 90
            if (isEdge) {
              edgeHits.push([x, y])
            } else {
              fillHits.push([x, y])
            }
          }
        }
      }

      // Igloo benzeri ince ve yoğun nokta bulutu: %58 keskin harf konturu, %42 hafif hacimsel dolgu
      const targetPts = chars.length <= 5 ? 2400 : chars.length <= 8 ? 3000 : 3600
      const aspect = H / W
      const worldHeight = spec.worldWidth * aspect

      const pushSample = (hx: number, hy: number, isEdge: boolean) => {
        const nx = hx / W - 0.5
        const ny = 0.5 - hy / H
        const jitterX = (rand() - 0.5) * 0.0014
        const jitterY = (rand() - 0.5) * 0.0018
        // Sığ rölyef derinliği (0.042): yandan bakılsa bile harf boşlukları asla birbirine karışmaz!
        const depthZ = (rand() - 0.5) * (isEdge ? 0.024 : 0.048)

        worldP
          .copy(anchor)
          .addScaledVector(right, (nx + jitterX) * spec.worldWidth)
          .addScaledVector(up, (ny + jitterY) * worldHeight)
          .addScaledVector(faceNormal, depthZ)

        positions.push(worldP.x, worldP.y, worldP.z)
        anchors.push(anchor.x, anchor.y, anchor.z)
        metas.push(rand() * 6.2831, spec.tone, isEdge ? 1.12 : 0.72)
      }

      const edgeQuota = edgeHits.length > 0 ? Math.floor(targetPts * 0.58) : 0
      const fillQuota = targetPts - edgeQuota

      for (let k = 0; k < edgeQuota; k++) {
        const h = edgeHits[Math.floor(rand() * edgeHits.length)]
        pushSample(h[0], h[1], true)
      }
      const fallbackPool = fillHits.length > 0 ? fillHits : edgeHits
      if (fallbackPool.length > 0) {
        for (let k = 0; k < fillQuota; k++) {
          const h = fallbackPool[Math.floor(rand() * fallbackPool.length)]
          pushSample(h[0], h[1], false)
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('aWordAnchor', new THREE.Float32BufferAttribute(anchors, 3))
  geo.setAttribute('aWordMeta', new THREE.Float32BufferAttribute(metas, 3))
  return geo
}
