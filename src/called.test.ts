import { expect, it } from 'vitest'
import { called, standouts, tall } from './called'
import type { Raw } from './model'

const lot = (x: number, y: number, s: number) => [[x, y, x + s, y, x + s, y + s, x, y + s]]
const raw = (buildings: unknown[], marks: unknown[] = []) => ({ half: 4500, buildings, marks }) as unknown as Raw

it('이름이 있으면 이름, 없으면 가까운 이름 있는 곳에서 본 방향과 거리로 부른다', () => {
  const r = raw([[120, 0, 0, 'school', lot(0, 0, 200), '한길학교'], [60, 0, 2, 'house', lot(260, 0, 100)], [60, 0, 2, 'yes', lot(900, 0, 100)], [60, 0, 2, 'house', lot(4000, 0, 100)]])
  expect(called(r, 0, '북촌', '한길학교', 12).title).toBe('한길학교')
  expect(called(r, 1, '북촌', '', 0).title).toBe('한길학교 바로 동쪽 주택')
  expect(called(r, 2, '북촌', '', 0).title).toBe('한길학교 동쪽 68m 건물')
  expect(called(r, 3, '북촌', '', 0).title).toBe('한길학교 동쪽 378m 주택')
})
it('「키 재기」 이름표는 이름과 높이로 갈라 쓴다', () => {
  const r = raw([[50, 0, 0, 'yes', lot(0, 0, 200), '에펠탑'], [60, 0, 2, 'yes', lot(50, 250, 100)]], [['에펠탑 330m', 100, 100]])
  expect(called(r, 0, '키 재기', '에펠탑', 5)).toEqual({ title: '에펠탑', facts: [{ label: '높이', value: '330m' }, { label: '바닥 넓이', value: '약 400m² (121평)' }] })
  expect(called(r, 1, '키 재기', '', 0).title).toBe('에펠탑 바로 북쪽 건물')
  const legs = raw([[50, 0, 0, 'house', lot(0, 0, 50), '에펠탑'], [50, 0, 0, 'yes', lot(500, 0, 50), '에펠탑']], [['에펠탑 330m', 250, 25]])
  expect(called(legs, 0, '키 재기', '에펠탑', 5).facts).toEqual([{ label: '높이', value: '330m' }])
  expect(standouts(r, 1)).toEqual([{ name: '에펠탑', at: [100, 100] }])
})
it('동 번호만 있는 이름은 동네를 붙이고 길잡이로 쓰지 않는다', () => {
  const r = raw([[450, 0, 0, 'apartments', lot(0, 0, 200), '24동'], [60, 0, 2, 'yes', lot(260, 0, 100)]])
  expect(called(r, 0, '여의도', '24동', 45).title).toBe('여의도 아파트 24동')
  expect(called(r, 1, '여의도', '', 0).title).toBe('여의도 건물')
})
it('모르는 종류와 높이를 지어내지 않고, 어림은 어림이라고 적는다', () => {
  const r = raw([[60, 0, 2, 'yes', lot(0, 0, 100)], [450, 0, 0, 'wat', lot(2000, 0, 100)]])
  expect(called(r, 0, '북촌', '', 0).facts).toEqual([{ label: '높이', value: '자료에 없어 크기로 어림했어요' }, { label: '바닥 넓이', value: '약 100m² (30평)' }])
  expect(called(r, 1, '파리', '', 45, true).facts).toEqual([{ label: '높이', value: '45m, 약 14층 높이' }, { label: '바닥 넓이', value: '약 100m²' }])
  expect(tall(333)).toBe('333m')
})
it('여러 조각으로 나뉜 건물은 바닥 넓이를 적지 않는다', () => {
  const r = raw([[60, 0, 0, 'yes', lot(0, 0, 300)], [90, 60, 0, 'yes', lot(100, 100, 100)]])
  expect(called(r, 0, '북촌', '', 6).facts.map((f) => f.label)).toEqual(['높이'])
  const side = raw([[60, 0, 0, 'yes', lot(0, 0, 300), '탑'], [90, 0, 0, 'yes', lot(300, 0, 300), '탑'], [90, 0, 0, 'yes', lot(2000, 0, 300), '탑']])
  expect([0, 2].map((i) => called(side, i, '북촌', '탑', 6).facts.length)).toEqual([1, 2])
})
it('키보드로 고를 건물은 이름 있는 것부터, 같은 이름은 한 번만', () => {
  const r = raw([[60, 0, 2, 'yes', lot(0, 0, 900)], [60, 0, 0, 'yes', lot(2000, 0, 100), '작은집'], [60, 0, 0, 'yes', lot(0, 2000, 300), '큰집'], [60, 0, 0, 'yes', lot(500, 2000, 200), '큰집']])
  expect(standouts(r, 9).map((s) => s.name)).toEqual(['큰집', '작은집', ''])
  expect(standouts(r, 1)).toEqual([{ name: '큰집', at: [150, 2150] }])
})
