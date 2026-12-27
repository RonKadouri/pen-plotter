import type { ReactNode } from 'react'
import { toPathData } from '../../ribbon/paths'
import { makeRibbon } from '../../ribbon/ribbon'
import { TEMPLATES, type TemplateId } from '../../templates'
import type { Composition } from '../../templates/compositions'
import styles from './TemplateDrawing.module.css'

interface TemplateDrawingProps {
  readonly id: TemplateId
  readonly className?: string | undefined
}

interface DrawnLine {
  readonly bands: string
  readonly hairs: string
}

/** Each line on its own, so that one ribbon darkens the ones under it. */
const draw = ({ lines, nib }: Composition): readonly DrawnLine[] => {
  if (nib === 0) return [{ bands: '', hairs: toPathData(lines) }]
  return lines.map((line) => {
    const { bands, hairs } = makeRibbon(line, nib)
    return { bands: toPathData(bands), hairs: toPathData(hairs) }
  })
}

const DRAWN = new Map(TEMPLATES.map(({ id, composition }) => [id, { composition, lines: draw(composition) }]))

/** A template as it will look on its sheet. Decorative: whatever wraps it says its name. */
export function TemplateDrawing({ id, className }: TemplateDrawingProps): ReactNode {
  const drawn = DRAWN.get(id)
  if (!drawn) return null
  const { composition, lines } = drawn
  return (
    <svg className={className} viewBox={`0 0 ${composition.width} ${composition.height}`} aria-hidden="true">
      {lines.map(({ bands, hairs }) => (
        <g key={bands || hairs}>
          {bands && <path className="ribbon" d={bands} />}
          <path className={bands ? 'hairline' : styles.penLine} d={hairs} />
        </g>
      ))}
    </svg>
  )
}
