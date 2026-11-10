// Focus-centred "hourglass" layout.
//
// Large trees: we never lay out the whole family. We draw one focus person with
//   - their partners and siblings on the same row,
//   - `down` generations of descendants below (each person next to their partners,
//     children grouped under the right couple),
//   - `up` generations of ancestors above (a pedigree).
// Cards at the edge get a ▲/▼ button to move the focus there.
//
// Loops (cousin marriages, pedigree collapse): each person is drawn in full once.
// If the same person is reached again they become a "duplicate" card that is not
// expanded further, and a dashed link connects it to the original.

export const CARD_W = 150;
export const CARD_H = 188;
export const H_GAP = 28;   // between neighbouring subtrees
export const P_GAP = 44;   // between partners
export const V_GAP = 100;  // between generations
const PAD = 80;
const ROW = CARD_H + V_GAP;

export function layoutTree(fam, focusId, { up = 3, down = 3 } = {}) {
  const seen = new Set();
  const nodes = [];
  const partnerLinks = [];
  const familyLinks = [];

  const addNode = (personId, x, gen, extra = {}) => {
    const n = { personId, x, y: gen * ROW, gen, dup: false, moreAbove: false, moreBelow: false, ...extra };
    n.key = `${personId}:${nodes.length}`;
    nodes.push(n);
    return n;
  };

  // ---------------- descendants ----------------
  const buildDown = (id, depth) => {
    if (seen.has(id)) return { id, dup: true, partners: [], groups: [], more: false };
    seen.add(id);
    const kids = fam.childrenOf(id);
    const partners = fam.partnersOf(id).map(({ union, partnerId }) => ({ id: partnerId, status: union.status }));
    // Co-parents without a recorded partnership still sit next to the person.
    for (const k of kids) {
      for (const pid of fam.get(k).parentIds) {
        if (pid !== id && !partners.some((p) => p.id === pid)) partners.push({ id: pid, status: 'coparent' });
      }
    }
    for (const p of partners) {
      p.dup = seen.has(p.id);
      seen.add(p.id);
    }
    const unit = { id, dup: false, partners, groups: [], more: false };
    if (depth >= down) {
      unit.more = kids.length > 0;
      return unit;
    }
    for (const pid of [...partners.map((p) => p.id), null]) {
      const groupKids = kids.filter((k) => {
        const others = fam.get(k).parentIds.filter((x) => x !== id);
        return pid === null ? others.length === 0 : others.includes(pid);
      });
      if (groupKids.length) unit.groups.push({ partnerId: pid, children: groupKids.map((k) => buildDown(k, depth + 1)) });
    }
    return unit;
  };

  const unitWidth = (u) => CARD_W * (1 + u.partners.length) + P_GAP * u.partners.length;

  const measureDown = (u) => {
    let cw = 0;
    let n = 0;
    for (const g of u.groups) for (const c of g.children) { cw += measureDown(c); n++; }
    if (n) cw += H_GAP * (n - 1);
    u.cw = cw;
    u.w = Math.max(unitWidth(u), cw);
    return u.w;
  };

  const placeDown = (u, left, gen) => {
    const step = CARD_W + P_GAP;
    const ux = left + (u.w - unitWidth(u)) / 2;
    // Partners alternate right / left of the person so each one stays adjacent where possible.
    const rights = u.partners.filter((_, i) => i % 2 === 0);
    const lefts = u.partners.filter((_, i) => i % 2 === 1);
    const row = [...lefts.slice().reverse(), null, ...rights];
    const mainIdx = lefts.length;
    const main = addNode(u.id, ux + mainIdx * step, gen, { dup: u.dup, moreBelow: u.more });
    const pnode = new Map();
    row.forEach((p, i) => {
      if (!p) return;
      const n = addNode(p.id, ux + i * step, gen, { dup: p.dup });
      pnode.set(p.id, n);
      partnerLinks.push({ a: i < mainIdx ? n : main, b: i < mainIdx ? main : n, status: p.status, arc: Math.abs(i - mainIdx) > 1 });
    });
    const groups = u.groups
      .map((g) => {
        const pn = g.partnerId ? pnode.get(g.partnerId) : null;
        return { ...g, parents: pn ? [main, pn] : [main], fromX: pn ? (main.x + pn.x) / 2 : main.x };
      })
      .sort((a, b) => a.fromX - b.fromX);
    let cx = left + (u.w - u.cw) / 2;
    groups.forEach((g, lane) => {
      const kids = g.children.map((c) => {
        const n = placeDown(c, cx, gen + 1);
        cx += c.w + H_GAP;
        return n;
      });
      familyLinks.push({ parents: g.parents, children: kids, lane });
    });
    return main;
  };

  const root = buildDown(focusId, 0);
  measureDown(root);
  const focusNode = placeDown(root, 0, 0);

  // ---------------- siblings (same row, older left / younger right) ----------------
  const sibs = fam.siblingsOf(focusId);
  const order = fam.sortByBirth([focusId, ...sibs.map((s) => s.id)]);
  const fIdx = order.indexOf(focusId);
  const row0 = nodes.filter((n) => n.gen === 0);
  const rowLeft = Math.min(...row0.map((n) => n.x));
  const rowRight = Math.max(...row0.map((n) => n.x)) + CARD_W;
  const sibNodes = new Map();
  const placeSib = (id, x) => {
    const dup = seen.has(id);
    seen.add(id);
    const hasMore = fam.childrenOf(id).length > 0 || fam.partnersOf(id).length > 0;
    sibNodes.set(id, addNode(id, x, 0, { dup, moreBelow: !dup && hasMore, sibling: true }));
  };
  const older = order.slice(0, fIdx);
  const younger = order.slice(fIdx + 1);
  older.forEach((id, i) => placeSib(id, rowLeft - (older.length - i) * (CARD_W + H_GAP)));
  younger.forEach((id, i) => placeSib(id, rowRight + H_GAP + i * (CARD_W + H_GAP)));

  // ---------------- ancestors (pedigree) ----------------
  const buildUp = (id, depth) => {
    const n = { id, dup: false, parents: [], more: false };
    if (depth > 0) {
      if (seen.has(id)) { n.dup = true; return n; }
      seen.add(id);
    }
    const ps = fam.parentsOf(id);
    if (depth >= up) { n.more = ps.length > 0; return n; }
    n.parents = ps.map((p) => buildUp(p, depth + 1));
    return n;
  };
  const measureUp = (n) => {
    if (!n.parents.length) return (n.w = CARD_W);
    const w = n.parents.reduce((s, p) => s + measureUp(p), 0) + P_GAP * (n.parents.length - 1);
    return (n.w = Math.max(CARD_W, w));
  };
  const placeUp = (n, left, gen, isRoot) => {
    const pnodes = [];
    let x = left;
    for (const p of n.parents) {
      pnodes.push(placeUp(p, x, gen - 1, false));
      x += p.w + P_GAP;
    }
    const cx = pnodes.length ? pnodes.reduce((s, q) => s + q.x + CARD_W / 2, 0) / pnodes.length : left + n.w / 2;
    const node = isRoot ? null : addNode(n.id, cx - CARD_W / 2, gen, { dup: n.dup, moreAbove: n.more });
    if (pnodes.length === 2) {
      const u = fam.unionBetween(pnodes[0].personId, pnodes[1].personId);
      partnerLinks.push({ a: pnodes[0], b: pnodes[1], status: u ? u.status : 'coparent', arc: false });
    }
    if (node && pnodes.length) familyLinks.push({ parents: pnodes, children: [node], lane: 0 });
    n.cx = cx;
    n.pnodes = pnodes;
    return node;
  };

  const upRoot = buildUp(focusId, 0);
  measureUp(upRoot);
  const upStart = nodes.length;
  placeUp(upRoot, 0, 0, true);
  const shift = focusNode.x + CARD_W / 2 - upRoot.cx;
  for (let i = upStart; i < nodes.length; i++) nodes[i].x += shift;

  // Focus + siblings hang from the parents.
  if (upRoot.pnodes.length) {
    const full = [focusNode];
    const half = new Map();
    for (const s of sibs) {
      const n = sibNodes.get(s.id);
      if (!s.half) full.push(n);
      else {
        const pn = upRoot.pnodes.find((p) => p.personId === s.shared[0]);
        if (pn) (half.get(pn) || half.set(pn, []).get(pn)).push(n);
      }
    }
    familyLinks.push({ parents: upRoot.pnodes, children: full, lane: 0 });
    let lane = 1;
    for (const [pn, kids] of half) familyLinks.push({ parents: [pn], children: kids, lane: lane++ });
  }

  // ---------------- duplicates ----------------
  const primary = new Map();
  for (const n of nodes) if (!n.dup) primary.set(n.personId, n);
  const dupLinks = nodes.filter((n) => n.dup && primary.has(n.personId)).map((n) => ({ a: primary.get(n.personId), b: n }));

  // ---------------- normalise to positive coordinates ----------------
  const minX = Math.min(...nodes.map((n) => n.x));
  const minY = Math.min(...nodes.map((n) => n.y));
  const maxX = Math.max(...nodes.map((n) => n.x + CARD_W));
  const maxY = Math.max(...nodes.map((n) => n.y + CARD_H));
  for (const n of nodes) {
    n.x += PAD - minX;
    n.y += PAD - minY;
  }
  return {
    nodes, partnerLinks, familyLinks, dupLinks, focusNode,
    width: maxX - minX + PAD * 2,
    height: maxY - minY + PAD * 2,
  };
}
