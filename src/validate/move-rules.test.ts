import { describe, expect, test } from 'vitest'
import { check, CONTEXT, found, SPEC_FILE, withInserted, withLines, withPaper, withProfile } from './fixtures'
import type { Found } from './fixtures'
import type { SafetyContext } from './index'

/** The findings of one kind. A file that goes too low or too far may well break another rule with it. */
const only = (code: string, text: string, context: SafetyContext = CONTEXT): readonly Found[] => check(text, context).filter((each) => each.code === code)

describe('rule 8: the lowest height', () => {
  test('is 8 mm itself', () => {
    expect(only('too-low', withLines({ 13: 'G1 Y96.46 Z8 F600' }))).toEqual([])
  })

  test('follows the contact height in the profile', () => {
    expect(only('too-low', SPEC_FILE, withProfile({ contactZ: 14.5 }))).toEqual([found(8, 13, 'too-low', { z: 10, min: 10.5 })])
  })

  test('is never less than 5 mm, whatever the profile says', () => {
    const text = withLines({ 13: 'G1 Y97.7 Z4.99 F600' })
    expect(only('too-low', text, withProfile({ contactZ: 8 }))).toEqual([found(8, 13, 'too-low', { z: 4.99, min: 5 })])
  })
})

describe('a limit with more digits than the file', () => {
  test('of the lowest height lets the height through that it is written as', () => {
    const context = withProfile({ contactZ: 12.004 })
    expect(only('too-low', withLines({ 13: 'G1 Y96.46 Z8 F600', 14: 'G1 X90 Y96.46 F1800' }), context)).toEqual([])
    expect(only('too-low', withLines({ 13: 'G1 Y96.46 Z7.99 F600', 14: 'G1 X90 Y96.46 F1800' }), context)).toEqual([found(8, 13, 'too-low', { z: 7.99, min: expect.closeTo(8.004, 9) })])
  })

  test('never lets the nozzle under 5 mm, not even by rounding', () => {
    const text = withLines({ 13: 'G1 Y97.7 Z4.999 F600' })
    expect(only('too-low', text, withProfile({ contactZ: 9.001 }))).toEqual([found(8, 13, 'too-low', { z: 4.999, min: expect.closeTo(5.001, 9) })])
  })

  test('of the bed lets the place through that it is written as, and nothing past it', () => {
    const context = withProfile({ bed: { x: 169.995, y: 169.996 } })
    expect(check(withLines({ 18: 'G1 X170 Y170 F6000' }), context).filter(({ rule }) => rule === 10)).toEqual([])
    expect(only('nozzle-out-of-bed', withLines({ 18: 'G1 X170.01 F6000' }), context)).toEqual([found(10, 18, 'nozzle-out-of-bed', { axis: 'X', value: 170.01, max: 169.995 })])
  })
})

