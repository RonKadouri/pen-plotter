import { useEffect, useRef } from 'react'
import { PRINTER_IDS } from '../../core/printers'
import { keepCalibration } from './calibrationStorage'
import { keepSheet } from './sheetStorage'
import type { ToolState } from './state'
import type { TabStore } from './tabStore'

/**
 * Keeps where the sheet lies, and which calibration file is being measured, for the next visit.
 * A new profile counts as a change to the sheet: a sheet that was never kept is laid out from the
 * profile, so without this it would move once the pen is measured. Another tab's profile is no such change: that
 * tab kept its own sheet.
 */
export function useKeptSetup({ paper, saved, sheets, calibrations }: Pick<ToolState, 'paper' | 'saved' | 'sheets' | 'calibrations'>, { open, isFromElsewhere }: TabStore): void {
  const last = useRef({ paper, saved, sheets, calibrations })

  useEffect(() => {
    const before = last.current
    last.current = { paper, saved, sheets, calibrations }
    for (const printer of PRINTER_IDS) {
      const [sheet, record] = [sheets[printer], calibrations[printer]]
      if (sheet && sheet !== before.sheets[printer]) keepSheet(printer, sheet, open)
      if (record && record !== before.calibrations[printer]) keepCalibration(record, open)
    }
    // Last, because the chosen printer's sheet is this one, whatever it was when another was chosen.
    const isOwnProfile = before.saved !== saved && !isFromElsewhere(saved)
    if (before.paper !== paper || isOwnProfile) keepSheet(saved.profile.printer, paper, open)
  }, [paper, saved, sheets, calibrations, open, isFromElsewhere])
}
