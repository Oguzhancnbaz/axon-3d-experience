import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { ORDER, onFrame } from './ticker'

gsap.registerPlugin(ScrollTrigger)

export interface Motion {
  lenis: Lenis
  destroy: () => void
}

/**
 * Lenis + GSAP + ScrollTrigger'ı Tempus döngüsüne bağlar.
 * - Lenis `autoRaf: false`: kendi RAF'ını açmaz.
 * - GSAP'in dahili ticker'ı söndürülür; `gsap.updateRoot` Tempus'tan sürülür.
 * Çağıran taraf `destroy()` ile temizlemek zorundadır (React effect cleanup).
 */
export function createMotion(): Motion {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const lenis = new Lenis({
    autoRaf: false,
    anchors: true,
    smoothWheel: !reduced,
  })

  gsap.ticker.lagSmoothing(0)
  gsap.ticker.remove(gsap.updateRoot)

  const onScroll = () => ScrollTrigger.update()
  lenis.on('scroll', onScroll)

  const offScroll = onFrame(({ time }) => lenis.raf(time), ORDER.scroll)
  const offGsap = onFrame(({ time }) => gsap.updateRoot(time / 1000), ORDER.animation)

  return {
    lenis,
    destroy() {
      offScroll()
      offGsap()
      lenis.off('scroll', onScroll)
      lenis.destroy()
      gsap.ticker.add(gsap.updateRoot)
      ScrollTrigger.getAll().forEach((st) => st.kill())
    },
  }
}
