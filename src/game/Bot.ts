import { DEEP, land, OBSTACLES, outward, room, slope, WIDE } from '../world/Moon'
import type { Point } from '../world/Moon'
import type { Shift } from './Shift'
import { angle } from './Rope'
import { apart, clamp, TUNING } from './Vehicle'
import type { DriveInput, Wall } from './Vehicle'

const CELL = 4, COLS = Math.ceil(WIDE * 2 / CELL), ROWS = Math.ceil(DEEP * 2 / CELL)
const NARROW = 2.7 // the truck needs this much on each side (m)
const STOP = 24 // metres from a bay where it starts to slow down for it
const spot = (i: number): Point => ({ x: (i % COLS + 0.5) * CELL - WIDE, z: (Math.floor(i / COLS) + 0.5) * CELL - DEEP })
const cellAt = (p: Point) => clamp(Math.floor((p.z + DEEP) / CELL), 0, ROWS - 1) * COLS + clamp(Math.floor((p.x + WIDE) / CELL), 0, COLS - 1)
/** How long each patch takes to cross, compared with level ground, or Infinity if there is something on it. */
const COST = Array.from({ length: COLS * ROWS }, (_, i) => { const p = spot(i), s = slope(p.x, p.z), r = outward(p.x, p.z) < 0.97 ? room(p, p, OBSTACLES) : 0; return r < NARROW ? Infinity : 1 + Math.hypot(s.x, s.z) * 2 + (r < 4 ? 1 : 0) })
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

/** Corners of a way from one place to another that keeps clear of everything solid, and of `shut` as well. */
export function route(from: Point, to: Point, shut: Wall[] = []): Point[] | undefined {
  const start = cellAt(from), end = cellAt(to), cost = new Map([[start, 0]]), last = new Map<number, number>(), done = new Set<number>(), open = [start]
  const price = (i: number) => i === end || i === start ? 1 : shut.some(w => { const p = spot(i); return apart(p.x, p.z, p.x, p.z, w) < NARROW }) ? Infinity : COST[i]
  const guess = (i: number) => cost.get(i)! + far(spot(i), spot(end)) / CELL
  while (open.length) {
    let k = 0
    for (let i = 1; i < open.length; i++) if (guess(open[i]) < guess(open[k])) k = i
    const [i] = open.splice(k, 1)
    if (i === end) break
    done.add(i)
    for (let r = -1; r <= 1; r++) for (let c = -1; c <= 1; c++) {
      const col = i % COLS + c, row = Math.floor(i / COLS) + r, n = row * COLS + col
      if (!r && !c || col < 0 || row < 0 || col >= COLS || row >= ROWS || done.has(n)) continue
      const total = cost.get(i)! + price(n) * Math.hypot(r, c)
      if (total < (cost.get(n) ?? Infinity)) { if (!cost.has(n)) open.push(n); cost.set(n, total); last.set(n, i) }
    }
  }
  if (!last.has(end) && end !== start) return
  const cells = [to]
  for (let i = last.get(end); i !== undefined && i !== start; i = last.get(i)) cells.unshift(spot(i))
  // Pull it tight.
  const line = [from]
  for (let i = 0; i < cells.length;) {
    let k = i
    for (let j = Math.min(cells.length - 1, i + 14); j > i; j--) if (room(line.at(-1)!, cells[j], OBSTACLES) > NARROW - 0.3 && shut.every(w => room(line.at(-1)!, cells[j], [w]) > NARROW - 0.3)) { k = j; break }
    line.push(cells[k]); i = k + 1
  }
  return line
}

/** Drives a shift carefully. It proves every shift can be finished, sets the par times and drives behind the title screen. */
export class Bot {
  private line: Point[] = []
  private goal = ''
  private i = 0
  private slow = 0
  private back = 0
  /** Held up by a buggy: find a way round it. */
  private around = false
  private shift: Shift
  constructor(shift: Shift) { this.shift = shift }

