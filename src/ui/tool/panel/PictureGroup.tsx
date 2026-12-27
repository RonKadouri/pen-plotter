import type { ReactNode } from 'react'
import type { GrayImage } from '../../../core/types'
import { autoThreshold } from '../../../import/image'
import type { TraceMode } from '../../../pipeline'
import actions from '../../shared/actions.module.css'
import { Choice } from '../../shared/Choice'
import { Switch } from '../../shared/Switch'
import { formatNumber } from '../format'
import { Group } from './Group'
import shared from './groups.module.css'
import type { GroupInput } from './Panel'
import { SliderField } from './SliderField'
import { toolText } from '../../../i18n/tool'

interface PictureGroupProps extends GroupInput {
  readonly image: GrayImage
}

const MODES: readonly TraceMode[] = ['centerline', 'outline', 'hatch']
const WHITE = 255
const LARGEST_SPECK = 64

/** How a picture turns into lines. */
export function PictureGroup({ state, dispatch, image }: PictureGroupProps): ReactNode {
  const text = toolText.picture
  const { mode, threshold, invert, minSize } = state.trace
  const explanation = { centerline: text.centerlineText, outline: text.outlineText, hatch: text.hatchText }[mode]

  return (
    <Group title={text.title} summary={text[mode]} isFirstOpen>
      <Choice legend={text.mode} options={MODES.map((value) => ({ value, label: text[value] }))} value={mode} onChange={(next) => dispatch({ type: 'trace', change: { mode: next } })} />
      <p className={shared.note}>{explanation}</p>
      {/* A photo keeps all its tones, so there is no line between ink and paper to set. */}
      {mode !== 'hatch' && (
        <>
          <SliderField
            label={text.threshold}
            valueText={(invert ? text.invertedText : text.thresholdText)(formatNumber((threshold / WHITE) * 100, 0))}
            min={1}
            max={WHITE}
            value={threshold}
            onChange={(next) => dispatch({ type: 'trace', change: { threshold: next } })}
          />
          <div className={shared.actions}>
            <button type="button" className={actions.thin} onClick={() => dispatch({ type: 'trace', change: { threshold: autoThreshold(image) } })}>
              {text.automatic}
            </button>
          </div>
          <SliderField label={text.specks} valueText={text.specksText(minSize)} min={0} max={LARGEST_SPECK} value={minSize} onChange={(next) => dispatch({ type: 'trace', change: { minSize: next } })} />
        </>
      )}
      <Switch label={text.invert} isOn={invert} onChange={(isOn) => dispatch({ type: 'trace', change: { invert: isOn } })} />
    </Group>
  )
}
