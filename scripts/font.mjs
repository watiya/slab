// 글꼴을 처음 화면 글자(base)와 나머지(rest)로 나눈다. 문구나 동네를 더해 테스트가 실패하면 pnpm font. uv 가 있어야 한다
import { execFileSync } from 'node:child_process'
import { statSync, writeFileSync } from 'node:fs'
import { runnerImport } from 'vite'

const { module: { glyphs } } = await runnerImport('./src/glyphs.ts')
const FROM = 'src/fonts/SlabSans.woff2'
const py = (...a) => execFileSync('uvx', ['--from', 'fonttools[woff]', ...a], { encoding: 'utf8', maxBuffer: 1e8 })
const have = [...py('ttx', '-q', '-t', 'cmap', '-o', '-', FROM).matchAll(/<map code="0x([0-9a-f]+)"/g)].map((m) => parseInt(m[1], 16))
const all = [...new Set(have)].sort((a, b) => a - b)
const first = new Set(glyphs())
const range = (list) => {
  const runs = []
  for (const c of list) { const r = runs.at(-1); if (r && r[1] === c - 1) r[1] = c; else runs.push([c, c]) }
  return runs.map(([a, b]) => `U+${a.toString(16)}${b > a ? `-${b.toString(16)}` : ''}`)
}
let css = '/* scripts/font.mjs 가 만든다. 범위가 겹치면 뒤에 적은 base(처음 화면에 나오는 글자)가 이긴다 */\n'
const hangul = (c) => c >= 0xac00 && c <= 0xd7a3
for (const [name, list] of [['rest', all.filter((c) => !first.has(c))], ['base', all.filter((c) => first.has(c))]]) {
  const r = range(list).join(',')
  py('pyftsubset', FROM, `--unicodes=${r}`, '--flavor=woff2', "--layout-features=*", `--output-file=src/fonts/SlabSans-${name}.woff2`)
  css += `@font-face { font-family: "Slab Sans"; src: url("./SlabSans-${name}.woff2") format("woff2"); font-weight: 45 920; font-display: swap; unicode-range: ${name === 'rest' ? [...range(list.filter((c) => !hangul(c))), 'U+ac00-d7a3'].join(',') : r}; }\n`
  console.log(name, list.length, '자', statSync(`src/fonts/SlabSans-${name}.woff2`).size)
}
writeFileSync('src/fonts/slab.css', css)
