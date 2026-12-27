import type { Moon, Point, Pose, Stuck } from '../world/Moon'
import { clamp } from './Vehicle'
import type { Vehicle, Wall } from './Vehicle'

export const HITCH = 4.1 // the tow hook is this far behind the middle of the truck (m)
export const TAIL = 2 // and the rover's this far behind the middle of the rover
const ROPE = 4.6, REACH = ROPE + TAIL
export const RING = 3.4 // radius of the ring to stop in (m)
export const HOLE = 6 // how far it has to be dragged before it is out of its hole (m)
export const SNAP = 5.5 // the rope breaks if it goes tight faster than this (m/s)
/** How hard it is to drag (N): in the hole, and over the plain. */
const HEAVY = 5200, EASY = 900
export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export const hitchOf = (v: Vehicle): Point => ({ x: v.position.x - Math.sin(v.yaw) * HITCH, z: v.position.z - Math.cos(v.yaw) * HITCH })

/** A rover with a flat battery, nose down in a hole. `yaw` is the way its tail points. */
export class Rover implements Pose {
  x: number
  z: number
  yaw: number
  /** parking: it has had a quick charge, and creeps into its slot. home: in it. */
  state: 'stuck' | 'roped' | 'parking' | 'home' = 'stuck'
  taut = false
  moved = 0
  v = 0
  readonly who: Stuck
  /** Where to stop the truck to put a rope on it. */
  ring: Point
  readonly wall: Wall = { x0: 0, z0: 0, x1: 0, z1: 0, r: 1.1 }
  private slot: Pose
  private wait = 1.2
  constructor(who: Stuck, slot: Pose) { this.who = who; this.slot = slot; this.ring = who.ring; ({ x: this.x, z: this.z, yaw: this.yaw } = who); this.place() }
  private place() { const s = Math.sin(this.yaw) * 0.95, c = Math.cos(this.yaw) * 0.95; Object.assign(this.wall, { x0: this.x - s, z0: this.z - c, x1: this.x + s, z1: this.z + c }) }
  private tracks(moon: Moon) { for (const s of [-0.85, 0.85]) moon.dust.press(s < 0 ? this.wall : this.slot, this.x + Math.cos(this.yaw) * s, this.z - Math.sin(this.yaw) * s) }
  /** True if the back of the truck is towards it, or at least its side. */
  faces(v: Vehicle) {
    const dx = v.position.x - this.x, dz = v.position.z - this.z, f = v.forward
    return (f.x * dx + f.z * dz) / (Math.hypot(dx, dz) || 1) > -0.65
  }
  /** One step on the rope. A slack one does nothing; a tight one holds the truck back until it pulls hard enough. */
  tow(v: Vehicle, dt: number, moon: Moon): 'snap' | undefined {
    const h = hitchOf(v), dx = h.x - this.x, dz = h.z - this.z, d = Math.hypot(dx, dz) || 1, x = dx / d, z = dz / d
    if (d <= REACH) { this.taut = d > REACH - 0.05 && this.taut; return }
    const away = v.velocity.x * x + v.velocity.z * z
    if (!this.taut && away > SNAP) return 'snap'
    this.taut = true
    const hold = Math.min(Math.max(0, away), (this.moved < HOLE ? HEAVY : EASY) / v.load.mass * dt)
    v.velocity.x -= x * hold; v.velocity.z -= z * hold
    const move = d - REACH
    this.x += x * move; this.z += z * move; this.moved += move
    this.yaw += angle(Math.atan2(x, z) - this.yaw) * Math.min(1, move * 0.45)
    this.tracks(moon); this.place()
  }
  /** Lets go of it for good. */
  release() { this.state = 'parking'; this.taut = false }
  /** Backs itself in, once the truck is out of the way. */
  step(dt: number, truck: Vehicle, moon: Moon) {
    if (this.state !== 'parking' || (this.wait -= dt) > 0) return
    const dx = this.slot.x - this.x, dz = this.slot.z - this.z, d = Math.hypot(dx, dz)
    if (d < 0.3) { this.state = 'home'; this.v = 0; return }
    const near = [0, 2.5, 5].some(k => Math.hypot(this.x + dx / d * k - truck.position.x, this.z + dz / d * k - truck.position.z) < 4.6)
    this.v += clamp((near ? 0 : Math.min(3, d + 0.3)) - this.v, -9 * dt, 3 * dt)
    this.x += dx / d * this.v * dt; this.z += dz / d * this.v * dt
    this.yaw += clamp(angle((d > 4 ? Math.atan2(dx, dz) : this.slot.yaw) - this.yaw), -1.6 * dt, 1.6 * dt) * Math.min(1, this.v)
    this.tracks(moon); this.place()
  }
}
