import { describe, expect, test } from 'vitest'
import { applyMatrix } from './matrix'
import { parseLength } from './units'
import { DEFAULT_ASPECT, fitViewBox, parseAspectRatio, parseViewBox, rootSize } from './viewport'

const MM_PER_PX = 25.4 / 96
const TEN = { x: 0, y: 0, width: 10, height: 10 }

/** Corners of the 10 x 10 view box after it is fitted, as [left, top, right, bottom]. */
const fitted = (width: number, height: number, aspect = ''): readonly number[] => {
  const ratio = parseAspectRatio(aspect) ?? DEFAULT_ASPECT
  const matrix = fitViewBox(TEN, { width, height }, ratio)
  const start = applyMatrix(matrix, { x: 0, y: 0 })
  const end = applyMatrix(matrix, { x: 10, y: 10 })
  return [start.x, start.y, end.x, end.y]
}

describe('parseViewBox', () => {
  test.each(['0 0 100 50', '0,0,100,50', ' 0 , 0 100,50 ', '0.0 0.0 100.0 50.0'])('reads %j', (text) => {
    expect(parseViewBox(text)).toEqual({ x: 0, y: 0, width: 100, height: 50 })
  })

  test('keeps an origin that is not zero', () => {
    expect(parseViewBox('-50 -25 100 50')).toEqual({ x: -50, y: -25, width: 100, height: 50 })
  })

  test.each(['', '0 0 100', '0 0 100 50 1', '0 0 100px 50px', '0 0 -100 50', '0 0 0 50', '0 0 100 0', 'none'])(
    'refuses %j',
    (text) => {
      expect(parseViewBox(text)).toBeNull()
    },
  )
})

describe('fitViewBox', () => {
  test('centres the picture and keeps its proportions unless told otherwise', () => {
    expect(fitted(200, 100)).toEqual([50, 0, 150, 100])
    expect(fitted(100, 200)).toEqual([0, 50, 100, 150])
  })

  test.each([
    ['xMinYMin', [0, 0, 100, 100]],
    ['xMidYMid meet', [50, 0, 150, 100]],
    ['xMaxYMax meet', [100, 0, 200, 100]],
    ['xMinYMin slice', [0, 0, 200, 200]],
    ['xMidYMid slice', [0, -50, 200, 150]],
    ['xMidYMax slice', [0, -100, 200, 100]],
    ['none', [0, 0, 200, 100]],
    ['none slice', [0, 0, 200, 100]],
  ])('follows preserveAspectRatio="%s"', (aspect, corners) => {
    expect(fitted(200, 100, aspect)).toEqual(corners)
  })

  test('moves the corner of the view box to the corner of the viewport', () => {
    const matrix = fitViewBox({ x: -50, y: 20, width: 100, height: 100 }, { width: 200, height: 200 }, DEFAULT_ASPECT)
    expect(applyMatrix(matrix, { x: -50, y: 20 })).toEqual({ x: 0, y: 0 })
    expect(applyMatrix(matrix, { x: 0, y: 70 })).toEqual({ x: 100, y: 100 })
  })
})

describe('parseAspectRatio', () => {
  test.each(['', 'xminymin', 'xMinYMin junk', 'defer xMidYMid', 'meet', 'xMinYMin meet meet'])('refuses %j', (text) => {
    expect(parseAspectRatio(text)).toBeNull()
  })
})

describe('rootSize', () => {
  const size = (width: string | null, height: string | null, box = parseViewBox('0 0 100 50')) =>
    rootSize(width === null ? null : parseLength(width), height === null ? null : parseLength(height), box)

  test('is in millimetres and exact when the file is', () => {
    expect(size('210mm', '29.7cm')).toEqual({ width: 210, height: 297 })
  })

  test('falls back to the view box in pixels when a size is missing or a percentage', () => {
    const expected = { width: 100 * MM_PER_PX, height: 50 * MM_PER_PX }
    expect(size(null, null)).toEqual(expected)
    expect(size('100%', '100%')).toEqual(expected)
  })

  test('takes one missing side from the proportions of the view box', () => {
    expect(size('200mm', null)).toEqual({ width: 200, height: 100 })
    expect(size('200mm', '100%')).toEqual({ width: 200, height: 100 })
    expect(size(null, '200mm')).toEqual({ width: 400, height: 200 })
  })

  test('uses the 300 x 150 pixels browsers use when there is nothing to go by', () => {
    expect(size(null, null, null)).toEqual({ width: 300 * MM_PER_PX, height: 150 * MM_PER_PX })
    expect(size('10mm', null, null)).toEqual({ width: 10, height: 150 * MM_PER_PX })
    expect(size(null, '10mm', null)).toEqual({ width: 300 * MM_PER_PX, height: 10 })
  })
})
