import { SphereGeometry } from 'three'
import { DARK, STEEL } from '../models'
import { ASTRONAUTS, BOULDERS, DOMES, GARAGE, LAB, LANDER, outward, paved, STUCK, TENTS, WIDE, DEEP } from './Moon'
import type { Point } from './Moon'
import { shade } from './Shapes'
import type { Grid } from './Shapes'

/** clean: like solid, but lit up at night, for whatever has to be recognised. fairy: Christmas lights. */
export interface Kit { ground: Grid; solid: Grid; clean: Grid; glass: Grid; fairy: Grid; rand: () => number }
/** Lettering for Scenery.ts to paint: text, colour, width (m), x, z, turn and height above the ground. */
export type Label = [text: string, colour: string, width: number, x: number, z: number, ry: number, y: number]

const WHITE = 0xe9e6df, WINDOW = 0x5f8494, GOLD = 0xd9a03c, YELLOW = 0xffbe3d, ROCK = 0x8a827b
const HALF = new SphereGeometry(1, 16, 5, 0, Math.PI * 2, 0, Math.PI / 2)
const ringOf = (n: number, r: number, turn = 0) => Array.from({ length: n }, (_, i) => { const a = turn + i / n * Math.PI * 2; return { x: Math.sin(a) * r, z: Math.cos(a) * r, a } })

