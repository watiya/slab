// 대관람차. 두 겹 고리와 살을 접어 세우고, 하루 보기에서는 칸을 매단 채 천천히 돈다
import { K } from './paper'
import { Paper, pick, rgb, type Look, type V } from './sheet'

/** 자료의 관람차(10cm): 가운데 가로·세로, 바퀴가 놓인 방향(라디안, 동쪽에서 반시계), 반지름, 굴대 높이 */
export type Wheel = [number, number, number, number, number]
export const CABINS = 20
const SIDES = 40
const DEEP = 0.075 // 두 고리 사이 반폭(반지름에 대한 비)

export const bar = (m: Paper, a: V, b: V, w: number, col: V, l: Look) => {
  const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const len = Math.hypot(...d) || 1
  const side: V = Math.abs(d[1]) / len > 0.95 ? [1, 0, 0] : [-d[2] / Math.hypot(d[0], d[2]), 0, d[0] / Math.hypot(d[0], d[2])]
  const up: V = [(side[1] * d[2] - side[2] * d[1]) / len, (side[2] * d[0] - side[0] * d[2]) / len, (side[0] * d[1] - side[1] * d[0]) / len]
  const at = (p: V, s: number, u: number): V => [p[0] + (side[0] * s + up[0] * u) * w, p[1] + (side[1] * s + up[1] * u) * w, p[2] + (side[2] * s + up[2] * u) * w]
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
  c.forEach(([s, u], i) => { const [s2, u2] = c[(i + 1) % 4]; m.quad(at(a, s2, u2), at(a, s, u), at(b, s, u), at(b, s2, u2), col, l) })
}

/** 도는 바퀴. 반지름 1, 굴대가 원점, 바퀴는 xy 면에 선다 */
export function rotor() {
  const m = new Paper()
  const l: Look = { k: K.plain }
  const [white, tie] = [rgb('#fffaf0'), rgb('#e9dcc6')]
  const at = (a: number, r: number, z: number): V => [Math.cos(a) * r, Math.sin(a) * r, z]
  for (let i = 0; i < SIDES; i++) {
    const [a, b] = [(i / SIDES) * Math.PI * 2, ((i + 1) / SIDES) * Math.PI * 2]
    for (const z of [-DEEP, DEEP]) {
      m.quad(at(a, 0.94, z), at(b, 0.94, z), at(b, 1, z), at(a, 1, z), white, l)
      const t = z > 0 ? 0.022 : -0.022
      m.quad(at(a, 1, z - t), at(b, 1, z - t), at(b, 1, z), at(a, 1, z), tie, { k: K.edge })
      m.quad(at(a, 0.94, z - t), at(b, 0.94, z - t), at(b, 0.94, z), at(a, 0.94, z), tie, { k: K.edge })
    }
    if (i % 2 === 0) {
      bar(m, at(a, 0.97, -DEEP), at(a, 0.97, DEEP), 0.012, white, l)
      for (const s of [-1, 1]) bar(m, at(a, 0.05, s * 0.05), at(a, 0.95, s * DEEP), 0.0075, white, l)
    }
  }
  for (let i = 0; i < 10; i++) {
    const [a, b] = [(i / 10) * Math.PI * 2, ((i + 1) / 10) * Math.PI * 2]
    m.quad(at(a, 0.075, 0.13), at(b, 0.075, 0.13), at(b, 0.075, -0.13), at(a, 0.075, -0.13), rgb('#e8604c'), l)
    for (const z of [-0.13, 0.13]) m.tri([0, 0, z], at(z > 0 ? a : b, 0.075, z), at(z > 0 ? b : a, 0.075, z), rgb('#e8604c'), l)
  }
  return m.geometry()
}

/** 매달린 칸. 매다는 자리가 원점, 창은 밤에 비친다(cell 2) */
export function cabin() {
  const m = new Paper()
  const l: Look = { k: K.plain }
  const [W, H, D] = [0.052, 0.085, 0.05]
  const c: V[] = [[-W, 0, D], [W, 0, D], [W, 0, -D], [-W, 0, -D]]
  c.forEach((p, i) => {
    const q = c[(i + 1) % 4]
    m.quad([p[0], -H, p[2]], [q[0], -H, q[2]], [q[0], 0.012, q[2]], [p[0], 0.012, p[2]], [1, 1, 1], l)
    const out = (v: V, k: number, y: number): V => [v[0] * 1.02 + (q[0] - p[0]) * k, y, v[2] * 1.02 + (q[2] - p[2]) * k]
    m.quad(out(p, 0.16, -0.048), out(p, 0.84, -0.048), out(p, 0.84, -0.008), out(p, 0.16, -0.008), [2.1, 1.9, 1.35], { ...l, cell: 2 })
  })
  m.quad([-W, 0.012, D], [W, 0.012, D], [W, 0.012, -D], [-W, 0.012, -D], [1.15, 1.12, 1.05], l)
  m.quad([-W, -H, -D], [W, -H, -D], [W, -H, D], [-W, -H, D], [0.8, 0.8, 0.8], l)
  return m.geometry()
}
export const cabinTint = (i: number) => pick(['#e8604c', '#f4b83c', '#4f86c6', '#5fa777', '#f2a488'], (i % 5) / 5 + 0.01)

/** 땅에 박은 다리 네 개와 낮은 승강장 */
export function stand(m: Paper, [cx, cy, turn, r, hub]: Wheel, S: number) {
  const [x, z, R, H] = [cx * S, -cy * S, r * S, hub * S]
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  const at = (u: number, y: number, v: number): V => [x + c * u + s * v, y, z - s * u + c * v]
  const l: Look = { k: K.plain, base: [x, 0, z, 0.45] }
  const col = rgb('#fffaf0')
  for (const v of [-1, 1]) {
    for (const u of [-1, 1]) bar(m, at(u * R * 0.42, 0, v * R * 0.27), at(0, H, v * R * 0.125), R * 0.026, col, l)
    bar(m, at(-R * 0.23, H * 0.45, v * R * 0.205), at(R * 0.23, H * 0.45, v * R * 0.205), R * 0.014, col, l)
  }
}

/** t 초 뒤 바퀴 각도. 한 바퀴에 90초쯤 걸린다 */
export const spin = (t: number) => t * 0.07
