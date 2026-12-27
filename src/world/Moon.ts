import { CatmullRomCurve3, Vector3 } from 'three'
import { apart } from '../game/Vehicle'
import type { Ground, Post, Surface, Wall } from '../game/Vehicle'
import { Dust } from './Dust'

/** Metres on the map: x to the east, z to the south, and the middle of the moon (or this bit of it) at 0, 0. */
export interface Point { x: number; z: number }
export interface Pose extends Point { yaw: number }
/** Half the size of the plain, out to the foot of the mountains all round it. */
export const WIDE = 125, DEEP = 88
export const BAY = 4.6 // radius of a painted bay (m)

// Where things are.
export const START: Pose = { x: -52, z: 1, yaw: Math.PI / 2 }
export const LAB = { x: -75, z: -11, r: 7.5, bay: { x: -61, z: -11 }, door: { x: -67, z: -11 } }
export const GARAGE = { x: -52, z: 29, bay: { x: -52, z: 15 }, door: { x: -52, z: 22.5 }, slots: [{ x: -38, z: 27, yaw: 0 }, { x: -33.5, z: 27, yaw: 0 }] as Pose[] }
/** The lander stands on a round pad; its crates come down a slide into the bay. */
export const LANDER = { x: 66, z: 42, r: 3.4, bay: { x: 55, z: 42 }, door: { x: 61.4, z: 42 } }
/** x, z: the astronaut. yaw: the way they face, which is towards the bay. */
export interface Astronaut extends Pose { name: string; place: string; colour: number; bay: Point }
const astronaut = (name: string, place: string, colour: number, x: number, z: number, yaw: number): Astronaut => ({ name, place, colour, yaw, bay: { x, z }, x: x - Math.sin(yaw) * 6.4, z: z - Math.cos(yaw) * 6.4 })
export const ASTRONAUTS: Astronaut[] = [
  astronaut('Neil Downs', 'Crumb Crater', 0x4fb0c9, -22, -54, 0), astronaut('Luna Tickle', 'Biscuit Ridge', 0xe98a7a, 22, -66, 0),
  astronaut('Major Tumble', 'Cheddar Gap', 0xf0b43c, 92, -50, -Math.PI / 2), astronaut('Sally Forth', 'Sea of Tea', 0x74b98a, 104, 4, -Math.PI / 2),
  astronaut('Buzz Cutt', 'Custard Crater', 0xa58fd0, 14, 58, 0), astronaut('Captain Slack', 'Nap Valley', 0xe5772e, -34, 60, Math.PI),
  astronaut('Doctor Orbit', 'Marmalade Basin', 0x4fb0c9, -96, 46, Math.PI / 2), astronaut('Halley Commet', 'Wobble Rim', 0xf0b43c, 64, -16, 0),
  astronaut('Rocky Rhodes', 'Pothole Plain', 0xe98a7a, 101, 58, Math.PI),
]
/** A rover with a flat battery, nose down in a hole. yaw: the way its tail points, which is the way it has to come out. ring: where to stop. */
export interface Stuck extends Pose { name: string; colour: number; ring: Point }
const stuck = (name: string, colour: number, x: number, z: number, yaw: number): Stuck => ({ name, colour, yaw, ring: { x, z }, x: x - Math.sin(yaw) * 8.5, z: z - Math.cos(yaw) * 8.5 })
export const STUCK: Stuck[] = [
  stuck('the geologists', 0x4f9ec4, 24, 27, -Math.PI / 2), stuck('the cook', 0xf0b43c, 38, -48, Math.PI * 0.9),
  stuck('the plumber', 0x74b98a, -88, -52, 0.5), stuck('the tour party', 0xa58fd0, 84, 66, -2.2),
]
/** Everywhere a moon rock might be: on crests, in craters, and round the back of things. */
export const ROCKS: Point[] = [[-24, -12], [5, -30], [15, -8], [-6, 22], [46, -28], [70, -64], [-52, -64], [-104, -22], [84, 20], [38, 68], [-66, 56], [-10, 40], [40, 12], [-8, -74], [112, -26], [108, 33], [-82, 70]].map(([x, z]) => ({ x, z }))

