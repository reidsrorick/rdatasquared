(() => {
const { Workbook } = window.XLSX;

/* ───────── helpers ───────── */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => n == null || n === '' || isNaN(n) ? '' : (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const opts = (list, val, blank = true) => (blank ? '<option value=""></option>' : '') + list.map(x => `<option${x === val ? ' selected' : ''}>${esc(x)}</option>`).join('') + (val && !list.includes(val) ? `<option selected>${esc(val)}</option>` : '');
// dates are 'YYYY-MM-DD' strings everywhere
const toISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => toISO(new Date());
const dim = (y, m) => new Date(y, m, 0).getDate();
const WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], MN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const shiftDay = (iso, n, u) => { const d = new Date(iso + 'T00:00:00'); if (u === 'd') d.setDate(d.getDate() + n); else if (u === 'w') d.setDate(d.getDate() + 7 * n); else if (u === 'm') { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); } else d.setFullYear(d.getFullYear() + n); return toISO(d); };
function parseDay(txt, base) { // a date as you'd say it → YYYY-MM-DD, or '' if it isn't one. Relative to `base` (today)
  const s = String(txt || '').trim().toLowerCase().replace(/[,.]/g, ' ').replace(/\s+/g, ' ').trim(); if (!s) return ''; let m;
  const ok = (y, mo, d) => { const dt = new Date(y, mo - 1, d); return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? toISO(dt) : ''; }, yr = v => (v < 100 ? 2000 + v : v);
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return ok(+m[1], +m[2], +m[3]);
  if (/^(today|now)$/.test(s)) return base; if (s === 'yesterday') return shiftDay(base, -1, 'd'); if (s === 'tomorrow') return shiftDay(base, 1, 'd');
  const U = { d: 'd', w: 'w', m: 'm', y: 'y' };
  if ((m = s.match(/^(\d+) ?(day|week|wk|month|mo|year|yr)s? (ago|before)$/))) return shiftDay(base, -m[1], U[m[2][0]] === 'm' || m[2] === 'mo' ? 'm' : U[m[2][0]]);
  if ((m = s.match(/^(?:in )?(\d+) ?(day|week|wk|month|mo|year|yr)s?(?: (?:from now|later|ahead))?$/)) && /^in |from now|later|ahead/.test(s)) return shiftDay(base, +m[1], m[2][0] === 'm' ? 'm' : U[m[2][0]]);
  if ((m = s.match(/^(last|next|this) (day|week|month|year)$/))) return shiftDay(base, m[1] === 'last' ? -1 : m[1] === 'next' ? 1 : 0, U[m[2][0]]);
  if ((m = s.match(/^(?:(last|next|this) )?(sun|mon|tue|wed|thu|fri|sat)[a-z]*$/))) { const want = WD.indexOf(m[2]), cur = new Date(base + 'T00:00:00').getDay(); let diff = want - cur;
    if (m[1] === 'next') { if (diff <= 0) diff += 7; } else if (m[1] === 'last') { if (diff >= 0) diff -= 7; } else if (diff > 0) diff -= 7; return shiftDay(base, diff, 'd'); }
  const by = +base.slice(0, 4);
  if ((m = s.match(/^(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?$/))) return ok(m[3] ? yr(+m[3]) : by, +m[1], +m[2]);
  if ((m = s.match(/^([a-z]{3})[a-z]* (\d{1,2})(?:st|nd|rd|th)?(?: (\d{2,4}))?$/)) && MN.includes(m[1])) return ok(m[3] ? yr(+m[3]) : by, MN.indexOf(m[1]) + 1, +m[2]);
  if ((m = s.match(/^(\d{1,2})(?:st|nd|rd|th)? ([a-z]{3})[a-z]*(?: (\d{2,4}))?$/)) && MN.includes(m[2])) return ok(m[3] ? yr(+m[3]) : by, MN.indexOf(m[2]) + 1, +m[1]);
  return '';
}
const mk = (y, m, d) => { const f = new Date(y, m - 1, 1), yy = f.getFullYear(), mm = f.getMonth() + 1; return toISO(new Date(yy, mm - 1, Math.min(d, dim(yy, mm)))); }; // month may overflow (13 = next January)
const fmt = s => { const d = new Date(s + 'T00:00:00'); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }); };

const VERSION = '1.24.0', BUILT = '2026-12-29'; // bump these whenever the app changes: the number at the bottom of every page (and in Settings) shows whether the copy you host is behind
const CHANGES = [['1.24.0', '2026-12-29', 'A new start screen: a headline, a picture of the dashboard and your choices as cards, in place of the plain box and the welcome pop-up'], ['1.23.0', '2026-12-26', 'Selecting rows on Transactions shows a running total of what you have ticked, with money in and out when you have both'], ['1.22.0', '2026-12-09', 'Dashboard charts (income and spending by month, where the month’s spending went), optional monthly budgets per category (Settings › Categories) with a Budgets card, and a print / save-as-PDF layout for every page (the printer button, Ctrl+P, or Ctrl+K)'], ['1.21.1', '2026-12-05', 'Money coming in (a roommate paying you back) is no longer flagged “needs review” for being an untagged bill'], ['1.21.0', '2026-12-04', 'Experiment: try changes on a copy (Settings › Your data, or Ctrl+K); nothing is saved until you choose Keep changes, or Discard to go back to exactly how it was'], ['1.20.1', '2026-12-04', 'Accounts marked “Not in totals” are now left out of the net and group totals on the Transactions page too, with a note of how many rows that is'], ['1.20.0', '2026-12-04', 'An account can be marked “Not in totals” (Settings › Accounts): its transactions stay in the list but aren’t counted as spending or income'], ['1.19.0', '2026-12-04', 'Settings: a list of sections down the left (Appearance, Your data, Categories, Accounts, Templates, Sample data, About), one shown at a time'], ['1.18.2', '2026-12-04', 'Grouping by more than one column: each level has its own colour bar down the left edge, so you can see where a group and its sub-groups start and end'], ['1.18.1', '2026-12-04', 'Picking from a dropdown with the mouse now leaves the field; the Dashboard card is “Bills still due” and says what it counts; the Recurring group rows line up in columns'], ['1.18.0', '2026-12-03', 'Group the Transactions list by one or more columns (right-click a heading), an Income / Spending filter and a Clear filters button that stands out, recurring income and every-2-weeks items with income on the Dashboard, start a transaction from the Dashboard, Trends by category with choosable summary columns and red / green changes, click a hidden amount to show just it, Shift+H, a payback analysis, group all split lines'], ['1.17.0', '2026-12-02', 'On a phone or any browser that cannot save to a file, your budget is kept on the device and you can add and edit as usual; export a backup to bring it to your computer. A phone layout with a bottom menu and an add button'], ['1.16.2', '2026-12-02', 'Settings tidied: one column of labelled sections, each setting a row with its explanation, switches instead of tick boxes'], ['1.16.1', '2026-12-02', 'Owed to me: name a group on a split (say, one expense report) and see a person’s items by date or by group'], ['1.16.0', '2026-12-02', 'Recurring shows what is paid this month and moves on the next charge; deleting a recurring item is its own mode; line items follow the parent recurring item; Split all lines; Net follows Compare with income; click a person on the Dashboard; dropdown scroll bars; same-size buttons'], ['1.15.1', '2026-12-01', 'The type-a-date options now live in the Transactions date filter (quick ranges, exact or typed dates, months); other date boxes are back to normal'], ['1.15.0', '2026-12-01', 'Export to Excel moved to Settings, a better date picker (type a date like “3 days ago” or “last fri”, quick buttons, calendar), more room between receipts and tags on a transaction'], ['1.14.2', '2026-12-01', 'Dashboard Owed to me: the total sits in the amount column with a subtle requested, unpaid line under it'], ['1.14.1', '2026-12-01', 'Owed to me: the requested total sits with the other amounts on the Dashboard, and unmatched incoming payments can be ignored'], ['1.14.0', '2026-11-30', 'Future-dated transactions are counted unless you switch that off, Trends toggles between table and line graph, tidier Owed to me panels, hiding amounts when you leave is a setting (off by default)'], ['1.13.0', '2026-11-30', 'Tick-box filters, receipts folders, Trends total and graph, sort and filter on Recurring, hide amounts when you switch away (H), remove old transactions, create the other side of a transfer, requested items stand out under Owed to me, a welcome for first-time visitors'], ['1.12.0', '2026-11-29', 'Duplicates: whole rows are tinted (also in table-edit mode) and a Review window lets you keep one of each set'], ['1.11.0', '2026-11-28', 'Filters for no category and blank From, inactive items hidden on Trends, one scrollbar on Transactions, duplicates found a day or two apart, read-only viewing and a phone layout'], ['1.10.0', '2026-11-27', 'Bank CSV import: map the columns once per account, skip what you already have, guess categories'], ['1.9.0', '2026-11-27', 'Transfer matching: pair the two sides of a transfer so neither counts as spending or income'], ['1.8.0', '2026-11-27', 'Bulk edit: select several transactions to set category, accounts, recurring item, add a tag, or delete'], ['1.7.0', '2026-11-27', 'Undo and redo for edits and deletes (this session)'], ['1.6.0', '2026-11-27', 'Command palette (Ctrl+K): pages, commands, filters and transactions'], ['1.5.0', '2026-11-27', 'Tags: #words in the notes, filter by tag, tag totals on the Year page'], ['1.4.0', '2026-11-27', 'Inbox: sort uncategorized transactions one at a time from the keyboard'], ['1.3.0', '2026-11-27', 'Duplicate detector: flags look-alike transactions, with “not a duplicate”'], ['1.2.0', '2026-11-27', 'Year page: income, spent, saved, top categories and places, month by month'], ['1.1.0', '2026-11-27', 'Version number, N to add a transaction, category colors and icons, duplicate and templates']];
{ const v = document.getElementById('ver'); if (v) v.textContent = `Version ${VERSION} · ${BUILT}`; }
function savedView() { try { const v = sessionStorage.getItem('view'); return v === 'roommate' ? 'owed' : ['dashboard', 'transactions', 'recurring', 'owed', 'trends', 'year', 'settings'].includes(v) ? v : 'dashboard'; } catch { return 'dashboard'; } } // opening the app lands on the dashboard; refreshing keeps the page you were on
/* ───────── state ───────── */
let exp = null, local = false, viewOnly = false, demo = false, freshUser = false, handle = null, D = null, mtime = 0, pending = null, view = savedView(), recOrder = null, queue = Promise.resolve();
const F = { q: '', month: '', cat: '', from: '', kind: '', review: false, rec: '', split: '', dups: false, tag: '', limit: 300 }; // the Transactions filters; kept for a page refresh
const FCLEAR = { ...F }; // every filter off
const MFK = ['month', 'cat', 'from', 'tag', 'split']; // these filters hold '' (everything), one value, or the list of values that are ticked
const selOf = v => (Array.isArray(v) ? new Set(v) : v ? new Set([v]) : null), inSel = (v, x) => { const set = selOf(v); return !set || set.has(x); };
try { const f = JSON.parse(sessionStorage.getItem('filters')); if (f && typeof f === 'object') for (const k in F) if (typeof f[k] === typeof F[k] || (MFK.includes(k) && Array.isArray(f[k]))) F[k] = f[k]; } catch {}

/* ───────── remembered file handle (IndexedDB) ───────── */
const idb = () => new Promise((res, rej) => { const r = indexedDB.open('budget', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const kv = async (mode, fn) => { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction('kv', mode), req = fn(tx.objectStore('kv')); tx.oncomplete = () => { db.close(); res(req.result); }; tx.onerror = () => { db.close(); rej(tx.error); }; }); };

/* ───────── data shape (version 8) ─────────
   transactions: { id, date, desc, cat, amt, from, to, notes, work, rec, parts? }   rec = name of a recurring item ('' if none)
                 parts (optional) = line items under one charge: [{ id, desc, amt (same sign as the charge), rec, excluded? }] — they inherit its category
                 excluded (optional, true) = a charge tagged to a recurring item that is kept in the history but left out of the item's calculations
                 dupOk (optional, true) = you said this isn't a duplicate of a look-alike transaction
                 pair (optional) = id of the transaction on the other side of a transfer between your accounts; paired transactions are left out of spending and income · noPair (optional) = ids you said are not its other side
   recurring:    { id, name, group, dueDay (1-31, optional), active, url? (where you pay it), period? ('year' = charged once a year, 'biweekly' = every 2 weeks, 'weekly'; absent = monthly), dueMonth? (1-12, yearly items), anchor? (a pay day, for every-2-weeks and weekly items), income? (true = money coming in, not a bill) } — no amount: it's worked out from the charges tagged with the item
   groups:       ['Home', 'Subscriptions', ...]  the list of groups items are sorted into (yours to define)
   people:       [{ id, name }]  whoever you split things with
   settings:     { importMaps: { account: { mode, neg, order, date, desc, amt, debit, credit } } (the CSV columns each account used last), txnColumns: ['date','desc',...], txnEdit: false, txnSort: { k: 'date', dir: -1 }, trendMonths: 6, showInactive: false, recView: 'mine'|'full', catKinds: { category: 'spend'|'income'|'skip' }, acctOff: { account: true } (accounts left out of the totals), budgets: { category: monthly amount } (optional) }
   splits:       o.split = { owes, who, even?, requested? } on a charge or line (owes = that person's share, who = their id; you pay the rest) · a payment's lines carry covers: { tx, part }                                       */
function migrate(d) {
  d.recurring ??= []; d.lists ??= { accounts: [], categories: [], work: [] };
  const v = d.version || 1;
  if (v < 3) {
    const nameOf = new Map(d.recurring.map(r => [r.id, r.name]));
    for (const t of d.transactions) { if (v >= 2) { t.rec = nameOf.get(t.recId) || ''; delete t.recId; } else t.rec ??= ''; } // older versions linked by id / carried extra fields
    d.recurring = d.recurring.map(r => { // fill amount + due day from the most recent charge when not set
      const last = d.transactions.filter(t => t.rec === r.name && t.date && t.amt != null).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
      const amt = r.amount ?? (last ? last.amt : null);
      return { id: r.id, name: r.name, group: r.category || '', amount: amt == null ? null : round2(Math.abs(amt)), dueDay: r.dueDay ?? (last ? +last.date.slice(8, 10) : null), active: !r.cancelled };
    });
  }
  if (v < 4) {
    d.groups ??= [];
    for (const r of d.recurring) r.group ??= r.category || ''; // an older item's category becomes its group
    for (const g of new Set(d.recurring.map(r => r.group).filter(Boolean))) if (!d.groups.includes(g)) d.groups.push(g);
    d.version = 4;
  }
  if (v < 5) { for (const r of d.recurring) { delete r.amount; delete r.estimate; } d.version = 5; } // amounts now come from the charges linked to each item
  if (v < 7) { // roommate splits no longer use named rules: drop them, keep every split's amounts and request dates
    delete d.rules; for (const r of d.recurring) delete r.rule;
    const clean = o => { if (o.split) o.split = { owes: o.split.owes || 0, ...(o.split.requested ? { requested: o.split.requested } : {}) }; };
    for (const t of d.transactions) { clean(t); for (const p of t.parts || []) clean(p); }
    d.version = 7;
  }
  if (v < 8) { // splits are with a named person: existing ones go to "Roommate" so nothing is lost
    d.people ??= []; const sp = []; for (const t of d.transactions) { if (t.split) sp.push(t); for (const p of t.parts || []) if (p.split) sp.push(p); }
    if (sp.length && !d.people.length) d.people.push({ id: 1, name: 'Roommate' });
    for (const o of sp) o.split.who ??= d.people[0].id;
    d.version = 8;
  }
  d.groups ??= []; d.settings ??= {}; d.people ??= [];
  for (const t of d.transactions) t.rec ??= '';
  const ids = new Set(d.transactions.map(t => t.id)); for (const t of d.transactions) if (t.pair != null && !ids.has(t.pair)) delete t.pair; // the other side was deleted
  return d;
}

/* ───────── status / gate / storage (JSON is the source of truth) ───────── */
const setStatus = (t, err) => { const s = $('#status'); s.textContent = t; s.className = 'status' + (err ? ' err' : ''); if (!err && /^(Saved|Exported)/.test(t)) setTimeout(() => { if (s.textContent === t) s.textContent = ''; }, 4000); };
const gate = html => { document.body.classList.add('gate'); $('#nav').hidden = true; $('#printbtn').hidden = true; $('#demobar').hidden = true; $('#expbar').hidden = true; $('#robar').hidden = true; $('#localbar').hidden = true; $('#fab').hidden = true; document.body.classList.remove('ro'); $('#view').innerHTML = html; };
/* the start screen: a headline, a picture of the dashboard, and the ways in */
const LAND_ICONS = { new: '<path d="M12 5v14M5 12h14"/>', open: '<path d="M3 7.5a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', sample: '<path d="M2.5 12S6 5.5 12 5.5 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>', key: '<path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>' };
const LAND_ART = (() => { // decorative only: no words or figures, so it never says anything about anyone's money
  const bars = [[46, 30], [58, 40], [52, 26], [66, 44], [74, 36]].map(([a, b], i) => `<rect class="ai" x="${34 + i * 36}" y="${204 - a}" width="11" height="${a}" rx="3"/><rect class="as" x="${47 + i * 36}" y="${204 - b}" width="11" height="${b}" rx="3"/>`).join('');
  const kpi = [[20, 70], [137, 46], [254, 60]].map(([x, w]) => `<rect class="ap" x="${x}" y="42" width="106" height="56" rx="10"/><rect class="al" x="${x + 12}" y="54" width="42" height="6" rx="3"/><rect class="at" x="${x + 12}" y="68" width="${w}" height="11" rx="4"/><rect class="al" x="${x + 12}" y="86" width="82" height="4" rx="2"/><rect class="as" x="${x + 12}" y="86" width="${Math.round(w * 0.8)}" height="4" rx="2"/>`).join('');
  return `<svg class="lart" viewBox="0 0 380 232" aria-hidden="true"><rect class="abg" x="1" y="1" width="378" height="230" rx="16"/><circle class="as" cx="22" cy="21" r="5"/><rect class="at" x="34" y="17" width="54" height="8" rx="4"/><rect class="al" x="248" y="18" width="30" height="6" rx="3"/><rect class="al" x="288" y="18" width="30" height="6" rx="3"/><rect class="al" x="328" y="18" width="30" height="6" rx="3"/>${kpi}<rect class="ap" x="20" y="110" width="220" height="106" rx="10"/>${bars}<rect class="ap" x="252" y="110" width="108" height="106" rx="10"/><g fill="none" stroke-width="13" transform="rotate(-90 306 163)"><circle class="r1" cx="306" cy="163" r="30" pathLength="100" stroke-dasharray="52 48"/><circle class="r2" cx="306" cy="163" r="30" pathLength="100" stroke-dasharray="26 74" stroke-dashoffset="-52"/><circle class="r3" cx="306" cy="163" r="30" pathLength="100" stroke-dasharray="14 86" stroke-dashoffset="-78"/><circle class="r4" cx="306" cy="163" r="30" pathLength="100" stroke-dasharray="8 92" stroke-dashoffset="-92"/></g></svg>`;
})();
const tile = (tag, attrs, icon, title, text, primary) => `<${tag} class="lopt${primary ? ' primary' : ''}" ${attrs}><i aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${LAND_ICONS[icon]}</svg></i><b>${title}</b><span>${text}</span></${tag}>`;
const landHtml = ({ head = 'Know where your <em>money</em> goes.', lede, tiles, note = '' }) => `<div class="land">
  <div class="lhero"><div><h1>${head}</h1><p>${lede}</p><ul class="lpts"><li>No account</li><li>Nothing uploaded</li><li>Works offline</li></ul></div>${LAND_ART}</div>
  <div class="lopts">${tiles}</div>${note}</div>`;
const sampleTile = () => tile('button', 'id="sample"', 'sample', 'Try sample data', 'A made-up budget to click around in. Nothing is saved.');
const startHtml = msg => landHtml({
  lede: 'Spending, bills and who owes you, in one file that stays on your computer.',
  tiles: tile('button', 'id="create"', 'new', 'Start from scratch', 'A blank budget with common accounts and categories. You choose where the file is saved.', true) + tile('button', 'id="open"', 'open', 'Open my data file', 'Already use Budget? Pick your budget-data.json.') + sampleTile(),
  note: msg ? `<p class="lnote bad">${msg}</p>` : '' });
const emptyData = () => ({ version: 8, updated: '', groups: [], people: [], settings: {}, lists: { accounts: ['Checking', 'Savings', 'Credit Card'], categories: ['Food & Dining', 'Shopping', 'Bills & Utilities', 'Transportation', 'Entertainment', 'Income', 'Transfer', 'Other'] }, recurring: [], transactions: [] });
const XLSX_TYPE = [{ description: 'Excel workbook', accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] } }];
const JSON_TYPE = [{ description: 'Budget data (JSON)', accept: { 'application/json': ['.json'] } }];
const serialize = d => {
  const L = o => JSON.stringify(o), rows = a => a.map(x => '  ' + L(x)).join(',\n');
  return `{\n "version": ${d.version || 8},\n "updated": ${L(d.updated || new Date().toISOString())},\n "groups": ${L(d.groups || [])},\n "people": ${L(d.people || [])},\n "settings": ${L(d.settings || {})},\n "lists": ${L(d.lists)},\n "recurring": [\n${rows(d.recurring)}\n ],\n "transactions": [\n${rows(d.transactions)}\n ]\n}\n`;
};
const parseData = txt => {
  let d; try { d = JSON.parse(txt); } catch { throw new Error('That is not a JSON data file. Pick the .json file, not the Excel workbook.'); }
  if (!d || !Array.isArray(d.transactions)) throw new Error('That file is not a budget data file.');
  return migrate(d);
};

const tourDone = () => { try { return localStorage.getItem('tourDone') === '1'; } catch { return true; } };
const markTourDone = () => { try { localStorage.setItem('tourDone', '1'); } catch {} };
function sampleData() { // the made-up budget, with its dates shifted so the newest month is this month (and nothing is in the future)
  const d = JSON.parse(JSON.stringify(window.SAMPLE_DATA)), T = today(), base = d.transactions.reduce((m, t) => (t.date > m ? t.date : m), '').slice(0, 7), cur = T.slice(0, 7);
  const n = (+cur.slice(0, 4) - +base.slice(0, 4)) * 12 + (+cur.slice(5, 7) - +base.slice(5, 7)), sh = ds => { const x = mk(+ds.slice(0, 4), +ds.slice(5, 7) + n, +ds.slice(8, 10)); return x > T ? T : x; };
  for (const t of d.transactions) { t.date = sh(t.date); for (const o of [t, ...(t.parts || [])]) if (o.split?.requested) o.split.requested = sh(o.split.requested); }
  d.updated = new Date().toISOString(); return d;
}
function enterDemo(withTour, keep) {
  if (exp) return setStatus('Finish or discard the experiment first.', true);
  clearUndo();
  if (!window.SAMPLE_DATA) return setStatus('The sample data file (sample.js) is missing.', true);
  demo = true; viewOnly = false; local = false; try { sessionStorage.setItem('demo', '1'); } catch {}
  if (!keep) { closeCard(); Object.assign(F, FCLEAR); view = 'dashboard'; }
  D = migrate(sampleData()); $('#file').textContent = 'Sample data'; render();
  if (withTour) startTour();
}
async function exitDemo() { clearUndo(); demo = false; try { sessionStorage.removeItem('demo'); } catch {} D = null; closeCard(); Object.assign(F, FCLEAR); view = 'dashboard'; $('#file').textContent = ''; setStatus(''); await boot(); }
const roHtml = () => landHtml({
  lede: 'This browser can’t save to a file, but you can still open your data file and look through it. It is read on this device only.',
  tiles: tile('label', 'for="rofile"', 'open', 'Open my data file', 'Read-only: nothing can be changed here.', true) + sampleTile(),
  note: '<input type="file" id="rofile" accept=".json,application/json" hidden><p class="lnote">To add or change things, use Chrome or Edge on a computer.</p>' });
async function openReadOnly(file) { // a copy of the data, held in memory: nothing is written anywhere
  const d = parseData(await file.text()); D = d; handle = null; demo = false; local = false; viewOnly = true; clearUndo(); closeCard();
  try { sessionStorage.removeItem('demo'); } catch {} $('#file').textContent = file.name; render();
}
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } }, lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} };
const localSave = () => kv('readwrite', st => st.put(serialize(D), 'localdata')); // the whole budget, in this browser's own storage
const markDirty = () => { if (!lsGet('local-dirty')) lsSet('local-dirty', new Date().toISOString()); }; // changes since the last backup
const localWarn = () => { const d = lsGet('local-dirty'); return !!d && Date.now() - new Date(d) > 7 * 864e5; };
const localHtml = () => landHtml({
  lede: 'Spending, bills and who owes you. Your budget is kept on this device, in this browser.',
  tiles: tile('button', 'id="lstart"', 'new', 'Start a new budget', 'A blank budget with common accounts and categories.', true) + tile('label', 'for="lfile"', 'open', 'Load my data file', 'Start from a copy of your budget-data.json.') + sampleTile(),
  note: '<input type="file" id="lfile" accept=".json,application/json" hidden><p class="lnote">Back it up now and then with <b>Export</b>: the file it saves opens on your computer too. Add this page to your home screen to use it like an app.</p>' });
function localBarHtml() {
  const bk = lsGet('local-backup'), dirty = lsGet('local-dirty'), day = v => fmt(v.slice(0, 10));
  return `<span><b>On this device</b> — ${dirty ? (bk ? `changes since your last backup (${day(bk)})` : 'not backed up yet') : bk ? `backed up ${day(bk)}` : 'kept in this browser only'}</span><button class="btn sm" id="lexport" title="Save a copy of your data to Files, or send it to your computer">Export a backup</button>`;
}
async function exportLocal() { if (exp) return setStatus('Finish or discard the experiment first.', true); // hand the data file to the phone's share sheet (Save to Files, AirDrop…), or download it
  const text = serialize(D), name = 'budget-data.json'; let done = false;
  try { const f = new File([text], name, { type: 'application/json' }); if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: 'Budget data' }); done = true; } } catch (e) { if (e.name === 'AbortError') return; }
  if (!done) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
  lsSet('local-backup', new Date().toISOString()); lsSet('local-dirty', null); setStatus('Exported ✓'); render();
}
const localRows = () => `<div class="srow"><span class="st1"><b>Back up</b><small>Save a copy of everything${lsGet('local-backup') ? ` — last on ${fmt(lsGet('local-backup').slice(0, 10))}` : ''}</small></span><button class="btn ghost" id="lexport">Export…</button></div>
  <div class="srow"><span class="st1"><b>Replace from a file</b><small>Load a budget-data.json, replacing what is kept here</small></span><label class="btn ghost" for="lfile2">Choose…</label><input type="file" id="lfile2" accept=".json,application/json" hidden></div>
  <div class="srow"><span class="st1"><b>Stop keeping it here</b><small>Erases the copy on this device (export first!)</small></span><button class="btn ghost" id="lforget">Erase…</button></div>`;
async function bootLocal() {
  let t = null; try { t = await kv('readonly', st => st.get('localdata')); } catch { return gate(roHtml()); }
  if (t) { try { D = parseData(t); local = true; handle = null; clearUndo(); $('#file').textContent = 'On this device'; return render(); } catch {} }
  freshUser = false; gate(localHtml());
}
document.addEventListener('change', async e => {
  if (e.target.id !== 'lfile' && e.target.id !== 'lfile2') return; const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
  try {
    const d = parseData(await f.text());
    if (e.target.id === 'lfile2' && !confirm(`Replace everything kept on this device with ${f.name} (${d.transactions.length} transactions)?\n\nExport a backup first if you might want what is here.`)) return;
    D = d; local = true; handle = null; demo = false; viewOnly = false; try { sessionStorage.removeItem('demo'); } catch {}
    await localSave(); lsSet('local-dirty', null); lsSet('local-backup', new Date().toISOString()); clearUndo(); closeCard(); $('#file').textContent = 'On this device'; render(); setStatus('Loaded ✓');
  } catch (err) { setStatus(err.message, true); }
});
async function boot() {
  try { if (sessionStorage.getItem('demo') === '1' && window.SAMPLE_DATA) return enterDemo(false, true); } catch {}
  if (!('showOpenFilePicker' in window) || location.hash === '#device') return bootLocal(); // (a phone, Safari…) the budget is kept on this device; add #device to the address to try that on a computer
  try { handle = await kv('readonly', s => s.get('handle')); } catch { handle = null; }
  if (!handle || typeof handle.queryPermission !== 'function') { freshUser = !tourDone(); gate(startHtml()); return; }
  if (!tourDone()) markTourDone(); // someone who already uses the app doesn't need the first-run tour
  let perm = 'prompt'; try { perm = await handle.queryPermission({ mode: 'readwrite' }); } catch {}
  if (perm === 'granted') return start();
  gate(landHtml({ head: 'Welcome <em>back</em>.', lede: `The browser needs your OK to open <b>${esc(handle.name)}</b> again.`, tiles: tile('button', 'id="reconnect"', 'key', 'Allow access', `Carry on with ${esc(handle.name)}.`, true) + tile('button', 'id="open"', 'open', 'Open a different file', 'Pick another data file.') }));
}
document.addEventListener('change', async e => { if (e.target.id !== 'rofile' && e.target.id !== 'rofile2') return; const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { await openReadOnly(f); } catch (err) { setStatus(err.message, true); } });
document.addEventListener('click', async e => {
  const id = e.target.id; if (!id) return;
  try {
    if (id === 'sample') { e.preventDefault(); enterDemo(freshUser && !tourDone()); }
    else if (id === 'demoexit') await exitDemo();
    else if (id === 'demotour') startTour();
    else if (id === 'create') { // step 2
      const h = await showSaveFilePicker({ suggestedName: 'budget-data.json', types: JSON_TYPE });
      const w = await h.createWritable(); await w.write(serialize(pending || emptyData())); await w.close();
      handle = h; pending = null; await kv('readwrite', s => s.put(h, 'handle')); start();
    } else if (id === 'open') {
      const [h] = await showOpenFilePicker({ types: JSON_TYPE });
      if ((await h.requestPermission({ mode: 'readwrite' })) !== 'granted') return;
      parseData(await (await h.getFile()).text()); // make sure it really is a data file before remembering it
      handle = h; await kv('readwrite', s => s.put(h, 'handle')); start();
    } else if (id === 'reconnect') {
      if ((await handle.requestPermission({ mode: 'readwrite' })) === 'granted') start();
    } else if (id === 'lstart') { D = emptyData(); local = true; await localSave(); clearUndo(); $('#file').textContent = 'On this device'; render(); }
    else if (id === 'lexport') await exportLocal();
    else if (id === 'lforget') { if (confirm('Erase the budget kept on this device?\n\nThis cannot be undone. Export a backup first if you want to keep it.')) { await kv('readwrite', st => st.delete('localdata')); lsSet('local-dirty', null); lsSet('local-backup', null); local = false; D = null; closeCard(); $('#file').textContent = ''; await boot(); } }
    else if (id === 'fab') { view = 'transactions'; await addRow(); }
    else if (id === 'export') await exportXlsx();
  } catch (err) { if (err.name !== 'AbortError') setStatus(err.message, true); }
});
async function start() {
  $('#file').textContent = handle.name;
  try { await reload(); } catch (e) { // not a usable data file (e.g. a link remembered from an older version): forget it and start over
    handle = null; D = null; try { await kv('readwrite', s => s.delete('handle')); } catch {}
    $('#file').textContent = '';
    return gate(startHtml(`<b>Couldn't open the remembered file.</b> ${esc(e.message)}`));
  }
  render(); rcptRoot(false).catch(() => {});
  if (freshUser && !tourDone()) startTour();
}
async function reload() { const file = await handle.getFile(); D = parseData(await file.text()); mtime = file.lastModified; clearUndo(); }
window.addEventListener('focus', async () => { // pick up changes made to the data file elsewhere
  if (demo || exp || !handle || !D || document.activeElement?.closest?.('td')) return;
  try { const f = await handle.getFile(); if (f.lastModified !== mtime) { await reload(); render(); } } catch {}
});

/* undo: before each change we keep a copy of your data (this session only, the last 30 changes) */
let undoStack = [], redoStack = [];
const snap = () => JSON.stringify({ groups: D.groups, people: D.people, settings: D.settings, lists: D.lists, recurring: D.recurring, transactions: D.transactions });
function updUndoBtn() { const b = $('#undo'); if (!b) return; const e = undoStack[undoStack.length - 1]; b.hidden = !e; if (e) b.title = `Undo: ${e.label} (Ctrl+Z)`; }
function clearUndo() { undoStack = []; redoStack = []; updUndoBtn(); selMode = false; sel.clear(); }
function track(before, n0, on) { // a change was just made: remember how to take it back (nothing, if it changed nothing)
  if (!on || snap() === before) return;
  const dn = D.transactions.length - n0; undoStack.push({ before, label: dn < 0 ? (dn === -1 ? 'deleted a transaction' : `deleted ${-dn} transactions`) : dn > 0 ? (dn === 1 ? 'added a transaction' : `added ${dn} transactions`) : 'edit' }); if (undoStack.length > 30) undoStack.shift(); redoStack = []; updUndoBtn();
}
function undoRedo(dir) {
  if (viewOnly) return;
  const from = dir === 'undo' ? undoStack : redoStack, to = dir === 'undo' ? redoStack : undoStack;
  if (!from.length) return setStatus(`Nothing to ${dir}`);
  queue = queue.then(async () => {
    try {
      let f = null; if (!demo && !exp && !local) { f = await handle.getFile(); if (f.lastModified !== mtime) { clearUndo(); D = parseData(await f.text()); mtime = f.lastModified; render(); return setStatus('The file was changed somewhere else, so undo was cleared.', true); } }
      const e = from.pop(); to.push({ before: snap(), label: e.label }); Object.assign(D, JSON.parse(e.before)); D.updated = new Date().toISOString();
      if (exp) { /* an experiment stays in memory */ } else if (local) { await localSave(); markDirty(); } else if (!demo) { const w = await handle.createWritable(); await w.write(serialize(D)); await w.close(); mtime = (await handle.getFile()).lastModified; }
      updUndoBtn(); setStatus(demo || exp ? `${dir === 'undo' ? 'Undid' : 'Redid'} — ${exp ? 'experiment' : 'sample'}, not saved` : `${dir === 'undo' ? 'Undid' : 'Redid'} ${e.label} ✓`); render();
    } catch (err) { setStatus(err.message, true); }
  });
}
document.addEventListener('keydown', e => { // Ctrl+Z / Ctrl+Y outside text fields (inside them, the browser undoes your typing)
  if (!(e.ctrlKey || e.metaKey) || e.altKey || !D) return; const k = e.key.toLowerCase();
  if (k !== 'z' && k !== 'y') return; const a = document.activeElement; if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
  e.preventDefault(); undoRedo(k === 'y' || e.shiftKey ? 'redo' : 'undo');
});
/* every edit changes the data and writes the JSON file straight away */
function commit(fn, { redraw = true, undo = true } = {}) {
  queue = queue.then(async () => {
    if (viewOnly) { // look-only: view choices (sorting, columns, which items show) work in memory; real edits are refused
      if (undo) { setStatus('Read-only here — open the file in Chrome or Edge on a computer to change it.', true); render(); return; }
      try { fn(D); if (redraw) render(); } catch (err) { setStatus(err.message, true); }
      return;
    }
    if (demo || exp) { // sample data, or an experiment: changes live only in memory
      try { const b = undo ? snap() : '', n0 = D.transactions.length; fn(D); track(b, n0, undo); setStatus(exp ? 'Experiment — not saved' : 'Sample — not saved'); if (redraw) render(); } catch (err) { setStatus(err.message, true); render(); }
      return;
    }
    if (local) { // kept in this browser's storage
      try { const b = undo ? snap() : '', n0 = D.transactions.length; fn(D); track(b, n0, undo); D.updated = new Date().toISOString(); await localSave(); markDirty(); setStatus('Saved on this device'); if (redraw) render(); }
      catch (err) { setStatus(err.message, true); try { const t = await kv('readonly', st => st.get('localdata')); if (t) D = parseData(t); } catch {} render(); }
      return;
    }
    if (!handle) return;
    try {
      setStatus('Saving…');
      const f = await handle.getFile(); if (f.lastModified !== mtime) { D = parseData(await f.text()); clearUndo(); } // someone else changed it: start from theirs
      const b = undo ? snap() : '', n0 = D.transactions.length; fn(D); track(b, n0, undo); D.updated = new Date().toISOString();
      const w = await handle.createWritable(); await w.write(serialize(D)); await w.close();
      mtime = (await handle.getFile()).lastModified; setStatus('Saved');
      if (redraw) render();
    } catch (err) {
      setStatus(err.message, true);
      try { await reload(); } catch {} render();
    }
  });
  return queue;
}

/* experiment: try changes on a copy held in memory; nothing is written until you keep it */
function startExperiment() {
  if (!D || demo || viewOnly || exp) return;
  exp = snap(); clearUndo(); setStatus('Experimenting — nothing is saved'); render();
}
function endExperiment(keep) {
  if (!exp) return;
  const changed = snap() !== exp, where = local ? 'this device' : handle?.name || 'your data file';
  if (changed && !confirm(keep ? `Keep these changes and save them to ${where}?\n\nYou can undo them until you close the app.` : 'Discard everything you changed in this experiment?\n\nYour data goes back to exactly how it was.')) return;
  return (queue = queue.then(async () => {
    try {
      if (!keep || !changed) { if (changed) Object.assign(D, JSON.parse(exp)); exp = null; clearUndo(); closeCard(); setStatus(changed ? 'Experiment discarded — your data is as it was' : 'Experiment ended — nothing changed'); return render(); }
      if (!local) { const f = await handle.getFile(); if (f.lastModified !== mtime && !confirm('The data file was changed somewhere else while you were experimenting. Keeping will replace those changes. Keep anyway?')) return; }
      D.updated = new Date().toISOString();
      if (local) { await localSave(); markDirty(); } else { const w = await handle.createWritable(); await w.write(serialize(D)); await w.close(); mtime = (await handle.getFile()).lastModified; }
      exp = null; setStatus(local ? 'Saved on this device' : 'Saved'); render();
    } catch (err) { setStatus(err.message, true); }
  }));
}
window.addEventListener('beforeunload', e => { if (exp && snap() !== exp) { e.preventDefault(); e.returnValue = ''; } }); // closing the tab would lose the experiment
document.addEventListener('click', e => { const id = e.target.id; if (id === 'expstart') startExperiment(); else if (id === 'expyes') endExperiment(true); else if (id === 'expno') endExperiment(false); });

