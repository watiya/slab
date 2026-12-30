import * as THREE from 'three'
import './style.css'
import { called, standouts } from './called'
import { find, near } from './find'
import { clock, HOURS, lightAt, nowIn, partOfDay, type Season } from './light'
import { clean, FLAG_KEY, FLAGS, fromUrl, loadFlags, merge, saveFlags, toPath, type Flag } from './link'
import { build, type Raw } from './model'
import { HOME, SITE, titleOf } from './page'
import { draw, net, PAGE, pdf } from './net'
import { alike } from './alike'
import { askLine, drawQuiz, firstSentence, ROUNDS, scoreText, topic, type Question } from './quiz'
import { CATS } from './cat'
import { loadSeen, nextUnseen, saveSeen, seenText, stamp } from './seen'
import { Stage, type Box, type Sign, type Tap } from './scene'
import { setTone, toned, TONES, type Tone } from './tones'
import { countIn, GROUPS, groupOf, nationOf, ORDER, SCOPES, townsIn, type Group, type Scope } from './groups'
import { TOWNS, type Town, type TownId } from './towns'
import { FONT as FLAG_FONT } from './pennant'
import { record, videoType } from './video'

/** 동네 자료의 내용 지문. 자료가 바뀌면 주소도 바뀌어, 폰에 오래 둬도 옛 자료가 섞이지 않는다 */
declare const __DATA_V__: string

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const icon = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
const SEASONS: Record<Season, { name: string }> = { spring: { name: '봄' }, summer: { name: '여름' }, autumn: { name: '가을' }, winter: { name: '겨울' } }
// 동네 맞히기를 하다 새로 고쳤으면 치워 둔 주소부터 되돌린다
if (typeof history.state?.slab === 'string') history.replaceState(null, '', history.state.slab)
const sent = fromUrl(location)
const state = { town: TOWNS.find((t) => t.id === sent.town) ?? TOWNS[0], hour: sent.hour ?? 14, season: sent.season ?? ('spring' as Season), tone: sent.tone ?? ('plain' as Tone) }
/** 처음 연 주소. 그 동네로 돌아오면 시각과 깃발이 담긴 주소를 그대로 되살린다 */
const first = { town: state.town, url: location.pathname + location.search + location.hash }
/** 보고 있는 동네를 주소와 제목에 적는다. 맞히는 중에는 이름이 드러나지 않게 치워 둔다 */
function showAddress() {
  if (touring) return
  const url = quiz ? '/' : state.town === first.town ? first.url : `/${state.town.id}`
  if (quiz || history.state?.slab || url !== location.pathname + location.search + location.hash) history.replaceState(quiz ? { slab: quiz.before.url } : null, '', url)
  document.title = quiz || (state.town === first.town && !sent.town) ? HOME : titleOf(state.town)
}
const [canvas, bench, hourInput, save, fail, wait] = [$<HTMLCanvasElement>('stage'), $('bench'), $<HTMLInputElement>('hour'), $<HTMLButtonElement>('save'), $('fail'), $('wait')]
const calm = matchMedia('(prefers-reduced-motion: reduce)')

/** 동네 맞히기. picks 는 고른 답, before 는 시작하기 전 모습 */
type Quiz = { questions: Question<Town>[]; at: number; picks: Town[]; since: number; before: { town: Town; hour: number; season: Season; url: string } }
let quiz: Quiz | null = null
/** 아직 답을 고르지 않아 이름을 가려야 하는지 */
const asking = () => !!quiz && quiz.at < ROUNDS && quiz.picks.length <= quiz.at

/** 틀어 두기. at 은 마지막으로 받아 본 동네, n 은 지나온 장면 수, busy 는 다음 동네를 받는 중 */
type Tour = { at: Town; n: number; from: number; busy: boolean; timer?: ReturnType<typeof setTimeout>; lock?: WakeLockSentinel }
let touring: Tour | null = null

let stage: Stage | null = null
let shown: Town | null = null
let ask = 0
/** 모형 1 이 실제로 몇 m 인지 */
let metres = 1
/** 서 있는 모형의 자료. 쪽지의 제목과 내용에 쓴다 */
let facts: Raw | null = null
const cache = new Map<TownId, Promise<Raw>>()

function data(id: TownId) {
  let p = cache.get(id)
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}data/${id}.json?v=${__DATA_V__}`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Raw> })
    p.catch(() => cache.delete(id))
    cache.set(id, p)
  }
  return p
}

/** keep 이 거짓이면 본 동네로 세지 않는다 */
async function openTown(town: Town, keep = true) {
  const my = ++ask
  state.town = town
  closeCard()
  hidePointer()
  showAddress()
  paintText()
  fail.hidden = true
  const slow = setTimeout(() => { wait.hidden = false }, 250)
  let got = false
  try {
    const raw = await data(town.id)
    got = true
    // 고쳐 쓴 링크가 판 밖에 꽂은 깃발
    if (town.id === sent.town) sent.flags = sent.flags?.filter((f) => Math.max(Math.abs(f.x), Math.abs(f.y)) <= raw.half)
    if (my !== ask || !stage) return
    if (shown) { canvas.classList.add('swap'); await new Promise((ok) => setTimeout(ok, calm.matches ? 0 : 170)) }
    if (my !== ask) return
    const model = build(raw, town, stage.material, stage.depth)
    stage.setModel(model, town, state.season, !shown && !calm.matches)
    shown = town
    metres = raw.half / 1000
    facts = raw
    if (!quiz) plantFlags(flagsOf(town.id))
    marks = raw.marks.map(([name, x, y]) => ({ name, x, y }))
    showNames()
    clearHead()
    // 첫 화면은 제목이 읽히고, 맞히기와 틀어 두기는 저마다 알린다
    if (my > 1 && !quiz && !touring) tell(`${town.name}. ${town.line}`)
    save.disabled = false
    if (keep && !quiz) markSeen(town)
  } catch (e) {
    if (my !== ask) return
    console.error(e)
    stage?.setModel(null, town, state.season, false)
    shown = null
    save.disabled = true
    if (got) showFail(quiz ? '모형을 만들지 못했어요' : `${town.name} 모형을 만들지 못했어요`, '화면을 새로 고치거나 다른 동네를 골라 주세요.', false)
    else showFail(quiz ? '모형을 받지 못했어요' : `${town.name} 자료를 받지 못했어요`, '인터넷 연결을 확인하고 다시 받아 주세요.', true)
  } finally {
    clearTimeout(slow)
    if (my === ask) { wait.hidden = true; canvas.classList.toggle('swap', !shown); paintPicks() }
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
  if (quiz) paintHead(quiz)
  else { $('title').textContent = `종이로 만든 ${town.name}`; $('line').textContent = town.line }
  const name = $('town-name')
  name.replaceChildren(...quiz ? [] : foldable(town.name))
  name.classList.toggle('long', town.name.replace(/\s/g, '').length > 5)
  for (const b of document.querySelectorAll<HTMLElement>('[data-town]')) b.setAttribute('aria-current', String(!quiz && b.dataset.town === town.id))
  const L = lightAt(hour)
  const s = Math.sin((L.up * Math.PI) / 180) * L.sunI
  const lit = (k: 'r' | 'g' | 'b') => L.sun[k] * s + L.sky[k] * L.skyI + L.bounce[k] * L.bounceI
  const desk = toned(town.desk, state.tone).lerp(new THREE.Color().setRGB(0.36, 0.5, 0.74), L.lamp * 0.78)
  desk.setRGB(Math.min(1, desk.r * lit('r')), Math.min(1, desk.g * lit('g')), Math.min(1, desk.b * lit('b'))).multiplyScalar(0.9)
  const lum = 0.2126 * desk.r + 0.7152 * desk.g + 0.0722 * desk.b
  const root = document.documentElement.style
  // 해질녘처럼 중간 밝기에서는 순수한 검정과 흰색이라야 4.5:1 을 넘는다
  root.setProperty('--on-desk', lum > 0.179 ? (lum < 0.28 ? '#000' : '#101216') : (lum > 0.12 ? '#fff' : '#fffdf8'))
  root.setProperty('--halo', lum > 0.179 ? '#fff' : '#0b1020')
  root.setProperty('--desk', `#${desk.getHexString()}`)
  document.querySelector('meta[name=theme-color]')!.setAttribute('content', `#${desk.getHexString()}`)
  root.setProperty('--mount', mountOf(town))
  root.setProperty('--orb', orbAt(hour))
  $('part').textContent = partOfDay(hour)
  if (touring) { $('tour-town').textContent = town.name; $('tour-credit').textContent = `${SEASONS[season].name} ${partOfDay(hour)}, © OpenStreetMap 기여자` }
  $('clock').textContent = clock(hour)
  $('strip-town').textContent = town.name
  $('strip-when').textContent = `${SEASONS[season].name} ${partOfDay(hour)}`
  hourInput.setAttribute('aria-valuetext', `${partOfDay(hour)}, ${clock(hour)}`)
}
/** 시각 막대 손잡이의 색: 아침 해, 한낮, 지는 해, 달 */
const ORB: [number, string][] = [[5, '#f4ecd2'], [6.2, '#ff8f5c'], [8, '#ffc94d'], [13, '#ffd23f'], [16.5, '#ffb43a'], [18.3, '#fff0c2'], [19.5, '#f4ecd2'], [29, '#f4ecd2']]
function orbAt(h: number) {
  const i = Math.max(1, ORB.findIndex(([at]) => at >= h))
  const [a, b] = [ORB[i - 1], ORB[i]]
  return `#${new THREE.Color(a[1]).lerp(new THREE.Color(b[1]), (h - a[0]) / (b[0] - a[0])).getHexString()}`
}

/** 한밤에는 손잡이가 다시 새벽 자리로 돌아간다 */
function showHour(h: number) { state.hour = h; hourInput.value = String(h > HOURS.max ? HOURS.max - ((h - HOURS.max) / 5) * (HOURS.max - HOURS.min) : h); paintText() }
function setHour(h: number) { showHour(h); stage?.setHour(h) }
const mountOf = (t: Town) => `#${toned(t.mount, state.tone).getHexString()}`
function changeTone(t: Tone) { state.tone = t; setTone(t); paintPaper(); paintText(); stage?.touch() }
setTone(state.tone)
function setSeason(s: Season) { state.season = s; paintText(); stage?.setSeason(s) }

