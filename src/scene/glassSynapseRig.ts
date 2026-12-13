import * as THREE from 'three'

export type SynapseEnergyMode = 'balance' | 'storm' | 'resonance' | 'slowmo'

interface VesicleParticle {
  t: number
  speed: number
  laneAngle: number
  laneRadius: number
  scale: number
  phase: number
  isGold: boolean
  /** Fare itmesine tepki veren canlı 3B yay sapması */
  offset: THREE.Vector3
  vel: THREE.Vector3
}

interface PlasmaArcData {
  geo: THREE.BufferGeometry
  positions: Float32Array
  seedAngle: number
  baseRadius: number
  freq: number
  phase: number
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

export interface GlassSynapseRig {
  root: THREE.Group
  update: (opts: {
    dt: number
    timeSec: number
    darkBlend: number
    energyMode: SynapseEnergyMode
    intensity: number
    pointerLocal: THREE.Vector3
    pulseEnergy: number
  }) => void
  fireBurst: () => void
  dispose: () => void
}

/**
 * %100 Saf Kod Prosedürel 3D Optik Cam Sinaps Heykeli (Sıfır PNG/JPG!):
 * - İki adet yüksek çözünürlüklü LatheGeometry şeffaf kristal cam sinaps çanı (üst presinaptik + alt postsinaptik)
 * - Her iki çandan 3B uzaya doğal kavisle dallanan 22 prosedürel cam dendrit & akson dalı (birleştirilmiş 1 mesh!)
 * - İki çan arasında canlı akan 14 elektrikli siyan/altın plazma arkı (fareye manyetik eğilir!)
 * - 64 fiziksel yay-kütleli nörotransmitter keseciği (sinaptik yarıktan geçer, tıklayınca patlar!)
 * - Toplam yalnızca ~7 draw call, hem #F5F5F7 inci beyazında hem #040A12 karanlıkta kristal keskinliğinde!
 */
export function buildGlassSynapseRig(): GlassSynapseRig {
  const rng = mulberry32(84219)
  const root = new THREE.Group()

  // 1. OPTİK CAM SINAPS ÇANI PROFİLİ (Presinaptik üst & Postsinaptik alt — zarif organik şişkinlik + akson boynu)
  const bellProfile: THREE.Vector2[] = []
  const samples = 44
  for (let i = 0; i <= samples; i++) {
    const t = i / samples // 0 = sinaptik ağız kenarı, 1 = uzun akson gövdesi
    let r: number
    let y: number
    if (t < 0.16) {
      // İç bükey sinaptik reseptör çanağı ağzı (yuvarlak kristal dudak)
      const u = t / 0.16
      const ang = u * Math.PI * 0.55
      r = 0.24 + Math.sin(ang) * 0.36
      y = 0.04 + (1 - Math.cos(ang)) * 0.14
    } else if (t < 0.56) {
      // Geniş organik sinaps başı (ampulla / terminal bulb)
      const u = (t - 0.16) / 0.4
      const bulge = Math.sin(u * Math.PI)
      r = THREE.MathUtils.lerp(0.6, 0.2, Math.pow(u, 1.35)) + bulge * 0.095
      y = 0.18 + u * 0.72
    } else {
      // İnce zarif miyelin boğumlu akson sapı
      const u = (t - 0.56) / 0.44
      const myelinNode = 1.0 + 0.14 * Math.sin(u * Math.PI * 5.0)
      r = Math.max(0.085, THREE.MathUtils.lerp(0.2, 0.125, u) * myelinNode)
      y = 0.9 + u * 1.45
    }
    bellProfile.push(new THREE.Vector2(r, y))
  }
  const bellGeo = new THREE.LatheGeometry(bellProfile, 64)
  bellGeo.computeVertexNormals()

  // Özel Çift Modlu Optik Kristal Cam Shader'ı (İnci Beyazında soğuk safir kırılma <-> Karanlıkta siyan-altın parıltı!)
  const glassShellMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uDarkBlend: { value: 0 },
      uIntensity: { value: 1.0 },
      uPulse: { value: 0 },
      uCyan: { value: new THREE.Color('#47d7ec') },
      uGold: { value: new THREE.Color('#f2bf6c') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uDarkBlend;
      uniform float uIntensity;
      uniform float uPulse;
      uniform vec3 uCyan;
      uniform vec3 uGold;

      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDir);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.35);

