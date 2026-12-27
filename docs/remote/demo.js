/* SPDX-License-Identifier: GPL-3.0-only */
/* Demonstracao: um FM-1 de mentira, so com os ajustes (sem som), para conhecer o site sem o aparelho ligado. */
(function () {
  'use strict';
  const { nib, unnib } = window.FM1, T = window.FM1.T;
  const u = (n, o) => { const b = new Uint8Array(n); for (const k in o) b.set([].concat(o[k]), +k); return b; };
  const f = (...a) => new Uint8Array(new Float32Array(a).buffer);
  const dx = () => { const b = new Uint8Array(156); for (let k = 0; k < 6; k++) b.set([95, 29, 20, 50, 99, 95, 0, 0, 39, 0, 0, 0, 0, 3, 0, 3, k % 2 ? 99 : 72, 0, 1, 0, 7], 21 * k); b.set([99, 99, 99, 99, 50, 50, 50, 50, 4, 4, 1, 35, 0, 0, 0, 1, 4, 3, 24], 126); return b; };
  const org = (s, p) => { const b = new Uint8Array(20); [...s].forEach((c, i) => { b[i] = +c; }); b[9] = p; b.set(f(1, 1), 12); return b; };
  const mini = () => Uint8Array.from(atob('AwICAgIDQUBaWkYABwFAAEAyCAAAAHgAAAAAAAAAAAA9LCwAT2QeAA9RbkYBWQBsAQAAAA=='), (c) => c.charCodeAt(0));
  const PADS = [['PIANO', 'Piano de cauda completo', T.PIANO, 4, null], ['DX PIANO', 'Elétrico FM anos 80', T.FM, 1, dx()], ['STRINGS', 'Cordas vivas', T.STRINGS, 1, f(3, 1.8, 0.8, 0.6)], ['PAD LOW', 'Pad lento, cutoff baixo', T.STRINGS, 1, f(0.22, 0.45, 1.5, -0.7)],
    ['JAZZ B3', 'Jazz, com percussão', T.ORGAN, 3, org('888000000', 3)], ['FULL ORGAN', 'Barras todas abertas', T.ORGAN, 3, org('888888888', 0)], ['RHODES', 'Stage 77', T.RHODES, 2, u(16, { 1: [64, 64, 64, 64, 64, 64] })], ['MINI LEAD', 'FMini-1, uma nota por vez', T.SYNTH, 0, mini()]];
  const FXD = [50, 45, 35, 0, 50, 60, 60];
  window.Demo = function (recebe) {
    const prm = PADS.map((p) => p[4] && p[4].slice()), pat = [], sal = [], notas = new Set();
    const s = { v: [0, 127, 85, 60, 30, 30, 25, 50, 1, 0, 2, 2, 12, 127], tone: PADS.map(() => 50), fx: PADS.map((p) => FXD[p[3]]), dirty: 0 };
    const b2 = (m) => [m & 127, m >> 7], bits = (a) => a.reduce((m, x, i) => (x ? m | 1 << i : m), 0), txt = (t) => nib([...t].map((c) => c.charCodeAt(0) & 255));
    const estado = () => [...s.v, 72, ...b2(bits(sal)), ...b2(bits(pat)), ...b2(s.dirty), ...s.tone, ...s.fx];
    const org2 = (a, b) => PADS[a][2] === T.ORGAN && PADS[b] && PADS[b][2] === T.ORGAN;
    const carrega = (i, p) => { const x = sal[i]; s.tone[i] = x ? x[0] : 50; s.fx[i] = x ? x[1] : FXD[PADS[i][3]]; s.v[4 + p] = x ? x[2] : 30; if (!p) { s.v[6] = x ? x[3] : 25; s.v[10] = x ? x[4] : 2; if (x) s.v[2] = x[5]; } else s.v[11] = x ? x[4] : 2; };
    const poe = (id, x) => {
      if (id === 0) { if (x > 7 || x === s.v[0]) return; if (s.v[1] === x) s.v[1] = s.v[0]; else if (org2(x, s.v[1])) s.v[1] = 127; s.v[0] = x; carrega(x, 0); if (s.v[1] < 8) carrega(s.v[1], 1); }
      else if (id === 1) { if (x === 127) s.v[1] = 127; else if (x !== s.v[0] && !org2(x, s.v[0])) { s.v[1] = x; carrega(x, 1); } }
      else if (id < 14) s.v[id] = x; else if (id < 24) s.tone[id - 16] = x; else if (id < 32) s.fx[id - 24] = x; else notas.clear();
    };
    const faz = (op, d) => {
      const p = PADS[d[0]];
      switch (op) {
        case 1: return [1, 3, ...[...'Demonstração'].map((c) => c.charCodeAt(0) & 127)];
        case 2: return estado();
        case 3: return [d[0], p[2], 0, p[3], 0, p[4] ? p[4].length & 127 : 0, p[4] ? p[4].length >> 7 : 0, ...txt(p[0]), 0, 0, ...txt(p[1])];
        case 4: for (let i = 0; i + 1 < d.length; i += 2) poe(d[i], d[i + 1]); return [0];
        case 5: if (s.v[1] !== d[1]) poe(1, 127); poe(0, d[0]); poe(1, d[1]); for (let i = 2; i < 13; i++) s.v[i] = d[i]; s.tone[d[0]] = d[13]; s.fx[d[0]] = d[15]; if (d[1] < 8) { s.tone[d[1]] = d[14]; s.fx[d[1]] = d[16]; } if (d[17] <= 100) s.v[13] = d[17]; return [s.v[1] === d[1] ? 0 : 1];
        case 6: return [d[0], p[2], d[1], ...nib(d[1] ? p[4] : prm[d[0]])];
        case 7: prm[d[0]].set(unnib(d.slice(3)), d[1] | d[2] << 7); s.dirty |= 1 << d[0]; return [0];
        case 8: { const m = s.v[0]; if (d[0] === 0) sal[m] = [s.tone[m], s.fx[m], s.v[4], s.v[6], s.v[10], s.v[2]]; if (d[0] === 1) { sal[m] = null; carrega(m, 0); } if (d[0] === 2) pat[d[1]] = 1; if (d[0] === 3) { pat[d[1]] = 0; prm[d[1]] = p[4].slice(); } if (d[0] > 1) s.dirty &= ~(1 << d[1]); return [0]; }
      }
      return [1];
    };
    const t = setInterval(() => { const n = notas.size, r = () => (n ? 45 + Math.random() * 30 | 0 : 0); recebe([0xF0, 0x7D, 0x53, 0x37, 0, 0x44, r(), s.v[1] < 8 ? r() : 0, 12 + n * 4, n, 0, 0xF7]); }, 100);
    return { envia(b) {
      if (b[0] !== 0xF0) { if ((b[0] & 0xF0) === 0x90 && b[2]) notas.add(b[1]); else notas.delete(b[1]); return; }
      const r = faz(b[5], b.slice(6, -1));
      setTimeout(() => recebe([0xF0, 0x7D, 0x53, 0x37, b[4], b[5] | 64, ...r, 0xF7]), 4);
    }, fim: () => clearInterval(t) };
  };
})();
