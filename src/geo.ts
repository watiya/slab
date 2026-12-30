// 평면 도형 도구. 모두 모형 단위(판 반쪽 = 100), x 오른쪽(동), y 위(북)
export type P = [number, number]
export type Ring = P[]
/** [바깥, 구멍...] */
export type Poly = Ring[]

export const hash = (a: number, b = 0) => {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453
  return x - Math.floor(x)
}

export const area = (r: Ring) => {
  let s = 0
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]
  return s / 2
}

export const inside = (x: number, y: number, r: Ring) => {
  let c = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[i]
    const [bx, by] = r[j]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c
  }
  return c
}
export const inPoly = (x: number, y: number, p: Poly) => inside(x, y, p[0]) && !p.slice(1).some((h) => inside(x, y, h))

/** 점에서 둘레까지의 가장 가까운 거리 */
export const toEdge = (x: number, y: number, r: Ring) => Math.min(...r.map(([ax, ay], i) => {
  const [bx, by] = r[(i + 1) % r.length]
  const [dx, dy] = [bx - ax, by - ay]
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(x - ax - dx * t, y - ay - dy * t)
}))

export const bounds = (r: Ring) => {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
  return [x0, y0, x1, y1] as const
}

/** 바깥은 반시계, 구멍은 시계 방향으로 맞춘다 */
export const orient = (p: Poly): Poly => p.map((r, i) => (area(r) > 0 === (i === 0) ? r : [...r].reverse()))

/** 고리를 안쪽으로 d 만큼 들인다. 모양이 무너지면 null */
export function inset(r: Ring, d: number): Ring | null {
  const n = r.length
  const out: Ring = []
  for (let i = 0; i < n; i++) {
    const [a, b, c] = [r[(i + n - 1) % n], r[i], r[(i + 1) % n]]
    const [ux, uy] = unit(a, b)
    const [vx, vy] = unit(b, c)
    const k = 1 + ux * vx + uy * vy
    if (k < 0.15) return null
    out.push([b[0] - ((uy + vy) * d) / k, b[1] + ((ux + vx) * d) / k])
  }
  const [s, t] = [area(r), area(out)]
  if (t < s * 0.3 || t > s || out.some((p) => !inside(p[0], p[1], r))) return null
  // 뒤집힌 변이 있으면 버린다
  for (let i = 0; i < n; i++) {
    const [u, v] = [unit(r[i], r[(i + 1) % n]), unit(out[i], out[(i + 1) % n])]
    if (u[0] * v[0] + u[1] * v[1] < 0.9) return null
  }
  return out
}
/** 점들을 감싸는 볼록한 고리(반시계) */
export function hull(all: P[]): Ring {
  const p = [...all].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list: P[]) => {
    const o: P[] = []
    for (const q of list) {
      while (o.length > 1 && (o.at(-1)![0] - o.at(-2)![0]) * (q[1] - o.at(-2)![1]) - (o.at(-1)![1] - o.at(-2)![1]) * (q[0] - o.at(-2)![0]) <= 0) o.pop()
      o.push(q)
    }
    return o.slice(0, -1)
  }
  return [...half(p), ...half([...p].reverse())]
}
export const unit = (a: P, b: P): P => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
}

export type Wing = { c: P; u: P; l: number; w: number }

