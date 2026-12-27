import type { Point } from '../../core/types'
import type { Corner } from './corners'
import { findCorners } from './corners'
import type { MeasuredInk } from './distance'
import type { Anchor, Strand } from './junctions'
import type { Sample } from './probe'
import { GUESS_WEIGHT, isInkBetween, keepOnInk, penStop, typicalReach } from './probe'
import { simplify } from './simplify'
import { blankStretch, relaxClosely, wavelengthOf } from './spline'
import { distanceBetween } from './straight'

/** Heavy enough to hold a point in place against any bending. */
const PIN_WEIGHT = 1e6
/** Points closer than this many pixels to the straight line between their neighbours are left out. */
const TOLERANCE = 0.05
/** This many wavelengths of what lies beyond an end take part in the smoothing. Farther off it makes no difference. */
const CONTEXT = 3
/** Smoothing over more than this share of its length would pull a loop together. */
const LOOP_SHARE = 1 / 3
/** Without a measurement for more than this many half-widths, a line is not in the blur of a junction but in a solid area. */
const LONGEST_BLUR = 4
/** In a solid area the thinned line is all there is to go by. */
const SOLID_WEIGHT = 0.3

/** The finished line between two junctions or free ends. */
export function settleLine({ samples, start, end }: Strand, ink: MeasuredInk): readonly Point[] {
  const corners = findCorners(samples, false)
  const cuts = [0, ...corners.map(({ index }) => index), samples.length - 1]
  const anchors = [start, ...cornerAnchors(corners, samples, ink), end]
  const pieces = cuts.slice(1).map((cut, i) => {
    const piece = samples.slice(cuts[i], cut + 1)
    return settlePiece({ samples: piece, start: anchors[i], end: anchors[i + 1] }, ink)
  })
  return chain(pieces)
}

/** The finished closed line. Its first point is not repeated at the end. */
export function settleLoop(samples: readonly Sample[], ink: MeasuredInk): readonly Point[] {
  const corners = findCorners(samples, true)
  if (corners.length === 0) return smoothLoop(samples, ink)
  const first = corners[0].index
  const turned = [...samples.slice(first), ...samples.slice(0, first + 1)]
  const cuts = [...corners.map(({ index }) => index - first), samples.length]
  const anchors = cornerAnchors(corners, samples, ink)
  const pieces = corners.map((_, i) => {
    const piece = turned.slice(cuts[i], cuts[i + 1] + 1)
    return settlePiece({ samples: piece, start: anchors[i], end: anchors[(i + 1) % anchors.length] }, ink)
  })
  return chain(pieces).slice(0, -1)
}

function cornerAnchors(corners: readonly Corner[], samples: readonly Sample[], ink: MeasuredInk): readonly Anchor[] {
  const reach = typicalReach(samples)
  return corners.map(({ index, point }) => ({ point: keepOnInk(point, samples[index], reach, ink), beyond: [] }))
}

const chain = (pieces: readonly (readonly Point[])[]): readonly Point[] =>
  pieces.flatMap((piece, i) => (i === 0 ? piece : piece.slice(1)))

function smoothLoop(samples: readonly Sample[], ink: MeasuredInk): readonly Point[] {
  const count = samples.length
  const wavelength = Math.min(wavelengthOf(samples), count * LOOP_SHARE)
  // Goes on around the loop on both sides, so that the seam is smoothed like the rest.
  const seam = Math.round(CONTEXT * wavelength)
  const around = Array.from({ length: count + 2 * seam }, (_, i) => samples[(((i - seam) % count) + count) % count])
  const line = relaxClosely(holdInSolids(around), wavelength).slice(seam, seam + count)
  return simplify(keepOnPicture(line, ink), TOLERANCE, true)
}

