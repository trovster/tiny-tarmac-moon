import { ASTRONAUTS, BAY, GARAGE, LAB, land, LANDER, Moon, outward, ROCKS, room, seeded, START, STUCK } from '../world/Moon'
import type { Astronaut, Bill, Point, Thing } from '../world/Moon'
import { angle, HOLE, RING, Rover } from './Rope'
import { Traffic } from './Traffic'
import { apart, CAPACITY, TUNING, Vehicle } from './Vehicle'
import type { DriveInput } from './Vehicle'

export type JobKind = 'rocks' | 'supplies' | 'rover'
export type ShiftId = 'step' | 'rations' | 'rover' | 'night' | 'christmas'
export interface ShiftDef { id: ShiftId; name: string; jobs: JobKind[]; rocks: number; stops: number; traffic: number; seed: number; par: number }
/** par: a little over the bot's time (s), checked by the tests. Beat it for the second star. rocks: how many to fetch at a time. stops: astronauts in a round. */
export const SHIFTS: ShiftDef[] = [
  { id: 'step', name: 'One Small Step', jobs: ['rocks'], rocks: 3, stops: 0, traffic: 0, seed: 3, par: 50 },
  { id: 'rations', name: 'Space Rations', jobs: ['supplies'], rocks: 0, stops: 4, traffic: 1, seed: 4, par: 100 },
  { id: 'rover', name: 'Rover and Out', jobs: ['rover', 'rocks'], rocks: 4, stops: 0, traffic: 2, seed: 0, par: 110 },
  { id: 'night', name: 'Dark Side', jobs: ['supplies', 'rover', 'rocks'], rocks: 4, stops: 3, traffic: 2, seed: 5, par: 180 },
  { id: 'christmas', name: 'Christmas', jobs: ['rocks', 'supplies', 'rover', 'supplies'], rocks: 5, stops: 4, traffic: 2, seed: 10, par: 280 },
]
export const KNOCK_SPEED = 4 // a hit harder than this (m/s) loses what you are carrying
export const HARD = 5.8 // and so does coming down faster than this (m/s)
const GRACE = 1.5 // seconds before anything else can be lost
export const LAND = 1.7 // seconds that something thrown off spends in the air: there is no hurry up here
export const FLIGHT = 1.4 // seconds in the air worth mentioning
export const starsFor = (def: ShiftDef, time: number, lost: number) => [true, time <= def.par, lost === 0]

/** What you pay for hitting, how much (£), and why. */
export const BILLS: Record<Bill, { cost: number; why: string }> = {
  cone: { cost: 5, why: 'That cone came 384,000 km' },
  flag: { cost: 20, why: 'Somebody planted that' },
  lamp: { cost: 250, why: 'Bill from mission control' },
  dish: { cost: 400, why: 'There goes the telly' },
}

/** A crate, or a moon rock. look: which size and label (0 to 4). */
export interface Item { look: number; rock: boolean }
/** Something lying about. fresh: a rock that nobody has picked up yet. */
export interface Loose extends Point { id: number; age: number; item: Item; fresh: boolean }
export type TargetKind = 'item' | 'rock' | 'lab' | 'lander' | 'astronaut' | 'rover' | 'garage'
export interface ShiftEvent {
  type: 'job' | 'pickup' | 'load' | 'loaded' | 'drop' | 'knock' | 'bill' | 'bump' | 'honk' | 'nose' | 'hitch' | 'snap' | 'out' | 'free' | 'landed' | 'held' | 'done'
  at: Point; power?: number; air?: number; loose?: Loose; item?: Item; bill?: Bill; rover?: Rover; astronaut?: Astronaut
}
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

