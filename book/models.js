import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { LINE, inkify } from './ink.js'

/**
 * What stands up off each figure. Every model is built from the figure it
 * sits on: the patent drawings' parts stand on the very lines that drew
 * them (`onFigure`, laid out in the figure's own coordinates), and the
 * papers' figures become the object they describe.
 *
 * build({ fw, fh }) gets the figure's printed width and depth in world units
 * and returns { group, update(t, rise, paper) }. Each one is meant to say
 * something about the work, not just show the object: the reactor grows
 * its film a layer per cycle, the knowledge graph lifts into its
 * embedding to find its peer group and predict an edge, and so on.
 */

const CORAL = '#e8604c'
const GOLD = '#e4b84f'
const INKC = '#2b2733'
const CREAM = '#efe8da'

const std = (color, roughness = 0.5, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
const steel = () => std('#c9ced4', 0.3, 1)
const dark = () => std('#2b2733', 0.45, 0.35)

/** add(parent, geometry, material, pos, rot, scale), or add(parent, mesh, pos, rot) for a ready-made one */
function add(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale) {
  let m
  if (geo.isObject3D) {
    m = geo
    rot = pos
    pos = mat ?? [0, 0, 0]
  } else m = new THREE.Mesh(geo, mat)
  m.position.set(...pos)
  m.rotation.set(...rot)
  if (scale) m.scale.set(...scale)
  parent.add(m)
  return m
}
const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d)
const CYL = (rt, rb, h, seg = 28) => new THREE.CylinderGeometry(rt, rb, h, seg)
const SPH = (r, seg = 24) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7))
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => {
  g.rotateX(rx)
  g.rotateY(ry)
  g.rotateZ(rz)
  g.translate(x, y, z)
  return g
}

/** Box with its edges broken: the difference between a casting and a crate. */
function rbox(w, h, d, r = 0.02) {
  const s = new THREE.Shape()
  const x = -w / 2
  const y = -h / 2
  const rr = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4)
  s.moveTo(x + rr, y)
  s.lineTo(x + w - rr, y)
  s.absarc(x + w - rr, y + rr, rr, -Math.PI / 2, 0, false)
  s.lineTo(x + w, y + h - rr)
  s.absarc(x + w - rr, y + h - rr, rr, 0, Math.PI / 2, false)
  s.lineTo(x + rr, y + h)
  s.absarc(x + rr, y + h - rr, rr, Math.PI / 2, Math.PI, false)
  s.lineTo(x, y + rr)
  s.absarc(x + rr, y + rr, rr, Math.PI, Math.PI * 1.5, false)
  const bevel = Math.min(rr * 0.6, d / 2 - 1e-4)
  const g = new THREE.ExtrudeGeometry(s, { depth: d - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 3 })
  g.translate(0, 0, -(d - bevel * 2) / 2)
  return g
}

const tube = (pts, r = 0.02, seg = 48, radial = 8) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5), seg, r, radial, false)

/** a run of dashes between two points, like the figure's dashed leader lines */
function dashes(a, b, r, dash, gap) {
  const A = new THREE.Vector3(...a)
  const Bv = new THREE.Vector3(...b)
  const len = A.distanceTo(Bv)
  const dir = Bv.clone().sub(A).normalize()
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
  const parts = []
  for (let s = 0; s + dash <= len; s += dash + gap) {
    const g = CYL(r, r, dash, 6)
    g.applyQuaternion(q)
    const c = A.clone().addScaledVector(dir, s + dash / 2)
    g.translate(c.x, c.y, c.z)
    parts.push(g)
  }
  return mergeGeometries(parts)
}

/** a rod from a to b (an edge of a graph, a strut) */
function rod(a, b, r, seg = 10) {
  const A = new THREE.Vector3(...a)
  const Bv = new THREE.Vector3(...b)
  const len = A.distanceTo(Bv)
  const g = CYL(r, r, len, seg)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), Bv.clone().sub(A).normalize()))
  const c = A.clone().add(Bv).multiplyScalar(0.5)
  g.translate(c.x, c.y, c.z)
  return g
}

/** an ink circle round a sphere's equator, so a ball reads as the circle that drew it */
function inkRing(r, y = 0) {
  const pts = []
  for (let i = 0; i <= 48; i++) pts.push(new THREE.Vector3(Math.cos((i / 48) * Math.PI * 2) * r, y, Math.sin((i / 48) * Math.PI * 2) * r))
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), LINE)
}

/** an empty point on the model for a callout to point at */
function pin(parent, pos) {
  const o = new THREE.Object3D()
  o.position.set(...pos)
  parent.add(o)
  return o
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** a flat card with words or a picture on both faces, for tags and modality cards */
function card(w, h, d, tex, edge = '#f4f1ea') {
  const e = std(edge, 0.7)
  const face = std('#ffffff', 0.6, 0, { map: tex })
  return new THREE.Mesh(BOX(w, h, d), [e, e, e, e, face, face])
}

function textTex(lines, { w = 256, h = 96, bg = '#fbf9f4', fg = '#1e1b2e', font = '800 34px "Bricolage Grotesque", sans-serif', sub = '500 18px "DM Mono", monospace', border } = {}) {
  return canvasTex(w, h, (x) => {
    x.fillStyle = bg
    x.fillRect(0, 0, w, h)
    if (border) {
      x.strokeStyle = border
      x.lineWidth = 6
      x.strokeRect(3, 3, w - 6, h - 6)
    }
    x.fillStyle = fg
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    lines.forEach((t, i) => {
      x.font = i ? sub : font
      x.fillText(t, w / 2, h / 2 + (i - (lines.length - 1) / 2) * (h / (lines.length + 0.6)))
    })
  })
}

const decor = (m, fit = false) => {
  m.userData.noEdges = true
  m.userData.shadow = 'none'
  if (!fit) m.userData.noFit = true
  return m
}

/* ------------------------------------------------------------------
 * 2022 · IJRC — the ALD reactor, cut open: ladder rungs on the FPGA fire
 * the valves, precursor A and B take turns, and the film on the wafer
 * grows one atomic layer per cycle
 * ------------------------------------------------------------------ */
function ald() {
  const g = new THREE.Group()
  const st = steel()
  const shell = std('#c9ced4', 0.32, 1, { side: THREE.DoubleSide })
  const dk = dark()
  const A = CORAL
  const Bc = '#3d6fb6'
  add(g, rbox(2.5, 0.09, 1.4, 0.04), std('#59566a', 0.55, 0.4), [0, 0.045, 0])

  const cx = -0.35
  const cy = 0.66
  const cz = -0.12
  const R = 0.36
  // the barrel with its front cut away, so the wafer shows
  add(g, new THREE.CylinderGeometry(R, R, 1.1, 56, 1, true, 1.25, Math.PI * 2 - 1.85), shell, [cx, cy, cz], [0, 0, Math.PI / 2])
  for (const s of [-1, 1]) {
    add(g, new THREE.CylinderGeometry(R + 0.07, R + 0.07, 0.06, 56), st, [cx + s * 0.58, cy, cz], [0, 0, Math.PI / 2])
    add(g, BOX(0.14, 0.24, 0.62), dk, [cx + s * 0.36, 0.2, cz])
    const bolts = []
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      bolts.push(at(CYL(0.02, 0.02, 0.09, 8), cx + s * 0.58, cy + Math.cos(a) * (R + 0.035), cz + Math.sin(a) * (R + 0.035), 0, 0, Math.PI / 2))
    }
    add(g, mergeGeometries(bolts), dk)
  }
  // inside: the heated chuck and the wafer
  add(g, CYL(0.05, 0.05, 0.16, 16), st, [cx, cy - R + 0.06, cz])
  const heater = std('#59566a', 0.4, 0.5, { emissive: new THREE.Color('#ff7a3d'), emissiveIntensity: 0 })
  add(g, CYL(0.22, 0.23, 0.07, 48), heater, [cx, cy - 0.2, cz])
  const waferTop = cy - 0.165 + 0.006
  add(g, CYL(0.2, 0.2, 0.008, 64), std('#9aa7b8', 0.15, 0.9), [cx, cy - 0.161, cz])
  // the film: a disc per completed cycle, alternating the two precursors
  const LAYERS = 10
  const film = []
  const matA = std(A, 0.45, 0.1)
  const matB = std(Bc, 0.45, 0.1)
  for (let i = 0; i < LAYERS; i++) {
    const m = add(g, CYL(0.19 - i * 0.002, 0.19 - i * 0.002, 0.0085, 64), i % 2 ? matB : matA, [cx, waferTop + 0.0045 + i * 0.009, cz])
    m.visible = false
    decor(m)
    film.push(m)
  }

  // two lines in: a valve each (its cap the precursor's colour), from its bottle
  const caps = []
  const ports = [cx - 0.28, cx + 0.22]
  ports.forEach((x, i) => {
    const capMat = std(i ? Bc : A, 0.4, 0.1, { emissive: new THREE.Color(i ? Bc : A), emissiveIntensity: 0 })
    add(g, CYL(0.035, 0.035, 0.34, 14), st, [x, cy + R + 0.12, cz])
    add(g, BOX(0.13, 0.1, 0.13), st, [x, cy + R + 0.3, cz])
    caps.push(add(g, CYL(0.065, 0.065, 0.12, 24), capMat, [x, cy + R + 0.41, cz]))
    add(g, CYL(0.12, 0.12, 0.46, 32), std(i ? '#b8c6dc' : '#e6c4b8', 0.35, 0.6), [x, 0.32, -0.62])
    add(g, SPH(0.12, 24), std(i ? '#b8c6dc' : '#e6c4b8', 0.35, 0.6), [x, 0.55, -0.62], [0, 0, 0], [1, 0.5, 1])
    add(g, tube([[x, 0.6, -0.62], [x, 0.88, -0.58], [x, cy + R + 0.28, -0.3], [x, cy + R + 0.3, cz - 0.06]], 0.022, 40), st)
  })
  // the pump line, out of the far end
  add(g, tube([[cx + 0.62, cy, cz], [0.55, cy, cz], [0.68, 0.55, -0.38], [0.7, 0.36, -0.44]], 0.06, 40), st)
  add(g, rbox(0.46, 0.3, 0.36, 0.04), dk, [0.72, 0.24, -0.44])
  add(g, CYL(0.12, 0.12, 0.28, 28), std('#59566a', 0.5, 0.5), [0.99, 0.24, -0.44], [0, 0, Math.PI / 2])

  // molecules: each pulse sends a puff of one precursor down onto the wafer
  const puffs = [A, Bc].map((col, k) => {
    const mat = std(col, 0.35, 0.1, { emissive: new THREE.Color(col), emissiveIntensity: 0 })
    return Array.from({ length: 22 }, (_, i) => {
      const m = decor(add(g, SPH(0.017, 10), mat))
      const a = (i * 2.399) % (Math.PI * 2)
      const r = 0.04 + ((i * 0.618) % 1) * 0.15
      m.userData.to = new THREE.Vector3(cx + Math.cos(a) * r, waferTop + 0.02, cz + Math.sin(a) * r)
      m.userData.from = new THREE.Vector3(ports[k], cy + R - 0.02, cz)
      m.userData.delay = (i / 22) * 0.6
      m.visible = false
      return m
    })
  })

  // the FPGA board, its silkscreen a ladder: one rung per step of the cycle
  const STEPS = ['PULSE A', 'PURGE', 'PULSE B', 'PURGE']
  const silk = canvasTex(512, 334, (x, w, h) => {
    x.fillStyle = '#1f5f4a'
    x.fillRect(0, 0, w, h)
    x.strokeStyle = 'rgba(255,255,255,0.18)'
    x.lineWidth = 2
    for (let i = 0; i < 14; i++) {
      x.beginPath()
      x.moveTo(30, 40 + i * 20)
      x.lineTo(180, 40 + i * 20)
      x.lineTo(200, 60 + i * 20)
      x.stroke()
    }
    x.strokeStyle = '#f4f1ea'
    x.fillStyle = '#f4f1ea'
    x.lineWidth = 4
    x.beginPath()
    x.moveTo(250, 40)
    x.lineTo(250, 300)
    x.moveTo(470, 40)
    x.lineTo(470, 300)
    x.stroke()
    x.font = '500 22px "DM Mono", monospace'
    STEPS.forEach((s, i) => {
      const y = 70 + i * 62
      x.beginPath()
      x.moveTo(250, y)
      x.lineTo(300, y)
      x.moveTo(300, y - 16)
      x.lineTo(300, y + 16)
      x.moveTo(316, y - 16)
      x.lineTo(316, y + 16)
      x.moveTo(316, y)
      x.lineTo(420, y)
      x.moveTo(470, y)
      x.lineTo(440, y)
      x.stroke()
      x.beginPath()
      x.arc(430, y, 12, 0, Math.PI * 2)
      x.stroke()
      x.fillText(s, 300, y + 40)
    })
    x.font = '500 18px "DM Mono", monospace'
    x.fillText('LD → VERILOG', 30, 320)
  })
  const bx = 0.6
  const bz = 0.34
  const by = 0.14
  const pcbSide = std('#1f5f4a', 0.55, 0.05)
  add(g, BOX(0.86, 0.025, 0.56), [pcbSide, pcbSide, std('#ffffff', 0.55, 0.05, { map: silk }), pcbSide, pcbSide, pcbSide], [bx, by, bz])
  const legs = []
  for (const [dx, dz] of [[-0.39, -0.24], [0.39, -0.24], [-0.39, 0.24], [0.39, 0.24]]) legs.push(at(CYL(0.018, 0.018, 0.05, 10), bx + dx, by - 0.035, bz + dz))
  add(g, mergeGeometries(legs), std(GOLD, 0.3, 1))
  add(g, BOX(0.2, 0.03, 0.2), std('#1b1a22', 0.4, 0.2), [bx - 0.24, by + 0.025, bz - 0.02])
  add(g, BOX(0.12, 0.012, 0.12), std('#b8bcc4', 0.35, 0.8), [bx - 0.24, by + 0.046, bz - 0.02])
  const pins = []
  for (let i = 0; i < 16; i++) pins.push(at(BOX(0.022, 0.05, 0.022), bx - 0.38 + i * 0.045, by + 0.035, bz - 0.25))
  add(g, mergeGeometries(pins), std('#1b1a22', 0.5, 0.2))
  // an LED at the end of each rung: lit while its step runs
  const leds = STEPS.map((_, i) => {
    const m = add(g, BOX(0.03, 0.02, 0.03), std('#f4f1ea', 0.4, 0, { emissive: new THREE.Color(i === 0 ? A : i === 2 ? Bc : '#8ee0c3'), emissiveIntensity: 0 }), [bx + 0.43 - 0.02, by + 0.022, bz - 0.28 + (70 + i * 62) / 334 * 0.56])
    m.userData.noEdges = true
    return m
  })
  add(g, tube([[bx - 0.32, by + 0.07, bz - 0.25], [bx - 0.5, 0.36, bz - 0.12], [-0.05, 0.25, 0.32], [cx + 0.25, 0.2, 0.3]], 0.022, 48), std('#9c98a8', 0.7))
  add(g, rbox(0.22, 0.14, 0.12, 0.02), dk, [cx + 0.25, 0.16, 0.3])

  const v = new THREE.Vector3()
  return {
    group: g,
    anchors: { valve: caps[0], film: pin(g, [cx, waferTop + 0.02, cz + 0.1]), board: pin(g, [bx + 0.25, by + 0.03, bz]), chamber: pin(g, [cx - 0.58, cy + R * 0.7, cz + 0.2]) },
    update(t, rise, paper) {
      const k = 1 - paper
      const P = 3.2
      const cycle = Math.floor(t / P)
      const ph = (t / P) % 1
      const step = Math.floor(ph * 4)
      heater.emissiveIntensity = 0.5 * k
      caps.forEach((c, i) => {
        const open = step === i * 2
        c.material.emissiveIntensity = (open ? 1.3 : 0.05) * k
        c.position.y = cy + R + 0.41 + (open ? 0.025 : 0)
      })
      leds.forEach((l, i) => (l.material.emissiveIntensity = (i === step ? 2 : 0.05) * k))
      // the film: one layer per finished cycle, then start again on a clean wafer
      const n = cycle % (LAYERS + 2)
      film.forEach((m, i) => (m.visible = k > 0.2 && i < Math.min(n, LAYERS)))
      puffs.forEach((list, which) => {
        const active = step === which * 2
        const local = (ph * 4) % 1
        list.forEach((m) => {
          const f = (local - m.userData.delay) / 0.4
          m.visible = active && k > 0.2 && f > 0 && f < 1
          if (!m.visible) return
          v.lerpVectors(m.userData.from, m.userData.to, f)
          v.x += Math.sin(f * 9 + m.userData.delay * 30) * 0.03 * (1 - f)
          m.position.copy(v)
          m.material.emissiveIntensity = 0.6 * k
        })
      })
    },
  }
}

