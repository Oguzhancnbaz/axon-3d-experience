import * as THREE from 'three'

export interface ManifestoInkWordsUpdateParams {
  timeSec: number
  dt: number
  /** 0..1 Beyaz sayfa görünürlüğü (kapsülden gelen noktaların yoğunlaşma evresi) */
  lightSurface: number
  /** 0..3 Aktif klinik ilke satırı -> 'pH 6.8' | '6 SAAT' | '0 mg' | 'ISO' */
  activeRow: number
  /** Sağ galeri DOM vitrininin canlı 3D dünya konumu & görünürlüğü (simülatör arkasına asla düşmez!) */
  slotWorldX: number
  slotWorldY: number
  slotVisibility: number
  /** 0..1 Finale yaklaşımı */
  finaleBlend: number
  pointerX: number
  pointerY: number
  pixelRatio: number
  isNarrow: boolean
  motionScale: number
}

export interface ManifestoInkWordsRig {
  root: THREE.Group
  update: (params: ManifestoInkWordsUpdateParams) => void
  dispose: () => void
}

const ROW_WORDS = ['pH 6.8', '6 SAAT', '0 mg', 'ISO'] as const

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function sampleWordCloud(
  text: string,
  count: number,
  worldWidth: number,
  rand: () => number,
): Float32Array {
  const out = new Float32Array(count * 3)
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null
  const ctx = canvas?.getContext('2d', { willReadFrequently: true }) ?? null

  if (!canvas || !ctx) {
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2
      const r = 0.6 + rand() * 0.5
      out[i * 3] = Math.cos(a) * r
      out[i * 3 + 1] = Math.sin(a) * r * 0.4
      out[i * 3 + 2] = (rand() - 0.5) * 0.1
    }
    return out
  }

  const W = 880
  const H = 260
  canvas.width = W
  canvas.height = H
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = '#000000'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'

  const chars = Array.from(text)
  const fontSize = chars.length <= 4 ? 148 : 118
  const tracking = Math.round(fontSize * 0.16)
  ctx.font = `600 ${fontSize}px "IBM Plex Sans", "Segoe UI", -apple-system, sans-serif`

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
  const step = 2

  for (let y = step; y < H - step; y += step) {
    for (let x = step; x < W - step; x += step) {
      const a = img[(y * W + x) * 4 + 3]
      if (a > 130) {
        const isEdge =
          img[(y * W + (x - step)) * 4 + 3] < 85 ||
          img[(y * W + (x + step)) * 4 + 3] < 85 ||
          img[((y - step) * W + x) * 4 + 3] < 85 ||
          img[((y + step) * W + x) * 4 + 3] < 85
        if (isEdge) edgeHits.push([x, y])
        else fillHits.push([x, y])
      }
    }
  }

  const worldHeight = worldWidth * (H / W)
  const edgeQuota = edgeHits.length > 0 ? Math.floor(count * 0.56) : 0
  const fillPool = fillHits.length > 0 ? fillHits : edgeHits

  // Nokta indekslerini deterministik karıştır ki kelime değişimlerinde girdap akışı homojen olsun
  const indices = new Uint32Array(count)
  for (let i = 0; i < count; i++) indices[i] = i
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const tmp = indices[i]
    indices[i] = indices[j]
    indices[j] = tmp
  }

  for (let k = 0; k < count; k++) {
    const dst = indices[k] * 3
    const isEdge = k < edgeQuota && edgeHits.length > 0
    const pool = isEdge ? edgeHits : fillPool
    if (pool.length === 0) continue
    const h = pool[Math.floor(rand() * pool.length)]
    const nx = h[0] / W - 0.5
    const ny = 0.5 - h[1] / H
    out[dst] = (nx + (rand() - 0.5) * 0.0018) * worldWidth
    out[dst + 1] = (ny + (rand() - 0.5) * 0.0022) * worldHeight
    out[dst + 2] = (rand() - 0.5) * (isEdge ? 0.05 : 0.11)
  }

  return out
}

/**
 * Beyaz Klinik Arşiv Kağıdı (#F4F2EC) Üzerinde 3D Mürekkep-Nokta Tipografi Heykeli (1 Draw Call):
 * - Kapsülden dağılan Kepler parçacıkları beyaz sayfada yok olmak yerine sağ açık galeride
 *   derin botanik-çam & grafit mürekkep noktaları olarak birleşir!
 * - Kullanıcı 4 klinik ilke satırında gezdikçe noktalar 3D girdapla
 *   '250 mg' <-> '6 SAAT' <-> 'BDNF' <-> 'ISO' heykellerine dönüşür,
 *   simülatöre inerken akışkan biçimde aşağı süzülüp Finale'deki '?' heykeline bağlanır.
 */
