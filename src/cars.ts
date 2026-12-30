// 종이 자동차가 다닐 길. 끊어진 길을 이어 긴 줄로 만들고, 그 위의 자리를 시간으로 구한다
import { hash, type P, type Ring } from './geo'

export type Way = { w: number; bridge: boolean; kind: string; l: Ring }
export type Route = { w: number; pts: { p: P; y: number }[]; at: number[]; len: number; speed: number }
export type Car = { route: Route; from: number; dir: 1 | -1; bus: boolean; tint: number }

const WALK = new Set(['footway', 'path', 'steps', 'cycleway', 'pedestrian', 'service', 'living_street'])
const same = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05
const dirOf = (a: P, b: P): P => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d] }

/** 자동차가 다닐 만큼 넓고 긴 길만, 넓고 긴 것부터 */
export const routes = (ways: Way[], level: (w: Way) => number): Route[] =>
  chain(ways.filter((w) => w.w >= 1.25 && !WALK.has(w.kind) && w.l.length > 1), level).filter((r) => r.len > 16)
    .map((r, i) => ({ ...r, speed: 5 + hash(i, 81) * 3 })).sort((a, b) => b.w * b.len - a.w * a.len)

/** 끝이 맞닿은 길을 가장 곧게 이어 긴 줄로 만든다 */
export function chain(ways: Way[], level: (w: Way) => number): Omit<Route, 'speed'>[] {
  const rest = ways.map((w) => ({ w: w.w, pts: w.l.map((p) => ({ p, y: level(w) })) }))
  // 길 끝을 0.05 칸에 담아 두고, 맞닿은 끝은 둘레 아홉 칸에서만 찾는다
  const ends = new Map<string, number[]>()
  const cell = (v: number) => Math.floor(v / 0.05)
  rest.forEach((r, i) => { for (const { p } of [r.pts[0], r.pts.at(-1)!]) { const k = `${cell(p[0])},${cell(p[1])}`; const at = ends.get(k); if (at) at.push(i); else ends.set(k, [i]) } })
  const near = ([x, y]: P) => {
    const got = new Set<number>()
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const n of ends.get(`${cell(x) + i},${cell(y) + j}`) ?? []) if (!used[n]) got.add(n)
    return [...got].sort((a, b) => a - b)
  }
  const used = rest.map(() => false)
  const out: Omit<Route, 'speed'>[] = []
  for (const [start, cur] of rest.entries()) {
    if (used[start]) continue
    used[start] = true
    let pts = cur.pts
    // 양 끝에서 가장 곧게 이어지는 길을 붙인다
    for (const flip of [false, true]) {
      if (flip) pts = [...pts].reverse()
      for (;;) {
        const [a, b] = [pts.at(-2)!.p, pts.at(-1)!.p]
        const d = dirOf(a, b)
        let best = -1; let score = 0.5; let turned = false
        for (const i of near(b)) {
          const r = rest[i]
          for (const rev of [false, true]) {
            const q = rev ? [r.pts.at(-1)!.p, r.pts.at(-2)!.p] : [r.pts[0].p, r.pts[1].p]
            if (!same(q[0], b)) continue
            const e = dirOf(q[0], q[1])
            const dot = d[0] * e[0] + d[1] * e[1]
            if (dot > score) { score = dot; best = i; turned = rev }
          }
        }
        if (best < 0) break
        const r = rest[best]
        used[best] = true
        pts = [...pts, ...(turned ? [...r.pts].reverse() : r.pts).slice(1)]
      }
    }
    const at = [0]
    for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i].p[0] - pts[i - 1].p[0], pts[i].p[1] - pts[i - 1].p[1]))
    out.push({ w: cur.w, pts, at, len: at.at(-1)! })
  }
  return out
}

export function cars(rs: Route[], max = 80): Car[] {
  const out: Car[] = []
  rs.forEach((route, i) => {
    for (const dir of [1, -1] as const) {
      const n = Math.max(1, Math.round(route.len / 26))
      for (let k = 0; k < n && out.length < max; k++) {
        const id = i * 100 + k * 2 + (dir > 0 ? 1 : 0)
        out.push({ route, dir, from: ((k + 0.2 + hash(id, 82) * 0.6) / n) * route.len, bus: hash(id, 83) > 0.86, tint: hash(id, 84) })
      }
    }
  })
  return out
}

/** t 초 뒤의 자리와 방향. size 는 길 끝에서 접혀 사라지는 크기(0~1) */
export function place(c: Car, t: number) {
  const { route: r } = c
  const s = (((c.from + r.speed * t) % r.len) + r.len) % r.len
  const u = c.dir > 0 ? s : r.len - s
  let i = 1
  while (i < r.at.length - 1 && r.at[i] < u) i++
  const [a, b] = [r.pts[i - 1], r.pts[i]]
  const k = (u - r.at[i - 1]) / (r.at[i] - r.at[i - 1] || 1)
  const d = dirOf(a.p, b.p)
  const [dx, dy] = [d[0] * c.dir, d[1] * c.dir]
  const lane = Math.min(1.1, r.w * 0.25) // 오른쪽으로 다닌다
  return { x: a.p[0] + (b.p[0] - a.p[0]) * k + dy * lane, z: a.p[1] + (b.p[1] - a.p[1]) * k - dx * lane, y: a.y + (b.y - a.y) * k, turn: Math.atan2(dy, dx), size: Math.min(1, Math.min(s, r.len - s) / 1.6) }
}
