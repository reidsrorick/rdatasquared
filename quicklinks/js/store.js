(function () {
'use strict';
/* Data layer: everything lives in localStorage on THIS device only.
 *
 * Sources of truth
 *   source === 'default' : visitor hasn't changed anything; showing data/default-links.js (never written to storage)
 *   source === 'local'   : visitor's own data, persisted in localStorage
 */
const { uid, normalizeUrl, urlKey, titleFromUrl, parseTags, toMs } = QLH.util;

const DATA_KEY = 'qlh:data:v1';
const SETTINGS_KEY = 'qlh:settings:v1';
const UNCATEGORIZED = 'Uncategorized';

const PALETTE = ['#ffb300', '#ff7a45', '#e5484d', '#d6409f', '#8e4ec6', '#3e63dd', '#0090ff', '#12a594', '#30a46c', '#8b8d98'];

const DEFAULT_SETTINGS = {
  theme: 'system', // system | light | dark
  newTab: true, // open links in a new tab
  favicons: false, // fetch site icons from a third party (off = fully private)
  grouped: true, // group cards by category on the "All" view
  view: 'grid', // grid | list
  sort: 'manual', // manual | az | newest | opens
  collapsed: {}, // { [categoryName]: true }
};

const state = {
  categories: [], // [{ name, color }]
  links: [], // [{ id, title, url, description, notes, category, tags[], favorite, created, lastOpened, opens }]
  source: 'default',
  loadError: false,
  lastExportedAt: 0,
  changes: 0, // edits since last export (drives the "back up" nudge)
  settings: { ...DEFAULT_SETTINGS },
};

/* ---------- tiny pub/sub ---------- */
const subs = new Set();
const subscribe = (fn) => (subs.add(fn), () => subs.delete(fn));
const emit = () => subs.forEach((fn) => fn(state));

let errorHandler = () => {};
const onStorageError = (fn) => (errorHandler = fn);

/* ---------- persistence ---------- */
function persist() {
  if (state.source !== 'local') return true;
  try {
    localStorage.setItem(
      DATA_KEY,
      JSON.stringify({
        version: 1,
        categories: state.categories,
        links: state.links,
        lastExportedAt: state.lastExportedAt,
        changes: state.changes,
      })
    );
    return true;
  } catch (e) {
    errorHandler(e);
    return false;
  }
}

function readLocal() {
  try {
    const raw = localStorage.getItem(DATA_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    state.settings = { ...DEFAULT_SETTINGS, ...(raw && typeof raw === 'object' ? raw : {}) };
  } catch {
    state.settings = { ...DEFAULT_SETTINGS };
  }
}

function setSetting(patch) {
  Object.assign(state.settings, patch);
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
  } catch (e) {
    errorHandler(e);
  }
  emit();
}

function applyLocal(raw) {
  const parsed = parseImport(raw);
  state.categories = parsed.categories;
  state.links = parsed.links;
  state.lastExportedAt = toMs(raw.lastExportedAt);
  state.changes = Math.max(0, parseInt(raw.changes) || 0);
  state.source = 'local';
  state.loadError = false;
}

/* The starter links come from data/default-links.js (a <script> that sets window.QLH_DEFAULT_LINKS),
   because browsers don't let a page opened from disk fetch() a neighbouring .json file. */
async function loadDefaults() {
  try {
    const parsed = parseImport(window.QLH_DEFAULT_LINKS);
    state.categories = parsed.categories;
    state.links = parsed.links;
    state.loadError = false;
  } catch {
    state.categories = [];
    state.links = [];
    state.loadError = true;
  }
  state.source = 'default';
  state.lastExportedAt = 0;
  state.changes = 0;
}

async function init() {
  loadSettings();
  const raw = readLocal();
  if (raw) {
    try {
      applyLocal(raw);
    } catch {
      await loadDefaults();
    }
  } else {
    await loadDefaults();
  }

  // Keep multiple tabs in sync.
  window.addEventListener('storage', (e) => {
    if (e.key === SETTINGS_KEY) {
      loadSettings();
      emit();
    } else if (e.key === DATA_KEY || e.key === null) {
      const r = readLocal();
      if (r) {
        try {
          applyLocal(r);
        } catch {}
        emit();
      }
    }
  });

  // Ask the browser not to evict our data under storage pressure (best-effort).
  navigator.storage?.persist?.().catch(() => {});
  emit();
}

/* ---------- parsing / cleaning ---------- */
const validColor = (c) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c.trim()) ? c.trim().toLowerCase() : '');
const str = (v, max) => (typeof v === 'string' ? v : v == null ? '' : String(v)).trim().slice(0, max);

