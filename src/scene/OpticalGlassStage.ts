import * as THREE from 'three'
import { maxDpr } from '../engine/stage'
import { buildBiotechCapsule, buildStudioEnvMap } from './capsuleGeometry'
import type { BiotechCapsuleRig } from './capsuleGeometry'
import { buildGlassSynapseRig } from './glassSynapseRig'
import type { GlassSynapseRig, SynapseEnergyMode } from './glassSynapseRig'
import { buildPhysicsSwarm } from './physicsSwarm'
import type { PhysicsMode, PhysicsSwarmRig } from './physicsSwarm'

export type CapsuleSurfaceTheme = 'pearl' | 'obsidian' | 'sapphire'
export type { PhysicsMode, SynapseEnergyMode }

export interface PureStudioState {
  /** Perde 1 -> Perde 2 kamera yakınlaşma ilerleyişi (0..1) */
  mechanismBlend: number
  /** Perde 2 aktif adım (0, 1, 2) */
  mechanismStep: number
  /** Perde 3 karanlık optik sinaps modu harmanı (0..1) */
  opticsDarkBlend: number
  /** Perde 3 canlı sinaps enerji modu (Denge | Fırtına | Rezonans | Ağır Çekim) */
  synapseMode: SynapseEnergyMode
  /** Perde 3 canlı plazma şiddeti (0.4..1.5) */
  synapseIntensity: number
  /** Perde 4: 44-cisimli gerçek 3D fizik havuzu harmanı (0..1) */
  physicsBlend: number
  /** Perde 4 fizik modu: Mıknatıs | Sıfır Yerçekimi | Yerçekimi */
  physicsMode: PhysicsMode
  /** Perde 5: Yazıları takip eden PBR 3D Cam-Titanyum Kapsül harmanı (0..1) */
  capsuleBlend: number
  /** Perde 5 içi ilerleyiş (0..1): Sağ Kapalı -> Sol Patlatılmış CAD -> Sağ Mühürlü */
  capsuleProgress: number
  /** Kapsül bölümündeki canlı yüzey teması (İnci | Obsidyen | Safir) */
  capsuleTheme: CapsuleSurfaceTheme
  /** Kapanış (#contact) harmanı (0..1): kapsül söner, dünya mürekkebe döner */
  finaleBlend: number
  /** Lenis kaydırma hızı */
  scrollVelocity: number
  /** İmleç normalize koordinatı (-1..1) */
  pointerX: number
  pointerY: number
  /** Hareket açık/kapalı */
  motionEnabled: boolean
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}

/**
 * %100 Saf Kod, Sıfır PNG/JPG WebGL2 Stüdyo Sahne Motoru:
 * - Perde 1–3: Tutup çevrilebilen prosedürel 3D Optik Cam Sinaps + manyetik plazma arkları + 64 fiziksel kesecik
 * - Perde 4: 44-cisimli gerçek zamanlı 3D katı-cisim çarpışma & yerçekimi havuzu
 * - Perde 5: Tutup savrulabilen, CNC detaylı, havada 3 parçaya ayrılan 3D Cam-Titanyum Kapsül
 * - AGENTS.md: Tempus tek RAF, DPR sınırı, <= 55 aktif draw call, compileAsync, context-loss, tam dispose
 */
