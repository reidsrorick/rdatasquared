(function () {
'use strict';
/* Quick Links Hub — UI controller. */
const { $, $$, el, icon, hostOf, hueFor, normalizeUrl, downloadFile, dateStamp } = QLH.util;
const store = QLH.store;
const dlg = QLH.dialogs;

const { state } = store;

/** Ephemeral UI state (not persisted). */
const ui = {
  filter: 'all', // all | fav | recent | popular | none | cat:<name>
  query: '',
  tags: new Set(),
  dismissed: { starter: false, backup: false },
  installEvent: null,
};

/* =========================================================
   Derived data
   ========================================================= */
const hay = (l) => [l.title, l.url, l.description, l.notes, l.category, ...l.tags].join(' ').toLowerCase();

function matchesQuery(l) {
  const terms = ui.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const h = hay(l);
  return terms.every((t) => h.includes(t));
}

function inFilter(l) {
  const f = ui.filter;
  if (f === 'all') return true;
  if (f === 'fav') return l.favorite;
  if (f === 'recent') return l.lastOpened > 0;
  if (f === 'popular') return l.opens > 0;
  if (f === 'none') return !l.category;
  return l.category === f.slice(4);
}

function sortList(list) {
  const out = [...list];
  switch (ui.filter === 'recent' ? 'recent' : ui.filter === 'popular' ? 'popular' : state.settings.sort) {
    case 'recent': return out.sort((a, b) => b.lastOpened - a.lastOpened).slice(0, 30);
    case 'popular': return out.sort((a, b) => b.opens - a.opens).slice(0, 30);
    case 'az': return out.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
    case 'newest': return out.sort((a, b) => b.created - a.created);
    case 'opens': return out.sort((a, b) => b.opens - a.opens || a.title.localeCompare(b.title));
    default: return ui.filter === 'fav' ? store.favoriteLinks().filter((l) => out.includes(l)) : out;
  }
}

/** Links in the current search + filter scope (before tag narrowing). */
const scopeLinks = () => state.links.filter((l) => matchesQuery(l) && inFilter(l));
const visibleLinks = () => scopeLinks().filter((l) => [...ui.tags].every((t) => l.tags.includes(t)));
const isFiltering = () => !!ui.query.trim() || ui.tags.size > 0;
const canReorder = () => state.settings.sort === 'manual' && !isFiltering() && (ui.filter === 'all' || ui.filter.startsWith('cat:') || ui.filter === 'none');

/* =========================================================
   Rendering
   ========================================================= */
function render() {
  // Drop a stale category filter (e.g. category was deleted).
  if (ui.filter.startsWith('cat:') && !store.findCategory(ui.filter.slice(4))) ui.filter = 'all';
  if (ui.filter === 'none' && !state.links.some((l) => !l.category)) ui.filter = 'all';
  for (const t of [...ui.tags]) if (!state.links.some((l) => l.tags.includes(t))) ui.tags.delete(t);

  applyTheme();
  renderChips();
  renderTags();
  renderStats();
  renderBanners();
  renderFavorites();
  renderContent();

  const s = state.settings;
  $('#sort').value = s.sort;
  $('#view-grid').setAttribute('aria-pressed', String(s.view === 'grid'));
  $('#view-list').setAttribute('aria-pressed', String(s.view === 'list'));
  $('#export-dot').hidden = !(state.source === 'local' && state.changes > 0 && state.links.length > 0);
}

function applyTheme() {
  const t = state.settings.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
}

function chip(label, { key, count, color, selected }) {
  return el('button', {
    type: 'button', class: 'chip', role: 'tab', 'aria-selected': String(selected), dataset: { filter: key },
    style: color ? { '--c': color } : null,
  }, color ? el('span', { class: 'swatch' }) : null, label, count != null ? el('span', { class: 'n' }, count) : null);
}

function renderChips() {
  const L = state.links;
  const nodes = [chip('All', { key: 'all', count: L.length, selected: ui.filter === 'all' })];
  const favs = L.filter((l) => l.favorite).length;
  if (favs) nodes.push(chip('★ Favorites', { key: 'fav', count: favs, selected: ui.filter === 'fav' }));
  if (L.some((l) => l.lastOpened)) nodes.push(chip('Recent', { key: 'recent', selected: ui.filter === 'recent' }));
  if (L.some((l) => l.opens)) nodes.push(chip('Most used', { key: 'popular', selected: ui.filter === 'popular' }));
  if (state.categories.length || L.some((l) => !l.category)) nodes.push(el('span', { class: 'chip-sep', 'aria-hidden': 'true' }));
  for (const c of state.categories) {
    nodes.push(chip(c.name, { key: 'cat:' + c.name, count: L.filter((l) => l.category === c.name).length, color: c.color, selected: ui.filter === 'cat:' + c.name }));
  }
  const loose = L.filter((l) => !l.category).length;
  if (loose && state.categories.length) nodes.push(chip(store.UNCATEGORIZED, { key: 'none', count: loose, selected: ui.filter === 'none' }));
  nodes.push(el('button', { type: 'button', class: 'chip chip-manage', title: 'Add, rename, reorder or delete groups', onclick: () => dlg.openCategories() }, icon('folder'), 'Manage groups'));
  $('#filter-chips').replaceChildren(...nodes);
}

function renderTags() {
  const counts = new Map();
  for (const l of scopeLinks()) for (const t of l.tags) counts.set(t, (counts.get(t) || 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 16).map(([t]) => t);
  for (const t of ui.tags) if (!top.includes(t)) top.push(t);
  const nodes = top.map((t) => el('button', { type: 'button', class: 'chip' + (ui.tags.has(t) ? ' active' : ''), dataset: { tag: t }, 'aria-pressed': String(ui.tags.has(t)) }, '#' + t));
  if (ui.tags.size) nodes.push(el('button', { type: 'button', class: 'chip', dataset: { clearTags: '1' } }, 'Clear tags'));
  $('#tag-chips').replaceChildren(...nodes);
}

function renderStats() {
  const total = state.links.length;
  const shown = visibleLinks().length;
  const cats = state.categories.length;
  let text = '';
  if (!total) text = '';
  else if (isFiltering() || ui.filter !== 'all') text = `Showing ${shown} of ${total} link${total === 1 ? '' : 's'}`;
  else text = `${total} link${total === 1 ? '' : 's'}${cats ? ` in ${cats} categor${cats === 1 ? 'y' : 'ies'}` : ''}`;
  if (ui.query.trim() && shown) text += ' · press Enter to open the first result';
  $('#stats').textContent = text;
}

function renderBanners() {
  const nodes = [];
  if (state.loadError && !state.links.length) {
    nodes.push(el('div', { class: 'banner warn' }, el('p', {}, 'Couldn’t read the starter links (check data/default-links.js). You can still add links or import your own file.')));
  } else if (state.source === 'default' && !ui.dismissed.starter) {
    nodes.push(el('div', { class: 'banner' },
      el('p', {}, el('strong', {}, 'Welcome! '), 'These are starter links. Import your own JSON or just start adding — your links are saved privately in this browser and nobody else can see them.'),
      el('div', { class: 'btn-row' },
        el('button', { type: 'button', class: 'btn btn-sm btn-primary', onclick: openFilePicker }, 'Import my links'),
        el('button', { type: 'button', class: 'btn btn-sm', onclick: () => dlg.startFromScratch() }, 'Start from scratch'),
        el('button', { type: 'button', class: 'btn btn-sm', onclick: () => dlg.openCategories() }, 'Manage groups'),
        el('button', { type: 'button', class: 'btn btn-sm', onclick: () => ((ui.dismissed.starter = true), render()) }, 'Dismiss'))));
  } else if (state.source === 'local' && state.changes >= 5 && !ui.dismissed.backup) {
    nodes.push(el('div', { class: 'banner' },
      el('p', {}, el('strong', {}, `${state.changes} changes since your last backup. `), 'Your links live only in this browser, so clearing site data would erase them. Export a copy to keep them safe.'),
      el('div', { class: 'btn-row' },
        el('button', { type: 'button', class: 'btn btn-sm btn-primary', onclick: doExport }, 'Export now'),
        el('button', { type: 'button', class: 'btn btn-sm', onclick: () => ((ui.dismissed.backup = true), render()) }, 'Later'))));
  }
  $('#banners').replaceChildren(...nodes);
}

/* ---------- link visuals ---------- */
function avatar(l, small = false) {
  const host = hostOf(l.url);
  const node = el('span', { class: 'avatar' + (small ? ' sm' : '') }, (l.title || '?').trim().charAt(0).toUpperCase());
  node.style.setProperty('--h', hueFor(host || l.title));
  if (state.settings.favicons && host && /^https?:/.test(l.url)) {
    const img = el('img', { alt: '', loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer', src: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64` });
    img.addEventListener('error', () => img.remove());
    node.append(img);
  }
  return node;
}

function anchorProps(l) {
  const external = /^https?:/i.test(l.url);
  return {
    href: l.url,
    target: external && state.settings.newTab ? '_blank' : null,
    rel: external ? 'noopener noreferrer' : null,
    dataset: { id: l.id },
  };
}

function renderFavorites() {
  const box = $('#favorites');
  const favs = store.favoriteLinks();
  if (ui.filter !== 'all' || isFiltering() || !favs.length) return box.replaceChildren();
  box.replaceChildren(
    el('h2', { class: 'section-label' }, icon('star', 'ic-fill'), 'Favorites', favs.length > 1 ? el('span', { class: 'section-hint' }, 'drag to reorder') : null),
    el('div', { class: 'fav-strip' }, favs.map((l) => el('a', { class: 'fav-tile', draggable: favs.length > 1, ...anchorProps(l), title: `${l.title} — ${l.url}` }, avatar(l, true), el('span', { class: 't' }, l.title))))
  );
}

function card(l, drag) {
  const color = l.category ? store.categoryColor(l.category) : 'var(--muted)';
  const showCat = !(state.settings.grouped && ui.filter === 'all' && !isFiltering());
  return el('article', { class: 'card', draggable: drag, dataset: { id: l.id }, style: { '--c': color } },
    el('div', { class: 'card-head' },
      avatar(l),
      el('div', { class: 'card-title' }, el('a', { class: 'card-link', ...anchorProps(l) }, l.title), el('span', { class: 'host' }, hostOf(l.url) || l.url)),
      el('div', { class: 'card-actions' },
        // Edit/Delete float above the card's top edge on hover so they never cover the title.
        el('span', { class: 'card-menu' },
          el('button', { type: 'button', class: 'act', dataset: { act: 'edit' }, 'aria-label': `Edit ${l.title}`, title: 'Edit' }, icon('pencil')),
          el('button', { type: 'button', class: 'act del', dataset: { act: 'del' }, 'aria-label': `Delete ${l.title}`, title: 'Delete' }, icon('trash'))),
        // The star always sits in the same corner; it is only shown when set (or on hover).
        el('button', { type: 'button', class: 'act fav' + (l.favorite ? ' is-on' : ''), dataset: { act: 'fav' }, 'aria-pressed': String(l.favorite), 'aria-label': l.favorite ? `Remove ${l.title} from favorites` : `Add ${l.title} to favorites`, title: l.favorite ? 'Remove from favorites' : 'Add to favorites' }, icon('star')))),
    // Always present so the list view keeps its description column (hidden in the grid when empty).
    el('p', { class: 'desc' + (l.description ? '' : ' empty') }, l.description || null),
    (l.tags.length || showCat || l.notes)
      ? el('div', { class: 'card-foot' },
        el('div', { class: 'card-tags' }, l.tags.slice(0, 4).map((t) => el('button', { type: 'button', class: 'tag', dataset: { tag: t } }, '#' + t))),
        el('span', { class: 'foot-meta' },
          showCat && l.category ? el('span', { class: 'cat-label' }, l.category) : null,
          l.notes ? el('span', { class: 'note-flag', title: l.notes }, icon('note')) : null))
      : null
  );
}

function renderContent() {
  const root = $('#content');
  root.classList.toggle('is-list', state.settings.view === 'list');
  const list = visibleLinks();

  if (!state.links.length) {
    return root.replaceChildren(emptyState('No links yet', 'Add your first link, paste a bunch at once, or import a JSON or bookmarks file.', true));
  }
  if (!list.length) {
    const q = ui.query.trim();
    const maybeUrl = q && normalizeUrl(q);
    const node = emptyState(q ? `Nothing matches “${q}”` : 'Nothing here yet', q ? 'Try a different word, or clear the filters.' : 'No links in this view.', false);
    if (maybeUrl) {
      node.querySelector('.btn-row').append(el('button', { type: 'button', class: 'btn btn-primary', onclick: () => dlg.openLinkDialog({ prefill: { url: q } }) }, icon('plus'), `Save “${q}”`));
    }
    return root.replaceChildren(node);
  }

  const drag = canReorder();
  const grouped = state.settings.grouped && ui.filter === 'all' && !isFiltering();

  if (grouped) {
    const sections = [];
    const buckets = state.categories.map((c) => ({ name: c.name, color: c.color, links: [] }));
    const loose = { name: store.UNCATEGORIZED, color: 'var(--muted)', links: [], none: true };
    for (const l of list) (buckets.find((b) => b.name === l.category) || loose).links.push(l);
    if (loose.links.length && state.categories.length) buckets.push(loose);
    else if (loose.links.length) buckets.push({ ...loose, name: 'All links' });
    for (const b of buckets) {
      if (!b.links.length) continue;
      const collapsed = !!state.settings.collapsed[b.name];
      sections.push(el('section', { class: 'group' + (collapsed ? ' collapsed' : ''), style: { '--c': b.color } },
        el('button', { type: 'button', class: 'group-head', dataset: { group: b.name, cat: b.none || b.name === 'All links' ? store.UNCATEGORIZED : b.name }, 'aria-expanded': String(!collapsed) },
          el('span', { class: 'swatch' }), el('h2', {}, b.name), el('span', { class: 'count' }, b.links.length), icon('chevron')),
        el('div', { class: 'grid' }, sortList(b.links).map((l) => card(l, drag)))));
    }
    return root.replaceChildren(...sections);
  }

  const heading = { fav: 'Favorites', recent: 'Recently opened', popular: 'Most used', none: store.UNCATEGORIZED }[ui.filter] || (ui.filter.startsWith('cat:') ? ui.filter.slice(4) : isFiltering() ? 'Results' : 'All links');
  root.replaceChildren(
    el('h2', { class: 'section-label flat-head' }, heading),
    el('div', { class: 'grid' }, sortList(list).map((l) => card(l, drag)))
  );
}

function emptyState(title, text, showActions) {
  const row = el('div', { class: 'btn-row' });
  if (showActions) {
    row.append(
      el('button', { type: 'button', class: 'btn btn-primary', onclick: () => dlg.openLinkDialog() }, icon('plus'), 'Add a link'),
      el('button', { type: 'button', class: 'btn', onclick: () => dlg.openCategories() }, icon('folder'), 'Add a group'),
      el('button', { type: 'button', class: 'btn', onclick: openFilePicker }, icon('upload'), 'Import file')
    );
  }
  return el('div', { class: 'empty' }, el('div', { class: 'big', 'aria-hidden': 'true' }, showActions ? '🔗' : '🔍'), el('h2', {}, title), el('p', {}, text), row);
}

/* =========================================================
   Actions
   ========================================================= */
function doExport() {
  if (!state.links.length) return dlg.toast('Nothing to export yet.', { error: true });
  const n = state.links.length;
  downloadFile(`quick-links-${dateStamp()}.json`, JSON.stringify(store.exportData(), null, 2));
  store.markExported();
  ui.dismissed.backup = false;
  dlg.toast(`Exported ${n} link${n === 1 ? '' : 's'} — check your downloads.`);
}

function openFilePicker() {
  const input = $('#file-input');
  input.value = '';
  input.click();
}

async function handleFile(file) {
  if (!file) return;
  if (file.size > 25 * 1024 * 1024) return dlg.toast('That file is too large.', { error: true });
  let parsed;
  try {
    const text = await file.text();
    parsed = /\.html?$/i.test(file.name) || /^\s*</.test(text) ? store.parseBookmarksHtml(text) : store.parseImport(JSON.parse(text));
  } catch (e) {
    return dlg.toast(e instanceof SyntaxError ? 'That file isn’t valid JSON.' : e.message || 'Could not read that file.', { error: true });
  }
  if (!parsed.links.length) return dlg.toast('No valid links found in that file.', { error: true });

  let mode = 'replace';
  if (state.source === 'local' && state.links.length) {
    const c = parsed.categories.length;
    mode = await dlg.chooseImportMode(`Found ${parsed.links.length} link${parsed.links.length === 1 ? '' : 's'} in ${c} categor${c === 1 ? 'y' : 'ies'} in “${file.name}”.`);
    if (!mode) return;
  }
  const snap = store.snapshot();
  const wasStarter = state.source === 'default';
  const res = store.importData(parsed, mode);
  const msg = mode === 'merge'
    ? `Added ${res.added} link${res.added === 1 ? '' : 's'}${res.skipped ? ` · ${res.skipped} duplicate${res.skipped === 1 ? '' : 's'} skipped` : ''}`
    : `Imported ${res.added} link${res.added === 1 ? '' : 's'}${wasStarter ? ' (replaced the starter links)' : ''}`;
  dlg.toast(msg, { action: { label: 'Undo', fn: () => store.restoreSnapshot(snap) } });
}

function toggleTheme() {
  const dark = document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches;
  store.setSetting({ theme: dark ? 'light' : 'dark' });
}

/* =========================================================
   Events
   ========================================================= */
function wireEvents() {
  $('#btn-add').addEventListener('click', () => dlg.openLinkDialog());
  $('#btn-groups').addEventListener('click', dlg.openCategories);
  $('#btn-import').addEventListener('click', openFilePicker);
  $('#btn-export').addEventListener('click', doExport);
  $('#btn-settings').addEventListener('click', dlg.openSettings);
  $('#btn-theme').addEventListener('click', toggleTheme);
  $('#file-input').addEventListener('change', (e) => handleFile(e.target.files[0]));

  $('#btn-install').addEventListener('click', async () => {
    const ev = ui.installEvent;
    if (!ev) return;
    ev.prompt();
    await ev.userChoice.catch(() => {});
    ui.installEvent = null;
    $('#btn-install').hidden = true;
  });
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    ui.installEvent = e;
    $('#btn-install').hidden = false;
  });
  window.addEventListener('appinstalled', () => {
    ui.installEvent = null;
    $('#btn-install').hidden = true;
    dlg.toast('Installed! Find Quick Links Hub with your other apps.');
  });

  // Search
  const search = $('#search');
  search.addEventListener('input', () => {
    ui.query = search.value;
    render();
  });
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const first = $('#content .card-link');
      if (first) first.click();
    } else if (e.key === 'Escape') {
      if (search.value) {
        search.value = '';
        ui.query = '';
        render();
      } else search.blur();
    }
  });

  // Filters, sort, view
  $('#filter-chips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-filter]');
    if (!b) return;
    ui.filter = b.dataset.filter;
    render();
  });
  $('#tag-chips').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.clearTags) ui.tags.clear();
    else toggleTag(b.dataset.tag);
    render();
  });
  $('#sort').addEventListener('change', (e) => store.setSetting({ sort: e.target.value }));
  $('#view-grid').addEventListener('click', () => store.setSetting({ view: 'grid' }));
  $('#view-list').addEventListener('click', () => store.setSetting({ view: 'list' }));

  // Open tracking (any click on a link, including middle-click)
  const track = (e) => {
    const a = e.target.closest('a[data-id]');
    if (a && (e.type === 'click' || e.button === 1)) store.recordOpen(a.dataset.id);
  };
  document.addEventListener('click', track);
  document.addEventListener('auxclick', track);

  // Card + group interactions
  $('#content').addEventListener('click', (e) => {
    const head = e.target.closest('.group-head');
    if (head) {
      const name = head.dataset.group;
      store.setSetting({ collapsed: { ...state.settings.collapsed, [name]: !state.settings.collapsed[name] } });
      return;
    }
    const tag = e.target.closest('.tag[data-tag]');
    if (tag) {
      toggleTag(tag.dataset.tag);
      return render();
    }
    const act = e.target.closest('[data-act]');
    if (!act) return;
    const id = act.closest('.card').dataset.id;
    if (act.dataset.act === 'fav') store.toggleFavorite(id);
    else if (act.dataset.act === 'edit') dlg.openLinkDialog({ link: store.getLink(id) });
    else if (act.dataset.act === 'del') {
      const removed = store.removeLink(id);
      if (removed) dlg.toast(`Deleted “${removed.link.title}”`, { action: { label: 'Undo', fn: () => store.restoreLink(removed) } });
    }
  });

  wireDragAndDrop();
  wireFavoriteDrag();
  wireFileDrop();

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    const typing = t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey)) {
      if (dlg.anyDialogOpen()) return;
      e.preventDefault();
      search.focus();
      search.select();
    } else if (e.key.toLowerCase() === 'n' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !dlg.anyDialogOpen()) {
      e.preventDefault();
      dlg.openLinkDialog();
    }
  });

  // Refresh "Recent"/"Most used" when coming back from a link in another tab.
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && render());
}

