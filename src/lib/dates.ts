import type { Lang } from '../i18n';

/**
 * Shared date formatting: always day, month (3 letters, localized), year.
 *   fr → 22 déc. 2026   en → 22 Dec 2026   es → 22 dic 2026
 * The order is composed manually so English doesn't fall back to "Dec 22, 2026".
 * Time is appended only when requested (HH:MM).
 */

const LOCALE_BY_LANG: Record<Lang, string> = { fr: 'fr-FR', en: 'en-US', es: 'es-ES' };

function localeOf(lang: Lang): string {
  return LOCALE_BY_LANG[lang] ?? 'fr-FR';
}

/** Short localized month (3 letters, no trailing dot, capitalized for EN). */
function shortMonth(d: Date, lang: Lang): string {
  try {
    const s = new Intl.DateTimeFormat(localeOf(lang), { month: 'short' }).format(d);
    const clean = s.replace(/\.$/, '').trim();
    // fr-FR gives "déc." → "déc" ; en-US gives "Dec" ; es-ES gives "dic".
    return lang === 'en' ? clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase() : clean.toLowerCase();
  } catch {
    const months = lang === 'es' ? ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
      : lang === 'en' ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
      : ['jan', 'fév', 'mar', 'avr', 'mai', 'jun', 'juil', 'août', 'sep', 'oct', 'nov', 'déc'];
    return months[d.getMonth()];
  }
}

function timePart(d: Date, lang: Lang): string {
  try {
    return new Intl.DateTimeFormat(localeOf(lang), { hour: '2-digit', minute: '2-digit' }).format(d);
  } catch {
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

/** "22 déc. 2026" / "22 Dec 2026", optionally with " · 21:08". */
export function formatDayMonthYear(value: string | number | Date | undefined | null, lang: Lang, withTime = false): string {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  const datePart = `${String(d.getDate()).padStart(2, '0')} ${shortMonth(d, lang)} ${d.getFullYear()}`;
  return withTime ? `${datePart} · ${timePart(d, lang)}` : datePart;
}

/** Short "22 déc." for chart axes. */
export function formatDayMonth(value: string | number | Date, lang: Lang): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()} ${shortMonth(d, lang)}`;
}
