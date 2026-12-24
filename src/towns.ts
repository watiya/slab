export type TownId = 'bukchon' | 'yeouido' | 'marine'
export type Town = {
  id: TownId; name: string; line: string
  /** 첫 각도. az 는 북쪽에서 시계 방향으로 잰 카메라 자리, el 은 높이(도) */
  view: { az: number; el: number }
  /** 세로 화면에서 쓰는 첫 각도 */
  tall: { az: number; el: number }
  /** 높이를 조금 키우는 배율, 창 한 칸 크기 */
  lift: number; cell: number
  desk: string; mount: string; land: string; road: string
  walls: string[]; stack: string[]; water: string[]
}

export const TOWNS: Town[] = [
  {
    id: 'bukchon', name: '북촌', line: '기와지붕과 궁 담장이 이어지는 동네예요. 건물 높이는 크기로 어림하고 보기 좋게 키워서 실제와 달라요.',
    view: { az: 214, el: 43 }, tall: { az: 197, el: 52 }, lift: 1.55, cell: 1.0,
    desk: '#a9cdbf', mount: '#e2654c', land: '#efd6b2', road: '#fbf6ea',
    walls: ['#fbf4e6', '#f6e7cd', '#efb798', '#dc8468', '#f0cd7e', '#d7e0df'],
    stack: ['#fbf6ea', '#d98a5f', '#f3e2c4', '#5c6d86', '#fbf6ea'], water: ['#9fd3d6', '#5fb0c2'],
  },
  {
    id: 'yeouido', name: '여의도', line: '한강과 마포대교, 높은 건물이 한눈에 보이는 동네예요. 건물 높이는 보기 좋게 조금 키웠어요.',
    view: { az: 63, el: 33 }, tall: { az: 74, el: 46 }, lift: 1.12, cell: 1.75,
    desk: '#f3b7a0', mount: '#33598c', land: '#f0e2cb', road: '#fdfaf3',
    walls: ['#fcf8ef', '#dce8ec', '#a8cadb', '#5f8fb4', '#f2a488', '#f4d08a'],
    stack: ['#fbf6ea', '#f0c06a', '#fbf6ea', '#e98a6c'], water: ['#a6dade', '#66b7cd', '#378db5', '#235f92'],
  },
  {
    id: 'marine', name: '마린시티', line: '바다 바로 앞에 초고층 건물이 모여 선 동네예요.',
    view: { az: 212, el: 30 }, tall: { az: 200, el: 42 }, lift: 1, cell: 1.75,
    desk: '#f6cf78', mount: '#e8735a', land: '#f4e4cc', road: '#fdfaf3',
    walls: ['#fdf9f1', '#d5e9ee', '#9fcbdc', '#5b9cc0', '#f5b9a2', '#f6dda0'],
    stack: ['#fbf6ea', '#f2a48c', '#fbf6ea', '#3f86ad'], water: ['#9fe0da', '#54bccb', '#2489b2', '#1b5a90'],
  },
]
