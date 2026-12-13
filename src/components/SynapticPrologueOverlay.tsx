import { useEffect, useRef } from 'react'
import { ORDER, onFrame } from '../engine/ticker'
import type { PrologueCameraMode } from '../scene/synapticPrologueRig'

export type PrologueMode = 'active' | 'done'

const PROLOGUE_CAM_LABELS: Record<PrologueCameraMode, string> = {
  fps: 'Birinci şahıs',
  wide: 'Geniş lens',
  orbit: 'Yörünge',
}

interface SynapticPrologueOverlayProps {
  ready: boolean
  mode: PrologueMode
  cameraMode: PrologueCameraMode
  progressRef: React.RefObject<number>
  onNudgeWalk: (delta: number) => void
  onSetHoldWalk: (dir: -1 | 0 | 1) => void
  onCycleCamera: () => void
  onSkip: () => void
}

/**
 * Birinci şahıs (FPS) beyin dokusu yürüyüşü arayüz katmanı:
 * - Otomatik hızlı atlama YOK: fare tekerleği, W/S (↑/↓), dokunmatik kaydırma veya
 *   "Basılı tutarak ilerle" ile her adım tamamen kullanıcının kontrolündedir.
 * - Merkez görüş alanı tamamen 3D beyin dokusuna açık bırakılır.
 */
