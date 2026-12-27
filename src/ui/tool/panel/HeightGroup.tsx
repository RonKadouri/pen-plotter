import { useId, useState, type ReactNode } from 'react'
import { contactFromLines, HEIGHT_TEST } from '../../../core/heights'
import { withContactHeight } from '../../../core/profileFile'
import type { Profile } from '../../../core/types'
import { toolText } from '../../../i18n/tool'
import actions from '../../shared/actions.module.css'
import { dateToday, formatNumber } from '../format'
import { Group } from './Group'
import shared from './groups.module.css'
import fieldStyles from './NumberField.module.css'
import type { GroupInput } from './Panel'

/** Digits and nothing else: half a line, or a number with something behind it, is not a count. */
const COUNT = /^\s*(\d{1,2})\s*$/

const countIn = (typed: string): number => Number(COUNT.exec(typed)?.[1] ?? NaN)
/** Contact is somewhere outside the test, so the pen carrier is not where it belongs. */
const isAllOrNone = (lines: number): boolean => lines === 0 || lines === HEIGHT_TEST.lines

interface Reading {
  /** Null as long as there is nothing that can be used. */
  readonly contactZ: number | null
  readonly isWarning: boolean
  readonly text: string
}

/** What the number of visible lines says. */
function readLines(typed: string, isSeated: boolean): Reading {
  const { heightTest: text } = toolText
  if (typed.trim() === '') return isSeated ? { contactZ: null, isWarning: false, text: '' } : { contactZ: null, isWarning: true, text: text.notSeated }
  const lines = countIn(typed)
  const contactZ = contactFromLines(lines)
  if (contactZ !== null) return { contactZ, isWarning: false, text: text.result(formatNumber(contactZ)) }
  return { contactZ, isWarning: true, text: isAllOrNone(lines) ? text.notSeated : text.wrong }
}

/** Turns the count into the contact height of the profile, the only height there is to set. */
function LineCount({ state, dispatch }: GroupInput): ReactNode {
  const { heightTest: text } = toolText
  const { saved, notSeated } = state
  const id = useId()
  const [typed, setTyped] = useState('')
  /** The profile that the count was saved to. With another one, what is said about it is no longer true. */
  const [savedTo, setSavedTo] = useState<Profile | null>(null)
  const { contactZ, isWarning, text: reading } = readLines(typed, notSeated[saved.profile.printer] === undefined)
  const isApplied = contactZ !== null && savedTo === saved.profile

  const apply = (): void => {
    if (contactZ === null) return
    const isKnown = contactZ === saved.profile.contactZ && saved.heightMeasuredAt !== undefined
    const next = isKnown ? saved : withContactHeight(saved, contactZ, dateToday())
    if (!isKnown) dispatch({ type: 'profile', saved: next })
    dispatch({ type: 'seated', isSeated: true })
    setSavedTo(next.profile)
  }
  const type = (next: string): void => {
    setTyped(next)
    setSavedTo(null)
    if (isAllOrNone(countIn(next))) dispatch({ type: 'seated', isSeated: false })
  }

  return (
    <>
      <h3 className={shared.heading}>{text.question}</h3>
      <p className={shared.note}>{text.how}</p>
      <div className={shared.pair}>
        <div className={fieldStyles.field} data-wrong={isWarning || undefined}>
          <label className={fieldStyles.label} htmlFor={id}>
            {text.lines}
          </label>
          <span className={fieldStyles.entry}>
            <input id={id} className={fieldStyles.input} type="text" inputMode="numeric" autoComplete="off" aria-invalid={isWarning} aria-describedby={`${id}-reading`} value={typed} onChange={(event) => type(event.currentTarget.value)} />
          </span>
        </div>
      </div>
      <p id={`${id}-reading`} role="status" className={isWarning ? shared.warning : shared.note}>
        {isApplied ? text.applied(formatNumber(contactZ)) : reading}
      </p>
      <div className={shared.actions}>
        <button type="button" className={actions.thin} disabled={contactZ === null} onClick={apply}>
          {text.apply}
        </button>
      </div>
    </>
  )
}

/** Shows the height test, and takes what came of it. */
export function HeightGroup({ state, dispatch }: GroupInput): ReactNode {
  const { heightTest: text } = toolText
  const { isTestingHeight, saved } = state
  const { heightMeasuredAt, profile } = saved
  // Whoever arrives at the test needs its instructions. Later the group stays as they left it.
  const [isFirstOpen] = useState(isTestingHeight)

  return (
    <Group title={text.title} summary={heightMeasuredAt === undefined ? text.summary : text.measured(formatNumber(profile.contactZ), heightMeasuredAt)} isFirstOpen={isFirstOpen}>
      <p className={shared.note}>{text.body}</p>
      <p className={shared.note}>
        <strong>{text.first}</strong> {text.then} {text.watch}
      </p>
      <div className={shared.actions}>
        <button type="button" className={actions.thin} onClick={() => dispatch({ type: 'testHeight', isOn: !isTestingHeight })}>
          {isTestingHeight ? text.back : text.show}
        </button>
      </div>
      {isTestingHeight && <p className={shared.note}>{text.shown}</p>}
      {/* Lines that were counted on one printer say nothing about another. */}
      <LineCount key={profile.printer} state={state} dispatch={dispatch} />
    </Group>
  )
}
