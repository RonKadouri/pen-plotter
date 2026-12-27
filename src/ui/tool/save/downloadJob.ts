import type { Printer } from '../../../core/printers'
import type { JobOutput } from '../../../pipeline'
import { downloadFile, downloadText } from '../downloadText'
import { drawPicture } from './drawPicture'
import type { FileFormat } from './fileFormat'

const PACKAGE_TYPE = 'application/vnd.ms-package.3dmanufacturing-3dmodel+xml'
/** As large as Bambu Studio makes them, pixels. */
const PICTURE_SIZE = 512
const SMALL_PICTURE_SIZE = 128

interface Download {
  readonly fileName: string
  readonly format: FileFormat
  /** What goes to the printer, already checked. */
  readonly file: JobOutput
  /** What the picture shows: a dry run draws nothing, so it shows the drawing itself. */
  readonly shown: JobOutput
  /** The whole bed, as Bambu Studio shows it. */
  readonly bed: Printer['bed']
  /** Asked again right before the download, because the package takes a moment to make. */
  readonly isWanted: () => boolean
}

/** Hands a checked file to the browser, in the format that was asked for. Resolves to false when it was called off. */
export async function downloadJob({ fileName, format, file, shown, bed, isWanted }: Download): Promise<boolean> {
  if (format === 'card') {
    downloadText(fileName, file.gcode)
    return true
  }
  const { bambuPackage } = await import('../../../bambu')
  const [picture, smallPicture] = await Promise.all([PICTURE_SIZE, SMALL_PICTURE_SIZE].map((size) => drawPicture(shown.toolpath, bed, size)))
  if (!isWanted()) return false
  const title = fileName.replace(/\..*$/, '')
  const content = bambuPackage({ title, gcode: file.gcode, seconds: file.toolpath.stats.seconds, picture, smallPicture })
  downloadFile(fileName, content, PACKAGE_TYPE)
  return true
}
