import { useId, type ReactNode } from 'react'
import { site } from '../../../i18n/site'
import { toolText } from '../../../i18n/tool'
import { PATTERNS } from '../../../patterns'
import { TEMPLATES } from '../../../templates'
import { TemplateDrawing } from '../../shared/TemplateDrawing'
import type { LoadedDrawing } from '../state'
import type { Opening } from '../useOpening'
import shared from './groups.module.css'
import styles from './ReadySheets.module.css'

interface ReadySheetsProps {
  /** The one that is open now, if it is one of these. */
  readonly shown: LoadedDrawing['template']
  readonly opening: Pick<Opening, 'openPattern' | 'openTemplate'>
}

interface SheetProps {
  readonly name: string
  readonly isOpen: boolean
  readonly onOpen: () => void
  readonly children: ReactNode
}

/** A small picture of a drawing that comes with the site. */
function Sheet({ name, isOpen, onOpen, children }: SheetProps): ReactNode {
  return (
    <li>
      <button type="button" className={styles.sheet} aria-label={name} title={name} aria-pressed={isOpen} onClick={onOpen}>
        {children}
      </button>
    </li>
  )
}

/** The patterns and templates that come with the site, to open with one press. */
export function ReadySheets({ shown, opening }: ReadySheetsProps): ReactNode {
  const text = toolText.file
  const ids = { patterns: useId(), templates: useId() }
  return (
    <div className={styles.ready}>
      <h3 id={ids.patterns} className={shared.heading}>
        {text.patterns}
      </h3>
      <ul className={styles.sheets} aria-labelledby={ids.patterns}>
        {PATTERNS.map(({ id, url }) => (
          <Sheet key={id} name={site.templateNames[id]} isOpen={shown === id} onOpen={() => opening.openPattern(id)}>
            <img className={styles.drawing} src={url} alt="" loading="lazy" decoding="async" />
          </Sheet>
        ))}
      </ul>
      <h3 id={ids.templates} className={shared.heading}>
        {text.templates}
      </h3>
      <ul className={styles.sheets} aria-labelledby={ids.templates}>
        {TEMPLATES.map(({ id }) => (
          <Sheet key={id} name={site.templateNames[id]} isOpen={shown === id} onOpen={() => opening.openTemplate(id)}>
            <TemplateDrawing id={id} className={styles.drawing} />
          </Sheet>
        ))}
      </ul>
    </div>
  )
}