/* export: write the transactions into an Excel workbook (pivots, charts etc. in it are left alone) */
async function exportXlsx() {
  if (exp) throw new Error('Finish or discard the experiment first — the export would hold changes you are only trying out.');
  if (local) throw new Error('Excel export needs Chrome or Edge on a computer — use Export a backup here.');
  const target = await showSaveFilePicker({ suggestedName: 'Budget Creation.xlsx', types: XLSX_TYPE }); // first, while the click is fresh
  setStatus('Exporting…');
  let base = null;
  try { const f = await target.getFile(); if (f.size) { await Workbook.load(f); base = f; } } catch {} // picked an existing workbook: patch what's in it now
  if (!base) { const t = await kv('readonly', s => s.get('template')); if (!t) throw new Error('No Excel template stored. Import a workbook first, or export onto your existing workbook.'); base = new Blob([t]); }
  const wb = await Workbook.load(base); await wb.replaceTransactions(D.transactions.map(t => (t.parts || []).length ? { ...t, notes: [t.notes, 'Split: ' + t.parts.map(p => `${p.desc || 'line'} ${money(p.amt)}`).join('; ')].filter(Boolean).join(' | ') } : t)); // one row per bank charge; any split is spelled out in Notes
  const w = await target.createWritable(); await w.write(await wb.toBytes()); await w.close();
  setStatus('Exported ✓ — in Excel use Data → Refresh All');
}

/* ───────── table helpers: fixed, draggable column widths + spreadsheet-style keys ───────── */
const TABLES = { // [id, label, default width]
  rec: [['dueDay', 'Due', 135], ['name', 'Name', 150], ['group', 'Group', 110], ['repeats', 'Repeats', 92], ['monthly', 'Monthly', 120], ['last', 'Last charge', 160], ['next', 'Next charge', 100], ['url', 'Pay link', 100], ['active', 'Active', 50], ['view', 'Charges', 76], ['del', '', 36]],
};
const savedWidths = key => { try { const m = JSON.parse(localStorage.getItem('cw:' + key)); return m && !Array.isArray(m) ? m : {}; } catch { return {}; } };
function tableHtml(key, bodyId, cols, sort, fit) { // sort (optional) = { k, dir } makes the headers clickable · fit = the columns share the window's width instead of having a fixed one (so the page never scrolls sideways)
  const saved = savedWidths(key), w = c => saved[c[0]] || c[2], total = cols.reduce((a, c) => a + w(c), 0);
  return `<div class="wrap"><table data-key="${key}"${fit ? ' data-fit="1"' : ''} style="width:${fit ? '100%' : total + 'px'}"><colgroup>${cols.map(c => `<col data-k="${c[0]}" data-dw="${c[2]}" style="width:${fit ? (w(c) / total * 100).toFixed(3) + '%' : w(c) + 'px'}">`).join('')}</colgroup><thead><tr>${cols.map(c => `<th${sort && !['open', 'sel', 'del', 'view'].includes(c[0]) ? ` data-k="${c[0]}" class="sortable" title="Click to sort"` : ''}>${c[1]}${sort && sort.k === c[0] ? (sort.dir > 0 ? ' ▲' : ' ▼') : ''}<i class="rz" title="Drag to resize · double-click to reset"></i></th>`).join('')}</tr></thead><tbody id="${bodyId}"></tbody></table></div>`;
}
function setColWidth(table, i, w, save = true) {
  const cols = [...table.querySelectorAll('col')], ths = [...table.querySelectorAll('thead th')];
  if (table.dataset.fit) { // columns share the window: work in proportions, and keep the whole row's widths so the others don't jump
    const px = cols.map((c, j) => (j === i ? w : ths[j].offsetWidth)), tot = px.reduce((a, b) => a + b, 0);
    cols.forEach((c, j) => { c.style.width = (px[j] / tot * 100).toFixed(3) + '%'; });
    if (save) try { const m = {}; cols.forEach((c, j) => { m[c.dataset.k] = Math.round(px[j]); }); localStorage.setItem('cw:' + table.dataset.key, JSON.stringify(m)); } catch {}
    return;
  }
  cols[i].style.width = w + 'px';
  table.style.width = cols.reduce((a, c) => a + parseFloat(c.style.width), 0) + 'px';
  if (save) try { const m = savedWidths(table.dataset.key); m[cols[i].dataset.k] = w; localStorage.setItem('cw:' + table.dataset.key, JSON.stringify(m)); } catch {}
}
document.addEventListener('pointerdown', e => {
  const h = e.target.closest?.('.rz'); if (!h) return; e.preventDefault();
  const th = h.parentElement, table = th.closest('table'), i = [...th.parentElement.children].indexOf(th), x0 = e.clientX, w0 = th.offsetWidth;
  const move = ev => setColWidth(table, i, Math.max(50, w0 + ev.clientX - x0), false);
  const up = ev => { removeEventListener('pointermove', move); setColWidth(table, i, Math.max(50, w0 + ev.clientX - x0)); };
  addEventListener('pointermove', move); addEventListener('pointerup', up, { once: true });
});
document.addEventListener('dblclick', e => {
  const h = e.target.closest?.('.rz'); if (!h) return; const th = h.parentElement, table = th.closest('table'), i = [...th.parentElement.children].indexOf(th);
  setColWidth(table, i, +table.querySelectorAll('col')[i].dataset.dw);
});
function cellKeys(tb) { // click selects text · Enter = save & go down (Shift+Enter up) · Esc = undo
  tb.addEventListener('focusin', e => { const el = e.target; if (!el.dataset?.f) return; el._orig = el.type === 'checkbox' ? el.checked : el.value; if (el.tagName === 'INPUT' && ['text', 'number'].includes(el.type)) el.select(); });
  tb.addEventListener('keydown', e => {
    const el = e.target; if (!el.dataset?.f) return;
    if (e.key === 'Escape') { if (el._orig === undefined) return el.blur(); if (el.type === 'checkbox') el.checked = el._orig; else el.value = el._orig; el.blur(); }
    else if (e.key === 'Enter' && el.tagName !== 'SELECT' && !e.isComposing) {
      e.preventDefault(); let next = el.closest('tr'); do { next = e.shiftKey ? next.previousElementSibling : next.nextElementSibling; } while (next && !next.dataset.id); // skip group header rows
      el.blur(); next?.querySelector(`[data-f="${el.dataset.f}"]`)?.focus();
    }
  });
}
const flash = (el, p) => p.then(() => { if (el.isConnected && !$('#status').classList.contains('err')) { el.classList.add('saved'); setTimeout(() => el.classList.remove('saved'), 900); } });

