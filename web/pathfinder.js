// Menor caminho de cruzamentos de um Pal semente até um Pal alvo.
//
// Modelo: você mantém UM pal "na mão" (começando pela semente) e cruza ele com
// qualquer parceiro para obter o filho, que passa a ser o novo pal na mão.
// Isso é um BFS no grafo dirigido  X --(parceiro Y)--> breed(X,Y).
//
// Duas fases, porque existem vários caminhos de mesmo tamanho e a ordem de
// descoberta do BFS escolheria um qualquer:
//   1. BFS marca a profundidade de cada pal e guarda TODAS as arestas de nível
//      (from em depth k -> child em depth k+1), com os parceiros de cada uma.
//   2. Reconstrução de trás pra frente escolhendo, a cada passo, o antecessor
//      cujo melhor parceiro é o mais fácil de conseguir.
(function (global) {
  'use strict';

  const { PALS, byId, breed } = global.PalEngine;

  // Heurística de "facilidade": combiRank alto = tier baixo = pal comum.
  const ease = id => (byId.get(id) || { combiRank: 0 }).combiRank;

  // Parceiros ordenados do mais fácil pro mais difícil.
  function rankPartners(ids) {
    return ids.slice().sort((x, y) => ease(y) - ease(x));
  }

  // Para o pal X na mão: filho -> lista de parceiros que o produzem.
  function transitions(xId) {
    const m = new Map();
    for (const y of PALS) {
      const r = breed(xId, y.id);
      const kids = Array.isArray(r) ? r : [r];
      for (const child of kids) {
        if (child === xId) continue; // não avança
        if (!m.has(child)) m.set(child, []);
        m.get(child).push(y.id);
      }
    }
    return m;
  }

  function shortestPath(startId, targetId) {
    if (!byId.has(startId) || !byId.has(targetId)) throw new Error('pal desconhecido');
    if (startId === targetId) return { steps: [], start: startId, target: targetId };

    const depth = new Map([[startId, 0]]);
    // child -> Map(from -> partners[]), apenas arestas que avançam um nível.
    const preds = new Map();
    const q = [startId];
    let head = 0;
    let targetDepth = Infinity;

    while (head < q.length) {
      const x = q[head++];
      const dx = depth.get(x);
      if (dx >= targetDepth) break; // já achamos o alvo num nível anterior

      for (const [child, partners] of transitions(x)) {
        const known = depth.get(child);
        if (known === undefined) {
          depth.set(child, dx + 1);
          preds.set(child, new Map([[x, partners]]));
          if (child === targetId) targetDepth = dx + 1;
          else q.push(child);
        } else if (known === dx + 1) {
          preds.get(child).set(x, partners); // caminho alternativo de mesmo tamanho
        }
      }
    }

    if (!depth.has(targetId)) return null;

    // Fase 2: volta do alvo até a semente pegando o antecessor mais conveniente.
    const steps = [];
    let cur = targetId;
    while (cur !== startId) {
      const options = preds.get(cur);
      let bestFrom = null;
      let bestPartners = null;
      let bestScore = -Infinity;
      for (const [from, partners] of options) {
        const score = Math.max(...partners.map(ease));
        if (score > bestScore) {
          bestScore = score;
          bestFrom = from;
          bestPartners = partners;
        }
      }
      steps.unshift({ from: bestFrom, partners: rankPartners(bestPartners), to: cur });
      cur = bestFrom;
    }

    return { steps, start: startId, target: targetId };
  }

  global.PalPath = { shortestPath, rankPartners, transitions, ease };
})(window);
