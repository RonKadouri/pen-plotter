import { z } from 'zod'
import { PRINTER_IDS, PRINTERS, type PrinterId } from '../../core/printers'
import type { Paper } from '../../core/types'
import { openBrowserStore, parseKept, readKept, writeKept, type OpenStore } from './browserStore'
import { SHEET_LIMITS } from './sheets'
import type { Sheets } from './state'

export const sheetKeyOf = (printer: PrinterId): string => `pen-plotter.sheet.${printer}`

/** The finest step the page works in. Adding 0 turns -0 into 0. */
const toHundredth = (value: number): number => Math.round(value * 100) / 100 + 0

const side = z.number().min(SHEET_LIMITS.min).max(SHEET_LIMITS.max).transform(toHundredth)
const start = z.number().transform(toHundredth)

/** A sheet as the panel lets it be: within its sizes, and touching the bed of that printer. */
export const paperSchema = (printer: PrinterId): z.ZodType<Paper> => {
  const { bed } = PRINTERS[printer]
  return z
    .object({ width: side, height: side, originX: start, originY: start })
    .refine(({ width, originX }) => originX >= -width && originX <= bed.x)
    .refine(({ height, originY }) => originY >= -height && originY <= bed.y)
}

function read(printer: PrinterId, open: OpenStore): Paper | null {
  const result = paperSchema(printer).safeParse(parseKept(readKept(sheetKeyOf(printer), open)))
  return result.success ? result.data : null
}

/** Where the sheet was left on every printer. One that is missing or damaged is laid out as on a first visit. */
export const storedSheets = (open: OpenStore = openBrowserStore): Sheets =>
  Object.fromEntries(PRINTER_IDS.flatMap((printer) => {
    const paper = read(printer, open)
    return paper ? [[printer, paper]] : []
  }))

/** Always in the same order, so that the same sheet is the same text. */
export const keepSheet = (printer: PrinterId, { width, height, originX, originY }: Paper, open: OpenStore = openBrowserStore): boolean =>
  writeKept(sheetKeyOf(printer), JSON.stringify({ width, height, originX, originY }), open)