/* ------------------------------------------------------------------
 * US 12,743,068 FIG. 1 — device (12), network (16), servers (14),
 * controller (18), robot (20), each standing on its own drawing. Code
 * travels the dashed links as cards: ladder logic out of the device,
 * converted to HDL in the servers, on to the controller and the robot.
 * ------------------------------------------------------------------ */
function codeCard(kind) {
  return canvasTex(160, 108, (x, w, h) => {
    x.fillStyle = kind === 'ld' ? '#e8604c' : '#1e1b2e'
    x.fillRect(0, 0, w, h)
    x.strokeStyle = '#fff'
    x.fillStyle = '#fff'
    x.lineWidth = 5
    if (kind === 'ld') {
      x.beginPath()
      x.moveTo(10, 14)
      x.lineTo(10, 74)
      x.moveTo(150, 14)
      x.lineTo(150, 74)
      x.moveTo(10, 44)
      x.lineTo(48, 44)
      x.moveTo(48, 28)
      x.lineTo(48, 60)
      x.moveTo(62, 28)
      x.lineTo(62, 60)
      x.moveTo(62, 44)
      x.lineTo(96, 44)
      x.moveTo(126, 44)
      x.lineTo(150, 44)
      x.stroke()
      x.beginPath()
      x.arc(111, 44, 14, 0, Math.PI * 2)
      x.stroke()
      x.font = '700 22px "DM Mono", monospace'
      x.fillText('LADDER', 34, 100)
    } else {
      x.fillStyle = '#8ee0c3'
      x.font = '700 26px "DM Mono", monospace'
      x.fillText('q <= a&~b;', 8, 46)
      x.fillStyle = '#e4b84f'
      x.font = '700 22px "DM Mono", monospace'
      x.fillText('VERILOG', 34, 92)
    }
  })
}

