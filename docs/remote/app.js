/* SPDX-License-Identifier: GPL-3.0-only */
/* Stage 37 Remote: as telas. A conversa com o aparelho esta em fm1.js. */
(function () {
  'use strict';
  const { Fm1, P, T, NADA } = window.FM1, { el, fader, seg, passo } = window.Ctl, $ = (id) => document.getElementById(id);
  const f = new Fm1();
  const FXN = ['Sem efeito', 'Chorus', 'Tremolo', 'Leslie', 'Abertura', 'Ambiência', 'Shimmer'], FXD = [50, 45, 35, 0, 50, 60, 60];
  const sinal = (v) => (v > 0 ? '+' : '') + v;
  const guarda = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const le = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  let demo = null, midi = null, porta = null, ligando = false, aba = 'palco';

  let avT;
  function aviso(t, desfaz) {
    const a = $('aviso'), b = a.lastElementChild;
    a.firstElementChild.textContent = t;
    b.hidden = !desfaz;
    b.onclick = () => { a.classList.remove('on'); desfaz(); };
    a.classList.add('on');
    clearTimeout(avT);
    avT = setTimeout(() => a.classList.remove('on'), desfaz ? 7000 : 3200);
  }
  function pergunta(tit, valor, botao = 'Guardar') {
    return new Promise((ok) => {
      const d = $('dlg');
      $('dlg_t').textContent = tit; $('dlg_i').value = valor; $('dlg_s').textContent = botao; d.returnValue = '';
      d.onclose = () => ok(d.returnValue === 'sim' ? $('dlg_i').value.trim() : null);
      $('dlg_i').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); d.close('sim'); } };
      d.showModal(); $('dlg_i').select();
    });
  }

  /* ---------------------------------------------------------------- conexao */
  const NOME = /stage ?37|fm-?1|erik ?37/i;      /* ERIK37: o macOS guarda o nome do firmware que o aparelho tinha antes */
  function tela() {
    const on = f.pronto, c = $('conexao');
    c.dataset.e = on ? (demo ? 'demo' : 'on') : 'off';
    c.lastElementChild.textContent = on ? (demo ? 'Demonstração' : 'FM-1 ligado') : ligando ? 'Conectando…' : 'Conectar';
    $('medidas').hidden = !on;
    $('vazio').hidden = on;
    $('vz_liga').disabled = ligando;
  }
  const diz = (t, instala) => { $('vz_txt').textContent = t; $('vz_instala').hidden = !instala; };
  async function conecta(quieto) {
    if (ligando || (f.pronto && !demo)) return;
    if (!navigator.requestMIDIAccess) { diz('Este navegador não fala com o FM-1. Abra esta página no Chrome do tablet Android ou no Chrome do computador.'); return; }
    ligando = true; tela();
    try {
      if (!midi) {
        midi = await navigator.requestMIDIAccess({ sysex: true });
        midi.onstatechange = (e) => {
          if (e.port.state === 'disconnected') { if (porta && (e.port === porta.i || e.port === porta.o)) f.desliga(); } else if (!f.pronto && NOME.test(e.port.name || '')) setTimeout(() => conecta(true), 400);
        };
      }
      const ins = [...midi.inputs.values()].filter((p) => p.state === 'connected' && NOME.test(p.name || '')), outs = [...midi.outputs.values()].filter((p) => p.state === 'connected' && NOME.test(p.name || ''));
      if (!ins.length || !outs.length) { if (!quieto) diz('Não achei o FM-1. Confira se o cabo transmite dados (não só carga), se o FM-1 está ligado e toque em Conectar de novo.'); return; }
      if (demo) { demo.fim(); demo = null; f.desliga(); }
      for (const i of ins) {
        const o = outs.find((x) => x.name === i.name) || outs[0];
        await i.open(); await o.open();
        porta = { i, o };
        i.onmidimessage = (e) => { if (e.data[0] === 0xF0) f.recebe(e.data); };
        if (await f.liga((b) => o.send(b))) return;
        i.onmidimessage = null;
      }
      porta = null;
      diz('O FM-1 está ligado, mas o firmware dele ainda não conversa com este site. Instale a versão nova pelo montador, usando o cabo USB.', true);
    } catch (e) {
      midi = null;
      if (!quieto) diz('O navegador bloqueou o acesso ao FM-1. Toque no cadeado ao lado do endereço, permita dispositivos MIDI e tente de novo.');
    } finally { ligando = false; tela(); }
  }
  function abreDemo() { demo = window.Demo((b) => f.recebe(b)); const d = demo; f.liga((b) => d.envia(b)).then(tela); }
  f.on('ligado', () => { edita = -1; tela(); monta(); acorda(); });
  f.on('desligado', () => { porta = null; if (demo) { demo.fim(); demo = null; } diz('A ligação com o FM-1 caiu. O som continua com os últimos ajustes. Confira o cabo: a conexão volta sozinha.'); tela(); if (midi) setTimeout(() => conecta(true), 1000); });
  $('conexao').onclick = () => { if (demo) { f.desliga(); diz('Ligue o FM-1 ao tablet pelo cabo USB e toque em Conectar.'); } else if (!f.pronto) conecta(); else aviso('FM-1 ligado: ' + f.info.nome); };
  $('vz_liga').onclick = () => conecta();
  $('vz_demo').onclick = abreDemo;
  $('silencio').onclick = () => { f.poe(P.OFF, 0); };

  let trava = null;
  async function acorda() {                  /* a tela do tablet nao apaga no meio da musica */
    if (!le('s37r.acesa', true) || !navigator.wakeLock || trava || document.hidden) return;
    try { trava = await navigator.wakeLock.request('screen'); trava.onrelease = () => { trava = null; }; } catch (e) { /* bateria fraca: o sistema nega */ }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && f.pronto) acorda(); });

  /* ---------------------------------------------------------------- palco */
  const c = {}, main = () => f.v[P.MAIN], cam = () => f.v[P.LAYER];
  const bp = [], bc = [];
  for (let i = 0; i < 8; i++) {
    const mk = (onde, arr, click) => { const b = el('button'), n = el('span'), s = el('small'), m = el('i', 'nivel'); b.append(n, s, m); b.onclick = click; onde.append(b); arr.push({ b, n, s, m }); };
    mk($('pads'), bp, () => f.poe(P.MAIN, i));
    mk($('camadas'), bc, () => {
      if (cam() === i) f.poe(P.LAYER, NADA);
      else if (f.pads[i].tipo === T.ORGAN && f.pads[main()].tipo === T.ORGAN) aviso('Só um órgão por vez: escolha outra camada.');
      else f.poe(P.LAYER, i);
    });
  }
  const mk = (id, onde, o) => { const x = fader(o); $(onde).append(x.e); c[id] = x; };
  mk('v1', 'f1', { nome: 'Volume', padrao: 85, muda: (v) => f.poe(P.VOL1, v) });
  mk('t1', 'f1', { nome: 'Cutoff', padrao: 50, muda: (v) => f.poe(P.TONE + main(), v) });
  mk('r1', 'f1', { nome: 'Reverb', padrao: 30, muda: (v) => f.poe(P.REV1, v) });
  mk('x1', 'f1', { nome: 'Efeito', muda: (v) => f.poe(P.FX + main(), v) });
  mk('rl', 'f1', { nome: 'Release', padrao: 25, muda: (v) => f.poe(P.REL, v) });
  mk('v2', 'f2', { nome: 'Volume', padrao: 60, muda: (v) => f.poe(P.VOL2, v) });
  mk('t2', 'f2', { nome: 'Cutoff', padrao: 50, muda: (v) => f.poe(P.TONE + cam(), v) });
  mk('r2', 'f2', { nome: 'Reverb', padrao: 30, muda: (v) => f.poe(P.REV2, v) });
  mk('x2', 'f2', { nome: 'Efeito', muda: (v) => f.poe(P.FX + cam(), v) });
  mk('ms', 'f3', { nome: 'Master', muda: (v) => f.poe(P.MASTER, v) });
  const lim = (v, a, b) => Math.max(a, Math.min(b, v)), anda = (id, d, b) => f.poe(id, lim(f.v[id] + d, 0, b));
  c.o1 = passo('Oitava do timbre', () => anda(P.OIT1, -1, 4), () => anda(P.OIT1, 1, 4));
  c.o2 = passo('Oitava da camada', () => anda(P.OIT2, -1, 4), () => anda(P.OIT2, 1, 4));
  c.tom = passo('Tom', () => anda(P.TOM, -1, 24), () => anda(P.TOM, 1, 24));
  c.les = seg([[0, 'Leslie lento'], [1, 'Leslie rápido']], (v) => f.poe(P.LESLIE, v));
  $('passos').append(c.o1.e, c.o2.e, c.tom.e, c.les.e);

  function monta() {                         /* os nomes dos pads: so mudam quando liga */
    f.pads.forEach((p, i) => [bp, bc].forEach((a) => { const x = a[i]; x.n.textContent = p ? p.nome : 'Vazio'; x.s.textContent = p ? p.sub : ''; x.b.disabled = !p; x.b.classList.toggle('vago', !p); }));
    $('bk_lista').replaceChildren(...f.pads.map((p, i) => { const d = el('div'); d.append(el('b', '', `${i + 1}. ${p ? p.nome : 'Vazio'}`), el('small', '', p ? p.sub : 'Posição livre')); return d; }));
    pinta(); listaCenas(); ajustes(); editor();
  }
  let ag = 0;
  f.on('estado', () => { if (!ag) ag = requestAnimationFrame(() => { ag = 0; if (f.pronto) pinta(); }); });
  function pinta() {
    if (!f.v) return;
    const v = f.v, m = main(), l = cam(), pm = f.pads[m], pl = l < 8 ? f.pads[l] : null;
    bp.forEach((x, i) => { x.b.classList.toggle('on', i === m); x.b.setAttribute('aria-pressed', i === m); });
    bc.forEach((x, i) => { x.b.classList.toggle('on', i === l); x.b.setAttribute('aria-pressed', i === l); x.b.disabled = !f.pads[i] || i === m; x.b.classList.toggle('vago', !f.pads[i] || i === m); });
    $('n1').textContent = pm ? pm.nome : ''; $('n2').textContent = pl ? pl.nome : 'desligada';
    $('g2').classList.toggle('morto', !pl);
    c.v1.poe(v[P.VOL1]); c.t1.poe(v[P.TONE + m]); c.r1.poe(v[P.REV1]); c.x1.poe(v[P.FX + m]); c.rl.poe(v[P.REL]);
    c.v2.poe(v[P.VOL2]); c.r2.poe(v[P.REV2]); c.t2.poe(pl ? v[P.TONE + l] : 50); c.x2.poe(pl ? v[P.FX + l] : 0);
    c.x1.nome(FXN[pm ? pm.fx : 0]); c.x1.off(!pm || !pm.fx); c.x2.nome(FXN[pl ? pl.fx : 0]); c.x2.off(!pl || !pl.fx);
    c.rl.off(!((pm && pm.tipo === T.PIANO) || (pl && pl.tipo === T.PIANO)));
    c.ms.poe(v[P.MASTER] > 100 ? f.pot : v[P.MASTER]);
    c.o1.poe(sinal(v[P.OIT1] - 2)); c.o2.poe(sinal(v[P.OIT2] - 2)); c.o2.off(!pl); c.tom.poe(sinal(v[P.TOM] - 12)); c.les.poe(v[P.LESLIE]);
    if (aj) aj();
    marcasEd();
  }
  let alto = 0;
  f.on('medidor', (x) => {
    bp.forEach((b, i) => { b.m.style.transform = `scaleX(${f.v && i === main() ? x.a / 100 : 0})`; });
    bc.forEach((b, i) => { b.m.style.transform = `scaleX(${f.v && i === cam() ? x.b / 100 : 0})`; });
    $('m_cpu').textContent = x.cpu; $('m_notas').textContent = x.notas;
    if (x.cpu >= 85) alto = Date.now();
    $('medidas').classList.toggle('alto', Date.now() - alto < 1500);
  });

  /* ---------------------------------------------------------------- cenas */
  let cenas = le('s37r.cenas', []), atual = le('s37r.atual', null), organiza = false;
  const b64 = (u) => btoa(String.fromCharCode(...u)), ub64 = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
  const salvaCenas = () => { if (!guarda('s37r.cenas', cenas)) aviso('O tablet está sem espaço: a cena não foi guardada.'); guarda('s37r.atual', atual); listaCenas(); };
  const igual = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  function foto() {                          /* tudo o que esta soando agora, inclusive o som editado */
    const v = f.v, m = main(), l = cam() < 8 ? cam() : -1;
    const lado = (i) => i < 0 ? null : { i, nome: f.pads[i].nome, tipo: f.pads[i].tipo, prm: f.prm[i] ? b64(f.prm[i]) : null };
    return { t1: lado(m), t2: lado(l), v: { vol1: v[P.VOL1], vol2: v[P.VOL2], rev1: v[P.REV1], rev2: v[P.REV2], rel: v[P.REL], sala: v[P.SALA], toque: v[P.TOQUE], leslie: v[P.LESLIE], oit1: v[P.OIT1], oit2: v[P.OIT2], tom: v[P.TOM],
      tone1: v[P.TONE + m], tone2: l < 0 ? 50 : v[P.TONE + l], fx1: v[P.FX + m], fx2: l < 0 ? 0 : v[P.FX + l] } };
  }
  const acha = (x) => { const ok = (p) => p && p.nome === x.nome && p.tipo === x.tipo; return ok(f.pads[x.i]) ? x.i : f.pads.findIndex(ok); };
  let trocando = false, depois = null;
  async function chama(id) {
    const s = cenas.find((x) => x.id === id);
    if (!s || !f.pronto) return;
    if (trocando) { depois = id; atual = id; listaCenas(); return; }      /* tocou em outra no meio da troca: vai a ultima */
    const a = acha(s.t1), b = s.t2 ? acha(s.t2) : -1;
    if (a < 0) { aviso(`O timbre ${s.t1.nome} não está no FM-1. Monte o banco de novo com ele.`); return; }
    trocando = true;
    atual = id; guarda('s37r.atual', id); listaCenas();
    for (const [i, x] of [[a, s.t1], [b, s.t2]]) if (i >= 0 && x.prm && f.prm[i]) { const u = ub64(x.prm); if (u.length === f.prm[i].length && !igual(u, f.prm[i])) f.muda(i, 0, u); }
    while (f.pronto && f.sujo.size) await new Promise((r) => setTimeout(r, 10));     /* primeiro o som, depois a troca */
    const ok = f.pronto && await f.cena({ main: a, layer: b, v: s.v });
    trocando = false;
    if (depois && f.pronto) { const x = depois; depois = null; chama(x); return; }
    depois = null;
    if (s.t2 && b < 0) aviso(`A camada ${s.t2.nome} não está no FM-1: a cena entrou sem ela.`);
    else if (!ok) aviso('A cena não entrou por completo. Toque nela de novo.');
  }
  const vizinha = (d) => { if (!cenas.length) { aviso('Nenhuma cena guardada ainda.'); return; } const i = cenas.findIndex((x) => x.id === atual), n = i < 0 ? (d > 0 ? 0 : cenas.length - 1) : i + d; if (n < 0 || n >= cenas.length) aviso(d > 0 ? 'Esta é a última cena.' : 'Esta é a primeira cena.'); else chama(cenas[n].id); };
  $('cena_ant').onclick = () => vizinha(-1);
  $('cena_prox').onclick = () => vizinha(1);
  $('cena_atual').onclick = () => { if (atual && cenas.some((x) => x.id === atual)) chama(atual); else vai('cenas'); };
  $('cena_nova').onclick = async () => {
    if (!f.pronto) return;
    const agora = foto(), n = await pergunta('Nome da cena', `Cena ${cenas.length + 1}`);      /* o som do momento do toque */
    if (!n) return;
    const s = { id: Date.now().toString(36), nome: n, ...agora };
    cenas.push(s); atual = s.id; salvaCenas(); aviso(`${n}: cena guardada.`);
  };
  $('cena_ordem').onclick = () => { organiza = !organiza; $('cena_ordem').textContent = organiza ? 'Pronto' : 'Organizar'; $('cena_ordem').classList.toggle('on', organiza); listaCenas(); };
  function listaCenas() {
    const s0 = cenas.find((x) => x.id === atual);
    $('cena_atual').lastElementChild.textContent = s0 ? s0.nome : 'Nenhuma';
    $('cena_ordem').disabled = $('cena_exporta').disabled = !cenas.length;
    if (!cenas.length) { $('lista').replaceChildren(el('p', 'nada', 'Ajuste o som no Palco e toque em Guardar cena atual. Crie uma para cada música e troque com um toque.')); return; }
    $('lista').replaceChildren(...cenas.map((s, i) => {
      const d = el('div', 'cena' + (s.id === atual ? ' on' : '')), b = el('button');
      b.append(el('b', '', s.nome), el('small', '', s.t1.nome + (s.t2 ? ' + ' + s.t2.nome : '') + (s.v.tom !== 12 ? `, tom ${sinal(s.v.tom - 12)}` : '')));
      b.onclick = () => chama(s.id);
      d.append(b);
      if (organiza) {
        const r = el('div', 'barra'), bt = (t, fn, off) => { const x = el('button', '', t); x.onclick = fn; x.disabled = !!off; r.append(x); }, troca = (j) => { [cenas[i], cenas[j]] = [cenas[j], cenas[i]]; salvaCenas(); };
        bt('Antes', () => troca(i - 1), !i); bt('Depois', () => troca(i + 1), i === cenas.length - 1);
        bt('Renomear', async () => { const n = await pergunta('Nome da cena', s.nome); if (n) { s.nome = n; salvaCenas(); } });
        bt('Regravar', () => { const v = { ...s }; Object.assign(s, foto()); salvaCenas(); aviso(`${s.nome}: regravada com o som atual.`, () => { Object.assign(s, v); salvaCenas(); }); });
        bt('Apagar', () => { cenas.splice(i, 1); salvaCenas(); aviso(`${s.nome}: apagada.`, () => { cenas.splice(i, 0, s); salvaCenas(); }); });
        d.append(r);
      }
      return d;
    }));
  }
  $('cena_exporta').onclick = () => { const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ stage37cenas: 1, cenas }, null, 1)], { type: 'application/json' })); a.download = `stage37-cenas-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); aviso('Cópia salva na pasta de downloads.'); };
  $('cena_importa').onclick = () => $('cena_arq').click();
  const num = (x, m) => Number.isInteger(x) && x >= 0 && x <= m;
  const LIM = { vol1: 100, vol2: 100, rev1: 100, rev2: 100, rel: 100, sala: 100, toque: 3, leslie: 1, oit1: 4, oit2: 4, tom: 24, tone1: 100, tone2: 100, fx1: 100, fx2: 100 };
  const lado = (x) => x && num(x.i, 7) && typeof x.nome === 'string' && num(x.tipo, 6) && (x.prm == null || typeof x.prm === 'string') ? { i: x.i, nome: x.nome, tipo: x.tipo, prm: x.prm ?? null } : null;
  $('cena_arq').onchange = async (e) => {
    const q = e.target.files[0]; e.target.value = '';
    if (!q) return;
    try {
      const o = JSON.parse(await q.text());
      if (o.stage37cenas !== 1 || !Array.isArray(o.cenas)) throw 0;
      const novas = o.cenas.map((s, i) => {
        const t1 = lado(s.t1), t2 = lado(s.t2);
        if (!t1 || (s.t2 && !t2) || !s.v || Object.keys(LIM).some((k) => !num(s.v[k], LIM[k]))) throw 0;
        for (const t of [t1, t2]) if (t && t.prm) ub64(t.prm);
        return { id: Date.now().toString(36) + i, nome: String(s.nome).slice(0, 40), t1, t2, v: Object.fromEntries(Object.keys(LIM).map((k) => [k, s.v[k]])) };
      });
      const antes = cenas.slice();
      cenas = cenas.concat(novas); salvaCenas();
      aviso(novas.length === 1 ? '1 cena acrescentada.' : `${novas.length} cenas acrescentadas.`, () => { cenas = antes; salvaCenas(); });
    } catch (err) { aviso('Este arquivo não é uma cópia de cenas do Stage 37 Remote.'); }
  };

  /* ---------------------------------------------------------------- editar */
  let edita = -1, ed = null;
  function editor() {
    if (!f.pronto) return;
    if (edita < 0 || !f.pads[edita]) edita = main();
    $('ed_pads').replaceChildren(...f.pads.flatMap((p, i) => { if (!p) return []; const b = el('button', '', p.nome); b.append(el('em')); b.dataset.i = i; b.onclick = () => { edita = i; editor(); }; return [b]; }));
    const p = f.pads[edita], corpo = $('ed_corpo');
    ed = null;
    if (!p.len) {
      corpo.replaceChildren(el('p', 'nada', `${p.nome} é um ${p.tipo === T.PIANO ? 'piano calculado a partir de gravações' : 'som gravado'}: não tem parâmetros internos para editar. Use volume, cutoff, reverb e efeito no Palco.`));
    } else if ((p.tipo === T.ORGAN && !f.info.orgao) || (p.tipo === T.RHODES && !f.info.rhodes)) {
      corpo.replaceChildren(el('p', 'nada', `O firmware instalado não inclui o motor de ${p.tipo === T.ORGAN ? 'órgão' : 'piano elétrico'}. Grave o banco de novo pelo montador: ele escolhe a versão certa.`));
    } else {
      const i = edita, r = el('div', 'linha'), ac = (t, fn, cls) => { const b = el('button', cls, t); b.onclick = fn; r.append(b); return b; };
      ac('Tocar este timbre', () => { f.poe(P.MAIN, i); });
      ac('Guardar no FM-1', async () => { aviso(await f.acao(2, i) ? `${p.nome}: som guardado no FM-1.` : 'O FM-1 não conseguiu guardar o som.'); }, 'cheio');
      ac('Voltar ao original', async () => { const v = f.prm[i].slice(); if (await f.acao(3, i)) aviso(`${p.nome}: som original de volta.`, () => f.muda(i, 0, v)); });
      ed = window.Editores.monta(p.tipo, { ler: () => f.prm[i], muda: (o, b) => f.muda(i, o, b) });
      corpo.replaceChildren(r, ed.e);
    }
    marcasEd();
  }
  function marcasEd() {
    for (const b of $('ed_pads').children) { const i = +b.dataset.i; b.classList.toggle('on', i === edita); b.lastElementChild.textContent = f.patDirty >> i & 1 ? 'não guardado' : f.patHas >> i & 1 ? 'editado' : ''; }
  }
  let ep = 0;
  f.on('prm', (i) => { if (i === edita && ed && !ep) ep = requestAnimationFrame(() => { ep = 0; if (ed) ed.atualiza(); }); });

  {                                          /* duas oitavas para ouvir a edicao sem largar o tablet */
    const t = $('teclas'), dedos = new Map(), NB = 15, pretas = [1, 3, null, 6, 8, 10, null];
    const manda = (n, on) => { if (!f.pronto) return; const b = [on ? 0x90 : 0x80, n, on ? 96 : 0]; try { if (demo) demo.envia(b); else porta.o.send(b); } catch (e) { /* */ } };
    const tec = {};
    for (let i = 0; i < NB; i++) { const n = 60 + 12 * (i / 7 | 0) + [0, 2, 4, 5, 7, 9, 11][i % 7], x = el('i'); x.dataset.n = n; tec[n] = x; t.append(x); }
    for (let i = 0; i < NB - 1; i++) { const d = pretas[i % 7]; if (d === null) continue; const n = 60 + 12 * (i / 7 | 0) + d, x = el('u'); x.dataset.n = n; tec[n] = x; x.style.left = `${(i + 1) * 100 / NB - 2}%`; x.style.width = '4%'; t.append(x); }
    const em = (e) => { const x = document.elementFromPoint(e.clientX, e.clientY); return x && x.dataset.n && t.contains(x) ? +x.dataset.n : null; };
    const poe = (id, n) => { const a = dedos.get(id) ?? null; if (a === n) return; if (n === null) dedos.delete(id); else dedos.set(id, n); if (a !== null && ![...dedos.values()].includes(a)) { manda(a, 0); tec[a].classList.remove('ap'); } if (n !== null) { manda(n, 1); tec[n].classList.add('ap'); } };
    t.onpointerdown = (e) => { t.setPointerCapture(e.pointerId); poe(e.pointerId, em(e)); };
    t.onpointermove = (e) => { if (dedos.has(e.pointerId)) poe(e.pointerId, em(e) ?? dedos.get(e.pointerId)); };
    t.onpointerup = t.onpointercancel = (e) => poe(e.pointerId, null);
  }

  /* ---------------------------------------------------------------- banco e ajustes */
  const montador = () => { try { localStorage.setItem('stage37.modelo', 'fm1'); } catch (e) { /* */ } location.href = '../index.html?remoto'; };
  $('bk_abre').onclick = $('vz_instala').onclick = montador;
  let aj = null;
  function ajustes() {
    const s = $('ajustes'), bl = (t, x, ...e) => { const b = el('div', 'bloco'); b.append(el('h2', '', t)); if (x) b.append(el('p', '', x)); b.append(...e); return b; }, bt = (t, fn) => { const b = el('button', '', t); b.onclick = fn; return b; }, li = (...x) => { const d = el('div', 'barra'); d.append(...x); return d; };
    const cv = seg([[0, 'Leve'], [1, 'Normal'], [2, 'Pesado'], [3, 'Fixo']], (v) => f.poe(P.TOQUE, v));
    const sala = fader({ nome: 'Tamanho', padrao: 50, muda: (v) => f.poe(P.SALA, v) }), fx = el('div', 'faders');
    fx.style.cssText = 'height:200px;max-width:120px'; fx.append(sala.e);
    const ms = bt('', () => f.poe(P.MASTER, f.v[P.MASTER] > 100 ? f.pot : NADA));
    const luz = bt('', () => { guarda('s37r.acesa', !le('s37r.acesa', true)); if (trava) trava.release(); acorda(); mostraLuz(); }), mostraLuz = () => { const v = le('s37r.acesa', true); luz.textContent = v ? 'Tela sempre acesa: sim' : 'Tela sempre acesa: não'; };
    mostraLuz();
    s.replaceChildren(bl('Toque das teclas', 'Quanto a força do dedo muda o volume. Em Fixo, todas as notas saem iguais.', cv.e), bl('Sala do reverb', '', fx),
      bl('Volume geral', 'O fader Master do tablet manda até você girar o botão MASTER do FM-1.', li(ms)),
      bl('Ajustes do timbre principal', 'Volume, cutoff, reverb, efeito, release e oitava voltam assim sempre que o timbre for escolhido. É o mesmo que os botões SAVE e EDIT do FM-1.',
        li(bt('Guardar no timbre', async () => aviso(await f.acao(0, 0) ? 'Ajustes guardados no timbre.' : 'Não deu para guardar.')), bt('Voltar ao padrão de fábrica', async () => aviso(await f.acao(1, 0) ? 'O timbre voltou ao padrão de fábrica.' : 'Não deu certo.')))),
      bl('Tablet', '', li(luz, bt('Tela cheia', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})))));
    const cr = el('p'); cr.append('Firmware: ' + (f.info ? f.info.nome : '') + '. Software livre (GPL-3.0), feito sobre o Stage 37 de William Teclado. ');
    const a = el('a', '', 'Créditos'); a.href = '../CREDITOS.md'; a.style.color = 'inherit'; cr.append(a); s.append(cr);
    aj = () => { cv.poe(f.v[P.TOQUE]); sala.poe(f.v[P.SALA]); ms.textContent = f.v[P.MASTER] > 100 ? 'Quem manda agora: botão do FM-1' : 'Devolver ao botão do FM-1'; ms.disabled = f.v[P.MASTER] > 100; };
    aj();
  }

  /* ---------------------------------------------------------------- abas */
  function vai(x) {
    aba = x;
    document.querySelectorAll('main>section').forEach((s) => { s.hidden = s.id !== x; });
    document.querySelectorAll('nav button').forEach((b) => { b.classList.toggle('on', b.dataset.aba === x); b.setAttribute('aria-current', b.dataset.aba === x ? 'page' : 'false'); });
    if (x === 'editar' && f.pronto) { edita = main(); editor(); }
  }
  document.querySelectorAll('nav button').forEach((b) => { b.onclick = () => vai(b.dataset.aba); });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  vai('palco'); tela(); listaCenas();
  if (navigator.permissions && navigator.requestMIDIAccess) navigator.permissions.query({ name: 'midi', sysex: true }).then((r) => { if (r.state === 'granted') conecta(true); }, () => {});
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
  window.Remoto = { f, conecta };
})();
