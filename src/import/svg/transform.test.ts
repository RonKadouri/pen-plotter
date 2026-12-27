import { describe, expect, test } from 'vitest'
import { applyMatrix } from './matrix'
import type { Matrix } from './matrix'
import { parseCssOrigin, parseCssTransform, parseOriginAttribute, parseTransformAttribute } from './transform'

const BOX = { width: 200, height: 100 }

/** Where the matrix sends (1, 2), rounded so that cos(90 degrees) reads as 0. */
const sends = (matrix: Matrix | null): readonly number[] | null => {
  if (!matrix) return null
  const { x, y } = applyMatrix(matrix, { x: 1, y: 2 })
  return [x, y].map((value) => Math.round(value * 1e6) / 1e6 + 0)
}

describe('parseTransformAttribute', () => {
  test.each([
    ['matrix(1 2 3 4 5 6)', [12, 16]],
    ['translate(10 20)', [11, 22]],
    ['translate(10)', [11, 2]],
    ['translate(50-10)', [51, -8]],
    ['scale(2)', [2, 4]],
    ['scale(2,3)', [2, 6]],
    ['rotate(90)', [-2, 1]],
    ['rotate(90 10 10)', [18, 1]],
    ['skewX(45)', [3, 2]],
    ['skewY(45)', [1, 3]],
  ])('reads %s', (text, expected) => {
    expect(sends(parseTransformAttribute(text))).toEqual(expected)
  })

  test('applies several functions from right to left', () => {
    expect(sends(parseTransformAttribute('translate(10 0) scale(2)'))).toEqual([12, 4])
    expect(sends(parseTransformAttribute('scale(2) translate(10 0)'))).toEqual([22, 4])
  })

  test.each(['translate(10 0),scale(2)', 'translate(10 0)scale(2)', ' translate (10,0)\n , scale( 2 ) '])(
    'accepts the separators browsers accept in %j',
    (text) => {
      expect(sends(parseTransformAttribute(text))).toEqual([12, 4])
    },
  )

  test.each(['', '  ', 'none'])('reads %j as no transform', (text) => {
    expect(sends(parseTransformAttribute(text))).toEqual([1, 2])
  })

  test.each([
    'translate(10 0) foo',
    'translate(10 0),, scale(2)',
    ',translate(10 0)',
    'translate(10 0),',
    'scale(2,)',
    'rotate(45 10)',
    'rotate(45deg)',
    'translate(10px, 20px)',
    'translateX(10)',
    'matrix(1 2 3)',
    'translate()',
    'toString(1)',
    'scale(1e999)',
  ])('refuses %j as a whole, as browsers do', (text) => {
    expect(parseTransformAttribute(text)).toBeNull()
  })
})

describe('parseCssTransform', () => {
  test.each([
    ['translate(10px, 20px)', [11, 22]],
    ['translate(1in)', [97, 2]],
    ['translate(0, 25.4mm)', [1, 98]],
    ['translate(50%, 50%)', [101, 52]],
    ['translateX(10px) translateY(5px)', [11, 7]],
    ['scale(2, 3)', [2, 6]],
    ['scale(200%)', [2, 4]],
    ['scaleX(2) scaleY(3)', [2, 6]],
    ['rotate(90deg)', [-2, 1]],
    ['rotate(0.25turn)', [-2, 1]],
    ['rotate(100grad)', [-2, 1]],
    ['rotate(1.5707963267949rad)', [-2, 1]],
    ['rotate(0)', [1, 2]],
    ['skewX(45deg)', [3, 2]],
    ['skewY(45deg)', [1, 3]],
    ['skew(45deg)', [3, 2]],
    ['matrix(1, 2, 3, 4, 5, 6)', [12, 16]],
    ['TRANSLATEX(10PX)', [11, 2]],
    ['translate(10px,0)scale(2)', [12, 4]],
    ['none', [1, 2]],
  ])('reads %s', (text, expected) => {
    expect(sends(parseCssTransform(text, BOX))).toEqual(expected)
  })

  test.each([
    ['translate3d(10px, 50%, 7px)', [11, 52]],
    ['translateZ(0) translate(10px)', [11, 2]],
    ['scale3d(2, 3, 4)', [2, 6]],
    ['scaleZ(5)', [1, 2]],
    ['rotateZ(90deg)', [-2, 1]],
  ])('reads %s, because it stays in the plane of the paper', (text, expected) => {
    expect(sends(parseCssTransform(text, BOX))).toEqual(expected)
  })

  test.each([
    'translate(10, 20)',
    'rotate(45)',
    'translate(10px 20px)',
    'translate(10px), scale(2)',
    'translate (10px)',
    'matrix(1, 0, 0, 1, 5px, 6px)',
    'rotate(45deg, 1px, 1px)',
    'rotate3d(1, 0, 0, 45deg)',
    'translate3d(10px, 20px)',
    'translate3d(10px, 20px, 30%)',
    'translateZ(10%)',
    'translate(calc(1px + 2px))',
    'toString(1)',
    'bogus',
    '',
  ])('refuses %j as a whole, as browsers do', (text) => {
    expect(parseCssTransform(text, BOX)).toBeNull()
  })
})

describe('the pivot of a transform', () => {
  test.each([
    ['0 0', [0, 0]],
    ['10px 20px', [10, 20]],
    ['0 20px', [0, 20]],
    ['50% 50%', [100, 50]],
    ['10px', [10, 50]],
    ['center', [100, 50]],
    ['left bottom', [0, 100]],
    ['top right', [200, 0]],
    ['center left', [0, 50]],
    ['top', [100, 0]],
    ['right 10px', [200, 10]],
    ['10px top', [10, 0]],
    ['10px 20px 5px', [10, 20]],
  ])('is written the same way in CSS and as an attribute in %s', (text, [x, y]) => {
    expect(parseCssOrigin(text, BOX)).toEqual({ x, y })
    expect(parseOriginAttribute(text, BOX)).toEqual({ x, y })
  })

  test.each(['', 'middle', '10px 20px 30px 40px', 'left right', 'top bottom', '10px,20px', '10px 20px deep'])(
    'makes no sense as %j',
    (text) => {
      expect(parseCssOrigin(text, BOX)).toBeNull()
      expect(parseOriginAttribute(text, BOX)).toBeNull()
    },
  )

  test.each(['top 10px', '10px left'])('only swaps its sides when both are words, unlike in %j', (text) => {
    expect(parseCssOrigin(text, BOX)).toBeNull()
  })

  test.each(['10 20', '10', '10px 20', '10px 20px 5'])('needs units in CSS but not as an attribute in %j', (text) => {
    expect(parseCssOrigin(text, BOX)).toBeNull()
    expect(parseOriginAttribute(text, BOX)).toMatchObject({ x: 10 })
  })
})
