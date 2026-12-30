// 숨은 종이 고양이. 동네마다 한 마리가 낮은 지붕이나 빈터에 앉아 있고, 누르면 폴짝 뛴다
import { hash, inPoly, type P, type Poly } from './geo'
import { K } from './paper'
import { Paper, rgb, type Look, type V } from './sheet'

export type Perch = { x: number; z: number; y: number }
type Roof = { h: number; p: Poly; a: number; gable: boolean; kind: string; cap?: unknown }

const COATS: { fur: string; mark: string }[] = [
  { fur: '#e9913f', mark: '#b9591d' }, { fur: '#4a474d', mark: '#2d2b30' }, { fur: '#fbf3e4', mark: '#e0893c' }, { fur: '#9aa1a8', mark: '#5f666e' },
]
const seedOf = (id: string) => [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7)
export const coat = (id: string) => COATS[Math.floor(hash(seedOf(id), 5) * COATS.length)]

const middle = (r: P[]): P => { const [xs, zs] = [r.map((q) => q[0]), r.map((q) => q[1])]; return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2] }
/** 여덟 방위에서 35도쯤 내려다볼 때 몇 쪽에서 보이는지 */
function sight(q: Perch, roofs: readonly Roof[]) {
  const near = roofs.filter((b) => { const [x, z] = middle(b.p[0]); return b.h > q.y + 0.5 && Math.hypot(x - q.x, z - q.z) < (b.h - q.y) * 1.5 + Math.sqrt(b.a) })
  let open = 0
  for (let i = 0; i < 8; i++) {
    const [c, s] = [Math.cos(i * 0.785), Math.sin(i * 0.785)]
    let clear = true
    for (let d = 1; d < 60 && clear; d += 1.5) clear = !near.some((b) => b.h > q.y + 1 + d * 0.7 && inPoly(q.x + c * d, q.z + s * d, b.p))
    if (clear) open++
  }
  return open
}

/** 고양이가 앉을 자리. 평평한 지붕과 빈터 가운데 여러 쪽에서 보이는 곳. 같은 동네에서는 늘 같다 */
export function perch(id: string, roofs: readonly Roof[], yard: readonly Perch[]): Perch | null {
  const s = seedOf(id)
  // 지붕에는 색지가 한 겹, 높은 건물에는 세 겹 더 얹힌다(model.ts). 아주 넓은 지붕은 옥상 상자가 있어 뺀다
  const flat = (max: number) => roofs.filter((b) => {
    if (b.gable || b.cap || b.kind === 'roof' || b.kind === 'tower' || b.kind === 'rock' || b.h < 0.8 || b.h > max || b.a < (b.h > 12 ? 60 : 14) || b.a > 150) return false
    const [x, z] = middle(b.p[0])
    const room = b.h > 12 ? 3.6 : 1.7
    const around = Array.from({ length: 8 }, (_, i): P => [x + Math.cos(i * 0.785) * room, z + Math.sin(i * 0.785) * room])
    return [[x, z] as P, ...around].every(([u, v]) => inPoly(u, v, b.p)) && !roofs.some((q) => q.h > b.h + 0.05 && around.some(([u, v]) => inPoly(u, v, q.p)))
  }).map((b): Perch => { const [x, z] = middle(b.p[0]); return { x, z, y: b.h + (b.p.length > 1 ? 0 : b.h > 12 ? 2.55 : 0.32) } })
  const order = (list: readonly Perch[], k: number) => list
    .filter((q) => { const r = Math.hypot(q.x, q.z); return r > 15 && r < 80 })
    .map((q, i) => ({ q, r: hash(s + i, k) })).sort((a, b) => a.r - b.r).slice(0, 40).map((v) => v.q)
  const [low, land] = [order(flat(9), 1), order(yard, 2)]
  // 열에 여섯은 지붕, 넷은 빈터에서 먼저 찾는다
  const all = [...(hash(s, 3) < 0.6 ? [...low, ...land] : [...land, ...low]), ...order(flat(40), 4)]
  // 여섯 쪽에서 보이는 첫 자리에서 멈추고, 없으면 가장 잘 보이는 자리
  let best: Perch | null = null
  let most = -1
  for (const q of all) {
    const n = sight(q, roofs)
    if (n >= 6) return q
    if (n > most) { most = n; best = q }
  }
  return best ?? yard[0] ?? null
}

