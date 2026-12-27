import type { ReactNode } from 'react'
import explodedUrl from '../../art/model/exploded.svg'
import heroUrl from '../../art/model/hero.svg'
import { model } from '../../i18n/model'
import { site } from '../../i18n/site'
import { sectionHref } from '../../router'
import { Footer } from '../home/Footer'
import { Section } from '../home/Section'
import actions from '../shared/actions.module.css'
import { Arrow } from '../shared/Arrow'
import { SiteHeader } from '../shared/SiteHeader'
import { SkipLink } from '../shared/SkipLink'
import { useFreshScroll } from '../shared/useFreshScroll'
import { usePage } from '../shared/usePage'
import { GainsSection } from './GainsSection'
import styles from './ModelPage.module.css'
import { ReasonsSection } from './ReasonsSection'

function Hero(): ReactNode {
  const { hero } = model
  return (
    <section className={`container ${styles.hero}`}>
      <h1 className={styles.title}>{hero.title}</h1>
      <p className={styles.lead}>{hero.text}</p>
      <img className={styles.kit} src={heroUrl} alt={hero.picture} />
    </section>
  )
}

function LineSection(): ReactNode {
  const { line } = model
  return (
    <Section id="line" title={line.title} className={styles.split}>
      <p className={styles.body}>{line.text}</p>
      <img className={styles.line} src={explodedUrl} alt={line.picture} loading="lazy" decoding="async" />
      <ul className={styles.pieces}>
        {line.pieces.map(({ name, text }) => (
          <li key={name} className={styles.piece}>
            <h3 className={styles.name}>{name}</h3>
            <p className={styles.text}>{text}</p>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function DetailsSection(): ReactNode {
  const { details, small } = model
  return (
    <Section id="details" title={details.title} className={styles.split}>
      <dl className={styles.rows}>
        {details.rows.map(({ name, value }) => (
          <div key={name} className={styles.row}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <a className={`${actions.thin} ${styles.files}`} href={sectionHref('files')}>
        {site.hero.download}
        <Arrow />
      </a>
      <div className={styles.small}>
        <h3 className={styles.name}>{small.title}</h3>
        {small.lines.map((line) => (
          <p key={line} className={styles.text}>{line}</p>
        ))}
      </div>
    </Section>
  )
}

/** The printed parts: how they fit together, and the reason for each odd shape. */
export function ModelPage(): ReactNode {
  useFreshScroll()
  usePage('model')
  return (
    <>
      <SkipLink />
      <SiteHeader />
      <main id="main" tabIndex={-1}>
        <Hero />
        <LineSection />
        <ReasonsSection />
        <GainsSection />
        <DetailsSection />
      </main>
      <Footer />
    </>
  )
}
