import { Group, Mesh, MeshBasicMaterial } from 'three'
import type { BufferGeometry, Object3D } from 'three'
import type { Item } from './game/Shift'
import { KINDS } from './game/Traffic'
import type { Kind } from './game/Traffic'
import { clamp, CAPACITY, TUNING } from './game/Vehicle'
import type { Vehicle } from './game/Vehicle'
import { land, slope } from './world/Moon'
import { Batch, flat, shade } from './world/Shapes'

const RED = 0xdf3b30
export const DARK = 0x26272d, STEEL = 0x8f949c, CREAM = 0xf3ead6, GLASS = 0x2c3f4d
/** How far the bed and cab stand above the chassis (m), and the underside of the bed in the body's own frame. */
const RAISE = 0.4, UNDER = 0.85, WHEEL = 0.52
const paint = flat() // shared by everything that moves
/** Moving things are lifted and warmed at night, so the truck and its load still stand out. */
export const vehicleMood = (glow: number) => { paint.color.setRGB(1 + glow * 2.4, 1 + glow * 1.5, 1 + glow * 0.5) }
const lamps = { head: new MeshBasicMaterial({ color: 0xfff2cf }), tail: new MeshBasicMaterial({ color: 0x7a1d1a }) }
export const solid = (b: Batch) => b.mesh(paint)

export function wheel(r: number, w: number, hub: number) {
  const b = new Batch()
  b.cylinder(DARK, r, w, { x: -w / 2, rz: -Math.PI / 2 }, 14).cylinder(hub, r * 0.55, w + 0.05, { x: -w / 2 - 0.025, rz: -Math.PI / 2 }, 8).box(STEEL, w + 0.08, r * 0.9, 0.12, { y: -r * 0.45 })
  return b.geometry()
}
/** Where each thing sits on the bed: [x, y, z, size, turn]. Bigger ones at the bottom, so all five show from above. */
const SLOTS: [number, number, number, number, number][] = [
  [0, 1.12, -2.35, 2.4, 0.02], [0, 1.12, 0.1, 2.4, -0.03], [0.08, 2.33, -2.1, 2, 0.14], [-0.05, 2.33, -0.05, 1.95, -0.12], [0.02, 3.34, -1.1, 1.65, 0.3],
]
const LAYER = [0, 0, 1, 1, 2]
export const boxSize = (i: number) => SLOTS[clamp(i, 0, CAPACITY - 1)][3]

/** The stripe on each crate, its paper at Christmas, or the crystals in each rock. The same colours are in ui/UI.ts. */
const TAPE = [0x4fb0c9, 0xf0b43c, 0x74b98a, 0xe98a7a, 0xa58fd0]
const items = new Map<string, BufferGeometry>()
let festive = false
/** Turns every crate into a present, or back again. */
export const wrapCrates = (on: boolean) => { festive = on }

function itemGeometry({ look, rock }: Item, size: number) {
  const key = `${look},${size},${festive},${rock}`
  let g = items.get(key)
  if (!g) {
    const b = new Batch(), colour = TAPE[look]
    if (rock) { // a dark lump, full of crystals
      const r = size * 0.5, turn = look * 1.3
      b.blob(shade(0x82756c, 0.92 + look * 0.05), r, { y: r * 0.62, ry: turn, sx: 1.08, sy: 0.78 }).blob(shade(0x998b80, 1), r * 0.62, { x: Math.sin(turn) * r * 0.5, y: r * 0.85, z: Math.cos(turn) * r * 0.4, ry: turn * 2 }, 0)
      for (let i = 0; i < 5; i++) { const a = turn + i * 1.55, u = i ? 0.42 : 0; b.cone(shade(colour, 0.9 + (i % 3) * 0.18), r * (i ? 0.27 : 0.36), r * (i ? 0.75 : 1), { x: Math.sin(a) * r * u, y: r * 1, z: Math.cos(a) * r * u, ry: a, rx: i ? 0.5 : 0.12 }, 5) }
    } else {
      const h = size * 0.55, t = size * 0.17, paper = festive ? colour : shade(0xe6e2da, 0.94 + look * 0.02), tape = festive ? CREAM : colour, d = size * (look % 2 ? 0.86 : 1)
      b.box(paper, size, h, d).box(tape, t, h + 0.03, d + 0.03).box(tape, size + 0.03, h + 0.025, t)
      if (festive) for (const s of [-1, 1]) b.cone(CREAM, size * 0.15, size * 0.34, { x: s * size * 0.32, y: h + size * 0.07, z: -s * size * 0.1, rz: s * Math.PI / 2, sx: 0.5, ry: 0.3 }, 7) // a bow
      else for (const u of [-1, 1]) for (const w of [-1, 1]) b.box(DARK, size * 0.13, h + 0.04, size * 0.13, { x: u * size * 0.45, z: w * d * 0.45 }) // corners
    }
    items.set(key, g = b.geometry())
  }
  return g
}
/** A crate or a rock, `size` across. */
export function itemMesh(item: Item, size: number) {
  const m = new Mesh(itemGeometry(item, size), paint)
  m.castShadow = m.receiveShadow = true
  return m
}