/** 넓은 화면에서 첫 각도의 모형이 왼쪽 위 글을 비켜 서는 만큼(px) */
let aside = { left: 0, top: 0 }
/** 첫 각도에서 끌거나 확대했는지. 그때는 창 크기가 바뀌어도 자리를 새로 잡지 않는다 */
let moved = false
/** 모형을 글 아래에 두는 좁은 화면. 눕힌 폰은 좁아도 글 옆에 둔다 */
const narrow = () => innerWidth <= 720 && !(innerWidth > 620 && innerHeight <= 560)
/** 줄이지 않고 옆으로 비켜 보고, 모자라면 조금씩 내린다. 꼭 필요한 만큼만 옮긴다 */
function clearHead() {
  aside = { left: 0, top: 0 }
  moved = false
  if (!stage || narrow() || innerWidth < innerHeight) { layout(); return }
  const [head, ...rest] = onDesk
  // 맞히기의 안내 글은 모형 모서리에 닿지 않게 조금 더 띄운다
  const hits = (els: HTMLElement[]) => els.some((el) => {
    const [b, gap] = [el.getBoundingClientRect(), quiz && el === head ? 16 : 0]
    return el.offsetWidth && stage!.covers({ left: b.left - gap, top: b.top, right: b.right + gap, bottom: b.bottom + gap })
  })
  const put = (left: number, top: number) => { aside = { left, top }; layout(); return !hits([head]) }
  if (put(0, 0)) return
  for (let top = 0; top <= innerHeight * 0.09; top += 8) {
    put(0, top)
    let [lo, hi] = [0, Math.floor(innerWidth - 80 - boardWidth())]
    if (hi <= 0 || !put(hi, top)) continue
    while (hi - lo > 8) { const m = (lo + hi) / 2; if (put(m, top)) hi = m; else lo = m }
    put(hi, top)
    // 오른쪽의 「처음 각도」와 출처를 새로 덮으면 조금 더 내려 본다
    if (!hits(rest)) return
  }
  put(0, 0)
}
/** 받침까지 더한 모형의 화면 폭 */
function boardWidth() {
  const box = stage!.modelBox()
  const xs = [-113, 113].flatMap((x) => [-113, 113].flatMap((z) => [-12, 0].map((y) => stage!.project(new THREE.Vector3(x, y, z)).x)))
  return Math.max(box.right, ...xs) - Math.min(box.left, ...xs)
}

function layout() {
  const [w, h] = [innerWidth, innerHeight]
  document.documentElement.style.setProperty('--bench', `${bench.offsetHeight}px`)
  const b = bench.offsetHeight + 7
  const phone = narrow()
  const side = phone ? 8 : 40
  // 낮은 가로 화면에서는 안내 글이 빠지니 그만큼 모형에 준다
  const low = !phone && h <= 560
  const head = document.querySelector('.head')!.getBoundingClientRect()
  // 넓은 화면에서는 글이 왼쪽 위 빈 구석에 있어 모형과 겹치지 않는다
  // 폰에서는 틀린 동네 카드 위로 모형을 올린다
  const under = touring && (phone || w < h) ? tourName.clientHeight : phone && !$('missed').hidden ? $('missed').offsetHeight + 10 : 0
  // 영상에는 글이 들어가지 않으니 모형을 가운데에 둔다
  const by = filming || phone || w < h ? { left: 0, top: 0 } : aside
  stage?.resize(w, h, { top: (phone || w < h ? head.bottom + 14 : low ? 18 : 34) + by.top, right: side, bottom: b + under + (low ? 14 : phone ? 34 : 38), left: side + by.left })
}

// 폰에서는 계절, 이름표, 종이, 지금을 한 줄로 접어 두고, 골목을 걷는 동안에는 도구를 한 줄만 남긴다
const [more, strip] = [$('more'), $('strip')]
function unfold(on: boolean) { bench.classList.toggle('open', on); more.setAttribute('aria-expanded', String(on)); $('more-label').textContent = more.title = on ? '접기' : '꾸미기' }
function unroll(on: boolean) { bench.classList.toggle('unrolled', on); strip.setAttribute('aria-expanded', String(on)); $('strip-label').textContent = on ? '도구 접기' : '도구 펼치기' }
more.addEventListener('click', () => { unfold(more.getAttribute('aria-expanded') !== 'true'); layout() })
strip.addEventListener('click', () => { unroll(strip.getAttribute('aria-expanded') !== 'true'); layout() })

const tourName = document.querySelector<HTMLElement>('.tour-name')!
// 확대해서 모형이 글 뒤로 들어오면 글에 흰 종이를 받친다
const onDesk = [document.querySelector<HTMLElement>('.head')!, $('home'), document.querySelector<HTMLElement>('.credit')!, $('quiz-quit'), tourName, $('tour-end')]
function watchText() {
  document.body.classList.toggle('walking', !!stage?.walking)
  for (const el of onDesk) el.classList.toggle('over', !!stage?.covers(el.getBoundingClientRect()))
  placeCard()
  followPointer()
}

/** 그림과 영상 왼쪽 아래에 동네 이름과 출처를 적는다. 모형 위라면 흰 종이를 받친다 */
function caption(g: CanvasRenderingContext2D, w: number, h: number, town: Town, credit: string, covered: (b: Box) => boolean) {
  const u = Math.min(w, h * 1.4) / 1000 * (w < h ? 1.35 : 1)
  const font = (weight: number, size: number) => `${weight} ${Math.round(size * u)}px "Slab Sans", Pretendard, "Apple SD Gothic Neo", sans-serif`
  const base = h - Math.round(30 * u)
  g.font = font(520, 14.5); g.letterSpacing = '-0.01em'
  const wide = g.measureText(credit).width
  const card = { left: 14 * u, top: base - 64 * u, right: 46 * u + wide, bottom: base + 16 * u }
  if (covered(card)) {
    g.fillStyle = mountOf(town); g.fillRect(card.left + 5 * u, card.top + 5 * u, card.right - card.left, card.bottom - card.top)
    g.fillStyle = '#fff'; g.fillRect(card.left, card.top, card.right - card.left, card.bottom - card.top)
    g.fillStyle = '#101216'
  } else {
    // 글자 자리의 실제 밝기를 보고 먹색과 흰색 가운데 고른다
    const d = g.getImageData(Math.round(card.left + 4 * u), Math.round(base + 8 * u), 60, 6).data
    let lum = 0
    for (let i = 0; i < d.length; i += 4) lum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11
    g.fillStyle = lum / (d.length / 4) > 118 ? '#101216' : '#fffdf8'
  }
  g.fillText(credit, 30 * u, base)
  g.font = font(780, 36); g.letterSpacing = '-0.045em'
  g.fillText(town.name, 29 * u, base - 24 * u)
}
function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}
/** 화면에는 띄우지 않고 화면 읽기 프로그램에만 알린다 */
const tell = (text: string) => { $('say').textContent = text }
const say = (text: string) => { tell(text); const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true }, 3200) }
let toastTimer: ReturnType<typeof setTimeout> | undefined
/** 건물 한 채를 오려 붙이는 A4 도안으로 */
async function saveCutout(t: Tap) {
  if (!t.spot || !shown || isBusy()) return
  const town = shown
  const name = t.spot.name || `${town.name} 건물`
  busy(true, '도안 그리는 중')
  try {
    await document.fonts.load('780 40px "Slab Sans"', name)
    const n = net(t.spot.solid)
    const px = 10
    const c = document.createElement('canvas')
    c.width = PAGE.w * px; c.height = PAGE.h * px
    const ratio = Math.round((metres * 1000) / n.scale / 10) * 10
    draw(c.getContext('2d')!, n, px, name, `가로세로는 실제의 약 1/${ratio}${town.lift > 1 || !t.spot.height ? ', 높이는 실제와 달라요' : ''}. © OpenStreetMap 기여자`)
    const jpeg = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('jpeg'))), 'image/jpeg', 0.93))
    download(new Blob([pdf(new Uint8Array(await jpeg.arrayBuffer()), c.width, c.height)], { type: 'application/pdf' }), `Slab-${town.name}-${name.replace(/[\\/:*?"<>|]/g, ' ')}-도안.pdf`)
    say(`${name} 도안을 A4 한 장으로 저장했어요.`)
  } catch {
    say('도안을 저장하지 못했어요. 다시 눌러 주세요.')
  } finally { busy(false) }
}
const busy = (on: boolean, label = '저장') => { save.setAttribute('aria-busy', String(on)); $('save-label').textContent = label }
const isBusy = () => save.getAttribute('aria-busy') === 'true'

/** 화면 비율 그대로, 휴대폰 배경(위는 시계 자리로 비움), 정사각 */
const SIZES = {
  view: { long: 2880, tail: '' },
  phone: { long: 2796, tail: '-휴대폰배경', size: { w: 430, h: 932, insets: { top: 250, right: 10, bottom: 130, left: 10 } } },
  square: { long: 2400, tail: '-정사각', size: { w: 1000, h: 1000, insets: { top: 40, right: 36, bottom: 110, left: 36 } } },
} as const
async function savePicture(kind: keyof typeof SIZES) {
  if (!stage || shown !== state.town || isBusy()) return
  stage.stop()
  closeCard()
  busy(true, '저장 중')
  // 빛을 여러 번 나눠 쌓는 동안 동네나 계절이 바뀌거나 골목에서 나가면 두 장면이 겹친다
  const still = [bench, canvas, $('home'), $('stroll')]
  for (const x of still) x.inert = true
  const { town, hour, season } = state
  const s = SIZES[kind]
  try {
    await document.fonts.load('780 40px "Slab Sans"', '종이')
    const { pixels, w, h, scale, covers } = await stage.photo(s.long, innerWidth <= 720 ? 34 : 26, 'size' in s ? s.size : undefined)
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    const g = c.getContext('2d')!
    g.putImageData(new ImageData(pixels, w, h), 0, 0)
    caption(g, w, h, town, `${SEASONS[season].name} ${partOfDay(hour)}, ${new URL(SITE).host}, © OpenStreetMap 기여자`, (b) => covers({ left: b.left / scale, top: b.top / scale, right: b.right / scale, bottom: b.bottom / scale }))
    const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('png'))), 'image/png'))
    download(blob, `Slab-${town.name}-${SEASONS[season].name}-${partOfDay(hour)}${s.tail}.png`)
    say(`${town.name} 그림을 저장했어요.`)
  } catch {
    say('그림을 저장하지 못했어요. 다시 눌러 주세요.')
  } finally {
    busy(false)
    for (const x of still) x.inert = false
    if (document.activeElement === document.body) save.focus({ preventScroll: true })
  }
}

