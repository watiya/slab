// 동네 자료를 종이 모형으로. 판, 물, 풀밭, 길, 건물은 지오메트리 하나로 합치고 나무만 인스턴싱한다
import * as THREE from 'three'
import pc from 'polygon-clipping'
import { cars, place, routes } from './cars'
import { coat, COATS, folk, head, SKINS, umbrella } from './folk'
import { area, bounds, contour, distance, hash, hull, inPoly, inset, orient, toEdge, unit, wings, type P, type Poly, type Ring, type Wing } from './geo'
import { fireworks } from './fire'
import type { Solid } from './net'
import { flutter } from './flutter'
import { geese } from './geese'
import { aurora } from './aurora'
import { ride as glide, sleigh } from './sleigh'
import { ground as footing, type Ground } from './walk'
import { GREENS, TREES, type Season } from './light'
import { K, uniforms } from './paper'
import { NAME } from './name'
import { props, type Place } from './props'
import { sails, type Sail } from './sails'
import { arch, type Arch } from './arch'
import { balloon, drift, TINTS } from './balloon'
import { glow, haunts } from './glow'
import { shower } from './shower'
import { cat, leap, perch } from './cat'
import { crown } from './crown'
import { temple } from './temple'
import { turn, type Turn } from './turn'
import { hang, type Hang } from './hang'
import { blow, vanes, type Mill } from './mill'
import { CABINS, cabin, cabinTint, rotor, spin, stand, type Wheel } from './wheel'
import { coach, coaches, lay, lines, ride } from './rails'
import { Paper, paler, pick, rgb, type Look, type V } from './sheet'
import type { Town } from './towns'

type Flat = number[]
export type Raw = {
  half: number
  buildings: (number | string | Flat[])[][]
  /** 돔(0), 양파(1), 뾰족(2) 지붕과 불탑(3): 건물 차례, 모양, 벽 끝 높이 */
  crowns?: [number, number, number][]
  water: Flat[][]
  green: [string, Flat[]][]
  plaza: Flat[][]
  roads: [number, number, string, Flat][]
  trees: [number, number][]
  walls: Flat[]
  piers: (Flat | { w: number; l: Flat })[]
  marks: [string, number, number][]
  /** 고분: 높이와 밑둘레 */
  mounds?: [number, Flat][]
  /** 땅 위 철길: 고가인지, 전차인지, 점들 */
  rails?: [number, number, Flat][]; sails?: Sail[]; wheels?: Wheel[]; mills?: Mill[]; arch?: Arch; hangs?: Hang[]; turns?: Turn[]
}

/** 누른 자리에 있는 건물. height 는 자료에 높이가 있을 때만(m) */
export type Spot = { /** 자료에서 몇 번째 건물인지 */ no: number; name: string; height: number; solid: Solid }

const N = 512 // 바닥 그늘과 자리 지도의 칸 수
const PAD = 110 // 바닥 지도가 덮는 반쪽 길이
/** 맞배지붕의 용마루 높이와 처마 */
const ridge = (w: number): [number, number] => [Math.min(1.7, Math.max(0.42, w * 0.3)), Math.min(0.3, w * 0.16)]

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

