import { describe, expect, it } from 'vitest'
import { ride, sleigh } from './sleigh'

describe('겨울밤 썰매', () => {
  it('밤에만 뜨고 왼쪽에서 오른쪽으로 간다', () => {
    expect(ride(14, 200, 20)).toBeNull()
    expect(ride(24, 200, 20)).toBeNull()
    const [a, b] = [ride(20, 180, 20)!, ride(23, 180, 20)!]
    expect(a.x).toBeLessThan(b.x) // 남쪽에서 보면 오른쪽은 동쪽(+x)
    expect(Math.min(a.y, b.y)).toBeGreaterThan(20)
  })
  it('순록이 가는 쪽을 본다', () => {
    const [a, b] = [ride(21, 37, 20)!, ride(21.1, 37, 20)!]
    const d = Math.hypot(b.x - a.x, b.z - a.z)
    expect((b.x - a.x) / d).toBeCloseTo(Math.cos(a.turn))
    expect(-(b.z - a.z) / d).toBeCloseTo(Math.sin(a.turn))
  })
  it('모양이 있다', () => expect(sleigh().index!.count).toBeGreaterThan(600))
})
