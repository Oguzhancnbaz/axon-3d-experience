import * as THREE from 'three'

export interface SynapticConduitUpdateParams {
  timeSec: number
  dt: number
  /** 0..1 Beyaz yüzey görünürlüğü (lightSurface) */
  visibility: number
  /** 0..1 Manifesto boyunca kaydırma çizim ilerlemesi (baş uç) */
  drawHead: number
  /** 0..1 Finale'ye girerken kuyruktan ileri doğru akıp beyne katılma */
  drawTail: number
  /** Aktif ilke / kapsül profilinin vurgu rengi */
  accentColor: THREE.Color
  pointerX: number
  pointerY: number
  isNarrow: boolean
  motionScale: number
}

export interface SynapticConduitRig {
  root: THREE.Group
  update: (params: SynapticConduitUpdateParams) => void
  /** Büyüyen yuvarlak ucun dünya koordinatını sıfır-tahsisle hedef vektöre yazar */
  getTipWorldPosition: (out: THREE.Vector3) => boolean
  dispose: () => void
}

/**
 * Lusion tarzı kaydırmayla çizilen 3D uzamsal sinaptik şerit / optik tüp (AXON-01):
 * - Beyaz galeri kağıdı (#F2F1EC) bölümünde kaydırdıkça sol üstten yuvarlak kapsül uçla girer,
 *   başlık ve sağ atriyum boşluğunda kaligrafik bir 3D S-eğrisi çizer ve Finale'de 3D beyne akar.
 * - GPU vertex shader'da dinamik [uTail..uHead] aralığı ve matematiksel yarım-küre yuvarlak uç
 *   (sıfır geometri yeniden üretimi, sıfır GC tahsisi, gölge dahil yalnızca 2 draw call!).
 */
