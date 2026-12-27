import { splitOutside } from './css'
import { NUMBER } from './numbers'

/** What a pen needs to know about a colour: whether it shows, and whether it is the colour of paper. */
export interface Color {
  /** The lowest of red, green and blue, 0 to 255. Only near white are all three high. */
  readonly lowest: number
  /** 0 is fully see-through. */
  readonly alpha: number
  /** The least alpha in a gradient, which can be see-through in places. Missing for a plain colour. */
  readonly thinnest?: number
}

const WHITE_FROM = 250
const FULL = 255

/** How much darker white paper gets, 0 to 255. */
const darkness = ({ lowest, alpha }: Color): number => alpha * (FULL - lowest)

/** Judged by what the paper looks like, in whole numbers as on a screen. */
export const isWhite = (color: Color): boolean => Math.round(FULL - darkness(color)) >= WHITE_FROM

/** There is so little of the colour that even black would leave the paper white. */
export const isClear = ({ alpha }: Color): boolean => isWhite({ lowest: 0, alpha })

/** Whether a colour hides what is below it: so little shows through that even black would look white. */
export const isOpaque = ({ alpha, thinnest = alpha }: Color): boolean => isClear({ lowest: 0, alpha: 1 - thinnest })

/** What is left of a colour when only a share of it gets onto the paper. */
export const dilute = ({ lowest, alpha, thinnest }: Color, share: number): Color => ({
  lowest,
  alpha: alpha * share,
  ...(thinnest !== undefined && { thinnest: thinnest * share }),
})

/** Stands for two colours in one shape: it covers as much as either of them, and darkens the paper as much. */
export function strongest(one: Color, other: Color): Color {
  const alpha = Math.max(one.alpha, other.alpha)
  if (alpha === 0) return one
  const thinnest = Math.min(one.thinnest ?? one.alpha, other.thinnest ?? other.alpha)
  return { lowest: FULL - Math.max(darkness(one), darkness(other)) / alpha, alpha, thinnest }
}

/** A colour that shows and is not white. Which one makes no difference to a single pen. */
const INK: Color = { lowest: 0, alpha: 1 }
const PAPER: Color = { lowest: FULL, alpha: 1 }
export const NOTHING: Color = { lowest: 0, alpha: 0 }

/** Every name CSS knows, so that a misspelt one is refused as it is in a browser. */
const INK_NAMES = `
  aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood
  cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray
  darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen
  darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue
  firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew
  hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan
  lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray
  lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue
  mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred
  midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid
  palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple
  rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue
  slateblue slategray slategrey springgreen steelblue tan teal thistle tomato turquoise violet wheat whitesmoke
  yellow yellowgreen accentcolor accentcolortext activetext buttonborder buttonface buttontext canvastext
  fieldtext graytext highlight highlighttext linktext mark marktext selecteditem selecteditemtext visitedtext
  windowtext activeborder buttonhighlight buttonshadow captiontext inactiveborder inactivecaptiontext infotext
  menutext threeddarkshadow threedface threedhighlight threedlightshadow threedshadow windowframe`

/** White itself, and the surfaces of windows, which old files could name. CSS has since made all of them white. */
const PAPER_NAMES = `
  white canvas field window activecaption appworkspace background inactivecaption infobackground menu scrollbar`

const toNames = (list: string): readonly string[] => list.trim().split(/\s+/)

const NAMED: ReadonlyMap<string, Color> = new Map([
  ...toNames(INK_NAMES).map((name): [string, Color] => [name, INK]),
  ...toNames(PAPER_NAMES).map((name): [string, Color] => [name, PAPER]),
  ['snow', { lowest: WHITE_FROM, alpha: 1 }],
  ['transparent', NOTHING],
])

const HEX = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/
const FUNCTION = /^(rgba?|hsla?|hwb)\(([^()]*)\)$/
const AMOUNT = new RegExp(`^(${NUMBER})(%?)$`)
const HUE = new RegExp(`^(?:none|${NUMBER}(?:deg|grad|rad|turn)?)$`)

/** Notations for colours beyond the usual range of screens. */
const WIDE_GAMUT = /^(lab|lch|oklab|oklch|color)\(([^()]*)\)$/
/** From this lightness on, a grey is at least 250 in every channel. */
const WHITE_LIGHTNESS = 0.985

