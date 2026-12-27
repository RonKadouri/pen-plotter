import type { ReactNode } from 'react'
import type { Placement } from '../../../core/types'
import { placedBounds } from '../../../geometry/placement'
import actions from '../../shared/actions.module.css'
import { centred, fitted, resized, turned } from '../fitting'
import { formatNumber } from '../format'
import { isShowingTest, reachable, type LoadedDrawing } from '../state'
import { Group } from './Group'
import shared from './groups.module.css'
import { NumberField } from './NumberField'
import type { GroupInput } from './Panel'
import { toolText } from '../../../i18n/tool'

const SMALLEST = 1
const LARGEST = 420
const PLACE_LIMITS = { min: -420, max: 420 } as const
const TURN_LIMITS = { min: -180, max: 180 } as const
const QUARTER_TURN = 90

/** A drawing can be smaller already: a single straight line has no height, and that is no mistake. */
const sizeLimits = (size: number) => ({ min: Math.min(SMALLEST, size), max: LARGEST })

interface PlacementFieldsProps extends GroupInput {
  readonly drawing: LoadedDrawing
}

function PlacementFields({ state, dispatch, drawing }: PlacementFieldsProps): ReactNode {
  const { drawing: text, mm, degrees } = toolText
  const { placement } = state
  const { bounds } = drawing
  const { minX, minY, maxX, maxY } = placedBounds(bounds, placement)
  const [wide, tall] = [maxX - minX, maxY - minY]
  const place = (next: Placement): void => dispatch({ type: 'place', placement: next })

  return (
    <>
      <div className={shared.pair}>
        <NumberField label={text.width} unit={mm} digits={1} {...sizeLimits(wide)} value={wide} onChange={(width) => place(resized(placement, bounds, { width }))} />
        <NumberField label={text.height} unit={mm} digits={1} {...sizeLimits(tall)} value={tall} onChange={(height) => place(resized(placement, bounds, { height }))} />
        <NumberField label={text.left} unit={mm} digits={1} {...PLACE_LIMITS} value={minX} onChange={(left) => place({ ...placement, centerX: placement.centerX + left - minX })} />
        <NumberField label={text.front} unit={mm} digits={1} {...PLACE_LIMITS} value={minY} onChange={(front) => place({ ...placement, centerY: placement.centerY + front - minY })} />
        <NumberField label={text.rotation} unit={degrees} digits={1} {...TURN_LIMITS} value={placement.rotationDeg} onChange={(rotationDeg) => place({ ...placement, rotationDeg })} />
        <div className={shared.actions}>
          <button type="button" className={actions.thin} onClick={() => place(turned(placement, QUARTER_TURN))}>
            {text.turn}
          </button>
        </div>
      </div>
      <div className={shared.actions}>
        <button type="button" className={actions.thin} onClick={() => place(fitted(bounds, reachable(state), placement.rotationDeg))}>
          {text.fit}
        </button>
        <button type="button" className={actions.thin} onClick={() => place(centred(placement, reachable(state), bounds))}>
          {text.centre}
        </button>
      </div>
    </>
  )
}

/** The drawing's size, turn and place on the sheet. */
export function DrawingGroup({ state, dispatch }: GroupInput): ReactNode {
  const text = toolText.drawing
  const { drawing, placement } = state
  const isTest = isShowingTest(state)
  const isShown = drawing !== null && !isTest
  const box = isShown ? placedBounds(drawing.bounds, placement) : null

  return (
    <Group title={text.title} summary={box ? text.size(formatNumber(box.maxX - box.minX, 0), formatNumber(box.maxY - box.minY, 0)) : text.none} isFirstOpen>
      {isShown && <PlacementFields state={state} dispatch={dispatch} drawing={drawing} />}
      {isTest && <p className={shared.note}>{text.fixed}</p>}
      {!drawing && !isTest && <p className={shared.note}>{text.waiting}</p>}
    </Group>
  )
}
