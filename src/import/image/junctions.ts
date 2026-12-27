import type { Point } from '../../core/types'
import type { Arm, Pair } from './arms'
import { armOf, hasCorner, pairUp, pathThrough } from './arms'
import type { MeasuredInk } from './distance'
import type { Branch } from './graph'
import type { Sample } from './probe'
import { isInkBetween, keepOnInk, penStop, typicalReach } from './probe'
import type { Line } from './straight'
import { distanceBetween, distanceToLine, fitLine, meetingPoint, middleOf } from './straight'

/** A branch with its measured centre line. */
export interface MeasuredBranch extends Branch {
  readonly samples: readonly Sample[]
}

/** Where a line ends in a junction. */
export interface Anchor {
  readonly point: Point
  /** The line that carries on from here in the same direction, leading away. Empty when none does. */
  readonly beyond: readonly Sample[]
}

/** A line between two junctions or free ends. */
export interface Strand {
  /** At least two. */
  readonly samples: readonly Sample[]
  /** Null at a free end. */
  readonly start: Anchor | null
  readonly end: Anchor | null
}

/** A branch as seen from both of its ends. */
interface Span {
  readonly from: number
  readonly to: number
  readonly start: Arm
  readonly end: Arm
}

/** Arms that meet, and a point in the ink not far from where they do. */
interface Knot {
  readonly arms: readonly Arm[]
  readonly home: Point
}

/** Two junctions this many half-widths apart may still be one crossing at a shallow angle. */
const MAX_BRIDGE = 6
/** Junctions this close are one whatever the lines look like. */
const MIN_BRIDGE = 0.75
/** But a row of close junctions is only one as long as all of it lies within this many half-widths. */
const MAX_SPREAD = 1.5
/** Lines belong to one crossing when all of them pass within this many half-widths of one point. */
const MAX_MISS = 0.35
/** An aim taken over a few pixels can be off by about two degrees: this much sideways per pixel ahead. */
const AIM_ERROR = 0.035
/** Cosine of the widest angle between two lines whose tip can fill with ink. */
const MIN_SHARPNESS = 0.5
/** Unless three lines agree on it, a junction lies within this many half-widths of where thinning put it. */
const MAX_SHIFT = 2
/** Rounds in which a junction and the directions of the curved lines there settle on each other. */
const ROUNDS = 3

/** Finds the one point where the lines of each junction really meet, undoing what thinning did to it. */
export function placeJunctions(branches: readonly MeasuredBranch[], ink: MeasuredInk): readonly Strand[] {
  const spans = branches.map(({ from, to, samples }): Span => {
    return { from, to, start: armOf(samples), end: armOf(samples.toReversed()) }
  })
  const knots = gatherArms(spans, ink)
  const freeEnds = new Set(knots.filter(({ arms }) => arms.length === 1).flatMap(({ arms }) => arms))
  const loose = new Set(
    spans.flatMap(({ start, end }) => [...(freeEnds.has(end) ? [start] : []), ...(freeEnds.has(start) ? [end] : [])]),
  )
  const anchors = new Map(knots.flatMap((knot) => anchorsOf(knot, loose, ink)))

  return spans.flatMap(({ start, end }) => {
    const [from, to] = [anchors.get(start), anchors.get(end)]
    // Whatever has lost its anchor was never drawn: bridges inside a crossing, stems of sharp corners, hidden stubs.
    return from === undefined || to === undefined ? [] : [{ samples: start.samples, start: from, end: to }]
  })
}

