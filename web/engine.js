// Engine de breeding do Palworld — porta pro browser de ../breeding.js.
// Algoritmo (idêntico ao do palworld.gg):
//   1. Y[r] = pal cujo combiRank é o mais próximo de r, desempate por combiPriority.
//   2. breed(a,b): combo especial > mesma espécie > Y[(rankA + rankB + 1) >> 1]
(function (global) {
  'use strict';

  const DATA = global.PAL_DATA;
  if (!DATA) throw new Error('pal-data.js precisa ser carregado antes de engine.js');

  const PALS = DATA.pals;
  const SPECIAL = DATA.specialCombos;
  const byId = new Map(PALS.map(p => [p.id, p]));

  // --- tabela Y: rank -> pal mais próximo -------------------------------------
  const maxRank = PALS.reduce((m, p) => Math.max(m, p.combiRank), 0);
  const Y = new Array(maxRank + 1);
  for (let r = 0; r <= maxRank; r++) {
    let best = null;
    let bestDist = Infinity;
    for (const p of PALS) {
      const d = Math.abs(p.combiRank - r);
      if (d < bestDist || (d === bestDist && p.combiPriority > best.combiPriority)) {
        bestDist = d;
        best = p;
      }
    }
    Y[r] = best;
  }

  // --- índice de combos especiais ---------------------------------------------
  // "a|b" -> [{child, ga, gb}]. ga/gb são o gênero exigido ('M'|'F') ou undefined.
  const specialIndex = new Map();
  for (const c of SPECIAL) {
    for (const [a, b, ga, gb] of [[c.a, c.b, c.ga, c.gb], [c.b, c.a, c.gb, c.ga]]) {
      const k = a + '|' + b;
      if (!specialIndex.has(k)) specialIndex.set(k, []);
      specialIndex.get(k).push({ child: c.child, ga, gb });
    }
  }

  // Filho de aId + bId. Retorna um id, ou um array de ids quando o resultado
  // depende do gênero e os gêneros não foram informados.
  function breed(aId, bId, genderA, genderB) {
    const a = byId.get(aId);
    const b = byId.get(bId);
    if (!a || !b) throw new Error('pal desconhecido: ' + (a ? bId : aId));

    const combos = specialIndex.get(aId + '|' + bId);
    if (combos && combos.length) {
      const matches = combos.filter(c =>
        (!c.ga || !genderA || c.ga === genderA) &&
        (!c.gb || !genderB || c.gb === genderB));
      if (matches.length) {
        const kids = [...new Set(matches.map(m => m.child))];
        return kids.length === 1 ? kids[0] : kids;
      }
    }
    if (aId === bId) return aId;
    return Y[(a.combiRank + b.combiRank + 1) >> 1].id;
  }

  function isSpecial(aId, bId) {
    return specialIndex.has(aId + '|' + bId);
  }

  const name = id => (byId.get(id) || {}).name || id;

  // Resolve texto digitado -> id. Exato por id, exato por nome, prefixo, substring.
  function resolve(text) {
    if (!text) return null;
    const q = String(text).trim().toLowerCase();
    if (!q) return null;
    if (byId.has(q)) return q;
    let hit = PALS.find(p => p.name.toLowerCase() === q);
    if (hit) return hit.id;
    hit = PALS.find(p => p.name.toLowerCase().startsWith(q));
    if (hit) return hit.id;
    hit = PALS.find(p => p.name.toLowerCase().includes(q));
    return hit ? hit.id : null;
  }

  // Distância de edição, limitada: se passar de `max` devolve max + 1.
  function editDistance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      let rowMin = i;
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(
          prev[j] + 1,
          cur[j - 1] + 1,
          prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
        );
        if (cur[j] < rowMin) rowMin = cur[j];
      }
      if (rowMin > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }

  // Sugestões para erro de digitação: prefixo > substring > distância de edição.
  function suggest(text, limit = 8) {
    const q = String(text || '').trim().toLowerCase();
    if (!q) return [];
    const starts = [];
    const contains = [];
    for (const p of PALS) {
      const n = p.name.toLowerCase();
      if (n.startsWith(q)) starts.push(p);
      else if (n.includes(q)) contains.push(p);
    }
    const hits = starts.concat(contains);
    if (hits.length) return hits.slice(0, limit);

    // Nada casou literalmente — cai para o mais parecido.
    const max = Math.max(2, Math.floor(q.length / 3));
    return PALS
      .map(p => ({ p, d: editDistance(q, p.name.toLowerCase(), max) }))
      .filter(x => x.d <= max)
      .sort((x, y) => x.d - y.d || y.p.combiRank - x.p.combiRank)
      .slice(0, limit)
      .map(x => x.p);
  }

  // Todos os pares (não ordenados) de pais que produzem childId.
  function parentPairsFor(childId) {
    const out = [];
    for (let i = 0; i < PALS.length; i++) {
      for (let j = i; j < PALS.length; j++) {
        const r = breed(PALS[i].id, PALS[j].id);
        const kids = Array.isArray(r) ? r : [r];
        if (kids.indexOf(childId) !== -1) out.push({ a: PALS[i].id, b: PALS[j].id });
      }
    }
    return out;
  }

  global.PalEngine = { PALS, SPECIAL, byId, breed, isSpecial, name, resolve, suggest, parentPairsFor };
})(window);
