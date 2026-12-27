import { useState, type ReactNode } from 'react'
import { toolHref } from '../../router'
import { Arrow } from '../shared/Arrow'
import actions from '../shared/actions.module.css'
import { Choice } from '../shared/Choice'
import styles from './PictureSection.module.css'
import { SAMPLE_IDS, type SampleId } from './samplePictures'
import { Scanner } from './Scanner'
import { Section } from './Section'
import { site } from '../../i18n/site'

/** Three kinds of picture and the lines the software makes of each, worked out on the spot. */
export function PictureSection(): ReactNode {
  const { picture } = site
  const [id, setId] = useState<SampleId>('sketch')
  const explanation = { sketch: picture.sketchText, logo: picture.logoText, shading: picture.shadingText }

  return (
    <Section id="picture" title={picture.title} className={styles.layout}>
      <div className={styles.scanner}>
        <Scanner key={id} id={id} />
      </div>
      <div className={styles.kinds}>
        <Choice legend={picture.choose} options={SAMPLE_IDS.map((value) => ({ value, label: picture[value] }))} value={id} onChange={setId} />
        <div className={styles.texts}>
          {SAMPLE_IDS.map((each) => (
            <p key={each} className={styles.text} data-shown={each === id || undefined}>
              {explanation[each]}
            </p>
          ))}
        </div>
      </div>
      <div className={styles.own}>
        <a className={actions.bold} href={toolHref()}>
          {picture.try}
          <Arrow />
        </a>
        <p className={styles.privacy}>{picture.privacy}</p>
      </div>
    </Section>
  )
}
