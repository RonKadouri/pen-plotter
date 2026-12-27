import { describe, expect, test } from 'vitest'
import type { WarningCode } from '../import/svg/warnings'
import { describeImportWarning } from './importWarnings'

const CODES: readonly WarningCode[] = [
  'unsupported-element',
  'unsupported-attribute',
  'unsupported-css',
  'invisible',
  'background',
  'gradient',
  'white-area',
  'white-line',
  'off-page',
  'bad-path',
  'bad-value',
  'missing-reference',
  'external-reference',
]

describe('describeImportWarning', () => {
  test.each(CODES)('has a sentence for %s', (code) => {
    const warning = { code, detail: 'text', count: 2 }

    expect(describeImportWarning(warning)).toMatch(/^[A-Z][^{}]+\.$/)
  })

  test('names common elements in plain words and says how many there were', () => {
    expect(describeImportWarning({ code: 'unsupported-element', detail: 'text', count: 3 })).toBe('Not drawn: text (3). Convert it to outlines in your drawing app.')
  })

  test('keeps the tag of an element it has no word for', () => {
    expect(describeImportWarning({ code: 'unsupported-element', detail: 'video', count: 1 })).toContain('video')
  })

  test('says what a drawing lost when it is drawn without an effect', () => {
    expect(describeImportWarning({ code: 'unsupported-attribute', detail: 'clip-path', count: 2 })).toBe('Drawn without clipping (2).')
  })

  test('still says something about a code it does not know', () => {
    expect(describeImportWarning({ code: 'new-code', detail: 'thing', count: 1 })).toContain('thing')
  })
})
