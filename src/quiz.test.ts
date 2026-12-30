import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { alike } from './alike'
import { lookOf } from './look'
import { LOOKS } from './looks'
import { askLine, CHOICES, drawQuiz, firstSentence, LEVELS, ROUNDS, scoreText, topic } from './quiz'
import { TOWNS } from './towns'

/** 씨앗이 같으면 늘 같은 난수 */
const seeded = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 }
const ids = TOWNS.map((t) => t.id)

it('정답은 겹치지 않고, 보기는 서로 다르며 정답을 담는다', () => {
  for (let s = 0; s < 300; s++) {
    const q = drawQuiz(ids, seeded(s))
    expect(new Set(q.map((x) => x.answer)).size).toBe(ROUNDS)
    for (const { answer, choices } of q) {
      expect(new Set(choices).size).toBe(CHOICES)
      expect(choices).toContain(answer)
      expect(choices.every((c) => ids.includes(c))).toBe(true)
    }
  }
})

it('난수가 같으면 같은 문제, 다르면 다른 문제가 나온다', () => {
  expect(drawQuiz(ids, seeded(7))).toEqual(drawQuiz(ids, seeded(7)))
  expect(drawQuiz(ids, seeded(7))).not.toEqual(drawQuiz(ids, seeded(8)))
})

it('정답 자리는 한쪽으로 쏠리지 않고, 모든 동네가 정답으로 나온다', () => {
  const at = Array(CHOICES).fill(0)
  const seen = new Set<string>()
  const rand = seeded(1)
  for (let i = 0; i < 1000; i++) for (const { answer, choices } of drawQuiz(ids, rand)) { at[choices.indexOf(answer)]++; seen.add(answer) }
  for (const n of at) expect(Math.abs(n / 5000 - 1 / CHOICES)).toBeLessThan(0.03)
  expect(seen.size).toBe(ids.length)
})

it('난수가 양 끝값이어도, 동네가 겨우 다섯이어도 된다', () => {
  for (const r of [0, 1 - 2 ** -53]) expect(drawQuiz([1, 2, 3, 4, 5], () => r).every((q) => new Set(q.choices).size === CHOICES && q.choices.includes(q.answer))).toBe(true)
  expect(() => drawQuiz([1, 2, 3, 3, 3])).toThrow()
})

it('소개는 첫 문장만, 결과는 맞힌 개수대로', () => {
  expect(firstSentence('바다가 보이는 동네예요. 높이는 어림했어요.')).toBe('바다가 보이는 동네예요.')
  expect(TOWNS.every((t) => firstSentence(t.line).endsWith('.'))).toBe(true)
  expect([0, 3, 5].map(scoreText)).toEqual(['하나도 못 맞혔어요', '5개 중 3개 맞혔어요', '모두 맞혔어요'])
})

const pool = TOWNS.filter((t) => t.region !== '모아 보기')
const games = (n: number) => { const rand = seeded(5); return Array.from({ length: n }, () => drawQuiz(pool, rand, alike)) }

it('겉모습 표는 지금 자료로 잰 값과 같다. 실패하면 node scripts/looks.mjs', () => {
  expect(LOOKS).toEqual(Object.fromEntries(pool.map((t) => [t.id, Object.values(lookOf(JSON.parse(readFileSync(`public/data/${t.id}.json`, 'utf8')), t)).join('')])))
})

it('보기는 정답 가까이에서, 문제가 갈수록 비슷한 동네를 더 섞는다', () => {
  const all = games(200)
  const mean = LEVELS.map((_, i) => all.reduce((s, q) => s + q[i].alike, 0) / all.length)
  expect(mean.every((m, i) => Math.abs(m - LEVELS[i]) < 0.15)).toBe(true)
  // 정답만 멀리 떨어진 문제는 이웃이 없는 곳(기자, 시드니)에서만 나온다
  const lonely = all.flat().filter((q) => q.choices.every((t) => t === q.answer || alike(q.answer, t).place === 2))
  expect(lonely.every((q) => ['Africa', 'Australia'].includes(q.answer.zone?.split('/')[0] ?? ''))).toBe(true)
  // 끝까지 가를 거리가 있게 쌍둥이는 하나까지
  expect(all.flat().every((q) => q.choices.filter((t) => t !== q.answer && alike(q.answer, t).twin).length < 2)).toBe(true)
})

it('둘 다 맞는 말이 되는 짝은 함께 내지 않고, 답으로 나온 동네는 다시 보기로 쓰지 않는다', () => {
  for (const q of games(200)) q.forEach(({ choices }, i) => {
    expect(choices.some((a) => choices.some((b) => a !== b && alike(a, b).same))).toBe(false)
    expect(q.slice(0, i).some((x) => choices.includes(x.answer))).toBe(false)
  })
})

it('비슷한 수에 맞춰 어디를 볼지 일러 주고, 이름에 맞는 조사를 붙인다', () => {
  expect(new Set([0, 1, 2, 3].map(askLine)).size).toBe(3)
  expect(['판교', '신촌', '서울역'].map(topic)).toEqual(['판교는', '신촌은', '서울역은'])
})
