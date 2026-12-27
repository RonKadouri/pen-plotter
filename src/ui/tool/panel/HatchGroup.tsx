import type { ReactNode } from 'react'
import { Switch } from '../../shared/Switch'
import { formatNumber } from '../format'
import { Group } from './Group'
import shared from './groups.module.css'
import type { GroupInput } from './Panel'
import { SliderField } from './SliderField'
import { toolText } from '../../../i18n/tool'

const WIDEST_SPACING = 4
const SPACING_STEP = 0.1
const HALF_TURN = 180
const ANGLE_STEP = 5

/** Fills solid shapes with parallel lines. In a photo these lines are the picture. */
export function HatchGroup({ state, dispatch }: GroupInput): ReactNode {
  const { hatch: text, mm } = toolText
  const { drawing, trace, isHatched, hatch, saved } = state
  const isPicture = drawing?.source.kind === 'image'
  const isPhoto = isPicture && trace.mode === 'hatch'
  const canFill = isPicture ? trace.mode === 'outline' : (drawing?.hasFill ?? false)
  const isOn = isPhoto || (canFill && isHatched)
  const [spacing, angle] = [formatNumber(hatch.spacing), formatNumber(hatch.angleDeg, 0)]

  return (
    <Group title={text.title} summary={isOn ? text.on(spacing, angle) : text.off}>
      {isPhoto ? <p className={shared.note}>{text.photo}</p> : <Switch label={text.fill} isOn={isOn} isDisabled={!canFill} onChange={(next) => dispatch({ type: 'hatched', isOn: next })} />}
      {drawing && !isPhoto && !canFill && <p className={shared.note}>{text.nothing}</p>}
      <SliderField
        label={text.spacing}
        valueText={`${spacing} ${mm}`}
        // Closer than the pen's own line would only draw over itself.
        min={saved.profile.lineWidth}
        max={WIDEST_SPACING}
        step={SPACING_STEP}
        value={hatch.spacing}
        isDisabled={!isOn}
        onChange={(next) => dispatch({ type: 'hatch', change: { spacing: next } })}
      />
      <SliderField
        label={text.angle}
        valueText={`${angle}°`}
        min={0}
        max={HALF_TURN}
        step={ANGLE_STEP}
        value={hatch.angleDeg}
        isDisabled={!isOn}
        onChange={(next) => dispatch({ type: 'hatch', change: { angleDeg: next } })}
      />
    </Group>
  )
}
