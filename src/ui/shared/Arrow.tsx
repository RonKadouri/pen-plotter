import type { ReactNode } from 'react'

interface ArrowProps {
  readonly to?: 'left' | 'right' | 'down'
}

const PATHS = {
  right: 'M3 10h13M10.5 4.5 16 10l-5.5 5.5',
  left: 'M17 10H4M9.5 4.5 4 10l5.5 5.5',
  down: 'M10 3v13M4.5 10.5 10 16l5.5-5.5',
} as const

export function Arrow({ to = 'right' }: ArrowProps): ReactNode {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d={PATHS[to]} />
    </svg>
  )
}
