// 돌기둥 신전. 계단 두 단 위에 둘레 기둥을 세우고 안쪽 방과 처마 돌을 얹는다. 지붕은 부르는 쪽에서 접는다
import { bounds, unit, type P, type Ring } from './geo'
import { K } from './paper'
import { Paper, paler, type V } from './sheet'

type Base = [number, number, number, number]

export function temple(m: Paper, r: Ring, y0: number, y1: number, col: V, base: Base, s: number) {
  const [x0, z0, x1, z1] = bounds(r)
  const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2]
  const wide = Math.min(...r.map((p, i) => { const q = r[(i + 1) % r.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) }).filter((d) => d > 0.8), 6)
  const grow = (by: number): Ring => r.map(([x, z]) => { const u = unit([cx, cz], [x, z]); return [x + u[0] * by, z + u[1] * by] })
  const H = y1 - y0
  const step = Math.min(0.3, H * 0.1)
  m.sheet([grow(0.55)], y0 + step, step, paler(col, 0.3), { k: K.plain, s, base })
  m.sheet([grow(0.25)], y0 + step * 2, step, paler(col, 0.5), { k: K.plain, s, base })
  const [low, high] = [y0 + step * 2, y1 - H * 0.15]
  const w = Math.min(0.26, wide * 0.055)
  r.forEach((a, i) => {
    const b = r[(i + 1) % r.length]
    const d = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (d < 0.8) return
    const n = Math.max(2, Math.round(d / (w * 4.2)))
    for (let k = 0; k < n; k++) {
      const c: P = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]
      const u = unit(c, [cx, cz])
      const [x, z] = [c[0] + u[0] * w * 1.6, c[1] + u[1] * w * 1.6]
      m.side([[x - w, z - w], [x + w, z - w], [x + w, z + w], [x - w, z + w]], low, high, k % 2 ? col : paler(col, 0.25), { k: K.plain, s, base })
    }
  })
  const room = r.map(([x, z]): P => [cx + (x - cx) * 0.68, cz + (z - cz) * 0.68])
  m.side(room, low, high, [col[0] * 0.8, col[1] * 0.74, col[2] * 0.66], { k: K.plain, s, base })
  m.sheet([r], y1, H * 0.15, paler(col, 0.4), { k: K.plain, s, base })
}
