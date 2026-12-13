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

function textTex(lines, { w = 256, h = 96, bg = '#fbf9f4', fg = '#1e1b2e', font = '600 34px Newsreader, serif', sub = '500 18px "IBM Plex Mono", monospace', border } = {}) {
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
      x.font = '700 22px "IBM Plex Mono", monospace'
      x.fillText('LADDER', 34, 100)
    } else {
      x.fillStyle = '#8ee0c3'
      x.font = '700 26px "IBM Plex Mono", monospace'
      x.fillText('q <= a&~b;', 8, 46)
      x.fillStyle = '#e4b84f'
      x.font = '700 22px "IBM Plex Mono", monospace'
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
    x.font = '500 13px "IBM Plex Mono", monospace'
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
    x.font = '500 12px "IBM Plex Mono", monospace'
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
  const tag = add(g, card(0.11 * s, 0.035 * s, 0.003 * s, textTex(['LD → HDL', 'AI CONVERTER'], { w: 256, h: 82, bg: '#1e1b2e', fg: '#e4b84f', font: '600 30px Newsreader, serif', sub: '500 15px "IBM Plex Mono", monospace' })), [sx, 0.265 * s, sz])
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

function labelSprite(text, { bg = '#fbf9f4', fg = '#1e1b2e', w = 128, h = 64, font = '500 34px "IBM Plex Mono", monospace', border = '#1e1b2e' } = {}) {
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
    x.font = '600 42px Newsreader, serif'
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.fillText(n, 58, 62)
    x.textAlign = 'left'
    x.fillStyle = '#fbf9f4'
    x.font = '600 38px Newsreader, serif'
    x.fillText(title, 112, 46)
    x.fillStyle = '#c9c4d6'
    x.font = '500 19px "IBM Plex Mono", monospace'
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
    x.font = '600 22px Newsreader, serif'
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
    x.font = '600 18px Newsreader, serif'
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
    x.font = '500 18px "IBM Plex Mono", monospace'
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
  const boxTag = labelSprite('embedding space', { w: 360, h: 64, bg: '#fbf9f4', font: '500 30px "IBM Plex Mono", monospace' })
  boxTag.scale.set(0.034 * s * boxTag.userData.aspect, 0.034 * s, 1)
  boxTag.position.set(-fw * 0.3, 0.33 * s, -fh * 0.4)
  g.add(boxTag)

  // the peer group's neighbourhood
  const hullC = E(peers[0]).clone().set(X(peerC[0]), H(peerC[2]), Z(peerC[1]))
  const hull = decor(add(g, new THREE.TorusGeometry(0.17 * s, 0.0022 * s, 8, 96), std(GOLD, 0.4, 0.3, { emissive: new THREE.Color(GOLD), emissiveIntensity: 0.4, transparent: true, opacity: 0 }), [hullC.x, hullC.y - 0.01 * s, hullC.z], [Math.PI / 2, 0, 0], [1, 0.75, 1]))
  const hullTag = labelSprite('Peer Group 160', { w: 330, h: 70, bg: GOLD, font: '600 34px Newsreader, serif' })
  hullTag.scale.set(0.04 * s * hullTag.userData.aspect, 0.04 * s, 1)
  hullTag.position.copy(hullC).add(new THREE.Vector3(0.12 * s, 0.12 * s, 0))
  g.add(hullTag)

  // the distance that predicts the edge
  const distMat = std(CORAL, 0.4, 0, { emissive: new THREE.Color(CORAL), emissiveIntensity: 0, transparent: true, opacity: 0.9 })
  const dist = { m: decor(add(g, unit, distMat)), r: 0.0025 * s }
  const distTag = labelSprite('close → edge predicted', { w: 460, h: 70, bg: CORAL, fg: '#fff', border: CORAL, font: '500 30px "IBM Plex Mono", monospace' })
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
  ;['a/t', 'a/c', 'R/t', 'W/R'].forEach((l, i) => add(net, card(0.2, 0.085, 0.006, textTex([l], { w: 200, h: 86, font: '500 42px "IBM Plex Mono", monospace' })), [nodes[0][i].x - 0.2, nodes[0][i].y, 0]).userData.noEdges = true)
  ;['K at C', 'K at A'].forEach((l, i) => add(net, card(0.24, 0.085, 0.006, textTex([l], { w: 240, h: 86, bg: '#1e1b2e', fg: '#e4b84f', font: '600 38px Newsreader, serif' })), [nodes[3][i].x + 0.22, nodes[3][i].y, 0]).userData.noEdges = true)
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
 * Figures that grow into their models. Every part below is extruded
 * straight up from the line that drew it, and the tops of the raised
 * boxes carry the figure's own printing, so the model reads as the
 * drawing lifted off the page rather than an object set down on it.
 * ------------------------------------------------------------------ */
const figImgs = {}
/** the figure itself as a texture on extruded caps: cap UVs are world x/z, mapped back onto the figure */
function figCap(src, fw, fh, extra = {}) {
  let rec = figImgs[src]
  if (!rec) {
    const img = new Image()
    rec = figImgs[src] = { img, ok: false, texs: [] }
    img.onload = () => {
      rec.ok = true
      rec.texs.forEach((t) => (t.needsUpdate = true))
    }
    img.src = src
  }
  const t = new THREE.Texture(rec.img)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  t.repeat.set(1 / fw, 1 / fh)
  t.offset.set(0.5, 0.5)
  if (rec.ok) t.needsUpdate = true
  else rec.texs.push(t)
  return std('#ffffff', 0.75, 0, { map: t, ...extra })
}

/**
 * A slab extruded straight up from a rectangle on the figure.
 * Q(x, y) gives world [X, Z] for a figure point; r rounds the corners (world
 * units); holes are [x, y, radius] circles in figure points and world radius.
 */
function slab(Q, x0, y0, x1, y1, h, { r = 0, holes = [], lift = 0 } = {}) {
  const [X0, Z0] = Q(x0, y0)
  const [X1, Z1] = Q(x1, y1)
  const w = X1 - X0
  const d = Z1 - Z0
  const rr = Math.min(r, w / 2 - 1e-4, d / 2 - 1e-4)
  const s = new THREE.Shape()
  // shape space is (X, -Z), so the cap's UVs land back on the figure
  const sx = X0
  const sy = -Z1
  if (rr > 0) {
    s.moveTo(sx + rr, sy)
    s.lineTo(sx + w - rr, sy)
    s.absarc(sx + w - rr, sy + rr, rr, -Math.PI / 2, 0, false)
    s.lineTo(sx + w, sy + d - rr)
    s.absarc(sx + w - rr, sy + d - rr, rr, 0, Math.PI / 2, false)
    s.lineTo(sx + rr, sy + d)
    s.absarc(sx + rr, sy + d - rr, rr, Math.PI / 2, Math.PI, false)
    s.lineTo(sx, sy + rr)
    s.absarc(sx + rr, sy + rr, rr, Math.PI, Math.PI * 1.5, false)
  } else {
    s.moveTo(sx, sy)
    s.lineTo(sx + w, sy)
    s.lineTo(sx + w, sy + d)
    s.lineTo(sx, sy + d)
    s.lineTo(sx, sy)
  }
  for (const [hx, hy, hr] of holes) {
    const [HX, HZ] = Q(hx, hy)
    const p = new THREE.Path()
    p.absarc(HX, -HZ, hr, 0, Math.PI * 2, true)
    s.holes.push(p)
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 24 })
  g.rotateX(-Math.PI / 2)
  g.translate(0, lift, 0)
  return g
}

/** a little 3D arrow lying along the page, as the figure's arrows are drawn */
function arrow3(parent, a, b, r, mat) {
  const A = new THREE.Vector3(...a)
  const B = new THREE.Vector3(...b)
  const dir = B.clone().sub(A)
  const len = dir.length()
  dir.normalize()
  const head = Math.min(len * 0.45, r * 7)
  const tip = B.clone().addScaledVector(dir, -head)
  add(parent, rod(A.toArray(), tip.toArray(), r), mat)
  const cone = new THREE.ConeGeometry(r * 3, head, 16)
  cone.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir))
  const c = tip.clone().addScaledVector(dir, head / 2)
  cone.translate(c.x, c.y, c.z)
  add(parent, cone, mat)
}

