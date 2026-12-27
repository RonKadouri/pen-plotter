// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { existsSync } from 'node:fs'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { guide } from '../../i18n/guide'
import { site } from '../../i18n/site'
import { toolText } from '../../i18n/tool'
import { parseRoute } from '../../router'
import { GuidePage } from './GuidePage'

const linkIn = (section: string, name: string): string => within(screen.getByRole('region', { name: section })).getByRole('link', { name }).getAttribute('href') ?? ''

beforeEach(() => {
  vi.stubGlobal('scrollTo', () => undefined)
  window.history.replaceState(null, '', '/guide/')
  render(<GuidePage />)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('goes through every step, in order', () => {
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(guide.title)
  const titles = within(screen.getByRole('main')).getAllByRole('heading', { level: 2 })
  expect(titles.map((title) => title.textContent)).toEqual(guide.sections.map(({ title }) => title))
  for (const { title, points } of guide.sections) {
    for (const point of points) expect(within(screen.getByRole('region', { name: title })).getByText(point)).toBeInTheDocument()
  }
})

test('shows the same checklist as the tool', () => {
  const list = screen.getByRole('region', { name: 'Before you press start' })
  for (const step of toolText.dialog.steps) expect(list).toHaveTextContent(step)
})

test('leads to the tests, the tool and the model', () => {
  expect(parseRoute(linkIn(site.firstRun.title, guide.links.height))).toMatchObject({ page: 'tool', testHeight: true })
  expect(parseRoute(linkIn('Height test and calibration', guide.links.calibrate))).toMatchObject({ page: 'tool', calibrate: true })
  expect(parseRoute(linkIn('Make a drawing', guide.links.tool))).toMatchObject({ page: 'tool', template: null })
  expect(parseRoute(linkIn('Fit the mount', guide.links.model))).toEqual({ page: 'model' })
})

test('offers every file there is', () => {
  const links = within(screen.getByRole('region', { name: 'Print the parts' })).getAllByRole('link')
  expect(new Set(links.map((link) => link.getAttribute('href'))).size).toBe(11)
  for (const link of links) expect(existsSync(`public${link.getAttribute('href')}`)).toBe(true)
})

test('says in the menus which page this is', () => {
  for (const link of screen.getAllByRole('link', { name: site.nav.guide })) expect(link).toHaveAttribute('aria-current', 'page')
})

test('has every warning before the step that needs it', () => {
  const words = screen.getByRole('main').textContent
  const placeOf = (text: string): number => {
    expect(words).toContain(text)
    return words.indexOf(text)
  }
  const firstRun = placeOf('Run the height test with the pen carrier taken out')
  expect(placeOf('leave it out for now')).toBeLessThan(placeOf('Push the pen into the carrier'))
  for (const step of toolText.dialog.steps) expect(placeOf(step)).toBeLessThan(firstRun)
  expect(placeOf('at least 10 mm from the clips')).toBeLessThan(firstRun)
  for (const step of toolText.dialog.ways.bambu) placeOf(step)
})
