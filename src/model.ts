// 동네 자료를 종이 모형으로. 판, 물, 풀밭, 길, 건물은 지오메트리 하나로 합치고 나무만 인스턴싱한다
import * as THREE from 'three'
import pc from 'polygon-clipping'
import { area, bounds, contour, distance, hash, inPoly, inset, orient, unit, wings, type P, type Poly, type Ring, type Wing } from './geo'
import { GREENS, TREES, type Season } from './light'
import { K, uniforms } from './paper'
import { NAME } from './name'
import type { Town } from './towns'

type Flat = number[]
export type Raw = {
  half: number
  buildings: (number | string | Flat[])[][]
  water: Flat[][]
  green: [string, Flat[]][]
  plaza: Flat[][]
  roads: [number, number, string, Flat][]
  trees: [number, number][]
  walls: Flat[]
  piers: (Flat | { w: number; l: Flat })[]
}

type V = [number, number, number]
type Look = { k: number; s?: number; cell?: number; base?: [number, number, number, number] }

const N = 512 // 바닥 그늘과 자리 지도의 칸 수
const PAD = 110 // 바닥 지도가 덮는 반쪽 길이
const rgb = (hex: string, d = 0): V => { const c = new THREE.Color(hex).multiplyScalar(1 + d); return [c.r, c.g, c.b] }
const paler = (c: V, t = 0.6): V => [c[0] + (0.97 - c[0]) * t, c[1] + (0.94 - c[1]) * t, c[2] + (0.88 - c[2]) * t]
const pick = <T>(a: T[], r: number) => a[Math.min(a.length - 1, Math.floor(r * a.length))]

class Paper {
  pos: number[] = []; nor: number[] = []; col: number[] = []; k: number[] = []; w: number[] = []; b: number[] = []; idx: number[] = []
  add(p: V, n: V, c: V, l: Look, w: [number, number, number, number] = [0, 0, 1, 1]) {
    this.pos.push(...p); this.nor.push(...n); this.col.push(...c)
    this.k.push(l.k, l.s ?? 0, l.cell ?? 1); this.w.push(...w); this.b.push(...(l.base ?? [0, 0, 0, -1]))
    return this.pos.length / 3 - 1
  }
  /** a b 가 아래, c d 가 위. 무늬 좌표는 (가로, 세로) */
  quad(a: V, b: V, c: V, d: V, col: V, l: Look, w?: number, h?: number) {
    const [e, f] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]]
    const n: V = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
    const m = Math.hypot(...n) || 1
    n[0] /= m; n[1] /= m; n[2] /= m
    w ??= Math.hypot(...(e as V)); h ??= Math.hypot(...(f as V))
    const i = this.add(a, n, col, l, [0, 0, w, h])
    this.add(b, n, col, l, [w, 0, w, h]); this.add(c, n, col, l, [w, h, w, h]); this.add(d, n, col, l, [0, h, w, h])
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  tri(a: V, b: V, c: V, col: V, l: Look) {
    const n = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))).normalize().toArray() as V
    const i = this.add(a, n, col, l)
    this.add(b, n, col, l); this.add(c, n, col, l)
    this.idx.push(i, i + 1, i + 2)
  }
  cap(p: Poly, y: number, col: V, l: Look) {
    const v = p.map((r) => r.map(([a, b]) => new THREE.Vector2(a, b)))
    const all = p.flat()
    const o = this.pos.length / 3
    for (const [x, z] of all) this.add([x, y, -z], [0, 1, 0], col, l)
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) {
      const s = (all[b][0] - all[a][0]) * (all[c][1] - all[a][1]) - (all[c][0] - all[a][0]) * (all[b][1] - all[a][1])
      this.idx.push(o + a, o + (s > 0 ? b : c), o + (s > 0 ? c : b))
    }
  }
  side(r: Ring, y0: number, y1: number, col: V, l: Look) {
    for (let i = 0; i < r.length; i++) {
      const [a, b] = [r[i], r[(i + 1) % r.length]]
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3) continue
      this.quad([a[0], y0, -a[1]], [b[0], y0, -b[1]], [b[0], y1, -b[1]], [a[0], y1, -a[1]], col, l)
    }
  }
  /** 두께가 있는 색지 한 장. y 는 윗면 */
  sheet(poly: Poly, y: number, t: number, col: V, l: Look, pale = 0.62) {
    const p = orient(poly)
    this.cap(p, y, col, l)
    for (const r of p) this.side(r, y - t, y, paler(col, pale), { ...l, k: K.edge })
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    const set = (n: string, a: number[], s: number) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s))
    set('position', this.pos, 3); set('normal', this.nor, 3); set('color', this.col, 3); set('aK', this.k, 3); set('aW', this.w, 4); set('aB', this.b, 4)
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1))
    return g
  }
}

