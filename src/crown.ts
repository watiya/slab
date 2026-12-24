// 돔, 양파, 뾰족지붕, 종 모양 불탑, 처마가 들린 목탑 지붕. 바닥 둘레를 가운데로 오므리며 한 단씩 접어 올린다
import type { P, Ring } from './geo'
import { Paper, paler, type Look, type V } from './sheet'

/** 옆선: 바닥 둘레의 몇 배인지, 지붕 높이의 몇 배인지 */
const LINES: [number, number][][] = [
  [[1, 0], [0.97, 0.26], [0.86, 0.52], [0.66, 0.76], [0.36, 0.93], [0, 1]],
  [[0.94, 0], [1.16, 0.16], [1.14, 0.32], [0.8, 0.5], [0.36, 0.66], [0.13, 0.8], [0, 1]],
  [[1.05, 0], [0, 1]],
  [[0.92, 0], [0.86, 0.1], [0.74, 0.11], [0.72, 0.2], [0.6, 0.21], [0.56, 0.32], [0.42, 0.44], [0.24, 0.5], [0.24, 0.55], [0.14, 0.57], [0.07, 0.78], [0, 1]],
  [[1.12, 0], [1.1, 0.1], [0.72, 0.42], [0.42, 0.8], [0.16, 1], [0, 1]],
]

/** 점이 많은 둥근 둘레는 접힌 면이 보이게 솎는다 */
function thin(r: Ring): Ring {
  const n = r.length
  return n <= 18 ? r : Array.from({ length: 12 }, (_, i) => r[Math.round((i * n) / 12) % n])
}

/** 불탑은 바닥이 네모나 별 모양이어도 둥글게 접는다 */
function round(ring: Ring, [cx, cz]: P): Ring {
  const R = ring.reduce((s, [x, z]) => s + Math.hypot(x - cx, z - cz), 0) / ring.length
  return Array.from({ length: 12 }, (_, i) => [cx + Math.cos((i / 6) * Math.PI) * R * 0.95, cz + Math.sin((i / 6) * Math.PI) * R * 0.95])
}

export function crown(m: Paper, ring: Ring, [cx, cz]: P, y0: number, y1: number, shape: number, col: V, l: Look) {
  const r = shape === 3 ? round(ring, [cx, cz]) : thin(ring)
  const line = LINES[shape] ?? LINES[2]
  const at = ([x, z]: P, [k, h]: [number, number]): V => [cx + (x - cx) * k, y0 + (y1 - y0) * h, -(cz + (z - cz) * k)]
  // 접힌 면이 살아 보이게 한 폭씩 번갈아 밝힌다
  const light = paler(col, 0.16)
  r.forEach((a, i) => {
    const b = r[(i + 1) % r.length]
    const c = i % 2 ? light : col
    for (let j = 1; j < line.length; j++) {
      if (line[j][0] < 0.01) m.tri(at(a, line[j - 1]), at(b, line[j - 1]), at(a, line[j]), c, l)
      else m.quad(at(a, line[j - 1]), at(b, line[j - 1]), at(b, line[j]), at(a, line[j]), c, l)
    }
  })
}
