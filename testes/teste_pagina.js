// Página de demonstração: o pagina/motor.js liga o bot/det.js ao navegador. Aqui testamos o motor sem navegador.
const fs = require('fs'), path = require('path');
const RealDate = Date, T = new RealDate('2026-11-10T10:00:00-03:00').getTime();
global.Date = class extends RealDate { constructor(...a) { if (a.length === 0) super(T); else super(...a); } static now() { return T; } };
const RAIZ = path.join(__dirname, '..');
const { criarConversa } = require(path.join(RAIZ, 'pagina', 'motor.js'));
const det = fs.readFileSync(path.join(RAIZ, 'bot', 'det.js'), 'utf8');
let ok = 0, f = 0; const t = (c, n) => { if (c) { ok++; console.log('  ✔', n); } else { f++; console.log('  ✘', n); } };
const falar = (c, ...ms) => ms.map(m => c.enviar(m)).pop();

let c = criarConversa(det), r = falar(c, 'oi');
t(/Granja Exemplo/.test(r.respostas[0]) && r.comanda === null, 'começa no menu, sem nada anotado');
r = falar(c, 'quero 2 pra quinta');
t(r.comanda.quantidade === 2 && r.comanda.data === '2026-11-12' && r.comanda.situacao === 'rascunho', 'comanda mostra quantidade e dia');
r = falar(c, 'na verdade 3', 'Rua das Flores, 100, Centro', 'Ana, pode deixar na portaria');
t(r.comanda.quantidade === 3 && r.comanda.recebedor === 'Ana' && /portaria/.test(r.comanda.endereco), 'comanda acompanha a correção, o nome e o recado');
r = falar(c, 'sim');
t(r.pedido && r.pedido.numero_pedido === 101 && r.comanda.situacao === 'confirmado', 'confirma e gera o pedido #101');
t(/^000201/.test(r.respostas[2]) && /540576\.50/.test(r.respostas[2]) && /00000000-0000-4000-8000-000000000000/.test(r.respostas[2]), 'Pix com o valor certo e a chave fictícia');
t(r.avisos.length === 1 && /Pedido novo #101/.test(r.avisos[0]), 'avisa a dona do pedido novo');
r = falar(c, 'cadê meu pedido?'); t(/#101/.test(r.respostas[0]), 'encontra o pedido depois');
r = falar(c, 'vieram 3 ovos quebrados'); t(r.avisos.length === 1 && /quebrados/.test(r.avisos[0]), 'reclamação vira aviso');
r = falar(c, 'quero cancelar', 'sim'); t(r.comanda.situacao === 'cancelado' && r.temPedido === false, 'cancela depois de perguntar');
r = falar(c, 'quero cancelar', 'sim'); t(/Não encontrei/.test(r.respostas[0]), 'sem pedido aberto, não cancela nada');
c = criarConversa(det); r = falar(c, 'oi', 'blergh zzz'); t(r.notas.length === 1 && r.respostas.length === 1, 'mensagem confusa: avisa que a IA está desligada e responde');

// Toda sugestão que a página oferece precisa ser entendida pelo bot na etapa em que aparece.
const antes = { menu: ['oi'], endereco: ['oi', 'quero 2 pra quinta'], recebedor: ['oi', 'quero 2 pra quinta', 'Rua das Flores, 100, Centro'], bairro: ['oi', 'quero 2 pra quinta', 'Rua das Flores, 100'],
  quantidade: ['oi', '2'], confirmacao: ['oi', 'quero 2 pra quinta', 'Rua das Flores, 100, Centro', 'Ana'], data_entrega: ['oi', 'quero 2', 'Rua das Flores, 100, Centro', 'Ana'], data_pre: ['oi', 'entregam hoje?'],
  cancelar_pergunta: ['oi', 'quero 2 pra quinta', 'Rua das Flores, 100, Centro', 'Ana', 'sim', 'quero cancelar'] };
antes.pedido = antes.cancelar_pergunta.slice(0, 5);
const app = fs.readFileSync(path.join(RAIZ, 'pagina', 'app.js'), 'utf8');
const SUG = new Function('return ' + app.match(/const SUGESTOES = (\{[\s\S]*?\n  \});/)[1])();
const [, comPedido, semPedido] = app.match(/temPedido\s*\?\s*(\[[^\]]+\])\s*:\s*(\[[^\]]+\])/);
SUG.pedido = new Function('return ' + comPedido)(); SUG.menu = new Function('return ' + semPedido)();
for (const [etapa, itens] of Object.entries(SUG)) {
  const ruins = itens.filter(s => { const x = criarConversa(det); const e = falar(x, ...antes[etapa]).etapa; const q = x.enviar(s);
    return (!['menu', 'pedido'].includes(etapa) && e !== etapa) || /Não entendi|não estou conseguindo/.test(q.respostas.join('\n')) || !q.respostas.length; });
  t(!ruins.length, `sugestões de "${etapa}" são entendidas${ruins.length ? ': ' + ruins.join(' | ') : ''}`);
}
console.log(f ? `FALHAS: ${f}` : `TODOS OS ${ok} TESTES PASSARAM`);
process.exit(f ? 1 : 0);
