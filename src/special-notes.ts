export type NoteLanguage = 'English' | 'French';

export interface PredefinedSpecialNote {
  /** English title, also used as the identifier submitted by the form. */
  title: string;
  /** Static note text used when the selected language is English. */
  english: string;
  /** Static note text used when the selected language is French. */
  french: string;
}

/**
 * Fixed set of predefined special notes.
 * The order of this array is the order of the checkboxes on the form,
 * and the order in which selected notes are concatenated.
 */
export const PREDEFINED_SPECIAL_NOTES: readonly PredefinedSpecialNote[] = [
  {
    title: 'Be humble',
    english: 'Use manager in the job titles where I was Chief officer.',
    french: "Utilises responsable dans les intitulés de poste où j'étais Directeur",
  },
  {
    title: 'Daily rate 150€',
    english: 'I want to precise that my daily rate is 150€',
    french: 'Je souhaite mettre en avant que mon TJM est de 150€',
  },
  {
    title: 'Prefer full remote',
    english: 'I prefer to work fully remotely',
    french: 'Je préfère travailler en télétravail complet',
  },
];

/**
 * Separator inserted between concatenated special notes (predefined notes
 * and the custom note). The requirements ask for no separator, so it is empty.
 */
export const SPECIAL_NOTES_SEPARATOR = '';

/**
 * Normalizes the raw `predefinedNotes` form value into a list of known titles.
 * - no checkbox selected -> undefined -> []
 * - one checkbox selected -> string -> [string]
 * - several checkboxes selected -> string[] -> string[]
 * Unknown values are discarded.
 */
export function normalizeSelectedNoteTitles(raw: unknown): string[] {
  const values: unknown[] = Array.isArray(raw) ? raw : raw === undefined || raw === null ? [] : [raw];
  const knownTitles = new Set(PREDEFINED_SPECIAL_NOTES.map((note) => note.title));
  return values.filter((value): value is string => typeof value === 'string' && knownTitles.has(value));
}

/**
 * Builds the combined special-note string:
 *  1. the text of each selected predefined note, in form order, in the selected language;
 *  2. then the custom note, if any.
 */
export function buildSpecialNotes(
  selectedTitles: readonly string[],
  language: string,
  customNote: unknown
): string {
  const noteLanguage: NoteLanguage = language === 'French' ? 'French' : 'English';
  const selected = new Set(selectedTitles);

  const predefinedText = PREDEFINED_SPECIAL_NOTES.filter((note) => selected.has(note.title))
    .map((note) => (noteLanguage === 'French' ? note.french : note.english))
    .join(SPECIAL_NOTES_SEPARATOR);

  const custom = typeof customNote === 'string' ? customNote : '';
  if (custom.trim() === '') {
    return predefinedText;
  }
  if (predefinedText === '') {
    return custom;
  }
  return predefinedText + SPECIAL_NOTES_SEPARATOR + custom;
}

