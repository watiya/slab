// 맞히기 보기를 고를 때 쓰는 겉모습 표. pnpm data 뒤에 한 번 돌린다. node scripts/looks.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { lookOf } from '../src/look.ts'
import { TOWNS } from '../src/towns.ts'

const rows = TOWNS.filter((t) => t.region !== '모아 보기').map((t) => `  ${t.id}: '${Object.values(lookOf(JSON.parse(readFileSync(`public/data/${t.id}.json`, 'utf8')), t)).join('')}',`)
writeFileSync('src/looks.ts', `// scripts/looks.mjs 가 public/data 를 재어 만든다. 손으로 고치지 않는다
// 차례대로 높은 건물, 물, 옛 집, 숲, 볼거리. 재는 법은 look.ts
export const LOOKS: Record<string, string> = {
${rows.join('\n')}
}
`)
console.log(rows.length)
