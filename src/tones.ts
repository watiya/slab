// 종이 바꾸기. 색의 밝기만 남기고 종이 한 가지의 어두운 색과 밝은 색 사이로 옮긴다
import * as THREE from 'three'
import { uniforms } from './paper'

export type Tone = 'plain' | 'kraft' | 'white' | 'blue' | 'pink'
/** keep 은 원래 색을 남기는 정도 */
export const TONES: Record<Tone, { name: string; dark: string; pale: string; keep: number }> = {
  plain: { name: '색종이', dark: '#000000', pale: '#ffffff', keep: 1 },
  kraft: { name: '크라프트지', dark: '#7c5030', pale: '#f3dcb6', keep: 0.06 },
  white: { name: '흰 종이', dark: '#8d8c93', pale: '#fffdf9', keep: 0.05 },
  blue: { name: '푸른 종이', dark: '#1f4f96', pale: '#eaf3fd', keep: 0.03 },
  pink: { name: '분홍 종이', dark: '#a84a5e', pale: '#fff0ec', keep: 0.05 },
}
export const isTone = (s: unknown): s is Tone => typeof s === 'string' && Object.hasOwn(TONES, s)

/** 셰이더(paper.ts 의 toned)와 같은 셈이다. 화면 쪽 작업대와 종이 테두리 색에 쓴다 */
export function toned(hex: THREE.ColorRepresentation, tone: Tone) {
  const c = new THREE.Color(hex)
  const { dark, pale, keep } = TONES[tone]
  if (keep === 1) return c
  const k = Math.min(1, Math.max(0, (Math.sqrt(0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) - 0.22) / 0.74))
  return new THREE.Color(dark).lerp(new THREE.Color(pale), k).lerp(c, keep)
}

export function setTone(tone: Tone) {
  const t = TONES[tone]
  uniforms.uKeep.value = t.keep
  uniforms.uDark.value.set(t.dark)
  uniforms.uPale.value.set(t.pale)
}
