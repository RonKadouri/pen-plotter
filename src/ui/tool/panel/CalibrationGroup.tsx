import type { ReactNode } from 'react'
import type { Point } from '../../../core/types'
import actions from '../../shared/actions.module.css'
import { formatNumber } from '../format'
import { useMeasuring, type Measuring } from '../useMeasuring'
import { Group } from './Group'
import shared from './groups.module.css'
import { NumberField } from './NumberField'
import type { GroupInput } from './Panel'
import { toolText } from '../../../i18n/tool'

const FINE_STEP = 0.1

interface MeasurementFieldsProps {
  readonly measuring: Measuring
  readonly expected: Point
}

function MeasurementFields({ measuring, expected }: MeasurementFieldsProps): ReactNode {
  const { calibration: text, mm } = toolText
  const { basis, isOlder, typed, type, apply } = measuring
  const { paper, profile } = basis

  return (
    <>
      <h3 className={shared.heading}>{text.question}</h3>
      <p className={shared.note}>{text.order}</p>
      <p className={shared.note}>{text.expected(formatNumber(expected.x), formatNumber(expected.y))}</p>
      {isOlder && <p className={shared.note}>{text.older(formatNumber(profile.penOffset.x), formatNumber(profile.penOffset.y))}</p>}
      <div className={shared.pair}>
        <NumberField label={text.left} unit={mm} step={FINE_STEP} min={0} max={paper.width} value={typed.dotX ?? expected.x} onChange={(dotX) => type({ dotX })} />
        <NumberField label={text.front} unit={mm} step={FINE_STEP} min={0} max={paper.height} value={typed.dotY ?? expected.y} onChange={(dotY) => type({ dotY })} />
      </div>
      <div className={shared.actions}>
        <button type="button" className={actions.thin} disabled={Object.keys(typed).length === 0} onClick={apply}>
          {text.apply}
        </button>
      </div>
    </>
  )
}

/** Prints the calibration file, and turns what was measured on it into a profile. */
export function CalibrationGroup({ state, dispatch }: GroupInput): ReactNode {
  const { calibration: text } = toolText
  const { isCalibrating } = state
  const measuring = useMeasuring(state, dispatch)
  const { expected, isUnknown, outcome } = measuring

  return (
    <Group title={text.title} summary={text.summary}>
      <p className={shared.note}>{text.body}</p>
      <div className={shared.actions}>
        <button type="button" className={actions.thin} onClick={() => dispatch({ type: 'calibrate', isOn: !isCalibrating })}>
          {isCalibrating ? text.back : text.show}
        </button>
      </div>
      {isCalibrating && <p className={shared.note}>{text.shown}</p>}
      {isUnknown && <p className={shared.warning}>{text.unknown}</p>}
      {expected && !isUnknown && <MeasurementFields measuring={measuring} expected={expected} />}
      <p role="status" className={outcome?.isApplied === false ? shared.warning : shared.note}>
        {outcome?.text}
      </p>
    </Group>
  )
}
