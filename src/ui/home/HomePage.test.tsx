// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { GrayImage } from '../../core/types'
import { parseRoute } from '../../router'
import { FakeRenderer, serveFiles } from '../../scene/fakeGraphics'
import { PATTERN_IDS } from '../../patterns'
import { fakeBrowser } from '../fakeBrowser'
import { decodePicture } from '../shared/picture/decodePicture'
import { RING_DOTS } from './carrierSizes'
import { HomePage } from './HomePage'
import { FAQ } from '../../i18n/faq'
import { site } from '../../i18n/site'

const card = vi.hoisted(() => ({ isThere: true }))
vi.mock('three', async (load) => {
  const { withFakeCard, FakeRenderer: Renderer } = await import('../../scene/fakeGraphics')
  class RendererOrNone extends Renderer {
    constructor() {
      if (!card.isThere) throw new Error('Error creating WebGL context.')
      super()
    }
  }
  return { ...withFakeCard(await load()), WebGLRenderer: RendererOrNone }
})
vi.mock('../../pipeline', async (load) => (await import('../fakeWorker')).onThisThread(await load()))
vi.mock('../shared/picture/decodePicture', () => ({ decodePicture: vi.fn() }))

const { hero, parts, lean, picture, firstRun, files } = site

const SIDE = 60
/** A dark line, eight pixels wide, across light paper. */
const SCAN: GrayImage = { width: SIDE, height: SIDE, data: Uint8Array.from({ length: SIDE * SIDE }, (_, i) => (Math.abs(Math.floor(i / SIDE) - 30) < 4 && i % SIDE > 8 && i % SIDE < 52 ? 10 : 245)) }

function open(address = '/'): void {
  window.history.replaceState(null, '', address)
  render(<HomePage />)
}
const section = (id: string): HTMLElement => {
  const found = document.getElementById(id)
  if (!found) throw new Error(`There is no section #${id}`)
  return found
}
const inside = (id: string) => within(section(id))
const turn = (): HTMLElement => inside('parts').getByRole('slider', { name: parts.turn })

beforeEach(() => {
  card.isThere = true
  fakeBrowser({ isInView: true })
  serveFiles()
  vi.mocked(decodePicture).mockResolvedValue(SCAN)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  window.localStorage.clear()
})

describe('finding the way', () => {
  test('leads to the tool first, and to the model files second', () => {
    open()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(hero.title)
    const toTool = within(screen.getByRole('main')).getByRole('link', { name: hero.open })
    expect(parseRoute(toTool.getAttribute('href') ?? '')).toEqual({ page: 'tool', template: null, calibrate: false })
    expect(screen.getByRole('link', { name: hero.download })).toHaveAttribute('href', '#files')
  })

  test('has a section for every link inside the page', () => {
    open()
    const targets = [...document.querySelectorAll<HTMLAnchorElement>('a[href*="#"]')].map((link) => link.hash)
    expect(targets.length).toBeGreaterThan(3)
    for (const target of targets) expect(document.getElementById(target.slice(1)), target).not.toBeNull()
  })

  test('opens at the section in the address', () => {
    const scrolled = vi.fn(function (this: Element) {
      return this.id
    })
    Element.prototype.scrollIntoView = scrolled
    open('/#templates')
    expect(scrolled).toHaveReturnedWith('templates')
  })

  test('comes back to where it was left', () => {
    const scrollTo = vi.fn()
    vi.stubGlobal('scrollTo', scrollTo)
    open()
    vi.stubGlobal('scrollY', 1234)
    cleanup()

    open('/')
    expect(scrollTo).toHaveBeenLastCalledWith(0, 1234)
    vi.stubGlobal('scrollY', 0)
  })

  test('has a section behind every link to one', () => {
    open()
    const links = [...document.querySelectorAll('header a, footer a')].map((link) => link.getAttribute('href') ?? '').filter((href) => href.startsWith('/#'))
    expect(links.length).toBeGreaterThan(0)
    for (const href of links) expect(document.querySelector(href.slice(1)), href).toBeInTheDocument()
  })

  test('names every section', () => {
    open()
    for (const id of ['how', 'parts', 'lean', 'picture', 'templates', 'first-run', 'files', 'faq']) {
      expect(section(id), id).toHaveAccessibleName()
    }
  })
})

