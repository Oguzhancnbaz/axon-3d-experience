import * as THREE from 'three'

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

export interface MicroBeadSpec {
  restPos: THREE.Vector3
  helixAngle: number
  helixY: number
  helixRadius: number
  scale: number
  phase: number
  tier: 0 | 1 | 2 // 0 = ice cyan, 1 = champagne gold, 2 = crystal pearl
  /** Canlı fiziksel yay-kütle sapması (imleç itmesi ve savurma tepkisi için) */
  dynOffset: THREE.Vector3
  dynVel: THREE.Vector3
}

export interface BiotechCapsuleRig {
  root: THREE.Group
  topAssembly: THREE.Group
  bottomAssembly: THREE.Group
  coreAssembly: THREE.Group
  beadsMesh: THREE.InstancedMesh
  beads: MicroBeadSpec[]
  telemetryRingMat: THREE.MeshStandardMaterial
  glassRimMat: THREE.ShaderMaterial
  glassOuterMat: THREE.MeshPhysicalMaterial
  titaniumMat: THREE.MeshPhysicalMaterial
  helixStrandMat: THREE.MeshStandardMaterial
  shadowMesh: THREE.Mesh
  shadowMat: THREE.MeshBasicMaterial
  update: (opts: {
    dt: number
    timeSec: number
    explode: number
    accentColor: THREE.Color
    lightBlend: number
    dosageDensity: number
    releaseSpeed: number
    pointerLocal?: THREE.Vector3
    spinKick?: number
  }) => void
  dispose: () => void
}

/**
 * Apple Keynote stüdyo softbox HDRI yansıma ortamı üretir.
 * Cam kubbe ve fırçalanmış titanyum üzerinde net dikey stüdyo ışık şeritleri oluşturur.
 */
export function buildStudioEnvMap(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()

  const envScene = new THREE.Scene()
  envScene.background = new THREE.Color('#0c0e14')

  const boxGeo = new THREE.PlaneGeometry(1, 1)
  const addStrip = (
    color: string,
    intensity: number,
    pos: [number, number, number],
    rot: [number, number, number],
    scale: [number, number],
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    })
    const m = new THREE.Mesh(boxGeo, mat)
    m.position.set(pos[0], pos[1], pos[2])
    m.rotation.set(rot[0], rot[1], rot[2])
    m.scale.set(scale[0], scale[1], 1)
    envScene.add(m)
  }

  // Üst ana Keynote softbox şeridi
  addStrip('#ffffff', 4.2, [0, 7.5, 1.5], [Math.PI / 2, 0, 0], [10, 4.5])
  // Sol-ön keskin dikey cam parıltı şeridi (soğuk beyaz)
  addStrip('#e8f2ff', 5.4, [-6.5, 1.2, 4.2], [0, Math.PI / 3, 0], [2.4, 11])
  // Sağ-arka kobalt/mavi kenar ışığı (rim light)
  addStrip('#7ea8ff', 4.6, [6.8, 2.0, -3.5], [0, -Math.PI * 0.65, 0], [3.0, 10])
  // Sağ-ön sıcak şampanya dolgu şeridi
  addStrip('#fff0db', 2.8, [6.2, -1.2, 4.8], [0, -Math.PI / 3.5, 0], [2.2, 8])
  // Alt yumuşak zemin yansıması
  addStrip('#333b4d', 1.4, [0, -6.5, 0], [-Math.PI / 2, 0, 0], [14, 14])

  const envRT = pmrem.fromScene(envScene, 0.035)

  envScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (mesh.material) {
      const m = mesh.material as THREE.Material
      m.dispose()
    }
  })
  boxGeo.dispose()
  pmrem.dispose()

  return envRT
}

