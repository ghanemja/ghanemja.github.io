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
css/tastebook.css   the tastebook as tokens (--tb-*): palette, line, motion; loaded first, read by every other file
css/fonts.css       @font-face for the self-hosted fonts
css/site.css        all styles: tokens at the top, then shell, sections in page order, dialogs, project page, phone
css/hero-ink.css    the ink hero: sky, clouds, glass planter bar, balloons, intro and bill of materials, its layouts
css/persona.css     the tree's "Visiting as" picker and its phone sheet
css/sections-ink.css the ink look for every section below the hero, the project pages, the letter and the ink ribbon's layer
js/main.js          boot, hash routing (#/p/<id>), scroll tracking (IntersectionObserver), tabs, ⌘K / Ctrl+K
js/data.js          loads the data files; cluster, crane sprite and stage helpers
js/tree.js          the feature tree (plain names first, CAD names as grey tags), its filter (sections and projects), preview and the phone drawer
js/home.js          home sections: hero, pillars, research, flight path, recognition, off the clock, footer
js/plot.js          All work: Start here, theme shelves, the quick look, filters, the crane map and its letter dialog
js/project.js       project pages ("<id>.part")
js/palette.js       the ⌘K command palette
js/tour.js          the 2-minute tour stepper
js/config.js        configurations: presets, the PERSONAS file list, free-text matching, emphasis, ?for= and localStorage
js/persona.js       "Visiting as": plain chips in the hero bar and a compact picker in the tree, kept in sync
js/clouds.js        starts the ink ribbon, and drifts the ambient clouds inside sections
js/ribbon.js        the ink ribbon: a grey cloud ribbon in the tastebook's line that flows down the page as you scroll
js/hero-ink.js      the ink hero: letters, glass planter garden, hobby balloons on strings, wind and pointer physics
js/reveal.js        scroll reveals: each section builds once, like its CAD feature
js/icons.js         CAD feature icons (SVG)
js/util.js          small helpers
data/projects.json  every word about the work (a copy of ../projects.json)
data/site.json      section copy, the tree, pillar bullets, recognition groups, tour steps, CV link
data/plot.json      crane map scores per project
data/shelves.json   All work's Start here picks per persona and their one-line hooks, its interface words, the Recognition order
data/hero-ink.json  the hero: where each letter, balloon, tie point, plant and cloud sits (desk and phone)
media/              project images and videos (+ media/thumbs, 640px), ink/ (the hero's letters, balloons and paper sky; ink/clouds shared),
                    sky/ (clouds, plane, balloons),
                    build/ (tree previews build-1..7), crane/ (origami crane sprites)
fonts/              Fraunces (variable, weight + optical size), Inter 400 to 700, JetBrains Mono 500
lab/                the ink design prototype (hero physics and one cloud transition), kept for reference
```

## Where things live

- **Project words** (titles, summaries, body, meta, status, media, links, timeline, recognition, press, contact): `data/projects.json`. It is a copy of the main site's `projects.json`; copy it over again after editing the original.
- **Start here and hooks**: `data/shelves.json`. `startHere` holds about six project ids per persona (`default` is janelle.asm; `admissions`, `researcher`, `engineer`, `educator` and `curious` are janelle.edu, .bib, .step, .ipynb and .obj); a free-text search shows its top six matches instead. `hooks` gives each picked project one line, always copied word for word from its summary in `projects.json` (a project without a hook shows the first sentence of its summary). `copy` holds the interface words (Start here, See all, Shelves, Map, the map note).
- **Map scores**: `data/plot.json` → `points`, keyed by project id. `novelty` is across, `creativity` is up, both 0 to 10. `chips` places the white cluster labels in the same units. The map says "Placements are my own read of each project." (`note`). (`label` is no longer drawn: the map shows titles on hover.)
- **Section copy and structure**: `data/site.json`. The hero (which balloon belongs to which bill of materials row and where its tag sits in `float`, and the rows in `bom`; the scene's alt text and layout are in `data/hero-ink.json`), the visitor chooser and configurations, pillar bullets, the research cards, flight path, All work header, recognition groups (they point at `projects.json` recognition and press entries by index), off-the-clock tiles, footer, project sub-features and the tour text.
- **Clusters**: `data/site.json` → `clusters`. A project's cluster is its first pillar in `projects.json` (physics = AI for CAD, foundations = Foundational ML, communication = Teaching and explaining, access = Open tools, side = Side quests). Colors are set there too.
- **Crane fold (stage)**: from `status` in `projects.json`. "in progress" gives the half-folded crane; "in progress" with "planned" in the meta (UIX Bench) gives the flat sheet; anything else is a folded crane.
- **CV**: `data/site.json` → `cv.url`. It is empty for now, so the site shows "CV · to confirm". Put a PDF in this folder and set `"url": "cv.pdf"` to turn every CV link on. Email stays a visible placeholder ("Email · to confirm") on purpose.
- **Colors, type, spacing**: tokens at the top of `css/site.css` (`--sky-*`, `--ink`, fonts). Each section's sky band is a `.sky-N` class.

## Configurations: Janelle rebuilds for the visitor

The visitor picks who they are with the "Show me first" chips in the hero (Everything, Admissions, Researchers, Engineers, Educators, Just curious) or the tree's "Visiting as" picker. Each persona keeps a file type as flavour (janelle.edu, .bib, .step, .ipynb, .obj, janelle.asm for everything), shown small and grey. Free text still reorders through `?for=` links (`?for=crochet`); the hero's search box itself searches the projects. A configuration only reorders sections and emphasizes what is already there; it never adds content.

- **Where they are defined**: `data/site.json` → `configs`. Each has `order` (section keys, top to bottom), `up` (features that get a green ↑ in the tree), `emphasis` (clusters whose cranes stay full strength), an optional `pillarFirst` (Educator puts and raises the Teaching card first) and the `toast` text. Admissions is also the default order.
- **What changes**: the home sections move in the DOM (so reading order, tab order, the tree and the tour all agree), the tree lists features in the new order with ↑ marks, and the build steps follow the order (one letter per section, whatever the order). The sky follows position, not section, so it still runs from day to dusk. In All work, Start here shows that persona's picks (`data/shelves.json`), the emphasized themes' shelves come first, and on the map emphasized cranes stay full strength and a little larger while the rest dim to about 35%.
- **Free text** (`js/config.js` → `matchProjects`): words are matched case-insensitively at word starts in title, meta, summary and body (title counts most). Start here shows the top six matches, the shelves holding the most matches come first with the matching cards first and outlined in ink red (the rest a little quieter), and matching cranes are emphasized on the map. If more than half the matches fall in one cluster, the page takes that cluster's configuration order (`clusterConfig` in `site.json`); otherwise the current order stays. If nothing matches, the toast says so and nothing changes.
- **After a rebuild**: a toast near the top says what moved up (or how many projects match), and the page scrolls to the section right after the hero.
- **Tree**: under the preview, the "Visiting as" row shows the current persona by name (Everything ▾, Engineers ▾) with ↺ to reset; the status line reads "Arranged for Engineers" ("Showing everything" by default). On phone the row sits at the top of the tree drawer.
- **Persistence**: `?for=educator` in the URL (free text is stored the same way, for example `?for=crochet`) and `localStorage` key `janelle.for` (access is wrapped in try/catch). The URL wins over storage. Reset clears both.

## Finding things (plain first, CAD as flavour)

A first-visit review found the CAD metaphor was hiding content from readers who don't use CAD software, so every label now leads with plain words and keeps the CAD name as a small grey tag (`.op-tag`, `.node .op`):
- **First screen**: the headline, then the current roles ("Technical Staff and PI at MIT Lincoln Laboratory, leading AI research · Co-instructor in MIT NEET", `site.json` → `hero.roles`). The bar's box is "Search projects": Enter opens the ⌘K search with what was typed. Under it, "Show me first" chips choose a persona.
- **Tree**: CV and contact first; "Recently opened" only once a project has been opened; sections named in plain words (Who I am, Teaching, research, mentoring, Research, Timeline, Publications and awards, All projects, Off the clock), every one at full strength. "Find a section or project" filters the sections and also lists matching projects, so a project name always finds something.
- **Search** (⌘K or the hero box): projects, sections, themes, press, and the publications, patents, awards and talks themselves; asking by kind ("paper", "publication", "patent", "award", "talk") lists those first.
- **Section eyebrows**: a plain name, then the CAD feature as a grey tag ("Featured research Extrude1", "All 68 projects Pattern1").
- **Order**: publications and awards come before the 68 project cards in the default and researcher orders.
- **Project pages**: "← Back to the portfolio" at the top and the bottom; the facts read Details, Theme, Also in, Status (no CAD feature row); the eyebrow is "Research · AI for CAD" with the CAD name as a grey tag.
- CV and email still read "to confirm" until Janelle provides them.

## Shell and persona

The shell (feature tree, build preview, doc tabs, phone bar, ⌘K palette, 2-minute tour, toasts, status line, buttons and focus rings) is drawn in ink on pastel paper. The visitor picks a persona with an "Open as" file-type control, which replaces the "Who's visiting?" chips and the tree's "Configuration Default ▾" row described above.

- **Tokens**: `:root` in `css/site.css` holds the shared ink tokens every part of the site uses: `--ink` #1E2033, `--ink-soft` #4A4560, `--accent` (the tastebook's vermilion, #A9483B), `--paper` (the tastebook's paper, #EFE6E1), `--paper-glass` rgba(252,247,244,.9), `--pink`, `--peri`, `--blush`, `--sage`, `--gold` #E3B23C, `--plum`, `--blue` #3A4FA0, `--teal`, plus shell helpers (`--accent-soft`, `--accent-ring`, `--ink-faint`, `--ink-line`, `--ink-shadow`, the 6px offset ink shadow). The old sky's gold band is now `--sky-gold`.
- **Shell look**: the tree panel is paper glass with ink text; the row in view is marked in vermilion, and every other row reads at full strength (nothing is greyed out, so nothing looks locked). The preview sits on a peri-to-blush sky. The palette, the tour card and the toast are paper with a 1.2px ink outline and the offset ink shadow; the toast's dot, the green ↑ marks and the "built" check use `--teal`. Focus rings are 2px ink red (white in the night footer). The shell's CAD icons were drawn in sky blue; CSS redraws those strokes in ink red inside the shell (`[stroke="#2F6BFF"]`), so `js/icons.js` is unchanged.
- **Visiting as** (`js/persona.js`, `css/persona.css`): in the tree, a small "Visiting as" label and a trigger with a file glyph and the persona's plain name (`Everything ▾`). The popup lists one persona per configuration, with a glyph, the plain name, its file type small and grey, a one-line descriptor and a check on the current one:

  | File | Descriptor | Configuration |
  | --- | --- | --- |
  | janelle.asm | Everything, in build order. | Default (no configuration) |
  | janelle.edu | For admissions and faculty: research fit, thesis direction, teaching. | Admissions |
  | janelle.bib | For researchers: papers, datasets, patents, and what's in progress. | Researcher |
  | janelle.step | For engineers: the tools and systems, and how they're built. | Engineer |
  | janelle.ipynb | For educators and students: tutorials, course materials, mentoring. | Educator |
  | janelle.obj | For the curious: the art, the hobbies, the playful builds. | Just curious |

  The list and the descriptors are `PERSONAS` in `js/config.js`. Choosing a file runs the same configuration logic the chips did (reorder, ↑ marks, crane emphasis, toast, scroll to the section after the hero); choosing janelle.asm resets to the default order.
- **Where it appears**: in the hero's search bar as plain chips under "Show me first" (the hero renders `#persona-mount`; `persona.js` fills it with one `button.vchip[data-pi]` per persona, also if the mount appears later; the pressed chip is the current persona), and as the tree's Configuration row (`#persona-tree` in `index.html`, "Visiting as Engineers ▾", with ↺ to reset). Chips, picker and doc tab stay in sync; the doc tab (and the phone bar) shows the file type as flavour. A free-text configuration from a `?for=` link shows its query beside the tree trigger and the status line reads "Arranged for “crochet”".
- **Links**: `?for=engineer` still works, and a link can name the file: `?for=janelle.step` (or `?for=.step`). `?for=janelle.asm` opens the default order.
- **Keyboard and screen readers**: the trigger is a select-only combobox (`role="combobox"`, `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`) and the popup is a `role="listbox"` of options. Enter, Space, ↓ or ↑ open it; arrows, Home and End move; typing jumps to a file type ("s" for .step); Enter or Space chooses; Esc closes and focus stays on the trigger; Tab closes without choosing; a click outside closes it.
- **Phone**: under 700px wide the popup is a full-width sheet from the bottom with a scrim, an "Open as" header and a close button; rows are at least 56px tall and the triggers 44px (40px in the tree drawer).

## Hero

The ink hero is `js/hero-ink.js` (scene, garden, physics), `css/hero-ink.css` (layout, glass, reveal) and `data/hero-ink.json` (where everything sits); `hero()` in `js/home.js` puts them together with the intro and the bill of materials from `data/site.json`. Images are in `media/ink/` (the seven foil letters, the seven hobby balloons, the hex part and the paper sky, each webp at 2x its 1440-wide size); the clouds come from `media/ink/clouds/`, shared with the section clouds.

- **The scene**: a pastel paper sky with real soft clouds and ink-outlined clouds at three depths (far clouds behind the letters, near clouds along the bottom edge, both drifting slowly), and a paper grain over the sky. The name is the seven foil letter balloons, wrapping the top edge of the search bar: some dip in front of the glass, some sit behind it and show blurred through it.
- **The bar is a glass planter**: frosted glass, and along its bottom edge a strip of ink-drawn soil (wavy ink top line, clay fill, stipple, pebbles) with small ink-outlined plants (bloom, daisy, tulip, bud, sprig, bell, grass tufts), taller at the two ends and a low meadow along the middle. The drawing is ported from the prototype (`soil_y` and `plant()`); the plants are listed in `hero-ink.json` → `garden`. The bar holds the free-text search ("What are you into?", the Rebuild button; `#into-form` and `#into`, wired by `main.js` as before) and `#persona-mount`, where `js/persona.js` renders "Open as janelle.ext"; the visitor chips inside it are the fallback. While that popup is open the bar comes in front of the balloons.
- **Hobby balloons hang from the letters**, each on one string from that letter's tie point down, behind the glass, to the balloon's own tie point (its nozzle): J to the racket and to the ball, a to the piano keys, n to the hex part, e to the canvas, l to the yarn, l to the robot, e to the paper crane. Tie points are the prototype's (`tie` in `hero-ink.json`).
- **Layout**: positions are in the approved prototype's units (its 1440 x 900 page). CSS lays out the bar; the script measures it and places the letters on its top edge and the balloons under its bottom edge, so a taller bar (a wrapped row, a bigger font) never breaks the composition. From 1280px wide the intro and the bill of materials sit on the scene, which scales with the width up to 1728px; from 1000 to 1279 they stack under it beside the tree; from 700 to 999 the scene is cropped to x 400 to 1440. Under 700px the phone layout (`phone` in `hero-ink.json`) puts the name on top, the bar full width under it, the hobby balloons in two staggered rows below, then the intro and the bill of materials.
- **Motion** (the prototype's `motion.js`): slightly windy gusts; each balloon springs back to its own slow wander; every so often it drifts behind the glass and back out (rising a little while behind, blurred through the glass); balloons at the same depth push each other softly, at different depths they pass in front of and behind each other. A pointer moving past bumps them (a resting pointer only nudges, so a balloon can still be clicked); on touch a swipe or tap through them does the same. A hobby balloon's string is slack until stretched, then tugs the balloon and its letter together. The letters move least and are clamped, so they always read Janelle. The plants sway with the wind and lean away from the pointer. On first load the balloons rise about 40 units into place, letters left to right. Only transforms change each frame; the loop and the cloud drift pause when the hero is off screen or the tab is hidden, and under prefers-reduced-motion nothing moves (the approved still).
- **Bill of materials**: a paper glass card with ink-outlined number circles (`hero.bom` in `site.json`, links to CADME, the Miami stop, Off the clock, the floating museum, YarnFlow, NEET, All work). Each hobby balloon carries its numbered tag (`hero.float` in `site.json`; the racket and ball share tag 2). Hovering or focusing a row lights its tag and lifts its balloon (and brings it in front of the glass); hovering a balloon lights its row; clicking a balloon follows its row's link. The balloons are out of the tab order and the scene is one labelled image (`alt` in `hero-ink.json`); the rows are the accessible links.
- **Sketch1**: the glass bar, the eyebrow, the hint and the bill of materials fade up, the h1 follows with an ink red line sketched under it.

## Scroll reveals

`js/reveal.js` builds each section once, the first time it enters view (IntersectionObserver, plus scroll progress for the flight path). Only transform, opacity and clip-path animate (ease-out `cubic-bezier(.2,.8,.2,1)`), final sizes are reserved so nothing shifts (the Playwright check measures cumulative layout shift), and sections reordered by a configuration still build when they first show up. The CSS is under "reveals" in `css/site.css`; it only applies when `html.motion` is set, which happens only without prefers-reduced-motion, so reduced-motion visitors (and anyone without JavaScript animations) get every section in its final state.

- **Sketch1 (hero)**: the balloons rise, the glass bar and the words fade up, an ink red line sketches under the h1 (see Hero).
- **Planes**: the ink reference planes draw in with stroke-dashoffset (middle first), their "Plane1/2/3" labels fade in, then the cards rise onto them (see "Sections and clouds").
- **Extrude1**: a dashed footprint and a blue ↑ arrow, then each card extrudes up from its base (scaleY from .04) and its shadow fades in; CADME first.
- **Sweep1**: on screens wide enough for the contrail (and outside reduced motion), the ink ribbon draws it: the ink comes down the left margin, turns at the first stop and runs along the contrail while the flight block crosses the screen (from 80% to 30% of the way down), and the paper plane rides the ink's head (`setFlight`, driven from `js/ribbon.js`; scroll does not drive it then). Each stop pops in as the ink passes it. When the ink reaches the end, "Next" arrives and the plane takes off to the right and leaves the page (`launchPlane` in `js/home.js`, once per visit), and the ink follows it out to the right margin. On tablets and under reduced motion the contrail draws with scroll as before (stroke-dashoffset, the plane on `getPointAtLength`); on phone, each stop pops in as it scrolls into view.
- **Pattern1**: the Start here cards unfold one after another from a dashed centre crease (clip-path), and each theme shelf, the first time it scrolls into view, slides its cards in from the right, staggered, while its count counts up. The crane ripple (CADME's crane first, the rest outward by distance, each folding flat, half, then its final sprite) now plays the first time the Map opens.
- **Fillet1**: each recognition card rises, an ink fillet arc draws into its rounded top-left corner and a soft shine sweeps across it once; the items and press cards follow, staggered.
- **Appearance1**: tiles start grey with a light wireframe border, a colour wash sweeps left to right (clip-path on the coloured copy), then the side-quest chips pop in (each "More side quests" chip carries a small round picture of its project, so they scan as pictures too). In the footer the stars twinkle in.
- **Feedback**: when a feature finishes building its tree row shows a green ✓ and a soft pulse, and the footer status reads "Now reading: <section>" (for example "Now reading: Research") for two seconds. Numbers count up the first time they are seen (64, the cluster counts, 2,166, and the "All 15" and "All 23" links), inside a reserved width.

## Sections and clouds

Everything below the hero is drawn in ink on pastel paper, to the tastebook (`TASTEBOOK.md`, tokens in `css/tastebook.css`), and a pastel ink ribbon flows down through the sections as you scroll. Files: `css/sections-ink.css` (all of the styling below, loaded after `site.css` and scoped to `#home` sections, `.project`, `.letter-dialog` and the All work quick look `.peek`), `js/clouds.js` (starts the ink ribbon, drifts the ambient clouds), `js/reveal.js` (the builds), `js/plot.js` (All work), and the section builders in `js/home.js` (everything except the hero). Cloud images live in `media/ink/clouds/` (`real-*` are the soft clouds, `ink-*` the ink-outlined ones), shared with the hero.

- **The look** (from `TASTEBOOK.md`): every card is paper with a faint 1px edge, then a pale mist halo, then an ink hairline (`--tb-halo-ring`), and no drop shadow; on hover the halo widens. Headings are ink Fraunces with a tapered vermilion brush stroke underneath that wipes in along its length when the section builds; labels are vermilion. A paper grain (multiply) lies over each section's sky and clouds, under its content. The sky tint shifts a little from section to section in the tastebook's lifted reel tones (mist, paper, blush, mist, paper, warm paper, a dusk that ends in mist), and the night footer opens with a marbled horizon (mist, blush, marbled blue and one vermilion thread, an SVG turbulence filter) before deep navy. The tints follow position, not section, so a page reordered by a persona still runs from day to dusk.
- **Three pillars**: each card stands on its reference plane, a skewed parallelogram drawn in ink with a faint plane colour and a "Plane1/2/3" label in JetBrains Mono. `layoutPlanes()` in `js/home.js` sizes each plane to its card in real pixels (kept in step by a ResizeObserver), so the line stays even and draws in smoothly.
- **Research, flight path, all work, recognition, off the clock, footer**: the same ink cards; the blueprint is ink on gridded paper; the contrail is a soft white trail with an ink dashed line, ink-outlined stops and an ink-outlined paper plane; the map has ink axes and cluster chips on the paper sky; the footer is an ink night under an ink-outlined dusk cloud.
- **All work** (`js/plot.js`, built to be scanned in seconds): every project is its picture (the 640px thumb, a video poster or a gallery still) with a short title and one line. Projects with no picture get an ink tile: their own media words (`media.text`, `media.sub`, or the README lines in `media.term`) on paper tinted by `media.color`, ruled when `lined`, with a folded corner. Projects not built yet carry a small "In progress" or "Idea" tag. Under the heading: the theme chips, then **Start here** (about six large cards with a one-line hook, picked for the persona; see `data/shelves.json`), then one **shelf** per theme with its count: a sideways strip (‹ › buttons on desktop, swipe with scroll-snap on phone) and a "See all n" button that opens it into a grid in place. A chip filters the shelves; while one is on, Start here steps aside, and a single chosen theme opens as a grid (the tree's cluster rows and the palette use the same filter). **Quick look**: hovering a card on desktop (about a third of a second) shows a card beside it with the summary, up to three facts (details, status, other themes), up to three links and "Open the page"; moving onto it keeps it open. A click, tap or Enter pins it and moves focus into it; on phone it is a sheet from the bottom. Esc, the × or a click outside closes it and focus returns to the card; Tab past its end carries on to the next card. **Map** (the Shelves / Map toggle): the paper-crane plot as a secondary, calmer view (no bobbing, titles on hover, scrolls sideways on phone); a crane still unfolds into its letter.
- **Recognition** (`recognition()` in `js/home.js`): grouped ink cards, most notable first: Awards and talks (the tall card on the left), then Publications and Patents. Each item is one line under a small type label with its year where the data gives one (`kind`, `when` and an optional shorter `line` on each item in `site.json` → `recognition.groups`), with an ink type icon (flag, star, microphone, person, paper, dataset, seal); items with a project page or a source link are links (→ or ↗). "In the news" is a grid of press cards (they swipe sideways on phone) that lead with the outlet and the headline, with the kind and date beside the outlet; "More" (a native `<details>`) opens the quote and the note. The press order is `recognition.press` in `data/shelves.json`; a press entry missing from that list still shows, after the listed ones.
- **Project pages and the letter**: the same paper sky and ink cards; titles are ink; the carrier-pigeon letter is paper with the same halo and hairline over a paper-tinted backdrop.
- **The ink ribbon** (`js/ribbon.js`, started by `js/clouds.js`): one cloud ribbon from under the hero to the footer, drawn to the tastebook. The main ribbon is the reel's grey cloud ribbon: a flat cloud-grey body (`--tb-cloud`) inside an ink hairline, a fine pale speckle, and three contour lines (ink, vermilion, paper) that follow the flow, hug one edge and break off; its width swells and narrows like smoke. It pours out from under the hero and unrolls steadily as you scroll, at about 36% of the screen's width a second: its head follows a point a little below the middle of the screen, and ink that is out stays out. At each seam between sections it sweeps across the open sky in a wave, scroll-linked, and throws off curls from the crests and troughs that unroll with it (two in three blush, one marbled blue with small ink marks, each inside a mist halo and a hairline), sized to the gap so they never cover a heading. Then it runs down the margin, alternating sides; through the Timeline it runs along the flight path instead (see Sweep1). Where it turns out of a margin a drop of ink gathers (0.7 s), pours on a thread (0.42 s), pools (1.6 s), and the thread breaks into beads and draws back (0.9 s), on the reel's timing; on phones the drop lands in the open sky above the next heading. The ribbon and its curls sway all the time, a slow wave travelling along them, and it ends in one large curl over the night footer, whose marbled horizon opens the dark. After a jump (the tree, the End key) it skips ahead so only the last stretch flows in. It is one fixed, screen-sized canvas above the section skies and under their content (`.wrap` is z-index 2), so cards hide it and it shows in the open sky; it never takes clicks, is rebuilt when the page relays out or a persona reorders the sections, hides on project pages, and is drawn whole and still, with the blots already pooled, under prefers-reduced-motion. It replaced three earlier transitions: an image cloud bank, a WebGL liquid-ink layer and a thin pen line.
- **Ambient clouds**: two or so per section, real and ink mixed, drifting gently (CSS, translate only); they pause while their section is off screen and stop under reduced motion.
- **Checks**: the Playwright suite in the Sections session's scratchpad (`ink-rebuild/sections/test/verify.js`) covers the ink cards, planes and sketch lines, the ink ribbon, ambient drift pausing off screen, All work (Start here per persona, shelf counts against the chips, pictures on every card, the quick look with Esc and focus return, See all, filters, the map and its letter, the Pattern1 builds), layout shift and reduced motion, at 1440x900 and 390x844.

## How it behaves

- Scrolling: an IntersectionObserver watches a thin band at 38% of the viewport. The section crossing it becomes the active feature; the tree re-renders with that row marked, and the preview set to `build-N` ("Section N of 7"), where N is the section's position in the current order (in the default order: who I am 1, teaching/research/mentoring 2, research 3, timeline 4, publications and awards 5, all projects 6, off the clock 7). The home is put in that order on load (`reorderHome(currentOrder())` in `js/main.js`), so the page and the tree always agree.
- Project pages: `#/p/<id>` opens one in place, adds a `<id>.part` tab and expands the project in the tree under Research (CADME, caddy, smlibquery, Behavior Search) or under All work › its cluster, with its own Overview / What I built / Media / Links and related sub-features and a "Reading" bar. Closing the tab returns to the same spot on the home page.
- All work: Start here, then a shelf per theme (see "Sections and clouds"). Hover or tap a card for its quick look; open the page from there. The Map toggle shows the crane plot: clicking a crane flies it to you and opens a `<dialog>` letter; Esc or "Fold it back up" closes it and returns focus to the crane.
- ⌘K or Ctrl+K (or the search box) opens the palette: projects, sections, press and actions. Arrow keys, Enter, Esc.
- Phone (under 1000px): the tree becomes a drawer behind the "Tree" button, with the configuration row and a "2-minute tour" button at its top; the tab strip collapses into the top bar; the hero has its own phone layout (see Hero).
- `prefers-reduced-motion` turns off the hero's motion (the balloons, plants and clouds stay still), the scroll reveals (every section renders in its final state), the floating cranes, the crane flight and smooth scrolling.

## Adding a project

1. Add it to `projects.json` (and copy that file to `data/projects.json`).
2. Add `"<id>": { "novelty": n, "creativity": c }` to `data/plot.json` → `points`. A project without a score still gets a page and a shelf card, but no crane on the map. To feature it in Start here, add its id to a set in `data/shelves.json` → `startHere`, with a hook copied from its summary in `hooks`.
3. Put its image in `media/` and a 640px copy in `media/thumbs/` with the same name.
4. More pictures go in `gallery` (the same fields as `media`; `"fit": "contain"` for drawings and panels that must not be cropped). The project page then gets a Media section. Captures are taken at 2x and saved as JPG about 1600px wide and under 400KB; clips are H.264 MP4 of 6 to 10 seconds under 3MB, with a `poster` JPG (and its thumb).
5. The bill of materials row "N projects, plotted below" (`hero.bom` in `data/site.json`) is written out, so update it when the number of projects changes. Every other count (All work, the cluster chips and shelf headings, the tree, the pillar links such as "All 15", the palette) is computed from `projects.json`.