test('the drawing at the top shows the whole kit, and says what it is', () => {
  open()
  const scene = screen.getByRole('img', { name: hero.scene })
  const fills = new Set([...scene.querySelectorAll('path')].map((path) => path.getAttribute('fill')))
  // The mount, the carrier and the pen.
  for (const fill of ['#fafafa', '#f04e00', '#3d3d3d']) expect(fills).toContain(fill)
})

describe('the parts', () => {
  const step = (name: string): Promise<void> => userEvent.click(inside('parts').getByRole('button', { name }))

  test('go through the positions, each with its height and its explanation', async () => {
    fakeBrowser({ isInView: true, prefersLessMotion: true })
    open()
    await waitFor(() => expect(turn()).toBeEnabled())
    expect(section('parts')).toHaveTextContent(`${parts.now} ${parts.drawing}`)
    expect(inside('parts').getByText(parts.drawingText)).toBeVisible()
    expect(inside('parts').getByText(parts.height('12'))).toBeVisible()

    await step(parts.previous)
    expect(inside('parts').getByText(parts.parkedText)).toBeVisible()
    expect(inside('parts').getByText(parts.height('4'))).toBeVisible()
    expect(section('parts')).toHaveTextContent(parts.parkedMark.name)

    await step(parts.previous)
    expect(inside('parts').getByText(parts.apartText)).toBeVisible()
    // And around again.
    await step(parts.previous)
    expect(inside('parts').getByText(parts.drawingText)).toBeVisible()
    await step(parts.next)
    expect(inside('parts').getByText(parts.apartText)).toBeVisible()
  })

  test('turn with the knob and with a hand on the picture, as far as there is something to see', async () => {
    open()
    await waitFor(() => expect(turn()).toBeEnabled())
    fireEvent.change(turn(), { target: { value: '10' } })
    expect(turn()).toHaveAttribute('aria-valuetext', parts.degrees('10'))
    expect(section('parts').querySelector('[transform="rotate(10)"]')).toBeInTheDocument()
    expect(inside('parts').getByText(parts.degrees('10'))).toBeInTheDocument()

    const model = inside('parts').getByRole('img', { name: parts.scene })
    const drag = (from: number, to: number): void => {
      fireEvent.pointerDown(model, { button: 0, clientX: from })
      fireEvent.pointerMove(model, { clientX: to })
      fireEvent.pointerUp(model)
    }
    drag(300, 200)
    expect(turn()).toHaveValue('45')
    fireEvent.pointerMove(model, { clientX: 900 })
    expect(turn()).toHaveValue('45')
    drag(900, 0)
    expect(turn()).toHaveValue('75')
    drag(0, 900)
    expect(turn()).toHaveValue('-35')
  })

  test('are a flat drawing without a graphics card, and the knob is off', async () => {
    card.isThere = false
    open()
    await waitFor(() => expect(section('parts').querySelector('[data-status="unavailable"] svg')).toBeInTheDocument())
    expect(turn()).toBeDisabled()
    await step(parts.previous)
    expect(inside('parts').getByText(parts.parkedText)).toBeVisible()
  })

  test('are taken off the graphics card when the page closes', async () => {
    open()
    await waitFor(() => expect(turn()).toBeEnabled())
    const last = FakeRenderer.latest
    expect(last?.held.size).toBeGreaterThan(0)
    cleanup()
    expect(last?.isDisposed).toBe(true)
    expect(last?.held.size).toBe(0)
  })
})

