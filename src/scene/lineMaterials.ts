import { BackSide, Color, DoubleSide, ShaderMaterial, Vector2 } from 'three'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'

/**
 * A technical-drawing look: surfaces are flat colours with one breath of shade, and
 * every edge is one thin line.
 */

export interface SceneColors {
  /** What is behind the parts. */
  readonly paper: string
  readonly plastic: string
  readonly shade: string
  readonly line: string
  readonly carrier: string
  readonly carrierShade: string
  readonly pen: string
  readonly penShade: string
}

const SURFACE_VERTEX = /* glsl */ `
  varying vec3 vView;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vView = view.xyz;
    gl_Position = projectionMatrix * view;
  }
`

const SURFACE_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uShade;
  varying vec3 vView;
  void main() {
    vec3 normal = normalize(cross(dFdx(vView), dFdy(vView)));
    float light = dot(normal, normalize(vec3(-0.45, 0.7, 0.55)));
    float shade = smoothstep(0.55, -0.35, light);
    gl_FragColor = vec4(mix(uColor, uShade, shade), 1.0);
    #include <colorspace_fragment>
  }
`

export function createSurface(color: string, shade: string): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uColor: { value: new Color(color) }, uShade: { value: new Color(shade) } },
    vertexShader: SURFACE_VERTEX,
    fragmentShader: SURFACE_FRAGMENT,
    // The inside shows through the hairline cracks a printable mesh has, and it should be paper too.
    side: DoubleSide,
    // Edges lie on the surface; push the surface back a little so they stay whole.
    polygonOffset: true,
    polygonOffsetFactor: 1.5,
    polygonOffsetUnits: 1.5,
  })
}

const OUTLINE_VERTEX = /* glsl */ `
  uniform float uWidth;
  uniform vec2 uResolution;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vec4 clip = projectionMatrix * view;
    vec3 turned = normalMatrix * normal;
    vec2 direction = (projectionMatrix * vec4(turned, 0.0)).xy * uResolution;
    float size = length(direction);
    if (size > 0.0001) {
      float facing = abs(dot(normalize(turned), normalize(view.xyz)));
      float width = uWidth * (1.0 - smoothstep(0.15, 0.35, facing));
      clip.xy += (direction / size) * width * 2.0 / uResolution * clip.w;
    }
    gl_Position = clip;
  }
`

const OUTLINE_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  void main() {
    gl_FragColor = vec4(uColor, 1.0);
    #include <colorspace_fragment>
  }
`

/**
 * Draws the far side of the part a hair larger, which leaves a line where a round surface
 * turns away from the eye. Only there: sharp edges have lines of their own, and where the
 * model file gives no normal there is no outline at all.
 */
export function createOutline(color: string, widthPx: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uColor: { value: new Color(color) },
      uWidth: { value: widthPx },
      uResolution: { value: new Vector2(1, 1) },
    },
    vertexShader: OUTLINE_VERTEX,
    fragmentShader: OUTLINE_FRAGMENT,
    side: BackSide,
    // Behind the surface's own far side, so no crack shows it.
    polygonOffset: true,
    polygonOffsetFactor: 3,
    polygonOffsetUnits: 600,
  })
}

export function createEdgeLine(color: string, widthPx: number): LineMaterial {
  return new LineMaterial({ color: new Color(color).getHex(), linewidth: widthPx })
}

/** The same line, which can also be shown in part. */
export function createFadingLine(color: string, widthPx: number): LineMaterial {
  return new LineMaterial({ color: new Color(color).getHex(), linewidth: widthPx, transparent: true, depthWrite: false })
}
