import { useEffect, useRef } from 'react'

interface ClinicalFormulaModalProps {
  open: boolean
  onClose: () => void
}

const COMPOUNDS = [
  {
    code: '01',
    name: 'Sitikolin (CDP-Kolin)',
    dose: '250 mg',
    phase: 'Faz I · 45 dk',
    target: 'Prefrontal korteks · Asetilkolin sentezi',
    accent: '#89B8A0',
    standard: 'USP kalite · HPLC doğrulamalı',
    desc: 'Kan-beyin bariyerini geçerek hücre zarındaki fosfatidilkolin onarımını ve odaklanma için temel nörotransmitter sentezini destekler.',
  },
  {
    code: '02',
    name: 'Hericium erinaceus ekstresi',
    dose: '300 mg',
    phase: 'Faz II · 6 saat',
    target: 'Hipokampus · NGF ve BDNF yolakları',
    accent: '#D4AE74',
    standard: '%30 polisakkarit · Çift ekstraksiyon',
    desc: 'Standardize fruktifikasyon gövdesi ekstresi, sinaptik esneklik ve uzun süreli bellek konsolidasyonu süreçlerini destekler.',
  },
  {
    code: '03',
    name: 'L-Teanin',
    dose: '200 mg',
    phase: 'Faz I + II · Denge',
    target: 'Limbik devre · Alfa dalga modülasyonu',
    accent: '#7AA8A6',
    standard: 'Saf L-izomer · Enzimatik üretim',
    desc: 'Uyku hali yaratmadan stres kaynaklı aşırı uyarılmayı yumuşatır; sakin ve sürdürülebilir dikkat penceresi sağlar.',
  },
  {
    code: '04',
    name: 'Fosfatidilserin',
    dose: '100 mg',
    phase: 'Faz II · Koruma',
    target: 'Nöron zarı · Reseptör iletim bütünlüğü',
    accent: '#A6A3BA',
    standard: 'Ayçiçeği lesitini · Soya içermez',
    desc: 'Sinaptik zar akışkanlığını destekleyerek uzun süreli zihinsel görevlerde bilişsel dayanıklılığı korur.',
  },
] as const

/**
 * Bağımsız Laboratuvar Analiz Sertifikası (COA) ve Formülasyon Dosyası Çekmecesi.
 */
