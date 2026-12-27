import { heightsOf } from '../core/heights'
import { PRINTERS } from '../core/printers'
import type { Paper, Profile } from '../core/types'
import { formatNumber as num } from './numbers'

export interface FileInfo {
  /** The drawing's name as the user has it. Untrusted. */
  readonly name: string
  readonly date: string
  /** Motion only, without homing and the pause. */
  readonly seconds: number
  /** Writes every height at least 10 mm higher, to watch the file run above the paper first. */
  readonly dryRun: boolean
}

const MAX_TEXT_LENGTH = 80

/** Control and invisible characters, and every kind of space and line break. */
const NOT_PRINTABLE = /[\p{C}\s]+/gu

/** Seconds. */
const MINUTE = 60
const HOUR = 60 * MINUTE

/** Text from outside, kept to one line so it can never leave its comment and become a command. */
function oneLine(text: string): string {
  const characters = Array.from(text.replace(NOT_PRINTABLE, ' ').trim())
  return characters.slice(0, MAX_TEXT_LENGTH).join('')
}

/** 3725 becomes "1:02:05". */
function clock(seconds: number): string {
  const whole = Math.round(seconds)
  const twoDigits = (value: number): string => String(value).padStart(2, '0')
  const minutes = Math.floor((whole % HOUR) / MINUTE)
  return `${num(Math.floor(whole / HOUR))}:${twoDigits(minutes)}:${twoDigits(whole % MINUTE)}`
}

/** The heights of an ordinary file. */
export function heightFacts({ contactZ }: Profile): readonly string[] {
  const { drawZ, travelZ, minZ } = heightsOf({ contactZ })
  return [`Contact height: ${num(contactZ)} mm`, `Draw height: ${num(drawZ)} mm`, `Travel height: ${num(travelZ)} mm`, `Lowest height allowed: ${num(minZ)} mm`]
}

interface HeightNotes {
  readonly heightFacts: readonly string[]
  /** How far a dry run raises everything, mm. */
  readonly lift: number
}

/** How the file was made, one comment per line. */
export function headerLines(info: FileInfo, paper: Paper, profile: Profile, heights: HeightNotes): readonly string[] {
  const { bed, penOffset } = profile
  const facts = [
    `Pen drawing for the ${PRINTERS[profile.printer].name}`,
    `Drawing: ${oneLine(info.name)}`,
    `Date: ${oneLine(info.date)}`,
    `Estimated time: ${clock(info.seconds)} (h:mm:ss, without homing and the pause)`,
    `Bed: ${num(bed.x)} x ${num(bed.y)} mm`,
    `Pen offset: ${num(penOffset.x)} mm to the right, ${num(penOffset.y)} mm in front of the nozzle`,
    ...heights.heightFacts,
    `Pen lean: ${num(profile.leanDeg)} degrees`,
    `Line width: ${num(profile.lineWidth)} mm`,
    `Draw speed: ${num(profile.drawSpeed)} mm/s`,
    `Travel speed: ${num(profile.travelSpeed)} mm/s`,
    `Paper: ${num(paper.width)} x ${num(paper.height)} mm`,
    `Paper corner on the bed: X${num(paper.originX)} Y${num(paper.originY)}`,
    ...(info.dryRun ? [`DRY RUN: every height below is ${heights.lift} mm above the real file`] : []),
  ]
  return facts.map((fact) => `; ${fact}`)
}
