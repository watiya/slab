// 종이 열기구. 색지 열두 폭을 이어 붙이고 바구니를 매단다. 하루 보기에서만 천천히 떠간다
import { K } from './paper'
import { Paper, rgb, type Look, type V } from './sheet'

const GORES = 12
/** 풍선 옆선(반지름, 높이). 바구니 바닥이 0 */
const LINE = [[0.95, 3.1], [2.1, 4.5], [3.15, 6.2], [3.55, 7.9], [3.2, 9.5], [2.05, 10.8], [0, 11.4]] as const
export const TINTS = [['#e8604c', '#fff6e4', '#f4c84f'], ['#4f86c6', '#fff6e4', '#8cc7c1']] as const

export function balloon([a, b, belt]: readonly [string, string, string]) {
  const m = new Paper()
  const soft: Look = { k: K.plain, cell: 2 } // 밤에는 속불이 비친다
  const at = (i: number, r: number, y: number): V => { const w = (i / GORES) * Math.PI * 2; return [Math.cos(w) * r, y, Math.sin(w) * r] }
  for (let i = 0; i < GORES; i++) for (let j = 1; j < LINE.length; j++) {
    const [[r0, y0], [r1, y1]] = [LINE[j - 1], LINE[j]]
    const col = rgb(j === 3 ? belt : i % 2 ? a : b)
    if (r1) m.quad(at(i + 1, r0, y0), at(i, r0, y0), at(i, r1, y1), at(i + 1, r1, y1), col, soft)
    else m.tri(at(i + 1, r0, y0), at(i, r0, y0), at(i, r1, y1), col, soft)
  }
  const [wood, rope]: [V, V] = [rgb('#c98d55'), rgb('#8a6748')]
  const plain: Look = { k: K.plain }
  const box = (k: number, r: number, y: number): V => { const w = ((k + 0.5) * Math.PI) / 2; return [Math.cos(w) * r, y, Math.sin(w) * r] }
  for (let k = 0; k < 4; k++) {
    m.quad(box(k + 1, 0.75, 0), box(k, 0.75, 0), box(k, 0.95, 1.15), box(k + 1, 0.95, 1.15), wood, plain)
    const [p, q] = [box(k, 0.92, 1.1), box(k, 0.95, 3.15)]
    m.quad([p[0] - 0.06, p[1], p[2]], [p[0] + 0.06, p[1], p[2]], [q[0] + 0.06, q[1], q[2]], [q[0] - 0.06, q[1], q[2]], rope, plain)
  }
  m.quad(box(0, 0.75, 0), box(1, 0.75, 0), box(2, 0.75, 0), box(3, 0.75, 0), wood, plain)
  return m.geometry()
}

/** t 초 뒤의 자리. 새와 반대쪽으로 천천히 돌며 오르내린다 */
export function drift(i: number, t: number, high: number) {
  const a = 2.4 + i * 2.7 - t * 0.055
  const r = 58 - i * 16
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: high + i * 5 + Math.sin(t * 0.5 + i * 2) * 1.6, turn: a + t * 0.05, lean: Math.sin(t * 0.6 + i) * 0.04 }
}
