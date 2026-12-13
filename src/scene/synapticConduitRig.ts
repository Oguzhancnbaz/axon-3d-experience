import * as THREE from 'three'

export interface SynapticConduitUpdateParams {
  timeSec: number
  dt: number
  /** 0..1 Şerit görünürlüğü (Manifesto + Finale beyin birleşmesi boyunca) */
  visibility: number
  /** 0..1 Manifesto'dan Finale'ye kaydırma çizim ilerlemesi (baş uç) */
  drawHead: number
  /** 0..1 Finale'de beynin içine emilen kuyruk ilerlemesi */
  drawTail: number
  /** 0: sıcak galeri kağıdı (#F2F1EC), 1: mat karbon Finale (#0E1012) */
  darkBlend: number
  /** 0..1 Finale ağırlığı (mobilde beyin merkezine hizalama için) */
  finaleMix: number
  /** Aktif ilke / sinaptik vurgu rengi */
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
 * Lusion tarzı kaydırmayla çizilen 3D uzamsal sinaptik akson şeridi (AXON-01):
 * - Beyaz galeri kağıdı (#F2F1EC) bölümünde sol marjdan yuvarlak uçla girer, sağ açık galeride
 *   akıcı bir 3D S-eğrisi çizer ve alt ucunda keskin bükülme yapmadan zarifçe incelerek
 *   Finale'deki 20.000 nöronlu 3D beynin tam beyin sapı & korteks merkezine (1.05, 0.04, 0) bağlanır.
 * - Beyazdan koyu karbon Finale'ye geçerken zeytin-volt optik camdan platin+#D2FF00 Volt
 *   sinaptik akson fiberine dönüşerek 3D beyinle birebir bütünleşir (yalnızca 2 draw call!).
 */
export function createSynapticConduitRig(): SynapticConduitRig {
  const root = new THREE.Group()

  // Sol üst marj -> sağ atriyum S-eğrisi -> keskin kıvrım olmadan yumuşakça beyin sapına (1.05, -0.38) bağlanan akson yolu
  const controlPoints = [
    new THREE.Vector3(-3.65, 1.08, 0.16),
    new THREE.Vector3(-2.52, 0.62, 0.3),
    new THREE.Vector3(-1.25, 1.22, -0.14),
    new THREE.Vector3(0.55, 1.36, 0.16),
    new THREE.Vector3(1.94, 0.94, 0.3),
    new THREE.Vector3(2.14, 0.24, 0.1),
    new THREE.Vector3(1.26, -0.38, -0.12),
    new THREE.Vector3(1.48, -0.78, 0.08),
    new THREE.Vector3(1.12, -0.68, 0.02),
    new THREE.Vector3(1.05, -0.36, 0.0),
  ]

  const curve = new THREE.CatmullRomCurve3(controlPoints, false, 'catmullrom', 0.5)

  const TUBULAR_SEGS = 360
  const RADIAL_SEGS = 22
  const RADIUS = 0.054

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

  // Dinamik [uTail..uHead] yarım-küre yuvarlak uçlu + beyne yaklaşırken zarif incelen akson vertex shader
  const sharedCapVertexGlsl = /* glsl */ `
    attribute vec3 aCenter;
    attribute float aProgress;

    uniform float uHead;
    uniform float uTail;
    uniform float uDarkBlend;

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
      // Kuyruk beyin sapına ulaştıkça ve Finale'ye geçtikçe incecik bir sinaptik fiber gibi incelip beyne karışır
      float axonTaper = mix(1.0, 0.22, smoothstep(0.68, 1.0, aProgress)) * mix(1.0, 0.36, uDarkBlend);
      float radScale = headCap * tailCap * inRange * axonTaper;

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

  // 1. Kağıt üzerine düşen yumuşak yüzen 3D kontak gölgesi (koyu Finale'de sıfırlanır)
  const shadowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uHead: { value: 0 },
      uTail: { value: 0 },
      uVisibility: { value: 0 },
      uDarkBlend: { value: 0 },
    },
    vertexShader: sharedCapVertexGlsl,
    fragmentShader: /* glsl */ `
      uniform float uVisibility;
      uniform float uDarkBlend;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      varying float vClipMask;

      void main() {
        if (vClipMask < 0.5 || uVisibility < 0.01 || uDarkBlend > 0.96) discard;
        float ndv = clamp(abs(dot(vNormalW, vViewDir)), 0.0, 1.0);
        float softCore = pow(ndv, 2.2);
        float textVeil = mix(0.35, 1.0, smoothstep(-2.05, -2.55, vWorldPos.x) + smoothstep(-0.15, 0.55, vWorldPos.x));
        textVeil = clamp(textVeil, 0.35, 1.0);
        float alpha = softCore * 0.09 * uVisibility * textVeil * (1.0 - uDarkBlend);
        gl_FragColor = vec4(vec3(0.06, 0.09, 0.05), alpha);
      }
    `,
  })

  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat)
  shadowMesh.position.set(0.08, -0.11, -0.14)
  shadowMesh.renderOrder = 6
  root.add(shadowMesh)

  // 2. Ana 3D Sinaptik Akson Şeridi (Beyazda Zeytin-Volt Cam <-> Finale'de Platin+#D2FF00 Beyin Aksonu!)
  const tubeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uHead: { value: 0 },
      uTail: { value: 0 },
      uVisibility: { value: 0 },
      uDarkBlend: { value: 0 },
      uAccent: { value: new THREE.Color('#D2FF00') },
      uMotion: { value: 1 },
    },
    vertexShader: sharedCapVertexGlsl,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHead;
      uniform float uVisibility;
      uniform float uDarkBlend;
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
        float along = clamp(vProgress, 0.0, 1.0);

        // 1) Galeri kağıdı (#F2F1EC) görünümü: zeytin-volt & botanik zümrüt, kuyrukta beynin #D2FF00 voltuna ısınır!
        vec3 bioDeep = vec3(0.09, 0.22, 0.09);
        vec3 bioOliveVolt = vec3(0.32, 0.54, 0.06);
        vec3 bioSage = vec3(0.16, 0.42, 0.18);
        vec3 brainVoltWarm = vec3(0.46, 0.72, 0.06);

        vec3 lightBody = mix(bioOliveVolt, mix(bioSage, bioDeep, 0.35), smoothstep(0.15, 0.72, along));
        lightBody = mix(lightBody, brainVoltWarm, smoothstep(0.68, 0.98, along));

        // 2) Finale koyu karbon (#0E1012) görünümü: 20.000 nöronlu 3D beyinle BİREBİR aynı platin + #D2FF00 Volt akson!
        vec3 platinumAxon = vec3(0.74, 0.78, 0.76);
        vec3 voltPure = vec3(0.82, 1.0, 0.0);
        vec3 darkBody = mix(platinumAxon * 0.42, voltPure, clamp(fresnel * 0.68 + smoothstep(0.62, 1.0, along) * 0.45, 0.0, 1.0));

        vec3 bodyBase = mix(lightBody, darkBody, uDarkBlend);

        // Merkez eksende beyne doğru akan aksiyon potansiyeli darbesi + uç sinaps parıltısı
        float coreAxis = pow(ndv, 3.0);
        float pulsePos = fract(uTime * 0.24 * uMotion);
        float dPulse = abs(along - pulsePos);
        float travelPulse = exp(-dPulse * dPulse * 85.0);
        float tipGlow = exp(-max(0.0, uHead - along) * 24.0);

        vec3 filamentCol = mix(uAccent, voltPure, clamp(uDarkBlend + smoothstep(0.72, 1.0, along) * 0.65, 0.0, 1.0));
        vec3 col = mix(bodyBase, filamentCol * (0.96 + uDarkBlend * 0.45), coreAxis * (0.34 + travelPulse * 0.55) + tipGlow * 0.52);

        // Stüdyo softbox yansıma şeridi + ince-film volt kenar
        vec3 L1 = normalize(vec3(-0.45, 0.78, 0.44));
        vec3 H1 = normalize(L1 + V);
        float specMain = pow(max(0.0, dot(N, H1)), 36.0);
        float specRibbon = smoothstep(0.86, 0.97, dot(reflect(-V, N), normalize(vec3(-0.3, 0.82, 0.48))));

        vec3 thinFilm = mix(vec3(0.58, 0.86, 0.16), voltPure, 0.55);
        col = mix(col, thinFilm, fresnel * (0.38 + uDarkBlend * 0.25));
        col += vec3(0.98, 1.0, 0.96) * (specMain * 0.48 + specRibbon * 0.38 + travelPulse * uDarkBlend * 0.35);

        // Sol metin sütununun arkasında buzlu cam şeffaflığı (Finale'de tamamen beynin sağ kanadında netleşir)
        float leftMarginClear = smoothstep(-2.05, -2.48, vWorldPos.x);
        float rightAtriumClear = smoothstep(-0.08, 0.52, vWorldPos.x);
        float readabilityVeil = clamp(0.28 + max(leftMarginClear, rightAtriumClear) * 0.72, 0.28, 1.0);
        readabilityVeil = mix(readabilityVeil, 1.0, uDarkBlend);

        // Kuyruk beynin içine emilirken baş uç yumuşakça nöron bulutuna erir
        float brainMergeFade = 1.0 - smoothstep(0.88, 1.0, along) * uDarkBlend * 0.65;
        float alpha = clamp((0.9 + fresnel * 0.08) * uVisibility * readabilityVeil * brainMergeFade, 0.0, 0.96);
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
  let smoothDark = 0
  const tmpLocalTip = new THREE.Vector3()

  const update = (p: SynapticConduitUpdateParams) => {
    const dt = Math.min(0.05, Math.max(0.001, p.dt))
    smoothVis = THREE.MathUtils.damp(smoothVis, p.visibility, 5.5, dt)
    smoothHead = THREE.MathUtils.damp(smoothHead, p.drawHead, 4.2, dt)
    smoothTail = THREE.MathUtils.damp(smoothTail, Math.min(smoothHead, p.drawTail), 4.8, dt)
    smoothDark = THREE.MathUtils.damp(smoothDark, p.darkBlend, 5.5, dt)

    root.visible = smoothVis > 0.01 && smoothHead - smoothTail > 0.004
    if (!root.visible) return

    // Kaydırma paralaksı + mobilde Finale'de 3D beynin merkezine (x=0, y=0.92) zarif hizalama
    const scrollLift = (smoothHead - 0.42) * 0.68
    const posX = p.isNarrow ? THREE.MathUtils.lerp(0.18, -0.5, p.finaleMix) : 0
    const posY = p.isNarrow ? scrollLift + p.finaleMix * 0.75 : scrollLift
    root.position.set(posX, posY, 0)
    root.rotation.set(-p.pointerY * 0.045, p.pointerX * 0.065, 0)
    root.scale.set(p.isNarrow ? 0.48 : 1.0, p.isNarrow ? 0.88 : 1.0, 1.0)
    root.updateMatrixWorld()

    tubeMat.uniforms.uTime.value = p.timeSec
    tubeMat.uniforms.uHead.value = smoothHead
    tubeMat.uniforms.uTail.value = smoothTail
    tubeMat.uniforms.uVisibility.value = smoothVis
    tubeMat.uniforms.uDarkBlend.value = smoothDark
    tubeMat.uniforms.uAccent.value.copy(p.accentColor)
    tubeMat.uniforms.uMotion.value = p.motionScale

    shadowMat.uniforms.uHead.value = smoothHead
    shadowMat.uniforms.uTail.value = smoothTail
    shadowMat.uniforms.uVisibility.value = smoothVis
    shadowMat.uniforms.uDarkBlend.value = smoothDark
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
