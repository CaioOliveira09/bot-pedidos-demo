const fs = require('fs');
const path = require('path');
const DIR = process.argv[2];
let falhas = 0, oks = 0;
const ok = (c, m) => { if (!c) { falhas++; console.log('FALHOU:', m); } else { oks++; console.log('ok  ', m); } };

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
const fala = (msg, c=CF) => { const r = run(det, { estadoPedidoRaw: estado }, { 'CONFIGURAÇÃO - EDITE AQUI': c, 'Dados': { message: msg }, 'Interpretar mensagem com IA': { text: 'NAO_SEI' }, 'Preparar histórico do cliente': hist })[0].json; estado = r.estadoJson; return r; };
const E=()=>JSON.parse(estado);
agora('2026-10-26T13:14');
let r;
// --- conversa real do cliente (26/10) ---
estado=''; r=fala('Ola!'); ok(r.etapa==='menu' && !/Não entendi/.test(r.mensagem), 'Ola! abre o menu sem "não entendi"', r.mensagem.slice(0,40));
r=fala('1'); ok(r.etapa==='precos','1 → preços');
r=fala('1'); ok(r.etapa==='quantidade','iniciar pedido → bandejas');
r=fala('1'); ok(['adicionar_outro','endereco','endereco_opcao'].includes(r.etapa),'1 bandeja');
r=fala('2'); ok(r.etapa==='endereco','continuar → endereço');
r=fala('Av. General de Divisão Luiz Paulo, 1200, Jardim das Nações'); ok(['recebedor','bairro'].includes(r.etapa),'endereço com número', r.etapa+' '+r.mensagem.slice(0,60));
if(r.etapa==='bairro') r=fala('Jardim das Nações');
r=fala('AP 133'); ok(r.etapa==='recebedor' && /Anotei o complemento/.test(r.mensagem) && /AP 133/.test(E().endereco), '"AP 133" vira complemento, não nome', E().endereco);
r=fala('Jefferson ou Beatriz'); ok(E().recebedor==='Jefferson ou Beatriz' && r.etapa==='data_entrega' && /Pagamento: Pix/.test(r.mensagem), 'nome certo e vai para o dia', r.etapa);
r=fala('Alterar local, consigo pegar no Itaverde Shopping?'); ok(r.etapa==='alter_endereco' && /endereço novo/.test(r.mensagem), '"Alterar local" pede endereço novo');
r=fala('StopCell no Itaverde Shopping, em frente a Democrata'); ok(r.etapa==='alter_bairro' && /bairro/i.test(r.mensagem), 'local sem número com referência é aceito', r.etapa+' | '+r.mensagem.slice(0,80));
r=fala('Centro'); ok(r.etapa==='data_entrega' && /Quando você quer receber/.test(r.mensagem), 'bairro → volta para o dia', r.etapa);
r=fala('terça'); ok(r.etapa==='confirmacao' && E().dataEntrega==='2026-10-27' && /StopCell/.test(r.mensagem) && /Jefferson ou Beatriz/.test(r.mensagem), '"terça" escolhe a data e mostra resumo', r.mensagem.slice(0,200));
r=fala('pode confirmar'); ok(r.acao==='confirmar' && r.dadosPedido.endereco.includes('StopCell') && r.dadosPedido.recebedor==='Jefferson ou Beatriz' && r.dadosPedido.pagamento==='Pix', '"pode confirmar" confirma');
// --- pedido rápido ---
estado=''; r=fala('Boa tarde, quero 2 bandejas'); ok(['adicionar_outro','endereco','endereco_opcao'].includes(r.etapa) && /Anotei: \*2x 30 ovos Brancos\*/.test(r.mensagem), 'quero 2 bandejas', r.etapa+' '+r.mensagem.slice(0,60));
r=fala('só isso'); ok(r.etapa==='endereco', '"só isso" continua');
r=fala('Rua das Flores'); ok(r.etapa==='endereco' && /Faltou o \*número\*/.test(r.mensagem), 'sem número pede número');
r=fala('123'); ok(['bairro','recebedor'].includes(r.etapa) && /Rua das Flores, 123/.test(E().endereco), 'número separado completa', E().endereco+' '+r.etapa);
// --- quantidade por texto ---
estado=''; fala('oi'); fala('2'); r=fala('duas bandejas'); ok(['adicionar_outro','endereco','endereco_opcao'].includes(r.etapa) && E().carrinho[0].q===2,'"duas bandejas"');
estado=''; fala('oi'); fala('2'); r=fala('10'); ok(['adicionar_outro','endereco','endereco_opcao'].includes(r.etapa) && E().carrinho[0].q===10,'"10" direto');
estado=''; fala('oi'); fala('2'); r=fala('4'); ok(r.etapa==='quantidade_livre','"4" ainda é outra quantidade');
r=fala('seis'); ok(['adicionar_outro','endereco','endereco_opcao'].includes(r.etapa) && E().carrinho[0].q===6,'"seis" na quantidade livre');
estado=''; fala('oi'); fala('2'); r=fala('1️⃣'); ok(['adicionar_outro','endereco','endereco_opcao'].includes(r.etapa) && E().carrinho[0].q===1,'emoji 1️⃣');
// --- datas ---
const ateData=()=>{ estado=''; fala('oi'); fala('2'); fala('1'); fala('2'); fala('Rua A, 10, Centro'); return fala('Maria'); };
r=ateData(); ok(r.etapa==='data_entrega','chegou no dia');
r=fala('dia 29'); ok(E().dataEntrega==='2026-10-29','"dia 29"');
r=ateData(); r=fala('sábado'); ok(E().dataEntrega==='2026-10-31','"sábado"');
r=ateData(); r=fala('segunda'); ok(r.etapa==='data_entrega' && /não tem entrega/.test(r.mensagem),'"segunda" explica que não tem');
r=ateData(); r=fala('amanhã'); ok(E().dataEntrega==='2026-10-27','"amanhã" (segunda → terça)');
r=ateData(); r=fala('qualquer dia'); ok(E().dataEntrega==='2026-10-27','"qualquer dia" pega a primeira');
r=ateData(); r=fala('banana'); r=fala('banana'); ok(/digite \*atendente\*/.test(r.mensagem),'2 "não entendi" → oferece atendente');
// --- resumo: mudar no meio ---
r=ateData(); fala('1'); r=fala('quero mudar o nome'); ok(r.etapa==='alter_recebedor','mudar nome no resumo'); r=fala('João'); ok(r.etapa==='confirmacao' && /João/.test(r.mensagem),'nome trocado volta ao resumo');
r=fala('trocar o dia'); ok(r.etapa==='data_entrega','trocar dia');
r=fala('2'); r=fala('mudar quantidade'); ok(r.etapa==='quantidade','mudar quantidade'); r=fala('3'); ok(r.etapa==='confirmacao' && E().carrinho[0].q===3,'quantidade nova e volta ao resumo', r.etapa);
// --- pós-pedido ---
estado=JSON.stringify({v:35,etapa:'pos_pedido',carrinho:[]});
r=fala('qual a chave pix?'); ok(/5599900000000/.test(r.mensagem+JSON.stringify(r.extras||[])),'chave pix depois do pedido');
r=fala('já paguei'); ok(/Marta confere o Pix/.test(r.mensagem),'já paguei');
r=fala('obrigado!'); ok(/Por nada/.test(r.mensagem),'obrigado');
r=fala('quando chega?'); ok(/terça 18h às 21h, quinta 18h às 21h e sábado 8h às 13h/.test(r.mensagem),'quando chega', r.mensagem);
r=fala('oi'); ok(r.etapa==='menu','oi depois do pedido abre menu');
// --- confirmações por palavra ---
estado=JSON.stringify({v:35,etapa:'adicionar_outro',carrinho:[{codigo:'30B',q:1}]}); r=fala('sim'); ok(r.etapa==='quantidade','"sim" adiciona outro');
hist={historicoEncontrado:true, ultimoPedido:{produto:'1x 30 ovos Brancos', totalAnterior:'R$ 25,50', endereco:'Rua B, 5, Centro', bairro:'Centro'}};
estado=''; fala('oi'); r=fala('quero fazer um pedido'); ok(r.etapa==='repetir','pedido por texto → repetir'); r=fala('igual ao último'); ok(r.etapa==='endereco_opcao','"igual ao último"'); r=fala('esse mesmo'); ok(r.etapa==='recebedor','"esse mesmo" usa endereço');
hist={historicoEncontrado:false};
// --- FAQ e atendente ---
estado=''; fala('oi'); r=fala('aceita cartão?'); ok(/somente \*Pix\*/.test(r.mensagem),'aceita cartão?');
r=fala('entregam em Tremembé?'); ok(/somente em \*Itaverde/.test(r.mensagem),'outra cidade');
r=fala('quanto custa?'); ok(r.etapa==='precos','quanto custa');
estado=''; r=fala('atendente'); ok(r.acao==='humano','"atendente" chama a Marta');
// --- nome com prefixo / saudação no nome ---
estado=''; fala('oi'); fala('2'); fala('1'); fala('2'); fala('Rua A, 10, Centro'); r=fala('oi'); ok(r.etapa==='recebedor' && /nome/.test(r.mensagem),'"oi" não vira nome'); r=fala('meu nome é Carla'); ok(E().recebedor==='Carla','"meu nome é Carla"');
// --- complemento no bairro ---
estado=''; fala('oi'); fala('2'); fala('1'); fala('2'); r=fala('Rua Joao Pessoa 45'); if(r.etapa==='bairro'){ r=fala('casa 2'); ok(r.etapa==='bairro' && /casa 2/.test(E().endereco),'complemento no bairro'); } else ok(true,'(bairro já veio)');
console.log(`\n${falhas ? 'FALHAS: '+falhas : 'TODOS OS '+oks+' TESTES PASSARAM'}`);
