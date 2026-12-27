import { useEffect, useReducer, useState, type ReactNode } from 'react'
import { useFreshScroll } from '../shared/useFreshScroll'
import { usePage } from '../shared/usePage'
import { storedCalibrations } from './calibrationStorage'
import { leaveWork, leftWork } from './leftWork'
import { addressOf, arrive, awaitedPattern, type ToolRoute } from './opening'
import { Panel } from './panel/Panel'
import { storedProfile } from './profileStorage'
import { SaveArea } from './save/SaveArea'
import { storedSheets } from './sheetStorage'
import { Stage } from './stage/Stage'
import { toolReducer } from './state'
import { createTabStore } from './tabStore'
import { ToolHeader } from './ToolHeader'
import styles from './ToolPage.module.css'
import { useFileDrop } from './useFileDrop'
import { useJob } from './useJob'
import { useKeptProfile } from './useKeptProfile'
import { useKeptSetup } from './useKeptSetup'
import { useOpening } from './useOpening'
import { useOtherTabs } from './useOtherTabs'
import { toolText } from '../../i18n/tool'

interface ToolPageProps {
  /** Where the visit starts. Later changes to the address are followed from inside. */
  readonly route: ToolRoute
}

/** The whole job on one screen, as cells in a black frame: controls on the right, the sheet on the rest. */
export default function ToolPage({ route }: ToolPageProps): ReactNode {
  const text = toolText
  // Before anything is read, so that what another tab writes from now on is news.
  const [store] = useState(() => leftWork()?.store ?? createTabStore())
  const [state, dispatch] = useReducer(toolReducer, route, (first) => arrive(first, storedProfile(), leftWork()?.state ?? null, { sheets: storedSheets(), calibrations: storedCalibrations() }))
  const opening = useOpening(dispatch, () => awaitedPattern(route, state))
  const isDropping = useFileDrop(opening.openFile)
  const job = useJob(state)
  const isKept = useKeptProfile(state.saved, store.open)
  useKeptSetup(state, store)
  useOtherTabs(store, dispatch)
  useFreshScroll()
  usePage('tool')

  useEffect(() => leaveWork({ state, store }), [state, store])

  // A reload or a shared link then opens this again, and not something that was open before it.
  // What the address asks for may still be on its way, or have failed: it stays, so that a reload tries again.
  const address = addressOf(state)
  const isSettled = !opening.isReading && !opening.error
  useEffect(() => {
    if (isSettled) window.history.replaceState(window.history.state, '', address)
  }, [address, isSettled])

  return (
    <div className={styles.page}>
      <ToolHeader />
      <main id="main" className={styles.main} tabIndex={-1}>
        <h1 className="visually-hidden">{text.heading}</h1>
        <Stage state={state} dispatch={dispatch} report={job.report} isDropping={isDropping} onFile={opening.openFile} />
        <div className={styles.column}>
          <Panel state={state} dispatch={dispatch} opening={opening} isKept={isKept} />
          <SaveArea state={state} job={job} isReading={opening.isReading} onCalibrationSaved={(basis) => dispatch({ type: 'savedCalibration', basis })} />
        </div>
      </main>
    </div>
  )
}
