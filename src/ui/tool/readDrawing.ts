import type { ImportWarning } from '../../core/types'
import { inkBox, type InkBox } from '../../geometry/hull'
import { ImportError, importSvg, type ImportErrorCode } from '../../import/svg'
import { sourceBounds, type Source, type TraceSettings } from '../../pipeline'
import { decodePicture, type DecodedPicture } from '../shared/picture/decodePicture'
import { suggestTrace } from '../shared/picture/suggestTrace'

export type LoadErrorCode = ImportErrorCode | 'wrong-type' | 'unreadable' | 'not-downloaded' | 'nothing-to-draw'

export class LoadError extends Error {
  readonly code: LoadErrorCode
  /** What the file did contain, when that explains why nothing can be drawn. */
  readonly warnings: readonly ImportWarning[]

  constructor(code: LoadErrorCode, { cause, warnings = [] }: { readonly cause?: unknown; readonly warnings?: readonly ImportWarning[] } = {}) {
    super(`Could not load the drawing: ${code}`, { cause })
    this.name = 'LoadError'
    this.code = code
    this.warnings = warnings
  }
}

export interface ReadDrawing {
  readonly name: string
  readonly source: Source
  readonly bounds: InkBox
  readonly warnings: readonly ImportWarning[]
  readonly hasFill: boolean
  /** For pictures: a first guess at how to read them. */
  readonly trace?: TraceSettings
  /** For pictures: how much of the size in the file is left after a very large one was averaged down. */
  readonly sizeShare?: number | undefined
}

const KINDS: readonly { readonly kind: 'svg' | 'picture'; readonly type: RegExp; readonly ending: RegExp }[] = [
  { kind: 'svg', type: /^image\/svg\+xml$/, ending: /\.svg$/i },
  { kind: 'picture', type: /^image\/(png|jpe?g)$/, ending: /\.(png|jpe?g)$/i },
]

/** For the file picker: the same three formats. */
export const ACCEPTED_FILES = '.svg,.png,.jpg,.jpeg,image/svg+xml,image/png,image/jpeg'

const kindOf = ({ name, type }: File): 'svg' | 'picture' | undefined =>
  KINDS.find((kind) => (type ? kind.type.test(type) : kind.ending.test(name)))?.kind ?? KINDS.find(({ ending }) => ending.test(name))?.kind

const withoutEnding = (name: string): string => name.replace(/\.[^.]+$/, '')

const UTF_16_MARKS: readonly { readonly bytes: readonly [number, number]; readonly encoding: string }[] = [
  { bytes: [0xff, 0xfe], encoding: 'utf-16le' },
  { bytes: [0xfe, 0xff], encoding: 'utf-16be' },
]

async function readText(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const mark = UTF_16_MARKS.find(({ bytes: [first, second] }) => bytes[0] === first && bytes[1] === second)
  return new TextDecoder(mark?.encoding ?? 'utf-8').decode(bytes)
}

/** Measured once, here. The hull tells how large the drawing is at any angle, and a picture simply fills its box. */
function measured(source: Source, warnings: readonly ImportWarning[]): InkBox {
  const bounds = source.kind === 'vector' ? inkBox(source.drawing.shapes) : sourceBounds(source)
  if (!bounds) throw new LoadError('nothing-to-draw', { warnings })
  return bounds
}

/** An SVG as the tool uses it. Also reads the templates, which are ordinary SVG text. */
export function readSvg(text: string, name: string): ReadDrawing {
  try {
    const drawing = importSvg(text, name)
    const source: Source = { kind: 'vector', drawing }
    const { warnings, shapes } = drawing
    return { name, source, warnings, bounds: measured(source, warnings), hasFill: shapes.some(({ fill }) => fill !== null) }
  } catch (error: unknown) {
    if (error instanceof ImportError) throw new LoadError(error.code, { cause: error })
    throw error
  }
}

function readPicture({ sizeShare, ...image }: DecodedPicture, name: string): ReadDrawing {
  const source: Source = { kind: 'image', name, image }
  return { name, source, warnings: [], bounds: measured(source, []), hasFill: false, trace: suggestTrace(image), sizeShare }
}

/** Reads a file the person chose or dropped. Every way it can fail is a `LoadError`. */
export async function readDrawing(file: File, decode: (file: Blob) => Promise<DecodedPicture> = decodePicture): Promise<ReadDrawing> {
  const kind = kindOf(file)
  const name = withoutEnding(file.name)
  if (kind === undefined) throw new LoadError('wrong-type')
  try {
    return kind === 'svg' ? readSvg(await readText(file), name) : readPicture(await decode(file), name)
  } catch (error: unknown) {
    throw error instanceof LoadError ? error : new LoadError('unreadable', { cause: error })
  }
}
