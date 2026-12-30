import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { aboutOf, sitemap, SITE, titleOf, townPage } from './page'
import { TOWNS } from './towns'

const html = readFileSync('index.html', 'utf8')

it('동네마다 제목과 설명, 그림, 주소가 그 동네 것이다', () => {
  for (const t of TOWNS) {
    const p = townPage(html, t)
    expect(p).toContain(`<title>${titleOf(t)}</title>`)
    expect(p).toContain(`<link rel="canonical" href="${SITE}/${t.id}">`)
    expect(p).toContain(`${SITE}/og/${t.id}.jpg`)
    expect(p).toContain(`<h1 id="title">종이로 만든 ${t.name}</h1>`)
    expect(existsSync(`public/og/${t.id}.jpg`), t.id).toBe(true)
    expect(aboutOf(t).length, t.id).toBeLessThan(160)
  }
  expect(new Set(TOWNS.map((t) => aboutOf(t))).size).toBe(TOWNS.length)
})

it('동네 주소가 공개 폴더와 부딪히지 않는다', () => {
  for (const t of TOWNS) { expect(t.id).toMatch(/^[a-z0-9]+$/); expect(['assets', 'og']).not.toContain(t.id); expect(existsSync(`public/${t.id}`), t.id).toBe(false) }
})

it('자리가 없는 html 이면 멈춘다', () => { expect(() => townPage('<title>x</title>', TOWNS[0])).toThrow() })

it('사이트맵에 첫 화면과 모든 동네가 있다', () => { expect(sitemap(TOWNS).match(/<loc>/g)).toHaveLength(TOWNS.length + 1) })
