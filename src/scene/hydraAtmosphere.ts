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
    /** 0: derin obsidyen (#05060A), 1: sıcak stüdyo kemik beyazı (#ECEAE4 - Manifesto arası) */
    lightSurface: number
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
 * Active Theory (Hydra) esintili rafine koyu atmosfer + 3D derinlik yıldız tozu:
 * - Kaba/bulutlu turkuaz lekeler YOK! Kadife obsidyen derinliğinde ultra-ince
 *   volumetrik ışık nefes alış-verişi, zarif imleç kırılım izi ve ince mimari ızgara.
 * - 240 adet 3D paralaks uzay tozu sahneye gerçek sinematik derinlik verir.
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

        // Ultra-ince kadife derinlik ışığı (Active Theory'nin temiz obsidyen karanlığı)
        float t = uTime * 0.14;
        float n1 = noise(aspectUv * 1.45 + vec2(t, -t * 0.6));
        float n2 = noise(aspectUv * 2.8 - vec2(t * 0.7, t * 0.45) + n1 * 0.55);

        // Zarif imleç kırılım izi (sadece hareket edince fısıldar)
        float wake = 0.0;
        for (int i = 0; i < ${TRAIL_POINTS}; i++) {
          vec4 tr = uTrail[i];
          vec2 d = vec2((vUv.x - tr.x) * uAspect, vUv.y - tr.y);
          float dist2 = dot(d, d);
          wake += exp(-dist2 * 28.0) * tr.z * (1.0 - float(i) / ${TRAIL_POINTS}.0);
        }
        wake = min(1.0, wake * 0.75);

        // Tıklamada ince optik şok halkası
        vec2 pd = vec2((vUv.x - uPulseOrigin.x) * uAspect, vUv.y - uPulseOrigin.y);
        float pDist = length(pd);
        float pRad = uPulseAge * 1.05;
        float shockRing = exp(-pow((pDist - pRad) * 14.0, 2.0)) * exp(-uPulseAge * 1.9);

        // Çok ince mimari koordinat ağı (Active Theory HUD derinliği)
        vec2 gridCell = abs(fract(aspectUv * 5.2 - 0.5) - 0.5) / fwidth(aspectUv * 5.2);
        float gridLine = 1.0 - min(min(gridCell.x, gridCell.y), 1.0);
        float gridMask = exp(-dot(aspectUv, aspectUv) * 1.65) * 0.032;

        // Koyu sahne: derin obsidyen (#05060A) + merkeze yakın çok yumuşak radial derinlik
        vec3 darkVoid = vec3(0.018, 0.022, 0.038);
        vec3 darkHalo = mix(vec3(0.032, 0.068, 0.125), uAccent * 0.24, 0.36);
        float centerGlow = exp(-dot(aspectUv - vec2(0.08, 0.0), aspectUv - vec2(0.08, 0.0)) * 1.9);

        vec3 darkCol = mix(darkVoid, darkHalo, centerGlow * (0.48 + n2 * 0.28 + uAudio * 0.24));
        darkCol += uAccent * (wake * 0.085 + shockRing * 0.18 + gridLine * gridMask);

        // Kenar karartma (sinematik vinyet)
        float vig = smoothstep(1.25, 0.25, length(aspectUv));
        darkCol *= 0.68 + vig * 0.32;

        // Açık Lusion Manifesto bölümü için sıcak stüdyo kemik beyazı (#ECEAE4)
        vec3 boneBase = vec3(0.925, 0.918, 0.894);
        vec3 boneSheen = vec3(0.89, 0.905, 0.92);
        vec3 lightCol = mix(boneBase, boneSheen, n2 * 0.22 + wake * 0.12);

        vec3 finalCol = mix(darkCol, lightCol, uLight);
        // Hızlı kaydırmada mikro derinlik enerjisi
        finalCol += uAccent * min(0.03, abs(uScrollVel) * 0.002) * (1.0 - uLight);

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  })

  const fluidMesh = new THREE.Mesh(fluidGeo, fluidMat)
  fluidMesh.frustumCulled = false
  fluidMesh.renderOrder = -100

  // 240 adet 3D paralaks derinlik kıvılcımı
  const DUST_COUNT = 240
  const dustPos = new Float32Array(DUST_COUNT * 3)
  const dustSeed = new Float32Array(DUST_COUNT * 2)
  for (let i = 0; i < DUST_COUNT; i++) {
    const i3 = i * 3
    const ang = (i * 2.399963) % (Math.PI * 2)
    const rad = 2.6 + ((i * 19.7) % 100) / 100 * 6.8
    dustPos[i3] = Math.cos(ang) * rad
    dustPos[i3 + 1] = (((i * 37.3) % 100) / 100 - 0.5) * 8.2
    dustPos[i3 + 2] = (((i * 53.1) % 100) / 100 - 0.5) * 9.0 - 1.5
    dustSeed[i * 2] = (i * 0.73) % 6.283
    dustSeed[i * 2 + 1] = 0.5 + ((i * 13.1) % 10) / 10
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
        p.x += sin(uTime * 0.2 + aSeed.x) * 0.16 - uPointer.x * 0.45;
        p.y += cos(uTime * 0.16 + aSeed.x * 1.3) * 0.14 - uPointer.y * 0.35;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((13.0 * aSeed.y * (1.0 + uAudio * 0.45)) / max(2.2, -mv.z), 1.0, 5.0);
        vTwinkle = 0.35 + 0.65 * sin(uTime * 1.3 + aSeed.x * 3.0);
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
        vec3 col = mix(vec3(0.75, 0.88, 1.0), uAccent, 0.4);
        float alpha = glow * glow * (0.28 + vTwinkle * 0.32) * (1.0 - uLight * 0.92);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })

  const dustPoints = new THREE.Points(dustGeo, dustMat)
  dustPoints.renderOrder = -50

  let prevPtrX = 0.5
  let prevPtrY = 0.5
  let pulseAge = 99

  const triggerPulse = (uvX: number, uvY: number) => {
    fluidMat.uniforms.uPulseOrigin.value.set(uvX, uvY)
    pulseAge = 0
  }

  const update: HydraAtmosphereRig['update'] = ({
    timeSec,
    dt,
    aspect,
    lightSurface,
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

    const speed = Math.min(1.6, Math.hypot(px - prevPtrX, py - prevPtrY) / Math.max(0.008, stepDt) * 0.25)
    prevPtrX = px
    prevPtrY = py

    trail[0].set(px, py, Math.max(trail[0].z * Math.exp(-3.6 * stepDt), speed * 0.85), 0)
    const follow = 1 - Math.exp(-15 * stepDt)
    for (let i = TRAIL_POINTS - 1; i >= 1; i--) {
      trail[i].x += (trail[i - 1].x - trail[i].x) * follow
      trail[i].y += (trail[i - 1].y - trail[i].y) * follow
      trail[i].z += (trail[i - 1].z * 0.87 - trail[i].z) * follow
    }

    if (pulseAge < 12) pulseAge += stepDt

    fluidMat.uniforms.uTime.value = motionEnabled ? timeSec : 0
    fluidMat.uniforms.uAspect.value = aspect
    fluidMat.uniforms.uLight.value = lightSurface
    fluidMat.uniforms.uAudio.value = audioLevel
    fluidMat.uniforms.uScrollVel.value = scrollVelocity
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
