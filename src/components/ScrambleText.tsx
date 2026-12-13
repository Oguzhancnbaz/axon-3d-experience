import { useEffect, useRef, useState } from 'react'
import { ORDER, onFrame } from '../engine/ticker'

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+-#'

interface ScrambleTextProps {
  text: string
  enabled?: boolean
  className?: string
}

/**
 * Active Theory tarzı 260ms kinetik karakter-çözümleme (decode) başlık bileşeni.
 * Yalnızca tek Tempus v1 RAF döngüsünden çalışır; sıfır ek timer veya layout kayması.
 */
export function ScrambleText({ text, enabled = true, className }: ScrambleTextProps) {
  const [shown, setShown] = useState(text)
  const mountedRef = useRef(false)

  useEffect(() => {
    if (!enabled || !mountedRef.current) {
      mountedRef.current = true
      setShown(text)
      return
    }

    let elapsed = 0
    const duration = 0.28
    let lastOut = ''

    const off = onFrame(({ deltaTime }) => {
      elapsed += Math.min(0.05, Math.max(0.001, deltaTime / 1000))
      const p = Math.min(1, elapsed / duration)
      const lockedCount = Math.floor(p * text.length)

      let out = ''
      for (let i = 0; i < text.length; i++) {
        const ch = text[i]
        if (ch === ' ' || ch === '·' || ch === '&' || i < lockedCount) {
          out += ch
        } else {
          const idx = Math.floor((elapsed * 42 + i * 7) % GLYPHS.length)
          out += GLYPHS[idx]
        }
      }

      if (out !== lastOut) {
        lastOut = out
        setShown(out)
      }
      if (p >= 1) {
        setShown(text)
        off()
      }
    }, ORDER.animation)

    return () => off()
  }, [text, enabled])

  return <span className={className}>{shown}</span>
}
