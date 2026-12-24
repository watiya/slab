// 계절마다 바꿔 놓는 종이 소품: 봄 돗자리, 여름 파라솔, 가을 연, 겨울 눈사람과 나무 전구, 큰 트리 하나
import { hash } from './geo'
import { K } from './paper'
import { Paper, paler, pick, rgb, type Look, type V } from './sheet'

/** 소품을 놓을 빈자리. y 는 바닥 높이, r 은 자리마다 다른 난수 */
export type Place = { x: number; z: number; y: number; on: 'lawn' | 'sand' | 'yard'; r: number }

type Spin = (u: number, h: number, v: number) => V
/** 자리에 놓고 a 만큼 돌린다. h 는 바닥에서 잰 높이 */
const spin = (p: Place, a: number, s = 1): Spin => (u, h, v) => [p.x + (u * Math.cos(a) - v * Math.sin(a)) * s, p.y + h * s, -p.z + (u * Math.sin(a) + v * Math.cos(a)) * s]
const look = (p: Place, cell = 1): Look => ({ k: K.plain, cell, base: [p.x, p.y, -p.z, Math.min(1, Math.hypot(p.x, p.z) / 135) * 0.75 + 0.2] })

/** 옆선(반지름, 높이)을 돌려 접은 모양 */
function turned(m: Paper, at: Spin, line: [number, number][], n: number, col: (i: number) => V, l: Look) {
  const p = (i: number, [r, h]: [number, number]) => at(Math.cos((i / n) * 6.2832) * r, h, Math.sin((i / n) * 6.2832) * r)
  for (let i = 0; i < n; i++) for (let j = 1; j < line.length; j++) {
    const [a, b, c, d] = [p(i + 1, line[j - 1]), p(i, line[j - 1]), p(i, line[j]), p(i + 1, line[j])]
    if (line[j][0] < 0.01) m.tri(a, b, c, col(i), l)
    else if (line[j - 1][0] < 0.01) m.tri(a, c, d, col(i), l)
    else m.quad(a, b, c, d, col(i), l)
  }
}

function mat(m: Paper, p: Place) {
  const at = spin(p, p.r * 6.28, 1.15)
  const l = look(p)
  const [a, b] = [rgb(pick(['#e8604c', '#4f86c6', '#f0b03f'], hash(p.r * 99, 1))), rgb('#fffaf0')]
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const [u, v] = [i * 0.6 - 1.2, j * 0.6 - 0.9]
    m.quad(at(u, 0.14, v + 0.6), at(u + 0.6, 0.14, v + 0.6), at(u + 0.6, 0.14, v), at(u, 0.14, v), (i + j) % 2 ? a : b, l)
  }
  // 도시락 바구니
  const box = rgb('#c98f55')
  const c = [[0.25, 0.35], [0.85, 0.35], [0.85, -0.1], [0.25, -0.1]]
  c.forEach(([u, v], i) => { const [s, t] = c[(i + 1) % 4]; m.quad(at(u, 0.14, v), at(s, 0.14, t), at(s, 0.52, t), at(u, 0.52, v), box, l) })
  m.quad(at(0.25, 0.52, 0.35), at(0.85, 0.52, 0.35), at(0.85, 0.52, -0.1), at(0.25, 0.52, -0.1), paler(box, 0.5), l)
}

function parasol(m: Paper, p: Place) {
  const at = spin(p, p.r * 6.28, 1.2)
  const l = look(p)
  const [a, b] = [rgb(pick(['#e8604c', '#2f8fa8', '#f4b83c'], hash(p.r * 99, 2))), rgb('#fffaf0')]
  turned(m, at, [[0.05, 0], [0.05, 2.1]], 4, () => rgb('#b98a5a'), l)
  turned(m, at, [[1.45, 1.42], [1.45, 1.55], [0, 2.2]], 10, (i) => (i % 2 ? a : b), l)
  m.quad(at(0.3, 0.12, 0.45), at(2, 0.12, 0.45), at(2, 0.12, -0.35), at(0.3, 0.12, -0.35), paler(a, 0.45), l)
}