/** 처마를 낸 맞배지붕 한 채. y 는 벽 위, rise 는 용마루까지 높이 */
function gable(m: Paper, g: Wing, y: number, rise: number, out: number, col: V, wall: V, l: Look) {
  const [ux, uy] = g.u
  const [vx, vy] = [-uy, ux]
  const at = (a: number, b: number, h: number): V => [g.c[0] + ux * a + vx * b, h, -(g.c[1] + uy * a + vy * b)]
  const [hl, hw] = [g.l / 2, g.w / 2]
  const L = hl + out * 0.7
  const slope = rise / hw
  const low = y - out * slope * 0.55
  const top = y + rise
  const t = 0.13
  const look = { ...l, k: K.tile }
  const cut = { ...l, k: K.edge }
  const pale = paler(col, 0.72)
  const W = hw + out
  m.quad(at(-L, -W, low), at(L, -W, low), at(L, 0, top), at(-L, 0, top), col, look)
  m.quad(at(L, W, low), at(-L, W, low), at(-L, 0, top), at(L, 0, top), col, look)
  m.quad(at(-L, -W, low - t), at(L, -W, low - t), at(L, -W, low), at(-L, -W, low), pale, cut)
  m.quad(at(L, W, low - t), at(-L, W, low - t), at(-L, W, low), at(L, W, low), pale, cut)
  for (const s of [-1, 1]) {
    m.quad(at(L * s, -W * s, low - t), at(L * s, 0, top - t), at(L * s, 0, top), at(L * s, -W * s, low), pale, cut)
    m.quad(at(L * s, 0, top - t), at(L * s, W * s, low - t), at(L * s, W * s, low), at(L * s, 0, top), pale, cut)
    m.tri(at(hl * s, -hw * s, y - 0.02), at(hl * s, hw * s, y - 0.02), at(hl * s, 0, top - 0.05), wall, { ...l, k: K.plain })
  }
}

/** 종이 한 장에서 오려 세운 이름. 발을 뒤로 접어 큰 색지에 붙이고 글자는 조금 뒤로 눕힌다. tall 은 대문자 높이 */
function sign(y: number, az: number, tall: number) {
  const m = new Paper()
  const col = rgb('#fffaf0')
  const side = Math.round(az / 90) * 90
  const [sin, cos] = [Math.sin((side * Math.PI) / 180), Math.cos((side * Math.PI) / 180)]
  const s = tall / 100
  const strip = 10
  const end = Math.max(...NAME.at(-1)!.map((r) => Math.max(...r.filter((_, i) => i % 2 === 0))))
  // 카메라에 가까운 모서리 쪽으로 붙인다
  const from = az > side ? -110.5 : 110.5 - end * s
  const lean = 0.15
  const [up, back] = [Math.cos(lean), Math.sin(lean)]
  const foot = 113.2 // 색지 끝(114) 바로 안쪽. 글자가 받침 옆면에 겹치지 않고 색지 위에서 읽힌다
  /** 가로, 판을 따라 오른 길이, 판 앞뒤 두께 */
  const at = (u: number, v: number, t: number): V => {
    const [a, d, h] = [from + u * s, foot - v * s * back + t * up, y + v * s * up + t * back + 0.02]
    return [-cos * a + sin * d, h, -sin * a - cos * d]
  }
  const T = 0.55
  const look = (u: number): Look => ({ k: K.plain, cell: 2, base: [at(u, 0, 0)[0], y, at(u, 0, 0)[2], 0.8] })
  const plate = (p: number[][]) => {
    const poly = orient(p.map((f) => { const r: Ring = []; for (let i = 0; i < f.length; i += 2) r.push([f[i], f[i + 1] + strip]); return r }))
    const all = poly.flat()
    const v = poly.map((r) => r.map(([a, b]) => new THREE.Vector2(a, b)))
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) {
      const q = [a, b, c].map((i) => all[i])
      m.tri(at(...q[0], T), at(...q[1], T), at(...q[2], T), col, look(q[0][0]))
      m.tri(at(...q[2], 0), at(...q[1], 0), at(...q[0], 0), col, look(q[0][0]))
    }
    for (const r of poly) r.forEach((a, i) => { const b = r[(i + 1) % r.length]; m.quad(at(...a, 0), at(...b, 0), at(...b, T), at(...a, T), paler(col, 0.3), look(a[0])) })
  }
  NAME.forEach(plate)
  plate([[-6, -strip, end + 6, -strip, end + 6, 3, -6, 3]])
  const flat = (u: number, d: number, h: number): V => { const p = at(u, 0, 0); return [p[0] + sin * d, y + h, p[2] - cos * d] }
  m.quad(flat(-6, 0, 0.1), flat(end + 6, 0, 0.1), flat(end + 6, -1.6, 0.1), flat(-6, -1.6, 0.1), col, { k: K.plain, cell: 2 })
  return { m, front: [-6, end + 6].map((u) => new THREE.Vector3(...flat(u, 0, 0))) }
}

