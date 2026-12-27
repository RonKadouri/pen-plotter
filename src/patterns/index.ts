/** Drawings that come with the site as SVG files, each a square sheet of single lines. */
export const PATTERN_IDS = [
  'contours',
  'guilloche',
  'cubes',
  'sunflower',
  'flower',
  'twist',
  'labyrinth',
  'mountains',
  'spirograph',
  'hilbert',
  'ripples',
  'wave-lines',
  'lissajous',
] as const
export type PatternId = (typeof PATTERN_IDS)[number]

export interface Pattern {
  readonly id: PatternId
  readonly url: string
}

/** Width and height of every pattern, mm. */
export const PATTERN_SIZE = 150

/** Always as files: the tool fetches them, which some sites forbid for an address with the data in it. */
const FILES = import.meta.glob<string>('./*.svg', { query: '?no-inline', import: 'default', eager: true })

const urlOf = (id: PatternId): string => {
  const url = FILES[`./${id}.svg`]
  if (!url) throw new Error(`There is no pattern file for ${id}`)
  return url
}

export const PATTERNS: readonly Pattern[] = PATTERN_IDS.map((id) => ({ id, url: urlOf(id) }))

export const findPattern = (id: string | null): Pattern | null => PATTERNS.find((pattern) => pattern.id === id) ?? null
