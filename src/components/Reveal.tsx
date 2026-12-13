import { useEffect, useRef } from 'react'
import type { CSSProperties, ElementType, ReactNode } from 'react'

/**
 * Tek ortak yazı açılış dili (RAF kullanmaz — IntersectionObserver + CSS geçişi):
 * - RevealLines: başlığı satır satır maskeyle yükselterek açar
 * - Reveal: paragraf / liste / buton bloklarını aynı eğriyle yumuşakça yükseltir
 * Tüm geçişler `--ease-out: cubic-bezier(0.16, 1, 0.3, 1)` eğrisini paylaşır.
 */
function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            el.setAttribute('data-in', 'true')
            io.disconnect()
          }
        }
      },
      { threshold: 0.05, rootMargin: '0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return ref
}

interface RevealProps {
  children: ReactNode
  /** ms cinsinden gecikme */
  delay?: number
  className?: string
  as?: ElementType
}

export function Reveal({ children, delay = 0, className = '', as: Tag = 'div' }: RevealProps) {
  const ref = useReveal<HTMLElement>()
  return (
    <Tag
      ref={ref}
      className={`rv ${className}`}
      style={{ '--d': `${delay}ms` } as CSSProperties}
    >
      {children}
    </Tag>
  )
}

interface RevealLinesProps {
  lines: ReactNode[]
  delay?: number
  className?: string
  as?: ElementType
}

export function RevealLines({ lines, delay = 0, className = '', as: Tag = 'h2' }: RevealLinesProps) {
  const ref = useReveal<HTMLElement>()
  return (
    <Tag ref={ref} className={className}>
      {lines.map((line, i) => (
        <span
          key={i}
          className="rv-line"
          style={{ '--d': `${delay + i * 90}ms` } as CSSProperties}
        >
          <span>{line}</span>
        </span>
      ))}
    </Tag>
  )
}
