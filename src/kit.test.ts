import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { bounds } from './geo'
import { parts, sheets } from './kit'

const raw = JSON.parse(readFileSync('public/data/marine.json', 'utf8'))
const picks = [7, 9, 8, 6, 3, 4, 0, 5].map((i) => ({ i, name: String(i), wall: '#fff', roof: '#eee', blunt: i === 0 || i === 5, curl: [7, 8, 9].includes(i) ? 2 : undefined }))
const all = parts(raw, picks, 2.4)

it('벽 길이가 바닥판 자리와 지붕의 변 길이와 같다', () => {
  for (const p of all) p.walls.forEach((w, i) => {
    const j = (i + 1) % p.ring.length
    expect(Math.hypot(p.ring[j][0] - p.ring[i][0], p.ring[j][1] - p.ring[i][1]) * 2.4).toBeCloseTo(w)
    expect(Math.hypot(p.lid[j][0] - p.lid[i][0], p.lid[j][1] - p.lid[i][1])).toBeCloseTo(w)
  })
})
it('모든 변이 손으로 접을 길이다', () => {
  for (const p of all.filter((x) => !x.curl)) expect(Math.min(...p.walls), p.name).toBeGreaterThanOrEqual(4.5)
})
it('건물 띠와 지붕이 하나도 빠지지 않고 종이 안에 놓인다', () => {
  const s = sheets(all, '마린시티', '')
  expect(new Set(s.flatMap((x) => x.parts)).size).toBe(all.length)
  for (const p of all) { const [, , w, h] = bounds(p.lid); expect(Math.max(p.w, w)).toBeLessThanOrEqual(194); expect(Math.max(p.tall, h)).toBeLessThanOrEqual(245) }
})
it('제니스는 네 갈래가 남고, 골 네 곳만 접는다', () => {
  for (const p of all.filter((x) => x.curl)) {
    expect(p.folds.filter(Boolean), p.name).toHaveLength(4)
    expect(p.folds[0]).toBe(true)
  }
})
