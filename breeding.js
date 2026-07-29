// Palworld breeding engine — reproduces palworld.gg's exact algorithm.
// Source data: data/pals-core.json (extracted from palworld.gg game data).
//
// Algorithm (verbatim from the site's client bundle):
//   1. Precompute Y[r] = breedable pal whose combiRank is closest to r,
//      tie-broken by higher combiPriority.
//   2. breed(a, b):
//        - if a special combo (a.id,b.id) exists (respecting gender gate) -> its child
//        - else if a.id === b.id -> same species
//        - else -> Y[(a.combiRank + b.combiRank + 1) >> 1]
'use strict';
const fs = require('fs');
const path = require('path');

const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'pals-core.json'), 'utf8'));
const PALS = DATA.pals;                 // [{id,name,index,combiRank,combiPriority}]
const SPECIAL = DATA.specialCombos;     // [{a,b,child,ga?,gb?}]

const byId = new Map(PALS.map(p => [p.id, p]));

// --- Y lookup: nearest combiRank, tie-break by combiPriority ------------------
const maxRank = Math.max(...PALS.map(p => p.combiRank));
const Y = new Array(maxRank + 1);
for (let r = 0; r <= maxRank; r++) {
  let best = null, bestDist = Infinity;
  for (const p of PALS) {
    const d = Math.abs(p.combiRank - r);
    if (d < bestDist || (d === bestDist && p.combiPriority > best.combiPriority)) {
      bestDist = d; best = p;
    }
  }
  Y[r] = best;
}

// --- special combo index ------------------------------------------------------
// key "a|b" -> list of {child, ga, gb}. Gender gate: ga/gb in {'M','F'} or undefined.
const specialIndex = new Map();
for (const c of SPECIAL) {
  for (const [a, b, ga, gb] of [[c.a, c.b, c.ga, c.gb], [c.b, c.a, c.gb, c.ga]]) {
    const k = a + '|' + b;
    if (!specialIndex.has(k)) specialIndex.set(k, []);
    specialIndex.get(k).push({ child: c.child, ga, gb });
  }
}

// Resolve offspring of parents (ids). genderA/genderB optional ('M'|'F').
// Returns child id (or array of possible child ids if a gender-gated combo
// exists and genders are unspecified).
function breed(aId, bId, genderA, genderB) {
  const a = byId.get(aId), b = byId.get(bId);
  if (!a || !b) throw new Error('unknown pal: ' + (a ? bId : aId));

  const combos = specialIndex.get(aId + '|' + bId);
  if (combos && combos.length) {
    const matches = combos.filter(c =>
      (!c.ga || !genderA || c.ga === genderA) &&
      (!c.gb || !genderB || c.gb === genderB));
    if (matches.length) {
      const kids = [...new Set(matches.map(m => m.child))];
      return kids.length === 1 ? kids[0] : kids; // gender-dependent -> array
    }
  }
  if (aId === bId) return aId;
  return Y[(a.combiRank + b.combiRank + 1) >> 1].id;
}

// Build the full tree: child id -> array of {a, b} unordered parent pairs.
function buildFullTree() {
  const tree = {};
  for (const p of PALS) tree[p.id] = [];
  for (let i = 0; i < PALS.length; i++) {
    for (let j = i; j < PALS.length; j++) {
      const res = breed(PALS[i].id, PALS[j].id);
      const kids = Array.isArray(res) ? res : [res];
      for (const child of kids) {
        (tree[child] || (tree[child] = [])).push({ a: PALS[i].id, b: PALS[j].id });
      }
    }
  }
  return tree;
}

module.exports = { PALS, SPECIAL, byId, breed, buildFullTree, name: id => (byId.get(id) || {}).name || id };

// CLI: `node breeding.js Lamball Cattiva`  or  `node breeding.js --tree`
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args[0] === '--tree') {
    const tree = buildFullTree();
    const total = Object.values(tree).reduce((n, a) => n + a.length, 0);
    fs.writeFileSync(path.join(__dirname, 'data', 'all-combinations.json'), JSON.stringify(tree));
    console.log('Wrote data/all-combinations.json —', Object.keys(tree).length, 'children,', total, 'parent-pairs');
  } else if (args.length === 2) {
    const find = n => (byId.get(n) ? n : (PALS.find(p => p.name.toLowerCase() === n.toLowerCase()) || {}).id);
    const a = find(args[0]), b = find(args[1]);
    const res = breed(a, b);
    const show = x => `${module.exports.name(x)} (${x})`;
    console.log(`${show(a)} + ${show(b)} = ` + (Array.isArray(res) ? res.map(show).join(' | ') : show(res)));
  } else {
    console.log('usage: node breeding.js <ParentA> <ParentB>   |   node breeding.js --tree');
  }
}
