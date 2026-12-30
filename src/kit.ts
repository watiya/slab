// 동네 한가운데를 한 축척으로 줄인 오려 붙이기 키트. 바닥판 한 장과 건물 도면 몇 장을 SVG 로 낸다. 길이는 mm (시험판)
import pc from 'polygon-clipping'
import { area, bounds, hull, inside, unit, type P, type Ring } from './geo'

type Flat = number[]
type Raw = {
  half: number; buildings: (number | string | Flat[])[][]; water: Flat[][]; green: [string, Flat[]][]
  roads: [number, number, string, Flat][]; trees: [number, number][]
}
/** 세울 건물. i 는 자료의 차례 */
export type Pick = {
  i: number; name: string; wall: string; roof: string
  /** 뾰족하게 갈라진 건물의 오목한 곳을 메워 기둥으로 */
  blunt?: boolean
  /** 둥근 갈래를 이만큼(mm) 살찌우고, 접지 않고 말아서 세운다 */
  curl?: number
}
export type Part = {
  no: number; name: string; roof: string; wall: string
  /** 바닥판에 놓이는 둘레(모형 단위) */
  ring: Ring
  walls: number[]; h: number
  /** 꼭짓점마다 접는지. 말아 세우는 건물은 골만 접는다 */
  folds: boolean[]; curl: boolean
  /** 벽 띠와 지붕을 담는 네모 */
  w: number; tall: number
  lid: Ring
}
export type Sheet = {
  w: number; h: number; svg: string; parts: number[]
  /** 조각이 끝나는 오른쪽 끝(mm). 그 옆은 비어 있다 */
  right?: number
}

const TAB = 5
const EDGE = 4.5 // 손으로 접을 수 있는 가장 짧은 변
const MOST = 9
const M = 8 // 가정용 프린터가 못 찍는 가장자리까지 넉넉히
const INK = '#2b2f36'

/** 꺾임을 손으로 접을 만큼만 남긴다 */
export function simple(ring: Ring, k: number): Ring {
  const r = [...ring]
  const len = (i: number) => { const [a, b] = [r[i], r[(i + 1) % r.length]]; return Math.hypot(b[0] - a[0], b[1] - a[1]) * k }
  const off = (i: number) => {
    const [p, a, b] = [r[i], r.at(i - 1)!, r[(i + 1) % r.length]]
    return (Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1)) * k
  }
  while (r.length > 4) {
    const all = r.map((_, i) => i)
    const tight = all.filter((i) => len(i) < EDGE || len((i + r.length - 1) % r.length) < EDGE)
    const least = (list: number[]) => list.reduce((a, b) => (off(b) < off(a) ? b : a))
    const k0 = least(all)
    if (off(k0) < 0.8 || r.length > MOST) r.splice(k0, 1)
    else if (tight.length) r.splice(least(tight), 1)
    else break
  }
  return area(r) < 0 ? r.reverse() : r
}

/** 둘레를 d 만큼 둥글게 부풀린다 */
function swell(ring: Ring, d: number): Ring {
  const near = Array.from({ length: 32 }, (_, i): P => [Math.cos((i * Math.PI) / 16) * d, Math.sin((i * Math.PI) / 16) * d])
  const bits = ring.map((a, i) => { const b = ring[(i + 1) % ring.length]; return [hull([a, b].flatMap(([x, y]) => near.map(([u, v]): P => [x + u, y + v])))] })
  const out = (pc.union([ring], ...bits) as unknown as Ring[][]).map((p) => p[0]).reduce((a, b) => (Math.abs(area(b)) > Math.abs(area(a)) ? b : a)).slice(0, -1)
  return area(out) < 0 ? out.reverse() : out
}
/** 꺾이는 각. 오목하면 음수 */
const bend = (r: Ring, i: number) => {
  const [a, p, b] = [r.at(i - 1)!, r[i], r[(i + 1) % r.length]]
  const [u, v] = [unit(a, p), unit(p, b)]
  return Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])
}
/** 말아 세울 둘레. 골마다 꼭짓점 하나만 남기고 볼록한 곳은 촘촘히 둔다 */
function rolled(full: Ring, d: number, k: number): Ring {
  let r = swell(full, d / k)
  for (;;) {
    // 이어진 오목한 꼭짓점 가운데 덜 꺾인 것을 지운다
    const i = r.findIndex((_, j) => bend(r, j) < -0.02 && [j - 1, j + 1].some((m) => { const o = (m + r.length) % r.length; return bend(r, o) < -0.02 && bend(r, o) <= bend(r, j) }))
    if (i < 0) break
    r = r.filter((_, j) => j !== i)
  }
  // 거의 곧은 자리의 군더더기
  return r.filter((_, i) => Math.abs(bend(r, i)) > 0.03)
}

