import type { FillRule, Shape, SubPath } from '../../core/types'
import { readAspectRatio, readAttribute, readLength, readViewBox } from './attributes'
import { coversPage } from './background'
import { isOpaque, isWhite } from './color'
import type { Copies } from './copies'
import { createCopies } from './copies'
import type { Border } from './cut'
import { bordersOf, cutAreas, cutEdges, cutLines, cutOutline } from './cut'
import { decorationsOfPage } from './decoration'
import { isDashed, unsupportedProperties, usedEffects, usedMarkers } from './effects'
import { canShow, chooseChild, isAnimation } from './elements'
import { ImportError } from './errors'
import type { Ink, PaintSetting } from './ink'
import { createInkReader, isHidden, isPaperWhite, isSeeThrough, opacityOf } from './ink'
import type { Matrix } from './matrix'
import { IDENTITY, isFlat, multiply, translation } from './matrix'
import { SVG_NAMESPACE } from './namespaces'
import { isFinitePath, mapSubPath } from './outline'
import type { Page } from './page'
import { readPage } from './page'
import type { Painted } from './painting'
import { withoutInvisible } from './painting'
import type { PartialCheck } from './partial'
import { createPartialCheck } from './partial'
import type { PenWork } from './pen'
import { penWorkOf } from './pen'
import { transformOf } from './position'
import { isLetOut } from './properties'
import { followReference, hrefOf } from './references'
import { isShape, outlineOf } from './shapes'
import type { ComputedStyle, Style, Styles } from './style'
import { INITIAL_STYLE } from './style'
import type { ShowCheck } from './undrawable'
import { createShowCheck } from './undrawable'
import { parseLength, toPixels } from './units'
import type { Size } from './viewport'
import { fitViewBox } from './viewport'
import type { Warn, WarningCode } from './warnings'

/** A few lines of XML can stand for billions of elements when they use each other. Limits end such files. */
export interface Limits {
  readonly shapes: number
  /** Lines, curves and dots in all shapes together. */
  readonly pieces: number
  /** Elements looked at, drawn or not. The copies made for `use` may hold as many. */
  readonly visits: number
  /** What all `use` elements together repeat, in characters. Reading takes time even where nothing shows. */
  readonly repeats: number
  /** Elements inside each other. A browser runs out of stack at two to four times this depth. */
  readonly depth: number
}

export const LIMITS: Limits = {
  shapes: 200_000,
  pieces: 5_000_000,
  visits: 1_000_000,
  repeats: 50_000_000,
  depth: 500,
}

/** What an element inherits from its surroundings. */
interface Scope {
  readonly style: Style
  /** From user units to millimetres. */
  readonly matrix: Matrix
  readonly viewport: Size
  /** Of everything around, multiplied. */
  readonly opacity: number
  /** The `use` elements that led here, as they stand in the file. */
  readonly uses: readonly Element[]
  readonly depth: number
  /** Of the viewports around, which cut off what sticks out of them. */
  readonly borders: readonly Border[]
  /** Whether a clip, a mask or a blend mode that is left out here hides a part of it in a browser. */
  readonly isPartial: boolean
}

/** The size a `use` gives to a symbol or an `svg`. Null where it gives none. */
interface GivenSize {
  readonly width: number | null
  readonly height: number | null
}

type Note = readonly [code: WarningCode, detail: string]

const ignore: Warn = () => {}

/** What shows a picture of its own, of which nothing is known here. */
const PICTURES = new Set(['image', 'foreignObject'])

const NO_PAGE: Page = { matrix: IDENTITY, viewport: { width: 0, height: 0 }, corners: [], borders: [] }

/** Goes through one document and collects what a pen would draw, in drawing order. */
class Walker {
  private readonly painted: Painted[] = []
  /** Something that is not drawn here, but may be dark, lies below whatever comes next. */
  private isOverUnknown = false
  private pieces = 0
  private visits = 0
  private page: Page = NO_PAGE
  private readonly root: Element
  private readonly styles: Styles
  private readonly warn: Warn
  private readonly inkOf: (setting: PaintSetting) => Ink
  private readonly wouldShow: ShowCheck
  private readonly isPartial: PartialCheck
  private readonly namespaces: ReadonlySet<string | null>
  private readonly limits: Limits
  private readonly copies: Copies