describe('rule 9: travel stays clear of the paper', () => {
  const low = (line: number, z: number): Found => found(9, line, 'low-travel', { z, min: 16 })
  const ink = (line: number, z: number): Found => found(8, line, 'ink-height', { z, draw: '10' })
  const HAIR_ABOVE_PAPER = 'G1 Y95 Z12.02 F600\nG1 X90 F1800\nG1 Z12'
  const HAIR_UNDER_TRAVEL = 'G1 Z15.99 F600\nG1 X60 Y95 F3000\nG1 Z16 F600'

  test.each<[string, string, Found, Found?]>([
    ['a quick lift from the paper', withLines({ 16: 'G0 Z16 F600' }), low(16, 12)],
    ['a quick descent to the paper', withLines({ 12: 'G0 Z12 F600' }), low(12, 12)],
    ['a slanted descent', withLines({ 12: 'G1 X60.1 Z12 F600' }), low(12, 12)],
    ['a slanted lift', withLines({ 16: 'G1 X90.1 Z16 F600' }), low(16, 12)],
    ['a slanted descent from high up', withLines({ 10: '', 12: 'G1 X80 Z12 F600' }), low(12, 12)],
    ['a descent to the drawing height that corrects y too early', withLines({ 12: '' }), low(13, 10), ink(13, 12)],
    ['a move a hair above the paper', withLines({ 14: HAIR_ABOVE_PAPER, 15: '' }), low(15, 12.02), ink(18, 12)],
    ['a move a hair under the travel height', withLines({ 11: HAIR_UNDER_TRAVEL }), low(12, 15.99)],
  ])('%s is refused', (_name, text, expected, drag) => {
    expect(only('low-travel', text)).toEqual([expected])
    expect(check(text).filter(({ code }) => code !== 'low-travel')).toEqual(drag ? [drag] : [])
  })

  test('a shift of 0.05 mm is a pen that stands still, one of 0.06 mm is not', () => {
    const shiftedTo = (x: number): string => withInserted(15, 'G1 Z13 F600', `G1 X${x}`)
    expect(check(shiftedTo(90.05))).toEqual([])
    expect(check(shiftedTo(90.06))).toEqual([low(17, 13)])
  })

  test('many tiny steps just above the paper add up', () => {
    const steps = Array.from({ length: 5 }, (_, step) => `G1 X${(90 + (step + 1) * 0.02).toFixed(2)}`)
    const text = withInserted(15, 'G1 Z12.5 F600', ...steps)
    expect(check(text)).toEqual([low(19, 12.5), low(20, 12.5), low(21, 12.5)])
  })

  test.each([
    ['touched the paper', 'G1 Z12\nG1 Y95.73 Z10\nG1 Y95 Z12'],
    ['been up at the travel height', 'G1 Z16'],
  ])('the count starts again once the pen has %s', (_name, line) => {
    expect(check(withInserted(15, 'G1 Z13 F600', 'G1 X90.04', line, 'G1 Z13', 'G1 X90.08'))).toEqual([])
  })

  test.each([
    ['neither axis', 'G1 F600', 'G1 X0 Y0'],
    ['only X', 'G1 X0 F600', 'G1 Y0'],
    ['only Y', 'G1 Y0 F600', 'G1 X0'],
  ])('a first way to zero is not taken for no way at all when %s is known', (_name, before, line) => {
    const text = withLines({ 11: before, 12: 'G1 Z14', 13: line, 14: '', 15: '', 16: '' })
    expect(only('low-travel', text)).toEqual([low(13, 14)])
  })

  test('a quick first lift is refused, because nobody knows from where it starts', () => {
    expect(check(withLines({ 7: 'G0 Z30 F600' }))).toEqual([found(9, 7, 'low-travel', { z: '?', min: 16 })])
  })

  test('drawing faster than 60 mm/s is quick movement on the paper', () => {
    expect(check(withLines({ 14: 'G1 X90 F6000' }))).toEqual([
      low(14, 10),
      found(12, 14, 'draw-too-fast', { speed: 100, max: 60 }),
    ])
  })

  test('a lift that slides the tip on the paper is no travel, and rule 8 refuses it', () => {
    expect(check(withLines({ 15: '' }))).toEqual([ink(16, 12)])
  })

  test('heights that were rounded when they were written still count as the contact and travel heights', () => {
    const text = withLines({ 10: 'G1 Z16.12 F600', 12: 'G1 Z12.12 F600', 13: 'G1 Y95.73 Z10.12 F600', 15: 'G1 Y95 Z12.12 F600', 16: 'G1 Z16.12 F600' })
    expect(check(text, withProfile({ contactZ: 12.125 }))).toEqual([])
    expect(check(text.replaceAll('.12 F', '.13 F'), withProfile({ contactZ: 12.125 }))).toEqual([])
  })
})