/** 새벽 5시부터 자정까지를 12초에 담는다 */
let filming: AbortController | null = null
async function saveVideo() {
  if (!stage || shown !== state.town || isBusy()) return
  stage.stop()
  closeCard()
  const { town, season, hour } = state
  filming = new AbortController()
  busy(true, '영상 담는 중')
  document.body.classList.add('filming')
  $('film').hidden = false
  bench.inert = true
  hourInput.step = 'any'
  $('film-stop').focus()
  layout()
  try {
    await document.fonts.load('780 40px "Slab Sans"', '종이')
    stage.home()
    const blob = await record(stage, innerHeight - bench.offsetHeight - 9, 12,
      (g, w, h) => caption(g, w, h, town, `${SEASONS[season].name}, ${new URL(SITE).host}, © OpenStreetMap 기여자`, () => true),
      (h, done) => { showHour(h); $('film-left').textContent = `${Math.ceil((1 - done) * 12)}초 남음` }, filming.signal)
    if (blob) { download(blob, `Slab-${town.name}-${SEASONS[season].name}-하루.${blob.type.endsWith('mp4') ? 'mp4' : 'webm'}`); say(`${town.name}의 하루를 영상으로 저장했어요.`) } else say('영상 담기를 그만뒀어요.')
  } catch {
    say('영상을 저장하지 못했어요. 그림으로 저장해 주세요.')
  } finally {
    filming = null
    document.body.classList.remove('filming')
    bench.inert = false
    if (document.activeElement === $('film-stop')) save.focus()
    $('film').hidden = true
    busy(false)
    hourInput.step = '0.25'
    setHour(hour)
    layout()
  }
}

// 깃발
let mine = (() => { try { return loadFlags(localStorage) } catch { return {} } })()
let flagging = 0
/** 깃발을 꽂는다. 드문 글자는 글꼴이 늦게 오니 받은 뒤 한 번 더 그린다 */
function plantFlags(list: Flag[]) {
  const my = ++flagging
  stage?.setFlags(list)
  const text = list.map((f) => f.name).join('')
  if (text && !document.fonts.check(FLAG_FONT, text)) void document.fonts.load(FLAG_FONT, text).then(() => { if (my === flagging) stage?.setFlags(list) }, () => {})
}
const flagsOf = (id: TownId) => merge(mine[id] ?? [], id === sent.town ? sent.flags ?? [] : [])
function changeFlags(list: Flag[]) {
  const id = state.town.id
  mine[id] = list.filter((f) => !f.got)
  if (id === sent.town) sent.flags = list.filter((f) => f.got)
  plantFlags(list)
  let kept = false
  try { kept = saveFlags(localStorage, mine) } catch { /* 저장소가 막힌 브라우저 */ }
  return kept
}

// 다른 탭에서 꽂거나 뽑은 깃발을 따라간다. 안 그러면 여기서 저장할 때 지워진다
addEventListener('storage', (e) => {
  if (e.key !== FLAG_KEY && e.key !== null) return
  mine = loadFlags(localStorage)
  if (!shown || quiz) return
  closeCard()
  plantFlags(flagsOf(shown.id))
})

// 이름표
let marks: Sign[] = []
const names = $('names')
const showNames = () => stage?.setNames(names.getAttribute('aria-pressed') === 'true' && !quiz ? marks : [])
names.addEventListener('click', () => { names.setAttribute('aria-pressed', String(names.getAttribute('aria-pressed') !== 'true')); showNames() })

// 지금 시각과 계절
$('now').addEventListener('click', () => {
  stage?.stop()
  const { hour, season } = nowIn(new Date(), state.town.zone)
  document.querySelector<HTMLInputElement>(`input[name=season][value=${season}]`)!.checked = true
  setHour(hour); setSeason(season)
  say(`${state.town.zone ? '이 동네는 지금' : '지금은'} ${SEASONS[season].name} ${partOfDay(hour)}이에요.`)
})

async function sendLink() {
  const all = flagsOf(state.town.id)
  const flags = all.slice(0, FLAGS)
  const url = `${location.origin}${toPath({ town: state.town.id, hour: Math.round(Math.min(state.hour, HOURS.max) * 4) / 4, season: state.season, tone: state.tone, flags })}`
  try {
    if (matchMedia('(pointer: coarse)').matches && navigator.share) { await navigator.share({ title: `종이로 만든 ${state.town.name}`, url }); return }
    await navigator.clipboard.writeText(url)
    say(all.length > FLAGS ? `링크를 복사했어요. 깃발은 ${FLAGS}개까지만 담겼어요.` : flags.length ? '링크를 복사했어요. 꽂은 깃발의 이름과 자리도 함께 담겼어요.' : '링크를 복사했어요. 받은 사람도 같은 모습으로 열려요.')
  } catch (e) {
    if ((e as Error).name !== 'AbortError') say('링크를 복사하지 못했어요. 다시 눌러 주세요.')
  }
}

// 처음 온 사람에게 건물 하나를 가리켜 보인다. 건물을 한 번 누르면 다시 나오지 않는다
const TAPPED = 'slab-tapped'
const pointer = $('pointer')
const tag = $('pointer-tag')
let known = (() => { try { return !!localStorage.getItem(TAPPED) } catch { return false } })()
let aim: Tap | null = null
let still: ReturnType<typeof setTimeout> | undefined
function learned() {
  known = true
  hidePointer()
  try { localStorage.setItem(TAPPED, '1') } catch { /* 저장소가 막힌 브라우저 */ }
}
function hidePointer() { aim = null; pointer.hidden = true; clearTimeout(still) }
/** 이름표 자리 가운데 화면에서 바로 눌리는 건물을 고르고, 모형과 글을 가리지 않는 가장 가까운 빈 자리에 종이표를 놓는다 */
function showPointer() {
  hidePointer()
  if (known || quiz || touring || filming || !stage || stage.walking || shown !== state.town || !card.hidden) return
  const targets = marks.flatMap((m) => {
    const [x, z] = [m.x / (metres * 10), -m.y / (metres * 10)]
    const p = stage!.project(new THREE.Vector3(x, stage!.roof(x, -z), z))
    const t = stage!.tap(p.x, p.y)
    return t?.spot?.name && t.flag < 0 ? [{ t, p }] : []
  })
  pointer.hidden = false
  const taken = [...onDesk, $('hint'), bench].filter((el) => el.offsetWidth).map((el) => el.getBoundingClientRect())
  let best: { t: Tap; x: number; y: number; far: number } | null = null
  for (const { t, p } of targets) {
    $('pointer-name').textContent = t.spot!.name
    const [w, h] = [tag.offsetWidth, tag.offsetHeight]
    const spots: [number, number, number][] = []
    for (let y = 12; y < innerHeight - bench.offsetHeight - h - 12; y += 12) for (let x = 14; x <= innerWidth - w - 20; x += 16) spots.push([x, y, Math.hypot(Math.max(x - p.x, 0, p.x - x - w), Math.max(y - p.y, 0, p.y - y - h))])
    for (const [x, y, far] of spots.sort((a, b) => a[2] - b[2])) {
      if (best && far >= best.far) break
      const r = { left: x - 8, top: y - 8, right: x + w + 14, bottom: y + h + 14 }
      if (taken.some((q) => q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top) || stage.covers(r)) continue
      best = { t, x, y, far }
      break
    }
  }
  // 놓을 자리가 없는 좁은 화면에서는 아래 안내 줄이 대신 말한다
  if (!best) { hidePointer(); if (targets.length) hint.textContent = '건물을 눌러 보고, 끌어서 돌려 보세요'; return }
  aim = best.t
  $('pointer-name').textContent = aim.spot!.name
  tag.style.transform = `translate(${best.x}px, ${best.y}px)`
  const p = stage.project(aim.at)
  const [w, h] = [tag.offsetWidth, tag.offsetHeight]
  const from = { x: Math.min(best.x + w - 14, Math.max(best.x + 14, p.x)), y: p.y > best.y + h ? best.y + h : p.y < best.y ? best.y : best.y + h / 2 }
  if (from.y === best.y + h / 2) from.x = p.x > best.x ? best.x + w : best.x
  $('pointer-line').setAttribute('d', `M${from.x} ${from.y}L${p.x} ${p.y}`)
  $('pointer-dot').style.transform = `translate(${p.x}px, ${p.y}px)`
}
/** 모형이 움직이면 치웠다가 멈춘 뒤 다시 가리킨다 */
function followPointer() {
  if (known) return
  if (aim) {
    const [p, d] = [stage!.project(aim.at), new DOMMatrixReadOnly($('pointer-dot').style.transform)]
    if (Math.hypot(p.x - d.e, p.y - d.f) < 1) return
    hidePointer()
  }
  clearTimeout(still)
  still = setTimeout(showPointer, 700)
}
tag.addEventListener('click', () => { const t = aim; if (!t || isBusy()) return; learned(); openCard(t); $('card-close').focus({ preventScroll: true }) })

