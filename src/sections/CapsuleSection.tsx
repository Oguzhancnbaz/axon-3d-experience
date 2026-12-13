import { Reveal, RevealLines } from '../components/Reveal'
import { SITE_CONFIG } from '../content/projectConfig'
import type { CapsuleProfile } from '../content/projectConfig'
import type { StageCameraPreset } from '../scene/OpticalGlassStage'

const CAPSULE_CAMERA_PRESETS: ReadonlyArray<{ id: StageCameraPreset; label: string; short: string }> = [
  { id: 'editorial', label: 'Katalog', short: 'Katalog' },
  { id: 'macro', label: 'Makro çekirdek', short: 'Makro' },
  { id: 'dorsal', label: 'Alt açı', short: 'Alt açı' },
]

const MOBILE_BEAT_SHORT = ['01 Kabuk', '02 Çekirdek', '03 Plato'] as const

interface CapsuleSectionProps {
  morphBridgeRef: React.RefObject<HTMLElement | null>
  bridgeLabelRef: React.RefObject<HTMLDivElement | null>
  capsuleSecRef: React.RefObject<HTMLElement | null>
  capsuleDockRef: React.RefObject<HTMLDivElement | null>
  capsuleProfile: CapsuleProfile['id']
  activeBeatIdx: number
  cameraPreset: StageCameraPreset
  onSelectProfile: (id: CapsuleProfile['id']) => void
  onSelectBeat: (idx: number) => void
  onSelectCameraPreset: (preset: StageCameraPreset) => void
  onCapsuleDown: (e: React.PointerEvent<HTMLElement>) => void
  onCapsuleMove: (e: React.PointerEvent<HTMLElement>) => void
  onCapsuleUp: () => void
}

/**
 * Geçiş Köprüsü + Perde 3 · Çift Fazlı Enterik Kapsül
 * - Mobil & Tablet (< 1024px): Üst %47 tamamen 3D kapsüle ayrılmış dokunulmaz bir vitrin penceresidir;
 *   alt yarıda tek bir yapışkan (sticky) füme-cam kart 3 aşama arasında optik geçiş yapar.
 *   Böylece kaydırırken hiçbir kart 3D kapsülün önüne geçip onu kapatamaz!
 * - Masaüstü (>= 1024px): Sağ/sol dönüşümlü geniş editoryal akış + beyaz sayfa öncesi eriyen alt dock.
 */