describe('rule 10: the nozzle stays over the bed', () => {
  test.each([
    ['X', 'G1 X-0.01 F6000', -0.01],
    ['X', 'G1 X180.01 F6000', 180.01],
    ['Y', 'G1 Y-3 F6000', -3],
    ['Z', 'G1 Z180.5 F600', 180.5],
  ])('%s: %s is refused', (axis, line, value) => {
    expect(only('nozzle-out-of-bed', withInserted(17, line, 'G1 X90 Y95 Z40 F600'))).toEqual([
      found(10, 18, 'nozzle-out-of-bed', { axis, value, max: 180 }),
    ])
  })

  test('the edges belong to the bed', () => {
    expect(only('nozzle-out-of-bed', withInserted(17, 'G1 X0 Y0 F6000', 'G1 X180 Y180', 'G1 Z180'))).toEqual([])
  })

  test('reports every axis that is out', () => {
    expect(only('nozzle-out-of-bed', withLines({ 18: 'G1 X200 Y200 F6000' }))).toEqual([
      found(10, 18, 'nozzle-out-of-bed', { axis: 'X', value: 200, max: 180 }),
      found(10, 18, 'nozzle-out-of-bed', { axis: 'Y', value: 200, max: 180 }),
    ])
  })

  test.each(['X', 'Y'])('a smaller bed is respected along %s, a larger one is not believed', (axis) => {
    const past = (max: number): Found => found(10, 18, 'nozzle-out-of-bed', { axis, value: 181, max })
    const text = withLines({ 18: `G1 ${axis}181 F6000` })
    expect(only('nozzle-out-of-bed', text, withProfile({ bed: { x: 170, y: 170 } }))).toEqual([past(170)])
    expect(only('nozzle-out-of-bed', text, withProfile({ bed: { x: 256, y: 256 } }))).toEqual([past(180)])
  })

  test('the A1 ends at 256 mm on every axis', () => {
    const a1 = withProfile({ printer: 'a1', bed: { x: 256, y: 256 } })
    expect(only('nozzle-out-of-bed', withInserted(17, 'G1 X256 Y256 F6000', 'G1 Z256'), a1)).toEqual([])
    for (const axis of ['X', 'Y', 'Z']) {
      expect(only('nozzle-out-of-bed', withInserted(17, `G1 ${axis}256.01 F600`, 'G1 X90 Y95 Z40 F600'), a1)).toEqual([found(10, 18, 'nozzle-out-of-bed', { axis, value: 256.01, max: 256 })])
    }
  })
})

