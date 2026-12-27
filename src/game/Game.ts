import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, Scene, Vector3, WebGLRenderer } from 'three'
import { boxSize, itemMesh, solid, TrafficModel, Truck, vehicleMood, wrapCrates } from '../models'
import { BAY, LAB, land, LANDER } from '../world/Moon'
import { dispose, Scenery } from '../world/Scenery'
import { Batch, drape } from '../world/Shapes'
import { billed, UI, unlocked } from '../ui/UI'
import { Bot } from './Bot'
import { Overhead } from './Camera'
import { headlights, Puffs } from './Effects'
import { Input } from './Input'
import { Light } from './Mood'
import { hitchOf, HOLE, RING, TAIL } from './Rope'
import { FLIGHT, LAND, SHIFTS, Shift, starsFor } from './Shift'
import type { Item, Loose, ShiftEvent, TargetKind } from './Shift'
import { Sound } from './Sound'
import { loadMuted, saveMuted, saveBest } from './Storage'
import { CAPACITY } from './Vehicle'

const STEP = 1 / 120, WHITE = 0xfff6e4, YELLOW = 0xffbe3d, INK = 0x24262c
const DUST = 0xa89c90, PALE = 0xc4b9ab, ORANGE = 0xff8a2e

interface Flight { mesh: Mesh; from: Vector3; to: () => Vector3; age: number; length: number; height: number; spin: number; size: [number, number]; done: () => void }

/** A dashed yellow ring for the ground, with a dark edge so it shows on dust and concrete alike. */
function ring(radius: number) {
  const g = new Batch(), n = Math.round(radius * 3) * 2, r = (a: number, d: number): [number, number] => [Math.cos(a) * d, Math.sin(a) * d]
  for (const [colour, grow, y] of [[INK, 0.1, 0], [YELLOW, 0, 0.012]]) for (let i = 0; i < n; i += 2) {
    const e = grow / radius, a = i / n * Math.PI * 2 - e, b = (i + 1.3) / n * Math.PI * 2 + e
    g.poly(colour, [r(a, radius - 0.42 - grow), r(b, radius - 0.42 - grow), r(b, radius + grow), r(a, radius + grow)], { y })
  }
  return new Mesh(g.geometry(), new MeshBasicMaterial({ vertexColors: true }))
}