export function ClinicalFormulaModal({ open, onClose }: ClinicalFormulaModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const prevFocus = document.activeElement as HTMLElement | null
    closeBtnRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      prevFocus?.focus?.()
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="coa-modal-title"
      data-lenis-prevent
      onWheel={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-end bg-black/72 p-3 backdrop-blur-md sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        data-lenis-prevent
        className="no-scrollbar relative flex h-full max-h-[94svh] w-full max-w-2xl flex-col overflow-y-auto overscroll-contain rounded-2xl border border-[#F2F1ED]/12 bg-[#0E1113] p-6 text-[#F2F1ED] shadow-2xl sm:p-8"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#F2F1ED]/10 pb-5">
          <div>
            <p className="font-mono-code text-[11px] text-[#89B8A0]">
              Lot AX26-04 · ISO 17025 &amp; GMP Onaylı
            </p>
            <h2 id="coa-modal-title" className="font-display mt-2 text-2xl font-normal sm:text-3xl">
              AXON-01 Bileşen ve Analiz Sertifikası
            </h2>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Analiz sertifikası penceresini kapat"
            className="shrink-0 cursor-pointer rounded-full border border-[#F2F1ED]/16 px-4 py-1.5 text-[13px] text-[#F2F1ED]/78 transition-colors hover:border-[#F2F1ED]/45 hover:text-[#F2F1ED] focus-visible:ring-2 focus-visible:ring-[#89B8A0] focus-visible:outline-none"
          >
            Kapat
          </button>
        </div>

        {/* Çift Fazlı Plazma Salınım Kinetiği */}
        <div className="mt-6 rounded-xl border border-[#F2F1ED]/10 bg-[#F2F1ED]/[0.025] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#F2F1ED]/75">
              6 saatlik plazma biyoyararlanım profili
            </span>
            <div className="flex items-center gap-4 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-[#89B8A0]">
                <span className="h-2 w-2 rounded-full bg-[#89B8A0]" />
                AXON-01 çift fazlı
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#F2F1ED]/45">
                <span className="h-0.5 w-3 bg-[#F2F1ED]/35" />
                Kafeinli standart uyarıcı
              </span>
            </div>
          </div>

          <svg
            viewBox="0 0 520 135"
            className="mt-4 h-32 w-full overflow-visible"
            role="img"
            aria-label="AXON-01 altı saatlik çift fazlı plazma salınım eğrisi"
          >
            <line x1="0" y1="112" x2="520" y2="112" stroke="rgba(242,241,237,0.12)" strokeWidth="1" />
            <line
              x1="0"
              y1="38"
              x2="520"
              y2="38"
              stroke="rgba(137,184,160,0.22)"
              strokeDasharray="3 5"
              strokeWidth="1"
            />
            <path
              d="M 8 110 C 38 105, 56 14, 86 18 C 118 22, 145 104, 210 108 C 290 111, 410 111, 512 111"
              fill="none"
              stroke="rgba(242,241,237,0.28)"
              strokeWidth="1.6"
              strokeDasharray="4 4"
            />
            <defs>
              <linearGradient id="axonCurveFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#89B8A0" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#89B8A0" stopOpacity="0.0" />
              </linearGradient>
            </defs>
            <path
              d="M 8 110 C 36 96, 62 38, 108 36 C 200 32, 360 34, 448 46 C 482 51, 500 68, 512 82 L 512 112 L 8 112 Z"
              fill="url(#axonCurveFill)"
            />
            <path
              d="M 8 110 C 36 96, 62 38, 108 36 C 200 32, 360 34, 448 46 C 482 51, 500 68, 512 82"
              fill="none"
              stroke="#89B8A0"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <circle cx="108" cy="36" r="3.8" fill="#89B8A0" />
            <circle cx="448" cy="46" r="3.8" fill="#D4AE74" />
            <text x="8" y="128" fill="rgba(242,241,237,0.45)" fontSize="10" fontFamily="IBM Plex Mono, monospace">
              0 dk
            </text>
            <text x="86" y="128" fill="#89B8A0" fontSize="10" fontFamily="IBM Plex Mono, monospace">
              45 dk · Faz I
            </text>
            <text x="245" y="128" fill="rgba(242,241,237,0.45)" fontSize="10" fontFamily="IBM Plex Mono, monospace">
              3 sa · Dengeli plato
            </text>
            <text x="458" y="128" fill="#D4AE74" fontSize="10" fontFamily="IBM Plex Mono, monospace">
              6 saat
            </text>
          </svg>
        </div>

        {/* 4 Aktif Bileşen Tablosu */}
        <div className="mt-6 space-y-3">
          {COMPOUNDS.map((c) => (
            <div
              key={c.code}
              className="rounded-xl border border-[#F2F1ED]/10 bg-[#F2F1ED]/[0.02] p-4 transition-colors hover:border-[#F2F1ED]/20"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-code text-[11px] text-[#F2F1ED]/40">{c.code}</span>
                  <h3 className="font-display text-lg font-normal text-[#F2F1ED]">{c.name}</h3>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono-code text-[11px] text-[#F2F1ED]/55">{c.phase}</span>
                  <span
                    className="font-mono-code text-sm font-medium"
                    style={{ color: c.accent }}
                  >
                    {c.dose}
                  </span>
                </div>
              </div>
              <p className="mt-1 text-[12px] text-[#F2F1ED]/50">
                {c.target} · {c.standard}
              </p>
              <p className="mt-2 text-[13.5px] leading-relaxed text-[#F2F1ED]/74">{c.desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#F2F1ED]/10 pt-4 text-[12px] text-[#F2F1ED]/52">
          <span>Günlük porsiyon: 2 bitkisel kapsül (850 mg aktif kompleks)</span>
          <span className="font-mono-code text-[#89B8A0]">Ağır metal &lt; 0.01 ppm</span>
        </div>
      </div>
    </div>
  )
}
