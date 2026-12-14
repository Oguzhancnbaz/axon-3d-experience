import * as THREE from 'three'
import { createMolecularChamberRig } from './molecularChamberRig'
import { buildCorridorWordsGeometry } from './textPointCloud'

export type PrologueCameraMode = 'fps' | 'wide' | 'orbit'

export interface SynapticPrologueUpdateParams {
  timeSec: number
  dt: number
  /** 0..1: kullanıcının ileri-geri yürüdüğü sinaptik aralık -> beyin dokusu -> korteks mesafesi */
  progress: number
  /** İmlecin merkeze yakınlığı (0..1) */
  excitation: number
  /** Kullanıcının anlık yürüme hızı (0..1, adım/nefes salınımı ve doku tepkisi için) */
  walkSpeed: number
  pointerX: number
  pointerY: number
  pixelRatio: number
  motionScale: number
}

export interface SynapticPrologueRig {
  root: THREE.Group
  /** Birinci şahıs kamera konumunu, serbest bakış hedefini, adım yatışını ve FOV değerini hesaplar */
  sampleCamera: (
    progress: number,
    pointerX: number,
    pointerY: number,
    heroCamZ: number,
    isNarrow: boolean,
    timeSec: number,
    walkPhase: number,
    walkSpeed: number,
    cameraMode: PrologueCameraMode,
    outPos: THREE.Vector3,
    outTarget: THREE.Vector3,
  ) => { fov: number; rollZ: number }
  update: (params: SynapticPrologueUpdateParams) => void
  dispose: () => void
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0
  return Math.max(0, Math.min(1, v))
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

/**
 * AWWWARDS SOTD SİNEMATİK PROLOG SAHNESİ ("20 NM SİNAPTİK ARALIK -> HELİKAL AKSON VORTEKSİ -> 3D BEYİN"):
 * - Organik üfleme-cam zar dokulu, ince boğumlu miyelin boyunlu iki gerçekçi nöron sinaps terminali
 *   (Pre-Sinaptik Bouton & Post-Sinaptik Dendritik Kadeh), 3D dallanan dendrit kökleri,
 *   hacimsel 3D biyo-foton vezikülleri ve kuantum sinaptik plazma köprüleri.
 * - Ateşlendiğinde kamera 36 sarmal sinir lifinden oluşan 3D Helikal Akson Vorteksinin içinden
 *   (FOV 40° -> 66° -> 38°) uçarak kesmesiz biçimde doğrudan Hero'daki 20.000 nöronlu 3D Beyne çıkar!
 * - Toplam yalnızca 7 draw call; prolog bittiğinde visible=false ile 0 GPU maliyeti!
 */
export function createSynapticPrologueRig(): SynapticPrologueRig {
  const rand = mulberry32(860001)
  const root = new THREE.Group()

  // Mikroskobik sinaptik aralık merkezi (34 birimlik 4-Perdeli uzun yolculuğun başlangıç eşiği)
  const CLEFT_Y = 0.22
  const CLEFT_Z = 35.4

  // 4 Perdeli uzun sinematik S-kıvrımlı yürüyüş rotası:
  // Sinaptik aralık (0..0.18) -> 3D Moleküler Emilim Odası (0.18..0.48) -> Kortikal Kıvrımlar (0.48..0.78) -> 3D Beyin Çıkışı (0.78..1.0)
  const flightWaypoints = [
    new THREE.Vector3(0.0, CLEFT_Y - 0.04, 39.2),
    new THREE.Vector3(0.26, CLEFT_Y - 0.05, 35.8),
    new THREE.Vector3(-1.46, 0.56, 31.6),
    new THREE.Vector3(1.62, -0.34, 27.0),
    new THREE.Vector3(-1.38, 0.48, 22.2),
    new THREE.Vector3(1.48, -0.4, 17.6),
    new THREE.Vector3(-0.92, 0.3, 13.2),
    new THREE.Vector3(0.24, 0.06, 9.0),
    new THREE.Vector3(0.0, 0.0, 5.75),
  ]
  const cameraSpline = new THREE.CatmullRomCurve3(flightWaypoints, false, 'catmullrom', 0.48)

  // Perde II: 3D Moleküler Emilim Odası (Sitikolin & L-Teanin altıgen halka kafesleri + fosfolipid taşıyıcılar)
  const molecularChamber = createMolecularChamberRig(cameraSpline)
  root.add(molecularChamber.root)

  // =========================================================================
  // 1. GERÇEKÇİ ORGANİK BİYOLOJİK SİNAPS KADEHLERİ (Çan Ağız + İnce Miyelin Boğumlu Akson Sapı)
  // =========================================================================
  const buildOrganicSynapseGeo = (isReceptorCup: boolean): THREE.LatheGeometry => {
    const pts: THREE.Vector2[] = []
    const steps = 56
    for (let i = 0; i <= steps; i++) {
      const t = i / steps // 0: sinaptik dudak/ağız, 1: ince boğumlu miyelin akson gövdesi
      let r: number
      let y: number

      if (t < 0.08) {
        // Sinaptik kadeh ağzı (içbükey zarif dudak kıvrımı)
        const k = t / 0.08
        if (isReceptorCup) {
          r = 0.02 + Math.sin(k * Math.PI * 0.5) * 0.34
          y = 0.05 - (1 - k) * 0.075
        } else {
          r = 0.015 + Math.sqrt(k) * 0.31
          y = k * 0.065
        }
      } else if (t < 0.34) {
        // Şişkin sinaptik çan / ampul başı -> hızla zarif akson boynuna daralır (silindir tüp DEĞİL!)
        const k = (t - 0.08) / 0.26
        const bell = Math.sin((0.28 + k * 0.72) * Math.PI)
        const baseR = isReceptorCup ? 0.34 : 0.31
        r = 0.078 + Math.pow(Math.max(0, bell), 0.85) * baseR
        y = 0.06 + k * 0.48
      } else {
        // İnce boğumlu Ranvier / Miyelin kılıflı organik akson sapı (3 zarif boğum!)
        const k = (t - 0.34) / 0.66
        const myelinSegment = Math.abs(Math.sin(k * Math.PI * 3.0))
        const taper = 1 - k * 0.35
        r = (0.058 + myelinSegment * 0.042) * taper
        y = 0.54 + k * 1.55
      }
      pts.push(new THREE.Vector2(Math.max(0.003, r), y))
    }
    const geo = new THREE.LatheGeometry(pts, 52)
    geo.computeVertexNormals()
    return geo
  }

  const createBlownBioGlassMaterial = (primaryHex: string, secondaryHex: string) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uExcite: { value: 0 },
        uFlash: { value: 0 },
        uFade: { value: 1 },
        uColA: { value: new THREE.Color(primaryHex) },
        uColB: { value: new THREE.Color(secondaryHex) },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uExcite;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec3 vLocal;
        varying vec3 vWorldPos;

        void main() {
          vLocal = position;
          // Akson sapına organik S-bükümü + yakın mesafede bile canlı zar nefes alışı
          vec3 p = position;
          float stemFactor = smoothstep(0.35, 2.0, p.y);
          p.x += sin(p.y * 2.1 + 0.4) * 0.08 * stemFactor;
          p.z += cos(p.y * 1.8) * 0.06 * stemFactor;

          float organicRipple =
            sin(p.y * 11.0 - uTime * 1.35 + p.x * 7.0) * (0.0055 + uExcite * 0.0065) +
            cos(p.z * 16.0 + p.y * 9.0 + uTime * 0.9) * 0.003;
          p += normal * organicRipple;

          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          vec3 nW = mat3(modelMatrix) * normal;
          vNormalW = nW / max(length(nW), 0.0001);
          vec3 toCam = cameraPosition - wp.xyz;
          vViewDir = toCam / max(length(toCam), 0.0001);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uExcite;
        uniform float uFlash;
        uniform float uFade;
        uniform vec3 uColA;
        uniform vec3 uColB;

        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec3 vLocal;
        varying vec3 vWorldPos;

        vec2 bioHash2(vec2 p) {
          p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
          return fract(sin(p) * 43758.5453);
        }

        // Makro yakın çekimde sonsuz çözünürlüklü fosfolipid hücre zarı (Voronoi F2 - F1)
        vec2 bioVoronoi(vec2 x) {
          vec2 n = floor(x);
          vec2 f = fract(x);
          float md1 = 8.0;
          float md2 = 8.0;
          for (int j = -1; j <= 1; j++) {
            for (int i = -1; i <= 1; i++) {
              vec2 g = vec2(float(i), float(j));
              vec2 o = bioHash2(n + g);
              o = 0.5 + 0.42 * sin(uTime * 0.45 + 6.2831 * o);
              vec2 r = g + o - f;
              float d = dot(r, r);
              if (d < md1) {
                md2 = md1;
                md1 = d;
              } else if (d < md2) {
                md2 = d;
              }
            }
          }
          return vec2(sqrt(md1), sqrt(md2) - sqrt(md1));
        }

        void main() {
          if (uFade < 0.005) discard;
          vec3 baseN = vNormalW / max(length(vNormalW), 0.0001);
          vec3 V = vViewDir / max(length(vViewDir), 0.0001);

          // Silindirik makro UV + organik FBM bükümü -> yaklaştıkça fosfolipid hücre duvarları netleşir!
          float angle = atan(vLocal.z, vLocal.x);
          vec2 cellUv = vec2(angle * 3.8, vLocal.y * 9.5);
          cellUv += vec2(sin(vLocal.y * 6.0 + uTime * 0.35), cos(angle * 3.0)) * 0.38;
          vec2 vor = bioVoronoi(cellUv);
          float cellWall = smoothstep(0.11, 0.015, vor.y);
          float cellDome = 1.0 - smoothstep(0.0, 0.65, vor.x);

          // dFdx/dFdy 2x2 piksel bloğu YOK -> sonlu-fark analitik eğim + yakın lens optik yumuşama (sıfır pikselleşme!)
          vec2 vorX = bioVoronoi(cellUv + vec2(0.035, 0.0));
          vec2 vorY = bioVoronoi(cellUv + vec2(0.0, 0.035));
          float gx = (vorX.x - vor.x) * 14.0;
          float gy = (vorY.x - vor.x) * 14.0;
          vec3 refA = abs(baseN.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
          vec3 tangU = normalize(cross(baseN, refA));
          vec3 tangV = normalize(cross(baseN, tangU));
          vec3 N = normalize(baseN + (tangU * gx + tangV * gy) * 0.22);

          float camDist = length(cameraPosition - vWorldPos);
          // Optik makro lens illüzyonu: lensin çok yakınına gelen zar poligonları pikselleşmek yerine ipeksi bokeh sisine erir
          float nearOpticSoft = smoothstep(0.45, 1.55, camDist);

          float ndv = clamp(abs(dot(N, V)), 0.0001, 0.9999);
          float fresnel = pow(1.0 - ndv, 2.75);
          float rimRazor = pow(1.0 - ndv, 7.2);
          float synapticLip = exp(-max(0.0, vLocal.y - 0.03) * 3.8);

          // Zar içinden geçen mikroskobik nöro-fibril damarları ve reseptör gözenekleri
          float fibBase = max(0.0001, 0.5 + 0.5 * sin(angle * 9.0 + vLocal.y * 7.2 - uTime * 0.85 + vor.x * 2.2));
          float fibrils = pow(fibBase, 6.0);
          float poreSpark = smoothstep(0.18, 0.0, vor.x) * synapticLip;
          float dTrv = (fract(vLocal.y * 0.65 + uTime * 0.32) - 0.5) * 5.5;
          float travel = exp(-(dTrv * dTrv));

          vec3 R = reflect(-V, N);
          float spec1 = smoothstep(0.84, 0.985, dot(R, normalize(vec3(-0.48, 0.68, 0.55))));
          float spec2 = smoothstep(0.90, 0.992, dot(R, normalize(vec3(0.64, -0.32, 0.7)))) * 0.55;

          vec3 col = mix(vec3(0.28, 0.44, 0.46), uColA, 0.58);
          col = mix(col, uColB, clamp(synapticLip * (0.5 + uExcite * 0.35 + uFlash * 0.5) + travel * 0.25 + cellWall * 0.28, 0.0, 1.0));
          col += uColB * (fibrils * 0.24 + cellWall * 0.22 + poreSpark * 0.55 + uFlash * 0.35 * synapticLip);
          col += vec3(0.96, 0.99, 0.97) * (spec1 * 0.74 + spec2 + rimRazor * 0.52);

          float stemFade = 1.0 - smoothstep(1.35, 2.08, vLocal.y);
          float alpha = (
            fresnel * 0.52 +
            rimRazor * 0.30 +
            cellWall * 0.14 +
            fibrils * 0.08 +
            synapticLip * (0.18 + poreSpark * 0.25 + uExcite * 0.12 + uFlash * 0.32) +
            spec1 * 0.40
          ) * stemFade * nearOpticSoft * uFade;

          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
        }
      `,
    })

  const preGeo = buildOrganicSynapseGeo(false)
  const postGeo = buildOrganicSynapseGeo(true)
  const preMat = createBlownBioGlassMaterial('#89B8A0', '#B5D9C4')
  const postMat = createBlownBioGlassMaterial('#A9C2C6', '#D4AE74')

  const preBulb = new THREE.Mesh(preGeo, preMat)
  preBulb.position.set(-0.27, CLEFT_Y + 0.15, CLEFT_Z + 0.12)
  preBulb.rotation.set(0.16, 0.2, 0.98)
  preBulb.renderOrder = 3
  root.add(preBulb)

  const postBulb = new THREE.Mesh(postGeo, postMat)
  postBulb.position.set(0.24, CLEFT_Y - 0.14, CLEFT_Z - 0.12)
  postBulb.rotation.set(-0.2, -0.16, -2.16)
  postBulb.renderOrder = 3
  root.add(postBulb)

  // =========================================================================
  // 1B. 36 ADET 3D İYON KANALI RESEPTÖR PROTEİN KOMPLEKSİ (Post-Sinaptik Dudakta Makro Detay — 1 Draw Call)
  // =========================================================================
  const RECEPTOR_COUNT = 36
  const receptorGeo = new THREE.CylinderGeometry(0.015, 0.022, 0.055, 8, 1)
  const receptorMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uExcite: { value: 0 },
      uFlash: { value: 0 },
      uFade: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying float vTip;
      void main() {
        vTip = smoothstep(-0.028, 0.028, position.y);
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uExcite;
      uniform float uFlash;
      uniform float uFade;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying float vTip;
      void main() {
        if (uFade < 0.005) discard;
        float ndv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 2.0);
        vec3 col = mix(vec3(0.54, 0.78, 0.66), vec3(0.92, 0.78, 0.50), vTip * (0.55 + uExcite * 0.35 + uFlash * 0.45));
        col += vec3(0.95) * vTip * (0.2 + uFlash * 0.55);
        float alpha = (0.36 + fres * 0.44 + vTip * 0.25) * uFade;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.9));
      }
    `,
  })
  const receptorMesh = new THREE.InstancedMesh(receptorGeo, receptorMat, RECEPTOR_COUNT)
  receptorMesh.renderOrder = 4
  const recDummy = new THREE.Object3D()
  for (let i = 0; i < RECEPTOR_COUNT; i++) {
    const ring = i < 22 ? 0 : 1
    const idxInRing = ring === 0 ? i : i - 22
    const countInRing = ring === 0 ? 22 : 14
    const ang = (idxInRing / countInRing) * Math.PI * 2 + ring * 0.22
    const rad = ring === 0 ? 0.265 : 0.165
    const yOff = ring === 0 ? 0.055 : 0.025
    recDummy.position.set(Math.cos(ang) * rad, yOff, Math.sin(ang) * rad)
    recDummy.rotation.set(Math.sin(ang) * 0.35, 0, -Math.cos(ang) * 0.35)
    const s = 0.85 + (i % 4) * 0.14
    recDummy.scale.set(s, s, s)
    recDummy.updateMatrix()
    receptorMesh.setMatrixAt(i, recDummy.matrix)
  }
  receptorMesh.instanceMatrix.needsUpdate = true
  postBulb.add(receptorMesh)

  // =========================================================================
  // 2. ORGANİK DALLANAN 3D DENDRİT AĞACI (İki Nöron Gövdesinden Uzaya Yayılan Kökler — 1 Draw Call)
  // =========================================================================
  const dendritePos: number[] = []
  const dendriteMeta: number[] = []

  const growBranch = (
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    len: number,
    depth: number,
    maxDepth: number,
    seedBase: number,
  ) => {
    const segs = 8
    const cur = origin.clone()
    const next = new THREE.Vector3()
    const tangent = dir.clone().normalize()
    const bend = new THREE.Vector3((rand() - 0.5) * 0.48, (rand() - 0.5) * 0.48, (rand() - 0.5) * 0.3)

    for (let s = 0; s < segs; s++) {
      const t0 = s / segs
      const t1 = (s + 1) / segs
      tangent.addScaledVector(bend, 1 / segs).normalize()
      next.copy(cur).addScaledVector(tangent, len / segs)
      const g0 = (depth + t0) / (maxDepth + 1)
      const g1 = (depth + t1) / (maxDepth + 1)
      const tier = Math.pow(1 - depth / (maxDepth + 1.2), 1.25)
      dendritePos.push(cur.x, cur.y, cur.z, next.x, next.y, next.z)
      dendriteMeta.push(g0, seedBase, tier, g1, seedBase, tier)
      cur.copy(next)
    }

    if (depth < maxDepth) {
      const children = depth === 0 ? 3 : 2
      for (let c = 0; c < children; c++) {
        const childDir = tangent
          .clone()
          .add(new THREE.Vector3((rand() - 0.5) * 0.92, (rand() - 0.5) * 0.92, (rand() - 0.5) * 0.5))
          .normalize()
        growBranch(cur, childDir, len * (0.64 + rand() * 0.16), depth + 1, maxDepth, seedBase + c * 1.9)
      }
    }
  }

  // Sol-üst ve sağ-orta akson saplarından doğal olarak filizlenen dendrit dalları
  for (let b = 0; b < 12; b++) {
    const isLeft = b < 6
    const tStem = 0.55 + (b % 3) * 0.38
    const base = isLeft
      ? new THREE.Vector3(-0.27 - tStem * 0.82, CLEFT_Y + 0.15 + tStem * 0.56, CLEFT_Z + 0.12 - tStem * 0.18)
      : new THREE.Vector3(0.24 + tStem * 0.82, CLEFT_Y - 0.14 - tStem * 0.54, CLEFT_Z - 0.12 - tStem * 0.24)
    const angle = ((b % 6) / 6) * Math.PI * 1.45 + (isLeft ? 1.35 : -1.75)
    const dir = new THREE.Vector3(
      Math.cos(angle) * 0.82 + (isLeft ? -0.42 : 0.42),
      Math.sin(angle) * 0.82 + (isLeft ? 0.32 : -0.22),
      (rand() - 0.5) * 0.7 - 0.25,
    ).normalize()
    growBranch(base, dir, 0.72 + rand() * 0.42, 0, 2, rand() * 12)
  }

  const dendriteGeo = new THREE.BufferGeometry()
  dendriteGeo.setAttribute('position', new THREE.Float32BufferAttribute(dendritePos, 3))
  dendriteGeo.setAttribute('aMeta', new THREE.Float32BufferAttribute(dendriteMeta, 3))

  const dendriteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPhase: { value: 0 },
      uExcite: { value: 0 },
      uFade: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aMeta;
      varying float vAlong;
      varying float vSeed;
      varying float vTier;
      varying vec3 vWorldPos;
      void main() {
        vAlong = aMeta.x;
        vSeed = aMeta.y;
        vTier = aMeta.z;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uPhase;
      uniform float uExcite;
      uniform float uFade;
      varying float vAlong;
      varying float vSeed;
      varying float vTier;
      varying vec3 vWorldPos;

      void main() {
        if (uFade < 0.005) discard;
        float camDist = length(cameraPosition - vWorldPos);
        float nearOpticSoft = smoothstep(0.65, 2.0, camDist);
        float head = fract(-uPhase + vSeed * 0.31);
        float d = abs(vAlong - head);
        d = min(d, 1.0 - d);
        float pulse = exp(-d * d * 80.0);

        vec3 baseCol = vec3(0.24, 0.38, 0.36);
        vec3 voltCol = mix(vec3(0.54, 0.78, 0.66), vec3(0.86, 0.72, 0.46), pulse);
        vec3 col = mix(baseCol, voltCol, pulse * (0.68 + uExcite * 0.32));
        float alpha = (0.06 + pulse * 0.26) * vTier * nearOpticSoft * uFade;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.58));
      }
    `,
  })
  const dendriteLines = new THREE.LineSegments(dendriteGeo, dendriteMat)
  dendriteLines.matrixAutoUpdate = false
  dendriteLines.updateMatrix()
  dendriteLines.renderOrder = 1
  root.add(dendriteLines)

  // =========================================================================
  // 3. 140 HACİMSEL 3D BİYO-FOTON VEZİKÜLÜ (Düz 2D daire DEĞİL: sıcak çekirdek + 3D Fresnel hale!)
  // =========================================================================
  const VESICLE_COUNT = 140
  const vesicleGeo = new THREE.SphereGeometry(0.022, 14, 10)
  const vesicleMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uFade: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vCol;
      varying float vCamDist;
      void main() {
        #ifdef USE_INSTANCING_COLOR
          vCol = instanceColor;
        #else
          vCol = vec3(0.58, 0.84, 0.72);
        #endif
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vec3 nW = mat3(modelMatrix) * mat3(instanceMatrix) * normal;
        vNormalW = nW / max(length(nW), 0.0001);
        vec3 toCam = cameraPosition - wp.xyz;
        vCamDist = length(toCam);
        vViewDir = toCam / max(vCamDist, 0.0001);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uFade;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vCol;
      varying float vCamDist;

      void main() {
        if (uFade < 0.005) discard;
        // Optik makro lens yumuşaması: lensin dibine gelen vezikül dev blok olmaz, ipeksi erir
        float nearOpticSoft = smoothstep(0.65, 1.85, vCamDist);
        float ndv = clamp(abs(dot(vNormalW, vViewDir)), 0.0, 1.0);
        float hotCore = pow(ndv, 5.5);
        float softSphere = pow(ndv, 1.8);
        vec3 col = mix(vCol, vec3(1.0, 1.0, 0.96), hotCore * 0.85);
        float alpha = (softSphere * 0.56 + hotCore * 0.40) * nearOpticSoft * uFade;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
      }
    `,
  })
  const vesiclesMesh = new THREE.InstancedMesh(vesicleGeo, vesicleMat, VESICLE_COUNT)
  vesiclesMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  vesiclesMesh.renderOrder = 4
  root.add(vesiclesMesh)

  interface VesicleSpec {
    isActiveMessenger: boolean
    startPos: THREE.Vector3
    endPos: THREE.Vector3
    arcOffset: THREE.Vector3
    scale: number
    phase: number
    delay: number
  }

  const vesicles: VesicleSpec[] = []
  const cVesicleVolt = new THREE.Color('#89B8A0')
  const cVesicleGold = new THREE.Color('#D4AE74')
  const cVesicleCyan = new THREE.Color('#A7D1C5')
  const tmpColor = new THREE.Color()

  for (let i = 0; i < VESICLE_COUNT; i++) {
    const isActiveMessenger = i < 86
    const phase = rand() * Math.PI * 2
    if (isActiveMessenger) {
      const r0 = Math.sqrt(rand()) * 0.19
      const a0 = rand() * Math.PI * 2
      const depth0 = rand() * 0.42
      const startPos = new THREE.Vector3(
        -0.3 - depth0 * 0.5 + Math.cos(a0) * r0 * 0.55,
        CLEFT_Y + 0.18 + depth0 * 0.34 + Math.sin(a0) * r0,
        CLEFT_Z + 0.12 + Math.sin(a0 + 1.1) * r0,
      )

      const r1 = Math.sqrt(rand()) * 0.22
      const a1 = rand() * Math.PI * 2
      const endPos = new THREE.Vector3(
        0.23 + Math.cos(a1) * r1 * 0.55,
        CLEFT_Y - 0.13 + Math.sin(a1) * r1,
        CLEFT_Z - 0.12 + Math.cos(a1 + 0.8) * r1,
      )

      const arcOffset = new THREE.Vector3(
        (rand() - 0.5) * 0.18,
        (rand() - 0.5) * 0.18,
        (rand() - 0.5) * 0.16,
      )

      vesicles.push({
        isActiveMessenger: true,
        startPos,
        endPos,
        arcOffset,
        scale: 0.48 + Math.pow(rand(), 1.5) * 0.88,
        phase,
        delay: rand() * 0.36,
      })
      tmpColor.copy(i % 3 === 0 ? cVesicleGold : i % 3 === 1 ? cVesicleVolt : cVesicleCyan)
    } else {
      const startPos = new THREE.Vector3(
        (rand() - 0.5) * 4.8,
        (rand() - 0.5) * 2.8,
        CLEFT_Z + (rand() - 0.5) * 3.0,
      )
      vesicles.push({
        isActiveMessenger: false,
        startPos,
        endPos: startPos.clone(),
        arcOffset: new THREE.Vector3(),
        scale: 0.28 + rand() * 0.48,
        phase,
        delay: 0,
      })
      tmpColor.copy(i % 2 === 0 ? cVesicleCyan : cVesicleGold).multiplyScalar(0.55)
    }
    vesiclesMesh.setColorAt(i, tmpColor)
  }
  if (vesiclesMesh.instanceColor) vesiclesMesh.instanceColor.needsUpdate = true

  // =========================================================================
  // 4. SİNAPTİK ARALIK ÖRGÜLÜ KUANTUM ELEKTRİK FİLAMENTLERİ (LineSegments — 1 Draw Call)
  // =========================================================================
  const ARC_COUNT = 32
  const ARC_SEGS = 16
  const arcPos: number[] = []
  const arcMeta: number[] = []

  const pA = new THREE.Vector3()
  const pB = new THREE.Vector3()
  const pM = new THREE.Vector3()
  const p0 = new THREE.Vector3()
  const p1 = new THREE.Vector3()

  for (let i = 0; i < ARC_COUNT; i++) {
    const ang = (i / ARC_COUNT) * Math.PI * 2 + rand() * 0.25
    const rad = 0.02 + Math.sqrt(rand()) * 0.22
    const seed = rand() * 12.0

    pA.set(
      -0.25 + Math.cos(ang) * rad * 0.45,
      CLEFT_Y + 0.14 + Math.sin(ang) * rad,
      CLEFT_Z + 0.11 + Math.cos(ang + 1.2) * rad * 0.7,
    )
    pB.set(
      0.22 + Math.cos(ang + 0.4) * rad * 0.48,
      CLEFT_Y - 0.13 + Math.sin(ang + 0.4) * rad,
      CLEFT_Z - 0.11 + Math.cos(ang + 1.5) * rad * 0.7,
    )
    pM.copy(pA)
      .add(pB)
      .multiplyScalar(0.5)
      .add(new THREE.Vector3((rand() - 0.5) * 0.18, (rand() - 0.5) * 0.18, (rand() - 0.5) * 0.16))

    for (let s = 0; s < ARC_SEGS; s++) {
      const u0 = s / ARC_SEGS
      const u1 = (s + 1) / ARC_SEGS
      const i0 = 1 - u0
      const i1 = 1 - u1
      p0.set(
        i0 * i0 * pA.x + 2 * i0 * u0 * pM.x + u0 * u0 * pB.x,
        i0 * i0 * pA.y + 2 * i0 * u0 * pM.y + u0 * u0 * pB.y,
        i0 * i0 * pA.z + 2 * i0 * u0 * pM.z + u0 * u0 * pB.z,
      )
      p1.set(
        i1 * i1 * pA.x + 2 * i1 * u1 * pM.x + u1 * u1 * pB.x,
        i1 * i1 * pA.y + 2 * i1 * u1 * pM.y + u1 * u1 * pB.y,
        i1 * i1 * pA.z + 2 * i1 * u1 * pM.z + u1 * u1 * pB.z,
      )
      arcPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z)
      arcMeta.push(u0, seed, rad, u1, seed, rad)
    }
  }

  const arcGeo = new THREE.BufferGeometry()
  arcGeo.setAttribute('position', new THREE.Float32BufferAttribute(arcPos, 3))
  arcGeo.setAttribute('aArcMeta', new THREE.Float32BufferAttribute(arcMeta, 3))

  const arcMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uArcPhase: { value: 0 },
      uExcite: { value: 0 },
      uIgnite: { value: 0 },
      uFade: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aArcMeta;
      uniform float uTime;
      uniform float uExcite;
      uniform float uIgnite;
      varying float vAlong;
      varying float vSeed;
      varying vec3 vWorldPos;

      void main() {
        vAlong = aArcMeta.x;
        vSeed = aArcMeta.y;
        float midPinch = sin(vAlong * 3.14159265);
        float amp = (0.018 + uExcite * 0.022 + uIgnite * 0.036) * midPinch;
        vec3 jitter = vec3(
          sin(uTime * 4.8 + vSeed * 3.1 + vAlong * 12.0),
          cos(uTime * 4.3 + vSeed * 2.4 - vAlong * 10.0),
          sin(uTime * 3.9 + vSeed * 1.7 + vAlong * 8.0)
        ) * amp;
        vec4 wp = modelMatrix * vec4(position + jitter, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uArcPhase;
      uniform float uExcite;
      uniform float uIgnite;
      uniform float uFade;
      varying float vAlong;
      varying float vSeed;
      varying vec3 vWorldPos;

      void main() {
        if (uFade < 0.005) discard;
        float nearOpticSoft = smoothstep(0.55, 1.65, length(cameraPosition - vWorldPos));
        float spark = fract(uArcPhase + vSeed * 0.27);
        float d = abs(vAlong - spark);
        float packet = exp(-d * d * mix(55.0, 14.0, uIgnite));
        float idleGate = smoothstep(0.35, 1.0, sin(uTime * 1.6 + vSeed * 2.0) * 0.5 + 0.5 + uExcite * 0.55);

        vec3 cyanCol = vec3(0.48, 0.74, 0.68);
        vec3 voltCol = vec3(0.56, 0.80, 0.68);
        vec3 goldCol = vec3(0.86, 0.70, 0.45);
        vec3 col = mix(cyanCol, mix(voltCol, goldCol, 0.4 * (0.5 + 0.5 * sin(vSeed))), clamp(vAlong + uIgnite * 0.35, 0.0, 1.0));
        col += vec3(0.96) * packet * (0.25 + uIgnite * 0.55);

        float baseVis = mix(0.18 + uExcite * 0.35, 0.88, uIgnite);
        float alpha = (baseVis * mix(idleGate * (0.25 + packet * 0.75), 0.38 + packet * 0.62, uIgnite)) * nearOpticSoft * uFade;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.90));
      }
    `,
  })
  const synapticArcs = new THREE.LineSegments(arcGeo, arcMat)
  synapticArcs.matrixAutoUpdate = false
  synapticArcs.updateMatrix()
  synapticArcs.renderOrder = 5
  root.add(synapticArcs)

  // =========================================================================
  // 5. 3D HELİKAL AKSON SİNİR LİFİ VORTEKS TÜNELİ (36 Sarmal Akson Lifi + 1.600 Warp Fotonu — 2 Draw Call)
  //    (Çizgi film halka hedef tahtası YOK: Lusion / Active Theory tarzı sarmal yaşayan sinir tüneli!)
  // =========================================================================
  const STRAND_COUNT = 28
  const STRAND_SEGS = 96
  const vortexPos: number[] = []
  const vortexMeta: number[] = [] // [uAlong01, strandSeed, twistSign]

  const spPt = new THREE.Vector3()
  const spTan = new THREE.Vector3()
  const upRef = new THREE.Vector3(0, 1, 0)
  const rightVec = new THREE.Vector3()
  const normalVec = new THREE.Vector3()
  const prevV = new THREE.Vector3()
  const curV = new THREE.Vector3()

  for (let i = 0; i < STRAND_COUNT; i++) {
    const baseAngle = (i / STRAND_COUNT) * Math.PI * 2 + (rand() - 0.5) * 0.12
    const twistTurns = (i % 3 === 0 ? -1 : 1) * (1.6 + (i % 4) * 0.28)
    const radJitter = 0.86 + rand() * 0.38
    const seed = rand() * 10.0

    for (let s = 0; s <= STRAND_SEGS; s++) {
      const t = s / STRAND_SEGS
      const splineU = 0.42 + t * 0.52
      cameraSpline.getPointAt(splineU, spPt)
      cameraSpline.getTangentAt(splineU, spTan)

      rightVec.crossVectors(spTan, upRef).normalize()
      normalVec.crossVectors(rightVec, spTan).normalize()

      const funnelR = (0.78 + Math.sin(t * Math.PI) * 0.58 + t * 0.25) * radJitter
      const ang = baseAngle + t * Math.PI * 2 * twistTurns
      const organicRipple = Math.sin(t * 18.0 + seed) * 0.045

      curV
        .copy(spPt)
        .addScaledVector(rightVec, Math.cos(ang) * (funnelR + organicRipple))
        .addScaledVector(normalVec, Math.sin(ang) * (funnelR + organicRipple))

      if (s > 0) {
        const prevT = (s - 1) / STRAND_SEGS
        vortexPos.push(prevV.x, prevV.y, prevV.z, curV.x, curV.y, curV.z)
        vortexMeta.push(prevT, seed, radJitter, t, seed, radJitter)
      }
      prevV.copy(curV)
    }
  }

  const vortexGeo = new THREE.BufferGeometry()
  vortexGeo.setAttribute('position', new THREE.Float32BufferAttribute(vortexPos, 3))
  vortexGeo.setAttribute('aVortex', new THREE.Float32BufferAttribute(vortexMeta, 3))

  const vortexMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uTunnelVis: { value: 0 },
      uWaveProgress: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aVortex;
      varying float vAlong;
      varying float vSeed;
      varying vec3 vWorldPos;
      void main() {
        vAlong = aVortex.x;
        vSeed = aVortex.y;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uTunnelVis;
      uniform float uWaveProgress;
      varying float vAlong;
      varying float vSeed;
      varying vec3 vWorldPos;

      void main() {
        if (uTunnelVis < 0.005) discard;
        float camDist = length(cameraPosition - vWorldPos);
        float nearOpticSoft = smoothstep(0.85, 2.35, camDist);
        // Sinir lifleri boyunca 3D Beyne doğru akan hızlı aksiyon potansiyeli ışık darbeleri
        float head1 = fract(vAlong * 1.4 - uTime * 1.15 + vSeed * 0.37);
        float dP1 = (head1 - 0.5) * 6.5;
        float dW1 = (vAlong - uWaveProgress) * 4.2;
        float pulse = exp(-(dP1 * dP1));
        float waveFront = exp(-(dW1 * dW1));

        vec3 baseFiber = vec3(0.18, 0.28, 0.26);
        vec3 cyanGlow = vec3(0.46, 0.72, 0.64);
        vec3 voltGlow = vec3(0.82, 0.68, 0.46);

        vec3 col = mix(baseFiber, mix(cyanGlow, voltGlow, clamp(waveFront + pulse * 0.5, 0.0, 1.0)), clamp(pulse + waveFront, 0.0, 1.0));
        col += vec3(0.94, 0.96, 0.92) * waveFront * pulse * 0.35;

        float edgeTaper = smoothstep(0.0, 0.14, vAlong) * (1.0 - smoothstep(0.84, 1.0, vAlong));
        float alpha = (0.01 + pulse * 0.065 + waveFront * 0.085) * edgeTaper * nearOpticSoft * uTunnelVis;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.20));
      }
    `,
  })

  const vortexFibers = new THREE.LineSegments(vortexGeo, vortexMat)
  vortexFibers.matrixAutoUpdate = false
  vortexFibers.updateMatrix()
  vortexFibers.renderOrder = 2
  root.add(vortexFibers)

  // Tünel boyunca sakin ve tek yönlü süzülen biyo-foton tozları (monoton faz -> kaydırırken 0 gel-git sıçraması!)
  const STREAK_COUNT = 950
  const streakPos = new Float32Array(STREAK_COUNT * 3)
  const streakSeed = new Float32Array(STREAK_COUNT * 3)

  for (let i = 0; i < STREAK_COUNT; i++) {
    const u = 0.08 + rand() * 0.88
    const ang = rand() * Math.PI * 2
    const rad = 0.82 + Math.pow(rand(), 0.75) * 2.05
    cameraSpline.getPointAt(u, spPt)
    const i3 = i * 3
    streakPos[i3] = spPt.x + Math.cos(ang) * rad
    streakPos[i3 + 1] = spPt.y + Math.sin(ang) * rad
    streakPos[i3 + 2] = spPt.z
    streakSeed[i3] = u
    streakSeed[i3 + 1] = rand()
    streakSeed[i3 + 2] = 0.45 + rand() * 0.75
  }

  const streakGeo = new THREE.BufferGeometry()
  streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3))
  streakGeo.setAttribute('aStreak', new THREE.BufferAttribute(streakSeed, 3))

  const streakMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uStreakPhase: { value: 0 },
      uPixelRatio: { value: 1.5 },
      uTunnelVis: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aStreak;
      uniform float uStreakPhase;
      uniform float uPixelRatio;
      varying float vEnergy;
      varying float vTone;

      void main() {
        vec3 p = position;
        // Monoton artan faz + iki uçta yumuşak kenar sönümlemesi: scroll hızı değişse bile ASLA geri sıçramaz!
        float wrapT = fract(uStreakPhase * 0.22 + aStreak.y);
        float wrapFade = smoothstep(0.0, 0.18, wrapT) * (1.0 - smoothstep(0.82, 1.0, wrapT));
        p.z += (wrapT - 0.5) * 4.2;
        p.x += sin(aStreak.y * 12.0 + uStreakPhase * 0.4) * 0.08;
        p.y += cos(aStreak.y * 9.0 + uStreakPhase * 0.35) * 0.06;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = max(0.8, -mv.z);
        float nearOpticSoft = smoothstep(0.85, 2.2, dist);
        gl_PointSize = clamp((10.5 * aStreak.z * uPixelRatio) / dist, 1.1, 9.5);
        vEnergy = smoothstep(13.5, 2.0, dist) * wrapFade * nearOpticSoft;
        vTone = aStreak.y;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTunnelVis;
      varying float vEnergy;
      varying float vTone;

      void main() {
        float a = vEnergy * uTunnelVis;
        if (a < 0.006) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float core = exp(-d * d * 28.0);
        vec3 volt = vec3(0.56, 0.80, 0.68);
        vec3 cyan = vec3(0.50, 0.76, 0.72);
        vec3 amber = vec3(0.88, 0.72, 0.44);
        vec3 col = vTone < 0.55 ? volt : (vTone < 0.82 ? cyan : amber);
        col = mix(col, vec3(0.98), core * 0.45);
        gl_FragColor = vec4(col, clamp(core * a * 0.64, 0.0, 0.72));
      }
    `,
  })
  const tunnelStreaks = new THREE.Points(streakGeo, streakMat)
  tunnelStreaks.frustumCulled = false
  tunnelStreaks.matrixAutoUpdate = false
  tunnelStreaks.updateMatrix()
  tunnelStreaks.renderOrder = 2
  root.add(tunnelStreaks)

  // =========================================================================
  // 6. PERDE III: YAŞAYAN 3D KORTİKAL BEYİN DOKUSU KORİDORU (u = 0.42..0.90 — Kademeli Kristalleşmeli!)
  // =========================================================================
  const tissuePts: THREE.Vector3[] = []
  for (let i = 0; i <= 28; i++) {
    const u = 0.41 + (i / 28) * 0.49
    tissuePts.push(cameraSpline.getPointAt(u, new THREE.Vector3()))
  }
  const tissueCurve = new THREE.CatmullRomCurve3(tissuePts)
  const tissueGeo = new THREE.TubeGeometry(tissueCurve, 128, 2.38, 52, false)
  const tPos = tissueGeo.attributes.position as THREE.BufferAttribute
  const tUv = tissueGeo.attributes.uv as THREE.BufferAttribute
  const tCenter = new THREE.Vector3()
  const tVert = new THREE.Vector3()
  const tRadDir = new THREE.Vector3()

  for (let i = 0; i < tPos.count; i++) {
    const u = clamp01(tUv.getX(i))
    const v = tUv.getY(i)
    const theta = v * Math.PI * 2
    tissueCurve.getPointAt(u, tCenter)
    tVert.fromBufferAttribute(tPos, i)
    tRadDir.subVectors(tVert, tCenter)
    const baseR = tRadDir.length()
    if (baseR > 0.0001) {
      tRadDir.divideScalar(baseR)
      // Geniş, mimari ve pürüzsüz kortikal kıvrımlar (asla lens önüne keskin buruşuk duvar sokmaz!)
      const flare = smoothstep(0.66, 1.0, u) * 1.85 + (1 - smoothstep(0.0, 0.16, u)) * 0.55
      const ridgeA = Math.sin(theta * 4.0 + u * 22.0 + Math.sin(theta * 2.0 - u * 7.0) * 1.1)
      const ridgeB = Math.cos(theta * 6.0 - u * 30.0 + Math.cos(theta * 3.0) * 0.65)
      const ridgeC = Math.sin(theta * 3.0 + u * 11.0)
      const gyriFold = ridgeA * 0.19 + ridgeB * 0.09 + ridgeC * 0.11
      const newR = Math.max(1.88, baseR + flare + gyriFold)
      tVert.copy(tCenter).addScaledVector(tRadDir, newR)
      tPos.setXYZ(i, tVert.x, tVert.y, tVert.z)
    }
  }
  tPos.needsUpdate = true
  tissueGeo.computeVertexNormals()

  const tissueMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: {
      uTime: { value: 0 },
      uTissueVis: { value: 0 },
      uWalkLocalU: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uTissueVis;
      uniform float uWalkLocalU;
      uniform vec3 uCamPos;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      vec2 tHash2(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453);
      }

      float tNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
        float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
        float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
        float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float tFbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 3; i++) {
          v += a * tNoise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      // Periyodik sarımlı ince histolojik hücre ağı (dikişsiz Voronoi F1 & F2 - F1 zar sınırı)
      vec2 tVoronoi(vec2 x, vec2 period) {
        vec2 n = floor(x);
        vec2 f = fract(x);
        float d1 = 8.0;
        float d2 = 8.0;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 id = mod(n + g + period, period);
            vec2 o = tHash2(id);
            o = 0.5 + 0.42 * sin(uTime * 0.2 + 6.2831 * o);
            vec2 r = g + o - f;
            float d = dot(r, r);
            if (d < d1) {
              d2 = d1;
              d1 = d;
            } else if (d < d2) {
              d2 = d;
            }
          }
        }
        return vec2(sqrt(d1), sqrt(d2) - sqrt(d1));
      }

      void main() {
        if (uTissueVis < 0.005) discard;

        // İnce mikroskobik histoloji dokusu + pürüzsüz analitik gradyan (bulanık dev fayans görünümü YOK!)
        vec2 period = vec2(38.0, 24.0);
        vec2 macroUv = vUv * period;
        float warp = tFbm(macroUv * 0.32 + vec2(uTime * 0.03, 0.0));
        vec2 warpedUv = macroUv + vec2(warp * 1.1, -warp * 0.85);
        vec2 vor = tVoronoi(warpedUv, period);
        float cellWall = smoothstep(0.085, 0.012, vor.y);
        float cellPore = 1.0 - smoothstep(0.0, 0.55, vor.x);
        float fineFbm = tFbm(macroUv * 1.75 + warp * 1.4);

        vec3 toCam = uCamPos - vWorldPos;
        float dist = length(toCam);
        vec3 V = toCam / max(dist, 0.0001);
        float closeDetailMix = smoothstep(4.2, 1.5, dist);
        float microSilky = tFbm(macroUv * 4.0 + vec2(warp * 1.8, -uTime * 0.04));

        // Pürüzsüz sonlu-fark mikro normal
        float fX = tFbm((macroUv + vec2(0.045, 0.0)) * 1.75 + warp * 1.4);
        float fY = tFbm((macroUv + vec2(0.0, 0.045)) * 1.75 + warp * 1.4);
        vec3 baseN = -normalize(vNormalW);
        vec3 refT = abs(baseN.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 tangU = normalize(cross(baseN, refT));
        vec3 tangV = normalize(cross(baseN, tangU));
        vec3 N = normalize(baseN + (tangU * (fX - fineFbm) + tangV * (fY - fineFbm)) * 4.2);

        float nearOpticSoft = smoothstep(0.75, 2.05, dist);

        // Karanlık-alan (dark-field) mikroskopi ışığı: derin obsidyen kontrast + zarif sıcak rim ışık
        float ndv = clamp(dot(N, V), 0.0001, 0.9999);
        vec3 sideLight = normalize(vec3(0.32, 0.68, 0.66));
        float keyDiff = clamp(dot(N, sideLight) * 0.5 + 0.5, 0.0, 1.0);
        float lamp = exp(-dist * 0.165);
        float closeLamp = exp(-dist * 0.36);
        float fresnel = pow(1.0 - ndv, 2.65);
        float sssWrap = pow(1.0 - ndv, 2.15) * (0.35 + 0.65 * cellWall);

        float gyrusCrest = smoothstep(-0.32, 0.58, sin(vUv.y * 25.1327 + vUv.x * 22.0 + sin(vUv.y * 12.56 - vUv.x * 7.0) * 1.1));
        float veinPulse = 0.5 + 0.5 * sin(vUv.x * 18.0 - uTime * 1.05 + warp * 4.2);
        float capillary = cellWall * smoothstep(0.46, 0.94, warp) * (0.35 + 0.65 * veinPulse);

        vec3 sulcusAbyss = vec3(0.008, 0.011, 0.013);
        vec3 gyrusMineral = vec3(0.052, 0.078, 0.074);
        vec3 warmSubsurface = vec3(0.15, 0.095, 0.072);
        vec3 sageCapillary = vec3(0.44, 0.72, 0.60);
        vec3 amberCapillary = vec3(0.84, 0.66, 0.40);

        vec3 tissueBase = mix(sulcusAbyss, mix(gyrusMineral, warmSubsurface, 0.26 + fineFbm * 0.18 + microSilky * 0.12 * closeDetailMix), gyrusCrest * (0.28 + keyDiff * 0.72));
        tissueBase *= 0.82 + cellPore * 0.22 - cellWall * 0.10;

        vec3 col = tissueBase * (0.28 + lamp * 0.92 + closeLamp * 0.35);

        vec3 H = normalize(V + sideLight);
        float wetSpec = pow(max(0.0001, dot(N, H)), 28.0) * (0.14 + cellPore * 0.24 + microSilky * 0.12 * closeDetailMix) * (0.25 + lamp * 0.78);
        col += vec3(0.86, 0.92, 0.89) * wetSpec;

        // Zarif kılcal damar ve rim parıltısı (sisli çamur olmadan derin sinema atmosferi)
        col += mix(vec3(0.24, 0.42, 0.37), vec3(0.64, 0.48, 0.34), 0.38) * (fresnel * 0.42 + sssWrap * 0.24) * (0.22 + lamp * 0.65);
        col += mix(sageCapillary, amberCapillary, 0.35 + 0.35 * sin(vUv.x * 10.0 + uTime * 0.45)) * capillary * (0.32 + lamp * 0.58);

        float buildReveal = smoothstep(vUv.x - 0.22, vUv.x - 0.01, uWalkLocalU + 0.36);
        float dScan = (vUv.x - (uWalkLocalU + 0.3)) * 10.5;
        float scanFrontier = exp(-(dScan * dScan)) * (0.35 + 0.65 * cellWall);
        col += vec3(0.50, 0.78, 0.66) * scanFrontier * 0.26;

        float depthFog = exp(-dist * 0.14);
        float endFade = smoothstep(0.0, 0.13, vUv.x) * (1.0 - smoothstep(0.74, 1.0, vUv.x));
        float alpha = clamp((0.46 + lamp * 0.24 + fresnel * 0.16) * endFade * depthFog * nearOpticSoft * buildReveal * uTissueVis, 0.0, 0.72);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })

  const tissueTunnelMesh = new THREE.Mesh(tissueGeo, tissueMat)
  tissueTunnelMesh.frustumCulled = false
  tissueTunnelMesh.matrixAutoUpdate = false
  tissueTunnelMesh.updateMatrix()
  tissueTunnelMesh.renderOrder = 1
  root.add(tissueTunnelMesh)

  // =========================================================================
  // 6B. ORGANİK 3D DOKU KÖPRÜLERİ & TAVAN TRABEKÜL KEMERLERİ (Tek Birleşik BufferGeometry — 1 Draw Call)
  //     Yürürken başının üstünden ve omuz hizandan geçen somut, nemli biyolojik doku kemerleri!
  // =========================================================================
  const archPosArr: number[] = []
  const archNormArr: number[] = []
  const archIndexArr: number[] = []
  let archVertOffset = 0
  const archA = new THREE.Vector3()
  const archMid = new THREE.Vector3()
  const archB = new THREE.Vector3()
  const ARCH_COUNT = 8

  for (let a = 0; a < ARCH_COUNT; a++) {
    const u = 0.48 + (a / (ARCH_COUNT - 1)) * 0.34
    cameraSpline.getPointAt(u, spPt)
    cameraSpline.getTangentAt(u, spTan)
    rightVec.crossVectors(spTan, upRef).normalize()
    normalVec.crossVectors(rightVec, spTan).normalize()

    // Üst tonoz kemerleri yalnızca tavanı sarar — asla lens önünden dikey mızrak gibi kesmez!
    const angStart = (a % 2 === 0 ? 0.18 : Math.PI - 0.18) + (rand() - 0.5) * 0.22
    const angSpan = (a % 2 === 0 ? 1 : -1) * (1.85 + rand() * 0.45)
    const angMid = angStart + angSpan * 0.5
    const wallR = 2.48 + rand() * 0.18
    const innerArchR = 1.88 + rand() * 0.22

    archA
      .copy(spPt)
      .addScaledVector(rightVec, Math.cos(angStart) * wallR)
      .addScaledVector(normalVec, Math.sin(angStart) * wallR)
      .addScaledVector(spTan, -0.32 + (rand() - 0.5) * 0.24)
    archMid
      .copy(spPt)
      .addScaledVector(rightVec, Math.cos(angMid) * innerArchR)
      .addScaledVector(normalVec, Math.sin(angMid) * innerArchR)
      .addScaledVector(spTan, (rand() - 0.5) * 0.28)
    archB
      .copy(spPt)
      .addScaledVector(rightVec, Math.cos(angStart + angSpan) * wallR)
      .addScaledVector(normalVec, Math.sin(angStart + angSpan) * wallR)
      .addScaledVector(spTan, 0.32 + (rand() - 0.5) * 0.24)

    const bridgeCurve = new THREE.CatmullRomCurve3([archA.clone(), archMid.clone(), archB.clone()])
    const tubeRadius = 0.042 + rand() * 0.022
    const bGeo = new THREE.TubeGeometry(bridgeCurve, 24, tubeRadius, 12, false)
    const bPos = bGeo.attributes.position as THREE.BufferAttribute
    const bNorm = bGeo.attributes.normal as THREE.BufferAttribute
    const bUv = bGeo.attributes.uv as THREE.BufferAttribute
    const bCent = new THREE.Vector3()
    const bTmp = new THREE.Vector3()
    for (let k = 0; k < bPos.count; k++) {
      const bu = clamp01(bUv.getX(k))
      // Yumuşak organik tonoz kalınlığı (sivri cam kırığı ucu YOK)
      const endFade = Math.pow(Math.sin(bu * Math.PI), 0.55)
      const pinch = Math.max(0.12, endFade)
      bridgeCurve.getPointAt(bu, bCent)
      bTmp.fromBufferAttribute(bPos, k).sub(bCent).multiplyScalar(pinch).add(bCent)
      archPosArr.push(bTmp.x, bTmp.y, bTmp.z)
      archNormArr.push(bNorm.getX(k), bNorm.getY(k), bNorm.getZ(k))
    }
    const bIdx = bGeo.index
    if (bIdx) {
      for (let k = 0; k < bIdx.count; k++) {
        archIndexArr.push(bIdx.getX(k) + archVertOffset)
      }
    }
    archVertOffset += bPos.count
    bGeo.dispose()
  }

  const tissueArchesGeo = new THREE.BufferGeometry()
  tissueArchesGeo.setAttribute('position', new THREE.Float32BufferAttribute(archPosArr, 3))
  tissueArchesGeo.setAttribute('normal', new THREE.Float32BufferAttribute(archNormArr, 3))
  tissueArchesGeo.setIndex(archIndexArr)

  const tissueArchesMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uTissueVis: { value: 0 },
      uWalkLocalU: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uTissueVis;
      uniform float uWalkLocalU;
      uniform vec3 uCamPos;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        if (uTissueVis < 0.005) discard;
        vec3 N = normalize(vNormalW);
        vec3 toCam = uCamPos - vWorldPos;
        float dist = length(toCam);
        vec3 V = toCam / max(dist, 0.0001);
        float ndv = clamp(abs(dot(N, V)), 0.0001, 0.9999);
        float fresnel = pow(1.0 - ndv, 2.2);
        float lamp = exp(-dist * 0.19);
        float pulse = 0.5 + 0.5 * sin(vWorldPos.z * 2.2 - uTime * 1.4);

        vec3 coreCol = vec3(0.035, 0.055, 0.052);
        vec3 rimCol = mix(vec3(0.40, 0.68, 0.56), vec3(0.82, 0.65, 0.42), pulse * 0.45);
        vec3 col = mix(coreCol, rimCol, fresnel * 0.78) * (0.35 + lamp * 0.95);
        col += vec3(0.88, 0.92, 0.90) * pow(ndv, 14.0) * 0.16 * lamp;

        float fog = exp(-dist * 0.165);
        float nearOpticSoft = smoothstep(0.85, 2.05, dist);
        float alpha = clamp((0.18 + fresnel * 0.36) * fog * nearOpticSoft * uTissueVis, 0.0, 0.48);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
  const tissueArchesMesh = new THREE.Mesh(tissueArchesGeo, tissueArchesMat)
  tissueArchesMesh.frustumCulled = false
  tissueArchesMesh.matrixAutoUpdate = false
  tissueArchesMesh.updateMatrix()
  tissueArchesMesh.renderOrder = 2
  root.add(tissueArchesMesh)

  // =========================================================================
  // 7. DUVAR KIVRIMLARINA GÖMÜLÜ PİRAMİDAL NÖRON HÜCRE GÖVDELERİ (22 Soma + Çekirdek + Işıyan Dendritler)
  // =========================================================================
  const SOMA_COUNT = 22
  // Apikal konili gerçek piramidal kortikal nöron gövdesi (rastgele taş/yumru değil, canlı nöron çekirdeği!)
  // İndeksli SphereGeometry + kutuplarda sıfırlanan (horiz) bazal form -> hem fasetsiz hem kutup izsiz pürüzsüz nöron
  const somaGeo = new THREE.SphereGeometry(0.105, 36, 26)
  const sPosAttr = somaGeo.attributes.position as THREE.BufferAttribute
  const sV = new THREE.Vector3()
  for (let i = 0; i < sPosAttr.count; i++) {
    sV.fromBufferAttribute(sPosAttr, i)
    const dir = sV.clone().normalize()
    const horiz = Math.hypot(dir.x, dir.z)
    // Üstte zarif apikal dendrit boynu + alt çevrede kutupsuz 3 bazal dendrit omuzu
    const apical = Math.pow(Math.max(0, dir.y), 2.6) * 0.42
    const basalRoots =
      Math.pow(Math.max(0, -dir.y), 1.4) *
      horiz *
      (0.28 * Math.pow(Math.max(0, Math.cos(Math.atan2(dir.z, dir.x) * 3.0)), 2.0))
    const radial = 1.0 + apical * 0.85 + basalRoots * 0.65
    sV.set(sV.x * (1 + basalRoots * 0.9), sV.y * radial, sV.z * (1 + basalRoots * 0.9))
    sPosAttr.setXYZ(i, sV.x, sV.y, sV.z)
  }
  sPosAttr.needsUpdate = true
  somaGeo.computeVertexNormals()

  const somaMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uTissueVis: { value: 0 },
      uWalkLocalU: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vColor;
      void main() {
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.54, 0.76, 0.66);
        #endif
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uTissueVis;
      uniform float uWalkLocalU;
      uniform vec3 uCamPos;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vColor;
      void main() {
        if (uTissueVis < 0.005) discard;
        vec3 N = normalize(vNormalW);
        vec3 toCam = uCamPos - vWorldPos;
        float dist = length(toCam);
        vec3 V = toCam / max(dist, 0.0001);
        float ndv = clamp(abs(dot(N, V)), 0.0001, 0.9999);
        // İki katmanlı biyolojik nöron: parlak iç çekirdek (nükleus) + yarı saydam cam sitoplazma zarı!
        float nucleus = pow(ndv, 6.2);
        float cytoplasm = pow(ndv, 1.9) * 0.34;
        float membraneRim = pow(1.0 - ndv, 2.8);
        float prox = smoothstep(8.2, 1.6, dist);
        float nearOpticSoft = smoothstep(0.65, 1.85, dist);
        float fBase = max(0.0001, 0.5 + 0.5 * sin(uTime * 1.55 + vWorldPos.z * 1.7));
        float fireWave = fBase * fBase * fBase;
        vec3 col = mix(vColor * 0.72, vec3(0.98, 0.96, 0.88), nucleus * (0.78 + fireWave * 0.22));
        col += vColor * membraneRim * (0.55 + fireWave * 0.45);
        float alpha = (nucleus * 0.82 + cytoplasm + membraneRim * 0.46) * (0.2 + prox * 0.72) * nearOpticSoft * uTissueVis;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
      }
    `,
  })
  const somaMesh = new THREE.InstancedMesh(somaGeo, somaMat, SOMA_COUNT)
  somaMesh.frustumCulled = false
  somaMesh.matrixAutoUpdate = false
  somaMesh.updateMatrix()
  somaMesh.renderOrder = 3

  const wallDendritePos: number[] = []
  const wallDendriteMeta: number[] = []
  const somaDummy = new THREE.Object3D()
  const somaColA = new THREE.Color('#89B8A0')
  const somaColB = new THREE.Color('#D4AE74')
  const somaColC = new THREE.Color('#95B8B4')
  const somaOrigin = new THREE.Vector3()
  const somaTarget = new THREE.Vector3()
  const branchPt = new THREE.Vector3()
  const branchNext = new THREE.Vector3()

  for (let i = 0; i < SOMA_COUNT; i++) {
    const u = 0.46 + (i / (SOMA_COUNT - 1)) * 0.40
    cameraSpline.getPointAt(u, spPt)
    cameraSpline.getTangentAt(u, spTan)
    rightVec.crossVectors(spTan, upRef).normalize()
    normalVec.crossVectors(rightVec, spTan).normalize()

    const sidePattern = i % 3 === 0 ? -0.35 : i % 3 === 1 ? Math.PI + 0.35 : Math.PI * 0.5 + (rand() - 0.5) * 0.85
    const wallR = 1.92 + rand() * 0.24
    somaOrigin
      .copy(spPt)
      .addScaledVector(rightVec, Math.cos(sidePattern) * wallR)
      .addScaledVector(normalVec, Math.sin(sidePattern) * wallR)

    somaDummy.position.copy(somaOrigin)
    somaDummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI)
    const sScale = 0.62 + rand() * 0.55
    somaDummy.scale.set(sScale * 1.12, sScale * 0.88, sScale)
    somaDummy.updateMatrix()
    somaMesh.setMatrixAt(i, somaDummy.matrix)
    somaMesh.setColorAt(i, i % 3 === 0 ? somaColA : i % 3 === 1 ? somaColB : somaColC)

    const seed = rand() * 10
    for (let b = 0; b < 4; b++) {
      const bAng = sidePattern + (b - 1.5) * 0.42 + (rand() - 0.5) * 0.2
      const bLen = 0.55 + rand() * 0.75
      // Doku duvarına sarılan ipeksi eğri dendrit lifleri (asla koridor ortasından keskin tel gibi geçmez!)
      const midAng = sidePattern + (bAng - sidePattern) * 0.5
      const wallHugR = wallR * 1.06
      const midPt = spPt
        .clone()
        .addScaledVector(rightVec, Math.cos(midAng) * (wallHugR + 0.08))
        .addScaledVector(normalVec, Math.sin(midAng) * (wallHugR + 0.08))
        .addScaledVector(spTan, (rand() - 0.5) * bLen * 0.45)

      somaTarget
        .copy(spPt)
        .addScaledVector(rightVec, Math.cos(bAng) * wallHugR)
        .addScaledVector(normalVec, Math.sin(bAng) * wallHugR)
        .addScaledVector(spTan, (rand() - 0.5) * bLen)

      const dCurve = new THREE.CatmullRomCurve3([somaOrigin.clone(), midPt, somaTarget.clone()])
      const segs = 16
      for (let s = 0; s < segs; s++) {
        const f0 = s / segs
        const f1 = (s + 1) / segs
        dCurve.getPointAt(f0, branchPt)
        dCurve.getPointAt(f1, branchNext)
        wallDendritePos.push(branchPt.x, branchPt.y, branchPt.z, branchNext.x, branchNext.y, branchNext.z)
        wallDendriteMeta.push(f0, seed, f1, seed)
      }
    }
  }
  somaMesh.instanceMatrix.needsUpdate = true
  if (somaMesh.instanceColor) somaMesh.instanceColor.needsUpdate = true
  root.add(somaMesh)

  const wallDendriteGeo = new THREE.BufferGeometry()
  wallDendriteGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallDendritePos, 3))
  wallDendriteGeo.setAttribute('aWallD', new THREE.Float32BufferAttribute(wallDendriteMeta, 2))
  const wallDendriteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uTissueVis: { value: 0 },
      uWalkLocalU: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aWallD;
      varying float vAlong;
      varying float vSeed;
      varying vec3 vWorldPos;
      void main() {
        vAlong = aWallD.x;
        vSeed = aWallD.y;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uTissueVis;
      uniform float uWalkLocalU;
      uniform vec3 uCamPos;
      varying float vAlong;
      varying float vSeed;
      varying vec3 vWorldPos;
      void main() {
        if (uTissueVis < 0.005) discard;
        float dist = length(uCamPos - vWorldPos);
        float fog = exp(-dist * 0.24);
        float nearOpticSoft = smoothstep(0.75, 2.1, dist);
        float pHead = fract(uTime * 0.45 + vSeed * 0.31);
        float dSpk = (vAlong - pHead) * 6.0;
        float spark = exp(-(dSpk * dSpk));
        vec3 col = mix(vec3(0.32, 0.50, 0.44), vec3(0.84, 0.70, 0.46), spark);
        float alpha = (0.06 + spark * 0.28) * (1.0 - vAlong * 0.6) * fog * nearOpticSoft * uTissueVis;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.42));
      }
    `,
  })
  const wallDendrites = new THREE.LineSegments(wallDendriteGeo, wallDendriteMat)
  wallDendrites.frustumCulled = false
  wallDendrites.matrixAutoUpdate = false
  wallDendrites.updateMatrix()
  wallDendrites.renderOrder = 3
  root.add(wallDendrites)

  // =========================================================================
  // 8. 4 PERDELİ 3D NOKTASAL KELİME HEYKELLERİ (20 nm · SİTİKOLİN · PLASTİSİTE · AXON-01 — 1 Draw Call!)
  // =========================================================================
  const corridorWordsGeo = buildCorridorWordsGeometry(cameraSpline, [
    { text: '20 nm', splineU: 0.21, lateralOffset: -0.14, verticalOffset: 0.15, worldWidth: 2.15, tone: 0 },
    { text: 'SİTİKOLİN', splineU: 0.40, lateralOffset: 0.14, verticalOffset: 0.14, worldWidth: 2.85, tone: 0 },
    { text: 'PLASTİSİTE', splineU: 0.64, lateralOffset: -0.12, verticalOffset: 0.12, worldWidth: 2.95, tone: 1 },
    { text: 'AXON-01', splineU: 0.83, lateralOffset: 0.0, verticalOffset: 0.12, worldWidth: 2.55, tone: 2 },
  ])
  const corridorWordsMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1.5 },
      uCamPos: { value: new THREE.Vector3() },
      uWordsVis: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aWordAnchor;
      attribute vec3 aWordMeta;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform vec3 uCamPos;
      varying float vAlpha;
      varying float vTone;
      varying float vScatter;
      varying float vEdge;

      void main() {
        float seed = aWordMeta.x;
        float tone = aWordMeta.y;
        float edgeVal = aWordMeta.z;

        float anchorDist = length(uCamPos - aWordAnchor);
        // Kameraya 2.2 birimden fazla yaklaşınca harf noktaları stardust gibi zarifçe kenarlara dağılır!
        float scatter = smoothstep(2.25, 0.55, anchorDist);
        vec3 p = position;
        vec3 outDir = normalize(position - aWordAnchor + vec3(0.001, 0.002, 0.001));
        p += outDir * (scatter * 1.15);
        // Harfler uzakta tamamen jilet gibi okunur kalır; yalnızca yaklaşırken mikro organik nefes eklenir
        p += vec3(
          sin(uTime * 1.3 + seed),
          cos(uTime * 1.1 + seed * 1.3),
          sin(uTime * 1.0 - seed * 0.8)
        ) * (0.0025 + scatter * 0.24);

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = max(0.7, -mv.z);
        // Igloo inceliğinde yüksek çözünürlüklü 3D nokta boyutu (asla kaba beyaz bloğa karışmaz!)
        gl_PointSize = clamp((6.8 * edgeVal * (1.0 - scatter * 0.25) * uPixelRatio) / dist, 1.35, 4.8);

        float farFade = smoothstep(9.8, 4.4, anchorDist);
        float nearFade = smoothstep(0.55, 1.5, dist);
        vAlpha = farFade * nearFade * (1.0 - scatter * 0.42);
        vTone = tone;
        vScatter = scatter;
        vEdge = edgeVal;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uWordsVis;
      varying float vAlpha;
      varying float vTone;
      varying float vScatter;
      varying float vEdge;

      void main() {
        float a = vAlpha * uWordsVis;
        if (a < 0.008) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float core = exp(-d * d * 28.0);
        vec3 cSage = vec3(0.58, 0.84, 0.72);
        vec3 cAmber = vec3(0.90, 0.74, 0.48);
        vec3 cBone = vec3(0.96, 0.95, 0.93);
        vec3 base = vTone < 0.5 ? cSage : (vTone < 1.5 ? cAmber : cBone);
        vec3 col = mix(base, vec3(1.0), core * (0.48 + vEdge * 0.24 + vScatter * 0.2));
        float lum = mix(0.68, 1.0, smoothstep(0.7, 1.12, vEdge));
        gl_FragColor = vec4(col, clamp(core * a * lum * 0.92, 0.0, 0.94));
      }
    `,
  })
  const corridorWordsMesh = new THREE.Points(corridorWordsGeo, corridorWordsMat)
  corridorWordsMesh.frustumCulled = false
  corridorWordsMesh.matrixAutoUpdate = false
  corridorWordsMesh.updateMatrix()
  corridorWordsMesh.renderOrder = 5
  root.add(corridorWordsMesh)

  // =========================================================================
  // SIFIR-TAHSİSLİ BİRİNCİ ŞAHIS KAMERA ÖRNEKLEYİCİ & UPDATE DÖNGÜSÜ
  // =========================================================================
  const tmpCamA = new THREE.Vector3()
  const tmpLookA = new THREE.Vector3()
  const tmpTan = new THREE.Vector3()
  const tmpTanNext = new THREE.Vector3()
  const tmpRight = new THREE.Vector3()
  const tmpUp = new THREE.Vector3()
  const lastCamPos = new THREE.Vector3(0, CLEFT_Y, 39.2)
  const dummy = new THREE.Object3D()
  const tmpVPos = new THREE.Vector3()
  let streakPhase = 0
  let dendritePhase = 0
  let arcPhase = 0

  const sampleCamera: SynapticPrologueRig['sampleCamera'] = (
    rawProgress,
    pointerX,
    pointerY,
    heroCamZ,
    isNarrow,
    timeSec,
    walkPhase,
    walkSpeed,
    cameraMode,
    outPos,
    outTarget,
  ) => {
    const p = clamp01(rawProgress)
    flightWaypoints[0].z = isNarrow ? 40.3 : 39.2
    flightWaypoints[0].y = isNarrow ? CLEFT_Y - 0.1 : CLEFT_Y - 0.04
    flightWaypoints[flightWaypoints.length - 1].z = heroCamZ

    const splineU = clamp01(p)
    cameraSpline.getPointAt(splineU, tmpCamA)
    cameraSpline.getTangentAt(splineU, tmpTan).normalize()
    cameraSpline.getTangentAt(Math.min(1.0, splineU + 0.06), tmpTanNext).normalize()
    tmpRight.crossVectors(tmpTan, upRef).normalize()
    tmpUp.crossVectors(tmpRight, tmpTan).normalize()

    const heroLock = smoothstep(0.84, 1.0, p)
    const insideWalk = (1 - heroLock) * smoothstep(0.0, 0.08, p)

    // Viraj eğrilik yönüne göre doğal steadycam / sinematik yatış (banking!)
    const turnCurvature = (tmpTanNext.x - tmpTan.x) * 1.85
    const bankRoll = THREE.MathUtils.clamp(turnCurvature * 0.22, -0.11, 0.11) * insideWalk

    // Cry of Fear benzeri organik birinci şahıs adım + nefes salınımı
    const stepBobY = Math.sin(walkPhase * 9.0) * 0.045 * Math.min(1, walkSpeed * 1.4) * insideWalk
    const stepSwayX = Math.cos(walkPhase * 4.5) * 0.028 * Math.min(1, walkSpeed * 1.4) * insideWalk
    const idleBreathY = Math.sin(timeSec * 1.25) * 0.014 * (1 - heroLock)

    outPos.copy(tmpCamA)
    outPos.addScaledVector(tmpRight, stepSwayX + pointerX * 0.09 * (1 - heroLock))
    outPos.addScaledVector(tmpUp, stepBobY + idleBreathY + pointerY * 0.06 * (1 - heroLock))

    // Ekstra sinematik kamera modları (prolog biterken Hero kamerasına pürüzsüz sıfırlanır)
    const modeWeight = 1 - heroLock
    let extraFov = 0
    let extraRoll = 0
    if (cameraMode === 'wide') {
      // 24mm anamorfik geniş takip çekimi: kıvrımlı kortikal duvarların ve tavan kemerlerinin tamamını kadraja alır
      outPos.addScaledVector(tmpTan, -0.58 * modeWeight)
      outPos.addScaledVector(tmpUp, -0.16 * modeWeight)
      extraFov = 13.0 * modeWeight
      extraRoll = bankRoll * 0.35
    } else if (cameraMode === 'orbit') {
      // Yükseltilmiş süzülen endoskopi / drone takip açısı
      const orbitAng = timeSec * 0.42 + p * 5.2
      outPos.addScaledVector(tmpRight, Math.cos(orbitAng) * 0.56 * modeWeight)
      outPos.addScaledVector(tmpUp, (0.34 + Math.sin(orbitAng * 0.7) * 0.14) * modeWeight)
      outPos.addScaledVector(tmpTan, -0.34 * modeWeight)
      extraFov = 6.5 * modeWeight
      extraRoll = -Math.cos(orbitAng) * 0.048 * modeWeight
    }
    lastCamPos.copy(outPos)

    // Viraj önizlemeli birinci şahıs serbest kafa bakışı (34 birimlik uzun S-rotasına kalibre)
    const lookU = Math.min(1.0, splineU + (cameraMode === 'wide' ? 0.115 : 0.092))
    cameraSpline.getPointAt(lookU, tmpLookA)
    const lookFreedom = (1 - heroLock) * (isNarrow ? 0.45 : 1.0)
    const headYawOffset = pointerX * 1.2 * lookFreedom
    const headPitchOffset = pointerY * 0.72 * lookFreedom

    const cleftFocusMix = 1 - smoothstep(0.0, 0.14, p)
    const initialLookY = isNarrow ? CLEFT_Y - 0.18 : CLEFT_Y - 0.08
    const corridorTargetX = tmpLookA.x * (1 - cleftFocusMix) + tmpRight.x * headYawOffset
    const corridorTargetY = THREE.MathUtils.lerp(tmpLookA.y, initialLookY, cleftFocusMix) + headPitchOffset
    const corridorTargetZ = THREE.MathUtils.lerp(CLEFT_Z - 0.4 - splineU * (CLEFT_Z - 0.4), tmpLookA.z, 1 - cleftFocusMix) + tmpRight.z * headYawOffset

    outTarget.set(
      THREE.MathUtils.lerp(corridorTargetX, 0, heroLock),
      THREE.MathUtils.lerp(corridorTargetY, 0, heroLock),
      THREE.MathUtils.lerp(corridorTargetZ, 0, heroLock),
    )

    // Doğal sinematik lens + virajlarda hafif dolly nefes alışı
    const tissueBell = Math.sin(smoothstep(0.08, 0.96, p) * Math.PI)
    const fov =
      THREE.MathUtils.lerp(43, 38, heroLock) +
      tissueBell * 6.0 +
      Math.abs(turnCurvature) * 1.8 * insideWalk +
      extraFov
    const stepRoll = Math.cos(walkPhase * 4.5) * 0.018 * Math.min(1, walkSpeed * 1.4) * insideWalk
    const headLeanRoll = -pointerX * 0.032 * lookFreedom
    const rollZ = stepRoll + headLeanRoll + bankRoll + extraRoll

    return { fov, rollZ }
  }

  const update = (params: SynapticPrologueUpdateParams) => {
    const p = clamp01(params.progress)
    if (p >= 0.998) {
      root.visible = false
      return
    }
    root.visible = true

    const t = params.timeSec * params.motionScale
    const dt = Math.min(0.05, Math.max(0.001, params.dt))
    const excite = clamp01(params.excitation)

    const cleftFade = 1 - smoothstep(0.14, 0.24, p)
    const igniteBurst = smoothstep(0.01, 0.09, p) * (1 - smoothstep(0.16, 0.26, p))
    const postImpactFlash = smoothstep(0.05, 0.13, p) * (1 - smoothstep(0.18, 0.28, p))
    const tissueVis = smoothstep(0.39, 0.51, p) * (1 - smoothstep(0.84, 0.98, p))
    const tunnelVis = smoothstep(0.41, 0.55, p) * (1 - smoothstep(0.82, 0.98, p))
    const streakVis = smoothstep(0.08, 0.2, p) * (1 - smoothstep(0.86, 0.98, p))
    const warpSpeed = Math.min(1, params.walkSpeed * 0.85)

    // Monoton faz entegrasyonu: hız değişimlerinde sıfır geri sarma / gel-git titremesi!
    streakPhase += dt * (0.28 + warpSpeed * 0.95) * params.motionScale
    dendritePhase += dt * (0.2 + Math.max(excite, igniteBurst) * 0.22) * params.motionScale
    arcPhase += dt * (0.62 + excite * 0.55 + igniteBurst * 1.4) * params.motionScale

    // Perde II: Moleküler Emilim Odası (Sitikolin & L-Teanin kademeli kristalleşme!)
    molecularChamber.update({
      timeSec: params.timeSec,
      progress: p,
      camPos: lastCamPos,
      motionScale: params.motionScale,
    })

    preBulb.visible = cleftFade > 0.005
    postBulb.visible = cleftFade > 0.005
    if (preBulb.visible) {
      preBulb.position.y = CLEFT_Y + 0.15 + Math.sin(t * 0.85) * 0.02 + params.pointerY * 0.035
      postBulb.position.y = CLEFT_Y - 0.14 - Math.sin(t * 0.85) * 0.02 - params.pointerY * 0.028
      preMat.uniforms.uTime.value = t
      preMat.uniforms.uExcite.value = excite
      preMat.uniforms.uFlash.value = igniteBurst
      preMat.uniforms.uFade.value = cleftFade

      postMat.uniforms.uTime.value = t
      postMat.uniforms.uExcite.value = excite
      postMat.uniforms.uFlash.value = postImpactFlash * 1.35
      postMat.uniforms.uFade.value = cleftFade

      receptorMat.uniforms.uTime.value = t
      receptorMat.uniforms.uExcite.value = excite
      receptorMat.uniforms.uFlash.value = postImpactFlash * 1.35
      receptorMat.uniforms.uFade.value = cleftFade
    }

    dendriteLines.visible = cleftFade > 0.005
    if (dendriteLines.visible) {
      dendriteMat.uniforms.uPhase.value = dendritePhase
      dendriteMat.uniforms.uExcite.value = Math.max(excite, igniteBurst)
      dendriteMat.uniforms.uFade.value = cleftFade
    }

    synapticArcs.visible = cleftFade > 0.005
    if (synapticArcs.visible) {
      arcMat.uniforms.uTime.value = t
      arcMat.uniforms.uArcPhase.value = arcPhase
      arcMat.uniforms.uExcite.value = excite
      arcMat.uniforms.uIgnite.value = igniteBurst
      arcMat.uniforms.uFade.value = cleftFade
    }

    vesiclesMesh.visible = cleftFade > 0.005
    if (vesiclesMesh.visible) {
      vesicleMat.uniforms.uFade.value = cleftFade
      const burstProgress = clamp01(p / 0.19)
      for (let i = 0; i < VESICLE_COUNT; i++) {
        const v = vesicles[i]
        if (v.isActiveMessenger) {
          const localT = clamp01((burstProgress - v.delay * 0.55) / 0.65)
          const easeT = localT * localT * (3 - 2 * localT)
          tmpVPos.lerpVectors(v.startPos, v.endPos, easeT)
          const arcBell = Math.sin(easeT * Math.PI)
          tmpVPos.addScaledVector(v.arcOffset, arcBell)
          const idleBob = 1 - easeT
          tmpVPos.x += Math.sin(t * 1.4 + v.phase) * 0.022 * idleBob + params.pointerX * 0.045 * excite * idleBob
          tmpVPos.y += Math.cos(t * 1.2 + v.phase * 1.4) * 0.022 * idleBob + params.pointerY * 0.038 * excite * idleBob
          tmpVPos.z += Math.sin(t * 1.05 + v.phase * 0.8) * 0.02 * idleBob

          dummy.position.copy(tmpVPos)
          dummy.scale.setScalar(v.scale * (1 + arcBell * 0.42))
        } else {
          tmpVPos.copy(v.startPos)
          tmpVPos.x += Math.sin(t * 0.35 + v.phase) * 0.07 - params.pointerX * 0.14
          tmpVPos.y += Math.cos(t * 0.3 + v.phase * 1.2) * 0.06 - params.pointerY * 0.11
          dummy.position.copy(tmpVPos)
          dummy.scale.setScalar(v.scale)
        }
        dummy.updateMatrix()
        vesiclesMesh.setMatrixAt(i, dummy.matrix)
      }
      vesiclesMesh.instanceMatrix.needsUpdate = true
    }

    tissueTunnelMesh.visible = tissueVis > 0.005
    tissueArchesMesh.visible = tissueVis > 0.005
    somaMesh.visible = tissueVis > 0.005
    wallDendrites.visible = tissueVis > 0.005
    if (tissueTunnelMesh.visible) {
      tissueMat.uniforms.uTime.value = t
      tissueMat.uniforms.uTissueVis.value = tissueVis
      tissueMat.uniforms.uWalkLocalU.value = clamp01((p - 0.41) / 0.49)
      tissueMat.uniforms.uCamPos.value.copy(lastCamPos)

      tissueArchesMat.uniforms.uTime.value = t
      tissueArchesMat.uniforms.uTissueVis.value = tissueVis
      tissueArchesMat.uniforms.uCamPos.value.copy(lastCamPos)

      somaMat.uniforms.uTime.value = t
      somaMat.uniforms.uTissueVis.value = tissueVis
      somaMat.uniforms.uCamPos.value.copy(lastCamPos)

      wallDendriteMat.uniforms.uTime.value = t
      wallDendriteMat.uniforms.uTissueVis.value = tissueVis
      wallDendriteMat.uniforms.uCamPos.value.copy(lastCamPos)
    }

    const wordsVis = smoothstep(0.08, 0.22, p) * (1 - smoothstep(0.84, 0.98, p))
    corridorWordsMesh.visible = wordsVis > 0.005
    if (corridorWordsMesh.visible) {
      corridorWordsMat.uniforms.uTime.value = t
      corridorWordsMat.uniforms.uPixelRatio.value = params.pixelRatio
      corridorWordsMat.uniforms.uCamPos.value.copy(lastCamPos)
      corridorWordsMat.uniforms.uWordsVis.value = wordsVis
    }

    vortexFibers.visible = tunnelVis > 0.005
    tunnelStreaks.visible = streakVis > 0.005
    if (vortexFibers.visible) {
      vortexMat.uniforms.uTime.value = t
      vortexMat.uniforms.uTunnelVis.value = tunnelVis
      vortexMat.uniforms.uWaveProgress.value = clamp01((p - 0.42) / 0.52)
    }
    if (tunnelStreaks.visible) {
      streakMat.uniforms.uStreakPhase.value = streakPhase
      streakMat.uniforms.uPixelRatio.value = params.pixelRatio
      streakMat.uniforms.uTunnelVis.value = streakVis
    }
  }

  const dispose = () => {
    molecularChamber.dispose()
    preGeo.dispose()
    postGeo.dispose()
    preMat.dispose()
    postMat.dispose()
    receptorGeo.dispose()
    receptorMat.dispose()
    dendriteGeo.dispose()
    dendriteMat.dispose()
    vesicleGeo.dispose()
    vesicleMat.dispose()
    arcGeo.dispose()
    arcMat.dispose()
    vortexGeo.dispose()
    vortexMat.dispose()
    streakGeo.dispose()
    streakMat.dispose()
    tissueGeo.dispose()
    tissueMat.dispose()
    tissueArchesGeo.dispose()
    tissueArchesMat.dispose()
    somaGeo.dispose()
    somaMat.dispose()
    wallDendriteGeo.dispose()
    wallDendriteMat.dispose()
    corridorWordsGeo.dispose()
    corridorWordsMat.dispose()
  }

  return { root, sampleCamera, update, dispose }
}
