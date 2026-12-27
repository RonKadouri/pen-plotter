import type { SavedProfile } from '../../core/profileFile'
import { findPattern, PATTERN_SIZE, type PatternId } from '../../patterns'
import { toolHref, type Route } from '../../router'
import { findTemplate, TEMPLATES, toSvg, type TemplateId } from '../../templates'
import { readSvg, type ReadDrawing } from './readDrawing'
import { firstState, toolReducer, type Kept, type LoadedDrawing, type ToolAction, type ToolState } from './state'

export type ToolRoute = Extract<Route, { page: 'tool' }>

let lastId = 0

const loaded = ({ name, source, bounds, warnings, hasFill, sizeShare }: ReadDrawing, template: LoadedDrawing['template']): LoadedDrawing => {
  lastId += 1
  return { id: lastId, name, template, source, bounds, warnings, hasFill, sizeShare }
}

/** A file the person brought. It goes on the sheet that is already there. */
export const openedFile = (read: ReadDrawing): ToolAction => ({ type: 'load', drawing: loaded(read, null), trace: read.trace })

/** A template goes through the same reader as any SVG, and lies on its own sheet. */
export function openedTemplate(id: TemplateId): ToolAction {
  const template = TEMPLATES.find((one) => one.id === id)
  if (!template) throw new Error(`There is no template called ${id}`)
  const { composition } = template
  return { type: 'load', drawing: loaded(readSvg(toSvg(composition), id), id), sheet: { width: composition.width, height: composition.height } }
}

/** A pattern from the text of its file. It lies on a square sheet of its own. */
export const openedPattern = (id: PatternId, svg: string): ToolAction => ({ type: 'load', drawing: loaded(readSvg(svg, id), id), sheet: { width: PATTERN_SIZE, height: PATTERN_SIZE } })

/** What an address asks for, or null when it asks for nothing that is here already. */
export function actionFor({ template, calibrate, testHeight }: ToolRoute): ToolAction | null {
  const found = findTemplate(template)
  if (found) return openedTemplate(found.id)
  if (testHeight) return { type: 'testHeight', isOn: true }
  return calibrate ? { type: 'calibrate', isOn: true } : null
}

/** The tool as it opens: with the work that was left on it, if any, and showing what the address asks for. */
export function arrive(route: ToolRoute, saved: SavedProfile, left: ToolState | null, kept: Kept = {}): ToolState {
  const state: ToolState = { ...(left ?? firstState(saved, kept)), isCalibrating: false, isTestingHeight: false }
  // The template it was left with comes back as it was, not fresh.
  const isStillOpen = route.template !== null && route.template === state.drawing?.template
  const action = isStillOpen ? null : actionFor(route)
  return action ? toolReducer(state, action) : state
}

/** The pattern an address asks for and the tool does not show yet. Its file has to be fetched first. */
export function awaitedPattern({ template }: ToolRoute, { drawing }: Pick<ToolState, 'drawing'>): PatternId | null {
  const pattern = findPattern(template)
  return pattern && pattern.id !== drawing?.template ? pattern.id : null
}

/** The address that brings back what is open now. A file of the person's own has none. */
export const addressOf = ({ drawing, isCalibrating, isTestingHeight }: Pick<ToolState, 'drawing' | 'isCalibrating' | 'isTestingHeight'>): string => {
  if (isTestingHeight) return toolHref({ testHeight: true })
  if (isCalibrating) return toolHref({ calibrate: true })
  return drawing?.template ? toolHref({ template: drawing.template }) : toolHref()
}
