// 여름밤 풀밭의 반딧불. 나무 곁에 모여 뜨고, 시각을 따라 천천히 떠다닌다
import * as THREE from 'three'
import { hash, type P } from './geo'
import { K } from './paper'
import { Paper, rgb, type Look, type V } from './sheet'

const MANY = 150

/** 시각에 따른 밝기(0~1). 해가 지면 하나둘 켜지고 새벽 전에 꺼진다 */
export const glowAt = (h: number) => Math.max(0, Math.min(1, (h - 19.4) / 1.2, (27 - h) / 1.5))

/** 반딧불이 모일 자리. 풀밭이면서 나무에서 가까운 곳만 고른다 */
export function haunts(trees: { x: number; z: number }[], lawn: (x: number, z: number) => boolean): P[] {
  const out: P[] = []
  for (let i = 0; i < 1200 && out.length < MANY && trees.length; i++) {
    const t = trees[Math.floor(hash(i, 211) * trees.length)]
    const [a, r] = [hash(i, 212) * 6.283, 1.4 + hash(i, 213) * 3]
    const [x, z] = [t.x + Math.cos(a) * r, t.z + Math.sin(a) * r]
    if (Math.abs(x) < 96 && Math.abs(z) < 96 && lawn(x, z)) out.push([x, z])
  }
  return out
}

function fly() {
  const m = new Paper()
  const l: Look = { k: K.plain, cell: 2 }
  const c = rgb('#dcff6a').map((v) => v * 3.4) as V
  const ring: V[] = [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]]
  ring.forEach((p, i) => { const q = ring[(i + 1) % 4]; m.tri(q, p, [0, 1.3, 0], c, l); m.tri(p, q, [0, -1.3, 0], c, l) })
  return m.geometry()
}

export function glow(mat: THREE.Material, spots: P[]) {
  const mesh = new THREE.InstancedMesh(fly(), mat, Math.max(1, spots.length))
  mesh.visible = false
  const o = new THREE.Object3D()
  return {
    mesh,
    /** hour 가 null 이면 끈다 */
    at(hour: number | null) {
      const on = hour === null ? 0 : glowAt(hour)
      mesh.count = Math.round(spots.length * on)
      mesh.visible = mesh.count > 0
      if (!mesh.visible || hour === null) return
      for (let i = 0; i < mesh.count; i++) {
        const w = hour * (3 + hash(i, 214) * 3) + hash(i, 215) * 6.283
        o.position.set(spots[i][0] + Math.sin(w) * 0.9, 1.5 + hash(i, 216) * 3 + Math.sin(w * 1.7) * 0.5, -spots[i][1] + Math.cos(w * 0.8) * 0.9)
        o.scale.setScalar(0.15 + hash(i, 217) * 0.12)
        o.updateMatrix()
        mesh.setMatrixAt(i, o.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}
