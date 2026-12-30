// 고르는 판의 묶음. 자료(towns.ts)의 차례와 region 은 그대로 두고, 81곳이 한데 있던 「다른 나라」만 여기서 다시 나눈다
import { REGIONS, TOWNS, type Town } from './towns'

export const SCOPES = ['우리나라', '다른 나라'] as const
export type Scope = (typeof SCOPES)[number]
/** tab 은 묶음 이름 줄의 이름(여러 묶음이 한 이름을 나눠 쓴다). scope 가 없으면 어느 쪽에서나 끝에 선다 */
export type Group = { name: string; tab: string; scope?: Scope; nations?: string[] }

const abroad = (name: string, nations: string, tab = name): Group => ({ name, tab, scope: '다른 나라', nations: nations.split(' ') })
/** 묶음 안에서는 나라를 적은 차례로 세워 같은 나라가 붙어 있게 한다 */
export const GROUPS: Group[] = [
  ...REGIONS.slice(0, 4).map((name): Group => ({ name, tab: name, scope: '우리나라' })),
  abroad('일본', '일본'),
  abroad('아시아', '중국 대만 싱가포르 태국 베트남 말레이시아 캄보디아 인도 아랍에미리트'),
  abroad('서유럽', '프랑스 독일 영국 네덜란드 오스트리아 벨기에 스위스', '유럽'),
  abroad('남유럽', '이탈리아 스페인 포르투갈 그리스 크로아티아 몰타 튀르키예', '유럽'),
  abroad('북유럽과 동유럽', '덴마크 스웨덴 핀란드 에스토니아 라트비아 러시아 폴란드 체코 헝가리', '유럽'),
  abroad('아메리카', '미국 캐나다 멕시코'),
  abroad('그 밖의 나라', '호주 이집트'),
  { name: '모아 보기', tab: '모아 보기' },
]

type Placed = { region: string; nation?: string }
/** 화면에 적는 나라 이름. 「튀르키예 터키」처럼 달리 부르는 이름이 붙은 것은 앞의 것만 */
export const nationOf = (t: Placed) => t.nation?.split(' ')[0]
export const groupOf = (t: Placed) => GROUPS.find((g) => (g.nations ? g.nations.includes(nationOf(t) ?? '') : g.name === t.region))
/** 찾기에 쓰는 묶음 이름. 일본도 아시아로 찾아진다 */
export const areaOf = (t: Placed) => { const g = groupOf(t); return g?.nations ? `${g.name} ${g.tab === '일본' ? '아시아' : g.tab}` : '' }

export const townsIn = (g: Group): Town[] => {
  const all = TOWNS.filter((t) => groupOf(t) === g)
  return g.nations ? g.nations.flatMap((n) => all.filter((t) => nationOf(t) === n)) : all
}
/** 고르는 판에 늘어선 차례. 이전·다음과 틀어 두기도 이 차례로 넘어간다 */
export const ORDER: Town[] = GROUPS.flatMap(townsIn)
export const countIn = (scope: Scope) => GROUPS.filter((g) => g.scope === scope).reduce((n, g) => n + townsIn(g).length, 0)
