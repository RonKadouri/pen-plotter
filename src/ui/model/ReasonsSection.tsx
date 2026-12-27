import type { ReactNode } from 'react'
import boreUrl from '../../art/model/bore.svg'
import gripUrl from '../../art/model/grip.svg'
import hooksUrl from '../../art/model/hooks.svg'
import leanUrl from '../../art/model/lean.svg'
import seatUrl from '../../art/model/seat.svg'
import weightUrl from '../../art/model/weight.svg'
import { model } from '../../i18n/model'
import { Section } from '../home/Section'
import page from './ModelPage.module.css'
import styles from './ReasonsSection.module.css'

const REASONS = [
  { id: 'hooks', url: hooksUrl },
  { id: 'lean', url: leanUrl },
  { id: 'weight', url: weightUrl },
  { id: 'seat', url: seatUrl },
  { id: 'grip', url: gripUrl },
  { id: 'bore', url: boreUrl },
] as const

/** Six shapes and what each is for, on one sheet of thin lines. */
export function ReasonsSection(): ReactNode {
  const { reasons } = model
  return (
    <Section id="reasons" title={reasons.title} className={page.split}>
      <p className={page.body}>{reasons.text}</p>
      <ul className={styles.sheet}>
        {REASONS.map(({ id, url }) => {
          const { name, text, picture } = reasons[id]
          return (
            <li key={id} className={styles.cell}>
              <img className={styles.picture} src={url} alt={picture} loading="lazy" decoding="async" />
              <h3 className={page.name}>{name}</h3>
              <p className={page.text}>{text}</p>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}
