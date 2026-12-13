import { useEffect, useRef } from 'react'
import { ORDER, onFrame } from '../engine/ticker'

interface TimelineRulerProps {
  /** 0..1 toplam sayfa kaydırma ilerleyişi (ref üzerinden — sıfır React re-render) */
  progressRef: React.RefObject<number>
  /** Koyu perde aktifken açık mürekkebe döner */
  darkSurface: boolean
  /** Sinematik prolog sırasında gizlenir */
  visible: boolean
  /** Ana bölüm işaretlerine tıklayınca doğrudan ilgili bölüme gider */
  onJumpSection?: (href: string) => void
}

const TICK_COUNT = 45
const CHAPTER_TICKS: Record<number, { href: string; label: string }> = {
  0: { href: '#hero', label: 'Genel Bakış' },
  11: { href: '#atlas', label: 'Etki Alanları' },
  22: { href: '#capsule', label: 'Formülasyon' },
  33: { href: '#manifesto', label: 'Klinik Veriler' },
  44: { href: '#finale', label: 'Doğrulama' },
}

/**
 * Sağ kenar etkileşimli 1px zaman çizelgesi cetveli:
 * - Kaydırma konumunun etrafındaki çizgiler canlı bir Gauss dalgası gibi uzar ve aktif tepe noktasında Volt vurgu alır.
 * - 5 ana bölüm durağına doğrudan tıklanarak geçiş yapılabilir.
 */
export function TimelineRuler({
  progressRef,
  darkSurface,
  visible,
  onJumpSection,
}: TimelineRulerProps) {
  const tickRefs = useRef<Array<HTMLSpanElement | null>>([])

  useEffect(() => {
    if (!visible) return
    let smoothP = progressRef.current ?? 0
    let lastPaintedP = -1
    const off = onFrame(({ deltaTime }) => {
      const target = progressRef.current ?? 0
      if (lastPaintedP >= 0 && Math.abs(target - smoothP) < 0.00025 && Math.abs(smoothP - lastPaintedP) < 0.00025) {
        return
      }
      const dt = Math.min(0.05, Math.max(0.001, deltaTime / 1000))
      smoothP += (target - smoothP) * (1 - Math.exp(-10 * dt))
      if (Math.abs(target - smoothP) < 0.0002) smoothP = target
      lastPaintedP = smoothP

      for (let i = 0; i < TICK_COUNT; i++) {
        const el = tickRefs.current[i]
        if (!el) continue
        const pos = i / (TICK_COUNT - 1)
        const dist = Math.abs(pos - smoothP)
        const wave = Math.exp(-(dist * dist) / 0.005)
        const isMajor = i in CHAPTER_TICKS
        const widthPx = (isMajor ? 12 : 6) + wave * 16
        const opacity = (isMajor ? 0.45 : 0.2) + wave * 0.55
        el.style.width = `${widthPx.toFixed(1)}px`
        el.style.opacity = opacity.toFixed(2)
        if (wave > 0.72) {
          el.style.backgroundColor = darkSurface ? '#89B8A0' : '#24553F'
        } else {
          el.style.backgroundColor = ''
        }
      }
    }, ORDER.animation)

    return () => off()
  }, [progressRef, darkSurface, visible])

  return (
    <nav
      aria-label="Sayfa zaman çizelgesi"
      className={`fixed top-1/2 right-4 z-30 hidden -translate-y-1/2 flex-col items-end gap-[6px] transition-opacity duration-500 md:flex ${
        visible ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
    >
      {Array.from({ length: TICK_COUNT }, (_, i) => {
        const chapter = CHAPTER_TICKS[i]
        if (chapter && onJumpSection) {
          return (
            <button
              key={i}
              type="button"
              aria-label={`${chapter.label} bölümüne git`}
              onClick={() => onJumpSection(chapter.href)}
              className="group relative flex cursor-pointer items-center py-[2px] focus-visible:outline-none"
            >
              <span
                className={`pointer-events-none absolute right-7 rounded-full px-2.5 py-0.5 text-[11px] whitespace-nowrap opacity-0 transition-all duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 ${
                  darkSurface
                    ? 'bg-[#121517]/92 text-[#F2F1ED]'
                    : 'bg-[#14171A] text-[#F4F2EC]'
                }`}
              >
                {chapter.label}
              </span>
              <span
                ref={(el) => {
                  tickRefs.current[i] = el
                }}
                className={`block h-[1.5px] transition-colors duration-300 ${
                  darkSurface ? 'bg-[#F5F5F7]' : 'bg-[#1D1D1F]'
                }`}
                style={{ width: '12px', opacity: 0.42 }}
              />
            </button>
          )
        }

        return (
          <span
            key={i}
            aria-hidden="true"
            ref={(el) => {
              tickRefs.current[i] = el
            }}
            className={`pointer-events-none block h-px transition-colors duration-300 ${
              darkSurface ? 'bg-[#F5F5F7]' : 'bg-[#1D1D1F]'
            }`}
            style={{ width: '6px', opacity: 0.22 }}
          />
        )
      })}
    </nav>
  )
}
