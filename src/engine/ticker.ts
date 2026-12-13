import Tempus from 'tempus'
import type { TempusCallback } from 'tempus'

/**
 * Projedeki TEK requestAnimationFrame döngüsü (Tempus v1).
 * Lenis, GSAP ve WebGL render'ı yalnızca buraya abone olur.
 * `time` ve `deltaTime` milisaniyedir.
 *
 * Sıra (order): düşük olan önce çalışır.
 */
export const ORDER = {
  scroll: -1,
  animation: 0,
  render: 1,
} as const

export type FrameState = Parameters<TempusCallback>[0]

export function onFrame(callback: TempusCallback, order: number = ORDER.animation): () => void {
  return Tempus.add(callback, { order }) ?? (() => {})
}
