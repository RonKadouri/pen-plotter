import type { ReactNode } from 'react'
import { site } from '../../i18n/site'
import { modelUrl, SOURCE_URL, SUPPORT_URL } from '../../links'
import { sectionHref, toolHref } from '../../router'
import actions from '../shared/actions.module.css'
import { PageLink } from '../shared/PageLink'
import styles from './Footer.module.css'

/** The name across the whole page, and the last links beside the tail of its first letter. */
export function Footer(): ReactNode {
  const { footer, nav, files } = site
  return (
    <footer className={styles.footer}>
      <p className={styles.word} aria-hidden="true">
        {footer.word}
      </p>
      <div className={styles.columns}>
        <nav aria-label={footer.label}>
          <h2 className={styles.head}>{footer.page}</h2>
          <ul>
            <li><a href={sectionHref('parts')}>{nav.parts}</a></li>
            <li><PageLink page="model" /></li>
            <li><a href={sectionHref('templates')}>{nav.templates}</a></li>
            <li><a href={sectionHref('first-run')}>{nav.firstRun}</a></li>
            <li><PageLink page="guide" /></li>
            <li><a href={toolHref()}>{nav.tool}</a></li>
          </ul>
        </nav>
        <div>
          <h2 className={styles.head}>{footer.files}</h2>
          <ul>
            <li><a href={modelUrl('a1-mini-pen-mount.stl')} download>{files.mount}, STL</a></li>
            <li><a href={modelUrl('a1-mini-test-rings.3mf')} download>{files.rings}, 3MF</a></li>
            <li><a href={modelUrl('a1-mini-pen-carrier.3mf')} download>{files.carrier}, 3MF</a></li>
            <li><a href={modelUrl('a1-mini-pen-carrier.stl')} download>{files.carrier}, STL</a></li>
            <li><a href={SOURCE_URL}>{files.source}</a></li>
          </ul>
        </div>
        <div className={styles.notes}>
          <h2 className={styles.head}>{footer.notes}</h2>
          <p className={styles.note}>{footer.offsets}</p>
          <p className={styles.note}>{footer.affiliation}</p>
          <p className={styles.note}>{footer.maker}</p>
          <p className={styles.note}><a className={`${actions.bold} ${styles.support}`} href={SUPPORT_URL}>{footer.support}</a></p>
        </div>
      </div>
    </footer>
  )
}
