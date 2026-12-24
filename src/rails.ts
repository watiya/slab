// 땅 위 철길과 종이 열차. 고가는 다리 기둥 위로 올리고, 땅으로 내려오는 곳은 비스듬히 잇는다
import { chain, type Way } from './cars'
import { hash, type P, type Ring } from './geo'
import { K } from './paper'
import { Paper, paler, rgb, type Look, type V } from './sheet'

/** 자료의 철길 한 줄: 높이(0 땅, 1 고가), 전차인지, 점들 */
export type Rail = { high: boolean; tram: boolean; l: Ring }
type Spot = { p: P; y: number }
export type Line = { pts: Spot[]; len: number; tram: boolean }
export type Coach = { line: Line; from: number; speed: number; k: number; n: number; tint: number }

const STEP = 1.4 // 다시 찍는 점 사이
const GAP = 2.75 // 칸 사이

/** 이어진 철길을 고른 간격으로 다시 찍고 높이를 앞뒤로 고르게 편다 */
export function lines(rails: Rail[], deck: number): Line[] {
  return [false, true].flatMap((tram) => {
    const ways: Way[] = rails.filter((r) => r.tram === tram && r.l.length > 1).map((r) => ({ w: 2, bridge: r.high, kind: 'rail', l: r.l }))
    return chain(ways, (w) => (w.bridge && !tram ? deck : 0.85)).filter((r) => r.len > 1).map((r) => {
      const n = Math.max(1, Math.round(r.len / STEP))
      let i = 1
      const raw = Array.from({ length: n + 1 }, (_, j): Spot => {
        const u = (j / n) * r.len
        while (i < r.at.length - 1 && r.at[i] < u) i++
        const [a, b] = [r.pts[i - 1], r.pts[i]]
        const k = (u - r.at[i - 1]) / (r.at[i] - r.at[i - 1] || 1)
        return { p: [a.p[0] + (b.p[0] - a.p[0]) * k, a.p[1] + (b.p[1] - a.p[1]) * k], y: b.y }
      })
      const R = 6
      const pts = raw.map((q, j) => { const near = raw.slice(Math.max(0, j - R), j + R + 1); return { p: q.p, y: near.reduce((s, x) => s + x.y, 0) / near.length } })
      return { pts, len: r.len, tram }
    })
  })
}

/** 철길 띠와 고가 기둥. S 는 10cm 를 모형 크기로 바꾸는 값, wet 은 물 위인지, clear 는 기둥을 세워도 되는지 */
export function lay(m: Paper, all: Line[], S: number, floor: (x: number, z: number) => number, clear: (x: number, z: number) => boolean) {
  const [bed, rail, pier] = [rgb('#b5a08a'), rgb('#fbf4e6'), rgb('#efe3cf')]
  for (const { pts, tram } of all) {
    const w = Math.max(0.5, 38 * S) / 2
    const side = pts.map((_, i): P => {
      const [a, b] = [pts[Math.max(0, i - 1)].p, pts[Math.min(pts.length - 1, i + 1)].p]
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d]
    })
    const at = (i: number, o: number, h: number): V => [pts[i].p[0] + side[i][0] * o, pts[i].y + h, -(pts[i].p[1] + side[i][1] * o)]
    for (let i = 1; i < pts.length; i++) {
      const up = Math.max(pts[i].y, pts[i - 1].y) > 1
      const l: Look = { k: K.plain, ...(up && { base: [pts[i].p[0], 0, -pts[i].p[1], 0.35] }) }
      const strip = (o0: number, o1: number, h: number, c: V) => m.quad(at(i - 1, o0, h), at(i, o0, h), at(i, o1, h), at(i - 1, o1, h), c, l)
      if (!tram) {
        strip(-w, w, 0, up ? pier : bed)
        const t = up ? 0.55 : 0.4
        for (const o of [-w, w]) m.quad(at(i - 1, o, -t), at(i, o, -t), at(i, o, 0), at(i - 1, o, 0), paler(up ? pier : bed, 0.6), { ...l, k: K.edge })
      }
      for (const o of [-w * 0.42, w * 0.42]) strip(o - 0.045, o + 0.045, 0.03, tram ? rgb('#a08d78') : up ? rgb('#8d7a68') : rail)
      const [x, z] = pts[i].p
      if (!tram && pts[i].y > 1.5 && i % 4 === 0 && clear(x, z)) {
        const y0 = floor(x, z)
        const c: V[] = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [x + a * 0.2, 0, -z + b * 0.2])
        c.forEach((q, j) => { const r = c[(j + 1) % 4]; m.quad([q[0], y0, q[2]], [r[0], y0, r[2]], [r[0], pts[i].y - 0.5, r[2]], [q[0], pts[i].y - 0.5, q[2]], pier, l) })
      }
    }
  }
}

