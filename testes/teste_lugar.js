// 23/12 — pergunta de entrega com LUGAR: "conseguem entregar no centro da China até amanhã?" não pode virar "Sim! Tem entrega amanhã".
const fs = require('fs'), path = require('path');
const RealDate = Date, T = new RealDate('2026-12-23T10:00:00-03:00').getTime();
global.Date = class extends RealDate { constructor(...a) { if (a.length === 0) super(T); else super(...a); } static now() { return T; } };
const RAIZ = path.join(__dirname, '..');
const { criarConversa } = require(path.join(RAIZ, 'pagina', 'motor.js'));
const det = fs.readFileSync(path.join(RAIZ, 'bot', 'det.js'), 'utf8');
let ok = 0, f = 0; const t = (c, n) => { if (c) { ok++; console.log('  ✔', n); } else { f++; console.log('  ✘', n); } };
const falar = (...ms) => { const c = criarConversa(det); return ms.map(m => c.enviar(m)).pop(); };

for (const m of ['Vao conseguir entregar no centro da china até amanha?', 'entregam na China amanhã?', 'entregam até na lua kkk', 'moro na china, entregam amanhã?', 'quero 2 pra china', 'entregam em outro estado?', 'sou de Minas, entregam?']) {
  const r = falar('oi', m); t(/somente em \*Itaverde\/SP\*/.test(r.respostas[0]) && !/Sim!/.test(r.respostas[0]) && !r.avisos.length, `"${m}": explica a área e não incomoda a dona`);
}
for (const [m, c] of [['vocês entregam em Pindamonhangaba amanhã?', 'Pindamonhangaba'], ['entregam em Caçapava sábado', 'Caçapava'], ['vcs entregam aqui no rio de janeiro hoje?', 'Rio de Janeiro'], ['quero 2 pra Pinda', 'Pindamonhangaba']]) {
  const r = falar('oi', m); t(!/Sim!/.test(r.respostas[0]) && r.respostas[0].includes(c) && r.avisos.length === 1 && r.avisos[0].includes(c), `"${m}": explica e avisa a dona da procura`);
}
let r = falar('oi', 'quero 2 pra quinta', 'entregam na China?');
t(r.etapa === 'endereco' && r.comanda.quantidade === 2 && !r.comanda.endereco && /Informe o endereço/.test(r.respostas[0]), 'no meio do pedido: explica, mantém o carrinho e pede o endereço');
for (const m of ['entregam em Quiririm quinta?', 'entregam na avenida Itália amanhã?', 'entrega no bairro Santos sábado?', 'entrega pra Lorena amanhã?', 'entrega pra Salvador amanhã?', 'entregam no centro amanhã?']) {
  r = falar('oi', m); t(r.etapa === 'data_pre' && /^Em \*Itaverde\/SP\*, tem entrega/.test(r.respostas[0]), `"${m}": mostra a data, deixando clara a cidade`);
}
for (const m of ['entrega amanhã?', 'entregam em casa sábado?', 'entregam no fim de semana?', 'da pra entregar no meu trabalho amanhã?', 'chega até sábado?', 'entregam em Itaverde sábado?']) {
  r = falar('oi', m); t(r.etapa === 'data_pre' && /^Sim!/.test(r.respostas[0]), `"${m}": continua respondendo "Sim"`);
}
r = falar('oi', 'quero 2 pra quinta', 'Avenida Itália, 100, Centro'); t(/Itália, 100/.test(r.comanda.endereco), 'Avenida Itália continua sendo endereço');
console.log(f ? `FALHAS: ${f}` : `TODOS OS ${ok} TESTES PASSARAM`);
process.exit(f ? 1 : 0);
