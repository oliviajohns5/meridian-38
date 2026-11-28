/* MERIDIAN—38 — one body, one camera, printed in line.
 * Vanilla ES module on three.js r160 + Lenis. No build step.
 * Structure: shaders -> renderer -> one assembly -> keyframe path -> DOM projection.
 */
import * as THREE from './vendor/three.module.js';

THREE.ColorManagement.enabled = false;

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FINE = matchMedia('(pointer: fine)').matches;
const DEBUG = /debug/.test(location.hash) && /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
const MM = 17.0;                       /* world units -> millimetres (case radius 1.12 = 19 mm) */

/* surface a runtime error instead of failing silently */
addEventListener('error', e => { window.__ferr = (e.message || 'error') + ' @ ' + (e.filename || '') + ':' + (e.lineno || ''); });
addEventListener('unhandledrejection', e => { window.__ferr = 'rejection: ' + (e.reason && e.reason.stack || e.reason); });

const body = document.body;
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
scrollTo(0, 0);
body.classList.add('loading');

/* =====================================================================
 * GLSL — engraved line screens
 * ===================================================================== */
const LINES = /* glsl */`
uniform float uCell;

// one printed plate: tone -> ink weight. 1 = inside a line
float band(vec2 px, float tone, float ang){
  float s = sin(ang), c = cos(ang);
  float u = (c*px.x - s*px.y) / uCell;
  float w = 0.10 + 0.44 * clamp(tone, 0.0, 1.0);
  float d = abs(fract(u) - 0.5);
  float aa = max(fwidth(u) * 0.85, 0.02);
  return smoothstep(w*0.5 + aa, w*0.5 - aa, d);
}

// 45 deg main screen, 135 deg cross-hatch only in the shadows
float engrave(vec2 px, float tone){
  float a = band(px, tone, 0.7854);
  float x = band(px, tone * 0.9, 2.3562);
  return mix(a, max(a, x), smoothstep(0.62, 0.95, tone));
}

// guilloche: concentric grooves with a swirl
float guilloche(vec2 p, float rings, float swirl){
  float r = length(p), th = atan(p.y, p.x);
  float g = sin(r * rings * 88.0 + sin(th * swirl) * 3.2);
  return g * 0.5 + 0.5;
}
`;

const VERT_WORLD = /* glsl */`
varying vec3 vObj; varying vec3 vWN; varying vec3 vWPos;
void main(){
  vObj = position;
  vWN = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const PLATE_FRAG = /* glsl */`
uniform vec3 uInk, uPaper, uBrass, uSteel, uLight, uLume;
uniform float uMode, uOpacity, uCut, uTime, uInvert, uLumeK, uHi, uNoCut;
varying vec3 vObj; varying vec3 vWN; varying vec3 vWPos;
${LINES}