export function createSynapticConduitRig(): SynapticConduitRig {
  const root = new THREE.Group()

  // Sol marjdan başlığın yanına giren (Lusion imzası), sağ açık galeri boşluğunda 3D S-eğrisi çizip
  // Finale'deki 3D beyin koordinatına (x ~ 1.05) bağlanan uzamsal kontrol noktaları
  const controlPoints = [
    new THREE.Vector3(-3.65, 1.08, 0.16),
    new THREE.Vector3(-2.52, 0.62, 0.32),
    new THREE.Vector3(-1.35, 1.24, -0.14),
    new THREE.Vector3(0.45, 1.44, 0.18),
    new THREE.Vector3(1.88, 1.06, 0.34),
    new THREE.Vector3(2.32, 0.42, 0.12),
    new THREE.Vector3(0.86, -0.06, -0.22),
    new THREE.Vector3(2.04, -0.62, 0.28),
    new THREE.Vector3(0.78, -1.16, -0.08),
    new THREE.Vector3(1.48, -1.62, 0.22),
    new THREE.Vector3(1.06, -2.04, 0.08),
  ]

  const curve = new THREE.CatmullRomCurve3(controlPoints, false, 'catmullrom', 0.5)

  const TUBULAR_SEGS = 360
  const RADIAL_SEGS = 22
  const RADIUS = 0.064

  const buildAttributedTube = (radius: number) => {
    const geo = new THREE.TubeGeometry(curve, TUBULAR_SEGS, radius, RADIAL_SEGS, false)
    const posAttr = geo.getAttribute('position')
    const count = posAttr.count
    const centers = new Float32Array(count * 3)
    const progress = new Float32Array(count)
    const ringStride = RADIAL_SEGS + 1
    const pt = new THREE.Vector3()

    for (let i = 0; i <= TUBULAR_SEGS; i++) {
      const u = i / TUBULAR_SEGS
      curve.getPointAt(u, pt)
      for (let j = 0; j < ringStride; j++) {
        const idx = i * ringStride + j
        if (idx < count) {
          centers[idx * 3] = pt.x
          centers[idx * 3 + 1] = pt.y
          centers[idx * 3 + 2] = pt.z
          progress[idx] = u
        }
      }
    }

    geo.setAttribute('aCenter', new THREE.BufferAttribute(centers, 3))
    geo.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1))
    return geo
  }

  const tubeGeo = buildAttributedTube(RADIUS)
  const shadowGeo = buildAttributedTube(RADIUS * 1.45)

  // Shared dynamic capsule-capped spline vertex shader
  const sharedCapVertexGlsl = /* glsl */ `
    attribute vec3 aCenter;
    attribute float aProgress;

    uniform float uHead;
    uniform float uTail;

    varying float vProgress;
    varying vec3 vNormalW;
    varying vec3 vViewDir;
    varying vec3 vWorldPos;
    varying float vClipMask;

    void main() {
      vProgress = aProgress;
      float span = max(0.0001, uHead - uTail);
      float capWindow = min(0.0072, span * 0.45);

      float headT = clamp((uHead - aProgress) / max(capWindow, 0.0008), 0.0, 1.0);
      float tailT = clamp((aProgress - uTail) / max(capWindow, 0.0008), 0.0, 1.0);

      // Matematiksel yarım-küre yuvarlak uç: sqrt(t * (2 - t))
      float headCap = sqrt(max(0.0, headT * (2.0 - headT)));
      float tailCap = sqrt(max(0.0, tailT * (2.0 - tailT)));
      float inRange = step(uTail, aProgress) * step(aProgress, uHead);
      float radScale = headCap * tailCap * inRange;

      vec3 radialOffset = position - aCenter;
      vec3 shapedPos = aCenter + radialOffset * radScale;

      vec4 wp = modelMatrix * vec4(shapedPos, 1.0);
      vWorldPos = wp.xyz;
      vec3 rawN = mat3(modelMatrix) * normal;
      vNormalW = rawN / max(length(rawN), 0.0001);
      vec3 toCam = cameraPosition - wp.xyz;
      vViewDir = toCam / max(length(toCam), 0.0001);
      vClipMask = inRange * step(0.002, span);

      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `

  // 1. Kağıt üzerine düşen yumuşak yüzen 3D kontak gölgesi (derinlik hissi!)
  const shadowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uHead: { value: 0 },
      uTail: { value: 0 },
      uVisibility: { value: 0 },
    },
    vertexShader: sharedCapVertexGlsl,
    fragmentShader: /* glsl */ `
      uniform float uVisibility;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      varying float vClipMask;

      void main() {
        if (vClipMask < 0.5 || uVisibility < 0.01) discard;
        float ndv = clamp(abs(dot(vNormalW, vViewDir)), 0.0, 1.0);
        float softCore = pow(ndv, 2.2);
        // Sol metin sütununun arkasından geçerken gölgeyi hafiflet
        float textVeil = mix(0.35, 1.0, smoothstep(-2.05, -2.55, vWorldPos.x) + smoothstep(-0.15, 0.55, vWorldPos.x));
        textVeil = clamp(textVeil, 0.35, 1.0);
        float alpha = softCore * 0.095 * uVisibility * textVeil;
        gl_FragColor = vec4(vec3(0.06, 0.09, 0.05), alpha);
      }
    `,
  })

  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat)
  shadowMesh.position.set(0.08, -0.11, -0.14)
  shadowMesh.renderOrder = 6
  root.add(shadowMesh)

  // 2. Ana 3D Sinaptik Optik Şerit (Lusion Elektrik-Kobalt Cam Kılıf + AXON-01 Aktif Filament Çekirdeği)
  const tubeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uHead: { value: 0 },
      uTail: { value: 0 },
      uVisibility: { value: 0 },
      uAccent: { value: new THREE.Color('#D2FF00') },
      uMotion: { value: 1 },
    },
    vertexShader: sharedCapVertexGlsl,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHead;
      uniform float uVisibility;
      uniform vec3 uAccent;
      uniform float uMotion;

      varying float vProgress;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      varying float vClipMask;

      void main() {
        if (vClipMask < 0.5 || uVisibility < 0.01) discard;

        vec3 N = vNormalW / max(length(vNormalW), 0.0001);
        vec3 V = vViewDir / max(length(vViewDir), 0.0001);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.4);

        // AXON-01 uyumlu botanik zeytin-zümrüt & volt yeşil 3D optik gövde (mavi ton YOK!)
        vec3 bioDeep = vec3(0.08, 0.21, 0.09);
        vec3 bioOliveVolt = vec3(0.31, 0.52, 0.06);
        vec3 bioEmerald = vec3(0.13, 0.39, 0.20);

        float along = clamp(vProgress, 0.0, 1.0);
        vec3 bodyBase = mix(bioOliveVolt, mix(bioEmerald, bioDeep, 0.45), smoothstep(0.12, 0.88, along));

        // Merkez eksende akan aktif AXON-01 nöro-filament çekirdeği + büyüyen uç parıltısı
        float coreAxis = pow(ndv, 3.2);
        float pulsePos = fract(uTime * 0.22 * uMotion);
        float dPulse = abs(along - pulsePos);
        float travelPulse = exp(-dPulse * dPulse * 95.0);
        float tipGlow = exp(-max(0.0, uHead - along) * 26.0);

        vec3 col = mix(bodyBase, uAccent * 0.94, coreAxis * (0.34 + travelPulse * 0.5) + tipGlow * 0.45);

        // Stüdyo softbox yansıma şeridi + ince-film yeşil-volt prizmatik kenar
        vec3 L1 = normalize(vec3(-0.45, 0.78, 0.44));
        vec3 H1 = normalize(L1 + V);
        float specMain = pow(max(0.0, dot(N, H1)), 36.0);
        float specRibbon = smoothstep(0.86, 0.97, dot(reflect(-V, N), normalize(vec3(-0.3, 0.82, 0.48))));

        vec3 thinFilm = mix(vec3(0.54, 0.82, 0.18), uAccent, 0.55);
        col = mix(col, thinFilm, fresnel * 0.4);
        col += vec3(0.98, 1.0, 0.96) * (specMain * 0.5 + specRibbon * 0.42);

        // Sol metin sütununun arkasından geçtiği dar bölgede buzlu optik cam gibi zarifçe şeffaflaşır -> #0E1012 siyah tipografi %100 net okunur!
        float leftMarginClear = smoothstep(-2.05, -2.48, vWorldPos.x);
        float rightAtriumClear = smoothstep(-0.08, 0.52, vWorldPos.x);
        float readabilityVeil = clamp(0.28 + max(leftMarginClear, rightAtriumClear) * 0.72, 0.28, 1.0);

        float alpha = clamp((0.91 + fresnel * 0.08) * uVisibility * readabilityVeil, 0.0, 0.98);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })

  const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat)
  tubeMesh.renderOrder = 7
  root.add(tubeMesh)
  root.visible = false

  let smoothHead = 0
  let smoothTail = 0
  let smoothVis = 0
  const tmpLocalTip = new THREE.Vector3()

  const update = (p: SynapticConduitUpdateParams) => {
    const dt = Math.min(0.05, Math.max(0.001, p.dt))
    smoothVis = THREE.MathUtils.damp(smoothVis, p.visibility, 6.0, dt)
    smoothHead = THREE.MathUtils.damp(smoothHead, p.drawHead, 4.4, dt)
    smoothTail = THREE.MathUtils.damp(smoothTail, Math.min(smoothHead, p.drawTail), 5.0, dt)

    root.visible = smoothVis > 0.01 && smoothHead - smoothTail > 0.003
    if (!root.visible) return

    // Kaydırma paralaksı ve hafif 3D imleç perspektifi
    const scrollLift = (smoothHead - 0.42) * 0.68
    root.position.set(p.isNarrow ? 0.18 : 0, scrollLift, 0)
    root.rotation.set(-p.pointerY * 0.045, p.pointerX * 0.065, 0)
    root.scale.set(p.isNarrow ? 0.48 : 1.0, p.isNarrow ? 0.88 : 1.0, 1.0)
    root.updateMatrixWorld()

    tubeMat.uniforms.uTime.value = p.timeSec
    tubeMat.uniforms.uHead.value = smoothHead
    tubeMat.uniforms.uTail.value = smoothTail
    tubeMat.uniforms.uVisibility.value = smoothVis
    tubeMat.uniforms.uAccent.value.copy(p.accentColor)
    tubeMat.uniforms.uMotion.value = p.motionScale

    shadowMat.uniforms.uHead.value = smoothHead
    shadowMat.uniforms.uTail.value = smoothTail
    shadowMat.uniforms.uVisibility.value = smoothVis
  }

  const getTipWorldPosition = (out: THREE.Vector3): boolean => {
    if (!root.visible || smoothHead <= 0.005) return false
    const clampedU = Math.max(0, Math.min(1, smoothHead))
    curve.getPointAt(clampedU, tmpLocalTip)
    out.copy(tmpLocalTip).applyMatrix4(root.matrixWorld)
    return true
  }

  const dispose = () => {
    tubeGeo.dispose()
    tubeMat.dispose()
    shadowGeo.dispose()
    shadowMat.dispose()
  }

  return { root, update, getTipWorldPosition, dispose }
}
