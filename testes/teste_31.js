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

console.log('--- 1) Pix depois do pedido (falhas reais 30/10) ---');
hist=HIST; estado=POS; r=falaN('Pix');
ok(r.extras.length===1 && r.extras[0].texto==='5599900000000' && /R\$ 51,00/.test(r.mensagem) && r.etapa==='pos_pedido','"Pix" → chave sozinha num balão + valor', r.mensagem.slice(0,90));
estado=POS; r=falaN('Não tem uma com o valor certo ? 25,80 ?');
ok(r.extras.length===1 && /só a chave Pix/.test(r.mensagem),'"valor certo" com copia e cola desligado → explica e manda a chave', r.mensagem.slice(0,80));
estado=POS; r=falaN('Não tem uma com o valor certo ? 25,80 ?',{...CF,pixCopiaECola:true});
ok(r.extras.length===1 && /^000201/.test(r.extras[0].texto) && /540551\.00/.test(r.extras[0].texto) && /R\$ 51,00/.test(r.mensagem),'copia e cola ligado → explicação + código com R$ 51,00 (02/11: sem a chave solta)');
hist={historicoEncontrado:false}; estado=JSON.stringify({v:35,etapa:'menu'}); r=falaN('chave?');
ok(r.extras.length===1 && !/Valor/.test(r.mensagem),'"chave?" sem pedido → só a chave');
estado=''; falaN('quero 1 bandeja'); falaN('Rua A, 10, Centro'); falaN('Maria'); r=falaN('pix');
ok(r.extras.length===0 && /depois que você confirmar/.test(r.mensagem),'"pix" no meio do pedido → chave vai depois de confirmar');
estado=POS; hist=HIST; r=falaN('já fiz o pix');
ok(r.extras.length===1 && r.extras[0].para==='marta' && /diz que pagou/.test(r.extras[0].texto) && /confere o Pix/.test(r.mensagem),'"já fiz o pix" continua sendo "já paguei" e avisa a Marta (07/11)');

console.log('--- 2) Recado de entrega ---');
estado=POS; hist=HIST; r=falaN('Depois das 8:00 h ou depois das 10:00 h facilita pra mim');
ok(r.extras.length===1 && r.extras[0].para==='marta' && /facilita/.test(r.extras[0].texto) && /Anotado/.test(r.mensagem),'recado depois do pedido → avisa a Marta', r.mensagem.slice(0,70));
estado=''; hist={historicoEncontrado:false}; falaN('quero 2 bandejas'); falaN('Rua A, 10, Centro');
r=falaN('pode deixar no portão se não tiver ninguém');
ok(/Anotado/.test(r.mensagem) && E().obsEntrega && r.etapa==='recebedor' && !E().recebedor,'recado na tela do nome → anota e pergunta o nome de novo', r.etapa);
falaN('Maria'); r=E();
ok(/obs: pode deixar no portão/.test(r.endereco) && /Itaverde\/SP$/.test(r.endereco),'recado vai no endereço (o entregador vê)', r.endereco);
falaN('1'); ok(/obs: pode deixar/.test(falaN('x').mensagem+E().endereco),'resumo mostra o recado');
estado=''; falaN('quero 2 bandejas'); falaN('Rua A, 10, Centro'); falaN('Maria');
r=falaN('pode deixar com o porteiro');
ok(/Anotado/.test(r.mensagem) && /obs: pode deixar com o porteiro/.test(E().endereco) && E().etapa==='data_entrega','recado na tela da data', E().etapa+' '+E().endereco);
r=falaN('a tarde é melhor'); ok(E().etapa==='confirmacao' && !/obs: a tarde/.test(E().endereco),'"a tarde" na tela da data continua escolhendo a data (como antes)');
r=falaN('toca a campainha 2 vezes por favor'); ok(/Anotado/.test(r.mensagem) && /Resumo/.test(r.mensagem) && /campainha/.test(E().endereco),'recado no resumo → mostra o resumo de novo');
estado=POS; hist=HIST; r=falaN('que horas chega depois das 10?');
ok(!/Anotado/.test(r.mensagem),'pergunta de horário não vira recado', r.mensagem.slice(0,60));
estado=''; hist=HIST; falaN('quero fazer um pedido'); r=falaN('1');
ok(!/obs:/.test(E().endereco||'') ,'histórico: o recado antigo não volta no próximo pedido', E().etapa+' '+(E().endereco||''));

