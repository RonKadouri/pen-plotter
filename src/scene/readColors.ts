import type { SceneColors } from './lineMaterials'

const TOKENS = {
  paper: '--color-paper',
  plastic: '--color-plastic',
  shade: '--color-plastic-shade',
  line: '--color-ink',
  carrier: '--color-accent',
  carrierShade: '--color-accent-shade',
  pen: '--color-pen',
  penShade: '--color-pen-shade',
} as const satisfies Record<keyof SceneColors, string>

/** The page's own colours as the browser paints them, so the scene's paper and the page's paper are one. */
export function readSceneColors(element: Element): SceneColors {
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('This browser has no 2D canvas')
  const style = getComputedStyle(element)
  const read = (token: string): string => {
    context.fillStyle = style.getPropertyValue(token)
    context.fillRect(0, 0, 1, 1)
    const [red = 0, green = 0, blue = 0] = context.getImageData(0, 0, 1, 1).data
    return `#${[red, green, blue].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
  }
  return {
    paper: read(TOKENS.paper),
    plastic: read(TOKENS.plastic),
    shade: read(TOKENS.shade),
    line: read(TOKENS.line),
    carrier: read(TOKENS.carrier),
    carrierShade: read(TOKENS.carrierShade),
    pen: read(TOKENS.pen),
    penShade: read(TOKENS.penShade),
  }
}
