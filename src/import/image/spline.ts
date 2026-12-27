import type { Point } from '../../core/types'
import type { Sample } from './probe'
import { GUESS_WEIGHT, typicalReach } from './probe'
import { distanceBetween } from './straight'

/** A pen this wide cannot have drawn a finer wiggle, so anything shorter is the pixel grid or the paper. */
const WAVELENGTH_PER_REACH = 6
const MIN_WAVELENGTH = 12

/** A line may miss the pixel it was thinned to by this much. */
const PIXEL_ERROR = 1
/** Where the ink is wide a line may miss the middle by this many half-widths. */
const MAX_STRAY = 0.25
/** Pulling this much harder has the same effect as a ruler that gives way to wiggles half as long. */
const FIRMER = 16

/** The arrays below start and end with this many zeros, so the first and last samples need no special case. */
const PAD = 2

/** The shortest wiggle, in samples, that a line of this width can really have. */
export const wavelengthOf = (samples: readonly Sample[]): number =>
  Math.max(MIN_WAVELENGTH, WAVELENGTH_PER_REACH * typicalReach(samples))

/**
 * Fills the way between two samples with samples a pixel apart. They hardly pull, so over a short gap the
 * line is free to carry on as it came, but over a long one they keep it from swinging out.
 */
export function blankStretch(from: Sample, to: Sample): readonly Sample[] {
  const steps = Math.max(1, Math.round(distanceBetween(from, to)))
  return Array.from({ length: steps - 1 }, (_, i) => {
    const share = (i + 1) / steps
    const [x, y] = [from.x + (to.x - from.x) * share, from.y + (to.y - from.y) * share]
    return { x, y, weight: GUESS_WEIGHT, reach: from.reach }
  })
}

/**
 * The calmest line that keeps close to its samples. In a solid area few of them pull with any force and a stiff
 * ruler can swing out, so those it strays from pull harder until it fits. The rest of the line stays calm.
 */
export function relaxClosely(samples: readonly Sample[], wavelength: number): readonly Point[] {
  const line = relax(samples, wavelength)
  const isAstray = (sample: Sample, i: number): boolean =>
    distanceBetween(line[i], sample) > Math.max(PIXEL_ERROR, MAX_STRAY * sample.reach)
  if (!samples.some(isAstray)) return line
  const firmer = samples.map((sample, i) => {
    return isAstray(sample, i) ? { ...sample, weight: FIRMER * sample.weight } : sample
  })
  return relaxClosely(firmer, wavelength)
}

/**
 * The calmest line through a row of samples. Like a springy ruler held by rubber bands: each sample pulls
 * the line towards itself by its weight, and the ruler resists bending. Wiggles shorter than `wavelength`
 * samples disappear, longer curves stay, and a stretch without weight is bridged smoothly.
 *
 * It minimises sum(weight * miss^2) + stiffness * sum(bend^2), where the bend at a sample is how far it
 * lies from the straight line between its neighbours. That is a system of equations with five diagonals,
 * solved by one pass down (into `pivot`, `next`, `after`) and one pass back up.
 */
export function relax(samples: readonly Sample[], wavelength: number): readonly Point[] {
  const count = samples.length
  if (count < 3) return samples.map(({ x, y }) => ({ x, y }))

  const stiffness = (wavelength / (2 * Math.PI)) ** 4
  // A ruler does not resist bending at its very ends, where there is a neighbour on one side only.
  const stiffnessAt = (i: number): number => (i > 0 && i < count - 1 ? stiffness : 0)
  const zeros = (): Float64Array => new Float64Array(count + 2 * PAD)
  const [pivot, next, after, x, y] = [zeros(), zeros(), zeros(), zeros(), zeros()]

  for (let i = 0; i < count; i++) {
    const k = i + PAD
    const { weight } = samples[i]
    const own = weight + stiffnessAt(i - 1) + 4 * stiffnessAt(i) + stiffnessAt(i + 1)
    pivot[k] = own - pivot[k - 1] * next[k - 1] ** 2 - pivot[k - 2] * after[k - 2] ** 2
    next[k] = (-2 * (stiffnessAt(i) + stiffnessAt(i + 1)) - pivot[k - 1] * next[k - 1] * after[k - 1]) / pivot[k]
    after[k] = stiffnessAt(i + 1) / pivot[k]
    x[k] = weight * samples[i].x - next[k - 1] * x[k - 1] - after[k - 2] * x[k - 2]
    y[k] = weight * samples[i].y - next[k - 1] * y[k - 1] - after[k - 2] * y[k - 2]
  }
  for (let k = count + PAD - 1; k >= PAD; k--) {
    x[k] = x[k] / pivot[k] - next[k] * x[k + 1] - after[k] * x[k + 2]
    y[k] = y[k] / pivot[k] - next[k] * y[k + 1] - after[k] * y[k + 2]
  }
  return samples.map((_, i) => ({ x: x[i + PAD], y: y[i + PAD] }))
}
