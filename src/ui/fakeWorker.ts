import type * as Pipeline from '../pipeline'

/**
 * jsdom has no workers. For tests: the same pipeline, with its calculation on the page's own thread.
 * Use as `vi.mock('../../pipeline', async (load) => onThisThread(await load()))`.
 */
export function onThisThread(pipeline: typeof Pipeline): typeof Pipeline {
  const createPlotWorker: typeof Pipeline.createPlotWorker = () => {
    let source: Pipeline.Source | null = null
    return {
      setSource: (next) => {
        source = next
      },
      run: async (input) => {
        if (!source) throw new Error('The worker has no drawing')
        return pipeline.processJob({ ...input, source })
      },
      dispose: () => {
        source = null
      },
    }
  }
  return { ...pipeline, createPlotWorker }
}
