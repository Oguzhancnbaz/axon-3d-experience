import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { QrBadge } from './components/QrBadge'
import { Reveal, RevealLines } from './components/Reveal'
import { TimelineRuler } from './components/TimelineRuler'
import { SITE_CONFIG } from './content/projectConfig'
import { createMotion } from './engine/motion'
import type { Motion } from './engine/motion'
import { soundEngine } from './engine/sound'
import Portal from './Portal'
import { ORDER, onFrame } from './engine/ticker'
import type { OpticalStageHandle } from './components/OpticalStageCanvas'
import type {
  CapsuleSurfaceTheme,
  PhysicsMode,
  PureStudioState,
  SynapseEnergyMode,
} from './scene/OpticalGlassStage'

const LazyOpticalStage = lazy(() => import('./components/OpticalStageCanvas'))

const SYNAPSE_MODES: Array<{ id: SynapseEnergyMode; label: string }> = [
  { id: 'balance', label: 'Denge' },
  { id: 'storm', label: 'Fırtına' },
  { id: 'resonance', label: 'Rezonans' },
  { id: 'slowmo', label: 'Ağır Çekim' },
]

const PHYSICS_MODES: Array<{ id: PhysicsMode; label: string }> = [
  { id: 'magnet', label: 'Mıknatıs' },
  { id: 'zero-g', label: 'Sıfır Yerçekimi' },
  { id: 'gravity', label: 'Yerçekimi' },
]

const CAPSULE_SWATCHES: Array<{ id: CapsuleSurfaceTheme; label: string; dotClass: string }> = [
  { id: 'pearl', label: 'İnci', dotClass: 'bg-[#F5F5F7] border-[#1D1D1F]/25' },
  { id: 'obsidian', label: 'Obsidyen', dotClass: 'bg-[#090C12] border-white/25' },
  { id: 'sapphire', label: 'Safir', dotClass: 'bg-[#081A2C] border-[#5CE1E6]/40' },
]

/* =========================================================================
   DÜNYA RENGİ: arka plan + yazı rengi tek formülden, kaydırmaya bağlı akar.
   Sert bölüm kesimi yok; 3D sahnenin teması da aynı değerlerden beslenir.
   ========================================================================= */
type RGB = [number, number, number]