/* ───────── render / navigation ───────── */
function render() {
  if (!D) return;
  document.body.classList.remove('gate'); $('#nav').hidden = false; $('#printbtn').hidden = false; queueMicrotask(printHead); $('#demobar').hidden = !demo; $('#expbar').hidden = !exp; $('#robar').hidden = !viewOnly; document.body.classList.toggle('ro', viewOnly); document.body.classList.toggle('local', local && !demo);
  { const lb = $('#localbar'); lb.hidden = !local || demo || !!exp; if (!lb.hidden) { lb.className = 'demobar' + (localWarn() ? ' warn' : ''); lb.innerHTML = localBarHtml(); } $('#fab').hidden = viewOnly || view === 'settings'; }
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  try { sessionStorage.setItem('view', view); sessionStorage.setItem('filters', JSON.stringify(F)); } catch {}
  const a = document.activeElement, tr = a?.closest?.('#view tr'), key = tr && a.dataset?.f ? [tr.dataset.id, a.dataset.f] : null; // keep focus across redraws
  (view === 'settings' ? vSettings : view === 'year' ? vYear : view === 'dashboard' ? vDashboard : view === 'recurring' ? vRecurring : view === 'trends' ? vTrends : view === 'owed' ? vOwed : vTransactions)();
  if (key) $(`#view tr[data-id="${key[0]}"] [data-f="${key[1]}"]`)?.focus();
  if (cardId != null) { if (view === 'transactions' || view === 'owed') renderCard(); else closeCard(); } // an open card follows the data
  if (viewOnly && (view === 'recurring' || view === 'settings')) document.querySelectorAll('#view input,#view select,#view textarea').forEach(x => { if (!/^(showoff|rview|shide|sauto|sthe|expall|colall|rq|rrep|tmode|fut|recdel)$/.test(x.id)) x.disabled = true; }); // nothing to type into when you can only look
  fitTable();
}
function fitTable() { // the table scrolls on its own inside the window, so size it to what's left of the window — otherwise the page and the table both scroll, and the wheel jumps between them
  const w = document.querySelector('#view > .wrap'); if (!w) return; if (innerWidth <= 700) { w.style.maxHeight = ''; return; } /* on a phone the page itself scrolls */ w.style.maxHeight = 'none';
  const over = document.documentElement.scrollHeight - innerHeight; w.style.maxHeight = over > 0 ? Math.max(240, w.offsetHeight - over - 2) + 'px' : 'none';
}
addEventListener('resize', () => fitTable());
$('#nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { closeCard(); view = b.dataset.view; if (view === 'transactions') F.rec = ''; /* the tab shows everything; only Recurring → View filters */ if (view === 'recurring') { recOrder = null; recDel = false; } render(); } });

/* ───────── transactions: a compact list; click a row for its card ───────── */
const DEFAULT_COLS = ['date', 'desc', 'cat', 'amt', 'from'], LOCKED = ['desc', 'amt'];
const txnSel = (list, f) => t => comboHtml(f, f, t[f]);
const TXN_COLS = { // what each optional column shows (read) and how it edits (edit)
  date: { h: 'Date', w: 115, read: t => fmt(t.date), edit: t => `<input type="date" data-f="date" value="${t.date}">` },
  desc: { h: 'Description', w: 340, read: t => esc(t.desc) + (t.date > today() ? ' <span class="chip" title="Dated in the future — counted in your totals unless you turn that off (Dashboard or Settings)">upcoming</span>' : '') + (t.pair != null ? ' <span class="chip dupchip pairchip" title="One side of a transfer between your accounts — left out of spending and income">⇄</span>' : '') + (DUPS.has(t.id) ? ' <span class="chip dupchip" title="Same amount and description as another transaction, on the same day or up to 2 days apart">dup?</span>' : '') + tagsOf(t).slice(0, 3).map(g => ` <span class="chip tagchip" data-tag="${esc(g)}" title="Show only ${esc(g)}">${esc(g)}</span>`).join('') + ((t.parts || []).length ? ` <span class="chip" title="Split into ${t.parts.length} line items">÷${t.parts.length}</span>` : ''), edit: t => `<input data-f="desc" value="${esc(t.desc)}" title="${esc(t.desc)}">` },
  cat: { h: 'Category', w: 170, read: t => catTag(t.cat), edit: txnSel(() => D.lists.categories, 'cat') },
  amt: { h: 'Amount', w: 120, num: true, read: t => `<span class="${t.amt < 0 ? 'neg' : 'pos'}">${money(t.amt)}</span>`, edit: t => `<input type="number" step="0.01" data-f="amt" class="num${t.amt < 0 ? ' neg' : ' pos'}" value="${t.amt ?? ''}">` },
  from: { h: 'From', w: 140, read: t => esc(t.from), edit: txnSel(() => D.lists.accounts, 'from') },
  to: { h: 'To', w: 140, read: t => esc(t.to), edit: txnSel(() => D.lists.accounts, 'to') },
  split: { h: 'Split with', w: 150, read: t => esc(splitNames(t)), edit: t => esc(splitNames(t)) },
  rec: { h: 'Recurring', w: 190, read: t => esc(t.rec), edit: txnSel(() => recNames(), 'rec') },
  notes: { h: 'Notes', w: 240, read: t => esc(String(t.notes ?? '').replace(/\s+/g, ' ')), edit: t => `<input data-f="notes" value="${esc(t.notes)}">` },
};
const CAT_COLORS = [['Red', '#e5484d'], ['Orange', '#f76b15'], ['Amber', '#ffb300'], ['Green', '#30a46c'], ['Teal', '#12a594'], ['Blue', '#3e63dd'], ['Purple', '#8e4ec6'], ['Pink', '#d6409f'], ['Gray', '#8b8d98']];
const catStyle = c => D?.settings?.catStyle?.[c] || null;
const catTag = c => { const s = catStyle(c) || {}; return (/^#[0-9a-f]{6}$/i.test(s.color || '') ? `<i class="cdot" style="background:${s.color}"></i>` : '') + (s.icon ? `<span class="cicon">${esc(s.icon)}</span>` : '') + esc(c); }; // a category's name with its color dot and icon, if you gave it any
const splitNames = t => [...new Set([t, ...(t.parts || [])].filter(o => o.split).map(o => whoName(D, o.split.who)))].join(', ');
const txnCols = () => { const s = D.settings?.txnColumns, keys = Array.isArray(s) ? s.filter(k => TXN_COLS[k]) : [...DEFAULT_COLS]; for (const k of LOCKED) if (!keys.includes(k)) keys.push(k); return Object.keys(TXN_COLS).filter(k => keys.includes(k)); };
const txnEdit = () => !viewOnly && !!D.settings?.txnEdit; // (never, when you can only look)
const txnSort = () => { const s = D.settings?.txnSort; return s && (TXN_COLS[s.k] || s.k === 'counted') && (s.dir === 1 || s.dir === -1) ? s : { k: 'date', dir: -1 }; };
const txnCmp = () => { // empty values always sort last
  const { k, dir } = txnSort(), val = t => k === 'counted' ? countedParts(t, F.rec)?.kept : k === 'amt' ? t.amt : k === 'split' ? splitNames(t).toLowerCase() : String(t[k] ?? '').toLowerCase();
  const tie = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id); // equal values: newest first
  return (a, b) => { const x = val(a), y = val(b), xe = x == null || x === '', ye = y == null || y === ''; if (xe || ye) return xe === ye ? tie(a, b) : xe ? 1 : -1; const r = x < y ? -1 : x > y ? 1 : 0; return r ? r * dir : tie(a, b); };
};
const setSetting = (k, v) => commit(d => { d.settings = { ...(d.settings || {}), [k]: v }; }, { undo: false }); // view preferences aren't part of undo
const filterCount = () => [F.q, F.month, F.cat, F.from, F.kind, F.review, F.rec, F.split, F.dups, F.tag].filter(Boolean).length;
const filtersOn = () => filterCount() > 0, clrLabel = () => `✕ Clear filters (${filterCount()})`;
const splitOk = t => { // the Transactions split filter
  const set = selOf(F.split); if (!set) return true; const os = [t, ...(t.parts || [])].filter(o => o.split);
  if (set.has('any')) return os.length > 0; if (!os.length) return set.has('none'); return os.some(o => set.has('p' + o.split.who));
};
const tagsOf = t => { const m = String(t.notes ?? '').toLowerCase().match(/(?:^|[\s,;(])#[\p{L}\p{N}_-]{1,30}/gu) || []; return [...new Set(m.map(x => x.trim().replace(/^[,;(]/, '')).filter(x => !/^#\d+$/.test(x)))]; }; // a tag is a #word in the notes (so “Order #1234” isn't one)
const tagCounts = () => { const n = {}; for (const t of D.transactions) for (const g of tagsOf(t)) n[g] = (n[g] || 0) + 1; return Object.entries(n).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); };
let DUPS = new Map(); // id → the group of transactions sharing a date, amount and description (the ones you haven't marked "not a duplicate")
const DUP_DAYS = 2, dayNo = d => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5);
function dupGroups() { // same amount and (same day: the same description) or (up to 2 days apart: the same first two words — a manual entry vs the bank's longer text)
  const by = new Map(), par = new Map(), out = new Map(), find = x => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
  for (const t of D.transactions) { if (t.dupOk || t.amt == null || !(t.desc || '').trim()) continue; par.set(t.id, t.id); t._dk = descKey(t.desc); t._dn = t.desc.trim().toLowerCase(); if (!by.has(t.amt)) by.set(t.amt, []); by.get(t.amt).push(t); }
  for (const a of by.values()) for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
    const x = a[i], y = a[j], gap = Math.abs(dayNo(x.date) - dayNo(y.date)); if (gap > DUP_DAYS) continue;
    if (gap === 0 ? x._dn === y._dn : (x._dk && x._dk === y._dk)) par.set(find(x.id), find(y.id));
  }
  const g = new Map(); for (const a of by.values()) for (const t of a) { const r = find(t.id); if (!g.has(r)) g.set(r, []); g.get(r).push(t); delete t._dk; delete t._dn; }
  for (const a of g.values()) if (a.length > 1) for (const t of a) out.set(t.id, a);
  return out;
}
const acctOff = t => !!D.settings?.acctOff?.[String(t.from || '').trim()]; // the From account is marked “Not in totals” (Settings › Accounts): its transactions stay in the list but aren't counted as spending or income
const txKind = t => ((t.parts || []).some(p => p.covers) || t.pair != null || acctOff(t) ? 'skip' : D.settings?.catKinds ? catKind(t.cat) : (t.amt || 0) > 0 ? 'income' : 'spend'); // what the Dashboard counts a transaction as: income, spending, or left out (a payback, a transfer, an Ignore category)
const tagOk = t => { const s = selOf(F.tag); if (!s) return true; const g = tagsOf(t); return g.length ? g.some(x => s.has(x)) : s.has('__none'); };
const futureOff = () => !!D.settings?.noFuture, skipFut = t => futureOff() && t.date > today(); // transactions dated after today count as expected, unless you switch that off
const futN = () => D.transactions.filter(t => t.date > today()).length;
const futHtml = () => (futN() || futureOff() ? `<label title="Transactions dated in the future (a scheduled bill, a prediction) are counted in the totals. Untick to leave them out."><input id="fut" type="checkbox"${futureOff() ? '' : ' checked'}> Include future-dated${futN() ? ` (${futN()})` : ''}</label>` : '');
document.addEventListener('change', e => { if (e.target.id === 'fut') setSetting('noFuture', !e.target.checked); });
const hasTag = t => !!t.rec || (t.parts || []).some(p => p.rec);
const REVIEW_WHY = 'A transaction needs review when its category is “Unknown”, or it is a Subscription or Bills & Utilities charge that isn’t tied to a recurring item yet. Give it a category or a recurring item and it drops off the list.';
const needsReview = t => t.cat === 'Unknown' || ((t.cat === 'Subscription' || t.cat === 'Bills & Utilities') && !hasTag(t) && !((t.amt || 0) > 0) && !(t.parts || []).some(p => p.covers)); // an untagged bill; money coming in (a roommate paying you back) isn't one
// what a transaction contributes to a recurring item: cost = everything tagged, kept = the part not excluded from the calculations
const countedParts = (t, name) => {
  const ps = t.parts || [], sum = a => round2(-a.reduce((s, p) => s + (p.amt || 0), 0));
  if (ps.length) { const m = ps.filter(p => p.rec === name); return m.length ? { cost: sum(m), kept: sum(m.filter(p => !p.excluded)) } : null; }
  if (t.rec !== name) return null; const cost = round2(-(t.amt || 0)); return { cost, kept: t.excluded ? 0 : cost };
};
const counted = (t, name) => countedParts(t, name)?.cost ?? null;
function countedCell(t) { // the "Counted" column on the filtered list, with a button to exclude / include the charge
  const cp = countedParts(t, F.rec), ex = round2(cp.cost - cp.kept), isEx = (t.parts || []).length ? t.parts.filter(p => p.rec === F.rec).every(p => p.excluded) : !!t.excluded;
  const txt = isEx ? `<span class="excl" title="Excluded from the calculations — still in the history">${money(cp.cost)}</span>` : ex ? `${money(cp.kept)} <span class="muted">+${money(ex)} excl.</span>` : money(cp.cost);
  return `<td class="t num">${txt} <button class="x" data-act="excl" title="${isEx ? 'Include in the calculations again' : 'Exclude from the calculations (keeps it in the history)'}">${isEx ? '↺' : '⊘'}</button></td>`;
}
function toggleExcluded(id) { // flip whether this charge (or, on a split charge, its lines for the filtered item) counts toward the item
  const name = F.rec; if (!name) return;
  commit(d => {
    const t = d.transactions.find(x => x.id === id); if (!t) throw new Error('That transaction no longer exists — reloaded.');
    const set = (o, on) => { if (on) o.excluded = true; else delete o.excluded; };
    if ((t.parts || []).length) { const ps = t.parts.filter(p => p.rec === name), on = !ps.every(p => p.excluded); ps.forEach(p => set(p, on)); } else set(t, !t.excluded);
  });
}
const partsSum = t => round2((t.parts || []).reduce((a, p) => a + (p.amt || 0), 0));
let showCols = false, cardId = null, cardIds = [], cardNew = null;
let selMode = false, selLast = null; const sel = new Set(); // Transactions: pick several rows to change at once

const msText = (all, n, picked) => (picked.length === n ? all : !picked.length ? 'None' : picked.length === 1 ? picked[0] : `${picked.length} of ${n}`);
function msHtml(key, all, opts, cur, tip) { // a drop-down of tick boxes: everything ticked = no filter; untick a few, or Clear all and tick the ones you want
  const sel = selOf(cur), list = opts.slice(); if (sel) for (const v of sel) if (!list.some(o => o.v === v)) list.push({ v, l: esc(v) });
  const on = list.filter(o => !sel || sel.has(o.v));
  return `<details class="ms${sel && on.length !== list.length ? ' on' : ''}" data-f="${key}" data-all="${esc(all)}"><summary${tip ? ` title="${esc(tip)}"` : ''}>${msText(esc(all), list.length, on.map(o => o.l))}</summary><div class="msp"><div class="msh"><button type="button" class="btn ghost sm" data-ms="all">Select all</button><button type="button" class="btn ghost sm" data-ms="none">Clear all</button></div>${list.map(o => `<label><input type="checkbox" value="${esc(o.v)}"${!sel || sel.has(o.v) ? ' checked' : ''}> <span>${o.l}</span></label>`).join('')}</div></details>`;
}
function msApply(ms, redraw) {
  const ins = [...ms.querySelectorAll('input')], on = ins.filter(i => i.checked); F[ms.dataset.f] = on.length === ins.length ? '' : on.map(i => i.value);
  ms.querySelector('summary').innerHTML = msText(esc(ms.dataset.all), ins.length, on.map(i => i.nextElementSibling.innerHTML)); ms.classList.toggle('on', on.length !== ins.length); redraw();
}
document.addEventListener('mousedown', e => { for (const d of document.querySelectorAll('details.ms[open]')) if (!d.contains(e.target)) d.open = false; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') for (const d of document.querySelectorAll('details.ms[open]')) { d.open = false; e.stopPropagation(); } }, true);
const DPRE = [['today', 'Today'], ['yesterday', 'Yesterday'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['90d', 'Last 90 days'], ['thismonth', 'This month'], ['lastmonth', 'Last month'], ['thisyear', 'This year'], ['lastyear', 'Last year']];
const isRange = v => typeof v === 'string' && v.startsWith('r:');
function rangeBounds(tok) { // a range token → [from, to] (inclusive; '' = open). Presets stay relative to today
  const T = today(), y = +T.slice(0, 4), m = +T.slice(5, 7), pad = n => String(n).padStart(2, '0'), eom = (yy, mm) => toISO(new Date(yy, mm, 0));
  switch (tok) {
    case 'today': return [T, T]; case 'yesterday': { const d = shiftDay(T, -1, 'd'); return [d, d]; }
    case '7d': return [shiftDay(T, -6, 'd'), T]; case '30d': return [shiftDay(T, -29, 'd'), T]; case '90d': return [shiftDay(T, -89, 'd'), T];
    case 'thismonth': return [`${y}-${pad(m)}-01`, eom(y, m)]; case 'lastmonth': { const d = new Date(y, m - 2, 1); return [toISO(d), eom(d.getFullYear(), d.getMonth() + 1)]; }
    case 'thisyear': return [`${y}-01-01`, `${y}-12-31`]; case 'lastyear': return [`${y - 1}-01-01`, `${y - 1}-12-31`];
    default: { const [a, b] = tok.split('..'); return [a || '', b || '']; }
  }
}
const monthOk = t => { if (isRange(F.month)) { const [a, b] = rangeBounds(F.month.slice(2)); return (!a || t.date >= a) && (!b || t.date <= b); } return inSel(F.month, t.date.slice(0, 7)); };
function dflText() { // the filter's label
  if (isRange(F.month)) { const k = F.month.slice(2), p = DPRE.find(x => x[0] === k); if (p) return p[1]; const [a, b] = rangeBounds(k); return a && b ? `${fmt(a)} – ${fmt(b)}` : a ? `From ${fmt(a)}` : b ? `Until ${fmt(b)}` : 'All dates'; }
  const set = selOf(F.month); return !set ? 'All dates' : set.size === 1 ? [...set][0] : `${set.size} months`;
}
function dflHtml(months) {
  const rg = isRange(F.month), tok = rg ? F.month.slice(2) : '', [a, b] = rg ? rangeBounds(tok) : ['', ''], set = rg ? null : selOf(F.month);
  return `<details class="ms dfl${F.month && !(Array.isArray(F.month) && F.month.length === months.length) ? ' on' : ''}"><summary title="Dates to show: a quick range, exact or typed dates, or whole months">${esc(dflText())}</summary><div class="msp dpanel">
    <div class="dpre"><button type="button" class="btn ghost sm${F.month ? '' : ' on'}" data-dpre="">Any time</button>${DPRE.map(([k, l]) => `<button type="button" class="btn ghost sm${tok === k ? ' on' : ''}" data-dpre="${k}">${l}</button>`).join('')}</div>
    <div class="dcust"><span class="lbl">Or a range — pick the days, or type them (3 days ago, last fri, dec 5, 12/5)</span><div class="dpair"><label>From<input type="date" id="dfrom" value="${a}"></label><label>To<input type="date" id="dto" value="${b}"></label></div></div>
    <details class="dmon"><summary>Pick months</summary><div class="dmons">${months.map(m => `<label><input type="checkbox" data-mon value="${m}"${!rg && (!set || set.has(m)) ? ' checked' : ''}> ${m}</label>`).join('')}</div></details></div></details>`;
}
function dflSync(el, months) { // keep the label and the boxes in step with the filter
  el.querySelector('summary').textContent = dflText(); const rg = isRange(F.month), tok = rg ? F.month.slice(2) : '', [a, b] = rg ? rangeBounds(tok) : ['', ''], set = rg ? null : selOf(F.month);
  el.classList.toggle('on', !!F.month && !(Array.isArray(F.month) && F.month.length === months.length));
  for (const x of el.querySelectorAll('[data-dpre]')) x.classList.toggle('on', x.dataset.dpre === tok);
  for (const [id, v] of [['dfrom', a], ['dto', b]]) { const i = el.querySelector('#' + id); if (i && document.activeElement !== i && i.value !== v) i.value = v; }
  for (const x of el.querySelectorAll('[data-mon]')) x.checked = !rg && (!set || set.has(x.value));
}
/* ───────── group by: pick a column (or right-click its heading) and the list folds into groups you can open ───────── */
const GROUPABLE = ['date', 'month', 'desc', 'cat', 'amt', 'from', 'to', 'split', 'rec', 'notes'];
const GLABEL = k => (k === 'month' ? 'Month' : TXN_COLS[k]?.h || k);
let TG = [], TGopen = new Set(), TGtree = null; // the columns grouped by, which groups are open, and the groups as last drawn
try { const g = JSON.parse(sessionStorage.getItem('txngroup')); if (g && Array.isArray(g.by)) { TG = g.by.filter(k => GROUPABLE.includes(k)); TGopen = new Set((g.open || []).map(String)); } } catch {}
const saveTG = () => { try { sessionStorage.setItem('txngroup', JSON.stringify({ by: TG, open: [...TGopen] })); } catch {} };
const gRaw = (t, k) => (k === 'month' ? t.date.slice(0, 7) : k === 'amt' ? (t.amt == null ? '' : String(t.amt)) : k === 'split' ? splitNames(t) : String(t[k] ?? '').trim());
const GNONE = { desc: '(No description)', from: '(Blank)', to: '(Blank)', split: 'Not split', rec: 'No recurring item', notes: '(No notes)', date: '(No date)', month: '(No date)', amt: '(No amount)', cat: '(No category)' };
const gLabel = (k, raw) => (!raw ? GNONE[k] : k === 'month' ? monthName(raw) : k === 'date' ? fmt(raw) : k === 'amt' ? money(+raw) : k === 'cat' ? catTag(raw) : esc(raw));
function groupRows(rows, keys, path = '') { // → [{ k, raw, id, rows, kids? }]: dates newest first, everything else A→Z, empty last; rows keep the list's order inside each group
  const k = keys[0], by = new Map();
  for (const t of rows) { const raw = gRaw(t, k), id = raw.toLowerCase(); if (!by.has(id)) by.set(id, { k, raw, id: path + '␞' + k + ':' + id, rows: [] }); by.get(id).rows.push(t); }
  const list = [...by.values()], dir = k === 'date' || k === 'month' ? -1 : 1;
  list.sort((a, b) => (!a.raw || !b.raw ? (a.raw ? -1 : b.raw ? 1 : 0) : (k === 'amt' ? +a.raw - +b.raw : a.raw.localeCompare(b.raw, undefined, { sensitivity: 'base', numeric: true })) * dir));
  if (keys.length > 1) for (const g of list) g.kids = groupRows(g.rows, keys.slice(1), g.id);
  return list;
}
const gRails = n => { const L = Array.from({ length: n }, (_, i) => i); return `--rails:${L.map(i => `linear-gradient(var(--g${i % 3}),var(--g${i % 3}))`).join(',')};--rpos:${L.map(i => 6 + i * 20 + 'px 0').join(',')};--rsz:${L.map(() => '4px 100%').join(',')}`; }; // one vertical bar per level of grouping above (or at) a row
const gFlat = list => list.flatMap(g => (g.kids ? gFlat(g.kids) : g.rows.map(t => t.id)));
const gAll = list => (list || []).flatMap(g => [g.id, ...(g.kids ? gAll(g.kids) : [])]);
const txnRow = (t, cols, edit, lv) => `<tr data-id="${t.id}" class="${edit ? '' : 'row'}${needsReview(t) ? ' review' : ''}${DUPS.has(t.id) ? ' dupr' : ''}${t.date > today() ? ' fut' : ''}${sel.has(t.id) ? ' sel' : ''}${lv != null ? ' ing' : ''}"${lv != null ? ` style="--lv:${lv};${gRails(lv)}"` : ''}${DUPS.has(t.id) ? ' title="Possible duplicate — open it to keep one, or say it isn\'t"' : ''}${edit ? '' : ' tabindex="0"'}>`
  + (selMode ? `<td class="c"><input type="checkbox" data-sel="${t.id}"${sel.has(t.id) ? ' checked' : ''}></td>` : '')
  + cols.map(k => edit ? `<td>${TXN_COLS[k].edit(t)}</td>` : `<td class="t c-${k}${TXN_COLS[k].num ? ' num' : ''}">${TXN_COLS[k].read(t)}</td>`).join('')
  + (F.rec ? countedCell(t) : '')
  + `<td class="c">${edit && DUPS.has(t.id) ? '<span class="dupmark" title="Possible duplicate">dup?</span>' : ''}<button class="x" data-act="open" title="Open">›</button></td></tr>`;
function groupHtml(list, lvl, ctx) { // ctx: { cols, edit, ai (the Amount column), left (rows still allowed), cut }
  let h = '';
  for (const g of list) {
    const open = TGopen.has(g.id), n = g.rows.length, tot = round2(g.rows.reduce((a, t) => a + (acctOff(t) ? 0 : t.amt || 0), 0));
    h += `<tr class="tgrow${open ? ' open' : ''}" data-lv="${lvl}" style="${gRails(lvl + 1)}" data-gk="${esc(g.id)}" tabindex="0" title="${open ? 'Click to fold' : 'Click to open'}"><td class="t c-desc" colspan="${ctx.ai + (selMode ? 1 : 0)}"><span class="gh" style="padding-left:${lvl * 20 + 10}px"><span class="caret">${open ? '▾' : '▸'}</span><b>${gLabel(g.k, g.raw)}</b><span class="muted">${n} transaction${n === 1 ? '' : 's'}</span></span></td><td class="t c-amt num"><b class="${tot < 0 ? 'neg' : 'pos'}">${money(tot)}</b></td><td class="t muted" colspan="${ctx.cols.length - ctx.ai - 1 + (F.rec ? 1 : 0) + 1}">${n > 1 ? `average ${money(round2(tot / n))}` : ''}</td></tr>`;
    if (open) h += g.kids ? groupHtml(g.kids, lvl + 1, ctx) : g.rows.map(t => { if (ctx.left <= 0) { ctx.cut = true; return ''; } ctx.left--; return txnRow(t, ctx.cols, ctx.edit, lvl + 1); }).join('');
  }
  return h;
}
const gbarHtml = () => `<div class="bar gbar" id="gbar"><span class="muted">Grouped by</span>${TG.map(k => `<span class="chip filt">${GLABEL(k)} <button class="x" data-ungroup="${k}" title="Stop grouping by ${GLABEL(k)}">✕</button></span>`).join(' › ')}<button class="btn ghost sm" data-gx="open">Open all</button><button class="btn ghost sm" data-gx="fold">Fold all</button><button class="btn ghost sm" data-gx="clear">Ungroup</button></div>`;
function toggleGroup(id) { if (TGopen.has(id)) TGopen.delete(id); else TGopen.add(id); saveTG(); body(); }
function addGroup(k) { if (!k || !GROUPABLE.includes(k) || TG.includes(k)) return; TG.push(k); TGopen.clear(); saveTG(); closeThMenu(); render(); }
function dropGroup(k) { TG = TG.filter(x => x !== k); TGopen.clear(); saveTG(); closeThMenu(); render(); }
let thm = null; // the right-click menu on a column heading
function closeThMenu() { thm?.remove(); thm = null; }
document.addEventListener('contextmenu', e => {
  const th = e.target.closest?.('table[data-key=txn] th'), k = th?.dataset.k; if (!k || !GROUPABLE.includes(k)) return closeThMenu();
  e.preventDefault(); closeThMenu();
  const ks = k === 'date' ? ['date', 'month'] : [k];
  thm = document.createElement('div'); thm.className = 'ctxmenu'; thm.setAttribute('role', 'menu');
  thm.innerHTML = ks.map(x => TG.includes(x) ? `<button data-gm="drop:${x}">Stop grouping by ${x === 'date' ? 'Date' : GLABEL(x)}</button>` : `<button data-gm="add:${x}">Group by ${x === 'date' ? 'Date (each day)' : GLABEL(x)}</button>`).join('') + (TG.length ? '<button data-gm="clear">Clear all grouping</button>' : '');
  document.body.append(thm); thm.style.left = Math.max(6, Math.min(e.clientX, innerWidth - thm.offsetWidth - 6)) + 'px'; thm.style.top = Math.max(6, Math.min(e.clientY, innerHeight - thm.offsetHeight - 6)) + 'px';
});
document.addEventListener('click', e => {
  const b = e.target.closest?.('.ctxmenu [data-gm]'); if (!b) return closeThMenu(); const [a, x] = b.dataset.gm.split(':');
  if (a === 'add') addGroup(x); else if (a === 'drop') dropGroup(x); else { TG = []; TGopen.clear(); saveTG(); closeThMenu(); render(); }
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && thm) { closeThMenu(); e.stopPropagation(); } }, true);
addEventListener('resize', closeThMenu);
function vTransactions() {
  if (F.rec && !D.recurring.some(r => r.name === F.rec)) F.rec = ''; // the item was renamed or deleted
  DUPS = dupGroups(); const XN = transferPairs().length, TAGS = tagCounts(), months = [...new Set(D.transactions.map(t => t.date.slice(0, 7)))].sort().reverse(), cols = txnCols();
  $('#view').innerHTML = `
  <div class="bar">
    <button class="btn" id="add" title="Add a transaction (press N)">+ Add</button>
    ${(D.settings?.templates || []).length ? `<select id="tpl" title="Add a transaction from a template"><option value="">From template…</option>${D.settings.templates.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>` : ''}
    <input id="q" type="search" placeholder="Search…" value="${esc(F.q)}">
    <button class="btn clr" id="clrall" title="Clear every filter and the search"${filtersOn() ? '' : ' hidden'}>${clrLabel()}</button>
    ${dflHtml(months)}
    ${msHtml('cat', 'All categories', [{ v: '__none', l: '(No category)' }, ...[...new Set([...D.lists.categories, ...D.transactions.map(t => t.cat).filter(Boolean)])].map(c => ({ v: c, l: catTag(c) }))], F.cat, 'Categories to show')}
    ${msHtml('from', 'From: any', [{ v: '__none', l: '(Blank)' }, ...[...new Set([...(D.lists.accounts || []), ...D.transactions.map(t => t.from).filter(Boolean)])].map(a => ({ v: a, l: esc(a) }))], F.from, 'Accounts the money came from')}
    ${msHtml('split', 'Split: all', [{ v: 'none', l: 'Not split' }, ...peopleList().map(p => ({ v: 'p' + p.id, l: 'With ' + esc(p.name) }))], F.split === 'any' ? peopleList().map(p => 'p' + p.id) : F.split, 'Show charges split with certain people, or not split')}
    <select id="fkind" class="${F.kind ? 'on' : ''}" title="Income, spending, or what is left out of both (what each category means is set in Dashboard → Categories)"><option value="">Type: all</option><option value="income"${F.kind === 'income' ? ' selected' : ''}>Income</option><option value="spend"${F.kind === 'spend' ? ' selected' : ''}>Spending</option><option value="skip"${F.kind === 'skip' ? ' selected' : ''}>Ignored (transfers, paybacks)</option></select>
    <label title="${esc(REVIEW_WHY)}"><input id="fr" type="checkbox"${F.review ? ' checked' : ''}> Needs review</label>
    ${TAGS.length || F.tag ? msHtml('tag', 'All tags', [{ v: '__none', l: '(No tag)' }, ...TAGS.map(([g, n]) => ({ v: g, l: `${esc(g)} (${n})` }))], F.tag, 'Show transactions with certain #tags (type #tags in a transaction\'s notes)') : ''}
    ${DUPS.size || F.dups ? `<label title="Transactions with the same amount and description as another, on the same day or up to 2 days apart"><input id="fd" type="checkbox"${F.dups ? ' checked' : ''}> Duplicates <span class="muted">(${DUPS.size})</span></label>` : ''}
    ${DUPS.size ? `<button class="btn ghost" id="dupbtn" title="Go through the possible duplicates one set at a time: keep one, or say they aren't duplicates">Review duplicates…</button>` : ''}
    ${F.rec ? `<span class="chip filt" title="Showing only the charges counted toward this recurring item">Recurring: <b>${esc(F.rec)}</b> <button class="x" id="clrrec" title="Show all transactions">✕</button></span><button class="btn ghost" id="backrec">‹ Recurring</button>` : ''}
    ${XN ? `<button class="btn ghost" id="xferbtn" title="Match the two sides of transfers between your accounts">Transfers (${XN})</button>` : ''}
    ${D.transactions.some(uncat) ? `<button class="btn ghost" id="inboxbtn" title="Sort the transactions with no category, one at a time">Inbox (${D.transactions.filter(uncat).length})</button>` : ''}
    <button class="btn ghost" id="impbtn" title="Import transactions from a bank CSV file">Import…</button>
    <button class="btn ghost${selMode ? ' on' : ''}" id="selmode" title="Pick several transactions to change or delete at once">${selMode ? 'Done selecting' : 'Select'}</button>
    <button class="btn ghost" id="cols">Columns</button>
    <select id="gby" title="Group the list by a column — or right-click a column heading"><option value="">Group by…</option>${GROUPABLE.filter(k => !TG.includes(k)).map(k => `<option value="${k}">${GLABEL(k)}</option>`).join('')}</select>
    <label title="Turn the list into editable cells"><input id="editmode" type="checkbox"${txnEdit() ? ' checked' : ''}> Edit in table</label>
    <span class="sum" id="sum"></span>
  </div>
  ${TG.length ? gbarHtml() : ''}
  ${selMode ? bulkHtml() : ''}
  ${showCols ? `<div class="panel pop" id="colpanel"><button class="x popx" data-act="popclose" title="Close (Esc)">✕</button><b>Show columns</b> <span class="muted">— saved with your data</span><div class="chks">${Object.keys(TXN_COLS).map(k => `<label class="chk"><input type="checkbox" data-col="${k}"${cols.includes(k) ? ' checked' : ''}${LOCKED.includes(k) ? ' disabled' : ''}> ${TXN_COLS[k].h}</label>`).join('')}</div></div>` : ''}
  ${tableHtml('txn', 'tb', [...(selMode ? [['sel', '<input type="checkbox" id="selall" title="Select everything shown">', 34]] : []), ...cols.map(k => [k, TXN_COLS[k].h, TXN_COLS[k].w]), ...(F.rec ? [['counted', 'Counted', 150]] : []), ['open', '', txnEdit() ? 64 : 44]], txnSort())}
  <p class="muted" id="more"></p>`;
  const redraw = () => { F.q = $('#q').value; F.review = $('#fr').checked; F.dups = !!$('#fd')?.checked; F.kind = $('#fkind').value; $('#fkind').classList.toggle('on', !!F.kind); F.limit = 300; $('#clrall').hidden = !filtersOn(); $('#clrall').textContent = clrLabel(); try { sessionStorage.setItem('filters', JSON.stringify(F)); } catch {} body(); };
  ['#q', '#fr', '#fd', '#fkind'].forEach(s => $(s)?.addEventListener('input', redraw));
  { const bar = $('#view .bar'), dfl = $('.dfl'); enhanceDates(dfl);
    dfl.addEventListener('click', e => { const p = e.target.closest('[data-dpre]'); if (!p) return; F.month = p.dataset.dpre ? 'r:' + p.dataset.dpre : ''; dflSync(dfl, months); if (p.dataset.dpre || true) dfl.open = false; redraw(); });
    dfl.addEventListener('change', e => { const t = e.target;
      if (t.id === 'dfrom' || t.id === 'dto') { const a = $('#dfrom').value, b = $('#dto').value; F.month = a || b ? `r:${a}..${b}` : ''; }
      else if (t.matches('[data-mon]')) { const on = [...dfl.querySelectorAll('[data-mon]')].filter(i => i.checked).map(i => i.value); F.month = on.length === months.length ? '' : on; }
      else return; dflSync(dfl, months); redraw(); });
    bar.addEventListener('change', e => { const ms = e.target.closest('.ms'); if (ms && !ms.classList.contains('dfl')) msApply(ms, redraw); });
    bar.addEventListener('click', e => { const b = e.target.closest('[data-ms]'); if (!b) return; const ms = b.closest('.ms'); ms.querySelectorAll('input').forEach(i => { i.checked = b.dataset.ms === 'all'; }); msApply(ms, redraw); }); }
  $('#tb').addEventListener('change', onEdit); cellKeys($('#tb'));
  $('#tb').addEventListener('click', e => { // a click on the row opens its card (in table-edit mode only the › button does, so cells can be edited)
    const gh = e.target.closest('tr.tgrow'); if (gh) return toggleGroup(gh.dataset.gk);
    const sb = e.target.closest('[data-sel]'); if (sb) return pickRow(+sb.dataset.sel, e.shiftKey, sb.checked);
    if (e.target.closest('input,select,textarea')) return;
    const tg = e.target.closest('[data-tag]'); if (tg) { F.tag = tg.dataset.tag; render(); return; }
    const ex = e.target.closest('[data-act=excl]'); if (ex) { toggleExcluded(+ex.closest('tr').dataset.id); return; }
    const tr = e.target.closest('tr[data-id]'); if (tr && selMode && !e.target.closest('[data-act=open]')) return pickRow(+tr.dataset.id, e.shiftKey, !sel.has(+tr.dataset.id));
    if (tr && (!txnEdit() || e.target.closest('[data-act=open]'))) openCard(+tr.dataset.id);
  });
  $('#tb').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('tr[data-id]')) openCard(+e.target.dataset.id); else if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr.tgrow')) { e.preventDefault(); toggleGroup(e.target.dataset.gk); } });
  $('#gby').addEventListener('change', e => addGroup(e.target.value));
  $('#gbar')?.addEventListener('click', e => { const u = e.target.closest('[data-ungroup]'); if (u) return dropGroup(u.dataset.ungroup); const x = e.target.closest('[data-gx]')?.dataset.gx; if (x === 'clear') { TG = []; TGopen.clear(); saveTG(); render(); } else if (x === 'open') { for (const i of gAll(TGtree)) TGopen.add(i); saveTG(); body(); } else if (x === 'fold') { TGopen.clear(); saveTG(); body(); } });
  $('#more').addEventListener('click', () => { F.limit += 300; body(); });
  $('table[data-key=txn] thead').addEventListener('click', e => { // click a header to sort by it; click again to flip
    if (e.target.closest('.rz')) return; const th = e.target.closest('th.sortable'); if (!th) return;
    const cur = txnSort(), k = th.dataset.k; setSetting('txnSort', { k, dir: cur.k === k ? -cur.dir : (k === 'date' || k === 'counted' ? -1 : 1) }); // dates start newest-first, amounts biggest-spend first, text A→Z
  });
  $('#add').addEventListener('click', addRow); $('#selmode').addEventListener('click', () => { selMode = !selMode; if (!selMode) sel.clear(); render(); });
  $('table[data-key=txn] thead').addEventListener('change', e => { if (e.target.id === 'selall') { for (const id of cardIds) e.target.checked ? sel.add(id) : sel.delete(id); syncSel(); } }); $('#inboxbtn')?.addEventListener('click', openInbox); $('#dupbtn')?.addEventListener('click', openDupes); $('#xferbtn')?.addEventListener('click', openXfer); $('#impbtn').addEventListener('click', openImport);
  $('#tpl')?.addEventListener('change', e => { if (e.target.value) addFromTemplate(+e.target.value); });
  $('#clrrec')?.addEventListener('click', () => { F.rec = ''; render(); });
  $('#clrall').addEventListener('click', () => { Object.assign(F, FCLEAR); render(); });
  $('#backrec')?.addEventListener('click', () => { closeCard(); view = 'recurring'; render(); });
  $('#cols').addEventListener('click', () => { showCols = !showCols; render(); });
  $('#editmode').addEventListener('change', e => setSetting('txnEdit', e.target.checked));
  const cp = $('#colpanel'); if (cp) cp.addEventListener('change', e => { const keys = [...cp.querySelectorAll('[data-col]')].filter(i => i.checked).map(i => i.dataset.col); setSetting('txnColumns', keys); });
  body(); wireBulk(); updBulk();
}
const bulkHtml = () => {
  const L = D.lists, pick = (id, ph, list) => `<select id="${id}" title="${ph}"><option value="">${ph}</option><option value="__clear">(none)</option>${list.map(x => `<option>${esc(x)}</option>`).join('')}</select>`;
  return `<div class="bar bulk" id="bulk"><b id="bn"></b>${pick('bcat', 'Set category…', L.categories || [])}${pick('bfrom', 'Set From…', L.accounts || [])}${pick('bto', 'Set To…', L.accounts || [])}${pick('brec', 'Set recurring item…', recNames())}<button class="btn ghost sm" id="btag">Add tag…</button><button class="btn ghost sm" id="bdel">Delete</button><span class="muted small">Shift-click selects a range · Ctrl+Z undoes</span></div>`;
};
function updBulk() {
  const n = sel.size, b = $('#bn');
  if (b) { // the count, and what the ticked rows add up to (in a recurring item's history: what they count for it)
    const picked = D.transactions.filter(t => sel.has(t.id)), add = f => round2(picked.reduce((a, t) => a + f(t), 0));
    let text = `${n} selected`;
    if (n && F.rec) text += ` · ${money(add(t => countedParts(t, F.rec).kept))} counted`;
    else if (n) { const inn = add(t => Math.max(0, t.amt || 0)), out = add(t => Math.min(0, t.amt || 0)); text += ` · total ${money(round2(inn + out))}${inn && out ? ` (in ${money(inn)}, out ${money(-out)})` : ''}`; }
    b.textContent = text;
  }
  document.querySelectorAll('#bulk select,#bulk button').forEach(x => { x.disabled = !n; });
  const a = $('#selall'); if (a) { a.checked = n > 0 && n === cardIds.length; a.indeterminate = n > 0 && n < cardIds.length; }
}
function syncSel() { document.querySelectorAll('#tb tr[data-id]').forEach(r => { const on = sel.has(+r.dataset.id), cb = r.querySelector('[data-sel]'); r.classList.toggle('sel', on); if (cb) cb.checked = on; }); updBulk(); }
function pickRow(id, shift, on) { // shift extends from the last row you picked
  let ids = [id]; if (shift && selLast != null) { const a = cardIds.indexOf(selLast), b = cardIds.indexOf(id); if (a >= 0 && b >= 0) ids = cardIds.slice(Math.min(a, b), Math.max(a, b) + 1); }
  for (const x of ids) on ? sel.add(x) : sel.delete(x); selLast = id; syncSel();
}
function wireBulk() {
  const b = $('#bulk'); if (!b) return;
  b.addEventListener('change', e => {
    const el = e.target.closest('select'); if (!el || !el.value || !sel.size) return; const f = { bcat: 'cat', bfrom: 'from', bto: 'to', brec: 'rec' }[el.id], v = el.value === '__clear' ? '' : el.value, ids = new Set(sel); el.value = '';
    commit(d => { for (const t of d.transactions) if (ids.has(t.id)) { if (f === 'rec' && (t.parts || []).length) continue; /* a split charge's recurring items live on its lines */ t[f] = v; if (f === 'rec') delete t.excluded; } }).then(() => setStatus(`Saved · updated ${ids.size} transaction${ids.size === 1 ? '' : 's'}`));
  });
  $('#btag').addEventListener('click', () => {
    let g = (prompt('Tag to add (like vacation or tax):') || '').trim().toLowerCase().replace(/^#/, '').replace(/[^\p{L}\p{N}_-]/gu, ''); if (!g) return; g = '#' + g; const ids = new Set(sel);
    commit(d => { for (const t of d.transactions) if (ids.has(t.id) && !tagsOf(t).includes(g)) t.notes = (String(t.notes ?? '').trim() + ' ' + g).trim(); }).then(() => setStatus(`Saved · tagged ${ids.size} with ${g}`));
  });
  $('#bdel').addEventListener('click', () => {
    const ids = new Set(sel), n = ids.size; if (!n) return;
    if (!confirm(`Delete ${n} transaction${n === 1 ? '' : 's'}${[...ids].some(id => (D.transactions.find(t => t.id === id)?.parts || []).length) ? ' and their line items' : ''}? You can undo this until you close the app.`)) return;
    sel.clear(); closeCard(); commit(d => { d.transactions = d.transactions.filter(t => !ids.has(t.id)); for (const x of d.transactions) if (ids.has(x.pair)) delete x.pair; });
  });
}
function body() {
  DUPS = dupGroups();
  const q = F.q.toLowerCase(), cols = txnCols(), edit = txnEdit();
  const rows = D.transactions.filter(t => monthOk(t) && inSel(F.cat, (t.cat || '').trim() ? t.cat : '__none') && inSel(F.from, (t.from || '').trim() ? t.from : '__none') && (!F.review || needsReview(t)) && (!F.kind || txKind(t) === F.kind) && (!F.dups || DUPS.has(t.id)) && tagOk(t) && (!F.rec || counted(t, F.rec) != null) && splitOk(t) &&
    (!q || [t.desc, t.notes, t.cat, t.rec, t.from, t.to, ...(t.parts || []).flatMap(p => [p.desc, p.rec])].some(x => String(x ?? '').toLowerCase().includes(q)))).sort(txnCmp());
  const tree = TG.length && rows.length ? groupRows(rows, TG) : null; TGtree = tree;
  cardIds = tree ? gFlat(tree) : rows.map(t => t.id);
  if (selMode) { const vis = new Set(cardIds); for (const id of [...sel]) if (!vis.has(id)) sel.delete(id); } // only what you can see stays selected
  const ctx = { cols, edit, ai: Math.max(1, cols.indexOf('amt')), left: F.limit, cut: false };
  $('#tb').innerHTML = (tree ? groupHtml(tree, 0, ctx) : rows.slice(0, F.limit).map(t => txnRow(t, cols, edit)).join('')) || `<tr><td colspan="${cols.length + 2 + (selMode ? 1 : 0)}" class="t muted">Nothing matches.</td></tr>`;
  $('#sum').textContent = F.rec ? (() => { const cps = rows.map(t => countedParts(t, F.rec)), kept = round2(cps.reduce((a, c) => a + c.kept, 0)), nEx = cps.filter(c => c.cost !== c.kept).length; return `${rows.length} charge${rows.length === 1 ? '' : 's'} · ${money(kept)} counted${nEx ? ` · ${nEx} excluded` : ''}`; })() : (() => { const inT = rows.filter(t => !acctOff(t)), nOff = rows.length - inT.length; return `${rows.length} rows · net ${money(round2(inT.reduce((a, t) => a + (t.amt || 0), 0)))}${F.tag ? ` · ${money(round2(inT.reduce((a, t) => a + (['spend'].includes(catKind(t.cat)) ? mineOf(t) : 0), 0)))} spent` : ''}${nOff ? ` · ${nOff} not in totals` : ''}`; })();
  if (tree && !F.rec) $('#sum').textContent += ` · ${tree.length} group${tree.length === 1 ? '' : 's'} by ${TG.map(GLABEL).join(' › ')}`;
  $('#more').textContent = tree ? (ctx.cut ? `Showing the first ${F.limit} transactions of the open groups — click to show more` : '') : rows.length > F.limit ? `Showing ${F.limit} of ${rows.length} — click to show more` : '';
  if (cardId != null) updCardNav();
  if (selMode) updBulk(); // a filter may have dropped ticked rows, or an amount changed
  fitTable();
}
function onEdit(e) { // editing a cell in table-edit mode
  const el = e.target, f = el.dataset.f; if (!f) return; const id = +el.closest('tr').dataset.id; let v = el.value;
  if (f === 'date' && !v) return;
  if (f === 'amt') v = v === '' ? null : round2(+v);
  flash(el, commit(d => { const t = d.transactions.find(x => x.id === id); if (!t) throw new Error('That transaction no longer exists — reloaded.'); t[f] = v; if (f === 'rec') delete t.excluded; if (!(t.parts || []).length) { if (f === 'amt') resplit(d, t); } }, { redraw: false }));
  if (f === 'amt') { el.className = 'num ' + (v < 0 ? 'neg' : 'pos'); if (selMode) queue.then(updBulk); }
}
async function addFromTemplate(tid) { // a new transaction filled in from a saved template (dated today)
  const tp = (D.settings?.templates || []).find(x => x.id === tid); if (!tp) return;
  Object.assign(F, FCLEAR);
  let id; await commit(d => {
    id = d.transactions.reduce((m, t) => Math.max(m, t.id), 0) + 1;
    const t = { id, date: today(), desc: tp.desc || '', cat: tp.cat || '', amt: tp.amt ?? null, from: tp.from || '', to: tp.to || '', notes: tp.notes || '', work: '', rec: tp.rec || '' };
    if (tp.split && t.amt != null) t.split = newSplit(Math.abs(t.amt), null, tp.split.who);
    d.transactions.push(t);
  });
  openCard(id);
}
async function addRow() {
  Object.assign(F, FCLEAR);
  let id; await commit(d => { id = d.transactions.reduce((m, t) => Math.max(m, t.id), 0) + 1; d.transactions.push({ id, date: today(), desc: '', cat: '', amt: null, from: '', to: '', notes: '', work: '', rec: '' }); });
  cardNew = id; openCard(id); $('#drawer [data-f="desc"]')?.focus();
}

document.addEventListener('keydown', e => { // N, on any page, starts a new transaction
  if ((e.key !== 'n' && e.key !== 'N') || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || !D) return;
  const a = document.activeElement; if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
  if (cardId != null || cb || tourAt >= 0 || popOpen() || inbox) return;
  e.preventDefault(); view = 'transactions'; addRow();
});
/* ───────── the transaction card (slide-in panel) ───────── */
function drawer() {
  let s = $('#scrim');
  if (!s) {
    s = document.createElement('div'); s.id = 'scrim'; s.className = 'scrim'; s.hidden = true; s.innerHTML = '<aside class="drawer" id="drawer"></aside>'; document.body.append(s);
    s.addEventListener('mousedown', e => { if (e.target === s) closeCard(); });
    $('#drawer').addEventListener('change', onCardEdit); $('#drawer').addEventListener('click', onCardClick);
    $('#drawer').addEventListener('keydown', e => { // Enter in the last line's amount saves it and starts the next line
      if (e.key !== 'Enter' || !e.target.matches('[data-f=pamt]') || e.target.value === '') return;
      const lines = $('#drawer').querySelectorAll('.line'); if (e.target.closest('.line') !== lines[lines.length - 1]) return;
      e.preventDefault(); e.target.blur(); $('#drawer [data-act=padd]')?.click();
    });
  }
  return s;
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && cardId != null && !e.defaultPrevented) closeCard(); });
function openCard(id) { cardId = id; drawer().hidden = false; renderCard(); }
function closeCard() {
  closeCalc();
  if (cardId == null) return;
  document.activeElement?.blur?.(); // let a half-typed field save first
  const id = cardId, t = D?.transactions.find(x => x.id === id); cardId = null; $('#scrim').hidden = true;
  if (cardNew === id) { cardNew = null; if (t && !t.desc && t.amt == null && !(t.parts || []).length && !t.notes) commit(d => { d.transactions = d.transactions.filter(x => x.id !== id); }); } // an untouched new card leaves nothing behind
}
function remainder(t) { const rem = round2((t.amt || 0) - partsSum(t)), off = Math.abs(rem) > 0.004, over = off && rem * (Math.sign(t.amt) || -1) < 0; return { rem, off, over }; }
function restHtml(t) {
  const { rem, off, over } = remainder(t), ps = t.parts || [], inc = (t.amt || 0) > 0;
  if (!ps.length) return inc ? '<span class="muted">Match this payment to what you\'re owed: use a “Cover request” button, or add a line.</span>' : '<span class="muted">Split this charge into line items — e.g. rent, electric, water.</span>';
  const sh = ps.filter(p => p.split), owes = round2(sh.reduce((a, p) => a + (p.split.owes || 0), 0));
  const who = sh.length && !inc ? `<span class="muted">Owed to you <b>${money(owes)}</b> · You pay <b>${money(round2(Math.abs(t.amt || 0) - owes))}</b></span>` : '';
  return `<span class="${over ? 'neg' : 'muted'}">${off ? `${over ? 'Over by' : 'Unallocated'} <b>${money(over ? Math.abs(rem) : rem)}</b>` : 'Fully allocated ✓'}</span>${who ? ' · ' + who : ''}`;
}
function updCardNav() { const el = $('#cpos'); if (!el) return; const i = cardIds.indexOf(cardId); el.textContent = i < 0 ? '' : `${i + 1} of ${cardIds.length}`; $('#cprev').disabled = i <= 0; $('#cnext').disabled = i < 0 || i >= cardIds.length - 1; }
// split controls for a charge or one of its lines: No split / Split, both people's amounts, and the request state
function sumHtml(o, key, items) { // a split charge or line: both people's amounts (type either; a calculator beside each) and where the request stands
  const sp = o.split; if (!sp) return '';
  const base = Math.abs(o.amt || 0), its = items || new Map(owedItems().map(i => [i.key, i])), it = its.get(key), pid = +key.split(':')[1], pfx = pid ? 'p' : '';
  const act = it && it.out > 0.004 ? `<button class="btn ${it.requested ? 'ghost ' : ''}sm" data-act="sreq" data-key="${key}">${it.requested ? 'Clear request' : 'Mark requested'}</button>` : '';
  const field = (f, who, v, label) => `<span class="amt"><span class="who" title="${label}">${label}</span><input type="number" step="0.01" min="0" max="${base}" data-f="${pfx}${f}" class="num" value="${v}"><button type="button" class="calcbtn" data-act="calc" data-who="${who}" data-pid="${pid}" title="Calculator">${CALC_ICON}</button></span>`;
  return `<span class="manual">${field('share', 'them', sp.owes, esc(whoName(D, sp.who)))}${field('yours', 'you', round2(base - sp.owes), 'You')}</span> <input class="grp" data-f="${pfx}group" data-combo="sgrp" data-who="${sp.who}" autocomplete="off" spellcheck="false" value="${esc(sp.group || '')}" maxlength="60" placeholder="Group (optional)" title="Name a group — say, one expense report — to see what ${esc(whoName(D, sp.who))} owes for it together. Pick one you already used, or type a new name."> ${it ? statusHtml(it) : ''} ${act}`;
}
const splitSel = (t, p) => { // No split, or split with one of your people (or someone new)
  const o = p || t, pfx = p ? 'p' : '', cur = o.split ? o.split.who : null, ppl = peopleList();
  return `<select data-f="${pfx}split" title="Split this with someone"><option value="">No split</option>${ppl.map(x => `<option value="p${x.id}"${cur === x.id ? ' selected' : ''}>With ${esc(x.name)}</option>`).join('')}${cur != null && !ppl.some(x => x.id === cur) ? `<option value="p${cur}" selected>With ${esc(whoName(D, cur))}</option>` : ''}<option value="__new">With someone new…</option></select>`;
};
const splitSumEl = (t, p, items) => { const o = p || t, key = `${t.id}:${p ? p.id : 0}`; return `<span class="splitsum" data-sum="${key}">${sumHtml(o, key, items)}</span>`; };
function splitCtl(t, p, items) { return `<div class="splitrow">${splitSel(t, p)}${splitSumEl(t, p, items)}</div>`; }
function updSums() { // refresh the split summaries in an open card without rebuilding it (so typing isn't interrupted)
  const t = D.transactions.find(x => x.id === cardId); if (!t) return; const items = new Map(owedItems().map(i => [i.key, i]));
  document.querySelectorAll('#drawer [data-sum]').forEach(el => { if (el.contains(document.activeElement)) return; /* never replace a field being typed in */ const pid = +el.dataset.sum.split(':')[1], o = pid ? (t.parts || []).find(p => p.id === pid) : t; if (o) el.innerHTML = sumHtml(o, el.dataset.sum, items); });
}
// on an incoming payment: each line says which owed item it settles
function coverLine(t, p, items) {
  const cur = p.covers ? `${p.covers.tx}:${p.covers.part || 0}` : '', list = [...items.values()].filter(i => i.out > 0.004 || i.key === cur);
  return `<div class="line" data-pid="${p.id}"><input data-f="pdesc" value="${esc(p.desc)}" placeholder="What this covers…"><input type="number" step="0.01" data-f="pamt" class="num" value="${p.amt ?? ''}">
    <select data-f="pcover" title="Which owed item this settles"><option value="">Not matched to an owed item</option>${list.map(i => `<option value="${i.key}"${i.key === cur ? ' selected' : ''}>${peopleList().length > 1 ? esc(whoName(D, i.who)) + ' · ' : ''}${fmt(i.date)} · ${esc(i.desc)} — ${money(i.key === cur ? i.owes : i.out)} ${i.key === cur ? 'covered' : 'owed'}${i.requested ? ` (requested ${fmt(i.requested)})` : ''}</option>`).join('')}</select>
    <button class="x" data-act="pdel" title="Remove line">✕</button></div>`;
}
function coverButtons(t, items) { // one button per request that still has something owed
  const mine = new Set((t.parts || []).filter(p => p.covers).map(p => `${p.covers.tx}:${p.covers.part || 0}`)), by = {}, many = peopleList().length > 1;
  for (const i of items.values()) if (i.requested && i.out > 0.004 && !mine.has(i.key)) (by[`${i.requested}|${i.who}`] || (by[`${i.requested}|${i.who}`] = [])).push(i); // one request = one person on one day
  return Object.keys(by).sort().map(k => { const [dt, who] = k.split('|'); return `<button class="btn sm" data-act="coverreq" data-date="${dt}" data-who="${who}" title="Add a line for each item still owed from that request">Cover ${many ? esc(whoName(D, +who)) + '’s request' : 'request'} of ${fmt(dt)} · ${money(sumOf(by[k].map(i => i.out)))}</button>`; }).join('');
}
function enhanceDates(root) { // (used only by the Transactions date filter) beside each date box: type it ("3 days ago", "last fri", "dec 5", "12/5/26"), or tap a shortcut; the calendar still works
  if (!root) return;
  for (const inp of root.querySelectorAll('input[type=date]:not([data-dqd])')) {
    if (inp.disabled || inp.closest('td')) continue; inp.dataset.dqd = '1';
    const box = document.createElement('div'); box.className = 'dq';
    box.innerHTML = `<input class="dqin" type="text" placeholder="Type: today, 3 days ago, last fri, dec 5, 12/5" aria-label="Type a date" autocomplete="off"><span class="dqhint muted small"></span><div class="dchips">${[['Today', 't'], ['Yesterday', 'y'], ['−1 week', '-1w'], ['+1 week', '1w'], ['−1 month', '-1m'], ['+1 month', '1m']].map(([l, k]) => `<button type="button" class="chip" data-dq="${k}">${l}</button>`).join('')}</div>`;
    inp.after(box);
  }
}
const longDay = v => new Date(v + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
const putDay = (box, v) => { const inp = box.previousElementSibling; if (!inp || !v) return; inp.value = v; inp.dispatchEvent(new Event('change', { bubbles: true })); inp.dispatchEvent(new Event('input', { bubbles: true })); const q = box.querySelector('.dqin'); q.value = ''; q.classList.remove('bad'); box.querySelector('.dqhint').textContent = ''; };
document.addEventListener('click', e => {
  const b = e.target.closest('.dchips [data-dq]'); if (!b) return; e.preventDefault(); const box = b.closest('.dq'), inp = box.previousElementSibling, cur = inp.value || today(), k = b.dataset.dq;
  putDay(box, k === 't' ? today() : k === 'y' ? shiftDay(today(), -1, 'd') : shiftDay(cur, parseInt(k, 10), k.slice(-1)));
});
document.addEventListener('input', e => { const q = e.target.closest?.('.dqin'); if (!q) return; const v = parseDay(q.value, today()); q.classList.toggle('bad', !!q.value.trim() && !v); q.parentElement.querySelector('.dqhint').textContent = v ? '→ ' + longDay(v) : ''; });
document.addEventListener('keydown', e => { const q = e.target.closest?.('.dqin'); if (!q || e.key !== 'Enter') return; e.preventDefault(); e.stopPropagation(); const v = parseDay(q.value, today()); if (v) putDay(q.parentElement, v); else q.classList.add('bad'); }, true);
document.addEventListener('change', e => { const q = e.target.closest?.('.dqin'); if (!q || !q.value.trim()) return; e.stopPropagation(); const v = parseDay(q.value, today()); if (v) putDay(q.parentElement, v); else q.classList.add('bad'); }, true);
function renderCard() {
  const t = D.transactions.find(x => x.id === cardId); if (!t) return closeCard(); DUPS = dupGroups();
  queueMicrotask(() => { if (viewOnly) $('#drawer').querySelectorAll('input,select,textarea,[data-act]:not([data-act=close]):not([data-act=prev]):not([data-act=next]):not([data-act=view])').forEach(x => { x.disabled = true; }); });
  const L = D.lists, names = D.recurring.map(r => r.name).filter(Boolean), ps = t.parts || [], a = document.activeElement, incoming = (t.amt || 0) > 0;
  const items = new Map(owedItems().map(i => [i.key, i]));
  const key = a && $('#drawer').contains(a) && a.dataset?.f ? [a.dataset.f, a.closest('.line')?.dataset.pid || ''] : null;
  const sel = (f, list, label) => `<label>${label}${comboHtml(f, f, t[f])}</label>`;
  const sug = suggestFor(t);
  const expLine = p => `<div class="line" data-pid="${p.id}"><input data-f="pdesc" value="${esc(p.desc)}" placeholder="Line item…"><input type="number" step="0.01" data-f="pamt" class="num" value="${p.amt ?? ''}">
      <div class="cell">${comboHtml('prec', 'rec', p.rec, ' title="Recurring item"')}${p.rec ? `<label class="mini" title="Leave this out of “${esc(p.rec)}” calculations (it stays in the history)"><input type="checkbox" data-f="pexcl"${p.excluded ? ' checked' : ''}> exclude</label>` : ''}</div>
      <div class="cell">${splitSel(t, p)}</div><div class="cell">${splitSumEl(t, p, items)}</div><button class="x" data-act="pdel" title="Remove line">✕</button></div>`;
  const table = !ps.length ? '' : incoming
    ? `<div class="lgrid cover"><div class="lhead"><span>Covers</span><span>Amount</span><span>Settles</span><span></span></div>${ps.map(p => coverLine(t, p, items)).join('')}</div>`
    : `<div class="lgrid"><div class="lhead"><span>Description</span><span>Amount</span><span>Recurring item</span><span>Split</span><span>Shares</span><span></span></div>${ps.map(expLine).join('')}</div>`;
  $('#drawer').innerHTML = `
  <div class="dh"><button class="btn ghost sm" id="cprev" data-act="prev" title="Previous">‹</button><button class="btn ghost sm" id="cnext" data-act="next" title="Next">›</button><span class="muted" id="cpos"></span><button class="x" data-act="close" style="margin-left:auto" title="Close (Esc)">✕</button></div>
  <div class="cgrid">
    <label class="span3">Description${comboHtml('desc', 'desc', t.desc)}</label>
    ${sug ? `<div class="span3 sugg">Looks like <b>${esc(sug.from.desc)}</b>: ${sug.fill.map(([k, v]) => `${esc(v)}`).join(' · ')} <button class="btn sm" data-act="suggest" title="Fill the empty fields from that transaction">Fill these in</button></div>` : ''}
    ${t.pair != null ? (() => { const o = D.transactions.find(x => x.id === t.pair); return `<div class="span3 sugg">⇄ Transfer: the other side is <b>${o ? esc(o.desc || 'No description') : 'gone'}</b>${o ? ` (${fmt(o.date)}, ${money(o.amt)})` : ''} — left out of spending and income. <button class="btn ghost sm" data-act="unpair">Unpair</button></div>`; })() : ''}
    ${t.pair == null && t.amt && !(t.parts || []).length && !t.split && (t.cat === 'Transfer' || catKind(t.cat) === 'skip') ? `<div class="span3 sugg">⇄ Moving money between your accounts? <button class="btn sm" data-act="mkpair" title="Adds the opposite transaction (${money(-t.amt)}, same date) and links the two">Create the other side</button> <span class="muted small">then fix its accounts if needed</span></div>` : ''}
    ${t.noPay ? `<div class="span3 sugg">Ignored on the Owed to me page: it isn't treated as a payback. <button class="btn ghost sm" data-act="unnopay">Stop ignoring</button></div>` : ''}
    ${DUPS.has(t.id) ? `<div class="span3 sugg">Possible duplicate: ${money(t.amt)} also charged ${DUPS.get(t.id).filter(x => x.id !== t.id).map(x => `“${esc(x.desc)}” on ${fmt(x.date)}`).join(' and ')}. <button class="btn sm" data-act="notdup">Not a duplicate</button><button class="btn ghost sm" data-act="del">Delete this one</button></div>` : ''}
    <label>Amount<input type="number" step="0.01" data-f="amt" value="${t.amt ?? ''}"></label>
    <label>Date<input type="date" data-f="date" value="${t.date}"></label>
    ${sel('cat', L.categories, 'Category')}
    ${sel('rec', names, 'Recurring item')}
    ${sel('from', L.accounts, 'From account')}
    ${sel('to', L.accounts, 'To account')}
    ${t.rec && !ps.length ? `<label class="row span2"><input type="checkbox" data-f="excluded"${t.excluded ? ' checked' : ''}> Exclude from “${esc(t.rec)}” calculations <span class="muted">(stays in the history)</span></label>` : ''}
    ${!incoming && !ps.length ? `<div class="splitwrap span3"><span class="lbl">Split with someone</span>${splitCtl(t, null, items)}</div>` : ''}
    <label class="span3">Notes<textarea data-f="notes" rows="2">${esc(t.notes)}</textarea></label>
    ${rcptHtml(t)}
    <div class="span3 tagrow">${(() => { const all = tagCounts().map(x => x[0]), mine = tagsOf(t); return all.length ? all.slice(0, 10).map(g => `<button class="chip tagchip${mine.includes(g) ? ' on' : ''}" data-act="addtag" data-tag="${esc(g)}" title="${mine.includes(g) ? 'Already on this transaction' : 'Add to the notes'}">${esc(g)}</button>`).join('') : '<span class="muted small">Tip: type #tags in the notes (like #vacation or #tax) to group transactions across categories.</span>'; })()}</div>
  </div>
  <div class="lines"><div class="lh"><b>${incoming ? 'Covers' : 'Line items'}</b><span class="lbtns">${incoming ? coverButtons(t, items) : (ps.length > 1 ? `<select data-f="splitall" title="Split every line item with the same person, or clear them all"><option value="">Split all lines…</option><option value="__none">No split</option>${peopleList().map(x => `<option value="p${x.id}">With ${esc(x.name)}</option>`).join('')}<option value="__new">With someone new…</option></select>${(() => { const sl = ps.filter(p => p.split); if (!sl.length) return ''; const gs = new Set(sl.map(p => p.split.group || '')); return `<input class="grp" data-f="groupall" data-combo="sgrp" data-who="all" autocomplete="off" spellcheck="false" maxlength="60" value="${esc(gs.size === 1 ? [...gs][0] : '')}" placeholder="${gs.size > 1 ? 'Mixed — group all lines…' : 'Group all lines…'}" title="Put every split line in the same group (say, one expense report). Clear it to take them all out of their group.">`; })()}` : '')}<button class="btn ghost sm" data-act="padd">+ Add line</button></span></div>
    ${table}
    <div class="rest" id="crest">${restHtml(t)}</div><p class="muted small">${incoming ? 'Each line settles one thing you are owed. Nothing unallocated means this payment is fully matched.' : "Line items use this charge's category. Press Enter in the last amount to add another line."}</p></div>
  <div class="dfoot"><button class="btn ghost" data-act="dup" title="A copy of this transaction, dated today">Duplicate</button><button class="btn ghost" data-act="tpl" title="Reuse this later from “From template…” on the Transactions page">Save as template</button><button class="btn ghost" data-act="del">Delete transaction</button></div>`;
  updCardNav();
  if (key) $(`#drawer ${key[1] ? `.line[data-pid="${key[1]}"] ` : ''}[data-f="${key[0]}"]`)?.focus();
}
/* ───────── helping you fill things in: type-to-search fields, and suggestions from similar past transactions ───────── */
/* ───────── dropdowns you can type in ─────────
   comboHtml() gives a field that shows a styled list: it narrows as you type, ↑ ↓ move, and Enter, Tab or a click takes the highlighted
   (top) match. Category / account / recurring item / group fields only accept something on the list (anything else goes back).
   A description is free text: its list holds earlier descriptions, and taking one also fills the empty details from that transaction. */
const FREE = new Set(['desc', 'sgrp']); // lists that only suggest: you can type something new
const INC_G = 'Income'; // in a recurring item's Group list: money coming in, not a bill
const recNames = () => D.recurring.filter(r => r.name && r.active).map(r => r.name); // an inactive item is no longer offered
const splitGroups = who => [...new Set(owedItems().filter(i => i.group && (who == null || who === 'all' || String(i.who) === String(who))).map(i => i.group))].sort((a, b) => a.localeCompare(b));
const comboList = (k, inp) => k === 'cat' ? D.lists?.categories || [] : k === 'from' || k === 'to' ? D.lists?.accounts || [] : k === 'rec' ? recNames() : k === 'group' ? [INC_G, ...(D.groups || [])] : k === 'sgrp' ? splitGroups(inp?.dataset.who) : k === 'desc' ? recentDescs() : [];
const comboHtml = (f, kind, val, extra = '') => `<input data-f="${f}" data-combo="${kind}" autocomplete="off" spellcheck="false" value="${esc(val)}"${kind === 'desc' ? '' : ' placeholder="Type to search…"'}${extra}>`;
let cb = null; // the open list: { inp, items, at, typed, nav }
function cbPop() { let p = $('#cbpop'); if (!p) { p = document.createElement('div'); p.id = 'cbpop'; p.className = 'cbpop'; p.hidden = true; document.body.appendChild(p); } return p; }
function cbMatches(kind, q, inp) { // starts-with first, then contains
  q = q.trim().toLowerCase(); const all = comboList(kind, inp); if (!q) return kind === 'desc' ? [] : all.slice(0, 60);
  const a = [], b = []; for (const x of all) { const l = x.toLowerCase(); if (l === q && kind === 'desc') continue; if (l.startsWith(q)) a.push(x); else if (l.includes(q)) b.push(x); } return [...a, ...b].slice(0, 60);
}
function cbDraw() {
  const p = cbPop(); if (!cb || !cb.items.length) { p.hidden = true; return; }
  const q = cb.typed ? cb.inp.value.trim() : '', hl = x => { const i = q ? x.toLowerCase().indexOf(q.toLowerCase()) : -1; return i < 0 ? esc(x) : esc(x.slice(0, i)) + '<mark>' + esc(x.slice(i, i + q.length)) + '</mark>' + esc(x.slice(i + q.length)); };
  p.innerHTML = cb.items.map((x, i) => `<div class="cbi${i === cb.at ? ' on' : ''}" data-i="${i}">${hl(x)}</div>`).join('');
  const r = cb.inp.getBoundingClientRect(); p.hidden = false; p.style.minWidth = Math.max(160, r.width) + 'px';
  const h = Math.min(p.scrollHeight, 260), below = innerHeight - r.bottom;
  p.style.left = Math.max(6, Math.min(r.left, innerWidth - p.offsetWidth - 6)) + 'px'; p.style.top = (below < h + 12 && r.top > h + 12 ? r.top - h - 4 : r.bottom + 3) + 'px';
  p.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
}
function cbOpen(inp, typed) { cb = { inp, typed, at: 0, nav: false, items: cbMatches(inp.dataset.combo, typed || inp.dataset.combo !== 'desc' ? (typed ? inp.value : '') : '', inp) }; cbDraw(); }
function cbClose() { cb = null; const p = $('#cbpop'); if (p) p.hidden = true; }
function cbResolve(kind, v) { // strict lists: what was typed becomes the best match on the list ('' clears), or null if nothing fits
  v = v.trim(); if (!v) return ''; const all = comboList(kind), lo = v.toLowerCase();
  return all.find(x => x.toLowerCase() === lo) ?? cbMatches(kind, v)[0] ?? null;
}
function cbPick(inp, val, leave) { // leave: picked with the mouse, so it is as if you clicked out of the field
  inp.value = val; cbClose(); if (leave && document.activeElement === inp) inp.blur(); // blur first, or the redraw that follows puts the cursor (and the list) back
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  if (inp.dataset.combo === 'desc') autofillFrom(inp);
}
function autofillFrom(inp) { // took an earlier description: fill what's still empty from the latest transaction with that description
  const tr = inp.closest('tr[data-id]'), id = tr ? +tr.dataset.id : cardId, line = inp.closest('.line'); if (id == null || line) return;
  const want = inp.value.trim().toLowerCase(); if (!want) return;
  commit(d => {
    const x = d.transactions.find(t => t.id === id); if (!x) return;
    const m = d.transactions.filter(t => t.id !== id && String(t.desc || '').trim().toLowerCase() === want).sort((a, b) => (a.date < b.date ? 1 : -1))[0]; if (!m) return;
    for (const f of ['cat', 'rec', 'from', 'to']) if (!x[f] && m[f]) x[f] = m[f];
    if (!x.amt && m.amt) { x.amt = m.amt; if (m.split && !(x.parts || []).length && !x.split) x.split = { ...m.split }; delete x.split?.requested; delete x.split?.group; } // same amount (and the same split) as last time
  });
}
document.addEventListener('focusin', e => { const inp = e.target.closest?.('[data-combo]'); if (!inp) return; inp.dataset.prev = inp.value; cbOpen(inp, false); });
document.addEventListener('input', e => { const inp = e.target.closest?.('[data-combo]'); if (inp) cbOpen(inp, true); });
document.addEventListener('focusout', e => { if (e.target.closest?.('[data-combo]')) setTimeout(() => { if (cb && document.activeElement !== cb.inp) cbClose(); }, 0); });
document.addEventListener('mousedown', e => { const it = e.target.closest?.('.cbi'); if (it && cb) { e.preventDefault(); cbPick(cb.inp, cb.items[+it.dataset.i], true); } else if (e.target.closest?.('#cbpop')) e.preventDefault(); /* the scroll bar */ else if (!e.target.closest?.('[data-combo]')) cbClose(); });
document.addEventListener('keydown', e => {
  const inp = e.target.closest?.('[data-combo]'); if (!inp) return; const kind = inp.dataset.combo, free = FREE.has(kind);
  if (!cb || cb.inp !== inp) { if (e.key === 'ArrowDown') { cbOpen(inp, false); e.preventDefault(); } return; }
  const n = cb.items.length;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!n) return; cb.at = (cb.at + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; cb.nav = true; cbDraw(); e.preventDefault(); }
  else if (e.key === 'Escape') { cbClose(); e.preventDefault(); e.stopPropagation(); }
  else if (e.key === 'Enter') { if (n && (!free || cb.nav)) { cbPick(inp, cb.items[cb.at]); e.preventDefault(); e.stopPropagation(); } else cbClose(); }
  else if (e.key === 'Tab' && !e.shiftKey && n && inp.value.trim() && (kind === 'sgrp' ? cb.nav : (cb.typed || free))) { cbPick(inp, cb.items[cb.at]); } // Tab takes the top match, and moves on
}, true);
document.addEventListener('change', e => { // before anything saves it: a list field only keeps something that's on its list
  const inp = e.target.closest?.('[data-combo]'); if (!inp || FREE.has(inp.dataset.combo)) return;
  const r = cbResolve(inp.dataset.combo, inp.value);
  if (r == null) { e.stopImmediatePropagation(); inp.value = inp.dataset.prev ?? ''; setStatus(inp.dataset.combo === 'group' ? 'Pick one of your groups (add more with “Edit groups”)' : inp.dataset.combo === 'rec' ? 'Pick a recurring item from the list' : 'Pick one from the list (add new ones in Settings)', true); }
  else inp.value = r;
}, true);
window.addEventListener('resize', () => cbClose());

const descKey = x => String(x || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(w => w.length > 1).slice(0, 2).join(' ');
const recentDescs = () => { const seen = new Set(), out = []; for (const t of D.transactions.slice().sort((a, b) => (a.date < b.date ? 1 : -1))) { const d = (t.desc || '').trim(); if (d && !seen.has(d)) { seen.add(d); out.push(d); if (out.length >= 200) break; } } return out; };
function suggestFor(t) { // the most recent other transaction that starts the same way, and which of its details this one is missing
  const k = descKey(t.desc); if (!k) return null;
  const recent = D.transactions.filter(x => x.id !== t.id && (x.cat || x.rec)).sort((a, b) => (a.date < b.date ? 1 : -1)), first = k.split(' ')[0];
  const m = recent.find(x => descKey(x.desc) === k) || (first.length >= 4 ? recent.find(x => descKey(x.desc).split(' ')[0] === first) : null); if (!m) return null; // the same two words, else the same first word
  const fill = ['cat', 'rec', 'from', 'to'].filter(f => m[f] && !t[f]).map(f => [f, m[f]]);
  return fill.length ? { from: m, fill } : null;
}

/* ───────── a small calculator for a custom split ───────── */
const CALC_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="3" y="1.5" width="10" height="13" rx="1.8" fill="none" stroke="currentColor" stroke-width="1.3"/><rect x="5" y="3.5" width="6" height="2.6" rx=".6" fill="currentColor"/><circle cx="5.8" cy="9" r=".9" fill="currentColor"/><circle cx="8" cy="9" r=".9" fill="currentColor"/><circle cx="10.2" cy="9" r=".9" fill="currentColor"/><circle cx="5.8" cy="11.7" r=".9" fill="currentColor"/><circle cx="8" cy="11.7" r=".9" fill="currentColor"/><circle cx="10.2" cy="11.7" r=".9" fill="currentColor"/></svg>';
function calcEval(src) { // + − × ÷ and brackets, nothing else (no eval)
  const s = String(src).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/[,\s$]/g, '');
  if (!s || !/^[0-9+\-*/().]+$/.test(s)) return null;
  let i = 0;
  const expr = () => { let v = term(); while (s[i] === '+' || s[i] === '-') { const op = s[i++], r = term(); v = op === '+' ? v + r : v - r; } return v; };
  const term = () => { let v = factor(); while (s[i] === '*' || s[i] === '/') { const op = s[i++], r = factor(); v = op === '*' ? v * r : v / r; } return v; };
  const factor = () => {
    if (s[i] === '-') { i++; return -factor(); } if (s[i] === '+') { i++; return factor(); }
    if (s[i] === '(') { i++; const v = expr(); if (s[i++] !== ')') throw 0; return v; }
    const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i)); if (!m) throw 0; i += m[0].length; return parseFloat(m[0]);
  };
  try { const v = expr(); return i === s.length && isFinite(v) ? v : null; } catch { return null; }
}
let calcState = null;
function closeCalc() { document.getElementById('calc')?.remove(); document.removeEventListener('keydown', calcKeys, true); document.removeEventListener('mousedown', calcOutside, true); calcState = null; }
const calcKeys = e => { // capture phase, so Esc closes just the calculator, not the card behind it
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeCalc(); }
  else if (e.key === 'Enter' && e.target.id === 'calcx') { e.preventDefault(); e.stopPropagation(); applyCalc(); }
};
const calcOutside = e => { if (!e.target.closest('#calc') && !e.target.closest('[data-act=calc]')) closeCalc(); };
function calcPreview() {
  const x = $('#calcx'), r = $('#calcr'), { base, who, name } = calcState, v = calcEval(x.value);
  if (v == null) { r.innerHTML = '<span class="neg">Not a number yet</span>'; calcState.value = null; return; }
  const val = Math.min(base, Math.max(0, round2(v))); calcState.value = val;
  r.innerHTML = `= <b>${money(val)}</b> <span class="muted">· ${who === 'them' ? 'You' : esc(name)} ${money(round2(base - val))}${v < 0 || v > base ? ' (kept within the total)' : ''}</span>`;
}
function applyCalc() { if (!calcState || calcState.value == null) return; const { pid, who, value } = calcState; closeCalc(); setShare(pid, who, value); }
function openCalc(btn) {
  closeCalc(); const pid = +btn.dataset.pid, who = btn.dataset.who, t = D.transactions.find(x => x.id === cardId), o = pid ? (t?.parts || []).find(p => p.id === pid) : t;
  if (!o || !o.split) return; const base = Math.abs(o.amt || 0), cur = who === 'them' ? o.split.owes : round2(base - o.split.owes);
  calcState = { pid, who, base, value: cur, name: whoName(D, o.split.who) };
  const el = document.createElement('div'); el.id = 'calc'; el.className = 'calc';
  el.innerHTML = `<div class="calc-t"><b>${who === 'them' ? esc(calcState.name) : 'You'}</b> <span class="muted">of ${money(base)}</span></div>
    <input id="calcx" value="${cur}" inputmode="decimal" spellcheck="false" autocomplete="off" aria-label="Amount or expression">
    <div class="calc-r" id="calcr"></div>
    <div class="calc-k">${['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '⌫', '+'].map(k => `<button type="button" data-k="${k}">${k}</button>`).join('')}</div>
    <div class="calc-a"><button type="button" class="btn ghost sm" data-k="C">Clear</button><button type="button" class="btn sm" data-k="=">Apply</button></div>
    <div class="calc-h">Starts at the current amount — just add to it, like <b>+75</b>.</div>`;
  document.body.append(el);
  const rc = btn.getBoundingClientRect(), w = 236, h = el.offsetHeight;
  el.style.left = Math.max(8, Math.min(innerWidth - w - 8, rc.left - 8)) + 'px';
  el.style.top = (rc.bottom + 6 + h > innerHeight - 8 ? Math.max(8, rc.top - h - 6) : rc.bottom + 6) + 'px';
  el.addEventListener('click', e => {
    const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; const x = $('#calcx');
    if (k === '=') return applyCalc(); if (k === 'C') x.value = ''; else if (k === '⌫') x.value = x.value.slice(0, -1); else x.value += k;
    calcPreview(); x.focus();
  });
  $('#calcx').addEventListener('input', calcPreview);
  document.addEventListener('keydown', calcKeys, true); document.addEventListener('mousedown', calcOutside, true);
  calcPreview(); const x = $('#calcx'); x.focus(); x.setSelectionRange(x.value.length, x.value.length); // cursor at the end, ready for "+75"
}
function setShare(pid, who, value) { // one person's amount is set; the other becomes the rest
  commit(d => {
    const t = d.transactions.find(x => x.id === cardId); if (!t) throw new Error('That transaction no longer exists — reloaded.');
    const o = pid ? (t.parts || []).find(p => p.id === pid) : t; if (!o || !o.split) return;
    const base = Math.abs(o.amt || 0), val = Math.min(base, Math.max(0, round2(value)));
    o.split = { owes: who === 'them' ? val : round2(base - val), who: o.split.who, ...(o.split.requested ? { requested: o.split.requested } : {}), ...(o.split.group ? { group: o.split.group } : {}) };
  });
}
function onSplitEdit(el, f) { // the split menu (who), either person's typed amount, and which owed item a payment line covers
  const id = cardId, line = el.closest('.line'), pid = line ? +line.dataset.pid : 0, v = el.value; let newName = '';
  if ((f === 'split' || f === 'psplit' || f === 'splitall') && v === '__new') { newName = (prompt('Who are you splitting this with? (a name, e.g. Alex)') || '').trim(); if (!newName) return renderCard(); }
  commit(d => {
    const t = d.transactions.find(x => x.id === id); if (!t) throw new Error('That transaction no longer exists — reloaded.');
    if (f === 'groupall') { const g = v.trim().replace(/\s+/g, ' ').slice(0, 60); for (const p of t.parts || []) if (p.split) { if (g) p.split.group = g; else delete p.split.group; } return; } // every split line into one group
    if (f === 'splitall') { // every spending line: the same person (a new split starts 50/50, an existing one keeps its amounts), or no split
      let who = null; if (v === '__new') { d.people = d.people || []; who = d.people.reduce((m, p) => Math.max(m, p.id), 0) + 1; d.people.push({ id: who, name: newName }); } else if (v !== '__none') who = +v.slice(1);
      for (const p of t.parts || []) { if ((p.amt || 0) >= 0) continue; if (who == null) delete p.split; else if (p.split) p.split = { ...p.split, who }; else p.split = newSplit(Math.abs(p.amt || 0), null, who); }
      return;
    }
    const o = pid ? (t.parts || []).find(p => p.id === pid) : t; if (!o) throw new Error('That line no longer exists — reloaded.');
    const base = Math.abs(o.amt || 0), keep = { ...(o.split?.requested ? { requested: o.split.requested } : {}), ...(o.split?.group ? { group: o.split.group } : {}) };
    if (f === 'group' || f === 'pgroup') { if (o.split) { const g = v.trim().replace(/\s+/g, ' ').slice(0, 60); if (g) o.split.group = g; else delete o.split.group; } return; }
    if (f === 'split' || f === 'psplit') {
      if (v === '') delete o.split;
      else {
        let who; if (v === '__new') { d.people = d.people || []; who = d.people.reduce((m, p) => Math.max(m, p.id), 0) + 1; d.people.push({ id: who, name: newName }); } else who = +v.slice(1);
        o.split = o.split ? { ...o.split, who } : newSplit(base, null, who); // a new split starts 50/50
      }
    } else if (['share', 'pshare', 'yours', 'pyours'].includes(f)) { // type either person's amount; the other becomes the rest
      if (o.split) { const val = Math.min(base, round2(Math.abs(+v) || 0)); o.split = { owes: f.endsWith('yours') ? round2(base - val) : val, who: o.split.who, ...keep }; }
    } else if (f === 'pcover') {
      if (!v) delete o.covers;
      else { const [tx, part] = v.split(':').map(Number); o.covers = { tx, part: part || null }; const it = owedItems().find(i => i.key === v); if (it && !o.amt) { o.amt = it.out; if (!o.desc) o.desc = it.desc; } } // a new line starts at what's still owed
    }
  });
}
function onCardEdit(e) {
  const el = e.target, f = el.dataset.f; if (!f) return;
  if (['split', 'psplit', 'splitall', 'groupall', 'share', 'pshare', 'yours', 'pyours', 'pcover', 'group', 'pgroup'].includes(f)) return onSplitEdit(el, f);
  const id = cardId, line = el.closest('.line'); let v = el.value, wasIncoming = (D.transactions.find(x => x.id === id)?.amt || 0) > 0;
  const refresh = () => { if ($('#tb')) body(); const t = D.transactions.find(x => x.id === id); if (t && $('#crest')) $('#crest').innerHTML = restHtml(t); updSums(); if (f === 'rec' || f === 'prec' || f === 'desc' || f === 'cat' || f === 'from' || f === 'to' || (f === 'amt' && t && ((t.amt || 0) > 0) !== wasIncoming)) renderCard(); }; // an amount that turns a charge into a payment (or back) changes the whole card // update the list behind, the remainder and the split summaries, but never rebuild the card mid-typing
  if (line) {
    const pid = +line.dataset.pid, key = { pdesc: 'desc', pamt: 'amt', prec: 'rec', pexcl: 'excluded' }[f], sign = Math.sign(D.transactions.find(x => x.id === id)?.amt) || -1;
    if (f === 'pexcl') v = el.checked;
    if (f === 'pamt') { v = v === '' ? null : sign * Math.abs(round2(+v)); el.value = v ?? ''; } // same sign as the charge, so you can just type 118.20
    flash(el, commit(d => {
      const p = (d.transactions.find(x => x.id === id)?.parts || []).find(x => x.id === pid); if (!p) throw new Error('That line no longer exists — reloaded.');
      if (key === 'excluded') { if (v) p.excluded = true; else delete p.excluded; } else { p[key] = v; if (key === 'rec') delete p.excluded; if (key === 'amt') resplit(d, p); }
    }, { redraw: false }).then(refresh));
    return;
  }
  if (f === 'date' && !v) return;
  if (f === 'amt') v = v === '' ? null : round2(+v);
  flash(el, commit(d => {
    const t = d.transactions.find(x => x.id === id); if (!t) throw new Error('That transaction no longer exists — reloaded.');
    if (f === 'excluded') { if (el.checked) t.excluded = true; else delete t.excluded; }
    else { t[f] = v; if (f === 'rec') { delete t.excluded; for (const p of t.parts || []) { p.rec = v; delete p.excluded; } } /* the lines follow it */ if (!(t.parts || []).length) { if (f === 'amt') resplit(d, t); } }
  }, { redraw: false }).then(refresh));
}
async function onCardClick(e) {
  const b = e.target.closest('[data-act]'); if (!b) return; const act = b.dataset.act, id = cardId, t = D.transactions.find(x => x.id === id);
  if (act === 'close') closeCard();
  else if (act === 'suggest') { const sg = t && suggestFor(t); if (sg) commit(d => { const x = d.transactions.find(q => q.id === id); if (x) for (const [k, v] of sg.fill) if (!x[k]) x[k] = v; }); }
  else if (act === 'calc') openCalc(b);
  else if (act === 'prev' || act === 'next') { const i = cardIds.indexOf(id), j = act === 'prev' ? i - 1 : i + 1; if (cardIds[j] != null) { document.activeElement?.blur?.(); cardNew = null; openCard(cardIds[j]); } }
  else if (act === 'padd') {
    let pid; await commit(d => { const x = d.transactions.find(q => q.id === id); if (!x) throw new Error('That transaction no longer exists — reloaded.'); x.parts ??= []; if (!x.parts.length) delete x.split; /* once it has lines, they carry the split */ pid = x.parts.reduce((m, p) => Math.max(m, p.id), 0) + 1; x.parts.push({ id: pid, desc: '', amt: null, rec: x.rec || '' }); });
    $(`#drawer .line[data-pid="${pid}"] [data-f="pdesc"]`)?.focus();
  } else if (act === 'pdel') {
    const pid = +b.closest('.line').dataset.pid;
    commit(d => { const x = d.transactions.find(q => q.id === id); if (!x) return; x.parts = (x.parts || []).filter(p => p.id !== pid); if (!x.parts.length) delete x.parts; });
  } else if (act === 'sreq') { // mark an owed item requested (today) or clear that
    const k = b.dataset.key; commit(() => { const i = owedItems().find(x => x.key === k); if (i) { if (i.o.split.requested) delete i.o.split.requested; else i.o.split.requested = today(); } });
  } else if (act === 'coverreq') { // add a line for each item still owed from one request
    const date = b.dataset.date, who = b.dataset.who;
    commit(d => {
      const x = d.transactions.find(q => q.id === id); if (!x) throw new Error('That transaction no longer exists — reloaded.');
      x.parts ??= []; let pid = x.parts.reduce((m, p) => Math.max(m, p.id), 0); const mine = new Set(x.parts.filter(p => p.covers).map(p => `${p.covers.tx}:${p.covers.part || 0}`));
      for (const i of owedItems()) if (i.requested === date && String(i.who) === who && i.out > 0.004 && !mine.has(i.key)) x.parts.push({ id: ++pid, desc: i.desc, amt: i.out, rec: '', covers: { tx: i.tx, part: i.part || null } });
    });
  } else if (act === 'addtag') { const g = b.dataset.tag; if (!t || tagsOf(t).includes(g)) return; commit(d => { const x = d.transactions.find(q => q.id === id); if (x) x.notes = (String(x.notes ?? '').trim() + ' ' + g).trim(); });
  } else if (act === 'unnopay') { commit(d => { const x = d.transactions.find(q => q.id === id); if (x) delete x.noPay; });
  } else if (act === 'unpair') { commit(d => unpairTx(d, id));
  } else if (act === 'mkpair') { // add the opposite side of a transfer and link the two
    let nid; await commit(d => {
      const x = d.transactions.find(q => q.id === id); if (!x || !x.amt) throw new Error('That transaction no longer exists — reloaded.');
      nid = d.transactions.reduce((m, q) => Math.max(m, q.id), 0) + 1;
      d.transactions.push({ id: nid, date: x.date, desc: x.desc || 'Transfer', cat: x.cat || '', amt: round2(-x.amt), from: x.from || '', to: x.to || '', notes: '', work: '', rec: '', pair: id }); x.pair = nid;
    });
    cardNew = null; openCard(nid); setStatus('Saved · created the other side — check its accounts');
  } else if (act === 'notdup') { commit(d => { const x = d.transactions.find(q => q.id === id); if (x) x.dupOk = true; });
  } else if (act === 'dup') {
    let nid; await commit(d => {
      const x = d.transactions.find(q => q.id === id); if (!x) throw new Error('That transaction no longer exists — reloaded.');
      nid = d.transactions.reduce((m, q) => Math.max(m, q.id), 0) + 1;
      const cp = JSON.parse(JSON.stringify(x)); cp.id = nid; cp.date = today(); delete cp.excluded;
      for (const o of [cp, ...(cp.parts || [])]) { if (o.split) delete o.split.requested; delete o.covers; } // a copy hasn't been requested or matched to anything yet
      d.transactions.push(cp);
    });
    cardNew = null; openCard(nid); setStatus('Duplicated — dated today');
  } else if (act === 'tpl') {
    const name = (prompt('Name this template:', t.desc || 'Template') || '').trim(); if (!name) return;
    commit(d => {
      d.settings ??= {}; const L = d.settings.templates ??= [], x = d.transactions.find(q => q.id === id); if (!x) return;
      const tp = { id: L.reduce((m, q) => Math.max(m, q.id), 0) + 1, name, desc: x.desc || '', cat: x.cat || '', amt: x.amt ?? null, from: x.from || '', to: x.to || '', rec: x.rec || '', notes: x.notes || '', ...(x.split ? { split: { who: x.split.who } } : {}) };
      const i = L.findIndex(q => q.name === name); if (i >= 0) { tp.id = L[i].id; L[i] = tp; } else L.push(tp); // same name replaces
    }).then(() => setStatus('Template saved'));
  } else if (act === 'rcptadd') rcptAdd(t);
  else if (act === 'rcptopen') rcptOpen((t.receipts || [])[+b.dataset.i]);
  else if (act === 'rcptdel') commit(d => { const x = d.transactions.find(q => q.id === id); if (x?.receipts) { x.receipts.splice(+b.dataset.i, 1); if (!x.receipts.length) delete x.receipts; } });
  else if (act === 'del') {
    if (confirm(`Delete "${t.desc || 'this transaction'}"${(t.parts || []).length ? ' and its line items' : ''}?`)) { cardNew = null; closeCard(); commit(d => { d.transactions = d.transactions.filter(x => x.id !== id); for (const x of d.transactions) if (x.pair === id) delete x.pair; }); }
  }
}
// recurring-item tags live on transactions and on their line items
const retag = (d, from, to) => { if (!from) return; /* a blank name means 'no tag' — never rename that */ for (const t of d.transactions) { if (t.rec === from) t.rec = to; for (const p of t.parts || []) if (p.rec === from) p.rec = to; } };
const tagCount = name => D.transactions.reduce((a, t) => a + (t.rec === name ? 1 : 0) + (t.parts || []).filter(p => p.rec === name).length, 0);

