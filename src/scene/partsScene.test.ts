// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { APART, DRAWING, PARKED, PEN_AXIS, tipFromRim } from './assembly'
import { FakeRenderer, serveFiles } from './fakeGraphics'
import { createPartsScene, viewOf, type PartsFrame, type PartsScene, type PartsSceneOptions } from './partsScene'
import pen from './pen.json'
import { createProjector, type Screen } from './view'

vi.mock('three', async (load) => (await import('./fakeGraphics')).withFakeCard(await load()))

const SCREEN = { width: 700, height: 700 }
const COLORS = { paper: '#ffffff', shade: '#eeeeee', line: '#220000', plastic: '#fafafa', carrier: '#ff5500', carrierShade: '#dd4400', pen: '#333333', penShade: '#222222' }

let scene: PartsScene | null = null
let frames: PartsFrame[] = []

async function open(options: Partial<PartsSceneOptions> = {}): Promise<PartsScene> {
  frames = []
  scene = await createPartsScene({
    host: document.body,
    colors: COLORS,
    screen: SCREEN,
    pose: APART,
    turnDeg: 38,
    isAnimated: false,
    onFrame: (frame) => frames.push(frame),
    ...options,
  })
  return scene
}

const last = (): PartsFrame => {
  const frame = frames.at(-1)
  if (!frame) throw new Error('Nothing was drawn')
  return frame
}
const card = (): FakeRenderer => {
  if (!FakeRenderer.latest) throw new Error('No renderer was made')
  return FakeRenderer.latest
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  vi.stubGlobal('IntersectionObserver', class { observe(): void {} disconnect(): void {} })
  serveFiles()
})
afterEach(() => {
  scene?.dispose()
  scene = null
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('viewOf', () => {
  const WIDE: Screen = { width: 1056, height: 480 }
  const PHONE: Screen = { width: 343, height: 420 }

  test.each([
    ['apart', APART],
    ['parked', PARKED],
    ['drawing', DRAWING],
  ])('has the whole pen in the picture when it is %s, at every angle', (_, pose) => {
    const [x, y, z] = tipFromRim(pose)
    const end = [x + PEN_AXIS[0] * pen.length, y + PEN_AXIS[1] * pen.length, z + PEN_AXIS[2] * pen.length] as const
    for (const screen of [WIDE, PHONE]) {
      for (const degrees of [-35, 0, 38, 75]) {
        const at = createProjector(viewOf(pose, degrees, screen), screen)(end)
        expect(at.y).toBeGreaterThan(0)
        expect(at.x).toBeGreaterThan(0)
        expect(at.x).toBeLessThan(screen.width)
      }
    }
  })
})

describe('createPartsScene', () => {
  test('has drawn the parts by the time it is ready, on a canvas that says nothing to a screen reader', async () => {
    await open()
    expect(card().draws).toBeGreaterThan(0)
    expect(last().clearance).toBeGreaterThan(60)
    expect(document.querySelector('canvas')).toHaveProperty('ariaHidden', 'true')
  })

  test('parks the tip 4 mm over the nozzle, and draws with it 12 mm under', async () => {
    const parts = await open()
    parts.show(PARKED)
    expect(last().clearance).toBeCloseTo(4, 1)
    expect(last().tip.y).toBeLessThan(last().nozzle.y)

    parts.show(DRAWING)
    expect(last().clearance).toBeCloseTo(-12, 1)
    expect(last().tip.y).toBeGreaterThan(last().nozzle.y)
  })

  test('slides there when it may move, and rests once it has arrived', async () => {
    const parts = await open({ isAnimated: true })
    parts.show(DRAWING)
    expect(last().clearance).toBeGreaterThan(60)

    vi.advanceTimersByTime(500)
    expect(last().clearance).toBeGreaterThan(-12)
    expect(last().clearance).toBeLessThan(60)

    vi.advanceTimersByTime(2000)
    expect(last().clearance).toBeCloseTo(-12, 1)
    const { draws } = card()
    vi.advanceTimersByTime(2000)
    expect(card().draws).toBe(draws)
  })

  test('changes its mind on the way without jumping', async () => {
    const parts = await open({ isAnimated: true })
    parts.show(DRAWING)
    vi.advanceTimersByTime(500)
    const { clearance } = last()

    parts.show(APART)
    vi.advanceTimersByTime(32)
    expect(Math.abs(last().clearance - clearance)).toBeLessThan(3)
  })

  test('keeps the nozzle’s level still while the model turns, so the height is seen as it is', async () => {
    const parts = await open({ pose: DRAWING })
    const levels = [-35, 0, 38, 75].map((degrees) => {
      parts.turnTo(degrees)
      return last().nozzle.y
    })
    for (const level of levels) expect(level).toBeCloseTo(SCREEN.height * 0.8, 5)
    expect(new Set(frames.map(({ carrier }) => Math.round(carrier.x))).size).toBeGreaterThan(1)
  })

  test('fits into a new size at once', async () => {
    const parts = await open({ pose: DRAWING })
    parts.resize({ width: 320, height: 400 })
    expect(last().nozzle.y).toBeCloseTo(320, 5)
    for (const { x } of [last().mount, last().carrier, last().pen, last().nozzle]) {
      expect(x).toBeGreaterThan(0)
      expect(x).toBeLessThan(320)
    }
  })

  test('draws again when the graphics card comes back', async () => {
    await open()
    const { draws } = card()
    document.querySelector('canvas')?.dispatchEvent(new Event('webglcontextrestored'))
    expect(card().draws).toBe(draws + 1)
  })

  test('leaves nothing behind, on the page or on the graphics card', async () => {
    const parts = await open()
    expect(card().held.size).toBeGreaterThan(5)

    parts.dispose()
    expect(card().held.size).toBe(0)
    expect(card().isDisposed).toBe(true)
    expect(document.querySelector('canvas')).toBeNull()
  })

  test('fails when a model file does not arrive', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }))
    await expect(open()).rejects.toThrow(/model file.*404/)
    expect(document.querySelector('canvas')).toBeNull()
  })
})
