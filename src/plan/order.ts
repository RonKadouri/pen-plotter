import type { Point, Stroke } from '../core/types'
import { checkStart, checkStrokes } from './checkInput'
import { distance } from './distance'
import { PointColumns } from './pointColumns'
import { PAPER_CORNER, travelDistance } from './travel'
import { untangle } from './twoOpt'
import { arrival, asDrawn, departure } from './visit'
import type { Visit } from './visit'

/** Only closed strokes need more than one round. Going on after this many would save under a thousandth on average. */
const MAX_ROUNDS = 5

/** A new starting point has to save at least this much, in mm. Anything smaller is rounding noise. */
const MIN_GAIN = 1e-6

/**
 * The strokes in an order, and drawn in directions, that keep the way through the air short: the nearest
 * stroke each time, then 2-opt. Lines may come back reversed and closed strokes with another starting
 * point, otherwise they are untouched. Never travels further than the order it was given.
 */
export function orderStrokes(strokes: readonly Stroke[], start: Point = PAPER_CORNER): readonly Stroke[] {
  checkStart(start)
  checkStrokes(strokes)
  if (strokes.length === 0) return strokes
  // The pen's starting place takes part as a dot that is always drawn first, so no step below has to treat it apart.
  const origin: Visit = { stroke: { points: [start], closed: false, pen: 0 }, from: 0 }
  const route = improve([origin, ...nearestFirst(strokes, start)])
  const ordered = route.slice(1).map(asDrawn)
  return travelDistance(ordered, start) < travelDistance(strokes, start) ? ordered : strokes
}

interface Way {
  readonly visit: Visit
  /** The numbers of all the ways to draw the same stroke, this one included. */
  readonly sameStroke: readonly number[]
}

/** The points where the pen could come down: both ends of an open stroke, any point of a closed one. */
function possibleStarts({ points, closed }: Stroke): readonly number[] {
  return closed ? points.map((_, index) => index) : [0, points.length - 1]
}

function waysToDraw(strokes: readonly Stroke[]): readonly Way[] {
  const ways: Way[] = []
  for (const stroke of strokes) {
    const starts = possibleStarts(stroke)
    const first = ways.length
    const sameStroke = starts.map((_, index) => first + index)
    for (const from of starts) ways.push({ visit: { stroke, from }, sameStroke })
  }
  return ways
}

/** Goes on to the nearest stroke that is left, until none are. */
function nearestFirst(strokes: readonly Stroke[], start: Point): readonly Visit[] {
  const ways = waysToDraw(strokes)
  const columns = new PointColumns(ways.map(({ visit }) => arrival(visit)))
  const route: Visit[] = []
  let pen = start
  while (route.length < strokes.length) {
    const [nearest] = columns.nearest(pen, 1)
    const { visit, sameStroke } = ways[nearest]
    for (const way of sameStroke) columns.remove(way)
    route.push(visit)
    pen = departure(visit)
  }
  return route
}

/** Untangling moves the best start of a closed stroke, and a new start opens ways to untangle, so they take turns. */
function improve(first: readonly Visit[]): readonly Visit[] {
  let route = first
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const untangled = untangle(route)
    route = chooseStarts(untangled)
    if (route === untangled) break
  }
  return route
}

/** Starts each closed stroke where it lies best between its neighbours. Returns the same route when all of them do. */
function chooseStarts(route: readonly Visit[]): readonly Visit[] {
  const result: Visit[] = [route[0]]
  let isChanged = false
  for (let place = 1; place < route.length; place += 1) {
    const visit = route[place]
    const better = visit.stroke.closed ? bestStart(result[place - 1], visit, route[place + 1]) : visit
    if (better !== visit) isChanged = true
    result.push(better)
  }
  return isChanged ? result : route
}

function bestStart(before: Visit, visit: Visit, after: Visit | undefined): Visit {
  const detour = (point: Point): number =>
    distance(departure(before), point) + (after ? distance(point, arrival(after)) : 0)
  let best = visit
  let shortest = detour(arrival(visit)) - MIN_GAIN
  visit.stroke.points.forEach((point, from) => {
    const length = detour(point)
    if (length >= shortest) return
    best = { stroke: visit.stroke, from }
    shortest = length
  })
  return best
}
