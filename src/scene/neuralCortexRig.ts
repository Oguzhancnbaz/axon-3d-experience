import * as THREE from 'three'
import { SITE_CONFIG } from '../content/projectConfig'
import { buildFinaleSymbolClouds } from './symbolPointClouds'
import type { FinaleSymbol } from './symbolPointClouds'

export interface NeuralCortexUpdateParams {
  timeSec: number
  dt: number
  pointerWorld: THREE.Vector3
  pointerActive: number
  activeRegion: number
  /** 0: Faz I (gamma), 1: Faz II (theta), 2: Onarım (delta) -> eliptik şekil armonisi */
  capsulePhaseIdx?: number
  focusMix: number
  morphToHalo: number
  haloDisperse: number
  /** Igloo tarzı 3D noktasal sembol hedefi ('brain' | 'question' | 'x' | 'instagram') */
  finaleSymbol: FinaleSymbol
  /** 0..1: Finale sembolünün ne kadar devrede olduğu (Hero/Atlas'ta 0 -> her zaman 3D Beyin) */
  finaleSymbolMix: number
  accentColor: THREE.Color
  stimulusRate: number
  motionScale: number
  pixelRatio: number
}

interface EllipticalOrbitPreset {
  tiltA: [number, number]
  eccA: [number, number]
  tiltB: [number, number]
  eccB: [number, number]
  waveAmp: number
  waveFreq: number
}

// 5 Kortikal Bölge İçin Özgün 3D Eliptik Yörünge Formları
const REGION_ORBIT_SHAPES: ReadonlyArray<EllipticalOrbitPreset> = [
  // 0: Prefrontal — keskin diyagonal altın oran elipsi
  { tiltA: [0.32, -0.18], eccA: [1.38, 0.8], tiltB: [-0.26, 0.16], eccB: [1.14, 0.94], waveAmp: 0.08, waveFreq: 2.0 },
  // 1: Hipokampus — dalgalı bellek eyeri elipsi
  { tiltA: [0.46, 0.24], eccA: [1.22, 1.1], tiltB: [-0.32, -0.22], eccB: [1.36, 0.84], waveAmp: 0.24, waveFreq: 3.0 },
  // 2: Parietal — yüksek kubbeli dikey meridyen elipsi
  { tiltA: [0.64, -0.06], eccA: [1.04, 1.34], tiltB: [0.14, 0.3], eccB: [1.38, 0.88], waveAmp: 0.14, waveFreq: 2.0 },
  // 3: Limbik — ters eğimli sakin çanak elipsi
  { tiltA: [-0.4, 0.28], eccA: [1.34, 0.9], tiltB: [0.28, -0.24], eccB: [1.16, 1.06], waveAmp: 0.18, waveFreq: 2.0 },
  // 4: Serebellum — derin armonik çapraz denge elipsi
  { tiltA: [0.2, 0.44], eccA: [1.46, 0.74], tiltB: [-0.46, -0.16], eccB: [1.06, 1.24], waveAmp: 0.26, waveFreq: 4.0 },
]

// 3 Kapsül Fazı (Faz I / Faz II / Onarım) için ek eliptik modülasyon
const PHASE_ORBIT_MODS: ReadonlyArray<{
  dTiltA: [number, number]
  mEccA: [number, number]
  dTiltB: [number, number]
  dWave: number
}> = [
  { dTiltA: [0, 0], mEccA: [1.0, 1.0], dTiltB: [0, 0], dWave: 0 },
  { dTiltA: [0.22, 0.28], mEccA: [0.92, 1.18], dTiltB: [-0.18, 0.22], dWave: 0.14 },
  { dTiltA: [-0.38, 0.22], mEccA: [1.12, 0.84], dTiltB: [0.28, -0.16], dWave: 0.06 },
]

