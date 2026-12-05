// The family is a GRAPH, not a tree:
//   person.parentIds  -> up to two parents (child -> parent edges)
//   unions            -> partnerships between two people (married / partner / divorced)
// Loops such as cousin marriages are therefore perfectly valid data; only true cycles
// (someone becoming their own ancestor) are rejected.
import { newId, yearOf, fullName } from './util.js';
import { t, getLang } from './i18n.js';
import { kinTr, partnerTr, spouseOfRelativeTr, relativeOfSpouseTr } from './kin-tr.js';

/** Union statuses; labels come from i18n (`status.<key>`). */
export const UNION_STATUSES = { married: 'married', partner: 'partner', divorced: 'divorced' };

export function normalizePerson(p) {
  return {
    id: String(p.id),
    firstName: (p.firstName || '').trim(),
    lastName: (p.lastName || '').trim(),
    gender: p.gender || '',
    birthDate: (p.birthDate || '').trim(),
    birthPlace: (p.birthPlace || '').trim(),
    deathDate: (p.deathDate || '').trim(),
    deceased: !!p.deceased || !!(p.deathDate || '').trim(),
    occupation: (p.occupation || '').trim(),
    hobbies: Array.isArray(p.hobbies) ? p.hobbies.map(String).filter(Boolean) : [],
    bio: p.bio || '',
    photo: p.photo || '',
    parentIds: Array.isArray(p.parentIds) ? [...new Set(p.parentIds.map(String))].slice(0, 2) : [],
  };
}

const freshDirty = () => ({ people: new Set(), unions: new Set(), delPeople: new Set(), delUnions: new Set(), replace: false });

const push = (map, key, val) => (map.get(key) || map.set(key, []).get(key)).push(val);

export class Family {
  constructor(data = {}) {
    this.dirty = freshDirty();
    this.load(data);
  }

  load(data) {
    this.people = new Map((data.people || []).map((p) => [String(p.id), normalizePerson(p)]));
    this.unions = new Map(
      (data.unions || [])
        .filter((u) => u && u.a && u.b && u.a !== u.b)
        .map((u) => [String(u.id), { id: String(u.id), a: String(u.a), b: String(u.b), status: UNION_STATUSES[u.status] ? u.status : 'married' }]),
    );
    this.reindex();
  }

  reindex() {
    this.kids = new Map();
    this.unionsBy = new Map();
    for (const p of this.people.values()) {
      p.parentIds = p.parentIds.filter((id) => id !== p.id && this.people.has(id));
      for (const pid of p.parentIds) push(this.kids, pid, p.id);
    }
    for (const u of this.unions.values()) {
      if (!this.people.has(u.a) || !this.people.has(u.b)) continue;
      push(this.unionsBy, u.a, u.id);
      push(this.unionsBy, u.b, u.id);
    }
  }

  // ---------- queries ----------
  get(id) { return this.people.get(id); }
  has(id) { return this.people.has(id); }
  get size() { return this.people.size; }

  sortByBirth(ids) {
    return [...ids].sort((a, b) => {
      const ya = yearOf(this.get(a)?.birthDate) ?? 1e9;
      const yb = yearOf(this.get(b)?.birthDate) ?? 1e9;
      return ya - yb || (this.get(a)?.birthDate || '').localeCompare(this.get(b)?.birthDate || '') || fullName(this.get(a)).localeCompare(fullName(this.get(b)));
    });
  }

  parentsOf(id) { return this.get(id)?.parentIds.slice() || []; }
  childrenOf(id) { return this.sortByBirth(this.kids.get(id) || []); }

  partnersOf(id) {
    return (this.unionsBy.get(id) || []).map((uid) => {
      const union = this.unions.get(uid);
      return { union, partnerId: union.a === id ? union.b : union.a };
    });
  }

  unionBetween(a, b) {
    return (this.unionsBy.get(a) || []).map((uid) => this.unions.get(uid)).find((u) => (u.a === a && u.b === b) || (u.a === b && u.b === a));
  }