/** Somebody in a space suit, looking along +z, and the arm that waves. */
function suit(b: Batch, colour: number) {
  b.box(0xd9d5cc, 0.42, 0.9, 0.5, { x: -0.27 }).box(0xd9d5cc, 0.42, 0.9, 0.5, { x: 0.27 }).box(colour, 0.46, 0.16, 0.54, { x: -0.27, y: 0.45 }).box(colour, 0.46, 0.16, 0.54, { x: 0.27, y: 0.45 })
  b.taper(0xf1eee7, 1.15, 1.05, 0.75, 1, 0.65, { y: 0.85 }).box(colour, 1.18, 0.18, 0.78, { y: 1.05 }).box(0xb9b4ac, 0.9, 1, 0.42, { y: 1, z: -0.52 }).box(colour, 0.6, 0.12, 0.44, { y: 1.95, z: -0.52 })
  b.blob(0xf6f3ec, 0.56, { y: 2.32 }, 2).blob(0xe0a030, 0.46, { y: 2.38, z: 0.2, sy: 0.8 }, 2).box(0xf1eee7, 0.34, 0.95, 0.36, { x: -0.72, y: 0.95, rz: -0.25 })
  return b
}
export function astronaut(colour: number) {
  const body = new Group(), arm = solid(new Batch().box(0xf1eee7, 0.34, 1.05, 0.36, { y: -1 }).box(colour, 0.38, 0.2, 0.4, { y: -0.95 }))
  arm.position.set(0.62, 1.8, 0); body.add(solid(suit(new Batch(), colour)), arm); body.scale.setScalar(1.15)
  return { body, arm: arm as Object3D }
}

export class Truck {
  readonly root = new Group()
  private body = new Group()
  private wheels: Object3D[] = []
  private boxes: Mesh[]
  private beacons: Mesh
  private head: Mesh
  private tail: Mesh
  private spin = 0
  /** Extra lean of each layer of the load (rad) and its speed: each follows the one below. */
  private stack = [0, 0, 0]
  private rate = [0, 0, 0]

