import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE, defaultProfile } from '../../core/profile'
import type { Bounds } from '../../core/types'
import { placedBounds } from '../../geometry/placement'
import { sheetSize } from './sheets'
import { firstState, reachable, toolReducer, type LoadedDrawing, type ToolAction, type ToolState } from './state'

const START = firstState({ measuredAt: null, profile: DEFAULT_PROFILE })

const drawing = (width: number, height: number, more: Partial<LoadedDrawing> = {}): LoadedDrawing => ({
  id: 1,
  name: 'house',
  template: null,
  source: { kind: 'vector', drawing: { name: 'house', shapes: [], warnings: [] } },
  bounds: { minX: 0, minY: 0, maxX: width, maxY: height },
  warnings: [],
  hasFill: false,
  ...more,
})

const after = (...actions: readonly ToolAction[]): ToolState => actions.reduce(toolReducer, START)

const placed = ({ drawing: loaded, placement }: ToolState): Bounds => {
  if (!loaded) throw new Error('Nothing is loaded')
  return placedBounds(loaded.bounds, placement)
}

const isInside = (inner: Bounds, outer: Bounds): boolean =>
  inner.minX >= outer.minX - 0.01 && inner.minY >= outer.minY - 0.01 && inner.maxX <= outer.maxX + 0.01 && inner.maxY <= outer.maxY + 0.01

describe('the first state', () => {
  test('is an A6 sheet with nothing on it and hatching off', () => {
    expect(START).toMatchObject({ drawing: null, isCalibrating: false, isHatched: false, paper: sheetSize('a6', 'a1-mini') })
  })

  test('starts hatching at the width of the pen line', () => {
    expect(START.hatch.spacing).toBe(DEFAULT_PROFILE.lineWidth)
  })
})

describe('load', () => {
  test('keeps the size in the file when it fits', () => {
    const state = after({ type: 'load', drawing: drawing(50, 60) })

    expect(state.placement.scale).toBe(1)
    expect(state.isShrunk).toBe(false)
  })

  test('shrinks a drawing that is too large and says so', () => {
    const state = after({ type: 'load', drawing: drawing(500, 500) })

    expect(state.isShrunk).toBe(true)
    expect(isInside(placed(state), reachable(state))).toBe(true)
  })

  test('puts a template on its own sheet, where it was drawn, with its bands filled', () => {
    const template = drawing(140, 157, { template: 'bigLoops', hasFill: true, bounds: { minX: 20, minY: 4, maxX: 160, maxY: 161 } })

    const state = after({ type: 'load', drawing: template, sheet: sheetSize('full', 'a1-mini') })

    expect(state.paper).toMatchObject(sheetSize('full', 'a1-mini'))
    expect(placed(state)).toEqual({ minX: 20, minY: 3, maxX: 160, maxY: 160 })
    expect(state.isHatched).toBe(true)
  })

  test('leaves hatching off for a file, solid shapes or not', () => {
    expect(after({ type: 'load', drawing: drawing(10, 10, { hasFill: true }) }).isHatched).toBe(false)
  })

  test('takes over the way a picture should be read', () => {
    const trace = { mode: 'hatch', threshold: 90, invert: true, minSize: 6 } as const

    expect(after({ type: 'load', drawing: drawing(10, 10), trace }).trace).toEqual(trace)
  })

  test('leaves the calibration file', () => {
    expect(after({ type: 'calibrate', isOn: true }, { type: 'load', drawing: drawing(10, 10) }).isCalibrating).toBe(false)
  })
})

describe('calibrate', () => {
  test('keeps the drawing for later', () => {
    const state = after({ type: 'load', drawing: drawing(50, 60) }, { type: 'calibrate', isOn: true })

    expect(state.isCalibrating).toBe(true)
    expect(state.drawing?.name).toBe('house')
  })
})