/* ───────── splits with other people: what's owed to you, requests, and the payments that cover them ─────────
   people:       d.people = [{ id, name }] — whoever you split things with (a roommate, a parent, a friend…)
   a split:      o.split = { owes, who, even?, requested? } on a transaction (no lines) or on a line — `owes` is that person's share, `who` is their id; you pay the rest.
                 It starts 50/50 (`even`: it follows the amount if that changes); typing or calculating either amount makes it your own number.
   a payment:    an incoming transaction whose lines each carry  covers: { tx, part }  (which owed item it settles) */
const peopleList = () => D.people || [];
const whoName = (d, id) => (d.people || []).find(p => p.id === id)?.name || 'Them';
const halfOf = base => Math.floor(Math.abs(base || 0) * 50 + 1e-7) / 100; // 50/50, their half rounded down to the cent so any stray half cent is yours
const newSplit = (base, prev, who) => ({ owes: halfOf(base), who, even: true, ...(prev?.requested ? { requested: prev.requested } : {}) });
const resplit = (d, o) => { // the amount changed: an untouched 50/50 stays 50/50; a split you adjusted keeps your number (capped at the new total)
  const s = o.split; if (!s) return; const base = Math.abs(o.amt || 0);
  s.owes = s.even ? halfOf(base) : Math.min(s.owes || 0, base);
};
function owedItems() { // everything owed to you: one per split charge or split line, with what's been paid against it
  const covered = {}, items = [];
  for (const t of D.transactions) for (const p of t.parts || []) if (p.covers) { const k = `${p.covers.tx}:${p.covers.part || 0}`; covered[k] = round2((covered[k] || 0) + (p.amt || 0)); }
  const mkItem = (t, p) => {
    const o = p || t, sp = o.split, k = `${t.id}:${p ? p.id : 0}`, paid = covered[k] || 0;
    return { key: k, tx: t.id, part: p ? p.id : 0, o, who: sp.who, date: t.date, desc: (p && p.desc) || t.desc || '(no description)', parent: t.desc, total: Math.abs(o.amt || 0), owes: sp.owes || 0, requested: sp.requested || '', group: sp.group || '', paid, out: round2(Math.max(0, (sp.owes || 0) - paid)) };
  };
  for (const t of D.transactions) {
    if ((t.parts || []).length) { for (const p of t.parts) if (p.split && (p.amt || 0) < 0 && p.split.owes > 0.004) items.push(mkItem(t, p)); }
    else if (t.split && (t.amt || 0) < 0 && t.split.owes > 0.004) items.push(mkItem(t, null));
  }
  return items.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (a.tx - b.tx) || (a.part - b.part)));
}
const itemStatus = i => i.out <= 0.004 ? 'paid' : i.paid > 0.004 ? 'partial' : i.requested ? 'requested' : 'open';
const statusHtml = i => { const s = itemStatus(i); return s === 'paid' ? '<span class="st st-paid">Paid ✓</span>' : s === 'partial' ? `<span class="st st-part">Partial · ${money(i.paid)} of ${money(i.owes)}</span>` : s === 'requested' ? `<span class="st st-req">Requested ${fmt(i.requested)}</span>` : '<span class="st st-open">Not requested</span>'; };
const monthName = m => new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
function requestText(its, group) { // an itemized message you can paste into whatever you use to ask
  const months = [...new Set(its.map(i => i.date.slice(0, 7)))].sort(), head = group ? `Here's what you owe for ${group}:` : months.length === 1 ? `Here's what you owe for ${monthName(months[0])}:` : "Here's what you owe:";
  return [head, ...its.map(i => `${i.desc}${months.length > 1 ? ` (${fmt(i.date)})` : ''}: ${money(i.out)}`), `Total: ${money(round2(its.reduce((a, i) => a + i.out, 0)))}`].join('\n');
}
async function copyText(txt) { try { await navigator.clipboard.writeText(txt); setStatus('Message copied ✓'); } catch { prompt('Copy this message:', txt); } }
const markRequested = keys => commit(() => { for (const i of owedItems()) if (keys.includes(i.key) && !i.o.split.requested) i.o.split.requested = today(); });

