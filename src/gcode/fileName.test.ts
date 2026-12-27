import { describe, expect, test } from 'vitest'
import { toFileName } from './fileName'

/** What a FAT32 card and the printer's screen can show, including the extension. */
const SAFE = /^[A-Za-z0-9_][A-Za-z0-9_-]*\.gcode$/
const MAX_LENGTH = 40

const HEBREW_LETTERS = Array.from('אבגדהוזחטיכלמנסעפצקרשת')

describe('toFileName', () => {
  test.each([
    ['cat.svg', 'cat.gcode'],
    ['My Cat_02.PNG', 'My-Cat_02.gcode'],
    ['scan.jpeg', 'scan.gcode'],
    ['no extension', 'no-extension.gcode'],
    ['logo v1.2.svg', 'logo-v1-2.gcode'],
    ['logo v1.2', 'logo-v1-2.gcode'],
    ['cat & dog (final).svg', 'cat-dog-final.gcode'],
    ['  spaces\u00a0 everywhere  .svg', 'spaces-everywhere.gcode'],
    ['caf\u00e9 \u00fcber.svg', 'cafe-uber.gcode'],
    ['-rf.svg', 'rf.gcode'],
    ['\uff23\uff21\uff34.svg', 'CAT.gcode'],
  ])('%j becomes %s', (name, fileName) => {
    expect(toFileName(name)).toBe(fileName)
  })

  test.each(['', '   ', '.svg', '...', '---', '!!!.png', '\u{1F58A}.svg', '\u5b57.svg', '\0\n\r'])(
    'falls back to drawing.gcode when nothing of %j is left',
    (name) => {
      expect(toFileName(name)).toBe('drawing.gcode')
    },
  )

  test.each([
    '../../etc/passwd',
    'C:\\Windows\\system32',
    'x\nM104 S250.svg',
    'a\0b.svg',
    '\u202Egvs.tac.svg',
    '<script>alert(1)</script>.svg',
    '%2e%2e%2f.svg',
    '\ud83d.svg',
    'a'.repeat(100_000),
    'ש'.repeat(500),
    `${'a'.repeat(33)} b.svg`,
    `${'- '.repeat(50_000)}x`,
  ])('is safe for a hostile name (%#)', (name) => {
    const fileName = toFileName(name)
    expect(fileName).toMatch(SAFE)
    expect(fileName).not.toMatch(/-\.gcode$/)
    expect(fileName.length).toBeLessThanOrEqual(MAX_LENGTH)
  })

  test.each(['con.svg', 'AUX.png', 'nul', 'com1.svg', 'LPT9.svg', 'נול.svg'])(
    'avoids %j, a name Windows keeps for devices',
    (name) => {
      expect(toFileName(name)).toMatch(/^drawing-\w+\.gcode$/)
    },
  )
})

describe('a Hebrew name', () => {
  test.each([
    ['חתול.svg', 'chtul.gcode'],
    ['יום הולדת 2.svg', 'yum-euldt-2.gcode'],
    ['שָׁלוֹם.svg', 'shlum.gcode'],
    ['\ufb2a\ufb35.svg', 'shu.gcode'],
  ])('%s becomes %s', (name, fileName) => {
    expect(toFileName(name)).toBe(fileName)
  })

  test('reads a final letter like the ordinary one', () => {
    expect(toFileName('ךםןףץ')).toBe(toFileName('כמנפצ'))
  })

  // Pairs that common spellings write the same way: sh for both "ש" and "סה", t for both "ט" and "ת".
  test.each([
    ['פרסה', 'פרש'],
    ['סהר', 'שר'],
    ['עט', 'עת'],
    ['מטה', 'מת'],
    ['מטס', 'מץ'],
    ['כלב', 'קלב'],
    ['חתול', 'כתול'],
  ])('%s and %s stay two different files', (one, other) => {
    expect(toFileName(one)).not.toBe(toFileName(other))
  })

  test('is unique for every combination of up to three letters, whatever the case', () => {
    const pairs = HEBREW_LETTERS.flatMap((a) => HEBREW_LETTERS.map((b) => a + b))
    const triples = pairs.flatMap((pair) => HEBREW_LETTERS.map((c) => pair + c))
    const names = [...HEBREW_LETTERS, ...pairs, ...triples]
    const fileNames = new Set(names.map((name) => toFileName(name).toLowerCase()))
    expect(fileNames.size).toBe(names.length)
  })
})
