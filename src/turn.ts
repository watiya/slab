// 옆선을 한 바퀴 돌려 접은 탑(CN 타워, 동방명주). 자료의 조각은 곧은 기둥뿐이라 허리와 공이 살지 않는다
import { K } from './paper'
import { Paper, paler, rgb, type V } from './sheet'

/** 자리(10cm)와 옆선. 한 단마다 [반지름, 높이, 그 위 면의 색] (10cm). 끝은 기운 탑이 1m 오를 때 동쪽과 북쪽으로 밀리는 거리(m) */
export type Turn = [number, number, [number, number, string][], [number, number]?]

const SIDES = 14

/** 꼭대기 자리를 돌려준다 */
export function turn(m: Paper, [x, y, line, [ex, ny] = [0, 0]]: Turn, S: number, lift: number): V {
  const [cx, cz] = [x * S, -y * S]
  const at = (i: number, [r, h]: [number, number, string]): V => { const a = (i / SIDES) * Math.PI * 2; return [cx + (Math.cos(a) * r + h * ex) * S, h * S * lift, cz + (Math.sin(a) * r - h * ny) * S] }
  for (let j = 1; j < line.length; j++) {
    const [p, q] = [line[j - 1], line[j]]
    const col = rgb(p[2])
    const look = { k: K.edge, base: [cx, p[1] * S * lift, cz, 0.35] as [number, number, number, number] }
    for (let i = 0; i < SIDES; i++) {
      const c = i % 2 ? col : paler(col, 0.22)
      if (q[0] === 0) m.tri(at(i, p), at(i + 1, p), at(i, q), c, look)
      else if (p[0] === 0) m.tri(at(i, p), at(i + 1, q), at(i, q), c, look)
      else m.quad(at(i, p), at(i + 1, p), at(i + 1, q), at(i, q), c, look)
    }
  }
  const top = line.at(-1)![1] * S
  return [cx + top * ex, top * lift, cz - top * ny]
}
