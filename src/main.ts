import * as THREE from 'three'
import './style.css'
import { clock, HOURS, lightAt, partOfDay, type Season } from './light'
import { build, type Raw } from './model'
import { Stage } from './scene'
import { TOWNS, type Town, type TownId } from './towns'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const SEASONS: Record<Season, { name: string; pick: string }> = {
  spring: { name: '봄', pick: '#fde7ec' }, summer: { name: '여름', pick: '#e3f1dc' }, autumn: { name: '가을', pick: '#fde9d8' }, winter: { name: '겨울', pick: '#dfecf6' },
}
const state = { town: TOWNS[0], hour: 14, season: 'spring' as Season }
const [canvas, bench, hourInput, save, fail, wait] = [$<HTMLCanvasElement>('stage'), $('bench'), $<HTMLInputElement>('hour'), $<HTMLButtonElement>('save'), $('fail'), $('wait')]
const calm = matchMedia('(prefers-reduced-motion: reduce)')

let stage: Stage | null = null
let shown: Town | null = null
let ask = 0
const cache = new Map<TownId, Promise<Raw>>()

function data(id: TownId) {
  let p = cache.get(id)
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}data/${id}.json`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Raw> })
    p.catch(() => cache.delete(id))
    cache.set(id, p)
  }
  return p
}

async function openTown(town: Town) {
  const my = ++ask
  state.town = town
  paintText()
  fail.hidden = true
  const slow = setTimeout(() => { wait.hidden = false }, 250)
  try {
    const raw = await data(town.id)
    if (my !== ask || !stage) return
    if (shown) { canvas.classList.add('swap'); await new Promise((ok) => setTimeout(ok, calm.matches ? 0 : 170)) }
    if (my !== ask) return
    const model = build(raw, town, stage.material, stage.depth)
    stage.setModel(model, town, state.season, !shown && !calm.matches)
    shown = town
    save.disabled = false
  } catch {
    if (my !== ask) return
    stage?.setModel(null, town, state.season, false)
    shown = null
    save.disabled = true
    showFail(`${town.name} 자료를 받지 못했어요`, '인터넷 연결을 확인하고 다시 받아 주세요.', true)
  } finally {
    clearTimeout(slow)
    if (my === ask) { wait.hidden = true; canvas.classList.toggle('swap', !shown) }
  }
}
function showFail(title: string, line: string, again: boolean) {
  $('fail-title').textContent = title
  $('fail-line').textContent = line
  $('retry').hidden = !again
  fail.hidden = false
}

/** 작업대 색이 바뀌면 그 위 글자색도 더 잘 보이는 쪽으로 */
function paintText() {
  const { town, hour, season } = state
  $('title').textContent = `종이로 만든 ${town.name}`
  $('line').textContent = town.line
  const L = lightAt(hour)
  const s = Math.sin((L.up * Math.PI) / 180) * L.sunI
  const lit = (k: 'r' | 'g' | 'b') => L.sun[k] * s + L.sky[k] * L.skyI + L.bounce[k] * L.bounceI
  const desk = new THREE.Color(town.desk).lerp(new THREE.Color().setRGB(0.36, 0.5, 0.74), L.lamp * 0.78)
  desk.setRGB(Math.min(1, desk.r * lit('r')), Math.min(1, desk.g * lit('g')), Math.min(1, desk.b * lit('b'))).multiplyScalar(0.9)
  const lum = 0.2126 * desk.r + 0.7152 * desk.g + 0.0722 * desk.b
  const root = document.documentElement.style
  // 해질녘처럼 중간 밝기에서는 순수한 검정과 흰색이라야 4.5:1 을 넘는다
  root.setProperty('--on-desk', lum > 0.179 ? (lum < 0.28 ? '#000' : '#101216') : (lum > 0.12 ? '#fff' : '#fffdf8'))
  root.setProperty('--desk', `#${desk.getHexString()}`)
  document.querySelector('meta[name=theme-color]')!.setAttribute('content', `#${desk.getHexString()}`)
  root.setProperty('--mount', town.mount)
  root.setProperty('--pick', SEASONS[season].pick)

  // 시각 막대: 하늘 색지와 산 두 겹, 해나 달
  const t = (hour - HOURS.min) / (HOURS.max - HOURS.min)
  const sky = mix(SKY, hour)
  root.setProperty('--sky', sky[0]); root.setProperty('--hill1', sky[1]); root.setProperty('--hill2', sky[2]); root.setProperty('--orb', sky[3])
  const day = hour >= 5.75 && hour <= 19.25
  const k = day ? (hour - 5.75) / 13.5 : hour < 5.75 ? 0.6 : (hour - 19.25) / 9.5
  const orb = $('orb')
  orb.classList.toggle('moon', !day)
  orb.style.transform = `translate(calc(22px + ${t} * (var(--sky-w, 300px) - 44px)), ${38 - Math.sin(k * Math.PI) * 22}px)`
  $('part').textContent = partOfDay(hour)
  $('clock').textContent = clock(hour)
  hourInput.setAttribute('aria-valuetext', `${partOfDay(hour)}, ${clock(hour)}`)
}
const SKY: [number, string[]][] = [
  [5, ['#39478a', '#2f3b74', '#232c5a', '#f4ecd2']], [6.2, ['#f7b8a4', '#c98a98', '#8f6a8c', '#ff8f5c']], [8, ['#cfe8f2', '#a8cdb0', '#74a987', '#ffc94d']],
  [13, ['#b7e0f2', '#8fc39c', '#5e9a77', '#ffd23f']], [16.5, ['#f6e0b0', '#c3b981', '#8f9a66', '#ffb43a']], [18.3, ['#ff9d6b', '#c96a62', '#8b4a62', '#fff0c2']],
  [19.5, ['#6b5a9c', '#4d4480', '#372f63', '#f4ecd2']], [21, ['#2c3a78', '#232f64', '#19224b', '#f4ecd2']], [24, ['#1f2a5c', '#19224c', '#121938', '#f4ecd2']],
]
function mix(keys: [number, string[]][], h: number) {
  const i = Math.max(1, keys.findIndex((k) => k[0] >= h))
  const [a, b] = [keys[i - 1], keys[i]]
  const t = (h - a[0]) / (b[0] - a[0])
  return a[1].map((c, j) => `#${new THREE.Color(c).lerp(new THREE.Color(b[1][j]), t).getHexString()}`)
}