const glow = (c, i = 0) => std(c, 0.4, 0, { emissive: new THREE.Color(c), emissiveIntensity: i })

/* ------------------------------------------------------------------
 * 2022 · IJRC — the drawing made for this site, grown: the ladder's
 * rails and rungs rise as copper wire with their contacts and coils,
 * the converter and the Verilog box lift off the page, the FPGA board
 * becomes a board, and the reactor rises from its outline with its two
 * valves. Power runs the rungs, the board fires valve A, and the film on
 * the wafer under the viewport grows a layer per cycle.
 * Coordinates are the drawing's own (1100 × 1270 points).
 * ------------------------------------------------------------------ */
function ald({ fw, fh }) {
  const g = new THREE.Group()
  const SRC = 'book/figures/ijrc-ladder.png'
  const k = fw / 1100
  const XZ = (x, y) => [(x / 1100 - 0.5) * fw, (y / 1270 - 0.5) * fh]
  const Q = (x, y, h = 0) => {
    const [X, Z] = XZ(x, y)
    return [X, h * k, Z]
  }
  const cap = figCap(SRC, fw, fh)
  const cream = std(CREAM, 0.6)
  const dk = dark()
  const st = steel()
  const copper = std('#b87333', 0.32, 1)
  const H = 26 // wire height, in drawing points

  // the rails
  for (const x of [90, 1010]) add(g, BOX(14 * k, 60 * k, 360 * k), std('#59566a', 0.5, 0.4), Q(x, 290, 30))

  // the rungs: copper wire with a live core that lights when the rung conducts
  const rungMat = [glow(CORAL), glow(CORAL)]
  const wire = (pts, m) => {
    for (let i = 0; i < pts.length - 1; i++) {
      add(g, rod(Q(...pts[i], H), Q(...pts[i + 1], H), 3.4 * k), copper)
      add(g, rod(Q(...pts[i], H + 3.2), Q(...pts[i + 1], H + 3.2), 1.4 * k), m).userData.noEdges = true
    }
  }
  const rung = (y, m) => {
    wire([[90, y], [230, y]], m)
    wire([[262, y], [440, y]], m)
    wire([[472, y], [784, y]], m)
    wire([[852, y], [1010, y]], m)
    for (const x of [230, 262, 440, 472]) add(g, BOX(7 * k, 52 * k, 60 * k), st, Q(x, y, 26))
  }
  rung(190, rungMat[0])
  rung(440, rungMat[1])
  // the seal-in branch round START
  wire([[160, 190], [160, 290], [230, 290]], rungMat[0])
  wire([[262, 290], [330, 290], [330, 190]], rungMat[0])
  for (const x of [230, 262]) add(g, BOX(7 * k, 52 * k, 60 * k), st, Q(x, 290, 26))
  // STOP is normally closed: the bar across it
  add(g, rod(Q(444, 214, H), Q(468, 166, H), 3 * k), copper)
  // the coils: a ring wall standing on each drawn coil
  const coilMat = [glow(CORAL), glow(CORAL)]
  const coils = [190, 440].map((y, i) => {
    const c = add(g, new THREE.CylinderGeometry(34 * k, 34 * k, 50 * k, 40, 1, true), coilMat[i], Q(818, y, 25))
    c.material.side = THREE.DoubleSide
    return c
  })

  // the converter, raised with its label on top
  add(g, slab(XZ, 330, 680, 770, 744, 74 * k, { r: 4 * k }), [cap, cream])
  arrow3(g, Q(550, 590, 10), Q(550, 668, 10), 3 * k, dk)
  arrow3(g, Q(550, 744, 10), Q(550, 792, 10), 3 * k, dk)
  // the Verilog it becomes, a raised card with the code on top and the running line lit
  add(g, slab(XZ, 150, 802, 950, 948, 30 * k), [cap, cream])
  const lineMat = glow(GOLD, 1)
  const lineBar = decor(add(g, BOX(8 * k, 3 * k, 26 * k), lineMat, Q(170, 852, 31.5)))

  // the FPGA board: a board, its chip, its pins and four LEDs
  add(g, slab(XZ, 150, 1040, 450, 1190, 14 * k, { r: 6 * k }), [std('#2f6b4a', 0.55), std('#24563b', 0.6)])
  const chip = add(g, slab(XZ, 245, 1075, 355, 1155, 22 * k, { lift: 14 * k, r: 3 * k }), std('#24212e', 0.4, 0.2))
  for (const y of [1090, 1115, 1140]) {
    add(g, BOX(20 * k, 3 * k, 6 * k), std(GOLD, 0.3, 1), Q(235, y, 17))
    add(g, BOX(20 * k, 3 * k, 6 * k), std(GOLD, 0.3, 1), Q(365, y, 17))
  }
  const leds = [0, 1, 2, 3].map((i) => add(g, SPH(6 * k, 12), glow(i === 3 ? '#6fd08e' : CORAL), Q(180 + i * 22, 1058, 18)))

  // the dashed link from board to reactor, with the signal travelling it
  add(g, dashes(Q(450, 1115, 8), Q(640, 1115, 8), 2.6 * k, 12 * k, 8 * k), dk)
  arrow3(g, Q(630, 1115, 8), Q(658, 1115, 8), 2.6 * k, dk)
  const pulses = [0, 1, 2].map(() => decor(add(g, SPH(6 * k, 12), glow(GOLD, 1.4))))

  // the reactor, risen from its outline, with a viewport where the drawing has its circle
  const RH = 190
  add(g, slab(XZ, 670, 1035, 950, 1195, RH * k, { r: 70 * k, holes: [[810, 1115, 34 * k]] }), [cap, st])
  const glass = std('#cfe3ee', 0.05, 0, { transparent: true, opacity: 0.22, depthWrite: false })
  decor(add(g, CYL(34 * k, 34 * k, 2 * k, 40), glass, Q(810, 1115, RH + 1)))
  add(g, new THREE.TorusGeometry(38 * k, 3 * k, 8, 40), st, Q(810, 1115, RH + 1), [Math.PI / 2, 0, 0])
  const bolts = []
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    const [bx, , bz] = Q(810 + Math.cos(a) * 48, 1115 + Math.sin(a) * 48 * (1100 / 1270) * (fh / fw), RH + 3)
    bolts.push(at(CYL(3 * k, 3 * k, 6 * k, 8), bx, RH * k + 3 * k, bz))
  }
  add(g, mergeGeometries(bolts), dk)
  // inside, down the viewport: the heated chuck, the wafer and its film
  const heater = std('#59566a', 0.4, 0.5, { emissive: new THREE.Color('#ff7a3d'), emissiveIntensity: 0 })
  add(g, CYL(30 * k, 30 * k, 6 * k, 32), heater, Q(810, 1115, 3))
  add(g, CYL(26 * k, 26 * k, 2 * k, 40), std('#9aa7b8', 0.15, 0.9), Q(810, 1115, 7))
  const LAYERS = 8
  const film = []
  for (let i = 0; i < LAYERS; i++) film.push(add(g, CYL(25 * k, 25 * k, 2.4 * k, 40), std(i % 2 ? '#3d6fb6' : CORAL, 0.35, 0.1), Q(810, 1115, 9.2 + i * 2.4)))

  // the two valves on their stands, piped into the lid
  const capsA = []
  const pipes = []
  ;[[700, CORAL], [920, '#3d6fb6']].forEach(([x, c]) => {
    add(g, CYL(4 * k, 4 * k, 230 * k, 10), st, Q(x, 975, 115))
    add(g, BOX(32 * k, 26 * k, 25 * k), std('#d9dde2', 0.35, 0.8), Q(x, 982, 240))
    capsA.push(add(g, CYL(10 * k, 10 * k, 8 * k, 20), glow(c), Q(x, 982, 257)))
    const pts = [Q(x, 994, 235), Q(x, 1015, 228), Q(x + (810 - x) * 0.4, 1060, RH + 22), Q(x + (810 - x) * 0.55, 1070, RH + 4)].map((p) => new THREE.Vector3(...p))
    const curve = new THREE.CatmullRomCurve3(pts)
    pipes.push(curve)
    add(g, new THREE.TubeGeometry(curve, 30, 4.5 * k, 8, false), st)
  })
  const puffs = pipes.map((curve, i) =>
    [0, 1, 2, 3, 4].map((j) => {
      const m = decor(add(g, SPH(5 * k, 10), glow(i ? '#3d6fb6' : CORAL, 0.6)))
      m.userData.delay = j * 0.12
      return m
    }),
  )
  const down = (i, f, out) => {
    // along the pipe, then down through the viewport onto the wafer
    if (f < 0.6) return pipes[i].getPoint(f / 0.6, out)
    const p = pipes[i].getPoint(1)
    const w = new THREE.Vector3(...Q(810, 1115, 12))
    return out.lerpVectors(p, w, (f - 0.6) / 0.4)
  }

  const v = new THREE.Vector3()
  return {
    group: g,
    anchors: {
      rung: coils[1],
      board: pin(chip, [...Q(300, 1115, 25)]),
      valve: capsA[0],
      film: film[3],
    },
    update(t, rise, paper) {
      const kk = 1 - paper
      const P = 2.4
      const cycle = Math.floor(t / P)
      const ph = (t / P) % 1
      const step = Math.floor(ph * 4) // A pulse, purge, B pulse, purge
      rungMat[0].emissiveIntensity = 1.1 * kk
      coilMat[0].emissiveIntensity = 0.7 * kk
      rungMat[1].emissiveIntensity = (step === 0 ? 1.4 : 0.05) * kk
      coilMat[1].emissiveIntensity = (step === 0 ? 0.9 : 0.02) * kk
      leds.forEach((l, i) => (l.material.emissiveIntensity = (i === step ? 2 : 0.05) * kk))
      lineBar.position.z = Q(0, step === 0 ? 932 : 892)[2]
      lineBar.visible = kk > 0.3
      lineMat.emissiveIntensity = 1.2 * kk
      heater.emissiveIntensity = 0.6 * kk
      capsA.forEach((c, i) => (c.material.emissiveIntensity = (step === i * 2 ? 1.5 : 0.05) * kk))
      pulses.forEach((m, i) => {
        const f = (ph * 4 + i / 3) % 1
        m.position.set(...Q(450 + f * 200, 1115, 8))
        m.visible = kk > 0.3 && (step === 0 || step === 2)
      })
      const n = cycle % (LAYERS + 2)
      film.forEach((m, i) => (m.visible = kk > 0.2 && i < Math.min(n, LAYERS)))
      puffs.forEach((list, which) => {
        const active = step === which * 2
        const local = (ph * 4) % 1
        list.forEach((m) => {
          const f = (local - m.userData.delay) / 0.5
          m.visible = active && kk > 0.2 && f > 0 && f < 1
          if (m.visible) m.position.copy(down(which, f, v))
        })
      })
    },
  }
}

