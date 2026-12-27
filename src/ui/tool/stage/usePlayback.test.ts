// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { usePlayback } from './usePlayback'

const FRAME_MS = 16

beforeEach(() => void vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] }))
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const pass = (seconds: number): void => act(() => void vi.advanceTimersByTime(seconds * 1000))

describe('usePlayback', () => {
  test('starts with the finished drawing', () => {
    const { result } = renderHook(() => usePlayback(60))

    expect(result.current).toMatchObject({ seconds: 60, isPlaying: false, isAtEnd: true })
  })

  test('plays from the beginning and stops at the end', () => {
    const { result } = renderHook(() => usePlayback(6))

    act(() => result.current.toggle())
    pass(FRAME_MS / 1000)
    expect(result.current.isPlaying).toBe(true)
    expect(result.current.seconds).toBeLessThan(0.1)

    pass(3)
    expect(result.current.seconds).toBeGreaterThan(2.5)
    expect(result.current.seconds).toBeLessThan(3.5)

    pass(4)
    expect(result.current).toMatchObject({ seconds: 6, isPlaying: false, isAtEnd: true })
  })

  test('runs a long drawing in seconds, not in its real time', () => {
    const { result } = renderHook(() => usePlayback(3600))

    act(() => result.current.toggle())
    pass(13)

    expect(result.current.isAtEnd).toBe(true)
  })

  test('pauses where it is and goes on from there', () => {
    const { result } = renderHook(() => usePlayback(10))
    act(() => result.current.toggle())
    pass(4)
    act(() => result.current.toggle())
    const { seconds } = result.current

    pass(5)
    expect(result.current).toMatchObject({ seconds, isPlaying: false })

    act(() => result.current.toggle())
    pass(1)
    expect(result.current.seconds).toBeGreaterThan(seconds + 0.8)
  })

  test('moving the slider stops the run', () => {
    const { result } = renderHook(() => usePlayback(10))
    act(() => result.current.toggle())
    pass(1)

    act(() => result.current.seek(7))
    pass(1)

    expect(result.current).toMatchObject({ seconds: 7, isPlaying: false, isAtEnd: false })
  })

  test('a new file at the end stays at its end', () => {
    const { result, rerender } = renderHook(({ duration }) => usePlayback(duration), { initialProps: { duration: 10 } })

    rerender({ duration: 25 })

    expect(result.current).toMatchObject({ seconds: 25, isAtEnd: true })
  })

  test('a new file is shown finished, and plays at the first press', () => {
    const { result, rerender } = renderHook(({ duration }) => usePlayback(duration), { initialProps: { duration: 400 } })
    act(() => result.current.seek(359))

    rerender({ duration: 14 })
    expect(result.current).toMatchObject({ seconds: 14, isPlaying: false, isAtEnd: true })

    act(() => result.current.toggle())
    pass(1)
    expect(result.current.isPlaying).toBe(true)
    expect(result.current.seconds).toBeLessThan(2)
  })

  test('a new file stops the run of the one before it', () => {
    const { result, rerender } = renderHook(({ duration }) => usePlayback(duration), { initialProps: { duration: 10 } })
    act(() => result.current.toggle())
    pass(2)

    rerender({ duration: 25 })
    pass(1)
    expect(result.current).toMatchObject({ seconds: 25, isPlaying: false, isAtEnd: true })
  })

  test('a shorter file never shows a moment past its end', () => {
    const { result, rerender } = renderHook(({ duration }) => usePlayback(duration), { initialProps: { duration: 10 } })
    act(() => result.current.seek(8))

    rerender({ duration: 5 })

    expect(result.current.seconds).toBe(5)
  })
})
