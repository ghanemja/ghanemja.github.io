# Tastebook

The taste of the site, extracted from the inspo reel Janelle shared (19 s, 720×1280, 30 fps; the watermark credits @zhurova_ai). The reel is a reference only: none of its frames, figures or characters are used on the site.

How it was extracted: the reel cuts into 9 shots and an outro (found by frame differencing). Colours come from k-means in Lab colour space per shot, then targeted sampling of each ornament by role. Motion comes from dense optical flow (Farneback) per shot. Ink timing comes from tracking the drop and the pour frame by frame. The numbers below are measured from the reel. **On this site** says how each one is applied, and where the site deliberately does less because people are reading.

The tokens live in `css/tastebook.css` (`--tb-*`). Everything else reads them: `css/site.css`, `css/sections-ink.css`, `css/hero-ink.css` and `js/ribbon.js`.

## 1. The feeling

Quiet, ceremonial, hand-made. Greyed pastels on warm paper, one deep ink, a thread of red. Nothing shouts and everything breathes.

## 2. Palette

| Role | Reel sample | Token on the site | Used for |
|---|---|---|---|
| Paper | #D6C8C4 (walls #CFC2BC) | `--tb-paper` #EFE6E1 | page skies, project pages |
| Card fill | lightest reel tone | `--tb-paper-solid` #F7F1EC | cards, chips (never pure white) |
| Cloud grey | #8F94A3 (#8D919D, #9398AA) | `--tb-cloud` #AAB0BE | the ink ribbon's body |
| Mist (halo) | #B4B8C9 | `--tb-mist` #D0D4E5 | the pale band around every card and curl |
| Blush | #D5B6B5 | `--tb-blush` #F3D3D1 | cloud curls |
| Marbled blue | #596892 (#5D6D92) | `--tb-marble` #7481AD | one curl in three, the marbled horizon |
| Navy | #2A3048 (#222D44, #424250) | `--tb-navy` #2A3048 | the night footer |
| Ink | #0B0D0F (outlines #030506) | `--tb-ink` #0B0D0F | hairlines, drops, pools |
| Vermilion | #A9483B (marbled red #9D463B) | `--tb-vermilion` #A9483B | the accent: links, heading strokes, thin threads |

The reel's paper is darker than a screen wants. The site lifts it by 10 points of Lab lightness and lifts the pastel tones by the same amount, so the reel's contrasts survive. Lines and darks stay as filmed.

Proportions (whole-reel k-means): pale and paper tones about 45%, greyed cloud and mauve about 35%, blue about 10%, ink about 5%, red 1 to 2%.

Rules:
- No pure white and no fully saturated hue.
- Blue is the one saturated note.
- Red never fills an area. It appears as a thread, a stroke or a dot.
- Ink is the darkest thing on the page, and it is used sparingly.

## 3. Line

- **A shape is a flat fill, then a pale halo band, then a hairline outside it.** Measured: the hairline is about 0.3% of the frame width (2 px at 720) and the halo about 1% (6 to 8 px).
  - On the site, every card and chip is drawn this way: `--tb-halo-ring`, a 4 px mist band and a hairline.
  - On hover the halo widens (`--tb-halo-ring-up`). Nothing lifts.
- **Lines are drawn, not ruled.** They taper at both ends, vary in weight, and break off.
  - Interior contour lines follow the flow, hug one edge and stop short. One of them is often red.
  - On the site, the ribbon carries three broken contour lines: ink, vermilion and paper.
  - Section headings get a tapered vermilion brush stroke instead of a ruled line.
- **No drop shadows, and no gradients on shapes.** Depth comes from overlap, like a pink lobe over a blue one, and from the halo.
  - On the site, the hard offset shadows on cards are gone.
  - Overlays that float above the page, such as search, the tour and the tree, keep a soft lift so they read as layers.

## 4. Shapes

