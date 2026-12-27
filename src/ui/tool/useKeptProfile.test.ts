// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { SavedProfile } from '../../core/profileFile'
import { modelProfile, storedProfile } from './profileStorage'
import { useKeptProfile } from './useKeptProfile'

const MODEL = modelProfile('a1-mini')
const MEASURED: SavedProfile = { measuredAt: '2026-12-25', profile: { ...MODEL.profile, penOffset: { x: 0.8, y: 14.2 } } }

beforeEach(() => window.localStorage.clear())
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const watch = (first: SavedProfile) => renderHook(({ saved }) => useKeptProfile(saved), { initialProps: { saved: first } })

describe('useKeptProfile', () => {
  test('writes nothing for somebody who only came to look', () => {
    watch(MODEL)
    expect(window.localStorage).toHaveLength(0)
  })

  test('keeps a change for the next visit', () => {
    const { result, rerender } = watch(MODEL)
    rerender({ saved: MEASURED })
    expect(storedProfile()).toEqual(MEASURED)
    expect(result.current).toBe(true)
  })

  test('does not keep a profile that cannot draw', () => {
    const { rerender } = watch(MEASURED)
    rerender({ saved: { ...MEASURED, profile: { ...MEASURED.profile, contactZ: 20 } } })
    expect(storedProfile()).toEqual(MODEL)
  })

  test('says so when the browser does not keep it', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    const { result, rerender } = watch(MODEL)
    rerender({ saved: MEASURED })
    expect(result.current).toBe(false)
  })
})
