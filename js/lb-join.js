// "Join your chapter’s leaderboard?" sheet. Shown once on Home, and again from the leaderboard screen.
// The nickname is only ever read from the input and shown as text.
import { h, icon, openSheet } from './ui.js';
import { cleanName, ensureLeaderboardId } from './store.js';
import { boardName } from './leaderboard.js';
import { nameError } from './namefilter.js';
import { chapterKey, chapterLabel } from './chapter.js';
import { openChapterSheet } from './chapter-sheet.js';

export const SHARED_TEXT = 'Your first name or a nickname, your chapter, your event, readiness %, questions answered and study streak. Nothing else. Students in your chapter can see it, so a nickname is a good idea.';

// onDone(joined) runs after the sheet closes: true when the student joined.
export function openJoinSheet(ctx, onDone) {
  let joined = false;
  let close = null;
  const input = h('input', {
    class: 'lbj-input', id: 'lbj-nick', type: 'text', maxlength: '20', autocomplete: 'off', autocapitalize: 'words',
    spellcheck: 'false', enterkeyhint: 'done', placeholder: 'Nickname', 'aria-describedby': 'lbj-shared',
  });
  input.value = boardName(ctx.state);
  const err = h('p', { class: 'lbj-err', role: 'alert', hidden: true }, 'Add a nickname to join.');
  const chapterText = h('b', { class: 'lbj-ch-name' });
  const paintChapter = () => { chapterText.textContent = chapterLabel(ctx.state.settings.chapter) || 'Not set'; };
  paintChapter();
  const editChapter = () => openChapterSheet(ctx, saved => { if (saved) { paintChapter(); err.hidden = true; } });
  const chapterRow = h('button', { class: 'lbj-field lbj-ch', type: 'button', onclick: editChapter },
    h('span', null, 'Chapter'), chapterText);
  const join = () => {
    const name = cleanName(input.value.replace(/[<>]/g, ''));
    const problem = name ? nameError(name) : 'Add a nickname to join.';
    if (problem) { err.textContent = problem; err.hidden = false; input.focus(); return; }
    if (!chapterKey(ctx.state.settings.chapter)) { err.textContent = 'Add your chapter to join.'; err.hidden = false; editChapter(); return; }
    const lb = ctx.state.leaderboard;
    lb.nickname = name;
    lb.optIn = true;
    lb.asked = true;
    lb.lastSent = 0;
    ensureLeaderboardId(ctx.state);
    ctx.save();
    joined = true;
    close();
    ctx.syncScore({ force: true });
  };
  const content = h('form', { class: 'lbj', novalidate: true, onsubmit: e => { e.preventDefault(); join(); } },
    h('div', { class: 'lbj-ico', 'aria-hidden': 'true' }, icon('trophy')),
    h('h2', { class: 'lt' }, 'Join your chapter’s leaderboard?'),
    h('p', { class: 'lbj-lede' }, 'See how you stack up against your DECA chapter. It’s optional, and you can leave anytime in Settings.'),
    h('div', { class: 'lbj-shared', id: 'lbj-shared' },
      h('b', null, 'What’s shared'),
      h('p', null, SHARED_TEXT)),
    h('label', { class: 'lbj-field', for: 'lbj-nick' }, h('span', null, 'Shown as'), input),
    chapterRow,
    err,
    h('button', { class: 'cta', type: 'submit' }, 'Join'),
    h('button', { class: 'nm-skip', type: 'button', onclick: () => close() }, 'Not now'));
  close = openSheet(content, { label: 'Join your chapter’s leaderboard', onClose: () => { if (onDone) onDone(joined); } });
  return close;
}
