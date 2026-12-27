import { describe, expect, test } from 'vitest'
import { findOutside, parseDeclarations, parseStyleSheet, splitOutside } from './css'

/** The rules of a sheet in a short form: `selector` to `name:value` pairs. */
const rulesOf = (text: string): readonly (readonly [string, string])[] =>
  parseStyleSheet(text).rules.map(({ selector, declarations }) => [
    selector,
    declarations.map(({ name, value, isImportant }) => `${name}:${value}${isImportant ? '!' : ''}`).join(';'),
  ])

describe('splitting', () => {
  test('ignores separators inside strings, brackets and escapes', () => {
    expect(splitOutside('a:url(x;y);b:";";c:[;];d\\;e;f', ';')).toEqual(['a:url(x;y)', 'b:";"', 'c:[;]', 'd\\;e', 'f'])
    expect(splitOutside(`a:'it\\'s;';b`, ';')).toEqual([`a:'it\\'s;'`, 'b'])
  })

  test('treats an unclosed string or bracket as running to the end', () => {
    expect(splitOutside('a:"x;y', ';')).toEqual(['a:"x;y'])
    expect(splitOutside('a:(x;y', ';')).toEqual(['a:(x;y'])
  })

  test('finds the bracket that closes the one before it', () => {
    expect(findOutside('(a(b)c)d', ')', 1)).toBe(6)
    expect(findOutside('abc', ')')).toBe(3)
  })
})

describe('parseDeclarations', () => {
  test('reads names in lower case and values as written', () => {
    expect(parseDeclarations(' FILL : Red ; stroke:#000 ')).toEqual([
      { name: 'fill', value: 'Red', isImportant: false },
      { name: 'stroke', value: '#000', isImportant: false },
    ])
  })

  test('sees !important in all its spellings', () => {
    expect(parseDeclarations('fill:red!important;stroke:blue ! IMPORTANT')).toEqual([
      { name: 'fill', value: 'red', isImportant: true },
      { name: 'stroke', value: 'blue', isImportant: true },
    ])
  })

  test('keeps the case of custom properties', () => {
    expect(parseDeclarations('--Main:red')).toEqual([{ name: '--Main', value: 'red', isImportant: false }])
  })

  test('steps over comments, but not inside strings', () => {
    expect(parseDeclarations('/* a;b:c */fill:/**/red;content:"/* no */"')).toEqual([
      { name: 'fill', value: 'red', isImportant: false },
      { name: 'content', value: '"/* no */"', isImportant: false },
    ])
  })

  test('knows an escaped quote from one that opens a string', () => {
    expect(parseDeclarations('a:\\"/* x */;fill:red')).toEqual([
      { name: 'a', value: '\\"', isImportant: false },
      { name: 'fill', value: 'red', isImportant: false },
    ])
  })

  test('takes no longer for each quote the more of them there are', () => {
    const start = performance.now()
    parseDeclarations(`fill:red;/**/${'\\"'.repeat(500_000)}`)
    // Reading to the end anew at every quote would take minutes.
    expect(performance.now() - start).toBeLessThan(2000)
  })

  test('keeps a data address in one piece', () => {
    expect(parseDeclarations('fill:url(data:image/png;base64,AA==);stroke:red').map(({ name }) => name)).toEqual([
      'fill',
      'stroke',
    ])
  })

  test('drops what is not a declaration', () => {
    expect(parseDeclarations(';;fill;:red;stroke:;12:3')).toEqual([])
  })
})

describe('parseStyleSheet', () => {
  test('reads the classes Illustrator writes', () => {
    const text = '\n\t.st0{fill:none;stroke:#000000;stroke-miterlimit:10;}\n\t.st1,.st2{fill:#FFFFFF;}\n'
    expect(rulesOf(text)).toEqual([
      ['.st0', 'fill:none;stroke:#000000;stroke-miterlimit:10'],
      ['.st1,.st2', 'fill:#FFFFFF'],
    ])
  })

  test('is not confused by braces in strings and comments', () => {
    expect(rulesOf('.a{content:"}";fill:red}/* .b{ */.c{fill:blue}')).toEqual([
      ['.a', 'content:"}";fill:red'],
      ['.c', 'fill:blue'],
    ])
  })

  test('ends a string that nobody closed with its line, so that the rules after it still count', () => {
    expect(rulesOf('.a{content:"x\n;fill:red} /* " */ .b{fill:blue}')).toEqual([
      ['.a', 'content:"x;fill:red'],
      ['.b', 'fill:blue'],
    ])
    expect(rulesOf('.a{content:"x\\\n;y";fill:red}')).toEqual([['.a', 'content:"x\\\n;y";fill:red']])
  })

  test('closes the last rule by itself when the text ends early', () => {
    expect(rulesOf('.a{fill:red')).toEqual([['.a', 'fill:red']])
    expect(rulesOf('.a{fill:red} .b')).toEqual([['.a', 'fill:red']])
  })

  test('skips the comment marks that hid styles from old browsers', () => {
    expect(rulesOf('<!-- .a{fill:red} -->')).toEqual([['.a', 'fill:red']])
  })

  test.each(['@media all', '@media screen', '@media only screen', '@media print, screen', '@media (prefers-color-scheme: light)'])(
    'applies %s',
    (condition) => {
      const sheet = parseStyleSheet(`${condition}{.a{fill:red}}.b{fill:blue}`)
      expect(sheet.rules.map(({ selector }) => selector)).toEqual(['.a', '.b'])
      expect(sheet.unsupported).toEqual([])
    },
  )

  test.each(['@media print', '@media (prefers-color-scheme: dark)', '@media screen and (prefers-color-scheme:dark)'])(
    'rightly leaves out %s without a word',
    (condition) => {
      const sheet = parseStyleSheet(`${condition}{.a{fill:red}}.b{fill:blue}`)
      expect(sheet.rules.map(({ selector }) => selector)).toEqual(['.b'])
      expect(sheet.unsupported).toEqual([])
    },
  )

  test('reports what it leaves out and may matter', () => {
    const sheet = parseStyleSheet(`
      @import url("fonts.css");
      @media (min-width: 100px) { .a { fill: red } }
      @supports (fill: red) { .a { fill: red } }
      @keyframes spin { from { opacity: 0 } to { opacity: 1 } }
      .b { fill: blue; &:hover { fill: red } }
    `)
    expect(sheet.unsupported).toEqual(['@import', '@media', '@supports', '@keyframes', 'nesting'])
    expect(sheet.rules.map(({ selector }) => selector)).toEqual(['.b'])
  })

  test('follows media queries inside each other, but not without end', () => {
    const nested = (depth: number) => parseStyleSheet(`${'@media all{'.repeat(depth)}.a{fill:red}${'}'.repeat(depth)}`)
    expect(nested(3)).toMatchObject({ rules: [{ selector: '.a' }], unsupported: [] })
    expect(nested(1000)).toEqual({ rules: [], unsupported: ['@media'] })
  })

  test('ignores rules that cannot change a line', () => {
    const sheet = parseStyleSheet('@charset "utf-8";@namespace svg url(x);@font-face{font-family:a;src:url(b)}.a{fill:red}')
    expect(sheet.unsupported).toEqual([])
    expect(sheet.rules).toHaveLength(1)
  })
})
