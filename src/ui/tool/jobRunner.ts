import type { Paper, Placement, Profile } from '../../core/types'
import { calibrationJob, heightTestJob, type JobOutput, type JobSettings, type PlotWorker } from '../../pipeline'
import type { LoadedDrawing, ToolState } from './state'

/** Everything about a file except the drawing itself, which the worker keeps. */
export type JobRequest =
  | { readonly kind: 'drawing'; readonly drawingId: number; readonly input: JobSettings }
  | { readonly kind: 'calibration' | 'heightTest'; readonly paper: Paper; readonly profile: Profile; readonly placement: Placement; readonly dryRun: boolean; readonly date: string }

/** What the current settings ask for. Null while there is nothing to draw. */
export function jobRequest(state: ToolState, date: string): JobRequest | null {
  const { drawing, isCalibrating, isTestingHeight, paper, placement, trace, hatch, isHatched, saved } = state
  const { profile } = saved
  if (isCalibrating || isTestingHeight) return { kind: isCalibrating ? 'calibration' : 'heightTest', paper, profile, placement, dryRun: false, date }
  if (!drawing) return null
  const isPhoto = drawing.source.kind === 'image' && trace.mode === 'hatch'
  return { kind: 'drawing', drawingId: drawing.id, input: { trace, placement, paper, profile, hatch: isHatched || isPhoto ? hatch : null, dryRun: false, date } }
}

export interface JobResult {
  readonly request: JobRequest
  readonly output: JobOutput
}

export interface JobReport {
  readonly status: 'idle' | 'working' | 'ready' | 'failed'
  /** The newest finished file. While working it may belong to slightly older settings. */
  readonly result: JobResult | null
  readonly error: string | null
}

export interface JobRunner {
  readonly ask: (request: JobRequest | null, drawing: LoadedDrawing | null) => void
  readonly retry: () => void
  /** The same file with every height raised, made on the side without changing what is shown. */
  readonly makeDryRun: (request: JobRequest, drawing: LoadedDrawing | null) => Promise<JobOutput>
  readonly dispose: () => void
}

export const IDLE: JobReport = { status: 'idle', result: null, error: null }

const isSameDrawing = (a: JobRequest, b: JobRequest): boolean =>
  a.kind === 'drawing' && b.kind === 'drawing' ? a.drawingId === b.drawingId : a.kind === b.kind

const dry = (request: JobRequest): JobRequest =>
  request.kind === 'drawing' ? { ...request, input: { ...request.input, dryRun: true } } : { ...request, dryRun: true }

/**
 * Keeps one calculation going at a time. While a slider is dragged, requests come faster than
 * they can be answered, so the ones in between are skipped and the newest always gets its turn.
 */
export function createJobRunner(createWorker: () => PlotWorker, onReport: (report: JobReport) => void): JobRunner {
  let worker: PlotWorker | null = null
  let isWorking = false
  let sentDrawing: number | null = null
  let wanted: { readonly request: JobRequest; readonly drawing: LoadedDrawing | null } | null = null
  let report: JobReport = IDLE
  /** Every calculation waits for the one before it. */
  let queue: Promise<unknown> = Promise.resolve()
  let isWaiting = false
  let isDisposed = false

  const tell = (next: JobReport): void => {
    report = next
    if (!isDisposed) onReport(next)
  }

  const stopWorker = (): void => {
    worker?.dispose()
    worker = null
    sentDrawing = null
  }

  /** Everything after a failure gets a new worker, because this one may be in any state. */
  const runInWorker = async (input: JobSettings, { id, source }: LoadedDrawing): Promise<JobOutput> => {
    const mine = (worker ??= createWorker())
    isWorking = true
    try {
      if (sentDrawing !== id) mine.setSource(source)
      sentDrawing = id
      return await mine.run(input)
    } catch (error: unknown) {
      if (worker === mine) stopWorker()
      throw error
    } finally {
      isWorking = false
    }
  }

  const calculate = async (request: JobRequest, drawing: LoadedDrawing | null): Promise<JobOutput> => {
    if (isDisposed) throw new Error('The tool was closed')
    if (request.kind !== 'drawing') {
      const { kind, paper, profile, dryRun, date } = request
      return (kind === 'calibration' ? calibrationJob : heightTestJob)(paper, profile, { dryRun, date })
    }
    if (!drawing) throw new Error('There is no drawing to work on')
    return runInWorker(request.input, drawing)
  }

  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const turn = queue.then(work)
    queue = turn.catch(() => undefined)
    return turn
  }

  const workOnNewest = async (): Promise<void> => {
    isWaiting = false
    if (!wanted || isDisposed) return
    const { request, drawing } = wanted
    try {
      const output = await calculate(request, drawing)
      if (!wanted || !isSameDrawing(wanted.request, request)) return
      const isNewest = wanted.request === request
      tell({ status: isNewest ? 'ready' : 'working', result: { request, output }, error: null })
    } catch (error: unknown) {
      if (wanted?.request !== request) return
      tell({ ...report, status: 'failed', error: error instanceof Error ? error.message : String(error) })
    }
  }

  const schedule = (): void => {
    if (isWaiting) return
    isWaiting = true
    void inTurn(workOnNewest)
  }

  return {
    ask: (request, drawing) => {
      const isSame = request !== null && wanted !== null && isSameDrawing(wanted.request, request)
      // Nobody is waiting for this one any more, and it may have a long way to go.
      if (!isSame && isWorking) stopWorker()
      if (!request) {
        wanted = null
        tell(IDLE)
        return
      }
      wanted = { request, drawing }
      tell({ status: 'working', result: isSame ? report.result : null, error: null })
      schedule()
    },
    retry: () => {
      if (!wanted) return
      tell({ ...report, status: 'working', error: null })
      schedule()
    },
    makeDryRun: (request, drawing) => inTurn(() => calculate(dry(request), drawing)),
    dispose: () => {
      isDisposed = true
      wanted = null
      stopWorker()
    },
  }
}
