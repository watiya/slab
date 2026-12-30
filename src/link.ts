// 주소에 담는 것(동네, 시각, 계절, 종이, 깃발)과 이 브라우저에 남기는 깃발
import { HOURS, type Season } from './light'
import { isTone, type Tone } from './tones'
import { TOWNS, type TownId } from './towns'

/** x, y 는 동네 자료와 같은 10cm 정수. got 은 링크로 받은 깃발이라 이 브라우저에 남기지 않는다 */
export type Flag = { x: number; y: number; name: string; got?: true }
export type View = { town: TownId; hour: number; season: Season; tone?: Tone; flags: Flag[] }
export const FLAGS = 5
export const NAME_MAX = 10
const SEASON: Season[] = ['spring', 'summer', 'autumn', 'winter']

/** 받은 글은 믿지 않는다. 줄바꿈과 보이지 않는 글자를 빼고 길이를 자른다 */
export const clean = (s: string) => [...s.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('')

function flag(x: unknown, y: unknown, name: unknown, half: number): Flag | null {
  const [a, b] = [Math.round(Number(x)), Math.round(Number(y))]
  const n = clean(String(name ?? ''))
  return Number.isFinite(a) && Number.isFinite(b) && Math.max(Math.abs(a), Math.abs(b)) <= half && n ? { x: a, y: b, name: n } : null
}

/** 동네는 경로에 둔다. 미리보기 그림과 제목이 동네마다 다르다 */
export function toPath(v: View) {
  const q = new URLSearchParams({ h: String(v.hour), s: v.season })
  if (v.tone && v.tone !== 'plain') q.set('p', v.tone)
  for (const f of v.flags) q.append('f', `${f.x}.${f.y}.${f.name}`)
  return `/${v.town}?${q}`
}

/** 예전 링크는 동네가 t 에 있다 */
export function fromUrl({ pathname, search }: { pathname: string; search: string }): Partial<View> {
  const q = new URLSearchParams(search)
  const out: Partial<View> = {}
  const byId = (id: string | null) => TOWNS.find((t) => t.id === id)
  const town = byId(pathname.replace(/^\/|\/$/g, '')) ?? byId(q.get('t'))
  if (!town) return out
  out.town = town.id
  const h = Number(q.get('h') || NaN)
  if (h >= HOURS.min && h <= HOURS.max) out.hour = Math.round(h * 4) / 4
  const s = SEASON.find((x) => x === q.get('s'))
  if (s) out.season = s
  const p = q.get('p')
  if (isTone(p)) out.tone = p
  out.flags = q.getAll('f').slice(0, FLAGS).flatMap((v) => {
    const m = /^(-?\d{1,5})\.(-?\d{1,5})\.(.+)$/su.exec(v)
    const f = m && flag(m[1], m[2], m[3], 9999)
    return f ? [{ ...f, got: true as const }] : []
  })
  return out
}

export const FLAG_KEY = 'slab-flags'
type Store = Pick<Storage, 'getItem' | 'setItem'>
export function loadFlags(store: Store): Partial<Record<TownId, Flag[]>> {
  try {
    const all = JSON.parse(store.getItem(FLAG_KEY) ?? '{}') as Record<string, unknown>
    return Object.fromEntries(TOWNS.flatMap((t) => {
      const l = all?.[t.id]
      return Array.isArray(l) ? [[t.id, l.slice(0, FLAGS).flatMap((f) => flag(f?.x, f?.y, f?.name, 9999) ?? [])]] : []
    }))
  } catch { return {} }
}
/** 남기지 못하면(사생활 보호 모드, 가득 찬 저장소) false */
export function saveFlags(store: Store, all: Partial<Record<TownId, Flag[]>>) {
  try {
    store.setItem(FLAG_KEY, JSON.stringify(Object.fromEntries(Object.entries(all).map(([k, l]) => [k, l!.filter((f) => !f.got).map(({ x, y, name }) => ({ x, y, name }))]))))
    return true
  } catch { return false }
}
/** 내 깃발에 받은 깃발을 보탠다. 내가 보낸 링크를 내가 열어도 겹치지 않는다 */
export const merge = (mine: Flag[], got: Flag[]) => [...mine, ...got.filter((g) => !mine.some((m) => m.x === g.x && m.y === g.y))]
