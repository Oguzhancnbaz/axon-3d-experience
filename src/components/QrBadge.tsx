import { useMemo } from 'react'
import { buildQrMatrix } from '../utils/qrSvg'

interface QrBadgeProps {
  value: string
  caption: string
}

/** Gerçek telefon kamerasıyla taranabilir minimalist vektör SVG QR bileşeni */
export function QrBadge({ value, caption }: QrBadgeProps) {
  const matrix = useMemo(() => buildQrMatrix(value), [value])
  const size = matrix.length
  const quiet = 3
  const viewSize = size + quiet * 2

  return (
    <div className="inline-flex flex-col items-start gap-3.5 rounded-3xl border border-white/12 bg-white/[0.04] p-4 backdrop-blur-md">
      <div className="overflow-hidden rounded-2xl bg-[#F5F5F7] p-3">
        <svg
          role="img"
          aria-label={`QR kod: ${value}`}
          viewBox={`0 0 ${viewSize} ${viewSize}`}
          width="144"
          height="144"
          shapeRendering="crispEdges"
          className="block h-36 w-36"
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
      <div className="space-y-0.5 px-1">
        <p className="text-xs font-medium text-[#F5F5F7]">{caption}</p>
        <p className="font-mono-code max-w-[168px] truncate text-[11px] text-white/45">{value}</p>
      </div>
    </div>
  )
}