/** One shift: the whole game without any drawing. */
export class Shift {
  readonly def: ShiftDef
  readonly moon = new Moon()
  readonly vehicle = new Vehicle()
  readonly traffic: Traffic
  /** Only the ones for this shift. */
  readonly rovers: Rover[]
  events: ShiftEvent[] = []
  time = 0
  running = false
  done = false
  /** Index of the job being done. */
  job = 0
  /** Standing in a bay while things are loaded or unloaded: the truck can't be driven. */
  busy = false
  /** On the truck, from the bottom up. The last is the first to come off, or to be lost. */
  stack: Item[] = []
  /** Rocks to fetch, and whatever has come off. */
  loose: Loose[] = []
  /** The rover for this job, and the astronauts for this round. */
  rover?: Rover
  round: Astronaut[] = []
  delivered = 0
  /** Things thrown off, and ropes snapped. */
  lost = 0
  /** The longest flight (s). */
  best = 0
  /** How many of each thing you have hit and have to pay for. */
  readonly hits: Record<Bill, number> = { cone: 0, flag: 0, lamp: 0, dish: 0 }
  private crates = 0 // still in the lander
  private towed = 0
  private grace = 0
  private wait = 0
  private toppled = 0
  private told = false
  private strain = 0
  private ids = 0

  constructor(def: ShiftDef) {
    this.def = def
    this.rovers = def.jobs.filter(j => j === 'rover').map((_, i) => new Rover(STUCK[(def.seed + i) % STUCK.length], GARAGE.slots[i]))
    this.traffic = new Traffic(def.traffic)
    this.vehicle.reset(START.x, START.z, START.yaw, land(START.x, START.z))
    this.begin()
  }
  get kind(): JobKind { return this.def.jobs[Math.min(this.job, this.def.jobs.length - 1)] }
  get onboard() { return this.stack.length }
  get towing() { return this.rover?.state === 'roped' }
  /** Everything you have to pay (£). */
  get owed() { return (Object.keys(BILLS) as Bill[]).reduce((sum, b) => sum + this.hits[b] * BILLS[b].cost, 0) }
  get stop(): Astronaut | undefined { return this.round[this.delivered] }
  /** Where the arrow points: something that came off first, then whatever the job needs next. */
  get target(): Point & { kind: TargetKind } {
    let p: Loose | undefined
    for (const o of this.loose) if (!p || (p.fresh === o.fresh ? far(o, this.vehicle.position) < far(p, this.vehicle.position) : p.fresh)) p = o
    if (p) return { x: p.x, z: p.z, kind: p.fresh ? 'rock' : 'item' }
    if (this.kind === 'rocks') return { ...LAB.bay, kind: 'lab' }
    if (this.kind === 'supplies') return this.crates ? { ...LANDER.bay, kind: 'lander' } : { ...(this.stop ?? LANDER).bay, kind: 'astronaut' }
    return this.towing ? { ...GARAGE.bay, kind: 'garage' } : { ...this.rover!.ring, kind: 'rover' }
  }
  private emit(type: ShiftEvent['type'], more: Partial<ShiftEvent> = {}) { this.events.push({ type, at: { x: this.vehicle.position.x, z: this.vehicle.position.z }, ...more }) }
  private carry() { this.vehicle.setBoxes(this.stack.length) }

  /** Sets up the current job. */
  private begin() {
    this.rover = undefined; this.told = false; this.wait = 0
    const rand = seeded(this.def.seed * 7919 + this.job * 104729 + 1)
    const pick = <T>(list: T[], n: number) => list.map(o => ({ o, k: (rand(), rand()) })).sort((a, b) => a.k - b.k).slice(0, n).map(({ o }) => o)
    if (this.kind === 'supplies') { // whoever is nearest next
      const left = pick(ASTRONAUTS, this.def.stops)
      this.round = []; this.delivered = 0; this.crates = left.length
      for (let from: Point = LANDER.bay; left.length;) { left.sort((a, b) => far(from, a.bay) - far(from, b.bay)); const next = left.shift()!; this.round.push(next); from = next.bay }
    } else if (this.kind === 'rocks') this.loose = pick(ROCKS, this.def.rocks).map((p, look) => ({ ...p, id: ++this.ids, age: LAND, fresh: true, item: { look, rock: true } }))
    else this.rover = this.rovers[this.towed]
  }
  private finish() {
    this.job++
    this.done = this.job === this.def.jobs.length
    if (!this.done) this.begin()
    this.emit(this.done ? 'done' : 'job')
  }
  /** Standing within `r` of a place. */
  private at(p: Point, r: number, slow = 1.3) { return far(this.vehicle.position, p) < r && this.vehicle.speed < slow && !this.vehicle.air }

