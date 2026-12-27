import { useEffect, useState } from 'react'
import { prefersLessMotion } from '../shared/motion'

const SWEEP_MS = 1800

const easeInOut = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)

/**
 * A slider that shows once what it does: from nothing up to `restAt`, and from then on it
 * belongs to the person. Gives the value and the way to set it by hand.
 */
export function useSweep(isStarted: boolean, restAt: number): readonly [value: number, take: (value: number) => void] {
  const [isStill] = useState(prefersLessMotion)
  const [swept, setSwept] = useState(0)
  /** Set by hand. Null until then. */
  const [taken, take] = useState<number | null>(null)
  const isSweeping = isStarted && !isStill && taken === null

  useEffect(() => {
    if (!isSweeping) return
    let began: number | null = null
    let handle = 0
    const frame = (now: number): void => {
      began ??= now
      const done = Math.min(1, (now - began) / SWEEP_MS)
      setSwept(restAt * easeInOut(done))
      if (done < 1) handle = requestAnimationFrame(frame)
    }
    handle = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(handle)
  }, [isSweeping, restAt])

  return [taken ?? (isStill && isStarted ? restAt : swept), take]
}