void main(){
  vec2 p = vObj.xy;
  float az = atan(p.y, p.x);
  if (uNoCut < 0.5 && uCut > 0.002 && az > 0.0 && az < uCut) discard;

  vec3 n = normalize(vWN);
  vec3 v = normalize(cameraPosition - vWPos);
  float fres = pow(1.0 - clamp(abs(dot(n, v)), 0.0, 1.0), 2.2);
  float tone;

  if (uMode < 0.5) {                     // dial
    float r = length(p);
    float g = guilloche(p, 1.0, 7.0);
    tone = 0.07 + 0.10 * g + 0.18 * smoothstep(0.72, 1.03, r);
  } else if (uMode < 1.5) {              // case metal
    tone = 0.20 + 0.16 * abs(n.z) + 0.26 * fres;
  } else if (uMode < 2.5) {              // calibre plate: cotes de geneve
    float s = sin(az * 13.0 + length(p) * 12.0);
    tone = 0.16 + 0.20 * (s * 0.5 + 0.5) + 0.18 * fres;
  } else {                               // wheels / barrel: radial rays
    float s = sin(az * 22.0);
    tone = 0.14 + 0.24 * (s * 0.5 + 0.5) + 0.10 * fres;
  }

  float e = engrave(gl_FragCoord.xy, tone);
  vec3 col = mix(uPaper, uInk, e * 0.92);
  col = mix(col, uBrass, clamp(uHi, 0.0, 1.0) * 0.75);
  col = mix(col, uLume, clamp(uLumeK, 0.0, 1.0) * 0.85 * (1.0 - e));

  if (uInvert > 0.001) {
    vec3 ground = mix(uPaper, vec3(0.055, 0.086, 0.149), uInvert);
    vec3 night = mix(ground, uLume, e * 0.55);
    col = mix(col, night, uInvert);
  }
  gl_FragColor = vec4(col, uOpacity);
}`;

const FLAT_FRAG = /* glsl */`
uniform vec3 uInk, uBrass, uPaper, uLume;
uniform float uOpacity, uInvert, uKind;   /* uKind: 0 ink, 1 brass, 2 lume */
varying vec3 vObj; varying vec3 vWN; varying vec3 vWPos;
void main(){
  vec3 base = uKind < 0.5 ? uInk : (uKind < 1.5 ? uBrass : uLume);
  if (uInvert > 0.001) {
    base = mix(base, uKind < 1.5 ? uLume : uInk, uInvert);
    if (uKind > 1.5) base = uLume;
  }
  gl_FragColor = vec4(base, uOpacity);
}`;

const CRYSTAL_FRAG = /* glsl */`
uniform vec3 uInk, uPaper, uSteel;
uniform float uOpacity, uTime, uInvert;
varying vec3 vObj; varying vec3 vWN; varying vec3 vWPos;
${LINES}
void main(){
  vec3 n = normalize(vWN);
  vec3 v = normalize(cameraPosition - vWPos);
  float rim = pow(1.0 - clamp(abs(dot(n, v)), 0.0, 1.0), 3.2);
  float scan = band(gl_FragCoord.xy, 0.35, 0.2618);
  vec3 ground = mix(uPaper, vec3(0.055,0.086,0.149), uInvert);
  vec3 ink = mix(uSteel, uPaper, 0.45 * uInvert);
  vec3 col = mix(ground, ink, clamp(rim * 1.15 + scan * 0.10, 0.0, 1.0));
  gl_FragColor = vec4(col, uOpacity * clamp(rim * 1.5 + 0.05, 0.0, 1.0));
}`;

const POST_FRAG = /* glsl */`
uniform sampler2D tScene;
uniform vec2 uRes;
uniform float uCA, uTime, uGrain;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 uv = vUv;
  vec2 dir = uv - 0.5;
  vec2 off = dir * uCA * (0.35 + length(dir) * 2.0);      /* plate misregistration */
  vec4 cc = texture2D(tScene, uv);
  vec3 col = vec3(texture2D(tScene, uv + off).r, cc.g, texture2D(tScene, uv - off).b);
  float g = hash(floor(uv * uRes) + floor(uTime * 22.0)) - 0.5;
  col = max(col + g * uGrain * cc.a, 0.0);
  gl_FragColor = vec4(col, cc.a);
}`;

/* =====================================================================
 * Colours & renderer
 * ===================================================================== */
const C = {
  paper: new THREE.Color('#EDE6D6'),
  ink: new THREE.Color('#131A2B'),
  brass: new THREE.Color('#A8712C'),
  steel: new THREE.Color('#5B7C99'),
  lume: new THREE.Color('#B9F2C4')
};

const canvas = $('#gl');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: false, powerPreference: 'high-performance' });
} catch (e) {
  body.classList.remove('loading');
  body.classList.add('no-gl');
  throw e;
}
renderer.setClearColor(0x000000, 0);
let DPR = Math.min(window.devicePixelRatio || 1, 1.75);
renderer.setPixelRatio(DPR);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 120);
const rt = new THREE.WebGLRenderTarget(4, 4, { samples: 4 });

const postScene = new THREE.Scene();
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const postMat = new THREE.ShaderMaterial({
  uniforms: { tScene: { value: rt.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uCA: { value: 0.0016 }, uTime: { value: 0 }, uGrain: { value: 0.06 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: POST_FRAG, depthTest: false, depthWrite: false, blending: THREE.NoBlending
});
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));

/* shared uniforms: one write point for the whole print */
const U = {
  uCell: { value: 3.6 },
  uInk: { value: C.ink }, uPaper: { value: C.paper }, uBrass: { value: C.brass }, uSteel: { value: C.steel }, uLume: { value: C.lume },
  uLight: { value: new THREE.Vector3(-0.4, 0.7, 0.75) },
  uTime: { value: 0 }, uInvert: { value: 0 }, uCut: { value: 0 }
};
const plateMat = (mode, extra = {}) => new THREE.ShaderMaterial({
  uniforms: { ...U, uMode: { value: mode }, uOpacity: { value: 1 }, uHi: { value: 0 }, uLumeK: { value: 0 }, uNoCut: { value: 0 }, ...extra },
  vertexShader: VERT_WORLD, fragmentShader: PLATE_FRAG, transparent: true, side: THREE.DoubleSide
});
const flatMat = (kind) => new THREE.ShaderMaterial({
  uniforms: { ...U, uKind: { value: kind }, uOpacity: { value: 1 } },
  vertexShader: VERT_WORLD, fragmentShader: FLAT_FRAG, transparent: true, side: THREE.DoubleSide
});

/* =====================================================================
 * The assembly — one body: case, dial, calibre, balance, crystal
 * ===================================================================== */
const watch = new THREE.Group();
scene.add(watch);
const disc = (r, h, seg = 128) => { const g = new THREE.CylinderGeometry(r, r, h, seg); g.rotateX(Math.PI / 2); return g; };
const wall = (r, h, seg = 128) => { const g = new THREE.CylinderGeometry(r, r, h, seg, 1, true); g.rotateX(Math.PI / 2); return g; };

const matCase = plateMat(1);
const matDial = plateMat(0);
const matCal = plateMat(2);
const matWheel = plateMat(3);
const matCrystal = new THREE.ShaderMaterial({
  uniforms: { ...U, uOpacity: { value: 0 } },
  vertexShader: VERT_WORLD, fragmentShader: CRYSTAL_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide
});
const matInk = flatMat(0);
const matBrass = flatMat(1);
const matLume = flatMat(2);

/* case + bezel + crown */
const caseMesh = new THREE.Mesh(wall(1.12, 0.30), matCase); watch.add(caseMesh);
const bezel = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.042, 10, 128), matCase);
bezel.position.z = 0.15; watch.add(bezel);
const crownGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.13, 20); crownGeo.rotateZ(Math.PI / 2);
const crown = new THREE.Mesh(crownGeo, matCase); crown.position.set(1.16, 0.42, 0); watch.add(crown);
const backPlate = new THREE.Mesh(disc(1.0, 0.02), matCase); backPlate.position.z = -0.17; watch.add(backPlate);

/* dial + indices + hands */
const dial = new THREE.Mesh(new THREE.CircleGeometry(1.03, 160), matDial); dial.position.z = 0.166; watch.add(dial);

const indexGeo = new THREE.BoxGeometry(0.032, 0.20, 0.012);
for (let i = 0; i < 12; i++) {
  const a = -Math.PI / 2 + i * TAU / 12;
  const m = new THREE.Mesh(indexGeo, matInk);
  m.position.set(Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0.176);
  m.rotation.z = -a + Math.PI / 2;
  m.scale.setScalar(i % 3 === 0 ? 1.18 : 1);
  watch.add(m);
}
const hub = new THREE.Mesh(disc(0.05, 0.03), matInk); hub.position.z = 0.19; watch.add(hub);

const hand = (w, len, z) => {
  const g = new THREE.BoxGeometry(w, len, 0.012);
  g.translate(0, len / 2 - 0.05, 0);
  const m = new THREE.Mesh(g, matInk);
  m.position.z = z;
  watch.add(m);
  return m;
};
const hourHand = hand(0.05, 0.52, 0.186);
const minuteHand = hand(0.036, 0.80, 0.196);

/* calibre: mainplate with cotes de geneve, barrel, train, jewels, bridge */
const plate = new THREE.Mesh(disc(1.01, 0.05), matCal); plate.position.z = -0.075; watch.add(plate);
const bridge = new THREE.Mesh(disc(0.90, 0.03), matCal); bridge.position.z = -0.030; watch.add(bridge);

const matSection = plateMat(2, { uNoCut: { value: 1 } });
const section = new THREE.Mesh(disc(1.0, 0.04), matSection); section.position.z = -0.125; watch.add(section);

/* the two walls of the cut, so the section reads as metal rather than a hole */
const wallGeo = new THREE.PlaneGeometry(1.0, 0.16);
wallGeo.rotateX(-Math.PI / 2);
wallGeo.translate(0.5, 0, 0);
const wallA = new THREE.Mesh(wallGeo, matSection);
const wallB = new THREE.Mesh(wallGeo, matSection);
wallA.position.z = wallB.position.z = -0.095;
watch.add(wallA, wallB);

const barrel = new THREE.Mesh(disc(0.40, 0.11, 96), matWheel); barrel.position.set(-0.26, 0.24, -0.045); watch.add(barrel);
const barrelSpiral = (() => {
  const pts = [];
  for (let i = 0; i <= 220; i++) {
    const t = i / 220, r = 0.05 + 0.30 * t, a = t * TAU * 5;
    pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
  }
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: C.brass, transparent: true, opacity: 0.9 }));
  l.position.set(-0.26, 0.24, 0.014);
  return l;
})();
watch.add(barrelSpiral);

const wheels = [];
[[0.30, -0.12], [-0.02, -0.34], [-0.30, -0.40]].forEach(([x, y], i) => {
  const w = new THREE.Mesh(disc(0.24 - i * 0.04, 0.05, 72), matWheel);
  w.position.set(x, y, -0.035 - i * 0.004);
  watch.add(w);
  wheels.push(w);
});

[[0.30, 0.30], [-0.62, -0.06], [0.02, -0.34], [-0.30, -0.40], [0.44, -0.36]].forEach(([x, y]) => {
  const j = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 10), matBrass);
  j.position.set(x, y, -0.012);
  watch.add(j);
});

/* balance wheel + hairspring: the part that decides the rate */
const balance = new THREE.Group();
balance.position.set(0.44, -0.36, 0.045);
const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.028, 8, 72), matWheel);
balance.add(rim);
for (let i = 0; i < 3; i++) {
  const sp = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.52, 0.018), matWheel);
  sp.rotation.z = i * Math.PI / 3;
  balance.add(sp);
}
const hairspring = (() => {
  const pts = [];
  for (let i = 0; i <= 260; i++) {
    const t = i / 260, r = 0.03 + 0.20 * t, a = t * TAU * 4.2;
    pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0.02));
  }
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: C.ink, transparent: true, opacity: 0.75 }));
})();
balance.add(hairspring);
watch.add(balance);

/* timing tape: the rate, plotted */
const tape = (() => {
  const pts = [];
  for (let i = 0; i <= 180; i++) {
    const t = i / 180;
    const y = -1.34 + 0.055 * Math.sin(t * 34) + 0.02 * Math.sin(t * 91 + 1.3);
    pts.push(new THREE.Vector3(-1.05 + t * 2.1, y, -0.06));
  }
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: C.ink, transparent: true, opacity: 0 }));
})();
watch.add(tape);

/* crystal: box-domed sapphire */
const capTheta = Math.asin(1.06 / 4.0);
const capGeo = new THREE.SphereGeometry(4.0, 96, 28, 0, TAU, 0, capTheta);
capGeo.rotateX(Math.PI / 2);
const crystal = new THREE.Mesh(capGeo, matCrystal);
crystal.position.z = 0.166 - 4.0 * Math.cos(capTheta);
watch.add(crystal);

/* lume plots */
const lumeDots = [];
for (let i = 0; i < 12; i++) {
  const a = -Math.PI / 2 + i * TAU / 12;
  const d = new THREE.Mesh(new THREE.CircleGeometry(0.036, 18), matLume);
  d.position.set(Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0.182);
  watch.add(d);
  lumeDots.push(d);
}

/* water pressure, converging on the case */
const NP = REDUCE ? 220 : 640;
const P = { pos: new Float32Array(NP * 3), vel: new Float32Array(NP * 3), len: new Float32Array(NP) };
const pressGeo = new THREE.BufferGeometry();
const pressPos = new Float32Array(NP * 6);
pressGeo.setAttribute('position', new THREE.BufferAttribute(pressPos, 3).setUsage(THREE.DynamicDrawUsage));
const pressMat = new THREE.LineBasicMaterial({ color: C.steel, transparent: true, opacity: 0, depthWrite: false });
const pressure = new THREE.LineSegments(pressGeo, pressMat);
pressure.frustumCulled = false;
scene.add(pressure);
function spawn(i, warm) {
  const a = Math.random() * TAU, r = warm ? 1.3 + Math.random() * 2.0 : 2.4 + Math.random() * 1.4;
  const z = (Math.random() - 0.5) * 0.9;
  P.pos[i * 3] = Math.cos(a) * r; P.pos[i * 3 + 1] = Math.sin(a) * r; P.pos[i * 3 + 2] = z;
  const sp = 1.1 + Math.random() * 1.2;
  P.vel[i * 3] = -Math.cos(a) * sp; P.vel[i * 3 + 1] = -Math.sin(a) * sp; P.vel[i * 3 + 2] = -z * 0.25;
  P.len[i] = 0.10 + Math.random() * 0.28;
}
for (let i = 0; i < NP; i++) spawn(i, true);

/* bench dust: ink specks */
{
  const n = 500, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(9 + Math.random() * 26);
    a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  var dust = new THREE.Points(g, new THREE.PointsMaterial({ color: C.ink, size: 1.2, sizeAttenuation: false, transparent: true, opacity: 0 }));
  scene.add(dust);
}

/* =====================================================================
 * The path: nine chapters, one camera
 * ===================================================================== */
const NAMES = ['Arrival', 'Premise', 'Dial', 'Case', 'Calibre', 'Escapement', 'Crystal', 'Lume', 'Specification'];
const STOPS = [0, 0.105, 0.215, 0.33, 0.445, 0.56, 0.675, 0.79, 0.925, 1];
const SLUGS = ['', 'premise', 'dial', 'case', 'calibre', 'escapement', 'crystal', 'lume', 'specification'];
const LAST = NAMES.length - 1;
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];

const DEF = {
  cam: [0, 0, 5.6], tgt: [0, 0, 0], rot: 0,
  dial: 1, calibre: 0, cut: 0, balance: 0, crystal: 0, press: 0, lume: 0, invert: 0, tape: 0,
  sway: 0.05, tilt: 0.05, light: [-0.4, 0.7, 0.75], ca: 0.0012, dust: 0.2,
  top: [237, 230, 214], bot: [214, 205, 186]
};
const K = [
  { cam: [0, 0, 8.6], tgt: [0, -0.18, 0], rot: 0, dial: 1 },
  { cam: [0, 0, 11.4], tgt: [0, 0, 0], rot: 0.14, dial: 1, dust: 0.55, ca: 0.0022 },
  { cam: [0.82, 1.15, 7.9], tgt: [1.55, 0.02, 0.15], rot: 0.04, dial: 1 },
  { cam: [5.2, -2.1, 5.2], tgt: [-1.55, 0, 0], rot: 0.62, dial: 1, press: 1, ca: 0.0018, top: [226, 224, 220], bot: [196, 201, 206] },
  { cam: [0.70, -0.95, 8.2], tgt: [1.50, -0.02, -0.10], rot: 1.30, dial: 0, calibre: 1, cut: 1.05, ca: 0.0014, top: [240, 228, 204], bot: [214, 196, 166] },
  { cam: [3.60, -3.44, 5.9], tgt: [-1.45, -0.36, 0.05], rot: 0.78, dial: 0, calibre: 1, balance: 1, tape: 1 },
  { cam: [1.26, 2.40, 7.6], tgt: [1.50, 0.06, 0.14], rot: 0.18, dial: 1, crystal: 1, ca: 0.0014, top: [242, 238, 228], bot: [212, 214, 214] },
  { cam: [0, 0, 9.2], tgt: [-1.20, -0.1, 0], rot: 0, dial: 1, lume: 1, invert: 1, ca: 0.0012, dust: 0.35, top: [14, 22, 38], bot: [6, 10, 18] },
  { cam: [0, 0, 8.6], tgt: [0, -0.18, 0], rot: 0, dial: 1 }
];
K.push({ ...K[LAST] });
const KEYS = K.map((o, i) => ({ ...DEF, ...o, p: STOPS[i] }));

const S = {};
function sample(p) {
  let i = 0;
  while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const t = sstep(0.1, 0.9, (p - a.p) / (b.p - a.p));
  for (const k in DEF) {
    const va = a[k], vb = b[k];
    if (Array.isArray(va)) { S[k] = S[k] || []; for (let j = 0; j < va.length; j++) S[k][j] = lerp(va[j], vb[j], t); }
    else S[k] = lerp(va, vb, t);
  }
  S.seg = i; S.t = t;
}

/* =====================================================================
 * DOM: ink pressure type, chapters, callouts, instruments
 * ===================================================================== */
const SVGNS = 'http://www.w3.org/2000/svg';
const inkDefs = $('#inkDefs');
function makeInk(el, seed) {
  if (!el) return null;
  const id = 'ink' + Math.random().toString(36).slice(2, 7);
  const f = document.createElementNS(SVGNS, 'filter');
  f.setAttribute('id', id);
  f.setAttribute('x', '-6%'); f.setAttribute('y', '-6%'); f.setAttribute('width', '112%'); f.setAttribute('height', '112%');
  f.innerHTML = `<feTurbulence type="fractalNoise" baseFrequency="0.014 0.021" numOctaves="2" seed="${seed}" result="t"/>
    <feDisplacementMap in="SourceGraphic" in2="t" scale="0" xChannelSelector="R" yChannelSelector="G"/>`;
  inkDefs.appendChild(f);
  const dm = f.querySelector('feDisplacementMap');
  el.style.filter = `url(#${id})`;
  return { el, dm, last: -1, set(v) {
    const q = Math.round(v * 24) / 24;
    if (q === this.last) return;
    this.last = q;
    dm.setAttribute('scale', (q * 26).toFixed(1));
    el.style.visibility = q >= 0.999 ? 'hidden' : 'visible';
  } };
}

