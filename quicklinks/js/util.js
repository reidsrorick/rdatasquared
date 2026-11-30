(function () {
'use strict';
/* Small, dependency-free helpers shared across the app. */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Tiny hyperscript: el('div', {class:'x', onclick}, child, 'text') */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') node.className = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k === 'style' && typeof v === 'object') {
      for (const [p, val] of Object.entries(v)) (p.startsWith('--') ? node.style.setProperty(p, val) : (node.style[p] = val));
    }
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (k in node && k !== 'list') node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    node.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return node;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/** <svg><use href="#i-name"/></svg> from the sprite in index.html */
function icon(name, cls = '') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'ic ' + cls);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
}

function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID().slice(0, 13);
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function debounce(fn, ms = 120) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);

/**
 * Turn whatever the user typed into a safe, absolute URL (or '' if impossible).
 * Never allows javascript:, data:, file:, etc.
 */
function normalizeUrl(input) {
  let s = String(input ?? '').trim();
  if (!s || /\s/.test(s)) return '';
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) && !(/^[^/@]*:\d+(\/|$)/.test(s) && !/^tel:/i.test(s));
  let guessed = false;
  if (!hasScheme) {
    // No scheme (or "localhost:3000"-style) -> assume https
    const local = /^(localhost|127\.0\.0\.1)(:\d+)?([/?#]|$)/i.test(s.replace(/^\/\//, ''));
    s = s.startsWith('//') ? 'https:' + s : (local ? 'http://' : 'https://') + s;
    guessed = true;
  }
  try {
    const u = new URL(s);
    if (!SAFE_PROTOCOLS.has(u.protocol)) return '';
    // A bare word like "hello" is not a URL; intranet hosts are fine if the user typed the scheme.
    if (guessed && !u.hostname.includes('.') && u.hostname !== 'localhost' && !/^\[/.test(u.hostname)) return '';
    return s;
  } catch {
    return '';
  }
}

/** Key used to detect duplicate URLs. */
function urlKey(url) {
  try {
    const u = new URL(url);
    return (u.protocol + '//' + u.host.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '') + u.search).toLowerCase();
  } catch {
    return String(url).toLowerCase();
  }
}

function hostOf(url) {
  try {
    const u = new URL(url);
    if (u.protocol === 'mailto:' || u.protocol === 'tel:') return u.protocol.slice(0, -1);
    return u.host.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function titleFromUrl(url) {
  const h = hostOf(url);
  if (!h) return 'Untitled';
  const base = h.split('.').slice(-2, -1)[0] || h;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

/** Parse tags from "a, b  c" / array -> unique lowercase list. */
function parseTags(v) {
  const arr = Array.isArray(v) ? v : String(v ?? '').split(/[,;\n]+/);
  const out = [];
  for (let t of arr) {
    t = String(t).trim().replace(/^#/, '').toLowerCase().slice(0, 30);
    if (t && !out.includes(t)) out.push(t);
  }
  return out.slice(0, 20);
}

/** Accepts ms number, ISO string, Date -> ms (or 0). */
function toMs(v) {
  if (typeof v === 'number' && isFinite(v)) return v;
  if (typeof v === 'string' && v) {
    const t = Date.parse(v);
    return isNaN(t) ? 0 : t;
  }
  return 0;
}

function downloadFile(filename, text, type = 'application/json') {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function dateStamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function timeAgo(ms) {
  if (!ms) return 'never';
  const s = Math.max(1, Math.round((Date.now() - ms) / 1000));
  const units = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];
  for (const [name, secs] of units) {
    if (s >= secs) {
      const n = Math.floor(s / secs);
      return `${n} ${name}${n > 1 ? 's' : ''} ago`;
    }
  }
  return 'just now';
}

/** Stable pleasant colour from a string (for letter avatars). */
const AVATAR_HUES = [38, 18, 350, 320, 270, 225, 205, 170, 140, 90];
function hueFor(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return AVATAR_HUES[h % AVATAR_HUES.length];
}

window.QLH = window.QLH || {};
QLH.util = { $, $$, el, icon, uid, debounce, normalizeUrl, urlKey, hostOf, titleFromUrl, parseTags, toMs, downloadFile, dateStamp, timeAgo, hueFor };
})();
