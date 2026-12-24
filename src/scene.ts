// 그리기. 움직이는 동안은 한 장만 빠르게, 멈추면 큰 광원과 하늘빛을 여러 번 나눠 겹친 뒤 그리기를 멈춘다
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { lightAt, type Season } from './light'
import type { Model } from './model'
import { paperDepth, paperMaterial, uniforms } from './paper'
import type { Town } from './towns'

export type Insets = { top: number; right: number; bottom: number; left: number }
const RAD = Math.PI / 180

export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly material = paperMaterial()
  readonly depth = paperDepth()
  readonly stats = { frames: 0, calls: 0, samples: 0 }
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(24, 1, 20, 9000)
  private controls: OrbitControls
  private sun = new THREE.DirectionalLight()
  private sky = new THREE.DirectionalLight()
  private hemi = new THREE.HemisphereLight(0xffffff, 0x000000)
  private bounce = new THREE.AmbientLight()
  private live = target(4)
  private still = target(4)
  private sum = target(0)
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  private quadScene = new THREE.Scene()
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private add = post(/* glsl */ `gl_FragColor = vec4(texture2D(a, vUv).rgb, k);`)
  private show = post(/* glsl */ `
    vec3 c = mix(texture2D(a, vUv).rgb, texture2D(b, vUv).rgb, k);
    vec2 q = vUv - 0.5;
    c *= 1.0 - dot(q, q) * shade;
    c = mix(c, 0.82 + 0.18 * (1.0 - exp(-(c - 0.82) / 0.18)), step(0.82, c));
    c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
    gl_FragColor = vec4(c, 1.0);`)
  private model: Model | null = null
  private town: Town | null = null
  private hour = 14
  private count = 0
  private readonly total: number
  private dirty = true
  private lightDirty = true
  private settle = 0
  private growFrom = -1
  private raf = 0
  private busy = false
  /** 보는 각도나 거리가 바뀐 장을 그린 뒤에 부른다 */
  onView: () => void = () => {}
  private waiters: (() => void)[] = []
  private size = { w: 1, h: 1, dpr: 1 }
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
  private shift = { x: 0, y: 0 }
  private fitDistance = 600

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false })
    const r = this.renderer
    r.info.autoReset = false
    r.shadowMap.enabled = true
    r.shadowMap.type = THREE.PCFShadowMap
    r.shadowMap.autoUpdate = false
    const phone = matchMedia('(pointer: coarse)').matches
    this.total = phone ? 28 : 56
    for (const [l, size] of [[this.sun, phone ? 2048 : 4096], [this.sky, phone ? 1024 : 2048]] as const) {
      l.castShadow = true
      l.shadow.mapSize.set(size, size)
      Object.assign(l.shadow.camera, { left: -165, right: 165, top: 165, bottom: -165, near: 50, far: 800 })
      l.shadow.normalBias = 0.16
      l.shadow.bias = -0.0006
      this.scene.add(l, l.target)
    }
    this.scene.add(this.hemi, this.bounce)
    this.quad.frustumCulled = false
    this.quadScene.add(this.quad)

    const c = (this.controls = new OrbitControls(this.camera, canvas))
    c.enableDamping = true
    c.dampingFactor = 0.09
    c.rotateSpeed = 0.7
    c.minPolarAngle = 6 * RAD
    c.maxPolarAngle = 80 * RAD
    c.zoomSpeed = 0.9
    c.addEventListener('start', () => this.wake())
    c.addEventListener('change', () => {
      const t = c.target
      t.set(clamp(t.x, 90), Math.min(40, Math.max(-4, t.y)), clamp(t.z, 90))
      this.dirty = true
      this.wake()
    })
    canvas.addEventListener('webglcontextrestored', () => { this.lightDirty = true; this.touch() })
  }

  setModel(model: Model | null, town: Town, season: Season, grow: boolean) {
    if (this.model) { this.scene.remove(this.model.group); this.model.dispose() }
    this.model = model
    this.town = town
    if (model) { model.season(season); this.scene.add(model.group) }
    this.growFrom = grow ? 0 : -1
    uniforms.uGrow.value = grow ? 0 : 1
    this.lightDirty = true
    this.home()
  }
  setSeason(s: Season) { this.model?.season(s); this.touch() }
  setHour(h: number) { this.hour = h; this.lightDirty = true; this.touch() }
  get tall() { return this.size.w < this.size.h }

  resize(w: number, h: number, insets: Insets) {
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const turned = this.size.w < this.size.h !== w < h
    const zoom = this.camera.position.distanceTo(this.controls.target) / this.fitDistance
    this.size = { w, h, dpr }
    this.insets = insets
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
    for (const t of [this.live, this.still, this.sum]) t.setSize(Math.round(w * dpr), Math.round(h * dpr))
    if (turned) this.home()
    else if (this.model) {
      this.fit()
      const d = this.camera.position.clone().sub(this.controls.target)
      this.camera.position.copy(this.controls.target).add(d.setLength(this.fitDistance * zoom))
    }
    this.touch()
  }

  /** 동네마다 정해 둔 첫 각도로 */
  home() {
    if (!this.town) return
    const v = this.tall ? this.town.tall : this.town.view
    this.controls.target.set(0, 2, 0)
    this.camera.position.copy(this.direction(v.az, v.el)).add(this.controls.target)
    this.fit()
    this.camera.position.copy(this.direction(v.az, v.el).multiplyScalar(this.fitDistance)).add(this.controls.target)
    this.controls.update()
    this.touch()
  }
  private direction(az: number, el: number) {
    return new THREE.Vector3(Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), -Math.cos(az * RAD) * Math.cos(el * RAD))
  }

  /** 도구에 가리지 않는 자리 안에 모형 전체가 들어오는 거리와 화면 이동을 구한다 */
  private fit() {
    const { w, h } = this.size
    const i = this.insets
    const dir = this.camera.position.clone().sub(this.controls.target).normalize()
    const pts = [-113, 113].flatMap((x) => [-113, 113].flatMap((z) => [-12, 0].map((y) => new THREE.Vector3(x, y, z)))).concat(this.model?.tops ?? [], this.model?.sign(this.tall) ?? [])
    const cam = new THREE.PerspectiveCamera(this.camera.fov, w / h, 1, 5000)
    const [sw, sh] = [w - i.left - i.right, h - i.top - i.bottom]
    let [lo, hi] = [150, 4000]
    const box = new THREE.Box2()
    const measure = (d: number) => {
      cam.position.copy(dir).multiplyScalar(d).add(new THREE.Vector3(0, 2, 0))
      cam.lookAt(0, 2, 0)
      cam.updateMatrixWorld()
      box.makeEmpty()
      const v = new THREE.Vector3()
      for (const p of pts) { v.copy(p).project(cam); box.expandByPoint(new THREE.Vector2(((v.x + 1) * w) / 2, ((1 - v.y) * h) / 2)) }
      return box.max.x - box.min.x <= sw && box.max.y - box.min.y <= sh
    }
    for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (measure(m)) hi = m; else lo = m }
    measure(hi)
    this.fitDistance = hi
    this.shift = { x: (box.min.x + box.max.x) / 2 - (i.left + sw / 2), y: (box.min.y + box.max.y) / 2 - (i.top + sh / 2) }
    this.controls.minDistance = hi * 0.16
    this.controls.maxDistance = hi * 1.35
    this.camera.aspect = w / h
    this.camera.setViewOffset(w, h, this.shift.x, this.shift.y, w, h)
  }

  /** 지금 모형이 화면에서 차지하는 네모(px). 확인용 */
  modelBox() {
    const b = new THREE.Box2()
    const v = new THREE.Vector3()
    this.camera.updateMatrixWorld()
    for (const x of [-100, 100]) for (const z of [-100, 100]) for (const y of [-12, 0]) { v.set(x, y, z).project(this.camera); b.expandByPoint(new THREE.Vector2(((v.x + 1) * this.size.w) / 2, ((1 - v.y) * this.size.h) / 2)) }
    for (const p of this.model?.tops ?? []) { v.copy(p).project(this.camera); b.expandByPoint(new THREE.Vector2(((v.x + 1) * this.size.w) / 2, ((1 - v.y) * this.size.h) / 2)) }
    return { left: b.min.x, top: b.min.y, right: b.max.x, bottom: b.max.y }
  }
  /** 화면의 네모(px) 뒤에 모형이 지나가는지. 글이 모형에 묻히는지 볼 때 쓴다 */
  covers(r: { left: number; top: number; right: number; bottom: number }) {
    if (!this.model) return false
    this.camera.updateMatrixWorld()
    const { w, h } = this.size
    const ray = new THREE.Raycaster()
    const board = new THREE.Box3(new THREE.Vector3(-112, -12, -112), new THREE.Vector3(112, 1, 112))
    const hit = new THREE.Vector3()
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) {
      const [x, y] = [r.left + ((r.right - r.left) * i) / 8, r.top + ((r.bottom - r.top) * j) / 4]
      ray.setFromCamera(new THREE.Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), this.camera)
      if (ray.ray.intersectBox(board, hit)) return true
    }
    // 건물은 바닥에서 꼭대기까지 몇 점을 찍어 본다
    for (const p of this.model.tops) for (let k = 0; k <= 6; k++) {
      hit.set(p.x, (p.y * k) / 6, p.z).project(this.camera)
      const [x, y] = [((hit.x + 1) * w) / 2, ((1 - hit.y) * h) / 2]
      if (hit.z < 1 && x > r.left - 10 && x < r.right + 10 && y > r.top - 4 && y < r.bottom + 10) return true
    }
    return false
  }
  pose() { return { az: Math.round(this.controls.getAzimuthalAngle() / RAD), polar: Math.round(this.controls.getPolarAngle() / RAD), distance: Math.round(this.controls.getDistance()) } }

  turn(az: number, el: number) {
    const o = this.camera.position.clone().sub(this.controls.target)
    const s = new THREE.Spherical().setFromVector3(o)
    s.theta += az * RAD
    s.phi = Math.min(this.controls.maxPolarAngle, Math.max(this.controls.minPolarAngle, s.phi + el * RAD))
    this.camera.position.copy(o.setFromSpherical(s)).add(this.controls.target)
    this.controls.update()
  }
  zoom(k: number) {
    const o = this.camera.position.clone().sub(this.controls.target)
    const d = Math.min(this.controls.maxDistance, Math.max(this.controls.minDistance, o.length() * k))
    this.camera.position.copy(o.setLength(d)).add(this.controls.target)
    this.controls.update()
  }

  touch() { this.dirty = true; this.wake() }
  private wake() { if (!this.raf && !this.busy) this.raf = requestAnimationFrame(this.tick) }
  /** 겹쳐 그리기까지 끝나면 풀린다 */
  settled() { return new Promise<void>((ok) => { this.waiters.push(ok); this.wake() }) }

  private tick = () => {
    this.raf = 0
    if (this.busy) return
    if (!this.model) { this.waiters.splice(0).forEach((f) => f()); return }
    const now = performance.now()
    this.controls.update()
    if (this.growFrom >= 0) {
      // 첫 장은 셰이더를 준비하느라 오래 걸려서, 그린 다음부터 시간을 잰다
      const t = this.growFrom ? (now - this.growFrom) / 1350 : 0
      uniforms.uGrow.value = Math.min(1, t)
      if (t >= 1) this.growFrom = -1
      this.dirty = this.lightDirty = true
    }
    if (this.dirty) {
      this.dirty = false
      this.count = 0
      this.settle = now + 90
      this.renderer.info.reset()
      this.setLight(null)
      this.draw(this.live, this.camera)
      this.compose(this.live, this.sum, 0)
      this.stats.frames++
      this.stats.calls = this.renderer.info.render.calls
      this.onView()
      if (this.growFrom === 0) this.growFrom = performance.now()
    } else if (now >= this.settle && this.count < this.total) {
      this.sample(this.count, this.camera, this.still, this.sum)
      this.count++
      const k = Math.min(1, Math.max(0, (this.count - 6) / (this.total * 0.6)))
      this.compose(this.live, this.sum, k * k * (3 - 2 * k))
      this.stats.frames++
      this.stats.samples++
    }
    if (this.dirty || this.count < this.total) this.wake()
    else this.waiters.splice(0).forEach((f) => f())
  }

  /** jitter 가 없으면 움직이는 동안의 빛, 있으면 큰 광원과 하늘의 한 갈래 */
  private setLight(jitter: { i: number } | null) {
    const L = lightAt(this.hour)
    uniforms.uLamp.value = L.lamp
    uniforms.uMotion.value = jitter ? 0 : 1
    const v = this.town ? (this.tall ? this.town.tall : this.town.view) : { az: 0, el: 0 }
    const dir = this.direction(v.az + L.side, L.up)
    this.bounce.color.copy(L.bounce); this.bounce.intensity = L.bounceI * Math.PI
    this.sun.color.copy(L.sun); this.sun.intensity = L.sunI * Math.PI
    this.hemi.color.copy(L.sky); this.hemi.intensity = jitter ? 0 : L.skyI * Math.PI
    this.sky.color.copy(L.sky); this.sky.intensity = jitter ? L.skyI * 2 * Math.PI : 0
    const place = (l: THREE.DirectionalLight, d: THREE.Vector3) => { l.position.copy(d).multiplyScalar(400); l.target.position.set(0, 0, 0) }
    if (jitter) {
      const { i } = jitter
      const [a, b] = [(i * 0.7548776662 + 0.5) % 1, (i * 0.5698402910 + 0.5) % 1]
      const side = new THREE.Vector3(dir.z, 0, -dir.x).normalize()
      const up = dir.clone().cross(side)
      const r = Math.sqrt(a) * 0.095
      dir.addScaledVector(side, Math.cos(b * 6.2832) * r).addScaledVector(up, Math.sin(b * 6.2832) * r).normalize()
      const [c, e] = [(i * 0.8191725134 + 0.25) % 1, (i * 0.6710436067 + 0.7) % 1]
      const y = 0.06 + 0.94 * c
      const q = Math.sqrt(1 - y * y)
      place(this.sky, new THREE.Vector3(Math.cos(e * 6.2832) * q, y, Math.sin(e * 6.2832) * q))
      this.sun.shadow.radius = 1
    } else this.sun.shadow.radius = 2.6
    place(this.sun, dir)
    if (jitter || this.lightDirty) this.renderer.shadowMap.needsUpdate = true
    // 겹쳐 그린 뒤에는 그림자 지도가 어긋난 자리에 남아 있으니 다시 만든다
    this.lightDirty = !!jitter
  }
  private draw(to: THREE.WebGLRenderTarget, cam: THREE.Camera) {
    this.renderer.setRenderTarget(to)
    this.renderer.render(this.scene, cam)
    this.renderer.setRenderTarget(null)
  }
  private sample(i: number, cam: THREE.PerspectiveCamera, tmp: THREE.WebGLRenderTarget, sum: THREE.WebGLRenderTarget) {
    this.setLight({ i })
    const v = cam.view!
    const keep = { x: v.offsetX, y: v.offsetY }
    const px = v.width / sum.width
    cam.setViewOffset(v.fullWidth, v.fullHeight, keep.x + (((i * 0.7548776662) % 1) - 0.5) * px, keep.y + (((i * 0.5698402910) % 1) - 0.5) * px, v.width, v.height)
    this.draw(tmp, cam)
    cam.setViewOffset(v.fullWidth, v.fullHeight, keep.x, keep.y, v.width, v.height)
    this.add.uniforms.a.value = tmp.texture
    this.add.uniforms.k.value = 1 / (i + 1)
    this.pass(this.add, sum)
  }
  private compose(a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget, k: number, to: THREE.WebGLRenderTarget | null = null) {
    const u = this.show.uniforms
    u.a.value = a.texture; u.b.value = b.texture; u.k.value = k
    u.shade.value = 0.22
    this.pass(this.show, to)
  }
  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = m
    const auto = this.renderer.autoClear
    this.renderer.autoClear = false
    this.renderer.setRenderTarget(to)
    this.renderer.render(this.quadScene, this.flat)
    this.renderer.setRenderTarget(null)
    this.renderer.autoClear = auto
  }

  /** 지금 보는 모습을 도구에 가리지 않는 만큼 잘라 크게 다시 그린다. 아래에 이름 넣을 자리를 남긴다 */
  async photo(long: number, foot: number): Promise<{ pixels: Uint8ClampedArray<ArrayBuffer>; w: number; h: number; scale: number }> {
    this.busy = true
    cancelAnimationFrame(this.raf); this.raf = 0
    const { w, h } = this.size
    const cropH = h - this.insets.bottom + 8 + foot
    const scale = long / Math.max(w, cropH)
    const [W, H] = [Math.round(w * scale), Math.round(cropH * scale)]
    const cam = this.camera.clone()
    cam.setViewOffset(w, h, this.shift.x, this.shift.y, w, cropH)
    const [tmp, sum] = [target(0), target(0)]
    const out = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false })
    tmp.setSize(W, H); sum.setSize(W, H)
    try {
      const n = 48
      for (let i = 0; i < n; i++) {
        this.sample(i, cam, tmp, sum)
        if (i % 3 === 2) await new Promise((ok) => setTimeout(ok))
      }
      this.compose(sum, sum, 1, out)
      const raw = new Uint8Array(W * H * 4)
      this.renderer.readRenderTargetPixels(out, 0, 0, W, H, raw)
      const pixels = new Uint8ClampedArray(W * H * 4)
      for (let y = 0; y < H; y++) pixels.set(raw.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4)
      return { pixels, w: W, h: H, scale }
    } finally {
      for (const t of [tmp, sum, out]) t.dispose()
      this.busy = false
      this.touch()
    }
  }
}

const clamp = (v: number, m: number) => Math.min(m, Math.max(-m, v))
function target(samples: number) {
  return new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
}
function post(body: string) {
  return new THREE.ShaderMaterial({
    uniforms: { a: { value: null }, b: { value: null }, k: { value: 0 }, shade: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D a; uniform sampler2D b; uniform float k; uniform float shade; void main() { ${body} }`,
    depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  })
}