function toggleTag(t) {
  if (ui.tags.has(t)) ui.tags.delete(t);
  else ui.tags.add(t);
}

/* ---------- drag to reorder ---------- */
function wireDragAndDrop() {
  const root = $('#content');
  let dragId = null;
  const clear = () => {
    $$('.drop-before, .drop-after, .drop-target', root).forEach((n) => n.classList.remove('drop-before', 'drop-after', 'drop-target'));
  };
  const placeAfter = (cardEl, e) => {
    const r = cardEl.getBoundingClientRect();
    return state.settings.view === 'list' ? e.clientY > r.top + r.height / 2 : e.clientX > r.left + r.width / 2;
  };

  root.addEventListener('dragstart', (e) => {
    const c = e.target.closest?.('.card');
    if (!c || !canReorder()) return e.preventDefault();
    dragId = c.dataset.id;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragId);
    requestAnimationFrame(() => c.classList.add('dragging'));
  });
  root.addEventListener('dragover', (e) => {
    if (!dragId) return;
    const c = e.target.closest('.card');
    const head = e.target.closest('.group-head');
    if (!c && !head) return;
    e.preventDefault();
    clear();
    if (head) head.classList.add('drop-target');
    else if (c.dataset.id !== dragId) c.classList.add(placeAfter(c, e) ? 'drop-after' : 'drop-before');
  });
  root.addEventListener('dragleave', (e) => {
    if (!root.contains(e.relatedTarget)) clear();
  });
  root.addEventListener('drop', (e) => {
    if (!dragId) return;
    const c = e.target.closest('.card');
    const head = e.target.closest('.group-head');
    const id = dragId;
    dragId = null;
    clear();
    if (head) {
      e.preventDefault();
      store.moveLink(id, null, { category: head.dataset.cat });
    } else if (c && c.dataset.id !== id) {
      e.preventDefault();
      const target = store.getLink(c.dataset.id);
      const grouped = state.settings.grouped && ui.filter === 'all';
      store.moveLink(id, c.dataset.id, { after: placeAfter(c, e), category: grouped ? target.category : undefined });
    }
  });
  root.addEventListener('dragend', () => {
    dragId = null;
    clear();
    $$('.dragging', root).forEach((n) => n.classList.remove('dragging'));
  });
}

