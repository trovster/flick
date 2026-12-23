import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { aiming } from './aim.mjs'
import { modules } from './harness.mjs'

const { server, result: [D, B, P, N, I] } = await modules(['sim/Days', 'sim/Ball', 'sim/Play', 'sim/Noise', 'game/Input'])
after(() => server.close())
const { DAYS, DAY_IDS } = D, days = DAY_IDS.map(id => [id, DAYS[id]]), { attempt, random } = aiming({ Ball: B, Days: D, Noise: N, Play: P })
const table = { ...DAYS.monday, tables: [[-20, 20]], goal: { x: 15, z: 0, gap: 0.3 } }
/** Plays until you can flick again, or it's through. */
const turn = (play, aim) => { const seen = []; assert.ok(play.flick(aim)); for (let i = 0; i < 900 && play.phase !== 'ready' && play.phase !== 'done'; i++) { play.step(); seen.push(...play.read().map(e => e.type)) } assert.ok(['ready', 'done'].includes(play.phase)); return seen }
const place = (play, x, z = 0, y = B.RADIUS) => { play.ball.p = [x, y, z]; play.ball.was = [x, y, z]; play.facing = Math.atan2(play.day.goal.z - z, play.day.goal.x - x) }

test('a flick lands where its length says, and always stops', () => {
  for (const power of [0, 0.2, 0.5, 0.8, 1]) {
    const ball = B.rest(0)
    let landed, last = 0
    B.launch(ball, power, 0)
    for (let i = 0; i < 480 && !ball.asleep; i++) { B.step(ball, D.solids(table), [], what => { if (what === 'table') landed ??= last }); last = ball.p[0] }
    assert.ok(Math.abs(landed - B.reach(power)) < 0.08, `${power}: ${landed}, not ${B.reach(power)}`); assert.ok(ball.asleep)
  }
})
test('a swipe sets how far by its length and the aim by its slant, and the wrong way is no flick', () => {
  for (const height of [852, 393]) for (const [share, slant] of [[0.4, 0.3], [0.5, -0.2], [1, 0]]) {
    const long = Math.min(P.FULL[0], P.FULL[1] * height) * share, { power, heading } = P.stroke(Math.sin(slant) * long, -Math.cos(slant) * long, height)
    assert.ok(Math.abs(power - share) < 1e-9 && Math.abs(heading - slant / 2) < 1e-9)
  }
  assert.equal(P.stroke(0, 100, 852), undefined); assert.equal(P.stroke(3, -5, 852), undefined)
})
test('spilt custard stops the ball and spilt milk lets it roll on', () => {
  const roll = spills => { const ball = B.rest(0); ball.asleep = false; ball.v = [1.2, 0, 0]; for (let i = 0; i < 480; i++) B.step(ball, D.solids(table), spills); return ball.p[0] }
  const dry = roll([]), custard = roll([{ what: 'custard', x: 0.1, z: 0, r: 0.16 }]), milk = roll([{ what: 'milk', x: 0.1, z: 0, r: 0.16 }])
  assert.ok(custard < dry - 0.05 && milk > dry + 0.05, `${custard}, ${dry}, ${milk}`)
})

test('it counts from both sides and at any height, and not outside the juice boxes', () => {
  const { goal } = DAYS.monday, through = (x, z, power, heading = 0) => { const play = new P.Play(DAYS.monday); place(play, x, z); return turn(play, { power, heading }).includes('goal') }
  assert.ok(through(goal.x - 0.5, 0, 0.2)); assert.ok(through(goal.x + 0.15, 0, 0), 'from behind'); assert.ok(through(goal.x - 1.2, 0, 1), 'high over the top')
  const play = new P.Play(DAYS.monday), out = goal.gap / 2 + D.JUICE.wide + 0.05
  place(play, goal.x - 0.5, out); play.facing = 0
  assert.ok(!turn(play, { power: 0.3, heading: 0 }).includes('goal'))
})
test('a hard hit knocks a juice box over, away from the ball, and it stands up again', () => {
  const { goal } = DAYS.monday, z = goal.gap / 2 + D.JUICE.wide / 2, play = new P.Play(DAYS.monday)
  place(play, goal.x - 0.5, z); play.facing = 0
  play.flick({ power: 0.12, heading: 0 })
  const seen = []; let down
  for (let i = 0; i < 900 && play.phase !== 'ready'; i++) { play.step(); seen.push(...play.read().map(e => e.type)); const post = play.posts.find(p => p.way); if (post) down ??= [...post.way] }
  assert.ok(seen.includes('topple'), String(seen)); assert.deepEqual(down, [1, 0])
  for (const post of play.posts) { assert.equal(post.way, undefined); assert.equal(post.solid.box, post.stands) }
})
test('falling off puts the ball back, and still counts', () => {
  const play = new P.Play(DAYS.monday), from = [...play.ball.p]
  assert.ok(turn(play, { power: 1, heading: 0.7 }).includes('off'))
  assert.deepEqual(play.ball.p, from); assert.equal(play.flicks, 1); assert.equal(play.phase, 'ready')
})
test('a best only ever goes down, and nothing happens to a ball that is moving or through', () => {
  for (const [before, after] of [[0, 1], [1, 1], [4, 1]]) {
    const play = new P.Play(DAYS.monday, before)
    place(play, DAYS.monday.goal.x - 0.5)
    assert.equal(turn(play, { power: 0.2, heading: 0 }).includes('best'), before !== 1); assert.equal(play.best, after); assert.equal(play.flick({ power: 0.5, heading: 0 }), false)
  }
  const play = new P.Play(DAYS.monday)
  play.flick({ power: 0.5, heading: 0 }); play.step()
  assert.equal(play.flick({ power: 0.5, heading: 0 }), false); assert.equal(play.flicks, 1)
})