  constructor(root: Element, styles: Styles, warn: Warn, limits: Limits) {
    this.root = root
    this.styles = styles
    this.warn = warn
    this.limits = limits
    this.copies = createCopies({ elements: limits.visits, characters: limits.repeats })
    this.inkOf = createInkReader(root, styles)
    this.wouldShow = createShowCheck(styles, this.inkOf)
    this.isPartial = createPartialCheck(root, styles, this.inkOf)
    this.namespaces = new Set([root.namespaceURI, SVG_NAMESPACE])
  }

  walk(): readonly Shape[] {
    const computed = this.styles.of(this.root, INITIAL_STYLE)
    // Browsers show the outermost `svg` even with `display: none`.
    this.enter(this.root, computed, isSeeThrough(computed.style), (note) => {
      const decorations = decorationsOfPage(computed.style)
      decorations.forEach((name) => this.warn('unsupported-css', name))
      this.isOverUnknown = decorations.some((name) => name !== 'border')
      const page = readPage(this.root, computed.style, note)
      this.page = page
      const { matrix, viewport } = page
      const { style } = computed
      const isPartial = this.isPartial({ style, matrix, viewport }, page)
      const own = { style, matrix, viewport, opacity: opacityOf(style), isPartial }
      this.visitChildren(this.root, { ...own, uses: [], depth: 0, borders: [] })
    })
    const shown = withoutInvisible(this.painted, this.warn)
    shown.forEach(({ shape: { subPaths }, name }) => {
      const onPage = cutLines(subPaths, this.page.borders)
      if (subPaths.some((subPath, i) => subPath !== onPage[i])) this.warn('off-page', name)
    })
    return shown.map(({ shape }) => shape)
  }

  /**
   * Draws an element unless it is hidden. What `draw` notes about it, and what is left out of it, is only
   * worth a warning when something was drawn.
   */
  private enter(
    element: Element,
    { style, invalid }: ComputedStyle,
    isUnseen: boolean,
    draw: (note: Warn) => void,
  ): void {
    this.reportAnimations(element)
    if (isUnseen) return
    const notes: Note[] = invalid.map((name) => ['bad-value', name])
    const before = this.painted.length
    draw((code, detail) => notes.push([code, detail]))
    if (this.painted.length === before) return
    notes.forEach(([code, detail]) => this.warn(code, detail))
    usedEffects(style).forEach((name) => this.warn('unsupported-attribute', name))
    unsupportedProperties(style).forEach((name) => this.warn('unsupported-css', name))
  }

  /** An animation can show what is hidden at first, so it counts even there. */
  private reportAnimations(element: Element): void {
    for (let child = element.firstElementChild; child; child = child.nextElementSibling) {
      if (this.isOurs(child) && isAnimation(child)) this.warn('unsupported-element', child.localName)
    }
  }

  private isOurs(element: Element): boolean {
    return this.namespaces.has(element.namespaceURI)
  }

  private visitChildren(element: Element, scope: Scope): void {
    for (let child = element.firstElementChild; child; child = child.nextElementSibling) this.visit(child, scope)
  }

  private visit(element: Element, scope: Scope, given?: GivenSize): void {
    this.visits += 1
    if (this.visits > this.limits.visits || scope.depth > this.limits.depth) {
      throw new ImportError('too-complex', 'The drawing has too many elements inside each other.')
    }
    if (!this.isOurs(element) || !canShow(element)) return
    const computed = this.styles.of(element, scope.style)
    const { style } = computed
    this.enter(element, computed, isHidden(style), (note) => {
      const own = transformOf(element, { style, viewport: scope.viewport, warn: note })
      const matrix = own === IDENTITY ? scope.matrix : multiply(scope.matrix, own)
      if (isFlat(matrix)) return
      const opacity = scope.opacity * opacityOf(style)
      const isPartial = scope.isPartial || this.isPartial({ style, matrix, viewport: scope.viewport }, this.page)
      this.draw(element, { ...scope, style, matrix, opacity, isPartial, depth: scope.depth + 1 }, note, given)
    })
  }

