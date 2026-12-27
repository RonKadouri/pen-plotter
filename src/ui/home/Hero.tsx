import type { ReactNode } from 'react'
import { site } from '../../i18n/site'
import { toolHref } from '../../router'
import { Arrow } from '../shared/Arrow'
import actions from '../shared/actions.module.css'
import styles from './Hero.module.css'
import { KitArt } from './KitArt'

interface MarkProps {
  readonly text: (typeof site.hero)['printer']
  readonly side: 'left' | 'right'
}

/** A very large short name with its small word beside it, and under a bar what it stands for. */
function Mark({ text, side }: MarkProps): ReactNode {
  return (
    <div className={styles.mark} data-side={side}>
      <p className={styles.big} aria-hidden="true">
        <span className={styles.figure}>{text.mark}</span>
        <span className={styles.beside}>{text.beside}</span>
      </p>
      <dl className={styles.caption}>
        <dt>{text.name}</dt>
        <dd>{text.value}</dd>
      </dl>
    </div>
  )
}

export function Hero(): ReactNode {
  const { hero } = site
  return (
    <section className={styles.hero}>
      <Mark text={hero.printer} side="left" />
      <Mark text={hero.pen} side="right" />
      <div className={styles.kit} role="img" aria-label={hero.scene}>
        <KitArt />
      </div>
      <span className={styles.block} aria-hidden="true" />
      <div className={styles.words}>
        <h1 className={styles.title}>{hero.title}</h1>
        <p className={styles.lead}>{hero.lead}</p>
        <p className={styles.actions}>
          <a className={actions.bold} href={toolHref()}>
            {hero.open}
            <Arrow />
          </a>
          <a className={actions.thin} href="#files">
            {hero.download}
          </a>
        </p>
      </div>
      <dl className={styles.facts}>
        {hero.facts.map(({ name, value }) => (
          <div key={name} className={styles.fact}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