/** A round, white building with a coloured band, windows all round and an airlock on one side. */
function dome(kit: Kit, p: Point, r: number, colour: number, door: number) {
  const b = kit.solid.at(p.x, p.z), g = kit.glass.at(p.x, p.z), h = r * 0.62
  b.cylinder(0xb9b4ac, r, 0.7, {}, 20).cylinder(colour, r * 0.985, 0.5, { y: 0.7 }, 20).add(HALF, WHITE, { y: 1.1, sx: r * 0.96, sy: h, sz: r * 0.96 })
  for (const { a } of ringOf(8, 1)) for (const [t, w] of [[0.32, 0.3], [0.62, 0.3], [0.88, 0.26]]) { // ribs
    const y = Math.sin(t * Math.PI / 2 * 0.92), u = Math.cos(t * Math.PI / 2 * 0.92)
    b.box(0xc9c4ba, 0.22, 0.12, r * w * 1.5, { x: Math.sin(a) * u * r * 0.97, y: 1.05 + y * h, z: Math.cos(a) * u * r * 0.97, ry: a, rx: Math.atan2(h * u, r * y) })
  }
  for (const { x, z, a } of ringOf(8, r * 0.83, Math.PI / 8)) g.box(WINDOW, r * 0.24, 0.12, r * 0.2, { x, y: 1.1 + h * 0.5, z, ry: a, rx: 0.85 })
  b.cylinder(colour, r * 0.2, 0.35, { y: h + 0.95 }, 12).cylinder(STEEL, 0.06, 1.8, { y: h + 1.2, x: r * 0.1 }, 5)
  kit.fairy.at(p.x, p.z)
  for (const [ring, up, n] of [[0.9, 0.42, 18], [0.6, 0.79, 12]]) for (const [i, { x, z }] of ringOf(n, r * ring * 0.99).entries()) kit.fairy.at(p.x, p.z).blob([0xffd27a, 0x7fd4ff, 0xff7f9e, 0x9be08a][i % 4], 0.2, { x, y: 1.15 + h * up, z }, 0)
  const c = kit.solid.put(p, door)
  c.box(0xb9b4ac, 2.6, 2.3, 2.2, { z: r + 0.2 }).box(colour, 2.7, 0.24, 2.3, { y: 2.2, z: r + 0.2 }).box(DARK, 1.7, 1.9, 0.12, { z: r + 1.32 }); kit.glass.put(p, door).box(WINDOW, 0.8, 0.5, 0.16, { y: 1.1, z: r + 1.34 })
}
/** A pipe between two domes, with somebody's washing visible inside it. */
function tube(kit: Kit, a: Point, b: Point) {
  const d = Math.hypot(b.x - a.x, b.z - a.z), s = kit.solid.put(a, Math.atan2(b.x - a.x, b.z - a.z))
  s.cylinder(0xcdc8be, 1.3, d, { y: 0.9, rx: Math.PI / 2 }, 12)
  for (let i = 0.6; i < d; i += 1.5) s.cylinder(0xa39d94, 1.4, 0.3, { y: 0.9, z: i, rx: Math.PI / 2 }, 12)
}
/** Half a pipe on its side, with stripes round its doors, and two chargers next to it. */
function garage(kit: Kit) {
  const b = kit.solid.put(GARAGE), c = kit.clean.put(GARAGE), wide = 19.6, r = 5.3
  b.cylinder(WHITE, r, wide, { x: wide / 2, y: 0.2, rz: Math.PI / 2, sx: 0.82 }, 20)
  for (let u = -wide / 2 + 0.2; u <= wide / 2; u += 2.42) b.cylinder(0xbdb7ad, r * 1.015, 0.35, { x: u + 0.17, y: 0.2, rz: Math.PI / 2, sx: 0.82 }, 20)
  b.box(0x5b606a, 11.4, 3.3, 1.6, { z: -r + 0.1 }).box(0x3b4048, 11.6, 0.3, 1.8, { y: 3.2, z: -r + 0.1 })
  for (const s of [-1, 1]) { b.box(DARK, 4.6, 2.7, 0.14, { x: s * 2.7, z: -r - 0.72 }); for (let k = 0; k < 4; k++) b.box(0x4a4f58, 4.6, 0.08, 0.2, { x: s * 2.7, y: 0.5 + k * 0.6, z: -r - 0.72 }) }
  for (let i = 0; i < 12; i++) c.box(i % 2 ? DARK : YELLOW, 0.95, 0.12, 1.86, { x: -5.22 + i * 0.95, y: 3.46, z: -r + 0.1 })
  for (const s of GARAGE.slots) {
    const g = kit.ground.at(s.x, s.z), k = kit.clean.at(s.x, s.z + 3.4)
    for (const u of [-1.7, 1.7]) g.quad(YELLOW, 0.18, 5.4, u, 0, 0.05)
    g.quad(YELLOW, 3.4, 0.18, 0, 2.7, 0.05)
    k.box(0x3b4048, 0.9, 1.7, 0.6).box(0x74b98a, 0.7, 0.12, 0.66, { y: 1.7 }).box(YELLOW, 0.3, 0.5, 0.08, { y: 0.8, z: -0.32 }); kit.solid.at(s.x, s.z).box(DARK, 0.1, 0.1, 1.6, { x: 0.4, y: 0.7, z: 2.6 })
  }
}
/** Gold foil, spindly legs and a slide for the crates. */
function lander(kit: Kit) {
  const { x, z } = LANDER, b = kit.solid.at(x, z), c = kit.clean.at(x, z), eight = (r: number) => ringOf(8, r, Math.PI / 8).map(({ x, z }): [number, number] => [z, x])
  c.prism(GOLD, eight(2.7), 1.7, { y: 1.5 }, 1, 0xb98528)
  for (let i = 0; i < 8; i++) { const { x, z, a } = ringOf(8, 2.52)[i]; c.box(shade(GOLD, i % 2 ? 1.2 : 0.8), 1.7, 1.2, 0.08, { x, y: 1.75, z, ry: a }) }
  for (const { x, z, a } of ringOf(4, 1, Math.PI / 4)) b.box(STEEL, 0.22, 0.22, 3.4, { x: x * 3, y: 1.35, z: z * 3, ry: a, rx: 0.62 }).cylinder(GOLD, 0.75, 0.2, { x: x * 4.3, y: 0.05, z: z * 4.3 }, 12)
  b.prism(0xc8c6c0, eight(2), 1.7, { y: 3.2 }, 0.8, 0xdedbd4).cylinder(0x8f949c, 0.75, 0.5, { y: 4.9 }, 12).cylinder(DARK, 0.5, 0.1, { y: 5.4 }, 12)
  b.box(0x9ba0a8, 1.3, 1, 1.6, { x: 1.5, y: 3.4, z: 1.2 }).box(0x9ba0a8, 1.3, 1, 1.6, { x: 1.4, y: 3.4, z: -1.3 }).cylinder(STEEL, 0.06, 2.4, { x: 0.9, y: 4.8, z: -0.9 }, 5).cylinder(WHITE, 0.8, 0.14, { x: 0.9, y: 6.6, z: -0.9, rx: 0.5 }, 12, 0.95)
  for (const s of [-1, 1]) kit.glass.at(x, z).box(WINDOW, 0.5, 0.7, 0.8, { x: -1.4, y: 3.9, z: s * 0.8, ry: s * 0.4 })
  const k = kit.clean.at(x - 3.9, z); k.box(YELLOW, 4.6, 0.16, 1.7, { y: 1.35, rz: 0.4 }).box(DARK, 4.6, 0.06, 1.3, { y: 1.47, rz: 0.4 })
  for (const s of [-1, 1]) k.box(YELLOW, 4.6, 0.36, 0.14, { y: 1.4, z: s * 0.85, rz: 0.4 })
  // The pad: scorched in the middle, with a yellow ring.
  const g = kit.ground.at(x - 4, z), circle = (r: number) => ringOf(48, r).map(({ x, z }): [number, number] => [x, z])
  g.disc(0x77736f, 12.4, 0, 0, 0.02, 48).disc(0x6b6764, 11.9, 0, 0, 0.03, 48).band(YELLOW, [...circle(9.6), circle(9.6)[0]], [...circle(10.1), circle(10.1)[0]], 0.045)
  kit.ground.at(x, z).disc(0x55524f, 4.6, 0, 0, 0.04, 20).disc(0x47443f, 2.8, 0, 0, 0.05, 16)
}
/** An inflatable tent, in its owner's colour. */
function tent(kit: Kit, { x, z, r, yaw, colour }: (typeof TENTS)[number]) {
  const b = kit.clean.put({ x, z }, yaw)
  b.add(HALF, WHITE, { sx: r, sy: r * 0.8, sz: r })
  for (const a of [0.6, -0.6, Math.PI / 2 + 0.98, -Math.PI / 2 - 0.98]) for (let k = 0; k < 5; k++) { const t = (k + 0.5) / 5 * Math.PI / 2, u = Math.cos(t), y = Math.sin(t); b.box(colour, 0.5, 0.16, r * 0.42, { x: Math.sin(a) * u * r, y: y * r * 0.8 - 0.06, z: Math.cos(a) * u * r, ry: a, rx: Math.atan2(0.8 * u, y) }) }
  b.box(DARK, 1, 1.2, 0.5, { z: r - 0.2 }); kit.glass.put({ x, z }, yaw).box(WINDOW, 0.7, 0.1, 0.7, { y: r * 0.78 })
  for (const { x: u, z: w } of ringOf(9, r * 0.8)) kit.fairy.at(x, z).blob([0xffd27a, 0x7fd4ff, 0xff7f9e][Math.round(Math.abs(u * 7)) % 3], 0.14, { x: u, y: r * 0.5, z: w }, 0)
}
/** A lump of moon, never the same twice. */
export function rock(b: ReturnType<Grid['at']>, colour: number, r: number, turn: number, x = 0, z = 0, y = 0) {
  b.blob(colour, r, { x, z, y: y + r * 0.35, ry: turn, sx: 1.1, sy: 0.82, rx: turn * 0.7 }, 1).blob(shade(colour, 1.12), r * 0.66, { x: x + Math.sin(turn) * r * 0.45, y: y + r * 0.6, z: z + Math.cos(turn) * r * 0.45, ry: turn * 2 }, 0)
}

