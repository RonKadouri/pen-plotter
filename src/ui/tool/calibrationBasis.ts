import type { PrinterId } from '../../core/printers'
import type { Paper, Profile } from '../../core/types'

/** What was read from the paper and typed in. A field nobody touched is left out. */
export interface Measured {
  readonly dotX?: number
  readonly dotY?: number
}

/** The sheet and the pen a calibration file was made with. What is measured on it says something about these only. */
export interface CalibrationBasis {
  readonly paper: Paper
  readonly profile: Profile
}

/** The calibration file that counts for a printer, with the measurements that were applied from it. */
export interface Calibration extends CalibrationBasis {
  readonly measured: Measured
}

export type Calibrations = Partial<Readonly<Record<PrinterId, Calibration>>>

/** Equal for files that put the same ink in the same place. Speeds change nothing about that. */
export const inkOf = ({ paper: { width, height, originX, originY }, profile }: CalibrationBasis): string => {
  const { printer, bed, penOffset, contactZ, leanDeg } = profile
  return JSON.stringify([printer, bed.x, bed.y, penOffset.x, penOffset.y, contactZ, leanDeg, width, height, originX, originY])
}

const withRecord = (all: Calibrations, record: Calibration): Calibrations => ({ ...all, [record.profile.printer]: record })

/** A new calibration file starts a new measurement. The same file again does not. */
export function afterSaving(all: Calibrations, { paper, profile }: CalibrationBasis): Calibrations {
  const last = all[profile.printer]
  return last && inkOf(last) === inkOf({ paper, profile }) ? all : withRecord(all, { paper, profile, measured: {} })
}

/** Applying a measurement holds on to the file it was made on, so that applying it again changes nothing. */
export const afterMeasuring = (all: Calibrations, { paper, profile }: CalibrationBasis, measured: Measured): Calibrations => withRecord(all, { paper, profile, measured })
