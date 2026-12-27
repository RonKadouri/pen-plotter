/** Stops a bad setting where it enters, before it turns into an endless loop or an empty drawing. NaN never passes. */
export function requireAtLeast(name: string, value: number, minimum: number): void {
  if (value >= minimum && value < Infinity) return
  throw new RangeError(`${name} must be a number of at least ${minimum}, got ${value}`)
}
