import type { Drawing, SubPath } from '../../core/types'
import { importSvg } from './importSvg'

/** Helpers for the tests of this folder. Not part of the importer. */

const NAMESPACES = 'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"'

/** A document with the given attributes on its root. */
export const svg = (attributes: string, content: string): string => `<svg ${NAMESPACES} ${attributes}>${content}</svg>`

/** Imports markup placed on a page of 100 by 100 mm, on which one user unit is one millimetre. */
export const draw = (markup: string): Drawing =>
  importSvg(svg('width="100mm" height="100mm" viewBox="0 0 100 100"', markup), 'test')

const round = (value: number): number => Math.round(value * 1e6) / 1e6 + 0

const describePoint = ({ x, y }: { readonly x: number; readonly y: number }): string => `${round(x)},${round(y)}`

/** A subpath in short: corner points for lines, `C` with all three points for curves, `Z` when closed. */
export const describePath = ({ start, segments, closed }: SubPath): string =>
  [
    describePoint(start),
    ...segments.map((segment) =>
      segment.kind === 'line'
        ? describePoint(segment.to)
        : `C${[segment.c1, segment.c2, segment.to].map(describePoint).join(' ')}`,
    ),
    ...(closed ? ['Z'] : []),
  ].join(' ')

/** Every subpath of a drawing in short, in drawing order. */
export const outlines = ({ shapes }: Drawing): readonly string[] =>
  shapes.flatMap(({ subPaths }) => subPaths.map(describePath))

/** The warnings of a drawing in short, such as `invisible line 2`. */
export const warnings = (drawing: Drawing): readonly string[] =>
  drawing.warnings.map(({ code, detail, count }) => `${code} ${detail} ${count}`)

/** The outermost corner points of the drawing. Good enough for shapes whose curves stay inside their ends. */
export function boxOf({ shapes }: Drawing): readonly number[] {
  const points = shapes.flatMap(({ subPaths }) =>
    subPaths.flatMap(({ start, segments }: SubPath) => [start, ...segments.map(({ to }) => to)]),
  )
  const xs = points.map(({ x }) => x)
  const ys = points.map(({ y }) => y)
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((n) => Math.round(n * 1e4) / 1e4 + 0)
}