/** Groups the arms that meet, taking a single crossing that thinning pulled apart for what it is. */
function gatherArms(spans: readonly Span[], ink: MeasuredInk): readonly Knot[] {
  const armsAt = new Map<number, readonly Arm[]>()
  for (const { from, to, start, end } of spans) {
    armsAt.set(from, [...(armsAt.get(from) ?? []), start])
    armsAt.set(to, [...(armsAt.get(to) ?? []), end])
  }
  const knots = new Map([...armsAt].map(([node, arms]): [number, Knot] => [node, { arms, home: middleOfStarts(arms) }]))
  const isBridge = ({ from, to, start }: Span): boolean =>
    [from, to].every((node) => (armsAt.get(node)?.length ?? 0) > 2) && lengthInReach(start) <= MAX_BRIDGE
  const bridges = spans.filter(isBridge).toSorted((a, b) => a.start.samples.length - b.start.samples.length)

  const farEnds = new Map(spans.flatMap(({ start, end }): [Arm, Arm][] => [[start, end], [end, start]]))
  const movedTo = new Map<number, number>()
  const find = (node: number): number => {
    let current = node
    for (let next = movedTo.get(current); next !== undefined; next = movedTo.get(current)) current = next
    return current
  }
  for (const bridge of bridges) {
    const [from, to] = [find(bridge.from), find(bridge.to)]
    const [a, b] = [knots.get(from), knots.get(to)]
    if (from === to || !a || !b || hasShorterWay(a.arms, b.arms, bridge, farEnds)) continue
    const arms = [...a.arms, ...b.arms].filter((arm) => arm !== bridge.start && arm !== bridge.end)
    const home = commonPoint(arms, bridge, ink)
    if (!home) continue
    knots.delete(from)
    knots.set(to, { arms, home })
    movedTo.set(from, to)
  }
  return [...knots.values()]
}

const middleOfStarts = (arms: readonly Arm[]): Point => middleOf(arms.map(({ samples }) => samples[0]))

const lengthInReach = ({ samples }: Arm): number =>
  samples.length / Math.max(samples[0].reach, samples[samples.length - 1].reach)

/** Of several ways between two junctions only the shortest can be blur. The others go around something. */
function hasShorterWay(
  from: readonly Arm[],
  to: readonly Arm[],
  { start: { samples } }: Span,
  farEnds: ReadonlyMap<Arm, Arm>,
): boolean {
  return from.some((arm) => arm.samples.length < samples.length && to.some((other) => other === farEnds.get(arm)))
}

/** Half-width of the lines themselves. The ink is wider where they meet. */
const reachOf = (arms: readonly Arm[]): number =>
  typicalReach(arms.flatMap(({ near, samples }) => (near.length > 0 ? near : samples.slice(0, 1))))

const aimsOf = (arms: readonly Arm[]): readonly Line[] => arms.flatMap(({ aim }) => aim ?? [])

/** Where the arms at both ends of a bridge meet if the bridge is only the blur of a single crossing. */
function commonPoint(arms: readonly Arm[], { start }: Span, ink: MeasuredInk): Point | null {
  const middle = middleOf(start.samples)
  const reach = start.samples.reduce((widest, sample) => Math.max(widest, sample.reach), 0)
  const areClose = arms.every(({ samples }) => distanceBetween(samples[0], middle) <= MAX_SPREAD * reach)
  if (areClose && lengthInReach(start) <= MIN_BRIDGE) return middle

  const target = meetingPoint(aimsOf(arms), middle)
  const isOnBridge = start.samples.some((sample) => distanceBetween(sample, target) <= reach)
  const isInSight = arms.every(({ samples }) => isInkBetween(samples[0], target, ink))
  // No allowance here: a crossing left in two hardly shows, but lines that are wrongly brought together bend.
  return isOnBridge && isInSight && isAgreed(target, arms, reach, 0) ? target : null
}

/** Whether three or more lines of half-width `reach` all aim at a point. That does not happen by chance. */
function isAgreed(point: Point, arms: readonly Arm[], reach: number, aimError: number): boolean {
  const misses = arms.flatMap(({ near, aim }) => {
    return aim ? [distanceToLine(point, aim) - aimError * distanceBetween(point, near[0])] : []
  })
  return misses.length > 2 && misses.every((miss) => miss <= MAX_MISS * reach)
}

