import { useEffect, useRef, useState } from 'react'
import { ORDER, onFrame } from '../engine/ticker'

interface IntroVeilProps {
  ready: boolean
}

/**
 * Active Theory tarzı derin obsidyen açılış kalibrasyon perdesi:
 * - WebGL2 18.000 nöronlu shader derlenirken 000% -> 100% tek kesintisiz akış.
 * - Hazır olunca yumuşak bir perde açılımıyla kalkar ve DOM'dan temizlenir.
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
      const speed = isReady ? 220 : 135
      val = Math.min(ceiling, val + dt * speed)
      const rounded = Math.round(val)
      setPct((prev) => (prev === rounded ? prev : rounded))

      if (isReady && val >= 99.5) {
        done = true
        setPct(100)
        t1 = window.setTimeout(() => setLeaving(true), 80)
        t2 = window.setTimeout(() => setGone(true), 700)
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
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#05060A] text-[#F5F7FA] transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        leaving ? 'pointer-events-none scale-[1.03] opacity-0' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center gap-5">
        <div className="flex items-center gap-3">
          <span className="h-2 w-2 rounded-full bg-[#00E5FF] shadow-[0_0_14px_#00E5FF]" />
          <span className="font-mono-code text-xs tracking-[0.28em] uppercase text-[#F5F7FA]">
            AXON-01 // CORTEX
          </span>
        </div>

        <div className="h-[1px] w-52 overflow-hidden bg-white/12">
          <div
            className="h-full origin-left bg-[#00E5FF] transition-transform duration-150"
            style={{ transform: `scaleX(${(pct / 100).toFixed(3)})` }}
          />
        </div>

        <span className="font-mono-code text-[11px] tracking-[0.22em] text-white/55 tabular-nums">
          KALİBRASYON {String(pct).padStart(3, '0')}%
        </span>
      </div>
    </div>
  )
}
