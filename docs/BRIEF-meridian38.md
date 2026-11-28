# MERIDIAN—38 · Concept Brief (same approach, entirely different subject)

> Companion to `2026-11-28_180915-one-body-scroll-world-landing.md`. **Identical architecture, scroll system, keyframe camera and interaction model. Everything that a reader perceives is new:** subject, metaphor, palette, typeface pairing, rendering medium, art direction, copy, and interaction rewards. Use the original plan for engineering steps; use this brief for every art/content decision.

---

## 1. What changes, and what stays

**Stays mechanically identical**
One 3D body · one camera path · even chapter rhythm (`STEP`) with features placed at the coordinates the rhythm lands them · `DEF`/`STOPS`/`KEYS` keyframe system · damped spring + idle drift + lean · Lenis · one post pass (registration offset + grain + loader) · DOM chapters projected over canvas · pins projected from 3D · index dialog · self-hosted fonts, no third-party requests · same CSP/header posture · same perf budget.

**Changes completely**

| Element | Original (reference repo) | This concept |
|---|---|---|
| Subject | A person's life as a planet | A single mechanical watch, as a product page |
| Body | Halftone planet, crust/core/cities | A watch calibre: dial, wheels, barrel, balance |
| Rendering medium | Halftone dot screens | **Intaglio engraving line screens + guilloché** |
| Ground | Dark red-black, glowing | **Ivory paper, printed** (one inverted "negative plate" chapter) |
| Palette | cream / ink / signal red | ivory / blueprint navy / brass / blued steel / lume |
| Type | Archivo variable, narrow cut | **Fraunces** (optical-size serif) + **IBM Plex Mono** |
| Type decay | Noise erosion | **Ink-pressure displacement / dissolve into line screen** |
| Threat | Hacker attack streams | **Water pressure at 100 m** converging on the case |
| Orbit | Moon + price trace | **Balance wheel + hairspring + timing tape** |
| Light | Halftone sun | **Sapphire dome refracting a line-screen sunburst** |
| Night | City lights | **Lume plots on a midnight dial (palette inverts)** |
| Reward | Crater → clearance key → vault | **Caseback serial → bench notes / blueprint sheet** |

---

## 2. Subject & one-sentence pitch

**MERIDIAN—38** — a first-series, hand-wound mechanical watch, 200 numbered pieces, presented as a printed engineering plate rather than a product photo shoot.

> *"A hand-wound mechanical watch, drawn in line and printed in ink. 38 mm, 42-hour reserve, 200 numbered pieces."*

Why this subject works with the approach: a watch is *already* a single body of interdependent parts where every component has a physical job, the parts are legible at a glance, and "cutaway" is a native horological form. The metaphor is honest — no invented meaning, just sections of one object.

---

## 3. The nine beats (plot)

| # | Chapter | Body part | Job | What it says |
|---|---|---|---|---|
| 0 | **Arrival** | the whole calibre, seen from above | it exists | the product, one line, no adjectives |
| 1 | **Premise** | the same body, further away | it holds together | `MEASURED, NOT MANUFACTURED.` |
| 2 | **I. Dial** | dial + indices | you read the time off it | legibility as a design constraint |
| 3 | **II. Case** | case, crown, gasket | it keeps water out | the promise that protects the argument |
| 4 | **III. Calibre** | barrel, train, cutaway | stores and releases power | the mechanism, in section |
| 5 | **IV. Escapement** | balance wheel + hairspring | regulates the rate | the part that decides whether any of it is true |
| 6 | **V. Crystal** | box sapphire dome | passes light, bends nothing | finish as discipline |
| 7 | **VI. Lume** | indices at night | still readable at 03:00 | the plate goes negative |
| 8 | **Specification** | the whole movement, assembled | — | printed spec card + reservation CTA |

Camera path: overhead → pull back → tilt to the dial at 3/4 → rise over the case flank → *into* the movement through the cut wedge → swing around the balance → drift up through the crystal → hold on a midnight dial → return to the top view for the spec card.

---

## 4. Colour system

