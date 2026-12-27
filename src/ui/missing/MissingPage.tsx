import type { ReactNode } from 'react'
import { site } from '../../i18n/site'
import { HOME_HREF, toolHref } from '../../router'
import { Footer } from '../home/Footer'
import { PageLink } from '../shared/PageLink'
import { SiteHeader } from '../shared/SiteHeader'
import { SkipLink } from '../shared/SkipLink'
import { usePage } from '../shared/usePage'
import { modelUrl } from '../../links'
import styles from './MissingPage.module.css'

/** For an address that leads nowhere: the pages there are, and the files. */
export function MissingPage(): ReactNode {
  const { missing, nav, files } = site
  usePage('missing')
  return (
    <>
      <SkipLink />
      <SiteHeader />
      <main id="main" className={`container ${styles.missing}`} tabIndex={-1}>
        <h1 className="title">{missing.title}</h1>
        <p>{missing.text}</p>
        <ul className={styles.links}>
          <li><a href={HOME_HREF}>{nav.homePage}</a></li>
          <li><PageLink page="model" /></li>
          <li><a href={toolHref()}>{nav.tool}</a></li>
          <li><PageLink page="guide" /></li>
          <li><a href={modelUrl('a1-mini-pen-mount.stl')} download>{files.mount}, STL</a></li>
          <li><a href={modelUrl('a1-mini-test-rings.stl')} download>{files.rings}, STL</a></li>
          <li><a href={modelUrl('a1-mini-pen-carrier.stl')} download>{files.carrier}, STL</a></li>
        </ul>
      </main>
      <Footer />
    </>
  )
}
