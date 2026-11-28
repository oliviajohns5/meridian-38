# ONE BODY, ONE CAMERA — Scroll-Driven Halftone 3D Landing Page

> **For Hermes:** Use `subagent-driven-development` to implement this plan task-by-task. Do **not** copy source from `Assassin-1234/kohli-world` — that repo is explicitly *all rights reserved*. This plan re-specifies the **approach** (technique, structure, rhythm, numbers) so the result is an independent implementation with its own art direction.

**Goal:** Ship a single-page, framework-free, self-hosted 3D landing page in which **one continuous 3D body** is orbited by **one camera path** driven by scroll, and every chapter of the story maps to a working part of that body. Print language (halftone screens, registration fringing, paper grain, instrument HUD) instead of "web 3D" language (glow, glass, blur).

**Architecture:** One WebGL scene rendered to an RGBA render target with MSAA, then one full-screen post pass (chromatic-aberration registration + grain + pixel-mosaic loader). All geometry is procedural; no external assets except 2 woff2 fonts. State lives in a single array of keyframes; scroll position (Lenis) samples between two neighbouring keys and writes to uniforms + CSSOM. Text chapters are real DOM in normal flow, laid over the canvas, revealed by scroll progress.

**Tech stack:** plain HTML/CSS/ES modules · three.js (pinned, vendored) · Lenis (pinned, vendored) · one variable font (OFL) · self-hosted Umami analytics (optional) · static host (Vercel or nginx). No bundler, no npm runtime deps, no TypeScript.

---

## 0. The five design laws (read before anything else)

These are what make the approach work. Break one and it becomes a template.

1. **One body, not many scenes.** A single object, one owner of it, one lighting rig. New chapters move the *camera and the object's state*, never load a new scene. Continuity is the whole trick: the viewer must believe they never left.
2. **Parts must do work.** Each part of the body has a physical job (crust holds, shield deflects, core powers, moon orbits, star feeds). Each job is the metaphor for one chapter of the story. If a part is decoration, delete it.
3. **One camera path, one rhythm.** Chapters are evenly spaced along a single scroll range (one "step" per chapter). Anything that must face the viewer is *placed at the coordinates where the rhythm lands it*, computed once at boot — never solved per frame.
4. **Print, not render.** No smooth gradients on the object, no bloom, no glass, no glow for its own sake. Surfaces are dot screens at real print angles; the only "effects" are registration fringing and paper grain. Type erodes instead of fading.
5. **Four type sizes, two colours, one family.** Label 11px / body 15–17px / name 22–30px / display 64–196px. Cream, ink, one signal colour. Anything that needs a fifth size is not a design problem, it's a copy problem.

---

## 1. Theme definition (fill this in before writing code)

### 1.1 The metaphor sheet (required deliverable, ~30 min)

Write this table first. Every later task reads from it.

| Chapter | Body part | Physical job | Story meaning | Copy length |
|---|---|---|---|---|
| 0 Arrival | the object itself | exists | who you are, one line | 1 line + 2 kicker lines |
| 1 Premise | the whole body seen far | holds together | your thesis in 3 words | 3 words |
| 2 Surface | crust / chassis | bears load, shows scars | where the craft came from | 3 short paras |
| 3 Shield | outer layer under attack | deflects | what you defend / your discipline against failure | 3 short paras + label |
| 4 Core | cutaway to the centre | generates the field | daily practice | 2 paras + 3-value readout |
| 5 Satellite | orbiting body | serves the whole from outside | the side system / experiment | 2 paras + 3-value readout |
| 6 Star | light source | feeds the system | the product / the thing you're building | 2 paras |
| 7 Night side | dark hemisphere | still lit from inside | the people who keep you level | 3 one-line testimonials |
| 8 Landing | the dot returns | — | contact card | card + CTA |

### 1.2 Worked example A — "ONE MACHINE" (recommended for a build/dev persona)

- **Wordmark:** `OLIVIA` ● `JOHNS` — the dot is the machine.
- **Body:** a printed planetoid that is *also a machine*: engraved graticule, a half-sectioned core, an antenna-equipped satellite, a forge-sun. (Keep the sphere: sphere + `acos(dot())` distances give you cutaways, city lights, craters and orbits for free. Do **not** switch to a mesh object for v1.)
- **Thesis chapter:** `BUILT. TESTED. SHIPPING.`
- **Signal colour:** printer's green (`#2FD07A`) instead of red — reads "terminal" without becoming a Matrix cliché, and separates you from the source inspiration.
- **Voice:** first person, short declaratives, no adjectives doing the work that numbers could do.

### 1.3 Worked example B — "THE STUDIO WORLD" (agency)

Body = the same planetoid, chapters = *research → prototype → build → harden → launch → maintain → the team → contact*. Thesis: `RESEARCH. BUILD. KEEP IT UP.` Signal colour: orange `#E8642F`.

### 1.4 Chapter count rule

- 6 chapters = minimum viable rhythm (arrival, thesis, 3 body chapters, landing).
- **8 chapters** = the sweet spot (arrival, thesis, 6 body chapters + landing).
- 9+ chapters = only if you genuinely have 9 things to say; each chapter costs ~130vh of scroll and ~2 KB of copy.

---

## 2. Visual system spec (exact values)

### 2.1 Colour tokens

```css
:root {
  --paper:  #F0E8D6;   /* cream — the ink's opposite; type, dots, lines */
  --ink:    #0A0A0B;   /* near-black — background, the "unprinted" ground */
  --signal: #2FD07A;   /* one signal colour: markers, crater, active pin, CTA hover */
  --hot:    #FFC46B;   /* only for emissive/lit things: city lights, sun face */
  --paper-2: rgba(240,232,214,.62);  /* secondary body copy */
  --paper-3: rgba(240,232,214,.28);  /* rules, dotted leads */
}
```

Rules: signal colour never fills more than ~4% of any viewport. `--hot` never appears on flat UI — emissive 3D surfaces only. Never a gradient on type.

### 2.2 Chapter background (per-chapter gradient, driven from JS)

Driven as `radial-gradient(120% 90% at 50% 0%, TOP 0%, BOTTOM 78%)` on a fixed div behind the canvas. Each keyframe carries `top`/`bottom` as `[r,g,b]` arrays 0–255, interpolated in JS and written as an `rgb()` string.