// 건물을 누르면 나오는 쪽지
const card = $('card')
let tapped: Tap | null = null
/** 고른 탑을 이루는 조각들의 지붕 모서리 */
let tower: THREE.Vector3[] = []
function openCard(t: Tap) {
  // 문제를 푸는 동안에는 높이만 알려 준다
  if (quiz && !t.spot) { closeCard(); return }
  tapped = t
  tower = pile(t)
  card.dataset.side = ''
  const f = t.flag >= 0 ? flagsOf(state.town.id)[t.flag] : null
  const about = !quiz && !f && t.spot && facts ? called(facts, t.spot.no, state.town.name, t.spot.name, t.spot.height, !!state.town.nation) : null
  $('card-title').textContent = f ? f.name : about ? about.title : asking() ? '이 건물' : t.spot ? t.spot.name || '이름 없는 건물' : '이 자리'
  const line = f ? (f.got ? '링크로 받은 깃발이에요.' : '내가 꽂은 깃발이에요.') : t.spot && !about ? (t.spot.height ? `높이 ${Math.round(t.spot.height)}m` : '높이는 자료에 없어서 크기로 어림했어요.') : ''
  $('card-line').textContent = line
  $('card-line').hidden = !line
  $('card-facts').hidden = !about
  $('card-facts').replaceChildren(...(about?.facts ?? []).map(({ label, value }) => {
    const row = document.createElement('div')
    const [dt, dd] = [document.createElement('dt'), document.createElement('dd')]
    dt.textContent = label; dd.textContent = value
    row.append(dt, dd)
    return row
  }))
  $('plant').hidden = !!f
  $('pull').hidden = !f
  $('cutout').hidden = !t.spot || !!f
  $('plant-form').hidden = true
  card.hidden = false
  placeCard()
  tell([$('card-title').textContent, line.replace(/\.$/, ''), ...(about?.facts ?? []).map(({ label, value }) => `${label} ${value}`)].filter(Boolean).join('. '))
}
function closeCard() { tapped = null; card.hidden = true }
/** 자료의 자리(10cm)를 모형의 지붕 위 한 점으로 */
const seat = (x: number, y: number) => { const [u, v] = [x / (metres * 10), -y / (metres * 10)]; return new THREE.Vector3(u, stage!.roof(u, -v), v) }
/** 여러 조각으로 쌓은 탑은 누른 층만이 아니라 높은 조각을 모두 두른다. 이름이 같은 낮은 기단은 뺀다 */
function pile(t: Tap): THREE.Vector3[] {
  if (!t.spot?.name || !facts) return []
  const { name, height } = t.spot
  return facts.buildings.flatMap((b) => {
    if (b.at(-1) !== name || Number(b[0]) / 10 < height / 2) return []
    const ring = (b[4] as number[][])[0]
    const [xs, ys] = [0, 1].map((k) => ring.filter((_, i) => i % 2 === k))
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    if (Math.hypot((x0 + x1) / 2 - t.x, (y0 + y1) / 2 - t.y) > 1200) return []
    const { y } = seat((x0 + x1) / 2, (y0 + y1) / 2)
    return xs.map((x, i) => new THREE.Vector3(x / (metres * 10), y, -ys[i] / (metres * 10)))
  })
}
/** 고른 건물이 화면에서 차지하는 네모. 깃발이나 빈 자리는 누른 점 둘레 */
function footprint(t: Tap): Box {
  const p = stage!.project(t.at)
  const dots = [p]
  if (t.spot) {
    const { ring, h, rise, tip = 0 } = t.spot.solid
    for (const [x, z] of ring) for (const y of [0, h + rise + tip]) dots.push(stage!.project(new THREE.Vector3(x, y, -z)))
    for (const at of tower) dots.push(stage!.project(at))
  }
  const [xs, ys] = [dots.map((d) => d.x), dots.map((d) => d.y)]
  const [side, up] = t.spot ? [4, 4] : t.flag >= 0 ? [24, 44] : [14, 14]
  return { left: Math.min(...xs) - side, top: Math.min(...ys) - up, right: Math.max(...xs) + side, bottom: Math.max(...ys) + 4 }
}
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
/** 쪽지는 고른 건물을 덮지 않는 쪽에 둔다. 위, 오른쪽, 왼쪽, 아래 순으로 보고 가장 덜 겹치는 자리 */
function placeCard() {
  if (!tapped || !stage) return
  const p = stage.project(tapped.at)
  const r = footprint(tapped)
  const [w, h, gap] = [card.offsetWidth, card.offsetHeight, 14]
  const texts = [onDesk[0], $('home'), $('quiz-quit')].filter((el) => el.offsetWidth).map((el) => el.getBoundingClientRect())
  const [mid, tall] = [Math.min(r.right, Math.max(r.left, p.x)), Math.min(r.bottom, Math.max(r.top, p.y))]
  const sides: [string, number, number][] = [['above', mid - w / 2, r.top - gap - h], ['east', r.right + gap, tall - h / 2], ['west', r.left - gap - w, tall - h / 2], ['below', mid - w / 2, r.bottom + gap]]
  const spots = sides.map(([side, x0, y0], i) => {
    const x = Math.min(innerWidth - w - 12, Math.max(12, x0))
    // 도구와 그 위 오른쪽의 출처는 가리지 않는다
    const y = Math.max(8, Math.min(y0, innerHeight - bench.offsetHeight - h - (x + w + 8 > onDesk[2].offsetLeft ? 54 : 20)))
    const box = { left: x, top: y, right: x + w, bottom: y + h }
    // 돌리는 동안 이쪽저쪽으로 튀지 않게 지금 쪽을 조금 더 쳐 준다
    const cost = overlap(box, r) * 60 + texts.reduce((n, b) => n + overlap(box, b), 0) + i * 300 - (card.dataset.side === side ? 6000 : 0)
    const upright = side === 'above' || side === 'below'
    // 자리가 밀려 건물을 가리킬 수 없으면 꼬리를 뺀다
    const loose = Math.abs(upright ? y - y0 : x - x0) > 8 || (upright ? mid < x || mid > x + w : tall < y || tall > y + h)
    return { side, x, y, cost, loose, tip: upright ? Math.min(w - 22, Math.max(22, mid - x)) : Math.min(h - 22, Math.max(22, tall - y)) }
  })
  const best = spots.reduce((a, b) => (b.cost < a.cost ? b : a))
  card.style.transform = `translate(${Math.round(best.x)}px, ${Math.round(best.y)}px)`
  card.style.setProperty('--tip', `${Math.round(best.tip)}px`)
  card.dataset.side = best.side
  card.classList.toggle('loose', best.loose)
}
$('plant').addEventListener('click', () => {
  if ((mine[state.town.id] ?? []).length >= FLAGS) { say(`깃발은 한 동네에 ${FLAGS}개까지 꽂을 수 있어요. 하나를 뽑고 다시 꽂아 주세요.`); return }
  $('plant').hidden = true
  $('plant-form').hidden = false
  const i = $<HTMLInputElement>('flag-name')
  i.value = tapped?.spot?.name ? clean(tapped.spot.name) : '우리 집'
  placeCard()
  i.focus(); i.select()
})
$('plant-form').addEventListener('submit', (e) => {
  e.preventDefault()
  const name = clean($<HTMLInputElement>('flag-name').value)
  if (!name || !tapped) { $('flag-name').focus(); return }
  const { x, y } = tapped
  const kept = changeFlags(merge([...(mine[state.town.id] ?? []), { x, y, name }], flagsOf(state.town.id).filter((f) => f.got)))
  closeCard()
  say(kept ? `${name} 깃발을 꽂았어요.` : `${name} 깃발을 꽂았어요. 이 브라우저에는 남기지 못하니 링크로 간직해 주세요.`)
  canvas.focus()
})
$('pull').addEventListener('click', () => {
  if (!tapped) return
  const list = flagsOf(state.town.id)
  const [f] = list.splice(tapped.flag, 1)
  changeFlags(list)
  closeCard()
  say(`${f.name} 깃발을 뽑았어요.`)
  canvas.focus()
})
$('card-close').addEventListener('click', () => { closeCard(); canvas.focus() })

$('cutout').addEventListener('click', () => { if (tapped) void saveCutout(tapped) })

// 골목 걷기
const coarse = matchMedia('(pointer: coarse)').matches
$('walk').addEventListener('click', () => {
  if (!stage || !tapped) return
  stage.stop()
  const { at } = tapped
  if (!stage.walk(at)) { say('이 동네에서는 내려설 길을 찾지 못했어요.'); return }
  closeCard()
  unroll(false)
  watchText()
  layout()
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  roam(!still)
  say(still ? '끌어서 둘러보고, 「앞으로」를 눌러 걸어요.' : coarse ? '저절로 걸어요. 끌어서 가는 쪽을 바꿔요.' : '저절로 걸어요. 끌어서 돌리고, 휠이나 화살표 키로도 걸어요.')
  canvas.focus()
})
function endWalk() { if (!stage?.walking || isBusy()) return; roam(false); stage.leave(); watchText(); layout(); canvas.focus() }
$('walk-end').addEventListener('click', endWalk)
/** 1초에 걷는 모형 길이. 저절로 걸을 때는 구경하기 좋게 느리다 */
const WALK = 7
const AMBLE = 3.2
const ahead = document.querySelector<HTMLElement>('#stroll [data-step="1"]')!
let roaming = 0
/** 저절로 걷기. 담는 동안에는 서서 기다린다 */
function roam(on: boolean) {
  cancelAnimationFrame(roaming); roaming = 0
  document.body.classList.toggle('roaming', on)
  ahead.querySelector('span')!.textContent = on ? '멈춤' : '앞으로'
  if (!on) return
  let last = 0
  const go = (now: number) => {
    if (!stage?.walking) { roam(false); return }
    if (last && !isBusy() && !filming) stage.amble(Math.min(0.1, (now - last) / 1000), AMBLE, !gaze)
    last = now
    roaming = requestAnimationFrame(go)
  }
  roaming = requestAnimationFrame(go)
}
for (const b of document.querySelectorAll<HTMLElement>('#stroll [data-step]')) {
  const way = Number(b.dataset.step)
  let raf = 0
  let since = 0
  let was = false
  const stop = () => { cancelAnimationFrame(raf); raf = 0 }
  b.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || raf) return
    b.setPointerCapture(e.pointerId)
    was = !!roaming
    roam(false)
    since = performance.now()
    let last = since
    const go = (now: number) => {
      if (!stage?.walking) { stop(); return }
      if (!was) stage.stroll(way * WALK * Math.min(0.1, Math.max(0, now - last) / 1000))
      last = now
      raf = requestAnimationFrame(go)
    }
    raf = requestAnimationFrame(go)
  })
  // 짧게 누른 「앞으로」는 저절로 걷기, 길게 누르면 누르는 동안만
  b.addEventListener('pointerup', () => { if (raf && way > 0 && !was && performance.now() - since < 300) roam(true) })
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, stop)
  // 키보드와 보조 기기로 눌렀을 때
  b.addEventListener('click', (e) => { if (e.detail !== 0) return; const on = !!roaming; roam(way > 0 && !on); if (way < 0) stage?.stroll(-2) })
}
// 걷는 동안에는 끌어서 고개를 돌린다. 다른 손가락이 「앞으로」를 누르고 있어도 된다
let gaze: { id: number; x: number; y: number } | null = null
canvas.addEventListener('pointerdown', (e) => { if (stage?.walking && !gaze && e.button === 0) { gaze = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId) } })
canvas.addEventListener('pointermove', (e) => {
  if (!gaze || gaze.id !== e.pointerId || !stage?.walking) return
  // 폰은 폭이 좁아 그림을 잡아끄는 만큼만 돌면 한참 끌어야 한다. 한 번 쓸면 반 바퀴쯤 돈다
  const [kx, ky] = e.pointerType === 'touch' ? [200 / Math.min(innerWidth, 520), 90 / innerHeight] : [58 / innerHeight, 58 / innerHeight]
  stage.stroll(0, (e.clientX - gaze.x) * kx, (e.clientY - gaze.y) * ky)
  gaze.x = e.clientX; gaze.y = e.clientY
})
for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(k, (e) => { if (gaze?.id === e.pointerId) gaze = null })
canvas.addEventListener('wheel', (e) => { if (stage?.walking) { e.preventDefault(); stage.stroll(Math.max(-2, Math.min(2, -e.deltaY * 0.012))) } }, { passive: false })

