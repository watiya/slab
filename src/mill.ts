// 풍차. 몸통은 옆선을 돌려 접고(turn), 날개 넷은 따로 만들어 하루 보기에서 돈다
import { K } from './paper'
import { Paper, rgb, type Look, type V } from './sheet'
import { bar } from './wheel'

/** 자료의 풍차(10cm): 굴대 끝 가로·세로, 날개 면의 방향(라디안), 날개 길이, 굴대 높이 */
export type Mill = [number, number, number, number, number]

/** 날개 넷. 길이 1, 굴대가 원점, xy 면에 선다 */
export function vanes() {
  const m = new Paper()
  const l: Look = { k: K.plain }
  const [spar, cloth, lath] = [rgb('#8a5a3c'), rgb('#fffaf0'), rgb('#e8604c')]
  for (let i = 0; i < 4; i++) {
    const [c, s] = [Math.cos((i * Math.PI) / 2), Math.sin((i * Math.PI) / 2)]
    const at = (u: number, v: number, z = 0): V => [c * u - s * v, s * u + c * v, z]
    const flat = (a: V, b: V, d: V, e: V, col: V) => m.quad(a, b, d, e, col, l) // 종이는 앞뒤가 다 보인다
    bar(m, at(0, 0, 0.03), at(1, 0, 0.03), 0.022, spar, l)
    flat(at(0.2, 0.02), at(0.98, 0.02), at(0.98, 0.21, -0.03), at(0.2, 0.21, -0.03), cloth)
    flat(at(0.2, 0.21, -0.03), at(0.98, 0.21, -0.03), at(0.98, 0.25, -0.035), at(0.2, 0.25, -0.035), lath)
    flat(at(0.2, -0.07, 0.012), at(0.98, -0.07, 0.012), at(0.98, -0.02), at(0.2, -0.02), lath)
  }
  bar(m, [0, 0, -0.42], [0, 0, 0.09], 0.055, spar, l)
  m.quad([-0.055, -0.055, 0.09], [0.055, -0.055, 0.09], [0.055, 0.055, 0.09], [-0.055, 0.055, 0.09], lath, l)
  return m.geometry()
}

/** t 초 뒤 i 번째 풍차의 날개 각도. 한 바퀴에 16초쯤, 풍차마다 멈춘 자리가 다르다 */
export const blow = (t: number, i: number) => -(t * 0.4 + 0.35 + i * 0.53)
