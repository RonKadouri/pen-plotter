import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { canSendFromBambuStudio } from '../../../bambu/studioSettings'
import { checkProfile } from '../../../core/profileFile'
import { PRINTERS, type Printer } from '../../../core/printers'
import { describeViolation } from '../../../i18n/checks'
import type { JobOutput } from '../../../pipeline'
import type { CalibrationBasis } from '../calibrationBasis'
import { profileProblem } from '../panel/profileProblem'
import type { JobReport } from '../jobRunner'
import { reachesClips } from '../sheets'
import { isShowingTest, type ToolState } from '../state'
import type { Job } from '../useJob'
import { downloadJob } from './downloadJob'
import type { FileFormat } from './fileFormat'
import { SaveButton } from './SaveButton'
import styles from './SaveArea.module.css'
import { SaveDialog, type SaveOrder } from './SaveDialog'
import { Status } from './Status'
import { useRest } from './useRest'
import { verdictOn, type Verdict } from './verdict'
import { toolText } from '../../../i18n/tool'

interface SaveAreaProps {
  readonly state: ToolState
  readonly job: Job
  /** Another drawing is on its way, so this one is not to be saved any more. */
  readonly isReading: boolean
  /** The calibration file for the paper is on its way to the printer. A dry run leaves nothing to measure. */
  readonly onCalibrationSaved?: (basis: CalibrationBasis) => void
}

/** Work shorter than this passes without a word, ms. */
const PATIENCE = 250
const CALIBRATION_NAME = 'calibration'
const HEIGHT_TEST_NAME = 'height-test'

/** While a slider moves, files come and go too fast to talk about. Only a longer wait is worth showing. */
function useSettled(verdict: Verdict): Verdict {
  const [settled, setSettled] = useState(verdict)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(verdict), verdict.kind === 'working' ? PATIENCE : 0)
    return () => clearTimeout(timer)
  }, [verdict])
  return settled
}

function tellCalibration({ result }: JobReport, onSaved: SaveAreaProps['onCalibrationSaved']): void {
  if (result?.request.kind !== 'calibration') return
  const { paper, profile } = result.request
  onSaved?.({ paper, profile })
}

/** The tool's own files have fixed names, so that they are found again on the card. */
function nameOf({ isCalibrating, isTestingHeight, drawing }: ToolState): string {
  if (isTestingHeight) return HEIGHT_TEST_NAME
  return isCalibrating ? CALIBRATION_NAME : (drawing?.name ?? '')
}

/** The order of the first runs, and what was not measured yet. Each file leaves out what it is there to measure. */
function cautionsFor({ isCalibrating, isTestingHeight, saved }: ToolState): readonly string[] {
  const { firstRun, unmeasuredHeight, unmeasured } = toolText.dialog
  if (isTestingHeight) return []
  return [
    firstRun,
    ...(saved.heightMeasuredAt === undefined ? [unmeasuredHeight] : []),
    ...(saved.measuredAt === null && !isCalibrating ? [unmeasured] : []),
  ]
}

/** Why nothing may run on the paper, or null. The height test may: it is how a carrier that was seated again is tried. */
const dryOnlyReason = ({ notSeated, saved, isTestingHeight }: ToolState): string | null =>
  notSeated[saved.profile.printer] !== undefined && !isTestingHeight ? toolText.save.notSeated : null

interface SavingInput extends Pick<SaveAreaProps, 'job' | 'onCalibrationSaved'> {
  readonly bed: Printer['bed']
  readonly isPassed: boolean
  readonly dryOnly: string | null
}

interface Saving {
  /** The file that was saved last. */
  readonly saved: { readonly name: string; readonly output: JobOutput } | null
  /** Returns what went wrong, or null. */
  readonly save: (order: SaveOrder) => Promise<string | null>
}

function useSaving({ job, bed, isPassed, dryOnly, onCalibrationSaved }: SavingInput): Saving {
  const text = toolText
  const { report, makeDryRun } = job
  const output = report.result?.output ?? null
  const [saved, setSaved] = useState<Saving['saved']>(null)
  /** The file that may be saved now. It can change while another is being packed, also from another tab. */
  const current = useRef<JobOutput | null>(null)
  useEffect(() => {
    current.current = isPassed ? output : null
  }, [isPassed, output])

  const save = async ({ fileName, format, isDry, isWanted }: SaveOrder): Promise<string | null> => {
    if (!output || !isPassed) return text.save.blocked
    if (!isDry && dryOnly) return dryOnly
    try {
      const file = isDry ? await makeDryRun() : output
      if (!isWanted()) return null
      const [violation] = file.violations
      if (violation) return `${text.save.blocked} ${describeViolation(violation)}`
      const isCurrent = (): boolean => current.current === output
      if (!isCurrent()) return text.save.changed
      const isDownloaded = await downloadJob({ fileName, format, file, shown: output, bed, isWanted: () => isWanted() && isCurrent() }).catch(() => null)
      if (isDownloaded === null) return text.save.notSaved
      if (!isDownloaded) return isWanted() ? text.save.changed : null
      setSaved({ name: fileName, output })
      if (!isDry) tellCalibration(report, onCalibrationSaved)
      return null
    } catch {
      return text.save.failed
    }
  }

  return { saved, save }
}

/** Says whether the file is sound, and saves it only when it is. */
export function SaveArea({ state, job, isReading, onCalibrationSaved }: SaveAreaProps): ReactNode {
  const text = toolText
  const statusId = useId()
  /** What the dialog is open for, or null while it is closed. */
  const [asked, setAsked] = useState<FileFormat | null>(null)
  const { report, retry } = job
  const { drawing, paper } = state
  const { profile } = state.saved
  const problem = profileProblem(text, checkProfile(profile))
  const verdict = useMemo(() => verdictOn(report, problem), [report, problem])
  const settled = useSettled(verdict)
  const output = report.result?.output ?? null
  const dryOnly = dryOnlyReason(state)
  const isResting = useRest(asked)
  const formats: readonly FileFormat[] = canSendFromBambuStudio(profile.printer) ? ['bambu', 'card'] : ['card']
  const { saved, save } = useSaving({ job, bed: PRINTERS[profile.printer].bed, isPassed: verdict.kind === 'passed', dryOnly, onCalibrationSaved })

  return (
    <section className={styles.area} aria-label={text.save.area}>
      <div id={statusId} role="status" className={styles.status}>
        <Status verdict={settled} savedName={saved && saved.output === output ? saved.name : null} dryOnly={dryOnly} onRetry={retry} />
      </div>
      <div className={styles.ways}>
        {formats.map((format) => (
          <SaveButton
            key={format}
            label={text.save.actions[format]}
            isReady={settled.kind === 'passed'}
            isDisabled={isReading || isResting || verdict.kind !== 'passed'}
            describedBy={statusId}
            onPress={() => setAsked(format)}
          />
        ))}
      </div>
      {asked && (
        <SaveDialog
          key={isShowingTest(state) ? nameOf(state) : drawing?.id}
          name={nameOf(state)}
          format={asked}
          paper={paper}
          isHeldAtBed={reachesClips(paper, profile.bed)}
          printer={profile.printer}
          firstOfAll={state.isTestingHeight ? text.dialog.heightTest : null}
          cautions={cautionsFor(state)}
          dryOnly={dryOnly}
          isResting={isResting}
          onSave={save}
          onClose={() => setAsked(null)}
        />
      )}
    </section>
  )
}
