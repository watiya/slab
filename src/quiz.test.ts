import { expect, it } from 'vitest'
import { CHOICES, drawQuiz, firstSentence, ROUNDS, scoreText } from './quiz'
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
