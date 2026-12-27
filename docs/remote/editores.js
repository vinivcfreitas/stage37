/* SPDX-License-Identifier: GPL-3.0-only */
/* Editar o som por dentro: cada tipo de timbre tem os seus controles. Os bytes sao os do banco (app/dsp/palco.h). */
(function () {
  'use strict';
  const { el, fader, seg } = window.Ctl, T = window.FM1.T;
  const TIPO = ['Piano', 'DX (FM)', 'Piano elétrico', 'Strings e pad', 'Órgão', 'Som gravado', 'Synth'];
  const pct = (v) => Math.round(v / 1.27) + '%';
  const sinal = (v) => (v > 0 ? '+' : '') + v;

  /* c: { ler() -> bytes, muda(off, bytes) }. Devolve { e, atualiza() } */
  function monta(tipo, c) {
    const e = el('div'), at = [];
    const u8 = (off) => c.ler()[off];
    const bloco = (tit, ...x) => { const b = el('div', 'bloco'); if (tit) b.append(el('h2', '', tit)); b.append(...x); return b; };
    const grade = (...b) => { const g = el('div', 'blocos'); g.append(...b); return g; };
    const faders = (...f) => { const d = el('div', 'faders'); d.append(...f); return d; };
    const fd = (o, le, poe) => { const f = fader({ ...o, muda: poe }); at.push(() => f.poe(le())); return f.e; };
    const fb = (nome, off, o = {}) => fd({ max: 127, mostra: pct, ...o, nome }, () => u8(off), (v) => c.muda(off, [v]));
    const op = (nome, ops, le, poe) => { const d = el('div'), s = seg(ops, poe); d.append(el('span', '', nome), s.e); at.push(() => s.poe(le())); return d; };
    const ob = (nome, ops, off) => op(nome, ops, () => u8(off), (v) => c.muda(off, [v]));
    const bit = (nome, off, m, ops = [[0, 'Não'], [m, 'Sim']]) => op(nome, ops, () => u8(off) & m, (v) => c.muda(off, [(u8(off) & ~m) | v]));
    const lista = (nome, ops, off) => { const d = el('div'), s = el('select'); ops.forEach(([v, n]) => s.append(new Option(n, v))); s.setAttribute('aria-label', nome); s.onchange = () => c.muda(off, [+s.value]); d.append(el('span', '', nome), s); at.push(() => { s.value = u8(off); }); return d; };
    const linha = (...x) => { const d = el('div', 'linha'); d.append(...x); return d; };
    const flt = (off) => { const b = c.ler(); return new DataView(b.buffer, b.byteOffset).getFloat32(off, true); };
    const poeF = (off, v) => c.muda(off, new Uint8Array(new Float32Array([v]).buffer));

    if (tipo === T.ORGAN) {
      const pes = ["16'", "5⅓'", "8'", "4'", "2⅔'", "2'", "1⅗'", "1⅓'", "1'"], cor = ['#a0633a', '#a0633a', '#e8efe9', '#e8efe9', '#6f7f77', '#e8efe9', '#6f7f77', '#6f7f77', '#e8efe9'];
      const d = faders(...pes.map((p, i) => { const f = fb(p, i, { max: 8, mostra: (v) => v, inverte: true }); f.style.setProperty('--cor', cor[i]); return f; }));
      d.classList.add('drawbars');
      const b = bloco('Drawbars (puxe para baixo para abrir)', d);
      b.classList.add('alto');
      e.append(b, bloco('Percussão e vibrato', linha(ob('Percussão', [[0, 'Desligada'], [2, '2ª'], [3, '3ª']], 9), bit('Queda', 11, 1, [[0, 'Lenta'], [1, 'Rápida']]), bit('Força', 11, 2, [[0, 'Normal'], [2, 'Suave']])),
        linha(ob('Vibrato e chorus', [[0, 'Desligado'], [1, 'V1'], [2, 'V2'], [3, 'V3'], [4, 'C1'], [5, 'C2'], [6, 'C3']], 10))));
    } else if (tipo === T.STRINGS) {
      /* velocidade guardada como multiplicador: o fader anda em escala logaritmica */
      const lg = (nome, off, lo, hi, inv) => fd({ nome, mostra: (v) => v + '%' }, () => { const f = Math.log(flt(off) / lo) / Math.log(hi / lo) * 100; return Math.max(0, Math.min(100, Math.round(inv ? 100 - f : f))); }, (v) => poeF(off, lo * Math.pow(hi / lo, (inv ? 100 - v : v) / 100)));
      e.append(bloco('Strings', faders(lg('Ataque lento', 0, 0.05, 10, true), lg('Release longo', 4, 0.1, 10, true),
        fd({ nome: 'Detune', mostra: (v) => v + '%' }, () => Math.round(flt(8) / 4 * 100), (v) => poeF(8, v * 0.04)),
        fd({ nome: 'Cutoff', min: -30, max: 30, padrao: 0, mostra: (v) => sinal((v / 10).toFixed(1)) }, () => Math.round(flt(12) * 10), (v) => poeF(12, v / 10)))));
    } else if (tipo === T.RHODES) {
      e.append(bloco('Modelo', linha(ob('Piano', [[0, 'Stage 77'], [1, 'Suitcase'], [2, 'Early Felt'], [3, 'Bell Dyno']], 0))),
        bloco('Timbre', faders(...['Bark', 'Bell', 'Brilho', 'Martelo', 'Sustentação', 'Abafador'].map((n, i) => fb(n, i + 1, { padrao: 64 })))));
    } else if (tipo === T.SYNTH) {
      const OND = [[0, 'Triângulo'], [1, 'Tubarão'], [2, 'Serra'], [3, 'Quadrada'], [4, 'Pulso largo'], [5, 'Pulso fino'], [6, 'Seno']], REG = [[0, 'Lo'], [1, "32'"], [2, "16'"], [3, "8'"], [4, "4'"], [5, "2'"]];
      const osc = (k) => { const m = [1, 2, 4][k], lo = [0, 18, 20][k];
        const fs = [fb('Volume', 8 + k)];
        if (k) fs.push(fd({ nome: 'Detune', min: -100, max: 100, padrao: 0, mostra: sinal }, () => { const b = c.ler(), v = b[lo] | (b[lo + 1] & 7) << 7; return Math.max(-100, Math.min(100, b[lo + 1] & 8 ? -v : v)); }, (v) => { const a = Math.abs(v); c.muda(lo, [a & 127, a >> 7 | (v < 0 ? 8 : 0)]); }));
        return bloco('Oscilador ' + (k + 1), linha(bit('Ligado', 12, m), lista('Onda', OND, 3 + k), lista('Registro', REG, k)), faders(...fs)); };
      e.append(grade(osc(0), osc(1), osc(2),
        bloco('Ruído', linha(bit('Ligado', 12, 8), bit('Cor', 12, 16, [[0, 'Branco'], [16, 'Rosa']])), faders(fb('Volume', 11))),
        bloco('Filtro', faders(fb('Cutoff', 32), fb('Ressonância', 33), fb('Envelope', 34), fb('Teclado', 16))),
        bloco('Envelope do filtro', faders(fb('Ataque', 35), fb('Queda', 36), fb('Sustain', 37))),
        bloco('Envelope do volume', faders(fb('Ataque', 40), fb('Queda', 41), fb('Sustain', 42), fb('Release', 43))),
        bloco('LFO', linha(bit('Forma', 13, 2, [[0, 'Seno'], [2, 'Quadrada']]), bit('Na afinação', 12, 32), bit('No filtro', 12, 64)), faders(fb('Velocidade', 45), fb('Quantidade', 38), fb('Ruído no LFO', 15), fb('Tremolo', 50))),
        bloco('Notas', linha(ob('Modo', [[0, 'Polifônico'], [1, 'Mono']], 44), bit('Glide', 13, 1)), faders(fb('Tempo do glide', 17),
          fd({ nome: 'Oitava', min: -4, max: 4, padrao: 0, mostra: sinal }, () => u8(48) << 24 >> 24, (v) => c.muda(48, [v & 255])), fb('Afinação', 14, { padrao: 64, mostra: (v) => sinal(Math.round((v - 64) * 100 / 64)) }), fb('Nível', 47)))));
    } else if (tipo === T.FM) {
      let k = 0;                             /* operador 1 e o ultimo bloco de 21 bytes */
      const o = () => 21 * (5 - k), n99 = { max: 99, mostra: (v) => v };
      const fo = (nome, j, x) => fd({ ...n99, ...x, nome }, () => u8(o() + j) - (x && x.des || 0), (v) => c.muda(o() + j, [v + (x && x.des || 0)]));
      const alg = lista('Algoritmo', Array.from({ length: 32 }, (_, i) => [i, 'Algoritmo ' + (i + 1)]), 134);
      const ops = op('Operador', [0, 1, 2, 3, 4, 5].map((i) => [i, i + 1]), () => k, (v) => { k = v; at.forEach((f) => f()); });
      e.append(bloco('Voz', linha(alg), faders(fb('Realimentação', 135, { max: 7, mostra: (v) => v }), fb('LFO velocidade', 137, n99), fb('LFO atraso', 138, n99), fb('Vibrato', 139, n99), fb('Tremolo', 140, n99), fb('Resposta ao vibrato', 143, { max: 7, mostra: (v) => v }))),
        bloco('Volume dos 6 operadores', faders(...[0, 1, 2, 3, 4, 5].map((i) => fb('Op ' + (i + 1), 21 * (5 - i) + 16, n99)))),
        bloco('Um operador por vez', linha(ops, op('Frequência', [[0, 'Segue a nota'], [1, 'Fixa']], () => u8(o() + 17), (v) => c.muda(o() + 17, [v]))),
          faders(fo('Razão', 18, { max: 31 }), fo('Ajuste fino', 19), fo('Detune', 20, { min: -7, max: 7, des: 7, padrao: 0, mostra: sinal }), fo('Força do toque', 15, { max: 7 }), fo('Rapidez no agudo', 13, { max: 7 }), fo('Tremolo', 14, { max: 3 }))),
        bloco('Envelope do operador', faders(...[1, 2, 3, 4].map((i) => fo('Rapidez ' + i, i - 1)), ...[1, 2, 3, 4].map((i) => fo('Nível ' + i, i + 3)))));
      e.append(el('p', '', 'No DX, as mudanças valem a partir da próxima nota.'));
    }
    const atualiza = () => at.forEach((f) => f());
    atualiza();
    return { e, atualiza };
  }
  window.Editores = { monta, TIPO };
})();
