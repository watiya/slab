// 동네 고르는 칸에 쓸 작은 그림. pnpm build 뒤 서버 없이 dist 를 물려 찍는다. node scripts/thumbs.mjs [동네,..]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const TYPE = { js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', woff2: 'font/woff2', html: 'text/html' }
const ids = process.argv[2]?.split(',') ?? readdirSync('public/data').map((f) => f.replace('.json', ''))
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 720, height: 540 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
await p.route('http://slab.test/**', (r) => {
  const f = new URL(r.request().url()).pathname
  try { r.fulfill({ body: readFileSync('dist' + (f === '/' ? '/index.html' : f)), contentType: TYPE[f.split('.').pop()] ?? 'text/html' }) } catch { r.fulfill({ status: 404 }) }
})
await p.goto('http://slab.test/')
for (const town of ids) {
  const url = await p.evaluate(async (town) => {
    await window.__shot({ town, hour: 14, season: 'spring' })
    const s = await window.__stage.photo(1080, 0, { w: 720, h: 540, insets: { top: 16, right: 14, bottom: 16, left: 14 } })
    const [c, d] = [document.createElement('canvas'), document.createElement('canvas')]
    c.width = s.w; c.height = s.h; d.width = 360; d.height = 270
    c.getContext('2d').putImageData(new ImageData(s.pixels, s.w, s.h), 0, 0)
    const g = d.getContext('2d')
    g.imageSmoothingQuality = 'high'
    g.drawImage(c, 0, 0, 360, 270)
    return d.toDataURL('image/webp', 0.86)
  }, town)
  const buf = Buffer.from(url.split(',')[1], 'base64')
  writeFileSync(`public/thumbs/${town}.webp`, buf)
  console.log(town, (buf.length / 1024).toFixed(0) + 'KB')
}
await b.close()
