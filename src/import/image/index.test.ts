import { describe, expect, test } from 'vitest'
import type { Shape } from '../../core/types'
import * as image from './index'
import { at, blankPage, drawLines } from './test-pictures'

const bounds = (shapes: readonly Shape[]): readonly number[] => {
  const points = shapes
    .flatMap(({ subPaths }) => subPaths)
    .flatMap(({ start, segments }) => [start, ...segments.map(({ to }) => to)])
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)]
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

describe('image import', () => {
  test('offers what the contract lists and nothing else', () => {
    expect(Object.keys(image).toSorted()).toEqual([
      'MAX_IMAGE_SIDE',
      'MM_PER_PIXEL',
      'autoThreshold',
      'hatchTone',
      'imageBounds',
      'limitSize',
      'toGray',
      'traceCenterline',
      'traceOutline',
    ])
  })

  test('takes a drawing from pixels to millimetres in all three ways', () => {
    // A bar from 96 to 288 pixels, which is 1 to 3 inches, painted in red on a transparent ground.
    const bar = drawLines(blankPage(384, 192), [{ points: [at(106, 96), at(278, 96)], radius: 10 }])
    const rgba = new Uint8ClampedArray(4 * bar.data.length)
    bar.data.forEach((grey, i) => rgba.set([200, 0, 0, 255 - grey], 4 * i))
    const gray = image.limitSize(image.toGray(rgba, bar.width, bar.height))
    const options: image.TraceOptions = { threshold: image.autoThreshold(gray), invert: false, minSize: 3 }

    const line = image.traceCenterline(gray, options)
    expect(line).toHaveLength(1)
    const [left, top, right, bottom] = bounds(line)
    expect(left).toBeCloseTo((106 * 25.4) / 96, 0)
    expect(right).toBeCloseTo((278 * 25.4) / 96, 0)
    expect(top).toBeCloseTo(25.4, 1)
    expect(bottom).toBeCloseTo(25.4, 1)

    const [x0, y0, x1, y1] = bounds(image.traceOutline(gray, options))
    expect(x0).toBeCloseTo(25.4, 1)
    expect(x1).toBeCloseTo(3 * 25.4, 1)
    expect(y0).toBeCloseTo((86 * 25.4) / 96, 1)
    expect(y1).toBeCloseTo((106 * 25.4) / 96, 1)

    const box = image.imageBounds(gray)
    const placement = { scale: 1, rotationDeg: 0, centerX: box.maxX / 2, centerY: box.maxY / 2 }
    const strokes = image.hatchTone(gray, placement, { angleDeg: 0, spacing: 0.4 }, false)
    expect(strokes.length).toBeGreaterThan(5)
    for (const { x, y } of strokes.flatMap(({ points }) => points)) {
      expect(x).toBeGreaterThan(25)
      expect(x).toBeLessThan(3 * 25.4 + 0.4)
      expect(Math.abs(y - 25.4)).toBeLessThan((10 * 25.4) / 96 + 0.4)
    }
  })
})
