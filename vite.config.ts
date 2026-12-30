import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { sitemap, townPage } from './src/page'
import { TOWNS } from './src/towns'

export default defineConfig({
  plugins: [{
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
