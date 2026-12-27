import { MAX_WAIT_SECONDS, PAUSE_SECONDS } from './limits'

/** What can be wrong with the wording of a line. */
export type WordingProblem =
  | 'command-not-allowed'
  | 'bad-syntax'
  | 'bad-parameter'
  | 'lower-case'
  | 'filament'
  | 'heating'
  | 'fan'
  | 'homing-partial'

/** A G0 or G1. What the line does not name is null. */
export interface MoveEffect {
  readonly kind: 'move'
  /** G0. */
  readonly rapid: boolean
  readonly x: number | null
  readonly y: number | null
  readonly z: number | null
  /** mm per minute, as written. */
  readonly feed: number | null
}

/** What the printer does when it reads the line. */
export type Effect = MoveEffect | { readonly kind: 'none' | 'units' | 'absolute' | 'home' | 'pause' }

export interface Line {
  /** On a refused line: as much as can be understood, so that later lines are still judged sensibly. */
  readonly effect: Effect
  readonly problems: readonly WordingProblem[]
}

interface Reading {
  readonly effect: Effect
  readonly problem: WordingProblem | null
}

const LINE_END = /\r\n|\n|\r/

/** Some printers only know commands in capitals, and would skip a lift or a pause without a word. */
const SMALL_LETTER = /[a-z]/

/** Space to tilde. Tabs, look-alike letters and other alphabets' digits are read differently by different programs. */
const PLAIN_TEXT = /^[ -~]*$/

/** Control characters and line separators: some readers end the line there, and the comment with it. */
const HIDDEN = /(?!\t)[\p{Cc}\p{Zl}\p{Zp}]/u

/** Printers keep a line in a small buffer and cut what does not fit. 96 bytes is a common size. */
const MAX_COMMAND_LENGTH = 96

const PLAIN_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/
const COMMAND_NAME = /^[GM]\d+(?:\.\d+)?/
const FILAMENT = /[ET]/
const FILAMENT_WORD = /^[ET]/
const WAIT = 'M400 S'

const NOTHING: Effect = { kind: 'none' }
const PAUSE: Effect = { kind: 'pause' }

/** Every accepted wording, apart from movements and timed waits. Anything not found here is refused. */
const ACCEPTED: ReadonlyMap<string, Effect> = new Map<string, Effect>([
  ['G21', { kind: 'units' }],
  ['G90', { kind: 'absolute' }],
  ['G28', { kind: 'home' }],
  ['M400', NOTHING],
  ['M400 U1', PAUSE],
  ['M104 S0', NOTHING],
  ['M140 S0', NOTHING],
  ['M106 S0', NOTHING],
  ['M106 P1 S0', NOTHING],
  ['M106 P2 S0', NOTHING],
  ['M106 P3 S0', NOTHING],
  ['M106 S0 P1', NOTHING],
  ['M106 S0 P2', NOTHING],
  ['M106 S0 P3', NOTHING],
])

/** What to report when a permitted command is worded in any other way. */
const MISUSE: ReadonlyMap<string, WordingProblem> = new Map<string, WordingProblem>([
  ['G0', 'bad-syntax'],
  ['G1', 'bad-syntax'],
  ['G21', 'bad-parameter'],
  ['G90', 'bad-parameter'],
  ['M400', 'bad-parameter'],
  ['G28', 'homing-partial'],
  ['M104', 'heating'],
  ['M140', 'heating'],
  ['M106', 'fan'],
])

export const splitLines = (text: string): readonly string[] => text.split(LINE_END)

/** Reads one line of the file. A line that is not plainly one permitted command has problems. */
export function readLine(raw: string): Line {
  const { command, comment } = splitComment(raw)
  const upper = command.toUpperCase()
  // E and T are left out, so that the rest is judged on its own and E is not also reported as an unknown parameter.
  const words = wordsOf(upper).filter((word) => !FILAMENT_WORD.test(word))
  const { effect, problem } = isPlain(command) ? readWords(words) : refuse(words)

  const problems: WordingProblem[] = []
  if (FILAMENT.test(upper)) problems.push('filament')
  if (problem !== null) problems.push(problem)
  // The other problems say more. This one is for a line that has nothing else wrong with it.
  if (problems.length === 0 && SMALL_LETTER.test(command)) problems.push('lower-case')
  if (HIDDEN.test(comment)) problems.push('bad-syntax')
  return { effect, problems }
}

function splitComment(raw: string): { readonly command: string; readonly comment: string } {
  const start = raw.indexOf(';')
  return start < 0 ? { command: raw, comment: '' } : { command: raw.slice(0, start), comment: raw.slice(start) }
}

/** What stands between spaces. A blank line has no words. */
const wordsOf = (command: string): readonly string[] => command.split(' ').filter((word) => word !== '')

/** Only plain text survives upper-casing unharmed: a long s, for one, would turn into S. */
const isPlain = (command: string): boolean =>
  PLAIN_TEXT.test(command) && command.trimEnd().length <= MAX_COMMAND_LENGTH

function readWords(words: readonly string[]): Reading {
  const [name] = words
  if (name === undefined) return { effect: NOTHING, problem: null }
  if (name === 'G0' || name === 'G1') return readMove(name === 'G0', words.slice(1))
  const wording = words.join(' ')
  const effect = ACCEPTED.get(wording) ?? readWait(wording)
  return effect === null ? refuse(words) : { effect, problem: null }
}

/** Names the rule a line breaks by the command it starts with, so `M104S200` counts as heating. */
function refuse([first = '']: readonly string[]): Reading {
  const name = COMMAND_NAME.exec(first)?.[0]
  if (name === undefined) return { effect: NOTHING, problem: 'bad-syntax' }
  return { effect: ACCEPTED.get(name) ?? NOTHING, problem: MISUSE.get(name) ?? 'command-not-allowed' }
}

function readWait(wording: string): Effect | null {
  if (!wording.startsWith(WAIT)) return null
  const seconds = readNumber(wording.slice(WAIT.length))
  if (seconds === null || seconds < 0 || seconds > MAX_WAIT_SECONDS) return null
  return seconds >= PAUSE_SECONDS ? PAUSE : NOTHING
}

function readMove(rapid: boolean, words: readonly string[]): Reading {
  const named: Record<string, number | null> = { X: null, Y: null, Z: null, F: null }
  let problem: WordingProblem | null = null
  for (const word of words) {
    const letter = word.charAt(0)
    const value = readNumber(word.slice(1))
    if (value === null) problem ??= 'bad-syntax'
    // A letter that is not on the list is undefined here, and one that was used before is a number.
    else if (named[letter] !== null) problem ??= 'bad-parameter'
    else named[letter] = value
  }
  return { effect: { kind: 'move', rapid, x: named.X, y: named.Y, z: named.Z, feed: named.F }, problem }
}

const readNumber = (text: string): number | null => (PLAIN_NUMBER.test(text) ? Number(text) : null)

const MAX_SHOWN = 60
const INVISIBLE = /(?! )[\p{C}\p{Z}]/gu

/** The command of a line for use in a message: short, with characters nobody can see made visible. */
export function showCommand(raw: string): string {
  const { command, comment } = splitComment(raw)
  const text = wordsOf(HIDDEN.test(comment) ? raw : command).join(' ')
  const shown = text.length > MAX_SHOWN ? `${text.slice(0, MAX_SHOWN)}…` : text
  return shown.replace(INVISIBLE, '\uFFFD')
}