/** 접은 종이배 */
function boat(m: Paper, x: number, z: number, y: number, a: number, s: number, col: V) {
  const l: Look = { k: K.plain, base: [x, y, z, 0.7] }
  const p = (u: number, h: number, v: number): V => [x + (u * Math.cos(a) - v * Math.sin(a)) * s, y + h * s, z + (u * Math.sin(a) + v * Math.cos(a)) * s]
  const [bow, stern, k1, k2] = [p(-2.2, 1.25, 0), p(2.2, 1.25, 0), p(-1.1, 0, 0), p(1.1, 0, 0)]
  for (const d of [1, -1]) {
    const mid = p(0, 0.85, 0.75 * d)
    const low = p(0, 0, 0.42 * d)
    m.tri(bow, k1, mid, col, l); m.tri(k1, low, mid, col, l); m.tri(low, k2, mid, col, l); m.tri(k2, stern, mid, col, l)
    m.tri(p(-1.05, 0.95, 0), p(1.05, 0.95, 0), p(0, 2.3, 0), paler(col, 0.4), l)
    m.tri(p(-1.05, 0.95, 0), p(0, 0.8, 0.6 * d), p(0, 2.3, 0.02 * d), paler(col, 0.5), l)
    m.tri(p(1.05, 0.95, 0), p(0, 0.8, 0.6 * d), p(0, 2.3, 0.02 * d), paler(col, 0.3), l)
  }
}

/** 주름 잡은 종이 나무. 옆선(반지름, 높이)을 돌려 만든다 */
function pleated(profile: P[], n: number, dent: number, trunk: number) {
  const m = new Paper()
  const l: Look = { k: K.leaf }
  const white: V = [1, 1, 1]
  const at = (i: number, [r, h]: P): V => { const a = (i / (n * 2)) * Math.PI * 2; const q = r * (i % 2 ? dent : 1); return [Math.cos(a) * q, h, Math.sin(a) * q] }
  for (let i = 0; i < n * 2; i++) for (let j = 1; j < profile.length; j++) {
    const [a, b, c, d] = [at(i + 1, profile[j - 1]), at(i, profile[j - 1]), at(i, profile[j]), at(i + 1, profile[j])]
    const shade = 0.86 + 0.14 * (j / (profile.length - 1))
    const col: V = white.map((v) => v * shade) as V
    if (profile[j][0] < 0.01) m.tri(a, b, c, col, l)
    else if (profile[j - 1][0] < 0.01) m.tri(a, c, d, col, l)
    else m.quad(a, b, c, d, col, l)
  }
  if (trunk) for (let i = 0; i < 4; i++) {
    const q = (k: number, y: number): V => [Math.cos((k * Math.PI) / 2) * 0.09, y, Math.sin((k * Math.PI) / 2) * 0.09]
    m.quad(q(i + 1, 0), q(i, 0), q(i, trunk), q(i + 1, trunk), [0.42, 0.27, 0.17], { k: K.plain })
  }
  return m.geometry()
}

export type Model = { group: THREE.Group; tops: THREE.Vector3[]; sign(tall: boolean): THREE.Vector3[]; season(s: Season): void; dispose(): void; tris: number }

