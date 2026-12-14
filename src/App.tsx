import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { BrainHotspotOverlay } from './components/BrainHotspotOverlay'
import type { BrainHotspotOverlayHandle } from './components/BrainHotspotOverlay'
import { ClinicalFormulaModal } from './components/ClinicalFormulaModal'
import { SynapticPrologueOverlay } from './components/SynapticPrologueOverlay'
import type { PrologueMode } from './components/SynapticPrologueOverlay'
import { TimelineRuler } from './components/TimelineRuler'
import { SITE_CONFIG } from './content/projectConfig'
import type { CapsuleProfile } from './content/projectConfig'
import { createMotion } from './engine/motion'
import type { Motion } from './engine/motion'
import { ORDER, onFrame } from './engine/ticker'
import type { OpticalStageHandle } from './components/OpticalStageCanvas'
import type {
  CortexStageState,
  PrologueCameraMode,
  ProjectedHotspot,
  StageCameraPreset,
} from './scene/OpticalGlassStage'
import type { FinaleSymbol } from './scene/symbolPointClouds'
import { AtlasSection } from './sections/AtlasSection'
import { CapsuleSection } from './sections/CapsuleSection'
import { FinaleSection } from './sections/FinaleSection'
import { HeroSection } from './sections/HeroSection'
import { ManifestoSection } from './sections/ManifestoSection'
import { SiteHeader } from './sections/SiteHeader'

const LazyOpticalStage = lazy(() => import('./components/OpticalStageCanvas'))

type RGB = [number, number, number]

const CARBON: RGB = [11, 13, 14]
const PAPER: RGB = [244, 242, 236]
const FG_DARK = { fg: [242, 241, 237], soft: [174, 180, 184], muted: [124, 131, 136] } as const
const FG_LIGHT = { fg: [20, 23, 26], soft: [73, 80, 85], muted: [108, 115, 120] } as const

