import { useEffect, useMemo, useRef, useState } from 'react'
import { ORDER, onFrame } from '../engine/ticker'

export interface ProtocolGoal {
  id: 'focus' | 'memory' | 'calm' | 'recovery'
  label: string
  subtitle: string
  lobeIdx: number
  lobeName: string
  rowIdx: number
  accentDark: string
  accentPaper: string
  timingStandard: string
  timingSplit: string
  peakWindow: string
  primaryCompound: string
  mechanism: string
}

const PROTOCOL_GOALS: ReadonlyArray<ProtocolGoal> = [
  {
    id: 'focus',
    label: 'Analitik çalışma ve odak',
    subtitle: 'Prefrontal · Sitikolin odaklı',
    lobeIdx: 0,
    lobeName: 'Prefrontal Korteks',
    rowIdx: 0,
    accentDark: '#89B8A0',
    accentPaper: '#24553F',
    timingStandard: '08:30 · 2 kapsül (hafif kahvaltı sonrası)',
    timingSplit: '08:30 · 1 kapsül + 13:00 · 1 kapsül',
    peakWindow: '45 dk – 6 saat',
    primaryCompound: 'Sitikolin 250 mg + L-Teanin 200 mg',
    mechanism:
      'Kolinerjik iletimi ve dikkat sürekliliğini destekler; kafein kaynaklı çarpıntı veya ani düşüş olmadan uzun çalışma bloklarına uyum sağlar.',
  },
  {
    id: 'memory',
    label: 'Yoğun öğrenme dönemi',
    subtitle: 'Hipokampus · Hericium odaklı',
    lobeIdx: 1,
    lobeName: 'Hipokampus',
    rowIdx: 1,
    accentDark: '#D4AE74',
    accentPaper: '#8C6329',
    timingStandard: '09:00 · 2 kapsül (çalışma öncesi)',
    timingSplit: '09:00 · 1 kapsül + 14:00 · 1 kapsül',
    peakWindow: '60 dk – 6 saat',
    primaryCompound: 'Hericium 300 mg + Fosfatidilserin 100 mg',
    mechanism:
      'Standardize Hericium ekstresi ve fosfatidilserin kombinasyonu, tekrarlı öğrenme günlerinde bellek konsolidasyonu ve sinaptik esnekliği destekler.',
  },
  {
    id: 'calm',
    label: 'Yüksek baskılı karar günleri',
    subtitle: 'Limbik sistem · L-Teanin odaklı',
    lobeIdx: 3,
    lobeName: 'Limbik Sistem',
    rowIdx: 2,
    accentDark: '#7AA8A6',
    accentPaper: '#1E5B58',
    timingStandard: '09:30 · 2 kapsül (oturumdan 30 dk önce)',
    timingSplit: '09:00 · 1 kapsül + 13:30 · 1 kapsül',
    peakWindow: '30 dk – 5.5 saat',
    primaryCompound: 'L-Teanin 200 mg + Sitikolin 250 mg',
    mechanism:
      'Uyku hali yaratmadan stres kaynaklı sempatik aşırı uyarılmayı yumuşatır; kritik toplantı ve karar süreçlerinde berrak sakinlik sağlar.',
  },
  {
    id: 'recovery',
    label: 'Uzun süreli zihinsel dayanıklılık',
    subtitle: 'Serebellum · Zar bütünlüğü',
    lobeIdx: 4,
    lobeName: 'Serebellum ve Oksipital',
    rowIdx: 3,
    accentDark: '#9DB49E',
    accentPaper: '#2E563B',
    timingStandard: '10:00 · 2 kapsül (öğle öncesi)',
    timingSplit: '09:30 · 1 kapsül + 14:30 · 1 kapsül',
    peakWindow: '45 dk – 6 saat',
    primaryCompound: 'Kompleks 850 mg · Uyarıcısız',
    mechanism:
      'Kafein ve uyarıcı içermeyen çift fazlı salınım profili, geç saatlere sarkan çalışma dönemlerinde gece uyku mimarisini bozmadan dayanıklılık sunar.',
  },
]