interface Crater extends Point { r: number; deep: number; rim: number }
const crater = (x: number, z: number, r: number, deep: number, rim = deep * 0.42): Crater => ({ x, z, r, deep, rim })
/** The big ones. The holes that the rovers are in are the last few. */
export const CRATERS = [
  crater(15, -8, 17, 3), crater(56, -44, 12, 2.4), crater(-10, 40, 12, 2.4), crater(-56, -58, 13, 2.4), crater(84, 24, 11, 2), crater(38, 72, 9, 1.7), crater(-4, -72, 9, 1.8),
  crater(-106, 8, 10, 1.8), crater(114, -28, 10, 1.9), crater(-70, 66, 10, 1.8), crater(-104, -48, 7, 1.4), crater(76, -70, 8, 1.5), crater(-34, -34, 7, 1.2), crater(34, 36, 6, 1),
  ...STUCK.map(s => crater(s.x, s.z, 4.6, 1.3, 0.35)),
]
/** Long, smooth crests to jump off, as [from, to, height, half width]. The first two are across the way from the base to everywhere else. */
export const RIDGES: [Point, Point, number, number][] = [
  [{ x: -17, z: -36 }, { x: -13, z: 26 }, 1.9, 4.4], [{ x: 45, z: -20 }, { x: 43, z: 24 }, 1.8, 4.4], [{ x: -58, z: 46 }, { x: -20, z: 47 }, 1.7, 4.2],
  [{ x: 20, z: -44 }, { x: -14, z: -48 }, 1.6, 4.2], [{ x: 88, z: -22 }, { x: 108, z: -10 }, 1.7, 4.2], [{ x: 66, z: 62 }, { x: 88, z: 50 }, 1.6, 4.2], [{ x: -98, z: -24 }, { x: -88, z: -38 }, 1.5, 4],
]
/** Levelled ground: [x, z, radius, how far beyond it the land takes to go back to normal]. */
const FLATS: [number, number, number, number][] = [
  [-58, 4, 27, 13], [-74, -10, 13, 9], [62, 42, 13, 9], ...ASTRONAUTS.map((a): [number, number, number, number] => [(a.x + a.bay.x * 2) / 3, (a.z + a.bay.z * 2) / 3, 6.5, 6]),
]
const ease = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t) }
const swell = (x: number, z: number) => 0.55 * Math.sin(x * 0.061 + 1.3) * Math.cos(z * 0.073) + 0.22 * Math.sin(x * 0.17 + z * 0.11) * Math.sin(z * 0.19 - 0.6)
/** How far out a place is: 1 at the foot of the mountains. */
export const outward = (x: number, z: number) => ((x / WIDE) ** 4 + (z / DEEP) ** 4) ** 0.25
/** The height of the ground, anywhere. The wheels feel exactly what Scenery.ts draws. */
export function land(x: number, z: number) {
  let y = swell(x, z)
  for (const c of CRATERS) {
    const d = Math.hypot(x - c.x, z - c.z) / c.r
    if (d < 1) y += -c.deep + (c.deep + c.rim) * d * d * (3 - 2 * d) // a bowl, level at the bottom and at the rim
    else if (d < 1.9) y += c.rim * (1 - ease((d - 1) / 0.9))
  }
  for (const [a, b, high, half] of RIDGES) {
    const dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)))
    const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t) / half
    if (d < 3) y += high * Math.exp(-d * d / 2)
  }
  for (const [fx, fz, r, soft] of FLATS) {
    const d = Math.hypot(x - fx, z - fz)
    if (d < r + soft) y += (swell(fx, fz) - y) * (1 - ease((d - r) / soft))
  }
  const o = outward(x, z)
  if (o > 0.985) y += ease((o - 0.985) / 0.2) * (13 + 3 * Math.sin(x * 0.13 + z * 0.05) + 2 * Math.sin(z * 0.21))
  return y
}
/** How steeply the land rises to the east and to the south. */
export const slope = (x: number, z: number): Point => ({ x: (land(x + 0.2, z) - land(x - 0.2, z)) / 0.4, z: (land(x, z + 0.2) - land(x, z - 0.2)) / 0.4 })

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const seeded = (seed: number) => () => (seed = seed * 16807 % 2147483647) / 2147483647 // Park-Miller
const bar = (x0: number, z0: number, x1: number, z1: number, r: number, top?: number): Wall => ({ x0, z0, x1, z1, r, top })

