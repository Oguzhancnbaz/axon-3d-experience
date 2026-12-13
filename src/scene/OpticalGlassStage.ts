import * as THREE from 'three'
import {
  BlendFunction,
  BloomEffect,
  ChromaticAberrationEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
} from 'postprocessing'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { SITE_CONFIG } from '../content/projectConfig'
import type { CapsuleProfile } from '../content/projectConfig'
import { soundEngine } from '../engine/sound'
import { buildBiotechCapsule } from './capsuleGeometry'
import type { BiotechCapsuleRig } from './capsuleGeometry'
import { createHydraAtmosphere } from './hydraAtmosphere'
import type { HydraAtmosphereRig } from './hydraAtmosphere'
import { createNeuralCortexRig } from './neuralCortexRig'
import type { NeuralCortexRig } from './neuralCortexRig'

export interface ProjectedHotspot {
  id: number
  /** Piksel X */
  x: number
  /** Piksel Y */
  y: number
  /** 0..1 ön yüz derinliği (1 = en önde, 0.25 = beynin arka yüzü) */
  frontness: number
  /** 0..1 görünürlük çarpanı (Atlas & Hero aktifken 1, Kapsül/Manifesto'da 0) */
  opacity: number
}

export interface CortexStageState {
  /** 0..1 Hero -> İnteraktif 3D Beyin Atlası */
  atlasBlend: number
  /** 0..4 seçili anatomik beyin bölgesi */
  activeRegion: number
  /** 0.5..2.0 uyarım frekans çarpanı */
  stimulusRate: number
  /** 0..1 Atlas -> 3D Biyo-Kapsül (18K nöron kozmik halkaya dönüşür) */
  capsuleBlend: number
  /** 0..1 Kapsül 3-adımlı CAD patlatma akışı */
  capsuleProgress: number
  /** Aktif formülasyon profili ('gamma' | 'theta' | 'delta') */
  capsuleProfile: CapsuleProfile['id']
  /** 0..1 Lusion kemik beyazı editoryal mimari arası */
  manifestoBlend: number
  /** 0..1 Finale: 3D beyin panoramik silüette geri toplanır */
  finaleBlend: number
  scrollVelocity: number
  pointerX: number
  pointerY: number
  motionEnabled: boolean
}

