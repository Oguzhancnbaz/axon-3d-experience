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
    /** Aktif lob veya kapsül profilinin kurated vurgu rengi */
    accentColor: THREE.Color
    motionEnabled: boolean
  }) => void
  dispose: () => void
}

/**
 * OFF+BRAND (landonorris.com) Nöro-Topografik Kontur Sahnesi + İmleç Takipli Renk Aurası:
 * - Mat karbon (#0E1012) ve sıcak galeri kağıdı (#F2F1EC) yüzeylerinde GPU kontur çizgileri.
 * - Fareyi gezdirdikçe seçili lob/profil rengiyle uyumlu ipeksi, sessiz bir renk aurası
 *   imlecin altındaki topografik çizgileri ve zemini zarifçe aydınlatır (hem koyu hem beyaz bölümde!).
 * - Toplam yalnızca 2 draw call!
 */
export function createTopographicField(): TopographicFieldRig {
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
      uAccent: { value: new THREE.Color('#D2FF00') },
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
      uniform vec3 uAccent;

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

        // Sakin akan nöro-topografik harita
        float t = uTime * 0.04;
        vec2 drift = p * 1.35 + vec2(t, -t * 0.55) - (uPointerUv - 0.5) * 0.06;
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

        // İmleci takip eden zarif çift katmanlı renk aurası (sessiz, lüks, sıfır dalga gürültüsü)
        float ptrHaloWide = exp(-ptrDist2 * 3.8) * uPointerActive;
        float ptrHaloCore = exp(-ptrDist2 * 14.0) * uPointerActive;

        // KOYU MAT KARBON (#0E1012)
        vec3 carbonBase = vec3(0.0085, 0.0095, 0.011);
        vec3 carbonLift = vec3(0.022, 0.025, 0.028);
        vec3 secondaryTint = mix(vec3(0.18, 0.42, 0.48), uAccent, 0.55);

        vec3 darkCol = mix(carbonBase, carbonLift, subjectAura * 0.85);
        // İmleci takip eden yumuşak renk geçişi + imleç altındaki konturların uyanması
        darkCol += mix(secondaryTint, uAccent, 0.65) * (ptrHaloWide * 0.032 + ptrHaloCore * 0.028);
        darkCol += uAccent * tightRim * 0.016;

        float darkContourAlpha =
          (contour * 0.014 + majorContour * 0.022) * (0.45 + subjectAura * 0.75 + ptrHaloWide * 1.65);
        vec3 contourCol = mix(vec3(0.75, 0.8, 0.82), uAccent, clamp(tightRim * 0.35 + ptrHaloWide * 0.85, 0.0, 1.0));
        darkCol += contourCol * darkContourAlpha;

        float vig = smoothstep(1.38, 0.25, length(p));
        darkCol *= 0.72 + vig * 0.28;

        // SICAK GALERİ KAĞIDI (#F2F1EC) — aynı marka vurgusuyla %100 uyumlu renk haritası!
        vec3 paperBase = vec3(0.885, 0.878, 0.842);
        vec3 paperInk = vec3(0.04, 0.045, 0.05);
        // Beyaz sayfada fareyi gezdirince kağıt üstünde çok ince sıcak volt/vurgu renk izi akar
        vec3 paperTint = mix(paperBase, mix(paperBase, uAccent, 0.22), ptrHaloWide * 0.55);
        float lightContourAlpha = (contour * 0.026 + majorContour * 0.036) * (0.85 + ptrHaloWide * 0.9);
        vec3 lightContourCol = mix(paperInk, uAccent * 0.45, ptrHaloWide * 0.55);
        vec3 lightCol = mix(paperTint, lightContourCol, lightContourAlpha);

        vec3 finalCol = mix(darkCol, lightCol, uLight);
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  })

  const fieldMesh = new THREE.Mesh(fieldGeo, fieldMat)
  fieldMesh.frustumCulled = false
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
      uAccent: { value: new THREE.Color('#D2FF00') },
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
  let ptrActive = 0

  const update: TopographicFieldRig['update'] = ({
    timeSec,
    dt,
    aspect,
    lightSurface,
    focalUvX,
    focalUvY,
    pointerNdcX,
    pointerNdcY,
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
    const pk = 1 - Math.exp(-9 * stepDt)
    smoothPtrUv.x += (pointerNdcX * 0.5 + 0.5 - smoothPtrUv.x) * pk
    smoothPtrUv.y += (pointerNdcY * 0.5 + 0.5 - smoothPtrUv.y) * pk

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
