// Procura segredos antes de commitar. Mostra so ARQUIVO e TIPO, nunca o valor. Saida 1 se achar algo.
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const PAD = [
  ['senha/segredo em .env', /^(?:[A-Z0-9_]*(?:PASSWORD|SECRET|API_KEY|TOKEN))=\S{6,}/m],
  ['chave OpenAI/Groq/Google', /\b(?:sk-[A-Za-z0-9_-]{20,}|gsk_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,})/],
  ['JWT (ex.: chave da API do n8n)', /\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\./],
  ['chave privada', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['UUID (possivel chave Pix)', /\b(?!00000000-0000-4000-8000-000000000000)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i],
  ['telefone 55DD...', /\b55(?!12900000000|129000000000|99900000000)\d{10,11}\b/],
  ['telefone (DD) 9xxxx-xxxx', /\(\d{2}\)\s?9(?!0000-?0000)\d{4}-?\d{4}/],
  ['ID de planilha Google', /docs\.google\.com\/spreadsheets\/d\/(?!PLANILHA_FALSA)[A-Za-z0-9_-]{20,}/],
  ['arquivo de backup/chave', /chave-recuperacao/],
];
const IGN = new Set(['.git', 'node_modules', '.tmp_testes', 'sessoes_cli']);
const achados = [];
(function andar(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (IGN.has(e.name) || e.name === 'segredos_permitidos.txt') continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) { andar(p); continue; }
    if (/\.(env|backup|rdb)$/i.test(e.name) || e.name === '.env') { achados.push([path.relative(R, p), 'arquivo proibido']); continue; }
    if (fs.statSync(p).size > 5e6) continue;
    const t = fs.readFileSync(p, 'utf8');
    for (const [nome, re] of PAD) if (re.test(t) && !(p.endsWith('varrer_segredos.js')) && !(p.endsWith('.gitignore') && nome === 'arquivo de backup/chave')) achados.push([path.relative(R, p), nome]);
  }
})(R);
const perm = new Set(fs.readFileSync(path.join(__dirname, 'segredos_permitidos.txt'), 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')));
const novos = achados.filter(([f, t]) => !perm.has(f.split(path.sep).join('/') + ' :: ' + t));
if (achados.length !== novos.length) console.log('(' + (achados.length - novos.length) + ' achado(s) já conferidos e liberados em scripts/segredos_permitidos.txt)');
achados.length = 0; achados.push(...novos);
if (!achados.length) { console.log('Varredura: 0 achados novos.'); process.exit(0); }
const cont = {}; for (const [, t] of achados) cont[t] = (cont[t] || 0) + 1;
console.log('Varredura: ' + achados.length + ' achado(s)'); for (const [f, t] of achados) console.log('  - ' + t + ' :: ' + f);
process.exit(1);
