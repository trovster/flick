// The scene on the social card: a crumpled ball of paper on its way between two juice boxes. y is 0 on top of the tables.
import '@fontsource/outfit/latin-600.css'
import { description } from '../package.json'
import { IcosahedronGeometry } from 'three'
import { C, Shapes, Vector3, random, shaft, show, trail, turned, wall } from './kit.js'

document.querySelector('p').textContent = description
const FLOOR = -0.74, eye = [-0.62, 0.27, 0.3], s = new Shapes(), walls = new Shapes()

// The canteen: boards, two walls, and rows of tables with round stools.
for (let i = 0; i < 40; i++) for (let j = 0; j < 7; j++) s.face(C.boards[(i * 7 + j * 3) % 4], [j * 1.6 - 3 + (i % 3) * 0.5, FLOOR, i * 0.2 - 5], [j * 1.6 - 1.4 + (i % 3) * 0.5, FLOOR, i * 0.2 - 5], [j * 1.6 - 1.4 + (i % 3) * 0.5, FLOOR, i * 0.2 - 4.8], [j * 1.6 - 3 + (i % 3) * 0.5, FLOOR, i * 0.2 - 4.8])
wall(walls, { from: [-4, -3.4], to: [6.2, -3.4], floor: FLOOR, windows: [[1.4, 3.1, 1.45, 2.9], [3.7, 5.4, 1.45, 2.9], [6, 7.7, 1.45, 2.9], [8.2, 9.7, 1.45, 2.9]] })
wall(walls, { from: [6.2, -3.4], to: [6.2, 4], floor: FLOOR, paint: C.mintDark, brick: C.brickDark, spots: ['#c67059', '#ab5640'], seed: 3 })
const table = (x0, x1, z) => {
  s.box([x0, x1, -0.03, 0, z - 0.38, z + 0.38], '#2f7ea0', '#4aa3c0').box([x0 + 0.1, x1 - 0.1, -0.08, -0.03, z - 0.3, z + 0.3], C.slate)
  for (const x of [x0 + 0.3, x1 - 0.3]) s.box([x - 0.03, x + 0.03, FLOOR, -0.05, z - 0.28, z - 0.22], C.steel).box([x - 0.03, x + 0.03, FLOOR, -0.05, z + 0.22, z + 0.28], C.steel)
  for (let x = x0 + 0.25; x < x1; x += 0.44) for (const n of [-0.62, 0.62]) s.drum([x, -0.32, z + n], 0.15, 0.15, 0.035, C.orange, 16).drum([x, FLOOR, z + n], 0.02, 0.02, 0.42, C.steel, 8)
}
table(-1.5, 0.52, 0); table(0.78, 2.8, 0); table(3.2, 5.2, 0); for (const z of [-1.9, 1.9]) { table(-1.6, 0.6, z); table(1, 3, z); table(3.4, 5.4, z) }
// The hatch, where lunch comes from.
s.box([6.1, 6.2, 0.1, 1.15, -1.7, 1], C.slate).box([5.9, 6.2, 0.02, 0.1, -1.8, 1.1], C.cream).box([6.05, 6.12, 1.15, 1.45, -1.8, 1.1], C.cream)