const chapters = $$('.ch').map(el => ({
  el, i: +el.dataset.ch,
  ink: makeInk(el.querySelector('.ink'), 12 + +el.dataset.ch),
  parts: [...el.querySelectorAll('.label, .copy, .readout, .kicker, .hero-line, .thesis, .spec-card, .spec-foot')],
  vis: -1
}));

/* dimension callouts, projected from 3D */
const pinsEl = $('#pins');
const PINS = [
  { v: new THREE.Vector3(0.86 * Math.cos(-0.9), 0.86 * Math.sin(-0.9), 0.176), ch: 2, t: 'Ø 38.0 MM', s: 'Case across' },
  { v: new THREE.Vector3(1.12, 0.30, 0.02), ch: 3, t: '10.4 MM', s: 'Thickness' },
  { v: new THREE.Vector3(-0.26, 0.24, -0.05), ch: 4, t: 'Barrel', s: '42 h from one barrel', left: true },
  { v: new THREE.Vector3(-0.02, -0.34, -0.09), ch: 4, t: 'Train', s: '4 wheels, 21 jewels', left: true },
  { v: new THREE.Vector3(0.44, -0.36, -0.02), ch: 5, t: '28,800 vph', s: 'Balance / 4 Hz' },
  { v: new THREE.Vector3(0.0, 1.03, 0.30), ch: 6, t: '1.4 MM', s: 'Box sapphire dome' },
  { v: new THREE.Vector3(-0.86, 0.0, 0.18), ch: 7, t: 'BGW9', s: 'Three coats, by hand' }
].map(p => {
  const el = document.createElement('div');
  el.className = p.left ? 'pin left' : 'pin';
  el.innerHTML = `<i class="lead"></i><span class="tx">${p.t}${p.s ? `<small>${p.s}</small>` : ''}</span>`;
  if (innerWidth < 760) el.style.setProperty('--lead', '34px');
  else if (p.left) el.style.setProperty('--lead', '150px');
  pinsEl.appendChild(el);
  return { ...p, el, o: -1 };
});

