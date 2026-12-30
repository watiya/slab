// 링크를 보냈을 때 뜨는 미리보기 그림(1200x630). pnpm build 뒤 서버 없이 dist 를 물려 찍는다. node scripts/og.mjs [home,동네,..]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { runnerImport } from 'vite'

const { module: { TOWNS } } = await runnerImport('./src/towns.ts')
const TYPE = { js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', woff2: 'font/woff2', html: 'text/html' }
const ids = process.argv[2]?.split(',') ?? ['home', ...TOWNS.map((t) => t.id)]
mkdirSync('public/og', { recursive: true })
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
await p.route('http://slab.test/**', (r) => {
  const f = new URL(r.request().url()).pathname
  try { r.fulfill({ body: readFileSync('dist' + (f === '/' ? '/index.html' : f)), contentType: TYPE[f.split('.').pop()] ?? 'text/html' }) } catch { r.fulfill({ status: 404 }) }
})
await p.goto('http://slab.test/')
for (const id of ids) {
  const t = TOWNS.find((x) => x.id === (id === 'home' ? 'marine' : id))
  // 카메라가 판의 모서리에서 얼마나 돌아가 있는지. 이 값으로 Slab 글자가 왼쪽에 서는지와 시작 자리가 정해진다(실측)
  const turn = t.view.az % 90
  const url = await p.evaluate(async ({ town, name, mount, letters }) => {
    const credit = '© OpenStreetMap 기여자'
    await window.__shot({ town, hour: 14, season: 'spring' })
    await document.fonts.load('790 62px "Slab Sans"', name + credit)
    const [c, d] = [document.createElement('canvas'), document.createElement('canvas')]
    d.width = 1200; d.height = 630
    const g = d.getContext('2d', { willReadFrequently: true })
    g.imageSmoothingQuality = 'high'
    g.font = '790 62px "Slab Sans"'; g.letterSpacing = '-0.04em'
    const w = g.measureText(name).width + 64
    // 받침의 Slab 글자(letters 는 왼쪽에 설 때의 시작 자리)를 쪽지가 반쯤 가리지 않게 그만큼 모형을 오른쪽으로 민다
    const left = 30 + (letters ? Math.max(0, w + 72 - letters) * 2 : 0)
    for (let right = 30; ; right += 90) {
      const s = await window.__stage.photo(2400, 0, { w: 1200, h: 630, insets: { top: 22, right, bottom: 60, left } })
      c.width = s.w; c.height = s.h
      c.getContext('2d').putImageData(new ImageData(s.pixels, s.w, s.h), 0, 0)
      g.drawImage(c, 0, 0, 1200, 630)
      // 출처 자리에 모형이 걸리면 왼쪽으로 조금 밀어 다시 찍는다
      const px = g.getImageData(915, 540, 245, 60).data
      let [lo, hi] = [255, 0]
      for (let i = 1; i < px.length; i += 4) { lo = Math.min(lo, px[i]); hi = Math.max(hi, px[i]) }
      if (hi - lo < 40 || right > 300) break
    }
    // 이름 쪽지: 화면의 쪽지처럼 흰 종이 뒤에 받침 색 종이를 어긋나게 댄다
    const [h, x] = [104, 48]
    const y = 630 - 48 - h
    g.fillStyle = mount; g.fillRect(x + 9, y + 9, w, h)
    g.fillStyle = '#fff'; g.fillRect(x, y, w, h)
    g.fillStyle = '#101216'; g.fillText(name, x + 31, y + 74)
    // 출처는 오른쪽 아래. 바탕 밝기를 보고 먹색과 흰색 가운데 고른다
    g.font = '560 20px "Slab Sans"'; g.letterSpacing = '-0.01em'; g.textAlign = 'right'
    const px = g.getImageData(930, 566, 220, 24).data
    let lum = 0
    for (let i = 0; i < px.length; i += 4) lum += px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11
    g.fillStyle = lum / (px.length / 4) > 118 ? '#101216' : '#fffdf8'
    g.fillText(credit, 1152, 582)
    return d.toDataURL('image/jpeg', 0.84)
  }, { town: t.id, name: id === 'home' ? '종이로 만든 동네' : t.name, mount: t.mount, letters: turn > 0 && turn < 45 ? 322 + (turn - 20) * 7.7 : null })
  writeFileSync(`public/og/${id}.jpg`, Buffer.from(url.split(',')[1], 'base64'))
}
await b.close()
