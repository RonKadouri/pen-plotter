// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { Paper, Placement } from '../../../core/types'
import { DrawingHandle } from './DrawingHandle'

const PAPER: Paper = { width: 105, height: 148, originX: 38, originY: 8 }
const PLACEMENT: Placement = { scale: 1, rotationDeg: 0, centerX: 50, centerY: 70 }
const PX_PER_MM = 2

function show(onPlace: (placement: Placement) => void, side = 40): HTMLElement {
  render(
      <DrawingHandle
        bounds={{ minX: 0, minY: 0, maxX: side, maxY: side }}
        paper={PAPER}
        placement={PLACEMENT}
        frame={{ minX: 0, minY: 0, width: 180, height: 180 }}
        pxPerMm={PX_PER_MM}
        onPlace={onPlace}
      />
  )
  return screen.getByRole('application')
}

beforeEach(() => {
  // jsdom keeps no track of pointers, so there is nothing to capture.
  Element.prototype.setPointerCapture = () => undefined
})
afterEach(cleanup)

describe('DrawingHandle', () => {
  test('lies exactly over the drawing', () => {
    const handle = show(() => undefined)
    // 38 + 50 - 20 = 68 mm from the left; the far edge is at 8 + 70 + 20 = 98 of 180 mm.
    expect(handle).toHaveStyle({ left: '136px', top: '164px', width: '80px', height: '80px' })
  })

  test('gives a tiny drawing something to hold, around its middle', () => {
    const handle = show(() => undefined, 4)
    expect(handle).toHaveStyle({ width: '44px', height: '44px', left: `${(38 + 50) * PX_PER_MM - 22}px` })
  })

  test('moves by a millimetre with the arrow keys and by ten with Shift, up being away from you', async () => {
    const onPlace = vi.fn()
    show(onPlace).focus()
    await userEvent.keyboard('{ArrowUp}')
    expect(onPlace).toHaveBeenLastCalledWith({ ...PLACEMENT, centerY: 71 })
    await userEvent.keyboard('{Shift>}{ArrowLeft}{/Shift}')
    expect(onPlace).toHaveBeenLastCalledWith({ ...PLACEMENT, centerX: 40 })
    await userEvent.keyboard('a')
    expect(onPlace).toHaveBeenCalledTimes(2)
  })

  test('follows the mouse from where it was taken, to a tenth of a millimetre', () => {
    const onPlace = vi.fn()
    const handle = show(onPlace)
    fireEvent.pointerMove(handle, { clientX: 500, clientY: 500 })
    expect(onPlace).not.toHaveBeenCalled()

    fireEvent.pointerDown(handle, { button: 0, pointerType: 'mouse', clientX: 100, clientY: 100 })
    fireEvent.pointerMove(handle, { clientX: 121, clientY: 90 })
    expect(onPlace).toHaveBeenLastCalledWith({ ...PLACEMENT, centerX: 60.5, centerY: 75 })

    fireEvent.pointerUp(handle)
    fireEvent.pointerMove(handle, { clientX: 300, clientY: 300 })
    expect(onPlace).toHaveBeenCalledOnce()
  })

  test('lets a finger scroll past, until the drawing is selected', () => {
    const onPlace = vi.fn()
    const handle = show(onPlace)
    const swipe = (): void => {
      fireEvent.pointerDown(handle, { button: 0, pointerType: 'touch', clientX: 100, clientY: 100 })
      fireEvent.pointerMove(handle, { pointerType: 'touch', clientX: 100, clientY: 60 })
      fireEvent.pointerUp(handle)
    }
    swipe()
    expect(onPlace).not.toHaveBeenCalled()

    handle.focus()
    swipe()
    expect(onPlace).toHaveBeenLastCalledWith({ ...PLACEMENT, centerY: 90 })
  })
})
