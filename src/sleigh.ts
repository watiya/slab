// 겨울밤 하늘을 나는 종이 썰매. 순록 셋이 끌고, 시각에 따라 첫 각도의 왼쪽에서 오른쪽으로 건너간다
import { hash } from './geo'
import { K } from './paper'
import { Paper, paler, rgb, type Look, type V } from './sheet'

/** 하늘에 떠 있는 동안(시) */
export const NIGHT = [19, 24] as const
const WIDE = 78
const SCALE = 2.7

/** h 시의 자리. az 는 동네의 첫 각도, high 는 지붕 위로 띄울 높이. 떠 있지 않은 시각이면 null */
export function ride(h: number, az: number, high: number) {
  const u = (h - NIGHT[0]) / (NIGHT[1] - NIGHT[0])
  if (u <= 0 || u >= 1) return null
  const a = (az * Math.PI) / 180
  const [rx, rz] = [-Math.cos(a), -Math.sin(a)] // 화면의 오른쪽
  const along = (u * 2 - 1) * WIDE
  const rise = Math.cos((u - 0.5) * Math.PI)
  return {
    x: rx * along - Math.sin(a) * 8, z: rz * along + Math.cos(a) * 8,
    y: high + 6 + rise * 9,
    turn: Math.atan2(-rz, rx), tilt: (0.5 - u) * 0.5,
    size: SCALE * Math.min(1, u * 9, (1 - u) * 9),
  }
}

