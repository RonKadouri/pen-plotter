// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { REST } from './save/useRest'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { DEFAULT_PROFILE } from '../../core/profile'
import { serializeProfile, type SavedProfile } from '../../core/profileFile'
import { toolText } from '../../i18n/tool'
import { downloadText } from './downloadText'
import { dateToday } from './format'
import { keepProfile } from './profileStorage'
import { clearPage, field, group, numberIn, open, openSaveDialog, pick, preparePage, press, reload, saveFile, summary, type } from './testPage'

vi.mock('../../pipeline', async (load) => (await import('../fakeWorker')).onThisThread(await load()))
vi.mock('./downloadText')

const { heightTest, calibration, pen, paper, printer, stage, dialog, file, save } = toolText

beforeEach(preparePage)
afterEach(clearPage)

const linesField = (): HTMLElement => within(group(heightTest.title)).getByRole('textbox', { name: heightTest.lines })
const count = (typed: string): boolean => fireEvent.change(linesField(), { target: { value: typed } })
const applyButton = (): HTMLElement => within(group(heightTest.title)).getByRole('button', { name: heightTest.apply })
const contact = (): number => numberIn(pen.title, pen.contactZ)
const stored = (): string | null => window.localStorage.getItem('pen-plotter.profile')
const upload = (saved: SavedProfile): Promise<void> =>
  userEvent.upload(within(group(pen.title)).getByLabelText(pen.load), new File([serializeProfile(saved)], 'mine.json', { type: 'application/json' }))

describe('the height test', () => {
  test('is shown with all its lines, comes before the calibration, and is saved under its own name', async () => {
    open()
    const titles = screen.getAllByRole('heading', { level: 2 }).map(({ textContent }) => textContent)
    expect(titles.indexOf(heightTest.title)).toBe(titles.indexOf(calibration.title) - 1)

    await press(heightTest.title, heightTest.show)
    expect(summary(file.title)).toContain(file.heightTest)
    const [name, gcode] = await saveFile()
    expect(name).toBe('height-test.gcode')
    expect(gcode).toContain('; Height test: 13 lines')
    expect(within(screen.getByText(stage.strokes).closest('div') ?? document.body).getByText('13')).toBeInTheDocument()

    const [dryName, dry] = await saveFile({ isDry: true })
    expect(dryName).toBe('height-test-dry.gcode')
    expect(dry).toContain('DRY RUN: every height below is 11 mm above the real file')
  })

  test('says first to run it without the pen carrier, in its own step and at the top of the dialog', async () => {
    open()
    const step = group(heightTest.title).textContent ?? ''
    expect(step.indexOf(heightTest.first)).toBeGreaterThan(-1)
    expect(step.indexOf(heightTest.first)).toBeLessThan(step.indexOf(heightTest.then))

    await press(heightTest.title, heightTest.show)
    const items = within(await openSaveDialog()).getAllByRole('listitem').map(({ textContent }) => textContent)
    expect(items[0]).toBe(dialog.heightTest)
    expect(items).toEqual(expect.arrayContaining([...dialog.steps]))
    expect(items).not.toContain(dialog.firstRun)
    expect(items).not.toContain(dialog.unmeasuredHeight)
  })

  test('says that the line at the back, which is drawn first, should not show', () => {
    open()
    const step = group(heightTest.title).textContent ?? ''
    expect(heightTest.watch).toMatch(/line at the back is drawn first and should not show.*stop the printer.*not seated right/)
    expect(step.indexOf(heightTest.watch)).toBeGreaterThan(step.indexOf(heightTest.then))
  })

  test('gives way to the calibration file, and the other way round', async () => {
    open()
    await press(heightTest.title, heightTest.show)
    await press(calibration.title, calibration.show)
    expect(within(group(heightTest.title)).getByRole('button', { name: heightTest.show })).toBeInTheDocument()
    await press(heightTest.title, heightTest.show)
    expect(within(group(calibration.title)).getByRole('button', { name: calibration.show })).toBeInTheDocument()
  })

  test('is refused on a sheet without room for all of its lines', async () => {
    open()
    await pick(paper.title, paper.sheets.custom)
    type(paper.title, paper.height, 80)
    await press(heightTest.title, heightTest.show)
    const area = screen.getByRole('region', { name: save.area })
    await waitFor(() => expect(area).toHaveTextContent(save.noRoom))
    expect(screen.getByRole('button', { name: save.actions.card })).toHaveAttribute('aria-disabled', 'true')
  })
})