/* ------------------------------------------------------------------
 * CADME-1k Fig. 2 — MotorBase_NEMA23 built on its own drawing, step by
 * step, the way the dataset records a part: the sketch lights on the
 * drawn top view, the plate extrudes, a drill cuts the four holes and
 * the bore where the view has them (chips flying), the front view pops
 * up off the page like a pop-up card with projection lines to the part,
 * a NEMA 23 stepper comes down the bore's axis and mates, and the
 * assembly opens into an exploded view and closes again.
 * Coordinates are the figure's (1024 × 737 points); the stepper is a
 * standard 57 mm frame at the drawing's scale.
 * ------------------------------------------------------------------ */
function cad({ fw, fh }) {
  const g = new THREE.Group()
  const SRC = 'book/figures/cadme-fig2.png'
  const k = fw / 1024
  const XZ = (x, y) => [(x / 1024 - 0.5) * fw, (y / 737 - 0.5) * fh]
  const Q = (x, y, h = 0) => {
    const [X, Z] = XZ(x, y)
    return [X, h * k, Z]
  }
  const S = THREE.MathUtils.smoothstep
  const cap = figCap(SRC, fw, fh)
  const alu = std('#c3c8cf', 0.42, 0.55)
  const T = 52
  const CUTS = [[176.6, 110.2, 11], [348.7, 110.2, 11], [348.7, 282.6, 11], [176.6, 282.6, 11], [263, 196, 76]]
  const rect = [116, 49, 410, 344]
  const plate = new THREE.Group()
  g.add(plate)
  // one plate per stage of the cutting, so each hole appears as the drill leaves it
  const stages = [0, 1, 2, 3, 4, 5].map((n) => add(plate, slab(XZ, ...rect, T * k, { holes: CUTS.slice(0, n).map(([x, y, r]) => [x, y, r * k]) }), [cap, alu]))

  // the sketch
  const sketchMat = glow(GOLD, 0)
  const sk = new THREE.Group()
  g.add(sk)
  for (const [a, b] of [[[116, 49], [410, 49]], [[410, 49], [410, 344]], [[410, 344], [116, 344]], [[116, 344], [116, 49]]]) decor(add(sk, rod(Q(...a, 1.5), Q(...b, 1.5), 2 * k), sketchMat))
  CUTS.forEach(([x, y, r]) => decor(add(sk, new THREE.TorusGeometry(r * k, 1.6 * k, 6, 48), sketchMat, Q(x, y, 1.5), [Math.PI / 2, 0, 0])))

  // the drill: spindle, chuck and a fluted bit that spins as it plunges
  const flutes = canvasTex(64, 256, (x, w, h) => {
    x.fillStyle = '#d7dbe0'
    x.fillRect(0, 0, w, h)
    x.strokeStyle = '#6b7079'
    x.lineWidth = 9
    for (let i = -4; i < 12; i++) {
      x.beginPath()
      x.moveTo(0, i * 32)
      x.lineTo(w, i * 32 + 48)
      x.stroke()
    }
  })
  flutes.wrapS = flutes.wrapT = THREE.RepeatWrapping
  const drill = new THREE.Group()
  g.add(drill)
  const bit = add(drill, CYL(1, 1, 1, 24), std('#ffffff', 0.25, 0.9, { map: flutes }))
  add(drill, CYL(20 * k, 24 * k, 40 * k, 24), std('#2b2733', 0.4, 0.5), [0, 0, 0]).name = 'chuck'
  const chuck = drill.children[1]
  add(drill, rbox(70 * k, 90 * k, 70 * k, 10 * k), std(CORAL, 0.45, 0.1), [0, 0, 0]).name = 'head'
  const head = drill.children[2]
  // chips: little curls of aluminium thrown out of the cut
  const chipMat = std('#e6e9ec', 0.25, 1)
  const chips = Array.from({ length: 14 }, (_, i) => {
    const m = decor(add(g, new THREE.TorusGeometry(4 * k, 1.2 * k, 4, 8, Math.PI * 1.3), chipMat))
    m.userData.a = (i / 14) * Math.PI * 2
    m.userData.v = 0.6 + ((i * 37) % 10) / 12
    return m
  })

  // the front view, popped up off the page and hinged at its lower edge, with projection lines to the part
  const hinge = new THREE.Group()
  const [hx, , hz] = Q(750, 238)
  hinge.position.set(hx, 0, hz)
  g.add(hinge)
  const cardGeo = slab(XZ, 520, 150, 990, 238, 3 * k)
  cardGeo.translate(-hx, 0, -hz)
  add(hinge, cardGeo, [cap, std('#f4f1ea', 0.7)])
  const rayMat = glow(GOLD, 0)
  const rays = new THREE.Group()
  g.add(rays)
  for (const y of [0, T]) decor(add(rays, dashes(Q(410, 238, y), Q(538, 238, y), 1.4 * k, 10 * k, 7 * k), rayMat))

  // the stepper: a 57 mm frame, boss and shaft down into the bore
  const B = 208
  const L = 200
  const motor = new THREE.Group()
  g.add(motor)
  const body = std('#2b2733', 0.45, 0.35)
  const endcap = std('#9aa0a8', 0.3, 1)
  add(motor, rbox(B * k, B * k, (L - 44) * k, 14 * k), body, [0, (L / 2) * k, 0], [Math.PI / 2, 0, 0])
  add(motor, rbox(B * k, B * k, 22 * k, 14 * k), endcap, [0, 11 * k, 0], [Math.PI / 2, 0, 0])
  add(motor, rbox(B * k, B * k, 22 * k, 14 * k), endcap, [0, (L - 11) * k, 0], [Math.PI / 2, 0, 0])
  add(motor, CYL(68 * k, 68 * k, 8 * k, 40), endcap, [0, -4 * k, 0])
  add(motor, CYL(11.6 * k, 11.6 * k, 40 * k, 20), std('#e6e9ec', 0.2, 1), [0, -20 * k, 0])
  const label = decor(add(motor, card(130 * k, 34 * k, 2 * k, textTex(['NEMA 23'], { w: 300, h: 80, bg: '#e4b84f', font: '600 36px "IBM Plex Mono", monospace' })), [0, (L * 0.55) * k, (B / 2 + 1.5) * k]))
  const axisMat = glow(CORAL, 0.9)
  const axis = decor(add(g, dashes(Q(263, 196, 0), Q(263, 196, 560), 1.8 * k, 14 * k, 10 * k), axisMat))

  // frame the drawing's top band, where the views are
  const sheet = add(g, BOX(fw * 0.9, 0.001, fh * 0.52), std('#ffffff'), [0, 0, (0.29 - 0.5) * fh])
  sheet.visible = false
  sheet.userData.noEdges = true

  const [cx, , cz] = Q(263, 196)
  return {
    group: g,
    anchors: { plate: pin(g, Q(405, 340, T)), drill: head, view: pin(hinge, [0, 0, -40 * k]), motor: label },
    update(t, rise, paper) {
      const kk = 1 - paper
      const c = (t / 16) % 1
      const ex = S(c, 0.06, 0.18) * (1 - S(c, 0.94, 1))
      plate.scale.y = Math.max(0.02, ex)
      plate.visible = ex > 0.01
      sketchMat.emissiveIntensity = (1 - ex) * 1.6 * kk
      sk.visible = ex < 0.98 && kk > 0.2

      // drilling: five plunges between 0.2 and 0.45
      const d = (c - 0.2) / 0.25
      const n = c < 0.2 ? 0 : c > 0.45 ? 5 : Math.min(5, Math.floor(d * 5))
      const cutting = c >= 0.2 && c <= 0.45 && kk > 0.2
      const local = (d * 5) % 1
      const done = c > 0.94 ? 0 : n + (cutting && local > 0.62 ? 1 : 0)
      stages.forEach((m, i) => (m.visible = i === Math.min(5, done)))
      drill.visible = cutting
      if (cutting) {
        const [x, y, r] = CUTS[Math.min(4, n)]
        const plunge = Math.sin(Math.min(1, local / 0.9) * Math.PI)
        const tipY = (T + 40 - plunge * (T + 30)) * k
        const [px, , pz] = Q(x, y)
        drill.position.set(px, 0, pz)
        bit.scale.set(r * 0.92 * k, 90 * k, r * 0.92 * k)
        bit.position.y = tipY + 45 * k
        bit.rotation.y = t * 40
        flutes.offset.y = -t * 6
        chuck.position.y = tipY + 110 * k
        head.position.y = tipY + 175 * k
        chips.forEach((m) => {
          const f = (local * 3 + m.userData.v) % 1
          const a = m.userData.a + n
          const rr = (r + 6 + f * 60 * m.userData.v) * k
          m.position.set(px + Math.cos(a) * rr, (T + 6 + Math.sin(f * Math.PI) * 50 * m.userData.v) * k, pz + Math.sin(a) * rr)
          m.rotation.set(t * 9 + a, t * 7, 0)
          m.visible = plunge > 0.5
        })
      } else chips.forEach((m) => (m.visible = false))

      // the front view pops up, with projection lines while it stands
      const up = S(c, 0.47, 0.55) * (1 - S(c, 0.9, 0.95))
      hinge.rotation.x = up * Math.PI / 2
      rays.visible = up > 0.95 && kk > 0.2
      rayMat.emissiveIntensity = 1.2 * kk

      // the stepper comes down the axis and mates, then explodes and closes
      const mate = S(c, 0.56, 0.68)
      const apart = S(c, 0.72, 0.78) * (1 - S(c, 0.82, 0.88))
      const away = S(c, 0.9, 0.95)
      motor.visible = c > 0.55 && c < 0.96
      motor.position.set(cx, (T + (1 - mate) * 420 + apart * 150 + away * 420) * k, cz)
      axis.visible = kk > 0.2 && c > 0.55 && c < 0.7
      axisMat.emissiveIntensity = kk
    },
  }
}

