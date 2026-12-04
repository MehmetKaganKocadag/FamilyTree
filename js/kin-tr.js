// Turkish kinship terms. Turkish distinguishes the side of the family
// (amca/dayı, hala/teyze, babaanne/anneanne) and elder siblings (ağabey/abla),
// so these labels are built from the actual paths, not just generation counts.
// Every label is in the possessed form ("amcası", "kuzeni") because it always
// follows a genitive: "Ali, Ayşe'nin amcası".
import { genWord } from './i18n.js';
import { yearOf } from './util.js';

const g = (fam, id) => fam.get(id)?.gender || '';
const pick = (gender, m, f, n) => (gender === 'male' ? m : gender === 'female' ? f : n);

const parentWord = (gender) => pick(gender, 'babası', 'annesi', 'ebeveyni');

/** Label for path[k] as an ancestor of path[0]. */
function ancestor(fam, path, k) {
  const gk = g(fam, path[k]);
  if (k === 1) return parentWord(gk);
  if (k === 2) {
    if (gk === 'male') return 'dedesi';
    if (gk === 'female') {
      const side = g(fam, path[1]);
      return side === 'male' ? 'babaannesi' : side === 'female' ? 'anneannesi' : 'büyükannesi';
    }
    return 'büyük ebeveyni';
  }
  if (k <= 4) return `${genWord(ancestor(fam, path, k - 1))} ${parentWord(gk)}`;
  return `${k}. kuşaktan atası`;
}

/** n generations down: çocuğu, torunu, torununun çocuğu, ... */
function descendant(n, gender) {
  if (n === 1) return pick(gender, 'oğlu', 'kızı', 'çocuğu');
  if (n === 2) return 'torunu';
  if (n === 3) return `torununun ${descendant(1, gender)}`;
  if (n === 4) return 'torununun torunu';
  return `${n}. kuşaktan torunu`;
}

/** Brother/sister of a parent, given the parent's and the sibling's gender. */
function parentSibling(parentGender, gender) {
  if (parentGender === 'male') return pick(gender, 'amcası', 'halası', 'amcası/halası');
  if (parentGender === 'female') return pick(gender, 'dayısı', 'teyzesi', 'dayısı/teyzesi');
  return pick(gender, 'amcası/dayısı', 'halası/teyzesi', 'amcası/teyzesi');
}

function isOlder(b, a) {
  const yb = yearOf(b?.birthDate);
  const ya = yearOf(a?.birthDate);
  if (!yb || !ya) return false;
  if (yb !== ya) return yb < ya;
  return /^\d{4}-\d{2}-\d{2}$/.test(b.birthDate) && /^\d{4}-\d{2}-\d{2}$/.test(a.birthDate) && b.birthDate < a.birthDate;
}

/** B's blood relationship to A, for one pair of paths meeting at a common ancestor. */
export function kinTr(fam, aId, bId, { da, db, pa, pb }) {
  const gb = g(fam, bId);
  if (da === 0) return descendant(db, gb);
  if (db === 0) return ancestor(fam, pa, da);

  if (da === 1 && db === 1) {
    const older = isOlder(fam.get(bId), fam.get(aId));
    const word = pick(gb, older ? 'ağabeyi' : 'erkek kardeşi', older ? 'ablası' : 'kız kardeşi', 'kardeşi');
    const sib = fam.siblingsOf(aId).find((s) => s.id === bId);
    if (sib?.half && sib.shared.length === 1) {
      const sg = g(fam, sib.shared[0]);
      if (sg === 'male') return `baba bir ${word}`;
      if (sg === 'female') return `anne bir ${word}`;
    }
    return word;
  }

  if (db === 1) {
    // B is a sibling of one of A's ancestors.
    if (da === 2) return parentSibling(g(fam, pa[1]), gb);
    return `${genWord(ancestor(fam, pa, da - 1))} ${pick(gb, 'erkek kardeşi', 'kız kardeşi', 'kardeşi')}`;
  }

  if (da === 1) {
    // B descends from one of A's siblings.
    if (db === 2) return 'yeğeni';
    return `yeğeninin ${descendant(db - 2, gb)}`;
  }

  if (da === 2 && db === 2) {
    // First cousins: "amcasının oğlu", "teyzesinin kızı"...
    const ga = g(fam, pa[1]);
    const gp = g(fam, pb[1]);
    if (ga && gp) return `${genWord(parentSibling(ga, gp))} ${pick(gb, 'oğlu', 'kızı', 'çocuğu')}`;
    return 'kuzeni';
  }
  if (da === 2) return `kuzeninin ${descendant(db - 2, gb)}`;
  if (db === 2) return `${genWord(ancestor(fam, pa, da - 2))} kuzeni`;

  const degree = Math.min(da, db) - 1;
  const rem = Math.abs(da - db);
  return `${degree}. dereceden kuzeni${rem ? ` (${rem} kuşak ${da > db ? 'üstü' : 'altı'})` : ''}`;
}

export function partnerTr(status) {
  return status === 'divorced' ? 'eski eşi' : status === 'partner' ? 'partneri' : 'eşi';
}

/** B is the partner of X, a blood relative of A. */
export function spouseOfRelativeTr(fam, aId, bId, xId, union, pair) {
  const gb = g(fam, bId);
  const married = union.status === 'married';
  let w = '';
  if (married && pair.da === 0 && pair.db === 1) w = pick(gb, 'damadı', 'gelini', '');
  // Brother's / uncle's wife = yenge, sister's / aunt's husband = enişte.
  else if (married && pair.db === 1 && (pair.da === 1 || pair.da === 2)) w = pick(gb, 'eniştesi', 'yengesi', '');
  if (w) return w;
  return `${genWord(kinTr(fam, aId, xId, pair))} ${partnerTr(union.status)}`;
}

/** B is a blood relative of P, A's partner. */
export function relativeOfSpouseTr(fam, aId, bId, pId, union, pair) {
  const gb = g(fam, bId);
  const married = union.status === 'married';
  if (married && pair.da === 1 && pair.db === 0 && pick(gb, 1, 1, 0)) return pick(gb, 'kayınpederi', 'kayınvalidesi', '');
  if (married && pair.da === 1 && pair.db === 1) {
    if (gb === 'male') return 'kayınbiraderi';
    const gp = g(fam, pId);
    if (gp === 'female') return 'baldızı';
    if (gp === 'male') return 'görümcesi';
  }
  if (pair.da === 0 && pair.db === 1) return `üvey ${pick(gb, 'oğlu', 'kızı', 'çocuğu')}`;
  return `${genWord(partnerTr(union.status))} ${kinTr(fam, pId, bId, pair)}`;
}