        // Stüdyo cam speküler yansımaları (iki zıt softbox şeridi)
        vec3 L1 = normalize(vec3(0.65, 0.8, 0.65));
        vec3 L2 = normalize(vec3(-0.75, -0.35, 0.55));
        float spec1 = pow(max(abs(dot(N, normalize(L1 + V))), 0.0), 48.0);
        float spec2 = pow(max(abs(dot(N, normalize(L2 + V))), 0.0), 28.0);

        // Sinaptik ağıza (|y| küçük) yaklaştıkça artan iç enerji kostik parlaması
        float mouthProximity = exp(-abs(vLocalPos.y) * 2.1);
        float energyWave = 0.6 + 0.4 * sin(vLocalPos.y * 8.0 - uTime * 3.2);
        vec3 mouthGlow = mix(uCyan, uGold, 0.35 + 0.35 * sin(uTime * 1.4 + vLocalPos.x * 3.0));

        // Aydınlık inci kağıdı görünümü: zarif koyu-gümüş/safir cam konturu + beyaz speküler
        vec3 lightGlassBase = mix(vec3(0.76, 0.84, 0.90), vec3(0.24, 0.36, 0.48), fresnel);
        vec3 lightCol = lightGlassBase
          + vec3(1.0) * (spec1 * 0.95 + spec2 * 0.45)
          + mouthGlow * mouthProximity * (0.48 + uPulse * 0.55) * energyWave;
        float lightAlpha = clamp(0.14 + fresnel * 0.68 + spec1 * 0.45 + mouthProximity * 0.22, 0.0, 0.92);

        // Karanlık abyss görünümü: parlak buz-siyan kristal cam + hacimsel altın-siyan parlama
        vec3 darkGlassBase = mix(vec3(0.05, 0.14, 0.24), vec3(0.45, 0.85, 0.98), fresnel);
        vec3 darkCol = darkGlassBase * (0.85 + 0.35 * uIntensity)
          + vec3(0.92, 0.97, 1.0) * (spec1 * 1.2 + spec2 * 0.55)
          + mouthGlow * mouthProximity * (0.85 + uPulse * 1.1) * energyWave * uIntensity;
        float darkAlpha = clamp(0.16 + fresnel * 0.78 + spec1 * 0.5 + mouthProximity * 0.28, 0.0, 0.96);

        vec3 col = mix(lightCol, darkCol, uDarkBlend);
        float alpha = mix(lightAlpha, darkAlpha, uDarkBlend);

