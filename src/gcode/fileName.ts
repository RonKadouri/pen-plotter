const FALLBACK = 'drawing'
const EXTENSION = '.gcode'
/** Includes the extension. */
const MAX_LENGTH = 40

/**
 * A `c` only ever starts a pair and an `h` only ever ends one, so the Latin letters can be
 * read back in one way only and two Hebrew words never become the same name. That is why ה
 * is not `h`: פרסה (horseshoe) and פרש (horseman) would both be "prsh".
 */
const LATIN_FOR: Readonly<Record<string, string>> = {
  א: 'a',
  ב: 'b',
  ג: 'g',
  ד: 'd',
  ה: 'e',
  ו: 'u',
  ז: 'z',
  ח: 'ch',
  ט: 'th',
  י: 'y',
  ך: 'k',
  כ: 'k',
  ל: 'l',
  ם: 'm',
  מ: 'm',
  ן: 'n',
  נ: 'n',
  ס: 's',
  ע: 'o',
  ף: 'p',
  פ: 'p',
  ץ: 'cz',
  צ: 'cz',
  ק: 'q',
  ר: 'r',
  ש: 'sh',
  ת: 't',
}

/** A dot and a short word, so that "logo v1.2" keeps its number. */
const SOURCE_EXTENSION = /\.[a-z][a-z0-9]{0,4}$/i
/** Accents and vowel points, which normalizing has split from their letters. */
const MARKS = /\p{M}+/gu
const HEBREW_LETTER = /[א-ת]/g
const UNSAFE = /[^A-Za-z0-9_]+/g
const OUTER_DASH = /^-|-$/g
/** Windows opens a device instead of a file for these, whatever the extension. */
const DEVICE = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i

/** A name that a FAT32 card and the printer's screen can show. */
export function toFileName(name: string): string {
  const stem = name
    .normalize('NFKD')
    .replace(SOURCE_EXTENSION, '')
    .replace(MARKS, '')
    .replace(HEBREW_LETTER, (letter) => LATIN_FOR[letter])
    .replace(UNSAFE, '-')
    .slice(0, MAX_LENGTH - EXTENSION.length)
    .replace(OUTER_DASH, '')
  if (stem === '') return FALLBACK + EXTENSION
  return (DEVICE.test(stem) ? `${FALLBACK}-${stem}` : stem) + EXTENSION
}