  constructor() {
    const base = new Batch(), b = new Batch(), head = new Batch(), tail = new Batch(), lift = -0.92
    // Chassis: stays with the wheels while the body sways above it.
    base.box(DARK, 0.3, 0.16, 0.7, { y: 0.45, z: -3.8 }).box(DARK, 1.5, 0.3, 7, { y: 0.45 }).box(DARK, 2.7, 0.34, 0.3, { y: 0.4, z: 3.55 }).box(STEEL, 0.5, 0.45, 1.2, { x: 1.1, y: 0.35, z: 0.2 }).box(STEEL, 0.5, 0.45, 1.2, { x: -1.1, y: 0.35, z: 0.2 })
    // Bed: planks, side rails and a headboard.
    b.box(0x9b3029, 2.9, 0.22, 5.3, { y: 0.85, z: -1.1 })
    for (let i = 0; i < 9; i++) b.box(shade(0x9a7550, 0.9 + (i % 3) * 0.08), 0.29, 0.06, 5.1, { x: -1.24 + i * 0.31, y: 1.06, z: -1.1 })
    for (const s of [-1, 1]) {
      b.box(RED, 0.12, 0.5, 5.3, { x: s * 1.44, y: 1.05, z: -1.1 }).box(shade(RED, 0.72), 0.16, 0.08, 5.3, { x: s * 1.44, y: 1.55, z: -1.1 })
      for (let i = 0; i < 5; i++) b.box(shade(RED, 0.72), 0.17, 0.5, 0.14, { x: s * 1.45, y: 1.05, z: -3.6 + i * 1.25 })
    }
    b.box(RED, 2.9, 0.5, 0.12, { y: 1.05, z: -3.7 }).box(CREAM, 1.6, 0.26, 0.06, { y: 1.16, z: -3.78 })
    b.box(shade(RED, 0.8), 2.9, 1.5, 0.14, { y: 1.05, z: 1.5 })
    // Cab: a fat, round-shouldered box with a big windscreen.
    b.taper(RED, 2.94, 1.15, 2.1, 2.94, 2.1, { y: 0.7, z: 2.68 }).taper(GLASS, 2.84, 0.78, 2.1, 2.5, 1.0, { y: 1.85, z: 2.58 })
    b.taper(0x7fa3b0, 2.3, 0.64, 2.14, 2.06, 1.16, { y: 1.93, z: 2.62 }) // sky in the windscreen
    b.taper(RED, 2.58, 0.24, 1.24, 2.4, 1.02, { y: 2.6, z: 2.42 }).box(CREAM, 0.5, 0.03, 0.96, { y: 2.83, z: 2.42 }).box(CREAM, 2.96, 0.16, 2.12, { y: 1.5, z: 2.68 })
    for (const s of [-1, 1]) {
      b.box(RED, 0.12, 0.85, 0.12, { x: s * 1.32, y: 1.84, z: 3.52, rx: -0.6 }).box(RED, 0.12, 0.85, 0.12, { x: s * 1.3, y: 1.84, z: 1.75 })
      b.box(DARK, 0.4, 0.07, 0.07, { x: s * 1.62, y: 2.1, z: 3.3 }).box(DARK, 0.1, 0.5, 0.34, { x: s * 1.78, y: 1.8, z: 3.3 })
      head.box(0xffffff, 0.5, 0.3, 0.1, { x: s * 1.02, y: 0.98, z: 3.72 })
      tail.box(0xffffff, 0.42, 0.18, 0.08, { x: s * 1.15, y: 0.88, z: -3.78 })
    }
    b.box(DARK, 1.3, 0.42, 0.08, { y: 0.88, z: 3.73 }).cylinder(STEEL, 0.13, 2.1, { x: -1.22, y: 1.1, z: 1.68 }, 8).cylinder(DARK, 0.16, 0.2, { x: -1.22, y: 3.2, z: 1.68 }, 8)
    b.box(DARK, 1.5, 0.08, 0.34, { y: 2.84, z: 2.08 })
    b.box(DARK, 2, RAISE, 6.6, { y: UNDER - RAISE, z: -0.2 }) // the frame, never taller than the bed's floor
    const lights = new Batch()
    for (const s of [-1, 1]) lights.cylinder(0xff9d2e, 0.17, 0.2, { x: s * 0.55, y: 2.92, z: 2.08 }, 8)
    this.beacons = lights.mesh(new MeshBasicMaterial({ vertexColors: true }), false)
    this.head = head.mesh(lamps.head.clone(), false); this.tail = tail.mesh(lamps.tail.clone(), false)
    this.boxes = SLOTS.map(() => new Mesh(undefined, paint))
    for (const m of this.boxes) m.castShadow = m.receiveShadow = true
    for (const s of [-1, 1]) b.cylinder(STEEL, 0.045, 2.2, { x: s * 1.3, y: 1.6, z: 1.6, rx: -0.2 }, 5).blob([0xffbe3d, 0x4fb0c9][(s + 1) / 2], 0.17, { x: s * 1.3, y: 3.8, z: 1.16 }) // aerials
    this.body.add(solid(b), this.head, this.tail, this.beacons, ...this.boxes)
    const chassis = solid(base), g = wheel(WHEEL, 0.44, CREAM)
    this.wheels = [[-1, TUNING.rearAxle], [1, TUNING.rearAxle], [-1, TUNING.frontAxle], [1, TUNING.frontAxle]].map(([s, z]) => {
      const pivot = new Group(), m = new Mesh(g, paint)
      m.castShadow = true; pivot.add(m); pivot.position.set(s * TUNING.wheelX, 0, z); return pivot
    })
    chassis.position.y = lift; this.body.position.y = lift + RAISE
    this.root.add(chassis, this.body, ...this.wheels)
  }
  /** World position of a slot, for things hopping on and off. */
  slot(i: number) {
    const [x, y, z] = SLOTS[clamp(i, 0, CAPACITY - 1)]
    this.root.updateMatrixWorld()
    return this.body.localToWorld(this.root.position.clone().set(x, y, z))
  }
  /** Headlamps on or off. */
  lights(on: boolean) { (this.head.material as MeshBasicMaterial).color.set(on ? 0xfff2cf : 0x8f8b80) }
  /**
   * The highest a wheel's middle can be drawn: just under the bed as it leans. A hard sway would carry the wheels up through
   * the planks, so past this they sink into the ground instead, which can't be seen from above. See "wheels" in tests/sim.test.mjs.
   */
  private ceiling(x: number) {
    const a = this.body.rotation.z, low = x - Math.sign(a) * 0.25 // the edge of the tyre that the bed comes down on
    return this.body.position.y + UNDER * Math.cos(a) + (low + UNDER * Math.sin(a)) * Math.tan(a) - WHEEL - 0.02
  }
  update(v: Vehicle, alpha: number, dt: number, load: Item[], time: number) {
    const { position, rotation } = v.interpolated(alpha)
    this.root.position.copy(position); this.root.quaternion.copy(rotation)
    this.body.rotation.z = v.roll - v.lean
    this.stack.forEach((_, i) => { // each layer chases the one below: further, and a little later
      const goal = (i ? this.stack[i - 1] : 0) + v.lean * 0.3
      this.rate[i] += ((goal - this.stack[i]) * 90 - this.rate[i] * 7) * dt
      this.stack[i] += this.rate[i] * dt
    })
    this.boxes.forEach((m, i) => {
      const [x, y, z, , turn] = SLOTS[i], tilt = this.stack[LAYER[i]]
      m.visible = i < load.length
      if (m.visible) m.geometry = itemGeometry(load[i], SLOTS[i][3])
      m.position.set(x + Math.sin(tilt) * (0.5 + LAYER[i] * 1.1), y, z)
      m.rotation.set(0, turn, -tilt * 0.8)
    })
    this.spin += v.signedSpeed * dt / WHEEL
    this.wheels.forEach((w, i) => {
      w.position.y = Math.min(v.wheels[i].mount.y - v.wheels[i].length + 0.09, this.ceiling(w.position.x))
      w.rotation.set(0, i > 1 ? -v.steerAngle : 0, 0); w.children[0].rotation.x = this.spin
    })
    ;(this.tail.material as MeshBasicMaterial).color.set(v.reversing ? 0xffffff : v.braking ? 0xff4a3a : 0x7a1d1a)
    ;(this.beacons.material as MeshBasicMaterial).color.setScalar(v.reversing || v.air ? 0.55 + 0.6 * Math.max(0, Math.sin(time * 9)) : 0.6)
  }
}

