import type { Point, Segment, SubPath } from '../core/types'

/**
 * What a flat nib leaves when it is held upright and pulled along a line: a bold
 * band where the line runs across, a hairline where it runs up or down, and a
 * taper in every corner between the two.
 */
export interface Ribbon {
  /** Closed outlines of the bold parts. */
  readonly bands: readonly SubPath[]
  /** The upright parts that no band covers. */
  readonly hairs: readonly SubPath[]
}

/** A stretch of the line in which x only grows, only shrinks, or stands still. */
interface Run {
  readonly direction: -1 | 0 | 1
  readonly start: Point
  readonly segments: readonly Segment[]
}

const UPRIGHT = 1e-6

const directionOf = (from: Point, to: Point): Run['direction'] => {
  const dx = to.x - from.x
  if (Math.abs(dx) < UPRIGHT) return 0
  return dx > 0 ? 1 : -1
}

const endOf = ({ start, segments }: Pick<Run, 'start' | 'segments'>): Point => segments.at(-1)?.to ?? start

const isEmpty = (from: Point, { to }: Segment): boolean =>
  Math.abs(from.x - to.x) < UPRIGHT && Math.abs(from.y - to.y) < UPRIGHT

function splitIntoRuns({ start, segments }: SubPath): readonly Run[] {
  const runs: Run[] = []
  let from = start
  for (const segment of segments) {
    if (isEmpty(from, segment)) continue
    const direction = directionOf(from, segment.to)
    const last = runs.at(-1)
    if (last && last.direction === direction) runs[runs.length - 1] = { ...last, segments: [...last.segments, segment] }
    else runs.push({ direction, start: from, segments: [segment] })
    from = segment.to
  }
  return runs
}

/** A closed line may start in the middle of a run; put the two halves back together. */
function joinEnds(runs: readonly Run[]): readonly Run[] {
  const first = runs[0]
  const last = runs.at(-1)
  if (!first || !last || runs.length < 2 || first.direction !== last.direction) return runs
  return [{ ...last, segments: [...last.segments, ...first.segments] }, ...runs.slice(1, -1)]
}

const lower = ({ x, y }: Point, nib: number): Point => ({ x, y: y + nib })

const lowerSegment = (segment: Segment, nib: number): Segment =>
  segment.kind === 'line'
    ? { kind: 'line', to: lower(segment.to, nib) }
    : { kind: 'cubic', c1: lower(segment.c1, nib), c2: lower(segment.c2, nib), to: lower(segment.to, nib) }

function reverse(start: Point, segments: readonly Segment[]): readonly Segment[] {
  const starts = [start, ...segments.map((segment) => segment.to)]
  return segments
    .map((segment, i): Segment => {
      const to = starts[i] ?? start
      return segment.kind === 'line' ? { kind: 'line', to } : { kind: 'cubic', c1: segment.c2, c2: segment.c1, to }
    })
    .toReversed()
}

function toBand({ start, segments }: Run, nib: number): SubPath {
  const lowered = segments.map((segment) => lowerSegment(segment, nib))
  const back = reverse(lower(start, nib), lowered)
  return {
    start,
    segments: [...segments, { kind: 'line', to: lower(endOf({ start, segments }), nib) }, ...back],
    closed: true,
  }
}

interface Neighbours {
  readonly before: boolean
  readonly after: boolean
}

/** The nib is as tall as it is, so an upright line covers its own length plus one nib, minus what the bands cover. */
function toHair({ start, segments }: Run, nib: number, { before, after }: Neighbours): SubPath | null {
  const end = endOf({ start, segments })
  const goesDown = end.y > start.y
  const [top, bottom] = goesDown ? [start.y, end.y] : [end.y, start.y]
  const [bandAtTop, bandAtBottom] = goesDown ? [before, after] : [after, before]
  const from = bandAtTop ? top + nib : top
  const to = bandAtBottom ? bottom : bottom + nib
  if (to - from < UPRIGHT) return null
  return { start: { x: start.x, y: from }, segments: [{ kind: 'line', to: { x: start.x, y: to } }], closed: false }
}

export function makeRibbon(path: SubPath, nib: number): Ribbon {
  const split = splitIntoRuns(path)
  const runs = path.closed ? joinEnds(split) : split
  const hairs = runs.flatMap((run, i) => {
    if (run.direction !== 0) return []
    const hair = toHair(run, nib, { before: path.closed || i > 0, after: path.closed || i < runs.length - 1 })
    return hair ? [hair] : []
  })
  return { bands: runs.filter((run) => run.direction !== 0).map((run) => toBand(run, nib)), hairs }
}
