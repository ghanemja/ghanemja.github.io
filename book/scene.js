import * as THREE from 'three'
import { B, DIP, T, book, leftThickness, phase, rightThickness } from './timeline.js?v=36'
import { CLOTH, FONTS, PAGE_H as H, PAGE_W as W, cover as coverTex, drawingPage, endpaper, oak, pageEdge, paperTooth, ruleScale, textPage } from './paper.js?v=36'
import { FADE, INK, LINE, edgesOf, fadingPaper, inkify } from './ink.js?v=36'
import { MODELS } from './models.js?v=36'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'

/** the grade: warm highlights, cool shadows, a vignette and a little film grain */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAspect: { value: 1.6 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uAspect; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299,0.587,0.114));
      // split tone: teal-violet in the shadows, amber in the highlights
      vec3 shadow = vec3(0.97, 0.98, 1.03);
      vec3 high = vec3(1.03, 1.0, 0.95);
      c *= mix(shadow, high, smoothstep(0.08, 0.75, l));
      // a gentle S-curve for contrast
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.35);
      // vignette
      vec2 q = vUv - 0.5; q.x *= uAspect;
      c *= mix(1.0, 0.88, smoothstep(0.7, 1.3, length(q)));
      // grain
      gl_FragColor = vec4(c, 1.0);
    }`,
}

/** brushed-metal grain: fine streaks for the roughness and bump of every metal part */
let brushed = null
function brushedMap() {
  if (brushed) return brushed
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')
  g.fillStyle = 'rgb(200,200,200)'
  g.fillRect(0, 0, 512, 512)
  let seed = 11
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 2600; i++) {
    const v = 150 + r() * 105
    g.fillStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.35})`
    g.fillRect(r() * 512, r() * 512, 40 + r() * 220, 1)
  }
  brushed = new THREE.CanvasTexture(c)
  brushed.wrapS = brushed.wrapT = THREE.RepeatWrapping
  brushed.repeat.set(3, 3)
  return brushed
}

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

const paperMat = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0, color: '#ffffff', envMapIntensity: 0.6, normalMap: paperTooth(), normalScale: new THREE.Vector2(0.45, 0.45) })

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

