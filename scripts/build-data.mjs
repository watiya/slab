// OpenStreetMap 원본(data/raw)을 동네 모형 자료(public/data)로. 좌표는 동네 가운데가 0, 동쪽 +x, 북쪽 +y, 10cm 단위 정수
import { readFileSync, writeFileSync } from 'node:fs'
import pc from 'polygon-clipping'

const TOWNS = [
  { id: 'bukchon', name: '북촌', lat: 37.5815, lon: 126.9845, half: 450 },
  { id: 'yeouido', name: '여의도', lat: 37.5272, lon: 126.9318, half: 650 },
  { id: 'marine', name: '마린시티', lat: 35.1565, lon: 129.144, half: 600 },
]
const WIDTH = { motorway: 24, trunk: 22, primary: 20, secondary: 16, tertiary: 11, residential: 6, living_street: 5, unclassified: 6, service: 4, pedestrian: 6, footway: 2, path: 1.6, steps: 2, cycleway: 2.4, motorway_link: 8, trunk_link: 8, primary_link: 8, secondary_link: 7, tertiary_link: 6 }
const GREEN = { grass: 'grass', greenery: 'grass', grassland: 'grass', garden: 'grass', park: 'park', wood: 'wood', forest: 'wood', shrubbery: 'wood', pitch: 'pitch', track: 'pitch', playground: 'pitch', sand: 'sand', beach: 'sand' }

const num = (s) => (s === undefined ? NaN : parseFloat(String(s).split(';')[0]))
const area = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0) / 2)
const mid = (r) => { const n = r.length; return [r.reduce((s, p) => s + p[0], 0) / n, r.reduce((s, p) => s + p[1], 0) / n] }
const inside = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = [r[i], r[j]]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c } return c }
const rand = (id, k = 0) => { const x = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x) }

/** 끊어진 줄을 끝점끼리 이어 붙인다 */
function join(lines) {
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05
  const rest = lines.map((l) => [...l])
  const out = []
  while (rest.length) {
    const cur = rest.pop()
    for (let hit = true; hit && !same(cur[0], cur.at(-1)); ) {
      hit = false
      for (let i = 0; i < rest.length; i++) {
        const l = rest[i]
        if (same(l[0], cur.at(-1))) cur.push(...l.slice(1))
        else if (same(l.at(-1), cur[0])) cur.unshift(...l.slice(0, -1))
        else continue
        rest.splice(i, 1)
        hit = true
        break
      }
    }
    out.push(cur)
  }
  return out
}

/** 네모 밖을 잘라 낸 줄 조각들 */
function clipLine(l, h) {
  const out = []
  let cur = null
  for (let i = 1; i < l.length; i++) {
    const [a, b] = [l[i - 1], l[i]]
    const d = [b[0] - a[0], b[1] - a[1]]
    let [t0, t1] = [0, 1]
    for (const [p, q] of [[-d[0], a[0] + h], [d[0], h - a[0]], [-d[1], a[1] + h], [d[1], h - a[1]]]) {
      if (p === 0) { if (q < 0) t1 = -1 }
      else if (p < 0) t0 = Math.max(t0, q / p)
      else t1 = Math.min(t1, q / p)
    }
    if (t0 >= t1) { cur = null; continue }
    const at = (t) => [a[0] + d[0] * t, a[1] + d[1] * t]
    if (!cur || t0 > 0) out.push((cur = [at(t0)]))
    cur.push(at(t1))
    if (t1 < 1) cur = null
  }
  return out
}

/** 해안선(왼쪽이 땅)으로 바다 다각형을 만든다. 네모 가장자리는 시계 방향으로 돌아 닫는다 */
function sea(coast, h) {
  const rings = join(coast)
  const s = (p) => { // 가장자리를 시계 방향으로 잰 자리(0~4), 왼쪽 위에서 시작
    const [x, y] = [p[0] / h, p[1] / h]
    const e = 1e-6
    if (y > 1 - e) return (x + 1) / 2
    if (x > 1 - e) return 1 + (1 - y) / 2
    if (y < -1 + e) return 2 + (1 - x) / 2
    return 3 + (y + 1) / 2
  }
  const corner = [[-h, h], [h, h], [h, -h], [-h, -h]]
  const pieces = rings.flatMap((r) => clipLine(r, h)).filter((p) => p.length > 1)
  const open = pieces.filter((p) => Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) > 0.05)
  const islands = pieces.filter((p) => !open.includes(p))
  const polys = []
  const used = new Set()
  for (const start of open) {
    if (used.has(start)) continue
    const ring = []
    let cur = start
    do {
      used.add(cur)
      ring.push(...cur)
      const from = s(cur.at(-1))
      const next = open.map((p) => [(s(p[0]) - from + 4) % 4, p]).sort((a, b) => a[0] - b[0])[0]
      for (let c = Math.floor(from) + 1; c < from + next[0]; c++) ring.push(corner[c % 4])
      cur = next[1]
    } while (!used.has(cur))
    polys.push([ring])
  }
  return islands.length && polys.length ? pc.difference(polys, ...islands.map((r) => [r])) : polys
}

