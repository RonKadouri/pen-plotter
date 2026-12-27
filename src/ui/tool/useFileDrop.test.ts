// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { useFileDrop } from './useFileDrop'

const FILE = new File(['<svg/>'], 'loops.svg', { type: 'image/svg+xml' })

/** jsdom has no DragEvent; an event with a dataTransfer is all the hook looks at. */
function drag(type: string, transfer: Partial<DataTransfer>): Event {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'dataTransfer', { value: transfer })
  act(() => void document.body.dispatchEvent(event))
  return event
}
const withFile = { types: ['Files'], files: [FILE] as unknown as FileList }
const withText = { types: ['text/plain'], files: [] as unknown as FileList }

afterEach(cleanup)

describe('useFileDrop', () => {
  test('knows when a file is over the window, whatever it passes on the way', () => {
    const { result } = renderHook(() => useFileDrop(() => undefined))
    expect(result.current).toBe(false)

    drag('dragenter', withFile)
    drag('dragenter', withFile)
    drag('dragleave', withFile)
    expect(result.current).toBe(true)

    drag('dragleave', withFile)
    expect(result.current).toBe(false)
  })

  test('catches the file, and the browser does not open it in place of the page', () => {
    const onFile = vi.fn()
    const { result } = renderHook(() => useFileDrop(onFile))

    drag('dragenter', withFile)
    expect(drag('dragover', withFile).defaultPrevented).toBe(true)
    expect(drag('drop', withFile).defaultPrevented).toBe(true)

    expect(onFile).toHaveBeenCalledExactlyOnceWith(FILE)
    expect(result.current).toBe(false)
  })

  test('leaves dragged text to the fields', () => {
    const onFile = vi.fn()
    const { result } = renderHook(() => useFileDrop(onFile))

    drag('dragenter', withText)
    expect(result.current).toBe(false)
    expect(drag('drop', withText).defaultPrevented).toBe(false)
    expect(onFile).not.toHaveBeenCalled()
  })

  test('stops listening when the tool is closed', () => {
    const onFile = vi.fn()
    const { unmount } = renderHook(() => useFileDrop(onFile))
    unmount()
    drag('drop', withFile)
    expect(onFile).not.toHaveBeenCalled()
  })
})
