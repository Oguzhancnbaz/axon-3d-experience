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
 * 3D anatomik beyin loblarına matematiksel olarak kilitli canlı ekran pinleri:
 * - Beyni 360° çevirirken her pin gerçek 3D derinlik ve paralaksla birlikte döner.
 * - Her kare doğrudan GPU translate3d ile güncellenir (0 React re-render!).
 * - Aktif veya hover pin genişleyerek bölge adını gösterir; pasif pinler ince lazer retikül kalır.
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
          const scale = 0.84 + p.frontness * 0.22
          el.style.opacity = p.opacity.toFixed(2)
          el.style.pointerEvents = p.opacity > 0.22 ? 'auto' : 'none'
          el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`
        }
      },
    }))

    return (
      <div
        aria-label="3D beyin etkileşim noktaları"
        className="pointer-events-none fixed inset-0 z-30 hidden overflow-hidden md:block"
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
              className="group fixed top-0 left-0 flex cursor-pointer items-center gap-2 will-change-transform focus-visible:outline-none"
            >
              {/* Lazer optik nokta retikülü */}
              <span
                className={`relative flex h-5 w-5 items-center justify-center rounded-full border transition-transform duration-300 group-hover:scale-125 ${
                  isActive ? 'scale-110 border-white/80' : 'border-white/35'
                }`}
                style={{
                  boxShadow: isActive ? `0 0 18px ${r.accentHex}` : 'none',
                  backgroundColor: isActive ? `${r.accentHex}28` : 'rgba(5, 6, 10, 0.55)',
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

              {/* Monospace 3D bölge etiketi */}
              <span
                className={`font-mono-code rounded-full border px-2 py-0.5 text-[10px] tracking-[0.14em] uppercase backdrop-blur-md transition-all duration-300 ${
                  isActive
                    ? 'border-white/30 bg-[#05060A]/85 text-white opacity-100'
                    : 'border-white/15 bg-[#05060A]/65 text-white/75 opacity-80 group-hover:border-white/40 group-hover:text-white group-hover:opacity-100'
                }`}
              >
                <span style={{ color: r.accentHex }}>{r.code}</span>
                <span className="ml-1.5">{r.shortLabel}</span>
              </span>
            </button>
          )
        })}
      </div>
    )
  },
)