/** The arrow round the truck, the marker over the target, and whatever is lying about. All drawn, never felt. */
class Pointers {
  readonly root = new Group()
  private arrow = new Group()
  private marker = new Group()
  private rings = { thing: ring(2.4), rover: ring(RING), bay: ring(BAY) }
  private way: Mesh
  private tint = new MeshBasicMaterial({ color: WHITE, depthTest: false, transparent: true })
  private items = new Map<number, Mesh>()
  constructor() {
    const arrow = (grow: number): [number, number][] => [[0, 1.5 + grow * 1.5], [1.25 + grow * 1.3, -0.35 - grow * 0.4], [0.5 + grow, -0.35 - grow * 0.4], [0.5 + grow, -1.2 - grow], [-0.5 - grow, -1.2 - grow], [-0.5 - grow, -0.35 - grow * 0.4], [-1.25 - grow * 1.3, -0.35 - grow * 0.4]]
    const dark = new MeshBasicMaterial({ color: INK, depthTest: false, transparent: true })
    const outline = new Mesh(new Batch().poly(INK, arrow(0.24)).geometry(), dark), face = new Mesh(new Batch().poly(WHITE, arrow(0)).geometry(), this.tint)
    outline.renderOrder = 20; face.renderOrder = 21
    this.arrow.add(outline, face)
    const cone = new Mesh(new Batch().cone(WHITE, 1, 1.5, { y: 1.5, rx: Math.PI }, 4).geometry(), this.tint), shell = new Mesh(new Batch().cone(INK, 1.32, 1.95, { y: 1.72, rx: Math.PI }, 4).geometry(), dark)
    shell.renderOrder = 18; cone.renderOrder = 19
    this.marker.add(shell, cone)
    // Which way to point the truck to rope up: away from the rover.
    const v = new Batch()
    for (const [colour, grow, y] of [[INK, 0.12, 0], [YELLOW, 0, 0.012]]) for (const z of [-1, 0.6]) v.poly(colour, [[0, z + 1.3 + grow * 1.6], [1.5 + grow, z - grow], [1.5 + grow, z - 0.7 - grow], [0, z + 0.55 - grow * 1.6], [-1.5 - grow, z - 0.7 - grow], [-1.5 - grow, z - grow]], { y })
    this.way = new Mesh(v.geometry(), new MeshBasicMaterial({ vertexColors: true }))
    this.root.add(this.arrow, this.marker, this.way, ...Object.values(this.rings))
  }
  update(run: Shift, truck: Vector3, time: number, visible: boolean) {
    const t = run.target, y = land(t.x, t.z), circle = RINGS[t.kind], pick = circle !== 'bay'
    const distance = Math.hypot(t.x - truck.x, t.z - truck.z) || 1, dx = (t.x - truck.x) / distance, dz = (t.z - truck.z) / distance, near = distance < 11 || run.done
    this.arrow.visible = visible && !near; this.marker.visible = visible && !run.done && !run.busy
    this.tint.color.set(pick ? WHITE : YELLOW)
    this.arrow.position.set(truck.x + dx * 6.4, truck.y + 3.5, truck.z + dz * 6.4)
    this.arrow.rotation.y = Math.atan2(dx, dz); this.arrow.scale.setScalar(1.05 + Math.sin(time * 6) * 0.06)
    this.marker.position.set(t.x, y + (circle === 'thing' ? 2.9 : 4.4) + Math.abs(Math.sin(time * 4)) * 0.9, t.z); this.marker.rotation.y = time * 2
    for (const [name, m] of Object.entries(this.rings)) {
      m.visible = visible && !run.done && name === circle
      if (m.visible) drape(m.geometry, t.x, t.z, 0.14, -time * (name === 'bay' ? 0.4 : 1), 1 + Math.sin(time * 5) * 0.03)
    }
    this.way.visible = visible && !run.done && t.kind === 'rover'
    if (this.way.visible) drape(this.way.geometry, t.x, t.z, 0.16, run.rover!.yaw, 1 + Math.sin(time * 5) * 0.06)
    const live: Loose[] = run.loose
    for (const [id, m] of this.items) if (!live.some(b => b.id === id)) { m.removeFromParent(); this.items.delete(id) }
    for (const b of live) {
      let m = this.items.get(b.id)
      if (!m) { this.items.set(b.id, m = itemMesh(b.item, LYING)); this.root.add(m) }
      m.visible = b.age > LAND
      m.position.set(b.x, land(b.x, b.z) - 0.05, b.z); m.rotation.y = b.id * 1.3
    }
    return near || !visible ? null : { x: this.arrow.position.x + dx * 2.6, y: this.arrow.position.y, z: this.arrow.position.z + dz * 2.6, metres: Math.max(10, Math.round(distance / 10) * 10) }
  }
  clear() { for (const m of this.items.values()) m.removeFromParent(); this.items.clear() }
}
const LYING = 2.1 // how big a rock or a crate on the ground is drawn (m)
const RINGS: Record<TargetKind, 'thing' | 'rover' | 'bay'> = { item: 'thing', rock: 'thing', rover: 'rover', lab: 'bay', lander: 'bay', astronaut: 'bay', garage: 'bay' }

type Mode = 'title' | 'playing' | 'paused' | 'results'

