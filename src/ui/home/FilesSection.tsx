import { useState, type ReactNode } from 'react'
import licence from '../../../LICENSE?raw'
import blueprintUrl from '../../art/blueprint.svg'
import { site } from '../../i18n/site'
import { SOURCE_URL, SUPPORT_URL, modelUrl } from '../../links'
import { Arrow } from '../shared/Arrow'
import { Choice } from '../shared/Choice'
import actions from '../shared/actions.module.css'
import { CARRIER_FILES, DESIGNED_DOTS, RING_DOTS, type RingDots } from './carrierSizes'
import styles from './FilesSection.module.css'
import { Section } from './Section'

interface PartFilesProps {
  readonly name: string
  readonly size: string
  readonly print: string
  readonly use?: string
  readonly children: ReactNode
}

function PartFiles({ name, size, print, use, children }: PartFilesProps): ReactNode {
  return (
    <div className={styles.part}>
      <h3 className={styles.name}>{name}</h3>
      <p className={styles.print}>
        {size}
        <br />
        {print}
      </p>
      {use && <p className={styles.use}>{use}</p>}
      <div className={styles.actions}>{children}</div>
    </div>
  )
}

/** The carrier comes in the size of each test ring. */
function CarrierFiles(): ReactNode {
  const { files } = site
  const [dots, setDots] = useState<RingDots>(DESIGNED_DOTS)
  const file = CARRIER_FILES[dots]
  const name = files.carrierFor(files.carrier, files.dots(dots))
  return (
    <PartFiles name={files.carrier} size={files.carrierSize} print={files.carrierPrint} use={`${files.carrierUse} ${files.carrierDots}`}>
      <div className={styles.sizes}>
        <Choice legend={files.carrierUse} options={RING_DOTS.map((value) => ({ value, label: files.dots(value) }))} value={dots} onChange={setDots} />
      </div>
      <a className={actions.bold} href={modelUrl(`${file}.3mf`)} download aria-label={files.of(files.project, name)}>
        {files.project}
        <Arrow to="down" />
      </a>
      <a className={actions.thin} href={modelUrl(`${file}.stl`)} download aria-label={files.of(files.stl, name)}>
        {files.stl}
        <Arrow to="down" />
      </a>
    </PartFiles>
  )
}

export function FilesSection(): ReactNode {
  const { files } = site
  return (
    <Section id="files" title={files.title} className={styles.layout}>
      <div className={styles.terms}>
        <p className={styles.body}>{files.body}</p>
        <p className={styles.body}>
          <a href={modelUrl('LICENSE.txt')}>{files.modelLicence}</a>
        </p>
        <a className={actions.bold} href={SUPPORT_URL}>
          {site.footer.support}
        </a>
        <a className={actions.thin} href={SOURCE_URL}>
          {files.source}
        </a>
      </div>
      <img className={styles.blueprint} src={blueprintUrl} alt={files.blueprint} loading="lazy" decoding="async" />
      <PartFiles name={files.mount} size={files.mountSize} print={files.mountPrint}>
        <a className={actions.bold} href={modelUrl('a1-mini-pen-mount.stl')} download aria-label={files.of(files.stl, files.mount)}>
          {files.stl}
          <Arrow to="down" />
        </a>
      </PartFiles>
      <PartFiles name={files.rings} size={files.ringsSize} print={files.ringsPrint} use={files.ringsUse}>
        <a className={actions.bold} href={modelUrl('a1-mini-test-rings.3mf')} download aria-label={files.of(files.project, files.rings)}>
          {files.project}
          <Arrow to="down" />
        </a>
        <a className={actions.thin} href={modelUrl('a1-mini-test-rings.stl')} download aria-label={files.of(files.stl, files.rings)}>
          {files.stl}
          <Arrow to="down" />
        </a>
      </PartFiles>
      <CarrierFiles />
      <PartFiles name={files.clips} size={files.clipsSize} print={files.clipsPrint} use={files.clipsUse}>
        <a className={actions.bold} href={modelUrl('a1-mini-paper-clips.3mf')} download aria-label={files.of(files.project, files.clips)}>
          {files.project}
          <Arrow to="down" />
        </a>
        <a className={actions.thin} href={modelUrl('a1-mini-paper-clips.stl')} download aria-label={files.of(files.stl, files.clips)}>
          {files.stl}
          <Arrow to="down" />
        </a>
      </PartFiles>
      <details className={styles.licence}>
        <summary>{files.licence}</summary>
        <pre className={styles.text}>{licence}</pre>
      </details>
    </Section>
  )
}
