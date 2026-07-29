// Shortest breeding path from a starting Pal to a target Pal.
// BFS over pals: from the pal in hand (X), breeding with any partner Y yields
// breed(X,Y); we seek the fewest breeding steps from start to target, keeping
// the start pal as the seed of the lineage.
'use strict';
const { PALS, byId, breed, name } = require('./breeding.js');

const resolve = n => byId.get(n) ? n
  : (PALS.find(p => p.name.toLowerCase() === n.toLowerCase())
     || PALS.find(p => p.name.toLowerCase().includes(n.toLowerCase())) || {}).id;

// For a pal in hand X, map every reachable child -> list of partners achieving it.
function transitions(xId) {
  const m = new Map();
  for (const y of PALS) {
    const r = breed(xId, y.id);
    for (const child of (Array.isArray(r) ? r : [r])) {
      if (child === xId) continue;            // no progress
      if (!m.has(child)) m.set(child, []);
      m.get(child).push(y.id);
    }
  }
  return m;
}

function shortestPath(startName, targetName) {
  const start = resolve(startName), target = resolve(targetName);
  if (!start || !target) throw new Error('unknown pal');
  if (start === target) return { steps: [], start, target };

  const prev = new Map();          // child -> { from, partners }
  const q = [start];
  const seen = new Set([start]);
  while (q.length) {
    const x = q.shift();
    const tr = transitions(x);
    for (const [child, partners] of tr) {
      if (seen.has(child)) continue;
      seen.add(child);
      prev.set(child, { from: x, partners });
      if (child === target) { q.length = 0; break; }
      q.push(child);
    }
  }
  if (!prev.has(target)) return null;

  const steps = [];
  let cur = target;
  while (cur !== start) {
    const { from, partners } = prev.get(cur);
    steps.unshift({ from, partner: partners, to: cur });
    cur = from;
  }
  return { steps, start, target };
}

// Rank a partner list: easiest-to-obtain first (heuristic: higher combiRank =
// more common/lower-tier; also surface how many partners work).
function rankPartners(ids) {
  return ids
    .map(id => byId.get(id))
    .sort((a, b) => b.combiRank - a.combiRank)
    .map(p => p.name);
}

if (require.main === module) {
  const [a, b] = process.argv.slice(2);
  const res = shortestPath(a || 'Bellanoir Libero', b || 'Daedream');
  if (!res) { console.log('No path found.'); process.exit(0); }
  console.log(`\nMenor caminho: ${name(res.start)} -> ${name(res.target)}  (${res.steps.length} cruzamento(s))\n`);
  let hand = res.start;
  res.steps.forEach((s, i) => {
    const parts = rankPartners(s.partner);
    const shown = parts.slice(0, 6).join(', ') + (parts.length > 6 ? `, +${parts.length - 6}` : '');
    console.log(`Passo ${i + 1}: ${name(s.from)}  +  [${shown}]  =  ${name(s.to)}`);
    hand = s.to;
  });
  console.log('');
}