/* ---------- drag to reorder favorites ---------- */
function wireFavoriteDrag() {
  const box = $('#favorites');
  let dragId = null;
  const clear = () => $$('.drop-before, .drop-after', box).forEach((n) => n.classList.remove('drop-before', 'drop-after'));
  const after = (tile, e) => e.clientX > tile.getBoundingClientRect().left + tile.offsetWidth / 2;

  box.addEventListener('dragstart', (e) => {
    const t = e.target.closest?.('.fav-tile');
    if (!t) return;
    dragId = t.dataset.id;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragId);
    requestAnimationFrame(() => t.classList.add('dragging'));
  });
  box.addEventListener('dragover', (e) => {
    if (!dragId) return;
    const t = e.target.closest('.fav-tile');
    if (!t) return;
    e.preventDefault();
    clear();
    if (t.dataset.id !== dragId) t.classList.add(after(t, e) ? 'drop-after' : 'drop-before');
  });
  box.addEventListener('dragleave', (e) => {
    if (!box.contains(e.relatedTarget)) clear();
  });
  box.addEventListener('drop', (e) => {
    if (!dragId) return;
    const t = e.target.closest('.fav-tile');
    const id = dragId;
    dragId = null;
    clear();
    if (t && t.dataset.id !== id) {
      e.preventDefault();
      store.moveFavorite(id, t.dataset.id, { after: after(t, e) });
    }
  });
  box.addEventListener('dragend', () => {
    dragId = null;
    clear();
    $$('.dragging', box).forEach((n) => n.classList.remove('dragging'));
  });
}

