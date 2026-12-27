import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { modules } from './harness.mjs'

const { server, result: [{ Vehicle, TUNING }, M, S, R, { Traffic }, { route }, { stickDrive }, Storage, { unlocked }, { Truck }] } =
  await modules(['game/Vehicle', 'world/Moon', 'game/Shift', 'game/Rope', 'game/Traffic', 'game/Bot', 'game/Input', 'game/Storage', 'ui/UI', 'models'])
after(() => server.close())
const DT = 1 / 120, idle = { steer: 0, throttle: 0, brake: 0, handbrake: 0 }
const open = { surfaceAt: () => ({ grip: 1, drag: 1 }), heightAt: () => 0, postsNear: () => [], wallsNear: () => [] }
function truck(boxes = 0, speed = 0) {
  const v = new Vehicle(); v.setBoxes(boxes); v.reset(0, 0, 0); drive(v, 2)
  while (v.speed < speed) v.step(DT, { ...idle, throttle: 1 }, open)
  return v
}
function drive(v, seconds, input = idle, world = open, each) {
  for (let t = 0; t < seconds; t += DT) { v.step(DT, { ...idle, ...(typeof input === 'function' ? input(t) : input) }, world); each?.(v) }
}
/** A swerve: hard one way, then hard the other. */
const flick = t => ({ steer: t < 0.7 ? 1 : t < 1.4 ? -1 : 0, throttle: 1 })
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), name = p => `${p.x.toFixed(0)},${p.z.toFixed(0)}`
const BAYS = [M.LAB.bay, M.LANDER.bay, M.GARAGE.bay, ...M.ASTRONAUTS.map(a => a.bay), ...M.STUCK.map(s => s.ring)]
/** A shift of these jobs and nothing else, with nobody about. */
const shift = (jobs, more = {}) => new S.Shift({ id: 'step', name: '', jobs, rocks: 3, stops: 3, traffic: 0, seed: 0, par: 99, ...more })
/** On the ground, wherever that is. */
const put = (v, x, z, yaw) => v.reset(x, z, yaw, M.land(x, z))
const wait = (s, seconds, input = idle, each) => { for (let t = 0; t < seconds; t += DT) { s.step(DT, { ...idle, ...input }); each?.(s) } }
/** Stood still in a place, once the springs have settled. */
const place = (s, p, yaw = 0) => { put(s.vehicle, p.x, p.z, yaw); wait(s, 0.6, { handbrake: 1 }) }
const kinds = s => s.events.splice(0).map(e => e.type)

test('moon: every bay, ring and rock can be got to, with room for the truck and level ground to stop on', () => {
  for (const p of BAYS) {
    const s = M.slope(p.x, p.z)
    assert(M.room(p, p) > 2.6, `too tight at ${name(p)}: ${M.room(p, p).toFixed(1)}`); assert(Math.hypot(s.x, s.z) < 0.3, `too steep at ${name(p)}: ${Math.hypot(s.x, s.z).toFixed(2)}`)
  }
  for (const p of [...BAYS, ...M.ROCKS]) {
    assert(M.outward(p.x, p.z) < 0.97, `${name(p)} is off the edge`)
    const line = route(M.START, p, []); assert(line.length && far(line.at(-1), p) < 6, `no way to ${name(p)}`)
  }
})
test('moon: flags, lamps, dishes and cones stand clear of walls, bays and each other', () => {
  const { things } = new M.Moon()
  for (const kind of ['cone', 'flag', 'lamp', 'dish']) assert(things.some(t => t.kind === kind), `no ${kind}`)
  for (const [i, t] of things.entries()) {
    assert(M.room(t, t) > 0, `a ${t.kind} in a wall at ${name(t)}`)
    for (const b of BAYS) assert(far(t, b) > 4, `a ${t.kind} in the bay at ${name(b)}`)
    for (const o of things.slice(i + 1)) assert(far(t, o) > 1, `two things at ${name(t)}`)
  }
})
test('dust: wheels leave tracks that stay, and only the rows that changed are sent to be drawn', () => {
  const s = shift(['rocks']), { dust } = s.moon; dust.dirty.clear(); put(s.vehicle, -40, 1, Math.PI / 2); wait(s, 4, { throttle: 1 })
  const w = s.vehicle.wheels[0].point; assert(s.vehicle.position.x > -20); assert(dust.look(-30, w.z) + dust.look(-30, w.z + 0.3) + dust.look(-30, w.z - 0.3) > 0.5); assert.equal(dust.look(-30, 12), 0); assert(dust.dirty.size > 4 && dust.dirty.size < 60, dust.dirty.size)
})

