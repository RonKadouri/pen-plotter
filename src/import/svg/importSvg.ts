import type { Drawing } from '../../core/types'
import { parseSvgDocument } from './document'
import { withinLimits } from './errors'
import { createStyles } from './style'
import { drawDocument } from './walk'
import { createWarningTally } from './warnings'

/**
 * Turns the text of an SVG file into pen lines in millimetres, y pointing down. Throws an `ImportError`
 * when the file cannot be read at all. Whatever is left out of the drawing is in its warnings.
 */
export function importSvg(text: string, name: string): Drawing {
  return withinLimits(() => {
    const root = parseSvgDocument(text)
    const { warn, list } = createWarningTally()
    const styles = createStyles(root)
    styles.problems.forEach(({ code, detail }) => warn(code, detail))
    const shapes = drawDocument(root, styles, warn)
    return { name, shapes, warnings: list() }
  })
}
