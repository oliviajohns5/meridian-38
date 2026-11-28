# MERIDIAN—38

**A hand-wound mechanical watch, presented as a printed engineering plate.**
One 3D body — a calibre, a dial, a case, a balance wheel, a crystal — orbited by one camera path driven by scroll. Nine chapters, no scene swaps. Surfaces are drawn as **engraved line screens**, not rendered with dots or glow. Ivory stock, blueprint ink, brass signal, one inverted night plate.

Live previews:

- **Cloudflare quick tunnel** (temporary, same production headers): https://aimed-quick-ratings-americas.trycloudflare.com/
- **GitHub Pages** (permanent, no custom headers): https://oliviajohns5.github.io/meridian-38/
- Vercel: pending — the token on this machine is not authorised to create new projects.

![The dial chapter](docs/shots/dial.png)

## Why it exists

This is a reference implementation of the "one body, one camera" landing approach: instead of nine sections with nine hero images, the whole story happens on **one object**. Every part of the watch does a physical job, and each job carries one chapter of the argument (dial = legibility, case = the promise, calibre = the mechanism, escapement = whether any of it is true, crystal = finish, lume = the standard).

Two documents in `docs/` define it:

- `docs/BRIEF-meridian38.md` — subject, palette, type, art direction, copy, motion numbers.
- `docs/PLAN-approach.md` — the general step-by-step method this build follows (reusable for any subject).

## Run it

Node 18+ and nothing else. No bundler, no npm runtime dependencies.

```sh
npm run dev          # -> http://127.0.0.1:5178
```

The dev server sends the same security headers as production, so a CSP problem shows up locally before it ships. Debug mode on localhost: add `#debug` to the URL for `window.__kw` (`__kw.go(0.445)` jumps to the calibre chapter, `__kw.keys` holds the camera path).

## Structure

```
index.html          chapters, HUD, loader, index dialog, meta
style.css           palette, four type sizes, layout, print furniture
main.js             shaders, one assembly, keyframe camera path, scroll, DOM projection
vendor/             three.js r160, Lenis 1.1.13, their licenses
fonts/              Fraunces (variable) + IBM Plex Mono (400/600), OFL licenses
tools/serve.mjs     local preview with production headers
deploy/             nginx config with the same headers (VPS alternative)
docs/               brief, method plan, screenshots
```

## How it works

- **One assembly.** Case wall, dial, indices, hands, mainplate, barrel, train wheels, jewels, balance + hairspring, timing tape, crystal, lume plots — all in one `THREE.Group`. Chapters change the *camera*, part weights and a handful of uniforms. Nothing is loaded or swapped in.
- **One keyframe object.** `DEF` holds every interpolatable state (camera, target, rotation, part weights, cut angle, inverted plate, light, registration, background gradient). `K` holds nine keys; `STOPS` places them along the scroll. `sample(p)` lerps between neighbours.
- **Engraved line screens.** `band()` draws a screen-space line screen at 45°, cross-hatching above ~65% tone; `engrave()` combines them; `guilloche()` draws the dial and caseback grooves. Antialiased with `fwidth`, so lines stay crisp at any DPR.
- **One post pass.** Plate misregistration (channel offset), print grain, and nothing else.
- **Real time.** The hands run off the visitor's clock; the balance oscillates at 4 Hz (28,800 vph) — the product's spec, animated honestly.
- **Type is inked, not faded.** Headings settle out of an SVG `feTurbulence` + `feDisplacementMap` displacement (over-inking that presses out), quantized so the filter isn't re-run every frame.
- **Callouts** are DOM elements projected from 3D each frame with dotted leader lines; clicking the metal prints a caliper dimension.

## Performance notes

- DPR capped at 1.75, scene rendered to an RGBA target with 4× MSAA, one full-screen post pass.
- Adaptive quality: if the frame time average stays above 26 ms, DPR drops to 1 once.
- `prefers-reduced-motion` gets a real print mode: native scroll (no Lenis), no drift/lean/sway, no balance oscillation, no grain animation, camera snaps between chapters.
- Loop paused when the tab is hidden; WebGL context loss is handled by the `.no-gl` fallback + noscript text.

## Deploy

Static. `vercel --prod` (headers in `vercel.json`), or nginx with `deploy/nginx/meridian38.conf` (GET/HEAD only, HSTS, COOP/COEP/CORP, immutable fonts).

## License

Code: MIT (see `LICENSE`). three.js and Lenis are MIT; Fraunces and IBM Plex Mono are SIL OFL 1.1 — their license files are kept in `vendor/licenses/` and `fonts/`. The brand "Meridian", the copy and the product are fictional and illustrative.
