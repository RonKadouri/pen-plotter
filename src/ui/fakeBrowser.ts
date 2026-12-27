import { configure } from '@testing-library/react'
import { vi } from 'vitest'

/** Milliseconds. A page fetches its larger parts when it first needs them, and a busy computer takes a while over that. */
const PATIENCE = 4000

configure({ asyncUtilTimeout: PATIENCE })

class QuietObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

/** A window as tall as the page: whatever is watched is in view. */
class OpenWindowObserver extends QuietObserver {
  readonly #report: IntersectionObserverCallback
  constructor(report: IntersectionObserverCallback) {
    super()
    this.#report = report
  }
  override observe(): void {
    this.#report([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
  }
}

/** Takes every call and property, draws nothing, and reads back as black. */
const quietContext = (): CanvasRenderingContext2D =>
  new Proxy({ getImageData: (_x: number, _y: number, width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }) } as Record<PropertyKey, unknown>, {
    get: (kept, name) => kept[name] ?? (() => undefined),
    set: (kept, name, value) => Reflect.set(kept, name, value),
  }) as unknown as CanvasRenderingContext2D

interface FakeBrowser {
  /** What every element measures, px. jsdom lays nothing out. */
  readonly width?: number
  readonly height?: number
  readonly prefersLessMotion?: boolean
  /** Whether everything counts as scrolled into view. */
  readonly isInView?: boolean
}

/**
 * For tests of a whole page: what it needs from a browser and jsdom does not have.
 * Undone by `vi.unstubAllGlobals()` and `vi.restoreAllMocks()`.
 */
export function fakeBrowser({ width = 900, height = 900, prefersLessMotion = false, isInView = false }: FakeBrowser = {}): void {
  vi.stubGlobal('ResizeObserver', QuietObserver)
  vi.stubGlobal('IntersectionObserver', isInView ? OpenWindowObserver : QuietObserver)
  vi.stubGlobal('scrollTo', () => undefined)
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    matches: prefersLessMotion && media.includes('reduced-motion'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }))
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(width)
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(height)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, width, height))
  Element.prototype.scrollIntoView = () => undefined
  Element.prototype.setPointerCapture = () => undefined
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((kind: string) => (kind === '2d' ? quietContext() : null)) as HTMLCanvasElement['getContext'])
}