function kite(m: Paper, p: Place) {
  const high = 11 + p.r * 7
  const at = spin(p, -0.7 + p.r * 0.9)
  const l = look(p)
  const [a, b] = [rgb(pick(['#e8604c', '#4f86c6', '#f4b83c'], hash(p.r * 99, 3))), rgb('#fffaf0')]
  const far = high * 0.62
  const s = 2.6
  // 방패연: 비스듬히 누운 네모에 둥근 구멍 대신 가운데 색지를 댄다
  const on = (u: number, v: number, d = 0): V => at(far + v * s * 0.45 - d, high + v * s, u * s)
  for (const [y0, y1, c] of [[-1, -0.35, a], [-0.35, 0.55, b], [0.55, 1, a]] as [number, number, V][]) m.quad(on(-0.78, y0), on(0.78, y0), on(0.78, y1), on(-0.78, y1), c, l)
  m.quad(on(-0.26, -0.16, 0.05), on(0.26, -0.16, 0.05), on(0.26, 0.36, 0.05), on(-0.26, 0.36, 0.05), a, l)
  for (const e of [-0.6, 0.6]) for (let i = 0; i < 3; i++) {
    const w = (k: number) => e + Math.sin(k * 1.9 + p.r * 9) * 0.12
    m.quad(on(w(i) - 0.09, -1 - i * 0.55), on(w(i) + 0.09, -1 - i * 0.55), on(w(i + 1) + 0.09, -1.5 - i * 0.55), on(w(i + 1) - 0.09, -1.5 - i * 0.55), i % 2 ? b : a, l)
  }
  // 살짝 처진 연줄
  const n = 8
  const line = (k: number): [number, number] => [far * (k / n), high * (k / n) ** 1.35]
  for (let i = 0; i < n; i++) { const [[u, h], [v, g]] = [line(i), line(i + 1)]; m.quad(at(u, h, -0.06), at(v, g, -0.06), at(v, g, 0.06), at(u, h, 0.06), rgb('#6d4a35'), l) }
}

function snowman(m: Paper, p: Place) {
  const at = spin(p, p.r * 6.28, 1.6 + hash(p.r * 99, 4) * 0.5)
  const l = look(p)
  const snow = (i: number): V => (i % 2 ? [0.98, 0.98, 1] : [0.9, 0.93, 0.97])
  const ball = (y: number, r: number): [number, number][] => [[0.01, y - r * 0.9], [r * 0.8, y - r * 0.6], [r, y], [r * 0.75, y + r * 0.66], [0, y + r]]
  turned(m, at, ball(0.72, 0.8), 10, snow, l)
  turned(m, at, ball(1.78, 0.55), 10, snow, l)
  const scarf = rgb(pick(['#e8604c', '#2f8fa8', '#5fa777'], hash(p.r * 99, 5)))
  turned(m, at, [[0.5, 1.3], [0.56, 1.42], [0.44, 1.52]], 10, () => scarf, l)
  m.quad(at(0.5, 0.75, 0.25), at(0.62, 0.75, 0.02), at(0.5, 1.4, 0.05), at(0.42, 1.4, 0.28), scarf, l)
  // 당근 코와 눈
  for (const d of [0.1, -0.1]) m.tri(at(0.5, 1.74 + d, 0.08), at(0.5, 1.74 + d, -0.08), at(1.05, 1.74, 0), rgb('#f08a3c'), l)
  for (const v of [-0.2, 0.2]) m.quad(at(0.5, 1.92, v - 0.06), at(0.5, 1.92, v + 0.06), at(0.46, 2.06, v + 0.06), at(0.46, 2.06, v - 0.06), rgb('#3a3f4c'), l)
  turned(m, at, [[0.62, 2.2], [0.36, 2.22], [0.33, 2.72], [0, 2.73]], 8, () => rgb('#4a5468'), l)
}