let down: { x: number; y: number; t: number; id: number } | null = null
canvas.addEventListener('pointerdown', (e) => { down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId } : null })
canvas.addEventListener('pointerup', (e) => {
  if (!down || e.pointerId !== down.id || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || e.timeStamp - down.t > 500 || filming || stage?.walking) return
  tapAt(e.clientX, e.clientY)
})
function tapAt(x: number, y: number) {
  // 새 동네를 받는 사이에 옛 모형을 누르면 깃발이 엉뚱한 동네에 꽂힌다
  if (isBusy() || shown !== state.town) return
  const t = stage?.tap(x, y)
  if (t?.spot) learned()
  if (t?.cat) meetCat(); else if (t) openCard(t); else closeCard()
}

// 키보드로 건물 고르기. 지금 각도에서 보이는 깃발과 건물을 화면 왼쪽부터 차례로 짚는다
const PICKABLE = 40
const sameSpot = (a: Tap, b: Tap) => a.flag === b.flag && (a.flag >= 0 || (a.spot?.name ? a.spot.name === b.spot?.name : a.spot?.no === b.spot?.no))
function reach(): { x: number; y: number; get: () => Tap | null }[] {
  if (!stage || !facts) return []
  const s = stage
  const flags = flagsOf(state.town.id).map((f, flag) => { const at = seat(f.x, f.y); return { ...s.project(at), get: (): Tap | null => ({ x: f.x, y: f.y, at, spot: null, flag }) } })
  const lots = standouts(facts, PICKABLE).map(({ name, at }) => {
    const top = seat(at[0], at[1])
    const p = s.project(top)
    // 앞 건물에 가렸으면 건너뛴다. 탑은 여러 조각이라 자료 차례 대신 닿은 자리로 본다
    return { ...p, get: () => { const t = s.tap(p.x, p.y); return t?.spot && t.flag < 0 && ((name && t.spot.name === name) || t.at.distanceTo(top) < 2) ? t : null } }
  })
  return [...quiz ? [] : flags, ...lots].filter((p) => p.x > 0 && p.x < innerWidth && p.y > 0 && p.y < innerHeight - bench.offsetHeight).sort((a, b) => a.x - b.x)
}
const pickable = () => !!stage && !stage.walking && !isBusy() && !filming && shown === state.town
function pickBeside(way: 1 | -1) {
  if (!pickable()) return
  const all = reach()
  if (way < 0) all.reverse()
  const from = tapped && stage!.project(tapped.at).x
  const i = from === null ? 0 : Math.max(0, all.findIndex((p) => (p.x - from) * way > 0.01))
  for (const p of [...all.slice(i), ...all.slice(0, i)]) {
    const t = p.get()
    if (t && !(tapped && sameSpot(t, tapped))) { learned(); openCard(t); return }
  }
  if (!tapped) say('이 각도에서는 고를 건물이 보이지 않아요. Home 키로 처음 각도로 돌아가 주세요.')
}
/** 골라 둔 쪽지로 들어간다. 아직 없으면 화면 가운데에서 가장 가까운 건물을 연다 */
function pickHere() {
  if (!pickable()) return
  if (!tapped) {
    const [x, y] = [innerWidth / 2, (innerHeight - bench.offsetHeight) / 2]
    const mid = stage!.tap(x, y)
    let t = mid?.spot || (mid && mid.flag >= 0) ? mid : null
    if (!t) for (const p of reach().sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))) if ((t = p.get())) break
    if (!t) { pickBeside(1); return }
    learned()
    openCard(t)
  }
  if (tapped) $(quiz ? 'card-close' : tapped.flag >= 0 ? 'pull' : 'plant').focus({ preventScroll: true })
}

// 하루 보기
const play = $('play')
function playing(on: boolean) {
  play.setAttribute('aria-pressed', String(on))
  $('play-label').textContent = play.title = on ? '멈추기' : '하루 보기'
  // 흐르는 동안에는 손잡이가 15분씩 튀지 않게
  hourInput.step = on ? 'any' : '0.25'
}
play.addEventListener('click', () => {
  if (!stage || !shown || filming) return
  if (stage.playing) { stage.stop(); return }
  closeCard()
  playing(true)
  stage.play({ from: Math.min(state.hour, HOURS.max), loop: true, day: 18, onHour: showHour, onEnd: () => {
    playing(false)
    setHour(Math.round(Math.min(state.hour, HOURS.max) * 4) / 4)
  } })
})

