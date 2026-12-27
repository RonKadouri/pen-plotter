// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE } from '../../core/profile'
import { TEMPLATES } from '../../templates'
import { addressOf, arrive, awaitedPattern, openedFile, openedPattern, openedTemplate, type ToolRoute } from './opening'
import type { ReadDrawing } from './readDrawing'
import { toolReducer } from './state'

const SAVED = { measuredAt: null, profile: DEFAULT_PROFILE }

const read: ReadDrawing = {
  name: 'house',
  source: { kind: 'vector', drawing: { name: 'house', shapes: [], warnings: [] } },
  bounds: { minX: 0, minY: 0, maxX: 10, maxY: 10 },
  warnings: [],
  hasFill: true,
}

describe('openedTemplate', () => {
  test('brings the template’s own sheet', () => {
    const action = openedTemplate('moons')

    expect(action).toMatchObject({ type: 'load', drawing: { template: 'moons', name: 'moons' }, sheet: { width: 105, height: 148 } })
  })

  test('reads every template without a warning', () => {
    for (const { id, hasFill } of TEMPLATES) {
      const action = openedTemplate(id)
      expect(action.type === 'load' && action.drawing, id).toMatchObject({ warnings: [], hasFill })
    }
  })
})

describe('openedFile', () => {
  test('gives every file its own number, even the same one twice', () => {
    const [first, second] = [openedFile(read), openedFile(read)]

    expect(first.type === 'load' && first.drawing.id).not.toBe(second.type === 'load' && second.drawing.id)
  })

  test('leaves the sheet alone', () => {
    expect(openedFile(read)).not.toHaveProperty('sheet')
  })
})

describe('arrive', () => {
  test('starts empty at the plain address', () => {
    expect(arrive({ page: 'tool', template: null, calibrate: false }, SAVED, null)).toMatchObject({ drawing: null, isCalibrating: false })
  })

  test('starts with the template in the address', () => {
    expect(arrive({ page: 'tool', template: 'shalom', calibrate: false }, SAVED, null).drawing?.template).toBe('shalom')
  })

  test('starts empty when the address names no known template', () => {
    expect(arrive({ page: 'tool', template: '../../etc', calibrate: false }, SAVED, null).drawing).toBeNull()
  })

  test('starts with the calibration file when asked', () => {
    expect(arrive({ page: 'tool', template: null, calibrate: true }, SAVED, null).isCalibrating).toBe(true)
  })

  test('starts with the height test when asked, on top of the work that was left', () => {
    const left = arrive({ page: 'tool', template: 'moons', calibrate: false }, SAVED, null)
    const testing = arrive({ page: 'tool', template: null, calibrate: false, testHeight: true }, SAVED, left)
    expect(testing).toMatchObject({ isTestingHeight: true, isCalibrating: false, drawing: { template: 'moons' } })
  })

  describe('with work left from before', () => {
    const MOONS: ToolRoute = { page: 'tool', template: 'moons', calibrate: false }
    const turnedMoons = toolReducer(arrive(MOONS, SAVED, null), { type: 'hatched', isOn: false })

    test('goes on with it at the plain address, and at its own', () => {
      expect(arrive({ page: 'tool', template: null, calibrate: false }, SAVED, turnedMoons)).toEqual(turnedMoons)
      expect(arrive(MOONS, SAVED, turnedMoons)).toEqual(turnedMoons)
    })

    test('opens another template on the pen and settings that were left', () => {
      const left = toolReducer(turnedMoons, { type: 'trace', change: { threshold: 12 } })
      expect(arrive({ page: 'tool', template: 'loops', calibrate: false }, SAVED, left)).toMatchObject({ drawing: { template: 'loops' }, trace: { threshold: 12 } })
    })

    test('shows the calibration file only while the address says so', () => {
      const calibrating = arrive({ page: 'tool', template: null, calibrate: true }, SAVED, turnedMoons)
      expect(calibrating).toMatchObject({ isCalibrating: true, drawing: { template: 'moons' } })
      expect(arrive({ page: 'tool', template: null, calibrate: false }, SAVED, calibrating)).toEqual(turnedMoons)
    })
  })
})

describe('awaitedPattern', () => {
  const TWIST: ToolRoute = { page: 'tool', template: 'twist', calibrate: false }
  const LINE = '<svg xmlns="http://www.w3.org/2000/svg" width="150mm" height="150mm" viewBox="0 0 150 150"><path fill="none" stroke="#000" d="M20 20H90"/></svg>'

  test('is the pattern in the address, until it is the one that is shown', () => {
    const empty = arrive(TWIST, SAVED, null)
    expect(empty.drawing).toBeNull()
    expect(awaitedPattern(TWIST, empty)).toBe('twist')

    const shown = toolReducer(empty, openedPattern('twist', LINE))
    expect(shown).toMatchObject({ drawing: { template: 'twist' }, paper: { width: 150, height: 150 }, isHatched: false })
    expect(awaitedPattern(TWIST, shown)).toBeNull()
  })

  test('is nothing for a template or an unknown name', () => {
    const empty = arrive(TWIST, SAVED, null)
    for (const template of ['moons', 'nothing', null]) expect(awaitedPattern({ ...TWIST, template }, empty)).toBeNull()
  })
})

describe('addressOf', () => {
  test('names the template, the calibration file or the height test, and nothing for a file of one’s own', () => {
    const template = arrive({ page: 'tool', template: 'moons', calibrate: false }, SAVED, null)
    expect(addressOf(template)).toBe('/tool/?template=moons')
    expect(addressOf({ ...template, isCalibrating: true })).toBe('/tool/?calibrate')
    expect(addressOf({ ...template, isTestingHeight: true })).toBe('/tool/?height')
    expect(addressOf(toolReducer(template, openedFile(read)))).toBe('/tool/')
    expect(addressOf(arrive({ page: 'tool', template: null, calibrate: false }, SAVED, null))).toBe('/tool/')
  })
})
