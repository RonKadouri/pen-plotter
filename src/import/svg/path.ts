import type { Point, SubPath } from '../../core/types'
import { LISTED_NUMBER, SPACE } from './numbers'
import type { Outline } from './outline'
import { createOutline } from './outline'

export interface PathData {
  readonly subPaths: readonly SubPath[]
  /** False when the data has a mistake. As in a browser, what comes before it is kept. */
  readonly isComplete: boolean
}

/** What each command is followed by: `n` for a number and `f` for a flag, which is a single 0 or 1. */
const ARGUMENTS: Readonly<Record<string, string>> = {
  M: 'nn',
  L: 'nn',
  H: 'n',
  V: 'n',
  C: 'nnnnnn',
  S: 'nnnn',
  Q: 'nnnn',
  T: 'nn',
  A: 'nnnffnn',
  Z: '',
}

const COMMAND = new RegExp(`${SPACE}*([a-z])${SPACE}*`, 'iy')
const SEPARATOR = `${SPACE}*,?${SPACE}*`
const NUMBER_ITEM = new RegExp(`${LISTED_NUMBER}${SEPARATOR}`, 'y')
/** Optimisers leave out the space after a flag, as in `a1 1 0 00.5.5`. */
const FLAG_ITEM = new RegExp(`([01])${SEPARATOR}`, 'y')
const BLANK = new RegExp(`^${SPACE}*$`)

/** The last control point of a curve, for the smooth curve that may follow it. */
interface Handle {
  readonly kind: 'cubic' | 'quadratic'
  readonly point: Point
}

interface Step {
  readonly command: string
  readonly args: readonly number[]
}

interface Group {
  readonly args: readonly number[]
  readonly end: number
}

/** Reads the arguments of one command. Null when one is missing or makes no sense. */
function readGroup(data: string, start: number, kinds: string): Group | null {
  const args: number[] = []
  let position = start
  for (const kind of kinds) {
    const item = kind === 'f' ? FLAG_ITEM : NUMBER_ITEM
    item.lastIndex = position
    const match = item.exec(data)
    const value = match ? Number(match[1]) : Number.NaN
    if (!Number.isFinite(value)) return null
    args.push(value)
    position = item.lastIndex
  }
  return { args, end: position }
}

function startsWithNumber(data: string, position: number): boolean {
  NUMBER_ITEM.lastIndex = position
  return NUMBER_ITEM.test(data)
}

/** Commands that get more arguments than they need are repeated, and a repeated move draws lines. */
const repeated = (command: string): string => ({ M: 'L', m: 'l' })[command] ?? command

/** Splits path data into steps with all their arguments, up to the first mistake. */
function readSteps(data: string): { readonly steps: readonly Step[]; readonly isComplete: boolean } {
  const steps: Step[] = []
  let position = 0
  while (position < data.length) {
    COMMAND.lastIndex = position
    let command = COMMAND.exec(data)?.[1] ?? ''
    const kinds = ARGUMENTS[command.toUpperCase()]
    const isAllowed = steps.length > 0 || command.toUpperCase() === 'M'
    if (kinds === undefined || !isAllowed) return { steps, isComplete: false }
    position = COMMAND.lastIndex
    do {
      const group = readGroup(data, position, kinds)
      if (!group) return { steps, isComplete: false }
      steps.push({ command, args: group.args })
      command = repeated(command)
      position = group.end
    } while (kinds !== '' && startsWithNumber(data, position))
  }
  return { steps, isComplete: true }
}

const ORIGIN: Point = { x: 0, y: 0 }

/** Draws one step and returns the handle it leaves behind, if any. */
function draw(outline: Outline, { command, args }: Step, last: Handle | null): Handle | null {
  const here = outline.position()
  const base = command === command.toLowerCase() ? here : ORIGIN
  const at = (index: number): Point => ({ x: base.x + args[index], y: base.y + args[index + 1] })
  const mirrored = (kind: Handle['kind']): Point =>
    last?.kind === kind ? { x: 2 * here.x - last.point.x, y: 2 * here.y - last.point.y } : here
  const cubic = (c1: Point, c2: Point, to: Point): Handle => {
    outline.cubicTo(c1, c2, to)
    return { kind: 'cubic', point: c2 }
  }
  const quadratic = (control: Point, to: Point): Handle => {
    outline.quadraticTo(control, to)
    return { kind: 'quadratic', point: control }
  }

  switch (command.toUpperCase()) {
    case 'M':
      outline.moveTo(at(0))
      return null
    case 'L':
      outline.lineTo(at(0))
      return null
    case 'H':
      outline.lineTo({ x: base.x + args[0], y: here.y })
      return null
    case 'V':
      outline.lineTo({ x: here.x, y: base.y + args[0] })
      return null
    case 'C':
      return cubic(at(0), at(2), at(4))
    case 'S':
      return cubic(mirrored('cubic'), at(0), at(2))
    case 'Q':
      return quadratic(at(0), at(2))
    case 'T':
      return quadratic(mirrored('quadratic'), at(0))
    case 'A': {
      const [rx, ry, rotation, large, sweep] = args
      outline.arcTo({ rx, ry, rotation, isLarge: large === 1, isClockwise: sweep === 1 }, at(5))
      return null
    }
    default:
      outline.close()
      return null
  }
}

/** Reads the `d` attribute of a path. */
export function parsePath(data: string): PathData {
  if (BLANK.test(data)) return { subPaths: [], isComplete: true }
  const { steps, isComplete } = readSteps(data)
  const outline = createOutline()
  let handle: Handle | null = null
  for (const step of steps) handle = draw(outline, step, handle)
  return { subPaths: outline.finish(), isComplete }
}
