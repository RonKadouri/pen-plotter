import type { PrinterId } from '../../core/printers'
import type { SavedProfile } from '../../core/profileFile'
import type { Bounds, HatchOptions, ImportWarning, Paper, Placement } from '../../core/types'
import { drawingArea } from '../../geometry'
import type { InkBox } from '../../geometry/hull'
import type { Source, TraceSettings } from '../../pipeline'
import type { PatternId } from '../../patterns'
import type { TemplateId } from '../../templates'
import { FIRST_TRACE } from '../shared/picture/suggestTrace'
import { afterMeasuring, afterSaving, type CalibrationBasis, type Calibrations, type Measured } from './calibrationBasis'
import { asDrawn, centred, fitted, liesIn, startingPlace, type StartingPlace } from './fitting'
import { afterNews, withNotSeated, withSeated, type NotSeated } from './seating'
import type { News } from './tabStore'
import { laidOut, sheetFor, sheetSize, type SheetSize } from './sheets'

export interface LoadedDrawing {
  /** Differs for every file that is loaded, even the same one twice. */
  readonly id: number
  readonly name: string
  /** Which of the site's own drawings it is, or null for a file of the person's own. */
  readonly template: TemplateId | PatternId | null
  readonly source: Source
  /** Around the ink, in the drawing's own millimetres. For a picture, the whole picture. */
  readonly bounds: InkBox
  readonly warnings: readonly ImportWarning[]
  /** Has solid shapes, so hatching has something to fill. */
  readonly hasFill: boolean
  /** For a picture: how much of its size in the file is left after a very large one was averaged down. */
  readonly sizeShare?: number | undefined
}

export interface ToolState {
  readonly drawing: LoadedDrawing | null
  /** Shows the calibration file; the drawing waits. */
  readonly isCalibrating: boolean
  /** Shows the height test instead. Never both. */
  readonly isTestingHeight: boolean
  readonly paper: Paper
  readonly placement: Placement
  /** The drawing was too large for the sheet and got smaller by itself. */
  readonly isShrunk: boolean
  readonly trace: TraceSettings
  readonly isHatched: boolean
  readonly hatch: HatchOptions
  readonly saved: SavedProfile
  /** Where the sheet lies on the printers that are not chosen now. */
  readonly sheets: Sheets
  /** The calibration file that was last saved for each printer, which measurements are made on. */
  readonly calibrations: Calibrations
  /** Nothing is saved for the paper on these until the height test gives a height. */
  readonly notSeated: NotSeated
}

export type Sheets = Partial<Readonly<Record<PrinterId, Paper>>>

/** What the browser still knows from an earlier visit. */
export type Kept = Partial<Pick<ToolState, 'sheets' | 'calibrations'>>

export type ToolAction =
  /** `sheet` is given when the drawing brings its own paper, as templates do. */
  | { readonly type: 'load'; readonly drawing: LoadedDrawing; readonly trace?: TraceSettings | undefined; readonly sheet?: SheetSize }
  | { readonly type: 'calibrate'; readonly isOn: boolean }
  | { readonly type: 'testHeight'; readonly isOn: boolean }
  /** What the lines of the height test say about the pen carrier of the chosen printer. */
  | { readonly type: 'seated'; readonly isSeated: boolean }
  | { readonly type: 'sheet'; readonly size: SheetSize }
  | { readonly type: 'moveSheet'; readonly originX?: number; readonly originY?: number }
  | { readonly type: 'centreSheet' }
  | { readonly type: 'place'; readonly placement: Placement }
  | { readonly type: 'trace'; readonly change: Partial<TraceSettings> }
  | { readonly type: 'hatched'; readonly isOn: boolean }
  | { readonly type: 'hatch'; readonly change: Partial<HatchOptions> }
  | { readonly type: 'profile'; readonly saved: SavedProfile }
  | { readonly type: 'savedCalibration'; readonly basis: CalibrationBasis }
  /** `saved` is the profile that follows from what was measured on the file of `basis`. */
  | { readonly type: 'measured'; readonly basis: CalibrationBasis; readonly measured: Measured; readonly saved: SavedProfile }
  /** Another tab set these. */
  | { readonly type: 'elsewhere'; readonly news: News }

const HATCH_ANGLE = 45

/** The part of the sheet the pen can reach. When there is none, the sheet itself, so there is still a middle. */
export function reachable({ paper, saved }: Pick<ToolState, 'paper' | 'saved'>): Bounds {
  return drawingArea(saved.profile, paper) ?? { minX: 0, minY: 0, maxX: paper.width, maxY: paper.height }
}

/** One of the tool's own files is on screen, which has its own size and place. */
export const isShowingTest = ({ isCalibrating, isTestingHeight }: Pick<ToolState, 'isCalibrating' | 'isTestingHeight'>): boolean => isCalibrating || isTestingHeight

export function firstState(saved: SavedProfile, { sheets = {}, calibrations = {} }: Kept = {}): ToolState {
  const { printer } = saved.profile
  const paper = sheets[printer] ?? laidOut(sheetSize('a6', printer), saved.profile)
  const { minX, minY, maxX, maxY } = reachable({ paper, saved })
  return {
    drawing: null,
    isCalibrating: false,
    isTestingHeight: false,
    paper,
    placement: { scale: 1, rotationDeg: 0, centerX: (minX + maxX) / 2, centerY: (minY + maxY) / 2 },
    isShrunk: false,
    trace: FIRST_TRACE,
    isHatched: false,
    hatch: { angleDeg: HATCH_ANGLE, spacing: saved.profile.lineWidth },
    saved,
    sheets,
    calibrations,
    notSeated: {},
  }
}

