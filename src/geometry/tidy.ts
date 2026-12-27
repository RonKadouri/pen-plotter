import type { Stroke } from '../core/types'
import { dropSpecks, isLongEnough, removeRepeats } from './clean'
import type { VisibleStrokes } from './clean'
import { joinStrokes } from './join'

const isPiece = (stroke: Stroke): boolean => stroke.points.length > 1 && !isLongEnough(stroke)

/**
 * Draws every line once and in one go, without specks. A line can be there whole and once more in hundreds of tiny
 * pieces. Its repeat only shows once these are joined, and among themselves first: at its ends they would otherwise
 * be joined to the whole line, there and back again.
 */
export function tidyStrokes(strokes: readonly Stroke[]): VisibleStrokes {
  const unique = removeRepeats(strokes).strokes
  const pieces = unique.filter(isPiece)
  const lines = pieces.length === 0 ? unique : [...unique.filter((stroke) => !isPiece(stroke)), ...joinStrokes(pieces)]
  const joined = joinStrokes(pieces.length === 0 ? lines : removeRepeats(lines).strokes)
  return dropSpecks(joined)
}
