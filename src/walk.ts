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

/** 누른 곳에서 가장 가까운 길에 내려서고, 길이 더 멀리 트인 쪽을 본다 */
export function enter(g: Ground, x: number, z: number): Eye | null {
  let best: { p: P; dir: number } | null = null
  let near = Infinity
  for (const l of g.ways) walk(l, 0.5, (p, dir) => {
    const d = Math.hypot(p[0] - x, p[1] - z)
    if (d < near && clear(g, p[0], p[1])) { near = d; best = { p, dir } }
  })
  if (!best) return null
  const { p, dir } = best as { p: P; dir: number }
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
export const look = (e: Eye, yaw: number, pitch: number): Eye => ({ ...e, yaw: e.yaw + yaw, pitch: Math.max(-0.7, Math.min(1.1, e.pitch + pitch)) })