// 동네 고르기
const album = $('album')
const [list, tabs] = [$('album-list'), $('album-tabs')]
list.append(...GROUPS.map((group) => {
  const s = document.createElement('section')
  const h = document.createElement('h3')
  h.innerHTML = `${group.name} <span>${townsIn(group).length}곳</span>`
  const ul = document.createElement('ul')
  ul.append(...townsIn(group).map((t) => {
    const li = document.createElement('li')
    const b = document.createElement('button')
    b.type = 'button'; b.dataset.town = t.id
    b.style.setProperty('--desk-of', t.desk); b.style.setProperty('--mount-of', t.mount)
    const img = document.createElement('img')
    img.src = `${import.meta.env.BASE_URL}thumbs/${t.id}.webp`
    img.alt = ''; img.width = 360; img.height = 270; img.loading = 'lazy'; img.decoding = 'async'
    const name = document.createElement('span')
    name.textContent = t.name
    // 여러 나라가 섞인 묶음에는 나라 이름을 곁들이고, 나머지는 찾은 목록에서만 묶음 이름을 적는다
    const where = document.createElement('small')
    where.textContent = nationOf(t) ?? t.region
    where.className = (group.nations?.length ?? 0) > 1 ? '' : 'near'
    b.append(img, name, where)
    b.addEventListener('click', () => { album.hidePopover(); goTown(t) })
    li.append(b)
    return li
  }))
  s.append(h, ul)
  return s
}))
album.addEventListener('toggle', (e) => {
  const open = (e as ToggleEvent).newState === 'open'
  $('town-open').setAttribute('aria-expanded', String(open))
  if (!open) { if (query.value) { query.value = ''; showFound() } return }
  rest = []
  setScope(groupOf(state.town)!.scope ?? scope)
  const now = list.querySelector<HTMLElement>('[aria-current=true]')
  if (!now) { markGroup(); return }
  // 고른 동네가 묶음 이름과 한눈에 들어오면 묶음 처음부터, 아니면 동네를 가운데에
  const [i, r] = [GROUPS.indexOf(groupOf(state.town)!), now.getBoundingClientRect()]
  const from = groups[i].getBoundingClientRect().top
  const y = r.bottom - from < list.clientHeight - 60 ? offsetOf(groups[i]) : offsetOf(now) - (list.clientHeight - r.height) / 2
  goGroup(i, y, false)
  now.focus({ preventScroll: true })
})
// 판이 열린 동안 Tab 은 판 안에서 돈다. 나갈 때는 Esc 나 닫기
album.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return
  const all = [...album.querySelectorAll<HTMLElement>('button, input, a[href]')].filter((el) => el.offsetParent && el.tabIndex >= 0)
  const [head, tail] = [all[0], all[all.length - 1]]
  if (document.activeElement !== (e.shiftKey ? head : tail)) return
  e.preventDefault()
  ;(e.shiftKey ? tail : head).focus()
})
// 묶음으로 건너뛰기
const groups = [...list.children] as HTMLElement[]
const inScope = (g: Group) => !g.scope || g.scope === scope
let scope: Scope = SCOPES[0]
/** 우리나라와 다른 나라 가운데 한쪽만 늘어놓는다 */
function setScope(next: Scope) {
  scope = next
  GROUPS.forEach((g, i) => { groups[i].hidden = !!query.value.trim() || !inScope(g) })
  TABS.forEach((name, i) => { (tabs.children[i] as HTMLElement).hidden = !GROUPS.some((g) => g.tab === name && inScope(g)) })
  for (const b of scopes.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.scope === scope))
}
/** 눌러서 옮겨 간 묶음과 그 자리. 목록을 다시 밀 때까지 표시를 붙들어 둔다 */
let held: { i: number; y: number; there: boolean } | null = null
const offsetOf = (el: HTMLElement) => el.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop - 8
const deepest = () => list.scrollHeight - list.clientHeight
function goGroup(i: number, y: number, smooth: boolean) {
  y = Math.max(0, Math.min(y, deepest()))
  held = { i, y, there: Math.abs(list.scrollTop - y) < 2 }
  list.scrollTo({ top: y, behavior: smooth && !calm.matches ? 'smooth' : 'instant' })
  markGroup()
}
/** 지금 보이는 묶음. 맨 위까지 올라오지 못하는 끝쪽 묶음도 지나칠 수 있게 뒤에서부터 60px 씩은 준다 */
function groupInView() {
  let next = deepest() + 60
  const shown = groups.filter((g) => !g.hidden)
  const starts = shown.map(offsetOf).reverse().map((y) => (next = Math.min(y - 40, next - 60))).reverse()
  return groups.indexOf(shown[Math.max(0, starts.findLastIndex((y) => list.scrollTop >= y - 2))])
}
function markGroup() {
  const y = list.scrollTop
  if (query.value.trim()) { list.classList.toggle('up', y > 2); list.classList.toggle('down', y < deepest() - 2); return }
  if (held && Math.abs(y - held.y) < 2) held.there = true
  else if (held?.there) held = null
  const i = held ? held.i : groupInView()
  list.classList.toggle('up', y > 2)
  list.classList.toggle('down', y < deepest() - 2)
  markTabs()
  groups.forEach((g, k) => g.classList.toggle('on', k === i))
  const b = tabs.children[TABS.indexOf(GROUPS[i].tab)] as HTMLElement
  if (b.getAttribute('aria-current') === 'true') return
  for (const other of tabs.children) other.setAttribute('aria-current', String(other === b))
  tabs.scrollTo({ left: b.offsetLeft - (tabs.clientWidth - b.offsetWidth) / 2, behavior: calm.matches ? 'instant' : 'smooth' })
}
function markTabs() {
  tabs.classList.toggle('fore', tabs.scrollLeft > 2)
  tabs.classList.toggle('aft', tabs.scrollLeft < tabs.scrollWidth - tabs.clientWidth - 2)
}
tabs.addEventListener('scroll', markTabs, { passive: true })
const TABS = [...new Set(GROUPS.map((g) => g.tab))]
const countOf = (tab: string) => GROUPS.filter((g) => g.tab === tab).reduce((n, g) => n + townsIn(g).length, 0)
/** 이름과 수를 적은 단추 */
const labelled = (name: string, count: number) => {
  const b = document.createElement('button')
  b.type = 'button'
  b.innerHTML = `<span>${name} <i>${count}</i></span>`
  return b
}
/** 묶음 이름이 가리키는 첫 묶음으로. 키보드로 눌렀으면 그 묶음의 첫 동네로 바로 옮겨 준다 */
function goTab(tab: string, e: MouseEvent, smooth: boolean) {
  const i = GROUPS.findIndex((g) => g.tab === tab)
  goGroup(i, offsetOf(groups[i]), smooth)
  if (e.detail === 0) groups[i].querySelector('button')!.focus({ preventScroll: true })
}
tabs.append(...TABS.map((tab) => {
  const b = labelled(tab, countOf(tab))
  b.addEventListener('click', (e) => goTab(tab, e, true))
  return b
}))
const scopes = $('album-scope')
scopes.append(...SCOPES.map((name) => {
  const b = labelled(name, countIn(name))
  b.dataset.scope = name
  b.addEventListener('click', () => { setScope(name); goGroup(groups.findIndex((g) => !g.hidden), 0, false) })
  return b
}))
$('town-count').textContent = `${TOWNS.length}곳`
list.addEventListener('scroll', markGroup, { passive: true })
for (const k of ['wheel', 'touchmove', 'pointerdown'] as const) list.addEventListener(k, () => { held = null }, { passive: true })
// 동네 찾기. 맞는 동네만 한 묶음으로 옮겨 가까운 차례로 세우고, 글을 지우면 제자리로 돌려놓는다
const query = $<HTMLInputElement>('find')
const found = document.createElement('section')
found.className = 'found'
found.hidden = true
found.innerHTML = '<h3></h3><ul></ul>'
// 맞는 동네가 없을 때: 비슷한 이름이나 안 가 본 동네 몇 곳, 그리고 모든 묶음으로 가는 단추
const none = document.createElement('section')
none.className = 'none'
none.innerHTML = '<p></p><h3></h3><ul></ul><h3>묶음으로 보기</h3><div class="ways"></div>'
none.hidden = true
none.querySelector('.ways')!.append(...TABS.map((tab) => {
  const b = labelled(tab, countOf(tab))
  b.addEventListener('click', (e) => {
    query.value = ''
    showFound()
    setScope(GROUPS.find((g) => g.tab === tab)!.scope ?? scope)
    goTab(tab, e, false)
  })
  return b
}))
const SOME = 6
/** 안 가 본 동네 몇 곳. 치는 동안 바뀌지 않게 판을 열 때마다 한 번만 고른다 */
let rest: Town[] = []
function someUnseen() {
  while (rest.length < SOME) {
    const id = nextUnseen(ids.filter((id) => !rest.some((t) => t.id === id)), been, state.town.id)
    rest.push(TOWNS.find((t) => t.id === id)!)
  }
  return rest
}
list.append(found, none)
const cards = new Map(TOWNS.map((t) => [t, list.querySelector(`[data-town=${t.id}]`)!.parentElement!]))
// 본 동네 모으기. 저장소가 막혀 있어도 이 자리에서는 센다
const ids = TOWNS.map((t) => t.id)
const been = (() => { try { return loadSeen(localStorage, ids) } catch { return {} } })()
const STAMP = '<svg class="stamp" viewBox="0 0 24 24" role="img" aria-label="본 동네"><circle cx="12" cy="12" r="11.200"/><circle cx="12" cy="12" r="8.600"/><path d="m8.200 12.300 2.700 2.700 5-5.700"/></svg>'
function paintSeen() {
  for (const [t, li] of cards) if (been[t.id] && !li.querySelector('.stamp')) li.firstElementChild!.insertAdjacentHTML('beforeend', STAMP)
  const count = Object.keys(been).length
  $('seen-text').textContent = seenText(count, TOWNS.length)
  $('unseen').querySelector('span')!.textContent = count < TOWNS.length ? '안 가 본 동네로' : '아무 동네로'
}
function markSeen(t: Town) {
  if (!stamp(been, t.id)) return
  // 다른 창에서 찍은 도장도 지우지 않게 합쳐 둔다
  try { Object.assign(been, loadSeen(localStorage, ids)); saveSeen(localStorage, been) } catch { /* 이 자리에서만 센다 */ }
  paintSeen()
}
paintSeen()
// 숨은 고양이. 동네마다 한 마리씩 찾은 날을 남긴다
const cats = (() => { try { return loadSeen(localStorage, ids, CATS) } catch { return {} } })()
function meetCat() {
  closeCard()
  stage?.pounce()
  const fresh = stamp(cats, state.town.id)
  try { Object.assign(cats, loadSeen(localStorage, ids, CATS)); saveSeen(localStorage, cats, CATS) } catch { /* 이 자리에서만 센다 */ }
  const n = Object.keys(cats).length
  say(!fresh ? '이 동네 고양이예요. 또 만났네요.' : n === ids.length ? `숨은 고양이 ${n}마리를 모두 찾았어요.` : n === 1 ? '숨은 종이 고양이를 찾았어요. 동네마다 한 마리씩 있어요.' : `숨은 고양이를 찾았어요. 이제 ${n}마리째예요.`)
}
$('unseen').addEventListener('click', () => {
  const id = nextUnseen(ids, been, state.town.id)
  album.hidePopover()
  goTown(TOWNS.find((t) => t.id === id)!)
})
function showFound() {
  const on = !!query.value.trim()
  const hits = on ? find(TOWNS, query.value) : []
  const close = on && !hits.length ? near(TOWNS, query.value) : null
  const offer = on && !hits.length ? (close?.towns ?? someUnseen()).slice(0, SOME) : []
  album.classList.toggle('finding', on)
  $('find-clear').hidden = !query.value
  GROUPS.forEach((g, i) => groups[i].querySelector('ul')!.replaceChildren(...townsIn(g).filter((t) => !hits.includes(t) && !offer.includes(t)).map((t) => cards.get(t)!)))
  setScope(scope)
  found.querySelector('ul')!.replaceChildren(...hits.map((t) => cards.get(t)!))
  found.querySelector('h3')!.textContent = `${hits.length}곳 찾음`
  found.hidden = !hits.length
  none.hidden = !on || !!hits.length
  if (!none.hidden) {
    none.querySelector('p')!.textContent = `「${query.value.trim()}」에 맞는 동네가 없어요`
    none.querySelector('h3')!.textContent = close?.word ? `「${close.word}」 동네` : close ? '이름이 비슷한 동네' : Object.keys(been).length < TOWNS.length ? '안 가 본 동네' : '다른 동네'
    none.querySelector('ul')!.replaceChildren(...offer.map((t) => cards.get(t)!))
  }
  $('say').textContent = !on ? '' : hits.length ? `${hits.length}곳을 찾았어요. 첫 동네는 ${hits[0].name}.` : `맞는 동네가 없어요. ${none.querySelector('h3')!.textContent} ${offer.length}곳을 보여 드려요.`
  held = null
  list.scrollTop = 0
  markGroup()
}
query.addEventListener('input', showFound)
let cleared = -Infinity
query.addEventListener('keydown', (e) => {
  // 한글을 조합하는 중의 엔터는 글자를 맺는 것이다. 사파리는 조합이 끝난 뒤에 229 로 알린다
  if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && !e.repeat) { e.preventDefault(); found.querySelector('button')?.click() }
  // 첫 Esc 는 글만 지운다. 조합을 맺으며 한 번 더 오는 Esc 와 누르고 있는 Esc 에는 판을 닫지 않는다
  if (e.key === 'Escape' && (query.value || e.repeat || e.timeStamp - cleared < 150)) {
    e.preventDefault(); e.stopPropagation()
    if (query.value) { cleared = e.timeStamp; query.value = ''; showFound() }
  }
})
$('find-clear').addEventListener('click', () => { query.value = ''; showFound(); query.focus() })
const keep = $('keep')
// 여는 순간 자리가 튀지 않게 펼치기 전에 정한다
keep.addEventListener('beforetoggle', () => { $('kit').hidden = state.town.id !== 'marine' })
keep.addEventListener('toggle', (e) => {
  const open = (e as ToggleEvent).newState === 'open'
  save.setAttribute('aria-expanded', String(open))
  if (open) keep.querySelector('button')!.focus()
})

// 종이 바꾸기. 견본은 같은 그림을 종이마다 모형과 같은 셈으로 물들인 조각이다
const papers = $('papers')
const swatch = (tone: Tone) => {
  const c = (hex: string) => `#${toned(hex, tone).getHexString()}`
  return `<svg viewBox="0 0 56 46" aria-hidden="true"><path fill="${c('#fdf6e6')}" d="M0 2q0-2 2-2h52q2 0 2 2v34L46 46H2q-2 0-2-2z"/>
    <g filter="url(#paper-lift)"><path fill="${c('#8fb56f')}" d="M0 21c9-6 17-4 25 0s19 5 31-2v17L46 46H2q-2 0-2-2z"/><path fill="${c('#4f93b8')}" d="M0 33c10-5 18-1 27 1 8 2 17 1 29-3v6L46 46H2q-2 0-2-2z"/>
    <path fill="${c('#d0694a')}" d="m11 12 8-6 8 6v9H11z"/><path fill="${c('#f0b64c')}" d="M32 8h11v15H32z"/></g>
    <path fill="${c('#f3dfc0')}" d="M56 36H48q-2 0-2 2v8z"/><path class="grain" filter="url(#paper-grain)" d="M0 2q0-2 2-2h52q2 0 2 2v34L46 46H2q-2 0-2-2z"/></svg>`
}
$('papers-list').insertAdjacentHTML('beforeend', `<svg width="0" height="0" aria-hidden="true"><filter id="paper-lift" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx=".8" dy="1" stdDeviation=".7" flood-color="#1f1d1a" flood-opacity=".28"/></filter><filter id="paper-grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9 1.3" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 .2  0 0 0 0 .15  0 0 0 0 .1  0 .8 0 0 -.34"/><feComposite in2="SourceGraphic" operator="in"/></filter></svg>`
  + (Object.keys(TONES) as Tone[]).map((t) => `<label><input type="radio" name="tone" value="${t}" autocomplete="off"><span><i>${swatch(t)}</i><b>${TONES[t].name}</b></span></label>`).join(''))