export interface NeuralCortexRig {
  root: THREE.Group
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

function corticalFold(x: number, y: number, z: number): number {
  const qx = x * 3.3 + Math.sin(y * 4.2 + z * 3.1) * 0.42
  const qy = y * 3.3 + Math.cos(z * 4.5 - x * 3.4) * 0.42
  const qz = z * 3.3 + Math.sin(x * 3.8 + y * 4.1) * 0.42

  const r1 = Math.sin(qx * 2.4 + Math.cos(qz * 1.9)) * Math.cos(qy * 2.2 - Math.sin(qx * 1.6))
  const r2 = Math.sin((qy + qz) * 3.4) * 0.42 + Math.cos((qx - qz) * 3.7) * 0.36
  const wave = (r1 * 0.62 + r2 * 0.38) * 0.5 + 0.5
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
 * 20.000 Platin-Grafit Nöronlu 3D Anatomik Beyin -> Kepler Hızlı 3D Logaritmik Sarmal Galaksi +
 * 3 İç İçe Işıklı Elips Yörünge Rayı:
 * - Beyin çözüldüğünde parçacıklar rastgele bulut olmak yerine 2 net logaritmik sarmal kola +
 *   1 keskin iç Kepler halkasına yerleşir (iç halkalar dış halkalardan daha hızlı döner!).
 * - Ek 1 draw call ile 3 adet jilet inceliğinde parlayan 3D elips yörünge rayı ve üstünde
 *   akan kuyruklu yıldız ışık darbeleri kapsülü astronomik zarafetle sarar.
 * - Toplam yalnızca 5 draw call!
 */
export function createNeuralCortexRig(): NeuralCortexRig {
  const root = new THREE.Group()
  const rand = mulberry32(20260419)

  const COUNT = 20000
  const positions = new Float32Array(COUNT * 3)
  /** [radius, baseAngle, keplerSpeed] — GPU'da gerçek elips yörünge + diferansiyel Kepler dönüşü! */
  const orbitSpec = new Float32Array(COUNT * 3)
  /** [tiltYOffset, armAccentWeight, ringPlaneId] */
  const orbitExtra = new Float32Array(COUNT * 3)
  const regions = new Float32Array(COUNT)
  const seeds = new Float32Array(COUNT * 3)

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
      hemi = rand() < 0.5 ? -1 : 1
      const u = rand() * Math.PI * 2
      const v = Math.acos(2 * rand() - 1)
      let sx = Math.sin(v) * Math.cos(u)
      let sy = Math.cos(v)
      let sz = Math.sin(v) * Math.sin(u)

      const isShell = rand() < 0.88
      const shell = isShell ? 0.96 + rand() * 0.05 : 0.48 + rand() * 0.44

      const inward = sx * hemi < 0 ? Math.abs(sx) * 0.24 : Math.abs(sx)
      sx = hemi * (0.115 + inward * 0.92)

      x = sx * 1.15 * shell
      y = sy * 1.02 * shell + 0.14
      z = sz * 1.56 * shell

      if (z > 0.32) {
        const ft = (z - 0.32) / 1.26
        x *= 1.0 - ft * 0.27
        y -= ft * ft * 0.16
      }

      if (y < 0.1 && z > -0.52 && z < 0.62) {
        const tempBulge =
          Math.exp(-Math.pow((z - 0.04) * 1.6, 2)) * Math.max(0, 1 - Math.abs(y + 0.22) * 1.85)
        x += hemi * tempBulge * 0.26
        y -= tempBulge * 0.14
      }

      if (y < -0.2 && z > 0.14) {
        const floorTarget = -0.3 + (z - 0.14) * 0.17
        if (y < floorTarget) {
          y = floorTarget - (floorTarget - y) * 0.34
        }
      }

      if (z < -0.68) {
        const ot = (-0.68 - z) / 0.9
        x *= 1.0 - ot * 0.24
        y += ot * 0.08
      }

      const sylvian =
        Math.exp(-Math.pow((y + 0.05 - z * 0.3) * 6.8, 2)) * (z > -0.38 && z < 0.68 ? 1 : 0)
      x -= hemi * sylvian * 0.14
      y -= sylvian * 0.04

      fold = corticalFold(x, y, z)
      if (isShell) {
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
      const u = rand() * Math.PI * 2
      const v = Math.acos(2 * rand() - 1)
      const rad = 1.9 + rand() * 0.72
      x = Math.sin(v) * Math.cos(u) * rad * 1.05
      y = Math.cos(v) * rad * 0.82
      z = Math.sin(v) * Math.sin(u) * rad * 1.18
      fold = 0.2
    }

    const reg = classifyRegion(x, y, z, isCereb)
    const i3 = i * 3
    positions[i3] = x
    positions[i3 + 1] = y
    positions[i3 + 2] = z
    regions[i] = reg

    const isHubStar = rand() < 0.11
    seeds[i3] = rand() * Math.PI * 2
    seeds[i3 + 1] = isHubStar ? 1.32 + rand() * 0.58 : 0.46 + rand() * 0.44
    seeds[i3 + 2] = fold

    // =========================================================================
    // BÖLGE VE FAZA GÖRE ŞEKİL DEĞİŞTİREN 2-KATMANLI MİMARİ ELİPTİK AKIM + BOKEH
    // =========================================================================
    const layerRoll = rand()
    if (layerRoll < 0.68) {
      // %68: Birincil heykelsi eliptik ipek bandı (seçilen bölge/faza göre canlı şekillenir)
      const s = Math.pow(rand(), 0.8)
      const r = 1.42 + s * 1.9
      const arm = i % 2
      const spread = (rand() - 0.5 + (rand() - 0.5)) * (0.28 + s * 0.36)
      const spiralAng = arm * Math.PI + s * 3.4 + spread
      const keplerSpeed = 0.095 / Math.pow(r, 0.66)
      const vertOffset = (rand() - 0.5) * (0.075 + s * 0.11)
      orbitSpec[i3] = r
      orbitSpec[i3 + 1] = spiralAng
      orbitSpec[i3 + 2] = keplerSpeed
      orbitExtra[i3] = vertOffset
      orbitExtra[i3 + 1] = Math.exp(-spread * spread * 8.0) * (1.0 - s * 0.4)
      orbitExtra[i3 + 2] = 0 // Birincil elips düzlemi (uTiltA / uEccA)
    } else if (layerRoll < 0.90) {
      // %22: İkincil ince armonik karşı-elips yayı (seçilen bölge/faza göre farklı eğimde açılır)
      const r = 1.72 + (rand() - 0.5) * 0.24
      const ang = rand() * Math.PI * 2
      orbitSpec[i3] = r
      orbitSpec[i3 + 1] = ang
      orbitSpec[i3 + 2] = -0.068
      orbitExtra[i3] = (rand() - 0.5) * 0.055
      orbitExtra[i3 + 1] = 0.62
      orbitExtra[i3 + 2] = 1 // İkincil armonik elips (uTiltB / uEccB)
    } else {
      // %10: Sessiz derin uzay bokeh parçacıkları
      const r = 1.85 + rand() * 2.1
      const ang = rand() * Math.PI * 2
      orbitSpec[i3] = r
      orbitSpec[i3 + 1] = ang
      orbitSpec[i3 + 2] = 0.028
      orbitExtra[i3] = (rand() - 0.5) * 2.3
      orbitExtra[i3 + 1] = 0.22
      orbitExtra[i3 + 2] = 2 // Derin bokeh alanı
    }

    if (roll < 0.91 && fold > 0.58 && surfaceHubs.length < 260 && rand() < 0.022) {
      surfaceHubs.push({ pos: new THREE.Vector3(x, y, z), region: reg, hemi })
    }
  }

  const symClouds = buildFinaleSymbolClouds(COUNT)

  const pointsGeo = new THREE.BufferGeometry()
  pointsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  pointsGeo.setAttribute('aSymQuestion', new THREE.BufferAttribute(symClouds.question, 3))
  pointsGeo.setAttribute('aSymX', new THREE.BufferAttribute(symClouds.x, 3))
  pointsGeo.setAttribute('aSymInsta', new THREE.BufferAttribute(symClouds.instagram, 3))
  pointsGeo.setAttribute('aOrbitSpec', new THREE.BufferAttribute(orbitSpec, 3))
  pointsGeo.setAttribute('aOrbitExtra', new THREE.BufferAttribute(orbitExtra, 3))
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
      uDisperse: { value: 0 },
      uFocusMix: { value: 0 },
      uActiveRegion: { value: 0 },
      uWBrain: { value: 1.0 },
      uWQuestion: { value: 0.0 },
      uWX: { value: 0.0 },
      uWInsta: { value: 0.0 },
      uAccent: { value: new THREE.Color('#89B8A0') },
      uStimulus: { value: 1.0 },
      uMotion: { value: 1.0 },
      uPointer: { value: new THREE.Vector3(0, 0, 10) },
      uPointerActive: { value: 0 },
      uTiltA: { value: new THREE.Vector2(0.32, -0.18) },
      uEccA: { value: new THREE.Vector2(1.38, 0.8) },
      uTiltB: { value: new THREE.Vector2(-0.26, 0.16) },
      uEccB: { value: new THREE.Vector2(1.14, 0.94) },
      uWaveAmp: { value: 0.08 },
      uWaveFreq: { value: 2.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSymQuestion;
      attribute vec3 aSymX;
      attribute vec3 aSymInsta;
      attribute vec3 aOrbitSpec;
      attribute vec3 aOrbitExtra;
      attribute float aRegion;
      attribute vec3 aSeed;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uMorph;
      uniform float uDisperse;
      uniform float uFocusMix;
      uniform float uActiveRegion;
      uniform float uWBrain;
      uniform float uWQuestion;
      uniform float uWX;
      uniform float uWInsta;
      uniform float uStimulus;
      uniform float uMotion;
      uniform vec3 uPointer;
      uniform float uPointerActive;
      uniform vec2 uTiltA;
      uniform vec2 uEccA;
      uniform vec2 uTiltB;
      uniform vec2 uEccB;
      uniform float uWaveAmp;
      uniform float uWaveFreq;

      varying float vVolt;
      varying float vFocus;
      varying float vFold;
      varying float vMorph;
      varying float vDepth;
      varying float vIsHub;
      varying float vArmCore;

      vec3 rotateX(vec3 v, float a) {
        float c = cos(a), s = sin(a);
        return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c);
      }

      vec3 rotateZ(vec3 v, float a) {
        float c = cos(a), s = sin(a);
        return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z);
      }

