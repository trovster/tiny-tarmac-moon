import type { Point } from './Moon'

export const CELL = 0.25 // metres
/** The ground that is kept, from the middle of the map (m): as far as anybody can drive. */
export const HALF = { x: 128, z: 91 }
export const COLS = HALF.x * 2 / CELL, ROWS = HALF.z * 2 / CELL

/** What has been done to the dust: 0 where nobody has been, up to 255 where a wheel, a boot or a landing has. There is no wind, so it stays. Scenery.ts draws straight from it. */
export class Dust {
  readonly data = new Uint8Array(COLS * ROWS)
  /** Rows changed since they were last drawn. */
  readonly dirty = new Set<number>()
  private last = new Map<object, number>()

  /** Presses a round patch, hardest in the middle. */
  mark({ x, z }: Point, radius: number, level: number) {
    for (let r = Math.max(0, Math.floor((z + HALF.z - radius) / CELL)); r <= Math.min(ROWS - 1, (z + HALF.z + radius) / CELL); r++) for (let c = Math.max(0, Math.floor((x + HALF.x - radius) / CELL)); c <= Math.min(COLS - 1, (x + HALF.x + radius) / CELL); c++) {
      const d = Math.hypot((c + 0.5) * CELL - HALF.x - x, (r + 0.5) * CELL - HALF.z - z) / radius, i = r * COLS + c
      if (d < 1) { this.data[i] = Math.max(this.data[i], level * Math.min(1, (1 - d) * 2.4)); this.dirty.add(r) }
    }
  }
  /** A wheel rolls over it. Does nothing until it has moved to another cell. */
  press(wheel: object, x: number, z: number, level = 205) {
    const i = Math.floor((z + HALF.z) / CELL) * COLS + Math.floor((x + HALF.x) / CELL)
    if (this.last.get(wheel) === i) return
    this.last.set(wheel, i); this.mark({ x, z }, 0.42, level)
  }
  look(x: number, z: number) { return this.data[Math.floor((z + HALF.z) / CELL) * COLS + Math.floor((x + HALF.x) / CELL)] / 255 }
}
