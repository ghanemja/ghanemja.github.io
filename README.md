# ghanemja.github.io — Janelle's Main Street

A portfolio you can walk around: a tiny hand-drawn town where **every shop is a
real app**. Walk up to a door, press `E`, and the room inside is full of
artifacts from that project — plus a counter that opens the live site.

Built on the gouache-and-ink engine from [The Vanishing Gallery](https://art-heist.netlify.app)
(cel-banded toon fills, paper grain, boiling grease-pencil outlines), re-laid on
flat ground. three.js via importmap, no build step.

- `index.html` + `js/` — the town. Bump the cache token `js/main.js?cb=NN` after editing `js/`.
- `classic.html` — the plain card-grid version, linked from the title screen.
- `js/apps.js` — one entry per shop: title, blurbs, URL, screenshot. Add an app here,
  give it a storefront in `js/town.js` (`FRONTS`) and a room in `js/interiors.js` (`SETS`).
- `screenshots/` — the framed shots hung inside each room.
- `shape-of-writing/` — How to read the shape of writing, the live page for the humanplease project
  (https://ghanemja.github.io/shape-of-writing/). It is built in the private `humanplease` repo
  (`python3 site/build_index.py` writes `site/standalone/shape-of-writing.html`); copy that file over as
  `index.html` after rebuilding. Its "Try your own writing" reads text only when opened inside Claude.
- `portfolio/` — the CAD-workspace portfolio
  (its own `portfolio/README.md`). `portfolio/lab/` is the design prototype for its ink hero
  and cloud transitions. Self-contained: nothing in the town links to it yet.

**Controls:** WASD walk · Shift run · E enter/interact · drag to look · scroll to zoom · H hides the UI.
On touch: left half of the screen walks, right half looks, tap the prompts.

Run locally with any static server: `python3 -m http.server` → http://localhost:8000

## License

The code is under [MITNC-1.0](LICENSE), the MIT + No Claude License. Third-party pieces keep their own terms:

- `models/human/` is baked from [MakeHuman](https://github.com/makehumancommunity/makehuman)'s base human, whose assets are **CC0 1.0**.
- `fonts/` (Caveat, Patrick Hand, and Bricolage Grotesque, Figtree and DM Mono for the plain list) are under the SIL Open Font License.
- three.js (loaded from a CDN) is MIT.
- `artworks/` and `screenshots/` are not covered by the MITNC-1.0 license.