describe('the number of lines that show', () => {
  test.each([
    ['1', 9],
    ['7', 12],
    ['8', 12.5],
    [' 12 ', 14.5],
  ])('%s of them: contact at %f mm, saved in the pen profile and kept for the next visit', async (typed, contactZ) => {
    open()
    count(typed)
    expect(group(heightTest.title)).toHaveTextContent(heightTest.result(String(contactZ)))
    await userEvent.click(applyButton())
    expect(contact()).toBe(contactZ)
    expect(group(heightTest.title)).toHaveTextContent(heightTest.applied(String(contactZ)))
    expect(summary(heightTest.title)).toContain(heightTest.measured(String(contactZ), dateToday()))
    reload()
    expect(contact()).toBe(contactZ)
    expect(summary(heightTest.title)).toContain(heightTest.measured(String(contactZ), dateToday()))
  })

  test.each(['0', '13'])('%s of them saves nothing and says that the carrier is not seated', async (typed) => {
    open()
    count(typed)
    expect(applyButton()).toBeDisabled()
    expect(group(heightTest.title)).toHaveTextContent(heightTest.notSeated)
    await userEvent.click(applyButton())
    expect(contact()).toBe(12)
    expect(stored()).toBeNull()
    expect(summary(heightTest.title)).toContain(heightTest.summary)
  })

  test.each(['', '6.5', '-1', '14', '700', 'seven', '7 lines', '1e1'])('"%s" saves nothing', async (typed) => {
    open()
    count('7')
    count(typed)
    expect(applyButton()).toBeDisabled()
    expect(group(heightTest.title)).not.toHaveTextContent(heightTest.result('12'))
    expect(group(heightTest.title)).not.toHaveTextContent(heightTest.notSeated)
    await userEvent.click(applyButton())
    expect(stored()).toBeNull()
  })

  test('typed twice changes nothing', async () => {
    open()
    count('9')
    await userEvent.click(applyButton())
    const once = stored()
    expect(once).not.toBeNull()
    count('9')
    await userEvent.click(applyButton())
    expect(stored()).toBe(once)
    expect(contact()).toBe(13)
  })

  test('is not about another printer', async () => {
    open()
    count('9')
    await pick(printer.title, printer.names.a1)
    expect(linesField()).toHaveValue('')
    expect(contact()).toBe(12)
  })
})

