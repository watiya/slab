// 오페라하우스 지붕. 뾰족한 돛 모양 껍데기를 색지로 접어 받침 위에 앞뒤로 겹쳐 세운다
import { K } from './paper'
import { Paper, paler, rgb, type Look, type V } from './sheet'

/** 자료의 돛 한 장(10cm): 뒤 끝 가로·세로, 앞 가로·세로, 반폭, 받침 높이, 돛 높이 */
export type Sail = [number, number, number, number, number, number, number]

const [NU, NV] = [5, 4]

export function sails(m: Paper, all: Sail[], S: number, lift: number) {
  const [white, inner] = [rgb('#fffaf0'), rgb('#d9b98f')]
  all.forEach(([bx, bz, fx, fz, half, y0, h], n) => {
    const len = Math.hypot(fx - bx, fz - bz) * S
    const d = [(fx - bx) * S / len, (fz - bz) * S / len]
    // u 는 뒤 끝에서 앞 입까지, v 는 등마루에서 발까지. 등마루가 앞으로 더 나온다
    const at = (u: number, v: number, side: number, k = 1): V => {
      const a = len * (u * 1.12 - 0.24 * u * v)
      const o = side * half * k * S * Math.sin((u * Math.PI) / 2) * v
      const y = (y0 + h * k * Math.sin((u * Math.PI) / 2.15) * (1 - v ** 1.45)) * S * lift
      return [bx * S + d[0] * a - d[1] * o, y, -(bz * S + d[1] * a + d[0] * o)]
    }
    const l: Look = { k: K.plain, base: [bx * S, 0, -bz * S, 0.3 + (n % 4) * 0.05] }
    // 재질이 양면이라 겉과 속을 살짝 띄운다. 속은 밤에 불빛이 비친다
    for (const k of [1, 0.94]) for (const side of [-1, 1]) for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const col = k < 1 ? inner : rgb('#fffaf0', -((i + j) % 2) * 0.03)
      const [a, b, c, e] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([x, y]) => at(x / NU, y / NV, side, k))
      const tri = (p: V, q: V, r: V) => (side * (k < 1 ? -1 : 1) > 0 ? m.tri(p, q, r, col, k < 1 ? { ...l, cell: 2 } : l) : m.tri(p, r, q, col, k < 1 ? { ...l, cell: 2 } : l))
      tri(a, b, c)
      if (i) tri(a, c, e)
    }
    // 입 가장자리에 종이 두께를 댄다
    for (const side of [-1, 1]) for (let j = 0; j < NV; j++) {
      const [p, q] = [at(1, j / NV, side), at(1, (j + 1) / NV, side)]
      const t = 0.16
      const shift = (v: V): V => [v[0] + d[0] * t, v[1], v[2] - d[1] * t]
      const e = { ...l, k: K.edge }
      m.quad(p, q, shift(q), shift(p), paler(white, 0.2), e)
    }
  })
}
