import * as THREE from 'three'
import { B, DIP, T, book, leftThickness, phase, rightThickness } from './timeline.js'
import { CLOTH, FONTS, PAGE_H as H, PAGE_W as W, cover as coverTex, drawingPage, endpaper, oak, pageEdge, ruleScale, textPage } from './paper.js'
import { FADE, INK, LINE, edgesOf, fadingPaper, inkify } from './ink.js'
import { MODELS } from './models.js'

/**
 * The book of Janelle's work, lying open on an oak desk. Scrolling opens the
 * cover and turns through one spread per paper or patent: the left page says
 * what it is, the right page is the figure as published, and the thing the
 * figure shows stands up off the page — first as white paper outlined in
 * ink, then in colour.
 *
 * A port of the ProcessChamp patent book (React Three Fiber) to plain
 * three.js, so this site keeps to its no-build importmap.
 */

const M = 0.08 // the boards overhang the pages
const NU = 48
const EDGE_K = 3.2

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const smooth = (x) => {
  const k = clamp01(x)
  return k * k * (3 - 2 * k)
}
// stands up past upright and settles back, like card on a pop-up page
const popOut = (p) => {
  const c1 = 1.3
  const q = clamp01(p) - 1
  return 1 + (c1 + 1) * q * q * q + c1 * q * q
}

/** height of the top page above the board, u = 0 at the spine, 1 at the fore-edge */
export function profile(u, t) {
  const s = smooth(u / 0.16)
  return t - DIP * (1 - s) * (1 - s) + 0.006 * Math.sin(Math.PI * u)
}

/** where on a right-hand page (in page fractions) a point sits, in book space */
const onPage = (fu, fv, k) => new THREE.Vector3(fu * W, B + profile(fu, rightThickness(k)), -H / 2 + fv * H)

function surface(t) {
  const pos = []
  const uv = []
  const idx = []
  for (let i = 0; i <= NU; i++) {
    const u = i / NU
    const x = u * W
    const y = B + profile(u, t)
    pos.push(x, y, -H / 2, x, y, H / 2)
    uv.push(u, 1, u, 0)
  }
  for (let i = 0; i < NU; i++) {
    const a = i * 2
    idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** head, tail and fore-edge of a block of pages, with the page lines on them */
function block(t) {
  const pos = []
  const nor = []
  const uv = []
  const tri = (a, b, c, n, ua, ub, uc) => {
    pos.push(...a, ...b, ...c)
    nor.push(...n, ...n, ...n)
    uv.push(...ua, ...ub, ...uc)
  }
  for (let i = 0; i < NU; i++) {
    const u0 = i / NU
    const u1 = (i + 1) / NU
    const x0 = u0 * W
    const x1 = u1 * W
    const y0 = B + profile(u0, t)
    const y1 = B + profile(u1, t)
    for (const side of [1, -1]) {
      const z = (side * H) / 2
      const b0 = [x0, B, z]
      const b1 = [x1, B, z]
      const t0 = [x0, y0, z]
      const t1 = [x1, y1, z]
      const n = [0, 0, side]
      const U = (x, y) => [x / W, y * EDGE_K]
      if (side > 0) {
        tri(b0, b1, t0, n, U(x0, B), U(x1, B), U(x0, y0))
        tri(t0, b1, t1, n, U(x0, y0), U(x1, B), U(x1, y1))
      } else {
        tri(b0, t0, b1, n, U(x0, B), U(x0, y0), U(x1, B))
        tri(t0, t1, b1, n, U(x0, y0), U(x1, y1), U(x1, B))
      }
    }
  }
  const top = B + profile(1, t)
  const U = (z, y) => [z / H, y * EDGE_K]
  tri([W, B, H / 2], [W, B, -H / 2], [W, top, H / 2], [1, 0, 0], U(H / 2, B), U(-H / 2, B), U(H / 2, top))
  tri([W, top, H / 2], [W, B, -H / 2], [W, top, -H / 2], [1, 0, 0], U(H / 2, top), U(-H / 2, B), U(-H / 2, top))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}

/** a left-hand page is a right-hand one mirrored, so its print is mirrored back */
function mirrored(t) {
  const m = t.clone()
  m.repeat.x = -1
  m.offset.x = 1
  m.needsUpdate = true
  return m
}

const paperMat = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0, color: '#ffffff', envMapIntensity: 0.6 })

