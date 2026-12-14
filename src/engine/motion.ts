import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { ORDER, onFrame } from './ticker'

gsap.registerPlugin(ScrollTrigger)
// iOS Safari adres çubuğu gizlenip açılırken gereksiz ScrollTrigger yenilemesini önle
ScrollTrigger.config({ ignoreMobileResize: true })

export interface Motion {
  lenis: Lenis
  destroy: () => void
}

/**
 * Lenis + GSAP + ScrollTrigger'ı Tempus v1 tek RAF döngüsüne bağlar.
 * Windows MinAnimate=0 gibi sistem ayarlarının canlı demoyu dondurmaması için
 * smoothWheel varsayılan aktiftir; kullanıcı UI'daki MOTION anahtarıyla kapatabilir.
 */
export function createMotion(): Motion {
  const lenis = new Lenis({
    autoRaf: false,
    anchors: true,
    smoothWheel: true,
    wheelMultiplier: 0.56,
    touchMultiplier: 0.85,
    lerp: 0.068,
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
