import { IcosahedronGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, NoToneMapping, PCFShadowMap, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer } from 'three'
import { RADIUS, STEP, launch, reach, rest, step } from '../sim/Ball.ts'
import { DAYS, DAY_IDS, START, TABLE } from '../sim/Days.ts'
import type { DayId, Vec } from '../sim/Days.ts'
import { clamp, lerp, smooth } from '../sim/Noise.ts'
import { Play, stroke } from '../sim/Play.ts'
import type { Aim } from '../sim/Play.ts'
import { BallView } from './BallView.ts'
import { CanteenView } from './CanteenView.ts'
import { Haptics } from './Haptics.ts'
import { Input } from './Input.ts'
import type { Spot } from './Input.ts'
import { PAPERS, PAPER_IDS, sheet } from './Papers.ts'
import type { PaperId } from './Papers.ts'
import { SKY } from './Shapes.ts'
import { Sound, readMuted, saveMuted } from './Sound.ts'
import { Trail } from './Trail.ts'

export interface Options { day?: DayId; paper?: PaperId; /** `flick` skips the opening, and `goal` starts just in front of the juice boxes too. */ at?: 'flick' | 'goal'; stats: boolean }
type State = 'making' | 'playing' | 'done' | 'paused'
/** Where the camera is, what it looks at, and where that sits on the screen. */
interface Shot { eye: Vector3; at: Vector3; fov: number; /** The middle of the picture, in pixels from the middle of the screen. */ dx: number; dy: number }

const CHOICE = 'flick:choice'
const BEST = 'flick:best'
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
/** The shortest way round from one angle to another. */
const round = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** Seconds for the camera to move between scenes, for the sheet to crumple, for the space bar to get to the longest flick, and before the result shows. */
const MOVE = 1.5
const FIRST = 1
const CHARGE = 1.3
const RESULT = 1.1
/** Pixels a millisecond. Any slower and it's a change of mind, not a flick, however gentle. */
const FLICK = 0.12
const DOTS = 10
/** Milliseconds on, off, on… */
const FEEL = { flick: [14], goal: [40, 60, 40, 60, 90] }
const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const count = (n: number) => `${n} flick${n === 1 ? '' : 's'}`
const v = new Vector3(), w = new Vector3(), matrix = new Matrix4(), still = new Quaternion()

