import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE } from '../core/profile'
import { createDice } from '../geometry/testkit'
import { check, DRY_RUN_FILE, found, specFileFor, withInserted, withLines, withPaper, withProfile } from './fixtures'
import type { Found } from './fixtures'

const inkAt = (line: number, z: number, draw = '10'): Found => found(8, line, 'ink-height', { z, draw })

describe('rule 8: ink at the drawing height only', () => {
  test.each([
    ['a line at the contact height', withLines({ 13: '', 14: 'G1 X90 F1800', 15: '' }), [inkAt(14, 12), inkAt(16, 12)]],
    ['a line half way through the press', withLines({ 13: 'G1 Y95.36 Z11 F600', 14: 'G1 X90 F1800' }), [inkAt(14, 11), inkAt(15, 11)]],
    ['a line pressed harder', withLines({ 13: 'G1 Y96.09 Z9 F600', 14: 'G1 X90 F1800' }), [inkAt(14, 9), inkAt(15, 9)]],
    ['a line that goes down on its way', withLines({ 14: 'G1 X90 Y96.09 Z9 F600' }), [inkAt(14, 9), inkAt(15, 9)]],
    ['a dot that only touches', withLines({ 13: '', 14: '', 15: '' }), [inkAt(16, 12)]],
    ['a dot pressed harder', withLines({ 13: 'G1 Y96.09 Z9 F600', 14: '', 15: 'G1 Y95 Z12 F600' }), [inkAt(16, 9)]],
  ])('%s is refused', (_name, text, expected) => {
    expect(check(text)).toEqual(expect.arrayContaining(expected))
  })

  test('a press or a lift that drags the tip is refused, however it is written', () => {
    const codes = (text: string): readonly string[] => check(text).map(({ line, code }) => `${line}:${code}`)
    expect(codes(withLines({ 13: 'G1 Z10 F600\nG1 Y95.73 F600' }))).toContain('13:ink-height')
    expect(codes(withLines({ 13: 'G1 Y96 Z10 F600' }))).toContain('13:ink-height')
    expect(codes(withLines({ 13: 'G1 X60.2 Y95.73 Z10 F600' }))).toContain('13:ink-height')
    expect(codes(withLines({ 15: '' }))).toContain('16:ink-height')
  })

  test('small steps beside the drawing height add up', () => {
    const steps = Array.from({ length: 5 }, (_, step) => `G1 X${(90 + (step + 1) * 0.02).toFixed(2)}`)
    expect(check(withInserted(15, ...steps))).toEqual([inkAt(18, 12), inkAt(19, 12), inkAt(20, 12)])
  })

  test('the press and the release move the nozzle and not the tip, so they pass: every contact height, offset and lean', () => {
    const dice = createDice(11)
    const pick = (min: number, max: number): number => Math.round(dice.number(min, max) * 100) / 100
    for (let round = 0; round < 3000; round++) {
      const context = withProfile({
        contactZ: round < 2 ? [9, 15][round] : pick(9, 15),
        leanDeg: round % 5 === 0 ? 45 : pick(0, 45),
        penOffset: { x: round % 7 === 0 ? -60 : pick(-60, 40), y: round % 3 === 0 ? 60 : pick(-60, 60) },
      })
      const text = specFileFor(context.profile)
      expect(check(text, context), JSON.stringify(context.profile)).toEqual([])
      const dot = text.split('\n').filter((_, i) => i !== 13).join('\n').replace(/^G1 X[\d.-]+ (Y\S+) F6000$/m, 'G1 X60 $1 F6000')
      expect(check(dot, { ...context, profile: { ...context.profile, penOffset: { ...context.profile.penOffset, x: 0 } } })).toEqual([])
    }
  })

  test('and the same press with 0.1 mm of drag never does', () => {
    const dice = createDice(12)
    for (let round = 0; round < 500; round++) {
      const context = withProfile({ contactZ: Math.round(dice.number(9, 15) * 100) / 100, leanDeg: dice.number(0, 45) })
      const dragged = specFileFor(context.profile).replace(/^G1 Y([\d.]+)( Z\S+ F600)$/m, (_all, y: string, rest: string) => `G1 Y${(Number(y) + 0.1).toFixed(2)}${rest}`)
      expect(check(dragged, context).map(({ code }) => code)).toContain('ink-height')
    }
  })

  test('leaves a dry run alone: nothing touches the paper', () => {
    expect(check(DRY_RUN_FILE)).toEqual([])
  })

  test('the lowest height follows from the contact height', () => {
    const text = withLines({ 13: 'G1 Y96.46 Z7.99 F600' })
    expect(check(text)).toContainEqual(found(8, 13, 'too-low', { z: 7.99, min: 8 }))
    expect(check(text, withProfile({ contactZ: 11 })).map(({ code }) => code)).not.toContain('too-low')
    expect(check(text, withProfile({ contactZ: 13 }))).toContainEqual(found(8, 13, 'too-low', { z: 7.99, min: 9 }))
  })

  test.each([8.99, 15.01, 20])('a profile with contact at %f mm is refused, whatever the file says', (contactZ) => {
    const context = withProfile({ contactZ })
    expect(check(specFileFor(context.profile), context)).toContainEqual(found(8, 0, 'contact-out-of-range', { z: contactZ, min: 9, max: 15 }))
  })
})