/** Every flick worth trying from a place. */
const flicks = function* (day, from) { for (let power = 0; power <= 1; power += 0.05) for (let heading = -0.75; heading <= 0.751; heading += 0.15) yield attempt(day, from, { power, heading }) }
const nearer = (day, from, by = 0) => { for (const f of flicks(day, from)) if (f.worth > by) return true; return false }
for (const [id, day] of days) test(`${day.name}: from anywhere on the tables, you can get nearer the goal in one flick, or in two if you're up against something`, () => {
  let against = 0, tried = 0
  for (const [a, b] of day.tables) for (let x = a + 0.05; x < b; x += 0.21) for (const z of [-0.34, -0.17, 0, 0.17, 0.34]) {
    // Not from inside something.
    if ([...D.solids(day).slice(day.tables.length), ...D.juice(day).map(box => ({ box }))].some(({ box: [p, q, , , r, s] }) => x > p - 0.034 && x < q + 0.034 && z > r - 0.034 && z < s + 0.034)) continue
    tried++
    if (nearer(day, [x, B.RADIUS, z])) continue
    against++
    let out = false
    for (const f of flicks(day, [x, B.RADIUS, z])) if (f.end === 'on' && nearer(day, f.p, Math.max(0, -f.worth))) { out = true; break }
    assert.ok(out, `${id}: stuck at ${x.toFixed(2)}, ${z}`)
  }
  assert.ok(against <= tried * 0.06, `${against} of ${tried}`)
})
test('600 random flicks all stop within 8 s, on a table or the floor and never inside anything', () => {
  for (let i = 0; i < 600; i++) {
    const day = days[i % days.length][1], play = new P.Play(day), [a, b] = day.tables[i % day.tables.length]
    place(play, a + 0.1 + random() * (b - a - 0.2), (random() - 0.5) * 0.7, 0.3)
    play.ball.asleep = false
    play.flick({ power: random(), heading: (random() - 0.5) * 1.5 })
    let t = 0
    for (; play.phase === 'moving' && t < 9; t += B.STEP) play.step()
    const { p, asleep } = play.ball
    assert.ok(p.every(Number.isFinite) && t < 7.9, `${day.name}: ${t} s at ${p}`)
    if (play.phase !== 'next') continue
    assert.ok(asleep && p[1] > 0, String(p))
    for (const { box: [c, d, e, f, g, h] } of [...D.solids(day), ...play.posts.map(post => post.solid)]) assert.ok(!(p[0] > c && p[0] < d && p[1] > e && p[1] < f && p[2] > g && p[2] < h), `${day.name}: inside something at ${p}`)
  }
})
test('a flick counts even if the game stutters, but not if the finger stops first', () => {
  const at = (time, y) => ({ x: 0, y, time }), quick = [0, 20, 40, 60, 80, 100].map(t => at(t, -t * 1.5))
  assert.ok(I.pace(quick, at(108, -150)) > 1); assert.ok(I.pace(quick.slice(0, 3), at(48, -60)) > 1)
  assert.ok(I.pace([at(0, 0), at(108, -150)], at(116, -150)) > 1, 'one long stutter')
  assert.equal(I.pace(quick, at(400, -150)), 0); assert.equal(I.pace([at(0, 0)], at(300, 0)), 0)
})
