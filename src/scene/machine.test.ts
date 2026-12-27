import { Box3, type Group, Vector3 } from 'three'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { DRAWING, NOZZLE_FROM_TIP, PARKED, type Vector } from './assembly'
import { serveFiles } from './fakeGraphics'
import { loadMachine } from './machine'

const COLORS = { paper: '#ffffff', shade: '#eeeeee', line: '#220000', plastic: '#fafafa', carrier: '#ff5500', carrierShade: '#dd4400', pen: '#333333', penShade: '#222222' }
const TIP: Vector = [90, 60, 0]
const IN_FRONT: Vector = [90, -300, 200]
const FROM_THE_RIGHT: Vector = [500, 100, 0]

beforeEach(serveFiles)
afterEach(() => vi.unstubAllGlobals())

/** The space the machine takes, from every corner of its surfaces. */
function boxOf(group: Group): Box3 {
  group.updateMatrixWorld(true)
  return new Box3().setFromObject(group, true)
}

describe('loadMachine', () => {
  test('stands on the tip of its pen while it draws', async () => {
    const machine = await loadMachine(COLORS)
    machine.place(TIP, DRAWING, IN_FRONT)
    const { min, max } = boxOf(machine.group)
    expect(min.z).toBeCloseTo(0, 0)
    // The mount's top is 92 mm over the tip in the model file, and the pen stands out over it, leaning.
    expect(max.z).toBeGreaterThan(92)
    expect(min.x).toBeLessThan(TIP[0])
    expect(max.x).toBeGreaterThan(TIP[0])
  })

  test('leans the pen towards the front', async () => {
    const machine = await loadMachine(COLORS)
    machine.place(TIP, DRAWING, IN_FRONT)
    machine.group.updateMatrixWorld(true)
    const top = boxOf(machine.group)
    // 165 mm of pen at 20 degrees end 56 mm in front of its tip.
    expect(TIP[1] - top.min.y).toBeGreaterThan(50)
    expect(TIP[1] - top.min.y).toBeLessThan(65)
  })

  test('shows the printer’s nozzle 15 mm behind the tip and 12 mm over it', async () => {
    const machine = await loadMachine(COLORS, { hasNozzle: true })
    machine.place(TIP, DRAWING, IN_FRONT)
    machine.group.updateMatrixWorld(true)
    const nozzle = machine.group.children.at(-1)
    const at = nozzle?.localToWorld(new Vector3(0, 0, 0)).toArray() ?? []
    at.forEach((value, i) => expect(value).toBeCloseTo((TIP[i] ?? 0) + (NOZZLE_FROM_TIP[i] ?? 0), 5))
  })

  test('keeps the mount where it is when only the pen goes up to park', async () => {
    const machine = await loadMachine(COLORS)
    machine.place([0, 0, 0], DRAWING, IN_FRONT)
    const down = boxOf(machine.group)
    // 17 mm along a pen that leans by 20 degrees.
    machine.place([0, -17 * Math.sin(Math.PI / 9), 17 * Math.cos(Math.PI / 9)], PARKED, IN_FRONT)
    const up = boxOf(machine.group)
    expect(up.max.x).toBeCloseTo(down.max.x, 1)
    expect(up.max.y).toBeCloseTo(down.max.y, 1)
    expect(up.max.z).toBeCloseTo(down.max.z + 16, 0)
  })

  test('fades the lines of the air slots out before they close up into a black patch', async () => {
    const machine = await loadMachine(COLORS)
    const slots = machine.group.children[1]
    machine.place(TIP, DRAWING, IN_FRONT)
    expect(slots?.visible).toBe(false)
    machine.place(TIP, DRAWING, FROM_THE_RIGHT)
    expect(slots?.visible).toBe(true)
  })
})