  private plan(target: Point & { kind: string }) {
    const { vehicle: v, rover } = this.shift, shut = this.shift.moon.movers.slice(this.around ? 0 : this.shift.traffic.movers.length)
    let goals: Point[] = [target]
    if (target.kind === 'rover') { // arrive from the rover's side, so that its back is towards it
      const s = Math.sin(rover!.yaw), c = Math.cos(rover!.yaw), side = Math.sign((v.position.x - rover!.x) * c - (v.position.z - rover!.z) * s) || 1
      const near = { x: target.x - s * 5 + c * side * 9, z: target.z - c * 5 - s * side * 9 }
      if (room(near, target) > 2) goals = [near, target]
    }
    let from: Point = { x: v.position.x, z: v.position.z }
    const corners: Point[] = [from]
    for (const g of goals) { corners.push(...(route(from, g, shut) ?? [from, g]).slice(1)); from = g }
    this.line = corners.slice(1).flatMap((b, i) => { const a = corners[i], n = Math.max(1, Math.round(far(a, b) / 1.5)); return Array.from({ length: n }, (_, k) => ({ x: a.x + (b.x - a.x) * (k + 1) / n, z: a.z + (b.z - a.z) * (k + 1) / n })) })
    this.i = 0
  }
  input(dt: number): DriveInput {
    const { vehicle: v, moon, towing, target } = this.shift, p = v.position, goal = `${target.kind}${target.x},${target.z}`, stop = target.kind !== 'item' && target.kind !== 'rock'
    const from = (q: Point) => far(q, p)
    if (goal !== this.goal || !this.line.length || from(this.line[this.i]) > 12) { this.goal = goal; this.plan(target); this.around = false }
    while (this.i < this.line.length - 1 && from(this.line[this.i + 1]) <= from(this.line[this.i])) this.i++
    let k = this.i
    const look = 4.5 + v.speed * 0.45
    while (k < this.line.length - 1 && from(this.line[k]) < look) k++
    const aim = this.line[k], yaw = v.yaw, error = from(aim) < 1.5 ? 0 : angle(Math.atan2(aim.x - p.x, aim.z - p.z) - yaw) // positive to the left
    const rover = this.shift.rover
    let want = towing ? rover!.taut ? rover!.moved < 8 ? 6 : 9 : 3 : 13
    // Slower for corners, and for crests: it likes to fly, but not far.
    for (let j = this.i; j + 6 < this.line.length && from(this.line[j]) < 26; j++) {
      const a = this.line[j], b = this.line[j + 3], c = this.line[j + 6], d = Math.max(0, from(b) - 5), bend = Math.abs(angle(Math.atan2(c.x - b.x, c.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z)))
      const crest = (2 * land(b.x, b.z) - land(a.x, a.z) - land(c.x, c.z)) / Math.max(1, far(a, c) / 2) ** 2
      if (bend > 0.25) want = Math.min(want, Math.sqrt((6 / bend) ** 2 + 6 * d))
      if (crest > 0.02) want = Math.min(want, Math.sqrt((towing ? 1.2 : 2.6) * TUNING.gravity / crest + 5 * d))
    }
    if (Math.abs(error) > 0.6) want = Math.min(want, 4.5)
    if (stop && from(target) < STOP) want = Math.min(want, from(target) < 2.2 || this.shift.busy ? 0 : Math.sqrt(5.5 * Math.max(0.3, from(target) - 1.5)))
    if (!stop && Math.abs(error) > 0.3 && from(target) < 14) want = Math.min(want, 5)
    // Straight at something solid?
    for (let d = 5; d < 6 + v.speed * 1.6; d += 1.5) { const q = { x: p.x + Math.sin(yaw) * d, z: p.z + Math.cos(yaw) * d }; if (room(q, q, moon.wallsNear(q.x, q.z, 2)) < 1.3) { want = Math.min(want, Math.sqrt(6 * Math.max(1.4, d - 6))); break } }
    // Anything in the way within braking distance?
    let blocked = false
    const soon = [...moon.movers, ...this.shift.traffic.movers.flatMap(m => [0.8, 1.7].map(t => { const x = Math.sin(m.yaw) * m.v * t, z = Math.cos(m.yaw) * m.v * t; return { ...m.wall, x0: m.wall.x0 + x, z0: m.wall.z0 + z, x1: m.wall.x1 + x, z1: m.wall.z1 + z } }))]
    for (let j = this.i, d = 0; j < this.line.length - 1 && d < 7 + v.speed * 1.8; j++) {
      const q = this.line[j]; d = from(q)
      if (d > 3 && soon.some(w => apart(q.x, q.z, q.x, q.z, w) < 2.2)) { want = Math.min(want, Math.sqrt(5 * Math.max(0, d - 8))); blocked = d < 10; break }
    }
    // Stuck against something: back up for a moment with the wheels turned the other way.
    this.slow = v.speed < 0.4 && this.shift.running && !this.shift.busy && !towing && want > (blocked ? -1 : 0.5) ? this.slow + dt : 0
    if (this.slow > (blocked ? 2.5 : 1.5)) { this.back = 1.8; this.slow = 0; this.around = blocked }
    if (this.around && this.back <= dt) this.line = [] // once it has backed off
    if ((this.back -= dt) > 0) return { steer: Math.sign(error), throttle: 0, brake: 1, handbrake: 0 }
    if (stop && !towing && Math.abs(error) > 1.1 && from(target) < 7 && from(target) > 2.2) this.back = 1.6 // too close to turn in to it
    if (!stop && Math.abs(error) > 0.9 && from(target) < 11 && !v.air) this.back = 2
    const speed = v.signedSpeed
    return { steer: clamp(-error * 2.2, -1, 1), throttle: speed < want ? 1 : 0, brake: speed > want + 1 || !want && speed > 0.3 ? 1 : 0, handbrake: want ? 0 : 1 }
  }
}
