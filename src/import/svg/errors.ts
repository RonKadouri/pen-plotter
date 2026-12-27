export type ImportErrorCode = 'bad-xml' | 'not-svg' | 'too-large' | 'too-complex'

/** The file cannot be drawn at all. Everything less than that is a warning in the drawing. */
export class ImportError extends Error {
  readonly code: ImportErrorCode

  constructor(code: ImportErrorCode, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'ImportError'
    this.code = code
  }
}

/** What browsers throw when calls nest too deep or a text gets too long. The second is Firefox's name for it. */
const OUT_OF_ROOM = new Set(['RangeError', 'InternalError'])

/** Runs `work`, and blames the file when the browser runs out of room in it. */
export function withinLimits<T>(work: () => T): T {
  try {
    return work()
  } catch (error) {
    if (!(error instanceof Error) || !OUT_OF_ROOM.has(error.name)) throw error
    throw new ImportError('too-complex', 'The file is nested too deeply to be read.', { cause: error })
  }
}