/** What the arms of one junction run into. `loose` holds all arms with a free end on the other side. */
function anchorsOf(
  { arms, home }: Knot,
  loose: ReadonlySet<Arm>,
  ink: MeasuredInk,
): readonly (readonly [Arm, Anchor | null])[] {
  if (arms.length === 1) return [[arms[0], null]]
  const corner = arms.length === 3 ? sharpCorner(arms, loose, ink) : null
  if (corner) return corner.sides.map((arm) => [arm, { point: corner.tip, beyond: [] }])

  const pairs = pairUp(arms)
  const point = crossingOf(arms, pairs, home, ink)
  const drawn = arms.filter((arm) => !(loose.has(arm) && isHidden(arm, point, ink)))
  return drawn.map((arm) => {
    const partner = pairs.find((pair) => pair.includes(arm))?.find((other) => other !== arm)
    return [arm, { point, beyond: partner?.samples ?? [] }]
  })
}

/** A junction can turn out to lie at the far end of a side line, which then ends inside the pen's own dot there. */
function isHidden({ samples }: Arm, junction: Point, ink: MeasuredInk): boolean {
  const { reach } = samples[samples.length - 1]
  const end = penStop(samples, reach, ink).point
  return distanceBetween(junction, end) < Math.min(reach, distanceBetween(junction, samples[0]))
}

interface SharpCorner {
  readonly sides: readonly Arm[]
  readonly tip: Point
}

/**
 * Ink fills the tip of a sharp V, so thinning gives it a stem. The two lines themselves aim at the end of
 * that stem, where those of a real Y aim at its start.
 */
function sharpCorner(arms: readonly Arm[], loose: ReadonlySet<Arm>, ink: MeasuredInk): SharpCorner | null {
  for (const stem of arms.filter((arm) => loose.has(arm))) {
    const [fork, last] = [stem.samples[0], stem.samples[stem.samples.length - 1]]
    const sides = arms.filter((arm) => arm !== stem)
    const [a, b] = sides.map(({ aim }) => aim)
    if (!a || !b || a.direction.x * b.direction.x + a.direction.y * b.direction.y < MIN_SHARPNESS) continue

    const halfWidth = reachOf(sides)
    const end = penStop(stem.samples, last.reach, ink, halfWidth).point
    const meeting = meetingPoint([a, b], end)
    const missOf = (point: Point): number => Math.max(distanceToLine(point, a), distanceToLine(point, b))
    const isTip = (point: Point): boolean => {
      const fromFork = distanceBetween(point, fork)
      return distanceBetween(point, end) < fromFork && missOf(point) <= MAX_MISS * fork.reach + AIM_ERROR * fromFork
    }
    if (!isTip(end) && !isTip(meeting)) continue
    // A mitred tip ends in a needle, which the pen can only follow while it is about as wide as the lines.
    const wide = stem.samples.findLast(({ reach }) => reach >= halfWidth) ?? fork
    const tip = keepOnInk(end, wide, halfWidth, ink)
    if (isInkBetween(fork, tip, ink)) return { sides, tip }
  }
  return null
}

function crossingOf(arms: readonly Arm[], pairs: readonly Pair[], home: Point, ink: MeasuredInk): Point {
  const smooth = pairs.filter((pair) => !hasCorner(pair))
  const paths = smooth.map(pathThrough)
  // A line with a corner in the junction is as good as two that end there.
  const ending = aimsOf(arms.filter((arm) => !smooth.flat().includes(arm)))
  let crossing = meetingPoint(aimsOf(arms), home)
  for (let round = 0; round < ROUNDS; round++) {
    const tangents = paths.map((path) => tangentNear(path, crossing))
    // A line that passes through counts for both of its arms.
    crossing = meetingPoint([...tangents, ...tangents, ...ending], home)
  }
  const reach = reachOf(arms)
  const widest = Math.max(...arms.map(({ samples }) => samples[0].reach))
  const isNear = distanceBetween(crossing, home) <= MAX_SHIFT * widest
  return isNear || isAgreed(crossing, arms, reach, AIM_ERROR) ? keepOnInk(crossing, home, reach, ink) : home
}

/** Direction of a path where it passes closest to a point. */
function tangentNear(path: readonly Point[], point: Point): Line {
  const nearest = path.reduce(
    (best, step, i) => (distanceBetween(step, point) < distanceBetween(path[best], point) ? i : best),
    0,
  )
  return fitLine(path.slice(Math.max(0, nearest - 1), nearest + 2))
}