```css
:root{
  /* ground */
  --paper:  #EDE6D6;   /* ivory stock — the printed ground */
  --paper-2:#E2DAC7;   /* second impression / panel fill */
  /* ink */
  --ink:    #131A2B;   /* blueprint navy — all line work and type */
  --ink-2:  rgba(19,26,43,.62);
  --ink-3:  rgba(19,26,43,.28);   /* rules, leaders, dimension lines */
  /* signal (max 4% of a viewport) */
  --brass:  #A8712C;   /* jewels, hands, one rule, CTA hover */
  --steel:  #5B7C99;   /* technical dimension ink; springs, screws */
  /* night chapter only */
  --night:  #0E1626;
  --lume:   #B9F2C4;
}
```

Per-chapter background (radial gradient, keyframed `[r,g,b]` top/bottom):

| Chapter | top | bottom | note |
|---|---|---|---|
| 0 Arrival | 237,230,214 | 214,205,186 | ivory, warm |
| 1 Premise | 228,222,208 | 200,196,184 | cool paper |
| 2 Dial | 237,230,214 | 219,211,193 | clean |
| 3 Case | 226,224,220 | 196,201,206 | faint steel cast |
| 4 Calibre | 240,228,204 | 214,196,166 | parchment, brass bounce |
| 5 Escapement | 232,228,216 | 202,200,192 | neutral |
| 6 Crystal | 242,238,228 | 212,214,214 | brightest plate |
| 7 Lume | 14,22,38 | 6,10,18 | **negative plate** |
| 8 Specification | 237,230,214 | 214,205,186 | same as 0 |

Rule: the field is *light* for seven chapters and dark for one. That single inversion is the drama — do not add a second dark chapter.

---

## 5. Typography

**Two families, no third.**

- **Display — Fraunces** (variable: `opsz` 9–144, `wght` 100–900, `SOFT`, `WONK`). Used at `opsz 144`, `wght 500`, `SOFT 0`, `WONK 1` for display; `opsz 14`, `wght 400` for long copy. Its high-contrast didone-ish strokes read as engraving.
- **Labels + data — IBM Plex Mono** (`wght 400/600`). Every measurement, label, dimension, spec row, HUD corner and button.

**Four sizes only**

```css
--t-label:  10.5px;                       /* Mono 600, uppercase, ls .08em */
--t-body:   clamp(15px, 1.05vw, 17px);    /* Fraunces 400 opsz 14, lh 1.5 */
--t-name:   clamp(22px, 1.9vw, 30px);     /* Mono 600 uppercase  — product codes */
--t-display:clamp(62px, 9.6vw, 188px);    /* Fraunces 500 opsz 144, lh .86, ls -.015em */
```

- Display type is **mixed case with a serif face**, sentence-set, not uppercase slabs — the single biggest visual break from the reference. Only chapter numbers (`I.` … `VI.`) and the wordmark are uppercase.
- Numerals are always `font-variant-numeric: tabular-nums` (mono already is), because this page is full of numbers that must align.
- Wordmark: `MERIDIAN — 38`, where the em dash is a **live balance wheel** (the "dot is the world" idea, retargeted).

---

## 6. Graphic language (replaces halftone)

1. **Line screens instead of dots.** Tone → engraved lines at print angles: 45° for the main plate, 15° for the brass plate, 75° for highlights. Above ~65% tone, add a second hatching layer at 90° to the first (cross-hatch) — that is how intaglio builds shadow, and it reads instantly as "engraving" rather than "retro halftone".

```glsl
// engraved line screen, resolution independent
float lineScreen(vec2 px, float tone, float angle, float freq){
  float s = sin(angle), c = cos(angle);
  float u = (c*px.x - s*px.y) * freq / uCell;
  float w = 0.18 + 0.62 * clamp(tone, 0.0, 1.0);      // ink weight follows tone
  float d = abs(fract(u) - 0.5);
  float aa = max(fwidth(u) * 0.8, 0.02);
  return 1.0 - smoothstep(w*0.5 - aa, w*0.5 + aa, d);
}
float engrave(vec2 px, float tone){
  float a = lineScreen(px, tone, 0.7854, 1.0);        // 45° main
  float b = lineScreen(px, tone, 0.2618, 1.0);        // 15° brass
  float x = lineScreen(px, tone*0.9, 2.3562, 2.0);    // 135° cross-hatch, shadow only
  return mix(a, max(a, x), smoothstep(0.65, 0.95, tone));
}
```

