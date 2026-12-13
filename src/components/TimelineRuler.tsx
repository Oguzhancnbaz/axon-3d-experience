import { useEffect, useRef } from 'react'
import { ORDER, onFrame } from '../engine/ticker'

interface TimelineRulerProps {
  /** 0..1 toplam sayfa kaydırma ilerleyişi (ref üzerinden — sıfır React re-render) */
  progressRef: React.RefObject<number>
  /** Koyu perde aktifken açık mürekkebe döner */
  darkSurface: boolean
}

const TICK_COUNT = 44

/**
 * Premotio imzası: ekranın sağ kenarında hassas 1px zaman çizelgesi cetveli.
 * Kaydırma konumunun etrafındaki çizgiler canlı bir Gauss dalgası gibi zarifçe uzar.
 */
export function TimelineRuler({ progressRef, darkSurface }: TimelineRulerProps) {
  const tickRefs = useRef<Array<HTMLSpanElement | null>>([])

  useEffect(() => {
    let smoothP = 0
    const off = onFrame(({ deltaTime }) => {
      const dt = Math.min(0.05, Math.max(0.001, deltaTime / 1000))
      const target = progressRef.current ?? 0
      smoothP += (target - smoothP) * (1 - Math.exp(-10 * dt))

      for (let i = 0; i < TICK_COUNT; i++) {
        const el = tickRefs.current[i]
        if (!el) continue
        const pos = i / (TICK_COUNT - 1)
        const dist = Math.abs(pos - smoothP)
        const wave = Math.exp(-(dist * dist) / 0.0055)
        const isMajor = i % 11 === 0
        const widthPx = (isMajor ? 11 : 6) + wave * 15
        const opacity = (isMajor ? 0.42 : 0.2) + wave * 0.58
        el.style.width = `${widthPx.toFixed(1)}px`
        el.style.opacity = opacity.toFixed(2)
      }
    }, ORDER.animation)

    return () => off()
  }, [progressRef])

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed top-1/2 right-4 z-30 hidden -translate-y-1/2 flex-col items-end gap-[7px] md:flex"
    >
      {Array.from({ length: TICK_COUNT }, (_, i) => (
        <span
          key={i}
          ref={(el) => {
            tickRefs.current[i] = el
          }}
          className={`block h-px transition-colors duration-500 ${
            darkSurface ? 'bg-[#F5F5F7]' : 'bg-[#1D1D1F]'
          }`}
          style={{ width: i % 11 === 0 ? '11px' : '6px', opacity: 0.22 }}
        />
      ))}
    </div>
  )
}
