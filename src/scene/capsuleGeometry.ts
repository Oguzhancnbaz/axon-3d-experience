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
  ribbonAngle: number
  ribbonRadius: number
  ribbonY: number
  ribbonTilt: number
  spiralStartAngle: number
  spiralStartR: number
  spiralStartY: number
  scale: number
  phase: number
  tier: 0 | 1 | 2 // 0 = matte porcelain ivory (Sitikolin), 1 = apothecary amber-gold (Hericium), 2 = smoked celadon (L-Teanin)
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
  glassRimMat: THREE.ShaderMaterial
  glassOuterMat: THREE.MeshPhysicalMaterial
  titaniumMat: THREE.MeshPhysicalMaterial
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
    tiltX?: number
    tiltZ?: number
    /** 0: henüz oluşmadı, 1: tamamen kenetlenmiş kapsül */
    assemble?: number
    /** 0: tam görünür, 1: beyaz sayfaya geçerken mühürlü halde optik süzülüşle kayboldu */
    exitFade?: number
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
    g.addColorStop(0, 'rgba(10, 12, 14, 0.34)')
    g.addColorStop(0.45, 'rgba(10, 12, 14, 0.11)')
    g.addColorStop(0.78, 'rgba(10, 12, 14, 0.02)')
    g.addColorStop(1, 'rgba(10, 12, 14, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/**
 * İsviçre Galenik Endüstriyel Tasarımı — AXON-01 Duocap® Çift Fazlı Kapsül:
 * - Klişe DNA sarmalı ve neon LED halka YOKTUR.
 * - Merkezde gerçek kapsül-içi-kapsül (Duocap®) buzlu kuvars iç ampulü ve kullanıcı
 *   döndürdükçe/eğdikçe fiziksel çalkalanan sıcak kehribar lipit sıvı menisküsü yer alır.
 * - Dış halka haznesinde 360 adet farklı boyutta mat-saten farmasötik mikro-küre
 *   (fildişi, füme kehribar, botanik adaçayı) laminar akışla yerleşir ve Beat 2'de
 *   yerçekimsiz diyagonal bir şerit dalgasına açılır.
 * - Üst borosilikat optik cam kubbe ve alt mat seramik gövde, belden kubbelere doğru
 *   optik yoğunlaşma dalgasıyla belirip 60° hassas süngü (bayonet) bükülmesiyle kilitlenir.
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
  const WALL_CLEARANCE = 0.064
  const INNER_R = R - WALL_CLEARANCE
  const AMPOULE_OUTER_R = 0.242
  const PELLET_BASE_R = 0.0172
  const domeSteps = 30

  // =========================================================================
  // 1. ÜST BOROSİLİKAT OPTİK CAM KUBBE (Stüdyo Softbox + İnce Film Kırılım + Lazer Ölçek)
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
    color: new THREE.Color('#eef0eb'),
    roughness: 0.024,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.016,
    reflectivity: 0.96,
    transparent: true,
    opacity: 0.085,
    envMapIntensity: 1.35,
    depthWrite: false,
    side: THREE.FrontSide,
  })
  const topGlassMesh = new THREE.Mesh(topGlassGeo, glassOuterMat)
  topGlassMesh.renderOrder = 5
  topGlassMesh.matrixAutoUpdate = false
  topGlassMesh.updateMatrix()
  topAssembly.add(topGlassMesh)

  // Leica/Aesop stüdyo optik cam kırılımı + ince film şampanya yansıması + yoğunlaşma dalgası
  const glassRimMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uAccent: { value: new THREE.Color('#89B8A0') },
      uLightBlend: { value: 0 },
      uTime: { value: 0 },
      uAssemble: { value: 1 },
      uExitFade: { value: 0 },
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
      uniform float uExitFade;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDir);
        float ndv = clamp(abs(dot(N, V)), 0.0001, 0.9999);

        // İki katmanlı cam duvar kırılımı (kalın borosilikat cidar hissi)
        float rimOuter = pow(1.0 - ndv, 3.4);
        float rimRazor = pow(1.0 - ndv, 8.2);

        // Stüdyo dikey softbox şerit yansımaları (ürün fotoğrafçılığı ışığı)
        vec3 R = reflect(-V, N);
        float stripKey = smoothstep(0.87, 0.975, dot(R, normalize(vec3(-0.64, 0.28, 0.71))));
        float stripFill = smoothstep(0.92, 0.99, dot(R, normalize(vec3(0.76, 0.18, 0.62)))) * 0.42;
        float crownHighlight = smoothstep(0.93, 0.992, dot(R, normalize(vec3(-0.18, 0.92, 0.34)))) * 0.52;
        float spec = stripKey * 0.62 + stripFill + crownHighlight;

        // İnce film optik sıcak-soğuk kırılım kayması (neon olmadan gerçek cam optiği)
        float iridPhase = (1.0 - ndv) * 4.2 + vLocalPos.y * 1.4;
        vec3 thinFilm = mix(vec3(0.86, 0.80, 0.68), vec3(0.72, 0.84, 0.79), 0.5 + 0.5 * sin(iridPhase));

        // İnce lazer kazımalı İsviçre laboratuvar ölçek çizgileri (y: 0.16..0.72)
        float ang = atan(vLocalPos.x, vLocalPos.z);
        float inScaleZone = smoothstep(0.15, 0.18, vLocalPos.y) * (1.0 - smoothstep(0.70, 0.74, vLocalPos.y));
        float majorY = abs(fract((vLocalPos.y - 0.16) * 5.0) - 0.5);
        float minorY = abs(fract((vLocalPos.y - 0.16) * 20.0) - 0.5);
        float tickMajor = smoothstep(0.05, 0.01, majorY) * smoothstep(0.22, 0.12, abs(ang));
        float tickMinor = smoothstep(0.09, 0.018, minorY) * smoothstep(0.10, 0.04, abs(ang));
        float laserScale = max(tickMajor, tickMinor * 0.6) * inScaleZone * smoothstep(0.22, 0.68, ndv);

        // Alt dudak sıcak cam kalınlaşma parıltısı
        float lipBounce = exp(-max(0.0, vLocalPos.y - 0.035) * 6.2) * (0.3 + rimOuter * 0.7);

        vec3 darkGlass = mix(vec3(0.82, 0.84, 0.82), thinFilm, rimOuter * 0.68 + lipBounce * 0.35);
        darkGlass = mix(darkGlass, uAccent, lipBounce * 0.28);
        darkGlass += vec3(0.98, 0.97, 0.94) * (spec + laserScale * 0.44 + rimRazor * 0.35);

        vec3 lightGlass = mix(vec3(0.14, 0.16, 0.15), uAccent * 0.48, lipBounce * 0.32);
        lightGlass = mix(lightGlass, vec3(0.20, 0.24, 0.22), laserScale * 0.62);
        vec3 col = mix(darkGlass, lightGlass, uLightBlend);

        float alpha = clamp(
          rimOuter * mix(0.50, 0.58, uLightBlend) +
          rimRazor * 0.36 +
          spec * mix(0.54, 0.20, uLightBlend) +
          lipBounce * 0.18 +
          laserScale * 0.26,
          0.0,
          0.88
        );

        // Oluşum: cam kubbe bel yakasından tepeye doğru ince buzlu-menisküs dalgasıyla kristalleşir
        float band = mix(-0.08, 1.44, uAssemble);
        float reveal = smoothstep(band + 0.04, band - 0.14, vLocalPos.y);
        float dBand = (vLocalPos.y - band) * 14.0;
        float condenseFrost = exp(-(dBand * dBand)) *
          (1.0 - smoothstep(0.82, 1.0, uAssemble)) * step(0.01, uAssemble);
        col = mix(col, vec3(0.94, 0.90, 0.82), condenseFrost * 0.72);
        alpha = max(alpha * reveal, condenseFrost * 0.38) * (1.0 - uExitFade);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
      }
    `,
  })
  const glassRimMesh = new THREE.Mesh(topGlassGeo, glassRimMat)
  glassRimMesh.scale.setScalar(0.986)
  glassRimMesh.renderOrder = 4
  glassRimMesh.matrixAutoUpdate = false
  glassRimMesh.updateMatrix()
  topAssembly.add(glassRimMesh)

  // Fırçalanmış antrasit hassas üst kilit yakası
  const collarProfile: THREE.Vector2[] = [
    new THREE.Vector2(R - 0.056, 0.0),
    new THREE.Vector2(R + 0.008, 0.0),
    new THREE.Vector2(R + 0.014, 0.016),
    new THREE.Vector2(R + 0.014, 0.062),
    new THREE.Vector2(R + 0.003, 0.084),
    new THREE.Vector2(R - 0.056, 0.084),
  ]
  const collarGeo = new THREE.LatheGeometry(collarProfile, 64)
  const collarMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#1B1E20'),
    metalness: 0.34,
    roughness: 0.34,
    clearcoat: 0.42,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.95,
    transparent: true,
    depthWrite: true,
  })
  const collarMesh = new THREE.Mesh(collarGeo, collarMat)
  collarMesh.renderOrder = 1
  collarMesh.matrixAutoUpdate = false
  collarMesh.updateMatrix()
  topAssembly.add(collarMesh)

  // =========================================================================
  // 2. ALT MAT MİNERAL SERAMİK GÖVDE + FIRÇALANMIŞ PLATİN-ŞAMPANYA KİLİT BİLEZİĞİ
  //    (Neon LED halka TAMAMEN KALDIRILDI — gerçek mekanik metal pah işçiliği!)
  // =========================================================================
  const bottomProfile: THREE.Vector2[] = []
  const botR = R + 0.018
  for (let i = 0; i <= domeSteps; i++) {
    const a = -Math.PI / 2 + (i / domeSteps) * (Math.PI / 2)
    bottomProfile.push(
      new THREE.Vector2(Math.max(0.002, Math.cos(a) * botR), -HALF_CYL + Math.sin(a) * botR),
    )
  }
  bottomProfile.push(new THREE.Vector2(botR, -0.072))
  bottomProfile.push(new THREE.Vector2(botR - 0.012, -0.044))
  bottomProfile.push(new THREE.Vector2(botR - 0.012, 0.006))
  bottomProfile.push(new THREE.Vector2(botR - 0.05, 0.022))
  bottomProfile.push(new THREE.Vector2(botR - 0.08, 0.022))
  bottomProfile.push(new THREE.Vector2(botR - 0.088, -0.22))
  bottomProfile.push(new THREE.Vector2(0.002, -0.22))

  const bottomGeo = new THREE.LatheGeometry(bottomProfile, 64)
  bottomGeo.computeVertexNormals()

  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#0F1112'),
    metalness: 0.08,
    roughness: 0.48,
    clearcoat: 0.36,
    clearcoatRoughness: 0.32,
    sheen: 0.38,
    sheenRoughness: 0.54,
    sheenColor: new THREE.Color('#2E3230'),
    envMapIntensity: 0.86,
    transparent: true,
    depthWrite: true,
  })
  const bottomMesh = new THREE.Mesh(bottomGeo, titaniumMat)
  bottomMesh.renderOrder = 1
  bottomMesh.matrixAutoUpdate = false
  bottomMesh.updateMatrix()
  bottomAssembly.add(bottomMesh)

  // Hassas tornalanmış şampanya-platin kilit bileziği (sıfır neon, doğal metalik speküler parıltı)
  const lockRingGeo = new THREE.TorusGeometry(botR - 0.004, 0.009, 16, 72)
  lockRingGeo.rotateX(Math.PI / 2)
  const lockRingMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#BFB29C'),
    metalness: 0.88,
    roughness: 0.22,
    clearcoat: 0.5,
    clearcoatRoughness: 0.16,
    emissive: new THREE.Color('#3A3326'),
    emissiveIntensity: 0.08,
    envMapIntensity: 1.45,
    transparent: true,
    depthWrite: true,
  })
  const lockRingMesh = new THREE.Mesh(lockRingGeo, lockRingMat)
  lockRingMesh.position.y = -0.026
  lockRingMesh.renderOrder = 1
  lockRingMesh.matrixAutoUpdate = false
  lockRingMesh.updateMatrix()
  bottomAssembly.add(lockRingMesh)

  // Alt hazne içi mat grafit oturma yatağı
  const septumGeo = new THREE.CylinderGeometry(R - 0.098, R - 0.084, 0.09, 48)
  const septumMesh = new THREE.Mesh(septumGeo, collarMat)
  septumMesh.position.y = -0.058
  septumMesh.renderOrder = 1
  septumMesh.matrixAutoUpdate = false
  septumMesh.updateMatrix()
  bottomAssembly.add(septumMesh)

  // İnce fırçalanmış şampanya-bronz mikro referans olukları
  const grooveGeo = new THREE.TorusGeometry(botR + 0.001, 0.0038, 10, 64)
  grooveGeo.rotateX(Math.PI / 2)
  const grooveMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#8A7B63'),
    metalness: 0.72,
    roughness: 0.3,
    envMapIntensity: 1.15,
    transparent: true,
    depthWrite: true,
  })
  const grooveA = new THREE.Mesh(grooveGeo, grooveMat)
  grooveA.position.y = -0.145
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
  // 3. DUOCAP® KAPSÜL-İÇİ-KAPSÜL: FİZİKSEL ÇALKALANAN KEHRİBAR LİPİT İÇ AMPULÜ
  //    (DNA klişesi yerine gerçek İsviçre çift fazlı sıvı-lipit çekirdek!)
  // =========================================================================
  const buildCapsuleLathe = (rad: number, halfCyl: number, segs = 20): THREE.LatheGeometry => {
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= segs; i++) {
      const a = -Math.PI / 2 + (i / segs) * (Math.PI / 2)
      pts.push(new THREE.Vector2(Math.max(0.002, Math.cos(a) * rad), -halfCyl + Math.sin(a) * rad))
    }
    for (let i = 1; i <= segs; i++) {
      const a = (i / segs) * (Math.PI / 2)
      pts.push(new THREE.Vector2(Math.max(0.002, Math.cos(a) * rad), halfCyl + Math.sin(a) * rad))
    }
    const g = new THREE.LatheGeometry(pts, 48)
    g.computeVertexNormals()
    return g
  }

  // 3A. İç Sıvı Lipit Çekirdeği (eğime ve dönüş ivmesine göre canlı çalkalanan bal-kehribar menisküs!)
  const liquidGeo = buildCapsuleLathe(0.208, 0.34, 18)
  const liquidMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uFillLevel: { value: 0.22 },
      uTilt: { value: new THREE.Vector2(0, 0) },
      uAccent: { value: new THREE.Color('#D4AE74') },
      uOpacity: { value: 1 },
      uLightBlend: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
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
      uniform float uFillLevel;
      uniform vec2 uTilt;
      uniform vec3 uAccent;
      uniform float uOpacity;
      uniform float uLightBlend;
      varying vec3 vLocalPos;
      varying vec3 vNormalW;
      varying vec3 vViewDir;

      void main() {
        if (uOpacity < 0.01) discard;

        // Kılcal yüzey gerilimi + yerçekimi eğimi + yumuşak sıvı dalgacığı
        float r2 = dot(vLocalPos.xz, vLocalPos.xz);
        float capillaryEdge = r2 * 0.42;
        float ripple = sin(vLocalPos.x * 14.0 + uTime * 2.1) * cos(vLocalPos.z * 14.0 - uTime * 1.7) * 0.008;
        float surfY = uFillLevel + vLocalPos.x * uTilt.x + vLocalPos.z * uTilt.y + capillaryEdge + ripple;

        if (vLocalPos.y > surfY) discard;

        vec3 N = normalize(gl_FrontFacing ? vNormalW : -vNormalW);
        vec3 V = normalize(vViewDir);
        float ndv = clamp(abs(dot(N, V)), 0.0001, 0.9999);

        float distToSurf = max(0.0, surfY - vLocalPos.y);
        float meniscusBand = exp(-distToSurf * 34.0);
        float depthGrad = smoothstep(-0.54, surfY, vLocalPos.y);

        // Beer-Lambert optik kalınlık soğurması: kenarlarda derin koyu konyak-kehribar, merkezde sıcak bal-altın ışık!
        float caustic = 0.5 + 0.5 * sin(vLocalPos.y * 13.0 - uTime * 0.9 + atan(vLocalPos.z, vLocalPos.x) * 3.0);
        float backlitCore = pow(ndv, 1.45);
        float edgeAbsorb = pow(1.0 - ndv, 2.1);
        float rimSpec = pow(1.0 - ndv, 5.2);

        vec3 deepCognac = vec3(0.11, 0.042, 0.006);
        vec3 honeyAmber = mix(vec3(0.58, 0.29, 0.055), uAccent * 0.58, 0.12);
        vec3 sunlitGold = vec3(0.96, 0.68, 0.22);

        vec3 bodyCol = mix(deepCognac, honeyAmber, clamp(0.28 + depthGrad * 0.42 + backlitCore * 0.48 - edgeAbsorb * 0.45, 0.0, 1.0));
        bodyCol += sunlitGold * (backlitCore * (0.28 + caustic * 0.24) + meniscusBand * 0.62);
        bodyCol += vec3(0.98, 0.86, 0.58) * rimSpec * 0.42;

        // Üstten menisküs yüzeyine bakıldığında parlayan altın-bal sıvı aynası
        if (!gl_FrontFacing) {
          bodyCol = mix(honeyAmber, sunlitGold, 0.48 + (1.0 - ndv) * 0.36);
        }

        bodyCol = mix(bodyCol, bodyCol * 0.88, uLightBlend);

        float alpha = clamp((0.80 + edgeAbsorb * 0.14 + meniscusBand * 0.16) * uOpacity, 0.0, 0.96);
        gl_FragColor = vec4(bodyCol, alpha);
      }
    `,
  })
  const liquidMesh = new THREE.Mesh(liquidGeo, liquidMat)
  liquidMesh.position.y = 0.05
  liquidMesh.renderOrder = 2
  coreAssembly.add(liquidMesh)

  // 3B. Buzlu Kuvars İç Ampul Cidarı (Duocap® iç kapsül duvarı)
  const innerAmpouleGeo = buildCapsuleLathe(AMPOULE_OUTER_R, 0.37, 20)
  const innerAmpouleMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uOpacity: { value: 1 },
      uLightBlend: { value: 0 },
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
      uniform float uOpacity;
      uniform float uLightBlend;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        if (uOpacity < 0.01) discard;
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDir);
        float ndv = clamp(abs(dot(N, V)), 0.0001, 0.9999);
        float fresnel = pow(1.0 - ndv, 2.8);
        float razor = pow(1.0 - ndv, 7.2);
        vec3 R = reflect(-V, N);
        float spec = smoothstep(0.88, 0.985, dot(R, normalize(vec3(-0.55, 0.42, 0.72)))) * 0.65;
        // İç ampul ortasında ince mat birleşim çizgisi
        float dSeam = (vLocalPos.y - 0.04) * 32.0;
        float seam = exp(-(dSeam * dSeam)) * 0.28;

        vec3 darkCol = mix(vec3(0.76, 0.78, 0.75), vec3(0.98, 0.95, 0.88), spec + razor * 0.6 + seam);
        vec3 lightCol = vec3(0.22, 0.25, 0.23);
        vec3 col = mix(darkCol, lightCol, uLightBlend);
        float alpha = clamp((fresnel * 0.42 + razor * 0.34 + spec * 0.48 + seam * 0.22) * uOpacity, 0.0, 0.84);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
  const innerAmpouleMesh = new THREE.Mesh(innerAmpouleGeo, innerAmpouleMat)
  innerAmpouleMesh.position.y = 0.05
  innerAmpouleMesh.renderOrder = 3
  coreAssembly.add(innerAmpouleMesh)

  // İç ampul alt/üst ince şampanya metal sıkma bilezikleri (2 küçük halka)
  const ampouleBandGeo = new THREE.TorusGeometry(AMPOULE_OUTER_R + 0.002, 0.0045, 10, 48)
  ampouleBandGeo.rotateX(Math.PI / 2)
  const ampouleBandTop = new THREE.Mesh(ampouleBandGeo, grooveMat)
  ampouleBandTop.position.y = 0.42
  ampouleBandTop.renderOrder = 3
  const ampouleBandBot = new THREE.Mesh(ampouleBandGeo, grooveMat)
  ampouleBandBot.position.y = -0.32
  ampouleBandBot.renderOrder = 3
  coreAssembly.add(ampouleBandTop, ampouleBandBot)

  // =========================================================================
  // 4. 360 ADET FARKLI BOYDA MAT-SATEN FARMASÖTİK MİKRO-KÜRE (1 InstancedMesh Draw Call)
  //    Parlayan beyaz kartopları YOK — porselen fildişi, füme kehribar ve derin adaçayı!
  // =========================================================================
  const BEAD_COUNT = 360
  const beadGeo = new THREE.SphereGeometry(PELLET_BASE_R, 14, 10)
  const beadMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    metalness: 0.04,
    roughness: 0.28,
    clearcoat: 0.68,
    clearcoatRoughness: 0.18,
    emissive: new THREE.Color('#141310'),
    emissiveIntensity: 0.04,
    envMapIntensity: 1.05,
    transparent: true,
    depthWrite: true,
  })
  const beadsMesh = new THREE.InstancedMesh(beadGeo, beadMat, BEAD_COUNT)
  beadsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  beadsMesh.renderOrder = 3
  coreAssembly.add(beadsMesh)

  const beads: MicroBeadSpec[] = []
  const tmpColor = new THREE.Color()
  const cIvoryPellet = new THREE.Color('#DCD6CA') // Sitikolin mat porselen fildişi
  const cAmberPellet = new THREE.Color('#C49652') // Hericium sıcak füme kehribar
  const cSagePellet = new THREE.Color('#5F8473') // L-Teanin derin botanik adaçayı

  for (let i = 0; i < BEAD_COUNT; i++) {
    const scale = 0.62 + Math.pow(rng(), 1.25) * 0.74
    const pelletR = PELLET_BASE_R * scale * 1.12

    // Kapalı halde: dış borosilikat cam (INNER_R) ile iç Duocap ampulü (AMPOULE_OUTER_R)
    // arasındaki konsantrik halka boşluğunda düzenli farmasötik dolum!
    const u = rng()
    const y = 0.15 + u * 0.96
    const maxRAtY =
      y > HALF_CYL
        ? Math.sqrt(Math.max(0.008, INNER_R * INNER_R - (y - HALF_CYL) ** 2)) - pelletR - 0.02
        : INNER_R - pelletR - 0.02
    // İç ampul yüksekliği (y: -0.56..+0.68) boyunca ampul cidarının dışında kal
    const inAmpouleSpan = y < 0.71
    const minRad = inAmpouleSpan ? AMPOULE_OUTER_R + pelletR + 0.024 : 0.04
    const safeMaxR = Math.max(minRad + 0.015, maxRAtY)
    const rad = minRad + Math.sqrt(rng()) * Math.max(0, safeMaxR - minRad)
    const ang = rng() * Math.PI * 2
    const restPos = new THREE.Vector3(Math.cos(ang) * rad, y, Math.sin(ang) * rad)

    // Beat 2 (Açık / Zero-G Mimari Şerit): iç kehribar ampulün çevresinde diyagonal
    // eğimli, sakin akan heykelsi saten şerit bulutu (kapaklara ASLA değmez!)
    const t = (i + 0.5) / BEAD_COUNT
    const strand = i % 2
    const ribbonAngle = t * Math.PI * 6.0 + strand * Math.PI + (rng() - 0.5) * 0.34
    const ribbonRadius = 0.36 + Math.sin(t * Math.PI) * 0.34 + (rng() - 0.5) * 0.08
    const ribbonY = (t - 0.5) * 0.86 + (rng() - 0.5) * 0.09
    const ribbonTilt = (strand === 0 ? 0.38 : -0.26)

    // Oluşum sarmalı: dış laminar akıştan içeri doğru zarifçe toplanır
    const spiralStartAngle = ang + (strand === 0 ? 1 : -1) * (1.8 + rng() * 1.4)
    const spiralStartR = 0.92 + rng() * 0.55
    const spiralStartY = (rng() - 0.5) * 0.95

    const tierRoll = rng()
    const tier: 0 | 1 | 2 = tierRoll < 0.42 ? 0 : tierRoll < 0.74 ? 1 : 2
    const phase = rng() * Math.PI * 2

    beads.push({
      restPos,
      ribbonAngle,
      ribbonRadius,
      ribbonY,
      ribbonTilt,
      spiralStartAngle,
      spiralStartR,
      spiralStartY,
      scale,
      phase,
      tier,
      dynOffset: new THREE.Vector3(),
      dynVel: new THREE.Vector3(),
    })

    if (tier === 0) tmpColor.copy(cIvoryPellet)
    else if (tier === 1) tmpColor.copy(cAmberPellet)
    else tmpColor.copy(cSagePellet)
    beadsMesh.setColorAt(i, tmpColor)
  }
  if (beadsMesh.instanceColor) beadsMesh.instanceColor.needsUpdate = true

  // Beyaz arşiv kağıdı üzerinde yumuşak temas gölgesi
  const shadowTex = createSoftShadowTexture()
  const shadowGeo = new THREE.PlaneGeometry(2.1, 2.1)
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  })
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat)
  shadowMesh.rotation.x = -Math.PI / 2
  shadowMesh.position.y = -1.68
  shadowMesh.renderOrder = 0
  root.add(shadowMesh)

  const dummy = new THREE.Object3D()
  const tmpBeadTarget = new THREE.Vector3()
  const tmpBeadPos = new THREE.Vector3()
  const tmpBeadDelta = new THREE.Vector3()
  const glassDarkTint = new THREE.Color('#eef0eb')
  const glassLightTint = new THREE.Color('#1d2421')
  const ceramicDarkTint = new THREE.Color('#0F1112')
  const ceramicLightTint = new THREE.Color('#1F2325')

  let beadPhase = 0
  let sloshX = 0
  let sloshZ = 0
  let sloshVelX = 0
  let sloshVelZ = 0

  const sstep = (a: number, b: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }

  /**
   * Katı 3D analitik kabuk + iç ampul çarpışma kilidi:
   * Mikro-küreler hem üst/alt kapak duvarlarından HEM de iç kuvars ampulden %0 oranında geçer.
   */
  const enforceShellContainment = (
    p: THREE.Vector3,
    pelletR: number,
    topY: number,
    botY: number,
    openFactor: number,
  ) => {
    // 1. İç Duocap® kuvars ampulünün dış duvarı (r = AMPOULE_OUTER_R, y ∈ [-0.56, +0.68])
    const ampMinR = AMPOULE_OUTER_R + pelletR + 0.018
    if (p.y > -0.58 && p.y < 0.7) {
      const rho = Math.hypot(p.x, p.z)
      if (rho < ampMinR) {
        if (rho > 0.0001) {
          const s = ampMinR / rho
          p.x *= s
          p.z *= s
        } else {
          p.x = ampMinR
        }
      }
    }

    // 2. Dış kapak ve alt gövde sınırı
    if (openFactor < 0.14) {
      const minY = Math.max(0.14, topY + 0.12)
      const maxY = topY + HALF_CYL + INNER_R - pelletR - 0.02
      if (p.y < minY) p.y = minY
      if (p.y > maxY) p.y = maxY

      if (p.y <= topY + HALF_CYL) {
        const maxCylR = INNER_R - pelletR - 0.018
        const rho = Math.hypot(p.x, p.z)
        if (rho > maxCylR && rho > 0.0001) {
          const s = maxCylR / rho
          p.x *= s
          p.z *= s
        }
      } else {
        const dy = p.y - (topY + HALF_CYL)
        const maxDomeR = INNER_R - pelletR - 0.018
        const d3 = Math.hypot(p.x, dy, p.z)
        if (d3 > maxDomeR && d3 > 0.0001) {
          const s = maxDomeR / d3
          p.x *= s
          p.z *= s
          p.y = topY + HALF_CYL + dy * s
        }
      }
    } else {
      // Açık halde: kapakların içinden geçmeyen serbest ara boşluk (y ∈ [botY + 0.16, topY - 0.08])
      const safeBot = botY + 0.16 + pelletR
      const safeTop = topY - 0.06 - pelletR
      if (safeTop > safeBot) {
        if (p.y < safeBot) p.y = safeBot
        if (p.y > safeTop) p.y = safeTop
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
    tiltX = 0,
    tiltZ = 0,
    assemble = 1,
    exitFade = 0,
  }) => {
    const e = Math.max(0, Math.min(1, explode))
    const smoothE = e * e * (3 - 2 * e)
    const stepDt = Math.min(0.033, Math.max(0.001, dt))
    const asm = Math.max(0, Math.min(1, assemble))
    const asmEase = sstep(0, 1, asm)
    const unAsm = 1 - asmEase
    const exitVis = 1 - sstep(0, 1, exitFade)

    // 3 Aşamalı Hassas Bayonet (Süngü) Kilit Koreografisi:
    // - Açıkta ve oluşumda üst cam kubbe & alt seramik gövde hidrolik ağırlıkla ayrılır/kenetlenir
    const topY = smoothE * 0.78 + unAsm * unAsm * 1.16
    const botY = -smoothE * 0.74 - unAsm * unAsm * 1.06
    topAssembly.position.y = topY
    bottomAssembly.position.y = botY
    // 60° hassas İsviçre süngü kilidi (bayonet twist lock)
    topAssembly.rotation.y = unAsm * 1.05
    bottomAssembly.rotation.y = -unAsm * 1.05

    const motionFactor = timeSec > 0 ? 1 : 0
    beadPhase += stepDt * 0.22 * releaseSpeed * motionFactor

    // Canlı yerçekimi & dönüş ivmesiyle iç kehribar lipit sıvısının fiziksel çalkalanması
    const targetSloshX =
      THREE.MathUtils.clamp(-tiltZ * 0.85 + Math.sin(timeSec * 0.75 * motionFactor) * 0.04, -0.42, 0.42)
    const targetSloshZ =
      THREE.MathUtils.clamp(tiltX * 0.72 + Math.cos(timeSec * 0.62 * motionFactor) * 0.04, -0.42, 0.42)
    const springK = 22.0
    const dampK = 5.2
    sloshVelX += ((targetSloshX - sloshX) * springK - sloshVelX * dampK + spinKick * 0.28) * stepDt
    sloshVelZ += ((targetSloshZ - sloshZ) * springK - sloshVelZ * dampK) * stepDt
    sloshX = THREE.MathUtils.clamp(sloshX + sloshVelX * stepDt, -0.48, 0.48)
    sloshZ = THREE.MathUtils.clamp(sloshZ + sloshVelZ * stepDt, -0.48, 0.48)

    // Oluşum aşamaları:
    // 1) İç ampul ve kehribar lipit dolumu (0.04 -> 0.52)
    // 2) Mikro-kürelerin laminar akışla halka boşluğuna yerleşmesi (0.14 -> 0.76)
    // 3) Dış borosilikat cam & mat seramik kabuğun yoğunlaşıp kilitlenmesi (0.34 -> 1.00)
    const ampouleFade = sstep(0.02, 0.36, asm)
    const liquidFillT = sstep(0.06, 0.56, asm)
    const beadFade = sstep(0.10, 0.42, asm)
    const shellFade = sstep(0.30, 0.80, asm)
    const glassCondense = sstep(0.28, 0.96, asm)
    const lockGlint = Math.exp(-Math.pow((asm - 0.92) * 12, 2))

    // İç ampul materyal güncellemesi
    liquidMat.uniforms.uTime.value = timeSec
    liquidMat.uniforms.uFillLevel.value = THREE.MathUtils.lerp(-0.52, 0.22 + (dosageDensity - 1.0) * 0.08, liquidFillT)
    liquidMat.uniforms.uTilt.value.set(sloshX, sloshZ)
    liquidMat.uniforms.uAccent.value.copy(accentColor)
    liquidMat.uniforms.uOpacity.value = ampouleFade * exitVis
    liquidMat.uniforms.uLightBlend.value = lightBlend

    innerAmpouleMat.uniforms.uOpacity.value = ampouleFade * exitVis
    innerAmpouleMat.uniforms.uLightBlend.value = lightBlend

    // Dış cam & seramik kabuk güncellemesi
    glassRimMat.uniforms.uAccent.value.copy(accentColor)
    glassRimMat.uniforms.uLightBlend.value = lightBlend
    glassRimMat.uniforms.uTime.value = timeSec
    glassRimMat.uniforms.uAssemble.value = glassCondense
    glassRimMat.uniforms.uExitFade.value = 1 - exitVis
    glassOuterMat.color.copy(glassDarkTint).lerp(glassLightTint, lightBlend)
    glassOuterMat.opacity = THREE.MathUtils.lerp(0.085, 0.15, lightBlend) * glassCondense * exitVis

    titaniumMat.color.copy(ceramicDarkTint).lerp(ceramicLightTint, lightBlend * 0.45)
    titaniumMat.opacity = shellFade * exitVis
    collarMat.opacity = shellFade * exitVis
    grooveMat.opacity = Math.max(shellFade, ampouleFade * 0.85) * exitVis
    lockRingMat.opacity = shellFade * exitVis
    // Neon parlaması yerine kilitlenme anında fırçalanmış metalde hafif doğal ışık yansıması
    lockRingMat.emissiveIntensity = (0.06 + lockGlint * 0.42) * exitVis

    beadMat.opacity = beadFade * exitVis
    shadowMat.opacity = lightBlend * 0.26 * shellFade * exitVis

    const openFactor = smoothE
    const activeScaleBoost = 0.88 + dosageDensity * 0.14

    for (let i = 0; i < BEAD_COUNT; i++) {
      const b = beads[i]
      // Kapalı halde: sıvı içi mikro süspansiyon süzülüşü
      const bobX = Math.sin(beadPhase * 1.1 + b.phase) * 0.006
      const bobY = Math.cos(beadPhase * 0.95 + b.phase * 1.3) * 0.008
      const bobZ = Math.sin(beadPhase * 1.05 + b.phase * 0.7) * 0.006

      const rx = b.restPos.x + bobX
      const ry = b.restPos.y + topY * (1 - smoothE) + bobY
      const rz = b.restPos.z + bobZ

      // Açık halde (Beat 2): iç kehribar ampul etrafında diyagonal eğimli, heykelsi laminar saten şerit
      const spinAng = b.ribbonAngle + beadPhase * 0.62
      const cosA = Math.cos(spinAng)
      const sinA = Math.sin(spinAng)
      const flatX = cosA * b.ribbonRadius
      const flatZ = sinA * b.ribbonRadius
      const waveY = b.ribbonY + Math.sin(spinAng * 2.0 + b.phase) * 0.06
      // Diyagonal mimari eğim uygula
      const ct = Math.cos(b.ribbonTilt)
      const st = Math.sin(b.ribbonTilt)
      const ox = flatX
      const oy = waveY * ct - flatZ * st
      const oz = waveY * st + flatZ * ct

      tmpBeadTarget.set(
        THREE.MathUtils.lerp(rx, ox, smoothE),
        THREE.MathUtils.lerp(ry, oy, smoothE),
        THREE.MathUtils.lerp(rz, oz, smoothE),
      )

      // Oluşum anında dış laminar akıştan içeri doğru zarif logaritmik sarmal toplanma!
      const delay = (i / BEAD_COUNT) * 0.34
      const ti = Math.max(0, Math.min(1, (asm - 0.12 - delay) / 0.56))
      const te = ti * ti * (3 - 2 * ti)
      if (te < 0.999) {
        const curSpiralA = b.spiralStartAngle - te * 1.6 + beadPhase * 0.35
        const curSpiralR = THREE.MathUtils.lerp(b.spiralStartR, AMPOULE_OUTER_R + 0.14, te)
        const sx = Math.cos(curSpiralA) * curSpiralR
        const sy = THREE.MathUtils.lerp(b.spiralStartY, tmpBeadTarget.y, te)
        const sz = Math.sin(curSpiralA) * curSpiralR
        tmpBeadTarget.set(
          THREE.MathUtils.lerp(sx, tmpBeadTarget.x, te),
          sy,
          THREE.MathUtils.lerp(sz, tmpBeadTarget.z, te),
        )
      }

      // Yüksek viskoziteli zarif akışkan tepkisi (etkileşimde yumuşak dalgalanma)
      const freedom = smoothE * 0.65
      if (pointerLocal && smoothE > 0.15) {
        tmpBeadDelta.copy(tmpBeadTarget).add(b.dynOffset).sub(pointerLocal)
        const d = tmpBeadDelta.length()
        if (d < 0.65 && d > 0.001) {
          const push = ((0.65 - d) / 0.65) * 2.6 * smoothE
          tmpBeadDelta.divideScalar(d)
          b.dynVel.addScaledVector(tmpBeadDelta, push * stepDt)
        }
      }
      if (Math.abs(spinKick) > 0.05) {
        const swirl = spinKick * 0.085 * (0.3 + freedom) * stepDt
        b.dynVel.x += -tmpBeadTarget.z * swirl
        b.dynVel.z += tmpBeadTarget.x * swirl
      }
      b.dynVel.addScaledVector(b.dynOffset, -22.0 * stepDt)
      b.dynVel.multiplyScalar(Math.exp(-7.2 * stepDt))
      b.dynOffset.addScaledVector(b.dynVel, stepDt)
      if (b.dynOffset.lengthSq() > 0.15 * 0.15) b.dynOffset.setLength(0.15)

      const finalScale = b.scale * activeScaleBoost * (0.2 + 0.8 * te)
      const pelletR = PELLET_BASE_R * finalScale

      tmpBeadPos.copy(tmpBeadTarget).addScaledVector(b.dynOffset, 0.25 + freedom)
      // Oluşum tamamlandıkça hem dış kabuğa hem iç ampule katı sınır kilidi uygula
      if (te > 0.82) {
        enforceShellContainment(tmpBeadPos, pelletR, topY, botY, openFactor)
      }

      dummy.position.copy(tmpBeadPos)
      dummy.scale.setScalar(finalScale)
      dummy.updateMatrix()
      beadsMesh.setMatrixAt(i, dummy.matrix)
    }
    beadsMesh.instanceMatrix.needsUpdate = true
  }

  const dispose = () => {
    topGlassGeo.dispose()
    glassOuterMat.dispose()
    glassRimMat.dispose()
    collarGeo.dispose()
    collarMat.dispose()
    bottomGeo.dispose()
    titaniumMat.dispose()
    lockRingGeo.dispose()
    lockRingMat.dispose()
    septumGeo.dispose()
    grooveGeo.dispose()
    grooveMat.dispose()
    liquidGeo.dispose()
    liquidMat.dispose()
    innerAmpouleGeo.dispose()
    innerAmpouleMat.dispose()
    ampouleBandGeo.dispose()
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
    glassRimMat,
    glassOuterMat,
    titaniumMat,
    shadowMesh,
    shadowMat,
    update,
    dispose,
  }
}
