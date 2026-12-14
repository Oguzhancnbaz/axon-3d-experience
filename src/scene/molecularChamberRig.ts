import * as THREE from 'three'

export interface MolecularChamberUpdateParams {
  timeSec: number
  progress: number
  camPos: THREE.Vector3
  motionScale: number
}

export interface MolecularChamberRig {
  root: THREE.Group
  update: (params: MolecularChamberUpdateParams) => void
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
 * Perde II · 3D Moleküler Emilim Odası (Sitikolin & L-Teanin Altıgen Halka Kafesleri + Lipid Taşıyıcı Küreler):
 * - Kullanıcı sinaptik aralıktan geçtikten sonra yalnızca akson tüpünde yürümez;
 *   etrafında adım adım kristalleşerek kurulan (progressive assembly) 3D aromatik halka molekülleri,
 *   kovalent bağ kafesleri ve yarı saydam fosfolipid taşıyıcı kürelerin arasından geçer.
 * - Toplam yalnızca 3 draw call (Atom InstancedMesh + Kovalent Bağ LineSegments + Lipid Küre InstancedMesh).
 */
export function createMolecularChamberRig(curve: THREE.CatmullRomCurve3): MolecularChamberRig {
  const rand = mulberry32(4102026)
  const root = new THREE.Group()

  const upRef = new THREE.Vector3(0, 1, 0)
  const spPt = new THREE.Vector3()
  const spTan = new THREE.Vector3()
  const right = new THREE.Vector3()
  const up = new THREE.Vector3()
  const localPos = new THREE.Vector3()
  const worldPos = new THREE.Vector3()

  // =========================================================================
  // 1. 18 ADET 3D MOLEKÜLER KAFES (Altıgen/Beşgen Aromatik Halka + Yan Zincir + Kovalent Bağlar)
  // =========================================================================
  const CLUSTER_COUNT = 18
  interface AtomEntry {
    pos: THREE.Vector3
    radius: number
    revealU: number
    tone: number
    phase: number
  }
  const atoms: AtomEntry[] = []
  const bondPos: number[] = []
  const bondMeta: number[] = [] // [revealU, along01, seed]

  const quat = new THREE.Quaternion()
  const euler = new THREE.Euler()

  for (let c = 0; c < CLUSTER_COUNT; c++) {
    const t = c / (CLUSTER_COUNT - 1)
    const splineU = 0.17 + t * 0.34 // 0.17 .. 0.51 arası moleküler koridor
    curve.getPointAt(splineU, spPt)
    curve.getTangentAt(splineU, spTan).normalize()
    right.crossVectors(spTan, upRef).normalize()
    up.crossVectors(right, spTan).normalize()

    // S-kıvrımının her iki yanında ve tavanında güvenli geçiş açıklığı bırakarak (r = 1.15..2.05) konumlan
    const sideAngle =
      (c % 2 === 0 ? 0.15 : Math.PI - 0.15) + (rand() - 0.5) * 1.15 + (c % 3 === 0 ? 0.55 : -0.35)
    const radialDist = 1.12 + rand() * 0.92
    const center = spPt
      .clone()
      .addScaledVector(right, Math.cos(sideAngle) * radialDist)
      .addScaledVector(up, Math.sin(sideAngle) * radialDist)

    euler.set(rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2)
    quat.setFromEuler(euler)

    // Her küme: CDP-Kolin (Sitikolin) ilhamlı 6-üyeli pirimidin halkası + bağlı 5-üyeli riboz halkası + altın fosfat köprüsü
    const ringRadius = 0.24 + rand() * 0.1
    const ringSides = 6
    const ringWorlds: THREE.Vector3[] = []
    const baseRevealU = splineU - 0.14

    for (let k = 0; k < ringSides; k++) {
      const ang = (k / ringSides) * Math.PI * 2
      localPos.set(Math.cos(ang) * ringRadius, Math.sin(ang) * ringRadius, Math.sin(ang * 2) * 0.025)
      localPos.applyQuaternion(quat)
      worldPos.copy(center).add(localPos)
      const pCopy = worldPos.clone()
      ringWorlds.push(pCopy)
      atoms.push({
        pos: pCopy,
        radius: k % 2 === 0 ? 1.05 : 0.78,
        revealU: baseRevealU + (k / ringSides) * 0.04,
        tone: k === 0 || k === 3 ? 2 : 0, // Azot: kemik beyazı, Karbon: botanik adaçayı
        phase: rand() * Math.PI * 2,
      })
    }

    const seed = rand() * 10
    for (let k = 0; k < ringSides; k++) {
      const a = ringWorlds[k]
      const b = ringWorlds[(k + 1) % ringSides]
      const bReveal = baseRevealU + (k / ringSides) * 0.045
      bondPos.push(a.x, a.y, a.z, b.x, b.y, b.z)
      bondMeta.push(bReveal, 0, seed + k, bReveal + 0.015, 1, seed + k)
    }

    // Bağlı 5-üyeli riboz şeker halkası + parlayan sıcak altın difosfat köprüsü (gerçek biyokimya silueti!)
    const riboseCenterLocal = new THREE.Vector3(ringRadius * 1.95, 0.06, 0).applyQuaternion(quat)
    const riboseCenter = center.clone().add(riboseCenterLocal)
    const riboseR = ringRadius * 0.76
    const riboseWorlds: THREE.Vector3[] = []
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 + Math.PI
      localPos.set(Math.cos(ang) * riboseR, Math.sin(ang) * riboseR, Math.cos(ang) * 0.03)
      localPos.applyQuaternion(quat)
      const pCopy = riboseCenter.clone().add(localPos)
      riboseWorlds.push(pCopy)
      atoms.push({
        pos: pCopy,
        radius: k === 2 ? 1.2 : 0.72,
        revealU: baseRevealU + 0.035 + (k / 5) * 0.03,
        tone: k === 2 ? 1 : 0, // Fosfat bağlantısı sıcak şampanya altın!
        phase: rand() * Math.PI * 2,
      })
    }
    // Pirimidin <-> Riboz glikozidik bağı
    bondPos.push(
      ringWorlds[0].x,
      ringWorlds[0].y,
      ringWorlds[0].z,
      riboseWorlds[0].x,
      riboseWorlds[0].y,
      riboseWorlds[0].z,
    )
    bondMeta.push(baseRevealU + 0.03, 0, seed + 12, baseRevealU + 0.045, 1, seed + 12)
    for (let k = 0; k < 5; k++) {
      const a = riboseWorlds[k]
      const b = riboseWorlds[(k + 1) % 5]
      bondPos.push(a.x, a.y, a.z, b.x, b.y, b.z)
      bondMeta.push(baseRevealU + 0.04, 0, seed + 15 + k, baseRevealU + 0.055, 1, seed + 15 + k)
    }

    // Difosfat kolin kuyruğu (P - O - P - Kolin ucu)
    const tailAnchor = riboseWorlds[2]
    const tailDir = riboseCenter.clone().sub(center).normalize()
    const p1 = tailAnchor.clone().addScaledVector(tailDir, ringRadius * 0.92)
    const p2 = p1.clone().addScaledVector(tailDir, ringRadius * 0.82).addScaledVector(up, 0.08)
    atoms.push(
      { pos: p1, radius: 1.24, revealU: baseRevealU + 0.055, tone: 1, phase: rand() * Math.PI * 2 },
      { pos: p2, radius: 1.02, revealU: baseRevealU + 0.068, tone: 2, phase: rand() * Math.PI * 2 },
    )
    bondPos.push(tailAnchor.x, tailAnchor.y, tailAnchor.z, p1.x, p1.y, p1.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z)
    bondMeta.push(
      baseRevealU + 0.05,
      0,
      seed + 25,
      baseRevealU + 0.06,
      1,
      seed + 25,
      baseRevealU + 0.06,
      0,
      seed + 26,
      baseRevealU + 0.072,
      1,
      seed + 26,
    )
  }