/* ------------------------------------------------------------------ book */

function makeBook(pages, count, stats) {
  const root = new THREE.Group()
  const edge = pageEdge()
  const cov = coverTex(1024, stats)
  const end = endpaper(512)
  const blank = paperMat(null)
  const cloth = new THREE.MeshStandardMaterial({ color: CLOTH, roughness: 0.82 })
  const coverFace = new THREE.MeshStandardMaterial({ map: cov.map, roughnessMap: cov.pbr, metalnessMap: cov.pbr, roughness: 1, metalness: 1 })
  const inside = new THREE.MeshStandardMaterial({ map: end, roughness: 0.9 })
  const edges = new THREE.MeshStandardMaterial({ map: edge, roughness: 0.92, color: '#ffffff' })
  const spineMat = new THREE.MeshStandardMaterial({ color: CLOTH, roughness: 0.82, side: THREE.DoubleSide })

  const board = new THREE.BoxGeometry(W + M, B, H + M * 2)
  const back = new THREE.Mesh(board, cloth)
  back.position.set((W + M) / 2, B / 2, 0)
  root.add(back)

  const geoms = new Map()
  const geo = (kind, t) => {
    const key = kind + t.toFixed(4)
    if (!geoms.has(key)) geoms.set(key, kind === 's' ? surface(t) : block(t))
    return geoms.get(key)
  }

  const rightBlock = new THREE.Mesh(geo('b', 0.1), edges)
  const rightPage = new THREE.Mesh(geo('s', 0.1), blank)
  rightPage.userData.shadow = 'receive'
  root.add(rightBlock, rightPage)

  const hingeOuter = new THREE.Group()
  hingeOuter.position.set(0, B + T / 2, 0)
  const hinge = new THREE.Group()
  const hingeInner = new THREE.Group()
  hingeInner.position.set(0, -(B + T / 2), 0)
  const front = new THREE.Mesh(board, [cloth, cloth, inside, coverFace, cloth, cloth])
  front.position.set(-(W + M) / 2, B / 2, 0)
  const mirror = new THREE.Group()
  mirror.scale.set(-1, 1, 1)
  const leftBlock = new THREE.Mesh(geo('b', 0.1), edges)
  const leftPage = new THREE.Mesh(geo('s', 0.1), blank)
  leftPage.userData.shadow = 'receive'
  mirror.add(leftBlock, leftPage)
  hingeInner.add(front, mirror)
  hinge.add(hingeInner)
  hingeOuter.add(hinge)
  root.add(hingeOuter)

  const spineGeo = new THREE.BufferGeometry()
  const SN = 24
  spineGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((SN + 1) * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage))
  const sidx = []
  for (let i = 0; i < SN; i++) sidx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3)
  spineGeo.setIndex(sidx)
  const spine = new THREE.Mesh(spineGeo, spineMat)
  spine.visible = false
  root.add(spine)

  const leaf = surface(0.1)
  leaf.attributes.position.setUsage(THREE.DynamicDrawUsage)
  const leafF = paperMat(null)
  leafF.shadowSide = THREE.DoubleSide
  const leafB = paperMat(null)
  leafB.side = THREE.BackSide
  const leafFront = new THREE.Mesh(leaf, leafF)
  const leafBack = new THREE.Mesh(leaf, leafB)
  leafFront.visible = leafBack.visible = false
  root.add(leafFront, leafBack)

  const L = { lt: -1, rt: -1, leafFor: -1 }

  function update() {
    const ph = phase(book.s, count)
    const flipping = ph.flip >= 0
    const k = ph.k
    const lt = leftThickness(k)
    const rt = rightThickness(flipping ? k + 1 : k)
    const rightIdx = flipping ? k + 1 : k
    const yp = B + T / 2
    hinge.rotation.z = -(1 - ph.open) * Math.PI

    if (L.lt !== lt) {
      leftBlock.geometry = geo('b', lt)
      leftPage.geometry = geo('s', lt)
      L.lt = lt
    }
    if (L.rt !== rt) {
      rightBlock.geometry = geo('b', rt)
      rightPage.geometry = geo('s', rt)
      L.rt = rt
    }
    const lp = pages.get(k)
    const rp = pages.get(rightIdx)
    leftPage.material = lp ? lp.leftMat : blank
    rightPage.material = rp ? rp.rightMat : blank

    leafFront.visible = leafBack.visible = flipping
    if (flipping) {
      const from = pages.get(k)
      const to = pages.get(k + 1)
      const fm = from?.right ?? null
      const bm = to?.left ?? null
      if (leafF.map !== fm || leafB.map !== bm || L.leafFor !== k) {
        leafF.map = fm
        leafB.map = bm
        leafF.needsUpdate = leafB.needsUpdate = true
        L.leafFor = k
      }
      const tA = rightThickness(k)
      const tB = leftThickness(k + 1)
      const f = ph.flip
      const g = 0.5 - 0.5 * Math.cos(Math.PI * f)
      const gy = B + tA + (tB - tA) * g - DIP
      const pos = leaf.attributes.position
      for (let i = 0; i <= NU; i++) {
        const u = i / NU
        const rx = u * W
        const ry = profile(u, tA) - (tA - DIP)
        const lx = -u * W
        const ly = profile(u, tB) - (tB - DIP)
        const aR = Math.atan2(ry, rx || 1e-6)
        const aL = Math.atan2(ly, lx || -1e-6)
        const rR = Math.hypot(rx, ry)
        const rL = Math.hypot(lx, ly)
        // the fore-edge leads on the way up and trails on the way down
        const e = clamp01(g + 0.24 * Math.sin(Math.PI * g) * (u - 0.35))
        const a = aR + (aL - aR) * e
        const r = rR + (rL - rR) * e
        // paper has a little stiffness: it bows as it goes over
        const bow = Math.sin(Math.PI * g) * Math.sin(Math.PI * u) * 0.08
        const x = Math.cos(a) * r - Math.sin(a) * bow
        const y = gy + Math.sin(a) * r + Math.cos(a) * bow + 0.0015
        pos.setXYZ(i * 2, x, y, -H / 2)
        pos.setXYZ(i * 2 + 1, x, y, H / 2)
      }
      pos.needsUpdate = true
      leaf.computeVertexNormals()
      leaf.computeBoundingSphere()
    }

    // the cloth between the boards, only there while the book is closing
    const phi = -(1 - ph.open) * Math.PI
    spine.visible = phi < -0.01
    if (spine.visible) {
      const p = spineGeo.attributes.position
      for (let i = 0; i <= SN; i++) {
        const a = -Math.PI / 2 + (phi * i) / SN
        p.setXYZ(i * 2, Math.cos(a) * yp, yp + Math.sin(a) * yp, -H / 2 - M)
        p.setXYZ(i * 2 + 1, Math.cos(a) * yp, yp + Math.sin(a) * yp, H / 2 + M)
      }
      p.needsUpdate = true
      spineGeo.computeVertexNormals()
      spineGeo.computeBoundingSphere()
    }
  }

  return { root, update, paperMat }
}