/** 긴 철길마다 열차 한 편성. 나란한 두 줄은 서로 반대로 달린다 */
export function coaches(all: Line[], max = 12): Coach[] {
  return all.filter((l) => l.len > 34).sort((a, b) => b.len - a.len).slice(0, max).flatMap((line, i) => {
    const n = line.tram ? 3 : Math.min(8, Math.max(4, Math.round(line.len / 14)))
    const from = (0.3 + hash(i, 101) * 0.5) * line.len
    const speed = (line.tram ? 6 : 11) * (i % 2 ? -1 : 1)
    return Array.from({ length: n }, (_, k) => ({ line, from, speed, k, n, tint: line.tram ? 0.99 : hash(i >> 1, 102) }))
  })
}

/** t 초 뒤 한 칸의 자리. size 는 판 끝에서 들고 나는 크기, lean 은 비탈 기울기 */
export function ride(c: Coach, t: number) {
  const { pts, len } = c.line
  const whole = len + c.n * GAP
  const u = (((c.from + c.speed * t) % whole) + whole) % whole - c.k * GAP
  const f = Math.min(1, Math.max(0, u / len)) * (pts.length - 1)
  const i = Math.min(pts.length - 2, Math.floor(f))
  const [a, b] = [pts[i], pts[i + 1]]
  const k = f - i
  const [dx, dz] = [b.p[0] - a.p[0], b.p[1] - a.p[1]]
  return { x: a.p[0] + dx * k, z: a.p[1] + dz * k, y: a.y + (b.y - a.y) * k, turn: Math.atan2(dz, dx), lean: Math.atan2(b.y - a.y, Math.hypot(dx, dz)), size: Math.max(0, Math.min(1, Math.min(u, len - u) / 1.3)) }
}

/** 상자로 접은 열차 한 칸. 창은 밤에 비친다(cell 2) */
export function coach() {
  const m = new Paper()
  const [L, W, H] = [1.3, 0.4, 0.98]
  const l: Look = { k: K.plain }
  const w: V = [1, 1, 1]
  for (const s of [1, -1]) {
    m.quad([-L * s, 0.12, W * s], [L * s, 0.12, W * s], [L * s, H, W * s], [-L * s, H, W * s], w, l)
    m.quad([L * s, 0.12, W * s], [L * s, 0.12, -W * s], [L * s, H, -W * s], [L * s, H, W * s], [0.86, 0.86, 0.88], l)
    for (let i = 0; i < 4; i++) { const x = (-0.98 + i * 0.52) * s; m.quad([x, 0.48, (W + 0.01) * s], [x + 0.4 * s, 0.48, (W + 0.01) * s], [x + 0.4 * s, 0.8, (W + 0.01) * s], [x, 0.8, (W + 0.01) * s], [2.1, 1.9, 1.35], { k: K.plain, cell: 2 }) }
  }
  m.quad([-L, H, W], [L, H, W], [L, H, -W], [-L, H, -W], [1.25, 1.22, 1.15], l)
  return m.geometry()
}
