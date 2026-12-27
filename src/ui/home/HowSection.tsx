import type { ReactNode } from 'react'
import { site } from '../../i18n/site'
import styles from './HowSection.module.css'
import { Section } from './Section'

/** The whole job in three steps. */
export function HowSection(): ReactNode {
  const { how } = site
  return (
    <Section id="how" title={how.title}>
      <ol className={styles.steps}>
        {how.steps.map((step, i) => (
          <li key={step} className={styles.step}>
            <span className={styles.number} aria-hidden="true">{i + 1}</span>
            <p className={styles.text}>{step}</p>
          </li>
        ))}
      </ol>
    </Section>
  )
}
