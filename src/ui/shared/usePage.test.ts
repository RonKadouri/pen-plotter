// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { PAGES, type PageName } from '../../i18n/pages'

beforeEach(() => {
  vi.resetModules()
  document.body.innerHTML = '<button id="before">Before</button><main id="main" tabindex="-1"></main>'
  document.getElementById('before')?.focus()
})
afterEach(cleanup)

test('names the page, in its tab and for search engines', async () => {
  document.head.innerHTML = '<meta name="description" content=""><link rel="canonical" href="">'
  const { usePage } = await import('./usePage')
  const { rerender } = renderHook(({ page }) => usePage(page), { initialProps: { page: 'home' as PageName } })
  expect(document.title).toBe(PAGES.home.title)

  rerender({ page: 'guide' })
  expect(document.title).toBe(PAGES.guide.title)
  expect(document.querySelector('meta')?.content).toBe(PAGES.guide.description)
  expect(document.querySelector('link')?.href).toBe('https://penplotter.net/guide/')
})

test('leaves the focus alone on the first page of a visit', async () => {
  const { usePage } = await import('./usePage')
  renderHook(() => usePage('home'))
  expect(document.activeElement?.id).toBe('before')
})

test('leaves it alone there in strict mode too, where React runs every effect twice', async () => {
  const { usePage } = await import('./usePage')
  renderHook(() => usePage('home'), { wrapper: StrictMode })
  expect(document.activeElement?.id).toBe('before')
})

test('moves the focus to the start of a page that replaces another', async () => {
  const { usePage } = await import('./usePage')
  const home = renderHook(() => usePage('home'))
  home.unmount()

  renderHook(() => usePage('tool'))

  expect(document.activeElement?.id).toBe('main')
})

test('moves it to the section in the address, when there is one', async () => {
  document.body.insertAdjacentHTML('beforeend', '<section id="parts" tabindex="-1"></section>')
  window.history.replaceState(null, '', '/#parts')
  const { usePage } = await import('./usePage')
  renderHook(() => usePage('model')).unmount()

  renderHook(() => usePage('home'))

  expect(document.activeElement?.id).toBe('parts')
  window.history.replaceState(null, '', '/')
})