function cleanLink(r, idToName) {
  if (!r || typeof r !== 'object') return null;
  const url = normalizeUrl(r.url ?? r.href ?? r.link);
  if (!url) return null;
  let category = str(r.category ?? r.folder, 60);
  if (category && idToName?.has(category)) category = idToName.get(category);
  return {
    id: typeof r.id === 'string' && r.id ? r.id : uid(),
    title: str(r.title ?? r.name, 200) || titleFromUrl(url),
    url,
    description: str(r.description ?? r.desc, 300),
    notes: str(r.notes, 2000),
    category,
    tags: parseTags(r.tags),
    favorite: !!(r.favorite ?? r.favourite ?? r.starred),
    favRank: Math.max(0, parseInt(r.favRank) || 0), // position among favorites (0 = not ordered yet)
    created: toMs(r.created ?? r.createdAt) || Date.now(),
    lastOpened: toMs(r.lastOpened ?? r.lastUsed),
    opens: Math.max(0, parseInt(r.opens ?? r.openCount) || 0),
  };
}

function addCat(cats, name, color) {
  if (!name || cats.some((c) => c.name.toLowerCase() === name.toLowerCase())) return;
  cats.push({ name, color: validColor(color) || PALETTE[cats.length % PALETTE.length] });
}

/** Accepts our export, the older Quick Links Hub export, or a bare array of links. */
function parseImport(json) {
  let rawLinks;
  let rawCats = [];
  if (Array.isArray(json)) rawLinks = json;
  else if (json && typeof json === 'object' && Array.isArray(json.links)) {
    rawLinks = json.links;
    if (Array.isArray(json.categories)) rawCats = json.categories;
  } else throw new Error('That file doesn’t look like a Quick Links export.');

  const idToName = new Map();
  const categories = [];
  for (const c of rawCats) {
    const name = str(typeof c === 'string' ? c : c?.name, 60);
    if (!name) continue;
    if (c?.id != null) idToName.set(String(c.id), name);
    addCat(categories, name, c?.color);
  }
  const links = [];
  for (const r of rawLinks.slice(0, 20000)) {
    const l = cleanLink(r, idToName);
    if (!l) continue;
    links.push(l);
    addCat(categories, l.category);
  }
  // Normalise category casing against the canonical list.
  for (const l of links) if (l.category) l.category = categories.find((c) => c.name.toLowerCase() === l.category.toLowerCase()).name;
  return { categories, links };
}

/** Browser bookmark exports (Netscape HTML): folders become categories. */
function parseBookmarksHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const links = [];
  for (const a of doc.querySelectorAll('a[href]')) {
    let cat = '';
    let dl = a.closest('dl');
    while (dl) {
      const dt = dl.parentElement;
      const h3 = dt?.querySelector(':scope > h3');
      if (h3) {
        cat = h3.textContent.trim();
        break;
      }
      dl = dt ? dt.closest('dl') : null;
    }
    links.push({
      title: a.textContent.trim(),
      url: a.getAttribute('href'),
      category: cat,
      created: (parseInt(a.getAttribute('add_date')) || 0) * 1000,
    });
  }
  return parseImport({ links });
}

