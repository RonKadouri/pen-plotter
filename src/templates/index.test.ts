import { describe, expect, test } from 'vitest'
import { CLIP_MARGIN } from '../core/printers'
import { DEFAULT_PROFILE } from '../core/profile'
import type { Bounds, Point, SubPath } from '../core/types'
import { makeRibbon } from '../ribbon/ribbon'
import { TEMPLATES, findTemplate, toSvg } from '.'
import type { Composition } from './compositions'
import { site } from '../i18n/site'

const pointsOf = ({ start, segments }: SubPath): readonly Point[] => [
  start,
  ...segments.flatMap((segment) => (segment.kind === 'cubic' ? [segment.c1, segment.c2, segment.to] : [segment.to])),
]

function inkBounds({ lines, nib }: Composition): Bounds {
  const paths = nib > 0 ? lines.flatMap((path) => Object.values(makeRibbon(path, nib)).flat()) : lines
  const points = paths.flatMap(pointsOf)
  const xs = points.map(({ x }) => x)
  const ys = points.map(({ y }) => y)
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
}

describe('the templates', () => {
  test.each(TEMPLATES.map((template) => [template.id, template] as const))('%s keeps its ink on its own sheet, clear of the edges', (_, { composition }) => {
    const { minX, minY, maxX, maxY } = inkBounds(composition)
    expect(minX).toBeGreaterThanOrEqual(3)
    expect(minY).toBeGreaterThanOrEqual(3)
    expect(maxX).toBeLessThanOrEqual(composition.width - 3)
    expect(maxY).toBeLessThanOrEqual(composition.height - 3)
  })

  test.each(TEMPLATES.map((template) => [template.id, template] as const))('%s fits where the pen can reach', (_, { composition }) => {
    const { bed, penOffset, leanDeg } = DEFAULT_PROFILE
    const reach = bed.y - penOffset.y - 2 * Math.tan((leanDeg * Math.PI) / 180)
    expect(composition.width).toBeLessThanOrEqual(bed.x)
    expect(composition.height).toBeLessThanOrEqual(reach)
    // The sheet lies in the middle of the bed, and may go under the clips. The ink may not.
    const { minX, maxX } = inkBounds(composition)
    const left = (bed.x - composition.width) / 2
    expect(minX + left).toBeGreaterThanOrEqual(CLIP_MARGIN)
    expect(maxX + left).toBeLessThanOrEqual(bed.x - CLIP_MARGIN)
  })

  test('have a name', () => {
    for (const { id } of TEMPLATES) {
      expect(site.templateNames[id]).toBeTruthy()
    }
  })
})

describe('findTemplate', () => {
  test('finds a template by its id', () => {
    expect(findTemplate('moons')?.id).toBe('moons')
  })

  test.each([null, '', 'nothing', 'constructor', '__proto__'])('finds nothing for %j', (id) => {
    expect(findTemplate(id)).toBeUndefined()
  })
})

describe('toSvg', () => {
  test('states the sheet in millimetres', () => {
    const template = findTemplate('loops')
    expect(template && toSvg(template.composition)).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="105mm" height="148mm" viewBox="0 0 105 148">/)
  })

  test('fills the bold parts and leaves the hairlines open', () => {
    const template = findTemplate('loops')
    const svg = template ? toSvg(template.composition) : ''
    expect(svg.match(/<path fill="#000"/g)?.length).toBeGreaterThan(0)
    expect(svg.match(/<path fill="none"/g)?.length).toBeGreaterThan(0)
  })

  test('draws single pen lines when there is no nib', () => {
    const template = findTemplate('testCard')
    const svg = template ? toSvg(template.composition) : ''
    expect(svg).not.toContain('fill="#000"')
    expect(svg).toContain('fill="none"')
  })
})
