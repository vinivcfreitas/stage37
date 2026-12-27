/* SPDX-License-Identifier: GPL-3.0-only */
/* A conversa com o FM-1: SysEx por USB, no protocolo de app/remoto.h. O aparelho guarda uma mensagem por vez, entao aqui
 * sai um pedido, espera-se a resposta e so entao sai o proximo; os ajustes que chegam nesse meio-tempo se juntam. */
(function (root) {
  'use strict';
  const HEAD = [0xF0, 0x7D, 0x53, 0x37];
  const P = { MAIN: 0, LAYER: 1, VOL1: 2, VOL2: 3, REV1: 4, REV2: 5, REL: 6, SALA: 7, TOQUE: 8, LESLIE: 9, OIT1: 10, OIT2: 11, TOM: 12, MASTER: 13, TONE: 16, FX: 24, OFF: 40 };
  const T = { PIANO: 0, FM: 1, RHODES: 2, STRINGS: 3, ORGAN: 4, SAMPLE: 5, SYNTH: 6 };
  const NADA = 127, ESPERA = 300, TENTA = 8, SEGURA = 450;
  const nib = (b) => { const o = []; for (const x of b) o.push(x >> 4 & 15, x & 15); return o; };
  const unnib = (b) => { const o = new Uint8Array(b.length >> 1); for (let i = 0; i < o.length; i++) o[i] = b[2 * i] << 4 | b[2 * i + 1]; return o; };
  const texto = (b) => { let s = ''; for (const c of unnib(b)) { if (!c) break; s += String.fromCharCode(c); } return s; };

  class Fm1 {
    constructor() {
      this.ouve = {};
      this.zera();
    }
    zera() {
      this.saida = null; this.seq = 0; this.fila = []; this.voo = null; this.pend = new Map(); this.sujo = new Map(); this.local = new Map();
      this.v = null; this.pads = []; this.prm = []; this.fab = []; this.pot = 0; this.has = 0; this.patHas = 0; this.patDirty = 0; this.info = null; this.pronto = false;
      clearInterval(this.tic);
    }
    on(ev, f) { (this.ouve[ev] = this.ouve[ev] || []).push(f); return this; }
    emite(ev, a) { for (const f of this.ouve[ev] || []) f(a); }

    /* envia: funcao que manda uma lista de bytes; o que chega entra por recebe() */
    async liga(envia) {
      this.zera();
      this.saida = envia;
      const r = await this.pede(1, [], 3);
      if (!r) { this.zera(); return false; }
      this.info = { proto: r[0], orgao: !!(r[1] & 1), rhodes: !!(r[1] & 2), nome: String.fromCharCode(...r.slice(2)) };
      if (this.info.proto !== 1) { this.zera(); return false; }
      for (let i = 0; i < 8; i++) {
        const p = await this.pede(3, [i]);
        if (!p) { this.desliga(); return false; }
        this.pads[i] = this.lePad(p);
      }
      for (let i = 0; i < 8; i++) if (this.pads[i] && this.pads[i].len) {
        this.fab[i] = await this.lePrm(i, 1);
        this.prm[i] = await this.lePrm(i, 0);
        if (!this.fab[i] || !this.prm[i]) { this.desliga(); return false; }
      }
      const s = await this.pede(2);
      if (!s) { this.desliga(); return false; }
      this.estado(s);
      this.pronto = true;
      this.tic = setInterval(() => { if (!this.voo && !this.fila.length) this.pede(2).then((x) => x && this.estado(x)); }, 1500);
      this.emite('ligado');
      return true;
    }
    desliga() {
      const era = this.pronto, v = this.voo, f = this.fila;
      if (v) { clearTimeout(v.t); v.ok(null); }
      this.zera();
      for (const x of f) x.ok(null);
      if (era) this.emite('desligado');
    }
    lePad(p) {
      if (p[1] === NADA) return null;
      let z = 7;
      while (z + 1 < p.length && (p[z] || p[z + 1])) z += 2;
      return { i: p[0], tipo: p[1], icone: p[2], fx: p[3], cor: p[4], len: p[5] | p[6] << 7, nome: texto(p.slice(7, z)), sub: texto(p.slice(z + 2)) };
    }
    async lePrm(i, fab) {
      const r = await this.pede(6, [i, fab]);
      return r && r[1] !== NADA ? unnib(r.slice(3)) : null;
    }

    /* ---------------------------------------------------------------- fila */
    pede(op, dados = [], tenta = TENTA) {
      return new Promise((ok) => {
        if (!this.saida) { ok(null); return; }
        this.fila.push({ op, dados, tenta, ok });
        this.anda();
      });
    }
    anda() {
      if (this.voo || !this.saida) return;
      let x = this.fila.shift();
      if (!x && this.sujo.size) {            /* parametros do timbre: o trecho mudado, de uma vez */
        const [i, [a, b]] = this.sujo.entries().next().value;
        this.sujo.delete(i);
        x = { op: 7, dados: [i, a & 127, a >> 7, ...nib(this.prm[i].subarray(a, b))], tenta: TENTA,
          ok: (r) => { if (r && r[0]) this.lePrm(i, 0).then((p) => { if (p) { this.prm[i] = p; this.emite('prm', i); } }); } };
      }
      if (!x && this.pend.size) {
        const d = [];
        for (const [id, v] of this.pend) d.push(id, v);
        this.pend.clear();
        x = { op: 4, dados: d, tenta: TENTA, ok: () => {} };
      }
      if (!x) return;
      this.seq = this.seq % 126 + 1;
      x.seq = this.seq;
      this.voo = x;
      this.manda(x);
    }
    manda(x) {
      x.t = setTimeout(() => {
        if (this.voo !== x) return;
        if (--x.tenta <= 0) {
          this.voo = null;
          x.ok(null);
          if (this.pronto) this.desliga(); else this.anda();
        } else this.manda(x);
      }, ESPERA);
      try { this.saida([...HEAD, x.seq, x.op, ...x.dados, 0xF7]); } catch (e) { /* cabo solto: o tempo acaba e desliga */ }
    }
    recebe(b) {
      if (b.length < 7 || HEAD.some((h, i) => b[i] !== h)) return;
      const seq = b[4], op = b[5] & 63, d = Array.from(b.slice(6, -1));
      if (!seq) {
        if (!this.pronto) return;
        if (op === 2) this.estado(d);
        else if (op === 4) this.emite('medidor', { a: d[0], b: d[1], cpu: d[2], notas: d[3], falhas: d[4] });
        return;
      }
      const x = this.voo;
      if (!x || x.seq !== seq || x.op !== op) return;
      clearTimeout(x.t);
      this.voo = null;
      x.ok(d);
      this.anda();
    }

    /* ---------------------------------------------------------------- estado */
    estado(d) {
      const v = this.v ? this.v.slice() : new Array(40).fill(0), agora = Date.now();
      const poe = (id, x) => {               /* o que o dedo acabou de mexer nao volta atras com um aviso atrasado */
        const l = this.local.get(id);
        if (l && (this.pend.has(id) || agora - l < SEGURA)) return;
        v[id] = x;
      };
      for (let i = 0; i < 14; i++) poe(i, d[i]);
      for (let i = 0; i < 8; i++) { poe(P.TONE + i, d[21 + i]); poe(P.FX + i, d[29 + i]); }
      this.pot = d[14];
      this.has = d[15] | d[16] << 7; this.patHas = d[17] | d[18] << 7; this.patDirty = d[19] | d[20] << 7;
      this.v = v;
      this.emite('estado');
    }
    poe(id, x) {
      if (!this.pronto) return;
      x = Math.round(x);
      if (id === P.MAIN || id === P.LAYER) this.local.clear();      /* trocar de timbre traz os ajustes dele */
      else if (id !== P.OFF) { this.v[id] = x; this.local.set(id, Date.now()); }
      this.pend.delete(id);
      this.pend.set(id, x);
      this.anda();
      if (id !== P.OFF) this.emite('estado');
    }
    /* muda bytes do timbre do pad i a partir de off */
    muda(i, off, bytes) {
      if (!this.pronto || !this.prm[i]) return;
      this.prm[i].set(bytes, off);
      const s = this.sujo.get(i), a = off, b = off + bytes.length;
      this.sujo.set(i, s ? [Math.min(s[0], a), Math.max(s[1], b)] : [a, b]);
      this.anda();
      this.emite('prm', i);
    }
    async acao(a, i) {
      while (this.sujo.size) { this.anda(); await new Promise((r) => setTimeout(r, 20)); if (!this.pronto) return false; }
      const r = await this.pede(8, [a, i]);
      if (r && a === 3) { const p = await this.lePrm(i, 0); if (p) { this.prm[i] = p; this.emite('prm', i); } }
      const s = await this.pede(2);
      this.local.clear();
      if (s) this.estado(s);
      return !!r && !r[0];
    }
    /* cena: { main, layer (-1: sem), v: { ... } } ja com os pads deste banco */
    async cena(c) {
      this.pend.clear();
      this.local.clear();
      const x = c.v, r = await this.pede(5, [c.main, c.layer < 0 ? NADA : c.layer, x.vol1, x.vol2, x.rev1, x.rev2, x.rel, x.sala, x.toque, x.leslie, x.oit1, x.oit2, x.tom,
        x.tone1, x.tone2, x.fx1, x.fx2, x.master ?? NADA]);
      const s = await this.pede(2);
      if (s) this.estado(s);
      return !!r && !r[0];
    }
  }
  const api = { Fm1, P, T, NADA, nib, unnib };
  root.FM1 = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
