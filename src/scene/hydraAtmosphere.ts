import * as THREE from 'three'

const TRAIL_POINTS = 14

export interface HydraAtmosphereRig {
  fluidMesh: THREE.Mesh
  dustPoints: THREE.Points
  triggerPulse: (uvX: number, uvY: number) => void
  update: (params: {
    timeSec: number
    dt: number
    aspect: number
    lightSurface: number
    /** 3D odak nesnesinin (Beyin veya Kapsül) canlı ekran UV konumu (0..1) */
    focalUvX: number
    focalUvY: number
    pointerNdcX: number
    pointerNdcY: number
    scrollVelocity: number
    audioLevel: number
    accentColor: THREE.Color
    motionEnabled: boolean
  }) => void
  dispose: () => void
}

/**
 * 3D Sahneyle Fiziksel Olarak Senkronize Active Theory Obsidyen Atmosferi:
 * - Zemin her zaman saf, derin kadife obsidyen (#04060B) olarak kalır (tozlu kahverengi/bulanık yıkama yok!).
 * - Hacimsel ışık havuzu doğrudan 3D Beyin'in veya 3D Kapsül'ün canlı ekran koordinatını (uFocalUv) takip eder;
 *   böylece 3D obje nereye kayarsa arka plan ışığı onunla bütünleşik akar!
 * - İnce mimari koordinat ızgarası yalnızca odak ışığının içinde fısıldar, köşelerde tamamen erir.
 * - Toplam yalnızca 2 draw call!
 */
