import type { ReactNode } from 'react'
import { site } from '../../i18n/site'
import { SUPPORT_URL } from '../../links'
import { HOME_HREF, sectionHref, toolHref } from '../../router'
import { Arrow } from './Arrow'
import { PageLink } from './PageLink'
import actions from './actions.module.css'
import styles from './SiteHeader.module.css'

export function SiteHeader(): ReactNode {
  const { nav, hero } = site
  return (
    <header className={`container ${styles.header}`}>
      <a className={styles.home} href={HOME_HREF} aria-label={nav.home}>
        {nav.word}
      </a>
      <nav className={styles.links} aria-label={nav.label}>
        <a className={styles.section} href={sectionHref('parts')}>{nav.parts}</a>
        <PageLink page="model" className={styles.section} />
        <a className={styles.section} href={sectionHref('templates')}>{nav.templates}</a>
        <a className={styles.section} href={sectionHref('first-run')}>{nav.firstRun}</a>
        <PageLink page="guide" className={styles.section} />
        <a className={`${actions.thin} ${styles.donate}`} href={SUPPORT_URL}>
          {nav.donate}
        </a>
        <a className={actions.bold} href={toolHref()}>
          {hero.open}
          <Arrow />
        </a>
      </nav>
    </header>
  )
}
