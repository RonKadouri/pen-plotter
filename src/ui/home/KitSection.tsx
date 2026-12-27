import type { ReactNode } from 'react'
import carrierUrl from '../../art/carrier.svg'
import mountUrl from '../../art/mount.svg'
import penUrl from '../../art/pen.svg'
import { site } from '../../i18n/site'
import styles from './KitSection.module.css'

/** The three things it is made of, side by side. */
export function KitSection(): ReactNode {
  const { kit } = site
  const parts = [
    { name: kit.mount, text: kit.mountText, url: mountUrl },
    { name: kit.carrier, text: kit.carrierText, url: carrierUrl },
    { name: kit.pen, text: kit.penText, url: penUrl },
  ]
  return (
    <section className={styles.kit} aria-label={kit.label}>
      <ul className={styles.parts}>
        {parts.map(({ name, text, url }) => (
          <li key={name} className={styles.part}>
            <img className={styles.picture} src={url} alt="" loading="lazy" decoding="async" />
            <h2 className={styles.name}>{name}</h2>
            <p className={styles.text}>{text}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
