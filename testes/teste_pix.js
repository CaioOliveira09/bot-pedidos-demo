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
const CF={ aceitarPedidos:true, controleEstoqueAtivo:true, pixAtivo:true, chavePix:'5599900000000', pagamentoNaEntrega:false, opcoesDataEntrega:3, tiposOvos:[{codigo:'BRANCO',nome:'Ovos Brancos',ativoMenu:true}], catalogoProdutos:[B30] };
const CFold={...CF}; delete CFold.pagamentoNaEntrega;
const fala = (msg, c=CF) => { const r = run(det, { estadoPedidoRaw: estado }, { 'CONFIGURAÇÃO - EDITE AQUI': c, 'Dados': { message: msg }, 'Interpretar mensagem com IA': { text: 'NAO_SEI' }, 'Preparar histórico do cliente': { historicoEncontrado: false } })[0].json; estado = r.estadoJson; return r; };
const pedidoAteNome = (c) => { estado=''; fala('oi',c); fala('2',c); fala('1',c); fala('2',c); fala('Rua A, 10',c); fala('Centro',c); return fala('Joana',c); };
agora('2026-10-24T19:05');
let r=pedidoAteNome(CF);
ok(r.etapa==='data_entrega' && /^💳 \*Pagamento: Pix\*/.test(r.mensagem) && /Quando você quer receber/.test(r.mensagem) && !/Cartão|Dinheiro/.test(r.mensagem), 'só Pix: depois do nome vai direto para o dia (com aviso de Pix)');
ok(JSON.parse(estado).pagamento==='Pix', 'só Pix: estado com pagamento Pix');
r=fala('1'); ok(r.etapa==='confirmacao' && /\*Pagamento:\* Pix/.test(r.mensagem), 'só Pix: resumo mostra Pix');
r=fala('2'); ok(/4️⃣ Forma de pagamento/.test(r.mensagem), 'alterar mostra opção 4');
r=fala('4'); ok(r.etapa==='confirmacao' && /aceitamos \*somente Pix\*/.test(r.mensagem) && /Resumo/.test(r.mensagem), 'alterar → 4 avisa só Pix e volta ao resumo');
r=fala('1'); ok(r.acao==='confirmar' && r.dadosPedido.pagamento==='Pix', 'só Pix: confirma com pagamento Pix');
estado=''; fala('oi'); r=fala('3'); ok(/Pagamento: somente Pix/.test(r.mensagem), 'informações de entrega dizem só Pix');
// rascunho antigo com cartão
estado=JSON.stringify({v:35,etapa:'confirmacao',carrinho:[{codigo:'30B',q:1}],endereco:'Rua A, 10',bairro:'Centro',recebedor:'Joana',pagamento:'Cartão na entrega',dataEntrega:'2026-10-27'});
r=fala('qualquer'); r=fala('1'); r=fala('1');
ok((r.dadosPedido && r.dadosPedido.pagamento==='Pix') || /Pix/.test(r.mensagem), 'rascunho com cartão vira Pix', JSON.stringify(r).slice(0,200));
// sem a chave nova (config antiga) → 3 opções
r=pedidoAteNome(CFold); ok(r.etapa==='pagamento' && /2️⃣ Cartão na entrega/.test(r.mensagem), 'sem pagamentoNaEntrega=false: mostra as 3 opções');
console.log(`\n${falhas ? 'FALHAS: '+falhas : 'TODOS OS '+oks+' TESTES PASSARAM'}`);