/** 동네마다 하나씩 세우는 큰 트리. 주름 잡은 고깔 네 단에 전구를 감고 꼭대기에 별을 단다 */
function tree(m: Paper, p: Place) {
  const at = spin(p, p.r * 6.28, 1.5)
  const l = look(p)
  turned(m, at, [[0.75, 0], [0.75, 0.55], [0, 0.56]], 8, (i) => rgb(i % 2 ? '#e8604c' : '#d8503f'), l) // 화분
  turned(m, at, [[0.24, 0.5], [0.24, 1.3]], 6, () => rgb('#8a5a3c'), l)
  const tiers: [number, number, number][] = [[2.05, 1.1, 1.9], [1.65, 2.3, 1.75], [1.22, 3.45, 1.55], [0.78, 4.5, 1.35]]
  tiers.forEach(([r, y, h], j) => {
    for (let i = 0; i < 24; i++) {
      const pt = (k: number): V => { const a = (k / 24) * 6.2832; const q = r * (k % 2 ? 0.8 : 1); return at(Math.cos(a) * q, y + (k % 2 ? 0.14 : 0), Math.sin(a) * q) }
      const col = rgb(['#2f7a55', '#378862', '#41956d', '#4ba378'][j])
      m.tri(pt(i + 1), pt(i), at(0, y + h, 0), i % 2 ? col : paler(col, 0.16), l)
      m.tri(pt(i), pt(i + 1), at(0, y + 0.3, 0), rgb('#245f43'), l)
    }
  })
  const lit = { ...l, cell: 2 }
  const bulb = (u: number, h: number, v: number, d: number, c: V) => { for (const [a, b] of [[d, 0], [0, d], [-d, 0], [0, -d]]) for (const y of [d * 1.3, -d * 1.3]) m.tri(at(u + a, h, v + b), at(u - b, h, v + a), at(u, h + y, v), c, lit) }
  tiers.forEach(([r, y], j) => {
    const n = 10 - j * 2
    for (let i = 0; i < n; i++) { const a = ((i + (j % 2) / 2) / n) * 6.2832; bulb(Math.cos(a) * r * 0.97, y - 0.02, Math.sin(a) * r * 0.97, 0.15, rgb(['#ffe08a', '#ff7a5c', '#8fd3e8'][(i + j) % 3]).map((v) => v * 4) as V) }
  })
  // 앞뒤로 보이는 다섯 모 별 둘을 엇갈려 끼운다
  const gold = rgb('#ffd35c').map((v) => v * 3) as V
  for (const [cx, cz] of [[1, 0], [0, 1]]) for (let i = 0; i < 10; i++) {
    const pt = (k: number): V => { const a = (k / 10) * 6.2832 + 1.5708; const q = k % 2 ? 0.26 : 0.62; return at(Math.cos(a) * q * cx, 6.15 + Math.sin(a) * q, Math.cos(a) * q * cz) }
    m.tri(pt(i), pt(i + 1), at(0, 6.15, 0), gold, lit)
  }
}

/** 풀밭의 사슴. 셋에 하나는 고개를 숙여 풀을 뜯고, 엉덩이와 등에 흰 점이 있다 */
function deer(m: Paper, p: Place) {
  const at = spin(p, p.r * 6.28, 1.8 + hash(p.r * 99, 8) * 0.5)
  const l = look(p)
  const [coat, cream] = [rgb(pick(['#c1804a', '#b37242', '#cc8f58'], hash(p.r * 99, 7))), rgb('#fff6e4')]
  const box = (u0: number, u1: number, h0: number, h1: number, w: number, c: V, v = 0) => {
    const side = (a: [number, number], b: [number, number], k: V) => m.quad(at(a[0], h0, a[1]), at(b[0], h0, b[1]), at(b[0], h1, b[1]), at(a[0], h1, a[1]), k, l)
    side([u0, v + w], [u1, v + w], c); side([u1, v + w], [u1, v - w], c); side([u1, v - w], [u0, v - w], c); side([u0, v - w], [u0, v + w], c)
    m.quad(at(u0, h1, v + w), at(u1, h1, v + w), at(u1, h1, v - w), at(u0, h1, v - w), paler(c, 0.2), l)
  }
  for (const u of [-0.5, 0.4]) for (const v of [-0.16, 0.16]) box(u - 0.06, u + 0.06, 0, 0.72, 0.05, paler(coat, 0.12), v)
  box(-0.65, 0.55, 0.66, 1.14, 0.24, coat)
  box(-0.75, -0.62, 0.8, 1.1, 0.12, cream)
  for (let i = 0; i < 4; i++) m.quad(at(-0.45 + i * 0.25, 1.16, 0.04), at(-0.35 + i * 0.25, 1.16, 0.04), at(-0.35 + i * 0.25, 1.16, -0.06), at(-0.45 + i * 0.25, 1.16, -0.06), cream, l)
  if (p.r < 0.36) { box(0.5, 0.72, 0.35, 1.05, 0.11, coat); box(0.6, 1, 0.1, 0.4, 0.13, paler(coat, 0.15)); return }
  box(0.4, 0.62, 1, 1.72, 0.11, coat)
  box(0.42, 0.92, 1.58, 1.88, 0.14, paler(coat, 0.15))
  for (const v of [-0.2, 0.2]) m.tri(at(0.46, 1.8, v * 0.6), at(0.58, 1.8, v * 0.6), at(0.5, 2.02, v * 1.6), coat, l)
  if (p.r > 0.7) for (const v of [-0.1, 0.1]) for (const [a, b, c, d] of [[0.55, 1.86, 0.4, 2.4], [0.46, 2.16, 0.7, 2.42]]) m.quad(at(a - 0.04, b, v), at(a + 0.04, b, v), at(c + 0.04, d, v * 2.6), at(c - 0.04, d, v * 2.6), cream, l)
}