export function build(raw: Raw, town: Town, mat: THREE.Material, depth: THREE.Material): Model {
  const S = 100 / raw.half
  const ring = (f: Flat): Ring => { const r: Ring = []; for (let i = 0; i < f.length; i += 2) r.push([f[i] * S, f[i + 1] * S]); return r }
  const poly = (p: Flat[]): Poly => p.map(ring)
  const m = new Paper()
  const seedBase = town.id.length * 100

  const buildings = raw.buildings.map((b, i) => {
    const rings = b.slice(4).filter(Array.isArray) as Flat[][]
    return { h: (b[0] as number) * S * town.lift, min: (b[1] as number) * S * town.lift, gable: b[2] === 1, kind: b[3] as string, p: orient(poly(rings[0])), id: i + seedBase, a: 0 }
  })
  for (const b of buildings) b.a = Math.abs(area(b.p[0]))
  const water = raw.water.map(poly)
  const roads = raw.roads.map(([w, bridge, kind, l]) => ({ w: Math.max(w * S, 0.34), bridge: bridge === 1, kind, l: ring(l) }))

  // 자리 지도: 물, 건물, 길을 칸에 칠해 두고 나무 자리, 바닥 그늘, 등불 빛에 쓴다
  const paint = (size: number, half: number, draw: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas')
    c.width = c.height = size
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.fillRect(0, 0, size, size)
    g.setTransform(size / half / 2, 0, 0, -size / half / 2, size / 2, size / 2)
    g.fillStyle = g.strokeStyle = '#fff'
    g.lineJoin = g.lineCap = 'round'
    draw(g)
    const d = g.getImageData(0, 0, size, size).data
    return Float32Array.from({ length: size * size }, (_, i) => d[i * 4] / 255)
  }
  const trace = (g: CanvasRenderingContext2D, r: Ring, close = true) => { r.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath() }
  const fill = (g: CanvasRenderingContext2D, p: Poly) => { g.beginPath(); p.forEach((r) => trace(g, r)); g.fill('evenodd') }
  const stroke = (g: CanvasRenderingContext2D, l: Ring, w: number) => { g.lineWidth = w; g.beginPath(); trace(g, l, false); g.stroke() }
  const taken = paint(N, 100, (g) => {
    buildings.forEach((b) => fill(g, b.p)); water.forEach((p) => fill(g, p)); roads.forEach((r) => stroke(g, r.l, r.w + 0.7))
    raw.walls.forEach((w) => stroke(g, ring(w), 1.6))
  })
  const isTaken = (x: number, y: number) => taken[Math.floor(((100 - y) / 200) * N) * N + Math.floor(((x + 100) / 200) * N)] > 0.4

  // 접지 그늘(R)과 등불 빛(G)
  const occ = paint(N, PAD, (g) => { buildings.forEach((b) => { g.globalAlpha = Math.min(1, 0.45 + b.h * 0.05); fill(g, b.p) }) })
  const lamp = paint(N, PAD, (g) => {
    for (const r of roads) { if (r.w < 0.5) continue; g.globalAlpha = Math.min(0.9, 0.25 + r.w * 0.16); stroke(g, r.l, r.w) }
    if (town.id === 'bukchon') { g.globalAlpha = 0.35; for (const r of roads) stroke(g, r.l, r.w + 0.3) }
  })
  const [near, wide, shine, aura] = [blur(occ, 3), blur(occ, 12), blur(lamp, 2), blur(lamp, 9)]
  const map = new Uint8Array(N * N * 4)
  for (let i = 0; i < N * N; i++) map.set([255 * Math.max(0.3, 1 - near[i] * 0.42 - wide[i] * 0.45), 255 * Math.min(1, shine[i] * 0.75 + aura[i] * 0.9), 0, 255], i * 4)
  const ground = new THREE.DataTexture(map, N, N)
  ground.magFilter = ground.minFilter = THREE.LinearFilter
  ground.needsUpdate = true

  // 물: 물가에서 멀어질수록 한 장씩 더 파인 색지
  const M = 256
  const wet = paint(M, 100, (g) => water.forEach((p) => fill(g, p)))
  const dist = distance(Uint8Array.from(wet, (v) => (v > 0.5 ? 0 : 1)), M)
  const soft = blur(dist, 2, M)
  // 캔버스는 위가 북쪽이라 아래위를 뒤집어 읽는다
  const deep = new Float32Array(M * M)
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) deep[j * M + i] = (soft[(M - 1 - j) * M + i] * 200) / M
  const far = deep.reduce((a, b) => Math.max(a, b), 0)
  const T = 0.95
  const box: Ring = [[-100, -100], [100, -100], [100, 100], [-100, 100]]
  /** 손으로 쌓은 듯 조금씩 어긋나게 */
  const slip = (p: Poly, i: number, amt: number): Poly => {
    const [a, dx, dy, s] = [(hash(i, 71) - 0.5) * 0.012 * amt, (hash(i, 72) - 0.5) * 0.9 * amt, (hash(i, 73) - 0.5) * 0.9 * amt, 1 + (hash(i, 74) - 0.35) * 0.008 * amt]
    return p.map((r) => r.map(([x, y]): P => [(x - y * a) * s + dx, (y + x * a) * s + dy]))
  }
  const landCol = rgb(town.land)
  const dry = water.length ? (pc.difference([box], ...(water as [number, number][][][])) as unknown as Poly[]) : [[[...box, box[0]]]]
  for (const p of dry) { const q = p.map((r) => r.slice(0, -1)); m.sheet(q.map((r, i) => (r.length < 3 ? p[i] : r)), 0, T, landCol, { k: K.land }) }
  let y = -T
  const steps = [2.2, 6.5, 14, 26].map((d) => d * Math.min(1, far / 34))
  town.water.forEach((hex, i) => {
    const last = i === town.water.length - 1
    const col = rgb(hex)
    const shapes = last ? [[box]] : contour(deep.map((d) => steps[i] - d), M, 100)
    for (const p of shapes) m.sheet(slip(p, i + 1, 0.55), y, T, col, { k: K.water }, 0.5)
    y -= T
  })
  const floorY = -T * Math.min(town.water.length, 3) // 배가 뜨는 높이

  // 아래 받침: 색지를 겹겹이
  town.stack.forEach((hex, i) => { m.sheet(slip([box], i + 11, 2.1), y, 1.5, rgb(hex), { k: K.plain }, i % 2 ? 0.28 : 0.1); y -= 1.5 })

  // 맨 아래 큰 색지. 모서리 하나를 접어 둔다
  {
    const [B, c] = [114, 16]
    const col = rgb(town.mount)
    // 첫 각도에서 오른쪽에 보이는 모서리
    const a = ((town.view.az - 90) * Math.PI) / 180
    const sx = Math.sign(Math.sin(a)) || 1
    const sy = Math.sign(Math.cos(a)) || 1
    const f = (x: number, z: number): P => [x * sx, z * sy]
    m.sheet([[f(-B, -B), f(B, -B), f(B, B - c), f(B - c, B), f(-B, B)]], y, 0.5, col, { k: K.plain }, 0.35)
    const back = paler(col, 0.62)
    const n = 7
    const row = (t: number): [V, V] => {
      // 접힌 선에서 안쪽으로 말려 올라간다
      const w = 1 - t
      const d = (c / Math.SQRT2) * t * 0.62
      const up = Math.sin(t * 1.7) * 7.5
      const [mx, my] = [B - c / 2 - d / Math.SQRT2, B - c / 2 - d / Math.SQRT2]
      const p1 = f(mx + (c / 2) * w, my - (c / 2) * w)
      const p2 = f(mx - (c / 2) * w, my + (c / 2) * w)
      return [[p1[0], y + up, -p1[1]], [p2[0], y + up, -p2[1]]]
    }
    for (let i = 0; i < n; i++) { const [p, q] = [row(i / n), row((i + 1) / n)]; m.quad(p[0], p[1], q[1], q[0], back, { k: K.plain }) }
  }
  const deskY = y - 0.55

  // 풀밭과 마당
  const LAYER: Record<string, number> = { park: 0.16, wood: 0.24, grass: 0.34, sand: 0.42, pitch: 0.5 }
  raw.green.forEach(([kind, p], i) => {
    const q = poly(p)
    const d = 0.94 + hash(i, 6) * 0.12
    const k = K[kind as 'park']
    const h = LAYER[kind] + (i % 6) * 0.012
    const o = orient(q)
    m.cap(o, h, [d, d, d], { k })
    for (const r of o) m.side(r, -0.02, h, [1.12, 1.12, 1.12], { k })
  })
  raw.plaza.forEach((p, i) => m.sheet(poly(p), 0.44 + (i % 5) * 0.012, 0.45, rgb(town.road, -0.05), { k: K.road }))

  // 길: 잘라 붙인 띠
  const LEVEL: Record<string, number> = { footway: 0.52, path: 0.52, steps: 0.52, cycleway: 0.54, service: 0.58, living_street: 0.62, pedestrian: 0.62, residential: 0.62, unclassified: 0.62, tertiary: 0.68, tertiary_link: 0.68, secondary: 0.74, secondary_link: 0.74 }
  const isWet = (x: number, z: number) => wet[Math.min(M - 1, Math.max(0, Math.floor(((100 - z) / 200) * M))) * M + Math.min(M - 1, Math.max(0, Math.floor(((x + 100) / 200) * M)))] > 0.5
  const ribbon = (l: Ring, w: number, top: number, t: number, col: V, k: number, round: boolean) => {
    const h = w / 2
    const sides: [P, P][] = l.map((p, i) => {
      const a = i ? unit(l[i - 1], p) : unit(p, l[1])
      const b = i < l.length - 1 ? unit(p, l[i + 1]) : a
      const c = Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1])
      const [nx, ny] = [(-(a[1] + b[1]) / c) * h, ((a[0] + b[0]) / c) * h]
      return [[p[0] + nx, p[1] + ny], [p[0] - nx, p[1] - ny]]
    })
    const e = paler(col, 0.7)
    for (let i = 1; i < l.length; i++) {
      const [[a, b], [c, d]] = [sides[i - 1], sides[i]]
      const v = (q: P, yy: number): V => [q[0], yy, -q[1]]
      m.quad(v(b, top), v(d, top), v(c, top), v(a, top), col, { k })
      m.quad(v(b, top - t), v(d, top - t), v(d, top), v(b, top), e, { k: K.edge })
      m.quad(v(c, top - t), v(a, top - t), v(a, top), v(c, top), e, { k: K.edge })
    }
    // 길 끝을 둥글게 덮어 갈림길 틈을 없앤다. 판 가장자리에서는 뺀다
    if (round) for (const p of [l[0], l.at(-1)!]) if (Math.max(Math.abs(p[0]), Math.abs(p[1])) < 100 - h) {
      m.cap([Array.from({ length: 10 }, (_, i): P => [p[0] + Math.cos(i * 0.6283) * h, p[1] + Math.sin(i * 0.6283) * h])], top, col, { k })
    }
  }
  const roadCol = rgb(town.road)
  for (const r of roads) {
    if (r.bridge) continue
    const small = ['footway', 'path', 'steps', 'cycleway'].includes(r.kind)
    ribbon(r.l, r.w, LEVEL[r.kind] ?? 0.8, 0.55, small ? rgb(town.road, -0.06) : roadCol, K.road, true)
  }
  const deck = rgb(town.id === 'yeouido' ? '#f4a183' : town.road)
  for (const r of roads) {
    if (!r.bridge) continue
    const top = r.w > 1.5 ? 1.05 : 0.9
    ribbon(r.l, r.w, top, 0.5, r.w > 1.5 ? deck : roadCol, K.road, false)
    // 다리 옆에 세운 종이 난간
    if (r.w > 1.5) for (let i = 1; i < r.l.length; i++) {
      const u = unit(r.l[i - 1], r.l[i])
      const len = Math.hypot(r.l[i][0] - r.l[i - 1][0], r.l[i][1] - r.l[i - 1][1])
      for (let s = 3; s < len; s += 8) {
        const [x, z] = [r.l[i - 1][0] + u[0] * s, r.l[i - 1][1] + u[1] * s]
        if (!isWet(x, z)) continue
        const g: Wing = { c: [x, z], u: [-u[1], u[0]], l: r.w * 0.8, w: 0.8 }
        m.side(rect(g), floorY - T, top - 0.5, rgb('#fbf4e6'), { k: K.plain })
      }
    }
  }
  raw.piers.forEach((p) => {
    const col = rgb('#f0c98f')
    if (Array.isArray(p)) m.sheet([ring(p)], 0.3, 0.5, col, { k: K.plain })
    else ribbon(ring(p.l), Math.max(0.8, p.w * S), 0.36, 0.7, col, K.plain, false)
  })

  // 건물
  const tops: THREE.Vector3[] = []
  const slate = ['#46546c', '#526280', '#3c4860', '#5d6c85', '#4b5b70']
  for (const b of buildings) {
    const s = hash(b.id, 3)
    const d = (hash(b.id, 4) - 0.5) * 0.14
    const [x0, z0, x1, z1] = bounds(b.p[0])
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2]
    const base: [number, number, number, number] = [cx, b.min, -cz, Math.min(1, Math.hypot(cx, cz) / 135) * 0.75 + s * 0.2]
    const small = b.gable || b.a < 4
    // 흰 벽을 가장 많이, 색지는 드문드문
    const r = hash(b.id, 8)
    const hex = b.gable ? town.walls[r < 0.72 ? 0 : 1] : town.walls[r < 0.36 ? 0 : r < 0.6 ? 1 : r < 0.74 ? 2 : r < 0.83 ? 3 : r < 0.92 ? 4 : 5]
    const col = rgb(hex, d)
    const look: Look = { k: K.wall, s, cell: small ? 0.85 : town.id === 'bukchon' ? 1.25 : town.cell, base }
    if (b.kind === 'roof') {
      // 벽 없이 지붕만 있는 것은 얇은 판과 기둥
      m.sheet(b.p, b.h, 0.3, col, { k: K.roof, s, base })
      for (const p of b.p[0]) m.side(rect({ c: [p[0] * 0.94 + cx * 0.06, p[1] * 0.94 + cz * 0.06], u: [1, 0], l: 0.22, w: 0.22 }), 0, b.h - 0.3, col, { k: K.plain, base })
      continue
    }
    if (b.gable) {
      const parts = wings(b.p[0])
      const wallTop = b.h * 0.74
      for (const q of b.p) m.side(q, b.min, wallTop, col, look)
      const tile = rgb(pick(slate, hash(b.id, 5)), d * 1.6)
      parts.forEach((g, i) => gable(m, g, wallTop - i * 0.012, Math.min(1.7, Math.max(0.42, g.w * 0.3)), Math.min(0.3, g.w * 0.16), tile, col, { k: K.tile, s, base }))
      continue
    }
    for (const q of b.p) m.side(q, b.min, b.h, col, look)
    // 지붕은 한 겹 들인 색지를 더 얹는다
    const roof = paler(col, 0.38)
    m.cap(b.p, b.h, roof, { k: K.roof, s, base })
    const lids = b.h > 12 ? 3 : 1
    let q: Ring | null = b.p[0]
    let top = b.h
    for (let i = 0; i < lids && q && b.p.length === 1; i++) {
      q = inset(q, Math.min(0.62, Math.sqrt(b.a) * 0.09) * (i ? 1.25 : 1))
      if (!q) break
      const t = b.h > 12 ? 0.85 : 0.32
      const c = i % 2 ? roof : b.h > 12 ? rgb(town.walls[(Math.floor(s * 97) + i) % town.walls.length]) : col
      top += t
      m.sheet([q], top, t, c, { k: K.roof, s, base })
    }
    if (b.h > 6) tops.push(...b.p[0].map(([x, z]) => new THREE.Vector3(x, top, -z)))
  }

  // 궁 담장: 살구빛 담에 기와를 얹는다
  for (const w of raw.walls) {
    const l = ring(w)
    for (let i = 1; i < l.length; i++) {
      const [a, b] = [l[i - 1], l[i]]
      const g: Wing = { c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], u: unit(a, b), l: Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.3, w: 0.75 }
      if (g.l < 0.35) continue
      const base: [number, number, number, number] = [g.c[0], 0, -g.c[1], 0.5]
      m.side(rect(g), 0, 1.7, rgb('#ecaa84'), { k: K.plain, base })
      gable(m, g, 1.7, 0.36, 0.28, rgb('#3c4860'), rgb('#ecaa84'), { k: K.tile, base })
    }
  }

  // 종이배
  const boats: P[] = []
  for (let i = 0; i < 900 && boats.length < 6 && far > 16; i++) {
    const [x, z] = [(hash(i, 31) - 0.5) * 180, (hash(i, 32) - 0.5) * 180]
    const dd = deep[Math.floor(((z + 100) / 200) * M) * M + Math.floor(((x + 100) / 200) * M)]
    if (dd < 8 || boats.some((q) => Math.hypot(q[0] - x, q[1] - z) < 34) || roads.some((r) => r.bridge && r.l.some((p, j) => j && near2(x, z, r.l[j - 1], p) < 7))) continue
    boats.push([x, z])
    const lvl = town.water.length - 1
    const step = steps.filter((s, k) => k < lvl && dd > s).length
    boat(m, x, -z, -T * (step + 1), hash(i, 33) * 6.28, 1.45 + hash(i, 34) * 0.5, rgb(['#fdf9f1', '#f2856a', '#fdf9f1', '#f6cf78'][boats.length % 4]))
  }

  // 물결: 얇은 초승달 색지를 깊은 물에 드문드문
  const foam = rgb(town.water[Math.min(1, town.water.length - 1)])
  const waves: P[] = []
  for (let i = 0; i < 1500 && waves.length < 34 && far > 16; i++) {
    const [x, z] = [(hash(i, 61) - 0.5) * 184, (hash(i, 62) - 0.5) * 184]
    const dd = deep[Math.floor(((z + 100) / 200) * M) * M + Math.floor(((x + 100) / 200) * M)]
    if (dd < steps[2] + 2.5 || [...waves, ...boats].some((q) => Math.hypot(q[0] - x, q[1] - z) < 12) || roads.some((r) => r.bridge && r.l.some((p, j) => j && near2(x, z, r.l[j - 1], p) < 5))) continue
    waves.push([x, z])
    const w = 2.2 + hash(i, 63) * 2.6
    const arc = (h: number): Ring => Array.from({ length: 9 }, (_, k): P => { const t = k / 4 - 1; return [x + t * w, z + (1 - t * t) * h] })
    m.sheet([[...arc(w * 0.16), ...arc(w * 0.38).reverse().slice(1, -1)]], -T * town.water.length + 0.28, 0.28, foam, { k: K.water }, 0.5)
  }

  // 나무
  type Tree = { x: number; z: number; s: number; wood: boolean; r: number }
  const trees: Tree[] = raw.trees.map(([x, z], i) => ({ x: x * S, z: z * S, s: 1.35 + hash(i, 21) * 0.6, wood: false, r: hash(i, 22) }))
  raw.green.forEach(([kind, p], gi) => {
    if (kind !== 'wood' && kind !== 'park' && kind !== 'grass') return
    const q = poly(p)
    const gap = kind === 'wood' ? 2.7 : kind === 'park' ? 6.5 : 7.5
    const [x0, z0, x1, z1] = bounds(q[0])
    for (let x = x0 + gap / 2; x < x1; x += gap) for (let z = z0 + gap / 2; z < z1; z += gap) {
      const k = Math.round(x * 31) + Math.round(z * 17) * 7 + gi
      const [tx, tz] = [x + (hash(k, 1) - 0.5) * gap * 0.9, z + (hash(k, 2) - 0.5) * gap * 0.9]
      if (Math.abs(tx) > 98 || Math.abs(tz) > 98 || !inPoly(tx, tz, q) || isTaken(tx, tz)) continue
      if (kind !== 'wood' && hash(k, 9) > 0.6) continue
      trees.push({ x: tx, z: tz, s: (kind === 'wood' ? 1.5 : 1.25) + hash(k, 3) * 0.95, wood: kind === 'wood', r: hash(k, 4) })
    }
  })
  const group = new THREE.Group()
  const body = new THREE.Mesh(m.geometry(), mat)
  const ball = pleated([[0.01, 0.55], [0.62, 0.72], [0.86, 1.25], [0.62, 1.8], [0, 2.05]], 7, 0.74, 0.62)
  const cone = pleated([[0.01, 0.42], [0.86, 0.38], [0.42, 1.3], [0.66, 1.26], [0, 2.65]], 7, 0.68, 0.45)
  const sets = [trees.filter((t) => !(t.wood && t.r > 0.45)), trees.filter((t) => t.wood && t.r > 0.45)]
  const o = new THREE.Object3D()
  const meshes = sets.map((list, i) => {
    const im = new THREE.InstancedMesh(i ? cone : ball, mat, Math.max(1, list.length))
    list.forEach((t, j) => {
      o.position.set(t.x, 0.2, -t.z)
      o.rotation.set((hash(j, 41) - 0.5) * 0.12, t.r * 6.28, (hash(j, 42) - 0.5) * 0.12)
      o.scale.set(t.s, t.s * (0.9 + hash(j, 43) * 0.25), t.s)
      o.updateMatrix()
      im.setMatrixAt(j, o.matrix)
    })
    im.count = list.length
    im.computeBoundingSphere()
    return im
  })
  const desk = new Paper()
  const D = 6000
  desk.quad([-D, deskY, D], [D, deskY, D], [D, deskY, -D], [-D, deskY, -D], rgb(town.desk), { k: K.desk })
  // 서비스 이름. 첫 각도에서 가장 앞에 오는 모서리 옆에, 넓은 화면용과 세로 화면용을 따로 세운다
  const signs = [sign(deskY + 0.55, town.view.az, 10), sign(deskY + 0.55, town.tall.az, 12.5)].map((s) => ({ mesh: new THREE.Mesh(s.m.geometry(), mat), front: s.front }))
  const table = new THREE.Mesh(desk.geometry(), mat)
  table.receiveShadow = true
  for (const x of [body, ...meshes, ...signs.map((s) => s.mesh)]) { x.castShadow = x.receiveShadow = true; x.customDepthMaterial = depth; x.frustumCulled = false }
  group.add(table, body, ...meshes, ...signs.map((s) => s.mesh))

  return {
    group, tops,
    sign(tall) { signs.forEach((s, i) => { s.mesh.visible = !!i === tall }); return signs[+tall].front },
    tris: m.idx.length / 3 + meshes.reduce((a, x) => a + (x.geometry.index!.count / 3) * x.count, 0),
    season(s) {
      uniforms.uGround.value = ground
      uniforms.uSnow.value = s === 'winter' ? 1 : 0
      GREENS[s].forEach((hex, i) => uniforms.uGreen.value[i].set(hex))
      const c = new THREE.Color()
      meshes.forEach((im, i) => {
        sets[i].forEach((t, j) => im.setColorAt(j, c.set(pick(TREES[s][t.wood ? 1 : 0], hash(j + i * 7, 51))).multiplyScalar(0.93 + t.r * 0.14)))
        if (im.instanceColor) im.instanceColor.needsUpdate = true
      })
    },
    dispose() { for (const x of [table, body, ...meshes, ...signs.map((s) => s.mesh)]) { x.geometry.dispose(); if (x instanceof THREE.InstancedMesh) x.dispose() } ground.dispose() },
  }
}

const rect = (g: Wing): Ring => {
  const [ux, uy] = g.u
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]): P => [g.c[0] + (ux * a * g.l - uy * b * g.w) / 2, g.c[1] + (uy * a * g.l + ux * b * g.w) / 2])
}
const near2 = (x: number, y: number, a: P, b: P) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y)
}

/** 네모 흐림 세 번이면 부드러운 흐림에 가깝다 */
function blur(src: Float32Array, r: number, n = N) {
  let a = Float32Array.from(src)
  for (let k = 0; k < 6; k++) {
    const b = new Float32Array(n * n)
    const [step, line] = k % 2 ? [n, 1] : [1, n]
    for (let j = 0; j < n; j++) {
      let s = 0
      const at = (i: number) => a[j * line + Math.min(n - 1, Math.max(0, i)) * step]
      for (let i = -r; i <= r; i++) s += at(i)
      for (let i = 0; i < n; i++) { b[j * line + i * step] = s / (2 * r + 1); s += at(i + r + 1) - at(i - r) }
    }
    a = b
  }
  return a
}