const n2 = (v: number) => String(Math.round(v * 100) / 100)
const line = (r: Ring, close = true) => `M${r.map(([x, y]) => `${n2(x)} ${n2(y)}`).join('L')}${close ? 'Z' : ''}`
const text = (x: number, y: number, size: number, s: string, more = '') => `<text x="${n2(x)}" y="${n2(y)}" font-size="${size}" ${more}>${s}</text>`
const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}" font-family="Slab Sans" fill="#101216">${body}</svg>`

/** 둘레의 가운데쯤. 오목한 건물은 안쪽 점을 찾는다 */
function heart(r: Ring): P {
  const [x0, y0, x1, y1] = bounds(r)
  let [best, far]: [P, number] = [[(x0 + x1) / 2, (y0 + y1) / 2], -1]
  for (let i = 1; i < 24; i++) for (let j = 1; j < 24; j++) {
    const p: P = [x0 + ((x1 - x0) * i) / 24, y0 + ((y1 - y0) * j) / 24]
    if (!inside(...p, r)) continue
    const d = Math.min(...r.map((a, k) => {
      const b = r[(k + 1) % r.length]
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)))
      return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t)
    }))
    if (d > far) [best, far] = [p, d]
  }
  return best
}

export function parts(raw: Raw, picks: Pick[], k: number): Part[] {
  const S = 100 / raw.half
  return picks.map((q, n) => {
    const b = raw.buildings[q.i]
    const f = (b[4] as Flat[])[0]
    const full: Ring = []
    for (let i = 0; i < f.length; i += 2) full.push([f[i] * S, f[i + 1] * S])
    let ring = q.curl ? rolled(full, q.curl, k) : simple(q.blunt ? hull(full) : full, k)
    const len = (r: Ring) => r.map((a, i) => { const c = r[(i + 1) % r.length]; return Math.hypot(c[0] - a[0], c[1] - a[1]) * k })
    // 가장 긴 벽에서 시작한다. 이음매가 긴 변 끝에 와서 붙이기 쉽다
    // 말아 세우는 건물은 골에서 시작한다
    const at = q.curl ? ring.reduce((a, _, i) => (bend(ring, i) < bend(ring, a) ? i : a), 0) : len(ring).indexOf(Math.max(...len(ring)))
    ring = [...ring.slice(at), ...ring.slice(0, at)]
    const walls = len(ring)
    const [ux, uy] = unit(ring[0], ring[1])
    const turned = ring.map(([x, y]): P => [(x * ux + y * uy) * k, (x * uy - y * ux) * k])
    const [x0, y0] = bounds(turned)
    const h = (b[0] as number) * S * k
    return { no: n + 1, name: q.name, roof: q.roof, wall: q.wall, ring, walls, h, curl: !!q.curl, folds: ring.map((_, i) => !q.curl || bend(ring, i) < -0.35), w: walls.reduce((a, v) => a + v, 0) + TAB, tall: h + TAB * 2, lid: turned.map(([x, y]): P => [x - x0, y - y0]) }
  })
}

/** 오목한 모서리. 그 벽 시작에서 안으로 접는다 */
const dent = (r: Ring, i: number) => { const [a, p, b] = [r.at(i - 1)!, r[i], r[(i + 1) % r.length]]; return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) < 0 }