  /** People sharing at least one parent. `half` = they don't share all known parents. */
  siblingsOf(id) {
    const p = this.get(id);
    if (!p) return [];
    const shared = new Map();
    for (const pid of p.parentIds) for (const k of this.kids.get(pid) || []) if (k !== id) push(shared, k, pid);
    return this.sortByBirth(shared.keys()).map((k) => {
      const s = shared.get(k);
      const full = s.length === p.parentIds.length && this.get(k).parentIds.length === p.parentIds.length;
      return { id: k, shared: s, half: !full };
    });
  }

  /** Is `anc` an ancestor of `id`? */
  isAncestor(anc, id) {
    const stack = [...this.parentsOf(id)];
    const seen = new Set();
    while (stack.length) {
      const cur = stack.pop();
      if (cur === anc) return true;
      if (seen.has(cur)) continue;
      seen.add(cur);
      stack.push(...this.parentsOf(cur));
    }
    return false;
  }

  /** Everyone exactly `n` generations above (`up`) or below `id`. */
  generationAt(id, n, up = true) {
    let level = new Set([id]);
    for (let i = 0; i < n; i++) {
      const next = new Set();
      for (const x of level) for (const y of up ? this.parentsOf(x) : this.kids.get(x) || []) next.add(y);
      level = next;
    }
    return level;
  }

  /**
   * Cousins of a given degree (1 = first cousins, 2 = second cousins): people whose
   * closest shared ancestor is degree+1 generations up on both sides. Someone related
   * more closely (a sibling, or a first cousin when counting second cousins) is left out.
   */
  cousinsOf(id, degree) {
    const up = degree + 1;
    const mine = [];
    for (let j = 1; j <= up; j++) mine[j] = this.generationAt(id, j);
    const found = new Set();
    for (const anc of mine[up]) for (const x of this.generationAt(anc, up, false)) found.add(x);
    found.delete(id);
    const closer = (x) => {
      for (let j = 1; j < up; j++) for (const a of this.generationAt(x, j)) if (mine[j].has(a)) return true;
      return false;
    };
    return this.sortByBirth([...found].filter((x) => !closer(x)));
  }

  // ---------- validation ----------
  canAddParent(childId, parentId) {
    const c = this.get(childId);
    const p = this.get(parentId);
    if (!c || !p) return t('err.notFound');
    if (childId === parentId) return t('err.selfParent');
    if (c.parentIds.includes(parentId)) return t('err.alreadyParent', { p: fullName(p), c: fullName(c) });
    if (c.parentIds.length >= 2) return t('err.twoParents', { c: fullName(c) });
    if (this.isAncestor(childId, parentId)) return t('err.loop', { p: fullName(p), c: fullName(c) });
    return null;
  }

  /** Returns an error string, or null if `candId` can be linked as `rel` of `anchorId`. */
  canLink(rel, anchorId, candId) {
    if (anchorId === candId) return t('err.pickOther');
    const anchor = this.get(anchorId);
    const cand = this.get(candId);
    if (rel === 'parent') return this.canAddParent(anchorId, candId);
    if (rel === 'child') return this.canAddParent(candId, anchorId);
    if (rel === 'partner') return this.unionBetween(anchorId, candId) ? t('err.alreadyPartners') : null;
    if (rel === 'sibling') {
      if (!anchor.parentIds.length) return t('err.sibNeedsParent', { a: fullName(anchor) });
      if (cand.parentIds.length) return t('err.candHasParents', { c: fullName(cand) });
      for (const pid of anchor.parentIds) {
        const err = this.canAddParent(candId, pid);
        if (err) return err;
      }
      return null;
    }
    return t('err.unknownRel');
  }

  // ---------- mutations ----------
  addPerson(data) {
    const p = normalizePerson({ ...data, id: newId(), parentIds: [] });
    this.people.set(p.id, p);
    this.dirty.people.add(p.id);
    return p;
  }

  updatePerson(id, data) {
    const p = this.get(id);
    Object.assign(p, normalizePerson({ ...p, ...data, id, parentIds: p.parentIds }));
    this.dirty.people.add(id);
  }

