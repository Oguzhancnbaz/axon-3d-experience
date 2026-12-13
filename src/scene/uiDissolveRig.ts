import * as THREE from 'three'

export interface UiDissolveUpdateParams {
  timeSec: number
  bridgeProgress: number
  accentColor: THREE.Color
  pixelRatio: number
  isNarrow: boolean
  motionScale: number
}

export interface UiDissolveRig {
  root: THREE.Group
  update: (params: UiDissolveUpdateParams) => void
  dispose: () => void
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Atlas Şablon -> 3D Kepler Ekseni Parçacık Çözünme Akışı (1 Draw Call):
 * - Kullanıcı #atlas bölümünden #morph-bridge köprüsüne inerken, alt buton barının ve
 *   sağ klinik panelin ekran silüetinden 1.400 mikro-parçacık kopup spiral çizerek
 *   doğrudan merkezdeki 3D elips Kepler eksenine katılır!
 * - Köprü dışında root.visible = false -> 0 GPU maliyeti.
 */
export function createUiDissolveRig(): UiDissolveRig {
  const rand = mulberry32(8842026)
  const root = new THREE.Group()

  const COUNT = 1400
  const startPositions = new Float32Array(COUNT * 3)
  const targetOrbit = new Float32Array(COUNT * 3) // [radius, baseAngle, yOffset]
  const meta = new Float32Array(COUNT * 3) // [delay01, seed, sizeScale]

  for (let i = 0; i < COUNT; i++) {
    const i3 = i * 3
    const roll = rand()

    // Başlangıç konumları: Atlas arayüz şablonunun gerçek dünya izdüşümü
    let sx = 0
    let sy = 0
    const sz = (rand() - 0.5) * 0.18

    if (roll < 0.42) {
      // Sol alt 5'li bölge seçici buton barı (Prefrontal · Hipokampus · Parietal · Limbik · Serebellum)
      sx = -2.42 + rand() * 1.98
      sy = -1.52 + (rand() - 0.5) * 0.16
    } else if (roll < 0.62) {
      // Sağ alt 3'lü kamera açısı barı (Klinik · Makro · Üst kesit)
      sx = 1.25 + rand() * 1.15
      sy = -1.52 + (rand() - 0.5) * 0.15
    } else {
      // Sağ klinik farmakoloji kartının kenar ve iç çizgileri
      const onEdge = rand() < 0.68
      if (onEdge) {
        const edge = Math.floor(rand() * 4)
        if (edge === 0) {
          sx = 0.55 + rand() * 1.95
          sy = 0.62
        } else if (edge === 1) {
          sx = 0.55 + rand() * 1.95
          sy = -0.86
        } else if (edge === 2) {
          sx = 0.55
          sy = -0.86 + rand() * 1.48
        } else {
          sx = 2.5
          sy = -0.86 + rand() * 1.48
        }
      } else {
        sx = 0.6 + rand() * 1.85
        sy = -0.82 + rand() * 1.4
      }
    }

    startPositions[i3] = sx
    startPositions[i3 + 1] = sy
    startPositions[i3 + 2] = sz

    // Hedef: neuralCortexRig ile BİREBİR aynı eğimli 3D elips Kepler yörünge düzlemi!
    const orbR = 1.38 + Math.pow(rand(), 0.85) * 1.45
    const orbAng = Math.atan2(sy, sx) + (rand() - 0.5) * 1.1 + 1.4
    const orbY = (rand() - 0.5) * 0.12
    targetOrbit[i3] = orbR
    targetOrbit[i3 + 1] = orbAng
    targetOrbit[i3 + 2] = orbY

    // Soldan sağa ve aşağıdan yukarı dalgalı kopuş gecikmesi
    meta[i3] = rand() * 0.34
    meta[i3 + 1] = rand() * Math.PI * 2
    meta[i3 + 2] = 0.65 + rand() * 0.85
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(startPositions, 3))
  geo.setAttribute('aTargetOrbit', new THREE.BufferAttribute(targetOrbit, 3))
  geo.setAttribute('aMeta', new THREE.BufferAttribute(meta, 3))

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uPixelRatio: { value: 1.5 },
      uAccent: { value: new THREE.Color('#89B8A0') },
      uMotion: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aTargetOrbit;
      attribute vec3 aMeta;

      uniform float uTime;
      uniform float uProgress;
      uniform float uPixelRatio;
      uniform float uMotion;

      varying float vAlpha;
      varying float vPhase;
      varying float vTravel;

      vec3 rotX(vec3 v, float a) {
        float c = cos(a), s = sin(a);
        return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c);
      }

      vec3 rotZ(vec3 v, float a) {
        float c = cos(a), s = sin(a);
        return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z);
      }

      void main() {
        float delay = aMeta.x;
        float seed = aMeta.y;
        float sz = aMeta.z;

        // Köprü başlangıcında (0.01..0.56) buton/kart silüetinden kopup Kepler yörüngesine akar
        float localT = clamp((uProgress - delay * 0.28) / 0.44, 0.0, 1.0);
        float ease = localT * localT * (3.0 - 2.0 * localT);

        float orbR = aTargetOrbit.x;
        float orbAng = aTargetOrbit.y + uTime * 0.18 * uMotion + ease * 1.25;
        vec3 flatE = vec3(cos(orbAng) * orbR * 1.28, aTargetOrbit.z, sin(orbAng) * orbR * 0.86);
        vec3 orbPos = rotZ(rotX(flatE, 0.44), -0.22);

        // Yaylı girdap yolu: düz çizgi yerine eksene doğru zarif kavis çizerek katılır
        float arc = sin(ease * 3.14159265);
        vec3 p = mix(position, orbPos, ease);
        p.x += cos(seed + ease * 4.5) * arc * 0.24;
        p.y += sin(seed * 1.3 + ease * 4.0) * arc * 0.22;
        p.z += sin(seed * 0.9 - ease * 3.2) * arc * 0.35;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = max(1.0, -mv.z);
        gl_PointSize = clamp((10.5 * sz * (0.85 + arc * 0.4) * uPixelRatio) / dist, 1.2, 6.2);

        float fadeIn = smoothstep(0.01, 0.14, localT);
        float fadeOut = 1.0 - smoothstep(0.68, 1.0, localT);
        vAlpha = fadeIn * fadeOut;
        vPhase = seed;
        vTravel = ease;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uAccent;
      varying float vAlpha;
      varying float vPhase;
      varying float vTravel;

      void main() {
        if (vAlpha < 0.01) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float core = exp(-d * d * 24.0);
        vec3 bone = vec3(0.95, 0.95, 0.93);
        vec3 col = mix(bone, uAccent * 1.15, 0.35 + vTravel * 0.5 + 0.15 * sin(vPhase));
        col = mix(col, vec3(1.0), core * 0.42);
        gl_FragColor = vec4(col, clamp(core * vAlpha * 0.86, 0.0, 0.9));
      }
    `,
  })

  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = 5
  root.add(points)
  root.visible = false

  const update = (p: UiDissolveUpdateParams) => {
    const active = !p.isNarrow && p.bridgeProgress > 0.005 && p.bridgeProgress < 0.68
    root.visible = active
    if (!active) return

    mat.uniforms.uTime.value = p.timeSec
    mat.uniforms.uProgress.value = p.bridgeProgress
    mat.uniforms.uPixelRatio.value = p.pixelRatio
    mat.uniforms.uAccent.value.copy(p.accentColor)
    mat.uniforms.uMotion.value = p.motionScale
  }

  const dispose = () => {
    geo.dispose()
    mat.dispose()
  }

  return { root, update, dispose }
}
