// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { model } from '../../i18n/model'
import { PAGES } from '../../i18n/pages'
import { site } from '../../i18n/site'
import { followLinks } from '../../navigation'
import { usePage } from '../shared/usePage'
import { ModelPage } from './ModelPage'

const description = (): string | null | undefined => document.querySelector('meta[name="description"]')?.getAttribute('content')

const OtherPage = (): null => {
  usePage('home')
  return null
}

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  document.head.innerHTML = '<meta name="description" content="">'
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('ModelPage', () => {
  test('has a title and a description of its own, and leaves neither behind', () => {
    const { unmount } = render(<ModelPage />)
    expect(document.title).toBe(PAGES.model.title)
    expect(description()).toBe(PAGES.model.description)

    unmount()
    render(<OtherPage />)
    expect(description()).toBe(PAGES.home.description)
  })

  test('starts at the top', () => {
    render(<ModelPage />)
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
  })

  test('skips to its own content without leaving the page', () => {
    window.history.replaceState(null, '', '/model/')
    render(<ModelPage />)
    fireEvent.click(screen.getByRole('link', { name: site.nav.skip }))
    expect(screen.getByRole('main')).toHaveFocus()
    expect(window.location.pathname).toBe('/model/')
  })

  test('goes back to its top from its own link in the footer', () => {
    window.history.replaceState(null, '', '/model/')
    render(<ModelPage />)
    const stop = followLinks()
    const links = screen.getAllByRole('link', { name: site.nav.model })
    vi.mocked(window.scrollTo).mockClear()
    for (const link of links) {
      expect(link).toHaveAttribute('aria-current', 'page')
      fireEvent.click(link)
    }
    expect(window.scrollTo).toHaveBeenCalledTimes(links.length)
    stop()
  })

  test('gives a reason, with a picture, for each of the six shapes', () => {
    render(<ModelPage />)
    const { hooks, lean, weight, seat, grip, bore } = model.reasons
    for (const { name, text, picture } of [hooks, lean, weight, seat, grip, bore]) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument()
      expect(screen.getByText(text)).toBeInTheDocument()
      expect(screen.getByRole('img', { name: picture })).toBeInTheDocument()
    }
  })

  test('reads each large number together with what it counts', () => {
    render(<ModelPage />)
    const { parts, screws, height } = model.gains
    for (const { figure, name } of [parts, screws, height]) {
      expect(screen.getByRole('heading', { name: `${figure} ${name}` })).toBeInTheDocument()
    }
  })

  test('lists every detail', () => {
    render(<ModelPage />)
    expect(screen.getAllByRole('term').map((term) => term.textContent)).toEqual(model.details.rows.map(({ name }) => name))
  })
})
