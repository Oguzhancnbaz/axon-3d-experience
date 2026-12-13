import { CognitiveProtocolSimulator } from '../components/CognitiveProtocolSimulator'
import { Reveal, RevealWords } from '../components/Reveal'
import { SITE_CONFIG } from '../content/projectConfig'

const MANIFESTO_ROW_ACCENTS = [
  { pillHex: '#89B8A0', ruleHex: '#24553F' },
  { pillHex: '#D4AE74', ruleHex: '#8C6329' },
  { pillHex: '#7AA8A6', ruleHex: '#1E5B58' },
  { pillHex: '#9DB49E', ruleHex: '#2E563B' },
] as const

interface ManifestoSectionProps {
  manifestoSecRef: React.RefObject<HTMLElement | null>
  manifestoSlotRef: React.RefObject<HTMLDivElement | null>
  hoveredArchIdx: number
  onSelectRow: (idx: number) => void
  onGoalChange: (rowIdx: number) => void
  onInspectLobe: (lobeIdx: number) => void
  onOpenCoa: () => void
}

/**
 * Perde 4 · Klinik Arşiv Kağıdı (#F4F2EC) Monografi Bölümü + Günlük Dozaj Planlayıcısı
 * Kayan reklam şeridi ve başlığa çarpan etiket hapı kaldırıldı; sakin İsviçre yayın düzeni.
 */
export function ManifestoSection({
  manifestoSecRef,
  manifestoSlotRef,
  hoveredArchIdx,
  onSelectRow,
  onGoalChange,
  onInspectLobe,
  onOpenCoa,
}: ManifestoSectionProps) {
  return (
    <section
      id="manifesto"
      ref={manifestoSecRef}
      className="c-fg relative overflow-x-clip px-5 pt-28 pb-24 sm:px-10 md:pt-36 md:pb-32"
    >
      <div className="mx-auto max-w-[1320px]">
        <div className="grid items-end gap-8 border-b pb-12 b-line lg:grid-cols-12">
          <div className="lg:col-span-8">
            <Reveal>
              <p className="text-[13px] font-medium text-[#24553F]">
                {SITE_CONFIG.manifesto.indexTag}
              </p>
            </Reveal>
            <RevealWords
              as="h2"
              delay={60}
              wordStagger={85}
              className="font-display mt-3 text-[clamp(2.35rem,5.2vw,4.5rem)] leading-[1.06] font-normal"
              lines={[{ text: SITE_CONFIG.manifesto.headline }]}
            />
          </div>
          <div className="lg:col-span-4">
            <Reveal delay={180}>
              <p className="c-soft text-[15px] leading-[1.68]">{SITE_CONFIG.manifesto.lead}</p>
            </Reveal>
          </div>
        </div>

        <div className="mt-6 grid items-stretch gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="divide-y b-line border-b lg:col-span-7">
            {SITE_CONFIG.manifesto.rows.map((row, idx) => {
              const isOpen = hoveredArchIdx === idx
              const rowAccent = MANIFESTO_ROW_ACCENTS[idx % MANIFESTO_ROW_ACCENTS.length]
              return (
                <button
                  key={row.code}
                  type="button"
                  onMouseEnter={() => onSelectRow(idx)}
                  onFocus={() => onSelectRow(idx)}
                  onClick={() => onSelectRow(idx)}
                  className={`group relative block w-full cursor-pointer px-2 py-6 text-left transition-all duration-300 md:px-4 md:py-6.5 ${
                    isOpen ? 'bg-black/[0.03]' : 'hover:bg-black/[0.015]'
                  }`}
                >
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-5">
                    <div className="flex items-baseline justify-between sm:w-12 sm:shrink-0 sm:pt-1">
                      <span
                        className="font-mono-code text-[12px] transition-colors duration-300"
                        style={isOpen ? { color: rowAccent.ruleHex } : undefined}
                      >
                        {row.code}
                      </span>
                      <span
                        className="font-mono-code text-base font-medium sm:hidden"
                        style={{ color: rowAccent.ruleHex }}
                      >
                        {row.metric}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-4">
                        <div
                          className={`font-display text-2xl font-normal transition-transform duration-300 sm:text-[26px] ${
                            isOpen ? 'translate-x-1' : 'group-hover:translate-x-1'
                          }`}
                        >
                          {row.title}
                        </div>
                        <div
                          className="font-mono-code hidden shrink-0 text-right text-lg font-medium transition-colors duration-300 sm:block"
                          style={isOpen ? { color: rowAccent.ruleHex } : undefined}
                        >
                          {row.metric}
                        </div>
                      </div>
                      <p
                        className={`c-soft mt-1.5 text-[14px] leading-relaxed transition-opacity duration-300 ${
                          isOpen ? 'opacity-100' : 'opacity-76'
                        }`}
                      >
                        {row.detail}
                      </p>
                      <div className="c-muted mt-2 font-mono-code text-[11px]">{row.tag}</div>
                    </div>
                  </div>

                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute right-0 bottom-0 left-0 h-[1.5px] origin-left transition-transform duration-500 ease-out"
                    style={{
                      backgroundColor: rowAccent.ruleHex,
                      transform: isOpen ? 'scaleX(1)' : 'scaleX(0)',
                    }}
                  />
                </button>
              )
            })}
          </div>

          {/* Sağ Açık Galeri Vitrini */}
          <div
            ref={manifestoSlotRef}
            className="pointer-events-none relative hidden border-l border-black/[0.08] pl-8 lg:col-span-5 lg:flex lg:min-h-[380px] lg:flex-col lg:justify-between lg:py-4"
          >
            <div className="flex items-center justify-between gap-2 font-mono-code text-[11px] text-[#24553F]/80">
              <span>MONOGRAFİ · AXON-01</span>
              <span>
                0{hoveredArchIdx + 1} / 04 · {SITE_CONFIG.manifesto.rows[hoveredArchIdx]?.metric}
              </span>
            </div>
            <p className="ml-auto font-mono-code text-right text-[11px] text-[#495055]/68">
              ISO 17025 · Parti AX26-04
            </p>
          </div>
        </div>

        <CognitiveProtocolSimulator
          onGoalChange={onGoalChange}
          onInspectLobe={onInspectLobe}
          onOpenCoa={onOpenCoa}
        />
      </div>
    </section>
  )
}
