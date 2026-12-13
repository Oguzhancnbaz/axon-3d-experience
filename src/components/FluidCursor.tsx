import { useEffect, useRef } from 'react'
import { soundEngine } from '../engine/sound'
import { ORDER, onFrame } from '../engine/ticker'

interface FluidCursorProps {
  motionEnabled: boolean
}

/**
 * Active Theory esintili elastik optik imleç halkası & bağlamsal mikro-etiket:
 * - İşletim sistemi imlecini korur (sıfır gecikme ve tam erişilebilirlik).
 * - Buton/link üstünde manyetik genişler + dokunsal Web Audio mikro-tıkı çalar.
 * - 3D sinaps/kapsül üstünde 'SÜRÜKLE', fizik alanında 'PATLAT' etiketi belirir.
 * - Yalnızca Tempus v1 tek RAF döngüsünde GPU translate3d ile güncellenir (0 React re-render).
 */
export function FluidCursor({ motionEnabled }: FluidCursorProps) {
  const ringRef = useRef<HTMLDivElement>(null)
  const labelRef = useRef<HTMLSpanElement>(null)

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
    let modeLabel = ''
    let lastInteractiveEl: Element | null = null

    const updateTargetFromEl = (target: HTMLElement | null) => {
      const interactive = target?.closest('button, a') ?? null
      hoveringInteractive = Boolean(interactive)

      if (interactive && interactive !== lastInteractiveEl) {
        soundEngine.playHover()
      }
      lastInteractiveEl = interactive

      if (interactive) {
        modeLabel = ''
      } else {
        const zone = target?.closest('[data-cursor]') as HTMLElement | null
        modeLabel = zone?.dataset.cursor ?? ''
      }
    }

    const onMove = (e: PointerEvent) => {
      tx = e.clientX
      ty = e.clientY
      visible = true
      updateTargetFromEl(e.target as HTMLElement | null)
    }

    const onScroll = () => {
      if (!visible) return
      const el = document.elementFromPoint(tx, ty) as HTMLElement | null
      updateTargetFromEl(el)
    }

    const onLeave = () => {
      visible = false
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    document.addEventListener('mouseleave', onLeave)

    let scaleCur = 1
    let opacityCur = 0
    let lastLabel = ''

    const off = onFrame(({ deltaTime }) => {
      const dt = Math.min(0.05, Math.max(0.001, deltaTime / 1000))
      const k = 1 - Math.exp(-14 * dt)
      cx += (tx - cx) * k
      cy += (ty - cy) * k

      const targetScale = hoveringInteractive ? 1.55 : modeLabel ? 1.15 : 1.0
      scaleCur += (targetScale - scaleCur) * (1 - Math.exp(-12 * dt))
      const targetOpacity = visible ? 1 : 0
      opacityCur += (targetOpacity - opacityCur) * (1 - Math.exp(-10 * dt))

      const ring = ringRef.current
      if (ring) {
        ring.style.opacity = opacityCur.toFixed(2)
        ring.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scaleCur.toFixed(3)})`
      }

      const lbl = labelRef.current
      if (lbl) {
        if (modeLabel !== lastLabel) {
          lastLabel = modeLabel
          lbl.textContent = modeLabel
        }
        lbl.style.opacity = visible && modeLabel ? '0.85' : '0'
        lbl.style.transform = `translate3d(${(cx + 20).toFixed(1)}px, ${(cy + 16).toFixed(1)}px, 0)`
      }
    }, ORDER.animation)

    return () => {
      off()
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('scroll', onScroll)
      document.removeEventListener('mouseleave', onLeave)
    }
  }, [motionEnabled])

  if (!motionEnabled) return null

  return (
    <>
      <div
        ref={ringRef}
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 z-50 hidden h-7 w-7 rounded-full border opacity-0 will-change-transform md:block"
        style={{
          borderColor: 'rgb(var(--fg-rgb) / 0.32)',
        }}
      />
      <span
        ref={labelRef}
        aria-hidden="true"
        className="font-mono-code pointer-events-none fixed top-0 left-0 z-50 hidden rounded-full border px-2 py-0.5 text-[9px] tracking-[0.14em] uppercase opacity-0 backdrop-blur-md will-change-transform md:block"
        style={{
          backgroundColor: 'rgb(var(--bg-rgb) / 0.72)',
          borderColor: 'rgb(var(--fg-rgb) / 0.16)',
          color: 'rgb(var(--fg-rgb))',
        }}
      />
    </>
  )
}
