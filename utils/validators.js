/**
 * Answer validation for the application DM flow.
 */
function validateAnswer(content, required = true) {
  if (!content || content.trim().length === 0) {
    return required ? 'This question is required. Please provide an answer.' : null;
  }
  if (content.length > 1000) {
    return 'Your answer is too long (max 1000 characters). Please shorten it.';
  }
  return null;
}

/**
 * Validate a YYYY-MM-DD date string.
 * Returns a Date object or null if invalid.
 */
function parseDate(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const d = new Date(str + 'T00:00:00Z');
  if (isNaN(d.getTime())) return null;
  return d;
}

/** Check if two [start, end) date ranges overlap. */
function datesOverlap(s1, e1, s2, e2) {
  return s1 < e2 && e1 > s2;
}

const DURATION_UNITS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 };

/**
 * Parses compound duration strings like "1h30m", "2d", "45s", "1w" into
 * milliseconds. Returns null if the string has no valid components.
 */
function parseDuration(str) {
  if (!str || typeof str !== 'string') return null;
  const cleaned = str.trim().toLowerCase().replace(/\s+/g, '');
  const matches = [...cleaned.matchAll(/(\d+)(s|m|h|d|w)/g)];
  if (!matches.length) return null;

  let total = 0;
  for (const [, amount, unit] of matches) total += parseInt(amount, 10) * DURATION_UNITS[unit];
  return total > 0 ? total : null;
}

module.exports = { validateAnswer, parseDate, datesOverlap, parseDuration };