/** 둥근 나무를 두 바퀴 감은 전구. 밤에 비친다(cell 2) */
function lights(m: Paper, x: number, z: number, s: number, r: number) {
  const l: Look = { ...look({ x, z, y: 0.2, on: 'yard', r }, 2) }
  const n = 16
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    const h = (0.8 + t * 1.05) * s
    const q = (t < 0.4 ? 0.84 : 0.88 - (t - 0.4) * 0.72) * s
    const a = r * 6.28 + t * 12.57
    const [cx, cy, cz] = [x + Math.cos(a) * q, 0.2 + h, -z + Math.sin(a) * q]
    const c = rgb(pick(['#ffe08a', '#ff7a5c', '#ffd35c', '#8fd3e8'], hash(i, r * 50))).map((v) => v * 4) as V
    const d = 0.21
    for (const [u, v] of [[d, 0], [0, d], [-d, 0], [0, -d]]) for (const y of [d * 1.3, -d * 1.3]) m.tri([cx + u, cy, cz + v], [cx - v, cy, cz + u], [cx, cy + y, cz], c, l)
  }
}

/** 봄, 여름, 가을, 겨울 순서의 지오메트리. trees 는 둥근 나무의 자리, park 면 사슴을 푼다 */
export function props(places: Place[], trees: { x: number; z: number; s: number; r: number }[], park = false) {
  const near = (on: Place['on'][], n: number) => on.flatMap((k) => places.filter((p) => p.on === k)).slice(0, n)
  const set = (list: Place[], draw: (m: Paper, p: Place) => void) => { const m = new Paper(); list.forEach((p) => draw(m, p)); return m }
  const middle = (list: Place[]) => [...list].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).slice(0, 1)
  const yards = places.filter((p) => p.on === 'yard')
  const big = middle(yards.length ? yards : places) // 트리는 판 가운데에서 가까운 마당에
  const winter = set(near(['lawn', 'yard', 'sand'], 10).filter((p) => p !== big[0]).slice(0, 9), snowman)
  big.forEach((p) => tree(winter, p))
  const step = Math.max(1, Math.floor(trees.length / 46))
  trees.filter((_, i) => i % step === 0).slice(0, 46).forEach((t) => lights(winter, t.x, t.z, t.s, t.r))
  const fawns = park ? near(['lawn'], 60).slice(12) : [] // 나라 공원에는 철마다 사슴이 논다
  const all = [set(near(['lawn'], 12), mat), set(near(['sand', 'lawn'], 14), parasol), set(near(['lawn', 'sand', 'yard'], 5), kite), winter]
  all.forEach((m) => fawns.forEach((p) => deer(m, p)))
  return all.map((m) => m.geometry())
}
