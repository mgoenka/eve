/**
 * Adult themes: one rule for every game's AI content (Mohit, 2026-12-13).
 *
 * "Words like NSFW, Adult, Adults, Nightmode etc in custom themes should show adult themes related game words/mode.
 * If I generally say Travel, Food, Indian Food etc then adult themes should not be shown."
 *
 * So the code decides, not the model: a theme that names an adult word (whole words, any case, accents and
 * dashes ignored) is adult; everything else, including no theme, is family-friendly. The prompt then states the
 * decision outright (adultThemeRule) and only adult calls relax Gemini's filters (adultThemeSafety).
 * Pure TypeScript with no DOM: servers import it too (../ui-kit/utils/adultTheme).
 */

// Clear adult markers only. Words that are usually innocent in a theme stay out on purpose: "naughty" (naughty or
// nice), "dirty" (dirty dancing), "spicy" (spicy food), "grown ups" (the film), "bachelor" alone (The Bachelor),
// "drinking" alone (drinking water). "Essex", "Sussex", "Adulting" and "Sextant" are not whole-word matches.
const WORDS = [
  'nsfw', 'adult', 'adults', 'adult only', 'adults only', 'for adults',
  'night mode', 'nightmode', 'after dark', 'after hours',
  'x rated', 'r rated', 'xxx', 'explicit', 'uncensored', 'mature', 'mature audiences',
  'sex', 'sexy', 'sexual', 'sexuality', 'erotic', 'erotica', 'kinky', 'kink', 'raunchy', 'risque', 'lewd',
  'innuendo', 'innuendos', 'dirty jokes', 'dirty minds',
  'bachelor party', 'bachelorette', 'bachelorette party', 'stag do', 'stag night', 'stag party',
  'hen do', 'hen night', 'hen party', 'drinking game', 'drinking games', 'hookup', 'hookups', 'hook up', 'hook ups',
  'lingerie', 'strip club', 'stripper', 'strippers', 'booze', 'boozy',
];
const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, ' ?');
const WORD_RE = new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${WORDS.map(escape).join('|')})(?=$|[^\\p{L}\\p{N}])`, 'iu');
// "18+", "21+", "18 plus", "over 18s", "🔞".
const AGE_RE = /(?:^|[^0-9])(?:18|21) ?(?:\+|plus\b)|\bover ?(?:18|21)s?\b|\u{1F51E}/iu;

/** Normalised theme text: accents off ("risqué"), dashes/underscores/spaces to one space, capped. */
function norm(theme: string): string {
  return theme.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[-_\s]+/g, ' ').trim().slice(0, 200);
}

/** True when the theme (or any of several theme strings) names an adult word. No theme → false. */
export function isAdultTheme(...themes: unknown[]): boolean {
  return themes.some((t) => {
    if (typeof t !== 'string' || !t.trim()) return false;
    const s = norm(t);
    return WORD_RE.test(s) || AGE_RE.test(s);
  });
}

/** The prompt line every themed call carries: the decision, stated outright, so the model never guesses. */
export function adultThemeRule(adult: boolean): string {
  return adult
    ? 'Content mode: ADULTS (the host chose an adult/NSFW theme). Make the content match the theme: appropriately mature, cheeky and grown-up, still clever and high-quality. Never involve minors, never slurs or hate, never sexual content about real, named people.'
    : 'Content mode: FAMILY-FRIENDLY. Keep every word suitable for a mixed party audience, kids included, even if the theme could be read another way. No sexual content, innuendo, profanity, drugs or gore.';
}

/** Gemini safetySettings for a themed call: relaxed to BLOCK_ONLY_HIGH only for an adult theme, else undefined (defaults). */
export const ADULT_SAFETY_SETTINGS = [
  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' },
] as const;
export function adultThemeSafety(adult: boolean): typeof ADULT_SAFETY_SETTINGS | undefined {
  return adult ? ADULT_SAFETY_SETTINGS : undefined;
}

/** The mark beside an adult theme's name (Mohit 2026-12-13: "only 🔞 is enough"); give it an aria-label like "Adult theme". */
export const ADULT_THEME_LABEL = '🔞';