/** Pasted text -> [{title,url}]. Understands "Title | url", "[Title](url)", or bare URLs. */
const URL_RE = /((?:https?:\/\/|mailto:|tel:)[^\s<>"')\]]+|(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#][^\s<>"')\]]*)?)/i;
function parseBulkLines(text) {
  const items = [];
  const rejected = [];
  for (let line of String(text).split(/\r?\n/)) {
    line = line.trim();
    if (!line || line.startsWith('#')) continue;
    let title = '';
    let url = '';
    const md = line.match(/\[([^\]]*)\]\(([^)\s]+)\)/);
    if (md) {
      title = md[1];
      url = normalizeUrl(md[2]);
    } else {
      const parts = line.split(/\s*\|\s*|\t+/).map((s) => s.trim()).filter(Boolean);
      if (parts.length > 1) {
        let ui = parts.findIndex((p) => /^(https?:|mailto:|tel:)/i.test(p) && normalizeUrl(p));
        if (ui < 0) ui = parts.findIndex((p) => normalizeUrl(p));
        if (ui >= 0) {
          url = normalizeUrl(parts[ui]);
          title = parts.filter((_, i) => i !== ui)[0] || '';
        }
      }
      if (!url) {
        const m = line.match(URL_RE);
        if (m) {
          url = normalizeUrl(m[0]);
          title = line.replace(m[0], '').replace(/^[\s\-–—:|,]+|[\s\-–—:|,]+$/g, '').trim();
        }
      }
    }
    if (url) items.push({ title: title || titleFromUrl(url), url });
    else rejected.push(line);
  }
  return { items, rejected };
}

/* ---------- categories ---------- */
const findCategory = (name) => state.categories.find((c) => c.name.toLowerCase() === String(name).toLowerCase());
const categoryColor = (name) => findCategory(name)?.color || 'var(--muted)';

/** Returns the canonical (existing) spelling, creating the category if new. '' stays ''. */
function ensureCategory(name) {
  name = str(name, 60);
  if (!name || name.toLowerCase() === UNCATEGORIZED.toLowerCase()) return '';
  const hit = findCategory(name);
  if (hit) return hit.name;
  state.categories.push({ name, color: PALETTE[state.categories.length % PALETTE.length] });
  return name;
}

function commit() {
  state.source = 'local';
  state.changes++;
  persist();
  emit();
}

function addCategory(name, color) {
  name = str(name, 60);
  if (!name || findCategory(name) || name.toLowerCase() === UNCATEGORIZED.toLowerCase()) return false;
  state.categories.push({ name, color: validColor(color) || PALETTE[state.categories.length % PALETTE.length] });
  commit();
  return true;
}

function renameCategory(oldName, newName) {
  newName = str(newName, 60);
  const cat = findCategory(oldName);
  if (!cat || !newName || newName === cat.name) return !!cat && newName === cat.name;
  const clash = findCategory(newName);
  if ((clash && clash !== cat) || newName.toLowerCase() === UNCATEGORIZED.toLowerCase()) return false;
  for (const l of state.links) if (l.category === cat.name) l.category = newName;
  if (state.settings.collapsed[cat.name]) {
    const { [cat.name]: v, ...rest } = state.settings.collapsed;
    setSetting({ collapsed: { ...rest, [newName]: v } });
  }
  cat.name = newName;
  commit();
  return true;
}

function setCategoryColor(name, color) {
  const cat = findCategory(name);
  if (!cat || !validColor(color)) return;
  cat.color = validColor(color);
  commit();
}

function moveCategory(name, dir) {
  const i = state.categories.findIndex((c) => c.name === name);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= state.categories.length) return;
  [state.categories[i], state.categories[j]] = [state.categories[j], state.categories[i]];
  commit();
}

/** Drag-and-drop ordering of groups: place `name` before/after `targetName`. */
function moveCategoryTo(name, targetName, { after = false } = {}) {
  const from = state.categories.findIndex((c) => c.name === name);
  if (from < 0 || name === targetName) return;
  const [cat] = state.categories.splice(from, 1);
  const to = state.categories.findIndex((c) => c.name === targetName);
  state.categories.splice(to < 0 ? state.categories.length : after ? to + 1 : to, 0, cat);
  commit();
}

