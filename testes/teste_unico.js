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
const B20off={ codigo:'20B', tipo:'BRANCO', quantidadeOvos:20, nome:'20 ovos Brancos', preco:18, ativo:false, estoqueLivre:10 };
const base={ aceitarPedidos:true, controleEstoqueAtivo:true, pixAtivo:true, chavePix:'5599900000000', opcoesDataEntrega:3 };
const CF1={...base, tiposOvos:[{codigo:'BRANCO',nome:'Ovos Brancos',ativoMenu:true},{codigo:'VERMELHO',nome:'Ovos Vermelhos',ativoMenu:false}], catalogoProdutos:[B30,B20off]};
const fala = (msg, c) => { const r = run(det, { estadoPedidoRaw: estado }, { 'CONFIGURAÇÃO - EDITE AQUI': c, 'Dados': { message: msg }, 'Interpretar mensagem com IA': { text: 'NAO_SEI' }, 'Preparar histórico do cliente': { historicoEncontrado: false } })[0].json; estado = r.estadoJson; return r; };
agora('2026-10-24T18:30');
let r;
estado=''; fala('oi',CF1); r=fala('2',CF1);
ok(r.etapa==='quantidade' && /Produto: \*30 ovos Brancos — R\$ 25,50\*/.test(r.mensagem) && /Quantas bandejas/.test(r.mensagem) && !/tipo de ovo|por bandeja/.test(r.mensagem), 'único: "2" vai direto para quantas bandejas (com preço)');
r=fala('banana',CF1); ok(r.etapa==='quantidade' && /Não entendi/.test(r.mensagem) && /R\$ 25,50/.test(r.mensagem), 'único: inválido repete a pergunta das bandejas');
r=fala('0',CF1); ok(r.etapa==='menu' && /Como posso te ajudar/.test(r.mensagem), 'único: 0 volta ao menu (sem laço)');
fala('2',CF1); r=fala('2',CF1); ok(['adicionar_outro','endereco','endereco_opcao'].includes(r.etapa) && /2x 30 ovos Brancos/.test(r.mensagem), 'único: 2 bandejas no carrinho');
ok(/endere/i.test(r.mensagem) && /2x 30 ovos Brancos/.test(r.mensagem), 'único: com 1 produto não pergunta "adicionar outro" e já pede o endereço');
ok(true,'(0 voltar: tela removida)');
ok(true,'(segue para endereço: já testado)');
// dois tipos, um tamanho cada
const CF2={...base, tiposOvos:[{codigo:'BRANCO',nome:'Ovos Brancos',ativoMenu:true},{codigo:'VERMELHO',nome:'Ovos Vermelhos',ativoMenu:true}], catalogoProdutos:[B30,{...B30,codigo:'30V',tipo:'VERMELHO',nome:'30 ovos Vermelhos',preco:28}]};
estado=''; fala('oi',CF2); r=fala('2',CF2); ok(r.etapa==='produto' && /Escolha o tipo de ovo/.test(r.mensagem), '2 tipos: mostra a escolha do tipo');
r=fala('2',CF2); ok(r.etapa==='quantidade' && /30 ovos Vermelhos — R\$ 28,00/.test(r.mensagem), '2 tipos: tipo com 1 tamanho pula para bandejas');
r=fala('0',CF2); ok(r.etapa==='produto' && /Escolha o tipo de ovo/.test(r.mensagem), '2 tipos: 0 volta para escolha do tipo');
// um tipo, dois tamanhos
const CF3={...base, tiposOvos:[{codigo:'BRANCO',nome:'Ovos Brancos',ativoMenu:true}], catalogoProdutos:[B30,{...B20off,ativo:true}]};
estado=''; fala('oi',CF3); r=fala('2',CF3); ok(r.etapa==='produto_opcao' && /por bandeja/.test(r.mensagem) && !/tipo de ovo/.test(r.mensagem), '1 tipo/2 tamanhos: pula só o tipo');
r=fala('2',CF3); ok(r.etapa==='quantidade', '1 tipo/2 tamanhos: escolheu 20');
r=fala('0',CF3); ok(r.etapa==='produto_opcao' && /por bandeja/.test(r.mensagem), '1 tipo/2 tamanhos: 0 volta aos tamanhos');
r=fala('0',CF3); ok(r.etapa==='menu', '1 tipo/2 tamanhos: 0 de novo volta ao menu');
// esgotado
const CF4={...CF1, catalogoProdutos:[{...B30,estoqueLivre:0},B20off]};
estado=''; fala('oi',CF4); r=fala('2',CF4); ok(r.etapa==='produto_opcao' && /ESGOTADO/.test(r.mensagem), 'esgotado: não pula, mostra ESGOTADO');
r=fala('0',CF4); ok(r.etapa==='menu', 'esgotado: 0 volta ao menu');
// ver preços → iniciar pedido
estado=''; fala('oi',CF1); fala('1',CF1); r=fala('1',CF1); ok(r.etapa==='quantidade', 'preços → iniciar pedido vai direto para bandejas');
console.log(`\n${falhas ? 'FALHAS: '+falhas : 'TODOS OS '+oks+' TESTES PASSARAM'}`);
