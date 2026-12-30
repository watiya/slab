// 처음 화면에 나올 수 있는 글자. 글꼴을 이 글자와 나머지로 나눈다(scripts/font.mjs)
import { readdirSync, readFileSync } from 'node:fs'

export function glyphs() {
  const s = new Set<string>()
  const src = readdirSync('src').filter((f) => /\.ts$/.test(f) && !/\.(test|tmp)\.ts$/.test(f) && f !== 'kit.ts').map((f) => `src/${f}`)
  for (const f of ['index.html', ...src]) for (const l of readFileSync(f, 'utf8').split('\n')) if (!/^\s*(\/\/|\/?\*)/.test(l)) for (const c of l) s.add(c)
  // 이름표에 적는 명소 이름
  for (const f of readdirSync('public/data')) for (const [name] of JSON.parse(readFileSync(`public/data/${f}`, 'utf8')).marks) for (const c of name) s.add(c)
  return [...s].filter((c) => c >= ' ').map((c) => c.codePointAt(0)!).sort((a, b) => a - b)
}