- **Clouds:** clusters of round lobes, each with an inner curl, layered pink over blue.
- **Ribbons and tendrils:** bands with round ends that swing in S and C curves. They unroll from a source, and their width swells and narrows like smoke.
- **Curls:** spirals that tighten toward the centre.
- **Ink:** drops, threads, pools, and one thick dry-brush stroke.
- **One focal burst:** red dots, like the pollen in the cloud tree.

On the site:
- One cloud ribbon flows down the page (`js/ribbon.js`).
- Curls peel off it at every seam. Two in three are blush and one is marbled blue with small ink marks.
- A drop of ink falls at each turn.

## 5. Texture

- **Fine pale speckle in fills,** like mineral pigment. The ribbon's body is speckled.
- **Marbled bands** (suminagashi): a blue edge, a blush body and a red pocket. The night footer opens with a marbled horizon in mist, blush, marbled blue and one vermilion thread.
- **Paper grain:** kept on every section.
- **Dry-brush edges on black strokes:** the heading strokes have a dry streak.

## 6. Composition

- **One subject.** The ornament wraps around it and passes behind and in front.
- **Art in an inset panel on paper.** The ornament breaks out over the panel's edge.
- **A static camera,** generous paper and no chrome.

On the site:
- Ornament lives in the margins and the open sky between sections, never behind body text.
- Cards hide the ribbon where they overlap it.

## 7. Motion

| Measure | Reel | On this site |
|---|---|---|
| Shot length | 1.4 to 2.1 s, hard cuts, no cross-fades | no cross-fades; sections are joined by ornament, not by fades |
| Share of the frame moving | 40 to 86% at any moment | the ribbon and its curls always move; everything else rests once built |
| Ornament speed | median 3 to 11% of frame width per second; marbled ribbons grow at 22% a second | the ribbon unrolls at about 36% of the screen's width a second (a seam takes about 2 s); sway is about a tenth of the reel's, because people are reading |
| Sway | a wave travels along each tendril | a slow wave travels along the ribbon (about 90 px a second) and the curls breathe |
| Ink | a drop slides at about 8% of frame height a second; a pour falls in about 0.4 s, then the pool grows steadily for about 1.6 s | the drop gathers (0.7 s), pours (0.42 s) and pools (1.6 s), then the thread thins, breaks into beads and draws back (0.9 s) |
| Easing | steady; no overshoot, no bounce | `--tb-ease` cubic-bezier(.33, 0, .2, 1); nothing overshoots |
| Camera | static; no zoom, no parallax | none |
| Outro | dims to near-black and holds | the night footer |

Things appear by growing along their length rather than by fading in. The heading strokes wipe in along the stroke over `--tb-slow` (1 s).

## 8. Type

The reel's only type is heavy brush calligraphy. The site keeps its own fonts. What carries over is the brush: the tapered vermilion heading strokes. The characters themselves are not borrowed.

## 9. Do and don't

**Do**
- Muted, lifted pastels; one ink; a thin red.
- Fill, halo, hairline.
- Lines that taper and break.
- Slow, steady motion.
- Ornament in the margins and seams.

**Don't**
- Drop shadows.
- Neon or fully saturated colour.
- Red fills.
- Bounce or overshoot.
- Parallax, zoom or cross-fades.
- Ornament behind body text.

## 10. Where it is applied

- `css/tastebook.css`: the tokens.
- `css/site.css`: `--accent` is vermilion and `--paper` is the tastebook paper.
- `css/sections-ink.css`:
  - Cards and chips use fill, halo and hairline, with no drop shadows.
  - Skies are paper, mist and blush instead of lilac.
  - The night opens with a marbled horizon, then navy.
  - Heading strokes wipe in.
- `css/hero-ink.css`: the hero fades into the first sky's colour.
- `js/home.js`: the heading underline is a tapered brush stroke with a dry streak.
- `js/ribbon.js`:
  - The grey cloud ribbon has a hairline, speckle and broken contour lines.
  - The curls are blush or marbled blue, inside a halo and a hairline.
  - The pace and the drop timing are the reel's.