Reference values (dark print-room feel, one warm chapter, one cold chapter):

| Chapter | top | bottom |
|---|---|---|
| 0 Arrival | 146,14,9 → use ink-red if signal is red; for green: 12,38,24 | 24,3,2 → 6,14,10 |
| 1 Premise | 14,8,7 | 6,3,3 |
| 2 Surface | 18,8,7 | 6,3,3 |
| 3 Shield | 9,6,6 | 30,4,3 |
| 4 Core | 92,10,6 | 14,2,2 |
| 5 Satellite | 8,6,6 | 4,3,3 |
| 6 Star | 214,78,26 | 96,14,6 |
| 7 Night | 6,5,8 | 18,4,3 |
| 8 Landing | same as 0 | same as 0 |

### 2.3 Typography

- **Family:** Archivo variable (`wdth 62–125`, `wght 300–900`), SIL OFL 1.1 — self-hosted, subset in phase 8. Fallback stack: `"Archivo", "Arial Narrow", system-ui, sans-serif`.
- **Four sizes only** (declare as custom properties, never hardcode a `font-size` anywhere else):

```css
--t-label: 11px;                            /* uppercase, wdth 66, wght 700, ls .015em */
--t-body:  clamp(15px, 1.05vw, 17px);       /* wdth 84, wght 450, lh 1.45 */
--t-name:  clamp(22px, 1.9vw, 30px);        /* wdth 62, wght 850, lh .9 */
--t-display: clamp(64px, 10.2vw, 196px);    /* wdth 62, wght 850, lh .8, ls -.012em */
```

- Display type is always uppercase, always at `wdth 62` (narrowest cut — this is the single strongest identity move), always `line-height: .8` so stacked lines read as a block.
- Body copy `max-width: 31em`, `margin-bottom: .8em`. Secondary copy `--paper-2`.
- Mobile override: `--t-body: 14.5px; --t-name: 20px; --t-display: 15vw`.
- One allowed exception: the hero kicker keeps a fixed 11px.

### 2.4 Instrument layer (HUD) — the "measured" aesthetic

Fixed-position, `pointer-events: none` except links/buttons:

- **Mark** top-left: wordmark with the dot as a filled circle (`.5em` circle, `translateY(.03em)`).
- **Nav** top-right: `Index` button + cream CTA bar.
- **Four corners** (tl/tr/bl/br), 11px uppercase, each with an L-shaped 1px bracket drawn with `::before`, updated per chapter from a `CORNERS[chapter][4]` table (e.g. `['Surface / habitable','Lat / lon live','Drag to rotate','Based in India']`).
- **Chapter index** rotated -90° on the left edge (`00 — Arrival`), hidden < 760px.
- **Scroll hint** bottom-centre, fades out after 3% scroll.
- **Crosshair** (fine pointers only): 1px dotted full-width/height lines following the cursor + `X 000 / Y 000` readouts + a live lat/lon chip when the cursor is over the body.
- **Loader**: full-screen ink panel, `ESTABLISHING ORBIT`, a 3-digit counter, and the wordmark — the 3D arrives through a pixel-mosaic that resolves to 1px.

### 2.5 Print motifs to use (any of these, not all)

- Dotted leader lines from pins to labels (1px dotted, 60–340px long, shorten to 35% on mobile).
- Small hollow squares in `--signal` before section labels (`::before`, 9px, 1px border).
- Hand-drawn scribble annotation (SVG path, `stroke-dasharray: 1`, animated `stroke-dashoffset` on reveal).
- Cream "ticket" card for the contact panel: cream fill, ink text, halftone dot pattern via `radial-gradient(rgba(10,10,11,.22) .6px, transparent .8px) background-size: 7px 9px`.
- Registration fringing as the only "colour effect": ±0.3% channel offset that grows with spin speed and pointer-down.

### 2.6 Forbidden list (enforce in review)

`blur`/`backdrop-filter`, `box-shadow` glows, mesh gradients on type, three-accent-colour palettes, more than 4 type sizes, easing curves other than the two declared, `!important`, inline `style=""` attributes in HTML, any third-party request (fonts, analytics, avatars, embeds).

---

## 3. Art direction: what exists in the scene

All procedural. Boot-order matters: bake textures → build geometry → build keys.

| Element | Geometry | Notes |
|---|---|---|
| Body | `SphereGeometry(1, 160, 120)` | ~38k tris. Enough for smooth silhouette, cheap. |
| Terrain | 2048×1024 RGBA render target, baked once | R = base height field, G = detail/noise, B unused, A = mask. Baked with 6-octave simplex fbm on the CPU-free path (draw a fullscreen quad with a shader, read back nothing). |
| Cutaway caps | two `CircleGeometry(0.999, 128, -PI/2, PI)` meshes | one per wedge face; strata drawn procedurally in the fragment shader from radius bands. |
| Shield | `IcosahedronGeometry(1.42, 2)` → `WireframeGeometry` lines + `Points` | Layer that gets attacked; hides beyond chapter 3. |
| Attack streams | 1100 line segments (2 verts each, `DynamicDrawUsage`), colours from a 5-entry palette | Spawn on a cylinder, travel to the sphere, die at r=1.42. |
| Impact markers | 48 `Points` with `aLife`/`aKind` attributes | Square-outline "flag" markers; one point shader, 3 kinds (flag, spark, ping). |
| Orbit | `LineDashedMaterial` ring at r=2.75 + a second red line whose radius is a random-walk "price trace" | The orbit is data. |
| Satellite | `SphereGeometry(0.34, 64, 48)` reusing the body shader with `uLand=0, uScale=3` | Different terrain scale = different body, zero extra code. |
| Gimbals | 3 dashed rings at r=1.78, random 3D rotations, slow z-spin | Shows the body is an instrument. |
| Sun | 1×1 plane scaled ×9, facing the camera (`quaternion.copy(camera.quaternion)`) | Fragment shader draws corona + disc + optional egg state; `discard` outside unit circle. |
| Dust | 900 points at r = 30–90, `sizeAttenuation: false` | Parallax layer. |

---

## 4. Scroll & camera system (the core)

### 4.1 The keyframe object

One plain object of **scalar or 3-length-array** fields, interpolated every frame:

