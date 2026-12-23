import { clamp, lerp } from '../sim/Noise.ts'
import type { Happening } from '../sim/Play.ts'

const KEY = 'flick:muted'
const LOUD = 1.1
export function readMuted() { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
export function saveMuted(muted: boolean) { try { localStorage.setItem(KEY, muted ? '1' : '0') } catch { /* Storage may be disabled. */ } }

const between = (a: number, b: number) => a + Math.random() * (b - a)
/** A burst of filtered noise: how loud, how long, and the pitch it slides between. */
interface Burst { level: number; long: number; from: number; to?: number; q?: number; after?: number; attack?: number; type?: BiquadFilterType; dry?: boolean }

/** Paper, tables and a canteen at lunchtime, all synthesised. There are no recordings to download. */
export class Sound {
  readonly ctx: AudioContext
  private master: GainNode
  private dry: GainNode
  private room: ConvolverNode
  private noise: AudioBuffer
  private air: { filter: BiquadFilterNode; gain: GainNode }
  /** Everybody else, talking. */
  private chatter: { filter: BiquadFilterNode; gain: GainNode; level: number; until: number }[]
  private next = 0

  /** Create this inside the first press: iOS only lets sound start from a touch. */
  constructor(muted = false) {
    const ctx = this.ctx = new AudioContext()
    this.master = ctx.createGain(); this.master.gain.value = muted ? 0 : LOUD
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -10; limit.ratio.value = 6
    this.master.connect(limit).connect(ctx.destination)
    this.dry = ctx.createGain(); this.dry.connect(this.master)
    this.noise = this.makeNoise()
    // The echo tells you how big the canteen is.
    this.room = ctx.createConvolver(); this.room.buffer = this.echo(1.2)
    const wet = ctx.createGain(); wet.gain.value = 0.55
    this.room.connect(wet).connect(this.master)
    // The ventilation, far away.
    const hum = this.layer('lowpass', 130, 0.6, 0.6)
    hum.gain.gain.setTargetAtTime(0.1, ctx.currentTime, 2)
    this.air = this.layer('bandpass', 900, 0.5)
    this.chatter = [310, 520, 860].map((pitch, i) => ({ ...this.layer('bandpass', pitch, 2.2, 0.8 + i * 0.13), level: 0.05 - i * 0.012, until: 0 }))
    this.next = ctx.currentTime + 2
  }

  private layer(type: BiquadFilterType, frequency: number, q: number, rate = 1) {
    const { ctx } = this, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain()
    source.buffer = this.noise; source.loop = true; source.playbackRate.value = rate
    filter.type = type; filter.frequency.value = frequency; filter.Q.value = q; gain.gain.value = 0
    source.connect(filter).connect(gain).connect(this.dry)
    source.start(0, Math.random() * 3)
    return { filter, gain }
  }
  private makeNoise() {
    const { ctx } = this, buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), data = buffer.getChannelData(0)
    // Between white and pink: papery, without the hiss.
    let last = 0
    for (let i = 0; i < data.length; i++) { const w = Math.random() * 2 - 1; last = last * 0.86 + w * 0.32; data[i] = last * 0.75 + w * 0.12 }
    const fade = Math.floor(ctx.sampleRate / 4)
    for (let i = 0; i < fade; i++) data[data.length - fade + i] = lerp(data[data.length - fade + i]!, data[i]!, i / fade)
    return buffer
  }
  private echo(long: number) {
    const { ctx } = this, rate = ctx.sampleRate, buffer = ctx.createBuffer(2, Math.floor(rate * long), rate)
    for (let side = 0; side < 2; side++) {
      const data = buffer.getChannelData(side)
      let dull = 0
      for (let i = 0; i < data.length; i++) {
        const t = i / rate / long, soft = Math.exp(-t * 2.8)
        dull += ((Math.random() * 2 - 1) - dull) * (0.12 + 0.6 * soft) // The far end of an echo is duller.
        data[i] = dull * Math.exp(-t * 6.4) * Math.min(1, i / rate / 0.006) * 0.5
      }
      for (const [at, level] of [[0.021, 0.5], [0.037, 0.4], [0.058, 0.35], [0.094, 0.25]] as const) data[Math.floor((at * 0.75 + side * 0.003) * rate)]! += level
    }
    return buffer
  }

  private burst({ level, long, from, to = from, q = 0.8, after = 0, attack = 0.008, type = 'bandpass', dry }: Burst) {
    const { ctx } = this, t = ctx.currentTime + after, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain()
    source.buffer = this.noise; filter.type = type; filter.Q.value = q
    filter.frequency.setValueAtTime(from, t); filter.frequency.exponentialRampToValueAtTime(to, t + long)
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(level, t + attack); gain.gain.exponentialRampToValueAtTime(0.0008, t + long)
    source.connect(filter).connect(gain); gain.connect(this.dry)
    if (!dry) gain.connect(this.room)
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect() }
    source.start(t, Math.random() * 3); source.stop(t + long + 0.02)
  }
  private tone(from: number, to: number, long: number, level: number, after = 0, type: OscillatorType = 'sine') {
    const { ctx } = this, t = ctx.currentTime + after, osc = ctx.createOscillator(), gain = ctx.createGain()
    osc.type = type; osc.frequency.setValueAtTime(from, t); osc.frequency.exponentialRampToValueAtTime(to, t + long)
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(level, t + 0.006); gain.gain.exponentialRampToValueAtTime(0.0008, t + long)
    osc.connect(gain); gain.connect(this.dry); gain.connect(this.room)
    osc.onended = () => { osc.disconnect(); gain.disconnect() }
    osc.start(t); osc.stop(t + long + 0.02)
  }
  /** Lots of tiny crackles. */
  private rustle(count: number, over: number, level: number, dry = true) {
    for (let i = 0; i < count; i++) this.burst({ level: level * between(0.3, 1), long: between(0.015, 0.06), from: between(1800, 6500), q: 1.6, after: Math.random() * over, attack: 0.002, dry })
  }

  setMuted(muted: boolean) { this.master.gain.setTargetAtTime(muted ? 0 : LOUD, this.ctx.currentTime, 0.05) }
  /** Stops the clock too, so nothing piles up while the tab is hidden or the game is paused. */
  setActive(active: boolean) { void (active ? this.ctx.resume() : this.ctx.suspend()).catch(() => {}) }

  /** A choice, or a button. */
  tap() { this.rustle(3, 0.05, 0.16) }
  /** A sheet scrunching up in your hand. */
  crumple(long: number) {
    this.rustle(Math.round(34 + long * 34), long * 0.85, 0.3)
    this.burst({ level: 0.26, long: long * 0.7, from: 1300, to: 3400, q: 0.7, attack: long * 0.25, dry: true }); this.burst({ level: 0.2, long: long * 0.45, from: 2600, to: 1500, q: 0.9, after: long * 0.4, attack: 0.05, dry: true })
  }
  /** A fresh sheet on the table. */
  turnOver() { this.rustle(16, 0.45, 0.16); this.burst({ level: 0.16, long: 0.5, from: 500, to: 1300, q: 0.7, attack: 0.2, dry: true }) }

  happen(what: Happening, strength: number) {
    if (what === 'flick') { this.burst({ level: 0.5, long: 0.035, from: 2600, to: 1500, q: 1.2, attack: 0.001 }); this.tone(240, 120, 0.05, 0.16); this.burst({ level: 0.12 + 0.2 * strength, long: 0.2 + 0.16 * strength, from: 500, to: 1500 + 700 * strength, q: 0.9, attack: 0.04 }); this.rustle(4, 0.05, 0.14) }
    // The tables are hollow underneath.
    else if (what === 'table' || what === 'stool' || what === 'floor') { this.tone(what === 'table' ? 150 : 105, 84, 0.11, 0.26 * strength); this.burst({ level: 0.5 * strength, long: 0.09, from: 2300, to: 900, q: 0.7 }); this.rustle(Math.ceil(7 * strength), 0.09, 0.3 * strength, false) }
    else if (what === 'tray') { this.tone(420, 300, 0.08, 0.14 * strength, 0, 'triangle'); this.burst({ level: 0.5 * strength, long: 0.06, from: 2800, to: 1500, q: 1 }); this.rustle(4, 0.06, 0.25 * strength, false) }
    else if (what === 'jug') { for (const [f, l] of [[1480, 0.09], [2350, 0.05], [3720, 0.03]] as const) this.tone(f, f * 0.995, 0.4, l * (0.3 + strength), 0, 'triangle'); this.rustle(4, 0.06, 0.2 * strength, false) }
    else if (what === 'carton') { this.tone(260, 170, 0.09, 0.24 * strength); this.burst({ level: 0.55 * strength, long: 0.08, from: 1300, to: 600, q: 1.1 }) }
    else if (what === 'topple') { this.tone(210, 120, 0.12, 0.2, 0.22); this.burst({ level: 0.4, long: 0.1, from: 1100, to: 500, q: 1, after: 0.22 }) }
    else if (what === 'custard' || what === 'milk' || what === 'polish') { this.burst({ level: 0.5, long: 0.16, from: 900, to: 260, q: 2.4, attack: 0.004 }); this.tone(190, 88, 0.14, 0.16) }
    else if (what === 'off') this.tone(520, 190, 0.5, 0.05, 0.05, 'triangle')
    else if (what === 'goal') {
      // Two squirts of juice, the drips, and two notes that are higher the fewer flicks it took.
      for (const after of [0.06, 0.1]) this.burst({ level: 0.32, long: 0.75, from: 3400, to: 1500, q: 1.6, after, attack: 0.03 })
      for (let i = 0; i < 9; i++) { const drip = 700 + Math.random() * 700; this.tone(drip, drip * 1.7, 0.035, 0.035, 0.4 + i * 0.09 + Math.random() * 0.05) }
      const f = 392 * 2 ** (Math.max(0, 6 - strength) / 12); this.tone(f, f, 0.3, 0.14, 0.02, 'triangle'); this.tone(f * 1.5, f * 1.5, 0.5, 0.13, 0.12, 'triangle')
    }
  }
  /** Beating your best. */
  cheer() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.5, 0.075, 0.2 + i * 0.085, 'triangle')); this.rustle(24, 0.7, 0.12, false) }

  /** The rush of the ball, and the canteen around it. */
  update(speed: number) {
    const t = this.ctx.currentTime, rush = clamp((speed - 1) / 5, 0, 1)
    this.air.gain.gain.setTargetAtTime(speed > 0.1 ? 0.012 + 0.09 * rush * rush : 0, t, 0.09)
    this.air.filter.frequency.setTargetAtTime(480 + 1500 * rush, t, 0.12)
    for (const voice of this.chatter) if (t > voice.until) { voice.until = t + between(0.12, 0.45); voice.gain.gain.setTargetAtTime(voice.level * between(0.15, 1), t, 0.07) }
    if (t < this.next) return
    this.next = t + between(1.2, 5)
    if (Math.random() < 0.75) { const f = between(2300, 4200); for (let i = 0; i < 3; i++) this.tone(f * (1 + i * 0.52), f * (1 + i * 0.52), 0.16, 0.006 / (i + 1), Math.random() * 0.02) } // A fork, somewhere.
    else { this.tone(95, 70, 0.14, 0.05); this.burst({ level: 0.04, long: 0.18, from: 700, to: 300, q: 0.8 }) } // A stool being pulled in.
  }
  dispose() { void this.ctx.close() }
}
