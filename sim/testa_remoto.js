// SPDX-License-Identifier: GPL-3.0-only
// O protocolo do site do tablet contra o firmware do FM-1 no simulador: ./sim_fm1.sh && node sim/testa_remoto.js
const { Fm1, P, T } = require('../docs/remote/fm1.js'), simula = require('./fm1_sim.js');
const f = new Fm1(), espera = (ms) => new Promise((r) => setTimeout(r, ms));
let perde = 0, ruins = 0, n = 0, med = null;
const ok = (nome, c) => { n++; if (!c) ruins++; console.log((c ? '  ok ' : 'FALHOU ') + nome); };
const s = simula((b) => f.recebe(b));
const envia = (b) => { if (perde && Math.random() < perde) return; s.envia(b); };
f.on('medidor', (m) => { med = m; });
(async () => {
  await espera(300);
  ok('liga', await f.liga(envia));
  console.log('    ' + f.info.nome + ': ' + f.pads.map((p) => p ? p.nome : '-').join(', '));
  ok('8 pads', f.pads.filter(Boolean).length === 8);
  const org = f.pads.findIndex((p) => p.tipo === T.ORGAN), fm = f.pads.findIndex((p) => p.tipo === T.FM), st = f.pads.findIndex((p) => p.tipo === T.STRINGS), sy = f.pads.findIndex((p) => p.tipo === T.SYNTH);
  const orgs = f.pads.filter((p) => p.tipo === T.ORGAN).map((p) => p.i);
  f.poe(P.MAIN, org); f.poe(P.LAYER, st); await espera(150);
  ok('timbre e camada', f.v[P.MAIN] === org && f.v[P.LAYER] === st);
  for (let i = 0; i <= 100; i++) { f.poe(P.VOL1, i); f.poe(P.TONE + org, 100 - i); if (i % 10 === 0) await espera(5); }
  f.poe(P.VOL1, 33); f.poe(P.SALA, 77); f.poe(P.TOQUE, 2); f.poe(P.TOM, 17); f.poe(P.OIT1, 3); f.poe(P.LESLIE, 1); f.poe(P.MASTER, 40);
  await espera(800);
  ok('ajustes', f.v[P.VOL1] === 33 && f.v[P.TONE + org] === 0 && f.v[P.SALA] === 77 && f.v[P.TOQUE] === 2 && f.v[P.TOM] === 17 && f.v[P.OIT1] === 3 && f.v[P.LESLIE] === 1 && f.v[P.MASTER] === 40);
  s.cmd('turn K3 2'); s.cmd('tap OCT-'); await espera(1000);
  ok('o que se mexe no aparelho aparece', f.v[P.OIT1] === 2);
  s.cmd('master 3900'); await espera(500);
  ok('girar o MASTER devolve o volume a ele', f.v[P.MASTER] === 127 && f.pot > 90);
  if (orgs.length > 1) { f.poe(P.LAYER, orgs.find((i) => i !== org)); await espera(200); ok('dois orgaos: recusa a camada', f.v[P.LAYER] === st); }
  f.muda(org, 0, [3]); await espera(120);
  let p = await f.lePrm(org, 0);
  ok('drawbar', p[0] === 3 && f.patDirty >> org & 1);
  ok('valor invalido e recusado', (await f.pede(7, [org, 0, 0, 0, 9]))[0] === 1 && (await f.lePrm(org, 0))[0] === 3);
  ok('NaN nas strings e recusado', (await f.pede(7, [st, 0, 0, 0, 0, 0, 0, 12, 0, 7, 15]))[0] === 1);
  ok('fora do timbre e recusado', (await f.pede(7, [org, 19, 0, 0, 0, 0, 0]))[0] === 1 && (await f.pede(7, [90, 0, 0, 0, 0]))[0] === 1);
  s.cmd('midi 90 3C 64'); s.cmd('midi 90 43 64'); await espera(400);
  ok('medidor com nota', med.a > 0 && med.notas > 0);
  f.muda(fm, 16, [80]); f.muda(sy, 32, [100]); f.muda(st, 8, new Uint8Array(new Float32Array([2.5]).buffer)); await espera(300);
  ok('parametros de DX, synth e strings', (await f.lePrm(fm, 0))[16] === 80 && (await f.lePrm(sy, 0))[32] === 100 && new Float32Array((await f.lePrm(st, 0)).buffer)[2] === 2.5);
  s.cmd('midi 80 3C 00'); s.cmd('midi 80 43 00');
  ok('guarda o som', await f.acao(2, org) && (f.patHas >> org & 1) && !(f.patDirty >> org & 1));
  s.cmd('wait 6000'); s.cmd('reboot'); await espera(600);
  ok('depois de desligar, o som guardado volta', (await f.lePrm(org, 0))[0] === 3 && (await f.lePrm(fm, 0))[16] === f.fab[fm][16]);
  ok('volta ao original', await f.acao(3, org) && f.prm[org][0] === f.fab[org][0] && !(f.patHas >> org & 1));
  const v = { vol1: 70, vol2: 50, rev1: 25, rev2: 30, rel: 40, sala: 60, toque: 1, leslie: 0, oit1: 2, oit2: 1, tom: 14, tone1: 55, tone2: 45, fx1: 35, fx2: 20 };
  ok('cena', await f.cena({ main: fm, layer: org, v }) && f.v[P.MAIN] === fm && f.v[P.LAYER] === org && f.v[P.VOL1] === 70 && f.v[P.TONE + org] === 45 && f.v[P.OIT2] === 1 && f.v[P.TOM] === 14);
  ok('cena que troca timbre e camada', await f.cena({ main: org, layer: fm, v }) && f.v[P.MAIN] === org && f.v[P.LAYER] === fm);
  ok('cena sem camada', await f.cena({ main: org, layer: -1, v }) && f.v[P.LAYER] === 127);
  if (orgs.length > 1) ok('cena impossivel avisa', !(await f.cena({ main: orgs[0], layer: orgs[1], v })));
  ok('guarda e desfaz os ajustes', await f.acao(0, 0) && (f.has >> f.v[P.MAIN] & 1) && await f.acao(1, 0) && !(f.has >> f.v[P.MAIN] & 1));
  perde = 0.3;                               /* 30 % das mensagens somem */
  for (let i = 0; i <= 60; i++) { f.poe(P.VOL1, i); await espera(4); }
  await espera(3500);
  ok('com perda de mensagens chega ao valor final', f.pronto && f.v[P.VOL1] === 60 && (perde = 0, (await f.pede(2))[2] === 60));
  let caiu = false;
  f.on('desligado', () => { caiu = true; });
  perde = 1; await espera(5000);
  ok('cabo solto: avisa', caiu && !f.pronto);
  s.fim();
  console.log(ruins ? `${ruins} de ${n} falharam` : `tudo certo (${n})`);
  process.exit(ruins ? 1 : 0);
})();