describe('rule 11: the tip stays away from the paper clips', () => {
  const clips = (line: number, x: number, max = 170): Found => found(11, line, 'tip-at-clips', { x, min: 10, max })
  const lineFrom = (x: number, to: number): string => withLines({ 11: `G1 X${x} Y95 F6000`, 14: `G1 X${to} Y95.73 F1800` })

  test('from one edge of what they leave free to the other is allowed', () => {
    expect(check(lineFrom(10, 170))).toEqual([])
  })

  test('drawing past it is refused', () => {
    expect(check(lineFrom(10, 170.02))).toEqual([14, 15, 16, 17, 18].map((line) => clips(line, 170.02)))
    expect(check(lineFrom(9.98, 90))[0]).toEqual(clips(11, 9.98))
  })

  test('so is flying over them, at any height after the pause', () => {
    expect(check(withInserted(17, 'G1 X175 F6000', 'G1 X90'))).toEqual([clips(18, 175), clips(19, 175)])
    expect(check(withInserted(17, 'G1 X9 F6000'))[0]).toEqual(clips(18, 9))
  })

  test('also when the nozzle got there before the pause', () => {
    expect(check(withLines({ 8: 'G1 X5 F600' }))).toEqual([clips(10, 5), clips(11, 5)])
    expect(check(withLines({ 8: 'G1 X5 F600\nG1 X60' }))).toEqual([])
  })

  test('it is the tip that counts, not the nozzle, and the bed, not the sheet', () => {
    const right = withProfile({ penOffset: { x: 5, y: 15 } })
    expect(check(lineFrom(5, 165), right)).toEqual([])
    expect(check(lineFrom(4.9, 90), right)[0]).toEqual(clips(11, 9.9))
    expect(check(lineFrom(9, 90), withPaper({ originX: 2, width: 170 }))[0]).toEqual(clips(11, 9))
  })

  test('on the A1, and on a bed that ends sooner', () => {
    const a1 = withProfile({ printer: 'a1', bed: { x: 256, y: 256 } })
    const paper = { width: 256, height: 240, originX: 0, originY: 0 }
    expect(check(lineFrom(10, 246), { ...a1, paper })).toEqual([])
    expect(check(lineFrom(10, 246.1), { ...a1, paper })[0]).toEqual(clips(14, 246.1, 246))
    expect(check(lineFrom(60, 141), withProfile({ bed: { ...DEFAULT_PROFILE.bed, x: 150 } }))[0]).toEqual(clips(14, 141, 140))
  })
})
