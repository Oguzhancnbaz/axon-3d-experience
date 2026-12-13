import { useState } from 'react'
import { QrBadge } from '../components/QrBadge'
import { Reveal, RevealLines } from '../components/Reveal'
import { SITE_CONFIG } from '../content/projectConfig'
import type { FinaleSymbol } from '../scene/symbolPointClouds'

interface FinaleSectionProps {
  finaleSecRef: React.RefObject<HTMLElement | null>
  finaleContentRef: React.RefObject<HTMLDivElement | null>
  loopBarRef: React.RefObject<HTMLDivElement | null>
  qrValue: string
  motionEnabled: boolean
  finaleSymbol: FinaleSymbol
  onSelectSymbol: (sym: FinaleSymbol) => void
  onToggleMotion: () => void
  onOpenCoa: () => void
  onJumpTop: () => void
  onTriggerLoop: () => void
  onBrainDown: (e: React.PointerEvent<HTMLElement>) => void
  onBrainMove: (e: React.PointerEvent<HTMLElement>) => void
  onBrainUp: () => void
}

/**
 * Perde 5 · Biz Kimiz? / Sıkça Sorulanlar & Igloo Tarzı 3D Noktasal Sembol Kapanışı:
 * - Varsayılan olarak 20.000 beyin parçacığı 3D soru işaretine (?) dönüşür.
 * - "X", "Instagram" veya "3D Korteks" üzerine gelindiğinde / dokunulduğunda parçacıklar
 *   girdapla dağılıp ilgili 3D logoya kenetlenir.
 */
