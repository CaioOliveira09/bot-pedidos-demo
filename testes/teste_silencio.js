// 07/11 — guarda contra execução presa: mensagem antiga já respondida não gera nova resposta.
const fs=require('fs'),path=require('path');const DIR=process.argv[2];
const RealDate=Date;const T=new RealDate('2026-11-10T08:01:50-03:00').getTime();global.Date=class extends RealDate{constructor(...a){if(a.length===0)super(T);else super(...a);}static now(){return T;}};
const sub1=JSON.parse(fs.readFileSync(path.join(DIR,fs.readdirSync(DIR).find(f=>f.includes('SUB 01'))),'utf8'));
const det=sub1.nodes.find(n=>n.name==='Atendimento determinístico do cliente').parameters.jsCode;
const B30={codigo:'30B',tipo:'BRANCO',quantidadeOvos:30,nome:'30 ovos Brancos',preco:25.5,ativo:true,estoqueLivre:60};
const CF={aceitarPedidos:true,controleEstoqueAtivo:true,pixAtivo:true,chavePix:'x',pagamentoNaEntrega:false,atendimento24h:false,atendimentoSegSexInicio:8,atendimentoSegSexFim:16,atendimentoSabInicio:7.5,atendimentoSabFim:9,opcoesDataEntrega:3,tiposOvos:[{codigo:'BRANCO',nome:'Ovos Brancos',ativoMenu:true}],catalogoProdutos:[B30]};
const run=(json,nodes)=>{const $=n=>{if(!(n in nodes))throw new Error('nó '+n);return{item:{json:nodes[n]},first:()=>({json:nodes[n]}),all:()=>[].concat(nodes[n]).map(j=>({json:j}))};};return new Function('$','$json','$input',det)($,json,{all:()=>[]})[0].json;};
const N=(m,ts)=>{const o={'CONFIGURAÇÃO - EDITE AQUI':CF,'Dados':{message:m,chatId:'5599900000000@c.us',pushName:'Cliente'},'Preparar histórico do cliente':{historicoEncontrado:false},'Pedidos do cliente (bot)':[]};if(ts!==undefined)o['Webhook']={body:{payload:{timestamp:ts}}};return o;};
let ok=0,f=0;const t=(c,n)=>{if(c){ok++;console.log('  ✔',n)}else{f++;console.log('  ✘',n)}};
// 1) cliente manda "Olá" (msg da noite) e o bot responde às 08:00:59 (retomada)
const noite=Math.floor(new RealDate('2026-11-10T07:30:00-03:00').getTime()/1000); // 17/12: 32 min antes (mais de 3 h agora é silêncio — ver teste_atrasada)
const r1=run({estadoPedidoRaw:''},N('Olá',noite));
t(r1.acao==='responder' && /Granja Exemplo|Como posso/.test(r1.mensagem),'1ª vez responde normal (mensagem de meia hora antes, sem resposta depois)');
const st1=JSON.parse(r1.estadoJson); t(st1.resp29===T,'grava a hora da resposta');
// 2) a execução presa da mesma mensagem volta 1 min depois: silêncio
const r2=run({estadoPedidoRaw:r1.estadoJson},N('Olá',noite));
t(r2.acao==='silencio' && r2.mensagem==='','execução presa da mesma mensagem não responde de novo');
t(r2.estadoJson===r1.estadoJson,'estado fica igual');
// 3) mensagem nova (agora) segue normal
const r3=run({estadoPedidoRaw:r1.estadoJson},N('2',Math.floor(T/1000)-5));
t(r3.acao==='responder' && r3.etapa!=='menu','mensagem nova segue normal');
// 4) mensagem 3 min antes da última resposta (corrida normal): segue
const r4=run({estadoPedidoRaw:r1.estadoJson},N('2',Math.floor(T/1000)-180));
t(r4.acao==='responder','mensagem de poucos minutos antes ainda é respondida');
// 5) sem timestamp (mensagem reenviada pelo painel): segue
const r5=run({estadoPedidoRaw:r1.estadoJson},N('2'));
t(r5.acao==='responder','sem horário (painel) segue normal');
// 6) estado sem resp29 (conversa antiga): segue
const r6=run({estadoPedidoRaw:JSON.stringify({...st1,resp29:undefined})},N('Olá',noite));
t(r6.acao==='responder','conversa sem registro de resposta segue normal');
// 7) 17/12: mensagem da noite anterior (13 h de atraso): silêncio até o "Devolver e responder"
const r7=run({estadoPedidoRaw:''},N('Olá',Math.floor(new RealDate('2026-11-09T19:13:21-03:00').getTime()/1000)));
t(r7.acao==='silencio','mensagem com 13 h de atraso não é respondida sozinha');
console.log(f?`FALHAS: ${f}`:`TODOS OS ${ok} TESTES PASSARAM`);
