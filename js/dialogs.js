import { h, fullName, lifespan, avatar, normalize, resizeImage, joinList, toast } from './util.js';
import { UNION_STATUSES } from './model.js';
import { t } from './i18n.js';

const statusOptions = () => Object.keys(UNION_STATUSES).map((v) => h('option', { value: v }, t(`status.${v}`)));

function modal(title, body, footer, { wide = false } = {}) {
  const dlg = h('dialog', { class: `modal${wide ? ' wide' : ''}` },
    h('form', { method: 'dialog', class: 'modal-inner' },
      h('header', {}, h('h3', {}, title), h('button', { class: 'icon-btn', value: 'cancel', 'aria-label': t('close'), formnovalidate: true }, '✕')),
      h('div', { class: 'modal-body' }, body),
      h('footer', {}, footer)));
  // Cancel buttons are plain buttons so pressing Enter in a field submits the primary action.
  for (const b of dlg.querySelectorAll('button[value="cancel"]')) {
    b.type = 'button';
    b.addEventListener('click', () => dlg.close('cancel'));
  }
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}

export function confirmDialog(message, { okText = t('delete'), danger = true } = {}) {
  return new Promise((resolve) => {
    const dlg = modal(t('confirm.title'), h('p', {}, message), [
      h('button', { class: 'btn', value: 'cancel' }, t('cancel')),
      h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, value: 'ok' }, okText),
    ]);
    dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'));
  });
}

const field = (label, input, hint) => h('label', { class: 'field' }, h('span', { class: 'label' }, label), input, hint && h('span', { class: 'hint' }, hint));

/**
 * Add or edit a person.
 *   { personId }            -> edit
 *   { relation, anchorId }  -> create and connect as parent/partner/child/sibling of anchor
 *   {}                      -> create standalone person
 */
