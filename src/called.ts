// 건물 쪽지에 적을 제목과 내용. 자료(OSM)에 있는 것과 거기서 잰 것만 쓰고, 어림한 값은 「약」을 붙인다
import { area, bounds, inPoly, toEdge, type P, type Poly, type Ring } from './geo'
import type { Raw } from './model'

/** 자료의 building 값을 우리말로. 여기 없는 값은 종류를 적지 않는다 */
const KINDS: Record<string, string> = {
  house: '주택', detached: '주택', semidetached_house: '주택', terrace: '주택', residential: '주택', bungalow: '주택', villa: '주택',
  apartments: '아파트', dormitory: '기숙사', hotel: '호텔',
  commercial: '상업용 건물', retail: '상가 건물', office: '사무용 건물', industrial: '공장 건물', warehouse: '창고', kiosk: '매점',
  school: '학교 건물', university: '대학 건물', college: '대학 건물', kindergarten: '유치원', hospital: '병원 건물', public: '공공건물', civic: '공공건물', government: '관공서',
  church: '교회 건물', cathedral: '성당', chapel: '예배당', temple: '사찰 건물', shrine: '신사 건물', mosque: '모스크', synagogue: '유대교 회당',
  train_station: '역 건물', museum: '박물관', parking: '주차장', garage: '차고', garages: '차고', greenhouse: '온실', bridge: '다리 건물', rock: '바위',
  roof: '지붕만 있는 곳',
}
export type Fact = { label: string; value: string }
export type Called = { title: string; facts: Fact[] }

/** 이 안이면 「옆」, 저 안이면 「근처」(m) */
const BESIDE = 15
const NEAR = 120
/** 24동, A, 101 처럼 어디 것인지 모를 이름. 동네 이름과 종류를 앞에 붙이고, 다른 건물의 길잡이로는 쓰지 않는다 */
const bare = (n: string) => /^(\d+|[A-Za-z])\s?동?$/.test(n)
const vague = (n: string) => bare(n) || n.length < 2 || n.length > 14 || !/[A-Za-z]|\p{Script=Hangul}/u.test(n) || /^(본|신|구|별|동|서|남|북|안|바깥)(관|채)$|동$|호$|^(체육관|강당|관리사무소|화장실|주차장|경비실|창고|상가|정문|후문)$/.test(n)

type Lot = { name: string; p: Poly; c: P }
type Book = { lots: Lot[]; guides: Lot[] }
const books = new WeakMap<Raw, Book>()
const middle = (r: Ring): P => { const [a, b, c, d] = bounds(r); return [(a + c) / 2, (b + d) / 2] }
function open(raw: Raw) {
  let book = books.get(raw)
  if (!book) {
    const lots = raw.buildings.map((b): Lot => {
      const last = b.at(-1)
      const p = ((b[4] as number[][]).map((f) => f.reduce<Ring>((r, v, i) => { if (i % 2) r.at(-1)![1] = v; else r.push([v, 0]); return r }, [])))
      return { name: b.length > 5 && typeof last === 'string' ? last : '', p, c: middle(p[0]) }
    })
    book = { lots, guides: lots.filter((l) => l.name && !vague(l.name)) }
    books.set(raw, book)
  }
  return book
}

/** 가장 가까운 이름 있는 곳. 거리는 벽에서 벽까지가 아니라 이 건물 가운데에서 그 건물 벽까지 잰다 */
function guide(raw: Raw, me: Lot): { name: string; far: number } | null {
  const [x, y] = me.c
  const half = Math.min(...me.p[0].map(([u, v]) => Math.hypot(u - x, v - y)))
  let best: { name: string; far: number } | null = null
  const look = (name: string, far: number) => { if (far <= NEAR && (!best || far < best.far)) best = { name, far } }
  for (const g of open(raw).guides) if (Math.hypot(g.c[0] - x, g.c[1] - y) < 5000) look(g.name, inPoly(x, y, g.p) ? 0 : Math.max(0, toEdge(x, y, g.p[0]) - half) / 10)
  for (const [name, u, v] of raw.marks) look(name, Math.hypot(u - x, v - y) / 10)
  return best
}

/** i 는 자료의 건물 차례, name 과 height 는 같은 자리의 다른 조각까지 보고 찾은 이름과 높이(m, 모르면 0) */
export function called(raw: Raw, i: number, town: string, name: string, height: number, abroad = false): Called {
  const b = raw.buildings[i]
  const me = open(raw).lots[i]
  const kind = KINDS[b[3] as string] ?? ''
  const noun = b[3] === 'roof' ? '건물' : kind || '건물'
  // 「여의도 3동」은 행정동으로 읽혀서 종류를 사이에 넣는다
  let title = bare(name) ? `${town} ${noun} ${name}` : name
  if (!title) {
    const g = guide(raw, me)
    title = g ? `${g.name} ${g.far <= BESIDE ? '옆' : '근처'} ${noun}` : `${town} ${noun}`
  }
  const facts: Fact[] = []
  if (kind && !title.includes(kind)) facts.push({ label: '종류', value: kind })
  facts.push({ label: '높이', value: height ? tall(height) : '자료에 없어 크기로 어림했어요' })
  const m2 = floor(raw, i)
  if (m2) facts.push({ label: '바닥 넓이', value: `약 ${m2.toLocaleString('ko')}m²${abroad ? '' : ` (${Math.round(m2 / 3.3058).toLocaleString('ko')}평)`}` })
  return { title, facts }
}

/** 이름 있는 곳이 이보다 적은 동네에서만 이름 없는 건물로 채운다 */
const ENOUGH = 12
/** 키보드로 차례로 고를 곳. 이름표 자리, 이름 있는 건물을 큰 것부터 n 곳까지. at 은 자료 좌표 */
export function standouts(raw: Raw, n: number): { name: string; at: P }[] {
  const lots = open(raw).lots
    .map((l, i) => ({ name: l.name, at: l.c, big: Math.abs(area(l.p[0])) * Math.max(1, Number(raw.buildings[i][0])) }))
    .sort((a, b) => b.big - a.big)
  const named = new Map<string, P>(raw.marks.map(([name, x, y]) => [name, [x, y]]))
  for (const l of lots) if (l.name && !named.has(l.name)) named.set(l.name, l.at)
  const list = [...named].map(([name, at]) => ({ name, at }))
  return [...list, ...lots.filter((l) => !l.name).slice(0, Math.max(0, ENOUGH - list.length)).map(({ name, at }) => ({ name, at }))].slice(0, n)
}

/** 층수는 한 층을 3.3m 로 본 어림. 아주 높은 건물은 층마다 높이가 달라 적지 않는다 */
export const tall = (m: number) => (m < 100 && m >= 3 ? `${Math.round(m)}m, 약 ${Math.max(1, Math.round(m / 3.3))}층 높이` : `${Math.round(m)}m`)

/** 땅에 닿은 바닥 넓이(m²). 여러 조각으로 나뉜 건물은 한 조각만 재게 되니 적지 않는다 */
function floor(raw: Raw, i: number) {
  const { lots } = open(raw)
  const me = lots[i]
  const kind = raw.buildings[i][3]
  if (raw.buildings[i][1] || kind === 'rock' || kind === 'tower') return 0
  if (lots.some((q, j) => j !== i && Math.hypot(q.c[0] - me.c[0], q.c[1] - me.c[1]) < 3000 && (inPoly(me.c[0], me.c[1], q.p) || inPoly(q.c[0], q.c[1], me.p)))) return 0
  return Math.round(me.p.reduce((s, r, k) => s + (k ? -1 : 1) * Math.abs(area(r)), 0) / 100)
}
