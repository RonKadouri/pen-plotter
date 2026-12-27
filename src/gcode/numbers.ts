/** The file's resolution, 0.01 mm. */
const DECIMALS = 2
const PLAIN_DECIMAL = /^-?\d+\.\d+$/

/** Throws on a value with no plain decimal form (NaN, infinity, 1e21), so none can reach the printer. */
export function roundToHundredth(value: number): number {
  const digits = value.toFixed(DECIMALS)
  if (!PLAIN_DECIMAL.test(digits)) throw new RangeError(`Not a number the printer can use: ${value}`)
  // Adding 0 turns -0 into 0.
  return Number(digits) + 0
}

const SECONDS_PER_MINUTE = 60

/** The shortest plain spelling: no trailing zeros, no "-0", and no exponent, whose "e" reads as filament. */
export const formatNumber = (value: number): string => String(roundToHundredth(value))

/** G-code counts speed in mm per minute. */
export const formatSpeed = (mmPerSecond: number): string => formatNumber(mmPerSecond * SECONDS_PER_MINUTE)