```js
const DEF = {
  cam:[0,0,5], tgt:[0,0,0],        // camera position / look-at
  rot:0,                            // body rotation (computed, see 4.3)
  shield:0, parts:0,                // shield + attack streams weight
  cut:0, face:0, faceRot:0,         // cutaway angle, "lock to face camera" weight
  orbit:0, gimbal:0, sun:0, stars:0, night:0,
  word:0, dof:0, dofSun:0,          // DOM type layers
  sway:0.13, tilt:0.2,              // idle motion amplitudes
  light:[-0.55,0.45,0.7],           // light direction
  ca:0.0026,                        // registration offset amplitude
  top:[10,7,6], bot:[5,3,3]         // background gradient
};
```

### 4.2 Chapter stops

```js
const NAMES  = ['Arrival','Premise','Surface','Shield','Core','Satellite','Star','Night','Landing'];
const STOPS  = [0, 0.105, 0.215, 0.33, 0.445, 0.56, 0.675, 0.79, 0.925, 1];
```

Rules: `STOPS[0] === 0`, `STOPS[n] === 1`, roughly even spacing (a chapter may borrow ±0.02), and `KEYS.length === STOPS.length`. Scroll track height = **~130vh per chapter** (`#track { height: 1180vh }` for 9).

### 4.3 The step rhythm (the clever part)

The body turns a fixed amount per chapter, so anything that must face the camera can be **placed** rather than tracked:

```js
const STEP = 1.9;                          // radians per chapter (~109°)
const ROT0 = -Math.PI/4 - 4*STEP;          // offset so chapter 4 shows the cutaway at -45°
const faceLon = i => rad2deg(ROT0 + i*STEP + Math.PI/2);
const SURF  = faceLon(2);                  // chapter 2 faces this longitude
const NIGHT = faceLon(7);
const CRATER = latLon(22, SURF + 8);       // a pinned feature on the surface
const CITIES = [latLon(30, NIGHT+20), latLon(-24, NIGHT+11), latLon(6, NIGHT-19)];
```

`latLon(lat, lon, r=1)` = `[cos(lat)cos(lon)r, sin(lat)r, cos(lat)sin(lon)r]`.
If you ever change `STEP`, every placed feature moves — recompute them from the constant, never hardcode coordinates. (`STEP` must live in **one** module and be imported by tooling; the source inspiration duplicated it and documented the drift risk.)

### 4.4 Sampling + springs

```js
function sample(p) {
  let i = 0;
  while (i < KEYS.length - 2 && p > KEYS[i+1].p) i++;
  const a = KEYS[i], b = KEYS[i+1];
  const t = smoothstep(0.1, 0.9, (p - a.p) / (b.p - a.p));   // soft in/out between chapters
  // lerp every DEF field componentwise into the shared S object
}
```

Then per frame, three motion layers on top of `scrollRot = lerp(KEYS[i].rot, KEYS[i+1].rot, t)`:

1. **Damped spring** toward the target angle: `k = 46`, `damping = 2*sqrt(k)*0.78`, integrated semi-implicitly (`v += (k*Δ - d*v)*dt; x += v*dt`). This gives the body weight without a tween library.
2. **Idle drift:** `drift += dt * push * (1 - drift/DMAX)` with `push = 0.1 + velocity*0.012`, `DMAX = STEP*0.8`, zeroed when a chapter locks to face. Effect: it always looks alive, but scrolling down only ever turns forward.
3. **Sway + lean:** `sway = A*sin(t*0.3) + 0.35A*sin(t*0.71)`; lean = `clamp(velocity*0.0045, -0.24, 0.24)` eased at `dt*5`. Rotation order: `x = tilt + sway*0.12 + lean`, `y = rotX + sway + userSpin`, `z = 0.06 - lean*0.35`.

**User drag:** on `pointerdown` accumulate `spinVel += dx*0.0042`; decay `spinVel *= 0.9`; `userSpin` decays `exp(-dt*1.6)` when not dragging → the body always returns to the path.

### 4.5 Lenis

```js
new Lenis({ lerp: 0.075, wheelMultiplier: 0.85, touchMultiplier: 1.4 })
```

Start it stopped (`lenis.stop()`), start it when the loader finishes. `lenis.raf(now)` inside your rAF loop — one loop only, never two. `lenis.scroll` drives `pScroll`; `lenis.velocity` drives lean/drift/CA. Programmatic jumps: `lenis.scrollTo(y, { duration: 2.2, easing: t => 1 - (1-t)**4 })`.
When `prefers-reduced-motion: reduce` → **no Lenis at all** (see 7.3).

---

## 5. Shader spec

### 5.1 Halftone screen (shared GLSL chunk)

Screen-space, resolution independent, antialiased with `fwidth`. Two-plate variant for a look that is ours, not theirs: a cream plate and a signal plate at different angles, offset by 1–2px (real misregistration).

```glsl
uniform float uCell;        // px per cell, ~4.2*DPR desktop, 3.4*DPR narrow
uniform vec2  uOffset;      // plate misregistration, px

// one printed plate: 0 = bare paper, 1 = full ink
float plate(vec2 fragPx, float tone, float angle) {
  float s = sin(angle), c = cos(angle);
  vec2 q  = vec2(c*fragPx.x - s*fragPx.y, s*fragPx.x + c*fragPx.y) / uCell;
  vec2 f  = fract(q) - 0.5;
  float d = length(f);
  float r = 0.7 * sqrt(clamp(tone, 0.0, 1.0));      // area-proportional dot radius
  float aa = max(fwidth(d) * 0.9, 0.03);            // kills moiré when cells get subpixel
  return 1.0 - smoothstep(r - aa, r + aa, d);
}
```

Print angles (real screens, not arbitrary): black plate **45°** (0.7854), signal plate **15°** (0.2618), highlight plate **75°** (1.3090). Never 0° or 90° — that's where moiré lives.

Tone construction for the body (this is art, tune to taste):

```
tone = diffuse * mix(0.30, 0.95, land) + land*detail*0.22*diffuse + rim*0.55*wrap
```
with `land = smoothstep(0.03, 0.09, height) * uLand`, `coast` as a thin band around `height ≈ 0.06`, `rim = pow(1 - dot(n, v), 2.6)`.

### 5.2 Terrain bake (once, at boot)

Fullscreen quad → 2048×1024 RGBA target:

```glsl
float h = fbm(sp*1.55 + vec3(3.1,7.7,1.3));
h += 0.18*(1.0 - abs(sp.y)) - 0.08;      // continents cluster at the equator
float d = fbm(sp*7.0 + 11.0);
gl_FragColor = vec4(h*0.5+0.5, d*0.5+0.5, 0.0, 1.0);
```
`sp` from equirectangular UV → direction vector, so the texture wraps seamlessly at the date line. Set `wrapS = RepeatWrapping`, linear filtering, no mipmaps (you sample it once per fragment of a sphere filling half the screen; mips cost more than they save).

### 5.3 Cutaway

- Discard wedge: in the body's *local* space, `if (uCut > 0.002 && az > 0.0 && az < uCut) discard;` (`az = atan(sp.z, sp.x)`).
- Cap the two faces with half-disc meshes whose shader draws strata from `length(vObj)`: outer band 0.93–1.0 (opaque paper), 0.58–0.93 (banded strata `tone = 0.34 + 0.18*sin(r*70)` at 11°), inner 0.30–0.58 (animated mantle `sin(r*40 - t*2)` at 75°), centre `uSignal` (iron core, plate angle 45°).
- Cap B rotation = `-uCut`; both visible only when `cut > 0.003`.
- Pulse the core radius by `pow(.5+.5*sin(t*2π*0.95), 6) * 0.025`.

### 5.4 Post pass (one pass, three jobs)

```glsl
uniform sampler2D tScene; uniform vec2 uRes; uniform float uPixel, uCA, uTime;
void main(){
  vec2 uv = vUv;
  if (uPixel > 1.0) { vec2 b = uPixel/uRes; uv = (floor(uv/b)+.5)*b; }   // mosaic loader
  vec2 dir = uv - .5;
  vec2 off = dir * uCA * (0.35 + length(dir)*2.0);                        // registration
  vec3 col = vec3(texture2D(tScene, uv+off).r, texture2D(tScene, uv).g, texture2D(tScene, uv-off).b);
  float a  = texture2D(tScene, uv).a;
  float g  = hash(floor(uv*uRes) + floor(uTime*24.0)) - .5;               // temporal grain
  gl_FragColor = vec4(max(col + g*0.07*a, 0.0), a);
}
```
Rendered from an RGBA `WebGLRenderTarget` with `samples: 4` (WebGL2 MSAA) so the dot screens don't crawl on silhouettes.

### 5.5 Eroding type (DOM, not canvas)

One SVG filter per heading, injected once, driven by a single attribute:

```html
<filter id="erode-N" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="0.013" numOctaves="3" seed="N" result="n"/>
  <feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  -24 0 0 0 24" result="m"/>
  <feTurbulence type="fractalNoise" baseFrequency="0.22" numOctaves="1" seed="N+3" result="d"/>
  <feColorMatrix in="d" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  -40 0 0 0 31" result="dm"/>
  <feComposite in="m" in2="dm" operator="in" result="mask"/>
  <feComposite in="SourceGraphic" in2="mask" operator="in"/>
</filter>
```
Animate by rewriting the first `feColorMatrix` values with `thr = lerp(0.12, 1.02, q)` where `q = round(v*60)/60` — **quantize to 60 steps and skip writes when unchanged**; SVG filters on 196px type are the top jank risk on this build. Set `visibility: hidden` at `q ≈ 0` so browsers stop compositing it.

---

## 6. Content inventory (exact strings to author)

Author these as one `content.js` object so copy is data, not markup.

**Meta:** title `WORDMARK · Name`; description ≤ 155 chars with role + city + one concrete claim; canonical; `og:type/site_name/url/title/description/image(1200×630)/locale`; `twitter:card=summary_large_image`; colour-scheme dark; theme-color = ink.

**JSON-LD:** `Person` with `name`, `url`, `image`, `jobTitle`, `worksFor`, `knowsAbout[6]`, **`sameAs[3+]`** (GitHub, X, LinkedIn, company) — the source inspiration omits `sameAs`; don't repeat that.

**Chapter copy budget:** hero 1 line + 2 kicker lines · thesis 3 words · body chapters 2–3 paragraphs ≤ 45 words each · readouts exactly 3 key/value pairs · testimonials 1 name + 1 role + 1 sentence · landing card 6 list rows + 1 rule + 1 CTA.

**HUD corners:** 4 short strings per chapter (9×4 = 36 strings). They are the cheapest way to make a page feel instrumented. Write them as *measurements*, not adjectives.

**Noscript:** one sentence naming you, your role, and your email.

---

## 7. Interaction & motion rules

### 7.1 Interaction list (nothing else)

Click/tap on the body → spawn a ping marker at the hit point. Click on a "reactor" (one designated spot on the surface) → hidden reward. Click a person's name → their city light brightens (`uLit[i]` eased at `dt*6`). `Index` button → full-screen list of chapters, click to `lenis.scrollTo(STOPS[i])`. `Esc` closes. Wordmark → scroll to 0.

### 7.2 Timing table

| Thing | Value |
|---|---|
| Chapter transition (scroll) | driven by scroll; internal smoothstep(0.1, 0.9) |
| Index jump | 2.2 s, easeOutQuart |
| Corner label swap | 260 ms crossfade |
| Loader mosaic | 2.6 s, 15 pixel steps `[96,72,56,44,34,26,20,15,11,8,6,4,3,2,1]`, eased `k^0.8` |
| Text reveal | opacity+14px translate, stagger `k*0.08` per part |
| Scribble draw | dashoffset 700–1000 ms |
| Card bars wipe | 900 ms, stagger 280 ms |
| Grain | `steps(6)` at 1 s, opacity .10, `mix-blend-mode: overlay` |

### 7.3 Two motion modes (fix the source's biggest a11y gap)

- **Full mode:** everything above.
- **Print mode** (`prefers-reduced-motion: reduce`): no Lenis (native scroll), keys snap (no interpolation of `cam/tgt/rot` beyond a 400 ms crossfade), no drift/sway/lean, no mosaic loader, no grain animation, no corona flicker, no spring (set `rot.x = target` directly), particles at 30%. Text still crossfades. **Acceptance:** content is fully readable while scrolling, and no element translates more than 20px.

### 7.4 Robustness (also missing upstream)