  private draw(element: Element, scope: Scope, note: Warn, given?: GivenSize): void {
    switch (element.localName) {
      case 'g':
      case 'a':
        this.visitChildren(element, scope)
        break
      case 'switch': {
        const child = chooseChild([...element.children].filter((each) => this.isOurs(each) && canShow(each)))
        if (child) this.visit(child, scope)
        break
      }
      case 'svg':
        this.drawViewport(element, scope, note, given)
        break
      case 'symbol':
        // On its own a symbol is only a definition.
        if (given) this.drawViewport(element, scope, note, given)
        break
      case 'use':
        this.drawUse(element, scope, note)
        break
      default:
        if (isShape(element)) this.drawShape(element, scope)
        else this.reportUndrawable(element, scope)
    }
  }

  private drawUse(element: Element, scope: Scope, note: Warn): void {
    const target = followReference(this.root, hrefOf(element))
    const uses = [...scope.uses, this.copies.originalOf(element)]
    const isLoop = typeof target !== 'string' && uses.some((use) => target.contains(use))
    if (typeof target === 'string' || isLoop) {
      const code = target === 'external' ? 'external-reference' : 'missing-reference'
      if (scope.style.visibility === 'visible') this.warn(code, 'use')
      return
    }
    const setting = { ...scope, warn: note }
    const place = translation(readLength(element, 'x', setting) ?? 0, readLength(element, 'y', setting) ?? 0)
    const given = { width: readAttribute(element, 'width', setting), height: readAttribute(element, 'height', setting) }
    this.visit(this.copies.of(target), { ...scope, matrix: multiply(scope.matrix, place), uses }, given)
  }

  /** A nested `svg`, or a symbol that is used: a page of its own inside the drawing. */
  private drawViewport(element: Element, scope: Scope, note: Warn, given?: GivenSize): void {
    const setting = { ...scope, warn: note }
    const width = given?.width ?? readAttribute(element, 'width', setting) ?? scope.viewport.width
    const height = given?.height ?? readAttribute(element, 'height', setting) ?? scope.viewport.height
    const isEmpty = width === 0 || height === 0
    // Contents that may stick out of a page without a size are shown as large as they are.
    const isOpen = isLetOut(scope.style.overflow)
    if (isEmpty && !isOpen) return
    const place = translation(readAttribute(element, 'x', setting) ?? 0, readAttribute(element, 'y', setting) ?? 0)
    const viewBox = readViewBox(element, note)
    const isFitted = viewBox !== null && !isEmpty
    const fitted = isFitted ? fitViewBox(viewBox, { width, height }, readAspectRatio(element, note)) : IDENTITY
    const matrix = multiply(scope.matrix, place)
    this.visitChildren(element, {
      ...scope,
      matrix: multiply(matrix, fitted),
      viewport: viewBox ?? { width, height },
      borders: isOpen ? scope.borders : [...scope.borders, ...bordersOf(matrix, { width, height })],
    })
  }

  private drawShape(element: Element, scope: Scope): void {
    const { style, viewport, matrix, opacity } = scope
    if (style.visibility !== 'visible' || style.display === 'contents') return
    const name = element.localName
    const setting = { style, viewport, opacity, warn: this.warn }
    const ink = this.inkOf(setting)
    const isSeen = ink.stroke !== null || ink.fill !== null
    const outline = outlineOf(element, isSeen ? setting : { ...setting, warn: ignore })
    usedMarkers(element, style).forEach((marker) => this.warn('unsupported-attribute', marker))
    if (outline.length === 0) return
    const work = placeWork(penWorkOf(outline, ink, setting), matrix)
    if (work.subPaths.length === 0) this.warn('invisible', name)
    else if (!work.subPaths.every(isFinitePath)) this.warn('bad-value', name)
    else this.paint(name, ink, cutWork(work, style['fill-rule'] as FillRule, scope.borders), scope)
  }