console.log('--- 6) O de sempre ---');
hist=HIST; estado=''; r=falaN('o de sempre');
ok(r.etapa==='repetir' && /Seu último pedido/.test(r.mensagem),'"o de sempre" → repetir último pedido');
estado=''; r=falaN('Na mesma ordem'); ok(r.etapa==='repetir','"Na mesma ordem" → repetir (falha real 29/10)');
hist={historicoEncontrado:false}; estado=''; r=falaN('quero igual da última vez'); ok(r.etapa!=='menu' || /pedido/i.test(r.mensagem),'sem histórico → começa pedido normal', r.etapa);

console.log('--- 7) Mensagens soltas ---');
hist={historicoEncontrado:false};
estado=''; r=falaN('https://vt.tiktok.com/EXEMPLO/'); ok(/não consigo abrir links/.test(r.mensagem) && !/Não entendi/.test(r.mensagem),'link no menu (falha real 28/10)');
estado=''; falaN('quero 2 bandejas'); falaN('Rua A, 10, Centro'); falaN('Maria'); r=falaN('https://www.instagram.com/p/xyz'); ok(/links/.test(r.mensagem) && r.etapa===E().etapa,'link no meio do pedido → continua');
estado=''; falaN('quero 2 bandejas'); falaN('Rua A, 10, Centro'); r=falaN('kkkkk'); ok(/^😊/.test(r.mensagem) && r.etapa==='recebedor' ? false : true,'risada em tela de texto não vira nome?');
estado=''; falaN('quero 2 bandejas'); falaN('Rua A, 10, Centro'); falaN('Maria'); r=falaN('😍😍'); ok(/^😊/.test(r.mensagem) && !/Não entendi/.test(r.mensagem),'emoji no meio do pedido → 😊 + tela atual');
estado=POS; hist=HIST; r=falaN('👍'); ok(!/Não entendi/.test(r.mensagem),'👍 depois do pedido', r.mensagem.slice(0,40));

console.log('--- 8) Cliente confuso ---');
hist={historicoEncontrado:false};
estado=''; r=falaN('não entendi'); ok(/Sem problema/.test(r.mensagem) && r.registro26 && r.registro26.tipo==='cliente_confuso','"não entendi" → explica + registra');
estado=''; falaN('quero 2 bandejas'); falaN('Rua A, 10, Centro'); falaN('Maria'); r=falaN('como assim?'); ok(/número/.test(r.mensagem) && r.registro26.tipo==='cliente_confuso','"como assim?" no pedido');
estado=''; r=falaN('??'); ok(r.registro26 && r.registro26.tipo==='cliente_confuso','"??" registra confuso');
estado=''; falaN('quero saber umas coisas aí'); r=falaN('quero saber umas coisas aí'); ok(r.registro26 && ['cliente_confuso','nao_entendeu'].includes(r.registro26.tipo),'mensagem repetida registra', r.registro26&&r.registro26.tipo);

console.log('--- 4) Pedido inteiro numa mensagem ---');
hist={historicoEncontrado:false};
estado=''; x=falaIA('manda duas bandejas pra das acacias 314 jd califórnia em nome da Beatriz','{"quantidade":2,"rua":"das acacias","numero":"314","complemento":null,"bairro":"jd califórnia","nome":"Beatriz"}');
ok(x.r1.acao==='ia' && /quantidade, rua, numero/.test(x.r1.iaPrompt),'pedido completo chama a IA leitora');
ok(x.r2 && (E().carrinho||[]).some(i=>i.q===2) && /das acacias/i.test(E().endereco) && E().recebedor==='Beatriz','IA preenche quantidade, endereço e nome', x.r2 && (x.r2.etapa+' | '+E().endereco+' | '+E().recebedor+' | '+JSON.stringify(E().carrinho)));
ok(x.r2 && /Anotei: \*2x/.test(x.r2.mensagem),'mostra o que anotou', x.r2 && x.r2.mensagem.slice(0,120));
estado=''; x=falaIA('quero 3 bandejas na rua sete de setembro 45 centro','{}');
ok(x.r1.acao!=='ia' && (E().carrinho||[]).some(i=>i.q===3) && /sete de setembro/i.test(E().endereco||''),'regra já resolve → não chama IA', x.r1.acao+' '+E().endereco);
estado=''; x=falaIA('manda 2 pra rua das flores 120 jd paulista','{"quantidade":5,"rua":"rua das flores","numero":"120","complemento":null,"bairro":"jd paulista","nome":"João"}');
ok(!(E().carrinho||[]).some(i=>i.q===5) && E().recebedor!=='João','IA inventou quantidade/nome → descarta', JSON.stringify(E().carrinho)+' '+E().recebedor);
estado=''; x=falaIA('quero ovos pra rua das flores 120','{"quantidade":120,"rua":"rua das flores","numero":"120","complemento":null,"bairro":null,"nome":null}');
ok(!(E().carrinho||[]).some(i=>i.q===120),'número da casa não vira quantidade', JSON.stringify(E().carrinho));
estado=''; x=falaIA('manda duas pra das acacias 314','');
ok(!x.r2 || x.r2.acao==='responder','IA fora do ar → segue normal', x.r2 && x.r2.etapa);