- `webglcontextlost` → `preventDefault()`, add `.no-gl`, show the noscript-style fallback block with real text.
- Adaptive quality: EMA of frame time; if `msAvg > 22` for 90 frames → DPR 1.75→1.25→1.0 and `uCell *= 1.15`; never go back up more than once per 10 s.
- Pause the loop when `document.hidden`.
- Cap `dt` at 0.1 s for motion but track real elapsed for the loader (never let a slow device stretch a fixed-duration intro by frame count).

---

## 8. Optional "trail" easter egg (only if you want the second layer)

Design goal: reward people who read source and headers. Keep it honest:

1. Console banner on boot (ASCII mark, 3 lines, no background colours).
2. `robots.txt` disallows `/vault/` with a one-line aside.
3. `/vault/` returns extra response headers (`X-Shield`, `Link: rel="help"`) and a page that says nothing.
4. `/.well-known/security.txt` (RFC 9116, real `Contact`, future `Expires`) carries the next step **base64-encoded in a comment**.
5. Reward = a static page that unlocks with a 12-char key.

**Do it right or not at all:** if the key is derivable from anything you publish (and it will be, if your tooling recomputes it), then say so in the README — "this is a scavenger hunt, not a secret". Put **nothing** private behind it (upstream's vault contains only an email that's already public). Encrypt with PBKDF2-SHA256 ≥ 300k + AES-256-GCM, decrypt in the browser, never store the plaintext in the repo.

---

## 9. Security & hosting headers (copy these, then verify live)

```
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self';
  img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self';
  base-uri 'none'; form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: accelerometer=(), camera=(), display-capture=(), geolocation=(),
  gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), usb=(), xr-spatial-tracking=()
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
Cross-Origin-Resource-Policy: same-origin
X-Frame-Options: DENY
```

Implications you must design around:
- **No inline scripts or styles** → set every dynamic style through the CSSOM (`el.style.x = …`), never `style=""` attributes, never `<style>` blocks.
- A `<script type="application/ld+json">` is a data block, not executed, so it is CSP-safe — keep it.
- `COEP: require-corp` means **zero third-party embeds**, ever (fonts, avatars, video, map). Everything self-hosted. That is a feature.
- Cache: HTML/CSS/JS `no-cache` + content-hash filenames; fonts `public, max-age=31536000, immutable`; images 7 days; `/.well-known/security.txt` 1 day with `CORP: cross-origin`.
- Methods: `GET`/`HEAD` only. On nginx enforce with a `map` + `if ($method_ok = 0) { return 405; }`; on Vercel accept that POST is not blockable and don't pretend otherwise.
- Enable **brotli** (`brotli on; brotli_types …`) — the source build ships gzip only and pays ~30% for it.
- TLS 1.2+ only, OCSP stapling on (verify it actually staples: `openssl s_client -status`).

---

## 10. Performance budget (hard numbers)

| Asset | Budget | How |
|---|---|---|
| HTML | ≤ 12 KB raw | no framework markup |
| CSS | ≤ 20 KB raw / ≤ 6 KB br | one stylesheet |
| App JS | ≤ 60 KB raw / ≤ 20 KB br | unminified is acceptable; keep it under 1,500 lines |
| three.js | **≤ 120 KB br** | tree-shaken custom build (you use ~30 classes) — not the 1.27 MB unminified module |
| Font | **≤ 45 KB br per subset** | `pyftsubset` to used glyphs + `wdth`/`wght` axes kept; latin + latin-ext only; `font-display: swap`; preload latin |
| First load total | **≤ 220 KB br** | measured, not estimated |
| LCP (mid-range Android, 4G) | ≤ 2.5 s | loader starts < 300 ms; scene ready < 1.8 s |
| Frame time desktop | ≤ 8 ms | DPR ≤ 1.75, MSAA 4× |
| Frame time mid Android | ≤ 22 ms | adaptive DPR kicks in |
| Layout thrash | 0 long tasks after load | no per-frame `textContent`/`background` writes unless changed |

Per-frame discipline: cache last values; write `bgEl.style.background` **only on chapter change** (not every frame); update crosshair text only when the rounded value changes; avoid `Math.hypot` in the 1,100-particle loop (use `sqrt(x*x+y*y+z*z)`); never allocate in the loop.

---

## 11. SEO / accessibility acceptance criteria

**SEO**
- Exactly one `<h1>` containing the name + role.
- All chapter copy present in raw HTML (verify with `curl | grep`, not DevTools).
- `canonical`, `og:*`, twitter card, `Person` JSON-LD with `sameAs`.
- `sitemap.xml` with `<lastmod>`; `robots.txt` with sitemap line; `favicon.svg` **and** `favicon.ico`; designed `404.html`.
- Off-chapters must use `visibility: hidden` (not `display: none`) so text stays in the DOM and crawlable.

**Accessibility (test with keyboard + screen reader + axe)**
- Landmarks: `<header>`, `<main>`, `<footer>` — and `<main>` must contain the chapters (do not ship an empty `aria-hidden` main).
- Skip link `Skip to content`.
- Index overlay: `role="dialog" aria-modal="true"`, focus moves in on open, `Tab` trapped, `Esc` closes, focus restored to the trigger.
- `aria-live="polite"` only where it earns its keep (one region, not the per-chapter label — announce chapter changes on demand instead).
- Contrast: `--paper` on `--ink` ≥ 12:1, `--paper-2` ≥ 4.6:1, signal colour on ink ≥ 3:1 for non-text only.
- Every interactive element reachable by `Tab` with a visible `:focus-visible` (1px signal outline, 3px offset).
- Keyboard: arrows/PageDown/Home/End scroll normally; chapter jump list is keyboard operable.
- Reduced-motion mode satisfies 7.3.
- `axe-core` = 0 violations; Lighthouse a11y ≥ 95.

---

## 12. Step-by-step build plan (phases → tasks)

Each task is 2–5 minutes of focused work. Commit after each.

### Phase 0 — Decide (before code)
- **T0.1** Fill the metaphor sheet (§1.1) for your subject. Write the 9 chapter names.
- **T0.2** Write all copy in `content.js` (chapters, corners, meta, readouts, testimonials). Verify word count ≤ 700.
- **T0.3** Pick signal colour; generate 9 `top/bottom` gradient pairs; paste into the keys table.
- **T0.4** Commit `docs/brief.md` containing §1 + §2 + the copy. **Verify:** every chapter has a body part, a job, and finished copy.

