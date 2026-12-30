import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { sitemap, townPage } from './src/page'
import { TOWNS } from './src/towns'

const sum = createHash('sha1')
for (const f of readdirSync('public/data').sort()) sum.update(f).update(readFileSync(`public/data/${f}`))
const DATA_V = sum.digest('hex').slice(0, 8)

export default defineConfig({
  define: { __DATA_V__: JSON.stringify(DATA_V) },
  plugins: [{
    name: 'data-version',
    transformIndexHtml: (html) => html.replaceAll('__DATA_V__', DATA_V),
  }, {
    name: 'town-pages',
    apply: 'build',
    writeBundle({ dir }) {
      const html = readFileSync(`${dir}/index.html`, 'utf8')
      for (const t of TOWNS) {
        mkdirSync(`${dir}/${t.id}`, { recursive: true })
        writeFileSync(`${dir}/${t.id}/index.html`, townPage(html, t))
      }
      writeFileSync(`${dir}/sitemap.xml`, sitemap(TOWNS))
    },
  }],
})