console.log('--- 3) Mensagens juntas ---');
hist={historicoEncontrado:false};
estado=''; r=falaN('x',CF,{'Juntar mensagens - coletar':{partes:['oi','bom dia','2']}}); ok(r.etapa!=='menu' || !/Não entendi/.test(r.mensagem),'"oi" + "bom dia" + "2" → opção 2', r.etapa);
estado=''; r=falaN('x',CF,{'Juntar mensagens - coletar':{partes:['quero','2 bandejas']}}); ok((E().carrinho||[]).some(i=>i.q===2),'"quero" + "2 bandejas" → 2 bandejas', JSON.stringify(E().carrinho));
estado=''; falaN('quero 1 bandeja'); r=falaN('x',CF,{'Juntar mensagens - coletar':{partes:['Rua das Acácias 314','jd Califórnia']}}); ok(/das Acácias/.test(E().endereco||'') && r.etapa==='recebedor','endereço em duas mensagens', r.etapa+' '+E().endereco+' | '+E().bairro);
estado=''; r=falaN('oi',CF,{'Juntar mensagens - coletar':{partes:['oi']}}); ok(/Granja Exemplo/.test(r.mensagem),'1 mensagem só: igual antes');

console.log('--- 2b) Localização (link do Maps) ---');
hist={historicoEncontrado:false};
estado=''; falaN('quero 2 bandejas'); r=falaN('https://maps.app.goo.gl/AbCdEf123');
ok(/Recebi a localização/.test(r.mensagem) && r.etapa==='endereco' && E().mapaLink,'só o link na tela do endereço → guarda e pede rua e número');
r=falaN('Rua A, 10, Centro'); ok(/mapa: https:\/\/maps\.app\.goo\.gl\/AbCdEf123/.test(E().endereco) && /Itaverde\/SP$/.test(E().endereco),'link vai no endereço', E().endereco);
estado=''; falaN('quero 2 bandejas'); r=falaN('Rua B, 20, Centro https://maps.google.com/?q=-10.00,-50.00');
ok(/Rua B, 20/.test(E().endereco) && /mapa: https:\/\/maps\.google\.com\/\?q=-10\.00%2C-50\.00/.test(E().endereco),'endereço + link na mesma mensagem', E().endereco);
falaN('Maria'); falaN('pode deixar com o porteiro'); ok(/obs: pode deixar com o porteiro/.test(E().endereco) && /mapa: https/.test(E().endereco),'recado e mapa juntos', E().endereco);
estado=POS; hist=HIST; r=falaN('https://maps.app.goo.gl/XyZ'); ok(r.extras.length===1 && r.extras[0].para==='marta','link depois do pedido → Marta');
estado=''; hist={historicoEncontrado:false}; r=falaN('https://maps.app.goo.gl/XyZ'); ok(/localização/.test(r.mensagem) && r.etapa==='menu','link no menu');
hist={historicoEncontrado:true,ultimoPedido:{...HIST.ultimoPedido,endereco:'Rua A, 10 - obs: x - mapa: https://maps.app.goo.gl/Q, Itaverde/SP'}}; estado=''; falaN('quero fazer um pedido'); falaN('1'); falaN('1');
ok(!/obs:|mapa:/.test(E().endereco||''),'endereço antigo volta limpo', E().endereco);
console.log('--- 4b) "rua 7 de setembro" não é data ---');
hist={historicoEncontrado:false}; estado=''; r=falaN('vcs entregam na rua 7 de setembro?'); ok(!/07\/11/.test(r.mensagem),'"rua 7 de setembro" não vira dia 7', r.mensagem.slice(0,70));
console.log(`\n${falhas ? 'FALHAS: '+falhas : 'TODOS OS '+oks+' TESTES PASSARAM'}`);