function mixRgb(a: ReadonlyArray<number>, b: ReadonlyArray<number>, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

function sstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

function fmt(c: ReadonlyArray<number>): string {
  return `${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])}`
}

export function App() {
  const [mountStage, setMountStage] = useState(false)
  const [stageReady, setStageReady] = useState(false)
  const [darkChrome, setDarkChrome] = useState(true)
  const [activeRegion, setActiveRegion] = useState(0)
  const [capsuleProfile, setCapsuleProfile] = useState<CapsuleProfile['id']>('gamma')
  const [capsuleBeatIdx, setCapsuleBeatIdx] = useState(0)
  const [hoveredArchIdx, setHoveredArchIdx] = useState<number>(0)
  const [finaleSymbol, setFinaleSymbol] = useState<FinaleSymbol>('question')
  const [prologueCamera, setPrologueCamera] = useState<PrologueCameraMode>('fps')
  const [cameraPreset, setCameraPreset] = useState<StageCameraPreset>('editorial')
  const [motionEnabled, setMotionEnabled] = useState(true)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [formulaModalOpen, setFormulaModalOpen] = useState(false)
  const [prologueMode, setPrologueMode] = useState<PrologueMode>(() => {
    if (typeof window === 'undefined') return 'active'
    // Windows MinAnimate=0 sebebiyle tarayıcı prefers-reduced-motion döndürse bile açılış sahnesi atlanmaz
    return window.scrollY > 80 ? 'done' : 'active'
  })

  const worldRef = useRef<HTMLDivElement>(null)
  const heroContentRef = useRef<HTMLDivElement>(null)
  const atlasUiRef = useRef<HTMLDivElement>(null)
  const bridgeLabelRef = useRef<HTMLDivElement>(null)
  const capsuleDockRef = useRef<HTMLDivElement>(null)
  const finaleContentRef = useRef<HTMLDivElement>(null)
  const navVeilRef = useRef<HTMLDivElement>(null)
  const navJumpTimersRef = useRef<number[]>([])
  const snapLightRef = useRef(false)
  const stageRef = useRef<OpticalStageHandle>(null)
  const hotspotOverlayRef = useRef<BrainHotspotOverlayHandle>(null)
  const loopBarRef = useRef<HTMLDivElement>(null)
  const manualRowHoverUntilRef = useRef(0)
  const manualProfileUntilRef = useRef(0)
  const prologueProgressRef = useRef(prologueMode === 'done' ? 1 : 0)
  const prologueTargetRef = useRef(prologueMode === 'done' ? 1 : 0)
  const prologueHoldDirRef = useRef<-1 | 0 | 1>(0)
  const loopCooldownUntilRef = useRef(0)
  const loopRestartTimerRef = useRef<number | null>(null)
  const motionRef = useRef<Motion | null>(null)
  const totalProgressRef = useRef(0)

  const brainDragRef = useRef({ active: false, lastX: 0, lastY: 0 })
  const capsuleDragRef = useRef({ active: false, lastX: 0, lastY: 0 })

  const atlasSecRef = useRef<HTMLElement>(null)
  const morphBridgeRef = useRef<HTMLElement>(null)
  const capsuleSecRef = useRef<HTMLElement>(null)
  const manifestoSecRef = useRef<HTMLElement>(null)
  const manifestoSlotRef = useRef<HTMLDivElement>(null)
  const finaleSecRef = useRef<HTMLElement>(null)

  const stageStateRef = useRef<CortexStageState>({
    prologueProgress: prologueMode === 'done' ? 1 : 0,
    prologueExcitation: 0,
    prologueCamera: 'fps',
    cameraPreset: 'editorial',
    atlasBlend: 0,
    activeRegion: 0,
    stimulusRate: 1.0,
    morphBridgeProgress: 0,
    capsuleBlend: 0,
    capsuleProgress: 0,
    capsuleProfile: 'gamma',
    manifestoBlend: 0,
    manifestoProgress: 0,
    manifestoRow: 0,
    manifestoSlotNdcX: 0.45,
    manifestoSlotNdcY: 0,
    manifestoSlotVis: 0,
    finaleBlend: 0,
    finaleSymbol: 'question',
    pointerX: 0,
    pointerY: 0,
    motionEnabled: true,
  })

  const uiBlockedRef = useRef(prologueMode !== 'done')

  useEffect(() => {
    const s = stageStateRef.current
    s.activeRegion = activeRegion
    s.capsuleProfile = capsuleProfile
    s.manifestoRow = hoveredArchIdx
    s.finaleSymbol = finaleSymbol
    s.prologueCamera = prologueCamera
    s.cameraPreset = cameraPreset
    s.motionEnabled = motionEnabled
  }, [
    activeRegion,
    capsuleProfile,
    hoveredArchIdx,
    finaleSymbol,
    prologueCamera,
    cameraPreset,
    motionEnabled,
  ])

  // Modal, mobil menü veya açılış yürüyüşü açıkken Lenis kaydırmasını tek noktadan güvenli kilitle
  useEffect(() => {
    const blocked = prologueMode !== 'done' || formulaModalOpen || mobileOpen
    uiBlockedRef.current = blocked
    const lenis = motionRef.current?.lenis
    if (!lenis) return
    if (blocked) lenis.stop()
    else lenis.start()
  }, [prologueMode, formulaModalOpen, mobileOpen])

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const px = (e.clientX / window.innerWidth) * 2 - 1
      const py = -(e.clientY / window.innerHeight) * 2 + 1
      stageStateRef.current.pointerX = px
      stageStateRef.current.pointerY = py
      const radial = Math.hypot(px, py)
      stageStateRef.current.prologueExcitation = Math.max(0, Math.min(1, 1 - radial / 0.92))
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  const handleNudgeWalk = useCallback((delta: number) => {
    prologueTargetRef.current = Math.max(0, Math.min(1, prologueTargetRef.current + delta))
  }, [])

  const handleSetHoldWalk = useCallback((dir: -1 | 0 | 1) => {
    prologueHoldDirRef.current = dir
  }, [])

  const handleCyclePrologueCamera = useCallback(() => {
    setPrologueCamera((prev) => {
      const next: PrologueCameraMode = prev === 'fps' ? 'wide' : prev === 'wide' ? 'orbit' : 'fps'
      stageStateRef.current.prologueCamera = next
      return next
    })
  }, [])

  const handleSelectCameraPreset = useCallback((preset: StageCameraPreset) => {
    stageStateRef.current.cameraPreset = preset
    setCameraPreset(preset)
  }, [])

  const handleCycleCameraPreset = useCallback(() => {
    setCameraPreset((prev) => {
      const next: StageCameraPreset =
        prev === 'editorial' ? 'macro' : prev === 'macro' ? 'dorsal' : 'editorial'
      stageStateRef.current.cameraPreset = next
      return next
    })
  }, [])

  const handleSkipPrologue = useCallback(() => {
    prologueHoldDirRef.current = 0
    prologueTargetRef.current = 1
    prologueProgressRef.current = 1
    stageStateRef.current.prologueProgress = 1
    setPrologueMode('done')
    motionRef.current?.lenis.start()
  }, [])

  const handleReplayPrologue = useCallback(() => {
    navJumpTimersRef.current.forEach((id) => window.clearTimeout(id))
    navJumpTimersRef.current = []
    if (navVeilRef.current) {
      navVeilRef.current.style.transition = ''
      navVeilRef.current.style.opacity = '0'
    }
    const lenis = motionRef.current?.lenis
    lenis?.stop()
    window.scrollTo(0, 0)
    lenis?.scrollTo(0, { immediate: true, force: true })
    ScrollTrigger.update()
    totalProgressRef.current = 0
    const s = stageStateRef.current
    s.atlasBlend = 0
    s.morphBridgeProgress = 0
    s.capsuleBlend = 0
    s.capsuleProgress = 0
    s.manifestoBlend = 0
    s.manifestoProgress = 0
    s.finaleBlend = 0
    s.prologueProgress = 0
    snapLightRef.current = true
    prologueHoldDirRef.current = 0
    prologueTargetRef.current = 0
    prologueProgressRef.current = 0
    stageRef.current?.snapLoopToHero()
    setPrologueMode('active')
  }, [])

  useEffect(() => {
    if (prologueMode === 'done') {
      prologueHoldDirRef.current = 0
      prologueTargetRef.current = 1
      prologueProgressRef.current = 1
      stageStateRef.current.prologueProgress = 1
      motionRef.current?.lenis.start()
      return
    }

    motionRef.current?.lenis.stop()

    // Tamamen kullanıcı kontrollü uzun, nefes alan 4-perdeli sinematik yürüyüş (~15 sn baştan sona)
    const WALK_HOLD_SPEED = 0.066
    const off = onFrame(({ deltaTime }) => {
      const dt = Math.min(0.05, Math.max(0.001, deltaTime / 1000))
      const holdDir = prologueHoldDirRef.current
      if (holdDir !== 0) {
        prologueTargetRef.current = Math.max(
          0,
          Math.min(1, prologueTargetRef.current + holdDir * WALK_HOLD_SPEED * dt),
        )
      }

      const cur = prologueProgressRef.current
      const target = prologueTargetRef.current
      const next = cur + (target - cur) * (1 - Math.exp(-5.8 * dt))
      prologueProgressRef.current = next
      stageStateRef.current.prologueProgress = next

      // Kullanıcı korteks çıkışına kadar yürüyüp %98.4'ü geçince Hero'ya pürüzsüz devir + 550ms ivme emici!
      if (next >= 0.984 && target >= 0.99) {
        prologueHoldDirRef.current = 0
        prologueTargetRef.current = 1
        prologueProgressRef.current = 1
        stageStateRef.current.prologueProgress = 1
        loopCooldownUntilRef.current = performance.now() + 550
        setPrologueMode('done')
        window.scrollTo(0, 0)
        motionRef.current?.lenis.scrollTo(0, { immediate: true, force: true })
        motionRef.current?.lenis.start()
      }
    }, ORDER.animation)

    return () => off()
  }, [prologueMode])

  // Tek Tempus v1 + Lenis + GSAP ScrollTrigger yaşam döngüsü
  useEffect(() => {
    const runtime = createMotion()
    motionRef.current = runtime
    if (prologueProgressRef.current < 0.995) {
      runtime.lenis.stop()
    }

    const onScroll = ({ progress }: { progress: number }) => {
      totalProgressRef.current = progress
    }
    runtime.lenis.on('scroll', onScroll)

    const rafId = window.requestAnimationFrame(() => setMountStage(true))
    return () => {
      window.cancelAnimationFrame(rafId)
      runtime.lenis.off('scroll', onScroll)
      runtime.destroy()
      motionRef.current = null
    }
  }, [])

  // Mineral Obsidyen (#0B0D0E) <-> Klinik Arşiv Kağıdı (#F4F2EC) pürüzsüz renk geçişi
  useEffect(() => {
    const root = worldRef.current
    if (!root) return

    let smLight = 0
    let lastKey = ''
    let lastDark = true

    const off = onFrame(({ deltaTime }) => {
      const dt = Math.min(0.05, Math.max(0.001, deltaTime / 1000))
      const k = 1 - Math.exp(-6.5 * dt)
      const s = stageStateRef.current

      const targetLight =
        Math.min(1, Math.max(0, s.manifestoBlend)) *
        Math.min(1, Math.max(0, 1 - s.finaleBlend * 1.75))
      if (snapLightRef.current) {
        smLight = targetLight
        snapLightRef.current = false
      } else {
        smLight += (targetLight - smLight) * k
      }

      const t = sstep(0.28, 0.86, smLight)
      const bg = mixRgb(CARBON, PAPER, t)
      const tf = sstep(0.32, 0.68, t)
      const fg = mixRgb(FG_DARK.fg, FG_LIGHT.fg, tf)
      const soft = mixRgb(FG_DARK.soft, FG_LIGHT.soft, tf)
      const muted = mixRgb(FG_DARK.muted, FG_LIGHT.muted, tf)

      const key = `${fmt(bg)}|${fmt(fg)}`
      if (key !== lastKey) {
        lastKey = key
        root.style.setProperty('--bg-rgb', fmt(bg))
        root.style.setProperty('--fg-rgb', fmt(fg))
        root.style.setProperty('--soft-rgb', fmt(soft))
        root.style.setProperty('--muted-rgb', fmt(muted))
      }

      const isDark = t < 0.5
      if (isDark !== lastDark) {
        lastDark = isDark
        setDarkChrome(isDark)
      }

      // YOK OLAN ŞABLONLAR (Scroll-sync optik çözünme: butonlar ve kartlar asla üstte boşta kalmaz!)
      const isDesktop = window.innerWidth >= 1024

      // 1) Hero metni Atlas'a inerken 3D beyin geçişine yol vererek yumuşakça çözünür
      if (heroContentRef.current && prologueProgressRef.current >= 0.995) {
        const heroOut = sstep(0.14, 0.58, s.atlasBlend)
        if (heroOut > 0.005) {
          heroContentRef.current.style.opacity = (1 - heroOut).toFixed(3)
          heroContentRef.current.style.transform = `translate3d(0, ${(-heroOut * 22).toFixed(1)}px, 0)`
          heroContentRef.current.style.filter = `blur(${(heroOut * 5.5).toFixed(1)}px)`
        } else if (heroContentRef.current.style.filter) {
          heroContentRef.current.style.opacity = ''
          heroContentRef.current.style.transform = ''
          heroContentRef.current.style.filter = ''
        }
      }

      // 2) Atlas üst başlığı, kartı ve alt buton barı köprü başlarken yerinde çözünüp 3D eksene akar!
      if (atlasUiRef.current) {
        const atlasOut = isDesktop ? sstep(0.0, 0.22, s.morphBridgeProgress) : 0
        if (atlasOut > 0.004) {
          atlasUiRef.current.style.opacity = (1 - atlasOut).toFixed(3)
          atlasUiRef.current.style.transform = `translate3d(0, ${(atlasOut * 16).toFixed(1)}px, 0) scale(${(1 - atlasOut * 0.04).toFixed(4)})`
          atlasUiRef.current.style.filter = `blur(${(atlasOut * 9.5).toFixed(1)}px)`
          atlasUiRef.current.style.pointerEvents = atlasOut > 0.35 ? 'none' : ''
        } else if (atlasUiRef.current.style.opacity || atlasUiRef.current.style.filter) {
          atlasUiRef.current.style.opacity = ''
          atlasUiRef.current.style.transform = ''
          atlasUiRef.current.style.filter = ''
          atlasUiRef.current.style.pointerEvents = ''
        }
      }

      // 3) Köprü alt fısıltı satırı yalnızca orta aralıkta nefes alır
      if (bridgeLabelRef.current) {
        const bp = s.morphBridgeProgress
        const bVis = sstep(0.14, 0.34, bp) * (1 - sstep(0.68, 0.9, bp))
        bridgeLabelRef.current.style.opacity = bVis.toFixed(3)
        bridgeLabelRef.current.style.transform = `translate3d(0, ${((1 - bVis) * 10).toFixed(1)}px, 0)`
      }

      // 4) Kapsül alt dock'u beyaz arşiv kağıdı gelmeden önce zarifçe eriyip kaybolur
      if (capsuleDockRef.current) {
        const dockOut = sstep(0.02, 0.26, s.manifestoBlend)
        if (dockOut > 0.004) {
          capsuleDockRef.current.style.opacity = (1 - dockOut).toFixed(3)
          capsuleDockRef.current.style.transform = `translate3d(0, ${(dockOut * 14).toFixed(1)}px, 0)`
          capsuleDockRef.current.style.filter = `blur(${(dockOut * 7.5).toFixed(1)}px)`
          capsuleDockRef.current.style.pointerEvents = dockOut > 0.35 ? 'none' : ''
        } else if (capsuleDockRef.current.style.opacity || capsuleDockRef.current.style.filter) {
          capsuleDockRef.current.style.opacity = ''
          capsuleDockRef.current.style.transform = ''
          capsuleDockRef.current.style.filter = ''
          capsuleDockRef.current.style.pointerEvents = ''
        }
      }

      // 5) Beyaz bölüm 3D Mürekkep Vitrini DOM koordinat kilidi (simülatör arkasına ASLA düşmez!)
      if (isDesktop && s.manifestoBlend > 0.05 && manifestoSlotRef.current) {
        const rect = manifestoSlotRef.current.getBoundingClientRect()
        const vw = Math.max(1, window.innerWidth)
        const vh = Math.max(1, window.innerHeight)
        const cx = rect.left + rect.width * 0.5
        const cy = rect.top + rect.height * 0.48
        s.manifestoSlotNdcX = (cx / vw) * 2 - 1
        s.manifestoSlotNdcY = -(cy / vh) * 2 + 1
        // Vitrinin üst veya alt kenarı görüş penceresinden çıkarken yumuşakça süzülüp çözünür
        const enterFromBottom = sstep(vh * 0.96, vh * 0.64, rect.top)
        const exitThroughTop = sstep(vh * 0.14, vh * 0.42, rect.bottom)
        s.manifestoSlotVis = enterFromBottom * exitThroughTop
      } else {
        s.manifestoSlotVis = 0
      }
    }, ORDER.animation)

    return () => off()
  }, [])

  // 4 Perdelik ScrollTrigger Koreografisi
  useEffect(() => {
    const triggers: ScrollTrigger[] = []

    if (atlasSecRef.current) {
      triggers.push(
        ScrollTrigger.create({
          trigger: atlasSecRef.current,
          start: 'top 90%',
          end: 'top 18%',
          scrub: true,
          onUpdate: (self) => {
            stageStateRef.current.atlasBlend = self.progress
          },
        }),
      )
    }

    if (morphBridgeRef.current) {
      triggers.push(
        ScrollTrigger.create({
          trigger: morphBridgeRef.current,
          start: 'top 98%',
          end: 'bottom 35%',
          scrub: true,
          onUpdate: (self) => {
            stageStateRef.current.morphBridgeProgress = self.progress
          },
        }),
      )
    }

    if (capsuleSecRef.current) {
      triggers.push(
        ScrollTrigger.create({
          trigger: capsuleSecRef.current,
          start: 'top 92%',
          end: 'top 25%',
          scrub: true,
          onUpdate: (self) => {
            stageStateRef.current.capsuleBlend = self.progress
          },
        }),
      )

      triggers.push(
        ScrollTrigger.create({
          trigger: capsuleSecRef.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: true,
          onUpdate: (self) => {
            const p = self.progress
            stageStateRef.current.capsuleProgress = p
            const beatIdx = p < 0.34 ? 0 : p < 0.68 ? 1 : 2
            setCapsuleBeatIdx((prev) => (prev === beatIdx ? prev : beatIdx))
            if (performance.now() > manualProfileUntilRef.current) {
              const autoProfile: CapsuleProfile['id'] =
                beatIdx === 0 ? 'gamma' : beatIdx === 1 ? 'theta' : 'delta'
              if (stageStateRef.current.capsuleProfile !== autoProfile) {
                stageStateRef.current.capsuleProfile = autoProfile
                setCapsuleProfile(autoProfile)
              }
            }
          },
        }),
      )
    }

    if (manifestoSecRef.current) {
      triggers.push(
        ScrollTrigger.create({
          trigger: manifestoSecRef.current,
          start: 'top 98%',
          end: 'top 24%',
          scrub: true,
          onUpdate: (self) => {
            stageStateRef.current.manifestoBlend = self.progress
          },
        }),
      )

      triggers.push(
        ScrollTrigger.create({
          trigger: manifestoSecRef.current,
          start: 'top 72%',
          end: 'bottom 30%',
          scrub: true,
          onUpdate: (self) => {
            const p = self.progress
            stageStateRef.current.manifestoProgress = p
            if (performance.now() > manualRowHoverUntilRef.current) {
              const rowCount = SITE_CONFIG.manifesto.rows.length
              const autoIdx = Math.min(rowCount - 1, Math.max(0, Math.floor(p * rowCount)))
              if (stageStateRef.current.manifestoRow !== autoIdx) {
                stageStateRef.current.manifestoRow = autoIdx
                setHoveredArchIdx(autoIdx)
              }
            }
          },
        }),
      )
    }

    if (finaleSecRef.current) {
      triggers.push(
        ScrollTrigger.create({
          trigger: finaleSecRef.current,
          start: 'top 95%',
          end: 'top 42%',
          scrub: true,
          onUpdate: (self) => {
            stageStateRef.current.finaleBlend = self.progress
          },
        }),
      )
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKey)

    return () => {
      triggers.forEach((t) => t.kill())
      navJumpTimersRef.current.forEach((id) => window.clearTimeout(id))
      navJumpTimersRef.current = []
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  const triggerInfiniteLoop = useCallback(() => {
    const lenis = motionRef.current?.lenis
    const s = stageStateRef.current
    s.atlasBlend = 0
    s.morphBridgeProgress = 0
    s.capsuleBlend = 0
    s.capsuleProgress = 0
    s.manifestoBlend = 0
    s.manifestoProgress = 0
    s.finaleBlend = 0
    s.finaleSymbol = 'question'
    snapLightRef.current = true
    setFinaleSymbol('question')
    stageRef.current?.snapLoopToHero()

    if (finaleContentRef.current) {
      finaleContentRef.current.style.opacity = ''
      finaleContentRef.current.style.transform = ''
    }
    if (loopBarRef.current) {
      loopBarRef.current.style.transform = 'scaleX(0)'
    }

    loopCooldownUntilRef.current = performance.now() + 480
    if (loopRestartTimerRef.current !== null) {
      window.clearTimeout(loopRestartTimerRef.current)
    }

    lenis?.stop()
    window.scrollTo(0, 0)
    lenis?.scrollTo(0, { immediate: true, force: true })
    ScrollTrigger.update()
    totalProgressRef.current = 0

    heroContentRef.current?.animate(
      [
        { opacity: 0.15, transform: 'translate3d(0, 24px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ],
      { duration: 480, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    )

    loopRestartTimerRef.current = window.setTimeout(() => {
      window.scrollTo(0, 0)
      lenis?.scrollTo(0, { immediate: true, force: true })
      ScrollTrigger.update()
      totalProgressRef.current = 0
      if (!uiBlockedRef.current) lenis?.start()
      loopRestartTimerRef.current = null
    }, 480)
  }, [])

  useEffect(() => {
    let charge = 0
    let looping = false
    let loopReleaseTimer: number | null = null
    let touchStartY = 0

    const isAtBottom = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight
      return (
        maxScroll > 200 &&
        (window.scrollY >= maxScroll - 36 || totalProgressRef.current >= 0.985)
      )
    }

    const addCharge = (amount: number) => {
      if (looping || !isAtBottom()) return
      charge = Math.min(1, charge + amount)
      if (charge >= 1) {
        looping = true
        charge = 0
        triggerInfiniteLoop()
        if (loopReleaseTimer !== null) window.clearTimeout(loopReleaseTimer)
        loopReleaseTimer = window.setTimeout(() => {
          looping = false
          loopReleaseTimer = null
        }, 900)
      }
    }

    const onWheel = (e: WheelEvent) => {
      if (uiBlockedRef.current) return
      if (performance.now() < loopCooldownUntilRef.current) {
        e.preventDefault()
        return
      }
      if (e.deltaY > 6 && isAtBottom()) {
        addCharge(Math.max(0.34, Math.min(0.48, e.deltaY / 220)))
      } else if (e.deltaY < -4) {
        charge = Math.max(0, charge - 0.4)
      }
    }

    const onTouchStart = (e: TouchEvent) => {
      touchStartY = e.touches[0]?.clientY ?? 0
    }

    const onTouchMove = (e: TouchEvent) => {
      if (uiBlockedRef.current) return
      const y = e.touches[0]?.clientY ?? touchStartY
      const dy = touchStartY - y
      if (dy > 24 && isAtBottom()) {
        addCharge(0.35)
        touchStartY = y
      }
    }

    let lastPaintedCharge = -1
    const off = onFrame(({ deltaTime }) => {
      const dt = Math.min(0.05, Math.max(0.001, deltaTime / 1000))
      if (charge > 0) {
        charge = Math.max(0, charge - dt * 0.55)
      }
      if (Math.abs(charge - lastPaintedCharge) > 0.001) {
        lastPaintedCharge = charge
        if (loopBarRef.current) {
          loopBarRef.current.style.transform = `scaleX(${charge.toFixed(3)})`
        }
        if (finaleContentRef.current && !looping) {
          if (charge > 0.002) {
            const liftPx = charge * 24
            const alpha = 1 - charge * 0.72
            finaleContentRef.current.style.transform = `translate3d(0, ${(-liftPx).toFixed(1)}px, 0)`
            finaleContentRef.current.style.opacity = alpha.toFixed(3)
          } else {
            finaleContentRef.current.style.transform = ''
            finaleContentRef.current.style.opacity = ''
          }
        }
      }
    }, ORDER.animation)

    window.addEventListener('wheel', onWheel, { passive: false, capture: true })
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    return () => {
      off()
      if (loopRestartTimerRef.current !== null) {
        window.clearTimeout(loopRestartTimerRef.current)
      }
      if (loopReleaseTimer !== null) {
        window.clearTimeout(loopReleaseTimer)
      }
      window.removeEventListener('wheel', onWheel, { capture: true })
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
    }
  }, [triggerInfiniteLoop])

  const selectCapsuleProfileManually = useCallback((id: CapsuleProfile['id']) => {
    manualProfileUntilRef.current = performance.now() + 4500
    stageStateRef.current.capsuleProfile = id
    setCapsuleProfile(id)
  }, [])

  const handleSelectCapsuleBeat = useCallback((idx: number) => {
    const sec = capsuleSecRef.current
    if (!sec) return
    const clamped = Math.max(0, Math.min(2, idx))
    setCapsuleBeatIdx(clamped)
    const secTop = sec.getBoundingClientRect().top + window.scrollY
    const scrollable = Math.max(0, sec.offsetHeight - window.innerHeight)
    const ratio = clamped === 0 ? 0.08 : clamped === 1 ? 0.5 : 0.92
    const targetY = secTop + scrollable * ratio
    const lenis = motionRef.current?.lenis
    if (lenis) {
      lenis.scrollTo(targetY, { duration: 0.9, force: true })
    } else {
      window.scrollTo({ top: targetY })
    }
  }, [])

  const handleJump = useCallback((href: string) => {
    setMobileOpen(false)
    setFormulaModalOpen(false)
    const lenis = motionRef.current?.lenis
    if (prologueProgressRef.current >= 0.995) {
      lenis?.start()
    }

    const targetEl = href === '#hero' ? null : (document.querySelector(href) as HTMLElement | null)
    const targetY =
      href === '#hero'
        ? 0
        : targetEl
          ? Math.max(0, targetEl.getBoundingClientRect().top + window.scrollY)
          : 0
    const jumpDist = Math.abs(targetY - window.scrollY)

    // Uzak sekmelere geçişte ara bölümlerin bir anlığına ekrana girmesini önleyen optik perde + anlık 3D senkron!
    if (jumpDist > window.innerHeight * 1.1 && navVeilRef.current) {
      navJumpTimersRef.current.forEach((id) => window.clearTimeout(id))
      navJumpTimersRef.current = []

      const veil = navVeilRef.current
      veil.style.backgroundColor = href === '#manifesto' ? '#F4F2EC' : '#0B0D0E'
      veil.style.transition = 'opacity 190ms cubic-bezier(0.22, 1, 0.36, 1)'
      veil.style.opacity = '1'
      lenis?.stop()

      const t1 = window.setTimeout(() => {
        window.scrollTo(0, targetY)
        lenis?.scrollTo(targetY, { immediate: true, force: true })
        ScrollTrigger.update()
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
        totalProgressRef.current = Math.max(0, Math.min(1, targetY / maxScroll))
        stageRef.current?.snapToState(stageStateRef.current)
        snapLightRef.current = true
        if (prologueProgressRef.current >= 0.995) {
          lenis?.start()
        }

        const t2 = window.setTimeout(() => {
          veil.style.transition = 'opacity 340ms cubic-bezier(0.16, 1, 0.3, 1)'
          veil.style.opacity = '0'
        }, 45)
        navJumpTimersRef.current.push(t2)
      }, 200)
      navJumpTimersRef.current.push(t1)
      return
    }

    if (href === '#hero') {
      lenis?.scrollTo(0, { duration: 1.15, force: true })
      return
    }
    if (targetEl && lenis) {
      lenis.scrollTo(targetEl, { duration: 1.15, force: true })
    } else if (targetEl) {
      targetEl.scrollIntoView()
    }
  }, [])

  const handleSelectRegion = useCallback(
    (idx: number, jumpToAtlas = false) => {
      const count = SITE_CONFIG.atlas.regions.length
      const next = ((idx % count) + count) % count
      setActiveRegion(next)
      stageStateRef.current.activeRegion = next
      if (jumpToAtlas) {
        const rect = atlasSecRef.current?.getBoundingClientRect()
        const isAtlasVisible = rect
          ? rect.top <= window.innerHeight * 0.35 && rect.bottom >= window.innerHeight * 0.5
          : false
        if (!isAtlasVisible) {
          handleJump('#atlas')
        }
      }
    },
    [handleJump],
  )

  const handleHotspots = useCallback((pins: ReadonlyArray<ProjectedHotspot>) => {
    hotspotOverlayRef.current?.sync(pins)
  }, [])

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if (uiBlockedRef.current) return
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return

      if (e.key >= '1' && e.key <= '5') {
        const s = stageStateRef.current
        const inCapsule = s.capsuleBlend > 0.45 && s.manifestoBlend < 0.25 && s.finaleBlend < 0.2
        // Kapsül bölümündeyken 1–5 tuşları kullanıcıyı yukarı atmadan eliptik yörüngeyi canlı şekillendirir
        handleSelectRegion(Number(e.key) - 1, !inCapsule)
      } else if (e.key === 'ArrowRight' && stageStateRef.current.atlasBlend > 0.35) {
        handleSelectRegion(stageStateRef.current.activeRegion + 1)
      } else if (e.key === 'ArrowLeft' && stageStateRef.current.atlasBlend > 0.35) {
        handleSelectRegion(stageStateRef.current.activeRegion - 1)
      } else if (e.key === 'c' || e.key === 'C') {
        handleCycleCameraPreset()
      }
    }
    window.addEventListener('keydown', onShortcut)
    return () => window.removeEventListener('keydown', onShortcut)
  }, [handleSelectRegion, handleCycleCameraPreset])

  const handleBrainDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button, a, input')) return
    brainDragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY }
  }, [])

  const handleBrainMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const drag = brainDragRef.current
    if (!drag.active) return
    const dx = e.clientX - drag.lastX
    const dy = e.clientY - drag.lastY
    drag.lastX = e.clientX
    drag.lastY = e.clientY
    stageRef.current?.orbitBrain(dx, dy)
  }, [])

  const handleBrainUp = useCallback(() => {
    brainDragRef.current.active = false
  }, [])

  const handleCapsuleDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return
    capsuleDragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY }
  }, [])

  const handleCapsuleMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const drag = capsuleDragRef.current
    if (!drag.active) return
    const dx = e.clientX - drag.lastX
    const dy = e.clientY - drag.lastY
    drag.lastX = e.clientX
    drag.lastY = e.clientY
    stageRef.current?.flingCapsule(dx, dy)
  }, [])

  const handleCapsuleUp = useCallback(() => {
    capsuleDragRef.current.active = false
  }, [])

  const qrValue = useMemo(() => {
    if (SITE_CONFIG.brand.qrUrl) return SITE_CONFIG.brand.qrUrl
    return `https://${SITE_CONFIG.brand.verifyDisplayUrl}`
  }, [])

  return (
    <div
      ref={worldRef}
      className={`world relative min-h-svh ${!motionEnabled ? 'motion-off' : ''}`}
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-full focus:bg-[#F2F1ED] focus:px-4 focus:py-2 focus:text-xs focus:font-medium focus:text-[#0B0D0E]"
      >
        İçeriğe geç
      </a>

      {/* Dünya Zemini (z-0) — 100lvh ile iOS Safari adres çubuğu hareketinde alt boşluk/siyah şerit oluşmaz */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 z-0 h-lvh w-full"
        style={{ backgroundColor: 'rgb(var(--bg-rgb))' }}
      />

      {/* Tek Sabit WebGL2 3D Tuvali (z-10) — sabit 100lvh yüksekliğiyle iOS kaydırmasında yeniden boyutlanma/siyah kare SIFIR */}
      <div className="pointer-events-none fixed top-0 left-0 z-10 h-lvh w-full overflow-hidden">
        <Suspense fallback={null}>
          {mountStage && (
            <LazyOpticalStage
              ref={stageRef}
              stateRef={stageStateRef}
              onReady={() => setStageReady(true)}
              onHotspots={handleHotspots}
            />
          )}
        </Suspense>
      </div>

      {/* 3D Beyin Loblarına Kilitli Tıklanabilir Noktalar (z-30) */}
      <BrainHotspotOverlay
        ref={hotspotOverlayRef}
        activeRegion={activeRegion}
        onSelectRegion={(idx) => handleSelectRegion(idx, true)}
      />

      <TimelineRuler
        progressRef={totalProgressRef}
        darkSurface={darkChrome}
        visible={prologueMode === 'done'}
        onJumpSection={handleJump}
      />
      {/* Üst menüden uzak kategoriye atlarken ara sahne parlamasını yok eden optik geçiş perdesi (navbar altında z-[35]) */}
      <div
        ref={navVeilRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[35] opacity-0"
        style={{ backgroundColor: '#0B0D0E' }}
      />
      <SynapticPrologueOverlay
        ready={stageReady}
        mode={prologueMode}
        cameraMode={prologueCamera}
        progressRef={prologueProgressRef}
        onNudgeWalk={handleNudgeWalk}
        onSetHoldWalk={handleSetHoldWalk}
        onCycleCamera={handleCyclePrologueCamera}
        onSkip={handleSkipPrologue}
      />
      <ClinicalFormulaModal open={formulaModalOpen} onClose={() => setFormulaModalOpen(false)} />

      <SiteHeader
        prologueMode={prologueMode}
        mobileOpen={mobileOpen}
        onToggleMobile={() => setMobileOpen((v) => !v)}
        onJump={handleJump}
        onOpenCoa={() => setFormulaModalOpen(true)}
        onReplayPrologue={handleReplayPrologue}
      />

      <main id="main" className="relative z-20">
        <HeroSection
          prologueMode={prologueMode}
          heroContentRef={heroContentRef}
          onJump={handleJump}
          onOpenCoa={() => setFormulaModalOpen(true)}
          onReplayPrologue={handleReplayPrologue}
          onBrainDown={handleBrainDown}
          onBrainMove={handleBrainMove}
          onBrainUp={handleBrainUp}
        />

        <AtlasSection
          atlasSecRef={atlasSecRef}
          atlasUiRef={atlasUiRef}
          activeRegion={activeRegion}
          cameraPreset={cameraPreset}
          motionEnabled={motionEnabled}
          onSelectRegion={(idx) => handleSelectRegion(idx)}
          onSelectCameraPreset={handleSelectCameraPreset}
          onBrainDown={handleBrainDown}
          onBrainMove={handleBrainMove}
          onBrainUp={handleBrainUp}
        />

        <CapsuleSection
          morphBridgeRef={morphBridgeRef}
          bridgeLabelRef={bridgeLabelRef}
          capsuleSecRef={capsuleSecRef}
          capsuleDockRef={capsuleDockRef}
          capsuleProfile={capsuleProfile}
          activeBeatIdx={capsuleBeatIdx}
          cameraPreset={cameraPreset}
          onSelectProfile={selectCapsuleProfileManually}
          onSelectBeat={handleSelectCapsuleBeat}
          onSelectCameraPreset={handleSelectCameraPreset}
          onCapsuleDown={handleCapsuleDown}
          onCapsuleMove={handleCapsuleMove}
          onCapsuleUp={handleCapsuleUp}
        />

        <ManifestoSection
          manifestoSecRef={manifestoSecRef}
          manifestoSlotRef={manifestoSlotRef}
          hoveredArchIdx={hoveredArchIdx}
          onSelectRow={(idx) => {
            manualRowHoverUntilRef.current = performance.now() + 2600
            stageStateRef.current.manifestoRow = idx
            setHoveredArchIdx(idx)
          }}
          onGoalChange={(rowIdx) => {
            manualRowHoverUntilRef.current = performance.now() + 4000
            stageStateRef.current.manifestoRow = rowIdx
            setHoveredArchIdx(rowIdx)
          }}
          onInspectLobe={(lobeIdx) => handleSelectRegion(lobeIdx, true)}
          onOpenCoa={() => setFormulaModalOpen(true)}
        />

        <FinaleSection
          finaleSecRef={finaleSecRef}
          finaleContentRef={finaleContentRef}
          loopBarRef={loopBarRef}
          qrValue={qrValue}
          motionEnabled={motionEnabled}
          finaleSymbol={finaleSymbol}
          onSelectSymbol={(sym) => {
            stageStateRef.current.finaleSymbol = sym
            setFinaleSymbol(sym)
          }}
          onToggleMotion={() => setMotionEnabled((v) => !v)}
          onOpenCoa={() => setFormulaModalOpen(true)}
          onJumpTop={() => handleJump('#hero')}
          onTriggerLoop={triggerInfiniteLoop}
          onBrainDown={handleBrainDown}
          onBrainMove={handleBrainMove}
          onBrainUp={handleBrainUp}
        />
      </main>
    </div>
  )
}

export default App
