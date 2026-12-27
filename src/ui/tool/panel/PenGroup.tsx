import { useState, type ReactNode } from 'react'
import { PRINTERS } from '../../../core/printers'
import { PROFILE_LIMITS } from '../../../core/profile'
import { checkProfile, parseProfile, serializeProfile, withContactHeight } from '../../../core/profileFile'
import type { Profile } from '../../../core/types'
import actions from '../../shared/actions.module.css'
import { downloadText } from '../downloadText'
import { FileButton } from '../FileButton'
import { modelProfile } from '../profileStorage'
import { Group } from './Group'
import shared from './groups.module.css'
import { NumberField } from './NumberField'
import type { GroupInput } from './Panel'
import { profileProblem } from './profileProblem'
import { toolText } from '../../../i18n/tool'

interface PenGroupProps extends GroupInput {
  /** False when the browser would not keep the profile for the next visit. */
  readonly isKept: boolean
}

const PROFILE_FILE = 'pen-profile.json'
const FINE_STEP = 0.1

/** What says something about the pen. Speeds are a matter of taste. */
const penOnly = (profile: Profile): string => JSON.stringify({ ...profile, drawSpeed: 0, travelSpeed: 0 })

/** The pen as it sits in the printer: offsets, contact height and the fixed ends of the file. */
export function PenGroup({ state, dispatch, isKept }: PenGroupProps): ReactNode {
  const { pen: text, mm, degrees } = toolText
  const { saved } = state
  const { measuredAt, heightMeasuredAt, profile } = saved
  const { bed } = PRINTERS[profile.printer]
  const model = modelProfile(profile.printer)
  const [loadProblem, setLoadProblem] = useState<string | null>(null)
  const problem = profileProblem(toolText, checkProfile(profile))
  const isModel = JSON.stringify(profile) === JSON.stringify(model.profile)
  const unmeasured = penOnly(profile) === penOnly(model.profile) ? text.model : text.typed

  const change = (next: Partial<Profile>): void => {
    setLoadProblem(null)
    // An offset typed over a measured one is no longer a measurement.
    dispatch({ type: 'profile', saved: { ...saved, measuredAt: next.penOffset ? null : measuredAt, profile: { ...profile, ...next } } })
  }
  const load = async (file: File): Promise<void> => {
    try {
      const result = parseProfile(await file.text())
      setLoadProblem(result.ok ? null : profileProblem(toolText, result.issues))
      if (result.ok) dispatch({ type: 'profile', saved: result.saved })
    } catch {
      setLoadProblem(toolText.file.errors.unreadable)
    }
  }
  const changeContact = (contactZ: number): void => {
    setLoadProblem(null)
    if (contactZ !== profile.contactZ) dispatch({ type: 'profile', saved: withContactHeight(saved, contactZ) })
  }

  return (
    <Group title={text.title} summary={measuredAt ? text.measured(measuredAt) : unmeasured}>
      <div className={shared.pair}>
        <NumberField label={text.offsetX} unit={mm} step={FINE_STEP} {...PROFILE_LIMITS.penOffset} value={profile.penOffset.x} onChange={(x) => change({ penOffset: { ...profile.penOffset, x } })} />
        <NumberField label={text.offsetY} unit={mm} step={FINE_STEP} {...PROFILE_LIMITS.penOffset} value={profile.penOffset.y} onChange={(y) => change({ penOffset: { ...profile.penOffset, y } })} />
        <NumberField label={text.contactZ} unit={mm} step={FINE_STEP} {...PROFILE_LIMITS.contactZ} value={profile.contactZ} onChange={changeContact} />
        <NumberField label={text.leanDeg} unit={degrees} {...PROFILE_LIMITS.leanDeg} value={profile.leanDeg} onChange={(leanDeg) => change({ leanDeg })} />
        <NumberField label={text.lineWidth} unit={mm} step={FINE_STEP} {...PROFILE_LIMITS.lineWidth} value={profile.lineWidth} onChange={(lineWidth) => change({ lineWidth })} />
        <NumberField label={text.bedX} unit={mm} min={PROFILE_LIMITS.bed.min} max={bed.x} value={profile.bed.x} onChange={(x) => change({ bed: { ...profile.bed, x } })} />
        <NumberField label={text.bedY} unit={mm} min={PROFILE_LIMITS.bed.min} max={bed.y} value={profile.bed.y} onChange={(y) => change({ bed: { ...profile.bed, y } })} />
      </div>
      <div role="status" className={shared.list}>
        {problem && <p className={shared.warning}>{problem}</p>}
        {loadProblem && <p className={shared.warning}>{loadProblem}</p>}
        {!isKept && <p className={shared.note}>{text.notKept}</p>}
      </div>
      <details className={shared.more}>
        <summary>{text.code}</summary>
        <label className={shared.codeLabel}>
          {text.start}
          <textarea className={shared.code} spellCheck={false} value={profile.startTemplate} onChange={(event) => change({ startTemplate: event.currentTarget.value })} />
        </label>
        <label className={shared.codeLabel}>
          {text.end}
          <textarea className={shared.code} spellCheck={false} value={profile.endTemplate} onChange={(event) => change({ endTemplate: event.currentTarget.value })} />
        </label>
      </details>
      <div className={shared.actions}>
        <button type="button" className={actions.thin} disabled={problem !== null} onClick={() => downloadText(PROFILE_FILE, serializeProfile(saved), 'application/json')}>
          {text.save}
        </button>
        <FileButton look="thin" label={text.load} accept=".json,application/json" onFile={(file) => void load(file)} />
        <button type="button" className={actions.thin} disabled={isModel && measuredAt === null && heightMeasuredAt === undefined} onClick={() => dispatch({ type: 'profile', saved: model })}>
          {text.reset}
        </button>
      </div>
    </Group>
  )
}
