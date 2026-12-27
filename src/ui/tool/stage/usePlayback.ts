import { useCallback, useEffect, useRef, useState } from 'react'

/** However long the printer will take, the preview runs through it in this many seconds at most. */
const LONGEST_RUN = 12
/** After a hitch or a hidden tab, go on from the same place instead of jumping, seconds. */
const LONGEST_FRAME = 0.1

export interface Playback {
  /** Seconds of the printer's own time. */
  readonly seconds: number
  readonly isPlaying: boolean
  readonly isAtEnd: boolean
  readonly toggle: () => void
  readonly seek: (seconds: number) => void
}

/** Runs through a file's `duration`, given in seconds. A new file shows up finished. */
export function usePlayback(duration: number): Playback {
  /** Null is the end, wherever that is. */
  const [position, setPosition] = useState<number | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const at = useRef(0)

  const [shown, setShown] = useState(duration)
  if (shown !== duration) {
    setShown(duration)
    setPosition(null)
    setIsPlaying(false)
  }

  useEffect(() => {
    if (!isPlaying) return
    const speed = Math.max(1, duration / LONGEST_RUN)
    let last: number | null = null
    let handle = 0
    const frame = (now: number): void => {
      at.current += last === null ? 0 : Math.min(LONGEST_FRAME, (now - last) / 1000) * speed
      last = now
      if (at.current >= duration) {
        setPosition(null)
        setIsPlaying(false)
        return
      }
      setPosition(at.current)
      handle = requestAnimationFrame(frame)
    }
    handle = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(handle)
  }, [isPlaying, duration])

  const toggle = useCallback(() => {
    at.current = position ?? 0
    setIsPlaying((was) => !was)
  }, [position])

  const seek = useCallback(
    (seconds: number) => {
      setIsPlaying(false)
      setPosition(seconds >= duration ? null : seconds)
    },
    [duration],
  )

  const isAtEnd = position === null || position >= duration
  return { seconds: isAtEnd ? duration : position, isPlaying, isAtEnd, toggle, seek }
}
