import { PRINTERS, type PrinterId } from '../../../core/printers'
import { toFileName } from '../../../gcode'

const EXTENSION = '.gcode'
const DRY = '-dry'
/** The longest name, with its ending. */
const LONGEST_NAME = 40

/**
 * The name of the saved file. A dry run is marked, and so is a file for a printer other than the
 * kit's own, so they are never mixed up on the card.
 */
export function fileNameFor(typed: string, isDry: boolean, printer: PrinterId): string {
  const name = toFileName(typed)
  const marks = `${PRINTERS[printer].isDesignedFor ? '' : `-${printer}`}${isDry ? DRY : ''}`
  if (!marks) return name
  const longestStem = LONGEST_NAME - EXTENSION.length - marks.length
  return toFileName(name.slice(0, -EXTENSION.length).slice(0, longestStem) + marks)
}