const AUTO_SEQUENCE: ReadonlyArray<{ goalId: ProtocolGoal['id']; hours: number }> = [
  { goalId: 'focus', hours: 6 },
  { goalId: 'memory', hours: 8 },
  { goalId: 'calm', hours: 5 },
  { goalId: 'recovery', hours: 7 },
]

const W = 560
const H = 108
const STEPS = 36

function computeCurveYs(rowIdx: number, sessionHours: number): number[] {
  const isSplit = sessionHours >= 7
  const durationFactor = (sessionHours - 2) / 8
  const plateauEnd = 0.48 + durationFactor * 0.36
  const ys: number[] = []
  for (let i = 0; i <= STEPS; i++) {
    const u = i / STEPS
    const rise = 1 - Math.exp(-u * (9.2 + rowIdx * 0.7))
    const secondWave = isSplit ? Math.exp(-Math.pow((u - 0.62) / 0.21, 2)) * 0.16 : 0
    const phaseRipple = Math.sin(u * Math.PI * (2.5 + rowIdx * 0.6)) * 0.025 * rise
    const tail =
      u > plateauEnd
        ? Math.exp(-Math.pow((u - plateauEnd) / (1 - plateauEnd + 0.16), 2) * 1.45)
        : 1
    const val = Math.max(
      0.06,
      Math.min(0.94, (rise * tail * 0.78 + secondWave + phaseRipple) * (0.88 + durationFactor * 0.12)),
    )
    ys.push(H - 14 - val * (H - 26))
  }
  return ys
}

interface CognitiveProtocolSimulatorProps {
  onGoalChange: (rowIdx: number) => void
  onInspectLobe: (lobeIdx: number) => void
  onOpenCoa: () => void
}

/**
 * Kendi kendini çizen ve ekrana girdiğinde canlı otomatik kalibrasyon yapan
 * Günlük Kullanım ve Dozaj Planlayıcısı — tek Tempus v1 döngüsü üzerinden
 * SVG eğrisini her hedef/süre değişiminde akıcı biçimde morph eder.
 */
