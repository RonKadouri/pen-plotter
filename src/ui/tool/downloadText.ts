/** The browser has to start reading before the address goes away, ms. */
const KEEP_FOR = 10_000

/** Saves a file through the browser's own download. */
export function downloadFile(name: string, content: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = Object.assign(document.createElement('a'), { href: url, download: name })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), KEEP_FOR)
}

export const downloadText = (name: string, text: string, type = 'text/plain'): void => downloadFile(name, text, type)
