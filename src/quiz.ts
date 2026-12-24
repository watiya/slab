// 동네 맞히기: 문제 뽑기와 결과 글. 화면은 main.ts 가 맡는다
export const ROUNDS = 5
export const CHOICES = 4
export type Question<T> = { answer: T; choices: T[] }

function shuffle<T>(list: readonly T[], rand: () => number) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** 정답은 서로 겹치지 않고, 보기 넷은 서로 다르며 정답이 꼭 들어 있다 */
export function drawQuiz<T>(pool: readonly T[], rand: () => number = Math.random): Question<T>[] {
  const all = [...new Set(pool)]
  if (all.length < Math.max(ROUNDS, CHOICES)) throw new Error('동네가 모자라요')
  return shuffle(all, rand).slice(0, ROUNDS).map((answer) => ({
    answer,
    choices: shuffle([answer, ...shuffle(all.filter((t) => t !== answer), rand).slice(0, CHOICES - 1)], rand),
  }))
}

/** 소개 글의 첫 문장. 높이를 어림했다는 말은 뺀다 */
export const firstSentence = (line: string) => /^.*?[.!?](?=\s|$)/su.exec(line)?.[0] ?? line

export const scoreText = (right: number) => (right === ROUNDS ? '모두 맞혔어요' : right ? `${ROUNDS}개 중 ${right}개 맞혔어요` : '하나도 못 맞혔어요')
