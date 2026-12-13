import { Reveal, RevealWords } from '../components/Reveal'
import { SITE_CONFIG } from '../content/projectConfig'
import type { PrologueMode } from '../components/SynapticPrologueOverlay'

interface HeroSectionProps {
  prologueMode: PrologueMode
  heroContentRef: React.RefObject<HTMLDivElement | null>
  onJump: (href: string) => void
  onOpenCoa: () => void
  onReplayPrologue: () => void
  onBrainDown: (e: React.PointerEvent<HTMLElement>) => void
  onBrainMove: (e: React.PointerEvent<HTMLElement>) => void
  onBrainUp: () => void
}

/**
 * Perde 1 · Genel Bakış
 * - Yürüyüş koridorundan 3D beyne çıkıldığı anda başlık kelime kelime optik netleşme
 *   (blur -> sharp + maskeli yükseliş) ile koreografili biçimde sahneye iner.
 * - Mobilde üst %44 tamamen 3D beyne ayrılır; metin yalnızca alt alanda şeffaf geçişle oturur.
 */
export function HeroSection({
  prologueMode,
  heroContentRef,
  onJump,
  onOpenCoa,
  onReplayPrologue,
  onBrainDown,
  onBrainMove,
  onBrainUp,
}: HeroSectionProps) {
  const isLanded = prologueMode === 'done'

  return (
    <section
      id="hero"
      onPointerDown={onBrainDown}
      onPointerMove={onBrainMove}
      onPointerUp={onBrainUp}
      onPointerLeave={onBrainUp}
      className="c-fg relative flex min-h-svh cursor-grab select-none flex-col justify-end pt-[44svh] pb-10 active:cursor-grabbing lg:flex-row lg:items-center lg:px-10 lg:pt-24 lg:pb-20"
    >
      <div
        ref={heroContentRef}
        className={`mobile-scrim w-full px-5 pt-10 pb-4 transition-opacity duration-500 sm:px-10 lg:bg-none lg:p-0 ${
          isLanded ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div className="mx-auto grid w-full max-w-[1320px] items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <Reveal delay={40} active={isLanded}>
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="rv-rule h-px w-8 bg-[#89B8A0]"
                  data-in={isLanded ? 'true' : undefined}
                />
                <p className="text-[13px] font-medium text-[#89B8A0]">
                  {SITE_CONFIG.hero.indexTag}
                </p>
              </div>
            </Reveal>

            <RevealWords
              as="h1"
              delay={120}
              wordStagger={95}
              active={isLanded}
              className="font-display mt-4 text-[clamp(2.55rem,9.2vw,5.15rem)] leading-[1.06] font-normal lg:mt-5 lg:text-[clamp(3.15rem,5.2vw,5.15rem)]"
              lines={[
                { text: SITE_CONFIG.hero.lines[0] },
                { text: SITE_CONFIG.hero.lines[1], className: 'text-[#F2F1ED]/62' },
              ]}
            />

            <Reveal delay={460} active={isLanded}>
              <p className="c-soft mt-5 max-w-lg text-[15px] leading-[1.68] lg:mt-6 lg:text-[16px]">
                {SITE_CONFIG.hero.lead}
              </p>
            </Reveal>

            <Reveal delay={580} active={isLanded}>
              <div className="mt-7 flex flex-wrap items-center gap-3 lg:mt-9">
                <button
                  type="button"
                  onClick={() => onJump('#atlas')}
                  className="btn-clinical cursor-pointer px-6 py-3"
                >
                  <span className="roll-label">
                    <span>{SITE_CONFIG.hero.primaryCta}</span>
                    <span aria-hidden="true">{SITE_CONFIG.hero.primaryCta}</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenCoa}
                  className="btn-ghost-world cursor-pointer px-5 py-3"
                >
                  <span className="roll-label">
                    <span>{SITE_CONFIG.hero.secondaryCta}</span>
                    <span aria-hidden="true">{SITE_CONFIG.hero.secondaryCta}</span>
                  </span>
                </button>
              </div>
            </Reveal>
          </div>

          <div className="hidden lg:col-span-6 lg:block" aria-hidden="true" />
        </div>
      </div>

      {/* Masaüstü alt mikro-not */}
      <div
        className={`c-muted hidden right-10 bottom-7 left-10 mx-auto max-w-[1320px] items-center justify-between text-[12px] transition-opacity duration-700 lg:absolute lg:flex ${
          isLanded ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div className="flex items-center gap-6">
          <span>{SITE_CONFIG.hero.bottomLeft}</span>
          <button
            type="button"
            onClick={onReplayPrologue}
            className="pointer-events-auto cursor-pointer border-b border-transparent text-[#F2F1ED]/70 transition-colors hover:border-[#89B8A0] hover:text-[#F2F1ED]"
          >
            Açılış yürüyüşünü yeniden izle
          </button>
        </div>
        <span>{SITE_CONFIG.hero.bottomRight}</span>
      </div>
    </section>
  )
}