function conv({ fw, fh }) {
  const g = new THREE.Group()
  const P = (u, v, y = 0) => [(u - 0.5) * fw, y, (v - 0.5) * fh]
  const s = fw
  const cream = std(CREAM, 0.55)
  const dk = dark()
  const st = steel()

  // 12: the personal electronic device, ladder on the left of its screen and Verilog on the right
  const screen = canvasTex(320, 200, (x, w, h) => {
    x.fillStyle = '#1e1b2e'
    x.fillRect(0, 0, w, h)
    x.fillStyle = '#e8604c'
    x.font = '500 13px "DM Mono", monospace'
    x.fillText('LADDER', 14, 22)
    x.fillStyle = '#8ee0c3'
    x.fillText('VERILOG', 170, 22)
    x.strokeStyle = '#f4f1ea'
    x.lineWidth = 2
    for (let r = 0; r < 4; r++) {
      const y = 50 + r * 36
      x.beginPath()
      x.moveTo(14, y)
      x.lineTo(40, y)
      x.moveTo(40, y - 9)
      x.lineTo(40, y + 9)
      x.moveTo(48, y - 9)
      x.lineTo(48, y + 9)
      x.moveTo(48, y)
      x.lineTo(110, y)
      x.stroke()
      x.beginPath()
      x.arc(120, y, 9, 0, Math.PI * 2)
      x.stroke()
    }
    x.fillStyle = '#e4b84f'
    x.fillRect(150, 30, 2, 160)
    x.font = '500 12px "DM Mono", monospace'
    ;['always @(posedge', '  clk) begin', ' pump <= (start', '   | pump)&~stop;', ' valve <= pump;', 'end', '// tested ✓'].forEach((l, i) => {
      x.fillStyle = i === 6 ? '#e4b84f' : '#f4f1ea'
      x.fillText(l, 160, 50 + i * 21)
    })
  })
  const [mx, , mz] = P(0.134, 0.6)
  add(g, rbox(0.25 * s, 0.15 * s, 0.012 * s, 0.006 * s), dk, [mx, 0.11 * s, mz])
  add(g, new THREE.PlaneGeometry(0.235 * s, 0.135 * s), std('#ffffff', 0.4, 0, { map: screen, emissive: new THREE.Color('#ffffff'), emissiveMap: screen, emissiveIntensity: 0.35 }), [mx, 0.11 * s, mz + 0.0065 * s]).userData.noEdges = true
  add(g, BOX(0.025 * s, 0.035 * s, 0.012 * s), dk, [mx, 0.02 * s, mz - 0.01 * s])
  add(g, BOX(0.09 * s, 0.006 * s, 0.05 * s), dk, [mx, 0.003 * s, mz - 0.01 * s])
  const [kx, , kz] = P(0.106, 0.806)
  add(g, rbox(0.17 * s, 0.05 * s, 0.012 * s, 0.006 * s), cream, [kx, 0.006 * s, kz], [-Math.PI / 2, 0, 0])
  const keys = []
  for (let r = 0; r < 3; r++) for (let c = 0; c < 10; c++) keys.push(at(BOX(0.012 * s, 0.006 * s, 0.011 * s), kx - 0.072 * s + c * 0.016 * s, 0.014 * s, kz - 0.015 * s + r * 0.015 * s))
  add(g, mergeGeometries(keys), std('#d9d2c2', 0.6))
  const [ox, , oz] = P(0.247, 0.806)
  add(g, SPH(0.022 * s, 20), cream, [ox, 0.008 * s, oz], [0, 0, 0], [0.8, 0.45, 1.15])

  // 14: the conversion servers, with the AI model's glow behind the slots
  const [sx, , sz] = P(0.446, 0.208)
  add(g, rbox(0.1 * s, 0.24 * s, 0.075 * s, 0.006 * s), std('#59566a', 0.45, 0.4), [sx, 0.12 * s, sz])
  const slots = []
  const slotLeds = []
  for (let r = 0; r < 5; r++)
    for (let c = 0; c < 2; c++) {
      if (r === 4 && c === 1) continue
      slots.push(at(BOX(0.035 * s, 0.026 * s, 0.006 * s), sx - 0.021 * s + c * 0.042 * s, 0.205 * s - r * 0.042 * s, sz + 0.038 * s))
      slotLeds.push(at(BOX(0.005 * s, 0.005 * s, 0.004 * s), sx - 0.033 * s + c * 0.042 * s, 0.205 * s - r * 0.042 * s, sz + 0.042 * s))
    }
  add(g, mergeGeometries(slots), cream)
  const blink = add(g, mergeGeometries(slotLeds), std('#8ee0c3', 0.4, 0, { emissive: new THREE.Color('#8ee0c3'), emissiveIntensity: 0 }))
  blink.userData.noEdges = true
  const tag = add(g, card(0.11 * s, 0.035 * s, 0.003 * s, textTex(['LD → HDL', 'AI CONVERTER'], { w: 256, h: 82, bg: '#1e1b2e', fg: '#e4b84f', font: '800 30px "Bricolage Grotesque", sans-serif', sub: '500 15px "DM Mono", monospace' })), [sx, 0.265 * s, sz])
  tag.userData.noEdges = true

  // 16: the network, a cloud on a stalk the way a pop-up book holds one up
  const [cx, , cz] = P(0.446, 0.61)
  add(g, CYL(0.004 * s, 0.004 * s, 0.13 * s, 8), cream, [cx, 0.065 * s, cz])
  const puffs = []
  for (const [dx, dy, r] of [[0, 0.02, 0.05], [-0.055, 0, 0.038], [0.055, 0.004, 0.04], [-0.025, -0.02, 0.035], [0.028, -0.018, 0.036], [0.09, -0.012, 0.028], [-0.088, -0.014, 0.027]])
    puffs.push(at(SPH(r * s, 20).scale(1, 1, 0.7), cx + dx * s, 0.16 * s + dy * s, cz))
  add(g, mergeGeometries(puffs), std('#f7f4ee', 0.7))

  // 18: the controller, a PLC on a DIN rail
  const [px, , pz] = P(0.708, 0.516)
  add(g, BOX(0.15 * s, 0.012 * s, 0.03 * s), st, [px, 0.006 * s, pz])
  const ctrl = new THREE.Group()
  ctrl.position.set(px, 0, pz)
  g.add(ctrl)
  add(ctrl, rbox(0.045 * s, 0.075 * s, 0.06 * s, 0.004 * s), std('#59566a', 0.45, 0.3), [-0.045 * s, 0.045 * s, 0])
  for (let i = 0; i < 4; i++) add(ctrl, rbox(0.018 * s, 0.07 * s, 0.055 * s, 0.003 * s), std(i % 2 ? CREAM : '#d9d2c2', 0.5), [-0.008 * s + i * 0.021 * s, 0.042 * s, 0])
  const plcLeds = []
  for (let i = 0; i < 4; i++) plcLeds.push(add(ctrl, BOX(0.006 * s, 0.006 * s, 0.004 * s), std(CORAL, 0.4, 0, { emissive: new THREE.Color(CORAL), emissiveIntensity: 0 }), [-0.008 * s + i * 0.021 * s, 0.065 * s, 0.029 * s]))

  // 20: the industrial robot, moving a part from one pad to the other
  const [rx, , rz] = P(0.77, 0.85)
  const robot = new THREE.Group()
  robot.position.set(rx, 0, rz)
  g.add(robot)
  const paint = std(CORAL, 0.35, 0.2)
  add(robot, CYL(0.055 * s, 0.06 * s, 0.018 * s, 36), dk, [0, 0.009 * s, 0])
  const turret = new THREE.Group()
  turret.position.y = 0.018 * s
  robot.add(turret)
  add(turret, CYL(0.036 * s, 0.042 * s, 0.04 * s, 32), paint, [0, 0.02 * s, 0])
  const shoulder = new THREE.Group()
  shoulder.position.y = 0.05 * s
  turret.add(shoulder)
  add(shoulder, CYL(0.026 * s, 0.026 * s, 0.05 * s, 28), dk, [0, 0, 0], [Math.PI / 2, 0, 0])
  const upper = 0.13 * s
  const fore = 0.11 * s
  add(shoulder, rbox(0.032 * s, upper, 0.034 * s, 0.008 * s), paint, [0, upper / 2, 0])
  const elbow = new THREE.Group()
  elbow.position.y = upper
  shoulder.add(elbow)
  add(elbow, CYL(0.021 * s, 0.021 * s, 0.044 * s, 24), dk, [0, 0, 0], [Math.PI / 2, 0, 0])
  add(elbow, rbox(0.026 * s, fore, 0.028 * s, 0.007 * s), paint, [0, fore / 2, 0])
  const wrist = new THREE.Group()
  wrist.position.y = fore
  elbow.add(wrist)
  add(wrist, CYL(0.015 * s, 0.015 * s, 0.032 * s, 20), dk, [0, 0, 0], [Math.PI / 2, 0, 0])
  add(wrist, CYL(0.012 * s, 0.012 * s, 0.03 * s, 16), st, [0, 0.016 * s, 0])
  add(wrist, BOX(0.006 * s, 0.03 * s, 0.012 * s), st, [-0.01 * s, 0.04 * s, 0])
  add(wrist, BOX(0.006 * s, 0.03 * s, 0.012 * s), st, [0.01 * s, 0.04 * s, 0])
  const part = add(wrist, BOX(0.014 * s, 0.014 * s, 0.014 * s), std(GOLD, 0.35, 0.4), [0, 0.05 * s, 0])
  // two pads to carry it between
  const pads = [0.6, -0.6].map((a) => {
    const d = 0.2 * s
    return add(robot, CYL(0.022 * s, 0.022 * s, 0.006 * s, 24), std('#d9d2c2', 0.6), [Math.cos(a) * d, 0.003 * s, -Math.sin(a) * d])
  })
  const placed = add(robot, BOX(0.014 * s, 0.014 * s, 0.014 * s), std(GOLD, 0.35, 0.4))
  placed.visible = false

  // the dashed links of the drawing, laid on the page
  const lift = 0.004 * s
  const pts = {
    pc: P(0.22, 0.6, lift),
    cloudL: P(0.37, 0.61, lift),
    cloudT: P(0.446, 0.55, lift),
    srv: P(0.446, 0.29, lift),
    cloudR: P(0.52, 0.61, lift),
    plc: P(0.68, 0.6, lift),
    plcB: P(0.708, 0.6, lift),
    rob: P(0.708, 0.78, lift),
  }
  const dashMat = std('#59566a', 0.6)
  for (const [a, b] of [[pts.pc, pts.cloudL], [pts.cloudT, pts.srv], [pts.cloudR, pts.plc], [pts.plcB, pts.rob]]) add(g, dashes(a, b, 0.0035 * s, 0.018 * s, 0.012 * s), dashMat).userData.noEdges = true

  // code cards: ladder logic out of the device, Verilog once the servers have converted it
  const ldTex = codeCard('ld')
  const hdlTex = codeCard('hdl')
  const path = [pts.pc, pts.cloudL, pts.cloudT, pts.srv, pts.cloudT, pts.cloudR, pts.plc, pts.plcB, pts.rob].map((p) => new THREE.Vector3(p[0], p[1] + 0.04 * s, p[2]))
  const segLen = path.slice(1).map((p, i) => p.distanceTo(path[i]))
  const total = segLen.reduce((x, y) => x + y, 0)
  const atServer = segLen.slice(0, 3).reduce((x, y) => x + y, 0) / total
  const pointAt = (f, out) => {
    let d = f * total
    for (let i = 0; i < segLen.length; i++) {
      if (d <= segLen[i]) return out.lerpVectors(path[i], path[i + 1], d / segLen[i])
      d -= segLen[i]
    }
    return out.copy(path[path.length - 1])
  }
  const cards = Array.from({ length: 3 }, () => {
    const face = std('#ffffff', 0.5, 0, { map: ldTex, emissive: new THREE.Color('#ffffff'), emissiveMap: ldTex, emissiveIntensity: 0 })
    const e = std('#f4f1ea', 0.6)
    const m = decor(add(g, BOX(0.075 * s, 0.05 * s, 0.004 * s), [e, e, e, e, face, face]))
    m.userData.face = face
    return m
  })

  return {
    group: g,
    anchors: { device: pin(g, [mx, 0.19 * s, mz]), server: pin(g, [sx, 0.24 * s, sz]), controller: pin(g, [px, 0.08 * s, pz]), robot: wrist },
    update(t, rise, paper) {
      const k = 1 - paper
      // the arm: reach for the part on one pad, lift, swing, set it down on the other
      const c = (t * 0.12) % 1
      const swing = c < 0.5 ? THREE.MathUtils.smoothstep(c, 0.12, 0.38) : 1 - THREE.MathUtils.smoothstep(c, 0.62, 0.88)
      let reach = 0
      for (const w of [0, 0.38, 0.5, 0.88]) if (c >= w && c < w + 0.12) reach = Math.sin(((c - w) / 0.12) * Math.PI)
      turret.rotation.y = -0.6 + swing * 1.2
      shoulder.rotation.z = -0.75 - reach * 0.3
      elbow.rotation.z = -1.25 + reach * 0.12
      wrist.rotation.z = -0.9 - reach * 0.25
      // picked up from pad 1 at 0.06, set on pad 0 at 0.44, picked up again at 0.56, back on pad 1 at 0.94
      const carried = (c > 0.06 && c < 0.44) || (c > 0.56 && c < 0.94)
      part.visible = carried
      placed.visible = !carried
      const pad = pads[c >= 0.44 && c <= 0.56 ? 0 : 1]
      placed.position.set(pad.position.x, 0.013 * s, pad.position.z)
      cards.forEach((m, i) => {
        const f = (t * 0.07 + i / cards.length) % 1
        pointAt(f, m.position)
        m.rotation.y = Math.sin(t * 2 + i) * 0.2
        m.visible = k > 0.2 && f > 0.02 && f < 0.98
        const map = f > atServer ? hdlTex : ldTex
        if (m.userData.face.map !== map) {
          m.userData.face.map = map
          m.userData.face.emissiveMap = map
          m.userData.face.needsUpdate = true
        }
        m.userData.face.emissiveIntensity = 0.35 * k
      })
      blink.material.emissiveIntensity = (0.4 + 0.6 * (Math.sin(t * 9) > 0)) * k
      plcLeds.forEach((l, i) => (l.material.emissiveIntensity = (Math.sin(t * 3 + i * 1.3) > 0.2 ? 1.4 : 0.1) * k))
    },
  }
}

