// Gera web/pal-data.js a partir de data/pals-core.json.
// Emitimos um script clássico (window.PAL_DATA = ...) em vez de deixar o site
// dar fetch no JSON, para que index.html funcione abrindo direto pelo file://
// (fetch/ES-modules são bloqueados por CORS nesse protocolo).
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'data', 'pals-core.json');
const OUT = path.join(ROOT, 'web', 'pal-data.js');

const data = JSON.parse(fs.readFileSync(SRC, 'utf8'));

// Só o que o engine precisa — mantém o bundle enxuto.
// Nomes vêm da extração com espaço sobrando em alguns casos ("Tetroise ").
const pals = data.pals.map(p => ({
  id: p.id,
  name: p.name.replace(/\s+/g, ' ').trim(),
  index: p.index,
  combiRank: p.combiRank,
  combiPriority: p.combiPriority,
}));
const specialCombos = data.specialCombos.map(c => {
  const o = { a: c.a, b: c.b, child: c.child };
  if (c.ga) o.ga = c.ga;
  if (c.gb) o.gb = c.gb;
  return o;
});

const body = JSON.stringify({ pals, specialCombos });
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `// GERADO por tools/build-data.js — nao edite a mao.\nwindow.PAL_DATA = ${body};\n`);

console.log(
  `Escrito ${path.relative(ROOT, OUT)} — ${pals.length} pals, ` +
  `${specialCombos.length} combos especiais, ${(body.length / 1024).toFixed(1)} KB`
);