export function createManifestoInkWordsRig(): ManifestoInkWordsRig {
  const rand = mulberry32(9902026)
  const root = new THREE.Group()

  const COUNT = 6400
  const w0 = sampleWordCloud(ROW_WORDS[0], COUNT, 2.42, rand)
  const w1 = sampleWordCloud(ROW_WORDS[1], COUNT, 2.45, rand)
  const w2 = sampleWordCloud(ROW_WORDS[2], COUNT, 2.25, rand)
  const w3 = sampleWordCloud(ROW_WORDS[3], COUNT, 2.05, rand)

  const spiralOrigin = new Float32Array(COUNT * 3)
  const seeds = new Float32Array(COUNT * 3)
  for (let i = 0; i < COUNT; i++) {
    const i3 = i * 3
    // Kapsülden genişleyip gelen Kepler sarmalından toplama konumu
    const ang = rand() * Math.PI * 2
    const r = 1.6 + rand() * 2.2
    spiralOrigin[i3] = Math.cos(ang) * r * 1.25
    spiralOrigin[i3 + 1] = (rand() - 0.5) * 1.4
    spiralOrigin[i3 + 2] = Math.sin(ang) * r * 0.85

    seeds[i3] = rand() * Math.PI * 2
    seeds[i3 + 1] = 0.65 + rand() * 0.72
    seeds[i3 + 2] = rand()
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(w0, 3))
  geo.setAttribute('aWord1', new THREE.BufferAttribute(w1, 3))
  geo.setAttribute('aWord2', new THREE.BufferAttribute(w2, 3))
  geo.setAttribute('aWord3', new THREE.BufferAttribute(w3, 3))
  geo.setAttribute('aSpiralOrigin', new THREE.BufferAttribute(spiralOrigin, 3))
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3))

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1.5 },
      uW0: { value: 1 },
      uW1: { value: 0 },
      uW2: { value: 0 },
      uW3: { value: 0 },
      uGather: { value: 0 },
      uExitStream: { value: 0 },
      uOpacity: { value: 0 },
      uInkTint: { value: new THREE.Color('#163B2B') },
      uMotion: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aWord1;
      attribute vec3 aWord2;
      attribute vec3 aWord3;
      attribute vec3 aSpiralOrigin;
      attribute vec3 aSeed;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uW0;
      uniform float uW1;
      uniform float uW2;
      uniform float uW3;
      uniform float uGather;
      uniform float uExitStream;
      uniform float uMotion;

      varying float vTone;
      varying float vSwirl;
      varying float vEdgeAlpha;

      void main() {
        float phase = aSeed.x;
        float sz = aSeed.y;
        float tone = aSeed.z;

        vec3 wordPos = position * uW0 + aWord1 * uW1 + aWord2 * uW2 + aWord3 * uW3;

        // Satır değişiminde kelimeler arasında 3D girdaplı çözülme -> yerleşirken anında jilet keskinliği!
        float maxW = max(max(uW0, uW1), max(uW2, uW3));
        float swirl = pow(clamp(1.0 - maxW, 0.0001, 1.0), 1.8) * 0.92;
        vec3 swirlOff = vec3(
          cos(phase * 2.1 + uTime * 2.4 * uMotion) * 0.32,
          sin(phase * 1.7 - uTime * 2.0 * uMotion) * 0.25,
          sin(phase * 2.9 + uTime * 1.8 * uMotion) * 0.34
        ) * swirl;

        // Kapsülden gelirken geniş Kepler yörüngesinden merkeze toplanma
        float gatherEase = smoothstep(0.0, 1.0, uGather);
        vec3 p = mix(aSpiralOrigin, wordPos + swirlOff, gatherEase);

        // Simülatör / Finale geçişinde noktalar aşağı-sağa doğru ipeksi nehir gibi akıp Finale '?' heykeline bağlanır
        float exitE = uExitStream * uExitStream;
        p.x += sin(phase * 1.9 + uExitStream * 3.0) * exitE * 0.95;
        p.y -= exitE * (1.25 + tone * 0.65);
        p.z += cos(phase * 1.5) * exitE * 0.7;

        // Canlı mikro nefes
        p.x += sin(uTime * 0.9 + phase) * 0.008 * uMotion;
        p.y += cos(uTime * 0.8 + phase * 1.2) * 0.008 * uMotion;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = max(1.2, -mv.z);
        gl_PointSize = clamp((8.8 * sz * (1.0 - exitE * 0.35) * uPixelRatio) / dist, 1.6, 5.4);

        vTone = tone;
        vSwirl = swirl;
        vEdgeAlpha = smoothstep(0.05, 0.85, gatherEase) * (1.0 - smoothstep(0.45, 1.0, uExitStream));
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform vec3 uInkTint;
      varying float vTone;
      varying float vSwirl;
      varying float vEdgeAlpha;

      void main() {
        float a = uOpacity * vEdgeAlpha;
        if (a < 0.01) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float dotMask = smoothstep(0.5, 0.06, d);

        // Klinik Arşiv Kağıdı (#F4F2EC) üstünde derin İsviçre tipo-baskı mürekkebi tonları
        vec3 carbonInk = vec3(0.06, 0.08, 0.09);
        vec3 col = vTone < 0.62 ? uInkTint : carbonInk;
        col = mix(col, uInkTint * 1.18, clamp(vSwirl * 0.55, 0.0, 0.55));

        gl_FragColor = vec4(col, clamp(dotMask * a * 0.94, 0.0, 0.96));
      }
    `,
  })

  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = 8
  root.add(points)
  root.visible = false

  let wCur0 = 1
  let wCur1 = 0
  let wCur2 = 0
  let wCur3 = 0
  const rowInkPalette = [
    new THREE.Color('#163D2C'),
    new THREE.Color('#6F4E1E'),
    new THREE.Color('#144240'),
    new THREE.Color('#1D3D27'),
  ]
  const curInkColor = new THREE.Color('#163D2C')

  const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
  const sstep = (a: number, b: number, x: number) => {
    const t = clamp01((x - a) / (b - a))
    return t * t * (3 - 2 * t)
  }

  const update = (p: ManifestoInkWordsUpdateParams) => {
    const dt = Math.min(0.05, Math.max(0.001, p.dt))

    // Masaüstünde sağ galeri DOM vitrin kutusuna fiziksel olarak kilitlenir — kutu yukarı kayarken
    // 3D mürekkep yazısı da kutuyla akıp çıkar, simülatör kartının arkasında ASLA kalmaz!
    const gather = sstep(0.18, 0.68, p.lightSurface)
    const slotVis = clamp01(p.slotVisibility)
    const exitStream = Math.max(1 - slotVis, sstep(0.04, 0.42, p.finaleBlend))
    const vis = !p.isNarrow ? gather * slotVis * (1 - sstep(0.04, 0.42, p.finaleBlend)) : 0

    root.visible = vis > 0.01
    if (!root.visible) return

    const row = Math.max(0, Math.min(3, Math.round(p.activeRow)))
    curInkColor.lerp(rowInkPalette[row], 1 - Math.exp(-6.5 * dt))
    wCur0 = THREE.MathUtils.damp(wCur0, row === 0 ? 1 : 0, 8.6, dt)
    wCur1 = THREE.MathUtils.damp(wCur1, row === 1 ? 1 : 0, 8.6, dt)
    wCur2 = THREE.MathUtils.damp(wCur2, row === 2 ? 1 : 0, 8.6, dt)
    wCur3 = THREE.MathUtils.damp(wCur3, row === 3 ? 1 : 0, 8.6, dt)
    const wSum = Math.max(0.0001, wCur0 + wCur1 + wCur2 + wCur3)

    // DOM vitrin merkezine doğrudan kilitli konum + ince fare paralaksı
    root.position.set(p.slotWorldX + p.pointerX * 0.06, p.slotWorldY + p.pointerY * 0.04, 0.15)
    root.rotation.set(
      -p.pointerY * 0.08 + Math.sin(p.timeSec * 0.35 * p.motionScale) * 0.025,
      -0.08 + p.pointerX * 0.12 + Math.sin(p.timeSec * 0.42 * p.motionScale) * 0.05,
      0,
    )

    mat.uniforms.uTime.value = p.timeSec
    mat.uniforms.uPixelRatio.value = p.pixelRatio
    mat.uniforms.uW0.value = wCur0 / wSum
    mat.uniforms.uW1.value = wCur1 / wSum
    mat.uniforms.uW2.value = wCur2 / wSum
    mat.uniforms.uW3.value = wCur3 / wSum
    mat.uniforms.uGather.value = gather
    mat.uniforms.uExitStream.value = exitStream * 0.85
    mat.uniforms.uOpacity.value = clamp01(p.lightSurface * slotVis * 1.15)
    mat.uniforms.uInkTint.value.copy(curInkColor)
    mat.uniforms.uMotion.value = p.motionScale
  }

  const dispose = () => {
    geo.dispose()
    mat.dispose()
  }

  return { root, update, dispose }
}