test('the lean leaves a tail until the correction is switched on, and then a clean point', async () => {
  open()
  const section = inside('lean')
  /** Where the ink begins and ends, in millimetres from the point where the pen should start. */
  const ink = (): readonly number[] => {
    const mark = section.getByRole('img', { name: lean.scene }).querySelector('rect')
    const [x, width] = [Number(mark?.getAttribute('x')), Number(mark?.getAttribute('width'))]
    return [x, x + width].map((value) => Number(value.toFixed(2)))
  }
  expect(ink()).toEqual([-0.2, 0.93])
  expect(section.getByText(parts.height('0.73'))).toBeInTheDocument()
  expect(section.getByText(lean.tail)).toBeInTheDocument()

  await userEvent.click(section.getByRole('switch', { name: lean.correction }))
  expect(section.getByText(parts.height('0.00'))).toBeInTheDocument()
  expect(section.getByText(lean.held)).toBeInTheDocument()
  expect(ink()).toEqual([-0.2, 0.2])

  await userEvent.click(section.getByRole('switch', { name: lean.correction }))
  fireEvent.change(section.getByRole('slider', { name: lean.press }), { target: { value: '1' } })
  expect(section.getByText(parts.height('0.36'))).toBeInTheDocument()
})

describe('a picture', () => {
  const reveal = (): HTMLElement => inside('picture').getByRole('slider', { name: picture.reveal })

  test('is turned into lines on the spot, and once for the whole visit', async () => {
    const asked = vi.fn(async (url: string) => new Response(readFileSync(`${process.cwd()}${url}`)))
    vi.stubGlobal('fetch', asked)
    const timesAsked = (): number => asked.mock.calls.filter(([url]) => url.endsWith('logo.png')).length
    const show = (name: string): Promise<void> => userEvent.click(inside('picture').getByRole('radio', { name }))
    open()
    await waitFor(() => expect(reveal()).toBeEnabled())

    let finish: (image: GrayImage) => void = () => undefined
    vi.mocked(decodePicture).mockReturnValue(new Promise((resolve) => (finish = resolve)))
    await show(picture.logo)
    expect(inside('picture').getByRole('img')).toHaveAccessibleName(picture.alt.logo)
    expect(reveal()).toBeDisabled()
    expect(inside('picture').getByRole('status')).toHaveTextContent(picture.working)
    await act(async () => finish(SCAN))
    await waitFor(() => expect(reveal()).toBeEnabled())
    expect(inside('picture').getByRole('status')).toBeEmptyDOMElement()

    await show(picture.sketch)
    await show(picture.logo)
    await waitFor(() => expect(reveal()).toBeEnabled())
    expect(timesAsked()).toBe(1)
  })

  test('shows as much of the lines as the visitor asks for, by slider or by hand', async () => {
    open()
    await waitFor(() => expect(reveal()).toBeEnabled())
    fireEvent.change(reveal(), { target: { value: '30' } })
    expect(reveal()).toHaveAttribute('aria-valuetext', '30%')

    const image = inside('picture').getByRole('img')
    fireEvent.pointerDown(image, { buttons: 1, clientX: 450 })
    expect(reveal()).toHaveAttribute('aria-valuetext', '50%')
    fireEvent.pointerMove(image, { buttons: 0, clientX: 900 })
    expect(reveal()).toHaveAttribute('aria-valuetext', '50%')
  })

  test('that cannot be read says so, and is tried again the next time', async () => {
    vi.mocked(decodePicture).mockRejectedValueOnce(new Error('no pictures here'))
    open()
    await userEvent.click(inside('picture').getByRole('radio', { name: picture.shading }))
    expect(await inside('picture').findByText(picture.failed)).toBeVisible()
    expect(reveal()).toBeDisabled()

    await userEvent.click(inside('picture').getByRole('radio', { name: picture.logo }))
    await userEvent.click(inside('picture').getByRole('radio', { name: picture.shading }))
    await waitFor(() => expect(reveal()).toBeEnabled())
  })
})

test('every pattern opens in the tool, and the last link leads to the rest', () => {
  open()
  const links = inside('templates').getAllByRole('link')
  const routes = links.map((link) => parseRoute(link.getAttribute('href') ?? ''))
  expect(routes).toEqual([...PATTERN_IDS, null].map((template) => ({ page: 'tool', template, calibrate: false })))
  for (const link of links.slice(0, -1)) expect(link.querySelector('img')).toHaveAttribute('src')
})

