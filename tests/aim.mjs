// Plays the game like people who can see what to do but don't flick exactly as they meant to. How unsteady they are is a guess.
export const WHO = { careful: 10, casual: 16 }
export function aiming({ Ball: B, Days: D, Noise: N, Play: P }, seed = 7) {
  const random = N.mulberry32(seed), normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random())
  const solids = new Map(), all = day => { if (!solids.has(day)) solids.set(day, [...D.juice(day).map(box => ({ what: 'carton', box })), ...D.solids(day)]); return solids.get(day) }
  /** Tries a flick from a place, with the juice boxes standing still. */
  const attempt = (day, from, { power, heading }) => {
    const { goal } = day, ball = { ...B.rest(0), p: [...from], was: [...from] }, far = p => Math.hypot(goal.x - p[0], goal.z - p[2])
    B.launch(ball, N.clamp(power, 0, 1), Math.atan2(goal.z - from[2], goal.x - from[0]) + heading)
    for (let i = 0; i < 480 && !ball.asleep; i++) {
      B.step(ball, all(day), day.spills)
      const { p, was } = ball, over = (goal.x - was[0]) / (p[0] - was[0])
      if (over >= 0 && over < 1 && p[1] > 0 && Math.abs(was[2] + (p[2] - was[2]) * over - goal.z) < goal.gap / 2) return { end: 'goal', worth: 4 + far(from) }
      if (p[1] < -0.1) return { end: 'off', worth: -1.5 }
    }
    return { end: 'on', p: ball.p, worth: far(from) - far(ball.p) }
  }
  /** Someone who lets go within about `px` of where they meant to, at the end of a flick 170 pixels long. */
  const noisy = ({ power, heading }, px) => ({ power: N.clamp(power + normal() * px / P.FULL[0], 0, 1), heading: heading + normal() * px / 170 / 2 })
  /** Looks one flick ahead: tries a grid with a steady hand, then takes the one of the best dozen that does best with an unsteady one. */
  const choose = (day, from, px, tries = 6) => {
    const grid = []
    for (let power = 0.02; power <= 1; power += 0.07) for (let heading = -0.42; heading <= 0.421; heading += 0.07) grid.push({ power, heading, worth: attempt(day, from, { power, heading }).worth })
    return grid.sort((a, b) => b.worth - a.worth).slice(0, 12).map(aim => { let sum = 0; for (let i = 0; i < tries; i++) sum += attempt(day, from, noisy(aim, px)).worth; return { ...aim, sum } }).sort((a, b) => b.sum - a.sum)[0]
  }
  /** Plays a day through the real game. */
  const game = (day, px, most = 25) => {
    const play = new P.Play(day), seen = { off: 0, topple: 0 }
    let time = 0
    while (play.phase !== 'done' && play.flicks < most) {
      play.flick(noisy(choose(day, play.ball.p, px), px))
      while (play.phase !== 'ready' && play.phase !== 'done') { play.step(); time += B.STEP; for (const { type } of play.read()) if (type in seen) seen[type]++ }
    }
    return { flicks: play.flicks, time, ...seen }
  }
  return { attempt, noisy, choose, game, random }
}
