import type { ReactNode } from 'react'
import { guide, type GuideId, type GuideSection } from '../../i18n/guide'
import { site } from '../../i18n/site'
import { modelUrl } from '../../links'
import { MODEL_HREF, toolHref } from '../../router'
import { CARRIER_FILES, RING_DOTS } from '../home/carrierSizes'
import { Footer } from '../home/Footer'
import actions from '../shared/actions.module.css'
import { Arrow } from '../shared/Arrow'
import { SiteHeader } from '../shared/SiteHeader'
import { SkipLink } from '../shared/SkipLink'
import { useFreshScroll } from '../shared/useFreshScroll'
import { usePage } from '../shared/usePage'
import styles from './GuidePage.module.css'

interface GuideLink {
  readonly href: string
  readonly label: string
}

/** Where a section leads on this site. */
const LINKS: Partial<Readonly<Record<GuideId, readonly GuideLink[]>>> = {
  fit: [{ href: MODEL_HREF, label: guide.links.model }],
  'first-runs': [{ href: toolHref({ testHeight: true }), label: guide.links.height }],
  measure: [{ href: toolHref({ calibrate: true }), label: guide.links.calibrate }],
  draw: [{ href: toolHref(), label: guide.links.tool }],
}

/** Every file to print, in the order it is printed. */
function Downloads(): ReactNode {
  const { files } = site
  const parts = [
    { name: files.mount, file: 'a1-mini-pen-mount', kinds: ['stl'] },
    { name: files.rings, file: 'a1-mini-test-rings', kinds: ['3mf', 'stl'] },
    ...RING_DOTS.map((dots) => ({ name: `${files.carrier}, ${files.dots(dots)}`, file: CARRIER_FILES[dots], kinds: ['3mf', 'stl'] })),
    { name: files.clips, file: 'a1-mini-paper-clips', kinds: ['3mf', 'stl'] },
  ]
  return (
    <ul className={styles.files}>
      {parts.map(({ name, file, kinds }) => (
        <li key={file} className={styles.file}>
          <span>{name}</span>
          <span className={styles.kinds}>
            {kinds.map((kind) => (
              <a key={kind} href={modelUrl(`${file}.${kind}`)} download aria-label={`${name}, ${kind.toUpperCase()}`}>
                {kind.toUpperCase()}
              </a>
            ))}
          </span>
        </li>
      ))}
    </ul>
  )
}

function Part({ id, title, points }: GuideSection): ReactNode {
  const titleId = `${id}-title`
  return (
    <section id={id} className={styles.part} aria-labelledby={titleId} tabIndex={-1}>
      <h2 id={titleId} className={styles.name}>
        {title}
      </h2>
      <div className={styles.body}>
        <ul className={styles.points}>
          {points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        {id === 'print' && <Downloads />}
        {LINKS[id]?.map(({ href, label }) => (
          <a key={href} className={`${actions.thin} ${styles.link}`} href={href}>
            {label}
            <Arrow />
          </a>
        ))}
      </div>
    </section>
  )
}

/** From the printed parts to the first drawing. */
export function GuidePage(): ReactNode {
  useFreshScroll()
  usePage('guide')
  return (
    <>
      <SkipLink />
      <SiteHeader />
      <main id="main" className="container" tabIndex={-1}>
        <div className={styles.hero}>
          <h1 className={styles.title}>{guide.title}</h1>
          <p className={styles.lead}>{guide.lead}</p>
        </div>
        {guide.sections.map((section) => (
          <Part key={section.id} {...section} />
        ))}
      </main>
      <Footer />
    </>
  )
}