const PROFILE_MAP: Record<CapsuleProfile['id'], CapsuleProfile> = {
  gamma: SITE_CONFIG.capsule.profiles[0],
  theta: SITE_CONFIG.capsule.profiles[1],
  delta: SITE_CONFIG.capsule.profiles[2],
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0
  return Math.max(0, Math.min(1, v))
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

/**
 * %100 Saf Kod WebGL2 Active Theory × Buy a Neuron × Lusion 3D Sahnesi:
 * - 18.000 GPU GLSL anatomik 3D nöron + 380 biyolüminesans akson fiberi
 * - 5 bölgeye akıcı kamera yörünge geçişi + 3D tıklama şok dalgası + fare manyetik girdabı
 * - Kapsül bölümünde 18K nöronun kozmik halkaya GPU morph'u + CNC anodize titanyum 3D kapsül
 * - postprocessing EffectComposer (adaptif HDR Bloom + hız/ses Chromatic Aberration + film greni)
 * - AGENTS.md uyumlu: DPR <= 1.35 mobil / <= 1.75 masaüstü, ~17 draw call (<= 100), compileAsync,
 *   webglcontextlost/restored ve eksiksiz .dispose().
 */
export class OpticalGlassStage {
  private readonly canvas: HTMLCanvasElement
  private readonly renderer: THREE.WebGLRenderer
  private readonly composer: EffectComposer
  private readonly scene: THREE.Scene
  private readonly camera: THREE.PerspectiveCamera
  private readonly envRT: THREE.WebGLRenderTarget

  private readonly bloomEffect: BloomEffect
  private readonly chromaOffset = new THREE.Vector2(0, 0)
  private readonly noiseEffect: NoiseEffect

  private readonly keyLight: THREE.DirectionalLight
  private readonly rimLight: THREE.DirectionalLight
  private readonly accentLight: THREE.PointLight

  private readonly atmosphere: HydraAtmosphereRig
  private readonly cortexRig: NeuralCortexRig
  private readonly capsuleRig: BiotechCapsuleRig

  private readonly resizeObserver: ResizeObserver
  private width = 1
  private height = 1
  private contextLost = false
  private disposed = false

  // Yumuşatılmış sahne durumları (sıfır frame-içi allocation)
  private curAtlas = 0
  private curCapsule = 0
  private curManifesto = 0
  private curFinale = 0
  private curVel = 0
  private introAge = 0

  // Beyin yörünge etkileşim eylemsizliği
  private userYawOffset = 0
  private userPitchOffset = 0
  private userYawVel = 0
  private userPitchVel = 0
  private curYaw = 0.25
  private curPitch = 0.08
  private curCamZ = 6.2
  private shockEnergy = 0
  private brainPos = new THREE.Vector3(1.05, 0, 0)
  private brainScale = 1.0

  // Kapsül yörünge & savurma eylemsizliği
  private capPos = new THREE.Vector3(1.1, 0, 0)
  private capRot = new THREE.Euler(0.14, -0.35, -0.18)
  private capScale = 0.001
  private capExplode = 0
  private capSpinY = 0
  private capSpinX = 0
  private capVelY = 0
  private capVelX = 0

  // İmleç ve raycasting yardımcıları
  private ptrSmooth = new THREE.Vector2(0, 0)
  private ptrPrev = new THREE.Vector2(0, 0)
  private ptrSpeed = 0
  private ptrWorld = new THREE.Vector3(0, 0, 10)
  private pointerActive = 0
  private readonly raycaster = new THREE.Raycaster()
  private readonly pointerNdc = new THREE.Vector2()
  private readonly hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)
  private readonly hitPoint = new THREE.Vector3()
  private readonly tmpLocal = new THREE.Vector3()
  private readonly projWorld = new THREE.Vector3()
  private readonly projNdc = new THREE.Vector3()
  private readonly projCamDir = new THREE.Vector3()
  private readonly hotspotsOut: ProjectedHotspot[] = SITE_CONFIG.atlas.regions.map((r) => ({
    id: r.id,
    x: 0,
    y: 0,
    frontness: 1,
    opacity: 0,
  }))
  private onHotspots?: (pins: ReadonlyArray<ProjectedHotspot>) => void

  // Renk interpolasyonu (sıfır allocation)
  private readonly curAccent = new THREE.Color('#00E5FF')
  private readonly curSecondary = new THREE.Color('#FFB84D')
  private readonly targetAccent = new THREE.Color('#00E5FF')
  private readonly targetSecondary = new THREE.Color('#FFB84D')
  private readonly capAccent = new THREE.Color('#00E5FF')
  private readonly capSecondary = new THREE.Color('#2F6BFF')
  private readonly tmpColor = new THREE.Color()

  constructor(canvas: HTMLCanvasElement, onHotspots?: (pins: ReadonlyArray<ProjectedHotspot>) => void) {
    this.canvas = canvas
    this.onHotspots = onHotspots

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.NoToneMapping

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80)
    this.camera.position.set(0, 0, 6.4)

    // Kapsülün metalik titanyum ve optik cam kırılımları için prosedürel stüdyo IBL
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const roomEnv = new RoomEnvironment()
    this.envRT = pmrem.fromScene(roomEnv, 0.03)
    this.scene.environment = this.envRT.texture
    this.scene.environmentIntensity = 1.65
    roomEnv.dispose()
    pmrem.dispose()

    // Sinematik Keynote ışık kurgusu (kapsül ve cam yüzeyler için keskin rim ışık)
    const hemi = new THREE.HemisphereLight('#c8e6ff', '#090e1c', 0.72)
    this.scene.add(hemi)

    this.keyLight = new THREE.DirectionalLight('#f4f9ff', 2.8)
    this.keyLight.position.set(4.5, 5.5, 6.2)
    this.scene.add(this.keyLight)

    this.rimLight = new THREE.DirectionalLight('#00e5ff', 2.1)
    this.rimLight.position.set(-5.2, 2.4, -4.4)
    this.scene.add(this.rimLight)

    this.accentLight = new THREE.PointLight('#ffb84d', 1.8, 14, 1.5)
    this.accentLight.position.set(2.4, -2.2, 3.0)
    this.scene.add(this.accentLight)

    // 1. Active Theory Hydra atmosfer + derinlik kıvılcımları (2 draw call)
    this.atmosphere = createHydraAtmosphere()
    this.scene.add(this.atmosphere.fluidMesh)
    this.scene.add(this.atmosphere.dustPoints)

    // 2. 18.000 GPU GLSL anatomik 3D beyin + 380 akson yolu (4 draw call)
    this.cortexRig = createNeuralCortexRig()
    this.scene.add(this.cortexRig.root)

    // 3. CNC anodize titanyum + optik cam 3D kapsül (11 draw call)
    this.capsuleRig = buildBiotechCapsule()
    this.capsuleRig.root.visible = false
    this.scene.add(this.capsuleRig.root)

    // Post-processing EffectComposer (adaptif HDR Bloom + Chromatic Aberration + Film Greni)
    this.composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: 4,
    })
    this.composer.addPass(new RenderPass(this.scene, this.camera))

    this.bloomEffect = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: 0.8,
      luminanceSmoothing: 0.34,
      intensity: 0.48,
      radius: 0.54,
    })

    const chromaEffect = new ChromaticAberrationEffect({
      offset: this.chromaOffset,
      radialModulation: true,
      modulationOffset: 0.28,
    })

    this.noiseEffect = new NoiseEffect({
      blendFunction: BlendFunction.SOFT_LIGHT,
    })
    this.noiseEffect.blendMode.opacity.value = 0.028

    const toneMappingEffect = new ToneMappingEffect({
      mode: ToneMappingMode.ACES_FILMIC,
    })

    this.composer.addPass(
      new EffectPass(
        this.camera,
        this.bloomEffect,
        chromaEffect,
        this.noiseEffect,
        toneMappingEffect,
      ),
    )

    this.canvas.addEventListener('webglcontextlost', this.onContextLost, false)
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored, false)

    this.resize()
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(this.canvas)
  }

  private onContextLost = (e: Event) => {
    e.preventDefault()
    this.contextLost = true
  }

  private onContextRestored = () => {
    this.contextLost = false
    void this.compile()
  }

  async compile(): Promise<void> {
    if (this.disposed || this.contextLost) return
    try {
      await this.renderer.compileAsync(this.scene, this.camera)
    } catch {
      this.renderer.compile(this.scene, this.camera)
    }
  }

  /** Kullanıcı 3D beyni tutup sürüklediğinde yörünge eylemsizliği verir */
  orbitBrain(deltaX: number, deltaY: number) {
    this.userYawVel = THREE.MathUtils.clamp(this.userYawVel + deltaX * 0.032, -5.5, 5.5)
    this.userPitchVel = THREE.MathUtils.clamp(this.userPitchVel + deltaY * 0.024, -3.5, 3.5)
  }

  /** Ekrandaki tıklama noktasından 3D beyin üzerinde küresel sinaptik şok dalgası yayar */
  fireBrainShockAtNdc(ndcX?: number, ndcY?: number) {
    this.shockEnergy = 1.0

    if (typeof ndcX === 'number' && typeof ndcY === 'number') {
      this.atmosphere.triggerPulse(ndcX * 0.5 + 0.5, ndcY * 0.5 + 0.5)
      this.pointerNdc.set(ndcX, ndcY)
      this.raycaster.setFromCamera(this.pointerNdc, this.camera)
      this.hitPlane.constant = -this.cortexRig.root.position.z
      if (this.raycaster.ray.intersectPlane(this.hitPlane, this.hitPoint)) {
        this.tmpLocal.copy(this.hitPoint)
        this.cortexRig.root.worldToLocal(this.tmpLocal)
        if (this.tmpLocal.length() > 1.75) {
          this.tmpLocal.setLength(1.25)
        }
        this.cortexRig.triggerShockwave(this.tmpLocal)
        return
      }
    } else {
      this.atmosphere.triggerPulse(0.54, 0.5)
    }

    this.cortexRig.triggerShockwave()
  }

  /** Kullanıcı 3D kapsülü tutup çevirdiğinde jiroskopik savurma eylemsizliği verir */
  flingCapsule(deltaX: number, deltaY: number) {
    this.capVelY = THREE.MathUtils.clamp(this.capVelY + deltaX * 0.048, -9, 9)
    this.capVelX = THREE.MathUtils.clamp(this.capVelX + deltaY * 0.036, -6, 6)
  }

  private resize() {
    const rect = this.canvas.getBoundingClientRect()
    const w = Math.max(1, Math.floor(rect.width))
    const h = Math.max(1, Math.floor(rect.height))
    const isMobile = window.innerWidth < 768
    const maxDpr = isMobile ? 1.35 : 1.75
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr)

    this.width = w
    this.height = h
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
    this.composer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  render(timeSec: number, rawDt: number, state: CortexStageState) {
    if (this.disposed || this.contextLost) return

    const dt = Math.min(0.05, Math.max(0.001, rawDt))
    const activeTime = state.motionEnabled ? timeSec : 0
    const motionScale = state.motionEnabled ? 1 : 0
    const isNarrow = this.width < 960

    this.introAge = Math.min(2.5, this.introAge + dt)
    const introT = clamp01((this.introAge - 0.12) / 1.15)
    const introEase = 1 - Math.pow(1 - introT, 3)

    // Canlı Web Audio FFT enerjisi
    const audioLevel = soundEngine.sampleEnergy(dt)

    // Sahne karışım parametrelerini yumuşat
    this.curAtlas = THREE.MathUtils.damp(this.curAtlas, state.atlasBlend, 6, dt)
    this.curCapsule = THREE.MathUtils.damp(this.curCapsule, state.capsuleBlend, 6, dt)
    this.curManifesto = THREE.MathUtils.damp(this.curManifesto, state.manifestoBlend, 6.5, dt)
    this.curFinale = THREE.MathUtils.damp(this.curFinale, state.finaleBlend, 6, dt)
    this.curVel = THREE.MathUtils.damp(this.curVel, state.scrollVelocity, 8, dt)
    this.shockEnergy = THREE.MathUtils.damp(this.shockEnergy, 0, 2.8, dt)

    // İmleç hızı ve 3D dünya pozisyonu
    this.ptrSmooth.x = THREE.MathUtils.damp(this.ptrSmooth.x, state.pointerX, 10, dt)
    this.ptrSmooth.y = THREE.MathUtils.damp(this.ptrSmooth.y, state.pointerY, 10, dt)
    const dp = Math.hypot(this.ptrSmooth.x - this.ptrPrev.x, this.ptrSmooth.y - this.ptrPrev.y)
    this.ptrSpeed = THREE.MathUtils.damp(this.ptrSpeed, Math.min(1, (dp / dt) * 0.45), 9, dt)
    this.ptrPrev.copy(this.ptrSmooth)

    const hasMovedPtr = Math.abs(state.pointerX) > 0.001 || Math.abs(state.pointerY) > 0.001
    this.pointerActive = THREE.MathUtils.damp(this.pointerActive, hasMovedPtr ? 1 : 0, 5, dt)

    this.pointerNdc.set(this.ptrSmooth.x, this.ptrSmooth.y)
    this.raycaster.setFromCamera(this.pointerNdc, this.camera)
    this.hitPlane.constant = 0
    if (this.raycaster.ray.intersectPlane(this.hitPlane, this.hitPoint)) {
      this.ptrWorld.lerp(this.hitPoint, 1 - Math.exp(-16 * dt))
    }

    // Aktif renk paleti (Atlas bölgesi + Kapsül formülasyon profili)
    const regIdx = Math.max(0, Math.min(SITE_CONFIG.atlas.regions.length - 1, state.activeRegion))
    const region = SITE_CONFIG.atlas.regions[regIdx]
    const profile = PROFILE_MAP[state.capsuleProfile]

    this.targetAccent.set(region.accentHex)
    this.targetSecondary.set(region.secondaryHex)
    const capInfluence = this.curCapsule * (1 - this.curManifesto)
    this.tmpColor.set(profile.accentHex)
    this.targetAccent.lerp(this.tmpColor, capInfluence)

    const colorK = 1 - Math.exp(-5.5 * dt)
    this.curAccent.lerp(this.targetAccent, colorK)
    this.curSecondary.lerp(this.targetSecondary, colorK)
    this.capAccent.lerp(this.tmpColor, colorK)
    this.tmpColor.set(profile.secondaryHex)
    this.capSecondary.lerp(this.tmpColor, colorK)

    // Manifesto arası (Lusion kemik beyazı) yüzey ışığı — Finale'de hızla saf obsidyene iner
    const lightSurface = smoothstep(0.08, 0.65, clamp01(this.curManifesto) * clamp01(1 - this.curFinale * 1.85))

    // =========================================================================
    // 1. HYDRA ATMOSFER (3D Beyin / Kapsül'ün canlı ekran koordinatını izleyen odak ışığı)
    // =========================================================================
    this.camera.updateMatrixWorld()
    const useCapFocus = this.curCapsule * (1 - this.curManifesto) * (1 - this.curFinale) > 0.45
    const focusSrc = useCapFocus ? this.capPos : this.brainPos
    this.projNdc.copy(focusSrc).project(this.camera)
    const focalUvX = Number.isFinite(this.projNdc.x) ? clamp01(this.projNdc.x * 0.5 + 0.5) : 0.5
    const focalUvY = Number.isFinite(this.projNdc.y) ? clamp01(this.projNdc.y * 0.5 + 0.5) : 0.5

    this.atmosphere.update({
      timeSec: activeTime,
      dt,
      aspect: this.width / Math.max(1, this.height),
      lightSurface,
      focalUvX,
      focalUvY,
      pointerNdcX: this.ptrSmooth.x,
      pointerNdcY: this.ptrSmooth.y,
      scrollVelocity: this.curVel,
      audioLevel,
      accentColor: this.curAccent,
      motionEnabled: state.motionEnabled,
    })

    // =========================================================================
    // 2. 18.000 NÖRONLU ANATOMİK 3D BEYİN & KOZMİK HALKA MORPH
    // =========================================================================
    // Manifesto kemik beyazı sırasında beyin/halka tamamen temizlenir; Finale'de yeniden toplanır!
    const morphRaw = clamp01(this.curCapsule) * clamp01(1 - this.curFinale * 1.4)
    const morphToHalo = smoothstep(0.06, 0.84, morphRaw)
    const manifestoMask = clamp01(this.curManifesto) * clamp01(1 - this.curFinale * 1.55)
    const brainOpacityScale = 1 - smoothstep(0.02, 0.34, manifestoMask)

    // Kullanıcı sürükleme eylemsizliği
    this.userYawOffset += this.userYawVel * dt
    this.userPitchOffset = THREE.MathUtils.clamp(
      this.userPitchOffset + this.userPitchVel * dt,
      -0.65,
      0.65,
    )
    this.userYawVel *= Math.exp(-4.2 * dt)
    this.userPitchVel *= Math.exp(-4.8 * dt)
    // Atlas modunda bölgeye geçerken kullanıcı ofsetini yavaşça merkeze sönümle
    if (this.curAtlas > 0.35 && Math.abs(this.userYawVel) < 0.05) {
      this.userYawOffset *= Math.exp(-1.4 * dt)
      this.userPitchOffset *= Math.exp(-1.8 * dt)
    }

    // Hedef beyin pozisyonu:
    // Hero: masaüstünde sağ-orta, mobilde üst yarıda temiz silüet
    let targetBX = isNarrow ? 0 : 1.05
    let targetBY = isNarrow ? 0.92 : 0.04
    let targetScale = isNarrow ? 0.62 : 1.02

    // Atlas'a kaydırma (mobilde üst pencerede engelsiz ve ortalı görünür!)
    targetBX = THREE.MathUtils.lerp(targetBX, isNarrow ? 0 : -0.95, this.curAtlas)
    targetBY = THREE.MathUtils.lerp(targetBY, isNarrow ? 1.18 : 0.08, this.curAtlas)
    targetScale = THREE.MathUtils.lerp(targetScale, isNarrow ? 0.58 : 1.04, this.curAtlas)

    // Kapsül halka modunda kapsülü takip eden yörünge merkezi
    const capSideForHalo = isNarrow
      ? 0
      : 1.22 -
        smoothstep(0.22, 0.42, clamp01(state.capsuleProgress)) * 2.44 +
        smoothstep(0.6, 0.8, clamp01(state.capsuleProgress)) * 2.44
    targetBX = THREE.MathUtils.lerp(targetBX, capSideForHalo, morphToHalo)
    targetBY = THREE.MathUtils.lerp(targetBY, isNarrow ? 1.02 : 0.0, morphToHalo)
    targetScale = THREE.MathUtils.lerp(targetScale, isNarrow ? 0.68 : 0.96, morphToHalo)

    // Finale'de sağ-orta panoramik beyin dönüşü (mobilde üst yarıda sakin silüet)
    targetBX = THREE.MathUtils.lerp(targetBX, isNarrow ? 0 : 0.65, this.curFinale)
    targetBY = THREE.MathUtils.lerp(targetBY, isNarrow ? 0.95 : 0.05, this.curFinale)
    targetScale = THREE.MathUtils.lerp(targetScale, isNarrow ? 0.58 : 0.88, this.curFinale)

    // Açılış 3D derinlik süzülüşü + Manifesto sönümlemesi
    const finalBrainScale = Math.max(0.001, targetScale * (0.82 + introEase * 0.18) * brainOpacityScale)
    this.brainPos.x = THREE.MathUtils.damp(this.brainPos.x, targetBX, 5.5, dt)
    this.brainPos.y = THREE.MathUtils.damp(this.brainPos.y, targetBY, 5.5, dt)
    this.brainPos.z = THREE.MathUtils.damp(this.brainPos.z, (1 - introEase) * -2.2, 5.5, dt)
    this.brainScale = THREE.MathUtils.damp(this.brainScale, finalBrainScale, 6, dt)

    // Beyin yörünge açısı: Hero'da sakin otonom dönüş, Atlas'ta seçili loba kesin kilit!
    const autoYaw = activeTime * 0.18
    const atlasLock = this.curAtlas * (1 - this.curCapsule) * (1 - this.curFinale)
    const targetYaw =
      THREE.MathUtils.lerp(0.45 + autoYaw, region.cameraYaw, atlasLock) +
      this.userYawOffset +
      this.ptrSmooth.x * 0.22
    const targetPitch =
      THREE.MathUtils.lerp(0.12 + Math.sin(activeTime * 0.35) * 0.06, region.cameraPitch, atlasLock) +
      this.userPitchOffset -
      this.ptrSmooth.y * 0.16

    this.curYaw = THREE.MathUtils.damp(this.curYaw, targetYaw, 4.8, dt)
    this.curPitch = THREE.MathUtils.damp(this.curPitch, targetPitch, 4.8, dt)

    const targetCamZ = THREE.MathUtils.lerp(
      isNarrow ? 6.9 : 5.75,
      isNarrow ? region.cameraDist + 1.25 : region.cameraDist,
      atlasLock,
    )
    this.curCamZ = THREE.MathUtils.damp(this.curCamZ, targetCamZ + (1 - introEase) * 2.4, 4.6, dt)
    this.camera.position.set(this.ptrSmooth.x * 0.14, this.ptrSmooth.y * 0.1, this.curCamZ)
    this.camera.lookAt(0, 0, 0)

    this.cortexRig.root.visible = this.brainScale > 0.03
    if (this.cortexRig.root.visible) {
      this.cortexRig.root.position.copy(this.brainPos)
      this.cortexRig.root.rotation.set(this.curPitch, this.curYaw, 0)
      this.cortexRig.root.scale.setScalar(this.brainScale)
      this.cortexRig.root.updateMatrixWorld()

      this.cortexRig.update({
        timeSec: activeTime,
        dt,
        pointerWorld: this.ptrWorld,
        pointerActive: this.pointerActive * (1 - morphToHalo * 0.65),
        activeRegion: regIdx,
        focusMix: atlasLock,
        morphToHalo,
        stimulusRate: state.stimulusRate,
        audioLevel,
        motionScale,
        haloAccent: this.capAccent,
        haloSecondary: this.capSecondary,
        pixelRatio: this.renderer.getPixelRatio(),
      })
    }

    // =========================================================================
    // 3. 3D ANODİZE TİTANYUM + CAM KAPSÜL (Koyu Obsidyen Keynote Işığı)
    // =========================================================================
    // Her çarpanı ayrı ayrı [0,1] aralığına kilitle: Manifesto & Finale'de hayalet kapsül SIFIR!
    const capVis =
      clamp01(this.curCapsule) *
      clamp01(1 - this.curManifesto * 2.4) *
      clamp01(1 - this.curFinale * 2.8)

    if (capVis > 0.015) {
      const p = clamp01(state.capsuleProgress)
      // 3-vuruşlu editoryal koreografi: 01 sağda (+1.22), 02 solda patlamış CAD (-1.22), 03 sağda mühürlü (+1.22)
      const b12 = smoothstep(0.22, 0.42, p)
      const b23 = smoothstep(0.6, 0.8, p)
      const sideX = isNarrow ? 0 : 1.22 - b12 * 2.44 + b23 * 2.44

      // Patlatılmış CAD eğrisi: 02. durakta pürüzsüz açılır, 03'te geri mühürlenir
      const targetExplode = smoothstep(0.25, 0.44, p) * (1 - smoothstep(0.6, 0.78, p))

      this.capSpinY += this.capVelY * dt
      this.capSpinX = THREE.MathUtils.clamp(this.capSpinX + this.capVelX * dt, -0.75, 0.75)
      this.capVelY *= Math.exp(-3.4 * dt)
      this.capVelX *= Math.exp(-4.2 * dt)

      const baseCapScale = (isNarrow ? 0.62 : 0.9) * (1 - this.capExplode * 0.14)
      const targetCapScale = baseCapScale * smoothstep(0.05, 0.72, capVis)
      this.capPos.x = THREE.MathUtils.damp(this.capPos.x, sideX, 5.2, dt)
      this.capPos.y = THREE.MathUtils.damp(
        this.capPos.y,
        (isNarrow ? 1.05 : -0.02) + Math.sin(activeTime * 1.1) * 0.05,
        5.5,
        dt,
      )
      this.capPos.z = THREE.MathUtils.damp(this.capPos.z, 0.35, 5.5, dt)
      this.capScale = THREE.MathUtils.damp(this.capScale, targetCapScale, 6, dt)
      this.capExplode = THREE.MathUtils.damp(this.capExplode, targetExplode, 5.5, dt)

      const tRotY = -0.35 + activeTime * 0.24 + b12 * 1.2 + b23 * 1.1 + this.capSpinY + this.ptrSmooth.x * 0.22
      const tRotX = 0.14 + Math.sin(activeTime * 0.7) * 0.05 + this.capSpinX - this.ptrSmooth.y * 0.16
      const tRotZ = -0.18 + b12 * 0.36 - b23 * 0.32

      this.capRot.y = THREE.MathUtils.damp(this.capRot.y, tRotY, 6, dt)
      this.capRot.x = THREE.MathUtils.damp(this.capRot.x, tRotX, 6, dt)
      this.capRot.z = THREE.MathUtils.damp(this.capRot.z, tRotZ, 6, dt)

      this.capsuleRig.root.visible = this.capScale > 0.03
      if (this.capsuleRig.root.visible) {
        this.capsuleRig.root.position.copy(this.capPos)
        this.capsuleRig.root.rotation.copy(this.capRot)
        this.capsuleRig.root.scale.setScalar(this.capScale)
        this.capsuleRig.root.updateMatrixWorld()

        this.tmpLocal.copy(this.ptrWorld)
        this.capsuleRig.root.worldToLocal(this.tmpLocal)

        this.capsuleRig.update({
          dt,
          timeSec: activeTime,
          explode: this.capExplode,
          accentColor: this.capAccent,
          lightBlend: 0, // Her zaman keskin koyu obsidyen Keynote ışıklandırması!
          dosageDensity: profile.dosageDensity + audioLevel * 0.35,
          releaseSpeed: profile.releaseSpeed + audioLevel * 0.45,
          pointerLocal: this.tmpLocal,
          spinKick: Math.hypot(this.capVelX, this.capVelY) + audioLevel * 1.2,
        })
      }
    } else {
      this.capScale = THREE.MathUtils.damp(this.capScale, 0.001, 8, dt)
      this.capsuleRig.root.visible = false
    }

    // 5 Anatomik Lobun 3D -> 2D Ekran Projeksiyonu (Beyin üzerinde doğrudan tıklanabilir canlı pinler!)
    if (this.onHotspots) {
      // Pinler özellikle Atlas (tam parlak) ve masaüstü Hero (zarif) modunda görünür; Kapsül/Manifesto/Finale'de gizlenir
      const heroShow = isNarrow ? 0 : 0.72 * (1 - this.curAtlas)
      const atlasShow = this.curAtlas
      const pinBaseVis =
        Math.max(heroShow, atlasShow) *
        clamp01(1 - morphToHalo * 2.4) *
        clamp01(1 - this.curManifesto * 2.5) *
        clamp01(1 - this.curFinale * 2.5) *
        introEase

      const halfW = this.width * 0.5
      const halfH = this.height * 0.5

      for (let i = 0; i < SITE_CONFIG.atlas.regions.length; i++) {
        const fc = SITE_CONFIG.atlas.regions[i].focusCenter
        const out = this.hotspotsOut[i]
        if (pinBaseVis < 0.02 || !this.cortexRig.root.visible) {
          out.opacity = 0
          continue
        }
        this.projWorld.set(fc[0], fc[1], fc[2]).applyMatrix4(this.cortexRig.root.matrixWorld)
        this.projCamDir.copy(this.projWorld).sub(this.cortexRig.root.position)
        const front = clamp01((this.projCamDir.z / Math.max(0.5, this.brainScale) + 1.1) / 2.2)

        this.projNdc.copy(this.projWorld).project(this.camera)
        const inView =
          this.projNdc.z > -1 &&
          this.projNdc.z < 1 &&
          Math.abs(this.projNdc.x) < 0.96 &&
          Math.abs(this.projNdc.y) < 0.92

        out.x = (this.projNdc.x + 1) * halfW
        out.y = (-this.projNdc.y + 1) * halfH
        out.frontness = front
        out.opacity = inView ? pinBaseVis * (0.28 + front * 0.72) : 0
      }
      this.onHotspots(this.hotspotsOut)
    }

    // Stüdyo ışıklarını aktif tema rengine + kapsül üstünden akan zarif Keynote yansıma süpürmesine uyarla
    this.rimLight.color.copy(this.curAccent)
    this.accentLight.color.copy(this.curSecondary)
    const sweepAng = activeTime * 0.55
    this.keyLight.position.set(
      3.8 + Math.cos(sweepAng) * 2.2,
      5.2 + Math.sin(sweepAng * 0.7) * 0.8,
      6.0 + Math.sin(sweepAng) * 1.4,
    )

    // =========================================================================
    // 4. ACTIVE THEORY POST-PROCESSING (Rafine Optik Bloom + Kontrollü Prizma + Gren)
    // =========================================================================
    const darkFactor = 1 - lightSurface
    this.bloomEffect.intensity =
      darkFactor * (0.44 + this.shockEnergy * 0.42 + audioLevel * 0.34)

    const introKick = Math.max(0, 1 - introEase) * 0.45
    const prismEnergy = Math.min(
      0.0014,
      Math.min(0.0009, Math.abs(this.curVel) * 0.0004) +
        this.shockEnergy * 0.0011 +
        this.ptrSpeed * 0.0003 +
        audioLevel * 0.00045 +
        introKick * 0.0009,
    )

    this.chromaOffset.set(
      state.motionEnabled ? prismEnergy * darkFactor : 0,
      state.motionEnabled ? prismEnergy * 0.42 * darkFactor : 0,
    )
    this.noiseEffect.blendMode.opacity.value = darkFactor > 0.4 ? 0.024 : 0.01

    this.renderer.info.reset()
    this.composer.render(dt)
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.resizeObserver.disconnect()
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored)

    this.atmosphere.dispose()
    this.cortexRig.dispose()
    this.capsuleRig.dispose()

    this.scene.environment = null
    this.envRT.dispose()
    this.scene.clear()
    this.composer.dispose()
    this.renderer.dispose()
  }
}