/* HUD corners: measurements, not adjectives */
const CORNERS = [
  ['Hand-wound', 'No. 001–200', 'Swiss lever', 'First series'],
  ['Measured', '148 parts', 'One barrel', '42 hours'],
  ['Dial / engraved', 'Indices / 12', 'Tolerance / 0.02 mm', 'Ink / matte'],
  ['Case / 316L', 'Ø 38.0 mm', 'Rated / 100 m', 'Gasket / double'],
  ['Calibre M-38', 'Parts / 148', 'Jewels / 21', 'Height / 3.8 mm'],
  ['Escapement / lever', 'Beat / 28,800 vph', 'Rate / −1 +3 s/d', 'Amplitude / 285°'],
  ['Crystal / box sapphire', 'AR / underside', 'Dome / 1.4 mm', 'Distortion / nil'],
  ['Lume / BGW9', 'Coats / 3', 'Readable / 03:00', 'Standard / ISO 3157'],
  ['Numbered / 200', 'Regulated / by hand', 'Warranty / 5 years', 'Service / 7 years']
];
const cornerEls = ['#cTL', '#cTR', '#cBL', '#cBR'].map(s => $(s));
let cornerCh = -1, cornerTimer = 0;

const setCorners = ch => {
  if (ch === cornerCh) return;
  cornerCh = ch;
  cornerEls.forEach(e => e.classList.add('swap'));
  clearTimeout(cornerTimer);
  cornerTimer = setTimeout(() => {
    cornerEls.forEach((e, i) => { e.textContent = CORNERS[ch][i]; e.classList.remove('swap'); });
  }, 260);
  $('#chapN').textContent = String(ch).padStart(2, '0');
  $('#chapName').textContent = NAMES[ch];
  $('#plateNo').textContent = ROMAN[ch];
};

