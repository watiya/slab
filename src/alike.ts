// 두 동네가 얼마나 헷갈리는지. 사는 곳은 towns.ts, 겉모습은 looks.ts 에서 읽는다
import { LOOKS } from './looks'
import type { Likeness } from './quiz'
import type { Town, TownId } from './towns'

/** 한쪽을 골라도 맞는 말이 되는 짝. 이름이 서로를 품거나 모형의 땅이 겹친다 */
const SAME: TownId[][] = [
  ['eiffel', 'louvre'], ['eiffel', 'notredame'], ['manhattan', 'timessquare'], ['manhattan', 'brooklyn'], ['osaka', 'osakajo'], ['kyoto', 'kiyomizu'], ['venice', 'burano'],
  ['bukchon', 'gwanghwamun'], ['gwanghwamun', 'jeongdong'], ['jeongdong', 'myeongdong'], ['ikseon', 'changdeok'], ['daereung', 'gyochon'],
]
/** 대륙. 하와이는 미국 동네와 함께 묶는다 */
const land = (t: Town) => t.zone!.split('/')[0].replace('Pacific', 'America')

export function alike(a: Town, b: Town): Likeness {
  const place = a.region === b.region && a.nation === b.nation ? 0 : !a.nation && !b.nation ? 1 : a.nation && b.nation && land(a) === land(b) ? 1 : 2
  const [p, q] = [LOOKS[a.id], LOOKS[b.id]].map((s) => [...s].map(Number))
  // 지붕은 멀리서도 보여서 두 배로 친다. 볼거리는 닮은 정도에 넣지 않는다
  const look = [1, 1, 2, 1].reduce((s, w, i) => s + w * Math.abs(p[i] - q[i]), 0)
  return { place, look, twin: place === 0 && look === 0 && !p[4] && !q[4], same: SAME.some((s) => s.includes(a.id) && s.includes(b.id)) }
}
