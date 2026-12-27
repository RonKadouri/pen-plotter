// Writes every page of the built site with its content already in it, so it can be read before any script runs.
// Runs after `vite build`: node scripts/prerender.mjs
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'vite'

const SITE = 'dist'
/** Under node_modules, so that React is found from there. */
const WORK = 'node_modules/.prerender'

await build({ logLevel: 'warn', build: { ssr: 'src/prerender/index.tsx', outDir: WORK, emptyOutDir: true, copyPublicDir: false } })
const { builtFiles } = await import(pathToFileURL(resolve(WORK, 'index.js')).href)

const files = builtFiles(await readFile(join(SITE, 'index.html'), 'utf8'))
for (const { file, text } of files) {
  const path = join(SITE, file)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, text)
}
await rm(WORK, { recursive: true, force: true })
console.log(`Wrote ${files.map(({ file }) => file).join(', ')}`)
