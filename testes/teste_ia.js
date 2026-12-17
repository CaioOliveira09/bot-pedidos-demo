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
// simula a 2ª passada com a resposta da IA
const falaIA=(m,cod)=>{ const st0=estado; const r1=run(det,{estadoPedidoRaw:estado},{'CONFIGURAÇÃO - EDITE AQUI':CF,'Dados':{message:m},'Preparar histórico do cliente':hist})[0].json;
  if(r1.acao!=='ia') { estado=r1.estadoJson; return {r1}; }
  const r2=run(det,{text:cod},{'CONFIGURAÇÃO - EDITE AQUI':CF,'Dados':{message:m},'Preparar histórico do cliente':hist,'Interpretar mensagem com IA':{text:cod},'Ler estado pedido determinístico':{estadoPedidoRaw:r1.estadoJson}})[0].json;
  estado=r2.estadoJson; return {r1,r2}; };
let x;
estado=''; fala('oi'); x=falaIA('quero dar uma olhada no que vcs vendem','1'); ok(x.r1.acao==='ia' && /Ver preços/.test(x.r1.iaPrompt) && x.r2.etapa==='precos','menu: IA escolhe 1 → preços', x.r2&&x.r2.etapa);
estado=''; fala('oi'); fala('2'); x=falaIA('vou querer umas bandejinha pra festa, seis','QTD:6'); ok(x.r2 && /6x/.test(x.r2.mensagem),'quantidade: QTD:6', x.r2&&x.r2.mensagem.slice(0,40));
estado=''; fala('quero 1 bandeja'); fala('Rua A, 10, Centro'); fala('Maria'); fala('terça'); x=falaIA('xablau total','1'); ok(x.r2 && x.r2.acao!=='confirmar' && /responder \*1\*/.test(x.r2.mensagem),'IA nunca confirma pedido (pede para responder 1)', x.r2&&x.r2.acao);
estado=''; fala('quero 1 bandeja'); fala('Rua A, 10, Centro'); fala('Maria'); fala('terça'); r=fala('opa, ta tudo certinho sim pode mandar'); ok(r.acao==='confirmar','"ta tudo certinho sim pode mandar" confirma');
estado=''; fala('quero 1 bandeja'); r=fala('deixa pra lá, não vou querer mais'); ok(r.etapa==='menu' && /cancelado/.test(r.mensagem),'deixa pra lá cancela rascunho');
estado=''; fala('oi'); x=falaIA('xyzabc','NAO_SEI'); ok(x.r2 && /Não entendi/.test(x.r2.mensagem) && x.r2.acao==='responder','NAO_SEI → não entendi normal');
estado=''; fala('oi'); x=falaIA('xablau total','ATENDENTE'); ok(x.r2 && x.r2.acao==='humano','ATENDENTE → Marta');
estado=''; fala('quero 1 bandeja'); x=falaIA('Rua sem nome','2'); ok(!x.r2 || x.r2.acao!=='ia','tela de texto não chama IA', x.r1.acao);
estado=''; fala('oi'); x=falaIA('xyzabc','NAO_SEI'); x=falaIA('xyzabc','NAO_SEI'); x=falaIA('xyzabc','NAO_SEI'); ok(x.r2 && x.r2.acao==='humano','3 falhas com IA → Marta', x.r2&&x.r2.acao);
const CFoff={...CF,iaFallback:false}; estado=''; const ro=run(det,{estadoPedidoRaw:''},{'CONFIGURAÇÃO - EDITE AQUI':CFoff,'Dados':{message:'xyzabc'},'Preparar histórico do cliente':hist})[0].json; ok(ro.acao==='responder','iaFallback:false desliga');
console.log(`\n${falhas ? 'FALHAS: '+falhas : 'TODOS OS '+oks+' TESTES PASSARAM'}`);