/* ───────── the "Owed to me" tab ───────── */
const PAY_APPS = /venmo|zelle|cash ?app|paypal|apple cash/i; // common person-to-person payment apps, used only to suggest which incoming transactions might be a payback
let owedBy = (() => { try { return localStorage.getItem('owed-by') === 'group' ? 'group' : 'date'; } catch { return 'date'; } })(), owedPop = null, owedAn = false, showPeople = false, showSettled = (() => { try { return localStorage.getItem('owed-settled') === '1'; } catch { return false; } })(), personFilter = (() => { try { const v = localStorage.getItem('owed-who'); return v && v !== 'all' ? +v : 'all'; } catch { return 'all'; } })();
function vOwed() {
  const all = owedItems(), ids = [...new Set([...peopleList().map(p => p.id), ...all.map(i => i.who)])];
  personFilter = 'all'; // (each person has their own card now)
  const items = personFilter === 'all' ? all : all.filter(i => i.who === personFilter), shownIds = personFilter === 'all' ? ids : [personFilter];
  const open = items.filter(i => itemStatus(i) === 'open'), asked = items.filter(i => ['requested', 'partial'].includes(itemStatus(i)));
  const owed = sumOf(items.map(i => i.owes)), paid = sumOf(items.map(i => Math.min(i.paid, i.owes))), outstanding = round2(owed - paid);
  const hints = sumOf(all.map(i => i.out)) > 0.004 ? D.transactions.filter(t => (t.amt || 0) > 0 && !t.noPay && (PAY_APPS.test(t.from) || PAY_APPS.test(t.desc)) && !(t.parts || []).some(p => p.covers)).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5) : [];
  const byKey = new Map(all.map(i => [i.key, i])), payers = t => [...new Set(t.parts.filter(p => p.covers).map(p => byKey.get(`${p.covers.tx}:${p.covers.part || 0}`)?.who).filter(w => w != null))];
  const allPays = D.transactions.filter(t => (t.parts || []).some(p => p.covers) && (personFilter === 'all' || payers(t).includes(personFilter))).sort((a, b) => (a.date < b.date ? 1 : -1)), pays = showSettled ? allPays : allPays.slice(0, 5);
  const row = i => `<tr data-key="${i.key}"><td class="t">${fmt(i.date)}</td><td class="t link" data-open="${i.tx}" title="${esc(i.parent)} — open">${esc(i.desc)}</td><td class="t num">${money(i.total)}</td><td class="t num"><b>${money(i.owes)}</b></td><td class="t">${statusHtml(i)}</td>
    <td class="c">${i.out > 0.004 ? (i.requested ? '<button class="btn ghost sm" data-act="unreq">Clear request</button>' : '<button class="btn sm" data-act="req">Request</button>') : ''}</td></tr>`;
  const section = (m, mine, byG) => { // one block of a person's items: a month, or a group
    const whole = mine.filter(i => (byG ? (i.group || '') === m : i.date.startsWith(m))), its = showSettled ? whole : whole.filter(i => i.out > 0.004), o = sumOf(whole.map(i => i.owes)), p = sumOf(whole.map(i => Math.min(i.paid, i.owes))), un = whole.filter(i => itemStatus(i) === 'open'), out = whole.filter(i => i.out > 0.004);
    return `<div class="rmsec" ${byG ? `data-g="${esc(m)}"` : `data-m="${m}"`}><div class="rmh"><h3>${byG ? (m ? esc(m) : 'No group') : monthName(m)}</h3><span class="muted">Owed <b>${money(o)}</b> · Outstanding <b>${money(round2(o - p))}</b></span>
      ${un.length ? `<button class="btn sm" data-act="reqmonth">Request ${byG ? 'this group' : 'this month'} (${un.length})</button>` : ''}${out.length ? '<button class="btn ghost sm" data-act="copymonth">Copy message</button>' : ''}</div>
      <div class="wrap"><table class="plain"><thead><tr><th>Date</th><th>Item</th><th class="r">Total</th><th class="r">Owes you</th><th>Status</th><th></th></tr></thead><tbody>${its.map(row).join('')}</tbody></table></div></div>`;
  };
  const stLine = (np, aw, p) => `${np > 0.004 ? `<span class="st st-open">${money(np)} not requested</span>` : ''}${aw > 0.004 ? `<span class="st st-req">${money(aw)} awaiting payment</span>` : ''}`;
  const stats = id => { const mine = items.filter(i => i.who === id), live = mine.filter(i => i.out > 0.004), un = mine.filter(i => itemStatus(i) === 'open');
    return { mine, live, un, out: sumOf(live.map(i => i.out)), np: sumOf(un.map(i => i.out)), aw: sumOf(mine.filter(i => ['requested', 'partial'].includes(itemStatus(i))).map(i => i.out)), p: sumOf(mine.map(i => Math.min(i.paid, i.owes))) }; };
  const block = id => { // one card per person: what they owe, where it stands, and the actions; "Show items" pops their items out
    const { live, un, out, np, aw, p } = stats(id);
    return `<section class="pblock pcard${aw > 0.004 ? ' asked' : ''}" data-who="${id}">
      <div class="pc-top" data-act="pshow" title="Show the items"><div><h2>${esc(whoName(D, id))}</h2><span class="muted">${live.length ? `${live.length} item${live.length === 1 ? '' : 's'} owed` : 'All settled ✓'}</span></div><div class="pc-amt"><b class="${out > 0.004 ? '' : 'muted'}">${money(out)}</b><span>owes you</span></div></div>
      <div class="pc-st">${stLine(np, aw, p)}</div>
      <div class="pc-btns">${un.length ? `<button class="btn sm" data-act="reqperson" title="Mark everything not yet requested as requested, and copy the message">Request all (${un.length})</button>` : ''}${live.length ? '<button class="btn ghost sm" data-act="copyperson" title="Copy the message for everything still owed — nothing gets marked as requested">Copy message</button>' : ''}<button class="btn ghost sm" data-act="pshow">Show items</button></div></section>`;
  };
  const popup = id => { // the pop-out: everything for one person, by month
    const { mine, live, un, out, np, aw, p } = stats(id), shown = mine.filter(i => showSettled || i.out > 0.004), byG = owedBy === 'group' && mine.some(i => i.group);
    const latest = k => shown.filter(i => (i.group || '') === k).reduce((m, i) => (i.date > m ? i.date : m), ''); // groups: the most recent first, "No group" last
    const months = byG ? [...new Set(shown.map(i => i.group || ''))].sort((a, b) => (!a ? 1 : !b ? -1 : latest(a) < latest(b) ? 1 : -1)) : [...new Set(shown.map(i => i.date.slice(0, 7)))].sort().reverse();
    return `<div class="opscrim" id="opscrim"><div class="oppop pblock" data-who="${id}">
      <div class="oph"><div><h2>${esc(whoName(D, id))}</h2><div class="pc-st">${stLine(np, aw, p)}</div></div><div class="pc-amt"><b class="${out > 0.004 ? '' : 'muted'}">${money(out)}</b><span>owes you</span></div><button class="x" data-act="pclose" title="Close (Esc)">✕</button></div>
      <div class="pc-btns">${un.length ? `<button class="btn sm" data-act="reqperson" title="Mark everything not yet requested as requested, and copy the message">Request all (${un.length})</button>` : ''}${live.length ? '<button class="btn ghost sm" data-act="copyperson" title="Copy the message for everything still owed — nothing gets marked as requested">Copy message</button>' : ''}${mine.some(i => i.group) || owedBy === 'group' ? `<span class="seg" title="How to list ${esc(whoName(D, id))}'s items"><button class="btn ghost sm${byG ? '' : ' on'}" data-act="by" data-by="date">By date</button><button class="btn ghost sm${byG ? ' on' : ''}" data-act="by" data-by="group">By group</button></span>` : ''}</div>
      ${months.map(m => section(m, mine, byG)).join('') || `<p class="muted">${mine.length ? 'Nothing outstanding. Tick “Show settled” to see what has been paid.' : 'Nothing split with them yet.'}</p>`}</div></div>`;
  };
  const analysis = () => { // a pop-out: how much of everything split with others has come back, and how fast
    const byW = new Map(); for (const i of all) { const o = byW.get(i.who) || { n: 0, owed: 0, paid: 0, done: 0 }; o.n++; o.owed += i.owes; o.paid += Math.min(i.paid, i.owes); if (i.out <= 0.004) o.done++; byW.set(i.who, o); }
    const owedAll = sumOf(all.map(i => i.owes)), paidAll = sumOf(all.map(i => Math.min(i.paid, i.owes))), days = [];
    for (const t of D.transactions) for (const p of t.parts || []) if (p.covers) { const i = byKey.get(`${p.covers.tx}:${p.covers.part || 0}`); if (i && i.requested) days.push(dayDiff(i.requested, t.date)); }
    const avg = days.length ? Math.round(days.reduce((a, b) => a + b, 0) / days.length) : null, pct = owedAll > 0 ? Math.round(paidAll / owedAll * 100) : null;
    return `<div class="opscrim" id="opscrim"><div class="oppop"><div class="oph"><div><h2>Payback analysis</h2><div class="pc-st muted">Everything you have split with someone, and how much of it has come back</div></div><button class="x" data-act="pclose" title="Close (Esc)">✕</button></div>
      <div class="cards"><div><b>${money(owedAll)}</b><span>split with others, in all</span></div><div><b>${money(paidAll)}</b><span>paid back${pct != null ? ` · ${pct}%` : ''}</span></div><div><b>${money(round2(owedAll - paidAll))}</b><span>still owed</span></div><div><b>${avg == null ? '—' : `${avg} day${avg === 1 ? '' : 's'}`}</b><span>${avg == null ? 'no paid requests yet' : `from asking to being paid, on average (${days.length} payment${days.length === 1 ? '' : 's'})`}</span></div></div>
      <div class="wrap"><table class="plain"><thead><tr><th>Person</th><th class="r">Items</th><th class="r">Settled</th><th class="r">Owed</th><th class="r">Paid back</th><th class="r">Outstanding</th></tr></thead><tbody>${[...byW].map(([w, o]) => `<tr><td class="t">${esc(whoName(D, w))}</td><td class="t num">${o.n}</td><td class="t num">${o.done}</td><td class="t num">${money(round2(o.owed))}</td><td class="t num">${money(round2(o.paid))}</td><td class="t num">${money(round2(o.owed - o.paid))}</td></tr>`).join('')}</tbody></table></div></div></div>`;
  };
  const blocks = shownIds.filter(id => showSettled || items.some(i => i.who === id && i.out > 0.004));
  const peoplePanel = showPeople ? `<div class="panel pop" id="ppanel"><button class="x popx" data-act="popclose" title="Close (Esc)">✕</button><b>People</b> <span class="muted">— whoever you split things with</span>
    ${peopleList().map(p => `<div class="rrow" data-person="${p.id}"><input data-pn value="${esc(p.name)}" placeholder="Name"><button class="x" data-act="delperson" title="Remove this person">✕</button></div>`).join('')}
    <form class="rrow" id="pnew"><input name="n" placeholder="Add a person…" required><button class="btn sm">Add</button></form></div>` : '';
  $('#view').innerHTML = `<div id="rm">
  <div class="cards"><div><b>${money(outstanding)}</b><span>owed to you${personFilter === 'all' ? '' : ` by ${esc(whoName(D, personFilter))}`}</span></div><div><b>${money(sumOf(open.map(i => i.out)))}</b><span>not yet requested</span></div><div><b>${money(sumOf(asked.map(i => i.out)))}</b><span>requested, awaiting payment</span></div></div>
  <div class="bar"><label title="Also show items that are fully paid back"><input id="settled" type="checkbox"${showSettled ? ' checked' : ''}> Show settled</label><button class="btn ghost" id="people">${showPeople ? 'Hide people' : 'People'}</button><button class="btn ghost" id="oan" title="How much has been paid back, and how quickly">Payback analysis</button></div>
  ${peoplePanel}
  ${hints.length ? `<div class="panel hint"><div class="hh"><b>Payments in that aren't matched to anything yet</b><span class="muted small">Venmo, Zelle and the like — they may be paybacks</span></div>${hints.map(t => `<div class="hrow"><span class="hd">${fmt(t.date)}</span><span class="hdesc" title="${esc(t.desc)}">${esc(t.desc)}</span><b class="num">${money(t.amt)}</b><span class="hbtns"><button class="btn ghost sm" data-open="${t.id}">Match it…</button><button class="btn ghost sm" data-nopay="${t.id}" title="This isn't a payback — stop showing it here">Ignore</button></span></div>`).join('')}</div>` : ''}
  ${blocks.length ? `<div class="pcards">${blocks.map(block).join('')}</div>` : shownIds.length ? '<p class="muted">Nothing outstanding — everyone has paid you back. Tick <b>Show settled</b> to see the history.</p>' : '<div class="card"><h2>Nothing split yet</h2><p>Open a transaction (or one of its line items) and choose <b>With someone new…</b> in the split menu. What each person owes you will collect here.</p></div>'}
  ${pays.length ? `<section class="dsec payrec"><h2>Payments received</h2><div class="wrap"><table class="plain pays"><thead><tr><th>Date</th><th>From</th><th>Payment</th><th class="r">Amount</th><th>Covers</th></tr></thead><tbody>${pays.map(t => `<tr><td class="t">${fmt(t.date)}</td><td class="t">${payers(t).map(w => esc(whoName(D, w))).join(', ')}</td><td class="t link" data-open="${t.id}">${esc(t.desc)}</td><td class="t num">${money(t.amt)}</td><td class="t cov">${t.parts.filter(p => p.covers).map(p => { const i = byKey.get(`${p.covers.tx}:${p.covers.part || 0}`); return `${esc(i ? i.desc : p.desc || 'an item')} ${money(p.amt)}`; }).join(' · ')}</td></tr>`).join('')}</tbody></table></div>${allPays.length > pays.length ? `<p class="muted small">${allPays.length - pays.length} earlier — tick <b>Show settled</b> to see them all.</p>` : ''}</section>` : ''}${owedPop != null && ids.includes(owedPop) ? popup(owedPop) : ''}${owedAn ? analysis() : ''}</div>`;

  const v = $('#rm'); // a fresh element each draw, so handlers never pile up
  const setFilter = f => { personFilter = f; try { localStorage.setItem('owed-who', String(f)); } catch {} render(); };
  v.addEventListener('click', e => {
    if (e.target.id === 'opscrim') { owedPop = null; owedAn = false; return render(); }
    const pf = e.target.closest('[data-pf]'); if (pf) return setFilter(pf.dataset.pf === 'all' ? 'all' : +pf.dataset.pf);
    const np = e.target.closest('[data-nopay]'); if (np) { const id = +np.dataset.nopay; return commit(d => { const x = d.transactions.find(q => q.id === id); if (x) x.noPay = true; }).then(() => setStatus('Saved · ignored (open the transaction to undo that, or Ctrl+Z)')); }
    const op = e.target.closest('[data-open]'); if (op) return openCard(+op.dataset.open);
    const b = e.target.closest('[data-act]'); if (!b) return; const act = b.dataset.act, tr = b.closest('tr'), sec = b.closest('.rmsec'), blk = b.closest('.pblock'), who = blk ? +blk.dataset.who : null;
    const mineOf = () => all.filter(i => i.who === who), inSec = i => (sec.dataset.g != null ? (i.group || '') === sec.dataset.g : i.date.startsWith(sec.dataset.m)), gName = sec && sec.dataset.g ? sec.dataset.g : '';
    if (act === 'pshow') { owedPop = who; return render(); }
    if (act === 'pclose') { owedPop = null; owedAn = false; return render(); }
    if (act === 'by') { owedBy = b.dataset.by === 'group' ? 'group' : 'date'; try { localStorage.setItem('owed-by', owedBy); } catch {} return render(); }
    if (act === 'req' || act === 'unreq') { const k = tr.dataset.key; if (act === 'req') markRequested([k]); else commit(() => { const i = owedItems().find(x => x.key === k); if (i) delete i.o.split.requested; }); }
    else if (act === 'reqmonth') { const its = mineOf().filter(i => inSec(i) && itemStatus(i) === 'open'); markRequested(its.map(i => i.key)).then(() => copyText(requestText(its, gName))); }
    else if (act === 'copymonth') copyText(requestText(mineOf().filter(i => inSec(i) && i.out > 0.004), gName));
    else if (act === 'reqperson') { const its = mineOf().filter(i => itemStatus(i) === 'open'); markRequested(its.map(i => i.key)).then(() => copyText(requestText(its))); }
    else if (act === 'copyperson') copyText(requestText(mineOf().filter(i => i.out > 0.004)));
    else if (act === 'delperson') { const id = +b.closest('.rrow').dataset.person; if (all.some(i => i.who === id)) return setStatus('They still have splits — clear those first', true); if (confirm(`Remove ${whoName(D, id)}?`)) commit(d => { d.people = d.people.filter(p => p.id !== id); }); }
  });
  $('#people').addEventListener('click', () => { showPeople = !showPeople; render(); }); $('#oan').addEventListener('click', () => { owedAn = true; render(); });
  $('#settled').addEventListener('change', e => { showSettled = e.target.checked; try { localStorage.setItem('owed-settled', showSettled ? '1' : '0'); } catch {} render(); });
  const pp = $('#ppanel');
  if (pp) {
    pp.addEventListener('change', e => { if (!e.target.matches('[data-pn]')) return; const id = +e.target.closest('.rrow').dataset.person, name = e.target.value.trim(); commit(d => { if (!name) throw new Error('A person needs a name.'); const p = d.people.find(x => x.id === id); if (!p) throw new Error('That person no longer exists — reloaded.'); p.name = name; }); });
    $('#pnew').addEventListener('submit', e => { e.preventDefault(); const n = e.target.n.value.trim(); if (n) commit(d => { (d.people || (d.people = [])).push({ id: d.people.reduce((m, p) => Math.max(m, p.id), 0) + 1, name: n }); }); });
  }
}

/* ───────── recurring: what you pay each month, worked out from the charges linked to each item ───────── */
const EVERY = { weekly: 7, biweekly: 14 }; // days between charges, for items that repeat every week or two
const nextYearly = (month, day) => { const T = today(), y = +T.slice(0, 4), d = mk(y, month, day); return d >= T ? d : mk(y + 1, month, day); };
const paidNow = i => { const L = i.last?.date, T = today(); if (!L) return false; return i.isYearly ? L.slice(0, 4) === T.slice(0, 4) && (!i.month || +L.slice(5, 7) === i.month) : L.slice(0, 7) >= T.slice(0, 7); }; // a charge for this month (this year, for a yearly item) is already recorded
const nextOf = i => {
  const T = today(), y = +T.slice(0, 4), m = +T.slice(5, 7);
  if (i.every) { // every 2 weeks / weekly: counted from a pay day you gave, or from the last charge; once this one is recorded, the one after it
    if (!i.anchor) return ''; const k = Math.ceil((dayNo(T) - dayNo(i.anchor)) / i.every); let n = shiftDay(i.anchor, k * i.every, 'd');
    if (i.last && dayNo(i.last.date) >= dayNo(n) - 3) n = shiftDay(n, i.every, 'd'); return n;
  }
  if (i.isYearly) { if (!(i.month && i.day)) return ''; const n = nextYearly(i.month, i.day); return paidNow(i) && n.slice(0, 4) === T.slice(0, 4) ? mk(y + 1, i.month, i.day) : n; }
  if (!i.day) return ''; const n = nextCharge(i.day); return paidNow(i) && n.slice(0, 7) === T.slice(0, 7) ? mk(y, m + 1, i.day) : n;
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const nextCharge = day => { const T = today(), y = +T.slice(0, 4), m = +T.slice(5, 7), d = mk(y, m, day); return d >= T ? d : mk(y, m + 1, day); };
const sumOf = a => round2(a.reduce((s, x) => s + (x || 0), 0));
function chargesByItem() { // { itemName: [{ date, cost, owes, mine, excluded }, …] newest first }. cost = the full charge, owes = the other person's share of it, mine = cost − owes. A charge with line items counts through its lines only, so nothing is counted twice
  const inc = new Set(D.recurring.filter(r => r.income).map(r => r.name)), out = {}, add = (name, date, cost, excluded, owes) => { if (!name) return; if (inc.has(name)) { cost = -cost; owes = 0; } /* income: a deposit counts as a positive amount */ (out[name] || (out[name] = [])).push({ date, cost, owes: owes || 0, mine: round2(cost - (owes || 0)), excluded: !!excluded }); };
  for (const t of D.transactions) { if (skipFut(t)) continue; if ((t.parts || []).length) for (const p of t.parts) add(p.rec, t.date, -(p.amt || 0), p.excluded, p.split?.owes); else add(t.rec, t.date, -(t.amt || 0), t.excluded, t.split?.owes); }
  for (const k in out) out[k].sort((a, b) => (a.date < b.date ? 1 : -1));
  return out;
}
const viewField = () => (D.settings?.recView === 'full' ? 'cost' : 'mine'); // Recurring and Trends show your share unless you pick the full amount
const rviewSel = () => `<label>Show <select id="rview"><option value="mine"${viewField() === 'mine' ? ' selected' : ''}>My share</option><option value="full"${viewField() === 'cost' ? ' selected' : ''}>Full amount</option></select></label>`;
function actualsByItem(ch = chargesByItem(), keptOnly = false, field = 'cost') { // { itemName: { 'YYYY-MM': amount } } — keptOnly leaves out charges you excluded from the calculations
  const out = {};
  for (const [name, list] of Object.entries(ch)) for (const c of list) { if (keptOnly && c.excluded) continue; const o = out[name] || (out[name] = {}), m = c.date.slice(0, 7); o[m] = round2((o[m] || 0) + c[field]); }
  return out;
}
// an item's monthly cost = the average of its last 3 months of linked charges ("variable" when those months differ); its day comes from you, or from its last charge
function derive(r, ch, only) { // only = 'mine' | 'cost' to ignore the Show setting
  const all = ch[r.name] || [], list = all.filter(c => !c.excluded), excluded = all.length - list.length, field = only || viewField();
  const avg3 = f => { const m = {}; for (const c of list) { const k = c.date.slice(0, 7); m[k] = round2((m[k] || 0) + c[f]); } const v = Object.keys(m).sort().slice(-3).map(k => m[k]); return { avg: v.length ? round2(v.reduce((a, b) => a + b, 0) / v.length) : null, varies: v.length > 1 && v.some(x => Math.abs(x - v[0]) > 0.005), months: Object.keys(m).length }; };
  const yearly = r.period === 'year', every = EVERY[r.period] || 0, yr = f => { const d = list[0]?.date; return d ? round2(list.filter(c => c.date === d).reduce((x, c) => x + c[f], 0)) : null; }; // a yearly item: its latest charge, shown as a monthly share (÷ 12)
  const mo12 = f => (yr(f) == null ? null : round2(yr(f) * (every ? 365 / every : 1) / 12)); // a yearly item: a twelfth; an every-2-weeks one: its latest charge × 26 ÷ 12
  const shown = yearly || every ? { avg: mo12(field), varies: false, months: list.length ? 1 : 0 } : avg3(field), full = yearly || every ? { avg: mo12('cost') } : avg3('cost'), lastDay = list[0]?.date;
  const last = lastDay ? { date: lastDay, cost: round2(list.filter(c => c.date === lastDay).reduce((x, c) => x + c[field], 0)) } : null; // everything charged on the newest day (a split charge's lines add up)
  return { monthly: shown.avg, full: full.avg, shared: shown.avg != null && full.avg != null && Math.abs(full.avg - shown.avg) > 0.004, last, variable: shown.varies, day: every ? null : r.dueDay || (lastDay ? +lastDay.slice(8, 10) : null), guessed: !every && !r.dueDay && !!lastDay, months: shown.months, excluded,
    every, per: every ? yr(field) : null, perFull: every ? yr('cost') : null, anchor: every ? r.anchor || lastDay || '' : '', isYearly: yearly, yearly: yearly ? yr(field) : null, yearlyFull: yearly ? yr('cost') : null, month: yearly ? r.dueMonth || (lastDay ? +lastDay.slice(5, 7) : null) : null, guessedMonth: yearly && !r.dueMonth && !!lastDay };
}
function dueIn(M, ch) { // what is expected in month M and hasn't been charged yet, for every active item: monthly ones on their due day, yearly ones in their month, every-2-weeks ones on each pay day → [{ r, i, date, amt }] by date
  const y = +M.slice(0, 4), mo = +M.slice(5, 7), out = [], start = mk(y, mo, 1), end = mk(y, mo, 31);
  for (const r of D.recurring) {
    if (!r.active || !r.name) continue;
    const i = derive(r, ch), all = ch[r.name] || [], list = all.filter(c => !c.excluded), amt = i.every ? i.per : (i.yearly ?? i.monthly);
    if (i.every) { // each pay day in the month with no charge within 3 days of it (and after its first charge)
      if (!i.anchor || !list.length) continue; const first = list[list.length - 1].date, used = new Set();
      for (let k = Math.ceil((dayNo(start) - dayNo(i.anchor)) / i.every); ; k++) {
        const date = shiftDay(i.anchor, k * i.every, 'd'); if (date > end) break; if (date <= first) continue;
        const hit = list.findIndex((x, j) => !used.has(j) && Math.abs(dayNo(x.date) - dayNo(date)) <= 3); if (hit >= 0) used.add(hit); else out.push({ r, i, date, amt });
      }
    } else if (i.day && !list.some(x => x.date.startsWith(M)) && all.some(x => x.date.slice(0, 7) <= M) && (!i.isYearly || i.month === mo)) out.push({ r, i, date: mk(y, mo, i.day), amt }); // (not before its first charge)
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
let collapsed = {}; try { collapsed = JSON.parse(localStorage.getItem('rec-collapsed')) || {}; } catch {}
const isCollapsed = key => collapsed[key] ?? (key === '#inactive'); // inactive items start folded away
let recDel = false, showGroups = false, recF = { q: '', rep: '', focus: false }; // Recurring: the filter box and the Repeats filter
const recSort = () => { const x = D.settings?.recSort; return x && TABLES.rec.some(c => c[0] === x.k) && (x.dir === 1 || x.dir === -1) ? x : null; };

function showCharges(r) { // jump to Transactions, filtered to what's counted toward this item
  if (!r || !r.name) return;
  Object.assign(F, FCLEAR, { rec: r.name }); closeCard(); view = 'transactions'; render(); scrollTo(0, 0);
}
const safeUrl = u => { u = String(u || '').trim(); if (!u) return ''; if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u; try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } }; // only web links
function recRow(r, i) {
  return `<tr data-id="${r.id}"${r.active ? '' : ' class="dim"'}>
    <td>${i.every ? `<input type="date" data-f="anchor" value="${esc(r.anchor || '')}" title="A day you are (or were) paid — it repeats every ${i.every === 14 ? '2 weeks' : 'week'}. Leave it blank to count from the last charge${i.anchor && !r.anchor ? ' (' + fmt(i.anchor) + ')' : ''}.">` : i.isYearly ? `<div class="linkcell"><select data-f="dueMonth" title="The month it's charged each year (grey = guessed from the last charge)" class="${r.dueMonth ? '' : 'guess'}"><option value="">${i.guessedMonth ? MONTHS[i.month - 1] : ''}</option>${MONTHS.map((m, n) => `<option value="${n + 1}"${r.dueMonth === n + 1 ? ' selected' : ''}>${m}</option>`).join('')}</select><input type="number" min="1" max="31" data-f="dueDay" class="num" value="${r.dueDay ?? ''}" placeholder="${i.guessed ? i.day : ''}" title="Day of the month it's charged. Grey = guessed from the last charge."></div>` : `<input type="number" min="1" max="31" data-f="dueDay" class="num" value="${r.dueDay ?? ''}" placeholder="${i.guessed ? i.day : ''}" title="Day of the month it's charged. Grey = guessed from the last charge.">`}</td>
    <td><input data-f="name" value="${esc(r.name)}" title="${esc(r.name)}"></td>
    <td>${comboHtml('group', 'group', r.income ? INC_G : r.group)}</td>
    <td><select data-f="period" title="How often it's charged"><option value=""${r.period ? '' : ' selected'}>Monthly</option><option value="year"${r.period === 'year' ? ' selected' : ''}>Yearly</option><option value="biweekly"${r.period === 'biweekly' ? ' selected' : ''}>Every 2 weeks</option><option value="weekly"${r.period === 'weekly' ? ' selected' : ''}>Weekly</option></select></td>
    <td class="t num">${i.monthly == null ? `<span class="muted" title="Tag a transaction or line item with this item and its amount appears here">${i.excluded ? 'all charges excluded' : 'no charges linked'}</span>` : `${i.variable ? '<span title="Varies month to month — average of the last 3">~</span>' : ''}${money(i.monthly)}${i.isYearly ? ` <span class="shr" title="A yearly charge of ${money(i.yearly)}, counted here as a twelfth each month">/mo</span>` : ''}${i.every ? ` <span class="shr" title="${money(i.per)} every ${i.every === 14 ? '2 weeks' : 'week'}, counted here as its monthly equivalent">/mo</span>` : ''}${i.shared ? ` <span class="shr" title="Your share of ${money(i.full)} — switch to Full amount to see the whole bill">÷</span>` : ''}`}</td>
    <td class="t lastc"${i.last ? ' title="Show this item’s charges"' : ''}>${i.last ? `${fmt(i.last.date)} · ${money(i.last.cost)}` : ''}</td>
    <td class="t">${r.active ? (nextOf(i) ? `<span${paidNow(i) && !i.every ? ` title="Already charged ${i.isYearly ? 'this year' : 'this month'} (${fmt(i.last.date)}), so this is the next one"` : ''}>${fmt(nextOf(i))}</span>` : '') : `<span class="muted" title="${r.inactiveSince ? 'Marked inactive on ' + fmt(r.inactiveSince) : 'Inactive (the date it was switched off wasn\'t recorded)'}">${r.inactiveSince ? 'off since ' + fmt(r.inactiveSince) : ''}</span>`}</td>
    <td><div class="linkcell"><input data-f="url" value="${esc(r.url || '')}" placeholder="Where you pay it…" title="A link to the page where you pay this">${safeUrl(r.url) ? `<a class="go" href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener noreferrer" title="Open ${esc(r.url)}">↗</a>` : ''}</div></td>
    <td class="c"><input type="checkbox" data-f="active"${r.active ? ' checked' : ''}></td>
    <td class="c"><button class="btn ghost sm" data-act="view" title="Show the transactions counted toward this item">View ›</button></td>
    ${recDel ? '<td class="c"><button class="x" data-act="del" title="Delete this item">✕</button></td>' : ''}</tr>`;
}
function vRecurring() {
  const items = D.recurring, ch = chargesByItem(), info = new Map(items.map(r => [r.id, derive(r, ch)])), active = items.filter(r => r.active);
  const rs = recSort(), recVal = (r, k) => { const i = info.get(r.id); return k === 'dueDay' ? (i.every ? dayOf(i) : i.day) : k === 'name' ? r.name.toLowerCase() : k === 'group' ? (r.group || '').toLowerCase() : k === 'repeats' ? (r.period ? 1 : 0) : k === 'monthly' ? i.monthly : k === 'last' ? i.last?.date : k === 'next' ? (r.active ? nextOf(i) : '') : k === 'url' ? (r.url || '').toLowerCase() : k === 'active' ? (r.active ? 1 : 0) : null; };
  const dayOf = i => (i.every ? (nextOf(i) ? +nextOf(i).slice(8) : 99) : i.day || 99), byDay = (a, b) => (dayOf(info.get(a.id)) - dayOf(info.get(b.id))) || a.name.localeCompare(b.name);
  const bySort = (a, b) => { const x = recVal(a, rs.k), y = recVal(b, rs.k), xe = x == null || x === '', ye = y == null || y === ''; if (xe || ye) return xe === ye ? byDay(a, b) : xe ? 1 : -1; return (x < y ? -1 : x > y ? 1 : 0) * rs.dir || byDay(a, b); };
  if (!recOrder) recOrder = items.slice().sort(rs ? bySort : byDay).map(r => r.id); // by day of month (or the column you clicked); kept stable while you edit
  for (const r of items) if (!recOrder.includes(r.id)) recOrder.push(r.id);
  const byId = new Map(items.map(r => [r.id, r])), rq = recF.q.trim().toLowerCase(), filtering = !!(rq || recF.rep), recMatch = r => (!rq || [r.name, r.group, r.url].some(x => String(x ?? '').toLowerCase().includes(rq))) && (!recF.rep || (r.period || 'month') === recF.rep), ordered = recOrder.filter(id => byId.has(id)).map(id => byId.get(id)).filter(recMatch);
  const spendAct = active.filter(r => !r.income), incA = active.filter(r => r.income), total = sumOf(spendAct.map(r => info.get(r.id).monthly)), unlinked = spendAct.filter(r => info.get(r.id).monthly == null).length;
  const incTotal = sumOf(incA.map(r => info.get(r.id).monthly)), nextInc = incA.map(r => ({ r, date: nextOf(info.get(r.id)) })).filter(x => x.date).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  const up = spendAct.filter(r => nextOf(info.get(r.id))).map(r => ({ r, i: info.get(r.id), date: nextOf(info.get(r.id)) })).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))[0];

  const names = D.groups.slice(); for (const r of ordered) if (r.active && r.group && !names.includes(r.group)) names.push(r.group); // a group named in the data but missing from the list still shows
  const sections = names.map(g => ({ key: g, name: g, items: ordered.filter(r => r.active && !r.income && r.group === g) }));
  const loose = ordered.filter(r => r.active && !r.group && !r.income); if (loose.length) sections.push({ key: '#none', name: 'Ungrouped', items: loose });
  const incItems = ordered.filter(r => r.active && r.income); if (!filtering || incItems.length) sections.unshift({ key: '#income', name: 'Income', items: incItems });
  const off = ordered.filter(r => !r.active), showOff = !!D.settings?.showInactive, offCount = off.length; if (off.length && showOff) sections.push({ key: '#inactive', name: 'Inactive', items: off, inactive: true });

  $('#view').innerHTML = `
  <div class="cards"><div><b>${money(total)}</b><span>per month · ${viewField() === 'cost' ? 'full amount' : 'your share'}${unlinked ? ` · ${unlinked} item${unlinked === 1 ? '' : 's'} with no charges linked yet` : ''}</span></div>
    ${incomeCardHtml(today().slice(0, 7))}
    ${incA.length ? `<div><b>${money(incTotal)}</b><span>income per month${nextInc ? ` · next pay ${fmt(nextInc.date)}` : ''}</span></div>` : ''}
    <div><b>${up ? fmt(up.date) : '—'}</b><span>${up ? `next up: ${esc(up.r.name)} · ${money(up.i.yearly ?? up.i.monthly)}` : 'next charge'}</span></div></div>
  <div class="bar"><button class="btn" id="addrec">+ Add item</button><button class="btn ghost" id="addinc" title="Money that comes in on a schedule — a paycheck, rent you receive. Pick Every 2 weeks (or Weekly) under Repeats.">+ Add income</button><button class="btn ghost" id="grp">${showGroups ? 'Hide groups' : 'Edit groups'}</button>
    <button class="btn ghost" id="expall">Expand all</button><button class="btn ghost" id="colall">Collapse all</button><button class="btn ghost${recDel ? ' on' : ''}" id="recdel" title="Show a ✕ on each item so you can delete one">${recDel ? 'Done deleting' : 'Delete items…'}</button>
    <input id="rq" type="search" placeholder="Filter…" value="${esc(recF.q)}" title="Show only items whose name, group or link contains this"><select id="rrep" title="Show only monthly or only yearly items"><option value="">Repeats: any</option><option value="month"${recF.rep === 'month' ? ' selected' : ''}>Monthly</option><option value="year"${recF.rep === 'year' ? ' selected' : ''}>Yearly</option></select>
    <label title="Inactive items are hidden unless this is ticked"><input id="showoff" type="checkbox"${showOff ? ' checked' : ''}> Show inactive${offCount ? ` (${offCount})` : ''}</label>${rviewSel()} ${incomeSelHtml()} ${futHtml()}</div>
  ${showGroups ? `<div class="panel pop" id="gpanel"><button class="x popx" data-act="popclose" title="Close (Esc)">✕</button><b>Groups</b> <span class="muted">— the categories your items are sorted into</span>
    ${D.groups.map(g => `<div class="grow" data-g="${esc(g)}"><input data-gname value="${esc(g)}"><button class="btn ghost sm" data-act="gup" title="Move up">↑</button><button class="btn ghost sm" data-act="gdown" title="Move down">↓</button><button class="x" data-act="gdel" title="Delete group">✕</button></div>`).join('')}
    <form class="grow" id="gnew"><input name="g" placeholder="New group…" required><button class="btn sm">Add</button></form></div>` : ''}
  ${tableHtml('rec', 'rb', TABLES.rec.filter(c => recDel || c[0] !== 'del'), rs || { k: '' }, true)}`;

  $('#rb').innerHTML = sections.filter(s => !filtering || s.items.length).map(s => {
    const n = s.items.length, col = filtering ? false : isCollapsed(s.key), sub = s.inactive ? '<span class="gt"></span>' : `<span class="gt">${money(sumOf(s.items.map(r => info.get(r.id).monthly)))}</span>`;
    return `<tr class="grp" data-key="${esc(s.key)}"><td colspan="${recDel ? 11 : 10}"><div class="gh"><button class="tog" data-act="tog" title="Show / hide">${col ? '▸' : '▾'}</button><b>${esc(s.name)}</b><span class="muted">${n} item${n === 1 ? '' : 's'}</span>${sub}${s.inactive ? '' : '<button class="btn ghost sm" data-act="addto">+ Add</button>'}</div></td></tr>` + (col ? '' : s.items.map(r => recRow(r, info.get(r.id))).join(''));
  }).join('') || `<tr><td colspan="${recDel ? 11 : 10}" class="t muted">No recurring items yet.</td></tr>`;
  cellKeys($('#rb'));

  const add = async (group, income) => {
    let id; await commit(d => { id = d.recurring.reduce((m, r) => Math.max(m, r.id), 0) + 1; d.recurring.push({ id, name: '', group: income || group === '#none' ? '' : group, dueDay: null, active: true, ...(income ? { income: true, period: 'biweekly' } : {}) }); });
    $(`tr[data-id="${id}"] [data-f="name"]`)?.focus();
  };
  $('#addrec').addEventListener('click', () => add('')); $('#addinc').addEventListener('click', () => add('', true));
  const foldAll = to => { for (const s of sections) collapsed[s.key] = to; try { localStorage.setItem('rec-collapsed', JSON.stringify(collapsed)); } catch {} render(); };
  $('#expall').addEventListener('click', () => foldAll(false)); $('#colall').addEventListener('click', () => foldAll(true));
  $('#recdel').addEventListener('click', () => { recDel = !recDel; render(); });
  const rqEl = $('#rq'); rqEl.addEventListener('input', () => { recF.q = rqEl.value; recF.focus = true; render(); }); $('#rrep').addEventListener('change', e => { recF.rep = e.target.value; render(); });
  if (recF.focus) { recF.focus = false; rqEl.focus(); rqEl.setSelectionRange(rqEl.value.length, rqEl.value.length); }
  $('table[data-key=rec] thead').addEventListener('click', e => { // click a column to sort; click again to flip; a third time puts it back to by-day order
    if (e.target.closest('.rz')) return; const th = e.target.closest('th.sortable'); if (!th) return; const k = th.dataset.k, cur = recSort(), first = k === 'monthly' || k === 'last' ? -1 : 1;
    recOrder = null; setSetting('recSort', !cur || cur.k !== k ? { k, dir: first } : cur.dir === first ? { k, dir: -first } : null);
  });
  $('#showoff').addEventListener('change', e => setSetting('showInactive', e.target.checked));
  $('#rview').addEventListener('change', e => setSetting('recView', e.target.value));
  wireIncomeSel();
  $('#grp').addEventListener('click', () => { showGroups = !showGroups; render(); });

  $('#rb').addEventListener('change', e => {
    const el = e.target, f = el.dataset.f; if (!f) return; const id = +el.closest('tr').dataset.id; let v = el.value;
    if (f === 'active') v = el.checked;
    else if (f === 'dueDay') v = v === '' ? null : Math.min(31, Math.max(1, Math.round(+v)));
    else if (f === 'dueMonth') v = v === '' ? null : Math.min(12, Math.max(1, Math.round(+v)));
    else v = v.trim();
    flash(el, commit(d => {
      const r = d.recurring.find(x => x.id === id); if (!r) throw new Error('That item no longer exists — reloaded.');
      if (f === 'name' && v !== r.name) retag(d, r.name, v); // tagged transactions and line items follow the rename
      if (f === 'group') { if (v.toLowerCase() === INC_G.toLowerCase()) { r.income = true; r.group = ''; } else { delete r.income; r.group = v; } } // “Income” in the Group list makes it money coming in
      else if ((f === 'period' || f === 'anchor') && !v) delete r[f]; else r[f] = v;
      if (f === 'active') { if (v) delete r.inactiveSince; else r.inactiveSince = today(); } // remembers when you switched it off
    }));
  });
  $('#rb').addEventListener('click', e => { // clicking an item's Last charge opens just that item's charges
    if (e.target.closest('input,select,button,a,td.c')) return; const lc = e.target.closest('td.lastc'), tr = lc?.closest('tr[data-id]'); if (tr) showCharges(byId.get(+tr.dataset.id));
  });
  $('#rb').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return; const act = b.dataset.act, tr = b.closest('tr');
    if (act === 'tog') { const k = tr.dataset.key; collapsed[k] = !isCollapsed(k); try { localStorage.setItem('rec-collapsed', JSON.stringify(collapsed)); } catch {} render(); }
    else if (act === 'addto') add(tr.dataset.key === '#income' ? '' : tr.dataset.key, tr.dataset.key === '#income');
    else if (act === 'view') showCharges(byId.get(+tr.dataset.id));
    else if (act === 'del') {
      const id = +tr.dataset.id, r = byId.get(id), n = r.name ? tagCount(r.name) : 0;
      if (confirm(`Delete "${r.name || 'this item'}"?${n ? ` Its tag on ${n} transaction${n === 1 ? '' : 's'} / line${n === 1 ? '' : 's'} will be cleared.` : ''}`))
        commit(d => { const x = d.recurring.find(q => q.id === id); if (x && x.name) retag(d, x.name, ''); d.recurring = d.recurring.filter(q => q.id !== id); });
    }
  });

  const gp = $('#gpanel');
  if (gp) {
    gp.addEventListener('change', e => { // rename a group (its items follow)
      if (!e.target.matches('[data-gname]')) return; const old = e.target.closest('.grow').dataset.g, nu = e.target.value.trim();
      if (!nu || nu === old) { e.target.value = old; return; }
      commit(d => {
        if (nu.toLowerCase() === INC_G.toLowerCase()) throw new Error('“Income” is kept for money coming in — pick another name.');
        if (d.groups.some(g => g.toLowerCase() === nu.toLowerCase() && g !== old)) throw new Error(`There is already a group called "${nu}".`);
        d.groups = d.groups.map(g => (g === old ? nu : g)); for (const r of d.recurring) if (r.group === old) r.group = nu;
      });
    });
    gp.addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (!b || !b.closest('.grow')) return; const g = b.closest('.grow').dataset.g, act = b.dataset.act;
      if (act === 'gup' || act === 'gdown') commit(d => { const i = d.groups.indexOf(g), j = act === 'gup' ? i - 1 : i + 1; if (i >= 0 && j >= 0 && j < d.groups.length) [d.groups[i], d.groups[j]] = [d.groups[j], d.groups[i]]; });
      else if (act === 'gdel') {
        const n = D.recurring.filter(r => r.group === g).length;
        if (confirm(`Delete the group "${g}"?${n ? ` Its ${n} item${n === 1 ? '' : 's'} will become ungrouped.` : ''}`)) commit(d => { d.groups = d.groups.filter(x => x !== g); for (const r of d.recurring) if (r.group === g) r.group = ''; });
      }
    });
    $('#gnew').addEventListener('submit', e => {
      e.preventDefault(); const g = e.target.g.value.trim(); if (!g) return;
      commit(d => { if (g.toLowerCase() === INC_G.toLowerCase()) throw new Error('“Income” is kept for money coming in — pick another name.'); if (d.groups.some(x => x.toLowerCase() === g.toLowerCase())) throw new Error(`There is already a group called "${g}".`); d.groups.push(g); });
    });
  }
}

/* ───────── inbox: sort what has no category, one at a time, from the keyboard ───────── */
const uncat = t => !(t.cat || '').trim() || /^unknown$/i.test(t.cat.trim());
let inbox = null; // { ids: the transactions to sort (newest first), i: where you are, done: how many you've sorted }
const inboxCur = () => D.transactions.find(x => x.id === inbox?.ids[inbox.i]);
function inboxCats() { // your categories, most-used first — the top nine get a number key
  const n = {}; for (const t of D.transactions) if (!uncat(t)) n[t.cat] = (n[t.cat] || 0) + 1;
  return (D.lists.categories || []).filter(x => !/^unknown$/i.test(x)).map((x, i) => [x, n[x] || 0, i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).slice(0, 9).map(x => x[0]);
}
function inboxGuess(t) { // the latest categorized transaction that looks like this one
  const k = descKey(t.desc); if (!k) return null; const first = k.split(' ')[0];
  const rec = D.transactions.filter(x => x.id !== t.id && !uncat(x)).sort((a, b) => (a.date < b.date ? 1 : -1));
  return rec.find(x => descKey(x.desc) === k) || (first.length >= 4 ? rec.find(x => descKey(x.desc).split(' ')[0] === first) : null) || null;
}
function openInbox() {
  const ids = D.transactions.filter(uncat).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id)).map(t => t.id);
  if (!ids.length) { setStatus('Nothing to sort — every transaction has a category ✓'); return; }
  closeCard(); inbox = { ids, i: 0, done: 0 };
  const el = document.createElement('div'); el.id = 'inbox'; el.className = 'opscrim'; document.body.append(el);
  el.addEventListener('mousedown', e => { if (e.target === el) closeInbox(); });
  el.addEventListener('click', e => { const b = e.target.closest('[data-ia]'); if (!b) return; const a = b.dataset.ia; if (a === 'close') closeInbox(); else if (a === 'cat') inboxSet(b.dataset.c); else if (a === 'guess') inboxUseGuess(); else if (a === 'skip') inboxMove(1); else if (a === 'back') inboxMove(-1); else if (a === 'open') inboxOpenCard(); });
  el.addEventListener('change', e => { if (e.target.matches('[data-isel]') && e.target.value) inboxSet(e.target.value); });
  inboxDraw();
}
function closeInbox() { inbox = null; $('#inbox')?.remove(); render(); }
function inboxMove(n) { inbox.i = Math.max(0, inbox.i + n); if (n > 0) while (inbox.i < inbox.ids.length && !inboxCur()) inbox.i++; inboxDraw(); }
async function inboxSet(cat, rec) {
  const t = inboxCur(); if (!t || !cat) return;
  await commit(d => { const x = d.transactions.find(q => q.id === t.id); if (x) { x.cat = cat; if (rec && !x.rec) x.rec = rec; } }, { redraw: false });
  inbox.done++; inboxMove(1);
}
function inboxUseGuess() { const t = inboxCur(), g = t && inboxGuess(t); if (g) inboxSet(g.cat, g.rec); }
function inboxOpenCard() { const t = inboxCur(); if (!t) return; const id = t.id; inbox = null; $('#inbox')?.remove(); view = 'transactions'; render(); openCard(id); }
function inboxDraw() {
  const el = $('#inbox'); if (!el || !inbox) return; const t = inboxCur();
  if (!t) { const left = D.transactions.filter(uncat).length; el.innerHTML = `<div class="oppop inbox"><div class="ihead"><b>Inbox</b><button class="x" data-ia="close" style="margin-left:auto" title="Close (Esc)">✕</button></div><p class="idone">${inbox.done ? `All caught up — you sorted <b>${inbox.done}</b>.` : 'All caught up.'}${left ? ` ${left} still have no category.` : ' Every transaction has a category ✓'}</p><div class="rrow"><button class="btn" data-ia="close">Done</button>${inbox.ids.length ? '<button class="btn ghost" data-ia="back">‹ Back</button>' : ''}</div></div>`; return; }
  const cats = inboxCats(), g = inboxGuess(t);
  el.innerHTML = `<div class="oppop inbox" role="dialog" aria-label="Inbox">
    <div class="ihead"><b>Inbox</b><span class="muted small">${inbox.i + 1} of ${inbox.ids.length}${inbox.done ? ` · ${inbox.done} sorted` : ''}</span><button class="x" data-ia="close" style="margin-left:auto" title="Close (Esc)">✕</button></div>
    <div class="imeta">${fmt(t.date)}${t.from ? ' · ' + esc(t.from) : ''}${t.to ? ' → ' + esc(t.to) : ''}${t.cat ? ' · now “' + esc(t.cat) + '”' : ''}</div>
    <div class="idesc">${esc(t.desc || 'No description')}</div>
    <div class="iamt ${t.amt < 0 ? 'neg' : 'pos'}">${money(t.amt)}</div>
    ${t.notes ? `<div class="imeta">${esc(String(t.notes).replace(/\s+/g, ' '))}</div>` : ''}
    ${g ? `<div class="sugg"><span>Looks like <b>${esc(g.desc)}</b> → ${catTag(g.cat)}${g.rec && !t.rec ? ' · ' + esc(g.rec) : ''}</span><button class="btn sm" data-ia="guess"><kbd>Enter</kbd> Use this</button></div>` : ''}
    <div class="ichips">${cats.map((x, n) => `<button data-ia="cat" data-c="${esc(x)}"><kbd>${n + 1}</kbd>${catTag(x)}</button>`).join('')}</div>
    <div class="rrow"><select data-isel title="Any other category"><option value="">More categories…</option>${(D.lists.categories || []).filter(x => !/^unknown$/i.test(x)).map(x => `<option>${esc(x)}</option>`).join('')}</select><button class="btn ghost sm" data-ia="skip">Skip</button><button class="btn ghost sm" data-ia="open">Open card</button></div>
    <div class="ikeys"><kbd>1</kbd>–<kbd>9</kbd> pick · <kbd>Enter</kbd> use the guess · <kbd>S</kbd> skip · <kbd>←</kbd> back · <kbd>O</kbd> open card · <kbd>Esc</kbd> close</div></div>`;
}
document.addEventListener('keydown', e => {
  if (!inbox || cardId != null || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key, tag = e.target.tagName;
  if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); return closeInbox(); }
  if (/^(SELECT|INPUT|TEXTAREA)$/.test(tag)) return;
  if (/^[1-9]$/.test(k)) { const x = inboxCats()[+k - 1]; if (x) { e.preventDefault(); inboxSet(x); } }
  else if (k === 'Enter' && tag !== 'BUTTON') { e.preventDefault(); inboxUseGuess(); }
  else if (k === 's' || k === 'S' || k === 'ArrowRight') { e.preventDefault(); inboxMove(1); }
  else if (k === 'ArrowLeft') { e.preventDefault(); inboxMove(-1); }
  else if (k === 'o' || k === 'O') { e.preventDefault(); inboxOpenCard(); }
}, true);

/* ───────── command palette: Ctrl+K (or the ⌕ button) — jump anywhere, run something, filter, or find a transaction ───────── */
const CLEAR = FCLEAR;
let pal = null; // { q, at, list }
function palItems(q) {
  const items = [], add = (label, hint, run, g = 1, pre = false) => items.push({ label, hint, run, g, pre }); // pre = already matched on more than its label (a transaction's notes or category)
  const goto = v => () => { closeCard(); view = v; if (v === 'transactions') F.rec = ''; if (v === 'recurring') recOrder = null; render(); scrollTo(0, 0); };
  const filt = patch => () => { closeCard(); Object.assign(F, CLEAR, patch); view = 'transactions'; render(); scrollTo(0, 0); };
  for (const [v, l] of [['dashboard', 'Dashboard'], ['transactions', 'Transactions'], ['recurring', 'Recurring'], ['owed', 'Owed to me'], ['trends', 'Trends'], ['year', 'Year'], ['settings', 'Settings']]) add('Go to ' + l, 'Page', goto(v), 0);
  if (undoStack.length) add(`Undo: ${undoStack[undoStack.length - 1].label}`, 'Ctrl+Z', () => undoRedo('undo'), 0);
  if (redoStack.length) add('Redo', 'Ctrl+Y', () => undoRedo('redo'), 0);
  add('Add a transaction', 'N', () => { view = 'transactions'; addRow(); }, 0);
  const xn = transferPairs().length; if (xn) add('Match transfers between accounts', `${xn} possible`, openXfer, 0);
  const un = D.transactions.filter(uncat).length; if (un) add('Sort uncategorized transactions', `Inbox · ${un}`, openInbox, 0);
  add('Import a bank file (CSV)', 'Data', openImport, 2);
  add('Select several transactions', 'Bulk edit', () => { closeCard(); Object.assign(F, { tag: F.tag }); view = 'transactions'; selMode = true; render(); }, 2);
  add('Clear all filters', 'Transactions', filt({}), 2);
  add('Switch light / dark theme', 'Appearance', () => $('#theme').click(), 2);
  add(hiding ? 'Show dollar amounts' : 'Hide dollar amounts', 'Appearance', () => $('#hide').click(), 2);
  add(autoHide ? 'Stop hiding amounts when I leave' : 'Hide amounts when I leave this tab', 'Shift+H', () => setAutoHide(!autoHide), 2);
  if (!demo && !viewOnly) { add(exp ? 'Keep the experiment' : 'Start an experiment', exp ? 'Save the changes' : 'Try changes, not saved', () => (exp ? endExperiment(true) : startExperiment()), 2); if (exp) add('Discard the experiment', 'Back to how it was', () => endExperiment(false), 2); }
  add('Print this page, or save it as a PDF', 'Print', () => print(), 2);
  add('Take the tour', 'Help', () => startTour(), 2);
  add(demo ? 'Exit the sample data' : 'Look at the sample data', 'Sample data', () => (demo ? exitDemo() : enterDemo(false)), 2);
  if (!demo && !exp) add('Export to Excel', 'Data', () => exportXlsx(), 2);
  add('Income', 'Filter', filt({ kind: 'income' })); add('Spending only', 'Filter', filt({ kind: 'spend' })); add('Needs review', 'Filter', filt({ review: true })); add('Possible duplicates', 'Filter', filt({ dups: true })); add('Review duplicates', 'Tidy up', () => openDupes(), 2);
  for (const cn of D.lists.categories || []) add('Category: ' + cn, 'Filter', filt({ cat: cn }));
  for (const [g] of tagCounts()) add('Tag: ' + g, 'Filter', filt({ tag: g }));
  for (const p of peopleList()) add('Split with ' + p.name, 'Filter', filt({ split: 'p' + p.id }));
  add('Not split', 'Filter', filt({ split: 'none' }));
  for (const r of D.recurring) if (r.name) add('Recurring: ' + r.name, 'Charges', filt({ rec: r.name }));
  for (const m of [...new Set(D.transactions.map(t => t.date.slice(0, 7)))].sort().reverse().slice(0, 24)) add('Month: ' + monthName(m), 'Filter', filt({ month: m }));
  const toks = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (q.trim().length >= 2) {
    add(`Search transactions for “${q.trim()}”`, 'Search', filt({ q: q.trim() }), 1, true);
    const hit = D.transactions.filter(t => toks.every(w => `${t.desc} ${t.notes} ${t.cat} ${t.rec}`.toLowerCase().includes(w))).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 8);
    for (const t of hit) add(t.desc || 'No description', `${fmt(t.date)} · ${money(t.amt)}`, () => { closeCard(); Object.assign(F, CLEAR); view = 'transactions'; render(); openCard(t.id); }, 1, true);
  }
  if (!toks.length) return items.filter(x => x.g === 0).concat(items.filter(x => x.g === 2)).slice(0, 12);
  return items.map((x, i) => { const l = x.label.toLowerCase(), hay = l + ' ' + x.hint.toLowerCase(); return x.pre || toks.every(w => hay.includes(w)) ? { ...x, score: (l.startsWith(toks[0]) ? 0 : l.includes(toks[0]) ? 1 : 2) * 100 + (x.hint === 'Search' ? 50 : 0) + i / 1000 } : null; }).filter(Boolean).sort((a, b) => a.score - b.score).slice(0, 12);
}
function palDraw() {
  const el = $('#pallist'); if (!el || !pal) return; pal.at = Math.max(0, Math.min(pal.at, pal.list.length - 1));
  el.innerHTML = pal.list.length ? pal.list.map((x, i) => `<div class="pali${i === pal.at ? ' on' : ''}" data-i="${i}"><span>${esc(x.label)}</span><span class="muted">${esc(x.hint)}</span></div>`).join('') : '<div class="pali muted">Nothing matches.</div>';
  el.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
}
function openPal() {
  if (!D || pal) return;
  pal = { q: '', at: 0, list: palItems('') };
  const el = document.createElement('div'); el.id = 'pal'; el.className = 'palscrim';
  el.innerHTML = '<div class="pal" role="dialog" aria-label="Search and commands"><input id="palq" placeholder="Type a page, command, category, tag or description…" autocomplete="off" spellcheck="false"><div id="pallist"></div><div class="palhint"><kbd>↑</kbd> <kbd>↓</kbd> move · <kbd>Enter</kbd> run · <kbd>Esc</kbd> close</div></div>';
  document.body.append(el); palDraw(); $('#palq').focus();
  el.addEventListener('mousedown', e => { if (e.target === el) closePal(); });
  el.addEventListener('mousemove', e => { const r = e.target.closest('.pali[data-i]'); if (r && +r.dataset.i !== pal.at) { pal.at = +r.dataset.i; palDraw(); } });
  el.addEventListener('click', e => { const r = e.target.closest('.pali[data-i]'); if (r) palRun(+r.dataset.i); });
  $('#palq').addEventListener('input', e => { pal.q = e.target.value; pal.list = palItems(pal.q); pal.at = 0; palDraw(); });
  $('#palq').addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePal(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); pal.at = (pal.at + 1) % Math.max(1, pal.list.length); palDraw(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); pal.at = (pal.at - 1 + pal.list.length) % Math.max(1, pal.list.length); palDraw(); }
    else if (e.key === 'Enter') { e.preventDefault(); palRun(pal.at); }
  });
}
function closePal() { pal = null; $('#pal')?.remove(); }
function palRun(i) { const x = pal?.list[i]; if (!x) return; closePal(); inbox && closeInbox(); x.run(); }
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); if (pal) closePal(); else openPal(); } }, true);
$('#palbtn').addEventListener('click', openPal); $('#undo').addEventListener('click', () => undoRedo('undo'));

/* ───────── transfers: pair the two sides of money moved between your accounts ───────── */
const dayDiff = (a, b) => Math.abs(Math.round((new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 864e5));
function transferPairs() { // likely pairs: the same amount out of one account and into another within a few days (not already paired, split or matched to a payback)
  const ok = t => t.amt && t.pair == null && !t.split && !(t.parts || []).length, ins = new Map(), cand = [];
  for (const t of D.transactions) if (ok(t) && t.amt > 0) { const k = round2(t.amt); if (!ins.has(k)) ins.set(k, []); ins.get(k).push(t); }
  for (const o of D.transactions) {
    if (!ok(o) || o.amt > 0) continue;
    for (const i of ins.get(round2(-o.amt)) || []) {
      const d = dayDiff(o.date, i.date); if (d > 4 || (o.from && i.to && o.from === i.to)) continue; // same account both ways isn't a transfer
      if ((o.noPair || []).includes(i.id) || (i.noPair || []).includes(o.id)) continue;
      if (catKind(o.cat) === 'skip' && catKind(i.cat) === 'skip') continue; // already left out of the totals
      cand.push({ o, i, d });
    }
  }
  cand.sort((a, b) => a.d - b.d || (a.o.date < b.o.date ? 1 : -1)); const used = new Set(), out = [];
  for (const x of cand) if (!used.has(x.o.id) && !used.has(x.i.id)) { used.add(x.o.id); used.add(x.i.id); out.push(x); }
  return out.sort((a, b) => (a.o.date < b.o.date ? 1 : -1));
}
const pairTx = (d, a, b) => { const x = d.transactions.find(t => t.id === a), y = d.transactions.find(t => t.id === b); if (x && y) { x.pair = y.id; y.pair = x.id; } };
const unpairTx = (d, id) => { const x = d.transactions.find(t => t.id === id), y = x && d.transactions.find(t => t.id === x.pair); if (x) delete x.pair; if (y) delete y.pair; };
let xfer = null; // the open "Transfers" window
function openXfer() {
  if (!transferPairs().length) { setStatus('No transfers to match right now'); return; }
  closeCard(); xfer = true; const el = document.createElement('div'); el.id = 'xfer'; el.className = 'opscrim'; document.body.append(el);
  el.addEventListener('mousedown', e => { if (e.target === el) closeXfer(); });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-xa]'); if (!b) return; const a = b.dataset.xa, o = +b.dataset.o, i = +b.dataset.i;
    if (a === 'close') return closeXfer();
    if (a === 'all') { const ps = transferPairs(); await commit(d => { for (const p of ps) pairTx(d, p.o.id, p.i.id); }, { redraw: false }); setStatus(`Saved · paired ${ps.length} transfer${ps.length === 1 ? '' : 's'}`); }
    else if (a === 'pair') await commit(d => pairTx(d, o, i), { redraw: false });
    else if (a === 'no') await commit(d => { const x = d.transactions.find(t => t.id === o); if (x) x.noPair = [...(x.noPair || []), i]; }, { redraw: false });
    xferDraw();
  });
  xferDraw();
}
function closeXfer() { xfer = null; $('#xfer')?.remove(); render(); }
function xferDraw() {
  const el = $('#xfer'); if (!el) return; const ps = transferPairs();
  const side = t => `<div class="xs"><b class="${t.amt < 0 ? 'neg' : 'pos'}">${money(t.amt)}</b><span>${esc(t.desc || 'No description')}</span><span class="muted small">${fmt(t.date)}${t.amt < 0 ? (t.from ? ' · from ' + esc(t.from) : '') : (t.to ? ' · into ' + esc(t.to) : '')}${t.cat ? ' · ' + esc(t.cat) : ''}</span></div>`;
  el.innerHTML = `<div class="oppop xfer" role="dialog" aria-label="Transfers"><div class="ihead"><b>Transfers between your accounts</b><button class="x" data-xa="close" style="margin-left:auto" title="Close (Esc)">✕</button></div>
    ${ps.length ? `<p class="muted small">Each pair is the same amount going out of one account and into another. Pairing leaves both out of spending and income. ${ps.length > 1 ? '' : ''}</p>
      <div class="rrow"><button class="btn" data-xa="all">Pair all ${ps.length}</button><span class="muted small">You can undo with Ctrl+Z.</span></div>
      ${ps.map(p => `<div class="xrow">${side(p.o)}<span class="xarrow">⇄</span>${side(p.i)}<span class="xbtns"><button class="btn sm" data-xa="pair" data-o="${p.o.id}" data-i="${p.i.id}">Pair</button><button class="btn ghost sm" data-xa="no" data-o="${p.o.id}" data-i="${p.i.id}" title="These aren't two sides of one transfer">Not a pair</button></span></div>`).join('')}`
    : '<p class="idone">All matched ✓</p><div class="rrow"><button class="btn" data-xa="close">Done</button></div>'}</div>`;
}
document.addEventListener('keydown', e => { if (xfer && e.key === 'Escape' && cardId == null) { e.preventDefault(); closeXfer(); } }, true);

/* ───────── receipts: saved in a folder you choose, with a sub-folder for each recurring group, named “yy-mm-dd reason” ───────── */
let rcptDir = null;
async function rcptRoot(ask) { // the receipts folder, if we may write to it (asking: pick one, or re-allow the remembered one)
  if (!rcptDir) { try { rcptDir = await kv('readonly', st => st.get('receipts')) || null; } catch {} }
  if (rcptDir) { try { let p = await rcptDir.queryPermission({ mode: 'readwrite' }); if (p !== 'granted' && ask) p = await rcptDir.requestPermission({ mode: 'readwrite' }); if (p === 'granted') return rcptDir; } catch {} if (!ask) return null; }
  if (!ask) return null;
  const h = await showDirectoryPicker({ id: 'receipts', mode: 'readwrite' }); rcptDir = h; await kv('readwrite', st => st.put(h, 'receipts')); return h;
}
const safeName = x => String(x ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
const rcptGroup = t => { const name = t.rec || (t.parts || []).find(p => p.rec)?.rec, r = name && D.recurring.find(x => x.name === name); return safeName(r?.group) || 'Ungrouped'; };
const rcptHtml = t => { if (viewOnly || demo || exp || local || !('showDirectoryPicker' in window)) return ''; const L = t.receipts || [];
  return `<div class="span3 rcpts"><span class="lbl">Receipts</span>${L.map((f, i) => `<span class="chip rchip"><button class="lnk" data-act="rcptopen" data-i="${i}" title="Open ${esc(f)}">📎 ${esc(f.split('/').pop())}</button><button class="x" data-act="rcptdel" data-i="${i}" title="Remove from this transaction (the file stays in your folder)">✕</button></span>`).join('')}<button class="btn ghost sm" data-act="rcptadd" title="Save a receipt in your receipts folder, in a folder for this item's group">+ Add receipt…</button></div>`; };
function rcptAsk(t, file, n, total) { // the date and a short reason; the file is named from them
  return new Promise(res => {
    const el = document.createElement('div'); el.className = 'opscrim'; el.id = 'rcptq';
    el.innerHTML = `<form class="oppop rform"><h3>Save receipt${total > 1 ? ` (${n} of ${total})` : ''}</h3><p class="muted small">${esc(file.name)} → the <b>${esc(rcptGroup(t))}</b> folder, named like <b>${esc('yy-mm-dd reason')}</b></p><label>Date<input type="date" name="d" value="${t.date}" required></label><label>Reason<input name="r" value="${esc(t.desc || '')}" placeholder="What was it for?" required></label><div class="rrow"><button class="btn">Save</button><button type="button" class="btn ghost" data-x>Skip</button></div></form>`;
    document.body.append(el); const f = el.querySelector('form'); setTimeout(() => f.r.select(), 0);
    const done = v => { el.remove(); res(v); };
    f.addEventListener('submit', e => { e.preventDefault(); done({ date: f.d.value, reason: f.r.value.trim() }); });
    el.addEventListener('click', e => { if (e.target.matches('[data-x]') || e.target === el) done(null); });
    el.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } });
  });
}
async function rcptSave(t, file, date, reason) {
  const root = await rcptRoot(false); if (!root) throw new Error('Choose the receipts folder first.');
  const grp = rcptGroup(t), dir = await root.getDirectoryHandle(grp, { create: true }), ext = (file.name.match(/\.[A-Za-z0-9]{1,5}$/) || [''])[0].toLowerCase(), base = `${date.slice(2)} ${safeName(reason) || 'receipt'}`;
  const has = async nm => { try { await dir.getFileHandle(nm); return true; } catch { return false; } };
  let name = base + ext, n = 1; while (await has(name)) name = `${base} (${++n})${ext}`;
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable(); await w.write(file); await w.close(); return `${grp}/${name}`;
}
async function rcptAdd(t) {
  if (!t) return; const id = t.id;
  try {
    if (!(await rcptRoot(false))) { await rcptRoot(true); setStatus('Receipts folder set — click Add receipt again'); return; }
    const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = 'image/*,.pdf,.heic';
    inp.onchange = async () => { const files = [...inp.files]; let n = 0;
      for (const f of files) { const cur = D.transactions.find(x => x.id === id); if (!cur) return; const a = await rcptAsk(cur, f, ++n, files.length); if (!a) continue;
        try { const path = await rcptSave(cur, f, a.date, a.reason); await commit(d => { const x = d.transactions.find(q => q.id === id); if (x) (x.receipts ??= []).push(path); }); setStatus(`Saved · receipt in ${path}`); } catch (err) { setStatus(err.message, true); } } };
    inp.click();
  } catch (err) { if (err.name !== 'AbortError') setStatus(err.message, true); }
}
async function rcptOpen(path) {
  try { const root = (await rcptRoot(false)) || (await rcptRoot(true)), parts = String(path).split('/'); let dir = root; for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p);
    const f = await (await dir.getFileHandle(parts[parts.length - 1])).getFile(), url = URL.createObjectURL(f), a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (err) { if (err.name !== 'AbortError') setStatus(err.name === 'NotFoundError' ? 'That file isn\'t in the receipts folder any more' : err.message, true); }
}

/* ───────── duplicates: go through each set, keep one (or say they're all real) ───────── */
let dupw = null; // the open "Duplicates" window
const dupSets = () => { const seen = new Set(), out = []; for (const a of dupGroups().values()) { if (seen.has(a)) continue; seen.add(a); out.push(a.slice().sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.id - y.id))); } return out.sort((a, b) => (a[0].date < b[0].date ? 1 : -1)); };
function openDupes() {
  if (!dupSets().length) { setStatus('No possible duplicates right now'); return; }
  closeCard(); dupw = true; const el = document.createElement('div'); el.id = 'dupw'; el.className = 'opscrim'; document.body.append(el);
  el.addEventListener('mousedown', e => { if (e.target === el) closeDupes(); });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-da]'); if (!b) return; const a = b.dataset.da, ids = (b.dataset.g || '').split(',').map(Number), keepId = +b.dataset.k;
    if (a === 'close') return closeDupes();
    if (a === 'open') { closeDupes(); view = 'transactions'; render(); return openCard(keepId); }
    if (a === 'keep') {
      await commit(d => { // keep this one, fill any blanks on it from the ones going away, then remove those
        const keep = d.transactions.find(t => t.id === keepId); if (!keep) return; const gone = d.transactions.filter(t => ids.includes(t.id) && t.id !== keepId);
        for (const g of gone) {
          if (uncat(keep) && !uncat(g)) keep.cat = g.cat;
          if (!keep.rec && g.rec && !(keep.parts || []).length) keep.rec = g.rec;
          for (const f of ['from', 'to', 'notes']) if (!String(keep[f] ?? '').trim() && String(g[f] ?? '').trim()) keep[f] = g[f];
        }
        const dead = new Set(gone.map(g => g.id)); d.transactions = d.transactions.filter(t => !dead.has(t.id)); for (const x of d.transactions) if (dead.has(x.pair)) delete x.pair;
      }, { redraw: false });
      setStatus('Saved · kept one, removed the other' + (ids.length > 2 ? 's' : ''));
    } else if (a === 'no') await commit(d => { for (const t of d.transactions) if (ids.includes(t.id)) t.dupOk = true; }, { redraw: false });
    dupDraw();
  });
  dupDraw();
}
function closeDupes() { dupw = null; $('#dupw')?.remove(); render(); }
function dupDraw() {
  const el = $('#dupw'); if (!el) return; const sets = dupSets();
  const row = (t, g) => `<div class="dm"><div class="xs"><span><b class="${t.amt < 0 ? 'neg' : 'pos'}">${money(t.amt)}</b> · ${esc(t.desc || 'No description')}</span><span class="muted small">${fmt(t.date)}${t.from ? ' · from ' + esc(t.from) : ''}${t.to ? ' · into ' + esc(t.to) : ''}${t.cat ? ' · ' + esc(t.cat) : ''}${t.rec ? ' · ' + esc(t.rec) : ''}${t.notes ? ' · “' + esc(String(t.notes).slice(0, 40)) + '”' : ''}</span></div><span class="xbtns"><button class="btn sm" data-da="keep" data-k="${t.id}" data-g="${g}" title="Keep this one and delete the other${sets.length ? '' : ''}">Keep this one</button><button class="btn ghost sm" data-da="open" data-k="${t.id}" title="Open it">›</button></span></div>`;
  el.innerHTML = `<div class="oppop xfer" role="dialog" aria-label="Duplicates"><div class="ihead"><b>Possible duplicates</b><button class="x" data-da="close" style="margin-left:auto" title="Close (Esc)">✕</button></div>
    ${sets.length ? `<p class="muted small">Each set is the same amount with the same description, on the same day or a day or two apart (an entry you typed and the bank's version, say). <b>Keep this one</b> deletes the others, and fills any blank category, account or notes on the one you keep from the ones removed. If they're really separate purchases, choose <b>They're all real</b>. Ctrl+Z undoes either.</p>
      ${sets.map(a => { const g = a.map(t => t.id).join(','); return `<div class="dgroup"><div class="dhead"><b>${a.length} look alike</b> <span class="muted small">${a[0].date === a[a.length - 1].date ? 'same day' : dayDiff(a[0].date, a[a.length - 1].date) + ' day' + (dayDiff(a[0].date, a[a.length - 1].date) === 1 ? '' : 's') + ' apart'}</span><button class="btn ghost sm" data-da="no" data-g="${g}" style="margin-left:auto" title="Keep all of them and stop flagging them">They're all real</button></div>${a.map(t => row(t, g)).join('')}</div>`; }).join('')}`
    : '<p class="idone">No duplicates left ✓</p><div class="rrow"><button class="btn" data-da="close">Done</button></div>'}</div>`;
}
document.addEventListener('keydown', e => { if (dupw && e.key === 'Escape' && cardId == null) { e.preventDefault(); closeDupes(); } }, true);

/* ───────── import a bank file (CSV): map its columns once, skip what you already have ───────── */
let imp = null; // { step: 'pick'|'map'|'done', rows, name, account, header, skip, map, mode, neg, order, res, err }
function parseCsv(text) {
  text = text.replace(/^﻿/, ''); const first = text.split(/\r?\n/, 1)[0] || '';
  const cnt = ch => { let n = 0, q = false; for (const x of first) { if (x === '"') q = !q; else if (!q && x === ch) n++; } return n; };
  const delim = [',', ';', '\t'].map(d => [d, cnt(d)]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => x.trim() !== '')) rows.push(row); row = []; }
    else cur += ch;
  }
  row.push(cur); if (row.some(x => x.trim() !== '')) rows.push(row);
  return rows.map(r => r.map(x => x.trim()));
}
function parseAmt(x) { // "$1,234.50", "(12.00)", "12.00-", "-12,50" → a number
  const t = String(x ?? '').trim(); if (!t) return null;
  const neg = /-|−/.test(t) || /^\(.*\)$/.test(t), core = t.replace(/[^\d.,]/g, ''); if (!/\d/.test(core)) return null;
  const dot = core.lastIndexOf('.'), com = core.lastIndexOf(','); let dec = null;
  if (dot >= 0 && com >= 0) dec = dot > com ? '.' : ','; else if (com >= 0) dec = /,\d{1,2}$/.test(core) ? ',' : null; else if (dot >= 0) dec = '.';
  let n = dec ? core.replace(new RegExp(dec === '.' ? ',' : '\\.', 'g'), '').replace(dec, '.') : core.replace(/[.,]/g, '');
  n = parseFloat(n); return isNaN(n) ? null : (neg ? -n : n);
}
const ymdOk = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= dim(y, m)) ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null;
function parseDate(x, order) {
  const t = String(x ?? '').trim(); let m; if (!t) return null;
  if ((m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return ymdOk(+m[1], +m[2], +m[3]);
  if ((m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/))) { const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return order === 'dmy' ? ymdOk(y, +m[2], +m[1]) : ymdOk(y, +m[1], +m[2]); }
  if (/[a-z]{3}/i.test(t)) { const d = new Date(t); if (!isNaN(d)) return toISO(d); }
  return null;
}
function impAutoMap() { // pick the columns from their names (or what this account used last time), and guess the date order and amount sign
  const rows = imp.rows, hdr = rows[imp.skip] || [], low = hdr.map(x => x.toLowerCase()), find = re => low.findIndex(x => re.test(x));
  imp.header = !hdr.some(x => parseDate(x, 'mdy')); // a first row with a date in it is data, not names
  const saved = D.settings?.importMaps?.[imp.account || ''], byName = n => (n == null ? -1 : low.indexOf(String(n).toLowerCase()));
  imp.saved = false;
  if (saved && imp.header) {
    const m = { date: byName(saved.date), desc: byName(saved.desc), amt: byName(saved.amt), debit: byName(saved.debit), credit: byName(saved.credit) };
    if (m.date >= 0 && m.desc >= 0 && (saved.mode === 'two' ? m.debit >= 0 || m.credit >= 0 : m.amt >= 0)) { imp.map = m; imp.mode = saved.mode || 'one'; imp.neg = !!saved.neg; imp.saved = true; }
  }
  if (!imp.saved) {
    const m = { date: find(/date|posted|posting/), desc: find(/desc|memo|payee|merchant|name|detail|narrat/), amt: find(/amount|amt/), debit: find(/debit|withdraw|paid out|money out/), credit: find(/credit|deposit|paid in|money in/) };
    imp.map = m; imp.mode = m.amt < 0 && (m.debit >= 0 || m.credit >= 0) ? 'two' : 'one';
  }
  const data = rows.slice(imp.skip + (imp.header ? 1 : 0)), vals = data.map(r => r[imp.map.date] || '');
  let a12 = false, b12 = false; for (const v of vals) { const mm = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/); if (mm) { if (+mm[1] > 12) a12 = true; if (+mm[2] > 12) b12 = true; } }
  imp.order = a12 && !b12 ? 'dmy' : 'mdy';
  if (!imp.saved && imp.mode === 'one') { const a = data.map(r => parseAmt(r[imp.map.amt])).filter(x => x != null); imp.neg = a.length > 5 && a.filter(x => x > 0).length / a.length > 0.85; } // nearly all positive = a card that lists charges as positive
}
function impItems() {
  const data = imp.rows.slice(imp.skip + (imp.header ? 1 : 0)), m = imp.map, items = []; let bad = 0;
  for (const r of data) {
    const date = parseDate(r[m.date], imp.order); let amt;
    if (imp.mode === 'two') { const dr = parseAmt(r[m.debit]), cr = parseAmt(r[m.credit]); amt = dr == null && cr == null ? null : (cr ? Math.abs(cr) : 0) - (dr ? Math.abs(dr) : 0); }
    else { amt = parseAmt(r[m.amt]); if (amt != null && imp.neg) amt = -amt; }
    const desc = String(r[m.desc] ?? '').replace(/\s+/g, ' ').trim();
    if (!date || !amt) { bad++; continue; } // blank, zero or unreadable rows (totals, balances…)
    items.push({ date, desc, amt: round2(amt) });
  }
  return { items, bad };
}
function impClassify(items) { // mark what you already have (same date, amount and description — or, for this account, the same date and amount), and guess a category from earlier transactions
  const norm = x => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), acct = imp.account, k1 = new Map(), k2 = new Map(), used = new Set();
  const add = (mp, k, id) => { if (!mp.has(k)) mp.set(k, []); mp.get(k).push(id); }, take = (mp, k) => { const id = (mp.get(k) || []).find(x => !used.has(x)); if (id == null) return false; used.add(id); return true; };
  for (const t of D.transactions) { if (t.amt == null) continue; const a = round2(t.amt); add(k1, `${t.date}|${a}|${norm(t.desc)}`, t.id); if (acct && (t.from === acct || t.to === acct)) add(k2, `${t.date}|${a}`, t.id); }
  const byKey = new Map(), byFirst = new Map();
  for (const t of D.transactions.slice().sort((a, b) => (a.date < b.date ? -1 : 1))) { if (uncat(t)) continue; const k = descKey(t.desc); if (!k) continue; byKey.set(k, t); const f = k.split(' ')[0]; if (f.length >= 4) byFirst.set(f, t); }
  const near = it => { const dk = descKey(it.desc), dn = dayNo(it.date); return !!dk && D.transactions.some(t => t.amt != null && round2(t.amt) === it.amt && !t.dupOk && descKey(t.desc) === dk && Math.abs(dayNo(t.date) - dn) <= DUP_DAYS); };
  return items.map(it => { const dup = take(k1, `${it.date}|${it.amt}|${norm(it.desc)}`) || (acct && take(k2, `${it.date}|${it.amt}`)), k = descKey(it.desc), g = !dup && k ? byKey.get(k) || byFirst.get(k.split(' ')[0]) : null; return { ...it, dup: !!dup, near: !dup && near(it), cat: g?.cat || '', rec: g?.rec || '' }; });
}
function openImport() {
  if (!D || imp) return; closeCard();
  imp = { step: 'pick', rows: [], name: '', account: '', header: true, skip: 0, map: { date: -1, desc: -1, amt: -1, debit: -1, credit: -1 }, mode: 'one', neg: false, order: 'mdy', res: null, err: '' };
  const el = document.createElement('div'); el.id = 'imp'; el.className = 'opscrim'; document.body.append(el);
  el.addEventListener('mousedown', e => { if (e.target === el) closeImport(); });
  el.addEventListener('dragover', e => e.preventDefault());
  el.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer?.files?.[0]; if (f) impLoad(f); });
  el.addEventListener('change', e => {
    const t = e.target; if (t.id === 'impfile') { if (t.files[0]) impLoad(t.files[0]); return; }
    if (t.dataset.im) imp.map[t.dataset.im] = +t.value;
    else if (t.id === 'impacct') { imp.account = t.value; impAutoMap(); }
    else if (t.id === 'imphdr') { imp.header = t.checked; }
    else if (t.id === 'impskip') { imp.skip = Math.max(0, Math.min(imp.rows.length - 1, +t.value || 0)); impAutoMap(); }
    else if (t.id === 'impmode') imp.mode = t.value;
    else if (t.id === 'impneg') imp.neg = t.checked;
    else if (t.id === 'imporder') imp.order = t.value;
    impDraw();
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-ia]'); if (!b) return; const a = b.dataset.ia;
    if (a === 'close') closeImport(); else if (a === 'back') { imp.step = 'pick'; imp.err = ''; impDraw(); } else if (a === 'run') impRun();
    else if (a === 'inbox') { closeImport(); openInbox(); } else if (a === 'xfer') { closeImport(); openXfer(); }
  });
  impDraw();
}
function closeImport() { imp = null; $('#imp')?.remove(); render(); }
async function impLoad(file) {
  try {
    const rows = parseCsv(await file.text()); if (rows.length < 2) throw new Error('That file has no rows to import. Is it the bank’s CSV download?');
    const lens = {}; for (const r of rows.slice(0, 50)) lens[r.length] = (lens[r.length] || 0) + 1; const w = +Object.entries(lens).sort((a, b) => b[1] - a[1])[0][0];
    Object.assign(imp, { rows, name: file.name, skip: Math.max(0, rows.findIndex(r => r.length === w)), step: 'map', err: '' }); impAutoMap();
  } catch (e) { imp.err = e.message; }
  impDraw();
}
function impDraw() {
  const el = $('#imp'); if (!el || !imp) return; const sc = el.querySelector('.oppop')?.scrollTop || 0;
  const head = '<div class="ihead"><b>Import from a bank file</b><button class="x" data-ia="close" style="margin-left:auto" title="Close (Esc)">✕</button></div>';
  if (imp.step === 'pick') { el.innerHTML = `<div class="oppop imp">${head}<p class="muted small">Pick the CSV your bank lets you download. It’s read on this computer only — nothing is uploaded — and anything you already have is skipped.</p><label class="drop"><input type="file" id="impfile" accept=".csv,.txt,text/csv"><b>Choose a CSV file…</b><span class="muted small">or drop it here</span></label>${imp.err ? `<p class="neg">${esc(imp.err)}</p>` : ''}</div>`; return; }
  if (imp.step === 'done') {
    const r = imp.res, un = D.transactions.filter(uncat).length, xn = transferPairs().length;
    el.innerHTML = `<div class="oppop imp">${head}<p class="idone">Imported <b>${r.n}</b> transaction${r.n === 1 ? '' : 's'}.${r.dup ? ` ${r.dup} you already had ${r.dup === 1 ? 'was' : 'were'} skipped.` : ''}${r.bad ? ` ${r.bad} row${r.bad === 1 ? '' : 's'} couldn’t be read (totals or blank lines).` : ''} <span class="muted small">Undo with Ctrl+Z.</span></p>
      <div class="rrow">${un ? `<button class="btn" data-ia="inbox">Sort ${un} with no category ›</button>` : ''}${xn ? `<button class="btn ghost" data-ia="xfer">Match ${xn} possible transfer${xn === 1 ? '' : 's'} ›</button>` : ''}<button class="btn${un || xn ? ' ghost' : ''}" data-ia="close">Done</button></div></div>`; return;
  }
  const hdr = imp.rows[imp.skip] || [], first = imp.rows[imp.skip + (imp.header ? 1 : 0)] || [], n = Math.max(hdr.length, first.length);
  const colOpts = cur => `<option value="-1">—</option>` + Array.from({ length: n }, (_, i) => `<option value="${i}"${cur === i ? ' selected' : ''}>${esc(imp.header ? hdr[i] || `Column ${i + 1}` : `Column ${i + 1}`)}${first[i] ? ' · ' + esc(first[i].slice(0, 22)) : ''}</option>`).join('');
  const col = (id, label, cur) => `<label>${label}<select data-im="${id}">${colOpts(cur)}</select></label>`, m = imp.map;
  const { items, bad } = impItems(), cls = impClassify(items), fresh = cls.filter(x => !x.dup), dups = cls.length - fresh.length, nears = fresh.filter(x => x.near).length;
  const out = round2(fresh.filter(x => x.amt < 0).reduce((a, x) => a + x.amt, 0)), inn = round2(fresh.filter(x => x.amt > 0).reduce((a, x) => a + x.amt, 0));
  el.innerHTML = `<div class="oppop imp">${head}
    <p class="muted small"><b>${esc(imp.name)}</b> · ${imp.rows.length} rows${imp.saved ? ' · using the columns you set up for this account last time' : ''}</p>
    <div class="igrid"><label>Which account is this for?<select id="impacct"><option value="">(not set)</option>${(D.lists.accounts || []).map(a => `<option${a === imp.account ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select></label>
      <label class="row"><input type="checkbox" id="imphdr"${imp.header ? ' checked' : ''}> First row is column names</label>
      <label>Skip rows at the top<input type="number" id="impskip" min="0" value="${imp.skip}" class="num" style="width:70px"></label>
      ${col('date', 'Date', m.date)}${col('desc', 'Description', m.desc)}
      <label>Amounts<select id="impmode"><option value="one"${imp.mode === 'one' ? ' selected' : ''}>One amount column</option><option value="two"${imp.mode === 'two' ? ' selected' : ''}>Separate money-out and money-in columns</option></select></label>
      ${imp.mode === 'two' ? col('debit', 'Money out', m.debit) + col('credit', 'Money in', m.credit) : col('amt', 'Amount', m.amt) + `<label class="row"><input type="checkbox" id="impneg"${imp.neg ? ' checked' : ''}> Money going out is shown as positive</label>`}
      <label>Dates are<select id="imporder"><option value="mdy"${imp.order === 'mdy' ? ' selected' : ''}>Month / day / year</option><option value="dmy"${imp.order === 'dmy' ? ' selected' : ''}>Day / month / year</option></select></label></div>
    <div class="isum"><b>${fresh.length}</b> new${dups ? ` · ${dups} already in your data` : ''}${nears ? ` · <span title="Same amount and description as something you have, a day or two off — imported anyway and marked dup? so you can check">${nears} may match an entry 1–2 days off</span>` : ''}${bad ? ` · ${bad} unreadable` : ''}${fresh.length ? ` · out <span class="neg">${money(out)}</span> · in <span class="pos">${money(inn)}</span>` : ''}</div>
    <div class="wrap"><table class="itab"><thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>Category</th><th></th></tr></thead><tbody>${cls.slice(0, 8).map(x => `<tr class="${x.dup ? 'dupr' : ''}"><td>${fmt(x.date)}</td><td>${esc(x.desc)}</td><td class="num ${x.amt < 0 ? 'neg' : 'pos'}">${money(x.amt)}</td><td>${x.cat ? catTag(x.cat) : '<span class="muted">—</span>'}</td><td class="muted small">${x.dup ? 'already have' : x.near ? 'maybe a duplicate' : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nothing readable yet — pick the Date, Description and Amount columns above.</td></tr>'}</tbody></table></div>
    <div class="rrow"><button class="btn" data-ia="run"${fresh.length ? '' : ' disabled'}>Import ${fresh.length} transaction${fresh.length === 1 ? '' : 's'}</button><button class="btn ghost" data-ia="back">‹ Choose another file</button><span class="muted small">Categories are guessed from similar earlier transactions; the rest wait in your Inbox.</span></div></div>`;
  const op = el.querySelector('.oppop'); if (op) op.scrollTop = sc;
}
async function impRun() {
  const { items, bad } = impItems(), cls = impClassify(items), fresh = cls.filter(x => !x.dup), acct = imp.account, m = imp.map, hdr = imp.rows[imp.skip] || [];
  if (!fresh.length) return;
  const nm = i => (imp.header && i >= 0 ? hdr[i] : undefined), save = { mode: imp.mode, neg: imp.neg, order: imp.order, date: nm(m.date), desc: nm(m.desc), amt: nm(m.amt), debit: nm(m.debit), credit: nm(m.credit) };
  await commit(d => {
    let id = d.transactions.reduce((mx, t) => Math.max(mx, t.id), 0);
    for (const x of fresh) d.transactions.push({ id: ++id, date: x.date, desc: x.desc, cat: x.cat, amt: x.amt, from: x.amt < 0 ? acct : '', to: x.amt > 0 ? acct : '', notes: '', work: '', rec: x.rec });
    d.settings ??= {}; (d.settings.importMaps ??= {})[acct || ''] = save; // remembered per account, so the next file from it maps itself
  }, { redraw: false });
  imp.res = { n: fresh.length, dup: cls.length - fresh.length, bad }; imp.step = 'done'; impDraw();
}
document.addEventListener('keydown', e => { if (imp && e.key === 'Escape' && !/^(SELECT|INPUT)$/.test(e.target.tagName)) { e.preventDefault(); closeImport(); } }, true);

/* ───────── year: the whole year at a glance ───────── */
let yearSel = '';
function vYear() {
  const T = today(), thisYear = T.slice(0, 4), thisMonth = T.slice(0, 7), Y = yearSel || thisYear, full = viewField() === 'cost';
  const years = [...new Set([thisYear, Y, ...D.transactions.map(t => t.date.slice(0, 4))])].sort().reverse(), at = years.indexOf(Y);
  const f = flows(Y, '', full), net = round2(f.income - f.spent), rate = f.income > 0 ? Math.round(net / f.income * 100) : null;
  const first = D.transactions.reduce((m, t) => (t.date < m ? t.date : m), '9999-99').slice(0, 7);
  const lastTx = D.transactions.reduce((m, t) => (t.date > m ? t.date : m), '').slice(0, 7), lastM = futureOff() || lastTx < thisMonth ? thisMonth : lastTx; // with future-dated transactions counted, the year runs to the last month that has one
  const mths = Array.from({ length: 12 }, (_, i) => `${Y}-${String(i + 1).padStart(2, '0')}`).filter(m => m <= lastM && m >= first);
  const rows = mths.map(m => ({ m, ...flows(m, '', full) })), avg = mths.length ? round2(f.spent / mths.length) : 0;
  const cats = Object.entries(f.cats).filter(c => c[1] > 0).sort((a, b) => b[1] - a[1]), topC = Math.max(0, ...cats.map(c => c[1]));
  const tagSum = {}; for (const t of D.transactions) { if (!t.date.startsWith(Y) || skipFut(t) || (t.parts || []).some(p => p.covers) || t.pair != null || acctOff(t) || catKind(t.cat) !== 'spend') continue; const v = mineOf(t, full); for (const g of tagsOf(t)) { const o = tagSum[g] ??= { v: 0, n: 0 }; o.v += v; o.n++; } }
  const spend = {}, inc = {}; // by description: where the money went and where it came from
  for (const t of D.transactions) {
    if (!t.date.startsWith(Y) || skipFut(t) || (t.parts || []).some(p => p.covers) || t.pair != null || acctOff(t)) continue; const k = catKind(t.cat); if (k === 'skip') continue;
    const name = (t.desc || '').trim() || 'No description', o = (k === 'income' ? inc : spend)[name] ??= { v: 0, n: 0 }; o.v += k === 'income' ? (t.amt || 0) : mineOf(t, full); o.n++;
  }
  const rank = (m, n) => Object.entries(m).map(([k, o]) => [k, round2(o.v), o.n]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, n);
  const tags = rank(tagSum, 12), topT = Math.max(0, ...tags.map(x => x[1])), places = rank(spend, 10), sources = rank(inc, 8), topP = Math.max(0, ...places.map(x => x[1])), topI = Math.max(0, ...sources.map(x => x[1]));
  const bar = (label, v, top, tip) => `<div class="yrow" title="${esc(tip || '')}"><span class="t">${label}</span><span class="track"><i style="width:${top > 0 && v > 0 ? Math.max(2, Math.round(v / top * 100)) : 0}%"></i></span><span class="num">${money(v)}</span></div>`;
  const mshort = m => new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1).toLocaleDateString('en-US', { month: 'short' });
  $('#view').innerHTML = `<div id="year">
  <div class="bar"><button class="btn ghost sm" id="yprev" title="Earlier year"${at >= years.length - 1 ? ' disabled' : ''}>‹</button>
    <select id="yyear">${years.map(y => `<option${y === Y ? ' selected' : ''}>${y}</option>`).join('')}</select>
    <button class="btn ghost sm" id="ynext" title="Later year"${at <= 0 ? ' disabled' : ''}>›</button>
    ${rviewSel()} ${futHtml()} <button class="btn ghost sm" id="ycopy" title="Copy a plain-text summary of this year">Copy summary</button></div>
  <div class="cards kpi">
    <div><span class="k">Income${full ? '' : ''}</span><b>${money(f.income)}</b><span class="d">${mths.length} month${mths.length === 1 ? '' : 's'} of data</span></div>
    <div><span class="k">Spent${full ? ' · full amount' : ''}</span><b>${money(f.spent)}</b><span class="d">${money(avg)} a month</span></div>
    <div><span class="k">Saved</span><b class="${net < 0 ? 'neg' : ''}">${money(net)}</b><span class="d">${rate != null ? `${rate}% of income` : 'Mark your income categories on the Dashboard to see this'}</span></div></div>
  <div class="dgrid">
    <section class="dsec"><h2>Spending by category</h2>${cats.length ? cats.map(([cn, v]) => bar(cn ? catTag(cn) : 'Uncategorized', v, topC, `${f.spent > 0 ? Math.round(v / f.spent * 100) : 0}% of what you spent`)).join('') : '<p class="muted">Nothing spent this year.</p>'}</section>
    <section class="dsec"><h2>Month by month</h2>${rows.length ? `<table class="ytab"><thead><tr><th>Month</th><th>Income</th><th>Spent</th><th>Net</th></tr></thead><tbody>${rows.map(r => { const n = round2(r.income - r.spent); return `<tr><td>${mshort(r.m)}</td><td>${money(r.income)}</td><td>${money(r.spent)}</td><td class="${n < 0 ? 'neg' : ''}">${money(n)}</td></tr>`; }).join('')}</tbody></table>` : '<p class="muted">No data for this year.</p>'}</section></div>
  <div class="dgrid">
    <section class="dsec"><h2>Where most of it went</h2>${places.length ? places.map(([n, v, k]) => bar(esc(n), v, topP, `${k} charge${k === 1 ? '' : 's'}`)).join('') : '<p class="muted">Nothing yet.</p>'}</section>
    <section class="dsec"><h2>Where income came from</h2>${sources.length ? sources.map(([n, v, k]) => bar(esc(n), v, topI, `${k} deposit${k === 1 ? '' : 's'}`)).join('') : '<p class="muted">No income this year (mark your income categories on the Dashboard).</p>'}</section></div>
  ${tags.length ? `<div class="dgrid"><section class="dsec"><h2>Tags</h2>${tags.map(([n, v, k]) => bar(esc(n), v, topT, `${k} transaction${k === 1 ? '' : 's'}`)).join('')}</section></div>` : ''}</div>`;
  const go = y => { yearSel = y === thisYear ? '' : y; render(); };
  $('#yyear').addEventListener('change', e => go(e.target.value));
  $('#yprev').addEventListener('click', () => go(years[at + 1])); $('#ynext').addEventListener('click', () => go(years[at - 1]));
  $('#rview').addEventListener('change', e => setSetting('recView', e.target.value));
  $('#ycopy').addEventListener('click', () => {
    const line = (a, b) => `  ${a}${' '.repeat(Math.max(2, 30 - a.length))}${money(b)}`;
    copyText([`Budget summary for ${Y}${full ? ' (full amounts)' : ' (my share)'}`, '', line('Income', f.income), line('Spent', f.spent), line('Saved', net) + (rate != null ? ` (${rate}% of income)` : ''), '', 'Spending by category', ...cats.map(([cn, v]) => line(cn || 'Uncategorized', v)), '', 'Month by month (income / spent / net)', ...rows.map(r => `  ${monthName(r.m)}: ${money(r.income)} / ${money(r.spent)} / ${money(round2(r.income - r.spent))}`)].join('\n'));
  });
}

/* ───────── trends: what each recurring item actually cost, month by month ───────── */
function lineChart(labels, series) { // series: [{ name, color, vals (null = none), bold }] → an SVG line graph
  const W = 800, H = 240, L = 58, R = 30, T = 14, B = 30, all = series.flatMap(x => x.vals).filter(v => v != null), mx = Math.max(1, ...all);
  const p = 10 ** Math.floor(Math.log10(mx)), n = mx / p, top = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p, X = i => L + (labels.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (labels.length - 1)), Y = v => T + (H - T - B) * (1 - v / top), k = v => '$' + Math.round(v).toLocaleString('en-US');
  const grid = [0, 1, 2, 3, 4].map(i => { const v = top * i / 4; return `<line class="g" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${k(v)}</text>`; }).join('');
  const xs = labels.map((l, i) => `<text x="${X(i)}" y="${H - 9}" text-anchor="middle">${esc(l)}</text>`).join('');
  const lines = series.map(x => { let d = '', pen = false; x.vals.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)} `; pen = true; });
    return `<path d="${d}" fill="none" stroke="${x.color}" stroke-width="${x.bold ? 3 : 1.8}" stroke-linejoin="round" stroke-linecap="round"${x.bold ? '' : ' opacity=".85"'}/>` + x.vals.map((v, i) => v == null ? '' : `<circle cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="${x.bold ? 4 : 3}" fill="${x.color}"><title>${esc(x.name)} · ${esc(labels[i])}: ${money(v)}</title></circle>`).join(''); }).join('');
  return `<div class="lcwrap"><svg class="lc" viewBox="0 0 ${W} ${H}" role="img" aria-label="Spending by month">${grid}${xs}${lines}</svg><div class="lcleg">${series.map(x => `<span><i style="background:${x.color}"></i>${esc(x.name)}</span>`).join('')}</div></div>`;
}
const monthLabel = m => new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1).toLocaleDateString('en-US', { month: 'short' }) + " ’" + m.slice(2, 4);
const TSTATS = [['avg', 'Average'], ['total', 'Total'], ['median', 'Median'], ['min', 'Lowest'], ['max', 'Highest']];
function statOf(k, v) { // one summary of a row's months (months with nothing are left out)
  const a = v.filter(x => x != null); if (!a.length) return null; const sum = a.reduce((x, y) => x + y, 0);
  if (k === 'total') return round2(sum); if (k === 'min') return Math.min(...a); if (k === 'max') return Math.max(...a);
  if (k === 'median') { const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return round2(b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2); }
  return round2(sum / a.length);
}
let tsOpen = false; // keeps the Summary menu open while you tick several
function vTrends() {
  const N = D.settings?.trendMonths || 6, byCat = D.settings?.trendBy === 'cats', ch = chargesByItem(), field = viewField(), act = actualsByItem(ch, false, field), actK = actualsByItem(ch, true, field), T = today(), thisMonth = T.slice(0, 7);
  const stats = (Array.isArray(D.settings?.trendStats) ? D.settings.trendStats : ['avg']).filter(k => TSTATS.some(x => x[0] === k)), keepOpen = tsOpen; tsOpen = false;
  const window = []; for (let i = N - 1; i >= 0; i--) window.push(toISO(new Date(+T.slice(0, 4), +T.slice(5, 7) - 1 - i, 1)).slice(0, 7));
  const incN = new Set(D.recurring.filter(r => r.income).map(r => r.name));
  const firstData = byCat ? (D.transactions.length ? D.transactions.reduce((m, t) => (t.date < m ? t.date : m), '9999-99-99').slice(0, 7) : '') : Object.entries(act).filter(([n]) => !incN.has(n)).flatMap(([, o]) => Object.keys(o)).sort()[0];
  const months = window.filter(m => !firstData || m >= firstData).length ? window.filter(m => !firstData || m >= firstData) : window.slice(-1); // no empty columns from before you had any data
  const showOff = !!D.settings?.showInactive, offN = D.recurring.filter(r => r.name && !r.income && !r.active && months.some(m => act[r.name]?.[m] != null)).length;
  const items = byCat ? [] : D.recurring.filter(r => r.name && !r.income && (r.active || (showOff && months.some(m => act[r.name]?.[m] != null))));
  const names = [...D.groups]; for (const r of items) if (r.active && r.group && !names.includes(r.group)) names.push(r.group);
  const sections = names.map(g => ({ name: g, items: items.filter(r => r.active && r.group === g) }));
  const loose = items.filter(r => r.active && !r.group); if (loose.length) sections.push({ name: 'Ungrouped', items: loose });
  const off = items.filter(r => !r.active); if (off.length) sections.push({ name: 'Inactive', items: off });

  const val = (r, m) => act[r.name]?.[m] ?? null;
  const avgOf = vals => statOf('avg', vals);
  const sum = vals => statOf('total', vals);
  const kv = (r, m) => actK[r.name]?.[m] ?? null;
  const dirOf = (v, p) => (v == null || p == null ? '' : v > p + 0.004 ? ' up' : v < p - 0.004 ? ' dn' : ''); // against the month before: more = red, less = green
  const cell = (v, k, avg, n, missing, prev) => v == null ? `<td class="r ${missing ? 'miss' : 'none'}">${missing ? '–' : ''}</td>` : (k == null || Math.abs(k - v) > 0.004) ? `<td class="r ex" title="Includes ${money(round2(v - (k || 0)))} you excluded from the calculations">${money(v)}</td>` : `<td class="r${n > 1 && avg && k > avg * 1.25 ? ' hi' : ''}${dirOf(v, prev)}">${money(v)}</td>`;
  const statTds = vals => stats.map(k => { const x = statOf(k, vals); return `<td class="r">${x == null ? '' : k === 'avg' ? `<b>${money(x)}</b>` : money(x)}</td>`; }).join('');
  const itemRow = r => {
    const vals = months.map(m => val(r, m)), kept = months.map(m => kv(r, m)), avg = avgOf(kept), n = kept.filter(x => x != null).length, first = Object.keys(act[r.name] || {}).sort()[0];
    return `<tr><td class="t">${esc(r.name)}</td>` + months.map((m, i) => cell(vals[i], kept[i], avg, n, vals[i] == null && first && m > first && m < thisMonth, vals[i - 1])).join('') + statTds(kept) + '</tr>';
  };
  const sumRow = (label, its, cls) => {
    const vals = months.map(m => sum(its.map(r => val(r, m)))), keptVals = months.map(m => sum(its.map(r => kv(r, m))));
    return `<tr class="${cls}"><td class="t"><b>${esc(label)}</b></td>` + vals.map((v, i) => `<td class="r${dirOf(v, vals[i - 1])}">${v == null ? '' : money(v)}</td>`).join('') + statTds(keptVals) + '</tr>';
  };
  const fl = byCat ? Object.fromEntries(months.map(m => [m, flows(m, '', field === 'cost')])) : null; // what was spent in each category, from every transaction
  const catTot = {}; if (byCat) for (const m of months) for (const [cn, v] of Object.entries(fl[m].cats)) catTot[cn] = round2((catTot[cn] || 0) + v);
  const catList = Object.keys(catTot).filter(cn => Math.abs(catTot[cn]) > 0.004).sort((a, b) => catTot[b] - catTot[a]);
  const cval = (cn, m) => (cn in fl[m].cats ? fl[m].cats[cn] : null);
  const catRow = cn => { const vals = months.map(m => cval(cn, m)), avg = avgOf(vals), n = vals.filter(x => x != null).length, first = months.find(m => cval(cn, m) != null);
    return `<tr><td class="t">${cn ? catTag(cn) : 'Uncategorized'}</td>` + months.map((m, i) => cell(vals[i], vals[i], avg, n, vals[i] == null && first && m > first && m < thisMonth, vals[i - 1])).join('') + statTds(vals) + '</tr>'; };
  const totals = byCat ? months.map(m => fl[m].spent) : months.map(m => sum(items.map(r => val(r, m))));
  const body = byCat ? catList.map(catRow).join('') : sections.filter(s => s.items.length).map(s => sumRow(s.name, s.items, 'grp') + s.items.map(itemRow).join('')).join('');
  const foot = byCat ? `<tr class="tot"><td class="t"><b>All categories</b></td>` + totals.map((v, i) => `<td class="r${dirOf(v, totals[i - 1])}">${money(v)}</td>`).join('') + statTds(totals) + '</tr>' : sumRow('All items', items, 'tot');
  const graph = D.settings?.trendMode === 'graph';
  const seen = totals.filter(x => x != null), grand = round2(seen.reduce((a, b) => a + b, 0)), peakV = Math.max(0, ...seen), peakM = months[totals.indexOf(peakV)];
  const GC = ['#3e63dd', '#30a46c', '#e5484d', '#8e4ec6', '#12a594', '#f76b15', '#d6409f', '#8b8d98'];
  const series = [{ name: 'Total', color: getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#9a6400', bold: true, vals: totals }];
  if (byCat) catList.slice(0, 7).forEach((cn, gi) => series.push({ name: cn || 'Uncategorized', color: GC[gi % GC.length], vals: months.map(m => cval(cn, m)) }));
  else sections.filter(s => s.items.length).forEach((s, gi) => { const vals = months.map(m => sum(s.items.map(r => val(r, m)))); if (vals.some(x => x != null)) series.push({ name: s.name, color: GC[gi % GC.length], vals }); });
  const trendTop = seen.length ? `<div class="cards"><div><b>${money(grand)}</b><span>total spent · ${months.length === 1 ? 'this month' : `last ${months.length} months`}</span></div><div><b>${money(round2(grand / seen.length))}</b><span>average per month</span></div><div><b>${money(peakV)}</b><span>highest month · ${esc(monthLabel(peakM))}</span></div></div>${graph ? lineChart(months.map(monthLabel), series) : ''}` : '';
  $('#view').innerHTML = `
  <div class="bar"><label>Show <select id="tm">${[3, 6, 12].map(n => `<option value="${n}"${n === N ? ' selected' : ''}>last ${n} months</option>`).join('')}</select></label><label>By <select id="tby"><option value="items"${byCat ? '' : ' selected'}>Recurring items</option><option value="cats"${byCat ? ' selected' : ''}>Categories</option></select></label><label>View <select id="tmode"><option value="table"${graph ? '' : ' selected'}>Table</option><option value="graph"${graph ? ' selected' : ''}>Line graph</option></select></label>
    <details class="ms" id="tsd"${keepOpen ? ' open' : ''}><summary title="Which summary columns to show after the months">Summary: ${stats.length ? stats.map(k => TSTATS.find(x => x[0] === k)[1]).join(', ') : 'none'}</summary><div class="msp">${TSTATS.map(([k, l]) => `<label><input type="checkbox" data-ts="${k}"${stats.includes(k) ? ' checked' : ''}> ${l}</label>`).join('')}</div></details>
    ${rviewSel()}${futHtml()}${byCat ? '' : `<label title="Inactive items are hidden unless this is ticked (the same setting as on the Recurring page)"><input id="showoff" type="checkbox"${showOff ? ' checked' : ''}> Show inactive${offN ? ` (${offN})` : ''}</label>`}
    <span class="muted">${byCat ? 'What you spent in each category, from every transaction.' : 'What each item actually cost, from charges and line items tagged to it.'} Red = more than the month before · green = less · shaded = well above its own average · red dash = no charge that month${byCat ? '' : ' · struck through = includes a charge you excluded (shown in the history, left out of the average)'}.</span></div>
  ${firstData ? trendTop + (graph ? '' : `<div class="wrap"><table class="trend"><thead><tr><th>${byCat ? 'Category' : 'Item'}</th>${months.map(m => `<th class="r">${monthLabel(m)}</th>`).join('')}${stats.map(k => `<th class="r">${TSTATS.find(x => x[0] === k)[1]}</th>`).join('')}</tr></thead>
    <tbody>${body}${foot}</tbody></table></div>`) : `<div class="card"><h2>Nothing to show yet</h2><p>${byCat ? 'Add some transactions and what you spent in each category will appear here.' : 'Tag transactions, or line items on a split charge, with a recurring item and their monthly amounts will appear here.'}</p></div>`}`;
  $('#tmode').addEventListener('change', e => setSetting('trendMode', e.target.value)); $('#tm').addEventListener('change', e => setSetting('trendMonths', +e.target.value)); $('#showoff')?.addEventListener('change', e => setSetting('showInactive', e.target.checked));
  $('#tby').addEventListener('change', e => setSetting('trendBy', e.target.value));
  $('#tsd').addEventListener('change', e => { tsOpen = true; setSetting('trendStats', [...$('#tsd').querySelectorAll('[data-ts]')].filter(x => x.checked).map(x => x.dataset.ts)); });
  $('#rview').addEventListener('change', e => setSetting('recView', e.target.value));
}

/* ───────── display options: light / dark, and hiding dollar amounts ───────── */
const THEMES = [['', 'Match my computer'], ['light', 'Light'], ['dark', 'Dark']];
const themeNow = () => { try { return localStorage.getItem('theme') || ''; } catch { return ''; } };
function setTheme(t) { try { t ? localStorage.setItem('theme', t) : localStorage.removeItem('theme'); } catch {} if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }
$('#theme').addEventListener('click', () => { const dark = themeNow() ? themeNow() === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; setTheme(dark ? 'light' : 'dark'); if (view === 'settings') render(); });
let hiding = false; try { hiding = localStorage.getItem('hide') === '1'; } catch {}
const AMT_G = /-?\$\d[\d,]*(?:\.\d+)?/g, AMT_1 = /-?\$\d[\d,]*(?:\.\d+)?/;
const amtObserver = new MutationObserver(() => maskAmounts());
function maskText(n) { // one piece of text: each dollar amount in it becomes a $••• you can click to show (and click again to hide) on its own
  const txt = n.nodeValue, p = n.parentElement;
  if (/^(OPTION|TEXTAREA|TITLE)$/.test(p.tagName) || p instanceof SVGElement) { n.nodeValue = txt.replace(AMT_G, () => '$•••'); return; }
  const frag = document.createDocumentFragment(); let at = 0;
  for (const m of txt.matchAll(AMT_G)) { if (m.index > at) frag.append(txt.slice(at, m.index)); const sp = document.createElement('span'); sp.className = 'amtm'; sp.dataset.v = m[0]; sp.textContent = '$•••'; frag.append(sp); at = m.index + m[0].length; }
  if (at < txt.length) frag.append(txt.slice(at)); n.replaceWith(frag);
}
function maskAmounts() { // every dollar amount on screen becomes $••• (text and tooltips); turning it off redraws the page
  if (!hiding) return; amtObserver.disconnect();
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), nodes = []; let n;
  while ((n = w.nextNode())) { const p = n.parentElement; if (p && !p.closest('.amtm') && !/^(SCRIPT|STYLE)$/.test(p.tagName) && AMT_1.test(n.nodeValue)) nodes.push(n); }
  nodes.forEach(maskText);
  for (const el of document.querySelectorAll('[title]')) if (AMT_1.test(el.title)) el.title = el.title.replace(AMT_G, () => '$•••');
  amtObserver.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title'] });
}
document.addEventListener('click', e => { // click a hidden amount to show just that one; click it again to hide it
  const sp = hiding && e.target.closest?.('.amtm'); if (!sp) return; e.preventDefault(); e.stopPropagation();
  const on = sp.classList.toggle('shown'); sp.textContent = on ? sp.dataset.v : '$•••';
}, true);
function setHide(on, redraw = true) {
  hiding = on; try { localStorage.setItem('hide', on ? '1' : '0'); } catch {}
  document.body.classList.toggle('hide-amts', on); $('#hide').classList.toggle('on', on); $('#hide').title = on ? 'Amounts are hidden — click one to show just that amount, or this button (H) to show them all' : 'Hide dollar amounts (H) — Shift+H hides them whenever you leave this tab';
  if (on) maskAmounts(); else { amtObserver.disconnect(); document.querySelectorAll('.amtm').forEach(x => x.replaceWith(x.dataset.v)); if (redraw && D) render(); }
}
$('#tourbtn').addEventListener('click', () => startTour());
$('#hide').addEventListener('click', () => { setHide(!hiding); if (view === 'settings') render(); });
setHide(hiding, false);
let autoHide = false; try { autoHide = localStorage.getItem('autohide') === '1'; } catch {} // opt-in: Settings → Appearance
const leaving = () => { if (autoHide && !hiding && D) setHide(true, false); }; // amounts stay hidden until you show them (H, or the eye)
function setAutoHide(on, say = true) { // Shift+H, the Settings switch, or Ctrl+K
  autoHide = on; try { localStorage.setItem('autohide', on ? '1' : '0'); } catch {} $('#hide').classList.toggle('auto', on);
  if (say) { const m = on ? 'Amounts will hide when you leave this tab (Shift+H turns it off)' : 'Amounts stay as they are when you leave this tab'; setStatus(m); setTimeout(() => { if ($('#status').textContent === m) setStatus(''); }, 4000); if (view === 'settings') render(); }
}
$('#hide').classList.toggle('auto', autoHide);
addEventListener('blur', leaving); document.addEventListener('visibilitychange', () => { if (document.hidden) leaving(); });
document.addEventListener('keydown', e => { // H shows or hides dollar amounts, on any page
  if ((e.key !== 'h' && e.key !== 'H') || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || !D) return;
  const a = document.activeElement; if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
  if (cb || tourAt >= 0) return; e.preventDefault(); if (e.shiftKey) return setAutoHide(!autoHide); /* Shift+H: hide when I leave */ setHide(!hiding); if (view === 'settings') render();
});

/* ───────── panels that pop out (Columns, People, Edit groups, Categories) ───────── */
const popOpen = () => document.querySelector('.panel.pop');
function closePops() { showCols = showPeople = showGroups = showCats = false; render(); }
document.addEventListener('click', e => { // a click outside the open panel closes it (and does nothing else); its ✕ closes it too
  const p = popOpen(); if (!p) return;
  if (e.target.closest('[data-act=popclose]')) { e.preventDefault(); return closePops(); }
  if (p.contains(e.target) || e.target.closest('#cols,#people,#grp,#dcats,#dsetup,#tour,.tour') || e.target.closest('.cbpop')) return;
  e.preventDefault(); e.stopPropagation(); closePops();
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && popOpen() && !cb && tourAt < 0 && cardId == null) { closePops(); } });

