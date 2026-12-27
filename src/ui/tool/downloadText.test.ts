// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { downloadText } from './downloadText'

const links: { readonly href: string; readonly name: string }[] = []
const made: Blob[] = []
const revoke = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  links.length = 0
  made.length = 0
  URL.createObjectURL = (blob) => `blob:file-${made.push(blob as Blob)}`
  URL.revokeObjectURL = revoke
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    links.push({ href: this.href, name: this.download })
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  revoke.mockClear()
})

test('saves the text under its name, letter for letter', async () => {
  downloadText('ציור.gcode', 'G21\nG90 ; מילימטרים\n')
  expect(links).toEqual([{ href: 'blob:file-1', name: 'ציור.gcode' }])
  expect(await made[0]?.text()).toBe('G21\nG90 ; מילימטרים\n')
})

test('frees the memory, but only after the browser has had time to read it', () => {
  downloadText('a.gcode', 'G21')
  expect(revoke).not.toHaveBeenCalled()
  vi.advanceTimersByTime(60_000)
  expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:file-1')
})