### Phase 1 — Shell
- **T1.1** `git init`, `.gitignore` (`node_modules/`, `.DS_Store`, `*.log`, `tools/*.private.*`), `.gitattributes` (`* text=auto eol=lf`, images/fonts binary).
- **T1.2** Create `index.html` skeleton: head meta block, `<svg class="defs"><defs id="erodeDefs"></defs></svg>`, `#bg`, `#behind` (wordmark + depth-of-field type), `<canvas id="gl" aria-hidden="true">`, `#chapters` with 9 `<section class="ch" data-ch="N">`, `#pins`, `<header class="hud">`, `#grain`, `#index`, `#loader`, `<main id="track">`, `<noscript>`. **Verify:** page renders unstyled text, `curl | grep -c '<section'` = 9.
- **T1.3** `style.css` tokens + reset + stacking order (`#bg:0, #behind:1, #gl:2, #chapters:3, #pins:4, .hud:6, #grain:7, #index:8, #loader:9`) + `#track { height: 1180vh }`. **Verify:** you can scroll 11.8 screens of empty track.
- **T1.4** Vendor three.js + Lenis into `vendor/` with their license files; record versions in `README.md`. **Verify:** `grep REVISION vendor/three.module.js`.
- **T1.5** `tools/serve.mjs`: 60-line static server, prod headers, 405 for non-GET/HEAD, 404 for `tools/|deploy/|docs/|*.md|dotfiles`, an `/u/k.js` stub, `no-store`. **Verify:** `npm run dev` → page loads, `/tools/serve.mjs` 404s, `curl -X POST` 405s.
- **T1.6** Commit: `feat: static shell with production headers locally`.

### Phase 2 — First frame on screen
- **T2.1** `main.js`: import three, `THREE.ColorManagement.enabled = false` (you want your hexes to print exactly), renderer with `antialias:false, alpha:true`, try/catch → `.no-gl` fallback, DPR `min(dpr, 1.75)`.
- **T2.2** Camera `PerspectiveCamera(30, aspect, 0.05, 300)`; RGBA `WebGLRenderTarget` with `samples: 4`; resize function that sets size/DPR/aspect/target size and re-derives keys.
- **T2.3** Render loop with `dt` clamp; render scene → target → post scene. **Verify:** a flat ink quad fills the viewport, 60 fps.
- **T2.4** Post pass shader (mosaic + CA + grain uniforms, all neutral). **Verify:** toggling `uPixel` to 40 visibly mosaics.
- **T2.5** Bake the terrain target (§5.2) at boot; draw a debug quad of it. **Verify:** continents are visible, seam-free across x.
- **T2.6** Add the body sphere with the body shader + `plate()`. **Verify:** a halftone sphere with land, coast, rim, graticule on screen; screenshot committed to `docs/`.

### Phase 3 — The path
- **T3.1** Write `DEF`, `NAMES`, `STOPS`, `buildKeys()` with placeholder camera numbers (one per chapter). **Verify:** `__kw.keys` prints 10 keys in debug mode.
- **T3.2** `sample(p)` interpolation into `S`; wire `S.cam/tgt` to the camera. **Verify:** scrolling moves the camera smoothly through 9 positions.
- **T3.3** Background gradient from `S.top/S.bot`, written **only when values change**. **Verify:** chapters have distinct atmospheres; DevTools shows ≤ 10 style writes over a full scroll.
- **T3.4** `STEP/ROT0/faceLon/latLon` helpers; compute `CRATER`, `CITIES`; drive `world.rotation.y` from `scrollRot`. **Verify:** the crater sits on the visible face during chapter 2; the same for lights in chapter 7.
- **T3.5** Add spring + drift + sway + lean (§4.4). **Verify:** scrolling fast leans the body, releasing settles it; idle drift never exceeds 0.8 step.
- **T3.6** Lenis: none while loading, `raf` inside the loop, `scrollTo` for jumps, native fallback when reduced motion. **Verify:** trackpad and touch both feel damped; `#` anchors don't fight it.

### Phase 4 — Chapters (art)
- **T4.1** Shield: icosahedron wireframe + points, opacity from `S.shield`, slow y-spin.
- **T4.2** Attack streams: 1,100 dynamic line segments, spawn/advance/respawn, `fade` from x-position, 5-colour palette; nodes on impact with 5% chance flag / 30% spark.
- **T4.3** Cutaway: `discard` wedge, two caps, strata shader, core pulse. **Verify:** chapter 4 shows exactly one wedge, both faces capped, no z-fighting (offset caps 0.001 inward).
- **T4.4** Orbit + price-trace ring + satellite (body shader with `uLand=0, uScale=3`) + gimbals.
- **T4.5** Sun plane: corona, disc, optional egg state (`uCrack`, `uEgg`), `quaternion.copy(camera.quaternion)`.
- **T4.6** Night side: 3 city lights with `core/glow/sprawl` term from `acos(dot())`, multiplied by `1 - smoothstep(0.05,0.6,diffuse)` so lights only appear where it is dark; hover brightens via `uLit`.
- **T4.7** Dust layer. **Verify (checkpoint):** a screen recording of all 9 chapters looks like one continuous place; commit the GIF to `docs/`.

### Phase 5 — Type, DOM, instruments
- **T5.1** Display type + `makeErode()` (§5.5) with quantization + visibility gate; apply to wordmark, DOF layers, each chapter `h2`.
- **T5.2** Chapter reveal: per-part opacity/translate stagger from `vis(i)`. **Verify:** no part ever shows at scroll progress 0 outside chapter 0.
- **T5.3** Pins: DOM divs projected from 3D each frame with a facing test (`dot(surfaceNormal, viewDir)`), 150–340px dotted leads (35% on mobile), `aria-hidden` on the container.
- **T5.4** HUD: 4 corners from `CORNERS[ch]` with 260ms swap, chapter index, scroll hint, wordmark→top.
- **T5.5** Index overlay as a **real dialog**: build list from `NAMES`, `aria-modal`, focus trap, `Esc`, restore focus, `lenis.stop()/start()`.
- **T5.6** Crosshair + lat/lon chip (fine pointers only); drop it entirely on coarse pointers.
- **T5.7** Loader: mosaic + counter + wordmark; `body.loading { overflow: hidden }`; start Lenis on completion. **Verify:** cold load shows the mosaic resolving, then the hero reveals with the eroded wordmark.
- **T5.8** Grain: 220×220 canvas noise → data URL → tiled background, `steps(6)` animation, `mix-blend-mode: overlay`.