/** 앉은 고양이. +z 를 보고, 발밑이 0 이고 귀 끝이 3 남짓 */
export function cat(id: string) {
  const m = new Paper()
  const { fur, mark } = coat(id)
  const l: Look = { k: K.plain }
  const [f, dark, k, cream] = [rgb(fur), rgb(fur, -0.16), rgb(mark), rgb('#fff8ec')]
  /** 네모 단면을 위로 쌓는다: 높이, 반폭, 앞, 뒤 */
  const stack = (rows: [number, number, number, number][], c: (row: number) => V) => rows.slice(1).forEach(([y1, w1, a1, b1], i) => {
    const [y0, w0, a0, b0] = rows[i]
    const lo: V[] = [[-w0, y0, a0], [w0, y0, a0], [w0, y0, b0], [-w0, y0, b0]]
    const hi: V[] = [[-w1, y1, a1], [w1, y1, a1], [w1, y1, b1], [-w1, y1, b1]]
    for (let j = 0; j < 4; j++) m.quad(lo[j], lo[(j + 1) % 4], hi[(j + 1) % 4], hi[j], c(i), l)
    if (i === rows.length - 2) m.quad(hi[0], hi[1], hi[2], hi[3], c(i), l)
  })
  // 몸: 엉덩이가 넓고 가슴으로 갈수록 좁다
  stack([[0, 0.72, 0.42, -0.95], [0.55, 0.74, 0.5, -0.92], [1.6, 0.36, 0.42, -0.12]], (i) => (i ? f : dark))
  m.tri([-0.3, 0.45, 0.53], [0.3, 0.45, 0.53], [0, 1.45, 0.48], cream, l)
  for (const x of [-0.3, 0.3]) {
    m.quad([x - 0.17, 0.02, 0.82], [x + 0.17, 0.02, 0.82], [x + 0.17, 0.26, 0.76], [x - 0.17, 0.26, 0.76], cream, l)
    m.quad([x - 0.17, 0.26, 0.76], [x + 0.17, 0.26, 0.76], [x + 0.17, 0.3, 0.42], [x - 0.17, 0.3, 0.42], cream, l)
  }
  // 등줄무늬. 뒤쪽 면을 따라 눕는다
  for (const y of [0.7, 1, 1.3]) {
    const at = (h: number, x: number): V => { const t = (h - 0.55) / 1.05; return [x * (0.74 - 0.38 * t), h, -0.92 + 0.8 * t - 0.03] }
    m.quad(at(y, 0.75), at(y, -0.75), at(y + 0.14, -0.75), at(y + 0.14, 0.75), k, l)
  }
  // 머리와 귀
  stack([[1.42, 0.42, 0.72, -0.2], [1.7, 0.72, 0.86, -0.3], [2.2, 0.7, 0.8, -0.28], [2.5, 0.46, 0.55, -0.12]], () => f)
  for (const e of [-1, 1]) {
    const [a, b, c, t]: V[] = [[e * 0.68, 2.2, 0.42], [e * 0.14, 2.46, 0.42], [e * 0.44, 2.3, -0.08], [e * 0.6, 3.02, 0.22]]
    m.tri(a, b, t, f, l); m.tri(b, c, t, f, l); m.tri(c, a, t, k, l)
    m.tri([e * 0.58, 2.34, 0.44], [e * 0.28, 2.46, 0.44], [e * 0.56, 2.84, 0.32], rgb('#f3a9a0'), l)
    m.quad([e * 0.3 - 0.09, 1.92, 0.88], [e * 0.3 + 0.09, 1.92, 0.88], [e * 0.3 + 0.09, 2.13, 0.85], [e * 0.3 - 0.09, 2.13, 0.85], rgb(fur === '#4a474d' ? '#f4c84f' : '#2d2b30'), l)
  }
  m.quad([-0.26, 1.58, 0.86], [0.26, 1.58, 0.86], [0.2, 1.84, 0.9], [-0.2, 1.84, 0.9], cream, l)
  m.tri([0, 1.74, 0.94], [0.09, 1.86, 0.93], [-0.09, 1.86, 0.93], rgb('#e0736a'), l)
  for (const x of [-0.2, 0, 0.2]) m.quad([x - 0.05, 2.24, 0.8], [x + 0.05, 2.24, 0.8], [x + 0.05, 2.47, 0.6], [x - 0.05, 2.47, 0.6], k, l)
  // 꼬리는 몸을 감아 앞으로 온다
  const tail: P[] = [[0.2, -0.95], [0.75, -1.05], [1.12, -0.6], [1.12, 0.05], [0.88, 0.55]]
  tail.slice(1).forEach(([x1, z1], i) => {
    const [x0, z0] = tail[i]
    const c = i === 3 ? k : f
    m.quad([x1, 0.02, z1], [x0, 0.02, z0], [x0, 0.4, z0], [x1, 0.4, z1], c, l)
    m.quad([x0, 0.4, z0], [x0 * 0.76, 0.42, z0 * 0.76], [x1 * 0.76, 0.42, z1 * 0.76], [x1, 0.4, z1], c, l)
  })
  return m.geometry()
}

/** 뛰는 동안(0~1)의 높이와 돈 각. 두 번 뛰고 한 바퀴 돈다 */
export const leap = (u: number) => (u <= 0 || u >= 1 ? { y: 0, turn: 0 } : { y: Math.abs(Math.sin(u * Math.PI * 2)) * (u < 0.5 ? 2.6 : 1.3), turn: Math.min(1, u * 2) * Math.PI * 2 })

/** 찾은 고양이. 본 동네와 똑같이 처음 찾은 날을 남긴다 */
export const CATS = 'slab-cats'
