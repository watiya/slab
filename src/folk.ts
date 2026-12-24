// 골목과 산책로를 오가는 종이 사람. 소나기가 오면 우산을 편다
import { chain, type Car, type Way } from './cars'
import { hash } from './geo'
import { K } from './paper'
import { Paper, rgb, type Look, type V } from './sheet'

export const FOLK = 300
const PATHS = new Set(['footway', 'path', 'pedestrian', 'living_street', 'residential', 'service', 'unclassified'])
export const COATS = ['#e8604c', '#f4b83c', '#4f86c6', '#5fa777', '#fffaf0', '#c06a8c', '#f2a488', '#3f5a78']
export const SKINS = ['#ffffff', '#f6dcc4', '#d8ab86', '#fff3e4']

/** 긴 길부터 드문드문. 사람만 다니는 길에는 조금 더 많이 */
export function folk(ways: Way[], level: (w: Way) => number, max = FOLK): Car[] {
  const lines = [true, false].flatMap((foot) => chain(ways.filter((w) => PATHS.has(w.kind) && w.l.length > 1 && /foot|path|ped/.test(w.kind) === foot), level).map((r) => ({ ...r, foot })))
  const spots = lines.filter((r) => r.len > 6).flatMap((route, i) => {
    const n = Math.max(1, Math.round(route.len / (route.foot ? 7 : 11)))
    return Array.from({ length: n }, (_, k): Car => {
      const id = i * 40 + k
      return { route: { ...route, speed: 0.8 + hash(id, 61) * 0.5 }, dir: hash(id, 62) > 0.5 ? 1 : -1, from: ((k + 0.2 + hash(id, 63) * 0.6) / n) * route.len, bus: false, tint: hash(id, 64) }
    })
  })
  // 길이 많은 동네에서는 고르게 솎는다
  return spots.length <= max ? spots : Array.from({ length: max }, (_, i) => spots[Math.floor((i * spots.length) / max)])
}

const L: Look = { k: K.plain }
/** 옆선(반지름, 높이)을 돌려 접는다 */
function turned(m: Paper, line: [number, number][], n: number, col: (i: number, j: number) => V, x = 0, z = 0) {
  const p = (i: number, [r, h]: [number, number]): V => [x + Math.cos((i / n) * 6.2832) * r, h, z + Math.sin((i / n) * 6.2832) * r]
  for (let i = 0; i < n; i++) for (let j = 1; j < line.length; j++) {
    const [a, b, c, d] = [p(i + 1, line[j - 1]), p(i, line[j - 1]), p(i, line[j]), p(i + 1, line[j])]
    if (line[j][0] < 0.01) m.tri(a, b, c, col(i, j), L)
    else if (line[j - 1][0] < 0.01) m.tri(a, c, d, col(i, j), L)
    else m.quad(a, b, c, d, col(i, j), L)
  }
}
/** 외투. 색은 사람마다 입힌다 */
export function coat() {
  const m = new Paper()
  turned(m, [[0, 0.3], [0.33, 0.3], [0.14, 1.04], [0, 1.06]], 6, () => [1, 1, 1])
  return m.geometry()
}
/** 다리와 머리 */
export function head() {
  const m = new Paper()
  const [skin, hair, leg] = [rgb('#f7d9bd'), rgb('#54403a'), rgb('#4a4f63')]
  for (const z of [-0.11, 0.11]) turned(m, [[0.07, 0], [0.07, 0.34]], 4, () => leg, 0, z)
  turned(m, [[0, 1], [0.2, 1.1], [0.23, 1.3], [0.16, 1.46], [0, 1.51]], 8, (i, j) => (j > 2 || (j === 2 && i > 1 && i < 6) ? hair : skin))
  return m.geometry()
}
export function umbrella() {
  const m = new Paper()
  turned(m, [[0.02, 0.8], [0.02, 1.6]], 4, () => rgb('#f1e6d4'), 0.16)
  turned(m, [[0, 1.68], [0.72, 1.52], [0.72, 1.56], [0.4, 1.8], [0, 1.9]], 8, (i) => (i % 2 ? [1, 1, 1] : [0.9, 0.9, 0.9]), 0.16)
  return m.geometry()
}
