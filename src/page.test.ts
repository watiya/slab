import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { glyphs } from './glyphs'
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
    expect(p).toContain(`<p id="line">${t.line}</p>`)
    expect(p).toContain(`href="/data/${t.id}.json?v=`)
    expect(p).not.toMatch(/URLSearchParams|early/)
    expect(aboutOf(t).length, t.id).toBeLessThan(160)
  }
  expect(new Set(TOWNS.map((t) => aboutOf(t))).size).toBe(TOWNS.length)
})

it('동네 주소가 공개 폴더와 부딪히지 않는다', () => {
  for (const t of TOWNS) { expect(t.id).toMatch(/^[a-z0-9]+$/); expect(['assets', 'og']).not.toContain(t.id); expect(existsSync(`public/${t.id}`), t.id).toBe(false) }
})

it('자리가 없는 html 이면 멈춘다', () => { expect(() => townPage('<title>x</title>', TOWNS[0])).toThrow() })

it('첫 화면에 미리 적은 동네가 처음 여는 동네와 같다', () => {
  expect(html).toContain(`<h1 id="title">종이로 만든 ${TOWNS[0].name}</h1>\n    <p id="line">${TOWNS[0].line}</p>`)
  expect(html).toContain(`early = '${TOWNS[0].id}'`)
  expect(html).toContain(`window.early !== '${TOWNS[0].id}'`)
})

it('처음 화면의 글자가 모두 먼저 받는 글꼴에 있다. 실패하면 pnpm font', () => {
  const [rest, base] = readFileSync('src/fonts/slab.css', 'utf8').split('\n').filter((l) => l.startsWith('@font')).map((l) => {
    const runs = /unicode-range: ([^;]+)/.exec(l)![1].split(',').map((r) => r.slice(2).split('-').map((v) => parseInt(v, 16)))
    return (c: number) => runs.some(([a, b = a]) => c >= a && c <= b)
  })
  expect(glyphs().filter((c) => rest(c) && !base(c)).map((c) => String.fromCodePoint(c))).toEqual([])
  expect(TOWNS.flatMap((t) => [...t.name + t.line]).filter((c) => /[가-힣]/.test(c) && !base(c.codePointAt(0)!))).toEqual([])
})

it('사이트맵에 첫 화면과 모든 동네가 있다', () => { expect(sitemap(TOWNS).match(/<loc>/g)).toHaveLength(TOWNS.length + 1) })
