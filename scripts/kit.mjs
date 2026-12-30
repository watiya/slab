// 미니도시 키트(베타). 서버 없이 public/kit/marine.pdf 와 out/kit/완성모습.png 를 낸다. node scripts/kit.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { runnerImport } from 'vite'

const { module: { board, guide, parts, preview, sheets } } = await runnerImport('./src/kit.ts')
const raw = JSON.parse(readFileSync('public/data/marine.json', 'utf8'))
const K = 2.4 // 모형 1(6m) 이 2.4mm = 1/2500
const [name, credit] = ['마린시티', '베타. 실제의 1/2500. 벽 모양은 접기 쉽게 다듬었어요. Slab slab.brainchild.studio · © OpenStreetMap 기여자(ODbL) openstreetmap.org/copyright']
const picks = [
  { i: 7, curl: 2, name: '제니스 A동', wall: '#9fcbdc', roof: '#5b9cc0' },
  { i: 9, curl: 2, name: '제니스 B동', wall: '#9fcbdc', roof: '#5b9cc0' },
  { i: 8, curl: 2, name: '제니스 C동', wall: '#9fcbdc', roof: '#5b9cc0' },
  { i: 6, name: '제니스 스퀘어', wall: '#fdf9f1', roof: '#f6dda0' },
  { i: 3, name: '아이파크 1동', wall: '#d5e9ee', roof: '#9fcbdc' },
  { i: 4, name: '아이파크 2동', wall: '#d5e9ee', roof: '#9fcbdc' },
  { i: 0, blunt: true, name: '아이파크 3동', wall: '#d5e9ee', roof: '#9fcbdc' },
  { i: 5, blunt: true, name: '파크 하얏트 부산', wall: '#f5b9a2', roof: '#e8735a' },
]
const all = parts(raw, picks, K)
for (const p of all) console.log(p.no, p.name, `높이 ${p.h.toFixed(0)}mm, 벽 ${p.walls.length}, 접기 ${p.folds.filter(Boolean).length}, 띠 ${p.w.toFixed(0)}mm`)
const C = [2, -7]
const pages = [board(raw, all, picks, C, K, name, { land: '#f4e4cc', road: '#fffdf8', water: '#8fd3da' }, credit), ...sheets(all, name, credit)]
// 완성 모습
const v = preview(pages[0], all, C, K)
pages.push(guide(pages.pop(), v, {
  need: ['A4 종이 4장, 가위나 칼, 자, 풀, 연필', '프린터 배율은 100%(실제 크기)로 맞춰요.', '바닥판의 5cm 눈금을 자로 재서 확인해요.'],
  steps: ['1. 벽과 지붕을 실선대로 오려요.', '2. 점선에 자를 대고 접어요.', '3. 제니스 벽은 연필에 감아 둥글게 말아요.', '4. 벽을 한 바퀴 잇고 지붕을 얹어요.', '5. 바닥판의 같은 번호 자리에 붙여요.', '제니스 세 동은 말기 쉽게 실제보다 굵게 그렸어요.'],
}))
const font = readFileSync('src/fonts/SlabSans.woff2').toString('base64')
const html = `<meta charset="utf-8"><style>@font-face{font-family:"Slab Sans";src:url(data:font/woff2;base64,${font});font-weight:100 900}
@page land{size:297mm 210mm;margin:0}@page port{size:210mm 297mm;margin:0}*{margin:0}svg{display:block}div{break-after:page;overflow:hidden}div:last-child{break-after:auto}</style>`
  + pages.map((p) => `<div style="page:${p.w > p.h ? 'land' : 'port'};width:${p.w}mm;height:${p.h - 0.2}mm">${p.svg}</div>`).join('')
for (const d of ['out/kit', 'public/kit']) mkdirSync(d, { recursive: true })
const b = await chromium.launch({ channel: 'chrome' })
const g = await b.newPage()
await g.setContent(html)
await g.evaluate(() => document.fonts.ready)
writeFileSync('public/kit/marine.pdf', await g.pdf({ preferCSSPageSize: true, printBackground: true }))
await g.setViewportSize({ width: 1361, height: 1210 })
await g.setContent(html.split('</style>')[0] + '</style>' + v.svg)
await g.evaluate(() => document.fonts.ready)
writeFileSync('out/kit/완성모습.png', await g.screenshot())
await b.close()
console.log('쪽', pages.length, pages.map((p) => p.parts.join(',')).join(' | '))
