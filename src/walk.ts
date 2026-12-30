// 골목 걷기. 모형 속 길 위에 서서 둘러보고, 건물과 담, 나무, 물에 막히지 않는 만큼 걷는다
import { bounds, inPoly, type P, type Poly, type Ring } from './geo'

export type Eye = { x: number; z: number; yaw: number; pitch: number }
export type Ground = { solid(x: number, z: number): boolean; ways: Ring[] }
export const EYE = 1.9
const EDGE = 97
const GAP = 0.55
const N = 800
const cell = (v: number) => Math.floor(((v + 100) / 200) * N)

/** 걸을 수 있는 자리를 칸으로 미리 나눠 둔다. 다리와 성문은 길이 지나가니 열어 둔다 */
export function ground(water: Poly[], walls: Ring[], roads: { w: number; l: Ring }[], houses: Poly[], trees: { x: number; z: number; s: number }[]): Ground {
  const g = new Uint8Array(N * N)
  const fill = (q: Poly) => {
    const [x0, z0, x1, z1] = bounds(q[0]).map(cell)
    for (let j = Math.max(0, z0); j <= Math.min(N - 1, z1); j++) for (let i = Math.max(0, x0); i <= Math.min(N - 1, x1); i++) if (inPoly(((i + 0.5) / N) * 200 - 100, ((j + 0.5) / N) * 200 - 100, q)) g[j * N + i] = 1
  }
  const dot = (x: number, z: number, r: number, v: number) => {
    for (let j = Math.max(0, cell(z - r)); j <= Math.min(N - 1, cell(z + r)); j++) for (let i = Math.max(0, cell(x - r)); i <= Math.min(N - 1, cell(x + r)); i++) g[j * N + i] = v
  }
  const line = (l: Ring, r: number, v: number) => walk(l, 0.25, (p) => dot(p[0], p[1], r, v))
  water.forEach(fill)
  for (const w of walls) line(w, 0.5, 1)
  for (const r of roads) line(r.l, Math.max(0.6, r.w / 2), 0)
  houses.forEach(fill)
  for (const t of trees) dot(t.x, t.z, t.s * 0.8, 1)
  return { solid: (x, z) => Math.max(Math.abs(x), Math.abs(z)) > EDGE || g[cell(z) * N + cell(x)] === 1, ways: roads.map((r) => r.l) }
}
/** 줄을 따라 고르게 찍는다 */
function walk(l: Ring, gap: number, f: (p: P, dir: number) => void) {
  for (let i = 1; i < l.length; i++) {
    const [a, b] = [l[i - 1], l[i]]
    const d = Math.hypot(b[0] - a[0], b[1] - a[1])
    const dir = Math.atan2(b[1] - a[1], b[0] - a[0])
    for (let s = 0; s <= d; s += gap) f([a[0] + ((b[0] - a[0]) * s) / (d || 1), a[1] + ((b[1] - a[1]) * s) / (d || 1)], dir)
  }
}
const RING = Array.from({ length: 8 }, (_, i): P => [Math.cos((i * Math.PI) / 4) * GAP, Math.sin((i * Math.PI) / 4) * GAP])
const clear = (g: Ground, x: number, z: number) => !g.solid(x, z) && RING.every(([a, b]) => !g.solid(x + a, z + b))
/** 그 쪽으로 얼마나 트였는지 */
const reach = (g: Ground, x: number, z: number, yaw: number) => { let d = 0; while (d < 70 && !g.solid(x + Math.cos(yaw) * d, z + Math.sin(yaw) * d)) d += 0.5; return d }

