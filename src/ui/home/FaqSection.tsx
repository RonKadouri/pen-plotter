import type { ReactNode } from 'react'
import { FAQ } from '../../i18n/faq'
import { site } from '../../i18n/site'
import styles from './FaqSection.module.css'
import { Section } from './Section'

/** What people ask first. Each answer opens under its question. */
export function FaqSection(): ReactNode {
  return (
    <Section id="faq" title={site.faq.title} className={styles.layout}>
      <div className={styles.list}>
        {FAQ.map(({ question, answer }) => (
          <details key={question} className={styles.item}>
            <summary>
              <h3 className={styles.question}>{question}</h3>
            </summary>
            <p className={styles.answer}>{answer}</p>
          </details>
        ))}
      </div>
    </Section>
  )
}
