/** The test ring that slides best in the mount, by its number of dots. */
export type RingDots = '1' | '2' | '3' | '4'

export const RING_DOTS: readonly RingDots[] = ['1', '2', '3', '4']
/** The size the carrier was designed in. */
export const DESIGNED_DOTS: RingDots = '2'

/** The carrier that is as wide as each ring, without the ending of the file. */
export const CARRIER_FILES: Readonly<Record<RingDots, string>> = {
  1: 'a1-mini-pen-carrier-1-dot',
  2: 'a1-mini-pen-carrier',
  3: 'a1-mini-pen-carrier-3-dots',
  4: 'a1-mini-pen-carrier-4-dots',
}
