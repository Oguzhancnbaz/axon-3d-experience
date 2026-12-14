import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { ORDER, onFrame } from '../engine/ticker'
import { OpticalGlassStage } from '../scene/OpticalGlassStage'
import type {
  CortexStageState,
  ProjectedHotspot,
  StagePerfSnapshot,
} from '../scene/OpticalGlassStage'

export interface OpticalStageHandle {
  orbitBrain: (deltaX: number, deltaY: number) => void
  flingCapsule: (deltaX: number, deltaY: number) => void
  snapLoopToHero: () => void
  snapToState: (state: CortexStageState) => void
  getPerfSnapshot: () => StagePerfSnapshot | null
}

declare global {
  interface Window {
    __AXON_GET_PERF__?: () => StagePerfSnapshot | null
  }
}

interface OpticalStageCanvasProps {
  stateRef: React.RefObject<CortexStageState>
  onReady?: () => void
  onHotspots?: (pins: ReadonlyArray<ProjectedHotspot>) => void
}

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
      flingCapsule(deltaX, deltaY) {
        stageRef.current?.flingCapsule(deltaX, deltaY)
      },
      snapLoopToHero() {
        stageRef.current?.snapLoopToHero()
      },
      snapToState(state) {
        stageRef.current?.snapToState(state)
      },
      getPerfSnapshot() {
        return stageRef.current?.getPerfSnapshot() ?? null
      },
    }))

    useEffect(() => {
      const canvas = canvasRef.current
      if (!canvas) return

      const stage = new OpticalGlassStage(canvas, (pins) => {
        hotspotsRef.current?.(pins)
      })
      stageRef.current = stage
      window.__AXON_GET_PERF__ = () => stageRef.current?.getPerfSnapshot() ?? null

      let offFrame: (() => void) | undefined
      let cancelled = false

      void stage.compile().then(() => {
        if (cancelled) return
        // Yükleme perdesi kalkmadan önce ilk kareyi doğrudan çiz -> açılışta 1 karelik siyah ekran SIFIR!
        stage.render(performance.now() / 1000, 0.016, stateRef.current)
        readyRef.current?.()
        offFrame = onFrame(({ time, deltaTime }) => {
          stage.render(time / 1000, deltaTime / 1000, stateRef.current)
        }, ORDER.render)
      })

      return () => {
        cancelled = true
        delete window.__AXON_GET_PERF__
        offFrame?.()
        stage.dispose()
        stageRef.current = null
      }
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