describe('taking it home', () => {
  test('asks for support in the footer, through PayPal', () => {
    open()
    const link = within(screen.getByRole('contentinfo')).getByRole('link', { name: site.footer.support })
    expect(link).toHaveAttribute('href', 'https://paypal.me/RKadouri')
  })

  test('starts with the height test, without the pen carrier', () => {
    open()
    const [first] = inside('first-run').getAllByRole('listitem')
    expect(first).toHaveTextContent(firstRun.steps[0]?.title ?? '')
    const link = inside('first-run').getByRole('link', { name: firstRun.open })
    expect(parseRoute(link.getAttribute('href') ?? '')).toEqual({ page: 'tool', template: null, calibrate: false, testHeight: true })
  })

  test('offers to donate at the top of the page', () => {
    open()
    const link = within(screen.getByRole('banner')).getByRole('link', { name: site.nav.donate })
    expect(link).toHaveAttribute('href', 'https://paypal.me/RKadouri')
  })

  test('offers to donate beside the files too', () => {
    open()
    expect(inside('files').getByRole('link', { name: site.footer.support })).toHaveAttribute('href', 'https://paypal.me/RKadouri')
  })

  test('offers files that exist, each named for its part', () => {
    open()
    const downloads = inside('files').getAllByRole('link').filter((link) => link.hasAttribute('download'))
    expect(downloads.map((link) => link.getAttribute('aria-label'))).toEqual([
      files.of(files.stl, files.mount),
      files.of(files.project, files.rings),
      files.of(files.stl, files.rings),
      files.of(files.project, files.carrierFor(files.carrier, files.dots('2'))),
      files.of(files.stl, files.carrierFor(files.carrier, files.dots('2'))),
      files.of(files.project, files.clips),
      files.of(files.stl, files.clips),
    ])
    for (const link of downloads) {
      const path = `public${link.getAttribute('href')}`
      expect(existsSync(path), path).toBe(true)
      expect(statSync(path).size).toBeGreaterThan(10_000)
    }
  })

  test('has the carrier in the size of each test ring', () => {
    open()
    const carriers = RING_DOTS.flatMap((dots) => {
      fireEvent.click(inside('files').getByRole('radio', { name: files.dots(dots) }))
      const name = files.carrierFor(files.carrier, files.dots(dots))
      return [files.project, files.stl].map((action) => inside('files').getByRole('link', { name: files.of(action, name) }).getAttribute('href'))
    })
    expect(new Set(carriers).size).toBe(RING_DOTS.length * 2)
    for (const file of carriers) expect(existsSync(`public${file}`), `public${file}`).toBe(true)
  })

  test('links to the source code beside the files and in the footer', () => {
    open()
    const inFooter = within(screen.getByRole('contentinfo'))
    for (const place of [inside('files'), inFooter]) {
      expect(place.getByRole('link', { name: files.source })).toHaveAttribute('href', 'https://github.com/RonKadouri/pen-plotter/tree/source')
    }
    expect(section('files')).toHaveTextContent('The model is under CC BY-NC-SA 4.0')
    expect(inside('files').getByRole('link', { name: files.modelLicence })).toHaveAttribute('href', '/models/LICENSE.txt')
    expect(existsSync('public/models/LICENSE.txt')).toBe(true)
  })

  test('shows the licence that comes with the project', () => {
    open()
    expect(section('files').querySelector('pre')?.textContent).toBe(readFileSync('LICENSE', 'utf8'))
    expect(section('files')).toHaveTextContent('MIT License')
  })
})

test('answers every question on the page', () => {
  open()
  for (const { question, answer } of FAQ) {
    const item = inside('faq').getByRole('heading', { level: 3, name: question }).closest('details')
    expect(item).toHaveTextContent(answer)
  }
})

test('nothing on the page depends on scripts from elsewhere', async () => {
  const asked = vi.fn(async (url: string) => new Response(readFileSync(`${process.cwd()}${url}`)))
  vi.stubGlobal('fetch', asked)
  open()
  await waitFor(() => expect(turn()).toBeEnabled())
  await act(async () => undefined)
  for (const [url] of asked.mock.calls) expect(url).toMatch(/^\/(?!\/)/)
})
