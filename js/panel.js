import { h, $, fullName, lifespan, avatar, yearOf, formatDate, joinList } from './util.js';
import { UNION_STATUSES } from './model.js';
import { openPersonDialog, openLinkDialog, confirmDialog } from './dialogs.js';

export function hidePanel(app) {
  $('#panel').classList.remove('open');
  document.body.classList.remove('panel-open');
  app.selectedId = null;
  app.markSelection();
}

export function showPanel(app, id) {
  const { fam } = app;
  const p = fam.get(id);
  if (!p) return hidePanel(app);
  const panel = $('#panel');
  const focus = fam.get(app.focusId);

  const parents = fam.parentsOf(id);
  const partners = fam.partnersOf(id);
  const kids = fam.childrenOf(id);
  const sibs = fam.siblingsOf(id);
  const coParents = new Set(kids.flatMap((k) => fam.get(k).parentIds).filter((x) => x !== id && !partners.some((q) => q.partnerId === x)));

  // Age / lifespan line
  const by = yearOf(p.birthDate);
  const dy = yearOf(p.deathDate);
  let ageText = '';
  if (by && (dy || !p.deceased)) {
    const age = (dy ?? new Date().getFullYear()) - by;
    ageText = p.deceased ? `Died aged ${age}` : `${age} years old`;
  }

  // Relationship to whoever the tree is centred on
  let relText;
  if (id === app.focusId) relText = h('div', { class: 'rel focus-rel' }, 'The tree is centred on this person');
  else if (focus) {
    const rels = fam.relationship(app.focusId, id);
    relText = h('div', { class: 'rel' },
      rels.length
        ? [h('strong', {}, p.firstName || fullName(p)), ` is ${focus.firstName || fullName(focus)}'s `, h('strong', {}, joinList(rels))]
        : `No known relation to ${fullName(focus)}`);
  }

  const chip = (pid, { sub, extra, onRemove } = {}) => {
    const q = fam.get(pid);
    return h('li', { class: 'chip-row' },
      h('button', { class: 'chip', onclick: () => app.select(pid, { reveal: true }) },
        avatar(q, 'mini'),
        h('span', { class: 'chip-text' }, h('span', { class: 'chip-name' }, fullName(q)), sub && h('span', { class: 'chip-sub' }, sub))),
      extra,
      onRemove && h('button', { class: 'icon-btn', title: 'Remove this relationship', 'aria-label': 'Remove this relationship', onclick: onRemove }, '✕'));
  };

  const unlink = async (msg, fn) => {
    if (!(await confirmDialog(msg, { okText: 'Remove' }))) return;
    fn();
    await app.commit();
  };

  const section = (title, items) => items.length ? h('section', { class: 'fam-section' }, h('h4', {}, title), h('ul', { class: 'chips' }, items)) : null;

  const fact = (label, value) => value ? h('div', { class: 'fact' }, h('dt', {}, label), h('dd', {}, value)) : null;

  const addBtn = (label, relation, disabledReason) =>
    h('button', {
      class: 'btn small',
      disabled: !!disabledReason,
      title: disabledReason || `Add a new ${relation}`,
      onclick: () => openPersonDialog(app, { relation, anchorId: id }),
    }, `+ ${label}`);

  panel.replaceChildren(
    h('div', { class: 'panel-head' },
      h('button', { class: 'icon-btn close', 'aria-label': 'Close details', title: 'Close', onclick: () => hidePanel(app) }, '✕')),
    h('div', { class: 'hero' },
      avatar(p, 'avatar big'),
      h('h2', {}, fullName(p)),
      h('div', { class: 'sub' }, [lifespan(p), ageText].filter(Boolean).join(' · ')),
      p.occupation && h('div', { class: 'sub' }, p.occupation),
      relText,
      h('div', { class: 'hero-actions' },
        h('button', { class: 'btn', disabled: id === app.focusId, onclick: () => app.setFocus(id) }, 'Center tree here'),
        h('button', { class: 'btn primary', onclick: () => openPersonDialog(app, { personId: id }) }, 'Edit'))),

    h('section', { class: 'about' },
      h('dl', {},
        fact('Born', [formatDate(p.birthDate), p.birthPlace].filter(Boolean).join(', ')),
        fact('Died', p.deceased ? formatDate(p.deathDate) || 'Date unknown' : ''),
        fact('Gender', { female: 'Female', male: 'Male', other: 'Other' }[p.gender] || '')),
      p.hobbies.length ? h('div', { class: 'hobbies' }, h('h4', {}, 'Hobbies & interests'), h('div', { class: 'tags' }, p.hobbies.map((t) => h('span', { class: 'tag' }, t)))) : null,
      p.bio ? h('div', { class: 'bio' }, h('h4', {}, 'Story'), h('p', {}, p.bio)) : null),

    h('section', { class: 'family' },
      section('Parents', parents.map((pid) => chip(pid, {
        sub: lifespan(fam.get(pid)),
        onRemove: () => unlink(`Remove ${fullName(fam.get(pid))} as a parent of ${fullName(p)}? Both people stay in the tree.`, () => fam.removeParent(id, pid)),
      }))),
      section('Partners', [
        ...partners.map(({ union, partnerId }) => chip(partnerId, {
          sub: lifespan(fam.get(partnerId)),
          extra: h('select', {
            class: 'status-select',
            'aria-label': 'Relationship status',
            onchange: async (e) => { fam.updateUnion(union.id, { status: e.target.value }); await app.commit(); },
          }, Object.entries(UNION_STATUSES).map(([v, label]) => h('option', { value: v, selected: v === union.status }, label))),
          onRemove: () => unlink(`Remove the partnership between ${fullName(p)} and ${fullName(fam.get(partnerId))}? Their children stay linked to both.`, () => fam.removeUnion(union.id)),
        })),
        ...[...coParents].map((pid) => chip(pid, { sub: 'Co-parent' })),
      ]),
      section('Siblings', sibs.map((s) => chip(s.id, { sub: [s.half ? 'Half-sibling' : '', lifespan(fam.get(s.id))].filter(Boolean).join(' · ') }))),
      section('Children', kids.map((k) => chip(k, {
        sub: lifespan(fam.get(k)),
        onRemove: () => unlink(`Remove ${fullName(fam.get(k))} as a child of ${fullName(p)}? Both people stay in the tree.`, () => fam.removeParent(k, id)),
      }))),
      !parents.length && !partners.length && !kids.length && !sibs.length ? h('p', { class: 'muted' }, 'No family connections yet.') : null),

    h('section', { class: 'add-rel' },
      h('h4', {}, 'Add family'),
      h('div', { class: 'btn-row' },
        addBtn('Parent', 'parent', parents.length >= 2 ? 'Already has two parents' : null),
        addBtn('Partner', 'partner'),
        addBtn('Child', 'child'),
        addBtn('Sibling', 'sibling', parents.length ? null : 'Add a parent first — siblings are linked through shared parents')),
      h('button', { class: 'btn link-btn', onclick: () => openLinkDialog(app, id) }, 'Connect to someone already in the tree…')),

    h('section', { class: 'danger-zone' },
      h('button', {
        class: 'btn danger-text',
        onclick: async () => {
          if (!(await confirmDialog(`Delete ${fullName(p)}? Their photo, details and relationships will be removed. This can't be undone.`))) return;
          const next = parents[0] || partners[0]?.partnerId || kids[0] || sibs[0]?.id;
          fam.deletePerson(id);
          if (app.focusId === id) app.focusId = next || null;
          app.selectedId = null;
          await app.commit();
          hidePanel(app);
        },
      }, 'Delete person')),
  );

  if (panel.dataset.id !== id) panel.scrollTop = 0;
  panel.dataset.id = id;
  panel.classList.add('open');
  document.body.classList.add('panel-open');
}
