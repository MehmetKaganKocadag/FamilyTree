import { h, $, fullName, lifespan, avatar, yearOf, formatDate, joinList } from './util.js';
import { UNION_STATUSES } from './model.js';
import { t } from './i18n.js';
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
    ageText = t(p.deceased ? 'age.died' : 'age.years', { age });
  }

  // Relationship to whoever the tree is centred on
  let relText;
  if (id === app.focusId) relText = h('div', { class: 'rel focus-rel' }, t('rel.focus'));
  else if (focus) {
    const rels = fam.relationship(app.focusId, id);
    relText = h('div', { class: 'rel' },
      rels.length
        ? [h('strong', {}, p.firstName || fullName(p)), t('rel.is', { a: focus.firstName || fullName(focus) }), h('strong', {}, joinList(rels))]
        : t('rel.none', { name: fullName(focus) }));
  }

  const chip = (pid, { sub, extra, onRemove } = {}) => {
    const q = fam.get(pid);
    return h('li', { class: 'chip-row' },
      h('button', { class: 'chip', onclick: () => app.select(pid, { reveal: true }) },
        avatar(q, 'mini'),
        h('span', { class: 'chip-text' }, h('span', { class: 'chip-name' }, fullName(q)), sub && h('span', { class: 'chip-sub' }, sub))),
      extra,
      onRemove && h('button', { class: 'icon-btn', title: t('remove.rel'), 'aria-label': t('remove.rel'), onclick: onRemove }, '✕'));
  };

  const unlink = async (msg, fn) => {
    if (!(await confirmDialog(msg, { okText: t('remove') }))) return;
    fn();
    await app.commit();
  };

  const section = (title, items) => items.length ? h('section', { class: 'fam-section' }, h('h4', {}, title), h('ul', { class: 'chips' }, items)) : null;

  const fact = (label, value) => value ? h('div', { class: 'fact' }, h('dt', {}, label), h('dd', {}, value)) : null;

  const addBtn = (label, relation, disabledReason) =>
    h('button', {
      class: 'btn small',
      disabled: !!disabledReason,
      title: disabledReason || t(`addNew.${relation}`),
      onclick: () => openPersonDialog(app, { relation, anchorId: id }),
    }, `+ ${label}`);

  panel.replaceChildren(
    h('div', { class: 'panel-head' },
      h('button', { class: 'icon-btn close', 'aria-label': t('close.details'), title: t('close'), onclick: () => hidePanel(app) }, '✕')),
    h('div', { class: 'hero' },
      avatar(p, 'avatar big'),
      h('h2', {}, fullName(p)),
      h('div', { class: 'sub' }, [lifespan(p), ageText].filter(Boolean).join(' · ')),
      p.occupation && h('div', { class: 'sub' }, p.occupation),
      relText,
      h('div', { class: 'hero-actions' },
        h('button', { class: 'btn', disabled: id === app.focusId, onclick: () => app.setFocus(id) }, t('center.here')),
        h('button', { class: 'btn primary', onclick: () => openPersonDialog(app, { personId: id }) }, t('edit')))),

    h('section', { class: 'about' },
      h('dl', {},
        fact(t('fact.born'), [formatDate(p.birthDate), p.birthPlace].filter(Boolean).join(', ')),
        fact(t('fact.died'), p.deceased ? formatDate(p.deathDate) || t('date.unknown') : ''),
        fact(t('fact.gender'), p.gender ? t(`gender.${p.gender}`) : '')),
      p.hobbies.length ? h('div', { class: 'hobbies' }, h('h4', {}, t('hobbies')), h('div', { class: 'tags' }, p.hobbies.map((t) => h('span', { class: 'tag' }, t)))) : null,
      p.bio ? h('div', { class: 'bio' }, h('h4', {}, t('story')), h('p', {}, p.bio)) : null),

    h('section', { class: 'family' },
      section(t('sec.parents'), parents.map((pid) => chip(pid, {
        sub: lifespan(fam.get(pid)),
        onRemove: () => unlink(t('confirm.removeParent', { parent: fullName(fam.get(pid)), child: fullName(p) }), () => fam.removeParent(id, pid)),
      }))),
      section(t('sec.partners'), [
        ...partners.map(({ union, partnerId }) => chip(partnerId, {
          sub: lifespan(fam.get(partnerId)),
          extra: h('select', {
            class: 'status-select',
            'aria-label': t('status.label'),
            onchange: async (e) => { fam.updateUnion(union.id, { status: e.target.value }); await app.commit(); },
          }, Object.keys(UNION_STATUSES).map((v) => h('option', { value: v, selected: v === union.status }, t(`status.${v}`)))),
          onRemove: () => unlink(t('confirm.removeUnion', { a: fullName(p), b: fullName(fam.get(partnerId)) }), () => fam.removeUnion(union.id)),
        })),
        ...[...coParents].map((pid) => chip(pid, { sub: t('coparent') })),
      ]),
      section(t('sec.siblings'), sibs.map((s) => chip(s.id, { sub: [s.half ? t('halfSibling') : '', lifespan(fam.get(s.id))].filter(Boolean).join(' · ') }))),
      section(t('sec.children'), kids.map((k) => chip(k, {
        sub: lifespan(fam.get(k)),
        onRemove: () => unlink(t('confirm.removeChild', { child: fullName(fam.get(k)), parent: fullName(p) }), () => fam.removeParent(k, id)),
      }))),
      !parents.length && !partners.length && !kids.length && !sibs.length ? h('p', { class: 'muted' }, t('noFamily')) : null),

    statsSection(app, id, chip),

    h('section', { class: 'add-rel' },
      h('h4', {}, t('addFamily')),
      h('div', { class: 'btn-row' },
        addBtn(t('rel.parent'), 'parent', parents.length >= 2 ? t('hasTwoParents') : null),
        addBtn(t('rel.partner'), 'partner'),
        addBtn(t('rel.child'), 'child'),
        addBtn(t('rel.sibling'), 'sibling', parents.length ? null : t('needParent'))),
      h('button', { class: 'btn link-btn', onclick: () => openLinkDialog(app, id) }, t('connectExisting'))),

    h('section', { class: 'danger-zone' },
      h('button', {
        class: 'btn danger-text',
        onclick: async () => {
          if (!(await confirmDialog(t('confirm.delete', { name: fullName(p) })))) return;
          const next = parents[0] || partners[0]?.partnerId || kids[0] || sibs[0]?.id;
          fam.deletePerson(id);
          if (app.focusId === id) app.focusId = next || null;
          app.selectedId = null;
          await app.commit();
          hidePanel(app);
        },
      }, t('deletePerson'))),
  );

  if (panel.dataset.id !== id) panel.scrollTop = 0;
  panel.dataset.id = id;
  panel.classList.add('open');
  document.body.classList.add('panel-open');
}

