import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { BrainHotspotOverlay } from './components/BrainHotspotOverlay'
import type { BrainHotspotOverlayHandle } from './components/BrainHotspotOverlay'
import { FluidCursor } from './components/FluidCursor'
import { IntroVeil } from './components/IntroVeil'
import { NeuralOscilloscope } from './components/NeuralOscilloscope'
import { QrBadge } from './components/QrBadge'
import { Reveal, RevealLines } from './components/Reveal'
import { ScrambleText } from './components/ScrambleText'
import { TimelineRuler } from './components/TimelineRuler'
import { SITE_CONFIG } from './content/projectConfig'
import type { CapsuleProfile } from './content/projectConfig'
import { createMotion } from './engine/motion'
import type { Motion } from './engine/motion'
import { ORDER, onFrame } from './engine/ticker'
import type { OpticalStageHandle } from './components/OpticalStageCanvas'
import type { CortexStageState, ProjectedHotspot } from './scene/OpticalGlassStage'

const LazyOpticalStage = lazy(() => import('./components/OpticalStageCanvas'))

type RGB = [number, number, number]

const CARBON: RGB = [14, 16, 18]
const PAPER: RGB = [242, 241, 236]
const FG_DARK = { fg: [244, 245, 242], soft: [186, 190, 194], muted: [132, 138, 144] } as const
const FG_LIGHT = { fg: [17, 18, 20], soft: [68, 72, 78], muted: [110, 115, 122] } as const

