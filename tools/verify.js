// Roda os scripts do browser num shim de `window` e confere o resultado contra
// o engine original (breeding.js). Uso: node tools/verify.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const ref = require(path.join(ROOT, 'breeding.js'));

// --- carrega os scripts do browser num contexto isolado -----------------------
const sandbox = { console };
sandbox.window = sandbox;
vm.createContext(sandbox);
for (const f of ['pal-data.js', 'engine.js', 'pathfinder.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'web', f), 'utf8'), sandbox, { filename: f });
}
const E = sandbox.PalEngine;
const P = sandbox.PalPath;

let fails = 0;
const check = (ok, label) => { if (!ok) { fails++; console.log('  FALHOU: ' + label); } };

// --- 1. breed() idêntico para todos os 44.253 pares ---------------------------
const norm = r => (Array.isArray(r) ? r.slice().sort().join('|') : r);
let pairs = 0, mismatch = 0;
for (let i = 0; i < ref.PALS.length; i++) {
  for (let j = i; j < ref.PALS.length; j++) {
    const a = ref.PALS[i].id, b = ref.PALS[j].id;
    pairs++;
    if (norm(E.breed(a, b)) !== norm(ref.breed(a, b))) {
      if (mismatch++ < 5) console.log(`  divergiu: ${a} + ${b}`);
    }
  }
}
check(mismatch === 0, `${mismatch} divergências em ${pairs} pares`);
console.log(`breed(): ${pairs} pares conferidos, ${mismatch} divergências`);

// --- 2. resolve() ------------------------------------------------------------
check(E.resolve('Lamball') === 'sheepball', 'resolve nome exato');
check(E.resolve('lamball') === 'sheepball', 'resolve case-insensitive');
check(E.resolve('sheepball') === 'sheepball', 'resolve por id');
check(E.resolve('Anub') === E.resolve('Anubis'), 'resolve por prefixo');
check(E.resolve('zzzz') === null, 'resolve inexistente -> null');
check(E.resolve('') === null, 'resolve vazio -> null');
console.log('resolve(): ok');

// --- 3. shortestPath: cada passo tem que bater com breed() --------------------
const samples = [
  ['Lamball', 'Anubis'], ['Cattiva', 'Jetragon'], ['Foxparks', 'Frostallion'],
  ['Chikipi', 'Paladius'], ['Lamball', 'Lamball'], ['Depresso', 'Necromus'],
  ['Jetragon', 'Lamball'], ['Cattiva', 'Blazamut'], ['Chikipi', 'Shadowbeak'],
];
for (const [sn, tn] of samples) {
  const s = E.resolve(sn), t = E.resolve(tn);
  const r = P.shortestPath(s, t);
  if (!r) { console.log(`  ${sn} -> ${tn}: SEM CAMINHO`); continue; }

  let hand = s;
  r.steps.forEach((step, i) => {
    check(step.from === hand, `${sn}->${tn} passo ${i + 1}: encadeamento quebrado`);
    // TODO parceiro listado tem que de fato produzir o filho
    for (const p of step.partners) {
      const out = ref.breed(step.from, p);
      const kids = Array.isArray(out) ? out : [out];
      check(kids.includes(step.to), `${sn}->${tn} passo ${i + 1}: ${p} não gera ${step.to}`);
    }
    hand = step.to;
  });
  check(hand === t, `${sn}->${tn}: não terminou no alvo`);
  console.log(`  ${ref.name(s)} -> ${ref.name(t)}: ${r.steps.length} passo(s)` +
    (r.steps.length ? '  [' + r.steps.map(x => ref.name(x.to)).join(' -> ') + ']' : ''));
}

// --- 4. alcançabilidade geral a partir de uma semente comum -------------------
const seed = E.resolve('Lamball');
let reach = 0, unreachable = [];
for (const p of E.PALS) {
  const r = P.shortestPath(seed, p.id);
  if (r) reach++; else unreachable.push(p.name);
}
console.log(`alcance de Lamball: ${reach}/${E.PALS.length} pals` +
  (unreachable.length ? ` (inalcançáveis: ${unreachable.slice(0, 8).join(', ')}${unreachable.length > 8 ? '…' : ''})` : ''));

// --- 5. parentPairsFor -------------------------------------------------------
const t0 = Date.now();
const anubis = E.parentPairsFor(E.resolve('Anubis'));
console.log(`parentPairsFor(Anubis): ${anubis.length} pares em ${Date.now() - t0}ms`);
for (const pr of anubis.slice(0, 3)) {
  const out = ref.breed(pr.a, pr.b);
  const kids = Array.isArray(out) ? out : [out];
  check(kids.includes(E.resolve('Anubis')), `par ${pr.a}+${pr.b} não gera Anubis`);
}

// --- 6. suggest(): tolerância a erro de digitação ----------------------------
const typos = [['Lambaaall', 'Lamball'], ['Anubs', 'Anubis'], ['jetragn', 'Jetragon'],
               ['Frostalion', 'Frostallion'], ['Cativa', 'Cattiva']];
for (const [typo, esperado] of typos) {
  const got = E.suggest(typo, 4).map(p => p.name);
  check(got[0] === esperado, `suggest("${typo}") deu [${got}], esperava ${esperado}`);
}
check(E.suggest('xyzqwk', 4).length === 0, 'suggest sem match deve vir vazio');
console.log('suggest(): ok — tolera erro de digitação');

console.log(fails === 0 ? '\nTUDO OK' : `\n${fails} FALHA(S)`);
process.exit(fails === 0 ? 0 : 1);
