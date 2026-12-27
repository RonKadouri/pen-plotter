import type { GrayImage } from '../../core/types'
import { checkImage } from './gray'

const LEVELS = 256
/** Used for a blank white page, where any threshold would do. */
const MIDDLE_GREY = 128
/** Neighbours further apart in tone than this may be ink next to paper. */
const MIN_EDGE = 20
/** An edge must also stand out this many times above the grain of the paper. */
const EDGE_OVER_GRAIN = 9
/** Without a single edge, only a difference this large is a picture. Less is a shadow on an empty page. */
const MIN_SOFT_CONTRAST = 64
/** Pixels compared are this far apart, so that a softened edge has room to change from ink to paper. */
const PAIR_GAP = 2

/** How much weight each of the 256 grey levels has. */
type Tones = Float64Array

/** Running totals: entry `t` covers everything darker than `t`. */
interface Darker {
  readonly weight: Float64Array
  readonly sum: Float64Array
}

/**
 * Otsu's method, which finds the threshold that best splits pixels into two tones, applied to the
 * pixels beside edges. On all pixels it goes wrong with thin lines on unevenly lit paper: so little is
 * ink that cutting the paper in half scores higher. Beside edges, ink and paper weigh the same.
 */
export function autoThreshold(image: GrayImage): number {
  checkImage(image)
  const edgeTones = tonesBesideEdges(countPairs(image))
  if (edgeTones.some((weight) => weight > 0)) return bestSplit(totalDarker(edgeTones))

  const allTones = countTones(image.data)
  const darker = totalDarker(allTones)
  const threshold = bestSplit(darker)
  if (toneContrast(darker, threshold) >= MIN_SOFT_CONTRAST) return threshold
  // Blank: nothing may count as ink, so stay at or below the darkest pixel.
  return Math.min(MIDDLE_GREY, allTones.findIndex((count) => count > 0))
}

function countTones(data: Uint8Array): Tones {
  const tones = new Float64Array(LEVELS)
  for (const value of data) tones[value]++
  return tones
}

/** How often each two tones are found together, side by side or one above the other: entry `a * LEVELS + b`. */
function countPairs({ width, height, data }: GrayImage): Uint32Array {
  const pairs = new Uint32Array(LEVELS * LEVELS)
  const countRow = (start: number, length: number, gap: number): void => {
    for (let i = start; i < start + length; i++) pairs[data[i] * LEVELS + data[i + gap]]++
  }
  for (let y = 0; y < height; y++) countRow(y * width, width - PAIR_GAP, PAIR_GAP)
  for (let y = 0; y < height - PAIR_GAP; y++) countRow(y * width, width, PAIR_GAP * width)
  return pairs
}

/** Both tones of every pair that differs sharply. Strong edges count for more than faint ones. */
function tonesBesideEdges(pairs: Uint32Array): Tones {
  const differenceIn = (pair: number): number => Math.abs(Math.floor(pair / LEVELS) - (pair % LEVELS))
  const differences = new Float64Array(LEVELS)
  pairs.forEach((count, pair) => {
    differences[differenceIn(pair)] += count
  })
  const minEdge = Math.max(MIN_EDGE, EDGE_OVER_GRAIN * medianLevel(differences))

  const tones = new Float64Array(LEVELS)
  pairs.forEach((count, pair) => {
    const difference = differenceIn(pair)
    if (difference < minEdge) return
    tones[Math.floor(pair / LEVELS)] += count * difference ** 2
    tones[pair % LEVELS] += count * difference ** 2
  })
  return tones
}

function medianLevel(counts: Float64Array): number {
  const half = counts.reduce((sum, count) => sum + count, 0) / 2
  let seen = 0
  return Math.max(0, counts.findIndex((count) => (seen += count) > half))
}

function totalDarker(tones: Tones): Darker {
  const weight = new Float64Array(LEVELS + 1)
  const sum = new Float64Array(LEVELS + 1)
  for (let level = 0; level < LEVELS; level++) {
    weight[level + 1] = weight[level] + tones[level]
    sum[level + 1] = sum[level] + tones[level] * level
  }
  return { weight, sum }
}

/** Difference between the average light and the average dark tone. Zero when one side is empty. */
function toneContrast({ weight, sum }: Darker, threshold: number): number {
  const dark = weight[threshold]
  const light = weight[LEVELS] - dark
  if (dark === 0 || light === 0) return 0
  return (sum[LEVELS] - sum[threshold]) / light - sum[threshold] / dark
}

/** Between two clean tones a whole range splits equally well. Its middle is the safest choice. */
function bestSplit(darker: Darker): number {
  const scores = Array.from({ length: LEVELS }, (_, threshold) => {
    const darkShare = darker.weight[threshold] / darker.weight[LEVELS]
    return darkShare * (1 - darkShare) * toneContrast(darker, threshold) ** 2
  })
  const best = Math.max(...scores)
  const isBest = (score: number): boolean => score >= best * (1 - Number.EPSILON * LEVELS)
  return Math.round((scores.findIndex(isBest) + scores.findLastIndex(isBest)) / 2)
}