describe('sheet', () => {
  const LOADED = after({ type: 'load', drawing: drawing(50, 60) })
  const movedTo = (centerX: number, centerY: number): ToolState => toolReducer(LOADED, { type: 'place', placement: { ...LOADED.placement, centerX, centerY } })
  const onWideSheet = (state: ToolState): ToolState => toolReducer(state, { type: 'sheet', size: sheetSize('a6Wide', 'a1-mini') })

  test('leaves the drawing in its place when the pen reaches all of it there', () => {
    const state = movedTo(30, 40)
    expect(onWideSheet(state).placement).toBe(state.placement)
  })

  test('moves it to the middle of the new sheet when it would hang over the edge', () => {
    expect(onWideSheet(movedTo(70, 110)).placement).toMatchObject({ scale: 1, centerX: 74, centerY: 52.5 })
  })

  test('of the size that is there already stays where it lies', () => {
    const moved = after({ type: 'moveSheet', originX: 11, originY: 7 })
    expect(toolReducer(moved, { type: 'sheet', size: sheetSize('a6', 'a1-mini') }).paper).toEqual(moved.paper)
    expect(toolReducer(moved, { type: 'load', drawing: drawing(50, 60), sheet: sheetSize('a6', 'a1-mini') }).paper).toEqual(moved.paper)
    expect(onWideSheet(moved).paper).toMatchObject({ originX: 16, originY: 30 })
  })

  test('shrinks a drawing that no longer fits, and keeps its turn', () => {
    const turned = after({ type: 'load', drawing: drawing(100, 100) })
    const state = [{ type: 'place', placement: { ...turned.placement, rotationDeg: 45, scale: 0.7 } }, { type: 'sheet', size: { width: 60, height: 60 } }].reduce<ToolState>(
      (current, action) => toolReducer(current, action as ToolAction),
      turned,
    )

    expect(state.placement.rotationDeg).toBe(45)
    expect(state.isShrunk).toBe(true)
    expect(isInside(placed(state), reachable(state))).toBe(true)
  })

  test('works before anything is loaded', () => {
    expect(after({ type: 'sheet', size: sheetSize('a5', 'a1-mini') }).paper).toMatchObject({ width: 148, height: 210 })
  })
})

describe('moving the sheet', () => {
  test('takes the drawing along, because it belongs to the sheet', () => {
    const before = after({ type: 'load', drawing: drawing(50, 60) })
    const state = toolReducer(before, { type: 'moveSheet', originX: 10 })

    expect(state.paper).toMatchObject({ originX: 10, originY: before.paper.originY })
    expect(state.placement).toEqual(before.placement)
  })

  test('puts it back in the middle', () => {
    expect(after({ type: 'moveSheet', originX: 0, originY: 0 }, { type: 'centreSheet' }).paper).toEqual(START.paper)
  })
})

describe('settings', () => {
  test('change one at a time', () => {
    const state = after({ type: 'trace', change: { threshold: 77 } }, { type: 'hatch', change: { angleDeg: 10 } }, { type: 'hatched', isOn: true })

    expect(state.trace).toEqual({ ...START.trace, threshold: 77 })
    expect(state.hatch).toEqual({ ...START.hatch, angleDeg: 10 })
    expect(state.isHatched).toBe(true)
  })

  test('a new size by hand clears the notice that the drawing was shrunk', () => {
    const shrunk = after({ type: 'load', drawing: drawing(500, 500) })

    expect(toolReducer(shrunk, { type: 'place', placement: { ...shrunk.placement, scale: 0.1 } }).isShrunk).toBe(false)
    expect(toolReducer(shrunk, { type: 'place', placement: { ...shrunk.placement, centerX: 1 } }).isShrunk).toBe(true)
  })

  test('take a new profile as a whole', () => {
    const saved = { measuredAt: '2026-12-25', profile: { ...DEFAULT_PROFILE, contactZ: 11 } }

    expect(after({ type: 'profile', saved }).saved).toBe(saved)
  })
})

