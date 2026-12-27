// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { strFromU8, unzipSync } from 'fflate'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { DEFAULT_PROFILE, defaultProfile } from '../../../core/profile'
import type { Violation } from '../../../core/types'
import type { JobOutput } from '../../../pipeline'
import { downloadFile, downloadText } from '../downloadText'
import type { JobReport } from '../jobRunner'
import { firstState, type ToolState } from '../state'
import type { Job } from '../useJob'
import { SaveArea } from './SaveArea'
import { drawPicture } from './drawPicture'
import { toolText } from '../../../i18n/tool'

vi.mock('../downloadText')
// jsdom has no canvas.
vi.mock('./drawPicture', () => ({ drawPicture: vi.fn(async (_path, _bed, size: number) => new Uint8Array([size / 128])) }))

const HEATS: Violation = { rule: 3, line: 2, message: 'M104 may only turn the heater off.', code: 'heats', values: { command: 'M104 S200' } }

const outputOf = (change: { readonly gcode?: string; readonly violations?: readonly Violation[]; readonly strokes?: number; readonly dropped?: number } = {}): JobOutput => {
  const { gcode = 'G21\nM104 S0\nG28', violations = [], strokes = 4, dropped = 0 } = change
  return { gcode, violations, clipped: 0, dropped, toolpath: { stats: { strokes, seconds: 60 } } } as unknown as JobOutput
}

const reportOf = (output: JobOutput): JobReport => ({ status: 'ready', result: { output, request: {} }, error: null }) as unknown as JobReport

const STATE: ToolState = { ...firstState({ measuredAt: null, profile: DEFAULT_PROFILE }), drawing: { id: 1, name: 'loops', template: null } as ToolState['drawing'] }

function show(output: JobOutput, change: Partial<Job> = {}, state: ToolState = STATE): Job {
  const job: Job = { report: reportOf(output), retry: vi.fn(), makeDryRun: vi.fn(async () => outputOf({ gcode: 'dry' })), ...change }
  window.history.replaceState(null, '', '/')
  render(
      <SaveArea state={state} job={job} isReading={false} />
  )
  return job
}

const saveButton = (): HTMLElement => screen.getByRole('button', { name: toolText.save.actions.card })
const openDialog = async (): Promise<HTMLElement> => {
  await userEvent.click(saveButton())
  return screen.getByRole('dialog')
}
/** It stays in reach of the keyboard, so it can say why, but pressing it does nothing. */
const expectNoWayToSave = async (): Promise<void> => {
  expect(saveButton()).toHaveAttribute('aria-disabled', 'true')
  await userEvent.click(saveButton())
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
}
const openForBambu = async (): Promise<HTMLElement> => {
  await userEvent.click(screen.getByRole('button', { name: toolText.save.actions.bambu }))
  return screen.getByRole('dialog')
}
/** The G-code inside the package that was downloaded. */
const packedGcode = (): string => {
  const content = vi.mocked(downloadFile).mock.calls[0]?.[1]
  return strFromU8(unzipSync(content as Uint8Array)['Metadata/plate_1.gcode'] ?? new Uint8Array())
}
const confirmButton = (dialog: HTMLElement): HTMLElement => within(dialog).getByRole('button', { name: toolText.dialog.confirm })
const confirm = async (dialog: HTMLElement): Promise<void> => {
  // It rests for a moment first, so that a double click does not skip the reminders.
  await waitFor(() => expect(confirmButton(dialog)).toHaveAttribute('aria-disabled', 'false'))
  await userEvent.click(confirmButton(dialog))
}

