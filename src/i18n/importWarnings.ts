import type { ImportWarning } from '../core/types'
import type { WarningCode } from '../import/svg/warnings'

interface WarningText {
  /** `{name}` is what the warning is about, with its count when there were several. */
  readonly sentences: Readonly<Record<WarningCode, string>>
  /** Plain words for the tags and attributes people meet most. */
  readonly names: Readonly<Record<string, string>>
  /** What to do about it, for the few cases with an easy answer. */
  readonly advice: Readonly<Record<string, string>>
}

const TEXT: WarningText = {
  sentences: {
    'unsupported-element': 'Not drawn: {name}.',
    'unsupported-attribute': 'Drawn without {name}.',
    'unsupported-css': 'Style that is not supported: {name}.',
    invisible: 'No line and no fill, so not drawn: {name}.',
    background: 'A white background behind the whole drawing was left out.',
    gradient: 'Filled evenly, without its gradient: {name}.',
    'white-area': 'White on white paper, so not drawn: {name}.',
    'white-line': 'White line over a dark area, which the pen draws in ink: {name}.',
    'off-page': 'Sticks out of the page of the file, and is drawn all the same: {name}.',
    'bad-path': 'Damaged shape data, drawn up to the damage: {name}.',
    'bad-value': 'Value in the file that makes no sense: {name}.',
    'missing-reference': 'Points to a part that is not in the file: {name}.',
    'external-reference': 'Points to another file, which was not loaded: {name}.',
  },
  names: {
    text: 'text',
    image: 'embedded picture',
    foreignObject: 'HTML content',
    'clip-path': 'clipping',
    mask: 'a mask',
    filter: 'an effect',
    'stroke-dasharray': 'dashes',
    'marker-start': 'the marker at the start of the line',
    'marker-mid': 'the marker along the line',
    'marker-end': 'the marker at the end of the line',
  },
  advice: { text: 'Convert it to outlines in your drawing app.' },
}

const own = (record: Readonly<Record<string, string>>, key: string): string | undefined => (Object.hasOwn(record, key) ? record[key] : undefined)

/** One import warning as a sentence. An unknown code still names what it is about. */
export function describeImportWarning({ code, detail, count }: ImportWarning): string {
  const { sentences, names, advice } = TEXT
  const name = `${own(names, detail) ?? detail}${count > 1 ? ` (${count})` : ''}`
  const sentence = (own(sentences, code) ?? sentences['unsupported-element']).replace('{name}', () => name)
  const help = code === 'unsupported-element' ? own(advice, detail) : undefined
  return help ? `${sentence} ${help}` : sentence
}
