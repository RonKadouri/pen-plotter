import type { FillRule, Shape, SubPath } from '../../core/types'
import { isWhite } from './color'
import type { Ink } from './ink'
import { isPaperWhite } from './ink'
import type { Layer } from './layers'
import { createLayers } from './layers'
import type { Warn } from './warnings'

/** An element with the paint it has in the file, which a single pen cannot show. */
export interface Painted {
  readonly name: string
  readonly shape: Shape
  readonly ink: Ink
  readonly areas: readonly SubPath[]
  readonly rule: FillRule
  /** Half the width of its stroke, in millimetres. */
  readonly reach: number
  /** Whether something lies below that is not drawn here and may be dark, such as a photo. */
  readonly isOverUnknown: boolean
}

const toLayer = ({ shape, ink, areas, rule, reach }: Painted): Layer => ({
  fill: ink.fill && { areas, rule, isDark: !isWhite(ink.fill), isCover: (shape.cover ?? shape.fill) !== null },
  stroke: ink.stroke && { lines: shape.subPaths, isDark: !isWhite(ink.stroke), reach },
})

const isDrawn = ({ shape }: Painted): boolean => shape.subPaths.length > 0

/**
 * Leaves out what is white on white paper. White on top of something dark keeps its outline, because that is where
 * the dark ends. So does everything in a drawing that is white all over, such as a logo for a dark page.
 */
export function withoutInvisible(painted: readonly Painted[], warn: Warn): readonly Painted[] {
  const isPlain = painted.every(({ ink }) => !isPaperWhite(ink) && !(ink.stroke && isWhite(ink.stroke)))
  if (isPlain) return painted
  const layers = createLayers(painted.map(toLayer))
  const shows = (one: Painted, place: number): boolean =>
    !isPaperWhite(one.ink) || (one.isOverUnknown && isDrawn(one)) || layers.isOverInk(place)
  const isShown = painted.map(shows)
  if (!painted.some((one, place) => isShown[place] && isDrawn(one))) return painted.filter(isDrawn)

  painted.forEach((one, place) => {
    if (!isShown[place] && isDrawn(one)) warn('white-area', one.name)
    // The stroke around a white area is only its edge.
    const isWhiteLine = one.ink.stroke !== null && isWhite(one.ink.stroke) && !isPaperWhite(one.ink)
    if (isWhiteLine && layers.crossesInk(place)) warn('white-line', one.name)
  })
  return painted.filter((_, place) => isShown[place])
}