/** Where the buggies go, round and round, and nowhere near each other. */
export const LOOPS = ([
  [[-9, -34], [12, -36], [36, -30], [50, -10], [50, 3], [40, 9], [24, 11], [8, 12], [-8, 7], [-12, -12]],
  [[-48, 70], [-28, 78], [0, 72], [26, 82], [56, 76], [70, 74], [66, 58], [44, 56], [30, 50], [2, 48], [-22, 52], [-50, 54]],
] as [number, number][][]).map(list => new CatmullRomCurve3(list.map(([x, z]) => new Vector3(x, 0, z)), true).getSpacedPoints(list.length * 12).slice(1).map((p): Point => ({ x: p.x, z: p.z })))

const BAYS: Point[] = [LAB.bay, GARAGE.bay, ...GARAGE.slots, LANDER.bay, LANDER, START, ...ASTRONAUTS.map(a => a.bay), ...ASTRONAUTS]
/** Boulders: solid, but a truck that is high enough goes over them. */
export const BOULDERS: (Point & { r: number; turn: number })[] = (() => {
  const rand = seeded(77), list: (Point & { r: number; turn: number })[] = []
  for (let k = 0; k < 2500 && list.length < 60; k++) {
    const p = { x: (rand() * 2 - 1) * WIDE, z: (rand() * 2 - 1) * DEEP, r: 0.8 + rand() ** 2 * 1.7, turn: rand() * 6 }
    const near = (q: Point, d: number) => far(p, q) < d + p.r
    if (outward(p.x, p.z) > 0.93 || far(p, { x: -58, z: 4 }) < 40 || BAYS.some(b => near(b, 9)) || ROCKS.some(b => near(b, 7)) || STUCK.some(s => near(s, 5) || near(s.ring, 9))) continue
    if (RIDGES.some(([a, b], i) => apart(p.x, p.z, p.x, p.z, bar(a.x, a.z, b.x, b.z, 0)) < (i < 2 ? 22 : 14))) continue // nobody likes to land on one
    if (LOOPS.some(l => l.some(q => near(q, 4))) || list.some(o => near(o, 7.5 + o.r)) || Math.hypot(slope(p.x, p.z).x, slope(p.x, p.z).z) > 0.2) continue
    list.push(p)
  }
  return list
})()
/** The foot of the mountains, all the way round. */
const EDGE = Array.from({ length: 72 }, (_, i): Point => { const a = i / 72 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), o = outward(c, s); return { x: c / o, z: s / o } })
/** Domes and other round buildings: the scenery draws them, and here they are solid. */
export const DOMES = [{ x: -84, z: 10, r: 5.2 }, { x: -76, z: 24, r: 4.2 }, { x: -60, z: -31, r: 4.6 }]
const round = (p: Point, r: number) => bar(p.x, p.z, p.x, p.z, r)
/** Everybody has a tent, behind them. */
export const TENTS = ASTRONAUTS.map(a => ({ x: a.x - Math.sin(a.yaw) * 4.4, z: a.z - Math.cos(a.yaw) * 4.4, r: 2.3, yaw: a.yaw, colour: a.colour }))
/** Every solid thing that never moves. */
export const WALLS: Wall[] = [
  ...EDGE.map((p, i) => { const q = EDGE[(i + 1) % EDGE.length]; return bar(p.x, p.z, q.x, q.z, 0.6) }),
  ...BOULDERS.map(b => bar(b.x, b.z, b.x, b.z, b.r * 0.92, land(b.x, b.z) + b.r * 0.95)),
  round(LAB, LAB.r), ...DOMES.map(d => round(d, d.r)), round(LANDER, LANDER.r), ...ASTRONAUTS.map(a => round(a, 1)), ...TENTS.map(t => round(t, t.r)),
  bar(-81.6, -4.5, -83, 5, 1.4), bar(-81.6, 15, -78.5, 20.5, 1.4), // the tubes between the domes
  bar(GARAGE.x - 5, GARAGE.z, GARAGE.x + 5, GARAGE.z, 5.6), // the garage
  bar(-91, -22, -91, -6, 2.6), // solar panels
]
/** Room between a line and the nearest of some walls (m). */
export const room = (a: Point, b: Point, walls: Wall[] = WALLS) => walls.reduce((d, w) => Math.min(d, apart(a.x, a.z, b.x, b.z, w)), Infinity)

