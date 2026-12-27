import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler, IcosahedronGeometry, Matrix4, Mesh, MeshLambertMaterial, Quaternion, Shape, ShapeGeometry, Vector3 } from 'three'
import type { Material } from 'three'
import { land } from './Moon'

/** A flat patch of 2r × 2r (or drawn at its own size, with grown = 1) lying on the slope, clear of the highest ground under it. */
export function lay(m: Matrix4, x: number, z: number, r: number, above: number, grown = r) {
  const dx = (land(x + r, z) - land(x - r, z)) / 2 / r, dz = (land(x, z + r) - land(x, z - r)) / 2 / r, y = land(x, z)
  const lift = Math.max(...[-0.6, 0, 0.6].flatMap(a => [-0.6, 0, 0.6].map(b => land(x + a * r, z + b * r) - y - (dx * a + dz * b) * r)))
  m.makeScale(grown, 1, grown).setPosition(x, y + lift + above, z); m.elements[1] = dx * grown; m.elements[9] = dz * grown
  return m
}
/** Drapes a flat shape over the ground at a place: turned, scaled and `above` it. It has to be made of small enough pieces. */
export function drape(g: BufferGeometry, x: number, z: number, above: number, turn = 0, scale = 1) {
  const flat: Float32Array = g.userData.flat ??= new Float32Array(g.attributes.position.array), p = g.attributes.position, s = Math.sin(turn) * scale, c = Math.cos(turn) * scale
  for (let i = 0; i < p.count; i++) { const u = flat[i * 3], w = flat[i * 3 + 2], a = x + u * c + w * s, b = z - u * s + w * c; p.setXYZ(i, a, land(a, b) + above + flat[i * 3 + 1], b) }
  p.needsUpdate = true
}

export type Colour = number | Color
export interface Place { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number }
export const flat = () => new MeshLambertMaterial({ vertexColors: true })

/** Lighter (above 1) or darker (below 1). */
export const shade = (colour: Colour, by: number) => new Color(colour).multiplyScalar(by)

const at = new Vector3(), turn = new Quaternion(), angles = new Euler(), size = new Vector3(), one = new Matrix4(), two = new Matrix4(), tint = new Color()
const matrix = ({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 }: Place, out: Matrix4) =>
  out.compose(at.set(x, y, z), turn.setFromEuler(angles.set(rx, ry, rz, 'YXZ')), size.set(sx, sy, sz))
/** The corners of every triangle in a shape, kept for shapes that are used again. */
const known = new WeakMap<BufferGeometry, ArrayLike<number>>()
const corners = (g: BufferGeometry) => { let p = known.get(g); if (!p) known.set(g, p = (g.index ? g.toNonIndexed() : g).attributes.position.array); return p }

const BOX = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
const round = new Map<string, BufferGeometry>()
const cached = (key: string, make: () => BufferGeometry) => { let g = round.get(key); if (!g) round.set(key, g = make()); return g }

/**
 * Collects simple flat-shaded, coloured shapes and merges them, so a whole building costs one draw call.
 * Sizes are in metres and `y` is the bottom of a shape. `offset` moves everything added after it is set.
 */
