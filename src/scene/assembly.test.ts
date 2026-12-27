import { describe, expect, test } from 'vitest'
import { DRAWING, PARKED, liftFromPress, slipFromPress, slotClarity, tipFromRim, type Vector } from './assembly'

describe('assembly', () => {
  test('parking raises the tip by the 16 mm the spec gives: 12 below the nozzle to 4 above it', () => {
    const raised = tipFromRim(PARKED)[2] - tipFromRim(DRAWING)[2]
    expect(raised).toBeCloseTo(16, 0)
  })

  test('the tip sits behind and below the rim, because the pen leans towards you', () => {
    const [x, y, z] = tipFromRim(DRAWING)
    expect(x).toBeCloseTo(0, 9)
    expect(y).toBeGreaterThan(0)
    expect(z).toBeLessThan(0)
  })

  test('pressing 2 mm slides the tip 0.73 mm, as in the spec', () => {
    expect(slipFromPress(2)).toBeCloseTo(0.73, 2)
  })

  test('the pen rises in its sleeve by exactly what keeps the tip on the paper', () => {
    const lift = liftFromPress(2)
    const risen = tipFromRim({ ...DRAWING, lift })[2] - tipFromRim(DRAWING)[2]
    expect(risen).toBeCloseTo(2, 9)
  })
})

describe('slotClarity', () => {
  /** An eye 330 mm away, turned about the mount like the slider on the page does. */
  const eyeAt = (turnDeg: number): Vector => [330 * Math.sin((turnDeg * Math.PI) / 180), -330 * Math.cos((turnDeg * Math.PI) / 180), 0]

  test('the lines of the air slots are gone when their wall is seen from the side', () => {
    expect(slotClarity(eyeAt(0))).toBe(0)
    expect(slotClarity(eyeAt(10))).toBe(0)
  })

  test('they are all there when the wall is seen openly, from either face', () => {
    expect(slotClarity(eyeAt(75))).toBe(1)
    expect(slotClarity(eyeAt(-75))).toBe(1)
  })

  test('they come and go little by little', () => {
    const shares = [25, 30, 35, 40, 45, 50].map((turnDeg) => slotClarity(eyeAt(turnDeg)))
    expect(shares).toEqual([...shares].sort((a, b) => a - b))
    expect(shares.filter((share) => share > 0 && share < 1).length).toBeGreaterThan(2)
  })
})
