import { expect, test } from 'vitest'
import { FOLDS, STRIPS, stripAt } from './aurora'

test('오로라는 밤에만 지붕보다 높이 뜬다', () => {
  expect(stripAt(0, 0, 14, 200, 20)).toBeNull()
  expect(stripAt(0, 0, 18.5, 200, 20)).toBeNull()
  for (let f = 0; f < FOLDS; f++) for (let i = 0; i < STRIPS; i++) {
    const s = stripAt(f, i, 22, 200, 20)!
    expect(s.y).toBeGreaterThan(20 + 2) // 지붕 끝 20
    expect(s.tall).toBeGreaterThan(0)
  }
})
