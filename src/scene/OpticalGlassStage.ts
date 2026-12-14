import * as THREE from 'three'
import {
  BlendFunction,
  BloomEffect,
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
import { buildBiotechCapsule } from './capsuleGeometry'
import type { BiotechCapsuleRig } from './capsuleGeometry'
import { createManifestoInkWordsRig } from './manifestoInkWordsRig'
import type { ManifestoInkWordsRig } from './manifestoInkWordsRig'
import { createNeuralCortexRig } from './neuralCortexRig'
import type { NeuralCortexRig } from './neuralCortexRig'
import type { FinaleSymbol } from './symbolPointClouds'
import { createSynapticConduitRig } from './synapticConduitRig'
import type { SynapticConduitRig } from './synapticConduitRig'
import { createSynapticPrologueRig } from './synapticPrologueRig'
import type { PrologueCameraMode, SynapticPrologueRig } from './synapticPrologueRig'
import { createTopographicField } from './topographicField'
import type { TopographicFieldRig } from './topographicField'
import { createUiDissolveRig } from './uiDissolveRig'
import type { UiDissolveRig } from './uiDissolveRig'

export type { PrologueCameraMode }
export type StageCameraPreset = 'editorial' | 'macro' | 'dorsal'

export interface StagePerfSnapshot {
  calls: number
  triangles: number
  lines: number
  points: number
  geometries: number
  textures: number
  programs: number
  dpr: number
}

export interface ProjectedHotspot {
  id: number
  x: number
  y: number
  frontness: number
  opacity: number
}

const TWO_PI = Math.PI * 2
function nearestAngle(from: number, to: number): number {
  let diff = (to - from) % TWO_PI
  if (diff > Math.PI) diff -= TWO_PI
  if (diff < -Math.PI) diff += TWO_PI
  return from + diff
}

export interface CortexStageState {
  /** 0: mikroskobik sinaptik aralık prologu, 0..1: akson tüneli kamera uçuşu, 1: normal Hero ve site */
  prologueProgress: number
  /** 0..1 imlecin mikroskobik sinaps aralığına yakınlık uyarımı */
  prologueExcitation: number
  /** Prolog koridor kamera açısı: 'fps' | 'wide' | 'orbit' */
  prologueCamera: PrologueCameraMode
  /** Ana sahne kamera ön ayarı: 'editorial' | 'macro' | 'dorsal' */
  cameraPreset: StageCameraPreset
  atlasBlend: number
  activeRegion: number
  stimulusRate: number
  /** 0..1 Özel Beyin -> Elips Yörünge -> Kapsül Doğuş Köprüsü */
  morphBridgeProgress: number
  capsuleBlend: number
  capsuleProgress: number
  capsuleProfile: CapsuleProfile['id']
  manifestoBlend: number
  manifestoProgress: number
  manifestoRow: number
  /** Beyaz bölüm sağ galeri DOM vitrininin canlı NDC konumu ve görünürlüğü */
  manifestoSlotNdcX: number
  manifestoSlotNdcY: number
  manifestoSlotVis: number
  finaleBlend: number
  /** Finale'de 20.000 beyin noktasının bürüneceği Igloo tarzı 3D sembol */
  finaleSymbol: FinaleSymbol
  pointerX: number
  pointerY: number
  motionEnabled: boolean
}

const PROFILE_MAP: Record<CapsuleProfile['id'], CapsuleProfile> = {
  gamma: SITE_CONFIG.capsule.profiles[0],
  theta: SITE_CONFIG.capsule.profiles[1],
  delta: SITE_CONFIG.capsule.profiles[2],
}

const MANIFESTO_FILAMENTS = ['#6B9E85', '#B8955E', '#5B8F8D', '#809C84'] as const

// 5 kortikal lobun her biri için özel sinematik kamera açısı (düşük açı, yüksek üç-çeyrek, üst kesit, makro, sub-oksipital)
const ATLAS_CAM_ANGLES: ReadonlyArray<{ x: number; y: number; fov: number; roll: number }> = [
  { x: 0.22, y: -0.22, fov: 35.5, roll: 0.012 },
  { x: -0.34, y: 0.56, fov: 34.5, roll: -0.014 },
  { x: 0.04, y: 0.96, fov: 36.0, roll: 0.0 },
  { x: 0.34, y: -0.26, fov: 33.5, roll: 0.016 },
  { x: -0.18, y: -0.68, fov: 34.5, roll: -0.012 },
]

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0
  return Math.max(0, Math.min(1, v))
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

/**
 * %100 Saf Kod, Sessiz Lüks WebGL2 3D Sahnesi (OFF+BRAND × Buy a Neuron × Lusion):
 * - Nöro-topografik kontur alanı (mat karbon #0E1012 <-> sıcak galeri kağıdı #F2F1EC)
 * - 20.000 platin-grafit nöronlu 3D anatomik beyin + seçili lobda #D2FF00 Volt odak
 * - CNC anodize karbon-titanyum + optik cam 3D kapsül (3 katmanlı CAD açılımı)
 * - Sıfır ses efekti, sıfır tıklama dalgalanması, sıfır kromatik bulanıklık (~16 draw call <= 100)
 */
export class OpticalGlassStage {
  private readonly canvas: HTMLCanvasElement
  private readonly renderer: THREE.WebGLRenderer
  private readonly composer: EffectComposer
  private readonly scene: THREE.Scene
  private readonly camera: THREE.PerspectiveCamera
  private readonly envRT: THREE.WebGLRenderTarget

  private readonly bloomEffect: BloomEffect
  private readonly noiseEffect: NoiseEffect

  private readonly keyLight: THREE.DirectionalLight
  private readonly rimLight: THREE.DirectionalLight
  private readonly accentLight: THREE.PointLight

  private readonly topoField: TopographicFieldRig
  private readonly cortexRig: NeuralCortexRig
  private readonly capsuleRig: BiotechCapsuleRig
  private readonly conduitRig: SynapticConduitRig
  private readonly prologueRig: SynapticPrologueRig
  private readonly uiDissolveRig: UiDissolveRig
  private readonly manifestoInkRig: ManifestoInkWordsRig

  private readonly resizeObserver: ResizeObserver
  private width = 0
  private height = 0
  private lastDpr = 1
  private pendingResize = false
  private readonly isMobileDevice: boolean
  private contextLost = false
  private disposed = false

  private curAtlas = 0
  private curMorphBridge = 0
  private curCapsule = 0
  private curManifesto = 0
  private curManifestoProg = 0
  private curFinale = 0
  private introAge = 0

  private userYawOffset = 0
  private userPitchOffset = 0
  private userYawVel = 0
  private userPitchVel = 0
  private idleYaw = 0.45
  private curYaw = 0.45
  private curPitch = 0.08
  private curCamZ = 6.2
  private lastCamFov = 38
  private curCamRoll = 0
  private camInitialized = false
  private readonly curCamPos = new THREE.Vector3(0, 0.18, 39.2)
  private readonly curCamLook = new THREE.Vector3(0, 0.14, 35.0)
  private readonly targetCamPos = new THREE.Vector3()
  private readonly targetCamLook = new THREE.Vector3()
  private readonly tmpPrologueCam = new THREE.Vector3()
  private readonly tmpPrologueLook = new THREE.Vector3()
  private brainPos = new THREE.Vector3(1.05, 0, 0)
  private brainScale = 1.0

  private capPos = new THREE.Vector3(1.15, 0, 0)
  private capRot = new THREE.Euler(0.14, -0.35, -0.18)
  private capScale = 0.001
  private capBirth = 0
  private capExit = 0
  private capExplode = 0
  private capAutoSpinY = 0
  private capSpinY = 0
  private capSpinX = 0
  private capVelY = 0
  private capVelX = 0
  private readonly curAccent = new THREE.Color('#89B8A0')
  private readonly targetAccent = new THREE.Color('#89B8A0')
  private readonly tmpCapColor = new THREE.Color('#89B8A0')

  private curPrologueP = 0
  private walkPhase = 0
  private curWalkSpeed = 0
  private ptrSmooth = new THREE.Vector2(0, 0)
  private ptrWorld = new THREE.Vector3(0, 0, 10)
  private pointerActive = 0
  private readonly raycaster = new THREE.Raycaster()
  private readonly pointerNdc = new THREE.Vector2()
  private readonly hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)
  private readonly hitPoint = new THREE.Vector3()
  private readonly tmpLocal = new THREE.Vector3()
  private readonly tmpConduitTip = new THREE.Vector3()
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
    this.renderer.info.autoReset = false

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80)
    this.camera.position.set(0, 0, 6.4)
    this.camera.lookAt(0, 0, 0)
    this.camera.updateMatrixWorld()

    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const roomEnv = new RoomEnvironment()
    this.envRT = pmrem.fromScene(roomEnv, 0.03)
    this.scene.environment = this.envRT.texture
    this.scene.environmentIntensity = 1.55
    roomEnv.dispose()
    pmrem.dispose()

    // Rafine editoryal stüdyo ışığı (platin gümüş ana ışık + ince #D2FF00 rim)
    const hemi = new THREE.HemisphereLight('#e8ecef', '#101214', 0.78)
    this.scene.add(hemi)

    this.keyLight = new THREE.DirectionalLight('#f8faf9', 2.75)
    this.keyLight.position.set(4.5, 5.5, 6.2)
    this.scene.add(this.keyLight)

    this.rimLight = new THREE.DirectionalLight('#89b8a0', 1.25)
    this.rimLight.position.set(-5.2, 2.4, -4.4)
    this.scene.add(this.rimLight)

    this.accentLight = new THREE.PointLight('#e5eae6', 1.35, 14, 1.5)
    this.accentLight.position.set(2.4, -2.2, 3.0)
    this.scene.add(this.accentLight)

    // 1. Nöro-topografik kontur alanı (2 draw call)
    this.topoField = createTopographicField()
    this.scene.add(this.topoField.fieldMesh)
    this.scene.add(this.topoField.dustPoints)

    // 2. 20.000 platin-grafit nöronlu 3D anatomik beyin (4 draw call)
    this.cortexRig = createNeuralCortexRig()
    this.scene.add(this.cortexRig.root)

    // 3. CNC anodize karbon-titanyum + optik cam 3D kapsül (11 draw call)
    this.capsuleRig = buildBiotechCapsule()
    this.capsuleRig.root.visible = false
    this.scene.add(this.capsuleRig.root)

    // 4. Lusion tarzı beyaz sayfa kaydırmalı 3D sinaptik optik şerit (2 draw call)
    this.conduitRig = createSynapticConduitRig()
    this.scene.add(this.conduitRig.root)

    // 5. Awwwards SOTD Sinematik Prolog: 4 Perdeli Sinaps -> Molekül -> Korteks -> 3D Beyin
    this.prologueRig = createSynapticPrologueRig()
    this.scene.add(this.prologueRig.root)

    // 6. Atlas buton/kart şablonundan kopup Kepler eksenine akan parçacık çözünmesi (1 draw call, köprü dışı 0)
    this.uiDissolveRig = createUiDissolveRig()
    this.scene.add(this.uiDissolveRig.root)

    // 7. Beyaz sayfada kaybolmayan noktalar -> '250 mg / 6 SAAT / BDNF / ISO' 3D mürekkep-nokta tipografi (1 draw call)
    this.manifestoInkRig = createManifestoInkWordsRig()
    this.scene.add(this.manifestoInkRig.root)

    // iOS Safari / Mobil WebGL2 kararlılığı:
    // Mobilde UnsignedByteType FBO + hafif Kawase Bloom kullanarak Apple Metal VRAM taşmasını ve
    // FP16 mipmap NaN kaynaklı anlık siyah ekran riskini sıfırlıyoruz (masaüstünde tam HalfFloat + 4x MSAA).
    this.isMobileDevice =
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 ||
        /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

    this.composer = new EffectComposer(this.renderer, {
      frameBufferType: this.isMobileDevice ? THREE.UnsignedByteType : THREE.HalfFloatType,
      multisampling: this.isMobileDevice ? 0 : 4,
    })
    this.composer.addPass(new RenderPass(this.scene, this.camera))

    this.bloomEffect = new BloomEffect({
      mipmapBlur: !this.isMobileDevice,
      resolutionScale: this.isMobileDevice ? 0.35 : 0.5,
      luminanceThreshold: 0.86,
      luminanceSmoothing: 0.34,
      intensity: 0.34,
      radius: 0.48,
    })

    this.noiseEffect = new NoiseEffect({
      blendFunction: BlendFunction.SOFT_LIGHT,
    })
    this.noiseEffect.blendMode.opacity.value = 0.018

    const toneMappingEffect = new ToneMappingEffect({
      mode: ToneMappingMode.ACES_FILMIC,
    })

    this.composer.addPass(
      new EffectPass(this.camera, this.bloomEffect, this.noiseEffect, toneMappingEffect),
    )

    this.canvas.addEventListener('webglcontextlost', this.onContextLost, false)
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored, false)

    this.applyResize()
    // ResizeObserver içinde doğrudan setSize çağırmak iOS Safari'de çizim tamponunu anlık siyaha siler;
    // bunun yerine bayrak işaretleyip tam render() başında, çizimden hemen önce uyguluyoruz!
    this.resizeObserver = new ResizeObserver(() => {
      this.pendingResize = true
    })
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
    // Gizli başlayan tüm rig'leri (kapsül, şerit, BBB geçidi, mürekkep) geçici olarak açıp
    // Apple Metal shader hatlarının tamamını açılışta ön-derle -> kaydırırken takılma/siyah kare SIFIR!
    const savedVis: Array<{ obj: THREE.Object3D; vis: boolean }> = []
    this.scene.traverse((obj) => {
      if (!obj.visible) {
        savedVis.push({ obj, vis: false })
        obj.visible = true
      }
    })
    try {
      await this.renderer.compileAsync(this.scene, this.camera)
    } catch {
      this.renderer.compile(this.scene, this.camera)
    } finally {
      for (let i = 0; i < savedVis.length; i++) {
        savedVis[i].obj.visible = savedVis[i].vis
      }
    }
  }

  orbitBrain(deltaX: number, deltaY: number) {
    this.userYawVel = THREE.MathUtils.clamp(this.userYawVel + deltaX * 0.011, -1.6, 1.6)
    this.userPitchVel = THREE.MathUtils.clamp(this.userPitchVel + deltaY * 0.009, -1.1, 1.1)
  }

  flingCapsule(deltaX: number, deltaY: number) {
    this.capVelY = THREE.MathUtils.clamp(this.capVelY + deltaX * 0.014, -2.0, 2.0)
    this.capVelX = THREE.MathUtils.clamp(this.capVelX + deltaY * 0.01, -1.5, 1.5)
  }

  /**
   * Sonsuz döngüde Finale -> Hero geçişinde siyah perde kullanmadan,
   * 3D beynin pozisyon/açı/ölçeğini HİÇ BOZMADAN ara sahne ağırlıklarını sıfırlar!
   */
  snapLoopToHero() {
    this.curAtlas = 0
    this.curMorphBridge = 0
    this.curCapsule = 0
    this.curManifesto = 0
    this.curManifestoProg = 0
    this.curFinale = 0
    this.capScale = 0.001
    this.capBirth = 0
    this.capExit = 0
    this.capsuleRig.root.visible = false
    this.conduitRig.root.visible = false
    this.uiDissolveRig.root.visible = false
    this.manifestoInkRig.root.visible = false
  }

  /** Üst menüden uzak sekmeye atlarken ara sahneleri bir anlığına göstermeden hedef sahneye anında senkronlar */
  snapToState(state: CortexStageState) {
    this.curAtlas = clamp01(state.atlasBlend)
    this.curMorphBridge = clamp01(state.morphBridgeProgress)
    this.curCapsule = clamp01(state.capsuleBlend)
    this.curManifesto = clamp01(state.manifestoBlend)
    this.curManifestoProg = clamp01(state.manifestoProgress)
    this.curFinale = clamp01(state.finaleBlend)
    const isNarrow = this.width < 1024
    const manifestoClean = clamp01(this.curManifesto) * clamp01(1 - this.curFinale * 1.75)
    const capEntry = Math.max(smoothstep(0.32, 0.88, this.curMorphBridge), this.curCapsule)
    const capExitT = Math.max(
      smoothstep(isNarrow ? 0.0 : 0.08, isNarrow ? 0.24 : 0.48, manifestoClean),
      smoothstep(0.0, 0.24, this.curFinale),
    )
    const p = clamp01(state.capsuleProgress)
    this.capBirth = capEntry
    this.capExit = capExitT
    this.capExplode =
      smoothstep(0.25, 0.44, p) *
      (1 - smoothstep(0.6, 0.78, p)) *
      clamp01(this.curCapsule) *
      (1 - capExitT)
    if (capEntry < 0.024 || capExitT > 0.985) {
      this.capScale = 0.001
      this.capsuleRig.root.visible = false
    }
    if (manifestoClean < 0.05) {
      this.conduitRig.root.visible = false
      this.manifestoInkRig.root.visible = false
    }
    this.camInitialized = false
  }

  getPerfSnapshot(): StagePerfSnapshot {
    const info = this.renderer.info
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      lines: info.render.lines,
      points: info.render.points,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs ? info.programs.length : 0,
      dpr: this.renderer.getPixelRatio(),
    }
  }

  private applyResize() {
    this.pendingResize = false
    const rect = this.canvas.getBoundingClientRect()
    const w = Math.max(1, Math.floor(rect.width))
    const h = Math.max(1, Math.floor(rect.height))
    const isMobile = window.innerWidth < 768
    const maxDpr = isMobile ? 1.35 : 1.75
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr)

    if (w === this.width && h === this.height && dpr === this.lastDpr) return
    // iPhone Safari alt adres çubuğu açılıp kapanırken yalnızca dikey yükseklik ~60-110px oynar;
    // bu sırada FBO yeniden ayırmayı atlayarak siyah kare sıçramasını tamamen önle!
    if (
      this.isMobileDevice &&
      this.width > 0 &&
      w === this.width &&
      Math.abs(h - this.height) < 130 &&
      dpr === this.lastDpr
    ) {
      return
    }

    this.width = w
    this.height = h
    this.lastDpr = dpr
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
    this.composer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  render(timeSec: number, rawDt: number, state: CortexStageState) {
    if (this.disposed || this.contextLost || document.hidden) return
    if (this.pendingResize) this.applyResize()

    const dt = Math.min(0.05, Math.max(0.001, rawDt))
    const activeTime = state.motionEnabled ? timeSec : 0
    const motionScale = state.motionEnabled ? 1 : 0
    // Tailwind `lg:` kırılımıyla (1024px) birebir eşleştirildi -> 960–1023px ölü bölgesi SIFIR!
    const isNarrow = this.width < 1024

    this.introAge = Math.min(2.5, this.introAge + dt)
    const introT = clamp01((this.introAge - 0.1) / 1.1)
    const introEase = 1 - Math.pow(1 - introT, 3)

    this.curAtlas = THREE.MathUtils.damp(this.curAtlas, state.atlasBlend, 6, dt)
    this.curMorphBridge = THREE.MathUtils.damp(this.curMorphBridge, state.morphBridgeProgress, 6, dt)
    this.curCapsule = THREE.MathUtils.damp(this.curCapsule, state.capsuleBlend, 6, dt)
    this.curManifesto = THREE.MathUtils.damp(this.curManifesto, state.manifestoBlend, 5.5, dt)
    this.curManifestoProg = THREE.MathUtils.damp(this.curManifestoProg, state.manifestoProgress, 5.2, dt)
    this.curFinale = THREE.MathUtils.damp(this.curFinale, state.finaleBlend, 6, dt)

    this.ptrSmooth.x = THREE.MathUtils.damp(this.ptrSmooth.x, state.pointerX, 9, dt)
    this.ptrSmooth.y = THREE.MathUtils.damp(this.ptrSmooth.y, state.pointerY, 9, dt)
    const hasMovedPtr = Math.abs(state.pointerX) > 0.001 || Math.abs(state.pointerY) > 0.001
    this.pointerActive = THREE.MathUtils.damp(this.pointerActive, hasMovedPtr ? 1 : 0, 5, dt)

    const regIdx = Math.max(0, Math.min(SITE_CONFIG.atlas.regions.length - 1, state.activeRegion))
    const region = SITE_CONFIG.atlas.regions[regIdx]
    const profile = PROFILE_MAP[state.capsuleProfile]

    // Aktif lob, kapsül profili ve Manifesto ilke rengini pürüzsüz harmanla (Finale'de tekrar #D2FF00 -> Hero ile 1:1!)
    const manifestoRowIdx = Math.max(0, Math.min(MANIFESTO_FILAMENTS.length - 1, state.manifestoRow))
    const colorBlendAtlas = this.curAtlas * (1 - this.curCapsule)
    const colorBlendCapsule = Math.max(this.curMorphBridge * 0.65, this.curCapsule) * (1 - this.curFinale)
    const colorBlendManifesto = clamp01(this.curManifesto) * clamp01(1 - this.curFinale * 1.75)
    this.targetAccent.set('#89B8A0')
    this.tmpCapColor.set(region.accentHex)
    this.targetAccent.lerp(this.tmpCapColor, clamp01(colorBlendAtlas))
    this.tmpCapColor.set(profile.accentHex)
    this.targetAccent.lerp(this.tmpCapColor, clamp01(colorBlendCapsule))
    this.tmpCapColor.set(MANIFESTO_FILAMENTS[manifestoRowIdx])
    this.targetAccent.lerp(this.tmpCapColor, clamp01(colorBlendManifesto * 0.85))
    if (this.curFinale > 0.25 && state.finaleSymbol !== 'brain') {
      const symHex =
        state.finaleSymbol === 'x'
          ? '#DCE2E6'
          : state.finaleSymbol === 'instagram'
            ? '#D4AE74'
            : '#89B8A0'
      this.tmpCapColor.set(symHex)
      this.targetAccent.lerp(this.tmpCapColor, smoothstep(0.25, 0.8, this.curFinale))
    }
    this.curAccent.lerp(this.targetAccent, 1 - Math.exp(-5.5 * dt))

    // Birinci şahıs (FPS) beyin dokusu yürüyüşü: ani atlama/yeniden başlatmada anında hizalanır, yürürken ağırlıklı ataletle akar
    const rawPrologueP = clamp01(state.prologueProgress)
    const prevPrologueP = this.curPrologueP
    if (Math.abs(rawPrologueP - this.curPrologueP) > 0.45) {
      this.curPrologueP = rawPrologueP
      this.curWalkSpeed = 0
      this.camInitialized = false
    } else {
      this.curPrologueP = THREE.MathUtils.damp(this.curPrologueP, rawPrologueP, 6.2, dt)
    }
    const deltaWalk = Math.abs(this.curPrologueP - prevPrologueP)
    this.walkPhase += deltaWalk * 16.0
    const instWalkSpeed = Math.min(1, (deltaWalk / Math.max(0.001, dt)) * 4.2)
    this.curWalkSpeed = THREE.MathUtils.damp(this.curWalkSpeed, instWalkSpeed, 6.0, dt)

    const prologueP = this.curPrologueP
    const inPrologue = prologueP < 0.996
    const atlasLock = this.curAtlas * (1 - Math.max(this.curMorphBridge, this.curCapsule)) * (1 - this.curFinale)
    const capsuleActive = this.curCapsule * (1 - this.curManifesto) * (1 - this.curFinale)
    const bridgeWave = Math.sin(clamp01(this.curMorphBridge) * Math.PI) * (1 - this.curCapsule)
    const heroBaseCamZ = isNarrow ? 6.9 : 5.75
    const targetCamZ = THREE.MathUtils.lerp(
      heroBaseCamZ,
      isNarrow ? region.cameraDist + 1.2 : region.cameraDist,
      atlasLock,
    )
    this.curCamZ = THREE.MathUtils.damp(this.curCamZ, targetCamZ + (1 - introEase) * 0.6, 4.6, dt)

    let desiredFov = 38
    let desiredRoll = 0

    if (inPrologue) {
      const { fov, rollZ } = this.prologueRig.sampleCamera(
        prologueP,
        this.ptrSmooth.x,
        this.ptrSmooth.y,
        heroBaseCamZ,
        isNarrow,
        activeTime,
        this.walkPhase,
        this.curWalkSpeed,
        state.prologueCamera,
        this.tmpPrologueCam,
        this.tmpPrologueLook,
      )
      this.targetCamPos.copy(this.tmpPrologueCam)
      this.targetCamLook.copy(this.tmpPrologueLook)
      desiredFov = fov
      desiredRoll = rollZ
      if (!this.camInitialized) {
        this.curCamPos.copy(this.targetCamPos)
        this.curCamLook.copy(this.targetCamLook)
        this.curCamRoll = desiredRoll
        this.lastCamFov = desiredFov
        this.camera.fov = desiredFov
        this.camera.updateProjectionMatrix()
        this.camInitialized = true
      } else {
        // Kamera açısı geçişlerinde (FPS <-> Geniş <-> Yörünge) pürüzsüz Steadicam süzülmesi
        this.curCamPos.x = THREE.MathUtils.damp(this.curCamPos.x, this.targetCamPos.x, 7.2, dt)
        this.curCamPos.y = THREE.MathUtils.damp(this.curCamPos.y, this.targetCamPos.y, 7.2, dt)
        this.curCamPos.z = THREE.MathUtils.damp(this.curCamPos.z, this.targetCamPos.z, 7.2, dt)
        this.curCamLook.x = THREE.MathUtils.damp(this.curCamLook.x, this.targetCamLook.x, 7.8, dt)
        this.curCamLook.y = THREE.MathUtils.damp(this.curCamLook.y, this.targetCamLook.y, 7.8, dt)
        this.curCamLook.z = THREE.MathUtils.damp(this.curCamLook.z, this.targetCamLook.z, 7.8, dt)
        this.curCamRoll = THREE.MathUtils.damp(this.curCamRoll, desiredRoll, 6.5, dt)
      }
    } else {
      // ÇOKLU PERDE SİNEMATİK KAMERA KOREOGRAFİSİ + KULLANICI AÇI ÖN AYARLARI
      const atlasAngle = ATLAS_CAM_ANGLES[regIdx] ?? ATLAS_CAM_ANGLES[0]
      const capP = clamp01(state.capsuleProgress)
      const capBeat12 = smoothstep(0.22, 0.44, capP)
      const capBeat23 = smoothstep(0.6, 0.82, capP)
      // Kapsül 3 perde reklam kamera açıları: alt mimari açı -> üst makro çekirdek -> telefoto profil
      const capCamY =
        THREE.MathUtils.lerp(-0.48, 0.56, capBeat12) * (1 - capBeat23) + 0.06 * capBeat23
      const capCamZOffset =
        THREE.MathUtils.lerp(-0.22, -0.78, capBeat12) * (1 - capBeat23) - 0.08 * capBeat23
      const capFov =
        THREE.MathUtils.lerp(36.0, 33.5, capBeat12) * (1 - capBeat23) + 32.5 * capBeat23
      const capRoll =
        THREE.MathUtils.lerp(0.018, -0.024, capBeat12) * (1 - capBeat23)

      const manifestoActive = clamp01(this.curManifesto) * clamp01(1 - this.curFinale * 1.65)
      const angleScale = isNarrow ? 0.42 : 1.0

      let camX = this.ptrSmooth.x * 0.14
      let camY = this.ptrSmooth.y * 0.09 + 0.04
      let camZ = this.curCamZ
      let lookX = 0
      let lookY = 0
      let lookZ = 0

      // Perde 2: Her kortikal lobun kendine özgü kamera yükselmesi ve lensi
      camX += atlasAngle.x * atlasLock * angleScale
      camY += atlasAngle.y * atlasLock * angleScale
      desiredFov = THREE.MathUtils.lerp(38, atlasAngle.fov, atlasLock)
      desiredRoll += atlasAngle.roll * atlasLock * angleScale

      // Köprü: 3D Kepler galaksisini saran geniş anamorfik yükseliş
      camY += bridgeWave * 0.62 * angleScale
      desiredFov += bridgeWave * 4.5

      // Perde 3: Kapsül 3-aşamalı ürün reklam açıları
      camY = THREE.MathUtils.lerp(camY, capCamY * angleScale + this.ptrSmooth.y * 0.08, capsuleActive)
      camZ += capCamZOffset * capsuleActive * (isNarrow ? 0.55 : 1.0)
      desiredFov = THREE.MathUtils.lerp(desiredFov, capFov, capsuleActive)
      desiredRoll = THREE.MathUtils.lerp(desiredRoll, capRoll * angleScale, capsuleActive)

      // Perde 4: Beyaz galeri bölümünde hafif paralaks nefes alışı
      camY = THREE.MathUtils.lerp(
        camY,
        (-0.14 + this.curManifestoProg * 0.3) * angleScale + this.ptrSmooth.y * 0.07,
        manifestoActive,
      )
      desiredFov = THREE.MathUtils.lerp(desiredFov, 39.5, manifestoActive)

      // Kullanıcı seçilebilir ekstra kamera açıları (Atlas ve Kapsül bölümlerinde aktif, Finale'de nötr!)
      const presetAuthority =
        Math.max(atlasLock, capsuleActive) * clamp01(1 - manifestoActive * 1.5) * clamp01(1 - this.curFinale * 1.8)
      if (presetAuthority > 0.01 && state.cameraPreset !== 'editorial') {
        const subjectPos = capsuleActive > atlasLock ? this.capPos : this.brainPos
        if (state.cameraPreset === 'macro') {
          // Telefoto makro yakınlaştırma: nöron kıvrımlarına veya DNA çekirdeğine yakın optik odak
          camZ -= (isNarrow ? 0.58 : 1.18) * presetAuthority
          camX = THREE.MathUtils.lerp(camX, subjectPos.x * 0.42, presetAuthority)
          camY = THREE.MathUtils.lerp(
            camY,
            isNarrow ? subjectPos.y * 0.25 : subjectPos.y * 0.45 + 0.08,
            presetAuthority,
          )
          lookX = THREE.MathUtils.lerp(lookX, subjectPos.x * 0.34, presetAuthority)
          lookY = THREE.MathUtils.lerp(
            lookY,
            isNarrow ? subjectPos.y * 0.14 : subjectPos.y * 0.34,
            presetAuthority,
          )
          desiredFov = THREE.MathUtils.lerp(desiredFov, isNarrow ? 33.5 : 30.5, presetAuthority)
        } else if (state.cameraPreset === 'dorsal') {
          if (capsuleActive > atlasLock) {
            // Kapsülde Apple Keynote dramatik alt-açı (mobilde üst vitrinden asla taşmaz)
            camY = THREE.MathUtils.lerp(camY, isNarrow ? -0.32 : -1.42, presetAuthority)
            camZ -= (isNarrow ? 0.24 : 0.65) * presetAuthority
            lookY = THREE.MathUtils.lerp(lookY, isNarrow ? 0.28 : 0.14, presetAuthority)
            desiredFov = THREE.MathUtils.lerp(desiredFov, 35.0, presetAuthority)
            desiredRoll = THREE.MathUtils.lerp(desiredRoll, 0.03 * angleScale, presetAuthority)
          } else {
            // Beyin atlasında cerrahi üst kesit (elevated dorsal neuro-navigation crane)
            camY = THREE.MathUtils.lerp(camY, isNarrow ? 1.72 : 2.08, presetAuthority)
            camZ -= (isNarrow ? 0.25 : 0.52) * presetAuthority
            lookX = THREE.MathUtils.lerp(lookX, subjectPos.x * 0.22, presetAuthority)
            lookY = THREE.MathUtils.lerp(lookY, isNarrow ? 0.24 : -0.18, presetAuthority)
            desiredFov = THREE.MathUtils.lerp(desiredFov, 35.5, presetAuthority)
          }
        }
      }

      // Perde 5 (Finale): ?, X ve Instagram nokta heykelleri tam karşıdan bozulmasız okunur
      const fin = smoothstep(0.15, 0.82, this.curFinale)
      camX = THREE.MathUtils.lerp(camX, this.ptrSmooth.x * 0.12, fin)
      camY = THREE.MathUtils.lerp(camY, this.ptrSmooth.y * 0.08, fin)
      camZ = THREE.MathUtils.lerp(camZ, isNarrow ? 6.9 : 5.85, fin)
      lookX = THREE.MathUtils.lerp(lookX, 0, fin)
      lookY = THREE.MathUtils.lerp(lookY, 0, fin)
      desiredFov = THREE.MathUtils.lerp(desiredFov, 38, fin)
      desiredRoll = THREE.MathUtils.lerp(desiredRoll, 0, fin)

      this.targetCamPos.set(camX, camY, camZ)
      this.targetCamLook.set(lookX, lookY, lookZ)
      if (!this.camInitialized) {
        this.curCamPos.copy(this.targetCamPos)
        this.curCamLook.copy(this.targetCamLook)
        this.curCamRoll = desiredRoll
        this.camInitialized = true
      } else {
        this.curCamPos.x = THREE.MathUtils.damp(this.curCamPos.x, this.targetCamPos.x, 4.4, dt)
        this.curCamPos.y = THREE.MathUtils.damp(this.curCamPos.y, this.targetCamPos.y, 4.4, dt)
        this.curCamPos.z = THREE.MathUtils.damp(this.curCamPos.z, this.targetCamPos.z, 4.4, dt)
        this.curCamLook.x = THREE.MathUtils.damp(this.curCamLook.x, this.targetCamLook.x, 4.8, dt)
        this.curCamLook.y = THREE.MathUtils.damp(this.curCamLook.y, this.targetCamLook.y, 4.8, dt)
        this.curCamLook.z = THREE.MathUtils.damp(this.curCamLook.z, this.targetCamLook.z, 4.8, dt)
        this.curCamRoll = THREE.MathUtils.damp(this.curCamRoll, desiredRoll, 4.5, dt)
      }
    }

    const nextFov = THREE.MathUtils.damp(this.lastCamFov, desiredFov, inPrologue ? 6.5 : 4.2, dt)
    if (Math.abs(nextFov - this.lastCamFov) > 0.015) {
      this.camera.fov = nextFov
      this.lastCamFov = nextFov
      this.camera.updateProjectionMatrix()
    }
    this.camera.position.copy(this.curCamPos)
    this.camera.up.set(-Math.sin(this.curCamRoll), Math.cos(this.curCamRoll), 0)
    this.camera.lookAt(this.curCamLook)
    this.camera.updateMatrixWorld()

    this.prologueRig.update({
      timeSec: activeTime,
      dt,
      progress: prologueP,
      excitation: state.prologueExcitation,
      walkSpeed: this.curWalkSpeed,
      pointerX: this.ptrSmooth.x,
      pointerY: this.ptrSmooth.y,
      pixelRatio: this.renderer.getPixelRatio(),
      motionScale,
    })

    this.pointerNdc.set(this.ptrSmooth.x, this.ptrSmooth.y)
    this.raycaster.setFromCamera(this.pointerNdc, this.camera)
    this.hitPlane.constant = 0
    if (this.raycaster.ray.intersectPlane(this.hitPlane, this.hitPoint)) {
      this.ptrWorld.lerp(this.hitPoint, 1 - Math.exp(-14 * dt))
    }

    // Beyaz bölüme (Galeri Kağıdı) geçişi kapsülün sakin derinlik çözünmesinden hemen sonra başlar
    const manifestoClean = clamp01(this.curManifesto) * clamp01(1 - this.curFinale * 1.75)
    const lightSurface = smoothstep(0.28, 0.86, manifestoClean)

    // 1A. Lusion Tarzı Kaydırmayla Çizilen 3D Uzamsal Sinaptik Akson Şeridi (Beyaz Bölüm -> Finale Beyin Sapı Birleşmesi!)
    const conduitEnter = smoothstep(0.16, 0.56, this.curManifesto)
    const conduitExit = 1 - smoothstep(0.22, 0.56, this.curFinale)
    const conduitVis = conduitEnter * conduitExit
    const conduitHead =
      clamp01(0.16 + this.curManifestoProg * 0.74 + this.curFinale * 0.14) *
      smoothstep(0.05, 0.34, this.curManifesto)
    const conduitTail = smoothstep(0.08, 0.68, this.curFinale)
    const conduitDarkBlend = smoothstep(0.06, 0.55, this.curFinale)
    this.conduitRig.update({
      timeSec: activeTime,
      dt,
      visibility: conduitVis,
      drawHead: conduitHead,
      drawTail: conduitTail,
      darkBlend: conduitDarkBlend,
      finaleMix: this.curFinale,
      accentColor: this.curAccent,
      pointerX: this.ptrSmooth.x,
      pointerY: this.ptrSmooth.y,
      isNarrow,
      motionScale,
    })

    // 1A-2. Atlas buton/kart şablonunun parçalanıp 3D Kepler eksenine akışı + Beyaz sayfa mürekkep-nokta tipografi
    this.uiDissolveRig.update({
      timeSec: activeTime,
      bridgeProgress: this.curMorphBridge * (1 - this.curCapsule * 0.5),
      accentColor: this.curAccent,
      pixelRatio: this.renderer.getPixelRatio(),
      isNarrow,
      motionScale,
    })

    const inkPlaneDepth = Math.max(1.5, this.camera.position.z - 0.15)
    const inkHalfH = inkPlaneDepth * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5))
    const inkHalfW = inkHalfH * this.camera.aspect
    const slotWorldX = this.camera.position.x + state.manifestoSlotNdcX * inkHalfW
    const slotWorldY = this.camera.position.y + state.manifestoSlotNdcY * inkHalfH

    this.manifestoInkRig.update({
      timeSec: activeTime,
      dt,
      lightSurface,
      activeRow: manifestoRowIdx,
      slotWorldX,
      slotWorldY,
      slotVisibility: state.manifestoSlotVis,
      finaleBlend: this.curFinale,
      pointerX: this.ptrSmooth.x,
      pointerY: this.ptrSmooth.y,
      pixelRatio: this.renderer.getPixelRatio(),
      isNarrow,
      motionScale,
    })

    let ribbonTipUvX: number | undefined
    let ribbonTipUvY: number | undefined
    const hasRibbonTip = this.conduitRig.getTipWorldPosition(this.tmpConduitTip)
    if (hasRibbonTip) {
      this.projNdc.copy(this.tmpConduitTip).project(this.camera)
      if (Number.isFinite(this.projNdc.x) && Number.isFinite(this.projNdc.y)) {
        ribbonTipUvX = clamp01(this.projNdc.x * 0.5 + 0.5)
        ribbonTipUvY = clamp01(this.projNdc.y * 0.5 + 0.5)
      }
    }

    // 1B. Nöro-Topografik Kontur + Lusion Sıvı-Cam Menisküs (İmleç + 3D Şerit Ucu Dalgası)
    const useCapFocus = this.curCapsule * (1 - this.curManifesto) * (1 - this.curFinale) > 0.35
    const focusSrc = useCapFocus ? this.capPos : this.brainPos
    this.projNdc.copy(focusSrc).project(this.camera)
    const focalUvX = Number.isFinite(this.projNdc.x) ? clamp01(this.projNdc.x * 0.5 + 0.5) : 0.5
    const focalUvY = Number.isFinite(this.projNdc.y) ? clamp01(this.projNdc.y * 0.5 + 0.5) : 0.5

    this.topoField.update({
      timeSec: activeTime,
      dt,
      aspect: this.width / Math.max(1, this.height),
      lightSurface,
      focalUvX,
      focalUvY,
      pointerNdcX: this.ptrSmooth.x,
      pointerNdcY: this.ptrSmooth.y,
      ribbonTipUvX,
      ribbonTipUvY,
      ribbonActive: hasRibbonTip && conduitVis > 0.25,
      accentColor: this.curAccent,
      motionEnabled: state.motionEnabled,
    })
    if (inPrologue) {
      this.topoField.dustPoints.visible = false
    }

    // 2. 20.000 Platin-Grafit Nöronlu 3D Anatomik Beyin -> Elips Yörünge Köprüsü -> Perde Açılımı
    // Özel Morph Köprüsü (0 -> 0.55): Beyin merkeze gelir ve belirgin 3D elips toz yörüngesine çözülür!
    const bridgeToHalo = smoothstep(0.08, 0.58, this.curMorphBridge)
    const morphRaw = Math.max(bridgeToHalo, clamp01(this.curCapsule)) * clamp01(1 - this.curFinale * 1.35)
    const morphToHalo = smoothstep(0.04, 0.92, morphRaw)
    // Beyaz sayfaya geçerken eliptik ipek alanı kapsül çıkışıyla tam eşzamanlı genişleyip erir
    const haloDisperse = smoothstep(isNarrow ? 0.0 : 0.08, isNarrow ? 0.34 : 0.56, manifestoClean)
    // Finale'de beyin karanlıktan yeniden pürüzsüzce doğar!
    const finaleRebirth = smoothstep(0.18, 0.85, this.curFinale)
    const brainOpacityScale = Math.max(1 - haloDisperse, finaleRebirth)

    this.userYawOffset += this.userYawVel * dt
    this.userPitchOffset = THREE.MathUtils.clamp(
      this.userPitchOffset + this.userPitchVel * dt,
      -0.65,
      0.65,
    )
    this.userYawVel *= Math.exp(-4.2 * dt)
    this.userPitchVel *= Math.exp(-4.8 * dt)
    if (this.curAtlas > 0.35 && Math.abs(this.userYawVel) < 0.05) {
      this.userYawOffset *= Math.exp(-1.4 * dt)
      this.userPitchOffset *= Math.exp(-1.8 * dt)
    }

    let targetBX = isNarrow ? 0 : 1.05
    let targetBY = isNarrow ? 0.96 : 0.04
    let targetScale = isNarrow ? 0.54 : 1.02

    targetBX = THREE.MathUtils.lerp(targetBX, isNarrow ? 0 : -1.26, this.curAtlas)
    targetBY = THREE.MathUtils.lerp(targetBY, isNarrow ? 1.04 : -0.16, this.curAtlas)
    targetScale = THREE.MathUtils.lerp(targetScale, isNarrow ? 0.50 : 0.98, this.curAtlas)

    // Özel Morph Köprüsü boyunca beyin/elips ve doğan kapsül TAM AYNI 3D MERKEZDE kilitlenir (mobilde 0 dikey sıçrama!)
    const mobileBridgeY = 0.72
    const mobileVitrineY = 1.05
    const bridgeCenterWeight = smoothstep(0.05, 0.36, this.curMorphBridge) * (1 - this.curCapsule)
    targetBX = THREE.MathUtils.lerp(targetBX, 0, bridgeCenterWeight)
    targetBY = THREE.MathUtils.lerp(targetBY, isNarrow ? mobileBridgeY : 0.0, bridgeCenterWeight)
    targetScale = THREE.MathUtils.lerp(targetScale, isNarrow ? 0.58 : 1.04, bridgeCenterWeight)

    // Kapsül bölümünde elips yörünge ve kapsül birlikte üst %47 mobil vitrine pürüzsüz yükselir
    const capP = clamp01(state.capsuleProgress)
    const capSideForHalo = isNarrow
      ? 0
      : 1.22 - smoothstep(0.22, 0.42, capP) * 2.44 + smoothstep(0.6, 0.8, capP) * 2.44
    const capFollowWeight = this.curCapsule * (1 - this.curFinale)
    targetBX = THREE.MathUtils.lerp(targetBX, capSideForHalo, capFollowWeight)
    targetBY = THREE.MathUtils.lerp(
      targetBY,
      isNarrow ? THREE.MathUtils.lerp(mobileVitrineY, 0.9, this.capExplode) : -0.02,
      capFollowWeight,
    )
    targetScale = THREE.MathUtils.lerp(targetScale, isNarrow ? 0.49 : 0.96, capFollowWeight)

    // Finale'de 3D beyin (veya Igloo tarzı ?, X, Instagram nokta heykeli) mobilde üst açık pencerede!
    const finaleSymbolMix = smoothstep(0.32, 0.82, this.curFinale)
    const symbolFrontLock = state.finaleSymbol !== 'brain' ? finaleSymbolMix : 0
    targetBX = THREE.MathUtils.lerp(targetBX, isNarrow ? 0 : 1.12, this.curFinale)
    targetBY = THREE.MathUtils.lerp(targetBY, isNarrow ? 1.08 : 0.04, this.curFinale)
    targetScale = THREE.MathUtils.lerp(
      targetScale,
      isNarrow ? 0.52 : THREE.MathUtils.lerp(1.02, 1.12, symbolFrontLock),
      this.curFinale,
    )

    const prologueBrainReveal = inPrologue ? 0.06 + 0.94 * smoothstep(0.55, 0.94, prologueP) : 1.0
    const finalBrainScale = Math.max(
      0.001,
      targetScale * (0.85 + introEase * 0.15) * brainOpacityScale * prologueBrainReveal,
    )
    this.brainPos.x = THREE.MathUtils.damp(this.brainPos.x, targetBX, 5.5, dt)
    this.brainPos.y = THREE.MathUtils.damp(this.brainPos.y, targetBY, 5.5, dt)
    this.brainPos.z = THREE.MathUtils.damp(this.brainPos.z, (1 - introEase) * -1.8, 5.5, dt)
    this.brainScale = THREE.MathUtils.damp(this.brainScale, finalBrainScale, 6, dt)

    // Sembol (?, X, Instagram) aktifken nazikçe kullanıcıya dönük nefes alır; beyinken serbest döner
    this.idleYaw += dt * 0.045 * motionScale * (1 - atlasLock) * (1 - symbolFrontLock)
    const lockedYaw = nearestAngle(this.idleYaw, region.cameraYaw)
    if (atlasLock > 0.65) {
      this.idleYaw = THREE.MathUtils.damp(this.idleYaw, lockedYaw, 2.2, dt)
    }
    const symFrontYaw = nearestAngle(this.curYaw, Math.sin(activeTime * 0.42 * motionScale) * 0.24)
    const baseYaw = THREE.MathUtils.lerp(this.idleYaw, lockedYaw, atlasLock)
    const targetYaw =
      THREE.MathUtils.lerp(baseYaw, symFrontYaw, symbolFrontLock) +
      this.userYawOffset +
      this.ptrSmooth.x * THREE.MathUtils.lerp(0.14, 0.28, symbolFrontLock)
    const basePitch = THREE.MathUtils.lerp(
      0.11 + Math.sin(activeTime * 0.15) * 0.03,
      region.cameraPitch,
      atlasLock,
    )
    const targetPitch =
      THREE.MathUtils.lerp(
        basePitch,
        Math.sin(activeTime * 0.35 * motionScale) * 0.06,
        symbolFrontLock,
      ) +
      this.userPitchOffset -
      this.ptrSmooth.y * THREE.MathUtils.lerp(0.1, 0.2, symbolFrontLock)

    this.curYaw = THREE.MathUtils.damp(this.curYaw, targetYaw, 3.4, dt)
    this.curPitch = THREE.MathUtils.damp(this.curPitch, targetPitch, 3.4, dt)

    this.cortexRig.root.visible = this.brainScale > 0.03
    if (this.cortexRig.root.visible) {
      this.cortexRig.root.position.copy(this.brainPos)
      this.cortexRig.root.rotation.set(this.curPitch, this.curYaw, 0)
      this.cortexRig.root.scale.setScalar(this.brainScale)
      this.cortexRig.root.updateMatrixWorld()

      const capsulePhaseIdx =
        state.capsuleProfile === 'gamma' ? 0 : state.capsuleProfile === 'theta' ? 1 : 2
      this.cortexRig.update({
        timeSec: activeTime,
        dt,
        pointerWorld: this.ptrWorld,
        pointerActive: this.pointerActive * (1 - morphToHalo * 0.65),
        activeRegion: regIdx,
        capsulePhaseIdx,
        focusMix: atlasLock,
        morphToHalo,
        haloDisperse: haloDisperse * (1 - finaleRebirth),
        finaleSymbol: state.finaleSymbol,
        finaleSymbolMix,
        accentColor: this.curAccent,
        stimulusRate: state.stimulusRate,
        motionScale,
        pixelRatio: this.renderer.getPixelRatio(),
      })
    }

    // 3. DUOCAP® KAPSÜL: Giriş oluşumu (capBirth) ve beyaz sayfaya sakin mühürlü çıkış (capExit) AYRI!
    //    Mobilde kart yukarı kaymaya başladığı ilk pikselde (0.0..0.24) kapsül derinliğe eriyip temizce çekilir;
    //    böylece yükselen kart ASLA kapsülün yüzüne çarpmaz!
    const bridgeCapBirth = smoothstep(0.32, 0.88, this.curMorphBridge)
    const capEntryTarget = Math.max(bridgeCapBirth, clamp01(this.curCapsule))
    const capExitTarget = Math.max(
      smoothstep(isNarrow ? 0.0 : 0.08, isNarrow ? 0.24 : 0.48, manifestoClean),
      smoothstep(0.0, 0.24, this.curFinale),
    )

    const capWasHidden = !this.capsuleRig.root.visible
    const birthLambda = capEntryTarget > this.capBirth ? 3.2 : 4.8
    this.capBirth = THREE.MathUtils.damp(this.capBirth, capEntryTarget, birthLambda, dt)
    if (this.capBirth < 0.02 && capEntryTarget < 0.005) this.capBirth = 0

    const exitLambda = capExitTarget > this.capExit ? (isNarrow ? 9.5 : 5.6) : 4.2
    this.capExit = THREE.MathUtils.damp(this.capExit, capExitTarget, exitLambda, dt)
    if (this.capExit > 0.992 && capExitTarget > 0.99) this.capExit = 1
    if (this.capExit < 0.008 && capExitTarget < 0.005) this.capExit = 0

    if (this.capBirth > 0.024 && this.capExit < 0.985) {
      const p = clamp01(state.capsuleProgress)
      const b12 = smoothstep(0.22, 0.42, p)
      const b23 = smoothstep(0.6, 0.8, p)
      const exitEase = smoothstep(0, 1, this.capExit)

      const capsuleSideX = isNarrow ? 0 : 1.22 - b12 * 2.44 + b23 * 2.44
      const sideX =
        THREE.MathUtils.lerp(0, capsuleSideX, clamp01(this.curCapsule)) +
        (isNarrow ? 0 : exitEase * 0.42)
      const mobileCapVitrineY = THREE.MathUtils.lerp(mobileVitrineY, 0.9, this.capExplode)
      const baseCapY = isNarrow
        ? THREE.MathUtils.lerp(mobileBridgeY, mobileCapVitrineY, clamp01(this.curCapsule))
        : -0.02
      const targetExplode =
        smoothstep(0.25, 0.44, p) *
        (1 - smoothstep(0.6, 0.78, p)) *
        clamp01(this.curCapsule) *
        (1 - exitEase)

      this.capSpinY += this.capVelY * dt
      this.capSpinX = THREE.MathUtils.clamp(this.capSpinX + this.capVelX * dt, -0.75, 0.75)
      this.capVelY *= Math.exp(-3.4 * dt)
      this.capVelX *= Math.exp(-4.2 * dt)

      const baseCapScale =
        (isNarrow ? 0.5 : 0.88) * (1 - this.capExplode * (isNarrow ? 0.26 : 0.21))
      const birthEase = smoothstep(0, 1, this.capBirth)
      const targetCapScale = baseCapScale * (0.68 + 0.32 * birthEase) * (1 - exitEase * 0.24)
      // Sakin derinlik çekilmesi: üst menüye asla çarpmadan geriye doğru optik erime!
      const exitLiftY = exitEase * (isNarrow ? 0.28 : 0.5)
      const exitDepthZ = -exitEase * 2.15
      if (capWasHidden) {
        this.capPos.set(sideX, baseCapY + exitLiftY, exitDepthZ)
        this.capScale = targetCapScale
      }
      this.capPos.x = THREE.MathUtils.damp(this.capPos.x, sideX, 5.5, dt)
      this.capPos.y = THREE.MathUtils.damp(
        this.capPos.y,
        baseCapY + Math.sin(activeTime * 0.95) * 0.035 + exitLiftY,
        5.5,
        dt,
      )
      this.capPos.z = THREE.MathUtils.damp(this.capPos.z, exitDepthZ, 5.5, dt)
      this.capScale = THREE.MathUtils.damp(this.capScale, targetCapScale, 6, dt)
      this.capExplode = THREE.MathUtils.damp(this.capExplode, targetExplode, 5.5, dt)

      this.capAutoSpinY += dt * 0.055 * motionScale
      const tRotY =
        -0.35 +
        this.capAutoSpinY +
        b12 * 0.56 +
        b23 * 0.5 +
        this.capSpinY +
        this.ptrSmooth.x * 0.14 +
        exitEase * 0.62
      const tRotX =
        0.14 +
        Math.sin(activeTime * 0.28) * 0.028 +
        this.capSpinX -
        this.ptrSmooth.y * 0.1 -
        exitEase * 0.34
      const tRotZ = -0.16 + b12 * 0.24 - b23 * 0.22 + exitEase * 0.14

      this.capRot.y = THREE.MathUtils.damp(this.capRot.y, tRotY, 3.2, dt)
      this.capRot.x = THREE.MathUtils.damp(this.capRot.x, tRotX, 3.2, dt)
      this.capRot.z = THREE.MathUtils.damp(this.capRot.z, tRotZ, 3.2, dt)

      this.capsuleRig.root.visible = true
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
          accentColor: this.curAccent,
          lightBlend: lightSurface * 0.7,
          dosageDensity: profile.dosageDensity,
          releaseSpeed: profile.releaseSpeed,
          pointerLocal: this.tmpLocal,
          spinKick: Math.hypot(this.capVelX, this.capVelY),
          tiltX: this.capRot.x,
          tiltZ: this.capRot.z,
          assemble: this.capBirth,
          exitFade: exitEase,
        })
      }
    } else {
      this.capScale = THREE.MathUtils.damp(this.capScale, 0.001, 8, dt)
      this.capsuleRig.root.visible = false
    }

    this.rimLight.color.copy(this.curAccent)

    // 4. 3D -> 2D Canlı Lob Pin Projeksiyonu
    if (this.onHotspots) {
      const heroShow = isNarrow ? 0 : 0.72 * (1 - this.curAtlas)
      const atlasShow = this.curAtlas
      const pinBaseVis =
        Math.max(heroShow, atlasShow) *
        clamp01(1 - morphToHalo * 2.4) *
        clamp01(1 - this.curManifesto * 2.5) *
        clamp01(1 - this.curFinale * 2.5) *
        smoothstep(0.84, 1.0, prologueP) *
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

    // Yavaş akan Keynote yansıma ışığı
    const sweepAng = activeTime * 0.42
    this.keyLight.position.set(
      3.8 + Math.cos(sweepAng) * 2.0,
      5.2 + Math.sin(sweepAng * 0.7) * 0.7,
      6.0 + Math.sin(sweepAng) * 1.2,
    )

    // 5. Sessiz Optik Post-Processing (sinaps ateşlemesinde organik fotoğrafik parlama + temiz editoryal gren)
    const darkFactor = 1 - lightSurface
    const ignitionBloomBoost = inPrologue
      ? Math.sin(smoothstep(0.01, 0.42, prologueP) * Math.PI) * 0.28
      : 0
    this.bloomEffect.intensity = darkFactor * 0.34 + ignitionBloomBoost
    this.noiseEffect.blendMode.opacity.value = darkFactor > 0.4 ? 0.018 : 0.008

    this.renderer.info.reset()
    this.composer.render(dt)
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.resizeObserver.disconnect()
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored)

    this.topoField.dispose()
    this.cortexRig.dispose()
    this.capsuleRig.dispose()
    this.conduitRig.dispose()
    this.prologueRig.dispose()
    this.uiDissolveRig.dispose()
    this.manifestoInkRig.dispose()

    this.scene.environment = null
    this.envRT.dispose()
    this.scene.clear()
    this.composer.dispose()
    this.renderer.dispose()
  }
}
