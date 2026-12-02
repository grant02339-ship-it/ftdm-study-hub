// "Where's your chapter?" sheet: school + city typed, state picked. Shown on startup until it's set,
// from Settings, and before joining the leaderboard. Leaderboards are per chapter.
import { h, icon, openSheet } from './ui.js';
import { STATES, MAX_FIELD, cleanChapter, chapterKey } from './chapter.js';
import { checkName } from './namefilter.js';

const ERR = {
  missing: 'Fill in your school, city and state.',
  blocked: 'That school or city name isn’t allowed. Check the spelling.',
};

// Saves a chapter (or null). When it changes, the old chapter's board is dropped and the next upload goes right away.
export function setChapter(ctx, chapter) {
  const before = chapterKey(ctx.state.settings.chapter);
  ctx.state.settings.chapter = cleanChapter(chapter);
  const after = chapterKey(ctx.state.settings.chapter);
  if (after !== before) {
    ctx.state.leaderboard.cache = { rows: [], at: 0, chapter: '' };
    ctx.state.leaderboard.lastSent = 0;
  }
  ctx.save();
  if (after && after !== before) ctx.syncScore({ force: true });
  return after !== before;
}

// onDone(saved) runs after the sheet closes: true when a chapter was saved.
export function openChapterSheet(ctx, onDone, { skipLabel = 'Not now' } = {}) {
  const cur = ctx.state.settings.chapter || {};
  let saved = false;
  let close = null;
  const field = (id, label, placeholder, value, extra = {}) => {
    const input = h('input', { class: 'lbj-input', id, type: 'text', maxlength: String(MAX_FIELD), autocomplete: 'off',
      autocapitalize: 'words', spellcheck: 'false', placeholder, ...extra });
    input.value = value || '';
    return [input, h('label', { class: 'lbj-field', for: id }, h('span', null, label), input)];
  };
  const [school, schoolRow] = field('ch-school', 'School', 'Lincoln High School', cur.school, { enterkeyhint: 'next' });
  const [city, cityRow] = field('ch-city', 'City', 'Springfield', cur.city, { enterkeyhint: 'next' });
  const state = h('select', { class: 'lbj-input ch-select', id: 'ch-state' },
    h('option', { value: '' }, 'Choose'),
    STATES.map(([code, name]) => h('option', { value: code }, name)));
  state.value = cur.state || '';
  const stateRow = h('label', { class: 'lbj-field', for: 'ch-state' }, h('span', null, 'State'), state);
  const err = h('p', { class: 'lbj-err', role: 'alert', hidden: true });

  const save = () => {
    const ch = cleanChapter({ school: school.value, city: city.value, state: state.value });
    if (!ch) { err.textContent = ERR.missing; err.hidden = false; (school.value.trim() ? city.value.trim() ? state : city : school).focus(); return; }
    const bad = [ch.school, ch.city].some(t => checkName(t).reason === 'blocked');
    if (bad) { err.textContent = ERR.blocked; err.hidden = false; school.focus(); return; }
    setChapter(ctx, ch);
    saved = true;
    close();
  };
  const content = h('form', { class: 'lbj ch', novalidate: true, onsubmit: e => { e.preventDefault(); save(); } },
    h('div', { class: 'lbj-ico', 'aria-hidden': 'true' }, icon('trophy')),
    h('h2', { class: 'lt' }, 'Where’s your chapter?'),
    h('p', { class: 'lbj-lede' }, 'Leaderboards are by chapter, so you’re ranked with your own DECA chapter. Without a chapter, you won’t be on a leaderboard.'),
    ctx.state.leaderboard.optIn && !chapterKey(cur)
      ? h('p', { class: 'ch-saved' }, 'Your progress is saved. Add your chapter and you’ll be back on the board with the same scores.') : null,
    schoolRow, cityRow, stateRow,
    h('p', { class: 'ch-use' }, 'We only use this for your chapter’s leaderboard. We’ll never sell it or share it outside the app.'),
    err,
    h('button', { class: 'cta', type: 'submit' }, 'Save chapter'),
    h('button', { class: 'nm-skip', type: 'button', onclick: () => close() }, skipLabel));
  close = openSheet(content, { label: 'Your DECA chapter', onClose: () => { if (onDone) onDone(saved); } });
  return close;
}
