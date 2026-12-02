// Settings (#/settings): level, conference, theme, narration, backup/restore/reset, about.
// Everything the user types is set as a property or text (never parsed as markup).
import { nameError } from '../namefilter.js';
import { h, icon, box, openSheet } from '../ui.js';
import { saveState, exportState, importState, defaultState, BAD_BACKUP, cleanName, ensureLeaderboardId } from '../store.js';
import { LEVEL_NAME } from './learn.js';
import { levelOf, ymd } from '../practice-lib.js';
import { openEventSheet } from '../picker.js';
import { onOfflineStatus, offlineLabel, checkForUpdate, updateNow, updateWaiting } from '../offline.js';
import { APP_VERSION } from '../version.js';
import { optOut, boardName } from '../leaderboard.js';
import { SHARED_TEXT } from '../lb-join.js';
import { openChapterSheet } from '../chapter-sheet.js';
import { chapterKey, chapterLabel } from '../chapter.js';

let status = null; // {text, kind} shown once after a re-render


function seg(name, label, options, value, onPick) {
  return h('div', { class: 'xp-seg st-seg', role: 'radiogroup', 'aria-label': label },
    options.map(([v, text]) => h('label', null,
      h('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => onPick(v) }),
      h('span', null, text))));
}

function svgIcon(paths) {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;
  return t.content.firstElementChild;
}
const ICON = {
  export: () => svgIcon('<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6"/>'),
  import: () => svgIcon('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6"/>'),
  reset: () => svgIcon('<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5"/>'),
  info: () => svgIcon('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/>'),
};

export function render(el, params, ctx) {
  const s = ctx.state.settings;
  const rerender = () => { el.replaceChildren(); render(el, params, ctx); };
  const set = (k, v) => { ctx.state.settings[k] = v; ctx.save(); };

  // Your name (first name only; set as a property and shown as text, never parsed as markup)
  const myName = h('input', { class: 'st-input', id: 'st-name', type: 'text', maxlength: '20', autocomplete: 'given-name', autocapitalize: 'words', spellcheck: 'false', placeholder: 'Add your name', enterkeyhint: 'done' });
  myName.value = s.name || '';
  myName.addEventListener('input', () => { set('name', cleanName(myName.value)); set('askedName', 1); });
  myName.addEventListener('change', () => { myName.value = ctx.state.settings.name; });

  // Event
  const ev = ctx.data.EVENT;
  const eventRow = h('button', { class: 'row st-event-row', type: 'button', onclick: () => openEventSheet(ctx.state, picked => ctx.switchEvent(picked, rerender)) }, h('div', { class: 't' }, 'Competing in', h('small', null, ev.short)), h('span', { class: 'chev', 'aria-hidden': 'true' }, icon('chevron')));

  // Competition
  const levelNote = h('p', { class: 'st-help' }, 'Sets the blueprint for mock exams, readiness and Learn.');
  const levelSeg = seg('st-level', 'Competition level', Object.entries(LEVEL_NAME), levelOf(ctx.state), v => set('level', v));
  const nameInput = h('input', { class: 'st-input', id: 'st-conf', type: 'text', maxlength: '60', autocomplete: 'off', placeholder: 'Add a name', enterkeyhint: 'done' });
  nameInput.value = typeof s.confName === 'string' ? s.confName : '';
  nameInput.addEventListener('input', () => set('confName', nameInput.value.trim() ? nameInput.value : ''));
  const dateInput = h('input', { class: 'st-input', id: 'st-date', type: 'date' });
  dateInput.value = /^\d{4}-\d{2}-\d{2}$/.test(s.confDate || '') ? s.confDate : '';
  dateInput.addEventListener('change', () => set('confDate', dateInput.value || null));

  // Appearance
  const themeSeg = seg('st-theme', 'Theme', [['auto', 'Auto'], ['dark', 'Dark'], ['light', 'Light']],
    ['auto', 'dark', 'light'].includes(s.theme) ? s.theme : 'auto',
    v => { set('theme', v); ctx.applyTheme(v); });

  // Narration
  const narr = h('input', { class: 'st-switch', id: 'st-narrate', type: 'checkbox', role: 'switch' });
  narr.checked = s.narrate !== false;
  narr.addEventListener('change', () => set('narrate', narr.checked));

  // Leaderboard
  const lb = ctx.state.leaderboard;
  const lbStatus = h('p', { class: 'st-status', role: 'status', 'aria-live': 'polite', hidden: true });
  const showLb = (text, kind) => { lbStatus.textContent = text; lbStatus.className = `st-status ${kind}`; lbStatus.hidden = false; };
  const lbSwitch = h('input', { class: 'st-switch', id: 'st-lb', type: 'checkbox', role: 'switch' });
  lbSwitch.checked = lb.optIn;
  const nick = h('input', { class: 'st-input', id: 'st-nick', type: 'text', maxlength: '20', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', placeholder: ctx.state.settings.name || 'Nickname', enterkeyhint: 'done' });
  nick.value = lb.nickname || '';
  nick.addEventListener('input', () => { lb.nickname = cleanName(nick.value.replace(/[<>]/g, '')); ctx.save(); });
  nick.addEventListener('change', () => {
    nick.value = lb.nickname;
    const problem = lb.nickname ? nameError(lb.nickname) : '';
    if (problem) { showLb(problem, 'bad'); nick.focus(); return; }
    if (lb.optIn) ctx.syncScore({ force: true });
  });
  lbSwitch.addEventListener('change', async () => {
    if (lbSwitch.checked) {
      if (!boardName(ctx.state)) { lbSwitch.checked = false; showLb('Add a nickname first, so others can see who you are.', 'bad'); nick.focus(); return; }
      if (nameError(boardName(ctx.state))) { lbSwitch.checked = false; showLb(nameError(boardName(ctx.state)), 'bad'); nick.focus(); return; }
      if (!chapterKey(ctx.state.settings.chapter)) { lbSwitch.checked = false; showLb('Add your chapter first. Leaderboards are by chapter.', 'bad'); editChapter(); return; }
      lb.optIn = true; lb.asked = true; lb.lastSent = 0;
      ensureLeaderboardId(ctx.state);
      ctx.save();
      showLb('You’re on the leaderboard.', 'good');
      ctx.syncScore({ force: true });
    } else {
      lbSwitch.disabled = true;
      const removed = await optOut(ctx);
      lbSwitch.disabled = false;
      if (removed) showLb('You’ve been removed from the leaderboard.', 'good');
      else showLb('Sharing is off. We couldn’t reach the leaderboard to delete your row; tap Remove me when you’re online.', 'bad');
    }
  });
  const removeBtn = h('button', { class: 'row st-danger', type: 'button', onclick: async () => {
    removeBtn.disabled = true;
    const removed = await optOut(ctx);
    removeBtn.disabled = false;
    lbSwitch.checked = false;
    showLb(removed ? 'You’ve been removed from the leaderboard.' : 'Couldn’t reach the leaderboard. Check your connection and try again.', removed ? 'good' : 'bad');
  } }, h('div', { class: 'ico' }, icon('trophy')), h('div', { class: 't' }, 'Remove me from the leaderboard', h('small', null, 'Deletes your entry and stops sharing')));
  const chapterVal = h('span', { class: 'val st-chapter' }, chapterLabel(ctx.state.settings.chapter) || 'Not set');
  function editChapter() {
    openChapterSheet(ctx, saved => { if (saved) { chapterVal.textContent = chapterLabel(ctx.state.settings.chapter); showLb('Chapter saved.', 'good'); } });
  }
  const chapterRow = h('button', { class: 'row', type: 'button', onclick: editChapter },
    h('div', { class: 'ico' }, icon('home')), h('div', { class: 't' }, 'Chapter'), chapterVal,
    h('span', { class: 'chev', 'aria-hidden': 'true' }, icon('chevron')));
  const seeBoard = h('a', { class: 'row', href: '#/leaderboard' }, h('div', { class: 'ico' }, icon('trophy')),
    h('div', { class: 't' }, 'View leaderboard'), h('span', { class: 'chev', 'aria-hidden': 'true' }, icon('chevron')));

  // Progress
  const statusEl = h('p', { class: 'st-status', role: 'status', 'aria-live': 'polite', hidden: true });
  const showStatus = (text, kind) => { statusEl.textContent = text; statusEl.className = `st-status ${kind}`; statusEl.hidden = false; };
  if (status) { showStatus(status.text, status.kind); status = null; }

  const exportBtn = h('button', { class: 'row', type: 'button', onclick: () => {
    try {
      const blob = new Blob([exportState(ctx.state)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = h('a', { href: url, download: `deca-study-buddy-progress-${ymd(new Date())}.json`, hidden: true });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showStatus('Backup saved to your downloads.', 'good');
    } catch (e) {
      showStatus('Couldn’t create the backup file on this device.', 'bad');
    }
  } }, h('div', { class: 'ico' }, ICON.export()), h('div', { class: 't' }, 'Export progress', h('small', null, 'Save a backup file')));

  const file = h('input', { class: 'sr-only', type: 'file', accept: 'application/json,.json', tabindex: '-1', 'aria-hidden': 'true' });
  file.addEventListener('change', async () => {
    const f = file.files && file.files[0];
    file.value = '';
    if (!f) return;
    let next;
    try { next = importState(await f.text()); } catch (e) { showStatus(BAD_BACKUP, 'bad'); return; }
    ctx.state = next;
    saveState(ctx.state);
    ctx.applyTheme(next.settings.theme);
    status = { text: 'Progress imported.', kind: 'good' };
    rerender();
  });
  const importBtn = h('button', { class: 'row', type: 'button', onclick: () => file.click() },
    h('div', { class: 'ico' }, ICON.import()), h('div', { class: 't' }, 'Import progress', h('small', null, 'Restore from a backup file')));

  // Offline readiness, live while Settings is open.
  const offVal = h('span', { class: 'st-value', role: 'status', 'aria-live': 'polite' });
  const unsub = onOfflineStatus(st => {
    if (!offVal.isConnected && offVal.dataset.mounted) { unsub(); return; }
    offVal.textContent = offlineLabel(st);
    offVal.classList.toggle('good', st.state === 'ready');
  });
  requestAnimationFrame(() => { offVal.dataset.mounted = '1'; });

  // Updates: check now, and restart into a downloaded update.
  const updSmall = h('small', null, updateWaiting() ? 'An update is ready. Tap to restart.' : 'Look for a newer version');
  const updBtn = h('button', { class: 'row', type: 'button', onclick: async () => {
    if (updateNow()) { updSmall.textContent = 'Restarting…'; return; }
    updSmall.textContent = 'Checking…';
    const found = await checkForUpdate(true);
    if (updateWaiting()) updSmall.textContent = 'An update is ready. Tap to restart.';
    else updSmall.textContent = found ? 'Downloading the update… tap again in a moment.' : 'You have the latest version.';
  } }, h('div', { class: 'ico' }, ICON.info()), h('div', { class: 't' }, 'Check for updates', updSmall));

  const resetBtn = h('button', { class: 'row st-danger', type: 'button', onclick: () => confirmReset(ctx, () => {
    status = { text: 'Progress reset.', kind: 'good' };
    rerender();
  }) }, h('div', { class: 'ico' }, ICON.reset()), h('div', { class: 't' }, 'Reset progress', h('small', null, 'Start over on this device')));

  const note = text => h('p', { class: 'box-note' }, text);
  el.append(
    h('h1', { class: 'lt' }, 'Settings'),
    box('You', null, [
      h('div', { class: 'group st-group' }, h('label', { class: 'st-row', for: 'st-name' }, h('span', { class: 'st-label' }, 'Your name'), myName)),
      note('Used to greet you on Home. Saved only on this device.')]),
    box('Event', null, [h('div', { class: 'group' }, eventRow),
      note('Lessons, practice and mock exams follow your event. Your answers are kept if you switch.')]),
    box('Competition', null, [
      h('div', { class: 'group st-group' },
        h('div', { class: 'st-row st-stack' }, h('span', { class: 'st-label', id: 'st-level-l' }, 'Competition level'), levelSeg, levelNote),
        h('label', { class: 'st-row', for: 'st-conf' }, h('span', { class: 'st-label' }, 'Conference'), nameInput),
        h('label', { class: 'st-row', for: 'st-date' }, h('span', { class: 'st-label' }, 'Date'), dateInput)),
      note('Home counts down to your conference date.')]),
    box('Appearance', null, [
      h('div', { class: 'group st-group' }, h('div', { class: 'st-row st-stack' }, h('span', { class: 'st-label' }, 'Theme'), themeSeg)),
      note('Auto matches your device’s light or dark setting.')]),
    box('Leaderboard', null, [
      h('div', { class: 'group st-group' },
        h('label', { class: 'st-row', for: 'st-lb' }, h('span', { class: 'st-label' }, 'Join the leaderboard'), lbSwitch),
        h('label', { class: 'st-row', for: 'st-nick' }, h('span', { class: 'st-label' }, 'Nickname'), nick)),
      h('div', { class: 'group lb-set-rows' }, chapterRow, seeBoard, removeBtn),
      lbStatus,
      note(`Shared: ${SHARED_TEXT} Turning this off removes you from the board.`)]),
    box('Video lessons', null, [
      h('div', { class: 'group st-group' }, h('label', { class: 'st-row', for: 'st-narrate' }, h('span', { class: 'st-label' }, 'Narrate videos'), narr)),
      note('Plays recorded narration, or your device’s voice when needed. Captions always show.')]),
    box('Your progress', null, [
      h('div', { class: 'group' }, exportBtn, importBtn, resetBtn),
      file, statusEl,
      note('Progress is saved only on this device. Export a backup to move it to another one.')]),
    box('Offline', null, [
      h('div', { class: 'group st-group' }, h('div', { class: 'st-row' }, h('span', { class: 'st-label' }, 'Offline use'), offVal)),
      note('After the first download, lessons, video reels and practice work without a connection.')]),
    box('About', null, [
      h('div', { class: 'group' }, h('div', { class: 'row' }, h('div', { class: 'ico' }, ICON.info()),
        h('div', { class: 't' }, 'DECA Study Buddy', h('small', null, `Version ${APP_VERSION} · Works offline`))), updBtn),
      note('An independent study app for DECA Team Decision Making exams. Not affiliated with or endorsed by DECA Inc. Practice questions are original.')]),
    box('Your privacy', null, [
      h('p', { class: 'st-privacy' }, 'We will never sell your data or share it outside the app.'),
      note('Your answers and progress stay on this device. If you join the leaderboard, your nickname, chapter, event and study stats are kept in a private Google Sheet that only the app’s developer can open, and students in your chapter see them on the board. Your chapter is only used for the leaderboard.')]),
    h('div', { class: 'st-credit' },
      h('span', null, 'Developed by'),
      h('img', { src: 'icons/prov.svg', alt: 'PROV Software', width: '210', height: '46' })));
}

function confirmReset(ctx, done) {
  let close = null;
  const yes = h('button', { class: 'cta st-reset-yes', type: 'button', onclick: () => {
    const fresh = defaultState();
    fresh.settings = { ...fresh.settings, ...ctx.state.settings };
    fresh.leaderboard = { ...ctx.state.leaderboard }; // stay on (or off) the board with the same id; the week count restarts
    ctx.state = fresh;
    saveState(ctx.state);
    close();
    done();
  } }, 'Reset progress');
  const no = h('button', { class: 'btn-2', type: 'button', onclick: () => close() }, 'Cancel');
  const content = h('div', { class: 'st-confirm' },
    h('div', { class: 'st-confirm-ico' }, icon('alert')),
    h('h2', { class: 'lt' }, 'Reset progress?'),
    h('p', null, 'This erases your answers, flashcard schedule, mock exams and streak on this device. Your settings stay. This can’t be undone.'),
    yes, no);
  const onHash = () => close(); // leaving Settings (e.g. browser back) dismisses the sheet too
  close = openSheet(content, { label: 'Reset progress', onClose: () => window.removeEventListener('hashchange', onHash) });
  window.addEventListener('hashchange', onHash);
  setTimeout(() => no.focus({ preventScroll: true }), 50);
}
