// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { DEFAULT_PROFILE } from '../../core/profile'
import { serializeProfile } from '../../core/profileFile'
import { toolText } from '../../i18n/tool'
import { clearPage, field, group, numberIn, open, pick, preparePage, press, reload, saveFile, summary, type } from './testPage'

vi.mock('../../pipeline', async (load) => (await import('../fakeWorker')).onThisThread(await load()))
vi.mock('./downloadText')

const { calibration, heightTest, pen, paper, printer, speed, file } = toolText

async function saveCalibration({ isDry = false } = {}): Promise<void> {
  await press(file.title, file.calibration)
  await saveFile({ isDry })
  await press(file.title, file.calibration)
}

/** The dot lies in the middle of an A6 sheet, and these are how far from there it was found. */
const MIDDLE = { x: 52.5, y: 74 }
function typeDot(right: number, back: number): void {
  type(calibration.title, calibration.left, MIDDLE.x + right)
  type(calibration.title, calibration.front, MIDDLE.y + back)
}
const apply = (): Promise<void> => press(calibration.title, calibration.apply)
const offsets = (): readonly number[] => [numberIn(pen.title, pen.offsetX), numberIn(pen.title, pen.offsetY)]
const contact = (): number => numberIn(pen.title, pen.contactZ)
const loadProfile = (change: Partial<typeof DEFAULT_PROFILE>): Promise<void> => {
  const text = serializeProfile({ measuredAt: '2026-12-01', profile: { ...DEFAULT_PROFILE, ...change } })
  return userEvent.upload(within(group(pen.title)).getByLabelText(pen.load), new File([text], 'mine.json', { type: 'application/json' }))
}

beforeEach(preparePage)
afterEach(clearPage)

describe.each([
  ['a calibration file that was saved here', true],
  ['a calibration file that was saved elsewhere', false],
])('a dot measured on %s', (_name, isSavedHere) => {
  const begin = async (): Promise<void> => {
    open()
    if (isSavedHere) await saveCalibration()
    typeDot(2.3, 2.6)
    await apply()
    expect(offsets()).toEqual([2.3, 12.4])
  }

  test('counts once, however often it is applied, also after the page is loaded again', async () => {
    await begin()
    expect([numberIn(calibration.title, calibration.left), numberIn(calibration.title, calibration.front)]).toEqual([54.8, 76.6])
    await apply()
    expect(offsets()).toEqual([2.3, 12.4])

    reload()
    expect(offsets()).toEqual([2.3, 12.4])
    expect([numberIn(calibration.title, calibration.left), numberIn(calibration.title, calibration.front)]).toEqual([54.8, 76.6])
    typeDot(2.3, 2.6)
    await apply()
    expect(offsets()).toEqual([2.3, 12.4])
  })

  test('can be corrected after a typing mistake', async () => {
    await begin()
    typeDot(3.2, 2.6)
    await apply()
    expect(offsets()).toEqual([3.2, 12.4])
  })

  test('changes nothing but the offsets, and what was set since stays', async () => {
    await begin()
    fireEvent.change(within(group(speed.title)).getByRole('slider', { name: speed.draw }), { target: { value: '45' } })
    type(paper.title, paper.left, 20)
    type(pen.title, pen.leanDeg, 0)
    typeDot(2, 2)
    await apply()
    // Counted with the lean there is now: an upright pen did not slide 0.73 mm on its way down.
    expect(offsets()).toEqual([2, 13.73])
    expect(numberIn(pen.title, pen.leanDeg)).toBe(0)
    expect(contact()).toBe(12)
    expect(summary(speed.title)).toContain(speed.summary('45', '100'))
    expect(numberIn(paper.title, paper.left)).toBe(20)
  })

  test('gives the same profile after a reset, another profile file, or offsets typed by hand', async () => {
    await begin()
    await press(pen.title, pen.reset)
    expect(offsets()).toEqual([0, 15])
    await apply()
    expect(offsets()).toEqual([2.3, 12.4])

    await loadProfile({ penOffset: { x: -4, y: 20 } })
    await waitFor(() => expect(offsets()).toEqual([-4, 20]))
    await apply()
    expect(offsets()).toEqual([2.3, 12.4])

    type(pen.title, pen.offsetX, 7)
    expect(summary(pen.title)).toContain(pen.typed)
    await apply()
    expect(offsets()).toEqual([2.3, 12.4])
  })

  test('stays with its printer', async () => {
    await begin()
    await pick(printer.title, printer.names.a1)
    expect(within(group(calibration.title)).getByRole('button', { name: calibration.apply })).toBeDisabled()
    expect(offsets()).toEqual([0, 15])
    typeDot(1, 0)
    await apply()
    expect(offsets()).toEqual([1, 15])

    await pick(printer.title, printer.names['a1-mini'])
    expect(numberIn(calibration.title, calibration.left)).toBe(54.8)
    await apply()
    expect(offsets()).toEqual([2.3, 12.4])
  })
})