/** A carton with a straw, a pale band and a picture of what's in it. The picture faces back down the table. */
const juice = (x, z, colour, dark, fruit) => {
  const w = 0.033, h = 0.128
  s.box([x - 0.024, x + 0.024, 0, h, z - w, z + w], colour, '#fbe3b0').box([x - 0.0247, x + 0.0247, 0.03, 0.088, z - w - 0.0007, z + w + 0.0007], C.white).box([x - 0.0245, x + 0.0245, 0, 0.012, z - w - 0.0005, z + w + 0.0005], dark)
  s.drum([x - 0.0252, 0.0588, z], 0.001, 0.001, 0.0004, fruit); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, b = a + Math.PI / 5; s.face(fruit, [x - 0.0256, 0.058, z], [x - 0.0256, 0.058 + Math.sin(a) * 0.02, z + Math.cos(a) * 0.02], [x - 0.0256, 0.058 + Math.sin(b) * 0.02, z + Math.cos(b) * 0.02]) }
  s.face(C.leaf, [x - 0.026, 0.077, z], [x - 0.026, 0.087, z + 0.004], [x - 0.026, 0.083, z + 0.015])
  s.bar([x, h, z + 0.012], [x, h + 0.045, z + 0.016], 0.0065, C.white).bar([x, h + 0.045, z + 0.016], [x - 0.01, h + 0.062, z + 0.042], 0.0065, C.white); for (const y of [0.008, 0.024, 0.038]) s.bar([x, h + y, z + 0.0125 + y * 0.09], [x, h + y + 0.006, z + 0.013 + y * 0.09], 0.0069, C.red)
}
juice(0.36, -0.205, C.orange, '#d9632a', '#f59a2f'); juice(0.36, 0.085, C.orange, '#d9632a', '#f59a2f')
// Somebody's lunch, on the next table.
s.box([1.02, 1.36, 0, 0.012, -0.27, 0.13], '#d9a94a', '#e8bd62').drum([1.18, 0.012, -0.05], 0.085, 0.11, 0.014, C.white, 20).ball([1.17, 0.034, -0.07], 0.03, C.leaf).ball([1.21, 0.034, -0.02], 0.026, C.leaf); for (let i = 0; i < 7; i++) s.bar([1.13 + i * 0.012, 0.03 + (i % 3) * 0.008, 0.0], [1.15 + i * 0.012, 0.034 + (i % 2) * 0.01, 0.05], 0.011, C.yellow)
s.ball([1.08, 0.042, 0.09], 0.032, '#c8402f').drum([1.62, 0, 0.18], 0.05, 0.058, 0.2, '#d8eef5', 14)

/** The crumpled ball, with the dents and creases of Crumple Zone's: flat faces with sharp edges between them, a few deep creases, and small folds all over. */
const next = random(11), way = () => { const y = next() * 2 - 1, a = next() * 7, r = Math.sqrt(1 - y * y); return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r) }
const faces = Array.from({ length: 30 }, () => ({ way: way(), far: 0.84 + next() * 0.2 })), creases = Array.from({ length: 15 }, () => ({ way: way(), middle: way(), deep: 0.1 + next() * 0.12 })), sheet = new IcosahedronGeometry(1, 7), corners = sheet.attributes.position, folds = new Map(), n = new Vector3()
for (let i = 0; i < corners.count; i++) {
  n.fromBufferAttribute(corners, i).normalize()
  const id = n.toArray().map(v => v.toFixed(4)).join(); if (!folds.has(id)) folds.set(id, new Vector3(next() - 0.5, next() - 0.5, next() - 0.5).multiplyScalar(0.09))
  let r = 1
  for (const f of faces) { const d = n.dot(f.way); if (d > 0.2) r = Math.min(r, f.far / d) }
  for (const c of creases) r -= c.deep * Math.exp(-((n.dot(c.way) / 0.075) ** 2)) * Math.min(1, Math.max(0, (n.dot(c.middle) + 0.1) / 0.7))
  corners.setXYZ(i, ...n.multiplyScalar(r).add(folds.get(id)).multiplyScalar(0.5).toArray())
}
const ball = new Shapes().add(sheet, '#fffaf0')
const at = [-0.05, 0.25, 0.108], path = Array.from({ length: 60 }, (_, i) => { const t = i / 59; return [-0.46 + (at[0] + 0.445) * t, 0.243 * (1.75 * t - 0.75 * t * t), 0.1 + (at[2] - 0.1) * t] })

show({
  add: [s.mesh(), walls.mesh({ shadow: false }), turned(ball.mesh(), at, 0.5, 0.35, 0.2, 0.092), trail(path.slice(0, 50), eye), shaft('#ffdf9e', 0.06, [[-0.3, 2.1, -3.38], [1.3, 2.1, -3.38], [3.2, FLOOR, 1.4], [1.6, FLOOR, 1.4]], [[2, 2.1, -3.38], [3.6, 2.1, -3.38], [5.5, FLOOR, 1.4], [3.9, FLOOR, 1.4]])],
  eye, look: [0.16, 0.112, -0.324], fov: 44, sky: '#d6f1ea', sun: { from: [-1.9, 3.6, -2.2], at: [0.6, 0, 0], wide: 3.6 },
})
