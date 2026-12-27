import type { ReactNode } from 'react'
import { describeImportWarning } from '../../../i18n/importWarnings'
import actions from '../../shared/actions.module.css'
import { FileButton } from '../FileButton'
import { formatNumber } from '../format'
import { ACCEPTED_FILES } from '../readDrawing'
import { isShowingTest, type ToolState } from '../state'
import type { Opening } from '../useOpening'
import { Group } from './Group'
import shared from './groups.module.css'
import type { GroupInput } from './Panel'
import { ReadySheets } from './ReadySheets'
import { site } from '../../../i18n/site'
import { toolText } from '../../../i18n/tool'

/** Under this many percent a whole number says too little. */
const SMALL_PERCENT = 10

/** How large the drawing is now, in percent of its size in the file. */
function percentOfFile({ placement, drawing }: Pick<ToolState, 'placement' | 'drawing'>): string {
  const percent = placement.scale * (drawing?.sizeShare ?? 1) * 100
  return formatNumber(percent, percent < SMALL_PERCENT ? 1 : 0)
}

interface FileGroupProps extends Pick<GroupInput, 'state'> {
  readonly opening: Opening
}

/** What is being drawn: a file, a pattern, a template, the calibration file or the height test. */
export function FileGroup({ state, opening }: FileGroupProps): ReactNode {
  const text = toolText.file
  const { drawing, isCalibrating, isShrunk } = state
  const { isReading, error, openFile, calibrate } = opening
  const warnings = error ? error.warnings : (drawing?.warnings ?? [])
  const isTest = isShowingTest(state)
  const test = isCalibrating ? text.calibration : text.heightTest
  const name = drawing?.template ? site.templateNames[drawing.template] : (drawing?.name ?? text.none)

  return (
    <Group title={text.title} summary={isTest ? test : name} isFirstOpen>
      <div className={shared.actions}>
        <FileButton look="thin" label={drawing ? text.replace : text.choose} accept={ACCEPTED_FILES} onFile={openFile} />
        <button type="button" className={actions.thin} aria-pressed={isCalibrating} onClick={() => calibrate(!isCalibrating)}>
          {text.calibration}
        </button>
      </div>
      <ReadySheets shown={isTest ? null : (drawing?.template ?? null)} opening={opening} />
      <div role="status" className={shared.list}>
        {isReading && <p className={shared.note}>{text.reading}</p>}
        {error && <p className={shared.warning}>{text.errors[error.code]}</p>}
        {isShrunk && !isTest && <p className={shared.note}>{text.shrunk(percentOfFile(state))}</p>}
        {warnings.length > 0 && (
          <>
            <h3 className={shared.heading}>{text.warnings}</h3>
            <ul className={shared.list}>
              {warnings.map((warning) => (
                <li key={`${warning.code} ${warning.detail}`} className={shared.note}>
                  {describeImportWarning(warning)}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Group>
  )
}
