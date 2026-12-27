import type { ReactNode } from 'react'
import { PROFILE_LIMITS } from '../../../core/profile'
import type { Profile } from '../../../core/types'
import { formatNumber } from '../format'
import { Group } from './Group'
import type { GroupInput } from './Panel'
import { SliderField } from './SliderField'
import { toolText } from '../../../i18n/tool'

/** How fast the pen moves on the paper and above it. */
export function SpeedGroup({ state, dispatch }: GroupInput): ReactNode {
  const { speed: text, perSecond } = toolText
  const { saved } = state
  const { drawSpeed, travelSpeed } = saved.profile
  const change = (next: Partial<Profile>): void => dispatch({ type: 'profile', saved: { ...saved, profile: { ...saved.profile, ...next } } })

  return (
    <Group title={text.title} summary={text.summary(formatNumber(drawSpeed), formatNumber(travelSpeed))}>
      <SliderField label={text.draw} valueText={`${formatNumber(drawSpeed)} ${perSecond}`} {...PROFILE_LIMITS.drawSpeed} value={drawSpeed} onChange={(next) => change({ drawSpeed: next })} />
      <SliderField label={text.travel} valueText={`${formatNumber(travelSpeed)} ${perSecond}`} {...PROFILE_LIMITS.travelSpeed} value={travelSpeed} onChange={(next) => change({ travelSpeed: next })} />
    </Group>
  )
}