/* ------------------------------------------------------------------
 * US 12,646,010 FIGURE 1 — the claimed method, step by step, on the
 * patent's own graph. (1) Graph 100 as drawn: venture-capital nodes shaded,
 * targets white, edges 184. (2) Embed: every node lifts off its circle into
 * a vector space. (3) Peer groups: the nodes of Peer Group 160 land close
 * together, so the group is a neighbourhood in that space. (4) Edge
 * prediction from the distance between a head and a tail node: VC 124
 * lands next to target 144, so an edge between them is predicted.
 * (5) Back on the page, with the predicted edge drawn in.
 * The embedding coordinates are illustrative; the patent gives none.
 * ------------------------------------------------------------------ */
// node centres on the figure (fractions of its width and height), read off FIGURE 1
const NODES = {
  134: [0.218, 0.072], 133: [0.373, 0.131], 131: [0.499, 0.072], 132: [0.209, 0.201], 130: [0.084, 0.275],
  120: [0.363, 0.324, 'vc'], 126: [0.845, 0.179, 'vc'], 124: [0.084, 0.478, 'vc'], 122: [0.623, 0.677, 'vc'],
  140: [0.646, 0.334], 147: [0.764, 0.383], 142: [0.503, 0.447], 141: [0.646, 0.447], 144: [0.363, 0.523],
  143: [0.499, 0.555], 146: [0.245, 0.586], 145: [0.358, 0.649], 150: [0.862, 0.66], 152: [0.770, 0.777],
  151: [0.915, 0.777], 153: [0.682, 0.866],
}
const EDGES = [
  [120, 134], [120, 133], [120, 131], [120, 132], [120, 130], [120, 140], [120, 141], [120, 142], [120, 144],
  [126, 131], [126, 147], [126, 150], [124, 130], [124, 146],
  [122, 144], [122, 145], [122, 143], [122, 142], [122, 141], [122, 150], [122, 152], [122, 151], [122, 153],
]
// Peer Group 160, the dashed square drawn across the middle of the graph
const PEER = [[0.653, 0.173], [0.888, 0.359], [0.312, 0.831], [0.077, 0.639]]
const PRED = [124, 144]
const inside = (p, poly) => {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

function labelSprite(text, { bg = '#fbf9f4', fg = '#1e1b2e', w = 128, h = 64, font = '500 34px "DM Mono", monospace', border = '#1e1b2e' } = {}) {
  const tex = canvasTex(w, h, (x) => {
    x.fillStyle = bg
    x.beginPath()
    x.roundRect(3, 3, w - 6, h - 6, 12)
    x.fill()
    x.strokeStyle = border
    x.lineWidth = 3
    x.stroke()
    x.fillStyle = fg
    x.font = font
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.fillText(text, w / 2, h / 2 + 2)
  })
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }))
  sp.userData.aspect = w / h
  return sp
}

const STEPS = [
  ['1', 'The graph as drawn', 'investment firms and the start-ups they back'],
  ['2', 'Embed', 'every node and edge becomes a vector'],
  ['3', 'Peer groups', 'Peer Group 160 clusters in vector space'],
  ['4', 'Predict an edge', 'VC 124 lands close to target 144'],
  ['5', 'Back to the graph', 'the predicted edge kept as an insight'],
]

function stepTex([n, title, sub]) {
  return canvasTex(680, 120, (x, w, h) => {
    x.fillStyle = '#1e1b2e'
    x.fillRect(0, 0, w, h)
    x.fillStyle = '#e4b84f'
    x.beginPath()
    x.arc(58, 60, 34, 0, Math.PI * 2)
    x.fill()
    x.fillStyle = '#1e1b2e'
    x.font = '800 42px "Bricolage Grotesque", sans-serif'
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.fillText(n, 58, 62)
    x.textAlign = 'left'
    x.fillStyle = '#fbf9f4'
    x.font = '800 38px "Bricolage Grotesque", sans-serif'
    x.fillText(title, 112, 46)
    x.fillStyle = '#c9c4d6'
    x.font = '500 19px "DM Mono", monospace'
    x.fillText(sub, 112, 88)
  })
}

/* the two kinds of node, as pop-up cut-outs: pen and wash on card, die-cut
 * with a white border, standing on a folded tab. A venture firm is a bank
 * front with its name on the frieze; a start-up is a little shopfront with
 * its number over the door. Each comes in three washes: as drawn, as a peer
 * (gold), and as the predicted pair (coral). */
