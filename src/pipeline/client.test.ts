import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createPlotWorker } from './client'
import type { JobOutput } from './job'
import type { Reply, Request } from './messages'
import { jobFor, pictureSource } from './testJobs'

/** The browser's side of a worker, with answers given by hand. */
class FakeWorker extends EventTarget {
  static latest: FakeWorker
  readonly url: URL
  readonly options: WorkerOptions
  readonly sent: Request[] = []
  isRunning = true

  constructor(url: URL, options: WorkerOptions) {
    super()
    this.url = url
    this.options = options
    FakeWorker.latest = this
  }

  postMessage(message: Request): void {
    this.sent.push(message)
  }

  terminate(): void {
    this.isRunning = false
  }

  say(data: Reply): void {
    this.dispatchEvent(new MessageEvent('message', { data }))
  }
}

beforeEach(() => vi.stubGlobal('Worker', FakeWorker))
afterEach(() => vi.unstubAllGlobals())

const { source, ...settings } = jobFor(pictureSource(2, 2, () => true))
const output = (gcode: string): JobOutput => ({ gcode }) as JobOutput

describe('createPlotWorker', () => {
  test('sends the drawing once, and gives every answer to the one who asked', async () => {
    const plot = createPlotWorker()
    const { latest: worker } = FakeWorker
    expect(worker.options).toEqual({ type: 'module' })
    expect(worker.url.pathname).toMatch(/worker\.ts$/)

    plot.setSource(source)
    const [one, two] = [plot.run(settings), plot.run({ ...settings, dryRun: true })]
    expect(worker.sent).toEqual([
      { kind: 'source', source },
      { kind: 'run', id: 1, settings },
      { kind: 'run', id: 2, settings: { ...settings, dryRun: true } },
    ])

    worker.say({ kind: 'done', id: 2, output: output('dry') })
    worker.say({ kind: 'done', id: 1, output: output('real') })
    expect([(await one).gcode, (await two).gcode]).toEqual(['real', 'dry'])
  })

  test('passes on what went wrong in one run, and goes on with the next', async () => {
    const plot = createPlotWorker()
    const [bad, good] = [plot.run(settings), plot.run(settings)]
    FakeWorker.latest.say({ kind: 'failed', id: 1, message: 'Too many lines' })
    FakeWorker.latest.say({ kind: 'done', id: 2, output: output('fine') })
    await expect(bad).rejects.toThrow('Too many lines')
    expect((await good).gcode).toBe('fine')
  })

  test.each([
    ['crashes', new ErrorEvent('error', { message: 'Out of memory' }), 'Out of memory'],
    ['does not load', new Event('error'), 'did not start'],
    ['sends something unreadable', new MessageEvent('messageerror'), 'cannot be read'],
  ])('lets nobody wait for a worker that %s', async (_, event, reason) => {
    const plot = createPlotWorker()
    const waiting = plot.run(settings)
    FakeWorker.latest.dispatchEvent(event)
    await expect(waiting).rejects.toThrow(reason)
    await expect(plot.run(settings)).rejects.toThrow(reason)
    expect(FakeWorker.latest.isRunning).toBe(false)
  })

  test('stops in the middle of a run when it is put away', async () => {
    const plot = createPlotWorker()
    const waiting = plot.run(settings)
    plot.dispose()
    expect(FakeWorker.latest.isRunning).toBe(false)
    await expect(waiting).rejects.toThrow('stopped')
    await expect(plot.run(settings)).rejects.toThrow('stopped')
  })
})
