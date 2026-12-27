import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { decodePart, type PartMesh } from './decodePart'

const load = (name: string): PartMesh => {
  const file = readFileSync(new URL(`./models/${name}.bin`, import.meta.url))
  return decodePart(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength))
}

const sizeOf = ({ positions }: PartMesh): readonly number[] =>
  [0, 1, 2].map((axis) => {
    const values = Array.from(positions).filter((_, i) => i % 3 === axis)
    const span = values.reduce(
      (range, value) => ({ low: Math.min(range.low, value), high: Math.max(range.high, value) }),
      { low: Infinity, high: -Infinity },
    )
    return Math.round((span.high - span.low) * 10) / 10
  })

type Point = readonly [number, number, number]

const pointsOf = ({ positions }: PartMesh, edges: Uint16Array): readonly Point[] =>
  Array.from(edges, (index) => [positions[index * 3] ?? 0, positions[index * 3 + 1] ?? 0, positions[index * 3 + 2] ?? 0])

/** Follows lines that share an end, and gives the size of each drawn figure. */
function figureSizes(part: PartMesh): readonly number[] {
  const points = pointsOf(part, part.edges)
  const parents = new Map<string, string>()
  const rootOf = (place: string): string => {
    const parent = parents.get(place) ?? place
    return parent === place ? place : rootOf(parent)
  }
  // Corners are repeated on both sides of an edge, so lines meet by place and not by number.
  points.forEach((point, i) => {
    if (i % 2 === 1) parents.set(rootOf(String(points[i - 1])), rootOf(String(point)))
  })
  const figures = new Map<string, readonly (readonly [number, number])[]>()
  for (const point of points) {
    const root = rootOf(String(point))
    const spans = figures.get(root) ?? point.map((value) => [value, value] as const)
    figures.set(root, spans.map(([low, high], axis) => [Math.min(low, point[axis] ?? low), Math.max(high, point[axis] ?? high)] as const))
  }
  return [...figures.values()].map((spans) => Math.hypot(...spans.map(([low, high]) => high - low)))
}

describe('decodePart', () => {
  test('the mount keeps its printed size', () => {
    expect(sizeOf(load('mount'))).toEqual([53, 60, 74])
  })

  test('the pen carrier keeps its printed size', () => {
    expect(sizeOf(load('carrier'))).toEqual([22, 26, 107.8])
  })

  test.each(['mount', 'carrier'])('every index in %s points at a vertex', (name) => {
    const part = load(name)
    const vertices = part.positions.length / 3
    const highest = [part.indices, part.edges, part.slotEdges].reduce(
      (top, list) => list.reduce((a, b) => Math.max(a, b), top),
      0,
    )
    expect(highest).toBeLessThan(vertices)
    expect(part.normals).toHaveLength(part.positions.length)
  })

  test('the rib of the carrier faces the front and its thin end points down', () => {
    const { positions } = load('carrier')
    const points = Array.from({ length: positions.length / 3 }, (_, i) => positions.subarray(i * 3, i * 3 + 3))
    const front = points.reduce((low, point) => Math.min(low, point[1] ?? 0), Infinity)
    expect(front).toBeCloseTo(-15, 1)
    const widest = (at: (z: number) => boolean): number =>
      points.filter((point) => at(point[2] ?? 0)).reduce((wide, point) => Math.max(wide, Math.abs(point[0] ?? 0)), 0)
    expect(widest((z) => z > 1)).toBeCloseTo(11, 1)
    expect(widest((z) => z < -1)).toBeCloseTo(8.12, 1)
  })

  test('keeps the lines of the air slots apart, on the right side of the mount', () => {
    const mount = load('mount')
    const slots = pointsOf(mount, mount.slotEdges)
    expect(slots.length).toBeGreaterThan(100)
    expect(slots.every(([x, y, z]) => x > 25 && y > 37 && y < 49 && z > -41 && z < -32)).toBe(true)
    expect(load('carrier').slotEdges).toHaveLength(0)
  })

  test.each(['mount', 'carrier'])('the drawing of the %s has no loose ticks', (name) => {
    // The smallest figures that belong there are the dents in the carrier's head, 3.5 mm from corner to corner.
    expect(Math.min(...figureSizes(load(name)))).toBeGreaterThan(3)
  })

  test('refuses a file that is too short', () => {
    expect(() => decodePart(new ArrayBuffer(12))).toThrow(/model file/i)
  })
})
