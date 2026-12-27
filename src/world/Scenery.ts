import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DataTexture, Group, InstancedMesh, LinearFilter, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, RedFormat, SRGBColorSpace, Vector2 } from 'three'
import type { Material, Object3D } from 'three'
import { pool, Things } from '../game/Effects'
import { astronaut, CREAM } from '../models'
import { base } from './Base'
import type { Kit } from './Base'
import { COLS, HALF, ROWS } from './Dust'
import type { Dust } from './Dust'
import { ASTRONAUTS, DEEP, DOMES, GARAGE, LAB, land, LANDER, seeded, WIDE } from './Moon'
import type { Astronaut, Moon, Point } from './Moon'
import { Batch, drape, flat, Grid, lay } from './Shapes'

const CELL = 1.25, BEYOND = 56, CHUNK = 32 // metres between points of the ground, metres of it past the edge of the map, and points along the side of a piece

/** The ground, in pieces, so that only what is in view is drawn. It never changes, so it is only made once. */
let pieces: BufferGeometry[] | undefined
function ground() {
  if (pieces) return pieces
  const across = Math.ceil((WIDE + BEYOND) * 2 / CELL / CHUNK) * CHUNK, down = Math.ceil((DEEP + BEYOND) * 2 / CELL / CHUNK) * CHUNK, n = across + 3
  const spot = (c: number, r: number): Point => ({ x: (c - 1 - across / 2) * CELL, z: (r - 1 - down / 2) * CELL }), high = new Float32Array(n * (down + 3))
  for (let r = 0; r < down + 3; r++) for (let c = 0; c < n; c++) { const { x, z } = spot(c, r); high[r * n + c] = land(x, z) }
  const list: BufferGeometry[] = []
  for (let r0 = 1; r0 < down; r0 += CHUNK) for (let c0 = 1; c0 < across; c0 += CHUNK) {
    const pos: number[] = [], nor: number[] = [], index: number[] = []
    for (let r = r0; r <= r0 + CHUNK; r++) for (let c = c0; c <= c0 + CHUNK; c++) {
      const { x, z } = spot(c, r), i = r * n + c, gx = (high[i + 1] - high[i - 1]) / 2 / CELL, gz = (high[i + n] - high[i - n]) / 2 / CELL, l = Math.hypot(gx, 1, gz)
      pos.push(x, high[i], z); nor.push(-gx / l, 1 / l, -gz / l)
      if (r < r0 + CHUNK && c < c0 + CHUNK) { const k = (r - r0) * (CHUNK + 1) + c - c0, w = CHUNK + 1; index.push(k, k + w, k + 1, k + 1, k + w, k + w + 1) }
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setIndex(index)
    list.push(g)
  }
  return pieces = list
}

/** Everything that isn't a vehicle. Colours are neutral: the shift's light sets the mood. */
export class Scenery {
  readonly root = new Group()
  private clean = flat()
  private names: MeshLambertMaterial[] = []
  private glass = flat()
  private pools = lights()
  private things: Things
  private map: DataTexture
  private dust: Dust
  private people: { who: Astronaut; body: Group; arm: Object3D; cheer: number }[]
  private sun = { value: new Vector2() }
  private glow = 0
  private time = 0

  constructor(moon: Moon, christmas: boolean) {
    const kit: Kit = { ground: new Grid(), solid: new Grid(), clean: new Grid(), glass: new Grid(), fairy: new Grid(), rand: seeded(4711) }
    this.dust = moon.dust
    this.map = new DataTexture(moon.dust.data, COLS, ROWS, RedFormat)
    this.map.minFilter = this.map.magFilter = LinearFilter; this.map.needsUpdate = true
    footprints(moon.dust, kit.rand)
    const labels = base(kit), cover = this.regolith()
    this.things = new Things(moon.things)
    this.people = ASTRONAUTS.map(who => { const { body, arm } = astronaut(who.colour); body.position.set(who.x, land(who.x, who.z), who.z); body.rotation.y = who.yaw; return { who, body, arm, cheer: 0 } })
    for (const g of ground()) { const m = new Mesh(g, cover); m.castShadow = m.receiveShadow = true; this.root.add(m) }
    this.root.add(...kit.ground.meshes(flat(), false), ...kit.solid.meshes(), ...kit.clean.meshes(this.clean), ...kit.glass.meshes(this.glass, false), this.pools, this.things.root, ...this.people.map(p => p.body))
    if (christmas) this.root.add(...kit.fairy.meshes(new MeshBasicMaterial({ vertexColors: true }), false), tree())
    void document.fonts.load('italic 900 100px Barlow').then(() => {
      const names = labels.map(l => words(...l)); this.names = names.map(m => m.material); this.shine(); this.root.add(...names)
    })
  }
  /** Moon dust: pitted all over, rolled smooth round the base, and marked wherever anybody has been. */
  private regolith() {
    const m = new MeshLambertMaterial()
    m.onBeforeCompile = s => {
      s.uniforms.lying = { value: this.map }; s.uniforms.sun = this.sun; s.uniforms.half_ = { value: new Vector2(HALF.x, HALF.z) }; s.uniforms.plain = { value: new Vector2(WIDE, DEEP) }
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSpot, vTilt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position.xz; vTilt = normal.xz;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D lying; uniform vec2 half_, plain, sun; varying vec2 vSpot, vTilt;
        float rnd(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(rnd(i), rnd(i + vec2(1, 0)), f.x), mix(rnd(i + vec2(0, 1)), rnd(i + 1.0), f.x), f.y); }
        // Little craters, one in some of the squares: the side towards the sun is dark, and the far side catches it.
        float pits(vec2 p, float size, float some) {
          vec2 q = p / size, c = floor(q); if (rnd(c + 7.0) > some) return 0.0;
          float r = 0.16 + 0.2 * rnd(c + 3.0); vec2 d = (q - c - 0.4 - 0.2 * vec2(rnd(c), rnd(c + 1.0))) / r; float l = length(d);
          return l > 1.35 ? 0.0 : -dot(d, sun) * (l < 1.0 ? l : -(1.35 - l) / 0.35 * 0.8);
        }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 uv = (vSpot + half_) / (2.0 * half_), e = 0.22 / half_;
        float inside = step(0.0, uv.x) * step(0.0, uv.y) * step(uv.x, 1.0) * step(uv.y, 1.0);
        float worn = texture2D(lying, uv).r * inside, edge = (texture2D(lying, uv - e * sun).r - texture2D(lying, uv + e * sun).r) * inside;
        float rolled = max(1.0 - smoothstep(24.0, 26.5, length(vSpot - vec2(-58.0, 4.0)) + soft(vSpot * 0.5) * 2.0), 1.0 - smoothstep(12.0, 14.0, length(vSpot - vec2(62.0, 42.0)) + soft(vSpot * 0.6)));
        float grain = rnd(floor(vSpot * 7.0)) - 0.5, patchy = soft(vSpot * 0.07) * 0.6 + soft(vSpot * 0.23) * 0.4, rough = 1.0 - rolled * 0.85;
        vec3 dust = mix(vec3(0.40, 0.365, 0.335), vec3(0.56, 0.52, 0.475), patchy);
        dust = mix(dust, vec3(0.43, 0.41, 0.40) * (0.96 + 0.07 * step(0.5, fract((vSpot.x + vSpot.y) * 0.35))), rolled * 0.8);
        dust *= 1.0 + (grain * 0.13 + (soft(vSpot * 2.3) - 0.5) * 0.16) * rough;
        dust *= 1.0 + (pits(vSpot, 4.4, 0.36) * 0.36 + pits(vSpot + 31.0, 2.7, 0.55) * 0.34 + pits(vSpot + 77.0, 1.2, 0.4) * 0.25) * rough * (1.0 - worn);
        dust *= 1.0 - worn * (0.34 + 0.12 * step(0.5, fract((vSpot.x * 0.83 + vSpot.y) * 2.1))) * (1.0 - rolled * 0.35);
        dust *= 1.0 + clamp(edge, -0.4, 0.5) * 0.9;
        dust *= 1.0 + clamp(dot(vTilt, sun) * 1.7, -0.55, 0.6); // more than the light does, so that it's plain which bumps will throw you
        vec2 o = vSpot / plain; o *= o; float out_ = pow(dot(o, o), 0.25);
        diffuseColor.rgb = dust * (1.0 - smoothstep(1.1, 1.36, out_));`)
    }
    return m
  }
  /** glow: how brightly everything is lit, 0 to 1. sun: where it is, for the shading of the small craters. */
  mood(glow: number, [x, y, z]: [number, number, number]) {
    this.glass.color.set(glow ? 0x6b5a48 : 0xffffff); this.glass.emissive.set(0xffb04a).multiplyScalar(glow)
    this.pools.visible = glow > 0; (this.pools.material as MeshBasicMaterial).opacity = glow ** 2
    this.sun.value.set(x, z).normalize().multiplyScalar(Math.min(1.3, 1 / y))
    this.things.mood(glow); this.glow = glow; this.shine()
  }
  /** Names and the things they are on stand out after dark. */
  private shine() { this.clean.color.setRGB(1 + this.glow * 1.2, 1 + this.glow, 1 + this.glow * 0.6); for (const m of this.names) m.emissive.setScalar(this.glow * 0.6) }
  /** Somebody has got a crate. */
  cheer(who: Astronaut) { for (const p of this.people) if (p.who === who) p.cheer = 5 }
  /** truck: people wave at it when it comes by. */
  update(dt: number, truck: Point) {
    this.time += dt
    this.things.update(dt)
    for (const p of this.people) {
      const near = Math.hypot(p.who.x - truck.x, p.who.z - truck.z) < 26, t = this.time * 1.4 + p.who.x
      p.cheer -= dt
      const hop = p.cheer > 0 ? Math.abs(Math.sin(p.cheer * 1.6)) * 2.2 : near ? Math.max(0, Math.sin(t)) * 0.35 : 0
      p.body.position.y = land(p.who.x, p.who.z) + hop; p.arm.rotation.z = near || p.cheer > 0 ? 2.5 + Math.sin(this.time * 7) * 0.4 : 0.35
    }
    const { dirty } = this.dust
    if (dirty.size) { for (const r of dirty) this.map.addUpdateRange(r * COLS * 4, COLS * 4); this.map.needsUpdate = true; dirty.clear() } // a row each. Three counts in fours, whatever the texture
  }
}

/** Somebody has been for a walk round every tent, and from dome to dome. */
function footprints(dust: Dust, rand: () => number) {
  const walk = (a: Point, b: Point) => {
    const d = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / d, uz = (b.z - a.z) / d
    for (let s = 0, k = 0; s < d; s += 0.75, k++) { const o = (k % 2 ? 0.28 : -0.28) + Math.sin(s * 0.5) * 0.5; dust.mark({ x: a.x + ux * s - uz * o, z: a.z + uz * s + ux * o }, 0.34, 190) }
  }
  for (const a of ASTRONAUTS) for (let i = 0; i < 4; i++) { const t = rand() * 6.3, r = 6 + rand() * 7; walk(a, { x: a.x + Math.sin(t) * r, z: a.z + Math.cos(t) * r }) }
  walk(LAB.door, GARAGE.door); walk({ x: -77, z: 10 }, LAB.door); walk({ x: -60, z: -25 }, { x: -46, z: -24 }); walk({ x: -46, z: -24 }, LAB.door)
}

/** Painted lettering that lies on the ground, or on whatever is `y` above it, a bit worn. */
function words(text: string, colour: string, width: number, x: number, z: number, ry: number, y: number) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, font = 'italic 900 150px Barlow, sans-serif'
  ctx.font = font
  canvas.width = Math.ceil(ctx.measureText(text).width) + 30; canvas.height = 150
  ctx.font = font; ctx.fillStyle = colour; ctx.textBaseline = 'middle'; ctx.fillText(text, 15, 80)
  ctx.globalCompositeOperation = 'destination-out'
  const rand = seeded(text.length * 97 + 5)
  for (let i = 0; i < canvas.width / 5; i++) ctx.fillRect(rand() * canvas.width, rand() * 150, 3 + rand() * 16, 2 + rand() * 4)
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 4
  const g = new PlaneGeometry(width, width * canvas.height / canvas.width, 14, 2).rotateX(-Math.PI / 2)
  if (y < 1) drape(g, x, z, y, ry); else g.rotateY(ry).translate(x, land(x, z) + y, z)
  const m = new Mesh(g, new MeshLambertMaterial({ map, emissive: 0x000000, emissiveMap: map, transparent: true, depthWrite: false, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
  m.receiveShadow = true
  return m
}

/** The pools of light that windows and doors make after dark. */
function lights() {
  const spots: [number, number, number, number][] = [
    [LAB.door.x + 2, LAB.door.z, 11, 0xffc27a], [LANDER.x, LANDER.z, 10.5, 0xffc27a], ...DOMES.map((d): [number, number, number, number] => [d.x, d.z, d.r * 2.1, 0xffc27a]), ...GARAGE.slots.map((s): [number, number, number, number] => [s.x, s.z + 2, 5, 0x9be0a8]),
  ]
  const pools = new InstancedMesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), pool(0xffffff), spots.length), m = new Matrix4()
  spots.forEach(([x, z, r, colour], i) => { pools.setMatrixAt(i, lay(m, x, z, r, 0.1 + i * 0.0002)); pools.setColorAt(i, new Color(colour).multiplyScalar(r > 10 ? 0.35 : 0.4)) })
  pools.frustumCulled = false
  return pools
}

/** The inflatable Christmas tree, tied to the roof of the lab so that it can't float off. */
function tree() {
  const b = new Batch(), lit = new Batch(), root = new Group()
  for (let i = 0; i < 4; i++) {
    const r = 2.5 - i * 0.55, y = i * 1.35
    b.blob([0x2f8a55, 0x3a9c62][i % 2], r, { y: y + 0.8, sy: 0.42 }, 2)
    for (let k = 0; k < 9 - i * 2; k++) { const a = k / (9 - i * 2) * Math.PI * 2 + i; lit.blob([0xffd27a, 0x7fd4ff, 0xff7f9e, 0xfff6e4][k % 4], 0.19, { x: Math.cos(a) * r * 0.9, y: y + 1.12, z: Math.sin(a) * r * 0.9 }) }
  }
  lit.poly(0xffe08a, Array.from({ length: 10 }, (_, i): [number, number] => { const a = i / 10 * Math.PI * 2 + 0.3, r = i % 2 ? 0.45 : 1.05; return [Math.cos(a) * r, Math.sin(a) * r] }), { y: 6.2 })
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.7; b.box(CREAM, 0.06, 0.06, 4, { x: Math.cos(a) * 3, y: 0.6, z: Math.sin(a) * 3, ry: Math.atan2(Math.cos(a), Math.sin(a)), rx: 0.5 }) }
  root.add(b.mesh(), lit.mesh(new MeshBasicMaterial({ vertexColors: true }), false))
  root.position.set(LAB.x - 2.4, land(LAB.x, LAB.z) + 5.4, LAB.z - 1)
  return root
}
/** Frees whatever was made for one shift. The ground is kept for the next. */
export function dispose(o: Object3D) {
  o.traverse(c => { const m = c as Mesh; if (!pieces?.includes(m.geometry)) m.geometry?.dispose(); (m as InstancedMesh).isInstancedMesh && (m as InstancedMesh).dispose(); for (const x of [m.material ?? []].flat() as Material[]) { (x as MeshBasicMaterial).map?.dispose(); x.dispose() } })
}
