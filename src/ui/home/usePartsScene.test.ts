// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { PARKED } from '../../scene/assembly'
import { createPartsScene, type PartsScene } from '../../scene/partsScene'
import { fakeBrowser } from '../fakeBrowser'
import { usePartsScene } from './usePartsScene'

vi.mock('../../scene/partsScene', () => ({ createPartsScene: vi.fn() }))
vi.mock('../../scene/readColors', () => ({ readSceneColors: () => ({}) }))

beforeEach(() => fakeBrowser({ width: 1400, height: 700, isInView: true }))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('gives the parts the size the picture has when they arrive, not the one it had when they were sent for', async () => {
  let arrive: (scene: PartsScene) => void = () => undefined
  vi.mocked(createPartsScene).mockReturnValue(new Promise((resolve) => (arrive = resolve)))
  const host = { current: document.createElement('div') }
  const { result } = renderHook(() => usePartsScene(host, { pose: PARKED, turnDeg: 0, onFrame: () => undefined }))
  await waitFor(() => expect(createPartsScene).toHaveBeenCalledOnce())

  // The phone is turned while the model loads.
  fakeBrowser({ width: 600, height: 400, isInView: true })
  const scene: PartsScene = { show: vi.fn(), turnTo: vi.fn(), resize: vi.fn(), dispose: vi.fn() }
  await act(async () => arrive(scene))

  expect(result.current).toBe('ready')
  expect(scene.resize).toHaveBeenLastCalledWith({ width: 600, height: 400 })
})
