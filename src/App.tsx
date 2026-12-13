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
import { soundEngine } from './engine/sound'
import { ORDER, onFrame } from './engine/ticker'
import type { OpticalStageHandle } from './components/OpticalStageCanvas'
import type { CortexStageState, ProjectedHotspot } from './scene/OpticalGlassStage'

const LazyOpticalStage = lazy(() => import('./components/OpticalStageCanvas'))

type RGB = [number, number, number]

const OBSIDIAN: RGB = [5, 6, 10]
const BONE: RGB = [236, 234, 228]
const FG_DARK = { fg: [245, 247, 250], soft: [186, 196, 212], muted: [122, 134, 154] } as const
const FG_LIGHT = { fg: [17, 19, 24], soft: [64, 69, 80], muted: [108, 114, 126] } as const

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

function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '')
  const num = Number.parseInt(clean, 16)
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

export function App() {
  const [mountStage, setMountStage] = useState(false)
  const [stageReady, setStageReady] = useState(false)
  const [darkChrome, setDarkChrome] = useState(true)
  const [activeRegion, setActiveRegion] = useState(0)
  const [stimulusRate, setStimulusRate] = useState(1.0)
  const [pulseBoost, setPulseBoost] = useState(0)
  const [capsuleProfile, setCapsuleProfile] = useState<CapsuleProfile['id']>('gamma')
  const [hoveredArchIdx, setHoveredArchIdx] = useState<number>(0)
  const [audioOn, setAudioOn] = useState(false)
  const [motionEnabled, setMotionEnabled] = useState(true)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  const worldRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<OpticalStageHandle>(null)
  const hotspotOverlayRef = useRef<BrainHotspotOverlayHandle>(null)
  const scrollPctRef = useRef<HTMLSpanElement>(null)
  const fftBarsRef = useRef<Array<HTMLSpanElement | null>>([])
  const motionRef = useRef<Motion | null>(null)
  const totalProgressRef = useRef(0)

  const brainDragRef = useRef({ active: false, moved: false, lastX: 0, lastY: 0 })
  const capsuleDragRef = useRef({ active: false, lastX: 0, lastY: 0 })

  const atlasSecRef = useRef<HTMLElement>(null)
  const capsuleSecRef = useRef<HTMLElement>(null)
  const manifestoSecRef = useRef<HTMLElement>(null)
  const finaleSecRef = useRef<HTMLElement>(null)

  const stageStateRef = useRef<CortexStageState>({
    atlasBlend: 0,
    activeRegion: 0,
    stimulusRate: 1.0,
    capsuleBlend: 0,
    capsuleProgress: 0,
    capsuleProfile: 'gamma',
    manifestoBlend: 0,
    finaleBlend: 0,
    scrollVelocity: 0,
    pointerX: 0,
    pointerY: 0,
    motionEnabled: true,
  })

  useEffect(() => {
    const s = stageStateRef.current
    s.activeRegion = activeRegion
    s.stimulusRate = stimulusRate
    s.capsuleProfile = capsuleProfile
    s.motionEnabled = motionEnabled
  }, [activeRegion, stimulusRate, capsuleProfile, motionEnabled])

  // Küresel imleç koordinatı (GPU manyetik beyin alanı & paralaks)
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

    const onScroll = ({ velocity, progress }: { velocity: number; progress: number }) => {
      stageStateRef.current.scrollVelocity = velocity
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

  // DÜNYA RENGİ DÖNGÜSÜ (Obsidyen #05060A <-> Lusion Kemik Beyazı #ECEAE4 <-> Obsidyen)
  useEffect(() => {
    const root = worldRef.current
    if (!root) return

    let smLight = 0
    let lastKey = ''
    let lastDark = true
    let lastPctText = ''
    const smAccent: RGB = [0, 229, 255]

    const off = onFrame(({ time, deltaTime }) => {
      const dt = Math.min(0.05, Math.max(0.001, deltaTime / 1000))
      const k = 1 - Math.exp(-6.5 * dt)
      const s = stageStateRef.current

      // Aktif lob/kapsül vurgu rengini CSS --accent-rgb değişkeniyle senkronla (HUD panel kenarları 3D ile bütünleşir)
      const regHex = SITE_CONFIG.atlas.regions[s.activeRegion]?.accentHex ?? '#00E5FF'
      const profHex =
        SITE_CONFIG.capsule.profiles.find((p) => p.id === s.capsuleProfile)?.accentHex ?? '#00E5FF'
      const targetAcc = hexToRgb(s.capsuleBlend > 0.5 && s.finaleBlend < 0.3 ? profHex : regHex)
      for (let i = 0; i < 3; i++) smAccent[i] += (targetAcc[i] - smAccent[i]) * k

      // Canlı üst bar FFT ses çubukları & kaydırma yüzdesi (0 React re-render)
      const pctStr = `${String(Math.round(totalProgressRef.current * 100)).padStart(2, '0')}%`
      if (scrollPctRef.current && pctStr !== lastPctText) {
        lastPctText = pctStr
        scrollPctRef.current.textContent = pctStr
      }

      const fftEnergy = soundEngine.getEnergy()
      const tSec = time / 1000
      for (let b = 0; b < 3; b++) {
        const bar = fftBarsRef.current[b]
        if (!bar) continue
        if (soundEngine.isActive()) {
          const wave = 0.35 + 0.65 * Math.abs(Math.sin(tSec * (5.2 + b * 2.4) + b * 1.3))
          const h = 4 + Math.min(10, (fftEnergy * 11 + 2.5) * wave)
          bar.style.height = `${h.toFixed(1)}px`
        } else {
          bar.style.height = b === 1 ? '9px' : b === 0 ? '5px' : '4px'
        }
      }

      const targetLight =
        Math.min(1, Math.max(0, s.manifestoBlend)) *
        Math.min(1, Math.max(0, 1 - s.finaleBlend * 1.85))
      smLight += (targetLight - smLight) * k

      const t = sstep(0.08, 0.68, smLight)
      const bg = mixRgb(OBSIDIAN, BONE, t)
      const tf = sstep(0.32, 0.68, t)
      const fg = mixRgb(FG_DARK.fg, FG_LIGHT.fg, tf)
      const soft = mixRgb(FG_DARK.soft, FG_LIGHT.soft, tf)
      const muted = mixRgb(FG_DARK.muted, FG_LIGHT.muted, tf)

      const key = `${fmt(bg)}|${fmt(fg)}|${fmt(smAccent)}`
      if (key !== lastKey) {
        lastKey = key
        root.style.setProperty('--bg-rgb', fmt(bg))
        root.style.setProperty('--fg-rgb', fmt(fg))
        root.style.setProperty('--soft-rgb', fmt(soft))
        root.style.setProperty('--muted-rgb', fmt(muted))
        root.style.setProperty('--accent-rgb', fmt(smAccent))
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

    if (capsuleSecRef.current) {
      triggers.push(
        ScrollTrigger.create({
          trigger: capsuleSecRef.current,
          start: 'top 86%',
          end: 'top 18%',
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
            stageStateRef.current.capsuleProgress = self.progress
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

  const handleToggleAudio = useCallback(() => {
    setAudioOn(soundEngine.toggle())
  }, [])

  const handleSelectRegion = useCallback((idx: number, jumpToAtlas = false) => {
    const count = SITE_CONFIG.atlas.regions.length
    const next = ((idx % count) + count) % count
    setActiveRegion(next)
    stageStateRef.current.activeRegion = next
    setPulseBoost((v) => Math.min(10, v + 1))
    stageRef.current?.fireBrainShockAtNdc()
    soundEngine.tuneBand(SITE_CONFIG.atlas.regions[next].frequencyHz)
    soundEngine.playPulse(next)
    if (jumpToAtlas && stageStateRef.current.atlasBlend < 0.45) {
      handleJump('#atlas')
    }
  }, [handleJump])

  const handleHotspots = useCallback((pins: ReadonlyArray<ProjectedHotspot>) => {
    hotspotOverlayRef.current?.sync(pins)
  }, [])

  // Sunum & Jüri Canlı Klavye Kısayolları: 1-5 Lob Seç, Space Şok Dalgası, M Ses, Oklar Bölge Değiştir
  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return

      if (e.key >= '1' && e.key <= '5') {
        handleSelectRegion(Number(e.key) - 1, true)
      } else if (e.code === 'Space' && !e.repeat) {
        // Yalnızca buton üzerinde değilse (butonların doğal tıklamasını bozma)
        if (tag === 'BUTTON' || tag === 'A') return
        e.preventDefault()
        setPulseBoost((v) => Math.min(10, v + 1))
        stageRef.current?.fireBrainShockAtNdc()
        soundEngine.playPulse(stageStateRef.current.activeRegion)
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleAudio()
      } else if (e.key === 'ArrowRight' && stageStateRef.current.atlasBlend > 0.35) {
        handleSelectRegion(stageStateRef.current.activeRegion + 1)
      } else if (e.key === 'ArrowLeft' && stageStateRef.current.atlasBlend > 0.35) {
        handleSelectRegion(stageStateRef.current.activeRegion - 1)
      }
    }
    window.addEventListener('keydown', onShortcut)
    return () => window.removeEventListener('keydown', onShortcut)
  }, [handleSelectRegion, handleToggleAudio])

  // 3D Beyin: sürükleyip 360° yörünge döndür + tıklayınca o 3D noktadan şok dalgası ateşle
  const handleBrainDown = (e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button, a, input')) return
    brainDragRef.current = { active: true, moved: false, lastX: e.clientX, lastY: e.clientY }
  }

  const handleBrainMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = brainDragRef.current
    if (!drag.active) return
    const dx = e.clientX - drag.lastX
    const dy = e.clientY - drag.lastY
    if (Math.hypot(dx, dy) > 3) drag.moved = true
    drag.lastX = e.clientX
    drag.lastY = e.clientY
    stageRef.current?.orbitBrain(dx, dy)
  }

  const handleBrainUp = (e: React.PointerEvent<HTMLElement>) => {
    const drag = brainDragRef.current
    if (!drag.active) return
    drag.active = false
    if (!drag.moved) {
      const ndcX = (e.clientX / window.innerWidth) * 2 - 1
      const ndcY = -(e.clientY / window.innerHeight) * 2 + 1
      stageRef.current?.fireBrainShockAtNdc(ndcX, ndcY)
      soundEngine.playPulse(activeRegion)
    }
  }

  // 3D Kapsül: tutup çevir ve fırlat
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
  // Gerçek zamanlı koherans skoru: uyarım frekansı + tetiklenen şok dalgalarıyla canlı hesaplanır
  const liveCoherence = Math.min(
    99.8,
    91.2 + (stimulusRate - 0.5) * 4.2 + Math.min(2.1, pulseBoost * 0.35),
  )

  return (
    <div
      ref={worldRef}
      className={`world relative min-h-svh ${!motionEnabled ? 'motion-off' : ''}`}
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-full focus:bg-[#00E5FF] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-[#05060A]"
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

      {/* 3D BEYİN LOBLARINA KİLİTLİ DOĞRUDAN TIKLANABİLİR CANLI PİNLER (z-30) */}
      <BrainHotspotOverlay
        ref={hotspotOverlayRef}
        activeRegion={activeRegion}
        onSelectRegion={(idx) => handleSelectRegion(idx, true)}
      />

      <TimelineRuler progressRef={totalProgressRef} darkSurface={darkChrome} />
      <FluidCursor motionEnabled={motionEnabled} />
      <IntroVeil ready={stageReady} />

      {/* SABİT ACTIVE THEORY × LUSION MİNİMAL HUD ÜST BAR (z-40) */}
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
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-[#00E5FF] shadow-[0_0_12px_#00E5FF]"
            />
            <span className="font-display text-sm font-semibold tracking-[0.14em] uppercase">
              {SITE_CONFIG.brand.name}
            </span>
            <span className="font-mono-code c-muted hidden text-[10px] tracking-[0.16em] lg:inline">
              // 18K ·{' '}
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
              onClick={handleToggleAudio}
              aria-pressed={audioOn}
              aria-label={audioOn ? 'Sesi kapat' : 'Canlı FFT sesini aç'}
              className="nav-link inline-flex cursor-pointer"
            >
              <span aria-hidden="true" className="flex h-3.5 items-end gap-[2px]">
                {[0, 1, 2].map((b) => (
                  <span
                    key={b}
                    ref={(node) => {
                      fftBarsRef.current[b] = node
                    }}
                    className={`w-[2px] rounded-full transition-[background-color] ${
                      audioOn
                        ? b === 1
                          ? 'bg-[#FFB84D]'
                          : 'bg-[#00E5FF]'
                        : 'dot-fg'
                    }`}
                    style={{ height: b === 1 ? '9px' : b === 0 ? '5px' : '4px' }}
                  />
                ))}
              </span>
              <span className="font-mono-code hidden text-[11px] sm:inline">
                {audioOn ? 'FFT · CANLI' : 'SES [M]'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleJump('#atlas')}
              className="btn-primary-world cursor-pointer px-3.5 py-2 sm:px-4"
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
            PERDE 1 · HERO — 18.000 NÖRONLU 3D ANATOMİK BEYİN EVRENİ (#05060A)
           ===================================================================== */}
        <section
          id="hero"
          data-cursor="YÖRÜNGE · ATEŞLE"
          onPointerDown={handleBrainDown}
          onPointerMove={handleBrainMove}
          onPointerUp={handleBrainUp}
          onPointerLeave={() => {
            brainDragRef.current.active = false
          }}
          className="c-fg relative flex min-h-svh cursor-grab select-none flex-col justify-end pt-24 pb-12 active:cursor-grabbing lg:flex-row lg:items-center lg:px-12 lg:pt-28 lg:pb-20"
        >
          {/* Mobilde 3D beynin altından yumuşak yükselen kesintisiz kontrast perdesi (kutu çerçeve yok) */}
          <div className="mobile-scrim w-full px-6 pt-16 pb-4 lg:bg-none lg:p-0">
            <div className="mx-auto grid w-full max-w-[1380px] items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <Reveal delay={180}>
                  <p className="font-mono-code text-[10px] tracking-[0.2em] text-[#00E5FF] uppercase sm:text-[11px]">
                    {SITE_CONFIG.hero.indexTag}
                  </p>
                </Reveal>

                <RevealLines
                  as="h1"
                  delay={260}
                  className="font-display mt-4 text-[clamp(2.75rem,11vw,6.4rem)] leading-[0.88] font-semibold tracking-[-0.05em] lg:mt-5 lg:text-[clamp(3.1rem,6.9vw,6.4rem)]"
                  lines={[
                    SITE_CONFIG.hero.lines[0],
                    SITE_CONFIG.hero.lines[1],
                    <span key="h3" className="text-white/45">
                      {SITE_CONFIG.hero.lines[2]}
                    </span>,
                  ]}
                />

                <Reveal delay={500}>
                  <p className="c-soft mt-5 max-w-md text-[14px] leading-relaxed sm:text-[15px] lg:mt-7 lg:text-base">
                    {SITE_CONFIG.hero.lead}
                  </p>
                </Reveal>

                <Reveal delay={620}>
                  <div className="mt-7 flex flex-wrap items-center gap-2.5 sm:gap-3 lg:mt-9 lg:gap-3.5">
                    <button
                      type="button"
                      onClick={() => handleJump('#atlas')}
                      className="btn-primary-world cursor-pointer px-4 py-3 text-[11px] whitespace-nowrap sm:px-6 sm:py-3.5 sm:text-xs"
                    >
                      <span>{SITE_CONFIG.hero.primaryCta}</span>
                      <span aria-hidden="true">→</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stageRef.current?.fireBrainShockAtNdc(0.25, 0)
                        soundEngine.playPulse(0)
                      }}
                      className="btn-ghost-world cursor-pointer px-4 py-3 text-[11px] whitespace-nowrap sm:px-5 sm:py-3.5 sm:text-xs"
                    >
                      <span>{SITE_CONFIG.hero.secondaryCta}</span>
                      <span aria-hidden="true" className="text-[#00E5FF]">
                        ✦
                      </span>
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
            PERDE 2 · İNTERAKTİF 3D BEYİN ATLASI (Buy a Neuron × Active Theory)
           ===================================================================== */}
        <section
          id="atlas"
          ref={atlasSecRef}
          data-cursor="YÖRÜNGE · ATEŞLE"
          onPointerDown={handleBrainDown}
          onPointerMove={handleBrainMove}
          onPointerUp={handleBrainUp}
          onPointerLeave={() => {
            brainDragRef.current.active = false
          }}
          className="c-fg relative cursor-grab select-none px-5 pt-24 pb-16 active:cursor-grabbing md:px-12 lg:min-h-[160svh] lg:py-0"
        >
          <div className="flex flex-col justify-between gap-4 lg:sticky lg:top-0 lg:h-svh lg:pt-24 lg:pb-8">
            {/* Üst Başlık Şeridi */}
            <div className="pointer-events-none mx-auto flex w-full max-w-[1380px] items-end justify-between gap-6">
              <div>
                <p className="font-mono-code text-[10px] tracking-[0.2em] text-[#00E5FF] uppercase sm:text-[11px]">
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

            {/* Mobilde 3D beynin engelsiz dönüp parlaması için açık izleme penceresi */}
            <div aria-hidden="true" className="h-[26svh] shrink-0 lg:hidden" />

            {/* Mobilde başparmak erişimli hızlı lob seçici (masaüstünde en altta gösterilir) */}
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
                        active
                          ? 'bg-white text-[#05060A]'
                          : 'text-white/65 hover:bg-white/8 hover:text-white'
                      }`}
                    >
                      <span
                        className={`font-mono-code text-[10px] ${
                          active ? 'text-[#05060A]/65' : 'text-white/40'
                        }`}
                      >
                        {r.code}
                      </span>
                      <span>{r.shortLabel}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Orta Alan: Sol 3D Beyin Boşluğu + Sağ Canlı Telemetri & Simülasyon Paneli */}
            <div className="mx-auto grid w-full max-w-[1380px] items-center gap-6 lg:grid-cols-12">
              <div className="hidden lg:col-span-7 lg:block" aria-hidden="true" />

              <aside className="hud-panel rounded-2xl p-4 sm:p-5 md:p-6 lg:col-span-5">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span
                    className="font-mono-code inline-flex items-center gap-2 text-[10px] tracking-[0.15em] whitespace-nowrap uppercase sm:text-[11px]"
                    style={{ color: currentRegion.accentHex }}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor: currentRegion.accentHex,
                        boxShadow: `0 0 12px ${currentRegion.accentHex}`,
                      }}
                    />
                    [[ {currentRegion.code} / 05 ]] · {currentRegion.bandLabel}
                  </span>
                  <span className="font-mono-code text-[10px] tracking-[0.12em] whitespace-nowrap text-white/45 uppercase">
                    {currentRegion.lobeTag}
                  </span>
                </div>

                <h3 className="font-display mt-3 text-2xl font-semibold tracking-[-0.03em] text-white md:text-[28px]">
                  <ScrambleText text={currentRegion.name} enabled={motionEnabled} />
                </h3>

                <p className="mt-2.5 text-[13px] leading-relaxed text-white/70 md:text-sm">
                  {currentRegion.summary}
                </p>

                {/* Canlı EEG Dalga Osiloskopu + Dinamik Sinaptik Koherans Ölçeri */}
                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-mono-code text-[10px] tracking-[0.16em] text-white/45 uppercase">
                      CANLI SİNAPTİK DALGA · KOHERANS{' '}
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

                {/* Çalışan Canlı Etkileşim Kontrolleri: Uyarım Frekansı + Sinaps Ateşle */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/5 px-3 py-1.5">
                    <span className="font-mono-code text-[10px] tracking-[0.12em] text-white/55 uppercase">
                      UYARIM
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
                    onClick={() => {
                      setPulseBoost((v) => Math.min(10, v + 1))
                      stageRef.current?.fireBrainShockAtNdc(-0.22, 0)
                      soundEngine.playPulse(activeRegion)
                    }}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold tracking-[0.08em] text-[#05060A] uppercase transition-transform hover:-translate-y-0.5"
                    style={{ backgroundColor: currentRegion.accentHex }}
                  >
                    <span>Sinaps Ateşle</span>
                    <span aria-hidden="true">✦</span>
                  </button>
                </div>
              </aside>
            </div>

            {/* Masaüstü Alt Bölge Seçici HUD Çubuğu (mobilde kartın üstünde tek şerit olarak yer alır) */}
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
                        className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-all md:px-3.5 ${
                          active
                            ? 'bg-white text-[#05060A]'
                            : 'text-white/65 hover:bg-white/8 hover:text-white'
                        }`}
                      >
                        <span
                          className={`font-mono-code text-[10px] ${
                            active ? 'text-[#05060A]/65' : 'text-white/40'
                          }`}
                        >
                          {r.code}
                        </span>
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

              <span className="font-mono-code hidden text-[10px] tracking-[0.16em] text-white/45 uppercase md:inline">
                TUŞLAR: [1–5] LOB · [SPACE] DARBE · [M] SES
              </span>
            </div>
          </div>
        </section>

        {/* =====================================================================
            PERDE 3 · 3D KAPSÜL (18K Nöron Kozmik Halkaya Dönüşür · Obsidyen Keynote)
           ===================================================================== */}
        <section
          id="capsule"
          ref={capsuleSecRef}
          data-cursor="KAPSÜLÜ SAVUR"
          onPointerDown={handleCapsuleDown}
          onPointerMove={handleCapsuleMove}
          onPointerUp={handleCapsuleUp}
          onPointerLeave={handleCapsuleUp}
          className="c-fg relative cursor-grab select-none px-6 pt-28 pb-24 active:cursor-grabbing md:px-12 md:pt-36"
        >
          <div className="mx-auto max-w-[1380px]">
            <div className="max-w-2xl">
              <Reveal>
                <p className="font-mono-code text-[11px] tracking-[0.2em] text-[#00E5FF] uppercase">
                  {SITE_CONFIG.capsule.indexTag}
                </p>
              </Reveal>
              <RevealLines
                as="h2"
                delay={80}
                className="font-display mt-4 text-[clamp(2.5rem,5.2vw,4.8rem)] leading-[0.92] font-semibold"
                lines={[SITE_CONFIG.capsule.title]}
              />
              <Reveal delay={220}>
                <p className="c-soft mt-5 max-w-lg text-[15px] leading-relaxed md:text-base">
                  {SITE_CONFIG.capsule.lead}
                </p>
              </Reveal>

              {/* Canlı Formülasyon Profili Seçici (3D Kapsül Rengi & Sarmal Hızı Değişir) */}
              <Reveal delay={300}>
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
                          onClick={() => {
                            setCapsuleProfile(prof.id)
                            soundEngine.playPulse(
                              prof.id === 'gamma' ? 0 : prof.id === 'theta' ? 1 : 3,
                            )
                          }}
                          className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-3.5 py-2 text-xs font-medium transition-all ${
                            active
                              ? 'bg-white text-[#05060A]'
                              : 'text-white/70 hover:bg-white/8 hover:text-white'
                          }`}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: prof.accentHex }}
                          />
                          <span>{prof.label}</span>
                        </button>
                      )
                    })}
                  </div>
                  <span className="font-mono-code text-[11px] text-white/50">
                    {currentProfile.note}
                  </span>
                </div>
              </Reveal>
            </div>

            {/* 3-Vuruşlu CAD Patlatma Akışı (Mobilde üst 3D penceresi açık kalır, masaüstünde sağ/sol dönüşümlü) */}
            <div className="mt-8 space-y-10 lg:mt-12 lg:space-y-12">
              {SITE_CONFIG.capsule.beats.map((beat) => {
                const isRight = beat.align === 'right'
                return (
                  <article
                    key={beat.code}
                    className="grid items-end gap-8 pt-[34svh] pb-6 lg:min-h-[84svh] lg:grid-cols-12 lg:items-center lg:pt-24 lg:pb-10"
                  >
                    <div
                      className={`hud-panel rounded-2xl p-6 md:p-8 lg:col-span-5 ${
                        isRight ? 'lg:col-start-8' : 'lg:col-start-1'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span
                          className="font-mono-code text-[11px] tracking-[0.18em] uppercase"
                          style={{ color: currentProfile.accentHex }}
                        >
                          [[ {beat.code} ]] · {beat.pose}
                        </span>
                      </div>

                      <h3 className="font-display mt-4 text-[clamp(1.8rem,3.1vw,2.7rem)] leading-[0.98] font-semibold text-white">
                        {beat.title}
                      </h3>
                      <p className="mt-1.5 text-sm font-medium text-white/55">{beat.subtitle}</p>

                      <p className="mt-4 text-sm leading-relaxed text-white/75">{beat.body}</p>

                      <ul className="mt-5 space-y-2.5 border-t border-white/10 pt-5 text-[13px] text-white/80">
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
            </div>

            {/* Yapışkan Alt Kapsül Formülasyon Çubuğu: Her 3 CAD durağında anlık renk/hız değiştir */}
            <div className="sticky bottom-6 z-30 mt-6 flex justify-center">
              <div
                role="group"
                aria-label="Hızlı kapsül profil değiştirici"
                className="hud-dock inline-flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto rounded-full p-1.5"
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
                      onClick={() => {
                        setCapsuleProfile(prof.id)
                        const hz = prof.id === 'gamma' ? 40 : prof.id === 'theta' ? 8 : 2
                        soundEngine.tuneBand(hz)
                        soundEngine.playPulse(
                          prof.id === 'gamma' ? 0 : prof.id === 'theta' ? 1 : 3,
                        )
                      }}
                      className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-all ${
                        active
                          ? 'bg-white text-[#05060A]'
                          : 'text-white/70 hover:bg-white/8 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: prof.accentHex }}
                      />
                      <span>{prof.code}</span>
                      <span className="hidden sm:inline">· {prof.band}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            PERDE 4 · LUSION MİMARİ ARA (Kemik Beyazı #ECEAE4 Editoryal Kontrast)
           ===================================================================== */}
        <section
          id="manifesto"
          ref={manifestoSecRef}
          className="c-fg relative px-6 pt-36 pb-28 md:px-12 md:pt-44 md:pb-36"
        >
          <div className="mx-auto max-w-[1380px]">
            <div className="grid items-end gap-8 border-b pb-12 b-line lg:grid-cols-12">
              <div className="lg:col-span-8">
                <Reveal>
                  <p className="font-mono-code c-muted text-[11px] tracking-[0.2em] uppercase">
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
                <Reveal delay={220}>
                  <p className="c-soft text-[15px] leading-relaxed">{SITE_CONFIG.manifesto.lead}</p>
                </Reveal>
              </div>
            </div>

            {/* Lusion Tarzı İnce Çizgili Etkileşimli Mimari Satırlar (Masaüstü, Tablet & Mobil sıfır kırılma!) */}
            <div className="mt-4 divide-y b-line border-b">
              {SITE_CONFIG.manifesto.rows.map((row, idx) => {
                const isOpen = hoveredArchIdx === idx
                return (
                  <button
                    key={row.code}
                    type="button"
                    onMouseEnter={() => setHoveredArchIdx(idx)}
                    onFocus={() => setHoveredArchIdx(idx)}
                    onClick={() => {
                      setHoveredArchIdx(idx)
                      soundEngine.playHover()
                    }}
                    className="group block w-full cursor-pointer py-6 text-left transition-colors md:py-7"
                  >
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-6 lg:gap-8">
                      {/* Üst mobil şeridi: [[ 01 ]] sol + metrik sağ; masaüstünde tek satır sabit genişlik */}
                      <div className="flex items-center justify-between md:w-20 md:shrink-0">
                        <span className="font-mono-code c-muted text-xs tracking-[0.16em] whitespace-nowrap">
                          [[ {row.code} ]]
                        </span>
                        <span className="font-display text-2xl font-semibold tabular-nums md:hidden">
                          {row.metric}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="font-display text-xl font-semibold tracking-[-0.03em] transition-transform duration-300 group-hover:translate-x-1.5 sm:text-2xl lg:text-3xl">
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

                      <div className="font-display hidden shrink-0 text-right text-3xl font-semibold tabular-nums md:block md:w-28 lg:w-32 lg:text-4xl">
                        {row.metric}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </section>

        {/* =====================================================================
            PERDE 5 · FİNALE (Derin Obsidyen'e Dönüş + 3D Beyin Silüeti + Canlı QR)
           ===================================================================== */}
        <footer
          id="finale"
          ref={finaleSecRef}
          data-cursor="YÖRÜNGE · ATEŞLE"
          onPointerDown={handleBrainDown}
          onPointerMove={handleBrainMove}
          onPointerUp={handleBrainUp}
          onPointerLeave={() => {
            brainDragRef.current.active = false
          }}
          className="c-fg relative flex min-h-[92svh] flex-col justify-between px-6 pt-[32svh] pb-10 md:px-12 lg:pt-36"
        >
          <div className="mx-auto grid w-full max-w-[1380px] items-end gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <Reveal>
                <p className="font-mono-code text-[11px] tracking-[0.2em] text-[#00E5FF] uppercase">
                  {SITE_CONFIG.finale.indexTag}
                </p>
              </Reveal>
              <RevealLines
                as="h2"
                delay={100}
                className="font-display mt-5 text-[clamp(3.1rem,6.8vw,6.2rem)] leading-[0.88] font-semibold"
                lines={[
                  SITE_CONFIG.finale.lines[0],
                  SITE_CONFIG.finale.lines[1],
                  <span key="f3" className="text-white/45">
                    {SITE_CONFIG.finale.lines[2]}
                  </span>,
                ]}
              />
              <Reveal delay={260}>
                <p className="c-soft mt-6 max-w-md text-[15px] leading-relaxed">
                  {SITE_CONFIG.finale.lead}
                </p>
              </Reveal>
              <Reveal delay={340}>
                <div className="mt-8 flex flex-wrap items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => handleJump('#hero')}
                    className="btn-primary-world cursor-pointer px-6 py-3.5"
                  >
                    {SITE_CONFIG.finale.primaryCta}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="btn-ghost-world cursor-pointer px-5 py-3.5"
                  >
                    {copied ? SITE_CONFIG.finale.copiedLabel : SITE_CONFIG.finale.copyCta}
                  </button>
                </div>
              </Reveal>
            </div>

            <div className="flex flex-col items-start gap-4 lg:col-span-5 lg:items-end">
              <QrBadge value={qrValue} caption={SITE_CONFIG.brand.qrCaption} />
              <button
                type="button"
                onClick={() => setMotionEnabled((v) => !v)}
                className="font-mono-code c-muted cursor-pointer text-[11px] tracking-[0.14em] uppercase transition-colors hover:text-white"
              >
                HAREKET: {motionEnabled ? 'AÇIK' : 'SAKİN'}
              </button>
            </div>
          </div>

          <div className="b-line font-mono-code c-muted mx-auto mt-16 flex w-full max-w-[1380px] flex-wrap items-center justify-between gap-4 border-t pt-6 text-[11px] tracking-[0.16em] uppercase">
            <span>{SITE_CONFIG.finale.footerLeft}</span>
            <span>{SITE_CONFIG.finale.footerRight}</span>
          </div>
        </footer>
      </main>
    </div>
  )
}

export default App
