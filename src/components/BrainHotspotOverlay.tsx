import { forwardRef, useImperativeHandle, useRef } from 'react'
import { SITE_CONFIG } from '../content/projectConfig'
import type { ProjectedHotspot } from '../scene/OpticalGlassStage'

export interface BrainHotspotOverlayHandle {
  sync: (pins: ReadonlyArray<ProjectedHotspot>) => void
}

interface BrainHotspotOverlayProps {
  activeRegion: number
  onSelectRegion: (idx: number) => void
}

/**
 * 3D anatomik beyin loblarına kilitli minimalist optik pin katmanı:
 * - Pasif loblar yalnızca ince parlak nokta + 2 haneli kod ('02') gösterir (beyni asla kapatmaz).
 * - Aktif veya hover lob ince bir optik çizgiyle yana uzanarak tam adını gösterir.
 * - Her kare doğrudan GPU translate3d ile güncellenir (0 React re-render).
 */
export const BrainHotspotOverlay = forwardRef<BrainHotspotOverlayHandle, BrainHotspotOverlayProps>(
  function BrainHotspotOverlay({ activeRegion, onSelectRegion }, ref) {
    const itemRefs = useRef<Array<HTMLButtonElement | null>>([])

    useImperativeHandle(ref, () => ({
      sync(pins) {
        for (let i = 0; i < pins.length; i++) {
          const el = itemRefs.current[i]
          if (!el) continue
          const p = pins[i]
          if (p.opacity < 0.04) {
            el.style.opacity = '0'
            el.style.pointerEvents = 'none'
            continue
          }
          const scale = 0.86 + p.frontness * 0.18
          el.style.opacity = p.opacity.toFixed(2)
          el.style.pointerEvents = p.opacity > 0.24 ? 'auto' : 'none'
          el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-10px, -50%) scale(${scale.toFixed(3)})`
        }
      },
    }))

    return (
      <div
        aria-label="3D beyin etkileşim noktaları"
        className="pointer-events-none fixed inset-0 z-30 hidden overflow-hidden lg:block"
      >
        {SITE_CONFIG.atlas.regions.map((r, idx) => {
          const isActive = idx === activeRegion
          return (
            <button
              key={r.code}
              ref={(node) => {
                itemRefs.current[idx] = node
              }}
              type="button"
              aria-label={`${r.name} bölgesine odaklan`}
              onClick={(e) => {
                e.stopPropagation()
                onSelectRegion(idx)
              }}
              style={{ opacity: 0, pointerEvents: 'none' }}
              className="group fixed top-0 left-0 flex cursor-pointer items-center will-change-transform focus-visible:outline-none"
            >
              {/* İnce optik retikül çekirdeği */}
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-transform duration-300 group-hover:scale-125 ${
                  isActive ? 'scale-110 border-white/75' : 'border-white/30'
                }`}
                style={{
                  boxShadow: isActive ? `0 0 16px ${r.accentHex}` : 'none',
                  backgroundColor: isActive ? `${r.accentHex}24` : 'rgba(4, 6, 11, 0.55)',
                }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: r.accentHex,
                    boxShadow: `0 0 8px ${r.accentHex}`,
                  }}
                />
              </span>

              {/* Aktif / hover durumunda ince optik bağlantı çizgisi */}
              <span
                aria-hidden="true"
                className={`h-px transition-all duration-300 ${
                  isActive ? 'w-4 bg-white/45' : 'w-1.5 bg-white/20 group-hover:w-4 group-hover:bg-white/45'
                }`}
              />

              {/* Temiz monospace etiket: pasifte sadece '02', aktif/hoverda tam lob adı */}
              <span
                className={`font-mono-code inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] tracking-[0.14em] whitespace-nowrap uppercase backdrop-blur-md transition-all duration-300 ${
                  isActive
                    ? 'border-white/28 bg-[#04060B]/88 text-white'
                    : 'border-white/14 bg-[#04060B]/65 text-white/70 group-hover:border-white/35 group-hover:bg-[#04060B]/88 group-hover:text-white'
                }`}
              >
                <span style={{ color: r.accentHex }}>{r.code}</span>
                <span
                  className={`overflow-hidden transition-all duration-300 ${
                    isActive
                      ? 'ml-1.5 max-w-[110px] opacity-100'
                      : 'ml-0 max-w-0 opacity-0 group-hover:ml-1.5 group-hover:max-w-[110px] group-hover:opacity-100'
                  }`}
                >
                  {r.shortLabel}
                </span>
              </span>
            </button>
          )
        })}
      </div>
    )
  },
)
