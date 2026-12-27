// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { GrayImage } from '../../core/types'
import { navigate } from '../../navigation'
import { parseRoute } from '../../router'
import { serveFiles } from '../../scene/fakeGraphics'
import { fakeBrowser } from '../fakeBrowser'
import { decodePicture } from '../shared/picture/decodePicture'
import { leaveWork } from './leftWork'
import ToolPage from './ToolPage'
import { site } from '../../i18n/site'
import { toolText } from '../../i18n/tool'

vi.mock('../../pipeline', async (load) => (await import('../fakeWorker')).onThisThread(await load()))
vi.mock('../shared/picture/decodePicture', () => ({ decodePicture: vi.fn() }))

const { file, stage, save, drawing, hatch, pen, picture, speed } = toolText

const SQUARE = '<svg xmlns="http://www.w3.org/2000/svg" width="40mm" height="40mm" viewBox="0 0 40 40"><rect width="40" height="40" fill="none" stroke="black"/></svg>'
const svgFile = (content = SQUARE, name = 'square.svg'): File => new File([content], name, { type: 'image/svg+xml' })
const pngFile = (): File => new File(['pixels'], 'scan.png', { type: 'image/png' })

const SIDE = 60
/** A dark line, eight pixels wide, across light paper. */
const SCAN: GrayImage = { width: SIDE, height: SIDE, data: Uint8Array.from({ length: SIDE * SIDE }, (_, i) => (Math.abs(Math.floor(i / SIDE) - 30) < 4 && i % SIDE > 8 && i % SIDE < 52 ? 10 : 245)) }

/** A picture that takes as long to read as the test wants. */
function slowPicture(): () => Promise<void> {
  let finish: (image: GrayImage) => void = () => undefined
  vi.mocked(decodePicture).mockReturnValue(new Promise((resolve) => (finish = resolve)))
  return () => act(async () => finish(SCAN))
}

const goTo = (to: string): Promise<void> => act(async () => navigate(to))

const address = (): string => `${window.location.pathname}${window.location.search}`

function open(at = '/tool/'): void {
  window.history.replaceState(null, '', at)
  const route = parseRoute(at)
  if (route.page !== 'tool') throw new Error('This address is not the tool')
  render(<ToolPage route={route} />)
}

/** The panel is long, and most of it is closed. Opened once: `waitFor` looks again after every change to the page. */
function group(title: string): HTMLDetailsElement {
  const found = screen.getByRole('heading', { level: 2, name: title }).closest('details')
  if (!found) throw new Error(`There is no group called ${title}`)
  if (!found.open) found.open = true
  return found
}
const chosen = (): HTMLElement | null => group(file.title).querySelector('summary')
const upload = (one: File): Promise<void> => userEvent.upload(within(group(file.title)).getByLabelText(/file/i, { selector: 'input[type="file"]' }), one, { applyAccept: false })
const passed = (): Promise<HTMLElement> => screen.findByText(save.passed)
/** One of the numbers under the preview. */
const stat = (name: string): string => within(screen.getByRole('region', { name: stage.label })).getByText(name).parentElement?.querySelector('dd')?.textContent ?? ''
const saveButton = (): HTMLElement => screen.getByRole('button', { name: save.actions.card })

beforeEach(() => fakeBrowser())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  window.localStorage.clear()
  leaveWork(null)
})

