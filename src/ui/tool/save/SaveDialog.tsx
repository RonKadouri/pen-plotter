import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { PRINTERS, type PrinterId } from '../../../core/printers'
import type { Paper } from '../../../core/types'
import actions from '../../shared/actions.module.css'
import { Choice } from '../../shared/Choice'
import { formatNumber } from '../format'
import { SaveButton } from './SaveButton'
import { nameInFormat, type FileFormat } from './fileFormat'
import { fileNameFor } from './fileNameFor'
import styles from './SaveDialog.module.css'
import { toolText } from '../../../i18n/tool'

type RunKind = 'real' | 'dry'

export interface SaveOrder {
  readonly fileName: string
  readonly format: FileFormat
  readonly isDry: boolean
  /** False once the dialog is closed, which calls off a file that is still being made. */
  readonly isWanted: () => boolean
}

interface SaveDialogProps {
  readonly name: string
  readonly format: FileFormat
  readonly paper: Paper
  /** The clips at the edges of the bed hold it. A smaller sheet is held some other way. */
  readonly isHeldAtBed: boolean
  readonly printer: PrinterId
  /** What to do before anything else, when this file asks for that. */
  readonly firstOfAll: string | null
  readonly cautions: readonly string[]
  /** Why it may not run on the paper now, or null. */
  readonly dryOnly: string | null
  /** It has only just opened, so a click may have been meant for what was there before. */
  readonly isResting: boolean
  /** Saves the file. Resolves to what went wrong, or null when it is saved. */
  readonly onSave: (order: SaveOrder) => Promise<string | null>
  readonly onClose: () => void
}

/** A sheet can hang over the bed, and a minus sign is easy to miss. */
const fromEdge = (place: number): string => (place < 0 ? toolText.dialog.pastEdge : toolText.dialog.fromEdge)(formatNumber(Math.abs(place)))

/** What to check at the printer, right before the file is saved. */
export function SaveDialog({ name, format, paper, isHeldAtBed, printer, firstOfAll, cautions, dryOnly, isResting, onSave, onClose }: SaveDialogProps): ReactNode {
  const { dialog: text, save } = toolText
  const dialog = useRef<HTMLDialogElement>(null)
  const ids = { title: useId(), name: useId(), status: useId() }
  const [kind, setKind] = useState<RunKind>('real')
  const [typed, setTyped] = useState(name)
  const [isSaving, setIsSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const isDry = kind === 'dry'
  const refusal = isDry ? null : dryOnly
  const fileName = nameInFormat(fileNameFor(typed, isDry, printer), format)
  const reminders = [...text.ways[format], text.paper(fromEdge(paper.originX), fromEdge(paper.originY), isHeldAtBed), ...text.steps]
  const warnings = [...(format === 'bambu' ? [text.untriedWay] : []), ...(PRINTERS[printer].isDesignedFor ? [] : [text.untested]), ...cautions]

  useEffect(() => dialog.current?.showModal(), [])

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (isSaving || isResting || refusal) return
    setIsSaving(true)
    const found = await onSave({ fileName, format, isDry, isWanted: () => dialog.current?.open === true })
    setIsSaving(false)
    setProblem(found)
    if (found === null) dialog.current?.close()
  }

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={ids.title} onClose={onClose}>
      <form className={styles.sheet} onSubmit={(event) => void submit(event)}>
        <div className={styles.scroller}>
          <button type="button" className={`${actions.thin} ${styles.close}`} onClick={() => dialog.current?.close()}>
            {text.close}
          </button>
          <h2 id={ids.title} className="title">
            {text.title}
          </h2>
          <ul className={styles.reminders}>
            {firstOfAll && <li className={styles.caution}>{firstOfAll}</li>}
            {reminders.map((reminder) => (
              <li key={reminder}>{reminder}</li>
            ))}
            {warnings.map((caution) => (
              <li key={caution} className={styles.caution}>
                {caution}
              </li>
            ))}
          </ul>
          <div className={styles.options}>
            <Choice
              legend={text.kind}
              value={kind}
              onChange={setKind}
              options={[
                { value: 'real', label: text.real },
                { value: 'dry', label: text.dry },
              ]}
            />
            <div className={styles.name}>
              <label htmlFor={ids.name}>{text.name}</label>
              <input id={ids.name} type="text" autoComplete="off" spellCheck={false} value={typed} onChange={(event) => setTyped(event.currentTarget.value)} />
            </div>
          </div>
          <p id={ids.status} role="status" className={styles.status}>
            {refusal ?? problem ?? (isDry ? text.dryText : '')} <bdi>{fileName}</bdi>
          </p>
        </div>
        <SaveButton type="submit" label={isSaving ? save.working : text.confirm} isReady={!refusal} isDisabled={isSaving || isResting || refusal !== null} describedBy={ids.status} />
      </form>
    </dialog>
  )
}