/** 이 넓이는 되어야 걸을 만하다 */
const ROOM = 400
const Q = 0.4
/** 그 자리에서 걸어갈 수 있는 넓이. ROOM 을 넘으면 그만 센다. 지나간 칸은 seen 에 남긴다 */
function room(g: Ground, x: number, z: number, seen: Set<number>) {
  const id = (i: number, j: number) => (j + 300) * 600 + i + 300
  const [i0, j0] = [Math.round(x / Q), Math.round(z / Q)]
  if (seen.has(id(i0, j0))) return 0
  const todo = [[i0, j0]]
  seen.add(id(i0, j0))
  let n = 0
  while (todo.length && n * Q * Q < ROOM) {
    const [i, j] = todo.pop()!
    n++
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (!seen.has(id(a, b)) && clear(g, a * Q, b * Q)) { seen.add(id(a, b)); todo.push([a, b]) }
  }
  return n * Q * Q
}
/** 누른 곳에서 가까운 길에 내려서고, 길이 더 멀리 트인 쪽을 본다. 사방이 막힌 마당은 건너뛰고, 다 막혔으면 그중 가장 가까운 데 */
export function enter(g: Ground, x: number, z: number): Eye | null {
  const spots: { p: P; dir: number; d: number }[] = []
  for (const l of g.ways) walk(l, 0.5, (p, dir) => { if (clear(g, p[0], p[1])) spots.push({ p, dir, d: Math.hypot(p[0] - x, p[1] - z) }) })
  if (!spots.length) return null
  spots.sort((a, b) => a.d - b.d)
  const seen = new Set<number>()
  const best = spots.find((s) => room(g, s.p[0], s.p[1], seen) >= ROOM) ?? spots[0]
  const { p, dir } = best
  const yaw = reach(g, p[0], p[1], dir) >= reach(g, p[0], p[1], dir + Math.PI) ? dir : dir + Math.PI
  return { x: p[0], z: p[1], yaw, pitch: 0.05 }
}
/** 보는 쪽으로 d 만큼. 막히면 벽을 따라 미끄러진다 */
export function step(g: Ground, e: Eye, d: number): Eye {
  let { x, z } = e
  const n = Math.max(1, Math.ceil(Math.abs(d) / 0.2))
  const [dx, dz] = [(Math.cos(e.yaw) * d) / n, (Math.sin(e.yaw) * d) / n]
  for (let i = 0; i < n; i++) {
    if (clear(g, x + dx, z + dz)) { x += dx; z += dz }
    else if (clear(g, x + dx, z)) x += dx
    else if (clear(g, x, z + dz)) z += dz
    else break
  }
  return { ...e, x, z }
}
/** 몸이 끼지 않고 곧장 갈 수 있는 거리 */
const open = (g: Ground, e: Eye, yaw: number) => { let d = 0; while (d < 30 && clear(g, e.x + Math.cos(yaw) * (d + 0.5), e.z + Math.sin(yaw) * (d + 0.5))) d += 0.5; return d }
/** 저절로 걷는 이의 마음. aim 은 돌아설 쪽, near 는 앞이 이만큼 남으면 다시 고를 거리 */
export type Drift = { aim: number | null; near: number }
export const drift = (): Drift => ({ aim: null, near: 4 })
const TURN = 1.3
/** 저절로 걷기. 앞이 막히면 덜 꺾고 더 트인 쪽으로 천천히 돌아선다. steer 가 거짓이면 보는 쪽으로만 간다 */
export function amble(g: Ground, e: Eye, m: Drift, dt: number, speed: number, steer = true): Eye {
  if (!steer) { m.aim = null; m.near = 4; return step(g, e, speed * dt) }
  if (m.aim === null && open(g, e, e.yaw) <= m.near) {
    let best = -1
    let far = 0
    for (let i = 0; i < 24; i++) {
      const a = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 12)
      const d = open(g, e, e.yaw + a)
      const s = d * (1 - (0.75 * Math.abs(a)) / Math.PI)
      if (s > best) { best = s; far = d; m.aim = e.yaw + a }
    }
    m.near = Math.min(4, far * 0.3)
  }
  if (m.aim === null) return step(g, e, speed * dt)
  const left = m.aim - e.yaw
  const turn = Math.max(-TURN * dt, Math.min(TURN * dt, left))
  if (Math.abs(left - turn) < 1e-6) m.aim = null
  const next = { ...e, yaw: e.yaw + turn }
  // 많이 꺾을 때는 제자리에서, 조금이면 걸으며 돈다
  return Math.abs(left) < 0.6 && open(g, next, next.yaw) > 0.5 ? step(g, next, speed * dt * 0.6) : next
}
export const look = (e: Eye, yaw: number, pitch: number): Eye => ({ ...e, yaw: e.yaw + yaw, pitch: Math.max(-0.7, Math.min(1.1, e.pitch + pitch)) })