export class Game {
  readonly renderer: WebGLRenderer
  readonly input = new Input()
  readonly ui: UI
  run!: Shift
  mode: Mode = 'title'
  private scene = new Scene()
  private view = new Overhead()
  private light: Light
  private scenery?: Scenery
  private truck = new Truck()
  private beams = headlights()
  private pointers = new Pointers()
  /** Straight under the truck while it is in the air, however low the sun is: the further from the truck, the higher it is. */
  private shadow = new Mesh(new PlaneGeometry(3, 7.6, 3, 8).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false }))
  private puffs = new Puffs()
  private flights: Flight[] = []
  private dock = new Group()
  private rovers: TrafficModel[] = []
  /** Two halves, so that it can sag in the middle. */
  private rope = [0, 1].map(() => solid(new Batch().box(ORANGE, 0.14, 0.14, 1, { z: 0.5 })))
  private traffic: TrafficModel[] = []
  private sound?: Sound
  private muted = loadMuted()
  private bot?: Bot
  private index = 0
  private shown = 0
  private accumulator = 0
  private last = 0
  private time = 0
  private ending = 0
  private ratio = Math.min(devicePixelRatio, 2)
  private slow = 0
  private controller = new AbortController()
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, parent: HTMLElement) {
    this.canvas = canvas
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.light = new Light(this.scene, this.renderer)
    this.scene.add(this.truck.root, this.pointers.root, this.beams, this.shadow, this.puffs.mesh, this.dock, ...this.rope)
    this.ui = new UI(parent, this.input, {
      start: i => this.start(i), resume: () => this.pause(), restart: () => this.start(this.index), menu: () => this.title(), pause: () => this.pause(), mute: () => this.mute(), preview: i => this.mood(i),
    })
    this.ui.muted(this.muted)
    const { signal } = this.controller
    const sizer = new ResizeObserver(() => this.resize())
    sizer.observe(canvas); signal.addEventListener('abort', () => sizer.disconnect())
    addEventListener('blur', () => { if (this.mode === 'playing') this.pause() }, { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'playing') this.pause() }, { signal })
    // Tapping the ground sounds the horn.
    canvas.addEventListener('pointerdown', e => { if (this.mode === 'playing') this.input.press('horn', 'tap' + e.pointerId) }, { signal })
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) canvas.addEventListener(type, e => this.input.release('horn', 'tap' + e.pointerId), { signal })
    // Sound needs a tap or key press first, which ?shift= skips.
    const wake = () => { if (this.mode === 'playing') this.wake() }
    addEventListener('pointerdown', wake, { signal }); addEventListener('keydown', wake, { signal })
    this.shadow.frustumCulled = false
    this.title()
    this.resize()
    this.renderer.setAnimationLoop(() => this.frame())
  }
  private resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false)
    this.view.resize(w, h); this.view.update(this.run.vehicle, this.run.vehicle.position, 0, this.aside, true)
    this.draw()
  }
  private get aside() { return this.mode === 'title' ? innerWidth > innerHeight ? 0.2 : 0.0001 : 0 }
  private wake() {
    try { this.sound ??= new Sound(this.muted); this.sound.setActive(true) } catch { /* sound is optional */ }
  }
  /** The truck's headlamps. They come on by themselves after dark, and L switches them. */
  private lights(on: boolean) { this.beams.visible = on; this.truck.lights(on) }
  private mood(i: number) {
    const { id } = SHIFTS[i], m = this.light.set(id)
    this.scenery?.mood(m.glow, m.from); vehicleMood(m.glow)
    this.lights(m.glow > 0); this.beams.material.opacity = m.glow ? m.glow ** 2 : 0.6
    wrapCrates(id === 'christmas')
  }
  private load(run: Shift) {
    this.run = run
    if (this.scenery) { this.scenery.root.removeFromParent(); dispose(this.scenery.root) }
    this.scenery = new Scenery(run.moon, run.def.id === 'christmas')
    for (const m of [...this.traffic, ...this.rovers]) m.root.removeFromParent()
    this.rovers = run.rovers.map(r => new TrafficModel({ kind: 'rover', colour: r.who.colour }))
    this.traffic = run.traffic.movers.map(m => new TrafficModel(m))
    this.scene.add(this.scenery.root, ...[...this.traffic, ...this.rovers].map(m => m.root))
    this.flights.forEach(f => f.mesh.removeFromParent()); this.flights = []
    this.dock.clear(); this.pointers.clear();
    this.shown = run.onboard; this.accumulator = 0; this.ending = 0; this.last = performance.now()
    this.input.clear()
  }
  title() { this.mode = 'title'; this.sound?.setActive(false); this.demo(); this.ui.title() }
  /** The bot drives the latest shift behind the title, over and over. */
  private demo() {
    const i = Math.max(0, SHIFTS.findLastIndex((_, i) => unlocked(i)))
    this.load(new Shift(SHIFTS[i])); this.bot = new Bot(this.run)
    for (let t = 0; t < 45 && !this.run.towing && !this.run.onboard; t += STEP) this.run.step(STEP, this.bot.input(STEP)) // start with something on board
    this.run.events = []; this.shown = this.run.onboard; this.mood(i)
    this.view.update(this.run.vehicle, this.run.vehicle.position, 0, this.aside, true)
  }
  start(i: number) {
    this.mode = 'playing'; this.index = i; this.bot = undefined
    this.wake(); this.sound?.play('tap')
    this.load(new Shift(SHIFTS[i])); this.mood(i); this.ui.play(this.run)
    this.view.update(this.run.vehicle, this.run.vehicle.position, 0, 0, true)
    setTimeout(() => { if (this.mode === 'playing' && this.run.time < 1) this.brief() }, 500)
  }
  pause() {
    if (this.mode === 'playing') { this.mode = 'paused'; this.ui.pause(); this.sound?.setActive(false) }
    else if (this.mode === 'paused') { this.mode = 'playing'; this.ui.play(this.run); this.sound?.setActive(true); this.last = performance.now() }
    this.input.clear()
  }
  private mute() { this.muted = !this.muted; saveMuted(this.muted); this.sound?.setMuted(this.muted); this.ui.muted(this.muted) }
  /** Says what the job is. */
  private brief() {
    const { kind, rover, def } = this.run
    this.ui.toast(kind === 'rocks' ? `Fetch ${def.rocks} moon rocks for the lab` : kind === 'supplies' ? 'Collect the supplies from the lander' : `${rover!.who.name[0].toUpperCase()}${rover!.who.name.slice(1)} left the lights on. Tow the rover home`)
  }
  private finish() {
    const { def, time, lost } = this.run, stars = starsFor(def, time, lost), { best, record } = saveBest(def.id, time, stars)
    this.mode = 'results'
    this.ui.results(this.index, this.run, stars, best, record, i => this.sound?.play('star', i))
    this.input.clear()
  }

  private fly(item: Item, size: number, from: Vector3, to: () => Vector3, length: number, height: number, done: () => void, end = size, spin = 0) {
    const mesh = itemMesh(item, size); mesh.position.copy(from); this.scene.add(mesh)
    this.flights.push({ mesh, from, to, age: 0, length, height, spin, size: [1, end / size], done })
  }
  private react(e: ShiftEvent) {
    const { x, z } = e.at, s = this.run, n = s.onboard, quiet = this.mode === 'title', near = Math.max(0, 1 - Math.hypot(x - s.vehicle.position.x, z - s.vehicle.position.z) / 70)
    const say = (text: string, warn = false) => { if (!quiet) this.ui.toast(text, warn) }, sound = (...a: Parameters<Sound['play']>) => { if (!quiet) this.sound?.play(...a) }
    const lands = (slot: number) => () => { this.shown = Math.max(this.shown, Math.min(slot + 1, s.onboard)) }
    if (['bump', 'done', 'honk', 'hitch', 'snap', 'landed'].includes(e.type)) sound(e.type as 'bump', e.power, near)
    switch (e.type) {
      case 'job': this.later(2.2); break
      case 'pickup': {
        const slot = n - 1
        this.fly(e.item!, LYING, new Vector3(e.loose!.x, land(e.loose!.x, e.loose!.z) + 0.1, e.loose!.z), () => this.truck.slot(slot), 0.5, 2.6, lands(slot), boxSize(slot))
        this.puffs.burst(e.loose!.x, land(e.loose!.x, e.loose!.z) + 0.6, e.loose!.z, [YELLOW, WHITE], 8, 0.2, 5)
        sound('pickup', n)
        if (e.loose!.fresh && n === s.def.rocks) say('That is the lot! Take them to the lab')
        break
      }
      case 'load': { // down the slide
        const slot = n - 1, { door } = LANDER
        this.fly(e.item!, boxSize(slot), new Vector3(door.x, land(door.x, door.z) + 2.6, door.z), () => this.truck.slot(slot), 0.8, 2.4, () => { lands(slot)(); sound('pickup', slot + 1); const p = this.truck.slot(slot); this.puffs.burst(p.x, p.y + 1, p.z, [YELLOW, WHITE], 6, 0.16, 4) }, boxSize(slot), 3)
        break
      }
      case 'loaded': say(`First stop: ${s.stop!.name}`); sound('full'); break
      case 'knock': {
        this.shown = Math.min(this.shown, n)
        const b = e.loose!
        this.fly(e.item!, boxSize(n), this.truck.slot(n), () => new Vector3(b.x, land(b.x, b.z) + 0.05, b.z), LAND, 7, () => { this.puffs.burst(b.x, land(b.x, b.z) + 0.2, b.z, [DUST, PALE], 14, 0.24, 3); sound('land') }, LYING, 7)
        sound('knock'); if (!quiet) this.view.shake(0.8)
        say(e.item!.rock ? 'A rock is loose! Catch it when it lands' : 'There goes a crate! Wait for it to land', true); break
      }
      case 'bump': if (!quiet && e.power! > 2) this.view.shake(e.power! * 0.09); break
      case 'drop': {
        this.shown = n
        const who = e.astronaut, to = who ?? LAB.door, turn = who?.yaw ?? Math.PI / 2, side = who ? 1.6 : 0
        const spot = new Vector3(to.x + Math.cos(turn) * side, land(to.x, to.z) + 0.1, to.z - Math.sin(turn) * side)
        this.fly(e.item!, boxSize(n), this.truck.slot(n), () => spot, 0.9, 4, () => {
          if (who) { const m = itemMesh(e.item!, 1.5); m.position.copy(spot); m.rotation.y = n * 0.4; this.dock.add(m); this.scenery!.cheer(who) } // rocks go straight in
          this.puffs.burst(spot.x, spot.y + 1, spot.z, [YELLOW, WHITE, 0x4fb0c9], 12, 0.2, 5); sound('drop', n)
        }, who ? 1.5 : boxSize(n), 4)
        if (who && n) say(`Thank you! Next: ${s.stop!.name}`)
        break
      }
      case 'bill':
        this.puffs.burst(x, land(x, z) + 1, z, { lamp: [0x8f949c, 0xffe3a6], flag: [0xdf3b30, YELLOW], dish: [WHITE, 0x8f949c], cone: [0xf07a22, WHITE] }[e.bill!], e.bill === 'cone' ? 6 : 16, 0.2, 6)
        sound(e.bill === 'lamp' || e.bill === 'dish' ? 'felled' : 'knock'); if (!quiet) this.view.shake(e.bill === 'cone' ? 0.15 : 0.5)
        say(billed(e.bill!), true); break
      case 'nose': say('Turn round: the rope is at the back', true); break
      case 'hitch': say('Roped up! Pull away gently'); break
      case 'snap': this.puffs.burst(e.rover!.x, land(e.rover!.x, e.rover!.z) + 1, e.rover!.z, [ORANGE, DUST], 14, 0.24, 7); if (!quiet) this.view.shake(0.7); say('The rope snapped! Go back, and be gentle', true); break
      case 'held': say('Pull straight, and keep pulling', true); break
      case 'out': this.puffs.burst(e.rover!.x, land(e.rover!.x, e.rover!.z) + 0.4, e.rover!.z, [DUST, PALE], 24, 0.3, 5); say('Out of the hole! Now back to the garage'); break
      case 'free': sound('honk', 1, 1); say('Plugged in. Next time, use the switch'); break
      case 'landed':
        for (const w of s.vehicle.wheels) this.kick(w.point, 5 + e.power! * 3, 2 + e.power! * 0.8)
        if (!quiet) this.view.shake(Math.min(0.8, e.power! * 0.12))
        if (e.air! > FLIGHT && !s.busy) say(`${e.air!.toFixed(1)} seconds of air! Not that there is any`)
        break
      case 'done':
        this.puffs.burst(x, land(x, z) + 2, z, [YELLOW, WHITE, 0x4fb0c9, 0xe5772e], 40, 0.28, 11)
        this.ending = 2.6 // confetti takes its time up here
        break
    }
  }
  /** Gives the last thing that was said time to be read before the next job. */
  private later(seconds: number) { const s = this.run; setTimeout(() => { if (this.run === s && this.mode === 'playing' && !s.done) this.brief() }, seconds * 1000) }

  private frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw)
    this.last = now
    if (this.input.consume('mute')) this.mute()
    if (this.input.consume('pause') && (this.mode === 'playing' || this.mode === 'paused')) this.pause()
    if (this.mode === 'paused' || document.hidden) return
    if (this.input.consume('lights') && this.mode === 'playing') { this.lights(!this.beams.visible); this.sound?.play('tap') }
    if (this.input.consume('reset') && this.mode === 'playing') { this.run.recover(); this.view.update(this.run.vehicle, this.run.vehicle.position, 0, 0, true) }
    const s = this.run, v = s.vehicle
    this.time += dt; this.accumulator += dt
    while (this.accumulator >= STEP) {
      this.input.update(STEP, v.yaw)
      s.step(STEP, this.bot ? this.bot.input(STEP) : this.input)
      this.accumulator -= STEP
    }
    for (const e of s.events.splice(0)) this.react(e)

    const at = this.truck.root.position
    this.truck.update(v, this.accumulator / STEP, dt, s.stack.slice(0, this.shown), this.time)
    if (this.beams.visible) drape(this.beams.geometry, at.x, at.z, 0.12, v.yaw)
    this.shadow.visible = v.air > 0
    if (this.shadow.visible) drape(this.shadow.geometry, at.x, at.z, 0.09, v.yaw)
    this.scenery!.update(dt, at)
    s.traffic.movers.forEach((m, i) => this.traffic[i].update(m, dt))
    s.rovers.forEach((r, i) => this.rovers[i].update({ x: r.x, z: r.z, yaw: r.yaw + Math.PI, v: r.v, wheels: -r.v }, dt, Math.max(0, 0.2 * (1 - r.moved / HOLE))))
    this.roped()
    this.dust(dt)
    this.puffs.update(dt)
    const landed: Flight[] = []
    this.flights = this.flights.filter(f => {
      f.age += dt
      const t = Math.min(1, f.age / f.length), to = f.to()
      f.mesh.position.lerpVectors(f.from, to, t); f.mesh.position.y += Math.sin(Math.PI * t) * f.height
      f.mesh.rotation.set(f.spin * t * 0.7, f.spin * t, 0); f.mesh.scale.setScalar(f.size[0] + (f.size[1] - f.size[0]) * t)
      if (t < 1) return true
      f.mesh.removeFromParent(); landed.push(f); return false
    })
    for (const f of landed) f.done() // which may send it off again
    this.view.update(v, at, dt, this.aside)
    const label = this.pointers.update(s, at, this.time, this.mode === 'playing')
    if (this.mode === 'playing') {
      this.sound?.update(v, this.input.throttle, this.input.isHeld('horn'))
      const p = label && new Vector3(label.x, label.y, label.z).project(this.view.camera)
      this.ui.update(s, this.shown, p && { x: (p.x + 1) / 2 * this.canvas.clientWidth, y: (1 - p.y) / 2 * this.canvas.clientHeight, metres: label.metres })
      if (s.done && (this.ending -= dt) <= 0) this.finish()
    } else this.sound?.update(v, 0, false)
    if (this.mode === 'title' && s.done && (this.ending -= dt) <= 0) this.demo()
    this.draw()
    this.adapt(raw)
  }
  /** The rope between the truck and the rover: straight when it is tight, on the ground in the middle when it isn't. */
  private roped() {
    const s = this.run, c = s.rover
    for (const m of this.rope) m.visible = s.towing
    if (!c || !s.towing) return
    const h = hitchOf(s.vehicle), a = new Vector3(h.x, land(h.x, h.z) + 0.55 + Math.max(0, s.vehicle.position.y - land(s.vehicle.position.x, s.vehicle.position.z) - 1), h.z), b = new Vector3(c.x + Math.sin(c.yaw) * TAIL, 0, c.z + Math.cos(c.yaw) * TAIL)
    b.y = land(b.x, b.z) + 0.6
    const m = a.clone().lerp(b, 0.5); if (!c.taut) m.y -= 0.4
    ;[[a, m], [m, b]].forEach(([p, q], i) => { this.rope[i].position.copy(p); this.rope[i].lookAt(q); this.rope[i].scale.set(1, 1, p.distanceTo(q)) })
  }
  /** Dust thrown up by something that hits the ground: out in a ring, and down again in neat curves, as there is no air to hang about in. */
  private kick({ x, z }: { x: number; z: number }, n: number, speed: number) {
    const { x: vx, z: vz } = this.run.vehicle.velocity
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, out = speed * (0.3 + Math.random() * 0.5); this.puffs.add(x, land(x, z) + 0.1, z, Math.random() < 0.5 ? DUST : PALE, 0.1 + Math.random() * 0.2, 2.2, Math.sin(a) * out + vx * 0.25, speed * (0.35 + Math.random() * 0.5), Math.cos(a) * out + vz * 0.25) }
  }
  /** Rooster tails from the wheels, more of it when they slide, and the thrusters that keep the truck level in the air. */
  private dust(dt: number) {
    const s = this.run, v = s.vehicle, f = v.forward
    v.wheels.forEach((w, i) => {
      if (w.grounded && v.speed > 3 && Math.random() < dt * (v.speed * 1.1 + w.skid * 40)) this.puffs.add(w.point.x, land(w.point.x, w.point.z) + 0.15, w.point.z, Math.random() < 0.5 ? DUST : PALE, 0.08 + Math.random() * 0.16, 1.8, -v.velocity.x * 0.18 + (Math.random() - 0.5) * 2, 1.2 + Math.random() * v.speed * 0.14, -v.velocity.z * 0.18 + (Math.random() - 0.5) * 2)
      if (v.air > 0.15 && Math.random() < dt * 14) { const side = i % 2 ? 1 : -1; this.puffs.add(w.point.x + f.z * side * 0.4, v.position.y - 0.4, w.point.z - f.x * side * 0.4, WHITE, 0.09 + Math.random() * 0.07, 0.3, v.velocity.x + f.z * side * 3, v.velocity.y - 5, v.velocity.z - f.x * side * 3, 0) }
    })
    for (const m of [...s.traffic.movers, ...s.rovers]) if (m.v > 2 && Math.random() < dt * m.v * 1.2) this.puffs.add(m.x - Math.sin(m.yaw) * 1.6, land(m.x, m.z) + 0.15, m.z - Math.cos(m.yaw) * 1.6, DUST, 0.08 + Math.random() * 0.12, 1.4, (Math.random() - 0.5) * 2, 1.5 + Math.random(), (Math.random() - 0.5) * 2)
  }
  private draw() { this.light.follow(this.view.focus, this.view.reach); this.renderer.render(this.scene, this.view.camera) }
  /** Lowers the resolution, a step at a time, if the device can't keep up. */
  private adapt(raw: number) {
    this.slow = raw > 0.2 ? this.slow : this.slow * 0.98 + raw * 0.02
    if (this.slow > 1 / 45 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.slow = 1 / 60; this.renderer.setPixelRatio(this.ratio); this.draw() } // not resize(), which makes the camera jump
  }
  /** For development and artwork: puts this many crates on board, or rocks. */
  boxes(n: number, rock = this.run.kind === 'rocks') { this.run.stack = Array.from({ length: Math.min(CAPACITY, n) }, (_, look) => ({ look, rock })); this.run.vehicle.setBoxes(n); this.shown = this.run.onboard }
  dispose() { this.controller.abort(); this.renderer.setAnimationLoop(null); this.input.dispose(); this.sound?.dispose(); if (this.scenery) dispose(this.scenery.root); this.renderer.dispose(); this.ui.root.remove() }
}
