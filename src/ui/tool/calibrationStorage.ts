import { z } from 'zod'
import { PRINTER_IDS, type PrinterId } from '../../core/printers'
import { parseProfile, serializeProfile } from '../../core/profileFile'
import { forgetKept, openBrowserStore, parseKept, readKept, writeKept, type OpenStore } from './browserStore'
import type { Calibration, Calibrations } from './calibrationBasis'
import { paperSchema } from './sheetStorage'
import { SHEET_LIMITS } from './sheets'

export const calibrationKeyOf = (printer: PrinterId): string => `pen-plotter.calibration.${printer}`

const onSheet = z.number().min(0).max(SHEET_LIMITS.max)
/**
 * Records from before the clips and the fixed heights have no version. Their files could draw at other heights, and
 * put the dot elsewhere on a sheet near the edge of the bed, so nothing is worked out from them.
 */
const RECORD_VERSION = 2

const recordSchema = (printer: PrinterId) =>
  z.object({
    version: z.literal(RECORD_VERSION),
    paper: paperSchema(printer),
    /** As a profile file, so it is checked and brought up to date like one. */
    profile: z.string(),
    measured: z.object({
      dotX: onSheet.exactOptional(),
      dotY: onSheet.exactOptional(),
    }),
  })

function read(printer: PrinterId, open: OpenStore): Calibration | null {
  const result = recordSchema(printer).safeParse(parseKept(readKept(calibrationKeyOf(printer), open)))
  if (!result.success) return null
  const { paper, measured } = result.data
  const pen = parseProfile(result.data.profile)
  return pen.ok && pen.saved.profile.printer === printer ? { paper, measured, profile: pen.saved.profile } : null
}

/** The calibration file that counts for every printer. A damaged one is as good as none: a wrong one would bend the profile. */
export const storedCalibrations = (open: OpenStore = openBrowserStore): Calibrations =>
  Object.fromEntries(PRINTER_IDS.flatMap((printer) => {
    const record = read(printer, open)
    return record ? [[printer, record]] : []
  }))

/** An older record must not stay behind when this one is refused: what is measured next would count from the wrong file. */
export function keepCalibration({ paper, profile, measured }: Calibration, open: OpenStore = openBrowserStore): boolean {
  const text = JSON.stringify({ version: RECORD_VERSION, paper, profile: serializeProfile({ measuredAt: null, profile }), measured })
  const key = calibrationKeyOf(profile.printer)
  const isKept = writeKept(key, text, open)
  if (!isKept) forgetKept(key, open)
  return isKept
}
