/** The printers a file can be made for. Lengths in millimetres, from Bambu Studio's own profiles. */
export const PRINTER_IDS = ['a1-mini', 'a1'] as const

export type PrinterId = (typeof PRINTER_IDS)[number]

export interface Printer {
  /** As it stands in the file. */
  readonly name: string
  readonly bed: { readonly x: number; readonly y: number }
  /** The highest the nozzle goes. */
  readonly height: number
  /** The largest sheet: as wide as the bed, so that the clips reach it, and as deep as the pen reaches. */
  readonly fullSheet: { readonly width: number; readonly height: number }
  /** The mount was designed on it. On any other printer the fit is only expected. */
  readonly isDesignedFor: boolean
}

/** How close to the left and right edges of the bed the tip may come, mm. Clips hold the sheet there. */
export const CLIP_MARGIN = 10

export const PRINTERS: Readonly<Record<PrinterId, Printer>> = {
  'a1-mini': { name: 'Bambu Lab A1 mini', bed: { x: 180, y: 180 }, height: 180, fullSheet: { width: 180, height: 164 }, isDesignedFor: true },
  a1: { name: 'Bambu Lab A1', bed: { x: 256, y: 256 }, height: 256, fullSheet: { width: 256, height: 240 }, isDesignedFor: false },
}
