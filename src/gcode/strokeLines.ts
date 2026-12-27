import { type Heights, heightsOf } from '../core/heights'
import type { Paper, Point, Profile, Stroke } from '../core/types'
import { nozzleAt } from './nozzle'
import { formatNumber, formatSpeed } from './numbers'

/** mm per second. */
const VERTICAL_SPEED = 10

const speed = (mmPerSecond: number): string => `F${formatSpeed(mmPerSecond)}`
const height = (z: number): string => `Z${formatNumber(z)}`

/**
 * Travel over the start, touch, press, draw, release, lift. The tip rests in place while it presses and releases.
 * Only the height test gives heights of its own.
 */
export function strokeLines({ points, closed }: Stroke, paper: Paper, profile: Profile, heights: Pick<Heights, 'drawZ' | 'travelZ'> = heightsOf(profile)): readonly string[] {
  if (points.length === 0) return []

  const { contactZ } = profile
  const { drawZ, travelZ } = heights
  const y = (point: Point, z: number): string => `Y${formatNumber(nozzleAt(point, z, paper, profile).y)}`
  const xy = (point: Point, z: number): string => {
    const nozzle = nozzleAt(point, z, paper, profile)
    return `X${formatNumber(nozzle.x)} Y${formatNumber(nozzle.y)}`
  }

  const start = points[0]
  const end = closed ? start : points[points.length - 1]
  const stops = (closed ? [...points, start] : points).map((point) => xy(point, drawZ))
  const draws = stops.filter((stop, i) => i > 0 && stop !== stops[i - 1])

  const vertical = speed(VERTICAL_SPEED)
  // The height test begins above the paper, where there is nothing to press.
  const presses = drawZ < contactZ
  const touchZ = Math.max(drawZ, contactZ)

  return [
    `G1 ${xy(start, contactZ)} ${speed(profile.travelSpeed)}`,
    `G1 ${height(touchZ)} ${vertical}`,
    ...(presses ? [`G1 ${y(start, drawZ)} ${height(drawZ)} ${vertical}`] : []),
    ...draws.map((stop, i) => (i === 0 ? `G1 ${stop} ${speed(profile.drawSpeed)}` : `G1 ${stop}`)),
    ...(presses ? [`G1 ${y(end, contactZ)} ${height(contactZ)} ${vertical}`] : []),
    `G1 ${height(travelZ)} ${vertical}`,
  ]
}
