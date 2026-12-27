import { Color, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { eyeOf, type Screen, type View } from './view'

/** A canvas with a renderer, a scene and a camera that takes our plain views. */
export interface Stage {
  readonly canvas: HTMLCanvasElement
  readonly scene: Scene
  readonly resize: (screen: Screen) => void
  readonly draw: (view: View) => void
  /** Prepares the shaders without holding up the page. */
  readonly warmUp: (view: View) => Promise<void>
  readonly dispose: () => void
}

/** More than this costs a lot of work and cannot be seen. */
const MAX_PIXEL_RATIO = 2
const NEAR = 10
const FAR = 3000

export function createStage(host: HTMLElement, paper: string, onRestored: () => void): Stage {
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  const renderer = new WebGLRenderer({ canvas, antialias: true, stencil: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO))
  // Ink multiplies with what is under it, so the paper has to be painted, not transparent.
  const layPaper = (): void => renderer.setClearColor(new Color(paper), 1)
  layPaper()
  const scene = new Scene()
  const camera = new PerspectiveCamera(40, 1, NEAR, FAR)
  camera.up.set(0, 0, 1)
  let size: Screen = { width: 1, height: 1 }

  const aim = (view: View): void => {
    camera.fov = view.fovDeg
    camera.aspect = size.width / size.height
    camera.position.set(...eyeOf(view))
    camera.lookAt(new Vector3(...view.target))
    camera.setViewOffset(size.width, size.height, -view.offset[0], -view.offset[1], size.width, size.height)
  }
  /** A browser may take the graphics card away and give it back. The renderer then starts over with black. */
  const restore = (): void => {
    layPaper()
    onRestored()
  }
  canvas.addEventListener('webglcontextrestored', restore)
  host.append(canvas)

  return {
    canvas,
    scene,
    resize: (screen) => {
      size = { width: Math.max(1, screen.width), height: Math.max(1, screen.height) }
      renderer.setSize(size.width, size.height, false)
    },
    draw: (view) => {
      aim(view)
      renderer.render(scene, camera)
    },
    warmUp: async (view) => {
      aim(view)
      await renderer.compileAsync(scene, camera)
    },
    dispose: () => {
      canvas.removeEventListener('webglcontextrestored', restore)
      canvas.remove()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
