import { BloomEffect, EffectComposer, EffectPass, RenderPass } from 'postprocessing'
import {
  BufferGeometry,
  Material,
  Mesh,
  PerspectiveCamera,
  Scene,
  Texture,
  WebGLRenderer,
} from 'three'
import type { Object3D } from 'three'

const DPR_MOBILE = 1.35
const DPR_DESKTOP = 1.75
const DRAW_CALL_BUDGET = 100

export function maxDpr(): number {
  const mobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768
  return Math.min(window.devicePixelRatio || 1, mobile ? DPR_MOBILE : DPR_DESKTOP)
}

function disposeMaterial(material: Material) {
  for (const value of Object.values(material)) {
    if (value instanceof Texture) value.dispose()
  }
  material.dispose()
}

/** Sahnedeki tüm geometry / material / texture kaynaklarını serbest bırakır. */
export function disposeObject(root: Object3D) {
  root.traverse((obj) => {
    const mesh = obj as Mesh
    if (mesh.geometry instanceof BufferGeometry) mesh.geometry.dispose()
    const mat = mesh.material
    if (Array.isArray(mat)) mat.forEach(disposeMaterial)
    else if (mat instanceof Material) disposeMaterial(mat)
  })
}

/**
 * Tek canvas için renderer + composer sahibi.
 * Kurallar: DPR sınırı, compileAsync, webglcontextlost/restored, tam dispose,
 * geliştirmede draw call bütçesi uyarısı.
 */
export class Stage {
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(45, 1, 0.1, 100)
  readonly renderer: WebGLRenderer
  readonly composer: EffectComposer

  private readonly canvas: HTMLCanvasElement
  private readonly resizeObserver: ResizeObserver
  private contextLost = false
  private warnedBudget = false
  private disposed = false

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.camera.position.set(0, 0, 6)

    this.renderer = new WebGLRenderer({
      canvas,
      antialias: false, // postprocessing önerisi: MSAA'yı composer yönetir
      powerPreference: 'high-performance',
    })
    this.renderer.info.autoReset = false

    this.composer = new EffectComposer(this.renderer, { multisampling: 4 })
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.composer.addPass(new EffectPass(this.camera, new BloomEffect({ intensity: 0.8 })))

    canvas.addEventListener('webglcontextlost', this.onContextLost)
    canvas.addEventListener('webglcontextrestored', this.onContextRestored)

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(canvas)
    this.resize()
  }

  /** Sahne kurulduktan sonra shader'ları ilk kareden önce derler. */
  async compile(): Promise<void> {
    await this.renderer.compileAsync(this.scene, this.camera)
  }

  resize() {
    if (this.disposed) return
    const width = this.canvas.clientWidth
    const height = this.canvas.clientHeight
    if (width === 0 || height === 0) return
    this.renderer.setPixelRatio(maxDpr())
    this.composer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  /** Tempus render sırasından çağrılır; `deltaTime` saniye. */
  render(deltaSeconds: number) {
    if (this.disposed || this.contextLost) return
    this.renderer.info.reset()
    this.composer.render(deltaSeconds)

    if (import.meta.env.DEV && !this.warnedBudget) {
      const calls = this.renderer.info.render.calls
      if (calls > DRAW_CALL_BUDGET) {
        this.warnedBudget = true
        console.warn(`[stage] draw call bütçesi aşıldı: ${calls} > ${DRAW_CALL_BUDGET}`)
      }
    }
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.resizeObserver.disconnect()
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored)
    disposeObject(this.scene)
    this.scene.clear()
    this.composer.dispose()
    this.renderer.dispose()
  }

  private onContextLost = (event: Event) => {
    event.preventDefault() // restore olayının gelmesi için şart
    this.contextLost = true
  }

  private onContextRestored = () => {
    this.contextLost = false
    this.resize()
  }
}
