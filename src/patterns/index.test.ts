// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { PRINTER_IDS } from '../core/printers'
import { defaultProfile } from '../core/profile'
import { site } from '../i18n/site'
import { processJob } from '../pipeline'
import { findTemplate, TEMPLATES } from '../templates'
import { openedPattern, openedTemplate } from '../ui/tool/opening'
import { firstState, toolReducer, type ToolAction } from '../ui/tool/state'
import { findPattern, PATTERN_IDS, type PatternId } from '.'

const read = (id: PatternId): string => readFileSync(`src/patterns/${id}.svg`, 'utf8')

const DRAWINGS: readonly (readonly [string, () => ToolAction])[] = [
  ...PATTERN_IDS.map((id) => [id, () => openedPattern(id, read(id))] as const),
  ...TEMPLATES.map(({ id }) => [id, () => openedTemplate(id)] as const),
]

describe.each(PRINTER_IDS)('on the %s', (printer) => {
  const profile = defaultProfile(printer)

  test.each(DRAWINGS)('%s becomes a whole file on its own sheet, clear of the clips, that passes all the checks', (_, open) => {
    const { drawing, paper, placement, trace } = toolReducer(firstState({ measuredAt: null, profile }), open())
    if (!drawing) throw new Error('The drawing did not load')
    expect(drawing.warnings).toEqual([])

    const { violations, clipped, toolpath } = processJob({ source: drawing.source, trace, placement, paper, profile, hatch: null, dryRun: false, date: '' })
    expect(violations).toEqual([])
    expect(clipped).toBe(0)
    expect(toolpath.stats.strokes).toBeGreaterThan(0)
  })
})

describe('every pattern', () => {
  test('has a name, and an address no template has', () => {
    for (const id of PATTERN_IDS) {
      expect(site.templateNames[id]).toBeTruthy()
      expect(findTemplate(id)).toBeUndefined()
    }
  })

  test('is only lines: no scripts, pictures or addresses', () => {
    for (const id of PATTERN_IDS) expect(read(id), id).not.toMatch(/<(?!\/?(svg|g|path)\b)|href|url\(/)
  })
})

describe('findPattern', () => {
  test('finds a pattern by its id', () => {
    expect(findPattern('cubes')?.url).toBeTruthy()
  })

  test.each([null, '', 'nothing', 'constructor', '__proto__'])('finds nothing for %j', (id) => {
    expect(findPattern(id)).toBeNull()
  })
})
