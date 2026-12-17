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

// ---------- 1) sintaxe ----------
for (const f of fs.readdirSync(DIR)) {
  const d = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  for (const n of d.nodes) {
    if (n.type === 'n8n-nodes-base.code') {
      try { new Function('$', '$json', '$input', 'return (async()=>{' + n.parameters.jsCode + '\n})'); }
      catch (e) { falhas++; console.log('SINTAXE', f, n.name, e.message); }
    }
    const walk = (v) => {
      if (typeof v === 'string' && v.startsWith('=')) {
        for (const m of v.matchAll(/\{\{([\s\S]*?)\}\}(?!\})/g)) {
          try { new Function('$', '$json', 'return (' + m[1] + ')'); }
          catch (e) { falhas++; console.log('EXPR', f, n.name, e.message, m[1].slice(0, 80)); }
        }
      } else if (v && typeof v === 'object') Object.values(v).forEach(walk);
    };
    walk(n.parameters);
  }
}
console.log('sintaxe verificada');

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
let r,x;
let PED={primeira_vez:0,pedidos:[]};
const fp=(m,cf=CF)=>falaN(m,cf,{'Pedidos do cliente (bot)':PED});
// relógio: sábado 31/10 09:00
agora('2026-10-31T09:00');
console.log('--- 0) recado fora das telas do pedido (falha real 31/10) ---');
hist=HIST; PED={primeira_vez:0,pedidos:[{numero_pedido:17,status:'Na fila para 17h',pago:false,pagamento:'Pix',data_entrega:'2026-10-31',endereco:'Rua A, 10, Itaverde/SP',bairro:'Centro'}]};
estado=JSON.stringify({v:35,etapa:'info_entrega'}); r=fp('Tenho veterinário às 9:30 horas');
ok(/Anotado/.test(r.mensagem) && r.extras.length===1 && /#17/.test(r.extras[0].texto) && r.extras[0].para==='marta','"Tenho veterinário às 9:30" → recado p/ Marta com o pedido', r.mensagem.slice(0,60));
PED={primeira_vez:0,pedidos:[]}; estado=JSON.stringify({v:35,etapa:'info_entrega'}); r=fp('Tenho veterinário às 9:30 horas');
ok(!/Anotado/.test(r.mensagem),'sem pedido em aberto, não vira recado');
console.log('--- 10) cliente irritado ---');
hist={historicoEncontrado:false}; estado=''; r=fp('isso é um absurdo, ninguém me responde');
ok(r.acao==='humano' && r.registro26 && r.registro26.tipo==='cliente_irritado','"absurdo" → Marta + cliente_irritado');
estado=''; fp('quero 2 bandejas'); fp('Rua A, 10, Centro'); fp('Maria'); r=fp('que porcaria de atendimento');
ok(r.acao==='humano' && r.registro26.tipo==='cliente_irritado','irritado no meio do pedido');
estado=''; fp('quero 2 bandejas'); r=fp('Rua Golpe de Mestre, 10, Centro'); ok(r.acao!=='humano','tela de endereço não dispara irritado');
console.log('--- 17) cadê meu pedido ---');
hist=HIST; PED={primeira_vez:0,pedidos:[{numero_pedido:17,status:'Na fila para 17h',pago:false,pagamento:'Pix',data_entrega:'2026-10-31',endereco:'Rua A, 10',bairro:'Centro'}]};
estado=''; r=fp('cadê meu pedido?'); ok(r.acao==='responder' && /#17/.test(r.mensagem) && /hoje, 8h às 13h/.test(r.mensagem) && /Pix ainda não/.test(r.mensagem),'na fila hoje', r.mensagem.slice(0,90));
PED.pedidos[0].status='Saiu para entrega'; PED.pedidos[0].atualizado_em='2026-10-31T11:40:00Z'; estado=''; r=fp('ja saiu?'); ok(/saiu para entrega \(às 08:40\)/.test(r.mensagem),'saiu', r.mensagem.slice(0,80));
PED.pedidos[0].status='Na fila para 17h'; PED.pedidos[0].data_entrega='2026-11-03'; estado=''; r=fp('que horas chega meu pedido'); ok(/Terça, 03\/11 — 18h às 21h/.test(r.mensagem),'marcado para outro dia', r.mensagem.slice(0,80));
PED.pedidos[0].data_entrega='2026-10-31'; agora('2026-10-31T14:00'); estado=''; r=fp('cade meu pedido'); ok(r.acao==='humano' && /passou do horário/.test(r.mensagem),'passou do horário → Marta');
agora('2026-10-31T09:00'); PED={primeira_vez:0,pedidos:[{numero_pedido:15,status:'Entregue',pago:true,pagamento:'Pix',data_entrega:'2026-10-29',atualizado_em:'2026-10-29T22:10:00Z'}]}; estado=''; r=fp('cadê meu pedido'); ok(/consta como \*entregue\*/.test(r.mensagem),'último entregue', r.mensagem.slice(0,70));
PED={primeira_vez:0,pedidos:[{numero_pedido:17,status:'Na fila para 17h',data_entrega:'2026-10-31'}]}; estado=''; r=fp('cadê meu pedido, veio quebrado'); ok(r.acao==='humano' && !/fila/.test(r.mensagem),'quebrado continua indo pra Marta');
PED={primeira_vez:0,pedidos:[]}; estado=''; r=fp('cadê meu pedido'); ok(r.acao==='humano','sem pedido → como antes (Marta)');
console.log('--- 21) boas-vindas / 7) último pedido ---');
hist={historicoEncontrado:false}; PED={primeira_vez:1,pedidos:[]}; estado=''; r=fp('oi');
ok(/Seja bem-vindo/.test(r.mensagem) && /Entrega \*grátis\*/.test(r.mensagem) && /1️⃣ Ver preços/.test(r.mensagem),'1ª vez → boas-vindas + menu');
PED={primeira_vez:0,pedidos:[]}; estado=''; r=fp('oi'); ok(!/bem-vindo/.test(r.mensagem),'2ª vez → menu normal');
PED={primeira_vez:1,pedidos:[]}; estado=''; r=fp('quero 2 bandejas'); ok(!/bem-vindo/.test(r.mensagem) && (E().carrinho||[]).some(i=>i.q===2),'1ª mensagem já é pedido → sem boas-vindas');
hist=HIST; PED={primeira_vez:0,pedidos:[]}; estado=''; r=fp('bom dia'); ok(/Seu último pedido: \*2x 30 ovos Brancos\* — escolha \*2\*/.test(r.mensagem),'cliente antigo → lembra o último pedido');
console.log('--- 32) dois últimos endereços ---');
hist=HIST; PED={primeira_vez:0,pedidos:[{numero_pedido:17,status:'Entregue',endereco:'Rua A, 10 - obs: x, Itaverde/SP',bairro:'Centro'},{numero_pedido:12,status:'Entregue',endereco:'Av. Independência, 500, Itaverde/SP',bairro:'Independência'}]};
estado=''; fp('quero fazer um pedido'); r=fp('1');
ok(/Outro endereço que você já usou:\* Av\. Independência, 500/.test(r.mensagem) && /4️⃣ Usar o outro endereço/.test(r.mensagem),'mostra os dois endereços', r.mensagem.slice(0,160));
r=fp('4'); ok(/Independência, 500/.test(E().endereco) && E().bairro==='Independência' && r.etapa==='recebedor','opção 4 usa o outro endereço', E().endereco+' | '+E().bairro);
PED={primeira_vez:0,pedidos:[{numero_pedido:17,status:'Entregue',endereco:'Rua A, 10, Itaverde/SP'}]}; estado=''; fp('quero fazer um pedido'); r=fp('1'); ok(!/4️⃣/.test(r.mensagem),'só um endereço → sem opção 4');

console.log('--- 12) dias sem entrega ---');
agora('2026-10-31T09:00'); hist={historicoEncontrado:false}; PED={primeira_vez:0,pedidos:[]};
const CFS={...CF, diasSemEntrega:[{data:'2026-11-03',motivo:'folga'}]};
estado=''; fp('quero 2 bandejas',CFS); fp('Rua A, 10, Centro',CFS); r=fp('Maria',CFS);
ok(!/03\/11/.test(r.mensagem.split('⚠️')[0]) && /Sem entrega em 03\/11 \(folga\)/.test(r.mensagem) && /Quinta, 05\/11/.test(r.mensagem),'terça 03/11 some das opções e aparece o aviso', r.mensagem.replace(/\n/g,' ⏎ ').slice(0,260));
estado=''; r=fp('entrega terça?',CFS); ok(!/03\/11 —/.test(r.mensagem),'"entrega terça?" não oferece a terça bloqueada', r.mensagem.replace(/\n/g,' ⏎ ').slice(0,120));
console.log('--- 31) ocorrência ---');
hist=HIST; PED={primeira_vez:0,pedidos:[{numero_pedido:15,status:'Entregue',pago:true,pagamento:'Pix',data_entrega:'2026-10-29'}]};
estado=''; r=fp('os ovos vieram quebrados'); ok(r.acao==='humano' && /\*foto\*/.test(r.mensagem) && /#15/.test(r.mensagem) && r.registro26.tipo==='ocorrencia' && /pedido #15/.test(r.registro26.etapa),'quebrado → pede foto + ocorrência no painel', r.registro26&&r.registro26.etapa);
estado=''; r=fp('ainda não chegou'); ok(r.acao==='humano' && r.registro26.tipo==='chamou_marta','"não chegou" continua como antes');
console.log(`\n${falhas ? 'FALHAS: '+falhas : 'TODOS OS '+oks+' TESTES PASSARAM'}`);