/** Counts of close relatives; each tile opens the list of those people. */
function statsSection(app, id, chip) {
  const { fam } = app;
  const sibs = fam.siblingsOf(id);
  const half = sibs.filter((s) => s.half).length;
  const groups = [
    { key: 'siblings', ids: sibs.map((s) => s.id), note: half ? t('stat.half', { n: half }) : '' },
    { key: 'cousins1', ids: fam.cousinsOf(id, 1) },
    { key: 'cousins2', ids: fam.cousinsOf(id, 2) },
  ];
  const list = h('ul', { class: 'chips stat-list' });
  let open = null;
  const tiles = groups.map((g) => {
    const tile = h('button', {
      class: 'stat',
      type: 'button',
      disabled: !g.ids.length,
      'aria-expanded': 'false',
      onclick: () => {
        open = open === g.key ? null : g.key;
        for (const el of tiles) el.setAttribute('aria-expanded', String(el === tile && open === g.key));
        list.replaceChildren(...(open ? g.ids.map((pid) => chip(pid, { sub: lifespan(fam.get(pid)) })) : []));
      },
    },
    h('span', { class: 'stat-num' }, g.ids.length),
    h('span', { class: 'stat-label' }, t(`stat.${g.key}`)),
    g.note && h('span', { class: 'stat-note' }, g.note));
    return tile;
  });
  return h('section', { class: 'stats' },
    h('h4', {}, t('stats')),
    h('div', { class: 'stat-grid' }, tiles),
    list,
    h('p', { class: 'stat-hint muted' }, t('stat.hint')));
}
