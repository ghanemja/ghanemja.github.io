# ghanemja.github.io — Janelle Ghanem

The home page is **Selected Patents & Publications**: a selection of my patents and papers as a hardback
lying open on an oak desk. Scrolling opens the cover and turns one spread per
entry. The left page says what the work is and what it did; the right page is
the figure as it was published; and the thing that figure shows stands up off
the page, first as white paper outlined in ink, then in colour. The page is the
book and nothing else: no menu and no list below it. Each spread takes about
two screens of scroll: the model rises, holds briefly, folds away and the page
turns, so something is always moving. The book eases after the scroll, so there
is no snapping.

It is a port of the patent book I made for [ProcessChamp](https://processchamp.com/flip)
(React Three Fiber) to plain three.js, so this site keeps to its importmap and
no build step.

| Spread | Entry | Figure | What stands up |
| --- | --- | --- | --- |
| 01 | *A Methodology for an FPGA Implementation of a PLC to Control an ALD System*, IJRC 2022 | the method, drawn for this site (the publisher blocks automated downloads) | realistic 3D: current runs the copper ladder; its symbols go into a converter and the Verilog types out on a screen; a bitstream goes onto the FPGA board; the board runs a reactor drawn as a hatched cutaway, two precursor cylinders feeding it through valves A and B in turn while the film grows a layer per cycle |
| 02 | US 12,743,068 B1, AI-powered semantic-preserving conversion for HDLs (sole inventor) | FIG. 1 | realistic 3D work cell: a laptop (12) with ladder and Verilog on its screen, a glass network cloud (16), a server rack (14) whose AI model lights as code passes, a PLC in an open cabinet (18) and a six-axis robot (20) doing pick-and-place by inverse kinematics; code cards leave as ladder logic and come out of the servers as Verilog |
| 03 | US 12,646,010 B2, leveraging a knowledge graph (JPMorgan Chase) | FIGURE 1 | the claimed method, illustrated in five steps on the patent's own graph: venture firms as pen-and-wash pop-up cut-outs of bank fronts and start-ups as shopfronts, with coins flowing along each investment; they lift into an embedding, Peer Group 160 clusters, VC 124 lands beside 144 and a new investment is predicted, then everything settles back with it drawn in |
| 04 | *Neural Networks for Stress Intensity Factor Vertex Prediction*, 2026 | Fig. 2 | realistic 3D: a cracked plate in a test rig, the crack growing under load with a stress-field shader round its front; RANSAC knocks outliers off the FE dataset; the network takes the four ratios in and K comes out to vertices A and C |
| 05 | *CADME-1k: A Multimodal Dataset for CAD Understanding*, 2026 | Fig. 2 | realistic 3D: MotorBase_NEMA23 is sketched, extruded and drilled and its NEMA 23 stepper mates; then CADME-1k's 12 modalities light one by one as cards in Table I's four groups, and the part shows each (mesh, drawing views, script, feature tree, parameters, unitless parameters, constraint graph, mate graph, BOM, exploded view, part segmentation, natural language) |
| 06 | *Traceability Review and Acquisition Compliance Engine*, 2026 | Fig. 1 | five steps as pen-and-wash pop-ups on the figure's boxes: a government building and a contractor's office send pages to two parser machines; requirement and passage chips meet at a retrieval desk under a two-ring gyroscope (keywords, embeddings); scales check them forward and back; the matrix's 72 bars rise on the reviewer's clipboard and a person's stamp comes down |

- `index.html` — the page: the book's track, the reading card (title, authors, links).
- After spread 06 the model folds away and a closing card links to Instagram ([@janelle.builds](https://www.instagram.com/janelle.builds/)) and [LinkedIn](https://www.linkedin.com/in/janelle-ghanem/) to follow along (`endCard` in `book/main.js`; the `'end'` caption in `book/timeline.js`).
- Callouts: each entry's `callouts` in `book/data.js` name points the model exposes as `anchors`
  in `book/models.js`; `scene.js` projects them every frame and `main.js` draws a dot, a leader
  and a short label for each, kept clear of the card and of each other.
- `book/data.js` — every entry (title, authors, dates, links, BibTeX, the words on
  both pages) plus experience, education and honours, with the sources they came from.
- `book/scene.js` — the desk (walnut top with its front edge, leather blotter, mug, glasses,
  notebooks, rule, pencil, brass lamp), the book, the page turn, the ink lifting off the
  figure, the pop-up and the camera. `book/timeline.js` maps scroll to the book.
- `book/paper.js` — everything printed: paper, pages, cover, oak, the steel rule.
- `book/models.js` — the six models, each meant to say something about the work
  rather than just show the object. `onFigure` models are laid out in the figure's
  own coordinates, so each part stands on the line that drew it; all but the crack
  model are. Raised boxes carry the figure itself on their tops (`figCap`), so the
  drawing's own printing rises with them. Spreads 03 and 06 are pen-and-wash canvas art on
  die-cut cards (`popCard`); spreads 01, 02, 04 and 05 are realistic 3D models
  (brushed metal, emissive screens and LEDs, a stress-field shader on the crack, an
  inverse-kinematics robot arm). Each model runs as a timed loop. Callout labels keep off the model: `scene.js` passes the on-screen rectangle of each part of the model and `placeCallouts` searches for a spot for each label that covers none of them (nor the card, nor another label), near its anchor where it can. Models next to the
  open spread are built ahead while the reader rests, so scrolling doesn't stall.
  A model's `view` and `dz` in `MODELS` tune how close the camera comes and where it
  aims. A fitted model can instead be set on its drawing with
  `place: [width, centreX, frontY]` (fractions of the figure); the crack plate uses it
  so it stands on Fig. 2's drawn plate. On localhost,
  `window.__book.clock.t = 12` jumps every animation to that moment, for checking
  them frame by frame.
- Cache busting: every relative import in `book/` and the script tag in `index.html`
  carry the same `?v=NN`. Bump them all together on every release; a mismatch loads a
  module twice.
- `book/figures/` — the figures, cropped from the patents and papers.
- `book/textures/` — photo-scanned American walnut veneer and brown leather, and the
  `brown_photostudio_02` HDRI (dimmed and saved as an equirectangular JPEG) for reflections, all from Poly Haven (CC0).
- `?quality=low|medium|high` pins the rendering tier; phones start low. On the high tier a
  post chain adds ambient occlusion, depth of field on the model and a little bloom
  (`?post=0` turns it off), then a colour grade (warm highlights, cool shadows, vignette, grain).
  The room is a bright daytime study: warm window light as the key, a soft cool fill and a
  light sky bounce, cream walls and very little haze; the brass lamp is off. Metal parts get a brushed finish. Readers can drag to turn a
  model once it stands up; it also drifts slowly on its own.

**Adding an entry:** add it to `ENTRIES` in `book/data.js`, put its figure in
`book/figures/`, and give it a model in `book/models.js` (or reuse one). The
cover and the counts update themselves.

## The street

My earlier portfolio, **Janelle's Main Street**, is now at `street.html`: a tiny
hand-drawn town you can walk around, where every shop is a real app. Walk up to
a door, press `E`, and the room inside is full of artifacts from that project,
plus a counter that opens the live site.

Built on the gouache-and-ink engine from [The Vanishing Gallery](https://art-heist.netlify.app)
(cel-banded toon fills, paper grain, boiling grease-pencil outlines), re-laid on
flat ground. three.js via importmap, no build step.

- `street.html` + `js/` — the town. Bump the cache token `js/main.js?cb=NN` after editing `js/`.
- `classic.html` — the plain card-grid version, linked from the title screen.
- `js/apps.js` — one entry per shop: title, blurbs, URL, screenshot. Add an app here,
  give it a storefront in `js/town.js` (`FRONTS`) and a room in `js/interiors.js` (`SETS`).
- `screenshots/` — the framed shots hung inside each room.

**Controls:** WASD walk · Shift run · E enter/interact · drag to look · scroll to zoom · H hides the UI.
On touch: left half of the screen walks, right half looks, tap the prompts.

Run locally with any static server: `python3 -m http.server` → http://localhost:8000

## License

The code is [MIT](LICENSE). Third-party pieces keep their own terms:

- `models/human/` is baked from [MakeHuman](https://github.com/makehumancommunity/makehuman)'s base human, whose assets are **CC0 1.0**.
- `fonts/` (Caveat, Patrick Hand, Bricolage Grotesque, Figtree and DM Mono for the street and the plain list) are under the SIL Open Font License. The book page loads Newsreader, Inter and IBM Plex Mono from Google Fonts (also OFL).
- three.js (loaded from a CDN) is MIT.
- `book/textures/` are CC0 (Poly Haven).
- `artworks/`, `screenshots/` and `book/figures/` are not covered by the MIT license: the figures are reproduced from the papers and patents they belong to.