2. **Guilloché.** Procedural concentric/spirograph pattern for the dial centre and the caseback: `r = length(uv)`, `θ = atan2`, draw `sin(r*k + sin(θ*n)*m)` as filled grooves — the reference's "halftone everywhere" becomes "engraved pattern everywhere".
3. **Section hatching.** The cutaway caps are hatched at 45° (the engineering convention), not banded strata. Interior parts (barrel, train wheels) drawn as line circles with jewel dots in `--brass`.
4. **Technical annotation layer.** Dimension arrows with witness lines, tolerance callouts (`Ø 38.0 ±0.05`), a printed 10 cm scale bar, a plate number (`PLATE II / VI`), and leader lines with a 1px dotted rule — all in `--ink-2`, all 10.5px mono.
5. **Registration marks.** Four small crosshair crosses at the corners of the spec card, plus 1px trim marks, so the card reads as a printed sheet.
6. **Paper grain.** Same trick (noise canvas → tiled background, `steps(6)`), at `opacity .07`, `mix-blend-mode: multiply` — on a light ground, multiply gives ink-on-stock instead of screen-blend glow.
7. **Type decay becomes ink pressure**, not erosion: an SVG `feTurbulence` + `feDisplacementMap` pair whose scale ramps with the chapter transition, so glyphs *swell and break like over-inked type*, and beyond 0.7 they dissolve into a line screen (swap the element for the same word rendered as hatched lines via a masked duplicate). Different graphic, same principle: type is destroyed by the printing medium, never faded by opacity.
8. **Negative plate chapter.** Chapter 7 inverts the whole system: `--paper` becomes `--night`, `--ink` becomes `--lume`-tinted cream, and the line screens switch from ink-on-paper to paper-on-ink. Implement as a single `uInvert` uniform + CSS class, keyframed.

---

## 7. Scene inventory (procedural, no assets)

| Element | Geometry | Notes |
|---|---|---|
| Main plate / bridges | 2 `CylinderGeometry` slabs + boolean-illusion via shader masking | Engraved Côtes de Genève stripes in the fragment shader |
| Dial | `CircleGeometry(1, 128)` with 12 index quads | Indices are separate thin boxes so they can catch light |
| Hands | 2 thin tapered boxes, `rotation.z` driven by real time | Hour/minute sweep from actual local time; seconds sweeps at 8 Hz (28,800 vph) |
| Case | `TorusGeometry` + `CylinderGeometry` shell, `uShell` opacity | The "shield" layer; pressure particles converge on it |
| Barrel + mainspring | spiral `Line` (procedural) + cylinder | Spring coil count = power-reserve visual |
| Train wheels | 4 `CylinderGeometry` + procedural teeth in shader | Rotate at real gear ratios so the train is honest |
| Balance wheel | `TorusGeometry` + 3 spokes `BoxGeometry` | Oscillates ±270° at 4 Hz; the "satellite" |
| Hairspring | procedural spiral `Line`, `LineDashedMaterial` | Breathes with the balance — this is the money shot |
| Timing tape | `Line` in a strip | Beats plotted over 60 s; the "price trace" replacement |
| Crystal | `SphereGeometry` cap (box dome) with refraction-ish offset | Only place `--steel` appears as a fill |
| Pressure particles | 900 line segments | Converge inward, die on the case; brass/steel palette |
| Lume plots | 12 + 2 emissive dots | `--lume`, only visible in chapter 7 |
| Bench dust | 500 points | Parallax layer; on a light ground use tiny ink specks, not stars |

Cutaway: the wedge `discard` is reused exactly — but on the calibre, revealing the barrel and train, capped with the hatched section planes.

---

## 8. Copy (final, use as-is or tune)

