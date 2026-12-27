import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE, defaultProfile } from '../../core/profile'
import type { Calibration } from './calibrationBasis'
import { keepCalibration, storedCalibrations } from './calibrationStorage'

const memory = (entries: readonly (readonly [string, string])[] = []): Pick<Storage, 'getItem' | 'setItem'> => {
  const values = new Map(entries)
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => void values.set(key, value) }
}

const KEY = 'pen-plotter.calibration.a1-mini'
const RECORD: Calibration = { paper: { width: 105, height: 148, originX: 38, originY: 1 }, profile: DEFAULT_PROFILE, measured: { dotX: 54.8 } }

/** The text of a kept record, with something changed in it. */
function kept(change: (record: Record<string, unknown>) => unknown): string {
  const storage = memory()
  keepCalibration(RECORD, () => storage)
  return JSON.stringify(change(JSON.parse(storage.getItem(KEY) ?? '{}') as Record<string, unknown>))
}

describe('the calibration file that is being measured', () => {
  test('comes back as it was, for each printer', () => {
    const storage = memory()
    const a1: Calibration = { ...RECORD, profile: defaultProfile('a1'), measured: {} }
    expect(keepCalibration(RECORD, () => storage)).toBe(true)
    expect(keepCalibration(a1, () => storage)).toBe(true)
    expect(storedCalibrations(() => storage)).toEqual({ 'a1-mini': RECORD, a1 })
  })

  test('is unknown on a first visit', () => {
    expect(storedCalibrations(memory)).toEqual({})
  })

  test.each([
    ['cut off', '{"paper":'],
    ['not an object', '7'],
    ['without a sheet', kept(({ profile, measured }) => ({ profile, measured }))],
    ['with a sheet far off the bed', kept((record) => ({ ...record, paper: { ...RECORD.paper, originX: 999 } }))],
    ['with a damaged profile', kept((record) => ({ ...record, profile: '{}' }))],
    ['with a dot that is not a number', kept((record) => ({ ...record, measured: { dotX: 'left' } }))],
    ['from before the heights were fixed', kept(({ paper, profile, measured }) => ({ paper, profile, measured }))],
    ['of another printer', kept((record) => ({ ...record, profile: JSON.stringify({ app: 'pen-plotter', version: 1, measuredAt: null, profile: defaultProfile('a1') }) }))],
  ])('is unknown when what was kept is %s', (_name, text) => {
    expect(storedCalibrations(() => memory([[KEY, text]]))).toEqual({})
  })

  test('says so when the browser refuses to keep it', () => {
    const refuse = (): never => {
      throw new DOMException('denied', 'SecurityError')
    }
    expect(storedCalibrations(refuse)).toEqual({})
    expect(keepCalibration(RECORD, refuse)).toBe(false)
  })
})