/* ------------------------------------------------------------------ desk */

function cyl(rt, rb, h, seg, pos) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg)
  g.translate(...pos)
  return g
}

function makeDesk(px) {
  const root = new THREE.Group()
  const wood = oak(px)
  const tile = 9
  wood.map.repeat.set(60 / tile, 60 / tile)
  wood.normal.repeat.set(60 / tile, 60 / tile)
  const top = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshStandardMaterial({ map: wood.map, normalMap: wood.normal, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.52, metalness: 0, envMapIntensity: 0.7 })
  )
  top.rotation.set(-Math.PI / 2, 0, 0.04)
  top.position.y = -0.001
  top.userData.shadow = 'receive'
  root.add(top)

  // a 300 mm steel rule, left of the book
  const rule = new THREE.Group()
  rule.position.set(-4.35, 0.008, 0.6)
  rule.rotation.y = 1.38
  const face = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.36), new THREE.MeshStandardMaterial({ map: ruleScale(), roughness: 0.32, metalness: 0.95 }))
  face.rotation.x = -Math.PI / 2
  face.position.y = 0.008
  const bar = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.014, 0.36), new THREE.MeshStandardMaterial({ color: '#9aa3ad', roughness: 0.34, metalness: 1 }))
  rule.add(face, bar)
  root.add(rule)

  // a drafting pencil across the desk to the right
  const pencil = new THREE.Group()
  pencil.position.set(4.15, 0.058, 1.1)
  pencil.rotation.set(Math.PI / 2, 0, 0.62)
  const steel = new THREE.MeshStandardMaterial({ color: '#9aa3ad', roughness: 0.3, metalness: 1 })
  pencil.add(
    new THREE.Mesh(cyl(0.055, 0.055, 1.6, 6, [0, 0.8, 0]), new THREE.MeshStandardMaterial({ color: '#1e1b2e', roughness: 0.38, metalness: 0.2 })),
    new THREE.Mesh(cyl(0.057, 0.057, 0.04, 6, [0, 1.42, 0]), new THREE.MeshStandardMaterial({ color: '#c8492a', roughness: 0.35, metalness: 0.3 })),
    new THREE.Mesh(cyl(0.052, 0.052, 0.42, 20, [0, -0.21, 0]), steel),
    new THREE.Mesh(cyl(0.052, 0.022, 0.2, 20, [0, -0.52, 0]), steel),
    new THREE.Mesh(cyl(0.006, 0.006, 0.09, 8, [0, -0.66, 0]), new THREE.MeshStandardMaterial({ color: '#c2c8cf', roughness: 0.25, metalness: 1 })),
    new THREE.Mesh(cyl(0.06, 0.06, 0.14, 20, [0, 1.62, 0]), new THREE.MeshStandardMaterial({ color: '#b4bcc5', roughness: 0.22, metalness: 1 }))
  )
  root.add(pencil)
  return root
}