/** Colours made from other colours or by arithmetic. What they come to is not worked out. They are taken to show. */
const FORMULA =
  /^(?:color-mix|contrast-color|alpha)\(|^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\((?:\s*from\s|.*\b(?:calc|min|max|clamp)\()/s
/** One colour for bright and one for dark surroundings. Paper is bright. */
const LIGHT_DARK = /^light-dark\((.*)\)$/

/**
 * SVG 1.1 lets a colour profile follow the screen colour. The first group keeps a run of spaces from being
 * tried over and over.
 */
const PROFILE_SUFFIX = /(\S)\s+(?:icc-color|device-cmyk)\([^()]*\)$/

function readHex(text: string): Color {
  const digits = text.slice(1)
  const pairs = digits.length > 4 ? (digits.match(/../g) ?? []) : [...digits].map((digit) => digit + digit)
  const [red, green, blue, alpha = FULL] = pairs.map((pair) => Number.parseInt(pair, 16))
  return { lowest: Math.min(red, green, blue), alpha: alpha / FULL }
}

/** `whole` is what 100% stands for. NaN when the text is not a number or a percentage. */
function readAmount(text: string, whole: number): number {
  if (text === 'none') return 0
  const match = AMOUNT.exec(text)
  if (!match) return Number.NaN
  return match[2] ? (Number(match[1]) / 100) * whole : Number(match[1])
}

function lowestOfHsl(saturation: number, lightness: number): number {
  const spread = (1 - Math.abs(2 * lightness - 1)) * saturation
  return (lightness - spread / 2) * FULL
}

/** Whiteness and blackness that add up to more than everything are shared out as a grey. */
const lowestOfHwb = (white: number, black: number): number => (white / Math.max(1, white + black)) * FULL

function readFunction(name: string, args: string): Color | null {
  const parts = args.trim().split(/[\s,/]+/)
  if (parts.length < 3 || parts.length > 4) return null
  const [first, second, third] = parts
  const alpha = readAmount(parts[3] ?? '1', 1)
  if (name.startsWith('rgb')) {
    const lowest = Math.min(readAmount(first, FULL), readAmount(second, FULL), readAmount(third, FULL))
    return { lowest, alpha }
  }
  if (!HUE.test(first)) return null
  // These two write shares as percentages, so a bare 50 also means one half.
  const [share, otherShare] = [readAmount(second, 100) / 100, readAmount(third, 100) / 100]
  return { lowest: name === 'hwb' ? lowestOfHwb(share, otherShare) : lowestOfHsl(share, otherShare), alpha }
}

/** `color(display-p3 1 1 1)` gives the channels after the name of their space. The others start with a lightness. */
function readWideGamut(name: string, args: string): Color {
  const parts = args.trim().split(/[\s/]+/)
  const [first = '', second = '', third = '', opacity = '1'] = name === 'color' ? parts.slice(1) : parts
  const alpha = readAmount(opacity, 1)
  if (name === 'color') {
    const lowest = Math.min(readAmount(first, 1), readAmount(second, 1), readAmount(third, 1))
    return { lowest: lowest * FULL, alpha }
  }
  const fullLightness = name.startsWith('ok') ? 1 : 100
  const lightness = readAmount(first, fullLightness) / fullLightness
  const isGrey = readAmount(second, 1) === 0 && (name.endsWith('lch') || readAmount(third, 1) === 0)
  if (Number.isNaN(lightness)) return { lowest: Number.NaN, alpha }
  return { lowest: isGrey && lightness >= WHITE_LIGHTNESS ? FULL : 0, alpha }
}

const clamp = (value: number, most: number): number => Math.min(most, Math.max(0, value))

/** Null when the text is not a colour. `none` and `currentcolor` are paints and not colours. */
export function parseColor(text: string): Color | null {
  const value = text.trim().toLowerCase().replace(PROFILE_SUFFIX, '$1')
  const named = NAMED.get(value)
  if (named) return named
  if (HEX.test(value)) return readHex(value)
  if (value.endsWith(')') && FORMULA.test(value)) return INK
  const lightDark = LIGHT_DARK.exec(value)
  if (lightDark) return parseColor(splitOutside(lightDark[1], ',')[0] ?? '')
  const wide = WIDE_GAMUT.exec(value)
  const usual = FUNCTION.exec(value)
  const color = wide ? readWideGamut(wide[1], wide[2]) : usual && readFunction(usual[1], usual[2])
  if (!color || !Number.isFinite(color.lowest) || !Number.isFinite(color.alpha)) return null
  return { lowest: clamp(color.lowest, FULL), alpha: clamp(color.alpha, 1) }
}
