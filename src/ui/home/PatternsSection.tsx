import type { ReactNode } from 'react'
import { site } from '../../i18n/site'
import { PATTERNS } from '../../patterns'
import { toolHref } from '../../router'
import { Arrow } from '../shared/Arrow'
import actions from '../shared/actions.module.css'
import styles from './PatternsSection.module.css'
import { Section } from './Section'

/** The patterns that come with the site. Each one opens in the tool as a drawing. */
export function PatternsSection(): ReactNode {
  const { templates, templateNames } = site
  return (
    <Section id="templates" title={templates.title} className={styles.layout}>
      <p className={styles.body}>{templates.body}</p>
      <ul className={styles.wall}>
        {PATTERNS.map(({ id, url }) => (
          <li key={id} className={styles.item}>
            <a className={styles.sheet} href={toolHref({ template: id })} aria-label={templates.open(templateNames[id])}>
              <img className={styles.drawing} src={url} alt="" loading="lazy" decoding="async" />
              <span className={styles.name}>
                {templateNames[id]}
                <Arrow />
              </span>
            </a>
          </li>
        ))}
      </ul>
      <a className={`${actions.thin} ${styles.more}`} href={toolHref()}>
        {templates.more}
        <Arrow />
      </a>
    </Section>
  )
}