const INKH = '#1e1b2e'
function inkPath(x, draw, w = 3) {
  x.strokeStyle = INKH
  x.lineJoin = 'round'
  x.lineCap = 'round'
  x.lineWidth = w
  x.beginPath()
  draw()
  x.stroke()
  // a second, slightly offset pass: the wobble of a pen
  x.globalAlpha = 0.35
  x.lineWidth = w * 0.7
  x.save()
  x.translate(0.8, 0.6)
  x.beginPath()
  draw()
  x.stroke()
  x.restore()
  x.globalAlpha = 1
}
function wash(x, colour, draw) {
  x.fillStyle = colour
  x.beginPath()
  draw()
  x.fill()
  x.save()
  x.clip()
  // pigment pooling: soft darker blots inside the shape
  for (let i = 0; i < 6; i++) {
    const gx = x.createRadialGradient(40 + ((i * 97) % 240), 60 + ((i * 61) % 260), 2, 40 + ((i * 97) % 240), 60 + ((i * 61) % 260), 70)
    gx.addColorStop(0, 'rgba(60,40,20,0.07)')
    gx.addColorStop(1, 'rgba(60,40,20,0)')
    x.fillStyle = gx
    x.fillRect(0, 0, 400, 400)
  }
  x.restore()
}
function dieCut(x, outline) {
  x.save()
  x.fillStyle = '#fffdf7'
  x.strokeStyle = '#fffdf7'
  x.lineWidth = 22
  x.lineJoin = 'round'
  x.beginPath()
  outline()
  x.fill()
  x.stroke()
  x.strokeStyle = 'rgba(30,27,46,0.18)'
  x.lineWidth = 24
  x.globalCompositeOperation = 'destination-over'
  x.stroke()
  x.restore()
}
function cutTex(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

const VARIANT = { base: null, peer: GOLD, pred: CORAL }

function bankArt(id, tone) {
  return cutTex(320, 360, (x) => {
    const roof = tone || '#4d4860'
    const outline = () => {
      x.moveTo(20, 340)
      x.lineTo(300, 340)
      x.lineTo(300, 310)
      x.lineTo(282, 310)
      x.lineTo(282, 150)
      x.lineTo(296, 150)
      x.lineTo(296, 122)
      x.lineTo(160, 46)
      x.lineTo(24, 122)
      x.lineTo(24, 150)
      x.lineTo(38, 150)
      x.lineTo(38, 310)
      x.lineTo(20, 310)
      x.closePath()
    }
    dieCut(x, outline)
    // steps
    wash(x, '#e6dcc6', () => x.rect(20, 310, 280, 30))
    inkPath(x, () => {
      x.rect(20, 310, 280, 30)
      x.moveTo(30, 320)
      x.lineTo(290, 320)
      x.moveTo(40, 330)
      x.lineTo(280, 330)
    })
    // the hall behind the columns, in shadow
    wash(x, '#cbbd9f', () => x.rect(46, 160, 228, 150))
    wash(x, '#8f8370', () => x.rect(138, 220, 44, 90))
    inkPath(x, () => x.rect(138, 220, 44, 90), 2.5)
    // columns, with flutes and a lit edge
    for (let i = 0; i < 4; i++) {
      const cx = 66 + i * 62
      wash(x, '#f3ecdc', () => x.rect(cx - 13, 160, 26, 150))
      x.fillStyle = 'rgba(120,100,70,0.22)'
      x.fillRect(cx + 4, 160, 9, 150)
      inkPath(x, () => {
        x.rect(cx - 13, 160, 26, 150)
        x.moveTo(cx - 4, 166)
        x.lineTo(cx - 4, 304)
        x.moveTo(cx + 4, 166)
        x.lineTo(cx + 4, 304)
        x.rect(cx - 17, 150, 34, 10)
      }, 2.2)
    }
    // entablature with the firm's name
    wash(x, '#efe6d2', () => x.rect(24, 122, 272, 28))
    inkPath(x, () => x.rect(24, 122, 272, 28))
    x.fillStyle = INKH
    x.font = '800 22px "Bricolage Grotesque", sans-serif'
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.fillText(`VC ${id}`, 160, 137)
    // pediment
    wash(x, roof, () => {
      x.moveTo(24, 122)
      x.lineTo(160, 46)
      x.lineTo(296, 122)
      x.closePath()
    })
    inkPath(x, () => {
      x.moveTo(24, 122)
      x.lineTo(160, 46)
      x.lineTo(296, 122)
      x.closePath()
      x.moveTo(56, 114)
      x.lineTo(160, 58)
      x.lineTo(264, 114)
    })
    // a gold coin medallion in the pediment: this is money
    x.fillStyle = '#e4b84f'
    x.beginPath()
    x.arc(160, 94, 15, 0, Math.PI * 2)
    x.fill()
    inkPath(x, () => x.arc(160, 94, 15, 0, Math.PI * 2), 2.2)
    x.fillStyle = INKH
    x.font = '800 18px "Bricolage Grotesque", sans-serif'
    x.fillText('$', 160, 95)
  })
}

function shopArt(id, tone, seed) {
  const walls = ['#f2d9c4', '#d9e6dc', '#e3dcef', '#f4e7c1', '#d7e3ef']
  const wall = walls[seed % walls.length]
  const awn = tone || ['#3d6fb6', '#2f8a5f', '#7d5bb5', '#c8492a', '#d99a1e'][(seed + 2) % 5]
  return cutTex(256, 256, (x) => {
    const outline = () => {
      x.moveTo(30, 236)
      x.lineTo(226, 236)
      x.lineTo(226, 70)
      x.lineTo(216, 70)
      x.lineTo(216, 46)
      x.lineTo(40, 46)
      x.lineTo(40, 70)
      x.lineTo(30, 70)
      x.closePath()
    }
    dieCut(x, outline)
    wash(x, wall, () => x.rect(38, 70, 180, 166))
    inkPath(x, () => x.rect(38, 70, 180, 166))
    // cornice and sign board with the number
    wash(x, '#3a3644', () => x.rect(30, 62, 196, 12))
    wash(x, '#fbf6ea', () => x.rect(64, 46, 128, 22))
    inkPath(x, () => {
      x.rect(30, 62, 196, 12)
      x.rect(64, 46, 128, 22)
    }, 2.5)
    x.fillStyle = INKH
    x.font = '500 18px "DM Mono", monospace'
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.fillText(String(id), 128, 58)
    // window with warm light, and the door
    const glow = x.createLinearGradient(0, 128, 0, 214)
    glow.addColorStop(0, '#ffe8b0')
    glow.addColorStop(1, '#f2b45e')
    x.fillStyle = glow
    x.fillRect(56, 128, 92, 82)
    inkPath(x, () => {
      x.rect(56, 128, 92, 82)
      x.moveTo(102, 128)
      x.lineTo(102, 210)
      x.moveTo(56, 168)
      x.lineTo(148, 168)
    }, 2.5)
    wash(x, '#59566a', () => x.rect(164, 132, 38, 104))
    inkPath(x, () => x.rect(164, 132, 38, 104), 2.5)
    x.fillStyle = '#e4b84f'
    x.beginPath()
    x.arc(194, 186, 3.5, 0, Math.PI * 2)
    x.fill()
    // striped, scalloped awning
    for (let i = 0; i < 8; i++) {
      x.fillStyle = i % 2 ? '#fbf6ea' : awn
      x.beginPath()
      x.moveTo(48 + i * 20, 92)
      x.lineTo(68 + i * 20, 92)
      x.lineTo(68 + i * 20, 112)
      x.arc(58 + i * 20, 112, 10, 0, Math.PI)
      x.closePath()
      x.fill()
    }
    inkPath(x, () => {
      x.moveTo(48, 92)
      x.lineTo(208, 92)
      for (let i = 0; i < 8; i++) {
        x.moveTo(68 + i * 20, 112)
        x.arc(58 + i * 20, 112, 10, 0, Math.PI)
      }
      x.moveTo(48, 92)
      x.lineTo(48, 112)
      x.moveTo(208, 92)
      x.lineTo(208, 112)
    }, 2.2)
    // a plant by the door
    x.fillStyle = '#2f8a5f'
    for (const [dx, dy] of [[-6, -10], [4, -14], [10, -6], [-2, -4]]) {
      x.beginPath()
      x.ellipse(214 + dx, 214 + dy, 6, 10, dx * 0.08, 0, Math.PI * 2)
      x.fill()
    }
    wash(x, '#c8492a', () => x.rect(204, 216, 20, 18))
    inkPath(x, () => x.rect(204, 216, 20, 18), 2)
  })
}

function standee(w, h, mats, foot) {
  const b = new THREE.Group()
  const plane = new THREE.PlaneGeometry(w, h)
  plane.translate(0, h / 2, 0)
  const m = add(b, plane, mats.base)
  m.userData.noEdges = true
  m.userData.shadow = 'none'
  // the folded tab it stands on
  const tab = add(b, BOX(w * 0.62, foot * 0.12, foot), std('#fffdf7', 0.8), [0, foot * 0.06, -foot * 0.45])
  tab.userData.noEdges = true
  return { group: b, card: m }
}

function cutout(s, id, kind, seed) {
  const mk = (tex) => {
    const m = std('#ffffff', 0.85, 0, { map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide })
    inkify(m)
    return m
  }
  const mats = {}
  for (const [k, tone] of Object.entries(VARIANT)) {
    if (kind && k === 'peer') continue
    mats[k] = mk(kind ? bankArt(id, tone) : shopArt(id, tone, seed))
  }
  const w = kind ? 0.1 * s : 0.068 * s
  const h = kind ? 0.1125 * s : 0.068 * s
  const st = standee(w, h, mats, 0.03 * s)
  return { group: st.group, card: st.card, mats, top: h, mid: h * 0.45 }
}

function graph({ fw, fh }) {
  const g = new THREE.Group()
  const s = fw
  const X = (u) => (u - 0.5) * fw
  const Z = (v) => (v - 0.5) * fh
  const r0 = 0.032 * s
  const rand = (seed) => {
    const x = Math.sin(seed * 12.9898) * 43758.5453
    return x - Math.floor(x)
  }
  const backers = {}
  for (const [a, b] of EDGES) (backers[b] ||= []).push(a)

  // where every node lands in the embedding: investors near the companies they back,
  // Peer Group 160 packed into one neighbourhood, and VC 124 right beside 144
  const emb = {
    120: [0.3, 0.3, 0.42], 122: [0.72, 0.62, 0.36], 126: [0.78, 0.28, 0.46], 124: [0.34, 0.6, 0.31],
  }
  const peerC = [0.5, 0.5, 0.33]
  const peers = Object.keys(NODES).filter((id) => !NODES[id][2] && inside(NODES[id], PEER))
  peers.forEach((id, i) => {
    if (+id === PRED[1]) return
    const k = i + 0.5
    const phi = Math.acos(1 - (2 * k) / peers.length)
    const th = Math.PI * (1 + Math.sqrt(5)) * k
    emb[id] = [peerC[0] + 0.095 * Math.cos(th) * Math.sin(phi) + 0.03, peerC[1] + 0.09 * Math.sin(th) * Math.sin(phi) * 0.8, peerC[2] + 0.05 * Math.cos(phi)]
  })
  emb[PRED[1]] = [peerC[0] - 0.08, peerC[1] + 0.07, peerC[2] - 0.01]
  for (const id of Object.keys(NODES)) {
    if (emb[id]) continue
    const inv = backers[id].map((a) => emb[a])
    const c = inv.reduce((p, q) => [p[0] + q[0] / inv.length, p[1] + q[1] / inv.length, p[2] + q[2] / inv.length], [0, 0, 0])
    const a = rand(+id) * Math.PI * 2
    emb[id] = [c[0] + Math.cos(a) * 0.12, c[1] + Math.sin(a) * 0.1, c[2] + (rand(+id + 5) - 0.5) * 0.08]
  }
  const H = (h) => (h - 0.15) * 0.9 * s // embedding heights, kept low enough to stay in frame
  const E = (id) => new THREE.Vector3(X(emb[id][0]), H(emb[id][2]), Z(emb[id][1]))

  const peerMat = std(GOLD, 0.4, 0.1, { emissive: new THREE.Color(GOLD), emissiveIntensity: 0 })
  const predMat = std(CORAL, 0.35, 0.1, { emissive: new THREE.Color(CORAL), emissiveIntensity: 0 })
  inkify(peerMat)
  const nodes = {}
  let seed = 0
  for (const [id, [u, v, kind]] of Object.entries(NODES)) {
    const isPeer = !kind && peers.includes(id)
    const b = cutout(s, id, kind, seed++)
    g.add(b.group)
    nodes[id] = { m: b.group, card: b.card, mats: b.mats, mid: b.mid, c: new THREE.Vector3(), page: new THREE.Vector3(X(u), 0.002 * s, Z(v)), emb: E(id), isPeer, kind }
    b.group.position.copy(nodes[id].page)
    // the circle it was drawn in stays on the page, a ring to come back to
    decor(add(g, new THREE.TorusGeometry(0.03 * s, 0.0014 * s, 6, 32), std('#59566a', 0.6), [X(u), 0.002 * s, Z(v)], [Math.PI / 2, 0, 0]))
  }

  // edges follow their nodes: unit cylinders re-aimed every frame
  const unit = CYL(1, 1, 1, 8)
  const edgeMat = std('#4a4659', 0.6, 0.1)
  const up = new THREE.Vector3(0, 1, 0)
  const rods = EDGES.map(([a, b]) => ({ a, b, m: decor(add(g, unit, edgeMat)), r: 0.0016 * s }))
  const predRod = { a: PRED[0], b: PRED[1], m: decor(add(g, unit, predMat)), r: 0.0032 * s }
  const coinMat = std(GOLD, 0.3, 0.6, { emissive: new THREE.Color(GOLD), emissiveIntensity: 0 })
  const coins = [...EDGES, PRED].map((_, i) => {
    const m = decor(add(g, CYL(0.008 * s, 0.008 * s, 0.0025 * s, 20), coinMat))
    m.userData.phase = rand(i + 3)
    return m
  })
  const dir = new THREE.Vector3()
  const aim = (rod, A, Bv, frac = 1) => {
    dir.subVectors(Bv, A)
    const len = dir.length() * frac
    if (len < 1e-4) return (rod.m.visible = false)
    dir.normalize()
    rod.m.visible = true
    rod.m.position.copy(A).addScaledVector(dir, len / 2)
    rod.m.quaternion.setFromUnitVectors(up, dir)
    rod.m.scale.set(rod.r, len, rod.r)
  }

  // the vector space: a light box with three axes
  const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(fw * 0.86, 0.2 * s, fh * 0.8)), new THREE.LineBasicMaterial({ color: '#59566a', transparent: true, opacity: 0, depthWrite: false }))
  box.position.set(0, 0.21 * s, 0)
  g.add(box)
  const boxTag = labelSprite('embedding space', { w: 360, h: 64, bg: '#fbf9f4', font: '500 30px "DM Mono", monospace' })
  boxTag.scale.set(0.034 * s * boxTag.userData.aspect, 0.034 * s, 1)
  boxTag.position.set(-fw * 0.3, 0.33 * s, -fh * 0.4)
  g.add(boxTag)

  // the peer group's neighbourhood
  const hullC = E(peers[0]).clone().set(X(peerC[0]), H(peerC[2]), Z(peerC[1]))
  const hull = decor(add(g, new THREE.TorusGeometry(0.17 * s, 0.0022 * s, 8, 96), std(GOLD, 0.4, 0.3, { emissive: new THREE.Color(GOLD), emissiveIntensity: 0.4, transparent: true, opacity: 0 }), [hullC.x, hullC.y - 0.01 * s, hullC.z], [Math.PI / 2, 0, 0], [1, 0.75, 1]))
  const hullTag = labelSprite('Peer Group 160', { w: 330, h: 70, bg: GOLD, font: '800 34px "Bricolage Grotesque", sans-serif' })
  hullTag.scale.set(0.04 * s * hullTag.userData.aspect, 0.04 * s, 1)
  hullTag.position.copy(hullC).add(new THREE.Vector3(0.12 * s, 0.12 * s, 0))
  g.add(hullTag)

  // the distance that predicts the edge
  const distMat = std(CORAL, 0.4, 0, { emissive: new THREE.Color(CORAL), emissiveIntensity: 0, transparent: true, opacity: 0.9 })
  const dist = { m: decor(add(g, unit, distMat)), r: 0.0025 * s }
  const distTag = labelSprite('close → edge predicted', { w: 460, h: 70, bg: CORAL, fg: '#fff', border: CORAL, font: '500 30px "DM Mono", monospace' })
  distTag.scale.set(0.034 * s * distTag.userData.aspect, 0.034 * s, 1)
  g.add(distTag)

  // the step being shown, on a card behind the graph
  const steps = STEPS.map(stepTex)
  const stepMat = std('#ffffff', 0.6, 0, { map: steps[0] })
  const e = std('#1e1b2e', 0.6)
  // the camera frames the graph at its embedded height, not as it lies on the page
  const frameMark = add(g, BOX(0.01, 0.01, 0.01), std('#ffffff'), [0, 0.5 * s, 0])
  frameMark.visible = false
  frameMark.userData.noEdges = true
  const stepCard = decor(add(g, new THREE.Mesh(BOX(0.42 * s, 0.075 * s, 0.004 * s), [e, e, e, e, stepMat, stepMat]), [X(0.5), 0.05 * s, Z(1.06)], [-0.6, 0, 0]))

  const sm = THREE.MathUtils.smoothstep
  const P = new THREE.Vector3()
  const A = new THREE.Vector3()
  const Bv = new THREE.Vector3()
  let shownStep = 0
  return {
    group: g,
    anchors: { firm: pin(nodes[120].m, [0, 0.11 * s, 0]), startup: pin(nodes[134].m, [0, 0.07 * s, 0]), peers: hull, predicted: predRod.m },
    update(t, rise, paper) {
      const k = 1 - paper
      const c = (t % 16) * (k > 0.5 ? 1 : 0)
      // 0-2 drawn · 2-4.5 embed · 4.5-7 peers · 7-10.5 predict · 10.5-13 back down · 13-16 hold
      const lift = sm(c, 2, 4.5) * (1 - sm(c, 10.5, 13))
      const peerOn = sm(c, 4.5, 5.5) * (1 - sm(c, 10.2, 10.8))
      const measure = sm(c, 7, 7.6) * (1 - sm(c, 9.8, 10.4))
      const grow = sm(c, 8, 9.5)
      const step = c < 2 ? 0 : c < 4.5 ? 1 : c < 7 ? 2 : c < 10.5 ? 3 : 4
      for (const [id, n] of Object.entries(nodes)) {
        P.lerpVectors(n.page, n.emb, lift)
        P.y += Math.sin(Math.PI * lift) * 0.04 * s
        n.m.position.copy(P)
        n.c.copy(P).y += n.mid
        let want = n.isPeer && peerOn > 0.5 ? n.mats.peer : n.mats.base
        if ((+id === PRED[0] || +id === PRED[1]) && measure > 0.3) want = n.mats.pred
        if (n.card.material !== want) n.card.material = want
      }
      for (const r of rods) aim(r, nodes[r.a].c, nodes[r.b].c)
      predRod.m.visible = grow > 0.01
      if (predRod.m.visible) aim(predRod, nodes[PRED[0]].c, nodes[PRED[1]].c, grow)
      // money moving: a coin along every investment, firm to start-up
      coins.forEach((m, i) => {
        const [a, b] = i < EDGES.length ? EDGES[i] : PRED
        const f = (t * 0.25 + m.userData.phase) % 1
        m.position.lerpVectors(nodes[a].c, nodes[b].c, f)
        m.position.y += Math.sin(Math.PI * f) * 0.012 * s
        m.rotation.set(Math.PI / 2, 0, t * 4 + i)
        m.visible = k > 0.25 && f > 0.08 && f < 0.92 && (i < EDGES.length || grow > 0.98)
      })
      coinMat.emissiveIntensity = 0.45 * k
      predMat.emissiveIntensity = (0.4 + 0.3 * Math.sin(t * 4)) * k
      peerMat.emissiveIntensity = 0.35 * k
      box.material.opacity = 0.5 * lift * k
      boxTag.visible = lift > 0.6
      hull.material.opacity = peerOn
      hull.visible = hullTag.visible = peerOn > 0.05
      dist.m.visible = distTag.visible = measure > 0.05
      if (dist.m.visible) {
        A.copy(nodes[PRED[0]].m.position)
        Bv.copy(nodes[PRED[1]].m.position)
        A.y += 0.125 * s
        Bv.y += 0.085 * s
        aim(dist, A, Bv)
        distMat.emissiveIntensity = measure * k
        distTag.position.copy(A).add(Bv).multiplyScalar(0.5)
        distTag.position.y += 0.05 * s
      }
      if (step !== shownStep) {
        shownStep = step
        stepMat.map = steps[step]
        stepMat.needsUpdate = true
      }
      stepCard.visible = k > 0.5
    },
  }
}

