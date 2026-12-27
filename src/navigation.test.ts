// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { followLinks, navigate, onAddressChange, tidyAddress } from './navigation'

const address = (): string => window.location.href.slice(window.location.origin.length)
const scrollTo = vi.fn()
let stop: () => void

/** Clicks a link and says whether the browser was left to follow it. jsdom itself cannot. */
function click(html: string, options: MouseEventInit = {}): boolean {
  document.body.insertAdjacentHTML('beforeend', html)
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...options })
  const isLeft: { value: boolean } = { value: false }
  const last = (seen: Event): void => {
    isLeft.value = !seen.defaultPrevented
    seen.preventDefault()
  }
  window.addEventListener('click', last, { once: true })
  document.body.lastElementChild?.dispatchEvent(event)
  return isLeft.value
}

beforeEach(() => {
  document.body.innerHTML = ''
  window.history.replaceState(null, '', '/')
  vi.stubGlobal('scrollTo', scrollTo.mockClear())
  stop = followLinks()
})
afterEach(() => {
  stop()
  vi.unstubAllGlobals()
})

describe('a link', () => {
  test('to another page is followed without loading it', () => {
    const changed = vi.fn()
    const forget = onAddressChange(changed)
    expect(click('<a href="/tool/?template=moons">Moons</a>')).toBe(false)
    expect(address()).toBe('/tool/?template=moons')
    expect(changed).toHaveBeenCalledOnce()
    forget()
    navigate('/')
    expect(changed).toHaveBeenCalledOnce()
  })

  test('to a section of another page keeps the section', () => {
    window.history.replaceState(null, '', '/model/')
    expect(click('<a href="/#files">Files</a>')).toBe(false)
    expect(address()).toBe('/#files')
  })

  test('to the page it is on goes back to the top, and adds nothing to the history', () => {
    window.history.replaceState(null, '', '/model/')
    const before = window.history.length
    expect(click('<a href="/model/">The model</a>')).toBe(false)
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
    expect(window.history.length).toBe(before)
  })

  test('to a section goes there also when the address has something after its path', () => {
    window.history.replaceState(null, '', '/?from=somewhere')
    document.body.innerHTML = '<section id="parts"></section>'
    const scrolled = vi.fn()
    Element.prototype.scrollIntoView = scrolled
    expect(click('<a href="/#parts">The parts</a>')).toBe(false)
    expect(scrolled).toHaveBeenCalledOnce()
    expect(address()).toBe('/#parts')
  })

  test.each([
    ['a section of this page', '<a href="/#parts">x</a>', {}],
    ['a download', '<a href="/models/a1-mini-pen-mount.stl" download>x</a>', {}],
    ['a file', '<a href="/og.png">x</a>', {}],
    ['another site', '<a href="https://example.com/tool/">x</a>', {}],
    ['a new tab', '<a href="/tool/" target="_blank">x</a>', {}],
    ['a page, with the command key', '<a href="/tool/">x</a>', { metaKey: true }],
    ['a page, with the control key', '<a href="/tool/">x</a>', { ctrlKey: true }],
    ['a page, with the middle button', '<a href="/tool/">x</a>', { button: 1 }],
  ])('to %s is left to the browser', (_, html, options) => {
    expect(click(html, options)).toBe(true)
    expect(address()).toBe('/')
  })
})

describe('an address from before', () => {
  test('is put in its present form, without a new entry in the history', () => {
    window.history.replaceState(null, '', '/#/tool?template=contours')
    const before = window.history.length
    tidyAddress()
    expect(address()).toBe('/tool/?template=contours')
    expect(window.history.length).toBe(before)
  })

  test('is also understood while the site is open', () => {
    const seen = vi.fn(() => address())
    const forget = onAddressChange(seen)
    navigate('/#/tool?height')
    expect(seen).toHaveReturnedWith('/tool/?height')
    forget()
  })
})