export function openPersonDialog(app, { personId, relation, anchorId } = {}) {
  const { fam } = app;
  const editing = personId ? fam.get(personId) : null;
  const anchor = anchorId ? fam.get(anchorId) : null;
  const src = editing || { firstName: '', lastName: relation === 'child' || relation === 'sibling' ? anchor?.lastName || '' : '', hobbies: [] };
  let photo = editing?.photo || '';

  const inp = (name, value, attrs = {}) => h('input', { name, value: value || '', autocomplete: 'off', ...attrs });
  const f = {
    firstName: inp('firstName', src.firstName, { required: true, autofocus: true }),
    lastName: inp('lastName', src.lastName),
    gender: h('select', { name: 'gender' }, ['', 'female', 'male', 'other'].map((v) => h('option', { value: v, selected: (src.gender || '') === v }, t(`gender.${v || 'none'}`)))),
    birthDate: inp('birthDate', src.birthDate, { placeholder: t('ph.born') }),
    birthPlace: inp('birthPlace', src.birthPlace, { placeholder: t('ph.place') }),
    deceased: h('input', { type: 'checkbox', name: 'deceased', checked: !!src.deceased }),
    deathDate: inp('deathDate', src.deathDate, { placeholder: t('ph.died') }),
    occupation: inp('occupation', src.occupation),
    hobbies: inp('hobbies', (src.hobbies || []).join(', '), { placeholder: t('ph.hobbies') }),
    bio: h('textarea', { name: 'bio', rows: '4', placeholder: t('ph.bio') }, src.bio || ''),
  };

  // Photo picker
  const preview = h('div', { class: 'photo-preview' });
  const drawPreview = () => preview.replaceChildren(avatar({ ...src, id: editing?.id || 'new', firstName: f.firstName.value, lastName: f.lastName.value, photo }, 'avatar big'));
  drawPreview();
  f.firstName.addEventListener('input', () => !photo && drawPreview());
  f.lastName.addEventListener('input', () => !photo && drawPreview());
  const fileInput = h('input', { type: 'file', accept: 'image/*', hidden: true });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    try {
      photo = await resizeImage(file);
      drawPreview();
      removeBtn.hidden = false;
    } catch (e) {
      toast(e.message);
    }
  });
  const removeBtn = h('button', { type: 'button', class: 'btn small', hidden: !photo, onclick: () => { photo = ''; drawPreview(); removeBtn.hidden = true; } }, t('remove'));

  // Relation-specific options
  let relFields = null;
  let otherParent;
  let partnerOfExisting;
  let status;
  if (relation === 'child') {
    const options = [...fam.partnersOf(anchorId).map((p) => p.partnerId)];
    otherParent = h('select', {}, h('option', { value: '' }, t('otherParent.unknown')), options.map((pid, i) => h('option', { value: pid, selected: i === 0 }, fullName(fam.get(pid)))));
    relFields = field(t('otherParent', { name: anchor.firstName || fullName(anchor) }), otherParent);
  } else if (relation === 'partner') {
    status = h('select', {}, statusOptions());
    relFields = field(t('relationship'), status);
  } else if (relation === 'parent' && anchor.parentIds.length === 1) {
    const existing = fam.get(anchor.parentIds[0]);
    partnerOfExisting = h('input', { type: 'checkbox', checked: true });
    relFields = h('label', { class: 'check' }, partnerOfExisting, t('partnerOf', { name: fullName(existing) }));
  }

  const syncDeath = () => { f.deathDate.disabled = !f.deceased.checked; };
  f.deceased.addEventListener('change', syncDeath);
  syncDeath();

  const error = h('p', { class: 'form-error', role: 'alert' });
  const title = editing ? t('title.edit', { name: fullName(editing) }) : relation ? t(`title.add.${relation}`, { name: fullName(anchor) }) : t('title.add');

  const dlg = modal(title, [
    h('div', { class: 'photo-row' }, preview, h('div', { class: 'photo-actions' },
      h('button', { type: 'button', class: 'btn small', onclick: () => fileInput.click() }, photo ? t('photo.change') : t('photo.upload')),
      removeBtn, fileInput)),
    relFields,
    h('div', { class: 'grid2' }, field(t('f.first'), f.firstName), field(t('f.last'), f.lastName)),
    h('div', { class: 'grid2' }, field(t('f.born'), f.birthDate), field(t('f.place'), f.birthPlace)),
    h('div', { class: 'grid2' }, field(t('f.gender'), f.gender), field(t('f.job'), f.occupation)),
    h('div', { class: 'grid2 death' }, h('label', { class: 'check' }, f.deceased, t('f.deceased')), field(t('f.died'), f.deathDate)),
    field(t('f.hobbies'), f.hobbies, t('f.hobbies.hint')),
    field(t('f.bio'), f.bio),
    error,
  ], [
    h('button', { class: 'btn', value: 'cancel', formnovalidate: true }, t('cancel')),
    h('button', { class: 'btn primary', value: 'save' }, editing ? t('save') : t('addPerson')),
  ], { wide: true });

  dlg.querySelector('form').addEventListener('submit', async (e) => {
    if (e.submitter?.value !== 'save') return;
    e.preventDefault();
    const data = {
      firstName: f.firstName.value,
      lastName: f.lastName.value,
      gender: f.gender.value,
      birthDate: f.birthDate.value,
      birthPlace: f.birthPlace.value,
      deceased: f.deceased.checked,
      deathDate: f.deceased.checked ? f.deathDate.value : '',
      occupation: f.occupation.value,
      hobbies: f.hobbies.value.split(',').map((s) => s.trim()).filter(Boolean),
      bio: f.bio.value,
      photo,
    };
    if (!data.firstName.trim() && !data.lastName.trim()) {
      error.textContent = t('name.required');
      return;
    }
    let created;
    try {
      if (editing) fam.updatePerson(editing.id, data);
      else {
        created = fam.addPerson(data);
        if (relation === 'parent') {
          const existing = anchor.parentIds[0];
          fam.addParent(anchorId, created.id);
          if (existing && partnerOfExisting?.checked) fam.addUnion(existing, created.id, 'married');
        } else if (relation === 'partner') fam.addUnion(anchorId, created.id, status.value);
        else if (relation === 'child') {
          fam.addParent(created.id, anchorId);
          if (otherParent.value) fam.addParent(created.id, otherParent.value);
        } else if (relation === 'sibling') {
          for (const pid of anchor.parentIds) fam.addParent(created.id, pid);
        }
      }
    } catch (err) {
      error.textContent = err.message;
      return;
    }
    dlg.close();
    await app.commit();
    if (created && !relation) {
      app.setFocus(created.id);
      app.select(created.id);
    } else if (created) {
      app.flash(created.id);
    }
  });
}