const fold = (a: P, b: P, valley = false) => `<path d="${line([a, b], false)}" stroke="#fff" stroke-width="0.6"/><path d="${line([a, b], false)}" stroke="${valley ? '#d2452c' : INK}" stroke-width="0.3" stroke-dasharray="${valley ? '3 1 0.5 1' : '1.6 1.2'}"/>`

/** 벽 띠. x, y 는 띠를 담은 네모의 왼쪽 위 */
function strip(p: Part, x: number, y: number) {
  const [top, foot] = [y + TAB, y + TAB + p.h]
  let [tabs, faces, folds, glass] = ['', '', '', '']
  let l = x
  const tab = (a: P, b: P, c: P, d: P) => { tabs += `<path d="${line([a, b, c, d])}" fill="#fff" stroke="${INK}" stroke-width="0.25"/>` }
  // 접는 자리에서 접는 자리까지가 벽 한 면
  const spans: { i: number; w: number }[] = []
  p.walls.forEach((w, i) => { if (!i || p.folds[i]) spans.push({ i, w }); else spans.at(-1)!.w += w })
  for (const { i, w } of spans) {
    const r = l + w
    // 말아 세우는 벽은 날개를 잘게 나눠야 둥글게 접힌다
    const n = p.curl ? Math.max(1, Math.round(w / 4.2)) : 1
    for (let j = 0; j < n; j++) {
      const [a, b] = [l + (w * j) / n, l + (w * (j + 1)) / n]
      const s = Math.min(TAB * 0.8, (b - a) * (p.curl ? 0.26 : 0.32))
      tab([a, top], [a + s, top - TAB], [b - s, top - TAB], [b, top])
      tab([a, foot], [a + s, foot + TAB], [b - s, foot + TAB], [b, foot])
    }
    faces += `<path d="${line([[l, top], [r, top], [r, foot], [l, foot]])}" fill="${p.wall}" stroke="${INK}" stroke-width="0.25"/>`
    folds += fold([l, top], [r, top]) + fold([l, foot], [r, foot])
    if (i) folds += fold([l, top], [l, foot], dent(p.ring, i))
    // 층마다 이어진 유리 띠
    const step = 2.9
    const rows = Math.floor((p.h - 2.4) / step)
    for (let j = 0; j < rows; j++) glass += `<rect x="${n2(l + 0.9)}" y="${n2(top + (p.h - rows * step) / 2 + j * step + 0.6)}" width="${n2(w - 1.8)}" height="1.6"/>`
    l = r
  }
  const s = Math.min(TAB, p.h * 0.3)
  tab([l, top], [l + TAB, top + s], [l + TAB, foot - s], [l, foot])
  folds += fold([l, top], [l, foot], dent(p.ring, 0))
  return `${tabs}${faces}<g fill="#365c78" fill-opacity="0.45">${glass}</g>${folds}`
}

const badge = (x: number, y: number, no: number, r = 2.7) => `<circle cx="${n2(x)}" cy="${n2(y)}" r="${r}" fill="#101216"/>${text(x, y + r * 0.42, r * 1.25, String(no), 'fill="#fff" font-weight="700" text-anchor="middle"')}`

