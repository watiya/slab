// 그리기. 움직이는 동안은 한 장만 빠르게, 멈추면 큰 광원과 하늘빛을 여러 번 나눠 겹친 뒤 그리기를 멈춘다
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { HOURS, lightAt, type Season } from './light'
import type { Model, Spot } from './model'
import { paperDepth, paperMaterial, uniforms } from './paper'
import { pennant, type Pennant } from './pennant'
import type { Town } from './towns'
import { amble, drift, enter, EYE, look, step, type Eye } from './walk'

export type Box = { left: number; top: number; right: number; bottom: number }
export type Insets = { top: number; right: number; bottom: number; left: number }
/** 누른 자리. x, y 는 동네 자료의 10cm 정수, flag 는 누른 깃발 번호 */
export type Sign = { x: number; y: number; name: string }
export type Tap = { x: number; y: number; at: THREE.Vector3; spot: Spot | null; flag: number; cat?: true }
/** 하루 보기. 낮 19시간을 day 초, 한밤 5시간을 night 초에 지난다 */
export type Run = { from: number; loop: boolean; day: number; onHour: (h: number, done: number) => void; onEnd: () => void }
const RAD = Math.PI / 180
const NIGHT = 1.4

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
  private add = post(/* glsl */ `
    vec3 c = texture2D(a, vUv).rgb;
    // 계산이 깨진 칸(NaN)은 버린다. 한 번 섞이면 그 뒤로 지워지지 않는다
    if (!(dot(c, vec3(1.0)) < 1e4)) discard;
    gl_FragColor = vec4(c, k);`)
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
  private leapFrom = -1
  private raf = 0
  private busy = false
  /** 보는 각도나 거리가 바뀐 장을 그린 뒤에 부른다 */
  onView: () => void = () => {}
  /** 한 장을 화면에 그린 바로 뒤. 영상으로 담을 때 쓴다 */
  onFrame: (() => void) | null = null
  private pennants: Pennant[] = []
  private plates: Pennant[] = []
  private run: (Run & { u: number; left: number; last: number; swing: number }) | null = null
  private wind = 0
  private waiters: (() => void)[] = []
  private size = { w: 1, h: 1, dpr: 1 }
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
  private eye: Eye | null = null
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
    this.leave()
    if (this.model) { this.scene.remove(this.model.group); this.model.dispose() }
    this.model = model
    this.town = town
    if (model) { model.season(season); model.drive(this.wind); this.scene.add(model.group) }
    this.setFlags([])
    this.setNames([])
    this.growFrom = grow ? 0 : -1
    this.leapFrom = -1
    uniforms.uGrow.value = grow ? 0 : 1
    this.lightDirty = true
    this.home()
  }
  setSeason(s: Season) { this.model?.season(s); this.touch() }
  setFlags(list: Sign[]) { this.pennants = this.plant(this.pennants, list, false); this.refit() }
  setNames(list: Sign[]) { this.plates = this.plant(this.plates, list, true); this.refit() }
  private plant(old: Pennant[], list: Sign[], plate: boolean) {
    for (const p of old) { this.scene.remove(p.group); p.dispose() }
    const [m, town] = [this.model, this.town]
    this.lightDirty = true
    this.touch()
    return m && town ? list.map((f) => {
      const [x, z] = [f.x / m.unit, f.y / m.unit]
      const p = pennant(f.name, new THREE.Vector3(x, m.roof(x, z), -z), plate ? '#2b3a55' : town.mount, plate)
      this.scene.add(p.group)
      return p
    }) : []
  }
  /** 깃발은 늘 보는 쪽을 향하고, 멀리서도 글자가 읽히게 화면에서 비슷한 크기로 선다 */
  private poseFlags(cam: THREE.PerspectiveCamera) {
    const e = cam.matrixWorld.elements
    const yaw = Math.atan2(e[8], e[10])
    for (const p of [...this.pennants, ...this.plates]) {
      p.group.rotation.y = yaw
      p.group.scale.setScalar((this.plates.includes(p) ? 0.72 : 1) * p.at.distanceTo(cam.position) * 2 * Math.tan((cam.fov * RAD) / 2) * (cam.aspect < 1 ? 0.034 : 0.04))
      p.group.updateMatrixWorld()
    }
  }

  /** 화면의 한 점(px)이 가리키는 건물이나 땅. 물과 판 밖은 null */
  tap(px: number, py: number): Tap | null {
    const m = this.model
    if (!m) return null
    this.camera.updateMatrixWorld()
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2((px / this.size.w) * 2 - 1, 1 - (py / this.size.h) * 2), this.camera)
    const den = m.cat
    const near = den ? ray.ray.distanceToPoint(den) : Infinity
    const cloth = ray.intersectObjects(this.pennants.map((p) => p.group.children[0]))[0]
    const hit = ray.intersectObject(m.body)[0]
    // 고양이는 작아서 손가락으로도 눌리게 둘레를 넉넉히 본다. 건물 뒤에 숨었으면 못 누른다
    if (den && near < 2.2 && (!hit || hit.distance > den.distanceTo(ray.ray.origin) - 3)) return { x: Math.round(den.x * m.unit), y: Math.round(-den.z * m.unit), at: den, spot: null, flag: -1, cat: true }
    if (cloth && (!hit || cloth.distance < hit.distance)) {
      const i = this.pennants.findIndex((p) => p.group.children[0] === cloth.object)
      const at = this.pennants[i].at
      return { x: Math.round(at.x * m.unit), y: Math.round(-at.z * m.unit), at, spot: null, flag: i }
    }
    if (!hit || Math.max(Math.abs(hit.point.x), Math.abs(hit.point.z)) > 100) return null
    const spot = m.spot(hit.faceIndex!)
    if (!spot && hit.point.y < -0.05) return null
    // 벽을 누르면 벽 안쪽으로 조금 들어간 자리를 준다. 벽 선 위의 점은 옆의 낮은 건물이나 길로 읽힌다
    const n = hit.face!.normal
    const into = n.dot(ray.ray.direction) > 0 ? 1 : -1
    const seat = (d: number) => [Math.round(hit.point.x * m.unit + n.x * into * d), Math.round(-hit.point.z * m.unit - n.z * into * d)]
    const [x, y] = (spot && [2, 1, 3].map(seat).find(([a, b]) => m.roof(a / m.unit, b / m.unit) >= hit.point.y - 0.05)) || seat(0)
    return { x, y, at: hit.point, spot, flag: -1 }
  }
  /** 고양이가 폴짝 뛴다. 움직임을 줄인 기기에서는 가만히 있는다 */
  pounce() {
    if (!this.model?.cat || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    this.leapFrom = performance.now()
    this.touch()
  }
  /** 그 자리 건물의 지붕 높이(모형 단위) */
  roof(x: number, z: number) { return this.model?.roof(x, z) ?? 0 }
  /** 모형의 한 점이 화면 어디에 있는지(px) */
  project(p: THREE.Vector3) {
    this.camera.updateMatrixWorld()
    const v = p.clone().project(this.camera)
    return { x: ((v.x + 1) * this.size.w) / 2, y: ((1 - v.y) * this.size.h) / 2 }
  }

  play(run: Run) {
    this.growFrom = -1
    uniforms.uGrow.value = 1
    const h = run.from
    this.run = { ...run, u: ((h - HOURS.min) / (HOURS.max - HOURS.min)) * run.day, left: run.loop ? run.day + NIGHT : run.day, last: 0, swing: 0 }
    this.touch()
  }
  stop() { const r = this.run; this.run = null; if (r) { this.model?.air(false); this.model?.fire(null); this.model?.shower(null, 0); r.onEnd(); this.touch() } }
  get playing() { return !!this.run }
  private advance(now: number) {
    const r = this.run!
    // 느린 기기에서 한 장이 오래 걸려도 하루를 건너뛰지 않게 한 걸음을 묶는다
    const dt = r.last ? Math.min(0.1, (now - r.last) / 1000) : 0
    r.last = now
    r.left -= dt
    this.wind += dt
    r.u = (r.u + dt) % (r.day + NIGHT)
    this.hour = r.u < r.day ? HOURS.min + (r.u / r.day) * (HOURS.max - HOURS.min) : HOURS.max + ((r.u - r.day) / NIGHT) * 5
    if (!r.loop && r.left <= 0) this.hour = HOURS.max
    const total = r.loop ? r.day + NIGHT : r.day
    const done = Math.min(1, 1 - r.left / total)
    // 천천히 한쪽으로 돌았다가 제자리로 온다
    if (!this.eye && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const swing = Math.sin(done * Math.PI * 2) * 16
      this.turn(swing - r.swing, 0)
      r.swing = swing
    }
    this.model?.drive(this.wind)
    this.model?.air(true)
    this.model?.fire(this.hour)
    this.model?.shower(this.hour, this.wind)
    this.dirty = this.lightDirty = true
    r.onHour(this.hour, done)
    if (r.left <= 0) this.stop()
  }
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
    else this.refit(zoom)
    this.touch()
  }
  /** 각도와 확대한 만큼은 두고 자리만 다시 맞춘다 */
  private refit(zoom = this.camera.position.distanceTo(this.controls.target) / this.fitDistance) {
    if (!this.model) return
    if (this.eye) { this.stand(this.eye); return }
    this.fit()
    const d = this.camera.position.clone().sub(this.controls.target)
    this.camera.position.copy(this.controls.target).add(d.setLength(this.fitDistance * zoom))
  }

  /** 동네마다 정해 둔 첫 각도로 */
  home() {
    if (this.eye) { this.leave(); return }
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

  /** 건물 꼭대기와 그 위에 선 깃발, 이름표의 끝 */
  private get tops() {
    const up = (l: Pennant[], h: number) => l.map((p) => p.at.clone().setY(p.at.y + h))
    return [...(this.model?.tops ?? []), ...up(this.pennants, 20), ...up(this.plates, 15)]
  }
  /** 도구에 가리지 않는 자리 안에 모형 전체가 들어오는 거리와 화면 이동을 구한다 */
  private frame(w: number, h: number, i: Insets, dir: THREE.Vector3) {
    const pts = [-113, 113].flatMap((x) => [-113, 113].flatMap((z) => [-12, 0].map((y) => new THREE.Vector3(x, y, z)))).concat(this.tops, this.model?.sign(this.tall) ?? [])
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
    return { d: hi, x: (box.min.x + box.max.x) / 2 - (i.left + sw / 2), y: (box.min.y + box.max.y) / 2 - (i.top + sh / 2) }
  }
  private fit() {
    const { w, h } = this.size
    const f = this.frame(w, h, this.insets, this.camera.position.clone().sub(this.controls.target).normalize())
    this.fitDistance = f.d
    this.shift = { x: f.x, y: f.y }
    this.controls.minDistance = f.d * 0.16
    this.controls.maxDistance = f.d * 1.35
    this.camera.aspect = w / h
    this.camera.setViewOffset(w, h, f.x, f.y, w, h)
  }

  /** 지금 모형이 화면에서 차지하는 네모(px). 확인용 */
  modelBox() {
    const b = new THREE.Box2()
    const v = new THREE.Vector3()
    this.camera.updateMatrixWorld()
    for (const x of [-100, 100]) for (const z of [-100, 100]) for (const y of [-12, 0]) { v.set(x, y, z).project(this.camera); b.expandByPoint(new THREE.Vector2(((v.x + 1) * this.size.w) / 2, ((1 - v.y) * this.size.h) / 2)) }
    for (const p of this.tops) { v.copy(p).project(this.camera); b.expandByPoint(new THREE.Vector2(((v.x + 1) * this.size.w) / 2, ((1 - v.y) * this.size.h) / 2)) }
    return { left: b.min.x, top: b.min.y, right: b.max.x, bottom: b.max.y }
  }
  /** 화면의 네모(px) 뒤에 모형이 지나가는지. 글이 모형에 묻히는지 볼 때 쓴다 */
  covers(r: Box, cam = this.camera, w = this.size.w, h = this.size.h) {
    if (!this.model) return false
    if (this.eye) return true
    cam.updateMatrixWorld()
    const ray = new THREE.Raycaster()
    const board = new THREE.Box3(new THREE.Vector3(-112, -12, -112), new THREE.Vector3(112, 1, 112))
    const hit = new THREE.Vector3()
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) {
      const [x, y] = [r.left + ((r.right - r.left) * i) / 8, r.top + ((r.bottom - r.top) * j) / 4]
      ray.setFromCamera(new THREE.Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), cam)
      if (ray.ray.intersectBox(board, hit)) return true
    }
    // 건물은 바닥에서 꼭대기까지 몇 점을 찍어 본다
    for (const p of this.tops) for (let k = 0; k <= 6; k++) {
      hit.set(p.x, (p.y * k) / 6, p.z).project(cam)
      const [x, y] = [((hit.x + 1) * w) / 2, ((1 - hit.y) * h) / 2]
      if (hit.z < 1 && x > r.left - 10 && x < r.right + 10 && y > r.top - 4 && y < r.bottom + 10) return true
    }
    return false
  }
  /** 골목 걷기. 누른 자리 가까운 길에 내려선다 */
  get walking() { return !!this.eye }
  walk(at: THREE.Vector3) {
    const e = this.model && enter(this.model.ground(), at.x, -at.z)
    if (!e) return false
    this.growFrom = -1
    uniforms.uGrow.value = 1
    this.controls.enabled = false
    this.camera.fov = 58
    this.camera.near = 0.25
    this.mood = drift()
    this.stand(e)
    return true
  }
  /** 보는 쪽으로 걷거나(forward) 고개를 돌린다(도) */
  stroll(forward: number, yaw = 0, pitch = 0) {
    if (this.eye && this.model) this.stand(step(this.model.ground(), look(this.eye, yaw * RAD, pitch * RAD), forward))
  }
  /** 저절로 걷기. dt 초 만큼 */
  amble(dt: number, speed: number, steer: boolean) {
    if (this.eye && this.model) this.stand(amble(this.model.ground(), this.eye, this.mood, dt, speed, steer))
  }
  private mood = drift()
  private stand(e: Eye) {
    this.eye = e
    uniforms.uEye.value.set(e.x, -e.z, 1)
    this.model?.drive(this.wind) // 눈앞의 사람과 차가 비킨다
    this.lightDirty = true
    const { w, h } = this.size
    const c = this.camera
    c.position.set(e.x, EYE, -e.z)
    c.lookAt(e.x + Math.cos(e.yaw) * Math.cos(e.pitch), EYE + Math.sin(e.pitch), -(e.z + Math.sin(e.yaw) * Math.cos(e.pitch)))
    c.aspect = w / h
    this.shift = { x: 0, y: this.insets.bottom / 2 }
    c.setViewOffset(w, h, 0, this.shift.y, w, h)
    this.touch()
  }
  leave() {
    if (!this.eye) return
    this.eye = null
    uniforms.uEye.value.z = 0
    this.model?.drive(this.wind)
    this.lightDirty = true
    this.controls.enabled = true
    this.camera.fov = 24
    this.camera.near = 20
    this.scene.background = null
    this.home()
  }
  pose() { return { az: Math.round(this.controls.getAzimuthalAngle() / RAD), polar: Math.round(this.controls.getPolarAngle() / RAD), distance: Math.round(this.controls.getDistance()) } }

  turn(az: number, el: number) {
    if (this.eye) { this.stroll(0, -az, -el); return }
    const o = this.camera.position.clone().sub(this.controls.target)
    const s = new THREE.Spherical().setFromVector3(o)
    s.theta += az * RAD
    s.phi = Math.min(this.controls.maxPolarAngle, Math.max(this.controls.minPolarAngle, s.phi + el * RAD))
    this.camera.position.copy(o.setFromSpherical(s)).add(this.controls.target)
    this.controls.update()
  }
  zoom(k: number) {
    if (this.eye) { this.stroll(k < 1 ? 1.2 : -1.2); return }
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
    if (this.run) this.advance(now)
    if (!this.eye) this.controls.update()
    if (this.growFrom >= 0) {
      // 첫 장은 셰이더를 준비하느라 오래 걸려서, 그린 다음부터 시간을 잰다
      const t = this.growFrom ? (now - this.growFrom) / 1350 : 0
      uniforms.uGrow.value = Math.min(1, t)
      if (t >= 1) this.growFrom = -1
      this.dirty = this.lightDirty = true
    }
    if (this.leapFrom >= 0) {
      const u = Math.min(1, Math.max(0, now - this.leapFrom) / 1100)
      this.model.leap(u)
      if (u >= 1) this.leapFrom = -1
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
      this.onFrame?.()
      if (this.growFrom === 0) this.growFrom = performance.now()
    } else if (now >= this.settle && this.count < this.total) {
      this.sample(this.count, this.camera, this.still, this.sum)
      this.count++
      const k = Math.min(1, Math.max(0, (this.count - 6) / (this.total * 0.6)))
      this.compose(this.live, this.sum, k * k * (3 - 2 * k))
      this.stats.frames++
      this.stats.samples++
    }
    if (this.run || this.dirty || this.count < this.total) this.wake()
    else this.waiters.splice(0).forEach((f) => f())
  }

  /** jitter 가 없으면 움직이는 동안의 빛, 있으면 큰 광원과 하늘의 한 갈래 */
  private setLight(jitter: { i: number } | null) {
    const L = lightAt(this.hour)
    uniforms.uLamp.value = L.lamp
    this.model?.sled(this.hour, this.tall)
    if (this.eye) this.scene.background = L.sky.clone().multiplyScalar(0.25 + L.skyI * 1.5)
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
    // 움직이는 동안 하늘빛 그림자는 쓰지 않으니 그리지 않는다
    this.sky.shadow.autoUpdate = !!jitter
    if (jitter || this.lightDirty) this.renderer.shadowMap.needsUpdate = true
    // 겹쳐 그린 뒤에는 그림자 지도가 어긋난 자리에 남아 있으니 다시 만든다
    this.lightDirty = !!jitter
  }
  private draw(to: THREE.WebGLRenderTarget, cam: THREE.PerspectiveCamera) {
    cam.updateMatrixWorld()
    this.poseFlags(cam)
    this.renderer.setRenderTarget(to)
    this.renderer.render(this.scene, cam)
    this.renderer.setRenderTarget(null)
  }
  private sample(i: number, cam: THREE.PerspectiveCamera, tmp: THREE.WebGLRenderTarget, sum: THREE.WebGLRenderTarget) {
    this.setLight({ i })
    if (!i) { this.renderer.setRenderTarget(sum); this.renderer.clear(); this.renderer.setRenderTarget(null) }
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
  async photo(long: number, foot: number, size?: { w: number; h: number; insets: Insets }) {
    this.busy = true
    cancelAnimationFrame(this.raf); this.raf = 0
    const { w, h } = size ?? this.size
    const cropH = size ? h : h - this.insets.bottom + 8 + foot
    const scale = long / Math.max(w, cropH)
    const [W, H] = [Math.round(w * scale), Math.round(cropH * scale)]
    const cam = this.camera.clone()
    let { x, y } = this.shift
    if (size && this.eye) cam.aspect = w / h, (y = 0)
    else if (size) {
      // 다른 비율로 담을 때는 지금 각도와 확대한 만큼을 지키고 거리만 새로 맞춘다
      const o = cam.position.clone().sub(this.controls.target)
      const f = this.frame(w, h, size.insets, o.clone().normalize())
      cam.position.copy(this.controls.target).add(o.multiplyScalar(f.d / this.fitDistance))
      cam.aspect = w / h
      ;({ x, y } = f)
    }
    cam.setViewOffset(w, h, x, y, w, cropH)
    const [tmp, sum] = [target(0), target(0)]
    const out = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false })
    // 그래픽 문맥을 잃으면 오류 없이 빈 화소만 돌아온다. 빈 그림을 저장하지 않게 여기서 그만둔다
    let lost = false
    const onLost = () => { lost = true }
    const check = () => { if (lost || this.renderer.getContext().isContextLost()) throw new Error('context') }
    this.canvas.addEventListener('webglcontextlost', onLost)
    tmp.setSize(W, H); sum.setSize(W, H)
    try {
      const n = 48
      for (let i = 0; i < n; i++) {
        this.sample(i, cam, tmp, sum)
        if (i % 3 === 2) await new Promise((ok) => setTimeout(ok))
        check()
      }
      this.compose(sum, sum, 1, out)
      const raw = new Uint8Array(W * H * 4)
      this.renderer.readRenderTargetPixels(out, 0, 0, W, H, raw)
      check()
      const pixels = new Uint8ClampedArray(W * H * 4)
      for (let j = 0; j < H; j++) pixels.set(raw.subarray((H - 1 - j) * W * 4, (H - j) * W * 4), j * W * 4)
      return { pixels, w: W, h: H, scale, covers: (r: Box) => this.covers(r, cam, w, cropH) }
    } finally {
      this.canvas.removeEventListener('webglcontextlost', onLost)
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