/** 도구판 단추의 두 장과 이름, 판의 고른 표시를 지금 종이에 맞춘다 */
function paintPaper() {
  $('paper').style.setProperty('--under', `#${toned('#d0694a', state.tone).getHexString()}`)
  $('paper').style.setProperty('--top', `#${toned('#f8dc9a', state.tone).getHexString()}`)
  $('paper-name').textContent = TONES[state.tone].name
  papers.querySelector<HTMLInputElement>(`[value=${state.tone}]`)!.checked = true
}
papers.addEventListener('toggle', (e) => {
  const open = (e as ToggleEvent).newState === 'open'
  $('paper').setAttribute('aria-expanded', String(open))
  if (open) papers.querySelector<HTMLInputElement>(':checked')!.focus()
})
papers.addEventListener('change', (e) => changeTone((e.target as HTMLInputElement).value as Tone))
papers.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); papers.hidePopover() } })
function goTown(t: Town) { if (quiz || isBusy()) return; stage?.stop(); void openTown(t).then(layout) }
const step = (d: number) => goTown(ORDER[(ORDER.indexOf(state.town) + d + ORDER.length) % ORDER.length])
$('prev').addEventListener('click', () => step(-1))
$('next').addEventListener('click', () => step(1))

// 동네 맞히기
const picks = $('picks')
const ICON = { right: '<path d="m5.500 12.500 4.500 4.500 8.500-10"/>', wrong: '<path d="m6.500 6.500 11 11m0-11-11 11"/>' }
const isRight = (q: Quiz, i: number) => q.picks[i] === q.questions[i].answer
function startQuiz() {
  if (!stage || filming) return
  if (isBusy()) { say('저장이 끝나면 다시 눌러 주세요.'); return }
  stage.stop()
  const skip = quiz?.questions.map((q) => q.answer) ?? []
  const before = quiz?.before ?? { town: state.town, hour: state.hour, season: state.season, url: location.pathname + location.search + location.hash }
  // 방금 보던 동네와 바로 앞 판의 정답은 빼고 뽑는다
  quiz = { questions: drawQuiz(TOWNS.filter((t) => t !== before.town && t.region !== '모아 보기' && !skip.includes(t)), Math.random, alike), at: 0, picks: [], since: 0, before }
  // 주소와 제목에도 동네 이름이 있으니 잠깐 치운다. 새로 고쳐도 되돌릴 수 있게 기록에 맡긴다
  showAddress()
  unfold(false)
  document.body.classList.add('quizzing')
  for (const id of ['picks', 'marks', 'quiz-quit']) $(id).hidden = false
  showQuestion()
}
/** at 번째 문제를 낸다. 다 풀었으면 결과를 보인다 */
function showQuestion() {
  if (!quiz || !stage) return
  const q = quiz.questions[quiz.at]
  stage.stop()
  closeCard()
  if (q) {
    void openTown(q.answer)
    const next = quiz.questions[quiz.at + 1]
    if (next) data(next.answer.id).catch(() => { /* 그 문제를 낼 때 다시 받는다 */ })
    $('say').textContent = `${ROUNDS}문제 중 ${quiz.at + 1}번째 문제예요. 여기는 어디일까요? ${askLine(q.alike)}`
  } else {
    paintText()
    $('say').textContent = [$('title').textContent, missed(quiz).length ? `틀린 동네는 ${missed(quiz).map((t) => t.name).join(', ')}` : ''].filter(Boolean).join('. ')
  }
  renderPicks()
  layout()
  picks.querySelector('button')!.focus()
}
const missed = (q: Quiz) => q.questions.filter((_, i) => !isRight(q, i)).map((x) => x.answer)
function choose(t: Town) {
  if (!quiz || !asking() || shown !== quiz.questions[quiz.at].answer) return
  quiz.picks.push(t)
  closeCard()
  paintText()
  renderPicks()
  const { answer } = quiz.questions[quiz.at]
  $('say').textContent = `${isRight(quiz, quiz.at) ? '맞았어요' : '틀렸어요'}. 정답은 ${answer.name}. ${firstSentence(answer.line)}`
  picks.querySelector<HTMLElement>('.next')!.focus()
}
function endQuiz() {
  if (!quiz) return
  const { town, hour, season } = quiz.before
  stage?.stop()
  quiz = null
  document.body.classList.remove('quizzing', 'scored')
  for (const id of ['picks', 'marks', 'quiz-quit', 'missed', 'mine']) $(id).hidden = true
  picks.replaceChildren()
  document.querySelector<HTMLInputElement>(`input[name=season][value=${season}]`)!.checked = true
  setHour(hour); setSeason(season)
  $('say').textContent = '모형으로 돌아왔어요.'
  void openTown(town)
  layout()
  $('town-open').focus()
}
/** 왼쪽 위: 다섯 칸, 물음 또는 정답 */
function paintHead(q: Quiz) {
  const over = q.at >= ROUNDS
  const done = !asking()
  $('marks-row').innerHTML = q.questions.map((_, i) => (i < q.picks.length ? `<i class="${isRight(q, i) ? 'right' : 'wrong'}">${icon(isRight(q, i) ? ICON.right : ICON.wrong)}</i>` : `<i${i === q.at ? ' class="here"' : ''}></i>`)).join('')
  $('marks-text').textContent = over ? '' : done ? (isRight(q, q.at) ? '맞았어요' : '틀렸어요') : `${q.at + 1} / ${ROUNDS}`
  const answer = q.questions[q.at]?.answer
  $('title').textContent = over ? scoreText(q.picks.filter((_, i) => isRight(q, i)).length) : done ? answer.name : '여기는 어디일까요?'
  $('line').textContent = over ? (missed(q).length ? '틀린 동네를 아래에 모았어요.' : '하나도 놓치지 않았어요.') : done ? firstSentence(answer.line) : askLine(q.questions[q.at].alike)
}
/** 띄어쓰기 없는 긴 이름이 좁은 단추에서 줄을 바꿀 자리 */
const FOLDS = '상트|페테르|부르크 노이슈반|슈타인 로텐|부르크 잘츠|부르크 체스키|크룸로프 쿠알라|룸푸르 샌프란|시스코 타임스|스퀘어 압구정|로데오 올림픽|공원 암스|테르담 바르셀|로나 부다|페스트 두브로브|니크 기요미즈|데라 잔세|스칸스 앙코르|와트 시라|카와고 치첸|이트사'.split(' ')
function foldable(name: string): (string | HTMLElement)[] {
  const parts = FOLDS.find((f) => f.replaceAll('|', '') === name)?.split('|') ?? [name]
  return parts.flatMap((part, i) => i ? [document.createElement('wbr'), part] : [part])
}
/** 도구판 첫 자리: 보기 넷, 고른 뒤에는 정답과 다음, 끝나면 다시와 나가기 */
function renderPicks() {
  if (!quiz) return
  const q = quiz
  q.since = performance.now()
  const over = q.at >= ROUNDS
  const button = (label: string, kind: string, go: () => void) => {
    const b = document.createElement('button')
    b.type = 'button'; b.className = kind; b.append(...foldable(label))
    // 두 번 누른 것이 바뀐 단추에 닿지 않게 잠깐 쉰다
    b.addEventListener('click', () => { if (performance.now() - q.since > 350) go() })
    return b
  }
  const chip = (t: Town, right: boolean) => {
    const p = document.createElement('p')
    p.className = right ? 'right' : 'wrong'
    p.innerHTML = `<small>${icon(right ? ICON.right : ICON.wrong)}${right ? '정답' : '고른 답'}</small><b></b>`
    p.querySelector('b')!.append(...foldable(t.name))
    return p
  }
  document.body.classList.toggle('scored', over)
  $('quiz-quit').hidden = over
  if (over) picks.replaceChildren(button('다시', 'next', startQuiz), button('모형으로 나가기', 'leave', endQuiz))
  else if (asking()) picks.replaceChildren(...q.questions[q.at].choices.map((t) => button(t.name, 'pick', () => choose(t))))
  else {
    const { answer } = q.questions[q.at]
    const mine = q.picks[q.at]
    picks.replaceChildren(chip(answer, true), ...(mine === answer ? [] : [chip(mine, false)]), button(q.at + 1 < ROUNDS ? '다음 문제' : '결과 보기', 'next', () => { q.at++; showQuestion() }))
  }
  // 틀렸으면 고른 동네의 그림을 곁에 두어 지금 모형과 견줘 보게 한다
  const wrong = !over && !asking() && !isRight(q, q.at) ? q.picks[q.at] : null
  $('mine').hidden = !wrong
  if (wrong) {
    const img = $<HTMLImageElement>('mine-img')
    img.src = `${import.meta.env.BASE_URL}thumbs/${wrong.id}.webp`
    img.style.background = wrong.desk
    $('mine-text').textContent = `${topic(wrong.name)} 이런 모습이에요.`
  }
  const out = over ? missed(q) : []
  $('missed').hidden = !out.length
  $('missed-list').replaceChildren(...out.map((t) => {
    const li = document.createElement('li')
    const img = document.createElement('img')
    img.src = `${import.meta.env.BASE_URL}thumbs/${t.id}.webp`; img.alt = ''; img.width = 360; img.height = 270
    img.style.background = t.desk
    li.append(img, ...foldable(t.name))
    return li
  }))
  paintPicks()
}
/** 새 모형이 서기 전에는 고를 수 없다 */
function paintPicks() {
  if (!quiz) return
  for (const b of picks.querySelectorAll('.pick')) b.setAttribute('aria-disabled', String(shown !== quiz.questions[quiz.at]?.answer))
}
// 엔터를 누르고 있어도 문제가 저절로 넘어가지 않게
picks.addEventListener('keydown', (e) => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault() })
$('quiz-start').addEventListener('click', () => { album.hidePopover(); startQuiz() })
$('quiz-quit').addEventListener('click', endQuiz)