/* ------------------------------------------------------------------
 * TRACE Fig. 1, running. Every box rises off the page with its own
 * label on top, coloured as drawn. The Government's documents and the
 * contractor's stand on their boxes as paper stacks; pages peel off and
 * fly into the parsers, which hand on requirement chips (blue) and
 * citation-ready passages (orange). Retrieval is a gyroscope of three
 * rings, one per method it fuses (TF-IDF, keywords, embeddings): a
 * requirement and a passage meet there and leave tied together by a
 * thread, through the forward and reverse passes into the cited matrix,
 * whose 72 cells rise as bars in Table IV's proportions. Last, a
 * person's stamp comes down on it.
 * Box positions are measured off the figure (fractions of its size).
 * ------------------------------------------------------------------ */
function trace({ fw, fh }) {
  const g = new THREE.Group()
  const SRC = 'book/figures/trace-fig1.png'
  const XZ = (u, v) => [(u - 0.5) * fw, (v - 0.5) * fh]
  const Q = (u, v, h = 0) => {
    const [X, Z] = XZ(u, v)
    return [X, h * fw, Z]
  }
  const S = THREE.MathUtils.smoothstep
  const cap = figCap(SRC, fw, fh)
  const side = { blue: std('#9fb6d1', 0.6), orange: std('#e2b796', 0.6), green: std('#a9cba3', 0.6), gray: std('#c9c9c9', 0.6) }
  const boxes = {
    gov: [0.024, 0.064, 0.206, 0.288, 0.06, 'blue'],
    parseG: [0.243, 0.064, 0.426, 0.288, 0.05, 'blue'],
    con: [0.022, 0.625, 0.206, 0.853, 0.06, 'orange'],
    parseC: [0.243, 0.625, 0.427, 0.853, 0.05, 'orange'],
    hub: [0.464, 0.346, 0.647, 0.567, 0.075, 'green'],
    fwd: [0.676, 0.064, 0.842, 0.288, 0.055, 'green'],
    rev: [0.677, 0.625, 0.842, 0.849, 0.055, 'green'],
    matrix: [0.863, 0.308, 0.981, 0.606, 0.07, 'gray'],
  }
  for (const [u0, v0, u1, v1, h, c] of Object.values(boxes)) add(g, slab(XZ, u0, v0, u1, v1, h * fw, { r: 0.008 * fw }), [cap, side[c]])
  const top = (id, du = 0.5, dv = 0.5, extra = 0) => {
    const [u0, v0, u1, v1, h] = boxes[id]
    return new THREE.Vector3(...Q(u0 + (u1 - u0) * du, v0 + (v1 - v0) * dv, h + extra))
  }
  const ink = dark()
  const A = 0.03
  for (const [a, b] of [
    [[0.206, 0.176], [0.243, 0.176]], [[0.206, 0.739], [0.243, 0.739]],
    [[0.426, 0.25], [0.5, 0.346]], [[0.427, 0.68], [0.5, 0.567]],
    [[0.61, 0.346], [0.69, 0.288]], [[0.61, 0.567], [0.69, 0.625]],
    [[0.842, 0.2], [0.895, 0.308]], [[0.842, 0.74], [0.895, 0.606]],
  ]) arrow3(g, Q(...a, A), Q(...b, A), 0.0025 * fw, ink)

  // paper: a sheet with a coloured head and lines of text
  const sheetTex = (accent) =>
    canvasTex(96, 128, (x, w, h) => {
      x.fillStyle = '#fbf9f4'
      x.fillRect(0, 0, w, h)
      x.fillStyle = accent
      x.fillRect(0, 0, w, 14)
      x.fillStyle = '#b9b4c4'
      for (let i = 0; i < 9; i++) x.fillRect(10, 26 + i * 11, 60 + ((i * 23) % 20), 4)
    })
  const SW = 0.05 * fw
  const SD = 0.066 * fw
  const sheetMat = { blue: std('#ffffff', 0.7, 0, { map: sheetTex('#3d6fb6'), side: THREE.DoubleSide }), orange: std('#ffffff', 0.7, 0, { map: sheetTex('#e8604c'), side: THREE.DoubleSide }) }
  const sheetGeo = new THREE.PlaneGeometry(SW, SD).rotateX(-Math.PI / 2)
  // the stacks on the source boxes
  ;[['gov', 'blue'], ['con', 'orange']].forEach(([id, c]) => {
    for (let i = 0; i < 6; i++) {
      const p = top(id, 0.32 + (i % 3) * 0.18, 0.55, 0.002 + i * 0.0035)
      const m = decor(add(g, new THREE.Mesh(sheetGeo, sheetMat[c]), p.toArray(), [0, ((i * 47) % 9 - 4) * 0.05, 0]))
      m.userData.noEdges = true
    }
  })
  // chips: what the parsers hand on
  const chipTex = (t, bg) => textTex([t], { w: 160, h: 64, bg, fg: '#fff', font: '600 30px "IBM Plex Mono", monospace' })
  const reqTex = ['REQ-003', 'REQ-011', 'REQ-017', 'REQ-024'].map((t) => chipTex(t, '#3d6fb6'))
  const pasTex = ['¶ A001', '¶ A003', '¶ A005', '¶ A003'].map((t) => chipTex(t, '#d0533c'))
  const chipGeo = BOX(0.045 * fw, 0.012 * fw, 0.018 * fw)
  const edgeM = std('#fbf9f4', 0.6)
  const mkChip = (tex) => {
    const face = std('#ffffff', 0.5, 0, { map: tex })
    return decor(add(g, new THREE.Mesh(chipGeo, [edgeM, edgeM, face, edgeM, edgeM, edgeM])))
  }
  const threadMat = glow(CORAL, 0.8)

  // each traveller: a page that flies into its parser, becomes a chip, meets its partner at the hub and goes on to the matrix
  const N = 4
  const travellers = []
  for (let i = 0; i < N; i++) {
    for (const [src, parse, pass, c, texs] of [['gov', 'parseG', 'fwd', 'blue', reqTex], ['con', 'parseC', 'rev', 'orange', pasTex]]) {
      const page = decor(add(g, new THREE.Mesh(sheetGeo, sheetMat[c])))
      const chip = mkChip(texs[i])
      travellers.push({ i, src, parse, pass, page, chip, other: c === 'orange' })
    }
  }
  const threads = Array.from({ length: N }, () => decor(add(g, CYL(0.0016 * fw, 0.0016 * fw, 1, 6), threadMat)))
  const arc = (a, b, f, lift, out) => {
    out.lerpVectors(a, b, f)
    out.y += Math.sin(f * Math.PI) * lift
    return out
  }

  // retrieval: a gyroscope of three rings over the hub, one per fused method
  const gyro = new THREE.Group()
  gyro.position.copy(top('hub', 0.5, 0.5, 0.1))
  g.add(gyro)
  const ringCols = ['#2f8a5f', '#6fbf8e', '#e4b84f']
  const rings = ringCols.map((c, i) => add(gyro, new THREE.TorusGeometry((0.062 - i * 0.012) * fw, 0.0038 * fw, 10, 64), std(c, 0.35, 0.4, { emissive: new THREE.Color(c), emissiveIntensity: 0.3 })))
  const core = add(gyro, SPH(0.014 * fw, 24), glow(GOLD, 1.2))
  add(g, CYL(0.003 * fw, 0.003 * fw, 0.1 * fw, 8), std('#9c98a8', 0.5), top('hub', 0.5, 0.5, 0.05).toArray())
  const ringLabels = ['TF-IDF', 'KEYWORDS', 'EMBEDDINGS'].map((t, i) => {
    const l = decor(add(gyro, card(0.07 * fw, 0.018 * fw, 0.001 * fw, textTex([t], { w: 220, h: 56, bg: ringCols[i], fg: '#fff', font: '600 26px "IBM Plex Mono", monospace' })), [0, 0, 0]))
    return l
  })

  // the cited matrix: 72 bars, 6 × 12, rising to Table IV's verdicts
  const verdicts = [[std('#6fbf8e', 0.5), 7, 1.0], [std('#e4b84f', 0.5), 46, 0.75], [std('#b9b4c4', 0.5), 14, 0.45], [std('#d0533c', 0.5), 5, 0.9]]
  verdicts.forEach(([m]) => inkify(m))
  const pending = std('#efe8da', 0.6)
  const cells = []
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const [m, n, h] of verdicts) for (let i = 0; i < n; i++) cells.push([m, h])
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[cells[i], cells[j]] = [cells[j], cells[i]]
  }
  const [mu0, mv0, mu1, mv1, mh] = boxes.matrix
  const cols = 6
  const rows = 12
  const tw = ((mu1 - mu0) * fw * 0.86) / cols
  const td = ((mv1 - mv0) * fh * 0.5) / rows
  const barGeo = BOX(tw * 0.8, 0.03 * fw, td * 0.78).translate(0, 0.015 * fw, 0)
  const bars = cells.map(([m, h], i) => {
    const cu = mu0 + (mu1 - mu0) * (0.07 + ((i % cols) + 0.5) * (0.86 / cols))
    const cv = mv0 + (mv1 - mv0) * (0.45 + (Math.floor(i / cols) + 0.5) * (0.5 / rows))
    const b = add(g, barGeo, pending, Q(cu, cv, mh))
    b.userData.verdict = m
    b.userData.h = h
    return b
  })

  // the reviewer's stamp, and the ink it leaves
  const stamp = new THREE.Group()
  g.add(stamp)
  const SS = fw * 0.16
  add(stamp, CYL(0.035 * SS, 0.05 * SS, 0.2 * SS, 20), std('#7a3b2e', 0.5, 0.1), [0, 0.18 * SS, 0])
  add(stamp, SPH(0.07 * SS, 20), std('#7a3b2e', 0.5, 0.1), [0, 0.3 * SS, 0])
  add(stamp, BOX(0.34 * SS, 0.06 * SS, 0.16 * SS), std('#2b2733', 0.5, 0.2), [0, 0.05 * SS, 0])
  const stampAt = top('matrix', 0.5, 0.24)
  const inkMark = decor(add(g, card(0.34 * SS, 0.16 * SS, 0.0005 * fw, textTex(['HUMAN DECIDES'], { w: 340, h: 160, bg: '#fbf9f4', fg: '#c8492a', border: '#c8492a', font: '600 40px Newsreader, serif' })), [stampAt.x, stampAt.y + 0.001 * fw, stampAt.z], [-Math.PI / 2, 0, -0.1]))

  const v = new THREE.Vector3()
  const w = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  return {
    group: g,
    anchors: { gov: pin(g, top('gov', 0.2, 0.2).toArray()), con: pin(g, top('con', 0.2, 0.8).toArray()), hub: core, matrix: bars[40], stamp },
    update(t, rise, paper) {
      const k = 1 - paper
      const live = k > 0.3
      // the gyroscope spins, each ring on its own axis
      rings[0].rotation.set(t * 0.9, 0, 0)
      rings[1].rotation.set(0, t * 1.3, Math.PI / 2)
      rings[2].rotation.set(t * 0.7, t * 0.5, 0)
      ringLabels.forEach((l, i) => {
        const a = (i / 3) * Math.PI * 2 + t * 0.3
        l.position.set(Math.cos(a) * 0.085 * fw, 0.05 * fw, Math.sin(a) * 0.085 * fw)
        l.rotation.set(0, Math.PI / 2 - a, 0)
        l.visible = live
      })
      core.material.emissiveIntensity = (0.8 + 0.6 * Math.max(0, Math.sin(t * 4))) * k

      // travellers, 9 s a trip, staggered
      const P = 9
      const hub = top('hub', 0.5, 0.5, 0.02)
      travellers.forEach((tr) => {
        const f = ((t / P + tr.i / N) % 1)
        const a = top(tr.src, 0.5, 0.55, 0.03)
        const b = top(tr.parse, 0.5, 0.5, 0.012)
        const pass = top(tr.pass, 0.5, 0.5, 0.012)
        const end = top('matrix', 0.5, 0.25, 0.02)
        tr.page.visible = live && f < 0.25
        tr.chip.visible = live && f >= 0.25 && f < 0.96
        if (f < 0.25) {
          const s = f / 0.25
          arc(a, b, s, 0.09 * fw, tr.page.position)
          tr.page.rotation.set(Math.sin(s * Math.PI) * 0.8, s * Math.PI * 1.5, Math.sin(s * Math.PI * 2) * 0.3)
        } else {
          let p
          if (f < 0.32) p = b.clone()
          else if (f < 0.5) p = arc(b, hub.clone().add(new THREE.Vector3(0, 0, tr.other ? 0.012 * fw : -0.012 * fw)), (f - 0.32) / 0.18, 0.05 * fw, v).clone()
          else if (f < 0.58) p = hub.clone().add(new THREE.Vector3(0, Math.sin(((f - 0.5) / 0.08) * Math.PI) * 0.03 * fw, tr.other ? 0.012 * fw : -0.012 * fw))
          else if (f < 0.75) p = arc(hub, pass, (f - 0.58) / 0.17, 0.05 * fw, v).clone()
          else p = arc(pass, end, (f - 0.75) / 0.21, 0.06 * fw, v).clone()
          tr.chip.position.copy(p)
          tr.chip.rotation.set(0, f < 0.32 ? (f - 0.25) * 60 : 0, 0)
          tr.chip.scale.setScalar(f < 0.32 ? S(f, 0.25, 0.3) : 1)
        }
      })
      // a thread ties each requirement to its passage once they have met
      for (let i = 0; i < N; i++) {
        const A2 = travellers[i * 2].chip
        const B2 = travellers[i * 2 + 1].chip
        const th = threads[i]
        const f = ((t / P + i / N) % 1)
        th.visible = live && f > 0.53 && f < 0.96
        if (!th.visible) continue
        v.copy(A2.position)
        w.copy(B2.position)
        const len = v.distanceTo(w)
        th.position.lerpVectors(v, w, 0.5)
        th.scale.set(1, Math.max(len, 1e-4), 1)
        th.quaternion.setFromUnitVectors(up, w.clone().sub(v).normalize())
      }

      // the matrix fills: a bar rises to its verdict, one after another
      const c = (t / 18) % 1
      const shown = THREE.MathUtils.clamp((c - 0.05) / 0.62, 0, 1) * bars.length
      bars.forEach((bar, i) => {
        const grow = THREE.MathUtils.clamp(shown - i, 0, 1)
        const on = live && grow > 0
        const want = on ? bar.userData.verdict : pending
        if (bar.material !== want) bar.material = want
        bar.scale.y = on ? 0.15 + grow * bar.userData.h : 0.15
      })
      // the stamp: hover, thump down at 0.75, lift away, the ink stays until the next round
      const down = S(c, 0.72, 0.75) * (1 - S(c, 0.79, 0.85))
      const away = 1 - S(c, 0.6, 0.7) + S(c, 0.86, 0.98)
      stamp.position.set(stampAt.x, stampAt.y + (1 - down) * 0.07 * fw + away * 0.1 * fw, stampAt.z)
      stamp.rotation.set(0, -0.1, down > 0.95 ? Math.sin(t * 60) * 0.01 : 0)
      stamp.visible = live
      inkMark.visible = live && c > 0.75 && c < 0.98
    },
  }
}

/**
 * `rot` turns a fitted model to the angle its figure is seen from; `fit`
 * scales it within the page; `onFigure` lays it out on the figure itself.
 */
export const MODELS = {
  ald: { build: ald, onFigure: true },
  conv: { build: conv, onFigure: true },
  graph: { build: graph, onFigure: true },
  crack: { build: crack, rot: -0.5, fit: 0.85 },
  cad: { build: cad, onFigure: true },
  trace: { build: trace, onFigure: true },
}
