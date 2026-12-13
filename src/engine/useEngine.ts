import { useEffect } from 'react'
import { createMotion } from './motion'
import type { Motion } from './motion'

/** Uygulama kökünde BİR kez çağrılır: Lenis + GSAP + ScrollTrigger'ı Tempus'a bağlar. */
export function useEngine(onReady?: (motion: Motion) => void) {
  useEffect(() => {
    const motion = createMotion()
    onReady?.(motion)
    return () => motion.destroy()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnızca mount/unmount
  }, [])
}
