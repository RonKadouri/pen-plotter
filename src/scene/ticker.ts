/** Calls back on every frame while it is started, the element is on screen and the tab is in front. */
export interface Ticker {
  readonly start: () => void
  readonly stop: () => void
  readonly dispose: () => void
}

/** A frame after a long gap counts as this much, so nothing jumps. */
const LONGEST_STEP = 0.1

export function createTicker(element: Element, onTick: (seconds: number) => void): Ticker {
  let isStarted = false
  let isOnScreen = true
  let handle = 0
  let last: number | null = null

  const frame = (now: number): void => {
    const seconds = last === null ? 0 : Math.min(LONGEST_STEP, (now - last) / 1000)
    last = now
    handle = requestAnimationFrame(frame)
    onTick(seconds)
  }
  const update = (): void => {
    const shouldRun = isStarted && isOnScreen && !document.hidden
    if (shouldRun === (handle !== 0)) return
    if (shouldRun) {
      last = null
      handle = requestAnimationFrame(frame)
      return
    }
    cancelAnimationFrame(handle)
    handle = 0
  }

  const observer = new IntersectionObserver(([entry]) => {
    isOnScreen = entry?.isIntersecting ?? true
    update()
  })
  observer.observe(element)
  document.addEventListener('visibilitychange', update)

  return {
    start: () => {
      isStarted = true
      update()
    },
    stop: () => {
      isStarted = false
      update()
    },
    dispose: () => {
      isStarted = false
      update()
      observer.disconnect()
      document.removeEventListener('visibilitychange', update)
    },
  }
}
