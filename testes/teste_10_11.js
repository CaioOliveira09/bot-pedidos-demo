// 10/11 — "quero 2 pra quinta" e "menu" com pedido em andamento.
const fs=require('fs'),path=require('path');const DIR=process.argv[2];
const RealDate=Date;let T=new RealDate('2026-11-10T10:00:00-03:00').getTime();global.Date=class extends RealDate{constructor(...a){if(a.length===0)super(T);else super(...a);}static now(){return T;}};
const sub1=JSON.parse(fs.readFileSync(path.join(DIR,fs.readdirSync(DIR).find(f=>f.includes('SUB 01'))),'utf8'));
const det=sub1.nodes.find(n=>n.name==='Atendimento determinístico do cliente').parameters.jsCode;
const B30={codigo:'30B',tipo:'BRANCO',quantidadeOvos:30,nome:'30 ovos Brancos',preco:25.5,ativo:true,estoqueLivre:60};
const CF={aceitarPedidos:true,controleEstoqueAtivo:true,pixAtivo:true,pixCopiaECola:true,chavePix:'x',pixNomeRecebedor:'X',pagamentoNaEntrega:false,atendimento24h:false,atendimentoSegSexInicio:8,atendimentoSegSexFim:16,atendimentoSabInicio:7.5,atendimentoSabFim:9,opcoesDataEntrega:3,tiposOvos:[{codigo:'BRANCO',nome:'Ovos Brancos',ativoMenu:true}],catalogoProdutos:[B30]};
const run=(json,nodes)=>{const $=n=>{if(!(n in nodes))throw new Error('nó '+n);return{item:{json:nodes[n]},first:()=>({json:nodes[n]}),all:()=>[].concat(nodes[n]).map(j=>({json:j}))};};return new Function('$','$json','$input',det)($,json,{all:()=>[]})[0].json;};
const N=m=>({'CONFIGURAÇÃO - EDITE AQUI':CF,'Dados':{message:m,chatId:'5599900000000@c.us',pushName:'Cliente'},'Preparar histórico do cliente':{historicoEncontrado:false},'Pedidos do cliente (bot)':{pedidos:[],primeira_vez:0}});
const conversa=(msgs)=>{let est='',r;for(const m of msgs){T+=30000;r=run({estadoPedidoRaw:est},N(m));if(r.acao==='ia')r=run({text:'NAO_SEI'},{...N(m),'Interpretar mensagem com IA':{text:'NAO_SEI'},'Ler estado pedido determinístico':{estadoPedidoRaw:est}});est=r.estadoJson||est;}return {r,st:JSON.parse(est||'{}')};};
let ok=0,f=0;const t=(c,n)=>{if(c){ok++;console.log('  ✔',n)}else{f++;console.log('  ✘',n)}};
const q=(st)=>(st.carrinho||[]).reduce((a,i)=>a+i.q,0);
for (const [txt,nq,dia] of [['quero 2 pra quinta',2,'2026-11-12'],['quero 3 pro sabado',3,'2026-11-14'],['queria duas pra quinta',2,'2026-11-12'],['quero 4 para quinta feira',4,'2026-11-12']]) {
  for (const antes of [[],['oi'],['oi','1']]) {
    const {r,st}=conversa([...antes,txt]);
    t(q(st)===nq && st.dataEntrega===dia && r.etapa==='endereco', `"${txt}" depois de [${antes.join(',')}] → ${nq} bandejas, dia ${dia}, pede endereço`);
  }
}
{ const {r}=conversa(['quero 2']); t(/Anotei|endere/i.test(r.mensagem) || r.etapa==='endereco' || r.etapa==='data_entrega','"quero 2" sozinho continua funcionando'); }
const base=['quero 2 pra quinta','Rua das Flores, 100, Centro','Ana'];
{ const {r,st}=conversa([...base,'menu']); t(/pedido em andamento/.test(r.mensagem) && q(st)===2 && st.etapa==='confirmacao','"menu" no resumo pergunta antes e mantém o carrinho'); }
{ const {r,st}=conversa([...base,'menu','1']); t(st.etapa==='confirmacao' && q(st)===2 && /Resumo/.test(r.mensagem),'"1" continua o pedido e mostra o resumo'); }
{ const {r,st}=conversa([...base,'menu','2']); t(st.etapa==='menu' && q(st)===0,'"2" sai e vai para o menu'); }
{ const {st}=conversa(['quero 2 pra quinta','menu','Rua das Flores, 100, Centro']); t(q(st)===2 && /Flores/.test(st.endereco||''),'"menu" na tela do endereço e depois o endereço: segue o pedido'); }
{ const {r,st}=conversa(['oi','menu']); t(st.etapa==='menu' && /Granja Exemplo/.test(r.mensagem),'"menu" sem pedido vai direto ao menu'); }
console.log(f?`FALHAS: ${f}`:`TODOS OS ${ok} TESTES PASSARAM`);