/** Connect `anchorId` to a person who already exists. */
export function openLinkDialog(app, anchorId) {
  const { fam } = app;
  const anchor = fam.get(anchorId);
  let chosen = null;

  const rel = h('select', {}, ['parent', 'partner', 'child', 'sibling'].map((v) => h('option', { value: v }, t(`opt.${v}`))));
  const status = h('select', {}, statusOptions());
  const statusField = field(t('link.status'), status);
  const search = h('input', { type: 'search', placeholder: t('link.search'), autocomplete: 'off' });
  const list = h('ul', { class: 'pick-list' });
  const msg = h('div', { class: 'link-msg', role: 'status' });
  const linkBtn = h('button', { class: 'btn primary', value: 'link', disabled: true }, t('link.connect'));

  const refresh = () => {
    statusField.hidden = rel.value !== 'partner';
    const q = normalize(search.value.trim());
    const people = fam.sortByBirth([...fam.people.keys()].filter((id) => id !== anchorId && (!q || normalize(fullName(fam.get(id))).includes(q)))).slice(0, 40);
    list.replaceChildren(...people.map((id) => {
      const p = fam.get(id);
      return h('li', {}, h('button', {
        type: 'button',
        class: `pick${id === chosen ? ' chosen' : ''}`,
        onclick: () => { chosen = id; refresh(); },
      }, avatar(p, 'mini'), h('span', { class: 'chip-text' }, h('span', { class: 'chip-name' }, fullName(p)), h('span', { class: 'chip-sub' }, lifespan(p)))));
    }));
    if (!people.length) list.append(h('li', { class: 'muted' }, t('link.noMatch')));

    msg.replaceChildren();
    msg.className = 'link-msg';
    linkBtn.disabled = !chosen;
    if (!chosen) return;
    const err = fam.canLink(rel.value, anchorId, chosen);
    if (err) {
      msg.className = 'link-msg error';
      msg.textContent = err;
      linkBtn.disabled = true;
      return;
    }
    const blood = fam.bloodRelations(anchorId, chosen);
    const who = fullName(fam.get(chosen));
    if (rel.value === 'partner' && blood.length) {
      msg.className = 'link-msg info';
      msg.textContent = t('link.note', { who, anchor: fullName(anchor), rels: joinList(blood) });
    } else {
      msg.textContent = t('link.will', { who, anchor: fullName(anchor), rel: t(`word.${rel.value}`) });
    }
  };
  rel.addEventListener('change', refresh);
  search.addEventListener('input', refresh);

  const dlg = modal(t('link.title', { name: fullName(anchor) }), [
    h('div', { class: 'grid2' }, field(t('link.who', { name: anchor.firstName || fullName(anchor) }), rel), statusField),
    search, list, msg,
  ], [h('button', { class: 'btn', value: 'cancel' }, t('cancel')), linkBtn], { wide: true });
  refresh();
  search.focus();

  dlg.querySelector('form').addEventListener('submit', async (e) => {
    if (e.submitter?.value !== 'link') return;
    e.preventDefault();
    try {
      fam.link(rel.value, anchorId, chosen, status.value);
    } catch (err) {
      msg.className = 'link-msg error';
      msg.textContent = err.message;
      return;
    }
    dlg.close();
    await app.commit();
    app.flash(chosen);
  });
}
