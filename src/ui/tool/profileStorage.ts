import { PRINTER_IDS, type PrinterId } from '../../core/printers'
import { defaultProfile } from '../../core/profile'
import { checkProfile, parseProfile, serializeProfile, type SavedProfile } from '../../core/profileFile'
import { openBrowserStore, readKept, writeKept, type OpenStore } from './browserStore'

/** The one that was used last, whichever printer it is for. The next visit starts with it. */
export const LAST_PROFILE_KEY = 'pen-plotter.profile'
/** Each printer's own, for when it is chosen again. */
export const profileKeyOf = (printer: PrinterId): string => `${LAST_PROFILE_KEY}.${printer}`

export const modelProfile = (printer: PrinterId): SavedProfile => ({ measuredAt: null, profile: defaultProfile(printer) })

function read(key: string, open: OpenStore): SavedProfile | null {
  const text = readKept(key, open)
  const result = text === null ? null : parseProfile(text)
  return result?.ok ? result.saved : null
}

/** The profile from the last visit. Anything missing, damaged or refused gives the model's own values. */
export const storedProfile = (open: OpenStore = openBrowserStore): SavedProfile => read(LAST_PROFILE_KEY, open) ?? modelProfile('a1-mini')

/** What was last left on each printer. One that is missing, damaged or for another printer is left out. */
export const storedProfiles = (open: OpenStore = openBrowserStore): Partial<Record<PrinterId, SavedProfile>> =>
  Object.fromEntries(PRINTER_IDS.flatMap((printer) => {
    const saved = read(profileKeyOf(printer), open)
    return saved?.profile.printer === printer ? [[printer, saved]] : []
  }))

/** False when the browser would not keep it, so the page can suggest saving a file instead. */
export function keepProfile(saved: SavedProfile, open: OpenStore = openBrowserStore): boolean {
  const text = serializeProfile(saved)
  return writeKept(LAST_PROFILE_KEY, text, open) && writeKept(profileKeyOf(saved.profile.printer), text, open)
}

/**
 * The profile for another printer, as it was last left there. What was measured on this one is kept
 * for it; when what is typed now is not valid, that is the last profile that was.
 */
export function changePrinter(saved: SavedProfile, printer: PrinterId, open: OpenStore = openBrowserStore): SavedProfile {
  const valid = checkProfile(saved.profile).length === 0 ? saved : read(LAST_PROFILE_KEY, open)
  if (valid) keepProfile(valid, open)
  return storedProfiles(open)[printer] ?? modelProfile(printer)
}
