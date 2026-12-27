export interface NumberedLine {
  readonly number: number
  readonly text: string
}

/** `count` lines with the given one near the middle, or the opening of the file when there is none. */
export function excerpt(lines: readonly string[], focus: number | null, count: number): readonly NumberedLine[] {
  const middle = focus ?? lines.findIndex((line) => line.startsWith('M400 U1')) + 1
  const first = Math.max(0, Math.min(lines.length - count, middle - Math.ceil(count / 2)))
  return lines.slice(first, first + count).map((text, i) => ({ number: first + i + 1, text }))
}