/* ---------- drop a file anywhere to import ---------- */
function wireFileDrop() {
  const overlay = $('#drop-overlay');
  let depth = 0;
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    depth++;
    overlay.hidden = false;
  });
  window.addEventListener('dragleave', (e) => {
    if (!hasFiles(e)) return;
    if (--depth <= 0) {
      depth = 0;
      overlay.hidden = true;
    }
  });
  window.addEventListener('dragover', (e) => hasFiles(e) && e.preventDefault());
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0;
    overlay.hidden = true;
    handleFile(e.dataTransfer.files[0]);
  });
}

/* ---------- "?add=URL" (bookmarklet) and Web Share Target ---------- */
function handleLaunchParams() {
  const p = new URLSearchParams(location.search);
  let url = p.get('add') || p.get('url') || '';
  const title = p.get('title') || '';
  if (!url) url = (p.get('text') || '').match(/https?:\/\/\S+/)?.[0] || '';
  if (!url && !p.has('new')) return;
  history.replaceState(null, '', location.pathname + location.hash);
  dlg.openLinkDialog({ prefill: { url, title } });
}

/* =========================================================
   Boot
   ========================================================= */
async function boot() {
  window.__qlhBooted = true; // lets index.html know the modules loaded
  dlg.wireDialogs();
  dlg.wireLinkDialog();
  dlg.wireCategories();
  dlg.wireSettings({ onExport: doExport, onImport: openFilePicker });
  wireEvents();

  store.onStorageError(() => dlg.toast('Couldn’t save — your browser’s storage is full or blocked. Export a backup!', { error: true, timeout: 9000 }));
  store.subscribe(() => render());
  await store.init();
  handleLaunchParams();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

boot();
})();
