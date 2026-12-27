import { readFileSync } from 'node:fs'
import type * as Three from 'three'
import type { BufferGeometry, Color, Material, Mesh, Object3D } from 'three'
import { vi } from 'vitest'

const isMesh = (child: Object3D): child is Mesh => 'isMesh' in child

/**
 * Stands in for the graphics card in tests: remembers the last scene it was asked to draw,
 * and everything it was given and not yet told to let go of.
 */
export class FakeRenderer {
  /** The last one made. */
  static latest: FakeRenderer | null = null

  readonly held = new Set<BufferGeometry | Material>()
  draws = 0
  scene: Object3D | null = null
  isDisposed = false
  /** What an empty picture is filled with. */
  paper: string | null = null

  constructor() {
    FakeRenderer.latest = this
  }

  setPixelRatio(): void {}
  setSize(): void {}
  forceContextLoss(): void {}
  setClearColor(color: Color): void {
    this.paper = `#${color.getHexString()}`
  }
  async compileAsync(): Promise<void> {}

  render(scene: Object3D): void {
    this.draws += 1
    this.scene = scene
    scene.traverse((child) => {
      if (!isMesh(child)) return
      const { geometry } = child
      if (!this.held.has(geometry)) geometry.addEventListener('dispose', () => this.held.delete(geometry))
      this.held.add(geometry)
      for (const material of [child.material].flat()) {
        if (!this.held.has(material)) material.addEventListener('dispose', () => this.held.delete(material))
        this.held.add(material)
      }
    })
  }

  dispose(): void {
    this.isDisposed = true
  }
}

/** Use as `vi.mock('three', async (load) => (await import('./fakeGraphics')).withFakeCard(await load()))`. */
export const withFakeCard = (three: typeof Three): object => ({ ...three, WebGLRenderer: FakeRenderer })

/** Answers requests for the site's own files from the disk. Undone by `vi.unstubAllGlobals()`. */
export function serveFiles(): void {
  vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync(`${process.cwd()}${url.replace(/\?.*$/, '')}`)))
}