test('truck: settles level and still', () => {
  for (const n of [0, 5]) { const v = truck(n); drive(v, 3); assert(v.up.y > 0.999); assert(v.speed < 0.02); assert.equal(v.grounded, 4) }
})
test('truck: steering right turns to the driver\'s right', () => {
  const v = truck(0, 5); drive(v, 1, { steer: 1 }) // heading south, so right is west
  assert(v.position.x < -0.5, String(v.position.x))
})
test('truck: bumps into round things with its nose, not only with its tail', () => {
  const v = truck(), wall = { x0: 0, z0: 14, x1: 0, z1: 14, r: 3 }; let hit = 0
  for (let t = 0; t < 4; t += DT) { v.step(DT, { ...idle, throttle: 1 }, { ...open, wallsNear: () => [wall] }); hit = Math.max(hit, v.events.wall) }
  assert(hit > 2); assert(v.position.z < 14 - 3 - 3.4, `the nose is ${(v.position.z + 3.75 - 11).toFixed(1)} m inside it`)
})
test('truck: a full load leans further, and neither ever topples', () => {
  const peak = n => { const v = truck(n, 10); let most = 0; drive(v, 4, flick, open, v => { most = Math.max(most, Math.abs(v.lean)); assert(v.up.y > 0.9) }); return most }
  const empty = peak(0), full = peak(5)
  assert(empty > 0.1 && full > empty * 1.2, `${empty} / ${full}`)
})
test('wheels: nothing shows through the bed, however hard the truck rocks', () => {
  const model = new Truck(), ray = new Raycaster(), down = new Vector3(), at = new Vector3()
  /** Looks straight down on an empty bed: the first thing to be seen has to be the planks. */
  const check = (v, what) => {
    model.update(v, 1, DT, [], 0); model.root.updateMatrixWorld(true)
    const bed = model.root.children[1]
    for (let x = -1.3; x <= 1.31; x += 0.2) for (const z of [-3.4, -2.7, -2.45, -2.2, -1.95, -1.7, -0.6, 0.6, 1.3]) {
      bed.localToWorld(at.set(x, 2.5, z)); down.set(0, -1, 0).transformDirection(bed.matrixWorld)
      ray.set(at, down)
      const [hit] = ray.intersectObject(model.root).filter(h => h.object.visible)
      assert(hit.object.parent === bed && Math.abs(bed.worldToLocal(hit.point).y - 1.12) < 0.02, `${what}: something shows through the bed at ${x.toFixed(2)}, ${z}`)
    }
  }
  for (const n of [0, 5]) {
    const v = truck(n, 12); let k = 0
    check(v, 'level')
    drive(v, 4, flick, open, v => { if (k++ % 6 === 0) check(v, `${n} on board, lean ${v.lean.toFixed(2)}`) })
  }
})

