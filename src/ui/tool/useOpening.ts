import { useCallback, useEffect, useRef, useState, type Dispatch } from 'react'
import { findPattern, type PatternId } from '../../patterns'
import { onAddressChange } from '../../navigation'
import { parseRoute } from '../../router'
import type { TemplateId } from '../../templates'
import { actionFor, openedFile, openedPattern, openedTemplate } from './opening'
import { LoadError, readDrawing } from './readDrawing'
import type { ToolAction } from './state'

export interface Opening {
  readonly isReading: boolean
  readonly error: LoadError | null
  readonly openFile: (file: File) => void
  readonly openTemplate: (id: TemplateId) => void
  readonly openPattern: (id: PatternId) => void
  /** Turns the calibration file on or off. */
  readonly calibrate: (isOn: boolean) => void
}

interface Progress {
  readonly isReading: boolean
  readonly error: LoadError | null
}

const QUIET: Progress = { isReading: false, error: null }
const READING: Progress = { isReading: true, error: null }

async function fetchPattern(id: PatternId): Promise<ToolAction> {
  const url = findPattern(id)?.url
  if (!url) throw new LoadError('not-downloaded')
  const response = await fetch(url).catch((cause: unknown) => {
    throw new LoadError('not-downloaded', { cause })
  })
  if (!response.ok) throw new LoadError('not-downloaded')
  return openedPattern(id, await response.text())
}

/** Follows the address when it changes while the tool is open. */
function useAddress(openPattern: (id: PatternId) => void, openNow: (action: ToolAction) => void): void {
  useEffect(() => {
    const onAddress = (): void => {
      const route = parseRoute(window.location.href)
      if (route.page !== 'tool') return
      const pattern = findPattern(route.template)
      const action = actionFor(route)
      if (pattern) openPattern(pattern.id)
      else if (action) openNow(action)
    }
    return onAddressChange(onAddress)
  }, [openNow, openPattern])
}

/** Opens files, templates, patterns and whatever a changed address asks for. `awaited` gives the pattern to begin with, if any. */
export function useOpening(dispatch: Dispatch<ToolAction>, awaited: () => PatternId | null): Opening {
  const [first] = useState(awaited)
  const [progress, setProgress] = useState(first ? READING : QUIET)
  /** Only the last file asked for counts, however long an earlier one takes to read. */
  const turn = useRef(0)

  /** Waits for something that is being read, and shows it unless something else was asked for meanwhile. */
  const follow = useCallback(
    (reading: Promise<ToolAction>) => {
      const mine = ++turn.current
      const finish = (next: Progress, action?: ToolAction): void => {
        if (mine !== turn.current) return
        setProgress(next)
        if (action) dispatch(action)
      }
      reading.then(
        (action) => finish(QUIET, action),
        (error: unknown) => finish({ isReading: false, error: error instanceof LoadError ? error : new LoadError('unreadable', { cause: error }) }),
      )
    },
    [dispatch],
  )

  const openSoon = useCallback(
    (reading: Promise<ToolAction>) => {
      setProgress(READING)
      follow(reading)
    },
    [follow],
  )

  const openFile = useCallback((file: File) => openSoon(readDrawing(file).then(openedFile)), [openSoon])
  const openPattern = useCallback((id: PatternId) => openSoon(fetchPattern(id)), [openSoon])

  /** Opens something that needs no reading, and gives up on a file that is still being read. */
  const openNow = useCallback(
    (action: ToolAction) => {
      turn.current += 1
      setProgress(QUIET)
      dispatch(action)
    },
    [dispatch],
  )

  const openTemplate = useCallback((id: TemplateId) => openNow(openedTemplate(id)), [openNow])

  const calibrate = useCallback((isOn: boolean) => openNow({ type: 'calibrate', isOn }), [openNow])
  useAddress(openPattern, openNow)

  useEffect(() => {
    if (first) follow(fetchPattern(first))
  }, [first, follow])

  useEffect(
    () => () => {
      turn.current += 1
    },
    [],
  )

  return { ...progress, openFile, openTemplate, openPattern, calibrate }
}