export class OpticalGlassStage {
  private readonly canvas: HTMLCanvasElement
  private readonly renderer: THREE.WebGLRenderer
  private readonly envRT: THREE.WebGLRenderTarget
  private readonly resizeObserver: ResizeObserver

  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60)
  private readonly synapseRig: GlassSynapseRig
  private readonly physicsSwarm: PhysicsSwarmRig
  private readonly capsuleRig: BiotechCapsuleRig

  private readonly keyLight: THREE.DirectionalLight
  private readonly rimLight: THREE.DirectionalLight
  private readonly hemiLight: THREE.HemisphereLight

  private curPtr = new THREE.Vector2(0, 0)
  private prevPtrWorld = new THREE.Vector3(0, 0, 0)
  private ptrWorld = new THREE.Vector3(0, 0, 0)
  private ptrVel = new THREE.Vector3(0, 0, 0)
  private attractor = new THREE.Vector3(1.25, -0.05, 0)
  private tmpLocalPtr = new THREE.Vector3()

  // 3D Sinaps tut-çevir atalet durumu
  private synPos = new THREE.Vector3(-1.35, 0, 0)
  private synRot = new THREE.Vector3(0, 0, 0)
  private synScale = 1.0
  private synFlingX = 0
  private synFlingY = 0
  private synFlingVelX = 0
  private synFlingVelY = 0
  private synPulse = 0

  // 3D Kapsül tut-çevir atalet durumu
  private capPos = new THREE.Vector3(1.9, 0, 0)
  private capRot = new THREE.Vector3(0.14, 0, -0.18)
  private capScale = 0.001
  private capExplode = 0
  private capFlingX = 0
  private capFlingY = 0
  private capFlingVelX = 0
  private capFlingVelY = 0

  private curDarkBlend = 0
  private curWorldDark = 0
  private physEmitArmed = true
  private curMechBlend = 0
  private curStep = 0
  private curVel = 0

  private readonly accentCyan = new THREE.Color('#47c8de')
  private readonly accentGold = new THREE.Color('#e6b566')
  private readonly curAccent = new THREE.Color('#e6b566')

  private contextLost = false
  private disposed = false

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    })
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.12
    this.renderer.info.autoReset = false

    this.envRT = buildStudioEnvMap(this.renderer)
    this.scene.environment = this.envRT.texture
    this.scene.environmentIntensity = 1.85

    this.keyLight = new THREE.DirectionalLight('#ffffff', 2.9)
    this.keyLight.position.set(4.2, 6.2, 5.4)
    this.rimLight = new THREE.DirectionalLight('#8ce3f5', 1.9)
    this.rimLight.position.set(-5.2, 2.2, -3.5)
    this.hemiLight = new THREE.HemisphereLight('#f2f8ff', '#253145', 1.35)
    this.scene.add(this.keyLight, this.rimLight, this.hemiLight)

    // 1. Perde 1-3: Prosedürel 3D Optik Cam Sinaps Heykeli
    this.synapseRig = buildGlassSynapseRig()
    this.synapseRig.root.position.copy(this.synPos)
    this.scene.add(this.synapseRig.root)

    // 2. Perde 4: 44-Cisimli Gerçek 3D Katı-Cisim Fizik Havuzu
    this.physicsSwarm = buildPhysicsSwarm()
    this.physicsSwarm.group.visible = false
    this.scene.add(this.physicsSwarm.group)

    // 3. Perde 5: Tutup Savrulabilen CNC Detaylı PBR 3D Cam-Titanyum Kapsül
    this.capsuleRig = buildBiotechCapsule()
    this.capsuleRig.root.scale.setScalar(0.001)
    this.capsuleRig.root.visible = false
    this.scene.add(this.capsuleRig.root)

    this.camera.position.set(0, 0, 6.2)

    this.resize()
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(canvas)
    canvas.addEventListener('webglcontextlost', this.onContextLost, false)
    canvas.addEventListener('webglcontextrestored', this.onContextRestored, false)
  }

  async compile() {
    await this.renderer.compileAsync(this.scene, this.camera)
  }

  resize() {
    if (this.disposed) return
    const width = Math.max(1, Math.floor(this.canvas.clientWidth || window.innerWidth))
    const height = Math.max(1, Math.floor(this.canvas.clientHeight || window.innerHeight))
    const dpr = maxDpr()
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  fireSynapseBurst() {
    this.synPulse = 1.0
    this.synapseRig.fireBurst()
  }

  flingSynapse(deltaX: number, deltaY: number) {
    this.synFlingVelY = clamp(this.synFlingVelY + deltaX * 0.015, -8, 8)
    this.synFlingVelX = clamp(this.synFlingVelX + deltaY * 0.011, -5, 5)
  }

  blastPhysicsAtNdc(ndcX: number, ndcY: number) {
    const halfH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5)) * this.camera.position.z
    const halfW = halfH * this.camera.aspect
    this.physicsSwarm.blastAt(new THREE.Vector3(ndcX * halfW, ndcY * halfH, 0.2), 9.2)
  }

  shakePhysics() {
    this.physicsSwarm.shakeAll()
  }

  flingCapsule(deltaX: number, deltaY: number) {
    this.capFlingVelY = clamp(this.capFlingVelY + deltaX * 0.018, -10, 10)
    this.capFlingVelX = clamp(this.capFlingVelX + deltaY * 0.012, -6, 6)
  }

  render(timeSec: number, deltaSec: number, state: PureStudioState) {
    if (this.disposed || this.contextLost) return
    const dt = clamp(deltaSec, 0.001, 0.05)
    const activeTime = state.motionEnabled ? timeSec : 0
    const isNarrow = this.camera.aspect < 0.85
    const xMult = isNarrow ? 0.22 : 1.0

    const halfH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5)) * this.camera.position.z
    const halfW = halfH * this.camera.aspect

    this.curPtr.x = THREE.MathUtils.damp(this.curPtr.x, state.pointerX, 6.5, dt)
    this.curPtr.y = THREE.MathUtils.damp(this.curPtr.y, state.pointerY, 6.5, dt)
    this.prevPtrWorld.copy(this.ptrWorld)
    this.ptrWorld.set(this.curPtr.x * halfW, this.curPtr.y * halfH, 0)
    this.ptrVel.subVectors(this.ptrWorld, this.prevPtrWorld).divideScalar(dt)
    this.ptrVel.clampLength(0, 18)

    this.curVel = THREE.MathUtils.damp(this.curVel, clamp(state.scrollVelocity / 45, -1, 1), 7, dt)
    this.curMechBlend = THREE.MathUtils.damp(this.curMechBlend, state.mechanismBlend, 6, dt)
    this.curStep = THREE.MathUtils.damp(this.curStep, state.mechanismStep, 5.5, dt)
    this.curDarkBlend = THREE.MathUtils.damp(this.curDarkBlend, state.opticsDarkBlend, 6, dt)
    // Dünya teması (cam malzeme koyu/aydınlık) DOM arka planıyla aynı formülden gelir:
    // karanlık yalnızca optik bölümde, fizik havuzuna geçince tekrar aydınlığa döner.
    this.curWorldDark = THREE.MathUtils.damp(
      this.curWorldDark,
      state.opticsDarkBlend * (1 - state.physicsBlend),
      6,
      dt,
    )
    this.synPulse = Math.max(0, this.synPulse - dt * 1.5)

    // Kapanışa yaklaşınca kapsülün görünürlüğü tek yerden sürülür
    const capEff = state.capsuleBlend * (1 - clamp(state.finaleBlend * 1.35, 0, 1))

    // =========================================================================
    // 1. PERDE 1–3: TUTUP ÇEVRİLEBİLEN PROSEDÜREL 3D OPTİK CAM SİNAPS
    // =========================================================================
    // Sinaps fizik havuzuna çözülerek (kesecikler yarıktan fışkırır) kaybolur; yukarı uçıp sönmez.
    const dissolve = smoothstep(0.1, 0.62, state.physicsBlend)
    const synapseVis = (1 - dissolve) * (1 - smoothstep(0.0, 0.3, state.capsuleBlend))
    this.synapseRig.root.visible = synapseVis > 0.02

    if (this.synapseRig.root.visible) {
      // Fiziksel tut-çevir açısal momentumu
      this.synFlingX += this.synFlingVelX * dt
      this.synFlingY += this.synFlingVelY * dt
      this.synFlingVelX *= Math.exp(-3.4 * dt)
      this.synFlingVelY *= Math.exp(-2.8 * dt)
      this.synFlingX = THREE.MathUtils.damp(this.synFlingX, 0, 1.8, dt)

      // Perde 1 (Sol -1.35) -> Perde 2 (Sol yakınlaşma -1.15) -> Perde 3 Karanlık Sahne (Sağ +0.95)
      let sx = THREE.MathUtils.lerp(-1.38, -1.12, this.curMechBlend)
      sx = THREE.MathUtils.lerp(sx, 1.05, this.curDarkBlend) * xMult

      const sy =
        Math.sin(activeTime * 0.85) * 0.08 -
        this.curStep * 0.08 * (1 - this.curDarkBlend)

      // Perde 2 adımları ve Perde 3 karanlık yakınlaştırmada dramatik ölçek & açı!
      let sScale = THREE.MathUtils.lerp(1.06, 1.24 + this.curStep * 0.12, this.curMechBlend)
      sScale = THREE.MathUtils.lerp(sScale, 1.32, this.curDarkBlend)
      if (isNarrow) sScale *= 0.68
      sScale *= synapseVis

      const stacked = window.innerWidth < 768
      const intro = 1 - this.curMechBlend
      sx = THREE.MathUtils.lerp(sx, stacked ? 0 : -halfH * this.camera.aspect * .47, intro)
      sScale *= THREE.MathUtils.lerp(1, stacked ? .59 : Math.min(1, this.camera.aspect / 1.55), intro)

      const rotYBase =
        activeTime * (state.synapseMode === 'slowmo' ? 0.08 : 0.22) +
        this.curMechBlend * 0.65 +
        this.curStep * 0.42 +
        this.curDarkBlend * 1.1
      const rotXBase =
        this.curPtr.y * 0.22 +
        Math.sin(this.curStep * 1.1) * 0.16 * (1 - this.curDarkBlend) +
        this.curDarkBlend * 0.14
      const rotZBase = -this.curPtr.x * 0.1 + clamp(this.curVel * 0.18, -0.22, 0.22)

      this.synPos.x = THREE.MathUtils.damp(this.synPos.x, sx, 5.2, dt)
      this.synPos.y = THREE.MathUtils.damp(this.synPos.y, sy + (stacked ? halfH * .428 * intro : 0), 5.2, dt)
      this.synScale = THREE.MathUtils.damp(this.synScale, sScale, 5.5, dt)
      this.synRot.x = THREE.MathUtils.damp(this.synRot.x, rotXBase + this.synFlingX, 6.0, dt)
      this.synRot.y = THREE.MathUtils.damp(this.synRot.y, rotYBase + this.synFlingY, 6.0, dt)
      this.synRot.z = THREE.MathUtils.damp(this.synRot.z, rotZBase, 5.5, dt)

      this.synapseRig.root.position.copy(this.synPos)
      this.synapseRig.root.rotation.set(this.synRot.x, this.synRot.y, this.synRot.z)
      this.synapseRig.root.scale.setScalar(this.synScale)
      this.synapseRig.root.updateMatrixWorld()

      this.tmpLocalPtr.copy(this.ptrWorld)
      this.synapseRig.root.worldToLocal(this.tmpLocalPtr)

      this.synapseRig.update({
        dt: state.motionEnabled ? dt : 0.0001,
        timeSec: activeTime,
        darkBlend: this.curWorldDark,
        energyMode: this.curDarkBlend > 0.35 ? state.synapseMode : 'balance',
        intensity: this.curDarkBlend > 0.35 ? state.synapseIntensity : 0.95 + this.curStep * 0.12,
        pointerLocal: this.tmpLocalPtr,
        pulseEnergy: this.synPulse,
      })
    }

    // =========================================================================
    // 2. PERDE 4: 44-CİSİMLİ GERÇEK 3D KATI-CİSİM FİZİK HAVUZU
    // =========================================================================
    // DEVİR 1 — Sinaps → Fizik: nörotransmitter keseleri sinaps yarığından fışkırıp havuzu doldurur
    if (state.physicsBlend < 0.04) {
      this.physEmitArmed = true
    } else if (this.physEmitArmed && state.physicsBlend >= 0.1) {
      this.physEmitArmed = false
      this.physicsSwarm.emitFrom(this.synPos, 6.8)
      this.fireSynapseBurst()
    }

    // DEVİR 2 — Fizik → Kapsül: tüm cisimler kapsülün konumuna akar, kapsül onların içinden belirir
    // Havuz ve sinaps ham capsuleBlend'e bağlıdır: kapanışta (capEff azalırken) geri belirmezler
    const capConv = smoothstep(0.05, 0.7, state.capsuleBlend)
    const physVis = state.physicsBlend * (1 - smoothstep(0.3, 0.95, state.capsuleBlend))
    const homeX = isNarrow ? 0 : 1.25
    this.attractor.set(
      THREE.MathUtils.lerp(homeX, 1.92 * xMult, capConv),
      THREE.MathUtils.lerp(-0.05, 0, capConv),
      0,
    )
    this.physicsSwarm.update({
      dt: state.motionEnabled ? dt : 0.0001,
      timeSec: activeTime,
      visibility: physVis,
      mode: capConv > 0.02 ? 'magnet' : state.physicsMode,
      attractorCenter: this.attractor,
      pointerWorld: this.ptrWorld,
      pointerVelocity: this.ptrVel,
      scrollVelocity: state.scrollVelocity,
      darkSurface: false,
      boundsX: Math.max(2.2, halfW * 0.92),
      boundsY: Math.max(1.8, halfH * 0.86),
      spreadScale: isNarrow ? 0.72 : 1.0,
    })

    // =========================================================================
    // 3. PERDE 5: TUT-SAVUR PBR 3D CAM-TİTANYUM KAPSÜL + 140 FİZİKSEL KÜRECİK
    // =========================================================================
    const capBlend = capEff
    const cp = state.capsuleProgress
    if (capBlend > 0.01) {
      this.capFlingX += this.capFlingVelX * dt
      this.capFlingY += this.capFlingVelY * dt
      this.capFlingVelX *= Math.exp(-3.4 * dt)
      this.capFlingVelY *= Math.exp(-2.8 * dt)
      this.capFlingX = THREE.MathUtils.damp(this.capFlingX, 0, 2.2, dt)

      const s1To2 = smoothstep(0.24, 0.44, cp)
      const s2To3 = smoothstep(0.62, 0.8, cp)

      let tx = 1.92
      tx = THREE.MathUtils.lerp(tx, -1.92, s1To2)
      tx = THREE.MathUtils.lerp(tx, 1.92, s2To3)
      tx *= xMult

      const explodeTarget = smoothstep(0.28, 0.46, cp) * (1 - smoothstep(0.6, 0.76, cp)) * 0.72
      let rz = -0.18
      rz = THREE.MathUtils.lerp(rz, 0.16, s1To2)
      rz = THREE.MathUtils.lerp(rz, -0.34, s2To3)

      const ty = Math.sin(activeTime * 1.05) * 0.07 - explodeTarget * 0.12
      const targetScale =
        (isNarrow ? 0.62 : 0.94) * (1 - explodeTarget * 0.2) * smoothstep(0.3, 0.85, capBlend)

      this.capPos.x = THREE.MathUtils.damp(this.capPos.x, tx, 5.2, dt)
      this.capPos.y = THREE.MathUtils.damp(this.capPos.y, ty, 5.2, dt)
      this.capRot.x = THREE.MathUtils.damp(
        this.capRot.x,
        0.14 + this.curPtr.y * 0.16 + this.capFlingX,
        5.5,
        dt,
      )
      this.capRot.y = THREE.MathUtils.damp(
        this.capRot.y,
        activeTime * 0.42 + cp * Math.PI * 2.2 + this.curPtr.x * 0.3 + this.capFlingY,
        6.5,
        dt,
      )
      this.capRot.z = THREE.MathUtils.damp(
        this.capRot.z,
        rz - this.curPtr.x * 0.08 + clamp(this.curVel * 0.22, -0.25, 0.25),
        5.5,
        dt,
      )
      this.capScale = THREE.MathUtils.damp(this.capScale, targetScale, 5.8, dt)
      this.capExplode = THREE.MathUtils.damp(this.capExplode, explodeTarget, 5.2, dt)

      const lightSurface = state.capsuleTheme === 'pearl' ? 1.0 : 0.0
      const targetCol = state.capsuleTheme === 'sapphire' ? this.accentCyan : this.accentGold
      this.curAccent.lerp(targetCol, 1 - Math.exp(-5 * dt))

      this.scene.environmentIntensity = THREE.MathUtils.lerp(1.45, 1.95, lightSurface)
      this.keyLight.intensity = THREE.MathUtils.lerp(2.5, 3.1, lightSurface)
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.85, 1.45, lightSurface)

      this.capsuleRig.root.visible = this.capScale > 0.04
      if (this.capsuleRig.root.visible) {
        this.capsuleRig.root.position.copy(this.capPos)
        this.capsuleRig.root.rotation.set(this.capRot.x, this.capRot.y, this.capRot.z)
        this.capsuleRig.root.scale.setScalar(this.capScale)
        this.capsuleRig.root.updateMatrixWorld()

        this.tmpLocalPtr.copy(this.ptrWorld)
        this.capsuleRig.root.worldToLocal(this.tmpLocalPtr)

        this.capsuleRig.update({
          dt,
          timeSec: activeTime,
          explode: this.capExplode,
          accentColor: this.curAccent,
          lightBlend: lightSurface,
          dosageDensity: 1.0,
          releaseSpeed: 0.95,
          pointerLocal: this.tmpLocalPtr,
          spinKick: Math.hypot(this.capFlingVelX, this.capFlingVelY),
        })
      }
    } else {
      this.capScale = THREE.MathUtils.damp(this.capScale, 0.001, 8, dt)
      this.capsuleRig.root.visible = false
    }

    this.renderer.info.reset()
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.resizeObserver.disconnect()
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored)

    this.synapseRig.dispose()
    this.physicsSwarm.dispose()
    this.capsuleRig.dispose()

    this.scene.environment = null
    this.envRT.dispose()
    this.scene.clear()
    this.renderer.dispose()
  }

  private onContextLost = (e: Event) => {
    e.preventDefault()
    this.contextLost = true
  }

  private onContextRestored = () => {
    this.contextLost = false
    this.resize()
  }
}
