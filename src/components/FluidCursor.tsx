import { useEffect, useRef } from 'react'
import { ORDER, onFrame } from '../engine/ticker'

interface FluidCursorProps {
  motionEnabled: boolean
}

/**
 * Sessiz lüks minimalist optik imleç halkası (OFF+BRAND / Lando Norris tarzı):
 * - İşletim sistemi imlecini korur, metin balonu veya ses efekti YOKTUR.
 * - Buton/link üzerinde zarifçe büyür; yalnızca Tempus v1 RAF döngüsünden çalışır.
 */
export function FluidCursor({ motionEnabled }: FluidCursorProps) {
  const ringRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!motionEnabled) return
    const isFine = window.matchMedia('(pointer: fine)').matches
    if (!isFine) return

    let tx = window.innerWidth * 0.5
    let ty = window.innerHeight * 0.5
    let cx = tx
    let cy = ty
    let visible = false
    let hoveringInteractive = false

    const onMove = (e: PointerEvent) => {
      tx = e.clientX
      ty = e.clientY
      visible = true
      const target = e.target as HTMLElement | null
      hoveringInteractive = Boolean(target?.closest('button, a'))
    }

    const onLeave = () => {
      visible = false
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('mouseleave', onLeave)

    let scaleCur = 1
    let opacityCur = 0

    const off = onFrame(({ deltaTime }) => {
      const dt = Math.min(0.05, Math.max(0.001, deltaTime / 1000))
      const k = 1 - Math.exp(-15 * dt)
      cx += (tx - cx) * k
      cy += (ty - cy) * k

      const targetScale = hoveringInteractive ? 1.65 : 1.0
      scaleCur += (targetScale - scaleCur) * (1 - Math.exp(-12 * dt))
      const targetOpacity = visible ? (hoveringInteractive ? 0.85 : 0.42) : 0
      opacityCur += (targetOpacity - opacityCur) * (1 - Math.exp(-10 * dt))

      const ring = ringRef.current
      if (ring) {
        ring.style.opacity = opacityCur.toFixed(2)
        ring.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scaleCur.toFixed(3)})`
      }
    }, ORDER.animation)

    return () => {
      off()
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('mouseleave', onLeave)
    }
  }, [motionEnabled])

  if (!motionEnabled) return null

  return (
    <div
      ref={ringRef}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-50 hidden h-6 w-6 rounded-full border opacity-0 will-change-transform md:block"
      style={{
        borderColor: 'rgb(var(--fg-rgb) / 0.45)',
      }}
    />
  )
}
