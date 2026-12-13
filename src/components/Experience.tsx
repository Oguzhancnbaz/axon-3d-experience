import { useEffect, useRef } from 'react'
import { AmbientLight, DirectionalLight, Mesh, MeshStandardMaterial, TorusKnotGeometry } from 'three'
import { ORDER, onFrame } from '../engine/ticker'
import { Stage } from '../engine/stage'

/**
 * Referans WebGL bileşeni: konu belli olunca sahne içeriği değiştirilir,
 * yaşam döngüsü (compile → render → dispose) aynı kalır.
 */
export function Experience() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const stage = new Stage(canvas)
    const knot = new Mesh(
      new TorusKnotGeometry(1.2, 0.38, 160, 24),
      new MeshStandardMaterial({ color: '#7c5cff', metalness: 0.6, roughness: 0.25 }),
    )
    const key = new DirectionalLight('#ffffff', 3)
    key.position.set(3, 4, 5)
    stage.scene.add(knot, key, new AmbientLight('#8899ff', 0.4))

    let off: (() => void) | undefined
    let cancelled = false

    void stage.compile().then(() => {
      if (cancelled) return
      off = onFrame(({ time, deltaTime }) => {
        knot.rotation.x = time * 0.0004
        knot.rotation.y = time * 0.0006
        stage.render(deltaTime / 1000)
      }, ORDER.render)
    })

    return () => {
      cancelled = true
      off?.()
      stage.dispose()
    }
  }, [])

  return <canvas ref={canvasRef} className="fixed inset-0 h-full w-full" />
}
