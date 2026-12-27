import { describe, expect, test } from 'vitest'
import { partsLabels } from './partsLabels'
import type { PartsFrame } from './partsScene'

const SCREEN = { width: 600, height: 700 }
const FRAME: PartsFrame = {
  mount: { x: 380, y: 420 },
  carrier: { x: 300, y: 260 },
  pen: { x: 290, y: 90 },
  nozzle: { x: 340, y: 520 },
  tip: { x: 300, y: 600 },
  clearance: -12,
}

describe('partsLabels', () => {
  test('puts every label level with what it names, at the edge of the picture', () => {
    const { labels } = partsLabels(FRAME, SCREEN)
    expect(labels.mount).toMatchObject({ isShown: true, edge: SCREEN.width, y: 420, x: 380 })
    expect(labels.carrier).toMatchObject({ isShown: true, edge: 0, y: 260, x: 300 })
    expect(labels.pen).toMatchObject({ isShown: true, edge: SCREEN.width, y: 90 })
  })

  test('hides the label of a part that is out of the picture', () => {
    const { labels } = partsLabels({ ...FRAME, pen: { x: 290, y: -40 } }, SCREEN)
    expect(labels.pen.isShown).toBe(false)
    expect(labels.mount.isShown).toBe(true)
  })

  test('measures from the nozzle down to the tip while the pen is the lower one', () => {
    const { height } = partsLabels(FRAME, SCREEN)
    expect(height).toEqual({ top: 520, bottom: 600, tip: FRAME.tip, millimetres: 12 })
  })

  test('measures from the nozzle up to the tip while the pen is parked', () => {
    const { height } = partsLabels({ ...FRAME, tip: { x: 300, y: 500 }, clearance: 3.97 }, SCREEN)
    expect(height).toEqual({ top: 500, bottom: 520, tip: { x: 300, y: 500 }, millimetres: 4 })
  })

  test('measures nothing while the parts are apart, and does not name the nozzle, which the mount hides then', () => {
    const { labels, height } = partsLabels({ ...FRAME, clearance: 67 }, SCREEN)
    expect(height).toBeNull()
    expect(labels.nozzle.isShown).toBe(false)
    expect(labels.mount.isShown).toBe(true)
  })

  test('names the nozzle once there is a height to measure from it', () => {
    expect(partsLabels(FRAME, SCREEN).labels.nozzle).toMatchObject({ isShown: true, x: 340, y: 520 })
  })

  test('keeps labels on one side from running into each other', () => {
    const crowded = { ...FRAME, mount: { x: 380, y: 508 } }
    const { labels } = partsLabels(crowded, SCREEN)
    expect(Math.abs(labels.mount.y - labels.nozzle.y)).toBeGreaterThanOrEqual(32)
  })
})
