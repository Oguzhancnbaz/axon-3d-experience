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
  tier: 0 | 1 | 2 // 0 = botanical sage (Sitikolin), 1 = champagne amber (Hericium), 2 = frosted mineral bone (L-Teanin)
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
    /** 0: henüz doğmadı, 1: tamamen birleşmiş kapsül */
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
    g.addColorStop(0, 'rgba(10, 12, 14, 0.38)')
    g.addColorStop(0.45, 'rgba(10, 12, 14, 0.13)')
    g.addColorStop(0.78, 'rgba(10, 12, 14, 0.025)')
    g.addColorStop(1, 'rgba(10, 12, 14, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/**
 * İsviçre Klinik Biyoteknoloji Kalitesinde Çift Fazlı Enterik Kapsül (AXON-01):
 * - Üst Kubbe: Lazer kazımalı dozaj ölçek çizgili borosilikat optik cam + temiz stüdyo softbox yansıması.
 * - Alt Gövde: Site paletiyle birebir uyumlu Mineral Obsidyen mat biyo-seramik kabuk, fırçalanmış
 *   şampanya-titanyum pah halkası ve ince gömülü adaçayı optik telemetri mührü.
 * - İç Çekirdek & 260 Farmasötik Mikro-Pellet:
 *   Kaba zıplayan büyük toplar yerine gerçek sürekli-salınım mikro-küreleri + her kare çalışan
 *   katı 3D analitik kabuk çarpışma/sınır kilidi (kapak veya alt gövde duvarından ASLA geçmez!).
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
  const WALL_CLEARANCE = 0.068
  const INNER_R = R - WALL_CLEARANCE
  const PELLET_BASE_R = 0.024
  const domeSteps = 28

  // =========================================================================
  // 1. ÜST BOROSİLİKAT OPTİK CAM KUBBE (Lazer Ölçek Çizgili + Süt Beyazı Yok)
  // =========================================================================
  const topProfile: THREE.Vector2[] = []
  topProfile.push(new THREE.Vector2(R - 0.052, 0.03))
  topProfile.push(new THREE.Vector2(R - 0.014, 0.03))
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

  const glassOuterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#eef2ee'),
    roughness: 0.028,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.018,
    reflectivity: 0.94,
    transparent: true,
    opacity: 0.11,
    envMapIntensity: 1.4,
    depthWrite: false,
    side: THREE.FrontSide,
  })
  const topGlassMesh = new THREE.Mesh(topGlassGeo, glassOuterMat)
  topGlassMesh.renderOrder = 4
  topGlassMesh.matrixAutoUpdate = false
  topGlassMesh.updateMatrix()
  topAssembly.add(topGlassMesh)

  // Stüdyo CGI Softbox Yansıması + Lazer Kazımalı Klinik Dozaj Ölçek Çizgileri (0 ek draw call!)
  const glassRimMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uAccent: { value: new THREE.Color('#89B8A0') },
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

        float rimOuter = pow(1.0 - ndv, 3.2);
        float rimInner = pow(1.0 - ndv, 7.6);

        vec3 R = reflect(-V, N);
        float strip1 = smoothstep(0.85, 0.965, dot(R, normalize(vec3(-0.62, 0.34, 0.71))));
        float strip2 = smoothstep(0.91, 0.985, dot(R, normalize(vec3(0.74, 0.22, 0.63)))) * 0.5;
        float topGlint = smoothstep(0.92, 0.99, dot(R, normalize(vec3(-0.15, 0.92, 0.36)))) * 0.6;
        float spec = strip1 * 0.58 + strip2 + topGlint;

        // İsviçre laboratuvar camı lazer mikro-ölçek çizgileri (y: 0.16..0.72 arası silindirik şerit)
        float ang = atan(vLocalPos.x, vLocalPos.z);
        float inScaleZone = smoothstep(0.15, 0.18, vLocalPos.y) * (1.0 - smoothstep(0.70, 0.74, vLocalPos.y));
        float majorY = abs(fract((vLocalPos.y - 0.16) * 5.0) - 0.5);
        float minorY = abs(fract((vLocalPos.y - 0.16) * 20.0) - 0.5);
        float tickMajor = smoothstep(0.055, 0.012, majorY) * smoothstep(0.24, 0.14, abs(ang));
        float tickMinor = smoothstep(0.10, 0.02, minorY) * smoothstep(0.11, 0.05, abs(ang));
        float laserScale = max(tickMajor, tickMinor * 0.65) * inScaleZone * smoothstep(0.2, 0.65, ndv);

        float lipBounce = exp(-max(0.0, vLocalPos.y - 0.04) * 5.4) * (0.35 + rimOuter * 0.65);

        vec3 darkGlass = mix(vec3(0.84, 0.88, 0.87), uAccent, lipBounce * 0.52 + rimInner * 0.26);
        darkGlass += vec3(0.97, 0.99, 0.97) * (spec + laserScale * 0.42);

        vec3 lightGlass = mix(vec3(0.12, 0.15, 0.15), uAccent * 0.55, lipBounce * 0.38);
        lightGlass = mix(lightGlass, vec3(0.18, 0.24, 0.21), laserScale * 0.65);
        vec3 col = mix(darkGlass, lightGlass, uLightBlend);

        float alpha = clamp(
          rimOuter * mix(0.54, 0.60, uLightBlend) +
          rimInner * 0.34 +
          spec * mix(0.55, 0.22, uLightBlend) +
          lipBounce * 0.22 +
          laserScale * 0.26,
          0.0,
          0.90
        );

        float band = mix(-0.12, 1.42, uAssemble);
        float reveal = smoothstep(band + 0.03, band - 0.1, vLocalPos.y);
        float scan = exp(-pow((vLocalPos.y - band) * 15.0, 2.0)) *
          (1.0 - smoothstep(0.8, 1.0, uAssemble)) * step(0.002, uAssemble);
        col = mix(col, uAccent * 1.25 + vec3(0.1), scan * 0.65);
        alpha = max(alpha * reveal, scan * 0.45);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
  const glassRimMesh = new THREE.Mesh(topGlassGeo, glassRimMat)
  glassRimMesh.scale.setScalar(0.984)
  glassRimMesh.renderOrder = 3
  glassRimMesh.matrixAutoUpdate = false
  glassRimMesh.updateMatrix()
  topAssembly.add(glassRimMesh)

  // Fırçalanmış antrasit-obsidyen hassas kilit yakası
  const collarProfile: THREE.Vector2[] = [
    new THREE.Vector2(R - 0.058, 0.0),
    new THREE.Vector2(R + 0.011, 0.0),
    new THREE.Vector2(R + 0.016, 0.018),
    new THREE.Vector2(R + 0.016, 0.068),
    new THREE.Vector2(R + 0.004, 0.092),
    new THREE.Vector2(R - 0.058, 0.092),
  ]
  const collarGeo = new THREE.LatheGeometry(collarProfile, 64)
  const collarMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#1F2325'),
    metalness: 0.28,
    roughness: 0.38,
    clearcoat: 0.36,
    clearcoatRoughness: 0.24,
    envMapIntensity: 0.9,
    transparent: true,
    depthWrite: true,
  })
  const collarMesh = new THREE.Mesh(collarGeo, collarMat)
  collarMesh.renderOrder = 1
  collarMesh.matrixAutoUpdate = false
  collarMesh.updateMatrix()
  topAssembly.add(collarMesh)

  // =========================================================================
  // 2. ALT MİNERAL OBSİDYEN MAT BİYO-SERAMİK GÖVDE (Siteyle Birebir Uyumlu)
  // =========================================================================
  const bottomProfile: THREE.Vector2[] = []
  const botR = R + 0.018
  for (let i = 0; i <= domeSteps; i++) {
    const a = -Math.PI / 2 + (i / domeSteps) * (Math.PI / 2)
    bottomProfile.push(
      new THREE.Vector2(Math.max(0.002, Math.cos(a) * botR), -HALF_CYL + Math.sin(a) * botR),
    )
  }
  bottomProfile.push(new THREE.Vector2(botR, -0.075))
  bottomProfile.push(new THREE.Vector2(botR - 0.012, -0.045))
  bottomProfile.push(new THREE.Vector2(botR - 0.012, 0.006))
  bottomProfile.push(new THREE.Vector2(botR - 0.052, 0.024))
  bottomProfile.push(new THREE.Vector2(botR - 0.082, 0.024))
  bottomProfile.push(new THREE.Vector2(botR - 0.092, -0.18))
  bottomProfile.push(new THREE.Vector2(0.002, -0.18))

  const bottomGeo = new THREE.LatheGeometry(bottomProfile, 64)
  bottomGeo.computeVertexNormals()

  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#0E1112'),
    metalness: 0.06,
    roughness: 0.46,
    clearcoat: 0.42,
    clearcoatRoughness: 0.28,
    sheen: 0.32,
    sheenRoughness: 0.58,
    sheenColor: new THREE.Color('#28312E'),
    envMapIntensity: 0.82,
    transparent: true,
    depthWrite: true,
  })
  const bottomMesh = new THREE.Mesh(bottomGeo, titaniumMat)
  bottomMesh.renderOrder = 1
  bottomMesh.matrixAutoUpdate = false
  bottomMesh.updateMatrix()
  bottomAssembly.add(bottomMesh)

  // Gömülü botanik-adaçayı / profil vurgu optik mühür halkası
  const ringGeo = new THREE.TorusGeometry(botR - 0.004, 0.0085, 14, 64)
  ringGeo.rotateX(Math.PI / 2)
  const telemetryRingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#89B8A0'),
    emissive: new THREE.Color('#89B8A0'),
    emissiveIntensity: 1.65,
    roughness: 0.26,
    metalness: 0.14,
    transparent: true,
    depthWrite: true,
  })
  const ringMesh = new THREE.Mesh(ringGeo, telemetryRingMat)
  ringMesh.position.y = -0.028
  ringMesh.renderOrder = 1
  ringMesh.matrixAutoUpdate = false
  ringMesh.updateMatrix()
  bottomAssembly.add(ringMesh)

  // Alt hazne içi mat grafit dozaj platformu
  const septumGeo = new THREE.CylinderGeometry(R - 0.1, R - 0.085, 0.1, 48)
  const septumMesh = new THREE.Mesh(septumGeo, collarMat)
  septumMesh.position.y = -0.05
  septumMesh.renderOrder = 1
  septumMesh.matrixAutoUpdate = false
  septumMesh.updateMatrix()
  bottomAssembly.add(septumMesh)

  // Fırçalanmış sıcak şampanya-titanyum mikro oluk halkaları (AXON renk kimliği!)
  const grooveGeo = new THREE.TorusGeometry(botR + 0.001, 0.0042, 10, 64)
  grooveGeo.rotateX(Math.PI / 2)
  const grooveMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#7B6E57'),
    metalness: 0.55,
    roughness: 0.34,
    envMapIntensity: 1.1,
    transparent: true,
    depthWrite: true,
  })
  const grooveA = new THREE.Mesh(grooveGeo, grooveMat)
  grooveA.position.y = -0.15
  grooveA.renderOrder = 1
  grooveA.matrixAutoUpdate = false
  grooveA.updateMatrix()
  const grooveB = new THREE.Mesh(grooveGeo, grooveMat)
  grooveB.position.y = -0.74
  grooveB.renderOrder = 1
  grooveB.matrixAutoUpdate = false
  grooveB.updateMatrix()
  bottomAssembly.add(grooveA, grooveB)

  // =========================================================================
  // 3. İÇ ÇEKİRDEK: ÇİFT SARMAL TAŞIYICI İSKELE (y ∈ [-0.46, +0.62] — Asla Kapaklara Çarpmaz!)
  // =========================================================================
  const helixPtsA: THREE.Vector3[] = []
  const helixPtsB: THREE.Vector3[] = []
  const steps = 44
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const y = -0.44 + t * 1.04
    const ang = t * Math.PI * 3.4
    const rad = 0.148 * (1 - 0.2 * Math.pow(t * 2 - 1, 2))
    helixPtsA.push(new THREE.Vector3(Math.cos(ang) * rad, y, Math.sin(ang) * rad))
    helixPtsB.push(new THREE.Vector3(-Math.cos(ang) * rad, y, -Math.sin(ang) * rad))
  }
  const helixGeoA = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPtsA), 56, 0.01, 8, false)
  const helixGeoB = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPtsB), 56, 0.01, 8, false)
  const helixStrandMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ecefe9'),
    emissive: new THREE.Color('#89B8A0'),
    emissiveIntensity: 0.78,
    metalness: 0.12,
    roughness: 0.28,
    transparent: true,
    depthWrite: true,
  })
  const helixMeshA = new THREE.Mesh(helixGeoA, helixStrandMat)
  helixMeshA.renderOrder = 1
  helixMeshA.matrixAutoUpdate = false
  helixMeshA.updateMatrix()
  const helixMeshB = new THREE.Mesh(helixGeoB, helixStrandMat)
  helixMeshB.renderOrder = 1
  helixMeshB.matrixAutoUpdate = false
  helixMeshB.updateMatrix()
  coreAssembly.add(helixMeshA, helixMeshB)

  const RUNG_COUNT = 16
  const rungGeo = new THREE.CylinderGeometry(0.0048, 0.0048, 1, 8)
  rungGeo.rotateZ(Math.PI / 2)
  const rungMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cfd5d1'),
    emissive: new THREE.Color('#89B8A0'),
    emissiveIntensity: 0.32,
    roughness: 0.34,
    metalness: 0.14,
    transparent: true,
    depthWrite: true,
  })
  const rungsMesh = new THREE.InstancedMesh(rungGeo, rungMat, RUNG_COUNT)
  const rungDummy = new THREE.Object3D()
  for (let i = 0; i < RUNG_COUNT; i++) {
    const t = (i + 0.5) / RUNG_COUNT
    const y = -0.44 + t * 1.04
    const ang = t * Math.PI * 3.4
    const rad = 0.148 * (1 - 0.2 * Math.pow(t * 2 - 1, 2))
    rungDummy.position.set(0, y, 0)
    rungDummy.rotation.set(0, -ang, 0)
    rungDummy.scale.set(rad * 1.9, 1, 1)
    rungDummy.updateMatrix()
    rungsMesh.setMatrixAt(i, rungDummy.matrix)
  }
  rungsMesh.instanceMatrix.needsUpdate = true
  rungsMesh.renderOrder = 1
  rungsMesh.matrixAutoUpdate = false
  rungsMesh.updateMatrix()
  coreAssembly.add(rungsMesh)

  const capillaryGeo = new THREE.CylinderGeometry(0.026, 0.026, 1.02, 20)
  const capillaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e6eeea'),
    roughness: 0.1,
    metalness: 0.0,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  })
  const capillaryMesh = new THREE.Mesh(capillaryGeo, capillaryMat)
  capillaryMesh.position.y = 0.08
  capillaryMesh.renderOrder = 2
  capillaryMesh.matrixAutoUpdate = false
  capillaryMesh.updateMatrix()
  coreAssembly.add(capillaryMesh)

  // =========================================================================
  // 4. 260 HASSAS FARMASÖTİK MİKRO-PELLET (Sıfır Kapağa Çarpma — Katı 3D Kabuk Kilidi!)
  // =========================================================================
  const BEAD_COUNT = 260
  const beadGeo = new THREE.SphereGeometry(PELLET_BASE_R, 14, 10)
  const beadMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    metalness: 0.03,
    roughness: 0.24,
    clearcoat: 0.78,
    clearcoatRoughness: 0.14,
    emissive: new THREE.Color('#161b18'),
    emissiveIntensity: 0.22,
    envMapIntensity: 1.1,
    transparent: true,
    depthWrite: true,
  })
  const beadsMesh = new THREE.InstancedMesh(beadGeo, beadMat, BEAD_COUNT)
  beadsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  beadsMesh.renderOrder = 2
  coreAssembly.add(beadsMesh)

  const beads: MicroBeadSpec[] = []
  const tmpColor = new THREE.Color()
  const cSagePellet = new THREE.Color('#74A88F')
  const cAmberPellet = new THREE.Color('#CFA86C')
  const cBonePellet = new THREE.Color('#E8EAE6')

  for (let i = 0; i < BEAD_COUNT; i++) {
    const scale = 0.68 + Math.pow(rng(), 1.3) * 0.5
    const pelletR = PELLET_BASE_R * scale * 1.15

    // Kapalı halde: her mikro-pellet üst borosilikat haznenin TAM İÇİNE yerleştirilir (y: 0.16..1.14)
    const u = rng()
    const y = 0.16 + u * 0.94
    const maxRAtY =
      y > HALF_CYL
        ? Math.sqrt(Math.max(0.008, INNER_R * INNER_R - (y - HALF_CYL) ** 2)) - pelletR - 0.025
        : INNER_R - pelletR - 0.025
    // İç çekirdek (r=0.165) ile cam duvar arasında düzenli konsantrik dolum
    const minRad = y < 0.66 ? 0.18 : 0.04
    const safeMaxR = Math.max(minRad + 0.02, maxRAtY)
    const rad = minRad + Math.sqrt(rng()) * Math.max(0, safeMaxR - minRad)
    const ang = rng() * Math.PI * 2
    const restPos = new THREE.Vector3(Math.cos(ang) * rad, y, Math.sin(ang) * rad)

    // Açık / patlatılmış halde: yalnızca iki kapak arasındaki TAM AÇIK BOŞLUKTA (y: -0.62..+0.66)
    // iki disiplinli laminar mikro-pellet sarmal akışı — kapak veya alt hazneye ASLA temas etmez!
    const strandOffset = i % 2 === 0 ? 0 : Math.PI
    const t = (i + 0.5) / BEAD_COUNT
    const helixY = -0.60 + t * 1.24
    const helixAngle = t * Math.PI * 6.0 + strandOffset + (rng() - 0.5) * 0.28
    const helixRadius = 0.24 + (i % 4) * 0.062 + (rng() - 0.5) * 0.022

    const tierRoll = rng()
    const tier: 0 | 1 | 2 = tierRoll < 0.36 ? 0 : tierRoll < 0.68 ? 1 : 2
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

    if (tier === 0) tmpColor.copy(cSagePellet)
    else if (tier === 1) tmpColor.copy(cAmberPellet)
    else tmpColor.copy(cBonePellet)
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
  shadowMesh.matrixAutoUpdate = false
  shadowMesh.updateMatrix()
  root.add(shadowMesh)

  const dummy = new THREE.Object3D()
  const curBeadColor = new THREE.Color()
  const tmpBeadTarget = new THREE.Vector3()
  const tmpBeadPos = new THREE.Vector3()
  const tmpBeadDelta = new THREE.Vector3()
  const glassDarkTint = new THREE.Color('#eef2ee')
  const glassLightTint = new THREE.Color('#c8d0cc')
  const ceramicDarkTint = new THREE.Color('#0E1112')
  const ceramicLightTint = new THREE.Color('#1B2021')

  let helixPhase = 0
  let beadPhase = 0
  let lastBeadAccentR = -1
  let lastBeadAccentG = -1
  let lastBeadAccentB = -1

  const sstep = (a: number, b: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }

  /**
   * KATI VE SÜREKLİ 3D ANALİTİK KABUK ÇARPIŞMA / SINIR KİLİDİ (C1-sürekli, sıfır sıçrama, sıfır duvar geçişi!):
   * - Alt seramik gövde zemini daima katıdır (hiçbir pellet alt gövdeye giremez).
   * - Üst cam kubbe + yaka ağzı içi oyuk silindir/kubbe olarak modellenir:
   *   pelletler kapak açılırken yan duvarlardan değil, yalnızca açık dairesel yaka ağzından süzülerek
   *   merkezi boşluğa dökülür; tam açıldığında üst kapak ve alt gövdeden tamamen ayrı kalır.
   */
  const enforceShellContainment = (
    p: THREE.Vector3,
    pelletR: number,
    topY: number,
    botY: number,
    openFactor: number,
  ) => {
    // 1) Alt obsidyen-seramik taban kilidi (kapalıyken yaka üstünde, açıldıkça alt dudak üstünde)
    const closedFloor = 0.13 + pelletR
    const openFloor = botY + 0.085 + pelletR
    const floorY = Math.max(openFloor, THREE.MathUtils.lerp(closedFloor, openFloor, Math.min(1, openFactor * 2.2)))
    if (p.y < floorY) p.y = floorY

    // 2) Üst borosilikat cam kubbe + yaka ağzı oyuk sınır kilidi
    const localY = p.y - topY
    const mouthEntryY = -0.055 - pelletR

    if (localY >= mouthEntryY) {
      // Pellet üst kapağın içinde veya yaka ağzından süzülüyor -> cam duvarı ve yaka metalini asla delemez!
      const inCollarZone = localY < 0.12
      const maxCylR = (inCollarZone ? R - 0.092 : INNER_R - 0.012) - pelletR
      if (localY <= HALF_CYL) {
        const rho = Math.hypot(p.x, p.z)
        if (rho > maxCylR && rho > 0.0001) {
          const s = maxCylR / rho
          p.x *= s
          p.z *= s
        }
      } else {
        const dy = localY - HALF_CYL
        const d3 = Math.hypot(p.x, dy, p.z)
        const maxDomeR = INNER_R - 0.012 - pelletR
        if (d3 > maxDomeR && d3 > 0.0001) {
          const s = maxDomeR / d3
          p.x *= s
          p.z *= s
          p.y = topY + HALF_CYL + dy * s
        }
      }
    } else {
      // Pellet üst kapak ağzının tamamen altında, iki kapak arasındaki açık laboratuvar boşluğunda!
      const rho = Math.hypot(p.x, p.z)
      const minCoreR = 0.068 + pelletR
      const maxOrbitR = 0.52 - pelletR
      if (rho < minCoreR && rho > 0.0001) {
        const s = minCoreR / rho
        p.x *= s
        p.z *= s
      } else if (rho > maxOrbitR && rho > 0.0001) {
        const s = maxOrbitR / rho
        p.x *= s
        p.z *= s
      }
    }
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

    // 3 aşamalı hassas oluşum koreografisi:
    // 1) Önce iç çekirdek + 260 mikro-pellet toz ekseninden yoğunlaşır
    // 2) Ardından üst borosilikat cam kubbe ve alt fırçalanmış gövde ters dönerek kapanır
    // 3) Kapanma anında bel halkasında hassas kilitleme parıltısı (lockGlow) yanar
    const topY = smoothE * 0.94 + unAsm * unAsm * 1.38
    const botY = -smoothE * 0.90 - unAsm * unAsm * 1.28
    topAssembly.position.y = topY
    bottomAssembly.position.y = botY
    topAssembly.rotation.y = unAsm * 1.05
    bottomAssembly.rotation.y = -unAsm * 1.05

    const motionFactor = timeSec > 0 ? 1 : 0
    helixPhase += stepDt * (0.13 + smoothE * 0.1 + unAsm * 0.35) * releaseSpeed * motionFactor
    beadPhase += stepDt * 0.18 * releaseSpeed * motionFactor
    coreAssembly.rotation.y = helixPhase

    const coreFade = sstep(0.05, 0.46, asm)
    const beadFade = sstep(0.02, 0.34, asm)
    const shellFade = sstep(0.2, 0.74, asm)
    const glassFade = sstep(0.26, 0.92, asm)
    const lockGlow = Math.exp(-Math.pow((asm - 0.88) * 10, 2))

    glassRimMat.uniforms.uAccent.value.copy(accentColor)
    glassRimMat.uniforms.uLightBlend.value = lightBlend
    glassRimMat.uniforms.uTime.value = timeSec
    glassRimMat.uniforms.uAssemble.value = asm
    glassOuterMat.color.copy(glassDarkTint).lerp(glassLightTint, lightBlend)
    glassOuterMat.opacity = THREE.MathUtils.lerp(0.11, 0.18, lightBlend) * glassFade
    titaniumMat.color.copy(ceramicDarkTint).lerp(ceramicLightTint, lightBlend * 0.45)
    titaniumMat.opacity = shellFade
    collarMat.opacity = shellFade
    grooveMat.opacity = shellFade

    telemetryRingMat.color.copy(accentColor)
    telemetryRingMat.emissive.copy(accentColor)
    telemetryRingMat.emissiveIntensity =
      THREE.MathUtils.lerp(1.65, 0.85, lightBlend) * (1 + lockGlow * 1.0)
    telemetryRingMat.opacity = shellFade

    helixStrandMat.emissive.copy(accentColor)
    helixStrandMat.emissiveIntensity = THREE.MathUtils.lerp(0.82, 0.45, lightBlend)
    helixStrandMat.opacity = coreFade
    rungMat.emissive.copy(accentColor)
    rungMat.emissiveIntensity = THREE.MathUtils.lerp(0.34, 0.14, lightBlend)
    rungMat.opacity = coreFade
    capillaryMat.opacity = 0.2 * coreFade

    beadMat.emissive.copy(accentColor)
    beadMat.emissiveIntensity = THREE.MathUtils.lerp(0.22, 0.1, lightBlend)
    beadMat.opacity = beadFade
    shadowMat.opacity = lightBlend * 0.28 * shellFade

    // Kapaklar açık mı yoksa doğuş halinde mi? (Doğuşta da kapaklar açık olduğu için pelletler içten yoğunlaşır!)
    const openFactor = Math.max(smoothE, unAsm * 0.85)
    const activeScaleBoost = 0.84 + dosageDensity * 0.22

    for (let i = 0; i < BEAD_COUNT; i++) {
      const b = beads[i]
      // Mikro-süspansiyon salınımı: gerçek sıvı içi dengeli yüzme (abartılı sıçrama yok!)
      const bobX = Math.sin(beadPhase * 1.2 + b.phase) * 0.008
      const bobY = Math.cos(beadPhase * 1.05 + b.phase * 1.3) * 0.011
      const bobZ = Math.sin(beadPhase * 1.15 + b.phase * 0.7) * 0.008

      const rx = b.restPos.x + bobX
      const ry = b.restPos.y + topY * (1 - smoothE) + bobY
      const rz = b.restPos.z + bobZ

      // Açık halde: DNA çekirdeği etrafında sakin laminar çift-sarmal yörünge
      const spinAng = b.helixAngle + beadPhase * 0.85
      const hx = Math.cos(spinAng) * b.helixRadius
      const hy = b.helixY + Math.sin(beadPhase * 1.4 + b.phase) * 0.025
      const hz = Math.sin(spinAng) * b.helixRadius

      tmpBeadTarget.set(
        THREE.MathUtils.lerp(rx, hx, smoothE),
        THREE.MathUtils.lerp(ry, hy, smoothE),
        THREE.MathUtils.lerp(rz, hz, smoothE),
      )

      // Doğuş yoğunlaşması: kapak duvarlarından yanlamasına geçmek yerine eksen içinden zarifçe kristalleşir!
      const delay = (i / BEAD_COUNT) * 0.35
      const ti = Math.max(0, Math.min(1, (asm - delay) / 0.65))
      const te = ti * ti * (3 - 2 * ti)
      if (te < 0.999) {
        const coreR = 0.14 + (i % 5) * 0.032
        const coreA = b.helixAngle + beadPhase * 0.5
        tmpBeadTarget.x = THREE.MathUtils.lerp(Math.cos(coreA) * coreR, tmpBeadTarget.x, te)
        tmpBeadTarget.y = THREE.MathUtils.lerp(b.helixY * 0.75, tmpBeadTarget.y, te)
        tmpBeadTarget.z = THREE.MathUtils.lerp(Math.sin(coreA) * coreR, tmpBeadTarget.z, te)
      }

      // Ağırbaşlı viskoz akışkan tepkisi (çocuksu zıplayan yay fiziği yok; kontrollü sönümlemeli laminar tepki)
      const freedom = smoothE * 0.55
      if (pointerLocal && smoothE > 0.15) {
        tmpBeadDelta.copy(tmpBeadTarget).add(b.dynOffset).sub(pointerLocal)
        const d = tmpBeadDelta.length()
        if (d < 0.62 && d > 0.001) {
          const push = ((0.62 - d) / 0.62) * 3.2 * smoothE
          tmpBeadDelta.divideScalar(d)
          b.dynVel.addScaledVector(tmpBeadDelta, push * stepDt)
        }
      }
      if (Math.abs(spinKick) > 0.06) {
        // Kullanıcı kapsülü döndürünce mikro-pelletler teğetsel viskoz sürüklenme hisseder
        const swirl = spinKick * 0.09 * (0.35 + freedom) * stepDt
        b.dynVel.x += -tmpBeadTarget.z * swirl
        b.dynVel.z += tmpBeadTarget.x * swirl
      }
      b.dynVel.addScaledVector(b.dynOffset, -24.0 * stepDt)
      b.dynVel.multiplyScalar(Math.exp(-7.5 * stepDt))
      b.dynOffset.addScaledVector(b.dynVel, stepDt)
      if (b.dynOffset.lengthSq() > 0.16 * 0.16) b.dynOffset.setLength(0.16)

      const finalScale = b.scale * activeScaleBoost * (0.25 + 0.75 * te)
      const pelletR = PELLET_BASE_R * finalScale

      tmpBeadPos.copy(tmpBeadTarget).addScaledVector(b.dynOffset, 0.25 + freedom)
      // Her karede katı 3D kapak/gövde çarpışma kilidi uygula (kapaklardan geçiş = %0!)
      enforceShellContainment(tmpBeadPos, pelletR, topY, botY, openFactor)

      dummy.position.copy(tmpBeadPos)
      dummy.scale.setScalar(finalScale)
      dummy.updateMatrix()
      beadsMesh.setMatrixAt(i, dummy.matrix)
    }
    beadsMesh.instanceMatrix.needsUpdate = true

    const colorDiff =
      Math.abs(accentColor.r - lastBeadAccentR) +
      Math.abs(accentColor.g - lastBeadAccentG) +
      Math.abs(accentColor.b - lastBeadAccentB)
    if (colorDiff > 0.0025) {
      lastBeadAccentR = accentColor.r
      lastBeadAccentG = accentColor.g
      lastBeadAccentB = accentColor.b
      for (let i = 0; i < BEAD_COUNT; i++) {
        const b = beads[i]
        if (b.tier === 0) {
          curBeadColor.copy(cSagePellet).lerp(accentColor, 0.28)
        } else if (b.tier === 1) {
          curBeadColor.copy(cAmberPellet).lerp(accentColor, 0.12)
        } else {
          curBeadColor.copy(cBonePellet)
        }
        beadsMesh.setColorAt(i, curBeadColor)
      }
      if (beadsMesh.instanceColor) beadsMesh.instanceColor.needsUpdate = true
    }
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
