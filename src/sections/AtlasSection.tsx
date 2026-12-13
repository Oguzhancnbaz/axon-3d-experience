import { NeuralOscilloscope } from '../components/NeuralOscilloscope'
import { SITE_CONFIG } from '../content/projectConfig'
import type { StageCameraPreset } from '../scene/OpticalGlassStage'

const ATLAS_CAMERA_PRESETS: ReadonlyArray<{ id: StageCameraPreset; label: string }> = [
  { id: 'editorial', label: 'Klinik' },
  { id: 'macro', label: 'Makro' },
  { id: 'dorsal', label: 'Üst kesit' },
]

interface AtlasSectionProps {
  atlasSecRef: React.RefObject<HTMLElement | null>
  atlasUiRef: React.RefObject<HTMLDivElement | null>
  activeRegion: number
  cameraPreset: StageCameraPreset
  motionEnabled: boolean
  onSelectRegion: (idx: number) => void
  onSelectCameraPreset: (preset: StageCameraPreset) => void
  onBrainDown: (e: React.PointerEvent<HTMLElement>) => void
  onBrainMove: (e: React.PointerEvent<HTMLElement>) => void
  onBrainUp: () => void
}

/**
 * Perde 2 · Kortikal Etki Alanları
 * - Mobilde üst 42svh alan tamamen 3D beyin için boş bırakılır (başlık asla beyne çarpmaz).
 * - Mobilde 5 bölge sarılan (flex-wrap) yalın düğmelerle gösterilir — hiçbiri kesilmez.
 * - Yapay oyun metrikleri yerine gerçek etken madde, etki yolağı ve Tmax verileri yer alır.
 */
