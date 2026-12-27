import { describe, expect, test } from 'vitest'
import { APART, DRAWING, PARKED, type Pose } from './assembly'
import { poseRoute, poseAlong, routeSeconds } from './poseRoute'

/** The rib leaves the slot and the rim's notches only above this height, mm. */
const CLEAR_OF_THE_RIM = 19

const samples = (from: Pose, to: Pose): readonly Pose[] => {
  const route = poseRoute(from, to)
  const seconds = routeSeconds(route)
  return Array.from({ length: 101 }, (_, i) => poseAlong(route, (seconds * i) / 100))
}

describe('poseRoute', () => {
  test.each([
    ['drawing to parked', DRAWING, PARKED],
    ['parked to drawing', PARKED, DRAWING],
    ['apart to parked', APART, PARKED],
    ['parked to apart', PARKED, APART],
  ])('%s turns the carrier only once its rib is clear of the rim', (_, from, to) => {
    const poses = samples(from, to)
    const turning = poses.filter(({ turnDeg }) => turnDeg > 0.01 && turnDeg < PARKED.turnDeg - 0.01)
    expect(turning.length).toBeGreaterThan(3)
    for (const { lift } of turning) expect(lift).toBeGreaterThanOrEqual(CLEAR_OF_THE_RIM)
  })

  test('starts and ends exactly where asked', () => {
    const poses = samples(DRAWING, PARKED)
    expect(poses[0]).toEqual(DRAWING)
    expect(poses.at(-1)).toEqual(PARKED)
  })

  test('slides straight when there is nothing to turn', () => {
    const poses = samples(APART, DRAWING)
    expect(poses.every(({ turnDeg }) => turnDeg === 0)).toBe(true)
    const lifts = poses.map(({ lift }) => lift)
    expect(lifts).toEqual([...lifts].toSorted((a, b) => b - a))
  })

  test('takes no time to stay put', () => {
    expect(routeSeconds(poseRoute(PARKED, PARKED))).toBe(0)
    expect(poseAlong(poseRoute(PARKED, PARKED), 1)).toEqual(PARKED)
  })
})
