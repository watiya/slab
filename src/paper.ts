// 종이 재질. 램버트 재질 하나에 종이 결, 잘린 단면, 창, 기왓골, 눈을 얹는다
import * as THREE from 'three'
import { hash } from './geo'

/** 조각의 쓰임. 셰이더가 이 번호로 무늬를 고른다 */
export const K = { land: 0, wall: 1, tile: 2, roof: 3, edge: 4, road: 5, water: 6, desk: 7, leaf: 8, plain: 9, park: 10, grass: 11, wood: 12, pitch: 13, sand: 14 } as const

export const uniforms = {
  uGrain: { value: grain() },
  uGround: { value: null as THREE.Texture | null },
  uSnow: { value: 0 },
  uLamp: { value: 0 },
  uMotion: { value: 1 },
  uGrow: { value: 1 },
  /** 골목을 걷는 사람의 자리(x, z)와 걷는 중인지(1) */
  uEye: { value: new THREE.Vector3() },
  /** 종이 바꾸기(tones.ts). 원래 색을 남기는 정도와 종이의 어두운 색, 밝은 색 */
  uKeep: { value: 1 }, uDark: { value: new THREE.Color() }, uPale: { value: new THREE.Color() },
  uGreen: { value: Array.from({ length: 5 }, () => new THREE.Color()) },
}