/** 건물 도면을 A4 여러 장에 나눠 놓는다 */
export function sheets(all: Part[], town: string, credit: string): Sheet[] {
  const [W, H, TOP, FOOT, GAP] = [210, 297, 35, 12, 4]
  type Block = { w: number; h: number; draw: (x: number, y: number) => string; no: number }
  const label = 5
  const upright = all.flatMap((p): Block[] => {
    const [, , lw, lh] = bounds(p.lid)
    return [
      { w: p.w, h: label + p.tall, no: p.no, draw: (x, y) => badge(x + 2.7, y + 1.4, p.no) + text(x + 7, y + 2.7, 3.6, p.name, 'font-weight="650"') + (p.curl ? text(x + p.w - TAB, y + 2.7, 3, '점선 사이는 연필에 감아 둥글게 말아요', 'text-anchor="end"') : '') + strip(p, x, y + label) },
      { w: lw, h: lh, no: p.no, draw: (x, y) => {
        const lid = p.lid.map(([a, b]): P => [a + x, b + y])
        return `<path d="${line(lid)}" fill="${p.roof}" stroke="${INK}" stroke-width="0.25"/>` + badge(...heart(lid), p.no, 2.2)
      } },
    ]
  })
  /** 옆으로 눕힌 조각 */
  const lay = (b: Block): Block => ({ ...b, w: b.h, h: b.w, draw: (x, y) => `<g transform="translate(${n2(x)} ${n2(y + b.w)}) rotate(-90)">${b.draw(0, 0)}</g>` })
  // 큰 것부터 빈 네모에 넣고, 남은 자리를 오른쪽과 아래로 쪼갠다. 앞 쪽의 빈자리를 먼저 쓴다
  type Hole = { x: number; y: number; w: number; h: number }
  type Page = { holes: Hole[]; slots: (Block & { x: number; y: number })[] }
  const pack = (blocks: Block[]) => {
    const pages: Page[] = []
    for (const b of blocks) {
      const fits = (o: Hole) => b.w <= o.w + 0.01 && b.h <= o.h + 0.01
      let g = pages.find((q) => q.holes.some(fits))
      if (!g) pages.push((g = { holes: [{ x: M, y: TOP, w: W - M * 2, h: H - FOOT - TOP }], slots: [] }))
      const o = g.holes.filter(fits).reduce((a, c) => (c.w - b.w < a.w - b.w ? c : a))
      g.slots.push({ ...b, x: o.x, y: o.y })
      g.holes.splice(g.holes.indexOf(o), 1,
        { x: o.x + b.w + GAP, y: o.y, w: o.w - b.w - GAP, h: b.h },
        { x: o.x, y: o.y + b.h + GAP, w: o.w, h: o.h - b.h - GAP })
    }
    return pages
  }
  // 벽 띠마다 세울지 눕힐지를 바꿔 가며 가장 적은 장수를 고른다. 같으면 마지막 장이 빈 쪽
  let pages: Page[] = []
  const cost = (p: Page[]) => p.length * 1000 + p.at(-1)!.slots.reduce((a, b) => a + (b.w * b.h) / 1000, 0)
  for (let bits = 0; bits < 2 ** Math.min(all.length, 10); bits++) {
    const blocks = upright.map((b, i) => (i % 2 === 0 && (bits >> (i / 2)) & 1 ? lay(b) : b))
    for (const order of [(b: Block) => b.h, (b: Block) => b.w, (b: Block) => b.w * b.h]) {
      const p = pack([...blocks].sort((a, b) => order(b) - order(a)))
      if (!pages.length || cost(p) < cost(pages)) pages = p
    }
  }
  return pages.map((g, i) => ({
    w: W, h: H, parts: [...new Set(g.slots.map((s) => s.no))], right: Math.max(...g.slots.map((s) => s.x + s.w)),
    svg: svg(W, H, [
      text(M, 16, 7, `${town} 건물 도면 ${i + 1}/${pages.length}`, 'font-weight="750" letter-spacing="-0.1"'),
      text(M, 23, 3.5, '실선을 따라 오려요. 검은 점선은 그림 뒤쪽으로 접고, 빨간 점선만 그림 쪽으로 접어요.'),
      text(M, 28, 3.5, '옆 날개에 풀을 칠해 벽을 한 바퀴 잇고, 위쪽 날개에 풀을 칠해 지붕을 얹어요.'),
      ...g.slots.map((s) => s.draw(s.x, s.y)),
      text(M, H - 6, 2.9, credit),
    ].join('')),
  }))
}

