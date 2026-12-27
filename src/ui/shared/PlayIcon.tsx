import type { ReactNode } from 'react'

/** What is going on now; the icon shows what a press will do. */
interface PlayIconProps {
  readonly shape: 'playing' | 'paused' | 'finished'
}

const PATHS = {
  playing: 'M7 5h3v14H7zM14 5h3v14h-3z',
  paused: 'M8 5v14l11-7z',
  finished: 'M12 5a7 7 0 1 0 7 7h-2a5 5 0 1 1-5-5v3l5-4-5-4z',
} as const

export function PlayIcon({ shape }: PlayIconProps): ReactNode {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
      <path d={PATHS[shape]} />
    </svg>
  )
}