describe('the distance between hatching lines', () => {
  const withLine = (lineWidth: number): ToolAction => ({ type: 'profile', saved: { measuredAt: null, profile: { ...DEFAULT_PROFILE, lineWidth } } })

  test('grows with a pen line that is wider, and stays when the line is narrow again', () => {
    expect(after({ type: 'hatch', change: { spacing: 0.8 } }, withLine(1.5)).hatch.spacing).toBe(1.5)
    expect(after({ type: 'hatch', change: { spacing: 0.8 } }, withLine(1.5), withLine(0.4)).hatch.spacing).toBe(1.5)
    expect(after({ type: 'hatch', change: { spacing: 2 } }, withLine(1.5)).hatch.spacing).toBe(2)
  })

  test('is never less than the pen line, whoever asks', () => {
    expect(after(withLine(1), { type: 'hatch', change: { spacing: 0.3 } }).hatch.spacing).toBe(1)
  })

  test('follows the pen of another printer', () => {
    expect(after({ type: 'profile', saved: { measuredAt: null, profile: { ...defaultProfile('a1'), lineWidth: 1.2 } } }).hatch.spacing).toBe(1.2)
  })
})

describe('the sheets that were kept', () => {
  const TAPED = { width: 105, height: 148, originX: 21, originY: 9 }
  const MINI = { measuredAt: null, profile: DEFAULT_PROFILE }
  const A1 = { measuredAt: null, profile: defaultProfile('a1') }

  test('are where the tool starts, whatever the pen measured since', () => {
    const profile = { ...DEFAULT_PROFILE, penOffset: { x: 2.3, y: 12.4 } }
    expect(firstState({ measuredAt: null, profile }, { sheets: { 'a1-mini': TAPED } }).paper).toEqual(TAPED)
  })

  test('come back with their printer', () => {
    const onA1 = { width: 148, height: 210, originX: 5, originY: 6 }
    const mini = firstState(MINI, { sheets: { 'a1-mini': TAPED, a1: onA1 } })
    const a1 = toolReducer(mini, { type: 'profile', saved: A1 })
    expect(a1.paper).toEqual(onA1)
    expect(toolReducer(a1, { type: 'profile', saved: MINI }).paper).toEqual(TAPED)
  })

  test('are each printer’s own, also when they change on the way', () => {
    const mini = after({ type: 'moveSheet', originX: 3, originY: 4 })
    const a1 = toolReducer(toolReducer(mini, { type: 'profile', saved: A1 }), { type: 'sheet', size: sheetSize('full', 'a1') })
    expect(toolReducer(a1, { type: 'profile', saved: MINI }).paper).toEqual(mini.paper)
  })
})

describe('another printer', () => {
  const A1 = { measuredAt: null, profile: defaultProfile('a1') }
  const MINI = { measuredAt: null, profile: DEFAULT_PROFILE }

  test('lays the same sheet in the middle of its own bed, with the drawing at its size', () => {
    const state = after({ type: 'load', drawing: drawing(50, 60) }, { type: 'profile', saved: A1 })
    expect(state.paper).toEqual({ width: 105, height: 148, originX: 76, originY: 46 })
    expect(state.placement.scale).toBe(1)
  })

  test('makes the largest sheet as large as its own', () => {
    const large = after({ type: 'sheet', size: sheetSize('full', 'a1-mini') }, { type: 'profile', saved: A1 })
    expect(large.paper).toMatchObject({ width: 256, height: 240 })
    const mini = [{ type: 'sheet', size: sheetSize('full', 'a1') }, { type: 'profile', saved: MINI }] as const
    expect(mini.reduce<ToolState>(toolReducer, firstState(A1)).paper).toMatchObject({ width: 180, height: 164 })
  })

  test('with a smaller bed brings a large drawing back within reach', () => {
    const state = after({ type: 'profile', saved: A1 }, { type: 'sheet', size: sheetSize('full', 'a1') }, { type: 'load', drawing: drawing(240, 230) }, { type: 'profile', saved: MINI })
    expect(state.isShrunk).toBe(true)
    expect(isInside(placed(state), reachable(state))).toBe(true)
  })

  test('a change to the pen on the same printer leaves the sheet where it is', () => {
    const state = after({ type: 'moveSheet', originX: 3 }, { type: 'profile', saved: { measuredAt: null, profile: { ...DEFAULT_PROFILE, drawSpeed: 20 } } })
    expect(state.paper.originX).toBe(3)
  })
})
