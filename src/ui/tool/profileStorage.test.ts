import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE, defaultProfile } from '../../core/profile'
import { serializeProfile } from '../../core/profileFile'
import { changePrinter, keepProfile, storedProfile } from './profileStorage'

const memory = (): Pick<Storage, 'getItem' | 'setItem'> => {
  const values = new Map<string, string>()
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => void values.set(key, value) }
}

const refusing: Pick<Storage, 'getItem' | 'setItem'> = {
  getItem: () => {
    throw new DOMException('denied', 'SecurityError')
  },
  setItem: () => {
    throw new DOMException('full', 'QuotaExceededError')
  },
}

const MODEL = { measuredAt: null, profile: DEFAULT_PROFILE }

describe('the profile kept in the browser', () => {
  test('comes back as it was', () => {
    const storage = memory()
    const saved = { measuredAt: '2026-12-25', profile: { ...DEFAULT_PROFILE, penOffset: { x: 0.8, y: 14.2 } } }

    expect(keepProfile(saved, () => storage)).toBe(true)
    expect(storedProfile(() => storage)).toEqual(saved)
  })

  test('is the model’s own when nothing was kept', () => {
    expect(storedProfile(memory)).toEqual(MODEL)
  })

  test.each(['{', '{"app":"pen-plotter","version":1,"measuredAt":null,"profile":{}}'])('is the model’s own when what was kept is damaged: %s', (text) => {
    expect(storedProfile(() => ({ ...memory(), getItem: () => text }))).toEqual(MODEL)
  })

  test('says so when the browser refuses to keep it', () => {
    expect(storedProfile(() => refusing)).toEqual(MODEL)
    expect(keepProfile(MODEL, () => refusing)).toBe(false)
  })
})

describe('changing the printer', () => {
  const MEASURED = { measuredAt: '2026-12-25', profile: { ...DEFAULT_PROFILE, penOffset: { x: 0.8, y: 14.2 } } }

  test('starts with the model’s values: a measurement on one printer says nothing about another', () => {
    expect(changePrinter(MEASURED, 'a1', memory)).toEqual({ measuredAt: null, profile: defaultProfile('a1') })
  })

  test('and back gives what was measured there', () => {
    const storage = memory()
    const a1 = changePrinter(MEASURED, 'a1', () => storage)
    keepProfile(a1, () => storage)
    expect(storedProfile(() => storage)).toEqual(a1)
    expect(changePrinter(a1, 'a1-mini', () => storage)).toEqual(MEASURED)
  })

  test('never keeps a profile that is not valid', () => {
    const storage = memory()
    changePrinter({ ...MEASURED, profile: { ...MEASURED.profile, contactZ: 20 } }, 'a1', () => storage)
    expect(storedProfile(() => storage)).toEqual(MODEL)
  })

  test('keeps the last valid measurement when what is typed now is not valid', () => {
    const storage = memory()
    // As it was kept before there was a choice of printer: under one key only.
    storage.setItem('pen-plotter.profile', serializeProfile(MEASURED))
    const a1 = changePrinter({ ...MEASURED, profile: { ...MEASURED.profile, contactZ: 20 } }, 'a1', () => storage)
    keepProfile(a1, () => storage)
    expect(changePrinter(a1, 'a1-mini', () => storage)).toEqual(MEASURED)
  })

  test('works in a browser that keeps nothing', () => {
    expect(changePrinter(MEASURED, 'a1', () => refusing).profile).toEqual(defaultProfile('a1'))
  })
})
