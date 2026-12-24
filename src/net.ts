// 건물 하나를 A4 한 장에 오려 붙일 수 있게 편 도안. 벽은 이어진 띠로, 지붕은 따로 한 장. 길이는 mm
import { area, bounds, unit, wings, type P, type Ring } from './geo'

/** 모형 단위의 건물 하나. rise 는 맞배지붕의 용마루 높이(평지붕이면 0), out 은 처마, tip 은 돔과 뾰족지붕의 높이 */
export type Solid = { ring: Ring; h: number; rise: number; out: number; tip?: number; wall: string; roof: string; cell: number }
export type Net = {
  /** 모형 1 이 종이 위 몇 mm 인지 */
  scale: number
  faces: { at: Ring; fill: string }[]; tabs: Ring[]; folds: [P, P][]
  windows: [number, number, number, number][]
  /** 벽 띠가 여럿일 때 이어 붙일 차례 */
  labels: { at: P; text: string }[]
  /** 오려 낼 조각 수 */
  pieces: number
}
export const PAGE = { w: 210, h: 297 }
const [SIDE, TOP, FOOT] = [11, 47, 16]
const [TAB, GAP] = [6, 5]
const MOST = 14
const W = PAGE.w - SIDE * 2
const H = PAGE.h - TOP - FOOT

/** 손으로 접을 수 있게 작은 꺾임을 지운다 */
export function plain(ring: Ring): Ring {
  const r = [...ring]
  const [x0, y0, x1, y1] = bounds(r)
  const small = Math.hypot(x1 - x0, y1 - y0) * 0.022
  while (r.length > 3) {
    // 앞뒤 꼭짓점을 이은 선에서 가장 덜 벗어난 꼭짓점
    let [k, least] = [0, Infinity]
    r.forEach((p, i) => {
      const [a, b] = [r.at(i - 1)!, r[(i + 1) % r.length]]
      const d = Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1)
      if (d < least) [k, least] = [i, d]
    })
    if (least > small && r.length <= MOST) break
    r.splice(k, 1)
  }
  return area(r) < 0 ? r.reverse() : r
}

/** 둘레 위에 높이 tip 으로 모은 고깔을 편 부채꼴. 첫 점이 꼭지다. 벽과 같은 쪽이 겉이 되게 위에서 본 차례로 편다 */
function fan(ring: Ring, tip: number): Ring {
  const [x0, y0, x1, y1] = bounds(ring)
  const c: P = [(x0 + x1) / 2, (y0 + y1) / 2]
  const slant = ring.map(([x, y]) => Math.hypot(x - c[0], y - c[1], tip))
  const out: Ring = [[0, 0], [slant[0], 0]]
  let a = 0
  ring.forEach((p, i) => {
    const j = (i + 1) % ring.length
    const w = Math.hypot(ring[j][0] - p[0], ring[j][1] - p[1])
    a += Math.acos(Math.max(-1, Math.min(1, (slant[i] ** 2 + slant[j] ** 2 - w * w) / (2 * slant[i] * slant[j]))))
    out.push([Math.cos(a) * slant[j], -Math.sin(a) * slant[j]])
  })
  // 아주 낮은 지붕은 거의 한 바퀴로 펴져 풀칠 날개를 오릴 틈이 없다. 틈이 날 만큼만 세운다
  return a > Math.PI * 1.9 ? fan(ring, tip * 1.08) : out
}

