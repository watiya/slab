// 봄 낮 풀밭의 나비. 반딧불처럼 나무 곁을 맴돌고, 날개를 접었다 편다
import * as THREE from 'three'
import { hash, type P } from './geo'
import { K } from './paper'
import { Paper, paler, rgb, type Look, type V } from './sheet'

const TINTS = ['#f7c948', '#ffffff', '#f08fb0', '#7fb4e6', '#f59a5b']
const MANY = 70

/** 나비가 나와 있는 만큼(0~1). 아침에 나와 해 지기 전에 숨는다 */
export const outAt = (h: number) => Math.max(0, Math.min(1, (h - 7.5) / 1.5, (18 - h) / 1.5))

/** 날개를 편 정도(0.15~1). 접힌 채 멈추지 않는다 */
export const wingAt = (h: number, i: number) => 0.575 + Math.sin(h * 40 + hash(i, 221) * 6.283) * 0.425

/** +z 를 보고 나는 나비. 폭을 줄이면 날개를 접은 모양이 된다 */
function moth() {
  const m = new Paper()
  const l: Look = { k: K.plain }
  const white = rgb('#ffffff')
  const both = (a: V, b: V, c: V, col: V) => { m.tri(a, b, c, col, l); m.tri(c, b, a, col, l) }
  for (const s of [-1, 1]) {
    both([0, 0, 0.25], [s * 1.5, 0.7, 1.25], [s * 1.35, 0.6, -0.1], white)
    both([0, 0, 0.25], [s * 1.35, 0.6, -0.1], [0, 0, -0.35], white)
    both([0, 0, -0.1], [s * 1.05, 0.45, -0.25], [s * 0.7, 0.3, -1.1], paler(white, -0.1))
  }
  both([0.1, 0.05, 0.8], [-0.1, 0.05, 0.8], [0, 0.05, -0.8], rgb('#4b3a35'))
  return m.geometry()
}

export function flutter(mat: THREE.Material, spots: P[]) {
  const all = spots.slice(0, MANY)
  const mesh = new THREE.InstancedMesh(moth(), mat, Math.max(1, all.length))
  mesh.visible = false
  all.forEach((_, i) => mesh.setColorAt(i, new THREE.Color(TINTS[i % TINTS.length])))
  const o = new THREE.Object3D()
  return {
    mesh,
    /** hour 가 null 이면 숨긴다 */
    at(hour: number | null) {
      mesh.count = hour === null ? 0 : Math.round(all.length * outAt(hour))
      mesh.visible = mesh.count > 0
      if (!mesh.visible || hour === null) return
      for (let i = 0; i < mesh.count; i++) {
        const w = hour * (5 + hash(i, 222) * 4) + hash(i, 223) * 6.283
        o.position.set(all[i][0] + Math.sin(w) * 1.3, 2 + hash(i, 224) * 2 + Math.sin(w * 2.3) * 0.5, -all[i][1] + Math.cos(w) * 1.3)
        o.rotation.set(0, w + Math.PI / 2, 0)
        const k = 0.4 + hash(i, 225) * 0.16
        o.scale.set(k * wingAt(hour, i), k * (1.6 - wingAt(hour, i)), k)
        o.updateMatrix()
        mesh.setMatrixAt(i, o.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}
