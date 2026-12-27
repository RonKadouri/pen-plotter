/** How a file gets to the printer: on the microSD card, or over the network from Bambu Studio. */
export type FileFormat = 'card' | 'bambu'

const PACKAGE_EXTENSION = '.3mf'

/** Bambu Studio tells a sliced plate from a model by the two endings together, as in `moons.gcode.3mf`. */
export const nameInFormat = (fileName: string, format: FileFormat): string =>
  format === 'bambu' ? fileName + PACKAGE_EXTENSION : fileName