describe('rule 11: the tip stays on the sheet', () => {
  test('a line along the very edge, from clip to clip, is allowed', () => {
    const text = withLines({
      11: 'G1 X10 Y15 F6000',
      13: 'G1 Y15.73 Z10 F600',
      14: 'G1 X170 Y15.73 F1800',
      15: 'G1 Y15 Z12 F600',
    })
    expect(check(text)).toEqual([])
  })

  test.each([
    ['past the left edge', { originX: 60.03 }, { x: -0.03, y: 80 }],
    ['past the right edge', { width: 59.97 }, { x: 60, y: 80 }],
    ['past the front edge', { originY: 80.03 }, { x: 60, y: -0.03 }],
    ['past the back edge', { height: 79.97 }, { x: 60, y: 80 }],
  ])('%s is refused', (_name, paper, values) => {
    expect(check(SPEC_FILE, withPaper(paper))[0]).toEqual(found(11, 12, 'tip-off-paper', values))
  })

  test.each([{ originX: 60.02 }, { width: 90 - 0.02 }, { originY: 80.02 }, { height: 80 - 0.015 }])(
    'a hundredth or two over the edge is rounding: %o',
    (paper) => {
      expect(check(SPEC_FILE, withPaper(paper))).toEqual([])
    },
  )

  test('the bed is a limit too, on a sheet that hangs over it', () => {
    const text = withLines({ 11: 'G1 X60 Y10 F6000', 13: '', 14: '', 15: '' })
    const paper = withPaper({ height: 210, originY: -20 })
    expect(check(text, paper)[0]).toEqual(found(11, 12, 'tip-off-paper', { x: 60, y: 15 }))
  })

  test('a place that rounds to zero is shown as 0 and not as -0', () => {
    const [first] = check(SPEC_FILE, withPaper({ originX: 60.004, originY: 81 }))
    expect(first).toEqual(found(11, 12, 'tip-off-paper', { x: 0, y: -1 }))
  })

  test('the pen offset counts: the nozzle may be on the sheet while the tip is not', () => {
    const farRight = withProfile({ penOffset: { x: 95, y: 15 } })
    expect(check(SPEC_FILE, farRight)[0]).toEqual(found(11, 14, 'tip-off-paper', { x: 185, y: 80 }))
  })

  test('a slanted plunge is judged from the place where it lands', () => {
    const text = withLines({ 11: 'G1 X10 Y95 F6000', 12: '', 13: 'G1 X60 Y95.73 Z10 F600' })
    expect(check(text, withPaper({ originX: 50, width: 100 }))).toContainEqual(
      found(11, 13, 'tip-off-paper', { x: -6.71, y: 80.49 }),
    )
  })

  test('gliding down onto the sheet from beside it is judged from the first thousandth of a millimetre', () => {
    const text = withLines({ 11: 'G1 X10 Y95 F6000\nG1 Z12.0051001 F600', 12: 'G1 X60 Z12', 13: '', 14: '', 15: '' })
    expect(check(text, withPaper({ originX: 50, width: 100 }))).toContainEqual(
      found(11, 13, 'tip-off-paper', { x: -40, y: 80 }),
    )
  })

  test.each(['G1 X60 F6000', 'G1 Y95 F6000'])('touching the paper after only %s is refused', (line) => {
    const text = withLines({ 11: line, 13: '', 14: '', 15: '' })
    expect(check(text)[0]).toEqual(found(11, 12, 'position-unknown'))
  })

  test('touching the paper from an unknown height is refused', () => {
    expect(check(withLines({ 7: '', 10: '' }))).toContainEqual(found(11, 12, 'position-unknown'))
  })
})

describe('rule 12: speed', () => {
  test('exactly the limit is allowed, and so is the slowest pen', () => {
    expect(check(withLines({ 11: 'G1 X60 Y95 F9000', 14: 'G1 X90 Y95.73 F3600' }))).toEqual([])
    expect(check(withLines({ 14: 'G1 X90 Y95.73 F60' }))).toEqual([])
  })

  test('is remembered from line to line', () => {
    const text = withLines({ 13: 'G1 Y95.73 Z10 F600\nG1 F4000', 14: 'G1 X90 Y95.73' })
    expect(check(text)).toContainEqual(found(12, 15, 'draw-too-fast', { speed: 66.67, max: 60 }))
  })

  test('has the lower limit for landing and lifting too, even straight up or down', () => {
    const tooFast = (line: number): Found => found(12, line, 'draw-too-fast', { speed: 100, max: 60 })
    expect(check(withLines({ 12: 'G1 Z12 F6000' }))).toEqual([tooFast(12)])
    expect(check(withLines({ 16: 'G1 Z16 F6000' }))).toEqual([tooFast(16)])
    expect(check(withLines({ 12: 'G1 Z12.5 F6000\nG1 Z12 F600' }))).toEqual([])
  })

  test('from an unknown height the lower limit holds, because the pen may be on the paper', () => {
    expect(check(withLines({ 7: 'G1 Z30 F3600' }))).toEqual([])
    expect(check(withLines({ 7: 'G1 Z30 F3660' }))).toEqual([found(12, 7, 'travel-too-fast', { speed: 61, max: 60 })])
  })

  test.each(['G1 Z30', 'G1 Z30 F0', 'G1 Z30 F-600'])('has to be known and above zero: %s', (line) => {
    expect(check(withLines({ 7: line }))).toEqual([found(12, 7, 'speed-missing')])
  })

  test('of zero does not mean: go on as before', () => {
    expect(check(withLines({ 14: 'G1 X90 Y95.73 F0' }))).toEqual([found(12, 14, 'speed-missing')])
  })
})