export class Game {
  readonly renderer: WebGLRenderer
  play!: Play
  state: State = 'making'
  sound?: Sound
  canteen!: CanteenView
  private scene = new Scene()
  private camera = new PerspectiveCamera(40, 1, 0.03, 40)
  private ball = new BallView()
  private trail = new Trail()
  private dots = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshBasicMaterial({ color: '#fffdf4', transparent: true, depthWrite: false }), DOTS)
  private input: Input
  private haptics: Haptics
  private root: HTMLElement
  private day: DayId
  private paper: PaperId
  private best = readBest()
  private muted = readMuted()
  private calm = matchMedia('(prefers-reduced-motion: reduce)')
  private coarse = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch')

  /** The line being drawn on the screen, and the flick it stands for. */
  private grip?: Spot
  private aim?: Aim
  /** The aim set with the keys, which stays until you use a finger or the mouse. */
  private keyed?: Aim
  private charging = false
  /** How far the ball has been drawn back, which follows the line smoothly. */
  private held = 0
  private flicked = 0
  private faint = 0
  /** Seconds since the sheet started to crumple. */
  private first = 9
  private note = { text: '', until: 0 }
  private before = 0

  private from?: Shot
  private moving = 1
  private shot?: Shot
  /** What the camera follows, and which way it faces. */
  private look = { x: START, y: 0, z: 0, yaw: 0, back: 1 }
  private free = { x: 0, y: 0, wide: 1, high: 1 }

  private pictured = false
  private shown = false
  private accumulator = 0
  private last = 0
  private clock = 0
  private width = 1
  private height = 1
  private ratio: number
  private slow = { time: 0, frames: 0 }
  private stats?: HTMLElement
  private lock?: WakeLockSentinel
  private controller = new AbortController()

  constructor(root: HTMLElement, options: Options) {
    this.root = root
    const canvas = root.querySelector('canvas')!, view = byId('view')
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer.toneMapping = NoToneMapping
    this.renderer.setClearColor(SKY, 1)
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = PCFShadowMap
    this.ratio = Math.min(devicePixelRatio, 2)
    if (this.coarse) root.classList.add('touched')

    const kept = readChoice()
    this.day = options.day ?? kept.day ?? 'monday'; this.paper = options.paper ?? kept.paper ?? 'lined'
    this.dots.frustumCulled = false; this.dots.renderOrder = 4
    this.scene.add(this.ball.root, this.trail.mesh, this.dots)
    this.choices(); this.enter()

    const { signal } = this.controller, on = (id: string, act: () => void) => byId(id).addEventListener('click', e => {
      // After a click or a tap, Space flicks again instead of pressing the button.
      if (e.detail) byId(id).blur()
      this.wake(); act()
    }, { signal })
    byId('choose').addEventListener('submit', e => { e.preventDefault(); this.wake(); if (this.state === 'making') this.begin() }, { signal })
    on('pause', () => this.pause()); on('resume', () => this.pause()); on('restart', () => this.restart()); on('again', () => this.make()); on('change', () => this.make()); on('mute', () => this.mute()); on('photo', () => this.photo()); on('next', () => this.next()); on('retry', () => this.restart())
    this.haptics = new Haptics(view)
    for (const id of ['pause', 'mute', 'photo', 'next', 'retry', 'change']) this.haptics.button(byId(id))
    this.input = new Input(view, {
      press: at => { this.wake(); if (this.state === 'playing') { this.grip = at; this.keyed = this.aim = undefined; this.charging = false } },
      move: at => {
        if (!this.grip) return
        // A swipe that dips first starts from its lowest point.
        if (at.y > this.grip.y) this.grip = at
        this.aim = stroke(at.x - this.grip.x, at.y - this.grip.y, this.height)
      },
      release: speed => { const { aim } = this; this.grip = this.aim = undefined; if (aim && speed > FLICK) this.flick(aim) },
      cancel: () => { this.grip = this.aim = undefined; this.charging = false; if (this.keyed) this.keyed.power = 0 },
      charge: () => { this.wake(); if (this.state === 'playing') { this.keyed ??= { power: 0, heading: 0 }; this.keyed.power = 0; this.charging = true } },
      loose: () => { if (this.charging && this.keyed) { this.charging = false; this.flick(this.keyed); this.keyed = undefined } },
      escape: () => { if (this.charging) { this.charging = false; this.keyed!.power = 0 } else this.pause() },
      pause: () => this.pause(), mute: () => this.mute(), photo: () => { if (this.state !== 'making') this.photo() }, restart: () => { if (this.state !== 'making') this.restart() }, again: () => this.make(),
    })
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !this.coarse) { this.coarse = true; root.classList.add('touched') } }, { signal, passive: true })
    document.addEventListener('visibilitychange', () => {
      this.sound?.setActive(!document.hidden && this.state !== 'paused')
      if (document.hidden) { this.haptics.stop(); if (this.play.phase === 'moving') this.pause() } else this.stayAwake()
    }, { signal })
    if (options.stats) { this.stats = document.createElement('output'); this.stats.className = 'stats'; root.append(this.stats) }
    byId('mute').setAttribute('aria-pressed', String(this.muted))

    const sizer = new ResizeObserver(() => { this.resize(); if (this.state === 'paused') this.draw(0) })
    sizer.observe(canvas); signal.addEventListener('abort', () => sizer.disconnect())
    this.resize()
    if (options.at) {
      this.begin(); this.first = 9; this.moving = 1; this.shot = undefined
      if (options.at === 'goal') { const { ball, day: { goal } } = this.play; ball.p = [goal.x - 0.5, RADIUS, goal.z]; ball.was = [...ball.p] }
    }
    this.last = performance.now()
    this.renderer.setAnimationLoop(now => this.frame(now))
  }

  // Choosing

  private choices() {
    const option = (group: 'paper' | 'day', id: string, name: string, checked: boolean, body: HTMLElement) => {
      const label = document.createElement('label'), input = Object.assign(document.createElement('input'), { type: 'radio', name: group, value: id, checked })
      label.append(input, body); input.setAttribute('aria-label', name); label.title = name
      if (group === 'day') label.append(DAYS[id as DayId].name)
      input.addEventListener('change', () => { if (group === 'paper') { this.paper = id as PaperId; this.ball.setPaper(this.paper, this.play.day.closed) } else { this.day = id as DayId; this.enter() } this.wake(); this.sound?.tap(); this.keep() }, { signal: this.controller.signal })
      this.root.querySelector(`.${group}s div`)!.append(label)
    }
    for (const id of PAPER_IDS) {
      const swatch = document.createElement('span'), paper = PAPERS[id]
      if ('ink' in paper) swatch.style.background = paper.ink
      else {
        // A corner of the real thing.
        const crop = document.createElement('canvas'), size = id === 'news' ? 420 : 190
        crop.width = 96; crop.height = 96
        crop.getContext('2d')!.drawImage(sheet(id), id === 'news' ? 60 : id === 'lined' ? 70 : 10, id === 'news' ? 190 : 110, size, size, 0, 0, 96, 96)
        swatch.style.backgroundImage = `url(${crop.toDataURL()})`
      }
      option('paper', id, paper.name, id === this.paper, swatch)
    }
    for (const id of DAY_IDS) {
      const body = document.createElement('span')
      body.append(Object.assign(new Image(), { alt: '', width: 132, height: 92 }), document.createElement('b'))
      option('day', id, DAYS[id].name, id === this.day, body)
    }
    this.badges()
  }
  /** Your best on the picture of each day, and the whole week once you've done all six. */
  private badges() {
    this.root.querySelectorAll('.days b').forEach((b, i) => { const n = this.best[DAY_IDS[i]!]; b.textContent = n ? `Best ${n}` : '' })
    byId('week').textContent = this.week ? `Best week: ${count(this.week)}` : ''
  }
  private get week() { const all = DAY_IDS.map(id => this.best[id]); return all.every(n => n) ? all.reduce<number>((a, b) => a + b!, 0) : 0 }
  /** Sets the tables for the chosen day. */
  private enter() {
    this.canteen?.dispose()
    this.canteen = new CanteenView(this.day, this.coarse)
    this.scene.add(this.canteen.root)
    this.canteen.focus(true)
    this.clear()
    // The newspaper has a weekend edition.
    this.ball.setPaper(this.paper, this.play.day.closed)
  }
  /** A flat sheet at the start of the first table. */
  private clear() {
    this.play = new Play(DAYS[this.day], this.best[this.day])
    this.before = this.play.best
    this.ball.flatten(); this.trail.clear(); this.held = 0; this.charging = false; this.grip = this.aim = this.keyed = undefined
    this.score()
  }
  private keep() { try { localStorage.setItem(CHOICE, `${this.day},${this.paper}`) } catch { /* Storage may be disabled. */ } }
  /** Crumples the sheet. */
  private begin() {
    ;(document.activeElement as HTMLElement | null)?.blur()
    this.clear()
    Object.assign(this.look, { x: START, y: 0, z: 0, yaw: this.play.facing, back: 1 })
    this.first = 0
    this.canteen.focus(false)
    this.sound?.crumple(FIRST)
    this.go('playing', true)
  }
  private restart() { this.sound?.setActive(true); this.shot = this.above(); this.begin() }
  /** On to tomorrow, or round to Monday. */
  private next() {
    this.day = DAY_IDS[(DAY_IDS.indexOf(this.day) + 1) % DAY_IDS.length]!
    this.root.querySelector<HTMLInputElement>(`.days input[value=${this.day}]`)!.checked = true
    this.keep(); this.enter(); this.restart()
  }
  /** Back to the sheet, for another paper or day. */
  private make() {
    if (this.state === 'making') return
    this.clear(); this.badges()
    this.canteen.focus(true)
    this.sound?.setActive(true); this.sound?.turnOver()
    this.shot = this.above()
    this.go('making')
  }

  // Flicking

  private flick(aim: Aim) {
    if (this.state !== 'playing' || this.first < FIRST || !this.play.flick(aim)) return
    this.trail.clear(); this.trail.add(...this.play.ball.p); this.faint = 1
    this.flicked++
    this.haptics.play(FEEL.flick)
    this.score(true)
  }
  /** Everything the play has reported since the last frame. */
  private happen() {
    for (const { type, strength } of this.play.read()) {
      this.sound?.happen(type, strength)
      if (type === 'off') this.say('Off the table, and it still counts')
      if (type === 'custard' && this.note.until < this.clock) this.say('Custard')
      if (type === 'goal') this.haptics.play(FEEL.goal)
      if (type === 'best') {
        this.best[this.day] = strength
        try { localStorage.setItem(BEST, JSON.stringify(this.best)) } catch { /* Storage may be disabled. */ }
        if (this.before) this.sound?.cheer()
      }
    }
  }
  private score(up = false) {
    const box = byId('score'), { flicks, best } = this.play
    box.querySelector('b')!.textContent = String(flicks); box.querySelector('span')!.textContent = flicks === 1 ? 'flick' : 'flicks'
    box.querySelector('small')!.textContent = DAYS[this.day].name + (best ? `, best ${best}` : '')
    if (up && !this.calm.matches) { box.classList.remove('up'); void box.offsetWidth; box.classList.add('up') }
  }
  /** Through the juice boxes: how you did, and what's next. */
  private finish() {
    const { flicks, best } = this.play, { name } = DAYS[this.day], next = DAY_IDS[DAY_IDS.indexOf(this.day) + 1], { week } = this
    byId('result').textContent = flicks === 1 ? 'Down in one.' : `${name} in ${flicks}.`
    byId('total').textContent = (this.before && flicks < this.before ? `That’s your best ${name} yet.` : this.before ? `Your best is ${best}.` : 'Straight through the juice boxes.') + (next ? '' : week ? ` Your best week is ${count(week)}. Now go home.` : ' Now go home.')
    byId('next').querySelector('span')!.textContent = next ? 'Next Day' : 'New Week'
    this.go('done')
    // So that Enter carries on. A finger doesn't need the ring around it.
    if (!this.coarse) byId('next').focus({ preventScroll: true })
  }

  // Everything around the game

  private go(state: State, travel = false) {
    this.state = state; this.root.dataset.state = state
    if (travel && this.shot) { this.from = { ...this.shot, eye: this.shot.eye.clone(), at: this.shot.at.clone() }; this.moving = 0 }
    this.space(); this.stayAwake()
  }
  /** Starts the sound. iOS only allows it during a press. */
  private wake() {
    try {
      this.sound ??= new Sound(this.muted)
      if (this.state !== 'paused') this.sound.setActive(true)
    } catch { /* Sound is optional. */ }
  }
  private pause() {
    if (this.state === 'paused') { byId('resume').blur(); this.go('playing'); this.sound?.setActive(true); return }
    if (this.state !== 'playing') return
    this.input.drop(); this.haptics.stop()
    this.go('paused')
    this.sound?.setActive(false)
    void this.lock?.release()
    byId('resume').focus({ preventScroll: true })
  }
  private mute() {
    this.muted = !this.muted
    saveMuted(this.muted); this.sound?.setMuted(this.muted); byId('mute').setAttribute('aria-pressed', String(this.muted))
  }
  /** Saves the view. The lettering and buttons aren't on the canvas, so they stay out of the picture. */
  private photo() {
    // Draw the same frame again, because the browser empties the canvas once it has been shown.
    this.renderer.render(this.scene, this.camera)
    this.renderer.domElement.toBlob(blob => { if (blob) void save(blob) })
    const flash = this.root.querySelector('.flash')!
    flash.classList.add('on'); setTimeout(() => flash.classList.remove('on'), 60)
  }
  private stayAwake() {
    if ((this.state !== 'playing' && this.state !== 'done') || (this.lock && !this.lock.released)) return
    navigator.wakeLock?.request('screen').then(lock => { this.lock = lock }, () => {})
  }
  private say(text: string) { this.note = { text, until: this.clock + 2.6 } }
  private hint() {
    let text = ''
    if (this.state === 'playing' && this.first > FIRST && !this.aim) {
      if (this.clock < this.note.until) text = this.note.text
      else if (this.play.phase === 'ready' && this.flicked < 3) text = 'Flick up, towards the juice boxes' + (this.coarse ? '' : ', or aim with the arrow keys and hold Space')
    }
    const hint = byId('hint')
    if (text && hint.textContent !== text) hint.textContent = text
    hint.classList.toggle('off', !text)
  }

  /** The part of the screen that's free for the sheet. */
  private space() {
    const box = this.renderer.domElement.getBoundingClientRect(), panel = this.root.querySelector('.make .panel')!.getBoundingClientRect(), title = this.root.querySelector('.make header')!.getBoundingClientRect()
    // On a short screen the title is beside the sheet instead of above the panel.
    if (this.width > this.height) { const x = this.height < 520 ? title.right - box.left : 0; this.free = { x, y: 0, wide: panel.left - box.left - x, high: this.height } }
    else this.free = { x: 0, y: title.bottom - box.top, wide: this.width, high: panel.top - title.bottom }
  }
  private resize() {
    const { clientWidth, clientHeight } = this.renderer.domElement
    if (!clientWidth || !clientHeight) return
    this.width = clientWidth; this.height = clientHeight
    this.renderer.setPixelRatio(Math.min(this.ratio, 2560 / this.width))
    this.renderer.setSize(this.width, this.height, false)
    this.camera.aspect = this.width / this.height
    this.space()
  }
  /** Draws fewer pixels if the device can't keep up. */
  private pace(ms: number) {
    const s = this.slow
    if (ms > 250) { s.time = s.frames = 0; return }
    s.time += ms; s.frames++
    if (s.time < 3000) return
    if (s.time / s.frames > 21 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.resize() }
    s.time = s.frames = 0
  }

  // Every frame

  private frame(now: number) {
    // The first frame can start before the game did.
    const ms = Math.max(0, now - this.last), dt = Math.min(0.1, ms / 1000)
    this.last = now
    if (this.state === 'paused') return
    this.pace(ms)
    if (this.state !== 'making') this.playing(dt)
    this.sound?.update(this.play.phase === 'ready' ? 0 : Math.hypot(...this.play.ball.v))
    this.hint()
    this.draw(dt)
    if (this.stats) {
      const { triangles, calls } = this.renderer.info.render, { phase, flicks, ball } = this.play
      this.stats.textContent = `${(1000 / ms).toFixed(0)} fps  ${this.renderer.domElement.width}×${this.renderer.domElement.height}  ${(triangles / 1000).toFixed(0)}k tris  ${calls} calls\n${phase}  ${count(flicks)}  ${ball.p.map(n => n.toFixed(2)).join(', ')}`
    }
  }
  private playing(dt: number) {
    const { play, input } = this, turn = input.arrows
    this.first += dt
    if (turn && play.phase === 'ready') { this.keyed ??= { power: 0, heading: 0 }; this.keyed.heading = clamp(this.keyed.heading + turn * dt * 0.35, -0.75, 0.75) }
    if (this.charging && play.phase === 'ready') this.keyed!.power = Math.min(1, this.keyed!.power + dt / CHARGE)
    this.accumulator += dt
    while (this.accumulator >= STEP) {
      this.accumulator -= STEP
      play.step()
      this.ball.roll(play.ball.axis, play.ball.spin * STEP)
      if (play.phase === 'moving' || play.phase === 'off' || (play.phase === 'done' && play.since < 0.25)) this.trail.add(...play.ball.p)
    }
    this.happen()
    if (this.state === 'playing' && play.phase === 'done' && play.since > RESULT) this.finish()
  }

  private draw(dt: number) {
    const { play, ball, camera, canteen } = this, between = this.accumulator / STEP, playing = this.state !== 'making'
    this.clock += dt
    if (!this.pictured) { this.pictured = true; this.pictures() }

    // The sheet, or the ball it has become. It draws back a little as you swipe.
    const aim = play.phase === 'ready' ? this.aim ?? this.keyed : undefined, way = play.facing + (aim?.heading ?? 0)
    this.held += ((aim?.power ?? 0) * 0.022 - this.held) * (play.phase === 'ready' ? ease(18, dt) : 1)
    const crumpled = playing ? smooth(0, FIRST, this.first) : 0
    ball.crumple(crumpled)
    ball.root.position.set(...play.ball.was).lerp(v.set(...play.ball.p), between)
    if (crumpled < 1) ball.root.position.y = lerp(0.0012 + ball.low, RADIUS, smooth(0.5, 1, crumpled))
    ball.root.position.x -= Math.cos(way) * this.held; ball.root.position.z -= Math.sin(way) * this.held
    const { x, y, z } = ball.root.position, spot: Vec = [x, y, z]
    canteen.below(spot, playing && play.phase !== 'ready')
    canteen.posts(play.posts); canteen.squirt(play.phase === 'done' ? play.since - 0.08 : -1)

    // The camera.
    const target = playing ? this.behind(spot, dt) : this.above()
    this.moving = Math.min(1, this.moving + dt / (this.calm.matches ? 0.5 : MOVE))
    if (this.from && this.moving < 1) {
      const t = smooth(0, 1, this.moving), { from } = this
      target.eye.lerpVectors(from.eye, target.eye, t); target.at.lerpVectors(from.at, target.at, smooth(0.15, 1, this.moving))
      for (const k of ['fov', 'dx', 'dy'] as const) target[k] = lerp(from[k], target[k], t)
    }
    this.shot = target
    camera.position.copy(target.eye); camera.lookAt(target.at)
    camera.fov = target.fov
    camera.setViewOffset(this.width, this.height, -target.dx, -target.dy, this.width, this.height)
    camera.updateMatrixWorld()
    // Solid while it's on its way, and then faint.
    if (play.phase !== 'moving') this.faint = Math.max(0.42, this.faint - dt * 0.9)
    this.trail.draw(camera.position, this.faint * 0.92)
    this.preview(playing && play.phase === 'ready' ? this.keyed : undefined)
    this.renderer.render(this.scene, camera)
    if (!this.shown) { this.shown = true; window.loaded(1); byId('splash').classList.add('gone') }
  }
  /** The first half of a flick from the keyboard, which you can't feel the length of. */
  private preview(aim?: Aim) {
    const { dots } = this
    dots.visible = !!aim
    if (!aim) return
    const ball = rest(0), from = this.play.ball.p, end = reach(aim.power) / 2, path = [new Vector3(...from)]
    ball.p = [...from]; launch(ball, aim.power, this.play.facing + aim.heading)
    while (Math.hypot(ball.p[0] - from[0], ball.p[2] - from[2]) < end && path.length < 60) { step(ball, [], []); path.push(new Vector3(...ball.p)) }
    for (let i = 0; i < DOTS; i++) {
      const at = (i + 1) / DOTS * (path.length - 1), k = Math.min(path.length - 2, Math.floor(at)), p = v.lerpVectors(path[k]!, path[k + 1]!, at - k)
      dots.setMatrixAt(i, matrix.compose(p, still, w.setScalar(p.distanceTo(this.camera.position) * 0.0052 * (1 - i / DOTS * 0.45))))
    }
    dots.instanceMatrix.needsUpdate = true
  }

  /** Over the sheet. */
  private above(): Shot {
    const { free } = this, fov = 34, room = 1.18
    // The whole sheet has to fit in the free space, with a little to spare.
    const each = Math.max(0.297 * room / free.high, 0.21 * room / free.wide), back = each * this.height / (2 * Math.tan(fov * Math.PI / 360)), at = new Vector3(START, 0, 0)
    return { eye: new Vector3(-0.2, 1, 0).normalize().multiplyScalar(back).add(at), at, fov, dx: free.x + free.wide / 2 - this.width / 2, dy: free.y + free.high / 2 - this.height / 2 }
  }
  /** Behind the ball, facing the goal. It follows a little late, and swings round once the ball has stopped. */
  private behind([x, y, z]: Vec, dt: number): Shot {
    const { play, look } = this, { goal, tables } = play.day, narrow = smooth(1.15, 0.55, this.camera.aspect), short = this.height < 520 ? 1 : 0, done = play.phase === 'done', half = TABLE.wide / 2
    // It never follows the ball off the table.
    const to = done ? { x: goal.x, y: 0, z: goal.z } : { x: clamp(x, 0, tables.at(-1)![1]), y: play.phase === 'ready' ? Math.max(0, y - RADIUS) : look.y, z: clamp(z, -half, half) }
    const rate = !this.shot ? Infinity : this.calm.matches ? 12 : play.phase === 'moving' ? 3.4 : 5, k = ease(rate, dt || 1)
    for (const axis of ['x', 'y', 'z'] as const) look[axis] += (to[axis] - look[axis]) * k
    look.yaw += round(play.facing - look.yaw) * (this.shot ? ease(rate * 1.2, dt) : 1)
    if (done && !this.calm.matches) look.yaw += dt * 0.16
    look.back += ((done ? 1.15 : 1) - look.back) * ease(3, dt)
    const back = lerp(0.78, 0.86, narrow) * look.back, up = lerp(0.4, 0.44, narrow) * look.back, fov = lerp(short ? 42 : 47, 62, narrow), tall = Math.tan(fov * Math.PI / 360)
    // The ball is most of the way down the screen, with the goal above it.
    const pitch = -Math.atan((up - RADIUS) / back) + Math.atan(tall * (done ? (short ? -0.16 : 0.1) : short ? 0.52 : lerp(0.56, 0.42, narrow))), c = Math.cos(pitch)
    const eye = new Vector3(look.x - Math.cos(look.yaw) * back, look.y + up, look.z - Math.sin(look.yaw) * back)
    return { eye, at: new Vector3(Math.cos(look.yaw) * c, Math.sin(pitch), Math.sin(look.yaw) * c).multiplyScalar(2).add(eye), fov, dx: 0, dy: 0 }
  }

  /** Small pictures of the days for the chooser. They are drawn in a corner of the game's own canvas, just before the next frame covers them. */
  private pictures() {
    const { renderer } = this, canvas = renderer.domElement, images = this.root.querySelectorAll<HTMLImageElement>('.days img'), wide = 132, high = 92, ratio = renderer.getPixelRatio(), camera = new PerspectiveCamera(34, wide / high, 0.05, 40)
    renderer.setScissorTest(true); renderer.setViewport(0, 0, wide, high); renderer.setScissor(0, 0, wide, high)
    DAY_IDS.forEach((id, i) => {
      const scene = new Scene(), canteen = new CanteenView(id, true)
      scene.add(canteen.root); canteen.focus(false)
      camera.position.set(0.1, 0.92, 0.5); camera.lookAt(2.05, -0.12, -0.04)
      renderer.render(scene, camera)
      const copy = document.createElement('canvas')
      copy.width = wide * ratio; copy.height = high * ratio
      copy.getContext('2d')!.drawImage(canvas, 0, canvas.height - copy.height, copy.width, copy.height, 0, 0, copy.width, copy.height)
      images[i]!.src = copy.toDataURL()
      canteen.dispose()
    })
    renderer.setScissorTest(false); renderer.setViewport(0, 0, canvas.clientWidth, canvas.clientHeight)
  }

  dispose() {
    this.controller.abort(); this.renderer.setAnimationLoop(null)
    this.input.dispose(); this.haptics.stop(); this.sound?.dispose(); void this.lock?.release(); this.stats?.remove(); this.ball.dispose(); this.canteen.dispose(); this.renderer.dispose()
    for (const group of this.root.querySelectorAll('fieldset div')) group.replaceChildren()
  }
}

function readChoice(): { day?: DayId; paper?: PaperId } {
  try {
    const [day, paper] = (localStorage.getItem(CHOICE) ?? '').split(',')
    return { day: DAY_IDS.find(id => id === day), paper: PAPER_IDS.find(id => id === paper) }
  } catch { return {} }
}
function readBest(): Partial<Record<DayId, number>> {
  try {
    const kept = JSON.parse(localStorage.getItem(BEST) ?? '{}') as Record<string, unknown> | null
    return Object.fromEntries(DAY_IDS.flatMap(id => { const n = kept?.[id]; return typeof n === 'number' && Number.isInteger(n) && n > 0 ? [[id, n]] : [] }))
  } catch { return {} }
}
async function save(blob: Blob) {
  const file = new File([blob], 'flick.png', { type: blob.type })
  // On an iPhone or iPad only the share sheet can save to Photos.
  if ('standalone' in navigator && navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }) } catch (error) { if ((error as Error).name === 'AbortError') return }
  }
  const url = URL.createObjectURL(file)
  Object.assign(document.createElement('a'), { href: url, download: file.name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