  deletePerson(id) {
    if (!this.has(id)) return;
    for (const k of this.kids.get(id) || []) {
      const c = this.get(k);
      c.parentIds = c.parentIds.filter((x) => x !== id);
      this.dirty.people.add(k);
    }
    for (const { union } of this.partnersOf(id)) {
      this.unions.delete(union.id);
      this.dirty.delUnions.add(union.id);
    }
    this.people.delete(id);
    this.dirty.people.delete(id);
    this.dirty.delPeople.add(id);
    this.reindex();
  }

  addParent(childId, parentId) {
    const err = this.canAddParent(childId, parentId);
    if (err) throw new Error(err);
    this.get(childId).parentIds.push(parentId);
    this.dirty.people.add(childId);
    this.reindex();
  }

  removeParent(childId, parentId) {
    const c = this.get(childId);
    c.parentIds = c.parentIds.filter((x) => x !== parentId);
    this.dirty.people.add(childId);
    this.reindex();
  }

  addUnion(a, b, status = 'married') {
    if (a === b || this.unionBetween(a, b)) return null;
    const u = { id: newId(), a, b, status };
    this.unions.set(u.id, u);
    this.dirty.unions.add(u.id);
    this.reindex();
    return u;
  }

  updateUnion(id, patch) {
    Object.assign(this.unions.get(id), patch);
    this.dirty.unions.add(id);
  }

  removeUnion(id) {
    this.unions.delete(id);
    this.dirty.delUnions.add(id);
    this.reindex();
  }

  link(rel, anchorId, candId, status = 'married') {
    const err = this.canLink(rel, anchorId, candId);
    if (err) throw new Error(err);
    if (rel === 'parent') this.addParent(anchorId, candId);
    else if (rel === 'child') this.addParent(candId, anchorId);
    else if (rel === 'partner') this.addUnion(anchorId, candId, status);
    else if (rel === 'sibling') for (const pid of this.parentsOf(anchorId)) this.addParent(candId, pid);
  }

  replaceAll(data) {
    this.load(data);
    this.dirty = freshDirty();
    this.dirty.replace = true;
  }

  toJSON() {
    return { app: 'family-tree', version: 1, people: [...this.people.values()], unions: [...this.unions.values()] };
  }

  async flush(db) {
    const d = this.dirty;
    this.dirty = freshDirty();
    if (d.replace) {
      return db.applyChanges({ putPeople: [...this.people.values()], putUnions: [...this.unions.values()] }, true);
    }
    return db.applyChanges({
      putPeople: [...d.people].filter((id) => this.people.has(id)).map((id) => this.people.get(id)),
      putUnions: [...d.unions].filter((id) => this.unions.has(id)).map((id) => this.unions.get(id)),
      delPeople: [...d.delPeople],
      delUnions: [...d.delUnions],
    });
  }

  // ---------- relationship calculator ----------
  /** Every upward path from `id` (as arrays [id, parent, grandparent, ...]), keyed by the ancestor reached. */
  ancestorPaths(id, maxDepth = 16, cap = 5000) {
    const out = new Map();
    let count = 0;
    const walk = (path) => {
      push(out, path[path.length - 1], path);
      if (++count > cap || path.length > maxDepth) return;
      for (const p of this.parentsOf(path[path.length - 1])) if (!path.includes(p)) walk([...path, p]);
    };
    walk([id]);
    return out;
  }

  /** Every way the ancestor lines of A and B meet: { da, db, pa, pb }, closest first. */
  bloodPairs(aId, bId) {
    if (aId === bId) return [];
    const A = this.ancestorPaths(aId);
    const B = this.ancestorPaths(bId);
    const pairs = new Map();
    for (const [c, pathsA] of A) {
      const pathsB = B.get(c);
      if (!pathsB) continue;
      for (const pa of pathsA) {
        const inA = new Set(pa);
        for (const pb of pathsB) {
          // Only count the pair if the two lines meet *first* at c (no shared person below c).
          if (pb.some((n, i) => i < pb.length - 1 && inA.has(n))) continue;
          const key = `${pa.length - 1},${pb.length - 1},${pa[1] ?? ''},${pb[1] ?? ''}`;
          if (!pairs.has(key)) pairs.set(key, { da: pa.length - 1, db: pb.length - 1, pa, pb });
        }
      }
    }
    return [...pairs.values()].sort((x, y) => x.da + x.db - (y.da + y.db) || Math.abs(x.da - x.db) - Math.abs(y.da - y.db));
  }