describe('offsets that were measured with a calibration file this browser does not know', () => {
  const canMeasure = (): boolean => within(group(calibration.title)).queryByRole('button', { name: calibration.apply }) !== null
  const KEY = 'pen-plotter.calibration.a1-mini'
  /** Measured once on a file saved here, and opened again without its record. */
  const reopen = async (losing: () => void): Promise<void> => {
    open()
    await saveCalibration()
    typeDot(2.3, 2.6)
    await apply()
    losing()
    reload()
    expect(offsets()).toEqual([2.3, 12.4])
  }

  test.each([
    ['is missing', () => window.localStorage.removeItem(KEY)],
    ['is damaged', () => window.localStorage.setItem(KEY, '{"paper":')],
    ['is from the version before', () => window.localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(window.localStorage.getItem(KEY) ?? '{}'), version: 1 }))],
  ])('take no dot when its record %s, until a new file is saved', async (_name, losing) => {
    await reopen(losing)
    expect(canMeasure()).toBe(false)
    expect(group(calibration.title)).toHaveTextContent(calibration.unknown)

    await saveCalibration({ isDry: true })
    expect(canMeasure()).toBe(false)

    await saveCalibration()
    expect(group(calibration.title)).not.toHaveTextContent(calibration.unknown)
    typeDot(0.1, 0)
    await apply()
    expect(offsets()).toEqual([2.4, 12.4])
  })

  test('still take no dot after a new contact height, which makes them count as not measured', async () => {
    await reopen(() => window.localStorage.removeItem(KEY))
    type(pen.title, pen.contactZ, 13)
    expect(canMeasure()).toBe(false)
  })

  test('are safe when the browser refused the record of the last file and still has an older one', async () => {
    open()
    await saveCalibration()
    typeDot(2.3, 2.6)
    await apply()
    const write = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, text) {
      if (key === KEY) throw new DOMException('full', 'QuotaExceededError')
      write.call(this, key, text)
    })
    await saveCalibration()
    reload()
    expect(canMeasure()).toBe(false)
  })

  test('take a dot again after the profile goes back to the model’s values', async () => {
    await reopen(() => window.localStorage.removeItem(KEY))
    await press(pen.title, pen.reset)
    expect(canMeasure()).toBe(true)
  })
})

describe('the calibration file that counts', () => {
  test('is the last one saved for the paper, and a dry run is not one', async () => {
    open()
    await saveCalibration()
    type(pen.title, pen.offsetX, 1)
    expect(group(calibration.title)).toHaveTextContent(calibration.older('0', '15'))
    await saveCalibration({ isDry: true })
    typeDot(2, 0)
    await apply()
    expect(offsets()).toEqual([2, 15])

    await saveCalibration()
    expect(group(calibration.title)).not.toHaveTextContent(calibration.older('0', '15'))
    expect(numberIn(calibration.title, calibration.left)).toBe(MIDDLE.x)
    typeDot(0.5, 0)
    await apply()
    expect(offsets()).toEqual([2.5, 15])
  })

  test('is remembered with its own sheet', async () => {
    open()
    await saveCalibration()
    await pick(paper.title, paper.sheets.a5)
    reload()
    expect(summary(paper.title)).toContain(paper.sheets.a5)
    expect(numberIn(calibration.title, calibration.left)).toBe(MIDDLE.x)
  })
})

describe('a contact height that is found', () => {
  const countLines = async (lines: string): Promise<void> => {
    fireEvent.change(within(group(heightTest.title)).getByRole('textbox', { name: heightTest.lines }), { target: { value: lines } })
    await press(heightTest.title, heightTest.apply)
  }

  test('before the calibration file leaves nothing for the dot but the offsets', async () => {
    open()
    await countLines('9')
    await saveCalibration()
    typeDot(2.3, 2.6)
    await apply()
    expect([contact(), ...offsets()]).toEqual([13, 2.3, 12.4])
  })

  test('after it makes that file an older one, and the lean is taken out of its dot', async () => {
    open()
    await saveCalibration()
    await countLines('9')
    expect(group(calibration.title)).toHaveTextContent(calibration.older('0', '15'))
    typeDot(2.3, 2.6)
    await apply()
    // The pen touched 1 mm sooner than the file said, and slid 0.36 mm to the front.
    expect([contact(), ...offsets()]).toEqual([13, 2.3, 12.04])
    await apply()
    expect([contact(), ...offsets()]).toEqual([13, 2.3, 12.04])
  })

  test('after the dot was measured can be taken into account by applying the same dot again', async () => {
    open()
    await saveCalibration()
    typeDot(2.3, 2.6)
    await apply()
    await countLines('9')
    expect(offsets()).toEqual([2.3, 12.4])
    await apply()
    expect([contact(), ...offsets()]).toEqual([13, 2.3, 12.04])
  })
})

test('the expected place of the dot reads the same in the sentence and in the fields', () => {
  open()
  type(pen.title, pen.offsetY, 14.37)
  type(paper.title, paper.front, 30.11)
  const [left, front] = [field(calibration.title, calibration.left).value, field(calibration.title, calibration.front).value]
  expect(front).toMatch(/\.\d\d$/)
  expect(group(calibration.title)).toHaveTextContent(calibration.expected(left, front))
})

describe('the sheet', () => {
  test('stays where it lies when the pen is measured, also on the next visit', async () => {
    open()
    const place = (): readonly number[] => [numberIn(paper.title, paper.left), numberIn(paper.title, paper.front)]
    const before = place()
    typeDot(2.3, 2.6)
    await apply()
    expect(place()).toEqual(before)
    reload()
    expect(place()).toEqual(before)
  })

  test('is each printer’s own, also on the next visit', async () => {
    open()
    type(paper.title, paper.left, 12)
    await pick(printer.title, printer.names.a1)
    await pick(paper.title, paper.sheets.full)
    reload()
    expect(summary(paper.title)).toContain(paper.sheets.full)
    await pick(printer.title, printer.names['a1-mini'])
    expect(summary(paper.title)).toContain(paper.sheets.a6)
    expect(numberIn(paper.title, paper.left)).toBe(12)
  })

  test('is not kept for somebody who only came to look', () => {
    open()
    expect(window.localStorage).toHaveLength(0)
  })
})