/* ───────── first-run tour ───────── */
const TOUR = [
  { view: 'dashboard', sel: '#nav [data-view=dashboard]', t: 'Dashboard', d: 'A month at a glance: what you spent, what recurring charges are still to come, where the money went, and who owes you.' },
  { view: 'transactions', sel: '#nav [data-view=transactions]', t: 'Transactions', d: 'Every transaction. Click a row to open it, split it with someone, add line items or tag it to a recurring item. Search and filters are above the list.' },
  { view: 'transactions', sel: '#add', t: 'Add a transaction', d: 'Click <b>+ Add</b> to start one. Type a description: your earlier ones appear, and <b>Tab</b> takes the top match and fills the category, accounts and amount for you. Category, accounts and recurring item are type-to-search lists too.' },
  { view: 'transactions', open: true, sel: '#drawer [data-f=cat]', t: "A transaction's card", d: 'Click any row to open its card like this one. Fields save as you leave them, and ‹ › step through the list.' },
  { view: 'transactions', open: true, sel: '#drawer [data-f=split]', t: 'Split it with someone', d: 'Choose <b>With someone new…</b> (or a person you already added) to split a charge. It starts 50/50: type either share, or use the calculator button for something like +75. It then shows up under <b>Owed to me</b>, where you request and track the payback. Use <b>+ Add line</b> to split one charge into line items.' },
  { view: 'recurring', sel: '#nav [data-view=recurring]', t: 'Recurring', d: 'Your monthly commitments. Tag transactions with an item and its monthly amount works itself out; there is nothing to type. Add a link to where you pay each one.' },
  { view: 'owed', sel: '#nav [data-view=owed]', t: 'Owed to me', d: 'Split a charge with someone and it collects here. Request what they owe, copy a message to send them, and match the payments you receive.' },
  { view: 'trends', sel: '#nav [data-view=trends]', t: 'Trends', d: 'What each recurring item actually cost, month by month, so a bill that crept up stands out.' },
  { view: 'settings', sel: '#nav [data-view=settings]', t: 'Settings', d: 'Your own categories and accounts, light or dark, and the sample data. Nothing here is specific to anyone.' },
  { sel: '#hide', t: 'Hide amounts', d: 'Showing someone the app? Click this to replace every dollar amount with $•••. Click again to bring them back.' },
  { sel: '#theme', t: 'Light or dark', d: 'Switch the look here.' },
  { sel: '#tourbtn', t: 'That\'s the tour', d: 'Take it again any time with this ? button, or from Settings.' },
];
let tourAt = -1, tourDir = 1;
function endTour() { if (cardId != null && TOUR[tourAt]?.open) closeCard(); tourAt = -1; document.querySelectorAll('.tour-hl').forEach(e => e.classList.remove('tour-hl')); $('#tour')?.remove(); markTourDone(); }
function tourStep(i) {
  if (i >= TOUR.length) return endTour();
  i = Math.max(0, i); tourDir = i >= tourAt ? 1 : -1; const prevStep = TOUR[tourAt]; tourAt = i; const st = TOUR[i];
  document.querySelectorAll('.tour-hl').forEach(e => e.classList.remove('tour-hl'));
  if (st.view && view !== st.view) { closeCard(); view = st.view; render(); }
  if (st.open) { // show a real transaction's card (nothing is changed), one you can split
    const ex = D.transactions.find(t => (t.amt || 0) < 0 && !(t.parts || []).length) || D.transactions[0];
    if (!ex) { return tourStep(i + (tourDir < 0 ? -1 : 1)); }
    if (cardId !== ex.id) { cardNew = null; openCard(ex.id); }
  } else if (cardId != null && prevStep?.open) closeCard();
  scrollTo(0, 0);
  const el = st.sel ? $(st.sel) : null; el?.classList.add('tour-hl');
  let box = $('#tour'); if (!box) { box = document.createElement('div'); box.id = 'tour'; box.className = 'tour'; document.body.appendChild(box); }
  const last = i === TOUR.length - 1;
  box.innerHTML = `<b>${st.t}</b><p>${st.d}${last && demo ? ' You\'re looking at made-up sample data; use <b>Exit sample data</b> at the top when you\'re ready to use your own.' : ''}</p><div class="trow"><span class="muted">${i + 1} of ${TOUR.length}</span><span><button class="btn ghost sm" data-t="skip">Skip</button> ${i ? '<button class="btn ghost sm" data-t="back">Back</button> ' : ''}<button class="btn sm" data-t="next">${last ? 'Done' : 'Next'}</button></span></div>`;
  const r = el?.getBoundingClientRect();
  const vw = innerWidth || 1000, vh = innerHeight || 700; // (guards against a window that reports no size yet)
  box.style.top = (r ? Math.max(8, Math.min(r.bottom + 14, vh - 190)) : vh * 0.32) + 'px';
  box.style.left = (r ? Math.max(12, Math.min(r.left, vw - 352)) : Math.max(12, (vw - 340) / 2)) + 'px';
}
function startTour() { if (D) tourStep(0); }
document.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; if (b.dataset.t === 'skip') endTour(); else tourStep(tourAt + (b.dataset.t === 'back' ? -1 : 1)); });
document.addEventListener('keydown', e => { if (tourAt >= 0 && e.key === 'Escape') endTour(); else if (e.key === 'Escape' && (owedPop != null || owedAn) && view === 'owed' && cardId == null && !cb) { owedPop = null; owedAn = false; render(); } });

