import type { Bounds, Placement } from '../../core/types'
import type { InkBox } from '../../geometry/hull'
import { fitScale, placedBounds } from '../../geometry/placement'
import type { SheetSize } from './sheets'

/** Room left on every side of a drawing that is fitted to the sheet, mm. */
const MARGIN = 5
/** A drawing this much over is only rounding, mm. */
const SLACK = 0.01

const inset = ({ minX, minY, maxX, maxY }: Bounds, by: number): Bounds => ({ minX: minX + by, minY: minY + by, maxX: maxX - by, maxY: maxY - by })

const middleOf = ({ minX, minY, maxX, maxY }: Bounds): Pick<Placement, 'centerX' | 'centerY'> => ({ centerX: (minX + maxX) / 2, centerY: (minY + maxY) / 2 })

/** With the middle of the ink in the middle of the area. A turned drawing is not always turned about that middle. */
export function centred(placement: Placement, area: Bounds, box: InkBox): Placement {
  const [now, wanted] = [middleOf(placedBounds(box, { ...placement, centerX: 0, centerY: 0 })), middleOf(area)]
  return { ...placement, centerX: wanted.centerX - now.centerX, centerY: wanted.centerY - now.centerY }
}

/** As large as the area allows, with a margin, in the middle. */
export function fitted(box: InkBox, area: Bounds, rotationDeg: number): Placement {
  const room = inset(area, Math.min(MARGIN, (area.maxX - area.minX) / 4, (area.maxY - area.minY) / 4))
  return centred({ scale: fitScale(box, room, rotationDeg), rotationDeg, centerX: 0, centerY: 0 }, area, box)
}

export interface StartingPlace {
  readonly placement: Placement
  /** The drawing's own size did not fit, so the person should be told it changed. */
  readonly isShrunk: boolean
}

/** A new drawing keeps the size in its file, unless that is more than the pen can reach. */
export function startingPlace(box: InkBox, area: Bounds): StartingPlace {
  const isShrunk = fitScale(box, inset(area, -SLACK), 0) < 1
  const placement = isShrunk ? fitted(box, area, 0) : { scale: 1, rotationDeg: 0, ...middleOf(area) }
  return { placement, isShrunk }
}

const FULL_TURN = 360

/** Turned further by `degrees`, and kept between -180 and 180. */
export function turned(placement: Placement, degrees: number): Placement {
  const turn = (((placement.rotationDeg + degrees) % FULL_TURN) + FULL_TURN) % FULL_TURN
  return { ...placement, rotationDeg: turn > FULL_TURN / 2 ? turn - FULL_TURN : turn }
}

/** Whether all of the drawing lies inside the area, so nothing would be cut. */
export function liesIn(box: InkBox, placement: Placement, area: Bounds): boolean {
  const [ink, room] = [placedBounds(box, placement), inset(area, -SLACK)]
  return ink.minX >= room.minX && ink.minY >= room.minY && ink.maxX <= room.maxX && ink.maxY <= room.maxY
}

/** The size on the paper, of the upright box around the turned drawing. The other side follows. */
export type WantedSize = { readonly width: number } | { readonly height: number }

/** At another size, with the middle of the ink where it was. */
export function resized(placement: Placement, box: InkBox, wanted: WantedSize): Placement {
  const { minX, minY, maxX, maxY } = placedBounds(box, { ...placement, scale: 1 })
  const scale = 'width' in wanted ? wanted.width / (maxX - minX) : wanted.height / (maxY - minY)
  return Number.isFinite(scale) && scale > 0 ? centred({ ...placement, scale }, placedBounds(box, placement), box) : placement
}

/** Where a drawing lies when its page and the sheet are the same: a template on its own paper. */
export const asDrawn = ({ minX, minY, maxX, maxY }: Bounds, { height }: SheetSize): Placement => ({
  scale: 1,
  rotationDeg: 0,
  centerX: (minX + maxX) / 2,
  centerY: height - (minY + maxY) / 2,
})
