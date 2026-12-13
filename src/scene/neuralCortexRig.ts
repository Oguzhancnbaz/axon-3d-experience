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
  /** 0..1 Beyaz bölüme geçerken elips yörüngenin perde gibi dışa genişleyip erimesi */
  haloDisperse: number
  accentColor: THREE.Color
  stimulusRate: number
  motionScale: number
  pixelRatio: number
}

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
 * 20.000 Platin-Grafit Nöronlu 3D Anatomik Beyin -> 3-Bantlı Elips Toz Yörüngesi:
 * - Seçilen anatomik lob ve kapsül profili kendi rafine editoryal renginde parlar.
 * - Morph Köprüsü'nde beyin tüm 20.000 nöronuyla belirgin, pırıl pırıl dönen
 *   3-bantlı bir elips gezegen yörüngesine çözülür; beyaz sayfada perde gibi dışa açılıp erir.
 * - Toplam yalnızca 4 draw call!
 */
export function createNeuralCortexRig(): NeuralCortexRig {
  const root = new THREE.Group()
  const rand = mulberry32(20260419)

  const COUNT = 20000
  const positions = new Float32Array(COUNT * 3)
  const haloPositions = new Float32Array(COUNT * 3)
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

    // Kapsül etrafında net, belirgin, 3-bantlı eğimli elips gezegen yörüngesi
    const ringBand = i % 3
    const hAngle = rand() * Math.PI * 2
    const ellipseBaseR = ringBand === 0 ? 1.5 : ringBand === 1 ? 2.0 : 2.55
    const jitterR = (rand() - 0.5) * 0.22
    const rx = Math.cos(hAngle) * (ellipseBaseR + jitterR) * 1.2
    const rz = Math.sin(hAngle) * (ellipseBaseR + jitterR) * 0.78
    const ry = (rand() - 0.5) * 0.08 + Math.sin(hAngle * 2.0) * 0.04
    const tiltX = 0.48
    const tiltZ = -0.22
    const ty1 = ry * Math.cos(tiltX) - rz * Math.sin(tiltX)
    const tz1 = ry * Math.sin(tiltX) + rz * Math.cos(tiltX)
    haloPositions[i3] = rx * Math.cos(tiltZ) - ty1 * Math.sin(tiltZ)
    haloPositions[i3 + 1] = rx * Math.sin(tiltZ) + ty1 * Math.cos(tiltZ)
    haloPositions[i3 + 2] = tz1 - 0.12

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
      uDisperse: { value: 0 },
      uFocusMix: { value: 0 },
      uActiveRegion: { value: 0 },
      uAccent: { value: new THREE.Color('#D2FF00') },
      uStimulus: { value: 1.0 },
      uMotion: { value: 1.0 },
      uPointer: { value: new THREE.Vector3(0, 0, 10) },
      uPointerActive: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aHaloPos;
      attribute float aRegion;
      attribute vec3 aSeed;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uMorph;
      uniform float uDisperse;
      uniform float uFocusMix;
      uniform float uActiveRegion;
      uniform float uStimulus;
      uniform float uMotion;
      uniform vec3 uPointer;
      uniform float uPointerActive;

      varying float vVolt;
      varying float vFocus;
      varying float vFold;
      varying float vMorph;
      varying float vDepth;
      varying float vIsHub;

      void main() {
        float phase = aSeed.x;
        float sizeScale = aSeed.y;
        float fold = aSeed.z;

        float m = smoothstep(0.0, 1.0, uMorph);
        // Beyinden elips yörüngeye geçerken güçlü sarmal çözülme + belirgin elips dönüşü
        float swirlAng = m * (1.0 - m) * 3.6 + m * uTime * 0.3 * uMotion;
        float cs = cos(swirlAng);
        float sn = sin(swirlAng);

        vec3 hPos = aHaloPos * (1.0 + uDisperse * 1.45);
        hPos.xz = mat2(cs, -sn, sn, cs) * hPos.xz;
        vec3 pos = mix(position, hPos, m);

        float breath = sin(uTime * 0.75 * uMotion + phase) * 0.011;
        vec3 nDir = normalize(pos + vec3(0.0001));
        pos += nDir * breath;

        float isTarget = 1.0 - step(0.4, abs(aRegion - uActiveRegion));
        float focusWeight = mix(1.0, mix(0.24, 1.0, isTarget), uFocusMix * (1.0 - m));

        float waveCoord = dot(pos, vec3(0.55, 0.35, 0.75)) * 2.4 - uTime * (1.35 * uStimulus) * uMotion;
        float wave = pow(max(0.0, sin(waveCoord + phase * 0.35)), 8.0);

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
          wave * 0.75 +
          ptrGlow * 0.55 +
          isTarget * uFocusMix * 0.85 * (1.0 - m),
          0.0,
          1.0
        );

        float baseSize = (9.0 + fold * 9.8) * sizeScale;
        float boost = 1.0 + wave * 0.35 + isTarget * uFocusMix * 0.18;
        float haloDamp = mix(1.0, 0.55, m) * (1.0 - uDisperse * 0.5);
        gl_PointSize = clamp((baseSize * boost * haloDamp * uPixelRatio) / dist, 1.3, 18.0);

        vVolt = voltEnergy;
        vFocus = focusWeight;
        vFold = fold;
        vMorph = m;
        vDepth = smoothstep(8.4, 3.6, dist);
        vIsHub = smoothstep(1.05, 1.42, sizeScale);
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

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;

        float core = exp(-d * d * 34.0);
        float halo = pow(max(0.0, 1.0 - d * 2.0), 3.4) * (0.34 + vIsHub * 0.3);
        float shape = core * 0.9 + halo;

        vec3 deepGraphite = vec3(0.20, 0.23, 0.26);
        vec3 platinumRidge = vec3(0.84, 0.87, 0.89);

        vec3 mono = mix(deepGraphite, platinumRidge, vDepth * 0.62 + vFold * 0.38);
        float haloTint = vMorph * (0.36 + vIsHub * 0.45);
        float accentMix = max(vVolt * (0.36 + vFold * 0.54 + vIsHub * 0.18), haloTint);
        vec3 col = mix(mono, uAccent, clamp(accentMix, 0.0, 0.94));
        col = mix(col, vec3(0.97, 0.99, 0.96), core * (0.28 + vIsHub * 0.25) * (0.5 + vDepth * 0.5));

        float alpha = shape * (0.22 + vFold * 0.58 + vIsHub * 0.14) * vFocus * (0.34 + vDepth * 0.66);
        alpha *= mix(1.0, 0.56, vMorph) * (1.0 - uDisperse);

        gl_FragColor = vec4(col * (0.94 + vVolt * 0.36), clamp(alpha, 0.0, 0.9));
      }
    `,
  })

  const pointsMesh = new THREE.Points(pointsGeo, pointsMat)
  pointsMesh.frustumCulled = false
  root.add(pointsMesh)

  // 440 Yüzey-Saran İnce Platin Akson Fiberi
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
      uAccent: { value: new THREE.Color('#D2FF00') },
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
        float vis = 1.0 - smoothstep(0.0, 0.5, uMorph);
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

  // Aktif Lob Lazer Odak Retikülü
  const beaconGroup = new THREE.Group()
  const beaconGeo = new THREE.TorusGeometry(0.13, 0.0038, 10, 56)
  const beaconInnerGeo = new THREE.SphereGeometry(0.022, 16, 16)
  const beaconMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#D2FF00'),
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
        float rim = pow(clamp(dot(vNorm, vView), 0.0, 1.0), 2.4);
        gl_FragColor = vec4(uColor, rim * uOpacity);
      }
    `,
  })
  const innerGlowMesh = new THREE.Mesh(innerGlowGeo, innerGlowMat)
  innerGlowMesh.scale.set(1.08, 0.85, 1.32)
  root.add(innerGlowMesh)

  const curBeaconPos = new THREE.Vector3(...SITE_CONFIG.atlas.regions[0].focusCenter)
  const targetBeaconPos = new THREE.Vector3()

  const update = (p: NeuralCortexUpdateParams) => {
    const dt = Math.min(0.05, Math.max(0.001, p.dt))
    const k = 1 - Math.exp(-5.5 * dt)

    const regIdx = Math.max(0, Math.min(SITE_CONFIG.atlas.regions.length - 1, Math.round(p.activeRegion)))

    const uP = pointsMat.uniforms
    uP.uTime.value = p.timeSec
    uP.uPixelRatio.value = p.pixelRatio
    uP.uMorph.value = p.morphToHalo
    uP.uDisperse.value = p.haloDisperse
    uP.uFocusMix.value = p.focusMix
    uP.uActiveRegion.value = regIdx
    uP.uAccent.value.copy(p.accentColor)
    uP.uStimulus.value = p.stimulusRate
    uP.uMotion.value = p.motionScale
    uP.uPointer.value.copy(p.pointerWorld)
    uP.uPointerActive.value = p.pointerActive

    const uF = fiberMat.uniforms
    uF.uTime.value = p.timeSec
    uF.uMorph.value = p.morphToHalo
    uF.uFocusMix.value = p.focusMix
    uF.uActiveRegion.value = regIdx
    uF.uAccent.value.copy(p.accentColor)
    uF.uStimulus.value = p.stimulusRate
    uF.uMotion.value = p.motionScale

    const fc = SITE_CONFIG.atlas.regions[regIdx].focusCenter
    targetBeaconPos.set(fc[0], fc[1], fc[2])
    curBeaconPos.lerp(targetBeaconPos, k)
    beaconGroup.position.copy(curBeaconPos)

    const beaconVis = p.focusMix * (1 - Math.min(1, p.morphToHalo * 2.5))
    beaconGroup.visible = beaconVis > 0.03
    if (beaconGroup.visible) {
      const pulse = 1 + Math.sin(p.timeSec * 2.4 * p.stimulusRate) * 0.08
      beaconRing.scale.setScalar(pulse)
      beaconRing.rotation.z = p.timeSec * 0.6
      beaconRing.rotation.x = Math.sin(p.timeSec * 0.45) * 0.35
      beaconMat.color.copy(p.accentColor)
      beaconMat.opacity = beaconVis * 0.72
      beaconCoreMat.opacity = beaconVis * 0.9
    }

    innerGlowMat.uniforms.uOpacity.value = 0.055 * (1 - p.morphToHalo * 0.85)
    innerGlowMesh.visible = p.morphToHalo < 0.92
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
  }

  return { root, update, dispose }
}
