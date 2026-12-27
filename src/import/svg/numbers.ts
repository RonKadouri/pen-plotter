/**
 * A number as SVG writes it. Browsers refuse the form `5.`, but SVG 1.1 allowed it and
 * its meaning is not in doubt, so it is read rather than losing the rest of a drawing.
 */
export const NUMBER = String.raw`[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?`

/**
 * A number in a list, as the first group. `25e+` is a number cut short, and taking it for 25 would be a guess.
 * The lookahead keeps the expression from settling for the 2 instead.
 */
export const LISTED_NUMBER = String.raw`(?=(${NUMBER}))\1(?![eE])`

/** The five characters SVG counts as white space. */
export const SPACE = String.raw`[\t\n\f\r ]`

const ITEM = new RegExp(`${LISTED_NUMBER}${SPACE}*(,?)${SPACE}*`, 'y')

export interface NumberList {
  readonly numbers: readonly number[]
  /** False when reading stopped at something that is not a number. */
  readonly isComplete: boolean
}

/** Reads numbers separated by spaces and single commas, up to the first thing that does not fit. */
export function readNumbers(text: string): NumberList {
  const list = text.trim()
  const numbers: number[] = []
  let position = 0
  let isExpectingMore = false
  while (position < list.length) {
    ITEM.lastIndex = position
    const match = ITEM.exec(list)
    const value = match ? Number(match[1]) : Number.NaN
    if (!match || !Number.isFinite(value)) return { numbers, isComplete: false }
    numbers.push(value)
    isExpectingMore = match[2] === ','
    position = ITEM.lastIndex
  }
  return { numbers, isComplete: !isExpectingMore }
}
