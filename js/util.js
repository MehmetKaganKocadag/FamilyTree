import { t, locale } from './i18n.js';

export const $ = (sel, root = document) => root.querySelector(sel);

/** Small DOM builder: h('div', { class: 'x', onclick }, child, 'text', [more]) */
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

export const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Pulls a 4-digit year out of "1952", "1952-06-14", "14.06.1952", "c. 1890" ... */
export function yearOf(s) {
  const m = /(\d{4})/.exec(s || '');
  return m ? Number(m[1]) : null;
}

export function formatDate(s) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(s || '')) {
    const d = new Date(`${s}T00:00:00`);
    if (!Number.isNaN(d.getTime())) return d.toLocaleDateString(locale(), { year: 'numeric', month: 'long', day: 'numeric' });
  }
  return s || '';
}

export function lifespan(p) {
  const b = yearOf(p.birthDate);
  const d = yearOf(p.deathDate);
  if (b && d) return `${b} – ${d}`;
  if (b) return p.deceased ? `${b} – ?` : t('life.born', { y: b });
  if (d) return t('life.died', { y: d });
  return p.deceased ? t('deceased') : '';
}

export const fullName = (p) => [p?.firstName, p?.lastName].filter(Boolean).join(' ') || t('unnamed');

export function initials(p) {
  const s = [p.firstName, p.lastName].filter(Boolean).map((w) => w.trim()[0]).join('');
  return (s || '?').toUpperCase();
}

export function colorFor(id) {
  let hash = 0;
  for (const ch of String(id)) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return `hsl(${Math.abs(hash) % 360} 30% 52%)`;
}

/** Case/diacritic-insensitive search key (handles Turkish ı/İ too). */
export const normalize = (s) =>
  (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ı/g, 'i');

export function avatar(p, cls = 'avatar') {
  if (p.photo) return h('div', { class: cls }, h('img', { src: p.photo, alt: '', draggable: 'false' }));
  return h('div', { class: `${cls} initials`, style: { background: colorFor(p.id) } }, initials(p));
}

/** Shrinks an uploaded photo so the database (and JSON exports) stay small. */
export function resizeImage(file, max = 400) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(t('image.bad')));
    };
    img.src = url;
  });
}

export function joinList(items) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${t('and')} ${items[items.length - 1]}`;
}

let toastTimer;
export function toast(msg) {
  let el = $('#toast');
  if (!el) {
    el = h('div', { id: 'toast', class: 'toast', role: 'status' });
    document.body.append(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}