/** 다 만들었을 때의 모습. 바닥판을 눕히고 건물을 비스듬히 세워 본다 */
export function preview(b: Sheet, all: Part[], c: P, k: number): Sheet {
  const [a, tilt] = [-0.42, 0.55]
  const [cos, sin] = [Math.cos(a), Math.sin(a)]
  const mid: P = [297 / 2, M + (210 - M - 26) / 2]
  // 바닥판 종이 위의 점을 화면으로
  const see = (x: number, y: number, z = 0): P => [180 + (x - mid[0]) * cos - (y - mid[1]) * sin, 205 + ((x - mid[0]) * sin + (y - mid[1]) * cos) * tilt - z * Math.sqrt(1 - tilt * tilt)]
  const at = ([x, y]: P): P => [mid[0] + (x - c[0]) * k, mid[1] - (y - c[1]) * k]
  const [o, u, v] = [see(0, 0), see(1, 0), see(0, 1)]
  const m = [u[0] - o[0], u[1] - o[1], v[0] - o[0], v[1] - o[1], ...o].join(' ')
  const front = (p: Part) => Math.max(...p.ring.map((q) => see(...at(q))[1]))
  const body = [...all].sort((p, q) => front(p) - front(q)).map((p) => {
    const r = p.ring.map(at)
    const walls = r.map((q, i) => ({ q, n: r[(i + 1) % r.length] }))
      .filter(({ q, n }) => see(...q)[0] < see(...n)[0]) // 보는 쪽을 향한 벽만
      .sort((e, f) => see(...e.q)[1] + see(...e.n)[1] - see(...f.q)[1] - see(...f.n)[1])
    return walls.map(({ q, n }) => {
      const dir = (see(...n)[1] - see(...q)[1]) / Math.hypot(n[0] - q[0], n[1] - q[1])
      const face = (z0: number, z1: number) => line([see(...q, z0), see(...n, z0), see(...n, z1), see(...q, z1)])
      let bands = ''
      for (let z = 1.4; z + 1.6 < p.h; z += 2.9) bands += `<path d="${face(z, z + 1.6)}" fill="#365c78" fill-opacity="0.45"/>`
      return `<path d="${face(0, p.h)}" fill="${p.wall}"/>${bands}<path d="${face(0, p.h)}" fill="#1d2f3d" fill-opacity="${n2(0.12 + dir * 0.3 > 0 ? 0.12 + dir * 0.3 : 0)}" stroke="${INK}" stroke-width="${p.curl ? 0.06 : 0.25}"/>`
    }).join('') + `<path d="${line(r.map((q) => see(...q, p.h)))}" fill="${p.roof}" stroke="${INK}" stroke-width="0.25"/>`
  }).join('')
  return { w: 360, h: 320, parts: [], svg: svg(360, 320, `<rect width="360" height="320" fill="#f6cf78"/><g transform="matrix(${m})"><rect width="297" height="210" fill="#fff"/>${b.svg.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>${body}`) }
}

/** 마지막 도면의 빈 오른쪽에 완성 모습과 준비물, 순서를 넣는다 */
export function guide(last: Sheet, done: Sheet, lines: { need: string[]; steps: string[] }): Sheet {
  const x = (last.right ?? last.w) + 7
  const w = last.w - M - x
  if (w < 80) throw new Error(`안내를 넣을 자리가 ${w.toFixed(0)}mm 뿐이에요`)
  // 완성 모습은 위아래 빈 바탕을 잘라 쓴다
  const [top, tall] = [50, 255]
  const h = (w * tall) / done.w
  const pic = done.svg.replace(/^<svg[^>]*>/, `<svg x="${n2(x)}" y="40" width="${n2(w)}" height="${n2(h)}" viewBox="0 ${top} ${done.w} ${tall}">`)
  let y = 40 + h + 10
  const part = (title: string, rows: string[]) => {
    const out = text(x, y, 4.4, title, 'font-weight="700"') + rows.map((s, i) => text(x, y + 6.5 + i * 5.4, 3.3, s)).join('')
    y += 6.5 + rows.length * 5.4 + 6
    return out
  }
  const body = text(x, 37.5, 4.4, '완성 모습', 'font-weight="700"') + pic + part('준비물', lines.need) + part('만드는 순서', lines.steps)
  return { ...last, svg: last.svg.replace(/<\/svg>$/, body + '</svg>') }
}

