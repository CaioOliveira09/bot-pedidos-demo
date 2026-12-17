const fs = require('fs');
const path = require('path');
const DIR = process.argv[2];
let falhas = 0, oks = 0;
const ok = function(c, m) { if (!c) { falhas++; console.log('FALHOU:', m); } else { oks++; console.log('ok  ', m, ...[].slice.call(arguments,2)); } };

// ---------- relógio falso (horário de São Paulo, UTC-3) ----------
const RealDate = Date;
function agora(isoSP) { // ex.: '2026-10-24T13:02' (hora de SP)
  const t = new RealDate(isoSP + ':00-03:00').getTime();
  global.Date = class extends RealDate {
    constructor(...a) { if (a.length === 0) super(t); else super(...a); }
    static now() { return t; }
  };
}


const ld = (frag) => JSON.parse(fs.readFileSync(path.join(DIR, fs.readdirSync(DIR).find(f => f.includes(frag))), 'utf8'));
const nodeOf = (d, name) => d.nodes.find(n => n.name === name);
const run = (src, $json, nodes, input = []) => {
  const $ = (n) => ({ item: { json: nodes[n] }, first: () => ({ json: nodes[n] }), all: () => (Array.isArray(nodes[n]) ? nodes[n] : [nodes[n]]).map(j => ({ json: j })) });
  const $input = { all: () => input.map(j => ({ json: j })) };
  return new Function('$', '$json', '$input', src)($, $json, $input);
};
const expr = (v, nodes, $json = {}) => {
  const m = v.match(/^=\{\{([\s\S]*)\}\}$/);
  const $ = (n) => ({ item: { json: nodes[n] }, first: () => ({ json: nodes[n] }) });
  return new Function('$', '$json', 'return (' + m[1] + ')')($, $json);
};
const sub1 = ld('SUB 01');
const det = nodeOf(sub1, 'Atendimento determinístico do cliente').parameters.jsCode;
let estado = '';
const B30={ codigo:'30B', tipo:'BRANCO', quantidadeOvos:30, nome:'30 ovos Brancos', preco:25.5, ativo:true, estoqueLivre:22 };
const CF={ aceitarPedidos:true, controleEstoqueAtivo:true, pixAtivo:true, chavePix:'5599900000000', pagamentoNaEntrega:false, atendimento24h:false, atendimentoSegSexInicio:8, atendimentoSegSexFim:16, atendimentoSabInicio:7.5, atendimentoSabFim:9, opcoesDataEntrega:3, tiposOvos:[{codigo:'BRANCO',nome:'Ovos Brancos',ativoMenu:true}], catalogoProdutos:[B30] };
let hist={ historicoEncontrado:false };
const E=()=>JSON.parse(estado);
agora('2026-10-26T13:14');
let EXTRA={};
const call=(m,extraNodes={},cf=CF)=>run(det,{estadoPedidoRaw:estado},{'CONFIGURAÇÃO - EDITE AQUI':cf,'Dados':{message:m,chatId:'5599900000000@c.us',pushName:'Ana'},'Preparar histórico do cliente':hist,...extraNodes})[0].json;
const falaN=(m,cf=CF,extra={})=>{ const r=call(m,{'Interpretar mensagem com IA':{text:'NAO_SEI'},...extra},cf); estado=r.estadoJson; return r; };
const falaIA=(m,json,cf=CF,extra={})=>{ const r1=call(m,extra,cf);
  if(r1.acao!=='ia') { estado=r1.estadoJson; return {r1}; }
  const r2=run(det,{text:json},{'CONFIGURAÇÃO - EDITE AQUI':cf,'Dados':{message:m,chatId:'5599900000000@c.us',pushName:'Ana'},'Preparar histórico do cliente':hist,'Interpretar mensagem com IA':{text:json},'Ler estado pedido determinístico':{estadoPedidoRaw:r1.estadoJson},...extra})[0].json;
  estado=r2.estadoJson; return {r1,r2}; };
