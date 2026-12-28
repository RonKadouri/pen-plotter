/** The branch with the source. The repository's main branch holds the built site. */
export const SOURCE_URL = 'https://github.com/RonKadouri/pen-plotter/tree/source'

/** Where someone who likes the project can send its maker something. */
export const SUPPORT_URL = 'https://paypal.me/RKadouri'

/** The model files as they are, next to the page wherever it is served from. */
export const modelUrl = (file: string): string => `${import.meta.env.BASE_URL}models/${file}`