### Phase 6 — Motion, interaction, robustness
- **T6.1** Pointer: drag-to-spin with decay, ping on click.
- **T6.2** Reactor click → reward state (grow a marker, print a key to console, set a `localStorage` flag that adds a "clearance" chip in the HUD).
- **T6.3** Person hover → `uLit` ease.
- **T6.4** Print mode (§7.3) behind one `REDUCE` constant, applied to every animation path. **Verify:** with reduced motion forced, the page never translates type more than 20px and is fully readable.
- **T6.5** Context-loss + adaptive quality + `document.hidden` pause. **Verify:** force context loss in DevTools → fallback text appears, page still usable.
- **T6.6** Debug mode: `#debug` on localhost exposes `window.__kw = { ms, S, p, keys, go(q) }`. **Verify:** `__kw.go(0.445)` lands exactly on the cutaway chapter.

### Phase 7 — Optional trail (skip for v1 if time-boxed)
- **T7.1** Console banner. **T7.2** `robots.txt` aside. **T7.3** `/vault/` page + extra headers. **T7.4** `security.txt` generator with a base64 aside. **T7.5** Key derived from the reactor's coordinates, printed in console. **T7.6** Vault page decrypts PBKDF2→AES-GCM payload; store the ciphertext only; add "this is a hunt, not a secret" to the README.

### Phase 8 — Weight (do this before QA)
- **T8.1** Subset fonts: `pyftsubset archivo.ttf --flavor=woff2 --unicodes=… --layout-features='kern,liga' --variations='wdth,wght'`. **Verify:** `ls -l fonts/` ≤ 45 KB per subset.
- **T8.2** Custom three build: create a `vendor/three.src.js` that re-exports only the ~30 classes you import (`WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, ShaderMaterial, Mesh, BufferGeometry, BufferAttribute, Group, Points, Line, LineSegments, LineBasicMaterial, LineDashedMaterial, PointsMaterial, PlaneGeometry, SphereGeometry, CircleGeometry, IcosahedronGeometry, WireframeGeometry, WebGLRenderTarget, Color, Vector2/3, Raycaster, Sphere, MathUtils, constants…`), bundle with `esbuild --minify --format=esm`. **Verify:** network panel shows ≤ 120 KB br for the 3D library and the page still renders identically.
- **T8.3** Content-hash asset names (`main.9f3c1a.js`) via a 20-line `tools/version.mjs` that rewrites the two `<script>/<link>` tags — replaces manual `?v=` bumps.
- **T8.4** Brotli on the host (nginx `brotli on`; Vercel does it automatically). **Verify:** `curl -H 'Accept-Encoding: br' -o /dev/null -w '%{size_download}'` < gzip size.
- **T8.5** Record the real first-load total in `README.md`. **Verify:** ≤ 220 KB br.

### Phase 9 — SEO / a11y pass
- **T9.1** `<h1>` with name + role; wrap chapters in `<main>`; add `<footer>`; skip link. **T9.2** `Person` JSON-LD with `sameAs`; verify with the Rich Results test.
- **T9.3** `sitemap.xml` (+lastmod), `robots.txt`, `favicon.svg`, `favicon.ico`, `apple-touch-icon.png` 180×180, `og.jpg` 1200×630, `site.webmanifest`.
- **T9.4** `404.html` in the same language + `error_page 404 /404.html` (nginx) / `vercel.json` clean-url fallback.
- **T9.5** Run `axe-core` via DevTools; fix to 0 violations. Run Lighthouse mobile: perf ≥ 85, a11y ≥ 95, best-practices 100, SEO 100. Record scores in `README.md`.

### Phase 10 — Deploy & verify live
- **T10.1** Deploy (see §13). **T10.2** Assert headers:
  `curl -sSI https://site/ | grep -Ei 'content-security-policy|strict-transport|cross-origin'` → all present.
- **T10.3** Assert hardening: `POST /` → 405; `/.git/config` → 404; `/tools/` → 404; `https://www.` → 301 apex; TLS 1.0/1.1 rejected; `crossOriginIsolated === true` in console.
- **T10.4** Diff live bytes against the checkout: `md5sum index.html` vs `curl … | md5sum` → identical.
- **T10.5** Real-device matrix: iPhone Safari (most fragile), mid-range Android Chrome, desktop Chrome/Firefox/Safari, 320px width, 200% zoom, reduced motion, JS disabled (noscript text), slow 4G throttle. Screenshot each into `docs/qa/`.
- **T10.6** Analytics sanity: visit as a human → chapter views appear in Umami; visit headless → none (bot filter).

### Phase 11 — Handover
- **T11.1** `README.md`: what it is, the metaphor table, how to run (`npm run dev`), how to add a chapter (3 steps: copy → `NAMES`/`STOPS` → keyframe), how to change a colour, deploy notes, measured budget, license (yours) + vendored licenses table.
- **T11.2** `LICENSE` + third-party notices. **T11.3** `docs/` screenshots from real devices. **T11.4** Tag `v1.0.0`.

---

## 13. Deploy options

**Vercel (fastest, matches your stack)**
```
vercel.json:
{
  "cleanUrls": true,
  "headers": [{ "source": "/(.*)", "headers": [ {CSP…}, {HSTS…}, {…} ] },
              { "source": "/fonts/(.*)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }] },
              { "source": "/(.*).(js|css)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=0, must-revalidate" }] }],
  "redirects": [{ "source": "/index.html", "destination": "/", "permanent": true }]
}
```
Caveat: Vercel adds its own edge behaviour; `COEP/COOP` work, but you cannot enforce GET-only. Brotli is automatic.

**nginx on a VPS (full control, headers exactly as written)**
Separate `security-headers.conf` snippet included in **every** `location` (nginx does not inherit `add_header` once a location declares its own), `map` for method allowlist, `location = /` with `try_files /index.html`, `location ^~ /vault/`, `location = /.well-known/security.txt`, per-extension cache rules, `error_page 404 /404.html`, `gzip` + `brotli`, `ssl_protocols TLSv1.2 TLSv1.3`, `ssl_stapling on`.

