import { useEffect, useRef } from 'react'
import { soundEngine } from '../engine/sound'
import { ORDER, onFrame } from '../engine/ticker'

interface NeuralOscilloscopeProps {
  frequencyHz: number
  stimulusRate: number
  accentHex: string
  motionEnabled: boolean
}

/**
 * Tek Tempus v1 döngüsüyle çalışan gerçek zamanlı EEG sinaptik osiloskop:
 * Seçili beyin bölgesinin frekans bandını (Gamma/Theta/Beta/Alpha/SMR),
 * canlı uyarım çarpanını ve FFT ses enerjisini keskin vektör çizgisiyle gösterir.
 */
export function NeuralOscilloscope({
  frequencyHz,
  stimulusRate,
  accentHex,
  motionEnabled,
}: NeuralOscilloscopeProps) {
  const pathRef = useRef<SVGPathElement>(null)
  const glowPathRef = useRef<SVGPathElement>(null)
  const paramsRef = useRef({ frequencyHz, stimulusRate, motionEnabled })

  useEffect(() => {
    paramsRef.current = { frequencyHz, stimulusRate, motionEnabled }
  }, [frequencyHz, stimulusRate, motionEnabled])

  useEffect(() => {
    const W = 280
    const H = 48
    const MID = H * 0.5
    const SAMPLES = 44

    const off = onFrame(({ time }) => {
      const p = paramsRef.current
      const t = p.motionEnabled ? time / 1000 : 0
      const audio = soundEngine.getEnergy()
      // Frekansı görsel olarak okunabilir dalga sayısına dönüştür
      const cycles = 1.6 + Math.log2(Math.max(2, p.frequencyHz)) * 0.95
      const speed = (1.6 + (p.frequencyHz / 40) * 3.4) * p.stimulusRate
      const amp = Math.min(18, (8.5 + p.stimulusRate * 4.5 + audio * 7.5))

      let d = ''
      for (let i = 0; i <= SAMPLES; i++) {
        const u = i / SAMPLES
        const x = (u * W).toFixed(1)
        const env = Math.sin(u * Math.PI)
        const y1 = Math.sin(u * Math.PI * 2 * cycles - t * speed)
        const y2 = Math.sin(u * Math.PI * 2 * (cycles * 2.15) - t * speed * 1.45) * 0.35
        const y3 = Math.cos(u * Math.PI * 2 * (cycles * 0.55) + t * 1.2) * 0.25
        const y = (MID + (y1 + y2 + y3) * amp * env).toFixed(1)
        d += i === 0 ? `M ${x} ${y}` : ` L ${x} ${y}`
      }

      if (pathRef.current) pathRef.current.setAttribute('d', d)
      if (glowPathRef.current) glowPathRef.current.setAttribute('d', d)
    }, ORDER.animation)

    return () => off()
  }, [])

  return (
    <div className="relative h-12 w-full overflow-hidden rounded-lg border border-white/10 bg-black/35">
      {/* İnce osiloskop referans çizgisi */}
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
          strokeWidth="4"
          strokeLinecap="round"
          strokeOpacity="0.22"
        />
        <path
          ref={pathRef}
          fill="none"
          stroke={accentHex}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    </div>
  )
}