export type Bill = 'cone' | 'flag' | 'lamp' | 'dish'
/** Something that gives way when it is hit. `facing`: the way a lamp's arm or a dish points. */
export interface Thing extends Post { kind: Bill; facing: number }
const RADIUS = { cone: 0.3, flag: 0.2, lamp: 0.14, dish: 0.9 }
const thing = (kind: Bill, x: number, z: number, facing = 0): Thing => ({ kind, x, z, facing, r: RADIUS[kind], dx: 0, dz: 0, down: false, wobble: 0, soft: kind === 'cone' || kind === 'flag' })
/** Lamps round the base and the pad, and one at every outpost. */
const LAMPS: [number, number, number][] = [[-67.5, 1, 1.9], [-43.5, 8, -2], [-60.5, 21, 2.4], [-39, -17, -1], [-68, -23, 0.6], [67, 30.5, -0.4], [67, 54.5, -2.8], ...ASTRONAUTS.map((a): [number, number, number] => [a.x + Math.cos(a.yaw) * 3.4, a.z - Math.sin(a.yaw) * 3.4, a.yaw - 0.35])]
const DISHES: [number, number, number][] = [[-46, -24, 0.8], [77, 34, -0.6], [-70, 35, 2]]
const FLAGS: [number, number][] = [[-64, -21], [-31, 41], [25, -27], [2, -52], [74, -34], [90, 38], [-80, -40], [1, 31], [60, 67], [-54, 62], [104, -44], [-104, 24]]
const CONES: [number, number][] = [[-60.4, 23], [-60.4, 34], [-68, -20.5], [-41, -20], [74, 37], [74, 47], [61.4, 27.4]]

const things = () => [...LAMPS.map(l => thing('lamp', ...l)), ...DISHES.map(d => thing('dish', ...d)), ...FLAGS.map(([x, z]) => thing('flag', x, z, 0.4)), ...CONES.map(([x, z]) => thing('cone', x, z))]
/** Everything to steer round, whether it gives way or not. */
export const OBSTACLES: Wall[] = [...WALLS, ...things().map(t => round(t, t.r))]

/** The moon as the truck feels it. `movers` holds whatever is solid and moves. */
export class Moon implements Ground {
  readonly things = things()
  readonly dust = new Dust()
  movers: Wall[] = []
  /** Rolled hard at the base and the pad, and loose everywhere else. */
  surfaceAt(x: number, z: number): Surface { return paved(x, z) ? { grip: 1, drag: 1 } : { grip: 0.88, drag: 1.5 } }
  heightAt(x: number, z: number) { return land(x, z) }
  slopeAt(x: number, z: number) { return slope(x, z) }
  postsNear(x: number, z: number) { return this.things.filter(p => !p.down && Math.abs(p.x - x) < 7 && Math.abs(p.z - z) < 7) }
  wallsNear(x: number, z: number, reach = 5) {
    const near = (w: Wall) => x > Math.min(w.x0, w.x1) - w.r - reach && x < Math.max(w.x0, w.x1) + w.r + reach && z > Math.min(w.z0, w.z1) - w.r - reach && z < Math.max(w.z0, w.z1) + w.r + reach
    return [...WALLS, ...this.movers].filter(near)
  }
  /** The closest place that is at least `min` metres away, level, clear of everything and passes the test. */
  clearNear(x: number, z: number, min = 0, ok: (p: Point) => boolean = () => true): Point {
    for (let d = min; d < 90; d += 2) for (let k = 0, n = d ? 12 : 1; k < n; k++) {
      const p = { x: x + Math.sin(k * 2.4) * d, z: z + Math.cos(k * 2.4) * d }, s = slope(p.x, p.z)
      if (outward(p.x, p.z) < 0.93 && Math.hypot(s.x, s.z) < 0.28 && room(p, p, this.wallsNear(p.x, p.z)) > 3.4 && !this.postsNear(p.x, p.z).some(o => far(o, p) < 3) && ok(p)) return p
    }
    return START
  }
}
export const paved = (x: number, z: number) => Math.hypot(x + 58, z - 4) < 25 || Math.hypot(x - 62, z - 42) < 12.5
