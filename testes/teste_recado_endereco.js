// 23/12 — recado na tela do endereço ("só chego às 20h") não vira endereço; "quero 2 sabado" guarda a quantidade.
const fs = require('fs'), path = require('path');
const RealDate = Date, T = new RealDate('2026-11-10T10:00:00-03:00').getTime();
global.Date = class extends RealDate { constructor(...a) { if (a.length === 0) super(T); else super(...a); } static now() { return T; } };
const RAIZ = path.join(__dirname, '..');
const { criarConversa } = require(path.join(RAIZ, 'pagina', 'motor.js'));
const det = fs.readFileSync(path.join(RAIZ, 'bot', 'det.js'), 'utf8');
let ok = 0, f = 0; const t = (c, n) => { if (c) { ok++; console.log('  ✔', n); } else { f++; console.log('  ✘', n); } };
const falar = (...ms) => { const c = criarConversa(det); return ms.map(m => c.enviar(m)).pop(); };
const END = 'Rua das Flores, 100, Centro';

for (const m of ['só chego às 20h', 'só chego em casa depois das 20h', 'antes das 20h por favor', 'só tem gente a partir das 19', 'deixa na portaria', 'não vou estar em casa', 'me liga quando chegar']) {
  const r = falar('oi', 'quero 2 pra quinta', m);
  t(r.etapa === 'endereco' && !r.comanda.endereco && /Anotado/.test(r.respostas[0]) && /endereço/.test(r.respostas[0]), `"${m}": anota o recado e pede o endereço de novo`);
}
let r = falar('oi', 'quero 2 pra quinta', 'só chego às 20h', END, 'Ana');
t(r.etapa === 'confirmacao' && r.comanda.endereco === 'Rua das Flores, 100, Centro - obs: só chego às 20h, Itaverde/SP', 'o recado aparece no resumo, junto do endereço certo');
r = falar('oi', 'quero 2 pra quinta', END + ', só chego às 20h');
t(r.etapa === 'recebedor' && r.comanda.bairro === 'Centro' && /obs: só chego às 20h/.test(r.comanda.endereco), 'endereço e recado na mesma mensagem');
r = falar('oi', 'quero 2 pra quinta', 'Rua das Flores, Centro', 'deixa na portaria', '100');
t(/Rua das Flores/.test(r.comanda.endereco) && /100/.test(r.comanda.endereco) && /obs: deixa na portaria/.test(r.comanda.endereco), 'recado antes do número que faltava não perde a rua');
r = falar('oi', 'quero 2 pra quinta', END, 'Ana', '2', '2', 'só chego às 20h');
t(r.etapa === 'confirmacao' && /^Rua das Flores, 100, Centro - obs: só chego às 20h/.test(r.comanda.endereco), 'alterando o endereço: o recado não apaga o endereço');
for (const e of ['Rua das Flores, 100', 'Rua 7 de Setembro, 20, Centro', 'Condomínio Sol, bloco 2 ap 30', 'perto da padaria do Zé, 30', 'Avenida Tiradentes 1500 casa 2']) {
  r = falar('oi', 'quero 2 pra quinta', e);
  t(Boolean(r.comanda.endereco) && !/obs:/.test(r.comanda.endereco), `"${e}": continua sendo endereço`);
}
for (const [m, q, d] of [['quero 2 sabado', 2, '2026-11-14'], ['quero duas quinta', 2, '2026-11-12'], ['quero 4 quinta feira', 4, '2026-11-12'], ['quero 3 hoje', 3, '2026-11-10']]) {
  r = falar('oi', m); t(r.comanda.quantidade === q && r.comanda.data === d, `"${m}": ${q} para ${d}`);
}
r = falar('oi', 'quero 14 sabado'); t(r.etapa === 'quantidade' && r.comanda.data === '2026-11-14' && !r.comanda.quantidade, '"quero 14 sabado" (sábado é dia 14): pergunta a quantidade em vez de adivinhar');
r = falar('oi', 'quero 2 amanha'); t(r.comanda.quantidade === 2 && !r.comanda.data && /não tem entrega/.test(r.respostas[0]), '"quero 2 amanha" sem entrega: guarda a quantidade e avisa do dia');
console.log(f ? `FALHAS: ${f}` : `TODOS OS ${ok} TESTES PASSARAM`);
process.exit(f ? 1 : 0);