export function net(s: Solid): Net {
  let ring = plain(s.ring)
  if (s.rise) {
    const [g] = wings(s.ring)
    const [[ux, uy], l, w] = [g.u, g.l / 2, g.w / 2]
    ring = ([[-l, -w], [l, -w], [l, w], [-l, w]] as P[]).map(([a, b]): P => [g.c[0] + ux * a - uy * b, g.c[1] + uy * a + ux * b])
  }
  const walls = ring.map((a, i) => { const b = ring[(i + 1) % ring.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]) })
  const end = (i: number) => (s.rise && i % 2 ? s.rise : 0) // 맞배지붕 집은 짧은 벽 위에 세모가 붙는다

  // 지붕 조각. 평지붕은 가장 긴 변을 눕히고, 맞배지붕은 가운데를 접는 네모
  let lid: Ring
  if (s.rise) {
    const half = Math.hypot(walls[1] / 2, s.rise) * (1 + s.out / (walls[1] / 2))
    const l = walls[0] + s.out * 1.4
    lid = [[0, 0], [l, 0], [l, half * 2], [0, half * 2]]
  } else if (s.tip) lid = fan(ring, s.tip)
  else {
    const i = walls.indexOf(Math.max(...walls))
    const [ux, uy] = unit(ring[i], ring[(i + 1) % ring.length])
    lid = ring.map(([x, y]): P => [x * ux + y * uy, -(y * ux - x * uy)])
  }
  const flat = (r: Ring): Ring => { const [x, y] = bounds(r); return r.map((p): P => [p[0] - x, p[1] - y]) }
  lid = flat(lid)
  const pad = s.tip ? TAB : 0 // 고깔 옆에 붙는 풀칠 날개 자리
  const lids = [lid, flat(lid.map(([x, y]): P => [y, -x]))]

  const tall = s.h + Math.max(0, ...walls.map((_, i) => end(i)))
  /** 이 크기로 한 장에 들어가면 자리를 돌려준다 */
  const fit = (k: number) => {
    const rows: number[][] = [[]]
    let x = 0
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i] * k
      if (w + TAB > W) return null
      if (x + w + TAB > W) { rows.push([]); x = 0 }
      rows.at(-1)!.push(i); x += w
    }
    const row = tall * k + TAB + GAP
    const used = rows.length * row
    for (const r of lids) {
      const [, , w, h] = bounds(r).map((v) => v * k + pad * 2)
      if (x + TAB + GAP + w <= W && used - row + Math.max(row, h + TAB) <= H) return { rows, row, lid: r, at: [x + TAB + GAP + pad, used - row + TAB + pad] as P }
      if (w <= W && used + h <= H) return { rows, row, lid: r, at: [pad, used + pad] as P }
    }
    return null
  }
  let k = 400 / Math.max(tall, ...walls)
  let put = fit(k)
  while (!put) put = fit((k *= 0.985))

  const out: Net = { scale: k, faces: [], tabs: [], folds: [], windows: [], labels: [], pieces: put.rows.length + 1 }
  const cell = s.cell * k * Math.ceil(4.2 / (s.cell * k))
  put.rows.forEach((row, j) => {
    const foot = TOP + j * put.row + TAB + tall * k
    let x = SIDE
    row.forEach((i, n) => {
      const [w, h, e] = [walls[i] * k, s.h * k, end(i) * k]
      const [l, r, y] = [x, x + w, foot - h]
      out.faces.push({ at: e ? [[l, foot], [r, foot], [r, y], [l + w / 2, y - e], [l, y]] : [[l, foot], [r, foot], [r, y], [l, y]], fill: s.wall })
      if (n) out.folds.push([[l, y], [l, foot]])
      const edge = (a: P, b: P) => {
        const [u, v] = unit(a, b)
        const len = Math.hypot(b[0] - a[0], b[1] - a[1])
        const t = Math.min(TAB, len * 0.45)
        const slope = Math.min(t, len * 0.3)
        out.tabs.push([a, [a[0] + u * slope + v * t, a[1] + v * slope - u * t], [b[0] - u * slope + v * t, b[1] - v * slope - u * t], b])
        out.folds.push([a, b])
      }
      if (e) { edge([l, y], [l + w / 2, y - e]); edge([l + w / 2, y - e], [r, y]) } else edge([l, y], [r, y])
      const [cols, lines] = [Math.floor((w - 2.4) / cell), Math.floor((h - 2) / cell)]
      for (let a = 0; a < cols; a++) for (let b = 0; b < lines; b++) {
        out.windows.push([l + w / 2 + (a - cols / 2 + 0.24) * cell, y + h / 2 + (b - lines / 2 + 0.2) * cell, cell * 0.52, cell * 0.58])
      }
      x = r
    })
    // 다음 벽에 붙일 옆 날개
    const y = foot - s.h * k
    const t = Math.min(TAB, s.h * k * 0.3)
    out.tabs.push([[x, y], [x + TAB, y + t], [x + TAB, foot - t], [x, foot]])
    out.folds.push([[x, y], [x, foot]])
    if (put.rows.length > 1) out.labels.push({ at: [SIDE + 1.6, foot + 3.8], text: `벽 ${j + 1}` }, { at: [x + 1.7, (y + foot) / 2 + 1.2], text: String(((j + 1) % put.rows.length) + 1) })
  })
  const top = put.lid.map(([x, y]): P => [SIDE + put.at[0] + x * k, TOP + put.at[1] + y * k])
  out.faces.push({ at: top, fill: s.roof })
  // 고깔은 꼭지에서 부챗살로 접고, 마지막 변에 날개를 달아 처음 변에 붙인다
  if (s.tip) {
    const [a, b] = [top[0], top.at(-1)!]
    top.slice(2, -1).forEach((p) => out.folds.push([a, p]))
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const t = Math.min(TAB, len * 0.4)
    const [u, v] = unit(b, a)
    // 부채 바깥쪽
    const side = (top.at(-2)![0] - a[0]) * v - (top.at(-2)![1] - a[1]) * u > 0 ? -1 : 1
    const at = (p: P, f: number): P => [p[0] + u * f + v * side * t, p[1] + v * f - u * side * t]
    out.tabs.push([b, at(b, len * 0.12), at(a, -len * 0.3), a])
    out.folds.push([b, a])
  }
  // 용마루는 긴 쪽 가운데
  if (s.rise) { const m = (a: number, b: number): P => [(top[a][0] + top[b][0]) / 2, (top[a][1] + top[b][1]) / 2]; out.folds.push([m(0, 3), m(1, 2)]) }
  return out
}

