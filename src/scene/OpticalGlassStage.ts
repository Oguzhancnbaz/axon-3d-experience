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
import { createNeuralCortexRig } from './neuralCortexRig'
import type { NeuralCortexRig } from './neuralCortexRig'
import { createTopographicField } from './topographicField'
import type { TopographicFieldRig } from './topographicField'

export interface ProjectedHotspot {
  id: number
  x: number
  y: number
  frontness: number
  opacity: number
}

export interface CortexStageState {
  atlasBlend: number
  activeRegion: number
  stimulusRate: number
  capsuleBlend: number
  capsuleProgress: number
  capsuleProfile: CapsuleProfile['id']
  manifestoBlend: number
  finaleBlend: number
  pointerX: number
  pointerY: number
  motionEnabled: boolean
}

const PROFILE_MAP: Record<CapsuleProfile['id'], CapsuleProfile> = {
  gamma: SITE_CONFIG.capsule.profiles[0],
  theta: SITE_CONFIG.capsule.profiles[1],
  delta: SITE_CONFIG.capsule.profiles[2],
}

const SPOT_VOLT = new THREE.Color('#D2FF00')
const PLATINUM_ACCENT = new THREE.Color('#DCE3E8')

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

  private readonly resizeObserver: ResizeObserver
  private width = 1
  private height = 1
  private contextLost = false
  private disposed = false

  private curAtlas = 0
  private curCapsule = 0
  private curManifesto = 0
  private curFinale = 0
  private introAge = 0

  private userYawOffset = 0
  private userPitchOffset = 0
  private userYawVel = 0
  private userPitchVel = 0
  private curYaw = 0.28
  private curPitch = 0.08
  private curCamZ = 6.2
  private brainPos = new THREE.Vector3(1.05, 0, 0)
  private brainScale = 1.0

  private capPos = new THREE.Vector3(1.15, 0, 0)
  private capRot = new THREE.Euler(0.14, -0.35, -0.18)
  private capScale = 0.001
  private capExplode = 0
  private capSpinY = 0
  private capSpinX = 0
  private capVelY = 0
  private capVelX = 0
  private readonly curCapAccent = SPOT_VOLT.clone()

  private ptrSmooth = new THREE.Vector2(0, 0)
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

    this.rimLight = new THREE.DirectionalLight('#d2ff00', 1.45)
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

    // Keskin, abartısız editoryal post-processing (sıfır kromatik renk ayrışması!)
    this.composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: 4,
    })
    this.composer.addPass(new RenderPass(this.scene, this.camera))

    this.bloomEffect = new BloomEffect({
      mipmapBlur: true,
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

  orbitBrain(deltaX: number, deltaY: number) {
    this.userYawVel = THREE.MathUtils.clamp(this.userYawVel + deltaX * 0.03, -4.8, 4.8)
    this.userPitchVel = THREE.MathUtils.clamp(this.userPitchVel + deltaY * 0.022, -3.0, 3.0)
  }

  flingCapsule(deltaX: number, deltaY: number) {
    this.capVelY = THREE.MathUtils.clamp(this.capVelY + deltaX * 0.044, -8, 8)
    this.capVelX = THREE.MathUtils.clamp(this.capVelX + deltaY * 0.032, -5.5, 5.5)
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
    const introT = clamp01((this.introAge - 0.1) / 1.1)
    const introEase = 1 - Math.pow(1 - introT, 3)

    this.curAtlas = THREE.MathUtils.damp(this.curAtlas, state.atlasBlend, 6, dt)
    this.curCapsule = THREE.MathUtils.damp(this.curCapsule, state.capsuleBlend, 6, dt)
    this.curManifesto = THREE.MathUtils.damp(this.curManifesto, state.manifestoBlend, 6.5, dt)
    this.curFinale = THREE.MathUtils.damp(this.curFinale, state.finaleBlend, 6, dt)

    this.ptrSmooth.x = THREE.MathUtils.damp(this.ptrSmooth.x, state.pointerX, 9, dt)
    this.ptrSmooth.y = THREE.MathUtils.damp(this.ptrSmooth.y, state.pointerY, 9, dt)
    const hasMovedPtr = Math.abs(state.pointerX) > 0.001 || Math.abs(state.pointerY) > 0.001
    this.pointerActive = THREE.MathUtils.damp(this.pointerActive, hasMovedPtr ? 1 : 0, 5, dt)

    const regIdx = Math.max(0, Math.min(SITE_CONFIG.atlas.regions.length - 1, state.activeRegion))
    const region = SITE_CONFIG.atlas.regions[regIdx]
    const profile = PROFILE_MAP[state.capsuleProfile]

    // Kamera pozisyonunu önce güncelle (projeksiyon ve raycast daima kesin olsun)
    const atlasLock = this.curAtlas * (1 - this.curCapsule) * (1 - this.curFinale)
    const targetCamZ = THREE.MathUtils.lerp(
      isNarrow ? 6.9 : 5.75,
      isNarrow ? region.cameraDist + 1.2 : region.cameraDist,
      atlasLock,
    )
    this.curCamZ = THREE.MathUtils.damp(this.curCamZ, targetCamZ + (1 - introEase) * 2.1, 4.6, dt)
    this.camera.position.set(this.ptrSmooth.x * 0.12, this.ptrSmooth.y * 0.08, this.curCamZ)
    this.camera.lookAt(0, 0, 0)
    this.camera.updateMatrixWorld()

    this.pointerNdc.set(this.ptrSmooth.x, this.ptrSmooth.y)
    this.raycaster.setFromCamera(this.pointerNdc, this.camera)
    this.hitPlane.constant = 0
    if (this.raycaster.ray.intersectPlane(this.hitPlane, this.hitPoint)) {
      this.ptrWorld.lerp(this.hitPoint, 1 - Math.exp(-14 * dt))
    }

    const lightSurface = smoothstep(
      0.08,
      0.65,
      clamp01(this.curManifesto) * clamp01(1 - this.curFinale * 1.85),
    )

    // 1. Nöro-Topografik Kontur Arka Planı (3D odak objesini fiziksel takip eder)
    const useCapFocus = this.curCapsule * (1 - this.curManifesto) * (1 - this.curFinale) > 0.45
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
      motionEnabled: state.motionEnabled,
    })

    // 2. 20.000 Platin-Grafit Nöronlu 3D Anatomik Beyin
    const morphRaw = clamp01(this.curCapsule) * clamp01(1 - this.curFinale * 1.4)
    const morphToHalo = smoothstep(0.06, 0.84, morphRaw)
    const manifestoMask = clamp01(this.curManifesto) * clamp01(1 - this.curFinale * 1.55)
    const brainOpacityScale = 1 - smoothstep(0.02, 0.34, manifestoMask)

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
    let targetBY = isNarrow ? 0.92 : 0.04
    let targetScale = isNarrow ? 0.62 : 1.02

    targetBX = THREE.MathUtils.lerp(targetBX, isNarrow ? 0 : -1.26, this.curAtlas)
    targetBY = THREE.MathUtils.lerp(targetBY, isNarrow ? 1.18 : 0.08, this.curAtlas)
    targetScale = THREE.MathUtils.lerp(targetScale, isNarrow ? 0.58 : 1.04, this.curAtlas)

    const capSideForHalo = isNarrow
      ? 0
      : 1.22 -
        smoothstep(0.22, 0.42, clamp01(state.capsuleProgress)) * 2.44 +
        smoothstep(0.6, 0.8, clamp01(state.capsuleProgress)) * 2.44
    targetBX = THREE.MathUtils.lerp(targetBX, capSideForHalo, morphToHalo)
    targetBY = THREE.MathUtils.lerp(targetBY, isNarrow ? 1.02 : 0.0, morphToHalo)
    targetScale = THREE.MathUtils.lerp(targetScale, isNarrow ? 0.68 : 0.96, morphToHalo)

    targetBX = THREE.MathUtils.lerp(targetBX, isNarrow ? 0 : 0.65, this.curFinale)
    targetBY = THREE.MathUtils.lerp(targetBY, isNarrow ? 0.95 : 0.05, this.curFinale)
    targetScale = THREE.MathUtils.lerp(targetScale, isNarrow ? 0.58 : 0.88, this.curFinale)

    const finalBrainScale = Math.max(
      0.001,
      targetScale * (0.85 + introEase * 0.15) * brainOpacityScale,
    )
    this.brainPos.x = THREE.MathUtils.damp(this.brainPos.x, targetBX, 5.5, dt)
    this.brainPos.y = THREE.MathUtils.damp(this.brainPos.y, targetBY, 5.5, dt)
    this.brainPos.z = THREE.MathUtils.damp(this.brainPos.z, (1 - introEase) * -1.8, 5.5, dt)
    this.brainScale = THREE.MathUtils.damp(this.brainScale, finalBrainScale, 6, dt)

    const autoYaw = activeTime * 0.14
    const targetYaw =
      THREE.MathUtils.lerp(0.45 + autoYaw, region.cameraYaw, atlasLock) +
      this.userYawOffset +
      this.ptrSmooth.x * 0.2
    const targetPitch =
      THREE.MathUtils.lerp(0.12 + Math.sin(activeTime * 0.3) * 0.05, region.cameraPitch, atlasLock) +
      this.userPitchOffset -
      this.ptrSmooth.y * 0.14

    this.curYaw = THREE.MathUtils.damp(this.curYaw, targetYaw, 4.8, dt)
    this.curPitch = THREE.MathUtils.damp(this.curPitch, targetPitch, 4.8, dt)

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
        motionScale,
        pixelRatio: this.renderer.getPixelRatio(),
      })
    }

    // 3. CNC Anodize Karbon-Titanyum + Optik Cam 3D Kapsül
    const capVis =
      clamp01(this.curCapsule) *
      clamp01(1 - this.curManifesto * 2.4) *
      clamp01(1 - this.curFinale * 2.8)

    if (capVis > 0.015) {
      const p = clamp01(state.capsuleProgress)
      const b12 = smoothstep(0.22, 0.42, p)
      const b23 = smoothstep(0.6, 0.8, p)
      const sideX = isNarrow ? 0 : 1.22 - b12 * 2.44 + b23 * 2.44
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
        (isNarrow ? 1.05 : -0.02) + Math.sin(activeTime * 0.95) * 0.04,
        5.5,
        dt,
      )
      this.capPos.z = THREE.MathUtils.damp(this.capPos.z, 0.35, 5.5, dt)
      this.capScale = THREE.MathUtils.damp(this.capScale, targetCapScale, 6, dt)
      this.capExplode = THREE.MathUtils.damp(this.capExplode, targetExplode, 5.5, dt)

      const tRotY =
        -0.35 + activeTime * 0.2 + b12 * 1.2 + b23 * 1.1 + this.capSpinY + this.ptrSmooth.x * 0.2
      const tRotX = 0.14 + Math.sin(activeTime * 0.6) * 0.04 + this.capSpinX - this.ptrSmooth.y * 0.14
      const tRotZ = -0.18 + b12 * 0.36 - b23 * 0.32

      this.capRot.y = THREE.MathUtils.damp(this.capRot.y, tRotY, 6, dt)
      this.capRot.x = THREE.MathUtils.damp(this.capRot.x, tRotX, 6, dt)
      this.capRot.z = THREE.MathUtils.damp(this.capRot.z, tRotZ, 6, dt)

      // Tek birleşik vurgu: Gamma -> keskin Volt (#D2FF00), Theta -> sıcak açık Volt-Platin, Delta -> saf Platin
      const targetCapColor =
        profile.id === 'gamma'
          ? SPOT_VOLT
          : profile.id === 'delta'
            ? PLATINUM_ACCENT
            : this.curCapAccent.set('#E3FF66')
      this.curCapAccent.lerp(targetCapColor, 1 - Math.exp(-5 * dt))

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
          accentColor: this.curCapAccent,
          lightBlend: 0,
          dosageDensity: profile.dosageDensity,
          releaseSpeed: profile.releaseSpeed,
          pointerLocal: this.tmpLocal,
          spinKick: Math.hypot(this.capVelX, this.capVelY),
        })
      }
    } else {
      this.capScale = THREE.MathUtils.damp(this.capScale, 0.001, 8, dt)
      this.capsuleRig.root.visible = false
    }

    // 4. 3D -> 2D Canlı Lob Pin Projeksiyonu
    if (this.onHotspots) {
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

    // Yavaş akan Keynote yansıma ışığı
    const sweepAng = activeTime * 0.42
    this.keyLight.position.set(
      3.8 + Math.cos(sweepAng) * 2.0,
      5.2 + Math.sin(sweepAng * 0.7) * 0.7,
      6.0 + Math.sin(sweepAng) * 1.2,
    )

    // 5. Sessiz Optik Post-Processing (sadece hafif temiz Bloom + ince editoryal gren)
    const darkFactor = 1 - lightSurface
    this.bloomEffect.intensity = darkFactor * 0.34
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

    this.scene.environment = null
    this.envRT.dispose()
    this.scene.clear()
    this.composer.dispose()
    this.renderer.dispose()
  }
}
