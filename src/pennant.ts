// 동네에 꽂는 종이 깃발. 글자는 캔버스에 써서 종이에 입힌다
import * as THREE from 'three'
import { uniforms } from './paper'

export const FONT = '720 92px "Slab Sans", Pretendard, "Apple SD Gothic Neo", sans-serif'
const TALL = 160 // 깃발 천의 캔버스 높이

export type Pennant = { group: THREE.Group; at: THREE.Vector3; wide: number; dispose(): void }

/** 천 높이 1, 깃대 끝이 원점. plate 는 끝이 반듯한 이름표 */
export function pennant(name: string, at: THREE.Vector3, color: string, plate = false): Pennant {
  const c = document.createElement('canvas')
  const g = c.getContext('2d')!
  g.font = FONT; g.letterSpacing = '-3px'
  const w = Math.ceil(g.measureText(name).width) + (plate ? 76 : 130)
  c.width = w; c.height = TALL
  g.fillStyle = plate ? color : '#fffdf7'
  g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); if (!plate) g.lineTo(w - 44, TALL / 2); g.lineTo(w, TALL); g.lineTo(0, TALL); g.fill()
  if (!plate) { g.fillStyle = color; g.fillRect(0, 0, 26, TALL) }
  g.font = FONT; g.letterSpacing = '-3px'; g.textBaseline = 'middle'; g.fillStyle = plate ? '#fff' : '#1f1d1a'
  g.fillText(name, plate ? 38 : 50, TALL / 2 + 6)
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const wide = w / TALL
  const cloth = new THREE.PlaneGeometry(wide, 1, 14, 1)
  const p = cloth.attributes.position
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / wide + 0.5; p.setXYZ(i, (plate ? u - 0.5 : u) * wide, p.getY(i) + 1.55, Math.sin(u * 5.2) * 0.09 * Math.min(1, u * 3)) }
  cloth.computeVertexNormals()
  const paper = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, depthTest: !plate, emissive: 0xffffff, emissiveMap: map })
  paper.onBeforeRender = () => { paper.emissiveIntensity = 0.1 + uniforms.uLamp.value * 0.5 }
  const wood = new THREE.MeshLambertMaterial({ color })
  const pole = new THREE.CylinderGeometry(0.055, 0.055, plate ? 1.1 : 2.15, 8).translate(0, plate ? 0.55 : 1.075, 0)
  const group = new THREE.Group()
  for (const m of [new THREE.Mesh(cloth, paper), new THREE.Mesh(pole, wood)]) { m.castShadow = true; m.receiveShadow = false; group.add(m) }
  // 이름표는 높은 건물 뒤에 있어도 읽힌다
  if (plate) group.children[0].renderOrder = 5
  group.position.copy(at)
  return { group, at, wide, dispose() { map.dispose(); cloth.dispose(); pole.dispose(); paper.dispose(); wood.dispose() } }
}
