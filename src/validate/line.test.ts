import { describe, expect, test } from 'vitest'
import { readLine, showCommand, splitLines } from './line'

const move = (values: Readonly<Record<string, number | boolean>>) => ({
  kind: 'move',
  rapid: false,
  x: null,
  y: null,
  z: null,
  feed: null,
  ...values,
})

describe('splitLines', () => {
  test('ends a line at LF, CRLF and a lone CR alike', () => {
    expect(splitLines('G21\nG90\r\nG28\rM400')).toEqual(['G21', 'G90', 'G28', 'M400'])
  })
})

describe('a plain line', () => {
  test('is read without its comment', () => {
    expect(readLine('G1 Y95.73 Z10 F600       ; press, tip stays in place')).toEqual({
      effect: move({ y: 95.73, z: 10, feed: 600 }),
      problems: [],
    })
  })

  test.each(['g0 x60 y95 f6000', 'G0 x60 Y95 F6000', 'G0 X60 Y95 f6000'])('is refused with a small letter, which some printers skip, and still understood: %s', (raw) => {
    expect(readLine(raw)).toEqual({ effect: move({ rapid: true, x: 60, y: 95, feed: 6000 }), problems: ['lower-case'] })
  })

  test('is not refused for the small letters in its comment', () => {
    expect(readLine('G21 ; g1 z0 in small letters')).toEqual({ effect: { kind: 'units' }, problems: [] })
  })

  test('may be indented and spaced out', () => {
    expect(readLine('  G1   X60  F600  ')).toMatchObject({ effect: move({ x: 60, feed: 600 }), problems: [] })
  })

  test('may hold a negative number', () => {
    expect(readLine('G1 X-0.5')).toMatchObject({ effect: move({ x: -0.5 }), problems: [] })
  })

  test.each(['', '   ', '; G28', '   ; M104 S200', ';;; שלום', '; \u200Fשלום\u200E'])(
    'with nothing to do is skipped: "%s"',
    (raw) => {
      expect(readLine(raw)).toEqual({ effect: { kind: 'none' }, problems: [] })
    },
  )

  test.each([
    ['G21', 'units'],
    ['G90', 'absolute'],
    ['G28', 'home'],
    ['M400 U1', 'pause'],
    ['M400 S60', 'pause'],
    ['M400 S60.5', 'pause'],
    ['M400 S86400', 'pause'],
    ['M400 S59.9', 'none'],
    ['M400 S0', 'none'],
    ['M400', 'none'],
    ['M104 S0', 'none'],
    ['M140 S0', 'none'],
    ['M106 S0', 'none'],
    ['M106 P1 S0', 'none'],
    ['M106 P2 S0', 'none'],
    ['M106 P3 S0', 'none'],
    ['M106 S0 P1', 'none'],
    ['M106 S0 P2', 'none'],
    ['M106 S0 P3', 'none'],
  ])('%s is allowed and has the effect "%s"', (raw, kind) => {
    expect(readLine(raw)).toEqual({ effect: { kind }, problems: [] })
  })
})

describe('a line that is refused', () => {
  const problemsOf = (raw: string): readonly string[] => readLine(raw).problems

  test.each([
    'G91',
    'G92 X0',
    'G01 X60',
    'G00 X60',
    'G28.1',
    'G2 X5 I2',
    'G280',
    'M109 S0',
    'M1040',
    'M84',
    'G29.2 S0',
  ])('because the command is not on the list: %s', (raw) => {
    expect(problemsOf(raw)).toEqual(['command-not-allowed'])
  })

  test.each([
    ['a space inside a number', 'G1 X6 0'],
    ['a space before the number', 'G1 X 60'],
    ['no number', 'G1 X'],
    ['two decimal points', 'G1 X1.5.2'],
    ['a decimal comma', 'G1 X1,5'],
    ['nothing before the point', 'G1 X.5'],
    ['nothing after the point', 'G1 X5.'],
    ['a plus sign', 'G1 X+5'],
    ['two signs', 'G1 X--5'],
    ['a leading zero, which some readers take for octal', 'G1 X060'],
    ['a hexadecimal number', 'G1 X0x10'],
    ['no spaces', 'G1X60Y95F600'],
    ['no spaces in a quick move', 'G0X60'],
    ['a space inside the command', 'G 1 X60'],
    ['a tab', 'G1\tX60'],
    ['a no-break space', 'G1\u00A0X60'],
    ['a byte order mark', '\uFEFFG21'],
    ['a zero-width space', 'G1 X6\u200B0'],
    ['Arabic digits', 'G1 X\u0666\u0660'],
    ['full-width digits', 'G1 X\uFF16\uFF10'],
    ['a Cyrillic letter that looks like X', 'G1 \u042560'],
    ['a Greek question mark that looks like a semicolon', 'G1 X60 \u037E up'],
    ['a comment in parentheses', 'G1 X60 (up)'],
    ['a line number', 'N10 G1 X60'],
    ['a checksum', 'G1 X60*71'],
    ['no command', 'X60 Y95'],
    ['a program marker', '%'],
    ['a skip marker', '/G1 X60'],
    ['a placeholder nobody filled in', 'G1 Z{drawZ} F600'],
  ])('because it is not one plain command: %s', (_name, raw) => {
    expect(problemsOf(raw)).toEqual(['bad-syntax'])
  })

  test.each([
    ['a repeated parameter', 'G1 X5 X60'],
    ['an unknown parameter', 'G1 X5 I2'],
    ['a second command', 'G1 X5 G28'],
    ['two commands that are fine on their own', 'G90 G21'],
    ['a parameter on a command that takes none', 'G21 S1'],
    ['another kind of pause', 'M400 U2'],
    ['a pause that is also a wait', 'M400 U1 S60'],
    ['a wait with no length', 'M400 S'],
    ['a negative wait', 'M400 S-60'],
    ['a wait of more than a day', 'M400 S86401'],
    ['a wait in milliseconds', 'M400 P60000'],
  ])('because of %s', (_name, raw) => {
    expect(problemsOf(raw)).toEqual(['bad-parameter'])
  })

  test.each([
    'M104',
    'M104 S200',
    'M104S200',
    'M104S0',
    'm140 s60',
    'M140 S0 S60',
    'M104 S0 P1',
    'M104 S0.5',
    'M104 S-1',
    'M104 S2 00',
    'M104 S\uFF10',
  ])('because a heater may only get S0: %s', (raw) => {
    expect(problemsOf(raw)).toEqual(['heating'])
  })

  test.each(['M106', 'M106 P1', 'M106 S255', 'M106 P1 S0.4', 'M106 P4 S0', 'M106 P1 P2 S0', 'M106S0', 'M106 S0 S255'])(
    'because the fan may only get S0: %s',
    (raw) => {
      expect(problemsOf(raw)).toEqual(['fan'])
    },
  )

  test.each(['G28 X', 'G28 X0 Y0', 'G28X', 'G28 W', 'G28 Z0'])('because homing takes no parameters: %s', (raw) => {
    expect(readLine(raw)).toMatchObject({ effect: { kind: 'home' }, problems: ['homing-partial'] })
  })
})

