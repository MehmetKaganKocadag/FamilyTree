import * as db from './db.js';
import { Family } from './model.js';
import { layoutTree, CARD_W, CARD_H } from './layout.js';
import { createViewport, drawTree } from './render.js';
import { showPanel, hidePanel } from './panel.js';
import { openPersonDialog, confirmDialog } from './dialogs.js';
import { sampleData } from './sample.js';
import { $, h, fullName, lifespan, avatar, normalize, toast } from './util.js';

const PREFS_KEY = 'family-tree:prefs';
const PANEL_W = 400;

const app = {
  fam: null,
  focusId: null,
  selectedId: null,
  up: 3,
  down: 3,
  layout: null,
  viewport: null,

  async commit() {
    try {
      await this.fam.flush(db);
    } catch (e) {
      console.error(e);
      toast(`Could not save: ${e.message}`);
    }
    this.ensureFocus();
    this.render();
    if (this.selectedId && this.fam.has(this.selectedId)) showPanel(this, this.selectedId);
    else if (this.selectedId) hidePanel(this);
  },

  ensureFocus() {
    if (!this.fam.has(this.focusId)) this.focusId = this.fam.people.keys().next().value ?? null;
    savePrefs();
  },

  render() {
    const empty = this.fam.size === 0;
    $('#empty').hidden = !empty;
    $('#cards').replaceChildren();
    $('#links').replaceChildren();
    this.layout = null;
    if (empty) return;
    this.layout = layoutTree(this.fam, this.focusId, { up: this.up, down: this.down });
    drawTree(this.layout, {
      cards: $('#cards'),
      svg: $('#links'),
      fam: this.fam,
      focusId: this.focusId,
      selectedId: this.selectedId,
      onSelect: (id) => this.select(id),
      onFocus: (id) => this.setFocus(id),
    });
  },

  nodeFor(id) {
    return this.layout?.nodes.find((n) => n.personId === id && !n.dup) || this.layout?.nodes.find((n) => n.personId === id);
  },

  centerOnFocus(animate = true) {
    const n = this.layout?.focusNode;
    if (n) this.viewport.centerOn(n.x + CARD_W / 2, n.y + CARD_H / 2, animate);
  },

  /** Re-centre the tree on a person, animating from where their card was. */
  setFocus(id) {
    if (!this.fam.has(id)) return;
    const old = this.nodeFor(id);
    const screen = old && this.viewport.toScreen(old.x + CARD_W / 2, old.y + CARD_H / 2);
    this.focusId = id;
    savePrefs();
    this.render();
    const n = this.layout.focusNode;
    if (screen) this.viewport.placeAt(n.x + CARD_W / 2, n.y + CARD_H / 2, screen.x, screen.y);
    requestAnimationFrame(() => this.centerOnFocus(true));
    if (this.selectedId) showPanel(this, this.selectedId);
  },

  select(id, { reveal = false } = {}) {
    this.selectedId = id;
    if (reveal && !this.nodeFor(id)) this.setFocus(id);
    this.markSelection();
    showPanel(this, id);
  },

  markSelection() {
    for (const c of document.querySelectorAll('.card')) c.classList.toggle('selected', c.dataset.id === this.selectedId);
  },

  flash(id) {
    for (const c of document.querySelectorAll(`.card[data-id="${CSS.escape(id)}"]`)) {
      c.classList.remove('flash');
      void c.offsetWidth;
      c.classList.add('flash');
    }
    if (!this.nodeFor(id)) toast('Added — they are outside the current view. Use search to find them.');
  },
};

function savePrefs() {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ focusId: app.focusId, up: app.up, down: app.down }));
  } catch { /* storage unavailable: fine */ }
}

function loadPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY)) || {};
  } catch {
    return {};
  }
}

// ---------------- search ----------------
function setupSearch() {
  const input = $('#search');
  const results = $('#search-results');
  let matches = [];
  const close = () => { results.hidden = true; };
  const choose = (id) => {
    input.value = '';
    close();
    input.blur();
    app.setFocus(id);
    app.select(id);
  };
  const update = () => {
    const q = normalize(input.value.trim());
    if (!q) return close();
    matches = app.fam.sortByBirth([...app.fam.people.keys()].filter((id) => normalize(fullName(app.fam.get(id))).includes(q))).slice(0, 12);
    results.replaceChildren(...(matches.length
      ? matches.map((id) => {
          const p = app.fam.get(id);
          return h('button', { class: 'pick', type: 'button', onmousedown: (e) => e.preventDefault(), onclick: () => choose(id) },
            avatar(p, 'mini'), h('span', { class: 'chip-text' }, h('span', { class: 'chip-name' }, fullName(p)), h('span', { class: 'chip-sub' }, lifespan(p))));
        })
      : [h('div', { class: 'muted pad' }, 'No one found')]));
    results.hidden = false;
  };
  input.addEventListener('input', update);
  input.addEventListener('focus', update);
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && matches[0] && !results.hidden) choose(matches[0]);
    if (e.key === 'Escape') { input.value = ''; close(); input.blur(); }
  });
}

