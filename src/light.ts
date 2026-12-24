// 시각에 따른 빛. 해는 동네의 첫 각도를 기준으로 오른쪽에서 떠서 왼쪽으로 진다
import * as THREE from 'three'

export type Season = 'spring' | 'summer' | 'autumn' | 'winter'

type Key = { h: number; side: number; up: number; sun: string; sunI: number; sky: string; skyI: number; bounce: string; bounceI: number; lamp: number }
const KEYS: Key[] = [
  { h: 5, side: 95, up: 34, sun: '#93a6e8', sunI: 0.17, sky: '#4c5ea8', skyI: 0.24, bounce: '#5a4a86', bounceI: 0.07, lamp: 0.9 },
  { h: 6.2, side: 88, up: 20, sun: '#ffb79a', sunI: 0.62, sky: '#a3b4e0', skyI: 0.42, bounce: '#d59db0', bounceI: 0.12, lamp: 0.35 },
  { h: 8, side: 70, up: 31, sun: '#ffe0b4', sunI: 0.95, sky: '#d0daf4', skyI: 0.46, bounce: '#ffd6c0', bounceI: 0.2, lamp: 0 },
  { h: 11, side: 22, up: 55, sun: '#fff3df', sunI: 0.76, sky: '#dfe2f4', skyI: 0.46, bounce: '#ffdcc0', bounceI: 0.22, lamp: 0 },
  { h: 14, side: -52, up: 46, sun: '#fff0d6', sunI: 0.8, sky: '#dcdef3', skyI: 0.46, bounce: '#ffd8ba', bounceI: 0.23, lamp: 0 },
  { h: 16.5, side: -68, up: 32, sun: '#ffdca6', sunI: 0.98, sky: '#d2d0ee', skyI: 0.42, bounce: '#ffcda6', bounceI: 0.21, lamp: 0 },
  { h: 18.3, side: -80, up: 19, sun: '#ff9a56', sunI: 1.12, sky: '#b3a3d8', skyI: 0.42, bounce: '#e8937c', bounceI: 0.2, lamp: 0.3 },
  { h: 19.5, side: -88, up: 22, sun: '#c77a9c', sunI: 0.3, sky: '#6a68b4', skyI: 0.36, bounce: '#8a5a90', bounceI: 0.1, lamp: 0.85 },
  { h: 21, side: -60, up: 42, sun: '#93a6e8', sunI: 0.26, sky: '#4c60b0', skyI: 0.29, bounce: '#574a86', bounceI: 0.07, lamp: 1 },
  { h: 24, side: -48, up: 48, sun: '#8ba0e8', sunI: 0.23, sky: '#4658a8', skyI: 0.27, bounce: '#4a4280', bounceI: 0.07, lamp: 1 },
  // 하루 보기에서만 지나는 한밤. 다음 날 5시로 이어진다
  { h: 29, side: 95, up: 34, sun: '#93a6e8', sunI: 0.17, sky: '#4c5ea8', skyI: 0.24, bounce: '#5a4a86', bounceI: 0.07, lamp: 0.9 },
]
export const HOURS = { min: 5, max: 24 }

export function lightAt(hour: number) {
  const h = Math.min(Math.max(hour, HOURS.min), HOURS.max + 5)
  const i = Math.max(1, KEYS.findIndex((k) => k.h >= h))
  const [a, b] = [KEYS[i - 1], KEYS[i]]
  const t = (h - a.h) / (b.h - a.h)
  const n = (k: 'side' | 'up' | 'sunI' | 'skyI' | 'bounceI' | 'lamp') => a[k] + (b[k] - a[k]) * t
  const c = (k: 'sun' | 'sky' | 'bounce') => new THREE.Color(a[k]).lerp(new THREE.Color(b[k]), t)
  return { side: n('side'), up: n('up'), sun: c('sun'), sunI: n('sunI'), sky: c('sky'), skyI: n('skyI'), bounce: c('bounce'), bounceI: n('bounceI'), lamp: n('lamp') }
}

export const partOfDay = (h: number) => (h < 6 || h > 24 ? '새벽' : h < 11 ? '아침' : h < 17 ? '낮' : h < 19.25 ? '노을' : '밤')
export function clock(h: number) {
  const m = Math.round((h % 1) * 60)
  const H = Math.floor(h) % 24
  const ap = H < 12 ? '오전' : '오후'
  return `${ap} ${H % 12 || 12}시${m ? ` ${m}분` : ''}`
}

/** 풀밭 다섯 가지 색지: 공원, 잔디, 숲, 운동장, 모래 */
export const GREENS: Record<Season, string[]> = {
  spring: ['#b7d08a', '#c6da98', '#8fb676', '#e6a873', '#f2dfae'],
  summer: ['#93bd72', '#a8ca7f', '#5f9562', '#e29a62', '#f2dfae'],
  autumn: ['#d9b765', '#e0c57a', '#b98a4a', '#cf7c4f', '#efd9a6'],
  winter: ['#b9c4ae', '#c5cdb8', '#8ea593', '#d3a686', '#ead9b4'],
}
/** 나무 색지. 앞 줄은 거리와 공원, 뒤 줄은 숲 */
export const TREES: Record<Season, [string[], string[]]> = {
  spring: [['#f6b3c3', '#f9ccd5', '#f3a0b4', '#b7d486', '#f9d9dd'], ['#93bd6e', '#aacb7c', '#f4b9c6', '#7aac68', '#b9d68c']],
  summer: [['#6fae5f', '#86bd68', '#559a5c', '#9cc872'], ['#4b8c58', '#5d9c5e', '#3d7a55', '#74ac64']],
  autumn: [['#e8843c', '#f0b03f', '#d2573a', '#f4c65a', '#e8843c'], ['#c9643a', '#dd9a3c', '#8f9a4e', '#b84f3a', '#e6b04a']],
  winter: [['#e9f0f5', '#d9e5ee', '#f5f8fa', '#cbb9a6'], ['#e4edf2', '#8fb0a2', '#f3f7fa', '#a9c4ba']],
}

/** 동네의 지금. 보는 곳이 어디든 그 동네 시각(기본은 한국)으로, 15분 칸에 맞춘다. 자정과 새벽 5시 사이는 24~29시로 센다. 남반구(호주)는 계절이 반대다 */
export function nowIn(d: Date, zone = 'Asia/Seoul'): { hour: number; season: Season } {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', month: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(d)
  const n = (type: string) => Number(p.find((x) => x.type === type)!.value)
  const h = Math.floor((n('hour') + n('minute') / 60) * 4) / 4
  return { hour: h < HOURS.min ? h + 24 : h, season: (['winter', 'spring', 'summer', 'autumn'] as const)[Math.floor(((n('month') + (zone.startsWith('Australia/') ? 6 : 0)) % 12) / 3)] }
}
