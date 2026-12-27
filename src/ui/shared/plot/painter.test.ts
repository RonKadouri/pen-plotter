import { describe, expect, test } from 'vitest'
import { MOVE_DRAW, MOVE_TRAVEL, MOVE_VERTICAL, type Toolpath } from '../../../core/types'
import { createPainter, type PaintSurface } from './painter'

const FRAME = { minX: 0, minY: 0, width: 100, height: 100 }

/** Writes down what is drawn, one entry for each pen line, leaving out steps too small to see. */
function fakeSurface() {
  const strokes: string[] = []
  let points: string[] = []
  let [lastX, lastY, length] = [0, 0, 0]
  let clears = 0
  const context = {
    beginPath: () => void ([points, length] = [[], 0]),
    moveTo: (x: number, y: number) => {
      ;[lastX, lastY] = [x, y]
      points.push(`M${x.toFixed(0)},${y.toFixed(0)}`)
    },
    lineTo: (x: number, y: number) => {
      const step = Math.hypot(x - lastX, y - lastY)
      if (step > 0.5) points.push(`L${x.toFixed(0)},${y.toFixed(0)}`)
      length += step
      ;[lastX, lastY] = [x, y]
    },
    // A canvas draws nothing for a line without any length.
    stroke: () => void (length > 0 && strokes.push(points.join(''))),
    clearRect: () => {
      clears += 1
      strokes.length = 0
    },
    setTransform: () => undefined,
    setLineDash: () => undefined,
  }
  const surface: PaintSurface = { width: 0, height: 0, getContext: () => context as unknown as CanvasRenderingContext2D }
  return { surface, strokes, clears: () => clears }
}

/** Two lines with a move in the air between them, one second for each move. */
const PATH: Toolpath = {
  count: 5,
  kinds: Uint8Array.from([MOVE_DRAW, MOVE_DRAW, MOVE_TRAVEL, MOVE_VERTICAL, MOVE_DRAW]),
  coords: Float32Array.from([0, 0, 0, 0, 0, 0, 10, 0, 10, 0, 50, 50, 50, 50, 50, 50, 50, 50, 60, 50]),
  lines: Uint32Array.from([1, 2, 3, 4, 5]),
  endTimes: Float32Array.from([1, 2, 3, 4, 5]),
  stats: { strokes: 2, lifts: 1, drawLength: 20, travelLength: 64, seconds: 5 },
}

function setUp() {
  const [air, ink, live] = [fakeSurface(), fakeSurface(), fakeSurface()]
  const painter = createPainter({
    surfaces: { air: air.surface, ink: ink.surface, live: live.surface },
    path: PATH,
    frame: FRAME,
    pxPerMm: 2,
    pixelRatio: 2,
    lineWidth: 0.4,
    colors: { ink: 'orange', air: 'crimson' },
  })
  return { painter, air, ink, live }
}

describe('createPainter', () => {
  test('sizes every surface for the screen’s own pixels', () => {
    const { ink } = setUp()

    expect(ink.surface).toMatchObject({ width: 400, height: 400 })
  })

  test('draws every line at the end, each on its own so that overlaps darken', () => {
    const { painter, air, ink, live } = setUp()

    painter.paint(5)

    expect(ink.strokes).toHaveLength(2)
    expect(ink.strokes[1]).toBe('M100,100L120,100')
    expect(air.strokes).toEqual(['M20,200L100,100'])
    expect(live.strokes).toHaveLength(0)
  })

  test('keeps an unfinished line apart, up to where the pen is', () => {
    const { painter, ink, live } = setUp()

    painter.paint(4.5)

    expect(ink.strokes).toHaveLength(1)
    expect(live.strokes).toEqual(['M100,100L110,100'])
  })

  test('adds only what is new while time goes forward', () => {
    const { painter, ink } = setUp()
    painter.paint(2)
    const before = ink.clears()

    painter.paint(5)

    expect(ink.clears()).toBe(before)
    expect(ink.strokes).toHaveLength(2)
  })

  test('starts over when time goes back', () => {
    const { painter, air, ink } = setUp()
    painter.paint(5)

    painter.paint(2)

    expect(ink.strokes).toHaveLength(1)
    expect(air.strokes).toHaveLength(0)
  })

  test('says where the pen is', () => {
    expect(setUp().painter.paint(1.5)).toMatchObject({ x: 5, y: 0 })
  })

  test('makes a dot long enough for every browser to draw', () => {
    const { painter, live } = setUp()

    painter.paint(0.5)

    expect(live.strokes).toEqual(['M0,200'])
  })
})
