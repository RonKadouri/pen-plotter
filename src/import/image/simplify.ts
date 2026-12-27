import type { Point } from '../../core/types'

/**
 * Leaves out points as long as the line stays within `tolerance` of every one of them (Ramer, Douglas and
 * Peucker). A closed line does not repeat its first point, neither before nor after.
 */
export function simplify(points: readonly Point[], tolerance: number, isClosed: boolean): readonly Point[] {
  if (points.length < 3) return points
  const line = isClosed ? cutOpen(points) : points
  const keep = new Uint8Array(line.length)
  keep[0] = 1
  keep[line.length - 1] = 1

  const open: (readonly [number, number])[] = [[0, line.length - 1]]
  for (let next = open.pop(); next; next = open.pop()) {
    const [first, last] = next
    const { index, distance } = farthestBetween(line, first, last)
    if (distance <= tolerance) continue
    keep[index] = 1
    open.push([first, index], [index, last])
  }
  return line.filter((_, i) => keep[i] === 1 && !(isClosed && i === line.length - 1))
}

/**
 * Starts and ends a closed line at the point farthest from its first one. That is an outermost point, which
 * has to stay anyway, while the first may lie anywhere along a straight side.
 */
function cutOpen(points: readonly Point[]): readonly Point[] {
  const { index } = farthestBetween([...points, points[0]], 0, points.length)
  return [...points.slice(index), ...points.slice(0, index + 1)]
}

interface Farthest {
  readonly index: number
  readonly distance: number
}

/** The point farthest from the straight piece between two others. */
function farthestBetween(line: readonly Point[], first: number, last: number): Farthest {
  const from = line[first]
  const alongX = line[last].x - from.x
  const alongY = line[last].y - from.y
  const lengthSquared = alongX * alongX + alongY * alongY
  let index = first
  let farthest = 0
  for (let i = first + 1; i < last; i++) {
    const x = line[i].x - from.x
    const y = line[i].y - from.y
    const share = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, (x * alongX + y * alongY) / lengthSquared))
    const squared = (x - share * alongX) ** 2 + (y - share * alongY) ** 2
    if (squared <= farthest) continue
    index = i
    farthest = squared
  }
  return { index, distance: Math.sqrt(farthest) }
}
