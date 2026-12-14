import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { LINE, inkify } from './ink.js?v=36'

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

const frac = (x) => x - Math.floor(x) // a phase in [0, 1), even for a time before zero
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
  const dk = dark()
  const st = steel()
  const alu = std('#d5d9de', 0.35, 0.85)
  const gunmetal = std('#3a3844', 0.4, 0.6)
  const glowMat = (c, i = 0) => std(c, 0.4, 0, { emissive: new THREE.Color(c), emissiveIntensity: i })

  // 12: the personal electronic device, a laptop with ladder logic on the left of its screen and Verilog on the right
  const screen = canvasTex(512, 320, (x, w, h) => {
    x.fillStyle = '#17151f'
    x.fillRect(0, 0, w, h)
    x.fillStyle = '#26232f'
    x.fillRect(0, 0, w, 26)
    ;['#e8604c', '#e4b84f', '#8ee0c3'].forEach((c, i) => {
      x.fillStyle = c
      x.beginPath()
      x.arc(16 + i * 18, 13, 5, 0, Math.PI * 2)
      x.fill()
    })
    x.font = '500 14px "IBM Plex Mono", monospace'
    x.fillStyle = '#e8604c'
    x.fillText('LADDER', 18, 52)
    x.fillStyle = '#8ee0c3'
    x.fillText('VERILOG', 270, 52)
    x.strokeStyle = '#f4f1ea'
    x.lineWidth = 2.5
    x.beginPath()
    x.moveTo(14, 66)
    x.lineTo(14, 300)
    x.moveTo(240, 66)
    x.lineTo(240, 300)
    x.stroke()
    for (let r = 0; r < 4; r++) {
      const y = 92 + r * 56
      x.beginPath()
      x.moveTo(14, y)
      x.lineTo(50, y)
      x.moveTo(50, y - 13)
      x.lineTo(50, y + 13)
      x.moveTo(62, y - 13)
      x.lineTo(62, y + 13)
      x.moveTo(62, y)
      x.lineTo(100, y)
      x.moveTo(100, y - 13)
      x.lineTo(100, y + 13)
      x.moveTo(112, y - 13)
      x.lineTo(112, y + 13)
      x.moveTo(112, y)
      x.lineTo(175, y)
      x.moveTo(203, y)
      x.lineTo(240, y)
      x.stroke()
      x.beginPath()
      x.arc(189, y, 13, 0, Math.PI * 2)
      x.stroke()
    }
    x.fillStyle = '#e4b84f'
    x.fillRect(256, 66, 2, 234)
    x.font = '500 16px "IBM Plex Mono", monospace'
    ;['always @(posedge', '  clk) begin', ' pump <= (start', '   | pump)&~stop;', ' valve <= pump;', 'end', '', '// tested ✓'].forEach((l, i) => {
      x.fillStyle = i === 7 ? '#e4b84f' : '#f4f1ea'
      x.fillText(l, 268, 92 + i * 28)
    })
  })
  const [mx, , mz] = P(0.15, 0.62)
  const lap = new THREE.Group()
  lap.position.set(mx, 0, mz)
  lap.rotation.y = 0.12
  g.add(lap)
  const LW = 0.3 * s
  const LD = 0.2 * s
  const LT = 0.012 * s
  add(lap, rbox(LW, LD, LT, 0.012 * s), alu, [0, LT / 2, 0], [-Math.PI / 2, 0, 0])
  // the keyboard well and its keys, the trackpad
  add(lap, BOX(LW * 0.86, 0.001 * s, LD * 0.42), std('#24222b', 0.6), [0, LT + 0.0002 * s, -LD * 0.12])
  const keys = []
  for (let r = 0; r < 5; r++)
    for (let c = 0; c < 13; c++) keys.push(at(BOX(0.0165 * s, 0.003 * s, 0.0145 * s), -LW * 0.41 + c * 0.0198 * s + 0.008 * s, LT + 0.0015 * s, -LD * 0.3 + r * 0.0176 * s))
  keys.push(at(BOX(0.12 * s, 0.003 * s, 0.0145 * s), 0, LT + 0.0015 * s, -LD * 0.3 + 5 * 0.0176 * s))
  add(lap, mergeGeometries(keys), std('#1c1a22', 0.55, 0.1))
  add(lap, rbox(0.1 * s, 0.06 * s, 0.0012 * s, 0.006 * s), std('#c8ccd2', 0.25, 0.8), [0, LT + 0.0002 * s, LD * 0.28], [-Math.PI / 2, 0, 0])
  // the lid on its hinge, open past upright
  const lid = new THREE.Group()
  lid.position.set(0, LT, -LD / 2 + 0.004 * s)
  lid.rotation.x = -0.22
  lap.add(lid)
  add(lid, CYL(0.006 * s, 0.006 * s, LW * 0.8, 20), gunmetal, [0, 0, 0], [0, 0, Math.PI / 2])
  add(lid, rbox(LW, LD * 0.95, 0.008 * s, 0.01 * s), alu, [0, LD * 0.475, -0.003 * s])
  add(lid, BOX(LW * 0.97, LD * 0.92, 0.001 * s), std('#0f0e14', 0.2, 0.2), [0, LD * 0.48, 0.0012 * s])
  const scr = add(lid, new THREE.PlaneGeometry(LW * 0.92, LD * 0.84), std('#ffffff', 0.25, 0, { map: screen, emissive: new THREE.Color('#ffffff'), emissiveMap: screen, emissiveIntensity: 0.55 }), [0, LD * 0.49, 0.0019 * s])
  scr.userData.noEdges = true
  const devicePin = pin(lid, [0, LD * 0.95, 0.002 * s])

  // 14: the conversion servers, a rack of machines with the AI model's GPUs in the middle
  const [sx, , sz] = P(0.446, 0.2)
  const rack = new THREE.Group()
  rack.position.set(sx, 0, sz)
  g.add(rack)
  const RW = 0.15 * s
  const RH = 0.34 * s
  const RD = 0.11 * s
  const frame = std('#2a2832', 0.45, 0.5)
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(rack, BOX(0.008 * s, RH, 0.008 * s), frame, [(x * (RW - 0.008 * s)) / 2, RH / 2 + 0.012 * s, (z * (RD - 0.008 * s)) / 2])
  add(rack, rbox(RW + 0.004 * s, RD + 0.004 * s, 0.012 * s, 0.003 * s), frame, [0, RH + 0.018 * s, 0], [-Math.PI / 2, 0, 0])
  add(rack, BOX(RW + 0.004 * s, 0.012 * s, RD + 0.004 * s), frame, [0, 0.006 * s, 0])
  // side panels and the back, darker
  const side = std('#34313d', 0.5, 0.45)
  for (const x of [-1, 1]) add(rack, BOX(0.002 * s, RH, RD - 0.012 * s), side, [(x * (RW - 0.004 * s)) / 2, RH / 2 + 0.012 * s, 0])
  add(rack, BOX(RW - 0.01 * s, RH, 0.002 * s), side, [0, RH / 2 + 0.012 * s, -RD / 2 + 0.004 * s])
  // each machine's front, drawn once per kind; the glowing parts drawn again for the emissive map
  const unitTex = (kind, glowOnly) =>
    canvasTex(256, kind === 'gpu' ? 96 : kind === 'stor' ? 48 : 24, (x, w, h) => {
      x.fillStyle = glowOnly ? '#000' : kind === 'gpu' ? '#2d2b36' : '#c7cbd1'
      x.fillRect(0, 0, w, h)
      if (!glowOnly) {
        x.fillStyle = 'rgba(0,0,0,.35)'
        x.fillRect(0, 0, 10, h)
        x.fillRect(w - 10, 0, 10, h)
      }
      if (kind === '1u') {
        for (let i = 0; i < 8; i++) {
          if (!glowOnly) {
            x.fillStyle = '#4b4956'
            x.fillRect(20 + i * 22, 4, 19, 16)
            x.fillStyle = '#9aa0a8'
            x.fillRect(22 + i * 22, 15, 15, 2)
          }
          x.fillStyle = i % 3 ? '#8ee0c3' : '#e4b84f'
          x.fillRect(35 + i * 22, 6, 3, 3)
        }
        if (!glowOnly) {
          x.fillStyle = '#3a3844'
          for (let i = 0; i < 9; i++) x.fillRect(200 + i * 5, 5, 2, 14)
        }
      } else if (kind === 'gpu') {
        // a honeycomb intake with the cards' light behind it
        for (let r = 0; r < 9; r++)
          for (let c = 0; c < 22; c++) {
            const cx = 24 + c * 9.6 + (r % 2) * 4.8
            const cy = 10 + r * 9.2
            x.fillStyle = glowOnly ? '#8ee0c3' : '#143d35'
            x.beginPath()
            for (let k = 0; k < 6; k++) x.lineTo(cx + 3.6 * Math.cos((k * Math.PI) / 3), cy + 3.6 * Math.sin((k * Math.PI) / 3))
            x.fill()
          }
        x.fillStyle = glowOnly ? '#000' : '#2d2b36'
        x.fillRect(150, 30, 80, 36)
        x.fillStyle = glowOnly ? '#8ee0c3' : '#8ee0c3'
        x.font = '600 15px "IBM Plex Mono", monospace'
        x.fillText('AI MODEL', 156, 54)
      } else if (kind === 'sw') {
        for (let i = 0; i < 24; i++) {
          if (!glowOnly) {
            x.fillStyle = '#26242c'
            x.fillRect(22 + i * 9, 8, 7, 9)
          }
          x.fillStyle = i % 5 === 2 ? '#e4b84f' : '#8ee0c3'
          x.fillRect(23 + i * 9, 5, 2, 2)
        }
      } else if (kind === 'stor') {
        for (let r = 0; r < 2; r++)
          for (let i = 0; i < 6; i++) {
            if (!glowOnly) {
              x.fillStyle = '#3e3c48'
              x.fillRect(22 + i * 36, 4 + r * 21, 33, 18)
            }
            x.fillStyle = '#8ee0c3'
            x.fillRect(48 + i * 36, 8 + r * 21, 4, 3)
          }
      }
    })
  const kinds = { '1u': 1, gpu: 4, sw: 1, stor: 2 }
  const mats = {}
  for (const k of Object.keys(kinds)) {
    const map = unitTex(k, false)
    const em = unitTex(k, true)
    mats[k] = std('#ffffff', 0.45, 0.3, { map, emissive: new THREE.Color('#ffffff'), emissiveMap: em, emissiveIntensity: 0.6 })
  }
  const U = RH / 22
  const order = ['sw', 'sw', '1u', '1u', '1u', 'gpu', 'gpu', '1u', '1u', 'stor', 'stor']
  let y = RH + 0.012 * s - U * 0.6
  const fronts = []
  for (const k of order) {
    const h = kinds[k] * U - 0.0012 * s
    y -= kinds[k] * U
    const body = std(k === 'gpu' ? '#2d2b36' : '#b8bcc3', 0.45, 0.5)
    const m = add(rack, BOX(RW - 0.018 * s, h, RD - 0.02 * s), [body, body, body, body, mats[k], body], [0, y + (kinds[k] * U) / 2, 0.002 * s])
    m.userData.noEdges = true
    fronts.push(m)
    y -= 0.0002 * s
  }
  // patch cables down the right of the switches
  const cableCols = ['#8ee0c3', '#e4b84f', '#e8604c', '#6f8fcf']
  for (let i = 0; i < 4; i++) {
    const x0 = -RW * 0.3 + i * 0.022 * s
    const yTop = RH + 0.012 * s - U * 1.6
    add(rack, tube([[x0, yTop, RD / 2 - 0.004 * s], [x0 + 0.004 * s, yTop - 0.01 * s, RD / 2 + 0.005 * s], [RW / 2 - 0.016 * s, yTop - 0.014 * s - i * 0.003 * s, RD / 2 + 0.005 * s], [RW / 2 - 0.012 * s, yTop - 0.06 * s, RD / 2 + 0.003 * s], [RW / 2 - 0.012 * s, 0.03 * s, RD / 2 - 0.004 * s]], 0.0012 * s, 48, 6), std(cableCols[i], 0.6))
  }
  const tag = add(rack, card(0.12 * s, 0.032 * s, 0.003 * s, textTex(['AI CONVERTER', 'LD → HDL'], { w: 320, h: 86, bg: '#1e1b2e', fg: '#e4b84f', font: '600 30px Newsreader, serif', sub: '500 16px "IBM Plex Mono", monospace' })), [0, RH + 0.045 * s, 0])
  tag.userData.noEdges = true
  const gpuMat = mats.gpu
  const ledMats = [mats['1u'], mats.sw, mats.stor]

  // 16: the network, a glass cloud over a hub, the links of the figure running into it
  const [cx, , cz] = P(0.446, 0.61)
  add(g, CYL(0.03 * s, 0.034 * s, 0.01 * s, 32), gunmetal, [cx, 0.005 * s, cz])
  const hubRing = add(g, new THREE.TorusGeometry(0.031 * s, 0.0018 * s, 8, 40), glowMat('#8ee0c3', 0.8), [cx, 0.0105 * s, cz], [Math.PI / 2, 0, 0])
  hubRing.userData.noEdges = true
  const beam = add(g, CYL(0.006 * s, 0.006 * s, 0.11 * s, 16, 1, true), std('#8ee0c3', 0.4, 0, { emissive: new THREE.Color('#8ee0c3'), emissiveIntensity: 0.6, transparent: true, opacity: 0.35, depthWrite: false }), [cx, 0.065 * s, cz])
  beam.userData.noEdges = true
  const cloud = new THREE.Group()
  cloud.position.set(cx, 0.16 * s, cz)
  g.add(cloud)
  const puffs = []
  for (const [dx, dy, r] of [[0, 0.022, 0.05], [-0.055, 0, 0.038], [0.055, 0.004, 0.04], [-0.025, -0.02, 0.035], [0.028, -0.018, 0.036], [0.09, -0.012, 0.028], [-0.088, -0.014, 0.027]])
    puffs.push(at(SPH(r * s, 24).scale(1, 1, 0.75), dx * s, dy * s, 0))
  const glass = add(cloud, mergeGeometries(puffs), std('#eaf2f6', 0.12, 0, { transparent: true, opacity: 0.42, depthWrite: false }))
  glass.userData.noEdges = true
  glass.renderOrder = 2
  // the routes inside it, nodes and links that light as code passes
  const nodes = [[-0.07, -0.01, 0], [-0.03, 0.025, 0.01], [0.01, -0.012, -0.012], [0.045, 0.028, 0.006], [0.08, -0.008, 0], [0, 0.045, -0.006], [-0.045, -0.025, -0.01], [0.04, -0.028, 0.012]].map(([a, b, c]) => [a * s, b * s, c * s])
  const links = [[0, 1], [1, 2], [2, 3], [3, 4], [1, 5], [5, 3], [0, 6], [6, 2], [2, 7], [7, 4]]
  const netMat = glowMat('#8ee0c3', 0.9)
  add(cloud, mergeGeometries(nodes.map((p) => at(SPH(0.004 * s, 10), ...p))), netMat).userData.noEdges = true
  add(cloud, mergeGeometries(links.map(([a, b]) => rod(nodes[a], nodes[b], 0.0009 * s, 5))), netMat).userData.noEdges = true

  // 18: the controller, a PLC on a DIN rail in an opened control cabinet
  const [px, , pz] = P(0.712, 0.5)
  const cab = new THREE.Group()
  cab.position.set(px, 0, pz)
  cab.rotation.y = -0.18
  g.add(cab)
  const CW = 0.2 * s
  const CH = 0.15 * s
  const CD = 0.06 * s
  const grey = std('#cfd2cc', 0.5, 0.25)
  add(cab, BOX(CW * 0.6, 0.012 * s, CD * 0.8), gunmetal, [0, 0.006 * s, 0])
  const box = new THREE.Group()
  box.position.y = 0.012 * s
  cab.add(box)
  add(box, BOX(CW, CH, 0.003 * s), grey, [0, CH / 2, -CD / 2])
  for (const x of [-1, 1]) add(box, BOX(0.003 * s, CH, CD), grey, [(x * CW) / 2, CH / 2, 0])
  for (const yv of [0, CH]) add(box, BOX(CW + 0.003 * s, 0.003 * s, CD), grey, [0, yv, 0])
  add(box, BOX(CW - 0.012 * s, CH - 0.012 * s, 0.0015 * s), std('#e9e7df', 0.6, 0.1), [0, CH / 2, -CD / 2 + 0.003 * s])
  // the door taken off, its hinges left on the frame
  for (const yv of [CH * 0.2, CH * 0.8]) add(box, CYL(0.003 * s, 0.003 * s, 0.014 * s, 10), gunmetal, [-CW / 2 - 0.002 * s, yv, CD / 2])
  // wire ducts top and bottom, and the DIN rail between
  const duct = std('#b9bcb5', 0.7)
  const ductTex = canvasTex(256, 32, (x, w, h) => {
    x.fillStyle = '#c4c7c0'
    x.fillRect(0, 0, w, h)
    x.fillStyle = '#8e918a'
    for (let i = 0; i < 32; i++) x.fillRect(4 + i * 8, 0, 3, h * 0.7)
  })
  const ductFace = std('#ffffff', 0.7, 0, { map: ductTex })
  for (const yv of [CH * 0.86, CH * 0.14]) add(box, BOX(CW - 0.02 * s, 0.018 * s, 0.022 * s), [duct, duct, duct, duct, ductFace, duct], [0, yv, -CD / 2 + 0.014 * s]).userData.noEdges = true
  add(box, BOX(CW - 0.024 * s, 0.009 * s, 0.002 * s), st, [0, CH * 0.5, -CD / 2 + 0.005 * s])
  // on the rail: power supply, the PLC CPU with its display, four I/O modules and a row of terminals
  const mods = new THREE.Group()
  mods.position.set(0, CH * 0.5, -CD / 2 + 0.006 * s)
  box.add(mods)
  const MH = 0.07 * s
  const MD = 0.034 * s
  add(mods, rbox(0.03 * s, MH, MD, 0.002 * s), std('#9fa3a8', 0.45, 0.4), [-CW * 0.38, 0, MD / 2])
  const cpuTex = canvasTex(96, 200, (x, w, h) => {
    x.fillStyle = '#2f2d39'
    x.fillRect(0, 0, w, h)
    x.fillStyle = '#9ad8c4'
    x.fillRect(12, 18, 72, 40)
    x.fillStyle = '#1e1b2e'
    x.font = '700 16px "IBM Plex Mono", monospace'
    x.fillText('RUN', 30, 44)
    x.fillStyle = '#e4b84f'
    x.font = '600 13px "IBM Plex Mono", monospace'
    x.fillText('CPU', 34, 88)
    x.fillStyle = '#1a1820'
    x.fillRect(20, 140, 56, 34)
  })
  const cpuFace = std('#ffffff', 0.45, 0, { map: cpuTex })
  const cpuBody = std('#2f2d39', 0.45, 0.3)
  add(mods, BOX(0.038 * s, MH, MD), [cpuBody, cpuBody, cpuBody, cpuBody, cpuFace, cpuBody], [-CW * 0.24, 0, MD / 2]).userData.noEdges = true
  const ioTex = canvasTex(64, 200, (x, w, h) => {
    x.fillStyle = '#ebe6da'
    x.fillRect(0, 0, w, h)
    x.fillStyle = '#3a3844'
    for (let i = 0; i < 8; i++) x.fillRect(10, 72 + i * 15, 8, 8)
    for (let i = 0; i < 8; i++) x.fillRect(38, 72 + i * 15, 16, 8)
  })
  const ioFace = std('#ffffff', 0.55, 0, { map: ioTex })
  const ioBody = std('#ebe6da', 0.55)
  const plcLeds = []
  for (let i = 0; i < 4; i++) {
    const xm = -CW * 0.115 + i * 0.024 * s
    add(mods, BOX(0.022 * s, MH, MD), [ioBody, ioBody, ioBody, ioBody, ioFace, ioBody], [xm, 0, MD / 2]).userData.noEdges = true
    const leds = []
    for (let r = 0; r < 4; r++) leds.push(at(BOX(0.003 * s, 0.003 * s, 0.002 * s), xm - 0.005 * s, MH * 0.32 - r * 0.0085 * s, MD + 0.0008 * s))
    const l = add(mods, mergeGeometries(leds), glowMat(i % 2 ? '#8ee0c3' : CORAL, 0))
    l.userData.noEdges = true
    plcLeds.push(l)
  }
  const term = []
  for (let i = 0; i < 12; i++) term.push(at(BOX(0.0038 * s, 0.045 * s, 0.03 * s), CW * 0.22 + i * 0.0042 * s, 0, 0.015 * s))
  add(mods, mergeGeometries(term), std('#6f8fcf', 0.55))
  // wires from the modules up into the duct
  const wireCols = ['#e8604c', '#1e1b2e', '#6f8fcf', '#e4b84f', '#f4f1ea']
  for (let i = 0; i < 10; i++) {
    const x0 = -CW * 0.13 + i * 0.012 * s
    add(box, tube([[x0, CH * 0.5 + MH / 2, -CD / 2 + 0.03 * s], [x0, CH * 0.5 + MH / 2 + 0.008 * s, -CD / 2 + 0.032 * s], [x0 + 0.002 * s, CH * 0.86 - 0.009 * s, -CD / 2 + 0.02 * s]], 0.0011 * s, 12, 5), std(wireCols[i % 5], 0.6))
  }
  const ctrlPin = pin(box, [-CW * 0.24, CH * 0.5 + MH / 2, -CD / 2 + 0.04 * s])

  // 20: the industrial robot, six axes, moving a part from one fixture to the other
  const [rx, , rz] = P(0.77, 0.85)
  const robot = new THREE.Group()
  robot.position.set(rx, 0, rz)
  robot.rotation.y = -0.35
  g.add(robot)
  // the cell's floor marking
  const stripe = canvasTex(512, 32, (x, w, h) => {
    x.fillStyle = '#e4b84f'
    x.fillRect(0, 0, w, h)
    x.fillStyle = '#1e1b2e'
    for (let i = -2; i < 34; i++) {
      x.beginPath()
      x.moveTo(i * 16, h)
      x.lineTo(i * 16 + 8, h)
      x.lineTo(i * 16 + 8 + h, 0)
      x.lineTo(i * 16 + h, 0)
      x.fill()
    }
  })
  stripe.wrapS = THREE.RepeatWrapping
  stripe.repeat.set(2.5, 1)
  const ring = add(robot, new THREE.RingGeometry(0.232 * s, 0.242 * s, 96, 1, -1.05, 2.1), std('#ffffff', 0.7, 0, { map: stripe }), [0, 0.0015 * s, 0], [-Math.PI / 2, 0, 0])
  ring.userData.noEdges = true
  const paint = std(CORAL, 0.32, 0.12)
  const joint = std('#3a3844', 0.38, 0.5)
  add(robot, rbox(0.11 * s, 0.11 * s, 0.012 * s, 0.006 * s), gunmetal, [0, 0.006 * s, 0], [-Math.PI / 2, 0, 0])
  for (const [bx, bz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(robot, CYL(0.0045 * s, 0.0045 * s, 0.004 * s, 6), st, [bx * 0.044 * s, 0.014 * s, bz * 0.044 * s])
  add(robot, CYL(0.042 * s, 0.05 * s, 0.03 * s, 40), paint, [0, 0.027 * s, 0])
  add(robot, CYL(0.044 * s, 0.044 * s, 0.004 * s, 40), joint, [0, 0.044 * s, 0])
  // J1: the turret turns about the vertical
  const H0 = 0.088 * s
  const A1 = 0.018 * s
  const L2 = 0.15 * s
  const L3 = 0.135 * s
  const TL = 0.058 * s
  const turret = new THREE.Group()
  turret.position.y = 0.046 * s
  robot.add(turret)
  add(turret, CYL(0.038 * s, 0.042 * s, 0.026 * s, 36), paint, [0, 0.013 * s, 0])
  add(turret, rbox(0.06 * s, 0.05 * s, 0.07 * s, 0.014 * s), paint, [A1 * 0.6, 0.042 * s, 0])
  add(turret, CYL(0.016 * s, 0.016 * s, 0.03 * s, 24), joint, [-0.03 * s, 0.03 * s, 0], [0, 0, Math.PI / 2])
  add(turret, CYL(0.012 * s, 0.012 * s, 0.004 * s, 24), st, [-0.046 * s, 0.03 * s, 0], [0, 0, Math.PI / 2])
  // J2: the shoulder, its motor on the side
  const shoulder = new THREE.Group()
  shoulder.position.set(A1, H0 - 0.046 * s, 0)
  turret.add(shoulder)
  add(shoulder, CYL(0.03 * s, 0.03 * s, 0.026 * s, 36), joint, [0, 0, 0.044 * s], [Math.PI / 2, 0, 0])
  add(shoulder, CYL(0.02 * s, 0.02 * s, 0.035 * s, 28), joint, [0, 0, 0.074 * s], [Math.PI / 2, 0, 0])
  add(shoulder, CYL(0.014 * s, 0.014 * s, 0.003 * s, 24), st, [0, 0, 0.093 * s], [Math.PI / 2, 0, 0])
  // the lower arm: a tapered casting, offset to the side of the turret
  const armShape = new THREE.Shape()
  armShape.moveTo(-0.026 * s, 0)
  armShape.absarc(0, 0, 0.026 * s, Math.PI, 0, true)
  armShape.lineTo(0.018 * s, L2)
  armShape.absarc(0, L2, 0.018 * s, 0, Math.PI, false)
  armShape.lineTo(-0.026 * s, 0)
  const armGeo = new THREE.ExtrudeGeometry(armShape, { depth: 0.022 * s, bevelEnabled: true, bevelThickness: 0.004 * s, bevelSize: 0.004 * s, bevelSegments: 3, curveSegments: 16 })
  armGeo.translate(0, 0, 0.02 * s)
  add(shoulder, armGeo, paint)
  // J3: the elbow, with the forearm motor sitting behind it as a counterweight
  const elbow = new THREE.Group()
  elbow.position.y = L2
  shoulder.add(elbow)
  add(elbow, CYL(0.022 * s, 0.022 * s, 0.05 * s, 32), joint, [0, 0, 0.02 * s], [Math.PI / 2, 0, 0])
  add(elbow, rbox(0.044 * s, 0.07 * s, 0.044 * s, 0.012 * s), paint, [0, 0.008 * s, 0])
  add(elbow, CYL(0.017 * s, 0.017 * s, 0.04 * s, 24), joint, [0, -0.038 * s, 0])
  add(elbow, CYL(0.012 * s, 0.012 * s, 0.003 * s, 24), st, [0, -0.059 * s, 0])
  // the forearm: a round tube that narrows toward the wrist; J4 rolls it
  const roll = new THREE.Group()
  roll.position.y = 0.04 * s
  elbow.add(roll)
  add(roll, CYL(0.013 * s, 0.018 * s, L3 - 0.06 * s, 32), paint, [0, (L3 - 0.06 * s) / 2, 0])
  add(roll, CYL(0.0185 * s, 0.0185 * s, 0.006 * s, 32), joint, [0, 0.002 * s, 0])
  // wrist yoke
  const yoke = new THREE.Group()
  yoke.position.y = L3 - 0.06 * s
  roll.add(yoke)
  for (const z of [-1, 1]) add(yoke, rbox(0.024 * s, 0.03 * s, 0.006 * s, 0.006 * s), paint, [0, 0.012 * s, z * 0.011 * s])
  // J5: the wrist bends; J6 turns the flange and the gripper on it
  const wrist = new THREE.Group()
  wrist.position.y = 0.02 * s
  yoke.add(wrist)
  add(wrist, CYL(0.011 * s, 0.011 * s, 0.017 * s, 24), joint, [0, 0, 0], [Math.PI / 2, 0, 0])
  const flange = new THREE.Group()
  wrist.add(flange)
  add(flange, CYL(0.009 * s, 0.01 * s, 0.016 * s, 24), paint, [0, 0.012 * s, 0])
  add(flange, CYL(0.012 * s, 0.012 * s, 0.003 * s, 24), st, [0, 0.021 * s, 0])
  add(flange, rbox(0.03 * s, 0.014 * s, 0.016 * s, 0.003 * s), std('#9fa3a8', 0.35, 0.7), [0, 0.03 * s, 0])
  const fingers = [-1, 1].map((d) => add(flange, BOX(0.004 * s, 0.022 * s, 0.012 * s), st, [d * 0.008 * s, 0.047 * s, 0]))
  const partMat = std(GOLD, 0.3, 0.55)
  const PS = 0.013 * s
  const part = add(flange, BOX(PS, PS, PS), partMat, [0, TL - PS / 2 - 0.002 * s, 0])
  // the two fixtures, steel plates with locating pins
  const FR = 0.2 * s
  const fixA = [0.62, -0.62]
  const pads = fixA.map((a) => {
    const f = new THREE.Group()
    f.position.set(Math.cos(a) * FR, 0, -Math.sin(a) * FR)
    f.rotation.y = a
    robot.add(f)
    add(f, rbox(0.044 * s, 0.044 * s, 0.008 * s, 0.004 * s), std('#9fa3a8', 0.35, 0.7), [0, 0.004 * s, 0], [-Math.PI / 2, 0, 0])
    for (const [ux, uz] of [[-1, -1], [1, 1]]) add(f, CYL(0.002 * s, 0.002 * s, 0.006 * s, 8), st, [ux * 0.015 * s, 0.011 * s, uz * 0.015 * s])
    return f
  })
  const placed = add(robot, BOX(PS, PS, PS), partMat)
  const BASE = 0.006 * s
  // inverse kinematics in the arm's plane: put the gripper's tip at radius r, height h, pointing down
  const reach = (r, h) => {
    const dx = r - A1
    const dy = h + TL - H0
    const D = Math.min(Math.hypot(dx, dy), L2 + L3 - 1e-4)
    const q3 = Math.acos(THREE.MathUtils.clamp((D * D - L2 * L2 - L3 * L3) / (2 * L2 * L3), -1, 1))
    const q2 = Math.atan2(dx, dy) - Math.atan2(L3 * Math.sin(q3), L2 + L3 * Math.cos(q3))
    shoulder.rotation.z = -q2
    elbow.rotation.z = -q3
    wrist.rotation.z = -(Math.PI - q2 - q3)
  }

  // the links of the drawing: real cables on the page, from device to network, network to servers and controller, controller to robot
  const lift = 0.003 * s
  const pts = {
    pc: P(0.24, 0.6, lift),
    cloudL: P(0.405, 0.61, lift),
    cloudT: P(0.446, 0.57, lift),
    srv: P(0.446, 0.29, lift),
    cloudR: P(0.487, 0.61, lift),
    plc: P(0.64, 0.6, lift),
    plcB: P(0.712, 0.58, lift),
    rob: P(0.75, 0.75, lift),
  }
  const cableMat = std('#2b2733', 0.55, 0.2)
  const cables = [[pts.pc, pts.cloudL], [pts.cloudT, pts.srv], [pts.cloudR, pts.plc], [pts.plcB, pts.rob]].map(([a, b]) => {
    const m = [(a[0] + b[0]) / 2, lift, (a[2] + b[2]) / 2]
    const curve = new THREE.CatmullRomCurve3([a, m, b].map((p) => new THREE.Vector3(...p)))
    add(g, new THREE.TubeGeometry(curve, 40, 0.0028 * s, 8, false), cableMat)
    return curve
  })
  const pulseMat = glowMat('#8ee0c3', 1.6)
  const pulses = cables.map(() =>
    [0, 1, 2].map(() => {
      const m = add(g, SPH(0.0042 * s, 12), pulseMat)
      m.userData.noEdges = true
      return m
    }),
  )

  // code cards: ladder logic out of the device, Verilog once the servers have converted it
  const ldTex = codeCard('ld')
  const hdlTex = codeCard('hdl')
  const path = [pts.pc, pts.cloudL, pts.cloudT, pts.srv, pts.cloudT, pts.cloudR, pts.plc, pts.plcB, pts.rob].map((p) => new THREE.Vector3(p[0], p[1] + 0.045 * s, p[2]))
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
  const v = new THREE.Vector3()
  const ease = (x) => x * x * (3 - 2 * x)

  return {
    group: g,
    anchors: { device: devicePin, server: pin(rack, [0, RH + 0.06 * s, 0]), controller: ctrlPin, robot: flange },
    update(t, rise, paper) {
      const k = 1 - paper
      // the arm: down to the part, grip, lift, swing, set it on the other fixture, and back again
      const c = (t * 0.1) % 1
      const half = c < 0.5 ? c * 2 : (c - 0.5) * 2
      const from = c < 0.5 ? 1 : 0
      const to = 1 - from
      const ang = (i) => fixA[i]
      let yaw
      let h
      let carry
      let grip
      if (half < 0.15) {
        yaw = ang(from)
        h = BASE + (1 - ease(half / 0.15)) * 0.06 * s
        carry = false
        grip = half / 0.15
      } else if (half < 0.25) {
        yaw = ang(from)
        h = BASE + ease((half - 0.15) / 0.1) * 0.08 * s
        carry = true
        grip = 1
      } else if (half < 0.6) {
        yaw = ang(from) + (ang(to) - ang(from)) * ease((half - 0.25) / 0.35)
        h = BASE + 0.08 * s
        carry = true
        grip = 1
      } else if (half < 0.72) {
        yaw = ang(to)
        h = BASE + (1 - ease((half - 0.6) / 0.12)) * 0.08 * s
        carry = true
        grip = 1
      } else {
        yaw = ang(to)
        h = BASE + ease((half - 0.72) / 0.28) * 0.06 * s
        carry = false
        grip = 1 - Math.min(1, (half - 0.72) / 0.06)
      }
      turret.rotation.y = yaw
      reach(FR, h)
      roll.rotation.y = half > 0.25 && half < 0.6 ? Math.sin((Math.PI * (half - 0.25)) / 0.35) * 0.2 : 0
      fingers.forEach((f, i) => (f.position.x = (i ? 1 : -1) * (0.0095 - 0.0028 * grip) * s))
      part.visible = carry
      placed.visible = !carry
      const pad = pads[carry ? to : half < 0.15 ? from : to]
      placed.position.set(pad.position.x, 0.008 * s + PS / 2, pad.position.z)
      placed.rotation.y = pad.rotation.y
      // code moving through the system
      let converting = 0
      cards.forEach((m, i) => {
        const f = frac(t * 0.07 + i / cards.length)
        pointAt(f, m.position)
        m.rotation.y = Math.sin(t * 2 + i) * 0.2
        m.visible = k > 0.2 && f > 0.02 && f < 0.98
        if (Math.abs(f - atServer) < 0.06) converting = Math.max(converting, 1 - Math.abs(f - atServer) / 0.06)
        const map = f > atServer ? hdlTex : ldTex
        if (m.userData.face.map !== map) {
          m.userData.face.map = map
          m.userData.face.emissiveMap = map
          m.userData.face.needsUpdate = true
        }
        m.userData.face.emissiveIntensity = 0.35 * k
      })
      pulses.forEach((row, ci) =>
        row.forEach((m, j) => {
          const f = frac(t * 0.35 + j / row.length + ci * 0.13)
          cables[ci].getPointAt(f, v)
          m.position.set(v.x, v.y + 0.001 * s, v.z)
          m.visible = k > 0.2
        }),
      )
      pulseMat.emissiveIntensity = 1.6 * k
      gpuMat.emissiveIntensity = (0.5 + 1.1 * converting + 0.12 * Math.sin(t * 5)) * k
      ledMats.forEach((m, i) => (m.emissiveIntensity = (Math.sin(t * (7 + i * 3) + i) > -0.2 ? 0.9 : 0.25) * k))
      netMat.emissiveIntensity = (0.7 + 0.5 * Math.max(0, Math.sin(t * 3))) * k
      hubRing.material.emissiveIntensity = (0.5 + 0.5 * Math.max(0, Math.sin(t * 3))) * k
      beam.material.emissiveIntensity = 0.6 * k
      cloud.position.y = 0.16 * s + Math.sin(t * 0.9) * 0.004 * s
      scr.material.emissiveIntensity = 0.55 * k + 0.1
      plcLeds.forEach((l, i) => (l.material.emissiveIntensity = (Math.sin(t * 3 + i * 1.3) > 0.2 ? 1.4 : 0.15) * k))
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
    // shrink a long line to fit the card rather than run off its edge
    const fitFont = (txt, size, face, max) => {
      x.font = `${face.replace('{}', size)}`
      const w0 = x.measureText(txt).width
      if (w0 > max) x.font = face.replace('{}', Math.floor((size * max) / w0))
    }
    fitFont(title, 38, '600 {}px Newsreader, serif', w - 130)
    x.fillText(title, 112, 46)
    x.fillStyle = '#c9c4d6'
    fitFont(sub, 19, '500 {}px "IBM Plex Mono", monospace', w - 130)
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
        const f = frac(t * 0.25 + m.userData.phase)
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
      stepCard.visible = false
    },
  }
}

/* ------------------------------------------------------------------
 * Hokaj & Ghanem 2026, Fig. 2 — the corner-cracked hole as a machined
 * aluminium coupon, sectioned the way the figure is and held in a
 * hydraulic grip that pulls it in cycles. The cut face carries a live
 * stress field: contours tighten round the crack front as the crack
 * grows, and a finite-element mesh, refined at the front, fades in over
 * it. To the left, the finite-element dataset as a point cloud on its
 * fitted surface; RANSAC knocks the outliers out of it. Above, the
 * surrogate: the four geometry ratios in, pulses running through its
 * layers, and the stress intensity at vertices A and C out.
 * ------------------------------------------------------------------ */
const STRESS_VS = `
#include <clipping_planes_pars_vertex>
varying vec2 vP;
void main() {
  vP = position.xy;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <clipping_planes_vertex>
}`
const STRESS_FS = `
uniform float uA;
uniform float uC;
uniform float uR;
uniform float uLoad;
uniform float uMesh;
uniform float uOn;
varying vec2 vP;
#include <clipping_planes_pars_fragment>
vec3 heat(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 a = mix(vec3(0.10, 0.22, 0.62), vec3(0.12, 0.72, 0.80), smoothstep(0.0, 0.33, t));
  vec3 b = mix(vec3(0.98, 0.84, 0.22), vec3(0.90, 0.18, 0.10), smoothstep(0.66, 1.0, t));
  return mix(a, b, smoothstep(0.3, 0.7, t));
}
float gridLine(vec2 p, float n) {
  vec2 g = abs(fract(p * n) - 0.5) / fwidth(p * n);
  return 1.0 - clamp(min(g.x, g.y), 0.0, 1.0);
}
void main() {
  #include <clipping_planes_fragment>
  vec2 d = vec2((vP.x - uR) / uC, vP.y / uA);
  float q = length(d);
  if (vP.x > uR && q < 1.0) {
    // the fracture surface itself, dark and rough
    float rough = fract(sin(dot(floor(vP * 160.0), vec2(12.9898, 78.233))) * 43758.5453);
    gl_FragColor = vec4(vec3(0.16, 0.07, 0.06) + rough * 0.05, uOn);
    return;
  }
  float r = max(q - 1.0, 0.0) * min(uA, uC);
  if (vP.x < uR) r = length(vP - vec2(uR, 0.0)) + 0.06;
  float s = uLoad * 0.2 / sqrt(r + 0.003);
  s += uLoad * 0.18 * exp(-(abs(vP.x) - uR) * 9.0);
  vec3 col = heat(s);
  float band = abs(fract(s * 7.0) - 0.5) / fwidth(s * 7.0);
  col = mix(col * 0.62, col, clamp(band, 0.0, 1.0));
  // the finite-element mesh: polar and refined at the front, coarser away from it
  vec2 c = vP - vec2(uR, 0.0);
  float rr = length(c);
  vec2 pol = vec2(log(rr + 0.004) * 1.6, atan(c.y, c.x) / 3.14159 * 8.0);
  float m = rr < 0.55 ? gridLine(pol, 1.0) : gridLine(vP, 10.0);
  col = mix(col, vec3(0.08, 0.07, 0.1), m * uMesh * 0.75);
  gl_FragColor = vec4(col, uOn * 0.92);
}`

function crack() {
  const g = new THREE.Group()
  const Wd = 0.9
  const R = 0.28
  const t = 0.42
  const Ld = 1.5
  const bev = 0.012
  const shape = new THREE.Shape()
  shape.moveTo(-Wd, 0)
  shape.lineTo(-R, 0)
  shape.absarc(0, 0, R, Math.PI, 0, true)
  shape.lineTo(Wd, 0)
  shape.lineTo(Wd, Ld)
  shape.lineTo(-Wd, Ld)
  shape.lineTo(-Wd, 0)
  const plate = new THREE.ExtrudeGeometry(shape, { depth: t - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.6, bevelSegments: 3, curveSegments: 64 })
  plate.translate(0, 0, bev)
  plate.rotateX(-Math.PI / 2)
  const alu = std('#d9dde2', 0.3, 1)
  const plateMesh = add(g, plate, alu)
  add(g, dashes([0, -0.05, 0], [0, t + 0.3, 0], 0.006, 0.05, 0.03), std(INKC, 0.5)).userData.noEdges = true

  // the live stress field on the cut face, either side of the hole
  const uni = { uA: { value: 0.2 }, uC: { value: 0.3 }, uR: { value: R }, uLoad: { value: 0.5 }, uMesh: { value: 0 }, uOn: { value: 1 } }
  const fieldMat = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: STRESS_VS, fragmentShader: STRESS_FS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, clipping: true })
  for (const [x0, x1] of [[-Wd, -R], [R, Wd]]) {
    const pg = new THREE.PlaneGeometry(x1 - x0, t - 0.004).translate((x0 + x1) / 2, t / 2, 0)
    decor(add(g, pg, fieldMat, [0, 0, bev * 0.6 + 0.002]), true)
  }

  // the hydraulic grip at the far end: wedge jaws, bolts, the actuator rod
  const grip = new THREE.Group()
  grip.position.set(0, t / 2, -Ld)
  g.add(grip)
  const gripSteel = std('#b4bac2', 0.32, 1)
  const darkSteel = std('#5d646e', 0.4, 0.8)
  add(grip, rbox(2.0, 0.2, 0.34, 0.025), gripSteel, [0, 0.31, -0.06])
  add(grip, rbox(2.0, 0.2, 0.34, 0.025), gripSteel, [0, -0.31, -0.06])
  add(grip, rbox(0.18, 0.82, 0.38, 0.025), darkSteel, [-1.09, 0, -0.06])
  add(grip, rbox(0.18, 0.82, 0.38, 0.025), darkSteel, [1.09, 0, -0.06])
  for (let i = 0; i < 4; i++) {
    const x = -0.75 + i * 0.5
    add(grip, new THREE.CylinderGeometry(0.055, 0.055, 0.05, 6), darkSteel, [x, 0.425, -0.06])
    add(grip, new THREE.CylinderGeometry(0.055, 0.055, 0.05, 6), darkSteel, [x, -0.425, -0.06])
  }
  add(grip, CYL(0.09, 0.09, 0.5, 32), std('#e8ebef', 0.12, 1), [0, 0, -0.45], [Math.PI / 2, 0, 0])
  add(grip, CYL(0.21, 0.21, 0.4, 40), std('#2d4f7a', 0.35, 0.5), [0, 0, -0.85], [Math.PI / 2, 0, 0])
  add(grip, CYL(0.23, 0.23, 0.05, 40), darkSteel, [0, 0, -0.66], [Math.PI / 2, 0, 0])
  const loadLamp = add(grip, SPH(0.03, 16), glow(GOLD, 0), [0.15, 0.2, -0.66])

  // the crack front, glowing, and its two vertices
  let a = 0.2
  let c = 0.3
  const frontMat = std('#ffb070', 0.3, 0, { emissive: new THREE.Color('#ff8a3c'), emissiveIntensity: 1.5 })
  const front = decor(add(g, new THREE.BufferGeometry(), frontMat, [0, 0, bev * 0.6 + 0.006]), true)
  const vMat = std(GOLD, 0.3, 0.3, { emissive: new THREE.Color(GOLD), emissiveIntensity: 0 })
  const vA = decor(add(g, SPH(0.03, 16), vMat), true)
  const vC = decor(add(g, SPH(0.03, 16), vMat), true)

  // the dataset: points on the fitted surface, with outliers off it
  const data = new THREE.Group()
  data.position.set(1.4, 0.08, -0.3)
  data.rotation.y = 0.15
  data.scale.setScalar(0.85)
  g.add(data)
  const surf = (u, v) => 0.08 + 0.42 * Math.pow(Math.max(0, u), 1.5) + 0.06 * Math.sin(v * 3)
  const sg = new THREE.PlaneGeometry(0.8, 0.6, 24, 18)
  const sp = sg.attributes.position
  for (let i = 0; i < sp.count; i++) {
    const u = sp.getX(i) / 0.8 + 0.5
    const v = sp.getY(i) / 0.6 + 0.5
    sp.setXYZ(i, sp.getX(i), surf(u, v), -sp.getY(i))
  }
  sg.computeVertexNormals()
  add(data, sg, std(GOLD, 0.35, 0.1, { transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })).userData.noEdges = true
  decor(add(data, sg, std('#9a6c14', 0.5, 0, { wireframe: true, transparent: true, opacity: 0.35 })))
  const ptGeo = SPH(0.016, 10)
  const N = 70
  const pts = new THREE.InstancedMesh(ptGeo, std('#3d6fb6', 0.3, 0.2, { emissive: new THREE.Color('#3d6fb6'), emissiveIntensity: 0.4 }), N)
  const m4 = new THREE.Matrix4()
  let sd = 11
  const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < N; i++) {
    const u = rnd()
    const v = rnd()
    m4.makeTranslation((u - 0.5) * 0.8, surf(u, v) + (rnd() - 0.5) * 0.025, -(v - 0.5) * 0.6)
    pts.setMatrixAt(i, m4)
  }
  pts.userData.noEdges = true
  data.add(pts)
  const outMat = std(CORAL, 0.3, 0.1, { emissive: new THREE.Color(CORAL), emissiveIntensity: 0.6 })
  const outliers = Array.from({ length: 8 }, (_, i) => {
    const u = 0.1 + (i / 8) * 0.8
    const v = rnd()
    const m = decor(add(data, SPH(0.022, 14), outMat, [(u - 0.5) * 0.8, surf(u, v) + (i % 2 ? 0.16 : -0.06) + rnd() * 0.06, -(v - 0.5) * 0.6]), true)
    m.userData.home = m.position.clone()
    m.userData.dx = (rnd() - 0.5) * 0.4
    return m
  })
  const dataPin = pin(data, [0.25, 0.42, -0.1])

  // the network: four ratios in, two hidden layers, the two vertex K values out
  const net = new THREE.Group()
  net.position.set(0, 1.2, -0.2)
  g.add(net)
  const layers = [4, 6, 6, 2]
  const nodeMat = layers.map(() => std('#f4efe6', 0.15, 0.1, { emissive: new THREE.Color(CORAL), emissiveIntensity: 0 }))
  const nodes = layers.map((n, li) =>
    Array.from({ length: n }, (_, i) => {
      const p = new THREE.Vector3(-0.66 + li * 0.44, (i - (n - 1) / 2) * 0.13, 0)
      add(net, SPH(0.038, 24), nodeMat[li], p.toArray())
      return p
    })
  )
  const wireList = []
  const wires = []
  for (let li = 0; li < layers.length - 1; li++) for (const p of nodes[li]) for (const q of nodes[li + 1]) {
    wires.push(rod(p.toArray(), q.toArray(), 0.004, 4))
    wireList.push([li, p, q])
  }
  add(net, mergeGeometries(wires), std('#8f8a9c', 0.5, 0.3)).userData.noEdges = true
  const pulseMat = glow('#ffd27a', 2)
  const pulses = Array.from({ length: 36 }, (_, i) => ({ m: decor(add(net, SPH(0.014, 8), pulseMat)), w: wireList[(i * 37) % wireList.length] }))
  ;['a/t', 'a/c', 'R/t', 'W/R'].forEach((l, i) => add(net, card(0.2, 0.085, 0.006, textTex([l], { w: 200, h: 86, font: '500 42px "IBM Plex Mono", monospace' })), [nodes[0][i].x - 0.2, nodes[0][i].y, 0]).userData.noEdges = true)
  ;['K at C', 'K at A'].forEach((l, i) => add(net, card(0.24, 0.085, 0.006, textTex([l], { w: 240, h: 86, bg: '#fbf9f4', fg: '#9a6c14', border: '#9a6c14', font: '600 38px Newsreader, serif' })), [nodes[3][i].x + 0.22, nodes[3][i].y, 0]).userData.noEdges = true)
  const leadMat = std(GOLD, 0.4, 0, { emissive: new THREE.Color(GOLD), emissiveIntensity: 0 })
  const leads = [0, 1].map(() => decor(add(g, new THREE.BufferGeometry(), leadMat)))
  const outWorld = (i) => nodes[3][i].clone().add(net.position)
  const leadPulses = [0, 1].map(() => decor(add(g, SPH(0.022, 10), glow('#ffd27a', 2.4))))

  const zf = bev * 0.6 + 0.008
  function shapeCrack() {
    const pts2 = []
    for (let i = 0; i <= 40; i++) {
      const p = (i / 40) * (Math.PI / 2)
      pts2.push(new THREE.Vector3(R + c * Math.cos(p), a * Math.sin(p), 0))
    }
    front.geometry.dispose()
    front.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts2), 40, 0.009, 6, false)
    vA.position.set(R, a, zf)
    vC.position.set(R + c, 0.01, zf)
    ;[vC, vA].forEach((vtx, i) => {
      leads[i].geometry.dispose()
      leads[i].geometry = dashes(outWorld(i).toArray(), vtx.position.toArray(), 0.005, 0.04, 0.025)
    })
    uni.uA.value = a
    uni.uC.value = c
  }
  shapeCrack()
  let last = -1
  const S = THREE.MathUtils.smoothstep

  // the model is centred and sized on the plate alone, so the plate can be set on its drawing
  g.traverse((o) => { if (o.isMesh && o !== plateMesh) o.userData.noCentre = true })
  return {
    group: g,
    anchors: { crack: vC, vertex: vA, net: pin(net, [0, 0.38, 0]), load: loadLamp, data: dataPin },
    update(time, rise, paper) {
      const k = 1 - paper
      const live = k > 0.3
      const T = 18
      const cy = time % T
      const st = cy < 7 ? 0 : cy < 11 ? 1 : 2
      uni.uOn.value = S(k, 0.3, 0.9)

      // cyclic load: the grip pulls, the coupon stretches a hair, the field breathes
      const amp = st === 0 ? 1 : 0.45
      const load = 0.5 + 0.5 * Math.sin(time * 5)
      grip.position.z = -Ld - 0.012 * load * amp
      plateMesh.scale.z = 1 + 0.006 * load * amp
      loadLamp.material.emissiveIntensity = 2 * load * amp * k
      uni.uLoad.value = (0.35 + 0.65 * load * amp) * (0.6 + 0.4 * S(cy, 0, 7))
      frontMat.emissiveIntensity = (0.8 + 1.4 * load * amp) * k

      // the crack grows through the load cycles, then holds
      const grow = st === 0 ? S(cy, 0.5, 6.5) : 1
      const n = Math.round(grow * 24)
      if (n !== last) {
        last = n
        a = 0.1 + 0.26 * (n / 24)
        c = 0.16 + 0.4 * (n / 24)
        shapeCrack()
      }

      // RANSAC: the mesh comes up over the field, the outliers fall away
      uni.uMesh.value = st === 1 ? S(cy, 7, 8) : st === 2 ? 1 - S(cy, 11, 12) : 0
      const r = st === 1 ? (cy - 7) / 4 : st === 2 ? 1 : 0
      outliers.forEach((m, i) => {
        const f = THREE.MathUtils.clamp((r - 0.1 - i * 0.08) / 0.3, 0, 1)
        m.visible = live && f < 1
        m.position.copy(m.userData.home)
        m.position.x += m.userData.dx * f
        m.position.y += 0.15 * Math.sin(f * Math.PI) - f * f * 0.6
        m.material.emissiveIntensity = 0.6 + (st === 1 ? 1.2 * (0.5 + 0.5 * Math.sin(time * 12)) : 0)
      })

      // the surrogate: pulses run through the layers and down to the vertices
      const on = st === 2
      net.scale.setScalar(0.72 * (0.92 + 0.08 * (on ? S(cy, 11, 11.6) : 0)))
      const sweep = ((cy - 11) * 0.8) % 1
      nodeMat.forEach((m, li) => (m.emissiveIntensity = on ? Math.max(0, 1 - Math.abs(sweep * 3.6 - li) * 1.4) * 1.2 * k : 0.05))
      pulses.forEach((pl, i) => {
        const [li, p, q] = pl.w
        const f = sweep * 3.6 - li - (i % 3) * 0.08
        pl.m.visible = live && on && f > 0 && f < 1
        if (pl.m.visible) pl.m.position.lerpVectors(p, q, f)
      })
      vMat.emissiveIntensity = (on ? 1.4 + Math.sin(time * 6) * 0.5 : 0.4) * k
      leadMat.emissiveIntensity = (on ? 0.9 : 0) * k
      leads.forEach((l) => (l.visible = live && on))
      leadPulses.forEach((m, i) => {
        const f = ((cy - 11) * 0.7 + i * 0.5) % 1
        m.visible = live && on
        m.position.lerpVectors(outWorld(i), [vC, vA][i].position, f)
      })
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
 * Pop-up cut-outs, the way FIGURE 1 of the knowledge-graph patent is
 * told: pen and wash on card, die-cut with a white border, standing on
 * the page where the figure drew the thing, leaning back a little.
 * popCard(tex, w, h) gives a group whose origin is the card's foot;
 * at(px, py) maps a point on the art (in canvas pixels) to the card.
 * ------------------------------------------------------------------ */
function popCard(tex, w, h, { lean = 0.22, cw = 512, ch = 512 } = {}) {
  const group = new THREE.Group()
  const tilt = new THREE.Group()
  tilt.rotation.x = -lean
  group.add(tilt)
  const m = std('#ffffff', 0.85, 0, { map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide })
  inkify(m)
  const plane = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0)
  const card = add(tilt, plane, m)
  card.userData.noEdges = true
  // the folded tab it stands on, and a strut behind
  const tab = add(group, BOX(w * 0.5, h * 0.012, h * 0.12), std('#fffdf7', 0.8), [0, h * 0.006, -h * 0.07])
  tab.userData.noEdges = true
  const at = (px, py, z = 0.002) => [(px / cw - 0.5) * w, (1 - py / ch) * h, z * w]
  return { group, tilt, card, at, mat: m }
}
const penText = (x, t, px, py, size = 22, { align = 'center', font = 'IBM Plex Mono', weight = 600, colour = INKH } = {}) => {
  x.fillStyle = colour
  x.font = `${weight} ${size}px "${font}", monospace`
  x.textAlign = align
  x.textBaseline = 'middle'
  x.fillText(t, px, py)
}
/** a little card with a glyph on it, for things that travel */
function tokenTex(draw, { w = 160, h = 96, bg = '#fffdf7', border = INKH } = {}) {
  return cutTex(w, h, (x) => {
    x.fillStyle = bg
    x.fillRect(4, 4, w - 8, h - 8)
    x.strokeStyle = border
    x.lineWidth = 4
    x.strokeRect(4, 4, w - 8, h - 8)
    draw(x, w, h)
  })
}
function token(parent, tex, w, h) {
  const m = std('#ffffff', 0.6, 0, { map: tex, side: THREE.DoubleSide })
  inkify(m)
  return decor(add(parent, new THREE.PlaneGeometry(w, h), m))
}
/** the step card under the figure, as on the knowledge-graph spread */
function stepper() {
  // the captions were dark slabs that crowded the models; the stages still keep
  // time with each other, so the step index is tracked but nothing is drawn
  const set = () => {}
  set.mesh = new THREE.Object3D()
  return set
}
const arcTo = (out, a, b, f, lift) => {
  out.lerpVectors(a, b, f)
  out.y += Math.sin(f * Math.PI) * lift
  return out
}

/* ------------------------------------------------------------------
 * 2022 · IJRC — the paper's method as working hardware, on the drawing
 * made for this site (1100 × 1270). The ladder rises as copper wire and
 * power runs its rungs; its symbols fly into the converter, whose screen
 * types the Verilog line by line; the bitstream goes down to a real FPGA
 * prototyping board, whose chip lights; and the board drives the ALD
 * reactor, shown cut open: valves A and B pulse in turn, precursor falls
 * from the showerhead onto the heated wafer and the film on it grows one
 * layer per cycle.
 * ------------------------------------------------------------------ */
const VERILOG = ['always @(posedge clk) begin', '  pump    <= (start | pump) & ~stop;', '  valve_a <= pump & t1_dn;   end']
function screenTex(n) {
  return canvasTex(640, 220, (x, w, h) => {
    x.fillStyle = '#16141f'
    x.fillRect(0, 0, w, h)
    x.fillStyle = '#26233a'
    x.fillRect(0, 0, w, 30)
    x.fillStyle = '#e8604c'
    x.font = '600 16px "IBM Plex Mono", monospace'
    x.textBaseline = 'middle'
    x.fillText('ladder.v', 18, 16)
    VERILOG.forEach((l, i) => {
      if (i >= n) return
      x.fillStyle = '#6f6a86'
      x.font = '500 18px "IBM Plex Mono", monospace'
      x.fillText(String(i + 1), 18, 72 + i * 50)
      x.fillStyle = i === n - 1 ? '#ffd27a' : '#cfe8d8'
      x.font = '500 23px "IBM Plex Mono", monospace'
      x.fillText(l, 50, 72 + i * 50)
    })
    if (n < 3) {
      x.fillStyle = '#ffd27a'
      x.fillRect(50, 60 + n * 50, 12, 24)
    }
  })
}
function pcbTex() {
  return canvasTex(512, 256, (x, w, h) => {
    x.fillStyle = '#1f5a3c'
    x.fillRect(0, 0, w, h)
    x.strokeStyle = 'rgba(214,182,96,0.55)'
    x.lineWidth = 2
    let sd = 5
    const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 70; i++) {
      x.beginPath()
      let px = r() * w
      let py = r() * h
      x.moveTo(px, py)
      for (let j = 0; j < 3; j++) {
        if (r() > 0.5) px += (r() - 0.5) * 160
        else py += (r() - 0.5) * 120
        x.lineTo(px, py)
      }
      x.stroke()
    }
    x.fillStyle = 'rgba(214,182,96,0.8)'
    for (let i = 0; i < 90; i++) x.beginPath(), x.arc(r() * w, r() * h, 2.2, 0, Math.PI * 2), x.fill()
    x.fillStyle = 'rgba(255,255,255,0.75)'
    x.font = '600 14px "IBM Plex Mono", monospace'
    x.fillText('FPGA PROTOTYPING BOARD', 16, h - 14)
  })
}

