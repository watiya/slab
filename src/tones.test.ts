import { expect, it } from 'vitest'
import { TONES, toned, type Tone } from './tones'

const light = (h: string, t: Tone) => { const c = toned(h, t); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b }

it('색종이는 원래 색 그대로다', () => { expect(toned('#d9654a', 'plain').getHexString()).toBe('d9654a') })

it('어느 종이로 바꿔도 밝고 어두운 차례는 남는다', () => {
  for (const t of Object.keys(TONES) as Tone[]) {
    const v = ['#235f92', '#d0694a', '#f6d98a', '#fdf6e6'].map((h) => light(h, t))
    expect(v).toEqual([...v].sort((a, b) => a - b))
  }
})