  step(dt: number, input: DriveInput) {
    const v = this.vehicle, { moon, traffic } = this
    if (this.busy || this.done) input = { steer: 0, throttle: 0, brake: 0, handbrake: 1 }
    else if (input.throttle || input.brake) this.running = true
    if (this.running && !this.done) this.time += dt
    const rovers = this.rovers.filter(r => r.state !== 'roped').map(r => r.wall)
    moon.movers = [...traffic.movers.map(m => m.wall), ...rovers]
    v.step(dt, input, moon)
    if (v.speed > 0.2) for (const w of v.wheels) if (w.grounded) moon.dust.press(w, w.point.x, w.point.z)
    traffic.step(dt, v, moon, rovers)
    for (const m of traffic.honks) this.emit('honk', { at: { x: m.x, z: m.z } })
    for (const r of this.rovers) r.step(dt, v, moon)
    this.toppled = v.up.y < 0.4 ? this.toppled + dt : 0
    if (this.toppled > 2 || !Number.isFinite(v.position.x) || outward(v.position.x, v.position.z) > 1.04) this.recover()
    this.grace -= dt
    for (const b of this.loose) b.age += dt
    if (this.done) return

    const { wall, bump, post, landed, air } = v.events, felled = v.events.felled as Thing[]
    for (const p of felled) { this.hits[p.kind]++; this.emit('bill', { bill: p.kind, at: { x: p.x, z: p.z } }) }
    if (wall > 1) this.emit('bump', { power: wall })
    else if (post > 1 && !felled.length) this.emit('bump', { power: post })
    else if (bump > 2 && !air) this.emit('bump', { power: bump * 0.5 })
    if (air) {
      this.best = Math.max(this.best, air)
      this.emit('landed', { power: landed, air })
      moon.dust.mark(v.position, 3.4, Math.min(150, 40 + landed * 20))
    }
    if (wall > KNOCK_SPEED || felled.some(p => !p.soft) || landed > HARD) this.knock()

    this.collect()
    if (this.kind === 'supplies') this.trade(dt)
    else if (this.kind === 'rocks') this.unload(dt)
    else this.pull(dt)
  }

