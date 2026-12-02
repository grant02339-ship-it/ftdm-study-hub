// A student's DECA chapter: school + city typed in, state picked from a list.
// The chapter key is a forgiving version of those three, so "Lincoln High School" and "lincoln hs"
// in the same city and state land on the same chapter leaderboard.

export const STATES = [
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'], ['CO', 'Colorado'],
  ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'District of Columbia'], ['FL', 'Florida'], ['GA', 'Georgia'],
  ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'], ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'],
  ['KY', 'Kentucky'], ['LA', 'Louisiana'], ['ME', 'Maine'], ['MD', 'Maryland'], ['MA', 'Massachusetts'],
  ['MI', 'Michigan'], ['MN', 'Minnesota'], ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'],
  ['NE', 'Nebraska'], ['NV', 'Nevada'], ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'],
  ['NY', 'New York'], ['NC', 'North Carolina'], ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'],
  ['OR', 'Oregon'], ['PA', 'Pennsylvania'], ['PR', 'Puerto Rico'], ['RI', 'Rhode Island'], ['SC', 'South Carolina'],
  ['SD', 'South Dakota'], ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'], ['VT', 'Vermont'], ['VA', 'Virginia'],
  ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming'], ['XX', 'Outside the US'],
];
const STATE_CODES = new Set(STATES.map(([c]) => c));
export const MAX_FIELD = 40;

// Typed text as the student wrote it, made safe to store and show: no control characters or <>,
// spaces collapsed, at most 40 characters.
export function cleanField(v) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_FIELD);
}

// Word swaps so common spellings of the same school or city match.
const SCHOOL_WORDS = { high: 'hs', highschool: 'hs', senior: 'sr', saint: 'st', mount: 'mt', fort: 'ft', and: '', the: '', of: '' };
const CITY_WORDS = { saint: 'st', mount: 'mt', fort: 'ft', the: '' };

function squash(text, words) {
  const base = String(text || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/\bh\.\s*s\b\.?/g, ' hs ').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const out = [];
  const toks = base.split(' ').filter(Boolean);
  for (let i = 0; i < toks.length; i++) {
    let t = toks[i];
    if (words === SCHOOL_WORDS && t === 'high' && toks[i + 1] === 'school') { out.push('hs'); i++; continue; }
    if (t === 'h' && toks[i + 1] === 's') { out.push('hs'); i++; continue; }
    if (t in words) t = words[t];
    if (t) out.push(t);
  }
  return out.join(' ');
}

// {school, city, state} -> cleaned copy, or null when anything is missing.
export function cleanChapter(ch) {
  if (!ch || typeof ch !== 'object') return null;
  const school = cleanField(ch.school);
  const city = cleanField(ch.city);
  const state = STATE_CODES.has(ch.state) ? ch.state : '';
  if (!squash(school, SCHOOL_WORDS) || !squash(city, CITY_WORDS) || !state) return null;
  return { school, city, state };
}

// The id the leaderboard groups by, e.g. "lincoln hs|springfield|IL". '' when the chapter is incomplete.
export function chapterKey(ch) {
  const c = cleanChapter(ch);
  return c ? `${squash(c.school, SCHOOL_WORDS)}|${squash(c.city, CITY_WORDS)}|${c.state}` : '';
}

// "Lincoln High School · Springfield, IL" (or "· Toronto" outside the US). '' when incomplete.
export function chapterLabel(ch) {
  const c = cleanChapter(ch);
  if (!c) return '';
  return `${c.school} · ${c.city}${c.state === 'XX' ? '' : `, ${c.state}`}`;
}
