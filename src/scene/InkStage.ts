import type { PureStudioState } from './OpticalGlassStage'

const { sin, cos, PI } = Math
const tau = 2 * PI
const noise = (n: number) => (sin(n * 83.13) * 3512.49 + 3513) % 1

export class InkStage {
  private ctx: CanvasRenderingContext2D
  private angle = 0
  private pulse = 0
  private clock = 0
  private last = -1
  private dirty = true
  private resize = () => { this.dirty = true }

  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    window.addEventListener('resize', this.resize)
  }
  async compile() {}
  dispose() { window.removeEventListener('resize', this.resize) }
  fireSynapseBurst() { this.pulse = 1 }
  shakePhysics() { this.fireSynapseBurst() }
  blastPhysicsAtNdc() { this.fireSynapseBurst() }
  flingSynapse(x: number, y: number) { this.angle += (x + y) * 0.009 }
  flingCapsule(x: number, y: number) { this.flingSynapse(x, y) }

  private bead(x: number, y: number, r: number) {
    const c = this.ctx
    const g = c.createRadialGradient(x-r*.4,y-r*.5,0,x,y,r)
    g.addColorStop(0,'white')
    g.addColorStop(.22,'#90ecff')
    g.addColorStop(.78,'#144dca')
    g.addColorStop(1,'#84dbff')
    c.fillStyle = g
    c.beginPath(); c.arc(x,y,r,0,tau); c.fill()
  }

  private synapse(t: number, energy: number) {
    const c = this.ctx
    for (const sign of [-1,1]) {
      c.save()
      c.rotate(sign === 1 ? 0 : PI)
      const ink = c.createLinearGradient(0,10,0,320)
      ink.addColorStop(0,'#42e5ff')
      ink.addColorStop(.16,'#197dff')
      ink.addColorStop(.4,'#123baf')
      ink.addColorStop(.73,'#3179f9')
      ink.addColorStop(1,'#8dcaff00')
      c.strokeStyle = ink
      for (let i=0;i<520;i++) {
        const a = i/520*tau + t*.1
        const wave = sin(a*3+t*.45+sign)
        const edge = 104 + wave*19 + 9*sin(7*a-t*.3)
        const x = edge*cos(a)
        const y = 52 + 21*sin(a) + 12*wave + this.pulse*15
        const s = cos(a+.8+sign*.3)
        const tip = 185*cos(a+1.35) + 36*sin(5*a+t*.2)
        c.lineWidth = i%9 ? .86 : 1.8
        c.globalAlpha = .17 + .46*noise(i)
        c.beginPath()
        c.moveTo(tip,325)
        c.bezierCurveTo(48*s-75,186,36*s+62,168,x*1.13,y+59)
        c.bezierCurveTo(x*1.36,y-25,x*.7,y-4,x*.54,y+5)
        c.bezierCurveTo(x*.23,81,23*s,116,39*s,183)
        c.stroke()
      }
      for(let i=1;i<=145;i++) {
        const y = 17+noise(i)*235
        const x = (noise(i+202)-.5)*338 + 8*sin(t+i)
        c.globalAlpha = 1-y/280
        this.bead(x,y, i%13 ? 2*noise(i+65)+.35 : 4+noise(i)*7)
      }
      c.restore()
    }
    for(let i=0;i<110;i++) {
      const a = i*2.4+t
      const p = (noise(i)+t*.32*energy)%1
      const x = cos(a)*noise(i+1)*(70+this.pulse*160)
      this.bead(x,(p-.5)*(99+this.pulse*200),(.7+noise(i+33)*3)*energy)
    }
  }

  render(time: number, dt: number, state: PureStudioState) {
    if (time-this.last < 1/30 && !this.dirty) return
    const step = Math.min(.1,time-this.last || dt)
    this.last = time
    if (state.motionEnabled) this.clock += step*(state.synapseMode==='slowmo' ? .16 : 1)
    this.pulse = Math.max(0,this.pulse-step*1.6)
    const c = this.ctx
    const w = window.innerWidth, h = window.innerHeight, mobile = w<768
    const dpr = Math.min(devicePixelRatio,mobile?1.35:1.75)
    if(this.dirty) {
      this.canvas.width = w*dpr; this.canvas.height = h*dpr
      this.dirty = false
    }
    c.setTransform(dpr,0,0,dpr,0,0)
    c.clearRect(0,0,w,h)
    const t = this.clock
    const {physicsBlend:physics,capsuleBlend:cap,opticsDarkBlend:dark,mechanismBlend:mech} = state
    const scale = mobile ? Math.min(w/540,h/1510) : Math.min(w/1210,h/720)
    c.translate(w*(mobile?.5:.265+.465*dark), h*(mobile?.286+.214*mech:.51))
    c.scale(scale,scale)
    c.rotate(.54+this.angle+state.pointerX*.08)
    c.globalAlpha = (1-state.finaleBlend)*(mobile||w<1024?1-.78*mech:1)
    if (cap>.5) {
      c.translate(-w/scale*.44*sin(state.capsuleProgress*PI)**2,0)
      c.strokeStyle='#328aff'; c.lineWidth=2
      c.beginPath(); c.roundRect(-81,-188,162,376,81); c.stroke()
      for(let i=0;i<140;i++) this.bead(68*cos(i*23)*noise(i),135*sin(i*5+t*.23),3+noise(i)*8)
    } else if(physics>.5) {
      for(let i=0;i<44;i++) {
        const r = 70+noise(i)*135+this.pulse*112
        const y = state.physicsMode==='gravity'?165-100*noise(i):r*sin(i+t*.33)
        this.bead(r*cos(i+t*.33)+(state.physicsMode==='magnet'?state.pointerX*55:0),y,6+noise(i+63)*16)
      }
    } else {
      const speed = {storm:2,balance:1,resonance:1.4,slowmo:1}[state.synapseMode]
      this.synapse(t*(dark>.5?speed:1),dark>.5?state.synapseIntensity:1)
    }
  }
}
