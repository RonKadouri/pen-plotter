import { expect, test } from 'vitest'
import { DEFAULT_PROFILE } from './profile'

test('the default profile holds the values from the spec', () => {
  expect(DEFAULT_PROFILE).toMatchObject({
    bed: { x: 180, y: 180 },
    penOffset: { x: 0, y: 15 },
    contactZ: 12,
    leanDeg: 20,
    lineWidth: 0.4,
    drawSpeed: 30,
    travelSpeed: 100,
  })
})