  /** The truck is filled at the lander; each astronaut gets the crate on top. */
  private trade(dt: number) {
    if (this.crates) {
      if (!this.busy && this.at(LANDER.bay, BAY)) { this.busy = true; this.wait = 0.5 }
      if (!this.busy || (this.wait -= dt) > 0) return
      this.wait = 0.45
      const item: Item = { look: (this.crates-- + this.def.seed) % CAPACITY, rock: false }
      this.stack.push(item); this.carry(); this.emit('load', { item })
      if (!this.crates) { this.busy = false; this.emit('loaded') }
      return
    }
    const stop = this.stop
    if (!stop || !this.onboard) return
    if (!this.busy && this.at(stop.bay, BAY)) { this.busy = true; this.wait = 0.45 }
    if (!this.busy || (this.wait -= dt) > 0) return
    const item = this.stack.pop()!
    this.busy = false; this.carry(); this.delivered++
    this.emit('drop', { item, astronaut: stop })
    if (this.delivered === this.round.length) this.finish()
  }
  /** Once every rock is on board, they all go into the lab. */
  private unload(dt: number) {
    if (this.loose.length || !this.onboard) return
    if (!this.busy && this.at(LAB.bay, BAY)) { this.busy = true; this.wait = 0.45 }
    if (!this.busy || (this.wait -= dt) > 0) return
    this.wait = 0.4
    const item = this.stack.pop()!
    this.carry(); this.emit('drop', { item })
    if (!this.onboard) { this.busy = false; this.finish() }
  }
  /** A rope on the back of the rover, a long, steady pull, and then home. */
  private pull(dt: number) {
    const rover = this.rover!, v = this.vehicle
    if (rover.state === 'stuck') {
      const here = this.at(rover.ring, RING), faces = rover.faces(v)
      if (here && !faces) { if (!this.told) this.emit('nose'); this.told = true } else if (far(v.position, rover.ring) > RING * 2) this.told = false
      this.wait = here && faces ? this.wait + dt : 0
      if (this.wait > 0.35) { this.wait = 0; rover.state = 'roped'; rover.taut = false; this.emit('hitch', { rover }) }
      return
    }
    const before = rover.moved, e = rover.tow(v, dt, this.moon)
    this.strain = rover.taut && v.speed < 0.25 && this.running ? this.strain + dt : 0
    if (this.strain > 4) { this.strain = -6; this.emit('held') }
    if (before < HOLE && rover.moved >= HOLE) this.emit('out', { rover })
    if (e === 'snap') { rover.state = 'stuck'; this.lost++; this.wait = -1; this.emit('snap', { rover }); this.reach(rover) }
    else if (rover.moved > HOLE && this.at(GARAGE.bay, BAY)) { rover.release(); this.towed++; this.emit('free', { rover }); this.finish() }
  }
  /** Where to stop for a rover that has been dragged part of the way: at the end of the rope. */
  private reach(r: Rover) { if (r.moved >= 1) r.ring = { x: r.x + Math.sin(r.yaw) * 8.5, z: r.z + Math.cos(r.yaw) * 8.5 } }
  private collect() {
    const v = this.vehicle, f = v.forward
    for (const b of [...this.loose]) {
      if (b.age < LAND || this.onboard === CAPACITY || this.busy) continue
      const dx = b.x - v.position.x, dz = b.z - v.position.z
      if (Math.abs(dx * f.x + dz * f.z) > TUNING.halfLength + 1 || Math.abs(dx * f.z - dz * f.x) > TUNING.halfWidth + 1.2 || v.position.y - land(b.x, b.z) > 3) continue // or it floats right over it
      this.loose.splice(this.loose.indexOf(b), 1)
      this.stack.push(b.item); this.carry(); this.emit('pickup', { loose: b, item: b.item })
    }
  }
  /** Bounces the top thing off, on to a clear spot near by. */
  private knock() {
    if (this.grace > 0 || !this.onboard || this.busy) return
    const { x, z } = this.vehicle.position
    const spot = this.moon.clearNear(x, z, 7, p => !this.loose.some(b => far(b, p) < 3) && this.space(p))
    const loose: Loose = { ...spot, id: ++this.ids, age: 0, item: this.stack.pop()!, fresh: false }
    this.loose.push(loose); this.carry()
    this.grace = GRACE; this.lost++
    this.emit('knock', { loose, item: loose.item })
  }
  /** Nowhere near a rover. */
  private space(p: Point) { return this.rovers.every(r => apart(p.x, p.z, p.x, p.z, r.wall) > 4.2) }
  /** Puts the truck back on the nearest clear, level spot, facing a way it can go. The rope comes off. */
  recover(yaw = this.vehicle.yaw || 0) {
    const v = this.vehicle, x = Number.isFinite(v.position.x) ? v.position.x : START.x, z = Number.isFinite(v.position.z) ? v.position.z : START.z
    const p = this.moon.clearNear(x, z, 0, q => this.space(q) && !this.loose.some(d => far(d, q) < 6))
    if (this.towing) { this.rover!.state = 'stuck'; this.reach(this.rover!); this.wait = 0 }
    const clear = (a: number) => room(p, { x: p.x + Math.sin(a) * 10, z: p.z + Math.cos(a) * 10 }, this.moon.wallsNear(p.x, p.z, 12)) > 1.8
    const ways = Array.from({ length: 16 }, (_, i) => yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8)
    v.reset(p.x, p.z, angle(ways.find(clear) ?? yaw), land(p.x, p.z))
    this.toppled = 0
  }
}
