import type { Dispatch, ReactNode } from 'react'
import { isShowingTest, type ToolAction, type ToolState } from '../state'
import type { Opening } from '../useOpening'
import { CalibrationGroup } from './CalibrationGroup'
import { DrawingGroup } from './DrawingGroup'
import { FileGroup } from './FileGroup'
import { HatchGroup } from './HatchGroup'
import styles from './Panel.module.css'
import { HeightGroup } from './HeightGroup'
import { PaperGroup } from './PaperGroup'
import { PenGroup } from './PenGroup'
import { PictureGroup } from './PictureGroup'
import { PrinterGroup } from './PrinterGroup'
import { SpeedGroup } from './SpeedGroup'
import { toolText } from '../../../i18n/tool'

/** Every group reads the same state and changes it the same way. */
export interface GroupInput {
  readonly state: ToolState
  readonly dispatch: Dispatch<ToolAction>
}

interface PanelProps extends GroupInput {
  readonly opening: Opening
  readonly isKept: boolean
}

/** All the controls, in the order of the work. */
export function Panel({ state, dispatch, opening, isKept }: PanelProps): ReactNode {
  const text = toolText
  const { drawing } = state
  const isTest = isShowingTest(state)
  const image = !isTest && drawing?.source.kind === 'image' ? drawing.source.image : null

  return (
    <section className={styles.scroller} aria-label={text.settings}>
      <div className={styles.groups}>
        <FileGroup state={state} opening={opening} />
        {/* A new picture starts with its own group open. */}
        {image && <PictureGroup key={drawing?.id} state={state} dispatch={dispatch} image={image} />}
        <PrinterGroup state={state} dispatch={dispatch} />
        <PaperGroup state={state} dispatch={dispatch} />
        <DrawingGroup state={state} dispatch={dispatch} />
        {!isTest && <HatchGroup state={state} dispatch={dispatch} />}
        <SpeedGroup state={state} dispatch={dispatch} />
        <PenGroup state={state} dispatch={dispatch} isKept={isKept} />
        <HeightGroup state={state} dispatch={dispatch} />
        <CalibrationGroup state={state} dispatch={dispatch} />
      </div>
    </section>
  )
}
