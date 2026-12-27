import { cleanup, fireEvent, render, screen, waitFor, within, type RenderResult } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, vi } from 'vitest'
import { toolText } from '../../i18n/tool'
import { fakeBrowser } from '../fakeBrowser'
import { downloadText } from './downloadText'
import { leaveWork } from './leftWork'
import ToolPage from './ToolPage'

/** For tests only: the whole page, used the way a person does. The test mocks the pipeline and `downloadText`. */
const { save, dialog } = toolText

export function group(title: string): HTMLDetailsElement {
  const found = screen.getByRole('heading', { level: 2, name: title }).closest('details')
  if (!found) throw new Error(`There is no group called ${title}`)
  if (!found.open) found.open = true
  return found
}
export const field = (title: string, name: string): HTMLInputElement => within(group(title)).getByRole('spinbutton', { name })
export const numberIn = (title: string, name: string): number => Number(field(title, name).value)
export const type = (title: string, name: string, value: number): void => {
  fireEvent.change(field(title, name), { target: { value: String(value) } })
  fireEvent.blur(field(title, name))
}
export const press = (title: string, name: string): Promise<void> => userEvent.click(within(group(title)).getByRole('button', { name }))
export const pick = (title: string, name: string): Promise<void> => userEvent.click(within(group(title)).getByRole('radio', { name }))
export const summary = (title: string): string => group(title).querySelector('summary')?.textContent ?? ''

export const open = (): RenderResult => render(<ToolPage route={{ page: 'tool', template: null, calibrate: false }} />)
/** The page is loaded again: only what the browser kept is left. */
export function reload(): void {
  cleanup()
  leaveWork(null)
  open()
}

export async function openSaveDialog(): Promise<HTMLElement> {
  await waitFor(() => expect(screen.getByRole('button', { name: save.actions.card })).toHaveAttribute('aria-disabled', 'false'))
  await userEvent.click(screen.getByRole('button', { name: save.actions.card }))
  return screen.getByRole('dialog')
}

/** Saves the file on screen. Gives its name and its text. */
export async function saveFile({ isDry = false } = {}): Promise<readonly [name: string, gcode: string]> {
  const before = vi.mocked(downloadText).mock.calls.length
  const shown = await openSaveDialog()
  if (isDry) await userEvent.click(within(shown).getByText(dialog.dry))
  const confirm = within(shown).getByRole('button', { name: dialog.confirm })
  // It rests for a moment first, so that a double click does not skip the reminders.
  await waitFor(() => expect(confirm).toHaveAttribute('aria-disabled', 'false'))
  await userEvent.click(confirm)
  await waitFor(() => expect(downloadText).toHaveBeenCalledTimes(before + 1))
  const [name = '', gcode = ''] = vi.mocked(downloadText).mock.calls.at(-1) ?? []
  return [name, gcode]
}

/** jsdom has neither the browser's measures nor the methods of a dialog. */
export function preparePage(): void {
  fakeBrowser()
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function close() {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
}

export function clearPage(): void {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
  window.localStorage.clear()
  leaveWork(null)
}