/** A room for the metal to reflect: a window to the left, a softbox overhead. */
function studio(renderer, resolution) {
  const env = new THREE.Scene()
  const dome = new THREE.SphereGeometry(30, 32, 16)
  const pos = dome.attributes.position
  const col = new Float32Array(pos.count * 3)
  const top = new THREE.Color('#e9e4dc')
  const low = new THREE.Color('#4a3d30')
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    c.copy(low).lerp(top, THREE.MathUtils.smoothstep(pos.getY(i) / 30, -0.3, 0.6))
    col.set([c.r, c.g, c.b], i * 3)
  }
  dome.setAttribute('color', new THREE.BufferAttribute(col, 3))
  env.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })))
  const panel = (color, intensity, p, r, s) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide, toneMapped: false }))
    m.position.set(...p)
    m.rotation.set(...r)
    m.scale.set(...s)
    env.add(m)
  }
  panel('#fff6ea', 4, [0, 14, 0], [Math.PI / 2, 0, 0], [14, 10, 1])
  panel('#f3f7ff', 6, [-16, 6, 2], [0, Math.PI / 2, 0], [10, 7, 1])
  panel('#ffe3c2', 1.2, [16, 4, -4], [0, -Math.PI / 2, 0], [14, 5, 1])
  const pm = new THREE.PMREMGenerator(renderer)
  const rt = pm.fromScene(env, 0.02, 0.1, 100, { size: resolution })
  pm.dispose()
  return rt.texture
}

/* ------------------------------------------------------------------ pages */

function pagePrinter(entries, images, px) {
  const cache = new Map()
  let ready = false
  const load = document.fonts ? Promise.all(FONTS.map((f) => document.fonts.load(f))) : Promise.resolve()
  Promise.race([load, new Promise((r) => setTimeout(r, 2500))]).then(() => (ready = true))
  return {
    get(i) {
      if (!ready || i < 0 || i >= entries.length || !images[i]) return null
      let p = cache.get(i)
      if (!p) {
        const d = drawingPage(images[i], entries[i], i * 2 + 2, px)
        const t = textPage(entries[i], i * 2 + 1, entries.length, px)
        const left = mirrored(t.map)
        const rect = [d.figure[0], 1 - d.figure[1], d.size[0] / 2, d.size[1] / 2]
        p = { right: d.map, left, ink: d.ink, figure: d.figure, size: d.size, rightMat: fadingPaper(d.map, rect), leftMat: paperMat(left) }
        cache.set(i, p)
      }
      return p
    },
    has: (i) => cache.has(i),
    get ready() {
      return ready
    },
  }
}

/* ------------------------------------------------------------------ pop-up */

const box3 = new THREE.Box3()
const part = new THREE.Box3()
const v3 = new THREE.Vector3()

/**
 * Build a model for spread i, on the figure it was drawn from. Models either
 * fit themselves to the page (scaled to the figure's area, turned to `rot`)
 * or, with `onFigure`, are laid out in the figure's own coordinates so each
 * part stands on the line that drew it.
 */