/** ㄱ자, ㄷ자 집을 네모 채들로 나눈다. c 가운데, u 긴 쪽 방향, l 길이, w 폭. yards 는 비워 둘 안마당 */
export function wings(r: Ring, yards: Ring[] = []): Wing[] {
  // 가장 긴 변들의 방향을 집의 방향으로 본다
  const votes = new Map<number, number>()
  for (let i = 0; i < r.length; i++) {
    const [a, b] = [r[i], r[(i + 1) % r.length]]
    const ang = ((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + 360) % 90
    const k = Math.round(ang / 6) % 15
    votes.set(k, (votes.get(k) ?? 0) + Math.hypot(b[0] - a[0], b[1] - a[1]))
  }
  const best = [...votes].sort((a, b) => b[1] - a[1])[0][0]
  let [s, t] = [0, 0]
  for (let i = 0; i < r.length; i++) {
    const [a, b] = [r[i], r[(i + 1) % r.length]]
    const ang = ((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + 360) % 90
    if (Math.round(ang / 6) % 15 !== best) continue
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    s += Math.sin((ang * 4 * Math.PI) / 180) * l
    t += Math.cos((ang * 4 * Math.PI) / 180) * l
  }
  const th = Math.atan2(s, t) / 4
  const [co, si] = [Math.cos(th), Math.sin(th)]
  const q = r.map(([x, y]): P => [x * co + y * si, -x * si + y * co])
  const [x0, y0, x1, y1] = bounds(q)
  const back = (ax: number, ay: number, bx: number, by: number): Wing => {
    const [mx, my] = [(ax + bx) / 2, (ay + by) / 2]
    const [w, h] = [bx - ax, by - ay]
    return { c: [mx * co - my * si, mx * si + my * co], u: w >= h ? [co, si] : [-si, co], l: Math.max(w, h), w: Math.min(w, h) }
  }
  const open = yards.filter((y) => Math.abs(area(y)) > Math.abs(area(r)) * 0.06).map((y) => y.map(([a, b]): P => [a * co + b * si, -a * si + b * co]))
  const size = Math.abs(area(r)) - open.reduce((n, y) => n + Math.abs(area(y)), 0)
  const full = open.length ? 0 : size / ((x1 - x0) * (y1 - y0))
  if (full > 0.8) return [back(x0, y0, x1, y1)]
  // 격자로 나눠 가장 큰 네모부터 떼어 낸다
  const N = 14
  const [dx, dy] = [(x1 - x0) / N, (y1 - y0) / N]
  const cell = Array.from({ length: N }, (_, j) => Array.from({ length: N }, (_, i) => {
    const [x, y] = [x0 + (i + 0.5) * dx, y0 + (j + 0.5) * dy]
    return inside(x, y, q) && !open.some((o) => inside(x, y, o))
  }))
  const out: Wing[] = []
  for (let k = 0; k < (open.length ? 6 : 4); k++) {
    let top = [0, 0, 0, 0, 0]
    for (let j0 = 0; j0 < N; j0++) for (let i0 = 0; i0 < N; i0++) {
      let lim = N
      for (let j1 = j0; j1 < N && cell[j1][i0]; j1++) {
        let i1 = i0
        while (i1 < lim && cell[j1][i1]) i1++
        lim = i1
        const a = (lim - i0) * dx * (j1 - j0 + 1) * dy
        if (a > top[0]) top = [a, i0, j0, lim, j1 + 1]
      }
    }
    const [a, i0, j0, i1, j1] = top
    if (!a || (out.length && (a < size * (open.length ? 0.07 : 0.12) || Math.min((i1 - i0) * dx, (j1 - j0) * dy) < 0.45))) break
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) cell[j][i] = false
    out.push(back(x0 + i0 * dx, y0 + j0 * dy, x0 + i1 * dx, y0 + j1 * dy))
  }
  return out
}

/** 물가에서 떨어진 거리. n x n 칸, 땅이면 0 */
export function distance(land: Uint8Array, n: number): Float32Array {
  const INF = 1e9
  const f = new Float32Array(n * n)
  for (let i = 0; i < f.length; i++) f[i] = land[i] ? 0 : INF
  const run = (at: (k: number) => number) => {
    const v = new Int32Array(n)
    const z = new Float64Array(n + 1)
    const g = new Float64Array(n)
    for (let k = 0; k < n; k++) g[k] = f[at(k)]
    let k = 0
    v[0] = 0; z[0] = -INF; z[1] = INF
    for (let q = 1; q < n; q++) {
      let s = 0
      do { s = (g[q] + q * q - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]) } while (s <= z[k] && --k > -1)
      k++
      v[k] = q; z[k] = s; z[k + 1] = INF
    }
    k = 0
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++
      f[at(q)] = (q - v[k]) ** 2 + g[v[k]]
    }
  }
  for (let x = 0; x < n; x++) run((k) => k * n + x)
  for (let y = 0; y < n; y++) run((k) => y * n + k)
  return f.map(Math.sqrt)
}

