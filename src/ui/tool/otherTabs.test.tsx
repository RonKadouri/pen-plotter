// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { DEFAULT_PROFILE, defaultProfile } from '../../core/profile'
import type { SavedProfile } from '../../core/profileFile'
import type { Profile } from '../../core/types'
import { site } from '../../i18n/site'
import { toolText } from '../../i18n/tool'
import { keepCalibration } from './calibrationStorage'
import { keepProfile, storedProfile } from './profileStorage'
import { keepSheet, storedSheets } from './sheetStorage'
import { clearPage, field, group, numberIn, open, pick, preparePage, press, saveFile, summary, type } from './testPage'

vi.mock('../../pipeline', async (load) => (await import('../fakeWorker')).onThisThread(await load()))
vi.mock('./downloadText')

const { calibration, heightTest, pen, paper, printer } = toolText
const DATE = '2026-12-20'
const SHEET = { width: 105, height: 148, originX: 38, originY: 1 }

const measured = (change: Partial<Profile> = {}): SavedProfile => ({ measuredAt: DATE, heightMeasuredAt: DATE, profile: { ...DEFAULT_PROFILE, penOffset: { x: 2.4, y: 12.7 }, contactZ: 13, ...change } })

/** Another tab writes, and the browser tells this one. */
const elsewhere = (write: () => void): void =>
  act(() => {
    write()
    window.dispatchEvent(new StorageEvent('storage', { key: null }))
  })
/** Another tab writes while this one is asleep and hears nothing until somebody comes back to it. */
const unheard = (write: () => void): void => write()

const pattern = (name: string): Promise<void> => press(toolText.file.title, name)
const offsets = (): readonly number[] => [numberIn(pen.title, pen.offsetX), numberIn(pen.title, pen.offsetY)]

beforeEach(preparePage)
afterEach(clearPage)

describe('what another tab measured', () => {
  test('is in the panel at once, and in the next file', async () => {
    open()
    elsewhere(() => keepProfile(measured()))
    expect([...offsets(), numberIn(pen.title, pen.contactZ)]).toEqual([2.4, 12.7, 13])
    expect(summary(heightTest.title)).toContain(heightTest.measured('13', DATE))

    await pattern(toolText.file.calibration)
    const [, gcode] = await saveFile()
    expect(gcode).toMatch(/^G1 Y\S+ Z11 /m)
    expect(gcode).toMatch(/^G1 Z17 /m)
  })

  test('is not written over by a small change here', () => {
    open()
    elsewhere(() => keepProfile(measured()))
    type(pen.title, pen.lineWidth, 0.6)
    expect(storedProfile()).toEqual(measured({ lineWidth: 0.6 }))
  })

  test('is picked up as well when somebody comes back to a tab that heard nothing', () => {
    open()
    unheard(() => keepProfile(measured()))
    expect(offsets()).toEqual([0, 15])
    fireEvent.focus(window)
    expect(offsets()).toEqual([2.4, 12.7])
  })

  test('is not written again by this tab, whatever changed', () => {
    open()
    const write = vi.spyOn(Storage.prototype, 'setItem')
    elsewhere(() => {
      keepProfile(measured())
      keepSheet('a1-mini', { ...SHEET, originX: 20 })
      keepCalibration({ paper: SHEET, profile: DEFAULT_PROFILE, measured: { dotX: 54.9 } })
    })
    expect(numberIn(paper.title, paper.left)).toBe(20)
    // The four of the other tab: the profile is kept twice.
    expect(write).toHaveBeenCalledTimes(4)
  })

  test.each([
    ['damaged', '{"app":'],
    ['of another printer', JSON.stringify({ app: 'pen-plotter', version: 1, measuredAt: null, profile: defaultProfile('a1') })],
    ['gone', null],
  ])('is left alone when it is %s', (_name, text) => {
    open()
    type(pen.title, pen.offsetX, 1)
    elsewhere(() => (text === null ? window.localStorage.clear() : window.localStorage.setItem('pen-plotter.profile.a1-mini', text)))
    expect(offsets()).toEqual([1, 15])
  })
})

describe('the calibration file of another tab', () => {
  test('is the one a dot counts from: it gives the same offsets as in that tab', async () => {
    open()
    const made = { ...DEFAULT_PROFILE, penOffset: { x: 2.3, y: 12.6 } }
    elsewhere(() => {
      keepProfile({ measuredAt: DATE, profile: made })
      keepCalibration({ paper: SHEET, profile: made, measured: {} })
    })
    type(calibration.title, calibration.left, 52.6)
    type(calibration.title, calibration.front, 73.93)
    await press(calibration.title, calibration.apply)
    expect(offsets()).toEqual([2.4, 12.67])
  })
})

describe('the work in this tab', () => {
  test('keeps its drawing, and its own sheet when the other one has another size', async () => {
    open()
    await pattern(site.templateNames.moons)
    const before = [numberIn(toolText.drawing.title, toolText.drawing.width), numberIn(toolText.drawing.title, toolText.drawing.left)]
    elsewhere(() => {
      keepProfile(measured())
      keepSheet('a1-mini', { width: 60, height: 60, originX: 50, originY: 50 })
    })
    expect(summary(paper.title)).toContain(paper.sheets.a6)
    expect([numberIn(toolText.drawing.title, toolText.drawing.width), numberIn(toolText.drawing.title, toolText.drawing.left)]).toEqual(before)
    // It is not forced on the other tab either.
    expect(storedSheets()['a1-mini']?.width).toBe(60)
  })

  test('stays with its printer when another one is chosen elsewhere, and knows its pen when it changes too', async () => {
    open()
    elsewhere(() => keepProfile({ measuredAt: DATE, profile: { ...defaultProfile('a1'), penOffset: { x: 5, y: 16 } } }))
    expect(summary(printer.title)).toContain(printer.names['a1-mini'])
    expect(offsets()).toEqual([0, 15])
    await pick(printer.title, printer.names.a1)
    expect(offsets()).toEqual([5, 16])
  })

  test('does not lose a number that is being typed', () => {
    open()
    const width = field(pen.title, pen.lineWidth)
    fireEvent.focus(width)
    fireEvent.change(width, { target: { value: '0.' } })
    elsewhere(() => keepProfile(measured()))
    expect(width.value).toBe('0.')
    fireEvent.change(width, { target: { value: '0.7' } })
    fireEvent.blur(width)
    expect(storedProfile()).toEqual(measured({ lineWidth: 0.7 }))

    const count = screen.getByRole('textbox', { name: heightTest.lines, hidden: true })
    fireEvent.change(count, { target: { value: '7' } })
    elsewhere(() => keepProfile(measured({ drawSpeed: 12 })))
    expect(count).toHaveValue('7')
  })

  test('is told of a height that was measured while the project page was open', async () => {
    const { unmount } = open()
    await waitFor(() => expect(group(pen.title)).toBeInTheDocument())
    unmount()
    unheard(() => keepProfile(measured()))
    open()
    expect(numberIn(pen.title, pen.contactZ)).toBe(13)
  })
})