/* ------------------------------------------------------------------
 * Hokaj & Ghanem 2026, Fig. 2 — the corner-cracked hole, sectioned the way
 * the figure is, under cyclic load. Above it, the surrogate: the four
 * geometry ratios in, the two vertex values out, wired to the A and C
 * vertices of the crack front as it grows.
 * ------------------------------------------------------------------ */
function crack() {
  const g = new THREE.Group()
  const Wd = 0.9
  const R = 0.28
  const t = 0.42
  const Ld = 1.5
  const shape = new THREE.Shape()
  shape.moveTo(-Wd, 0)
  shape.lineTo(-R, 0)
  shape.absarc(0, 0, R, Math.PI, 0, true)
  shape.lineTo(Wd, 0)
  shape.lineTo(Wd, Ld)
  shape.lineTo(-Wd, Ld)
  shape.lineTo(-Wd, 0)
  const plate = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 40 })
  plate.rotateX(-Math.PI / 2)
  const plateMesh = add(g, plate, std('#cdd2d8', 0.4, 0.75))
  add(g, dashes([0, -0.05, 0], [0, t + 0.25, 0], 0.006, 0.05, 0.03), std(INKC, 0.5)).userData.noEdges = true

  // the cyclic load: arrows pulling the far end, breathing with the cycle
  const loadMat = std(GOLD, 0.35, 0.3, { emissive: new THREE.Color(GOLD), emissiveIntensity: 0 })
  const arrows = [-0.74, 0.74].map((x) => {
    const a = new THREE.Group()
    a.position.set(x, t + 0.05, -Ld + 0.25)
    add(a, CYL(0.03, 0.03, 0.36, 12), loadMat, [0, 0, -0.18], [Math.PI / 2, 0, 0])
    add(a, new THREE.ConeGeometry(0.075, 0.16, 16), loadMat, [0, 0, -0.42], [-Math.PI / 2, 0, 0])
    g.add(a)
    return a
  })

  let a = 0.26
  let c = 0.44
  const crackMat = std(CORAL, 0.5, 0, { side: THREE.DoubleSide, emissive: new THREE.Color(CORAL), emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -2 })
  const crackMesh = decor(add(g, new THREE.BufferGeometry(), crackMat, [0, 0, 0.003]), true)
  const front = decor(add(g, new THREE.BufferGeometry(), std('#8a2a1a', 0.4), [0, 0, 0.006]), true)
  const vMat = std(GOLD, 0.3, 0.3, { emissive: new THREE.Color(GOLD), emissiveIntensity: 0 })
  const vA = decor(add(g, SPH(0.035, 16), vMat), true)
  const vC = decor(add(g, SPH(0.035, 16), vMat), true)

  // the network: four geometry ratios in, two hidden layers, the two vertex K values out
  const net = new THREE.Group()
  net.position.set(0, 1.2, 0)
  g.add(net)
  const layers = [4, 6, 6, 2]
  const nodeMat = layers.map(() => std(CREAM, 0.45, 0.05, { emissive: new THREE.Color(CORAL), emissiveIntensity: 0 }))
  const nodes = layers.map((n, li) =>
    Array.from({ length: n }, (_, i) => {
      const p = new THREE.Vector3(-0.66 + li * 0.44, (i - (n - 1) / 2) * 0.12, 0)
      add(net, SPH(0.036, 18), nodeMat[li], p.toArray())
      return p
    })
  )
  const wires = []
  for (let li = 0; li < layers.length - 1; li++) for (const p of nodes[li]) for (const q of nodes[li + 1]) wires.push(rod(p.toArray(), q.toArray(), 0.0045, 4))
  add(net, mergeGeometries(wires), std('#9c98a8', 0.6)).userData.noEdges = true
  ;['a/t', 'a/c', 'R/t', 'W/R'].forEach((l, i) => add(net, card(0.2, 0.085, 0.006, textTex([l], { w: 200, h: 86, font: '500 42px "DM Mono", monospace' })), [nodes[0][i].x - 0.2, nodes[0][i].y, 0]).userData.noEdges = true)
  ;['K at C', 'K at A'].forEach((l, i) => add(net, card(0.24, 0.085, 0.006, textTex([l], { w: 240, h: 86, bg: '#1e1b2e', fg: '#e4b84f', font: '800 38px "Bricolage Grotesque", sans-serif' })), [nodes[3][i].x + 0.22, nodes[3][i].y, 0]).userData.noEdges = true)
  // dashed leads from the outputs down to the vertices they predict
  const leadMat = std(GOLD, 0.4, 0, { emissive: new THREE.Color(GOLD), emissiveIntensity: 0 })
  const leads = [0, 1].map(() => decor(add(g, new THREE.BufferGeometry(), leadMat)))
  const outWorld = (i) => nodes[3][i].clone().add(net.position)

  function shapeCrack() {
    const sh = new THREE.Shape()
    sh.moveTo(R, 0)
    const pts = []
    for (let i = 0; i <= 40; i++) {
      const p = (i / 40) * (Math.PI / 2)
      sh.lineTo(R + c * Math.cos(p), a * Math.sin(p))
      pts.push(new THREE.Vector3(R + c * Math.cos(p), a * Math.sin(p), 0))
    }
    sh.lineTo(R, 0)
    crackMesh.geometry.dispose()
    crackMesh.geometry = new THREE.ShapeGeometry(sh, 1)
    front.geometry.dispose()
    front.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.012, 6, false)
    vA.position.set(R, a, 0.02)
    vC.position.set(R + c, 0.012, 0.02)
    ;[vC, vA].forEach((vtx, i) => {
      leads[i].geometry.dispose()
      leads[i].geometry = dashes(outWorld(i).toArray(), vtx.position.toArray(), 0.006, 0.04, 0.025)
    })
  }
  shapeCrack()
  let last = -1

  return {
    group: g,
    anchors: { crack: vC, vertex: vA, net: pin(net, [0, 0.35, 0]), load: arrows[1] },
    update(time, rise, paper) {
      const k = 1 - paper
      const load = 0.5 + 0.5 * Math.sin(time * 4)
      arrows.forEach((ar) => (ar.scale.z = 0.7 + 0.5 * load))
      loadMat.emissiveIntensity = 0.5 * load * k
      plateMesh.scale.z = 1 + 0.004 * load
      crackMat.emissiveIntensity = (0.2 + 0.4 * load) * k
      vMat.emissiveIntensity = 1.2 * k
      leadMat.emissiveIntensity = 0.8 * k
      // a forward pass: the activation sweeps from the inputs to the outputs
      const sweep = (time * 0.9) % 1.6
      nodeMat.forEach((m, li) => (m.emissiveIntensity = Math.max(0, 1 - Math.abs(sweep - li * 0.33) * 4) * 0.9 * k))
      leads.forEach((l) => (l.visible = k > 0.2))
      // and the crack grows a little every few hundred cycles, then the loop starts over
      const step = Math.floor(((time * 0.1) % 1) * 20)
      if (step !== last) {
        last = step
        const f = step / 20
        a = 0.16 + 0.2 * f
        c = 0.26 + 0.3 * f
        shapeCrack()
      }
    },
  }
}

