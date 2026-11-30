# Janelle.asm: the workspace portfolio

A static site for Janelle Ghanem's MIT Mechanical Engineering SM application. The whole portfolio is one CAD assembly called "Janelle" (`Janelle.asm`, root feature Assem1), built as you scroll. A CAD feature tree on the left is the navigation; a blue rollback bar marks the section in view, and the preview at the top inflates one more foil letter per section.

Plain HTML, CSS and JavaScript modules. No build step, no dependencies, fonts are self-hosted.

## Run it

The page loads its data with `fetch`, so serve it over HTTP rather than opening the file:

```bash
cd /home/user/portfolio/workspace
python3 -m http.server 8000
# open http://localhost:8000
```

It also works from the parent folder (`cd /home/user/portfolio && python3 -m http.server`, then open `/workspace/`) and on GitHub Pages, because every path is relative.

## Structure

```
index.html          the shell: phone bar, feature tree, document tabs, empty views, dialogs
css/fonts.css       @font-face for the self-hosted fonts
css/site.css        all styles: tokens at the top, then shell, sections in page order, dialogs, project page, phone
js/main.js          boot, hash routing (#/p/<id>), scroll tracking (IntersectionObserver), tabs, ⌘K / Ctrl+K
js/data.js          loads the three data files; cluster, crane sprite and stage helpers
js/tree.js          the feature tree, rollback bar, filter, preview and the phone drawer
js/home.js          home sections: hero, pillars, research, flight path, recognition, off the clock, footer
js/plot.js          All work: crane plot, list view, cluster filters, the letter dialog
js/project.js       project pages ("<id>.part")
js/palette.js       the ⌘K command palette
js/tour.js          the 2-minute tour stepper
js/config.js        configurations: presets, free-text matching, emphasis, ?for= and localStorage
js/float.js         the floating hero: balloon layers, strings, knot and weight, animated in the page
js/reveal.js        scroll reveals: each section builds once, like its CAD feature
js/icons.js         CAD feature icons (SVG)
js/util.js          small helpers
data/projects.json  every word about the work (a copy of ../projects.json)
data/site.json      section copy, the tree, pillar bullets, recognition groups, tour steps, CV link
data/plot.json      plot scores per project
data/hero-layers.json  the hero layers: position and size on the 1440 x 900 stage, tie points, the knot
media/              project images and videos (+ media/thumbs, 640px), hero/ (sky and the floating balloon layers),
                    sky/ (clouds, plane, balloons),
                    build/ (tree previews build-1..7), crane/ (origami crane sprites)
fonts/              Fraunces (variable, weight + optical size), Inter 400 to 700, JetBrains Mono 500
review/             screenshots, checks.txt and the scroll captures (scroll-demo.mp4, scroll-demo-phone.mp4) from the last Playwright run
```

## Where things live

- **Project words** (titles, summaries, body, meta, status, media, links, timeline, recognition, press, contact): `data/projects.json`. It is a copy of the main site's `projects.json`; copy it over again after editing the original.
- **Plot scores**: `data/plot.json` → `points`, keyed by project id. `novelty` is across, `creativity` is up, both 0 to 10. `label: true` prints the title on the plot (or give a short string, as for `neet`). `chips` places the white cluster labels in the same units. The plot says "Placements are my own read of each project." (`note`).
- **Section copy and structure**: `data/site.json`. The hero (alt text, which layer belongs to which bill of materials row and where its tag sits in `float`, and the rows in `bom`), the visitor chooser and configurations, pillar bullets, the research cards, flight path, All work header, recognition groups (they point at `projects.json` recognition and press entries by index), off-the-clock tiles, footer, project sub-features and the tour text.
- **Clusters**: `data/site.json` → `clusters`. A project's cluster is its first pillar in `projects.json` (physics = AI for CAD, foundations = Foundational ML, communication = Teaching and explaining, access = Open tools, side = Side quests). Colors are set there too.
- **Crane fold (stage)**: from `status` in `projects.json`. "in progress" gives the half-folded crane; "in progress" with "planned" in the meta (UIX Bench) gives the flat sheet; anything else is a folded crane.
- **CV**: `data/site.json` → `cv.url`. It is empty for now, so the site shows "CV · to confirm". Put a PDF in this folder and set `"url": "cv.pdf"` to turn every CV link on. Email stays a visible placeholder ("Email · to confirm") on purpose.
- **Colors, type, spacing**: tokens at the top of `css/site.css` (`--sky-*`, `--ink`, fonts). Each section's sky band is a `.sky-N` class.

