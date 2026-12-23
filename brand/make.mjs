// Draws public/assets/ui/logo.svg and brand/icon.svg from the same crumpled ball and juice boxes: node brand/make.mjs
import { writeFileSync } from 'node:fs'
const CREAM = '#fff8e8', PAGE = '#b23a2e'
const line = (...p) => 'M' + p.map(([x, y]) => `${+x.toFixed(1)} ${+y.toFixed(1)}`).join('L')
/** Moves a drawing's points. */
const at = (x, y) => (...p) => p.map(([a, b]) => [x + a, y + b])
// Letters folded out of one long strip, on a grid from 0 to 1, as in Whoosh and Crumple Zone.
const LETTERS = {
  F: [56, [[1, 0], [0, 0], [0, 1]], [[0, 0.5], [0.82, 0.5]]],
  L: [54, [[0, 0], [0, 1], [1, 1]]],
  I: [0, [[0, 0], [0, 1]]],
  C: [66, [[1, 0], [0.3, 0], [0, 0.28], [0, 0.72], [0.3, 1], [1, 1]]],
  K: [66, [[0, 0], [0, 1]], [[1, 0], [0, 0.64]], [[0.36, 0.41], [1, 1]]],
}
/** A word that fills a width exactly. */
const word = (text, x, y, wide, high, gap) => {
  const k = (wide - gap * (text.length - 1)) / [...text].reduce((n, c) => n + LETTERS[c][0], 0)
  return [...text].map(c => { const [w, ...lines] = LETTERS[c], d = lines.map(l => line(...l.map(([a, b]) => [x + a * w * k, y + b * high]))).join(''); x += w * k + gap; return d }).join('')
}
/** A crumpled ball: an uneven outline, and the creases inside it. The same one as in Crumple Zone's logo. */
const ball = (x, y, r) => {
  const p = ([a, b]) => [x + a * r, y + b * r], edge = [[-0.3, -0.98], [0.42, -0.9], [0.98, -0.28], [0.86, 0.5], [0.22, 1], [-0.56, 0.86], [-1, 0.2], [-0.84, -0.52]].map(p), [a, b] = [p([-0.16, -0.16]), p([0.34, 0.22])]
  return line(...edge, edge[0]) + line(edge[0], a, edge[6]) + line(a, b, edge[2]) + line(b, edge[4])
}
/** A juice box with a bent straw. `s` mirrors it. */
const juice = (x, y, wide, high, s, few = false) => {
  const p = at(x, y), lid = high * 0.24
  return line(...p([0, 0], [wide, 0], [wide, high], [0, high], [0, 0])) + (few ? '' : line(...p([0, lid], [wide, lid]))) + line(...p([wide / 2, 0], [wide / 2 + s * wide * 0.12, -high * 0.24], [wide / 2 + s * wide * 0.5, -high * 0.32]))
}
const WIDE = 800, HIGH = 330
const letters = word('FLICK', 22, 176, 500, 130, 34)
const mark = ball(684, 92, 42) + juice(572, 206, 62, 100, -1) + juice(734, 206, 62, 100, 1)
// The way it was flicked: up over the word and down between the juice boxes.
const trail = 'M36 128C190 6 480 -22 628 58'
const icon = ball(256, 164, 112) + juice(44, 312, 122, 152, -1, true) + juice(346, 312, 122, 152, 1, true)
writeFileSync(new URL('../public/assets/ui/logo.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDE} ${HIGH}" width="${WIDE}" height="${HIGH}"><g fill="none" stroke="${CREAM}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"><path d="${letters}"/><path stroke-width="8" d="${mark}"/><path d="${trail}" stroke-dasharray="1 24"/></g></svg>\n`)
writeFileSync(new URL('icon.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path fill="${PAGE}" d="M0 0h512v512H0z"/><path fill="none" stroke="${CREAM}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round" d="${icon}"/></svg>\n`)