for (const T of TOWNS) {
  const els = JSON.parse(readFileSync(`data/raw/${T.id}.json`, 'utf8')).elements
  const kx = 111320 * Math.cos((T.lat * Math.PI) / 180)
  const xy = (g) => [(g.lon - T.lon) * kx, (g.lat - T.lat) * 111320]
  const h = T.half
  const box = [[[-h, -h], [h, -h], [h, h], [-h, h]]]
  const line = (e) => e.geometry.filter(Boolean).map(xy)
  const polys = (e) => {
    if (e.type === 'way') { const l = line(e); return l.length > 3 ? [[l]] : [] }
    const m = (role) => join(e.members.filter((x) => x.geometry && (x.role || 'outer') === role).map(line)).filter((r) => r.length > 3)
    const outer = m('outer').map((r) => [r])
    const inner = m('inner').map((r) => [r])
    return !outer.length ? [] : inner.length ? pc.difference(outer, ...inner) : outer
  }
  const q = (n) => Math.round(n * 10)
  const ring = (r) => {
    const out = r.map((p) => [q(p[0]), q(p[1])]).filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1])
    if (out.length > 1 && out[0][0] === out.at(-1)[0] && out[0][1] === out.at(-1)[1]) out.pop()
    return out.flat()
  }
  const rings = (mp) => mp.map((p) => p.map(ring)).filter((p) => p[0].length >= 6)
  const cut = (mp) => { try { return mp.length ? pc.intersection(mp, box) : [] } catch { return [] } }

  const parts = els.filter((e) => e.tags?.['building:part'] && e.geometry).map((e) => ({ e, r: line(e) }))
  const buildings = []
  let guessed = 0
  for (const e of els) {
    const t = e.tags ?? {}
    const part = !!t['building:part']
    const kind = part ? t['building:part'] : t.building
    if (!kind || kind === 'no' || t.location === 'underground' || num(t.layer) < 0) continue
    for (const p of polys(e)) {
      const [cx, cy] = mid(p[0])
      if (p[0].some(([x, y]) => Math.abs(x) > h || Math.abs(y) > h) || Math.abs(cx) > h) continue // 판 밖으로 나가는 건물은 뺀다
      const a = area(p[0])
      if (a < 6) continue
      // 부분으로 나눠 그린 건물은 부분만 쓴다
      if (!part && parts.filter((x) => inside(mid(x.r), p[0])).reduce((s, x) => s + area(x.r), 0) > a * 0.5) continue
      let height = num(t.height)
      if (!(height > 0)) height = num(t['building:levels']) * 3.3
      if (!(height > 0)) {
        guessed++
        const r = rand(e.id)
        height = kind === 'roof' ? 4 : a < 180 ? 4 + r * 1.6 : kind === 'house' || kind === 'detached' ? 5 + r * 2 : 6.6 + Math.floor(r * 3) * 3.3
      }
      const min = num(t.min_height) || num(t['building:min_level']) * 3.3 || 0
      // 북촌의 작은 집은 기와 맞배지붕으로. 자료에 지붕 모양이 있으면 그것을 따른다
      const shape = t['roof:shape'] ?? (T.id === 'bukchon' && height < 7 && a < 260 && kind !== 'roof' ? 'gabled' : 'flat')
      const roof = shape === 'flat' || shape === 'skillion' ? 0 : 1
      buildings.push([q(height), q(min), roof, kind, ...rings([p]), ...(t.name ? [t.name] : [])])
    }
  }

  const green = []
  const water = []
  const roads = []
  const plaza = []
  const trees = []
  const walls = []
  const piers = []
  for (const e of els) {
    const t = e.tags ?? {}
    if (e.type === 'node') { if (t.natural === 'tree') { const p = xy(e); if (Math.max(...p.map(Math.abs)) < h - 2) trees.push(p.map(q)) } continue }
    if (t.natural === 'tree_row') {
      for (const l of clipLine(line(e), h - 2)) for (let i = 1; i < l.length; i++) {
        const n = Math.max(1, Math.round(Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]) / 8))
        for (let k = 0; k < n; k++) trees.push([0, 1].map((c) => q(l[i - 1][c] + ((l[i][c] - l[i - 1][c]) * k) / n)))
      }
      continue
    }
    const g = GREEN[t.natural] ?? GREEN[t.landuse] ?? GREEN[t.leisure]
    if (t.natural === 'water' && t.location !== 'underground') water.push(...cut(polys(e)))
    else if (g) for (const p of rings(cut(polys(e)))) green.push([g, p])
    if (t.highway && WIDTH[t.highway] && t.tunnel !== 'yes' && !(num(t.layer) < 0) && t.indoor !== 'yes') {
      if (t.area === 'yes') plaza.push(...rings(cut(polys(e))))
      else {
        const w = num(t.width) || (num(t.lanes) ? num(t.lanes) * 3.2 : WIDTH[t.highway])
        for (const l of clipLine(line(e), h)) roads.push([q(w), t.bridge && t.bridge !== 'no' ? 1 : 0, t.highway, l.flatMap((p) => p.map(q))])
      }
    }
    if (t.barrier === 'city_wall') for (const l of clipLine(line(e), h)) walls.push(l.flatMap((p) => p.map(q)))
    if (t.man_made === 'pier') {
      const l = line(e)
      if (l.length > 3 && Math.hypot(l[0][0] - l.at(-1)[0], l[0][1] - l.at(-1)[1]) < 0.05) piers.push(...rings(cut([[l]])).map((p) => p[0]))
      else for (const c of clipLine(l, h)) piers.push({ w: q(num(t.width) || 2.5), l: c.flatMap((p) => p.map(q)) })
    }
  }
  const coast = els.filter((e) => e.tags?.natural === 'coastline').map(line)
  if (coast.length) water.push(...sea(coast, h))
  const wet = water.length ? rings(pc.union(water)) : []
  const out = { id: T.id, name: T.name, half: h * 10, buildings, water: wet, green, plaza, roads, trees, walls, piers }
  writeFileSync(`public/data/${T.id}.json`, JSON.stringify(out))
  console.log(T.name, `건물 ${buildings.length}(높이 어림 ${guessed}) 물 ${wet.length} 풀 ${green.length} 길 ${roads.length} 나무 ${trees.length} 담 ${walls.length} 잔교 ${piers.length}`, (JSON.stringify(out).length / 1024).toFixed(0) + 'KB')
}
