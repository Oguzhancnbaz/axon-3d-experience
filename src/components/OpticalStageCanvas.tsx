import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { ORDER, onFrame } from '../engine/ticker'
import { OpticalGlassStage } from '../scene/OpticalGlassStage'
import type { CortexStageState, ProjectedHotspot } from '../scene/OpticalGlassStage'

export interface OpticalStageHandle {
  orbitBrain: (deltaX: number, deltaY: number) => void
  fireBrainShockAtNdc: (ndcX?: number, ndcY?: number) => void
  flingCapsule: (deltaX: number, deltaY: number) => void
}

interface OpticalStageCanvasProps {
  stateRef: React.RefObject<CortexStageState>
  onReady?: () => void
  onHotspots?: (pins: ReadonlyArray<ProjectedHotspot>) => void
}

/**
 * %100 Saf Kod, Sıfır Statik Görsel WebGL2 3D Tuvali:
 * 18.000 GPU GLSL Anatomik Beyin + 380 Akson Fiberi + 3D Anodize Titanyum & Cam Kapsül.
 * Tüm kareler yalnızca Tempus v1 tek RAF döngüsünden çizilir (AGENTS.md).
 */
export const OpticalStageCanvas = forwardRef<OpticalStageHandle, OpticalStageCanvasProps>(
  function OpticalStageCanvas({ stateRef, onReady, onHotspots }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const stageRef = useRef<OpticalGlassStage | null>(null)
    const readyRef = useRef(onReady)
    const hotspotsRef = useRef(onHotspots)

    useEffect(() => {
      readyRef.current = onReady
    }, [onReady])

    useEffect(() => {
      hotspotsRef.current = onHotspots
    }, [onHotspots])

    useImperativeHandle(ref, () => ({
      orbitBrain(deltaX, deltaY) {
        stageRef.current?.orbitBrain(deltaX, deltaY)
      },
      fireBrainShockAtNdc(ndcX, ndcY) {
        stageRef.current?.fireBrainShockAtNdc(ndcX, ndcY)
      },
      flingCapsule(deltaX, deltaY) {
        stageRef.current?.flingCapsule(deltaX, deltaY)
      },
    }))

    useEffect(() => {
      const canvas = canvasRef.current
      if (!canvas) return

      const stage = new OpticalGlassStage(canvas, (pins) => {
        hotspotsRef.current?.(pins)
      })
      stageRef.current = stage

      let offFrame: (() => void) | undefined
      let cancelled = false

      void stage.compile().then(() => {
        if (cancelled) return
        readyRef.current?.()
        offFrame = onFrame(({ time, deltaTime }) => {
          stage.render(time / 1000, deltaTime / 1000, stateRef.current)
        }, ORDER.render)
      })

      return () => {
        cancelled = true
        offFrame?.()
        stage.dispose()
        stageRef.current = null
      }
      // Tek mount/unmount yaşam döngüsü
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none block h-full w-full"
      />
    )
  },
)

export default OpticalStageCanvas
