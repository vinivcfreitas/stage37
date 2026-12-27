/* SPDX-License-Identifier: GPL-3.0-only */
/* Os controles de toque. O fader anda junto com o dedo a partir de onde esta: encostar nele nao da salto no som. */
(function () {
  'use strict';
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  /* o: nome, min, max, passo, padrao, mostra(v), muda(v), inverte (drawbar: puxar para baixo aumenta) */
  function fader(o) {
    const min = o.min ?? 0, max = o.max ?? 100, passo = o.passo ?? 1, mostra = o.mostra || ((v) => v);
    const e = el('div', 'fader'), out = el('output'), calha = el('div', 'calha'), nivel = el('i'), pega = el('u'), lb = el('label', '', o.nome);
    if (o.padrao != null) { const m = el('s'); m.style[o.inverte ? 'top' : 'bottom'] = (o.padrao - min) / (max - min) * 100 + '%'; calha.append(nivel, m, pega); } else calha.append(nivel, pega);
    e.append(out, calha, lb);
    e.tabIndex = 0;
    e.setAttribute('role', 'slider'); e.setAttribute('aria-label', o.nome); e.setAttribute('aria-valuemin', min); e.setAttribute('aria-valuemax', max);
    if (o.inverte) nivel.style.transformOrigin = 'top';
    let v = null, id = null, y0 = 0, v0 = 0, h = 1, ult = 0, andou = false;
    const poe = (x) => {
      if (x === v) return;
      v = x;
      const f = Math.max(0, Math.min(1, (x - min) / (max - min)));
      nivel.style.transform = `scaleY(${f})`;
      pega.style[o.inverte ? 'top' : 'bottom'] = f * 100 + '%';
      if (o.inverte) pega.style.marginTop = '-8px';
      out.textContent = mostra(x);
      e.setAttribute('aria-valuenow', x); e.setAttribute('aria-valuetext', mostra(x));
    };
    const vai = (x) => { x = Math.max(min, Math.min(max, Math.round(x / passo) * passo)); if (x !== v) { poe(x); o.muda(x); } };
    e.onpointerdown = (ev) => {
      if (id !== null) return;
      id = ev.pointerId; e.setPointerCapture(id); y0 = ev.clientY; v0 = v; h = calha.clientHeight || 1; andou = false; e.classList.add('toque');
    };
    e.onpointermove = (ev) => {
      if (ev.pointerId !== id) return;
      const d = (o.inverte ? ev.clientY - y0 : y0 - ev.clientY);
      if (Math.abs(d) > 4) andou = true;
      if (andou) vai(v0 + d / h * (max - min));
    };
    e.onpointerup = e.onpointercancel = (ev) => {
      if (ev.pointerId !== id) return;
      id = null; e.classList.remove('toque');
      if (!andou && ev.type === 'pointerup') {           /* dois toques: volta ao padrao */
        const t = Date.now();
        if (t - ult < 350 && o.padrao != null) { vai(o.padrao); ult = 0; } else ult = t;
      }
    };
    e.onkeydown = (ev) => {
      const k = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[ev.key];
      if (k) { ev.preventDefault(); vai(v + k * passo); }
    };
    return { e, poe: (x) => { if (id === null) poe(x); }, off: (b) => e.classList.toggle('off', b), nome: (t) => { if (lb.textContent !== t) { lb.textContent = t; e.setAttribute('aria-label', t); } } };
  }
  /* escolha entre poucas opcoes: ops [[valor, nome]...] */
  function seg(ops, muda) {
    const e = el('div', 'seg'), bs = ops.map(([v, n]) => { const b = el('button', '', n); b.onclick = () => muda(v); e.append(b); return [v, b]; });
    return { e, poe: (x) => bs.forEach(([v, b]) => { b.classList.toggle('on', v === x); b.setAttribute('aria-pressed', v === x); }) };
  }
  function passo(nome, menos, mais) {
    const e = el('div', 'passo'), a = el('button', '', '−'), c = el('button', '', '+'), m = el('div'), b = el('b');
    a.setAttribute('aria-label', nome + ' menos'); c.setAttribute('aria-label', nome + ' mais');
    m.append(el('small', '', nome), b); e.append(a, m, c);
    a.onclick = menos; c.onclick = mais;
    return { e, poe: (t) => { b.textContent = t; }, off: (x) => e.classList.toggle('morto', x) };
  }
  window.Ctl = { el, fader, seg, passo };
})();
