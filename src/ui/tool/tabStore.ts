import { PRINTER_IDS, type PrinterId } from '../../core/printers'
import type { SavedProfile } from '../../core/profileFile'
import { openBrowserStore, readKept, type OpenStore } from './browserStore'
import type { Calibrations } from './calibrationBasis'
import { calibrationKeyOf, storedCalibrations } from './calibrationStorage'
import { LAST_PROFILE_KEY, profileKeyOf, storedProfiles } from './profileStorage'
import { sheetKeyOf, storedSheets } from './sheetStorage'
import type { Sheets } from './state'

/** What another tab wrote since this one last looked, for the printers it is about. */
export interface News {
  readonly profiles: Partial<Readonly<Record<PrinterId, SavedProfile>>>
  readonly sheets: Sheets
  readonly calibrations: Calibrations
}

/** The browser's store as one tab uses it. It remembers what it saw there, and so knows what is another tab's. */
export interface TabStore {
  /** Writing what is there already does nothing, so that two tabs do not go on answering each other. */
  readonly open: OpenStore
  /** Null when no other tab wrote anything. What it finds is news only once. */
  readonly readNews: () => News | null
  /** True for a profile that came from another tab. */
  readonly isFromElsewhere: (saved: SavedProfile) => boolean
}

const KEYS = PRINTER_IDS.flatMap((printer) => [profileKeyOf(printer), sheetKeyOf(printer), calibrationKeyOf(printer)])

export function createTabStore(browser: OpenStore = openBrowserStore): TabStore {
  const known = new Map([LAST_PROFILE_KEY, ...KEYS].map((key) => [key, readKept(key, browser)]))
  const received = new WeakSet<SavedProfile>()

  const setItem = (key: string, text: string): void => {
    if (known.get(key) === text) return
    browser().setItem(key, text)
    if (known.has(key)) known.set(key, text)
  }
  const readNews = (): News | null => {
    // Another printer chosen in another tab is no news here, but writing the same again would undo that choice.
    known.set(LAST_PROFILE_KEY, readKept(LAST_PROFILE_KEY, browser))
    const changed = KEYS.filter((key) => readKept(key, browser) !== known.get(key))
    if (changed.length === 0) return null
    for (const key of changed) known.set(key, readKept(key, browser))
    const only = <Kept,>(kept: Partial<Record<PrinterId, Kept>>, keyOf: (printer: PrinterId) => string): Partial<Record<PrinterId, Kept>> =>
      Object.fromEntries(Object.entries(kept).filter(([printer]) => changed.includes(keyOf(printer as PrinterId))))
    const profiles = only(storedProfiles(browser), profileKeyOf)
    for (const saved of Object.values(profiles)) received.add(saved)
    return { profiles, sheets: only(storedSheets(browser), sheetKeyOf), calibrations: only(storedCalibrations(browser), calibrationKeyOf) }
  }

  return {
    open: () => ({ getItem: (key) => browser().getItem(key), setItem, removeItem: (key) => browser().removeItem?.(key) }),
    readNews,
    isFromElsewhere: (saved) => received.has(saved),
  }
}
