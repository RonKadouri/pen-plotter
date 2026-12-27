/**
 * Turns the drawings of the plotter_content folder into the site's own artwork:
 * one ink, one orange, and nothing in the files but the lines.
 * The carrier in them is an older one: run scripts/build-kit.mjs afterwards, which draws the new one.
 * Usage: node scripts/build-art.mjs <plotter_content folder> [plotter_model_page folder]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import svgpath from 'svgpath'

const [, , source, modelPage] = process.argv
if (!source) throw new Error('Say where the plotter_content folder is')

const ART = join(import.meta.dirname, '../src/art')
const PATTERNS = join(import.meta.dirname, '../src/patterns')

const INK = '#141414'
const COLORS = {
  '#18202b': INK, // outlines
  '#1b2430': INK, // line drawings
  '#ffffff': '#fafafa', // the mount
  '#dfe5ec': '#cbcbcb',
  '#ff6b3d': '#f04e00', // the carrier
  '#e24d20': '#c23f00',
  '#9aa4b2': '#8a8a8a', // helper lines
  '#2474d6': '#f04e00', // dimensions
}
const PEN = { '#2f7df0': '#3d3d3d', '#1b5fc6': '#1f1f1f' }
const PEN_LINE = { '#2f7df0': INK }

const recolor = (svg, colors) => Object.entries(colors).reduce((text, [from, to]) => text.replaceAll(from, to), svg)
const shorten = (d, digits) => svgpath(d).rel().round(digits).toString()
const compact = (svg, digits) =>
  svg
    .replace(/<metadata>[\s\S]*?<\/metadata>/, '')
    .replace(/<title>[\s\S]*?<\/title>/, '')
    .replace(/ xmlns:c2pa="[^"]*"/, '')
    .replace(/>\s+</g, '><')
    .replace(/ d="([^"]*)"/g, (_, d) => ` d="${shorten(d, digits)}"`)
    .trim()

const read = (path) => readFileSync(join(source, path), 'utf8')
const save = (folder, name, text) => {
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, name), text)
}

const ILLUSTRATIONS = { mount: 'color_mount', pen: 'color_pen' }
for (const [name, file] of Object.entries(ILLUSTRATIONS)) save(ART, `${name}.svg`, compact(recolor(read(`illustrations/${file}.svg`), { ...COLORS, ...PEN }), 2))

const DRAWINGS = { blueprint: 'mount_blueprint' }
for (const [name, file] of Object.entries(DRAWINGS)) save(ART, `${name}.svg`, compact(recolor(read(`line_drawings/${file}.svg`), { ...COLORS, ...PEN_LINE }), 2))

/** The kit in layers, so the carrier can slide into the sleeve: from the loop in which it does. */
const loop = compact(recolor(read('animations/assemble_loop.svg'), { ...COLORS, ...PEN }), 2)
const inner = (tag) => [...loop.matchAll(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))].map(([, content]) => content.replace(/<animateTransform[^>]*\/>/, ''))
const pathsOf = (text) => [...text.matchAll(/<path([^>]*)\/>/g)].map(([, attributes]) => ({ fill: /fill="([^"]*)"/.exec(attributes)?.[1] ?? 'none', d: / d="([^"]*)"/.exec(attributes)?.[1] ?? '' }))
const [behind = '', front = '', above = ''] = inner('g')
const flat = loop.replace(/<clipPath[\s\S]*?<\/clipPath>/, '').replace(/<g[\s\S]*?<\/g>/g, '|')
const [back = '', , edge = ''] = flat.split('|')
save(ART, 'kit.json', JSON.stringify({ clip: pathsOf(inner('clipPath')[0] ?? '')[0]?.d, back: pathsOf(back), behind: pathsOf(behind), front: pathsOf(front), edge: pathsOf(edge), above: pathsOf(above) }))

const PATTERN_FILES = {
  contours: 'contours', cubes: 'cubes', flower: 'flower', guilloche: 'guilloche', hilbert: 'hilbert', labyrinth: 'labyrinth', lissajous: 'lissajous',
  mountains: 'mountains', ripples: 'ripples', spirograph: 'spirograph', sunflower: 'sunflower', twist: 'twist', 'wave-lines': 'waves',
}
for (const [name, file] of Object.entries(PATTERN_FILES)) save(PATTERNS, `${name}.svg`, compact(recolor(read(`patterns/${file}.svg`), PEN_LINE), 2))

/** The pictures of the model page. They come in the site's ink already, with an orange of their own. */
const MODEL_COLORS = { '#c66428': '#f04e00', '#a84f1b': '#c23f00', '#ffffff': '#fafafa', '#d9dadb': '#cbcbcb', '#2e2e2e': '#3d3d3d' }
const MODEL_PICTURES = ['bore', 'exploded', 'grip', 'hero', 'hooks', 'lean', 'plate', 'rings', 'seat', 'weight']
/** The page names the three parts itself, and larger than a label can be on a phone. */
const withoutLabels = (svg) => svg.replace(/<path[^>]*\/><text[^>]*>[^<]*<\/text>/g, '')
const readable = (svg) => svg.replaceAll('font-size="20"', 'font-size="30"')
/** The two side views stand in wide margins that would make them small in their cells. */
const closer = (svg) => readable(svg).replace(/viewBox="[^"]*"/, 'viewBox="-420 -560 600 690"')
const FINISH = { exploded: withoutLabels, plate: readable, seat: readable, lean: closer, weight: closer }
if (modelPage) {
  for (const name of MODEL_PICTURES) {
    const svg = readFileSync(join(modelPage, `model_${name}.svg`), 'utf8')
    save(join(ART, 'model'), `${name}.svg`, compact((FINISH[name] ?? ((same) => same))(recolor(svg, MODEL_COLORS)), 1))
  }
}