export function FinaleSection({
  finaleSecRef,
  finaleContentRef,
  loopBarRef,
  qrValue,
  motionEnabled,
  finaleSymbol,
  onSelectSymbol,
  onToggleMotion,
  onOpenCoa,
  onJumpTop,
  onTriggerLoop,
  onBrainDown,
  onBrainMove,
  onBrainUp,
}: FinaleSectionProps) {
  const [openFaqIdx, setOpenFaqIdx] = useState<number>(0)

  return (
    <footer
      id="finale"
      ref={finaleSecRef}
      onPointerDown={onBrainDown}
      onPointerMove={onBrainMove}
      onPointerUp={onBrainUp}
      onPointerLeave={onBrainUp}
      className="c-fg relative flex min-h-svh cursor-grab select-none flex-col justify-end pt-[44svh] pb-5 active:cursor-grabbing lg:justify-between lg:px-10 lg:pt-22 lg:pb-4"
    >
      <div className="mobile-scrim w-full px-5 pt-6 pb-2 sm:px-10 lg:flex lg:flex-1 lg:items-center lg:bg-none lg:p-0">
        <div
          ref={finaleContentRef}
          className="mx-auto grid w-full max-w-[1320px] items-center gap-6 will-change-transform lg:grid-cols-12"
        >
          <div className="lg:col-span-6">
            {/* Mobilde 3D ? / X / Instagram heykelinin hemen altında başparmak seçicisi (kutu arkasında kalmaz!) */}
            <div
              role="radiogroup"
              aria-label="Mobil 3D noktasal sembol seçicisi"
              className="mb-5 grid grid-cols-4 gap-1.5 lg:hidden"
            >
              {SITE_CONFIG.finale.socials.map((item) => {
                const active = finaleSymbol === item.id
                return (
                  <button
                    key={`m-${item.id}`}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onSelectSymbol(item.id)}
                    className={`cursor-pointer rounded-full border px-2 py-2 text-center text-[11.5px] font-medium transition-colors ${
                      active
                        ? 'border-[#89B8A0] bg-[#89B8A0] text-[#0B0D0E]'
                        : 'border-[#F2F1ED]/16 bg-[#0F1214]/88 text-[#F2F1ED]/80'
                    }`}
                  >
                    {item.id === 'question' ? '?' : item.id === 'brain' ? 'Korteks' : item.label}
                  </button>
                )
              })}
            </div>

            <Reveal>
              <p className="text-[12.5px] font-medium text-[#89B8A0]">
                {SITE_CONFIG.finale.indexTag}
              </p>
            </Reveal>
            <RevealLines
              as="h2"
              delay={90}
              className="font-display mt-1.5 text-[clamp(2.1rem,7.8vw,3.45rem)] leading-[1.04] font-normal lg:mt-2 lg:text-[clamp(2.25rem,3.3vw,3.15rem)]"
              lines={[
                SITE_CONFIG.finale.lines[0],
                <span key="f2" className="text-[#F2F1ED]/60">
                  {SITE_CONFIG.finale.lines[1]}
                </span>,
              ]}
            />
            <Reveal delay={180}>
              <p className="c-soft mt-2 max-w-lg text-[13.5px] leading-[1.52]">
                {SITE_CONFIG.finale.lead}
              </p>
            </Reveal>

            {/* Masaüstü Igloo tarzı 3D noktasal sembol seçicisi */}
            <div
              role="radiogroup"
              aria-label="3D noktasal sembol görünümü"
              className="mt-3.5 hidden grid-cols-4 gap-2 lg:grid"
            >
              {SITE_CONFIG.finale.socials.map((item) => {
                const active = finaleSymbol === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onMouseEnter={() => onSelectSymbol(item.id)}
                    onFocus={() => onSelectSymbol(item.id)}
                    onClick={() => onSelectSymbol(item.id)}
                    className={`flex cursor-pointer flex-col items-start rounded-xl border px-3 py-2 text-left transition-all duration-200 ${
                      active
                        ? 'border-[#89B8A0]/70 bg-[#F2F1ED]/[0.08] text-[#F2F1ED]'
                        : 'border-[#F2F1ED]/12 bg-[#0F1214]/75 text-[#F2F1ED]/68 hover:border-[#F2F1ED]/32 hover:text-[#F2F1ED]'
                    }`}
                  >
                    <span className="text-[12.5px] font-medium">{item.label}</span>
                    <span className="font-mono-code mt-0.5 text-[10px] text-[#89B8A0]/85">
                      {item.handle}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Biz Kimiz? & Sıkça Sorulan Sorular Akordeonu */}
            <div
              className="mt-3 divide-y divide-[#F2F1ED]/10 border-y border-[#F2F1ED]/10"
              onMouseEnter={() => {
                if (finaleSymbol !== 'question') onSelectSymbol('question')
              }}
            >
              {SITE_CONFIG.finale.faqs.map((item, idx) => {
                const isOpen = openFaqIdx === idx
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => {
                        setOpenFaqIdx(isOpen ? -1 : idx)
                        onSelectSymbol('question')
                      }}
                      className="flex w-full cursor-pointer items-center justify-between gap-4 py-2 text-left text-[13px] font-medium text-[#F2F1ED] transition-colors hover:text-[#89B8A0]"
                    >
                      <span>{item.q}</span>
                      <span
                        aria-hidden="true"
                        className="font-mono-code shrink-0 text-sm text-[#89B8A0]"
                      >
                        {isOpen ? '−' : '+'}
                      </span>
                    </button>
                    {isOpen && (
                      <p className="pb-2.5 pr-6 text-[12.5px] leading-[1.55] text-[#F2F1ED]/70">
                        {item.a}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>

            <div className="mt-3.5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onMouseEnter={() => onSelectSymbol('brain')}
                onClick={onOpenCoa}
                className="btn-clinical cursor-pointer px-5 py-2.5"
              >
                <span className="roll-label">
                  <span>{SITE_CONFIG.finale.primaryCta}</span>
                  <span aria-hidden="true">{SITE_CONFIG.finale.primaryCta}</span>
                </span>
              </button>
              <button
                type="button"
                onClick={onJumpTop}
                className="btn-ghost-world cursor-pointer px-5 py-2.5"
              >
                {SITE_CONFIG.finale.secondaryCta}
              </button>
              <button
                type="button"
                onClick={onToggleMotion}
                className="c-muted ml-auto cursor-pointer text-[12px] transition-colors hover:text-[#F2F1ED]"
              >
                Hareket: {motionEnabled ? 'Açık' : 'Sakin'}
              </button>
            </div>

            {/* Masaüstü kompakt seri QR doğrulaması */}
            <div className="mt-3 hidden md:block">
              <QrBadge
                compact
                value={qrValue}
                displayText={SITE_CONFIG.brand.verifyDisplayUrl}
                caption={SITE_CONFIG.brand.qrCaption}
              />
            </div>
          </div>

          {/* Sağ Sütun: 20.000 parçacıklı 3D ?, X, Instagram veya Beyin heykeli için tamamen açık alan */}
          <div className="hidden lg:col-span-6 lg:block" aria-hidden="true" />
        </div>
      </div>

      <div className="w-full px-5 sm:px-10 lg:px-0">
        <div className="b-line c-muted mx-auto mt-3 flex w-full max-w-[1320px] flex-col gap-1.5 border-t pt-3 text-[12px] sm:flex-row sm:items-center sm:justify-between">
          <span>{SITE_CONFIG.finale.footerLeft}</span>
          <span>{SITE_CONFIG.finale.footerRight}</span>
        </div>

        <p className="c-muted mx-auto mt-1.5 w-full max-w-[1320px] text-[11px] leading-relaxed opacity-75">
          {SITE_CONFIG.finale.disclaimer}
        </p>

        {/* Sakin sonsuz döngü göstergesi */}
        <button
          type="button"
          onClick={onTriggerLoop}
          className="group mx-auto mt-2.5 flex w-full max-w-[1320px] cursor-pointer flex-col gap-1.5 rounded-xl border border-[#F2F1ED]/10 bg-[#F2F1ED]/[0.02] px-4 py-2.5 text-left transition-colors hover:border-[#89B8A0]/45 hover:bg-[#F2F1ED]/[0.04]"
        >
          <div className="flex items-center justify-between gap-3 text-[12px] text-[#F2F1ED]/62">
            <span>Başa dönmek için kaydırmaya devam edin</span>
            <span className="shrink-0 text-[#89B8A0]">Genel bakış</span>
          </div>
          <div className="h-[1.5px] w-full overflow-hidden rounded-full bg-[#F2F1ED]/10">
            <div
              ref={loopBarRef}
              className="h-full w-full origin-left bg-[#89B8A0]"
              style={{ transform: 'scaleX(0)' }}
            />
          </div>
        </button>
      </div>
    </footer>
  )
}
