import { LOOPS } from '../world/Moon'
import type { Moon, Point } from '../world/Moon'
import { clamp } from './Vehicle'
import type { Vehicle, Wall } from './Vehicle'

export type Kind = 'buggy' | 'tanker' | 'rover'
export const KINDS: Record<Kind, { length: number; width: number; axle: number; cruise: number }> = {
  buggy: { length: 3.9, width: 2.5, axle: 1.25, cruise: 6.5 },
  tanker: { length: 7.4, width: 2.5, axle: 2.3, cruise: 5 },
  rover: { length: 3.9, width: 2.2, axle: 1.25, cruise: 0 },
}
/** Who goes round which loop. */
const DRIVERS: { kind: Kind; colour: number }[] = [{ kind: 'buggy', colour: 0xf0b43c }, { kind: 'tanker', colour: 0x4f9ec4 }]

class Path {
  length = 0
  private along: number[] = []
  readonly points: Point[]
  constructor(points: Point[]) {
    this.points = points
    points.forEach((p, i) => { this.along.push(this.length); const q = points[(i + 1) % points.length]; this.length += Math.hypot(q.x - p.x, q.z - p.z) })
  }
  wrap(s: number) { return ((s % this.length) + this.length) % this.length }
  at(s: number): Point {
    s = this.wrap(s)
    let lo = 0, hi = this.along.length - 1
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.along[mid] <= s) lo = mid; else hi = mid - 1 }
    const p = this.points[lo], q = this.points[(lo + 1) % this.points.length], t = (s - this.along[lo]) / (Math.hypot(q.x - p.x, q.z - p.z) || 1)
    return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }
  }
}

export class Mover {
  x = 0; z = 0; yaw = 0; v = 0
  /** Seconds spent standing still behind something. */
  blocked = 0
  honk = 0
  readonly wall: Wall
  readonly path: Path
  /** Distance round the loop (m). */
  s: number
  readonly kind: Kind
  readonly colour: number
  readonly size
  constructor(kind: Kind, colour: number, points: Point[], s: number) {
    this.kind = kind; this.colour = colour; this.s = s
    this.path = new Path(points); this.size = KINDS[kind]
    this.wall = { x0: 0, z0: 0, x1: 0, z1: 0, r: this.size.width / 2 }
    this.place()
  }
  place() {
    const { axle, length, width } = this.size, a = this.path.at(this.s - axle), b = this.path.at(this.s + axle)
    this.x = (a.x + b.x) / 2; this.z = (a.z + b.z) / 2; this.yaw = Math.atan2(b.x - a.x, b.z - a.z)
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), h = (length - width) / 2
    Object.assign(this.wall, { x0: this.x - fx * h, z0: this.z - fz * h, x1: this.x + fx * h, z1: this.z + fz * h })
  }
}

const toSegment = (p: Point, w: Wall) => {
  const dx = w.x1 - w.x0, dz = w.z1 - w.z0, t = clamp(((p.x - w.x0) * dx + (p.z - w.z0) * dz) / (dx * dx + dz * dz || 1), 0, 1)
  return Math.hypot(p.x - w.x0 - dx * t, p.z - w.z0 - dz * t)
}

/** A buggy and an ice tanker on loops that never cross. They stop and honk for anything in the way. */
export class Traffic {
  readonly movers: Mover[]
  honks: Mover[] = []
  private truck: Wall = { x0: 0, z0: 0, x1: 0, z1: 0, r: 1.5 }

  constructor(count: number) { this.movers = DRIVERS.slice(0, count).map(({ kind, colour }, i) => new Mover(kind, colour, LOOPS[i], 30)) }
  /** others: any rovers that are standing about. */
  step(dt: number, truck: Vehicle, moon: Moon, others: Wall[] = []) {
    this.honks = []
    const { x, z } = truck.position, fx = Math.sin(truck.yaw) * 2.25, fz = Math.cos(truck.yaw) * 2.25
    Object.assign(this.truck, { x0: x - fx, z0: z - fz, x1: x + fx, z1: z + fz })
    for (const m of this.movers) {
      const front = m.size.length / 2, wide = m.size.width / 2
      let gap = Infinity
      for (let d = 0.5; d < 6 + m.v * m.v / 5; d += 1) {
        const p = m.path.at(m.s + front + d)
        if (toSegment(p, this.truck) < wide + this.truck.r + 0.3 || others.some(w => toSegment(p, w) < wide + w.r + 0.4)) { gap = d; break }
      }
      const want = Math.min(m.size.cruise, gap === Infinity ? 99 : Math.sqrt(7 * Math.max(0, gap - 2.5)))
      m.v = Math.max(0, m.v + clamp(want - m.v, -7 * dt, 2 * dt))
      if (m.v < 0.1 && want < 0.5) m.blocked += dt; else if (m.v > 0.5) m.blocked = 0
      m.honk -= dt
      if (m.blocked > 1 && m.honk <= 0) { m.honk = 2.8; this.honks.push(m) }
      m.s = m.path.wrap(m.s + m.v * dt)
      m.place()
      if (m.v > 0.2) for (const f of [-1, 1]) for (const w of [-1, 1]) {
        const sin = Math.sin(m.yaw), cos = Math.cos(m.yaw), across = w * (wide - 0.25)
        moon.dust.press(m.path.points[f + 1 + (w + 1) / 2], // any object will do to tell one wheel from another
          m.x + sin * f * m.size.axle + cos * across, m.z + cos * f * m.size.axle - sin * across, 150)
      }
    }
  }
}