      void main() {
        float phase = aSeed.x;
        float sizeScale = aSeed.y;
        float fold = aSeed.z;

        float m = smoothstep(0.0, 1.0, uMorph);

        // Gerçek zamanlı Kepler diferansiyel elips yörünge konumu!
        float orbR = aOrbitSpec.x * (1.0 + uDisperse * 1.45);
        float orbAng = aOrbitSpec.y + uTime * aOrbitSpec.z * uMotion;
        float orbY = aOrbitExtra.x;
        float planeId = aOrbitExtra.z;

        vec3 orbPos;
        if (planeId < 0.5) {
          // Birincil bölge/faz duyarlı heykelsi eliptik ipek dalgası
          float silkWave = sin(orbAng * uWaveFreq + orbR * 1.25 - uTime * 0.28 * uMotion) * uWaveAmp;
          vec3 flatE = vec3(cos(orbAng) * orbR * uEccA.x, orbY + silkWave, sin(orbAng) * orbR * uEccA.y);
          orbPos = rotateZ(rotateX(flatE, uTiltA.x), uTiltA.y);
        } else if (planeId < 1.5) {
          // İkincil ince armonik karşı-elips yayı (seçilen bölge/faza göre canlı eğilir)
          float subWave = cos(orbAng * uWaveFreq - uTime * 0.22 * uMotion) * (uWaveAmp * 0.65);
          vec3 flatE = vec3(cos(orbAng) * orbR * uEccB.x, orbY + subWave, sin(orbAng) * orbR * uEccB.y);
          orbPos = rotateZ(rotateX(flatE, uTiltB.x), uTiltB.y);
        } else {
          // Sessiz derin uzay bokeh parçacıkları
          orbPos = vec3(
            cos(orbAng) * orbR,
            orbY + sin(uTime * 0.22 * uMotion + phase) * 0.08,
            sin(orbAng) * orbR
          );
        }

        // Igloo tarzı 4 hedefli 3D noktasal heykel dönüşümü (Beyin <-> ? <-> 𝕏 <-> Instagram)
        vec3 symPos =
          position * uWBrain +
          aSymQuestion * uWQuestion +
          aSymX * uWX +
          aSymInsta * uWInsta;

        float symbolActive = clamp(1.0 - uWBrain, 0.0, 1.0);
        float maxW = max(max(uWBrain, uWQuestion), max(uWX, uWInsta));
        float transitionChaos = clamp((1.0 - maxW) * 1.9, 0.0, 1.0);
        if (transitionChaos > 0.002) {
          float swAng = transitionChaos * (1.75 + sin(phase * 3.1) * 0.65);
          float sc = cos(swAng), ss = sin(swAng);
          symPos.xz = mat2(sc, -ss, ss, sc) * symPos.xz;
          symPos += vec3(
            sin(phase * 4.7 + uTime * 2.0),
            cos(phase * 3.9 - uTime * 1.7),
            sin(phase * 5.3 + uTime * 1.5)
          ) * (0.26 * transitionChaos);
        }

        // Beyinden elipse geçerken sakin sinematik 3D girdap ara bükülmesi
        float vortexTwist = m * (1.0 - m) * 1.85;
        float vc = cos(vortexTwist), vs = sin(vortexTwist);
        vec3 bPos = symPos;
        bPos.xz = mat2(vc, -vs, vs, vc) * bPos.xz;

        vec3 pos = mix(bPos, orbPos, m);

        float breath = sin(uTime * 0.45 * uMotion + phase) * mix(0.011, 0.0055, symbolActive);
        vec3 nDir = normalize(pos + vec3(0.0001));
        pos += nDir * breath;

        float isTarget = 1.0 - step(0.4, abs(aRegion - uActiveRegion));
        float focusWeight = mix(1.0, mix(0.24, 1.0, isTarget), uFocusMix * (1.0 - m));

        float waveCoord = dot(pos, vec3(0.55, 0.35, 0.75)) * 2.4 - uTime * (0.85 * uStimulus) * uMotion;
        float wSin = max(0.0001, sin(waveCoord + phase * 0.35));
        float wave = pow(wSin, 8.0);

        // Elips yörünge boyunca sakin akan Kepler ışık dalgası
        float oSin = max(0.0001, sin(orbAng * 2.0 - uTime * 0.65 * uMotion));
        float orbitWave = pow(oSin, 6.0);

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vec3 toPtr = worldPos.xyz - uPointer;
        float ptrDist = length(toPtr);
        float ptrGlow = smoothstep(1.1, 0.0, ptrDist) * uPointerActive;
        if (ptrGlow > 0.001) {
          worldPos.xyz += normalize(toPtr + vec3(0.0001)) * (0.09 * ptrGlow);
        }

        worldPos.xyz += normalize(worldPos.xyz + vec3(0.0001)) * (isTarget * uFocusMix * 0.04 * (1.0 - m));

        vec4 mvPos = viewMatrix * worldPos;
        gl_Position = projectionMatrix * mvPos;

        float dist = max(1.2, -mvPos.z);
        float voltEnergy = clamp(
          mix(
            wave * 0.75 + isTarget * uFocusMix * 0.85 + symbolActive * 0.42 + transitionChaos * 0.35,
            orbitWave * 0.85 + aOrbitExtra.y * 0.45,
            m
          ) + ptrGlow * 0.5,
          0.0,
          1.0
        );

        float brainPointSize = (9.0 + fold * 9.8) * sizeScale;
        float symbolPointSize = (8.8 + sizeScale * 3.2);
        float baseSize = mix(brainPointSize, symbolPointSize, symbolActive);
        float boost = 1.0 + mix(wave * 0.35, orbitWave * 0.45, m) + isTarget * uFocusMix * 0.18 + transitionChaos * 0.16;
        float haloDamp = mix(1.0, 0.56 + aOrbitExtra.y * 0.16, m) * (1.0 - uDisperse * 0.5);
        gl_PointSize = clamp((baseSize * boost * haloDamp * uPixelRatio) / dist, 1.3, 18.5);

        vVolt = voltEnergy;
        vFocus = focusWeight;
        vFold = fold;
        vMorph = m;
        vDepth = smoothstep(8.6, 3.4, dist);
        vIsHub = smoothstep(1.05, 1.42, sizeScale);
        vArmCore = aOrbitExtra.y;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uAccent;
      uniform float uDisperse;
      varying float vVolt;
      varying float vFocus;
      varying float vFold;
      varying float vMorph;
      varying float vDepth;
      varying float vIsHub;
      varying float vArmCore;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;

        float core = exp(-d * d * 34.0);
        float halo = pow(max(0.0001, 1.0 - d * 2.0), 3.4) * (0.34 + vIsHub * 0.3);
        float shape = core * 0.9 + halo;

        vec3 deepGraphite = vec3(0.20, 0.23, 0.26);
        vec3 platinumRidge = vec3(0.86, 0.89, 0.91);

        vec3 mono = mix(deepGraphite, platinumRidge, vDepth * 0.62 + vFold * 0.38);
        float accentMix = mix(
          vVolt * (0.36 + vFold * 0.54 + vIsHub * 0.18),
          clamp(vVolt * 0.68 + vArmCore * 0.32, 0.0, 1.0),
          vMorph
        );
        vec3 col = mix(mono, uAccent, clamp(accentMix, 0.0, 0.95));
        col = mix(col, vec3(0.98, 1.0, 0.98), core * (0.3 + vIsHub * 0.28) * (0.5 + vDepth * 0.5));

        float brainAlpha = (0.22 + vFold * 0.58 + vIsHub * 0.14) * vFocus;
        float orbitAlpha = (0.12 + vArmCore * 0.34 + vIsHub * 0.14);
        float alpha = shape * mix(brainAlpha, orbitAlpha, vMorph) * (0.34 + vDepth * 0.66) * (1.0 - uDisperse);

        gl_FragColor = vec4(col * (0.94 + vVolt * 0.38), clamp(alpha, 0.0, 0.92));
      }
    `,
  })

  const pointsMesh = new THREE.Points(pointsGeo, pointsMat)
  pointsMesh.frustumCulled = false
  pointsMesh.renderOrder = 5
  root.add(pointsMesh)

  // =========================================================================
  // 2. 440 YÜZEY-SARAN İNCE AKSON FİBERİ (Beyin modunda)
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
      if ((sameHemi && d > 0.2 && d < 0.88) || (!sameHemi && d < 0.65 && Math.abs(a.pos.x) < 0.45)) {
        candidates.push({ idx: j, dist: d })
      }
    }
    candidates.sort((c1, c2) => c1.dist - c2.dist)
    const take = Math.min(3, candidates.length)

    for (let k = 0; k < take && fiberCount < MAX_FIBERS; k++) {
      const b = surfaceHubs[candidates[k].idx]
      const fSeed = rand() * 10.0

      pMid.copy(a.pos).add(b.pos).multiplyScalar(0.5)
      const avgRad = (a.pos.length() + b.pos.length()) * 0.5
      if (pMid.length() > 0.05) pMid.setLength(avgRad * (1.03 + rand() * 0.06))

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
      uAccent: { value: new THREE.Color('#89B8A0') },
      uStimulus: { value: 1.0 },
      uMotion: { value: 1.0 },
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
        p += normalize(p + vec3(0.0001)) * sin(uTime * 0.9 * uMotion + vSeed) * 0.007;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uMorph;
      uniform float uFocusMix;
      uniform float uActiveRegion;
      uniform vec3 uAccent;
      uniform float uStimulus;
      uniform float uMotion;

      varying float vAlong;
      varying float vRegion;
      varying float vSeed;

      void main() {
        float vis = 1.0 - smoothstep(0.0, 0.45, uMorph);
        if (vis < 0.01) discard;

        float speed = (0.38 + fract(vSeed) * 0.36) * uStimulus * uMotion;
        float head = fract(uTime * speed + vSeed * 0.37);
        float dPulse = abs(vAlong - head);
        dPulse = min(dPulse, 1.0 - dPulse);
        float pulse = exp(-dPulse * dPulse * 125.0);

        float isTarget = 1.0 - step(0.4, abs(vRegion - uActiveRegion));
        float focus = mix(1.0, mix(0.18, 1.25, isTarget), uFocusMix);

        vec3 silverLine = vec3(0.58, 0.62, 0.66);
        vec3 col = mix(silverLine, uAccent, clamp(pulse * 0.85 + isTarget * uFocusMix * 0.55, 0.0, 1.0));

        float alpha = (0.024 + pulse * 0.52) * focus * vis;
        gl_FragColor = vec4(col * (0.9 + pulse * 0.5), clamp(alpha, 0.0, 0.78));
      }
    `,
  })

  const fiberLines = new THREE.LineSegments(fiberGeo, fiberMat)
  root.add(fiberLines)

  // =========================================================================
  // 3. BÖLGE VE FAZA GÖRE CANLI BÜKÜLEN 2 İNCE MİMARİ ELİPS KONTUR HATTI (1 Draw Call)
  // =========================================================================
  const orbitTracksPos: number[] = []
  const orbitTracksMeta: number[] = [] // [uAlong01, ringIndex (0=A, 1=B), radius]
  const TRACK_RINGS = [
    { radius: 1.76, ringIdx: 0 },
    { radius: 1.72, ringIdx: 1 },
  ]
  const TRACK_SEGS = 128

  TRACK_RINGS.forEach((tr) => {
    for (let s = 0; s < TRACK_SEGS; s++) {
      const u0 = s / TRACK_SEGS
      const u1 = (s + 1) / TRACK_SEGS
      const a0 = u0 * Math.PI * 2
      const a1 = u1 * Math.PI * 2
      orbitTracksPos.push(Math.cos(a0), 0, Math.sin(a0), Math.cos(a1), 0, Math.sin(a1))
      orbitTracksMeta.push(u0, tr.ringIdx, tr.radius, u1, tr.ringIdx, tr.radius)
    }
  })

  const trackGeo = new THREE.BufferGeometry()
  trackGeo.setAttribute('position', new THREE.Float32BufferAttribute(orbitTracksPos, 3))
  trackGeo.setAttribute('aTrackMeta', new THREE.Float32BufferAttribute(orbitTracksMeta, 3))

  const trackMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uMorph: { value: 0 },
      uDisperse: { value: 0 },
      uMotion: { value: 1.0 },
      uAccent: { value: new THREE.Color('#89B8A0') },
      uTiltA: { value: new THREE.Vector2(0.32, -0.18) },
      uEccA: { value: new THREE.Vector2(1.38, 0.8) },
      uTiltB: { value: new THREE.Vector2(-0.26, 0.16) },
      uEccB: { value: new THREE.Vector2(1.14, 0.94) },
      uWaveAmp: { value: 0.08 },
      uWaveFreq: { value: 2.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aTrackMeta;
      uniform float uTime;
      uniform float uMorph;
      uniform float uDisperse;
      uniform float uMotion;
      uniform vec2 uTiltA;
      uniform vec2 uEccA;
      uniform vec2 uTiltB;
      uniform vec2 uEccB;
      uniform float uWaveAmp;
      uniform float uWaveFreq;
      varying float vAlong;
      varying float vRingIdx;
      varying float vSpeed;

      vec3 tRotX(vec3 v, float a) {
        float c = cos(a), s = sin(a);
        return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c);
      }
      vec3 tRotZ(vec3 v, float a) {
        float c = cos(a), s = sin(a);
        return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z);
      }

      void main() {
        vAlong = aTrackMeta.x;
        vRingIdx = aTrackMeta.y;
        float r = aTrackMeta.z;
        float ang = vAlong * 6.2831853;
        vSpeed = vRingIdx < 0.5 ? 0.042 : -0.034;

        vec3 p;
        if (vRingIdx < 0.5) {
          float w = sin(ang * uWaveFreq + r * 1.25 - uTime * 0.28 * uMotion) * uWaveAmp;
          vec3 flatP = vec3(position.x * r * uEccA.x, w, position.z * r * uEccA.y);
          p = tRotZ(tRotX(flatP, uTiltA.x), uTiltA.y);
        } else {
          float w = cos(ang * uWaveFreq - uTime * 0.22 * uMotion) * (uWaveAmp * 0.65);
          vec3 flatP = vec3(position.x * r * uEccB.x, w, position.z * r * uEccB.y);
          p = tRotZ(tRotX(flatP, uTiltB.x), uTiltB.y);
        }

        float sc = (0.72 + smoothstep(0.15, 1.0, uMorph) * 0.28) * (1.0 + uDisperse * 1.35);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p * sc, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uMorph;
      uniform float uDisperse;
      uniform float uMotion;
      uniform vec3 uAccent;

      varying float vAlong;
      varying float vRingIdx;
      varying float vSpeed;

      void main() {
        float vis = smoothstep(0.28, 0.85, uMorph) * (1.0 - uDisperse);
        if (vis < 0.01) discard;

        // Her elips rayı üstünde zarif kuyruklu yıldız gibi süzülen 2 parlak ışık darbesi
        float head1 = fract(uTime * vSpeed * uMotion + vRingIdx * 0.33);
        float head2 = fract(head1 + 0.5);

        float d1 = fract(head1 - vAlong);
        float tail1 = exp(-d1 * 11.0) * smoothstep(0.0, 0.012, d1);
        float d2 = fract(head2 - vAlong);
        float tail2 = exp(-d2 * 14.0) * smoothstep(0.0, 0.012, d2) * 0.65;

        float comet = max(tail1, tail2);
        vec3 baseLine = vec3(0.56, 0.55, 0.50);
        vec3 col = mix(baseLine, mix(uAccent, vec3(0.86, 0.78, 0.62), 0.55), comet);

        float alpha = (0.04 + comet * 0.22) * vis;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.30));
      }
    `,
  })

  const orbitTracks = new THREE.LineSegments(trackGeo, trackMat)
  orbitTracks.renderOrder = 5
  root.add(orbitTracks)

  // =========================================================================
  // 4. AKTİF LOB LAZER ODAK RETİKÜLÜ & İÇ DERİNLİK GÖLGESİ
  // =========================================================================
  const beaconGroup = new THREE.Group()
  const beaconGeo = new THREE.TorusGeometry(0.13, 0.0038, 10, 56)
  const beaconInnerGeo = new THREE.SphereGeometry(0.022, 16, 16)
  const beaconMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#89B8A0'),
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const beaconCoreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#F4F5F2'),
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })

  const beaconRing = new THREE.Mesh(beaconGeo, beaconMat)
  const beaconCore = new THREE.Mesh(beaconInnerGeo, beaconCoreMat)
  beaconGroup.add(beaconRing, beaconCore)
  root.add(beaconGroup)

  const innerGlowGeo = new THREE.IcosahedronGeometry(0.9, 2)
  const innerGlowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    uniforms: {
      uColor: { value: new THREE.Color('#9AA3AA') },
      uOpacity: { value: 0.055 },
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
        float rim = pow(clamp(dot(vNorm, vView), 0.0001, 0.9999), 2.4);
        gl_FragColor = vec4(uColor, rim * uOpacity);
      }
    `,
  })
  const innerGlowMesh = new THREE.Mesh(innerGlowGeo, innerGlowMat)
  innerGlowMesh.scale.set(1.08, 0.85, 1.32)
  root.add(innerGlowMesh)

  const curBeaconPos = new THREE.Vector3(...SITE_CONFIG.atlas.regions[0].focusCenter)
  const targetBeaconPos = new THREE.Vector3()
  let wBrain = 1
  let wQuestion = 0
  let wX = 0
  let wInsta = 0
  const curTiltA = new THREE.Vector2(0.32, -0.18)
  const curEccA = new THREE.Vector2(1.38, 0.8)
  const curTiltB = new THREE.Vector2(-0.26, 0.16)
  const curEccB = new THREE.Vector2(1.14, 0.94)
  let curWaveAmp = 0.08
  let curWaveFreq = 2.0

  const update = (p: NeuralCortexUpdateParams) => {
    const dt = Math.min(0.05, Math.max(0.001, p.dt))
    const k = 1 - Math.exp(-5.5 * dt)
    const regIdx = Math.max(0, Math.min(SITE_CONFIG.atlas.regions.length - 1, Math.round(p.activeRegion)))
    const phaseIdx = Math.max(0, Math.min(PHASE_ORBIT_MODS.length - 1, Math.round(p.capsulePhaseIdx ?? 0)))

    // Seçilen beyin bölgesi (0..4) + kapsül fazına (0..2) göre canlı 3D eliptik form sönümlemesi!
    const regShape = REGION_ORBIT_SHAPES[regIdx] ?? REGION_ORBIT_SHAPES[0]
    const phMod = PHASE_ORBIT_MODS[phaseIdx] ?? PHASE_ORBIT_MODS[0]
    const orbitLambda = 3.4
    curTiltA.x = THREE.MathUtils.damp(curTiltA.x, regShape.tiltA[0] + phMod.dTiltA[0], orbitLambda, dt)
    curTiltA.y = THREE.MathUtils.damp(curTiltA.y, regShape.tiltA[1] + phMod.dTiltA[1], orbitLambda, dt)
    curEccA.x = THREE.MathUtils.damp(curEccA.x, regShape.eccA[0] * phMod.mEccA[0], orbitLambda, dt)
    curEccA.y = THREE.MathUtils.damp(curEccA.y, regShape.eccA[1] * phMod.mEccA[1], orbitLambda, dt)
    curTiltB.x = THREE.MathUtils.damp(curTiltB.x, regShape.tiltB[0] + phMod.dTiltB[0], orbitLambda, dt)
    curTiltB.y = THREE.MathUtils.damp(curTiltB.y, regShape.tiltB[1] + phMod.dTiltB[1], orbitLambda, dt)
    curEccB.x = THREE.MathUtils.damp(curEccB.x, regShape.eccB[0], orbitLambda, dt)
    curEccB.y = THREE.MathUtils.damp(curEccB.y, regShape.eccB[1], orbitLambda, dt)
    curWaveAmp = THREE.MathUtils.damp(curWaveAmp, regShape.waveAmp + phMod.dWave, orbitLambda, dt)
    curWaveFreq = THREE.MathUtils.damp(curWaveFreq, regShape.waveFreq, orbitLambda, dt)

    // Igloo tarzı 4 hedefli kesintisiz ağırlık sönümlemesi (yarıda hedef değişse bile 0 sıçrama!)
    const symMix = Math.max(0, Math.min(1, p.finaleSymbolMix))
    const tQuestion = p.finaleSymbol === 'question' ? symMix : 0
    const tX = p.finaleSymbol === 'x' ? symMix : 0
    const tInsta = p.finaleSymbol === 'instagram' ? symMix : 0
    const tBrain = Math.max(0, 1 - (tQuestion + tX + tInsta))

    wBrain = THREE.MathUtils.damp(wBrain, tBrain, 4.8, dt)
    wQuestion = THREE.MathUtils.damp(wQuestion, tQuestion, 4.8, dt)
    wX = THREE.MathUtils.damp(wX, tX, 4.8, dt)
    wInsta = THREE.MathUtils.damp(wInsta, tInsta, 4.8, dt)
    const wSum = Math.max(0.0001, wBrain + wQuestion + wX + wInsta)
    const nBrain = wBrain / wSum
    const nQuestion = wQuestion / wSum
    const nX = wX / wSum
    const nInsta = wInsta / wSum
    const symbolActive = Math.max(0, Math.min(1, 1 - nBrain))

    const uP = pointsMat.uniforms
    uP.uTime.value = p.timeSec
    uP.uPixelRatio.value = p.pixelRatio
    uP.uMorph.value = p.morphToHalo
    uP.uDisperse.value = p.haloDisperse
    uP.uFocusMix.value = p.focusMix
    uP.uActiveRegion.value = regIdx
    uP.uWBrain.value = nBrain
    uP.uWQuestion.value = nQuestion
    uP.uWX.value = nX
    uP.uWInsta.value = nInsta
    uP.uAccent.value.copy(p.accentColor)
    uP.uStimulus.value = p.stimulusRate
    uP.uMotion.value = p.motionScale
    uP.uPointer.value.copy(p.pointerWorld)
    uP.uPointerActive.value = p.pointerActive
    uP.uTiltA.value.copy(curTiltA)
    uP.uEccA.value.copy(curEccA)
    uP.uTiltB.value.copy(curTiltB)
    uP.uEccB.value.copy(curEccB)
    uP.uWaveAmp.value = curWaveAmp
    uP.uWaveFreq.value = curWaveFreq

    const brainShellHide = Math.min(1, Math.max(p.morphToHalo, symbolActive * 1.35))
    const uF = fiberMat.uniforms
    uF.uTime.value = p.timeSec
    uF.uMorph.value = brainShellHide
    uF.uFocusMix.value = p.focusMix
    uF.uActiveRegion.value = regIdx
    uF.uAccent.value.copy(p.accentColor)
    uF.uStimulus.value = p.stimulusRate
    uF.uMotion.value = p.motionScale

    const uT = trackMat.uniforms
    uT.uTime.value = p.timeSec
    uT.uMorph.value = p.morphToHalo
    uT.uDisperse.value = p.haloDisperse
    uT.uMotion.value = p.motionScale
    uT.uAccent.value.copy(p.accentColor)
    uT.uTiltA.value.copy(curTiltA)
    uT.uEccA.value.copy(curEccA)
    uT.uTiltB.value.copy(curTiltB)
    uT.uEccB.value.copy(curEccB)
    uT.uWaveAmp.value = curWaveAmp
    uT.uWaveFreq.value = curWaveFreq
    orbitTracks.visible = p.morphToHalo > 0.25 && p.haloDisperse < 0.98

    const fc = SITE_CONFIG.atlas.regions[regIdx].focusCenter
    targetBeaconPos.set(fc[0], fc[1], fc[2])
    curBeaconPos.lerp(targetBeaconPos, k)
    beaconGroup.position.copy(curBeaconPos)

    const beaconVis = p.focusMix * (1 - Math.min(1, brainShellHide * 2.5))
    beaconGroup.visible = beaconVis > 0.03
    if (beaconGroup.visible) {
      const pulse = 1 + Math.sin(p.timeSec * 1.5 * p.stimulusRate) * 0.06
      beaconRing.scale.setScalar(pulse)
      beaconRing.rotation.z = p.timeSec * 0.22
      beaconRing.rotation.x = Math.sin(p.timeSec * 0.2) * 0.28
      beaconMat.color.copy(p.accentColor)
      beaconMat.opacity = beaconVis * 0.72
      beaconCoreMat.opacity = beaconVis * 0.9
    }

    innerGlowMat.uniforms.uOpacity.value = 0.055 * (1 - brainShellHide * 0.92)
    innerGlowMesh.visible = brainShellHide < 0.92
  }

  const dispose = () => {
    pointsGeo.dispose()
    pointsMat.dispose()
    fiberGeo.dispose()
    fiberMat.dispose()
    trackGeo.dispose()
    trackMat.dispose()
    beaconGeo.dispose()
    beaconInnerGeo.dispose()
    beaconMat.dispose()
    beaconCoreMat.dispose()
    innerGlowGeo.dispose()
    innerGlowMat.dispose()
  }

  return { root, update, dispose }
}
