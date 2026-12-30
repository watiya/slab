// 링크를 받은 쪽(카톡, 검색)은 스크립트를 돌리지 않으니 동네마다 머리글을 미리 적은 html 을 만든다
import { firstSentence } from './quiz'
import type { Town } from './towns'

export const SITE = 'https://slab.brainchild.studio'
export const HOME = 'Slab, 종이로 만든 동네'
export const titleOf = (t: Town) => `종이로 만든 ${t.name} | Slab`
export const aboutOf = (t: Town) => `${firstSentence(t.line)} 종이 모형으로 돌려 보고 골목을 걸어 봐요.`

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** 바꿀 자리가 없으면 조용히 넘어가지 않고 빌드를 멈춘다 */
function swap(html: string, at: RegExp, to: string) {
  if (!at.test(html)) throw new Error(`index.html 에 ${at} 자리가 없어요`)
  return html.replace(at, (_, a: string, b: string) => a + to + b)
}
const meta = (key: string) => new RegExp(`(<meta (?:name|property)="${key}" content=")[^"]*(">)`)

export function townPage(html: string, t: Town) {
  const [title, about] = [esc(titleOf(t)), esc(aboutOf(t))]
  html = swap(html, /(<title>)[^<]*(<\/title>)/, title)
  html = swap(html, /(<link rel="canonical" href=")[^"]*(">)/, `${SITE}/${t.id}`)
  html = swap(html, /(<h1 id="title">)[^<]*(<\/h1>)/, esc(`종이로 만든 ${t.name}`))
  html = swap(html, /(<p id="line">)[^<]*(<\/p>)/, esc(t.line))
  // 글이 먼저 보이게 스타일 뒤에서 자료를 부른다
  html = swap(html, /()(<\/head>)/, `  <link rel="preload" as="fetch" crossorigin href="/data/${t.id}.json?v=${html.match(/\.json\?v=(\w+)/)?.[1]}">\n`)
  html = swap(html, /()<script>\s*\/\/ 스크립트와 스타일을[\s\S]*?<\/script>()/, '')
  html = swap(html, /()<script>if \(window\.early[^\n]*<\/script>()/, '')
  for (const [k, v] of [['description', about], ['theme-color', t.desk], ['og:title', title], ['og:description', about], ['og:image', `${SITE}/og/${t.id}.jpg`], ['og:image:alt', esc(`종이로 만든 ${t.name} 모형`)]]) html = swap(html, meta(k), v)
  return html
}

export const sitemap = (towns: Town[]) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['', ...towns.map((t) => t.id)].map((p) => `<url><loc>${SITE}/${p}</loc></url>`).join('\n')}
</urlset>
`
