import type { ReactNode } from 'react'
import { site } from '../../i18n/site'
import { toolText } from '../../i18n/tool'
import { GUIDE_HREF, HOME_HREF } from '../../router'
import { Arrow } from '../shared/Arrow'
import styles from './ToolHeader.module.css'

/** The way back to the project's page, and what this tool is for anyone who came straight here. */
export function ToolHeader(): ReactNode {
  const { home, privacy, about } = toolText
  return (
    <header className={styles.header}>
      <a className={styles.home} href={HOME_HREF} aria-label={home}>
        <Arrow to="left" />
        {site.nav.word}
      </a>
      <p className={styles.privacy}>{privacy}</p>
      <details className={styles.about}>
        <summary>{about.name}</summary>
        <div className={styles.sheet}>
          <p>{about.text}</p>
          <p>
            <a href={GUIDE_HREF}>{about.guide}</a>
          </p>
        </div>
      </details>
    </header>
  )
}
