import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { WHO, aiming } from './aim.mjs'
import { modules } from './harness.mjs'

const { server, result: [Days, Ball, Play, Noise] } = await modules(['sim/Days', 'sim/Ball', 'sim/Play', 'sim/Noise'])
after(() => server.close())
const median = (day, px, most) => { const { game } = aiming({ Ball, Days, Noise, Play }), n = Array.from({ length: 9 }, () => game(day, px).flicks).sort((a, b) => a - b); assert.ok(n[8] <= most, `${day.name}: ${n}`); return n[4] }

test('every day can be won by a careful player within 8 flicks and a casual one within 12, and the end of the week is harder than Monday', () => {
  const careful = Object.values(Days.DAYS).map(day => median(day, WHO.careful, 8)), casual = Object.values(Days.DAYS).map(day => median(day, WHO.casual, 12))
  for (const late of [4, 5]) assert.ok(careful[late] > careful[0] && casual[late] > casual[0], `${careful} | ${casual}`)
})