/** A sheet of the size that is there already is the one that lies there. Only another size is laid out. */
const sheetOf = ({ paper, saved }: ToolState, size: SheetSize): Paper =>
  size.width === paper.width && size.height === paper.height ? paper : laidOut(size, saved.profile)

function load(state: ToolState, { drawing, trace, sheet }: Extract<ToolAction, { type: 'load' }>): ToolState {
  const paper = sheet ? sheetOf(state, sheet) : state.paper
  const place: StartingPlace = sheet
    ? { placement: asDrawn(drawing.bounds, sheet), isShrunk: false }
    : startingPlace(drawing.bounds, reachable({ paper, saved: state.saved }))
  return {
    ...state,
    ...place,
    drawing,
    paper,
    isCalibrating: false,
    isTestingHeight: false,
    trace: trace ?? state.trace,
    isHatched: drawing.template !== null && drawing.hasFill,
  }
}

/** On a new sheet the drawing keeps its place if the pen reaches all of it there, and otherwise its size if it can. */
function changeSheet(state: ToolState, paper: Paper): ToolState {
  const next = { ...state, paper }
  const area = reachable(next)
  const { drawing, placement } = state
  if (!drawing || liesIn(drawing.bounds, placement, area)) return next
  const inMiddle = centred(placement, area, drawing.bounds)
  if (liesIn(drawing.bounds, inMiddle, area)) return { ...next, placement: inMiddle }
  return { ...next, placement: fitted(drawing.bounds, area, placement.rotationDeg), isShrunk: true }
}

/** Lines closer than the pen's own width would only draw over each other. */
const roomForPen = (hatch: HatchOptions, { profile }: SavedProfile): HatchOptions =>
  hatch.spacing < profile.lineWidth ? { ...hatch, spacing: profile.lineWidth } : hatch

/**
 * Another printer has its own sheet, where it was left. The first time it gets the one that is
 * here, laid out on its own bed. The largest sheet grows or shrinks with the bed.
 */
function changeProfile(state: ToolState, saved: SavedProfile): ToolState {
  const [from, to] = [state.saved.profile.printer, saved.profile.printer]
  const next = { ...state, saved, hatch: roomForPen(state.hatch, saved) }
  if (from === to) return next
  const id = sheetFor(state.paper, from)
  const paper = state.sheets[to] ?? laidOut(id === 'custom' ? state.paper : sheetSize(id, to), saved.profile)
  return changeSheet({ ...next, sheets: { ...state.sheets, [from]: state.paper } }, paper)
}

/**
 * The pen and the calibration file are the same in every tab. This one stays with its printer and with its drawing,
 * and a sheet of another size would move that or cut it off.
 */
function takeOver(state: ToolState, { profiles, sheets, calibrations }: News): ToolState {
  const { [state.saved.profile.printer]: lying, ...others } = sheets
  const saved = profiles[state.saved.profile.printer] ?? state.saved
  const isMeantForThis = !state.drawing || (lying?.width === state.paper.width && lying.height === state.paper.height)
  return {
    ...state,
    saved,
    hatch: roomForPen(state.hatch, saved),
    paper: lying && isMeantForThis ? lying : state.paper,
    sheets: { ...state.sheets, ...others },
    calibrations: { ...state.calibrations, ...calibrations },
    notSeated: afterNews(state.notSeated, profiles, state.saved),
  }
}

export function toolReducer(state: ToolState, action: ToolAction): ToolState {
  switch (action.type) {
    case 'load':
      return load(state, action)
    case 'calibrate':
      return { ...state, isCalibrating: action.isOn, isTestingHeight: false }
    case 'testHeight':
      return { ...state, isTestingHeight: action.isOn, isCalibrating: false }
    case 'seated':
      return { ...state, notSeated: action.isSeated ? withSeated(state.notSeated, state.saved.profile.printer) : withNotSeated(state.notSeated, state.saved) }
    case 'sheet':
      return changeSheet(state, sheetOf(state, action.size))
    case 'moveSheet': {
      const { originX = state.paper.originX, originY = state.paper.originY } = action
      return { ...state, paper: { ...state.paper, originX, originY } }
    }
    case 'centreSheet':
      return { ...state, paper: laidOut(state.paper, state.saved.profile) }
    case 'place':
      return { ...state, placement: action.placement, isShrunk: state.isShrunk && action.placement.scale === state.placement.scale }
    case 'trace':
      return { ...state, trace: { ...state.trace, ...action.change } }
    case 'hatched':
      return { ...state, isHatched: action.isOn }
    case 'hatch':
      return { ...state, hatch: roomForPen({ ...state.hatch, ...action.change }, state.saved) }
    case 'profile':
      return changeProfile(state, action.saved)
    case 'savedCalibration':
      return { ...state, calibrations: afterSaving(state.calibrations, action.basis) }
    case 'elsewhere':
      return takeOver(state, action.news)
    case 'measured':
      return { ...changeProfile(state, action.saved), calibrations: afterMeasuring(state.calibrations, action.basis, action.measured) }
  }
}
