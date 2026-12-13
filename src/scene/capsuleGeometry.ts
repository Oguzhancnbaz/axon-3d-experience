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
  tier: 0 | 1 | 2 // 0 = graphite-pearl, 1 = active-accent bio-gel, 2 = alabaster crystal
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
    pointerLocal?: THREE.Vector3 | null
    spinKick?: number
    /** 0: henüz doğmadı (yörünge tozu), 1: tamamen birleşmiş kapsül */
    assemble?: number
  }) => void
  dispose: () => void
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 256
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2)
    g.addColorStop(0, 'rgba(10, 12, 14, 0.42)')
    g.addColorStop(0.45, 'rgba(10, 12, 14, 0.14)')
    g.addColorStop(0.78, 'rgba(10, 12, 14, 0.03)')
    g.addColorStop(1, 'rgba(10, 12, 14, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/**
 * İsviçre Endüstriyel Biyoteknoloji Kalitesinde 3D Kapsül (AXON-01):
 * - Üst Kubbe: Çift duvarlı kristal borosilikat optik cam + gerçekçi kıvrımlı stüdyo softbox
 *   ışık şeridi yansıması (süt gibi bulanık değil, jilet gibi şeffaf optik cam!).
 * - Alt Gövde: Ağır metalik çelik yerine derin mat obsidyen-seramik saten biyo-polimer kabuk,
 *   mikro pahlı antrasit yaka oluğu ve ince gömülü fiber optik telemetri mühür halkası.
 * - İç Çekirdek: 18 basamaklı gerçek DNA çift sarmal taşıyıcı iskele + merkezi cam kılcal boru +
 *   140 farklı ölçekli jelatinimsi biyo-aktif mikro-inci (patlatıldığında zarif spiral akışa açılır).
 */
export function buildBiotechCapsule(): BiotechCapsuleRig {
  const rng = mulberry32(90210)
  const root = new THREE.Group()
  const topAssembly = new THREE.Group()
  const bottomAssembly = new THREE.Group()
  const coreAssembly = new THREE.Group()
  root.add(topAssembly, bottomAssembly, coreAssembly)

  const R = 0.54
  const HALF_CYL = 0.76
  const domeSteps = 28

  // =========================================================================
  // 1. ÜST ÇİFT DUVARLI OPTİK BOROSİLİKAT CAM KUBBE
  // =========================================================================
  const topProfile: THREE.Vector2[] = []
  topProfile.push(new THREE.Vector2(R - 0.055, 0.03))
  topProfile.push(new THREE.Vector2(R - 0.015, 0.03))
  topProfile.push(new THREE.Vector2(R, 0.055))
  topProfile.push(new THREE.Vector2(R, HALF_CYL))
  for (let i = 1; i <= domeSteps; i++) {
    const a = (i / domeSteps) * (Math.PI / 2)
    topProfile.push(
      new THREE.Vector2(Math.max(0.002, Math.cos(a) * R), HALF_CYL + Math.sin(a) * R),
    )
  }
  const topGlassGeo = new THREE.LatheGeometry(topProfile, 64)
  topGlassGeo.computeVertexNormals()

  // Ultra berrak dış cam kabuk (süt beyazlığı sıfır -> iç çekirdek kristal netliğinde görünür!)
  const glassOuterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#eef4f7'),
    roughness: 0.025,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.015,
    reflectivity: 0.95,
    transparent: true,
    opacity: 0.13,
    envMapIntensity: 1.5,
    depthWrite: false,
    side: THREE.FrontSide,
  })
  const topGlassMesh = new THREE.Mesh(topGlassGeo, glassOuterMat)
  topGlassMesh.renderOrder = 4
  topAssembly.add(topGlassMesh)

  // Stüdyo CGI Softbox Yansımalı + Optik Cam Duvar Kalınlığı GLSL Shader'ı
  const glassRimMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uAccent: { value: new THREE.Color('#D2FF00') },
      uLightBlend: { value: 0 },
      uTime: { value: 0 },
      uAssemble: { value: 1 },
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
      uniform vec3 uAccent;
      uniform float uLightBlend;
      uniform float uTime;
      uniform float uAssemble;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDir);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);

        // Keskin borosilikat cam kenar kırılımı (duvar kalınlığı illüzyonu)
        float rimOuter = pow(1.0 - ndv, 3.1);
        float rimInner = pow(1.0 - ndv, 7.5);

        // İki kavisli stüdyo softbox yansıma şeridi (Apple / parfüm CGI cam gerçekçiliği!)
        vec3 R = reflect(-V, N);
        float strip1 = smoothstep(0.84, 0.96, dot(R, normalize(vec3(-0.62, 0.34, 0.71))));
        float strip2 = smoothstep(0.91, 0.985, dot(R, normalize(vec3(0.74, 0.22, 0.63)))) * 0.55;
        float topGlint = smoothstep(0.92, 0.99, dot(R, normalize(vec3(-0.15, 0.92, 0.36)))) * 0.65;
        float spec = strip1 * 0.62 + strip2 + topGlint;

        // Alt cam dudağında aktif profil renginin ince optik yansıması (içten ışık kırılması)
        float lipBounce = exp(-max(0.0, vLocalPos.y - 0.04) * 5.2) * (0.35 + rimOuter * 0.65);

        vec3 darkGlass = mix(vec3(0.82, 0.88, 0.92), uAccent, lipBounce * 0.55 + rimInner * 0.28);
        darkGlass += vec3(0.98, 1.0, 0.99) * spec;

        vec3 lightGlass = mix(vec3(0.14, 0.17, 0.22), uAccent * 0.65, lipBounce * 0.4);
        vec3 col = mix(darkGlass, lightGlass, uLightBlend);

        float alpha = clamp(
          rimOuter * mix(0.56, 0.62, uLightBlend) +
          rimInner * 0.35 +
          spec * mix(0.58, 0.25, uLightBlend) +
          lipBounce * 0.22,
          0.0,
          0.92
        );
        // Doğuş: cam kubbe alttan yukarı ince bir ışık taramasıyla örülür (ani belirme yok!)
        float band = mix(-0.12, 1.42, uAssemble);
        float reveal = smoothstep(band + 0.03, band - 0.1, vLocalPos.y);
        float scan = exp(-pow((vLocalPos.y - band) * 15.0, 2.0)) *
          (1.0 - smoothstep(0.8, 1.0, uAssemble)) * step(0.002, uAssemble);
        col = mix(col, uAccent * 1.35 + vec3(0.12), scan * 0.7);
        alpha = max(alpha * reveal, scan * 0.5);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
  const glassRimMesh = new THREE.Mesh(topGlassGeo, glassRimMat)
  glassRimMesh.scale.setScalar(0.984)
  glassRimMesh.renderOrder = 3
  topAssembly.add(glassRimMesh)

  // Saten mat seramik-grafit hassas kilitleme yakası (sert parlak krom yok!)
  const collarProfile: THREE.Vector2[] = [
    new THREE.Vector2(R - 0.06, 0.0),
    new THREE.Vector2(R + 0.012, 0.0),
    new THREE.Vector2(R + 0.018, 0.018),
    new THREE.Vector2(R + 0.018, 0.068),
    new THREE.Vector2(R + 0.005, 0.092),
    new THREE.Vector2(R - 0.06, 0.092),
  ]
  const collarGeo = new THREE.LatheGeometry(collarProfile, 64)
  const collarMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#272b31'),
    metalness: 0.25,
    roughness: 0.42,
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.95,
    transparent: true,
  })
  const collarMesh = new THREE.Mesh(collarGeo, collarMat)
  topAssembly.add(collarMesh)

  // =========================================================================
  // 2. ALT DERİN MAT OBSİDYEN-SERAMİK BİYO-KABUK (Metalik değil, dokunsal seramik!)
  // =========================================================================
  const bottomProfile: THREE.Vector2[] = []
  const botR = R + 0.02
  for (let i = 0; i <= domeSteps; i++) {
    const a = -Math.PI / 2 + (i / domeSteps) * (Math.PI / 2)
    bottomProfile.push(
      new THREE.Vector2(Math.max(0.002, Math.cos(a) * botR), -HALF_CYL + Math.sin(a) * botR),
    )
  }
  // Mikro pahlı ergonomik omuz geçişi
  bottomProfile.push(new THREE.Vector2(botR, -0.075))
  bottomProfile.push(new THREE.Vector2(botR - 0.012, -0.045))
  bottomProfile.push(new THREE.Vector2(botR - 0.012, 0.006))
  bottomProfile.push(new THREE.Vector2(botR - 0.052, 0.024))
  bottomProfile.push(new THREE.Vector2(botR - 0.082, 0.024))
  bottomProfile.push(new THREE.Vector2(botR - 0.092, -0.18))
  bottomProfile.push(new THREE.Vector2(0.002, -0.18))

  const bottomGeo = new THREE.LatheGeometry(bottomProfile, 64)
  bottomGeo.computeVertexNormals()

  // Lüks mat obsidyen seramik bitiş (Apple Ceramic / Porsche Matte Obsidian hissi)
  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#121418'),
    metalness: 0.08,
    roughness: 0.44,
    clearcoat: 0.48,
    clearcoatRoughness: 0.26,
    sheen: 0.35,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color('#2d333b'),
    envMapIntensity: 0.85,
    transparent: true,
  })
  const bottomMesh = new THREE.Mesh(bottomGeo, titaniumMat)
  bottomAssembly.add(bottomMesh)

  // İnce gömülü fiber optik telemetri mühür halkası (kalın neon yerine jilet inceliğinde 0.009)
  const ringGeo = new THREE.TorusGeometry(botR - 0.005, 0.009, 14, 64)
  ringGeo.rotateX(Math.PI / 2)
  const telemetryRingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#D2FF00'),
    emissive: new THREE.Color('#D2FF00'),
    emissiveIntensity: 1.85,
    roughness: 0.25,
    metalness: 0.15,
    transparent: true,
  })
  const ringMesh = new THREE.Mesh(ringGeo, telemetryRingMat)
  ringMesh.position.y = -0.028
  bottomAssembly.add(ringMesh)

  // Alt hazne içi mat grafit dozaj platformu (patlatılmış CAD görünümünde net okunur)
  const septumGeo = new THREE.CylinderGeometry(R - 0.1, R - 0.085, 0.11, 48)
  const septumMesh = new THREE.Mesh(septumGeo, collarMat)
  septumMesh.position.y = -0.055
  bottomAssembly.add(septumMesh)

  // İnce koyu antrasit mikro oluk halkaları (parlak beyaz Tron çizgisi YOK, zarif endüstriyel doku!)
  const grooveGeo = new THREE.TorusGeometry(botR + 0.001, 0.0045, 10, 64)
  grooveGeo.rotateX(Math.PI / 2)
  const grooveMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#343a42'),
    metalness: 0.35,
    roughness: 0.32,
    envMapIntensity: 1.0,
    transparent: true,
  })
  const grooveA = new THREE.Mesh(grooveGeo, grooveMat)
  grooveA.position.y = -0.15
  const grooveB = new THREE.Mesh(grooveGeo, grooveMat)
  grooveB.position.y = -0.74
  bottomAssembly.add(grooveA, grooveB)

  // =========================================================================
  // 3. İÇ ÇEKİRDEK: 18 BASAMAKLI GERÇEK DNA ÇİFT SARMAL + KILCAL CAM ÇUBUK + 140 JEL KÜRE
  // =========================================================================
  const helixPtsA: THREE.Vector3[] = []
  const helixPtsB: THREE.Vector3[] = []
  const steps = 48
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const y = -0.22 + t * 1.24
    const ang = t * Math.PI * 3.6
    const rad = 0.175 * (1 - 0.22 * Math.pow(t * 2 - 1, 2))
    helixPtsA.push(new THREE.Vector3(Math.cos(ang) * rad, y, Math.sin(ang) * rad))
    helixPtsB.push(new THREE.Vector3(-Math.cos(ang) * rad, y, -Math.sin(ang) * rad))
  }
  const helixGeoA = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPtsA), 60, 0.012, 8, false)
  const helixGeoB = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPtsB), 60, 0.012, 8, false)
  const helixStrandMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#eef2ee'),
    emissive: new THREE.Color('#D2FF00'),
    emissiveIntensity: 0.85,
    metalness: 0.12,
    roughness: 0.28,
    transparent: true,
  })
  coreAssembly.add(new THREE.Mesh(helixGeoA, helixStrandMat))
  coreAssembly.add(new THREE.Mesh(helixGeoB, helixStrandMat))

  // 18 adet DNA çapraz bağ basamağı (InstancedMesh — yalnızca 1 draw call!)
  const RUNG_COUNT = 18
  const rungGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 1, 8)
  rungGeo.rotateZ(Math.PI / 2)
  const rungMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cfd5d9'),
    emissive: new THREE.Color('#D2FF00'),
    emissiveIntensity: 0.35,
    roughness: 0.35,
    metalness: 0.15,
    transparent: true,
  })
  const rungsMesh = new THREE.InstancedMesh(rungGeo, rungMat, RUNG_COUNT)
  const rungDummy = new THREE.Object3D()
  for (let i = 0; i < RUNG_COUNT; i++) {
    const t = (i + 0.5) / RUNG_COUNT
    const y = -0.22 + t * 1.24
    const ang = t * Math.PI * 3.6
    const rad = 0.175 * (1 - 0.22 * Math.pow(t * 2 - 1, 2))
    rungDummy.position.set(0, y, 0)
    rungDummy.rotation.set(0, -ang, 0)
    rungDummy.scale.set(rad * 1.92, 1, 1)
    rungDummy.updateMatrix()
    rungsMesh.setMatrixAt(i, rungDummy.matrix)
  }
  rungsMesh.instanceMatrix.needsUpdate = true
  coreAssembly.add(rungsMesh)

  // Merkezi yarı saydam biyo-serum kılcal tüpü
  const capillaryGeo = new THREE.CylinderGeometry(0.032, 0.032, 1.18, 20)
  const capillaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e8f0ec'),
    roughness: 0.08,
    metalness: 0.0,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  })
  const capillaryMesh = new THREE.Mesh(capillaryGeo, capillaryMat)
  capillaryMesh.position.y = 0.4
  coreAssembly.add(capillaryMesh)

  // 140 Farklı Ölçekli Jelatinimsi Klinik Mikro-İnci (InstancedMesh — tek draw call!)
  const BEAD_COUNT = 140
  const beadGeo = new THREE.SphereGeometry(0.052, 16, 12)
  const beadMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    metalness: 0.04,
    roughness: 0.2,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
    emissive: new THREE.Color('#1d2118'),
    emissiveIntensity: 0.26,
    envMapIntensity: 1.2,
    transparent: true,
  })
  const beadsMesh = new THREE.InstancedMesh(beadGeo, beadMat, BEAD_COUNT)
  beadsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  beadsMesh.renderOrder = 2
  coreAssembly.add(beadsMesh)

  const beads: MicroBeadSpec[] = []
  const tmpColor = new THREE.Color()
  const cGraphitePearl = new THREE.Color('#666e76')
  const cAccentPearl = new THREE.Color('#D2FF00')
  const cAlabaster = new THREE.Color('#f4f5f2')

  for (let i = 0; i < BEAD_COUNT; i++) {
    const u = rng()
    const y = 0.08 + u * 1.06
    const maxRAtY =
      y > HALF_CYL
        ? Math.sqrt(Math.max(0.02, R * R - (y - HALF_CYL) ** 2)) - 0.085
        : R - 0.095
    const rad = Math.sqrt(rng()) * Math.max(0.06, maxRAtY)
    const ang = rng() * Math.PI * 2
    const restPos = new THREE.Vector3(Math.cos(ang) * rad, y, Math.sin(ang) * rad)

    // Patlatılmış CAD halinde çift sarmal etrafında zarif akışkan yörünge
    const strandOffset = i % 2 === 0 ? 0 : Math.PI
    const t = i / BEAD_COUNT
    const helixY = -0.82 + t * 2.12
    const helixAngle = t * Math.PI * 5.2 + strandOffset
    const helixRadius = 0.56 + (i % 5) * 0.09

    const tierRoll = rng()
    const tier: 0 | 1 | 2 = tierRoll < 0.24 ? 0 : tierRoll < 0.62 ? 1 : 2
    // Gerçekçi boy çeşitliliği (küçük kristal noktacıklardan büyük biyo-incilere)
    const scale = 0.52 + Math.pow(rng(), 1.45) * 0.92
    const phase = rng() * Math.PI * 2

    beads.push({
      restPos,
      helixAngle,
      helixY,
      helixRadius,
      scale,
      phase,
      tier,
      dynOffset: new THREE.Vector3(),
      dynVel: new THREE.Vector3(),
    })

    if (tier === 0) tmpColor.copy(cGraphitePearl)
    else if (tier === 1) tmpColor.copy(cAccentPearl)
    else tmpColor.copy(cAlabaster)
    beadsMesh.setColorAt(i, tmpColor)
  }
  if (beadsMesh.instanceColor) beadsMesh.instanceColor.needsUpdate = true

  const shadowTex = createSoftShadowTexture()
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
  const glassDarkTint = new THREE.Color('#eef4f7')
  const glassLightTint = new THREE.Color('#cad4dc')
  const ceramicDarkTint = new THREE.Color('#121418')
  const ceramicLightTint = new THREE.Color('#1e2228')

  let helixPhase = 0
  let beadPhase = 0
  let solidQueueOpaque = false
  const solidMaterials: THREE.Material[] = [
    titaniumMat,
    collarMat,
    grooveMat,
    telemetryRingMat,
    helixStrandMat,
    rungMat,
    beadMat,
  ]
  const tmpRing = new THREE.Vector3()
  const ringTilt = new THREE.Euler(0.44, 0, -0.22, 'ZXY')
  const sstep = (a: number, b: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }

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
    assemble = 1,
  }) => {
    const e = Math.max(0, Math.min(1, explode))
    const smoothE = e * e * (3 - 2 * e)
    const stepDt = Math.min(0.033, Math.max(0.001, dt))
    const asm = Math.max(0, Math.min(1, assemble))
    const asmEase = sstep(0, 1, asm)
    const unAsm = 1 - asmEase

    // Doğuş montajı: üst cam kubbe ve alt seramik gövde uzaktan süzülüp
    // karşı yönlerde yumuşakça vidalanarak birleşir (pat diye belirme yok!)
    topAssembly.position.y = smoothE * 0.76 + unAsm * unAsm * 1.15
    bottomAssembly.position.y = -smoothE * 0.74 - unAsm * unAsm * 1.05
    topAssembly.rotation.y = unAsm * 0.85
    bottomAssembly.rotation.y = -unAsm * 0.85
    // Monoton faz entegrasyonu: patlatma veya profil değişiminde asla hızlı sıçrayarak dönmez!
    const motionFactor = timeSec > 0 ? 1 : 0
    helixPhase += stepDt * (0.14 + smoothE * 0.12) * releaseSpeed * motionFactor
    beadPhase += stepDt * 0.2 * releaseSpeed * motionFactor
    coreAssembly.rotation.y = helixPhase

    const shellFade = sstep(0.04, 0.62, asm)
    const coreFade = sstep(0.3, 0.88, asm)
    const beadFade = sstep(0.0, 0.3, asm)
    const glassFade = sstep(0.12, 0.92, asm)
    // Parçalar tam kenetlendiği anda telemetri halkasında tek, sessiz bir kilit parlaması
    const lockGlow = Math.exp(-Math.pow((asm - 0.9) * 9, 2))

    // Parçalar tam oturduğunda katı gövdeyi Opaque sıraya geçir (depth buffer kesin yazılır ->
    // arka yörünge halkaları kapsülün arkasında kalır, ön halkalar kapsülün önünden kusursuz geçer!)
    const wantOpaque = asm >= 0.94
    if (wantOpaque !== solidQueueOpaque) {
      solidQueueOpaque = wantOpaque
      for (let m = 0; m < solidMaterials.length; m++) {
        solidMaterials[m].transparent = !wantOpaque
        solidMaterials[m].depthWrite = true
        solidMaterials[m].needsUpdate = true
      }
    }

    glassRimMat.uniforms.uAccent.value.copy(accentColor)
    glassRimMat.uniforms.uLightBlend.value = lightBlend
    glassRimMat.uniforms.uTime.value = timeSec
    glassRimMat.uniforms.uAssemble.value = asm
    glassOuterMat.color.copy(glassDarkTint).lerp(glassLightTint, lightBlend)
    glassOuterMat.opacity = THREE.MathUtils.lerp(0.13, 0.2, lightBlend) * glassFade
    titaniumMat.color.copy(ceramicDarkTint).lerp(ceramicLightTint, lightBlend * 0.45)
    titaniumMat.opacity = shellFade
    collarMat.opacity = shellFade
    grooveMat.opacity = shellFade

    telemetryRingMat.color.copy(accentColor)
    telemetryRingMat.emissive.copy(accentColor)
    telemetryRingMat.emissiveIntensity =
      THREE.MathUtils.lerp(1.85, 0.9, lightBlend) * (1 + lockGlow * 1.1)
    telemetryRingMat.opacity = shellFade

    helixStrandMat.emissive.copy(accentColor)
    helixStrandMat.emissiveIntensity = THREE.MathUtils.lerp(0.95, 0.5, lightBlend)
    helixStrandMat.opacity = coreFade
    rungMat.emissive.copy(accentColor)
    rungMat.emissiveIntensity = THREE.MathUtils.lerp(0.38, 0.15, lightBlend)
    rungMat.opacity = coreFade
    capillaryMat.opacity = 0.22 * coreFade

    beadMat.emissive.copy(accentColor)
    beadMat.emissiveIntensity = THREE.MathUtils.lerp(0.28, 0.12, lightBlend)
    beadMat.opacity = beadFade
    shadowMat.opacity = lightBlend * 0.28 * shellFade

    const activeScaleBoost = 0.76 + dosageDensity * 0.34
    for (let i = 0; i < BEAD_COUNT; i++) {
      const b = beads[i]
      const bobX = Math.sin(beadPhase * 1.9 + b.phase) * 0.02
      const bobY = Math.cos(beadPhase * 1.6 + b.phase * 1.3) * 0.026
      const bobZ = Math.sin(beadPhase * 1.75 + b.phase * 0.7) * 0.02

      const rx = b.restPos.x + bobX
      const ry = b.restPos.y + bobY
      const rz = b.restPos.z + bobZ

      const spinAng = b.helixAngle + beadPhase
      const hx = Math.cos(spinAng) * b.helixRadius
      const hy = b.helixY + Math.sin(beadPhase * 2.1 + b.phase) * 0.055
      const hz = Math.sin(spinAng) * b.helixRadius

      tmpBeadTarget.set(
        THREE.MathUtils.lerp(rx, hx, smoothE),
        THREE.MathUtils.lerp(ry, hy, smoothE),
        THREE.MathUtils.lerp(rz, hz, smoothE),
      )

      // Doğuş: her mikro-inci elips yörünge tozundan sırayla kopup sarmal bir yay çizerek yerine akar
      const delay = (i / BEAD_COUNT) * 0.42
      const ti = Math.max(0, Math.min(1, (asm - delay) / 0.58))
      const te = ti * ti * (3 - 2 * ti)
      if (te < 0.999) {
        const ringA = b.helixAngle * 0.6 + beadPhase * 0.6 + b.phase
        const ringR = 1.55 + (i % 7) * 0.07
        tmpRing
          .set(
            Math.cos(ringA) * ringR * 1.25,
            Math.sin(ringA * 2 + b.phase) * 0.05,
            Math.sin(ringA) * ringR * 0.72,
          )
          .applyEuler(ringTilt)
        tmpRing.lerp(tmpBeadTarget, te)
        tmpRing.y += Math.sin(te * Math.PI) * 0.22
        tmpBeadTarget.copy(tmpRing)
      }

      const freedom = 0.08 + smoothE * 0.92
      if (pointerLocal && smoothE > 0.05) {
        tmpBeadDelta.copy(tmpBeadTarget).add(b.dynOffset).sub(pointerLocal)
        const d = tmpBeadDelta.length()
        if (d < 0.88 && d > 0.001) {
          const push = ((0.88 - d) / 0.88) * 12.5 * smoothE
          tmpBeadDelta.divideScalar(d)
          b.dynVel.addScaledVector(tmpBeadDelta, push * stepDt)
        }
      }
      if (Math.abs(spinKick) > 0.05) {
        b.dynVel.x += Math.cos(b.phase + timeSec * 4) * spinKick * 0.32 * freedom * stepDt
        b.dynVel.y += Math.sin(b.phase * 1.7 + timeSec * 3) * spinKick * 0.25 * freedom * stepDt
      }
      b.dynVel.addScaledVector(b.dynOffset, -28.0 * stepDt)
      b.dynVel.multiplyScalar(Math.exp(-5.5 * stepDt))
      b.dynOffset.addScaledVector(b.dynVel, stepDt)
      if (b.dynOffset.lengthSq() > 0.6 * 0.6) b.dynOffset.setLength(0.6)

      dummy.position.copy(tmpBeadTarget).addScaledVector(b.dynOffset, freedom)
      dummy.scale.setScalar(
        b.scale * activeScaleBoost * (1 + smoothE * 0.14) * (0.32 + 0.68 * te),
      )
      dummy.updateMatrix()
      beadsMesh.setMatrixAt(i, dummy.matrix)

      if (b.tier === 0) {
        curBeadColor.copy(cGraphitePearl).lerp(accentColor, 0.18)
      } else if (b.tier === 1) {
        curBeadColor.copy(accentColor).lerp(cAlabaster, 0.25)
      } else {
        curBeadColor.copy(cAlabaster)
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
    grooveMat.dispose()
    helixGeoA.dispose()
    helixGeoB.dispose()
    helixStrandMat.dispose()
    rungGeo.dispose()
    rungMat.dispose()
    capillaryGeo.dispose()
    capillaryMat.dispose()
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