describe('opening something', () => {
  test('starts with an empty sheet, and says what to do', () => {
    open()
    const preview = screen.getByRole('region', { name: stage.label })
    expect(preview).toHaveTextContent(stage.title)
    expect(within(preview).getByLabelText(stage.choose)).toBeInTheDocument()
    expect(screen.getByText(save.idle)).toBeInTheDocument()
    expect(saveButton()).toHaveAttribute('aria-disabled', 'true')
  })

  test('writes and checks a template the moment it is chosen', async () => {
    open()
    await userEvent.click(within(group(file.title)).getByRole('button', { name: site.templateNames.moons }))
    await passed()

    expect(chosen()).toHaveTextContent(site.templateNames.moons)
    expect(Number(stat(stage.strokes))).toBeGreaterThan(1)
    expect(saveButton()).toHaveAttribute('aria-disabled', 'false')
    expect(address()).toBe('/tool/?template=moons')
  })

  test('opens with the template in the address, until a file takes its place', async () => {
    open('/tool/?template=loops')
    await passed()
    expect(chosen()).toHaveTextContent(site.templateNames.loops)

    await upload(svgFile())
    await waitFor(() => expect(chosen()).toHaveTextContent('square'))
    await passed()
    expect(stat(stage.oneStroke)).toBe('1')
    expect(address()).toBe('/tool/')
  })

  test('opens with the pattern in the address, once its file is here', async () => {
    serveFiles()
    open('/tool/?template=twist')
    expect(screen.getByText(file.reading)).toBeInTheDocument()
    await passed()
    expect(chosen()).toHaveTextContent(site.templateNames.twist)
    expect(address()).toBe('/tool/?template=twist')

    await goTo('/tool/?template=cubes')
    await waitFor(() => expect(chosen()).toHaveTextContent(site.templateNames.cubes))
  })

  test('opens a pattern from the panel, and says when its file does not come', async () => {
    serveFiles()
    open()
    const pattern = (id: 'twist' | 'cubes'): HTMLElement => within(group(file.title)).getByRole('button', { name: site.templateNames[id] })
    await userEvent.click(pattern('twist'))
    await passed()
    expect(pattern('twist')).toHaveAttribute('aria-pressed', 'true')

    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }))
    await userEvent.click(pattern('cubes'))
    expect(await screen.findByText(file.errors['not-downloaded'])).toBeInTheDocument()
    expect(chosen()).toHaveTextContent(site.templateNames.twist)
  })

  test('keeps an address whose pattern did not download, so that a reload tries again', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')))
    open('/tool/?template=cubes')
    expect(address()).toBe('/tool/?template=cubes')
    expect(await screen.findByText(file.errors['not-downloaded'])).toBeInTheDocument()
    expect(address()).toBe('/tool/?template=cubes')

    await userEvent.click(within(group(file.title)).getByRole('button', { name: site.templateNames.moons }))
    expect(screen.queryByText(file.errors['not-downloaded'])).not.toBeInTheDocument()
    expect(address()).toBe('/tool/?template=moons')
  })

  test('does not let a pattern that comes late replace the calibration file, or be saved over', async () => {
    let arrive: (response: Response) => void = () => {}
    vi.stubGlobal('fetch', () => new Promise<Response>((resolve) => (arrive = resolve)))
    open('/tool/?template=moons')
    await passed()
    await userEvent.click(within(group(file.title)).getByRole('button', { name: site.templateNames.cubes }))
    expect(saveButton()).toHaveAttribute('aria-disabled', 'true')

    await userEvent.click(within(group(file.title)).getByRole('button', { name: file.calibration }))
    await act(async () => arrive(new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M1 1H8"/></svg>')))
    expect(chosen()).toHaveTextContent(file.calibration)
    expect(address()).toBe('/tool/?calibrate')
  })

  test('follows an address that changes while it is open', async () => {
    open()
    await goTo('/tool/?calibrate')
    await passed()

    expect(chosen()).toHaveTextContent(file.calibration)
    // The dot and the square.
    expect(stat(stage.strokes)).toBe('2')
  })

  test('opens on the height test at its address, with its step open, and gives the drawing back', async () => {
    open('/tool/?height')
    await passed()
    expect(chosen()).toHaveTextContent(file.heightTest)
    expect(stat(stage.strokes)).toBe('13')
    const step = group(toolText.heightTest.title)
    expect(step).toHaveAttribute('open')
    expect(address()).toBe('/tool/?height')

    await userEvent.click(within(step).getByRole('button', { name: toolText.heightTest.back }))
    expect(address()).toBe('/tool/')
    await goTo('/tool/?height')
    expect(chosen()).toHaveTextContent(file.heightTest)
  })

  test('says what it is for on request, and leads to the setup guide', () => {
    open()
    const about = screen.getByText(toolText.about.name).closest('details')
    expect(about).not.toHaveAttribute('open')
    expect(about).toHaveTextContent(toolText.about.text)
    expect(about?.querySelector('a')).toHaveAttribute('href', '/guide/')
  })

  test('says why a file does not open, and keeps the drawing', async () => {
    open()
    await upload(svgFile())
    await passed()

    await upload(new File(['hello'], 'notes.txt', { type: 'text/plain' }))
    expect(await screen.findByText(file.errors['wrong-type'])).toBeInTheDocument()
    expect(chosen()).toHaveTextContent('square')

    await upload(svgFile('<svg', 'broken.svg'))
    expect(await screen.findByText(file.errors['bad-xml'])).toBeInTheDocument()
    expect(screen.getByText(save.passed)).toBeInTheDocument()
  })

  test('takes a file that is dropped on it', async () => {
    open()
    const dataTransfer = { types: ['Files'], files: [svgFile()] }
    fireEvent.dragEnter(window, { dataTransfer })
    expect(screen.getByRole('region', { name: stage.label })).toHaveTextContent(stage.drop)

    fireEvent.drop(window, { dataTransfer })
    await waitFor(() => expect(chosen()).toHaveTextContent('square'))
    await passed()
  })
})

