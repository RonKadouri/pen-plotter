import { describe, expect, test, vi } from 'vitest'
import { DEFAULT_PROFILE } from '../../core/profile'
import type { Toolpath } from '../../core/types'
import type { JobOutput, PlotWorker } from '../../pipeline'
import { createJobRunner, jobRequest, type JobReport } from './jobRunner'
import { firstState, toolReducer, type LoadedDrawing, type ToolState } from './state'

const NO_PATH: Toolpath = {
  count: 0,
  kinds: new Uint8Array(),
  coords: new Float32Array(),
  lines: new Uint32Array(),
  endTimes: new Float32Array(),
  stats: { strokes: 0, lifts: 0, drawLength: 0, travelLength: 0, seconds: 0 },
}
const output = (gcode: string): JobOutput => ({ gcode, toolpath: NO_PATH, violations: [], clipped: 0, dropped: 0 })

const START = firstState({ measuredAt: null, profile: DEFAULT_PROFILE })
const house: LoadedDrawing = {
  id: 1,
  name: 'house',
  template: null,
  source: { kind: 'vector', drawing: { name: 'house', shapes: [], warnings: [] } },
  bounds: { minX: 0, minY: 0, maxX: 10, maxY: 10 },
  warnings: [],
  hasFill: true,
}
const photo: LoadedDrawing = { ...house, id: 2, source: { kind: 'image', name: 'photo', image: { width: 1, height: 1, data: new Uint8Array(1) } } }

const loaded = (drawing: LoadedDrawing): ToolState => toolReducer(START, { type: 'load', drawing })
const request = (drawing: LoadedDrawing, angleDeg = 45) =>
  jobRequest([{ type: 'hatched', isOn: true } as const, { type: 'hatch', change: { angleDeg } } as const].reduce(toolReducer, loaded(drawing)), '2026-12-25')

describe('jobRequest', () => {
  test('asks for nothing before there is a drawing', () => {
    expect(jobRequest(START, '2026-12-25')).toBeNull()
  })

  test('sends hatching only when it is on', () => {
    expect(jobRequest(loaded(house), '')).toMatchObject({ kind: 'drawing', input: { hatch: null, dryRun: false } })
    expect(request(house)).toMatchObject({ input: { hatch: { angleDeg: 45 } } })
  })

  test('always sends the hatching of a photo, because it is the drawing', () => {
    const state = toolReducer(loaded(photo), { type: 'trace', change: { mode: 'hatch' } })

    expect(state.isHatched).toBe(false)
    expect(jobRequest(state, '')).toMatchObject({ input: { hatch: START.hatch } })
  })

  test('asks for the calibration file while it is shown', () => {
    expect(jobRequest(toolReducer(loaded(house), { type: 'calibrate', isOn: true }), '')?.kind).toBe('calibration')
  })

  test('asks for the height test while that is shown, and for the drawing again once it is loaded', () => {
    const testing = toolReducer(loaded(house), { type: 'testHeight', isOn: true })
    expect(jobRequest(testing, '')?.kind).toBe('heightTest')
    expect(jobRequest(toolReducer(testing, { type: 'load', drawing: photo }), '')?.kind).toBe('drawing')
  })
})

/** The runner hands work over a moment after it is asked, so that the newest request goes first. */
const aMoment = (): Promise<void> => new Promise((resolve) => setTimeout(resolve))

/** A worker whose answers are given by hand. */
function fakeWorker() {
  const waiting: { resolve: (value: JobOutput) => void; reject: (reason: Error) => void }[] = []
  const worker = {
    setSource: vi.fn(),
    run: vi.fn(() => new Promise<JobOutput>((resolve, reject) => void waiting.push({ resolve, reject }))),
    dispose: vi.fn(() => {
      for (const { reject } of waiting.splice(0)) reject(new Error('stopped'))
    }),
  } satisfies PlotWorker
  const settle = async (act: (job: (typeof waiting)[number]) => void): Promise<void> => {
    await aMoment()
    const job = waiting.shift()
    if (!job) throw new Error('The worker has nothing to do')
    act(job)
    await aMoment()
  }
  return { worker, answer: (gcode: string) => settle(({ resolve }) => resolve(output(gcode))), fail: (message: string) => settle(({ reject }) => reject(new Error(message))) }
}

function setUp() {
  const { worker, answer, fail } = fakeWorker()
  const reports: JobReport[] = []
  const createWorker = vi.fn(() => worker)
  const runner = createJobRunner(createWorker, (report) => void reports.push(report))
  return { worker, createWorker, answer, fail, runner, reports, last: () => reports.at(-1) }
}

