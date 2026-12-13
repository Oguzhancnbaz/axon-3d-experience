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
    motionEnabled: boolean
  }) => void
  dispose: () => void
}

/**
 * landonorris.com (OFF+BRAND) esintili sessiz lüks Nöro-Topografik Kontur Sahnesi:
 * - Tıklama dalgalanması, ses tepkisi veya çocukça duman izi YOK!
 * - Mat karbon (#0E1012) ve sıcak galeri kağıdı (#F2F1EC) üzerinde zarifçe akan
 *   ultra-ince topografik yükselti çizgileri (kortikal topografi + pist kartografisi hissi).
 * - 3D odak objesinin (Beyin veya Kapsül) arkasında yumuşak bir stüdyo derinlik havuzu
 *   fiziksel olarak takip eder.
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
      uPointer: { value: new THREE.Vector2(0, 0) },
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
      uniform vec2 uPointer;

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

        // Çok sakin, neredeyse hipnotik yavaşlıkta akan nöro-topografik harita yüksekliği
        float t = uTime * 0.042;
        vec2 drift = p * 1.35 + vec2(t, -t * 0.55) - uPointer * 0.045;
        float elev = fbm(drift + fbm(drift * 0.85) * 0.65);

        // İnce keskin topografik kontur çizgileri (fwidth anti-aliased, sıfıra bölme korumalı)
        float bands = elev * 13.5;
        float fracBand = abs(fract(bands - 0.5) - 0.5);
        float deriv = max(fwidth(bands), 0.002);
        float contour = 1.0 - smoothstep(0.0, deriv * 1.35, fracBand);

        // Ana 5. yükselti çizgileri hafifçe daha belirgin (gerçek harita hiyerarşisi)
        float majorBands = elev * 4.5;
        float majorFrac = abs(fract(majorBands - 0.5) - 0.5);
        float majorDeriv = max(fwidth(majorBands), 0.002);
        float majorContour = 1.0 - smoothstep(0.0, majorDeriv * 1.4, majorFrac);

        // 3D obje (Beyin / Kapsül) arkasında yumuşak mimari stüdyo ışığı
        float subjectAura = exp(-focalDist2 * 2.2);
        float tightRim = exp(-focalDist2 * 5.2);

        // MAT KARBON DÜNYA (Lineer uzayda gerçek #111214 -> #1A1D20 mat karbon derinliği!)
        vec3 carbonBase = vec3(0.0085, 0.0095, 0.011);
        vec3 carbonLift = vec3(0.022, 0.026, 0.028);
        vec3 voltAccent = vec3(0.824, 1.0, 0.0); // #D2FF00

        vec3 darkCol = mix(carbonBase, carbonLift, subjectAura * 0.85);
        // Kontur çizgileri derin mat karbon üstünde ultra-zarif harita derinliği verir
        float darkContourAlpha = (contour * 0.014 + majorContour * 0.022) * (0.45 + subjectAura * 0.8);
        vec3 contourCol = mix(vec3(0.75, 0.80, 0.82), voltAccent, tightRim * 0.35);
        darkCol += contourCol * darkContourAlpha;
        // 3D öznenin tam arkasında çok ince sıcak volt nefes parıltısı
        darkCol += voltAccent * tightRim * 0.012;

        // Kenarlarda sinematik derinlik vinyeti
        float vig = smoothstep(1.38, 0.25, length(p));
        darkCol *= 0.72 + vig * 0.28;

        // SICAK GALERİ KAĞIDI DÜNYA (Lineer uzayda gerçek #F2F1EC sıcak kağıt tonu)
        vec3 paperBase = vec3(0.885, 0.878, 0.842);
        vec3 paperInk = vec3(0.04, 0.045, 0.05);
        float lightContourAlpha = (contour * 0.028 + majorContour * 0.036);
        vec3 lightCol = mix(paperBase, paperInk, lightContourAlpha);

        vec3 finalCol = mix(darkCol, lightCol, uLight);
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  })

  const fieldMesh = new THREE.Mesh(fieldGeo, fieldMat)
  fieldMesh.frustumCulled = false
  fieldMesh.renderOrder = -100

  // 120 adet çok ince, sakin stüdyo derinlik toz zerreciği (paralaks hissi)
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
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float glow = smoothstep(0.5, 0.0, d);
        vec3 col = vec3(0.84, 0.88, 0.86);
        float alpha = glow * glow * (0.14 + vTwinkle * 0.16) * (1.0 - uLight * 0.96);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })

  const dustPoints = new THREE.Points(dustGeo, dustMat)
  dustPoints.renderOrder = -50

  const smoothFocal = new THREE.Vector2(0.65, 0.5)

  const update: TopographicFieldRig['update'] = ({
    timeSec,
    dt,
    aspect,
    lightSurface,
    focalUvX,
    focalUvY,
    pointerNdcX,
    pointerNdcY,
    motionEnabled,
  }) => {
    const stepDt = Math.min(0.05, Math.max(0.001, dt))
    const safeFx = Number.isFinite(focalUvX) ? focalUvX : 0.5
    const safeFy = Number.isFinite(focalUvY) ? focalUvY : 0.5
    const fk = 1 - Math.exp(-5 * stepDt)
    smoothFocal.x += (safeFx - smoothFocal.x) * fk
    smoothFocal.y += (safeFy - smoothFocal.y) * fk

    fieldMat.uniforms.uTime.value = motionEnabled ? timeSec : 0
    fieldMat.uniforms.uAspect.value = aspect
    fieldMat.uniforms.uLight.value = lightSurface
    fieldMat.uniforms.uFocalUv.value.copy(smoothFocal)
    fieldMat.uniforms.uPointer.value.set(pointerNdcX, pointerNdcY)

    dustMat.uniforms.uTime.value = motionEnabled ? timeSec : 0
    dustMat.uniforms.uLight.value = lightSurface
    dustMat.uniforms.uPointer.value.set(pointerNdcX, pointerNdcY)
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
