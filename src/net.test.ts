import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import type { Ring } from './geo'
import { net, PAGE, pdf, plain, type Solid } from './net'

const solid = (o: Partial<Solid> = {}): Solid => ({ ring: [[0, 0], [8, 0], [8, 5], [0, 5]], h: 6, rise: 0, out: 0, wall: '#fff', roof: '#eee', cell: 1.5, ...o })
const inPage = (n: ReturnType<typeof net>) => [...n.faces.map((f) => f.at), ...n.tabs].flat().every(([x, y]) => x >= 5 && y >= 40 && x <= PAGE.w - 5 && y <= PAGE.h - 12)

it('네모 건물은 벽 넷과 지붕 하나로 펴지고 종이 안에 들어간다', () => {
  const n = net(solid())
  expect(n.faces).toHaveLength(5)
  expect(n.tabs).toHaveLength(4 + n.pieces - 1)
  expect(inPage(n)).toBe(true)
})
it('맞배지붕 집은 짧은 벽 위에 세모가 붙고 지붕 가운데를 접는다', () => {
  const n = net(solid({ rise: 1.5, out: 0.3 }))
  expect(n.faces.filter((f) => f.at.length === 5)).toHaveLength(2)
  expect(inPage(n)).toBe(true)
})
it('실제 동네의 건물이 모두 한 장에 들어가고 조각이 겹치지 않는다', () => {
  for (const id of ['jamsil', 'bukchon', 'marine', 'worldcup']) {
    const raw = JSON.parse(readFileSync(`public/data/${id}.json`, 'utf8'))
    const S = 100 / raw.half
    for (const b of raw.buildings) {
      const f: number[] = b[4][0]
      const ring: Ring = []
      for (let i = 0; i < f.length; i += 2) ring.push([f[i] * S, f[i + 1] * S])
      const n = net(solid({ ring, h: Math.max(0.3, (b[0] - b[1]) * S), rise: b[2] & 1 ? 0.6 : 0, out: b[2] & 1 ? 0.2 : 0 }))
      expect(inPage(n), `${id} ${b.at(-1)}`).toBe(true)
      expect(plain(ring).length).toBeLessThanOrEqual(14)
      const box = (r: Ring) => [Math.min(...r.map((p) => p[0])), Math.min(...r.map((p) => p[1])), Math.max(...r.map((p) => p[0])), Math.max(...r.map((p) => p[1]))]
      const lid = box(n.faces.at(-1)!.at)
      for (const t of [...n.tabs, ...n.faces.slice(0, -1).map((x) => x.at)]) {
        const q = box(t)
        expect(q[0] < lid[2] - 0.01 && q[2] > lid[0] + 0.01 && q[1] < lid[3] - 0.01 && q[3] > lid[1] + 0.01, `${id} ${b.at(-1)} 겹침`).toBe(false)
      }
    }
  }
})
it('돔과 뾰족지붕은 고깔로 펴지고, 부챗살 길이가 처마에서 꼭지까지의 거리와 같다', () => {
  const n = net(solid({ ring: [[0, 0], [6, 0], [6, 6], [0, 6]], tip: 4 }))
  const cone = n.faces.at(-1)!.at
  expect(cone).toHaveLength(6)
  for (const p of cone.slice(1)) expect(Math.hypot(p[0] - cone[0][0], p[1] - cone[0][1]) / n.scale).toBeCloseTo(Math.hypot(3, 3, 4))
  for (let i = 2; i < cone.length; i++) expect(Math.hypot(cone[i][0] - cone[i - 1][0], cone[i][1] - cone[i - 1][1]) / n.scale).toBeCloseTo(6)
  expect(inPage(n)).toBe(true)
  for (const id of ['moscow', 'giza', 'bangkok', 'florence']) {
    const raw = JSON.parse(readFileSync(`public/data/${id}.json`, 'utf8'))
    for (const [i, , eave] of raw.crowns) {
      const b = raw.buildings[i]
      const ring: Ring = []
      for (let k = 0; k < b[4][0].length; k += 2) ring.push([b[4][0][k] / 60, b[4][0][k + 1] / 60])
      expect(inPage(net(solid({ ring, h: Math.max(0.3, (eave - b[1]) / 60), tip: Math.max(0.3, (b[0] - eave) / 60) }))), `${id} ${i}`).toBe(true)
    }
  }
})
it('고깔은 평지붕과 같은 쪽으로 펴지고, 낮은 지붕도 날개를 오릴 틈이 남는다', () => {
  const ring: Ring = [[0, 0], [9, 0], [9, 4], [0, 6]]
  const turn = (r: Ring) => Math.sign(r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * y }, 0))
  expect(turn(net(solid({ ring, tip: 5 })).faces.at(-1)!.at)).toBe(turn(net(solid({ ring })).faces.at(-1)!.at))
  const low = net(solid({ ring: [[0, 0], [6, 0], [6, 6], [0, 6]], tip: 0.1 })).faces.at(-1)!.at
  const at = (p: Ring[number]) => Math.atan2(p[1] - low[0][1], p[0] - low[0][0])
  const gap = Math.abs(at(low.at(-1)!) - at(low[1]))
  expect(Math.min(gap, Math.PI * 2 - gap)).toBeGreaterThan(0.25)
})
it('PDF 의 자리표가 실제 자리와 맞는다', () => {
  const b = pdf(new Uint8Array([255, 216, 255, 217]), 10, 14)
  const s = Array.from(b, (c) => String.fromCharCode(c)).join('')
  expect(s.startsWith('%PDF-1.4')).toBe(true)
  const xref = Number(s.match(/startxref\n(\d+)/)![1])
  expect(s.slice(xref, xref + 4)).toBe('xref')
  ;[...s.slice(xref).matchAll(/(\d{10}) 00000 n/g)].forEach((m, i) => expect(s.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`)).toBe(true))
})