**Meta** — title `MERIDIAN—38 · Calibre M-38`; description `A hand-wound mechanical watch drawn in line and printed in ink. 38 mm, 42-hour reserve, 200 numbered pieces.`

**0 Arrival**
kicker: `FIRST SERIES / 200 NUMBERED` · `HAND-WOUND · 38.0 MM`
hero line: `Meridian 38. A hand-wound mechanical watch, drawn in line and printed in ink.`

**1 Premise** — `MEASURED, NOT MANUFACTURED.`

**2 I. Dial**
`The dial is a reading surface, not a picture. Every index is engraved to 0.02 mm and filled with matte ink; at arm's length the numbers disappear and only the positions remain.`
`No date window, no logo stack, no texture for texture's sake. Two hands, twelve indices, one line of type.`

**3 II. Case**
`If the movement is the argument, the case is the promise. 316L steel, 38.0 mm across, 10.4 mm thick, rated to 100 m.`
`A screw-down crown, a sapphire back, and a gasket that costs more than it looks. Everything here exists to keep something else alive.`

**4 III. Calibre**
`Calibre M-38, hand-wound, 42 hours from a single barrel. 148 parts, 21 jewels, 3.8 mm tall.`
`Open it and it is only a spring and a set of gears. That is the whole trick: stored energy, released at a rate you can set.`
readout: `Barrel 1` · `Reserve 42 h` · `Height 3.8 mm`

**5 IV. Escapement**
`28,800 beats per hour. Eight a second, 691,200 a day, and the rate is only ever as good as the last adjustment.`
`On the timing machine it holds −1/+3 seconds a day. That number is printed on the certificate. If it drifts, we regulate the watch, we do not retype the certificate.`
readout: `Beat 28,800` · `Rate −1/+3` · `Amplitude 285°`

**6 V. Crystal**
`Box-domed sapphire, antireflective on the underside only. It should bend light without bending the dial.`
`The dome is 1.4 mm at its crest. From the side it is the first thing you notice; from above it should not exist.`

**7 VI. Lume**
`At 21:00 the dial changes job. Super-LumiNova BGW9 on the indices and hands, applied by hand in three passes.`
`Readability is a standard, not a mood: you should be able to tell the time at three in the morning without your glasses.`
readout: `Lume BGW9` · `Standard ISO 3157` · `Readable 03:00`

**8 Specification** (printed card)
`Movement — M-38, hand-wound · Frequency — 28,800 vph · Reserve — 42 h · Case — 316L, 38.0 mm · Water resistance — 100 m · Crystal — box sapphire · Strap — shell cordovan, 20/16 · Production — 200, numbered · Price — on request`
rule: `Every copy is regulated by hand before it leaves.`
CTA: `Reserve a fitting →`
foot: `EST. 2026 · FIRST SERIES · © MERIDIAN`

**HUD corners** (measurements, never adjectives)
```
0 ['Hand-wound','No. 001–200','Swiss lever','First series']
2 ['Dial / engraved','Indices / 12','Tolerance / 0.02 mm','Ink / matte']
3 ['Case / 316L','Ø 38.0 mm','Rated / 100 m','Gasket / double']
4 ['Calibre M-38','Parts / 148','Jewels / 21','Height / 3.8 mm']
5 ['Escapement / lever','Beat / 28,800 vph','Rate / −1 +3 s/d','Amplitude / 285°']
6 ['Crystal / box sapphire','AR / underside','Dome / 1.4 mm','Distortion / nil']
7 ['Lume / BGW9','Coats / 3','Readable / 03:00','Standard / ISO 3157']
8 ['Numbered / 200','Regulated / by hand','Warranty / 5 years','Service / 7 years']
```

**Easter egg (equivalent of the reference's vault)** — rotate to the caseback in chapter II and the serial is engraved there; entering the serial on `/certificate/` prints the bench notes (the assembler's sheet: dates, amplitude readings, who regulated it). Publish the fact that it is a scavenger hunt, not a secret; put nothing private behind it.

---

## 9. Interaction list (same model, new rewards)

