(function () {
'use strict';
/* Dialogs: add/edit link, import choice, confirm, categories, settings, plus toasts. */
const { $, $$, el, icon, debounce, normalizeUrl, urlKey, parseTags, timeAgo } = QLH.util;
const store = QLH.store;

const { state } = store;

/* ---------- toasts ---------- */
function toast(message, { action = null, error = false, timeout } = {}) {
  const box = $('#toasts');
  const node = el('div', { class: 'toast' + (error ? ' err' : '') }, el('span', {}, message));
  const remove = () => node.remove();
  if (action) {
    node.append(
      el('button', {
        type: 'button',
        onclick: () => {
          remove();
          action.fn();
        },
      }, action.label)
    );
  }
  box.append(node);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(remove, timeout ?? (action ? 8000 : error ? 6000 : 3500));
}

/* ---------- shared dialog plumbing ---------- */
function wireDialogs() {
  document.addEventListener('click', (e) => {
    const closer = e.target.closest('[data-close]');
    if (closer) closer.closest('dialog')?.close();
  });
  // Click on the backdrop closes (only if the press started there too, so text selection drags are safe).
  for (const d of $$('dialog')) {
    let downOnBackdrop = false;
    d.addEventListener('pointerdown', (e) => (downOnBackdrop = e.target === d));
    d.addEventListener('click', (e) => {
      if (downOnBackdrop && e.target === d) d.close();
      downOnBackdrop = false;
    });
  }
}

function anyDialogOpen() {
  return $$('dialog').some((d) => d.open);
}

/* ---------- confirm ---------- */
function confirmDialog({ title = 'Are you sure?', message = '', confirmLabel = 'Confirm', danger = false }) {
  const d = $('#dlg-confirm');
  $('#dlg-confirm-title').textContent = title;
  $('#confirm-msg').textContent = message;
  const ok = $('#confirm-ok');
  ok.textContent = confirmLabel;
  ok.classList.toggle('btn-danger', danger);
  ok.classList.toggle('btn-primary', !danger);
  d.returnValue = '';
  return new Promise((resolve) => {
    d.addEventListener('close', () => resolve(d.returnValue === 'ok'), { once: true });
    d.showModal();
    ok.focus();
  });
}

/* ---------- import choice ---------- */
function chooseImportMode(summary) {
  const d = $('#dlg-import');
  $('#import-summary').textContent = summary;
  return new Promise((resolve) => {
    let choice = null;
    const onClick = (e) => {
      const b = e.target.closest('[data-mode]');
      if (!b) return;
      choice = b.dataset.mode;
      d.close();
    };
    d.addEventListener('click', onClick);
    d.addEventListener(
      'close',
      () => {
        d.removeEventListener('click', onClick);
        resolve(choice);
      },
      { once: true }
    );
    d.showModal();
  });
}

/* ---------- add / edit link ---------- */
const F = {
  get url() { return $('#f-url'); },
  get title() { return $('#f-title'); },
  get desc() { return $('#f-desc'); },
  get cat() { return $('#f-cat'); },
  get tags() { return $('#f-tags'); },
  get notes() { return $('#f-notes'); },
  get fav() { return $('#f-fav'); },
};
let editingId = null;
let activeTab = 'single';

function setTab(tab) {
  activeTab = tab;
  for (const b of $$('#link-tabs [data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  $('#pane-single').hidden = tab !== 'single';
  $('#pane-bulk').hidden = tab !== 'bulk';
  $('#link-submit').textContent = editingId ? 'Save changes' : tab === 'bulk' ? 'Add all' : 'Add link';
  showError('');
  (tab === 'single' ? F.url : $('#b-text')).focus();
}

function showError(msg) {
  const e = $('#link-error');
  e.textContent = msg;
  e.hidden = !msg;
}

function refreshTagSuggestions() {
  const have = new Set(parseTags(F.tags.value));
  const counts = new Map();
  for (const l of state.links) for (const t of l.tags) counts.set(t, (counts.get(t) || 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t).filter((t) => !have.has(t)).slice(0, 8);
  const box = $('#tag-suggest');
  box.replaceChildren(
    ...top.map((t) =>
      el('button', {
        type: 'button',
        class: 'tag',
        onclick: () => {
          const cur = F.tags.value.trim().replace(/,\s*$/, '');
          F.tags.value = cur ? cur + ', ' + t : t;
          refreshTagSuggestions();
        },
      }, '+ ' + t)
    )
  );
}

function refreshDupHint() {
  const hint = $('#f-url-hint');
  const url = normalizeUrl(F.url.value);
  F.url.classList.remove('invalid');
  hint.classList.remove('warn');
  if (!F.url.value.trim()) return (hint.textContent = '');
  if (!url) return (hint.textContent = 'This doesn’t look like a valid web address yet.');
  const dup = state.links.find((l) => l.id !== editingId && urlKey(l.url) === urlKey(url));
  if (dup) {
    hint.classList.add('warn');
    hint.textContent = `Already saved as “${dup.title}”.`;
  } else hint.textContent = '';
}

function refreshBulkCount() {
  const { items, rejected } = store.parseBulkLines($('#b-text').value);
  $('#b-count').textContent = `${items.length} link${items.length === 1 ? '' : 's'}` + (rejected.length ? ` · ${rejected.length} line${rejected.length === 1 ? '' : 's'} skipped` : '');
}

function openLinkDialog({ link = null, prefill = {}, bulk = false } = {}) {
  const d = $('#dlg-link');
  editingId = link?.id ?? null;
  const v = link || prefill;
  $('#dlg-link-title').textContent = link ? 'Edit link' : 'Add link';
  $('#link-tabs').classList.toggle('is-hidden', !!link);
  F.url.value = v.url || '';
  F.title.value = v.title || '';
  F.desc.value = v.description || '';
  F.cat.value = v.category ?? '';
  F.tags.value = (v.tags || []).join(', ');
  F.notes.value = v.notes || '';
  F.fav.checked = !!v.favorite;
  $('#b-text').value = '';
  $('#b-cat').value = '';
  $('#dl-cats').replaceChildren(...state.categories.map((c) => el('option', { value: c.name })));
  refreshTagSuggestions();
  refreshDupHint();
  refreshBulkCount();
  if (!d.open) d.showModal();
  setTab(bulk && !link ? 'bulk' : 'single');
}

function submitLink(e) {
  e.preventDefault();
  showError('');
  if (activeTab === 'bulk') {
    const { items } = store.parseBulkLines($('#b-text').value);
    if (!items.length) return showError('No links found. Paste one URL per line.');
    const { added, skipped } = store.addLinks(items, $('#b-cat').value);
    $('#dlg-link').close();
    toast(`Added ${added} link${added === 1 ? '' : 's'}` + (skipped ? ` · ${skipped} duplicate${skipped === 1 ? '' : 's'} skipped` : ''));
    return;
  }
  const url = normalizeUrl(F.url.value);
  if (!url) {
    F.url.classList.add('invalid');
    F.url.focus();
    return showError('Enter a valid web address, e.g. example.com or https://example.com/page');
  }
  const data = {
    url,
    title: F.title.value,
    description: F.desc.value,
    category: F.cat.value,
    tags: parseTags(F.tags.value),
    notes: F.notes.value,
    favorite: F.fav.checked,
  };
  if (editingId) {
    store.updateLink(editingId, data);
    toast('Saved');
  } else {
    const l = store.addLink(data);
    toast(`Added “${l.title}”`);
  }
  $('#dlg-link').close();
}

function wireLinkDialog() {
  $('#form-link').addEventListener('submit', submitLink);
  for (const b of $$('#link-tabs [data-tab]')) b.addEventListener('click', () => setTab(b.dataset.tab));
  F.url.addEventListener('input', debounce(refreshDupHint, 150));
  F.tags.addEventListener('input', debounce(refreshTagSuggestions, 150));
  $('#b-text').addEventListener('input', debounce(refreshBulkCount, 120));
  // Pasting many lines into the single-link URL box jumps to bulk mode.
  F.url.addEventListener('paste', (e) => {
    const text = e.clipboardData?.getData('text') || '';
    if (!editingId && text.trim().split(/\r?\n/).filter(Boolean).length > 1) {
      e.preventDefault();
      setTab('bulk');
      $('#b-text').value = text;
      refreshBulkCount();
    }
  });
}

/* ---------- categories ---------- */
let catDrag = null;
function renderCats() {
  const list = $('#cat-list');
  const counts = new Map();
  for (const l of state.links) counts.set(l.category, (counts.get(l.category) || 0) + 1);
  const rows = state.categories.map((c, i) => {
    const name = el('input', {
      type: 'text',
      value: c.name,
      maxLength: 60,
      'aria-label': 'Category name',
      onchange: (e) => {
        if (!store.renameCategory(c.name, e.target.value)) {
          toast('That name is empty or already used.', { error: true });
        }
        renderCats();
      },
    });
    const grip = el('span', {
      class: 'grip', draggable: true, title: 'Drag to reorder', 'aria-hidden': 'true',
      ondragstart: (e) => {
        catDrag = c.name;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', c.name);
        e.dataTransfer.setDragImage(e.target.closest('.cat-row'), 12, 18);
      },
      ondragend: () => {
        catDrag = null;
        $$('#cat-list .drop-before, #cat-list .drop-after').forEach((n) => n.classList.remove('drop-before', 'drop-after'));
      },
    }, icon('grip'));
    return el('li', {
      class: 'cat-row',
      dataset: { name: c.name },
      ondragover: (e) => {
        if (!catDrag) return;
        e.preventDefault();
        $$('#cat-list .drop-before, #cat-list .drop-after').forEach((n) => n.classList.remove('drop-before', 'drop-after'));
        if (catDrag !== c.name) e.currentTarget.classList.add(e.clientY > e.currentTarget.getBoundingClientRect().top + e.currentTarget.offsetHeight / 2 ? 'drop-after' : 'drop-before');
      },
      ondrop: (e) => {
        if (!catDrag) return;
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        const from = catDrag;
        catDrag = null;
        store.moveCategoryTo(from, c.name, { after: e.clientY > r.top + r.height / 2 });
        renderCats();
      },
    },
      grip,
      el('input', { type: 'color', value: c.color, 'aria-label': `Colour for ${c.name}`, onchange: (e) => store.setCategoryColor(c.name, e.target.value) }),
      name,
      el('span', { class: 'n', title: 'Links in this category' }, counts.get(c.name) || 0),
      el('button', { type: 'button', class: 'act', 'aria-label': `Move ${c.name} up`, disabled: i === 0, onclick: () => (store.moveCategory(c.name, -1), renderCats()) }, icon('up')),
      el('button', { type: 'button', class: 'act', 'aria-label': `Move ${c.name} down`, disabled: i === state.categories.length - 1, onclick: () => (store.moveCategory(c.name, 1), renderCats()) }, icon('chevron')),
      el('button', {
        type: 'button',
        class: 'act del',
        title: 'Remove this group but keep its links',
        'aria-label': `Remove group ${c.name}, keep its links`,
        onclick: async () => {
          const n = counts.get(c.name) || 0;
          const ok = await confirmDialog({
            title: `Remove “${c.name}”?`,
            message: n ? `${n} link${n === 1 ? '' : 's'} will move to Uncategorized. The links themselves are kept.` : 'This group is empty.',
            confirmLabel: 'Remove group',
            danger: true,
          });
          if (!ok) return;
          const snap = store.snapshot();
          store.deleteCategory(c.name);
          renderCats();
          toast(`Removed “${c.name}”.`, { action: { label: 'Undo', fn: () => (store.restoreSnapshot(snap), renderCats()) } });
        },
      }, icon('folder')),
      el('button', {
        type: 'button',
        class: 'act del',
        title: 'Delete this group and all its links',
        'aria-label': `Delete group ${c.name} and its links`,
        onclick: async () => {
          const n = counts.get(c.name) || 0;
          const ok = await confirmDialog({
            title: `Delete “${c.name}” and its links?`,
            message: n ? `This permanently removes the group and its ${n} link${n === 1 ? '' : 's'}. You can undo right afterwards.` : 'This group is empty, so only the group is removed.',
            confirmLabel: n ? `Delete group + ${n} link${n === 1 ? '' : 's'}` : 'Delete group',
            danger: true,
          });
          if (!ok) return;
          const snap = store.snapshot();
          store.deleteCategory(c.name, true);
          renderCats();
          toast(`Deleted “${c.name}”${n ? ` and ${n} link${n === 1 ? '' : 's'}` : ''}.`, { action: { label: 'Undo', fn: () => (store.restoreSnapshot(snap), renderCats()) } });
        },
      }, icon('trash'))
    );
  });
  if (!rows.length) rows.push(el('li', { class: 'set-note' }, 'No groups yet — add one below, or just type a new group name when you add a link.'));
  list.replaceChildren(...rows);
}

/* Shared by Settings and the Groups dialog so both behave identically. */
async function startFromScratch() {
  const n = state.links.length;
  const ok = await confirmDialog({
    title: 'Start from scratch?',
    message: `This empties the page: all ${n} link${n === 1 ? '' : 's'} and every group are removed from this browser. Your theme and display settings stay. Export first if you want a copy. You can undo right afterwards.`,
    confirmLabel: 'Delete everything',
    danger: true,
  });
  if (!ok) return false;
  const snap = store.snapshot();
  store.clearAll();
  toast('Page cleared. Add a group or a link to begin.', { action: { label: 'Undo', fn: () => store.restoreSnapshot(snap) } });
  return true;
}

async function resetToStarter() {
  const ok = await confirmDialog({
    title: 'Reset to starter links?',
    message: 'This replaces your links and groups with the default set that ships with the app. You can undo right afterwards.',
    confirmLabel: 'Reset',
    danger: true,
  });
  if (!ok) return false;
  const snap = store.snapshot();
  await store.resetToDefaults();
  toast('Back to the starter links.', { action: { label: 'Undo', fn: () => store.restoreSnapshot(snap) } });
  return true;
}

function openCategories() {
  renderCats();
  $('#dlg-cats').showModal();
}

function wireCategories() {
  $('#cat-add').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#cat-new');
    if (!input.value.trim()) return;
    if (!store.addCategory(input.value)) toast('That group already exists (or the name is empty).', { error: true });
    else input.value = '';
    renderCats();
  });
  $('#cat-sort').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sort]');
    if (!b || state.categories.length < 2) return;
    const snap = store.snapshot();
    store.sortCategories(b.dataset.sort);
    renderCats();
    toast(`Groups sorted: ${b.textContent.trim()}.`, { action: { label: 'Undo', fn: () => (store.restoreSnapshot(snap), renderCats()) } });
  });
  $('#cats-scratch').addEventListener('click', async () => {
    if (await startFromScratch()) $('#dlg-cats').close();
  });
  $('#cats-starter').addEventListener('click', async () => {
    if (await resetToStarter()) $('#dlg-cats').close();
  });
}