export function SynapticPrologueOverlay({
  ready,
  mode,
  cameraMode,
  progressRef,
  onNudgeWalk,
  onSetHoldWalk,
  onCycleCamera,
  onSkip,
}: SynapticPrologueOverlayProps) {
  const zoneTextRef = useRef<HTMLSpanElement>(null)
  const pctTextRef = useRef<HTMLSpanElement>(null)
  const progressBarRef = useRef<HTMLDivElement>(null)
  const introPromptRef = useRef<HTMLDivElement>(null)
  const midCaptionRef = useRef<HTMLDivElement>(null)
  const midCaptionTextRef = useRef<HTMLParagraphElement>(null)
  const topBarRef = useRef<HTMLDivElement>(null)
  const bottomBarRef = useRef<HTMLDivElement>(null)

  // Kullanıcı kontrollü ileri/geri yürüme dinleyicileri: Tekerlek + W/S/↑/↓ + Dokunmatik kaydırma
  useEffect(() => {
    if (mode === 'done' || !ready) return

    const keysHeld = new Set<string>()
    const syncKeys = () => {
      const forward =
        keysHeld.has('w') ||
        keysHeld.has('W') ||
        keysHeld.has('ArrowUp') ||
        keysHeld.has('ArrowDown') ||
        keysHeld.has(' ')
      const backward = keysHeld.has('s') || keysHeld.has('S')
      if (forward && !backward) onSetHoldWalk(1)
      else if (backward && !forward) onSetHoldWalk(-1)
      else onSetHoldWalk(0)
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onSkip()
        return
      }
      if (e.key === 'c' || e.key === 'C') {
        e.preventDefault()
        onCycleCamera()
        return
      }
      if (
        e.key === 'w' ||
        e.key === 'W' ||
        e.key === 's' ||
        e.key === 'S' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === ' '
      ) {
        e.preventDefault()
        keysHeld.add(e.key)
        syncKeys()
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      if (keysHeld.delete(e.key)) {
        syncKeys()
      }
    }

    // Ağırlaştırılmış tekerlek adımı: uzun 4-perdeli yürüyüşte her katmanı ve kademeli yüklenmeyi hissettirir
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const clamped = Math.max(-75, Math.min(75, e.deltaY))
      onNudgeWalk(clamped * 0.00024)
    }

    let touchStartY = 0
    const onTouchStart = (e: TouchEvent) => {
      touchStartY = e.touches[0]?.clientY ?? 0
    }
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY ?? touchStartY
      const dy = touchStartY - y
      touchStartY = y
      if (Math.abs(dy) > 0.5) {
        const clamped = Math.max(-45, Math.min(45, dy))
        onNudgeWalk(clamped * 0.00095)
      }
    }

    const onBlur = () => {
      keysHeld.clear()
      onSetHoldWalk(0)
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('wheel', onWheel, { passive: false, capture: true })
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    window.addEventListener('blur', onBlur)
    return () => {
      keysHeld.clear()
      onSetHoldWalk(0)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('wheel', onWheel, { capture: true })
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('blur', onBlur)
    }
  }, [mode, ready, onNudgeWalk, onSetHoldWalk, onCycleCamera, onSkip])

  // Sıfır React re-render ile canlı anatomik bölge etiketi, ince ilerleme çizgisi ve fısıltı altyazıları
  useEffect(() => {
    if (mode === 'done') return
    let lastZone = ''
    let lastPct = ''
    let lastCaption = ''

    const off = onFrame(() => {
      const p = progressRef.current

      let zone = 'I · Sinaptik aralık · 20 nm'
      if (p >= 0.76) zone = 'IV · Kortikal ağ bütünlüğü'
      else if (p >= 0.51) zone = 'III · Piramidal nöronlar · Korteks'
      else if (p >= 0.36) zone = 'II → III · Kan-beyin bariyeri geçidi'
      else if (p >= 0.18) zone = 'II · Sitikolin ve lipozom taşıyıcılar'

      if (zoneTextRef.current && zone !== lastZone) {
        lastZone = zone
        zoneTextRef.current.textContent = zone
      }

      const pctStr = `${Math.round(p * 100)}%`
      if (pctTextRef.current && pctStr !== lastPct) {
        lastPct = pctStr
        pctTextRef.current.textContent = pctStr
      }

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${p.toFixed(3)})`
      }

      // Başlangıç yazısı kullanıcı yürümeye başlayınca (p: 0.02..0.13) yumuşakça çekilir
      if (introPromptRef.current) {
        const introAlpha = Math.max(0, 1 - Math.max(0, p - 0.02) / 0.11)
        introPromptRef.current.style.opacity = introAlpha.toFixed(3)
        introPromptRef.current.style.transform = `translate3d(0, ${((1 - introAlpha) * 14).toFixed(1)}px, 0)`
      }

      // 4 perdeli sinematik mikro-belgesel anlatısı: Sinaps -> Sitikolin -> Kan-Beyin Bariyeri -> Korteks -> Bütünlük
      if (midCaptionRef.current && midCaptionTextRef.current) {
        let cap = ''
        let alpha = 0
        if (p > 0.18 && p < 0.35) {
          cap = 'Sitikolin molekülleri ve fosfolipid lipozomlar sinaptik hedefe taşınır.'
          alpha = Math.min(1, (p - 0.18) / 0.04) * Math.min(1, (0.35 - p) / 0.04)
        } else if (p > 0.36 && p < 0.51) {
          cap = 'Kan-beyin bariyeri seçici olarak açılıyor — kortikal dokuya giriş.'
          alpha = Math.min(1, (p - 0.36) / 0.035) * Math.min(1, (0.51 - p) / 0.04)
        } else if (p > 0.54 && p < 0.74) {
          cap = 'Piramidal nöronlar arasındaki zayıflayan yollar yeniden örülür.'
          alpha = Math.min(1, (p - 0.54) / 0.05) * Math.min(1, (0.74 - p) / 0.05)
        } else if (p > 0.78 && p < 0.95) {
          cap = 'Prefrontal ve hipokampal devreler tek bir ağda birleşir.'
          alpha = Math.min(1, (p - 0.78) / 0.05) * Math.min(1, (0.95 - p) / 0.05)
        }
        if (cap && cap !== lastCaption) {
          lastCaption = cap
          midCaptionTextRef.current.textContent = cap
        }
        midCaptionRef.current.style.opacity = alpha.toFixed(3)
        midCaptionRef.current.style.transform = `translate3d(0, ${((1 - alpha) * 8).toFixed(1)}px, 0)`
      }

      // Hero'ya çıkarken sinema barları pürüzsüzce açılır
      const barScale = p < 0.8 ? 1 : Math.max(0, 1 - (p - 0.8) / 0.2)
      if (topBarRef.current) {
        topBarRef.current.style.transform = `scaleY(${barScale.toFixed(3)})`
      }
      if (bottomBarRef.current) {
        bottomBarRef.current.style.transform = `scaleY(${barScale.toFixed(3)})`
      }
    }, ORDER.animation)

    return () => off()
  }, [mode, progressRef])

  if (mode === 'done') return null

  return (
    <div
      aria-label="Birinci şahıs kortikal doku yürüyüşü"
      className="fixed inset-0 z-50 flex touch-none flex-col justify-between select-none"
    >
      {/* Shader ve 3D sahne hazırlanırken temiz kademeli yüklenme ekranı */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#080A0B] transition-opacity duration-700 ${
          ready ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <span className="text-[12px] font-medium tracking-[0.26em] text-[#F2F1ED]/80">
          AXON LABORATORIES
        </span>
        <div className="h-[1.5px] w-40 overflow-hidden rounded-full bg-[#F2F1ED]/12">
          <div className="h-full w-full origin-left animate-pulse bg-[#89B8A0]/80" />
        </div>
        <span className="font-mono-code text-[10.5px] tracking-[0.12em] text-[#F2F1ED]/42">
          Kortikal ve moleküler sahne derleniyor
        </span>
      </div>

      {/* Üst sinema çerçevesi */}
      <div
        ref={topBarRef}
        aria-hidden="true"
        className="pointer-events-none h-4 w-full origin-top bg-[#060809] sm:h-6"
      />

      {/* Sade üst çubuk: Marka + canlı anatomik derinlik + Girişi geç */}
      <div
        className={`relative z-10 mx-auto flex w-full max-w-[1320px] items-center justify-between px-5 pt-3 transition-opacity duration-500 sm:px-10 ${
          ready ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="flex items-center gap-4">
          <span className="text-[13px] font-semibold tracking-[0.22em] text-[#F2F1ED]">
            AXON
          </span>
          <span
            ref={zoneTextRef}
            className="text-[12px] text-[#89B8A0]"
          >
            Sinaptik aralık · 20 nm
          </span>
          <span
            ref={pctTextRef}
            className="font-mono-code hidden text-[11px] text-[#F2F1ED]/42 sm:inline"
          >
            0%
          </span>
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          <button
            type="button"
            onClick={onCycleCamera}
            aria-label={`Kamera açısını değiştir: ${PROLOGUE_CAM_LABELS[cameraMode]}`}
            className="pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#F2F1ED]/16 bg-[#0B0D0E]/74 px-3.5 py-1 text-[11.5px] text-[#F2F1ED]/84 backdrop-blur-md transition-colors hover:border-[#89B8A0]/70 hover:text-[#F2F1ED]"
          >
            <span>{PROLOGUE_CAM_LABELS[cameraMode]}</span>
            <span className="font-mono-code hidden text-[10px] text-[#F2F1ED]/45 sm:inline">C</span>
          </button>

          <button
            type="button"
            onClick={onSkip}
            className="pointer-events-auto cursor-pointer border-b border-transparent py-1 text-[13px] text-[#F2F1ED]/72 transition-colors hover:border-[#F2F1ED]/50 hover:text-[#F2F1ED]"
          >
            Girişi geç
          </button>
        </div>
      </div>

      {/* Orta alan %100 engelsiz — kullanıcı beyin dokusunun içinde tamamen özgür bakınır */}
      <div className="pointer-events-none relative flex flex-1 items-end justify-center px-6 pb-4">
        <div
          ref={midCaptionRef}
          aria-hidden="true"
          className="rounded-full bg-[#080A0B]/62 px-5 py-2 text-center opacity-0 backdrop-blur-md will-change-transform"
        >
          <p
            ref={midCaptionTextRef}
            className="font-display text-[15px] text-[#F2F1ED]/90 sm:text-[18px]"
          >
            Kortikal doku — kıvrımlar boyunca kılcal sinaptik ağ.
          </p>
        </div>
      </div>

      {/* Alt yönlendirme ve kullanıcı kontrollü basılı-tutma yürüyüş düğmesi */}
      <div
        className={`relative z-10 mx-auto flex w-full max-w-[740px] flex-col items-center px-6 pb-4 text-center transition-opacity duration-500 ${
          ready ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div ref={introPromptRef} className="mb-4 will-change-transform">
          <h2 className="font-display text-[clamp(1.5rem,3.1vw,2.35rem)] leading-[1.1] font-normal text-[#F2F1ED]">
            İki nöron arasındaki yirmi nanometrelik sinaptik aralık.
          </h2>
          <p className="mt-2.5 hidden text-[12.5px] text-[#F2F1ED]/55 sm:block">
            İlerlemek için kaydırın veya W / ↑ tuşuna basılı tutun · C ile bakış açısını değiştirin
          </p>
          <p className="mt-2.5 text-[12.5px] text-[#F2F1ED]/55 sm:hidden">
            İlerlemek için yukarı kaydırın veya aşağıdaki düğmeye basılı tutun
          </p>
        </div>

        {/* Basılı tuttukça yürüyen, bırakınca anında duran kontrol (otomatik atlama YOK!) */}
        <button
          type="button"
          onPointerDown={() => onSetHoldWalk(1)}
          onPointerUp={() => onSetHoldWalk(0)}
          onPointerLeave={() => onSetHoldWalk(0)}
          onPointerCancel={() => onSetHoldWalk(0)}
          className="pointer-events-auto cursor-pointer rounded-full border border-[#F2F1ED]/22 bg-[#0B0D0E]/75 px-6 py-2.5 text-[13px] font-medium text-[#F2F1ED] backdrop-blur-md transition-colors hover:border-[#89B8A0] hover:bg-[#131817] active:bg-[#F2F1ED] active:text-[#0B0D0E]"
        >
          Basılı tutarak ilerle
        </button>

        {/* 4 perdeli ince yürüyüş ilerleme çizgisi */}
        <div className="mt-4 w-full max-w-[300px]">
          <div className="relative h-[1.5px] w-full overflow-hidden rounded-full bg-[#F2F1ED]/12">
            <div
              ref={progressBarRef}
              className="h-full w-full origin-left bg-[#89B8A0]"
              style={{ transform: 'scaleX(0)' }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[10px] tracking-[0.04em] text-[#F2F1ED]/38">
            <span>Sinaps</span>
            <span>Molekül</span>
            <span>Korteks</span>
            <span>Bütünlük</span>
          </div>
        </div>
      </div>

      {/* Alt sinema çerçevesi */}
      <div
        ref={bottomBarRef}
        aria-hidden="true"
        className="pointer-events-none h-4 w-full origin-bottom bg-[#060809] sm:h-6"
      />
    </div>
  )
}
