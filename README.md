# ghanemja.github.io — Janelle Ghanem

The home page is **Publications & Patents**: my papers and patents as a hardback
lying open on an oak desk. Scrolling opens the cover and turns one spread per
entry. The left page says what the work is and what it did; the right page is
the figure as it was published; and the thing that figure shows stands up off
the page, first as white paper outlined in ink, then in colour. Below the book
is the full record on paper: papers, patents, experience, education and honours,
with BibTeX for each entry (or all of them in one file) and a print stylesheet,
so **Print as a CV** gives a clean copy.

It is a port of the patent book I made for [ProcessChamp](https://processchamp.com/flip)
(React Three Fiber) to plain three.js, so this site keeps to its importmap and
no build step.

| Spread | Entry | Figure | What stands up |
| --- | --- | --- | --- |
| 01 | *A Methodology for an FPGA Implementation of a PLC to Control an ALD System*, IJRC 2022 | the method, drawn for this site (the publisher blocks automated downloads) | the ALD reactor cut open: ladder rungs on the FPGA fire the valves, precursors A and B take turns, and the film on the wafer grows a layer per cycle |
| 02 | US 12,743,068 B1, AI-powered semantic-preserving conversion for HDLs (sole inventor) | FIG. 1 | device, cloud, servers, PLC and robot, each on its own part of the drawing; code cards leave the device as ladder logic and come out of the servers as Verilog |
| 03 | US 12,646,010 B2, leveraging a knowledge graph (JPMorgan Chase) | FIGURE 1 | the claimed method, illustrated in five captioned steps on the patent's own graph: venture firms as pen-and-wash pop-up cut-outs of bank fronts and start-ups as shopfronts, with coins flowing along each investment; they lift into an embedding, Peer Group 160 clusters, VC 124 lands beside 144 and a new investment is predicted, then everything settles back with it drawn in |
| 04 | *Neural Networks for Stress Intensity Factor Vertex Prediction*, 2026 | Fig. 2 | the corner-cracked hole under cyclic load, its crack growing, wired to a small network that predicts K at the A and C vertices |
| 05 | *CADME-1k: A Multimodal Dataset for CAD Understanding*, 2026 | Fig. 2 | MotorBase_NEMA23 replaying its feature tree (sketch, extrude, mate) inside a ring of the dataset's twelve modalities |
| 06 | *Traceability Review and Acquisition Compliance Engine*, 2026 | Fig. 1 | Government and contractor documents threaded through retrieval; the 72 verdicts fill in with Table IV's counts, and a person's stamp comes down |

- `index.html` — the page: the book's track, the reading card (title, authors, links), the record.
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
  own coordinates, so each part stands on the line that drew it. On localhost,
  `window.__book.clock.t = 12` jumps every animation to that moment, for checking
  them frame by frame.
- `book/figures/` — the figures, cropped from the patents and papers.
- `book/textures/` — photo-scanned American walnut veneer and brown leather, and the
  `brown_photostudio_02` HDRI (dimmed and saved as an equirectangular JPEG) for reflections, all from Poly Haven (CC0).
- `?quality=low|medium|high` pins the rendering tier; phones start low. On the high tier a
  post chain adds ambient occlusion, depth of field on the model and a little bloom
  (`?post=0` turns it off), then a colour grade (warm highlights, cool shadows, vignette, grain).
  The room is a night study: the brass lamp is the key light, with a visible beam and dust in it,
  cool moonlight from behind as a rim, and a little haze. Metal parts get a brushed finish. Readers can drag to turn a
  model once it stands up; it also drifts slowly on its own.

**Adding an entry:** add it to `ENTRIES` in `book/data.js`, put its figure in
`book/figures/`, and give it a model in `book/models.js` (or reuse one). The
cover, the counts and the record update themselves.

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
