/**
 * Prosedürel Web Audio sentezleyici (Lusion PLAY / MUTE + Etkileşimli Filtre Modülasyonu).
 * - PLAY açıldığında düşük geçişli harmonik pad devreye girer.
 * - 3D sahneyi sürüklerken filtre kesim frekansı canlı olarak nefes alır.
 * - Durak geçişlerinde pentatonik rezonans tınısı üretir.
 */
class StudioSoundEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private filterNode: BiquadFilterNode | null = null
  private droneNodes: OscillatorNode[] = []
  private active = false

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtor) return null
      this.ctx = new AudioCtor()

      const master = this.ctx.createGain()
      master.gain.value = 0.0001

      const filter = this.ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 340
      filter.Q.value = 1.6

      const freqs = [65.41, 98.0, 146.83, 196.0]
      const gains = [0.085, 0.05, 0.028, 0.015]

      freqs.forEach((f, idx) => {
        if (!this.ctx) return
        const osc = this.ctx.createOscillator()
        const g = this.ctx.createGain()
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle'
        osc.frequency.value = f
        osc.detune.value = (idx - 1.5) * 4.5
        g.gain.value = gains[idx]
        osc.connect(g)
        g.connect(filter)
        osc.start()
        this.droneNodes.push(osc)
      })

      filter.connect(master)
      master.connect(this.ctx.destination)
      this.masterGain = master
      this.filterNode = filter
    }
    return this.ctx
  }

  tune(index: number) {
    if (!this.ctx) return
    const tones = [[65.41,98,146.83,196],[55,110,164.81,246.94],[73.42,110,220,277.18]][index]
    this.droneNodes.forEach((node, i) => node.frequency.setTargetAtTime(tones[i], this.ctx!.currentTime, 0.24))
    this.playPulse(index + 2)
  }

  toggle(): boolean {
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return false

    this.active = !this.active
    const now = ctx.currentTime
    if (this.active) {
      if (ctx.state === 'suspended') void ctx.resume()
      this.masterGain.gain.cancelScheduledValues(now)
      this.masterGain.gain.setTargetAtTime(0.88, now, 0.32)
      this.playPulse(0)
    } else {
      this.masterGain.gain.cancelScheduledValues(now)
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.18)
    }
    return this.active
  }

  /** 3D sürükleme/etkileşim hızına göre ambient filtre parlaklığını canlı modüle eder */
  modulateFilter(energy01: number) {
    if (!this.active || !this.ctx || !this.filterNode) return
    const clamped = Math.max(0, Math.min(1, energy01))
    const targetHz = 320 + clamped * 680
    this.filterNode.frequency.setTargetAtTime(targetHz, this.ctx.currentTime, 0.14)
  }

  /** Durak değişimi veya sinyal ateşlemesi için pentatonik harmonik ping */
  playPulse(stopIndex = 0) {
    if (!this.active || !this.ctx) return
    const ctx = this.ctx
    if (ctx.state === 'suspended') void ctx.resume()

    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25]
    const freq = scale[Math.abs(stopIndex) % scale.length]
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const overtone = ctx.createOscillator()
    const env = ctx.createGain()

    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, now)
    osc.frequency.exponentialRampToValueAtTime(freq * 1.5, now + 0.18)

    overtone.type = 'triangle'
    overtone.frequency.setValueAtTime(freq * 2, now)

    env.gain.setValueAtTime(0.0001, now)
    env.gain.linearRampToValueAtTime(0.085, now + 0.02)
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.58)

    osc.connect(env)
    overtone.connect(env)
    env.connect(ctx.destination)
    osc.start(now)
    overtone.start(now)
    osc.stop(now + 0.62)
    overtone.stop(now + 0.62)
  }

  dispose() {
    this.droneNodes.forEach((o) => {
      try {
        o.stop()
      } catch {
        // stopped
      }
    })
    this.droneNodes = []
    if (this.ctx) {
      void this.ctx.close()
      this.ctx = null
    }
    this.masterGain = null
    this.filterNode = null
    this.active = false
  }
}

export const soundEngine = new StudioSoundEngine()
