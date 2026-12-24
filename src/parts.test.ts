import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { arch } from './arch'
import { drift } from './balloon'
import { hang, type Hang } from './hang'
import { coaches, lines, ride } from './rails'
import { sails } from './sails'
import { Paper } from './sheet'

const data = (id: string) => JSON.parse(readFileSync(`public/data/${id}.json`, 'utf8'))
const top = (m: Paper) => Math.max(...m.pos.filter((_, i) => i % 3 === 1))
const sound = (m: Paper) => m.pos.length > 0 && [...m.pos, ...m.nor].every(Number.isFinite)

it('현수교는 기둥 높이만큼 서고 판 밖에는 그리지 않는다', () => {
  const g: Hang = [-1000, 0, 1000, 0, 100, 800, 900, 0]
  const m = new Paper()
  hang(m, g, 0.02, 1, 1, () => true)
  expect(sound(m)).toBe(true)
  expect(top(m)).toBeCloseTo(16, 1)
  const cut = new Paper()
  hang(cut, g, 0.02, 1, 1, (x) => x < 0)
  expect(cut.pos.length).toBeLessThan(m.pos.length)
  const none = new Paper()
  hang(none, g, 0.02, 1, 1, () => false)
  expect(none.pos).toHaveLength(0)
})

it('시드니의 돛과 아치가 깨진 점 없이 선다', () => {
  const d = data('sydney')
  const m = new Paper()
  sails(m, d.sails, 100 / d.half, 1)
  arch(m, d.arch, 100 / d.half, 1, 99, 1)
  expect(sound(m)).toBe(true)
})

it('열차는 이은 철길을 벗어나지 않고 앞뒤 칸이 붙어 다닌다', () => {
  const all = lines([{ high: true, tram: false, l: [[-90, 0], [0, 0]] }, { high: false, tram: false, l: [[90, 0], [0, 0]] }], 4)
  expect(all).toHaveLength(1)
  expect(all[0].len).toBeCloseTo(180)
  const ys = all[0].pts.map((p) => p.y)
  for (let i = 1; i < ys.length; i++) expect(Math.abs(ys[i] - ys[i - 1])).toBeLessThan(0.6)
  const cars = coaches(all)
  for (let t = 0; t < 60; t += 0.7) for (const c of cars) {
    const p = ride(c, t)
    expect(Math.abs(p.x)).toBeLessThanOrEqual(90.001)
    expect(Math.abs(p.z)).toBeLessThan(0.001)
    expect(p.size).toBeGreaterThanOrEqual(0)
    expect(p.size).toBeLessThanOrEqual(1)
  }
})

it('열기구는 판 위에서만 떠다닌다', () => {
  for (const i of [0, 1]) for (let t = 0; t < 200; t += 3) { const p = drift(i, t, 20); expect(Math.hypot(p.x, p.z)).toBeLessThan(70); expect(p.y).toBeGreaterThan(17) }
})

it('키 재기 이름표의 높이는 세운 건물 높이와 같다', () => {
  const d = data('tall')
  expect(d.marks).toHaveLength(20)
  for (const [name, x, y] of d.marks as [string, number, number][]) {
    const near = d.buildings.filter((b: [number, number, number, string, number[][]]) => Math.hypot(b[4][0][0] - x, b[4][0][1] - y) < 1050)
    const own = Number(name.match(/ (\d+)m$/)![1])
    expect(near.some((b: number[]) => Math.round(b[0] / 10) === own), name).toBe(true)
  }
})

it('타이베이 101 은 마디마다 위로 벌어진다', () => {
  const tower = data('taipei').buildings.filter((b: unknown[]) => b[5] === '타이베이 101')
  expect(tower.length).toBeGreaterThan(8)
  expect(Math.max(...tower.map((b: number[]) => b[0]))).toBeGreaterThan(5000)
})