/** 종이 결: R 높이, GB 기울기. 섬유 자국과 고운 얼룩 */
function grain() {
  const n = 256
  const h = new Float32Array(n * n)
  for (const [step, amp] of [[32, 0.5], [8, 0.35], [2, 0.5], [1, 0.45]]) {
    const m = n / step
    const v = Float32Array.from({ length: m * m }, (_, i) => hash(i, step) - 0.5)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const [fx, fy] = [x / step, y / step]
      const [ix, iy] = [Math.floor(fx), Math.floor(fy)]
      const s = (t: number) => t * t * (3 - 2 * t)
      const [tx, ty] = [s(fx - ix), s(fy - iy)]
      const g = (a: number, b: number) => v[(b % m) * m + (a % m)]
      h[y * n + x] += amp * ((g(ix, iy) * (1 - tx) + g(ix + 1, iy) * tx) * (1 - ty) + (g(ix, iy + 1) * (1 - tx) + g(ix + 1, iy + 1) * tx) * ty)
    }
  }
  for (let i = 0; i < 520; i++) { // 섬유
    let [x, y, a] = [hash(i, 1) * n, hash(i, 2) * n, hash(i, 3) * 6.28]
    const s = hash(i, 5) > 0.5 ? 0.42 : -0.34
    for (let k = 0; k < 10 + hash(i, 4) * 22; k++) {
      h[((y | 0) & 255) * n + ((x | 0) & 255)] += s
      a += (hash(i, k + 9) - 0.5) * 0.5
      x += Math.cos(a) + n; y += Math.sin(a) + n
      x %= n; y %= n
    }
  }
  const d = new Uint8Array(n * n * 4)
  const at = (x: number, y: number) => h[(y & 255) * n + (x & 255)]
  const q = (v: number) => Math.max(0, Math.min(255, 128 + v * 110))
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d.set([q(at(x, y)), q((at(x + 1, y) - at(x - 1, y)) * 0.8), q((at(x, y + 1) - at(x, y - 1)) * 0.8), 255], (y * n + x) * 4)
  const t = new THREE.DataTexture(d, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

const vertexPars = /* glsl */ `
attribute vec3 aK;
attribute vec4 aW;
attribute vec4 aB;
uniform float uGrow;
uniform vec3 uEye;
varying vec3 vK;
varying vec4 vW;
varying vec3 vWp;
varying vec3 vWn;
// 접혀 있던 종이가 일어선다: 바닥 접힌 선을 축으로 눕혔다 세운다
vec3 fold(vec3 p, vec3 base, float delay) {
  float t = clamp((uGrow * 1.75 - delay) / 0.75, 0.0, 1.0);
  float s = t - 1.0;
  float e = 1.0 + 2.2 * s * s * s + 1.2 * s * s;
  float a = (1.0 - e) * 1.45;
  vec2 dir = normalize(base.xz + vec2(0.01, 0.02));
  vec3 d = p - base;
  float up = d.y * min(1.0, 0.02 + t * 1.6);
  return base + vec3(d.x + dir.x * up * sin(a), up * cos(a) + 0.001, d.z + dir.y * up * sin(a));
}`

const vertexMove = /* glsl */ `
#ifdef USE_INSTANCING
  if (uGrow < 1.0) {
    vec3 at = instanceMatrix[3].xyz;
    float t = clamp((uGrow * 1.75 - 0.2 - length(at.xz) / 160.0) / 0.55, 0.0, 1.0);
    transformed *= t * (2.0 - t) * (1.0 + 0.5 * t * (1.0 - t));
  }
#else
  if (uGrow < 1.0 && aB.w >= 0.0) transformed = fold(transformed, aB.xyz, aB.w);
#endif
// 골목에 내려서면 길과 풀밭의 두께가 담처럼 보여서 얇게 누르고, 눈앞의 나무는 옆으로 비키듯 줄인다
if (uEye.z > 0.5) {
#ifdef USE_INSTANCING
  vec3 foot = instanceMatrix[3].xyz;
  if (aK.x > 7.5 && aK.x < 9.5 && foot.y > 0.0 && foot.y < 0.21) transformed *= smoothstep(1.6, 4.2, distance(foot.xz, uEye.xy));
  if (foot.y > 0.0 && foot.y < 1.1) transformed.y -= foot.y * 0.78 / max(length(instanceMatrix[1].xyz), 0.001);
#else
  if (aB.w < 0.0 && transformed.y > 0.0 && transformed.y < 1.1) transformed.y *= 0.22;
#endif
}`

const fragPars = /* glsl */ `
varying vec3 vK;
varying vec4 vW;
varying vec3 vWp;
varying vec3 vWn;
uniform sampler2D uGrain;
uniform sampler2D uGround;
uniform float uSnow;
uniform float uLamp;
uniform float uMotion;
uniform vec3 uGreen[5];
uniform float uKeep;
uniform vec3 uDark;
uniform vec3 uPale;
vec3 toned(vec3 c) { float k = clamp((sqrt(dot(c, vec3(0.2126, 0.7152, 0.0722))) - 0.22) / 0.74, 0.0, 1.0); return mix(mix(uDark, uPale, k), c, uKeep); }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// 확대해도 종이 결의 굵기가 화면에서 비슷하게 남는다
vec3 paper(vec2 p, float px) {
  float l = log2(max(px, 1e-5) * 150.0);
  float f = floor(l);
  vec3 a = texture2D(uGrain, p / exp2(f)).rgb;
  vec3 b = texture2D(uGrain, p / exp2(f + 1.0)).rgb;
  return mix(a, b, l - f) * 2.0 - 1.0;
}
float line(float d, float w, float px) { float k = max(w, px * 0.75); return (1.0 - smoothstep(k - px * 0.5, k + px * 0.5, d)) * min(1.0, w / px + 0.45); }`

const fragColor = /* glsl */ `
int kind = int(vK.x + 0.5);
vec3 an = abs(vWn);
vec2 pp = an.y > 0.5 ? vWp.xz : (an.x > an.z ? vWp.zy : vWp.xy);
vec2 fw2 = fwidth(pp);
float px = max(length(fwidth(vWp)) * 0.6, 1e-4);
vec3 gr = paper(pp + vK.y * 37.0, px);
vec3 glow = vec3(0.0);
vec2 gv = vWp.xz / 220.0 + 0.5;
vec2 ground = texture2D(uGround, gv).rg;
if (kind >= 10) diffuseColor.rgb *= uGreen[kind - 10];
vec3 snowCol = vec3(0.90, 0.935, 0.975);
float blot = texture2D(uGrain, vWp.xz / 210.0).r * 0.7 + texture2D(uGrain, vWp.xz / 61.0 + 0.3).r * 0.3;

if (kind == 1) {
  vec2 cells = max(vec2(1.0), floor(vW.zw / vec2(vK.z * 0.92, vK.z)));
  vec2 c = vW.xy / vW.zw * cells;
  vec2 id = floor(c);
  vec2 f = fract(c);
  vec2 aa = fwidth(c) * 0.75 + 0.001;
  float st = fract(vK.y * 7.13);
  vec2 lo = vec2(0.26, 0.28), hi = vec2(0.74, 0.76);
  if (vK.z > 1.2) {
    if (st < 0.38) { lo = vec2(-0.1, 0.34); hi = vec2(1.1, 0.74); }
    else if (st < 0.66) { lo = vec2(0.30, 0.10); hi = vec2(0.70, 0.90); }
  }
  vec2 w2 = smoothstep(lo - aa, lo + aa, f) * (1.0 - smoothstep(hi - aa, hi + aa, f));
  float win = w2.x * w2.y;
  // 벽 끝과 맨 아래위는 비워 둔다
  float edge = min(min(vW.x, vW.z - vW.x), min(vW.y, vW.w - vW.y));
  win *= smoothstep(0.10, 0.10 + px, edge) * step(0.7, vW.z);
  float far = clamp(1.6 - max(aa.x, aa.y) * 2.0, 0.0, 1.0);
  float avg = (min(hi.x, 1.0) - max(lo.x, 0.0)) * (hi.y - lo.y);
  win = mix(avg, win, far);
  // 뚫린 창: 위쪽 안에 그림자, 아래 단면에 빛
  float inner = smoothstep(hi.y - 0.20, hi.y, f.y) * far;
  float r = h21(id + vK.y * 91.0 + floor(vWn.xz * 3.0));
  float on = step(1.0 - 0.54, r);
  vec3 lit = mix(vec3(1.0, 0.62, 0.24), vec3(1.0, 0.80, 0.50), fract(r * 17.0));
  // 뚫린 자리로 뒤에 댄 하늘빛 색지가 보인다
  vec3 hole = mix(diffuseColor.rgb * mix(vec3(0.60, 0.68, 0.80), vec3(0.30, 0.33, 0.46), uLamp), vec3(0.20, 0.42, 0.56) * mix(1.0, 0.4, uLamp), 0.42);
  hole *= 1.0 - 0.28 * inner;
  diffuseColor.rgb = mix(diffuseColor.rgb, hole, win * 0.85);
  glow += lit * win * mix(0.5, on, far) * uLamp * (0.85 - 0.35 * inner);
  // 등불처럼 종이 벽이 아래부터 은은하게 비친다
  glow += vec3(1.0, 0.55, 0.26) * diffuseColor.rgb * uLamp * (0.05 + 0.16 * exp(-vWp.y * 0.35) * ground.g);
  float e = line(min(vW.x, vW.z - vW.x), 0.05, px) * 0.55;
  e = max(e, line(vW.w - vW.y, 0.10, px) * 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.985, 0.955), e * (1.0 - 0.5 * uLamp));
} else if (kind == 2) {
  float s = cos(vW.x * 6.2832 / 0.34);
  float fadeT = clamp(1.4 - fwidth(vW.x) / 0.34 * 2.6, 0.0, 1.0);
  diffuseColor.rgb *= 1.0 + 0.17 * s * fadeT;
  float ridge = line(vW.w - vW.y, 0.085, px);
  float eave = line(vW.y, 0.05, px) * 0.6;
  float side = line(min(vW.x, vW.z - vW.x), 0.06, px) * 0.6;
  float cover = smoothstep(0.0, 0.04, vW.y / vW.w - 0.27 - (blot - 0.5) * 0.5 - 0.10 * sin(vW.x * 3.1 + vK.y * 40.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, cover * uSnow);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.91, 0.87), max(max(ridge * 0.85, eave), side) * (1.0 - 0.45 * uLamp));
} else if (kind == 0 || kind >= 10 || kind == 3 || kind == 5) {
  // 눈은 얇은 종이를 찢어 얹은 모양. 가장자리에 한 겹 그늘
  float th = kind == 5 ? 0.60 : (kind == 3 ? 0.40 : 0.445);
  float m = blot - th;
  float w = fwidth(blot) + 0.004;
  float cover = smoothstep(-w, w, m);
  float rim = (1.0 - cover) * smoothstep(-0.022, 0.0, m);
  diffuseColor.rgb *= 1.0 - 0.20 * rim * uSnow;
  diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, cover * uSnow);
}
if (uKeep < 1.0) diffuseColor.rgb = toned(diffuseColor.rgb);
// 밤에는 작업대를 푸른 색지로 갈아 댄다. 노란 종이에 달빛이 닿으면 탁한 갈색이 된다
if (kind == 7) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.50, 0.74), uLamp * 0.78);
if (kind == 4) diffuseColor.rgb *= 1.0 + 0.28 * (1.0 - uLamp);
// 이름을 오린 종이(cell 2)는 밤에 등불 든 한지처럼 비쳐 읽힌다
if (kind == 9 && vK.z > 1.5) glow += vec3(1.0, 0.74, 0.44) * diffuseColor.rgb * uLamp * 0.42;
if (kind != 7) diffuseColor.rgb *= 1.0 + gr.r * 0.075;
else diffuseColor.rgb *= 1.0 + gr.r * 0.045;
if (kind != 1 && kind != 7) glow += vec3(1.0, 0.56, 0.22) * diffuseColor.rgb * ground.g * uLamp * exp(-max(vWp.y, 0.0) * 0.5) * (kind == 5 ? 0.85 : 0.42) * step(-0.5, vWp.y);
`

const fragNormal = /* glsl */ `
vec3 bump = an.y > 0.5 ? vec3(gr.g, 0.0, gr.b) : (an.x > an.z ? vec3(0.0, gr.b, gr.g) : vec3(gr.g, gr.b, 0.0));
normal = normalize(normal - (viewMatrix * vec4(bump, 0.0)).xyz * (kind == 7 ? 0.10 : 0.16));
totalEmissiveRadiance += glow;`

const fragAo = /* glsl */ `
float ao = mix(ground.r, 1.0, smoothstep(0.0, 7.0, vWp.y) * 0.8);
if (kind == 7) ao = 1.0;
reflectedLight.indirectDiffuse *= mix(1.0, ao, uMotion);`

const patchVertex = (s: string) =>
  s.replace('#include <common>', '#include <common>\n' + vertexPars)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vertexMove)

export function paperMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = patchVertex(s.vertexShader).replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wp4 = vec4(transformed, 1.0);
      vec3 wn = objectNormal;
      #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4;
        wn = mat3(instanceMatrix) * wn;
      #endif
      vWp = (modelMatrix * wp4).xyz; vWn = normalize(wn); vK = aK; vW = aW;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + fragPars)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + fragColor)
      .replace('#include <emissivemap_fragment>', fragNormal)
      .replace('#include <aomap_fragment>', fragAo)
  }
  return m
}

/** 세워지는 동안 그림자도 같이 움직이게 하는 깊이 재질 */
export function paperDepth() {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = patchVertex(s.vertexShader)
  }
  return m
}
