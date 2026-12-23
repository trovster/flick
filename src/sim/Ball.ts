import { FLOOR } from './Days.ts'
import type { Hit, Solid, Spill, Vec } from './Days.ts'
import { clamp } from './Noise.ts'

/** Seconds for one step of the game. */
export const STEP = 1 / 60
/** Each step is cut into this many, so that a fast ball can't pass through a juice box. */
const PARTS = 8
const DT = STEP / PARTS
const G = 9.81
/** Crumple Zone's ball: a sheet of A4 weighs 5 g and crumples into a ball this big. */
export const RADIUS = 0.033
const DRAG = 0.5 * 1.2 * 0.5 * Math.PI * RADIUS ** 2 / 0.005
/** The way a flick leaves the table, above level. */
const LOFT = 38 * Math.PI / 180
/** How far away the shortest and the longest flicks come down. */
export const NEAR = 0.35
export const FAR = 2.4
/** How each surface treats the ball: its bounce, how much speed a bounce keeps along it, and how quickly rolling slows down. */
const FEEL: Record<Hit, [bounce: number, keep: number, slow: number]> = { table: [0.35, 0.8, 3.5], tray: [0.3, 0.75, 4], jug: [0.35, 0.8, 3.5], carton: [0.35, 0.8, 3.5], stool: [0.35, 0.8, 3.5], floor: [0.35, 0.8, 3.5], custard: [0, 0.3, 14], milk: [0.25, 0.97, 0.8], polish: [0.25, 0.97, 0.8] }

export interface Ball {
  p: Vec
  v: Vec
  /** Where it was one step ago, to draw it in between. */
  was: Vec
  /** How quickly it's rolling over, in radians a second, and about which axis. */
  spin: number
  axis: Vec
  /** Seconds that it has hardly moved. After a moment it stays where it is. */
  still: number
  asleep: boolean
}
export const rest = (x: number, z = 0): Ball => ({ p: [x, RADIUS, z], was: [x, RADIUS, z], v: [0, 0, 0], spin: 0, axis: [0, 0, -1], still: 0, asleep: true })

/** How far away a flick comes down, if it's level and there is nothing in the way. */
export const reach = (power: number) => NEAR + (FAR - NEAR) * power
const speeds = new Map<number, number>()
/** The speed that carries this far. A flick sets the distance, so that a pixel is worth the same all the way along. */
export function speedFor(far: number) {
  const key = Math.round(far * 500)
  let speed = speeds.get(key)
  if (speed === undefined) {
    let low = 0.1, high = 20
    for (let i = 0; i < 26; i++) { const middle = (low + high) / 2; if (carry(middle) < far) low = middle; else high = middle }
    speeds.set(key, speed = low)
  }
  return speed
}
function carry(speed: number) {
  let x = 0, y = 0, u = Math.cos(LOFT) * speed, w = Math.sin(LOFT) * speed
  while (y > 0 || w > 0) { const s = Math.hypot(u, w); u -= DRAG * s * u * DT; w -= (DRAG * s * w + G) * DT; x += u * DT; y += w * DT }
  return x
}

/** Flicks it from where it is. `way` is a direction along the table, in radians. */
export function launch(ball: Ball, power: number, way: number) {
  const speed = speedFor(reach(power)), c = Math.cos(LOFT) * speed
  ball.v = [c * Math.cos(way), Math.sin(LOFT) * speed, c * Math.sin(way)]
  ball.axis = [Math.sin(way) * 0.9, 0.42, -Math.cos(way) * 0.9]; ball.spin = 9 + power * 7; ball.still = 0; ball.asleep = false
}

/** Something the ball has bounced off: what, how hard, which one, and the direction that it was pushed in. */
export type Touch = (what: Hit, speed: number, solid?: Solid, x?: number, z?: number) => void
/** Moves the ball on by one step. */
export function step(ball: Ball, solids: Solid[], spills: Spill[], touch: Touch = () => {}) {
  ball.was = [...ball.p]
  for (let i = 0; i < PARTS && !ball.asleep; i++) part(ball, solids, spills, touch)
}
function part(ball: Ball, solids: Solid[], spills: Spill[], touch: Touch) {
  const { p, v } = ball, rush = DRAG * Math.hypot(...v) * DT
  v[0] -= rush * v[0]; v[1] -= rush * v[1] + G * DT; v[2] -= rush * v[2]
  for (let i = 0; i < 3; i++) p[i]! += v[i]! * DT
  let touching = false
  /** Pushes it out along a direction, and bounces it if it was going the other way. */
  const push = (x: number, y: number, z: number, deep: number, what: Hit, solid?: Solid) => {
    p[0] += x * deep; p[1] += y * deep; p[2] += z * deep
    touching = true
    const into = v[0] * x + v[1] * y + v[2] * z
    if (into >= 0) return
    if (what === 'table' && y > 0.9) what = spills.find(s => Math.hypot(p[0] - s.x, p[2] - s.z) < s.r)?.what ?? what
    const [bounce, rub, slow] = FEEL[what]
    // It's paper, so a gentle touch doesn't bounce at all and soon stops it.
    const soft = -into < 0.3, slide = Math.hypot(v[0] - into * x, v[1] - into * y, v[2] - into * z), keep = soft ? Math.max(0, 1 - slow * DT / (slide || 1)) : rub, back = soft ? 0 : -into * bounce
    v[0] = (v[0] - into * x) * keep + back * x; v[1] = (v[1] - into * y) * keep + back * y; v[2] = (v[2] - into * z) * keep + back * z
    // On the table it rolls as fast as it moves, in the direction it's going.
    if (soft && y > 0.5) { const along = Math.hypot(v[0], v[2]); ball.spin = along / RADIUS; if (along > 0.02) ball.axis = [v[2] / along, 0, -v[0] / along] } else if (!soft) ball.spin *= 0.6
    if (!soft) touch(what, -into, solid, x, z)
  }
  if (p[1] < FLOOR + RADIUS) push(0, 1, 0, FLOOR + RADIUS - p[1], 'floor')
  for (const solid of solids) {
    const [a, b, c, d, e, f] = solid.box
    if (p[0] < a - RADIUS || p[0] > b + RADIUS || p[1] < c - RADIUS || p[1] > d + RADIUS || p[2] < e - RADIUS || p[2] > f + RADIUS) continue
    let x = p[0] - clamp(p[0], a, b), z = p[2] - clamp(p[2], e, f)
    const y = p[1] - clamp(p[1], c, d)
    if (solid.round) { const m = p[0] - (a + b) / 2, n = p[2] - (e + f) / 2, r = Math.hypot(m, n), out = Math.max(0, r - (b - a) / 2) / (r || 1); x = m * out; z = n * out }
    const away = Math.hypot(x, y, z)
    // If its middle has got inside, it comes out through the top.
    if (!away) push(0, 1, 0, d - p[1] + RADIUS, solid.what, solid); else if (away < RADIUS) push(x / away, y / away, z / away, RADIUS - away, solid.what, solid)
  }
  ball.still = touching && Math.hypot(...v) < 0.16 ? ball.still + DT : 0
  if (ball.still > 0.2) { ball.asleep = true; ball.spin = 0; v.fill(0) }
}