/* ---------- settings ---------- */
function bookmarkletHref() {
  const base = location.origin + location.pathname;
  const js = `(()=>{window.open(${JSON.stringify(base)}+'?add='+encodeURIComponent(location.href)+'&title='+encodeURIComponent(document.title),'_blank')})()`;
  return 'javascript:' + encodeURIComponent(js);
}

function refreshDataNote() {
  const n = state.links.length;
  const note = $('#s-data-note');
  if (state.source === 'default') {
    note.textContent = `You’re viewing the starter links (${n}). Nothing is saved on this device until you add, edit or import something.`;
  } else {
    const exp = state.lastExportedAt ? `Last export ${timeAgo(state.lastExportedAt)}` : 'Never exported';
    note.textContent = `${n} link${n === 1 ? '' : 's'} saved in this browser. ${exp}${state.changes ? `, ${state.changes} change${state.changes === 1 ? '' : 's'} since.` : '.'}`;
  }
}

function openSettings() {
  const s = state.settings;
  $('#s-theme').value = s.theme;
  $('#s-grouped').checked = s.grouped;
  $('#s-newtab').checked = s.newTab;
  $('#s-favicons').checked = s.favicons;
  // The bookmarklet needs a real web address to point back to, so it only makes sense on a hosted copy.
  const hosted = /^https?:$/.test(location.protocol);
  $('#bookmarklet-section').hidden = !hosted;
  if (hosted) $('#bookmarklet').href = bookmarkletHref();
  refreshDataNote();
  $('#dlg-settings').showModal();
}

