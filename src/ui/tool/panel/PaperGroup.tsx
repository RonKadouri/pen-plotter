import { useState, type ReactNode } from 'react'
import { CLIP_MARGIN } from '../../../core/printers'
import { drawingArea } from '../../../geometry'
import actions from '../../shared/actions.module.css'
import { Choice } from '../../shared/Choice'
import { formatNumber } from '../format'
import { hangsOverBed, SHEET_IDS, SHEET_LIMITS, sheetFor, sheetSize, type SheetId } from '../sheets'
import { Group } from './Group'
import shared from './groups.module.css'
import { NumberField } from './NumberField'
import type { GroupInput } from './Panel'
import { toolText } from '../../../i18n/tool'

/** The sheet's size and where it lies on the bed. */
export function PaperGroup({ state, dispatch }: GroupInput): ReactNode {
  const { paper: text, mm } = toolText
  const { paper, saved } = state
  const { profile } = saved
  /** Stays on "other" while the numbers happen to match a known sheet. */
  const [isCustom, setIsCustom] = useState(false)
  const id: SheetId = isCustom ? 'custom' : sheetFor(paper, profile.printer)
  const area = drawingArea(profile, paper)

  const choose = (next: SheetId): void => {
    setIsCustom(next === 'custom')
    if (next !== 'custom') dispatch({ type: 'sheet', size: sheetSize(next, profile.printer) })
  }

  const width = area ? area.maxX - area.minX : 0
  const height = area ? area.maxY - area.minY : 0
  const isOver = hangsOverBed(paper, profile.bed)
  /** A sheet that goes under the clips loses a strip there, on a bed it lies on entirely. */
  const isClipped = width < paper.width && (paper.originX < CLIP_MARGIN || paper.originX + paper.width > profile.bed.x - CLIP_MARGIN)

  return (
    <Group title={text.title} summary={text.summary(text.sheets[id], formatNumber(paper.originX), formatNumber(paper.originY))}>
      <Choice legend={text.size} options={SHEET_IDS.map((value) => ({ value, label: text.sheets[value] }))} value={id} onChange={choose} />
      {id === 'custom' && (
        <div className={shared.pair}>
          {/* A drawing gets smaller with its sheet and stays so, and on the way to 200 a field reads 20. */}
          <NumberField isAppliedOnLeave label={text.width} unit={mm} {...SHEET_LIMITS} value={paper.width} onChange={(width) => dispatch({ type: 'sheet', size: { width, height: paper.height } })} />
          <NumberField isAppliedOnLeave label={text.height} unit={mm} {...SHEET_LIMITS} value={paper.height} onChange={(height) => dispatch({ type: 'sheet', size: { width: paper.width, height } })} />
        </div>
      )}
      {!area && <p className={shared.warning}>{text.unreachable}</p>}
      {area && isOver && <p className={shared.warning}>{text.hangsOver(formatNumber(width, 0), formatNumber(height, 0))}</p>}
      {area && !isOver && isClipped && <p className={shared.note}>{text.clips(formatNumber(width, 0), formatNumber(height, 0))}</p>}
      <h3 className={shared.heading}>{text.position}</h3>
      <div className={shared.pair}>
        <NumberField label={text.left} unit={mm} min={-paper.width} max={profile.bed.x} value={paper.originX} onChange={(originX) => dispatch({ type: 'moveSheet', originX })} />
        <NumberField label={text.front} unit={mm} min={-paper.height} max={profile.bed.y} value={paper.originY} onChange={(originY) => dispatch({ type: 'moveSheet', originY })} />
      </div>
      <div className={shared.actions}>
        <button type="button" className={actions.thin} onClick={() => dispatch({ type: 'centreSheet' })}>
          {text.centre}
        </button>
      </div>
    </Group>
  )
}