export function CognitiveProtocolSimulator({
  onGoalChange,
  onInspectLobe,
  onOpenCoa,
}: CognitiveProtocolSimulatorProps) {
  const [goalId, setGoalId] = useState<ProtocolGoal['id']>('focus')
  const [sessionHours, setSessionHours] = useState(6)
  const [inView, setInView] = useState(false)
  const [autoMode, setAutoMode] = useState(true)

  const rootRef = useRef<HTMLDivElement>(null)
  const chartBoxRef = useRef<HTMLDivElement>(null)
  const linePathRef = useRef<SVGPathElement>(null)
  const areaPathRef = useRef<SVGPathElement>(null)
  const fillClipRectRef = useRef<SVGRectElement>(null)
  const fillSweepRef = useRef<SVGLineElement>(null)
  const scanDotRef = useRef<SVGCircleElement>(null)
  const scanHaloRef = useRef<SVGCircleElement>(null)
  const scanRuleRef = useRef<SVGLineElement>(null)
  const scanPhaseRef = useRef<HTMLSpanElement>(null)

  const goal = useMemo(
    () => PROTOCOL_GOALS.find((g) => g.id === goalId) ?? PROTOCOL_GOALS[0],
    [goalId],
  )

  const targetYsRef = useRef<number[]>(computeCurveYs(goal.rowIdx, sessionHours))
  const drawProgressRef = useRef(0)
  const beatTimerRef = useRef(0)
  const fillProgressRef = useRef(0)
  const scanTRef = useRef(0)
  const inViewRef = useRef(false)
  const hoursRef = useRef(sessionHours)

  // Her hedef veya çalışma süresi değişiminde eğriyi baştan hesapla (1. faz: çizim, 2. faz: alt alan boyama)
  useEffect(() => {
    targetYsRef.current = computeCurveYs(goal.rowIdx, sessionHours)
    hoursRef.current = sessionHours
    drawProgressRef.current = 0
    beatTimerRef.current = 0
    fillProgressRef.current = 0
    scanTRef.current = 0
    if (linePathRef.current) linePathRef.current.setAttribute('d', '')
    if (areaPathRef.current) {
      areaPathRef.current.setAttribute('d', '')
      areaPathRef.current.setAttribute('fill-opacity', '0')
    }
    if (fillClipRectRef.current) fillClipRectRef.current.setAttribute('width', '0')
    if (fillSweepRef.current) fillSweepRef.current.setAttribute('opacity', '0')
  }, [goal.rowIdx, sessionHours])

  // Grafik paneli gerçekten görünür alana ulaşınca sıfırdan hesaplamaya başla;
  // görünümden tamamen çıkınca başa sar ki her gelişte taze çizilsin
  useEffect(() => {
    const el = chartBoxRef.current ?? rootRef.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.45) {
            if (!inViewRef.current) {
              drawProgressRef.current = 0
              beatTimerRef.current = 0
              fillProgressRef.current = 0
              scanTRef.current = 0
              inViewRef.current = true
              setInView(true)
            }
          } else if (!entry.isIntersecting || entry.intersectionRatio <= 0.02) {
            if (inViewRef.current) {
              inViewRef.current = false
              setInView(false)
            }
            drawProgressRef.current = 0
            beatTimerRef.current = 0
            fillProgressRef.current = 0
            scanTRef.current = 0
            if (linePathRef.current) linePathRef.current.setAttribute('d', '')
            if (areaPathRef.current) areaPathRef.current.setAttribute('d', '')
            if (fillClipRectRef.current) fillClipRectRef.current.setAttribute('width', '0')
            if (fillSweepRef.current) fillSweepRef.current.setAttribute('opacity', '0')
            if (scanDotRef.current) scanDotRef.current.setAttribute('opacity', '0')
            if (scanHaloRef.current) scanHaloRef.current.setAttribute('opacity', '0')
            if (scanRuleRef.current) scanRuleRef.current.setAttribute('opacity', '0')
            if (scanPhaseRef.current) scanPhaseRef.current.textContent = 'Hesaplamaya hazır'
            if (chartBoxRef.current) chartBoxRef.current.dataset.stage = 'idle'
          }
        }
      },
      { threshold: [0, 0.02, 0.45, 0.7] },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // Kullanıcı dokunana kadar 2 aşamalı çizim + boyama tamamlandıktan sonra 5.6 saniyede bir sonraki protokolü canlı kalibre eder
  useEffect(() => {
    if (!inView || !autoMode) return
    let stepIdx = 0
    const timer = window.setInterval(() => {
      stepIdx = (stepIdx + 1) % AUTO_SEQUENCE.length
      const next = AUTO_SEQUENCE[stepIdx]
      const g = PROTOCOL_GOALS.find((item) => item.id === next.goalId) ?? PROTOCOL_GOALS[0]
      setGoalId(next.goalId)
      setSessionHours(next.hours)
      onGoalChange(g.rowIdx)
    }, 5600)
    return () => window.clearInterval(timer)
  }, [inView, autoMode, onGoalChange])

  // Tek Tempus v1 döngüsü:
  // Aşama 1: Eğri soldan sağa canlı hesaplanıp çizilir (alt alan henüz boyanmaz)
  // Aşama 2: Eğri bitince kısa bir nefesin ardından alt degrade alanı soldan sağa boyanır
  // Aşama 3: Sakin tarama imleci tamamlanan eğri boyunca akar
  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let lastPhaseText = ''
    let lastStage = ''

    const sampleY = (ys: number[], normU: number): number => {
      const clamped = Math.max(0, Math.min(1, normU))
      const fIdx = clamped * STEPS
      const i0 = Math.min(STEPS - 1, Math.floor(fIdx))
      const frac = fIdx - i0
      return ys[i0] + (ys[i0 + 1] - ys[i0]) * frac
    }

    const buildPartialLine = (ys: number[], normEnd: number): string => {
      if (normEnd <= 0.001) return ''
      const clamped = Math.min(1, normEnd)
      const fEnd = clamped * STEPS
      const lastFull = Math.floor(fEnd)
      const pts: string[] = []
      for (let i = 0; i <= lastFull; i++) {
        const x = (i / STEPS) * W
        pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${ys[i].toFixed(1)}`)
      }
      if (lastFull < STEPS && fEnd - lastFull > 0.002) {
        const tipX = clamped * W
        const tipY = sampleY(ys, clamped)
        pts.push(`L ${tipX.toFixed(1)} ${tipY.toFixed(1)}`)
      }
      return pts.join(' ')
    }

    const buildFullArea = (ys: number[]): string => {
      const pts: string[] = []
      for (let i = 0; i <= STEPS; i++) {
        const x = (i / STEPS) * W
        pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${ys[i].toFixed(1)}`)
      }
      return `${pts.join(' ')} L ${W} ${H - 10} L 0 ${H - 10} Z`
    }

    const off = onFrame(({ deltaTime }) => {
      if (!inViewRef.current) return
      const dt = Math.min(0.05, Math.max(0.001, deltaTime / 1000))
      const tgt = targetYsRef.current

      if (reducedMotion) {
        drawProgressRef.current = 1
        beatTimerRef.current = 0.14
        fillProgressRef.current = 1
      } else if (drawProgressRef.current < 1) {
        // Aşama 1: ~1.35 saniyede soldan sağa canlı çizim
        drawProgressRef.current = Math.min(1, drawProgressRef.current + dt / 1.35)
      } else if (beatTimerRef.current < 0.14) {
        // Eğri uca vardığında boyamadan önce 140 ms vurgu durağı
        beatTimerRef.current = Math.min(0.14, beatTimerRef.current + dt)
      } else if (fillProgressRef.current < 1) {
        // Aşama 2: ~0.95 saniyede alt alanı soldan sağa akışkan boyama
        fillProgressRef.current = Math.min(1, fillProgressRef.current + dt / 0.95)
      }

      const dp = drawProgressRef.current
      const drawEased = 0.42 * dp + 0.58 * (dp * dp * (3 - 2 * dp))
      const fp = fillProgressRef.current
      const fillEased = 1 - Math.pow(1 - fp, 2.35)

      const lineD = buildPartialLine(tgt, drawEased)
      if (linePathRef.current) linePathRef.current.setAttribute('d', lineD)

      // Alt alan yolu yalnızca Aşama 2 başladığında clip-path ile soldan sağa açılır
      if (areaPathRef.current) {
        areaPathRef.current.setAttribute('d', fp > 0.001 ? buildFullArea(tgt) : '')
        areaPathRef.current.setAttribute('fill-opacity', (0.15 + 0.85 * fillEased).toFixed(3))
      }
      if (fillClipRectRef.current) {
        fillClipRectRef.current.setAttribute('width', (fillEased * W).toFixed(1))
      }

      // Boyama dalgasının parlak ön kenar çizgisi (sadece Aşama 2 sırasında görünür)
      if (fillSweepRef.current) {
        if (fp > 0.005 && fp < 0.995) {
          const fx = fillEased * W
          const fy = sampleY(tgt, fillEased)
          const sweepOp = Math.sin(fp * Math.PI) * 0.85
          fillSweepRef.current.setAttribute('x1', fx.toFixed(1))
          fillSweepRef.current.setAttribute('x2', fx.toFixed(1))
          fillSweepRef.current.setAttribute('y1', fy.toFixed(1))
          fillSweepRef.current.setAttribute('y2', String(H - 10))
          fillSweepRef.current.setAttribute('opacity', sweepOp.toFixed(3))
        } else {
          fillSweepRef.current.setAttribute('opacity', '0')
        }
      }

      // İmleç ve canlı durum etiketi
      let stage: string
      let sx: number
      let sy: number
      let phaseText: string

      if (dp < 1) {
        stage = 'drawing'
        sx = drawEased * W
        sy = sampleY(tgt, drawEased)
        const hrs = (drawEased * hoursRef.current).toFixed(1)
        const bioPct = Math.round(((H - 14 - sy) / (H - 26)) * 100)
        phaseText = `Hesaplanıyor · ${hrs} sa · %${Math.max(0, Math.min(99, bioPct))}`
      } else if (fp < 1) {
        stage = 'filling'
        sx = fillEased * W
        sy = sampleY(tgt, fillEased)
        const fillPct = Math.round(fillEased * 100)
        phaseText = `Alan boyanıyor · %${fillPct}`
      } else {
        stage = 'ready'
        scanTRef.current = (scanTRef.current + dt * 0.18) % 1
        sx = scanTRef.current * W
        sy = sampleY(tgt, scanTRef.current)
        const hrs = (scanTRef.current * hoursRef.current).toFixed(1)
        const stageLabel =
          scanTRef.current < 0.24
            ? 'Faz I · Emilim'
            : scanTRef.current < 0.78
              ? 'Faz II · Dengeli plato'
              : 'Yumuşak düşüş'
        phaseText = `${hrs} sa · ${stageLabel}`
      }

      if (scanDotRef.current) {
        scanDotRef.current.setAttribute('cx', sx.toFixed(1))
        scanDotRef.current.setAttribute('cy', sy.toFixed(1))
        scanDotRef.current.setAttribute('opacity', '1')
      }
      if (scanHaloRef.current) {
        scanHaloRef.current.setAttribute('cx', sx.toFixed(1))
        scanHaloRef.current.setAttribute('cy', sy.toFixed(1))
        scanHaloRef.current.setAttribute('r', stage === 'drawing' ? '10.5' : '8')
        scanHaloRef.current.setAttribute('opacity', '1')
      }
      if (scanRuleRef.current) {
        scanRuleRef.current.setAttribute('x1', sx.toFixed(1))
        scanRuleRef.current.setAttribute('x2', sx.toFixed(1))
        scanRuleRef.current.setAttribute('y1', sy.toFixed(1))
        scanRuleRef.current.setAttribute('y2', String(H - 10))
        scanRuleRef.current.setAttribute('opacity', stage === 'filling' ? '0.18' : '0.45')
      }

      if (scanPhaseRef.current && phaseText !== lastPhaseText) {
        lastPhaseText = phaseText
        scanPhaseRef.current.textContent = phaseText
      }
      if (chartBoxRef.current && stage !== lastStage) {
        lastStage = stage
        chartBoxRef.current.dataset.stage = stage
      }
    }, ORDER.animation)

    return () => off()
  }, [])

  const isSplit = sessionHours >= 7
  const regimen = isSplit ? '1 + 1 bölünmüş doz' : '2 kapsül tek alım'
  const timing = isSplit ? goal.timingSplit : goal.timingStandard

  const handleSelectGoal = (g: ProtocolGoal) => {
    setAutoMode(false)
    setGoalId(g.id)
    onGoalChange(g.rowIdx)
  }

  const handleSliderChange = (hrs: number) => {
    setAutoMode(false)
    setSessionHours(hrs)
  }

  return (
    <div
      id="protocol-simulator"
      ref={rootRef}
      className="mt-20 scroll-mt-24 border-t b-line pt-14 md:mt-24 md:pt-16"
    >
      <div className="grid items-start gap-10 lg:grid-cols-12">
        {/* Sol Sütun: Kullanım Amacı ve Günlük Çalışma Süresi */}
        <div className="lg:col-span-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[12px] font-medium text-[#24553F]">
              Günlük kullanım planlayıcısı
            </p>
            <button
              type="button"
              onClick={() => setAutoMode((v) => !v)}
              className="font-mono-code cursor-pointer rounded-full border b-line px-2.5 py-0.5 text-[10px] transition-colors hover:border-[#24553F]"
            >
              {autoMode ? 'Otomatik önizleme' : 'Otomatiği aç'}
            </button>
          </div>
          <h3 className="font-display mt-3 text-[clamp(1.8rem,3.2vw,2.6rem)] leading-[1.06] font-normal">
            Çalışma düzeninize uygun alım protokolü.
          </h3>
          <p className="c-soft mt-3 text-[15px] leading-relaxed">
            Çalışma sürenize ve günlük bilişsel yükünüze göre çift fazlı salınım profilini ve
            önerilen alım zamanlamasını planlayın.
          </p>

          <div
            role="radiogroup"
            aria-label="Kullanım amacı seçimi"
            className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2"
          >
            {PROTOCOL_GOALS.map((g) => {
              const active = g.id === goal.id
              return (
                <button
                  key={g.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => handleSelectGoal(g)}
                  className={`flex cursor-pointer flex-col items-start rounded-xl border px-4 py-3.5 text-left transition-all duration-300 focus-visible:ring-2 focus-visible:ring-[#24553F] focus-visible:outline-none ${
                    active
                      ? 'border-[#14171A] bg-[#14171A] text-[#F4F2EC] shadow-md'
                      : 'b-line bg-current/[0.025] backdrop-blur-sm hover:bg-current/[0.06]'
                  }`}
                >
                  <span
                    className="text-[11px] font-medium transition-colors"
                    style={{ color: active ? g.accentDark : g.accentPaper }}
                  >
                    {g.subtitle}
                  </span>
                  <span className="mt-1 text-[14px] font-medium leading-snug">
                    {g.label}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="mt-5 rounded-xl border b-line bg-current/[0.025] p-4 backdrop-blur-sm">
            <div className="flex items-center justify-between">
              <label htmlFor="session-hours-range" className="c-soft text-[13px] font-medium">
                Günlük yoğun çalışma süresi
              </label>
              <span
                className="font-mono-code text-base font-medium transition-colors"
                style={{ color: goal.accentPaper }}
              >
                {sessionHours} saat
              </span>
            </div>
            <input
              id="session-hours-range"
              type="range"
              min={2}
              max={10}
              step={1}
              value={sessionHours}
              onChange={(e) => handleSliderChange(Number(e.target.value))}
              className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-current/15 accent-[#24553F]"
            />
            <div className="font-mono-code c-muted mt-2 flex justify-between text-[11px]">
              <span>2 saat</span>
              <span>6 saat</span>
              <span>10 saat</span>
            </div>
          </div>
        </div>

        {/* Sağ Sütun: Canlı Kendi Kendini Ayarlayan Klinik Plazma Grafiği */}
        <div className="rounded-2xl border border-[#14171A]/15 bg-[#0F1214] p-6 text-[#F2F1ED] shadow-[0_24px_64px_-32px_rgba(11,13,14,0.45)] sm:p-8 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F2F1ED]/10 pb-4">
            <div key={goal.id} className="optic-swap">
              <span className="text-[11px] text-[#F2F1ED]/52">Hedeflenen bölge</span>
              <div className="font-display mt-0.5 text-xl font-normal text-[#F2F1ED]">
                {goal.lobeName}
              </div>
            </div>
            <span
              className="font-mono-code rounded-full border border-[#F2F1ED]/12 bg-[#F2F1ED]/[0.04] px-3 py-1 text-[11px] transition-colors"
              style={{ color: goal.accentDark }}
            >
              850 mg · 0 mg kafein
            </span>
          </div>

          <div key={`${goal.id}-${sessionHours}`} className="optic-swap mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[#F2F1ED]/10 bg-[#F2F1ED]/[0.025] p-3.5">
              <div className="text-[11px] text-[#F2F1ED]/50">Önerilen düzen</div>
              <div className="mt-1.5 text-[15px] font-medium" style={{ color: goal.accentDark }}>
                {regimen}
              </div>
            </div>
            <div className="rounded-xl border border-[#F2F1ED]/10 bg-[#F2F1ED]/[0.025] p-3.5">
              <div className="text-[11px] text-[#F2F1ED]/50">Etki penceresi</div>
              <div className="font-mono-code mt-1.5 text-[15px] font-medium text-[#F2F1ED]">
                {goal.peakWindow}
              </div>
            </div>
            <div className="rounded-xl border border-[#F2F1ED]/10 bg-[#F2F1ED]/[0.025] p-3.5">
              <div className="text-[11px] text-[#F2F1ED]/50">Öncelikli bileşen</div>
              <div className="mt-1.5 text-[13.5px] font-medium text-[#F2F1ED]">
                {goal.primaryCompound}
              </div>
            </div>
          </div>

          {/* 2 Aşamalı Canlı Plazma Eğrisi: önce çizim, ardından alt alan boyama */}
          <div
            ref={chartBoxRef}
            data-stage="idle"
            className="mt-5 rounded-xl border border-[#F2F1ED]/10 bg-[#0A0C0D] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12px] text-[#F2F1ED]/58">
              <span>Tahmini plazma biyoyararlanım eğrisi</span>
              <span
                ref={scanPhaseRef}
                className="font-mono-code text-[11px]"
                style={{ color: goal.accentDark }}
              >
                Hesaplamaya hazır
              </span>
            </div>
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="mt-3 h-26 w-full overflow-visible"
              role="img"
              aria-label={`${goal.label} için ${sessionHours} saatlik plazma biyoyararlanım eğrisi`}
            >
              <defs>
                <linearGradient id="axon-protocol-area-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={goal.accentDark} stopOpacity="0.42" />
                  <stop offset="60%" stopColor={goal.accentDark} stopOpacity="0.18" />
                  <stop offset="100%" stopColor={goal.accentDark} stopOpacity="0.02" />
                </linearGradient>
                <clipPath id="axon-protocol-fill-clip">
                  <rect ref={fillClipRectRef} x="0" y="0" width="0" height={H} />
                </clipPath>
              </defs>
              <line x1="0" y1="30" x2={W} y2="30" stroke="rgba(242,241,237,0.06)" strokeDasharray="3 5" strokeWidth="1" />
              <line x1="0" y1="62" x2={W} y2="62" stroke="rgba(242,241,237,0.06)" strokeDasharray="3 5" strokeWidth="1" />
              <line x1="0" y1="98" x2={W} y2="98" stroke="rgba(242,241,237,0.14)" strokeWidth="1" />
              <path
                ref={areaPathRef}
                d=""
                fill="url(#axon-protocol-area-grad)"
                fillOpacity="0"
                clipPath="url(#axon-protocol-fill-clip)"
              />
              <line
                ref={fillSweepRef}
                x1="0"
                x2="0"
                y1={H - 14}
                y2={H - 10}
                stroke={goal.accentDark}
                strokeWidth="1.8"
                opacity="0"
              />
              <path
                ref={linePathRef}
                d=""
                fill="none"
                stroke={goal.accentDark}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <line
                ref={scanRuleRef}
                x1="0"
                x2="0"
                y1={H - 14}
                y2={H - 10}
                stroke={goal.accentDark}
                strokeOpacity="0.45"
                strokeDasharray="2 3"
                strokeWidth="1"
                opacity="0"
              />
              <circle
                ref={scanHaloRef}
                cx="0"
                cy={H - 14}
                r="8"
                fill={goal.accentDark}
                fillOpacity="0.24"
                opacity="0"
              />
              <circle
                ref={scanDotRef}
                cx="0"
                cy={H - 14}
                r="3.8"
                fill={goal.accentDark}
                stroke="#0A0C0D"
                strokeWidth="1.5"
                opacity="0"
              />
            </svg>
            <div className="font-mono-code mt-2 flex justify-between gap-2 text-[10px] whitespace-nowrap text-[#F2F1ED]/42">
              <span>0 sa</span>
              <span>{Math.round(sessionHours * 0.35)} sa</span>
              <span>{Math.round(sessionHours * 0.75)} sa</span>
              <span>{sessionHours} sa</span>
            </div>
          </div>

          <div className="mt-5 space-y-2 text-[13.5px] leading-relaxed text-[#F2F1ED]/74">
            <p>
              <span className="mr-2 text-[12px] text-[#F2F1ED]/45">Zamanlama:</span>
              <span className="text-[#F2F1ED]">{timing}</span>
            </p>
            <p>{goal.mechanism}</p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-[#F2F1ED]/10 pt-5">
            <button
              type="button"
              onClick={() => onInspectLobe(goal.lobeIdx)}
              className="btn-clinical cursor-pointer px-5 py-2.5"
            >
              <span className="roll-label">
                <span>Bölgeyi 3D atlasta incele</span>
                <span aria-hidden="true">Bölgeyi 3D atlasta incele</span>
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenCoa}
              className="cursor-pointer rounded-full border border-[#F2F1ED]/18 px-5 py-2.5 text-[13.5px] text-[#F2F1ED]/80 transition-colors hover:border-[#F2F1ED]/45 hover:text-[#F2F1ED]"
            >
              Analiz sertifikası
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
