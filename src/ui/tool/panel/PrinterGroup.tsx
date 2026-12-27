import type { ReactNode } from 'react'
import { PRINTER_IDS, PRINTERS } from '../../../core/printers'
import { toolText } from '../../../i18n/tool'
import { Choice } from '../../shared/Choice'
import { formatNumber } from '../format'
import { changePrinter } from '../profileStorage'
import { Group } from './Group'
import shared from './groups.module.css'
import type { GroupInput } from './Panel'

/** Which printer the file is for. Each one keeps its own pen profile. */
export function PrinterGroup({ state, dispatch }: GroupInput): ReactNode {
  const { printer: text } = toolText
  const { saved } = state
  const { printer, bed } = saved.profile

  return (
    <Group title={text.title} summary={text.summary(text.names[printer], formatNumber(bed.x), formatNumber(bed.y))}>
      <Choice
        legend={text.title}
        options={PRINTER_IDS.map((value) => ({ value, label: text.names[value] }))}
        value={printer}
        onChange={(next) => dispatch({ type: 'profile', saved: changePrinter(saved, next) })}
      />
      <div role="status" className={shared.list}>
        {!PRINTERS[printer].isDesignedFor && <p className={shared.warning}>{text.untested}</p>}
      </div>
    </Group>
  )
}
