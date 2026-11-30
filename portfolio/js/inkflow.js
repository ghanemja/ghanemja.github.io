// Liquid ink between sections. One WebGL layer rides on the seam between two sections:
// above the seam, marbled ink flows up over the section you are leaving; below it, the liquid
// condenses into clouds, thins to ink outlines, and clears to the new section. It flows faster
// while you scroll and settles back when you stop. clouds.js decides when it runs and feeds it
// the seam's progress p (0 when the next section's top is at the bottom of the screen, 1 at the top).

const VERT = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }';

const MAXL = 48;
const FRAG = (deriv) => `${deriv ? '#extension GL_OES_standard_derivatives : enable\n#define HAS_DERIV 1' : ''}
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes; uniform float uT, uP, uI, uSeed, uLw;
uniform vec4 uL[${MAXL}]; uniform float uN;
uniform vec3 cA, cB, cC, cD, cInk, cRed;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y); }
float fbm4(vec2 p){ float v = 0., a = .5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 4; i++){ v += a * noise(p); p = m * p; a *= .5; } return v; }
float smin(float a, float b, float k){ float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }

void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float asp = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * asp, uv.y);
  float I = uI;
  if (I < .003) { gl_FragColor = vec4(0.); return; }
  float v = uv.y - uP;                                   // height above the seam, in screen heights
  float px = 1. / uRes.y;

  // marbled liquid: domain-warped noise, carried up with the page and drifting on its own
  vec2 q = vec2(p.x * 1.35, (uv.y - uP * .8) * 1.85) + uSeed;
  vec2 w1 = vec2(fbm4(q + vec2(0., uT * .06)), fbm4(q + vec2(5.2, 1.3) - vec2(uT * .05, 0.)));
  vec2 w2 = vec2(fbm4(q + 2.8 * w1 + vec2(1.7, 9.2) + uT * .035), fbm4(q + 2.8 * w1 + vec2(8.3, 2.8) - uT * .03));
  float f = fbm4(q + 3. * w2);

  // the liquid's top edge reaches up from the seam in slow fingers
  float top = (.03 + .26 * I) + (w2.y - .5) * .3 * I + (f - .5) * .1;
  float dl = v - top;

  // clouds the ink condenses into, below the seam; they scroll with the new section
  float dc = 10.;
  for (int i = 0; i < ${MAXL}; i++) {
    if (float(i) >= uN) break;
    vec4 L = uL[i];
    vec2 c = vec2(L.x, uP + L.y);
    float d = max(length(p - c) - L.z, (uP + L.w) - p.y); // a lobe, flattened at its cloud's base
    dc = smin(dc, d, .012);
  }
  dc += (fbm4(p * 7. + uSeed) - .5) * .02;

  float D = .13 + .22 * I;                               // how far below the seam it takes to condense
  float m = 1. - smoothstep(-D, .015, v);                // 0 at the seam (liquid), 1 deep below (clouds)
  float d = mix(dl, dc, m) + m * (1. - m) * (f - .5) * .28;
  float deep = max(0., -v) / D;

  // colour: marbling bands with ink veins and a red thread; clouds banded like the ink stickers
  float g = f * 4.2 + w2.x * 1.6 + v * 1.1;
  float bands = fract(g);
  vec3 paper = vec3(.975, .949, .941);
  vec3 liquid = mix(cA, cB, smoothstep(.1, .45, bands));
  liquid = mix(liquid, cC, smoothstep(.5, .75, bands));
  liquid = mix(liquid, cD, smoothstep(.8, .95, bands) * .6);
  liquid = mix(liquid, paper, .22 + .25 * smoothstep(.35, .7, w1.y));
#ifdef HAS_DERIV
  float gw = max(fwidth(g), 1e-4);
#else
  float gw = .03;
#endif
  float dv = min(bands, 1. - bands);
  float vein = 1. - smoothstep(.5 * gw, 1.6 * gw, dv);
  float filament = smoothstep(.42, .66, w1.x);            // veins only where the flow pulls them out
  liquid = mix(liquid, cInk, vein * .46 * filament);
  float tf = fract(g * .5 + .27); float thread = (1. - smoothstep(.5 * gw, 1.4 * gw, min(tf, 1. - tf))) * smoothstep(.62, .72, w2.y);
  liquid = mix(liquid, cRed, thread * .5);
  float t = -d / .016;
  vec3 cloud = t < 1.5 ? cB : (t < 2.4 ? cC : cA);
  vec3 col = mix(liquid, cloud, smoothstep(.3, .8, m));
  col *= .95 + .07 * noise(gl_FragCoord.xy * .9);        // paper grain

  float inside = 1. - smoothstep(-px, px, d);
  float rimWash = 1. - smoothstep(0., .045, -d);           // pigment gathers at a wash's edge
  col = mix(col, mix(col, cInk, .12), rimWash * (1. - m) * .6);
  float fade = smoothstep(0., .22, I);
  float wash = .5 + .32 * rimWash + .18 * smoothstep(.3, .7, f);
  float fillA = mix(.9 * wash, .38, smoothstep(.25, .9, m)) * (1. - smoothstep(.7, 1.25, deep)) * fade;
  float lineA = (1. - smoothstep(1.2, 1.9, deep)) * fade * mix(.8, .62, m);

  float lw = uLw * px;
  float edge = (1. - smoothstep(lw * .5, lw * .5 + px * 1.5, abs(d))) * mix(.2, .8, smoothstep(.45, .9, m));
  float inner = (1. - smoothstep(lw * .4, lw * .4 + px * 1.5, abs(d + .013))) * smoothstep(.35, .85, m) * .75;
  float pool = (1. - m) * (1. - smoothstep(0., .012, abs(dl))) * .22;  // pigment pooling at the liquid's lip

  float a = inside * fillA;
  vec3 rgb = col * a;
  float la = clamp(max(edge, inner) * lineA + pool * fillA, 0., 1.);
  rgb = rgb * (1. - la) + cInk * la;
  a = a + la * (1. - a);
  gl_FragColor = vec4(rgb, a);
}`;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const PALETTES = [
  ['#F4B6C7', '#B7C3EE', '#FBE0D4', '#F1D79D'],
  ['#B7C3EE', '#F4B6C7', '#E9DDF3', '#CFE0C8'],
  ['#FBE0D4', '#C9C3EE', '#F4B6C7', '#F1D79D'],
];
const INK = hex('#1E2033'), RED = hex('#C2463A');

