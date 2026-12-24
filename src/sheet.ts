// 색지 조각을 모아 지오메트리 하나로 만든다
import * as THREE from 'three'
import { orient, type Poly, type Ring } from './geo'
import { K } from './paper'

export type V = [number, number, number]
export type Look = { k: number; s?: number; cell?: number; base?: [number, number, number, number] }
export const rgb = (hex: string, d = 0): V => { const c = new THREE.Color(hex).multiplyScalar(1 + d); return [c.r, c.g, c.b] }
export const paler = (c: V, t = 0.6): V => [c[0] + (0.97 - c[0]) * t, c[1] + (0.94 - c[1]) * t, c[2] + (0.88 - c[2]) * t]
export const pick = <T>(a: T[], r: number) => a[Math.min(a.length - 1, Math.floor(r * a.length))]

export class Paper {
  pos: number[] = []; nor: number[] = []; col: number[] = []; k: number[] = []; w: number[] = []; b: number[] = []; idx: number[] = []
  add(p: V, n: V, c: V, l: Look, w: [number, number, number, number] = [0, 0, 1, 1]) {
    this.pos.push(...p); this.nor.push(...n); this.col.push(...c)
    this.k.push(l.k, l.s ?? 0, l.cell ?? 1); this.w.push(...w); this.b.push(...(l.base ?? [0, 0, 0, -1]))
    return this.pos.length / 3 - 1
  }
  /** a b 가 아래, c d 가 위. 무늬 좌표는 (가로, 세로) */
  quad(a: V, b: V, c: V, d: V, col: V, l: Look, w?: number, h?: number) {
    const [e, f] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]]
    const n: V = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
    const m = Math.hypot(...n) || 1
    n[0] /= m; n[1] /= m; n[2] /= m
    w ??= Math.hypot(...(e as V)); h ??= Math.hypot(...(f as V))
    const i = this.add(a, n, col, l, [0, 0, w, h])
    this.add(b, n, col, l, [w, 0, w, h]); this.add(c, n, col, l, [w, h, w, h]); this.add(d, n, col, l, [0, h, w, h])
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  tri(a: V, b: V, c: V, col: V, l: Look) {
    const n = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))).normalize().toArray() as V
    const i = this.add(a, n, col, l)
    this.add(b, n, col, l); this.add(c, n, col, l)
    this.idx.push(i, i + 1, i + 2)
  }
  cap(p: Poly, y: number, col: V, l: Look) {
    const v = p.map((r) => r.map(([a, b]) => new THREE.Vector2(a, b)))
    const all = p.flat()
    const o = this.pos.length / 3
    for (const [x, z] of all) this.add([x, y, -z], [0, 1, 0], col, l)
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) {
      const s = (all[b][0] - all[a][0]) * (all[c][1] - all[a][1]) - (all[c][0] - all[a][0]) * (all[b][1] - all[a][1])
      this.idx.push(o + a, o + (s > 0 ? b : c), o + (s > 0 ? c : b))
    }
  }
  side(r: Ring, y0: number, y1: number, col: V, l: Look) {
    for (let i = 0; i < r.length; i++) {
      const [a, b] = [r[i], r[(i + 1) % r.length]]
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3) continue
      this.quad([a[0], y0, -a[1]], [b[0], y0, -b[1]], [b[0], y1, -b[1]], [a[0], y1, -a[1]], col, l)
    }
  }
  /** 두께가 있는 색지 한 장. y 는 윗면 */
  sheet(poly: Poly, y: number, t: number, col: V, l: Look, pale = 0.62) {
    const p = orient(poly)
    this.cap(p, y, col, l)
    for (const r of p) this.side(r, y - t, y, paler(col, pale), { ...l, k: K.edge })
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    const set = (n: string, a: number[], s: number) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s))
    set('position', this.pos, 3); set('normal', this.nor, 3); set('color', this.col, 3); set('aK', this.k, 3); set('aW', this.w, 4); set('aB', this.b, 4)
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1))
    return g
  }
}
