import * as THREE from 'three'

export interface TopographicFieldRig {
  fieldMesh: THREE.Mesh
  dustPoints: THREE.Points
  update: (params: {
    timeSec: number
    dt: number
    aspect: number
    /** 0: mat karbon (#0E1012), 1: sıcak galeri kağıdı (#F2F1EC) */
    lightSurface: number
    /** 3D odak nesnesinin canlı ekran UV konumu (0..1) */
    focalUvX: number
    focalUvY: number
    pointerNdcX: number
    pointerNdcY: number
    /** Kaydırmayla çizilen 3D şerit ucunun ekran UV konumu (otomatik sıvı cam dalgası için) */
    ribbonTipUvX?: number
    ribbonTipUvY?: number
    ribbonActive?: boolean
    /** Aktif lob veya kapsül profilinin kurated vurgu rengi */
    accentColor: THREE.Color
    motionEnabled: boolean
  }) => void
  dispose: () => void
}

const TRAIL_COUNT = 14

/**
 * OFF+BRAND Nöro-Topografik Kontur Sahnesi + Lusion Sıvı-Cam Menisküs (Liquid-Glass Caustic Wake):
 * - Mat karbon (#0E1012) ve sıcak galeri kağıdı (#F2F1EC) yüzeylerinde GPU kontur çizgileri.
 * - Beyaz bölümde fareyi gezdirdikçe VEYA kaydırmayla 3D şerit çizildikçe kağıt üzerinde
 *   şeffaf, organik, prizmatik ince-film kenarlı sıvı-cam menisküs izi (Lusion tarzı) oluşur
 *   ve alttaki topografik çizgileri gerçek mercek kırılmasıyla büker.
 * - Analitik C-sonsuz metaball türevi: 0 FBO ek yükü, 0 NaN riski, toplam yalnızca 2 draw call!
 */