/** Sort all groups at once: 'az', 'za', 'most' (most links first) or 'least'. */
function sortCategories(mode) {
  const n = (c) => state.links.filter((l) => l.category === c.name).length;
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
  const sorters = { az: byName, za: (a, b) => byName(b, a), most: (a, b) => n(b) - n(a) || byName(a, b), least: (a, b) => n(a) - n(b) || byName(a, b) };
  if (!sorters[mode]) return;
  state.categories.sort(sorters[mode]);
  commit();
}

/** Removes a group. Its links move to Uncategorized, or are deleted too when withLinks is true. */
function deleteCategory(name, withLinks = false) {
  const i = state.categories.findIndex((c) => c.name === name);
  if (i < 0) return;
  state.categories.splice(i, 1);
  if (withLinks) state.links = state.links.filter((l) => l.category !== name);
  else for (const l of state.links) if (l.category === name) l.category = '';
  commit();
}

/* ---------- links ---------- */
const getLink = (id) => state.links.find((l) => l.id === id);

function addLink(data) {
  const link = cleanLink({ ...data, id: undefined, created: Date.now() });
  if (!link) return null;
  link.category = ensureCategory(link.category);
  state.links.push(link);
  commit();
  return link;
}

function addLinks(list, category = '') {
  const cat = ensureCategory(category);
  const keys = new Set(state.links.map((l) => urlKey(l.url)));
  let added = 0;
  let skipped = 0;
  for (const item of list) {
    const link = cleanLink({ ...item, id: undefined, category: cat, created: Date.now() });
    if (!link) continue;
    const k = urlKey(link.url);
    if (keys.has(k)) {
      skipped++;
      continue;
    }
    keys.add(k);
    state.links.push(link);
    added++;
  }
  if (added) commit();
  return { added, skipped };
}

function updateLink(id, patch) {
  const l = getLink(id);
  if (!l) return false;
  const next = cleanLink({ ...l, ...patch, id: l.id, created: l.created });
  if (!next) return false;
  next.category = ensureCategory(next.category);
  Object.assign(l, next);
  commit();
  return true;
}

function toggleFavorite(id) {
  const l = getLink(id);
  if (!l) return;
  l.favorite = !l.favorite;
  // A newly favorited link joins the end of the favorites order.
  l.favRank = l.favorite ? Math.max(0, ...state.links.map((x) => x.favRank || 0)) + 1 : 0;
  commit();
}

/** Favorites in the order the user arranged them (unranked ones keep their list order, after the ranked ones). */
function favoriteLinks() {
  return state.links
    .map((l, i) => [l, i])
    .filter(([l]) => l.favorite)
    .sort(([a, i], [b, j]) => (a.favRank || Infinity) - (b.favRank || Infinity) || i - j)
    .map(([l]) => l);
}

/** Drag-and-drop ordering of the favorites strip. */
function moveFavorite(id, targetId, { after = false } = {}) {
  const favs = favoriteLinks();
  const from = favs.findIndex((l) => l.id === id);
  if (from < 0 || id === targetId) return;
  const [moved] = favs.splice(from, 1);
  const to = favs.findIndex((l) => l.id === targetId);
  favs.splice(to < 0 ? favs.length : after ? to + 1 : to, 0, moved);
  favs.forEach((l, i) => (l.favRank = i + 1));
  commit();
}

function removeLink(id) {
  const index = state.links.findIndex((l) => l.id === id);
  if (index < 0) return null;
  const [link] = state.links.splice(index, 1);
  commit();
  return { link, index };
}

function restoreLink({ link, index }) {
  state.links.splice(Math.min(index, state.links.length), 0, link);
  ensureCategory(link.category);
  commit();
}

/** Called when a link is clicked. Silent (no re-render); only persisted for the visitor's own data. */
function recordOpen(id) {
  const l = getLink(id);
  if (!l) return;
  l.opens++;
  l.lastOpened = Date.now();
  persist();
}

/**
 * Drag-and-drop ordering. Place `id` before/after `targetId`;
 * with no target it goes to the end of `category`.
 */