function ald({ fw, fh }) {
  const g = new THREE.Group()
  const k = fw / 1100
  const XZ = (x, y) => [(x / 1100 - 0.5) * fw, (y / 1270 - 0.5) * fh]
  const Q = (x, y, h = 0) => {
    const [X, Z] = XZ(x, y)
    return [X, h * k, Z]
  }
  const V = (x, y, h = 0) => new THREE.Vector3(...Q(x, y, h))
  const S = THREE.MathUtils.smoothstep
  const st = steel()
  const ss = std('#d5d9de', 0.22, 1)
  const copper = std('#b87333', 0.32, 1)
  const H = 26

  // (1) the ladder, raised as copper wire with its contacts and coils
  for (const x of [90, 1010]) add(g, rbox(16 * k, 60 * k, 370 * k, 4 * k), std('#59566a', 0.5, 0.4), Q(x, 290, 30))
  const rungMat = [glow(CORAL), glow(CORAL)]
  const wire = (pts, m) => {
    for (let i = 0; i < pts.length - 1; i++) {
      add(g, rod(Q(...pts[i], H), Q(...pts[i + 1], H), 3.4 * k), copper)
      add(g, rod(Q(...pts[i], H + 3.2), Q(...pts[i + 1], H + 3.2), 1.4 * k), m).userData.noEdges = true
    }
  }
  const contact = (x, y) => add(g, rbox(8 * k, 52 * k, 60 * k, 2 * k), std('#dfe2e6', 0.35, 0.5), Q(x, y, 26))
  const rung = (y, m) => {
    wire([[90, y], [230, y]], m)
    wire([[262, y], [440, y]], m)
    wire([[472, y], [784, y]], m)
    wire([[852, y], [1010, y]], m)
    for (const x of [230, 262, 440, 472]) contact(x, y)
  }
  rung(190, rungMat[0])
  rung(440, rungMat[1])
  wire([[160, 190], [160, 290], [230, 290]], rungMat[0])
  wire([[262, 290], [330, 290], [330, 190]], rungMat[0])
  for (const x of [230, 262]) contact(x, 290)
  add(g, rod(Q(444, 214, H), Q(468, 166, H), 3 * k), copper)
  const coilMat = [glow(CORAL), glow(CORAL)]
  const coils = [190, 440].map((y, i) => {
    const c = add(g, new THREE.TorusGeometry(30 * k, 7 * k, 16, 48), coilMat[i], Q(818, y, 30), [0, Math.PI / 2, 0])
    add(g, CYL(22 * k, 22 * k, 40 * k, 24), std('#3a3f47', 0.4, 0.7), Q(818, y, 30), [0, 0, Math.PI / 2])
    return c
  })

  // (2) the converter: a rack unit with a lit face, and the screen the Verilog appears on
  const conv = new THREE.Group()
  conv.position.set(...Q(690, 712))
  g.add(conv)
  const rack = std('#2c2a35', 0.35, 0.6)
  add(conv, rbox(440 * k, 64 * k, 64 * k, 6 * k), std('#b9bec5', 0.3, 1), [0, 34 * k, 0])
  add(conv, card(300 * k, 34 * k, 2 * k, textTex(['LD → Verilog HDL'], { w: 600, h: 70, bg: '#1b1924', fg: '#ffd27a', font: '600 34px "IBM Plex Mono", monospace' })), [-40 * k, 40 * k, 33 * k]).userData.noEdges = true
  const convLeds = [0, 1, 2].map((i) => add(conv, SPH(6 * k, 12), glow(['#6fd08e', GOLD, CORAL][i]), [(150 + i * 20) * k, 40 * k, 33 * k]))
  for (let i = 0; i < 9; i++) add(conv, BOX(2 * k, 40 * k, 2 * k), std('#14131a', 0.6), [(-200 + i * 6) * k, 34 * k, 33 * k])
  const hopper = pin(conv, [-150 * k, 72 * k, 0])
  const chute = pin(conv, [0, 40 * k, 34 * k])

  const scr = new THREE.Group()
  scr.position.set(...Q(330, 900))
  scr.rotation.x = -1.1
  scr.scale.setScalar(0.72)
  g.add(scr)
  const screens = [0, 1, 2, 3].map(screenTex)
  const scrMat = std('#000000', 0.3, 0, { map: screens[0], emissive: new THREE.Color('#ffffff'), emissiveMap: screens[0], emissiveIntensity: 0.9 })
  add(scr, rbox(560 * k, 200 * k, 14 * k, 8 * k), rack, [0, 100 * k, -8 * k])
  add(scr, new THREE.PlaneGeometry(530 * k, 182 * k), scrMat, [0, 100 * k, 0.5 * k]).userData.noEdges = true
  const codeLine = [0, 1, 2].map((i) => pin(scr, [-120 * k, (100 + 91 - 31 - (72 + i * 50) * (182 / 220)) * k, 2 * k]))
  let shownLines = 0
  const setLines = (n) => {
    if (n === shownLines) return
    shownLines = n
    scrMat.map = scrMat.emissiveMap = screens[n]
    scrMat.needsUpdate = true
  }

  // (3) the FPGA prototyping board
  const board = new THREE.Group()
  board.position.set(...Q(300, 1115))
  g.add(board)
  const bw = 300 * k
  const bd = 150 * k
  add(board, rbox(bw, 10 * k, bd, 3 * k), std('#1f5a3c', 0.5, 0.1), [0, 9 * k, 0])
  add(board, new THREE.PlaneGeometry(bw * 0.98, bd * 0.96).rotateX(-Math.PI / 2), std('#ffffff', 0.45, 0.15, { map: pcbTex() }), [0, 14.2 * k, 0]).userData.noEdges = true
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) add(board, CYL(5 * k, 5 * k, 9 * k, 12), ss, [sx * (bw / 2 - 10 * k), 2 * k, sz * (bd / 2 - 10 * k)])
  const chipMat = std('#1c1b22', 0.35, 0.3, { emissive: new THREE.Color(GOLD), emissiveIntensity: 0 })
  add(board, rbox(92 * k, 10 * k, 92 * k, 3 * k), chipMat, [0, 19 * k, 0])
  add(board, card(70 * k, 18 * k, 0.5 * k, textTex(['FPGA'], { w: 200, h: 52, bg: '#1c1b22', fg: '#cfcbd8', font: '600 30px "IBM Plex Mono", monospace' })), [0, 24.4 * k, 0], [-Math.PI / 2, 0, 0]).userData.noEdges = true
  for (let i = 0; i < 9; i++) add(board, BOX(2.5 * k, 26 * k, 70 * k), std('#9aa0a8', 0.3, 1), [(-40 + i * 10) * k, 37 * k, -10 * k]).userData.noEdges = true
  add(board, rbox(92 * k, 4 * k, 72 * k, 2 * k), std('#9aa0a8', 0.3, 1), [0, 25 * k, -10 * k])
  for (let i = 0; i < 20; i++) add(board, BOX(3 * k, 14 * k, 3 * k), std(GOLD, 0.3, 1), [(-95 + i * 10) * k, 20 * k, (bd / 2 - 14 * k)]).userData.noEdges = true
  add(board, rbox(200 * k, 9 * k, 9 * k, 1 * k), std('#14131a', 0.6), [0, 16 * k, (bd / 2 - 14 * k)])
  for (let i = 0; i < 6; i++) add(board, CYL(5 * k, 5 * k, 12 * k, 14), std('#26324a', 0.4, 0.3), [(70 + (i % 3) * 14) * k, 20 * k, (-40 + Math.floor(i / 3) * 16) * k])
  add(board, rbox(26 * k, 14 * k, 30 * k, 2 * k), ss, [(-bw / 2 + 14 * k), 21 * k, -30 * k])
  const leds = [0, 1, 2, 3].map((i) => add(board, SPH(5 * k, 12), glow(i === 3 ? '#6fd08e' : CORAL), [(-110 + i * 16) * k, 18 * k, -55 * k]))
  const chipPin = pin(board, [0, 30 * k, 0])

  // (4) the reactor, cut open toward the reader like a section drawing, with its gas lines and valves
  const re = new THREE.Group()
  re.position.set(...Q(840, 1105))
  g.add(re)
  const R = 104 * k
  const RH = 92 * k
  const base = 14 * k
  const body = std('#e3e6ea', 0.32, 0.55, { side: THREE.DoubleSide })
  const inner = std('#c9cdd3', 0.4, 0.5, { side: THREE.DoubleSide })
  const trim = std('#d7dbe0', 0.26, 0.7)
  const cut = [Math.PI / 3, (Math.PI * 4) / 3]
  // the section faces, hatched the way the drawing would cut them
  const hatch = canvasTex(64, 256, (x, w, h) => {
    x.fillStyle = '#eef0f2'
    x.fillRect(0, 0, w, h)
    x.strokeStyle = '#9aa1ab'
    x.lineWidth = 2
    for (let i = -h; i < h; i += 12) {
      x.beginPath()
      x.moveTo(0, i)
      x.lineTo(w, i + w)
      x.stroke()
    }
  })
  const secMat = std('#ffffff', 0.7, 0, { map: hatch })
  const T = R * 0.1
  add(re, new THREE.CylinderGeometry(R, R, RH, 72, 1, true, ...cut), body, [0, base + RH / 2, 0])
  add(re, new THREE.CylinderGeometry(R - T, R - T, RH, 72, 1, true, ...cut), inner, [0, base + RH / 2, 0])
  for (const a of cut.map((c, i) => (i ? cut[0] + c : c))) {
    const f = add(re, new THREE.PlaneGeometry(T, RH), secMat, [Math.sin(a) * (R - T / 2), base + RH / 2, Math.cos(a) * (R - T / 2)], [0, a + Math.PI / 2, 0])
    f.material.side = THREE.DoubleSide
    f.userData.noEdges = true
  }
  // base plate, top flange and a flat lid, all cut on the same plane
  add(re, new THREE.CylinderGeometry(R * 1.14, R * 1.18, base, 72, 1, false, ...cut), trim, [0, base / 2, 0])
  add(re, new THREE.CylinderGeometry(R * 1.12, R * 1.12, 10 * k, 72, 1, false, ...cut), trim, [0, base + RH + 5 * k, 0])
  add(re, new THREE.CylinderGeometry(R * 1.12, R * 1.12, 8 * k, 72, 1, false, ...cut), body, [0, base + RH + 14 * k, 0])
  for (let i = 0; i < 14; i++) {
    const a = cut[0] + ((i + 0.5) / 14) * cut[1]
    for (const y of [base + 3 * k, base + RH + 20 * k]) add(re, CYL(3.6 * k, 3.6 * k, 5 * k, 6), std('#aeb4bc', 0.3, 0.8), [Math.sin(a) * R * 1.06, y, Math.cos(a) * R * 1.06])
  }
  // the gas inlet on the lid and a quartz viewport on the side
  add(re, CYL(16 * k, 18 * k, 14 * k, 32), trim, [0, base + RH + 25 * k, 0])
  add(re, CYL(7 * k, 7 * k, 14 * k, 20), trim, [0, base + RH + 39 * k, 0])
  const port = Math.PI * 1.15
  add(re, CYL(20 * k, 20 * k, 14 * k, 32), trim, [Math.sin(port) * R, base + RH * 0.55, Math.cos(port) * R], [Math.PI / 2, port, 0])
  add(re, CYL(14 * k, 14 * k, 15 * k, 32), std('#bfe6f2', 0.05, 0, { transparent: true, opacity: 0.55, emissive: new THREE.Color('#ffb07a'), emissiveIntensity: 0.25 }), [Math.sin(port) * R, base + RH * 0.55, Math.cos(port) * R], [Math.PI / 2, port, 0]).userData.noEdges = true
  // inside: the showerhead, the heated chuck, the wafer and the film
  const showerY = base + RH - 8 * k
  add(re, new THREE.CylinderGeometry(R * 0.74, R * 0.74, 4 * k, 48, 1, false, ...cut), std('#d9dde2', 0.3, 0.6), [0, showerY, 0])
  const holes = []
  for (let r = 1; r <= 4; r++)
    for (let i = 0; i < r * 7; i++) {
      const a = (i / (r * 7)) * Math.PI * 2
      if (((a - cut[0]) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) > cut[1]) continue
      holes.push(at(CYL(1.6 * k, 1.6 * k, 1 * k, 6), Math.sin(a) * r * R * 0.17, showerY - 2.2 * k, Math.cos(a) * r * R * 0.17))
    }
  add(re, mergeGeometries(holes), std('#6d737c', 0.5, 0.3)).userData.noEdges = true
  const chuckY = base + 18 * k
  add(re, CYL(R * 0.3, R * 0.36, chuckY - base, 40), trim, [0, base + (chuckY - base) / 2, 0])
  add(re, CYL(R * 0.62, R * 0.62, 10 * k, 64), std('#d2d6db', 0.3, 0.7), [0, chuckY + 5 * k, 0])
  const heatMat = std('#ffb07a', 0.4, 0, { emissive: new THREE.Color('#ff7a3a'), emissiveIntensity: 0.6 })
  add(re, new THREE.TorusGeometry(R * 0.62, 1.6 * k, 8, 72), heatMat, [0, chuckY + 2 * k, 0], [Math.PI / 2, 0, 0]).userData.noEdges = true
  const waferY = chuckY + 10.8 * k
  add(re, CYL(R * 0.5, R * 0.5, 1.4 * k, 64), std('#8d92a8', 0.12, 0.85), [0, waferY, 0])
  const LAYERS = 10
  const film = Array.from({ length: LAYERS }, (_, i) => {
    const col = i % 2 ? '#7fb0e8' : '#f0a08f'
    const f = add(re, CYL(R * 0.49, R * 0.49, 1.1 * k, 64), std(col, 0.25, 0.1, { emissive: new THREE.Color(col), emissiveIntensity: 0.25, transparent: true, opacity: 0.85 }), [0, waferY + (1.2 + i * 1.15) * k, 0])
    f.userData.noEdges = true
    return f
  })
  const puffMat = [glow(CORAL, 1.1), glow('#5b8fe0', 1.1)]
  const puffs = Array.from({ length: 28 }, (_, i) => {
    const pm = decor(add(re, SPH(2.6 * k, 8), puffMat[0]))
    pm.userData.ang = (i * 2.399) % (Math.PI * 2)
    pm.userData.r = (0.15 + ((i * 37) % 10) / 13) * R * 0.6
    pm.userData.d = (i % 7) / 7
    return pm
  })
  // two precursor cylinders, each through a diaphragm valve into the lid
  const valveMat = [std(CORAL, 0.35, 0.1, { emissive: new THREE.Color(CORAL), emissiveIntensity: 0 }), std('#5b8fe0', 0.35, 0.1, { emissive: new THREE.Color('#5b8fe0'), emissiveIntensity: 0 })]
  const lineMat = std('#d5d9de', 0.25, 0.8)
  const lidTop = base + RH + 39 * k
  const lines = [[712, 1010, -1], [968, 1010, 1]]
  lines.forEach(([vx, vy, side], i) => {
    const inlet = new THREE.Vector3(re.position.x, lidTop, re.position.z)
    const valve = V(vx, vy, 95)
    const bottle = V(i ? 1052 : 585, i ? 1070 : 1080, 0)
    const top = 190 * k
    const pts = [new THREE.Vector3(bottle.x, top + 8 * k, bottle.z), new THREE.Vector3(bottle.x, top + 30 * k, bottle.z), valve, new THREE.Vector3(inlet.x + side * 20 * k, valve.y, inlet.z), new THREE.Vector3(inlet.x, lidTop + 20 * k, inlet.z), inlet]
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 80, 2.6 * k, 10, false), lineMat)
    // the valve: a steel body with the coloured pneumatic actuator on top
    add(g, CYL(9 * k, 9 * k, 22 * k, 24), trim, valve.toArray(), [0, 0, Math.PI / 2])
    add(g, CYL(8 * k, 9 * k, 10 * k, 24), trim, [valve.x, valve.y + 10 * k, valve.z])
    add(g, CYL(11 * k, 11 * k, 18 * k, 28), valveMat[i], [valve.x, valve.y + 24 * k, valve.z])
    add(g, CYL(11.4 * k, 11.4 * k, 2 * k, 28), trim, [valve.x, valve.y + 33 * k, valve.z])
    // the cylinder: painted body, coloured shoulder, steel valve and handwheel
    const paint = std('#eceae4', 0.45, 0.15)
    add(g, CYL(24 * k, 24 * k, top - 40 * k, 40), paint, [bottle.x, (top - 40 * k) / 2, bottle.z])
    add(g, new THREE.SphereGeometry(24 * k, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2), std(i ? '#5b8fe0' : CORAL, 0.4, 0.1), [bottle.x, top - 40 * k, bottle.z], [0, 0, 0], [1, 0.9, 1])
    add(g, CYL(24.4 * k, 24.4 * k, 10 * k, 40), std(i ? '#5b8fe0' : CORAL, 0.4, 0.1), [bottle.x, top - 45 * k, bottle.z])
    add(g, CYL(6 * k, 7 * k, 22 * k, 16), trim, [bottle.x, top - 8 * k, bottle.z])
    add(g, new THREE.TorusGeometry(9 * k, 1.8 * k, 8, 24), std('#3a3844', 0.5, 0.3), [bottle.x, top + 4 * k, bottle.z], [Math.PI / 2, 0, 0])
    add(g, card(40 * k, 14 * k, 1 * k, textTex([i ? 'PRECURSOR B' : 'PRECURSOR A'], { w: 300, h: 100, bg: '#fbf9f4', fg: '#1e1b2e', font: '600 38px "IBM Plex Mono", monospace' })), [bottle.x, 70 * k, bottle.z + 24.6 * k]).userData.noEdges = true
  })
  // the signal cable from the board to the valves, with pulses on it
  const cablePts = [V(450, 1115, 12), V(580, 1110, 30), V(670, 1060, 70), V(712, 1010, 95)]
  const cable = new THREE.CatmullRomCurve3(cablePts)
  add(g, new THREE.TubeGeometry(cable, 48, 3.2 * k, 8, false), std('#26242e', 0.6, 0.1))
  const pulses = [0, 1, 2].map(() => decor(add(g, SPH(6 * k, 12), glow(GOLD, 2))))

  // travellers between the steps
  const glyph = (kind) =>
    tokenTex((x, w, h) => {
      inkPath(x, () => {
        x.moveTo(14, h / 2); x.lineTo(56, h / 2); x.moveTo(104, h / 2); x.lineTo(146, h / 2)
        if (kind === 'coil') { x.moveTo(70, 24); x.quadraticCurveTo(52, h / 2, 70, h - 24); x.moveTo(90, 24); x.quadraticCurveTo(108, h / 2, 90, h - 24) }
        else { x.moveTo(62, 22); x.lineTo(62, h - 22); x.moveTo(98, 22); x.lineTo(98, h - 22) }
        if (kind === 'nc') { x.moveTo(60, h - 20); x.lineTo(100, 20) }
      }, 5)
    })
  const glyphs = [['no', 246, 190], ['nc', 456, 190], ['coil', 818, 440]].map(([kind, x, y]) => ({ m: token(g, glyph(kind), 64 * k, 38 * k), from: V(x, y, 70) }))
  const bits = token(g, tokenTex((x, w, h) => penText(x, '0110 1001', w / 2, h / 2, 28, { colour: '#1e1b2e' }), { w: 200, bg: '#f6dd9c', border: '#9a6c14' }), 90 * k, 40 * k)

  const v = new THREE.Vector3()
  const w = new THREE.Vector3()
  const local = (o, out) => g.worldToLocal(o.getWorldPosition(out))
  return {
    group: g,
    anchors: { rung: coils[1], conv: pin(conv, [-40 * k, 60 * k, 34 * k]), board: chipPin, film: film[4] },
    update(t, rise, paper) {
      const kk = 1 - paper
      const live = kk > 0.3
      const T = 18
      const c = t % T
      const step = c < 3 ? 0 : c < 8 ? 1 : c < 11 ? 2 : 3

      // (1) power runs the rungs; the seal-in keeps PUMP on
      rungMat[0].emissiveIntensity = (c < 0.8 ? S(c, 0, 0.8) : 1) * 1.1 * kk
      coilMat[0].emissiveIntensity = (c < 0.8 ? 0 : 1) * kk
      const ph = step === 3 ? ((c - 11) / 1.6) % 1 : 0
      const sub = Math.floor(ph * 4)
      const valveA = step === 3 ? sub === 0 : c > 1.5 && c < 2.6
      rungMat[1].emissiveIntensity = (valveA ? 1.4 : 0.06) * kk
      coilMat[1].emissiveIntensity = (valveA ? 1.2 : 0.02) * kk

      // (2) symbols into the converter; its screen types the Verilog
      local(hopper, v)
      glyphs.forEach((gl, i) => {
        const f = THREE.MathUtils.clamp((c - 3 - i * 0.45) / 1.4, 0, 1)
        gl.m.visible = live && step === 1 && f > 0 && f < 1
        if (gl.m.visible) {
          arcTo(gl.m.position, gl.from, v, f, 0.18 * fw)
          gl.m.rotation.set(-0.5, f * Math.PI * 2, 0)
          gl.m.scale.setScalar(1 - 0.5 * S(f, 0.8, 1))
        }
      })
      convLeds.forEach((l, i) => (l.material.emissiveIntensity = (step === 1 ? (Math.sin(t * 8 + i * 2) > 0 ? 1.8 : 0.1) : 0.3) * kk))
      setLines(step === 0 ? (c < 0.2 ? 0 : 3) : step === 1 ? Math.min(3, Math.floor((c - 5) / 0.9) + 1 > 0 ? Math.floor((c - 5) / 0.9) + 1 : 0) : 3)

      // (3) the bitstream goes down onto the chip
      local(codeLine[0], v)
      w.set(...Q(300, 1115, 46))
      const fb = THREE.MathUtils.clamp((c - 8.2) / 1.6, 0, 1)
      bits.visible = live && step === 2 && fb > 0 && fb < 1
      if (bits.visible) {
        arcTo(bits.position, v, w, fb, 0.2 * fw)
        bits.rotation.set(-1.2 * fb, fb * Math.PI, 0)
      }
      chipMat.emissiveIntensity = (step === 2 ? S(c, 9.6, 10.2) * (0.5 + 0.3 * Math.sin(t * 6)) : step === 3 ? 0.3 : 0) * kk
      leds.forEach((l, i) => (l.material.emissiveIntensity = (step === 3 ? (i === sub ? 2.2 : 0.05) : step === 2 && c > 9.8 ? (Math.sin(t * 10 + i) > 0 ? 1.6 : 0.1) : 0.05) * kk))

      // (4) the board runs the reactor: A, purge, B, purge; a layer each cycle
      pulses.forEach((m, i) => {
        const f = (ph * 4 + i / 3) % 1
        m.position.copy(cable.getPointAt(f))
        m.visible = live && step === 3 && (sub === 0 || sub === 2)
      })
      valveMat.forEach((m, i) => (m.emissiveIntensity = (step === 3 && sub === i * 2 ? 2 : 0.05) * kk))
      heatMat.emissiveIntensity = (0.5 + 0.15 * Math.sin(t * 2)) * kk
      const which = sub === 2 ? 1 : 0
      const active = step === 3 && (sub === 0 || sub === 2)
      const l = (ph * 4) % 1
      puffs.forEach((m) => {
        const f = (l * 1.3 - m.userData.d * 0.3)
        m.visible = live && active && f > 0 && f < 1
        if (!m.visible) return
        m.material = puffMat[which]
        const y = showerY - 3 * k - f * (showerY - 3 * k - waferY - 12 * k)
        m.position.set(Math.sin(m.userData.ang + f) * m.userData.r, y, Math.cos(m.userData.ang + f) * m.userData.r)
      })
      const layers = step === 3 ? Math.min(LAYERS, Math.floor((c - 11) / 1.6) + 1) : 0
      film.forEach((f, i) => (f.visible = live && i < layers))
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
  const alu = std('#e4e7eb', 0.38, 0.62)
  const T = 52
  const CUTS = [[176.6, 110.2, 11], [348.7, 110.2, 11], [348.7, 282.6, 11], [176.6, 282.6, 11], [263, 196, 76]]
  const rect = [116, 49, 410, 344]
  const plate = new THREE.Group()
  g.add(plate)
  // one plate per stage of the cutting, so each hole appears as the drill leaves it
  const stages = [0, 1, 2, 3, 4, 5].map((n) => add(plate, slab(XZ, ...rect, T * k, { holes: CUTS.slice(0, n).map(([x, y, r]) => [x, y, r * k]) }), [alu, alu]))
  const sinkMat = std('#8d939b', 0.25, 1, { side: THREE.DoubleSide })
  const sinks = CUTS.map(([x, y, r], i) => {
    const big = i === 4
    const geo = new THREE.CylinderGeometry(r * k * (big ? 1.08 : 1.7), r * k, (big ? 5 : 8) * k, 48, 1, true)
    return add(plate, geo, sinkMat, Q(x, y, T - (big ? 2.5 : 4)))
  })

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
  const head = new THREE.Group()
  drill.add(head)
  add(head, CYL(36 * k, 36 * k, 90 * k, 40), std('#d9dde2', 0.3, 0.9))
  add(head, CYL(38 * k, 38 * k, 14 * k, 40), std(CORAL, 0.45, 0.1), [0, 18 * k, 0])
  add(head, CYL(26 * k, 30 * k, 16 * k, 40), std('#3a3f47', 0.4, 0.8), [0, -50 * k, 0])
  add(head, rbox(60 * k, 40 * k, 50 * k, 6 * k), std('#3a3f47', 0.4, 0.6), [0, 30 * k, -48 * k])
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
  const hingeR = new THREE.Group()
  const [rx, , rz] = Q(263, 572)
  hingeR.position.set(rx, 0, rz)
  g.add(hingeR)
  const cardR = slab(XZ, 30, 505, 496, 572, 3 * k)
  cardR.translate(-rx, 0, -rz)
  add(hingeR, cardR, [cap, std('#f4f1ea', 0.7)])

  // the stepper: a NEMA 23 frame (57 mm square, 47.14 mm hole pitch) at the drawing's
  // scale, built the way the real one is, so it can come apart into its parts
  const B = 208
  const L = 200
  const motor = new THREE.Group()
  g.add(motor)
  const chamfered = (side, ch, h) => {
    const sh = new THREE.Shape()
    const hs = side / 2
    sh.moveTo(-hs + ch, -hs); sh.lineTo(hs - ch, -hs); sh.lineTo(hs, -hs + ch); sh.lineTo(hs, hs - ch)
    sh.lineTo(hs - ch, hs); sh.lineTo(-hs + ch, hs); sh.lineTo(-hs, hs - ch); sh.lineTo(-hs, -hs + ch); sh.closePath()
    const geo = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: true, bevelThickness: 1.2 * k, bevelSize: 1.2 * k, bevelSegments: 2 })
    geo.rotateX(-Math.PI / 2)
    return geo
  }
  const capMat = std('#c9ced4', 0.28, 1)
  const bodyMat = std('#1f1d26', 0.38, 0.55)
  const parts = []
  const part = (y0, lift) => {
    const p = new THREE.Group()
    p.userData.y0 = y0 * k
    p.userData.lift = lift * k
    motor.add(p)
    parts.push(p)
    return p
  }
  // front flange: boss and shaft
  const front = part(0, 0)
  add(front, chamfered(B * k, 18 * k, 22 * k), capMat)
  add(front, CYL(69 * k, 69 * k, 6 * k, 48), capMat, [0, -3 * k, 0])
  const shaftGeo = new THREE.CylinderGeometry(11.6 * k, 11.6 * k, 76 * k, 32, 1, false)
  const shaft = add(front, shaftGeo, std('#eef0f2', 0.12, 1), [0, -18 * k, 0])
  add(front, BOX(4 * k, 50 * k, 23 * k), std('#d7dbe0', 0.2, 1), [10.5 * k, -30 * k, 0])
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) add(front, CYL(8 * k, 8 * k, 2 * k, 20), bodyMat, [sx * 86 * k, 22.5 * k, sz * 86 * k])
  // the stator: laminations, a stack of thin plates
  const stator = part(24, 55)
  for (let i = 0; i < 12; i++) add(stator, chamfered(B * k * 0.985, 22 * k, 11.4 * k), bodyMat, [0, i * 12.6 * k, 0])
  const label = decor(add(stator, card(130 * k, 34 * k, 2 * k, textTex(['NEMA 23'], { w: 300, h: 80, bg: '#e4b84f', font: '600 36px "IBM Plex Mono", monospace' })), [0, 76 * k, (B / 2 + 1) * k]))
  // the rear cap, its four long screws and the cable
  const rear = part(L - 22, 105)
  add(rear, chamfered(B * k, 18 * k, 22 * k), capMat)
  const screwMat = std('#2b2a30', 0.35, 0.9)
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    add(rear, CYL(9 * k, 9 * k, 10 * k, 24), screwMat, [sx * 86 * k, 28 * k, sz * 86 * k])
    add(rear, new THREE.CylinderGeometry(4 * k, 4 * k, 3 * k, 6), std('#111015', 0.5, 0.5), [sx * 86 * k, 33.6 * k, sz * 86 * k])
  }
  add(rear, rbox(70 * k, 30 * k, 26 * k, 4 * k), std('#f2efe8', 0.6, 0), [0, 11 * k, (B / 2 + 12) * k])
  const wireCols = ['#c8352a', '#2a5bc8', '#2e9a4a', '#18171c']
  wireCols.forEach((col, i) => {
    const x = (i - 1.5) * 14 * k
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, 11 * k, (B / 2 + 24) * k),
      new THREE.Vector3(x * 1.4, 4 * k, (B / 2 + 70) * k),
      new THREE.Vector3(x * 2.2, -60 * k, (B / 2 + 120) * k),
      new THREE.Vector3(x * 3, -(L - 30) * k, (B / 2 + 150) * k),
    ])
    add(rear, new THREE.TubeGeometry(curve, 40, 4.5 * k, 8, false), std(col, 0.45, 0))
  })
  const axisMat = glow(CORAL, 0.9)
  const axis = decor(add(g, dashes(Q(263, 196, 0), Q(263, 196, 560), 1.8 * k, 14 * k, 10 * k), axisMat))

  // frame the drawing's top band, where the views are
  const sheet = add(g, BOX(fw * 0.94, 0.001, fh * 0.94), std('#ffffff'), [0, 0, 0])
  sheet.visible = false
  sheet.userData.noEdges = true

  // CADME-1k's twelve modalities, grouped as in its Table I, standing as cards in the drawing's empty quarter
  const GROUPS = [
    ['Geometry & Documentation', '#4f78ad', ['3D Geometry', 'Eng. Drawing', 'Param. Script']],
    ['Design Process', '#3b8660', ['Feature Tree', 'Param. Values', 'Unitless Params', 'Const. Graph']],
    ['Assembly', '#b98a2c', ['Mate Graph', 'BOM', 'Exploded View']],
    ['Semantic', '#7a63a6', ['Part Seg.', 'Nat. Language']],
  ]
  const ink = '#1e1b2e'
  const icon = (x, name, col) => {
    x.strokeStyle = ink
    x.fillStyle = ink
    x.lineWidth = 3
    x.lineJoin = x.lineCap = 'round'
    const cx = 128
    const cy = 92
    const L = (pts) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke() }
    const O = (a, b, r, fill) => { x.beginPath(); x.arc(a, b, r, 0, Math.PI * 2); fill ? x.fill() : x.stroke() }
    if (name === '3D Geometry') {
      L([[cx - 30, cy - 10], [cx, cy - 26], [cx + 30, cy - 10], [cx, cy + 6], [cx - 30, cy - 10], [cx - 30, cy + 22], [cx, cy + 38], [cx + 30, cy + 22], [cx + 30, cy - 10]])
      L([[cx, cy + 6], [cx, cy + 38]]); L([[cx - 30, cy + 6], [cx, cy + 22], [cx + 30, cy + 6]])
    } else if (name === 'Eng. Drawing') {
      x.strokeRect(cx - 44, cy - 28, 88, 62); x.strokeRect(cx - 36, cy - 20, 30, 26); x.strokeRect(cx + 4, cy - 12, 32, 10); x.strokeRect(cx - 36, cy + 14, 30, 10); O(cx - 21, cy - 7, 7)
    } else if (name === 'Param. Script') {
      x.font = '700 30px "IBM Plex Mono", monospace'; x.textAlign = 'center'; x.fillText('.py', cx, cy + 4)
      L([[cx - 40, cy + 20], [cx + 30, cy + 20]]); L([[cx - 40, cy + 32], [cx + 10, cy + 32]])
    } else if (name === 'Feature Tree') {
      O(cx, cy - 24, 7, true); O(cx - 26, cy + 6, 7, true); O(cx + 26, cy + 6, 7, true); O(cx + 26, cy + 34, 7, true)
      L([[cx, cy - 24], [cx - 26, cy + 6]]); L([[cx, cy - 24], [cx + 26, cy + 6]]); L([[cx + 26, cy + 6], [cx + 26, cy + 34]])
    } else if (name === 'Param. Values') {
      L([[cx - 40, cy + 10], [cx + 40, cy + 10]]); L([[cx - 40, cy], [cx - 40, cy + 20]]); L([[cx + 40, cy], [cx + 40, cy + 20]])
      L([[cx - 32, cy + 4], [cx - 40, cy + 10], [cx - 32, cy + 16]]); L([[cx + 32, cy + 4], [cx + 40, cy + 10], [cx + 32, cy + 16]])
      x.font = 'italic 600 26px Newsreader, serif'; x.textAlign = 'center'; x.fillText('L, r, θ', cx, cy - 12)
    } else if (name === 'Unitless Params') {
      x.font = 'italic 600 30px Newsreader, serif'; x.textAlign = 'center'; x.fillText('L', cx, cy - 8); x.fillText('D', cx, cy + 34); L([[cx - 26, cy + 4], [cx + 26, cy + 4]])
    } else if (name === 'Const. Graph') {
      const P = [[cx - 34, cy - 20], [cx + 30, cy - 24], [cx + 36, cy + 26], [cx - 28, cy + 30], [cx, cy + 2]]
      ;[[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [2, 4]].forEach(([a, b]) => L([P[a], P[b]]))
      P.forEach(([a, b]) => O(a, b, 6, true))
    } else if (name === 'Mate Graph') {
      x.strokeRect(cx - 46, cy - 12, 30, 30); x.strokeRect(cx + 16, cy - 12, 30, 30); L([[cx - 16, cy + 3], [cx + 16, cy + 3]]); O(cx, cy + 3, 7)
    } else if (name === 'BOM') {
      x.strokeRect(cx - 40, cy - 26, 80, 60); for (const yy of [-10, 6, 20]) L([[cx - 40, cy + yy], [cx + 40, cy + yy]]); L([[cx - 16, cy - 26], [cx - 16, cy + 34]])
    } else if (name === 'Exploded View') {
      for (const [yy, w] of [[-26, 50], [0, 60], [26, 50]]) x.strokeRect(cx - w / 2, cy + yy - 6, w, 12)
      L([[cx + 44, cy - 30], [cx + 44, cy + 30]]); L([[cx + 38, cy - 24], [cx + 44, cy - 30], [cx + 50, cy - 24]]); L([[cx + 38, cy + 24], [cx + 44, cy + 30], [cx + 50, cy + 24]])
    } else if (name === 'Part Seg.') {
      x.fillStyle = '#e8604c'; x.fillRect(cx - 40, cy - 24, 38, 54); x.fillStyle = '#5b8fe0'; x.fillRect(cx - 2, cy - 24, 42, 26); x.fillStyle = '#e4b84f'; x.fillRect(cx - 2, cy + 2, 42, 28)
      x.strokeRect(cx - 40, cy - 24, 80, 54)
    } else if (name === 'Nat. Language') {
      x.beginPath(); x.moveTo(cx - 44, cy - 28); x.lineTo(cx + 44, cy - 28); x.lineTo(cx + 44, cy + 18); x.lineTo(cx - 10, cy + 18); x.lineTo(cx - 26, cy + 34); x.lineTo(cx - 24, cy + 18); x.lineTo(cx - 44, cy + 18); x.closePath(); x.stroke()
      L([[cx - 32, cy - 14], [cx + 32, cy - 14]]); L([[cx - 32, cy + 2], [cx + 16, cy + 2]])
    }
  }
  const modTex = (group, col, name) =>
    canvasTex(256, 180, (x, w, h) => {
      x.fillStyle = '#fbf9f4'
      x.fillRect(0, 0, w, h)
      x.fillStyle = col
      x.fillRect(0, 0, w, 30)
      x.fillStyle = '#ffffff'
      x.font = '600 15px "IBM Plex Mono", monospace'
      x.textAlign = 'center'
      x.fillText(group.toUpperCase(), w / 2, 21)
      icon(x, name, col)
      x.fillStyle = ink
      x.textAlign = 'center'
      x.font = '600 24px Inter, sans-serif'
      x.fillText(name, w / 2, h - 16)
      x.strokeStyle = col
      x.lineWidth = 6
      x.strokeRect(3, 3, w - 6, h - 6)
    })
  const MODS = []
  const groupPins = []
  const CW = 100
  const CH = 70
  const tiles = new THREE.Group()
  g.add(tiles)
  GROUPS.forEach(([gname, col, names], r) => {
    names.forEach((name, i) => {
      const tex = modTex(gname, col, name)
      const face = std('#ffffff', 0.55, 0, { map: tex, emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0 })
      const edge = std(col, 0.5, 0.1)
      const holder = new THREE.Group()
      holder.position.set(...Q(588 + i * 114, 402 + r * 100))
      tiles.add(holder)
      const m = add(holder, BOX(CW * k, CH * k, 3 * k), [edge, edge, edge, edge, face, edge], [0, (CH / 2 + 1) * k, 0])
      m.userData.noEdges = true
      holder.rotation.x = -1.36
      MODS.push({ name, holder, face, col })
      if (i === 0) groupPins.push(pin(holder, [-CW / 2 * k, (CH + 4) * k, 0]))
    })
  })
  // a beam from the lit card to the part
  const beamMats = MODS.map((md) => glow(md.col, 1.2))
  const beams = MODS.map((md, i) => {
    const p = md.holder.position
    const b = decor(add(g, dashes([p.x, p.y + (26 + CH * 0.8) * k, p.z - CH * 0.55 * k], Q(380, 250, T + 30), 1.6 * k, 10 * k, 7 * k), beamMats[i]))
    b.visible = false
    return b
  })
  // the detail panel: what the lit modality holds for this part
  const panelTex = (draw) =>
    canvasTex(512, 320, (x, w, h) => {
      x.fillStyle = '#fbf9f4'
      x.fillRect(0, 0, w, h)
      x.lineJoin = x.lineCap = 'round'
      draw(x, w, h)
    })
  const hdr = (x, t, col) => {
    x.fillStyle = col
    x.fillRect(0, 0, 512, 40)
    x.fillStyle = '#fff'
    x.font = '600 20px "IBM Plex Mono", monospace'
    x.textAlign = 'left'
    x.fillText(t, 18, 27)
    x.textAlign = 'left'
  }
  const mono = (x, lines, y0, col = ink, size = 20) => {
    x.font = `500 ${size}px "IBM Plex Mono", monospace`
    lines.forEach((l, i) => {
      x.fillStyle = Array.isArray(l) ? l[1] : col
      x.fillText(Array.isArray(l) ? l[0] : l, 24, y0 + i * (size + 12))
    })
  }
  const drawPlate = (x, ox, oy, s) => {
    x.strokeStyle = ink
    x.lineWidth = 3
    x.strokeRect(ox, oy, s, s)
    for (const [u, v] of [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]]) { x.beginPath(); x.arc(ox + u * s, oy + v * s, s * 0.04, 0, Math.PI * 2); x.stroke() }
    x.beginPath(); x.arc(ox + s / 2, oy + s / 2, s * 0.24, 0, Math.PI * 2); x.stroke()
  }
  const PANELS = {
    'Param. Script': panelTex((x) => {
      hdr(x, 'MotorBase_NEMA23.py · rebuilds the tree', '#4f78ad')
      mono(x, [['sk   = sketch(plane="top")', ink], ['body = extrude(sk, thickness)', ink], ['for c in corner_holes:', ink], ['    body = hole(body, c)', ink], ['body = bore(body, centre)', ink], ['# run it again: same part', '#3b8660']], 82)
    }),
    'Feature Tree': panelTex((x) => {
      hdr(x, 'feature tree · ordered operations', '#3b8660')
      const rows = [['Sketch', 0], ['Extrude', 1], ['Hole × 4', 2], ['Bore', 2]]
      x.font = '600 24px "IBM Plex Mono", monospace'
      rows.forEach(([t, d], i) => {
        const X = 40 + d * 60
        const Y = 92 + i * 56
        x.fillStyle = '#3b8660'
        x.beginPath(); x.arc(X, Y - 8, 9, 0, Math.PI * 2); x.fill()
        x.fillStyle = ink
        x.fillText(t, X + 22, Y)
        if (i) { x.strokeStyle = '#3b8660'; x.lineWidth = 3; x.beginPath(); x.moveTo(40 + Math.min(d, 1) * 60, Y - 64 + (d > 1 && i > 2 ? -56 : 0)); x.lineTo(40 + Math.min(d, 1) * 60, Y - 8); x.lineTo(X - 9, Y - 8); x.stroke() }
      })
    }),
    'Param. Values': panelTex((x) => {
      hdr(x, 'parameters · the values that size it', '#3b8660')
      drawPlate(x, 40, 70, 210)
      x.font = '500 22px "IBM Plex Mono", monospace'
      ;['width', 'depth', 'thickness', 'hole radius', 'bore radius'].forEach((t, i) => { x.fillStyle = ink; x.fillText(t, 290, 100 + i * 40) })
      x.font = '500 16px "IBM Plex Mono", monospace'; x.fillStyle = '#3b8660'; x.fillText('change one, the tree rebuilds', 24, 306)
    }),
    'Unitless Params': panelTex((x) => {
      hdr(x, 'unitless · each length over the diagonal', '#3b8660')
      drawPlate(x, 40, 70, 210)
      x.strokeStyle = '#3b8660'; x.lineWidth = 3; x.setLineDash([10, 8]); x.beginPath(); x.moveTo(40, 280); x.lineTo(250, 70); x.stroke(); x.setLineDash([])
      x.font = 'italic 600 30px Newsreader, serif'; x.fillStyle = '#3b8660'; x.fillText('D', 150, 168)
      x.font = '500 22px "IBM Plex Mono", monospace'
      ;['width / D', 'depth / D', 'thickness / D', 'radius / D'].forEach((t, i) => { x.fillStyle = ink; x.fillText(t, 290, 110 + i * 44) })
    }),
    'Const. Graph': panelTex((x) => {
      hdr(x, 'sketch constraints · relations, not sizes', '#3b8660')
      drawPlate(x, 40, 70, 210)
      x.font = '700 26px Inter, sans-serif'; x.fillStyle = '#3b8660'
      x.fillText('⊥', 30, 70); x.fillText('∥', 140, 64); x.fillText('◎', 134, 186)
      x.font = '500 21px "IBM Plex Mono", monospace'; x.fillStyle = ink
      ;['coincident', 'concentric', 'parallel', 'perpendicular', 'tangent', 'distance · angle'].forEach((t, i) => x.fillText(t, 290, 92 + i * 36))
    }),
    'Mate Graph': panelTex((x) => {
      hdr(x, 'assembly graph · parts joined by mates', '#b98a2c')
      x.strokeStyle = ink; x.lineWidth = 3
      x.strokeRect(40, 120, 170, 80); x.strokeRect(300, 120, 170, 80)
      x.strokeStyle = '#b98a2c'; x.lineWidth = 5; x.beginPath(); x.moveTo(210, 160); x.lineTo(300, 160); x.stroke()
      x.fillStyle = '#b98a2c'; x.beginPath(); x.arc(255, 160, 10, 0, Math.PI * 2); x.fill()
      x.fillStyle = ink; x.font = '600 20px "IBM Plex Mono", monospace'; x.textAlign = 'center'
      x.fillText('MotorBase', 125, 156); x.fillText('plate', 125, 182); x.fillText('NEMA 23', 385, 156); x.fillText('stepper', 385, 182)
      x.fillStyle = '#b98a2c'; x.fillText('mate', 255, 132)
      x.fillStyle = ink; x.font = '500 18px "IBM Plex Mono", monospace'; x.fillText('one of 14 mate kinds in the schema', 256, 264)
    }),
    BOM: panelTex((x) => {
      hdr(x, 'bill of materials', '#b98a2c')
      x.strokeStyle = ink; x.lineWidth = 2
      for (const y of [70, 118, 166, 214]) { x.beginPath(); x.moveTo(30, y); x.lineTo(482, y); x.stroke() }
      x.beginPath(); x.moveTo(400, 70); x.lineTo(400, 214); x.stroke()
      x.font = '600 21px "IBM Plex Mono", monospace'; x.fillStyle = '#b98a2c'; x.fillText('PART', 44, 102); x.fillText('QTY', 418, 102)
      x.fillStyle = ink; x.font = '500 21px "IBM Plex Mono", monospace'
      x.fillText('MotorBase plate', 44, 150); x.fillText('1', 418, 150); x.fillText('NEMA 23 stepper', 44, 198); x.fillText('1', 418, 198)
    }),
    'Nat. Language': panelTex((x) => {
      hdr(x, 'natural-language annotation', '#7a63a6')
      x.fillStyle = ink; x.font = 'italic 500 30px Newsreader, serif'
      ;['“A square base plate for a NEMA 23', 'stepper: a centre bore for the motor’s', 'boss and four corner holes for its', 'mounting screws.”'].forEach((l, i) => x.fillText(l, 30, 100 + i * 44))
      x.font = '500 16px "IBM Plex Mono", monospace'; x.fillStyle = '#7a63a6'; x.fillText('illustrative wording', 30, 296)
    }),
  }
  const panelFace = std('#ffffff', 0.55, 0, { emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.15 })
  const panelEdge = std('#efe8da', 0.6)
  const panel = add(g, BOX(300 * k, 188 * k, 4 * k), [panelEdge, panelEdge, panelEdge, panelEdge, panelFace, panelEdge], Q(760, 300, 150), [-0.3, 0, 0])
  panel.userData.noEdges = true
  panel.visible = false
  let panelOn = null
  // the part's own look for the modalities shown on it: a triangle mesh, and the part segmented by colour
  const wire = new THREE.LineSegments(new THREE.WireframeGeometry(stages[5].geometry), new THREE.LineBasicMaterial({ color: '#4f78ad', transparent: true, opacity: 0.85 }))
  plate.add(wire)
  wire.visible = false
  const ALU = new THREE.Color('#e4e7eb')
  const BODY = new THREE.Color('#1f1d26')
  const CAP = new THREE.Color('#c9ced4')
  const SEG = [new THREE.Color('#5b8fe0'), new THREE.Color('#e8604c'), new THREE.Color('#e4b84f')]
  const [cx, , cz] = Q(263, 196)
  const LOOP = 30
  const M0 = 8
  const SLOT = 1.8
  return {
    group: g,
    anchors: { part: pin(g, Q(263, 196, T + 260)), mods: pin(tiles, Q(760, 400, 30)) },
    update(t, rise, paper) {
      const kk = 1 - paper
      const tt = t % LOOP
      // which modality is lit, and how far into its slot
      const mi = tt >= M0 && tt < M0 + 12 * SLOT ? Math.floor((tt - M0) / SLOT) : -1
      const ms = mi < 0 ? 0 : (tt - M0 - mi * SLOT) / SLOT
      const on = (name) => mi >= 0 && MODS[mi].name === name
      const win = (name) => (on(name) ? S(ms, 0, 0.18) * (1 - S(ms, 0.85, 1)) : 0)

      // build the part: sketch, extrude, drill, mate the stepper
      const ex = S(tt, 0.6, 1.8) * (1 - S(tt, LOOP - 0.6, LOOP))
      plate.scale.y = Math.max(0.02, ex)
      plate.visible = ex > 0.01
      const skGlow = Math.max(1 - ex, win('Const. Graph'))
      sketchMat.emissiveIntensity = skGlow * 1.6 * kk
      sk.visible = (ex < 0.98 || on('Const. Graph')) && kk > 0.2
      sk.position.y = on('Const. Graph') ? (T + 2) * k : 0

      const d = (tt - 2.2) / 4
      const n = tt < 2.2 ? 0 : tt > 6.2 ? 5 : Math.min(5, Math.floor(d * 5))
      const cutting = tt >= 2.2 && tt <= 6.2 && kk > 0.2
      const local = (d * 5) % 1
      const done = tt > LOOP - 0.6 ? 0 : n + (cutting && local > 0.62 ? 1 : 0)
      stages.forEach((s, i) => (s.visible = i === Math.min(5, done)))
      sinks.forEach((s, i) => (s.visible = ex > 0.9 && i < done))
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
        chips.forEach((ch) => {
          const f = (local * 3 + ch.userData.v) % 1
          const a = ch.userData.a + n
          const rr = (r + 6 + f * 60 * ch.userData.v) * k
          ch.position.set(px + Math.cos(a) * rr, (T + 6 + Math.sin(f * Math.PI) * 50 * ch.userData.v) * k, pz + Math.sin(a) * rr)
          ch.rotation.set(t * 9 + a, t * 7, 0)
          ch.visible = plunge > 0.5
        })
      } else chips.forEach((ch) => (ch.visible = false))

      const mate = S(tt, 6.4, 7.8)
      const away = S(tt, LOOP - 2.2, LOOP - 1.4)
      motor.visible = tt > 6.3 && tt < LOOP - 1.3
      const apart = win('Exploded View')
      motor.position.set(cx, (T + 6 + (1 - mate) * 420 + apart * 25 + away * 420) * k, cz)
      motor.rotation.y = apart * 0.5
      parts.forEach((p) => (p.position.y = p.userData.y0 + p.userData.lift * apart))
      shaft.rotation.y = t * (mate > 0.99 && apart < 0.01 ? 6 : 0)
      axis.visible = kk > 0.2 && ((tt > 6.3 && tt < 7.9) || on('Mate Graph'))
      axisMat.emissiveIntensity = kk

      // the modalities shown on the part itself
      const up = win('Eng. Drawing')
      hinge.rotation.x = (up * Math.PI) / 2
      hingeR.rotation.x = (up * Math.PI) / 2
      rays.visible = up > 0.95 && kk > 0.2
      rayMat.emissiveIntensity = 1.2 * kk
      wire.visible = kk > 0.2 && on('3D Geometry')
      const seg = win('Part Seg.')
      alu.color.copy(ALU).lerp(SEG[0], seg)
      bodyMat.color.copy(BODY).lerp(SEG[1], seg)
      capMat.color.copy(CAP).lerp(SEG[2], seg)

      // the cards: the lit one rises and sends its beam to the part
      MODS.forEach((md, i) => {
        const lit = i === mi ? S(ms, 0, 0.15) * (1 - S(ms, 0.88, 1)) : 0
        md.holder.position.y = lit * 26 * k
        md.holder.rotation.x = -1.36 + lit * 0.86
        md.face.emissiveIntensity = (0.05 + lit * 0.5) * kk
        beams[i].visible = kk > 0.2 && lit > 0.3
        beamMats[i].emissiveIntensity = 1.2 * kk
      })
      // the panel, for the modalities that are records rather than looks
      const pt = mi >= 0 ? PANELS[MODS[mi].name] : null
      panel.visible = !!pt && kk > 0.2
      if (pt && pt !== panelOn) {
        panelOn = pt
        panelFace.map = panelFace.emissiveMap = pt
        panelFace.needsUpdate = true
      }
      const pop = pt ? S(ms, 0, 0.15) * (1 - S(ms, 0.88, 1)) : 0
      panel.scale.setScalar(Math.max(0.001, pop))
    },
  }
}