- Drag → the movement spins on the plate (same damped user-spin, same return to path).
- Click anywhere on metal → a caliper measurement ping: two witness lines + a dimension label in mono ("Ø 12.4") that fades in 2.4 s.
- Hover a spec row → the corresponding part highlights (emissive line weight + brass jewel dot).
- Chapter V: click the crystal → light flares *in line screen* (not bloom) and a "PLATE V" stamp prints in.
- Chapter VI → VII: the plate inverts as you scroll; the lume plots come up with a 400 ms stagger.
- `Index` → chapter list as a printed table of contents with dot leaders, in a proper dialog.
- Keyboard: `PageUp/PageDown`, `Home/End`; everything reachable, focus visible in brass.

---

## 10. Motion numbers (identical system, new feel)

| Parameter | Value | Why different from reference |
|---|---|---|
| Track height | `1180vh` (9 chapters) | same rhythm |
| Rotation per chapter `STEP` | `1.2 rad` (~69°) | a watch is turned, not orbited — smaller step reads as inspection |
| Spring `k` / damping ratio | `38` / `0.86` | heavier, less bounce: precision instrument, not a planet |
| Idle drift cap | `0.55 · STEP` | subtle; the piece sits still and hums |
| Sway amplitude | `0.06` | near-still |
| Lean clamp | `±0.12 rad` | restrained |
| Registration offset `uCA` | `0.0016` base, cap `0.0035` | print misregistration, not chromatic aberration |
| Line frequency `uCell` | `3.0 · DPR` desktop, `2.4 · DPR` narrow | finer than a dot screen |
| Loader | ink-bleed: line weight ramps `6px → 0.5px` over 2.0 s, 12 steps | not a mosaic |
| Text reveal | 1px → 0 displacement + 8px rise, 420 ms, stagger 60 ms | quieter than 14px/280 ms |
| Chapter crossfade | 320 ms | faster, catalogue-like |
| Grain | `opacity .07`, `multiply`, `steps(4)` at 1.2 s | paper, not film |
| Reduced-motion "print mode" | identical rules: snap keys, no drift/lean/sway, no loader ramp, no lume stagger; ≤ 20px total type movement | same a11y contract |

---

## 11. Risks specific to this concept

1. **Light ground is technically harder.** Line screens on ivory show aliasing and banding far more than dots on near-black. Budget time for `fwidth` tuning, and keep MSAA 4× on the scene target. If it crawls on mid-range Android, raise `uCell` (coarser lines) before touching anything else.
2. **Serif display + line screens can turn muddy** at 188px. Test the display face against the engraved background at 320px width: the strokes must stay distinct from the hatching. If not, drop display to `opsz 96` and add 4% more white space above headings.
3. **A watch invites accuracy.** Every number in the copy is a claim: 28,800 vph, −1/+3 s/d, 148 parts, 100 m. Keep them consistent everywhere (card, corners, copy) — inconsistency is the one thing this audience will notice immediately.
4. **Two families** breaks the reference's "one family" law. Keep the discipline by forbidding a third and locking sizes to four.
5. **Don't photograph-trace the reference.** Any resemblance here is structural (one body, one path, print language). The palette, face, engraving, copy and interactions are newly specified; write your own shader and CSS from this brief.
6. **Product claims & legal** — if this is real merchandise: pricing/availability wording, warranty/service claims and any "Swiss"/"ISO" reference must be true for the actual product, or the page becomes a liability.

---

## 12. First-day checklist (before any code)

- [ ] Confirm subject & product name; freeze the spec numbers in one `content.js`.
- [ ] Print the palette swatch sheet; check brass-on-ivory contrast for 10.5px mono (needs ≥ 4.5:1 — if not, use `--ink` for labels and brass only for rules/dots).
- [ ] Set the display face at 188px against 45° hatching; screenshot; decide `opsz`/`WONK`.
- [ ] Storyboard the nine beats as nine 16:9 frames (paper sketches are fine) — this is the shot list for the camera keys.
- [ ] Verify the inversion chapter reads immediately at thumbnail size.