describe('a picture', () => {
  test('becomes one line down the middle of what was drawn', async () => {
    vi.mocked(decodePicture).mockResolvedValue(SCAN)
    open()
    await upload(pngFile())
    await passed()

    expect(group(picture.title).querySelector('summary')).toHaveTextContent(picture.centerline)
    expect(stat(stage.oneStroke)).toBe('1')
  })

  test('that takes long to read does not push out what was opened after it', async () => {
    const finishReading = slowPicture()
    open()
    await upload(pngFile())
    expect(screen.getByText(file.reading)).toBeInTheDocument()

    await userEvent.click(within(group(file.title)).getByRole('button', { name: site.templateNames.waves }))
    expect(screen.queryByText(file.reading)).not.toBeInTheDocument()
    await finishReading()

    expect(chosen()).toHaveTextContent(site.templateNames.waves)
  })

  test('that takes long to read does not push out what the address asked for after it', async () => {
    const finishReading = slowPicture()
    open()
    await upload(pngFile())
    await goTo('/tool/?template=moons')
    expect(screen.queryByText(file.reading)).not.toBeInTheDocument()
    await finishReading()

    expect(chosen()).toHaveTextContent(site.templateNames.moons)
    expect(address()).toBe('/tool/?template=moons')
  })
})

describe('leaving for the project page and coming back', () => {
  const width = (): HTMLElement => within(group(drawing.title)).getByRole('spinbutton', { name: drawing.width })
  const makeWidth = async (value: string): Promise<void> => {
    await userEvent.clear(width())
    await userEvent.type(width(), value)
  }

  test('finds the drawing and its settings as they were', async () => {
    open()
    await upload(svgFile())
    await passed()
    await makeWidth('30')
    cleanup()

    open()
    await passed()
    expect(chosen()).toHaveTextContent('square')
    expect(width()).toHaveValue('30')
  })

  test('finds a template as it was left, and names it in the address again', async () => {
    open('/tool/?template=moons')
    await makeWidth('40')
    cleanup()

    open('/tool/?template=moons')
    expect(width()).toHaveValue('40')
    cleanup()

    open()
    expect(width()).toHaveValue('40')
    expect(address()).toBe('/tool/?template=moons')
  })

  test('opens another template when the address asks for one', async () => {
    open('/tool/?template=moons')
    cleanup()
    open('/tool/?template=loops')
    await passed()
    expect(chosen()).toHaveTextContent(site.templateNames.loops)
  })
})

describe('changing a setting', () => {
  test('writes the file again', async () => {
    open('/tool/?template=loops')
    await passed()
    const hatched = Number(stat(stage.strokes))

    await userEvent.click(within(group(hatch.title)).getByRole('switch', { name: hatch.fill }))
    await waitFor(() => expect(Number(stat(stage.strokes))).toBeLessThan(hatched))
    await passed()
  })

  test('that makes the profile impossible leaves no file, and says why beside the button', async () => {
    open()
    await upload(svgFile())
    await passed()
    await userEvent.clear(within(group(pen.title)).getByRole('textbox', { name: pen.start }))

    const area = screen.getByRole('region', { name: save.area })
    await waitFor(() => expect(area).toHaveTextContent(pen.problems.other))
    expect(saveButton()).toHaveAttribute('aria-disabled', 'true')
    expect(screen.queryByText(save.passed)).not.toBeInTheDocument()
  })

  test('in the profile is still there on the next visit', () => {
    open()
    fireEvent.change(within(group(speed.title)).getByRole('slider', { name: speed.draw }), { target: { value: '45' } })
    cleanup()
    leaveWork(null)

    open()
    expect(group(speed.title).querySelector('summary')).toHaveTextContent(speed.summary('45', '100'))
  })
})