/* ------------------------------------------------------------------
 * CADME-1k Fig. 2 — MotorBase_NEMA23 replaying its own feature tree:
 * the sketch, the extrude, then the mate onto its stepper. Round it, the
 * twelve modalities the dataset keeps for every assembly (Table I),
 * coloured by the four dimensions they belong to.
 * ------------------------------------------------------------------ */
const MODALITIES = [
  ['3D Geometry', 'geo'], ['Eng. Drawing', 'geo'], ['Param. Script', 'geo'],
  ['Feature Tree', 'design'], ['Param. Values', 'design'], ['Unitless Params', 'design'], ['Const. Graph', 'design'],
  ['Mate Graph', 'asm'], ['BOM', 'asm'], ['Exploded View', 'asm'],
  ['Part Seg.', 'sem'], ['Nat. Language', 'sem'],
]
const DIM = { geo: ['#3d6fb6', 'GEOMETRY & DOCS'], design: ['#2f8a5f', 'DESIGN PROCESS'], asm: ['#d99a1e', 'ASSEMBLY'], sem: ['#7d5bb5', 'SEMANTIC'] }

function modalityTex(name, dim, i) {
  const [col, label] = DIM[dim]
  return canvasTex(320, 220, (x, w, h) => {
    x.fillStyle = '#fbf9f4'
    x.fillRect(0, 0, w, h)
    x.fillStyle = col
    x.fillRect(0, 0, w, 40)
    x.fillStyle = '#fff'
    x.font = '500 17px "DM Mono", monospace'
    x.fillText(label, 14, 27)
    x.fillStyle = '#1e1b2e'
    x.font = '800 32px "Bricolage Grotesque", sans-serif'
    x.fillText(name, 14, 84)
    // a little picture of each
    x.strokeStyle = col
    x.fillStyle = col
    x.lineWidth = 3
    const ox = 14
    const oy = 110
    const pics = [
      () => { x.strokeRect(ox + 20, oy + 30, 60, 50); x.beginPath(); x.moveTo(ox + 20, oy + 30); x.lineTo(ox + 45, oy + 8); x.lineTo(ox + 105, oy + 8); x.lineTo(ox + 80, oy + 30); x.moveTo(ox + 105, oy + 8); x.lineTo(ox + 105, oy + 58); x.lineTo(ox + 80, oy + 80); x.stroke() },
      () => { x.strokeRect(ox, oy + 10, 70, 70); x.beginPath(); x.arc(ox + 35, oy + 45, 18, 0, 7); x.stroke(); x.strokeRect(ox + 90, oy + 38, 120, 16); x.strokeRect(ox + 230, oy + 10, 16, 70) },
      () => { x.font = '500 20px "DM Mono", monospace'; x.fillText('def build(p):', ox, oy + 28); x.fillText('  extrude(sk, p.t)', ox, oy + 56); x.fillText('  cut(holes)', ox, oy + 84) },
      () => { x.beginPath(); x.arc(ox + 20, oy + 15, 8, 0, 7); x.moveTo(ox + 20, oy + 23); x.lineTo(ox + 20, oy + 80); for (const y of [40, 62, 80]) { x.moveTo(ox + 20, oy + y); x.lineTo(ox + 50, oy + y) } x.stroke(); x.font = '500 18px "DM Mono", monospace'; ['Sketch1', 'Extrude1', 'Cut-Holes'].forEach((t, j) => x.fillText(t, ox + 58, oy + 46 + j * 20)) },
      () => { x.font = '500 21px "DM Mono", monospace'; x.fillText('bore  = 38.10', ox, oy + 30); x.fillText('holes = 5.50', ox, oy + 58); x.fillText('pitch = 47.14', ox, oy + 86) },
      () => { x.font = '500 21px "DM Mono", monospace'; x.fillText('bore/L  = 0.33', ox, oy + 30); x.fillText('hole/L  = 0.05', ox, oy + 58); x.fillText('pitch/L = 0.41', ox, oy + 86) },
      () => { const P = [[30, 20], [100, 15], [160, 50], [70, 75], [200, 85]]; x.beginPath(); [[0, 1], [1, 2], [0, 3], [3, 2], [2, 4]].forEach(([a, b]) => { x.moveTo(ox + P[a][0], oy + P[a][1]); x.lineTo(ox + P[b][0], oy + P[b][1]) }); x.stroke(); P.forEach(([px, py]) => { x.beginPath(); x.arc(ox + px, oy + py, 8, 0, 7); x.fill() }) },
      () => { x.strokeRect(ox + 10, oy + 20, 60, 50); x.strokeRect(ox + 150, oy + 20, 60, 50); x.beginPath(); x.moveTo(ox + 70, oy + 45); x.lineTo(ox + 150, oy + 45); x.stroke(); x.font = '500 16px "DM Mono", monospace'; x.fillText('concentric', ox + 70, oy + 38) },
      () => { x.font = '500 19px "DM Mono", monospace'; ['1  MotorBase', '1  NEMA23 motor', '4  M5 screw'].forEach((t, j) => x.fillText(t, ox, oy + 28 + j * 28)) },
      () => { x.strokeRect(ox + 90, oy + 4, 60, 14); x.strokeRect(ox + 95, oy + 40, 50, 40); for (const dx of [70, 170]) { x.beginPath(); x.moveTo(ox + dx, oy + 6); x.lineTo(ox + dx, oy + 30); x.stroke() } x.beginPath(); x.moveTo(ox + 120, oy + 20); x.lineTo(ox + 120, oy + 38); x.stroke() },
      () => { [['#3d6fb6', 0], ['#e8604c', 1], ['#2f8a5f', 2]].forEach(([c, j]) => { x.fillStyle = c; x.fillRect(ox + j * 70, oy + 20, 64, 50) }) },
      () => { x.font = '500 18px "DM Mono", monospace'; x.fillStyle = '#1e1b2e'; x.fillText('"A base plate that', ox, oy + 30); x.fillText(' locates a NEMA 23', ox, oy + 56); x.fillText(' stepper…"', ox, oy + 82) },
    ]
    pics[i]()
  })
}

function cad() {
  const g = new THREE.Group()
  const mm = 1 / 40
  const plate = new THREE.Shape()
  const hw = 40 * mm
  plate.moveTo(-hw, -hw)
  plate.lineTo(hw, -hw)
  plate.lineTo(hw, hw)
  plate.lineTo(-hw, hw)
  plate.lineTo(-hw, -hw)
  const HOLES = [[-23.57, -23.57], [23.57, -23.57], [23.57, 23.57], [-23.57, 23.57]]
  const hole = (x, y, r) => {
    const p = new THREE.Path()
    p.absarc(x, y, r, 0, Math.PI * 2, true)
    plate.holes.push(p)
  }
  hole(0, 0, 19.05 * mm)
  for (const [x, y] of HOLES) hole(x * mm, y * mm, 2.75 * mm)
  const thick = 7.5 * mm
  const base = new THREE.ExtrudeGeometry(plate, { depth: thick, bevelEnabled: true, bevelThickness: 0.4 * mm, bevelSize: 0.4 * mm, bevelSegments: 1, curveSegments: 40 })
  base.rotateX(-Math.PI / 2)
  const top = new THREE.Group()
  g.add(top)
  const baseMesh = add(top, base, std('#c9ced4', 0.35, 0.9))
  // the sketch it was extruded from, in the dataset's coral
  const sketchMat = std(CORAL, 0.4, 0, { emissive: new THREE.Color(CORAL), emissiveIntensity: 0 })
  const sk = [rod([-hw, 0, -hw], [hw, 0, -hw], 0.5 * mm), rod([hw, 0, -hw], [hw, 0, hw], 0.5 * mm), rod([hw, 0, hw], [-hw, 0, hw], 0.5 * mm), rod([-hw, 0, hw], [-hw, 0, -hw], 0.5 * mm)]
  sk.push(at(new THREE.TorusGeometry(19.05 * mm, 0.5 * mm, 6, 64), 0, 0, 0, Math.PI / 2))
  for (const [x, y] of HOLES) sk.push(at(new THREE.TorusGeometry(2.75 * mm, 0.45 * mm, 6, 24), x * mm, 0, y * mm, Math.PI / 2))
  const sketch = decor(add(g, mergeGeometries(sk), sketchMat))

  const motor = new THREE.Group()
  g.add(motor)
  const body = new THREE.Shape()
  const b = 28.2 * mm
  const ch = 5 * mm
  body.moveTo(-b + ch, -b)
  body.lineTo(b - ch, -b)
  body.lineTo(b, -b + ch)
  body.lineTo(b, b - ch)
  body.lineTo(b - ch, b)
  body.lineTo(-b + ch, b)
  body.lineTo(-b, b - ch)
  body.lineTo(-b, -b + ch)
  body.lineTo(-b + ch, -b)
  const stack = (h, y, mat) => {
    const geo = new THREE.ExtrudeGeometry(body, { depth: h, bevelEnabled: false })
    geo.rotateX(-Math.PI / 2)
    geo.translate(0, y, 0)
    add(motor, geo, mat)
  }
  const black = std('#2a2733', 0.5, 0.3)
  const alu = std('#d9dde2', 0.3, 0.85)
  stack(10 * mm, 0, alu)
  stack(38 * mm, 10 * mm, black)
  stack(8 * mm, 48 * mm, alu)
  const flangeTop = 56 * mm
  add(motor, CYL(19.05 * mm, 19.05 * mm, 1.6 * mm, 48), alu, [0, flangeTop + 0.8 * mm, 0])
  add(motor, CYL(3.175 * mm, 3.175 * mm, 21 * mm, 20), std('#e7e9ec', 0.2, 1), [0, flangeTop + 10.5 * mm, 0])
  add(motor, BOX(14 * mm, 8 * mm, 6 * mm), black, [0, 5 * mm, b + 3 * mm])
  add(motor, tube([[0, 5 * mm, b + 6 * mm], [0, 3 * mm, b + 20 * mm], [12 * mm, 1.5 * mm, b + 34 * mm], [30 * mm, 1.5 * mm, b + 40 * mm]], 1.6 * mm, 24, 6), std(CORAL, 0.5))

  const screws = HOLES.map(([x, y]) => {
    const sc = new THREE.Group()
    add(sc, CYL(4.2 * mm, 4.2 * mm, 5 * mm, 24), std('#3a3644', 0.4, 0.6), [0, 2.5 * mm, 0])
    add(sc, CYL(2.4 * mm, 2.4 * mm, 16 * mm, 12), std('#9aa0a8', 0.35, 0.9), [0, -8 * mm, 0])
    sc.position.set(x * mm, 0, y * mm)
    g.add(sc)
    return sc
  })
  const glyph = std(CORAL, 0.4, 0, { emissive: new THREE.Color(CORAL), emissiveIntensity: 0, transparent: true, opacity: 0.9 })
  const axis = decor(add(g, dashes([0, 2 * mm, 0], [0, 150 * mm, 0], 0.5 * mm, 4 * mm, 2.5 * mm), glyph))

  // the ring of modalities
  const ring = new THREE.Group()
  ring.position.y = 26 * mm
  g.add(ring)
  const RR = 64 * mm
  MODALITIES.forEach(([name, dim], i) => {
    const a = (i / MODALITIES.length) * Math.PI * 2
    const m = add(ring, card(30 * mm, 20.6 * mm, 0.8 * mm, modalityTex(name, dim, i), DIM[dim][0]), [Math.sin(a) * RR, Math.sin(a * 3) * 3 * mm, Math.cos(a) * RR], [0, a, 0])
    m.userData.noEdges = true
  })

  const pose = (e, ex) => {
    top.position.y = flangeTop + (2 + 30 * e) * mm
    top.scale.y = Math.max(0.02, ex)
    sketch.position.y = top.position.y + 0.2 * mm
    for (const sc of screws) sc.position.y = top.position.y + thick * Math.max(ex, 0.02) + (0.2 + 30 * e + 40 * (1 - ex)) * mm
  }
  pose(1, 1)

  return {
    group: g,
    anchors: { plate: pin(top, [hw, thick, hw]), modality: pin(ring, [0, 12 * mm, RR]), axis: pin(g, [0, 140 * mm, 0]), motor: pin(motor, [b, 30 * mm, b]) },
    update(t, rise, paper) {
      const k = 1 - paper
      // the feature tree, replayed: sketch, extrude, mate, hold, apart again
      const c = (t / 10) % 1
      const ex = THREE.MathUtils.smoothstep(c, 0.12, 0.3) * (1 - THREE.MathUtils.smoothstep(c, 0.92, 1))
      const e = 1 - THREE.MathUtils.smoothstep(c, 0.34, 0.55) + THREE.MathUtils.smoothstep(c, 0.78, 0.92)
      pose(Math.min(1, e), ex)
      sketch.visible = ex < 0.95
      sketchMat.emissiveIntensity = (1 - ex) * 1.2 * k
      screws.forEach((sc) => (sc.visible = ex > 0.6))
      glyph.emissiveIntensity = 0.9 * k
      axis.visible = k > 0.15
      ring.rotation.y = t * 0.12
      ring.visible = k > 0.1
    },
  }
}

