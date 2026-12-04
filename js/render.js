import { CARD_W, CARD_H, V_GAP } from './layout.js';
import { h, avatar, fullName, lifespan } from './util.js';
import { t } from './i18n.js';

const SVG = 'http://www.w3.org/2000/svg';
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Pan (drag) + zoom (wheel / buttons) for the tree stage. */
export function createViewport(el, stage, { getInsetRight = () => 0 } = {}) {
  let x = 0;
  let y = 0;
  let k = 1;
  let animTimer;
  const apply = () => { stage.style.transform = `translate(${x}px, ${y}px) scale(${k})`; };
  const set = (nx, ny, nk, animate) => {
    if (animate) {
      stage.classList.add('animating');
      clearTimeout(animTimer);
      animTimer = setTimeout(() => stage.classList.remove('animating'), 500);
    } else {
      stage.classList.remove('animating');
    }
    x = nx; y = ny; k = nk;
    apply();
    if (!animate) void stage.offsetWidth; // commit before any following animation
  };
  const visibleW = () => Math.max(200, el.clientWidth - getInsetRight());

  let drag = null;
  let suppressClick = false;
  el.addEventListener('pointerdown', (e) => {
    suppressClick = false;
    if (e.button !== 0 || e.target.closest('button, select, input, .zoom-controls')) return;
    drag = { sx: e.clientX, sy: e.clientY, x, y, moved: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.sx;
    const dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (!drag.moved) {
      drag.moved = true;
      el.classList.add('dragging');
      stage.classList.remove('animating');
    }
    x = drag.x + dx;
    y = drag.y + dy;
    apply();
  });
  window.addEventListener('pointerup', () => {
    if (!drag) return;
    if (drag.moved) suppressClick = true;
    el.classList.remove('dragging');
    drag = null;
  });
  // A drag should never also count as a click on a card.
  el.addEventListener('click', (e) => {
    if (suppressClick) {
      suppressClick = false;
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);

  const zoomAt = (mx, my, factor, animate = false) => {
    const nk = clamp(k * factor, 0.15, 2);
    set(mx - (mx - x) * (nk / k), my - (my - y) * (nk / k), nk, animate);
  };
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = el.getBoundingClientRect();
    zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
  }, { passive: false });

  return {
    zoomBy: (f) => zoomAt(visibleW() / 2, el.clientHeight / 2, f, true),
    toScreen: (px, py) => ({ x: px * k + x, y: py * k + y }),
    placeAt: (px, py, sx, sy) => set(sx - px * k, sy - py * k, k, false),
    centerOn: (px, py, animate = true) => set(visibleW() / 2 - px * k, el.clientHeight / 2 - py * k, k, animate),
    fit: (w, hgt, animate = true) => {
      const nk = clamp(Math.min((visibleW() - 60) / w, (el.clientHeight - 60) / hgt), 0.15, 1);
      set((visibleW() - w * nk) / 2, (el.clientHeight - hgt * nk) / 2, nk, animate);
    },
  };
}

const cx = (n) => n.x + CARD_W / 2;

function path(svg, d, cls) {
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', d);
  p.setAttribute('class', cls);
  svg.append(p);
  return p;
}

export function drawTree(layout, { cards, svg, fam, focusId, selectedId, onSelect, onFocus }) {
  svg.replaceChildren();
  svg.setAttribute('width', layout.width);
  svg.setAttribute('height', layout.height);
  cards.style.width = `${layout.width}px`;
  cards.style.height = `${layout.height}px`;

  // Parent -> children connectors (elbow lines with a shared bus).
  for (const f of layout.familyLinks) {
    if (!f.children.length) continue;
    const couple = f.parents.length === 2;
    const fromX = f.parents.reduce((s, p) => s + cx(p), 0) / f.parents.length;
    const fromY = couple ? f.parents[0].y + CARD_H / 2 : f.parents[0].y + CARD_H;
    const busY = f.children[0].y - V_GAP * 0.45 + f.lane * 10;
    const xs = [fromX, ...f.children.map(cx)];
    let d = `M${fromX},${fromY} V${busY} M${Math.min(...xs)},${busY} H${Math.max(...xs)}`;
    for (const c of f.children) d += ` M${cx(c)},${busY} V${c.y}`;
    path(svg, d, 'link family');
  }

  // Partner connectors.
  for (const l of layout.partnerLinks) {
    const yMid = l.a.y + CARD_H / 2;
    if (l.arc) {
      const lift = 34;
      path(svg, `M${cx(l.a)},${l.a.y} C${cx(l.a)},${l.a.y - lift} ${cx(l.b)},${l.b.y - lift} ${cx(l.b)},${l.b.y}`, `link partner is-${l.status}`);
    } else {
      path(svg, `M${l.a.x + CARD_W},${yMid} H${l.b.x}`, `link partner is-${l.status}`);
      if (l.status === 'married') {
        const ring = document.createElementNS(SVG, 'circle');
        ring.setAttribute('cx', (l.a.x + CARD_W + l.b.x) / 2);
        ring.setAttribute('cy', yMid);
        ring.setAttribute('r', 5);
        ring.setAttribute('class', 'ring');
        svg.append(ring);
      }
    }
  }

  // Same person shown twice (e.g. through a cousin marriage).
  for (const { a, b } of layout.dupLinks) {
    const ay = a.y + CARD_H / 2;
    const by = b.y + CARD_H / 2;
    const bend = 80 + Math.abs(cx(a) - cx(b)) * 0.15;
    const up = Math.min(ay, by) - bend;
    path(svg, `M${cx(a)},${a.y} C${cx(a)},${up} ${cx(b)},${up} ${cx(b)},${b.y}`, 'link dup');
  }

  cards.replaceChildren(
    ...layout.nodes.map((n) => {
      const p = fam.get(n.personId);
      const name = fullName(p);
      const cls = ['card'];
      if (n.personId === focusId && !n.dup) cls.push('focus');
      if (n.personId === selectedId) cls.push('selected');
      if (n.dup) cls.push('dup');
      if (p.deceased) cls.push('deceased');
      return h(
        'div',
        {
          class: cls.join(' '),
          style: { left: `${n.x}px`, top: `${n.y}px` },
          dataset: { id: n.personId },
          tabindex: '0',
          role: 'button',
          'aria-label': name,
          title: n.dup ? t('card.dup', { name }) : name,
          onclick: () => onSelect(n.personId),
          onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(n.personId); } },
        },
        avatar(p),
        h('div', { class: 'name' }, h('span', {}, p.firstName || (p.lastName ? '' : t('unnamed'))), p.lastName && h('span', { class: 'last' }, p.lastName)),
        h('div', { class: 'years' }, lifespan(p)),
        n.moreAbove && h('button', { class: 'more up', title: t('card.moreUp'), 'aria-label': t('card.moreUp'), onclick: (e) => { e.stopPropagation(); onFocus(n.personId); } }, '▲'),
        n.moreBelow && h('button', { class: 'more down', title: t('card.moreDown'), 'aria-label': t('card.moreDown'), onclick: (e) => { e.stopPropagation(); onFocus(n.personId); } }, '▼'),
        n.dup && h('span', { class: 'dup-badge', 'aria-hidden': 'true' }, '↺'),
      );
    }),
  );
}
