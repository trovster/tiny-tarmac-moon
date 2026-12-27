import { Color, DirectionalLight, HemisphereLight, PCFShadowMap, Vector3 } from 'three'
import type { Scene, WebGLRenderer } from 'three'
import type { ShiftId } from './Shift'

interface Mood { sun: number; power: number; from: [number, number, number]; sky: number; earth: number; fill: number; glow: number; haze: string }
/** The light for each shift. `from` is where the sun is, or the Earth at night. There is no air, so shadows are nearly black. `haze` tints the edges of the picture (style.css). */
const MOODS: Record<ShiftId, Mood> = {
  step: { sun: 0xfff1dc, power: 3.3, from: [-0.8, 0.72, -0.5], sky: 0x9fb0d8, earth: 0x8c7b6c, fill: 0.95, glow: 0, haze: '#0d0f18' },
  rations: { sun: 0xfff6ea, power: 3.1, from: [0.62, 0.85, -0.5], sky: 0xa4b4d8, earth: 0x8c7b6c, fill: 1, glow: 0, haze: '#0d0f18' },
  rover: { sun: 0xffc58a, power: 3.5, from: [-0.95, 0.5, 0.3], sky: 0x8f9cd0, earth: 0x8a6a58, fill: 1, glow: 0.2, haze: '#1a1016' },
  night: { sun: 0x7fb0ff, power: 1.15, from: [0.5, 1, -0.55], sky: 0x4d6cb8, earth: 0x28345c, fill: 0.8, glow: 1, haze: '#04060f' },
  christmas: { sun: 0xa9c4ff, power: 1.7, from: [-0.7, 0.8, -0.45], sky: 0x7f92d8, earth: 0x4a4a70, fill: 1, glow: 0.75, haze: '#0a0e22' },
}

export class Light {
  private sun = new DirectionalLight()
  private sky = new HemisphereLight()
  private from = new Vector3()

  current: Mood = MOODS.step
  constructor(scene: Scene, renderer: WebGLRenderer) {

    renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(2048)
    this.sun.shadow.normalBias = 0.05; this.sun.shadow.bias = -0.0006; this.sun.shadow.radius = 1
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 190
    scene.background = new Color(0x05060a)
    scene.add(this.sun, this.sun.target, this.sky)
  }
  set(id: ShiftId) {
    const m = this.current = MOODS[id]
    this.sun.color.set(m.sun); this.sun.intensity = m.power; this.from.set(...m.from).normalize()
    this.sky.color.set(m.sky); this.sky.groundColor.set(m.earth); this.sky.intensity = m.fill
    document.documentElement.style.setProperty('--haze', m.haze); document.body.dataset.mood = id
    return m
  }
  /** Keeps the shadows sharp by covering only what can be seen. Moves in whole texels so edges don't crawl. */
  follow(focus: Vector3, reach: number) {
    const c = this.sun.shadow.camera, size = Math.ceil(reach / 4) * 4, texel = size * 2 / 2048
    if (c.right !== size) { c.right = c.top = size; c.left = c.bottom = -size; c.updateProjectionMatrix() }
    this.sun.target.position.set(Math.round(focus.x / texel) * texel, focus.y, Math.round(focus.z / texel) * texel)
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.from, 95)
  }
}
