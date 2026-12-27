import { useEffect, useState } from 'react'

/** Longer than the time between the two clicks of a double click, ms. */
export const REST = 500

/**
 * True for a moment after `value` changes. The save button of the dialog lies right over those of the page, so without
 * a rest the second click of a double click would press the button that has just come into its place.
 */
export function useRest(value: unknown): boolean {
  const [rested, setRested] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setRested(value), REST)
    return () => clearTimeout(timer)
  }, [value])
  return rested !== value
}