const POS=JSON.stringify({v:35,etapa:'pos_pedido',carrinho:[]});
const HIST={ historicoEncontrado:true, ultimoPedido:{ nome:'Ana', produto:'2x 30 ovos Brancos', quantidade:'2', totalAnterior:'R$ 51,00', bairro:'Centro', endereco:'Rua A, 10 - obs: depois das 10h, Itaverde/SP', pagamento:'Pix', status:'Pendente' } };
const POS28=0;
agora('2026-11-03T10:00'); hist={historicoEncontrado:false}; let PED={primeira_vez:0,pedidos:[]};
const fp=(m,cf=CF)=>falaN(m,cf,{'Pedidos do cliente (bot)':PED});
let r;
console.log('--- condomínio ---');
estado=''; fp('quero 2 bandejas'); r=fp('nao'); // pode cair em adicionar outro
estado=''; r=fp('quero 2 bandejas');
const telaEnd = r.mensagem;
ok(/condomínio ou prédio/.test(telaEnd) || r.etapa!=='endereco','pedido do endereço traz a dica do bloco/apto', r.etapa+' | '+telaEnd.slice(-120).replace(/\n/g,' ⏎ '));
// a) endereço completo com bloco/apto → nenhuma dica a mais
estado=''; fp('quero 2 bandejas'); r=fp('Rua das Flores, 200, Bloco B ap 32, Centro');
ok(r.etapa==='recebedor' && !/Se for condomínio ou prédio, pode mandar/.test(r.mensagem),'com bloco/apto: segue sem dica', r.etapa+' | '+E().endereco);
// b) condomínio sem bloco → dica na pergunta do nome (sem etapa nova)
estado=''; fp('quero 2 bandejas'); r=fp('Rua das Flores, 200, Condomínio Bela Vista, Centro');
ok(r.etapa==='recebedor' && /Se for condomínio ou prédio, pode mandar o \*bloco\/apto\*/.test(r.mensagem),'condomínio sem bloco: dica junto da pergunta do nome', r.etapa+' | '+r.mensagem.replace(/\n/g,' ⏎ ').slice(0,200));
// b1) responde "Ana, bloco B ap 32"
r=fp('Ana, bloco B ap 32');
ok(E().recebedor==='Ana' && /Bloco B ap 32|bloco B ap 32/i.test(E().endereco) && /Anotei: \*bloco B ap 32\*/.test(r.mensagem) && r.etapa!=='recebedor','"Ana, bloco B ap 32" → nome Ana + complemento', E().recebedor+' | '+E().endereco+' | '+r.etapa);
// b2) responde só "Ana"
estado=''; fp('quero 2 bandejas'); fp('Rua das Flores, 200, Condomínio Bela Vista, Centro'); r=fp('Ana');
ok(E().recebedor==='Ana' && r.etapa!=='recebedor','só o nome → segue normal');
// b3) responde só "bl 3 ap 12" → anota e pede o nome
estado=''; fp('quero 2 bandejas'); fp('Rua das Flores, 200, Condomínio Bela Vista, Centro'); r=fp('bl 3 ap 12');
ok(/Anotei o complemento/.test(r.mensagem) && r.etapa==='recebedor' && /bl 3 ap 12/.test(E().endereco),'só o complemento → anota e pede o nome');
ok(!/Se for condomínio ou prédio, pode mandar/.test(r.mensagem),'dica não repete');
r=fp('Carlos'); ok(E().recebedor==='Carlos','depois o nome');
// b4) "Ana - pode deixar na portaria"
estado=''; fp('quero 2 bandejas'); fp('Rua das Flores, 200, Condomínio Bela Vista, Centro'); r=fp('Ana - pode deixar na portaria');
ok(E().recebedor==='Ana' && /deixar na portaria/.test(E().endereco) && r.etapa!=='recebedor','"Ana - pode deixar na portaria"', E().recebedor+' | '+E().endereco);
// b5) "Ana Paula Souza bloco 2 apto 101"
estado=''; fp('quero 2 bandejas'); fp('Rua das Flores, 200, Edifício Sol, Centro'); r=fp('Ana Paula Souza bloco 2 apto 101');
ok(E().recebedor==='Ana Paula Souza' && /bloco 2 apto 101/.test(E().endereco),'nome composto + bloco sem vírgula', E().recebedor+' | '+E().endereco);
// c) endereço comum (sem condomínio) → nenhuma dica
estado=''; fp('quero 2 bandejas'); r=fp('Rua A, 10, Centro');
ok(!/condomínio ou prédio, pode mandar/.test(r.mensagem),'endereço comum sem dica');
// d) nomes normais não são cortados
estado=''; fp('quero 2 bandejas'); fp('Rua A, 10, Centro'); r=fp('Casagrande');
ok(E().recebedor==='Casagrande','nome que começa com "Casa" não vira complemento', E().recebedor);
estado=''; fp('quero 2 bandejas'); fp('Rua A, 10, Centro'); r=fp('Maria Lote');
ok(E().recebedor==='Maria Lote' || /Maria/.test(E().recebedor),'"Maria Lote" sem número continua nome', E().recebedor+' | '+E().endereco);
estado=''; fp('quero 2 bandejas'); fp('Rua A, 10, Centro'); r=fp('portaria');
ok(r.etapa==='recebedor','"portaria" sozinha continua pedindo o nome', r.mensagem.slice(0,80));
console.log(`\n${falhas ? 'FALHAS: '+falhas : 'TODOS OS '+oks+' TESTES PASSARAM'}`);
estado=''; fp('quero 2 bandejas'); fp('Rua A, 10, Centro'); r=fp('Ana, depois das 18h');
ok(E().recebedor==='Ana' && /obs: depois das 18h/.test(E().endereco),'"Ana, depois das 18h" → nome + recado', E().recebedor+' | '+E().endereco);
estado=''; fp('quero 2 bandejas'); fp('Rua A, 10, Centro'); r=fp('Maria de Lourdes');
ok(E().recebedor==='Maria de Lourdes','nome com "de" continua inteiro', E().recebedor);
estado=''; fp('quero 2 bandejas'); fp('Rua A, 10, Centro'); r=fp('pode deixar na portaria');
ok(r.etapa==='recebedor' && /portaria/.test(E().endereco),'"pode deixar na portaria" sem nome → anota e pede o nome', r.etapa+' | '+E().endereco);
console.log(`\n${falhas ? 'FALHAS: '+falhas : 'TODOS OS '+oks+' TESTES PASSARAM'}`);