describe('E and T', () => {
  test.each(['G1 X90 E5 F600', 'G1 X90 E', 'G1 e-2', 'T0', 't1', 'M400 T1', 'M104 S0 T0'])(
    'are refused as filament and nothing else: %s',
    (raw) => {
      expect(readLine(raw).problems).toEqual(['filament'])
    },
  )

  test.each([
    ['an exponent', 'G1 X1e2', ['filament', 'bad-syntax']],
    ['a placeholder nobody filled in', 'G1 Z{contactZ}', ['filament', 'bad-syntax']],
    ['a command that is not allowed either', 'G92 E0', ['filament', 'command-not-allowed']],
    ['a heater', 'M104 S200 T0', ['filament', 'heating']],
  ])('do not hide another problem on the line: %s', (_name, raw, problems) => {
    expect(readLine(raw).problems).toEqual(problems)
  })

  test('are harmless in a comment', () => {
    expect(readLine('G1 X90 ; to the edge').problems).toEqual([])
  })
})

describe('text that hides something', () => {
  test('a letter that only becomes S in upper case is not an S', () => {
    expect(readLine('M400 \u017F60')).toMatchObject({ effect: { kind: 'none' }, problems: ['bad-parameter'] })
  })

  test.each([
    ['NUL, where some readers stop', '; a\u0000b'],
    ['a vertical tab', '; a\u000Bb'],
    ['a form feed', '; a\u000Cb'],
    ['a next-line character', '; a\u0085b'],
    ['a line separator', '; a\u2028M104 S200'],
    ['a paragraph separator', 'G1 X5 ; a\u2029b'],
  ])('%s is refused even in a comment', (_name, raw) => {
    expect(readLine(raw).problems).toEqual(['bad-syntax'])
  })

  test('a tab in a comment is fine', () => {
    expect(readLine('G21 ;\tmm').problems).toEqual([])
  })

  test('a command longer than a printer keeps in memory is refused', () => {
    expect(readLine('G1 Z16 F600'.padStart(96)).problems).toEqual([])
    expect(readLine('G1 Z16 F600'.padStart(97)).problems).toEqual(['bad-syntax'])
    expect(readLine(`G1${' '.repeat(90)}Z16 F600`).problems).toEqual(['bad-syntax'])
  })

  test('spaces after the command do not count towards its length, nor does the comment', () => {
    expect(readLine(`G1 Z16 F600${' '.repeat(100)}; ${'pen up '.repeat(30)}`).problems).toEqual([])
  })
})

describe('what is still understood on a refused line', () => {
  test('the good parameters of a movement', () => {
    expect(readLine('G1 X60 Y95 E5 Q1 F600').effect).toEqual(move({ x: 60, y: 95, feed: 600 }))
  })

  test('the first of two repeated parameters', () => {
    expect(readLine('G1 Z30 Z9').effect).toEqual(move({ z: 30 }))
  })
})

describe('showCommand', () => {
  test('gives the command without its comment and extra spaces', () => {
    expect(showCommand('  M104   S200   ; hot')).toBe('M104 S200')
  })

  test('marks characters nobody can see', () => {
    expect(showCommand('\uFEFFG1\tX6\u200B0\u00A0')).toBe('\uFFFDG1\uFFFDX6\uFFFD0\uFFFD')
  })

  test('includes the comment when that is where something hides', () => {
    expect(showCommand('G21 ; a\u2028M104 S200')).toBe('G21 ; a\uFFFDM104 S200')
  })

  test('cuts a long line short', () => {
    expect(showCommand(`G1 ${'9'.repeat(500)}`)).toBe(`G1 ${'9'.repeat(57)}…`)
    expect(showCommand(`G1 ${'9'.repeat(57)}`)).toBe(`G1 ${'9'.repeat(57)}`)
  })
})