/** A hump like the ones on the moon, 2 m high. */
const hump = { ...open, heightAt: (x, z) => 2 * Math.exp(-(((z - 45) / 7) ** 2)) }
test('low gravity: the truck floats over a crest, comes down level, and slides', () => {
  assert(TUNING.gravity < 5)
  const v = truck(0, 11), flights = []; let slid = 0, high = 0
  drive(v, 7, t => ({ throttle: t < 3 ? 1 : 0.3, steer: v.events.air || v.slide > 0 ? 0.6 : 0 }), hump, v => {
    if (v.events.air) flights.push(v.events); if (v.slide > 0) slid += DT
    if (v.air) high = Math.max(high, v.position.y - hump.heightAt(0, v.position.z))
    assert(v.up.y > 0.85, `tipped to ${v.up.y.toFixed(2)}`)
  })
  const [f] = flights.map(e => ({ ...e })).sort((a, b) => b.air - a.air)
  assert(f && f.air > 0.9, `only ${f?.air.toFixed(2)} s in the air`); assert(high > 1.8, `only ${high.toFixed(1)} m up`); assert(f.landed < S.HARD, 'a bump like that must not cost anything'); assert(slid > 0.4, `slid for ${slid.toFixed(2)} s`)
})
test('low gravity: it can be turned a little in the air, and lands on its wheels however it takes off', () => {
  const v = truck(3); v.reset(0, 0, 0, 0); v.position.y += 6; v.velocity.set(0, 1, 8); v.angularVelocity.set(1.2, 0, 1.4)
  drive(v, 6, { steer: 1 }); assert(v.up.y > 0.99, v.up.y); assert.equal(v.grounded, 4); assert(Math.abs(v.yaw) > 0.3, 'it steers')
})
test('rocks: picked up by driving over them, and unloaded at the lab once they are all on board', () => {
  const s = shift(['rocks']); assert.equal(s.loose.length, 3); assert.equal(s.target.kind, 'rock')
  while (s.loose.length) { place(s, s.loose[0]) }
  assert.equal(s.onboard, 3); assert(s.stack.every(i => i.rock)); assert.equal(s.target.kind, 'lab')
  place(s, M.LAB.bay); wait(s, 2.5); assert(s.done); assert.equal(s.onboard, 0); assert.equal(s.lost, 0)
})
test('rocks: you can float right over one', () => {
  const s = shift(['rocks']), [r] = s.loose; put(s.vehicle, r.x, r.z, 0); s.vehicle.position.y += 4; wait(s, 0.2); assert.equal(s.onboard, 0)
})
test('supplies: loaded at the lander, then a crate for each astronaut, nearest first', () => {
  const s = shift(['supplies']); assert.equal(s.target.kind, 'lander'); assert.equal(new Set(s.round).size, 3)
  place(s, M.LANDER.bay); wait(s, 0.3); assert(s.busy); wait(s, 1.6); assert.equal(s.onboard, 3); assert(!s.busy)
  for (const a of [...s.round]) { assert.equal(s.target.kind, 'astronaut'); assert.equal(s.stop, a); place(s, a.bay); wait(s, 1) }
  assert(s.done); assert.equal(s.onboard, 0); assert.equal(s.lost, 0)
})
test('a hard hit, or a hard landing, bounces the top thing off; it floats down to a clear spot and can be fetched', () => {
  for (const how of ['wall', 'landing']) {
    const s = shift(['supplies']); place(s, M.LANDER.bay); wait(s, 2.5); const top = s.stack.at(-1), v = s.vehicle
    if (how === 'wall') { put(v, M.LAB.x, M.LAB.z - 22, 0); v.velocity.z = 11; wait(s, 1.5, { throttle: 1 }) } else { put(v, -52, 1, Math.PI / 2); v.position.y += 9; wait(s, 3) }
    assert.equal(s.lost, 1, how); assert.equal(s.onboard, 2); const [d] = s.loose; assert.equal(d.item, top); assert.deepEqual([s.target.kind, s.target.x], ['item', d.x]); assert(M.room(d, d) > 3.4)
    wait(s, S.LAND); place(s, d); assert.equal(s.stack.at(-1), top); assert.equal(s.target.kind, 'astronaut')
  }
})
test('rope: only from the back or the side, and every rover can be pulled out and towed to its charger', () => {
  for (const seed of [0, 1, 2, 3]) {
    const s = shift(['rover', 'rocks'], { seed }), { rover } = s, [slot] = M.GARAGE.slots
    place(s, rover.ring, rover.yaw + Math.PI); wait(s, 1); assert.equal(rover.state, 'stuck'); assert.equal(kinds(s).filter(k => k === 'nose').length, 1)
    place(s, rover.ring, rover.yaw); wait(s, 0.6); assert(s.towing, rover.who.name); assert.equal(s.target.kind, 'garage')
    wait(s, 20, { throttle: 0.6 }, s => { if (rover.moved > R.HOLE) s.towed_ = true }); assert(s.towed_, `${rover.who.name}: moved ${rover.moved.toFixed(1)} m`); assert(kinds(s).includes('out')); assert.equal(s.lost, 0)
    Object.assign(rover, { x: -38, z: 15, taut: false }); place(s, M.GARAGE.bay, -Math.PI / 2); wait(s, 0.3); assert.equal(s.job, 1, rover.who.name); assert(kinds(s).includes('free'))
    place(s, { x: 0, z: 0 }); wait(s, 30); assert.equal(rover.state, 'home', `${rover.who.name} is still at ${name(rover)}`); assert(far(rover, slot) < 0.5)
  }
})
test('rope: it snaps if you snatch at it, and can be tied on again', () => {
  const s = shift(['rover']), { rover } = s; place(s, rover.ring, rover.yaw); wait(s, 0.6); assert(s.towing); s.vehicle.velocity.set(Math.sin(rover.yaw) * 9, 0, Math.cos(rover.yaw) * 9); wait(s, 1)
  assert.equal(rover.state, 'stuck'); assert.equal(s.lost, 1); assert(kinds(s).includes('snap')); place(s, rover.ring, rover.yaw); wait(s, 1.8); assert(s.towing)
})
test('throwing the truck about never leaves it stuck, upside down or off the map', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const s = shift(['supplies', 'rover'], { seed, traffic: 2 }), v = s.vehicle; let k = seed * 7.3, over = 0, inside = 0
    const spots = new Set(), [x, z] = [[-52, 1], [100, 40], [0, -70], [-110, 60], [60, 70], [110, -60]][seed - 1]; put(v, x, z, seed)
    for (let t = 0; t < 90; t += DT) {
      if (Math.floor(t) !== Math.floor(t - DT)) { k = Math.sin(k * 91.7) * 43.1; spots.add(name({ x: v.position.x / 5, z: v.position.z / 5 })) }
      s.step(DT, { ...idle, steer: Math.sin(k), throttle: k % 1 > -0.6 ? 1 : 0, brake: k % 1 > -0.6 ? 0 : 1 })
      assert(Number.isFinite(v.position.x), 'lost'); assert(M.outward(v.position.x, v.position.z) < 1.06, `off the map at ${name(v.position)}`); assert(v.position.y > M.land(v.position.x, v.position.z) - 1, `under the ground at ${name(v.position)}`)
      over = v.up.y < 0.4 ? over + DT : 0; assert(over < 2.2, 'on its side'); inside = M.room(v.position, v.position) < 0 ? inside + DT : 0; assert(inside < 0.5, `inside something at ${name(v.position)}`)
    }
    assert(spots.size > 12, `hardly moved: ${spots.size} places in 90 s`)
  }
})
test('the edge: flat out in any direction, the truck comes to a stop on the map and can drive away again', () => {
  for (let i = 0; i < 12; i++) {
    const s = shift(['rocks']), v = s.vehicle, a = i / 12 * Math.PI * 2; let most = 0
    put(v, Math.sin(a) * 100, Math.cos(a) * 68, a); wait(s, 14, { throttle: 1 }, () => { most = Math.max(most, M.outward(v.position.x, v.position.z)) }); assert(most < 1.06, `${most.toFixed(2)} at ${name(v.position)}`)
    let back = 0; wait(s, 5, { brake: 1 }, () => { back = Math.min(back, v.signedSpeed) }); assert(back < -2.5, `stuck at ${name(v.position)}`)
  }
})
test('bills: a cone is £5 and a flag £20, and neither costs you what you carry; a lamp is £250 and a dish £400, and they do', () => {
  for (const [kind, cost, lost] of [['cone', 5, 0], ['flag', 20, 0], ['lamp', 250, 1], ['dish', 400, 1]]) {
    const s = shift(['supplies']); place(s, M.LANDER.bay); wait(s, 2.5)
    const ways = Array.from({ length: 16 }, (_, i) => i * Math.PI / 8), from = (t, a) => ({ x: t.x - Math.sin(a) * 7, z: t.z - Math.cos(a) * 7 }), free = (t, a) => M.room(from(t, a), t) > 1.2
    const t = s.moon.things.find(t => t.kind === kind && ways.some(a => free(t, a))), a = ways.find(a => free(t, a)), p = from(t, a)
    s.moon.things.splice(0, Infinity, t) // on its own
    put(s.vehicle, p.x, p.z, a); s.vehicle.velocity.set(Math.sin(a) * 9, 0, Math.cos(a) * 9)
    for (let k = 0; k < 1.5 && !t.down; k += DT) s.step(DT, { ...idle, throttle: 1 })
    assert(t.down, kind); assert.equal(s.hits[kind], 1); assert.equal(s.owed, cost); assert.equal(s.lost, lost, kind)
  }
})
test('recovering puts the truck on clear, level ground, upright, wherever it was', () => {
  for (const p of [M.LAB, M.LANDER, { x: 132, z: 80 }, { x: M.STUCK[0].x, z: M.STUCK[0].z }]) {
    const s = shift(['rover']); put(s.vehicle, p.x, p.z, 0); s.vehicle.rotation.setFromAxisAngle({ x: 0, y: 0, z: 1 }, 3); s.recover(); wait(s, 1)
    const { position: at, up } = s.vehicle; assert(up.y > 0.9, name(p)); assert(M.room(at, at) > 2.5); assert(M.outward(at.x, at.z) < 1)
  }
})
test('stars', () => {
  const [d] = S.SHIFTS
  assert.deepEqual(S.starsFor(d, d.par, 0), [true, true, true]); assert.deepEqual(S.starsFor(d, d.par + 1, 2), [true, false, false])
})

