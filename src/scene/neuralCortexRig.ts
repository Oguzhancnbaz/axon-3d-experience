import * as THREE from 'three'
import { SITE_CONFIG } from '../content/projectConfig'

export interface NeuralCortexUpdateParams {
  timeSec: number
  dt: number
  /** -1..1 normalize imleç koordinatları */
  pointerWorld: THREE.Vector3
  pointerActive: number
  /** 0..4 aktif odaklanılan anatomik beyin bölgesi */
  activeRegion: number
  /** 0: tüm beyin eşit parlar (Hero), 1: seçili lob güçlü vurgulanır (Atlas) */
  focusMix: number
  /** 0: anatomik beyin formu, 1: kapsülü çevreleyen yörüngesel kozmik halka formu */
  morphToHalo: number
  /** 0.5..2.0 uyarım frekans çarpanı */
  stimulusRate: number
  /** 0..1 canlı Web Audio FFT ses enerjisi */
  audioLevel: number
  /** 0..1 hareket açıklığı */
  motionScale: number
  /** Kapsül profilinden gelen vurgu renkleri (halo modunda kullanılır) */
  haloAccent: THREE.Color
  haloSecondary: THREE.Color
  pixelRatio: number
}

export interface NeuralCortexRig {
  root: THREE.Group
  triggerShockwave: (originLocal?: THREE.Vector3) => void
  update: (params: NeuralCortexUpdateParams) => void
  dispose: () => void
}

/** Deterministik hızlı PRNG (her yüklemede aynı kusursuz beyin anatomisi) */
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
 * 3D Kortikal Kıvrım (Gyri & Sulci) fonksiyonu:
 * Yüksek frekanslı kıvrımlı beyin oluklarını matematiksel olarak oyarak
 * insan beynine özgü organik girinti-çıkıntı dokusunu oluşturur.
 */
function corticalFold(x: number, y: number, z: number): number {
  const wx = x * 3.1 + Math.sin(y * 4.4 + z * 3.3) * 0.55
  const wy = y * 3.1 + Math.cos(z * 4.1 - x * 3.7) * 0.55
  const wz = z * 3.1 + Math.sin(x * 3.9 + y * 4.2) * 0.55
  const f1 = Math.sin(wx * 2.1) * Math.cos(wy * 2.0) + Math.sin(wz * 2.2) * Math.cos(wx * 1.8)
  const f2 = Math.sin((wx + wy) * 3.6) * 0.45 + Math.cos((wy - wz) * 3.9) * 0.38
  // Keskin sırtlar (gyri = 1) ve derin vadiler (sulci = 0)
  const combined = (f1 * 0.55 + f2 * 0.45) * 0.5 + 0.5
  return Math.max(0, Math.min(1, 1.0 - Math.abs(combined * 2.0 - 1.0)))
}

/**
 * Bir 3D noktanın hangi anatomik bölgeye (0..4) ait olduğunu belirler:
 * 0: Prefrontal (ön), 1: Hipokampus (sağ medial/temporal), 2: Parietal/Motor (üst),
 * 3: Limbik/Amigdala (sol medial/temporal), 4: Serebellum & Oksipital (arka-alt)
 */
function classifyRegion(x: number, y: number, z: number, isCerebellum: boolean): number {
  if (isCerebellum || z < -0.78) return 4
  if (z > 0.62 && y > -0.35) return 0
  if (y > 0.56 && z >= -0.68 && z <= 0.65) return 2
  if (x >= 0 && y <= 0.42) return 1
  if (x < 0 && y <= 0.42) return 3
  return z >= 0 ? 0 : 2
}

/**
 * 18.000 GPU GLSL Nöron + 380 Biyolüminesans Akson Yolu + 5 Bölge Çekirdeği:
 * - İki belirgin yarımküre (longitudinal yarık), frontal/parietal/temporal/oksipital loblar,
 *   serebellum ve beyin sapı ile uzaktan bile anında tanınan 3D anatomik beyin.
 * - Aktif bölgeye odaklanınca o lob lazer siyan/altın ışığıyla canlanır.
 * - Fare yaklaşınca GPU üzerinde manyetik girdap + tıklamada 3D şok dalgası yayar.
 * - Kapsül sahnesine kaydırınca 18.000 nöron kusursuz biçimde yörüngesel kozmik halkaya dönüşür.
 * - Toplam yalnızca 4 draw call!
 */