/* index dialog */
const indexEl = $('#index'), indexBtn = $('#indexBtn');
NAMES.forEach((n, i) => {
  const li = document.createElement('li');
  li.innerHTML = `<button data-i="${i}"><span>${n}</span><i></i><small>${ROMAN[i]}</small></button>`;
  $('#indexList').appendChild(li);
});
let lastFocus = null;
function toggleIndex(open) {
  const o = open ?? indexEl.hidden;
  indexEl.hidden = !o;
  indexBtn.setAttribute('aria-expanded', o);
  indexBtn.textContent = o ? 'Close' : 'Index';
  if (o) { lastFocus = document.activeElement; lenis?.stop(); indexEl.querySelector('button')?.focus(); }
  else { lenis?.start(); (lastFocus || indexBtn)?.focus(); }
}
indexBtn.addEventListener('click', () => toggleIndex());
$('#indexList').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  toggleIndex(false);
  goTo(STOPS[+b.dataset.i]);
});
indexEl.addEventListener('keydown', e => {
  if (e.key !== 'Tab') return;
  const f = [...indexEl.querySelectorAll('button')];
  const first = f[0], last = f[f.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
addEventListener('keydown', e => { if (e.key === 'Escape' && !indexEl.hidden) toggleIndex(false); });
$('#home').addEventListener('click', e => { e.preventDefault(); goTo(0); });

/* grain: ink on stock */
{
  const c = document.createElement('canvas'); c.width = c.height = 220;
  const g = c.getContext('2d'); const im = g.createImageData(220, 220);
  for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0);
  g.fillStyle = 'rgba(19,26,43,.9)';
  for (let i = 0; i < 30; i++) { g.beginPath(); g.arc(Math.random() * 220, Math.random() * 220, Math.random() * 1.5 + 0.3, 0, TAU); g.fill(); }
  $('#grain').style.backgroundImage = `url(${c.toDataURL()})`;
}

/* =====================================================================
 * Scroll
 * ===================================================================== */
let lenis = null;
if (window.Lenis && !REDUCE) {
  lenis = new window.Lenis({ lerp: 0.075, wheelMultiplier: 0.85, touchMultiplier: 1.4 });
  lenis.stop();
}
const maxScroll = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
function goTo(p) {
  const y = p * maxScroll();
  if (lenis) lenis.scrollTo(y, { duration: 2.2, easing: t => 1 - Math.pow(1 - t, 4) });
  else scrollTo({ top: y, behavior: REDUCE ? 'auto' : 'smooth' });
}

/* =====================================================================
 * Pointer: spin, crosshair, caliper
 * ===================================================================== */
const ptr = { x: innerWidth / 2, y: innerHeight / 2, in: false, down: false, lx: 0, moved: 0 };
const cross = $('#cross'), crossX = $('#crossX'), crossY = $('#crossY');
const cxLine = cross.querySelector('.cx'), cyLine = cross.querySelector('.cy');
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let spinVel = 0, userSpin = 0;

addEventListener('pointermove', e => {
  ptr.x = e.clientX; ptr.y = e.clientY; ptr.in = true;
  if (ptr.down) { const dx = e.clientX - ptr.lx; ptr.lx = e.clientX; spinVel += dx * 0.0035; ptr.moved += Math.abs(dx); }
}, { passive: true });
addEventListener('pointerleave', () => { ptr.in = false; });
canvas.addEventListener('pointerdown', e => { ptr.down = true; ptr.lx = e.clientX; ptr.moved = 0; });
addEventListener('pointerup', e => {
  if (ptr.down && ptr.moved < 4) caliper(e.clientX, e.clientY);
  ptr.down = false;
});

let calEl = null, calTimer = 0;
function caliper(x, y) {
  ndc.set(x / W * 2 - 1, -(y / H) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObject(watch, true)[0];
  if (!hit) return;
  const local = watch.worldToLocal(hit.point.clone());
  const d = (2 * Math.hypot(local.x, local.y) * MM).toFixed(1);
  if (!calEl) { calEl = document.createElement('div'); calEl.className = 'caliper'; document.body.appendChild(calEl); }
  calEl.textContent = `Ø ${d} MM`;
  calEl.style.left = (x + 16) + 'px';
  calEl.style.top = (y + 12) + 'px';
  calEl.style.opacity = '1';
  clearTimeout(calTimer);
  calTimer = setTimeout(() => { if (calEl) calEl.style.opacity = '0'; }, 2400);
}

/* =====================================================================
 * Resize
 * ===================================================================== */
let W = innerWidth, H = innerHeight, NARROW = W < 760;
function resize() {
  W = innerWidth; H = innerHeight; NARROW = W < 760;
  DPR = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(DPR);
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  rt.setSize(Math.round(W * DPR), Math.round(H * DPR));
  postMat.uniforms.uRes.value.set(W * DPR, H * DPR);
  U.uCell.value = (NARROW ? 2.9 : 3.6) * DPR;
}
addEventListener('resize', resize);

/* =====================================================================
 * Loader: ink bleed
 * ===================================================================== */
const ldN = $('#ldN');
const LOAD_DUR = REDUCE ? 0.4 : 2.0;
let loadStart = 0, loaded = false, intro = 0;

/* =====================================================================
 * Frame
 * ===================================================================== */
const v3 = new THREE.Vector3();
let last = performance.now(), time = 0, msAvg = 0, slowFrames = 0, downgraded = false;
const rot = { x: 0, v: 0, lean: 0, speed: 0, drift: 0, init: false };
let pScroll = 0, flagged = 0;
const toCSS = a => `rgb(${a[0] | 0},${a[1] | 0},${a[2] | 0})`;
const bgEl = $('#bg');
let lastBg = '';

function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = (now - last) / 1000;
  const dt = Math.min(0.1, rawDt);
  last = now; time += dt;
  const t0 = performance.now();
  if (lenis) lenis.raf(now);

  /* loader: real elapsed time, not frame count */
  if (!loaded) {
    if (!loadStart) loadStart = now;
    const k = clamp((now - loadStart) / (LOAD_DUR * 1000), 0, 1);
    ldN.textContent = String(Math.round(k * 100)).padStart(2, '0');
    document.documentElement.style.setProperty('--lw', (0.6 + 5.4 * (1 - k)).toFixed(2) + 'px');
    if (k >= 1) {
      loaded = true;
      body.classList.remove('loading');
      lenis?.start();
    }
  } else {
    intro = Math.min(1, intro + dt / 1.1);
  }

  pScroll = clamp((lenis ? lenis.scroll : scrollY) / maxScroll(), 0, 1);
  sample(pScroll);

  /* background */
  const dl = loaded ? sstep(0, 0.5, intro) : 0;
  const top = S.top.map((c, i) => c * dl + (i === 0 ? 237 : 230) * (1 - dl));
  const bot = S.bot.map((c, i) => c * dl + (i === 0 ? 214 : 205) * (1 - dl));
  const bg = `radial-gradient(120% 90% at 50% 0%, ${toCSS(top)} 0%, ${toCSS(bot)} 78%)`;
  if (bg !== lastBg) { bgEl.style.background = bg; lastBg = bg; }

  /* camera */
  camera.position.set(S.cam[0], S.cam[1], S.cam[2]);
  v3.set(S.tgt[0], S.tgt[1], S.tgt[2]);
  camera.lookAt(v3);

  /* rotation: spring + drift + lean, snapping when reduced motion is on */
  const lockW = clamp(1 - S.sway * 6, 0, 1);
  const DMAX = 0.28;
  const vel = lenis ? lenis.velocity : 0;
  const push = 0.05 + vel * 0.004;
  rot.drift += dt * push * (1 - rot.drift / DMAX) * (1 - lockW);
  rot.drift = clamp(rot.drift, 0, DMAX);
  const target = S.rot + rot.drift;
  if (!rot.init) { rot.x = target; rot.init = true; }
  if (REDUCE) { rot.x = target; rot.v = 0; }
  else {
    const kS = 38, cS = 2 * Math.sqrt(kS) * 0.86;
    rot.v += (kS * (target - rot.x) - cS * rot.v) * dt;
    rot.x += rot.v * dt;
  }
  userSpin += spinVel; spinVel *= 0.9;
  if (!ptr.down) userSpin *= Math.exp(-dt * 1.6);
  const sv = REDUCE ? 0 : clamp(vel * 0.0016, -0.12, 0.12);
  rot.lean += (sv - rot.lean) * Math.min(1, dt * 5);
  const sway = REDUCE ? 0 : S.sway * Math.sin(time * 0.3) + S.sway * 0.35 * Math.sin(time * 0.71);
  watch.rotation.set(S.tilt + sway * 0.3 + rot.lean, sway + rot.x + userSpin, -rot.lean * 0.4);
  rot.speed = Math.abs(rot.v) + Math.abs(spinVel) * 24;

  /* part weights */
  const showDial = S.dial > 0.02;
  dial.visible = showDial;
  matInk.uniforms.uOpacity.value = S.dial;
  matLume.uniforms.uOpacity.value = S.dial * clamp(S.lume * 1.2, 0, 1);
  hourHand.visible = minuteHand.visible = hub.visible = showDial;
  lumeDots.forEach(d => { d.visible = S.lume > 0.02; });

  plate.visible = bridge.visible = barrel.visible = barrelSpiral.visible = section.visible = S.calibre > 0.02;
  const cutOpen = S.cut > 0.02;
  wallA.visible = wallB.visible = cutOpen;
  if (cutOpen) {
    wallA.rotation.z = 0;
    wallB.rotation.z = S.cut;
    wallB.position.set(Math.cos(S.cut) * 0.5, Math.sin(S.cut) * 0.5, -0.095);
  }
  wheels.forEach(w => { w.visible = S.calibre > 0.02; });
  balance.visible = S.balance > 0.02;
  tape.visible = S.tape > 0.02;
  tape.material.opacity = S.tape * 0.9;
  matCal.uniforms.uOpacity.value = Math.max(S.calibre, 0.001);
  matWheel.uniforms.uOpacity.value = Math.max(S.calibre, 0.001);

  matDial.uniforms.uLumeK.value = S.lume * 0.45;
  matCase.uniforms.uLumeK.value = S.lume * 0.15;

  crystal.visible = S.crystal > 0.02;
  matCrystal.uniforms.uOpacity.value = S.crystal;

  /* clock hands: real local time */
  const nowD = new Date();
  const mins = nowD.getMinutes() + nowD.getSeconds() / 60;
  const hrs = (nowD.getHours() % 12) + mins / 60;
  minuteHand.rotation.z = -(mins / 60) * TAU;
  hourHand.rotation.z = -(hrs / 12) * TAU;

  /* balance: 4 Hz, 8 beats a second */
  const amp = REDUCE ? 0 : 2.5;
  balance.rotation.z = Math.sin(time * TAU * 4) * amp;

  /* shared print uniforms */
  U.uTime.value = time;
  U.uCut.value = S.cut;
  U.uInvert.value = S.invert;
  U.uLight.value.set(S.light[0], S.light[1], S.light[2]).normalize();
  postMat.uniforms.uTime.value = time;
  postMat.uniforms.uCA.value = S.ca * (1 + (ptr.down ? 0.4 : 0)) + Math.min(rot.speed * 0.0010, 0.0025);
  dust.material.opacity = S.dust * 0.4;

  /* pressure streams */
  pressMat.opacity = S.press * 0.55;
  pressure.visible = S.press > 0.01;
  if (pressure.visible) {
    const run = REDUCE ? 0.4 : 1;
    for (let i = 0; i < NP; i++) {
      const o = i * 3;
      P.pos[o] += P.vel[o] * dt * run; P.pos[o + 1] += P.vel[o + 1] * dt * run; P.pos[o + 2] += P.vel[o + 2] * dt * run;
      if (Math.hypot(P.pos[o], P.pos[o + 1]) < 1.13) spawn(i, false);
      const sp = Math.hypot(P.vel[o], P.vel[o + 1], P.vel[o + 2]) || 1;
      const ln = P.len[i] / sp, j = i * 6;
      pressPos[j] = P.pos[o]; pressPos[j + 1] = P.pos[o + 1]; pressPos[j + 2] = P.pos[o + 2];
      pressPos[j + 3] = P.pos[o] - P.vel[o] * ln; pressPos[j + 4] = P.pos[o + 1] - P.vel[o + 1] * ln; pressPos[j + 5] = P.pos[o + 2] - P.vel[o + 2] * ln;
    }
    pressGeo.attributes.position.needsUpdate = true;
  }

  /* render: scene -> target -> post */
  renderer.setRenderTarget(rt);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.render(postScene, postCam);

  updateDOM();
  const ms = performance.now() - t0;
  msAvg = msAvg * 0.9 + ms * 0.1;
  if (!downgraded && loaded && msAvg > 26) { if (++slowFrames > 90) { renderer.setPixelRatio(1); DPR = 1; rt.setSize(W, H); postMat.uniforms.uRes.value.set(W, H); downgraded = true; } }
  else slowFrames = 0;

  if (DEBUG) window.__M = { THREE, renderer, scene, camera, watch, U, S, mats: { matDial, matCase, matCal, matWheel, matCrystal, matInk, matLume } };
  if (DEBUG) window.__kw = { ms: msAvg, S, p: pScroll, keys: KEYS, go: q => lenis ? lenis.scrollTo(q * maxScroll(), { immediate: true }) : scrollTo(0, q * maxScroll()) };
}

function updateDOM() {
  const p = pScroll;
  const introK = loaded ? intro : 0;

  let ch = 0, best = 9;
  for (let i = 0; i <= LAST; i++) { const d = Math.abs(p - STOPS[i]); if (d < best) { best = d; ch = i; } }
  if (p > 0.97) ch = LAST;
  setCorners(ch);
  body.classList.toggle('night', S.invert > 0.5);

  const vis = i => {
    let d = Math.abs(p - STOPS[i]);
    if (i === LAST) d = Math.min(d, Math.abs(p - 1));
    return 1 - sstep(0.024, 0.056, d);
  };

  for (const c of chapters) {
    let v = vis(c.i);
    if (c.i === 0) v = Math.min(v, introK);
    if (Math.abs(v - c.vis) < 0.002) continue;
    c.vis = v;
    c.el.classList.toggle('on', v > 0.001);
    c.el.style.opacity = v > 0.001 ? '1' : '0';
    if (c.ink) c.ink.set(1 - sstep(0.06, 0.92, v));
    c.parts.forEach((e, k) => {
      const lv = sstep(0.22 + k * 0.06, 0.86, v);
      const base = e.classList.contains('spec-card') || e.classList.contains('caliper') ? 'translateX(-50%) ' : '';
      e.style.opacity = lv.toFixed(3);
      e.style.transform = base + `translateY(${((1 - lv) * 10).toFixed(1)}px)`;
    });
  }

  /* callouts */
  for (const pin of PINS) {
    const cv = vis(pin.ch);
    let o = 0;
    if (cv > 0.02) {
      v3.copy(pin.v).applyMatrix4(watch.matrixWorld).project(camera);
      o = sstep(0.45, 0.95, cv) * (v3.z < 1 ? 1 : 0);
      if (o > 0.01) {
        pin.el.style.transform = `translate(${((v3.x * 0.5 + 0.5) * W).toFixed(1)}px, ${((-v3.y * 0.5 + 0.5) * H).toFixed(1)}px)`;
      }
    }
    if (Math.abs(o - pin.o) > 0.004) { pin.el.style.opacity = o.toFixed(3); pin.o = o; }
  }

  /* crosshair */
  const showCross = FINE && ptr.in && loaded && indexEl.hidden;
  cross.classList.toggle('on', showCross);
  if (showCross) {
    cxLine.style.transform = `translateY(${ptr.y}px)`;
    cyLine.style.transform = `translateX(${ptr.x}px)`;
    crossX.style.top = ptr.y + 'px';
    crossY.style.top = ptr.y + 'px';
    crossX.textContent = `X ${String(Math.round(ptr.x)).padStart(3, '0')}`;
    crossY.textContent = `${String(Math.round(ptr.y)).padStart(3, '0')} Y`;
    canvas.style.cursor = ptr.down ? 'grabbing' : 'grab';
  }
  $('#scrollHint').style.opacity = loaded && p < 0.006 ? (1 - sstep(0.004, 0.02, p)) * introK : 0;
}

/* =====================================================================
 * Start
 * ===================================================================== */
resize();
(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => resize());
requestAnimationFrame(frame);
/* safety: never let the loader hold the page hostage if rAF is throttled (background tab, exotic embed) */
setTimeout(() => {
  if (!loaded) { loaded = true; body.classList.remove('loading'); lenis?.start(); }
}, 4000);
