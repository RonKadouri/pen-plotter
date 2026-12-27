import { describe, expect, test } from 'vitest'
import type { GrayImage } from '../../core/types'
import type { InkField, TraceOptions } from './ink'
import { cleanInk, inkField } from './ink'

const OPTIONS: TraceOptions = { threshold: 128, invert: false, minSize: 0 }

/** `#` is black, `.` is white. */
const picture = (...rows: readonly string[]): GrayImage => ({
  width: rows[0].length,
  height: rows.length,
  data: Uint8Array.from([...rows.join('')], (mark) => (mark === '#' ? 0 : 255)),
})

/** The field drawn the same way, without its margin. */
const draw = ({ stride, rows, values }: InkField): readonly string[] =>
  Array.from({ length: rows - 2 }, (_, y) =>
    Array.from({ length: stride - 2 }, (_unused, x) => (values[(y + 1) * stride + x + 1] > 0 ? '#' : '.')).join(''),
  )

const cleaned = (minSize: number, ...rows: readonly string[]): readonly string[] =>
  draw(cleanInk(inkField(picture(...rows), OPTIONS), minSize))

describe('inkField', () => {
  const tones: GrayImage = { width: 4, height: 1, data: Uint8Array.from([0, 127, 128, 255]) }

  test('counts pixels darker than the threshold as ink', () => {
    expect(draw(inkField(tones, OPTIONS))).toEqual(['##..'])
    expect(draw(inkField(tones, { ...OPTIONS, threshold: 0 }))).toEqual(['....'])
    expect(draw(inkField(tones, { ...OPTIONS, threshold: 255 }))).toEqual(['###.'])
  })

  test('takes the other side with invert', () => {
    expect(draw(inkField(tones, { ...OPTIONS, invert: true }))).toEqual(['..##'])
  })

  test('is never exactly zero, so every pixel is clearly on one side', () => {
    const ramp: GrayImage = { width: 256, height: 1, data: Uint8Array.from({ length: 256 }, (_, i) => i) }
    for (const threshold of [0, 1, 127.5, 128, 255]) {
      expect(inkField(ramp, { ...OPTIONS, threshold }).values.includes(0)).toBe(false)
    }
  })

  test('mirrors border pixels into the margin, so ink ends exactly on the edge of the picture', () => {
    const { stride, values } = inkField(tones, OPTIONS)
    expect(values[stride]).toBe(-values[stride + 1])
    expect(values[1]).toBe(-values[stride + 1])
    expect(values[4]).toBe(values[stride + 4])
  })

  test('lists where the ink of every row starts and ends', () => {
    const { stride, runs } = inkField(picture('##.#', '....', '.##.'), OPTIONS)
    const cellAt = (x: number, y: number): number => (y + 1) * stride + x + 1
    expect(runs).toEqual([cellAt(0, 0), cellAt(2, 0), cellAt(3, 0), cellAt(4, 0), cellAt(1, 2), cellAt(3, 2)])
  })

  test.each([Number.NaN, -1, 256, Infinity])('refuses a threshold of %f', (threshold) => {
    expect(() => inkField(tones, { ...OPTIONS, threshold })).toThrow(RangeError)
  })

  test.each([Number.NaN, -1])('refuses a smallest size of %f', (minSize) => {
    expect(() => inkField(tones, { ...OPTIONS, minSize })).toThrow(RangeError)
  })
})

describe('cleanInk', () => {
  test('drops marks up to the limit in both directions, and keeps the next larger one', () => {
    expect(cleaned(2, '.......', '.##...#', '.##..#.', '....#..', '.......')).toEqual([
      '.......',
      '......#',
      '.....#.',
      '....#..',
      '.......',
    ])
  })

  test.each([1, 2, 3, 4, 7])('"up to %i pixels" takes a mark of exactly that size too', (size) => {
    const square = (side: number): readonly string[] =>
      Array.from({ length: 12 }, (_, y) => Array.from({ length: 12 }, (_unused, x) => (x >= 2 && x < 2 + side && y >= 2 && y < 2 + side ? '#' : '.')).join(''))
    expect(cleaned(size, ...square(size))).toEqual(square(0))
    expect(cleaned(size, ...square(size + 1))).toEqual(square(size + 1))
  })

  test('keeps everything when the limit is zero', () => {
    const rows = ['#..#', '....', '.#..']
    expect(cleaned(0, ...rows)).toEqual(rows)
  })

  test('finds a mark whose parts first look separate', () => {
    const cup = ['#...#', '#...#', '#####']
    expect(cleaned(4, ...cup)).toEqual(cup)
  })

  test('fills flaws much narrower than the line they are in', () => {
    const solid = Array.from({ length: 8 }, () => '#'.repeat(16))
    const flawed = solid.map((row, y) => (y === 3 || y === 4 ? `${row.slice(0, 7)}.${row.slice(8)}` : row))
    expect(cleaned(0, ...flawed)).toEqual(solid)
  })

  test('keeps the list of runs true when it drops specks and fills flaws', () => {
    const dirty = ['.#....', '......', '.#####', '.##.##', '.#####', '.#####', '.#####']
    const field = cleanInk(inkField(picture(...dirty), OPTIONS), 2)
    expect(draw(field)).toEqual(['......', '......', '.#####', '.#####', '.#####', '.#####', '.#####'])
    expect(field.runs).toEqual(inkField(picture(...draw(field)), OPTIONS).runs)
  })

  describe('with a small drawn loop', () => {
    const loop = ['.......', '.#####.', '.#...#.', '.#...#.', '.#...#.', '.#####.', '.......']

    test('leaves its eye open', () => {
      expect(cleaned(0, ...loop)).toEqual(loop)
    })

    test('leaves its eye open beside a large solid area', () => {
      const thinLines = '#.#.#.#.#.'
      const page = Array.from({ length: 40 }, (_, y) => `${loop[y] ?? '.......'}${thinLines}${'#'.repeat(40)}`)
      expect(cleaned(0, ...page)).toEqual(page)
    })
  })

  test('does not change the field it is given', () => {
    const field = inkField(picture('#..', '...', '..#'), OPTIONS)
    const before = field.values.slice()
    cleanInk(field, 5)
    expect(field.values).toEqual(before)
  })
})
