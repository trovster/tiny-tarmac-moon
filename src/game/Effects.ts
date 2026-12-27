import { AdditiveBlending, CanvasTexture, Color, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three'
import { land } from '../world/Moon'
import type { Bill, Thing } from '../world/Moon'
import { Batch, flat, lay } from '../world/Shapes'
import { TUNING } from './Vehicle'

const m4 = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), axis = new Vector3(), lean = new Quaternion()

/** Chunky round puffs: dust, sparks and confetti. There is no air, so nothing drifts: it goes up, and it comes down. */
const PUFFS = 260
export class Puffs {
  readonly mesh = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshLambertMaterial({ flatShading: true, emissive: 0xffffff, emissiveIntensity: 0.12 }), PUFFS)
  private list = Array.from({ length: PUFFS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 9, life: 1, size: 0, fall: 0 }))
  private next = 0
  private colour = new Color()
  constructor() { this.mesh.frustumCulled = false; this.mesh.castShadow = true; for (let i = 0; i < PUFFS; i++) this.mesh.setColorAt(i, this.colour.set(0xffffff)); this.update(0) }
  add(x: number, y: number, z: number, colour: number, size: number, life: number, vx = 0, vy = 0.6, vz = 0, fall = TUNING.gravity) {
    const i = this.next; this.next = (i + 1) % PUFFS
    Object.assign(this.list[i], { x, y, z, vx, vy, vz, age: 0, life, size, fall })
    this.mesh.setColorAt(i, this.colour.set(colour)); this.mesh.instanceColor!.needsUpdate = true
  }
  burst(x: number, y: number, z: number, colours: number[], n: number, size: number, speed: number, fall = TUNING.gravity) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.8); this.add(x, y, z, colours[i % colours.length], size * (0.5 + Math.random()), 0.8 + Math.random() * 0.8, Math.cos(a) * v, 1 + Math.random() * speed * 0.6, Math.sin(a) * v, fall) }
  }
  update(dt: number) {
    this.list.forEach((o, i) => {
      o.age += dt
      const t = o.age / o.life
      if (t < 1) {
        o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.vy -= o.fall * dt
        if (o.vy < 0 && o.y < land(o.x, o.z)) o.age = o.life // back to being ground
      }
      const r = t < 1 ? o.size * (1 - t * 0.6) : 0
      this.mesh.setMatrixAt(i, m4.compose(p.set(o.x, o.y, o.z), q.identity(), s.setScalar(r)))
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

/** A picture made from a brightness (0 to 1) for each point (0 to 1 across and down), added to whatever it is drawn over. */
export function glow(w: number, h: number, colour: number, level: (u: number, v: number) => number) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, image = ctx.createImageData(w, h)
  canvas.width = w; canvas.height = h
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = level((x + 0.5) / w, (y + 0.5) / h) * 255; image.data.set([v, v, v, 255], (y * w + x) * 4) }
  ctx.putImageData(image, 0, 0)
  return new MeshBasicMaterial({ map: new CanvasTexture(canvas), color: colour, transparent: true, blending: AdditiveBlending, depthWrite: false })
}

/** A fan of light on the ground ahead of the truck, for drape() to lay. */
export function headlights() {
  const beam = (x: number, far: number) => { const spread = 0.05 + far * 0.2, across = Math.abs(x) / spread; return Math.exp(-across * across) }
  const material = glow(128, 256, 0xdcbd84, (u, v) => { const far = 1 - v; return Math.min(1, 0.42 * (beam(u - 0.44 + far * 0.08, far) + beam(u - 0.56 - far * 0.08, far)) * (1 - far) ** 1.5 * Math.min(1, far * 8)) })
  const m = new Mesh(new PlaneGeometry(17, 18, 14, 14).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0, 13.6), material)
  m.frustumCulled = false; m.renderOrder = 1
  return m
}