const PEARL: RGB = [240, 246, 253]
const ABYSS: RGB = [4, 10, 18]
const INK: RGB = [5, 7, 11]
const THEME_BG: Record<CapsuleSurfaceTheme, RGB> = {
  pearl: PEARL,
  obsidian: [9, 12, 18],
  sapphire: [8, 26, 44],
}
const FG_ON_LIGHT = { fg: [10, 25, 53], soft: [55, 74, 100], muted: [82, 101, 126] } as const
const FG_ON_DARK = { fg: [245, 245, 247], soft: [196, 204, 214], muted: [152, 162, 179] } as const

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
  const [darkChrome, setDarkChrome] = useState(false)
  const [activeMechStep, setActiveMechStep] = useState(0)
  const [synapseMode, setSynapseMode] = useState<SynapseEnergyMode>('storm')
  const [synapseIntensity, setSynapseIntensity] = useState(1.0)
  const [physicsMode, setPhysicsMode] = useState<PhysicsMode>('magnet')
  const [capsuleTheme, setCapsuleTheme] = useState<CapsuleSurfaceTheme>('pearl')
  const [audioOn, setAudioOn] = useState(false)
  const [motionEnabled, setMotionEnabled] = useState(true)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  const worldRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<OpticalStageHandle>(null)
  const motionRef = useRef<Motion | null>(null)
  const totalProgressRef = useRef(0)
  const synapseDragRef = useRef({ active: false, moved: false, lastX: 0, lastY: 0 })
  const capsuleDragRef = useRef({ active: false, lastX: 0, lastY: 0 })

  const mechanismSecRef = useRef<HTMLElement>(null)
  const opticsSecRef = useRef<HTMLElement>(null)
  const physicsSecRef = useRef<HTMLElement>(null)
  const capsuleSecRef = useRef<HTMLElement>(null)
  const contactSecRef = useRef<HTMLElement>(null)

  const stageStateRef = useRef<PureStudioState>({
    mechanismBlend: 0,
    mechanismStep: 0,
    opticsDarkBlend: 0,
    synapseMode: 'storm',
    synapseIntensity: 1.0,
    physicsBlend: 0,
    physicsMode: 'magnet',
    capsuleBlend: 0,
    capsuleProgress: 0,
    capsuleTheme: 'pearl',
    finaleBlend: 0,
    scrollVelocity: 0,
    pointerX: 0,
    pointerY: 0,
    motionEnabled: true,
  })

  useEffect(() => {
    const s = stageStateRef.current
    s.synapseMode = synapseMode
    s.synapseIntensity = synapseIntensity
    s.physicsMode = physicsMode
    s.capsuleTheme = capsuleTheme
    s.motionEnabled = motionEnabled
  }, [synapseMode, synapseIntensity, physicsMode, capsuleTheme, motionEnabled])

  // Küresel imleç takibi (plazma çekimi, fizik itme alanı ve kapsül yay tepkisi)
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

  // DÜNYA RENGİ DÖNGÜSÜ (Tempus v1): arka plan + yazı rengi + parıltı birlikte akar
  useEffect(() => {
    const root = worldRef.current
    if (!root) return

    const sm = {
      dark: 0,
      cap: 0,
      fin: 0,
      capCol: [...PEARL] as RGB,
    }
    let lastKey = ''
    let lastDark = false

    const off = onFrame(({ deltaTime }) => {
      const dt = Math.min(0.05, Math.max(0.001, deltaTime / 1000))
      // 3D sahneyle aynı yumuşatma hızı: tema ve arka plan senkron kalır
      const k = 1 - Math.exp(-6 * dt)
      const s = stageStateRef.current

      const tDark = 1 - s.physicsBlend
      const tCap = s.capsuleBlend * (1 - Math.min(1, s.finaleBlend * 1.35))
      sm.dark += (tDark - sm.dark) * k
      sm.cap += (tCap - sm.cap) * k
      sm.fin += (s.finaleBlend - sm.fin) * k
      const theme = THEME_BG[s.capsuleTheme]
      for (let i = 0; i < 3; i++) sm.capCol[i] += (theme[i] - sm.capCol[i]) * k

      // Dikleştirilmiş eğri: orta (mat gri) tonda az vakit geçirilir, geçiş net hissedilir
      let bg = mixRgb(PEARL, ABYSS, sstep(0.12, 0.88, sm.dark))
      bg = mixRgb(bg, sm.capCol, sstep(0.1, 0.9, sm.cap))
      bg = mixRgb(bg, INK, sstep(0.1, 0.9, sm.fin))

      const lum = (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255
      // Yazı rengi arka planın parlaklığına göre dar bir bantta döner (orta tonda kısa süreli geçiş)
      const tf = sstep(0.4, 0.62, 1 - lum)
      const fg = mixRgb(FG_ON_LIGHT.fg, FG_ON_DARK.fg, tf)
      const soft = mixRgb(FG_ON_LIGHT.soft, FG_ON_DARK.soft, tf)
      const muted = mixRgb(FG_ON_LIGHT.muted, FG_ON_DARK.muted, tf)
      const glow = sm.dark * (1 - sm.cap)

      const key = `${fmt(bg)}|${fmt(fg)}|${glow.toFixed(3)}`
      if (key !== lastKey) {
        lastKey = key
        root.style.setProperty('--bg-rgb', fmt(bg))
        root.style.setProperty('--fg-rgb', fmt(fg))
        root.style.setProperty('--soft-rgb', fmt(soft))
        root.style.setProperty('--muted-rgb', fmt(muted))
        root.style.setProperty('--glow', glow.toFixed(3))
      }

      const isDark = lum < 0.5
      if (isDark !== lastDark) {
        lastDark = isDark
        setDarkChrome(isDark)
      }
    }, ORDER.animation)

    return () => off()
  }, [])

  // 5 Perdelik Koreografi — her perde bir önceki perdeden "devralır"
  useEffect(() => {
    const triggers: ScrollTrigger[] = []

    // Perde 1 -> 2: 3D cam sinaps kamera yakınlaşması ve 01–03 adımları
    if (mechanismSecRef.current) {
      triggers.push(
        ScrollTrigger.create({
          trigger: mechanismSecRef.current,
          start: 'top 95%',
          end: 'top 15%',
          scrub: true,
          onUpdate: (self) => {
            stageStateRef.current.mechanismBlend = self.progress
          },
        }),
      )

      triggers.push(
        ScrollTrigger.create({
          trigger: mechanismSecRef.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: true,
          onUpdate: (self) => {
            const step = self.progress < 0.34 ? 0 : self.progress < 0.68 ? 1 : 2
            stageStateRef.current.mechanismStep = self.progress * 2
            setActiveMechStep((prev) => (prev === step ? prev : step))
          },
        }),
      )
    }

    // Perde 2 -> 3: aynı sinaps, dünya karanlığa akar
    if (opticsSecRef.current) {
      triggers.push(
        ScrollTrigger.create({
          trigger: opticsSecRef.current,
          start: 'top 85%',
          end: 'top 25%',
          scrub: true,
          onUpdate: (self) => {
            stageStateRef.current.opticsDarkBlend = self.progress
          },
        }),
      )
    }

    // Perde 3 -> 4: sinaps yarığından kesecikler fışkırır, dünya tekrar aydınlanır
    if (physicsSecRef.current) {
      triggers.push(
        ScrollTrigger.create({
          trigger: physicsSecRef.current,
          start: 'top 84%',
          end: 'top 25%',
          scrub: true,
          onUpdate: (self) => {
            stageStateRef.current.physicsBlend = self.progress
          },
        }),
      )
    }

    // Perde 4 -> 5: tüm cisimler kapsülün konumuna akar, kapsül belirir
    if (capsuleSecRef.current) {
      triggers.push(
        ScrollTrigger.create({
          trigger: capsuleSecRef.current,
          start: 'top 82%',
          end: 'top 20%',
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

    // Perde 5 -> 6: kapsül söner, dünya mürekkebe döner
    if (contactSecRef.current) {
      triggers.push(
        ScrollTrigger.create({
          trigger: contactSecRef.current,
          start: 'top 88%',
          end: 'top 30%',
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
      motionRef.current?.lenis.scrollTo(0, { duration: 1.4 })
      return
    }
    const target = document.querySelector(href)
    if (target && motionRef.current) {
      motionRef.current.lenis.scrollTo(target as HTMLElement, { duration: 1.4 })
    } else if (target) {
      target.scrollIntoView()
    }
  }, [])

  const handleToggleAudio = useCallback(() => {
    setAudioOn(soundEngine.toggle())
  }, [])

  // 3D cam sinaps: tutup çevir + tıklayınca nörotransmitter fırtınası
  const handleSynapseDown = (e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return
    synapseDragRef.current = { active: true, moved: false, lastX: e.clientX, lastY: e.clientY }
  }

  const handleSynapseMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = synapseDragRef.current
    if (!drag.active) return
    const dx = e.clientX - drag.lastX
    const dy = e.clientY - drag.lastY
    if (Math.hypot(dx, dy) > 3) drag.moved = true
    drag.lastX = e.clientX
    drag.lastY = e.clientY
    stageRef.current?.flingSynapse(dx, dy)
  }

  const handleSynapseUp = () => {
    const drag = synapseDragRef.current
    if (!drag.active) return
    drag.active = false
    if (!drag.moved) {
      stageRef.current?.fireSynapseBurst()
      soundEngine.playPulse(1)
    }
  }

  const handlePhysicsStageClick = useCallback((e: React.MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement
    if (target.closest('button, a')) return
    const ndcX = (e.clientX / window.innerWidth) * 2 - 1
    const ndcY = -(e.clientY / window.innerHeight) * 2 + 1
    stageRef.current?.blastPhysicsAtNdc(ndcX, ndcY)
    soundEngine.playPulse(Math.floor(((ndcX + 1) / 2) * 4))
  }, [])

  const handleCapsulePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return
    capsuleDragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY }
  }

  const handleCapsulePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = capsuleDragRef.current
    if (!drag.active) return
    const dx = e.clientX - drag.lastX
    const dy = e.clientY - drag.lastY
    drag.lastX = e.clientX
    drag.lastY = e.clientY
    stageRef.current?.flingCapsule(dx, dy)
  }

  const handleCapsulePointerUp = () => {
    capsuleDragRef.current.active = false
  }

  const handleSelectMechStep = (idx: number) => {
    setActiveMechStep(idx)
    stageStateRef.current.mechanismStep = idx
    stageRef.current?.fireSynapseBurst()
    soundEngine.playPulse(idx)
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

  return (
    <div
      ref={worldRef}
      className={`world relative min-h-svh ${!motionEnabled ? 'motion-off' : ''}`}
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-full focus:bg-[#1D1D1F] focus:px-4 focus:py-2 focus:text-xs focus:text-[#F5F5F7]"
      >
        İçeriğe geç
      </a>

      {/* DÜNYA ARKA PLANI (z-0): bölüm sınırlarında sert kesim yok, tek renk kaydırmayla akar */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{ backgroundColor: 'rgb(var(--bg-rgb))' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          opacity: 'var(--glow)',
          background:
            'radial-gradient(ellipse at 68% 50%, rgba(28,118,148,0.28) 0%, rgba(4,10,18,0) 62%)',
        }}
      />

      {/* TEK SABİT %100 SAF KOD WEBGL2 TUVALİ (z-10) */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        <Suspense fallback={null}>
          {mountStage && (
            <LazyOpticalStage
              ref={stageRef}
              stateRef={stageStateRef}
              onReady={() => setStageReady(true)}
            />
          )}
        </Suspense>
      </div>

      <Portal audio={audioOn} toggle={handleToggleAudio} jump={handleJump} motion={motionEnabled} />
      <TimelineRuler progressRef={totalProgressRef} darkSurface={darkChrome} />

      <div
        aria-hidden="true"
        className="bg-fg fixed top-0 right-0 left-0 z-50 h-[2px] origin-left transition-all duration-700"
        style={{
          transform: stageReady ? 'scaleX(1)' : 'scaleX(0.3)',
          opacity: stageReady ? 0 : 0.7,
        }}
      />

      {/* PREMOTIO TARZI TEK PARÇA BUZLU CAM ÜST BAR — renkleri dünya rengini takip eder (z-40) */}
      <header className="fixed top-4 right-4 left-4 z-40 mx-auto max-w-[1340px]">
        <div className="glass-pill-nav glass-pill-nav-world flex h-14 items-center justify-between rounded-full border px-3 pl-4 md:px-4 md:pl-5">
          <a
            href="#hero"
            onClick={(e) => {
              e.preventDefault()
              handleJump('#hero')
            }}
            className="inline-flex items-center gap-2 text-2xl font-bold tracking-[-0.065em]"
          >
            <span
              aria-hidden="true"
              className="bg-fg c-bg flex h-7 w-7 items-center justify-center rounded-lg"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <circle cx="4.5" cy="7" r="2.2" fill="currentColor" />
                <circle cx="9.8" cy="7" r="2.2" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </span>
            <span>{SITE_CONFIG.brand.name}</span>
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
                className="nav-pill-link"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleAudio}
              aria-pressed={audioOn}
              className="nav-pill-link hidden cursor-pointer gap-2 sm:inline-flex"
            >
              <svg aria-hidden="true" width="19" height="18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <path d="M2 7v4 M6 4v10 M10 2v14 M14 5v8 M18 7v4" />
              </svg>
              <span>{audioOn ? 'Ses açık' : 'Ses'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleJump('#physics')}
              className="pill-cta-world cursor-pointer px-4 py-2"
            >
              <span>Fizik alanı</span>
              <span aria-hidden="true">→</span>
            </button>

            <button
              type="button"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((v) => !v)}
              className="nav-pill-link cursor-pointer md:hidden"
            >
              {mobileOpen ? 'Kapat' : 'Menü'}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav
            aria-label="Mobil gezinme"
            className="glass-pill-nav glass-pill-nav-world mt-2 flex flex-col gap-1 rounded-3xl border p-3 md:hidden"
          >
            {SITE_CONFIG.nav.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault()
                  handleJump(item.href)
                }}
                className="nav-pill-link justify-between py-2.5"
              >
                <span>{item.label}</span>
                <span aria-hidden="true">→</span>
              </a>
            ))}
          </nav>
        )}
      </header>

      {/* Tüm içerik 3B tuvalin üstünde (z-20); bölümlerin kendi arka planı yok */}
      <main id="main" className="relative z-20">
        {/* =====================================================================
            PERDE 1 · AÇILIŞ — 3D cam sinaps: tut-çevir, tıkla-ateşle
           ===================================================================== */}
        <section
          id="intro"
          onPointerDown={handleSynapseDown}
          onPointerMove={handleSynapseMove}
          onPointerUp={handleSynapseUp}
          onPointerLeave={() => {
            synapseDragRef.current.active = false
          }}
          className="c-fg relative flex min-h-svh cursor-grab select-none items-center px-6 pt-[52svh] pb-20 active:cursor-grabbing md:px-10 md:pt-24 lg:px-14"
        >
          <div className="relative mx-auto flex w-full max-w-[1440px] justify-center md:justify-end">
            <div className="intro-copy w-full text-center md:w-[46%] md:text-left">
              <Reveal delay={300}>
                <p className="signal-label font-mono-code">
                  {SITE_CONFIG.hero.eyebrow}
                </p>
              </Reveal>

              <RevealLines
                as="h1"
                delay={380}
                className="font-display mt-5 text-[clamp(3.2rem,14vw,5rem)] leading-[1.04] font-medium md:text-[min(8vw,14svh,8rem)]"
                lines={[
                  SITE_CONFIG.hero.line1,
                  <>
                    {SITE_CONFIG.hero.line2Prefix}{' '}
                    <span className="signal-word">{SITE_CONFIG.hero.line2Paren}</span>
                  </>,
                ]}
              />

              <Reveal delay={640}>
                <p className="c-soft mx-auto mt-6 max-w-[26rem] text-[15px] leading-relaxed text-pretty md:mx-0 lg:text-base">
                  {SITE_CONFIG.hero.lead}
                </p>
              </Reveal>

              <Reveal delay={760}>
                <div className="intro-actions mt-7 flex flex-wrap items-center justify-center gap-3 md:justify-start">
                  <button
                    type="button"
                    onClick={() => handleJump('#mechanism')}
                    className="pill-cta-world cursor-pointer px-5 py-3"
                  >
                    <span>{SITE_CONFIG.hero.primaryCta}</span>
                    <span aria-hidden="true">→</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stageRef.current?.fireSynapseBurst()
                      soundEngine.playPulse(0)
                    }}
                    className="c-fg b-line inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium"
                  >
                    <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M0 10h5l3-8 4 16 3-8h5"/></svg>
                    Sinapsı ateşle
                  </button>
                </div>
              </Reveal>
            </div>
          </div>

          <div className="c-muted pointer-events-none absolute right-6 bottom-8 left-6 mx-auto flex max-w-[1340px] items-center justify-between text-xs md:right-12 md:left-12">
            <span className="inline-flex items-center gap-2"><svg width="22" height="20" viewBox="0 0 22 20" fill="none" stroke="currentColor" aria-hidden="true"><ellipse cx="11" cy="10" rx="10" ry="5"/><circle cx="11" cy="10" r="2" fill="currentColor"/></svg>Sürükle ve döndür</span>
            <span>Aşağı kaydır ↓</span>
          </div>
        </section>

        {/* =====================================================================
            PERDE 2 · MEKANİZMA — aynı sinaps yakınlaşır, adımlar sırayla belirir
           ===================================================================== */}
        <section
          id="mechanism"
          ref={mechanismSecRef}
          onPointerDown={handleSynapseDown}
          onPointerMove={handleSynapseMove}
          onPointerUp={handleSynapseUp}
          onPointerLeave={() => {
            synapseDragRef.current.active = false
          }}
          className="c-fg relative min-h-[200svh] cursor-grab select-none px-6 active:cursor-grabbing md:px-12"
        >
          <div className="sticky top-0 flex h-svh items-center">
            <div className="mx-auto grid w-full max-w-[1340px] items-center gap-10 lg:grid-cols-12">
              <div className="hidden lg:col-span-6 lg:block" aria-hidden="true" />

              <div className="rounded-3xl bg-[rgb(var(--bg-rgb)/0.75)] p-6 backdrop-blur-md lg:col-span-5 lg:col-start-8 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
                <Reveal>
                  <p className="c-muted text-xs font-medium">{SITE_CONFIG.mechanism.eyebrow}</p>
                </Reveal>
                <RevealLines
                  delay={80}
                  className="font-display mt-3 text-[clamp(2.3rem,4.4vw,3.9rem)] leading-[0.94] font-normal"
                  lines={[
                    SITE_CONFIG.mechanism.title,
                    <span key="m" className="c-muted">
                      {SITE_CONFIG.mechanism.titleMuted}
                    </span>,
                  ]}
                />

                <div className="b-line mt-9 space-y-6 border-l pl-6">
                  {SITE_CONFIG.mechanism.steps.map((step, idx) => {
                    const isActive = idx === activeMechStep
                    return (
                      <Reveal key={step.code} delay={260 + idx * 110}>
                        <button
                          type="button"
                          onClick={() => handleSelectMechStep(idx)}
                          className={`block w-full cursor-pointer text-left transition-opacity duration-500 ${
                            isActive ? 'opacity-100' : 'opacity-35 hover:opacity-75'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <span className={`step-pill ${isActive ? 'bg-fg c-bg' : ''}`}>
                                {step.code}
                              </span>
                              <span className="font-display text-2xl font-medium">{step.title}</span>
                            </div>
                            <span className="font-mono-code c-muted text-xs tabular-nums">
                              {step.metric}
                            </span>
                          </div>
                          <p className="c-soft mt-2.5 max-w-sm pl-12 text-sm leading-relaxed">
                            {step.body}
                          </p>
                        </button>
                      </Reveal>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            PERDE 3 · PLAZMA — dünya karanlığa akar, zaman kontrolü
           ===================================================================== */}
        <section
          id="optics"
          ref={opticsSecRef}
          onPointerDown={handleSynapseDown}
          onPointerMove={handleSynapseMove}
          onPointerUp={handleSynapseUp}
          onPointerLeave={() => {
            synapseDragRef.current.active = false
          }}
          className="c-fg relative min-h-[155svh] cursor-grab select-none px-6 active:cursor-grabbing md:px-12"
        >
          <div className="sticky top-0 flex h-svh flex-col justify-between pt-28 pb-9">
            <div className="pointer-events-none mx-auto w-full max-w-[1340px]">
              <Reveal>
                <p className="c-muted text-xs font-medium">{SITE_CONFIG.optics.eyebrow}</p>
              </Reveal>
              <RevealLines
                delay={80}
                className="font-display mt-3 max-w-lg text-[clamp(3rem,6vw,5.6rem)] leading-[0.9] font-normal"
                lines={[
                  SITE_CONFIG.optics.titleLine1,
                  <>
                    <span className="c-muted">{SITE_CONFIG.optics.titleParen}</span>{' '}
                    {SITE_CONFIG.optics.titleEnd}
                  </>,
                ]}
              />
              <Reveal delay={260}>
                <p className="c-soft mt-5 max-w-sm text-sm leading-relaxed">
                  {SITE_CONFIG.optics.hint}
                </p>
              </Reveal>
            </div>

            <Reveal delay={320}>
              <div className="mx-auto flex w-full max-w-[1340px] flex-wrap items-center gap-3">
                <div
                  role="radiogroup"
                  aria-label="3D sinaps enerji ve zaman modu"
                  className="inline-flex items-center gap-1 rounded-full bg-white/92 p-1.5 text-[#1D1D1F] shadow-[0_20px_50px_-15px_rgba(0,0,0,0.5)] backdrop-blur-xl"
                >
                  {SYNAPSE_MODES.map((m) => {
                    const active = synapseMode === m.id
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          setSynapseMode(m.id)
                          stageRef.current?.fireSynapseBurst()
                          soundEngine.playPulse(m.id === 'storm' ? 3 : m.id === 'slowmo' ? 0 : 2)
                        }}
                        className={`cursor-pointer rounded-full px-4 py-2 text-xs font-medium transition-colors duration-200 md:text-[13px] ${
                          active
                            ? 'bg-[#1D1D1F] text-[#F5F5F7]'
                            : 'text-[#1D1D1F]/75 hover:text-[#1D1D1F]'
                        }`}
                      >
                        {m.label}
                      </button>
                    )
                  })}
                </div>

                <div className="inline-flex items-center gap-3 rounded-full bg-white/92 px-4 py-2 text-[#1D1D1F] shadow-[0_20px_50px_-15px_rgba(0,0,0,0.5)] backdrop-blur-xl">
                  <span className="text-xs font-medium text-[#6E6E73]">Voltaj</span>
                  <button
                    type="button"
                    aria-label="Voltajı azalt"
                    onClick={() =>
                      setSynapseIntensity((v) => Math.max(0.4, Math.round((v - 0.2) * 10) / 10))
                    }
                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-black/12 text-xs hover:bg-black/6"
                  >
                    −
                  </button>
                  <span className="font-mono-code min-w-[42px] text-center text-xs font-medium tabular-nums">
                    {Math.round(synapseIntensity * 100)}%
                  </span>
                  <button
                    type="button"
                    aria-label="Voltajı artır"
                    onClick={() =>
                      setSynapseIntensity((v) => Math.min(1.6, Math.round((v + 0.2) * 10) / 10))
                    }
                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-black/12 text-xs hover:bg-black/6"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    stageRef.current?.fireSynapseBurst()
                    soundEngine.playPulse(4)
                  }}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-white/92 px-5 py-2.5 text-xs font-medium text-[#1D1D1F] shadow-[0_20px_50px_-15px_rgba(0,0,0,0.5)] backdrop-blur-xl transition-transform hover:-translate-y-0.5 md:text-[13px]"
                >
                  <span>Ateşle</span>
                  <span aria-hidden="true">✦</span>
                </button>
              </div>
            </Reveal>
          </div>
        </section>

        {/* =====================================================================
            PERDE 4 · KİNETİK — kesecikler sinaps yarığından fışkırıp havuzu doldurur
           ===================================================================== */}
        <section
          id="physics"
          ref={physicsSecRef}
          onClick={handlePhysicsStageClick}
          className="c-fg relative min-h-[145svh] cursor-pointer select-none px-6 md:px-12"
        >
          <div className="sticky top-0 flex h-svh flex-col justify-between pt-28 pb-9">
            <div className="pointer-events-none mx-auto w-full max-w-[1340px]">
              <Reveal>
                <p className="c-muted text-xs font-medium">{SITE_CONFIG.physics.eyebrow}</p>
              </Reveal>
              <RevealLines
                delay={80}
                className="font-display mt-3 max-w-lg text-[clamp(2.8rem,5.6vw,5.2rem)] leading-[0.91] font-normal"
                lines={[
                  SITE_CONFIG.physics.titleLine1,
                  <span key="p" className="c-muted">
                    {SITE_CONFIG.physics.titleParen}
                  </span>,
                  SITE_CONFIG.physics.titleEnd,
                ]}
              />
              <Reveal delay={320}>
                <p className="c-soft mt-5 max-w-sm text-sm leading-relaxed">
                  {SITE_CONFIG.physics.hint}
                </p>
              </Reveal>
            </div>

            <Reveal delay={380}>
              <div className="mx-auto flex w-full max-w-[1340px] flex-wrap items-center gap-3">
                <div
                  role="radiogroup"
                  aria-label="3D fizik simülasyon modu"
                  className="inline-flex items-center gap-1 rounded-full border border-black/8 bg-white/88 p-1.5 text-[#1D1D1F] shadow-[0_18px_40px_-18px_rgba(0,0,0,0.22)] backdrop-blur-xl"
                >
                  {PHYSICS_MODES.map((m) => {
                    const active = physicsMode === m.id
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          setPhysicsMode(m.id)
                          stageRef.current?.shakePhysics()
                          soundEngine.playPulse(m.id === 'magnet' ? 0 : m.id === 'zero-g' ? 2 : 4)
                        }}
                        className={`cursor-pointer rounded-full px-4 py-2 text-xs font-medium transition-colors duration-200 md:text-[13px] ${
                          active
                            ? 'bg-[#1D1D1F] text-[#F5F5F7]'
                            : 'text-[#1D1D1F]/70 hover:text-[#1D1D1F]'
                        }`}
                      >
                        {m.label}
                      </button>
                    )
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    stageRef.current?.shakePhysics()
                    soundEngine.playPulse(3)
                  }}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-black/8 bg-white/88 px-5 py-2.5 text-xs font-medium text-[#1D1D1F] shadow-[0_18px_40px_-18px_rgba(0,0,0,0.22)] backdrop-blur-xl transition-transform hover:-translate-y-0.5 md:text-[13px]"
                >
                  <span>Savur</span>
                  <span aria-hidden="true">↻</span>
                </button>
              </div>
            </Reveal>
          </div>
        </section>

        {/* =====================================================================
            PERDE 5 · KAPSÜL — fizik havuzu kapsülün konumuna akar, kapsül belirir
           ===================================================================== */}
        <section
          id="capsule"
          ref={capsuleSecRef}
          onPointerDown={handleCapsulePointerDown}
          onPointerMove={handleCapsulePointerMove}
          onPointerUp={handleCapsulePointerUp}
          onPointerLeave={handleCapsulePointerUp}
          className="c-fg relative cursor-grab select-none px-6 pt-28 pb-20 active:cursor-grabbing md:px-12 md:pt-36"
        >
          <div className="mx-auto max-w-[1340px]">
            <div className="b-line grid gap-8 border-b pb-16 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-7">
                <Reveal>
                  <p className="c-muted text-xs font-medium">{SITE_CONFIG.capsule.eyebrow}</p>
                </Reveal>
                <RevealLines
                  delay={80}
                  className="font-display mt-3 text-[clamp(2.5rem,5vw,4.6rem)] leading-[0.93] font-normal"
                  lines={[
                    SITE_CONFIG.capsule.title,
                    <>
                      <span className="c-muted">{SITE_CONFIG.capsule.titleParen}</span>{' '}
                      {SITE_CONFIG.capsule.titleEnd}
                    </>,
                  ]}
                />
                <Reveal delay={260}>
                  <p className="c-muted mt-5 max-w-md text-[15px] leading-relaxed">
                    {SITE_CONFIG.capsule.lead}
                  </p>
                </Reveal>
              </div>

              <Reveal delay={320} className="flex flex-col gap-3 lg:col-span-5 lg:items-end">
                <span className="c-muted text-xs font-medium">
                  Kapsülü sürükleyip savur · stüdyo yüzeyini değiştir
                </span>
                <div className="inline-flex items-center gap-2.5">
                  {CAPSULE_SWATCHES.map((sw) => {
                    const selected = sw.id === capsuleTheme
                    return (
                      <button
                        key={sw.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          setCapsuleTheme(sw.id)
                          soundEngine.playPulse(sw.id === 'pearl' ? 0 : sw.id === 'obsidian' ? 2 : 4)
                        }}
                        className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all ${
                          selected ? 'bg-fg c-bg border-transparent' : 'b-line c-fg opacity-75 hover:opacity-100'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`h-3.5 w-3.5 rounded-full border ${sw.dotClass}`}
                        />
                        <span>{sw.label}</span>
                      </button>
                    )
                  })}
                </div>
              </Reveal>
            </div>

            <div>
              {SITE_CONFIG.capsule.beats.map((beat) => {
                const isRight = beat.align === 'right'
                return (
                  <article
                    key={beat.code}
                    className="b-line grid min-h-[78svh] items-center gap-10 border-b py-16 lg:grid-cols-12 lg:py-24"
                  >
                    <div
                      className={`${
                        isRight ? 'lg:col-span-5 lg:col-start-8' : 'lg:col-span-5 lg:col-start-1'
                      }`}
                    >
                      <Reveal>
                        <div className="flex items-center gap-3">
                          <span className="step-pill">{beat.code}</span>
                          <span className="c-muted text-xs font-medium">{beat.pose}</span>
                        </div>
                      </Reveal>

                      <RevealLines
                        as="h3"
                        delay={80}
                        className="font-display mt-5 text-[clamp(2.2rem,4vw,3.4rem)] leading-[0.96] font-normal"
                        lines={[
                          beat.title,
                          <span key="a" className="c-muted">
                            {beat.accentWord}
                          </span>,
                        ]}
                      />

                      <Reveal delay={240}>
                        <p className="c-muted mt-5 text-[15px] leading-relaxed">{beat.body}</p>
                      </Reveal>

                      <Reveal delay={320}>
                        <ul className="b-line mt-7 space-y-2.5 border-y py-5 text-sm">
                          {beat.points.map((pt) => (
                            <li key={pt} className="flex items-center gap-3">
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 rounded-full bg-[#3AB8CF]"
                              />
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </Reveal>

                      <Reveal delay={400}>
                        <div className="mt-6 flex items-baseline justify-between">
                          <span className="c-muted text-xs font-medium">{beat.metricLabel}</span>
                          <span className="font-display text-3xl font-medium tabular-nums">
                            {beat.metricValue}
                          </span>
                        </div>
                      </Reveal>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        </section>

        {/* =====================================================================
            PERDE 6 · KAPANIŞ — kapsül söner, dünya mürekkebe döner
           ===================================================================== */}
        <section
          id="contact"
          ref={contactSecRef}
          className="c-fg relative px-6 pt-28 pb-16 md:px-12 md:pt-36"
        >
          <div className="mx-auto max-w-[1340px]">
            <div className="grid gap-12 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-8">
                <Reveal>
                  <p className="c-muted text-xs font-medium">{SITE_CONFIG.finale.eyebrow}</p>
                </Reveal>
                <RevealLines
                  delay={80}
                  className="font-display mt-4 text-[clamp(3.2rem,7.2vw,6.8rem)] leading-[0.9] font-normal"
                  lines={[
                    <>
                      {SITE_CONFIG.finale.line1}{' '}
                      <span className="c-muted">{SITE_CONFIG.finale.paren}</span>
                    </>,
                    SITE_CONFIG.finale.line2,
                  ]}
                />
                <Reveal delay={300}>
                  <p className="c-muted mt-6 max-w-md text-[15px] leading-relaxed">
                    {SITE_CONFIG.finale.lead}
                  </p>
                </Reveal>

                <Reveal delay={380}>
                  <div className="mt-9 flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={() => handleJump('#hero')}
                      className="pill-cta-world cursor-pointer px-6 py-3"
                    >
                      <span>{SITE_CONFIG.finale.primaryCta}</span>
                      <span aria-hidden="true">↑</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="b-line c-soft cursor-pointer rounded-full border px-5 py-3 text-[13px] font-medium transition-opacity hover:opacity-70"
                    >
                      {copied ? SITE_CONFIG.finale.copiedLabel : SITE_CONFIG.finale.copyCta}
                    </button>
                  </div>
                </Reveal>
              </div>

              <Reveal delay={460} className="lg:col-span-4 lg:flex lg:justify-end">
                <QrBadge value={qrValue} caption={SITE_CONFIG.brand.qrCaption} />
              </Reveal>
            </div>

            <footer className="b-line c-muted mt-24 flex flex-wrap items-center justify-between gap-4 border-t pt-6 text-xs">
              <span>{SITE_CONFIG.finale.footerLeft}</span>
              <div className="flex items-center gap-5">
                <button
                  type="button"
                  onClick={() => setMotionEnabled((m) => !m)}
                  className="cursor-pointer transition-opacity hover:opacity-70"
                >
                  Hareket: {motionEnabled ? 'Açık' : 'Sakin'}
                </button>
                <span>{SITE_CONFIG.finale.footerRight}</span>
              </div>
            </footer>
          </div>
        </section>
      </main>
    </div>
  )
}

export default App