**Netlify:** `_headers` file with the same block per path.

**Cache-busting:** content-hashed filenames (T8.3), HTML `no-cache`, everything else immutable.

---

## 14. Verification commands (copy-paste)

```bash
# structure
grep -c '<section class="ch"' index.html                    # expect: 9
grep -o '<h1[^>]*>' index.html                              # expect exactly 1
# content is crawlable without JS
curl -s https://SITE/ | grep -c 'class="copy"'              # expect: body paragraphs present
# headers
curl -sSI https://SITE/ | grep -Ei 'content-security|strict-transport|cross-origin|permissions-policy'
curl -sS -o /dev/null -w '%{http_code}\n' -X POST https://SITE/          # 405
curl -sS -o /dev/null -w '%{http_code}\n' https://SITE/.git/config       # 404
curl -sS -o /dev/null -w '%{http_code}\n' https://SITE/tools/serve.mjs   # 404
# weight
for f in index.html style.css main.js vendor/three.module.js fonts/archivo-latin.woff2; do
  printf "%-28s gzip=%s br=%s\n" $f \
   $(curl -sS -H 'Accept-Encoding: gzip' -o /dev/null -w '%{size_download}' https://SITE/$f) \
   $(curl -sS -H 'Accept-Encoding: br'   -o /dev/null -w '%{size_download}' https://SITE/$f)
done
# deploy parity
md5sum index.html; curl -sS https://SITE/ | md5sum
# tls
for v in tls1 tls1_1 tls1_2 tls1_3; do printf '%s ' $v;
  echo | openssl s_client -connect SITE:443 -$v 2>/dev/null | grep -q 'New, TLS' && echo ok || echo rejected; done
echo | openssl s_client -connect SITE:443 -status 2>/dev/null | grep -i ocsp
```

---

## 15. Files that will exist

```
index.html                 chapters, HUD, loader, index dialog, meta, JSON-LD
style.css                  tokens, four type sizes, layout, motifs
main.js                    shaders, scene, keys, scroll, pointer, DOM projection, analytics
content.js                 all copy as data (chapters, corners, readouts, meta strings)
vendor/three.module.js     pinned + custom-built
vendor/lenis.min.js        pinned
vendor/licenses/*.txt
fonts/archivo-latin.woff2  fonts/archivo-latin-ext.woff2  fonts/OFL.txt
404.html
robots.txt  sitemap.xml  site.webmanifest  favicon.svg  favicon.ico  apple-touch-icon.png  og.jpg
tools/serve.mjs            dev server with prod headers
tools/version.mjs          content-hash rewrite
tools/build-three.mjs       custom three build
deploy/nginx/site.conf  deploy/nginx/security-headers.conf     (or vercel.json / _headers)
docs/                      brief.md, screenshots, qa/
README.md  LICENSE
```

---

## 16. Risks & trade-offs

1. **Scroll-jacking vs accessibility.** Lenis + 11.8 screens of track is a real cost. Mitigation: keyboard and native-scroll fallback, real reduced-motion mode, chapter jump list always reachable. If you ever need to serve an audience that must read the content (recruiters on locked-down corporate browsers), ship a `/text` route with the same copy.
2. **SVG erosion filters are the #1 jank source** on 196px display type (Safari especially). Mitigation: quantize, gate visibility, cap display size at `min(10.2vw, 196px)`, and be ready to swap to a pre-rendered noise-mask PNG sequence.
3. **GPU variance.** MSAA 4× on an RGBA target is fine on desktop, expensive on mid Android. Mitigation: adaptive DPR (§7.4); test on a real cheap Android, not just DevTools throttle.
4. **"No build step" stops being true** the moment you tree-shake three, subset fonts and hash filenames. That's fine — those three scripts are 60 lines total — but own it in the README instead of claiming zero tooling.
5. **The metaphor is the whole product.** If the parts don't map to something true about you, this becomes a template with a spinning ball. Spend the first day on §1, not on shaders.
6. **Originality/legal.** The source repo is *all rights reserved*: do not copy its code, shaders, CSS, copy, images or wordmark. Techniques (screen-space halftone, GPU texture bake, keyframe cameras, damped springs, SVG erosion) are standard and free to implement; write your own values, palette, copy and art. Keep `three.js`/`Lenis` MIT notices and the font's OFL.
7. **Don't publish redacted configs.** The source inspiration ships a compose file with `***` for the DB password and an nginx allowlist pointing at a documentation IP — proof that its published deploy configs are not the live ones. If you publish configs, publish working ones with secrets via env.

---

## 17. Time budget (solo, focused)

| Phase | Effort |
|---|---|
| 0 Decide + write copy | 0.5 day |
| 1–2 Shell + first frame | 1 day |
| 3 The path | 1 day |
| 4 Chapter art | 2 days |
| 5 Type / DOM / instruments | 1.5 days |
| 6 Motion + robustness | 1 day |
| 7 Trail (optional) | 0.5 day |
| 8 Weight / build scripts | 0.5 day |
| 9 SEO + a11y | 0.5 day |
| 10 Deploy + device QA | 0.5 day |
| 11 Handover | 0.25 day |
| **Total** | **~9 working days** (6 if you cut the trail, the sun interaction and the cutaway) |

---

## 18. Definition of done

- [ ] 9 chapters, one body, one camera path, no scene swaps.
- [ ] Halftone on every lit surface at print angles; zero glow/glass/blur.
- [ ] All copy in raw HTML; one `<h1>`; `<main>` contains content; axe = 0; Lighthouse a11y ≥ 95.
- [ ] Real reduced-motion mode; keyboard-only run-through passes; index is a proper dialog.
- [ ] First load ≤ 220 KB br; frame time ≤ 8 ms desktop / ≤ 22 ms mid Android; adaptive quality verified.
- [ ] Live headers verified by curl; GET-only; www→apex; TLS 1.2+; OCSP stapling real.
- [ ] Live bytes == repo bytes; `og.jpg` renders correctly in a Slack/X/WhatsApp preview.
- [ ] Deployed to a real device matrix with screenshots in `docs/qa/`.
- [ ] README explains how to add a chapter in ≤ 3 steps.