// ---------------- menu: import / export / sample ----------------
async function loadSample() {
  if (app.fam.size && !(await confirmDialog('Replace everyone in your tree with the sample family? Export a backup first if you want to keep your data.', { okText: 'Replace' }))) return;
  app.fam.replaceAll(sampleData());
  app.focusId = 'noah';
  app.selectedId = null;
  hidePanel(app);
  await app.commit();
  app.centerOnFocus(false);
}

function exportJson() {
  const blob = new Blob([JSON.stringify(app.fam.toJSON(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: `family-tree-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function importJson(file) {
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.people)) throw new Error('This file does not look like a family tree export.');
    if (app.fam.size && !(await confirmDialog(`Replace your current tree (${app.fam.size} people) with the ${data.people.length} people in this file?`, { okText: 'Replace' }))) return;
    app.fam.replaceAll(data);
    app.focusId = null;
    app.selectedId = null;
    hidePanel(app);
    await app.commit();
    app.centerOnFocus(false);
    toast(`Imported ${app.fam.size} people.`);
  } catch (e) {
    toast(`Import failed: ${e.message}`);
  }
}

function setupMenu() {
  const btn = $('#menu-btn');
  const menu = $('#menu');
  const toggle = (open) => { menu.hidden = !open; btn.setAttribute('aria-expanded', String(open)); };
  btn.addEventListener('click', (e) => { e.stopPropagation(); toggle(menu.hidden); });
  document.addEventListener('click', (e) => { if (!menu.contains(e.target)) toggle(false); });
  menu.addEventListener('click', async (e) => {
    const action = e.target.closest('button')?.dataset.action;
    if (!action) return;
    toggle(false);
    if (action === 'export') exportJson();
    if (action === 'import') $('#import-file').click();
    if (action === 'sample') loadSample();
    if (action === 'clear') {
      if (!(await confirmDialog(`Delete all ${app.fam.size} people from this browser? This can't be undone — export a backup first if unsure.`, { okText: 'Delete everything' }))) return;
      app.fam.replaceAll({});
      hidePanel(app);
      await app.commit();
    }
  });
  $('#import-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) importJson(file);
  });
}

// ---------------- boot ----------------
async function init() {
  const prefs = loadPrefs();
  app.up = prefs.up || 3;
  app.down = prefs.down || 3;
  app.focusId = prefs.focusId || null;

  let data = { people: [], unions: [] };
  try {
    data = await db.loadAll();
  } catch (e) {
    console.error(e);
    toast('Could not open the browser database — changes will not be saved.');
  }
  app.fam = new Family(data);
  app.ensureFocus();

  app.viewport = createViewport($('#viewport'), $('#stage'), {
    getInsetRight: () => (document.body.classList.contains('panel-open') && window.innerWidth > 760 ? PANEL_W : 0),
  });

  for (const [sel, key] of [['#up-gens', 'up'], ['#down-gens', 'down']]) {
    const s = $(sel);
    s.value = String(app[key]);
    s.addEventListener('change', () => {
      app[key] = Number(s.value);
      savePrefs();
      app.render();
      app.centerOnFocus(true);
    });
  }

  $('#add-btn').addEventListener('click', () => openPersonDialog(app));
  $('#empty-add').addEventListener('click', () => openPersonDialog(app));
  $('#empty-sample').addEventListener('click', loadSample);
  $('#fit-btn').addEventListener('click', () => app.layout && app.viewport.fit(app.layout.width, app.layout.height));
  $('#center-btn').addEventListener('click', () => app.centerOnFocus(true));
  $('#zoom-in').addEventListener('click', () => app.viewport.zoomBy(1.25));
  $('#zoom-out').addEventListener('click', () => app.viewport.zoomBy(0.8));
  $('#viewport').addEventListener('click', (e) => {
    if (!e.target.closest('.card, .zoom-controls') && app.selectedId) hidePanel(app);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.querySelector('dialog[open]') && app.selectedId) hidePanel(app);
  });

  setupSearch();
  setupMenu();
  app.render();
  app.centerOnFocus(false);
}

init();