const MANIFESTO_ROW_ACCENTS = [
  { pillHex: '#D2FF00', ruleHex: '#4D7C0F' },
  { pillHex: '#F5B952', ruleHex: '#B47412' },
  { pillHex: '#5EEAD4', ruleHex: '#0F766E' },
  { pillHex: '#D2FF00', ruleHex: '#3F6212' },
] as const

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
  const [stimulusRate, setStimulusRate] = useState(1.0)
  const [capsuleProfile, setCapsuleProfile] = useState<CapsuleProfile['id']>('gamma')
  const [hoveredArchIdx, setHoveredArchIdx] = useState<number>(0)
  const [motionEnabled, setMotionEnabled] = useState(true)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  const worldRef = useRef<HTMLDivElement>(null)
  const heroContentRef = useRef<HTMLDivElement>(null)
  const finaleContentRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<OpticalStageHandle>(null)
  const hotspotOverlayRef = useRef<BrainHotspotOverlayHandle>(null)
  const scrollPctRef = useRef<HTMLSpanElement>(null)
  const loopBarRef = useRef<HTMLDivElement>(null)
  const manifestoRailRef = useRef<HTMLDivElement>(null)
  const manualRowHoverUntilRef = useRef(0)
  const manualProfileUntilRef = useRef(0)
  const motionRef = useRef<Motion | null>(null)
  const totalProgressRef = useRef(0)

  const brainDragRef = useRef({ active: false, lastX: 0, lastY: 0 })
  const capsuleDragRef = useRef({ active: false, lastX: 0, lastY: 0 })

  const atlasSecRef = useRef<HTMLElement>(null)
  const morphBridgeRef = useRef<HTMLElement>(null)
  const capsuleSecRef = useRef<HTMLElement>(null)
  const manifestoSecRef = useRef<HTMLElement>(null)
  const finaleSecRef = useRef<HTMLElement>(null)

  const stageStateRef = useRef<CortexStageState>({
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
    finaleBlend: 0,
    pointerX: 0,
    pointerY: 0,
    motionEnabled: true,
  })

  useEffect(() => {
    const s = stageStateRef.current
    s.activeRegion = activeRegion
    s.stimulusRate = stimulusRate
    s.capsuleProfile = capsuleProfile
    s.manifestoRow = hoveredArchIdx
    s.motionEnabled = motionEnabled
  }, [activeRegion, stimulusRate, capsuleProfile, hoveredArchIdx, motionEnabled])

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      stageStateRef.current.pointerX = (e.clientX / window.innerWidth) * 2 - 1
      stageStateRef.current.pointerY = -(e.clientY / window.innerHeight) * 2 + 1
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  // Tek Tempus v1 + Lenis + GSAP ScrollTrigger yaşam döngüsü
  useEffect(() => {
    const runtime = createMotion()
    motionRef.current = runtime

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

  // DÜNYA RENGİ DÖNGÜSÜ (Mat Karbon #0E1012 <-> Sıcak Galeri Kağıdı #F2F1EC <-> Mat Karbon)
  useEffect(() => {
    const root = worldRef.current
    if (!root) return

    let smLight = 0
    let lastKey = ''
    let lastDark = true
    let lastPctText = ''

    const off = onFrame(({ deltaTime }) => {
      const dt = Math.min(0.05, Math.max(0.001, deltaTime / 1000))
      const k = 1 - Math.exp(-6.5 * dt)
      const s = stageStateRef.current

      const pctStr = `${String(Math.round(totalProgressRef.current * 100)).padStart(2, '0')}%`
      if (scrollPctRef.current && pctStr !== lastPctText) {
        lastPctText = pctStr
        scrollPctRef.current.textContent = pctStr
      }

      if (manifestoRailRef.current && s.manifestoBlend > 0.01) {
        const shiftX = -s.manifestoProgress * 180
        manifestoRailRef.current.style.transform = `translate3d(${shiftX.toFixed(1)}px, 0, 0)`
      }

      const targetLight =
        Math.min(1, Math.max(0, s.manifestoBlend)) *
        Math.min(1, Math.max(0, 1 - s.finaleBlend * 1.75))
      smLight += (targetLight - smLight) * k

      // Beyaz sayfaya geçiş eğrisi WebGL topografik sahnesiyle birebir aynı aralıkta (0.18 -> 0.82) akar!
      const t = sstep(0.18, 0.82, smLight)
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
          start: 'top 75%',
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
            // 3 kapsül gösterim alanı boyunca (01 Gamma -> 02 Theta -> 03 Delta) renk ve profil otomatik akar!
            if (performance.now() > manualProfileUntilRef.current) {
              const autoProfile: CapsuleProfile['id'] =
                p < 0.34 ? 'gamma' : p < 0.68 ? 'theta' : 'delta'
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
          start: 'top 82%',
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
            // Kullanıcı fareyle özel bir satırda değilse kaydırdıkça 01->04 ilkeleri sırayla canlanır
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
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  const loopCooldownUntilRef = useRef(0)
  const loopRestartTimerRef = useRef<number | null>(null)

  // EN ALTTA AŞAĞI KAYDIRINCA SİYAH PERDESİZ, 3D BEYNİN AYNI ŞEKİLDE KALDIĞI KESİNTİSİZ BAŞA DÖNÜŞ!
  const triggerInfiniteLoop = useCallback(() => {
    const lenis = motionRef.current?.lenis
    const s = stageStateRef.current
    // 3D beyin Finale'de zaten Hero ile birebir aynı konum/ölçek/renkte -> sadece ara sahne ağırlıklarını sıfırla!
    s.atlasBlend = 0
    s.morphBridgeProgress = 0
    s.capsuleBlend = 0
    s.capsuleProgress = 0
    s.manifestoBlend = 0
    s.manifestoProgress = 0
    s.finaleBlend = 0
    stageRef.current?.snapLoopToHero()

    if (finaleContentRef.current) {
      finaleContentRef.current.style.opacity = ''
      finaleContentRef.current.style.transform = ''
    }
    if (loopBarRef.current) {
      loopBarRef.current.style.transform = 'scaleX(0)'
    }

    // Artık tekerlek/trackpad ivmesinin kullanıcıyı Hero'dan aşağı sürüklemesini 480ms em
    loopCooldownUntilRef.current = performance.now() + 480
    if (loopRestartTimerRef.current !== null) {
      window.clearTimeout(loopRestartTimerRef.current)
    }

    lenis?.stop()
    window.scrollTo(0, 0)
    lenis?.scrollTo(0, { immediate: true, force: true })
    ScrollTrigger.update()
    totalProgressRef.current = 0

    // 3D beyin tek bir kare bile kesilmeden dönerken yalnızca Hero tipografisi alttan akıcı biçimde yerine oturur
    heroContentRef.current?.animate(
      [
        { opacity: 0.15, transform: 'translate3d(0, 28px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ],
      { duration: 480, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    )

    loopRestartTimerRef.current = window.setTimeout(() => {
      window.scrollTo(0, 0)
      lenis?.scrollTo(0, { immediate: true, force: true })
      ScrollTrigger.update()
      totalProgressRef.current = 0
      lenis?.start()
      loopRestartTimerRef.current = null
    }, 480)
  }, [])

  useEffect(() => {
    let charge = 0
    let looping = false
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
        window.setTimeout(() => {
          looping = false
        }, 900)
      }
    }

    const onWheel = (e: WheelEvent) => {
      // Döngü yeni tetiklendiyse artık kaydırma ivmesini em ki Hero tam 00%'da dursun!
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
        // Siyah perde yerine: aşağı kaydırdıkça yalnızca Finale metni hafifçe yukarı akıp çözülür, 3D beyin kesintisiz kalır!
        if (finaleContentRef.current && !looping) {
          if (charge > 0.002) {
            const liftPx = charge * 26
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

  const handleJump = useCallback((href: string) => {
    setMobileOpen(false)
    if (href === '#hero') {
      motionRef.current?.lenis.scrollTo(0, { duration: 1.3 })
      return
    }
    const target = document.querySelector(href)
    if (target && motionRef.current) {
      motionRef.current.lenis.scrollTo(target as HTMLElement, { duration: 1.3 })
    } else if (target) {
      target.scrollIntoView()
    }
  }, [])

  const handleSelectRegion = useCallback(
    (idx: number, jumpToAtlas = false) => {
      const count = SITE_CONFIG.atlas.regions.length
      const next = ((idx % count) + count) % count
      setActiveRegion(next)
      stageStateRef.current.activeRegion = next
      if (jumpToAtlas && stageStateRef.current.atlasBlend < 0.45) {
        handleJump('#atlas')
      }
    },
    [handleJump],
  )

  const handleHotspots = useCallback((pins: ReadonlyArray<ProjectedHotspot>) => {
    hotspotOverlayRef.current?.sync(pins)
  }, [])

  // Temiz sunum klavye kısayolları: 1–5 lob seçimi, sol/sağ oklar
  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return

      if (e.key >= '1' && e.key <= '5') {
        handleSelectRegion(Number(e.key) - 1, true)
      } else if (e.key === 'ArrowRight' && stageStateRef.current.atlasBlend > 0.35) {
        handleSelectRegion(stageStateRef.current.activeRegion + 1)
      } else if (e.key === 'ArrowLeft' && stageStateRef.current.atlasBlend > 0.35) {
        handleSelectRegion(stageStateRef.current.activeRegion - 1)
      }
    }
    window.addEventListener('keydown', onShortcut)
    return () => window.removeEventListener('keydown', onShortcut)
  }, [handleSelectRegion])

  // 3D Beyin: yalnızca sessiz, pürüzsüz 360° yörünge sürüklemesi (tıklamada dalgalanma YOK)
  const handleBrainDown = (e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button, a, input')) return
    brainDragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY }
  }

  const handleBrainMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = brainDragRef.current
    if (!drag.active) return
    const dx = e.clientX - drag.lastX
    const dy = e.clientY - drag.lastY
    drag.lastX = e.clientX
    drag.lastY = e.clientY
    stageRef.current?.orbitBrain(dx, dy)
  }

  const handleBrainUp = () => {
    brainDragRef.current.active = false
  }

  // 3D Kapsül: tutup çevirerek 360° inceleme
  const handleCapsuleDown = (e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return
    capsuleDragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY }
  }

  const handleCapsuleMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = capsuleDragRef.current
    if (!drag.active) return
    const dx = e.clientX - drag.lastX
    const dy = e.clientY - drag.lastY
    drag.lastX = e.clientX
    drag.lastY = e.clientY
    stageRef.current?.flingCapsule(dx, dy)
  }

  const handleCapsuleUp = () => {
    capsuleDragRef.current.active = false
  }

  const qrValue = useMemo(() => {
    if (SITE_CONFIG.brand.qrUrl) return SITE_CONFIG.brand.qrUrl
    if (typeof window !== 'undefined') return window.location.href
    return 'https://axon-01.example/'
  }, [])

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(qrValue)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const currentRegion = SITE_CONFIG.atlas.regions[activeRegion]
  const currentProfile =
    SITE_CONFIG.capsule.profiles.find((p) => p.id === capsuleProfile) ??
    SITE_CONFIG.capsule.profiles[0]
  const liveCoherence = Math.min(99.4, 92.4 + (stimulusRate - 0.5) * 4.4)

  return (
    <div
      ref={worldRef}
      className={`world relative min-h-svh ${!motionEnabled ? 'motion-off' : ''}`}
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-full focus:bg-[#D2FF00] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-[#0E1012]"
      >
        İçeriğe geç
      </a>

      {/* DÜNYA ZEMİNİ (z-0) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{ backgroundColor: 'rgb(var(--bg-rgb))' }}
      />

      {/* TEK SABİT WEBGL2 3D TUVALİ (z-10) */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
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

      {/* 3D BEYİN LOBLARINA KİLİTLİ DOĞRUDAN TIKLANABİLİR PİNLER (z-30) */}
      <BrainHotspotOverlay
        ref={hotspotOverlayRef}
        activeRegion={activeRegion}
        onSelectRegion={(idx) => handleSelectRegion(idx, true)}
      />

      <TimelineRuler progressRef={totalProgressRef} darkSurface={darkChrome} />
      <FluidCursor motionEnabled={motionEnabled} />
      <IntroVeil ready={stageReady} />

      {/* SESSİZ LÜKS OFF+BRAND MİNİMAL ÜST BAR (z-40 — ses/efekt kalabalığı yok) */}
      <header className="fixed top-4 right-4 left-4 z-40 mx-auto max-w-[1380px]">
        <div className="hud-bar flex h-13 items-center justify-between rounded-full border px-3 pl-4 md:px-4 md:pl-5">
          <a
            href="#hero"
            onClick={(e) => {
              e.preventDefault()
              handleJump('#hero')
            }}
            className="inline-flex items-center gap-2.5"
          >
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#D2FF00]" />
            <span className="font-display text-sm font-semibold tracking-[0.14em] uppercase">
              {SITE_CONFIG.brand.name}
            </span>
            <span className="font-mono-code c-muted hidden text-[10px] tracking-[0.16em] lg:inline">
              //{' '}
              <span ref={scrollPctRef} className="tabular-nums">
                00%
              </span>
            </span>
          </a>

          <nav aria-label="Ana gezinme" className="hidden items-center gap-1 md:flex">
            {SITE_CONFIG.nav.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault()
                  handleJump(item.href)
                }}
                className="nav-link"
              >
                <span className="font-mono-code c-muted text-[10px]">{item.code}</span>
                <span>{item.label}</span>
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => handleJump('#atlas')}
              className="btn-volt cursor-pointer px-4 py-2"
            >
              <span>Atlas</span>
              <span aria-hidden="true">↗</span>
            </button>

            <button
              type="button"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((v) => !v)}
              className="nav-link cursor-pointer md:hidden"
            >
              {mobileOpen ? 'Kapat' : 'Menü'}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav
            aria-label="Mobil gezinme"
            className="hud-bar mt-2 flex flex-col gap-1 rounded-3xl border p-3 md:hidden"
          >
            {SITE_CONFIG.nav.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault()
                  handleJump(item.href)
                }}
                className="nav-link justify-between py-2.5"
              >
                <span>
                  <span className="font-mono-code c-muted mr-2 text-[10px]">{item.code}</span>
                  {item.label}
                </span>
                <span aria-hidden="true">→</span>
              </a>
            ))}
          </nav>
        )}
      </header>

      <main id="main" className="relative z-20">
        {/* =====================================================================
            PERDE 1 · HERO — MAT KARBON + NÖRO-TOPOGRAFİK KONTUR + PLATİN 3D BEYİN
           ===================================================================== */}
        <section
          id="hero"
          onPointerDown={handleBrainDown}
          onPointerMove={handleBrainMove}
          onPointerUp={handleBrainUp}
          onPointerLeave={handleBrainUp}
          className="c-fg relative flex min-h-svh cursor-grab select-none flex-col justify-end pt-24 pb-12 active:cursor-grabbing lg:flex-row lg:items-center lg:px-12 lg:pt-28 lg:pb-20"
        >
          <div ref={heroContentRef} className="mobile-scrim w-full px-6 pt-16 pb-4 lg:bg-none lg:p-0">
            <div className="mx-auto grid w-full max-w-[1380px] items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <Reveal delay={140}>
                  <p className="font-mono-code text-[10px] tracking-[0.2em] text-[#D2FF00] uppercase sm:text-[11px]">
                    {SITE_CONFIG.hero.indexTag}
                  </p>
                </Reveal>

                <RevealLines
                  as="h1"
                  delay={220}
                  className="font-display mt-4 text-[clamp(2.75rem,11vw,6.4rem)] leading-[0.88] font-semibold tracking-[-0.05em] lg:mt-5 lg:text-[clamp(3.1rem,6.9vw,6.4rem)]"
                  lines={[
                    SITE_CONFIG.hero.lines[0],
                    SITE_CONFIG.hero.lines[1],
                    <span key="h3" className="text-white/40">
                      {SITE_CONFIG.hero.lines[2]}
                    </span>,
                  ]}
                />

                <Reveal delay={420}>
                  <p className="c-soft mt-5 max-w-md text-[14px] leading-relaxed sm:text-[15px] lg:mt-7 lg:text-base">
                    {SITE_CONFIG.hero.lead}
                  </p>
                </Reveal>

                <Reveal delay={520}>
                  <div className="mt-7 flex flex-wrap items-center gap-2.5 sm:gap-3 lg:mt-9 lg:gap-3.5">
                    <button
                      type="button"
                      onClick={() => handleJump('#atlas')}
                      className="btn-volt cursor-pointer px-5 py-3 text-[11px] whitespace-nowrap sm:px-6 sm:py-3.5 sm:text-xs"
                    >
                      <span>{SITE_CONFIG.hero.primaryCta}</span>
                      <span aria-hidden="true">→</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleJump('#capsule')}
                      className="btn-ghost-world cursor-pointer px-4 py-3 text-[11px] whitespace-nowrap sm:px-5 sm:py-3.5 sm:text-xs"
                    >
                      <span>{SITE_CONFIG.hero.secondaryCta}</span>
                    </button>
                  </div>
                </Reveal>
              </div>

              <div className="hidden lg:col-span-6 lg:block" aria-hidden="true" />
            </div>
          </div>

          <div className="font-mono-code c-muted pointer-events-none hidden right-6 bottom-7 left-6 mx-auto max-w-[1380px] items-center justify-between text-[10px] tracking-[0.18em] uppercase lg:absolute lg:right-12 lg:left-12 lg:flex">
            <span>{SITE_CONFIG.hero.bottomLeft}</span>
            <span>{SITE_CONFIG.hero.bottomRight}</span>
          </div>
        </section>

        {/* =====================================================================
            PERDE 2 · İNTERAKTİF 3D BEYİN ATLASI (Sessiz, Keskin, Yüksek Hassasiyet)
           ===================================================================== */}
        <section
          id="atlas"
          ref={atlasSecRef}
          onPointerDown={handleBrainDown}
          onPointerMove={handleBrainMove}
          onPointerUp={handleBrainUp}
          onPointerLeave={handleBrainUp}
          className="c-fg relative cursor-grab select-none px-5 pt-24 pb-16 active:cursor-grabbing md:px-12 lg:min-h-[160svh] lg:py-0"
        >
          <div className="flex flex-col justify-between gap-4 lg:sticky lg:top-0 lg:h-svh lg:pt-24 lg:pb-8">
            <div className="pointer-events-none mx-auto flex w-full max-w-[1380px] items-end justify-between gap-6">
              <div>
                <p className="font-mono-code text-[10px] tracking-[0.2em] text-[#D2FF00] uppercase sm:text-[11px]">
                  {SITE_CONFIG.atlas.indexTag}
                </p>
                <h2 className="font-display mt-1.5 text-[clamp(1.75rem,4.5vw,3.1rem)] leading-[0.94] font-semibold">
                  {SITE_CONFIG.atlas.title}
                </h2>
              </div>
              <p className="c-muted hidden max-w-xs text-right text-xs leading-relaxed lg:block">
                {SITE_CONFIG.atlas.hint}
              </p>
            </div>

            {/* Mobilde 3D beynin engelsiz dönmesi için açık izleme penceresi */}
            <div aria-hidden="true" className="h-[26svh] shrink-0 lg:hidden" />

            {/* Mobilde başparmak erişimli lob şeridi */}
            <div className="mx-auto w-full max-w-[1380px] lg:hidden">
              <div className="hud-dock no-scrollbar flex flex-nowrap items-center gap-1 overflow-x-auto rounded-full p-1.5">
                {SITE_CONFIG.atlas.regions.map((r, idx) => {
                  const active = idx === activeRegion
                  return (
                    <button
                      key={`mob-${r.code}`}
                      type="button"
                      onClick={() => handleSelectRegion(idx)}
                      className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-all ${
                        active ? 'text-[#0E1012]' : 'text-white/65 hover:bg-white/8 hover:text-white'
                      }`}
                      style={active ? { backgroundColor: r.accentHex } : undefined}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: active ? '#0E1012' : r.accentHex }}
                      />
                      <span>{r.shortLabel}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Orta Alan: Sol 3D Beyin + Sağ Telemetri Kartı */}
            <div className="mx-auto grid w-full max-w-[1380px] items-center gap-6 lg:grid-cols-12">
              <div className="hidden lg:col-span-7 lg:block" aria-hidden="true" />

              <aside
                className="hud-panel rounded-2xl p-4 sm:p-5 md:p-6 lg:col-span-5"
                style={{ borderColor: `${currentRegion.accentHex}30` }}
              >
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span
                    className="font-mono-code inline-flex items-center gap-2 text-[10px] tracking-[0.15em] whitespace-nowrap uppercase sm:text-[11px]"
                    style={{ color: currentRegion.accentHex }}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor: currentRegion.accentHex,
                        boxShadow: `0 0 10px ${currentRegion.accentHex}80`,
                      }}
                    />
                    {currentRegion.code} / 05 · {currentRegion.bandLabel}
                  </span>
                  <span className="font-mono-code text-[10px] tracking-[0.12em] whitespace-nowrap text-white/45 uppercase">
                    {currentRegion.lobeTag}
                  </span>
                </div>

                <h3 className="font-display mt-3 text-2xl font-semibold tracking-[-0.03em] text-white md:text-[28px]">
                  <ScrambleText text={currentRegion.name} enabled={motionEnabled} />
                </h3>

                <p className="mt-2.5 text-[13px] leading-relaxed text-white/68 md:text-sm">
                  {currentRegion.summary}
                </p>

                {/* Canlı EEG Dalga Osiloskopu */}
                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-mono-code text-[10px] tracking-[0.15em] text-white/45 uppercase">
                      SİNAPTİK DALGA · KOHERANS{' '}
                      <span className="text-white/85 tabular-nums">
                        %{liveCoherence.toFixed(1)}
                      </span>
                    </span>
                    <span
                      className="font-mono-code text-[11px] font-medium tabular-nums"
                      style={{ color: currentRegion.accentHex }}
                    >
                      {Math.round(currentRegion.frequencyHz * stimulusRate)} Hz
                    </span>
                  </div>
                  <NeuralOscilloscope
                    frequencyHz={currentRegion.frequencyHz}
                    stimulusRate={stimulusRate}
                    accentHex={currentRegion.accentHex}
                    motionEnabled={motionEnabled}
                  />
                </div>

                {/* 3 Klinik Metrik */}
                <div className="mt-4 grid grid-cols-3 gap-2 border-y border-white/10 py-3.5">
                  {currentRegion.metrics.map((m) => (
                    <div key={m.label}>
                      <div className="font-mono-code text-[9px] tracking-[0.12em] text-white/45 uppercase">
                        {m.label}
                      </div>
                      <div className="font-display mt-1 text-lg font-semibold text-white tabular-nums">
                        {m.value}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Sessiz Kalibrasyon Kontrolü: Uyarım Frekansı & Sonraki Bölge */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/4 px-3 py-1.5">
                    <span className="font-mono-code text-[10px] tracking-[0.12em] text-white/55 uppercase">
                      KALİBRASYON
                    </span>
                    <button
                      type="button"
                      aria-label="Uyarım hızını azalt"
                      onClick={() =>
                        setStimulusRate((v) => Math.max(0.5, Math.round((v - 0.25) * 100) / 100))
                      }
                      className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-white/15 text-xs text-white transition-colors hover:bg-white/12"
                    >
                      −
                    </button>
                    <span className="font-mono-code min-w-[38px] text-center text-xs font-medium text-white tabular-nums">
                      {stimulusRate.toFixed(2)}×
                    </span>
                    <button
                      type="button"
                      aria-label="Uyarım hızını artır"
                      onClick={() =>
                        setStimulusRate((v) => Math.min(2.0, Math.round((v + 0.25) * 100) / 100))
                      }
                      className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-white/15 text-xs text-white transition-colors hover:bg-white/12"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelectRegion(activeRegion + 1)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-[11px] font-bold tracking-[0.08em] text-[#0E1012] uppercase transition-transform hover:-translate-y-0.5"
                    style={{ backgroundColor: currentRegion.accentHex }}
                  >
                    <span>Sonraki Lob</span>
                    <span aria-hidden="true">→</span>
                  </button>
                </div>
              </aside>
            </div>

            {/* Masaüstü Alt Lob Seçici Çubuğu */}
            <div className="mx-auto hidden w-full max-w-[1380px] items-center justify-between gap-3 lg:flex">
              <div className="hud-dock no-scrollbar inline-flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-full p-1.5">
                <button
                  type="button"
                  aria-label="Önceki bölge"
                  onClick={() => handleSelectRegion(activeRegion - 1)}
                  className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-xs text-white/75 transition-colors hover:bg-white/10 hover:text-white"
                >
                  ←
                </button>

                <div
                  role="tablist"
                  aria-label="3D beyin bölgeleri"
                  className="flex flex-nowrap items-center gap-1"
                >
                  {SITE_CONFIG.atlas.regions.map((r, idx) => {
                    const active = idx === activeRegion
                    return (
                      <button
                        key={r.code}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => handleSelectRegion(idx)}
                        className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-all ${
                          active
                            ? 'text-[#0E1012]'
                            : 'text-white/65 hover:bg-white/8 hover:text-white'
                        }`}
                        style={active ? { backgroundColor: r.accentHex } : undefined}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: active ? '#0E1012' : r.accentHex }}
                        />
                        <span>{r.shortLabel}</span>
                      </button>
                    )
                  })}
                </div>

                <button
                  type="button"
                  aria-label="Sonraki bölge"
                  onClick={() => handleSelectRegion(activeRegion + 1)}
                  className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-xs text-white/75 transition-colors hover:bg-white/10 hover:text-white"
                >
                  →
                </button>
              </div>

              <span className="font-mono-code hidden text-[10px] tracking-[0.16em] text-white/42 uppercase md:inline">
                TUŞLAR: 1–5 BÖLGE SEÇİMİ · ← / → GEZİNME
              </span>
            </div>
          </div>
        </section>

        {/* =====================================================================
            ÖZEL GEÇİŞ KÖPRÜSÜ · BEYİN -> 3D ELİPS TOZ YÖRÜNGESİ -> KAPSÜL DOĞUŞU
            (Hoca kaydırırken beynin elips yörüngeye dönüşüp kapsülü doğurduğunu tam merkezde net izler!)
           ===================================================================== */}
        <section
          id="morph-bridge"
          ref={morphBridgeRef}
          className="c-fg pointer-events-none relative min-h-[125svh] px-6 md:px-12"
        >
          <div className="sticky top-0 flex h-svh flex-col justify-between pt-24 pb-10">
            <div className="mx-auto flex w-full max-w-[1380px] items-center justify-between">
              <span
                className="font-mono-code text-[10px] tracking-[0.2em] uppercase sm:text-[11px]"
                style={{ color: currentProfile.accentHex }}
              >
                002.5 / HÜCRESEL İLETİM · KAN-BEYİN BARİYERİ
              </span>
              <span className="font-mono-code hidden text-[10px] tracking-[0.18em] text-white/45 uppercase sm:inline">
                NÖRAL HEDEFLEME → MİKRO-KÜRE TAŞIYICI → AXON-01
              </span>
            </div>

            <div className="mx-auto w-full max-w-[1380px] text-center">
              <p className="font-mono-code text-[10px] tracking-[0.22em] text-white/50 uppercase">
                NÖRAL AĞDAN MOLEKÜLER TAŞIYICIYA · KAYDIRMAYA DEVAM ET ↓
              </p>
            </div>
          </div>
        </section>

        {/* =====================================================================
            PERDE 3 · 3D KAPSÜL (Mat Seramik & Optik Cam · Seçili Profil Rengiyle Uyumlu)
           ===================================================================== */}
        <section
          id="capsule"
          ref={capsuleSecRef}
          onPointerDown={handleCapsuleDown}
          onPointerMove={handleCapsuleMove}
          onPointerUp={handleCapsuleUp}
          onPointerLeave={handleCapsuleUp}
          className="c-fg relative cursor-grab select-none px-6 pt-28 pb-24 active:cursor-grabbing md:px-12 md:pt-36"
        >
          <div className="mx-auto max-w-[1380px]">
            <div className="max-w-2xl">
              <Reveal>
                <p
                  className="font-mono-code text-[11px] tracking-[0.2em] uppercase transition-colors duration-500"
                  style={{ color: currentProfile.accentHex }}
                >
                  {SITE_CONFIG.capsule.indexTag}
                </p>
              </Reveal>
              <RevealLines
                as="h2"
                delay={80}
                className="font-display mt-4 text-[clamp(2.5rem,5.2vw,4.8rem)] leading-[0.92] font-semibold"
                lines={[SITE_CONFIG.capsule.title]}
              />
              <Reveal delay={200}>
                <p className="c-soft mt-5 max-w-lg text-[15px] leading-relaxed md:text-base">
                  {SITE_CONFIG.capsule.lead}
                </p>
              </Reveal>

              <Reveal delay={260}>
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <div
                    role="radiogroup"
                    aria-label="Kapsül formülasyon profili"
                    className="hud-dock inline-flex flex-wrap items-center gap-1 rounded-full p-1.5"
                  >
                    {SITE_CONFIG.capsule.profiles.map((prof) => {
                      const active = prof.id === capsuleProfile
                      return (
                        <button
                          key={prof.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => selectCapsuleProfileManually(prof.id)}
                          className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-3.5 py-2 text-xs font-medium transition-all ${
                            active
                              ? 'text-[#0E1012]'
                              : 'text-white/70 hover:bg-white/8 hover:text-white'
                          }`}
                          style={active ? { backgroundColor: prof.accentHex } : undefined}
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: active ? '#0E1012' : prof.accentHex }}
                          />
                          <span className="font-mono-code text-[10px] opacity-75">{prof.code}</span>
                          <span>{prof.label}</span>
                        </button>
                      )
                    })}
                  </div>
                  <span className="font-mono-code text-[11px] text-white/48">
                    {currentProfile.note}
                  </span>
                </div>
              </Reveal>
            </div>

            <div className="relative mt-8 space-y-10 lg:mt-12 lg:space-y-12">
              {SITE_CONFIG.capsule.beats.map((beat) => {
                const isRight = beat.align === 'right'
                return (
                  <article
                    key={beat.code}
                    className="grid items-end gap-8 pt-[34svh] pb-6 lg:min-h-[84svh] lg:grid-cols-12 lg:items-center lg:pt-24 lg:pb-10"
                  >
                    <div
                      className={`hud-panel rounded-2xl p-6 transition-colors duration-500 md:p-8 lg:col-span-5 ${
                        isRight ? 'lg:col-start-8' : 'lg:col-start-1'
                      }`}
                      style={{ borderColor: `${currentProfile.accentHex}33` }}
                    >
                      <span
                        className="font-mono-code text-[11px] tracking-[0.18em] uppercase transition-colors duration-500"
                        style={{ color: currentProfile.accentHex }}
                      >
                        {beat.code} / {beat.pose}
                      </span>

                      <h3 className="font-display mt-4 text-[clamp(1.8rem,3.1vw,2.7rem)] leading-[0.98] font-semibold text-white">
                        {beat.title}
                      </h3>
                      <p className="mt-1.5 text-sm font-medium text-white/55">{beat.subtitle}</p>
                      <p className="mt-4 text-sm leading-relaxed text-white/74">{beat.body}</p>

                      <ul className="mt-5 space-y-2.5 border-t border-white/10 pt-5 text-[13px] text-white/78">
                        {beat.points.map((pt) => (
                          <li key={pt} className="flex items-start gap-2.5">
                            <span
                              aria-hidden="true"
                              className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: currentProfile.accentHex }}
                            />
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="mt-6 flex items-baseline justify-between border-t border-white/10 pt-4">
                        <span className="font-mono-code text-[10px] tracking-[0.16em] text-white/45 uppercase">
                          {beat.metricLabel}
                        </span>
                        <span className="font-display text-3xl font-semibold text-white tabular-nums">
                          {beat.metricValue}
                        </span>
                      </div>
                    </div>
                  </article>
                )
              })}

              {/* Yapışkan Alt Profil Seçici: yalnızca 3 CAD durağı boyunca sabit kalır, başlığa binmez */}
              <div className="sticky bottom-6 z-30 flex justify-center">
                <div
                  role="group"
                  aria-label="Hızlı kapsül profil değiştirici"
                  className="hud-dock no-scrollbar inline-flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto rounded-full p-1.5"
                >
                  <span className="font-mono-code hidden px-3 text-[10px] tracking-[0.16em] text-white/45 uppercase sm:inline">
                    PROFİL
                  </span>
                  {SITE_CONFIG.capsule.profiles.map((prof) => {
                    const active = prof.id === capsuleProfile
                    return (
                      <button
                        key={`dock-${prof.id}`}
                        type="button"
                        onClick={() => selectCapsuleProfileManually(prof.id)}
                        className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-all ${
                          active
                            ? 'text-[#0E1012]'
                            : 'text-white/70 hover:bg-white/8 hover:text-white'
                        }`}
                        style={active ? { backgroundColor: prof.accentHex } : undefined}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: active ? '#0E1012' : prof.accentHex }}
                        />
                        <span>{prof.code}</span>
                        <span className="hidden sm:inline">· {prof.band}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            PERDE 4 · LUSION × OFF+BRAND SIVI-CAM & 3D SİNAPTİK ŞERİT EDİTORYAL BÖLÜMÜ (#F2F1EC)
           ===================================================================== */}
        <section
          id="manifesto"
          ref={manifestoSecRef}
          className="c-fg relative overflow-x-clip px-6 pt-32 pb-28 md:px-12 md:pt-40 md:pb-36"
        >
          <div className="mx-auto max-w-[1380px]">
            {/* Lusion tarzı kaydırmaya bağlı kinetik mimari telemetri şeridi */}
            <div className="b-line mb-10 overflow-hidden border-y py-2.5">
              <div
                ref={manifestoRailRef}
                className="font-mono-code c-muted flex items-center gap-8 text-[10px] tracking-[0.22em] whitespace-nowrap uppercase will-change-transform"
              >
                <span>KLİNİK NÖROPLASTİSİTE &amp; BDNF DESTEĞİ</span>
                <span aria-hidden="true">·</span>
                <span>ÇİFT FAZLI MİKRO-KÜRE SALINIMI</span>
                <span aria-hidden="true">·</span>
                <span>40 HZ GAMMA SENKRONİZASYONU</span>
                <span aria-hidden="true">·</span>
                <span>GMP KLİNİK SAFLIK STANDARTLARI</span>
                <span aria-hidden="true">·</span>
                <span>AXON LABS // BİYOTEKNOLOJİ</span>
              </div>
            </div>

            <div className="grid items-end gap-8 border-b pb-12 b-line lg:grid-cols-12">
              <div className="lg:col-span-8">
                <Reveal>
                  <p
                    className="font-mono-code inline-flex items-center gap-2 rounded-full bg-[#0E1012] px-3.5 py-1 text-[10px] tracking-[0.18em] uppercase transition-colors duration-300"
                    style={{ color: MANIFESTO_ROW_ACCENTS[hoveredArchIdx]?.pillHex ?? currentProfile.accentHex }}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full transition-colors duration-300"
                      style={{
                        backgroundColor:
                          MANIFESTO_ROW_ACCENTS[hoveredArchIdx]?.pillHex ?? currentProfile.accentHex,
                      }}
                    />
                    {SITE_CONFIG.manifesto.indexTag}
                  </p>
                </Reveal>
                <RevealLines
                  as="h2"
                  delay={80}
                  className="font-display mt-5 text-[clamp(2.4rem,5.2vw,4.9rem)] leading-[0.92] font-semibold"
                  lines={[SITE_CONFIG.manifesto.headline]}
                />
              </div>
              <div className="lg:col-span-4">
                <Reveal delay={200}>
                  <p className="c-soft text-[15px] leading-relaxed">{SITE_CONFIG.manifesto.lead}</p>
                  <p className="font-mono-code c-muted mt-3 text-[10px] tracking-[0.16em] uppercase">
                    KLİNİK ETKİ MEKANİZMASI · DÖRT TEMEL BİYOLOJİK İLKE
                  </p>
                </Reveal>
              </div>
            </div>

            <div className="mt-4 divide-y b-line border-b">
              {SITE_CONFIG.manifesto.rows.map((row, idx) => {
                const isOpen = hoveredArchIdx === idx
                const rowAccent = MANIFESTO_ROW_ACCENTS[idx % MANIFESTO_ROW_ACCENTS.length]
                const selectRowManually = () => {
                  manualRowHoverUntilRef.current = performance.now() + 2600
                  stageStateRef.current.manifestoRow = idx
                  setHoveredArchIdx(idx)
                }
                return (
                  <button
                    key={row.code}
                    type="button"
                    onMouseEnter={selectRowManually}
                    onFocus={selectRowManually}
                    onClick={selectRowManually}
                    className="group relative block w-full cursor-pointer py-6 text-left transition-colors md:py-7"
                  >
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-6 lg:gap-8">
                      <div className="flex items-center justify-between md:w-20 md:shrink-0">
                        <span
                          className={`font-mono-code inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs tracking-[0.14em] whitespace-nowrap transition-all duration-300 ${
                            isOpen ? 'bg-[#0E1012] shadow-sm' : 'c-muted bg-transparent'
                          }`}
                          style={isOpen ? { color: rowAccent.pillHex } : undefined}
                        >
                          {isOpen && (
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: rowAccent.pillHex }}
                            />
                          )}
                          {row.code}
                        </span>
                        <span className="font-display text-2xl font-semibold tabular-nums md:hidden">
                          {row.metric}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div
                          className={`font-display text-xl font-semibold tracking-[-0.03em] transition-transform duration-300 sm:text-2xl lg:text-3xl ${
                            isOpen ? 'translate-x-1.5' : 'group-hover:translate-x-1.5'
                          }`}
                        >
                          {row.title}
                        </div>
                        <p
                          className={`c-soft mt-1.5 max-w-xl text-[13px] leading-relaxed transition-opacity duration-300 sm:text-sm ${
                            isOpen ? 'opacity-100' : 'opacity-70'
                          }`}
                        >
                          {row.detail}
                        </p>
                      </div>

                      <div className="font-mono-code c-muted text-[10px] tracking-[0.15em] whitespace-nowrap uppercase sm:text-[11px] md:shrink-0 lg:w-52 lg:text-right">
                        {row.tag}
                      </div>

                      <div
                        className="font-display hidden shrink-0 text-right text-3xl font-semibold tabular-nums transition-colors duration-300 md:block md:w-28 lg:w-32 lg:text-4xl"
                        style={isOpen ? { color: rowAccent.ruleHex } : undefined}
                      >
                        {row.metric}
                      </div>
                    </div>

                    {/* Aktif satırın altında Lusion hassasiyetinde açılan ince vurgu lazer çizgisi */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-0 bottom-0 left-0 h-[2px] origin-left transition-transform duration-500 ease-out"
                      style={{
                        backgroundColor: rowAccent.ruleHex,
                        transform: isOpen ? 'scaleX(1)' : 'scaleX(0)',
                      }}
                    />
                  </button>
                )
              })}
            </div>
          </div>
        </section>

        {/* =====================================================================
            PERDE 5 · FİNALE (Mat Karbon'a Dönüş + Platin 3D Beyin + Canlı QR)
           ===================================================================== */}
        <footer
          id="finale"
          ref={finaleSecRef}
          onPointerDown={handleBrainDown}
          onPointerMove={handleBrainMove}
          onPointerUp={handleBrainUp}
          onPointerLeave={handleBrainUp}
          className="c-fg relative flex min-h-svh flex-col justify-end pt-20 pb-6 lg:justify-between lg:px-12 lg:pt-24 lg:pb-6"
        >
          <div className="mobile-scrim w-full px-6 pt-12 pb-2 lg:flex lg:flex-1 lg:items-center lg:bg-none lg:p-0">
            <div
              ref={finaleContentRef}
              className="mx-auto grid w-full max-w-[1380px] items-center gap-8 will-change-transform lg:grid-cols-12"
            >
              <div className="lg:col-span-6">
                <Reveal>
                  <p className="font-mono-code text-[10px] tracking-[0.2em] text-[#D2FF00] uppercase sm:text-[11px]">
                    {SITE_CONFIG.finale.indexTag}
                  </p>
                </Reveal>
                <RevealLines
                  as="h2"
                  delay={100}
                  className="font-display mt-3 text-[clamp(2.35rem,9vw,4.9rem)] leading-[0.88] font-semibold lg:mt-4 lg:text-[clamp(2.8rem,4.9vw,5.1rem)]"
                  lines={[
                    SITE_CONFIG.finale.lines[0],
                    SITE_CONFIG.finale.lines[1],
                    <span key="f3" className="text-white/40">
                      {SITE_CONFIG.finale.lines[2]}
                    </span>,
                  ]}
                />
                <Reveal delay={240}>
                  <p className="c-soft mt-4 max-w-md text-[14px] leading-relaxed sm:text-[15px]">
                    {SITE_CONFIG.finale.lead}
                  </p>
                </Reveal>
                <Reveal delay={320}>
                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleJump('#hero')}
                      className="btn-volt cursor-pointer px-5 py-3"
                    >
                      {SITE_CONFIG.finale.primaryCta}
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="btn-ghost-world cursor-pointer px-5 py-3"
                    >
                      {copied ? SITE_CONFIG.finale.copiedLabel : SITE_CONFIG.finale.copyCta}
                    </button>
                  </div>
                </Reveal>

                {/* Hero ile 1:1 aynı kadrajı korumak için kompakt yatay QR rozeti sol sütunda; sağ taraf tamamen 3D beyne açık! */}
                <div className="mt-6 flex flex-wrap items-center gap-5">
                  <QrBadge compact value={qrValue} caption={SITE_CONFIG.brand.qrCaption} />
                  <button
                    type="button"
                    onClick={() => setMotionEnabled((v) => !v)}
                    className="font-mono-code c-muted cursor-pointer text-[11px] tracking-[0.14em] uppercase transition-colors hover:text-white"
                  >
                    HAREKET: {motionEnabled ? 'AÇIK' : 'SAKİN'}
                  </button>
                </div>
              </div>

              <div className="hidden lg:col-span-6 lg:block" aria-hidden="true" />
            </div>
          </div>

          <div className="w-full px-6 lg:px-0">
            <div className="b-line font-mono-code c-muted mx-auto mt-6 flex w-full max-w-[1380px] flex-wrap items-center justify-between gap-2 border-t pt-4 text-[10px] tracking-[0.16em] uppercase sm:text-[11px]">
              <span>{SITE_CONFIG.finale.footerLeft}</span>
              <span>{SITE_CONFIG.finale.footerRight}</span>
            </div>

            {/* En altta aşağı kaydırmaya devam edince dolan sonsuz döngü (Infinite Loop) şeridi */}
            <button
              type="button"
              onClick={triggerInfiniteLoop}
              className="group mx-auto mt-4 flex w-full max-w-[1380px] cursor-pointer flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.025] px-4 py-3 text-left transition-colors hover:border-[#D2FF00]/45 hover:bg-white/[0.04] sm:px-5"
            >
              <div className="font-mono-code flex items-center justify-between gap-3 text-[10px] tracking-[0.15em] text-white/60 uppercase">
                <span className="min-w-0">SONSUZ DÖNGÜ · BAŞA DÖNMEK İÇİN KAYDIRMAYA DEVAM ET</span>
                <span className="shrink-0 whitespace-nowrap text-[#D2FF00] transition-transform group-hover:translate-x-0.5">
                  001 KORTEKS ↻
                </span>
              </div>
              <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/10">
                <div
                  ref={loopBarRef}
                  className="h-full w-full origin-left bg-[#D2FF00]"
                  style={{ transform: 'scaleX(0)' }}
                />
              </div>
            </button>
          </div>
        </footer>
      </main>
    </div>
  )
}

export default App
