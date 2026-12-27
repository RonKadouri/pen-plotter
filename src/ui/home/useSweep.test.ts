// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { useSweep } from './useSweep'

const wantLessMotion = (isWanted: boolean): void => {
  vi.stubGlobal('matchMedia', () => ({ matches: isWanted }))
}
const pass = (seconds: number): void => act(() => void vi.advanceTimersByTime(seconds * 1000))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  wantLessMotion(false)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('useSweep', () => {
  test('waits at the start until there is something to show', () => {
    const { result } = renderHook(() => useSweep(false, 60))
    pass(5)
    expect(result.current[0]).toBe(0)
  })

  test('sweeps up to its resting place and stays there', () => {
    const { result } = renderHook(() => useSweep(true, 60))

    pass(0.9)
    expect(result.current[0]).toBeGreaterThan(5)
    expect(result.current[0]).toBeLessThan(60)

    pass(3)
    expect(result.current[0]).toBe(60)
  })

  test('lets go the moment a hand takes over', () => {
    const { result } = renderHook(() => useSweep(true, 60))
    pass(0.5)

    act(() => result.current[1](12))
    pass(3)

    expect(result.current[0]).toBe(12)
  })

  test('is simply at rest when less motion is wanted', () => {
    wantLessMotion(true)
    const { result } = renderHook(() => useSweep(true, 60))
    expect(result.current[0]).toBe(60)
  })
})
