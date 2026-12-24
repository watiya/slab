// 하버브리지의 강철 아치. 두 겹 활 모양 뼈대를 나란히 세우고 다리 바닥까지 가는 줄을 내린다
import { K } from './paper'
import { Paper, rgb, type Look, type V } from './sheet'

/** 자료의 아치(10cm): 시작과 끝 자리, 반폭, 꼭대기 높이. 판 밖으로 나가는 쪽은 판 끝에서 자른다 */
export type Arch = [number, number, number, number, number, number]

const PANELS = 28

export function arch(m: Paper, [x0, y0, x1, y1, half, top]: Arch, S: number, lift: number, edge: number, deck: number) {
  const len = Math.hypot(x1 - x0, y1 - y0) * S
  const d = [(x1 - x0) * S / len, (y1 - y0) * S / len]
  // 판 안에 남는 데까지. 양 끝점이 다 밖이면 세우지 않는다
  const room = (p: number, k: number) => (k > 0 ? (edge - p) / k : k < 0 ? (-edge - p) / k : Infinity)
  const reach = Math.min(len, room(x0 * S, d[0]), room(y0 * S, d[1]))
  if (reach <= 0) return
  const n = Math.max(2, Math.round((reach / len) * PANELS))
  const H = top * S * lift
  const low = (u: number) => H * 0.86 * 4 * u * (1 - u) + 0.2
  const high = (u: number) => H * (0.42 + 0.58 * 4 * u * (1 - u))
  const [steel, pale] = [rgb('#8fa6ae'), rgb('#b4c4c8')]
  for (const s of [-1, 1]) {
    const o = s * half * S
    const at = (u: number, y: number, k = 0): V => [x0 * S + d[0] * u * len - d[1] * (o + k), y, -(y0 * S + d[1] * u * len + d[0] * (o + k))]
    const l = (u: number): Look => ({ k: K.plain, base: [...at(u, 0).map((q, i) => (i === 1 ? 0 : q)) as V, 0.3 + u * 0.3] })
    /** 옆에서 보이는 판 한 줄과 위에서 보이는 윗면 */
    const rib = (u0: number, a: number, u1: number, b: number, w: number, col: V) => {
      const look = l(u0)
      for (const k of [-0.22, 0.22]) m.quad(at(u0, a - w, k), at(u1, b - w, k), at(u1, b + w, k), at(u0, a + w, k), col, look)
      m.quad(at(u0, a + w, -0.22), at(u1, b + w, -0.22), at(u1, b + w, 0.22), at(u0, a + w, 0.22), pale, { ...look, k: K.edge })
    }
    const post = (u: number, a: number, b: number, w: number, k: number, col: V) => m.quad(at(u - w / len, a, k), at(u + w / len, a, k), at(u + w / len, b, k), at(u - w / len, b, k), col, l(u))
    for (let i = 0; i < n; i++) {
      const [u, v] = [(i / n) * reach / len, ((i + 1) / n) * reach / len]
      rib(u, low(u), v, low(v), 0.24, steel)
      rib(u, high(u), v, high(v), 0.24, steel)
      post(v, low(v), high(v), 0.11, 0, steel)
      // 빗대는 뼈. 가운데로 갈수록 올라간다
      const [a, b] = u < 0.5 ? [high(u), low(v)] : [low(u), high(v)]
      m.quad(at(u, a - 0.13, 0), at(v, b - 0.13, 0), at(v, b + 0.13, 0), at(u, a + 0.13, 0), pale, l(u))
      if (low(v) > deck + 0.4) post(v, deck, low(v), 0.05, 0, pale)
    }
  }
  // 두 아치를 잇는 가로대
  for (let i = 1; i <= n; i += 2) {
    const u = (i / n) * reach / len
    const at = (o: number, y: number, k: number): V => [x0 * S + d[0] * (u * len + k) - d[1] * o, y, -(y0 * S + d[1] * (u * len + k) + d[0] * o)]
    const y = high(u)
    m.quad(at(half * S, y, -0.16), at(half * S, y, 0.16), at(-half * S, y, 0.16), at(-half * S, y, -0.16), pale, { k: K.plain, base: [at(0, 0, 0)[0], 0, at(0, 0, 0)[2], 0.3 + u * 0.3] })
  }
}
