// Roda todas as suites com o codigo atual de bot/det.js. Saida 1 se qualquer coisa falhar.
// Uso: npm test            (17 suites + 1000 clientes falsos)
//      npm test -- --rapido (so as suites)
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process'), crypto = require('crypto');
const RAIZ = path.join(__dirname, '..');
const TMP = path.join(RAIZ, '.tmp_testes');
fs.rmSync(TMP, { recursive: true, force: true });
fs.cpSync(path.join(RAIZ, 'simulador', 'fluxos'), TMP, { recursive: true });
const det = fs.readFileSync(path.join(RAIZ, 'bot', 'det.js'), 'utf8');
const sub01 = path.join(TMP, fs.readdirSync(TMP).find(f => f.includes('SUB 01')));
const j = JSON.parse(fs.readFileSync(sub01, 'utf8'));
const no = j.nodes.find(n => n.name === 'Atendimento determinístico do cliente');
if (!no) { console.log('ERRO: no "Atendimento determinístico do cliente" nao encontrado'); process.exit(1); }
no.parameters.jsCode = det; fs.writeFileSync(sub01, JSON.stringify(j));
console.log('bot/det.js sha256 ' + crypto.createHash('sha256').update(det).digest('hex').slice(0, 16));
const SUITES = ['teste_28', 'teste_30', 'teste_31', 'teste_31b', 'teste_ent', 'teste_ent2', 'teste_ia', 'teste_leitora', 'teste_pix', 'teste_unico', 'teste_silencio', 'teste_10_11', 'teste_atrasada', 'teste_pagina', 'teste_recado_endereco', 'teste_lugar', 'teste_agentes'];
let falhou = 0;
for (const s of SUITES) {
  const r = spawnSync(process.execPath, [path.join(__dirname, s + '.js'), TMP], { cwd: RAIZ, encoding: 'utf8', timeout: 600000 });
  const ult = (r.stdout || '').trim().split('\n').pop() || '';
  const ok = r.status === 0 && !/FALHA|FALHOU [1-9]/.test(ult) && /PASSARAM|FALHOU 0/.test(ult);
  if (!ok) falhou++;
  console.log(`${ok ? 'ok  ' : 'FALHA'} ${s}: ${ult.slice(0, 80)}`);
  if (!ok) console.log((r.stdout || '').split('\n').filter(l => /FALH|ERRO/.test(l)).slice(0, 10).join('\n') + (r.stderr || '').slice(0, 500));
}
if (!process.argv.includes('--rapido')) {
  const r = spawnSync(process.execPath, [path.join(RAIZ, 'simulador', 'clientes_falsos.js'), TMP, '1000', '101', '2026-11-10T10:00'], { cwd: TMP, encoding: 'utf8', timeout: 900000 });
  const m = (r.stdout || '').match(/(\d+) conversas com problema/);
  const ok = r.status === 0 && m && m[1] === '0';
  if (!ok) falhou++;
  console.log(`${ok ? 'ok  ' : 'FALHA'} clientes_falsos (1000): ${m ? m[1] + ' com problema' : 'sem resultado'}`);
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log(falhou ? `\n${falhou} ITEM(NS) FALHARAM` : '\nTUDO PASSOU');
process.exit(falhou ? 1 : 0);
