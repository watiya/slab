// 현수교. 기둥 둘에 굵은 줄을 늘어뜨리고 다리 바닥까지 가는 줄을 내린다
import { K } from './paper'
import { Paper, paler, rgb, type Look, type V } from './sheet'

/** 자료의 현수교(10cm): 두 기둥 자리, 반폭, 기둥 높이, 바깥 줄 길이, 돌 기둥인지(1) */
export type Hang = [number, number, number, number, number, number, number, number]

export function hang(m: Paper, [x0, y0, x1, y1, half, top, out, stone]: Hang, S: number, lift: number, deck: number, inside: (x: number, z: number) => boolean) {
  const len = Math.hypot(x1 - x0, y1 - y0) * S
  const d = [(x1 - x0) * S / len, (y1 - y0) * S / len]
  const [H, side, o] = [top * S * lift, out * S, Math.max(0.5, half * S)]
  /** a 는 첫 기둥에서 잰 길이, b 는 다리 가운데에서 잰 폭 */
  const at = (a: number, y: number, b: number): V => [x0 * S + d[0] * a - d[1] * b, y, -(y0 * S + d[1] * a + d[0] * b)]
  const here = (a: number) => { const p = at(a, 0, 0); return inside(p[0], -p[2]) }
  const look = (a: number, w: number): Look => { const p = at(a, 0, 0); return { k: K.plain, base: [p[0], 0, p[2], w] } }
  const body = rgb(stone ? '#e2c39b' : '#f7f1e4')
  const cord = rgb(stone ? '#a08a76' : '#dfe6e8')
  const block = (a0: number, a1: number, b0: number, b1: number, lo: number, hi: number, l: Look) => {
    const c = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]]
    c.forEach(([a, b], i) => { const [p, q] = c[(i + 1) % 4]; m.quad(at(a, lo, b), at(p, lo, q), at(p, hi, q), at(a, hi, b), body, l) })
    m.quad(at(a0, hi, b0), at(a1, hi, b0), at(a1, hi, b1), at(a0, hi, b1), paler(body, 0.4), l)
  }
  for (const a of [0, len]) {
    if (!here(a)) continue
    const l = look(a, 0.35)
    const [t, w] = stone ? [Math.max(0.45, H * 0.085), Math.max(0.3, o * 0.42)] : [Math.max(0.22, H * 0.035), Math.max(0.2, o * 0.2)]
    for (const s of [-1, 1]) block(a - t, a + t, s > 0 ? o - w * 0.3 : -o - w * 0.7, s > 0 ? o + w * 0.7 : -o + w * 0.3, -2, H, l)
    const bars = stone ? [[0.72, 1.06]] : [[0.32, 0.38], [0.64, 0.7], [0.93, 1]]
    for (const [lo, hi] of bars) block(a - t * (stone ? 1.12 : 0.8), a + t * (stone ? 1.12 : 0.8), -o - (stone ? w * 0.8 : 0), o + (stone ? w * 0.8 : 0), H * lo, H * hi, l)
  }
  // 가운데는 포물선, 바깥은 땅으로 내려가는 줄
  const y = (a: number) => {
    if (a < 0 || a > len) { const k = Math.min(1, (a < 0 ? -a : a - len) / side); return H * 0.97 + (deck - H * 0.97) * (k * 1.25 - k * k * 0.25) }
    const u = (a / len) * 2 - 1
    return deck + 0.5 + (H * 0.97 - deck - 0.5) * u * u
  }
  const step = Math.max(0.9, len / 34)
  const stops = Array.from({ length: Math.ceil((len + side * 2) / step) + 1 }, (_, i) => Math.min(len + side, -side + i * step))
  for (const s of [-1, 1]) for (let i = 1; i < stops.length; i++) {
    const [a, b] = [stops[i - 1], stops[i]]
    if (!here(a) || !here(b)) continue
    const l = look(a, 0.6)
    const t = stone ? 0.11 : 0.09
    m.quad(at(a, y(a) - t, s * o), at(b, y(b) - t, s * o), at(b, y(b) + t, s * o), at(a, y(a) + t, s * o), cord, l)
    m.quad(at(a, y(a), s * o - t), at(b, y(b), s * o - t), at(b, y(b), s * o + t), at(a, y(a), s * o + t), cord, l)
    if (y(b) > deck + 0.3) m.quad(at(b - 0.035, deck - 0.1, s * o), at(b + 0.035, deck - 0.1, s * o), at(b + 0.035, y(b), s * o), at(b - 0.035, y(b), s * o), cord, l)
  }
}