/* ───────── settings: appearance and your own lists ───────── */
const SETSECS = [['appearance', 'Appearance'], ['data', 'Your data'], ['categories', 'Categories'], ['accounts', 'Accounts'], ['templates', 'Templates'], ['sample', 'Sample data & tour'], ['about', 'About']];
let setSec = 'appearance'; try { const v = sessionStorage.getItem('setsec'); if (SETSECS.some(x => x[0] === v)) setSec = v; } catch {}
const LISTS = [['categories', 'Categories', 'What a transaction is for'], ['accounts', 'Accounts', 'Where money comes from and goes to']];
const styleCtl = n => { const s = catStyle(n) || {}, col = /^#[0-9a-f]{6}$/i.test(s.color || '') ? s.color : '';
  return `<input data-lic class="ic" maxlength="4" placeholder="☺" title="An icon: any emoji or letter" value="${esc(s.icon || '')}"><select data-lcol title="Color"${col ? ` style="border-left:6px solid ${col}"` : ''}><option value="">No color</option>${CAT_COLORS.map(([nm, hex]) => `<option value="${hex}"${col === hex ? ' selected' : ''}>${nm}</option>`).join('')}</select>`; };
const budCtl = n => `<input type="number" data-lbud class="bud" min="0" step="1" placeholder="Budget" title="An optional monthly budget for this category: the Dashboard shows how much of it is used" value="${budgetOf(n) || ''}">`;
function vSettings() {
  const L = D.lists || {};
  const sc = k => `class="dsec${setSec === k ? ' cur' : ''}" data-sec="${k}"`;
  const listPanel = ([k, title, hint]) => `<section ${sc(k)} data-list="${k}"><h2>${title}</h2><p class="muted small">${hint}. Renaming one updates your transactions; removing one leaves them as they are.${k === 'categories' ? ' Optionally give one a monthly <b>budget</b>; the Dashboard then shows how much of it you have used.' : ''}${k === 'accounts' ? ' Switch on <b>Not in totals</b> for an account (say, a rewards balance) that shouldn’t count as spending or income; its transactions stay in the list.' : ''}</p>
    ${(L[k] || []).map((n, i) => `<div class="rrow" data-i="${i}"><input data-ln value="${esc(n)}">${k === 'categories' ? styleCtl(n) + budCtl(n) : k === 'accounts' ? `<label class="aoff" title="Leave this account out of the totals: its transactions stay in the list, but aren’t counted as spending or income on the Dashboard, Trends or Year"><input type="checkbox" class="tgl" data-aoff${D.settings?.acctOff?.[n] ? ' checked' : ''}> Not in totals</label>` : ''}<button class="btn ghost sm" data-act="lup" title="Move up">↑</button><button class="btn ghost sm" data-act="ldown" title="Move down">↓</button><button class="x" data-act="ldel" title="Remove">✕</button></div>`).join('')}
    <form class="rrow" data-lnew><input name="n" placeholder="Add one…" required><button class="btn sm">Add</button></form></section>`;
  const tpls = D.settings?.templates || [];
  const opt = (id, title, hint, on, tip) => `<label class="srow" title="${esc(tip || '')}"><span class="st1"><b>${title}</b><small>${hint}</small></span><input id="${id}" type="checkbox" class="tgl"${on ? ' checked' : ''}></label>`;
  $('#view').innerHTML = `<div id="set"><div class="slay"><nav class="snav" aria-label="Settings sections">${SETSECS.map(([k, l]) => `<button class="snavb${setSec === k ? ' on' : ''}" data-sec="${k}">${l}</button>`).join('')}</nav><div class="spane">
    <section ${sc('appearance')}><h2>Appearance</h2>
      <label class="srow"><span class="st1"><b>Theme</b><small>Light, dark, or follow this device</small></span><select id="sthe">${THEMES.map(([v, l]) => `<option value="${v}"${themeNow() === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      ${opt('shide', 'Hide dollar amounts', 'Shows $••• instead, for showing someone the app. Click an amount to show just that one. Press H to switch.', hiding)}
      ${opt('sauto', 'Hide amounts when I leave', 'Hides them whenever you switch to another tab or window. Press Shift+H to switch.', autoHide, 'When you switch to another tab or window, amounts are hidden until you show them again')}
      ${opt('fut', 'Count future-dated transactions', 'A scheduled bill or a prediction counts in the totals. Turn off to leave them out.', !futureOff())}</section>
    <section ${sc('data')}><h2>Your data</h2><p class="muted small">${exp ? 'You are <b>experimenting</b> on a copy: nothing is saved unless you keep it.' : demo ? 'You are looking at the <b>sample data</b> (made up, not saved).' : local ? 'Kept on <b>this device</b>, in this browser only.' : `Saved in <b>${esc(handle?.name || 'your data file')}</b>.`} ${D.transactions.length} transactions · ${D.recurring.length} recurring items.</p>
      <div class="srow"><span class="st1"><b>Bank file</b><small>Add transactions from a CSV your bank gives you</small></span><button class="btn ghost" id="simport">Import…</button></div>
      ${demo || viewOnly || exp ? '' : '<div class="srow"><span class="st1"><b>Experiment</b><small>Try changes on a copy first; nothing is saved unless you keep it</small></span><button class="btn ghost" id="expstart">Start…</button></div>'}${local && !demo && !exp ? localRows() : ''}${demo || viewOnly || local || exp ? '' : '<div class="srow"><span class="st1"><b>Excel</b><small>Write your transactions into a workbook you pick</small></span><button class="btn ghost" id="export" title="Write your transactions into an Excel workbook you pick">Export…</button></div>'}
      ${'showDirectoryPicker' in window && !demo && !exp && !viewOnly && !local ? `<div class="srow"><span class="st1"><b>Receipts folder</b><small>${rcptDir ? esc(rcptDir.name) : 'Not chosen yet'} — one sub-folder per recurring group</small></span><button class="btn ghost" id="rcptfolder" title="Receipts you add to a transaction are saved here, in a folder for each recurring group">Choose…</button></div>` : ''}
      <div class="srow stack trunc"><span class="st1"><b>Remove old transactions</b><small id="trn">Pick a date to see how many that would remove. You can undo it until you close the app.</small></span><span class="ctl"><select id="trk"><option value="before">before</option><option value="after">after</option></select><input type="date" id="trd" aria-label="Date"><button class="btn ghost sm" id="trgo" disabled>Remove…</button></span></div></section>
    ${LISTS.map(listPanel).join('')}
    <section ${sc('templates')}><h2>Templates</h2>${tpls.length ? tpls.map(x => `<div class="rrow" data-tid="${x.id}"><b>${esc(x.name)}</b><span class="muted small">${[x.cat, x.amt != null ? money(x.amt) : ''].filter(Boolean).map(esc).join(' · ')}</span><button class="x" data-tpldel title="Delete this template">✕</button></div>`).join('') : '<p class="muted small">None yet. Open a transaction and choose “Save as template” to reuse it from the Transactions page.</p>'}</section>
    <section ${sc('sample')}><h2>Sample data &amp; tour</h2><p class="muted small">Look around a made-up budget without touching your own data. Nothing in it is saved. (The same sample is in <b>sample-data.json</b>, which you can also open like any data file.)</p>
      <div class="rrow">${demo ? '<button class="btn" id="sexit">Back to my data</button>' : '<button class="btn ghost" id="sdemo">Look at the sample data</button>'}<button class="btn ghost" id="stour">Take the tour</button></div></section>
    <section ${sc('about')}><h2>About</h2><p class="muted small">Version <b>${VERSION}</b> · ${fmt(BUILT)}. Running from <b>${esc(location.protocol === 'file:' ? 'a file on this computer' : location.host)}</b>.</p>
      <p class="muted small">Press <b>N</b> on any page to add a transaction, <b>Ctrl+K</b> to search and run commands, <b>Ctrl+Z</b> to undo (this session only). Hosting a copy? Its version is shown at the bottom of every page — if it is lower than this one, upload the app files again.</p>
      <details class="chg"><summary>What’s new</summary>${CHANGES.slice(0, 5).map(([v, d, t]) => `<div class="small"><b>${v}</b> <span class="muted">${fmt(d)}</span> — ${esc(t)}</div>`).join('')}</details></section></div></div></div>`;
  const root = $('#set');
  root.addEventListener('click', e => { const b = e.target.closest('button.snavb'); if (!b) return; setSec = b.dataset.sec; try { sessionStorage.setItem('setsec', setSec); } catch {} render(); });
  $('#sthe').addEventListener('change', e => { setTheme(e.target.value); });
  $('#simport').addEventListener('click', openImport); $('#sdemo')?.addEventListener('click', () => enterDemo(false)); $('#sexit')?.addEventListener('click', () => exitDemo()); $('#stour').addEventListener('click', () => startTour());
  $('#shide').addEventListener('change', e => { setHide(e.target.checked); if (view === 'settings') render(); });
  { const gone = () => { const k = $('#trk').value, d = $('#trd').value; return d ? D.transactions.filter(t => (k === 'before' ? t.date < d : t.date > d)) : []; };
    const upd = () => { const g = gone(), d = $('#trd').value, k = $('#trk').value; $('#trgo').disabled = !g.length; $('#trgo').textContent = g.length ? `Remove ${g.length}…` : 'Remove…';
      $('#trn').textContent = !d ? 'Pick a date to see how many that would remove. You can undo it until you close the app.' : g.length ? `${g.length} of ${D.transactions.length} transactions are dated ${k} ${fmt(d)} (${fmt(g.reduce((m, t) => (t.date < m ? t.date : m), '9999'))} to ${fmt(g.reduce((m, t) => (t.date > m ? t.date : m), ''))}).` : `Nothing is dated ${k} ${fmt(d)}.`; };
    $('#trk').addEventListener('change', upd); $('#trd').addEventListener('input', upd);
    $('#trgo').addEventListener('click', () => { const g = gone(), k = $('#trk').value, d = $('#trd').value; if (!g.length) return;
      if (!confirm(`Remove ${g.length} transaction${g.length === 1 ? '' : 's'} dated ${k} ${fmt(d)}, with their line items?\n\nYou can undo this (Ctrl+Z) until you close the app — but make a copy of your data file first if you might want them back.`)) return;
      const ids = new Set(g.map(t => t.id)); closeCard(); commit(d2 => { d2.transactions = d2.transactions.filter(t => !ids.has(t.id)); for (const x of d2.transactions) if (ids.has(x.pair)) delete x.pair; }).then(() => setStatus(`Saved · removed ${g.length} transaction${g.length === 1 ? '' : 's'} (Ctrl+Z undoes it)`)); });
    $('#rcptfolder')?.addEventListener('click', async () => { try { const h = await showDirectoryPicker({ id: 'receipts', mode: 'readwrite' }); rcptDir = h; await kv('readwrite', st => st.put(h, 'receipts')); render(); } catch (err) { if (err.name !== 'AbortError') setStatus(err.message, true); } }); }
  $('#sauto').addEventListener('change', e => setAutoHide(e.target.checked, false));
  const edit = (k, fn) => commit(d => { d.lists = d.lists || {}; d.lists[k] = d.lists[k] || []; fn(d.lists[k], d); });
  const rename = (d, k, from, to) => { // a renamed category/account follows through every transaction
    for (const t of d.transactions) { if (k === 'categories' && t.cat === from) t.cat = to; if (k === 'accounts') { if (t.from === from) t.from = to; if (t.to === from) t.to = to; } }
    if (k === 'categories' && d.settings?.catStyle && from in d.settings.catStyle) { d.settings.catStyle[to] = d.settings.catStyle[from]; delete d.settings.catStyle[from]; }
    if (k === 'accounts' && d.settings?.acctOff && from in d.settings.acctOff) { d.settings.acctOff[to] = d.settings.acctOff[from]; delete d.settings.acctOff[from]; }
    if (k === 'categories' && d.settings?.budgets && from in d.settings.budgets) { d.settings.budgets[to] = d.settings.budgets[from]; delete d.settings.budgets[from]; }
    if (k === 'categories' && d.settings?.catKinds && from in d.settings.catKinds) { d.settings.catKinds[to] = d.settings.catKinds[from]; delete d.settings.catKinds[from]; }
  };
  root.addEventListener('change', e => { // an account left out of the totals
    const t = e.target.closest('[data-aoff]'); if (!t) return; const name = (D.lists.accounts || [])[+t.closest('.rrow').dataset.i]; if (name == null) return;
    const m = { ...(D.settings?.acctOff || {}) }; if (t.checked) m[name] = true; else delete m[name]; setSetting('acctOff', m);
  });
  root.addEventListener('change', e => { // a category's icon or color
    const c = e.target.closest('[data-lic],[data-lcol]'); if (!c) return; const row = c.closest('.rrow'), name = (D.lists.categories || [])[+row.dataset.i]; if (name == null) return;
    const icon = [...row.querySelector('[data-lic]').value.trim()].slice(0, 2).join(''), color = row.querySelector('[data-lcol]').value;
    commit(d => { d.settings ??= {}; const m = d.settings.catStyle ??= {}; if (icon || color) m[name] = { ...(icon ? { icon } : {}), ...(color ? { color } : {}) }; else delete m[name]; });
  });
  root.addEventListener('change', e => { // a category's monthly budget (blank = none)
    const b = e.target.closest('[data-lbud]'); if (!b) return; const name = (D.lists.categories || [])[+b.closest('.rrow').dataset.i]; if (name == null) return;
    const v = Math.max(0, round2(+b.value || 0)), m = { ...(D.settings?.budgets || {}) }; if (v) m[name] = v; else delete m[name]; setSetting('budgets', m);
  });
  root.addEventListener('click', e => { const b = e.target.closest('[data-tpldel]'); if (!b) return; const id = +b.closest('[data-tid]').dataset.tid; commit(d => { d.settings.templates = (d.settings.templates || []).filter(x => x.id !== id); }); });
  root.addEventListener('change', e => {
    const inp = e.target.closest('[data-ln]'); if (!inp) return; const row = inp.closest('.rrow'), k = inp.closest('[data-list]').dataset.list, i = +row.dataset.i, v = inp.value.trim();
    edit(k, (a, d) => { if (!v) throw new Error('A name can’t be empty.'); if (a.includes(v) && a[i] !== v) throw new Error(`“${v}” is already in the list.`); const old = a[i]; a[i] = v; rename(d, k, old, v); });
  });
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return; const row = b.closest('.rrow'), k = b.closest('[data-list]').dataset.list, i = +row.dataset.i, act = b.dataset.act;
    if (act === 'ldel') {
      const name = (L[k] || [])[i], used = D.transactions.filter(t => (k === 'categories' ? t.cat === name : t.from === name || t.to === name)).length;
      if (used && !confirm(`${used} transaction${used === 1 ? '' : 's'} use “${name}”. They'll keep it, but it won't be in the list any more. Remove it?`)) return;
      edit(k, a => { a.splice(i, 1); });
    } else if (act === 'lup' && i > 0) edit(k, a => { [a[i - 1], a[i]] = [a[i], a[i - 1]]; });
    else if (act === 'ldown') edit(k, a => { if (i < a.length - 1) [a[i + 1], a[i]] = [a[i], a[i + 1]]; });
  });
  root.addEventListener('submit', e => { const f = e.target.closest('[data-lnew]'); if (!f) return; e.preventDefault(); const k = f.closest('[data-list]').dataset.list, v = f.n.value.trim(); if (v) edit(k, a => { if (a.includes(v)) throw new Error(`“${v}” is already in the list.`); a.push(v); }); });
}

/* ───────── recurring vs income ───────── */
const INCOME_BASES = [['this', 'This month'], ['last', 'Last month'], ['avg3', '3-month average'], ['recurring', 'Recurring income'], ['fixed', 'A fixed amount']];
const incomeBasis = () => (INCOME_BASES.some(b => b[0] === D.settings?.incomeBasis) ? D.settings.incomeBasis : 'this');
const monthAdd = (m, n) => toISO(new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).slice(0, 7);
const covered = m => { const first = D.transactions.reduce((a, t) => (t.date < a ? t.date : a), '9999'); return first <= m + '-07'; }; // a month your data covers from near its start
function incomeFor(M) { // { amt, label } — the income to compare recurring against, from the categories you marked as Income (or a fixed amount you enter)
  const b = incomeBasis(), isNow = M === today().slice(0, 7), inc = m => flows(m, '', false).income;
  if (b === 'fixed') { const v = +D.settings?.incomeFixed || 0; return { amt: v > 0 ? v : null, label: 'expected amount' }; }
  if (b === 'recurring') { const ch = chargesByItem(), v = sumOf(D.recurring.filter(r => r.active && r.income).map(r => derive(r, ch, 'cost').monthly)); return { amt: v > 0 ? v : null, label: 'recurring' }; } // the income items on the Recurring page, per month
  if (!D.settings?.catKinds) return { amt: null, label: '', unset: true };
  if (b === 'this') return { amt: inc(M) > 0 ? inc(M) : null, label: isNow ? 'this month' : monthName(M) };
  if (b === 'last') { const m = monthAdd(M, -1); return { amt: covered(m) && inc(m) > 0 ? inc(m) : null, label: monthName(m).split(' ')[0] }; }
  const ms = [1, 2, 3].map(n => monthAdd(M, -n)).filter(covered), v = ms.map(inc).filter(x => x > 0);
  return { amt: v.length ? round2(v.reduce((a, x) => a + x, 0) / v.length) : null, label: v.length === 1 ? '1 month with income' : `${v.length}-month average` };
}
const commitments = ch => { ch = ch || chargesByItem(); return sumOf(D.recurring.filter(r => r.active && !r.income).map(r => derive(r, ch, 'mine').monthly)); }; // your share of every active item (not income)
function incomeCardHtml(M, link) { // recurring (your share) as a share of income: the % and a small bar; the amounts are in the tooltip
  const c = commitments(), inc = incomeFor(M), pct = inc.amt ? Math.round(c / inc.amt * 100) : null;
  const tip = pct == null ? '' : `${money(c)} of ${money(inc.amt)} (${inc.label})`;
  const body = inc.unset ? '<b>—</b><span>Mark your income categories to compare</span>'
    : pct == null ? `<b>—</b><span>${inc.label === 'expected amount' ? 'Enter your monthly income' : inc.label === 'recurring' ? 'Add recurring income on the Recurring page' : /average$/.test(inc.label) ? 'No earlier month with income' : `No income in ${esc(inc.label)}`}</span>`
    : `<b${pct > 100 ? ' class="neg"' : ''}>${pct}%</b><span class="k">of income · ${esc(inc.label)}</span><i class="meter"><u style="width:${Math.min(100, pct)}%"></u></i><span>${money(round2(inc.amt - c))} left over</span>`;
  return `<div class="inc${link ? ' lnk' : ''}"${link ? ' data-go="recurring"' : ''} title="${esc(link ? (tip ? tip + ' — ' : '') + 'Change what it is compared with on the Recurring page' : tip)}">${body}</div>`;
}
const incomeSelHtml = () => `<label>Compare with income <select id="ibasis">${INCOME_BASES.map(([v, l]) => `<option value="${v}"${incomeBasis() === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>${incomeBasis() === 'fixed' ? `<input id="ifixed" type="number" min="0" step="0.01" class="num" style="width:130px" placeholder="Monthly income" value="${D.settings?.incomeFixed || ''}">` : ''}`;
const wireIncomeSel = () => { $('#ibasis')?.addEventListener('change', e => setSetting('incomeBasis', e.target.value)); $('#ifixed')?.addEventListener('change', e => setSetting('incomeFixed', Math.max(0, +e.target.value || 0))); };

/* ───────── dashboard: a month at a glance ───────── */
let dashMonth = '', showCats = false;
const KINDS = [['spend', 'Spending'], ['income', 'Income'], ['skip', 'Ignore (e.g. transfers)']];
const catKind = c => D.settings?.catKinds?.[c] || 'spend'; // what each category means to the dashboard: spending, income, or left out (transfers between your accounts)
const budgetOf = c => { const v = +D.settings?.budgets?.[c]; return v > 0 ? v : 0; }; // a category's optional monthly budget (0 = none)
const catNames = () => { const s = new Set(D.lists?.categories || []); for (const t of D.transactions) if (t.cat) s.add(t.cat); return [...s]; };
const mineOf = (t, full) => { // what a charge cost you: the whole amount, less what someone else owes of it (unless you're looking at full amounts). A refund is negative.
  const amt = t.amt || 0, owes = full || amt >= 0 ? 0 : (t.parts || []).length ? t.parts.reduce((s, p) => s + ((p.amt || 0) < 0 ? p.split?.owes || 0 : 0), 0) : (t.split?.owes || 0);
  return -amt - Math.min(owes, Math.max(0, -amt));
};
function flows(month, upTo, full) { // spent / income / spent-by-category for one month. Spending is your share unless `full`; payments someone made to pay you back are never income
  const out = { spent: 0, income: 0, cats: {} };
  for (const t of D.transactions) {
    if (!t.date.startsWith(month) || (upTo && t.date.slice(8) > upTo) || skipFut(t)) continue;
    if ((t.parts || []).some(p => p.covers) || t.pair != null || acctOff(t)) continue; // a payback for something you fronted · one side of a transfer between your accounts · or from an account you left out of the totals
    const k = catKind(t.cat), amt = t.amt || 0; if (k === 'skip') continue;
    if (k === 'income') { out.income += amt; continue; }
    const mine = mineOf(t, full), c = t.cat || '';
    out.spent += mine; out.cats[c] = (out.cats[c] || 0) + mine;
  }
  out.spent = round2(out.spent); out.income = round2(out.income); for (const c in out.cats) out.cats[c] = round2(out.cats[c]);
  return out;
}
async function startFromItem(rid) { // a new transaction for a recurring item, filled in from its latest charge (dated today; change anything)
  const r = D.recurring.find(x => x.id === rid); if (!r) return; if (viewOnly) return setStatus('Read-only here — open the file in Chrome or Edge on a computer to change it.', true);
  const i = derive(r, chargesByItem(), 'cost'), last = D.transactions.filter(t => t.rec === r.name || (t.parts || []).some(p => p.rec === r.name)).sort((a, b) => (a.date < b.date ? 1 : -1))[0], amt = i.last ? i.last.cost : i.monthly;
  closeCard(); Object.assign(F, FCLEAR); view = 'transactions'; let id;
  await commit(d => { id = d.transactions.reduce((m, t) => Math.max(m, t.id), 0) + 1; d.transactions.push({ id, date: today(), desc: last?.desc || r.name, cat: last?.cat || '', amt: amt == null ? null : round2(r.income ? amt : -amt), from: last?.from || '', to: last?.to || '', notes: '', work: '', rec: r.name }); });
  cardNew = id; openCard(id); setStatus(`Started “${r.name}” — fill in what is different, or delete it`);
}
const CHART_COLS = ['#ffb300', '#4f9fd8', '#a37fd6', '#4caf7a', '#e5736b', '#2bb3b3'];
const niceTop = mx => { const m = Math.max(1, mx), p = 10 ** Math.floor(Math.log10(m)), n = m / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; };
function monthBars(ms, full) { // income and spending, side by side, for each of these months
  const data = ms.map(m => { const f = flows(m, '', full); return { m, inc: Math.max(0, f.income), sp: Math.max(0, f.spent) }; });
  if (!data.some(d => d.inc || d.sp)) return '<p class="muted">Nothing to chart yet.</p>';
  const W = 560, H = 220, L = 54, R = 8, T = 10, B = 26, top = niceTop(Math.max(...data.map(d => Math.max(d.inc, d.sp)))), Y = v => T + (H - T - B) * (1 - v / top), step = (W - L - R) / data.length, bw = Math.min(26, step * .32), k = v => '$' + Math.round(v).toLocaleString('en-US');
  const grid = [0, 1, 2, 3, 4].map(i => { const v = top * i / 4; return `<line class="g" x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text x="${L - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${k(v)}</text>`; }).join('');
  const bars = data.map((d, i) => { const cx = L + step * (i + .5), bar = (cls, x, v, nm) => `<rect class="${cls}" x="${x.toFixed(1)}" y="${Y(v).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, H - B - Y(v)).toFixed(1)}" rx="2"><title>${monthName(d.m)} · ${nm} ${money(round2(v))}</title></rect>`;
    return bar('bi', cx - bw - 1, d.inc, 'income') + bar('bs', cx + 1, d.sp, 'spent') + `<text x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle"${i === data.length - 1 ? ' class="cur"' : ''}>${esc(monthLabel(d.m))}</text>`; }).join('');
  return `<div class="dch"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Income and spending by month">${grid}${bars}</svg><div class="lcleg"><span><i style="background:var(--ok)"></i>Income</span><span><i style="background:var(--acc)"></i>Spent</span></div></div>`;
}
function donutHtml(cats) { // where the month's spending went: the biggest categories as a ring, the rest as Other
  const pos = cats.filter(([, v]) => v > 0.004), total = pos.reduce((a, [, v]) => a + v, 0); if (!pos.length) return '<p class="muted">Nothing spent in this month.</p>';
  const top = pos.slice(0, 6), rest = total - top.reduce((a, [, v]) => a + v, 0), sl = top.map(([c, v], i) => ({ c, v, col: /^#[0-9a-f]{6}$/i.test(catStyle(c)?.color || '') ? catStyle(c).color : CHART_COLS[i] })); if (rest > 0.004) sl.push({ c: 'Other', v: rest, col: '#8a8575', other: true });
  let acc = 0; const arcs = sl.map(x => { const p = x.v / total * 100, a = `<circle r="15.9155" cx="21" cy="21" fill="none" stroke="${x.col}" stroke-width="6" stroke-dasharray="${p.toFixed(2)} ${(100 - p).toFixed(2)}" stroke-dashoffset="${(25 - acc).toFixed(2)}"><title>${esc(x.c || 'Uncategorized')}: ${money(round2(x.v))} (${Math.round(p)}%)</title></circle>`; acc += p; return a; }).join('');
  const row = x => { const inner = `<i style="background:${x.col}"></i><span class="t">${esc(x.c || 'Uncategorized')}</span><b>${Math.round(x.v / total * 100)}%</b>`; return x.other ? `<div class="dl">${inner}</div>` : `<button class="dl" data-cat="${esc(x.c)}" title="See these transactions">${inner}</button>`; };
  return `<div class="donut dch"><svg viewBox="0 0 42 42" role="img" aria-label="Spending by category"><circle r="15.9155" cx="21" cy="21" fill="none" stroke="var(--hl)" stroke-width="6"/>${arcs}</svg><div class="dleg">${sl.map(row).join('')}</div></div>`;
}
function vDashboard() {
  const T = today(), thisMonth = T.slice(0, 7), M = dashMonth || thisMonth, full = viewField() === 'cost';
  const months = [...new Set([thisMonth, M, ...D.transactions.map(t => t.date.slice(0, 7))])].sort().reverse(), at = months.indexOf(M);
  const prev = toISO(new Date(+M.slice(0, 4), +M.slice(5, 7) - 2, 1)).slice(0, 7), upTo = M === thisMonth ? T.slice(8) : '';
  const cur = flows(M, '', full), was = flows(prev, upTo, full), net = round2(cur.income - cur.spent), diff = round2(cur.spent - was.spent);
  const incB = incomeFor(M), netBase = incB.amt != null && incomeBasis() !== 'this' ? incB.amt : cur.income, netV = round2(netBase - cur.spent), pctSp = incB.amt ? Math.round(cur.spent / incB.amt * 100) : null;
  const first = D.transactions.reduce((m, t) => (t.date < m ? t.date : m), '9999'), hasPrev = first <= prev + '-07'; // only compare with a month your data covers from near its start
  // recurring items that haven't been charged in this month yet
  const ch = chargesByItem(), dueAll = dueIn(M, ch), due = dueAll.filter(x => !x.r.income), dueInc = dueAll.filter(x => x.r.income), hasInc = D.recurring.some(r => r.active && r.income); // recurring items not charged yet in this month (income apart from bills)
  const late = x => M < thisMonth || (M === thisMonth && x.date < T), coming = due.filter(x => !late(x)), toCome = sumOf(coming.map(x => x.amt)), incComing = dueInc.filter(x => !late(x)), incToCome = sumOf(incComing.map(x => x.amt));
  const dueRow = x => `<div class="drow lnk${late(x) ? ' late' : ''}" data-start="${x.r.id}" title="Start a transaction for this"><span class="t">${fmt(x.date)}</span><span class="t">${esc(x.r.name)}${safeUrl(x.r.url) ? ` <a class="go sm" href="${esc(safeUrl(x.r.url))}" target="_blank" rel="noopener noreferrer" title="Open ${esc(x.r.url)}">↗</a>` : ''}${late(x) ? ` <span class="muted">${M < thisMonth ? 'no charge found' : 'not seen yet'}</span>` : ''}</span><span class="num">${x.amt == null ? '' : money(x.amt)}</span></div>`;
  const cats = Object.entries(cur.cats).sort((a, b) => b[1] - a[1]), top = Math.max(0, ...cats.map(c => c[1]));
  const owed = owedItems(), owedTotal = sumOf(owed.map(i => i.out)), byWho = {}; for (const i of owed) if (i.out > 0.004) byWho[i.who] = round2((byWho[i.who] || 0) + i.out);
  const askedIt = owed.filter(i => i.out > 0.004 && i.requested), askedN = askedIt.length, askedBy = {}; for (const i of askedIt) askedBy[i.who] = round2((askedBy[i.who] || 0) + i.out);
  const oldestReq = askedIt.map(i => i.requested).sort()[0], waited = oldestReq ? dayDiff(oldestReq, today()) : 0;
  const xN = transferPairs().length, unN = D.transactions.filter(uncat).length, dupN = dupGroups().size, review = D.transactions.filter(t => t.date.startsWith(M) && needsReview(t)).length, setUp = !D.settings?.catKinds;
  const kindSel = c => `<select data-ck="${esc(c)}">${KINDS.map(([v, l]) => `<option value="${v}"${catKind(c) === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;

  const budRows = catNames().filter(budgetOf).map(cn => ({ c: cn, b: budgetOf(cn), v: Math.max(0, cur.cats[cn] || 0) })), budOver = budRows.filter(r => r.v > r.b + 0.004).length, bSp = round2(sumOf(budRows.map(r => r.v))), bTot = round2(sumOf(budRows.map(r => r.b)));
  const chartMs = [5, 4, 3, 2, 1, 0].map(n => monthAdd(M, -n)).filter(m => m >= first.slice(0, 7));

  $('#view').innerHTML = `<div id="dash">
  <div class="bar"><button class="btn ghost sm" id="dprev" title="Earlier month"${at >= months.length - 1 ? ' disabled' : ''}>‹</button>
    <select id="dmonth">${months.map(m => `<option value="${m}"${m === M ? ' selected' : ''}>${monthName(m)}</option>`).join('')}</select>
    <button class="btn ghost sm" id="dnext" title="Later month"${at <= 0 ? ' disabled' : ''}>›</button>
    ${rviewSel()} ${incomeSelHtml()} ${futHtml()} <button class="btn ghost sm" id="dcats">${showCats ? 'Hide categories' : 'Categories'}</button></div>
  ${setUp && !showCats ? `<div class="panel hint"><div class="grow"><span>Say which categories are <b>income</b> and which are <b>transfers between your accounts</b> (to leave out), or those will be counted as spending.</span> <button class="btn sm" id="dsetup">Set up</button></div></div>` : ''}
  ${showCats ? `<div class="panel pop" id="cpanel"><button class="x popx" data-act="popclose" title="Close (Esc)">✕</button><b>What each category means</b><p class="muted small">Spending is what you spent, income is money in, and “Ignore” leaves it out entirely (moving money between your own accounts, paying a card, and so on). Payments from people paying you back are never counted as income.</p>${catNames().map(c => `<div class="rrow"><span class="t">${esc(c)}</span>${kindSel(c)}</div>`).join('')}</div>` : ''}
  <div class="cards kpi">
    <div class="inc"><span class="k">Spent of income${incB.amt ? ' · ' + esc(incB.label) : ''}${full ? ' · full amount' : ''}</span>${pctSp != null ? `<b${pctSp > 100 ? ' class="neg"' : ''}>${pctSp}%</b><i class="meter"><u style="width:${Math.max(0, Math.min(100, pctSp))}%"></u></i><span class="d">${money(cur.spent)} of ${money(incB.amt)}</span>` : `<b>${money(cur.spent)}</b><span class="d">${incB.unset ? 'Mark your income categories to compare' : incB.label === 'expected amount' ? 'Enter your monthly income to compare' : incB.label === 'recurring' ? 'Add recurring income on the Recurring page' : 'No income for that choice. Try another below.'}</span>`}${hasPrev && (cur.spent || was.spent) ? `<span class="d ${diff > 0 ? 'bad' : diff < 0 ? 'good' : ''}">${diff === 0 ? 'Same as' : `${money(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than`} ${monthName(prev).split(' ')[0]}${upTo ? ' so far' : ''}</span>` : ''}</div>
    <div><span class="k">Income</span>${setUp && !cur.income ? '<b>—</b><span class="d">Mark your income categories to see it</span>' : `<b>${money(cur.income)}</b><span class="d">${incToCome > 0.004 ? `+ ${money(incToCome)} still to come` : 'received'}</span>${incToCome > 0.004 ? `<span class="d">${money(round2(cur.income + incToCome))} expected in all · ${incComing.length} payment${incComing.length === 1 ? '' : 's'}</span>` : ''}`}</div>
    <div><span class="k">Net</span><b class="${netV < 0 ? 'neg' : ''}">${money(netV)}</b><span class="d">${netBase !== cur.income ? esc(incB.label) + ' income' : 'Money in'} minus spent</span></div>
    <div title="Recurring bills that have no charge yet this month and are due after today. The ones already past due are listed below as “not seen yet” and are not in this total."><span class="k">Bills still due</span><b>${money(toCome)}</b><span class="d">${coming.length} recurring charge${coming.length === 1 ? '' : 's'} not charged yet${M === thisMonth ? ', due later this month' : M > thisMonth ? ' in ' + monthName(M).split(' ')[0] : ''}</span>${due.length - coming.length ? `<span class="d">${due.length - coming.length} more past due, not counted</span>` : ''}</div>
    ${incomeCardHtml(M, true)}</div>
  <div class="dgrid dcharts">
    <section class="dsec"><h2>Income and spending</h2>${monthBars(chartMs, full)}</section>
    <section class="dsec"><h2>Where it went · ${monthName(M)}</h2>${donutHtml(cats)}</section></div>
  <div class="dgrid">
    <section class="dsec"><h2>Recurring not yet charged</h2>
      ${due.length ? due.map(dueRow).join('') : '<p class="muted">Every recurring item with a due day has been charged this month.</p>'}</section>
    ${hasInc ? `<section class="dsec"><h2>Income still to come</h2>${dueInc.length ? dueInc.map(dueRow).join('') : '<p class="muted">Nothing else expected this month.</p>'}</section>` : ''}
    ${budRows.length ? `<section class="dsec"><h2>Budgets${budOver ? ` · <span class="neg">${budOver} over</span>` : ''}</h2>${budRows.map(r => `<button class="brow bud${r.v > r.b + 0.004 ? ' over' : ''}" data-cat="${esc(r.c)}" title="See these transactions"><span class="t">${catTag(r.c)}</span><span class="track"><i style="width:${Math.min(100, Math.round(r.v / r.b * 100))}%"></i></span><span class="num">${money(r.v)} of ${money(r.b)}</span></button>`).join('')}<p class="muted small">${money(bSp)} of ${money(bTot)} budgeted · ${bSp <= bTot ? money(round2(bTot - bSp)) + ' left' : money(round2(bSp - bTot)) + ' over'}</p></section>` : ''}
    <section class="dsec"><h2>Spending by category</h2>
      ${cats.length ? cats.map(([c, v]) => `<button class="brow" data-cat="${esc(c)}" title="See these transactions"><span class="t">${c ? catTag(c) : 'Uncategorized'}</span><span class="track"><i style="width:${top > 0 && v > 0 ? Math.max(2, Math.round(v / top * 100)) : 0}%"></i></span><span class="num">${money(v)}</span></button>`).join('') : '<p class="muted">Nothing spent in this month.</p>'}${budRows.length || !cats.length ? '' : '<p class="muted small">Optional: give a category a monthly budget in Settings › Categories.</p>'}</section></div>
  <div class="dgrid">
    <section class="dsec${askedN ? ' asked' : ''}"><h2>Owed to me</h2>
      ${owedTotal > 0.004 ? `${Object.entries(byWho).map(([w, v]) => `<div class="drow lnk" data-owed="${w}" title="See what ${esc(whoName(D, +w))} owes, item by item"><span class="t">${esc(whoName(D, +w))}</span><span></span><span class="num">${money(v)}</span></div>`).join('')}<div class="drow totrow"><span class="t">Total owed to you</span><span></span><span class="num">${money(owedTotal)}</span></div>${askedN ? `<div class="drow reqrow" title="${esc('Asked for and not paid yet' + (waited > 0 ? ` — the oldest request is ${waited} day${waited === 1 ? '' : 's'} old` : ''))}"><span class="t">of which requested, unpaid</span><span></span><span class="num">${money(sumOf(askedIt.map(i => i.out)))}</span></div>` : ''}` : '<p class="muted">Nobody owes you anything right now.</p>'}
      <button class="btn ghost sm" data-go="owed">Open ›</button></section>
    ${xN ? `<section class="dsec"><h2>Possible transfers</h2><p><b>${xN}</b> pair${xN === 1 ? '' : 's'} of transactions look like money moved between your accounts, so they may be counted as both spending and income.</p><button class="btn ghost sm" data-go="xfer">Match them ›</button></section>` : ''}
    ${unN ? `<section class="dsec"><h2>No category yet</h2><p><b>${unN}</b> transaction${unN === 1 ? '' : 's'} ${unN === 1 ? 'has' : 'have'} no category.</p><button class="btn ghost sm" data-go="inbox">Sort them ›</button></section>` : ''}
    ${dupN ? `<section class="dsec"><h2>Possible duplicates</h2><p><b>${dupN}</b> transaction${dupN === 1 ? '' : 's'} look like another with the same amount and description, on the same day or up to 2 days apart.</p><button class="btn sm" data-go="dupreview">Review them ›</button> <button class="btn ghost sm" data-go="dups">Show in list</button></section>` : ''}
    ${review ? `<section class="dsec"><h2>Needs a look</h2><p><b>${review}</b> transaction${review === 1 ? '' : 's'} in ${monthName(M)} ${review === 1 ? 'needs' : 'need'} review <span class="muted small" title="${esc(REVIEW_WHY)}">(an Unknown category, or a Subscription / Bills charge with no recurring item)</span></p><button class="btn ghost sm" data-go="review">Review them ›</button></section>` : ''}</div></div>`;

  const go = m => { dashMonth = m === thisMonth ? '' : m; render(); };
  $('#dmonth').addEventListener('change', e => go(e.target.value));
  $('#dprev').addEventListener('click', () => go(months[at + 1]));
  $('#dnext').addEventListener('click', () => go(months[at - 1]));
  $('#rview').addEventListener('change', e => setSetting('recView', e.target.value));
  wireIncomeSel();
  $('#dcats').addEventListener('click', () => { showCats = !showCats; render(); });
  $('#dsetup')?.addEventListener('click', () => { showCats = true; render(); });
  $('#dash').addEventListener('change', e => { const s = e.target.closest('[data-ck]'); if (!s) return; const m = {}; for (const c of catNames()) m[c] = catKind(c); m[s.dataset.ck] = s.value; setSetting('catKinds', m); });
  $('#dash').addEventListener('click', e => {
    const st = e.target.closest('[data-start]'); if (st && !e.target.closest('a')) return startFromItem(+st.dataset.start);
    const ow = e.target.closest('[data-owed]'); if (ow) { closeCard(); owedPop = +ow.dataset.owed; view = 'owed'; render(); scrollTo(0, 0); return; }
    const b = e.target.closest('[data-cat]'), g = e.target.closest('[data-go]');
    if (b) { Object.assign(F, FCLEAR, { month: M, cat: b.dataset.cat }); view = 'transactions'; render(); scrollTo(0, 0); }
    else if (g) { if (g.dataset.go === 'inbox') return openInbox(); if (g.dataset.go === 'xfer') return openXfer(); if (g.dataset.go === 'dupreview') return openDupes(); if (g.dataset.go === 'dups') { Object.assign(F, FCLEAR, { dups: true }); view = 'transactions'; } else if (g.dataset.go === 'review') { Object.assign(F, FCLEAR, { month: M, review: true }); view = 'transactions'; } else view = g.dataset.go; render(); scrollTo(0, 0); }
  });
}

/* ───────── printing: a clean paper / PDF version of whatever page is showing (the ⎙ button, Ctrl+P, or Ctrl+K) ───────── */
let printLimit = null, printTitle = null;
function printHead() { const el = $('#printhead'); if (!el || !D) return; const nm = $('#nav .on')?.textContent || 'Budget'; el.textContent = `Budget · ${nm}${view === 'dashboard' ? ' · ' + monthName(dashMonth || today().slice(0, 7)) : ''} · printed ${fmt(today())}`; }
function beforePrint() {
  if (!D) return; printHead(); if (printTitle == null) { printTitle = document.title; document.title = ($('#printhead')?.textContent || 'Budget').replace(/ · printed.*/, '').replace(/ · /g, ' – '); }
  document.body.classList.toggle('pw', ['transactions', 'recurring', 'trends', 'owed'].includes(view));
  if (view === 'transactions' && printLimit == null && F.limit < 1e9) { printLimit = F.limit; F.limit = 1e9; if ($('#tb')) body(); } // every row, not just the first screenful
}
function afterPrint() {
  if (printTitle != null) { document.title = printTitle; printTitle = null; }
  document.body.classList.remove('pw'); if (printLimit != null) { F.limit = printLimit; printLimit = null; if ($('#tb')) body(); }
}
addEventListener('beforeprint', beforePrint); addEventListener('afterprint', afterPrint);
matchMedia('print').addEventListener?.('change', e => (e.matches ? beforePrint() : afterPrint()));
$('#printbtn').addEventListener('click', () => print());

boot();
})();