function rng(seed) { let s = (seed * 7919 + 17) % 2147483647; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// Clouds below the seam, in screen heights (x across 0..aspect, y below the seam).
function layout(seed, asp, phone) {
  const r = rng(seed + 3), out = [];
  // two staggered rows just under the seam, where the liquid condenses
  const n = phone ? 6 : 8;
  for (let i = 0; i < n && out.length < MAXL - 7; i++) {
    const row = i % 2, col = Math.floor(i / 2), cols = Math.ceil(n / 2);
    const cx = ((col + 0.5 + row * 0.5) / cols) * asp + (r() - 0.5) * 0.25 * asp / cols - row * 0.25 * asp / cols;
    const cy = -(0.12 + row * 0.2 + r() * 0.08);
    const w = (phone ? 0.24 : 0.2) + r() * 0.2;
    const k = 5 + Math.floor(r() * 2);
    const base = cy - w * 0.1;
    for (let j = 0; j < k; j++) {
      const u = (j + 0.5) / k;
      const bump = 1 + 0.7 * (1 - Math.abs(2 * u - 1));
      const rad = (w / k) * (0.75 + r() * 0.45) * bump;
      out.push([cx - w / 2 + u * w, cy + rad * 0.35, rad, base]);
    }
  }
  return out;
}

export function createInk(host, { phone = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'ink-flow';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : (console.warn(gl.getShaderInfoLog(s)), null); };
  const deriv = !!gl.getExtension('OES_standard_derivatives');
  const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG(deriv));
  if (!vs || !fs) return null;
  const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {}; ['uRes', 'uT', 'uP', 'uI', 'uSeed', 'uLw', 'uL', 'uN', 'cA', 'cB', 'cC', 'cD', 'cInk', 'cRed'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
  gl.uniform3fv(U.cInk, INK); gl.uniform3fv(U.cRed, RED);
  host.appendChild(canvas);

  // Software GL (no GPU) and slow frames get a coarser canvas; the ink is soft, so it holds up.
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
  let quality = /swiftshader|llvmpipe|software|basic render/i.test(renderer) ? 0.5 : 1;
  let slowEma = 16, slowFrames = 0;

  let W = 0, H = 0, seedNow = -1, flowT = 0, lastNow = 0, lastP = null, settle = 0, cover = 0, drawn = false;
  const lobes = new Float32Array(MAXL * 4);

  function resize() {
    const scale = (phone ? Math.min(window.devicePixelRatio || 1, 1.5) : Math.min(window.devicePixelRatio || 1, 2) * 0.62) * quality;
    W = Math.max(2, Math.round(window.innerWidth * scale)); H = Math.max(2, Math.round(window.innerHeight * scale));
    canvas.width = W; canvas.height = H;
    gl.viewport(0, 0, W, H);
    gl.uniform2f(U.uRes, W, H);
    gl.uniform1f(U.uLw, Math.max(1.3, 1.25 * scale));
    seedNow = -1;
  }
  function setSeed(seed) {
    if (seed === seedNow) return;
    seedNow = seed;
    const L = layout(seed, W / H, phone);
    lobes.fill(0); L.forEach((l, i) => lobes.set(l, i * 4));
    gl.uniform4fv(U.uL, lobes); gl.uniform1f(U.uN, L.length);
    const pal = PALETTES[seed % PALETTES.length].map(hex);
    gl.uniform3fv(U.cA, pal[0]); gl.uniform3fv(U.cB, pal[1]); gl.uniform3fv(U.cC, pal[2]); gl.uniform3fv(U.cD, pal[3]);
    gl.uniform1f(U.uSeed, (seed * 3.17) % 11);
  }

  // p: the seam's progress; now: ms; seed: which boundary; idle: no scrolling for a moment
  function draw(p, now, seed, idle) {
    const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
    lastNow = now;
    if (dt > 0) {
      slowEma = slowEma * 0.9 + dt * 1000 * 0.1;
      if (slowEma > 30 && quality > 0.3 && ++slowFrames > 20) { quality *= 0.75; slowFrames = 0; slowEma = 16; resize(); }
    }
    const speed = lastP == null || dt === 0 ? 0 : Math.abs(p - lastP) / dt;   // screens per second
    lastP = p;
    flowT += dt * (0.35 + Math.min(2.6, speed * 3.2));                           // flows while you scroll
    settle += ((idle ? 1 : 0) - settle) * (1 - Math.exp(-dt * (idle ? 3 : 6)));     // dries away when you stop
    const base = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, p))), 1.25);
    const I = base * (1 - settle);
    cover = I;
    setSeed(seed);
    gl.uniform1f(U.uT, flowT); gl.uniform1f(U.uP, p); gl.uniform1f(U.uI, I);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    drawn = true;
  }
  function clear() {
    if (drawn) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); drawn = false; }
    cover = 0; lastP = null; lastNow = 0; settle = 0;
  }
  resize();
  return { draw, clear, resize, coverage: () => cover, canvas };
}
