import { expect, test } from 'vitest'
import { showerAt } from './shower'

test('소나기는 한낮에만 오고, 무지개는 비가 그친 뒤 서서 밤 전에 걷힌다', () => {
  for (const h of [5, 9, 11, 20, 24, 29]) expect(showerAt(h)).toEqual({ cloud: 0, rain: 0, bow: 0 })
  expect(showerAt(14)).toEqual({ cloud: 1, rain: 1, bow: 0 })
  expect(showerAt(17)).toEqual({ cloud: 0, rain: 0, bow: 1 })
  // 구름 없이 비만 오는 때는 없다
  for (let h = 5; h < 29; h += 0.1) if (showerAt(h).rain > 0.01) expect(showerAt(h).cloud).toBeGreaterThan(0)
})
