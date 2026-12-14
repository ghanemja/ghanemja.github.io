import * as THREE from 'three'
import { paperTooth } from './paper.js?v=29'

/**
 * The 2D-to-3D transition. Two shared uniforms:
 *
 * INK  — 1 turns every material in the pop-up into white paper (no colour,
 *        no metal, no glow), so the model first stands up as a paper model
 *        of the figure, outlined in ink; 0 is the real thing.
 * FADE — lifts the ink of the printed figure off the page (it stays as a
 *        faint ghost), as if the drawing had come up out of the paper.
 */
export const INK = { value: 0 }
export const FADE = { value: 0 }

const PAPER = 'vec3( 0.9, 0.876, 0.82 )'

export function inkify(m) {
  if (!m || m.userData.inked || m.userData.noInk || m.isShaderMaterial || m.isLineBasicMaterial) return
  m.userData.inked = true
  const prev = m.onBeforeCompile
  m.onBeforeCompile = function (shader, renderer) {
    prev?.call(this, shader, renderer)
    shader.uniforms.uInk = INK
    shader.fragmentShader =
      'uniform float uInk;\n' +
      shader.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>\n\tdiffuseColor.rgb = mix( diffuseColor.rgb, ${PAPER} * 1.02, uInk );`)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n\tmetalnessFactor = mix( metalnessFactor, 0.0, uInk );')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix( roughnessFactor, 0.86, uInk );')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= 1.0 - uInk;')
  }
  m.customProgramCacheKey = () => `ink|${m.type}|${!!m.map}|${!!m.vertexColors}`
  m.needsUpdate = true
}

/** Page paper whose printed figure (inside `rect`: centre u, v and half-size) can lift. */
export function fadingPaper(map, rect) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0, envMapIntensity: 0.6, normalMap: paperTooth(), normalScale: new THREE.Vector2(0.45, 0.45) })
  const uRect = { value: new THREE.Vector4(...rect) }
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uFade = FADE
    shader.uniforms.uRect = uRect
    shader.fragmentShader =
      'uniform float uFade;\nuniform vec4 uRect;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	vec2 q = abs( vMapUv - uRect.xy ) - uRect.zw;
	float inside = 1.0 - smoothstep( 0.0, 0.012, max( q.x, q.y ) );
	float lum = dot( sampledDiffuseColor.rgb, vec3( 0.3333 ) );
	float inkiness = 1.0 - smoothstep( 0.5, 0.8, lum );
	sampledDiffuseColor.rgb = mix( sampledDiffuseColor.rgb, ${PAPER} * 0.985, uFade * inside * inkiness );
	diffuseColor *= sampledDiffuseColor;
#endif`
      )
  }
  m.customProgramCacheKey = () => 'fading-paper'
  return m
}

/* ink outlines: feature edges of every part, drawn like the figure's own linework */
const edgeCache = new WeakMap()
export function edgesOf(geometry) {
  let e = edgeCache.get(geometry)
  if (!e) {
    e = new THREE.EdgesGeometry(geometry, 28)
    edgeCache.set(geometry, e)
  }
  return e
}

export const LINE = new THREE.LineBasicMaterial({ color: '#1e1b2e', transparent: true, opacity: 0, depthWrite: false })
LINE.userData.noInk = true
