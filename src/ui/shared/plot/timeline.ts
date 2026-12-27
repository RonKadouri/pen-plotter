import { MOVE_DRAW, type Toolpath } from '../../../core/types'

/** One unbroken pen line: moves `from` up to, but not including, `to`. */
export interface PenLine {
  readonly from: number
  readonly to: number
}

export function penLines({ count, kinds }: Toolpath): readonly PenLine[] {
  const lines: PenLine[] = []
  let from = -1
  for (let move = 0; move <= count; move++) {
    const isDrawing = move < count && kinds[move] === MOVE_DRAW
    if (isDrawing && from < 0) from = move
    if (!isDrawing && from >= 0) {
      lines.push({ from, to: move })
      from = -1
    }
  }
  return lines
}

export interface PenPlace {
  /** The move under way. Equal to the number of moves once they are all done. */
  readonly move: number
  /** How much of that move is done, 0 to 1. */
  readonly share: number
  /** The pen's tip on the bed, mm. */
  readonly x: number
  readonly y: number
}

/** The first move that is not finished after `seconds`. */
function currentMove({ count, endTimes }: Toolpath, seconds: number): number {
  let [low, high] = [0, count]
  while (low < high) {
    const middle = (low + high) >> 1
    if ((endTimes[middle] ?? 0) <= seconds) low = middle + 1
    else high = middle
  }
  return low
}

/** Where the pen is after `seconds` of motion. Null when the file never moves it. */
export function penAt(path: Toolpath, seconds: number): PenPlace | null {
  const { count, coords, endTimes } = path
  if (count === 0) return null
  const move = currentMove(path, seconds)
  if (move === count) return { move, share: 0, x: coords[count * 4 - 2] ?? 0, y: coords[count * 4 - 1] ?? 0 }

  const [start, end] = [move === 0 ? 0 : (endTimes[move - 1] ?? 0), endTimes[move] ?? 0]
  const share = end > start ? Math.max(0, (seconds - start) / (end - start)) : 0
  const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = coords.subarray(move * 4, move * 4 + 4)
  return { move, share, x: x0 + (x1 - x0) * share, y: y0 + (y1 - y0) * share }
}
