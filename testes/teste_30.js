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
agora('2026-11-02T08:30'); hist={historicoEncontrado:false}; let PED={primeira_vez:0,pedidos:[]};
const fp=(m,cf=CF)=>falaN(m,cf,{'Pedidos do cliente (bot)':PED});
const fi=(m,json)=>falaIA(m,json,CF,{'Pedidos do cliente (bot)':PED});
let r;
const MSG='bom dia, queria 3 bandejas pra entregar na rua sete de setembro 450, centro. quem recebe é a Joana';
for (const ini of ['', JSON.stringify({v:35,etapa:'pos_pedido',carrinho:[]}), JSON.stringify({v:35,etapa:'menu',carrinho:[]}), JSON.stringify({v:35,etapa:'data_pre',carrinho:[],opcoesEntrega:['2026-11-03','2026-11-05','2026-11-07']})]) {
  estado=ini; const x=fi(MSG,'{"quantidade":3,"rua":"rua sete de setembro","numero":"450","complemento":null,"bairro":"centro","nome":"Joana"}');
  const rr=x.r2||x.r1; const st=E();
  ok(rr.etapa!=='data_pre' && ((st.carrinho||[]).some(i=>i.q===3)), 'pedido completo não vira pergunta de data (estado inicial: '+(ini?JSON.parse(ini).etapa:'vazio')+')', rr.etapa+' | carrinho '+JSON.stringify(st.carrinho)+' | end '+st.endereco+' | rec '+st.recebedor);
}
estado=''; r=fp('vocês entregam sábado?'); ok(r.etapa==='data_pre' && /Sábado/.test(r.mensagem),'"entregam sábado?" continua respondendo a data', r.etapa);
estado=''; r=fp('tem entrega amanhã?'); ok(r.etapa==='data_pre' && /Amanhã/.test(r.mensagem),'"tem entrega amanhã?"', r.etapa);
estado=''; r=fp('bom dia, entrega hoje?'); ok(r.etapa==='data_pre','"bom dia, entrega hoje?" ainda é pergunta de data', r.etapa+' '+r.mensagem.slice(0,50));
estado=''; r=fp('entrega dia 5?'); ok(r.etapa==='data_pre' && /05\/11/.test(r.mensagem),'"entrega dia 5?"', r.mensagem.slice(0,60));
estado=''; r=fp('bom dia'); ok(r.etapa==='menu','"bom dia" sozinho → menu', r.etapa);
console.log(`\n${falhas ? 'FALHAS: '+falhas : 'TODOS OS '+oks+' TESTES PASSARAM'}`);
estado=JSON.stringify({v:35,etapa:'data_pre',carrinho:[],opcoesEntrega:['2026-11-03','2026-11-05','2026-11-07']}); r=fp('2'); ok(/05\/11/.test(r.mensagem),'na tela de data, "2" continua escolhendo a quinta', r.mensagem.slice(0,60));
estado=JSON.stringify({v:35,etapa:'data_pre',carrinho:[],opcoesEntrega:['2026-11-03','2026-11-05','2026-11-07']}); r=fp('quinta'); ok(/05\/11/.test(r.mensagem),'"quinta" na tela de data', r.mensagem.slice(0,60));
console.log(`\n${falhas ? 'FALHAS: '+falhas : 'TODOS OS '+oks+' TESTES PASSARAM'}`);
console.log('--- qual o pix? ---');
const CFCC={...CF, pixCopiaECola:true, pixNomeRecebedor:'NOME DO RECEBEDOR', pixCidade:'ITAVERDE', chavePix:'00000000-0000-4000-8000-000000000000'};
PED={primeira_vez:0,pedidos:[{numero_pedido:21,status:'Na fila para 17h',pago:false,pagamento:'Pix',total_centavos:5100,data_entrega:'2026-11-03'}]};
estado=JSON.stringify({v:35,etapa:'menu',carrinho:[]}); r=fp('qual o pix?',CFCC);
ok(/Pix copia e cola/.test(r.mensagem) && r.extras.length===1 && /pedido \*#21\*/.test(r.mensagem) && /R\$ 51,00/.test(r.mensagem) && /^000201/.test(r.extras[0].texto) && !r.extras.some(e=>e.texto==='00000000-0000-4000-8000-000000000000'),'pedido aberto + copia e cola ligado → só o código com o valor', JSON.stringify(r.extras.map(e=>e.texto.slice(0,30))));
PED={primeira_vez:0,pedidos:[{numero_pedido:21,status:'Na fila para 17h',pago:true,pagamento:'Pix',total_centavos:5100}]};
estado=JSON.stringify({v:35,etapa:'menu',carrinho:[]}); r=fp('qual o pix?',CFCC);
ok(r.extras.length===1 && r.extras[0].texto==='00000000-0000-4000-8000-000000000000','sem pedido pendente → manda a chave', JSON.stringify(r.extras));
PED={primeira_vez:0,pedidos:[{numero_pedido:21,status:'Na fila para 17h',pago:false,pagamento:'Pix',total_centavos:5100}]};
estado=JSON.stringify({v:35,etapa:'menu',carrinho:[]}); r=fp('qual o pix?',CF);
ok(r.extras.length===1,'copia e cola desligado → só a chave (como antes)');
PED={primeira_vez:0,pedidos:[]};
console.log(`\n${falhas ? 'FALHAS: '+falhas : 'TODOS OS '+oks+' TESTES PASSARAM'}`);
