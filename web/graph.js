// Desenha a linhagem como um grafo SVG: espinha vertical com os pals que passam
// pela sua mão (semente -> ... -> alvo) e os parceiros entrando pela direita em
// cada junção de cruzamento.
(function (global) {
  'use strict';

  const { byId, name, isSpecial } = global.PalEngine;

  const NS = 'http://www.w3.org/2000/svg';
  const NODE_W = 208;
  const NODE_H = 58;
  const GAP = 84;                       // espaço vertical entre nós da espinha
  const ROW = NODE_H + GAP;
  const SPINE_X = 138;                  // centro dos nós da espinha
  const PARTNER_X = 424;                // centro dos nós de parceiro
  const PAD_TOP = 28;
  const PAD_BOTTOM = 28;
  const WIDTH = 560;
  const JR = 17;                        // raio da junção "+"

  function el(tag, attrs, children) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) {
      if (attrs[k] !== undefined && attrs[k] !== null) n.setAttribute(k, attrs[k]);
    }
    for (const c of children || []) n.appendChild(c);
    return n;
  }

  function text(str, attrs) {
    const n = el('text', attrs);
    n.textContent = str;
    return n;
  }

  // Cor determinística por pal, para o avatar de monograma.
  function hue(id) {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
    return h;
  }

  function truncate(str, max) {
    return str.length > max ? str.slice(0, max - 1) + '…' : str;
  }

  function subtitle(pal) {
    return pal.index > 0 ? '#' + pal.index : 'variante / boss';
  }

  // Um nó: retângulo + avatar de monograma + nome + legenda.
  // opts: { badge, badgeClass, cls, onClick, hint }
  function node(id, cx, cy, opts) {
    const pal = byId.get(id) || { id, name: id, index: -1 };
    const x = cx - NODE_W / 2;
    const y = cy - NODE_H / 2;
    const g = el('g', { class: 'node ' + (opts.cls || ''), tabindex: opts.onClick ? 0 : null });

    g.appendChild(el('rect', {
      x, y, width: NODE_W, height: NODE_H, rx: 12, class: 'node-box',
    }));
    g.appendChild(el('circle', {
      cx: x + 30, cy, r: 18, class: 'avatar',
      style: `fill: hsl(${hue(pal.id)} 62% 42%)`,
    }));
    g.appendChild(text((pal.name[0] || '?').toUpperCase(), {
      x: x + 30, y: cy + 1, class: 'avatar-txt',
      'text-anchor': 'middle', 'dominant-baseline': 'middle',
    }));
    g.appendChild(text(truncate(pal.name, 19), {
      x: x + 58, y: cy - 5, class: 'node-name',
    }));
    g.appendChild(text(opts.hint || subtitle(pal), {
      x: x + 58, y: cy + 13, class: 'node-sub',
    }));

    if (opts.badge) {
      const bw = opts.badge.length * 6.6 + 14;
      g.appendChild(el('rect', {
        x: x + NODE_W - bw - 8, y: y - 9, width: bw, height: 18, rx: 9,
        class: 'badge-box ' + (opts.badgeClass || ''),
      }));
      g.appendChild(text(opts.badge, {
        x: x + NODE_W - bw / 2 - 8, y: y + 1, class: 'badge-txt',
        'text-anchor': 'middle', 'dominant-baseline': 'middle',
      }));
    }

    const title = el('title');
    title.textContent = pal.name + (pal.index > 0 ? ` (Paldeck #${pal.index})` : '');
    g.appendChild(title);

    if (opts.onClick) {
      g.classList.add('clickable');
      g.addEventListener('click', opts.onClick);
      g.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); opts.onClick(e); }
      });
    }
    return g;
  }

  // path: { steps:[{from, partners[], to}], start, target }
  // opts: { choice: {stepIndex: partnerId}, onPickPartner(i) }
  function render(path, opts) {
    opts = opts || {};
    const choice = opts.choice || {};
    const steps = path.steps;
    const rows = steps.length + 1;
    const height = PAD_TOP + NODE_H / 2 + (rows - 1) * ROW + NODE_H / 2 + PAD_BOTTOM;

    // Sem atributo `height`: o CSS usa height:auto e o viewBox dita a proporção,
    // senão em tela estreita a largura encolhe e sobra faixa vazia embaixo.
    const svg = el('svg', {
      class: 'graph',
      viewBox: `0 0 ${WIDTH} ${height}`,
      width: '100%',
      role: 'img',
      'aria-label': `Linhagem de ${name(path.start)} até ${name(path.target)}`,
    });

    // seta reutilizável
    const defs = el('defs');
    const marker = el('marker', {
      id: 'arrow', viewBox: '0 0 10 10', refX: 9, refY: 5,
      markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse',
    });
    marker.appendChild(el('path', { d: 'M 0 0 L 10 5 L 0 10 z', class: 'arrow-head' }));
    defs.appendChild(marker);
    svg.appendChild(defs);

    const edges = el('g', { class: 'edges' });
    const nodes = el('g', { class: 'nodes' });
    svg.appendChild(edges);
    svg.appendChild(nodes);

    const cyOf = i => PAD_TOP + NODE_H / 2 + i * ROW;

    // caso semente === alvo
    if (!steps.length) {
      nodes.appendChild(node(path.start, SPINE_X, cyOf(0), {
        badge: 'JÁ É O ALVO', badgeClass: 'badge-target', cls: 'is-target',
      }));
      return svg;
    }

    steps.forEach((s, i) => {
      const topCy = cyOf(i);
      const botCy = cyOf(i + 1);
      const jy = (topCy + botCy) / 2;
      const partner = choice[i] || s.partners[0];

      // espinha: pai de cima -> junção
      edges.appendChild(el('line', {
        x1: SPINE_X, y1: topCy + NODE_H / 2, x2: SPINE_X, y2: jy - JR, class: 'edge',
      }));
      // parceiro -> junção (curva vindo da direita)
      const px = PARTNER_X - NODE_W / 2;
      edges.appendChild(el('path', {
        d: `M ${px} ${jy} C ${px - 40} ${jy}, ${SPINE_X + JR + 40} ${jy}, ${SPINE_X + JR} ${jy}`,
        class: 'edge',
      }));
      // junção -> filho
      edges.appendChild(el('line', {
        x1: SPINE_X, y1: jy + JR, x2: SPINE_X, y2: botCy - NODE_H / 2 - 3,
        class: 'edge edge-out', 'marker-end': 'url(#arrow)',
      }));

      // junção "+"
      const special = isSpecial(s.from, partner);
      const j = el('g', { class: 'junction' + (special ? ' is-special' : '') });
      j.appendChild(el('circle', { cx: SPINE_X, cy: jy, r: JR, class: 'junction-dot' }));
      j.appendChild(text('+', {
        x: SPINE_X, y: jy + 1, class: 'junction-txt',
        'text-anchor': 'middle', 'dominant-baseline': 'middle',
      }));
      const jt = el('title');
      jt.textContent = special
        ? `${name(s.from)} + ${name(partner)} — combinação especial`
        : `${name(s.from)} + ${name(partner)}`;
      j.appendChild(jt);
      edges.appendChild(j);

      // nó da espinha (pai de cima)
      nodes.appendChild(node(s.from, SPINE_X, topCy, {
        badge: i === 0 ? 'SEMENTE' : null,
        badgeClass: 'badge-seed',
        cls: i === 0 ? 'is-seed' : 'is-mid',
        hint: i === 0 ? 'você já tem' : 'passo ' + i,
      }));

      // nó do parceiro
      const extra = s.partners.length - 1;
      nodes.appendChild(node(partner, PARTNER_X, jy, {
        cls: 'is-partner' + (special ? ' is-special' : ''),
        hint: extra > 0 ? `+${extra} alternativa${extra > 1 ? 's' : ''} — trocar` : 'único parceiro',
        badge: special ? 'ESPECIAL' : null,
        badgeClass: 'badge-special',
        onClick: extra > 0 && opts.onPickPartner ? () => opts.onPickPartner(i) : null,
      }));
    });

    // nó final (alvo)
    nodes.appendChild(node(path.target, SPINE_X, cyOf(steps.length), {
      badge: 'ALVO', badgeClass: 'badge-target', cls: 'is-target',
      hint: 'passo ' + steps.length,
    }));

    return svg;
  }

  global.PalGraph = { render };
})(window);