describe('a pen carrier that is not seated right', () => {
  const NAMES = { real: 'calibration.gcode', dry: 'calibration-dry.gcode' }
  const area = (): HTMLElement => screen.getByRole('region', { name: save.area })
  /** Tries to save the file on screen for the paper. True when the dialog lets it go. */
  const canSaveForPaper = async (): Promise<boolean> => {
    const before = vi.mocked(downloadText).mock.calls.length
    const shown = await openSaveDialog()
    const confirm = within(shown).getByRole('button', { name: dialog.confirm })
    // The button rests for a moment when the dialog opens. After that, only a refusal keeps it from being pressed.
    await act(() => new Promise((resolve) => setTimeout(resolve, REST + 50)))
    const isOffered = confirm.getAttribute('aria-disabled') === 'false'
    expect(shown.textContent?.includes(save.notSeated)).toBe(!isOffered)
    await userEvent.click(confirm)
    const isSaved = vi.mocked(downloadText).mock.calls.length > before
    expect(isSaved).toBe(isOffered)
    if (!isSaved) fireEvent.click(within(shown).getByRole('button', { name: dialog.close }))
    return isSaved
  }

  test.each(['0', '13'])('after %s lines nothing is saved for the paper but the height test, until there is a count', async (typed) => {
    open()
    await press(file.title, file.calibration)
    count(typed)
    expect(await canSaveForPaper()).toBe(false)
    expect(area()).toHaveTextContent(save.notSeated)
    expect(stored()).toBeNull()
    expect((await saveFile({ isDry: true }))[0]).toBe(NAMES.dry)

    // Neither an empty field, nor a count that is not saved, nor a height by hand says that it is seated now.
    count('')
    expect(group(heightTest.title)).toHaveTextContent(heightTest.notSeated)
    count('7')
    type(pen.title, pen.contactZ, 12.4)
    expect(await canSaveForPaper()).toBe(false)

    await press(heightTest.title, heightTest.show)
    expect(area()).not.toHaveTextContent(save.notSeated)
    expect((await saveFile())[0]).toBe('height-test.gcode')

    await userEvent.click(applyButton())
    await press(calibration.title, calibration.show)
    expect(area()).not.toHaveTextContent(save.notSeated)
    expect((await saveFile())[0]).toBe(NAMES.real)
  })

  test('is over with the count that was saved before as well', async () => {
    open()
    count('7')
    await userEvent.click(applyButton())
    count('13')
    await press(file.title, file.calibration)
    expect(await canSaveForPaper()).toBe(false)
    count('7')
    await userEvent.click(applyButton())
    expect(await canSaveForPaper()).toBe(true)
  })

  test('is about its own printer, and still so when that is chosen again', async () => {
    open()
    await press(file.title, file.calibration)
    count('13')
    await pick(printer.title, printer.names.a1)
    expect(await canSaveForPaper()).toBe(true)
    await pick(printer.title, printer.names['a1-mini'])
    expect(await canSaveForPaper()).toBe(false)
  })

  test('is over when another tab has a count, and not when that tab changes something else', async () => {
    open()
    await press(file.title, file.calibration)
    count('7')
    await userEvent.click(applyButton())
    count('0')
    const elsewhere = (saved: SavedProfile): void =>
      act(() => {
        keepProfile(saved)
        window.dispatchEvent(new StorageEvent('storage', { key: null }))
      })
    const before: SavedProfile = { measuredAt: null, heightMeasuredAt: dateToday(), profile: { ...DEFAULT_PROFILE, drawSpeed: 12 } }
    elsewhere(before)
    expect(await canSaveForPaper()).toBe(false)
    elsewhere({ ...before, profile: { ...before.profile, contactZ: 13 } })
    expect(await canSaveForPaper()).toBe(true)
  })

  test('is over behind an open dialog too', async () => {
    open()
    await press(file.title, file.calibration)
    count('0')
    const shown = await openSaveDialog()
    act(() => {
      keepProfile({ measuredAt: null, heightMeasuredAt: dateToday(), profile: DEFAULT_PROFILE })
      window.dispatchEvent(new StorageEvent('storage', { key: null }))
    })
    expect(shown).not.toHaveTextContent(save.notSeated)
    await waitFor(() => expect(within(shown).getByRole('button', { name: dialog.confirm })).toHaveAttribute('aria-disabled', 'false'))
  })
})

describe('what the dialog says about the clips', () => {
  test('is that they hold a sheet that goes under both, and what to keep free around a smaller one', async () => {
    open()
    await press(file.title, file.calibration)
    const small = await openSaveDialog()
    expect(small).toHaveTextContent(dialog.paper('38 mm from', '8 mm from', false))
    expect(small).toHaveTextContent(/if you clip the sheet at its own edges, keep the drawing at least 10 mm from the clips/)
    expect(small).not.toHaveTextContent(/hold it/)
    fireEvent.click(within(small).getByRole('button', { name: dialog.close }))

    await pick(paper.title, paper.sheets.full)
    const full = await openSaveDialog()
    expect(full).toHaveTextContent(dialog.paper('0 mm from', '0 mm from', true))
    expect(full).toHaveTextContent(/the clips hold it at its left and right edges/)
    expect(full).not.toHaveTextContent(/its own edges/)
  })
})