beforeEach(() => {
  // jsdom has the element but not its methods.
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function close() {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('a file that passed', () => {
  test('is saved under its name, after the reminders', async () => {
    show(outputOf())
    expect(screen.getByText(toolText.save.passed)).toBeInTheDocument()

    const dialog = await openDialog()
    for (const reminder of toolText.dialog.steps) expect(dialog).toHaveTextContent(reminder)
    expect(dialog).toHaveTextContent(toolText.dialog.firstRun)
    expect(downloadText).not.toHaveBeenCalled()

    await confirm(dialog)
    expect(downloadText).toHaveBeenCalledExactlyOnceWith('loops.gcode', 'G21\nM104 S0\nG28')
    expect(await screen.findByText(toolText.save.saved('loops.gcode'))).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  test('says how many lines were too short to draw, and nothing when there were none', () => {
    show(outputOf({ dropped: 3 }))
    expect(screen.getByRole('status')).toHaveTextContent(toolText.file.dropped(3))
    cleanup()
    show(outputOf())
    expect(screen.getByRole('status')).toHaveTextContent(toolText.save.passed)
    expect(screen.getByRole('status')).not.toHaveTextContent('0.2 mm')
  })

  test('for the A1 says that it is not tested there, and not for the mini', async () => {
    show(outputOf(), {}, { ...STATE, saved: { measuredAt: null, profile: defaultProfile('a1') } })
    expect(await openDialog()).toHaveTextContent(toolText.dialog.untested)
    cleanup()
    show(outputOf())
    expect(await openDialog()).not.toHaveTextContent(toolText.dialog.untested)
  })

  test('can be saved as a dry run, which is written and checked again', async () => {
    const { makeDryRun } = show(outputOf())
    const dialog = await openDialog()
    await userEvent.click(within(dialog).getByText(toolText.dialog.dry))
    expect(dialog).toHaveTextContent(toolText.dialog.dryText)

    await confirm(dialog)
    expect(makeDryRun).toHaveBeenCalledOnce()
    expect(downloadText).toHaveBeenCalledExactlyOnceWith('loops-dry.gcode', 'dry')
  })

  test('is not saved when its dry run breaks a rule', async () => {
    show(outputOf(), { makeDryRun: async () => outputOf({ violations: [HEATS] }) })
    const dialog = await openDialog()
    await userEvent.click(within(dialog).getByText(toolText.dialog.dry))
    await confirm(dialog)
    expect(dialog).toHaveTextContent(toolText.save.blocked)
    expect(downloadText).not.toHaveBeenCalled()
  })

  test('gives the focus back to its button when the dialog closes, also where a click does not focus a button', () => {
    show(outputOf())
    // As in Safari: only a click, and no focus with it.
    fireEvent.click(saveButton())
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: toolText.dialog.close }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(saveButton()).toHaveFocus()
  })

  test('is not saved when the dialog is closed before its dry run is ready', async () => {
    let finish: (output: JobOutput) => void = () => undefined
    show(outputOf(), { makeDryRun: () => new Promise((resolve) => (finish = resolve)) })
    const dialog = await openDialog()
    await userEvent.click(within(dialog).getByText(toolText.dialog.dry))
    await confirm(dialog)
    await userEvent.click(within(dialog).getByRole('button', { name: toolText.dialog.close }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await act(async () => finish(outputOf({ gcode: 'dry' })))
    expect(downloadText).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent(toolText.save.passed)
  })

  test('is saved under the name of the drawing that is open, also when that changes behind the dialog', async () => {
    const page = (state: ToolState): ReactNode => (
        <SaveArea state={state} job={{ report: reportOf(outputOf()), retry: vi.fn(), makeDryRun: vi.fn() }} isReading={false} />
    )
    window.history.replaceState(null, '', '/')
    const { rerender } = render(page(STATE))
    await openDialog()
    rerender(page({ ...STATE, drawing: { id: 2, name: 'other', template: null } as ToolState['drawing'] }))

    await confirm(screen.getByRole('dialog'))
    expect(downloadText).toHaveBeenCalledExactlyOnceWith('other.gcode', expect.any(String))
  })

  test('says that the offsets are not measured yet, until they are', async () => {
    show(outputOf())
    expect(await openDialog()).toHaveTextContent(toolText.dialog.unmeasured)
    cleanup()

    show(outputOf(), {}, { ...STATE, saved: { ...STATE.saved, measuredAt: '2026-12-25' } })
    const dialog = await openDialog()
    expect(dialog).not.toHaveTextContent(toolText.dialog.unmeasured)
    expect(dialog).toHaveTextContent(toolText.dialog.unmeasuredHeight)
  })
})

describe('a file that cannot be saved', () => {
  test('is blocked by one broken rule, with the line in the file', async () => {
    show(outputOf({ gcode: 'G21\nM104 S200\nG28', violations: [HEATS, { ...HEATS, line: 3 }] }))
    await expectNoWayToSave()
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent(toolText.save.blocked)
    expect(status).toHaveTextContent(toolText.save.line(2))
    expect(status).toHaveTextContent('M104 S200')
    expect(status).toHaveTextContent(toolText.save.more(1))
  })

  test('waits while a newer one is being written', async () => {
    show(outputOf(), { report: { ...reportOf(outputOf()), status: 'working' } })
    await expectNoWayToSave()
  })

  test('needs something to draw', async () => {
    show(outputOf({ strokes: 0 }))
    await expectNoWayToSave()
    expect(screen.getByRole('status')).toHaveTextContent(toolText.save.empty)
  })

  test('says so when every line is too short at this size', async () => {
    show(outputOf({ strokes: 0, dropped: 5 }))
    await expectNoWayToSave()
    expect(screen.getByRole('status')).toHaveTextContent(toolText.save.specks)
  })

  test('says why an impossible profile has no file', async () => {
    show(outputOf(), {}, { ...STATE, saved: { ...STATE.saved, profile: { ...DEFAULT_PROFILE, contactZ: 20 } } })
    await expectNoWayToSave()
    expect(screen.getByRole('status')).toHaveTextContent(toolText.pen.problems['contact-out-of-range'])
  })

  test('can be tried again after the calculation failed', async () => {
    const { retry } = show(outputOf(), { report: { status: 'failed', result: null, error: 'stopped' } })
    await userEvent.click(await screen.findByRole('button', { name: toolText.save.retry }))
    await waitFor(() => expect(retry).toHaveBeenCalledOnce())
    await expectNoWayToSave()
  })
})

describe('a file for Bambu Studio', () => {
  test('is a package with the checked file in it, and its own way to the printer', async () => {
    show(outputOf())
    const dialog = await openForBambu()
    for (const step of [...toolText.dialog.ways.bambu, ...toolText.dialog.steps, toolText.dialog.untriedWay]) expect(dialog).toHaveTextContent(step)
    for (const step of toolText.dialog.ways.card) expect(dialog).not.toHaveTextContent(step)

    await confirm(dialog)
    expect(await screen.findByText(toolText.save.saved('loops.gcode.3mf'))).toBeInTheDocument()
    expect(downloadFile).toHaveBeenCalledExactlyOnceWith('loops.gcode.3mf', expect.any(Uint8Array), expect.any(String))
    expect(packedGcode()).toBe('G21\nM104 S0\nG28')
    expect(downloadText).not.toHaveBeenCalled()
  })

  test('has the raised heights in a dry run, and still a picture of the drawing', async () => {
    const output = outputOf()
    show(output)
    const dialog = await openForBambu()
    await userEvent.click(within(dialog).getByText(toolText.dialog.dry))
    await confirm(dialog)

    expect(await screen.findByText(toolText.save.saved('loops-dry.gcode.3mf'))).toBeInTheDocument()
    expect(packedGcode()).toBe('dry')
    expect(vi.mocked(drawPicture).mock.calls.every(([toolpath]) => toolpath === output.toolpath)).toBe(true)
  })

  test('is refused like any other when its dry run breaks a rule', async () => {
    show(outputOf(), { makeDryRun: async () => outputOf({ violations: [HEATS] }) })
    const dialog = await openForBambu()
    await userEvent.click(within(dialog).getByText(toolText.dialog.dry))
    await confirm(dialog)
    expect(dialog).toHaveTextContent(toolText.save.blocked)
    expect(downloadFile).not.toHaveBeenCalled()
  })

  test('cannot be asked for while a rule is broken', () => {
    show(outputOf({ violations: [HEATS] }))
    expect(screen.getByRole('button', { name: toolText.save.actions.bambu })).toHaveAttribute('aria-disabled', 'true')
  })

  test('is not saved when the dialog is closed while its picture is drawn', async () => {
    let finish: (picture: Uint8Array) => void = () => undefined
    vi.mocked(drawPicture).mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)))
    show(outputOf())
    const dialog = await openForBambu()
    await confirm(dialog)
    await waitFor(() => expect(drawPicture).toHaveBeenCalled())
    await userEvent.click(within(dialog).getByRole('button', { name: toolText.dialog.close }))
    await act(async () => finish(new Uint8Array()))
    expect(downloadFile).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent(toolText.save.passed)
  })

  test('is not saved with old settings when they change while it is packed', async () => {
    let finish: (picture: Uint8Array) => void = () => undefined
    vi.mocked(drawPicture).mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)))
    const page = (output: JobOutput): ReactNode => <SaveArea state={STATE} job={{ report: reportOf(output), retry: vi.fn(), makeDryRun: vi.fn() }} isReading={false} />
    const { rerender } = render(page(outputOf()))
    const dialog = await openForBambu()
    await confirm(dialog)
    await waitFor(() => expect(drawPicture).toHaveBeenCalled())
    rerender(page(outputOf({ gcode: 'newer' })))
    await act(async () => finish(new Uint8Array()))
    expect(await within(dialog).findByText(toolText.save.changed, { exact: false })).toBeInTheDocument()
    expect(downloadFile).not.toHaveBeenCalled()
  })

  test('says so when the browser cannot draw its picture', async () => {
    vi.mocked(drawPicture).mockRejectedValueOnce(new Error('no canvas'))
    show(outputOf())
    const dialog = await openForBambu()
    await confirm(dialog)
    expect(await within(dialog).findByText(toolText.save.notSaved, { exact: false })).toBeInTheDocument()
    expect(downloadFile).not.toHaveBeenCalled()
  })

  test('is not offered for the A1', () => {
    show(outputOf(), {}, { ...STATE, saved: { ...STATE.saved, profile: defaultProfile('a1') } })
    expect(screen.queryByRole('button', { name: toolText.save.actions.bambu })).not.toBeInTheDocument()
    expect(saveButton()).toBeInTheDocument()
  })
})

test('a double click opens the reminders and does not skip them', async () => {
  show(outputOf())
  const dialog = await openForBambu()
  fireEvent.click(confirmButton(dialog))
  fireEvent.submit(confirmButton(dialog).closest('form') ?? dialog)
  await act(async () => undefined)
  expect(dialog).toBeInTheDocument()
  expect(downloadFile).not.toHaveBeenCalled()

  await confirm(dialog)
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  // The second click of the one that saved lands on the page, and opens nothing.
  fireEvent.click(saveButton())
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
