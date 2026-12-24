// 본 동네 모으기: 어느 동네를 언제 처음 봤는지. 이 기기에만 남는다
export const KEY = 'slab-seen'
export type Seen = Record<string, string>
type Store = Pick<Storage, 'getItem' | 'setItem'>

/** 저장소에서 읽는다. 없어진 동네나 깨진 값은 버린다 */
export function loadSeen(store: Store, ids: readonly string[], key = KEY): Seen {
  try {
    const raw: unknown = JSON.parse(store.getItem(key) ?? '{}')
    if (!raw || typeof raw !== 'object') return {}
    return Object.fromEntries(Object.entries(raw).filter(([id, day]) => ids.includes(id) && typeof day === 'string' && /^\d{4}-\d\d-\d\d$/.test(day)))
  } catch { return {} }
}

const day = (at: Date) => [at.getFullYear(), String(at.getMonth() + 1).padStart(2, '0'), String(at.getDate()).padStart(2, '0')].join('-')

/** 도장을 찍는다. 처음 본 날만 남기고, 새로 찍혔을 때만 true */
export function stamp(seen: Seen, id: string, at = new Date()) {
  if (seen[id]) return false
  seen[id] = day(at)
  return true
}

export function saveSeen(store: Store, seen: Seen, key = KEY) {
  try { store.setItem(key, JSON.stringify(seen)); return true } catch { return false }
}

/** 「76곳 가운데 12곳 봤어요」. 다 봤으면 다르게 말한다 */
export const seenText = (count: number, all: number) => (count >= all ? `${all}곳을 모두 봤어요` : `${all}곳 가운데 ${count}곳 봤어요`)

/** 아직 못 본 동네 하나. 다 봤으면 지금 것만 빼고 아무 데나 */
export function nextUnseen<T extends string>(ids: readonly T[], seen: Seen, now: T, rand: () => number = Math.random): T {
  const others = ids.filter((id) => id !== now)
  const fresh = others.filter((id) => !seen[id])
  const pool = fresh.length ? fresh : others
  return pool[Math.floor(rand() * pool.length)] ?? now
}