## Configurations: Janelle rebuilds for the visitor

The hero asks "Who's visiting?" with five chips (Admissions, Researcher, Educator, Engineer, Just curious) and a free-text field. A configuration only reorders sections and emphasizes what is already there; it never adds content.

- **Where they are defined**: `data/site.json` → `configs`. Each has `order` (section keys, top to bottom), `up` (features that get a green ↑ in the tree), `emphasis` (clusters whose cranes stay full strength), an optional `pillarFirst` (Educator puts and raises the Teaching card first) and the `toast` text. Admissions is also the default order.
- **What changes**: the home sections move in the DOM (so reading order, tab order, the tree and the tour all agree), the tree lists features in the new order with ↑ marks, and the build steps follow the order (one letter per section, whatever the order). The sky follows position, not section, so it still runs from day to dusk. In All work, emphasized cranes stay full strength and a little larger, the rest dim to about 35%, and the List view puts emphasized clusters (and matching projects) first.
- **Free text** (`js/config.js` → `matchProjects`): words are matched case-insensitively at word starts in title, meta, summary and body (title counts most). Matching cranes are emphasized and listed first. If more than half the matches fall in one cluster, the page takes that cluster's configuration order (`clusterConfig` in `site.json`); otherwise the current order stays. If nothing matches, the toast says so and nothing changes.
- **After a rebuild**: a toast near the top says what moved up (or how many projects match), and the page scrolls to the section right after the hero so the rollback bar builds again from there.
- **Tree**: under the preview, a "Configuration" row shows Default ▾ (opens the list of visitors) or the active name with ↺ Reset and a light blue tint; the footer reads "Rebuilt for <name>". On phone the row sits at the top of the tree drawer.
- **Persistence**: `?for=educator` in the URL (free text is stored the same way, for example `?for=crochet`) and `localStorage` key `janelle.for` (access is wrapped in try/catch). The URL wins over storage. Reset clears both.

## The hero

The balloons float. `data/hero-layers.json` places each layer on the 1440 x 900 stage: `media/hero/sky.jpg`, the seven foil letters, seven foil shape balloons (racket, ball, piano keys, canvas, yarn, robot, paper crane) and the machined hex part, which is the weight under the knot. `js/float.js` animates them in the page: each balloon bobs a few px and sways 1 to 2 degrees around its own tie point (each with its own speed and phase), the knot drifts about 3px, the hex part hangs from the knot and swings about 2 degrees around its top, and the strings are SVG paths redrawn every frame. On first load the balloons rise about 40px into place, letters staggered. The loop pauses when the hero is off screen (IntersectionObserver) or the tab is hidden; under prefers-reduced-motion everything stays still at t = 0.

