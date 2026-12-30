// 동네 맞히기: 문제 뽑기와 결과 글. 화면은 main.ts 가 맡는다
export const ROUNDS = 5
export const CHOICES = 4
/** alike 는 정답을 뺀 보기 셋 가운데 겉모습이 닮은 동네 수 */
export type Question<T> = { answer: T; choices: T[]; alike: number }
/** place 는 사는 곳(0 같은 묶음이나 나라, 1 나라 안이나 같은 대륙, 2 그보다 멂), look 은 겉모습 차이(1 까지 닮음),
 *  twin 은 가를 거리가 없는 짝, same 은 둘 다 맞는 말이 되는 짝 */
export type Likeness = { place: number; look: number; twin: boolean; same: boolean }
/** 문제마다 섞는 닮은 동네 수. 첫 문제는 눈에 띄는 것으로 풀고, 마지막은 넷이 모두 닮는다 */
export const LEVELS = [1, 1, 2, 2, 3]
const close = (l: Likeness) => l.look <= 1

function shuffle<T>(list: readonly T[], rand: () => number) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** 정답은 서로 겹치지 않고, 보기 넷은 서로 다르며 정답이 꼭 들어 있다.
 *  보기는 늘 정답 가까이에서 고르고, 겉모습은 LEVELS 만큼만 닮게 한다 */
export function drawQuiz<T>(pool: readonly T[], rand: () => number = Math.random, likeness: (a: T, b: T) => Likeness = () => ({ place: 0, look: 0, twin: false, same: false })): Question<T>[] {
  const all = [...new Set(pool)]
  if (all.length < Math.max(ROUNDS, CHOICES)) throw new Error('동네가 모자라요')
  // 닮은 동네가 적은 곳은 쉬우니 먼저 낸다
  const rivals = (t: T) => all.filter((o) => { const l = likeness(t, o); return o !== t && l.place < 2 && close(l) }).length
  const answers = shuffle(all, rand).slice(0, ROUNDS).map((t) => ({ t, n: rivals(t) })).sort((a, b) => a.n - b.n).map((x) => x.t)
  const shown = new Set<T>()
  return answers.map((answer, at) => {
    const others: T[] = []
    while (others.length < CHOICES - 1) {
      const want = others.length < LEVELS[at]
      const costs = shuffle(all.filter((t) => t !== answer && !others.includes(t)), rand).map((t) => {
        const l = likeness(answer, t)
        const mates = [answer, ...others].map((o) => likeness(o, t))
        return { t, cost: l.place
          + (l.place === 2 ? 10 : 0)
          + (want ? (close(l) ? 0 : l.look * 2) : (close(l) ? 5 : 0))
          + (shown.has(t) ? 3 : 0)
          // 쌍둥이는 하나까지만. 이미 답으로 나온 동네는 지워지는 보기라 되도록 쓰지 않는다
          + (l.twin && others.some((o) => likeness(answer, o).twin) ? 40 : 0)
          + (answers.indexOf(t) >= 0 && answers.indexOf(t) < at ? 60 : 0)
          + (mates.some((m) => m.same) ? 1000 : 0) }
      })
      // 가장 싼 하나만 고르면 늘 같은 보기가 나오니 비슷한 값끼리는 아무나
      const least = Math.min(...costs.map((c) => c.cost))
      others.push(costs.find((c) => c.cost <= least + 1)!.t)
    }
    for (const t of [answer, ...others]) shown.add(t)
    return { answer, choices: shuffle([answer, ...others], rand), alike: others.filter((t) => close(likeness(answer, t))).length }
  })
}

/** 문제 아래 한 줄. 닮은 동네가 많을수록 어디를 볼지 일러 준다 */
export const askLine = (alike: number) => alike >= CHOICES - 1 ? '넷이 모두 비슷한 동네예요. 길과 건물 모양까지 봐 주세요.' : alike > 1 ? '비슷한 동네가 섞여 있어요. 물과 지붕을 먼저 보세요.' : '모형을 돌려 보고 아래에서 골라 주세요.'

/** 이름에 은, 는을 붙인다 */
export const topic = (name: string) => name + ((name.charCodeAt(name.length - 1) - 0xac00) % 28 ? '은' : '는')

/** 소개 글의 첫 문장. 높이를 어림했다는 말은 뺀다 */
export const firstSentence = (line: string) => /^.*?[.!?](?=\s|$)/su.exec(line)?.[0] ?? line

export const scoreText = (right: number) => (right === ROUNDS ? '모두 맞혔어요' : right ? `${ROUNDS}개 중 ${right}개 맞혔어요` : '하나도 못 맞혔어요')
