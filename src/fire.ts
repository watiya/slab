// 종이 불꽃. 물가 동네에서 하루 보기의 밤에만 물 위로 오른다. 자리는 시각으로 정해져서 영상에도 똑같이 담긴다
import * as THREE from 'three'
import { bounds, hash, inPoly, type P, type Poly } from './geo'

const FROM = 20.2
const TO = 23.4
const SHELLS = 11
const SPARKS = 96
const LAST = 1.25 // 하나가 오르고 퍼지고 지는 데 걸리는 시간(시각)
const COLORS = ['#ff7d5c', '#ffd35c', '#ff9fbd', '#8fd8ff', '#fff0c8', '#b7a3ff']

/** 점에서 물가 한 토막까지 */
const away = (p: P, a: P, b: P) => {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1])
}
/** 물 한가운데에서 쏘아 올릴 자리 몇 곳. 불꽃이 퍼질 만큼 넓은 물이 없으면 빈 줄 */
export function piers(water: Poly[]): P[] {
  const spots: { p: P; room: number }[] = []
  for (const q of water) {
    const [x0, z0, x1, z1] = bounds(q[0])
    for (let x = Math.max(-78, x0); x <= Math.min(78, x1); x += 6) for (let z = Math.max(-78, z0); z <= Math.min(78, z1); z += 6) {
      if (!inPoly(x, z, q)) continue
      let room = 40
      for (const r of q) r.forEach((b, i) => { room = Math.min(room, away([x, z], r[(i || r.length) - 1], b)) })
      if (room >= 13) spots.push({ p: [x, z], room })
    }
  }
  spots.sort((a, b) => b.room - a.room)
  const out: P[] = []
  for (const { p } of spots) if (out.length < 4 && out.every((o) => Math.hypot(o[0] - p[0], o[1] - p[1]) > 26)) out.push(p)
  return out
}

export function fireworks(water: Poly[]) {
  const from = piers(water)
  const strip = new THREE.BufferGeometry()
  // 가운데를 접은 길쭉한 종이띠. +y 가 날아가는 쪽
  strip.setAttribute('position', new THREE.Float32BufferAttribute([-0.32, 0, 0, 0, -0.9, 0.1, 0, 0.9, 0.1, 0.32, 0, 0, 0, 0.9, 0.1, 0, -0.9, 0.1], 3))
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false })
  const mesh = new THREE.InstancedMesh(strip, mat, SHELLS * SPARKS)
  mesh.frustumCulled = false
  mesh.visible = false
  const o = new THREE.Object3D()
  const up = new THREE.Vector3(0, 1, 0)
  const [v, c] = [new THREE.Vector3(), new THREE.Color()]
  return {
    mesh,
    at(hour: number | null) {
      mesh.visible = !!from.length && hour !== null && hour > FROM && hour < TO + LAST
      if (!mesh.visible) return
      let n = 0
      for (let s = 0; s < SHELLS; s++) {
        const t = (hour! - FROM - (s / (SHELLS - 1)) * (TO - FROM)) / LAST
        if (t <= 0 || t >= 1) continue
        const p = from[s % from.length]
        const [x, z] = [p[0] + (hash(s, 71) - 0.5) * 10, -p[1] + (hash(s, 72) - 0.5) * 10]
        const top = 36 + hash(s, 73) * 14
        const size = 20 + hash(s, 74) * 8
        const rise = Math.min(1, t / 0.28)
        const y = top * (1 - (1 - rise) ** 2)
        const open = Math.max(0, (t - 0.28) / 0.72)
        const spread = 1 - (1 - open) ** 3
        const [a, b] = [COLORS[s % COLORS.length], COLORS[(s * 5 + 4) % COLORS.length]]
        for (let i = 0; i < SPARKS; i++) {
          if (!open) {
            if (i > 4) break
            o.position.set(x, y - i * 3, z)
            o.quaternion.identity()
            o.scale.setScalar(1.7 - i * 0.26)
            c.set('#ffe9b0').multiplyScalar(1.3)
          } else {
            const q = 1 - (2 * (i + 0.5)) / SPARKS
            const r = Math.sqrt(1 - q * q)
            const w = i * 2.39996 + s
            const ring = i % 3 ? 1 : 0.58
            v.set(Math.cos(w) * r, q, Math.sin(w) * r)
            o.position.set(x, top, z).addScaledVector(v, size * ring * spread)
            o.position.y -= open * open * 11
            v.y -= open * 0.9
            o.quaternion.setFromUnitVectors(up, v.normalize())
            o.scale.setScalar((ring === 1 ? 2.6 : 1.9) * Math.min(1, open * 6) * Math.min(1, (1 - open) * 2.2))
            c.set(ring === 1 ? a : b).multiplyScalar(1.35 - open * 0.45)
          }
          o.updateMatrix()
          mesh.setMatrixAt(n, o.matrix)
          mesh.setColorAt(n++, c)
        }
      }
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    },
    dispose() { strip.dispose(); mat.dispose(); mesh.dispose() },
  }
}
