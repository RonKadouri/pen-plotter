// @vitest-environment jsdom
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import type { Reply, Request } from './messages'
import { jobFor, svgSource } from './testJobs'

const reply = vi.fn<(message: Reply, options: { transfer: ArrayBuffer[] }) => void>()

beforeAll(async () => {
  vi.stubGlobal('postMessage', reply)
  await import('./worker')
})
beforeEach(() => reply.mockClear())
afterAll(() => vi.unstubAllGlobals())

const tell = (data: Request): void => void window.dispatchEvent(new MessageEvent('message', { data }))
const { source, ...settings } = jobFor(svgSource(60, '<rect x="10" y="10" width="40" height="40"/>'))

test('says what is wrong when it has nothing to draw', () => {
  tell({ kind: 'run', id: 1, settings })
  expect(reply).toHaveBeenCalledExactlyOnceWith({ kind: 'failed', id: 1, message: 'There is no drawing to work on' }, { transfer: [] })
})

test('keeps the drawing, and hands over the path without copying it', () => {
  tell({ kind: 'source', source })
  expect(reply).not.toHaveBeenCalled()

  tell({ kind: 'run', id: 2, settings })
  tell({ kind: 'run', id: 3, settings: { ...settings, dryRun: true } })
  expect(reply.mock.calls.map(([{ kind, id }]) => [kind, id])).toEqual([
    ['done', 2],
    ['done', 3],
  ])
  const [first] = reply.mock.calls
  if (first?.[0].kind !== 'done') throw new Error('There should be a file')
  const { gcode, toolpath } = first[0].output
  expect(gcode).toMatch(/^; /)
  expect(new Set(first[1].transfer)).toEqual(new Set([toolpath.coords.buffer, toolpath.kinds.buffer, toolpath.lines.buffer, toolpath.endTimes.buffer]))
})
