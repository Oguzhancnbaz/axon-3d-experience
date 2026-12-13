import { useEffect, useRef } from 'react'
import { ORDER, onFrame } from '../engine/ticker'

interface NeuralOscilloscopeProps {
  frequencyHz: number
  stimulusRate: number
  accentHex: string
  motionEnabled: boolean
}

/**
 * Tek Tempus v1 döngüsüyle çalışan sessiz, yüksek hassasiyetli EEG osiloskop:
 * Seçili beyin bölgesinin frekans bandını ve uyarım çarpanını o lobun vurgu renginde çizer.
 */
export function NeuralOscilloscope({
  frequencyHz,
  stimulusRate,
  accentHex,
  motionEnabled,
}: NeuralOscilloscopeProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const pathRef = useRef<SVGPathElement>(null)
  const glowPathRef = useRef<SVGPathElement>(null)
  const paramsRef = useRef({ frequencyHz, stimulusRate, motionEnabled })
  const inViewRef = useRef(true)

  useEffect(() => {
    paramsRef.current = { frequencyHz, stimulusRate, motionEnabled }
  }, [frequencyHz, stimulusRate, motionEnabled])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries.some((entry) => entry.isIntersecting)
      },
      { threshold: 0.01 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    const W = 280
    const H = 48
    const MID = H * 0.5
    const SAMPLES = 44

    let phase = 0
    let paintedStatic = false
    const off = onFrame(({ deltaTime }) => {
      if (!inViewRef.current) return
      const p = paramsRef.current
      if (!p.motionEnabled && paintedStatic) return
      const dt = Math.min(0.05, Math.max(0.001, deltaTime / 1000))
      const cycles = 1.6 + Math.log2(Math.max(2, p.frequencyHz)) * 0.95
      const speed = (1.5 + (p.frequencyHz / 40) * 3.1) * p.stimulusRate
      // Monoton faz entegrasyonu: uyarım hızı (+/-) veya lob değişiminde faz asla sıçramaz!
      if (p.motionEnabled) {
        phase += dt * speed
        paintedStatic = false
      } else {
        paintedStatic = true
      }
      const amp = Math.min(17, 8 + p.stimulusRate * 4.2)

      let d = ''
      for (let i = 0; i <= SAMPLES; i++) {
        const u = i / SAMPLES
        const x = (u * W).toFixed(1)
        const env = Math.sin(u * Math.PI)
        const y1 = Math.sin(u * Math.PI * 2 * cycles - phase)
        const y2 = Math.sin(u * Math.PI * 2 * (cycles * 2.1) - phase * 1.4) * 0.32
        const y3 = Math.cos(u * Math.PI * 2 * (cycles * 0.55) + phase * 0.45) * 0.22
        const y = (MID + (y1 + y2 + y3) * amp * env).toFixed(1)
        d += i === 0 ? `M ${x} ${y}` : ` L ${x} ${y}`
      }

      if (pathRef.current) pathRef.current.setAttribute('d', d)
      if (glowPathRef.current) glowPathRef.current.setAttribute('d', d)
    }, ORDER.animation)

    return () => off()
  }, [])

  return (
    <div
      ref={containerRef}
      className="relative h-12 w-full overflow-hidden rounded-lg border border-white/10 bg-[#0A0C0E]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/8"
      />
      <svg
        viewBox="0 0 280 48"
        preserveAspectRatio="none"
        className="h-full w-full"
        aria-hidden="true"
      >
        <path
          ref={glowPathRef}
          fill="none"
          stroke={accentHex}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeOpacity="0.2"
        />
        <path
          ref={pathRef}
          fill="none"
          stroke={accentHex}
          strokeWidth="1.35"
          strokeLinecap="round"
        />
      </svg>
    </div>
  )
}
