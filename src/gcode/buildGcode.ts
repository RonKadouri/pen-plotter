import { heightsOf } from '../core/heights'
import type { Job, Paper, Profile } from '../core/types'
import { dryRunLift, raiseHeights } from './dryRun'
import { type FileInfo, headerLines, heightFacts } from './header'
import { formatNumber, formatSpeed } from './numbers'
import { strokeLines } from './strokeLines'

/** Windows and old Mac line ends. The safety check breaks lines at both, so the printer must too. */
const LINE_END = /\r\n?/g

/** How far from its end the bed stops when it comes forward, mm. */
const BED_MARGIN = 10

/**
 * Only these few places are filled in. Anything else that is wrong with a template stays
 * wrong, so the safety check can refuse the file.
 */
const fillStart = (template: string, travelZ: number): string =>
  template.replace(LINE_END, '\n').replaceAll('{travelZ}', formatNumber(travelZ))

const fillEnd = (template: string, travelZ: number, profile: Profile): string =>
  fillStart(template, travelZ)
    .replaceAll('{endY}', formatNumber(profile.bed.y - BED_MARGIN))
    .replaceAll('{travelF}', formatSpeed(profile.travelSpeed))

interface Drawn {
  /** The commands for all the strokes. */
  readonly body: readonly string[]
  readonly heightFacts: readonly string[]
  readonly travelZ: number
  /** The lowest height it draws at. */
  readonly drawZ: number
}

/** The finished file: comments, the opening, one block per stroke, the ending. */
export function assemble(drawn: Drawn, paper: Paper, profile: Profile, info: FileInfo): string {
  const { travelZ } = drawn
  const lift = info.dryRun ? dryRunLift(drawn) : 0
  const lines = [
    ...headerLines(info, paper, profile, { heightFacts: drawn.heightFacts, lift }),
    fillStart(profile.startTemplate, travelZ),
    ...drawn.body,
    fillEnd(profile.endTemplate, travelZ, profile),
  ]
  const text = `${lines.join('\n')}\n`
  return info.dryRun ? raiseHeights(text, lift) : text
}

export function buildGcode({ paper, strokes, profile }: Job, info: FileInfo): string {
  const { drawZ, travelZ } = heightsOf(profile)
  const body = strokes.flatMap((stroke) => strokeLines(stroke, paper, profile))
  return assemble({ body, heightFacts: heightFacts(profile), travelZ, drawZ }, paper, profile, info)
}