type Build = (b: Batch, colour: number) => void
const BODIES: Record<Kind, Build> = {
  buggy(b, c) { // two seats, a dish and somebody at the wheel
    b.box(0x5b606a, 1.5, 0.22, 3.6, { y: 0.62 }).box(c, 1.7, 0.4, 1, { y: 0.75, z: 1.3 }).box(c, 1.7, 0.3, 0.7, { y: 0.75, z: -1.45 }).box(CREAM, 1.72, 0.1, 0.3, { y: 1.15, z: 1.3 })
    for (const s of [-0.42, 0.42]) b.box(DARK, 0.7, 0.16, 0.7, { x: s, y: 0.9, z: -0.3 }).box(DARK, 0.7, 0.8, 0.14, { x: s, y: 0.95, z: -0.68, rx: -0.15 })
    for (const s of [-1, 1]) for (const z of [-1.25, 1.25]) b.box(c, 0.5, 0.1, 1.15, { x: s * 1.02, y: 1.02, z })
    b.cylinder(0x8f949c, 0.05, 1.3, { x: 0.6, y: 1, z: -1.5 }, 5).cylinder(CREAM, 0.15, 0.2, { x: 0.6, y: 2.2, z: -1.5, rx: 0.5 }, 12, 0.62)
    b.offset = { x: 0.42, y: 0.25, z: -0.35 }; b.box(0xf1eee7, 0.8, 0.85, 0.6, { y: 0.8 }).blob(0xf6f3ec, 0.5, { y: 2, z: 0.05 }, 2).blob(0xe0a030, 0.41, { y: 2.06, z: 0.23, sy: 0.8 }, 2).box(0xb9b4ac, 0.7, 0.8, 0.3, { y: 0.9, z: -0.42 }); b.offset = undefined
  },
  tanker(b, c) { // water ice, for the tea
    b.box(DARK, 1.9, 0.36, 7.2, { y: 0.6 }).box(c, 2.4, 1.3, 1.7, { y: 0.7, z: 2.75 }).taper(GLASS, 2.3, 0.65, 1.5, 1.9, 1, { y: 2, z: 2.75 }).box(shade(c, 1.15), 1.9, 0.12, 1, { y: 2.65, z: 2.72 })
    b.cylinder(0xe9e6df, 1.2, 4.9, { y: 1.95, z: -3.4, rx: Math.PI / 2 }, 16)
    for (const z of [-3.2, -1.9, -0.6, 0.8]) b.cylinder(c, 1.24, 0.28, { y: 1.95, z, rx: Math.PI / 2 }, 16)
    b.box(0x8f949c, 0.7, 0.2, 3.6, { y: 3.08, z: -1 }).cylinder(DARK, 0.35, 0.2, { y: 3.2, z: -2 }, 10).cylinder(DARK, 0.35, 0.2, { y: 3.2, z: 0 }, 10)
  },
  rover(b, c) { // all instruments, and nobody in it
    b.box(0xe9e6df, 1.6, 0.6, 3.3, { y: 0.7 }).box(c, 1.64, 0.2, 3.34, { y: 0.85 }).box(0x2c4f8f, 1.9, 0.1, 1.9, { y: 1.42, z: -0.65 })
    for (let i = -1; i < 2; i++) b.box(0x7fa8e0, 0.06, 0.12, 1.9, { x: i * 0.48, y: 1.42, z: -0.65 }).box(0x7fa8e0, 1.9, 0.12, 0.06, { y: 1.42, z: -0.65 + i * 0.5 })
    b.cylinder(0x8f949c, 0.09, 1.3, { x: 0.45, y: 1.2, z: 1 }, 6).box(c, 0.95, 0.42, 0.5, { x: 0.45, y: 2.4, z: 1.05 }).box(DARK, 0.26, 0.26, 0.1, { x: 0.2, y: 2.48, z: 1.32 }).box(DARK, 0.26, 0.26, 0.1, { x: 0.7, y: 2.48, z: 1.32 })
    b.cylinder(CREAM, 0.15, 0.22, { x: -0.5, y: 1.6, z: 0.9, rx: 0.4 }, 12, 0.7).box(0x8f949c, 0.14, 0.14, 1.2, { x: -0.3, y: 0.9, z: 2 })
  },
}
/** The other vehicles. They float over the crests as well. */
export class TrafficModel {
  readonly root = new Group()
  private wheels: Mesh[] = []
  private brakes: Mesh
  private spin = 0
  private y?: number
  private vy = 0
  constructor(m: { kind: Kind; colour: number }) {
    const { length, width, axle } = KINDS[m.kind], head = new Batch(), tail = new Batch(), r = 0.52, g = wheel(r, 0.42, STEEL), b = new Batch()
    for (const s of [-1, 1]) {
      head.box(0xffffff, 0.36, 0.22, 0.08, { x: s * (width / 2 - 0.62), y: 0.85, z: length / 2 - 0.12 }); tail.box(0xffffff, 0.3, 0.18, 0.08, { x: s * (width / 2 - 0.62), y: 0.85, z: -length / 2 + 0.12 })
      for (const z of m.kind === 'buggy' ? [-axle, axle] : [-axle, 0, axle]) { const w = new Mesh(g, paint); w.position.set(s * (width / 2 - 0.2), r, z); w.castShadow = true; this.wheels.push(w) }
    }
    BODIES[m.kind](b, m.colour)
    this.brakes = tail.mesh(lamps.tail.clone(), false)
    this.root.add(solid(b), head.mesh(lamps.head, false), this.brakes, ...this.wheels)
  }
  /** wheels: how fast they are turning (m/s), if that isn't how fast it is going. dive: nose down, in a hole (rad). */
  update(m: { x: number; z: number; yaw: number; v: number; wheels?: number }, dt: number, dive = 0) {
    const ground = land(m.x, m.z), s = slope(m.x, m.z), last = this.y ?? ground
    this.vy -= TUNING.gravity * dt; this.y = last + this.vy * dt
    if (this.y <= ground || ground - last > 2) { this.y = ground; this.vy = dt ? Math.min(4, Math.max(0, (ground - last) / dt)) : 0 }
    const up = this.y - ground > 0.05 ? 0.3 : 1, along = s.x * Math.sin(m.yaw) + s.z * Math.cos(m.yaw), across = s.x * Math.cos(m.yaw) - s.z * Math.sin(m.yaw)
    this.root.position.set(m.x, this.y, m.z); this.root.rotation.set(-Math.atan(along) * up + dive, m.yaw, Math.atan(across) * up, 'YXZ')
    this.spin += (m.wheels ?? m.v) * dt / 0.52
    for (const w of this.wheels) w.rotation.x = this.spin
    ;(this.brakes.material as MeshBasicMaterial).color.set(m.v < 0.3 ? 0xff4a3a : 0x7a1d1a)
  }
}
