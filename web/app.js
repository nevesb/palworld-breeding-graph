// Cola tudo: formulário -> busca de caminho -> grafo + passo a passo + combos.
(function (global) {
  'use strict';

  const E = global.PalEngine;
  const P = global.PalPath;
  const G = global.PalGraph;

  const $ = id => document.getElementById(id);
  const ui = {
    form: $('ctrl'), seed: $('seed'), target: $('target'), swap: $('swap'),
    msg: $('msg'), result: $('result'), empty: $('empty'),
    title: $('summary-title'), sub: $('summary-sub'), copy: $('copy'),
    graph: $('graph'), steps: $('steps'), combos: $('combos'), combosHead: $('combos-head'),
    list: $('pal-list'), stats: $('stats'),
    picker: $('picker'), pickerList: $('picker-list'), pickerSub: $('picker-sub'),
    pickerFilter: $('picker-filter'), pickerClose: $('picker-close'),
  };

  // Estado do resultado atual.
  let current = null;      // { path }
  let choice = {};         // índice do passo -> id do parceiro escolhido
  let pickerStep = -1;

  // ---------- autocomplete ----------
  const ordered = E.PALS.slice().sort((a, b) => {
    if ((a.index > 0) !== (b.index > 0)) return a.index > 0 ? -1 : 1; // paldeck primeiro
    if (a.index > 0) return a.index - b.index;
    return a.name.localeCompare(b.name);
  });
  const frag = document.createDocumentFragment();
  for (const p of ordered) {
    const o = document.createElement('option');
    o.value = p.name;
    if (p.index > 0) o.label = '#' + p.index;
    frag.appendChild(o);
  }
  ui.list.appendChild(frag);
  ui.stats.textContent = `${E.PALS.length} pals · ${E.SPECIAL.length} combinações especiais na base.`;

  // ---------- helpers ----------
  function showError(html) {
    ui.msg.innerHTML = html;
    ui.msg.hidden = false;
    ui.result.hidden = true;
    ui.empty.hidden = false;
  }
  function clearError() { ui.msg.hidden = true; }

  function span(cls, txt) {
    const s = document.createElement('span');
    s.className = cls;
    s.textContent = txt;
    return s;
  }

  // ---------- render ----------
  function render() {
    const path = current.path;
    const n = path.steps.length;

    ui.title.textContent = `${E.name(path.start)} → ${E.name(path.target)}`;
    ui.sub.textContent = n === 0
      ? 'Semente e alvo são o mesmo pal — nada a cruzar.'
      : `${n} cruzamento${n > 1 ? 's' : ''} · mantenha sempre o filhote na mão para o passo seguinte.`;

    ui.graph.replaceChildren(G.render(path, {
      choice,
      onPickPartner: openPicker,
    }));

    renderSteps(path);
    renderCombos(path.target);

    ui.result.hidden = false;
    ui.empty.hidden = true;
  }

  function renderSteps(path) {
    ui.steps.replaceChildren();
    if (!path.steps.length) {
      const li = document.createElement('li');
      li.textContent = 'Nenhum cruzamento necessário.';
      ui.steps.appendChild(li);
      return;
    }
    path.steps.forEach((s, i) => {
      const partner = choice[i] || s.partners[0];
      const li = document.createElement('li');

      const eq = document.createElement('div');
      eq.className = 'step-eq';
      eq.append(
        Object.assign(document.createElement('b'), { textContent: E.name(s.from) }),
        span('step-arrow', '+'),
        Object.assign(document.createElement('b'), { textContent: E.name(partner) }),
        span('step-arrow', '='),
        span('step-child', E.name(s.to))
      );
      if (E.isSpecial(s.from, partner)) eq.appendChild(span('tag-special', 'ESPECIAL'));
      li.appendChild(eq);

      const extra = s.partners.length - 1;
      if (extra > 0) {
        const alts = document.createElement('div');
        alts.className = 'step-alts';
        const preview = s.partners.filter(p => p !== partner).slice(0, 3).map(E.name).join(', ');
        alts.append(`ou ${preview}${extra > 3 ? '…' : ''} `);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = `(ver ${extra} alternativa${extra > 1 ? 's' : ''})`;
        btn.addEventListener('click', () => openPicker(i));
        alts.appendChild(btn);
        li.appendChild(alts);
      }
      ui.steps.appendChild(li);
    });
  }

  const MAX_COMBOS = 120;
  function renderCombos(targetId) {
    const pairs = E.parentPairsFor(targetId);
    ui.combosHead.textContent = `Pares que geram ${E.name(targetId)} (${pairs.length})`;
    ui.combos.replaceChildren();

    if (!pairs.length) {
      ui.combos.appendChild(Object.assign(document.createElement('p'), {
        className: 'note',
        textContent: 'Nenhum par de pais produz este pal — ele só é obtido capturando na natureza.',
      }));
      return;
    }

    // Tier mais baixo primeiro: combiRank alto = pal mais fraco/inicial, que
    // costuma ser o mais fácil de conseguir em quantidade.
    pairs.sort((x, y) => (P.ease(y.a) + P.ease(y.b)) - (P.ease(x.a) + P.ease(x.b)));

    for (const pair of pairs.slice(0, MAX_COMBOS)) {
      const row = document.createElement('div');
      row.className = 'combo-row';
      const left = document.createElement('span');
      left.append(E.name(pair.a), span('plus', '  +  '), E.name(pair.b));
      row.appendChild(left);
      if (E.isSpecial(pair.a, pair.b)) row.appendChild(span('tag-special', 'ESPECIAL'));
      ui.combos.appendChild(row);
    }
    if (pairs.length > MAX_COMBOS) {
      ui.combos.appendChild(Object.assign(document.createElement('p'), {
        className: 'note',
        textContent: `+${pairs.length - MAX_COMBOS} outros pares (mostrando os ${MAX_COMBOS} de tier mais baixo).`,
      }));
    }
  }

  // ---------- picker de parceiro ----------
  function openPicker(stepIndex) {
    pickerStep = stepIndex;
    const s = current.path.steps[stepIndex];
    ui.pickerSub.textContent =
      `${E.name(s.from)} + ? = ${E.name(s.to)} — ${s.partners.length} parceiros servem.`;
    ui.pickerFilter.value = '';
    ui.picker.hidden = false;
    fillPicker('');
    ui.pickerFilter.focus();
  }

  function fillPicker(filter) {
    const s = current.path.steps[pickerStep];
    const cur = choice[pickerStep] || s.partners[0];
    const q = filter.trim().toLowerCase();
    ui.pickerList.replaceChildren();

    for (const id of s.partners) {
      const pal = E.byId.get(id);
      if (q && !pal.name.toLowerCase().includes(q)) continue;
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      const label = document.createElement('span');
      label.textContent = pal.name;
      if (id === cur) label.className = 'is-current';
      btn.append(label, span('rank', pal.index > 0 ? '#' + pal.index : 'variante'));
      btn.addEventListener('click', () => {
        choice[pickerStep] = id;
        closePicker();
        render();
      });
      li.appendChild(btn);
      ui.pickerList.appendChild(li);
    }
  }

  function closePicker() { ui.picker.hidden = true; pickerStep = -1; }

  ui.pickerClose.addEventListener('click', closePicker);
  ui.pickerFilter.addEventListener('input', e => fillPicker(e.target.value));
  ui.picker.addEventListener('click', e => { if (e.target === ui.picker) closePicker(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !ui.picker.hidden) closePicker();
  });

  // ---------- busca ----------
  function run(seedText, targetText, pushHash) {
    const start = E.resolve(seedText);
    const targ = E.resolve(targetText);

    if (!start || !targ) {
      const bad = !start ? seedText : targetText;
      const alt = E.suggest(bad, 5).map(p => p.name);
      showError(
        `Não achei nenhum pal chamado <b>${escapeHtml(bad)}</b>.` +
        (alt.length ? ` Você quis dizer: ${alt.map(a => `<a data-pick="${escapeHtml(a)}">${escapeHtml(a)}</a>`).join(', ')}?` : '')
      );
      return;
    }

    const path = P.shortestPath(start, targ);
    if (!path) {
      showError(
        `Não existe caminho de <b>${escapeHtml(E.name(start))}</b> até ` +
        `<b>${escapeHtml(E.name(targ))}</b> partindo dessa semente. ` +
        `Tente outro pal inicial — ou capture o alvo direto.`
      );
      return;
    }

    clearError();
    current = { path };
    choice = {};
    // Normaliza os inputs para o nome canônico.
    ui.seed.value = E.name(start);
    ui.target.value = E.name(targ);
    if (pushHash) {
      location.hash = encodeURIComponent(E.name(start)) + '/' + encodeURIComponent(E.name(targ));
    }
    render();
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ---------- eventos ----------
  ui.form.addEventListener('submit', e => {
    e.preventDefault();
    run(ui.seed.value, ui.target.value, true);
  });

  ui.swap.addEventListener('click', () => {
    const a = ui.seed.value;
    ui.seed.value = ui.target.value;
    ui.target.value = a;
    if (ui.seed.value && ui.target.value) run(ui.seed.value, ui.target.value, true);
  });

  ui.msg.addEventListener('click', e => {
    const pick = e.target.getAttribute && e.target.getAttribute('data-pick');
    if (!pick) return;
    if (!E.resolve(ui.seed.value)) ui.seed.value = pick;
    else ui.target.value = pick;
    run(ui.seed.value, ui.target.value, true);
  });

  ui.empty.addEventListener('click', e => {
    const b = e.target.closest('button[data-seed]');
    if (!b) return;
    ui.seed.value = b.dataset.seed;
    ui.target.value = b.dataset.target;
    run(b.dataset.seed, b.dataset.target, true);
  });

  ui.copy.addEventListener('click', () => {
    const path = current.path;
    const lines = [`${E.name(path.start)} -> ${E.name(path.target)} (${path.steps.length} cruzamentos)`];
    path.steps.forEach((s, i) => {
      const partner = choice[i] || s.partners[0];
      lines.push(`${i + 1}. ${E.name(s.from)} + ${E.name(partner)} = ${E.name(s.to)}`);
    });
    const txt = lines.join('\n');
    const done = () => {
      ui.copy.textContent = 'Copiado!';
      setTimeout(() => { ui.copy.textContent = 'Copiar roteiro'; }, 1600);
    };
    if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done, () => fallbackCopy(txt, done));
    else fallbackCopy(txt, done);
  });

  function fallbackCopy(txt, done) {
    const ta = document.createElement('textarea');
    ta.value = txt;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } finally { ta.remove(); }
  }

  // ---------- deep link ----------
  function fromHash() {
    const h = location.hash.replace(/^#/, '');
    if (!h.includes('/')) return false;
    const [a, b] = h.split('/');
    if (!a || !b) return false;
    ui.seed.value = decodeURIComponent(a);
    ui.target.value = decodeURIComponent(b);
    run(ui.seed.value, ui.target.value, false);
    return true;
  }

  window.addEventListener('hashchange', fromHash);
  fromHash();
})(window);