  // Atom InstancedMesh (1 Draw Call)
  const atomGeo = new THREE.SphereGeometry(0.048, 16, 12)
  const aRevealArr = new Float32Array(atoms.length)
  const aToneArr = new Float32Array(atoms.length)
  const aPhaseArr = new Float32Array(atoms.length)
  for (let i = 0; i < atoms.length; i++) {
    aRevealArr[i] = atoms[i].revealU
    aToneArr[i] = atoms[i].tone
    aPhaseArr[i] = atoms[i].phase
  }
  atomGeo.setAttribute('aRevealU', new THREE.InstancedBufferAttribute(aRevealArr, 1))
  atomGeo.setAttribute('aTone', new THREE.InstancedBufferAttribute(aToneArr, 1))
  atomGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(aPhaseArr, 1))

  const atomMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uVis: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      attribute float aRevealU;
      attribute float aTone;
      attribute float aPhase;
      uniform float uTime;
      uniform float uProgress;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vTone;
      varying float vBuild;
      varying float vSpark;

      void main() {
        // Kullanıcı yürüdükçe moleküller önünde 0 -> 1 ölçekle kristalleşip yerine oturur!
        float build = smoothstep(aRevealU - 0.06, aRevealU + 0.06, uProgress);
        float easeBuild = build * build * (3.0 - 2.0 * build);
        float dPul = (uProgress - (aRevealU + 0.02)) * 22.0;
        float pulse = exp(-(dPul * dPul));

        vec3 scaledLocal = position * (0.001 + easeBuild * (1.0 + pulse * 0.35));
        vec4 wp = modelMatrix * instanceMatrix * vec4(scaledLocal, 1.0);
        // Hafif moleküler titreşim
        wp.y += sin(uTime * 1.1 + aPhase) * 0.028 * easeBuild;
        wp.x += cos(uTime * 0.9 + aPhase * 1.3) * 0.018 * easeBuild;

        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vTone = aTone;
        vBuild = easeBuild;
        vSpark = pulse;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uVis;
      uniform vec3 uCamPos;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vTone;
      varying float vBuild;
      varying float vSpark;

      void main() {
        float vis = uVis * vBuild;
        if (vis < 0.01) discard;
        vec3 toCam = uCamPos - vWorldPos;
        float dist = length(toCam);
        vec3 V = toCam / max(dist, 0.0001);
        vec3 N = normalize(vNormalW);

        float ndv = clamp(abs(dot(N, V)), 0.0001, 0.9999);
        float core = pow(ndv, 3.2);
        float rim = pow(1.0 - ndv, 2.1);
        float nearOpticSoft = smoothstep(0.6, 1.7, dist);
        float fog = exp(-dist * 0.115);

        vec3 cSage = vec3(0.54, 0.80, 0.68);
        vec3 cAmber = vec3(0.88, 0.72, 0.46);
        vec3 cBone = vec3(0.86, 0.90, 0.89);
        vec3 base = vTone < 0.5 ? cSage : (vTone < 1.5 ? cAmber : cBone);

        vec3 col = mix(base * 0.65, vec3(0.98, 0.99, 0.97), core * 0.62 + vSpark * 0.55);
        col += base * rim * 0.75;
        float alpha = (core * 0.56 + rim * 0.48 + vSpark * 0.35) * fog * nearOpticSoft * vis;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
      }
    `,
  })

  const atomMesh = new THREE.InstancedMesh(atomGeo, atomMat, atoms.length)
  atomMesh.frustumCulled = false
  atomMesh.matrixAutoUpdate = false
  const dummy = new THREE.Object3D()
  for (let i = 0; i < atoms.length; i++) {
    dummy.position.copy(atoms[i].pos)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.setScalar(atoms[i].radius)
    dummy.updateMatrix()
    atomMesh.setMatrixAt(i, dummy.matrix)
  }
  atomMesh.instanceMatrix.needsUpdate = true
  atomMesh.updateMatrix()
  atomMesh.renderOrder = 3
  root.add(atomMesh)

  // Kovalent Bağ Kafesleri LineSegments (1 Draw Call)
  const bondGeo = new THREE.BufferGeometry()
  bondGeo.setAttribute('position', new THREE.Float32BufferAttribute(bondPos, 3))
  bondGeo.setAttribute('aBond', new THREE.Float32BufferAttribute(bondMeta, 3))

  const bondMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uVis: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aBond;
      varying float vRevealU;
      varying float vAlong;
      varying float vSeed;
      varying vec3 vWorldPos;
      void main() {
        vRevealU = aBond.x;
        vAlong = aBond.y;
        vSeed = aBond.z;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform float uVis;
      uniform vec3 uCamPos;
      varying float vRevealU;
      varying float vAlong;
      varying float vSeed;
      varying vec3 vWorldPos;

      void main() {
        if (uVis < 0.008) discard;
        // Bağ çizgisi kullanıcı ilerledikçe uçtan uca canlı olarak örülür!
        float build = smoothstep(vRevealU - 0.04, vRevealU + 0.055, uProgress);
        if (build < 0.01) discard;

        float dist = length(uCamPos - vWorldPos);
        float nearOpticSoft = smoothstep(0.65, 1.85, dist);
        float fog = exp(-dist * 0.125);

        float head = fract(uTime * 0.35 + vSeed * 0.17);
        float dSp = (vAlong - head) * 5.0;
        float dFr = (uProgress - (vRevealU + 0.01)) * 24.0;
        float spark = exp(-(dSp * dSp));
        float buildFrontier = exp(-(dFr * dFr));

        vec3 col = mix(vec3(0.46, 0.72, 0.62), vec3(0.88, 0.74, 0.48), spark * 0.65 + buildFrontier * 0.45);
        col += vec3(0.95) * buildFrontier * 0.4;
        float alpha = (0.18 + spark * 0.34 + buildFrontier * 0.38) * build * fog * nearOpticSoft * uVis;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.72));
      }
    `,
  })
  const bondLines = new THREE.LineSegments(bondGeo, bondMat)
  bondLines.frustumCulled = false
  bondLines.matrixAutoUpdate = false
  bondLines.updateMatrix()
  bondLines.renderOrder = 2
  root.add(bondLines)

  // =========================================================================
  // 2. 14 ADET YARI SAYDAM FOSFOLİPİD TAŞIYICI BİYO-KÜRE (1 Draw Call)
  // =========================================================================
  const CARRIER_COUNT = 14
  const carrierGeo = new THREE.SphereGeometry(0.24, 24, 18)
  const cReveal = new Float32Array(CARRIER_COUNT)
  const cSeed = new Float32Array(CARRIER_COUNT)
  for (let i = 0; i < CARRIER_COUNT; i++) {
    const u = 0.19 + (i / (CARRIER_COUNT - 1)) * 0.34
    cReveal[i] = u - 0.13
    cSeed[i] = rand() * Math.PI * 2
  }
  carrierGeo.setAttribute('aRevealU', new THREE.InstancedBufferAttribute(cReveal, 1))
  carrierGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(cSeed, 1))

  const carrierMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uVis: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      attribute float aRevealU;
      attribute float aSeed;
      uniform float uTime;
      uniform float uProgress;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      varying float vBuild;

      void main() {
        float build = smoothstep(aRevealU - 0.06, aRevealU + 0.07, uProgress);
        float ease = build * build * (3.0 - 2.0 * build);
        vLocalPos = position;
        vec3 p = position * (0.001 + ease);
        vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
        wp.y += sin(uTime * 0.65 + aSeed) * 0.07 * ease;
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vBuild = ease;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uVis;
      uniform vec3 uCamPos;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      varying float vBuild;

      void main() {
        float vis = uVis * vBuild;
        if (vis < 0.01) discard;
        vec3 toCam = uCamPos - vWorldPos;
        float dist = length(toCam);
        vec3 V = toCam / max(dist, 0.0001);
        vec3 N = normalize(vNormalW);

        float ndv = clamp(abs(dot(N, V)), 0.0001, 0.9999);
        // Çift katmanlı fosfolipid lipozom: dışarıda şeffaf cam zar + merkezde parlayan altın Sitikolin yükü!
        float fresnel = pow(1.0 - ndv, 3.0);
        float activeCore = pow(ndv, 7.2);
        float innerHalo = pow(ndv, 2.8) * 0.3;
        float nearOpticSoft = smoothstep(0.75, 2.0, dist);
        float fog = exp(-dist * 0.11);

        // Fosfolipid zar üzerinde ince hücresel çift tabaka deseni
        float biBase = max(0.0001, 0.5 + 0.5 * sin(vLocalPos.x * 32.0 + vLocalPos.y * 28.0 - uTime * 0.9));
        float bilayer = biBase * biBase * biBase;
        vec3 membraneCol = mix(vec3(0.42, 0.72, 0.60), vec3(0.86, 0.74, 0.50), fresnel * 0.45);
        vec3 payloadCol = vec3(0.95, 0.80, 0.48);
        vec3 col = mix(membraneCol, payloadCol, clamp(activeCore * 1.15 + innerHalo * 0.65, 0.0, 1.0));
        col += vec3(0.98, 0.99, 0.96) * (pow(1.0 - ndv, 6.5) * 0.52 + activeCore * 0.65);
        float alpha = (fresnel * 0.48 + activeCore * 0.62 + innerHalo * 0.25 + bilayer * 0.06) * fog * nearOpticSoft * vis;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.82));
      }
    `,
  })

  const carrierMesh = new THREE.InstancedMesh(carrierGeo, carrierMat, CARRIER_COUNT)
  carrierMesh.frustumCulled = false
  carrierMesh.matrixAutoUpdate = false
  for (let i = 0; i < CARRIER_COUNT; i++) {
    const u = 0.19 + (i / (CARRIER_COUNT - 1)) * 0.34
    curve.getPointAt(u, spPt)
    curve.getTangentAt(u, spTan).normalize()
    right.crossVectors(spTan, upRef).normalize()
    up.crossVectors(right, spTan).normalize()

    const ang = (i % 2 === 0 ? -0.45 : Math.PI + 0.45) + (rand() - 0.5) * 0.85
    const rad = 1.32 + rand() * 0.88
    dummy.position
      .copy(spPt)
      .addScaledVector(right, Math.cos(ang) * rad)
      .addScaledVector(up, Math.sin(ang) * rad)
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, 0)
    const sc = 0.68 + rand() * 0.85
    dummy.scale.setScalar(sc)
    dummy.updateMatrix()
    carrierMesh.setMatrixAt(i, dummy.matrix)
  }
  carrierMesh.instanceMatrix.needsUpdate = true
  carrierMesh.updateMatrix()
  carrierMesh.renderOrder = 2
  root.add(carrierMesh)

  // =========================================================================
  // 3. 3D KAN-BEYİN BARİYERİ (BBB) ENDOTELYAL ZAR GEÇİDİ (u = 0.455 — 2 Draw Call)
  //    Sitikolin odasından kortikal dokuya geçişte hücresel sıkı-bağlantılı (tight-junction)
  //    endotelyal damar duvarı genişleyerek canlı bir biyolojik eşik açar!
  // =========================================================================
  const BBB_U = 0.455
  const bbbCenter = curve.getPointAt(BBB_U, new THREE.Vector3())
  const bbbApproach = curve.getPointAt(BBB_U - 0.08, new THREE.Vector3())
  const bbbNormal = bbbApproach.clone().sub(bbbCenter).normalize()
  const bbbRight = new THREE.Vector3().crossVectors(upRef, bbbNormal).normalize()
  const bbbUp = new THREE.Vector3().crossVectors(bbbNormal, bbbRight).normalize()
  const bbbBasis = new THREE.Matrix4().makeBasis(bbbRight, bbbUp, bbbNormal)
  const bbbGroup = new THREE.Group()
  bbbGroup.position.copy(bbbCenter)
  bbbGroup.quaternion.setFromRotationMatrix(bbbBasis)
  bbbGroup.updateMatrix()
  root.add(bbbGroup)

  // Katman A: Organik endotelyal damar lümeni (hücresel Voronoi sıkı-bağlantı duvarı)
  const bbbRingGeo = new THREE.TorusGeometry(1.32, 0.44, 30, 88)
  const bbbRingMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpen: { value: 0 },
      uVis: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpen;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying float vOpen;

      void main() {
        vUv = uv;
        float openEase = uOpen * uOpen * (3.0 - 2.0 * uOpen);
        vOpen = openEase;

        // Endotelyal lümen kullanıcı yaklaştıkça dairesel biçimde nefes alarak genişler
        float theta = uv.x * 6.2831853;
        float phi = uv.y * 6.2831853;
        float organicWave = sin(theta * 5.0 + uTime * 0.45) * 0.055 + cos(theta * 3.0 - uTime * 0.32) * 0.04;

        // Torus merkezi dışa açılırken tüp duvarı hafifçe geriye ve dışa yuvarlanır
        float expandScale = mix(0.76, 1.56, openEase);
        vec3 p = position;
        p.xy *= expandScale;
        p.xy += normalize(p.xy + vec2(0.0001)) * organicWave;
        // Geçiş derinliği için endotel zarını hafif huni formuna sok
        p.z *= mix(1.55, 2.25, openEase);
        p.z -= sin(phi) * 0.14 * openEase;

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uVis;
      uniform vec3 uCamPos;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying float vOpen;

      vec2 hash22(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453);
      }

      // Periyodik torus sarımlı hücresel endotel sıkı-bağlantı (tight-junction) Voronoi deseni
      vec2 endoVoronoi(vec2 x, vec2 period) {
        vec2 n = floor(x);
        vec2 f = fract(x);
        float md = 8.0;
        float md2 = 8.0;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 id = mod(n + g + period, period);
            vec2 o = hash22(id);
            o = 0.5 + 0.42 * sin(uTime * 0.25 + 6.2831 * o);
            vec2 r = g + o - f;
            float d = dot(r, r);
            if (d < md) {
              md2 = md;
              md = d;
            } else if (d < md2) {
              md2 = d;
            }
          }
        }
        return vec2(sqrt(md), sqrt(md2) - sqrt(md));
      }

      void main() {
        if (uVis < 0.008) discard;
        vec3 toCam = uCamPos - vWorldPos;
        float dist = length(toCam);
        vec3 V = toCam / max(dist, 0.0001);
        vec3 N = normalize(vNormalW);

        float ndv = clamp(abs(dot(N, V)), 0.0001, 0.9999);
        float fresnel = pow(1.0 - ndv, 2.5);
        float rimRazor = pow(1.0 - ndv, 6.2);
        float nearOpticSoft = smoothstep(0.65, 1.85, dist);
        float fog = exp(-dist * 0.105);

        // Periyodik torus UV ile dikişsiz endotel hücre duvarları
        vec2 period = vec2(18.0, 6.0);
        vec2 cellUv = vUv * period;
        vec2 vor = endoVoronoi(cellUv, period);
        float tightJunction = smoothstep(0.12, 0.015, vor.y);
        float cellNucleus = smoothstep(0.28, 0.0, vor.x) * 0.35;

        // İç açıklık dudak vurgusu (lümen kenarı)
        float innerRim = pow(max(0.0001, 0.5 + 0.5 * cos(vUv.y * 6.2831853 - 3.14159)), 2.2);
        float twBase = max(0.0001, 0.5 + 0.5 * sin(vUv.x * 37.699 - uTime * 1.65));
        float transportWave = twBase * twBase * twBase * twBase;

        // Koyu füme biyolojik zar gövdesi + sıkı-bağlantı adaçayı/kehribar damarları
        vec3 wallObsidian = vec3(0.055, 0.085, 0.082);
        vec3 sageJunction = vec3(0.48, 0.78, 0.65);
        vec3 amberTransport = vec3(0.90, 0.74, 0.45);

        vec3 seamCol = mix(sageJunction, amberTransport, clamp(innerRim * (0.4 + vOpen * 0.55) + transportWave * 0.35, 0.0, 1.0));
        vec3 col = mix(wallObsidian, seamCol * 0.85, clamp(tightJunction * 0.78 + fresnel * 0.52 + cellNucleus * 0.35, 0.0, 1.0));
        col += seamCol * (tightJunction * (0.45 + vOpen * 0.38) + innerRim * transportWave * 0.32);
        col += vec3(0.95, 0.98, 0.96) * (rimRazor * 0.52 + innerRim * tightJunction * 0.25);

        float alpha = clamp((0.36 + fresnel * 0.46 + tightJunction * 0.32 + innerRim * 0.16) * fog * nearOpticSoft * uVis, 0.0, 0.86);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })

  const bbbRingMesh = new THREE.Mesh(bbbRingGeo, bbbRingMat)
  bbbRingMesh.frustumCulled = false
  bbbRingMesh.renderOrder = 3
  bbbGroup.add(bbbRingMesh)

  // Katman B: İç seçici taşıma protein halkası (ince optik claudin / occludin ışık eşiği — 1 Draw Call)
  const bbbSealGeo = new THREE.TorusGeometry(0.96, 0.012, 12, 96)
  const bbbSealMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpen: { value: 0 },
      uVis: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpen;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying float vOpen;
      void main() {
        vUv = uv;
        float openEase = uOpen * uOpen * (3.0 - 2.0 * uOpen);
        vOpen = openEase;
        float expand = mix(0.72, 1.66, openEase);
        vec3 p = position;
        p.xy *= expand;
        p.z += sin(uv.x * 25.1327 + uTime * 1.2) * 0.045 * (1.0 - openEase * 0.4);
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uVis;
      uniform vec3 uCamPos;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying float vOpen;
      void main() {
        if (uVis < 0.008) discard;
        float dist = length(uCamPos - vWorldPos);
        float nearOpticSoft = smoothstep(0.55, 1.55, dist);
        float fog = exp(-dist * 0.11);
        float pulse = 0.55 + 0.45 * sin(vUv.x * 37.699 - uTime * 2.4);
        vec3 col = mix(vec3(0.54, 0.84, 0.70), vec3(0.94, 0.78, 0.48), clamp(0.35 + vOpen * 0.55 + pulse * 0.2, 0.0, 1.0));
        float alpha = (0.32 + pulse * 0.32) * (1.0 - vOpen * 0.25) * fog * nearOpticSoft * uVis;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.68));
      }
    `,
  })
  const bbbSealMesh = new THREE.Mesh(bbbSealGeo, bbbSealMat)
  bbbSealMesh.frustumCulled = false
  bbbSealMesh.renderOrder = 4
  bbbGroup.add(bbbSealMesh)

  const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
  const sstep = (a: number, b: number, x: number) => {
    const t = clamp01((x - a) / (b - a))
    return t * t * (3 - 2 * t)
  }

  const update = (p: MolecularChamberUpdateParams) => {
    const vis = sstep(0.08, 0.2, p.progress) * (1 - sstep(0.54, 0.68, p.progress))
    root.visible = vis > 0.005
    if (!root.visible) return

    const t = p.timeSec * p.motionScale
    atomMat.uniforms.uTime.value = t
    atomMat.uniforms.uProgress.value = p.progress
    atomMat.uniforms.uVis.value = vis
    atomMat.uniforms.uCamPos.value.copy(p.camPos)

    bondMat.uniforms.uTime.value = t
    bondMat.uniforms.uProgress.value = p.progress
    bondMat.uniforms.uVis.value = vis
    bondMat.uniforms.uCamPos.value.copy(p.camPos)

    carrierMat.uniforms.uTime.value = t
    carrierMat.uniforms.uProgress.value = p.progress
    carrierMat.uniforms.uVis.value = vis
    carrierMat.uniforms.uCamPos.value.copy(p.camPos)

    // Kan-Beyin Bariyeri endotelyal zar geçidi: Sitikolin'den çıkarken belirir (0.24..0.60) ve yaklaştıkça açılır (0.34..0.50)!
    const bbbVis = sstep(0.24, 0.35, p.progress) * (1 - sstep(0.50, 0.60, p.progress))
    bbbGroup.visible = bbbVis > 0.005
    if (bbbGroup.visible) {
      const bbbOpen = sstep(0.34, 0.50, p.progress)
      bbbRingMat.uniforms.uTime.value = t
      bbbRingMat.uniforms.uOpen.value = bbbOpen
      bbbRingMat.uniforms.uVis.value = bbbVis
      bbbRingMat.uniforms.uCamPos.value.copy(p.camPos)

      bbbSealMat.uniforms.uTime.value = t
      bbbSealMat.uniforms.uOpen.value = bbbOpen
      bbbSealMat.uniforms.uVis.value = bbbVis
      bbbSealMat.uniforms.uCamPos.value.copy(p.camPos)
    }
  }

  const dispose = () => {
    atomGeo.dispose()
    atomMat.dispose()
    bondGeo.dispose()
    bondMat.dispose()
    carrierGeo.dispose()
    carrierMat.dispose()
    bbbRingGeo.dispose()
    bbbRingMat.dispose()
    bbbSealGeo.dispose()
    bbbSealMat.dispose()
  }

  return { root, update, dispose }
}