function buildPopUp(entry, page, k, planes) {
  const spec = MODELS[entry.model]
  const fw = page.size[0] * W
  const fh = page.size[1] * H
  const made = spec.build({ fw, fh })
  const outer = new THREE.Group()
  const turn = new THREE.Group()
  const inner = new THREE.Group()
  inner.add(made.group)
  turn.add(inner)
  outer.add(turn)
  const at = onPage(page.figure[0], page.figure[1], k)

  let scale = 1
  made.group.updateWorldMatrix(true, true)
  box3.makeEmpty()
  made.group.traverse((c) => {
    if (!c.isMesh || c.userData.shadow === 'none' || c.userData.noFit) return
    if (!c.geometry.boundingBox) c.geometry.computeBoundingBox()
    box3.union(part.copy(c.geometry.boundingBox).applyMatrix4(c.matrixWorld))
  })
  const size = box3.getSize(v3).clone()
  const rot = spec.rot || 0
  if (!spec.onFigure) {
    const c = Math.abs(Math.cos(rot))
    const s = Math.abs(Math.sin(rot))
    const wx = c * size.x + s * size.z
    const wz = s * size.x + c * size.z
    const area = [W * 0.8, H * 0.56]
    scale = Math.min(area[0] / wx, area[1] / wz, (spec.maxHeight ?? 1.6) / Math.max(size.y, 1e-3)) * (spec.fit ?? 1)
    inner.position.set(-(box3.min.x + box3.max.x) / 2, 0, -(box3.min.z + box3.max.z) / 2)
  }
  const height = box3.max.y * scale
  const c = Math.abs(Math.cos(rot))
  const s = Math.abs(Math.sin(rot))
  const footprint = [(c * size.x + s * size.z) * scale, (s * size.x + c * size.z) * scale]

  // ink outlines and paper on every part
  made.group.traverse((m) => {
    if (!m.isMesh) return
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    for (const mat of mats) {
      inkify(mat)
      mat.clippingPlanes = planes
      mat.clipShadows = true
    }
    if (m.userData.shadow !== 'none') {
      m.castShadow = true
      m.receiveShadow = true
    }
    if (!m.userData.noEdges) m.add(new THREE.LineSegments(edgesOf(m.geometry), LINE))
  })

  return { outer, turn, made, at, scale, rot, height, footprint }
}

/* ------------------------------------------------------------------ scene */

