// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { ToolpathStats } from '../../../core/types'
import { Controls } from './Controls'
import type { Playback } from './usePlayback'
import { toolText } from '../../../i18n/tool'

const STATS = { strokes: 41, lifts: 41, drawLength: 9512, travelLength: 800, seconds: 372 } as ToolpathStats
const { stage: text } = toolText

function show(stats: ToolpathStats | null, change: Partial<Playback> = {}): Playback {
  const playback: Playback = { seconds: stats?.seconds ?? 0, isPlaying: false, isAtEnd: true, toggle: vi.fn(), seek: vi.fn(), ...change }
  render(
      <Controls stats={stats} playback={playback} hasTravel onTravel={() => undefined} />
  )
  return playback
}

beforeEach(() => window.history.replaceState(null, '', '/'))
afterEach(cleanup)

describe('Controls', () => {
  test('says what the file amounts to', () => {
    show(STATS)
    const factOf = (name: string): string | undefined => screen.getByText(name).nextElementSibling?.textContent ?? undefined
    expect(factOf(text.strokes)).toBe('41')
    expect(factOf(text.lifts)).toBe('41')
    expect(factOf(text.length)).toBe('9.5 m')
    expect(factOf(text.time)).toBe('6:12')
  })

  test('has nothing to run before there is a file', () => {
    show(null)
    expect(screen.getByRole('button', { name: text.play })).toBeDisabled()
    expect(screen.getByRole('slider', { name: text.order })).toBeDisabled()
  })

  test('runs and pauses', async () => {
    const { toggle } = show(STATS)
    await userEvent.click(screen.getByRole('button', { name: text.play }))
    expect(toggle).toHaveBeenCalledOnce()
    cleanup()

    show(STATS, { isPlaying: true, isAtEnd: false, seconds: 10 })
    expect(screen.getByRole('button', { name: text.pause })).toBeInTheDocument()
  })

  test('goes to any moment of the drawing', () => {
    const { seek } = show(STATS)
    const slider = screen.getByRole('slider', { name: text.order })
    expect(slider).toHaveValue('1000')
    expect(slider).toHaveAttribute('aria-valuetext', text.at('6:12', '6:12'))

    fireEvent.change(slider, { target: { value: '500' } })
    expect(seek).toHaveBeenCalledExactlyOnceWith(186)
  })
})
