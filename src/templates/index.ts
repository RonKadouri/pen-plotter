import type { SubPath } from '../core/types'
import { toPathData } from '../ribbon/paths'
import { makeRibbon } from '../ribbon/ribbon'
import { bigLoops, loops, moons, oneLine, shalom, testCard, waves, type Composition } from './compositions'

const TEMPLATE_IDS = ['loops', 'moons', 'oneLine', 'waves', 'bigLoops', 'shalom', 'testCard'] as const
export type TemplateId = (typeof TEMPLATE_IDS)[number]

export interface Template {
  readonly id: TemplateId
  readonly composition: Composition
  /** The bold parts are filled areas, so the tool turns hatching on. */
  readonly hasFill: boolean
}

const COMPOSITIONS: Readonly<Record<TemplateId, Composition>> = { loops, moons, oneLine, waves, bigLoops, shalom, testCard }

export const TEMPLATES: readonly Template[] = TEMPLATE_IDS.map((id) => ({
  id,
  composition: COMPOSITIONS[id],
  hasFill: COMPOSITIONS[id].nib > 0,
}))

/** `id` may come from the address, so it can be anything. */
export const findTemplate = (id: string | null): Template | undefined => TEMPLATES.find((template) => template.id === id)

const filled = (path: SubPath): string => `<path fill="#000" stroke="#000" d="${toPathData([path])}"/>`
const open = (path: SubPath): string => `<path fill="none" stroke="#000" d="${toPathData([path])}"/>`

/** An ordinary SVG file in millimetres. The tool reads it like any file a person brings. */
export function toSvg({ width, height, nib, lines }: Composition): string {
  const paths = lines.flatMap((line) => {
    if (nib === 0) return [open(line)]
    const { bands, hairs } = makeRibbon(line, nib)
    return [...bands.map(filled), ...hairs.map(open)]
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">${paths.join('')}</svg>`
}