test('traffic: five minutes at its busiest never jams, and it waits for a truck in the way', () => {
  const moon = new M.Moon(), traffic = new Traffic(2), truck = new Vehicle(); put(truck, -52, 1, 0)
  const laps = traffic.movers.map(() => 0)
  for (let t = 0; t < 300; t += DT) { traffic.step(DT, truck, moon); traffic.movers.forEach((m, i) => { laps[i] += m.v * DT / m.path.length }) }
  assert(laps.every(n => n > 1.5), laps.map(n => n.toFixed(1)).join())
  const [m] = traffic.movers, p = m.path.at(m.s + 25); put(truck, p.x, p.z, 0)
  for (let t = 0; t < 8; t += DT) traffic.step(DT, truck, moon)
  assert(m.v < 0.2, 'it stops'); assert(far(m, truck.position) > 3.5, 'before it gets there')
})

test('thumbstick: turns the short way round to the heading, and backs up when pulled behind', () => {
  assert.equal(stickDrive(0.1, 0, 0).throttle, 0)
  assert(stickDrive(1, 0, 0).steer < 0); assert(stickDrive(1, 0, Math.PI).steer > 0)
  const ahead = stickDrive(0, 1, 0); assert.equal(ahead.throttle, 1); assert(Math.abs(ahead.steer) < 1e-6)
  const back = stickDrive(0, -1, 0); assert.equal(back.throttle, 0); assert.equal(back.brake, 1)
})

test('progress: finishing a shift opens the next, stars are kept, and unreadable data starts fresh', () => {
  const data = new Map()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) } })
  assert.deepEqual([0, 1, 2].map(unlocked), [true, false, false])
  Storage.saveBest('step', 100, [true, true, false])
  assert.deepEqual([0, 1, 2].map(unlocked), [true, true, false])
  assert.deepEqual(Storage.saveBest('step', 120, [true, false, true]), { best: { time: 100, stars: [true, true, true] }, record: false })
  for (const bad of ['{oops', '7', '{"time":"x"}', '[]']) { data.set('tt-moon:best:step', bad); assert.equal(Storage.loadBest('step'), null, bad); assert(!unlocked(1)) }
  globalThis.location = { search: '?unlock' }
  try { assert(S.SHIFTS.every((_, i) => unlocked(i))) } finally { delete globalThis.location }
  assert(!unlocked(1))
})
