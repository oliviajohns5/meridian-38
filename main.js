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
body.classList.add('loading');   /* also set in the HTML so the loader covers the first paint */

/* =====================================================================
 * GLSL — engraved line screens
 * ===================================================================== */
const LINES = /* glsl */`
uniform float uCell;

// one printed plate: tone -> ink weight. 1 = inside a line
float band(vec2 px, float tone, float ang){
  float s = sin(ang), c = cos(ang);
  float u = (c*px.x - s*px.y) / uCell;
  float w = 0.07 + 0.36 * clamp(tone, 0.0, 1.0);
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

  if (uMode < 0.5) {                     // dial: sunray brushing, guilloche ring, minute band
    float r = length(p);
    float ray = sin(az * 300.0) * 0.5 + 0.5;
    float gui = sin(r * 122.0 + sin(az * 11.0) * 1.6) * 0.5 + 0.5;
    float band2 = sin(r * 26.0) * 0.5 + 0.5;
    tone = 0.03
         + 0.10 * ray * (1.0 - smoothstep(0.30, 0.95, r))
         + 0.11 * gui * smoothstep(0.58, 0.99, r)
         + 0.05 * band2
         + 0.15 * smoothstep(0.89, 1.0, r);
  } else if (uMode < 1.5) {              // case: brushed steel with a polish highlight
    float spec = pow(max(0.0, dot(reflect(-v, n), normalize(uLight))), 30.0);
    tone = 0.18 + 0.12 * abs(n.z) + 0.38 * fres - 0.30 * spec;
  } else if (uMode < 2.5) {              // calibre plate: cotes de geneve under perlage
    float s = sin(az * 13.0 + length(p) * 12.0);
    float perl = sin(p.x * 130.0) * sin(p.y * 130.0);
    tone = 0.09 + 0.07 * (s * 0.5 + 0.5) + 0.12 * fres + 0.05 * perl;
  } else if (uMode < 3.5) {              // wheels / barrel: radial rays
    float s = sin(az * 22.0);
    tone = 0.30 + 0.34 * (s * 0.5 + 0.5) + 0.10 * fres;
  } else if (uMode < 4.5) {              // strap: printed leather with two stitch rows
    float hatch = sin(vObj.y * 150.0) * 0.5 + 0.5;
    tone = 0.18 + 0.12 * hatch;
    float st = (1.0 - smoothstep(0.014, 0.026, abs(abs(vObj.x) - 0.28))) * step(0.45, fract(vObj.y * 26.0));
    tone += 0.26 * st;
  } else if (uMode < 5.5) {              // crown: milled flutes
    float f = abs(sin(atan(vObj.y, vObj.z) * 26.0));
    tone = 0.20 + 0.40 * f + 0.12 * fres;
  } else if (uMode < 6.5) {              // bridge: frosted, engraved
    tone = 0.40 + 0.10 * fres + 0.04 * sin(length(p) * 46.0);
  } else if (uMode < 7.5) {              // cock / regulator plate
    tone = 0.54 + 0.08 * fres;
  } else {                                // bezel: coin edge
    tone = 0.14 + 0.46 * abs(sin(az * 90.0)) + 0.22 * fres;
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
const matBridge = plateMat(6);
const matCock = plateMat(7);
const matBezel = plateMat(8, { uNoCut: { value: 1 } });
const matCrystal = new THREE.ShaderMaterial({
  uniforms: { ...U, uOpacity: { value: 0 } },
  vertexShader: VERT_WORLD, fragmentShader: CRYSTAL_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide
});
const matInk = flatMat(0);
const matBrass = flatMat(1);
const matLume = flatMat(2);

/* ---------- case: turned on a lathe, chamfered, with lugs ---------- */
const caseProfile = [
  [0.00, -0.175], [0.86, -0.175], [0.98, -0.150], [1.045, -0.085],
  [1.075, 0.000], [1.075, 0.075], [1.030, 0.130], [0.965, 0.152], [0.955, 0.152]
].map(([r, h]) => new THREE.Vector2(r, h));
const caseGeo = new THREE.LatheGeometry(caseProfile, 180);
caseGeo.rotateX(Math.PI / 2);
const caseMesh = new THREE.Mesh(caseGeo, matCase); watch.add(caseMesh);

const bezel = new THREE.Mesh(new THREE.TorusGeometry(1.072, 0.028, 14, 180), matBezel);
bezel.position.z = 0.115; watch.add(bezel);

const backPlate = new THREE.Mesh(disc(0.93, 0.02), matCase); backPlate.position.z = -0.172; watch.add(backPlate);

/* lugs: rounded and tapered, not boxes */
const lugShape = new THREE.Shape();
lugShape.moveTo(-0.112, 0);
lugShape.bezierCurveTo(-0.108, 0.15, -0.084, 0.24, -0.048, 0.295);
lugShape.quadraticCurveTo(0, 0.318, 0.048, 0.295);
lugShape.bezierCurveTo(0.084, 0.24, 0.108, 0.15, 0.112, 0);
lugShape.closePath();
const lugGeo = new THREE.ExtrudeGeometry(lugShape, { depth: 0.115, bevelEnabled: true, bevelSize: 0.013, bevelThickness: 0.013, bevelSegments: 2, curveSegments: 12 });
lugGeo.translate(0, 0, -0.115);
const addLug = (x, y, rot) => { const l = new THREE.Mesh(lugGeo, matCase); l.position.set(x, y, 0); l.rotation.z = rot; watch.add(l); };
addLug(-0.29, 0.92, -0.11); addLug(0.29, 0.92, 0.11);
addLug(-0.29, -0.92, Math.PI + 0.11); addLug(0.29, -0.92, Math.PI - 0.11);

/* strap: printed leather leaving the frame, stitch rows in the shader */
const barGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.62, 12);
barGeo.rotateZ(Math.PI / 2);
[[0.97], [-0.97]].forEach(([y]) => {
  const bar = new THREE.Mesh(barGeo, matBrass);
  bar.position.set(0, y, -0.07);
  watch.add(bar);
});

const matStrap = plateMat(4, { uNoCut: { value: 1 } });
const makeStrap = (dir) => {
  const s = new THREE.Shape();
  const y0 = 1.02, y1 = 3.0, w0 = 0.335, w1 = 0.255;
  s.moveTo(-w0, y0); s.lineTo(-w1, y1); s.lineTo(w1, y1); s.lineTo(w0, y0); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false });
  g.translate(0, 0, -0.22);
  if (dir < 0) g.rotateZ(Math.PI);
  return new THREE.Mesh(g, matStrap);
};
const strapA = makeStrap(1), strapB = makeStrap(-1);
watch.add(strapA, strapB);

/* crown: milled, with a tube */
const matCrown = plateMat(5, { uNoCut: { value: 1 } });
const crownGeo = new THREE.CylinderGeometry(0.085, 0.082, 0.115, 48, 1);
crownGeo.rotateZ(Math.PI / 2);
const crown = new THREE.Mesh(crownGeo, matCrown);
crown.position.set(1.13, 0, 0); watch.add(crown);
const tubeGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.10, 24); tubeGeo.rotateZ(Math.PI / 2);
const crownTube = new THREE.Mesh(tubeGeo, matCase); crownTube.position.set(1.05, 0, 0); watch.add(crownTube);

/* engraved outlines: a 1px ink line round every round part does the work of shading */
const inkCircle = (r, x, y, z, seg = 96, op = 0.9) => {
  const pts = [];
  for (let i = 0; i <= seg; i++) { const a = i / seg * TAU; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)); }
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: C.ink, transparent: true, opacity: op }));
  l.position.set(x, y, z);
  return l;
};
const inkArc = (r, a0, a1, x, y, z, seg = 64, op = 0.9) => {
  const pts = [];
  for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)); }
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: C.ink, transparent: true, opacity: op }));
  l.position.set(x, y, z);
  return l;
};

/* ---------- dial: minute track, applied indices, printed text ---------- */
const dial = new THREE.Mesh(new THREE.CircleGeometry(0.945, 200), matDial); dial.position.z = 0.152; watch.add(dial);

const ticks = (() => {
  const proto = new THREE.BoxGeometry(0.011, 0.056, 0.004);
  const bp = proto.attributes.position.array, bn = proto.attributes.normal.array, bi = proto.index.array;
  const verts = [], norms = [], idx = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
  const nm = new THREE.Matrix3(), axisZ = new THREE.Vector3(0, 0, 1), v = new THREE.Vector3();
  let off = 0;
  for (let i = 0; i < 60; i++) {
    const a = -Math.PI / 2 + i * TAU / 60;
    pos.set(Math.cos(a) * 0.885, Math.sin(a) * 0.885, 0.1565);
    q.setFromAxisAngle(axisZ, a + Math.PI / 2);
    scl.set(1, i % 5 === 0 ? 1.75 : 1, 1);
    m4.compose(pos, q, scl);
    nm.getNormalMatrix(m4);
    for (let k = 0; k < bp.length; k += 3) {
      v.set(bp[k], bp[k + 1], bp[k + 2]).applyMatrix4(m4); verts.push(v.x, v.y, v.z);
      v.set(bn[k], bn[k + 1], bn[k + 2]).applyMatrix3(nm).normalize(); norms.push(v.x, v.y, v.z);
    }
    for (let k = 0; k < bi.length; k++) idx.push(bi[k] + off);
    off += bp.length / 3;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, matInk);
  watch.add(mesh);
  return mesh;
})();

const indexShape = new THREE.Shape();
indexShape.moveTo(-0.021, -0.098); indexShape.lineTo(0.021, -0.098);
indexShape.lineTo(0.021, 0.098); indexShape.lineTo(-0.021, 0.098);
indexShape.closePath();
const indexGeo = new THREE.ExtrudeGeometry(indexShape, { depth: 0.016, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.005, bevelSegments: 2 });
for (let i = 0; i < 12; i++) {
  const a = -Math.PI / 2 + i * TAU / 12;
  const m = new THREE.Mesh(indexGeo, matInk);
  m.position.set(Math.cos(a) * 0.775, Math.sin(a) * 0.775, 0.156);
  m.rotation.z = a + Math.PI / 2;
  m.scale.setScalar(i % 3 === 0 ? 1.34 : 1);
  watch.add(m);
}

/* printed dial text, generated on a canvas */
const printMats = [], prints = [];
function dialPrint(text, px, w, h, y, x = 0) {
  const cv = document.createElement('canvas'); cv.width = 384; cv.height = 96;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `600 ${px}px "Plex Mono", ui-monospace, monospace`;
  g.fillText(text, 192, 52);
  const tex = new THREE.CanvasTexture(cv);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, color: C.ink.clone(), depthWrite: false });
  printMats.push(mat);
  prints.push(null);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, 0.1565);
  watch.add(m);
  prints[prints.length - 1] = m;
  return m;
}
dialPrint('MERIDIAN', 52, 0.66, 0.165, 0.50);
dialPrint('CAL. M-38', 40, 0.40, 0.100, 0.375);
dialPrint('HAND-WOUND', 34, 0.46, 0.115, -0.46);

/* power reserve at six, and the two words nobody photographs */
const subRing = inkCircle(0.205, 0, -0.52, 0.1595, 96, 0.85);
const subArc = inkArc(0.172, -2.05, 2.05, 0, -0.52, 0.1595, 72, 0.5);
watch.add(subRing, subArc);
for (let i = 0; i <= 4; i++) {
  const a = -2.05 + (4.1 * i) / 4;
  const t = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.026, 0.004), matInk);
  t.position.set(Math.cos(a) * 0.148, -0.52 + Math.sin(a) * 0.148, 0.1595);
  t.rotation.z = a + Math.PI / 2;
  watch.add(t);
}
const reserveGeo = new THREE.BoxGeometry(0.010, 0.155, 0.005);
reserveGeo.translate(0, 0.068, 0);
const reserveHand = new THREE.Mesh(reserveGeo, matBrass);
reserveHand.position.set(0, -0.52, 0.1665);
watch.add(reserveHand);
dialPrint('42H', 30, 0.13, 0.036, -0.36, 0);
dialPrint('SWISS MADE', 26, 0.20, 0.032, -0.72, 0);

/* ---------- hands: leaf shaped, applied, plus a beating seconds hand ---------- */
function leafGeo(len, wid) {
  const s = new THREE.Shape();
  s.moveTo(-wid / 2, 0);
  s.quadraticCurveTo(-wid * 0.66, len * 0.5, 0, len);
  s.quadraticCurveTo(wid * 0.66, len * 0.5, wid / 2, 0);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.011, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 12 });
  g.translate(0, 0.045, 0);
  return g;
}
const hourHand = new THREE.Mesh(leafGeo(0.40, 0.080), matInk); hourHand.position.z = 0.176; watch.add(hourHand);
const minuteHand = new THREE.Mesh(leafGeo(0.70, 0.052), matInk); minuteHand.position.z = 0.190; watch.add(minuteHand);
const secGeo = new THREE.BoxGeometry(0.009, 0.78, 0.005); secGeo.translate(0, 0.31, 0);
const secondHand = new THREE.Mesh(secGeo, matBrass);
const secWeight = new THREE.Mesh(new THREE.CircleGeometry(0.030, 20), matBrass);
secWeight.position.set(0, -0.075, 0);
const secGroup = new THREE.Group();
secGroup.position.z = 0.202;
secGroup.add(secondHand, secWeight);
watch.add(secGroup);
const hub = new THREE.Mesh(disc(0.043, 0.02), matBrass); hub.position.z = 0.207; watch.add(hub);

/* calibre: mainplate with cotes de geneve, barrel, train, jewels, bridge */
const plate = new THREE.Mesh(disc(0.93, 0.05), matCal); plate.position.z = -0.075; watch.add(plate);
const bridge = new THREE.Mesh(new THREE.RingGeometry(0.40, 0.82, 128), matBridge); bridge.position.z = -0.026; watch.add(bridge);
const cock = new THREE.Mesh(new THREE.CircleGeometry(0.36, 72), matCock); cock.position.set(0.44, -0.36, -0.012); watch.add(cock);

const matSection = plateMat(2, { uNoCut: { value: 1 } });
const section = new THREE.Mesh(disc(0.92, 0.04), matSection); section.position.z = -0.125; watch.add(section);

/* the two walls of the cut, so the section reads as metal rather than a hole */
const wallGeo = new THREE.PlaneGeometry(0.92, 0.16);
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

/* more of the movement: ratchet, click, regulator, screws */
const calibreExtras = new THREE.Group();
watch.add(calibreExtras);
{
  const ratchet = new THREE.Mesh(disc(0.30, 0.03, 96), matWheel); ratchet.position.set(-0.26, 0.24, 0.022); calibreExtras.add(ratchet);
  const clickArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.034, 0.02), matCal);
  clickArm.position.set(-0.04, 0.44, 0.02); clickArm.rotation.z = -0.55; calibreExtras.add(clickArm);
  const regulator = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.026, 0.016), matCal);
  regulator.position.set(0.28, -0.20, 0.04); regulator.rotation.z = 0.7; calibreExtras.add(regulator);
  const crownWheel = new THREE.Mesh(disc(0.16, 0.03, 48), matWheel); crownWheel.position.set(0.30, 0.30, 0.03); calibreExtras.add(crownWheel);
  /* outlines */
  calibreExtras.add(inkCircle(0.93, 0, 0, 0.045));
  calibreExtras.add(inkCircle(0.82, 0, 0, 0.03, 96, 0.95));
  calibreExtras.add(inkCircle(0.40, 0, 0, 0.03, 96, 0.95));
  calibreExtras.add(inkCircle(0.40, -0.26, 0.24, 0.075));
  calibreExtras.add(inkCircle(0.30, -0.26, 0.24, 0.045));
  calibreExtras.add(inkCircle(0.36, 0.44, -0.36, 0.02));
  calibreExtras.add(inkCircle(0.28, 0.44, -0.36, 0.075));
  calibreExtras.add(inkCircle(0.24, 0.30, -0.12, 0.02));
  calibreExtras.add(inkCircle(0.20, -0.02, -0.34, 0.02));
  calibreExtras.add(inkCircle(0.16, -0.30, -0.40, 0.02));
  [[0.62, 0.30], [0.20, -0.62], [-0.55, 0.15], [-0.15, 0.60], [0.60, -0.62], [-0.66, -0.34]].forEach(([x, y]) => {
    const sc = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 8), matBrass);
    sc.position.set(x, y, 0.026); calibreExtras.add(sc);
    const chaton = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.008, 6, 32), matBrass);
    chaton.position.set(x, y, 0.02); calibreExtras.add(chaton);
    const seat = inkCircle(0.056, x, y, 0.018, 40, 0.7); calibreExtras.add(seat);
  });
}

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
const capTheta = Math.asin(0.95 / 4.0);
const capGeo = new THREE.SphereGeometry(4.0, 96, 28, 0, TAU, 0, capTheta);
capGeo.rotateX(Math.PI / 2);
const crystal = new THREE.Mesh(capGeo, matCrystal);
crystal.position.z = 0.152 - 4.0 * Math.cos(capTheta);
watch.add(crystal);

/* lume plots */
const lumeDots = [];
for (let i = 0; i < 12; i++) {
  const a = -Math.PI / 2 + i * TAU / 12;
  const d = new THREE.Mesh(new THREE.CircleGeometry(0.030, 18), matLume);
  d.position.set(Math.cos(a) * 0.775, Math.sin(a) * 0.775, 0.166);
  watch.add(d);
  lumeDots.push(d);
}

/* water pressure, converging on the case */
const NP = REDUCE ? 180 : 440;
const P = { pos: new Float32Array(NP * 3), vel: new Float32Array(NP * 3), len: new Float32Array(NP) };
const pressGeo = new THREE.BufferGeometry();
const pressPos = new Float32Array(NP * 6);
pressGeo.setAttribute('position', new THREE.BufferAttribute(pressPos, 3).setUsage(THREE.DynamicDrawUsage));
const pressMat = new THREE.LineBasicMaterial({ color: C.steel, transparent: true, opacity: 0, depthWrite: false });
const pressure = new THREE.LineSegments(pressGeo, pressMat);
pressure.frustumCulled = false;
scene.add(pressure);
function spawn(i, warm) {
  const a = Math.random() * TAU, r = warm ? 1.25 + Math.random() * 1.6 : 1.9 + Math.random() * 1.3;
  const z = (Math.random() - 0.5) * 0.9;
  P.pos[i * 3] = Math.cos(a) * r; P.pos[i * 3 + 1] = Math.sin(a) * r; P.pos[i * 3 + 2] = z;
  const sp = 1.1 + Math.random() * 1.2;
  P.vel[i * 3] = -Math.cos(a) * sp; P.vel[i * 3 + 1] = -Math.sin(a) * sp; P.vel[i * 3 + 2] = -z * 0.25;
  P.len[i] = 0.16 + Math.random() * 0.42;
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
  dial: 1, calibre: 0, cut: 0, balance: 0, crystal: 0, press: 0, lume: 0, invert: 0, tape: 0, word: 0, dof: 0,
  sway: 0.05, tilt: 0.05, light: [-0.4, 0.7, 0.75], ca: 0.0012, dust: 0.2, strap: 0,
  top: [237, 230, 214], bot: [214, 205, 186]
};
const K = [
  { cam: [0, 0, 8.6], tgt: [0, -0.30, 0], rot: 0, dial: 1, word: 1 },
  { cam: [0, 0, 11.4], tgt: [0, 0, 0], rot: 0.14, dial: 1, dof: 1, dust: 0.55, ca: 0.0022 },
  { cam: [0.82, 1.15, 7.9], tgt: [1.55, 0.02, 0.15], rot: 0.04, dial: 1 },
  { cam: [5.2, -2.1, 5.2], tgt: [-1.55, 0, 0], rot: 0.62, dial: 1, press: 1, strap: 0.95, ca: 0.0018, top: [226, 224, 220], bot: [196, 201, 206] },
  { cam: [0.70, -0.95, 8.2], tgt: [1.50, -0.02, -0.10], rot: 0.30, strap: 0, dial: 0, calibre: 1, cut: 1.05, ca: 0.0014, top: [240, 228, 204], bot: [214, 196, 166] },
  { cam: [3.60, -3.44, 5.9], tgt: [-1.45, -0.36, 0.05], rot: 0.32, strap: 0.30, dial: 0, calibre: 1, balance: 1, tape: 1 },
  { cam: [1.26, 2.40, 7.6], tgt: [1.50, 0.06, 0.14], rot: 0.18, dial: 1, crystal: 1, ca: 0.0014, top: [242, 238, 228], bot: [212, 214, 214] },
  { cam: [0, 0, 9.2], tgt: [-1.20, -0.1, 0], rot: 0, dial: 1, lume: 1, invert: 1, ca: 0.0012, dust: 0.35, top: [14, 22, 38], bot: [6, 10, 18] },
  { cam: [0, 0, 8.6], tgt: [0, -0.30, 0], rot: 0, dial: 1, word: 1 }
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

/* the body is centred inside the gap in the wordmark, measured from the DOM */
function heroFrame() {
  /* on narrow screens the body sits below the wordmark instead of inside it */
  if (innerWidth < 760) return { cam: [0, 0.52, 10.4], tgt: [0, 0.52, 0] };
  const gapEl = $('#gap');
  const g = gapEl ? gapEl.getBoundingClientRect() : null;
  if (!g || !g.width) return { cam: [0, 0, 8.6], tgt: [0, -0.3, 0] };
  const th = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const px = Math.max(60, g.width * 0.98);          /* case diameter on screen */
  const d = (2.18 * innerHeight) / (2 * th * px);
  const unit = (2 * d * th) / innerHeight;           /* world units per screen px */
  const cx = g.left + g.width / 2 - W / 2;
  const cy = g.top + g.height / 2 - H / 2;
  const ox = -cx * unit, oy = cy * unit;
  return { cam: [ox, oy, d], tgt: [ox, oy, 0] };
}
function applyHeroFrame() {
  const h = heroFrame();
  [0, LAST, KEYS.length - 1].forEach(i => {
    if (!KEYS[i]) return;
    KEYS[i].cam = h.cam.slice();
    KEYS[i].tgt = h.tgt.slice();
  });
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

const wordEl = $('#word'), dofEl = $('#dof');
function splitLetters(el) {
  [...el.childNodes].forEach(n => {
    if (n.nodeType !== 3) return;
    const frag = document.createDocumentFragment();
    [...n.textContent].forEach(ch => {
      const s = document.createElement('i');
      s.textContent = ch === ' ' ? '\u00A0' : ch;
      frag.appendChild(s);
    });
    n.replaceWith(frag);
  });
  [...el.querySelectorAll('i')].forEach((s, i) => { s.style.transitionDelay = (i * 26) + 'ms'; });
}
if (wordEl) splitLetters(wordEl);

const chapters = $$('.ch').map(el => ({
  el, i: +el.dataset.ch,
  ink: makeInk(el.querySelector('.ink'), 12 + +el.dataset.ch),
  parts: [...el.querySelectorAll('.label, .copy, .readout, .kicker, .hero-line, .thesis, .spec-card, .spec-foot')],
  vis: -1
}));

/* dimension callouts, projected from 3D */
const pinsEl = $('#pins');
const PINS = [
  { v: new THREE.Vector3(0.775 * Math.cos(-0.9), 0.775 * Math.sin(-0.9), 0.166), ch: 2, t: 'Ø 38.0 MM', s: 'Case across' },
  { v: new THREE.Vector3(1.075, 0.28, 0.02), ch: 3, t: '10.4 MM', s: 'Thickness' },
  { v: new THREE.Vector3(-0.26, 0.24, -0.05), ch: 4, t: 'Barrel', s: '42 h from one barrel', left: true },
  { v: new THREE.Vector3(-0.02, -0.34, -0.09), ch: 4, t: 'Train', s: '4 wheels, 21 jewels', left: true },
  { v: new THREE.Vector3(0.44, -0.36, -0.02), ch: 5, t: '28,800 vph', s: 'Balance / 4 Hz' },
  { v: new THREE.Vector3(0.0, 0.95, 0.29), ch: 6, t: '1.4 MM', s: 'Box sapphire dome' },
  { v: new THREE.Vector3(-0.775, 0.0, 0.166), ch: 7, t: 'BGW9', s: 'Three coats, by hand' }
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
  applyHeroFrame();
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
let pScroll = 0, flagged = 0, handT = 0, nightNow = false;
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
  const par = FINE && !REDUCE ? 1 : 0;
  const pxo = (ptr.x / W - 0.5) * 0.07 * par, pyo = (ptr.y / H - 0.5) * 0.05 * par;
  watch.rotation.set(S.tilt + sway * 0.3 + rot.lean + pyo, sway + rot.x + userSpin + pxo, -rot.lean * 0.4);
  rot.speed = Math.abs(rot.v) + Math.abs(spinVel) * 24;

  /* part weights */
  const showDial = S.dial > 0.02;
  dial.visible = ticks.visible = showDial;
  prints.forEach(p => { if (p) p.visible = showDial; });
  subRing.visible = subArc.visible = reserveHand.visible = showDial;
  const reserve = 0.74 - ((time * 0.0018) % 0.34);
  reserveHand.rotation.z = -(1.95 - 3.9 * reserve);
  matInk.uniforms.uOpacity.value = S.dial;
  const lumePulse = 0.82 + 0.18 * Math.sin(time * 1.6);
  matLume.uniforms.uOpacity.value = S.dial * clamp(S.lume * 1.2, 0, 1) * (S.lume > 0.05 ? lumePulse : 1);
  hourHand.visible = minuteHand.visible = secGroup.visible = hub.visible = showDial;
  lumeDots.forEach(d => { d.visible = S.lume > 0.02; });
  if (nightNow !== (S.invert > 0.5)) { nightNow = S.invert > 0.5; printMats.forEach(m => m.color.copy(nightNow ? C.lume : C.ink)); }

  calibreExtras.visible = S.calibre > 0.02;
  plate.visible = bridge.visible = cock.visible = barrel.visible = barrelSpiral.visible = section.visible = S.calibre > 0.02;
  const strapK = Math.max(0.001, S.strap);
  strapA.visible = strapB.visible = S.strap > 0.02;
  strapA.scale.y = strapB.scale.y = strapK;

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

  /* clock hands: real local time, set themselves on load */
  const nowD = new Date();
  const mins = nowD.getMinutes() + nowD.getSeconds() / 60;
  const hrs = (nowD.getHours() % 12) + mins / 60;
  handT = Math.min(1, handT + dt / 1.8);
  const setK = 1 - Math.pow(1 - handT, 3);
  minuteHand.rotation.z = -(mins / 60) * TAU * setK;
  hourHand.rotation.z = -(hrs / 12) * TAU * setK;
  const beatSec = Math.floor(nowD.getSeconds() * 8 + nowD.getMilliseconds() / 125) / 8;
  secGroup.rotation.z = -((beatSec % 60) / 60) * TAU * setK;

  /* balance: 4 Hz, 8 beats a second; hairspring breathes with it */
  const amp = REDUCE ? 0 : 2.5;
  balance.rotation.z = Math.sin(time * TAU * 4) * amp;
  hairspring.rotation.z = balance.rotation.z * 0.42;
  const hb = 1 + (REDUCE ? 0 : 0.035 * Math.sin(time * TAU * 4 + 1.2));
  hairspring.scale.set(hb, hb, 1);

  /* the train turns, the mainspring unwinds slowly */
  barrel.rotation.z += dt * (REDUCE ? 0 : 0.05);
  barrelSpiral.rotation.z -= dt * (REDUCE ? 0 : 0.09);
  wheels.forEach((w, i) => { w.rotation.z += dt * (REDUCE ? 0 : 0.22 + i * 0.18); });

  /* shared print uniforms */
  U.uTime.value = time;
  U.uCut.value = S.cut;
  U.uInvert.value = S.invert;
  U.uLight.value.set(S.light[0], S.light[1], S.light[2]).normalize();
  postMat.uniforms.uTime.value = time;
  postMat.uniforms.uCA.value = S.ca * (1 + (ptr.down ? 0.4 : 0)) + Math.min(rot.speed * 0.0010, 0.0025);
  dust.material.opacity = S.dust * 0.4;

  /* pressure streams */
  pressMat.opacity = S.press * 0.42;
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
      e.style.opacity = lv.toFixed(3);
      e.style.translate = `0 ${((1 - lv) * 10).toFixed(1)}px`;   /* translate property, so transforms stay intact */
    });
  }

  /* the wordmark and the premise type, printed behind the body */
  if (wordEl) {
    wordEl.classList.toggle('on', loaded && S.word > 0.5);
    wordEl.style.opacity = S.word > 0.01 ? (0.06 + 0.94 * S.word).toFixed(3) : '0';
  }
  if (dofEl) {
    dofEl.classList.toggle('on', S.dof > 0.5);
    dofEl.style.opacity = S.dof > 0.01 ? (0.10 + 0.90 * S.dof).toFixed(3) : '0';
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
(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { resize(); applyHeroFrame(); });
requestAnimationFrame(frame);
/* safety: never let the loader hold the page hostage if rAF is throttled (background tab, exotic embed) */
setTimeout(() => {
  if (!loaded) { loaded = true; body.classList.remove('loading'); lenis?.start(); }
}, 4000);
