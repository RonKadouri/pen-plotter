import { describe, expect, test } from 'vitest'
import { DEFAULT_PROFILE } from '../core/profile'
import type { Bounds, Paper, Placement, Point, Shape, Stroke, SubPath } from '../core/types'
import * as geometry from './index'
import {
  clipStrokes,
  drawingArea,
  hatchShapes,
  joinStrokes,
  placeShapes,
  removeRepeats,
  shapesBounds,
  simplifyStrokes,
  tidyStrokes,
} from './index'
import { createDice, distanceToInk, line, samples, timed, wander } from './testkit'
import type { Dice } from './testkit'

const PAPER: Paper = { width: 100, height: 80, originX: 20, originY: 30 }
/** Snapped onto the edge, taken for a repeat, simplified: what the steps may move a line by, all together. */
const MOST_MOVED = 0.005 * Math.SQRT2 + 0.05 + 0.05
const SHORTEST_LINE = 0.2

test('exports what the contract lists, and nothing else', () => {
  expect(Object.keys(geometry).sort()).toEqual([
    'CURVE_TOLERANCE',
    'clipStrokes',
    'createPlacement',
    'drawingArea',
    'dropSpecks',
    'fitScale',
    'hatchShapes',
    'joinStrokes',
    'placeShapes',
    'placedBounds',
    'removeRepeats',
    'shapesBounds',
    'simplifyStrokes',
    'tidyStrokes',
  ])
})

describe('all steps in a row', () => {
  test('keep the ink where it was drawn, inside the area, and lose none of it', () => {
    const dice = createDice(60)
    for (let round = 0; round < 10; round++) {
      const { placed, area, final } = runAll(dice)
      const points = final.flatMap((stroke) => stroke.points)
      const isInside = ({ x, y }: Point, margin = 0): boolean =>
        x >= area.minX + margin && x <= area.maxX - margin && y >= area.minY + margin && y <= area.maxY - margin
      expect(points.every((p) => isInside(p)), `round ${round}: inside`).toBe(true)

      const isNear = (p: Point, strokes: readonly Stroke[], reach: number): boolean =>
        strokes.some((stroke) => distanceToInk(p, stroke) <= reach)
      // A stub shorter than a speck may be cut off at the very edge, and only there.
      const lost = placed
        .flatMap((stroke) => samples(stroke, 1))
        .filter((p) => isInside(p, SHORTEST_LINE) && !isNear(p, final, MOST_MOVED))
      expect(lost, `round ${round}: lost`).toEqual([])
      // A bridged gap is at most 0.1 long, so its middle is 0.05 from the ink on either side.
      const invented = final
        .flatMap((stroke) => samples(stroke, 1))
        .filter((p) => !isNear(p, placed, MOST_MOVED + 0.05))
      expect(invented, `round ${round}: invented`).toEqual([])
    }
  })

  test('hand over tidy strokes: no empty ones, no repeated points, loops of three points or more', () => {
    const dice = createDice(61)
    for (let round = 0; round < 40; round++) {
      for (const { points, closed, pen } of runAll(dice).final) {
        expect(pen).toBe(0)
        expect(points.length).toBeGreaterThanOrEqual(closed ? 3 : 1)
        const next = closed ? [...points.slice(1), points[0]] : points.slice(1)
        next.forEach((p, i) => expect(Math.hypot(p.x - points[i].x, p.y - points[i].y)).toBeGreaterThan(0))
      }
    }
  })

  test('give the same result every time', () => {
    expect(runAll(createDice(62)).final).toEqual(runAll(createDice(62)).final)
  })

  test('process 5,000 lines in a fraction of the time the spec allows', () => {
    const dice = createDice(63)
    const strokes = Array.from({ length: 5000 }, (): Stroke => ({ points: wander(dice, 20, 1), closed: false, pen: 0 }))
    const area = drawingArea(DEFAULT_PROFILE, { width: 180, height: 180, originX: 0, originY: 0 })
    if (area === null) throw new Error('the default bed can be reached')
    const { result, ms } = timed(() => tidy(clipStrokes(strokes, area).strokes))
    expect(ms).toBeLessThan(1500)
    expect(result.length).toBeGreaterThan(1000)
  })

  test('join the halves of a line that an importer cut in two, and drop the point between them', () => {
    const halves = [line([10, 10], [40, 10]), line([70, 10], [40, 10]), line([10, 10], [40, 10])]
    const { strokes, duplicates } = removeRepeats(halves)
    expect(duplicates).toBe(1)
    expect(simplifyStrokes(joinStrokes(strokes))).toEqual([line([10, 10], [70, 10])])
  })
})

/** The steps after clipping, in the order of the pipeline. */
const tidy = (strokes: readonly Stroke[]): readonly Stroke[] =>
  simplifyStrokes(tidyStrokes(strokes).strokes)

interface Run {
  /** Everything there is to draw, before any of it is cut, joined or simplified. */
  readonly placed: readonly Stroke[]
  readonly area: Bounds
  readonly final: readonly Stroke[]
}

function runAll(dice: Dice): Run {
  const shapes = Array.from({ length: 6 }, () => randomShape(dice))
  const box = shapesBounds(shapes)
  const area = drawingArea(DEFAULT_PROFILE, PAPER)
  if (box === null || area === null) throw new Error('the test drawing must have a size and a place')
  const placement: Placement = {
    scale: dice.pick([0.5, 1, 1.6]),
    rotationDeg: dice.number(-180, 180),
    centerX: dice.number(20, 80),
    centerY: dice.number(20, 60),
  }
  const shapesOnPaper = placeShapes(shapes, box, placement)
  const hatch = hatchShapes(shapesOnPaper, { angleDeg: dice.number(0, 180), spacing: 2 })
  const placed = [...shapesOnPaper.flatMap(({ strokes }) => strokes), ...hatch]
  return { placed, area, final: tidy(clipStrokes(placed, area).strokes) }
}

function randomShape(dice: Dice): Shape {
  const subPath = (): SubPath => {
    const start = dice.point(0, 80)
    const near = (): Point => ({ x: start.x + dice.number(-25, 25), y: start.y + dice.number(-25, 25) })
    return {
      start,
      segments: Array.from({ length: dice.integer(1, 4) }, () =>
        dice.integer(0, 1) === 0 ? { kind: 'line', to: near() } : { kind: 'cubic', c1: near(), c2: near(), to: near() },
      ),
      closed: dice.integer(0, 1) === 0,
    }
  }
  return {
    subPaths: Array.from({ length: dice.integer(1, 3) }, subPath),
    fill: dice.pick([null, 'nonzero', 'evenodd']),
  }
}
