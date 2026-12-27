// SPDX-License-Identifier: GPL-3.0-only
// O simulador do FM-1 (sim_fm1.sh) como se fosse o aparelho na USB: SysEx entra e sai, em tempo quase real.
const { spawn } = require('child_process'), path = require('path'), rl = require('readline');
module.exports = function simula(aoSysex, { passo = 10, dir = '/tmp' } = {}) {
  const p = spawn(path.join(__dirname, '../app/build/host/stage37_fm1'), ['/dev/stdin', dir], { stdio: ['pipe', 'pipe', 'inherit'] });
  rl.createInterface({ input: p.stdout }).on('line', (l) => { if (l.startsWith('sysex: F0')) aoSysex(Uint8Array.from(l.slice(7).match(/../g), (x) => parseInt(x, 16))); });
  const t = setInterval(() => p.stdin.write(`wait ${passo}\n`), passo);
  const hex = (x) => x.toString(16).padStart(2, '0');
  return {
    cmd: (s) => p.stdin.write(s + '\n'),
    envia(b) { if (b[0] === 0xF0) p.stdin.write('sysex ' + Array.from(b.slice(1, -1), hex).join('') + '\n'); else p.stdin.write('midi ' + Array.from(b, hex).join(' ') + '\n'); },
    fim() { clearInterval(t); p.stdin.end(); },
  };
};
