import type { FillRule, Point, SubPath } from '../../core/types'
import type { Setting } from './attributes'
import { isWhite } from './color'
import type { Ink } from './ink'
import { enclosesArea, extentOf } from './outline'
import { parseLength, toPixels } from './units'

/** What the pen draws of a shape, and the rule for the area inside it when that is to be hatched. */
export interface PenWork {
  readonly subPaths: readonly SubPath[]
  readonly fill: FillRule | null
  /** What is filled, in whatever colour. The same list as `subPaths` when the pen goes around it. */
  readonly areas: readonly SubPath[]
}

/**
 * Icon sets write a dot as a line of a hundredth of a unit with round ends, because some programs show
 * nothing for a line without any length. Up to this share of the stroke width a line looks like a dot.
 */
const DOT_SHARE = 0.05

const asDot = ({ start }: SubPath): SubPath => ({ start, segments: [], closed: false })

function strokeLines(outline: readonly SubPath[], { style, viewport }: Setting): readonly SubPath[] {
  // Without length and without ends that stick out there is nothing to see.
  if (style['stroke-linecap'] === 'butt') return outline.filter(({ segments }) => segments.length > 0)
  // A width in pixels of the screen cannot be compared with a length in the units of the drawing.
  const isScreenWidth = style['vector-effect'].includes('non-scaling-stroke')
  if (isScreenWidth) return outline
  const width = parseLength(style['stroke-width'])
  const longestDot = width ? DOT_SHARE * toPixels(width, viewport.width) : 0
  return outline.map((subPath) => (extentOf(subPath) <= longestDot ? asDot(subPath) : subPath))
}

/** The halves of an outline may miss each other by this share of their size, because decimals were cut off. */
const GAP_SHARE = 0.001

const endOf = ({ start, segments }: SubPath): Point => segments.at(-1)?.to ?? start

function areHalves(one: SubPath, other: SubPath): boolean {
  if (one.closed || other.closed) return false
  const gap = GAP_SHARE * extentOf(one)
  const meet = (a: Point, b: Point): boolean => Math.hypot(a.x - b.x, a.y - b.y) <= gap
  return meet(endOf(one), other.start) && meet(endOf(other), one.start)
}

/**
 * Figma can lift the pen halfway around an area and go on from the same place. Closed on their own, both halves
 * would get a line across the area that no browser shows. The closing lines of three parts or more are a real
 * edge, because browsers leave out what lies between them.
 */
function joinHalves(outline: readonly SubPath[]): readonly SubPath[] {
  const joined: SubPath[] = []
  for (const subPath of outline) {
    const last = joined.at(-1)
    if (last && areHalves(last, subPath)) {
      joined.splice(-1, 1, { start: last.start, segments: [...last.segments, ...subPath.segments], closed: true })
    } else joined.push(subPath)
  }
  return joined
}

/** A stroke is drawn as it is. A fill without a stroke is drawn as its edge, which always closes. */
export function penWorkOf(outline: readonly SubPath[], ink: Ink, setting: Setting): PenWork {
  const areas = ink.fill
    ? joinHalves(outline)
        .filter(enclosesArea)
        .map((subPath) => ({ ...subPath, closed: true }))
    : []
  const isHatched = ink.fill !== null && !isWhite(ink.fill) && areas.length > 0
  return {
    subPaths: ink.stroke ? strokeLines(outline, setting) : areas,
    fill: isHatched ? (setting.style['fill-rule'] as FillRule) : null,
    areas,
  }
}
