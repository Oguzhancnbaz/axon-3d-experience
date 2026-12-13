import * as THREE from 'three'
import { SITE_CONFIG } from '../content/projectConfig'

export interface NeuralCortexUpdateParams {
  timeSec: number
  dt: number
  pointerWorld: THREE.Vector3
  pointerActive: number
  activeRegion: number
  focusMix: number
  morphToHalo: number
  stimulusRate: number
  audioLevel: number
  motionScale: number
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
 * Yüksek çözünürlüklü 3D kortikal kıvrım (Gyri & Sulci) fonksiyonu:
 * Alan bükülmesi (domain warping) kullanarak insan beyninin kıvrımlı oluk ve
 * sırtlarını yüksek kontrastla şekillendirir; orta kısımda pamuksu bulanıklık yapmaz.
 */
function corticalFold(x: number, y: number, z: number): number {
  const qx = x * 3.3 + Math.sin(y * 4.2 + z * 3.1) * 0.42
  const qy = y * 3.3 + Math.cos(z * 4.5 - x * 3.4) * 0.42
  const qz = z * 3.3 + Math.sin(x * 3.8 + y * 4.1) * 0.42

  const r1 = Math.sin(qx * 2.4 + Math.cos(qz * 1.9)) * Math.cos(qy * 2.2 - Math.sin(qx * 1.6))
  const r2 = Math.sin((qy + qz) * 3.4) * 0.42 + Math.cos((qx - qz) * 3.7) * 0.36
  const wave = (r1 * 0.62 + r2 * 0.38) * 0.5 + 0.5
  // Keskin sırtlar (gyrus -> 1.0) ve derin karanlık oluklar (sulcus -> 0.0)
  const ridge = 1.0 - Math.abs(wave * 2.0 - 1.0)
  return Math.pow(Math.max(0, Math.min(1, ridge)), 1.35)
}

function classifyRegion(x: number, y: number, z: number, isCerebellum: boolean): number {
  if (isCerebellum || z < -0.76) return 4
  if (z > 0.58 && y > -0.34) return 0
  if (y > 0.52 && z >= -0.68 && z <= 0.62) return 2
  if (x >= 0 && y <= 0.42) return 1
  if (x < 0 && y <= 0.42) return 3
  return z >= 0 ? 0 : 2
}

/**
 * 20.000 Keskin Optik Nöron + 460 Yüzey-Saran Akson Fiberi + Lazer Odak Retikülü:
 * - %88 ultra-ince optik nokta nöronlar + %12 parlayan sinaptik kavşak düğümleri:
 *   ortada beyaz patlama yapmadan her kortikal kıvrımı (gyrus/sulcus) kristal keskinliğinde gösterir!
 * - Belirgin orta hat yarığı (sol/sağ yarımküre), Sylvian yarığı, temporal lob çıkıntısı,
 *   yatay çizgili serebellum ve zarif beyin sapı.
 * - Akson fiberleri iç boşluğu düz kesmez; korteks kubbesini organik biçimde sarar + korpus kallozum köprüsü kurar.
 * - Toplam yalnızca 5 draw call!
 */
export function createNeuralCortexRig(): NeuralCortexRig {
  const root = new THREE.Group()
  const rand = mulberry32(20260419)

  const REGION_COLORS = SITE_CONFIG.atlas.regions.map((r) => new THREE.Color(r.accentHex))
  const REGION_SECONDARIES = SITE_CONFIG.atlas.regions.map((r) => new THREE.Color(r.secondaryHex))

  // =========================================================================
  // 1. 20.000 YÜKSEK ÇÖZÜNÜRLÜKLÜ ANATOMİK NÖRON + EĞİMLİ HALKA MORPH
  // =========================================================================
  const COUNT = 20000
  const positions = new Float32Array(COUNT * 3)
  const haloPositions = new Float32Array(COUNT * 3)
  const regions = new Float32Array(COUNT)
  const seeds = new Float32Array(COUNT * 3) // [phase, sizeScale, gyrusFactor]

  const surfaceHubs: Array<{ pos: THREE.Vector3; region: number; hemi: number }> = []
  const tmp = new THREE.Vector3()

  for (let i = 0; i < COUNT; i++) {
    let x = 0
    let y = 0
    let z = 0
    let fold = 0.7
    let isCereb = false
    let hemi = 1

    const roll = rand()

    if (roll < 0.78) {
      // SOL & SAĞ SEREBRAL YARIMKÜRELER (Kortikal kıvrımlı keskin anatomik kabuk)
      hemi = rand() < 0.5 ? -1 : 1
      const u = rand() * Math.PI * 2
      const v = Math.acos(2 * rand() - 1)
      let sx = Math.sin(v) * Math.cos(u)
      let sy = Math.cos(v)
      let sz = Math.sin(v) * Math.sin(u)

      // %88 net dış kortikal kabuk, %12 derin ak madde derinliği (bulanık pamuk merkezi yok!)
      const isShell = rand() < 0.88
      const shell = isShell ? 0.96 + rand() * 0.05 : 0.48 + rand() * 0.44

      // Belirgin longitudinal orta hat yarığı (iki yarımküreyi net ayırır)
      const inward = sx * hemi < 0 ? Math.abs(sx) * 0.24 : Math.abs(sx)
      sx = hemi * (0.115 + inward * 0.92)

      // Gerçekçi insan beyni oranları
      x = sx * 1.15 * shell
      y = sy * 1.02 * shell + 0.14
      z = sz * 1.56 * shell

      // Frontal kutup zarifçe daralır ve öne yuvarlanır
      if (z > 0.32) {
        const ft = (z - 0.32) / 1.26
        x *= 1.0 - ft * 0.27
        y -= ft * ft * 0.16
      }

      // Temporal lob dışbükey kanat çıkıntısı
      if (y < 0.1 && z > -0.52 && z < 0.62) {
        const tempBulge =
          Math.exp(-Math.pow((z - 0.04) * 1.6, 2)) * Math.max(0, 1 - Math.abs(y + 0.22) * 1.85)
        x += hemi * tempBulge * 0.26
        y -= tempBulge * 0.14
      }

      // Yumuşak orbital alt taban (keskin düz çizgi yok)
      if (y < -0.2 && z > 0.14) {
        const floorTarget = -0.3 + (z - 0.14) * 0.17
        if (y < floorTarget) {
          y = floorTarget - (floorTarget - y) * 0.34
        }
      }

      // Oksipital arka kutup konikleşmesi
      if (z < -0.68) {
        const ot = (-0.68 - z) / 0.9
        x *= 1.0 - ot * 0.24
        y += ot * 0.08
      }

      // Derin Sylvian yarığı (temporal lobu frontal/parietalden ayıran imza anatomik oluk)
      const sylvian =
        Math.exp(-Math.pow((y + 0.05 - z * 0.3) * 6.8, 2)) * (z > -0.38 && z < 0.68 ? 1 : 0)
      x -= hemi * sylvian * 0.14
      y -= sylvian * 0.04

      // Yüksek kontrastlı kortikal kıvrımlar (Gyri / Sulci)
      fold = corticalFold(x, y, z)
      if (isShell) {
        // Derin oluklardaki (sulcus) noktaların bir kısmını sırtlara doğru hafifçe çek -> MRI netliği!
        const disp = (fold - 0.45) * 0.165
        tmp.set(x - hemi * 0.14, y - 0.1, z).normalize()
        x += tmp.x * disp
        y += tmp.y * disp
        z += tmp.z * disp
        fold = Math.max(0.08, fold * (1.0 - sylvian * 0.65))
      } else {
        fold *= 0.45
      }
    } else if (roll < 0.915) {
      // SEREBELLUM (Arka-alt iki loblu ince yatay folia çizgili beyincik)
      isCereb = true
      hemi = rand() < 0.5 ? -1 : 1
      const u = rand() * Math.PI * 2
      const v = Math.acos(2 * rand() - 1)
      const shell = 0.84 + rand() * 0.18
      const lx = Math.sin(v) * Math.cos(u)
      const ly = Math.cos(v)
      const lz = Math.sin(v) * Math.sin(u)

      x = hemi * (0.28 + lx * 0.42 * shell)
      y = -0.68 + ly * 0.34 * shell
      z = -0.94 + lz * 0.42 * shell
      const folia = 0.5 + 0.5 * Math.sin(y * 48.0 + Math.abs(x) * 3.5)
      fold = 0.32 + folia * 0.68
      z += (folia - 0.5) * 0.045
    } else if (roll < 0.975) {
      // KORPUS KALLOZUM (İki yarımküre iç kemeri) & ZARİF BEYİN SAPI
      if (rand() < 0.42) {
        const t = (rand() - 0.5) * 2
        const a = t * 1.15
        x = (rand() - 0.5) * 0.36
        y = 0.2 + Math.cos(a) * 0.22 + (rand() - 0.5) * 0.06
        z = Math.sin(a) * 0.6 + (rand() - 0.5) * 0.06
        fold = 0.82
      } else {
        const h = rand()
        const ang = rand() * Math.PI * 2
        const r = (0.22 - h * 0.075) * (0.72 + rand() * 0.28)
        x = Math.cos(ang) * r
        y = -0.38 - h * 0.92
        z = -0.26 - h * 0.2 + Math.sin(ang) * r
        fold = 0.52 + (1 - h) * 0.32
        isCereb = h > 0.35
      }
    } else {
      // İNCE BİYO-ELEKTRİK AURA KIVILCIMLARI
      const u = rand() * Math.PI * 2
      const v = Math.acos(2 * rand() - 1)
      const rad = 1.9 + rand() * 0.78
      x = Math.sin(v) * Math.cos(u) * rad * 1.05
      y = Math.cos(v) * rad * 0.82
      z = Math.sin(v) * Math.sin(u) * rad * 1.18
      fold = 0.22
    }

    const reg = classifyRegion(x, y, z, isCereb)
    const i3 = i * 3
    positions[i3] = x
    positions[i3 + 1] = y
    positions[i3 + 2] = z
    regions[i] = reg

    // %88 ultra-ince pinpoint nöronlar, %12 belirgin sinaptik kavşak düğümü
    const isHubStar = rand() < 0.12
    seeds[i3] = rand() * Math.PI * 2
    seeds[i3 + 1] = isHubStar ? 1.35 + rand() * 0.65 : 0.46 + rand() * 0.44
    seeds[i3 + 2] = fold

    // Kapsül sahnesi için 22° eğimli zarif kozmik halka morph hedefi
    const arm = i % 3
    const hAngle = rand() * Math.PI * 2
    const bandR = 1.65 + Math.pow(rand(), 0.95) * 1.45
    const spiralTwist = (arm / 3) * Math.PI * 2 + bandR * 0.55
    const rx = Math.cos(hAngle + spiralTwist) * bandR
    const rz = Math.sin(hAngle + spiralTwist) * bandR
    const ry = (rand() - 0.5) * 0.2 + Math.sin(hAngle * 2.0) * 0.11
    const tilt = 0.38
    haloPositions[i3] = rx
    haloPositions[i3 + 1] = ry * Math.cos(tilt) - rz * Math.sin(tilt)
    haloPositions[i3 + 2] = ry * Math.sin(tilt) + rz * Math.cos(tilt) - 0.45

    if (roll < 0.91 && fold > 0.58 && surfaceHubs.length < 260 && rand() < 0.022) {
      surfaceHubs.push({ pos: new THREE.Vector3(x, y, z), region: reg, hemi })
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
      varying float vIsHub;

      void main() {
        float phase = aSeed.x;
        float sizeScale = aSeed.y;
        float fold = aSeed.z;

        float m = smoothstep(0.0, 1.0, uMorph);
        float swirlAng = m * (1.0 - m) * 2.8 + m * uTime * 0.14 * uMotion;
        float cs = cos(swirlAng);
        float sn = sin(swirlAng);

        vec3 hPos = aHaloPos;
        hPos.xz = mat2(cs, -sn, sn, cs) * hPos.xz;
        vec3 pos = mix(position, hPos, m);

        // Organik kortikal nefes
        float breath = sin(uTime * 0.9 * uMotion + phase) * 0.013 * (1.0 + uAudio * 0.75);
        vec3 nDir = normalize(pos + vec3(0.0001));
        pos += nDir * breath;

        float isTarget = 1.0 - step(0.4, abs(aRegion - uActiveRegion));
        float focusWeight = mix(1.0, mix(0.22, 1.0, isTarget), uFocusMix * (1.0 - m));

        // Korteksten geçen biyo-elektrik aksiyon potansiyeli dalgası
        float waveCoord = dot(pos, vec3(0.55, 0.35, 0.75)) * 2.5 - uTime * (1.55 * uStimulus) * uMotion;
        float wave = pow(max(0.0, sin(waveCoord + phase * 0.35)), 7.0);

        // 3D küresel sinaptik şok dalgası
        float shockDist = length(pos - uShockOrigin);
        float shockRadius = uShockAge * 3.5;
        float shockRing = exp(-pow((shockDist - shockRadius) * 3.4, 2.0)) * exp(-uShockAge * 1.45);
        pos += nDir * shockRing * 0.14 * (1.0 - m * 0.5);

        // 3D imleç manyetik itme + girdap
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vec3 toPtr = worldPos.xyz - uPointer;
        float ptrDist = length(toPtr);
        float ptrInfluence = smoothstep(1.25, 0.0, ptrDist) * uPointerActive;
        if (ptrInfluence > 0.001) {
          vec3 pushDir = normalize(toPtr + vec3(0.0001));
          vec3 swirl = cross(vec3(0.0, 1.0, 0.0), pushDir);
          worldPos.xyz += (pushDir * 0.2 + swirl * 0.12) * ptrInfluence;
        }

        worldPos.xyz += normalize(worldPos.xyz + vec3(0.0001)) * (isTarget * uFocusMix * 0.045 * (1.0 - m));

        vec4 mvPos = viewMatrix * worldPos;
        gl_Position = projectionMatrix * mvPos;

        float dist = max(1.2, -mvPos.z);
        float spark = clamp(wave * 0.8 + shockRing * 1.4 + ptrInfluence * 0.9 + uAudio * 0.35, 0.0, 1.5);

        // Altın oran yüksek çözünürlüklü optik nöron boyutu: keskin gyri/sulci kabartısı, sıfır beyaz patlama
        float baseSize = (9.4 + fold * 10.2) * sizeScale;
        float boost = 1.0 + spark * 0.52 + isTarget * uFocusMix * 0.2;
        float haloDamp = mix(1.0, 0.4, m);
        gl_PointSize = clamp((baseSize * boost * haloDamp * uPixelRatio) / dist, 1.35, 19.5);

        vHeat = clamp(wave * 0.68 + ptrInfluence * 0.85 + shockRing * 1.15 + uAudio * 0.3, 0.0, 1.0);
        vFocus = focusWeight;
        vFold = fold;
        vMorph = m;
        vSpark = spark;
        vDepth = smoothstep(8.4, 3.6, dist);
        vIsHub = smoothstep(1.05, 1.45, sizeScale);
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
      varying float vIsHub;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;

        // Ultra-keskin optik çekirdek + ince kontrollü hale (pamuksu beyaz yığılma yok!)
        float core = exp(-d * d * 34.0);
        float halo = pow(max(0.0, 1.0 - d * 2.0), 3.4) * (0.36 + vIsHub * 0.34);
        float shape = core * 0.88 + halo;

        // Zengin 3D heykelsi derinlik: arka yüz & oluklar derin gece safiri, ön sırtlar (gyri) keskin vurgu
        vec3 deepSapphire = vec3(0.06, 0.16, 0.44);
        vec3 midCobalt = vec3(0.14, 0.44, 0.86);
        vec3 baseCool = mix(deepSapphire, midCobalt, vDepth * 0.68 + vFold * 0.32);

        vec3 activePrimary = mix(uRegionColor, uHaloAccent, vMorph);
        vec3 activeHot = mix(uRegionSecondary, uHaloSecondary, vMorph);

        vec3 col = mix(baseCool, activePrimary, 0.25 + vFold * 0.65);
        col = mix(col, activeHot, vHeat * 0.72 + vIsHub * 0.22);
        // Yalnızca sinaptik kıvılcım ve düğüm çekirdekleri saf beyaza çıkar
        col = mix(col, vec3(0.95, 0.99, 1.0), core * (0.22 + vSpark * 0.42 + vIsHub * 0.25) * (0.45 + vDepth * 0.55));

        float alpha = shape * (0.24 + vFold * 0.62 + vIsHub * 0.16) * vFocus * (0.36 + vDepth * 0.64);
        alpha *= mix(1.0, 0.24, vMorph);

        gl_FragColor = vec4(col * (0.94 + vSpark * 0.54), clamp(alpha, 0.0, 0.9));
      }
    `,
  })

  const pointsMesh = new THREE.Points(pointsGeo, pointsMat)
  pointsMesh.frustumCulled = false
  root.add(pointsMesh)

  // =========================================================================
  // 2. 440 YÜZEY-SARAN BİYOLÜMİNESANS AKSON FİBERİ (İçten düz kesmez!)
  // =========================================================================
  const linePos: number[] = []
  const lineMeta: number[] = []
  const SEGMENTS_PER_FIBER = 14
  const MAX_FIBERS = 440
  let fiberCount = 0

  const pMid = new THREE.Vector3()
  const pPrev = new THREE.Vector3()
  const pCur = new THREE.Vector3()

  for (let i = 0; i < surfaceHubs.length && fiberCount < MAX_FIBERS; i++) {
    const a = surfaceHubs[i]
    const candidates: Array<{ idx: number; dist: number }> = []
    for (let j = i + 1; j < surfaceHubs.length; j++) {
      const b = surfaceHubs[j]
      const sameHemi = a.hemi === b.hemi
      const d = a.pos.distanceTo(b.pos)
      // Aynı yarımkürede kısa kortikal köprüler; karşı yarımküreye yalnızca korpus kallozum yakınında bağlan
      if ((sameHemi && d > 0.2 && d < 0.88) || (!sameHemi && d < 0.65 && Math.abs(a.pos.x) < 0.45)) {
        candidates.push({ idx: j, dist: d })
      }
    }
    candidates.sort((c1, c2) => c1.dist - c2.dist)
    const take = Math.min(3, candidates.length)

    for (let k = 0; k < take && fiberCount < MAX_FIBERS; k++) {
      const b = surfaceHubs[candidates[k].idx]
      const fSeed = rand() * 10.0

      // Eğri orta noktası beyin yüzeyinin eğrilik yarıçapını koruyarak dışarı kavislenir
      pMid.copy(a.pos).add(b.pos).multiplyScalar(0.5)
      const avgRad = (a.pos.length() + b.pos.length()) * 0.5
      if (pMid.length() > 0.05) {
        pMid.setLength(avgRad * (1.03 + rand() * 0.06))
      }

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
        p += normalize(p + vec3(0.0001)) * sin(uTime * 1.1 * uMotion + vSeed) * 0.008;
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
        float vis = 1.0 - smoothstep(0.0, 0.5, uMorph);
        if (vis < 0.01) discard;

        float speed = (0.45 + fract(vSeed) * 0.42) * uStimulus * uMotion;
        float head = fract(uTime * speed + vSeed * 0.37);
        float dPulse = abs(vAlong - head);
        dPulse = min(dPulse, 1.0 - dPulse);
        float pulse = exp(-dPulse * dPulse * 115.0);

        float isTarget = 1.0 - step(0.4, abs(vRegion - uActiveRegion));
        float focus = mix(1.0, mix(0.16, 1.25, isTarget), uFocusMix);
        float shockBoost = exp(-uShockAge * 1.8) * 0.7;

        vec3 col = mix(vec3(0.11, 0.32, 0.72), uRegionColor, 0.42 + pulse * 0.58);
        col = mix(col, uRegionSecondary * 1.3, pulse * 0.65);

        float alpha = (0.026 + pulse * (0.62 + uAudio * 0.35) + shockBoost * 0.22) * focus * vis;
        gl_FragColor = vec4(col * (0.95 + pulse * 0.65), clamp(alpha, 0.0, 0.85));
      }
    `,
  })

  const fiberLines = new THREE.LineSegments(fiberGeo, fiberMat)
  root.add(fiberLines)

  // =========================================================================
  // 3. AKTİF LOB OPTİK LAZER ODAK HALKASI
  // =========================================================================
  const beaconGroup = new THREE.Group()
  const beaconGeo = new THREE.TorusGeometry(0.135, 0.004, 10, 56)
  const beaconInnerGeo = new THREE.SphereGeometry(0.024, 16, 16)
  const beaconMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#00E5FF'),
    transparent: true,
    opacity: 0.72,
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
  // 4. KONTROLLÜ DERİN KORTEKS İÇ PARILTISI (Bulanıklık yapmadan 3D dolgunluk)
  // =========================================================================
  const innerGlowGeo = new THREE.IcosahedronGeometry(0.9, 2)
  const innerGlowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    uniforms: {
      uColor: { value: new THREE.Color('#00E5FF') },
      uOpacity: { value: 0.09 },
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
        float rim = pow(clamp(dot(vNorm, vView), 0.0, 1.0), 2.2);
        gl_FragColor = vec4(uColor, rim * uOpacity);
      }
    `,
  })
  const innerGlowMesh = new THREE.Mesh(innerGlowGeo, innerGlowMat)
  innerGlowMesh.scale.set(1.08, 0.85, 1.32)
  root.add(innerGlowMesh)

  // =========================================================================
  // 5. KESKİN LAZER FRESNEL ŞOK HALKASI (1 Draw Call)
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
        float fresnel = pow(1.0 - abs(dot(vNorm, vView)), 6.2);
        gl_FragColor = vec4(uColor * 1.4, fresnel * uOpacity);
      }
    `,
  })
  const shockShellMesh = new THREE.Mesh(shockShellGeo, shockShellMat)
  shockShellMesh.visible = false
  root.add(shockShellMesh)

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

    if (shockAge < 12) shockAge += dt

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

    const fc = SITE_CONFIG.atlas.regions[regIdx].focusCenter
    targetBeaconPos.set(fc[0], fc[1], fc[2])
    curBeaconPos.lerp(targetBeaconPos, k)
    beaconGroup.position.copy(curBeaconPos)

    const beaconVis = p.focusMix * (1 - Math.min(1, p.morphToHalo * 2.5))
    beaconGroup.visible = beaconVis > 0.03
    if (beaconGroup.visible) {
      const pulse = 1 + Math.sin(p.timeSec * 3.2 * p.stimulusRate) * 0.12
      beaconRing.scale.setScalar(pulse)
      beaconRing.rotation.z = p.timeSec * 0.9
      beaconRing.rotation.x = Math.sin(p.timeSec * 0.6) * 0.4
      beaconMat.color.copy(curColor)
      beaconMat.opacity = beaconVis * 0.68
      beaconCoreMat.opacity = beaconVis * 0.9
    }

    innerGlowMat.uniforms.uColor.value.copy(curColor)
    innerGlowMat.uniforms.uOpacity.value = (0.085 + p.audioLevel * 0.06) * (1 - p.morphToHalo * 0.85)
    innerGlowMesh.visible = p.morphToHalo < 0.92

    // Tıklama şok dalgası artık doğrudan 20.000 nöronun ve aksonların kendi içinden yayılır (yapay baloncuk kabuğu yok)
    shockShellMesh.visible = false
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
