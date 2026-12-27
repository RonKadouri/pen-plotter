/** The public repository, once there is one. While it is null the page does not mention it. */
export const REPO_URL: string | null = null

/** The model files as they are, next to the page wherever it is served from. */
export const modelUrl = (file: string): string => `${import.meta.env.BASE_URL}models/${file}`
