import { useEffect, useRef } from 'react'
import type { CSSProperties, ElementType, ReactNode } from 'react'

/**
 * Kinetik optik-netleşme tipografi sistemi (RAF kullanmaz — IntersectionObserver + CSS):
 * - active verilirse (ör. Hero prolog çıkışı), yalnızca sahne aktif olunca tetiklenir.
 * - RevealWords: başlığı kelime kelime maskeli yükseliş + blur->sharp optik netleşmeyle açar.
 * - RevealLines: satır bazlı optik maske açılışı.
 * - Reveal: paragraf/buton blokları için senkronize yükseliş.
 */
function useReveal<T extends HTMLElement>(active?: boolean) {
  const ref = useRef<T>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    if (active !== undefined) {
      if (active) {
        // Bir sonraki boyama karesinde tetikle ki başlangıç transform/blur durumu kesin uygulansın
        const id = window.requestAnimationFrame(() => {
          el.setAttribute('data-in', 'true')
        })
        return () => window.cancelAnimationFrame(id)
      }
      el.removeAttribute('data-in')
      return
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            el.setAttribute('data-in', 'true')
            io.disconnect()
          }
        }
      },
      { threshold: 0.06, rootMargin: '0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [active])

  return ref
}

interface RevealProps {
  children: ReactNode
  /** ms cinsinden gecikme */
  delay?: number
  /** Dışarıdan kontrollü tetikleme (ör. prolog bittiğinde) */
  active?: boolean
  className?: string
  as?: ElementType
}

export function Reveal({
  children,
  delay = 0,
  active,
  className = '',
  as: Tag = 'div',
}: RevealProps) {
  const ref = useReveal<HTMLElement>(active)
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
  active?: boolean
  className?: string
  as?: ElementType
}

export function RevealLines({
  lines,
  delay = 0,
  active,
  className = '',
  as: Tag = 'h2',
}: RevealLinesProps) {
  const ref = useReveal<HTMLElement>(active)
  return (
    <Tag ref={ref} className={className}>
      {lines.map((line, i) => (
        <span
          key={i}
          className="rv-line"
          style={{ '--d': `${delay + i * 105}ms` } as CSSProperties}
        >
          <span>{line}</span>
        </span>
      ))}
    </Tag>
  )
}

interface RevealWordLine {
  text: string
  className?: string
}

interface RevealWordsProps {
  lines: ReadonlyArray<RevealWordLine>
  delay?: number
  wordStagger?: number
  active?: boolean
  className?: string
  as?: ElementType
}

/** Kelime kelime maskeli yükseliş + optik netleşme (blur -> sharp) başlık koreografisi */
export function RevealWords({
  lines,
  delay = 0,
  wordStagger = 75,
  active,
  className = '',
  as: Tag = 'h1',
}: RevealWordsProps) {
  const ref = useReveal<HTMLElement>(active)
  const parsedLines = lines.reduce<
    Array<{ className?: string; words: string[]; startIdx: number }>
  >((acc, line) => {
    const prev = acc[acc.length - 1]
    const startIdx = prev ? prev.startIdx + prev.words.length : 0
    acc.push({
      className: line.className,
      words: line.text.trim().split(/\s+/),
      startIdx,
    })
    return acc
  }, [])

  return (
    <Tag ref={ref} className={className}>
      {parsedLines.map((line, lineIdx) => (
        <span key={lineIdx} className={`block ${line.className ?? ''}`}>
          {line.words.map((word, wIdx) => {
            const myDelay = delay + (line.startIdx + wIdx) * wordStagger
            return (
              <span key={`${lineIdx}-${wIdx}`} className="rv-word">
                <span style={{ '--d': `${myDelay}ms` } as CSSProperties}>{word}</span>
                {wIdx < line.words.length - 1 ? '\u00A0' : ''}
              </span>
            )
          })}
        </span>
      ))}
    </Tag>
  )
}
