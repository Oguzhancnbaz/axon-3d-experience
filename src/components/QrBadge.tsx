import { useMemo } from 'react'
import { buildQrMatrix } from '../utils/qrSvg'

interface QrBadgeProps {
  value: string
  displayText?: string
  caption: string
  compact?: boolean
}

/** Gerçek telefon kamerasıyla taranabilir minimalist vektör SVG QR bileşeni */
export function QrBadge({ value, displayText, caption, compact = false }: QrBadgeProps) {
  const matrix = useMemo(() => buildQrMatrix(value), [value])
  const size = matrix.length
  const quiet = 3
  const viewSize = size + quiet * 2

  return (
    <div
      className={
        compact
          ? 'inline-flex items-center gap-3.5 rounded-2xl border border-white/12 bg-white/[0.04] p-2.5 pr-4 backdrop-blur-md'
          : 'inline-flex flex-col items-start gap-3.5 rounded-3xl border border-white/12 bg-white/[0.04] p-4 backdrop-blur-md'
      }
    >
      <div
        className={
          compact
            ? 'shrink-0 overflow-hidden rounded-xl bg-[#F5F5F7] p-1.5'
            : 'overflow-hidden rounded-2xl bg-[#F5F5F7] p-3'
        }
      >
        <svg
          role="img"
          aria-label={`QR kod: ${value}`}
          viewBox={`0 0 ${viewSize} ${viewSize}`}
          width={compact ? '76' : '144'}
          height={compact ? '76' : '144'}
          shapeRendering="crispEdges"
          className={compact ? 'block h-[76px] w-[76px]' : 'block h-36 w-36'}
        >
          <rect width={viewSize} height={viewSize} fill="#F5F5F7" />
          {matrix.map((row, r) =>
            row.map((dark, c) =>
              dark ? (
                <rect
                  key={`${r}-${c}`}
                  x={c + quiet}
                  y={r + quiet}
                  width="1"
                  height="1"
                  fill="#05070B"
                />
              ) : null,
            ),
          )}
        </svg>
      </div>
      <div className={compact ? 'min-w-0 space-y-1' : 'space-y-0.5 px-1'}>
        <p className="text-xs font-medium text-[#F2F1ED]">{caption}</p>
        <p className="font-mono-code max-w-[184px] truncate text-[11px] text-[#F2F1ED]/52">
          {displayText ?? value}
        </p>
      </div>
    </div>
  )
}