function setHour(h: number) { state.hour = h; hourInput.value = String(h); paintText(); stage?.setHour(h) }
function setSeason(s: Season) { state.season = s; paintText(); stage?.setSeason(s) }

function layout() {
  const [w, h] = [innerWidth, innerHeight]
  const b = bench.offsetHeight + 7
  document.documentElement.style.setProperty('--bench', `${b}px`)
  document.documentElement.style.setProperty('--sky-w', `${$('sky').clientWidth}px`)
  const phone = w <= 720
  const side = phone ? 8 : 40
  const head = document.querySelector('.head')!.getBoundingClientRect()
  // 넓은 화면에서는 글이 왼쪽 위 빈 구석에 있어 모형과 겹치지 않는다
  stage?.resize(w, h, { top: phone || w < h ? head.bottom + 14 : 34, right: side, bottom: b + (phone ? 34 : 38), left: side })
}

// 확대해서 모형이 글 뒤로 들어오면 글에 흰 종이를 받친다
const [head, home] = [document.querySelector<HTMLElement>('.head')!, $('home')]
function watchText() {
  for (const el of [head, home]) el.classList.toggle('over', !!stage?.covers(el.getBoundingClientRect()))
}

async function savePicture() {
  if (!stage || !shown || save.getAttribute('aria-busy') === 'true') return
  save.setAttribute('aria-busy', 'true')
  $('save-label').textContent = '저장 중'
  const { town, hour, season } = state
  try {
    await document.fonts.load('780 40px "Pretendard Variable"', '종이')
    const foot = innerWidth <= 720 ? 34 : 26
    const { pixels, w, h, scale } = await stage.photo(2880, foot)
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    const g = c.getContext('2d')!
    g.putImageData(new ImageData(pixels, w, h), 0, 0)
    const u = Math.min(w, h * 1.4) / 1000
    const font = (weight: number, size: number) => `${weight} ${Math.round(size * u)}px "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif`
    const base = h - Math.round(30 * u)
    const credit = `${SEASONS[season].name} ${partOfDay(hour)}, © OpenStreetMap 기여자`
    g.font = font(520, 14.5); g.letterSpacing = '-0.01em'
    const wide = g.measureText(credit).width
    const card = { left: 14 * u, top: base - 64 * u, right: 46 * u + wide, bottom: base + 16 * u }
    if (stage.covers({ left: card.left / scale, top: card.top / scale, right: card.right / scale, bottom: card.bottom / scale })) {
      g.fillStyle = town.mount; g.fillRect(card.left + 5 * u, card.top + 5 * u, card.right - card.left, card.bottom - card.top)
      g.fillStyle = '#fff'; g.fillRect(card.left, card.top, card.right - card.left, card.bottom - card.top)
    }
    // 글자 자리의 실제 밝기를 보고 먹색과 흰색 가운데 고른다
    const d = g.getImageData(Math.round(card.left + 4 * u), Math.round(base + 8 * u), 60, 6).data
    let lum = 0
    for (let i = 0; i < d.length; i += 4) lum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11
    g.fillStyle = lum / (d.length / 4) > 118 ? '#101216' : '#fffdf8'
    g.fillText(credit, 30 * u, base)
    g.font = font(780, 36); g.letterSpacing = '-0.045em'
    g.fillText(town.name, 29 * u, base - 24 * u)
    const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('png'))), 'image/png'))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `종이동네-${town.name}-${SEASONS[season].name}-${partOfDay(hour)}.png`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
    $('say').textContent = `${town.name} 그림을 저장했어요.`
    $('save-label').textContent = '저장 완료'
  } catch {
    $('say').textContent = '그림을 저장하지 못했어요. 다시 눌러 주세요.'
    $('save-label').textContent = '다시 저장'
  } finally {
    save.removeAttribute('aria-busy')
    setTimeout(() => { if (save.getAttribute('aria-busy') !== 'true') $('save-label').textContent = '그림 저장' }, 2200)
  }
}