/** +x 를 보고 나는 썰매와 순록 */
export function sleigh() {
  const m = new Paper()
  const l: Look = { k: K.plain, cell: 2 } // 밤하늘에 묻히지 않게 열기구처럼 속불이 비친다
  const lit: Look = { k: K.plain, cell: 2 }
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: V, k = l) => {
    m.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], c, k)
    m.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], c, k)
    m.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], c, k)
    m.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], c, k)
    m.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], paler(c, 0.25), k)
    m.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], c, k)
  }
  /** 옆모습 한 장을 z 만큼 띄워 앞뒤로 댄다 */
  const cut = (line: [number, number][], z: number, c: V) => { for (let i = 1; i < line.length - 1; i++) m.tri([...line[0], z] as V, [...line[i], z] as V, [...line[i + 1], z] as V, c, l) }
  const [red, gold, brown, cream] = [rgb('#d9493c'), rgb('#ffd35c'), rgb('#c98d5a'), rgb('#fff6e4')]
  // 썰매 몸통: 뒤가 높은 배 모양 옆판 둘과 바닥, 앞판, 등판
  const side: [number, number][] = [[-2.2, 0.8], [1.5, 0.8], [2.1, 1.5], [1.2, 1.7], [-0.9, 1.8], [-2.6, 2.9]]
  for (const z of [-0.8, 0.8]) cut(side, z, red)
  for (const [[x0, y0], [x1, y1]] of [[side[0], side[1]], [side[1], side[2]], [side[5], side[0]]]) m.quad([x0, y0, 0.8], [x1, y1, 0.8], [x1, y1, -0.8], [x0, y0, -0.8], paler(red, 0.12), l)
  // 금색 날과 버팀
  for (const z of [-0.7, 0.7]) {
    const run: [number, number][] = [[-2.8, 0.2], [2, 0.2], [2.7, 0.55], [2.75, 1.1]]
    for (let i = 1; i < run.length; i++) { const [[a, b], [c, d]] = [run[i - 1], run[i]]; m.quad([a, b, z - 0.09], [c, d, z - 0.09], [c, d, z + 0.09], [a, b, z + 0.09], gold, l); m.quad([a, b - 0.09, z], [c, d - 0.09, z], [c, d + 0.09, z], [a, b + 0.09, z], gold, l) }
    for (const x of [-1.5, 1]) box(x - 0.07, x + 0.07, 0.2, 0.8, z - 0.07, z + 0.07, gold)
  }
  // 선물 꾸러미와 탄 사람
  box(-2, -0.9, 1, 2.6, -0.65, 0.1, rgb('#3d8f74')); box(-1.9, -1, 1, 2.2, 0.12, 0.68, rgb('#4f86c6')); box(-1.75, -1.1, 2.6, 3.15, -0.5, -0.05, gold)
  box(-0.4, 0.5, 1, 2.6, -0.45, 0.45, red); box(-0.42, 0.52, 1.75, 1.95, -0.47, 0.47, cream)
  box(-0.2, 0.42, 2.6, 3.15, -0.31, 0.31, rgb('#f3c9a5')); box(0.1, 0.55, 2.45, 2.85, -0.33, 0.33, cream)
  box(-0.27, 0.49, 3.12, 3.3, -0.38, 0.38, cream)
  const hat: V[] = [[-0.2, 3.3, 0.31], [0.42, 3.3, 0.31], [0.42, 3.3, -0.31], [-0.2, 3.3, -0.31]]
  hat.forEach((p, i) => m.tri(p, hat[(i + 1) % 4], [-0.4, 4.05, 0], red, l))
  // 순록 셋. 다리를 앞뒤로 뻗고 난다. 맨 앞은 코가 빨갛게 켜진다
  for (let i = 0; i < 3; i++) {
    const x = 4.6 + i * 3.1
    const y = 0.9 + i * 0.12
    box(x - 0.95, x + 0.8, y + 0.6, y + 1.35, -0.33, 0.33, brown)
    box(x + 0.6, x + 0.98, y + 1.1, y + 2.1, -0.2, 0.2, brown)
    box(x + 0.65, x + 1.5, y + 1.8, y + 2.25, -0.22, 0.22, paler(brown, 0.15))
    box(x + 1.46, x + 1.72, y + 1.92, y + 2.16, -0.12, 0.12, i === 2 ? (rgb('#ff5a45').map((v) => v * 3) as V) : rgb('#5b3b2a'), i === 2 ? lit : l)
    box(x - 1.15, x - 0.93, y + 1.1, y + 1.45, -0.1, 0.1, cream)
    box(x + 0.02, x + 0.24, y + 0.58, y + 1.38, -0.36, 0.36, red)
    for (const z of [-0.24, 0.24]) {
      for (const [a, d] of [[0.6, 0.75], [-0.75, -0.75]]) m.quad([x + a - 0.13, y + 0.7, z], [x + a + 0.13, y + 0.7, z], [x + a + d + 0.08, y - 0.15, z], [x + a + d - 0.08, y - 0.15, z], paler(brown, -0.1), l)
      const horn: [number, number][] = [[0.8, 2.2], [0.5, 3], [0.75, 3.45]]
      for (let j = 1; j < 3; j++) { const [[a, b], [c, d]] = [horn[j - 1], horn[j]]; m.quad([x + a - 0.06, y + b, z], [x + a + 0.06, y + b, z], [x + c + 0.06, y + d, z * 1.8], [x + c - 0.06, y + d, z * 1.8], cream, l) }
      m.quad([x + 0.6, y + 2.7, z * 1.4], [x + 0.6, y + 2.84, z * 1.4], [x + 1.1, y + 3.15, z * 1.6], [x + 1.1, y + 3.05, z * 1.6], cream, l)
    }
  }
  for (const z of [-0.36, 0.36]) m.quad([1.9, 1.5, z], [1.9, 1.6, z], [10.9, 2.15, z], [10.9, 2.05, z], gold, l)
  // 뒤로 흩어지는 별 가루
  const dust = gold.map((v) => v * 3) as V
  for (let i = 0; i < 16; i++) {
    const [x, y, z] = [-3.4 - i * 0.62, 1.2 - i * 0.07 + (hash(i, 3) - 0.5) * 1.5, (hash(i, 5) - 0.5) * 2]
    const d = 0.3 * (1 - i / 20)
    for (const [u, v] of [[d, 0], [0, d]]) { m.tri([x - u, y, z - v], [x + u, y, z + v], [x, y + d * 1.4, z], dust, lit); m.tri([x + u, y, z + v], [x - u, y, z - v], [x, y - d * 1.4, z], dust, lit) }
  }
  return m.geometry()
}