/** A leather desk blotter: dark green hide, a darker border and a stitched seam. */
function leather(px = 1024) {
  const w = px
  const h = Math.round(px * 0.69)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  g.clearRect(0, 0, w, h)
  const band = w * 0.045
  g.fillStyle = 'rgba(25,14,8,0.45)'
  g.fillRect(0, 0, w, band)
  g.fillRect(0, h - band, w, band)
  g.fillRect(0, 0, band, h)
  g.fillRect(w - band, 0, band, h)
  // stitching just inside the border
  g.strokeStyle = 'rgba(214,190,140,0.75)'
  g.lineWidth = Math.max(1.5, w / 600)
  g.setLineDash([w / 120, w / 180])
  const sx = band * 0.55
  g.strokeRect(sx, sx, w - sx * 2, h - sx * 2)
  g.setLineDash([])
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/**
 * The desk: a walnut top with its front edge in view and the dark room below
 * it, a leather blotter under the book, and what a researcher keeps on a desk.
 */
const DESK_Y = -0.03
const at3 = (m, x, y, z) => {
  m.position.set(x, y, z)
  return m
}
function makeDesk(px) {
  const root = new THREE.Group()
  const wood = oak(px, {
    planks: 3,
    joints: false,
    period: [10, 8],
    base: [
      [92, 58, 38],
      [84, 52, 33],
      [98, 63, 41],
    ],
  })
  const W = 18
  const D = 10.2
  const z0 = -6.4 // back edge
  const zF = z0 + D // front edge, in front of the reader
  wood.map.repeat.set(1, 1)
  wood.normal.repeat.set(1, 1)
  const woodMat = new THREE.MeshPhysicalMaterial({ map: wood.map, normalMap: wood.normal, normalScale: new THREE.Vector2(0.25, 0.25), roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.32, metalness: 0, envMapIntensity: 0.8 })
  // swap in the photo-scanned walnut veneer once it has loaded (Poly Haven, CC0)
  const tl = new THREE.TextureLoader()
  const veneer = (file, srgb, rep) => {
    const t = tl.load(file)
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(...rep)
    t.center.set(0.5, 0.5)
    t.rotation = Math.PI / 2 // grain along the desk
    t.anisotropy = 16
    return t
  }
  const wrep = [1.4, 2.4]
  Promise.all(['walnut_diff', 'walnut_nor', 'walnut_rough'].map((f, i) => new Promise((ok) => {
    const t = veneer(`book/textures/${f}.jpg`, i === 0, wrep)
    t.image ? ok(t) : (t.onUpdate = null, setTimeout(() => ok(t), 0))
  }))).then(([map, nor, rough]) => {
    woodMat.map = map
    woodMat.normalMap = nor
    woodMat.normalScale.set(0.6, 0.6)
    woodMat.roughnessMap = rough
    woodMat.roughness = 1
    woodMat.clearcoat = 0.6
    woodMat.clearcoatRoughness = 0.18
    woodMat.color.set('#ffffff')
    woodMat.needsUpdate = true
  })
  const top = new THREE.Mesh(new THREE.PlaneGeometry(W, D), woodMat)
  top.rotation.x = -Math.PI / 2
  top.position.set(0.5, DESK_Y, z0 + D / 2)
  top.userData.shadow = 'receive'
  root.add(top)
  // the thickness of the top, its rounded front edge, and the apron under it
  const edgeMat = new THREE.MeshPhysicalMaterial({ color: '#4a2d1c', roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.35 })
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W, 0.42, D), edgeMat)
  slab.position.set(0.5, DESK_Y - 0.22, z0 + D / 2)
  root.add(slab)
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, W, 32), edgeMat)
  nose.rotation.z = Math.PI / 2
  nose.position.set(0.5, DESK_Y - 0.22, zF)
  root.add(nose)
  const apron = new THREE.Mesh(new THREE.BoxGeometry(W - 1.6, 1.2, 0.2), new THREE.MeshStandardMaterial({ color: '#2e1c12', roughness: 0.6 }))
  apron.position.set(0.5, DESK_Y - 1.1, zF - 0.6)
  root.add(apron)
  // the floor, far below
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: '#b9a58c', roughness: 0.9 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -9
  floor.userData.shadow = 'receive'
  root.add(floor)

  // the blotter under the book
  // real leather (Poly Haven, CC0), with the stitched border laid over it
  const lrep = (t, srgb) => {
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(2.2, 1.5)
    t.anisotropy = 8
    return t
  }
  const leatherTop = new THREE.MeshStandardMaterial({
    map: lrep(tl.load('book/textures/leather_diff.jpg'), true),
    normalMap: lrep(tl.load('book/textures/leather_nor.jpg')),
    roughnessMap: lrep(tl.load('book/textures/leather_rough.jpg')),
    color: '#8a6a5a',
    roughness: 1,
    envMapIntensity: 0.6,
  })
  const stitch = new THREE.Mesh(new THREE.PlaneGeometry(7.7, 5.3), new THREE.MeshStandardMaterial({ map: leather(), transparent: true, roughness: 0.7, depthWrite: false }))
  stitch.rotation.x = -Math.PI / 2
  stitch.position.set(0, -0.0015, 0.05)
  stitch.userData.shadow = 'receive'
  root.add(stitch)
  const mat = new THREE.Mesh(new THREE.BoxGeometry(7.7, 0.028, 5.3), [
    new THREE.MeshStandardMaterial({ color: '#3a2418', roughness: 0.7 }),
    new THREE.MeshStandardMaterial({ color: '#3a2418', roughness: 0.7 }),
    leatherTop,
    new THREE.MeshStandardMaterial({ color: '#3a2418', roughness: 0.7 }),
    new THREE.MeshStandardMaterial({ color: '#3a2418', roughness: 0.7 }),
    new THREE.MeshStandardMaterial({ color: '#3a2418', roughness: 0.7 }),
  ])
  mat.position.set(0, DESK_Y + 0.014 - 0.0, 0.05)
  mat.position.y = -0.016
  mat.userData.shadow = 'receive'
  root.add(mat)

  // a 300 mm steel rule, off the blotter to the left
  const rule = new THREE.Group()
  rule.position.set(-4.45, DESK_Y + 0.008, 0.9)
  rule.rotation.y = 1.42
  const face = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.36), new THREE.MeshStandardMaterial({ map: ruleScale(), roughness: 0.32, metalness: 0.95 }))
  face.rotation.x = -Math.PI / 2
  face.position.y = 0.008
  const bar = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.014, 0.36), new THREE.MeshStandardMaterial({ color: '#9aa3ad', roughness: 0.34, metalness: 1 }))
  rule.add(face, bar)
  root.add(rule)

  // a drafting pencil on the blotter, to the right
  const pencil = new THREE.Group()
  pencil.position.set(4.25, DESK_Y + 0.058, 0.4)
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

  // a stoneware mug of coffee on a cork coaster, back right, still steaming
  const mug = new THREE.Group()
  mug.position.set(5.0, DESK_Y, -2.0)
  const ctex = (w, h, draw) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    draw(c.getContext('2d'), w, h)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }
  let ps = 5
  const pr = () => ((ps = (ps * 16807) % 2147483647) / 2147483647)
  const cork = ctex(512, 512, (g, w, h) => {
    g.fillStyle = '#b48a5a'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 7000; i++) {
      const v = pr()
      g.fillStyle = v > 0.6 ? `rgba(90,58,30,${0.25 + pr() * 0.4})` : `rgba(230,200,150,${0.15 + pr() * 0.3})`
      g.beginPath()
      g.arc(pr() * w, pr() * h, 0.6 + pr() * 2.4, 0, Math.PI * 2)
      g.fill()
    }
  })
  const coaster = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.06, 64), [
    new THREE.MeshStandardMaterial({ color: '#9c7448', roughness: 0.95 }),
    new THREE.MeshStandardMaterial({ map: cork, roughness: 0.95 }),
    new THREE.MeshStandardMaterial({ color: '#9c7448', roughness: 0.95 }),
  ])
  coaster.position.y = 0.03
  mug.add(coaster)
  // speckled stoneware: a warm white glaze with iron flecks, darker at the foot
  const speck = ctex(1024, 512, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h)
    grd.addColorStop(0, '#efe9dd')
    grd.addColorStop(0.82, '#e7dfcf')
    grd.addColorStop(0.9, '#b9a184')
    grd.addColorStop(1, '#9d8366')
    g.fillStyle = grd
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(80,55,35,${0.25 + pr() * 0.5})`
      g.beginPath()
      g.arc(pr() * w, pr() * h * 0.86, 0.5 + pr() * 1.6, 0, Math.PI * 2)
      g.fill()
    }
  })
  speck.wrapS = THREE.RepeatWrapping
  const R = 0.56
  const Hm = 1.36
  const y0 = 0.06
  const prof = [
    [0, 0],
    [R * 0.78, 0],
    [R * 0.84, 0.02],
    [R * 0.86, 0.06],
    [R * 0.95, 0.12],
    [R, 0.26],
    [R * 1.01, Hm * 0.6],
    [R, Hm - 0.04],
    [R - 0.015, Hm],
    [R - 0.05, Hm],
    [R - 0.065, Hm - 0.03],
    [R - 0.07, Hm * 0.6],
    [R - 0.1, 0.22],
    [0, 0.18],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const glaze = new THREE.MeshPhysicalMaterial({ map: speck, roughness: 0.35, clearcoat: 0.9, clearcoatRoughness: 0.12, sheen: 0 })
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 72), glaze)
  body.position.y = y0
  mug.add(body)
  // the handle: one bent loop of clay, thicker where it joins
  const hc = new THREE.CatmullRomCurve3([
    new THREE.Vector3(R - 0.02, y0 + Hm * 0.82, 0),
    new THREE.Vector3(R + 0.28, y0 + Hm * 0.86, 0),
    new THREE.Vector3(R + 0.42, y0 + Hm * 0.6, 0),
    new THREE.Vector3(R + 0.3, y0 + Hm * 0.3, 0),
    new THREE.Vector3(R - 0.02, y0 + Hm * 0.26, 0),
  ])
  const handle = new THREE.Mesh(new THREE.TubeGeometry(hc, 48, 0.07, 14, false), new THREE.MeshPhysicalMaterial({ color: '#ece5d8', roughness: 0.35, clearcoat: 0.9, clearcoatRoughness: 0.12 }))
  handle.scale.z = 0.75
  mug.add(handle)
  // coffee with a ring of crema and a few bubbles
  const crema = ctex(512, 512, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2)
    grd.addColorStop(0, '#3b200f')
    grd.addColorStop(0.55, '#5a3218')
    grd.addColorStop(0.85, '#a8723f')
    grd.addColorStop(1, '#c79a63')
    g.fillStyle = grd
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 260; i++) {
      const a = pr() * Math.PI * 2
      const r = (0.62 + pr() * 0.36) * (w / 2)
      g.strokeStyle = `rgba(230,200,160,${0.2 + pr() * 0.3})`
      g.lineWidth = 1
      g.beginPath()
      g.arc(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 1 + pr() * 3, 0, Math.PI * 2)
      g.stroke()
    }
  })
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(R - 0.068, 64), new THREE.MeshPhysicalMaterial({ map: crema, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }))
  coffee.rotation.x = -Math.PI / 2
  coffee.position.y = y0 + Hm - 0.16
  mug.add(coffee)
  // steam: soft wisps that rise, sway and thin out
  const wisp = ctex(128, 256, (g, w, h) => {
    for (let i = 0; i < 40; i++) {
      const y = h - (i / 40) * h
      const x = w / 2 + Math.sin(i * 0.5) * 18 * (i / 40)
      const r = 10 + (i / 40) * 28
      const grd = g.createRadialGradient(x, y, 0, x, y, r)
      grd.addColorStop(0, `rgba(255,255,255,${0.09 * (1 - i / 45)})`)
      grd.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = grd
      g.fillRect(x - r, y - r, r * 2, r * 2)
    }
  })
  const steam = [0, 1, 2].map((i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.5), new THREE.MeshBasicMaterial({ map: wisp, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending }))
    m.userData.shadow = 'none'
    m.userData.phase = i / 3
    mug.add(m)
    return m
  })
  mug.rotation.y = -0.5
  root.add(mug)

  // reading glasses, folded, front right
  const specs = new THREE.Group()
  specs.position.set(4.7, DESK_Y + 0.06, 2.0)
  specs.rotation.y = 0.35
  const frame = new THREE.MeshPhysicalMaterial({ color: '#2b1d16', roughness: 0.3, clearcoat: 0.8 })
  const lens = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.02, transmission: 0.95, thickness: 0.02, transparent: true, opacity: 0.35, ior: 1.5 })
  for (const sx of [-0.42, 0.42]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.035, 10, 40), frame)
    rim.rotation.x = -Math.PI / 2 + 0.25
    rim.position.set(sx, 0.08, 0)
    rim.scale.set(1, 0.8, 1)
    specs.add(rim)
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.31, 32), lens)
    glass.rotation.x = -Math.PI / 2 + 0.25
    glass.position.set(sx, 0.08, 0)
    glass.scale.set(1, 0.8, 1)
    glass.userData.shadow = 'none'
    specs.add(glass)
  }
  const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 8, 16, Math.PI), frame)
  bridge.position.set(0, 0.14, -0.03)
  bridge.rotation.x = -0.2
  specs.add(bridge)
  for (const sx of [-0.72, 0.72]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.2, 8), frame)
    arm.rotation.set(0, 0, Math.PI / 2)
    arm.position.set(sx * 0.15, 0.05, sx > 0 ? -0.22 : -0.3)
    specs.add(arm)
  }
  root.add(specs)

  // a stack of hardbacks, back left: cloth boards, rounded spines, gold titles
  const books = new THREE.Group()
  books.position.set(-5.6, DESK_Y, -2.0)
  books.rotation.y = 0.16
  const edge = pageEdge()
  const clothTex = (col, title, sub) => {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 680
    const g = c.getContext('2d')
    g.fillStyle = col
    g.fillRect(0, 0, 512, 680)
    let cs = 7
    const cr = () => ((cs = (cs * 16807) % 2147483647) / 2147483647)
    for (let y = 0; y < 680; y += 2) {
      g.fillStyle = `rgba(255,255,255,${0.02 + cr() * 0.03})`
      g.fillRect(0, y, 512, 1)
    }
    for (let x = 0; x < 512; x += 2) {
      g.fillStyle = `rgba(0,0,0,${0.03 + cr() * 0.05})`
      g.fillRect(x, 0, 1, 680)
    }
    // wear at the corners
    for (const [x, y] of [[0, 0], [512, 0], [0, 680], [512, 680]]) {
      const grd = g.createRadialGradient(x, y, 0, x, y, 120)
      grd.addColorStop(0, 'rgba(255,240,220,0.18)')
      grd.addColorStop(1, 'rgba(255,240,220,0)')
      g.fillStyle = grd
      g.fillRect(0, 0, 512, 680)
    }
    g.strokeStyle = 'rgba(214,180,100,0.85)'
    g.lineWidth = 3
    g.strokeRect(36, 36, 440, 608)
    g.fillStyle = 'rgba(222,190,110,0.95)'
    g.textAlign = 'center'
    g.font = '600 40px Georgia, serif'
    g.fillText(title, 256, 300)
    g.font = '400 22px Georgia, serif'
    g.fillText(sub, 256, 350)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }
  const hardback = (w, d, t, col, title, sub) => {
    const b = new THREE.Group()
    const c = 0.03
    const cloth = new THREE.MeshStandardMaterial({ color: col, roughness: 0.82 })
    const face = new THREE.MeshStandardMaterial({ map: clothTex(col, title, sub), roughness: 0.78 })
    const board = (y, top) => {
      const sh = new THREE.Shape()
      const r = 0.05
      sh.moveTo(-w / 2, -d / 2)
      sh.lineTo(w / 2 - r, -d / 2)
      sh.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r)
      sh.lineTo(w / 2, d / 2 - r)
      sh.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2)
      sh.lineTo(-w / 2, d / 2)
      sh.lineTo(-w / 2, -d / 2)
      const g = new THREE.ExtrudeGeometry(sh, { depth: c, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 })
      g.rotateX(-Math.PI / 2)
      // planar uv for the top face, so the title lands on the cover
      const pos = g.attributes.position
      const uv = g.attributes.uv
      for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, 1 - (pos.getZ(i) + d / 2) / d)
      const m = new THREE.Mesh(g, top ? face : cloth)
      m.position.y = y
      return m
    }
    b.add(board(0, false))
    b.add(board(t - c, true))
    const pages = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, t - c * 2, d - 0.12), [
      new THREE.MeshStandardMaterial({ map: edge, roughness: 0.92 }),
      new THREE.MeshStandardMaterial({ color: '#e9e1cf', roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: '#efe8d8', roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: '#efe8d8', roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ map: edge, roughness: 0.92 }),
      new THREE.MeshStandardMaterial({ map: edge, roughness: 0.92 }),
    ])
    pages.position.set(0.02, t / 2, 0)
    b.add(pages)
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(t / 2, t / 2, d + 0.004, 32), cloth)
    spine.rotation.x = Math.PI / 2
    spine.scale.set(0.42, 1, 1)
    spine.position.set(-w / 2 + 0.01, t / 2, 0)
    b.add(spine)
    // gilt bands across the spine
    for (const z of [-d * 0.38, d * 0.38]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(t / 2 + 0.002, 0.008, 6, 24, Math.PI), new THREE.MeshStandardMaterial({ color: '#c9a45a', roughness: 0.3, metalness: 1 }))
      band.rotation.set(0, Math.PI / 2, Math.PI / 2)
      band.scale.set(1, 0.42, 1)
      band.position.set(-w / 2 + 0.01, t / 2, z)
      b.add(band)
    }
    return b
  }
  ;[
    [2.6, 3.5, 0.42, '#5a1f1f', 'Reconfigurable', 'COMPUTING', 0],
    [2.4, 3.3, 0.36, '#1f3a2e', 'Fracture', 'MECHANICS', -0.1],
    [2.2, 3.0, 0.3, '#22304f', 'Machine', 'LEARNING', 0.08],
  ].reduce((y, [w, d, t, col, a, b, ry]) => {
    const hb = hardback(w, d, t, col, a, b)
    hb.position.y = y
    hb.rotation.y = ry
    books.add(hb)
    return y + t + 0.004
  }, 0)
  root.add(books)

  // a brass desk lamp at the back left, its shade turned toward the book
  const lamp = new THREE.Group()
  lamp.position.set(-5.8, DESK_Y, -4.9)
  const brass = new THREE.MeshStandardMaterial({ color: '#b08d57', roughness: 0.28, metalness: 1 })
  lamp.add(at3(new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.18, 40), brass), 0, 0.09, 0))
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.2, 12), brass)
  stem.position.set(0.3, 2.2, 0.4)
  stem.rotation.x = 0.2
  lamp.add(stem)
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 12), brass)
  arm.position.set(1.2, 4.3, 1.4)
  arm.rotation.set(0.9, 0, -0.7)
  lamp.add(arm)
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.0, 1.2, 40, 1, true), new THREE.MeshStandardMaterial({ color: '#1f3a2e', roughness: 0.4, metalness: 0.4, side: THREE.DoubleSide }))
  shade.position.set(2.2, 4.6, 2.4)
  shade.rotation.set(0.75, 0, -0.55)
  lamp.add(shade)
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 14), new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: new THREE.Color('#ffd89a'), emissiveIntensity: 2.2 }))
  bulb.position.set(2.35, 4.4, 2.6)
  bulb.userData.shadow = 'none'
  lamp.add(bulb)
  root.add(lamp)
  // the lamp's beam: a faint cone of lit air, and dust drifting in it
  const beamTex = (() => {
    const c = document.createElement('canvas')
    c.width = 4
    c.height = 128
    const g = c.getContext('2d')
    const gr = g.createLinearGradient(0, 0, 0, 128)
    gr.addColorStop(0, 'rgba(255,220,160,0.0)')
    gr.addColorStop(0.08, 'rgba(255,220,160,0.9)')
    gr.addColorStop(1, 'rgba(255,220,160,0.0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 4, 128)
    return new THREE.CanvasTexture(c)
  })()
  const bulbW = new THREE.Vector3(-5.8 + 2.35, DESK_Y + 4.4, -4.9 + 2.6)
  const aimW = new THREE.Vector3(0.4, 0, 0.5)
  const beamLen = bulbW.distanceTo(aimW)
  const beamGeo = new THREE.CylinderGeometry(0.25, 3.6, beamLen, 48, 1, true)
  beamGeo.translate(0, -beamLen / 2, 0)
  const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: 0.055, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }))
  beam.position.copy(bulbW)
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), aimW.clone().sub(bulbW).normalize())
  beam.userData.shadow = 'none'
  beam.visible = false
  root.add(beam)
  const DUST = 260
  const dustPos = new Float32Array(DUST * 3)
  const dustSeed = []
  for (let i = 0; i < DUST; i++) dustSeed.push([Math.random(), Math.random() * Math.PI * 2, Math.random(), Math.random()])
  const dustGeo = new THREE.BufferGeometry()
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3))
  const mote = (() => {
    const c = document.createElement('canvas')
    c.width = c.height = 32
    const g = c.getContext('2d')
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16)
    gr.addColorStop(0, 'rgba(255,235,200,1)')
    gr.addColorStop(1, 'rgba(255,235,200,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 32, 32)
    return new THREE.CanvasTexture(c)
  })()
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.05, map: mote, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffdca8', fog: false }))
  dust.userData.shadow = 'none'
  dust.frustumCulled = false
  dust.visible = false
  root.add(dust)
  const axis = aimW.clone().sub(bulbW)
  const side1 = new THREE.Vector3().crossVectors(axis, new THREE.Vector3(0, 1, 0)).normalize()
  const side2 = new THREE.Vector3().crossVectors(axis, side1).normalize()
  const sv = new THREE.Vector3()
  root.userData.tick = (t, camera) => {
    for (let i = 0; i < DUST; i++) {
      const [u, a, r, sp] = dustSeed[i]
      const along = (u + t * 0.004 * (0.5 + sp)) % 1
      const rad = (0.25 + along * 3.2) * Math.sqrt(r)
      const ang = a + t * 0.05 * (sp - 0.5)
      sv.copy(bulbW).addScaledVector(axis, 0.15 + along * 0.8)
      sv.addScaledVector(side1, Math.cos(ang) * rad).addScaledVector(side2, Math.sin(ang) * rad * 0.6)
      sv.y += Math.sin(t * 0.3 + i) * 0.05
      dustPos[i * 3] = sv.x
      dustPos[i * 3 + 1] = sv.y
      dustPos[i * 3 + 2] = sv.z
    }
    dustGeo.attributes.position.needsUpdate = true
    for (const m of steam) {
      const f = (t * 0.12 + m.userData.phase) % 1
      m.position.set(Math.sin(t * 0.7 + m.userData.phase * 6) * 0.08, y0 + Hm + 0.55 + f * 0.9, 0)
      m.scale.set(1 + f * 0.8, 1 + f * 0.5, 1)
      m.material.opacity = Math.sin(Math.PI * f) * 0.85
      // the wisps face the camera
      m.getWorldPosition(sv)
      m.lookAt(camera.position.x, sv.y, camera.position.z)
    }
  }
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
    if (!c.isMesh || c.userData.shadow === 'none' || c.userData.noFit || c.userData.noCentre) return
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
    // or sized from the figure: `place: [width, centreX, frontY]` as fractions of the figure, so the part is as wide as its drawing and stands on it
    if (spec.place) scale = (spec.place[0] * fw) / size.x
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
      if (mat.isMeshStandardMaterial && mat.metalness >= 0.5 && !mat.roughnessMap && !mat.map) {
        mat.roughnessMap = brushedMap()
        mat.bumpMap = brushedMap()
        mat.bumpScale = 0.4
        mat.roughness = Math.min(1, mat.roughness + 0.08)
      }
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

  // shift: move a fitted model onto the part of the figure it stands for (fractions of the figure)
  const shift = spec.place
    ? [(spec.place[1] - 0.5) * fw, (spec.place[2] - 0.5) * fh - ((box3.max.z - box3.min.z) / 2) * scale]
    : [(spec.shift?.[0] ?? 0) * fw, (spec.shift?.[1] ?? 0) * fh]
  return { outer, turn, made, at, scale, rot, height, footprint, shift, view: spec.view ?? 1, dz: spec.dz ?? 0 }
}

/* ------------------------------------------------------------------ scene */

export function createBook(canvasEl, entries, { stats = '', onReady, onCallouts } = {}) {
  const q = new URLSearchParams(location.search).get('quality')
  const forced = q === 'high' ? 2 : q === 'medium' ? 1 : q === 'low' ? 0 : null
  // quality follows the device, not the window: a narrow window on a laptop still gets the full render
  const phone = window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820
  const low = phone || window.matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.hardwareConcurrency ?? 8) <= 2
  let tier = forced ?? (low ? 0 : 2)

  const renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, powerPreference: 'high-performance', alpha: false })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.62
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.localClippingEnabled = true
  renderer.shadowMap.enabled = tier >= 1
  renderer.shadowMap.type = THREE.PCFSoftShadowMap

  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#ece3d4')
  // a little haze in the room, so far things fall back into the dark
  scene.fog = new THREE.FogExp2('#ece3d4', 0.006)
  scene.environment = studio(renderer, tier ? 256 : 128)
  // a photographed room for the metal, glass and clear coats to reflect (Poly Haven, CC0)
  new THREE.TextureLoader().load('book/textures/studio.jpg', (eq) => {
    eq.mapping = THREE.EquirectangularReflectionMapping
    eq.colorSpace = THREE.SRGBColorSpace
    const pm = new THREE.PMREMGenerator(renderer)
    scene.environment = pm.fromEquirectangular(eq).texture
    pm.dispose()
    eq.dispose()
  })
  const hemi = new THREE.HemisphereLight('#fff6e8', '#8a6a50', 1.1)
  scene.add(hemi)
  // the brass desk lamp is the light in the room: warm, from the back left
  const key = new THREE.SpotLight('#fff1dc', 3.4, 0, 0.9, 0.9, 0)
  key.position.set(-3.45, 4.4, -2.3)
  key.target.position.set(0.6, 0, 0.6)
  key.castShadow = tier >= 1
  key.shadow.mapSize.set(tier >= 2 ? 2048 : 1024, tier >= 2 ? 2048 : 1024)
  key.shadow.bias = -0.00012
  key.shadow.normalBias = 0.012
  key.shadow.camera.near = 4
  key.shadow.camera.far = 22
  scene.add(key, key.target)
  // when a model stands up the room dims and a warm spot finds it
  const focusLight = new THREE.SpotLight('#ffe7c4', 0, 0, 0.42, 0.75, 0)
  focusLight.castShadow = tier >= 1
  focusLight.shadow.mapSize.set(1024, 1024)
  focusLight.shadow.bias = -0.0002
  focusLight.shadow.normalBias = 0.01
  focusLight.shadow.camera.near = 1
  focusLight.shadow.camera.far = 20
  scene.add(focusLight, focusLight.target)
  const rim = new THREE.DirectionalLight('#bcd2ff', 0)
  scene.add(rim, rim.target)
  // moonlight from a window behind: cool, to outline whatever stands up
  const fill = new THREE.DirectionalLight('#dfe8ff', 1.1)
  fill.position.set(7, 8, -9)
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
  const insets = { top: 70, bottom: 0, left: 0, right: 0 }
  const iq = new URLSearchParams(location.search).get('inspect')
  const inspect = iq && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? iq.split(',').map(Number) : null
  window.addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1
    pointer.y = -(e.clientY / window.innerHeight) * 2 + 1
  })
  // drag to turn the model that is standing up: yaw round it, tilt a little
  const orbit = { yaw: 0, pitch: 0, drag: null, idle: 0 }
  canvasEl.style.touchAction = 'pan-y'
  canvasEl.addEventListener('pointerdown', (e) => {
    orbit.drag = { x: e.clientX, y: e.clientY, yaw: orbit.yaw, pitch: orbit.pitch, touch: e.pointerType === 'touch' }
    canvasEl.setPointerCapture?.(e.pointerId)
  })
  canvasEl.addEventListener('pointermove', (e) => {
    const d = orbit.drag
    if (!d) return
    orbit.yaw = d.yaw - (e.clientX - d.x) * 0.008
    if (!d.touch) orbit.pitch = Math.max(-0.35, Math.min(0.45, d.pitch + (e.clientY - d.y) * 0.004))
    orbit.idle = 0
  })
  const endDrag = () => (orbit.drag = null)
  canvasEl.addEventListener('pointerup', endDrag)
  canvasEl.addEventListener('pointercancel', endDrag)

  let width = 1
  let height = 1
  function resize() {
    width = canvasEl.clientWidth || window.innerWidth
    height = canvasEl.clientHeight || window.innerHeight
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  // the post chain, for machines that can afford it: ambient occlusion, a
  // lens's depth of field on whatever the camera is looking at, a little bloom
  let composer = null
  let bokeh = null
  let grade = null
  if (tier >= 2 && location.search.indexOf('post=0') < 0) {
    try {
      composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(2, 2, { samples: 4, type: THREE.HalfFloatType }))
      composer.addPass(new RenderPass(scene, camera))
      const ao = new GTAOPass(scene, camera, 2, 2)
      ao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.4, thickness: 1.2, scale: 1.1 })
      ao.blendIntensity = 0.85
      composer.addPass(ao)
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.35, 1.6))
      composer.addPass(new OutputPass())
      grade = new ShaderPass(GradeShader)
      composer.addPass(grade)
    } catch (err) {
      console.warn('post chain off', err)
      composer = null
    }
  }
  const resizeAll = () => {
    resize()
    composer?.setSize(width, height)
    composer?.setPixelRatio(renderer.getPixelRatio())
  }
  resizeAll()
  window.addEventListener('resize', resizeAll)

  function rig(dt, ph, model) {
    const aspect = width / Math.max(1, height)
    const narrow = aspect < 1.1
    // a long lens, like a product shot; the frame is shifted (not the camera
    // turned) so the book clears the card: right of it on a wide screen,
    // above it on a phone
    const fov = narrow ? 36 : aspect < 1.45 ? 32 : 28
    // the free part of the screen, between the bar at the top and the card
    const availW = Math.max(200, width - insets.left - insets.right)
    const availH = Math.max(200, height - insets.top - insets.bottom)
    const cx = insets.left + availW / 2
    const cy = insets.top + availH / 2
    const ox = width / 2 - cx
    const oy = height / 2 - cy
    const v = camera.view
    if (camera.fov !== fov || !v || Math.abs(v.offsetX - ox) > 0.5 || Math.abs(v.offsetY - oy) > 0.5 || v.fullWidth !== width || v.fullHeight !== height) {
      camera.fov = fov
      camera.setViewOffset(width, height, ox, oy, width, height)
      camera.updateProjectionMatrix()
    }
    const vh = THREE.MathUtils.degToRad(fov) / 2
    const tanV = Math.tan(vh) * (availH / height)
    const tanH = Math.tan(vh) * (width / height) * (availW / width)
    // how far back to stand so a thing of half-width rw and half-depth rv fits the free space
    const fit = (rw, rv) => Math.max(rw / tanH, rv / tanV)
    const r = ph.rise
    const e = r * r * (3 - 2 * r)
    // closed: the book from the front corner; open: the spread from above the reader's chair
    const coverTgt = V(1.55, 0, 0.1)
    const readTgt = V(0.05, 0, 0.1)
    const coverDir = V(2.3, 6.3, 7.2).normalize()
    const readDir = V(0.35, 9.8, 7.8).normalize()
    const coverPos = coverDir.multiplyScalar(fit(2.5, 2.5) * 1.06).add(coverTgt)
    const readPos = readDir.multiplyScalar(fit(3.55, 2.45) * 1.04).add(readTgt)
    pos.lerpVectors(coverPos, readPos, ph.open)
    tgt.lerpVectors(coverTgt, readTgt, ph.open)
    if (model && e > 0) {
      const h = model.height
      // back far enough to take in the footprint and the height, at about 30 degrees
      const span = Math.max(model.footprint[0], model.footprint[1] * 0.85, h * 1.6)
      const d = fit(span * 0.62, Math.max(h * 0.75, span * 0.42)) * 1.08 * (model.view || 1)
      a.set(model.at.x, model.at.y + h * 0.42, model.at.z + 0.12 + (model.dz || 0))
      // the camera's offset from the model, turned by the reader's drag and a slow drift
      const yaw = orbit.yaw + Math.sin(clock.t * 0.22) * 0.16
      const off = new THREE.Vector3(0.2, 0.38, 0.9).normalize().multiplyScalar(d)
      const flat = Math.hypot(off.x, off.z)
      const elev = Math.atan2(off.y, flat) + orbit.pitch
      const dist = off.length()
      const az = Math.atan2(off.x, off.z) + yaw
      b.set(a.x + Math.sin(az) * Math.cos(elev) * dist, a.y + Math.sin(elev) * dist, a.z + Math.cos(az) * Math.cos(elev) * dist)
      pos.lerp(b, e)
      tgt.lerp(a, e)
    }
    // ?inspect=x,y,z,tx,ty,tz on localhost pins the camera, for close-up checks
    if (inspect) {
      pos.set(inspect[0], inspect[1], inspect[2])
      tgt.set(inspect[3], inspect[4], inspect[5])
    }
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
    book.s += (book.target - book.s) * (1 - Math.exp(-dt * 3.4))
    const ph = phase(book.s, count)
    const showing = ph.flip >= 0 ? ph.k + 1 : ph.k
    const rise = ph.flip >= 0 ? 0 : ph.rise
    const zoom = ph.flip >= 0 ? 0 : ph.zoom

    // print ahead
    if (pages.ready) {
      // the page in view prints at once; the ones ahead wait until the reader rests
      const resting = Math.abs(book.target - book.s) < 0.01
      for (const i of resting ? [showing, showing + 1, showing - 1, showing + 2] : [showing, showing + 1]) {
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
      orbit.yaw = orbit.pitch = 0
      tune()
    } else if (pages.ready && Math.abs(book.target - book.s) < 0.01) {
      // while the reader rests on a spread, build the neighbouring models and
      // compile their shaders, so turning the page never stalls on building one
      for (const i of [showing + 1, showing - 1]) {
        if (i < 0 || i >= count || popups.has(i) || !pages.has(i)) continue
        const p = buildPopUp(entries[i], pages.get(i), i, planes)
        popups.set(i, p)
        p.outer.visible = true
        scene.add(p.outer)
        try { renderer.compile(scene, camera) } catch (e) {}
        scene.remove(p.outer)
        break
      }
    }

    {
      const f = shown ? smooth(zoom) : 0
      key.intensity = 3.4 * (1 - 0.3 * f)
      hemi.intensity = 1.1 * (1 - 0.25 * f)
      fill.intensity = 1.1 * (1 - 0.15 * f)
      focusLight.intensity = 1.8 * f
      rim.intensity = 1.4 * f
      if (shown) {
        focusLight.position.set(shown.at.x - 2.2, shown.at.y + 6.5, shown.at.z + 3.6)
        focusLight.target.position.copy(shown.at)
        rim.position.set(shown.at.x + 3, shown.at.y + 2.5, shown.at.z - 5)
        rim.target.position.copy(shown.at)
      }
    }
    if (shown) {
      const pop = popOut((rise - 0.08) / 0.42)
      // white paper and ink while it stands up on the page; colour as the camera comes in
      const paper = 1 - smooth((zoom - 0.35) / 0.55)
      shown.outer.visible = rise > 0.08
      shown.outer.position.copy(shown.at)
      shown.outer.position.y += 0.002
      shown.outer.position.x += shown.shift[0]
      shown.outer.position.z += shown.shift[1]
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
    desk.userData.tick?.(clock.t, camera)
    rig(dt, { ...ph, rise: zoom }, shown && zoom > 0 ? shown : null)
    if (composer) {
      if (bokeh) bokeh.uniforms.focus.value = camera.position.distanceTo(look)
      if (grade) {
        grade.uniforms.uTime.value = clock.t
        grade.uniforms.uAspect.value = width / height
      }
      composer.render()
    } else renderer.render(scene, camera)

    // the screen rectangle the model covers, from the corners of each part's box, so labels can keep off it
    // the screen rectangles the model's parts cover, from the corners of each part's box, so labels can keep off them
    function screenRects(group) {
      const out = []
      group.traverseVisible((o) => {
        if (!o.isMesh || o.userData.noFit) return
        const mt = Array.isArray(o.material) ? o.material[0] : o.material
        if (!mt || mt.visible === false || (mt.transparent && mt.opacity < 0.1)) return
        let gb
        if (o.isInstancedMesh) gb = o.boundingBox || (o.computeBoundingBox(), o.boundingBox)
        else gb = o.geometry.boundingBox || (o.geometry.computeBoundingBox(), o.geometry.boundingBox)
        const r = { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity }
        for (let c = 0; c < 8; c++) {
          tmpV.set(c & 1 ? gb.max.x : gb.min.x, c & 2 ? gb.max.y : gb.min.y, c & 4 ? gb.max.z : gb.min.z).applyMatrix4(o.matrixWorld).project(camera)
          if (tmpV.z > 1) continue
          const x = (tmpV.x * 0.5 + 0.5) * width
          const y = (-tmpV.y * 0.5 + 0.5) * height
          if (x < r.l) r.l = x
          if (x > r.r) r.r = x
          if (y < r.t) r.t = y
          if (y > r.b) r.b = y
        }
        if (r.l < r.r && r.r - r.l > 2 && r.b - r.t > 2) out.push(r)
      })
      return out
    }
    // where the model's labelled parts are on screen, for the callouts
    if (onCallouts) {
      const out = []
      const anchors = shown?.made.anchors
      const live = shown && zoom > 0.8 && INK.value < 0.35
      if (anchors && live) {
        for (const [key, obj] of Object.entries(anchors)) {
          let vis = true
          for (let o = obj; o; o = o.parent) if (!o.visible) vis = false
          obj.getWorldPosition(tmpV).project(camera)
          out.push({ key, x: (tmpV.x * 0.5 + 0.5) * width, y: (-tmpV.y * 0.5 + 0.5) * height, visible: vis && tmpV.z < 1 })
        }
      }
      onCallouts(current, out, anchors && live ? screenRects(shown.made.group) : null)
    }

    if (!readySent && pages.ready && pages.has(0)) {
      readySent = true
      onReady?.()
    }
    // a phone that cannot keep up gets fewer pixels, then no shadows
    slow = dt > 0.05 ? slow + 1 : Math.max(0, slow - 1)
    if (slow > 90 && forced === null) {
      slow = 0
      if (composer) composer = null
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
    setInsets(v) {
      Object.assign(insets, v)
    },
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
