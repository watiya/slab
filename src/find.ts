// 동네 찾기: 이름, 묶음과 나라 이름, 소개 글, 초성으로 거르고 가까운 차례로 세운다. 화면은 main.ts 가 맡는다
import { firstSentence } from './quiz'

export type Findable = { name: string; region: string; line: string; nation?: string }

const CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ']
const JUNG = 'ㅏ ㅐ ㅑ ㅒ ㅓ ㅔ ㅕ ㅖ ㅗ ㅗㅏ ㅗㅐ ㅗㅣ ㅛ ㅜ ㅜㅓ ㅜㅔ ㅜㅣ ㅠ ㅡ ㅡㅣ ㅣ'.split(' ')
const JONG = ' ㄱ ㄲ ㄱㅅ ㄴ ㄴㅈ ㄴㅎ ㄷ ㄹ ㄹㄱ ㄹㅁ ㄹㅂ ㄹㅅ ㄹㅌ ㄹㅍ ㄹㅎ ㅁ ㅂ ㅂㅅ ㅅ ㅆ ㅇ ㅈ ㅊ ㅋ ㅌ ㅍ ㅎ'.split(' ')
/** 자판에 따라 초성 둘이 한 글자로 붙는다 */
const PAIRS: Record<string, string> = { ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ' }

const plain = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, '')
const split = (c: string) => {
  const n = c.charCodeAt(0) - 0xac00
  return n >= 0 && n < 11172 ? [CHO[Math.floor(n / 588)], JUNG[Math.floor(n / 28) % 21], JONG[n % 28]] : [PAIRS[c] ?? c]
}
/** 자판에서 누르는 차례: 잠실 → ㅈㅏㅁㅅㅣㄹ */
const keys = (s: string) => [...s].flatMap(split).join('')
/** 첫소리만: 잠실 → ㅈㅅ */
const initials = (s: string) => [...s].map((c) => split(c)[0]).join('')
/** 아직 다 치지 않은 글자도 맞는지. 「잠시」는 「잠실」로 가는 길이다 */
const onTheWay = (text: string, q: string) => [...text].some((_, i) => keys(text.slice(i)).startsWith(keys(q)))
/** 어느 소개나 「동네예요」로 끝나고 뒤에는 높이를 어림했다는 말이 붙으니, 찾는 데는 빼고 본다 */
const about = (line: string) => plain(firstSentence(line)).replace(/동네예요\.$/, '')

/** 작을수록 가깝다. 맞지 않으면 Infinity */
function rank(t: Findable, q: string) {
  const [name, region, nation] = [plain(t.name), plain(t.region), plain(t.nation ?? '')]
  if (/^[ㄱ-ㅎ]+$/.test(q)) {
    const [k, n] = [keys(q), initials(name)]
    return n.startsWith(k) ? 0 : n.includes(k) ? 2 : initials(region).includes(k) || initials(nation).includes(k) ? 3 : Infinity
  }
  if (name.startsWith(q)) return 0
  if (keys(name).startsWith(keys(q))) return 1
  if (name.includes(q)) return 2
  if (region.includes(q) || nation.includes(q)) return 3
  return about(t.line).includes(q) ? 4 : Infinity
}

/** 맞는 동네를 가까운 차례로. 빈 글이면 모두 그대로 */
export function find<T extends Findable>(towns: readonly T[], text: string): T[] {
  const q = plain(text)
  if (!q) return [...towns]
  // 「부산 바다」처럼 띄어 쓴 낱말은 저마다 맞으면 된다
  const words = text.trim().split(/\s+/).map(plain)
  const ranked = (score: (t: T) => number) => towns.map((t) => ({ t, k: score(t) })).filter((x) => x.k < Infinity).sort((a, b) => a.k - b.k).map((x) => x.t)
  const hits = ranked((t) => Math.min(rank(t, q), Math.max(...words.map((w) => rank(t, w)))))
  return hits.length ? hits : ranked((t) => ([t.name, t.region, t.nation ?? ''].some((s) => onTheWay(plain(s), q)) || onTheWay(about(t.line), q) ? 0 : Infinity))
}
