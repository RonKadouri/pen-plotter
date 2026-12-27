// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useReducer, type ReactNode } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { DEFAULT_PROFILE } from '../../../core/profile'
import { serializeProfile } from '../../../core/profileFile'
import type { GrayImage } from '../../../core/types'
import { downloadText } from '../downloadText'
import { dateToday } from '../format'
import { openedFile } from '../opening'
import { readSvg } from '../readDrawing'
import { firstState, toolReducer, type ToolState } from '../state'
import { useOpening } from '../useOpening'
import { Panel } from './Panel'
import { site } from '../../../i18n/site'
import { toolText } from '../../../i18n/tool'

vi.mock('../downloadText')

const { file, picture, paper, drawing, hatch, speed, pen, calibration, printer } = toolText

const EMPTY = firstState({ measuredAt: null, profile: DEFAULT_PROFILE })
const svg = (content: string): string => `<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="60mm" viewBox="0 0 60 60">${content}</svg>`
const withSvg = (content: string): ToolState => toolReducer(EMPTY, openedFile(readSvg(svg(content), 'plate')))
/** 40 by 20 mm. */
const PLATE = withSvg('<rect x="10" y="10" width="40" height="20"/>')
const OUTLINE = withSvg('<rect x="10" y="10" width="40" height="20" fill="none" stroke="black"/>')

const SIDE = 40
/** A dark square on light paper. */
const SQUARE: GrayImage = {
  width: SIDE,
  height: SIDE,
  data: Uint8Array.from({ length: SIDE * SIDE }, (_, i) => (Math.abs((i % SIDE) - 20) < 10 && Math.abs(Math.floor(i / SIDE) - 20) < 10 ? 20 : 240)),
}
const PICTURE = toolReducer(EMPTY, {
  type: 'load',
  drawing: { id: 900, name: 'scan', template: null, source: { kind: 'image', name: 'scan', image: SQUARE }, bounds: { minX: 0, minY: 0, maxX: 40, maxY: 40 }, warnings: [], hasFill: false },
})

function Harness({ first }: { readonly first: ToolState }): ReactNode {
  const [state, dispatch] = useReducer(toolReducer, first)
  return <Panel state={state} dispatch={dispatch} opening={useOpening(dispatch, () => null)} isKept />
}

function show(first: ToolState): void {
  window.history.replaceState(null, '', '/tool/')
  render(
      <Harness first={first} />
  )
}

/** One group of the panel, opened. */
function group(title: string): HTMLDetailsElement {
  const found = screen.getByRole('heading', { level: 2, name: title }).closest('details')
  if (!found) throw new Error(`There is no group called ${title}`)
  found.open = true
  return found
}
const summary = (title: string): HTMLElement | null => group(title).querySelector('summary')
const field = (title: string, name: string): HTMLElement => within(group(title)).getByRole('spinbutton', { name })
const slider = (title: string, name: string): HTMLElement => within(group(title)).getByRole('slider', { name })
const press = (title: string, name: string): Promise<void> => userEvent.click(within(group(title)).getByRole('button', { name }))
const pick = (title: string, name: string): Promise<void> => userEvent.click(within(group(title)).getByRole('radio', { name }))
const slide = (title: string, name: string, value: number): boolean => fireEvent.change(slider(title, name), { target: { value: String(value) } })

