// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { FakeRenderer } from './fakeGraphics'
import { createStage } from './stage'

vi.mock('three', async (load) => (await import('./fakeGraphics')).withFakeCard(await load()))

const PAPER = '#f4f5f7'

afterEach(() => {
  document.body.replaceChildren()
  FakeRenderer.latest = null
})

test('has its paper back when the browser gives back a graphics card it took away', () => {
  const redraw = vi.fn(() => FakeRenderer.latest?.paper)
  const { canvas, dispose } = createStage(document.body, PAPER, redraw)
  const card = FakeRenderer.latest
  if (!card) throw new Error('The stage did not ask for a graphics card')
  expect(card.paper).toBe(PAPER)

  // three.js starts over with black.
  card.paper = '#000000'
  canvas.dispatchEvent(new Event('webglcontextrestored'))
  expect(redraw).toHaveReturnedWith(PAPER)

  dispose()
  canvas.dispatchEvent(new Event('webglcontextrestored'))
  expect(redraw).toHaveBeenCalledOnce()
})