/* ------------------------------------------------------------------
 * TRACE Fig. 1 — the Government's documents on one side, the contractor's
 * on the other, each finding threaded to its exact passage through the
 * retrieval hub; the 72 verdicts fill in one at a time (Table IV's counts),
 * and the last word is a person's stamp.
 * ------------------------------------------------------------------ */
function sheetTex(title, sub, accent, marks) {
  return canvasTex(256, 340, (x, w, h) => {
    x.fillStyle = '#fbf9f4'
    x.fillRect(0, 0, w, h)
    x.fillStyle = accent
    x.fillRect(0, 0, w, 10)
    x.fillStyle = '#1e1b2e'
    x.font = '800 30px "Bricolage Grotesque", sans-serif'
    x.fillText(title, 18, 52)
    x.font = '500 13px "DM Mono", monospace'
    x.fillStyle = '#6a6680'
    x.fillText(sub, 18, 74)
    for (let i = 0; i < 14; i++) {
      const y = 100 + i * 16
      const len = 150 + ((i * 53) % 70)
      if (marks.includes(i)) {
        x.fillStyle = 'rgba(232,96,76,0.35)'
        x.fillRect(14, y - 7, len + 8, 13)
      }
      x.fillStyle = '#b9b4c4'
      x.fillRect(18, y - 3, len, 5)
    }
  })
}

function trace() {
  const g = new THREE.Group()
  const gov = [['PWS', 'Performance Work Stmt'], ['TRD', 'Technical Reqs'], ['CDRL', 'Data Reqs List']]
  const con = [['A001', 'Program Mgmt Plan'], ['A003', 'Status Report'], ['A005', 'Design']]
  const sw = 0.5
  const sh = 0.66
  const paperMat = std('#f4f1ea', 0.7)
  const place = (list, x0, dir, accent, marks) =>
    list.forEach(([t, s], i) => {
      const tex = sheetTex(t, s, accent, marks[i])
      add(g, BOX(sw, sh, 0.012), [paperMat, paperMat, paperMat, paperMat, std('#ffffff', 0.7, 0, { map: tex }), paperMat], [x0 + dir * i * 0.16, sh / 2 + 0.02, -0.35 + i * 0.32], [-0.1, dir * 0.35, 0])
      add(g, BOX(0.03, sh * 0.8, 0.03), std('#9c98a8', 0.6), [x0 + dir * i * 0.16, sh * 0.4, -0.35 + i * 0.32 - 0.1], [0.35, 0, 0])
    })
  place(gov, -1.15, 1, '#3d6fb6', [[1, 5, 9], [2, 7], [4, 11]])
  place(con, 1.15, -1, '#e8604c', [[3, 8], [1, 6, 12], [5, 10]])
  decor(add(g, card(0.5, 0.09, 0.01, textTex(['GROUND TRUTH'], { w: 300, h: 54, bg: '#3d6fb6', fg: '#fff', font: '500 24px "DM Mono", monospace' })), [-0.95, 0.03, 0.42], [-Math.PI / 2 + 0.2, 0.35, 0]))
  decor(add(g, card(0.5, 0.09, 0.01, textTex(['UNDER REVIEW'], { w: 300, h: 54, bg: '#e8604c', fg: '#fff', font: '500 24px "DM Mono", monospace' })), [0.95, 0.03, 0.42], [-Math.PI / 2 + 0.2, -0.35, 0]))

  const hub = new THREE.Group()
  hub.position.set(0, 0.52, 0)
  g.add(hub)
  add(hub, CYL(0.16, 0.16, 0.06, 36), std('#59566a', 0.45, 0.4))
  add(hub, new THREE.TorusGeometry(0.2, 0.012, 8, 48), std(GOLD, 0.3, 0.6), [0, 0, 0], [Math.PI / 2, 0, 0])
  add(hub, CYL(0.02, 0.02, 0.52, 10), std('#9c98a8', 0.5), [0, -0.26, 0])

  const threadMat = std(CORAL, 0.4, 0, { emissive: new THREE.Color(CORAL), emissiveIntensity: 0 })
  const curves = []
  for (const [a, b] of [
    [[-1.1, 0.6, -0.3], [1.1, 0.5, -0.32]],
    [[-0.95, 0.45, 0.0], [0.97, 0.62, 0.0]],
    [[-0.8, 0.38, 0.3], [0.8, 0.4, 0.3]],
    [[-1.05, 0.3, -0.33], [0.95, 0.35, 0.0]],
  ]) {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(...a), new THREE.Vector3(a[0] * 0.5, 0.62, a[2] * 0.6), new THREE.Vector3(0, 0.55, 0), new THREE.Vector3(b[0] * 0.5, 0.62, b[2] * 0.6), new THREE.Vector3(...b)])
    curves.push(c)
    add(g, new THREE.TubeGeometry(c, 60, 0.008, 6, false), threadMat).userData.noEdges = true
  }
  const beads = curves.map(() => decor(add(g, SPH(0.022, 12), std(GOLD, 0.3, 0.2, { emissive: new THREE.Color(GOLD), emissiveIntensity: 1.2 }))))

  // the cited matrix: 24 requirements by 3 deliverables, TRACE's verdicts in Table IV's proportions
  const verdicts = [[std('#6fbf8e', 0.5), 7], [std('#e4b84f', 0.5), 46], [std('#b9b4c4', 0.5), 14], [std('#d0533c', 0.5), 5]]
  verdicts.forEach(([m]) => inkify(m))
  const pending = std('#efe8da', 0.6)
  const cells = []
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const [m, n] of verdicts) for (let i = 0; i < n; i++) cells.push(m)
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[cells[i], cells[j]] = [cells[j], cells[i]]
  }
  const tiles = cells.map((m, i) => {
    const tile = add(g, BOX(0.068, 0.03, 0.066), pending, [-0.86 + Math.floor(i / 3) * 0.075, 0.015, 0.78 + (i % 3) * 0.08])
    tile.userData.verdict = m
    return tile
  })
  // the reviewer's stamp, which comes down once every cell has a verdict
  const stamp = new THREE.Group()
  g.add(stamp)
  add(stamp, CYL(0.035, 0.05, 0.2, 20), std('#7a3b2e', 0.5, 0.1), [0, 0.18, 0])
  add(stamp, SPH(0.07, 20), std('#7a3b2e', 0.5, 0.1), [0, 0.3, 0])
  add(stamp, BOX(0.34, 0.06, 0.16), std('#2b2733', 0.5, 0.2), [0, 0.05, 0])
  const ink = decor(add(g, card(0.34, 0.16, 0.002, textTex(['HUMAN DECIDES'], { w: 340, h: 160, bg: '#fbf9f4', fg: '#c8492a', border: '#c8492a', font: '800 44px "Bricolage Grotesque", sans-serif' })), [0.56, 0.042, 0.86], [-Math.PI / 2, 0, -0.12]))

  return {
    group: g,
    anchors: { gov: pin(g, [-1.05, 0.72, -0.2]), con: pin(g, [1.05, 0.72, -0.2]), hub: pin(hub, [0, 0.05, 0]), matrix: tiles[40], stamp: stamp },
    update(t, rise, paper) {
      const k = 1 - paper
      threadMat.emissiveIntensity = 0.5 * k
      beads.forEach((m, i) => {
        curves[i].getPoint((t * 0.18 + i * 0.27) % 1, m.position)
        m.visible = k > 0.25
      })
      hub.rotation.y = t * 0.4
      const c = (t / 14) % 1
      const shown = Math.floor(THREE.MathUtils.clamp((c - 0.05) / 0.65, 0, 1) * tiles.length)
      tiles.forEach((tile, i) => {
        const want = k > 0.5 && i < shown ? tile.userData.verdict : pending
        if (tile.material !== want) tile.material = want
      })
      // the stamp: hover, come down at 0.75, lift away
      const down = THREE.MathUtils.smoothstep(c, 0.72, 0.76) * (1 - THREE.MathUtils.smoothstep(c, 0.8, 0.86))
      const away = 1 - THREE.MathUtils.smoothstep(c, 0.6, 0.7) + THREE.MathUtils.smoothstep(c, 0.86, 0.98)
      stamp.position.set(0.56, 0.04 + (1 - down) * 0.3 + away * 0.25, 0.86)
      stamp.rotation.y = -0.12
      ink.visible = k > 0.4 && c > 0.76
    },
  }
}

/**
 * `rot` turns a fitted model to the angle its figure is seen from; `fit`
 * scales it within the page; `onFigure` lays it out on the figure itself.
 */
export const MODELS = {
  ald: { build: ald, rot: -0.35, fit: 1 },
  conv: { build: conv, onFigure: true },
  graph: { build: graph, onFigure: true },
  crack: { build: crack, rot: 0.45, fit: 0.85 },
  cad: { build: cad, rot: 0.5, fit: 0.95, maxHeight: 1.6 },
  trace: { build: trace, rot: 0, fit: 1 },
}
