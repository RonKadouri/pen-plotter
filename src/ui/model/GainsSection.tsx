import type { ReactNode } from 'react'
import plateUrl from '../../art/model/plate.svg'
import ringsUrl from '../../art/model/rings.svg'
import { model } from '../../i18n/model'
import { Section } from '../home/Section'
import styles from './GainsSection.module.css'
import page from './ModelPage.module.css'

interface CountProps {
  readonly figure: string
  readonly name: string
  readonly text: string
}

/** The number is part of the heading, so "0 screws, springs or glue" is read as one. */
function Count({ figure, name, text }: CountProps): ReactNode {
  return (
    <div className={styles.count}>
      <h3 className={page.name}>
        <span className={styles.figure}>{figure}</span> {name}
      </h3>
      <p className={page.text}>{text}</p>
    </div>
  )
}

/** What the shapes are good for, as cells in a black frame. */
export function GainsSection(): ReactNode {
  const { gains } = model
  return (
    <Section id="gains" title={gains.title}>
      <ul className={styles.device}>
        <li className={styles.parts}>
          <Count {...gains.parts} />
          <img className={styles.plate} src={plateUrl} alt={gains.parts.picture} loading="lazy" decoding="async" />
        </li>
        <li className={styles.screws}>
          <Count {...gains.screws} />
        </li>
        <li className={styles.height}>
          <Count {...gains.height} />
        </li>
        <li className={styles.rings}>
          <img className={styles.row} src={ringsUrl} alt={gains.rings.picture} loading="lazy" decoding="async" />
          <div>
            <h3 className={page.name}>{gains.rings.name}</h3>
            <p className={page.text}>{gains.rings.text}</p>
          </div>
        </li>
        <li className={styles.printer}>
          <h3 className={page.name}>{gains.printer.name}</h3>
          <p className={page.text}>{gains.printer.text}</p>
        </li>
      </ul>
    </Section>
  )
}