describe('what counts as measured', () => {
  const cautions = async (): Promise<string> => {
    if (!summary(file.title).includes(file.calibration)) await press(file.title, file.calibration)
    const shown = await openSaveDialog()
    const text = shown.textContent ?? ''
    fireEvent.click(within(shown).getByRole('button', { name: dialog.close }))
    return text
  }

  test('is told apart for the height and for the offsets', async () => {
    open()
    expect(await cautions()).toContain(dialog.unmeasuredHeight)
    count('7')
    await userEvent.click(applyButton())
    expect(await cautions()).not.toContain(dialog.unmeasuredHeight)
    expect(summary(pen.title)).not.toContain(pen.measured(dateToday()))
  })

  test('a new height takes back what was measured of the offsets at the old one, and the same height does not', async () => {
    open()
    await upload({ measuredAt: '2026-12-01', profile: DEFAULT_PROFILE })
    await waitFor(() => expect(summary(pen.title)).toContain(pen.measured('2026-12-01')))
    count('7')
    await userEvent.click(applyButton())
    expect(summary(pen.title)).toContain(pen.measured('2026-12-01'))
    count('8')
    await userEvent.click(applyButton())
    expect(summary(pen.title)).not.toContain(pen.measured('2026-12-01'))
  })

  test('a height typed by hand is not one', async () => {
    open()
    count('7')
    await userEvent.click(applyButton())
    type(pen.title, pen.contactZ, 12.4)
    expect(summary(heightTest.title)).toContain(heightTest.summary)
  })
})

describe('a profile from before', () => {
  test('with a height the test cannot give is loaded, draws nothing, and says what to do', async () => {
    const old = { ...DEFAULT_PROFILE, contactZ: 18, penOffset: { x: 1, y: 14 }, drawZ: 16, travelZ: 22, minZ: 14 }
    window.localStorage.setItem('pen-plotter.profile', serializeProfile({ measuredAt: '2026-12-01', profile: old }))
    open()
    expect(numberIn(pen.title, pen.offsetX)).toBe(1)
    await press(file.title, file.calibration)
    const area = screen.getByRole('region', { name: save.area })
    await waitFor(() => expect(area).toHaveTextContent(pen.problems['contact-out-of-range']))
    expect(screen.getByRole('button', { name: save.actions.card })).toHaveAttribute('aria-disabled', 'true')
    expect(downloadText).not.toHaveBeenCalled()

    count('8')
    await userEvent.click(applyButton())
    expect(await screen.findByText(save.passed)).toBeInTheDocument()
    expect(contact()).toBe(12.5)
  })

  test('has no fields any more for the heights that follow from contact', () => {
    open()
    const names = within(group(pen.title)).getAllByRole('spinbutton').map((input) => (input as HTMLInputElement).labels?.[0]?.textContent)
    expect(names).toEqual([pen.offsetX, pen.offsetY, pen.contactZ, pen.leanDeg, pen.lineWidth, pen.bedX, pen.bedY])
    expect(within(group(calibration.title)).getAllByRole('spinbutton')).toHaveLength(2)
    expect(field(pen.title, pen.contactZ)).toHaveAttribute('aria-valuemin', '9')
    expect(field(pen.title, pen.contactZ)).toHaveAttribute('aria-valuemax', '15')
  })
})

test('the A1 is marked as not tested where it is chosen, in its note and in the dialog', async () => {
  open()
  await pick(printer.title, printer.names.a1)
  expect(printer.names.a1).toMatch(/not tested/)
  expect(summary(printer.title)).toContain(printer.names.a1)
  for (const about of [/mount/, /clips/, /pen heights/]) {
    expect(printer.untested).toMatch(about)
    expect(dialog.untested).toMatch(about)
  }
  expect(group(printer.title)).toHaveTextContent(printer.untested)
  await press(file.title, file.calibration)
  expect(await openSaveDialog()).toHaveTextContent(dialog.untested)
})