/** 값이 0 보다 큰 곳을 다각형으로. at(i, j) 는 격자점 값, 판 가장자리는 반듯하게 닫는다 */
export function contour(val: Float32Array, n: number, half: number): Poly[] {
  const m = n + 2
  const at = (i: number, j: number) => (i < 1 || j < 1 || i > n || j > n ? -1e-4 : val[(j - 1) * n + i - 1])
  const pos = (i: number) => (Math.min(Math.max(i - 1, 0), n - 1) / (n - 1)) * 2 * half - half
  const next = new Map<number, [number, P]>()
  // 변 번호: 가로변은 짝수, 세로변은 홀수
  const cut = (i: number, j: number, v: boolean): [number, P] => {
    const [a, b] = [at(i, j), v ? at(i, j + 1) : at(i + 1, j)]
    const t = a / (a - b)
    return [(j * m + i) * 2 + (v ? 1 : 0), v ? [pos(i), pos(j) + (pos(j + 1) - pos(j)) * t] : [pos(i) + (pos(i + 1) - pos(i)) * t, pos(j)]]
  }
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) {
    const k = (at(i, j) > 0 ? 1 : 0) | (at(i + 1, j) > 0 ? 2 : 0) | (at(i + 1, j + 1) > 0 ? 4 : 0) | (at(i, j + 1) > 0 ? 8 : 0)
    if (!k || k === 15) continue
    const [B, R, T, L] = [() => cut(i, j, false), () => cut(i + 1, j, true), () => cut(i, j + 1, false), () => cut(i, j, true)]
    const seg = (a: [number, P], b: [number, P]) => next.set(a[0], [b[0], a[1]])
    // 안쪽을 왼쪽에 두고 돈다
    if (k === 1 || k === 5) seg(B(), L())
    if (k === 4 || k === 5) seg(T(), R())
    if (k === 2 || k === 10) seg(R(), B())
    if (k === 8 || k === 10) seg(L(), T())
    if (k === 3) seg(R(), L())
    if (k === 6) seg(T(), B())
    if (k === 12) seg(L(), R())
    if (k === 9) seg(B(), T())
    if (k === 7) seg(T(), L())
    if (k === 14) seg(L(), B())
    if (k === 13) seg(B(), R())
    if (k === 11) seg(R(), T())
  }
  const rings: Ring[] = []
  while (next.size) {
    const first = next.keys().next().value!
    const r: Ring = []
    for (let k = first; ; ) {
      const e = next.get(k)
      if (!e) break
      next.delete(k)
      const p = r.at(-1)
      if (!p || Math.hypot(p[0] - e[1][0], p[1] - e[1][1]) > 1e-3) r.push(e[1])
      k = e[0]
    }
    if (r.length > 2 && Math.abs(area(r)) > 1.5) rings.push(simplify(r))
  }
  const outer = rings.filter((r) => area(r) > 0).map((r): Poly => [r]).sort((a, b) => area(a[0]) - area(b[0]))
  for (const h of rings) if (area(h) < 0) outer.find((p) => inside(h[0][0], h[0][1], p[0]))?.push(h)
  return outer
}

/** 거의 곧은 점을 뺀다 */
function simplify(r: Ring): Ring {
  const out: Ring = []
  for (let i = 0; i < r.length; i++) {
    const [a, b, c] = [out.at(-1) ?? r[r.length - 1], r[i], r[(i + 1) % r.length]]
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1
    if (Math.abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / l > 0.02) out.push(b)
  }
  return out.length > 2 ? out : r
}
