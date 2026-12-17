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
const novo=()=>{ estado=''; };
// gírias
novo(); r=fala('qro 2 bandeija'); ok(['adicionar_outro','endereco','endereco_opcao'].includes(r.etapa) && /2x 30 ovos/.test(r.mensagem),'qro 2 bandeija', r.mensagem.slice(0,50));
r=fala('só isso, obrigado'); ok(r.etapa==='endereco','"só isso, obrigado" continua', r.etapa);
novo(); r=fala('oi, quanto tá a bandeja?'); ok(r.etapa==='precos','oi + quanto tá', r.etapa);
novo(); r=fala('vcs entregam hj?'); ok(/Hoje/.test(r.mensagem) || /hoje/i.test(r.mensagem),'vcs entregam hj', r.mensagem.slice(0,80));
novo(); r=fala('quanto fica 3 bandejas?'); ok(/R\$ 76,50/.test(r.mensagem),'quanto fica 3 → R$ 76,50', r.mensagem.slice(0,60));
novo(); r=fala('vende por dúzia?'); ok(/bandejas/.test(r.mensagem),'dúzia');
novo(); r=fala('faz desconto pra 10 bandejas?'); ok(/atendente/.test(r.mensagem) && r.acao==='responder','desconto → atendente', r.mensagem.slice(0,60));
novo(); r=fala('posso pagar na entrega?'); ok(/somente \*Pix\*/.test(r.mensagem),'pagar na entrega → só Pix');
novo(); r=fala('vc é robô?'); ok(/automático/.test(r.mensagem),'é robô');
novo(); r=fala('vcs tem ovo?'); ok(/Temos sim/.test(r.mensagem),'tem ovo', r.mensagem.slice(0,40));
novo(); r=fala('posso retirar aí?'); ok(/retirada/.test(r.mensagem),'retirar');
novo(); r=fala('estão abertos?'); ok(/Atendimento pelo WhatsApp/.test(r.mensagem),'abertos');
novo(); r=fala('?'); ok(/Estou aqui/.test(r.mensagem),'"?"');
// reclamação
novo(); r=fala('meu pedido não chegou ainda'); ok(r.acao==='humano','não chegou → Marta');
novo(); r=fala('vieram 2 ovos quebrados'); ok(r.acao==='humano','quebrados → Marta');
novo(); r=fala('demorou, valeu!'); ok(r.acao!=='humano','"demorou" (gíria) não é reclamação', r.acao);
novo(); r=fala('não recebi a chave pix'); ok(r.acao!=='humano' && /chave/i.test(r.mensagem),'não recebi a chave → manda chave', r.mensagem.slice(0,60));
// confirmação solta
novo(); fala('quero 1 bandeja'); fala('2'); fala('Rua A, 10, Centro'); fala('Maria'); r=fala('terça'); ok(r.etapa==='confirmacao','chegou no resumo', r.etapa);
r=fala('quando chega?'); ok(/27\/10/.test(r.mensagem) && r.etapa==='confirmacao','quando chega no resumo', r.mensagem.slice(0,80));
r=fala('sim pode confirmar por favor'); ok(r.acao==='confirmar','sim pode confirmar por favor', r.acao);
novo(); fala('quero 1 bandeja'); fala('2'); fala('Rua A, 10, Centro'); fala('Maria'); fala('terça'); r=fala('sim, mas muda o nome'); ok(r.acao!=='confirmar','"sim, mas muda o nome" não confirma', r.etapa);
novo(); fala('quero 1 bandeja'); fala('2'); fala('Rua A, 10, Centro'); fala('Maria'); fala('terça'); r=fala('👍'); ok(r.acao==='confirmar','👍 confirma');
// quantidade
novo(); fala('2'); r=fala('só uma'); ok(['adicionar_outro','endereco','endereco_opcao'].includes(r.etapa) && /1x/.test(r.mensagem),'só uma', r.etapa);
novo(); fala('2'); r=fala('2x'); ok(['adicionar_outro','endereco','endereco_opcao'].includes(r.etapa) && /2x/.test(r.mensagem),'2x');
// datas
novo(); fala('quero 1 bandeja'); fala('2'); fala('Rua A, 10, Centro'); fala('Maria'); r=fala('fim de semana'); ok(E().dataEntrega==='2026-10-31','fim de semana → sábado', E().dataEntrega);
novo(); fala('quero 1 bandeja'); fala('2'); fala('Rua A, 10, Centro'); fala('Maria'); r=fala('de manhã'); ok(E().dataEntrega==='2026-10-31','de manhã → sábado', E().dataEntrega);
novo(); fala('quero 1 bandeja'); fala('2'); fala('Rua A, 10, Centro'); fala('Maria'); r=fala('a noite'); ok(E().dataEntrega==='2026-10-27','à noite → terça', E().dataEntrega);
novo(); fala('quero 1 bandeja'); fala('2'); fala('Rua A, 10, Centro'); fala('Maria'); r=fala('semana que vem'); ok(E().dataEntrega==='2026-11-03','semana que vem → ter 03/11', E().dataEntrega);
novo(); fala('quero 1 bandeja'); fala('2'); fala('Rua A, 10, Centro'); fala('Maria'); r=fala('5ª feira'); ok(E().dataEntrega==='2026-10-29','5ª feira', E().dataEntrega);
novo(); fala('quero 1 bandeja'); fala('2'); fala('Rua A, 10, Centro'); fala('Maria'); r=fala('depois de amanhã'); ok(r.etapa==='data_entrega' && /não tem entrega/.test(r.mensagem),'depois de amanhã (quarta) → sem entrega', r.mensagem.slice(0,50));
// pedido completo numa mensagem
novo(); r=fala('Boa tarde! Quero 2 bandejas pra quinta, Rua das Flores, 123, Centro, em nome de Maria Souza'); ok(/2x/.test(r.mensagem) && E().dataEntrega==='2026-10-29' && /Rua das Flores, 123/.test(E().endereco) && E().recebedor.startsWith('Maria'),'pedido completo', JSON.stringify([E().dataEntrega,E().endereco,E().recebedor,E().bairro]));
r=fala('não'); ok(r.etapa==='confirmacao' && /Maria/.test(r.mensagem) && /29\/10/.test(r.mensagem),'pula direto para o resumo', r.etapa+' '+r.mensagem.slice(0,90));
novo(); r=fala('quero 3 bandejas para sábado na rua joão pessoa 45'); ok(E().dataEntrega==='2026-10-31' && /jo[aã]o pessoa 45/i.test(E().endereco),'endereço sem vírgula', JSON.stringify([E().dataEntrega,E().endereco]));
r=fala('não'); ok(['bairro','recebedor'].includes(r.etapa),'pede o que falta', r.etapa);
// 3 não entendi → Marta
novo(); fala('quero 1 bandeja'); fala('2'); fala('Rua A, 10, Centro'); fala('Maria'); fala('terça'); r=fala('xpto'); r=fala('blabla'); ok(/atendente/.test(r.mensagem),'2º não entendi sugere atendente'); r=fala('zzz'); ok(r.acao==='humano','3º não entendi chama a Marta', r.acao);
// voltar
novo(); fala('2'); r=fala('voltar'); ok(r.etapa!=='quantidade' || /Voltar/.test(r.mensagem),'voltar na quantidade', r.etapa);
// saudação crua
novo(); r=fala('oii boa tarde'); ok(r.etapa==='menu' && !/Não entendi/.test(r.mensagem),'oii boa tarde');
novo(); fala('oi'); r=fala('muito obrigado'); ok(/Por nada/.test(r.mensagem),'muito obrigado');
console.log(`\n${falhas ? 'FALHAS: '+falhas : 'TODOS OS '+oks+' TESTES PASSARAM'}`);