export function AtlasSection({
  atlasSecRef,
  atlasUiRef,
  activeRegion,
  cameraPreset,
  motionEnabled,
  onSelectRegion,
  onSelectCameraPreset,
  onBrainDown,
  onBrainMove,
  onBrainUp,
}: AtlasSectionProps) {
  const currentRegion = SITE_CONFIG.atlas.regions[activeRegion]

  return (
    <section
      id="atlas"
      ref={atlasSecRef}
      onPointerDown={onBrainDown}
      onPointerMove={onBrainMove}
      onPointerUp={onBrainUp}
      onPointerLeave={onBrainUp}
      className="c-fg relative cursor-grab select-none px-5 pt-[42svh] pb-16 active:cursor-grabbing sm:px-10 lg:min-h-[160svh] lg:py-0"
    >
      <div
        ref={atlasUiRef}
        className="flex flex-col justify-between gap-5 will-change-[opacity,transform,filter] lg:sticky lg:top-0 lg:h-svh lg:pt-22 lg:pb-8"
      >
        {/* Masaüstü üst başlık (mobilde beyin altındaki düzenli akışta yer alır) */}
        <div className="pointer-events-none mx-auto hidden w-full max-w-[1320px] items-end justify-between gap-8 lg:flex">
          <div>
            <p className="text-[13px] font-medium text-[#89B8A0]">
              {SITE_CONFIG.atlas.indexTag}
            </p>
            <h2 className="font-display mt-2 max-w-xl text-[clamp(1.85rem,2.6vw,2.55rem)] leading-[1.08] font-normal">
              {SITE_CONFIG.atlas.title}
            </h2>
          </div>
          <p className="c-muted max-w-xs text-right text-[13px] leading-relaxed">
            {SITE_CONFIG.atlas.hint}
          </p>
        </div>

        {/* Mobil başlık + kesilmeden tamamı görünen 5 bölge seçicisi */}
        <div className="mx-auto w-full max-w-[1320px] lg:hidden">
          <p className="text-[12.5px] font-medium text-[#89B8A0]">
            {SITE_CONFIG.atlas.indexTag}
          </p>
          <h2 className="font-display mt-1.5 text-[clamp(1.75rem,7vw,2.35rem)] leading-[1.08] font-normal">
            {SITE_CONFIG.atlas.title}
          </h2>

          <div
            role="tablist"
            aria-label="Kortikal bölgeler"
            className="mt-4 flex flex-wrap gap-1.5"
          >
            {SITE_CONFIG.atlas.regions.map((r, idx) => {
              const active = idx === activeRegion
              return (
                <button
                  key={`mob-${r.code}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectRegion(idx)}
                  className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors ${
                    active
                      ? 'border-transparent text-[#0B0D0E]'
                      : 'border-[#F2F1ED]/14 bg-[#0F1214]/85 text-[#F2F1ED]/74 hover:text-[#F2F1ED]'
                  }`}
                  style={active ? { backgroundColor: r.accentHex } : undefined}
                >
                  {r.shortLabel}
                </button>
              )
            })}
          </div>

          <div
            role="radiogroup"
            aria-label="3D kamera açısı"
            className="mt-2.5 inline-flex items-center gap-1 rounded-full border border-[#F2F1ED]/12 bg-[#0E1113]/85 p-1"
          >
            {ATLAS_CAMERA_PRESETS.map((cam) => {
              const active = cameraPreset === cam.id
              return (
                <button
                  key={`mob-cam-${cam.id}`}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onSelectCameraPreset(cam.id)}
                  className={`cursor-pointer rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors ${
                    active
                      ? 'bg-[#F2F1ED] text-[#0B0D0E]'
                      : 'text-[#F2F1ED]/65 hover:text-[#F2F1ED]'
                  }`}
                >
                  {cam.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Orta Alan: Sol 3D Beyin + Sağ Klinik Farmakoloji Kartı */}
        <div className="mx-auto grid w-full max-w-[1320px] items-center gap-6 lg:grid-cols-12">
          <div className="hidden lg:col-span-7 lg:block" aria-hidden="true" />

          <aside
            className="clinical-panel rounded-2xl p-5 sm:p-6 lg:col-span-5"
            style={{ borderColor: `${currentRegion.accentHex}34` }}
          >
            <div key={currentRegion.code} className="optic-swap">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span
                  className="font-mono-code text-[11px]"
                  style={{ color: currentRegion.accentHex }}
                >
                  {currentRegion.code} / 05 · {currentRegion.bandLabel}
                </span>
                <span className="text-[12px] text-[#F2F1ED]/52">
                  {currentRegion.lobeTag}
                </span>
              </div>

              <h3 className="font-display mt-3 text-[26px] leading-[1.1] font-normal text-[#F2F1ED] sm:text-[30px]">
                {currentRegion.name}
              </h3>

              <p className="mt-3 text-[14px] leading-[1.65] text-[#F2F1ED]/74">
                {currentRegion.summary}
              </p>
            </div>

            {/* İnce elektrofizyolojik bant göstergesi (yapay koherans skoru olmadan) */}
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                <span className="text-[#F2F1ED]/48">Elektrofizyolojik bant</span>
                <span
                  className="font-mono-code text-[11px]"
                  style={{ color: currentRegion.accentHex }}
                >
                  {currentRegion.bandLabel}
                </span>
              </div>
              <NeuralOscilloscope
                frequencyHz={currentRegion.frequencyHz}
                stimulusRate={1}
                accentHex={currentRegion.accentHex}
                motionEnabled={motionEnabled}
              />
            </div>

            {/* 3 Gerçek Farmakoloji Verisi */}
            <div className="mt-4 grid grid-cols-1 gap-3 border-y border-[#F2F1ED]/10 py-4 sm:grid-cols-3">
              {currentRegion.metrics.map((m) => (
                <div key={m.label} className="flex items-baseline justify-between sm:block">
                  <div className="text-[11px] text-[#F2F1ED]/48">{m.label}</div>
                  <div className="mt-0.5 text-[13.5px] font-medium text-[#F2F1ED] sm:mt-1">
                    {m.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onSelectRegion(activeRegion - 1)}
                className="cursor-pointer rounded-full border border-[#F2F1ED]/15 px-4 py-2 text-[12.5px] text-[#F2F1ED]/75 transition-colors hover:border-[#F2F1ED]/40 hover:text-[#F2F1ED]"
              >
                Önceki bölge
              </button>
              <button
                type="button"
                onClick={() => onSelectRegion(activeRegion + 1)}
                className="cursor-pointer rounded-full px-4 py-2 text-[12.5px] font-medium text-[#0B0D0E] transition-opacity hover:opacity-90"
                style={{ backgroundColor: currentRegion.accentHex }}
              >
                Sonraki bölge
              </button>
            </div>
          </aside>
        </div>

        {/* Masaüstü Alt Bölge Seçici Çubuğu */}
        <div className="mx-auto hidden w-full max-w-[1320px] items-center justify-between gap-4 lg:flex">
          <div
            role="tablist"
            aria-label="3D beyin bölgeleri"
            className="inline-flex items-center gap-1 rounded-full border border-[#F2F1ED]/11 bg-[#0E1113]/85 p-1.5 backdrop-blur-md"
          >
            {SITE_CONFIG.atlas.regions.map((r, idx) => {
              const active = idx === activeRegion
              return (
                <button
                  key={r.code}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectRegion(idx)}
                  className={`cursor-pointer rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors ${
                    active
                      ? 'text-[#0B0D0E]'
                      : 'text-[#F2F1ED]/68 hover:bg-[#F2F1ED]/8 hover:text-[#F2F1ED]'
                  }`}
                  style={active ? { backgroundColor: r.accentHex } : undefined}
                >
                  {r.shortLabel}
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-3">
            <div
              role="radiogroup"
              aria-label="3D beyin kamera açısı"
              className="inline-flex items-center gap-1 rounded-full border border-[#F2F1ED]/11 bg-[#0E1113]/85 p-1 backdrop-blur-md"
            >
              {ATLAS_CAMERA_PRESETS.map((cam) => {
                const active = cameraPreset === cam.id
                return (
                  <button
                    key={cam.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onSelectCameraPreset(cam.id)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-[#F2F1ED] text-[#0B0D0E]'
                        : 'text-[#F2F1ED]/65 hover:bg-[#F2F1ED]/8 hover:text-[#F2F1ED]'
                    }`}
                  >
                    {cam.label}
                  </button>
                )
              })}
            </div>
            <span className="font-mono-code text-[11px] text-[#F2F1ED]/38">1–5 · C</span>
          </div>
        </div>
      </div>
    </section>
  )
}
