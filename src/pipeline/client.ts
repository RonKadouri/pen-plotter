import type { JobOutput, Source } from './job'
import type { JobSettings, Reply, Request } from './messages'

export interface PlotWorker {
  /** The drawing for every run from now on. */
  readonly setSource: (source: Source) => void
  readonly run: (settings: JobSettings) => Promise<JobOutput>
  /** Stops at once. A run that is under way fails. */
  readonly dispose: () => void
}

interface Waiting {
  readonly resolve: (output: JobOutput) => void
  readonly reject: (reason: Error) => void
}

/** Makes files away from the page's own thread, so the page stays quick however large the drawing is. */
export function createPlotWorker(): PlotWorker {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  const waiting = new Map<number, Waiting>()
  let lastId = 0
  /** Why there will be no more answers. */
  let end: Error | null = null

  const stop = (reason: Error): void => {
    end ??= reason
    worker.terminate()
    for (const { reject } of waiting.values()) reject(reason)
    waiting.clear()
  }

  worker.addEventListener('message', ({ data }: MessageEvent<Reply>) => {
    const asked = waiting.get(data.id)
    waiting.delete(data.id)
    if (data.kind === 'done') asked?.resolve(data.output)
    else asked?.reject(new Error(data.message))
  })
  // A script that does not load reports an error without a message.
  worker.addEventListener('error', ({ message }) => stop(new Error(message || 'The worker did not start')))
  worker.addEventListener('messageerror', () => stop(new Error('The worker sent something that cannot be read')))

  const send = (request: Request): void => worker.postMessage(request)

  return {
    setSource: (source) => send({ kind: 'source', source }),
    run: (settings) =>
      new Promise((resolve, reject) => {
        if (end) {
          reject(end)
          return
        }
        lastId += 1
        waiting.set(lastId, { resolve, reject })
        send({ kind: 'run', id: lastId, settings })
      }),
    dispose: () => stop(new Error('The worker was stopped')),
  }
}