export function CapsuleSection({
  morphBridgeRef,
  bridgeLabelRef,
  capsuleSecRef,
  capsuleDockRef,
  capsuleProfile,
  activeBeatIdx,
  cameraPreset,
  onSelectProfile,
  onSelectBeat,
  onSelectCameraPreset,
  onCapsuleDown,
  onCapsuleMove,
  onCapsuleUp,
}: CapsuleSectionProps) {
  const currentProfile =
    SITE_CONFIG.capsule.profiles.find((p) => p.id === capsuleProfile) ??
    SITE_CONFIG.capsule.profiles[0]
  const safeBeatIdx = Math.max(0, Math.min(SITE_CONFIG.capsule.beats.length - 1, activeBeatIdx))
  const currentBeat = SITE_CONFIG.capsule.beats[safeBeatIdx]

  return (
    <>
      {/* Beyinden çift fazlı kapsül yapısına geçiş köprüsü */}
      <section
        id="morph-bridge"
        ref={morphBridgeRef}
        className="c-fg pointer-events-none relative min-h-[135svh] px-5 sm:px-10 lg:min-h-[115svh]"
      >
        <div className="sticky top-0 flex h-svh flex-col justify-end pb-12">
          <div
            ref={bridgeLabelRef}
            className="mx-auto w-full max-w-[1320px] text-center opacity-0 will-change-[opacity,transform]"
          >
            <p className="text-[12.5px] text-[#F2F1ED]/56">
              AXON-01 · Çift fazlı enterik kapsül mimarisi
            </p>
          </div>
        </div>
      </section>

      {/* Perde 3 · 3D Kapsül */}
      <section
        id="capsule"
        ref={capsuleSecRef}
        onPointerDown={onCapsuleDown}
        onPointerMove={onCapsuleMove}
        onPointerUp={onCapsuleUp}
        onPointerLeave={onCapsuleUp}
        className="c-fg relative min-h-[240svh] cursor-grab select-none active:cursor-grabbing lg:min-h-0 lg:px-10 lg:pt-32 lg:pb-24"
      >
        {/* MOBİL & TABLET (< 1024px): Sabit Üst 3D Vitrin + Yapışkan Alt Kart Destesi (0 Kapanma!) */}
        <div className="sticky top-0 flex h-svh flex-col justify-end px-4 pt-[47svh] pb-5 sm:px-8 lg:hidden">
          <div className="mx-auto flex w-full max-w-xl flex-col gap-2.5">
            {/* Üst hızlı aşama ve kamera seçicileri (kapsülün hemen altında) */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Kapsül inceleme aşamaları"
                className="inline-flex items-center gap-1 rounded-full border border-[#F2F1ED]/14 bg-[#0D1012]/82 p-1 backdrop-blur-md"
              >
                {MOBILE_BEAT_SHORT.map((label, idx) => {
                  const active = idx === safeBeatIdx
                  return (
                    <button
                      key={label}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => onSelectBeat(idx)}
                      className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        active
                          ? 'text-[#0B0D0E]'
                          : 'text-[#F2F1ED]/70 hover:text-[#F2F1ED]'
                      }`}
                      style={active ? { backgroundColor: currentProfile.accentHex } : undefined}
                    >
                      {label}
                    </button>
                  )
                })}
              </div>

              <div
                role="radiogroup"
                aria-label="Mobil 3D kapsül kamera açısı"
                className="inline-flex items-center gap-0.5 rounded-full border border-[#F2F1ED]/14 bg-[#0D1012]/82 p-1 backdrop-blur-md"
              >
                {CAPSULE_CAMERA_PRESETS.map((cam) => {
                  const active = cameraPreset === cam.id
                  return (
                    <button
                      key={`mob-cam-${cam.id}`}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onSelectCameraPreset(cam.id)}
                      className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        active
                          ? 'bg-[#F2F1ED] text-[#0B0D0E]'
                          : 'text-[#F2F1ED]/68 hover:text-[#F2F1ED]'
                      }`}
                    >
                      {cam.short}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Aktif aşama füme-cam editoryal kartı (üstteki 3D kapsül vitrinine ASLA girmez!) */}
            <article
              key={currentBeat.code}
              className="clinical-panel optic-swap rounded-2xl p-4.5 transition-colors duration-500 sm:p-5"
              style={{ borderColor: `${currentProfile.accentHex}38` }}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span
                  className="text-[11.5px] font-medium"
                  style={{ color: currentProfile.accentHex }}
                >
                  {currentBeat.pose}
                </span>
                <span className="font-mono-code text-[11px] text-[#F2F1ED]/48">
                  {currentProfile.code} · {currentProfile.band}
                </span>
              </div>

              <h3 className="font-display mt-2 text-[clamp(1.45rem,5.4vw,1.95rem)] leading-[1.08] font-normal text-[#F2F1ED]">
                {currentBeat.title}
              </h3>

              <p className="mt-2 text-[13px] leading-[1.58] text-[#F2F1ED]/76">
                {currentBeat.body}
              </p>

              <ul className="mt-3 space-y-1.5 border-t border-[#F2F1ED]/10 pt-3 text-[12.5px] text-[#F2F1ED]/78">
                {currentBeat.points.slice(0, 2).map((pt) => (
                  <li key={pt} className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: currentProfile.accentHex }}
                    />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-3.5 flex items-baseline justify-between border-t border-[#F2F1ED]/10 pt-3">
                <span className="text-[11.5px] text-[#F2F1ED]/50">{currentBeat.metricLabel}</span>
                <span className="font-mono-code text-base font-medium text-[#F2F1ED]">
                  {currentBeat.metricValue}
                </span>
              </div>
            </article>
          </div>
        </div>

        {/* MASAÜSTÜ (>= 1024px): Geniş Sağ/Sol Editoryal Akış */}
        <div className="mx-auto hidden max-w-[1320px] lg:block">
          <div className="max-w-2xl">
            <Reveal>
              <p
                className="text-[13px] font-medium transition-colors duration-500"
                style={{ color: currentProfile.accentHex }}
              >
                {SITE_CONFIG.capsule.indexTag}
              </p>
            </Reveal>
            <RevealLines
              as="h2"
              delay={80}
              className="font-display mt-3 text-[clamp(2.2rem,5vw,4.35rem)] leading-[1.05] font-normal"
              lines={[SITE_CONFIG.capsule.title]}
            />
            <Reveal delay={180}>
              <p className="c-soft mt-4 max-w-lg text-[16px] leading-[1.68]">
                {SITE_CONFIG.capsule.lead}
              </p>
            </Reveal>

            <Reveal delay={240}>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <div
                  role="radiogroup"
                  aria-label="Kapsül salınım fazı"
                  className="inline-flex flex-wrap items-center gap-1.5"
                >
                  {SITE_CONFIG.capsule.profiles.map((prof) => {
                    const active = prof.id === capsuleProfile
                    return (
                      <button
                        key={prof.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => onSelectProfile(prof.id)}
                        className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors ${
                          active
                            ? 'border-transparent text-[#0B0D0E]'
                            : 'border-[#F2F1ED]/15 bg-[#0F1214]/80 text-[#F2F1ED]/74 hover:text-[#F2F1ED]'
                        }`}
                        style={active ? { backgroundColor: prof.accentHex } : undefined}
                      >
                        {prof.code} · {prof.label}
                      </button>
                    )
                  })}
                </div>
                <span className="text-[12.5px] text-[#F2F1ED]/52">{currentProfile.note}</span>
              </div>
            </Reveal>
          </div>

          <div className="relative mt-12 space-y-14">
            {SITE_CONFIG.capsule.beats.map((beat) => {
              const isRight = beat.align === 'right'
              return (
                <article
                  key={beat.code}
                  className="grid min-h-[82svh] grid-cols-12 items-center gap-8 pt-20 pb-10"
                >
                  <div
                    className={`clinical-panel col-span-5 rounded-2xl p-8 transition-colors duration-500 ${
                      isRight ? 'col-start-8' : 'col-start-1'
                    }`}
                    style={{ borderColor: `${currentProfile.accentHex}34` }}
                  >
                    <span
                      className="text-[12px] font-medium transition-colors duration-500"
                      style={{ color: currentProfile.accentHex }}
                    >
                      {beat.pose}
                    </span>

                    <h3 className="font-display mt-3 text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.08] font-normal text-[#F2F1ED]">
                      {beat.title}
                    </h3>
                    <p className="mt-2 text-[13.5px] text-[#F2F1ED]/56">{beat.subtitle}</p>
                    <p className="mt-4 text-[14.5px] leading-[1.68] text-[#F2F1ED]/76">
                      {beat.body}
                    </p>

                    <ul className="mt-5 space-y-2.5 border-t border-[#F2F1ED]/10 pt-5 text-[13.5px] text-[#F2F1ED]/78">
                      {beat.points.map((pt) => (
                        <li key={pt} className="flex items-start gap-2.5">
                          <span
                            aria-hidden="true"
                            className="mt-[8px] h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: currentProfile.accentHex }}
                          />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-6 flex items-baseline justify-between border-t border-[#F2F1ED]/10 pt-4">
                      <span className="text-[12px] text-[#F2F1ED]/50">{beat.metricLabel}</span>
                      <span className="font-mono-code text-xl font-medium text-[#F2F1ED]">
                        {beat.metricValue}
                      </span>
                    </div>
                  </div>
                </article>
              )
            })}

            {/* Masaüstü alt faz & kamera açısı seçicisi — beyaz sayfaya geçerken eriyerek kaybolur */}
            <div
              ref={capsuleDockRef}
              className="sticky bottom-6 z-30 flex justify-center gap-2.5 will-change-[opacity,transform,filter]"
            >
              <div
                role="group"
                aria-label="Kapsül salınım fazı seçici"
                className="inline-flex items-center gap-1 rounded-full border border-[#F2F1ED]/12 bg-[#0E1113]/88 p-1.5 backdrop-blur-md"
              >
                {SITE_CONFIG.capsule.profiles.map((prof) => {
                  const active = prof.id === capsuleProfile
                  return (
                    <button
                      key={`dock-${prof.id}`}
                      type="button"
                      onClick={() => onSelectProfile(prof.id)}
                      className={`cursor-pointer rounded-full px-4 py-1.5 text-[12.5px] font-medium transition-colors ${
                        active
                          ? 'text-[#0B0D0E]'
                          : 'text-[#F2F1ED]/70 hover:bg-[#F2F1ED]/8 hover:text-[#F2F1ED]'
                      }`}
                      style={active ? { backgroundColor: prof.accentHex } : undefined}
                    >
                      {prof.code} · {prof.band}
                    </button>
                  )
                })}
              </div>

              <div
                role="radiogroup"
                aria-label="3D kapsül kamera açısı"
                className="inline-flex items-center gap-1 rounded-full border border-[#F2F1ED]/12 bg-[#0E1113]/88 p-1.5 backdrop-blur-md"
              >
                {CAPSULE_CAMERA_PRESETS.map((cam) => {
                  const active = cameraPreset === cam.id
                  return (
                    <button
                      key={`cap-cam-${cam.id}`}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onSelectCameraPreset(cam.id)}
                      className={`cursor-pointer rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                        active
                          ? 'bg-[#F2F1ED] text-[#0B0D0E]'
                          : 'text-[#F2F1ED]/68 hover:bg-[#F2F1ED]/8 hover:text-[#F2F1ED]'
                      }`}
                    >
                      {cam.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
