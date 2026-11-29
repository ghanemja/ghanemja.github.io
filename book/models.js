import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { LINE } from './ink.js'

/**
 * What stands up off each figure. Every model is built from the figure it
 * sits on: the patent drawings' parts stand on the very lines that drew
 * them (`onFigure`, laid out in the figure's own coordinates), and the
 * papers' figures become the object they describe.
 *
 * build({ fw, fh }) gets the figure's printed width and depth in world units
 * and returns { group, update(t, rise, paper) }.
 */

const CORAL = '#e8604c'
const GOLD = '#e4b84f'
const INKC = '#2b2733'
const CREAM = '#efe8da'

const std = (color, roughness = 0.5, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
const steel = () => std('#c9ced4', 0.3, 1)
const dark = () => std('#2b2733', 0.45, 0.35)

function add(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale) {
  const m = new THREE.Mesh(geo, mat)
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

/* ------------------------------------------------------------------
 * 2022 · IJRC — a cold-walled ALD reactor run from an FPGA board
 * ------------------------------------------------------------------ */
function ald() {
  const g = new THREE.Group()
  const st = steel()
  const dk = dark()
  const coral = std(CORAL, 0.4, 0.1, { emissive: new THREE.Color(CORAL), emissiveIntensity: 0 })
  const coral2 = coral.clone()
  // the frame it stands on
  add(g, rbox(2.5, 0.09, 1.4, 0.04), std('#59566a', 0.55, 0.4), [0, 0.045, 0])
  // the chamber: a horizontal steel barrel with flanged ends and a viewport
  const cx = -0.4
  const cy = 0.68
  const cz = -0.1
  add(g, CYL(0.34, 0.34, 1.1, 40), st, [cx, cy, cz], [0, 0, Math.PI / 2])
  for (const s of [-1, 1]) {
    add(g, CYL(0.42, 0.42, 0.07, 40), st, [cx + s * 0.56, cy, cz], [0, 0, Math.PI / 2])
    add(g, CYL(0.4, 0.4, 0.05, 40), st, [cx + s * 0.62, cy, cz], [0, 0, Math.PI / 2])
    add(g, BOX(0.14, 0.42, 0.7), dk, [cx + s * 0.34, 0.3, cz])
    // bolts round the flange
    const bolts = []
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      bolts.push(at(CYL(0.022, 0.022, 0.1, 8), cx + s * 0.56, cy + Math.cos(a) * 0.38, cz + Math.sin(a) * 0.38, 0, 0, Math.PI / 2))
    }
    add(g, mergeGeometries(bolts), dk)
  }
  add(g, CYL(0.12, 0.12, 0.14, 28), st, [cx, cy, cz + 0.35], [Math.PI / 2, 0, 0])
  add(g, CYL(0.085, 0.085, 0.15, 28), std('#8fb4c9', 0.1, 0.2, { transparent: true, opacity: 0.6 }), [cx, cy, cz + 0.36], [Math.PI / 2, 0, 0])
  // two precursor lines, each with a pneumatic ALD valve (coral cap) and its bottle
  const valves = []
  for (const [i, x] of [-0.7, -0.2].entries()) {
    add(g, CYL(0.035, 0.035, 0.34, 14), st, [x, cy + 0.5, cz])
    add(g, BOX(0.13, 0.1, 0.13), st, [x, cy + 0.68, cz])
    valves.push(add(g, CYL(0.065, 0.065, 0.12, 24), i ? coral2 : coral, [x, cy + 0.79, cz]))
    add(g, CYL(0.12, 0.12, 0.46, 32), std(i ? '#d9d4c8' : '#b8c2cc', 0.35, 0.6), [x, 0.32, -0.6])
    add(g, SPH(0.12, 24), std(i ? '#d9d4c8' : '#b8c2cc', 0.35, 0.6), [x, 0.55, -0.6], [0, 0, 0], [1, 0.5, 1])
    add(g, tube([[x, 0.6, -0.6], [x, 0.86, -0.55], [x, cy + 0.66, -0.25], [x, cy + 0.68, cz - 0.06]], 0.022, 40), st)
  }
  // pressure gauge on top
  add(g, CYL(0.03, 0.03, 0.2, 12), st, [cx + 0.35, cy + 0.42, cz])
  add(g, CYL(0.1, 0.1, 0.04, 32), st, [cx + 0.35, cy + 0.54, cz + 0.02], [Math.PI / 2, 0, 0])
  add(g, CYL(0.085, 0.085, 0.045, 32), std('#f4f1ea', 0.6), [cx + 0.35, cy + 0.54, cz + 0.025], [Math.PI / 2, 0, 0])
  // the pump line, down to the vacuum pump
  add(g, tube([[cx + 0.64, cy, cz], [0.45, cy, cz], [0.6, 0.55, -0.35], [0.62, 0.32, -0.42]], 0.06, 40), st)
  add(g, rbox(0.46, 0.3, 0.36, 0.04), dk, [0.68, 0.24, -0.42])
  add(g, CYL(0.12, 0.12, 0.28, 28), std('#59566a', 0.5, 0.5), [0.95, 0.24, -0.42], [0, 0, Math.PI / 2])

  // the FPGA prototyping board that drives it
  const bx = 0.62
  const bz = 0.32
  const by = 0.13
  const pcb = std('#1f5f4a', 0.55, 0.05)
  add(g, BOX(0.86, 0.025, 0.56), pcb, [bx, by, bz])
  const legs = []
  for (const [dx, dz] of [[-0.39, -0.24], [0.39, -0.24], [-0.39, 0.24], [0.39, 0.24]]) legs.push(at(CYL(0.018, 0.018, 0.04, 10), bx + dx, by - 0.03, bz + dz))
  add(g, mergeGeometries(legs), std(GOLD, 0.3, 1))
  add(g, BOX(0.2, 0.03, 0.2), std('#1b1a22', 0.4, 0.2), [bx - 0.08, by + 0.025, bz - 0.02])
  add(g, BOX(0.12, 0.012, 0.12), std('#b8bcc4', 0.35, 0.8), [bx - 0.08, by + 0.046, bz - 0.02])
  const pins = []
  for (let i = 0; i < 18; i++) pins.push(at(BOX(0.022, 0.05, 0.022), bx - 0.38 + i * 0.045, by + 0.035, bz - 0.24))
  for (let i = 0; i < 18; i++) pins.push(at(BOX(0.022, 0.05, 0.022), bx - 0.38 + i * 0.045, by + 0.035, bz - 0.2))
  add(g, mergeGeometries(pins), std('#1b1a22', 0.5, 0.2))
  const sw = []
  for (let i = 0; i < 6; i++) sw.push(at(BOX(0.035, 0.03, 0.05), bx + 0.12 + i * 0.05, by + 0.025, bz + 0.2))
  add(g, mergeGeometries(sw), std(CREAM, 0.5))
  add(g, BOX(0.09, 0.045, 0.07), st, [bx + 0.38, by + 0.035, bz + 0.05])
  const leds = []
  for (let i = 0; i < 4; i++) leds.push(add(g, BOX(0.025, 0.015, 0.025), std('#e8604c', 0.4, 0, { emissive: new THREE.Color(CORAL), emissiveIntensity: 0 }), [bx + 0.15 + i * 0.05, by + 0.02, bz + 0.07]))
  // ribbon cable from the header to the valve drivers on the frame
  add(g, tube([[bx - 0.3, by + 0.07, bz - 0.22], [bx - 0.45, 0.35, bz - 0.1], [-0.05, 0.25, 0.32], [cx + 0.2, 0.2, 0.28]], 0.022, 48), std('#9c98a8', 0.7))
  add(g, rbox(0.22, 0.14, 0.12, 0.02), dk, [cx + 0.2, 0.16, 0.3])

  return {
    group: g,
    update(t, rise, paper) {
      // an ALD cycle: precursor A, purge, precursor B, purge
      const ph = (t * 0.5) % 1
      const k = 1 - paper
      coral.emissiveIntensity = (ph < 0.25 ? 1.2 : 0.05) * k
      coral2.emissiveIntensity = (ph > 0.5 && ph < 0.75 ? 1.2 : 0.05) * k
      valves[0].position.y = 0.68 + 0.79 + (ph < 0.25 ? 0.02 : 0)
      valves[1].position.y = 0.68 + 0.79 + (ph > 0.5 && ph < 0.75 ? 0.02 : 0)
      leds.forEach((l, i) => (l.material.emissiveIntensity = (Math.floor(t * 4 + i * 1.7) % 3 === 0 ? 1.6 : 0.1) * k))
    },
  }
}

/* ------------------------------------------------------------------
 * US 12,743,068 FIG. 1 — device (12), network (16), servers (14),
 * controller (18), robot (20), each standing on its own drawing
 * ------------------------------------------------------------------ */
function conv({ fw, fh }) {
  const g = new THREE.Group()
  const P = (u, v, y = 0) => [(u - 0.5) * fw, y, (v - 0.5) * fh]
  const s = fw // one unit of figure width
  const cream = std(CREAM, 0.55)
  const dk = dark()
  const st = steel()

  // 12: the personal electronic device, with code on its screen
  const screen = canvasTex(320, 200, (x, w, h) => {
    x.fillStyle = '#1e1b2e'
    x.fillRect(0, 0, w, h)
    x.font = '500 15px "DM Mono", monospace'
    const lines = [['#e4b84f', '|-[ ]--[/]----( )-|'], ['#9c98a8', '   start  stop   pump'], ['#ffffff', ''], ['#8ee0c3', 'always @(posedge clk)'], ['#ffffff', '  pump <= (start|pump)'], ['#ffffff', '          & ~stop;'], ['#e8604c', '// converted, tested ✓']]
    lines.forEach(([c, t], i) => {
      x.fillStyle = c
      x.fillText(t, 14, 28 + i * 24)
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

  // 14: the conversion servers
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
  const io = []
  for (let i = 0; i < 4; i++) io.push(add(ctrl, rbox(0.018 * s, 0.07 * s, 0.055 * s, 0.003 * s), std(i % 2 ? CREAM : '#d9d2c2', 0.5), [-0.008 * s + i * 0.021 * s, 0.042 * s, 0]))
  const plcLeds = []
  for (let i = 0; i < 4; i++) plcLeds.push(add(ctrl, BOX(0.006 * s, 0.006 * s, 0.004 * s), std(CORAL, 0.4, 0, { emissive: new THREE.Color(CORAL), emissiveIntensity: 0 }), [-0.008 * s + i * 0.021 * s, 0.065 * s, 0.029 * s]))

  // 20: the industrial robot it drives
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
  const upper = 0.14 * s
  const fore = 0.12 * s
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

  // the dashed links of the drawing, laid on the page, with code travelling along them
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
  const routes = [
    [pts.pc, pts.cloudL],
    [pts.cloudT, pts.srv],
    [pts.cloudR, pts.plc],
    [pts.plcB, pts.rob],
  ]
  const dashMat = std('#59566a', 0.6)
  for (const [a, b] of routes) add(g, dashes(a, b, 0.0035 * s, 0.018 * s, 0.012 * s), dashMat).userData.noEdges = true
  const packets = []
  const pk = std(GOLD, 0.3, 0.2, { emissive: new THREE.Color(GOLD), emissiveIntensity: 0 })
  for (let i = 0; i < 4; i++) {
    const m = add(g, SPH(0.009 * s, 12), pk)
    m.userData.noEdges = true
    m.userData.shadow = 'none'
    packets.push(m)
  }
  // the code goes device → cloud → servers → cloud → controller → robot
  const path = [pts.pc, pts.cloudL, pts.cloudT, pts.srv, pts.cloudT, pts.cloudR, pts.plc, pts.plcB, pts.rob].map((p) => new THREE.Vector3(p[0], p[1] + 0.008 * s, p[2]))
  const segLen = path.slice(1).map((p, i) => p.distanceTo(path[i]))
  const total = segLen.reduce((x, y) => x + y, 0)
  const pointAt = (f, out) => {
    let d = f * total
    for (let i = 0; i < segLen.length; i++) {
      if (d <= segLen[i]) return out.lerpVectors(path[i], path[i + 1], d / segLen[i])
      d -= segLen[i]
    }
    return out.copy(path[path.length - 1])
  }

  return {
    group: g,
    update(t, rise, paper) {
      const k = 1 - paper
      turret.rotation.y = -0.9 + Math.sin(t * 0.6) * 0.5
      shoulder.rotation.z = -0.55 + Math.sin(t * 0.8) * 0.18
      elbow.rotation.z = -1.0 + Math.sin(t * 0.8 + 1.1) * 0.25
      wrist.rotation.z = -0.5 + Math.sin(t * 1.1) * 0.3
      packets.forEach((m, i) => {
        pointAt(((t * 0.08 + i / packets.length) % 1 + 1) % 1, m.position)
        m.visible = k > 0.2
      })
      pk.emissiveIntensity = 1.4 * k
      blink.material.emissiveIntensity = (0.4 + 0.6 * (Math.sin(t * 7) > 0)) * k
      plcLeds.forEach((l, i) => (l.material.emissiveIntensity = (Math.sin(t * 3 + i * 1.3) > 0.2 ? 1.4 : 0.1) * k))
    },
  }
}

/* ------------------------------------------------------------------
 * US 12,646,010 FIGURE 1 — the knowledge graph, nodes lifted off their
 * printed circles to the height of their embedding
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
const inside = (p, poly) => {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

function graph({ fw, fh }) {
  const g = new THREE.Group()
  const X = (u) => (u - 0.5) * fw
  const Z = (v) => (v - 0.5) * fh
  const rn = 0.05 * fw
  const peerH = 0.2 * fw
  const r = (seed) => {
    const x = Math.sin(seed * 12.9898) * 43758.5453
    return x - Math.floor(x)
  }
  const pos = {}
  const vcMat = std(CORAL, 0.35, 0.1)
  const tMat = std(CREAM, 0.5)
  const peerMat = std(GOLD, 0.4, 0.15)
  const stemMat = std('#9c98a8', 0.5)
  const stems = []
  for (const [id, [u, v, kind]] of Object.entries(NODES)) {
    const peer = !kind && inside([u, v], PEER)
    const h = kind ? 0.32 * fw : peer ? peerH : (0.09 + r(+id) * 0.17) * fw
    pos[id] = new THREE.Vector3(X(u), h, Z(v))
    const ball = add(g, SPH(rn, 28), kind ? vcMat : peer ? peerMat : tMat, [X(u), h, Z(v)])
    ball.add(inkRing(rn * 1.002))
    stems.push(rod([X(u), 0, Z(v)], [X(u), h - rn, Z(v)], 0.004 * fw, 6))
    // where it stood on the page: a ring at the foot of the stalk
    stems.push(at(new THREE.TorusGeometry(0.012 * fw, 0.0025 * fw, 6, 20), X(u), 0.002 * fw, Z(v), Math.PI / 2))
  }
  add(g, mergeGeometries(stems), stemMat).userData.noEdges = true

  // the edges (184), each with its arrowhead at the target
  const shafts = []
  const heads = []
  for (const [a, b] of EDGES) {
    const A = pos[a]
    const Bv = pos[b]
    const dir = Bv.clone().sub(A).normalize()
    const s0 = A.clone().addScaledVector(dir, rn)
    const s1 = Bv.clone().addScaledVector(dir, -rn - 0.03 * fw)
    shafts.push(rod(s0.toArray(), s1.toArray(), 0.0042 * fw, 6))
    const cone = new THREE.ConeGeometry(0.012 * fw, 0.03 * fw, 10)
    cone.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir))
    const c = Bv.clone().addScaledVector(dir, -rn - 0.015 * fw)
    cone.translate(c.x, c.y, c.z)
    heads.push(cone)
  }
  add(g, mergeGeometries(shafts), std(INKC, 0.5, 0.2)).userData.noEdges = true
  add(g, mergeGeometries(heads), std(INKC, 0.5, 0.2)).userData.noEdges = true

  // the peer group: a pane at the height its members share in the embedding
  const shape = new THREE.Shape(PEER.map(([u, v]) => new THREE.Vector2(X(u), -Z(v))))
  const pane = new THREE.ExtrudeGeometry(shape, { depth: 0.006 * fw, bevelEnabled: false })
  pane.rotateX(-Math.PI / 2)
  pane.translate(0, peerH - rn * 1.15, 0)
  const paneMesh = add(g, pane, std(GOLD, 0.6, 0, { transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }))
  paneMesh.userData.noFit = true
  paneMesh.userData.shadow = 'none'

  // the prediction: an edge that is not in the graph yet, VC 124 to target 144
  const A = pos[124]
  const Bv = pos[144]
  const mid = A.clone().add(Bv).multiplyScalar(0.5)
  mid.y += 0.12 * fw
  const curve = new THREE.QuadraticBezierCurve3(A, mid, Bv)
  const beads = []
  const beadMat = std(CORAL, 0.3, 0, { emissive: new THREE.Color(CORAL), emissiveIntensity: 0 })
  for (let i = 0; i < 14; i++) {
    const m = add(g, SPH(0.008 * fw, 10), beadMat)
    m.userData.noEdges = true
    m.userData.shadow = 'none'
    m.userData.noFit = true
    beads.push(m)
  }

  return {
    group: g,
    update(t, rise, paper) {
      const k = 1 - paper
      beadMat.emissiveIntensity = 1.5 * k
      const head = (t * 0.25) % 1
      beads.forEach((m, i) => {
        const f = 0.08 + (i / (beads.length - 1)) * 0.84
        curve.getPoint(f, m.position)
        const near = 1 - Math.min(1, Math.abs(f - head) * 6)
        m.scale.setScalar(0.6 + near * 0.9)
        m.visible = k > 0.3
      })
    },
  }
}

/* ------------------------------------------------------------------
 * Hokaj & Ghanem 2026, Fig. 2 — the corner-cracked hole, sectioned
 * through the hole the way the figure is, with the crack on the cut face
 * ------------------------------------------------------------------ */
function crack() {
  const g = new THREE.Group()
  const Wd = 0.9 // half-width (the plate is 2W wide)
  const R = 0.28
  const t = 0.42
  const Ld = 1.5 // the plate runs back 5W; the section shows a slice of it
  const shape = new THREE.Shape()
  shape.moveTo(-Wd, 0)
  shape.lineTo(-R, 0)
  shape.absarc(0, 0, R, Math.PI, 0, true)
  shape.lineTo(Wd, 0)
  shape.lineTo(Wd, Ld)
  shape.lineTo(-Wd, Ld)
  shape.lineTo(-Wd, 0)
  const plate = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 40 })
  plate.rotateX(-Math.PI / 2) // shape y -> -z, extrusion -> +y
  add(g, plate, std('#c3c8cf', 0.38, 0.85))
  // the bore's axis, chain-dotted in the figure
  add(g, dashes([0, -0.05, 0], [0, t + 0.25, 0], 0.006, 0.05, 0.03), std(INKC, 0.5)).userData.noEdges = true

  // the crack: a quarter ellipse on the section face, depth a into the thickness, length c along the surface
  let a = 0.26
  let c = 0.44
  const crackMat = std(CORAL, 0.5, 0, { side: THREE.DoubleSide, emissive: new THREE.Color(CORAL), emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -2 })
  const crackMesh = add(g, new THREE.BufferGeometry(), crackMat, [0, 0, 0.003])
  crackMesh.userData.noEdges = true
  const frontMat = std('#8a2a1a', 0.4)
  const front = add(g, new THREE.BufferGeometry(), frontMat, [0, 0, 0.006])
  front.userData.noEdges = true
  // the two vertices the paper predicts: A where the front meets the bore, C where it meets the face
  const vA = add(g, SPH(0.03, 16), std(GOLD, 0.3, 0.3, { emissive: new THREE.Color(GOLD), emissiveIntensity: 0 }))
  const vC = add(g, SPH(0.03, 16), vA.material)
  vA.userData.noEdges = vC.userData.noEdges = true
  // and K along the front, drawn as a fence of bars normal to it
  const bars = add(g, new THREE.BufferGeometry(), std(GOLD, 0.4, 0.2, { transparent: true, opacity: 0.85 }))
  bars.userData.noEdges = true
  bars.userData.noFit = true

  function shapeCrack(a, c) {
    const s = new THREE.Shape()
    s.moveTo(R, 0)
    for (let i = 0; i <= 40; i++) {
      const p = (i / 40) * (Math.PI / 2)
      s.lineTo(R + c * Math.cos(p), a * Math.sin(p))
    }
    s.lineTo(R, 0)
    crackMesh.geometry.dispose()
    crackMesh.geometry = new THREE.ShapeGeometry(s, 1)
    const pts = []
    for (let i = 0; i <= 40; i++) {
      const p = (i / 40) * (Math.PI / 2)
      pts.push(new THREE.Vector3(R + c * Math.cos(p), a * Math.sin(p), 0))
    }
    front.geometry.dispose()
    front.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.012, 6, false)
    vA.position.set(R, a, 0.01)
    vC.position.set(R + c, 0, 0.01)
    const fence = []
    for (let i = 1; i < 20; i++) {
      const p = (i / 20) * (Math.PI / 2)
      // a stand-in for K(ϕ): larger where the front meets the bore
      const k = 0.1 + 0.16 * Math.pow(Math.sin(p), 1.5)
      const b = rod([R + c * Math.cos(p), a * Math.sin(p), 0.012], [R + c * Math.cos(p), a * Math.sin(p), 0.012 + k], 0.009, 6)
      fence.push(b)
    }
    bars.geometry.dispose()
    bars.geometry = mergeGeometries(fence)
  }
  shapeCrack(a, c)
  let last = -1

  return {
    group: g,
    update(time, rise, paper) {
      const k = 1 - paper
      crackMat.emissiveIntensity = 0.35 * k
      vA.material.emissiveIntensity = 1.2 * k
      bars.visible = k > 0.2
      // the crack grows a little with every load cycle, then the loop starts over
      const cyc = (time * 0.12) % 1
      const step = Math.floor(cyc * 24)
      if (step !== last) {
        last = step
        const f = step / 24
        a = 0.16 + 0.2 * f
        c = 0.26 + 0.3 * f
        shapeCrack(a, c)
      }
    },
  }
}

/* ------------------------------------------------------------------
 * CADME-1k Fig. 2 — MotorBase_NEMA23 with its motor, exploded along the
 * axis the concentric constraint holds them to
 * ------------------------------------------------------------------ */
function cad() {
  const g = new THREE.Group()
  const mm = 1 / 40
  // the base, as dimensioned in Fig. 1: 80 x 80, a 38.1 bore, four 5.5 holes on a 47.14 square
  const plate = new THREE.Shape()
  const hw = 40 * mm
  plate.moveTo(-hw, -hw)
  plate.lineTo(hw, -hw)
  plate.lineTo(hw, hw)
  plate.lineTo(-hw, hw)
  plate.lineTo(-hw, -hw)
  const hole = (x, y, r) => {
    const p = new THREE.Path()
    p.absarc(x, y, r, 0, Math.PI * 2, true)
    plate.holes.push(p)
  }
  hole(0, 0, 19.05 * mm)
  for (const [x, y] of [[-23.57, -23.57], [23.57, -23.57], [23.57, 23.57], [-23.57, 23.57]]) hole(x * mm, y * mm, 2.75 * mm)
  const thick = 7.5 * mm
  const base = new THREE.ExtrudeGeometry(plate, { depth: thick, bevelEnabled: true, bevelThickness: 0.4 * mm, bevelSize: 0.4 * mm, bevelSegments: 1, curveSegments: 40 })
  base.rotateX(-Math.PI / 2)
  const top = new THREE.Group()
  g.add(top)
  add(top, base, std('#c9ced4', 0.35, 0.9))

  // the NEMA 23 stepper: 56.4 square, a 38.1 pilot that locates in the bore, a 6.35 shaft.
  // It stands on its end cap with the shaft up, the way it is drawn mounted to the base.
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
  const black = std('#25222c', 0.5, 0.3)
  const alu = std('#d9dde2', 0.3, 0.85)
  stack(10 * mm, 0, alu)
  stack(38 * mm, 10 * mm, black)
  stack(8 * mm, 48 * mm, alu)
  const flangeTop = 56 * mm
  add(motor, CYL(19.05 * mm, 19.05 * mm, 1.6 * mm, 48), alu, [0, flangeTop + 0.8 * mm, 0])
  add(motor, CYL(3.175 * mm, 3.175 * mm, 21 * mm, 20), std('#e7e9ec', 0.2, 1), [0, flangeTop + 10.5 * mm, 0])
  add(motor, BOX(14 * mm, 8 * mm, 6 * mm), black, [0, 5 * mm, b + 3 * mm])
  add(motor, tube([[0, 5 * mm, b + 6 * mm], [0, 3 * mm, b + 20 * mm], [12 * mm, 1.5 * mm, b + 34 * mm], [30 * mm, 1.5 * mm, b + 40 * mm]], 1.6 * mm, 24, 6), std(CORAL, 0.5))

  // four M5 screws, down through the base into the motor's flange
  const screws = []
  for (const [x, y] of [[-23.57, -23.57], [23.57, -23.57], [23.57, 23.57], [-23.57, 23.57]]) {
    const sc = new THREE.Group()
    add(sc, CYL(4.2 * mm, 4.2 * mm, 5 * mm, 24), std('#3a3644', 0.4, 0.6), [0, 2.5 * mm, 0])
    add(sc, CYL(2.4 * mm, 2.4 * mm, 16 * mm, 12), std('#9aa0a8', 0.35, 0.9), [0, -8 * mm, 0])
    sc.position.set(x * mm, 0, y * mm)
    g.add(sc)
    screws.push(sc)
  }

  // the constraints the dataset records: concentric on the axis, coincident on the holes
  const glyph = std(CORAL, 0.4, 0, { emissive: new THREE.Color(CORAL), emissiveIntensity: 0, transparent: true, opacity: 0.9 })
  const axis = add(g, dashes([0, 2 * mm, 0], [0, 150 * mm, 0], 0.5 * mm, 4 * mm, 2.5 * mm), glyph)
  axis.userData.noEdges = true
  axis.userData.noFit = true
  axis.userData.shadow = 'none'
  const rings = []
  for (const [x, y] of [[0, 0], [-23.57, -23.57], [23.57, -23.57], [23.57, 23.57], [-23.57, 23.57]]) {
    const ring = add(top, new THREE.TorusGeometry(x || y ? 4.5 * mm : 23 * mm, 0.5 * mm, 6, 48), glyph, [x * mm, thick + 0.8 * mm, y * mm], [Math.PI / 2, 0, 0])
    ring.userData.noEdges = true
    ring.userData.noFit = true
    ring.userData.shadow = 'none'
    rings.push(ring)
  }
  const pose = (e) => {
    top.position.y = flangeTop + (2 + 30 * e) * mm
    for (const sc of screws) sc.position.y = top.position.y + thick + (0.2 + 30 * e) * mm
  }
  // measured fully exploded, so the camera frames the whole travel
  pose(1)

  return {
    group: g,
    update(t, rise, paper) {
      const k = 1 - paper
      // the assembly breathes: mated, then exploded along its axis, then mated again
      pose(0.5 - 0.5 * Math.cos(t * 0.7))
      glyph.emissiveIntensity = 0.9 * k
      axis.visible = k > 0.15
      rings.forEach((r) => (r.visible = k > 0.15))
    },
  }
}

/* ------------------------------------------------------------------
 * TRACE Fig. 1 — the Government's documents on one side, the contractor's
 * on the other, every finding threaded back to its exact passage, and the
 * 72 verdicts laid out in front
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
  const docs = []
  const place = (list, x0, dir, accent, marks) =>
    list.forEach(([t, s], i) => {
      const tex = sheetTex(t, s, accent, marks[i])
      const m = add(g, BOX(sw, sh, 0.012), [std('#f4f1ea', 0.7), std('#f4f1ea', 0.7), std('#f4f1ea', 0.7), std('#f4f1ea', 0.7), std('#ffffff', 0.7, 0, { map: tex }), std('#f4f1ea', 0.7)], [x0 + dir * i * 0.16, sh / 2 + 0.02 + i * 0.0, -0.35 + i * 0.32], [-0.1, dir * 0.35, 0])
      docs.push(m)
      // a little easel behind each sheet, the way a pop-up page stands
      add(g, BOX(0.03, sh * 0.8, 0.03), std('#9c98a8', 0.6), [x0 + dir * i * 0.16, sh * 0.4, -0.35 + i * 0.32 - 0.1], [0.35, 0, 0])
    })
  place(gov, -1.15, 1, '#3d6fb6', [[1, 5, 9], [2, 7], [4, 11]])
  place(con, 1.15, -1, '#e8604c', [[3, 8], [1, 6, 12], [5, 10]])

  // the retrieval hub in the middle: TF-IDF, keywords and embeddings, fused
  const hub = new THREE.Group()
  hub.position.set(0, 0.52, 0)
  g.add(hub)
  add(hub, CYL(0.16, 0.16, 0.06, 36), std('#59566a', 0.45, 0.4))
  add(hub, new THREE.TorusGeometry(0.2, 0.012, 8, 48), std(GOLD, 0.3, 0.6), [0, 0, 0], [Math.PI / 2, 0, 0])
  add(hub, CYL(0.02, 0.02, 0.52, 10), std('#9c98a8', 0.5), [0, -0.26, 0])

  // threads: each requirement out of a Government sheet, through the hub, to the passage that answers it
  const threadMat = std(CORAL, 0.4, 0, { emissive: new THREE.Color(CORAL), emissiveIntensity: 0 })
  const curves = []
  const ends = [
    [[-1.1, 0.6, -0.3], [1.1, 0.5, -0.32]],
    [[-0.95, 0.45, 0.0], [0.97, 0.62, 0.0]],
    [[-0.8, 0.38, 0.3], [0.8, 0.4, 0.3]],
    [[-1.05, 0.3, -0.33], [0.95, 0.35, 0.0]],
  ]
  for (const [a, b] of ends) {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(...a), new THREE.Vector3(a[0] * 0.5, 0.62, a[2] * 0.6), new THREE.Vector3(0, 0.55, 0), new THREE.Vector3(b[0] * 0.5, 0.62, b[2] * 0.6), new THREE.Vector3(...b)])
    curves.push(c)
    add(g, new THREE.TubeGeometry(c, 60, 0.008, 6, false), threadMat).userData.noEdges = true
  }
  const beads = curves.map(() => {
    const m = add(g, SPH(0.022, 12), std(GOLD, 0.3, 0.2, { emissive: new THREE.Color(GOLD), emissiveIntensity: 1.2 }))
    m.userData.noEdges = true
    m.userData.shadow = 'none'
    m.userData.noFit = true
    return m
  })

  // the cited matrix: 24 requirements by 3 deliverables, the verdicts TRACE gave (Table IV)
  const counts = [['#6fbf8e', 7], ['#e4b84f', 46], ['#b9b4c4', 14], ['#d0533c', 5]]
  const cells = []
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (const [col, n] of counts) for (let i = 0; i < n; i++) cells.push(col)
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[cells[i], cells[j]] = [cells[j], cells[i]]
  }
  const byColour = {}
  cells.forEach((col, i) => {
    const r = Math.floor(i / 3)
    const c = i % 3
    ;(byColour[col] ||= []).push(at(BOX(0.072, 0.03, 0.07), -0.86 + r * 0.075, 0.015, 0.78 + c * 0.08))
  })
  for (const [col, geos] of Object.entries(byColour)) add(g, mergeGeometries(geos), std(col, 0.5))

  return {
    group: g,
    update(t, rise, paper) {
      const k = 1 - paper
      threadMat.emissiveIntensity = 0.5 * k
      beads.forEach((m, i) => {
        curves[i].getPoint((t * 0.18 + i * 0.27) % 1, m.position)
        m.visible = k > 0.25
      })
      hub.rotation.y = t * 0.4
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
  cad: { build: cad, rot: 0.6, fit: 0.9, maxHeight: 1.25 },
  trace: { build: trace, rot: 0, fit: 1 },
}
