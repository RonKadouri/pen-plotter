import type { Toolpath } from '../core/types'
import { processJob, type Source } from './job'
import type { JobSettings, Reply, Request } from './messages'

/** Kept between runs, so moving a slider does not send a whole picture again. */
let source: Source | null = null

function run(id: number, settings: JobSettings): Reply {
  try {
    if (!source) throw new Error('There is no drawing to work on')
    return { kind: 'done', id, output: processJob({ ...settings, source }) }
  } catch (error: unknown) {
    return { kind: 'failed', id, message: error instanceof Error ? error.message : String(error) }
  }
}

/** Memory that changes hands instead of being copied. */
const buffersOf = ({ coords, kinds, lines, endTimes }: Toolpath): readonly ArrayBuffer[] =>
  [coords, kinds, lines, endTimes].map(({ buffer }) => buffer).filter((buffer) => buffer instanceof ArrayBuffer)

self.addEventListener('message', ({ data }: MessageEvent<Request>) => {
  if (data.kind === 'source') {
    source = data.source
    return
  }
  const reply = run(data.id, data.settings)
  self.postMessage(reply, { transfer: reply.kind === 'done' ? [...buffersOf(reply.output.toolpath)] : [] })
})