/** Everything built, everything lying about, and the names to paint on it. */
export function base(kit: Kit): Label[] {
  const { solid, rand } = kit
  dome(kit, LAB, LAB.r, 0x4f9ec4, Math.PI / 2)
  for (const [i, d] of DOMES.entries()) dome(kit, d, d.r, [0xdf3b30, 0x74b98a, 0xe5772e][i], [Math.PI / 2, 1.2, 0][i])
  tube(kit, { x: -81.6, z: -5.5 }, { x: -83, z: 5.5 }); tube(kit, { x: -81.6, z: 14.5 }, { x: -78.5, z: 20.8 })
  garage(kit); lander(kit)
  for (const t of TENTS) tent(kit, t)
  for (const z of [-20, -14, -8]) { // solar panels
    const b = solid.at(-91, z), g = kit.clean.at(-91, z)
    b.box(STEEL, 0.25, 1.6, 0.25); g.box(0x2c4f8f, 4.6, 0.12, 5, { y: 1.7, rz: 0.35 })
    for (const u of [-1.5, 0, 1.5]) g.box(0x7fa8e0, 0.07, 0.14, 5, { x: u, y: 1.72 + u * 0.36, rz: 0.35 })
    for (const w of [-1.2, 1.2]) g.box(0x7fa8e0, 4.6, 0.15, 0.07, { y: 1.71, z: w, rz: 0.35 })
  }
  for (const b of BOULDERS) rock(solid.at(b.x, b.z), ROCK, b.r, b.turn)
  for (let k = 0; k < 1500; k++) { // pebbles, and bigger rocks where nobody can go
    const x = (rand() * 2 - 1) * (WIDE + 26), z = (rand() * 2 - 1) * (DEEP + 26), o = outward(x, z), size = o > 1.005 ? 0.5 + rand() ** 2 * 2.4 : 0.1 + rand() ** 3 * 0.32
    if (o > 1.24 || o > 0.96 && o < 1.005 || o < 1 && (k > 700 || paved(x, z)) || ASTRONAUTS.some(a => Math.hypot(a.bay.x - x, a.bay.z - z) < 5)) continue
    if (size > 0.45) rock(solid.at(x, z), shade(ROCK, 0.85 + rand() * 0.3).getHex(), size, rand() * 6); else solid.at(x, z).blob(shade(ROCK, 0.8 + rand() * 0.35), size, { y: size * 0.4, ry: rand() * 6 }, 0)
  }
  for (const s of STUCK) for (const { x, z } of ringOf(9, 4.9, 0.3)) if (rand() < 0.6 && Math.hypot(s.x + x - s.ring.x, s.z + z - s.ring.z) > 7) solid.at(s.x + x, s.z + z).blob(ROCK, 0.25 + rand() * 0.25, { y: 0.1, ry: rand() * 6 }, 0)
  return [
    ['LAB', '#3a6f8c', 5, LAB.x, LAB.z + 3, 0, 5.8], ['GARAGE', '#fff6e4', 9.4, GARAGE.x, GARAGE.z - 0.4, 0, 4.85], ['SUPPLIES', '#ffbe3d', 8.4, 62, 48.4, 0, 0.07],
    ['NO JUMPING', '#e9e2d6', 12, -28, -5, 0, 0.05], ['REALLY', '#e9e2d6', 7, 33, 2, 0, 0.05],
    ...ASTRONAUTS.map((a): Label => [a.place.toUpperCase(), '#e9e2d6', a.place.length * 0.72, a.bay.x, a.bay.z + (Math.cos(a.yaw) < -0.5 ? -7.2 : 7.2), 0, 0.05]),
  ]
}
