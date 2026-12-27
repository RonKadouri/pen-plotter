import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { RIM_TO_TIP } from './assembly'
import pen from './pen.json'
import { CARRIER_FILES, RING_DOTS } from '../ui/home/carrierSizes'

const STL_HEADER = 84
const STL_RECORD = 50
/** The height at which the head of the carrier ends, printed head down. It rests on the sleeve's rim. */
const SHOULDER = 38
/** Between the pen's tip and the lower side of its black ring. */
const RING_HEIGHT = 19.2

/** A corner in the file visitors print: how far from the bore's axis, and how high. */
type Corner = readonly [radius: number, z: number]

function cornersOf(file: string, axis: readonly [number, number]): readonly Corner[] {
  const data = readFileSync(new URL(`../../public/models/${file}`, import.meta.url))
  return Array.from({ length: data.readUInt32LE(STL_HEADER - 4) * 3 }, (_, i) => {
    const at = STL_HEADER + Math.floor(i / 3) * STL_RECORD + 12 + (i % 3) * 12
    const [x, y, z] = [data.readFloatLE(at), data.readFloatLE(at + 4), data.readFloatLE(at + 8)]
    return [Math.hypot(x - axis[0], y - axis[1]), z]
  })
}

const CARRIER_AXIS = [87.982, 90] as const
/** The middle of each ring as they stand on the plate, by the number of dots. */
const RING_AXES = [[46.51, 89.99], [75.5, 89.99], [104.5, 89.99], [133.49, 89.99]] as const
/** Farther out than this belongs to another ring. */
const OWN_REACH = 12

const CARRIERS = RING_DOTS.map((dots) => `${CARRIER_FILES[dots]}.stl`)

/** How far from the axis the floor of a dent in the head is, and how much of the head's length one takes. */
const DENT_FLOOR = 10.2
const DENT_WIDTH = 2.6

/** The widest place of a part among the corners that are asked for. */
const widest = (corners: readonly Corner[], isAsked: (corner: Corner) => boolean): number => Math.max(...corners.filter(isAsked).map(([radius]) => radius))

test('each carrier is as wide as the test ring it is offered for', () => {
  // Over the ring's foot, which is wider and stays outside the mount.
  const rings = RING_AXES.map((axis) => widest(cornersOf('a1-mini-test-rings.stl', axis), ([radius, z]) => radius < OWN_REACH && z > 3))
  const carriers = CARRIERS.map((file) => widest(cornersOf(file, CARRIER_AXIS), ([, z]) => z > 60))

  expect(rings).toEqual(rings.toSorted((a, b) => a - b))
  // The next ring is 0.05 mm further.
  carriers.forEach((radius, i) => expect(Math.abs(radius - (rings[i] ?? 0))).toBeLessThan(0.015))
})

test.each(RING_DOTS)('the carrier for the ring with %s dots has as many dents in its head', (dots) => {
  const floors = cornersOf(`${CARRIER_FILES[dots]}.stl`, CARRIER_AXIS).filter(([radius, z]) => Math.abs(radius - DENT_FLOOR) < 0.02 && z > 1 && z < SHOULDER - 1)
  const heights = floors.map(([, z]) => z).toSorted((a, b) => a - b)
  const starts = heights.filter((z, i) => i === 0 || z - (heights[i - 1] ?? 0) > DENT_WIDTH / 2)

  expect(starts).toHaveLength(Number(dots))
})

test.each(CARRIERS)('%s stops the pen’s ring where the drawings show it', (file) => {
  const corners = cornersOf(file, CARRIER_AXIS)
  const ringAt = SHOULDER + RIM_TO_TIP - RING_HEIGHT
  const ringRadius = Math.max(...pen.nose.filter(([, y]) => y === RING_HEIGHT).map(([radius = 0]) => radius))

  // The cone: wide enough for the ring above this height, too narrow for it below.
  const cone = corners.filter(([radius, z]) => z > ringAt - 2 && z < ringAt + 2 && radius < 5.5)
  const wide = cone.filter(([radius]) => radius > ringRadius)
  const narrow = cone.filter(([radius]) => radius < ringRadius)
  expect(wide.length).toBeGreaterThan(0)
  expect(narrow.length).toBeGreaterThan(0)
  const [start, end] = [Math.max(...wide.map(([, z]) => z)), Math.min(...narrow.map(([, z]) => z))]
  expect(ringAt).toBeGreaterThanOrEqual(start - 0.01)
  expect(ringAt).toBeLessThanOrEqual(end + 0.01)
})