describe('createJobRunner', () => {
  test('sends the drawing once, and only what changed after that', async () => {
    const { runner, worker, answer } = setUp()
    runner.ask(request(house), house)
    await answer('one')
    runner.ask(request(house, 10), house)
    await aMoment()

    expect(worker.setSource).toHaveBeenCalledTimes(1)
    expect(worker.run).toHaveBeenCalledTimes(2)
  })

  test('works on one request at a time and skips to the newest', async () => {
    const { runner, worker, answer, last } = setUp()
    runner.ask(request(house, 1), house)
    await aMoment()
    for (const angle of [2, 3, 4]) runner.ask(request(house, angle), house)
    await aMoment()
    expect(worker.run).toHaveBeenCalledTimes(1)

    await answer('for 1')
    expect(worker.run).toHaveBeenCalledTimes(2)
    expect(worker.run).toHaveBeenLastCalledWith(expect.objectContaining({ hatch: { angleDeg: 4, spacing: 0.4 } }))
    expect(last()).toMatchObject({ status: 'working' })

    await answer('for 4')
    expect(last()).toMatchObject({ status: 'ready', result: { output: { gcode: 'for 4' } } })
  })

  test('shows what is ready on the way, so a slider moves the picture while it is dragged', async () => {
    const { runner, answer, last } = setUp()
    runner.ask(request(house, 1), house)
    await aMoment()
    runner.ask(request(house, 2), house)

    await answer('for 1')

    expect(last()?.result?.output.gcode).toBe('for 1')
  })

  test('does not make a new drawing wait for the one it replaces', async () => {
    const { runner, worker, createWorker, answer, last } = setUp()
    runner.ask(request(house), house)
    await aMoment()
    runner.ask(request(photo), photo)
    expect(worker.dispose).toHaveBeenCalledOnce()
    expect(last()).toEqual({ status: 'working', result: null, error: null })

    await aMoment()
    expect(createWorker).toHaveBeenCalledTimes(2)
    expect(worker.setSource).toHaveBeenLastCalledWith(photo.source)
    await answer('the photo')
    expect(last()).toMatchObject({ status: 'ready', result: { output: { gcode: 'the photo' } } })
  })

  test('keeps the worker for the next drawing when it is not busy', async () => {
    const { runner, createWorker, answer } = setUp()
    runner.ask(request(house), house)
    await answer('the house')
    runner.ask(request(photo), photo)
    await answer('the photo')
    expect(createWorker).toHaveBeenCalledOnce()
  })

  test('reports a failure and can try again', async () => {
    const { runner, fail, answer, last } = setUp()
    runner.ask(request(house), house)
    await fail('out of memory')
    expect(last()).toMatchObject({ status: 'failed', error: 'out of memory' })

    runner.retry()
    await answer('better')

    expect(last()).toMatchObject({ status: 'ready', error: null })
  })

  test('takes a new worker after a failure, also when only a setting changed since', async () => {
    const { runner, worker, createWorker, fail, answer, last } = setUp()
    runner.ask(request(house, 1), house)
    await fail('did not start')
    runner.ask(request(house, 2), house)
    await answer('better')
    expect(createWorker).toHaveBeenCalledTimes(2)
    expect(worker.setSource).toHaveBeenCalledTimes(2)
    expect(last()).toMatchObject({ status: 'ready', error: null })
  })

  test('goes quiet when there is nothing to do', async () => {
    const { runner, worker, last } = setUp()
    runner.ask(request(house), house)
    await aMoment()
    runner.ask(null, null)
    await aMoment()

    expect(worker.dispose).toHaveBeenCalledOnce()
    expect(last()).toEqual({ status: 'idle', result: null, error: null })
  })

  test('writes the calibration file without the worker', async () => {
    const { runner, createWorker, last } = setUp()

    runner.ask(jobRequest(toolReducer(START, { type: 'calibrate', isOn: true }), '2026-12-25'), null)
    await vi.waitFor(() => expect(last()?.status).toBe('ready'))

    expect(createWorker).not.toHaveBeenCalled()
    expect(last()?.result?.output.violations).toEqual([])
    expect(last()?.result?.output.toolpath.stats.strokes).toBe(2)
  })

  test('makes a dry run on the side, after the work under way', async () => {
    const { runner, worker, answer, last } = setUp()
    const wanted = request(house)
    if (!wanted) throw new Error('There should be a request')
    runner.ask(wanted, house)
    const dry = runner.makeDryRun(wanted, house)
    await aMoment()
    expect(worker.run).toHaveBeenCalledTimes(1)

    await answer('real')
    expect(worker.run).toHaveBeenLastCalledWith(expect.objectContaining({ dryRun: true }))
    await answer('dry')

    expect((await dry).gcode).toBe('dry')
    expect(last()?.result?.output.gcode).toBe('real')
  })

  test('puts the worker away', async () => {
    const { runner, worker } = setUp()
    runner.ask(request(house), house)
    await aMoment()

    runner.dispose()

    expect(worker.dispose).toHaveBeenCalled()
  })

  test('starts no worker for what was still waiting when it was closed', async () => {
    const { runner, createWorker } = setUp()
    const wanted = request(house)
    if (!wanted) throw new Error('There should be a request')
    runner.ask(wanted, house)
    const dry = runner.makeDryRun(wanted, house)

    runner.dispose()

    await expect(dry).rejects.toThrow('closed')
    expect(createWorker).not.toHaveBeenCalled()
  })
})
