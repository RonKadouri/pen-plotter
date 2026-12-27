import type { ReactNode } from 'react'
import { GUIDE_HREF, toolHref } from '../../router'
import { raised, type SidePlacement } from '../../scene/sideView'
import { Arrow } from '../shared/Arrow'
import actions from '../shared/actions.module.css'
import { SideView } from '../shared/SideView'
import styles from './FirstRunSection.module.css'
import { Section } from './Section'
import { site } from '../../i18n/site'

interface Run {
  readonly placement: SidePlacement
  readonly hasPen: boolean
  /** How high the tip is over the paper, mm. */
  readonly gap: number
  readonly hasInk: boolean
}

/** What a dry run adds to every height in the file. */
const DRY_RUN_MM = 10
/** The calibration square's near side, seen from its edge. */
const SQUARE_MM = 50
const INK_MM = 1.2

const RUNS: readonly Run[] = [
  { placement: raised(0), hasPen: false, gap: 0, hasInk: false },
  { placement: raised(DRY_RUN_MM), hasPen: true, gap: DRY_RUN_MM, hasInk: false },
  { placement: raised(0), hasPen: true, gap: 0, hasInk: true },
]

/** Millimetres around the tip, high enough for a raised pen. */
const VIEW = { left: -40, width: 116, height: 180 } as const
/** Stands beside the tip, on the nozzle's side. */
const GAP_BAR = { x: -9, width: 5 } as const

interface StepProps {
  readonly number: number
  readonly run: Run
}

function Step({ number, run: { placement, hasPen, gap, hasInk } }: StepProps): ReactNode {
  const { firstRun, parts } = site
  const step = firstRun.steps[number - 1]
  return (
    <li className={styles.step}>
      <div className={styles.picture} aria-hidden="true">
        <span className={styles.number}>{number}</span>
        <svg className={styles.drawing} viewBox={`${VIEW.left} ${-VIEW.height} ${VIEW.width} ${VIEW.height}`}>
          <g transform="scale(1 -1)">
            <SideView placement={placement} hasPen={hasPen} />
            {gap > 0 && <rect className={styles.ink} x={GAP_BAR.x} y={0} width={GAP_BAR.width} height={gap} />}
            {hasInk && <rect className={styles.ink} x={0} y={0} width={SQUARE_MM} height={INK_MM} />}
          </g>
        </svg>
        {gap > 0 && <span className={styles.gap}>{parts.height(String(gap))}</span>}
      </div>
      <h3 className={styles.title}>{step?.title}</h3>
      <p className={styles.text}>{step?.text}</p>
    </li>
  )
}

/** The first runs, in their order: without the pen, over the paper, on the paper. */
export function FirstRunSection(): ReactNode {
  const { firstRun } = site
  return (
    <Section id="first-run" title={firstRun.title} className={styles.layout}>
      <ol className={styles.steps}>
        {RUNS.map((run, i) => (
          <Step key={firstRun.steps[i]?.title ?? i} number={i + 1} run={run} />
        ))}
      </ol>
      <p className={styles.open}>
        <a className={actions.thin} href={toolHref({ testHeight: true })}>
          {firstRun.open}
          <Arrow />
        </a>
        <a className={actions.thin} href={GUIDE_HREF}>
          {firstRun.guide}
          <Arrow />
        </a>
      </p>
    </Section>
  )
}
