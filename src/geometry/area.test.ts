import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE, defaultProfile } from '../core/profile'
import type { Bounds, Paper, Point, Profile } from '../core/types'
import { drawingArea } from './area'
import { createDice } from './testkit'

const WHOLE_BED: Paper = { width: 180, height: 180, originX: 0, originY: 0 }
/** The bed, less the 15 mm offset and the 0.73 mm the tip slides when pressed. */
const BACK_LIMIT = 164.27206

const withOffset = (x: number, y: number): Profile => ({ ...DEFAULT_PROFILE, penOffset: { x, y } })

describe('drawingArea', () => {
  test('is 160 x 164.27 mm with the default profile and a sheet that covers the bed', () => {
    const area = drawingArea(DEFAULT_PROFILE, WHOLE_BED)
    expect(area).toEqual({ minX: 10, minY: 0, maxX: 170, maxY: expect.closeTo(BACK_LIMIT, 5) })
  })

  test('is the whole sheet when every part of it can be reached', () => {
    const sheet: Paper = { width: 148.3, height: 105.1, originX: 10.1, originY: 20.7 }
    expect(drawingArea(DEFAULT_PROFILE, sheet)).toEqual({ minX: 0, minY: 0, maxX: 148.3, maxY: 105.1 })
  })

  test('counts from the corner of the sheet, not of the bed', () => {
    const a5: Paper = { width: 148, height: 210, originX: 16, originY: 10 }
    expect(drawingArea(DEFAULT_PROFILE, a5)).toEqual({
      minX: 0,
      minY: 0,
      maxX: 148,
      maxY: expect.closeTo(BACK_LIMIT - 10, 5),
    })
  })

  test('stops 10 mm from the left and right edges of the bed, where the clips are, and not of the sheet', () => {
    const wide: Paper = { width: 170, height: 100, originX: 4, originY: 20 }
    expect(drawingArea(DEFAULT_PROFILE, wide)).toEqual({ minX: 6, minY: 0, maxX: 166, maxY: 100 })
    const a1 = defaultProfile('a1')
    expect(drawingArea(a1, { width: 256, height: 240, originX: 0, originY: 0 })).toEqual({ minX: 10, minY: 0, maxX: 246, maxY: 240 })
  })

  test('leaves out what hangs over the front and the sides of the bed', () => {
    const large: Paper = { width: 300, height: 300, originX: -20, originY: -5 }
    expect(drawingArea(DEFAULT_PROFILE, large)).toEqual({
      minX: 30,
      minY: 5,
      maxX: 190,
      maxY: expect.closeTo(BACK_LIMIT + 5, 5),
    })
  })

  test('loses a strip on the side the pen leans away from', () => {
    expect(drawingArea(withOffset(13, 15), WHOLE_BED)).toMatchObject({ minX: 13, maxX: 170 })
    expect(drawingArea(withOffset(-13, 15), WHOLE_BED)).toMatchObject({ minX: 10, maxX: 167 })
    expect(drawingArea(withOffset(0, -10), WHOLE_BED)).toMatchObject({ minY: 10, maxY: 180 })
  })

  test('is null when no part of the sheet can be reached', () => {
    const behind: Paper = { width: 100, height: 100, originX: 0, originY: 170 }
    const beside: Paper = { width: 100, height: 100, originX: 200, originY: 0 }
    const touching: Paper = { width: 100, height: 100, originX: 170, originY: 0 }
    for (const paper of [behind, beside, touching]) expect(drawingArea(DEFAULT_PROFILE, paper)).toBeNull()
  })

  test('is null rather than wrong when a value is missing', () => {
    expect(drawingArea(DEFAULT_PROFILE, { ...WHOLE_BED, width: NaN })).toBeNull()
    expect(drawingArea(DEFAULT_PROFILE, { ...WHOLE_BED, originY: NaN })).toBeNull()
    expect(drawingArea({ ...DEFAULT_PROFILE, contactZ: NaN }, WHOLE_BED)).toBeNull()
  })

  test('ends exactly where the spec’s own formula stops, at every height', () => {
    const dice = createDice(5)
    for (let round = 0; round < 3000; round++) {
      const profile: Profile = {
        ...DEFAULT_PROFILE,
        bed: { x: dice.number(100, 180), y: dice.number(100, 180) },
        penOffset: { x: dice.number(-30, 30), y: dice.number(-30, 30) },
        contactZ: dice.number(8, 15),
        leanDeg: dice.number(0, 45),
      }
      const paper: Paper = {
        width: dice.number(20, 250),
        height: dice.number(20, 250),
        originX: dice.number(-60, 120),
        originY: dice.number(-60, 120),
      }
      const reach = (point: Point): boolean => isReachable(point, profile, paper)
      const area = drawingArea(profile, paper)
      if (area === null) {
        expect(Array.from({ length: 20 }, () => dice.point(-20, 200)).some(reach), `round ${round}: missed`).toBe(false)
        continue
      }
      expect(sidesMovedOut(area, -HAIR).every(reach), `round ${round}: inside`).toBe(true)
      expect(sidesMovedOut(area, HAIR).some(reach), `round ${round}: outside`).toBe(false)
    }
  })
})

const HAIR = 1e-6

/** The middle of each side of the area, moved outwards. The reachable part is a rectangle, so these four settle it. */
function sidesMovedOut({ minX, minY, maxX, maxY }: Bounds, by: number): readonly Point[] {
  const [middleX, middleY] = [(minX + maxX) / 2, (minY + maxY) / 2]
  return [
    { x: minX - by, y: middleY },
    { x: maxX + by, y: middleY },
    { x: middleX, y: minY - by },
    { x: middleX, y: maxY + by },
  ]
}

/** Written from the spec: on the sheet, over the bed, 10 mm from its left and right edges, and the nozzle on the bed at travel, contact and drawing height. */
function isReachable({ x, y }: Point, profile: Profile, paper: Paper): boolean {
  const { bed, penOffset, contactZ, leanDeg } = profile
  const [drawZ, travelZ] = [contactZ - 2, contactZ + 4]
  const [bedX, bedY] = [x + paper.originX, y + paper.originY]
  const isOnSheet = x >= 0 && x <= paper.width && y >= 0 && y <= paper.height
  const isOverBed = bedX >= 10 && bedX <= bed.x - 10 && bedY >= 0 && bedY <= bed.y
  const nozzleX = bedX - penOffset.x
  const isNozzleOnBed = [travelZ, contactZ, (contactZ + drawZ) / 2, drawZ].every((z) => {
    const nozzleY = bedY + penOffset.y + Math.max(0, contactZ - z) * Math.tan((leanDeg / 180) * Math.PI)
    return nozzleX >= 0 && nozzleX <= bed.x && nozzleY >= 0 && nozzleY <= bed.y
  })
  return isOnSheet && isOverBed && isNozzleOnBed
}