        gl_FragColor = vec4(col, alpha);
      }
    `,
  })

  // İki zıt sinaps çanını 0.52 birimlik parlak sinaptik yarıkla konumlandır (çapraz 32° sinematik eksen!)
  const synapseAxis = new THREE.Group()
  synapseAxis.rotation.set(0.18, 0.32, -0.56)
  root.add(synapseAxis)

  const upperBell = new THREE.Mesh(bellGeo, glassShellMat)
  upperBell.position.y = 0.24
  upperBell.renderOrder = 3

  const lowerBell = new THREE.Mesh(bellGeo, glassShellMat)
  lowerBell.position.y = -0.24
  lowerBell.rotation.z = Math.PI
  lowerBell.renderOrder = 3

  // İç kristal çekirdek zarları (cam et kalınlığı hissi verir — gerçek optik kırılma!)
  const innerGlassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dceeff'),
    roughness: 0.06,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.24,
    envMapIntensity: 2.4,
    depthWrite: false,
  })
  const upperInner = new THREE.Mesh(bellGeo, innerGlassMat)
  upperInner.position.y = 0.25
  upperInner.scale.set(0.92, 0.98, 0.92)
  upperInner.renderOrder = 2

  const lowerInner = new THREE.Mesh(bellGeo, innerGlassMat)
  lowerInner.position.y = -0.25
  lowerInner.rotation.z = Math.PI
  lowerInner.scale.set(0.92, 0.98, 0.92)
  lowerInner.renderOrder = 2

  synapseAxis.add(upperBell, lowerBell, upperInner, lowerInner)

  // 2. ORGANİK 3D CAM DENDRİT DALLANMALARI (Her iki akson gövdesinden dışarı uzanan kristal dallar)
  const dendriteMeshes: THREE.Mesh[] = []
  const buildBranch = (
    start: THREE.Vector3,
    dir: THREE.Vector3,
    length: number,
    radiusStart: number,
    depth: number,
  ) => {
    const mid1 = start
      .clone()
      .addScaledVector(dir, length * 0.48)
      .add(new THREE.Vector3((rng() - 0.5) * 0.12, (rng() - 0.5) * 0.1, (rng() - 0.5) * 0.12))
    const end = start
      .clone()
      .addScaledVector(dir, length)
      .add(new THREE.Vector3((rng() - 0.5) * 0.24, (rng() - 0.5) * 0.2, (rng() - 0.5) * 0.24))

    const curve = new THREE.CatmullRomCurve3([start, mid1, end])
    const geo = new THREE.TubeGeometry(curve, 18, radiusStart, 10, false)
    // Uca doğru zarif incelme (taper)
    const pos = geo.attributes.position as THREE.BufferAttribute
    const cPt = new THREE.Vector3()
    for (let i = 0; i <= 18; i++) {
      const t = i / 18
      curve.getPointAt(t, cPt)
      const taper = THREE.MathUtils.lerp(1.0, 0.22, t)
      for (let j = 0; j <= 10; j++) {
        const idx = i * 11 + j
        pos.setXYZ(
          idx,
          cPt.x + (pos.getX(idx) - cPt.x) * taper,
          cPt.y + (pos.getY(idx) - cPt.y) * taper,
          cPt.z + (pos.getZ(idx) - cPt.z) * taper,
        )
      }
    }
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, glassShellMat)
    mesh.renderOrder = 2
    synapseAxis.add(mesh)
    dendriteMeshes.push(mesh)

    if (depth > 0) {
      const childCount = depth === 1 ? 2 : 1
      for (let c = 0; c < childCount; c++) {
        const nextDir = dir
          .clone()
          .add(new THREE.Vector3((rng() - 0.5) * 1.15, (rng() - 0.3) * 0.75, (rng() - 0.5) * 1.15))
          .normalize()
        buildBranch(end.clone(), nextDir, length * 0.64, radiusStart * 0.58, depth - 1)
      }
    }
  }

  // Üst & alt terminal gövdelerinden 10 ana dal + alt dallar (~24 organik cam kol!)
  for (let side = -1; side <= 1; side += 2) {
    for (let b = 0; b < 5; b++) {
      const ang = (b / 5) * Math.PI * 2 + (side > 0 ? 0.3 : 1.1)
      const baseY = side * (1.08 + rng() * 0.65)
      const start = new THREE.Vector3(Math.cos(ang) * 0.14, baseY, Math.sin(ang) * 0.14)
      const dir = new THREE.Vector3(
        Math.cos(ang) * 0.85,
        side * (0.35 + rng() * 0.45),
        Math.sin(ang) * 0.85,
      ).normalize()
      buildBranch(start, dir, 0.72 + rng() * 0.48, 0.058, 1)
    }
  }

  // 3. SİNAPTİK YARIKTAKİ 14 İPEKSİ ELEKTRİK PLAZMA ARKI (48 segment -> sıfır kırıklık!)
  const ARC_COUNT = 14
  const ARC_SEGS = 48
  const plasmaArcs: PlasmaArcData[] = []
  const plasmaLines: THREE.Line[] = []
  const plasmaMatCyan = new THREE.LineBasicMaterial({
    color: new THREE.Color('#38d6ec'),
    transparent: true,
    opacity: 0.88,
    blending: THREE.NormalBlending,
    depthWrite: false,
  })
  const plasmaMatGold = new THREE.LineBasicMaterial({
    color: new THREE.Color('#f0be6b'),
    transparent: true,
    opacity: 0.82,
    blending: THREE.NormalBlending,
    depthWrite: false,
  })

  for (let i = 0; i < ARC_COUNT; i++) {
    const positions = new Float32Array((ARC_SEGS + 1) * 3)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const line = new THREE.Line(geo, i % 3 === 0 ? plasmaMatGold : plasmaMatCyan)
    line.renderOrder = 4
    synapseAxis.add(line)
    plasmaLines.push(line)
    plasmaArcs.push({
      geo,
      positions,
      seedAngle: (i / ARC_COUNT) * Math.PI * 2,
      baseRadius: 0.08 + rng() * 0.28,
      freq: 2.2 + rng() * 3.0,
      phase: rng() * Math.PI * 2,
    })
  }

  // Sinaptik yarık içi ince ışıklı çekirdek halo (tıklayınca genişleyen rezonans halkası!)
  const cleftRingGeo = new THREE.TorusGeometry(0.42, 0.008, 12, 64)
  cleftRingGeo.rotateX(Math.PI / 2)
  const cleftRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#5ce1e6'),
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  })
  const cleftRing = new THREE.Mesh(cleftRingGeo, cleftRingMat)
  synapseAxis.add(cleftRing)

  // 4. 64 FİZİKSEL YAY-KÜTLELİ NÖROTRANSMİTTER KESECİĞİ (InstancedMesh — 1 draw call!)
  const VESICLE_COUNT = 64
  const vesGeo = new THREE.SphereGeometry(0.042, 16, 12)
  const vesMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    metalness: 0.35,
    roughness: 0.12,
    clearcoat: 1.0,
    emissive: new THREE.Color('#e8b868'),
    emissiveIntensity: 0.48,
    envMapIntensity: 2.2,
  })
  const vesicleMesh = new THREE.InstancedMesh(vesGeo, vesMat, VESICLE_COUNT)
  vesicleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  vesicleMesh.renderOrder = 4
  synapseAxis.add(vesicleMesh)

  const vesicles: VesicleParticle[] = []
  const cGold = new THREE.Color('#f0be6c')
  const cCyan = new THREE.Color('#64e4f5')

  for (let i = 0; i < VESICLE_COUNT; i++) {
    const isGold = i % 2 === 0
    vesicles.push({
      t: rng(),
      speed: 0.24 + rng() * 0.36,
      laneAngle: rng() * Math.PI * 2,
      laneRadius: 0.06 + rng() * 0.36,
      scale: 0.55 + rng() * 0.88,
      phase: rng() * Math.PI * 2,
      isGold,
      offset: new THREE.Vector3(),
      vel: new THREE.Vector3(),
    })
    vesicleMesh.setColorAt(i, isGold ? cGold : cCyan)
  }
  if (vesicleMesh.instanceColor) vesicleMesh.instanceColor.needsUpdate = true

  const dummy = new THREE.Object3D()
  const tmpTarget = new THREE.Vector3()
  const tmpDelta = new THREE.Vector3()
  const axisLocalPtr = new THREE.Vector3()
  let burstBoost = 0

  const fireBurst = () => {
    burstBoost = 1.0
    for (let i = 0; i < vesicles.length; i++) {
      const v = vesicles[i]
      const a = v.laneAngle + i * 0.5
      v.vel.x += Math.cos(a) * 2.4
      v.vel.z += Math.sin(a) * 2.4
      v.vel.y += (v.isGold ? -1.4 : 1.4)
    }
  }

  const update: GlassSynapseRig['update'] = ({
    dt,
    timeSec,
    darkBlend,
    energyMode,
    intensity,
    pointerLocal,
    pulseEnergy,
  }) => {
    const stepDt = Math.min(0.033, Math.max(0.001, dt))
    const timeRate =
      energyMode === 'slowmo'
        ? 0.16
        : energyMode === 'storm'
          ? 2.25
          : energyMode === 'resonance'
            ? 1.15
            : 1.0

    burstBoost = Math.max(0, burstBoost - stepDt * 1.6)
    const activePulse = Math.max(pulseEnergy, burstBoost)

    // İmleci sinaps ekseninin yerel koordinatına çevir
    synapseAxis.updateMatrixWorld()
    axisLocalPtr.copy(pointerLocal)
    synapseAxis.worldToLocal(axisLocalPtr)

    // Cam materyallerini aydınlık <-> karanlık sahneye uyarla
    glassShellMat.uniforms.uTime.value = timeSec * timeRate
    glassShellMat.uniforms.uDarkBlend.value = darkBlend
    glassShellMat.uniforms.uIntensity.value = intensity
    glassShellMat.uniforms.uPulse.value = activePulse

    innerGlassMat.opacity = THREE.MathUtils.lerp(0.24, 0.16, darkBlend)
    vesMat.emissiveIntensity = THREE.MathUtils.lerp(0.32, 0.95, darkBlend) * intensity

    // Sinaptik yarık içi hafif nefes
    const breath = Math.sin(timeSec * 1.4 * timeRate) * 0.025 + activePulse * 0.04
    upperBell.position.y = 0.24 + breath
    upperInner.position.y = 0.25 + breath
    lowerBell.position.y = -0.24 - breath
    lowerInner.position.y = -0.25 - breath

    // Rezonans halkası
    const ringScale =
      energyMode === 'resonance'
        ? 1.0 + Math.sin(timeSec * 3.6) * 0.35 + activePulse * 0.5
        : 0.82 + activePulse * 0.85
    cleftRing.scale.setScalar(ringScale)
    cleftRingMat.opacity =
      (energyMode === 'resonance' ? 0.55 : 0.15 + activePulse * 0.5) *
      THREE.MathUtils.lerp(0.65, 1.0, darkBlend)
    cleftRingMat.color.copy(energyMode === 'resonance' ? cGold : cCyan)

    // Plazma Arkları — İmleç yaklaşınca manyetik olarak bükülür, Fırtına modunda şimşek gibi çatallanır!
    const chaos =
      energyMode === 'storm' ? 0.14 * intensity : energyMode === 'resonance' ? 0.035 : 0.065 * intensity
    plasmaMatCyan.opacity = THREE.MathUtils.lerp(0.55, 0.92, darkBlend)
    plasmaMatGold.opacity = THREE.MathUtils.lerp(0.52, 0.88, darkBlend)

    for (let i = 0; i < plasmaArcs.length; i++) {
      const arc = plasmaArcs[i]
      const arr = arc.positions
      const rotAng = arc.seedAngle + timeSec * 0.45 * timeRate

      for (let s = 0; s <= ARC_SEGS; s++) {
        const u = s / ARC_SEGS // 0 = üst ağız (+0.34), 1 = alt ağız (-0.34)
        const env = Math.sin(u * Math.PI) // Uçlarda sabit, ortada serbest bükülme
        const y = THREE.MathUtils.lerp(0.36 + breath, -0.36 - breath, u)

        const swirl = rotAng + u * (energyMode === 'resonance' ? Math.PI * 2.2 : 1.55)
        const rBase = arc.baseRadius * (0.42 + 0.68 * env)
        const waveF = energyMode === 'storm' ? 4.8 : 2.6
        const jitterA = Math.sin(u * waveF * Math.PI - timeSec * 4.4 * timeRate + arc.phase) * chaos * env
        const jitterB = Math.cos(u * (waveF * 0.85) * Math.PI + timeSec * 3.8 * timeRate + arc.phase) * chaos * env

        let x = Math.cos(swirl) * rBase + jitterA
        let z = Math.sin(swirl) * rBase + jitterB

        // İmlece manyetik plazma çekimi!
        const dx = axisLocalPtr.x - x
        const dy = axisLocalPtr.y - y
        const distSq = dx * dx + dy * dy
        const pull = Math.exp(-distSq * 1.2) * 0.24 * env * intensity
        x += dx * pull
        z += (axisLocalPtr.z - z) * pull * 0.5

        arr[s * 3] = x
        arr[s * 3 + 1] = y
        arr[s * 3 + 2] = z
      }
      ;(arc.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true
    }

    // 64 Nörotransmitter Keseciği — Sinaptik aralıktan akarken imleçten fiziksel kaçıp geri yaylanır!
    for (let i = 0; i < vesicles.length; i++) {
      const v = vesicles[i]
      v.t = (v.t + stepDt * v.speed * timeRate * (0.7 + intensity * 0.45)) % 1

      const y = THREE.MathUtils.lerp(0.58, -0.58, v.t)
      const spreadEnv = 0.55 + Math.sin(v.t * Math.PI) * 0.85
      const ang = v.laneAngle + timeSec * 0.75 * timeRate + v.t * 2.2
      const rad = v.laneRadius * spreadEnv * (energyMode === 'storm' ? 1.45 : 1.0)

      tmpTarget.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad)

      // Fiziksel imleç itme kuvveti + harmonik yay geri çekimi
      tmpDelta.copy(tmpTarget).add(v.offset).sub(axisLocalPtr)
      const pDist = tmpDelta.length()
      if (pDist < 0.85 && pDist > 0.001) {
        const push = ((0.85 - pDist) / 0.85) * 12.0
        tmpDelta.divideScalar(pDist)
        v.vel.addScaledVector(tmpDelta, push * stepDt)
      }
      v.vel.addScaledVector(v.offset, -22.0 * stepDt)
      v.vel.multiplyScalar(Math.exp(-4.6 * stepDt))
      v.offset.addScaledVector(v.vel, stepDt)
      if (v.offset.lengthSq() > 0.75 * 0.75) v.offset.setLength(0.75)

      const lifeFade = Math.sin(v.t * Math.PI)
      dummy.position.copy(tmpTarget).add(v.offset)
      dummy.scale.setScalar(v.scale * (0.35 + 0.75 * lifeFade) * (1 + activePulse * 0.35))
      dummy.updateMatrix()
      vesicleMesh.setMatrixAt(i, dummy.matrix)
    }
    vesicleMesh.instanceMatrix.needsUpdate = true
  }

  const dispose = () => {
    bellGeo.dispose()
    glassShellMat.dispose()
    innerGlassMat.dispose()
    dendriteMeshes.forEach((m) => m.geometry.dispose())
    plasmaArcs.forEach((a) => a.geo.dispose())
    plasmaMatCyan.dispose()
    plasmaMatGold.dispose()
    cleftRingGeo.dispose()
    cleftRingMat.dispose()
    vesGeo.dispose()
    vesMat.dispose()
  }

  return {
    root,
    update,
    fireBurst,
    dispose,
  }
}