async function type(title: string, name: string, value: string): Promise<void> {
  await userEvent.clear(field(title, name))
  await userEvent.type(field(title, name), value)
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('the file', () => {
  test('offers the templates, and names the one that is open', async () => {
    show(EMPTY)
    expect(summary(file.title)).toHaveTextContent(file.none)
    await press(file.title, site.templateNames.moons)

    expect(summary(file.title)).toHaveTextContent(site.templateNames.moons)
    expect(within(group(file.title)).getByRole('button', { name: site.templateNames.moons })).toHaveAttribute('aria-pressed', 'true')
  })

  test('lists what did not come through', () => {
    show(withSvg('<rect width="9" height="9"/><text x="1" y="9">Hello</text>'))
    expect(within(group(file.title)).getByRole('heading', { name: file.warnings })).toBeInTheDocument()
    expect(within(group(file.title)).getByRole('status')).toHaveTextContent(/text/i)
  })

  test('says that a drawing larger than the sheet became smaller', () => {
    show(toolReducer(EMPTY, openedFile(readSvg('<svg xmlns="http://www.w3.org/2000/svg" width="400mm" height="400mm" viewBox="0 0 400 400"><rect width="400" height="400"/></svg>', 'wall'))))
    expect(within(group(file.title)).getByRole('status')).toHaveTextContent(/made smaller/)
  })
})

describe('a picture that was averaged down when it was opened', () => {
  // 5000 pixels came in as 2000, which is 529 mm, and fit the sheet at 18%.
  test('is compared with its size in the file, not with what was left of it', () => {
    const side = 2000
    const image: GrayImage = { width: side, height: side, data: new Uint8Array(side * side).fill(255) }
    const size = (side * 25.4) / 96
    const read = { name: 'photo', source: { kind: 'image', name: 'photo', image }, bounds: { minX: 0, minY: 0, maxX: size, maxY: size }, warnings: [], hasFill: false, sizeShare: 0.4 } as const
    const state = toolReducer(EMPTY, openedFile(read))
    expect(state.placement.scale).toBeCloseTo(0.18, 3)
    show(state)
    expect(within(group(file.title)).getByRole('status')).toHaveTextContent('It is now 7.2% of its size in the file.')
  })
})

describe('the printer', () => {
  test('is the A1 mini, until the A1 is chosen with its larger bed', async () => {
    show(EMPTY)
    expect(summary(printer.title)).toHaveTextContent('A1 mini, 180 by 180 mm')
    expect(screen.queryByText(printer.untested)).not.toBeInTheDocument()

    await pick(printer.title, printer.names.a1)
    expect(summary(printer.title)).toHaveTextContent('A1, not tested, 256 by 256 mm')
    expect(within(group(printer.title)).getByText(printer.untested)).toBeInTheDocument()

    await pick(paper.title, paper.sheets.full)
    expect(summary(paper.title)).toHaveTextContent(paper.sheets.full)
    expect(group(paper.title)).toHaveTextContent(paper.clips('236', '240'))
    await pick(printer.title, printer.names['a1-mini'])
    // Each printer has its own sheet lying on it.
    expect(summary(paper.title)).toHaveTextContent(paper.sheets.a6)
    await pick(printer.title, printer.names.a1)
    expect(summary(paper.title)).toHaveTextContent(`${paper.sheets.full}, left 0 mm`)
  })

  test('stays the A1 when its pen profile goes back to the model’s values', async () => {
    show(EMPTY)
    await pick(printer.title, printer.names.a1)
    await type(pen.title, pen.offsetX, '2')
    await press(pen.title, pen.reset)
    expect(summary(printer.title)).toHaveTextContent('256 by 256')
    expect(summary(pen.title)).toHaveTextContent(pen.model)
  })
})

describe('the paper', () => {
  test('changes to a known sheet, and says when it hangs over the bed', async () => {
    show(EMPTY)
    expect(screen.queryByText(/hangs over the bed/)).not.toBeInTheDocument()
    await pick(paper.title, paper.sheets.a5Wide)

    expect(summary(paper.title)).toHaveTextContent(paper.sheets.a5Wide)
    expect(within(group(paper.title)).getByText(/hangs over the bed/)).toBeInTheDocument()
  })

  test('takes any other size', async () => {
    show(EMPTY)
    await pick(paper.title, paper.sheets.custom)
    await type(paper.title, paper.width, '120')

    expect(field(paper.title, paper.width)).toHaveValue('120')
    expect(field(paper.title, paper.height)).toHaveValue('148')
    expect(summary(paper.title)).toHaveTextContent(paper.sheets.custom)
  })

  test('leaves the drawing alone while a size is being typed', async () => {
    show(PLATE)
    await pick(paper.title, paper.sheets.custom)
    // On the way to 200 the field reads 20, half as wide as the drawing.
    await type(paper.title, paper.width, '200')
    await userEvent.tab()
    expect(summary(drawing.title)).toHaveTextContent(drawing.size('40', '20'))
    expect(field(paper.title, paper.width)).toHaveValue('200')
  })

  test('says when the pen cannot reach the sheet, and brings it back', async () => {
    show(EMPTY)
    await type(paper.title, paper.left, '180')
    expect(screen.getByText(paper.unreachable)).toBeInTheDocument()

    await press(paper.title, paper.centre)
    expect(screen.queryByText(paper.unreachable)).not.toBeInTheDocument()
  })
})

describe('the drawing', () => {
  test('waits until there is one', () => {
    show(EMPTY)
    expect(within(group(drawing.title)).getByText(drawing.waiting)).toBeInTheDocument()
  })

  test('keeps its proportions when one side changes', async () => {
    show(PLATE)
    await type(drawing.title, drawing.width, '80')
    expect(field(drawing.title, drawing.height)).toHaveValue('40')
    expect(summary(drawing.title)).toHaveTextContent(drawing.size('80', '40'))

    await type(drawing.title, drawing.height, '10')
    expect(field(drawing.title, drawing.width)).toHaveValue('20')
  })

  test('may be a single straight line, with nothing to measure across it', async () => {
    show(withSvg('<path d="M5 20H55" stroke="black"/>'))
    expect(field(drawing.title, drawing.height)).toHaveValue('0')
    expect(field(drawing.title, drawing.height)).toBeValid()

    // No scale gives a flat line a height, so the line stays as it is.
    await type(drawing.title, drawing.height, '10')
    await userEvent.tab()
    expect(field(drawing.title, drawing.height)).toHaveValue('0')
    expect(field(drawing.title, drawing.width)).toHaveValue('50')
  })

  test('trades its sides after a quarter turn', async () => {
    show(PLATE)
    await press(drawing.title, drawing.turn)
    expect(summary(drawing.title)).toHaveTextContent(drawing.size('20', '40'))
    expect(field(drawing.title, drawing.rotation)).toHaveValue('90')

    await type(drawing.title, drawing.rotation, '0')
    expect(summary(drawing.title)).toHaveTextContent(drawing.size('40', '20'))
  })

  test('moves by numbers, returns to the middle and fits the sheet', async () => {
    show(PLATE)
    const middle = (field(drawing.title, drawing.left) as HTMLInputElement).value
    await type(drawing.title, drawing.left, '7')
    await type(drawing.title, drawing.front, '9')
    expect(field(drawing.title, drawing.left)).toHaveValue('7')
    expect(field(drawing.title, drawing.front)).toHaveValue('9')

    await press(drawing.title, drawing.centre)
    expect(field(drawing.title, drawing.left)).toHaveValue(middle)

    await press(drawing.title, drawing.fit)
    // A6 is 105 mm wide, less 5 mm on each side.
    expect(field(drawing.title, drawing.width)).toHaveValue('95')
  })
})

describe('the hatching', () => {
  test('fills solid shapes as asked', async () => {
    show(PLATE)
    expect(summary(hatch.title)).toHaveTextContent(hatch.off)
    await userEvent.click(within(group(hatch.title)).getByRole('switch', { name: hatch.fill }))
    slide(hatch.title, hatch.spacing, 1.2)
    slide(hatch.title, hatch.angle, 90)

    expect(summary(hatch.title)).toHaveTextContent(hatch.on('1.2', '90'))
  })

  test('is out of reach when the drawing has nothing to fill', () => {
    show(OUTLINE)
    expect(within(group(hatch.title)).getByRole('switch', { name: hatch.fill })).toBeDisabled()
    expect(within(group(hatch.title)).getByText(hatch.nothing)).toBeInTheDocument()
  })
})

describe('a picture', () => {
  test('is read as a sketch, a logo or a photo', async () => {
    show(PICTURE)
    expect(summary(picture.title)).toHaveTextContent(picture.centerline)
    await pick(picture.title, picture.outline)
    expect(within(group(hatch.title)).getByRole('switch', { name: hatch.fill })).toBeEnabled()

    await pick(picture.title, picture.hatch)
    expect(within(group(picture.title)).queryByRole('slider', { name: picture.threshold })).not.toBeInTheDocument()
    expect(within(group(hatch.title)).getByText(hatch.photo)).toBeInTheDocument()
  })

  test('has a threshold that is set by hand or found again', async () => {
    show(PICTURE)
    slide(picture.title, picture.threshold, 51)
    expect(within(group(picture.title)).getByText(picture.thresholdText('20'))).toBeInTheDocument()

    await press(picture.title, picture.automatic)
    const found = Number((slider(picture.title, picture.threshold) as HTMLInputElement).value)
    expect(found).toBeGreaterThan(20)
    expect(found).toBeLessThan(240)
  })

  test('can lose its specks and be read as light on dark', async () => {
    show(PICTURE)
    slide(picture.title, picture.specks, 12)
    expect(within(group(picture.title)).getByText(picture.specksText(12))).toBeInTheDocument()

    const invert = within(group(picture.title)).getByRole('switch', { name: picture.invert })
    await userEvent.click(invert)
    expect(invert).toBeChecked()
  })
})

test('the speeds are set by sliders', () => {
  show(PLATE)
  slide(speed.title, speed.draw, 40)
  slide(speed.title, speed.travel, 120)
  expect(summary(speed.title)).toHaveTextContent(speed.summary('40', '120'))
})

describe('the pen profile', () => {
  test('says where its values come from, and goes back to the model’s', async () => {
    show(EMPTY)
    expect(summary(pen.title)).toHaveTextContent(pen.model)
    await type(pen.title, pen.offsetX, '1.5')
    await type(pen.title, pen.offsetY, '14')
    await type(pen.title, pen.contactZ, '13')
    expect(summary(pen.title)).toHaveTextContent(pen.typed)

    await press(pen.title, pen.reset)
    expect(summary(pen.title)).toHaveTextContent(pen.model)
    expect(field(pen.title, pen.offsetX)).toHaveValue('0')
  })

  test('says what is wrong with an impossible one, and does not save it', async () => {
    show(EMPTY)
    await userEvent.clear(within(group(pen.title)).getByRole('textbox', { name: pen.start }))
    expect(within(group(pen.title)).getByRole('status')).toHaveTextContent(pen.problems.other)
    expect(within(group(pen.title)).getByRole('button', { name: pen.save })).toBeDisabled()
  })

  test('is saved to a file, and read back from one', async () => {
    show(EMPTY)
    await press(pen.title, pen.save)
    expect(downloadText).toHaveBeenCalledWith('pen-profile.json', serializeProfile({ measuredAt: null, profile: DEFAULT_PROFILE }), 'application/json')

    const measured = serializeProfile({ measuredAt: '2026-12-24', profile: { ...DEFAULT_PROFILE, penOffset: { x: 1.25, y: 14.5 } } })
    await userEvent.upload(within(group(pen.title)).getByLabelText(pen.load), new File([measured], 'mine.json', { type: 'application/json' }))
    expect(await screen.findByText(pen.measured('2026-12-24'))).toBeInTheDocument()
    expect(field(pen.title, pen.offsetX)).toHaveValue('1.25')
  })

  test('says when a file is not a profile, and keeps the one it has', async () => {
    show(EMPTY)
    await userEvent.upload(within(group(pen.title)).getByLabelText(pen.load), new File(['hello'], 'notes.json', { type: 'application/json' }))
    expect(await screen.findByText(pen.problems['not-json'])).toBeInTheDocument()
    expect(summary(pen.title)).toHaveTextContent(pen.model)
  })

  test('says when its file cannot be read at all', async () => {
    show(EMPTY)
    const gone = new File(['{}'], 'mine.json', { type: 'application/json' })
    vi.spyOn(gone, 'text').mockRejectedValue(new DOMException('The file is no longer there', 'NotFoundError'))
    await userEvent.upload(within(group(pen.title)).getByLabelText(pen.load), gone)
    expect(await screen.findByText(file.errors.unreadable)).toBeInTheDocument()
    expect(summary(pen.title)).toHaveTextContent(pen.model)
  })
})

describe('the calibration', () => {
  test('turns what was measured into a profile', async () => {
    show(EMPTY)
    const update = within(group(calibration.title)).getByRole('button', { name: calibration.apply })
    expect(update).toBeDisabled()
    const expected = Number((field(calibration.title, calibration.left) as HTMLInputElement).value)
    await type(calibration.title, calibration.left, String(expected + 2))
    await userEvent.click(update)

    // The dot landed 2 mm too far right, so the pen stands 2 mm further right than the profile said.
    expect(field(pen.title, pen.offsetX)).toHaveValue('2')
    expect(field(pen.title, pen.offsetY)).toHaveValue('15')
    expect(within(group(calibration.title)).getByRole('status')).toHaveTextContent(/The profile is updated/)
    expect(summary(pen.title)).toHaveTextContent(pen.measured(dateToday()))
  })

  test('says nothing about a printer it was not measured on', async () => {
    show(EMPTY)
    const left = field(calibration.title, calibration.left) as HTMLInputElement
    await type(calibration.title, calibration.left, String(Number(left.value) + 2))
    await press(calibration.title, calibration.apply)
    const status = within(group(calibration.title)).getByRole('status')
    expect(status).toHaveTextContent(/The profile is updated/)

    await pick(printer.title, printer.names.a1)
    expect(status).toBeEmptyDOMElement()
  })

  test('drops a measurement when the pen or the sheet it was made with changes', async () => {
    show(EMPTY)
    const before = Number((field(calibration.title, calibration.left) as HTMLInputElement).value)
    await type(calibration.title, calibration.left, String(before + 7))
    await pick(paper.title, paper.sheets.a5)
    expect(field(calibration.title, calibration.left)).not.toHaveValue(String(before + 7))
    expect(within(group(calibration.title)).getByRole('button', { name: calibration.apply })).toBeDisabled()
  })

  test('refuses a measurement that cannot be true', async () => {
    show(firstState({ measuredAt: null, profile: { ...DEFAULT_PROFILE, penOffset: { x: 59, y: 15 } } }))
    const left = Number((field(calibration.title, calibration.left) as HTMLInputElement).value)
    // No pen hangs further than 60 mm from the nozzle.
    await type(calibration.title, calibration.left, String(left + 2))
    await press(calibration.title, calibration.apply)

    expect(within(group(calibration.title)).getByRole('status')).toHaveTextContent(`${calibration.refused} ${pen.problems.other}`)
    expect(field(pen.title, pen.offsetX)).toHaveValue('59')
  })

  test('shows its own file, and gives the drawing back', async () => {
    show(PLATE)
    await press(calibration.title, calibration.show)
    expect(summary(file.title)).toHaveTextContent(file.calibration)
    expect(within(group(drawing.title)).getByText(drawing.fixed)).toBeInTheDocument()

    await press(calibration.title, calibration.back)
    expect(summary(file.title)).toHaveTextContent('plate')
  })
})
