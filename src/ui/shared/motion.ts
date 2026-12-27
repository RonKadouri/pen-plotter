/** Pages are also written ahead of time, where there is nobody to ask. Nothing moves there anyway. */
export const prefersLessMotion = (): boolean => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