// 틀어 두기: 켜 두고 보는 화면. 하루 보기를 아주 느리게 돌려 빛과 각도가 함께 흐른다
const tour = $('tour')
const SCENE = { seconds: 14, day: 84, hours: [17, 6.5, 11, 19.5, 8.5], wait: 8000, tries: 5, note: 8000 }
let noteTimer: ReturnType<typeof setTimeout> | undefined
const KINDS = Object.keys(SEASONS) as Season[]
const after = (t: Town) => ORDER[(ORDER.indexOf(t) + 1) % ORDER.length]
function startTour() {
  if (!stage || quiz || filming || touring) return
  if (stage.walking) { say('모형으로 나온 뒤에 다시 눌러 주세요.'); return }
  if (isBusy()) { say('저장이 끝나면 다시 눌러 주세요.'); return }
  stage.stop()
  closeCard()
  fail.hidden = true
  touring = { at: state.town, n: 0, from: KINDS.indexOf(state.season), busy: false }
  document.body.classList.add('touring')
  tour.hidden = false
  canvas.inert = true
  paintText()
  stage.home()
  clearHead()
  tour.focus()
  // 무슨 화면인지 처음 몇 초만 알린다. 끝내기는 늘 남는다
  $('tour-how').textContent = coarse ? '화면을 누르면 끝나요.' : '화면을 누르거나 Esc 를 누르면 끝나요.'
  const note = $('tour-note')
  note.classList.remove('gone')
  clearTimeout(noteTimer)
  noteTimer = setTimeout(() => note.classList.add('gone'), SCENE.note)
  $('say').textContent = note.textContent!.replace(/\s+/g, ' ').trim()
  void keepAwake()
  if (shown === state.town) playScene(); else void nextScene()
}
/** 지금 동네를 한 장면만큼 보여 준다 */
function playScene() {
  if (!touring || !stage || document.hidden) return
  clearTimeout(touring.timer)
  $('tour-next').textContent = `다음 동네 ${after(touring.at).name}`
  // 이름 밑 색지 띠가 한 장면 동안 찬다
  const bar = $('tour-bar')
  for (const a of bar.getAnimations()) a.cancel()
  if (!calm.matches) bar.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: SCENE.seconds * 1000, fill: 'forwards' })
  data(after(touring.at).id).catch(() => { /* 넘어갈 때 다시 받아 본다 */ })
  if (calm.matches) stage.setHour(state.hour)
  else stage.play({ from: Math.min(state.hour, HOURS.max), loop: true, day: SCENE.day, onHour: showHour, onEnd: () => {} })
  touring.timer = setTimeout(() => void nextScene(), SCENE.seconds * 1000)
}
/** 다음 동네로. 받지 못한 동네는 건너뛰고, 잇달아 막히면 지금 동네를 한 장면 더 본다 */
async function nextScene() {
  const t = touring
  if (!t || t.busy) return
  t.busy = true
  clearTimeout(t.timer)
  for (let k = 0; k < SCENE.tries; k++) {
    t.at = after(t.at)
    const got = await Promise.race([data(t.at.id).then(() => true, () => false), new Promise<boolean>((ok) => setTimeout(ok, SCENE.wait, false))])
    if (touring !== t) return
    if (!got) continue
    stage!.stop()
    state.season = KINDS[(t.from + ++t.n) % KINDS.length]
    state.hour = SCENE.hours[(t.n - 1) % SCENE.hours.length]
    await openTown(t.at)
    if (touring !== t) return
    if (shown === t.at) break
  }
  t.busy = false
  if (shown) playScene()
  else { endTour(); void openTown(state.town) }
}
function endTour() {
  if (!touring) return
  clearTimeout(touring.timer)
  clearTimeout(noteTimer)
  void touring.lock?.release()
  touring = null
  stage?.stop()
  document.body.classList.remove('touring')
  tour.hidden = true
  canvas.inert = false
  document.querySelector<HTMLInputElement>(`input[name=season][value=${state.season}]`)!.checked = true
  setHour(Math.round(Math.min(state.hour, HOURS.max) * 4) / 4); setSeason(state.season)
  clearHead()
  $('toast').hidden = true
  showAddress()
  $('say').textContent = `틀어 두기를 끝냈어요. 지금 동네는 ${state.town.name}.`
  $('town-open').focus()
}
/** 보는 동안 화면이 꺼지지 않게. 못 하는 브라우저에서는 그냥 지나간다 */
async function keepAwake() {
  const t = touring
  try {
    const lock = await navigator.wakeLock?.request('screen')
    if (t && touring === t) t.lock = lock; else void lock?.release()
  } catch { /* 배터리 절약 중 */ }
}
$('tour-start').addEventListener('click', () => { album.hidePopover(); startTour() })
tour.addEventListener('click', endTour)

bench.addEventListener('submit', (e) => e.preventDefault())
bench.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement
  if (t.name === 'season') setSeason(t.value as Season)
})
hourInput.addEventListener('input', () => { const h = Math.round(Number(hourInput.value) * 4) / 4; stage?.stop(); setHour(h) })
save.addEventListener('click', (e) => { if (isBusy()) e.preventDefault() })
// 미니도시 키트(베타)는 scripts/kit.mjs 가 미리 만들어 둔 PDF 를 내려받는다
$('kit').addEventListener('click', async () => {
  keep.hidePopover()
  if (isBusy()) return
  busy(true, '받는 중')
  try {
    const r = await fetch('/kit/marine.pdf')
    // 파일이 없으면 첫 화면(html)이 대신 올 수 있다
    if (!r.ok || !r.headers.get('content-type')?.includes('pdf')) throw new Error('kit')
    download(await r.blob(), 'Slab-마린시티-미니도시-키트-베타.pdf')
    say('미니도시 키트를 저장했어요. 배율 100%로 인쇄해 주세요.')
  } catch {
    say('키트를 저장하지 못했어요. 다시 눌러 주세요.')
  } finally { busy(false) }
})
for (const b of keep.querySelectorAll<HTMLElement>('[data-save]')) b.addEventListener('click', () => {
  keep.hidePopover()
  const k = b.dataset.save!
  if (k === 'video') void saveVideo(); else if (k === 'link') void sendLink(); else void savePicture(k as keyof typeof SIZES)
})
$('film-stop').addEventListener('click', () => filming?.abort())
document.addEventListener('visibilitychange', () => { if (document.hidden) { filming?.abort(); stage?.stop(); clearTimeout(touring?.timer) } else if (touring) { void keepAwake(); if (!touring.busy) playScene() } })
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || filming) return
  if (touring) { endTour(); return }
  if (card.hidden) { if (document.querySelector(':popover-open')) return; if (quiz) endQuiz(); else endWalk(); return }
  const back = card.contains(document.activeElement)
  closeCard()
  if (back) canvas.focus()
})
if (!videoType()) document.querySelector<HTMLElement>('[data-save=video]')!.hidden = true
$('retry').addEventListener('click', () => { void openTown(state.town); canvas.focus() })
$('home').addEventListener('click', () => { stage?.home(); clearHead() })

// 아이폰 사파리는 손가락을 듣는 곳이 있어야 누른 모양(:active)을 그린다
document.addEventListener('touchstart', () => {}, { passive: true })
const hint = $('hint')
hint.textContent = matchMedia('(pointer: coarse)').matches ? '끌어서 돌리고, 두\u00a0손가락으로 확대해요' : '끌어서 돌리고, 휠로 확대해요'
// 키보드로 처음 들어온 사람에게는 키를 알려 준다
canvas.addEventListener('focus', () => {
  if (!canvas.matches(':focus-visible') || stage?.walking) return
  hint.textContent = '화살표 키로 돌리고, Shift와\u00a0좌우 화살표로 건물을 골라요'
  hint.classList.remove('gone')
}, { once: true })
const seen = () => { moved = true; hint.classList.add('gone') }
canvas.addEventListener('pointerdown', seen)
canvas.addEventListener('wheel', seen, { passive: true })
canvas.addEventListener('keydown', (e) => {
  const act: Record<string, () => void> = {
    ArrowLeft: () => stage?.turn(-8, 0), ArrowRight: () => stage?.turn(8, 0), ArrowUp: () => stage?.turn(0, -5), ArrowDown: () => stage?.turn(0, 5),
    Enter: pickHere,
    '+': () => stage?.zoom(0.88), '=': () => stage?.zoom(0.88), '-': () => stage?.zoom(1.14), Home: () => stage?.home(), '0': () => stage?.home(),
  }
  if (e.shiftKey) Object.assign(act, { ArrowLeft: () => pickBeside(-1), ArrowRight: () => pickBeside(1) })
  if (stage?.walking) Object.assign(act, { ArrowUp: () => stage?.stroll(1.2), ArrowDown: () => stage?.stroll(-1.2), Enter: () => {} })
  if (!act[e.key] || e.metaKey || e.ctrlKey) return
  e.preventDefault()
  seen()
  act[e.key]()
})

// 새로 고쳐도 브라우저가 옛 선택을 되살리지 않게 처음 값으로 맞춘다
;(bench as HTMLFormElement).reset()
document.querySelector<HTMLInputElement>(`input[name=season][value=${state.season}]`)!.checked = true
hourInput.value = String(state.hour)
playing(false)
paintPaper()
paintText()
try { stage = new Stage(canvas) } catch { showFail('이 브라우저에서는 모형을 그릴 수 없어요', '크롬이나 사파리 최신 버전에서 열어 주세요.', false); save.disabled = true }
if (stage) { stage.onView = watchText; stage.setHour(state.hour) }
// 모형은 그대로인데 글만 길어질 때도(맞히기에서 답을 고른 뒤) 겹침을 다시 잰다
new ResizeObserver(watchText).observe(document.querySelector('.head')!)
layout()
const relayout = () => { if (moved || filming || stage?.walking) layout(); else clearHead(); if (album.matches(':popover-open')) markGroup() }
addEventListener('resize', relayout)
void document.fonts.ready.then(relayout)
if (stage) void openTown(state.town)

/** 캡처와 확인용 손잡이 */
Object.assign(window, {
  __stage: stage,
  __shot: async ({ town = state.town.id, hour = state.hour, season = state.season, tone = state.tone }: { town?: TownId; hour?: number; season?: Season; tone?: Tone }) => {
    const pickRadio = (n: string, v: string) => { document.querySelector<HTMLInputElement>(`input[name=${n}][value=${v}]`)!.checked = true }
    pickRadio('season', season)
    setHour(hour); setSeason(season); changeTone(tone)
    if (shown?.id !== town) await openTown(TOWNS.find((t) => t.id === town)!, false)
    layout()
    stage?.home()
    await stage?.settled()
  },
})