export function createHydraAtmosphere(): HydraAtmosphereRig {
  const trail: THREE.Vector4[] = Array.from(
    { length: TRAIL_POINTS },
    () => new THREE.Vector4(0.5, 0.5, 0, 0),
  )

  const fluidGeo = new THREE.PlaneGeometry(2, 2)
  const fluidMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uAspect: { value: 1.77 },
      uLight: { value: 0 },
      uAudio: { value: 0 },
      uScrollVel: { value: 0 },
      uFocalUv: { value: new THREE.Vector2(0.65, 0.5) },
      uAccent: { value: new THREE.Color('#00E5FF') },
      uPulseOrigin: { value: new THREE.Vector2(0.5, 0.5) },
      uPulseAge: { value: 99 },
      uTrail: { value: trail },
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
      uniform float uAudio;
      uniform float uScrollVel;
      uniform vec2 uFocalUv;
      uniform vec3 uAccent;
      uniform vec2 uPulseOrigin;
      uniform float uPulseAge;
      uniform vec4 uTrail[${TRAIL_POINTS}];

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

      void main() {
        vec2 aspectUv = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
        vec2 focalDelta = vec2((vUv.x - uFocalUv.x) * uAspect, vUv.y - uFocalUv.y);
        float focalDist2 = dot(focalDelta, focalDelta);

        // Organik yavaş akışkan doku
        float t = uTime * 0.11;
        float n1 = noise(aspectUv * 1.55 + vec2(t, -t * 0.55));
        float n2 = noise(aspectUv * 3.1 - vec2(t * 0.65, t * 0.4) + n1 * 0.5);

        // Zarif imleç kırılım izi (yalnızca hareket edince fısıldar)
        float wake = 0.0;
        for (int i = 0; i < ${TRAIL_POINTS}; i++) {
          vec4 tr = uTrail[i];
          vec2 d = vec2((vUv.x - tr.x) * uAspect, vUv.y - tr.y);
          wake += exp(-dot(d, d) * 32.0) * tr.z * (1.0 - float(i) / ${TRAIL_POINTS}.0);
        }
        wake = min(1.0, wake * 0.65);

        // Tıklamada ince optik şok halkası
        vec2 pd = vec2((vUv.x - uPulseOrigin.x) * uAspect, vUv.y - uPulseOrigin.y);
        float pDist = length(pd);
        float pRad = uPulseAge * 1.05;
        float shockRing = exp(-pow((pDist - pRad) * 18.0, 2.0)) * exp(-uPulseAge * 2.2);

        // 3D objenin (Beyin veya Kapsül) tam arkasından yayılan gerçekçi hacimsel ışık havuzu
        float subjectGlow = exp(-focalDist2 * 3.4);
        float wideAura = exp(-focalDist2 * 1.15);

        // Mimari koordinat ağı: yalnızca 3D odak ışığı içinde incelikle görünür, sıfıra bölme korumalı
        vec2 gridScaled = aspectUv * 4.8;
        vec2 gridDeriv = max(fwidth(gridScaled), vec2(0.0005));
        vec2 gridCell = abs(fract(gridScaled - 0.5) - 0.5) / gridDeriv;
        float gridLine = 1.0 - min(min(gridCell.x, gridCell.y), 1.0);
        float gridMask = (0.012 + subjectGlow * 0.028) * (1.0 - uLight);

        // Saf derin kadife obsidyen (#04060B) + soğuk derin gece laciverti + kontrollü odak parıltısı
        vec3 deepVoid = vec3(0.014, 0.018, 0.032);
        vec3 deepNavy = vec3(0.024, 0.042, 0.078);
        // Vurgu rengi obsidyen derinliğini bozmadan (asla kahverengi/gri yapmadan!) odak arkasını boyar
        vec3 tintedAura = mix(deepNavy, uAccent * 0.22, 0.45);

        vec3 darkCol = mix(deepVoid, deepNavy, wideAura * (0.45 + n2 * 0.22));
        darkCol += tintedAura * subjectGlow * (0.62 + n2 * 0.28 + uAudio * 0.34);
        darkCol += uAccent * (wake * 0.065 + shockRing * 0.14 + gridLine * gridMask);

        // Kenarlarda sinematik derinlik vinyeti
        float vig = smoothstep(1.3, 0.28, length(aspectUv));
        darkCol *= 0.72 + vig * 0.28;

        // Lusion kemik beyazı (#ECEAE4) editoryal ara
        vec3 boneBase = vec3(0.925, 0.918, 0.894);
        vec3 boneSheen = vec3(0.895, 0.906, 0.918);
        vec3 lightCol = mix(boneBase, boneSheen, n2 * 0.18 + wake * 0.08);

        vec3 finalCol = mix(darkCol, lightCol, uLight);
        finalCol += uAccent * min(0.02, abs(uScrollVel) * 0.0014) * (1.0 - uLight);

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  })

  const fluidMesh = new THREE.Mesh(fluidGeo, fluidMat)
  fluidMesh.frustumCulled = false
  fluidMesh.renderOrder = -100

  // 200 adet ince 3D paralaks uzay kıvılcımı
  const DUST_COUNT = 200
  const dustPos = new Float32Array(DUST_COUNT * 3)
  const dustSeed = new Float32Array(DUST_COUNT * 2)
  for (let i = 0; i < DUST_COUNT; i++) {
    const i3 = i * 3
    const ang = (i * 2.399963) % (Math.PI * 2)
    const rad = 2.8 + (((i * 19.7) % 100) / 100) * 6.5
    dustPos[i3] = Math.cos(ang) * rad
    dustPos[i3 + 1] = (((i * 37.3) % 100) / 100 - 0.5) * 8.0
    dustPos[i3 + 2] = (((i * 53.1) % 100) / 100 - 0.5) * 9.0 - 1.8
    dustSeed[i * 2] = (i * 0.73) % 6.283
    dustSeed[i * 2 + 1] = 0.45 + ((i * 13.1) % 10) / 11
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
      uAudio: { value: 0 },
      uAccent: { value: new THREE.Color('#00E5FF') },
      uPointer: { value: new THREE.Vector2(0, 0) },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aSeed;
      uniform float uTime;
      uniform float uAudio;
      uniform vec2 uPointer;
      varying float vTwinkle;

      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.18 + aSeed.x) * 0.14 - uPointer.x * 0.4;
        p.y += cos(uTime * 0.15 + aSeed.x * 1.3) * 0.12 - uPointer.y * 0.3;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((10.5 * aSeed.y * (1.0 + uAudio * 0.35)) / max(2.2, -mv.z), 1.0, 4.2);
        vTwinkle = 0.35 + 0.65 * sin(uTime * 1.2 + aSeed.x * 3.0);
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
        vec3 col = mix(vec3(0.72, 0.86, 1.0), uAccent, 0.45);
        float alpha = glow * glow * (0.22 + vTwinkle * 0.26) * (1.0 - uLight * 0.94);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })

  const dustPoints = new THREE.Points(dustGeo, dustMat)
  dustPoints.renderOrder = -50

  let prevPtrX = 0.5
  let prevPtrY = 0.5
  let pulseAge = 99
  const smoothFocal = new THREE.Vector2(0.65, 0.5)

  const triggerPulse = (uvX: number, uvY: number) => {
    fluidMat.uniforms.uPulseOrigin.value.set(uvX, uvY)
    pulseAge = 0
  }

  const update: HydraAtmosphereRig['update'] = ({
    timeSec,
    dt,
    aspect,
    lightSurface,
    focalUvX,
    focalUvY,
    pointerNdcX,
    pointerNdcY,
    scrollVelocity,
    audioLevel,
    accentColor,
    motionEnabled,
  }) => {
    const stepDt = Math.min(0.05, Math.max(0.001, dt))
    const px = pointerNdcX * 0.5 + 0.5
    const py = pointerNdcY * 0.5 + 0.5

    const speed = Math.min(
      1.4,
      (Math.hypot(px - prevPtrX, py - prevPtrY) / Math.max(0.008, stepDt)) * 0.22,
    )
    prevPtrX = px
    prevPtrY = py

    trail[0].set(px, py, Math.max(trail[0].z * Math.exp(-3.8 * stepDt), speed * 0.8), 0)
    const follow = 1 - Math.exp(-15 * stepDt)
    for (let i = TRAIL_POINTS - 1; i >= 1; i--) {
      trail[i].x += (trail[i - 1].x - trail[i].x) * follow
      trail[i].y += (trail[i - 1].y - trail[i].y) * follow
      trail[i].z += (trail[i - 1].z * 0.86 - trail[i].z) * follow
    }

    const safeFx = Number.isFinite(focalUvX) ? focalUvX : 0.5
    const safeFy = Number.isFinite(focalUvY) ? focalUvY : 0.5
    const fk = 1 - Math.exp(-5 * stepDt)
    smoothFocal.x += (safeFx - smoothFocal.x) * fk
    smoothFocal.y += (safeFy - smoothFocal.y) * fk

    if (pulseAge < 12) pulseAge += stepDt

    fluidMat.uniforms.uTime.value = motionEnabled ? timeSec : 0
    fluidMat.uniforms.uAspect.value = aspect
    fluidMat.uniforms.uLight.value = lightSurface
    fluidMat.uniforms.uAudio.value = audioLevel
    fluidMat.uniforms.uScrollVel.value = scrollVelocity
    fluidMat.uniforms.uFocalUv.value.copy(smoothFocal)
    fluidMat.uniforms.uAccent.value.copy(accentColor)
    fluidMat.uniforms.uPulseAge.value = pulseAge

    dustMat.uniforms.uTime.value = motionEnabled ? timeSec : 0
    dustMat.uniforms.uLight.value = lightSurface
    dustMat.uniforms.uAudio.value = audioLevel
    dustMat.uniforms.uAccent.value.copy(accentColor)
    dustMat.uniforms.uPointer.value.set(pointerNdcX, pointerNdcY)
    dustPoints.visible = lightSurface < 0.94
  }

  const dispose = () => {
    fluidGeo.dispose()
    fluidMat.dispose()
    dustGeo.dispose()
    dustMat.dispose()
  }

  return { fluidMesh, dustPoints, triggerPulse, update, dispose }
}
