import { AdditiveBlending, CanvasTexture, CircleGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from 'three'
import type { MeshLambertMaterial } from 'three'
import { RADIUS } from '../sim/Ball.ts'
import { DAYS, FLOOR, JUICE, START, STOOL, TABLE, stools } from '../sim/Days.ts'
import type { Box, Day, DayId, Lunch, Vec } from '../sim/Days.ts'
import { mulberry32 } from '../sim/Noise.ts'
import type { Post } from '../sim/Play.ts'
import { C, SKY, Shapes, low } from './Shapes.ts'

/** The canteen, measured from its own floor. It's the same room every day, and long enough to see down it from either end. */
const X0 = -3.2, X1 = 9.4, Z = 4.1, HIGH = 3.5, RAIL = 0.9, SILL = 1.15, LINTEL = 3
const WINDOWS = [-1.7, 0.75, 3.2, 5.65, 8.1].map(x => [x - 0.85, x + 0.85] as const)
/** Where the food comes from, in the far wall. */
const HATCH = { from: -2.5, to: 0.5, foot: 1, top: 2.15 }
/** Towards the sun. It comes in low through the windows, from behind you. */
const SUN = new Vector3(-0.62, 0.98, -0.8).normalize()

/** Brick to waist height, mint above and a cream rail between, with the windows and the hatch cut out. */
function shell(closed?: boolean) {
  const s = new Shapes(), out = 0.25, top = RAIL + 0.07
  s.box([X0, X1, 0, RAIL, -Z - out, -Z], C.brick).box([X0, X1, RAIL, top, -Z - out, -Z + 0.025], C.cream).box([X0, X1, top, SILL, -Z - out, -Z], C.mint).box([X0, X1, LINTEL, HIGH, -Z - out, -Z], C.mint)
  const edges = [X0, ...WINDOWS.flat(), X1]
  for (let i = 0; i < edges.length; i += 2) s.box([edges[i]!, edges[i + 1]!, SILL, LINTEL, -Z - out, -Z], C.mint)
  for (const [from, to] of WINDOWS) {
    const middle = from + (to - from) * 0.34, across = SILL + (LINTEL - SILL) * 0.76
    s.box([from - 0.06, to + 0.06, SILL - 0.05, SILL, -Z - 0.1, -Z + 0.1], C.cream).box([middle - 0.02, middle + 0.02, SILL, LINTEL, -Z - 0.17, -Z - 0.11], C.cream).box([from, to, across - 0.02, across + 0.02, -Z - 0.17, -Z - 0.11], C.cream)
  }
  s.box([X0, X1, 0, RAIL, Z, Z + out], C.brick).box([X0, X1, RAIL, top, Z - 0.025, Z + out], C.cream).box([X0, X1, top, HIGH, Z, Z + out], C.mint)
  s.box([X0 - out, X0, 0, RAIL, -Z, Z], C.brickDark).box([X0 - out, X0 + 0.025, RAIL, top, -Z, Z], C.cream).box([X0 - out, X0, top, HIGH, -Z, Z], C.mintDark)
  const { from, to, foot, top: head } = HATCH
  s.box([X1, X1 + out, 0, RAIL, -Z, Z], C.brickDark).box([X1 - 0.025, X1 + out, RAIL, top, to, Z], C.cream).box([X1 - 0.025, X1 + out, RAIL, top, -Z, from], C.cream)
  s.box([X1, X1 + out, top, HIGH, -Z, from], C.mintDark).box([X1, X1 + out, top, HIGH, to, Z], C.mintDark).box([X1, X1 + out, head, HIGH, from, to], C.mintDark)
  // The kitchen behind it, with pans on a shelf, and the counter.
  s.box([X1 + 1.1, X1 + 1.2, 0, HIGH, from - 1, to + 1], '#c4ddd2').box([X1 + 0.8, X1 + 1.1, 1.72, 1.75, from, to], C.steel)
  // At the weekend the shutter is down.
  if (closed) for (let y = foot, i = 0; y < head - 0.01; y += 0.115, i++) s.box([X1 - 0.03, X1, y, Math.min(head, y + 0.108), from, to], i % 2 ? '#c9d6d0' : '#d6e0da').box([X1 - 0.02, X1, y, Math.min(head, y + 0.115), from, to], C.steel)
  else for (let i = 0; i < 6; i++) { const z = from + 0.3 + i * 0.48, r = 0.13 + (i % 3) * 0.02; s.drum([X1 + 0.93, 1.75, z], r, r, 0.16 + (i % 2) * 0.08, i % 2 ? '#8fb5ad' : '#dfe5e2', 12).box([X1 + 0.7, X1 + 0.82, 1.84, 1.86, z - 0.012, z + 0.012], C.slate) }
  s.box([X1 - 0.34, X1 + 0.5, foot - 0.05, foot, from - 0.08, to + 0.08], C.cream, '#fbf3dd').box([X1 - 0.02, X1, RAIL - 0.12, foot - 0.05, from, to], C.slate)
  s.box([X1 - 0.05, X1, head, head + 0.09, from - 0.09, to + 0.09], C.cream).box([X1 - 0.05, X1, foot, head, from - 0.09, from], C.cream).box([X1 - 0.05, X1, foot, head, to, to + 0.09], C.cream)
  if (!closed) for (let i = 0; i < 4; i++) {
    const z = from + 0.4 + i * 0.73
    s.box([X1 - 0.24, X1 + 0.2, foot, foot + 0.05, z - 0.27, z + 0.27], '#dfe5e2').box([X1 - 0.21, X1 + 0.17, foot + 0.05, foot + 0.056, z - 0.24, z + 0.24], [C.yellow, C.leaf, '#d9a15c', C.red][i]!)
    // The lamps that keep it warm.
    s.bar([X1 + 0.02, head, z], [X1 + 0.02, head - 0.24, z], 0.012, C.slate).drum([X1 + 0.02, head - 0.36, z], 0.11, 0.03, 0.13, C.orange, 12)
  }
  // A few bricks in another shade, so the walls aren't blank.
  const random = mulberry32(8), row = () => Math.floor(random() * 10) * 0.086 + 0.008, spot = (a: number, b: number) => a + Math.floor(random() * ((b - a) / 0.24 - 1)) * 0.24 + 0.02
  for (let i = 0; i < 130; i++) { const x = spot(X0, X1), y = row(), left = random() < 0.5; s.box([x, x + 0.22, y, y + 0.072, left ? -Z - 0.004 : Z - 0.008, left ? -Z + 0.008 : Z + 0.004], random() < 0.5 ? '#d4806a' : '#bd644c') }
  for (let i = 0; i < 70; i++) { const z = spot(-Z, Z), y = row(), near = random() < 0.5; s.box([near ? X0 - 0.004 : X1 - 0.008, near ? X0 + 0.008 : X1 + 0.004, y, y + 0.072, z, z + 0.22], random() < 0.5 ? '#c67059' : '#ab5640') }
  s.box([X0 - out, X1 + 1.2, HIGH, HIGH + 0.2, -Z - out, Z + out], C.roof)
  for (let x = X1 - 1.4; x > X0; x -= 2.4) for (const z of [-2, 0, 2]) s.box([x - 0.6, x + 0.6, HIGH - 0.05, HIGH, z - 0.1, z + 0.1], C.white)
  return s
}
function floor() {
  const s = new Shapes(), random = mulberry32(2), wide = 0.2
  for (let z = -Z; z < Z - 1e-6; z += wide) for (let x = X0 - random() * 1.4; x < X1;) {
    const end = x + (2.4 + random() * 1.8) * wide * 2.4, a = Math.max(X0, x), b = Math.min(X1, end)
    if (b > a) s.face(C.boards[Math.floor(random() * 4)]!, [a, 0, z + wide], [b, 0, z + wide], [b, 0, z], [a, 0, z])
    x = end
  }
  return s
}
/** What hangs on the walls and stands along them. */
function dressing(closed?: boolean) {
  const s = new Shapes()
  /** Something flat on the end walls, and on the right-hand one. */
  const far = (y0: number, y1: number, a: number, b: number, colour: string, out = 0.02) => s.box([X1 - out, X1, y0, y1, a, b], colour), near = (y0: number, y1: number, a: number, b: number, colour: string, out = 0.02) => s.box([X0, X0 + out, y0, y1, a, b], colour), side = (y0: number, y1: number, a: number, b: number, colour: string, out = 0.02) => s.box([a, b, y0, y1, Z - out, Z], colour)
  // The clock says lunchtime.
  const clock = (x: number, n: number, y: number, z: number) => {
    for (const [r, out, colour] of [[0.2, 0.03, C.slate], [0.172, 0.035, C.white]] as const) s.add(new CircleGeometry(r, 20).rotateY(n * Math.PI / 2).translate(x + n * out, y, z), colour)
    s.bar([x + n * 0.045, y, z], [x + n * 0.045, y + 0.085, z + n * 0.05], 0.016, C.slate).bar([x + n * 0.045, y, z], [x + n * 0.045, y + 0.14, z - n * 0.01], 0.012, C.slate)
  }
  clock(X1, -1, 2.75, 1.05); clock(X0, 1, 2.75, -0.1)
  far(1.12, 2.28, 0.82, 2.5, C.woodDark, 0.03)
  // The bins for scraps, by the way out.
  for (const [i, colour] of [C.leaf, C.blue, C.slate].entries()) { const z = 1.2 + i * 0.62; s.box([X0 + 0.1, X0 + 0.55, 0.04, 0.82, z, z + 0.5], colour).box([X0 + 0.08, X0 + 0.58, 0.82, 0.9, z - 0.02, z + 0.52], C.cream).box([X0 + 0.55, X0 + 0.555, 0.55, 0.72, z + 0.12, z + 0.38], C.white) }
  near(0, 2.16, -2.55, -0.85, C.cream, 0.03); for (const z of [-2.48, -1.68]) { near(0.01, 2.1, z, z + 0.76, '#4a9c8c', 0.045); near(1.2, 1.8, z + 0.2, z + 0.56, SKY, 0.05); near(1, 1.04, z + (z < -2 ? 0.6 : 0.06), z + (z < -2 ? 0.7 : 0.16), C.yellow, 0.09) }
  // Fruit and vegetables, to encourage people.
  for (const [i, x] of [-1.6, 0.6, 2.8, 5, 7.2].entries()) {
    side(1.35, 2.35, x, x + 0.8, C.white); side(1.4, 2.3, x + 0.05, x + 0.75, [C.yellow, '#8cc9e8', '#ee8fae', '#a5d59c', C.orange][i]!, 0.024)
    const m = x + 0.4, disc = (u: number, y: number, r: number, colour: string, out = 0.03) => s.add(new CircleGeometry(r, 16).rotateY(Math.PI).translate(m + u, y, Z - out), colour)
    if (i === 0) { disc(-0.05, 1.82, 0.17, C.red); disc(0.07, 1.82, 0.17, C.red, 0.032); s.bar([m, 1.96, Z - 0.034], [m - 0.04, 2.1, Z - 0.034], 0.025, C.woodDark).bar([m - 0.03, 2.05, Z - 0.034], [m - 0.13, 2.1, Z - 0.034], 0.04, C.leaf) }
    else if (i === 1) { s.face(C.orange, [m - 0.13, 2, Z - 0.03], [m + 0.13, 2, Z - 0.03], [m, 1.5, Z - 0.03]).face(C.orange, [m, 1.5, Z - 0.03], [m + 0.13, 2, Z - 0.03], [m - 0.13, 2, Z - 0.03]); for (const k of [-0.08, 0, 0.08]) s.bar([m + k * 0.5, 1.99, Z - 0.034], [m + k, 2.17, Z - 0.034], 0.035, C.leaf) }
    else if (i === 2) { for (let k = 0; k < 5; k++) disc(-0.2 + k * 0.1, 1.84 + Math.abs(k - 2) * 0.03, 0.065, '#6cc06f', 0.034); s.bar([m - 0.3, 1.88, Z - 0.03], [m, 1.74, Z - 0.03], 0.05, C.leaf).bar([m, 1.74, Z - 0.03], [m + 0.3, 1.88, Z - 0.03], 0.05, C.leaf) }
    else if (i === 3) for (let k = 0; k < 7; k++) { const a = -0.9 + k * 0.3; s.bar([m + Math.sin(a) * 0.3, 2.12 - Math.cos(a) * 0.42, Z - 0.03], [m + Math.sin(a + 0.3) * 0.3, 2.12 - Math.cos(a + 0.3) * 0.42, Z - 0.03], 0.12 - Math.abs(k - 3) * 0.02, C.yellow) }
    else { disc(0, 1.85, 0.2, C.leaf); disc(0, 1.85, 0.17, '#e4573f', 0.032); for (let k = 0; k < 5; k++) disc(-0.08 + (k % 3) * 0.08, 1.78 + (k % 2) * 0.1, 0.016, C.dark, 0.034) }
  }
  if (closed) {
    // The caretaker's mop, bucket and sign, below the board.
    s.drum([8.75, 0, 1.55], 0.13, 0.17, 0.3, C.yellow, 12).drum([8.75, 0.27, 1.55], 0.14, 0.14, 0.01, '#8fc7d8', 12).bar([8.78, 0.2, 1.55], [9.3, 1.1, 1.35], 0.03, C.woodLight).ball([8.77, 0.27, 1.55], 0.09, C.white)
    for (const n of [-1, 1]) s.face(C.yellow, [8.6 + n * 0.15, 0, 2.02 + n * 0.14], [8.6 + n * 0.15, 0, 2.02 + n * 0.14 + 0.3], [8.6, 0.62, 2.29], [8.6, 0.62, 2.05]).face(C.yellow, [8.6, 0.62, 2.05], [8.6, 0.62, 2.29], [8.6 + n * 0.15, 0, 2.02 + n * 0.14 + 0.3], [8.6 + n * 0.15, 0, 2.02 + n * 0.14])
  }
  // Spare stools, stacked.
  for (const x of [1.95, 6.35]) for (let i = 0; i < 4; i++) s.drum([x, 0.42 + i * 0.09, Z - 0.3], 0.15, 0.15, 0.035, C.orange, 12).drum([x, i ? 0.38 + i * 0.09 : 0, Z - 0.3], 0.02, 0.02, i ? 0.05 : 0.42, C.steel, 6)
  return s
}

/** A stool upside down on a table. */
const upturned = (s: Shapes, x: number, z: number, sides = 12) => s.drum([x, 0, z], STOOL.r, STOOL.r, STOOL.seat, C.orange, sides).drum([x, STOOL.seat, z], STOOL.leg, STOOL.leg, STOOL.top - FLOOR - STOOL.seat, C.steel, 6)
/** A table and its stools. y is 0 on top of the table. */
function table(s: Shapes, at: [number, number], z = 0, closed = false) {
  const [a, b] = at, half = TABLE.wide / 2
  s.box([a, b, -TABLE.thick, 0, z - half, z + half], '#2f7ea0', '#4aa3c0').box([a + 0.1, b - 0.1, -0.09, -TABLE.thick, z - 0.3, z + 0.3], C.slate)
  for (const x of [a + 0.3, b - 0.3]) for (const n of [-0.25, 0.25]) s.box([x - 0.03, x + 0.03, FLOOR, -0.06, z + n - 0.03, z + n + 0.03], C.steel)
  for (const [x, n] of stools(at)) if (closed) upturned(s, x, z + Math.sign(n) * 0.19, 9); else s.drum([x, STOOL.top - 0.035, z + n], STOOL.r, STOOL.r, 0.035, C.orange, z ? 9 : 12).drum([x, FLOOR, z + n], 0.02, 0.02, STOOL.top - 0.035 - FLOOR, C.steel, z ? 4 : 6)
}
/** Somebody's lunch. Nothing on a tray stands much higher than its rim, so the ball rolls over all of it. */
function tray(s: Shapes, { x, z, size: [long, high, wide] }: Lunch, dish: number) {
  const a = x - long / 2, b = x + long / 2, e = z - wide / 2, f = z + wide / 2, t = 0.012, y = high - 0.006, body = ['#e0a63a', '#8fc5b0', '#ee8fae'][dish % 3]!
  s.box([a, b, 0, y, e, f], body)
  for (const rim of [[a, b, y, high, e, e + t], [a, b, y, high, f - t, f], [a, a + t, y, high, e + t, f - t], [b - t, b, y, high, e + t, f - t]] as Box[]) s.box(rim, body)
  const u = x + 0.01, w = z - wide * 0.14, r = Math.min(long, wide) * 0.37, random = mulberry32(dish + 3)
  s.drum([u, y, w], r * 0.7, r, 0.006, C.white, 20).add(new CircleGeometry(r * 0.78, 20).rotateX(-Math.PI / 2).translate(u, y + 0.0064, w), '#eee7d4')
  const pea = (px: number, pz: number) => s.add(new IcosahedronGeometry(0.009, 0).translate(px, y + 0.008, pz), C.leaf)
  if (dish === 0) { for (let i = 0; i < 4; i++) s.bar([u - 0.06 + i * 0.024, y + 0.013, w - 0.05], [u - 0.052 + i * 0.024, y + 0.013, w + 0.03], 0.016, i % 2 ? '#e08a3c' : '#d9772f'); for (let i = 0; i < 12; i++) pea(u + 0.045 + random() * 0.035, w - 0.04 + random() * 0.08) }
  else if (dish === 1) { s.add(new CylinderGeometry(0.045, 0.055, 0.012, 9).translate(u - 0.03, y + 0.012, w - 0.02), '#f3dfa6'); for (const k of [0, 1]) s.bar([u + 0.02 + k * 0.02, y + 0.015, w - 0.05], [u + 0.045 + k * 0.02, y + 0.015, w + 0.035], 0.019, '#a8593a'); for (let i = 0; i < 9; i++) pea(u - 0.05 + random() * 0.06, w + 0.04 + random() * 0.03) }
  else { for (let i = 0; i < 9; i++) s.bar([u - 0.06 + random() * 0.04, y + 0.012 + (i % 3) * 0.003, w - 0.05 + random() * 0.08], [u + random() * 0.05, y + 0.012 + (i % 2) * 0.004, w - 0.05 + random() * 0.09], 0.011, C.yellow); s.add(new CylinderGeometry(0.024, 0.034, 0.013, 7).scale(1.7, 1, 1).translate(u + 0.045, y + 0.012, w + 0.02), '#d98a3f') }
  // A pudding, and a knife and fork.
  s.box([a + 0.04, a + long * 0.42, y, y + 0.004, f - wide * 0.3, f - 0.035], C.white).box([a + 0.055, a + long * 0.42 - 0.015, y + 0.004, y + 0.012, f - wide * 0.3 + 0.015, f - 0.05], ['#ee8fae', '#a8593a', '#8a6fc0'][dish % 3]!)
  for (const [i, k] of [0.06, 0.085].entries()) s.box([b - long * 0.42, b - 0.035, y, y + 0.003, f - k - 0.004 - i * 0.006, f - k + 0.004], '#dfe5e2')
}
/** Six small cartons of milk in a row. */
function cartons(s: Shapes, { x, z, size: [long, high, wide] }: Lunch) {
  const n = 6, each = wide / n, a = x - long / 2 + 0.003, b = x + long / 2 - 0.003, neck = high * 0.72
  for (let i = 0; i < n; i++) {
    const e = z - wide / 2 + i * each + 0.002, f = e + each - 0.004, blue = i % 2 ? '#5fb0df' : C.blue
    s.box([a, b, 0, neck, e, f], C.white).box([a - 0.0008, b + 0.0008, 0.018, neck * 0.62, e - 0.0008, f + 0.0008], blue)
    s.face(blue, [a, neck, f], [x, high - 0.012, f], [x, high - 0.012, e], [a, neck, e]).face(blue, [b, neck, e], [x, high - 0.012, e], [x, high - 0.012, f], [b, neck, f]).face(C.white, [b, neck, f], [x, high - 0.012, f], [a, neck, f]).face(C.white, [a, neck, e], [x, high - 0.012, e], [b, neck, e]).box([x - 0.003, x + 0.003, high - 0.014, high, e, f], C.white)
  }
}
/** A juice box with a straw, a pale band and a picture of what's in it on both sides. Its foot is at the origin. */
function juice() {
  const s = new Shapes(), { long, high, wide } = JUICE, a = long / 2, w = wide / 2
  s.box([-a, a, 0, high, -w, w], C.orange, '#fbe3b0').box([-a - 0.0007, a + 0.0007, 0.03, 0.088, -w - 0.0007, w + 0.0007], C.white).box([-a - 0.0005, a + 0.0005, 0, 0.012, -w - 0.0005, w + 0.0005], '#d9632a')
  for (const n of [-1, 1]) {
    s.add(new CircleGeometry(0.02, 12).rotateY(n * Math.PI / 2).translate(n * (a + 0.0014), 0.057, 0), '#f59a2f')
    const x = n * (a + 0.0018), leaf: Vec[] = [[x, 0.076, 0], [x, 0.087, 0.003], [x, 0.083, 0.015]]
    s.face(C.leaf, ...leaf).face(C.leaf, ...leaf.reverse())
  }
  s.bar([0, high, 0.012], [0, high + 0.045, 0.016], 0.0065, C.white).bar([0, high + 0.045, 0.016], [-0.01, high + 0.062, 0.042], 0.0065, C.white)
  for (const y of [0.008, 0.024, 0.038]) s.bar([0, high + y, 0.0125 + y * 0.09], [0, high + y + 0.006, 0.013 + y * 0.09], 0.0069, C.red)
  return s
}
/** A sign with a title and some lines below it. */
function sign([title, ...lines]: string[], wide: number, high: number, back: string, ink: string) {
  const canvas = document.createElement('canvas'), k = 300, pen = canvas.getContext('2d')!
  canvas.width = wide * k; canvas.height = high * k
  pen.fillStyle = back; pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.fillStyle = ink; pen.textAlign = 'center'
  const write = (text: string, y: number, size: number) => { pen.font = `600 ${size * k}px Outfit, sans-serif`; pen.fillText(text, canvas.width / 2, y * k, canvas.width * 0.92) }
  const size = high / (lines.length + 2.4)
  write(title!, size * 1.35, size * 1.05); lines.forEach((text, i) => write(text, size * (2.55 + i * 0.95), size * 0.68))
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace; map.anisotropy = 8
  return new Mesh(new PlaneGeometry(wide, high), new MeshBasicMaterial({ map }))
}

/** Drops of juice from each straw. Each leaves at its own moment, one way or another. */
const DROPS = 40
const GRAVITY = 9.81
const jet = Array.from({ length: DROPS }, (_, i) => { const random = mulberry32(i + 40), pulse = i / DROPS; return { at: 0.95 * pulse, up: 1.68 - 0.6 * pulse + random() * 0.14, along: (random() - 0.5) * 0.2, across: 0.72 + random() * 0.2 - 0.2 * pulse, size: 0.0055 + random() * 0.0055 } })
const tip = new Vector3(), speed = new Vector3(), turned = new Quaternion(), shape = new Vector3(), matrix = new Matrix4(), upright = new Quaternion()

/** The canteen, in flat colours and few shapes, so that the paper is what you look at. */
export class CanteenView {
  readonly root = new Group()
  private day: Day
  private light = new DirectionalLight('#ffe2a8', 2.75)
  private spot: Mesh<PlaneGeometry, MeshBasicMaterial>
  private shafts: Mesh
  private boxes: { hinge: Group; body: Group; way: [number, number] }[]
  private drops = new InstancedMesh(new IcosahedronGeometry(1, 0), low({ vertexColors: false, color: '#ffa02e' }), DROPS * 2)

  constructor(id: DayId, coarse: boolean) {
    const day: Day = this.day = DAYS[id], s = new Shapes(), glass = new Shapes()
    const room = shell(day.closed).mesh(low()), boards = floor().mesh(low()), more = dressing(day.closed).mesh(low())
    for (const m of [room, boards, more]) { m.position.y = FLOOR; m.receiveShadow = true }
    // The lunch, on your tables and everybody else's.
    for (const at of day.tables) table(s, at)
    const jug = (x: number, z: number, r = 0.055, high = 0.2) => { s.bar([x, high * 0.8, z + r], [x, high * 0.74, z + r + 0.035], 0.014, C.white).bar([x, high * 0.74, z + r + 0.035], [x, high * 0.3, z + r + 0.03], 0.014, C.white).bar([x, high * 0.3, z + r + 0.03], [x, high * 0.24, z + r - 0.006], 0.014, C.white); glass.drum([x, 0.002, z], r * 0.86, r * 0.9, high * 0.66, '#4db4e6', 14).drum([x, 0, z], r * 0.94, r, high, '#cdeefb', 14) }
    let dish = Object.keys(DAYS).indexOf(id)
    for (const lunch of day.lunch) if (lunch.prop === 'tray') tray(s, lunch, dish++ % 3); else if (lunch.prop === 'jug') jug(lunch.x, lunch.z); else if (lunch.prop === 'stool') upturned(s, lunch.x, lunch.z); else cartons(s, lunch)
    for (const row of [-2.15, 2.15]) for (let i = 0; i < 5; i++) {
      const from = -2.4 + i * 2.3 + (row > 0 ? 0.3 : 0)
      table(s, [from, from + 1.8], row, day.closed)
      if (day.closed) continue
      if ((i + (row > 0 ? 1 : 0)) % 3 !== 2) tray(s, { prop: 'tray', x: from + 0.5 + (i % 2) * 0.6, z: row + (i % 2 ? -0.13 : 0.13), size: [0.3, 0.036, 0.4] }, (i + 1) % 3)
      if (i % 2) jug(from + 0.9, row)
      if (i % 3 === 0) s.box([from + 1.42, from + 1.468, 0, 0.128, row + 0.1, row + 0.166], [C.leaf, C.orange, C.red][i % 3]!, '#fbe3b0')
    }
    for (const { what, x, z, r } of day.spills) {
      const random = mulberry32(Math.round(x * 100)), n = 22, edge = Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, q = r * (0.95 + 0.09 * Math.sin(a * 3 + x) + random() * 0.05); return [x + Math.cos(a) * q, z + Math.sin(a) * q] as const }), [top, rim] = { custard: ['#ffd65c', '#e8b32f'], milk: ['#ffffff', '#d5e6ea'], polish: ['#8fd3df', '#c9eef2'] }[what] as [string, string]
      edge.forEach(([a, c], i) => { const [b, d] = edge[(i + 1) % n]!; s.face(top, [x, 0.005, z], [b, 0.004, d], [a, 0.004, c]).face(rim, [a, 0.004, c], [b, 0.004, d], [b + (b - x) * 0.03, 0.0004, d + (d - z) * 0.03], [a + (a - x) * 0.03, 0.0004, c + (c - z) * 0.03]) })
    }
    const things = s.mesh(low()), jugs = glass.mesh(low({ transparent: true, opacity: 0.6, depthWrite: false }))
    things.castShadow = things.receiveShadow = more.castShadow = jugs.castShadow = true; jugs.renderOrder = 3

    this.boxes = [-1, 1].map(side => {
      const hinge = new Group(), body = new Group(), mesh = juice().mesh(low())
      mesh.castShadow = mesh.receiveShadow = true; mesh.scale.z = -side // The straws point across the goal.
      ;(mesh.material as MeshLambertMaterial).side = DoubleSide
      body.add(mesh); hinge.add(body); hinge.position.set(day.goal.x, 0, day.goal.z + side * (day.goal.gap + JUICE.wide) / 2)
      this.root.add(hinge)
      return { hinge, body, way: [1, 0] }
    })

    const menu = sign([day.name, ...day.menu], 1.56, 1.04, C.board, '#e6f2ea'), please = sign(['Thank you', 'Please leave the tables', 'as you found them'], 1.3, 0.72, '#fbf7ea', C.slate)
    menu.rotation.y = -Math.PI / 2; menu.position.set(X1 - 0.034, FLOOR + 1.7, 1.66); please.rotation.y = Math.PI / 2; please.position.set(X0 + 0.03, FLOOR + 1.75, 2)

    this.shafts = this.beams()
    this.light.castShadow = true; this.light.shadow.mapSize.setScalar(coarse ? 2048 : 3072)
    this.root.add(room, boards, more, things, jugs, menu, please, this.shafts, new HemisphereLight('#f1f8f3', '#ecc9a0', 2.2), this.light, this.light.target)
    this.focus(false)

    // A soft spot straight below the ball, so that you can judge its height.
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d')!
    canvas.width = canvas.height = 64
    const fade = pen.createRadialGradient(32, 32, 2, 32, 32, 32)
    fade.addColorStop(0, 'rgb(28 34 48 / 1)'); fade.addColorStop(0.5, 'rgb(28 34 48 / 0.45)'); fade.addColorStop(1, 'rgb(28 34 48 / 0)')
    pen.fillStyle = fade; pen.fillRect(0, 0, 64, 64)
    const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace
    this.spot = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))
    this.spot.visible = false
    this.drops.frustumCulled = this.drops.visible = false
    this.root.add(this.spot, this.drops)
  }

  /** Faint shafts of light from each window down to the floor. */
  private beams() {
    const s = new Shapes(), land = (x: number, y: number): Vec => [x - SUN.x / SUN.y * y, 0.02, -Z - SUN.z / SUN.y * y]
    for (const [from, to] of WINDOWS) {
      const [a, b, c, d]: Vec[] = [[from, SILL, -Z], [to, SILL, -Z], [to, LINTEL, -Z], [from, LINTEL, -Z]], [e, f, g, h] = [land(from, SILL), land(to, SILL), land(to, LINTEL), land(from, LINTEL)]
      s.face('#fff', a!, b!, f, e).face('#fff', b!, c!, g, f).face('#fff', c!, d!, h, g).face('#fff', d!, a!, e, h)
    }
    const mesh = s.mesh(new MeshBasicMaterial({ color: '#ffdf9e', transparent: true, opacity: 0.045, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }))
    mesh.position.y = FLOOR; mesh.renderOrder = 2
    return mesh
  }
  /** Spreads the shadow map along your tables, or squeezes it onto the sheet, where every crease needs a crisp one. */
  focus(near: boolean) {
    const { light } = this, { camera } = light.shadow, end = this.day.tables.at(-1)![1] + 0.8, at = near ? new Vector3(START, 0, 0) : new Vector3((end - 0.6) / 2, 0, 0)
    this.shafts.visible = !near
    light.target.position.copy(at); light.position.copy(at).addScaledVector(SUN, 14)
    // It's as long as the tables, and turned to run along them.
    light.shadow.camera.up.set(0, 0, 1)
    const right = new Vector3(0, 0, 1).cross(SUN).normalize(), up = SUN.clone().cross(right), sides = [Infinity, -Infinity, Infinity, -Infinity]
    if (near) sides.splice(0, 4, -0.5, 0.5, -0.5, 0.5)
    else for (const x of [-0.6, end]) for (const y of [FLOOR, 0.6]) for (const z of [-1.4, 1.4]) { const p = new Vector3(x, y, z).sub(at), a = p.dot(right), b = p.dot(up); sides[0] = Math.min(sides[0]!, a); sides[1] = Math.max(sides[1]!, a); sides[2] = Math.min(sides[2]!, b); sides[3] = Math.max(sides[3]!, b) }
    ;[camera.left, camera.right, camera.bottom, camera.top] = sides as [number, number, number, number]
    camera.near = 1; camera.far = 28; camera.updateProjectionMatrix()
    light.shadow.bias = near ? -0.0001 : -0.0003; light.shadow.normalBias = near ? 0.0006 : 0.003; light.shadow.radius = near ? 3 : 1.8
  }
  /** Moves the soft spot below the ball: onto the table, or the floor if there's no table there. */
  below([x, y, z]: Vec, on: boolean) {
    const { spot } = this, foot = Math.abs(z) < TABLE.wide / 2 && this.day.tables.some(([a, b]) => x > a && x < b) ? 0 : FLOOR, up = y - foot
    spot.visible = on && up > RADIUS + 0.02
    spot.position.set(x, foot + 0.006, z); spot.scale.setScalar(0.1 + up * 0.08); spot.material.opacity = Math.max(0.14, 0.62 - up * 0.35)
  }
  /** The juice boxes, standing or falling over. */
  posts(posts: Post[]) {
    posts.forEach(({ way, fall, stands: [a, b, , , e, f] }, i) => {
      const box = this.boxes[i]!, long = (b - a) / 2, wide = (f - e) / 2
      if (way) box.way = way
      // It tips over its far edge.
      const [n, m] = box.way, turn = fall * fall * Math.PI / 2, x = n * long, z = m * wide
      box.hinge.position.set((a + b) / 2 + x, 0, (e + f) / 2 + z); box.body.position.set(-x, 0, -z)
      box.hinge.rotation.set(m * turn, 0, -n * turn)
    })
  }
  /** Juice squirting from both straws, and where it lands. `t` is the seconds since the goal, or less than 0 for none. */
  squirt(t: number) {
    const { drops } = this
    drops.visible = t > 0
    if (t <= 0) return
    this.boxes.forEach(({ body }, side) => {
      const across = side ? -1 : 1
      body.updateWorldMatrix(true, false); body.getWorldQuaternion(turned)
      jet.forEach((drop, i) => {
        body.localToWorld(tip.set(-0.01, JUICE.high + 0.062, across * 0.042)); speed.set(drop.along, drop.up, across * drop.across).applyQuaternion(turned)
        const lands = (foot: number) => (speed.y + Math.sqrt(speed.y ** 2 + 2 * GRAVITY * Math.max(0, tip.y - foot))) / GRAVITY, on = lands(0), x = tip.x + speed.x * on
        const foot = Math.abs(tip.z + speed.z * on) < TABLE.wide / 2 && this.day.tables.some(([a, b]) => x > a && x < b) ? 0 : FLOOR, end = lands(foot), age = t - drop.at, time = Math.min(end, age)
        shape.setScalar(age > 0 ? drop.size : 0)
        // A drop that has landed is a splash.
        if (age >= end) shape.set(drop.size * 1.9, 0.0012, drop.size * 1.9)
        tip.addScaledVector(speed, time); tip.y = age >= end ? foot + 0.001 : tip.y - GRAVITY / 2 * time ** 2
        drops.setMatrixAt(side * DROPS + i, matrix.compose(tip, upright, shape))
      })
    })
    drops.instanceMatrix.needsUpdate = true
  }
  dispose() {
    this.root.removeFromParent()
    this.root.traverse(o => { if (o instanceof Mesh) { o.geometry.dispose(); const m = o.material as MeshLambertMaterial; m.map?.dispose(); m.dispose() } })
    this.light.shadow.map?.dispose(); this.light.dispose()
  }
}