  private paint(name: string, ink: Ink, { subPaths, areas, fill }: PenWork, scope: Scope): void {
    if (subPaths.length === 0 && areas.length === 0) return
    const { style, viewport, matrix, isPartial, borders } = scope
    const rule = style['fill-rule'] as FillRule
    const isBackground = isPaperWhite(ink) && coversPage(areas, rule, this.page)
    if (isBackground) this.warn('background', name)
    if (!isBackground && ink.stroke && isDashed(style)) this.warn('unsupported-attribute', 'stroke-dasharray')
    if (!isBackground && fill !== null && ink.fill?.thinnest !== undefined) this.warn('gradient', name)
    // What is dark gets hatched whole, so it always hides. White hides only where a browser shows all of it.
    const isCover = ink.fill !== null && areas.length > 0 && isOpaque(ink.fill) && !(isPartial && isWhite(ink.fill))
    const cover = isCover ? rule : null
    const isAreaDrawn = !isBackground && (borders.length === 0 || areas === subPaths)
    const shape: Shape = {
      subPaths: isBackground ? [] : subPaths,
      fill,
      ...(!isAreaDrawn && ink.fill && { area: areas }),
      ...(cover !== fill && { cover }),
    }
    const width = parseLength(style['stroke-width'])
    const scale = Math.sqrt(Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2]))
    const reach = ((width ? toPixels(width, viewport.width) : 1) * scale) / 2
    this.add({ name, shape, ink, areas, rule, reach, isOverUnknown: this.isOverUnknown })
  }

  private add(painted: Painted): void {
    const { subPaths, area = [] } = painted.shape
    // Every subpath counts for one more, so that dots are not free.
    this.pieces += [...subPaths, ...area].reduce((sum, { segments }) => sum + segments.length + 1, 0)
    if (this.painted.length >= this.limits.shapes || this.pieces > this.limits.pieces) {
      throw new ImportError('too-complex', 'The drawing has more shapes or lines than can be handled.')
    }
    this.painted.push(painted)
  }

  private reportUndrawable(element: Element, scope: Scope): void {
    if (!this.wouldShow(element, { ...scope, warn: ignore })) return
    this.warn('unsupported-element', element.localName)
    if (PICTURES.has(element.localName)) this.isOverUnknown = true
  }
}

/** Moves the pen's work onto the page. The lines and the areas stay one list where they are one. */
function placeWork({ subPaths, fill, areas }: PenWork, matrix: Matrix): PenWork {
  const place = (list: readonly SubPath[]): readonly SubPath[] => list.map((subPath) => mapSubPath(subPath, matrix))
  const placed = place(subPaths)
  return { subPaths: placed, fill, areas: areas === subPaths ? placed : place(areas) }
}

const isSameList = (one: readonly SubPath[], other: readonly SubPath[]): boolean =>
  one.length === other.length && one.every((subPath, i) => subPath === other[i])

/** Cuts off what sticks out of the viewports around. A filled area then ends at their borders. */
function cutWork(work: PenWork, rule: FillRule, borders: readonly Border[]): PenWork {
  const { subPaths, fill, areas } = work
  const isOutline = areas === subPaths
  const lines = isOutline ? cutOutline(areas, rule, borders) : cutLines(subPaths, borders)
  const left = cutAreas(areas, borders)
  if (isSameList(lines, subPaths) && isSameList(left, areas)) return work
  const edges = isOutline || fill === null ? [] : cutEdges(areas, rule, borders)
  return { subPaths: [...lines, ...edges], fill: left.length > 0 ? fill : null, areas: left }
}

/** Everything in the document that a pen can draw, in millimetres and in drawing order. */
export const drawDocument = (
  root: Element,
  styles: Styles,
  warn: Warn,
  limits: Limits = LIMITS,
): readonly Shape[] => new Walker(root, styles, warn, limits).walk()
