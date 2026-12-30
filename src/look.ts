// 동네의 겉모습을 한눈에 들어오는 몇 가지로 줄인다. 맞히기 보기를 고를 때 쓴다.
// 브라우저는 모든 동네 자료를 받지 않으니 scripts/looks.mjs 가 미리 재어 src/looks.ts 에 적는다
import type { Town } from './towns'

/** 높은 건물(0 거의 없음, 1 몇 채, 2 숲), 물(0 없음, 1 개울과 강, 2 바다나 큰 강), 옛 집과 숲(0, 1), 이 동네만의 볼거리(0, 1) */
export type Look = { towers: number; water: number; old: number; wood: number; mark: number }

type Rings = number[][]
type Data = { half: number; buildings: [number, number, number, string, Rings, ...unknown[]][]; water: Rings[]; green: [string, Rings][] } & Record<string, unknown>
const ring = (r: number[]) => { let a = 0; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length; a += r[i] * r[j + 1] - r[j] * r[i + 1] } return Math.abs(a) / 2 }
const area = (list: Rings[]) => list.reduce((s, [out, ...holes]) => s + ring(out) - holes.reduce((h, r) => h + ring(r), 0), 0)
/** 따로 접은 볼거리. 돔이나 담장은 흔해서 세지 않는다 */
const MARKS = ['turns', 'wheels', 'arch', 'hangs', 'sails', 'mounds', 'mills', 'castle', 'henge']
const step = (v: number, some: number, many: number) => (v >= many ? 2 : v >= some ? 1 : 0)

export function lookOf(d: Data, t: Town): Look {
  const [all, count] = [(2 * d.half) ** 2, d.buildings.length]
  const high = d.buildings.filter((b) => b[0] >= 600).length
  const old = !!t.old || !!t.thatch || d.buildings.filter((b) => b[2] & 1).length >= count * 0.15
  return {
    // 옛 동네의 60m 는 성당 탑이나 바위 언덕이라 높은 건물로 치지 않는다
    towers: old ? 0 : step(high, 4, 25),
    water: step(area(d.water) / all, 0.04, 0.2),
    old: +old,
    wood: +(area(d.green.map((g) => g[1])) / all >= 0.45),
    mark: +(MARKS.some((k) => (d[k] as unknown[] | undefined)?.length) || d.buildings.some((b) => b[0] >= 3000)),
  }
}