function wireSettings({ onExport, onImport }) {
  $('#s-theme').addEventListener('change', (e) => store.setSetting({ theme: e.target.value }));
  $('#s-grouped').addEventListener('change', (e) => store.setSetting({ grouped: e.target.checked }));
  $('#s-newtab').addEventListener('change', (e) => store.setSetting({ newTab: e.target.checked }));
  $('#s-favicons').addEventListener('change', (e) => store.setSetting({ favicons: e.target.checked }));
  $('#s-export').addEventListener('click', () => (onExport(), refreshDataNote()));
  $('#s-import').addEventListener('click', onImport);
  $('#s-cats').addEventListener('click', () => {
    $('#dlg-settings').close();
    openCategories();
  });
  $('#bookmarklet').addEventListener('click', (e) => {
    e.preventDefault();
    toast('Drag this button onto your bookmarks bar instead of clicking it.');
  });

  $('#s-reset').addEventListener('click', async () => {
    if (await resetToStarter()) $('#dlg-settings').close();
  });
  $('#s-clear').addEventListener('click', async () => {
    if (await startFromScratch()) $('#dlg-settings').close();
  });
}

window.QLH = window.QLH || {};
QLH.dialogs = { toast, wireDialogs, anyDialogOpen, confirmDialog, chooseImportMode, openLinkDialog, wireLinkDialog, openCategories, wireCategories, openSettings, wireSettings, startFromScratch, resetToStarter };
})();
