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
const fala = (msg, c=CF) => { const r = run(det, { estadoPedidoRaw: estado }, { 'CONFIGURAÇÃO - EDITE AQUI': c, 'Dados': { message: msg }, 'Preparar histórico do cliente': hist })[0].json; estado = r.estadoJson; return r; };
const E=()=>JSON.parse(estado);
agora('2026-10-26T13:14');
const falaN=(m)=>{ const r=run(det,{estadoPedidoRaw:estado},{'CONFIGURAÇÃO - EDITE AQUI':CF,'Dados':{message:m},'Preparar histórico do cliente':hist,'Interpretar mensagem com IA':{text:'NAO_SEI'}})[0].json; estado=r.estadoJson; return r; };
const falaIA=(m,json)=>{ const r1=run(det,{estadoPedidoRaw:estado},{'CONFIGURAÇÃO - EDITE AQUI':CF,'Dados':{message:m},'Preparar histórico do cliente':hist})[0].json;
  if(r1.acao!=='ia') { estado=r1.estadoJson; return {r1}; }
  const r2=run(det,{text:json},{'CONFIGURAÇÃO - EDITE AQUI':CF,'Dados':{message:m},'Preparar histórico do cliente':hist,'Interpretar mensagem com IA':{text:json},'Ler estado pedido determinístico':{estadoPedidoRaw:r1.estadoJson}})[0].json;
  estado=r2.estadoJson; return {r1,r2}; };
let x;
// endereço sem número reconhecível pelas regras
estado=''; falaN('quero 1 bandeja');
x=falaIA('moro na das acacias número trezentos e quatorze jd california','{"rua":"das acacias","numero":"314","complemento":null,"bairro":"jd california","nome":null}');
ok(x.r1.acao==='ia' && /endereço de entrega/.test(x.r1.iaPrompt),'endereço difícil chama a IA');
ok(x.r2 && /Faltou o \*número\*/.test(x.r2.mensagem),'IA inventou o número (314 não está escrito) → descarta', x.r2&&x.r2.mensagem.slice(0,40));
estado=''; falaN('quero 1 bandeja');
x=falaIA('é na das acacias 314 lá no jd califórnia, casa de esquina','{"rua":"das acacias","numero":"314","complemento":"casa de esquina","bairro":"jd califórnia","nome":null}');
ok(!x.r2 || (x.r2.etapa==='recebedor' && /das Acácias|das acacias/i.test(JSON.parse(estado).endereco)),'IA lê endereço bagunçado', x.r1.acao+' '+(x.r2?x.r2.etapa+' '+JSON.parse(estado).endereco+' | '+JSON.parse(estado).bairro:''));
// rua inventada
estado=''; falaN('quero 1 bandeja');
x=falaIA('fica perto da padaria do zé','{"rua":"Rua das Flores","numero":"10","complemento":null,"bairro":"Centro","nome":null}');
ok(!x.r2 || !/Flores/.test(JSON.parse(estado).endereco||''),'rua inventada é descartada', x.r2&&JSON.parse(estado).endereco);
// nome
estado=''; falaN('quero 1 bandeja'); falaN('Rua A, 10, Centro');
x=falaIA('é pra minha mãe, a Maria Aparecida','{"rua":null,"numero":null,"complemento":null,"bairro":null,"nome":"Maria Aparecida"}');
ok(x.r1.acao==='ia' && x.r2 && JSON.parse(estado).recebedor==='Maria Aparecida','IA tira o nome da frase', x.r2&&JSON.parse(estado).recebedor);
estado=''; falaN('quero 1 bandeja'); falaN('Rua A, 10, Centro');
x=falaIA('vai ser entregue para minha vizinha','{"rua":null,"numero":null,"complemento":null,"bairro":null,"nome":"Joana"}');
ok(!x.r2 || JSON.parse(estado).recebedor!=='Joana','nome inventado é descartado', x.r2&&JSON.parse(estado).recebedor);
// nome simples não chama IA
estado=''; falaN('quero 1 bandeja'); falaN('Rua A, 10, Centro'); x=falaIA('Jefferson ou Beatriz','{}'); ok(x.r1.acao!=='ia' && JSON.parse(estado).recebedor==='Jefferson ou Beatriz','nome simples não chama IA');
// endereço limpo não chama IA
estado=''; falaN('quero 1 bandeja'); x=falaIA('R das Acácias, 314 jd Califórnia','{}'); ok(x.r1.acao!=='ia','endereço limpo não chama IA', x.r1.acao);
// IA fora do ar (resposta vazia) → segue como antes
estado=''; falaN('quero 1 bandeja'); x=falaIA('moro na das acacias','');
ok(x.r2 && /Faltou o \*número\*/.test(x.r2.mensagem),'IA sem resposta → comportamento normal');
// bairro
estado=''; falaN('quero 1 bandeja'); falaN('Av. Independência 500');
x=falaIA('fica no jardim das nações perto do posto','{"rua":null,"numero":null,"complemento":null,"bairro":"jardim das nações","nome":null}');
ok(x.r2 && JSON.parse(estado).bairro==='jardim das nações','IA tira o bairro da frase', x.r2&&JSON.parse(estado).bairro);
console.log(`\n${falhas ? 'FALHAS: '+falhas : 'TODOS OS '+oks+' TESTES PASSARAM'}`);