export function createNeuralCortexRig(): NeuralCortexRig {
  const root = new THREE.Group()
  const rand = mulberry32(20260417)

  const REGION_COLORS = SITE_CONFIG.atlas.regions.map((r) => new THREE.Color(r.accentHex))
  const REGION_SECONDARIES = SITE_CONFIG.atlas.regions.map((r) => new THREE.Color(r.secondaryHex))

  // =========================================================================
  // 1. 18.000 ANATOMİK 3D NÖRON NOKTA BULUTU + YÖRÜNGESEL MORPH HEDEFLERİ
  // =========================================================================
  const COUNT = 18000
  const positions = new Float32Array(COUNT * 3)
  const haloPositions = new Float32Array(COUNT * 3)
  const regions = new Float32Array(COUNT)
  const seeds = new Float32Array(COUNT * 3) // [phase, size, gyrusFactor]

  // Akson fiber düğümleri için öne çıkan kortikal merkez noktaları topla
  const hubs: Array<{ pos: THREE.Vector3; region: number; hemi: number }> = []

  const tmp = new THREE.Vector3()

  for (let i = 0; i < COUNT; i++) {
    let x = 0
    let y = 0
    let z = 0
    let fold = 0.7
    let isCereb = false
    let hemi = 1

    const roll = rand()

    if (roll < 0.77) {
      // SOL VE SAĞ SEREBRAL YARIMKÜRELER (Anatomik 3D korteks kabuğu + iç ağ)
      hemi = rand() < 0.5 ? -1 : 1
      const u = rand() * Math.PI * 2
      const v = Math.acos(2 * rand() - 1)
      let sx = Math.sin(v) * Math.cos(u)
      let sy = Math.cos(v)
      let sz = Math.sin(v) * Math.sin(u)

      // Yarımküre dış yüzeyi + %18 iç ak madde derinliği
      const shell = rand() < 0.82 ? 0.94 + rand() * 0.08 : 0.42 + rand() * 0.52

      // Yarımkürenin iç duvarını düzleştirerek gerçekçi orta hat yarığı (longitudinal fissure) aç
      const inward = sx * hemi < 0 ? Math.abs(sx) * 0.32 : Math.abs(sx)
      sx = hemi * (0.09 + inward * 0.94)

      // Anatomik lob oranları: ön-arka uzun (Z), orta geniş (X), üst kubbeli (Y)
      x = sx * 1.18 * shell
      y = sy * 1.05 * shell + 0.14
      z = sz * 1.58 * shell

      // Frontal kutup hafif daralır ve öne doğru yumuşak yuvarlanır
      if (z > 0.35) {
        const ft = (z - 0.35) / 1.25
        x *= 1.0 - ft * 0.24
        y -= ft * ft * 0.14
      }
      // Temporal lob yanlara doğru dışbükey çıkıntı + alt girinti
      if (y < 0.08 && z > -0.55 && z < 0.65) {
        const tempBulge = Math.exp(-Math.pow((z - 0.05) * 1.5, 2)) * Math.max(0, 1 - Math.abs(y + 0.22) * 1.8)
        x += hemi * tempBulge * 0.24
        y -= tempBulge * 0.12
      }
      // Alt-ön orbital oyuk: sert düzlem kesimi yerine yumuşak anatomik eğri (parlak yatay çizgi oluşmaz)
      if (y < -0.22 && z > 0.15) {
        const floorTarget = -0.32 + (z - 0.15) * 0.16
        if (y < floorTarget) {
          y = floorTarget - (floorTarget - y) * 0.28
        }
      }
      // Oksipital arka kutup hafifçe aşağı ve daralarak iner
      if (z < -0.7) {
        const ot = (-0.7 - z) / 0.9
        x *= 1.0 - ot * 0.22
        y += ot * 0.08
      }
      // Sylvian yarığı (temporal-frontal sınırı) belirgin oluk
      const sylvian = Math.exp(-Math.pow((y + 0.06 - z * 0.28) * 6.0, 2)) * (z > -0.4 && z < 0.7 ? 1 : 0)
      x -= hemi * sylvian * 0.11

      // Kortikal kıvrımlar (Gyri / Sulci): kabuk noktalarına derin organik kırışıklık
      fold = corticalFold(x, y, z)
      if (shell > 0.85) {
        const disp = (fold - 0.48) * 0.14
        tmp.set(x - hemi * 0.12, y - 0.1, z).normalize()
        x += tmp.x * disp
        y += tmp.y * disp
        z += tmp.z * disp
      }
    } else if (roll < 0.91) {
      // SEREBELLUM (Arka-alt iki loblu ince çizgili beyincik)
      isCereb = true
      hemi = rand() < 0.5 ? -1 : 1
      const u = rand() * Math.PI * 2
      const v = Math.acos(2 * rand() - 1)
      const shell = 0.78 + rand() * 0.24
      const lx = Math.sin(v) * Math.cos(u)
      const ly = Math.cos(v)
      const lz = Math.sin(v) * Math.sin(u)

      x = hemi * (0.28 + lx * 0.44 * shell)
      y = -0.68 + ly * 0.36 * shell
      z = -0.96 + lz * 0.44 * shell
      // Serebellumun karakteristik yatay folia çizgileri
      const folia = 0.5 + 0.5 * Math.sin(y * 44.0 + Math.abs(x) * 4.0)
      fold = 0.45 + folia * 0.55
      z += (folia - 0.5) * 0.04
    } else if (roll < 0.965) {
      // BEYİN SAPI & KORPUS KALLOZUM KÖPRÜSÜ
      const isCallosum = rand() < 0.45
      if (isCallosum) {
        const t = (rand() - 0.5) * 2
        const a = t * 1.15
        x = (rand() - 0.5) * 0.42
        y = 0.18 + Math.cos(a) * 0.24 + (rand() - 0.5) * 0.08
        z = Math.sin(a) * 0.62 + (rand() - 0.5) * 0.08
        fold = 0.85
      } else {
        const h = rand()
        const ang = rand() * Math.PI * 2
        const r = (0.24 - h * 0.08) * (0.65 + rand() * 0.35)
        x = Math.cos(ang) * r
        y = -0.36 - h * 0.96
        z = -0.26 - h * 0.22 + Math.sin(ang) * r
        fold = 0.65 + (1 - h) * 0.25
        isCereb = h > 0.3
      }
    } else {
      // DIŞ BİYO-ELEKTRİK AURA (Beyni saran zarif ince sinaptik alan tozları)
      const u = rand() * Math.PI * 2
      const v = Math.acos(2 * rand() - 1)
      const rad = 1.95 + rand() * 0.95
      x = Math.sin(v) * Math.cos(u) * rad * 1.05
      y = Math.cos(v) * rad * 0.82
      z = Math.sin(v) * Math.sin(u) * rad * 1.2
      fold = 0.28
    }

    const reg = classifyRegion(x, y, z, isCereb)

    const i3 = i * 3
    positions[i3] = x
    positions[i3 + 1] = y
    positions[i3 + 2] = z
    regions[i] = reg

    seeds[i3] = rand() * Math.PI * 2
    seeds[i3 + 1] = 0.55 + Math.pow(rand(), 2.2) * 1.75
    seeds[i3 + 2] = fold

    // Kapsül sahnesinde 18.000 parçacığın akacağı zarif eğimli Satürn-tipi yörüngesel ışık halkası
    const arm = i % 3
    const hAngle = rand() * Math.PI * 2
    const bandR = 1.65 + Math.pow(rand(), 0.95) * 1.45
    const spiralTwist = (arm / 3) * Math.PI * 2 + bandR * 0.55
    const rx = Math.cos(hAngle + spiralTwist) * bandR
    const rz = Math.sin(hAngle + spiralTwist) * bandR
    const ry = (rand() - 0.5) * 0.22 + Math.sin(hAngle * 2.0) * 0.12
    // Halkayı 22° eğerek sinematik 3D derinlik ver (tüm ekranı kar yağışı gibi kaplamaz)
    const tilt = 0.38
    haloPositions[i3] = rx
    haloPositions[i3 + 1] = ry * Math.cos(tilt) - rz * Math.sin(tilt)
    haloPositions[i3 + 2] = ry * Math.sin(tilt) + rz * Math.cos(tilt) - 0.45

    // Akson ağları için yüksek yoğunluklu düğümleri örnekleyip sakla
    if (roll < 0.91 && hubs.length < 220 && rand() < 0.018) {
      hubs.push({ pos: new THREE.Vector3(x, y, z), region: reg, hemi })
    }
  }

  const pointsGeo = new THREE.BufferGeometry()
  pointsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  pointsGeo.setAttribute('aHaloPos', new THREE.BufferAttribute(haloPositions, 3))
  pointsGeo.setAttribute('aRegion', new THREE.BufferAttribute(regions, 1))
  pointsGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3))

  const pointsMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1.5 },
      uMorph: { value: 0 },
      uFocusMix: { value: 0 },
      uActiveRegion: { value: 0 },
      uStimulus: { value: 1.0 },
      uAudio: { value: 0 },
      uMotion: { value: 1.0 },
      uPointer: { value: new THREE.Vector3(0, 0, 10) },
      uPointerActive: { value: 0 },
      uShockOrigin: { value: new THREE.Vector3(0, 0.2, 0.8) },
      uShockAge: { value: 99 },
      uRegionColor: { value: REGION_COLORS[0].clone() },
      uRegionSecondary: { value: REGION_SECONDARIES[0].clone() },
      uHaloAccent: { value: new THREE.Color('#00E5FF') },
      uHaloSecondary: { value: new THREE.Color('#FFB84D') },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aHaloPos;
      attribute float aRegion;
      attribute vec3 aSeed;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uMorph;
      uniform float uFocusMix;
      uniform float uActiveRegion;
      uniform float uStimulus;
      uniform float uAudio;
      uniform float uMotion;
      uniform vec3 uPointer;
      uniform float uPointerActive;
      uniform vec3 uShockOrigin;
      uniform float uShockAge;

      varying float vHeat;
      varying float vFocus;
      varying float vFold;
      varying float vMorph;
      varying float vSpark;
      varying float vDepth;

      void main() {
        float phase = aSeed.x;
        float sizeScale = aSeed.y;
        float fold = aSeed.z;

        // Anatomik beyin <-> Yörüngesel kozmik halka arasında sarmal GPU morph
        float m = smoothstep(0.0, 1.0, uMorph);
        float swirlAng = m * (1.0 - m) * 2.8 + m * uTime * 0.14 * uMotion;
        float cs = cos(swirlAng);
        float sn = sin(swirlAng);

        vec3 hPos = aHaloPos;
        hPos.xz = mat2(cs, -sn, sn, cs) * hPos.xz;

        vec3 pos = mix(position, hPos, m);

        // Organik kortikal nefes & mikro titreşim
        float breath = sin(uTime * 0.9 * uMotion + phase) * 0.016 * (1.0 + uAudio * 0.8);
        vec3 nDir = normalize(pos + vec3(0.0001));
        pos += nDir * breath;

        // Aktif beyin bölgesine odak maskesi (0..1)
        float isTarget = 1.0 - step(0.4, abs(aRegion - uActiveRegion));
        float focusWeight = mix(1.0, mix(0.24, 1.0, isTarget), uFocusMix * (1.0 - m));

        // Beyin boyunca gezen biyo-elektrik aksiyon potansiyeli dalgası
        float waveCoord = dot(pos, vec3(0.55, 0.35, 0.75)) * 2.4 - uTime * (1.55 * uStimulus) * uMotion;
        float wave = pow(max(0.0, sin(waveCoord + phase * 0.35)), 6.0);

        // Tıklamayla oluşan 3D küresel sinaptik şok dalgası
        float shockDist = length(pos - uShockOrigin);
        float shockRadius = uShockAge * 3.4;
        float shockRing = exp(-pow((shockDist - shockRadius) * 2.8, 2.0)) * exp(-uShockAge * 1.15);
        pos += nDir * shockRing * 0.18 * (1.0 - m * 0.5);

        // 3D imleç manyetik itme + parlama alanı
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vec3 toPtr = worldPos.xyz - uPointer;
        float ptrDist = length(toPtr);
        float ptrInfluence = smoothstep(1.35, 0.0, ptrDist) * uPointerActive;
        if (ptrInfluence > 0.001) {
          vec3 pushDir = normalize(toPtr + vec3(0.0001));
          // Manyetik itme + hafif dairesel girdap
          vec3 swirl = cross(vec3(0.0, 1.0, 0.0), pushDir);
          worldPos.xyz += (pushDir * 0.24 + swirl * 0.14) * ptrInfluence;
        }

        // Odaklanan lob hafifçe dışarı kabararak derinlik kazanır
        worldPos.xyz += normalize(worldPos.xyz + vec3(0.0001)) * (isTarget * uFocusMix * 0.05 * (1.0 - m));

        vec4 mvPos = viewMatrix * worldPos;
        gl_Position = projectionMatrix * mvPos;

        float dist = max(1.2, -mvPos.z);
        float spark = clamp(wave * 0.85 + shockRing * 1.45 + ptrInfluence * 0.95 + uAudio * 0.4, 0.0, 1.6);

        float baseSize = (11.5 + fold * 12.5) * sizeScale;
        float boost = 1.0 + spark * 0.55 + isTarget * uFocusMix * 0.22;
        float haloDamp = mix(1.0, 0.42, m);
        gl_PointSize = clamp((baseSize * boost * haloDamp * uPixelRatio) / dist, 1.2, 22.0);

        vHeat = clamp(wave * 0.7 + ptrInfluence * 0.9 + shockRing * 1.2 + uAudio * 0.35, 0.0, 1.0);
        vFocus = focusWeight;
        vFold = fold;
        vMorph = m;
        vSpark = spark;
        vDepth = smoothstep(11.0, 2.5, dist);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uRegionColor;
      uniform vec3 uRegionSecondary;
      uniform vec3 uHaloAccent;
      uniform vec3 uHaloSecondary;

      varying float vHeat;
      varying float vFocus;
      varying float vFold;
      varying float vMorph;
      varying float vSpark;
      varying float vDepth;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;

        // Keskin parlayan çekirdek + yumuşak optik bokeh halesi
        float core = exp(-d * d * 24.0);
        float halo = pow(max(0.0, 1.0 - d * 2.0), 2.6) * 0.68;
        float shape = core + halo;

        // Derin heykelsi 3D rölyef: uzak/vadi nöronları koyu gece kobaltı, ön sırtlar (gyri) lazer siyan/altın
        vec3 deepIndigo = vec3(0.07, 0.19, 0.56);
        vec3 baseCool = mix(deepIndigo, vec3(0.18, 0.52, 0.94), vDepth * 0.72 + vFold * 0.28);
        vec3 activePrimary = mix(uRegionColor, uHaloAccent, vMorph);
        vec3 activeHot = mix(uRegionSecondary, uHaloSecondary, vMorph);

        vec3 col = mix(baseCool, activePrimary, 0.32 + vFold * 0.58);
        col = mix(col, activeHot, vHeat * 0.78);
        col = mix(col, vec3(0.96, 0.99, 1.0), core * (0.38 + vSpark * 0.48) * (0.55 + vDepth * 0.45));

        // Odak dışındaki lobları derin gece safirine çek
        float alpha = shape * (0.24 + vFold * 0.64) * vFocus * (0.38 + vDepth * 0.62);
        // Kapsül sahnesinde ince yörüngesel halka zarifçe sahneyi çerçeveler, kapsülü boğmaz
        alpha *= mix(1.0, 0.28, vMorph);

        gl_FragColor = vec4(col * (0.98 + vSpark * 0.58), clamp(alpha, 0.0, 0.96));
      }
    `,
  })

  const pointsMesh = new THREE.Points(pointsGeo, pointsMat)
  pointsMesh.frustumCulled = false
  root.add(pointsMesh)

  // =========================================================================
  // 2. 380 EĞRİSEL BİYOLÜMİNESANS AKSON FİBERİ (Gezen Işık Darbeli)
  // =========================================================================
  const linePos: number[] = []
  const lineMeta: number[] = [] // [tAlongFiber, regionId, seed]
  const SEGMENTS_PER_FIBER = 14
  const MAX_FIBERS = 380
  let fiberCount = 0

  const pMid = new THREE.Vector3()
  const pPrev = new THREE.Vector3()
  const pCur = new THREE.Vector3()

  for (let i = 0; i < hubs.length && fiberCount < MAX_FIBERS; i++) {
    const a = hubs[i]
    // En yakın 3 komşuyu ve ara sıra karşı yarımküre bağlantısını ör
    const candidates: Array<{ idx: number; dist: number }> = []
    for (let j = i + 1; j < hubs.length; j++) {
      const d = a.pos.distanceTo(hubs[j].pos)
      if (d > 0.22 && d < 1.12) {
        candidates.push({ idx: j, dist: d })
      }
    }
    candidates.sort((c1, c2) => c1.dist - c2.dist)
    const take = Math.min(3, candidates.length)

    for (let k = 0; k < take && fiberCount < MAX_FIBERS; k++) {
      const b = hubs[candidates[k].idx]
      const fSeed = rand() * 10.0

      // Eğri orta noktası hafifçe dışa/yukarı kavislenir (organik beyaz madde traktüsü)
      pMid.copy(a.pos).add(b.pos).multiplyScalar(0.5)
      const bow = 1.0 + (0.08 + rand() * 0.14)
      pMid.multiplyScalar(bow)

      for (let s = 0; s < SEGMENTS_PER_FIBER; s++) {
        const t0 = s / SEGMENTS_PER_FIBER
        const t1 = (s + 1) / SEGMENTS_PER_FIBER

        const inv0 = 1 - t0
        pPrev.set(
          inv0 * inv0 * a.pos.x + 2 * inv0 * t0 * pMid.x + t0 * t0 * b.pos.x,
          inv0 * inv0 * a.pos.y + 2 * inv0 * t0 * pMid.y + t0 * t0 * b.pos.y,
          inv0 * inv0 * a.pos.z + 2 * inv0 * t0 * pMid.z + t0 * t0 * b.pos.z,
        )

        const inv1 = 1 - t1
        pCur.set(
          inv1 * inv1 * a.pos.x + 2 * inv1 * t1 * pMid.x + t1 * t1 * b.pos.x,
          inv1 * inv1 * a.pos.y + 2 * inv1 * t1 * pMid.y + t1 * t1 * b.pos.y,
          inv1 * inv1 * a.pos.z + 2 * inv1 * t1 * pMid.z + t1 * t1 * b.pos.z,
        )

        linePos.push(pPrev.x, pPrev.y, pPrev.z, pCur.x, pCur.y, pCur.z)
        lineMeta.push(t0, a.region, fSeed, t1, b.region, fSeed)
      }
      fiberCount++
    }
  }

  const fiberGeo = new THREE.BufferGeometry()
  fiberGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3))
  fiberGeo.setAttribute('aMeta', new THREE.Float32BufferAttribute(lineMeta, 3))

  const fiberMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uMorph: { value: 0 },
      uFocusMix: { value: 0 },
      uActiveRegion: { value: 0 },
      uStimulus: { value: 1.0 },
      uAudio: { value: 0 },
      uMotion: { value: 1.0 },
      uShockAge: { value: 99 },
      uRegionColor: { value: REGION_COLORS[0].clone() },
      uRegionSecondary: { value: REGION_SECONDARIES[0].clone() },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aMeta;
      uniform float uTime;
      uniform float uMorph;
      uniform float uMotion;
      varying float vAlong;
      varying float vRegion;
      varying float vSeed;

      void main() {
        vAlong = aMeta.x;
        vRegion = aMeta.y;
        vSeed = aMeta.z;

        vec3 p = position * (1.0 + uMorph * 0.45);
        p += normalize(p + vec3(0.0001)) * sin(uTime * 1.1 * uMotion + vSeed) * 0.01;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uMorph;
      uniform float uFocusMix;
      uniform float uActiveRegion;
      uniform float uStimulus;
      uniform float uAudio;
      uniform float uMotion;
      uniform float uShockAge;
      uniform vec3 uRegionColor;
      uniform vec3 uRegionSecondary;

      varying float vAlong;
      varying float vRegion;
      varying float vSeed;

      void main() {
        float vis = 1.0 - smoothstep(0.0, 0.52, uMorph);
        if (vis < 0.01) discard;

        // Akson yolu boyunca akan parlak sinaps kıvılcımı
        float speed = (0.48 + fract(vSeed) * 0.45) * uStimulus * uMotion;
        float head = fract(uTime * speed + vSeed * 0.37);
        float dPulse = abs(vAlong - head);
        dPulse = min(dPulse, 1.0 - dPulse);
        float pulse = exp(-dPulse * dPulse * 95.0);

        float isTarget = 1.0 - step(0.4, abs(vRegion - uActiveRegion));
        float focus = mix(1.0, mix(0.18, 1.25, isTarget), uFocusMix);
        float shockBoost = exp(-uShockAge * 1.6) * 0.85;

        vec3 col = mix(vec3(0.14, 0.38, 0.78), uRegionColor, 0.45 + pulse * 0.55);
        col = mix(col, uRegionSecondary * 1.35, pulse * 0.65);

        float alpha = (0.075 + pulse * (0.58 + uAudio * 0.35) + shockBoost * 0.25) * focus * vis;
        gl_FragColor = vec4(col * (1.0 + pulse * 0.65), clamp(alpha, 0.0, 0.88));
      }
    `,
  })

  const fiberLines = new THREE.LineSegments(fiberGeo, fiberMat)
  root.add(fiberLines)

  // =========================================================================
  // 3. 5 ANATOMİK BÖLGE OPTİK ODAK HALKASI (Aktif Lobda İnce Leica Lazer Hedefi)
  // =========================================================================
  const beaconGroup = new THREE.Group()
  const beaconGeo = new THREE.TorusGeometry(0.145, 0.0045, 10, 56)
  const beaconInnerGeo = new THREE.SphereGeometry(0.026, 16, 16)
  const beaconMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#00E5FF'),
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const beaconCoreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#FFFFFF'),
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })

  const beaconRing = new THREE.Mesh(beaconGeo, beaconMat)
  const beaconCore = new THREE.Mesh(beaconInnerGeo, beaconCoreMat)
  beaconGroup.add(beaconRing, beaconCore)
  root.add(beaconGroup)

  // =========================================================================
  // 4. DERİN İÇ KORTEKS HACİM PARILTISI (Beynin Merkezine 3D Dolgunluk Katar)
  // =========================================================================
  const innerGlowGeo = new THREE.IcosahedronGeometry(0.95, 2)
  const innerGlowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    uniforms: {
      uColor: { value: new THREE.Color('#00E5FF') },
      uOpacity: { value: 0.16 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNorm;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNorm = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vNorm;
      varying vec3 vView;
      void main() {
        float rim = pow(clamp(dot(vNorm, vView), 0.0, 1.0), 1.8);
        gl_FragColor = vec4(uColor, rim * uOpacity);
      }
    `,
  })
  const innerGlowMesh = new THREE.Mesh(innerGlowGeo, innerGlowMat)
  innerGlowMesh.scale.set(1.12, 0.88, 1.38)
  root.add(innerGlowMesh)

  // =========================================================================
  // 5. GENİŞLEYEN 3D FRESNEL SİNAPTİK ŞOK DALGASI KABUĞU (1 Draw Call)
  // =========================================================================
  const shockShellGeo = new THREE.IcosahedronGeometry(1, 3)
  const shockShellMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color('#00E5FF') },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNorm;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNorm = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vNorm;
      varying vec3 vView;
      void main() {
        float fresnel = pow(1.0 - abs(dot(vNorm, vView)), 5.8);
        gl_FragColor = vec4(uColor * 1.45, fresnel * uOpacity);
      }
    `,
  })
  const shockShellMesh = new THREE.Mesh(shockShellGeo, shockShellMat)
  shockShellMesh.visible = false
  root.add(shockShellMesh)

  // Durum değişkenleri (sıfır frame-içi allocation)
  const curColor = REGION_COLORS[0].clone()
  const curSecondary = REGION_SECONDARIES[0].clone()
  const curBeaconPos = new THREE.Vector3(...SITE_CONFIG.atlas.regions[0].focusCenter)
  const targetBeaconPos = new THREE.Vector3()
  let shockAge = 99

  const triggerShockwave = (originLocal?: THREE.Vector3) => {
    shockAge = 0
    if (originLocal) {
      pointsMat.uniforms.uShockOrigin.value.copy(originLocal)
    } else {
      pointsMat.uniforms.uShockOrigin.value.copy(curBeaconPos)
    }
  }

  const update = (p: NeuralCortexUpdateParams) => {
    const dt = Math.min(0.05, Math.max(0.001, p.dt))
    const k = 1 - Math.exp(-5.5 * dt)

    const regIdx = Math.max(0, Math.min(SITE_CONFIG.atlas.regions.length - 1, Math.round(p.activeRegion)))
    curColor.lerp(REGION_COLORS[regIdx], k)
    curSecondary.lerp(REGION_SECONDARIES[regIdx], k)

    if (shockAge < 12) {
      shockAge += dt
    }

    const uP = pointsMat.uniforms
    uP.uTime.value = p.timeSec
    uP.uPixelRatio.value = p.pixelRatio
    uP.uMorph.value = p.morphToHalo
    uP.uFocusMix.value = p.focusMix
    uP.uActiveRegion.value = regIdx
    uP.uStimulus.value = p.stimulusRate
    uP.uAudio.value = p.audioLevel
    uP.uMotion.value = p.motionScale
    uP.uPointer.value.copy(p.pointerWorld)
    uP.uPointerActive.value = p.pointerActive
    uP.uShockAge.value = shockAge
    uP.uRegionColor.value.copy(curColor)
    uP.uRegionSecondary.value.copy(curSecondary)
    uP.uHaloAccent.value.copy(p.haloAccent)
    uP.uHaloSecondary.value.copy(p.haloSecondary)

    const uF = fiberMat.uniforms
    uF.uTime.value = p.timeSec
    uF.uMorph.value = p.morphToHalo
    uF.uFocusMix.value = p.focusMix
    uF.uActiveRegion.value = regIdx
    uF.uStimulus.value = p.stimulusRate
    uF.uAudio.value = p.audioLevel
    uF.uMotion.value = p.motionScale
    uF.uShockAge.value = shockAge
    uF.uRegionColor.value.copy(curColor)
    uF.uRegionSecondary.value.copy(curSecondary)

    // Aktif bölge odak halkası yalnızca Atlas odak modunda pürüzsüz belirir
    const fc = SITE_CONFIG.atlas.regions[regIdx].focusCenter
    targetBeaconPos.set(fc[0], fc[1], fc[2])
    curBeaconPos.lerp(targetBeaconPos, k)
    beaconGroup.position.copy(curBeaconPos)

    const beaconVis = p.focusMix * (1 - Math.min(1, p.morphToHalo * 2.5))
    beaconGroup.visible = beaconVis > 0.03
    if (beaconGroup.visible) {
      const pulse = 1 + Math.sin(p.timeSec * 3.2 * p.stimulusRate) * 0.14
      beaconRing.scale.setScalar(pulse)
      beaconRing.rotation.z = p.timeSec * 0.9
      beaconRing.rotation.x = Math.sin(p.timeSec * 0.6) * 0.4
      beaconMat.color.copy(curColor)
      beaconMat.opacity = beaconVis * 0.72
      beaconCoreMat.opacity = beaconVis * 0.92
    }

    // Derin korteks iç parıltısı
    innerGlowMat.uniforms.uColor.value.copy(curColor)
    innerGlowMat.uniforms.uOpacity.value = (0.14 + p.audioLevel * 0.1) * (1 - p.morphToHalo * 0.85)
    innerGlowMesh.visible = p.morphToHalo < 0.92

    // Tıklama / Space şok dalgasında 3D genişleyen keskin lazer enerji halkası
    const shellVis = shockAge < 0.85 && p.morphToHalo < 0.7
    shockShellMesh.visible = shellVis
    if (shellVis) {
      const tShell = shockAge / 0.85
      const easeOut = 1 - Math.pow(1 - tShell, 3)
      shockShellMesh.position.copy(pointsMat.uniforms.uShockOrigin.value)
      shockShellMesh.scale.setScalar(0.22 + easeOut * 2.15)
      shockShellMat.uniforms.uColor.value.copy(curColor)
      shockShellMat.uniforms.uOpacity.value = (1 - tShell) * (1 - tShell) * 0.42
    }
  }

  const dispose = () => {
    pointsGeo.dispose()
    pointsMat.dispose()
    fiberGeo.dispose()
    fiberMat.dispose()
    beaconGeo.dispose()
    beaconInnerGeo.dispose()
    beaconMat.dispose()
    beaconCoreMat.dispose()
    innerGlowGeo.dispose()
    innerGlowMat.dispose()
    shockShellGeo.dispose()
    shockShellMat.dispose()
  }

  return { root, triggerShockwave, update, dispose }
}
