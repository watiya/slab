// 북쪽 도시의 겨울밤 하늘에 드리우는 오로라. 위로 갈수록 색이 바뀌는 좁은 색지 띠를 물결 따라 나란히 세운다
import * as THREE from 'three'
import { K } from './paper'
import { Paper, rgb, type Look, type V } from './sheet'

/** 하늘에 떠 있는 동안(시) */
export const NIGHT = [18.5, 27] as const
export const FOLDS = 2
export const STRIPS = 46

/** h 시에 f 번째 장막의 i 번째 띠 자리. 없는 시각이면 null */
export function stripAt(f: number, i: number, h: number, az: number, high: number) {
  const u = Math.min(1, (h - NIGHT[0]) / 1.2, (NIGHT[1] - h) / 1.2)
  if (u <= 0) return null
  const a = (az * Math.PI) / 180
  const [right, near] = [[-Math.cos(a), -Math.sin(a)], [Math.sin(a), -Math.cos(a)]]
  const t = i / (STRIPS - 1)
  const wave = Math.sin(t * 7 + h * 1.7 + f * 2.1) * 6 + Math.sin(t * 15 - h * 2.3) * 2
  const along = -28 + t * 112 + f * 6
  const away = -58 - f * 11 + wave
  const edge = Math.sin(Math.PI * Math.min(1, Math.max(0.04, t))) ** 0.6 // 양 끝은 짧게 잦아든다
  return {
    x: right[0] * along + near[0] * away, z: right[1] * along + near[1] * away,
    y: Math.min(high, 24) + 5 + f * 5 + Math.sin(t * 9 + h + f) * 2,
    turn: Math.PI - a + Math.cos(t * 7 + h * 1.7 + f * 2.1) * 0.45,
    tall: Math.max(0.5, (17 + Math.sin(t * 23 + h * 3.1 + f * 4) * 5) * edge * u),
  }
}

/** 높이 1 짜리 띠. 아래는 연두, 위는 보라 */
function strip() {
  const m = new Paper()
  const l: Look = { k: K.plain, cell: 2 }
  const rows: [number, V][] = [['#b8f5c4', 0, 2.2], ['#62dba6', 0.12, 2], ['#3fb8ae', 0.42, 1.7], ['#5f86cf', 0.68, 1.4], ['#8a6cc4', 0.86, 1.2]].map(([c, y, k]) => [y as number, rgb(c as string).map((v) => v * (k as number)) as V])
  rows.forEach(([y, c], i) => {
    const top = rows[i + 1]?.[0] ?? 1
    const [w, v] = [1.02 - y * 0.35, 1.02 - top * 0.35]
    m.tri([-w, y, 0], [w, y, 0], [v, top, 0], c, l)
    m.tri([-w, y, 0], [v, top, 0], [-v, top, 0], c, l)
  })
  return m.geometry()
}

export function aurora(mat: THREE.Material) {
  const mesh = new THREE.InstancedMesh(strip(), mat, FOLDS * STRIPS)
  mesh.frustumCulled = false
  mesh.visible = false
  const o = new THREE.Object3D()
  return {
    mesh,
    /** hour 가 null 이면 끈다 */
    at(hour: number | null, az: number, high: number) {
      mesh.visible = hour !== null && !!stripAt(0, 0, hour, az, high)
      if (!mesh.visible || hour === null) return
      for (let n = 0; n < FOLDS * STRIPS; n++) {
        const s = stripAt(Math.floor(n / STRIPS), n % STRIPS, hour, az, high)!
        o.position.set(s.x, s.y, s.z); o.rotation.set(0, s.turn, 0); o.scale.set(1, s.tall, 1)
        o.updateMatrix(); mesh.setMatrixAt(n, o.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}
