import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { ORDER, onFrame } from '../engine/ticker'
import { OpticalGlassStage } from '../scene/OpticalGlassStage'
import { InkStage } from '../scene/InkStage'
import type { PureStudioState } from '../scene/OpticalGlassStage'

export interface OpticalStageHandle {
  fireSynapseBurst: () => void
  flingSynapse: (deltaX: number, deltaY: number) => void
  blastPhysicsAtNdc: (ndcX: number, ndcY: number) => void
  shakePhysics: () => void
  flingCapsule: (deltaX: number, deltaY: number) => void
}

interface OpticalStageCanvasProps {
  stateRef: React.RefObject<PureStudioState>
  onReady?: () => void
}

/**
 * %100 Saf Kod, Sıfır PNG/JPG WebGL2 Stüdyo Tuvali:
 * Prosedürel 3D Optik Cam Sinaps + 44-Cisimli Fizik Havuzu + 3D Cam-Titanyum Kapsül.
 * Tüm kareler yalnızca Tempus v1 tek RAF döngüsünden çizilir (AGENTS.md).
 */
export const OpticalStageCanvas = forwardRef<OpticalStageHandle, OpticalStageCanvasProps>(
  function OpticalStageCanvas({ stateRef, onReady }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const stageRef = useRef<OpticalGlassStage | InkStage | null>(null)
    const readyRef = useRef(onReady)

    useEffect(() => {
      readyRef.current = onReady
    }, [onReady])

    useImperativeHandle(ref, () => ({
      fireSynapseBurst() {
        stageRef.current?.fireSynapseBurst()
      },
      flingSynapse(deltaX, deltaY) {
        stageRef.current?.flingSynapse(deltaX, deltaY)
      },
      blastPhysicsAtNdc(ndcX, ndcY) {
        stageRef.current?.blastPhysicsAtNdc(ndcX, ndcY)
      },
      shakePhysics() {
        stageRef.current?.shakePhysics()
      },
      flingCapsule(deltaX, deltaY) {
        stageRef.current?.flingCapsule(deltaX, deltaY)
      },
    }))

    useEffect(() => {
      const canvas = canvasRef.current
      if (!canvas) return

      const stage = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' })
        ? new OpticalGlassStage(canvas)
        : new InkStage(canvas)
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
