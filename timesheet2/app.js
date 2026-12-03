/* R Data Squared — Timesheet
 * Plain HTML/CSS/JS. Data is read from / saved to a JSON file you pick on your computer
 * (e.g. one inside OneDrive) using the File System Access API (Chrome / Edge desktop).
 * Other browsers fall back to Import / Download.
 */
(() => {
'use strict';

/* =====================================================================
 * Helpers
 * ===================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const todayISO = () => iso(new Date());
const dow = s => parse(s).getDay();
const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const fmtDate = (s, o = { month: 'short', day: 'numeric', year: 'numeric' }) => parse(s).toLocaleDateString('en-US', o);
const fmtH = n => String(Math.round((+n || 0) * 100) / 100);
const fmtPct = n => n == null ? '—' : Math.round(n * 1000) / 10 + '%';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const uid = () => 'p_' + Math.random().toString(36).slice(2, 9);
const PTO = 'pto', FLT = 'flt';          // built-in leave "projects"; leave hours never count as worked
const isLeave = id => id === PTO || id === FLT;
const PALETTE = ['#ffb300', '#4cc9f0', '#f72585', '#7bd88f', '#b388ff', '#ff7a45', '#2ec4b6', '#e9c46a', '#8ecae6', '#ef476f'];

const weekStartOf = s => addDays(s, -((dow(s) - data.settings.weekStart + 7) % 7));
const monthStartOf = s => s.slice(0, 8) + '01';
function toast(msg, bad) {
  const el = document.createElement('div');
  el.className = 'toast' + (bad ? ' bad' : '');
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), bad ? 6000 : 2600);
}
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

/* =====================================================================
 * Data model
 * ===================================================================== */
function defaults() {
  return {
    app: 'rds-timesheet', version: 1, updated: null,
    settings: { userName: '', hoursPerDay: 8, workDays: [1, 2, 3, 4, 5], weekStart: 1, targetUtilization: 80, ptoAllowance: 120, overtimeThreshold: 40 },
    weekStatus: {},     // { "YYYY-MM-DD" (week start): "Submitted" | "Posted" }  (absent = Open)
    weekRows: {},       // { "YYYY-MM-DD" (week start): [projectId, …] }  project rows added to that week
    pto: {},            // { "2026": { allowance: 120, carryover: 8 } }
    projects: [],       // { id, name, client, color, billable, budgetHours, active }
    entries: [],        // { date: "YYYY-MM-DD", project: <id | "pto">, hours, notes }
    holidays: [],       // { date, name }
    weekNotes: {}       // { "YYYY-MM-DD" (week start): "text" }
  };
}
function normalize(raw) {
  const d = defaults();
  raw = raw && typeof raw === 'object' ? raw : {};
  const s = raw.settings || {};
  d.settings.userName = String(s.userName || '');
  d.settings.overtimeThreshold = num(s.overtimeThreshold, 40, 0, 168);
  d.settings.hoursPerDay = num(s.hoursPerDay, 8, 0.5, 24);
  d.settings.workDays = Array.isArray(s.workDays) ? s.workDays.map(Number).filter(n => n >= 0 && n <= 6) : [1, 2, 3, 4, 5];
  d.settings.weekStart = s.weekStart === 0 ? 0 : 1;
  d.settings.targetUtilization = num(s.targetUtilization, 80, 0, 100);
  d.settings.ptoAllowance = num(s.ptoAllowance, 120, 0, 2000);
  d.pto = raw.pto && typeof raw.pto === 'object' ? raw.pto : {};
  d.projects = (Array.isArray(raw.projects) ? raw.projects : []).filter(p => p && p.id).map((p, i) => ({
    id: String(p.id), name: String(p.name || 'Untitled'), client: String(p.client || ''),
    code: String(p.code || ''), phase: String(p.phase || ''), phaseName: String(p.phaseName || ''),
    color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : PALETTE[i % PALETTE.length],
    billable: p.billable !== false, budgetHours: p.budgetHours > 0 ? +p.budgetHours : null, active: p.active !== false
  }));
  const seen = new Map();
  for (const e of (Array.isArray(raw.entries) ? raw.entries : [])) {
    if (!e || !isDate(e.date) || !e.project) continue;
    const h = Math.max(0, +e.hours || 0), key = e.date + '|' + e.project;
    if (seen.has(key)) { const x = seen.get(key); x.hours += h; if (e.notes) x.notes = [x.notes, e.notes].filter(Boolean).join('\n'); continue; }
    seen.set(key, { date: e.date, project: String(e.project), hours: h, notes: String(e.notes || '') });
  }
  d.entries = [...seen.values()];
  d.holidays = (Array.isArray(raw.holidays) ? raw.holidays : []).filter(h => h && isDate(h.date)).map(h => ({ date: h.date, name: String(h.name || 'Holiday') }));
  d.weekNotes = raw.weekNotes && typeof raw.weekNotes === 'object' ? raw.weekNotes : {};
  d.weekRows = {};
  for (const [k, v] of Object.entries(raw.weekRows || {})) if (isDate(k) && Array.isArray(v)) d.weekRows[k] = v.map(String);
  d.weekStatus = {};
  for (const [k, v] of Object.entries(raw.weekStatus || {})) if (isDate(k) && (v === 'Submitted' || v === 'Posted')) d.weekStatus[k] = v;
  d.updated = raw.updated || null;
  return d;
}
function num(v, def, min, max) { v = parseFloat(v); return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def; }

let data = defaults();
const idx = { byDate: new Map(), byKey: new Map(), hol: new Map(), proj: new Map() };
function reindex() {
  idx.byDate = new Map(); idx.byKey = new Map();
  for (const e of data.entries) {
    idx.byKey.set(e.date + '|' + e.project, e);
    if (!idx.byDate.has(e.date)) idx.byDate.set(e.date, []);
    idx.byDate.get(e.date).push(e);
  }
  idx.hol = new Map(data.holidays.map(h => [h.date, h.name]));
  idx.proj = new Map(data.projects.map(p => [p.id, p]));
}
const projOf = id => idx.proj.get(id);
const projName = id => id === PTO ? 'PTO' : id === FLT ? 'FLT HOL' : (projOf(id)?.name ?? '(deleted project)');
const projColor = id => isLeave(id) ? 'var(--muted)' : (projOf(id)?.color ?? '#888');
const entryOf = (date, proj) => idx.byKey.get(date + '|' + proj);
const hoursOf = (date, proj) => entryOf(date, proj)?.hours || 0;
const ptoOn = date => hoursOf(date, PTO) + hoursOf(date, FLT);   // all leave hours that day

/* ---------- UI state ---------- */
const ui = {
  tab: 'dashboard',
  period: { mode: 'month', offset: 0, from: '', to: '' },
  week: null,
  year: new Date().getFullYear(),
  log: { project: '', q: '', from: '', to: '', limit: 100 }
};
try { Object.assign(ui.period, JSON.parse(lsGet('rds-ts-period') || '{}')); } catch { /* ignore */ }
const savePeriod = () => lsSet('rds-ts-period', JSON.stringify(ui.period));

/* ---------- Mutations ---------- */
function commit() {
  reindex();
  data.updated = new Date().toISOString();
  cacheLocal();
  scheduleSave();
}
function setEntry(date, project, hours, notes) {
  hours = Math.max(0, Math.round(hours * 100) / 100);
  const key = date + '|' + project, ex = idx.byKey.get(key);
  if (hours <= 0 && !notes) { if (ex) data.entries = data.entries.filter(e => e !== ex); }
  else if (ex) { ex.hours = hours; ex.notes = notes; }
  else data.entries.push({ date, project, hours, notes });
  commit();
}

/* =====================================================================
 * Calculations: capacity, utilization, periods
 * ===================================================================== */
function dayCapacity(s) {
  if (!data.settings.workDays.includes(dow(s)) || idx.hol.has(s)) return 0;
  return Math.max(0, data.settings.hoursPerDay - ptoOn(s));
}
/** Aggregate a date range. Capacity counts through today only ("to date"); fullCap is the whole range. */
function stats(from, to) {
  const today = todayISO();
  const r = { from, to, worked: 0, billable: 0, pto: 0, ptoOnly: 0, capacity: 0, fullCap: 0, holidays: 0, byProject: new Map() };
  for (let d = from; d <= to; d = addDays(d, 1)) {
    for (const e of idx.byDate.get(d) || []) {
      if (isLeave(e.project)) { r.pto += e.hours; if (e.project === PTO) r.ptoOnly += e.hours; continue; }
      r.worked += e.hours;
      if (projOf(e.project)?.billable) r.billable += e.hours;
      r.byProject.set(e.project, (r.byProject.get(e.project) || 0) + e.hours);
    }
    const cap = dayCapacity(d);
    r.fullCap += cap;
    if (d <= today) r.capacity += cap;
    if (idx.hol.has(d) && data.settings.workDays.includes(dow(d))) r.holidays++;
  }
  r.util = r.capacity > 0 ? r.billable / r.capacity : null;
  r.totalUtil = r.capacity > 0 ? r.worked / r.capacity : null;
  return r;
}
function ptoSummary(y) {
  const cfg = data.pto[y] || {};
  const allowance = cfg.allowance ?? data.settings.ptoAllowance, carry = cfg.carryover || 0, today = todayISO();
  let used = 0, sched = 0;
  for (const e of data.entries) {
    if (e.project !== PTO || e.date.slice(0, 4) !== String(y)) continue;
    if (e.date <= today) used += e.hours; else sched += e.hours;
  }
  return { allowance, carry, total: allowance + carry, used, sched, remaining: allowance + carry - used - sched };
}
function periodRange(p) {
  const t = todayISO(), d = parse(t);
  let from, to, label;
  const f = (s, o) => fmtDate(s, o);
  if (p.mode === 'custom') {
    from = p.from || addDays(t, -29); to = p.to || t;
    if (from > to) [from, to] = [to, from];
    label = `${f(from, { month: 'short', day: 'numeric' })} – ${f(to)}`;
  } else if (p.mode === 'week') {
    from = addDays(weekStartOf(t), 7 * p.offset); to = addDays(from, 6);
    label = `${f(from, { month: 'short', day: 'numeric' })} – ${f(to)}`;
  } else if (p.mode === 'month') {
    const m = new Date(d.getFullYear(), d.getMonth() + p.offset, 1, 12);
    from = iso(m); to = iso(new Date(m.getFullYear(), m.getMonth() + 1, 0, 12));
    label = m.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  } else if (p.mode === 'quarter') {
    const q = Math.floor(d.getMonth() / 3) + p.offset, sm = new Date(d.getFullYear(), q * 3, 1, 12);
    from = iso(sm); to = iso(new Date(sm.getFullYear(), sm.getMonth() + 3, 0, 12));
    label = `Q${Math.floor(sm.getMonth() / 3) + 1} ${sm.getFullYear()}`;
  } else {
    const y = d.getFullYear() + p.offset;
    from = `${y}-01-01`; to = `${y}-12-31`; label = String(y);
  }
  return { from, to, label };
}

/* =====================================================================
 * Persistence: local cache + linked JSON file (File System Access API)
 * ===================================================================== */
const FS = {
  supported: typeof window.showOpenFilePicker === 'function',
  handle: null, name: '', lastMod: 0, lastText: '', dirty: false, saving: false, again: false,
  state: 'local', error: '', timer: null, conflict: false, dismissedInfo: false
};
const kv = {
  db() { return new Promise((res, rej) => { const r = indexedDB.open('rds-timesheet', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async get(k) { try { const db = await this.db(); return await new Promise(res => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }); } catch { return undefined; } },
  async set(k, v) { try { const db = await this.db(); await new Promise((res, rej) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); } catch { /* ignore */ } },
  async del(k) { try { const db = await this.db(); await new Promise(res => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = res; t.onerror = res; }); } catch { /* ignore */ } }
};
function cacheLocal() { lsSet('rds-ts-data', JSON.stringify(data)); lsSet('rds-ts-dirty', FS.dirty ? '1' : ''); }
function loadCache() {
  try { const raw = lsGet('rds-ts-data'); if (raw) data = normalize(JSON.parse(raw)); } catch { /* ignore */ }
  FS.dirty = lsGet('rds-ts-dirty') === '1';
  reindex();
}
const serialize = () => JSON.stringify(data, null, 2);

function setState(state, error = '') {
  FS.state = state; FS.error = error;
  const el = $('#fileStatus'); if (!el) return;
  const map = {
    local: ['', FS.supported ? 'Not linked · local only' : 'Local only'],
    saved: ['ok', `Saved · ${FS.name}`], dirty: ['busy', 'Unsaved changes…'], saving: ['busy', 'Saving…'],
    perm: ['warn', `Reconnect ${FS.name}`], error: ['bad', 'Save failed'], conflict: ['bad', 'File conflict']
  };
  const [cls, text] = map[state] || map.local;
  el.className = 'chip status ' + cls;
  el.querySelector('span').textContent = text;
  el.title = error || (FS.handle ? `Linked file: ${FS.name}` : 'Click to link a JSON data file');
  renderBanner();
}

function scheduleSave() {
  FS.dirty = true; lsSet('rds-ts-dirty', '1');
  if (!FS.handle) return;
  if (FS.state === 'perm' || FS.state === 'conflict') return;
  setState('dirty');
  clearTimeout(FS.timer);
  FS.timer = setTimeout(doSave, 500);
}
async function hasPermission(request) {
  try {
    const opts = { mode: 'readwrite' };
    if (await FS.handle.queryPermission(opts) === 'granted') return true;
    if (request) return (await FS.handle.requestPermission(opts)) === 'granted';
  } catch { /* ignore */ }
  return false;
}
async function writeFile() {
  const text = serialize();
  const w = await FS.handle.createWritable();
  await w.write(text); await w.close();
  const f = await FS.handle.getFile();
  FS.lastMod = f.lastModified; FS.lastText = text;
}
async function doSave() {
  if (!FS.handle || FS.conflict) return;
  if (FS.saving) { FS.again = true; return; }
  if (!(await hasPermission(false))) { setState('perm'); return; }
  FS.saving = true; setState('saving');
  try {
    const changed = await externalChange();
    if (changed !== false) { FS.saving = false; await resolveConflict(changed); return; }
    await writeFile();
    FS.dirty = false; lsSet('rds-ts-dirty', '');
    setState('saved');
  } catch (err) {
    console.error(err);
    setState('error', 'Could not write to the file: ' + (err.message || err));
    toast('Could not save to ' + FS.name, true);
  } finally {
    FS.saving = false;
    if (FS.again) { FS.again = false; FS.dirty = true; scheduleSave(); }
  }
}
/** Returns false if the file is unchanged since we last read/wrote it, otherwise the new file text. */
async function externalChange() {
  const f = await FS.handle.getFile();
  if (f.lastModified === FS.lastMod) return false;
  const text = await f.text();
  if (text === FS.lastText) { FS.lastMod = f.lastModified; return false; }
  return text;
}
async function loadFromFile({ seed = false } = {}) {
  const f = await FS.handle.getFile();
  const text = await f.text();
  FS.lastMod = f.lastModified;
  if (!text.trim()) {                       // empty file → start it with what we have
    await writeFile(); FS.dirty = false; lsSet('rds-ts-dirty', ''); setState('saved'); return 'seeded';
  }
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error('That file is not valid JSON, so it was left untouched.'); }
  const isEmptyObj = raw && typeof raw === 'object' && !Array.isArray(raw) && Object.keys(raw).length === 0;
  if (isEmptyObj) { await writeFile(); FS.dirty = false; lsSet('rds-ts-dirty', ''); setState('saved'); return 'seeded'; }
  if (!raw || raw.app !== 'rds-timesheet') throw new Error('That JSON file does not look like a timesheet file, so it was left untouched.');
  if (FS.dirty && text !== serialize() && !seed) {          // local edits waiting that aren't in the file
    FS.lastText = text;
    await resolveConflict(text, true); return 'conflict';
  }
  data = normalize(raw); reindex();
  FS.lastText = text; FS.dirty = false; lsSet('rds-ts-dirty', '');
  cacheLocal(); setState('saved');
  return 'loaded';
}
function resolveConflict(diskText, startup) {
  FS.conflict = true; setState('conflict');
  return new Promise(resolve => {
    showDialog(`<div class="dlg-body">
      <h2>${startup ? 'Unsaved changes on this device' : 'The file changed on disk'}</h2>
      <p class="muted">${startup
        ? `This browser has changes that were never written to <b>${esc(FS.name)}</b>, and the file has different contents.`
        : `<b>${esc(FS.name)}</b> was modified outside this page (another device via OneDrive, or by hand) while you have unsaved edits here.`}
        Which version do you want to keep?</p>
      <div class="dlg-actions">
        <button class="btn" id="cfDisk">Use the file’s version</button>
        <button class="btn primary" id="cfMine">Keep mine &amp; overwrite file</button>
      </div></div>`, { locked: true });
    $('#cfDisk').onclick = () => {
      try { data = normalize(JSON.parse(diskText)); reindex(); FS.lastText = diskText; FS.dirty = false; cacheLocal(); toast('Loaded the file’s version'); }
      catch { toast('Could not parse the file version', true); }
      finish();
    };
    $('#cfMine').onclick = async () => {
      try { await writeFile(); FS.dirty = false; lsSet('rds-ts-dirty', ''); toast('File overwritten with your version'); }
      catch (e) { toast('Could not write the file: ' + e.message, true); }
      finish();
    };
    function finish() { FS.conflict = false; closeDialog(); setState(FS.dirty ? 'dirty' : 'saved'); render(); resolve(); }
  });
}
async function onFocus() {
  if (!FS.handle || FS.saving || FS.conflict || FS.state === 'perm' || document.hidden) return;
  try {
    if (!(await hasPermission(false))) { setState('perm'); return; }
    const changed = await externalChange();
    if (changed === false) return;
    if (FS.dirty) { await resolveConflict(changed); return; }
    data = normalize(JSON.parse(changed)); reindex();
    FS.lastText = changed; FS.lastMod = (await FS.handle.getFile()).lastModified;
    cacheLocal(); render(); toast('Reloaded changes from ' + FS.name);
  } catch (e) { console.warn('focus check failed', e); }
}

const PICK_TYPES = [{ description: 'Timesheet JSON', accept: { 'application/json': ['.json'] } }];
async function linkHandle(h) {
  const hadData = data.entries.length || data.projects.length;
  FS.handle = h; FS.name = h.name;
  if (!(await hasPermission(true))) { FS.handle = null; throw new Error('Read/write permission was not granted.'); }
  const f = await h.getFile();
  if (hadData && f.size > 2) {
    const ok = await askConfirm('Replace local data?', `Linking <b>${esc(h.name)}</b> will replace the data currently stored in this browser with the file’s contents.`, 'Use the file');
    if (!ok) { FS.handle = null; return; }
  }
  try { await loadFromFile({ seed: true }); }
  catch (err) { FS.handle = null; throw err; }
  await kv.set('handle', h);
  setState('saved'); render(); toast('Linked ' + h.name);
}
async function pickOpen() {
  try {
    const [h] = await window.showOpenFilePicker({ types: PICK_TYPES, multiple: false });
    await linkHandle(h);
  } catch (e) { if (e.name !== 'AbortError') { toast(e.message, true); setState(FS.handle ? FS.state : 'local'); } }
}
async function pickCreate() {
  try {
    const h = await window.showSaveFilePicker({ suggestedName: 'timesheet.json', types: PICK_TYPES });
    await linkHandle(h);
  } catch (e) { if (e.name !== 'AbortError') toast(e.message, true); }
}
async function reconnect() {
  try {
    if (!(await hasPermission(true))) { toast('Permission was not granted', true); return; }
    await loadFromFile();
    render();
  } catch (e) { toast(e.message, true); setState('error', e.message); }
}
async function unlink() {
  FS.handle = null; FS.name = ''; await kv.del('handle'); setState('local'); render(); toast('File unlinked — data stays in this browser');
}
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* =====================================================================
 * Dialog helpers
 * ===================================================================== */
const dlg = $('#dlg');
function showDialog(html, { locked = false } = {}) {
  dlg.innerHTML = html;
  dlg.dataset.locked = locked ? '1' : '';
  if (!dlg.open) dlg.showModal();
}
function closeDialog() { if (dlg.open) dlg.close(); dlg.innerHTML = ''; }
dlg.addEventListener('cancel', e => { if (dlg.dataset.locked) e.preventDefault(); });
dlg.addEventListener('mousedown', e => { if (e.target === dlg && !dlg.dataset.locked) closeDialog(); });
function askConfirm(title, msgHtml, okLabel = 'Confirm', danger = false) {
  return new Promise(resolve => {
    showDialog(`<div class="dlg-body"><h2>${esc(title)}</h2><p class="muted">${msgHtml}</p>
      <div class="dlg-actions"><button class="btn" id="cNo">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" id="cYes">${esc(okLabel)}</button></div></div>`);
    $('#cNo').onclick = () => { closeDialog(); resolve(false); };
    $('#cYes').onclick = () => { closeDialog(); resolve(true); };
    dlg.addEventListener('close', () => resolve(false), { once: true });
  });
}

/* ---------- Entry dialog ---------- */
function projectOptions(selected) {
  const act = data.projects.filter(p => p.active || p.id === selected);
  return act.map(p => `<option value="${esc(p.id)}" ${p.id === selected ? 'selected' : ''}>${esc(p.name)}${p.client ? ' — ' + esc(p.client) : ''}</option>`).join('')
    + `<option value="${PTO}" ${selected === PTO ? 'selected' : ''}>PTO / time off</option>`
    + `<option value="${FLT}" ${selected === FLT ? 'selected' : ''}>FLT HOL (floating holiday)</option>`
    + (selected && !isLeave(selected) && !projOf(selected) ? `<option value="${esc(selected)}" selected>(deleted project)</option>` : '');
}
function entryDialog({ date = todayISO(), project = '', edit = false } = {}) {
  if (!data.projects.length && project !== PTO) {
    showDialog(`<div class="dlg-body"><h2>Add a project first</h2><p class="muted">Create at least one project to log time against (PTO can always be logged).</p>
      <div class="dlg-actions"><button class="btn" data-act="close">Close</button><button class="btn" data-act="log-pto">Log PTO</button><button class="btn primary" data-act="add-project">New project</button></div></div>`);
    return;
  }
  const ex = edit ? entryOf(date, project) : null;
  if (!project) project = data.projects.find(p => p.active)?.id || PTO;
  showDialog(`<form id="entryForm" autocomplete="off">
    <h2>${edit ? 'Edit entry' : 'Log time'}</h2>
    <div class="two">
      <label class="field">Date<input type="date" name="date" value="${date}" required></label>
      <label class="field">Hours<input type="number" name="hours" step="0.25" min="0" max="24" value="${ex ? ex.hours : ''}" placeholder="e.g. 2.5" required></label>
    </div>
    <label class="field">Project<select name="project">${projectOptions(project)}</select></label>
    <label class="field">Notes<textarea name="notes" placeholder="What did you work on?">${esc(ex?.notes || '')}</textarea></label>
    <p class="hint" id="entryHint"></p>
    <div class="dlg-actions">
      ${edit ? '<button type="button" class="btn danger left" id="entryDel">Delete</button>' : ''}
      <button type="button" class="btn" data-act="close">Cancel</button>
      <button class="btn primary" type="submit">Save</button>
    </div></form>`);
  const f = $('#entryForm');
  const hint = () => {
    const d = f.date.value, p = f.project.value, e = entryOf(d, p);
    const same = edit && d === date && p === project;
    $('#entryHint').className = 'hint' + (e && !same ? ' warn' : '');
    $('#entryHint').textContent = e && !same
      ? `There is already ${fmtH(e.hours)}h logged for this project on this day — your hours will be ${edit ? 'merged into' : 'added to'} it.`
      : (isLeave(p) ? 'PTO and floating holidays reduce your available hours for that day.' : '');
  };
  f.addEventListener('input', hint); hint();
  f.hours.focus();
  f.onsubmit = ev => {
    ev.preventDefault();
    const d = f.date.value, p = f.project.value, h = parseFloat(f.hours.value) || 0, n = f.notes.value.trim();
    if (!isDate(d)) return;
    if (edit && ex) { data.entries = data.entries.filter(e => e !== ex); reindex(); }
    const cur = entryOf(d, p);
    if (cur) setEntry(d, p, cur.hours + h, [cur.notes, n].filter(Boolean).join('\n'));
    else setEntry(d, p, h, n);
    closeDialog(); render(); toast('Saved');
  };
  const del = $('#entryDel');
  if (del) del.onclick = () => { setEntry(date, project, 0, ''); closeDialog(); render(); toast('Entry deleted'); };
}

/* ---------- Project dialog ---------- */
function projectDialog(id) {
  const p = id ? projOf(id) : { name: '', client: '', color: PALETTE[data.projects.length % PALETTE.length], billable: true, budgetHours: '', active: true };
  showDialog(`<form id="projForm" autocomplete="off">
    <h2>${id ? 'Edit project' : 'New project'}</h2>
    <div class="two">
      <label class="field">Project code<input type="text" name="code" value="${esc(p.code)}" placeholder="e.g. 1.11658.02"></label>
      <label class="field">Project name<input type="text" name="name" value="${esc(p.name)}" required placeholder="e.g. ERP rollout"></label>
    </div>
    <div class="two">
      <label class="field">Phase<input type="text" name="phase" value="${esc(p.phase)}" placeholder="e.g. 002"></label>
      <label class="field">Phase name<input type="text" name="phaseName" value="${esc(p.phaseName)}" placeholder="optional"></label>
    </div>
    <div class="two">
      <label class="field">Client name<input type="text" name="client" value="${esc(p.client)}" placeholder="optional"></label>
      <label class="field">Budget (hours)<input type="number" name="budget" min="0" step="0.5" value="${p.budgetHours || ''}" placeholder="optional"></label>
    </div>
    <div class="two">
      <label class="field">Colour<input type="color" name="color" value="${p.color}"></label>
      <div style="display:grid;gap:8px;align-content:end">
        <label class="check"><input type="checkbox" name="billable" ${p.billable ? 'checked' : ''}> Billable</label>
        <label class="check"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> Active</label>
      </div>
    </div>
    <p class="hint">Billable hours count toward utilization. Non-billable projects (admin, training…) still count as hours worked.</p>
    <div class="dlg-actions"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Save</button></div>
  </form>`);
  const f = $('#projForm'); f.name.focus();
  f.onsubmit = ev => {
    ev.preventDefault();
    const rec = { name: f.name.value.trim() || 'Untitled', client: f.client.value.trim(), code: f.code.value.trim(), phase: f.phase.value.trim(), phaseName: f.phaseName.value.trim(), color: f.color.value, billable: f.billable.checked, active: f.active.checked, budgetHours: parseFloat(f.budget.value) > 0 ? parseFloat(f.budget.value) : null };
    if (id) Object.assign(projOf(id), rec); else data.projects.push({ id: uid(), ...rec });
    commit(); closeDialog(); render(); toast('Project saved');
  };
}
function holidayDialog() {
  showDialog(`<form id="holForm" autocomplete="off"><h2>Add holiday</h2>
    <div class="two"><label class="field">Date<input type="date" name="date" required value="${ui.year}-01-01"></label>
    <label class="field">Name<input type="text" name="name" required placeholder="e.g. Company holiday"></label></div>
    <p class="hint">Holidays remove that day from your available hours.</p>
    <div class="dlg-actions"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Add</button></div></form>`);
  const f = $('#holForm'); f.name.focus();
  f.onsubmit = ev => {
    ev.preventDefault();
    data.holidays = data.holidays.filter(h => h.date !== f.date.value);
    data.holidays.push({ date: f.date.value, name: f.name.value.trim() });
    commit(); closeDialog(); render();
  };
}

/* =====================================================================
 * Charts (inline SVG, no libraries)
 * ===================================================================== */
function niceMax(v) {
  const raw = Math.max(v, 1) / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / mag;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
  return { step, top: Math.ceil(v / step) * step || step };
}
function buildBuckets(from, to) {
  const span = diffDays(from, to) + 1, out = [];
  if (span <= 31) {
    for (let d = from; d <= to; d = addDays(d, 1)) out.push({ s: d, e: d, label: String(parse(d).getDate()), sub: DAYS[dow(d)].slice(0, 2) });
  } else if (span <= 190) {
    for (let w = weekStartOf(from); w <= to; w = addDays(w, 7)) {
      const s = w < from ? from : w, e = addDays(w, 6) > to ? to : addDays(w, 6);
      out.push({ s, e, label: fmtDate(s, { month: 'short', day: 'numeric' }) });
    }
  } else {
    for (let m = monthStartOf(from); m <= to; m = monthStartOf(addDays(m, 32))) {
      const e0 = addDays(monthStartOf(addDays(m, 32)), -1);
      out.push({ s: m < from ? from : m, e: e0 > to ? to : e0, label: fmtDate(m, { month: 'short' }) });
    }
  }
  return out;
}
function stackedChart(from, to) {
  const buckets = buildBuckets(from, to);
  let any = false;
  for (const b of buckets) {
    const st = stats(b.s, b.e);
    b.by = st.byProject; b.total = st.worked; b.cap = st.fullCap; b.pto = st.pto;
    if (st.worked || st.pto) any = true;
  }
  if (!any) return `<div class="empty-chart">No hours logged in this period yet.</div>`;
  const W = 760, H = 270, m = { l: 38, r: 8, t: 12, b: buckets[0] && buckets.length <= 31 ? 38 : 28 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const { step, top } = niceMax(Math.max(...buckets.map(b => Math.max(b.total, b.cap))));
  const y = v => m.t + ph - (v / top) * ph;
  const bw = pw / buckets.length, barW = Math.min(46, bw * .68);
  const order = [...new Set(buckets.flatMap(b => [...b.by.keys()]))];
  let svg = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Hours over time">`;
  for (let v = 0; v <= top + 1e-6; v += step) {
    svg += `<line class="grid-line" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${fmtH(v)}</text>`;
  }
  const every = buckets.length > 20 ? Math.ceil(buckets.length / 16) : 1;
  buckets.forEach((b, i) => {
    const x = m.l + i * bw + (bw - barW) / 2;
    const tip = [`${b.s === b.e ? fmtDate(b.s, { weekday: 'short', month: 'short', day: 'numeric' }) : fmtDate(b.s, { month: 'short', day: 'numeric' }) + ' – ' + fmtDate(b.e, { month: 'short', day: 'numeric' })}`,
      ...[...b.by].sort((a, c) => c[1] - a[1]).map(([id, h]) => `${projName(id)}: ${fmtH(h)}h`),
      `Worked: ${fmtH(b.total)}h` + (b.cap ? ` of ${fmtH(b.cap)}h available` : ''), b.pto ? `PTO: ${fmtH(b.pto)}h` : ''].filter(Boolean).join('\n');
    svg += `<g class="hit" data-tip="${esc(tip)}"><rect class="hover-bg" x="${m.l + i * bw}" y="${m.t}" width="${bw}" height="${ph}"/>`;
    let acc = 0;
    for (const id of order) {
      const h = b.by.get(id); if (!h) continue;
      svg += `<rect x="${x}" y="${y(acc + h)}" width="${barW}" height="${Math.max(0, y(acc) - y(acc + h) - .5)}" fill="${projColor(id)}" rx="2"/>`;
      acc += h;
    }
    if (b.cap) svg += `<line class="cap-line" x1="${x - 3}" x2="${x + barW + 3}" y1="${y(b.cap)}" y2="${y(b.cap)}"/>`;
    svg += `</g>`;
    if (i % every === 0) {
      svg += `<text x="${x + barW / 2}" y="${H - (b.sub ? 20 : 8)}" text-anchor="middle">${esc(b.label)}</text>`;
      if (b.sub) svg += `<text x="${x + barW / 2}" y="${H - 6}" text-anchor="middle" opacity=".7">${b.sub}</text>`;
    }
  });
  svg += `</svg>`;
  const legend = order.map(id => `<span><i class="swatch" style="background:${projColor(id)}"></i>${esc(projName(id))}</span>`).join('')
    + `<span><i class="swatch line"></i>Available hours</span>`;
  return svg + `<div class="legend">${legend}</div>`;
}
function weeklyUtilChart(endDate) {
  const today = todayISO(), end = endDate > today ? today : endDate;
  const last = weekStartOf(end), weeks = [];
  for (let i = 11; i >= 0; i--) { const s = addDays(last, -7 * i); weeks.push({ s, st: stats(s, addDays(s, 6)) }); }
  if (!weeks.some(w => w.st.capacity > 0 && (w.st.worked || w.st.billable))) return `<div class="empty-chart">Utilization appears here once you log hours.</div>`;
  const W = 520, H = 230, m = { l: 36, r: 8, t: 16, b: 26 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
  const target = data.settings.targetUtilization;
  const maxPct = Math.max(100, target, ...weeks.map(w => (w.st.util || 0) * 100));
  const top = Math.ceil(maxPct / 25) * 25, y = v => m.t + ph - (v / top) * ph;
  const bw = pw / weeks.length, barW = bw * .64;
  let svg = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly utilization">`;
  for (let v = 0; v <= top; v += 25) svg += `<line class="grid-line" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`;
  weeks.forEach((w, i) => {
    const x = m.l + i * bw + (bw - barW) / 2, u = w.st.util, pct = u == null ? 0 : u * 100;
    const tip = `Week of ${fmtDate(w.s, { month: 'short', day: 'numeric' })}\nBillable: ${fmtH(w.st.billable)}h\nAvailable: ${fmtH(w.st.capacity)}h\nUtilization: ${fmtPct(u)}`;
    svg += `<g class="hit" data-tip="${esc(tip)}"><rect class="hover-bg" x="${m.l + i * bw}" y="${m.t}" width="${bw}" height="${ph}"/>`;
    if (u != null) svg += `<rect x="${x}" y="${y(pct)}" width="${barW}" height="${Math.max(1, y(0) - y(pct))}" rx="3" fill="var(--accent)" opacity="${pct >= target ? 1 : .5}"/><text class="bar-lbl" x="${x + barW / 2}" y="${y(pct) - 4}" text-anchor="middle">${Math.round(pct)}</text>`;
    svg += `</g><text x="${x + barW / 2}" y="${H - 8}" text-anchor="middle">${fmtDate(w.s, { month: 'numeric', day: 'numeric' })}</text>`;
  });
  svg += `<line class="target-line" x1="${m.l}" x2="${W - m.r}" y1="${y(target)}" y2="${y(target)}"/></svg>`;
  return svg + `<div class="legend"><span><i class="swatch" style="background:var(--accent-ink);height:2px;width:14px"></i>Target ${target}%</span><span>Faded bars are below target · x-axis shows week start</span></div>`;
}

/* =====================================================================
 * Views
 * ===================================================================== */
const projectBadges = p => `${p.billable ? '<span class="tag on">Billable</span>' : '<span class="tag">Non-billable</span>'}${p.active ? '' : ' <span class="tag">Archived</span>'}`;

function renderDashboard() {
  const el = $('#view-dashboard');
  const r = periodRange(ui.period), s = stats(r.from, r.to), y = new Date().getFullYear(), pto = ptoSummary(y);
  const target = data.settings.targetUtilization;
  const empty = !data.entries.length;
  const util = s.util, utilPct = util == null ? 0 : Math.min(1, util), circ = 2 * Math.PI * 38;
  const delta = util == null ? '' : (util * 100 - target >= 0
    ? `<span class="delta ok">▲ ${Math.round(util * 100 - target)} pts above target</span>`
    : `<span class="delta bad">▼ ${Math.round(target - util * 100)} pts below target</span>`);
  const projRows = [...s.byProject].sort((a, b) => b[1] - a[1]);
  const maxH = projRows.length ? projRows[0][1] : 1;
  const notes = data.entries.filter(e => e.notes && e.date >= r.from && e.date <= r.to).sort((a, b) => b.date.localeCompare(a.date) || 0).slice(0, 8);

  el.innerHTML = `
    <div class="view-head">
      <div><p class="eyebrow">Timesheet</p><h1>Hours, PTO &amp; <span class="grad">utilization</span></h1>
      <p class="lead">${empty ? 'Add a project and log your first hours to see your numbers.' : 'Billable hours ÷ available hours, so time off and holidays never count against you.'}</p></div>
    </div>
    <div class="periodbar">
      <div class="seg" role="group" aria-label="Period">${['week', 'month', 'quarter', 'year', 'custom'].map(m => `<button class="${ui.period.mode === m ? 'on' : ''}" data-act="pmode" data-mode="${m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div>
      ${ui.period.mode === 'custom'
        ? `<div class="custom"><input type="date" data-pfield="from" value="${r.from}" aria-label="From"><span class="muted">to</span><input type="date" data-pfield="to" value="${r.to}" aria-label="To"></div>`
        : `<div class="stepper"><button class="icon-btn" data-act="pstep" data-d="-1" aria-label="Previous">‹</button><strong>${esc(r.label)}</strong><button class="icon-btn" data-act="pstep" data-d="1" aria-label="Next">›</button><button class="btn sm" data-act="pnow">Today</button></div>`}
    </div>

    <div class="grid kpis">
      <div class="card kpi util">
        <svg class="ring" viewBox="0 0 92 92" aria-hidden="true"><circle class="trk" cx="46" cy="46" r="38" fill="none" stroke-width="9"/><circle class="val" cx="46" cy="46" r="38" fill="none" stroke-width="9" stroke-linecap="round" transform="rotate(-90 46 46)" stroke-dasharray="${(utilPct * circ).toFixed(1)} ${circ.toFixed(1)}"/><text x="46" y="52" text-anchor="middle">${util == null ? '—' : Math.round(util * 100) + '%'}</text></svg>
        <div><div class="label">Utilization</div><div class="sub">${fmtH(s.billable)}h billable ÷ ${fmtH(s.capacity)}h available</div><div class="sub">Target ${target}% · ${delta || 'no capacity yet'}</div></div>
      </div>
      <div class="card kpi"><div class="label">Billable hours</div><div class="value num">${fmtH(s.billable)}<small>h</small></div><div class="sub">${s.worked ? Math.round(s.billable / s.worked * 100) : 0}% of hours worked</div></div>
      <div class="card kpi"><div class="label">Hours worked</div><div class="value num">${fmtH(s.worked)}<small>h</small></div><div class="sub">${s.totalUtil == null ? 'No capacity yet' : `${fmtPct(s.totalUtil)} of ${fmtH(s.capacity)}h available`}</div></div>
      <div class="card kpi"><div class="label">PTO taken</div><div class="value num">${fmtH(s.ptoOnly)}<small>h</small></div><div class="sub">${fmtH(pto.remaining)}h left in ${y}${s.holidays ? ` · ${s.holidays} holiday${s.holidays > 1 ? 's' : ''} in period` : ''}</div></div>
    </div>

    <div class="grid cols-2">
      <div class="card span-2"><div class="card-head"><h3>Hours over time</h3><span class="muted small">${esc(r.label)}</span></div>${stackedChart(r.from, r.to)}</div>
      <div class="card"><div class="card-head"><h3>Hours by project</h3></div>
        ${projRows.length ? `<div class="pbars">${projRows.map(([id, h]) => `<div class="pbar"><div class="row1"><span class="nm"><i class="dotc" style="background:${projColor(id)}"></i><span class="t">${esc(projName(id))}</span>${projOf(id)?.billable ? '' : '<span class="tag">Non-bill</span>'}</span><span class="num"><b>${fmtH(h)}h</b> <span class="muted small">${Math.round(h / s.worked * 100)}%</span></span></div><div class="track"><div class="fill" style="width:${h / maxH * 100}%;background:${projColor(id)}"></div></div></div>`).join('')}</div>` : '<div class="empty-chart">Nothing logged in this period.</div>'}
      </div>
      <div class="card"><div class="card-head"><h3>Weekly utilization</h3><span class="muted small">trailing 12 weeks</span></div>${weeklyUtilChart(r.to)}</div>
      <div class="card span-2"><div class="card-head"><h3>Recent notes</h3><span class="muted small">${esc(r.label)}</span></div>
        ${notes.length ? `<div class="feed">${notes.map(e => `<div class="item"><div class="d">${fmtDate(e.date, { month: 'short', day: 'numeric' })}</div><div><div class="p"><i class="dotc" style="background:${projColor(e.project)}"></i>${esc(projName(e.project))} <span class="muted small">${fmtH(e.hours)}h</span></div><div class="n">${esc(e.notes)}</div></div></div>`).join('')}</div>` : '<div class="empty-chart">No notes in this period. Add them from the Timesheet grid or “Log time”.</div>'}
      </div>
    </div>
    ${empty ? `<div class="card empty" style="margin-top:18px"><h3>New here?</h3><p>Create a project, then log time from the Timesheet tab — or load sample data to look around.</p>
      <div class="head-actions"><button class="btn primary" data-act="add-project">New project</button><button class="btn" data-act="sample">Load sample data</button></div></div>` : ''}`;
}

/* ---------- Weekly timesheet ---------- */
const HOL = '__hol';                                   // virtual read-only "Holiday" row
const fmt2 = n => (+n || 0).toFixed(2);
const fmtMDY = s => { const d = parse(s); return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`; };
const holHours = d => (idx.hol.has(d) && data.settings.workDays.includes(dow(d))) ? data.settings.hoursPerDay : 0;
const rowHours = (pid, d) => pid === HOL ? holHours(d) : hoursOf(d, pid);
const weekStatusOf = ws => data.weekStatus[ws] || 'Open';
/** Week 1 = the first week (by your week-start day) that begins on/after Jan 1 of the week's year. */
function weekNumber(ws) {
  let f = `${ws.slice(0, 4)}-01-01`;
  while (dow(f) !== data.settings.weekStart) f = addDays(f, 1);
  return Math.floor(diffDays(f, ws) / 7) + 1;
}
/** A week shows only Holiday / FLT HOL / PTO plus project rows you added (or that already have entries that week). */
function weekProjectIds(ws) {
  const ids = new Set(data.weekRows[ws] || []);
  for (let i = 0; i < 7; i++) for (const e of idx.byDate.get(addDays(ws, i)) || []) if (!isLeave(e.project)) ids.add(e.project);
  return ids;
}
const weekProjects = ws => { const ids = weekProjectIds(ws); return data.projects.filter(p => ids.has(p.id)); };
const days7 = ws => [...Array(7)].map((_, i) => addDays(ws, i));
function addWeekRow(ws, id) {
  const rows = data.weekRows[ws] || (data.weekRows[ws] = []);
  if (!rows.includes(id)) rows.push(id);
}
function copyPrevDialog() {
  const ws = ui.week, prev = addDays(ws, -7), ids = [...weekProjectIds(prev)].filter(id => projOf(id));
  if (!ids.length) { toast('The previous week has no project rows to copy'); return; }
  showDialog(`<form id="cpForm"><h2>Copy previous week</h2>
    <p class="muted">Adds the ${ids.length} project row${ids.length > 1 ? 's' : ''} from ${fmtMDY(prev)} – ${fmtMDY(addDays(prev, 6))} to this week:</p>
    <ul style="margin:0;padding-left:18px">${ids.map(id => `<li>${esc(projOf(id).name)}</li>`).join('')}</ul>
    <label class="check"><input type="checkbox" name="hours" checked> Also copy hours</label>
    <label class="check"><input type="checkbox" name="notes"> Also copy notes</label>
    <p class="hint">Existing hours in this week are never overwritten. Holidays are skipped, and PTO / FLT HOL are not copied.</p>
    <div class="dlg-actions"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Copy</button></div></form>`);
  $('#cpForm').onsubmit = ev => {
    ev.preventDefault();
    const f = ev.target; let n = 0;
    ids.forEach(id => addWeekRow(ws, id));
    if (f.hours.checked) {
      for (let i = 0; i < 7; i++) {
        const src = addDays(prev, i), dst = addDays(ws, i);
        if (idx.hol.has(dst)) continue;
        for (const id of ids) {
          const e = entryOf(src, id), ex = entryOf(dst, id);
          if (!e || (ex && (ex.hours > 0 || ex.notes))) continue;
          setEntry(dst, id, e.hours, f.notes.checked ? e.notes : ''); n++;
        }
      }
    }
    commit(); closeDialog(); render();
    toast(`Copied ${ids.length} row${ids.length > 1 ? 's' : ''}${f.hours.checked ? ` and ${n} entr${n === 1 ? 'y' : 'ies'}` : ''}`);
  };
}
const LOCK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-label="Locked"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
function renderTimesheet() {
  const el = $('#view-timesheet'), t = todayISO();
  if (!ui.week || dow(ui.week) !== data.settings.weekStart) ui.week = weekStartOf(ui.week || t);   // re-snap if week-start setting/data changed
  const ws = ui.week, days = [...Array(7)].map((_, i) => addDays(ws, i)), projs = weekProjects(ws);
  const orphan = [...new Set(data.entries.filter(e => e.date >= ws && e.date <= days[6] && !isLeave(e.project) && !projOf(e.project)).map(e => e.project))];
  const status = weekStatusOf(ws), locked = status === 'Posted';
  const wk = d => !data.settings.workDays.includes(dow(d));
  const cls = d => `dcell ${wk(d) ? 'wknd' : ''} ${d === t ? 'today' : ''}`;

  const cell = (pid) => d => {
    const e = entryOf(d, pid), h = e?.hours || 0;
    return `<td class="${cls(d)}"><input type="text" inputmode="decimal" autocomplete="off" data-cell data-date="${d}" data-proj="${esc(pid)}" value="${h ? fmt2(h) : ''}" ${locked ? 'disabled' : ''} aria-label="${esc(projName(pid))}, ${fmtDate(d)}">
      <button class="note-btn ${e?.notes ? 'has' : ''}" data-act="cell-note" data-date="${d}" data-proj="${esc(pid)}" title="${e?.notes ? esc(e.notes) : 'Add a note'}" aria-label="Note" ${locked ? 'disabled' : ''}>✎</button></td>`;
  };
  const holCell = d => `<td class="${cls(d)} ro num" title="${esc(idx.hol.get(d) || '')}">${holHours(d) ? fmt2(holHours(d)) : ''}</td>`;
  const row = (pid, code, name, client, phase, phaseName, color, cells, removable) =>
    `<tr data-row="${esc(pid)}"><td class="ic" style="box-shadow:inset 3px 0 0 ${color || 'transparent'}">${removable ? `<button class="rm" data-act="rm-row" data-id="${esc(pid)}" title="Remove this row" aria-label="Remove row">✕</button>` : ''}${esc(code)}</td><td>${esc(name)}</td><td>${esc(client)}</td><td>${esc(phase)}</td><td>${esc(phaseName)}</td>
    ${days.map(cells).join('')}<td class="rt num" data-rowtotal="${esc(pid)}"></td><td class="rt num"></td></tr>`;
  const head = days.map(d => `<th class="dh ${wk(d) ? 'wknd' : ''} ${d === t ? 'today' : ''}"><span>${DAYS[dow(d)]}</span><span>${parse(d).getMonth() + 1}/${parse(d).getDate()}</span></th>`).join('');
  const name = data.settings.userName || 'My timesheet';

  el.innerHTML = `
    <div class="ts-head">
      <div>
        <h1 class="ts-title">${locked ? LOCK_SVG : ''}<span class="ts-name">${esc(name)}</span><span class="ts-range">${fmtMDY(ws)} - ${fmtMDY(days[6])}</span></h1>
        <div class="ts-status"><span><b>Period Status:</b> ${locked ? 'Closed' : 'Open'}</span><span><b>Week:</b> ${weekNumber(ws)}</span><span><b>Timesheet Status:</b> <span class="st st-${status.toLowerCase()}">${status === 'Posted' ? 'Posted' : status}</span></span></div>
      </div>
      <div class="head-actions">
        <button class="icon-btn" data-act="wstep" data-d="-1" aria-label="Previous week">‹</button><button class="btn sm" data-act="wnow">This week</button><button class="icon-btn" data-act="wstep" data-d="1" aria-label="Next week">›</button>
        <details class="menu"><summary class="btn">Other Actions <span aria-hidden="true">▾</span></summary>
          <div class="menu-list">
            ${locked ? '' : '<button data-act="copy-prev">Copy previous week</button>'}
            ${status !== 'Submitted' ? '<button data-act="wstatus" data-s="Submitted">Mark as Submitted</button>' : ''}
            ${status !== 'Posted' ? '<button data-act="wstatus" data-s="Posted">Mark as Posted (lock week)</button>' : ''}
            ${status !== 'Open' ? '<button data-act="wstatus" data-s="Open">Reopen timesheet</button>' : ''}
            <button data-act="export-week">Export this week (CSV)</button>
            <button data-act="print">Print</button>
          </div></details>
      </div>
    </div>
    ${!data.projects.length ? `<div class="note" style="margin-bottom:14px"><div class="msg"><b>No projects yet.</b> Create one, then add it to a week with “Add project row”.</div><div class="acts"><button class="btn primary" data-act="add-project">New project</button></div></div>` : ''}
    <div class="card ts-card"><div class="table-wrap"><table class="ts ${locked ? 'locked' : ''}">
      <thead><tr><th>Project</th><th>Project Name</th><th>Client Name</th><th>Phase</th><th>Phase Name</th>${head}<th class="rt">Regular</th><th class="rt">Overtime</th></tr></thead>
      <tbody>
        ${row(HOL, 'Holiday', 'Holiday', '', '', '', '', holCell)}
        ${row(FLT, 'FLT HOL', 'FLT HOL', '', '', '', '', cell(FLT))}
        ${row(PTO, 'PTO', 'PTO', '', '', '', '', cell(PTO))}
        ${projs.map(p => row(p.id, p.code, p.name, p.client, p.phase, p.phaseName, p.color, cell(p.id), !locked && !days.some(d => entryOf(d, p.id)))).join('')}
        ${orphan.map(id => row(id, '', '(deleted project)', '', '', '', '', cell(id))).join('')}
      </tbody>
      <tfoot><tr class="tot"><td colspan="5">Total hours</td>${days.map(d => `<td class="dcell num" data-daytotal="${d}"></td>`).join('')}<td class="rt num" data-reg></td><td class="rt num" data-ot></td></tr>
        <tr class="sub"><td colspan="5">Available (after holidays &amp; leave)</td>${days.map(d => `<td class="dcell num" data-daycap="${d}"></td>`).join('')}<td class="rt num" colspan="2" data-weekcap></td></tr></tfoot>
    </table></div></div>
    <div class="ts-tools">
      <select data-addrow aria-label="Add a project row" ${locked ? 'disabled' : ''}><option value="">+ Add project row…</option>${data.projects.filter(p => p.active && !projs.includes(p)).map(p => `<option value="${esc(p.id)}">${esc(p.code ? p.code + ' · ' : '')}${esc(p.name)}</option>`).join('')}</select>
      <button class="btn sm" data-act="copy-prev" ${locked ? 'disabled' : ''}>Copy previous week</button>
    </div>
    ${locked ? '<p class="hint" style="margin-top:8px">This week is posted and locked. Use Other Actions → Reopen timesheet to edit it.</p>' : ''}
    <div class="week-sum" id="weekSummary"></div>
    <label class="field" style="margin-top:18px">Week notes<textarea id="weekNote" placeholder="Summary, blockers, things to mention at submission…">${esc(data.weekNotes[ws] || '')}</textarea></label>`;
  refreshWeekDerived();
}
function refreshWeekDerived() {
  const ws = ui.week; if (!ws || ui.tab !== 'timesheet') return;
  const days = [...Array(7)].map((_, i) => addDays(ws, i)), s = stats(ws, days[6]), el = $('#view-timesheet');
  $$('[data-rowtotal]', el).forEach(td => { const sum = days.reduce((a, d) => a + rowHours(td.dataset.rowtotal, d), 0); td.textContent = sum ? fmt2(sum) : ''; });
  let total = 0;
  days.forEach(d => {
    const w = (idx.byDate.get(d) || []).reduce((a, e) => a + e.hours, 0) + holHours(d), cap = dayCapacity(d);
    total += w;
    const tt = $(`[data-daytotal="${d}"]`, el), c = $(`[data-daycap="${d}"]`, el);
    tt.textContent = w ? fmt2(w) : ''; tt.classList.toggle('over', w > data.settings.hoursPerDay + .001 && data.settings.workDays.includes(dow(d)));
    c.textContent = cap ? fmt2(cap) : '';
  });
  const ot = Math.max(0, s.worked - data.settings.overtimeThreshold);
  $('[data-reg]', el).textContent = fmt2(total - ot);
  $('[data-ot]', el).textContent = ot ? fmt2(ot) : '';
  $('[data-weekcap]', el).textContent = fmt2(s.fullCap);
  $('#weekSummary', el).innerHTML = [['Worked', fmtH(s.worked) + 'h'], ['Billable', fmtH(s.billable) + 'h'], ['PTO / FLT', fmtH(s.pto) + 'h'], ['Available', fmtH(s.fullCap) + 'h'],
    ['Utilization (to date)', fmtPct(s.util)]].map(([l, v]) => `<div class="mini"><div class="l">${l}</div><div class="v num">${v}</div></div>`).join('');
}
function cellNoteDialog(date, proj) {
  const e = entryOf(date, proj);
  showDialog(`<form id="cnForm"><h2>${esc(projName(proj))}</h2><p class="muted">${fmtDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
    <label class="field">Hours<input type="number" name="hours" step="0.25" min="0" max="24" value="${e?.hours || ''}"></label>
    <label class="field">Notes<textarea name="notes" placeholder="What did you work on?">${esc(e?.notes || '')}</textarea></label>
    <div class="dlg-actions"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`);
  const f = $('#cnForm'); f.notes.focus();
  f.onsubmit = ev => { ev.preventDefault(); setEntry(date, proj, parseFloat(f.hours.value) || 0, f.notes.value.trim()); closeDialog(); render(); };
}

/* ---------- Log ---------- */
function filteredEntries() {
  const f = ui.log, q = f.q.trim().toLowerCase();
  return data.entries.filter(e => (!f.project || e.project === f.project) && (!f.from || e.date >= f.from) && (!f.to || e.date <= f.to)
    && (!q || e.notes.toLowerCase().includes(q) || projName(e.project).toLowerCase().includes(q)))
    .sort((a, b) => b.date.localeCompare(a.date) || projName(a.project).localeCompare(projName(b.project)));
}
function renderLog() {
  const el = $('#view-log'), f = ui.log;
  el.innerHTML = `
    <div class="view-head"><div><p class="eyebrow">Time log</p><h1>Every entry, <span class="grad">searchable</span></h1></div>
      <div class="head-actions"><button class="btn" data-act="export-csv">Export CSV</button><button class="btn primary" data-act="add-entry">+ Log time</button></div></div>
    <div class="card"><div class="filters">
      <label class="field grow">Search notes / project<input type="search" data-logf="q" value="${esc(f.q)}" placeholder="Search…"></label>
      <label class="field">Project<select data-logf="project"><option value="">All</option>${data.projects.map(p => `<option value="${esc(p.id)}" ${f.project === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}<option value="${PTO}" ${f.project === PTO ? 'selected' : ''}>PTO</option><option value="${FLT}" ${f.project === FLT ? 'selected' : ''}>FLT HOL</option></select></label>
      <label class="field">From<input type="date" data-logf="from" value="${f.from}"></label>
      <label class="field">To<input type="date" data-logf="to" value="${f.to}"></label>
      <button class="btn sm" data-act="log-clear">Clear</button></div>
      <div class="table-wrap" id="logTable"></div></div>`;
  renderLogTable();
}
function renderLogTable() {
  const rows = filteredEntries(), f = ui.log, shown = rows.slice(0, f.limit);
  const total = rows.filter(e => !isLeave(e.project)).reduce((a, e) => a + e.hours, 0), pto = rows.filter(e => isLeave(e.project)).reduce((a, e) => a + e.hours, 0);
  $('#logTable').innerHTML = rows.length ? `<table class="t"><thead><tr><th>Date</th><th>Project</th><th class="r">Hours</th><th>Notes</th><th></th></tr></thead><tbody>
    ${shown.map(e => `<tr><td class="num" style="white-space:nowrap">${fmtDate(e.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</td>
      <td><span style="display:inline-flex;align-items:center;gap:8px"><i class="dotc" style="background:${projColor(e.project)}"></i>${esc(projName(e.project))}</span></td>
      <td class="r num"><b>${fmtH(e.hours)}</b></td><td class="notes-cell">${esc(e.notes)}</td>
      <td><div class="row-actions"><button class="icon-btn sm" data-act="edit-entry" data-date="${e.date}" data-proj="${esc(e.project)}" aria-label="Edit">✎</button><button class="icon-btn sm" data-act="del-entry" data-date="${e.date}" data-proj="${esc(e.project)}" aria-label="Delete">✕</button></div></td></tr>`).join('')}
    </tbody><tfoot><tr><td colspan="2">${rows.length} entr${rows.length === 1 ? 'y' : 'ies'}</td><td class="r num">${fmtH(total)}h${pto ? ` <span class="muted small">+ ${fmtH(pto)}h PTO</span>` : ''}</td><td colspan="2"></td></tr></tfoot></table>
    ${rows.length > shown.length ? `<div style="text-align:center;padding:14px"><button class="btn" data-act="log-more">Show more (${rows.length - shown.length} left)</button></div>` : ''}`
    : `<div class="empty"><h3>No entries</h3><p>${data.entries.length ? 'Nothing matches those filters.' : 'Log some time and it shows up here.'}</p></div>`;
}

/* ---------- Projects ---------- */
function renderProjects() {
  const el = $('#view-projects');
  const used = new Map(); data.entries.forEach(e => used.set(e.project, (used.get(e.project) || 0) + e.hours));
  const list = [...data.projects].sort((a, b) => (b.active - a.active) || a.name.localeCompare(b.name));
  el.innerHTML = `
    <div class="view-head"><div><p class="eyebrow">Projects</p><h1>What you <span class="grad">work on</span></h1><p class="lead">Mark projects billable or non-billable — that split drives your utilization number.</p></div>
      <div class="head-actions"><button class="btn primary" data-act="add-project">+ New project</button></div></div>
    ${list.length ? `<div class="proj-list">${list.map(p => {
      const h = used.get(p.id) || 0, pct = p.budgetHours ? h / p.budgetHours : 0;
      return `<div class="proj ${p.active ? '' : 'inactive'}"><div><div class="ttl"><i class="dotc" style="background:${p.color}"></i>${esc(p.name)} ${projectBadges(p)}</div>
        <div class="meta">${[p.code, p.client, p.phase && `Phase ${p.phase}${p.phaseName ? ' – ' + p.phaseName : ''}`].filter(Boolean).map(esc).join(' · ')}${p.code || p.client || p.phase ? ' · ' : ''}${fmtH(h)}h logged all-time${p.budgetHours ? ` of ${fmtH(p.budgetHours)}h budget (${Math.round(pct * 100)}%)` : ''}</div></div>
        <div class="row-actions"><button class="btn sm" data-act="edit-project" data-id="${esc(p.id)}">Edit</button><button class="btn sm danger" data-act="del-project" data-id="${esc(p.id)}">${h ? 'Archive' : 'Delete'}</button></div>
        ${p.budgetHours ? `<div class="full progress"><i class="${pct > 1 ? 'over-b' : ''}" style="width:${Math.min(100, pct * 100)}%"></i></div>` : ''}</div>`;
    }).join('')}</div>` : `<div class="card empty"><h3>No projects yet</h3><p>Add the clients or workstreams you bill time to.</p><div class="head-actions"><button class="btn primary" data-act="add-project">New project</button></div></div>`}`;
}

/* ---------- Time off ---------- */
function nthWeekday(y, m, wd, n) { const d = new Date(y, m, 1, 12); d.setDate(1 + ((wd - d.getDay() + 7) % 7) + (n - 1) * 7); return d; }
function lastWeekday(y, m, wd) { const d = new Date(y, m + 1, 0, 12); d.setDate(d.getDate() - ((d.getDay() - wd + 7) % 7)); return d; }
function usHolidays(y) {
  const out = [], fixed = (m, d, name) => {
    const dt = new Date(y, m, d, 12), w = dt.getDay();
    if (w === 6) { dt.setDate(d - 1); name += ' (observed)'; } else if (w === 0) { dt.setDate(d + 1); name += ' (observed)'; }
    out.push({ date: iso(dt), name });
  };
  fixed(0, 1, "New Year's Day");
  out.push({ date: iso(nthWeekday(y, 0, 1, 3)), name: 'Martin Luther King Jr. Day' });
  out.push({ date: iso(lastWeekday(y, 4, 1)), name: 'Memorial Day' });
  fixed(5, 19, 'Juneteenth');
  fixed(6, 4, 'Independence Day');
  out.push({ date: iso(nthWeekday(y, 8, 1, 1)), name: 'Labor Day' });
  const tg = nthWeekday(y, 10, 4, 4); out.push({ date: iso(tg), name: 'Thanksgiving' });
  tg.setDate(tg.getDate() + 1); out.push({ date: iso(tg), name: 'Day after Thanksgiving' });
  fixed(11, 25, 'Christmas Day');
  return out;
}
function renderTimeoff() {
  const el = $('#view-timeoff'), y = ui.year, p = ptoSummary(y), cfg = data.pto[y] || {};
  const pe = data.entries.filter(e => e.project === PTO && e.date.startsWith(y + '-')).sort((a, b) => b.date.localeCompare(a.date));
  const hol = data.holidays.filter(h => h.date.startsWith(y + '-')).sort((a, b) => a.date.localeCompare(b.date));
  const pct = p.total ? Math.min(100, (p.used + p.sched) / p.total * 100) : 0, t = todayISO();
  el.innerHTML = `
    <div class="view-head"><div><p class="eyebrow">Time off</p><h1>PTO &amp; <span class="grad">holidays</span></h1></div>
      <div class="head-actions"><button class="icon-btn" data-act="ystep" data-d="-1" aria-label="Previous year">‹</button><strong style="min-width:3.2em;text-align:center;font-size:1.1rem">${y}</strong><button class="icon-btn" data-act="ystep" data-d="1" aria-label="Next year">›</button>
      <button class="btn primary" data-act="log-pto">+ Log PTO</button></div></div>
    <div class="grid kpis">
      <div class="card kpi"><div class="label">Remaining</div><div class="value num ${p.remaining < 0 ? 'over' : ''}">${fmtH(p.remaining)}<small>h</small></div><div class="sub">≈ ${fmtH(p.remaining / data.settings.hoursPerDay)} days after scheduled time off</div></div>
      <div class="card kpi"><div class="label">Taken</div><div class="value num">${fmtH(p.used)}<small>h</small></div><div class="sub">through today</div></div>
      <div class="card kpi"><div class="label">Scheduled</div><div class="value num">${fmtH(p.sched)}<small>h</small></div><div class="sub">future PTO entries</div></div>
      <div class="card kpi"><div class="label">Balance ${y}</div><div class="value num">${fmtH(p.total)}<small>h</small></div><div class="sub">${fmtH(p.allowance)}h allowance + ${fmtH(p.carry)}h carryover</div></div>
    </div>
    <div class="card" style="margin-bottom:18px"><div class="card-head"><h3>${y} allowance</h3></div>
      <div class="form-grid"><label class="field">Annual PTO allowance (hours)<input type="number" min="0" step="1" data-pto="allowance" value="${p.allowance}"></label>
      <label class="field">Carryover from ${y - 1} (hours)<input type="number" min="0" step="1" data-pto="carryover" value="${p.carry}"></label></div>
      <div class="progress" style="height:12px;margin-top:16px"><i style="width:${pct}%"></i></div>
      <p class="hint" style="margin-top:6px">${Math.round(pct)}% of your ${y} balance is used or scheduled.</p></div>
    <div class="grid cols-2">
      <div class="card"><div class="card-head"><h3>PTO entries</h3></div>
        ${pe.length ? `<table class="t"><tbody>${pe.map(e => `<tr><td class="num">${fmtDate(e.date, { weekday: 'short', month: 'short', day: 'numeric' })} ${e.date > t ? '<span class="tag on">Scheduled</span>' : ''}</td><td class="r num"><b>${fmtH(e.hours)}h</b></td><td class="notes-cell">${esc(e.notes)}</td>
          <td><div class="row-actions"><button class="icon-btn sm" data-act="edit-entry" data-date="${e.date}" data-proj="${PTO}" aria-label="Edit">✎</button><button class="icon-btn sm" data-act="del-entry" data-date="${e.date}" data-proj="${PTO}" aria-label="Delete">✕</button></div></td></tr>`).join('')}</tbody></table>` : '<div class="empty-chart">No PTO logged for this year.</div>'}</div>
      <div class="card"><div class="card-head"><h3>Holidays</h3><div class="head-actions"><button class="btn sm" data-act="us-holidays">Add common US holidays</button><button class="btn sm" data-act="add-holiday">+ Add</button></div></div>
        ${hol.length ? `<table class="t"><tbody>${hol.map(h => `<tr><td class="num">${fmtDate(h.date, { weekday: 'short', month: 'short', day: 'numeric' })}</td><td>${esc(h.name)}</td><td><div class="row-actions"><button class="icon-btn sm" data-act="del-holiday" data-date="${h.date}" aria-label="Remove">✕</button></div></td></tr>`).join('')}</tbody></table>` : '<div class="empty-chart">No holidays set. Holidays are removed from available hours.</div>'}</div>
    </div>`;
}

/* ---------- Settings ---------- */
function renderSettings() {
  const el = $('#view-settings'), s = data.settings;
  const linked = !!FS.handle;
  el.innerHTML = `
    <div class="view-head"><div><p class="eyebrow">Settings</p><h1>Your <span class="grad">setup</span></h1></div></div>
    <div class="stack">
    <div class="card"><div class="card-head"><h3>Data file</h3><span class="chip ${FS.state === 'saved' ? 'ok' : FS.state === 'error' || FS.state === 'conflict' ? 'bad' : ''}" style="cursor:default"><i class="dot"></i><span>${linked ? esc(FS.name) : 'Not linked'}</span></span></div>
      <p class="muted" style="margin-bottom:14px">${FS.supported
        ? `Pick the JSON file you keep in OneDrive (or create a new one). Changes save to it automatically, and the page picks up edits made on another device when you return to the tab. Your browser remembers the link; you may be asked to re-grant access after restarting it.`
        : `Your browser can’t write to files directly. Use <b>Chrome</b> or <b>Edge</b> on desktop for auto-save to a file. In this browser, data is kept locally — use Download / Import to move it.`}</p>
      <div class="head-actions">
        ${FS.supported ? `<button class="btn primary" data-act="pick-open">${linked ? 'Switch to another file…' : 'Open existing file…'}</button><button class="btn" data-act="pick-create">Create new file…</button>${linked ? '<button class="btn" data-act="reconnect">Reload from file</button><button class="btn danger" data-act="unlink">Unlink</button>' : ''}` : ''}
        <button class="btn" data-act="download">Download JSON backup</button><button class="btn" data-act="import">Import JSON…</button><button class="btn" data-act="export-csv">Export CSV</button>
      </div>
      ${FS.error ? `<p class="hint warn" style="margin-top:10px">${esc(FS.error)}</p>` : ''}
      <p class="hint" style="margin-top:12px">${data.entries.length} entries · ${data.projects.length} projects · ${data.holidays.length} holidays${data.updated ? ' · last change ' + new Date(data.updated).toLocaleString() : ''}</p></div>
    <div class="card"><div class="card-head"><h3>Work schedule</h3></div>
      <div class="form-grid">
        <label class="field">Your name (shown on timesheet)<input type="text" data-set="userName" value="${esc(s.userName)}" placeholder="e.g. Reid Rorick"></label>
        <label class="field">Overtime threshold (hours / week)<input type="number" min="0" max="168" step="1" data-set="overtimeThreshold" value="${s.overtimeThreshold}"></label>
        <label class="field">Hours per workday<input type="number" min="0.5" max="24" step="0.25" data-set="hoursPerDay" value="${s.hoursPerDay}"></label>
        <label class="field">Target utilization (%)<input type="number" min="0" max="100" step="1" data-set="targetUtilization" value="${s.targetUtilization}"></label>
        <label class="field">Default PTO allowance (hours / yr)<input type="number" min="0" step="1" data-set="ptoAllowance" value="${s.ptoAllowance}"></label>
        <label class="field">Week starts on<select data-set="weekStart"><option value="1" ${s.weekStart === 1 ? 'selected' : ''}>Monday</option><option value="0" ${s.weekStart === 0 ? 'selected' : ''}>Sunday</option></select></label>
      </div>
      <p class="small muted" style="margin:16px 0 8px;font-weight:700">Working days</p>
      <div class="days">${[1, 2, 3, 4, 5, 6, 0].map(d => `<label><input type="checkbox" data-wd="${d}" ${s.workDays.includes(d) ? 'checked' : ''}>${DAYS[d]}</label>`).join('')}</div>
      <p class="hint" style="margin-top:12px"><b>Utilization</b> = billable hours ÷ available hours. Available hours = working days × hours per day, minus holidays and PTO. For the current period only days up to today count.</p></div>
    <div class="card"><div class="card-head"><h3>Danger zone</h3></div>
      <p class="muted" style="margin-bottom:12px">Removes every entry, project and holiday from the app${linked ? ' <b>and from the linked file</b>' : ''}. Download a backup first.</p>
      <button class="btn danger" data-act="clear-all">Clear all data…</button></div>
    </div>`;
}

/* ---------- Banner ---------- */
function renderBanner() {
  const b = $('#banner'); if (!b) return;
  if (FS.booting) { b.innerHTML = ''; return; }
  let h = '';
  if (FS.state === 'perm') h = `<div class="note"><div class="msg"><b>Reconnect your data file.</b> Your browser needs you to re-approve access to <code>${esc(FS.name)}</code> before changes can be saved or loaded.</div><div class="acts"><button class="btn primary" data-act="reconnect">Reconnect</button></div></div>`;
  else if (FS.state === 'error') h = `<div class="note bad"><div class="msg"><b>Couldn’t save.</b> ${esc(FS.error)} Your changes are safe in this browser and will retry on the next edit.</div><div class="acts"><button class="btn" data-act="retry-save">Retry now</button><button class="btn" data-act="download">Download backup</button></div></div>`;
  else if (FS.supported && !FS.handle) h = `<div class="note"><div class="msg"><b>Link your data file.</b> Pick the JSON file in your OneDrive so hours save there. Until then, data lives only in this browser.</div><div class="acts"><button class="btn primary" data-act="pick-open">Open file…</button><button class="btn" data-act="pick-create">Create new file…</button></div></div>`;
  else if (!FS.supported && !FS.dismissedInfo) h = `<div class="note"><div class="msg"><b>Heads up:</b> this browser can’t save straight to a file. Use Chrome or Edge for OneDrive auto-save, or use Settings → Download / Import.</div><div class="acts"><button class="btn sm" data-act="dismiss-info">Dismiss</button></div></div>`;
  b.innerHTML = h;
}

/* ---------- Router ---------- */
const TABS = ['dashboard', 'timesheet', 'log', 'projects', 'timeoff', 'settings'];
const RENDER = { dashboard: renderDashboard, timesheet: renderTimesheet, log: renderLog, projects: renderProjects, timeoff: renderTimeoff, settings: renderSettings };
function render() {
  $$('.view').forEach(v => v.classList.toggle('on', v.id === 'view-' + ui.tab));
  $$('.tab').forEach(t => { t.classList.toggle('on', t.dataset.tab === ui.tab); t.setAttribute('aria-current', t.dataset.tab === ui.tab ? 'page' : 'false'); });
  RENDER[ui.tab]();
}
function go(tab) {
  if (!TABS.includes(tab)) tab = 'dashboard';
  ui.tab = tab; if (location.hash.slice(1) !== tab) history.replaceState(null, '', '#' + tab);
  render(); window.scrollTo({ top: 0 });
}

/* =====================================================================
 * CSV / import
 * ===================================================================== */
function exportCsv(from = '0000-00-00', to = '9999-12-31') {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = [['Date', 'Project', 'Client', 'Billable', 'Hours', 'Notes']];
  data.entries.filter(e => e.date >= from && e.date <= to).sort((a, b) => a.date.localeCompare(b.date)).forEach(e => {
    const p = projOf(e.project);
    rows.push([e.date, projName(e.project), p?.client || '', isLeave(e.project) ? projName(e.project) : p?.billable ? 'Yes' : 'No', e.hours, e.notes]);
  });
  download(`timesheet-${from === '0000-00-00' ? todayISO() : from}.csv`, rows.map(r => r.map(q).join(',')).join('\r\n'), 'text/csv');
}
async function importFile(file) {
  try {
    const raw = JSON.parse(await file.text());
    if (!raw || raw.app !== 'rds-timesheet') throw new Error('Not a timesheet JSON file.');
    if (!(await askConfirm('Replace current data?', `Import <b>${esc(file.name)}</b> and replace everything currently loaded?`, 'Import'))) return;
    data = normalize(raw); commit(); render(); toast('Imported ' + file.name);
  } catch (e) { toast('Import failed: ' + e.message, true); }
}
function loadSample() {
  const d = defaults();
  d.projects = [
    { id: 'p_erp', name: 'ERP Rollout', client: 'Acme Corp', color: '#ffb300', billable: true, budgetHours: 400, active: true },
    { id: 'p_data', name: 'Data Migration', client: 'Beta Energy', color: '#4cc9f0', billable: true, budgetHours: 200, active: true },
    { id: 'p_int', name: 'Internal / Admin', client: 'Non-billable', color: '#b388ff', billable: false, budgetHours: null, active: true }
  ];
  const t = todayISO(), start = addDays(weekStartOf(t), -7 * 11);
  d.holidays = [...usHolidays(new Date().getFullYear() - 1), ...usHolidays(new Date().getFullYear())];
  const hol = new Set(d.holidays.map(h => h.date));
  let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let dd = start; dd <= t; dd = addDays(dd, 1)) {
    const w = dow(dd); if (w === 0 || w === 6 || hol.has(dd)) continue;
    const roll = rnd();
    if (roll < .05) { d.entries.push({ date: dd, project: PTO, hours: 8, notes: 'Day off' }); continue; }
    const a = [4, 4.5, 5, 6][Math.floor(rnd() * 4)], b = [1, 1.5, 2, 2.5][Math.floor(rnd() * 4)], c = Math.max(0, 8 - a - b);
    d.entries.push({ date: dd, project: 'p_erp', hours: a, notes: ['Config workshops', 'Testing & defects', 'Status call + docs', ''][Math.floor(rnd() * 4)] });
    d.entries.push({ date: dd, project: 'p_data', hours: b, notes: rnd() > .6 ? 'Mapping & load scripts' : '' });
    if (c > 0) d.entries.push({ date: dd, project: 'p_int', hours: c, notes: rnd() > .7 ? 'Timesheets / training' : '' });
  }
  data = normalize(d); commit();
}

/* =====================================================================
 * Events
 * ===================================================================== */
document.addEventListener('click', async e => {
  if (!e.target.closest('details.menu')) $$('details.menu[open]').forEach(m => m.open = false);
  const t = e.target.closest('[data-act]'); if (!t) return;
  const a = t.dataset.act, D = t.dataset;
  const menu = t.closest('details.menu'); if (menu) menu.open = false;
  if (t.tagName === 'A') e.preventDefault();
  switch (a) {
    case 'tab': go(D.tab); break;
    case 'theme': {
      const cur = document.documentElement.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next); lsSet('rds-theme', next); break;
    }
    case 'close': closeDialog(); break;
    case 'filechip':
      if (FS.state === 'perm') reconnect(); else if (FS.state === 'error') doSave(); else go('settings'); break;
    case 'add-entry': entryDialog({ date: ui.tab === 'timesheet' && ui.week && todayISO() > addDays(ui.week, 6) ? addDays(ui.week, 6) : todayISO() }); break;
    case 'log-pto': entryDialog({ project: PTO }); break;
    case 'edit-entry': entryDialog({ date: D.date, project: D.proj, edit: true }); break;
    case 'del-entry':
      if (await askConfirm('Delete entry?', `${fmtH(hoursOf(D.date, D.proj))}h on ${fmtDate(D.date)} (${esc(projName(D.proj))}) will be removed.`, 'Delete', true)) { setEntry(D.date, D.proj, 0, ''); render(); toast('Entry deleted'); }
      break;
    case 'cell-note': cellNoteDialog(D.date, D.proj); break;
    case 'add-project': closeDialog(); projectDialog(); break;
    case 'edit-project': projectDialog(D.id); break;
    case 'del-project': {
      const p = projOf(D.id), has = data.entries.some(x => x.project === D.id);
      if (has) { if (await askConfirm('Archive project?', `<b>${esc(p.name)}</b> has logged hours, so it will be archived (hidden from new entries) rather than deleted.`, 'Archive')) { p.active = false; commit(); render(); } }
      else if (await askConfirm('Delete project?', `<b>${esc(p.name)}</b> has no hours and will be permanently removed.`, 'Delete', true)) { data.projects = data.projects.filter(x => x.id !== D.id); commit(); render(); }
      break;
    }
    case 'pmode': ui.period.mode = D.mode; ui.period.offset = 0; if (D.mode === 'custom' && !ui.period.from) { ui.period.to = todayISO(); ui.period.from = addDays(todayISO(), -29); } savePeriod(); render(); break;
    case 'pstep': ui.period.offset += +D.d; savePeriod(); render(); break;
    case 'pnow': ui.period.offset = 0; savePeriod(); render(); break;
    case 'wstep': ui.week = addDays(ui.week, 7 * +D.d); render(); break;
    case 'wnow': ui.week = weekStartOf(todayISO()); render(); break;
    case 'ystep': ui.year += +D.d; render(); break;
    case 'log-clear': ui.log = { project: '', q: '', from: '', to: '', limit: 100 }; render(); break;
    case 'log-more': ui.log.limit += 200; renderLogTable(); break;
    case 'export-csv': exportCsv(); break;
    case 'export-week': exportCsv(ui.week, addDays(ui.week, 6)); break;
    case 'copy-prev': copyPrevDialog(); break;
    case 'rm-row': {
      if (days7(ui.week).some(d => entryOf(d, D.id))) { toast('Clear the hours on that row first', true); break; }
      data.weekRows[ui.week] = (data.weekRows[ui.week] || []).filter(id => id !== D.id);
      if (!data.weekRows[ui.week].length) delete data.weekRows[ui.week];
      commit(); render(); break;
    }
    case 'print': window.print(); break;
    case 'wstatus':
      if (D.s === 'Open') delete data.weekStatus[ui.week]; else data.weekStatus[ui.week] = D.s;
      commit(); render(); toast(D.s === 'Open' ? 'Timesheet reopened' : `Week marked ${D.s}`); break;
    case 'add-holiday': holidayDialog(); break;
    case 'us-holidays': {
      const have = new Set(data.holidays.map(h => h.date));
      usHolidays(ui.year).forEach(h => { if (!have.has(h.date)) data.holidays.push(h); });
      commit(); render(); toast(`Added US holidays for ${ui.year}`); break;
    }
    case 'del-holiday': data.holidays = data.holidays.filter(h => h.date !== D.date); commit(); render(); break;
    case 'pick-open': pickOpen(); break;
    case 'pick-create': pickCreate(); break;
    case 'reconnect': reconnect(); break;
    case 'unlink': unlink(); break;
    case 'retry-save': doSave(); break;
    case 'dismiss-info': FS.dismissedInfo = true; renderBanner(); break;
    case 'download': download('timesheet.json', serialize(), 'application/json'); toast('Backup downloaded'); break;
    case 'import': $('#importFile').click(); break;
    case 'sample': loadSample(); render(); toast('Sample data loaded'); break;
    case 'clear-all':
      if (await askConfirm('Clear all data?', 'This permanently removes every entry, project and holiday' + (FS.handle ? ' and overwrites the linked file' : '') + '. This cannot be undone.', 'Clear everything', true)) {
        data = defaults(); commit(); render(); toast('All data cleared');
      }
      break;
  }
});
$('#importFile').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); });

document.addEventListener('change', e => {
  const t = e.target;
  if (t.matches('[data-cell]')) {
    const h = Math.min(24, Math.max(0, parseFloat(t.value.replace(',', '.')) || 0)), e0 = entryOf(t.dataset.date, t.dataset.proj);
    setEntry(t.dataset.date, t.dataset.proj, h, e0?.notes || '');
    t.value = h ? fmt2(h) : '';
    refreshWeekDerived();
  } else if (t.matches('[data-addrow]')) {
    if (t.value) { addWeekRow(ui.week, t.value); commit(); render(); }
  } else if (t.matches('[data-set="userName"]')) {
    data.settings.userName = t.value.trim(); commit();
  } else if (t.matches('[data-set]')) {
    const k = t.dataset.set, v = k === 'weekStart' ? +t.value : num(t.value, data.settings[k], 0, k === 'ptoAllowance' ? 2000 : k === 'hoursPerDay' ? 24 : k === 'overtimeThreshold' ? 168 : 100);
    data.settings[k] = k === 'hoursPerDay' ? Math.max(.5, v) : v; if (k === 'weekStart') ui.week = null;
    commit(); t.value = data.settings[k];
  } else if (t.matches('[data-wd]')) {
    data.settings.workDays = $$('[data-wd]:checked').map(i => +i.dataset.wd); commit();
  } else if (t.matches('[data-pto]')) {
    const y = ui.year; data.pto[y] = data.pto[y] || {}; data.pto[y][t.dataset.pto] = Math.max(0, parseFloat(t.value) || 0); commit(); renderTimeoff();
  } else if (t.matches('[data-pfield]')) {
    ui.period[t.dataset.pfield] = t.value; savePeriod(); render();
  } else if (t.matches('[data-logf]') && t.dataset.logf !== 'q') {
    ui.log[t.dataset.logf] = t.value; ui.log.limit = 100; renderLogTable();
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.matches('[data-logf="q"]')) { ui.log.q = t.value; ui.log.limit = 100; renderLogTable(); }
  else if (t.id === 'weekNote') {
    const v = t.value.trim(); if (v) data.weekNotes[ui.week] = v; else delete data.weekNotes[ui.week];
    saveNotesSoon();
  }
});
const saveNotesSoon = debounce(commit, 400);
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('[data-cell]')) {
    e.preventDefault();
    const col = $$(`[data-cell][data-date="${e.target.dataset.date}"]`), i = col.indexOf(e.target);
    (col[i + 1] || e.target).focus(); (col[i + 1] || e.target).select?.();
  }
});
document.addEventListener('focusin', e => { if (e.target.matches?.('[data-cell]')) e.target.select(); });

/* tooltip for charts */
const tip = $('#tip');
document.addEventListener('mousemove', e => {
  const g = e.target.closest?.('[data-tip]');
  if (!g) { tip.hidden = true; return; }
  tip.textContent = g.dataset.tip; tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.min(innerWidth - w - 8, e.clientX + 14) + 'px';
  tip.style.top = Math.max(8, Math.min(innerHeight - h - 8, e.clientY + 14)) + 'px';
});
document.addEventListener('mouseleave', () => { tip.hidden = true; });
window.addEventListener('focus', onFocus);
document.addEventListener('visibilitychange', () => { if (!document.hidden) onFocus(); });
window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (TABS.includes(t) && t !== ui.tab) go(t); });
window.addEventListener('beforeunload', e => { if (FS.handle && (FS.dirty || FS.saving)) { e.preventDefault(); e.returnValue = ''; } });

/* =====================================================================
 * Init
 * ===================================================================== */
async function init() {
  loadCache();
  const h = location.hash.slice(1); if (TABS.includes(h)) ui.tab = h;
  FS.booting = FS.supported;
  setState('local'); render();
  if (!FS.supported) return;
  const handle = await kv.get('handle');
  FS.booting = false;
  if (!handle) { setState('local'); return; }
  FS.handle = handle; FS.name = handle.name;
  try {
    if (await hasPermission(false)) { await loadFromFile(); render(); }
    else setState('perm');
  } catch (e) { setState('error', e.message); toast(e.message, true); }
}
init();

window.__ts = { get data() { return data; }, stats, FS, stackedChart, loadSample, doSave, reconnect };
})();