export function createTopographicField(): TopographicFieldRig {
  const trailUniforms = Array.from({ length: TRAIL_COUNT }, () => new THREE.Vector4(-10, -10, 0.08, 0))

  const fieldGeo = new THREE.PlaneGeometry(2, 2)
  const fieldMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uAspect: { value: 1.77 },
      uLight: { value: 0 },
      uFocalUv: { value: new THREE.Vector2(0.65, 0.5) },
      uPointerUv: { value: new THREE.Vector2(0.5, 0.5) },
      uPointerActive: { value: 0 },
      uFluidEnergy: { value: 0 },
      uAccent: { value: new THREE.Color('#89B8A0') },
      uTrail: { value: trailUniforms },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.9999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAspect;
      uniform float uLight;
      uniform vec2 uFocalUv;
      uniform vec2 uPointerUv;
      uniform float uPointerActive;
      uniform float uFluidEnergy;
      uniform vec3 uAccent;
      uniform vec4 uTrail[${TRAIL_COUNT}];

      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = rot * p * 1.95;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
        vec2 focalDelta = vec2((vUv.x - uFocalUv.x) * uAspect, vUv.y - uFocalUv.y);
        float focalDist2 = dot(focalDelta, focalDelta);

        vec2 ptrDelta = vec2((vUv.x - uPointerUv.x) * uAspect, vUv.y - uPointerUv.y);
        float ptrDist2 = dot(ptrDelta, ptrDelta);

        // =====================================================================
        // LUSION ORGANİK SIVI-CAM MENİSKÜS ALANI (Yalnızca aktif damla varken çalışır -> %60 ALU tasarrufu!)
        // =====================================================================
        float fluidField = 0.0;
        vec2 fluidNormal2D = vec2(0.0, 1.0);
        float meniscusBody = 0.0;
        float outerRim = 0.0;
        float innerBevel = 0.0;
        float innerCaustic = 0.0;

        if (uFluidEnergy > 0.005) {
          float tf = uTime * 0.18;
          vec2 warpMacro = vec2(
            fbm(p * 4.2 + vec2(tf, -tf * 0.7)) - 0.48,
            fbm(p * 4.2 + vec2(-tf * 0.6 + 5.1, tf + 2.3)) - 0.48
          ) * 0.085;
          vec2 warpMicro = vec2(
            noise(p * 11.5 + vec2(-tf * 1.2, tf * 0.9)) - 0.5,
            noise(p * 11.5 + vec2(tf * 1.1 + 3.7, -tf * 1.1)) - 0.5
          ) * 0.024;
          vec2 pf = p + warpMacro + warpMicro;

          vec2 fluidGrad = vec2(0.0);
          for (int i = 0; i < ${TRAIL_COUNT}; i++) {
            vec4 tr = uTrail[i];
            if (tr.w > 0.003) {
              vec2 tc = vec2((tr.x - 0.5) * uAspect, tr.y - 0.5);
              vec2 d = pf - tc;
              float invR2 = 1.0 / max(tr.z * tr.z, 0.0004);
              float e = exp(-dot(d, d) * invR2) * tr.w;
              fluidField += e;
              fluidGrad += (-2.0 * invR2 * e) * d;
            }
          }

          fluidNormal2D = fluidGrad / max(length(fluidGrad), 0.0001);
          meniscusBody = smoothstep(0.30, 0.42, fluidField);
          float dRim = (fluidField - 0.32) * 21.0;
          float dBev = (fluidField - 0.385) * 19.0;
          float dCau = (fluidField - 0.45) * 16.0;
          outerRim = exp(-(dRim * dRim)) * smoothstep(0.06, 0.22, fluidField);
          innerBevel = exp(-(dBev * dBev)) * smoothstep(0.1, 0.28, fluidField);
          innerCaustic = exp(-(dCau * dCau)) * smoothstep(0.14, 0.34, fluidField);
        }

        // Topografik kontur çizgileri sıvı-cam menisküsün içinden geçerken mercek gibi kırılır!
        float t = uTime * 0.04;
        vec2 refractOffset = fluidNormal2D * (outerRim * 0.042 + meniscusBody * 0.018);
        vec2 drift = (p - refractOffset) * 1.35 + vec2(t, -t * 0.55) - (uPointerUv - 0.5) * 0.06;
        float elev = fbm(drift + fbm(drift * 0.85) * 0.65);

        float bands = elev * 13.5;
        float fracBand = abs(fract(bands - 0.5) - 0.5);
        float deriv = max(fwidth(bands), 0.002);
        float contour = 1.0 - smoothstep(0.0, deriv * 1.35, fracBand);

        float majorBands = elev * 4.5;
        float majorFrac = abs(fract(majorBands - 0.5) - 0.5);
        float majorDeriv = max(fwidth(majorBands), 0.002);
        float majorContour = 1.0 - smoothstep(0.0, majorDeriv * 1.4, majorFrac);

        float subjectAura = exp(-focalDist2 * 2.2);
        float tightRim = exp(-focalDist2 * 5.0);

        float ptrHaloWide = exp(-ptrDist2 * 3.8) * uPointerActive;
        float ptrHaloCore = exp(-ptrDist2 * 14.0) * uPointerActive;

        vec3 darkCol = vec3(0.0);
        if (uLight < 0.995) {
          // 1. MİNERAL OBSİDYEN (#0B0D0E) + Ultra-sakin botanik ışık kırılması
          vec3 carbonBase = vec3(0.0045, 0.0052, 0.0058);
          vec3 carbonLift = vec3(0.012, 0.014, 0.0155);
          vec3 secondaryTint = mix(vec3(0.14, 0.25, 0.20), uAccent, 0.48);

          darkCol = mix(carbonBase, carbonLift, subjectAura * 0.78);
          darkCol += mix(secondaryTint, uAccent, 0.5) * (ptrHaloWide * 0.02 + ptrHaloCore * 0.018);
          darkCol += uAccent * tightRim * 0.01;
          darkCol += mix(vec3(0.16, 0.28, 0.22), uAccent, 0.52) * outerRim * 0.018;

          float darkContourAlpha =
            (contour * 0.011 + majorContour * 0.018) *
            (0.42 + subjectAura * 0.65 + ptrHaloWide * 1.45 + outerRim * 0.8);
          vec3 contourCol = mix(vec3(0.76, 0.79, 0.78), uAccent, clamp(tightRim * 0.3 + ptrHaloWide * 0.65, 0.0, 1.0));
          darkCol += contourCol * darkContourAlpha;

          float vig = smoothstep(1.38, 0.25, length(p));
          darkCol *= 0.74 + vig * 0.26;
        }

        vec3 lightCol = vec3(0.0);
        if (uLight > 0.005) {
          // 2. KLİNİK ARŞİV KAĞIDI (#F4F2EC) + Sakin Botanik Cam Menisküs
          vec3 paperBase = vec3(0.905, 0.896, 0.864);
          vec3 paperInk = vec3(0.05, 0.06, 0.06);
          vec3 paperTint = mix(paperBase, mix(paperBase, uAccent, 0.14), ptrHaloWide * 0.34);

          float lightContourAlpha =
            (contour * 0.022 + majorContour * 0.032) * (0.82 + ptrHaloWide * 0.75 + meniscusBody * 0.5);
          vec3 lightContourCol = mix(paperInk, mix(vec3(0.14, 0.33, 0.24), uAccent * 0.5, 0.45), meniscusBody * 0.62);
          lightCol = mix(paperTint, lightContourCol, lightContourAlpha);

          if (uFluidEnergy > 0.005) {
            vec2 sunDir = vec2(-0.58, 0.814);
            float facing = dot(fluidNormal2D, sunDir);
            vec3 prismSage = vec3(0.32, 0.56, 0.44);
            vec3 prismPine = vec3(0.15, 0.38, 0.28);
            vec3 prismAmber = vec3(0.76, 0.64, 0.44);

            vec3 prismEdge = mix(prismPine, prismSage, smoothstep(-0.75, 0.75, facing));
            prismEdge = mix(prismEdge, mix(prismAmber, uAccent, 0.55), 0.5 + 0.5 * sin(facing * 3.14159 + fluidField * 5.0));

            float glassShadowLine = outerRim * (0.19 - 0.05 * facing);
            lightCol -= vec3(0.16, 0.15, 0.13) * glassShadowLine;
            lightCol = mix(lightCol, prismEdge, clamp(innerBevel * 0.48 + outerRim * 0.18, 0.0, 0.58));
            float posFace = max(0.0, facing);
            float specCrest = (0.35 + 0.65 * (posFace * posFace)) * (innerCaustic * 0.85 + innerBevel * 0.45);
            lightCol += vec3(1.0) * (meniscusBody * 0.018 + specCrest * 0.22);
          }
        }

        vec3 finalCol = mix(darkCol, lightCol, uLight);
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  })

  const fieldMesh = new THREE.Mesh(fieldGeo, fieldMat)
  fieldMesh.frustumCulled = false
  fieldMesh.matrixAutoUpdate = false
  fieldMesh.updateMatrix()
  fieldMesh.renderOrder = -100

  const DUST_COUNT = 120
  const dustPos = new Float32Array(DUST_COUNT * 3)
  const dustSeed = new Float32Array(DUST_COUNT * 2)
  for (let i = 0; i < DUST_COUNT; i++) {
    const i3 = i * 3
    const ang = (i * 2.399963) % (Math.PI * 2)
    const rad = 2.8 + (((i * 19.7) % 100) / 100) * 6.2
    dustPos[i3] = Math.cos(ang) * rad
    dustPos[i3 + 1] = (((i * 37.3) % 100) / 100 - 0.5) * 7.8
    dustPos[i3 + 2] = (((i * 53.1) % 100) / 100 - 0.5) * 8.5 - 2.0
    dustSeed[i * 2] = (i * 0.73) % 6.283
    dustSeed[i * 2 + 1] = 0.45 + ((i * 13.1) % 10) / 14
  }

  const dustGeo = new THREE.BufferGeometry()
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3))
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeed, 2))

  const dustMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uLight: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uAccent: { value: new THREE.Color('#89B8A0') },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aSeed;
      uniform float uTime;
      uniform vec2 uPointer;
      varying float vTwinkle;

      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.14 + aSeed.x) * 0.12 - uPointer.x * 0.35;
        p.y += cos(uTime * 0.12 + aSeed.x * 1.3) * 0.1 - uPointer.y * 0.28;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((8.5 * aSeed.y) / max(2.2, -mv.z), 1.0, 3.2);
        vTwinkle = 0.4 + 0.6 * sin(uTime * 0.9 + aSeed.x * 3.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLight;
      uniform vec3 uAccent;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float glow = smoothstep(0.5, 0.0, d);
        vec3 col = mix(vec3(0.84, 0.88, 0.86), uAccent, 0.25);
        float alpha = glow * glow * (0.14 + vTwinkle * 0.16) * (1.0 - uLight * 0.96);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })

  const dustPoints = new THREE.Points(dustGeo, dustMat)
  dustPoints.renderOrder = -50

  const smoothFocal = new THREE.Vector2(0.65, 0.5)
  const smoothPtrUv = new THREE.Vector2(0.5, 0.5)
  const prevPtrUv = new THREE.Vector2(0.5, 0.5)
  const prevRibbonUv = new THREE.Vector2(-1, -1)
  let ptrInitialized = false
  let ptrActive = 0

  // Sıfır-tahsisli viskoz sıvı damlacık havuzu
  const trailVelX = new Float32Array(TRAIL_COUNT)
  const trailVelY = new Float32Array(TRAIL_COUNT)
  const trailBaseRad = new Float32Array(TRAIL_COUNT)
  const trailLife = new Float32Array(TRAIL_COUNT)
  let trailCursor = 0
  let ambientSpawnCooldown = 0

  const spawnDroplet = (uvX: number, uvY: number, vx: number, vy: number, radius: number, strength: number) => {
    if (!Number.isFinite(uvX) || !Number.isFinite(uvY)) return
    const idx = trailCursor
    trailCursor = (trailCursor + 1) % TRAIL_COUNT
    trailUniforms[idx].set(uvX, uvY, radius, strength)
    trailVelX[idx] = vx
    trailVelY[idx] = vy
    trailBaseRad[idx] = radius
    trailLife[idx] = strength
  }

  const update: TopographicFieldRig['update'] = ({
    timeSec,
    dt,
    aspect,
    lightSurface,
    focalUvX,
    focalUvY,
    pointerNdcX,
    pointerNdcY,
    ribbonTipUvX,
    ribbonTipUvY,
    ribbonActive,
    accentColor,
    motionEnabled,
  }) => {
    const stepDt = Math.min(0.05, Math.max(0.001, dt))
    const safeFx = Number.isFinite(focalUvX) ? focalUvX : 0.5
    const safeFy = Number.isFinite(focalUvY) ? focalUvY : 0.5
    const fk = 1 - Math.exp(-5 * stepDt)
    smoothFocal.x += (safeFx - smoothFocal.x) * fk
    smoothFocal.y += (safeFy - smoothFocal.y) * fk

    const hasPtr = Math.abs(pointerNdcX) > 0.001 || Math.abs(pointerNdcY) > 0.001
    ptrActive += ((hasPtr ? 1 : 0) - ptrActive) * (1 - Math.exp(-4 * stepDt))
    const pk = 1 - Math.exp(-11 * stepDt)
    const targetPtrX = pointerNdcX * 0.5 + 0.5
    const targetPtrY = pointerNdcY * 0.5 + 0.5
    smoothPtrUv.x += (targetPtrX - smoothPtrUv.x) * pk
    smoothPtrUv.y += (targetPtrY - smoothPtrUv.y) * pk

    if (!ptrInitialized) {
      prevPtrUv.copy(smoothPtrUv)
      ptrInitialized = true
    }

    if (motionEnabled) {
      // 1. İmleç hareketinden doğan viskoz Lusion sıvı-cam izi
      const dx = smoothPtrUv.x - prevPtrUv.x
      const dy = smoothPtrUv.y - prevPtrUv.y
      const dist = Math.hypot(dx, dy)
      if (dist > 0.009) {
        const rad = Math.min(0.11, 0.056 + dist * 0.65)
        spawnDroplet(
          smoothPtrUv.x,
          smoothPtrUv.y,
          (dx / stepDt) * 0.14,
          (dy / stepDt) * 0.14,
          rad,
          0.95,
        )
        prevPtrUv.copy(smoothPtrUv)
      }

      // 2. Beyaz bölümde kaydırmayla çizilen 3D şerit ucundan doğan organik sıvı-cam menisküs halkaları
      ambientSpawnCooldown -= stepDt
      if (
        ribbonActive &&
        lightSurface > 0.25 &&
        ribbonTipUvX !== undefined &&
        ribbonTipUvY !== undefined &&
        Number.isFinite(ribbonTipUvX) &&
        Number.isFinite(ribbonTipUvY)
      ) {
        const rdx = prevRibbonUv.x < 0 ? 0.03 : ribbonTipUvX - prevRibbonUv.x
        const rdy = prevRibbonUv.y < 0 ? 0 : ribbonTipUvY - prevRibbonUv.y
        const rDist = Math.hypot(rdx, rdy)
        if (rDist > 0.014 || ambientSpawnCooldown <= 0) {
          const wobX = Math.cos(timeSec * 1.3) * 0.045
          const wobY = Math.sin(timeSec * 1.1) * 0.035
          spawnDroplet(
            ribbonTipUvX + wobX * 0.4,
            ribbonTipUvY + wobY * 0.4,
            rdx * 1.8 + wobX * 0.12,
            rdy * 1.8 + wobY * 0.12,
            0.072,
            0.88,
          )
          prevRibbonUv.set(ribbonTipUvX, ribbonTipUvY)
          ambientSpawnCooldown = 0.28
        }
      }

      // Mevcut sıvı-cam damlacıklarının viskoz yayılım ve sönümlenmesi
      let maxFluidEnergy = 0
      const velDamp = Math.exp(-2.8 * stepDt)
      for (let i = 0; i < TRAIL_COUNT; i++) {
        if (trailLife[i] > 0.001) {
          trailLife[i] = Math.max(0, trailLife[i] - stepDt * 0.42)
          const u = trailUniforms[i]
          u.x += trailVelX[i] * stepDt
          u.y += trailVelY[i] * stepDt
          trailVelX[i] *= velDamp
          trailVelY[i] *= velDamp
          const expand = 1 + (1 - trailLife[i]) * 0.58
          u.z = trailBaseRad[i] * expand
          // Yumuşak çan eğrisi girişi/çıkışı (aniden patlamaz)
          const w = Math.sin(Math.min(1, trailLife[i]) * Math.PI * 0.5)
          u.w = w
          if (w > maxFluidEnergy) maxFluidEnergy = w
        } else {
          trailUniforms[i].w = 0
        }
      }
      fieldMat.uniforms.uFluidEnergy.value = maxFluidEnergy
    } else {
      for (let i = 0; i < TRAIL_COUNT; i++) {
        trailUniforms[i].w = 0
      }
      fieldMat.uniforms.uFluidEnergy.value = 0
    }

    fieldMat.uniforms.uTime.value = motionEnabled ? timeSec : 0
    fieldMat.uniforms.uAspect.value = aspect
    fieldMat.uniforms.uLight.value = lightSurface
    fieldMat.uniforms.uFocalUv.value.copy(smoothFocal)
    fieldMat.uniforms.uPointerUv.value.copy(smoothPtrUv)
    fieldMat.uniforms.uPointerActive.value = ptrActive
    fieldMat.uniforms.uAccent.value.copy(accentColor)

    dustMat.uniforms.uTime.value = motionEnabled ? timeSec : 0
    dustMat.uniforms.uLight.value = lightSurface
    dustMat.uniforms.uPointer.value.set(pointerNdcX, pointerNdcY)
    dustMat.uniforms.uAccent.value.copy(accentColor)
    dustPoints.visible = lightSurface < 0.94
  }

  const dispose = () => {
    fieldGeo.dispose()
    fieldMat.dispose()
    dustGeo.dispose()
    dustMat.dispose()
  }

  return { fieldMesh, dustPoints, update, dispose }
}