  /** Blood relationships of B *to* A, e.g. ["1st cousin", "2nd cousin once removed"]. */
  bloodRelations(aId, bId) {
    const pairs = this.bloodPairs(aId, bId);
    if (!pairs.length) return [];
    if (getLang() === 'tr') return [...new Set(pairs.map((pr) => kinTr(this, aId, bId, pr)))];
    const g = this.get(bId).gender;
    const sib = this.siblingsOf(aId).find((s) => s.id === bId);
    return [...new Set(pairs.map(({ da, db }) => {
      const l = kinLabel(da, db, g);
      return da === 1 && db === 1 && sib?.half ? `half-${l}` : l;
    }))];
  }

  /** All the ways B relates to A, including partners and in-laws. */
  relationship(aId, bId) {
    if (aId === bId) return [];
    const tr = getLang() === 'tr';
    const out = [];
    const g = this.get(bId).gender;
    const u = this.unionBetween(aId, bId);
    if (u) out.push(tr ? partnerTr(u.status) : partnerWord(u.status, g));
    out.push(...this.bloodRelations(aId, bId));
    if (out.length) return out;
    // Related by marriage (one step): "brother's wife", "wife's brother", ...
    for (const { union, partnerId } of this.partnersOf(bId)) {
      const pair = this.bloodPairs(aId, partnerId)[0];
      if (!pair) continue;
      out.push(tr
        ? spouseOfRelativeTr(this, aId, bId, partnerId, union, pair)
        : `${this.bloodRelations(aId, partnerId)[0]}'s ${partnerWord(union.status, g)}`);
    }
    for (const { union, partnerId } of this.partnersOf(aId)) {
      const pair = this.bloodPairs(partnerId, bId)[0];
      if (!pair) continue;
      out.push(tr
        ? relativeOfSpouseTr(this, aId, bId, partnerId, union, pair)
        : `${partnerWord(union.status, this.get(partnerId).gender)}'s ${this.bloodRelations(partnerId, bId)[0]}`);
    }
    return [...new Set(out)].slice(0, 3);
  }
}

function partnerWord(status, g) {
  if (status === 'divorced') return g === 'male' ? 'ex-husband' : g === 'female' ? 'ex-wife' : 'ex-partner';
  if (status === 'partner') return 'partner';
  return g === 'male' ? 'husband' : g === 'female' ? 'wife' : 'spouse';
}

const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
const removed = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const greats = (n) => (n <= 0 ? '' : n === 1 ? 'great-' : n === 2 ? 'great-great-' : `${n}× great-`);

/** da = generations from A up to the common ancestor, db = from B up to it. */
export function kinLabel(da, db, g) {
  const pick = (m, f, n) => (g === 'male' ? m : g === 'female' ? f : n);
  if (da === 0) return db === 1 ? pick('son', 'daughter', 'child') : greats(db - 2) + pick('grandson', 'granddaughter', 'grandchild');
  if (db === 0) return da === 1 ? pick('father', 'mother', 'parent') : greats(da - 2) + pick('grandfather', 'grandmother', 'grandparent');
  if (da === 1 && db === 1) return pick('brother', 'sister', 'sibling');
  if (db === 1) return greats(da - 2) + pick('uncle', 'aunt', 'aunt/uncle');
  if (da === 1) return greats(db - 2) + pick('nephew', 'niece', 'niece/nephew');
  const degree = Math.min(da, db) - 1;
  const rem = Math.abs(da - db);
  return `${ordinal(degree)} cousin${rem ? ` ${removed(rem)} removed` : ''}`;
}
