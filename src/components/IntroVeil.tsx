import { useEffect, useRef, useState } from 'react'
import { ORDER, onFrame } from '../engine/ticker'

interface IntroVeilProps {
  ready: boolean
}

/**
 * Sessiz lüks mat karbon (#0E1012) açılış perdesi + #D2FF00 ince kalibrasyon çizgisi.
 */
export function IntroVeil({ ready }: IntroVeilProps) {
  const [pct, setPct] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const [gone, setGone] = useState(false)
  const readyRef = useRef(ready)

  useEffect(() => {
    readyRef.current = ready
  }, [ready])

  useEffect(() => {
    let val = 0
    let done = false
    let t1 = 0
    let t2 = 0

    const off = onFrame(({ deltaTime }) => {
      if (done) return
      const dt = Math.min(0.05, Math.max(0.001, deltaTime / 1000))
      const isReady = readyRef.current
      const ceiling = isReady ? 100 : 88
      const speed = isReady ? 235 : 140
      val = Math.min(ceiling, val + dt * speed)
      const rounded = Math.round(val)
      setPct((prev) => (prev === rounded ? prev : rounded))

      if (isReady && val >= 99.5) {
        done = true
        setPct(100)
        t1 = window.setTimeout(() => setLeaving(true), 60)
        t2 = window.setTimeout(() => setGone(true), 640)
      }
    }, ORDER.animation)

    return () => {
      off()
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [])

  if (gone) return null

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0E1012] text-[#F4F5F2] transition-all duration-600 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        leaving ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center gap-5">
        <div className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-[#D2FF00]" />
          <span className="font-mono-code text-xs tracking-[0.26em] uppercase text-[#F4F5F2]">
            AXON-01
          </span>
        </div>

        <div className="h-[1px] w-48 overflow-hidden bg-white/14">
          <div
            className="h-full origin-left bg-[#D2FF00] transition-transform duration-150"
            style={{ transform: `scaleX(${(pct / 100).toFixed(3)})` }}
          />
        </div>

        <span className="font-mono-code text-[11px] tracking-[0.2em] text-white/50 tabular-nums">
          {String(pct).padStart(3, '0')}%
        </span>
      </div>
    </div>
  )
}