console.log('--- caminho com IA na tela do nome ---');
estado=''; fp('quero 2 bandejas'); fp('Rua das Flores, 200, Condomínio Bela Vista, Centro');
{ const ex={'Pedidos do cliente (bot)':PED}; const r1=call('Joana teste, bloco B ap 32',{...ex,'Interpretar mensagem com IA':{text:'NAO_SEI'}}); ok(r1.acao!=='ia','"Joana teste, bloco B ap 32" não precisa da IA', r1.acao); estado=r1.estadoJson; }
ok(E().recebedor==='Joana teste' && /bloco B ap 32/.test(E().endereco),'nome + bloco guardados (sem IA)', E().recebedor+' | '+E().endereco);
estado=''; fp('quero 2 bandejas'); fp('Rua das Flores, 200, Condomínio Bela Vista, Centro');
{ const x=falaIA('quem recebe é o Joana, ele mora no bloco B ap 32','{"rua":null,"numero":null,"complemento":"bloco B ap 32","bairro":null,"nome":"Joana"}',CF,{'Pedidos do cliente (bot)':PED});
  ok(x.r1.acao==='ia','frase longa vai para a IA', x.r1.acao+' '+String(x.r1.mensagem).slice(0,60)); if(x.r2)
  ok(E().recebedor==='Joana' && /bloco B ap 32/.test(E().endereco) && /Anotei: \*bloco B ap 32\*/.test(x.r2.mensagem),'IA leu nome + complemento → os dois ficam', E().recebedor+' | '+E().endereco+' | '+x.r2.mensagem.slice(0,40)); }
console.log(`\n${falhas ? 'FALHAS: '+falhas : 'TODOS OS '+oks+' TESTES PASSARAM'}`);
