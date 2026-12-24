// 여름 하루 보기의 소나기: 종이 구름이 몰려와 빗줄기를 뿌리고, 그치면 종이 무지개가 선다
import * as THREE from 'three'
import { hash } from './geo'
import { K } from './paper'
import { Paper, paler, rgb, type Look, type V } from './sheet'

const DROPS = 320
const CLOUDS = 6
/** 무지개의 바깥 반지름과 띠 너비 */
const BOW = 50
const BAND = 1.7
const COLORS = ['#e8604c', '#f29a4a', '#f6cf5c', '#7fbf78', '#4f9fc6', '#8576bf']

const ease = (a: number, b: number, h: number) => { const t = Math.max(0, Math.min(1, (h - a) / (b - a))); return t * t * (3 - 2 * t) }
/** 시각에 따른 비와 무지개(0~1). 비가 잦아들 때 무지개가 펴진다 */
export const showerAt = (h: number) => ({ cloud: ease(11.4, 12.6, h) * (1 - ease(15.2, 16.4, h)), rain: ease(12.2, 12.8, h) * (1 - ease(14.8, 15.4, h)), bow: ease(15, 16.2, h) * (1 - ease(18.4, 19.2, h)) })

const l: Look = { k: K.plain }

function drop() {
  const m = new Paper()
  for (const [x, z] of [[0.17, 0], [0, 0.17]]) m.quad([-x, 0, -z], [x, 0, z], [x, 4.2, z], [-x, 4.2, -z], rgb('#4f93c4'), l)
  return m.geometry()
}

/** 바닥이 납작한 뭉게구름. 각진 덩이 넷을 겹친다 */
function cloud() {
  const m = new Paper()
  const c = rgb('#eef2f8')
  for (const [x, z, r] of [[0, 0, 5], [5.4, 0.8, 3.6], [-5.2, -0.6, 3.9], [1.6, 3, 3.4]]) {
    const n = 9
    const line: [number, number][] = [[0.55, 0], [1, 0.26], [0.92, 0.62], [0.56, 0.96], [0, 1.1]]
    const p = (i: number, [k, h]: [number, number]): V => [x + Math.cos((i / n) * 6.2832) * r * k, h * r * 0.8, z + Math.sin((i / n) * 6.2832) * r * k]
    for (let i = 0; i < n; i++) {
      const col = i % 2 ? c : paler(c, 0.5)
      m.tri([x, 0, z], p(i, line[0]), p(i + 1, line[0]), c, l)
      for (let j = 1; j < line.length; j++) line[j][0] ? m.quad(p(i + 1, line[j - 1]), p(i, line[j - 1]), p(i, line[j]), p(i + 1, line[j]), col, l) : m.tri(p(i + 1, line[j - 1]), p(i, line[j - 1]), p(i, line[j]), col, l)
    }
  }
  return m.geometry()
}

/** 색지 여섯 띠를 부채처럼 접어 이은 무지개. 앞뒤 두 면이다 */
function bow() {
  const m = new Paper()
  const n = 28
  COLORS.forEach((hex, b) => {
    const [r1, r0] = [BOW - b * BAND, BOW - (b + 1) * BAND]
    for (let i = 0; i < n; i++) {
      const [a, c] = [(i / n) * Math.PI, ((i + 1) / n) * Math.PI]
      const at = (r: number, t: number, z: number): V => [Math.cos(t) * r, Math.sin(t) * r, z]
      const col = i % 2 ? rgb(hex) : paler(rgb(hex), 0.14)
      m.quad(at(r0, a, 0.4), at(r1, a, 0.4), at(r1, c, 0.4), at(r0, c, 0.4), col, l)
      m.quad(at(r1, a, -0.4), at(r0, a, -0.4), at(r0, c, -0.4), at(r1, c, -0.4), col, l)
    }
  })
  return m.geometry()
}

/** az 는 그 동네의 첫 각도. 무지개는 그 각도에서 동네 뒤에 정면으로 선다 */
export function shower(mat: THREE.Material, az: number, high: number) {
  const rain = new THREE.InstancedMesh(drop(), mat, DROPS)
  const clouds = new THREE.InstancedMesh(cloud(), mat, CLOUDS)
  const arch = new THREE.Mesh(bow(), mat)
  const a = (az * Math.PI) / 180
  arch.position.set(-Math.sin(a) * 62, 0.3, Math.cos(a) * 62)
  arch.rotation.y = Math.PI - a
  const meshes = [rain, clouds, arch]
  for (const x of meshes) x.visible = false
  const o = new THREE.Object3D()
  const top = high + 12
  return {
    meshes,
    /** hour 가 null 이면 걷는다 */
    at(hour: number | null, t: number) {
      const s = hour === null ? { cloud: 0, rain: 0, bow: 0 } : showerAt(hour)
      rain.visible = s.rain > 0
      clouds.visible = s.cloud > 0
      arch.visible = s.bow > 0
      if (clouds.visible) {
        for (let i = 0; i < CLOUDS; i++) {
          o.position.set((hash(i, 71) - 0.5) * 40 + ((i % 3) - 1) * 52 + t * 1.2 % 8, top + hash(i, 72) * 5, (i < 3 ? -34 : 34) + (hash(i, 73) - 0.5) * 22)
          o.rotation.set(0, hash(i, 74) * 6.28, 0)
          o.scale.setScalar(s.cloud * (1.1 + hash(i, 75) * 0.5) + 0.001)
          o.updateMatrix()
          clouds.setMatrixAt(i, o.matrix)
        }
        clouds.instanceMatrix.needsUpdate = true
      }
      if (rain.visible) {
        o.rotation.set(0, 0, 0.1)
        rain.count = Math.round(DROPS * s.rain)
        for (let i = 0; i < rain.count; i++) {
          const fall = (hash(i, 76) + t * (0.9 + hash(i, 77) * 0.4)) % 1
          o.position.set((hash(i, 78) - 0.5) * 180 + fall * 4, 0.6 + (1 - fall) * (top - 2), (hash(i, 79) - 0.5) * 130)
          o.scale.setScalar(1)
          o.updateMatrix()
          rain.setMatrixAt(i, o.matrix)
        }
        rain.instanceMatrix.needsUpdate = true
      }
      if (arch.visible) arch.scale.set(0.7 + s.bow * 0.3, Math.max(0.001, s.bow), 1)
    },
  }
}