/** A stretch without corners. */
function settlePiece({ samples, start, end }: Strand, ink: MeasuredInk): readonly Point[] {
  const wavelength = wavelengthOf(samples)
  const contextOf = (anchor: Anchor | null): readonly Sample[] =>
    anchor ? approach(holdInSolids(anchor.beyond), anchor.point, ink).slice(1, 1 + Math.round(CONTEXT * wavelength)) : []
  const before = contextOf(start).toReversed()
  const held = holdInSolids(samples)
  const fromStart = start ? approach(held, start.point, ink) : held
  const own = end ? approach(fromStart.toReversed(), end.point, ink).toReversed() : fromStart
  const whole = relaxClosely([...before, ...own, ...contextOf(end)], wavelength)
  const line = whole.slice(before.length, before.length + own.length)

  const fromTip = start
    ? [start.point, ...line.slice(1)]
    : finishEnd(line.toReversed(), samples[0].reach, ink).toReversed()
  const toTip = end ? [...fromTip.slice(0, -1), end.point] : finishEnd(fromTip, samples[samples.length - 1].reach, ink)
  return simplify(keepOnPicture(toTip, ink), TOLERANCE, false)
}

/** Gives the thinned line a say wherever nothing was measured for too long to blame a junction or corner for it. */
function holdInSolids(samples: readonly Sample[]): readonly Sample[] {
  const isMeasured = ({ weight }: Sample): boolean => weight >= 1
  const stretch = new Uint32Array(samples.length)
  for (let start = 0, end = 1; end <= samples.length; end++) {
    if (end < samples.length && isMeasured(samples[end]) === isMeasured(samples[start])) continue
    stretch.fill(end - start, start, end)
    start = end
  }
  return samples.map((sample, i) => {
    const isBlur = stretch[i] <= LONGEST_BLUR * sample.reach
    return isMeasured(sample) || isBlur ? sample : { ...sample, weight: SOLID_WEIGHT }
  })
}

/** Smoothing can push the end of a line a hair over the border it runs up to. */
const keepOnPicture = (line: readonly Point[], { stride, rows }: MeasuredInk): readonly Point[] =>
  line.map(({ x, y }) => ({ x: Math.min(stride - 2, Math.max(0, x)), y: Math.min(rows - 2, Math.max(0, y)) }))

/**
 * Leads a line that starts in the blur of a junction or corner to the fixed point there. The samples in the blur
 * give way to a straight stretch without weight, so the clean part decides how the line arrives. Where the ink does
 * not allow that, the straight stretch goes as far as it can, and from there on the samples stay as mere guesses.
 */
function approach(samples: readonly Sample[], anchor: Point, ink: MeasuredInk): readonly Sample[] {
  if (samples.length === 0) return []
  const first = cleanStart(samples, anchor)
  const clean = first === -1 ? samples.length - 1 : first
  const seen = isInkBetween(samples[clean], anchor, ink) ? clean : lastInSight(samples, anchor, ink)
  const guesses = samples.slice(seen, clean).map((sample) => ({ ...sample, weight: GUESS_WEIGHT }))
  const pin = { ...anchor, weight: PIN_WEIGHT, reach: samples[0].reach }
  return [pin, ...blankStretch(pin, samples[seen]), ...guesses, ...samples.slice(clean)]
}

/** Number of the last sample before the ink between the anchor and the samples ends for the first time. */
function lastInSight(samples: readonly Sample[], anchor: Point, ink: MeasuredInk): number {
  const hidden = samples.findIndex((sample) => !isInkBetween(sample, anchor, ink))
  return Math.max(0, hidden - 1)
}

/** The first sample that lies clear of the blur around the start and leads away from the anchor. */
function cleanStart(samples: readonly Sample[], anchor: Point): number {
  const { reach } = samples[0]
  return samples.findIndex((sample, i) => {
    const next = samples[Math.min(samples.length - 1, i + 2)]
    const leadsAway = distanceBetween(next, anchor) >= distanceBetween(sample, anchor)
    return (
      sample.weight > GUESS_WEIGHT &&
      leadsAway &&
      distanceBetween(sample, samples[0]) >= reach &&
      distanceBetween(sample, anchor) >= reach / 2
    )
  })
}

/** Takes a free end to where the pen stopped, which can be before or behind the last point. */
function finishEnd(line: readonly Point[], reach: number, ink: MeasuredInk): readonly Point[] {
  const { point, ahead } = penStop(line, reach, ink)
  const end = line[line.length - 1]
  return [...line.filter((other) => ahead > 0 || distanceBetween(other, end) > -ahead), point]
}
