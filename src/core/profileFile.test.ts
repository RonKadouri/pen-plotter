import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE, defaultProfile } from './profile'
import { checkProfile, parseProfile, serializeProfile } from './profileFile'

const saved = { measuredAt: null, profile: DEFAULT_PROFILE }

const fileWith = (changes: Readonly<Record<string, unknown>>): string =>
  serializeProfile({ measuredAt: null, profile: { ...DEFAULT_PROFILE, ...changes } })

test('the default profile passes its own checks', () => {
  expect(checkProfile(DEFAULT_PROFILE)).toEqual([])
})

describe('profile files', () => {
  test('survive a save and a load unchanged', () => {
    expect(parseProfile(serializeProfile(saved))).toEqual({ ok: true, saved })
  })

  test('keep the date the offsets were measured', () => {
    const result = parseProfile(serializeProfile({ ...saved, measuredAt: '2026-12-25' }))
    expect(result).toMatchObject({ ok: true, saved: { measuredAt: '2026-12-25' } })
  })

  test('are read to a hundredth, the finest the printer is told', () => {
    const result = parseProfile(fileWith({ contactZ: 0.1 + 0.2 + 11.7, leanDeg: 20.004, penOffset: { x: -0.001, y: 15.126 } }))
    expect(result).toMatchObject({ ok: true, saved: { profile: { contactZ: 12, leanDeg: 20, penOffset: { x: 0, y: 15.13 } } } })
  })

  test('from before there was a choice of printers are for the A1 mini', () => {
    const { printer: _dropped, ...older } = DEFAULT_PROFILE
    const text = JSON.stringify({ app: 'pen-plotter', version: 1, measuredAt: null, profile: older })
    expect(parseProfile(text)).toEqual({ ok: true, saved: { measuredAt: null, profile: DEFAULT_PROFILE } })
  })

  describe('from when the end of the file had a fixed place for the bed', () => {
    const oldEnd = (y: number): string => `G1 Z40 F600      ; lift
G1 Y${y} F6000    ; bring the bed forward
M400             ; wait for moves to finish
M104 S0
M140 S0
M106 P1 S0`

    test.each([
      ['a1-mini', 170],
      ['a1', 246],
    ] as const)('get the end that follows the bed, on the %s', (printer, y) => {
      const profile = { ...defaultProfile(printer), bed: { x: 100, y: 120 } }
      expect(parseProfile(serializeProfile({ measuredAt: null, profile: { ...profile, endTemplate: oldEnd(y) } }))).toEqual({ ok: true, saved: { measuredAt: null, profile } })
    })

    test.each([oldEnd(160), oldEnd(170).replace('M400', 'M400 '), `${oldEnd(170)}\n; mine`, oldEnd(246)])('keep an end that was edited: %#', (endTemplate) => {
      expect(parseProfile(fileWith({ endTemplate }))).toMatchObject({ ok: true, saved: { profile: { endTemplate } } })
    })
  })

  test('for the A1 have its whole bed', () => {
    const saved = { measuredAt: null, profile: defaultProfile('a1') }
    expect(parseProfile(serializeProfile(saved))).toEqual({ ok: true, saved })
  })

  test('are refused when the text is not JSON', () => {
    expect(parseProfile('not a profile')).toEqual({ ok: false, issues: [{ field: '', code: 'not-json' }] })
  })

  test('are refused when they come from another program', () => {
    expect(parseProfile('{"app":"other","version":1}').ok).toBe(false)
  })

  test.each([
    ['a bed larger than the A1 mini', { bed: { x: 256, y: 256 } }, 'bed.x'],
    ['a bed larger than the A1', { printer: 'a1', bed: { x: 257, y: 256 } }, 'bed.x'],
    ['a printer nobody knows', { printer: 'x1' }, 'printer'],
    ['a contact height no pen could have', { contactZ: 0 }, 'contactZ'],
    ['a drawing speed over 60 mm/s', { drawSpeed: 90 }, 'drawSpeed'],
    ['a travel speed over 150 mm/s', { travelSpeed: 500 }, 'travelSpeed'],
    ['an empty start template', { startTemplate: '  ' }, 'startTemplate'],
  ])('are refused with %s', (_name, changes, field) => {
    const result = parseProfile(fileWith(changes))
    expect(result.ok).toBe(false)
    expect(!result.ok && result.issues.map((issue) => issue.field)).toContain(field)
  })

  test('are refused when a number is missing', () => {
    const { contactZ: _dropped, ...rest } = DEFAULT_PROFILE
    const text = JSON.stringify({ app: 'pen-plotter', version: 1, measuredAt: null, profile: rest })
    expect(parseProfile(text)).toMatchObject({ ok: false, issues: [{ field: 'contactZ' }] })
  })
})

describe('files from when every height could be set', () => {
  const OLD_HEIGHTS = { drawZ: 9.2, travelZ: 21, minZ: 6 }

  test('load with the contact height they hold, and the other heights follow from it', () => {
    const result = parseProfile(fileWith({ contactZ: 12.6, ...OLD_HEIGHTS }))
    expect(result).toEqual({ ok: true, saved: { measuredAt: null, profile: { ...DEFAULT_PROFILE, contactZ: 12.6 } } })
  })

  test.each([5, 8.99, 15.01, 25])('with contact at %f mm load, and are refused for drawing until the height is put right', (contactZ) => {
    const result = parseProfile(fileWith({ contactZ, penOffset: { x: 1, y: 14 }, ...OLD_HEIGHTS }))
    expect(result).toMatchObject({ ok: true, saved: { profile: { contactZ, penOffset: { x: 1, y: 14 } } } })
    expect(result.ok && checkProfile(result.saved.profile)).toEqual([{ field: 'contactZ', code: 'contact-out-of-range' }])
  })

  test.each([9, 15])('with contact at %f mm are fine as they are', (contactZ) => {
    expect(checkProfile({ ...DEFAULT_PROFILE, contactZ })).toEqual([])
  })
})

test('a profile file keeps the date the contact height was measured, apart from that of the offsets', () => {
  const measured = { measuredAt: null, heightMeasuredAt: '2026-12-25', profile: { ...DEFAULT_PROFILE, contactZ: 11.5 } }
  expect(parseProfile(serializeProfile(measured))).toEqual({ ok: true, saved: measured })
  const saved = parseProfile(serializeProfile({ ...measured, measuredAt: '2026-12-26' }))
  expect(saved).toMatchObject({ ok: true, saved: { measuredAt: '2026-12-26', heightMeasuredAt: '2026-12-25' } })
})
