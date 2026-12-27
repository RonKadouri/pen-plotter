// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createTicker, type Ticker } from './ticker'

let scrollTo: (isIntersecting: boolean) => void = () => undefined
let isWatching = false
let ticker: Ticker | null = null

class FakeObserver {
  constructor(report: (entries: readonly { readonly isIntersecting: boolean }[]) => void) {
    scrollTo = (isIntersecting) => report([{ isIntersecting }])
  }
  observe(): void {
    isWatching = true
  }
  disconnect(): void {
    isWatching = false
  }
}

const hideTab = (isHidden: boolean): void => {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(isHidden)
  document.dispatchEvent(new Event('visibilitychange'))
}

const startTicker = (): { readonly steps: number[] } => {
  const steps: number[] = []
  ticker = createTicker(document.body, (seconds) => steps.push(seconds))
  ticker.start()
  return { steps }
}

const frames = (count: number): void => {
  for (let i = 0; i < count; i += 1) vi.advanceTimersToNextFrame()
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  vi.stubGlobal('IntersectionObserver', FakeObserver)
})
afterEach(() => {
  ticker?.dispose()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('createTicker', () => {
  test('does nothing until it is started', () => {
    const steps: number[] = []
    ticker = createTicker(document.body, (seconds) => steps.push(seconds))
    frames(3)
    expect(steps).toEqual([])
  })

  test('starts at nothing and then counts the time between frames', () => {
    const { steps } = startTicker()
    frames(4)
    expect(steps[0]).toBe(0)
    expect(steps.slice(1).every((step) => step > 0.01 && step < 0.02)).toBe(true)
  })

  test('stops and goes on without catching up', () => {
    const { steps } = startTicker()
    frames(2)
    ticker?.stop()
    vi.advanceTimersByTime(5000)
    expect(steps).toHaveLength(2)

    ticker?.start()
    frames(1)
    expect(steps[2]).toBe(0)
  })

  test('rests while it is scrolled away or its tab is in the back', () => {
    const { steps } = startTicker()
    frames(1)

    scrollTo(false)
    vi.advanceTimersByTime(1000)
    expect(steps).toHaveLength(1)

    hideTab(true)
    scrollTo(true)
    vi.advanceTimersByTime(1000)
    expect(steps).toHaveLength(1)

    hideTab(false)
    frames(1)
    expect(steps).toHaveLength(2)
  })

  test('leaves nothing behind', () => {
    const { steps } = startTicker()
    expect(isWatching).toBe(true)

    ticker?.dispose()
    hideTab(false)
    frames(2)

    expect(isWatching).toBe(false)
    expect(steps).toEqual([])
  })
})