export class Batch {
  private pos: number[] = []
  private col: number[] = []
  offset?: Place
  add(source: BufferGeometry, colour: Colour, place: Place = {}) {
    const p = corners(source), { r, g, b } = tint.set(colour)
    matrix(place, one)
    if (this.offset) one.premultiply(matrix(this.offset, two))
    const e = one.elements
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2]
      this.pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); this.col.push(r, g, b)
    }
    return this
  }
  box(colour: Colour, w: number, h: number, d: number, place: Place = {}) { return this.add(BOX, colour, { ...place, sx: w, sy: h, sz: d }) }
  /** A box whose top is smaller than its bottom: bonnets, cabs, hipped roofs. */
  taper(colour: Colour, w: number, h: number, d: number, tw: number, td: number, place: Place = {}) {
    const g = BOX.clone(), p = g.attributes.position
    for (let i = 0; i < p.count; i++) { const top = p.getY(i) > 0.5; p.setXYZ(i, p.getX(i) * (top ? tw : w), p.getY(i) * h, p.getZ(i) * (top ? td : d)) }
    return this.add(g, colour, place)
  }
  cylinder(colour: Colour, r: number, h: number, place: Place = {}, sides = 10, top = r) {
    return this.add(cached(`c${r},${top},${h},${sides}`, () => new CylinderGeometry(top, r, h, sides).translate(0, h / 2, 0)), colour, place)
  }
  cone(colour: Colour, r: number, h: number, place: Place = {}, sides = 8) {
    return this.add(cached(`k${r},${h},${sides}`, () => new ConeGeometry(r, h, sides).translate(0, h / 2, 0)), colour, place)
  }
  blob(colour: Colour, r: number, place: Place = {}, detail = 1) { return this.add(cached(`i${detail}`, () => new IcosahedronGeometry(1, detail)), colour, { ...place, sx: r * (place.sx ?? 1), sy: r * (place.sy ?? 1), sz: r * (place.sz ?? 1) }) }
  /** A flat rectangle lying on the ground. */
  quad(colour: Colour, w: number, d: number, x: number, z: number, y = 0, ry = 0) {
    return this.poly(colour, [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], { x, y, z, ry })
  }
  /** A flat polygon lying on the ground, as [x, z] corners. */
  poly(colour: Colour, corners: [number, number][], place: Place = {}) {
    const shape = new Shape()
    corners.forEach(([x, z], i) => i ? shape.lineTo(x, -z) : shape.moveTo(x, -z))
    return this.add(new ShapeGeometry(shape).rotateX(-Math.PI / 2), colour, place)
  }
  disc(colour: Colour, r: number, x: number, z: number, y = 0, sides = 14) {
    return this.poly(colour, Array.from({ length: sides }, (_, i) => [Math.cos(i / sides * Math.PI * 2) * r, Math.sin(i / sides * Math.PI * 2) * r]), { x, y, z })
  }
  /** A solid with any outline, given as [x, z] corners going round from +x towards +z. `top` shrinks the upper face, `cap` colours it. */
  prism(colour: Colour, corners: [number, number][], h: number, place: Place = {}, top = 1, cap: Colour = colour) {
    const side: number[] = [], lid: number[] = []
    corners.forEach(([x, z], i) => {
      const [u, w] = corners[(i + 1) % corners.length]
      side.push(x, 0, z, x * top, h, z * top, u, 0, w, u, 0, w, x * top, h, z * top, u * top, h, w * top)
      lid.push(0, h, 0, u * top, h, w * top, x * top, h, z * top)
    })
    const g = new BufferGeometry(), l = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(side), 3)); l.setAttribute('position', new BufferAttribute(new Float32Array(lid), 3))
    return this.add(g, colour, place).add(l, cap, place)
  }
  /** A flat band on the ground between two lines of [x, z] points. */
  band(colour: Colour, a: [number, number][], b: [number, number][], y: number) {
    const pos: number[] = [], tri = (p: [number, number], q: [number, number], r: [number, number]) => { // always facing up
      if ((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0) [q, r] = [r, q]
      pos.push(p[0], y, p[1], q[0], y, q[1], r[0], y, r[1])
    }
    for (let i = 1; i < a.length; i++) { tri(a[i - 1], b[i - 1], b[i]); tri(a[i - 1], b[i], a[i]) }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    return this.add(g, colour)
  }
  /** lift: how high the ground is, for whatever is drawn in the map's own coordinates. */
  geometry(lift?: (x: number, z: number) => number) {
    if (lift) for (let i = 0; i < this.pos.length; i += 3) this.pos[i + 1] += lift(this.pos[i], this.pos[i + 2])
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3))
    this.pos = []; this.col = []
    g.computeVertexNormals() // nothing is shared between faces, so these are flat
    return g
  }
  mesh(material: Material = flat(), cast = true, lift?: (x: number, z: number) => number) {
    const m = new Mesh(this.geometry(lift), material)
    m.castShadow = cast; m.receiveShadow = true
    return m
  }
}

/** Splits what is drawn into squares of the map, so only what is in view is sent to the screen. */
export class Grid {
  private cells = new Map<string, Batch>()
  readonly size: number
  constructor(size = 32) { this.size = size }
  at(x: number, z: number) {
    const key = `${Math.floor(x / this.size)},${Math.floor(z / this.size)}`
    let b = this.cells.get(key)
    if (!b) this.cells.set(key, b = new Batch())
    b.offset = { x, z }
    return b
  }
  /** Like at(), but turned as well, for whole models. */
  put(p: { x: number; z: number }, ry = 0, y = 0) {
    const b = this.at(p.x, p.z)
    b.offset = { x: p.x, y, z: p.z, ry }
    return b
  }
  meshes(material: Material = flat(), cast = true) { return [...this.cells.values()].map(b => b.mesh(material, cast, land)) }
}