function moveLink(id, targetId, { after = false, category } = {}) {
  const from = state.links.findIndex((l) => l.id === id);
  if (from < 0 || id === targetId) return;
  const [link] = state.links.splice(from, 1);
  if (category !== undefined) link.category = category === UNCATEGORIZED ? '' : ensureCategory(category);
  let to = targetId ? state.links.findIndex((l) => l.id === targetId) : -1;
  if (to >= 0) {
    state.links.splice(after ? to + 1 : to, 0, link);
  } else {
    let last = -1;
    state.links.forEach((l, i) => {
      if (l.category === link.category) last = i;
    });
    state.links.splice(last < 0 ? state.links.length : last + 1, 0, link);
  }
  commit();
}

/* ---------- import / export / reset ---------- */
function snapshot() {
  return JSON.stringify({
    categories: state.categories,
    links: state.links,
    source: state.source,
    lastExportedAt: state.lastExportedAt,
    changes: state.changes,
  });
}

async function restoreSnapshot(snap) {
  const d = JSON.parse(snap);
  Object.assign(state, { categories: d.categories, links: d.links, lastExportedAt: d.lastExportedAt, changes: d.changes, source: d.source });
  if (d.source === 'local') persist();
  else {
    try {
      localStorage.removeItem(DATA_KEY);
    } catch {}
    await loadDefaults();
  }
  emit();
}

function importData(parsed, mode) {
  if (mode === 'replace') {
    state.categories = parsed.categories;
    state.links = parsed.links;
    state.source = 'local';
    state.changes = 0;
    persist();
    emit();
    return { added: parsed.links.length, skipped: 0 };
  }
  const keys = new Set(state.links.map((l) => urlKey(l.url)));
  const ids = new Set(state.links.map((l) => l.id));
  let added = 0;
  let skipped = 0;
  for (const c of parsed.categories) addCat(state.categories, c.name, c.color);
  for (const l of parsed.links) {
    const k = urlKey(l.url);
    if (keys.has(k)) {
      skipped++;
      continue;
    }
    keys.add(k);
    if (ids.has(l.id)) l.id = uid();
    ids.add(l.id);
    l.category = ensureCategory(l.category);
    state.links.push(l);
    added++;
  }
  commit();
  return { added, skipped };
}

function exportData() {
  return {
    app: 'quick-links-hub',
    version: 1,
    exportedAt: new Date().toISOString(),
    categories: state.categories.map(({ name, color }) => ({ name, color })),
    links: state.links.map((l) => ({
      title: l.title,
      url: l.url,
      description: l.description,
      notes: l.notes,
      category: l.category,
      tags: l.tags,
      favorite: l.favorite,
      favRank: l.favRank || 0,
      created: l.created,
      lastOpened: l.lastOpened,
      opens: l.opens,
    })),
  };
}

function markExported() {
  state.lastExportedAt = Date.now();
  state.changes = 0;
  persist();
  emit();
}

async function resetToDefaults() {
  try {
    localStorage.removeItem(DATA_KEY);
  } catch {}
  await loadDefaults();
  emit();
}

/** Start from scratch: no links, no groups, no collapsed-section memory. Saved as the user's own (empty) page. */
function clearAll() {
  state.categories = [];
  state.links = [];
  state.source = 'local';
  state.changes = 0;
  if (Object.keys(state.settings.collapsed || {}).length) setSetting({ collapsed: {} });
  persist();
  emit();
}

window.QLH = window.QLH || {};
QLH.store = { UNCATEGORIZED, PALETTE, DEFAULT_SETTINGS, state, subscribe, onStorageError, setSetting, init, parseImport, parseBookmarksHtml, parseBulkLines, findCategory, categoryColor, addCategory, renameCategory, setCategoryColor, moveCategory, moveCategoryTo, sortCategories, deleteCategory, getLink, addLink, addLinks, updateLink, toggleFavorite, favoriteLinks, moveFavorite, removeLink, restoreLink, recordOpen, moveLink, snapshot, restoreSnapshot, importData, exportData, markExported, resetToDefaults, clearAll };
})();
