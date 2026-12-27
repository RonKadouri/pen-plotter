// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { App } from './App'
import { navigate } from './navigation'
import type { Route } from './router'
import { site } from './i18n/site'

const tool = vi.hoisted(() => ({ isBroken: false }))

// The pages have tests of their own; here it only matters which one is shown.
vi.mock('./ui/home/HomePage', () => ({ HomePage: () => <h1>Home</h1> }))
vi.mock('./ui/model/ModelPage', () => ({ ModelPage: () => <h1>Model</h1> }))
vi.mock('./ui/guide/GuidePage', () => ({ GuidePage: () => <h1>Guide</h1> }))
vi.mock('./ui/tool/ToolPage', () => ({
  default: ({ route }: { readonly route: Route }) => {
    if (tool.isBroken) throw new Error('The tool did not load')
    return <h1>Tool {JSON.stringify(route)}</h1>
  },
}))

const goTo = (address: string): Promise<void> => act(async () => navigate(address))

beforeEach(() => {
  tool.isBroken = false
  window.history.replaceState(null, '', '/')
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('App', () => {
  test('opens on the project page', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument()
  })

  test('stays on the project page for a link inside it', async () => {
    render(<App />)
    await goTo('/#parts')
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument()
  })

  test('opens the page about the model', async () => {
    render(<App />)
    await goTo('/model/')
    expect(screen.getByRole('heading', { name: 'Model' })).toBeInTheDocument()
  })

  test('opens the setup guide, and says so when there is nothing at an address', async () => {
    render(<App />)
    await goTo('/guide/')
    expect(screen.getByRole('heading', { name: 'Guide' })).toBeInTheDocument()
    await goTo('/nothing/')
    expect(screen.getByRole('heading', { level: 1, name: site.missing.title })).toBeInTheDocument()
  })

  test('opens the tool, with the template in the address, and goes back', async () => {
    render(<App />)
    await goTo('/tool/?template=moons')
    expect(await screen.findByRole('heading', { name: /Tool.*moons/ })).toBeInTheDocument()
    await goTo('/')
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument()
  })

  test('offers a fresh start when a page breaks', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    tool.isBroken = true
    window.history.replaceState(null, '', '/tool/')
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent(site.failure.text)

    // Only that page is broken.
    await goTo('/')
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