Each object carries its numbered tag (a child of its layer, so it floats with it; the racket and ball share tag 2, the hex part's tag sits at its right edge). The compact bill of materials (`hero.bom`) links each part to where it is told (CADME, the Miami stop, Off the clock, the floating museum, YarnFlow, NEET, All work). Hovering or focusing a row lights its tag and lifts its object; hovering a balloon lifts it about 6px and lights its row; clicking an object follows its row's link. From 1280px wide the intro and the bill of materials sit on the stage; below that they stack under it (offset for the tree on desktop). On phone the stage is cropped to x 400 to 1440 (letters, objects and weight) and all layers and tags use the same crop.

## Scroll reveals

`js/reveal.js` builds each section once, the first time it enters view (IntersectionObserver, plus scroll progress for the flight path). Only transform, opacity and clip-path animate (ease-out `cubic-bezier(.2,.8,.2,1)`), final sizes are reserved so nothing shifts (the Playwright check measures cumulative layout shift), and sections reordered by a configuration still build when they first show up. The CSS is under "reveals" in `css/site.css`; it only applies when `html.motion` is set, which happens only without prefers-reduced-motion, so reduced-motion visitors (and anyone without JavaScript animations) get every section in its final state.

- **Sketch1 (hero)**: the balloons rise, a thin blue sketch line draws under the h1 and the text fades up behind it, the chips pop in.
- **Planes**: each card swings up from a flat blue wireframe plane (rotateX 70deg, perspective 900px), then the outline fades as the card fills in; middle card first.
- **Extrude1**: a dashed footprint and a blue ↑ arrow, then each card extrudes up from its base (scaleY from .04) and its shadow fades in; CADME first.
- **Sweep1**: the contrail draws with stroke-dashoffset tied to scroll, the paper plane rides the path (getPointAtLength), each stop pops in as the plane passes it, and "Next" comes last. On phone, each stop pops in as it scrolls into view.
- **Pattern1**: CADME's crane appears first, then the rest ripple outward by distance (15ms apart), each folding flat, half, then its final sprite; glows fade in and the cluster chips slide in last. List rows slide in, staggered.
- **Fillet1**: the panel's corners round as it fades up, items follow, and a soft shine sweeps across once.
- **Appearance1**: tiles start grey with a light wireframe border, a colour wash sweeps left to right (clip-path on the coloured copy), then the side-quest chips pop in. In the footer the stars twinkle in.
- **Feedback**: when a feature finishes building its tree row shows a green ✓ and a soft pulse, and the footer status reads "<op> rebuilt" (for example "Extrude1 rebuilt") for two seconds. Numbers count up the first time they are seen (64, the cluster counts, 2,166, and the "All 15" and "All 23" links), inside a reserved width.

## How it behaves

- Scrolling: an IntersectionObserver watches a thin band at 38% of the viewport. The section crossing it becomes the active feature; the tree re-renders with the rollback bar under it, later features ghosted, and the preview set to `build-N`, where N is the section's position in the current order (in the default order: hero 1, pillars 2, research 3, flight path 4, all work 5, recognition 6, off the clock 7).
- Project pages: `#/p/<id>` opens one in place, adds a `<id>.part` tab and expands the project in the tree under Research (CADME, caddy, smlibquery, Behavior Search) or under All work › its cluster, with its own Overview / What I built / Media / Links and related sub-features and a "Reading" bar. Closing the tab returns to the same spot on the home page.
- All work: Plot or List (List is the default on screens under 1000px wide; Plot is still available, scaled to fit). Cluster chips filter both views. Clicking a crane flies it to you and opens a `<dialog>` letter; Esc or "Fold it back up" closes it and returns focus to the crane.
- ⌘K or Ctrl+K (or the search box) opens the palette: projects, sections, press and actions. Arrow keys, Enter, Esc.
- Phone (under 1000px): the tree becomes a drawer behind the "Tree" button, with the configuration row and a "2-minute tour" button at its top; the tab strip collapses into the top bar; the hero stacks image, intro with the visitor chips (at least 44px tall) and a full-width field, then the bill of materials; the numbered tags stay on the (cropped) image.
- `prefers-reduced-motion` turns off the floating balloons (they stay still at t = 0), the scroll reveals (every section renders in its final state), the floating cranes, the crane flight and smooth scrolling.

## Adding a project

1. Add it to `projects.json` (and copy that file to `data/projects.json`).
2. Add `"<id>": { "novelty": n, "creativity": c }` to `data/plot.json` → `points`. A project without a score still gets a page and a List entry, but no crane.
3. Put its image in `media/` and a 640px copy in `media/thumbs/` with the same name.