/** 가로로 놓은 A4 바닥판. c 는 가운데에 올 자리(모형 단위) */
export function board(raw: Raw, all: Part[], picks: Pick[], c: P, k: number, town: string, col: { land: string; road: string; water: string }, credit: string): Sheet {
  const [W, H, FOOT] = [297, 210, 26]
  const S = 100 / raw.half
  const box = [M, M, W - M * 2, H - M - FOOT]
  const mid: P = [box[0] + box[2] / 2, box[1] + box[3] / 2]
  const at = ([x, y]: P): P => [mid[0] + (x - c[0]) * k, mid[1] - (y - c[1]) * k]
  const ring = (f: Flat): Ring => { const r: Ring = []; for (let i = 0; i < f.length; i += 2) r.push(at([f[i] * S, f[i + 1] * S])); return r }
  const poly = (p: Flat[]) => p.map((f) => line(ring(f))).join('')
  const GREEN: Record<string, string> = { wood: '#a9cf9b', park: '#bcdcaa', grass: '#c9e3b5', sand: '#f3dfae', pitch: '#cfe2b0' }
  const used = new Set(picks.map((p) => p.i))
  const roads = [...raw.roads].sort((a, b) => a[0] - b[0])
  const ground = [
    `<rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" fill="${col.land}"/>`,
    ...raw.water.map((p) => `<path d="${poly(p)}" fill="${col.water}" fill-rule="evenodd"/>`),
    ...raw.green.map(([kind, p]) => `<path d="${poly(p)}" fill="${GREEN[kind] ?? '#c9e3b5'}" fill-rule="evenodd"/>`),
    ...roads.map(([w, , , l]) => `<path d="${line(ring(l), false)}" fill="none" stroke="${col.road}" stroke-width="${n2(Math.max(0.7, w * S * k))}" stroke-linecap="round" stroke-linejoin="round"/>`),
    ...raw.trees.map((t) => { const [x, y] = at([t[0] * S, t[1] * S]); return `<circle cx="${n2(x)}" cy="${n2(y)}" r="0.9" fill="#7fb77a"/>` }),
    // 세우지 않는 건물은 그림으로만
    ...raw.buildings.map((b, i) => (used.has(i) ? '' : `<path d="${poly(b[4] as Flat[])}" fill="#e6d3b6" stroke="#c9b08a" stroke-width="0.25" fill-rule="evenodd"/>`)),
  ].join('')
  const slots = all.map((p) => {
    const r = p.ring.map(at)
    return `<path d="${line(r)}" fill="#fff" stroke="${INK}" stroke-width="0.35"/>` + badge(...heart(r), p.no)
  }).join('')
  const y = H - FOOT
  return {
    w: W, h: H, parts: all.map((p) => p.no),
    svg: svg(W, H, `<clipPath id="b"><rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}"/></clipPath><g clip-path="url(#b)">${ground}${slots}</g>`
      + text(M, y + 9, 7, `${town} 바닥판`, 'font-weight="750" letter-spacing="-0.1"')
      + text(M + 62, y + 5.8, 3.5, '흰 자리에 번호가 같은 건물을 붙여요. 아래 날개에 풀을 칠하고 테두리에 맞춰 눌러요.')
      + text(M + 62, y + 11, 3.5, '낮은 건물부터 붙이면 손이 덜 걸려요. 두꺼운 종이에 덧붙이면 휘지 않아요.')
      + text(M, y + 18, 2.9, credit)
      + text(W - M, y + 18, 3.2, '준비물과 순서는 마지막 장에 있어요', 'text-anchor="end" font-weight="650"')
      // 인쇄 크기 확인용 자
      + `<path d="M${W - M - 50} ${y + 5}v2.5h50v-2.5" fill="none" stroke="${INK}" stroke-width="0.3"/>` + text(W - M - 25, y + 11.5, 3, '이 길이가 5cm면 바르게 인쇄됐어요', 'text-anchor="middle"')),
  }
}