export function createBook(canvasEl, entries, { stats = '', onReady, onCallouts } = {}) {
  const q = new URLSearchParams(location.search).get('quality')
  const forced = q === 'high' ? 2 : q === 'medium' ? 1 : q === 'low' ? 0 : null
  const low = window.innerWidth < 900 || window.matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.hardwareConcurrency ?? 8) <= 4
  let tier = forced ?? (low ? 0 : 2)

  const renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, powerPreference: 'high-performance', alpha: false })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, tier ? 1.75 : 1.5))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.62
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.localClippingEnabled = true
  renderer.shadowMap.enabled = tier >= 1
  renderer.shadowMap.type = THREE.PCFSoftShadowMap

  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#1e1712')
  scene.environment = studio(renderer, tier ? 256 : 128)
  scene.add(new THREE.HemisphereLight('#f4efe6', '#5b4834', 0.45))
  const key = new THREE.SpotLight('#fff1dc', 2.7, 0, 0.56, 0.85, 0)
  key.position.set(-4.6, 10.5, 2.6)
  key.target.position.set(0.9, 0, 0.2)
  key.castShadow = tier >= 1
  key.shadow.mapSize.set(tier >= 2 ? 2048 : 1024, tier >= 2 ? 2048 : 1024)
  key.shadow.bias = -0.00012
  key.shadow.normalBias = 0.012
  key.shadow.camera.near = 4
  key.shadow.camera.far = 22
  scene.add(key, key.target)
  const fill = new THREE.DirectionalLight('#e6e9ee', 0.3)
  fill.position.set(8, 6, -6)
  scene.add(fill)

  const camera = new THREE.PerspectiveCamera(28, 1, 0.3, 80)
  camera.position.set(3.6, 7.2, 7.8)

  const desk = makeDesk(tier >= 2 ? 2048 : 1024)
  scene.add(desk)

  const count = entries.length
  const images = new Array(count).fill(null)
  entries.forEach((e, i) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => (images[i] = img)
    img.src = e.sheet
  })
  const pages = pagePrinter(entries, images, tier >= 2 ? 1536 : tier ? 1024 : 768)
  const theBook = makeBook(pages, count, stats)
  scene.add(theBook.root)

  // the figure's ink lifting off the page
  const liftMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0, toneMapped: true })
  const lift = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), liftMat)
  lift.rotation.x = -Math.PI / 2
  lift.renderOrder = 5
  lift.visible = false
  scene.add(lift)

  const planes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)]
  const popups = new Map()
  let current = -1
  let shown = null

  // shadows and metal for whatever has been added since
  const tune = () =>
    scene.traverse((o) => {
      if (!o.isMesh || o.userData.tuned) return
      o.userData.tuned = true
      const m = o.material
      if (!m || Array.isArray(m) || !m.isMeshStandardMaterial) return
      if (m.metalness >= 0.5 && m.envMapIntensity === 1) m.envMapIntensity = 1 + m.metalness * 1.5
      const want = o.userData.shadow
      if (!renderer.shadowMap.enabled || want === 'none') return
      if (want === 'receive') {
        o.receiveShadow = true
        return
      }
      if (m.transparent && m.opacity < 0.9) return
      o.castShadow = true
      o.receiveShadow = true
    })
  tune()

  // camera rig state
  const pos = new THREE.Vector3()
  const tgt = new THREE.Vector3()
  const look = new THREE.Vector3(1.5, 0, 0)
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  const pointer = { x: 0, y: 0 }
  window.addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1
    pointer.y = -(e.clientY / window.innerHeight) * 2 + 1
  })

  let width = 1
  let height = 1
  function resize() {
    width = canvasEl.clientWidth || window.innerWidth
    height = canvasEl.clientHeight || window.innerHeight
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize', resize)

  function rig(dt, ph, model) {
    const aspect = width / Math.max(1, height)
    const narrow = aspect < 1.1
    // a long lens, like a product shot; the frame is shifted (not the camera
    // turned) so the book clears the card: right of it on a wide screen,
    // above it on a phone
    const fov = narrow ? 40 : aspect < 1.45 ? 32 : 28
    const ox = narrow ? 0 : -0.15 * width
    const oy = narrow ? 0.2 * height : 0
    const v = camera.view
    if (camera.fov !== fov || !v || v.offsetX !== ox || v.offsetY !== oy || v.fullWidth !== width || v.fullHeight !== height) {
      camera.fov = fov
      camera.setViewOffset(width, height, ox, oy, width, height)
      camera.updateProjectionMatrix()
    }
    const r = ph.rise
    const e = r * r * (3 - 2 * r)
    const coverPos = narrow ? V(2.2, 9.6, 9.0) : V(3.6, 7.2, 7.8)
    const coverTgt = narrow ? V(1.6, 0, 0.9) : V(1.4, 0, 0.3)
    const readPos = narrow ? V(1.6, 11.5, 9.2) : V(0.4, 9.4, 7.6)
    const readTgt = narrow ? V(1.5, 0, 1.0) : V(0.1, 0, 0.45)
    pos.lerpVectors(coverPos, readPos, ph.open)
    tgt.lerpVectors(coverTgt, readTgt, ph.open)
    if (model && e > 0) {
      const h = model.height
      // back far enough to take in the footprint and the height, at about 30 degrees
      const span = Math.max(model.footprint[0], model.footprint[1] * 0.85, h * 1.6)
      const d = (narrow ? 2.35 : 1.75) * span + 0.9
      a.set(model.at.x, model.at.y + h * 0.34, model.at.z + 0.12)
      b.set(model.at.x + d * 0.16, model.at.y + h * 0.34 + d * 0.5, model.at.z + 0.12 + d * 0.85)
      pos.lerp(b, e)
      tgt.lerp(a, e)
    }
    pos.x += pointer.x * 0.35
    pos.y += pointer.y * 0.2
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 6)
    camera.position.lerp(pos, k)
    look.lerp(tgt, k)
    camera.lookAt(look)
  }

  let active = true
  let raf = 0
  let last = performance.now()
  let slow = 0
  let readySent = false
  const clock = { t: 0 }
  const tmpV = new THREE.Vector3()

  function frame(now) {
    raf = requestAnimationFrame(frame)
    if (!active) return
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    clock.t += dt
    // the page follows the wheel, softly
    book.s += (book.target - book.s) * (1 - Math.exp(-dt * 4.5))
    const ph = phase(book.s, count)
    const showing = ph.flip >= 0 ? ph.k + 1 : ph.k
    const rise = ph.flip >= 0 ? 0 : ph.rise

    // print ahead
    if (pages.ready) {
      for (const i of [showing, showing + 1, showing - 1, showing + 2]) {
        if (i >= 0 && i < count && !pages.has(i) && images[i]) {
          pages.get(i)
          break
        }
      }
    }

    // the model that belongs to the right-hand page
    const page = pages.get(showing)
    if (showing !== current && page) {
      if (shown) scene.remove(shown.outer)
      let p = popups.get(showing)
      if (!p) {
        p = buildPopUp(entries[showing], page, showing, planes)
        popups.set(showing, p)
      }
      shown = p
      scene.add(p.outer)
      current = showing
      tune()
    }

    if (shown) {
      const pop = popOut((rise - 0.08) / 0.42)
      const paper = 1 - smooth((rise - 0.5) / 0.42)
      shown.outer.visible = rise > 0.08
      shown.outer.position.copy(shown.at)
      shown.outer.position.y += 0.002
      shown.turn.rotation.y = shown.rot
      shown.turn.scale.set(shown.scale, shown.scale * Math.max(0.03, pop), shown.scale)
      INK.value = paper
      LINE.opacity = paper * 0.9
      LINE.visible = paper > 0.01
      planes[0].constant = -shown.at.y
      shown.made.update?.(clock.t, rise, paper)
    }

    // the ink lifts as a film and dissolves; the print it leaves fades to a ghost
    FADE.value = 0.62 * smooth(rise / 0.2)
    if (page) {
      if (liftMat.map !== page.ink) {
        liftMat.map = page.ink
        liftMat.needsUpdate = true
      }
      const al = smooth(rise / 0.05) * (1 - smooth((rise - 0.1) / 0.24))
      liftMat.opacity = al * 0.95
      lift.visible = al > 0.01
      const [fu, fv] = page.figure
      const up = 0.36 * smooth(rise / 0.42)
      lift.position.set(fu * W, B + profile(fu, rightThickness(showing)) + 0.004 + up, -H / 2 + fv * H)
      const grow = 1 + 0.05 * smooth(rise / 0.4)
      lift.scale.set(page.size[0] * W * grow, page.size[1] * H * grow, 1)
    } else lift.visible = false

    theBook.update()
    rig(dt, { ...ph, rise }, shown && rise > 0 ? shown : null)
    renderer.render(scene, camera)

    // where the model's labelled parts are on screen, for the callouts
    if (onCallouts) {
      const out = []
      const anchors = shown?.made.anchors
      const live = shown && rise > 0.6 && INK.value < 0.35
      if (anchors && live) {
        for (const [key, obj] of Object.entries(anchors)) {
          let vis = true
          for (let o = obj; o; o = o.parent) if (!o.visible) vis = false
          obj.getWorldPosition(tmpV).project(camera)
          out.push({ key, x: (tmpV.x * 0.5 + 0.5) * width, y: (-tmpV.y * 0.5 + 0.5) * height, visible: vis && tmpV.z < 1 })
        }
      }
      onCallouts(current, out)
    }

    if (!readySent && pages.ready && pages.has(0)) {
      readySent = true
      onReady?.()
    }
    // a phone that cannot keep up gets fewer pixels, then no shadows
    slow = dt > 0.05 ? slow + 1 : Math.max(0, slow - 1)
    if (slow > 90 && forced === null) {
      slow = 0
      const pr = renderer.getPixelRatio()
      if (pr > 1) renderer.setPixelRatio(Math.max(1, pr - 0.25))
      else if (renderer.shadowMap.enabled) {
        renderer.shadowMap.enabled = false
        key.castShadow = false
        scene.traverse((o) => o.material && (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.needsUpdate = true)))
      }
    }
  }
  raf = requestAnimationFrame(frame)

  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') window.__book = { renderer, scene, camera, book, pages, clock }

  return {
    setActive(v) {
      active = v
      last = performance.now()
    },
    dispose() {
      cancelAnimationFrame(raf)
      renderer.dispose()
    },
  }
}
