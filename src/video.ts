// 하루가 지나는 모습을 영상 한 편으로. 그린 장을 도구 없이 잘라 옮기고 브라우저가 묶는다
import type { Stage } from './scene'

const TYPES = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
export const videoType = () => (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream ? undefined : TYPES.find((t) => MediaRecorder.isTypeSupported(t)))

/** high 는 화면에서 담을 높이(px). 끝나면 영상, signal 로 멈추면 null */
export function record(stage: Stage, high: number, seconds: number, label: (g: CanvasRenderingContext2D, w: number, h: number) => void, onHour: (h: number, done: number) => void, signal: AbortSignal) {
  return new Promise<Blob | null>((ok, no) => {
    if (signal.aborted) return ok(null)
    const type = videoType()
    if (!type) return no(new Error('video'))
    const src = stage.canvas
    const cut = high * (src.height / src.clientHeight)
    const k = Math.min(1, 1920 / Math.max(src.width, cut))
    const c = document.createElement('canvas')
    // 부호기는 짝수 크기만 받는다
    c.width = Math.floor((src.width * k) / 2) * 2
    c.height = Math.floor((cut * k) / 2) * 2
    const g = c.getContext('2d', { alpha: false })!
    const stream = c.captureStream(30)
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 14_000_000 })
    const bits: Blob[] = []
    const close = () => { stage.onFrame = null; stream.getTracks().forEach((t) => t.stop()); signal.removeEventListener('abort', cancel) }
    // 첫 장이 담기기 전에 멈추면 onstop 이 오지 않는다
    const cancel = () => { stage.stop(); if (rec.state !== 'inactive') rec.stop(); else { close(); ok(null) } }
    rec.ondataavailable = (e) => { if (e.data.size) bits.push(e.data) }
    rec.onerror = () => { close(); stage.stop(); no(new Error('record')) }
    rec.onstop = () => { close(); if (signal.aborted) ok(null); else if (bits.length) ok(new Blob(bits, { type: type.split(';')[0] })); else no(new Error('empty')) }
    signal.addEventListener('abort', cancel)
    stage.onFrame = () => {
      g.drawImage(src, 0, 0, src.width, cut, 0, 0, c.width, c.height)
      label(g, c.width, c.height)
      if (rec.state === 'inactive' && !bits.length && !signal.aborted) rec.start(1000)
    }
    // 마지막 장이 잠깐 머문 뒤 끝낸다
    stage.play({ from: 5, loop: false, day: seconds, onHour, onEnd: () => { if (!signal.aborted) setTimeout(() => { if (rec.state !== 'inactive') rec.stop() }, 500) } })
  })
}