/** Kemik beyazı stüdyo modunda kapsül altına yumuşak temas gölgesi dokusu */
function buildContactShadowTexture(): THREE.CanvasTexture {
  const size = 256
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2)
    g.addColorStop(0, 'rgba(14, 15, 18, 0.44)')
    g.addColorStop(0.42, 'rgba(14, 15, 18, 0.16)')
    g.addColorStop(0.75, 'rgba(14, 15, 18, 0.04)')
    g.addColorStop(1, 'rgba(14, 15, 18, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/**
 * 3 parçaya ayrılabilen (Exploded CAD) lüks prosedürel 3D Biyoteknoloji Kapsülü:
 * - Üst: Optik kristal cam kubbe + Fresnel iç cam duvar + işlenmiş gümüş-titanyum yaka halkası
 * - Alt: Fırçalanmış anotlanmış obsidyen-titanyum gövde + ışıklı telemetri halkası + iç piston kapağı
 * - Çekirdek: 140 askıda süzülen aktif nöro-mikro kürecik (patlatılınca çift sarmala açılır!) + çift sarmal iç çekirdek
 */
export function buildBiotechCapsule(): BiotechCapsuleRig {
  const rng = mulberry32(90210)
  const root = new THREE.Group()
  const topAssembly = new THREE.Group()
  const bottomAssembly = new THREE.Group()
  const coreAssembly = new THREE.Group()

  root.add(topAssembly, bottomAssembly, coreAssembly)

  const R = 0.56
  const HALF_CYL = 0.78

  // 1. ÜST OPTİK CAM KUBBE (LatheGeometry — sıfır köşe, 64 radyal segment)
  const topProfile: THREE.Vector2[] = []
  topProfile.push(new THREE.Vector2(R - 0.045, 0.03))
  topProfile.push(new THREE.Vector2(R - 0.015, 0.03))
  topProfile.push(new THREE.Vector2(R, 0.055))
  topProfile.push(new THREE.Vector2(R, HALF_CYL))
  const domeSteps = 26
  for (let i = 1; i <= domeSteps; i++) {
    const a = (i / domeSteps) * (Math.PI / 2)
    topProfile.push(new THREE.Vector2(Math.max(0.002, Math.cos(a) * R), HALF_CYL + Math.sin(a) * R))
  }
  const topGlassGeo = new THREE.LatheGeometry(topProfile, 64)
  topGlassGeo.computeVertexNormals()

  const glassOuterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f4f7f8'),
    roughness: 0.03,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    reflectivity: 0.92,
    transparent: true,
    opacity: 0.24,
    envMapIntensity: 1.85,
    depthWrite: false,
    side: THREE.FrontSide,
  })
  const topGlassMesh = new THREE.Mesh(topGlassGeo, glassOuterMat)
  topGlassMesh.renderOrder = 3
  topAssembly.add(topGlassMesh)

  // Cam duvar kalınlığı + Fresnel optik kenar parıltısı (hem siyah hem kemik beyazında camı okutur!)
  const glassRimMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uAccent: { value: new THREE.Color('#2F6BFF') },
      uLightBlend: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uAccent;
      uniform float uLightBlend;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        float ndv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.25);
        float coreFill = (1.0 - ndv) * 0.14;
        // Koyu sahnede parlak buz-mavi cam kenarı; açık inci zemininde yüksek kontrastlı safir-kristal kırılım
        vec3 darkRim = mix(vec3(0.86, 0.94, 1.0), uAccent * 1.4, 0.38);
        vec3 lightRim = mix(vec3(0.07, 0.14, 0.30), uAccent * 0.58, 0.38);
        vec3 col = mix(darkRim, lightRim, uLightBlend);
        float alpha = clamp(fresnel * mix(0.72, 0.74, uLightBlend) + coreFill * uLightBlend, 0.0, 0.92);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
  const glassRimMesh = new THREE.Mesh(topGlassGeo, glassRimMat)
  glassRimMesh.scale.setScalar(0.985)
  glassRimMesh.renderOrder = 2
  topAssembly.add(glassRimMesh)

  // Hassas işlenmiş gümüş-titanyum cam kilitleme yakası
  const collarProfile: THREE.Vector2[] = [
    new THREE.Vector2(R - 0.055, 0.0),
    new THREE.Vector2(R + 0.014, 0.0),
    new THREE.Vector2(R + 0.022, 0.025),
    new THREE.Vector2(R + 0.022, 0.085),
    new THREE.Vector2(R + 0.008, 0.115),
    new THREE.Vector2(R - 0.055, 0.115),
  ]
  const collarGeo = new THREE.LatheGeometry(collarProfile, 64)
  // Sert krom yerine ipeksi mat seramik-saten medikal mühür yakası
  const collarMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dfe4e6'),
    metalness: 0.22,
    roughness: 0.34,
    clearcoat: 0.55,
    clearcoatRoughness: 0.24,
    envMapIntensity: 1.2,
  })
  const collarMesh = new THREE.Mesh(collarGeo, collarMat)
  topAssembly.add(collarMesh)

  // 2. ALT FIRÇALANMIŞ ANOTLANMIŞ OBSİDYEN-TİTANYUM GÖVDE
  const bottomProfile: THREE.Vector2[] = []
  const botR = R + 0.024
  for (let i = 0; i <= domeSteps; i++) {
    const a = -Math.PI / 2 + (i / domeSteps) * (Math.PI / 2)
    bottomProfile.push(
      new THREE.Vector2(Math.max(0.002, Math.cos(a) * botR), -HALF_CYL + Math.sin(a) * botR),
    )
  }
  bottomProfile.push(new THREE.Vector2(botR, -0.055))
  bottomProfile.push(new THREE.Vector2(botR - 0.015, -0.03))
  bottomProfile.push(new THREE.Vector2(botR - 0.015, 0.012))
  bottomProfile.push(new THREE.Vector2(botR - 0.055, 0.028))
  bottomProfile.push(new THREE.Vector2(botR - 0.085, 0.028))
  bottomProfile.push(new THREE.Vector2(botR - 0.095, -0.18))
  bottomProfile.push(new THREE.Vector2(0.002, -0.18))

  const bottomGeo = new THREE.LatheGeometry(bottomProfile, 64)
  bottomGeo.computeVertexNormals()

  // Metalik çelik yerine lüks mat seramik / saten biyo-polimer kapsül alt gövdesi
  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#1c2026'),
    metalness: 0.14,
    roughness: 0.38,
    clearcoat: 0.62,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.1,
  })
  const bottomMesh = new THREE.Mesh(bottomGeo, titaniumMat)
  bottomAssembly.add(bottomMesh)

  // İşlenmiş titanyum omuz oluğuna oturan ışıklı telemetri mühür halkası
  const ringGeo = new THREE.TorusGeometry(botR - 0.002, 0.016, 16, 64)
  ringGeo.rotateX(Math.PI / 2)
  const telemetryRingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2F6BFF'),
    emissive: new THREE.Color('#2F6BFF'),
    emissiveIntensity: 2.1,
    roughness: 0.2,
    metalness: 0.3,
  })
  const ringMesh = new THREE.Mesh(ringGeo, telemetryRingMat)
  ringMesh.position.y = -0.022
  bottomAssembly.add(ringMesh)

  // Alt hazne içi hassas metalik dozaj diski (patlatılmış CAD görünümünde ortaya çıkar)
  const septumGeo = new THREE.CylinderGeometry(R - 0.11, R - 0.09, 0.12, 48)
  const septumMesh = new THREE.Mesh(septumGeo, collarMat)
  septumMesh.position.y = -0.06
  bottomAssembly.add(septumMesh)

  // Hassas CNC işlenmiş alt titanyum mikro oluk halkaları (endüstriyel ürün detayı)
  const grooveGeo = new THREE.TorusGeometry(botR + 0.002, 0.006, 10, 64)
  grooveGeo.rotateX(Math.PI / 2)
  const grooveA = new THREE.Mesh(grooveGeo, collarMat)
  grooveA.position.y = -0.14
  const grooveB = new THREE.Mesh(grooveGeo, collarMat)
  grooveB.position.y = -0.76
  bottomAssembly.add(grooveA, grooveB)

  // 3. İÇ ÇEKİRDEK: ÇİFT SARMAL TAŞIYICI + 140 AKTİF NÖRO-MİKRO KÜRECİK
  const helixPtsA: THREE.Vector3[] = []
  const helixPtsB: THREE.Vector3[] = []
  const steps = 42
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const y = -0.18 + t * 1.18
    const ang = t * Math.PI * 3.4
    const rad = 0.16 * (1 - 0.25 * Math.pow(t * 2 - 1, 2))
    helixPtsA.push(new THREE.Vector3(Math.cos(ang) * rad, y, Math.sin(ang) * rad))
    helixPtsB.push(new THREE.Vector3(-Math.cos(ang) * rad, y, -Math.sin(ang) * rad))
  }
  const helixGeoA = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPtsA), 56, 0.015, 8, false)
  const helixGeoB = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPtsB), 56, 0.015, 8, false)
  const helixStrandMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#eef2ee'),
    emissive: new THREE.Color('#D2FF00'),
    emissiveIntensity: 0.92,
    metalness: 0.14,
    roughness: 0.28,
  })
  coreAssembly.add(new THREE.Mesh(helixGeoA, helixStrandMat))
  coreAssembly.add(new THREE.Mesh(helixGeoB, helixStrandMat))

  // 140 Aktif Biyo-Mikro Kürecik (InstancedMesh — tek draw call!)
  const BEAD_COUNT = 140
  const beadGeo = new THREE.SphereGeometry(0.056, 16, 12)
  // Bilye/çelik yerine yarı parlak jelatinimsi klinik mikro-küreler
  const beadMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    metalness: 0.06,
    roughness: 0.22,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    emissive: new THREE.Color('#2a3022'),
    emissiveIntensity: 0.32,
    envMapIntensity: 1.35,
  })
  const beadsMesh = new THREE.InstancedMesh(beadGeo, beadMat, BEAD_COUNT)
  beadsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  beadsMesh.renderOrder = 1
  coreAssembly.add(beadsMesh)

  const beads: MicroBeadSpec[] = []
  const tmpColor = new THREE.Color()
  const cCobalt = new THREE.Color('#cfd6dc')
  const cAmber = new THREE.Color('#D2FF00')
  const cPlatinum = new THREE.Color('#f7f8f6')

  for (let i = 0; i < BEAD_COUNT; i++) {
    // Cam hazne içinde organik dolu dağılım (y: 0.08..1.18, r < 0.42)
    const u = rng()
    const y = 0.08 + u * 1.08
    const maxRAtY = y > HALF_CYL ? Math.sqrt(Math.max(0.02, R * R - (y - HALF_CYL) ** 2)) - 0.09 : R - 0.1
    const rad = Math.sqrt(rng()) * Math.max(0.06, maxRAtY)
    const ang = rng() * Math.PI * 2
    const restPos = new THREE.Vector3(Math.cos(ang) * rad, y, Math.sin(ang) * rad)

    // Patlatılmış CAD halinde çift sarmal yörünge hedefi
    const strandOffset = i % 2 === 0 ? 0 : Math.PI
    const t = i / BEAD_COUNT
    const helixY = -0.85 + t * 2.15
    const helixAngle = t * Math.PI * 4.5 + strandOffset
    const helixRadius = 0.62 + (i % 5) * 0.085

    const rTier = rng()
    const tier: 0 | 1 | 2 = rTier < 0.56 ? 0 : rTier < 0.84 ? 1 : 2
    const scale = 0.68 + rng() * 0.64

    beads.push({
      restPos,
      helixAngle,
      helixY,
      helixRadius,
      scale,
      phase: rng() * Math.PI * 2,
      tier,
      dynOffset: new THREE.Vector3(),
      dynVel: new THREE.Vector3(),
    })

    if (tier === 0) tmpColor.copy(cCobalt)
    else if (tier === 1) tmpColor.copy(cAmber)
    else tmpColor.copy(cPlatinum)
    beadsMesh.setColorAt(i, tmpColor)
  }
  if (beadsMesh.instanceColor) beadsMesh.instanceColor.needsUpdate = true

  // 4. Kemik Beyazı Stüdyo Modu Temas Gölgesi
  const shadowTex = buildContactShadowTexture()
  const shadowGeo = new THREE.PlaneGeometry(3.2, 3.2)
  shadowGeo.rotateX(-Math.PI / 2)
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  })
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat)
  shadowMesh.position.set(0, -1.75, 0)
  root.add(shadowMesh)

  const dummy = new THREE.Object3D()
  const curBeadColor = new THREE.Color()

  const tmpBeadTarget = new THREE.Vector3()
  const tmpBeadDelta = new THREE.Vector3()
  const glassDarkTint = new THREE.Color('#e8f3ff')
  const glassLightTint = new THREE.Color('#c2d6f0')
  const titanDarkTint = new THREE.Color('#1c212e')
  const titanLightTint = new THREE.Color('#252b3b')

  const update: BiotechCapsuleRig['update'] = ({
    dt,
    timeSec,
    explode,
    accentColor,
    lightBlend,
    dosageDensity,
    releaseSpeed,
    pointerLocal,
    spinKick = 0,
  }) => {
    const e = Math.max(0, Math.min(1, explode))
    const smoothE = e * e * (3 - 2 * e)
    const stepDt = Math.min(0.033, Math.max(0.001, dt))

    // 3 parçaya ayrılan hassas Exploded CAD hareketi (üst kapak ve alt gövde kadrajda tam görünür)
    topAssembly.position.y = smoothE * 0.78
    bottomAssembly.position.y = -smoothE * 0.76
    coreAssembly.rotation.y = timeSec * (0.28 + smoothE * 0.65) * releaseSpeed

    // Materyalleri yumuşak seramik-cam ve aktif profil rengine uyarla
    glassRimMat.uniforms.uAccent.value.copy(accentColor)
    glassRimMat.uniforms.uLightBlend.value = lightBlend
    glassOuterMat.color.copy(glassDarkTint).lerp(glassLightTint, lightBlend)
    glassOuterMat.opacity = THREE.MathUtils.lerp(0.24, 0.26, lightBlend)
    glassOuterMat.envMapIntensity = THREE.MathUtils.lerp(1.85, 1.9, lightBlend)
    titaniumMat.color.copy(titanDarkTint).lerp(titanLightTint, lightBlend * 0.4)
    titaniumMat.envMapIntensity = THREE.MathUtils.lerp(1.15, 1.35, lightBlend)

    telemetryRingMat.color.copy(accentColor)
    telemetryRingMat.emissive.copy(accentColor)
    telemetryRingMat.emissiveIntensity = THREE.MathUtils.lerp(2.2, 0.95, lightBlend)

    helixStrandMat.emissive.copy(accentColor)
    helixStrandMat.emissiveIntensity = THREE.MathUtils.lerp(1.6, 0.65, lightBlend)

    beadMat.emissive.copy(accentColor)
    beadMat.emissiveIntensity = THREE.MathUtils.lerp(0.55, 0.18, lightBlend)

    shadowMat.opacity = lightBlend * 0.32

    // 140 aktif mikro-küreciğin hazne içi sıfır-yerçekimi süzülüşü <-> çift sarmal açılımı
    const activeScaleBoost = 0.72 + dosageDensity * 0.42
    for (let i = 0; i < BEAD_COUNT; i++) {
      const b = beads[i]
      const bobX = Math.sin(timeSec * 1.15 * releaseSpeed + b.phase) * 0.025
      const bobY = Math.cos(timeSec * 0.95 * releaseSpeed + b.phase * 1.3) * 0.035
      const bobZ = Math.sin(timeSec * 1.05 * releaseSpeed + b.phase * 0.7) * 0.025

      const rx = b.restPos.x + bobX
      const ry = b.restPos.y + bobY
      const rz = b.restPos.z + bobZ

      const spinAng = b.helixAngle + timeSec * 0.85 * releaseSpeed
      const hx = Math.cos(spinAng) * b.helixRadius
      const hy = b.helixY + Math.sin(timeSec * 1.4 + b.phase) * 0.08
      const hz = Math.sin(spinAng) * b.helixRadius

      tmpBeadTarget.set(
        THREE.MathUtils.lerp(rx, hx, smoothE),
        THREE.MathUtils.lerp(ry, hy, smoothE),
        THREE.MathUtils.lerp(rz, hz, smoothE),
      )

      // Canlı fiziksel yay-kütle simülasyonu: patlatılmış halde imleç kürecikleri iter ve geri yaylanır!
      const freedom = 0.08 + smoothE * 0.92
      if (pointerLocal && smoothE > 0.05) {
        tmpBeadDelta.copy(tmpBeadTarget).add(b.dynOffset).sub(pointerLocal)
        const d = tmpBeadDelta.length()
        if (d < 0.92 && d > 0.001) {
          const push = ((0.92 - d) / 0.92) * 14.5 * smoothE
          tmpBeadDelta.divideScalar(d)
          b.dynVel.addScaledVector(tmpBeadDelta, push * stepDt)
        }
      }
      // Kapsülü fareyle çevirip fırlatınca içindeki mikro-kürecikler santrifüj savrulma yaşar!
      if (Math.abs(spinKick) > 0.05) {
        b.dynVel.x += Math.cos(b.phase + timeSec * 4) * spinKick * 0.35 * freedom * stepDt
        b.dynVel.y += Math.sin(b.phase * 1.7 + timeSec * 3) * spinKick * 0.28 * freedom * stepDt
      }
      // Harmonik yay geri çekimi + sönümleme
      b.dynVel.addScaledVector(b.dynOffset, -28.0 * stepDt)
      b.dynVel.multiplyScalar(Math.exp(-5.4 * stepDt))
      b.dynOffset.addScaledVector(b.dynVel, stepDt)
      if (b.dynOffset.lengthSq() > 0.65 * 0.65) {
        b.dynOffset.setLength(0.65)
      }

      dummy.position.copy(tmpBeadTarget).addScaledVector(b.dynOffset, freedom)
      dummy.scale.setScalar(b.scale * activeScaleBoost * (1 + smoothE * 0.18))
      dummy.updateMatrix()
      beadsMesh.setMatrixAt(i, dummy.matrix)

      if (b.tier === 0) {
        curBeadColor.copy(cCobalt).lerp(accentColor, 0.32)
      } else if (b.tier === 1) {
        curBeadColor.copy(accentColor)
      } else {
        curBeadColor.copy(cPlatinum)
      }
      beadsMesh.setColorAt(i, curBeadColor)
    }
    beadsMesh.instanceMatrix.needsUpdate = true
    if (beadsMesh.instanceColor) beadsMesh.instanceColor.needsUpdate = true
  }

  const dispose = () => {
    topGlassGeo.dispose()
    glassOuterMat.dispose()
    glassRimMat.dispose()
    collarGeo.dispose()
    collarMat.dispose()
    bottomGeo.dispose()
    titaniumMat.dispose()
    ringGeo.dispose()
    telemetryRingMat.dispose()
    septumGeo.dispose()
    grooveGeo.dispose()
    helixGeoA.dispose()
    helixGeoB.dispose()
    helixStrandMat.dispose()
    beadGeo.dispose()
    beadMat.dispose()
    shadowGeo.dispose()
    shadowMat.dispose()
    shadowTex.dispose()
  }

  return {
    root,
    topAssembly,
    bottomAssembly,
    coreAssembly,
    beadsMesh,
    beads,
    telemetryRingMat,
    glassRimMat,
    glassOuterMat,
    titaniumMat,
    helixStrandMat,
    shadowMesh,
    shadowMat,
    update,
    dispose,
  }
}