/** 접은 종이배. 뱃머리가 -x */
function boat() {
  const m = new Paper()
  const l: Look = { k: K.plain }
  const col: V = [1, 1, 1]
  const [bow, stern, k1, k2]: V[] = [[-2.2, 1.25, 0], [2.2, 1.25, 0], [-1.1, 0, 0], [1.1, 0, 0]]
  for (const d of [1, -1]) {
    const mid: V = [0, 0.85, 0.75 * d]
    const low: V = [0, 0, 0.42 * d]
    m.tri(bow, k1, mid, col, l); m.tri(k1, low, mid, col, l); m.tri(low, k2, mid, col, l); m.tri(k2, stern, mid, col, l)
    const [a, b, side, top]: V[] = [[-1.05, 0.95, 0], [1.05, 0.95, 0], [0, 0.8, 0.6 * d], [0, 2.3, 0.02 * d]]
    m.tri(a, side, top, [1.06, 1.05, 1.03], l)
    m.tri(b, side, top, [1.03, 1.02, 1], l)
  }
  return m.geometry()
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

export type Model = {
  group: THREE.Group; body: THREE.Mesh; tops: THREE.Vector3[]; tris: number
  /** 모형 1 이 자료 몇 칸(10cm)인지 */
  unit: number
  sign(tall: boolean): THREE.Vector3[]
  season(s: Season): void
  /** 여름 하루 보기의 소나기와 무지개. null 이면 걷는다 */
  shower(hour: number | null, t: number): void
  /** 자동차와 꽃잎, 눈송이를 t 초 자리로 옮긴다 */
  drive(t: number): void
  /** 날리는 꽃잎과 눈은 움직이는 동안만 보인다. 멈춘 그림에서는 티끌 같다 */
  air(on: boolean): void
  /** 물가 동네의 밤 불꽃. hour 가 없으면 끈다 */
  fire(hour: number | null): void
  /** 그 시각에만 나오는 것: 겨울 저녁의 썰매와 여름밤의 반딧불 */
  sled(hour: number, tall: boolean): void
  /** body 의 몇 번째 세모가 어느 건물인지. 건물이 아니면 null */
  spot(face: number): Spot | null
  /** 그 자리에서 깃대를 세울 높이 */
  roof(x: number, z: number): number
  /** 숨은 고양이가 앉은 자리. 없는 판도 있다 */
  cat: THREE.Vector3 | null
  /** 고양이를 뛰는 동작의 u(0~1) 자리로 */
  leap(u: number): void
  /** 걸을 수 있는 자리. 처음 걸을 때 한 번 만든다 */
  ground(): Ground
  dispose(): void
}

export function build(raw: Raw, town: Town, mat: THREE.Material, depth: THREE.Material): Model {
  const S = 100 / raw.half
  const ring = (f: Flat): Ring => { const r: Ring = []; for (let i = 0; i < f.length; i += 2) r.push([f[i] * S, f[i + 1] * S]); return r }
  const poly = (p: Flat[]): Poly => p.map(ring)
  const m = new Paper()
  const seedBase = town.id.length * 100

  const crowned = new Map((raw.crowns ?? []).map(([i, shape, eave]) => [i, { shape, eave: eave * S * town.lift }]))
  const buildings = raw.buildings.map((b, i) => {
    const rings = b.slice(4).filter(Array.isArray) as Flat[][]
    return { h: (b[0] as number) * S * town.lift, min: (b[1] as number) * S * town.lift, gable: ((b[2] as number) & 1) === 1, kind: b[3] as string, p: orient(poly(rings[0])), id: i + seedBase, a: 0, cap: crowned.get(i),
      name: rings.length < b.length - 4 ? String(b.at(-1)) : '', real: (b[2] as number) & 2 ? 0 : (b[0] as number) / 10 }
  })
  for (const b of buildings) {
    b.a = Math.abs(area(b.p[0]))
    // 자료에 겹쳐 그려진 건물끼리 벽이 한 면에 놓이면 얼룩이 진다. 눈에 안 띌 만큼 조금씩 줄여 어긋나게 한다
    const [[x, z], k] = [middle(b.p[0]), 1 - hash(b.id, 77) * 0.006]
    if (b.kind !== 'tower' && b.kind !== 'rock') b.p = b.p.map((r) => r.map(([u, v]): P => [x + (u - x) * k, z + (v - z) * k]))
  }
  const water = raw.water.map(poly)
  const mounds = (raw.mounds ?? []).map(([h, f]) => ({ h: h * S * town.lift, p: orient([ring(f)]) }))
  const roads = raw.roads.map(([w, bridge, kind, l]) => ({ w: Math.max(w * S, 0.34), bridge: bridge === 1, kind, l: ring(l) }))

  // 고가 철길은 다리 밑으로 차가 지나 보일 만큼 올린다
  const tracks = lines((raw.rails ?? []).map(([high, tram, l]) => ({ high: high === 1, tram: tram === 1, l: ring(l) })), Math.max(2.3, 70 * S * town.lift))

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
    raw.walls.forEach((w) => stroke(g, ring(w), 1.6)); tracks.forEach((t) => stroke(g, t.pts.map((q) => q.p), 1.2)); mounds.forEach((q) => fill(g, q.p))
  })
  const isTaken = (x: number, y: number) => taken[Math.floor(((100 - y) / 200) * N) * N + Math.floor(((x + 100) / 200) * N)] > 0.4

  // 접지 그늘(R)과 등불 빛(G)
  const occ = paint(N, PAD, (g) => { buildings.forEach((b) => { g.globalAlpha = Math.min(1, 0.45 + b.h * 0.05); fill(g, b.p) }) })
  /** 건물 안이거나 바로 밑 */
  const indoors = (x: number, y: number) => occ[Math.floor(((PAD - y) / PAD / 2) * N) * N + Math.floor(((x + PAD) / PAD / 2) * N)] > 0.2
  const lamp = paint(N, PAD, (g) => {
    for (const r of roads) { if (r.w < 0.5) continue; g.globalAlpha = Math.min(0.9, 0.25 + r.w * 0.16); stroke(g, r.l, r.w) }
    if (town.old) { g.globalAlpha = 0.35; for (const r of roads) stroke(g, r.l, r.w + 0.3) }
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
  // 고분: 둥글게 줄어드는 색지를 등고선처럼 쌓는다. 색은 풀밭을 따라 계절마다 바뀐다
  mounds.forEach(({ h, p }, j) => {
    const [cx, cz] = middle(p[0])
    const n = Math.max(3, Math.round(h / 0.75))
    for (let i = 0; i < n; i++) {
      const k = Math.cos((i / n) * 1.42)
      const d = 0.9 + hash(j * 31 + i, 8) * 0.16 + (i / n) * 0.1
      const q = p.map((r) => r.map(([x, z]): P => [cx + (x - cx) * k, cz + (z - cz) * k]))
      const top = 0.35 + (h * (i + 1)) / n
      m.cap(q, top, [d, d, d], { k: K.grass })
      for (const r of q) m.side(r, top - h / n, top, [d * 1.22, d * 1.22, d * 1.22], { k: K.grass })
    }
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
  const deck = rgb(town.deck ?? town.road)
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
  lay(m, tracks, S, (x, z) => (isWet(x, z) ? floorY - T : 0), (x, z) => !buildings.some((b) => inPoly(x, z, b.p)))
  if (raw.sails) sails(m, raw.sails, S, town.lift)
  if (raw.arch) arch(m, raw.arch, S, town.lift, 100, 1.05)
  for (const g of raw.hangs ?? []) hang(m, g, S, town.lift, 1.05, (x, z) => Math.max(Math.abs(x), Math.abs(z)) < 99)
  const wheels = raw.wheels ?? []
  wheels.forEach((w) => stand(m, w, S))
  raw.piers.forEach((p) => {
    const col = rgb('#f0c98f')
    if (Array.isArray(p)) m.sheet([ring(p)], 0.3, 0.5, col, { k: K.plain })
    else ribbon(ring(p.l), Math.max(0.8, p.w * S), 0.36, 0.7, col, K.plain, false)
  })

  // 건물
  const tops: THREE.Vector3[] = []
  for (const t of raw.turns ?? []) tops.push(new THREE.Vector3(...turn(m, t, S, town.lift)))
  const slate = town.tiles ?? ['#46546c', '#526280', '#3c4860', '#5d6c85', '#4b5b70']
  const spans: [number, number, (typeof buildings)[number]][] = []
  for (const b of buildings) {
    const from = m.idx.length
    paintBuilding(b)
    spans.push([from, m.idx.length, b])
  }
  // 흰 벽을 가장 많이, 색지는 드문드문
  function wallOf(b: (typeof buildings)[number]) {
    const r = hash(b.id, 8)
    return town.motley ? town.walls[Math.floor(r * town.walls.length)] : b.kind === 'tower' ? town.walls[1] : b.gable ? town.walls[r < 0.72 ? 0 : 1] : town.walls[r < 0.36 ? 0 : r < 0.6 ? 1 : r < 0.74 ? 2 : r < 0.83 ? 3 : r < 0.92 ? 4 : 5]
  }
  /** 돔과 뾰족지붕의 색지 */
  function capOf(b: (typeof buildings)[number]) {
    if (b.cap?.shape === 4 || b.cap?.shape === 2 && b.h < 9 && !town.dome) return pick(slate, hash(b.id, 5))
    return b.cap?.shape === 1 && town.onions ? pick(town.onions, hash(b.id, 8)) : town.dome ?? '#8dbcae'
  }
  /** 오려 붙이는 도안에 쓸 모양. 여러 채가 붙은 기와집은 평지붕으로 편다 */
  /** 벽이 끝나는 높이의 비율. 합장집은 벽이 낮고 지붕이 거의 전부다 */
  function steep(b: (typeof buildings)[number]) { return !!town.thatch && b.a > 0.9 }
  function eaveOf(b: (typeof buildings)[number]) { return steep(b) ? 0.42 : 0.74 }
  function pitch(b: (typeof buildings)[number], w: number): [number, number] { return steep(b) ? [w * 0.82, Math.min(0.42, w * 0.14)] : ridge(w) }
  function solidOf(b: (typeof buildings)[number]): Solid {
    const parts = b.gable ? wings(b.p[0], b.p.slice(1)) : []
    const [rise, out] = parts.length === 1 ? pitch(b, parts[0].w) : [0, 0]
    const wall = wallOf(b)
    const hex = (v: V) => `#${new THREE.Color(...v).getHexString()}`
    // 여러 조각으로 된 탑은 허리 높이에서 자른 모양으로 한 채를 만든다
    const all = b.kind === 'tower' ? buildings.filter((q) => q.kind === 'tower') : []
    const top = Math.max(...all.map((q) => q.h))
    const waist = all.filter((q) => q.min < top / 2 && q.h > top / 2)
    if (b.cap && !waist.length) return { ring: b.p[0], h: Math.max(0.3, b.cap.eave - b.min), rise: 0, out: 0, tip: Math.max(0.3, b.h - b.cap.eave), wall, roof: capOf(b), cell: b.a < 4 ? 0.85 : town.old ? 1.25 : town.cell }
    return {
      ring: waist.length ? hull(waist.flatMap((q) => q.p[0])) : b.p[0], h: waist.length ? top : Math.max(0.3, (b.h - b.min) * (rise ? eaveOf(b) : 1)), rise, out, wall,
      roof: b.gable ? pick(slate, hash(b.id, 5)) : hex(paler(rgb(wall), 0.38)), cell: b.gable || b.a < 4 ? 0.85 : town.old ? 1.25 : town.cell,
    }
  }
  function paintBuilding(b: (typeof buildings)[number]) {
    const tower = b.kind === 'tower' // 여러 조각으로 된 탑은 한 채처럼 같은 색으로
    const s = tower ? 0.5 : hash(b.id, 3)
    const d = tower ? 0 : (hash(b.id, 4) - 0.5) * 0.14
    const [x0, z0, x1, z1] = bounds(b.p[0])
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2]
    const base: [number, number, number, number] = [cx, b.min, -cz, Math.min(1, Math.hypot(cx, cz) / 135) * 0.75 + s * 0.2]
    const small = b.gable || b.a < 4
    const hex = wallOf(b)
    const col = rgb(hex, d)
    const look: Look = { k: K.wall, s, cell: b.kind === 'hall' ? 2.3 : small ? 0.85 : town.old ? 1.25 : town.cell, base }
    if (b.kind === 'roof') {
      // 벽 없이 지붕만 있는 것은 얇은 판과 기둥
      m.sheet(b.p, b.h, 0.3, col, { k: K.roof, s, base })
      for (const p of b.p[0]) m.side(rect({ c: [p[0] * 0.94 + cx * 0.06, p[1] * 0.94 + cz * 0.06], u: [1, 0], l: 0.22, w: 0.22 }), 0, b.h - 0.3, col, { k: K.plain, base })
      return
    }
    if (b.kind === 'rock') {
      const stone = rgb(town.rock ?? '#d9c3a0', (b.id % 3) * 0.05 - 0.05)
      m.sheet(b.p, b.h, b.h - b.min, stone, { k: K.plain, s, base: [cx, b.min, -cz, 0.1] }, 0.12)
      return
    }
    if (b.kind === 'greek') {
      const eave = b.min + (b.h - b.min) * 0.78
      const stone = rgb('#f3e3c3')
      temple(m, b.p[0], b.min, eave, stone, base, s)
      for (const g of wings(b.p[0])) gable(m, g, eave, (b.h - b.min) * 0.22, 0.2, rgb('#e8cf9f'), stone, { k: K.plain, s, base })
      tops.push(new THREE.Vector3(cx, b.h, -cz))
      return
    }
    if (b.gable) {
      const parts = wings(b.p[0], b.p.slice(1))
      const wallTop = b.min + (b.h - b.min) * eaveOf(b)
      for (const q of b.p) m.side(q, b.min, wallTop, col, look)
      const tile = rgb(pick(slate, hash(b.id, 5)), d * 1.6)
      // 네모 채로 나누고 남은 틈이 뚫려 보이지 않게 평지붕을 깐다
      if (parts.length > 1 || b.p.length > 1 || parts.reduce((n, g) => n + g.l * g.w, 0) < b.a * 0.97) m.cap(b.p, wallTop - 0.08, paler(tile, 0.12), { k: K.roof, s, base })
      parts.forEach((g, i) => gable(m, g, wallTop - i * 0.012, ...pitch(b, g.w), tile, col, { k: K.tile, s, base }))
      return
    }
    // 둥근 탑은 겉면이 잘게 나뉘어 창을 낼 폭이 없다. 종이를 접은 각기둥처럼 짧은 면을 합친다
    if (tower) b.p = b.p.map((q) => {
      let last: P | null = null
      const t = q.filter((v) => (!last || Math.hypot(v[0] - last[0], v[1] - last[1]) >= 1.3) && (last = v))
      return t.length > 5 ? t : q
    })
    for (const q of b.p) m.side(q, b.min, b.cap?.eave ?? b.h, col, look)
    if (b.cap) {
      crown(m, b.p[0], [cx, cz], b.cap.eave, b.h, b.cap.shape, rgb(capOf(b), d), { k: K.roof, s, base })
      if (b.h > 6) tops.push(...b.p[0].map(([x, z]) => new THREE.Vector3(x, b.cap!.eave, -z)), new THREE.Vector3(cx, b.h, -cz))
      return
    }
    // 지붕은 한 겹 들인 색지를 더 얹는다
    const roof = paler(col, 0.38)
    m.cap(b.p, b.h, roof, { k: K.roof, s, base })
    const lids = tower ? 0 : b.h > 12 ? 3 : 1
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
    if (b.a > 150 && b.h < 9 && !tower) garnish(b.p, top, wallOf(b), b.id, base)
    if (b.h > 6) tops.push(...b.p[0].map(([x, z]) => new THREE.Vector3(x, top, -z)))
  }

  /** 백화점이나 전시장처럼 넓고 낮은 지붕은 밋밋하다. 천창과 옥상 상자를 줄 맞춰 얹는다 */
  function garnish(p: Poly, y: number, wall: string, id: number, base: [number, number, number, number]) {
    const [x0, z0, x1, z1] = bounds(p[0])
    let [far, u]: [number, P] = [0, [1, 0]]
    p[0].forEach((a, i) => { const b = p[0][(i + 1) % p[0].length]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > far) [far, u] = [d, unit(a, b)] })
    const [cx, cz, reach, step] = [(x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2, 6.4]
    const n = Math.ceil(reach / step)
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const r = hash(id + i * 31, 40 + j)
      if (r < 0.22) continue
      const [a, b] = [i * step, j * step]
      const c: P = [cx + u[0] * a - u[1] * b, cz + u[1] * a + u[0] * b]
      const glass = r > 0.5
      const [l, w, t] = glass ? [4.6, 1.5, 0.34] : [1.6 + r * 3, 1.8, 0.75]
      const room = rect({ c, u, l: l + 2.2, w: w + 2.2 })
      if (!room.every(([x, z]) => inPoly(x, z, p))) continue
      m.sheet([rect({ c, u, l, w })], y + t, t, glass ? rgb(town.water[0]) : rgb(wall, 0.04), { k: K.roof, s: r, base })
    }
  }

  // 궁 담장은 살구빛 담에 기와를, 성곽은 두꺼운 돌빛 담에 흰 띠를 얹는다
  for (const w of raw.walls) {
    const l = ring(w)
    for (let i = 1; i < l.length; i++) {
      const [a, b] = [l[i - 1], l[i]]
      const g: Wing = { c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], u: unit(a, b), l: Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.3, w: 0.75 }
      if (g.l < 0.35) continue
      const base: [number, number, number, number] = [g.c[0], 0, -g.c[1], 0.5]
      if (town.fort) {
        m.sheet([rect({ ...g, w: 1.5 })], 2.3, 2.3, rgb('#b9b3a6'), { k: K.plain, base }, 0.15)
        m.sheet([rect({ ...g, w: 0.6 })], 2.9, 0.6, rgb('#f3ecdd'), { k: K.plain, base }, 0.3)
        continue
      }
      m.side(rect(g), 0, 1.7, rgb('#ecaa84'), { k: K.plain, base })
      gable(m, g, 1.7, 0.36, 0.28, rgb('#3c4860'), rgb('#ecaa84'), { k: K.tile, base })
    }
  }

  /** 그 자리의 물 높이. 색지가 한 장 파이는 곳은 배가 넘는 동안 부드럽게 잇는다 */
  const afloat = (x: number, z: number) => {
    const d = deep[Math.floor(((z + 100) / 200) * M) * M + Math.floor(((x + 100) / 200) * M)]
    return -T * steps.slice(0, town.water.length - 1).reduce((a, s) => a + THREE.MathUtils.smoothstep(d, s - 1, s + 1), 1)
  }
  // 종이배
  const boats: P[] = []
  const fleet: { x: number; z: number; a: number; s: number; room: number }[] = []
  for (let i = 0; i < 900 && boats.length < 6 && far > 16; i++) {
    const [x, z] = [(hash(i, 31) - 0.5) * 180, (hash(i, 32) - 0.5) * 180]
    const dd = deep[Math.floor(((z + 100) / 200) * M) * M + Math.floor(((x + 100) / 200) * M)]
    if (dd < 8 || boats.some((q) => Math.hypot(q[0] - x, q[1] - z) < 34) || roads.some((r) => r.bridge && r.l.some((p, j) => j && near2(x, z, r.l[j - 1], p) < 7))) continue
    boats.push([x, z])
    fleet.push({ x, z, a: hash(i, 33) * 6.28, s: 1.45 + hash(i, 34) * 0.5, room: Math.min(6, dd - 5) })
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
    if (kind !== 'wood' && kind !== 'park' && (kind !== 'grass' || town.bare)) return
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
  // 계절 소품을 놓을 자리. 잔디나 모래밭이 먼저고, 눈사람은 빈 마당에도 세운다
  const lawns = raw.green.filter(([kind]) => kind in LAWN).map(([kind, p]) => ({ y: LAWN[kind], sand: kind === 'sand', p: poly(p) }))
  const spots: Place[] = []
  for (let i = 0; i < 5000 && spots.length < 60; i++) {
    const [x, z] = [(hash(i, 81) - 0.5) * 188, (hash(i, 82) - 0.5) * 188]
    if ([[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].some(([a, b]) => isTaken(x + a, z + b))) continue
    if (spots.some((q) => Math.hypot(q.x - x, q.z - z) < 9) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 2.6)) continue
    const lawn = lawns.findLast((g) => inPoly(x, z, g.p))
    spots.push({ x, z, y: lawn?.y ?? 0, on: lawn ? (lawn.sand ? 'sand' : 'lawn') : 'yard', r: hash(i, 83) })
  }
  const nooks = haunts(trees, (x, z) => !isTaken(x, z) && lawns.some((g) => !g.sand && inPoly(x, z, g.p)))
  const flies = glow(mat, nooks)
  const moths = flutter(mat, nooks)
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
  const extras = props(spots, sets[0], town.id === 'nara').map((g) => new THREE.Mesh(g, mat))
  // 자동차와 바람에 날리는 것. 하루 보기에서만 움직이고 평소에는 멈춰 있다
  const level = (w: { bridge: boolean; w: number; kind: string }) => (w.bridge ? (w.w > 1.5 ? 1.05 : 0.9) : LEVEL[w.kind] ?? 0.8)
  const drivers = cars(routes(roads, level))
  const traffic = new THREE.InstancedMesh(car(), mat, Math.max(1, drivers.length))
  traffic.count = drivers.length
  drivers.forEach((c, i) => traffic.setColorAt(i, new THREE.Color(c.bus ? pick(['#4f86c6', '#5fa777'], c.tint) : pick(['#fffaf0', '#e8604c', '#f4c84f', '#fffaf0', '#4a6fa5', '#f2a488'], c.tint))))
  // 걷는 사람. 외투, 머리와 다리, 우산이 한 사람이다
  const walkers = town.id === 'tall' ? [] : folk(roads, level)
  const dress = [coat(), head(), umbrella()].map((g) => { const x = new THREE.InstancedMesh(g, mat, Math.max(1, walkers.length)); x.count = walkers.length; return x })
  walkers.forEach((_, i) => [COATS, SKINS, COATS].forEach((set, k) => dress[k].setColorAt(i, new THREE.Color(pick(set, hash(i, 65 + k))))))
  const coachList = coaches(tracks)
  const train = new THREE.InstancedMesh(coach(), mat, Math.max(1, coachList.length))
  train.count = coachList.length
  coachList.forEach((c, i) => train.setColorAt(i, new THREE.Color(c.line.tram ? '#e8604c' : pick(['#5fa777', '#f6efe2', '#4f86c6', '#f4b83c'], c.tint))))
  // 대관람차. 바퀴는 돌고 칸은 늘 바로 매달린다
  const rims = new THREE.InstancedMesh(rotor(), mat, Math.max(1, wheels.length))
  const cabins = new THREE.InstancedMesh(cabin(), mat, Math.max(1, wheels.length * CABINS))
  rims.count = wheels.length
  cabins.count = wheels.length * CABINS
  for (let i = 0; i < cabins.count; i++) cabins.setColorAt(i, new THREE.Color(cabinTint(i)))
  const mills = raw.mills ?? []
  const sweeps = new THREE.InstancedMesh(vanes(), mat, Math.max(1, mills.length))
  sweeps.count = mills.length
  const flakes = new THREE.InstancedMesh(petal(), mat, FLAKES)
  const ships = new THREE.InstancedMesh(boat(), mat, Math.max(1, fleet.length))
  ships.count = fleet.length
  fleet.forEach((_, i) => ships.setColorAt(i, new THREE.Color(['#fdf9f1', '#f2856a', '#fdf9f1', '#f6cf78'][(i + 1) % 4])))
  // 종이새 한 무리. 동네 위를 크게 도는 길에서 가장 높은 지붕보다 조금 위로 난다
  const birds = new THREE.InstancedMesh(bird(), mat, BIRDS)
  const feathers = new THREE.InstancedMesh(wing(), mat, BIRDS * 2)
  for (let i = 0; i < BIRDS * 2; i++) { const c = new THREE.Color(i % BIRDS === 2 ? '#f6b06a' : '#fffaf0'); feathers.setColorAt(i, c); if (i < BIRDS) birds.setColorAt(i, c) }
  const sky = Math.min(58, Math.max(15, ...buildings.map((b) => { const [x, z] = middle(b.p[0]); return Math.abs(Math.hypot(x, z) - ROUND) < 13 ? b.h + 6 : 0 })))
  const flap = new THREE.Object3D()
  // 열기구가 도는 둘레(반지름 38~62)의 가장 높은 지붕 위로 띄운다. 아주 높은 동네에서는 탑 사이를 지나도 두고 본다
  const high = Math.min(50, Math.max(17, ...buildings.map((b) => { const [x, z] = middle(b.p[0]); const r = Math.hypot(x, z); return r > 36 && r < 64 ? b.h + 4 : 0 })))
  const balloons = TINTS.map((c) => new THREE.Mesh(balloon(c), mat))
  const sled = new THREE.Mesh(sleigh(), mat)
  const wild = geese(mat)
  const veil = aurora(mat)
  /** 골목을 걷는 눈 바로 앞. 여기 선 사람과 차는 화면을 가려서 숨긴다 */
  const inFace = (x: number, z: number, far: number) => { const e = uniforms.uEye.value; return e.z > 0 && Math.hypot(x - e.x, -z - e.y) < far }
  const drive = (t: number) => {
    balloons.forEach((b, i) => { const p = drift(i, t, high); b.position.set(p.x, p.y, p.z); b.rotation.set(p.lean, p.turn, p.lean) })
    for (let i = 0; i < BIRDS; i++) {
      const row = Math.ceil(i / 2) * (i % 2 ? 1 : -1) // 쐐기 모양으로 줄지어
      const a = t * 0.24 + 0.6 - Math.abs(row) * 0.1 - hash(i, 71) * 0.03
      const q = ROUND + row * 4.2
      o.position.set(Math.cos(a) * q, sky + Math.sin(t * 0.7 + i) * 1.2 + hash(i, 72) * 2, Math.sin(a) * q)
      o.rotation.set(0, -a - Math.PI / 2, 0)
      o.scale.setScalar(1.25)
      o.updateMatrix()
      birds.setMatrixAt(i, o.matrix)
      const beat = 0.3 + Math.sin(t * 7 + i * 1.3) * 0.55
      for (const k of [0, 1]) {
        flap.rotation.set(k ? beat : -beat, 0, 0)
        flap.scale.set(1, 1, k ? -1 : 1)
        flap.updateMatrix()
        feathers.setMatrixAt(i + k * BIRDS, flap.matrix.premultiply(o.matrix))
      }
    }
    birds.instanceMatrix.needsUpdate = feathers.instanceMatrix.needsUpdate = true
    // 배는 처음 자리에서 뱃머리 쪽으로 나갔다가 둥글게 돌아온다. 물가에 닿지 않을 만큼만
    fleet.forEach((b, i) => {
      const w = t * (0.16 + hash(i, 35) * 0.08)
      const r = b.room / 2
      const [u, v] = [Math.sin(w) * r, (1 - Math.cos(w)) * r]
      const [c, s] = [Math.cos(b.a), Math.sin(b.a)]
      const [x, z] = [b.x - u * c + v * s, b.z - u * s - v * c]
      o.position.set(x, afloat(x, z), -z)
      o.rotation.set(Math.sin(t * 1.7 + i) * 0.06 * Math.min(1, t), b.a + w, Math.sin(t * 1.3 + i * 2) * 0.05 * Math.min(1, t))
      o.scale.setScalar(b.s)
      o.updateMatrix()
      ships.setMatrixAt(i, o.matrix)
    })
    ships.instanceMatrix.needsUpdate = true
    drivers.forEach((c, i) => {
      const p = place(c, t)
      o.position.set(p.x, p.y, -p.z)
      o.rotation.set(0, p.turn, 0)
      const k = inFace(p.x, p.z, 4) ? 0.001 : Math.max(0.001, p.size) * (town.old ? 0.8 : 1)
      o.scale.set(k * (c.bus ? 1.75 : 1), k * (c.bus ? 1.45 : 1), k * (c.bus ? 1.15 : 1))
      o.updateMatrix()
      traffic.setMatrixAt(i, o.matrix)
    })
    traffic.instanceMatrix.needsUpdate = true
    walkers.forEach((c, i) => {
      const p = place(c, t)
      const gait = t * 7 * c.route.speed + i
      const moving = Math.min(1, t)
      o.position.set(p.x, p.y + Math.abs(Math.sin(gait)) * 0.07 * moving, -p.z)
      o.rotation.set(Math.sin(gait) * 0.07 * moving, p.turn, 0)
      // 건물을 지나는 길에서는 벽 너머로 사라졌다가 다시 나온다
      o.scale.setScalar(indoors(p.x, p.z) || inFace(p.x, p.z, 2.8) ? 0.001 : Math.max(0.001, p.size) * (0.95 + hash(i, 68) * 0.35) * (town.old ? 0.9 : 1))
      o.updateMatrix()
      for (const x of dress) x.setMatrixAt(i, o.matrix)
    })
    for (const x of dress) x.instanceMatrix.needsUpdate = true
    coachList.forEach((c, i) => {
      const p = ride(c, t)
      o.position.set(p.x, p.y + 0.02, -p.z)
      o.rotation.set(0, p.turn, p.lean, 'YXZ')
      o.scale.setScalar(Math.max(0.001, p.size) * (c.line.tram ? 0.85 : 1))
      o.updateMatrix()
      train.setMatrixAt(i, o.matrix)
    })
    o.rotation.order = 'XYZ'
    train.instanceMatrix.needsUpdate = true
    wheels.forEach(([cx, cy, turn, r, hub], i) => {
      const [x, y, z, R] = [cx * S, hub * S, -cy * S, r * S]
      o.position.set(x, y, z)
      o.rotation.set(0, turn, spin(t), 'YXZ')
      o.scale.setScalar(R)
      o.updateMatrix()
      rims.setMatrixAt(i, o.matrix)
      o.rotation.set(0, turn, 0, 'XYZ')
      for (let k = 0; k < CABINS; k++) {
        const a = spin(t) + (k / CABINS) * Math.PI * 2
        const u = Math.cos(a) * R * 1.0
        o.position.set(x + Math.cos(turn) * u, y + Math.sin(a) * R, z - Math.sin(turn) * u)
        o.updateMatrix()
        cabins.setMatrixAt(i * CABINS + k, o.matrix)
      }
    })
    mills.forEach(([cx, cy, turn, r, hub], i) => {
      o.position.set(cx * S, hub * S * town.lift, -cy * S)
      o.rotation.set(0, turn, blow(t, i), 'YXZ')
      o.scale.setScalar(r * S)
      o.updateMatrix()
      sweeps.setMatrixAt(i, o.matrix)
    })
    o.rotation.order = 'XYZ'
    sweeps.instanceMatrix.needsUpdate = true
    rims.instanceMatrix.needsUpdate = cabins.instanceMatrix.needsUpdate = true
    for (let i = 0; i < FLAKES; i++) {
      const fall = (hash(i, 91) + t * (0.035 + hash(i, 92) * 0.03)) % 1
      const sway = t * 0.9 + hash(i, 93) * 6.28
      o.position.set((hash(i, 94) - 0.5) * 208 + Math.sin(sway) * 3, 4 + (1 - fall) * 56, (hash(i, 95) - 0.5) * 208 + Math.cos(sway * 0.8) * 3)
      o.rotation.set(sway + hash(i, 96) * 6, sway * 0.7, hash(i, 97) * 6)
      o.scale.setScalar((1.5 + hash(i, 98) * 1.1) * Math.min(1, fall * 12, (1 - fall) * 12) + 0.001)
      o.updateMatrix()
      flakes.setMatrixAt(i, o.matrix)
    }
    flakes.instanceMatrix.needsUpdate = true
  }
  // 숨은 고양이. 첫 각도에서 얼굴이 비스듬히 보이게 앉는다
  const nook = town.id === 'tall' ? null : perch(town.id, buildings, spots)
  const kitty = new THREE.InstancedMesh(cat(town.id), mat, 1)
  kitty.count = nook ? 1 : 0
  const jump = (u: number) => {
    if (!nook) return
    const q = leap(u)
    o.position.set(nook.x, nook.y + 0.04 + q.y, -nook.z)
    o.rotation.set(0, Math.PI - (town.view.az * Math.PI) / 180 + (hash(town.id.length, 6) - 0.5) * 1.1 + q.turn, 0)
    o.scale.setScalar(CAT)
    o.updateMatrix()
    kitty.setMatrixAt(0, o.matrix)
    kitty.instanceMatrix.needsUpdate = true
  }
  jump(0)
  drive(0)
  const fire = fireworks(water)
  const storm = shower(mat, town.view.az, high)
  let floor: Ground | undefined
  let windy = true
  let cold = false
  let warm = false
  let fresh = false
  let mellow = false
  for (const x of [flakes, birds, feathers, ...balloons, sled, dress[2]]) x.visible = false
  const desk = new Paper()
  const D = 6000
  desk.quad([-D, deskY, D], [D, deskY, D], [D, deskY, -D], [-D, deskY, -D], rgb(town.desk), { k: K.desk })
  // 서비스 이름. 첫 각도에서 가장 앞에 오는 모서리 옆에, 넓은 화면용과 세로 화면용을 따로 세운다
  const signs = [sign(deskY + 0.55, town.view.az, 10), sign(deskY + 0.55, town.tall.az, 12.5)].map((s) => ({ mesh: new THREE.Mesh(s.m.geometry(), mat), front: s.front }))
  const table = new THREE.Mesh(desk.geometry(), mat)
  table.receiveShadow = true
  for (const x of [body, traffic, ...dress, train, rims, cabins, sweeps, ships, kitty, birds, feathers, ...balloons, sled, flies.mesh, moths.mesh, ...wild.meshes, veil.mesh, flakes, ...storm.meshes, ...meshes, ...extras, ...signs.map((s) => s.mesh)]) { x.castShadow = x.receiveShadow = true; x.customDepthMaterial = depth; x.frustumCulled = false }
  for (const x of [flies.mesh, wild.meshes[0], veil.mesh, ...storm.meshes]) x.castShadow = false
  flakes.castShadow = false // 책상에 떨어지는 그림자가 얼룩 같다
  group.add(fire.mesh)
  group.add(table, body, traffic, ...dress, train, rims, cabins, sweeps, ships, kitty, birds, feathers, ...balloons, sled, flies.mesh, moths.mesh, ...wild.meshes, veil.mesh, flakes, ...storm.meshes, ...meshes, ...extras, ...signs.map((s) => s.mesh))

  return {
    group, body, tops, drive, leap: jump, cat: nook && new THREE.Vector3(nook.x, nook.y + CAT * 1.4, -nook.z), unit: 1 / S,
    fire: fire.at,
    sled(hour, tall) {
      flies.at(warm ? hour : null)
      moths.at(fresh ? hour : null)
      const az = tall ? town.tall.az : town.view.az
      wild.at(mellow && town.id !== 'tall' ? hour : null, az, high)
      veil.at(cold && town.north ? hour : null, az, high)
      const p = cold && town.id !== 'tall' ? glide(hour, az, high) : null
      sled.visible = !!p
      if (p) { sled.position.set(p.x, p.y, p.z); sled.rotation.set(0, p.turn, p.tilt); sled.scale.setScalar(p.size + 0.001) }
    },
    shower: (hour, t) => { storm.at(windy ? null : hour, t); dress[2].visible = storm.meshes[0].visible },
    air(on) { flakes.visible = on && windy; for (const x of [birds, feathers, ...balloons]) x.visible = on },
    spot(face) {
      const b = spans.find(([a, z]) => face * 3 >= a && face * 3 < z)?.[2]
      if (!b) return null
      // 조각으로 나뉜 건물은 조각마다 이름이 다르게 적히기도 해서, 이름이 없으면 같은 자리의 다른 조각에서 찾는다
      const [cx, cz] = middle(b.p[0])
      const kin = b.name ? b : buildings.find((q) => q.name && inPoly(cx, cz, q.p))
      // 층층이 쌓은 탑은 한 층이 아니라 탑 전체의 높이를 말한다. 이름이 같고 위아래로 겹친 조각을 따라 모은다
      const pile = new Set([b, ...(kin ? [kin] : [])])
      if (kin) for (const a of pile) for (const q of buildings) if (q.name === kin.name && !pile.has(q) && (inPoly(...middle(a.p[0]), q.p) || inPoly(...middle(q.p[0]), a.p))) pile.add(q)
      return { no: b.id - seedBase, name: kin?.name ?? '', height: Math.max(...[...pile].map((q) => q.real)), solid: solidOf(b) }
    },
    roof(x, z) {
      let h = 0.6
      for (const b of [...buildings, ...mounds]) if (b.h > h && inPoly(x, z, b.p)) h = b.h
      if (h > 0.6) return h
      // 벽을 눌러 꽂은 깃발은 자리를 1m 로 반올림하면서 벽 밖으로 살짝 나가 있다. 땅에 묻히지 않게 그 건물 지붕에 세운다
      for (const b of buildings) if (b.h > h && toEdge(x, z, b.p[0]) < 1.6 * S) h = b.h
      return h
    },
    ground: () => (floor ??= footing(water, raw.walls.map(ring), roads, [...buildings, ...mounds].map((b) => b.p), trees)),
    sign(tall) { signs.forEach((s, i) => { s.mesh.visible = !!i === tall }); return signs[+tall].front },
    tris: m.idx.length / 3 + meshes.reduce((a, x) => a + (x.geometry.index!.count / 3) * x.count, 0),
    season(s) {
      uniforms.uGround.value = ground
      uniforms.uSnow.value = s === 'winter' ? 1 : 0
      GREENS[s].forEach((hex, i) => uniforms.uGreen.value[i].set(hex))
      const c = new THREE.Color()
      for (let i = 0; i < FLAKES; i++) flakes.setColorAt(i, c.set(pick(AIR[s], hash(i, 99))))
      if (flakes.instanceColor) flakes.instanceColor.needsUpdate = true
      windy = s !== 'summer'
      cold = s === 'winter'
      warm = s === 'summer'
      fresh = s === 'spring'
      mellow = s === 'autumn'
      extras.forEach((x, i) => { x.visible = SEASONS[i] === s })
      meshes.forEach((im, i) => {
        sets[i].forEach((t, j) => im.setColorAt(j, c.set(pick(TREES[s][t.wood ? 1 : 0], hash(j + i * 7, 51))).multiplyScalar(0.93 + t.r * 0.14)))
        if (im.instanceColor) im.instanceColor.needsUpdate = true
      })
    },
    dispose() { fire.dispose(); for (const x of [table, body, traffic, ...dress, train, rims, cabins, sweeps, ships, kitty, birds, feathers, ...balloons, sled, flies.mesh, moths.mesh, ...wild.meshes, veil.mesh, flakes, ...storm.meshes, ...meshes, ...extras, ...signs.map((s) => s.mesh)]) { x.geometry.dispose(); if (x instanceof THREE.InstancedMesh) x.dispose() } ground.dispose() },
  }
}

const middle = (r: Ring): P => { const [a, b, c, d] = bounds(r); return [(a + c) / 2, (b + d) / 2] }
const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter']
/** 소품을 놓는 풀밭과 그 높이 */
const LAWN: Record<string, number> = { park: 0.24, grass: 0.42, sand: 0.5 }
const FLAKES = 90
/** 고양이 크기 */
const CAT = 1
const BIRDS = 7
/** 새가 도는 길의 반지름 */
const ROUND = 46
/** 하루 보기에서 날리는 것: 꽃잎, 낙엽, 눈송이. 여름에는 날리는 대신 소나기가 지난다 */
const AIR: Record<Season, string[]> = { spring: ['#f9ccd5', '#f6b3c3', '#fbe3e6'], summer: ['#ffffff'], autumn: ['#e8843c', '#f0b03f', '#d2573a'], winter: ['#ffffff', '#f2f7fb'] }

/** 상자 두 개를 겹쳐 접은 자동차. +x 가 앞 */
function car() {
  const m = new Paper()
  const box = (x0: number, x1: number, w: number, y0: number, y1: number, c: V, lean = 0) => {
    const v = (x: number, y: number, z: number): V => [x, y, z]
    const [a, b] = [x0 + lean, x1 - lean]
    const k: Look = { k: K.plain }
    m.quad(v(x0, y0, w), v(x1, y0, w), v(b, y1, w), v(a, y1, w), c, k)
    m.quad(v(x1, y0, -w), v(x0, y0, -w), v(a, y1, -w), v(b, y1, -w), c, k)
    m.quad(v(x1, y0, w), v(x1, y0, -w), v(b, y1, -w), v(b, y1, w), c, k)
    m.quad(v(x0, y0, -w), v(x0, y0, w), v(a, y1, w), v(a, y1, -w), c, k)
    m.quad(v(a, y1, w), v(b, y1, w), v(b, y1, -w), v(a, y1, -w), paler(c, 0.35), k)
  }
  box(-0.95, 0.95, 0.44, 0.1, 0.55, [1, 1, 1])
  box(-0.62, 0.42, 0.38, 0.55, 0.98, [0.62, 0.72, 0.8], 0.14)
  // 앞등과 뒷등은 밤에 비친다(cell 2)
  for (const z of [-0.26, 0.26]) {
    m.quad([0.97, 0.24, z + 0.11], [0.97, 0.24, z - 0.11], [0.97, 0.44, z - 0.11], [0.97, 0.44, z + 0.11], [1.6, 1.45, 1.0], { k: K.plain, cell: 2 })
    m.quad([-0.97, 0.24, z - 0.11], [-0.97, 0.24, z + 0.11], [-0.97, 0.44, z + 0.11], [-0.97, 0.44, z - 0.11], [1.2, 0.3, 0.2], { k: K.plain, cell: 2 })
  }
  return m.geometry()
}
/** 접은 종이새의 몸. +x 가 머리 */
function bird() {
  const m = new Paper()
  const l: Look = { k: K.plain }
  for (const d of [0.16, -0.16]) {
    m.tri([1.5, 0.22, 0], [0.2, 0, d], [0.3, 0.34, 0], [1, 1, 1], l)
    m.tri([0.2, 0, d], [-1.5, 0.3, d * 2.2], [0.3, 0.34, 0], [0.95, 0.95, 0.96], l)
  }
  m.tri([1.5, 0.22, 0], [1.95, 0.1, 0], [1.4, 0.3, 0], [1.1, 0.62, 0.3], l)
  return m.geometry()
}
/** 새의 한쪽 날개. 몸 쪽(z=0)을 축으로 접힌다 */
function wing() {
  const m = new Paper()
  const l: Look = { k: K.plain }
  m.quad([0.7, 0.26, 0], [-0.6, 0.26, 0], [-0.5, 0.34, 1.2], [0.5, 0.34, 1.2], [1, 1, 1], l)
  m.tri([0.5, 0.34, 1.2], [-0.5, 0.34, 1.2], [-0.75, 0.16, 2.5], [0.9, 0.9, 0.93], l)
  return m.geometry()
}
/** 가운데를 접은 작은 종잇조각 */
function petal() {
  const m = new Paper()
  m.tri([-0.6, 0, 0], [0, 0.18, -0.36], [0.6, 0, 0], [1, 1, 1], { k: K.plain })
  m.tri([-0.6, 0, 0], [0.6, 0, 0], [0, 0.18, 0.36], [0.96, 0.96, 0.96], { k: K.plain })
  return m.geometry()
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