export function draw(g: CanvasRenderingContext2D, n: Net, px: number, name: string, note: string) {
  const font = (weight: number, mm: number) => `${weight} ${mm}px "Slab Sans", Pretendard, "Apple SD Gothic Neo", sans-serif`
  const path = (r: Ring, close = true) => { g.beginPath(); r.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath() }
  g.setTransform(px, 0, 0, px, 0, 0)
  g.fillStyle = '#fff'; g.fillRect(0, 0, PAGE.w, PAGE.h)
  g.lineJoin = 'round'
  const ink = '#2b2f36'
  g.strokeStyle = ink; g.lineWidth = 0.3
  for (const t of n.tabs) { path(t); g.fillStyle = '#fff'; g.fill(); g.stroke() }
  for (const f of n.faces) { path(f.at); g.fillStyle = f.fill; g.fill() }
  g.fillStyle = 'rgba(54, 92, 120, 0.5)'
  for (const w of n.windows) g.fillRect(...w)
  // 겉선은 실선, 접는 선은 점선
  for (const f of n.faces) { path(f.at); g.stroke() }
  g.setLineDash([1.6, 1.2])
  for (const [a, b] of n.folds) { path([a, b], false); g.strokeStyle = '#fff'; g.lineWidth = 0.55; g.setLineDash([]); g.stroke(); g.strokeStyle = ink; g.lineWidth = 0.3; g.setLineDash([1.6, 1.2]); g.stroke() }
  g.setLineDash([])
  g.fillStyle = '#101216'; g.textBaseline = 'alphabetic'
  g.font = font(780, 9); g.letterSpacing = '-0.3px'
  g.fillText(name, SIDE, 21, W)
  g.letterSpacing = '0px'; g.font = font(520, 3.9)
  g.fillText('실선을 따라 오리고, 색이 겉으로 오게 점선을 접어요. 흰 날개에 풀을 칠해 벽을 잇고 지붕을 얹으면 완성이에요.', SIDE, 30, W)
  g.fillText(n.labels.length ? '옆 날개의 숫자는 이어 붙일 벽의 번호예요. 조금 두꺼운 종이에 인쇄하면 더 잘 서요.' : '조금 두꺼운 종이에 인쇄하면 더 잘 서요.', SIDE, 36, W)
  g.font = font(620, 3.2)
  for (const l of n.labels) g.fillText(l.text, ...l.at)
  g.font = font(520, 3.5)
  g.fillText(note, SIDE, PAGE.h - 8, W)
}

/** JPEG 한 장을 A4 한 쪽짜리 PDF 로 감싼다 */
export function pdf(jpeg: Uint8Array<ArrayBuffer>, w: number, h: number): Uint8Array<ArrayBuffer> {
  const text = (s: string) => new TextEncoder().encode(s)
  const [pw, ph] = [595.276, 841.89]
  const page = `q ${pw} 0 0 ${ph} 0 0 cm /I Do Q`
  const objects = [
    [text('<< /Type /Catalog /Pages 2 0 R >>')], [text('<< /Type /Pages /Kids [3 0 R] /Count 1 >>')],
    [text(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /I 4 0 R >> >> /Contents 5 0 R >>`)],
    [text(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`), jpeg, text('\nendstream')],
    [text(`<< /Length ${page.length} >>\nstream\n${page}\nendstream`)],
  ]
  const parts = [text('%PDF-1.4\n')]
  let at = parts[0].length
  const put = (b: Uint8Array<ArrayBuffer>) => { parts.push(b); at += b.length }
  const starts = objects.map((o, i) => { const s = at; put(text(`${i + 1} 0 obj\n`)); o.forEach(put); put(text('\nendobj\n')); return s })
  const xref = at
  put(text(`xref\n0 6\n0000000000 65535 f \n${starts.map((s) => `${String(s).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`))
  const out = new Uint8Array(at)
  let o = 0
  for (const p of parts) { out.set(p, o); o += p.length }
  return out
}
