import { RADIUS, STEP, launch, rest, step } from './Ball.ts'
import type { Ball } from './Ball.ts'
import { START, juice, solids } from './Days.ts'
import type { Box, Day, Hit, Solid, Vec } from './Days.ts'
import { clamp } from './Noise.ts'

export interface Aim { /** 0 to 1. */ power: number; /** To the right of the goal, in radians. */ heading: number }
/** The longest swipe, in pixels and as a share of the screen's height. */
export const FULL = [380, 0.8] as const
/** The aim turns this much for each degree that the swipe does. */
const HEAD = 0.5
/** Swipes shorter than this many pixels are a change of mind. */
const LEAST = 14
/** The flick for a swipe on the screen, from its start to its end. */
export function stroke(dx: number, dy: number, height: number): Aim | undefined {
  const long = Math.hypot(dx, dy)
  if (long < LEAST || dy >= 0) return
  return { power: Math.min(1, long / Math.min(FULL[0], FULL[1] * height)), heading: Math.atan2(dx, -dy) * HEAD }
}

/** Seconds for the camera to face the goal again, for a ball that's fallen off to come back, and until a ball that won't stop has to. */
export const NEXT = 0.4
const FALL = 0.8
const LONGEST = 8
/** Metres a second. Anything quicker knocks a juice box over. */
const HARD = 1.7
/** Below this it isn't coming back. */
const OFF = -0.1

/** One of the juice boxes. */
export interface Post { solid: Solid; stands: Box; /** Which way it has been knocked over, along x and z. */ way?: [number, number]; /** From 0, standing, to 1, on its side. */ fall: number }
export type Happening = Hit | 'flick' | 'topple' | 'off' | 'goal' | 'best' | 'ready'
/** ready: waiting for a flick. moving: on its way. off: falling to the floor. next: back at rest, and turning to face the goal. done: it's through. */
export type Phase = 'ready' | 'moving' | 'off' | 'next' | 'done'

export class Play {
  readonly day: Day
  readonly ball: Ball = rest(START)
  readonly posts: Post[]
  phase: Phase = 'ready'
  since = 0
  flicks = 0
  /** The fewest flicks there have been on this day, or 0. */
  best: number
  /** From the ball to the goal, in radians. It stays the same while the ball is moving. */
  facing = 0
  private solids: Solid[]
  private from: Vec = [...this.ball.p]
  private happened: { type: Happening; strength: number }[] = []

  constructor(day: Day, best = 0) {
    this.day = day; this.best = best
    this.posts = juice(day).map(box => ({ solid: { what: 'carton', box }, stands: box, fall: 0 }))
    this.solids = [...this.posts.map(p => p.solid), ...solids(day)]
    this.face()
  }
  private say(type: Happening, strength = 1) { this.happened.push({ type, strength }) }
  /** What has happened since the last time you asked. */
  read() { return this.happened.splice(0) }
  private go(phase: Phase) { this.phase = phase; this.since = 0 }
  private face() { const { goal } = this.day; this.facing = Math.atan2(goal.z - this.ball.p[2], goal.x - this.ball.p[0]) }

  flick({ power, heading }: Aim) {
    if (this.phase !== 'ready') return false
    this.from = [...this.ball.p]
    launch(this.ball, clamp(power, 0, 1), this.facing + heading)
    this.flicks++
    this.go('moving'); this.say('flick', power)
    return true
  }
  step() {
    this.since += STEP
    const { ball } = this, { goal } = this.day
    for (const post of this.posts) post.fall = clamp(post.fall + (post.way ? STEP / 0.28 : -STEP / 0.3), 0, 1)
    if (this.phase === 'next' && this.since >= NEXT) { this.stand(); this.go('ready'); this.say('ready') }
    if (this.phase === 'ready' || this.phase === 'next') { ball.was = [...ball.p]; return }
    step(ball, this.solids, this.day.spills, (what, speed, solid, x = 0, z = 0) => {
      this.say(what, clamp(speed / 5, 0.05, 1))
      const post = this.posts.find(p => p.solid === solid)
      if (post && !post.way && speed > HARD && Math.hypot(x, z) > 0.7) this.topple(post, x, z)
    })
    if (this.phase === 'off' && this.since > FALL) { ball.p = [...this.from]; ball.v = [0, 0, 0]; ball.spin = 0; ball.asleep = true; this.settle() }
    if (this.phase !== 'moving') return
    const { p, was } = ball, over = (goal.x - was[0]) / (p[0] - was[0])
    // It counts from either side, and at any height.
    if (over >= 0 && over < 1 && Math.abs(was[2] + (p[2] - was[2]) * over - goal.z) < goal.gap / 2 && p[1] > 0) this.score()
    else if (p[1] < OFF) { this.go('off'); this.say('off') }
    else if (ball.asleep || this.since > LONGEST) { ball.asleep = true; ball.spin = 0; this.settle() }
  }
  private settle() { this.face(); this.go('next') }
  /** Knocks a juice box over, away from the ball. */
  private topple(post: Post, x: number, z: number) {
    const [a, b, c, d, e, f] = post.stands, high = d - c, along = Math.abs(x) > Math.abs(z), n = -Math.sign(along ? x : z)
    post.way = along ? [n, 0] : [0, n]
    post.solid.box = along ? [n > 0 ? b : a - high, n > 0 ? b + high : a, 0, b - a, e, f] : [a, b, 0, f - e, n > 0 ? f : e - high, n > 0 ? f + high : e]
    this.say('topple')
  }
  /** Stands them up again, unless the ball is in the way. */
  private stand() {
    const { p } = this.ball
    for (const post of this.posts) {
      const [a, b, , , e, f] = post.stands
      if (post.way && Math.hypot(p[0] - clamp(p[0], a, b), p[2] - clamp(p[2], e, f)) > RADIUS + 0.004) { post.way = undefined; post.solid.box = post.stands }
    }
  }
  private score() {
    this.go('done'); this.say('goal', this.flicks)
    if (!this.best || this.flicks < this.best) { this.best = this.flicks; this.say('best', this.flicks) }
  }
}