bench.addEventListener('submit', (e) => e.preventDefault())
bench.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement
  if (t.name === 'town') void openTown(TOWNS.find((x) => x.id === t.value)!).then(layout)
  if (t.name === 'season') setSeason(t.value as Season)
})
hourInput.addEventListener('input', () => setHour(Number(hourInput.value)))
save.addEventListener('click', savePicture)
$('retry').addEventListener('click', () => void openTown(state.town))
$('home').addEventListener('click', () => stage?.home())

const hint = $('hint')
hint.textContent = matchMedia('(pointer: coarse)').matches ? '끌어서 돌리고, 두 손가락으로 확대해요' : '끌어서 돌리고, 휠로 확대해요'
const seen = () => hint.classList.add('gone')
canvas.addEventListener('pointerdown', seen, { once: true })
canvas.addEventListener('wheel', seen, { once: true, passive: true })
canvas.addEventListener('keydown', (e) => {
  const act: Record<string, () => void> = {
    ArrowLeft: () => stage?.turn(-8, 0), ArrowRight: () => stage?.turn(8, 0), ArrowUp: () => stage?.turn(0, -5), ArrowDown: () => stage?.turn(0, 5),
    '+': () => stage?.zoom(0.88), '=': () => stage?.zoom(0.88), '-': () => stage?.zoom(1.14), Home: () => stage?.home(), '0': () => stage?.home(),
  }
  if (!act[e.key] || e.metaKey || e.ctrlKey) return
  e.preventDefault()
  seen()
  act[e.key]()
})

// 새로 고쳐도 브라우저가 옛 선택을 되살리지 않게 처음 값으로 맞춘다
;(bench as HTMLFormElement).reset()
paintText()
try { stage = new Stage(canvas) } catch { showFail('이 브라우저에서는 모형을 그릴 수 없어요', '크롬이나 사파리 최신 버전에서 열어 주세요.', false); save.disabled = true }
if (stage) stage.onView = watchText
layout()
addEventListener('resize', layout)
void document.fonts.ready.then(layout)
if (stage) void openTown(state.town)

/** 캡처와 확인용 손잡이 */
Object.assign(window, {
  __stage: stage,
  __shot: async ({ town = state.town.id, hour = state.hour, season = state.season }: { town?: TownId; hour?: number; season?: Season }) => {
    const pickRadio = (n: string, v: string) => { document.querySelector<HTMLInputElement>(`input[name=${n}][value=${v}]`)!.checked = true }
    pickRadio('town', town); pickRadio('season', season)
    setHour(hour); setSeason(season)
    if (shown?.id !== town) await openTown(TOWNS.find((t) => t.id === town)!)
    layout()
    stage?.home()
    await stage?.settled()
  },
})
