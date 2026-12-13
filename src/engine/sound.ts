/**
 * Active Theory × Lusion Prosedürel Web Audio + Gerçek Zamanlı FFT Analiz Motoru:
 * - Zero-GC Uint8Array tamponu üzerinden AnalyserNode ile canlı ses enerjisi (0..1) üretir.
 * - WebGL plazma arkları, akışkan arka plan ve HDR bloom doğrudan bu ses enerjisiyle nefes alır.
 * - Hover mikro-tıkı (playHover), mod geçiş tınısı (playPulse) ve hız filtre modülasyonu içerir.
 */
class StudioSoundEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private analyser: AnalyserNode | null = null
  private filterNode: BiquadFilterNode | null = null
  private sfxBus: GainNode | null = null
  private droneNodes: OscillatorNode[] = []
  private readonly freqBins = new Uint8Array(64)
  private active = false
  private lastHoverAt = 0
  private smoothEnergy = 0

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtor) return null
      this.ctx = new AudioCtor()

      const analyser = this.ctx.createAnalyser()
      analyser.fftSize = 128
      analyser.smoothingTimeConstant = 0.78

      const master = this.ctx.createGain()
      master.gain.value = 0.0001

      const sfx = this.ctx.createGain()
      sfx.gain.value = 0.9

      const filter = this.ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 340
      filter.Q.value = 1.8

      // Derin uzay harmonik pedi (Active Theory düşük frekanslı atmosfer)
      const freqs = [55.0, 82.41, 110.0, 164.81, 220.0]
      const gains = [0.095, 0.055, 0.036, 0.02, 0.012]

      freqs.forEach((f, idx) => {
        if (!this.ctx) return
        const osc = this.ctx.createOscillator()
        const g = this.ctx.createGain()
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle'
        osc.frequency.value = f
        osc.detune.value = (idx - 2) * 3.8
        g.gain.value = gains[idx]
        osc.connect(g)
        g.connect(filter)
        osc.start()
        this.droneNodes.push(osc)
      })

      filter.connect(master)
      master.connect(analyser)
      sfx.connect(analyser)
      analyser.connect(this.ctx.destination)

      this.masterGain = master
      this.analyser = analyser
      this.filterNode = filter
      this.sfxBus = sfx
    }
    return this.ctx
  }

  isActive(): boolean {
    return this.active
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
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.16)
    }
    return this.active
  }

  /** Her WebGL karesinde sıfır bellek tahsisiyle canlı FFT ses enerjisi (0..1) döner */
  sampleEnergy(dtSec = 0.016): number {
    if (!this.active || !this.analyser) {
      this.smoothEnergy *= Math.exp(-8 * dtSec)
      return this.smoothEnergy
    }
    this.analyser.getByteFrequencyData(this.freqBins)
    let sum = 0
    const count = 24 // Alt ve orta harmonik bantlar
    for (let i = 0; i < count; i++) {
      sum += this.freqBins[i]
    }
    const raw = Math.min(1, sum / (count * 120))
    const k = 1 - Math.exp(-10 * dtSec)
    this.smoothEnergy += (raw - this.smoothEnergy) * k
    return this.smoothEnergy
  }

  /** Son örneklenen FFT enerjisini sıfır maliyetle döner (UI barları & osiloskop) */
  getEnergy(): number {
    return this.smoothEnergy
  }

  /** Seçili beyin bandına (40Hz Gamma / 8Hz Theta / 2Hz Delta) göre ambient filtre tınısını ayarlar */
  tuneBand(frequencyHz: number) {
    if (!this.active || !this.ctx || !this.filterNode) return
    const norm = Math.max(0, Math.min(1, (frequencyHz - 2) / 38))
    const targetHz = 260 + norm * 620
    this.filterNode.frequency.setTargetAtTime(targetHz, this.ctx.currentTime, 0.28)
  }

  /** Etkileşim / sürükleme hızına göre ambient filtre parlaklığını canlı modüle eder */
  modulateFilter(energy01: number) {
    if (!this.active || !this.ctx || !this.filterNode) return
    const clamped = Math.max(0, Math.min(1, energy01))
    const targetHz = 300 + clamped * 920
    this.filterNode.frequency.setTargetAtTime(targetHz, this.ctx.currentTime, 0.12)
  }

  /** Active Theory dokunsal mikro-hover tıkı (buton/link üstüne gelince ince cam tık sesi) */
  playHover() {
    if (!this.active || !this.ctx || !this.sfxBus) return
    const nowMs = performance.now()
    if (nowMs - this.lastHoverAt < 65) return
    this.lastHoverAt = nowMs

    const ctx = this.ctx
    if (ctx.state === 'suspended') void ctx.resume()
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(1180, now)
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.045)

    env.gain.setValueAtTime(0.0001, now)
    env.gain.linearRampToValueAtTime(0.022, now + 0.006)
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.055)

    osc.connect(env)
    env.connect(this.sfxBus)
    osc.start(now)
    osc.stop(now + 0.06)
  }

  /** 3D beyin şok dalgası için sinematik sub-bass darbe + kristal harmonik akor */
  playPulse(stopIndex = 0) {
    if (!this.active || !this.ctx || !this.sfxBus) return
    const ctx = this.ctx
    if (ctx.state === 'suspended') void ctx.resume()

    const scale = [220.0, 261.63, 293.66, 329.63, 392.0, 440.0]
    const freq = scale[Math.abs(stopIndex) % scale.length]
    const now = ctx.currentTime

    // 1. Yumuşak sinematik sub-bass şok darbesi
    const sub = ctx.createOscillator()
    const subEnv = ctx.createGain()
    sub.type = 'sine'
    sub.frequency.setValueAtTime(74, now)
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.34)
    subEnv.gain.setValueAtTime(0.0001, now)
    subEnv.gain.linearRampToValueAtTime(0.11, now + 0.015)
    subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.42)
    sub.connect(subEnv)
    subEnv.connect(this.sfxBus)
    sub.start(now)
    sub.stop(now + 0.45)

    // 2. Kristal harmonik arpej tınısı
    const osc = ctx.createOscillator()
    const overtone = ctx.createOscillator()
    const env = ctx.createGain()

    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, now)
    osc.frequency.exponentialRampToValueAtTime(freq * 1.5, now + 0.2)

    overtone.type = 'triangle'
    overtone.frequency.setValueAtTime(freq * 2, now)
    overtone.frequency.exponentialRampToValueAtTime(freq * 3, now + 0.28)

    env.gain.setValueAtTime(0.0001, now)
    env.gain.linearRampToValueAtTime(0.085, now + 0.018)
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.68)

    osc.connect(env)
    overtone.connect(env)
    env.connect(this.sfxBus)
    osc.start(now)
    overtone.start(now)
    osc.stop(now + 0.72)
    overtone.stop(now + 0.72)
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
    this.analyser = null
    this.filterNode = null
    this.sfxBus = null
    this.active = false
  }
}

export const soundEngine = new StudioSoundEngine()