/** Lamps, dishes, cones and flags: they wobble when nudged, and go over when they are hit. The light ones go for a long, slow slide as well. */
export class Things {
  readonly root = new Group()
  private things: Thing[]
  private meshes: Record<Bill, InstancedMesh>
  private heads: InstancedMesh
  private pools: InstancedMesh
  private index: number[]
  private state: { tilt: number; speed: number; slide: number }[]
  private lit = 0
  constructor(things: Thing[]) {
    this.things = things
    const count = { lamp: 0, cone: 0, flag: 0, dish: 0 }
    this.index = things.map(o => count[o.kind]++)
    const b = new Batch(), h = new Batch(), c = new Batch(), f = new Batch(), d = new Batch() // the arm of a lamp reaches out along +z
    b.cylinder(0x3b4048, 0.5, 0.2, {}, 8).cylinder(0x8f949c, 0.12, 4.9, { y: 0.1 }, 8, 0.09).box(0x8f949c, 0.12, 0.12, 1.5, { y: 4.9, z: 0.62 }).taper(0xe9e6df, 0.72, 0.24, 1.15, 0.5, 0.9, { y: 4.92, z: 1.5 }).box(0x2c4f8f, 1.5, 0.08, 0.9, { y: 5.15, z: -0.3 })
    for (let i = 0; i < 3; i++) b.cylinder(i % 2 ? 0xe9e2d2 : 0xffbe3d, 0.145, 0.32, { y: 0.55 + i * 0.32 }, 8)
    h.box(0xffffff, 0.6, 0.1, 1, { y: 4.82, z: 1.5 })
    c.box(0x2f3138, 0.74, 0.08, 0.74).cylinder(0xf07a22, 0.28, 0.4, { y: 0.08 }, 9, 0.2).cylinder(0xf6f1e4, 0.21, 0.24, { y: 0.44 }, 9, 0.15).cylinder(0xf07a22, 0.15, 0.3, { y: 0.66 }, 9, 0.06)
    // The flag has a wire along the top to hold it out, and leans back so that it can be seen from above.
    f.cylinder(0xe9e6df, 0.07, 3, {}, 6).cylinder(0x3b4048, 0.28, 0.1, {}, 8).box(0xe9e6df, 1.95, 0.07, 0.07, { x: 0.95, y: 2.95 })
    for (let i = 0; i < 4; i++) f.box([0xdf3b30, 0xffbe3d][i % 2], 0.46, 1.15, 0.06, { x: 0.3 + i * 0.46, y: 2.95, z: 0.1 * (i % 2), rx: 2.25 })
    d.cylinder(0x3b4048, 1, 0.3, {}, 10).cylinder(0x8f949c, 0.22, 1.8, { y: 0.2 }, 8).cylinder(0xd9d5cc, 0.4, 0.6, { y: 2, rx: 0.6 }, 16, 1.9).cylinder(0xf6f3ec, 0.3, 0.42, { y: 2.2, z: 0.12, rx: 0.6 }, 16, 1.66).cylinder(0x3b4048, 0.05, 1.3, { y: 2.3, z: 0.15, rx: 0.6 }, 5).blob(0xdf3b30, 0.2, { y: 3.4, z: 0.9 })
    const make = (g: Batch, n: number) => { const o = new InstancedMesh(g.geometry(), flat(), n); o.castShadow = o.receiveShadow = true; return o }
    this.meshes = { lamp: make(b, count.lamp), cone: make(c, count.cone), flag: make(f, count.flag), dish: make(d, count.dish) }
    this.heads = new InstancedMesh(h.geometry(), new MeshBasicMaterial({ color: 0xd9d4c8 }), count.lamp)
    this.pools = new InstancedMesh(new PlaneGeometry(17, 17).rotateX(-Math.PI / 2), pool(0xb98a58), count.lamp)
    this.state = things.map(() => ({ tilt: 0, speed: 0, slide: 0 }))
    this.root.add(...this.all)
    for (const o of this.all) o.frustumCulled = false
    this.update(0, true)
  }
  private get all() { return [...Object.values(this.meshes), this.heads, this.pools] }
  /** glow: 0 by day, 1 at night. */
  mood(glow: number) {
    this.lit = glow; this.pools.visible = glow > 0
    ;(this.heads.material as MeshBasicMaterial).color.set(glow ? 0xffe3a6 : 0xd9d4c8);(this.pools.material as MeshBasicMaterial).opacity = glow ** 2
    this.update(0, true)
  }
  update(dt: number, all = false) {
    let changed = all
    this.things.forEach((o, n) => {
      const t = this.state[n], i = this.index[n]
      if (o.wobble) { t.speed += Math.min(3, o.wobble); o.wobble = 0 }
      if (!all && !o.down && !t.tilt && !t.speed) return
      if (o.down) { // over it goes, in its own time, with one bounce
        if (o.soft) t.slide = Math.min(1, t.slide + dt * 0.7)
        if (t.tilt < 1.5 || t.speed < 0) {
          t.speed += (1.6 + 6 * Math.sin(Math.min(1.5, t.tilt))) * dt * (o.soft ? 2.5 : 1); t.tilt += t.speed * dt
          if (t.tilt > 1.5) { t.tilt = 1.5; t.speed = t.speed > 1.5 ? -t.speed * 0.4 : 0 }
        }
      } else {
        t.speed += (-t.tilt * 260 - t.speed * 3.2) * dt; t.tilt += t.speed * dt
        if (Math.abs(t.tilt) + Math.abs(t.speed) < 0.004) t.tilt = t.speed = 0
      }
      changed = true
      q.setFromAxisAngle(axis.set(0, 1, 0), o.facing + t.slide * 4)
      lean.setFromAxisAngle(axis.set(o.dz, 0, -o.dx).normalize(), o.dx || o.dz ? t.tilt : 0)
      const far = t.slide * (2 - t.slide) * 5, x = o.x + o.dx * far, z = o.z + o.dz * far
      m4.compose(p.set(x, land(x, z) + Math.sin(Math.PI * t.slide) * 2 + (o.down ? 0.2 : 0), z), lean.multiply(q), s.setScalar(1))
      this.meshes[o.kind].setMatrixAt(i, m4)
      if (o.kind !== 'lamp') return
      this.heads.setMatrixAt(i, o.down ? m4.clone().scale(s.setScalar(0)) : m4)
      lay(m4, o.x + Math.sin(o.facing) * 1.7, o.z + Math.cos(o.facing) * 1.7, 8.5, 0.08, o.down || !this.lit ? 0 : 1)
      this.pools.setMatrixAt(i, m4)
    })
    if (changed) for (const m of this.all) m.instanceMatrix.needsUpdate = true
  }
}
/** A round pool of light on the ground. */
export const pool = (colour: number) => glow(128, 128, colour, (u, v) => 0.8 * Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2) ** 1.8)
