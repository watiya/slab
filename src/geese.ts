// 가을밤 하늘의 보름달과 기러기 떼. 달은 모형 뒤편에 떠오르고, 기러기는 시옷 자로 줄지어 그 앞을 건너간다
import * as THREE from 'three'
import { K } from './paper'
import { Paper, paler, rgb, type Look, type V } from './sheet'

/** 하늘에 떠 있는 동안(시) */
export const DUSK = [18, 25] as const
export const FLOCK = 9

const frame = (az: number) => {
  const a = (az * Math.PI) / 180
  return { right: [-Math.cos(a), -Math.sin(a)], near: [Math.sin(a), -Math.cos(a)] } // 화면의 오른쪽, 보는 사람 쪽
}

/** h 시의 달. 화면 오른쪽 뒤에서 떠올라 머물다가 새벽 전에 진다. 없는 시각이면 null */
export function moonAt(h: number, az: number, high: number) {
  const u = Math.min(1, (h - DUSK[0]) / 1.5, (DUSK[1] + 2 - h) / 1.5)
  if (u <= 0) return null
  const { right, near } = frame(az)
  return { x: right[0] * 46 - near[0] * 62, y: high + 4 + 18 * u, z: right[1] * 46 - near[1] * 62, size: 11 * Math.min(1, u * 2) }
}

/** h 시에 i 번째 기러기의 자리. 맨 앞이 0, 양옆으로 번갈아 처진다 */
export function gooseAt(i: number, h: number, az: number, high: number) {
  const u = (h - DUSK[0]) / (DUSK[1] - DUSK[0])
  if (u <= 0 || u >= 1) return null
  const { right, near } = frame(az)
  const [back, side] = [Math.ceil(i / 2) * 5, Math.ceil(i / 2) * 3.9 * (i % 2 ? 1 : -1)]
  const along = -84 + u * 190 - back
  const away = -30 + side
  return {
    x: right[0] * along + near[0] * away, z: right[1] * along + near[1] * away,
    y: high + 13 + u * 5 + Math.sin(i * 1.9 + h * 5) * 0.5,
    turn: Math.atan2(-right[1], right[0]),
    flap: 0.55 + Math.sin(h * 26 + i * 1.3) * 0.75,
    size: 2.2 * Math.min(1, u * 12, (1 - u) * 12),
  }
}

/** +x 를 보고 나는 기러기. 날개 끝의 높이가 1 이라 세로 배율로 날갯짓한다 */
function goose() {
  const m = new Paper()
  const l: Look = { k: K.plain, cell: 2 }
  const [body, wing, tip] = [rgb('#fff3dc').map((v) => v * 1.6) as V, rgb('#f6e6c8').map((v) => v * 1.6) as V, rgb('#a5785a')]
  const both = (a: V, b: V, c: V, col: V) => { m.tri(a, b, c, col, l); m.tri(c, b, a, paler(col, -0.12), l) }
  for (const z of [-1, 1]) {
    both([2.1, 0, 0], [0.4, 0, 0.32 * z], [-1.5, 0, 0], body)
    both([0.75, 0, 0.1 * z], [0.35, 0.55, 1.5 * z], [-0.55, 0, 0.1 * z], wing)
    both([0.35, 0.55, 1.5 * z], [-0.5, 1, 2.9 * z], [-0.55, 0, 0.1 * z], paler(wing, 0.2))
    both([0.35, 0.55, 1.5 * z], [-0.5, 1, 2.9 * z], [-0.1, 0.72, 2.1 * z], tip)
  }
  both([2.1, 0, 0], [1.75, 0, 0.13], [1.75, 0, -0.13], tip)
  both([-1.2, 0, 0], [-2, 0, 0.42], [-2, 0, -0.42], body)
  return m.geometry()
}

/** 앞뒤로 볼 수 있는 둥근 달. 바다 얼룩을 색지로 덧댄다 */
function disc() {
  const m = new Paper()
  const l: Look = { k: K.plain, cell: 2 }
  const round = (x: number, y: number, r: number, z: number, c: V, n: number) => {
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * 6.283, ((i + 1) / n) * 6.283]
      const [p, q]: V[] = [[x + Math.cos(a) * r, y + Math.sin(a) * r, z], [x + Math.cos(b) * r, y + Math.sin(b) * r, z]]
      m.tri([x, y, z], p, q, c, l)
    }
  }
  const [pale, dim] = [rgb('#ffe9ad').map((v) => v * 3) as V, rgb('#f3cf86').map((v) => v * 2.7) as V]
  round(0, 0, 1, 0, pale, 40)
  for (const [x, y, r] of [[-0.35, 0.3, 0.24], [0.02, 0.45, 0.15], [0.3, -0.05, 0.2], [-0.15, -0.42, 0.17], [-0.5, -0.1, 0.11]]) round(x, y, r, 0.02, dim, 16)
  return m.geometry()
}

export function geese(mat: THREE.Material) {
  const moon = new THREE.Mesh(disc(), mat)
  const flock = new THREE.InstancedMesh(goose(), mat, FLOCK)
  flock.frustumCulled = false
  moon.visible = flock.visible = false
  const o = new THREE.Object3D()
  return {
    meshes: [moon, flock] as THREE.Mesh[],
    /** hour 가 null 이면 끈다 */
    at(hour: number | null, az: number, high: number) {
      const at = hour === null ? null : moonAt(hour, az, high)
      moon.visible = !!at
      if (at) { moon.position.set(at.x, at.y, at.z); moon.scale.setScalar(at.size); moon.rotation.set(-0.35, Math.PI - (az * Math.PI) / 180, 0, 'YXZ') }
      flock.visible = hour !== null && !!gooseAt(0, hour, az, high)
      if (!flock.visible || hour === null) return
      for (let i = 0; i < FLOCK; i++) {
        const g = gooseAt(i, hour, az, high)!
        o.position.set(g.x, g.y, g.z); o.rotation.set(0, g.turn, 0); o.scale.set(g.size, g.size * g.flap, g.size)
        o.updateMatrix(); flock.setMatrixAt(i, o.matrix)
      }
      flock.instanceMatrix.needsUpdate = true
    },
  }
}
