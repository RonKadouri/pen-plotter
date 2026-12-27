import type { Heights } from '../core/heights'
import { formatNumber, roundToHundredth } from './numbers'

/** How far a dry run stays above the real file when nothing asks for more, mm. */
const LEAST_LIFT = 10

/**
 * Whole mm, enough to draw no lower than the travel height. Lower than that the pen would only
 * be halfway up, and the safety check refuses to let it move sideways there.
 */
export const dryRunLift = ({ travelZ, drawZ }: Pick<Heights, 'travelZ' | 'drawZ'>): number => Math.max(LEAST_LIFT, Math.ceil(roundToHundredth(travelZ - drawZ)))

/** G0 or G1, also spelled "G00", "g1" or "G 1", but not G10. A missed line would not be lifted. */
const MOTION = /^\s*G\s*0*[01](?!\d)/i

/** The letter Z, any space, and every character after it that could belong to a number. */
const HEIGHT = /(Z\s*)([-+.\d]+)/gi

/** The digits before the dot, or the spot in front of a dot that has none. */
const WHOLE_PART = /\d+|(?=\.)/

/** Raises the moves of a finished file, templates included. Comments and everything but Z stay as they are. */
export function raiseHeights(gcode: string, lift: number): string {
  return gcode
    .split('\n')
    .map((line) => raiseLine(line, lift))
    .join('\n')
}

function raiseLine(line: string, lift: number): string {
  const command = line.split(';', 1)[0]
  if (!MOTION.test(command)) return line
  const raised = command.replace(HEIGHT, (_match, letter: string, z: string) => letter + raise(z, lift))
  return raised + line.slice(command.length)
}

/**
 * Keeps an odd spelling odd, so the safety check can judge it: "+30." becomes "+40.", and
 * "1.2.3", which is no number, stays as it is.
 */
function raise(z: string, lift: number): string {
  const value = Number(z)
  if (Number.isNaN(value)) return z
  if (z.startsWith('-')) return formatNumber(value + lift)
  return z.replace(WHOLE_PART, (whole) => String(Number(whole) + lift))
}
