// SPDX-License-Identifier: GPL-3.0-only
// Serve docs/ e liga o site do tablet ao FM-1 do simulador, como se estivesse na USB: node sim/ponte.js, e abra
// http://localhost:8137/remote/?ponte (a pagina ganha um navigator.requestMIDIAccess de mentira). So para testes.
const http = require('http'), fs = require('fs'), path = require('path'), simula = require('./fm1_sim.js');
const DOCS = path.join(__dirname, '../docs'), ouve = new Set();
const TIPO = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
const s = simula((b) => { for (const r of ouve) r.write(`data: ${Buffer.from(b).toString('hex')}\n\n`); });
const FALSO = `<script>(() => { const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  const i = { name: 'Stage 37 FM-1', state: 'connected', open: async () => i, onmidimessage: null }, o = { name: i.name, state: 'connected', open: async () => o, send(b) { if (window.semCabo) throw new Error('solto'); fila = fila.then(() => fetch('/midi', { method: 'POST', body: hex(b) })); } };
  let fila = Promise.resolve(); const a = { inputs: new Map([[1, i]]), outputs: new Map([[1, o]]), onstatechange: null };
  new EventSource('/sysex').onmessage = (e) => i.onmidimessage && !window.semCabo && i.onmidimessage({ data: Uint8Array.from(e.data.match(/../g), (x) => parseInt(x, 16)) });
  navigator.requestMIDIAccess = async () => a; window.portas = a; })()</script>`;
http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/sysex') { r.writeHead(200, { 'content-type': 'text/event-stream' }); r.write(':\n\n'); ouve.add(r); q.on('close', () => ouve.delete(r)); return; }
  if (q.method === 'POST') { let b = ''; q.on('data', (x) => { b += x; }); q.on('end', () => { if (u.pathname === '/cmd') s.cmd(b.replace(/[^\w .-]/g, '')); else s.envia(Uint8Array.from(b.match(/[0-9a-f]{2}/g) || [], (x) => parseInt(x, 16))); r.end(); }); return; }
  let f = path.normalize(path.join(DOCS, decodeURIComponent(u.pathname)));
  if (!f.startsWith(DOCS)) { r.writeHead(403); r.end(); return; }
  if (f.endsWith(path.sep)) f += 'index.html';
  fs.readFile(f, (e, d) => {
    if (e) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': TIPO[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store' });
    r.end(u.searchParams.has('ponte') ? d.toString().replace('<script', FALSO + '<script') : d);
  });
}).listen(process.env.PORT || 8137, '127.0.0.1');
