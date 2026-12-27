import { describe, expect, test } from 'vitest'
import { dryRunLift, raiseHeights } from './dryRun'

const LIFT = 10

describe('dryRunLift', () => {
  test.each([
    { travelZ: 16, drawZ: 10, lift: 10 },
    { travelZ: 20, drawZ: 10, lift: 10 },
    // In floating point these two are a hair more than 10 mm apart.
    { travelZ: 16.1, drawZ: 6.1, lift: 10 },
    { travelZ: 20.01, drawZ: 10, lift: 11 },
    { travelZ: 23.15, drawZ: 8.72, lift: 15 },
  ])('is $lift mm for a pen that travels at $travelZ and draws at $drawZ, so it draws above its travel height', ({ travelZ, drawZ, lift }) => {
    expect(dryRunLift({ travelZ, drawZ })).toBe(lift)
  })
})

describe('raiseHeights', () => {
  test.each([
    ['G1 Z30 F600', 'G1 Z40 F600'],
    ['G0 Z16', 'G0 Z26'],
    ['G1 Y95.73 Z10.07 F600', 'G1 Y95.73 Z20.07 F600'],
    ['G1 X60 Y95 F6000', 'G1 X60 Y95 F6000'],
    ['G1 Z-3.5', 'G1 Z6.5'],
    ['G1 Z-10', 'G1 Z0'],
    ['G1 Z.5', 'G1 Z10.5'],
    ['G1 Z30 F600 ; lift to Z30', 'G1 Z40 F600 ; lift to Z30'],
  ])('%s becomes %s', (before, after) => {
    expect(raiseHeights(before, LIFT)).toBe(after)
  })

  test.each([
    ['g1 z30', 'g1 z40'],
    ['G01 Z30', 'G01 Z40'],
    ['G00Z30F600', 'G00Z40F600'],
    ['G 1 Z30', 'G 1 Z40'],
    ['  G1\tZ30', '  G1\tZ40'],
    ['G1 Z 30', 'G1 Z 40'],
    ['G1 Z+30', 'G1 Z+40'],
    ['G1 Z30.', 'G1 Z40.'],
    ['G1 Z030.250', 'G1 Z40.250'],
    ['G1 Z30.125', 'G1 Z40.125'],
    ['G1 Z-0', 'G1 Z10'],
  ])('finds the height however it is spelled, and keeps the spelling: %j', (before, after) => {
    expect(raiseHeights(before, LIFT)).toBe(after)
  })

  test.each(['; G1 Z30', 'G28 Z30', 'M104 Z30', 'G10 Z30', 'G11 Z30', 'G92 Z30', 'N5 G1 Z30', 'Z30', ''])(
    'leaves %j alone, it is not a G0 or G1 line',
    (line) => {
      expect(raiseHeights(line, LIFT)).toBe(line)
    },
  )

  test.each([
    ...['G1 Z', 'G1 Z.', 'G1 Z-', 'G1 Z- 5', 'G1 Z--5', 'G1 Z+-5', 'G1 Z5-3'],
    ...['G1 Z10..5', 'G1 Z1.2.3', 'G1 Z.0.', 'G1 Z1.0.', 'G1 Z{contactZ}', 'G1 Z\uff15'],
  ])('does not turn %j into a height the safety check would accept', (line) => {
    expect(raiseHeights(line, LIFT)).toBe(line)
  })

  test('keeps a broken line broken', () => {
    expect(raiseHeights('G1 Z1 0', LIFT)).toBe('G1 Z11 0')
    expect(raiseHeights('G1 Z1e1', LIFT)).toBe('G1 Z11e1')
    expect(raiseHeights('G1 Z1,5', LIFT)).toBe('G1 Z11,5')
    expect(raiseHeights('G1 Z5 Z6', LIFT)).toBe('G1 Z15 Z16')
  })

  test('raises by as much as it is told', () => {
    expect(raiseHeights('G1 Z8.72 F600', 15)).toBe('G1 Z23.72 F600')
  })

  test('works line by line', () => {
    expect(raiseHeights('G28\nG1 Z30\n; Z5\nG1 Z16\n', LIFT)).toBe('G28\nG1 Z40\n; Z5\nG1 Z26\n')
  })
})