/* ------------------------------------------------------------------
 * TRACE Fig. 1 — the pipeline as a row of pop-ups standing on the
 * figure's own boxes, pen and wash like the knowledge-graph spread:
 * the government's building and the contractor's office with their
 * paper, two parser machines, the retrieval desk under a two-ring
 * gyroscope (keywords and embeddings), a pair of scales for each pass
 * of the check, and the reviewer's clipboard where the cited matrix
 * fills in Table IV's proportions and a person stamps it.
 * ------------------------------------------------------------------ */
const TRACE_STEPS = [
  ['1', 'Government documents are ground truth', 'PWS, TRD, CDRL and program background'],
  ['2', 'Parse into requirements and passages', 'REQ-001 … 024 · citation-ready passages'],
  ['3', 'Retrieve with keywords and embeddings', 'candidates fused; scores withheld'],
  ['4', 'Check both ways', 'forward per requirement · reverse per passage'],
  ['5', 'A person decides', 'a cited matrix and flags for the reviewer'],
]
const ART_W = 400
const ART_H = 300
const roundRect = (x, x0, y0, x1, y1, r) => {
  x.moveTo(x0 + r, y0)
  x.arcTo(x1, y0, x1, y1, r)
  x.arcTo(x1, y1, x0, y1, r)
  x.arcTo(x0, y1, x0, y0, r)
  x.arcTo(x0, y0, x1, y0, r)
  x.closePath()
}
const plaque = (x, label, tone) => {
  wash(x, tone, () => roundRect(x, 110, 6, 290, 46, 12))
  inkPath(x, () => roundRect(x, 110, 6, 290, 46, 12), 3)
  penText(x, label, 200, 27, 21, { weight: 700 })
}
function govArt() {
  return cutTex(ART_W, ART_H, (x) => {
    const outline = () => {
      x.moveTo(26, 290); x.lineTo(374, 290); x.lineTo(374, 252); x.lineTo(344, 252); x.lineTo(344, 138)
      x.lineTo(362, 138); x.lineTo(362, 116); x.lineTo(200, 44); x.lineTo(38, 116); x.lineTo(38, 138)
      x.lineTo(56, 138); x.lineTo(56, 252); x.lineTo(26, 252); x.closePath()
    }
    dieCut(x, outline)
    // flag on the roof
    inkPath(x, () => { x.moveTo(200, 46); x.lineTo(200, 8) }, 3)
    wash(x, CORAL, () => { x.moveTo(201, 9); x.lineTo(236, 16); x.lineTo(201, 24); x.closePath() })
    wash(x, '#e6dcc6', () => { x.rect(26, 252, 348, 38) })
    inkPath(x, () => { x.rect(26, 252, 348, 38); x.moveTo(40, 264); x.lineTo(360, 264); x.moveTo(52, 277); x.lineTo(348, 277) }, 3)
    wash(x, '#c9d6e8', () => x.rect(56, 138, 288, 114))
    wash(x, '#9fb6d1', () => { x.moveTo(38, 116); x.lineTo(200, 44); x.lineTo(362, 116); x.closePath() })
    wash(x, '#b8c9de', () => x.rect(38, 116, 324, 22))
    inkPath(x, () => {
      x.moveTo(38, 116); x.lineTo(200, 44); x.lineTo(362, 116); x.closePath()
      x.rect(38, 116, 324, 22)
      for (let i = 0; i < 6; i++) { const cx = 78 + i * 49; x.rect(cx - 9, 140, 18, 112) }
    }, 3)
    penText(x, 'GOVERNMENT', 200, 128, 17, { weight: 700 })
    inkPath(x, () => { x.arc(200, 92, 14, 0, Math.PI * 2) }, 2.5)
    wash(x, '#3d6fb6', () => x.rect(186, 196, 28, 56))
    inkPath(x, () => x.rect(186, 196, 28, 56), 2.5)
  })
}
function conArt() {
  return cutTex(ART_W, ART_H, (x) => {
    const outline = () => {
      x.moveTo(30, 290); x.lineTo(370, 290); x.lineTo(370, 160); x.lineTo(316, 160); x.lineTo(316, 30)
      x.lineTo(110, 30); x.lineTo(110, 160); x.lineTo(30, 160); x.closePath()
    }
    dieCut(x, outline)
    wash(x, '#f0cdb0', () => x.rect(110, 30, 206, 260))
    wash(x, '#e2b796', () => { x.rect(30, 160, 80, 130); x.rect(316, 160, 54, 130) })
    inkPath(x, () => {
      x.rect(110, 30, 206, 260); x.rect(30, 160, 80, 130); x.rect(316, 160, 54, 130)
      for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) x.rect(128 + c * 46, 70 + r * 34, 30, 20)
      for (let r = 0; r < 3; r++) { x.rect(46, 178 + r * 34, 46, 18); x.rect(328, 178 + r * 34, 30, 18) }
    }, 2.5)
    for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) if ((r * 4 + c) % 3 === 1) wash(x, '#f6dd9c', () => x.rect(129 + c * 46, 71 + r * 34, 28, 18))
    wash(x, '#fbf9f4', () => roundRect(x, 132, 38, 294, 62, 6))
    inkPath(x, () => roundRect(x, 132, 38, 294, 62, 6), 2.5)
    penText(x, 'CONTRACTOR', 213, 51, 18, { weight: 700, colour: '#a2412e' })
    wash(x, CORAL, () => x.rect(196, 248, 34, 42))
    inkPath(x, () => x.rect(196, 248, 34, 42), 2.5)
  })
}
function parserArt(tone, label, slip) {
  return cutTex(ART_W, ART_H, (x) => {
    const outline = () => {
      x.moveTo(120, 22); x.lineTo(280, 22); x.lineTo(252, 92); x.lineTo(336, 92); x.lineTo(336, 196)
      x.lineTo(390, 214); x.lineTo(390, 256); x.lineTo(336, 256); x.lineTo(336, 290); x.lineTo(64, 290)
      x.lineTo(64, 92); x.lineTo(148, 92); x.closePath()
    }
    dieCut(x, outline)
    wash(x, '#d9d3c4', () => { x.moveTo(120, 22); x.lineTo(280, 22); x.lineTo(252, 92); x.lineTo(148, 92); x.closePath() })
    wash(x, tone, () => roundRect(x, 64, 92, 336, 270, 18))
    wash(x, '#59566a', () => { x.rect(84, 270, 26, 20); x.rect(290, 270, 26, 20) })
    inkPath(x, () => {
      x.moveTo(120, 22); x.lineTo(280, 22); x.lineTo(252, 92); x.lineTo(148, 92); x.closePath()
      roundRect(x, 64, 92, 336, 270, 18)
      x.rect(84, 270, 26, 20); x.rect(290, 270, 26, 20)
    }, 3)
    // the out tray with slips
    wash(x, '#efe8da', () => { x.moveTo(320, 210); x.lineTo(390, 226); x.lineTo(390, 252); x.lineTo(320, 238); x.closePath() })
    inkPath(x, () => { x.moveTo(320, 210); x.lineTo(390, 226); x.lineTo(390, 252); x.lineTo(320, 238); x.closePath() }, 2.5)
    // gauge and gear
    wash(x, '#fbf9f4', () => x.arc(124, 160, 34, 0, Math.PI * 2))
    inkPath(x, () => { x.arc(124, 160, 34, 0, Math.PI * 2); x.moveTo(124, 160); x.lineTo(146, 140) }, 3)
    inkPath(x, () => {
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; x.moveTo(250 + Math.cos(a) * 26, 158 + Math.sin(a) * 26); x.lineTo(250 + Math.cos(a) * 38, 158 + Math.sin(a) * 38) }
      x.moveTo(276, 158); x.arc(250, 158, 26, 0, Math.PI * 2)
    }, 4)
    wash(x, '#fbf9f4', () => roundRect(x, 94, 214, 300, 250, 8))
    inkPath(x, () => roundRect(x, 94, 214, 300, 250, 8), 2.5)
    penText(x, label, 197, 233, 19, { weight: 700 })
    penText(x, slip, 200, 56, 18, { weight: 700, colour: '#59566a' })
  })
}
function hubArt() {
  return cutTex(ART_W, ART_H, (x) => {
    dieCut(x, () => roundRect(x, 30, 54, 370, 292, 24))
    wash(x, '#cfe3cc', () => roundRect(x, 30, 54, 370, 292, 24))
    inkPath(x, () => roundRect(x, 30, 54, 370, 292, 24), 3)
    // shelves of books
    const spines = ['#3d6fb6', CORAL, '#6fbf8e', GOLD, '#59566a', '#9fb6d1', '#e2b796']
    for (let r = 0; r < 3; r++) {
      let bx = 50
      let i = r * 3
      while (bx < 330) {
        const bw = 14 + ((i * 7) % 12)
        const bh = 46 + ((i * 13) % 14)
        const y1 = 128 + r * 66
        wash(x, spines[i % spines.length], () => x.rect(bx, y1 - bh, bw, bh))
        inkPath(x, () => x.rect(bx, y1 - bh, bw, bh), 1.8)
        bx += bw + 3
        i++
      }
      inkPath(x, () => { x.moveTo(42, 130 + r * 66); x.lineTo(358, 130 + r * 66) }, 4)
    }
    // the magnifier
    x.fillStyle = 'rgba(255,253,247,0.6)'
    x.beginPath(); x.arc(250, 170, 62, 0, Math.PI * 2); x.fill()
    inkPath(x, () => x.arc(250, 170, 62, 0, Math.PI * 2), 7)
    wash(x, '#7a3b2e', () => { x.moveTo(290, 214); x.lineTo(306, 200); x.lineTo(364, 262); x.lineTo(348, 276); x.closePath() })
    inkPath(x, () => { x.moveTo(290, 214); x.lineTo(306, 200); x.lineTo(364, 262); x.lineTo(348, 276); x.closePath() }, 3)
    plaque(x, 'RETRIEVE', '#a9cba3')
  })
}
function scalesArt(label, left, right, tilt) {
  return cutTex(ART_W, ART_H, (x) => {
    dieCut(x, () => roundRect(x, 20, 54, 380, 292, 24))
    wash(x, '#dcebd8', () => roundRect(x, 20, 54, 380, 292, 24))
    inkPath(x, () => roundRect(x, 20, 54, 380, 292, 24), 3)
    wash(x, '#59566a', () => { x.moveTo(150, 278); x.lineTo(250, 278); x.lineTo(224, 258); x.lineTo(176, 258); x.closePath() })
    inkPath(x, () => { x.moveTo(150, 278); x.lineTo(250, 278); x.lineTo(224, 258); x.lineTo(176, 258); x.closePath(); x.moveTo(200, 258); x.lineTo(200, 96) }, 4)
    const L = 130
    const c = Math.cos(tilt)
    const s = Math.sin(tilt)
    const ends = [[200 - L * c, 96 - L * s], [200 + L * c, 96 + L * s]]
    inkPath(x, () => { x.moveTo(...ends[0]); x.lineTo(...ends[1]) }, 5)
    wash(x, GOLD, () => x.arc(200, 96, 9, 0, Math.PI * 2))
    ends.forEach(([ex, ey], i) => {
      const py = ey + 84
      inkPath(x, () => { x.moveTo(ex, ey); x.lineTo(ex - 44, py); x.moveTo(ex, ey); x.lineTo(ex + 44, py) }, 2)
      wash(x, '#c9c4b4', () => { x.moveTo(ex - 52, py); x.quadraticCurveTo(ex, py + 34, ex + 52, py); x.closePath() })
      inkPath(x, () => { x.moveTo(ex - 52, py); x.quadraticCurveTo(ex, py + 34, ex + 52, py); x.closePath() }, 3)
      const [t, col] = i ? right : left
      wash(x, col, () => roundRect(x, ex - 38, py - 30, ex + 38, py - 2, 5))
      inkPath(x, () => roundRect(x, ex - 38, py - 30, ex + 38, py - 2, 5), 2)
      penText(x, t, ex, py - 15, 17, { weight: 700, colour: '#fff' })
    })
    plaque(x, label, '#a9cba3')
  })
}
function clipArt() {
  return cutTex(ART_W, ART_H, (x) => {
    dieCut(x, () => roundRect(x, 70, 24, 330, 292, 18))
    wash(x, '#b08a5a', () => roundRect(x, 70, 34, 330, 292, 18))
    inkPath(x, () => roundRect(x, 70, 34, 330, 292, 18), 3)
    wash(x, '#fbf9f4', () => x.rect(92, 62, 216, 214))
    inkPath(x, () => x.rect(92, 62, 216, 214), 2.5)
    wash(x, '#9c98a8', () => roundRect(x, 160, 22, 240, 60, 8))
    inkPath(x, () => roundRect(x, 160, 22, 240, 60, 8), 3)
    penText(x, 'CITED MATRIX', 200, 84, 17, { weight: 700 })
    const marks = ['#6fbf8e', GOLD, GOLD, '#b9b4c4', GOLD, '#d0533c', GOLD, '#6fbf8e']
    for (let r = 0; r < 7; r++) {
      inkPath(x, () => { x.moveTo(104, 112 + r * 23); x.lineTo(296, 112 + r * 23) }, 1.2)
      wash(x, marks[r], () => x.rect(108, 98 + r * 23, 12, 12))
      x.fillStyle = '#b9b4c4'
      x.fillRect(130, 102 + r * 23, 80 + ((r * 37) % 70), 5)
    }
  })
}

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
  const SH = 0.012
  const boxes = {
    gov: [0.024, 0.064, 0.206, 0.288, SH, 'blue'],
    parseG: [0.243, 0.064, 0.426, 0.288, SH, 'blue'],
    con: [0.022, 0.625, 0.206, 0.853, SH, 'orange'],
    parseC: [0.243, 0.625, 0.427, 0.853, SH, 'orange'],
    hub: [0.464, 0.346, 0.647, 0.567, SH, 'green'],
    fwd: [0.676, 0.064, 0.842, 0.288, SH, 'green'],
    rev: [0.677, 0.625, 0.842, 0.849, SH, 'green'],
    matrix: [0.863, 0.308, 0.981, 0.606, SH, 'gray'],
  }
  for (const [u0, v0, u1, v1, h, c] of Object.values(boxes)) add(g, slab(XZ, u0, v0, u1, v1, h * fw, { r: 0.008 * fw }), [cap, side[c]])
  const top = (id, du = 0.5, dv = 0.5, extra = 0) => {
    const [u0, v0, u1, v1, h] = boxes[id]
    return new THREE.Vector3(...Q(u0 + (u1 - u0) * du, v0 + (v1 - v0) * dv, h + extra))
  }
  const ink = dark()
  const A = 0.02
  for (const [a, b] of [
    [[0.206, 0.176], [0.243, 0.176]], [[0.206, 0.739], [0.243, 0.739]],
    [[0.426, 0.25], [0.5, 0.346]], [[0.427, 0.68], [0.5, 0.567]],
    [[0.61, 0.346], [0.69, 0.288]], [[0.61, 0.567], [0.69, 0.625]],
    [[0.842, 0.2], [0.895, 0.308]], [[0.842, 0.74], [0.895, 0.606]],
  ]) arrow3(g, Q(...a, A), Q(...b, A), 0.0025 * fw, ink)

  // the pop-ups, each standing at the back of its box so the box's words stay readable in front
  const pop = (tex, id, w, { lean = 0.18, dv = 0.12 } = {}) => {
    const p = popCard(tex, w * fw, w * fw * 0.75, { cw: ART_W, ch: ART_H, lean })
    p.group.position.copy(top(id, 0.5, dv))
    g.add(p.group)
    return p
  }
  const cards = {
    gov: pop(govArt(), 'gov', 0.17),
    parseG: pop(parserArt('#c7d3e3', 'PARSE · EXTRACT', 'REQ'), 'parseG', 0.15),
    con: pop(conArt(), 'con', 0.17),
    parseC: pop(parserArt('#f0cdb0', 'PARSE ONLY', '¶'), 'parseC', 0.15),
    hub: pop(hubArt(), 'hub', 0.16),
    matrix: pop(clipArt(), 'matrix', 0.115, { lean: 0.3, dv: 0.08 }),
  }
  const scaleTex = (label, l, r) => [-0.22, 0, 0.22].map((tl) => scalesArt(label, l, r, tl))
  const fwdT = scaleTex('FORWARD', ['REQ', '#3d6fb6'], ['¶', '#d0533c'])
  const revT = scaleTex('REVERSE', ['¶', '#d0533c'], ['REQ', '#3d6fb6'])
  cards.fwd = pop(fwdT[1], 'fwd', 0.15)
  cards.rev = pop(revT[1], 'rev', 0.15)
  const scaleSets = [[cards.fwd, fwdT], [cards.rev, revT]]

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
  const SW = 0.04 * fw
  const SD = 0.053 * fw
  const sheetMat = { blue: std('#ffffff', 0.7, 0, { map: sheetTex('#3d6fb6'), side: THREE.DoubleSide }), orange: std('#ffffff', 0.7, 0, { map: sheetTex('#e8604c'), side: THREE.DoubleSide }) }
  const sheetGeo = new THREE.PlaneGeometry(SW, SD).rotateX(-Math.PI / 2)
  // the stacks at the foot of each building
  ;[['gov', 'blue'], ['con', 'orange']].forEach(([id, c]) => {
    for (let i = 0; i < 6; i++) {
      const p = top(id, 0.78, 0.66, 0.002 + i * 0.0035)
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

  // retrieval: a gyroscope of two rings over the desk, one per method
  const gyro = new THREE.Group()
  gyro.position.copy(top('hub', 0.5, 0.5, 0.215))
  g.add(gyro)
  const ringCols = ['#2f8a5f', '#e4b84f']
  const rings = ringCols.map((c, i) => add(gyro, new THREE.TorusGeometry((0.05 - i * 0.012) * fw, 0.0038 * fw, 10, 64), std(c, 0.35, 0.4, { emissive: new THREE.Color(c), emissiveIntensity: 0.3 })))
  const core = add(gyro, SPH(0.012 * fw, 24), glow(GOLD, 1.2))
  const ringLabels = ['KEYWORDS', 'EMBEDDINGS'].map((t, i) => decor(add(gyro, card(0.075 * fw, 0.019 * fw, 0.001 * fw, textTex([t], { w: 240, h: 60, bg: ringCols[i], fg: '#fff', font: '600 26px "IBM Plex Mono", monospace' })), [0, 0, 0])))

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
  const barGeo = BOX(tw * 0.8, 0.02 * fw, td * 0.78).translate(0, 0.01 * fw, 0)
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
  const stampAt = top('matrix', 0.5, 0.27)
  const inkMark = decor(add(g, card(0.34 * SS, 0.16 * SS, 0.0005 * fw, textTex(['HUMAN DECIDES'], { w: 340, h: 160, bg: '#fbf9f4', fg: '#c8492a', border: '#c8492a', font: '600 40px Newsreader, serif' })), [stampAt.x, stampAt.y + 0.001 * fw, stampAt.z], [-Math.PI / 2, 0, -0.1]))

  const setStep = stepper(g, TRACE_STEPS, fw, fh, 1.42)
  const stepCards = [['gov', 'con'], ['parseG', 'parseC'], ['hub'], ['fwd', 'rev'], ['matrix']]
  const v = new THREE.Vector3()
  const w = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  return {
    group: g,
    anchors: { gov: pin(cards.gov.tilt, cards.gov.at(200, 60, 0.02)), con: pin(cards.con.tilt, cards.con.at(213, 51, 0.02)), hub: core, matrix: pin(cards.matrix.tilt, cards.matrix.at(200, 84, 0.02)), stamp },
    update(t, rise, paper) {
      const k = 1 - paper
      const live = k > 0.3
      const T = 18
      const c = (t % T) / T
      const step = Math.min(4, Math.floor((t % T) / 3.6))
      setStep(step, k > 0.5)
      // the stage being told stands up a little taller
      for (const [id, cd] of Object.entries(cards)) {
        const on = stepCards[step].includes(id)
        const want = on ? 1.1 : 1
        cd.group.scale.setScalar(cd.group.scale.x + (want - cd.group.scale.x) * 0.08)
      }
      // the scales tip one way, the other, and settle level
      const tip = Math.floor(t * 0.9) % 3
      scaleSets.forEach(([cd, texs], i) => {
        const want = texs[step === 3 ? (tip + i) % 3 : 1]
        if (cd.mat.map !== want) {
          cd.mat.map = want
          cd.mat.needsUpdate = true
        }
      })
      // the gyroscope spins, each ring on its own axis
      rings[0].rotation.set(t * 0.9, 0, 0)
      rings[1].rotation.set(0, t * 1.3, Math.PI / 2)
      ringLabels.forEach((l, i) => {
        const a = (i / 2) * Math.PI * 2 + t * 0.3
        l.position.set(Math.cos(a) * 0.07 * fw, 0.035 * fw, Math.sin(a) * 0.07 * fw)
        l.rotation.set(-0.35, 0, 0)
        l.visible = live
      })
      core.material.emissiveIntensity = (0.8 + 0.6 * Math.max(0, Math.sin(t * 4))) * k

      // travellers, 9 s a trip, staggered
      const P = 9
      const hub = top('hub', 0.5, 0.62, 0.02)
      travellers.forEach((tr) => {
        const f = ((t / P + tr.i / N) % 1)
        const a = top(tr.src, 0.78, 0.66, 0.03)
        const b = top(tr.parse, 0.85, 0.55, 0.012)
        const pass = top(tr.pass, 0.5, 0.62, 0.012)
        const end = top('matrix', 0.5, 0.6, 0.02)
        tr.page.visible = live && f < 0.25
        tr.chip.visible = live && f >= 0.25 && f < 0.96
        if (f < 0.25) {
          const s = f / 0.25
          arcTo(tr.page.position, a, b, s, 0.12 * fw)
          tr.page.rotation.set(Math.sin(s * Math.PI) * 0.8, s * Math.PI * 1.5, Math.sin(s * Math.PI * 2) * 0.3)
        } else {
          let p
          if (f < 0.32) p = b.clone()
          else if (f < 0.5) p = arcTo(v, b, hub.clone().add(new THREE.Vector3(0, 0, tr.other ? 0.012 * fw : -0.012 * fw)), (f - 0.32) / 0.18, 0.05 * fw).clone()
          else if (f < 0.58) p = hub.clone().add(new THREE.Vector3(0, Math.sin(((f - 0.5) / 0.08) * Math.PI) * 0.03 * fw, tr.other ? 0.012 * fw : -0.012 * fw))
          else if (f < 0.75) p = arcTo(v, hub, pass, (f - 0.58) / 0.17, 0.05 * fw).clone()
          else p = arcTo(v, pass, end, (f - 0.75) / 0.21, 0.06 * fw).clone()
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
  ald: { build: ald, onFigure: true, view: 1.0, dz: 0 },
  conv: { build: conv, onFigure: true, view: 0.95, dz: 0 },
  graph: { build: graph, onFigure: true },
  crack: { build: crack, rot: 0, place: [845 / 1200, 514.5 / 1200, 387 / 521], view: 1.75, dz: -0.2 },
  cad: { build: cad, onFigure: true, view: 0.9, dz: 0 },
  trace: { build: trace, onFigure: true, view: 0.8, dz: 0.12 },
}
