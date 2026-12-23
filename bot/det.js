// Helpers embutidos nos nós Code; não dependem de módulos externos no n8n.
function inteiroBandejas(v) {
  const s=String(v ?? '').trim();
  const m=s.match(/^(\d+)(?:\s+bandejas?)?$/i);
  const n=m ? Number(m[1]) : NaN;
  return Number.isSafeInteger(n) && n>=1 && n<=999 ? n : null;
}
function valorMonetario(v) {
  let s=String(v ?? '').trim().replace(/^R\$\s*/i,'').trim();
  if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(s) && !/^\d+\.\d{1,2}$/.test(s)) return null;
  if(s.includes(',')) s=s.replace(/\./g,'').replace(',','.');
  else if(/^\d{1,3}(?:\.\d{3})+$/.test(s)) s=s.replace(/\./g,'');
  const n=Math.round(Number(s)*100);
  return Number.isSafeInteger(n) && n>=0 ? n : null;
}
function erroTroco(pagamento, totalCentavos) {
  const p=String(pagamento ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  if(!p.includes('dinheiro')) return '';
  if(/\bsem troco\b/.test(p)) return '';
  const m=p.match(/\btroco\s+(?:para|de)\s+(.+)$/);
  const valor=m ? valorMonetario(m[1]) : null;
  if(valor===null) return 'informe um valor válido para troco ou escolha sem troco';
  if(valor<totalCentavos) return 'o valor para troco precisa cobrir o total do pedido';
  return '';
}
function partesEnderecoSeguro(input) {
  const base=String(input ?? '').replace(/\s+/g,' ').trim()
    .replace(/(?:[,;]\s*|\s+[-–]\s+|\s+)Itaverde(?:\s*(?:[-\/]\s*|\s+)SP)?\s*$/i,'').trim();
  const partes=base.split(',').map(s=>s.trim()).filter(Boolean);
  const numero=/^(?:(?:n[º°o.]?|n[uú]mero)\s*[:.]?\s*)?(\d+[a-z]?|s\s*\/\s*n|sem\s+n[uú]mero)(?:\s*[-–]\s*(.+)|\s+(.+))?$/i;
  const complemento=s=>ehComplementoEndereco(s); // 04/11 — mesma lista (com bl, apt, torre, cond...)
  const bairroValido=s=>Boolean(s && !numero.test(s) && !complemento(s) && !/^(?:itaverde(?:\s*[-\/]?\s*sp)?|sp)$/i.test(s));
  let indice=-1, bairro='', temNumero=false;
  for(let i=1;i<partes.length;i++) {
    const m=partes[i].match(numero);
    if(m) { indice=i; temNumero=true; const bz=m[2]||m[3]; if(bairroValido(bz)) bairro=bz; break; }
  }
  if(!temNumero && partes[0]) {
    // Rua com número embutido: escolhe o último número que tenha uma rua antes.
    // "7 de Setembro" é parte do logradouro, e não número da residência.
    const re=/\s+(?:(?:n[º°o.]?|n[uú]mero)\s*[:.]?\s*)?(\d+[a-z]?|s\s*\/\s*n|sem\s+n[uú]mero)(?=$|[\s;-])/gi;
    let m;
    while((m=re.exec(partes[0]))!==null) {
      const rua=partes[0].slice(0,m.index).trim();
      const cauda=partes[0].slice(re.lastIndex).replace(/^[\s;–-]+/,'').trim();
      if(!/[A-Za-zÀ-ÿ]{2}/.test(rua) || /^(?:rua|avenida|av\.?|travessa|alameda|rodovia|estrada)$/i.test(rua) || /^(?:de|do|da|dos|das)\b/i.test(cauda)) continue;
      if(cauda && complemento(cauda)) { temNumero=true; indice=0; continue; }
      if(cauda && !bairroValido(cauda)) continue;
      temNumero=true; indice=0;
      bairro=cauda;
    }
  }
  if(temNumero && !bairro) {
    const candidatos=partes.slice(indice+1).filter(bairroValido);
    // Mais de um bloco textual pode ser referência/complemento não identificado.
    // Perguntar evita inventar um bairro.
    if(candidatos.length===1) bairro=candidatos[0];
    else if(candidatos.length>1) { const semLugar=candidatos.filter(s=>!LUGAR29.test(norm(s))); if(semLugar.length===1) bairro=semLugar[0]; } // 07/11
  }
  return {temNumero,bairro};
}


const c = $('CONFIGURAÇÃO - EDITE AQUI').first().json;
const d = { ...($('Dados').first().json || {}) };
// 31/10 — mensagens mandadas em sequência (poucos segundos) chegam juntas aqui.
let PARTES31=[];
try { const jm=$('Juntar mensagens - coletar').first().json; if (jm && Array.isArray(jm.partes)) PARTES31=jm.partes.map(x=>String(x ?? '').trim()).filter(Boolean); } catch (e) {}
if (PARTES31.length>1) {
  const triv31=t=>/^(oi+e*|ola+|opa|eai|e ai|ei|bom dia|boa tarde|boa noite|tudo bem|tudo bom|td bem|oi tudo bem|ola tudo bem|oi bom dia|oi boa tarde|oi boa noite|ola bom dia|ola boa tarde|ola boa noite|\?+)[!.,\s?]*$/i.test(String(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim());
  const uteis31=PARTES31.filter(t=>!triv31(t));
  const lista31=uteis31.length ? uteis31 : [PARTES31[PARTES31.length-1]];
  d.message=lista31.join(', ');
}
const h = (() => { const x={ ...($('Preparar histórico do cliente').first().json || {}) };
  if (x.ultimoPedido && typeof x.ultimoPedido==='object') { x.ultimoPedido={ ...x.ultimoPedido }; x.ultimoPedido.endereco=String(x.ultimoPedido.endereco ?? '').replace(/\s+-\s+(?:obs|mapa):.*?(?=\s+-\s+(?:obs|mapa):|,|$)/gi,''); }
  return x; })();
// 23/12 — corta mensagem gigante e junta espaços/caracteres invisíveis (texto enorme deixava o bot lento).
d.message=String(d.message ?? '').replace(/[\u200B-\u200F\u2060\uFEFF]/g,'').replace(/[^\S\n]+/g,' ').replace(/ ?\n ?/g,'\n').replace(/\n{3,}/g,'\n\n').slice(0,2000);
let msg = String(d.message ?? '').trim();
// 26/10 (3) — 2ª passada: a IA já leu a mensagem que o robô não entendeu.
let IA26_FEITA=false, IA26_COD='', IA26_RAW='', IA26_USOU=false;
try { const ia=$('Interpretar mensagem com IA').first().json; if (ia) { IA26_FEITA=true; IA26_RAW=String(ia.text ?? ia.output ?? ia.response ?? ''); IA26_COD=String(ia.text ?? ia.output ?? ia.response ?? '').split('\n')[0].trim().toUpperCase().replace(/[^A-Z0-9_:]/g,''); } } catch (e) {}
let msgOriginal = msg;
// 31/10 — mensagens extras (vão em balões separados, ex.: chave Pix sozinha) e marcação de cliente confuso.
let EXTRAS31=[], CONFUSO31=false, PREFIXO31='', IRRITADO31=false, OCORRENCIA31=false;
// 07/11 — trabalho, área rural, cidades vizinhas.
var FORA29='';
var LONGE_DATA32=false, DIA_NEG32=false; // 23/12
var QTD_PEDIDO29=/\b\d{1,3}\s*(?:bandejas?|band|duzias?|cartelas?)\b|\b(?:uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:bandejas?|duzias?|cartelas?)\b/; // 07/11
var ETAPAS_PED29=new Set(['repetir','repetir_indisponivel','produto','produto_opcao','quantidade','quantidade_livre','adicionar_outro','endereco_opcao','endereco','bairro','recebedor','pagamento','troco','data_entrega','confirmacao','confirmando','alterar_pre','alter_endereco','alter_bairro','alter_recebedor','alter_pagamento','alter_troco']); // mesma lista de etapasPedido (que é declarada mais abaixo)
var TRAB29=/\b(clinica|consultorio|loja|empresa|escritorio|farmacia|drogaria|mercado|supermercado|padaria|acougue|escola|colegio|creche|faculdade|hospital|posto|igreja|salao|academia|oficina|restaurante|lanchonete|hotel|fabrica|galpao|deposito|cartorio|prefeitura|trabalho|servico|firma|comercio|shopping)\b/;
var RURAL29=/\b(s n|sem numero|estrada|rodovia|km|sitio|fazenda|zona rural|rancho|haras)\b|\bchacara\b(?! do visconde)/;
var LUGAR29=/^(clinica|consultorio|loja|empresa|escritorio|farmacia|drogaria|mercado|supermercado|padaria|acougue|escola|colegio|creche|faculdade|hospital|posto|igreja|salao|academia|oficina|restaurante|lanchonete|hotel|fabrica|galpao|deposito|cartorio|prefeitura|chacara|sitio|fazenda|rancho|haras|km)\b/;
var NOMES_CIDADE29={pindamonhangaba:'Pindamonhangaba',pinda:'Pindamonhangaba',tremembe:'Tremembé',cacapava:'Caçapava','sao jose dos campos':'São José dos Campos',sjc:'São José dos Campos',jacarei:'Jacareí',guaratingueta:'Guaratinguetá',lorena:'Lorena',aparecida:'Aparecida','campos do jordao':'Campos do Jordão',roseira:'Roseira',potim:'Potim','sao paulo':'São Paulo','rio de janeiro':'Rio de Janeiro','monteiro lobato':'Monteiro Lobato','redencao da serra':'Redenção da Serra'};
// 31/10 (tarde) — dias sem entrega marcados no painel (feriado, folga, férias).
const SEM31=new Map((Array.isArray(c.diasSemEntrega) ? c.diasSemEntrega : []).map(x=>[String(x?.data ?? ''), String(x?.motivo ?? '').trim()]).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x[0])));
function avisoSem31(){
  const ag=odAgora(); const lim=new Date(ag.getFullYear(),ag.getMonth(),ag.getDate()+15);
  const itens=[...SEM31.entries()].filter(([ds])=>{ const dt=new Date(Number(ds.slice(0,4)),Number(ds.slice(5,7))-1,Number(ds.slice(8,10))); return dt>=new Date(ag.getFullYear(),ag.getMonth(),ag.getDate()) && dt<=lim && odDias(c).some(j=>Number(j.dia)===dt.getDay()); }).sort();
  if (!itens.length) return '';
  return '\n\n⚠️ ' + itens.map(([ds,mot])=>`Sem entrega em ${ds.slice(8,10)}/${ds.slice(5,7)}${mot ? ` (${mot})` : ''}`).join(' · ');
}
// 31/10 (tarde) — pedidos do cliente no PostgreSQL (situação, data, endereços) e se é a 1ª vez que ele fala com o bot.
let PED31={ primeira:false, pedidos:[], ok:false };
try { const j=$('Pedidos do cliente (bot)').first().json; if (j && Array.isArray(j.pedidos)) PED31={ primeira:Number(j.primeira_vez)>0, pedidos:j.pedidos, ok:true }; } catch (e) {}
function pedAberto31(){ return (PED31.pedidos||[]).find(p=>!/cancel|entregue/i.test(String(p.status||''))) || null; }

// ===== V35.29 — DIAS DE ENTREGA (terça/quinta 18h–21h, sábado 8h–13h) =====
const OD_DIAS_PADRAO=[{dia:2,nome:'Terça',inicio:18,fim:21,corte:16,liberar:16},{dia:4,nome:'Quinta',inicio:18,fim:21,corte:16,liberar:16},{dia:6,nome:'Sábado',inicio:8,fim:13,corte:0,liberar:7}];
const OD_SEMANA=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
function odDias(cfg){ return (Array.isArray(cfg?.diasEntrega)&&cfg.diasEntrega.length)?cfg.diasEntrega:OD_DIAS_PADRAO; }
function odAgora(){ return new Date(new Date().toLocaleString('en-US',{timeZone:'America/Sao_Paulo'})); }
function odYmd(dt){ return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`; }
function odJanelaHoje(cfg){ const sp=odAgora(); return odDias(cfg).find(j=>Number(j.dia)===sp.getDay())||null; }

// Datas que o cliente ainda pode escolher (respeita o corte de cada dia).
function odDatasDisponiveis(qtd){
  const agora=odAgora();
  const hoje=new Date(agora.getFullYear(),agora.getMonth(),agora.getDate());
  const out=[];
  for(let i=0;i<28 && out.length<qtd;i++){
    const dt=new Date(hoje); dt.setDate(hoje.getDate()+i);
    const j=odDias(c).find(x=>Number(x.dia)===dt.getDay());
    if(!j) continue;
    if(SEM31.has(odYmd(dt))) continue;
    if(i===0){ const corte=Number(j.corte||0); if(!(corte>0 && agora.getHours()<corte)) continue; }
    out.push(odInfo(odYmd(dt)));
  }
  return out.filter(Boolean);
}
function odInfo(ds){
  const m=String(ds??'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!m) return null;
  const dt=new Date(Number(m[1]),Number(m[2])-1,Number(m[3]));
  const j=odDias(c).find(x=>Number(x.dia)===dt.getDay());
  if(!j) return null;
  const agora=odAgora();
  const hoje=new Date(agora.getFullYear(),agora.getMonth(),agora.getDate());
  const dif=Math.round((dt-hoje)/86400000);
  return {data:ds, nome:j.nome||OD_SEMANA[dt.getDay()], inicio:Number(j.inicio), fim:Number(j.fim), dd:m[3], mm:m[2], hoje:dif===0, amanha:dif===1};
}
function odRotulo(o){
  if(!o) return '';
  const quando=o.hoje?`Hoje (${o.nome.toLowerCase()})`:(o.amanha?`Amanhã (${o.nome.toLowerCase()})`:o.nome);
  return `${quando}, ${o.dd}/${o.mm} — ${o.inicio}h às ${o.fim}h`;
}
function odRotuloAbs(o){ return o ? `${o.nome}, ${o.dd}/${o.mm} — ${o.inicio}h às ${o.fim}h` : ''; }
function dataEntregaValida(ds){ return Boolean(ds) && odDatasDisponiveis(10).some(o=>o.data===ds); }
function entregaRotuloAtual(){ return odRotulo(odInfo(st.dataEntrega)); }
// 07/11 — "só chego às 20h" / "antes das 10h": compara com a janela dos dias de entrega.
function horario29(t){
  const n=norm(t);
  if (/\b\d{1,3}\s*(?:min|minuto|minutos|minutinhos?)\b/.test(n)) return null; // "chego em 10 minutos" é tempo, não horário
  let m=n.match(/\b(?:so chego|chego|so estou|estou em casa|so tem gente|so vai ter gente|so fico|depois d[ao]s?|a partir d[ao]s?|apos as)\D{0,14}?(\d{1,2})(?::(\d{2})|h(\d{2})?)?\b/);
  if(m){ const H=Number(m[1])+Number(m[2]||m[3]||0)/60; if(H>=6 && H<=23) return {min:H}; }
  m=n.match(/\b(?:antes d[ao]s?|ate as)\s*(\d{1,2})(?::(\d{2})|h(\d{2})?)?\b/);
  if(m){ const H=Number(m[1])+Number(m[2]||m[3]||0)/60; if(H>=6 && H<=23) return {max:H}; }
  m=n.match(/(?:^|\s)(?:as|pelas|la pelas)\s*(\d{1,2})(?::(\d{2})|h(\d{2})?)?\b/); // 07/11: "quinta às 19h"
  if(m){ const H=Number(m[1])+Number(m[2]||m[3]||0)/60; if(H>=6 && H<=23) return {min:H,exato:true}; }
  return null;
}
// 07/11 — "sábado, deixa com o porteiro" / "quinta às 19h": guarda o recado junto com o dia.
// ===== 23/12 — CORREÇÕES DOS 10 TESTADORES (testes/teste_agentes.js) =====
function ehRua32(n){ return /\b(rua|r|av|avenida|travessa|tv|estrada|alameda|rodovia|praca|largo|viela|sitio|chacara|fazenda|condominio|cond|edificio|predio|residencial|bairro|jardim|jd|vila|vl|parque|pq|quadra|qd|lote|bloco|bl|apto|ap|apartamento|torre|conjunto)\b/.test(n); }
// "vinte e duas" → 22 (só os que o resto do código não conhece: 11 a 199).
function numExt32(t){
  const U={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9}, D={vinte:20,trinta:30,quarenta:40,cinquenta:50,sessenta:60,setenta:70,oitenta:80,noventa:90}, T={dez:10,onze:11,doze:12,treze:13,quatorze:14,catorze:14,quinze:15,dezesseis:16,dezessete:17,dezoito:18,dezenove:19};
  const u=Object.keys(U).join('|'), dz=Object.keys(D).join('|'), te=Object.keys(T).join('|');
  return String(t||'').replace(new RegExp(`\\b(?:(cento|cem)(?: e )?)?(?:(${dz})(?: e (${u}))?|(${te})|(?<=cento e )(${u}))\\b|\\bcem\\b`,'g'),(m,ce,d1,u1,t1,u2)=>{
    const v=(ce||m==='cem'?100:0)+(d1?D[d1]:0)+(u1?U[u1]:0)+(t1?T[t1]:0)+(u2?U[u2]:0); return v ? String(v) : m; });
}
// Tira da frase todo número que NÃO é quantidade (hora, data, dinheiro, telefone, pedido, casa...).
function semNumeroAlheio32(t){
  return numExt32(norm(String(t||'')).replace(/\s+/g,' '))
    .replace(/https?:\S+/g,' ').replace(/\b\d{5}-?\d{3}\b/g,' ')
    .replace(/(?:\(?\d{2}\)?\s*)?\d{4,5}[\s-]?\d{4}\b/g,' tel ')
    .replace(/\br\$\s*\d+(?:[.,]\d+)?/g,' din ').replace(/\b\d+(?:[.,]\d+)?\s*(?:reais|real|conto|contos|pila)\b/g,' din ')
    .replace(/\b\d{1,2}\s*[\/]\s*\d{1,2}(?:\s*\/\s*\d{2,4})?\b/g,' data ').replace(/\b\d{1,2}\s*[:h]\s*\d{0,2}\s*(?:h|hs|hrs)?\b/g,' hora ')
    .replace(/\b(?:as|das|pelas|ate as|apos as|la pelas|depois das|antes das|perto das)\s+\d{1,2}\b/g,' hora ')
    .replace(/\bdia\s+\d{1,2}\b/g,' data ').replace(/\b\d{1,2}\s+de\s+(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/g,' data ')
    .replace(/\b\d+\s*(?:min|minutos?|horas?|hrs?|anos?|dias?|filhos?|pessoas?|semanas?|vezes|km|metros?)\b/g,' ')
    .replace(/(?:\b(?:pedido|opcao|opc|casa|numero|n[ºo.])\s*|#\s*)\d+\b/g,' ');
}
const NQ32='(\\d{1,3}|uma|um|duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez)';
function vq32(x){ return Number(/^\d+$/.test(x) ? x : NUM_PALAVRA[x]); }
// Lê uma MUDANÇA de quantidade. Devolve {novo}, {casa} (pode ser o nº da casa), {duvida} ou null.
function mudancaQtd32(simJunto){
  if (!(st.carrinho||[]).length || catalogo.length!==1 || ehRua32(r26)) return null;
  if (st.endereco) { const cs=r26.match(/\b(?:numero|casa)(?: da casa)?(?: certo| correto)? (?:e|eh) (\d{1,5})\b/); if (cs) return {casaCerta:cs[1]}; }
  const q0=Number(st.carrinho[0].q)||0; let x=semNumeroAlheio32(msgOriginal);
  if (/\d+[.,]\d+/.test(x)) return /bandeja/.test(x) ? {duvida:true} : null;
  if (/\b(dobra|dobrar|dobro)\b/.test(x)) return {novo:q0*2};
  // "um/uma" só vale como número quando está no lugar de uma quantidade ("mais uma", "tira uma", "quero uma")
  x=x.replace(/\b(um|uma)\b(?!\s*(?:bandejas?|cartelas?)?\s*(?:$|[,.;!?]|por favor|so\b|em vez|e nao|a mais|a menos|pra mim|pra minha|pro meu))/g,' ').replace(/(^|[,.;!?]\s*|\b(?:e|eh|foi|tem|so|de)\s+)(?:um|uma)\s*$/,(m,a)=>/so\s*$/.test(a)?m:a);
  const cue=/\b(na verdade|alias|esquece|deixa pra la|nao quero mais|melhor|muda|mudar|mude|troca|trocar|altera|alterar|corrige|corrigir|ao inves|em vez|no lugar|errei|errado|quis dizer|me enganei|pensando bem|ops|quero|queria|coloca|bota|poe|acrescent\w*|adicion\w*|aument\w*|diminu\w*|reduz\w*|tira|tirar|tire|retira|retirar|mais|menos|sao|faltou|manda|so|apenas)\b/.test(x);
  const temBand=new RegExp(`\\b${NQ32}\\s*(?:bandejas?|cartelas?)\\b`).test(x);
  if (!cue && !temBand && !simJunto && !/\bnao\s*,|,\s*nao\b/.test(x)) return null;
  const B='(?:\\s*(?:bandejas?|cartelas?))?'; let m;
  if ((m=x.match(new RegExp(`\\bnao quero mais\\s+(?:as |os |essas? )?${NQ32}\\b`)))) return {duvida:true};
  if ((m=x.match(new RegExp(`${NQ32}${B}\\s*,?\\s*(?:em vez de|ao inves de|no lugar de|invez de)\\s*(?:as |das )?${NQ32}`)))) return {novo:vq32(m[1])};
  if ((m=x.match(new RegExp(`${NQ32}${B}\\s*,?\\s*nao\\s*,\\s*(?:sao |quero |e )?${NQ32}`)))) return {novo:vq32(m[2])};
  if ((m=x.match(new RegExp(`${NQ32}${B}\\s*,?\\s*(?:e )?nao\\s+(?:sao |e |quero )?${NQ32}`)))) return {novo:vq32(m[1])};
  if ((m=x.match(new RegExp(`\\bnao\\s+(?:sao |e |quero )?${NQ32}${B}\\s*[,.;]?\\s*(?:e |sao |mas |quero |e sim )*${NQ32}`)))) return {novo:vq32(m[2])};
  if ((m=x.match(new RegExp(`\\b(?:de|troca|trocar|muda|mudar)\\s+(?:as )?${NQ32}${B}\\s+(?:pra|para|por)\\s+${NQ32}`)))) return {novo:vq32(m[2])};
  if ((m=x.match(new RegExp(`\\b(?:tira|tirar|tire|retira|retirar|diminu\\w*|reduz\\w*|menos)\\s+(?:so |mais )?${NQ32}\\b`)))) { const n=q0-vq32(m[1]); return n>=1 ? {novo:n} : {duvida:true}; }
  if ((m=x.match(new RegExp(`\\b(?:mais|adicion\\w*|acrescent\\w*|aument\\w*)\\s+(?:mais |so )?(?:umas |uns )?${NQ32}\\b`)))) return {novo:q0+vq32(m[1])};
  const ns=[...x.matchAll(new RegExp(`\\b${NQ32}\\b`,'g'))].map(y=>vq32(y[1])).filter(n=>n>=1); const dif=[...new Set(ns)];
  if (!dif.length) return null;
  if (dif.length>1) return {duvida:true};
  // "ops, é 32" logo depois do endereço: pode ser o número da casa
  if (st.endereco && !temBand && !/\b(quero|queria|sao|manda|muda|mudar|troca|trocar|coloca|bota|aument\w*|diminu\w*|so|apenas|pra|para)\b/.test(x) && /\b(errei|errado|ops|me enganei|na verdade|quis dizer|corrig\w*)\b/.test(x)) return {casa:dif[0]};
  return {novo:dif[0]};
}
function telaAtual32(){ return st.etapa==='confirmacao' ? resumo() : (st.etapa==='recebedor' ? 'Qual é o *nome* de quem vai receber o pedido?' : st.etapa==='bairro' ? 'Qual é o *bairro* da entrega?' : promptAtual()); }
function aplicarQtd32(novo, extra=''){
  const it=st.carrinho[0], max=estoqueMaximoPara(it.codigo), nome=(mapa.get(String(it.codigo))||{}).nome || 'bandejas';
  if (novo===Number(it.q)) return response(`${extra}Certo, são *${novo}x ${nome}* 👍\n\n${telaAtual32()}`);
  if (!(novo>=1 && novo<=Math.min(999, Number(max)||999))) return response(`⚠️ Temos *${max}* bandeja(s) disponíveis agora. Seu pedido continua com *${it.q}*.\n\n${telaAtual32()}`);
  it.q=novo; st.carrinho=[it];
  return response(`Trocado! 👍 ${extra}Agora são *${novo}x ${nome}* — total *${cartInfo().total}*.\n\n${telaAtual32()}`);
}
function trocarNumeroCasa32(n){
  const e=String(st.endereco||''); let m=e.match(/^([^,]*,\s*(?:n[º°o.]*\s*)?)(\d+[a-z]?)(?=\s*(?:,|-|$|\s))/i);
  if (!m) { const re=/\s(\d+[a-z]?)(?=$|[\s,;-])/gi; let k; while((k=re.exec(e))!==null) { if (/^\s*de\s/i.test(e.slice(re.lastIndex))) continue; m=[k[0],e.slice(0,k.index+1),k[1]]; break; } }
  if (!m) return false;
  st.endereco=m[1]+n+e.slice(m[1].length+m[2].length); return true;
}
// Endereço novo dito fora da tela de endereço ("não pera, é rua das rosas 45, vila nova").
function trocaEndereco32(){
  const m=String(msgOriginal).match(/\b((?:rua|r\.|av\.?|avenida|travessa|tv\.?|estrada|alameda|pra[cç]a|rodovia|viela|largo)\s+[^\n]{3,160})/i);
  if (!m || !/\d|s\/n/i.test(m[1])) return null;
  const r=parseEndereco26(limpaEnd32(m[1])); if (!r.ok) return null;
  const igual=norm(st.endereco).replace(/[^a-z0-9]/g,'').startsWith(norm(m[1]).replace(/[^a-z0-9]/g,''));
  if (igual) return response(`Esse endereço já está anotado 👍\n\n${telaAtual32()}`);
  const tela=st.etapa; st.endereco=r.endereco; st.bairro=r.bairro||''; if (st.obsEntrega) aplicarObs31();
  if (!st.bairro) { st.etapa=st.recebedor ? 'alter_bairro' : 'bairro'; return response(`Troquei o endereço 👍\n\nQual é o *bairro* da entrega?`); }
  if (tela==='bairro') st.etapa='recebedor'; else if (tela==='alter_bairro' || tela==='alter_recebedor') st.etapa='confirmacao';
  return response(`Troquei o endereço: *${st.endereco}* 👍\n\n${telaAtual32()}`);
}
// Tira do endereço o que não é endereço: "obrigado", CEP, "pix já pago", nome e dia.
function limpaEnd32(t){
  let e=String(t||'').replace(/,?\s*\(?\b(?:cep\s*:?\s*)?\d{5}-?\d{3}\b\)?/gi,'').replace(/[,\s-]*\b(?:pix\s+)?(?:j[aá]\s+)?(?:foi\s+|est[aá]\s+|t[aá]\s+)?(?:pago|paguei)\b.*$/i,'');
  for (let i=0;i<4;i++) {
    const a=e;
    e=e.replace(/[,.;\s]+(?:por favor|obrigad[oa]|obg|valeu|vlw|viu|t[aá] bom)[\s!.]*$/i,'');
    let m=e.match(/[,.;\s]+(?:em nome d[eoa]|nome\s*:?|quem (?:vai )?receber? (?:[ée] )?(?:a |o )?)\s*([A-Za-zÀ-ÿ]{2,}(?:\s+(?:d[aeo]s?\s+)?[A-Za-zÀ-ÿ]{2,}){0,3})\s*$/i) || e.match(/[,.;\s]+(?:[ée]\s+)?(?:a|o)\s+([A-Za-zÀ-ÿ]{2,}(?:\s+[A-Za-zÀ-ÿ]{2,})?)\s+que\s+(?:vai\s+)?recebe[r]?\s*$/i);
    if (m) { if (['endereco','menu','pos_pedido'].includes(st.etapa) && !st.recebedor) st.recebedor=m[1].replace(/\s+(?:s[aá]bado|quinta|ter[cç]a|hoje|amanh[aã])$/i,'').trim(); e=e.slice(0,m.index); }
    e=e.replace(/[,.;\s]+(?:(?:pra|para|no|na)\s+)?(?:hoje|amanh[aã]|ter[cç]a|quinta|s[aá]bado)(?:[\s-]feira)?(?:\s+(?:cedo|de manh[aã]|de noite|[aà] noite|[aà] tarde))?\s*$/i,(x)=>{ if (st.etapa==='endereco' && !st.dataEntrega) { const dt=dataPorTexto(x); if (dt && dt!=='indisp' && dataEntregaValida(dt)) st.dataEntrega=dt; } return ''; });
    if (e===a) break;
  }
  return e.trim();
}
// "sim" limpo: tirando as palavras de concordância e educação (e o que já é igual ao resumo), não sobra nada.
function simLimpo32(){
  let n=r26raw.replace(/\bsi+m+\b/g,'sim').replace(/^(?:opcao )?1\s+(?=sim)|(?<=sim )1$/,'').replace(/\b(?:ta bom|por favor|manda bala|sim senhor[a]?|certissimo|aceito|finaliz\w*|com certeza|show de bola|isso ai|sem problemas?|deus abencoe)\b/g,' sim ');
  if (!/\b(sim|s|ss|isso|ok|okay|okey|certo|certinho|certinha|certa|confirm\w*|claro|beleza|blz|fechad[oa]|fecha|fechou|fechar|perfeito|correto|positivo|bora|show|uhum|aham|otimo|manda|mandar|pode|segue|seguir|tudo|joia|exato|exatamente|combinado|quero)\b/.test(n)) return null;
  const dt=dataPorTexto(msgOriginal); if (dt && dt!==st.dataEntrega) return false;
  if (dt) n=n.replace(/\b(?:(?:pra|para|na|no|de|dia)\s+)?(?:hoje|amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:\s+feira)?\b/g,' ').replace(/\bdia \d{1,2}\b/g,' ');
  const q0=(st.carrinho||[]).reduce((a,i)=>a+Number(i.q||0),0);
  n=n.replace(new RegExp(`\\b(?:as |sao )?${NQ32}\\s*(?:bandejas?|cartelas?)\\b`,'g'),(m,x)=>vq32(x)===q0 ? ' ' : m);
  const V='oi|ola|opa|sim|s|ss|sss|isso|mesmo|mesma|ai|ok|okay|okey|certo|certa|certinho|certinha|ta|tah|esta|tudo|confirmo|confirma|confirmar|confirmado|confirmada|confirme|claro|beleza|blz|fechado|fechada|fecha|fechou|fechar|perfeito|correto|positivo|bora|show|uhum|aham|otimo|otima|manda|mandar|mande|envia|enviar|ver|segue|seguir|pode|podem|ser|entao|o|a|os|as|e|eh|ja|eu|pedido|ovos|obrigad[oa]|valeu|vlw|marta|moca|moco|amiga|amigo|querida|querido|vamos|vamo|assim|joia|exato|exatamente|combinado|quero|legal|top|massa|por|para|pra|mim|gente|yes|aceito|finalizar|finaliza|finalizo|concluir|desse|jeito|bom|boa|noite|tarde|dia|viu|ne|la|to|estou|de|acordo|voces|continuar|continua|aguardo|aguardando|senhor|senhora';
  n=n.replace(new RegExp(`\\b(?:${V})\\b`,'g'),' ').replace(/\s+/g,' ').trim();
  return n==='';
}
// Resposta para quem escreve outra coisa nas telas de endereço, bairro e nome. Devolve null se parecer o dado pedido.
function outraCoisa32(){
  const e=st.etapa, n=r26, tela=telaAtual32(), pal=n.split(' ').length, rua=ehRua32(n);
  const nome=/recebedor/.test(e), bairro=/bairro/.test(e), end=/endereco/.test(e);
  if (/^alter_(bairro|recebedor)$/.test(e) && st.recebedor && /^(deixa(?: assim| como esta| esse| o mesmo| a mesma)?|manter|mantem|mantenha|(?:e )?(?:o mesmo|a mesma|esse mesmo|essa mesma)|nao mudou|nao muda)$/.test(n)) { if (!st.bairro && st.endAnt32) { st.endereco=st.endAnt32.e; st.bairro=st.endAnt32.b; } st.etapa='confirmacao'; return response(`Sem problema 😊 Continua como estava.\n\n${resumo()}`); }
  if (/https?:/i.test(msgOriginal) || VOLTAR32(n)) return null;
  if (negouCancelamento) return response(`Sem problema, seguimos com o pedido 😊\n\n${tela}`);
  if (/\b(deixa pra la|deixa quieto|nao vou querer mais|nao quero mais|desisti|desisto|mudei de ideia|nao precisa mais)\b/.test(n) && !/\d|\bquero (?:so )?(?:uma?|duas|dois|tres|quatro|cinco)\b/.test(n) || /^(sair|desisto|nao quero|nao quero nada|nao quero mais nada)$/.test(n)) { st=fresh('menu'); return response(`Pedido em andamento cancelado. Nenhum novo pedido foi registrado.\n\n${menu()}`); }
  if (bairro && /^nao sei (?:o |meu |qual (?:e )?(?:o )?)?(?:nome do )?bairro\b/.test(n)) return response(`Sem problema 😊 Me manda então uma *referência* perto da sua casa (ex.: perto da escola X) ou o nome do bairro que aparece na conta de luz.`);
  if (rua && end && doisEnderecos32(msgOriginal)) return response(`São dois endereços 😊 Cada pedido vai para um endereço só. Qual é o deste? Depois você faz o outro.`);
  if (rua) { if (!end) { const tr=trocaEndereco32(); if (tr) return tr; } return null; }
  // telefone ou CEP sozinhos
  const dig=msgOriginal.replace(/\D/g,'');
  if (/\b(telefone|celular|whats\w*|zap|meu numero|contato)\b/.test(n) && dig.length>=8 || /^\D{0,3}\(?\d{2}\)?\s*9?\d{4}[\s-]?\d{4}\D{0,3}$/.test(msgOriginal)) return response(`Não precisa do telefone 😊 já falamos por aqui.\n\n${tela}`);
  if (/^\D{0,8}\d{5}-?\d{3}\D{0,3}$/.test(msgOriginal)) return response(`Pelo CEP eu não consigo achar a casa 😊\n\n${tela}`);
  // "espera", "já te mando", "te mando daqui 5 minutos"
  if (/^(espera\w*|pera\w*|perai|calma|aguarda\w*|so )?\s*(ai )?(um |uns )?(minut\w*|momento|segund\w*|instante|pouco|pouquinho)?$/.test(n) && n || /\b(te|ja|depois|daqui a pouco)\b.*\b(mando|passo|envio|falo|aviso|digo|respondo)\b|\bte (mando|passo|envio|falo|aviso|digo)\b|\b(deixa eu ver|vou ver|vou pensar|ja volto|ja volta|pera ai|espera ai|vou perguntar)\b/.test(n) || /^(to|estou) (no|na|em)\b/.test(n) && !/\d/.test(n) && !end) return response(`Sem pressa 😊 Quando puder:\n\n${tela}`);
  // pagamento e preço
  if (/\b(paguei|pagar|pago|pagamento|pix|cartao|dinheiro|boleto|fiado|reais|\d+ real|desconto|comprovante|caro|cara|quanto (?:fica|custa|e|sai|ta|deu|da)|de graca)\b/.test(n)) {
    if (jaPagou) { avisoPagou32(); return response(`Seu pedido ainda não foi fechado 😊 O Pix vai logo depois da confirmação. Se você já pagou adiantado, a Marta confere.\n\n${tela}`); }
    const ci=cartInfo();
    if (/\b(caro|cara|desconto|quanto|de graca|reais|faz por)\b/.test(n) && !/\b(pagar|pago|pix)\b/.test(n)) return response(`${ci.quantidade ? `Seu pedido está em *${ci.total}*, com entrega grátis 😊` : 'A entrega é grátis 😊'} Para preço especial, digite *atendente* que a Marta responde.\n\n${tela}`);
    return response(`${soPix() ? 'O pagamento é só por *Pix* 💳 e vai' : 'O pagamento vai'} logo depois que você confirmar o pedido.\n\n${tela}`);
  }
  // quantidade ("quero 3 bandejas", "mais uma")
  { const mq=mudancaQtd32(false); if (mq && !(end && /\d/.test(msgOriginal) && !/bandeja|mais|tira|quero|sao|muda|verdade|alias|aument|diminu|dobr|troca|melhor|adicion|acrescent|coloca/.test(n))) { if (mq.novo) return aplicarQtd32(mq.novo); if (mq.casaCerta) return casaCerta32(mq.casaCerta); if (mq.casa) return perguntaCasa32(mq.casa); return perguntaQtd32(); } }
  if (/\b(bandejas?|cartelas?)\b/.test(n)) return perguntaQtd32();
  // confusão
  if (/^(nao entendi\w*|nao entendi nada|como assim|nao sei|nao sei ainda|ainda nao sei|nao sei (?:fazer|responder|o que|como|mexer|usar)\b.*|me ajuda|ajuda|nao to entendendo|nao estou entendendo|nao consigo|que|hein|ue|ue ja falei|ja falei|ja disse|aff\w*|afe|nossa\w*|meu deus|ta|oxe|eita)$/.test(n)) return response(`Sem problema 😊 ${end ? 'Preciso só do endereço da entrega.' : bairro ? 'É só o bairro onde vai ser a entrega.' : 'É só o nome de quem vai estar aí para receber.'} Se preferir, digite *atendente* que a Marta te ajuda.\n\n${tela}`);
  if (bairro && /^nao sei (?:o |meu |qual )?bairro\b|^nao sei qual/.test(n)) return response(`Sem problema 😊 Me manda então uma *referência* perto da sua casa (ex.: perto da escola X) ou o nome do bairro que aparece na conta de luz.`);
  // só o dia: guarda e segue
  if (/^(?:(?:pra|para|na|no|e|eh|pode ser)\s+)?(?:hoje|amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:\s+feira)?(?:\s+(?:cedo|de manha|a noite|de noite|a tarde|de tarde))?$/.test(n)) {
    const dt=dataPorTexto(msgOriginal);
    if (dt && dt!=='indisp' && dataEntregaValida(dt)) { st.dataEntrega=dt; return response(`Anotei: *${odRotulo(odInfo(dt))}* 📅\n\n${tela}`); }
    return response(`Nesse dia não tem entrega 😕 Entregamos ${textoDiasEntrega()}. Você escolhe daqui a pouco.\n\n${tela}`);
  }
  // perguntas sem "?" (com 2 palavras já conta)
  if (!end && /^(qual|quais|quanto|quantos|quantas|aceita|aceitam|tem|vende|vendem|entrega|entregam|da pra|que horas|que dia|quando)\b/.test(n) && pal>=2) { const f=faqResposta(msgOriginal); return response(`${f ? f+'\n\n' : ''}${tela}`); }
  if (end) {
    // número sem nenhum sinal de endereço: "tenho 2 filhos", "Maria, 45 anos"
    if (!st.enderecoParcial && /\b(tenho|filhos?|anos|minutos?|ovos?|gosto|adoro|quero|queria|comprei|pedi|telefone|celular)\b/.test(n) && !temReferenciaLocal(msgOriginal)) return response(tela);
    return null;
  }
  if (n.length>70 || pal>9) return response(tela);
  // frase que não é nome nem bairro
  if (/\b(nao|quero|queria|gostei|gostaria|manda|mandem|mandar|veio|vieram|chegou|demora|demorando|urgente|entendi|falei|disse|ainda|esqueci|errei|logo|rapido|muito|ignore|regras|obrigad[oa]|desculpa|desculpe)\b/.test(n) && !(nome && /\b(e|eh|chama|nome)\b.*[a-z]{3,}$/.test(n) && !/\b(nao|quero|manda|veio|chegou|demora|ainda|regras)\b/.test(n))) return response(`${bairro ? 'Qual é o *bairro* da entrega?' : 'Me diz só o *nome* de quem vai receber 😊'}`);
  return null;
}
function ADIAR32(n){ return /\b(vou pensar|vou ver|deixa eu ver|depois eu|depois confirmo|depois te|mais tarde|te aviso|te falo|te confirmo|amanha (?:eu )?(?:te )?(?:confirmo|falo|aviso)|espera\w*|perai|aguarda\w*|pensar|falar com meu|falar com minha|ver com|confirmo (?:depois|amanha))\b/.test(n); }
function horarioSo32(){ return /^(?:melhor |so |pode ser )?(?:as|depois das|antes das|a partir das)\b/.test(r26); }
function VOLTAR32(n){ return msg==='0' || /^(voltar|volta|voltar atras|anterior|retornar|deixa o mesmo|deixa como esta|manter|mantem|cancelar alteracao)$/.test(n); }
function casaCerta32(n){ if (trocarNumeroCasa32(n)) return response(`Troquei o número da casa: *${st.endereco}* 👍\n\n${telaAtual32()}`); st.etapa='alter_endereco'; return response('Sem problema! Me manda o endereço completo de novo.'); }
function doisEnderecos32(t){ return (norm(t).match(/\b(?:rua|r|av|avenida|travessa|estrada|alameda|rodovia|praca) [^.\n]*?\d+/g)||[]).length && (norm(t).match(/\b(?:rua|avenida|av|travessa|estrada|alameda|rodovia)\b/g)||[]).length>1 && /\b(?:e|mais) (?:a )?(?:outr[ao]s?|\d+|uma?) (?:bandejas? )?(?:na|no|pra|para)\b/.test(norm(t)); }
function perguntaCasa32(n){ st.duvida32='casa:'+n; return response(`Só pra eu não errar 😊 O *${n}* é:\n\n1️⃣ A quantidade de bandejas\n2️⃣ O número da casa`); }
function perguntaQtd32(){ st.duvida32='qtd'; const q=cartInfo().quantidade; return response(`Só pra eu não errar 😊 Quantas bandejas vão ser *no total*?${q ? ` (agora está em *${q}*)` : ''}`); }
// Resposta às duas perguntas acima.
function respostaDuvida32(){
  const dv=String(st.duvida32||''); if (!dv) return null; st.duvida32='';
  if (!(st.carrinho||[]).length) return null;
  if (dv.startsWith('casa:')) {
    const n=Number(dv.slice(5)); const o=opcaoDe(msgOriginal);
    if (o==='1' || /\b(bandejas?|quantidade)\b/.test(r26)) return aplicarQtd32(n);
    if (o==='2' || /\b(casa|numero|endereco)\b/.test(r26)) { if (trocarNumeroCasa32(n)) return response(`Troquei o número da casa: *${st.endereco}* 👍\n\n${telaAtual32()}`); st.etapa='alter_endereco'; return response('Sem problema! Me manda o endereço completo de novo.'); }
    return null;
  }
  const x=semNumeroAlheio32(msgOriginal), ns=[...x.matchAll(new RegExp(`\\b${NQ32}\\b`,'g'))].map(y=>vq32(y[1]));
  if (ns.length===1 && x.split(' ').length<=6 && !/\b(mais|menos|tira|nao)\b/.test(x)) return aplicarQtd32(ns[0]);
  if (/^(isso|essa mesma?|deixa assim|assim mesmo|a mesma|o mesmo|igual|ta certo|nada|deixa)/.test(r26)) return response(`Certo 👍\n\n${telaAtual32()}`);
  return null;
}
function avisoPagou32(p){
  const pa29=p || pedAberto31(), chave=String(pa29 ? pa29.numero_pedido : '-');
  if (Date.now()-Number(st.avisoPago29||0) <= 10*60*1000 && String(st.avisoPagoPed32||'')===chave) return;
  st.avisoPago29=Date.now(); st.avisoPagoPed32=chave;
  EXTRAS31.push({ para:'marta', texto:`💰 *Cliente diz que pagou*\n👤 ${String(d.pushName || 'Cliente')} (${String(d.chatId || '').split('@')[0]})\n${pa29 ? `🧾 Pedido *#${pa29.numero_pedido}*${Number(pa29.total_centavos)>0 ? ` — ${brl(Number(pa29.total_centavos))}` : ''}` : '🧾 Sem pedido aberto no sistema'}\n💬 "${String(d.message ?? '').trim().slice(0,120)}"\n_Confere no banco._` });
}
// Pedido citado pelo número ("o pix do 101", "cancela o 102"). null = não citou.
function pedidoCitado32(){
  const ab=(PED31.pedidos||[]).filter(p=>!/cancel|entregue/i.test(String(p.status||''))); const ns=(String(msgOriginal).match(/\d+/g)||[]);
  return ab.find(p=>ns.includes(String(p.numero_pedido))) || (/\bprimeiro pedido\b/.test(r26) && ab.length>1 ? ab.slice().sort((a,b)=>Number(a.numero_pedido)-Number(b.numero_pedido))[0] : null);
}
function pixPendentes32(){ return (PED31.pedidos||[]).filter(p=>!/cancel|entregue/i.test(String(p.status||'')) && p.pago!==true && /pix/i.test(String(p.pagamento||'Pix')) && Number(p.total_centavos)>0); }
function mandarPix32(p){
  EXTRAS31.push({ texto:pixCopiaECola31(Number(p.total_centavos)) });
  return response(`Claro! 😊\n\n💳 *Pagamento por Pix* — pedido *#${p.numero_pedido}*\n\nÉ só copiar a *próxima mensagem* e colar no app do banco, na opção *Pix copia e cola*. O valor de *${brl(Number(p.total_centavos))}* já vai preenchido.\n\nDepois de pagar, pode mandar o comprovante aqui.`);
}
// Dias negados: "quinta não posso", "qualquer dia menos quinta", "sábado te confirmo", "de quinta pra sábado". Tira da frase.
function semDiaNegado32(n){
  const D='(?:depois de amanha|hoje|amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo|dia \\d{1,2})(?: feira)?(?: que vem)?', neg=[]; let x=' '+n+' ';
  const tira=(re,g=1)=>{ x=x.replace(re,(...a)=>{ neg.push(String(a[g]).trim()); return ' '; }); };
  tira(new RegExp(`\\b(?:de|da|do) (${D}) (?=(?:pra|para|pro) )`,'g')); tira(new RegExp(`\\btroca(?:r)? (?:de |a |o )?(${D}) (?=(?:por|pra|para|pelo|pela) )`,'g')); tira(new RegExp(`\\b(?:em vez de|em vez da|ao inves de|ao inves da|no lugar de|no lugar da) (${D})\\b`,'g'));
  tira(new RegExp(`\\b(?:menos|exceto|tirando|fora) (?:de |na |no |a |o )?(${D})\\b`,'g'));
  tira(new RegExp(`\\b(${D}) (?:eu |ai |ja )?(?:nao|trabalho|to trabalhando|viajo|vou viajar|estou fora|to fora)\\b(?: (?:pode ser|posso|pode|da|vou estar|estou|estarei|quero|consigo|vai dar|tem como|rola|chego|to|vou)(?: em casa)?)?`,'g'));
  tira(new RegExp(`\\b(?:so )?nao (?:pode ser|posso|pode|da|vou estar|estou|estarei|quero|consigo|vai dar|tem como|rola)(?: em casa)? (?:na |no |pra |de |a )?(${D})\\b`,'g'));
  tira(new RegExp(`\\b(${D}) (?:eu )?(?:te |lhe )?(?:falo|aviso|confirmo|digo|mando|passo|respondo|vejo)\\b`,'g')); tira(new RegExp(`\\b(?:falo|aviso|confirmo|digo|mando|passo|respondo|vejo) (?:isso )?(${D})\\b`,'g'));
  return {n:x.replace(/\s+/g,' ').trim(),neg};
}
const RECADO31=/\b(depois d[ao]s?|antes d[ao]s?|a partir d[ao]s?|apos as|ate as|so (?:de|a|pela|no periodo da) (?:manha|tarde|noite)|(?:de|pela|no periodo da|periodo da) (?:manha|tarde|noite)|a tarde|deixa(?:r)? (?:o pedido |os ovos |as bandejas )?(?:no|na|com|na mao d[ao]) (?:o |a |os |as |minha |meu |um |uma )?(?:portao|portaria|vizinh[oa]|porteiro|zelador|caixa|garagem|janela|muro|grade)|toca(?:r)? (?:a )?campainha|interfone|bate(?:r)? palma|chama(?:r)? no portao|liga(?:r)? quando chegar|me liga quando|me liga antes|liga antes|me avisa antes|avisa antes|me chama antes|avisa(?:r)? quando chegar|tem cachorro|cachorro bravo|facilita|melhor horario|horario melhor|prefiro que|prefiro (?:de|a|pela) (?:manha|tarde)|nao tem ninguem|nao vai ter ninguem|vou estar (?:em casa|trabalhando|fora)|estarei (?:em casa|fora|trabalhando)|so tem gente|tem gente (?:em casa|a partir)|tenho [a-z ]{2,40} (?:as|a|ate as) \d{1,2}|vou sair|nao vou estar|nao estarei|so vou estar|so chego|chego (?:as|a partir))\b/;
// 23/12 — recado que chega na tela do ENDEREÇO ("só chego às 20h", "deixa na portaria"): separa do endereço.
// Só é recado o trecho sem nenhum sinal de endereço (rua, número que não seja hora, complemento, referência).
function ehRecado32(t){
  const n=giria26(semPontuacao(t));
  if (!n || String(t).length>120 || String(t).includes('?')) return false;
  if (!RECADO31.test(n) && !horario29(t)) return false;
  if (/\b(esperando|ate agora|mando|passo|te aviso|te falo|paguei|pix|reais)\b/.test(n)) return false;
  const semHora=norm(t).replace(/\b\d{1,2}\s*(?::\s*\d{2}|h\s*\d{0,2}|hs|hrs|horas?)\b/g,' ').replace(/\b(as|das|pelas|ate|dos|apos)\s+\d{1,2}\b/g,' ');
  if (/\d/.test(semHora)) return false;
  if (/\b(rua|r|av|avenida|travessa|tv|estrada|alameda|rodovia|praca|largo|viela|sitio|chacara|fazenda|condominio|cond|edificio|predio|residencial|bairro|jardim|jd|vila|vl|parque|pq|centro)\b/.test(n)) return false;
  return !temReferenciaLocal(t) && !ehComplementoSolto(t);
}
function separarRecado32(t){
  const recados=[], resto=[];
  for (const p of String(t ?? '').split(/\s*[,;\n]\s*|\s+-\s+/).map(x=>x.trim()).filter(Boolean)) (ehRecado32(p) ? recados : resto).push(p);
  return {recado:recados.join(' / ').replace(/\s+/g,' ').slice(0,120), resto:resto.join(', ')};
}
function recadoNaData29(){
  if (!horario29(msgOriginal) && !/\b(deixa|deixar|deixe|portaria|porteiro|portao|vizinh\w*|campainha|interfone|chego|chegar|so estou|nao estou|ninguem)\b/.test(r26)) return '';
  const obs=String(msgOriginal).replace(/\s+/g,' ').trim().slice(0,120);
  st.obsEntrega = st.obsEntrega && !norm(st.obsEntrega).includes(norm(obs)) ? `${st.obsEntrega}; ${obs}`.slice(0,200) : obs;
  if (st.endereco) aplicarObs31();
  return `Anotado! 📝 Vou avisar o entregador: _${obs}_\n\n${janela29(msgOriginal)}`;
}
function janela29(t){
  const hr=horario29(t); if(!hr) return '';
  const ops = st.etapa==='confirmacao' && st.dataEntrega ? [odInfo(st.dataEntrega)].filter(Boolean)
    : st.etapa==='data_entrega' ? odDatasDisponiveis(Number(c.opcoesDataEntrega)||3) : [];
  if(!ops.length) return '';
  const fH=x=>Number.isInteger(x) ? `${x}h` : `${Math.floor(x)}h${String(Math.round((x%1)*60)).padStart(2,'0')}`;
  const cabe=o=> hr.exato ? hr.min>=Number(o.inicio) && hr.min<Number(o.fim) : hr.min!=null ? hr.min<Number(o.fim) : hr.max>Number(o.inicio);
  const ok=ops.filter(cabe), nao=ops.filter(o=>!cabe(o));
  const desc = hr.min!=null ? `a partir das ${fH(hr.min)}` : `até as ${fH(hr.max)}`;
  if (st.etapa==='confirmacao' && nao.length && hr.exato) return `⚠️ Nesse dia a entrega é das *${nao[0].inicio}h às ${nao[0].fim}h*. Se quiser trocar o dia, escolha *Alterar dados*.\n\n`;
  if (st.etapa==='confirmacao') return nao.length ? `⚠️ A entrega de *${odRotulo(ops[0])}* não bate com alguém em casa ${desc}. Se quiser trocar o dia, escolha *Alterar dados*.\n\n` : '';
  if (!ok.length) return `⚠️ Nenhum dia de entrega bate com alguém em casa ${desc}. Se outra pessoa puder receber, escolha o dia e me diga o nome dela.\n\n`;
  if (!nao.length) return '';
  const nums=['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣'];
  return `⏰ Com alguém em casa ${desc}, ${ok.length===1 ? 'dá certo' : 'dão certo'}: ${ok.map(o=>`${nums[ops.indexOf(o)]} ${o.nome} (entrega até ${o.fim}h)`).join(', ')}.\n\n`;
}
function promptDataEntrega(){
  const ops=odDatasDisponiveis(Number(c.opcoesDataEntrega)||3);
  st.opcoesEntrega=ops.map(o=>o.data);
  if(!ops.length) return `No momento não há datas de entrega disponíveis.${avisoSem31()}\n\n4️⃣ Falar com atendente\n\nOu digite *menu*.`;
  const nums=['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣'];
  return `📅 *Quando você quer receber?*\n\n${ops.map((o,i)=>`${nums[i]||((i+1)+'.')} ${odRotulo(o)}`).join('\n')}${avisoSem31()}\n\nResponda com o número da opção.`;
}
function textoEntrega(){
  const linhas=odDias(c).map(j=>{
    const corte=Number(j.corte||0);
    const regra=corte>0 ? `pedidos até ${corte}h chegam no mesmo dia` : `pedidos até ${OD_SEMANA[(Number(j.dia)+6)%7].toLowerCase()}`;
    return `• *${j.nome}:* ${j.inicio}h às ${j.fim}h (${regra})`;
  }).join('\n');
  return `*Entrega gratuita em Itaverde/SP*\n\n${linhas}\n\nVocê escolhe o dia ao fazer o pedido.${c.atendimento24h===false ? `\n🕗 Atendimento: seg a sex ${fmtH(c.atendimentoSegSexInicio)} às ${fmtH(c.atendimentoSegSexFim)}, sáb ${fmtH(c.atendimentoSabInicio)} às ${fmtH(c.atendimentoSabFim)}.` : ''}${soPix() ? '\n💳 Pagamento: somente Pix.' : ''}\n\n1️⃣ Iniciar um pedido\n2️⃣ Voltar ao menu`;
}

function norm(v) {
  return String(v ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .toLowerCase().replace(/\s+/g,' ').trim();
}
function brl(cents) {
  return `R$ ${(Number(cents || 0) / 100).toFixed(2).replace('.', ',')}`;
}
function fresh(etapa='menu') {
  return {
    v:35,
    etapa,
    carrinho:[],
    tipoOvoPendente:'',
    produtoPendente:'',
    endereco:'',
    bairro:'',
    recebedor:'',
    pagamento:'',
    retornoProduto:'menu',
    retornoEndereco:'carrinho',
    retornoAposCarrinho:'',
    retornoDepoisEndereco:'',
    retornoDepoisRecebedor:'',
    retornoDepoisPagamento:'',
    carrinhoBackupAlteracao:[],
    resumoAssinatura:'',
    cancelarRef:'',
    dataEntrega:'',
    opcoesEntrega:[]
  };
}
let st = fresh();
try {
  const raw = String($json.estadoPedidoRaw ?? (() => { try { return $('Ler estado pedido determinístico').first().json.estadoPedidoRaw; } catch (e) { return ''; } })() ?? '').trim();
  if (raw) {
    const p = JSON.parse(raw);
    if (p && [34,35].includes(Number(p.v)) && typeof p === 'object') st = { ...fresh(), ...p };
  }
} catch {}

const catalogo = (c.catalogoProdutos || []).filter(p => p.ativo !== false);
const mapa = new Map(catalogo.map(p => [String(p.codigo), p]));

const tiposOvos = (Array.isArray(c.tiposOvos) ? c.tiposOvos : [
  {codigo:'VERMELHO', nome:'Ovos Vermelhos', ativoMenu:true},
  {codigo:'BRANCO', nome:'Ovos Brancos', ativoMenu:true}
]).filter(t => t.ativoMenu !== false);

const mapaTipos = new Map(tiposOvos.map(t => [String(t.codigo), t]));

function produtosDoTipo(codigoTipo) {
  const tipo = String(codigoTipo ?? '');
  return catalogo.filter(p => String(p.tipo ?? '') === tipo);
}
// 24/10 — se só existe UMA opção, a tela de escolha é pulada (tipo de ovo e/ou tamanho da bandeja).
function tipoUnico() {
  return (tiposOvos.length === 1 && produtosDoTipo(tiposOvos[0].codigo).length) ? String(tiposOvos[0].codigo) : '';
}
function opcaoUnica(codigoTipo) {
  const ops = produtosDoTipo(codigoTipo);
  return ops.length === 1 ? ops[0] : null;
}
function fmtH(v) { const H=Math.floor(Number(v)), M=Math.round((Number(v)-H)*60); return M ? `${H}h${String(M).padStart(2,'0')}` : `${H}h`; }
function soPix() {
  return c.pagamentoNaEntrega === false && c.pixAtivo === true && !!String(c.chavePix ?? '').trim();
}
function precoTxt(p) { return `R$ ${Number(p?.preco || 0).toFixed(2).replace('.', ',')}`; }

function sanitizeState(s) {
  const out = { ...fresh(), ...s };
  out.v = 35;
  out.carrinho = Array.isArray(out.carrinho) ? out.carrinho : [];
  out.carrinho = out.carrinho
    .map(i => ({codigo:String(i.codigo ?? ''), q:Number(i.q)}))
    .filter(i => mapa.has(i.codigo) && Number.isInteger(i.q) && i.q > 0 && i.q <= 999);

  out.carrinhoBackupAlteracao = Array.isArray(out.carrinhoBackupAlteracao)
    ? out.carrinhoBackupAlteracao
        .map(i => ({codigo:String(i.codigo ?? ''), q:Number(i.q)}))
        .filter(i => mapa.has(i.codigo) && Number.isInteger(i.q) && i.q > 0 && i.q <= 999)
    : [];
  out.tipoOvoPendente=String(out.tipoOvoPendente ?? '');
  if (out.tipoOvoPendente && !mapaTipos.has(out.tipoOvoPendente)) out.tipoOvoPendente='';
  out.resumoAssinatura=String(out.resumoAssinatura ?? '');
  out.dataEntrega=/^\d{4}-\d{2}-\d{2}$/.test(String(out.dataEntrega ?? '')) ? String(out.dataEntrega) : '';
  out.opcoesEntrega=Array.isArray(out.opcoesEntrega) ? out.opcoesEntrega.map(String).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)).slice(0,5) : [];
  return out;
}
st = sanitizeState(st);
const stAntes26=JSON.parse(JSON.stringify(st));
const estadoRaw26=JSON.stringify(st);
// 07/11 — mensagem bem mais antiga que a última resposta do bot nesta conversa = execução que ficou presa
// (ex.: Redis fora do ar) e voltou depois que a conversa já foi atendida. Não responde de novo.
{ let ts30=0; try { const p30=$('Webhook').first().json.body?.payload ?? {}; ts30=Number(p30.timestamp||0); if (ts30 && ts30<1e12) ts30*=1000; } catch (e) { ts30=0; }
  const resp30=Number(st.resp29||0);
  if (ts30>0 && resp30>0 && ts30 < resp30 - 5*60*1000) {
    return [{ json:{ acao:'silencio', registro26:null, extras:[], mensagem:'', estadoJson:estadoRaw26, etapa:st.etapa, cancelarRef:String(st.cancelarRef ?? ''), dataEntrega:String(st.dataEntrega ?? ''), entregaRotulo:'' } }];
  }
  // 17/12 — mensagem que chega com mais de 3 h de atraso (bot ficou desligado e o WhatsApp entregou o acumulado):
  // não responde sozinho. Fica sem resposta no painel até o dono usar "Devolver e responder" (que manda com a hora atual).
  if (ts30>0 && Date.now() - ts30 > 3*60*60*1000) {
    return [{ json:{ acao:'silencio', registro26:null, extras:[], mensagem:'', estadoJson:estadoRaw26, etapa:st.etapa, cancelarRef:String(st.cancelarRef ?? ''), dataEntrega:String(st.dataEntrega ?? ''), entregaRotulo:'' } }];
  }
}
// 27/10 — IA como LEITORA nas telas de texto (endereço, bairro, nome). Ela só preenche um formulário;
// cada campo precisa estar escrito na mensagem do cliente, senão é descartado. Quem responde é o robô.
const TEXTO_IA26=new Set(['endereco','alter_endereco','bairro','alter_bairro','recebedor','alter_recebedor']);
function ancora26(v){ return String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/\bjd\.?\b/g,'jardim').replace(/\bvl\.?\b/g,'vila').replace(/\bpq\.?\b/g,'parque').replace(/\bres\.?\b/g,'residencial').replace(/\bjardim\b/g,'jardim')
  .replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim(); }
function escrito26(valor, fonte){ const v=ancora26(valor), f=` ${ancora26(fonte)} `; if(!v) return false;
  const palavras=v.split(' ').filter(w=>!['rua','r','avenida','av','travessa','tv','estrada','alameda','praca','de','da','do','das','dos','e'].includes(w));
  return palavras.length>0 && palavras.every(w=>f.includes(` ${w} `)); }
let IA26_FORM=null, IA26_NOME_GENERICO=false;
if (IA26_FEITA && TEXTO_IA26.has(st.etapa)) {
  try { const m=IA26_RAW.match(/\{[\s\S]*\}/); IA26_FORM=m ? JSON.parse(m[0]) : null; } catch (e) { IA26_FORM=null; }
  const fonte=(['endereco','alter_endereco'].includes(st.etapa) && st.enderecoParcial ? st.enderecoParcial+' ' : '')+String(d.message ?? '');
  const F=IA26_FORM||{}; const ok=k=>F[k]!=null && String(F[k]).trim() && escrito26(F[k],fonte);
  let novo='';
  if (['endereco','alter_endereco'].includes(st.etapa) && ok('rua') && F.numero!=null && /^\d{1,5}[a-z]?$/i.test(String(F.numero).trim()) && ancora26(fonte).split(' ').includes(String(F.numero).trim().toLowerCase())) {
    novo=`${String(F.rua).trim()}, ${String(F.numero).trim()}${ok('complemento') ? ' - '+String(F.complemento).trim() : ''}${ok('bairro') ? ', '+String(F.bairro).trim() : ''}`;
    st.enderecoParcial='';
  } else if (['bairro','alter_bairro'].includes(st.etapa) && ok('bairro')) novo=String(F.bairro).trim();
  else if (['recebedor','alter_recebedor'].includes(st.etapa) && ok('nome')) {
    if (/^(minha |meu |a |o )?(vizinh[oa]|mae|pai|filh[oa]|marido|esposa|mulher|irm[aã]o?|irma|porteiro|portaria|sogr[oa]|av[oó]|tia|tio|namorad[oa]|cunhad[oa]|colega|chefe|patr[aã]o|empregada|diarista|cliente|pessoa|moca|moco|senhora|senhor)$/.test(ancora26(F.nome))) IA26_NOME_GENERICO=true;
    else novo=String(F.nome).trim();
    if (novo && st.endereco && ok('complemento') && !String(st.endereco).toLowerCase().includes(String(F.complemento).trim().toLowerCase())) { anexarComplemento(String(F.complemento).trim()); ANOT28=String(F.complemento).trim(); }
  }
  if (novo) { msg=novo; msgOriginal=novo; IA26_USOU=true; }
}
if (IA26_COD && !TEXTO_IA26.has(st.etapa)) {
  const e=st.etapa; let novo='';
  if (/^\d{1,2}$/.test(IA26_COD)) { if (['confirmacao','confirmando'].includes(e) && IA26_COD==='1') novo='ia_conf'; else if (!(e==='cancelar_pergunta' && IA26_COD==='1')) novo=IA26_COD; }
  else if (IA26_COD==='ATENDENTE') novo='atendente';
  else if (IA26_COD==='CANCELAR') novo = e==='confirmacao' ? '3' : 'cancelar';
  else if (IA26_COD==='MENU') novo='menu';
  else if (IA26_COD.startsWith('QTD')) { const q=Number(IA26_COD.slice(3).replace(/\D/g,'')); if (q>=1 && q<=999) novo=`${q} bandejas`; }
  if (novo) { msg=novo; msgOriginal=novo; IA26_USOU=true; }
}
function promptIA26(tela, mensagem, etapa){
  return `Você ajuda o robô de atendimento dos Granja Exemplo (venda de bandejas de ovos com entrega em Itaverde) a entender a mensagem de um cliente no WhatsApp.\n\nO robô mostrou esta tela para o cliente:\n"""\n${tela}\n"""\n\nO cliente respondeu:\n"""\n${mensagem}\n"""\n\nResponda com UMA linha, só com um destes códigos:\n- o NÚMERO da opção da tela que o cliente quis escolher (ex.: 2), somente se estiver claro;\n${['quantidade','quantidade_livre'].includes(etapa) ? '- QTD:<número> se o cliente disse quantas bandejas quer (ex.: QTD:6);\n' : ''}- ATENDENTE se o cliente pediu para falar com uma pessoa ou está reclamando de um problema;\n- CANCELAR se o cliente quer desistir do pedido;\n- MENU se ele quer voltar ao início;\n- NAO_SEI se não der para ter certeza.\n\nNão explique. Não escreva mais nada além do código.`;
}

function cartInfo(s=st) {
  const itens = [];
  let totalCentavos = 0;
  let quantidade = 0;
  for (const i of s.carrinho || []) {
    const p = mapa.get(String(i.codigo));
    if (!p) continue;
    const q = Number(i.q);
    itens.push({ ...p, q });
    quantidade += q;
    totalCentavos += q * Math.round(Number(p.preco) * 100);
  }
  return {
    itens,
    quantidade,
    totalCentavos,
    produto: itens.map(i => `${i.q}x ${i.nome}`).join(', '),
    total: brl(totalCentavos)
  };
}
function estoqueMaximoPara(codigo) {
  if(c.controleEstoqueAtivo !== true) return Infinity;
  const p=mapa.get(String(codigo));
  if(!p) return 0;
  const livreBruto = p.estoqueLivre ?? (Number(p.estoqueBandejas||0)-Number(p.estoqueReservado||0));
  return Math.max(0,Number(livreBruto||0));
}
function addItem(codigo,q) {
  const x=String(codigo);
  const n=Number(q);
  if(!mapa.has(x) || !Number.isInteger(n) || n<=0) return {ok:false,motivo:'quantidade_invalida'};

  const atual=st.carrinho.find(i=>String(i.codigo)===x);
  const atualQ=atual ? Number(atual.q) : 0;
  const novoQ=atualQ+n;
  const totalAtual=(st.carrinho||[]).reduce((s,i)=>s+Number(i.q||0),0);
  const novoTotal=totalAtual+n;

  // Mesma regra do backend: no máximo 999 bandejas no pedido inteiro.
  if(novoQ>999 || novoTotal>999) return {ok:false,motivo:'limite',limite:999};

  const maximo=estoqueMaximoPara(x);
  if(c.controleEstoqueAtivo===true && novoQ>maximo){
    const p=mapa.get(x)||{};
    return {ok:false,motivo:'estoque',disponivel:maximo,solicitado:novoQ,nome:String(p.nome||x)};
  }

  if(atual) atual.q=novoQ;
  else st.carrinho.push({codigo:x,q:n});
  return {ok:true};
}
function menu() {
  return `🥚 *Granja Exemplo*\n\n` +
    `Olá! 😊 Como posso te ajudar hoje?\n\n` +
    `1️⃣ Ver preços e produtos\n` +
    `2️⃣ Fazer um pedido\n` +
    `3️⃣ Informações de entrega\n` +
    `4️⃣ Falar com atendente`;
}
function precos() {
  // 07/11 — produto com 🥚 (antes era 1️⃣ e ficava igual ao "1️⃣ Iniciar um pedido").
  const itens = catalogo.map((p,i) =>
    `🥚 ${p.nome} — R$ ${Number(p.preco).toFixed(2).replace('.', ',')}`
  ).join('\n');
  return `🥚 *Preços e produtos*\n\nConfira nossas opções:\n\n${itens}\n\n🚚 Entrega gratuita em Itaverde/SP.\n\n` +
    `1️⃣ Iniciar um pedido\n` +
    `2️⃣ Voltar ao menu`;
}
function produtos() {
  const teclas=['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣','6️⃣','7️⃣','8️⃣','9️⃣'];
  return `*Escolha o tipo de ovo:*\n\n` +
    tiposOvos.map((t,i) =>
      `${teclas[i] || String(i+1)} ${t.nome}`
    ).join('\n') +
    `\n\n0️⃣ Voltar`;
}
function opcoesTipo(codigoTipo) {
  const tipo = mapaTipos.get(String(codigoTipo));
  const opcoes = produtosDoTipo(codigoTipo);
  const teclas=['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣','6️⃣','7️⃣','8️⃣','9️⃣'];

  if (!tipo) return produtos();

  if (!opcoes.length) {
    return `🥚 *${tipo.nome}*\n\n` +
      `As opções de quantidade/preço deste tipo ainda não foram configuradas.\n\n` +
      `0️⃣ Voltar`;
  }

  return `🥚 *${tipo.nome}*\n\nEscolha a quantidade de ovos por bandeja:\n\n` +
    opcoes.map((p,i) => {
      const livre=estoqueMaximoPara(p.codigo);
      const status=(c.controleEstoqueAtivo===true && livre<=0) ? ' — *ESGOTADO*' : '';
      return `${teclas[i] || String(i+1)} ${Number(p.quantidadeOvos || 0) > 0 ? `${p.quantidadeOvos} ovos` : p.nome} — R$ ${Number(p.preco).toFixed(2).replace('.', ',')}${status}`;
    }).join('\n') +
    `\n\n0️⃣ Voltar`;
}
function quantidade(nome) {
  return `${nome ? `Produto: *${nome}*\n\n` : ''}Quantas bandejas deseja?\n\n` +
    `1️⃣ 1 bandeja\n2️⃣ 2 bandejas\n3️⃣ 3 bandejas\n4️⃣ Outra quantidade\n0️⃣ Voltar`;
}

function adicionarOutro() {
  const ci = cartInfo();
  return `*Carrinho:* ${ci.produto || '-'}\n*Total:* ${ci.total}\n\n` +
    `Deseja adicionar outro produto?\n\n1️⃣ Sim\n2️⃣ Não, continuar`;
}
function pagamentoMenu(voltar='3') {
  const pix = c.pixAtivo === true && String(c.chavePix ?? '').trim();
  if (pix) {
    return `*Forma de pagamento:*\n\n1️⃣ Pix\n2️⃣ Cartão na entrega\n3️⃣ Dinheiro na entrega\n4️⃣ Voltar`;
  }
  return `*Forma de pagamento:*\n\n1️⃣ Cartão na entrega\n2️⃣ Dinheiro na entrega\n3️⃣ Voltar`;
}
function repetirMenu() {
  const p=h?.ultimoPedido || {};
  return `*Seu último pedido:*\n${p.produto || '-'}\nTotal anterior: ${p.totalAnterior || '-'}\n\n` +
    `1️⃣ Repetir meu último pedido\n` +
    `2️⃣ Fazer um pedido diferente\n` +
    `3️⃣ Voltar ao menu principal`;
}
function enderecoAnteriorMenu() {
  const p=h?.ultimoPedido || {};
  const s2=segundoEndereco31();
  return `*Último endereço:* ${p.endereco || '-'}\n${s2 ? `*Outro endereço que você já usou:* ${s2.endereco}\n` : ''}\n` +
    `1️⃣ Usar o último endereço\n` +
    `2️⃣ Informar outro endereço\n` +
    `3️⃣ Voltar` + (s2 ? `\n4️⃣ Usar o outro endereço` : '');
}
function alterMenu() {
  return `*O que deseja alterar?*\n\n` +
    `1️⃣ Produtos ou quantidade\n` +
    `2️⃣ Endereço de entrega\n` +
    `3️⃣ Nome de quem recebe\n` +
    `4️⃣ Forma de pagamento\n` +
    `5️⃣ Dia da entrega\n` +
    `6️⃣ Voltar ao resumo`;
}
function assinaturaResumo() {
  const ci=cartInfo();
  return JSON.stringify({
    itens:ci.itens.map(i=>({
      codigo:String(i.codigo ?? ''),
      q:Number(i.q),
      precoCentavos:Math.round(Number(i.preco)*100),
      ativo:i.ativo!==false
    })),
    totalCentavos:ci.totalCentavos,
    endereco:String(st.endereco ?? ''),
    bairro:String(st.bairro ?? ''),
    recebedor:String(st.recebedor ?? ''),
    pagamento:String(st.pagamento ?? ''),
    dataEntrega:String(st.dataEntrega ?? '')
  });
}
function resumo() {
  const ci=cartInfo();
  st.resumoAssinatura=assinaturaResumo();
  return `*Resumo do seu pedido Granja Exemplo*\n\n` +
    `*Itens:*\n${ci.itens.map(i=>`${i.q}x ${i.nome}`).join('\n')}\n\n` +
    `*Total:* ${ci.total}\n` +
    `*Entrega:* ${entregaRotuloAtual() || 'a definir'} (grátis em Itaverde/SP)\n` +
    `*Endereço:* ${st.endereco}\n` +
    `*Bairro:* ${st.bairro}\n` +
    `*Recebedor:* ${st.recebedor}\n` +
    `*Pagamento:* ${st.pagamento}\n\n` +
    `1️⃣ Sim, confirmar pedido\n` +
    `2️⃣ Alterar dados\n` +
    `3️⃣ Cancelar`;
}
function promptAtual() {
  const etapa=String(st.etapa || 'menu');
  if (etapa==='menu') return menu();
  if (etapa==='precos') return precos();
  if (etapa==='info_entrega') return textoEntrega();
  if (etapa==='repetir') return repetirMenu();
  if (etapa==='repetir_indisponivel') return `Não consigo repetir exatamente o último pedido porque algum item não está disponível.\n\n1️⃣ Fazer um novo pedido\n2️⃣ Voltar ao menu`;
  if (etapa==='produto') return produtos();
  if (etapa==='produto_opcao') return opcoesTipo(st.tipoOvoPendente);
  if (etapa==='quantidade') {
    const p=mapa.get(String(st.produtoPendente));
    return quantidade(p ? (opcaoUnica(st.tipoOvoPendente) ? `${p.nome} — ${precoTxt(p)}` : p.nome) : '');
  }
  if (etapa==='quantidade_livre') return `Digite somente a quantidade desejada em números.\n\nExemplo: 5`;
  if (etapa==='adicionar_outro') return adicionarOutro();
  if (etapa==='endereco_opcao') return enderecoAnteriorMenu();
  if (etapa==='endereco') return `Informe o endereço completo para entrega em Itaverde/SP.\n\nExemplo: Rua Exemplo, 123, Bairro Exemplo\n\n🏢 Se for *condomínio ou prédio*, já coloque o *bloco e apartamento* (ou o nº da casa).`;
  if (etapa==='bairro') return `Qual é o bairro da entrega?`;
  if (etapa==='recebedor') return `Qual é o nome de quem vai receber o pedido?`;
  if (etapa==='pagamento') return pagamentoMenu();
  if (etapa==='troco') return `Precisa de troco?\n\nSe sim, informe para qual valor.\nSe não precisar, digite *não*.`;
  if (etapa==='data_entrega') return promptDataEntrega();
  if (etapa==='confirmacao') return resumo();
  if (etapa==='alterar_pre') return alterMenu();
  if (etapa==='alter_endereco') return `Informe o novo endereço completo em Itaverde/SP.\n\n🏢 Se for *condomínio ou prédio*, coloque o *bloco e apartamento* (ou o nº da casa).`;
  if (etapa==='alter_bairro') return `Qual é o bairro do novo endereço?`;
  if (etapa==='alter_recebedor') return `Digite o novo nome de quem vai receber.`;
  if (etapa==='alter_pagamento') return pagamentoMenu();
  if (etapa==='alter_troco') return `Informe o valor para troco ou digite *não*.`;
  if (etapa==='confirmando') return `A confirmação já foi enviada para registro.\n\nSe não tiver recebido a confirmação final, envie:\n1️⃣ Tentar confirmar novamente\n2️⃣ Cancelar esta tentativa`;
  if (etapa==='data_pre') return promptDataPre();
  if (etapa==='pos_pedido') return `1️⃣ Iniciar um novo pedido\n2️⃣ Voltar ao menu principal`;
  if (etapa==='cancelar_pergunta') return `Confirma o cancelamento?\n\n1️⃣ Sim, cancelar\n2️⃣ Não, manter o pedido`;
  if (etapa==='cancelar_confirmado') return `Envie o ID do pedido que deseja cancelar. Para sair, digite *menu*.`;
  if (etapa==='legado_alteracao') return `A alteração do pedido está em andamento. Para sair, digite *menu*.`;
  return menu();
}
function seguirCarrinho26(){
  const ci=cartInfo();
  const topo=`*Carrinho:* ${ci.produto || '-'} — *Total:* ${ci.total}\n\n`;
  if (st.retornoAposCarrinho==='resumo' && st.endereco && st.bairro && st.recebedor && st.pagamento) { st.retornoAposCarrinho=''; st.carrinhoBackupAlteracao=[]; st.etapa='confirmacao'; return resumo(); }
  if (st.enderecoPre && st.endereco) {
    st.enderecoPre=false;
    if (!st.bairro) { st.etapa='bairro'; return topo+`Qual é o bairro da entrega?`; }
    if (!st.recebedor) { st.etapa='recebedor'; return topo+`Qual é o nome de quem vai receber o pedido?`; }
    st.etapa='pagamento'; return pagamentoMenu();
  }
  const endHist=String(h?.ultimoPedido?.endereco ?? '').trim();
  if (endHist) { st.etapa='endereco_opcao'; st.retornoEndereco='carrinho'; return topo+enderecoAnteriorMenu(); }
  st.etapa='endereco'; return topo+promptAtual();
}
// ===== 31/10 — funções novas =====
function pixCopiaECola31(centavos){
  const limpa=(s,max)=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9 ]/g,' ').replace(/\s+/g,' ').trim().toUpperCase().slice(0,max).trim();
  const f=(id,v)=>{v=String(v);return id+String(v.length).padStart(2,'0')+v;};
  const crc16=(s)=>{let x=0xFFFF;for(let i=0;i<s.length;i++){x^=s.charCodeAt(i)<<8;for(let j=0;j<8;j++)x=(x&0x8000)?((x<<1)^0x1021)&0xFFFF:(x<<1)&0xFFFF;}return x.toString(16).toUpperCase().padStart(4,'0');};
  let p=f('00','01')+f('26',f('00','br.gov.bcb.pix')+f('01',String(c.chavePix).trim()))+f('52','0000')+f('53','986')+f('54',(centavos/100).toFixed(2))+f('58','BR')+f('59',limpa(c.pixNomeRecebedor||'OVOS MARTA',25)||'OVOS MARTA')+f('60',limpa(c.pixCidade||'ITAVERDE',15)||'ITAVERDE')+f('62',f('05','***'))+'6304';
  return p+crc16(p);
}
function aplicarObs31(){
  if (!st.obsEntrega || !st.endereco) return;
  if (String(st.endereco).includes(`obs: ${st.obsEntrega}`)) return;
  const e=String(st.endereco).replace(/\s+-\s+obs:.*?(?=\s+-\s+(?:obs|mapa):|,|$)/gi,'');
  const temTb=/,\s*Itaverde\/SP\s*$/i.test(e);
  const base=e.replace(/,\s*Itaverde\/SP\s*$/i,'').trim();
  st.endereco=`${base} - obs: ${st.obsEntrega}${temTb ? ', Itaverde/SP' : ''}`;
}
function aplicarMapa31(){
  if (!st.mapaLink || !st.endereco) return;
  if (String(st.endereco).includes(`mapa: ${st.mapaLink}`)) return;
  const e=String(st.endereco).replace(/\s+-\s+mapa:.*?(?=\s+-\s+(?:obs|mapa):|,|$)/gi,'');
  const temTb=/,\s*Itaverde\/SP\s*$/i.test(e);
  const base=e.replace(/,\s*Itaverde\/SP\s*$/i,'').trim();
  st.endereco=`${base} - mapa: ${st.mapaLink}${temTb ? ', Itaverde/SP' : ''}`;
}
function limpaEnd31(e){ return String(e ?? '').replace(/\s+-\s+(?:obs|mapa):.*?(?=\s+-\s+(?:obs|mapa):|,|$)/gi,'').trim(); }
function segundoEndereco31(){
  const primeiro=ancora26(limpaEnd31(h?.ultimoPedido?.endereco));
  for (const p of (PED31.pedidos||[])) {
    const e=limpaEnd31(p.endereco); if (!e) continue;
    if (ancora26(e)!==primeiro) return { endereco:e, bairro:String(p.bairro ?? '').trim() };
  }
  return null;
}
function rotuloData31(ds){
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ds||''))) return '';
  const dt=new Date(Number(ds.slice(0,4)),Number(ds.slice(5,7))-1,Number(ds.slice(8,10)));
  const j=odDias(c).find(x=>Number(x.dia)===dt.getDay());
  return `${OD_SEMANA[dt.getDay()]}, ${ds.slice(8,10)}/${ds.slice(5,7)}${j ? ` — ${fmtH(j.inicio)} às ${fmtH(j.fim)}` : ''}`;
}
function horaSP31(iso){ try { return new Date(iso).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}); } catch (e) { return ''; } }
function menuBoasVindas31(){
  return menu().replace('Olá! 😊 Como posso te ajudar hoje?', () => `Olá! Seja bem-vindo(a) 😊 Funciona assim:\n🚚 Entrega *grátis* em Itaverde/SP: ${textoDiasEntrega()}\n💳 Pagamento por *Pix*${soPix() ? '' : ', cartão ou dinheiro na entrega'}\n\nComo posso te ajudar?`);
}
function chamarIA31(prompt){
  return [{ json:{ acao:'ia', mensagem:'', estadoJson:estadoRaw26, etapa:stAntes26.etapa, cancelarRef:String(stAntes26.cancelarRef ?? ''), dataEntrega:String(stAntes26.dataEntrega ?? ''), entregaRotulo:'', iaPrompt:prompt } }];
}
function promptPedido31(m){
  return `Um cliente de uma loja de ovos em Itaverde mandou um pedido pelo WhatsApp. Leia a mensagem e preencha o formulário.\n\nMensagem do cliente:\n«${m}»\n\nResponda SOMENTE com um JSON numa linha, com as chaves: quantidade, rua, numero, complemento, bairro, nome.\nRegras:\n- quantidade = quantas bandejas o cliente quer, em número (ex.: "duas bandejas" → 2). Use null se ele não disse.\n- Copie as outras informações exatamente como o cliente escreveu. Não invente, não corrija e não complete nada.\n- Use null para tudo que não estiver escrito na mensagem.\n- numero = só o número da casa (ex.: 314). Não confunda com a quantidade de bandejas.\n- nome = só o nome de quem vai receber (ex.: de "em nome da Maria" → "Maria").\nNão escreva mais nada.`;
}
function formPedido31(){
  if (!IA26_FEITA) return null;
  try { const m=IA26_RAW.match(/\{[\s\S]*\}/); const F=m ? JSON.parse(m[0]) : null; return (F && typeof F==='object' && Object.prototype.hasOwnProperty.call(F,'quantidade')) ? F : null; } catch (e) { return null; }
}
function qtdEscrita31(q){
  const toks=ancora26(String(d.message ?? '')).split(' ');
  if (toks.includes(String(q))) return true;
  return Object.entries(NUM_PALAVRA).some(([w,v])=>Number(v)===q && toks.includes(w));
}
function pareceEndereco31(t){ return /\b(rua|r|av|avenida|travessa|tv|estrada|alameda|praca|rodovia|viela|largo|jardim|vila|parque|residencial|condominio|bairro|numero)\b/.test(ancora26(t)); }
function pareceQtd31(r){ return /\b(\d{1,3}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\b/.test(r) && /\b(quero|queria|vou querer|manda|mande|mandar|me manda|me ve|preciso|pedido|pedir|encomend\w*|separa|reserva|bandejas?|cartelas?|caixas?|pentes?)\b/.test(r); }
function enderecoRegra31(t){
  const em=String(t||'').match(/\b((?:rua|r\.|av\.?|avenida|travessa|tv\.?|estrada|alameda|praca|praça|rodovia|viela|largo)\s+[^\n]{4,160})/i);
  if (!em) return false;
  let cand=em[1].replace(/[,.;\s]+(?:em nome d[eoa]|nome|quem (?:vai )?recebe|recebedor)\b[\s\S]*$/i,'').trim();
  for (let i=0;i<4;i++) cand=cand.replace(/[,.;\s]+(?:pra|para|no dia|dia|na|no|amanh[aã]|hoje|ter[cç]a|quinta|s[aá]bado|feira|\d{1,2}\/\d{1,2})\s*$/i,'').trim();
  return parseEndereco(cand).ok;
}
function enderecoDoForm31(F){
  const fonte=String(d.message ?? ''); const ok=k=>F && F[k]!=null && String(F[k]).trim() && escrito26(F[k],fonte);
  if (!ok('rua') || F.numero==null || !/^\d{1,5}[a-z]?$/i.test(String(F.numero).trim()) || !ancora26(fonte).split(' ').includes(String(F.numero).trim().toLowerCase())) return '';
  return `${String(F.rua).trim()}, ${String(F.numero).trim()}${ok('complemento') ? ' - '+String(F.complemento).trim() : ''}${ok('bairro') ? ', '+String(F.bairro).trim() : ''}`;
}
function nomeDoForm31(F){
  const fonte=String(d.message ?? '');
  if (!F || F.nome==null || !String(F.nome).trim() || !escrito26(F.nome,fonte)) return '';
  if (/^(minha |meu |a |o )?(vizinh[oa]|mae|pai|filh[oa]|marido|esposa|mulher|irm[aã]o?|irma|porteiro|portaria|sogr[oa]|av[oó]|tia|tio|namorad[oa]|cunhad[oa]|colega|chefe|patr[aã]o|empregada|diarista|cliente|pessoa|moca|moco|senhora|senhor)$/.test(ancora26(F.nome))) return '';
  return String(F.nome).trim().slice(0,60);
}
function response(mensagem, acao='responder') {
  if (acao==='responder' && st.obsEntrega && st.endereco) aplicarObs31();
  if (acao==='responder' && st.mapaLink && st.endereco) aplicarMapa31();
  // 26/10 (2) — só existe 1 produto: não pergunta "adicionar outro produto?".
  if (acao==='responder' && st.etapa==='adicionar_outro' && catalogo.length===1) {
    const antes=adicionarOutro();
    const depois=seguirCarrinho26();
    mensagem=String(mensagem ?? '').includes(antes) ? String(mensagem).replace(antes, () => depois) : depois;
  }
  // 24/10 — só Pix: a tela "Forma de pagamento" é pulada (e "alterar pagamento" só avisa).
  let notaSoPix='';
  if (acao==='responder' && soPix() && (st.etapa==='pagamento' || st.etapa==='alter_pagamento')) {
    const alter=st.etapa==='alter_pagamento';
    st.pagamento='Pix'; st.retornoDepoisPagamento=''; st.etapa='confirmacao';
    mensagem=resumo();
    notaSoPix = alter ? '💳 No momento aceitamos *somente Pix*.\n\n' : '💳 *Pagamento: Pix* — o Pix vai logo depois que você confirmar o pedido.\n\n';
  }
  // V35.29 — antes do resumo final, o cliente escolhe o dia da entrega (e a data tem que continuar disponível).
  if (acao==='responder' && st.etapa==='confirmacao' && !dataEntregaValida(st.dataEntrega)) {
    const tinha=Boolean(st.dataEntrega);
    st.dataEntrega='';
    st.etapa='data_entrega';
    mensagem=(tinha ? '⚠️ A data escolhida não está mais disponível. Escolha outra:\n\n' : '') + promptDataEntrega();
  }
  if (notaSoPix) mensagem = notaSoPix + String(mensagem ?? '');
  // 24/10 — pula as telas que só teriam uma opção.
  if (acao==='responder' && st.etapa==='produto') {
    const t=tipoUnico();
    if (t) {
      const antes=produtos();
      st.tipoOvoPendente=t; st.produtoPendente=''; st.etapa='produto_opcao';
      const depois=opcoesTipo(t);
      mensagem=String(mensagem ?? '').includes(antes) ? String(mensagem).replace(antes, () => depois) : depois;
    }
  }
  if (acao==='responder' && st.etapa==='produto_opcao') {
    const p=opcaoUnica(st.tipoOvoPendente);
    if (p && !(c.controleEstoqueAtivo===true && estoqueMaximoPara(p.codigo)<=0)) {
      const antes=opcoesTipo(st.tipoOvoPendente);
      st.produtoPendente=String(p.codigo); st.etapa='quantidade';
      const depois=quantidade(`${p.nome} — ${precoTxt(p)}`);
      mensagem=String(mensagem ?? '').includes(antes) ? String(mensagem).replace(antes, () => depois) : depois;
    }
  }
  // 31/10 (tarde) — 1ª conversa: boas-vindas; cliente antigo: lembra o último pedido.
  if (acao==='responder' && st.etapa==='menu' && String(mensagem ?? '').includes(menu())) {
    if (PED31.ok && PED31.primeira && h.historicoEncontrado!==true && !(PED31.pedidos||[]).length) mensagem=String(mensagem).replace(menu(), () => menuBoasVindas31());
    else if (h.historicoEncontrado===true && String(h?.ultimoPedido?.produto ?? '').trim() && c.aceitarPedidos===true) mensagem=String(mensagem).replace(menu(), () => `${menu()}\n\n🔁 Seu último pedido: *${String(h.ultimoPedido.produto).trim()}* — escolha *2* para repetir.`);
  }
  // 01/11 (noite) — condomínio sem bloco/apto: lembra na pergunta do nome (sem etapa nova).
  if (acao==='responder' && st.etapa==='recebedor' && st.endereco && !st.dicaCondo28 && condoSemCompl28() && /\*?nome\*? de quem vai receber/.test(String(mensagem ?? ''))) {
    mensagem=String(mensagem)+'\n\n_(Se for condomínio ou prédio, pode mandar o *bloco/apto* junto com o nome — e se puder deixar na portaria, é só avisar 😉)_';
    st.dicaCondo28=true;
  }
  // 07/11 — entrega no trabalho e endereço rural: dicas na pergunta do nome (uma vez por endereço).
  if (acao==='responder' && st.etapa==='recebedor' && st.endereco && /\*?nome\*? de quem vai receber/.test(String(mensagem ?? ''))) {
    const ne29=semPontuacao(st.endereco||'');
    const ed29=String(st.endereco||''); const semRua29=semPontuacao(/^\s*(rua|r\.?|av\.?|avenida|travessa|tv\.?|alameda|pra[cç]a|largo|viela)\s/i.test(ed29) ? ed29.split(',').slice(1).join(' ') : ed29);
    if (!st.dicaTrab29 && TRAB29.test(semRua29)) { mensagem=String(mensagem)+'\n\n_(Como é no *trabalho*, me diz o nome de *quem procurar na recepção* — e o setor, se tiver 😉)_'; st.dicaTrab29=true; }
    if (!st.dicaLoc29 && RURAL29.test(ne29)) { mensagem=String(mensagem)+'\n\n📍 _Se puder, mande também a *localização* pelo WhatsApp (📎 → Localização). Ajuda o entregador a achar._'; st.dicaLoc29=true; }
  }
  // 07/11 — pedido grande: a Marta fica sabendo antes da confirmação (uma vez por pedido).
  if (acao==='responder' && ETAPAS_PED29.has(st.etapa)) {
    const ci29=cartInfo(); const lim29=Number(c.alertaPedidoGrande || 15);
    if (Number(ci29.quantidade||0)>=lim29 && Number(ci29.quantidade||0)>Number(st.avisoGrandeQ29||0)) { st.avisoGrande29=true; st.avisoGrandeQ29=Number(ci29.quantidade||0); EXTRAS31.push({ para:'marta', texto:`🔔 *Pedido grande em andamento*\n👤 ${String(d.pushName || 'Cliente')} (${String(d.chatId || '').split('@')[0]})\n🥚 ${ci29.produto} — ${ci29.total}\n_(ainda não confirmou — confere o estoque)_` }); }
  }
  // 07/11 — endereço fora de Itaverde: a Marta fica sabendo da procura (uma vez por conversa).
  if (acao==='responder' && FORA29 && !String(st.avisoFora29||'').includes(FORA29)) { st.avisoFora29=`${typeof st.avisoFora29==='string' ? st.avisoFora29 : ''}|${FORA29}`; const ci29b=cartInfo(); EXTRAS31.push({ para:'marta', texto:`📣 *Procura fora de Itaverde*\n👤 ${String(d.pushName || 'Cliente')} (${String(d.chatId || '').split('@')[0]}) queria entrega em *${FORA29}*${Number(ci29b.quantidade||0) ? ` — ${ci29b.produto}` : ''}.` }); }
  if (acao==='responder' && ANOT28) { mensagem=`Anotei: *${ANOT28}* 👍\n\n${mensagem}`; ANOT28=''; }
  // 31/10 — pedido numa mensagem só: mostra o que foi anotado antes da próxima pergunta.
  if (PREFIXO31 && acao==='responder' && !String(mensagem ?? '').includes('Anotei: *')) mensagem=`${PREFIXO31}\n\n${mensagem}`;
  // 26/10 — depois de 2 "não entendi" seguidos, oferece falar com a Marta.
  if (acao==='responder') {
    // 26/10 (3) — antes de dizer "não entendi", pede ajuda à IA (uma vez por mensagem).
    if (!IA26_FEITA && c.iaFallback !== false && /^Não entendi/.test(String(mensagem ?? '')) && !ETAPAS_TEXTO.has(stAntes26.etapa) && String(d.message ?? '').trim().length>=2 && String(d.message ?? '').trim().length<=300) {
      const atual=st; st=JSON.parse(JSON.stringify(stAntes26)); let tela=''; try { tela=promptAtual(); } catch (e) { tela=''; } st=atual;
      return [{ json:{ acao:'ia', mensagem:'', estadoJson:estadoRaw26, etapa:stAntes26.etapa, cancelarRef:String(stAntes26.cancelarRef ?? ''), dataEntrega:String(stAntes26.dataEntrega ?? ''), entregaRotulo:'', iaPrompt:promptIA26(tela, String(d.message ?? '').trim(), stAntes26.etapa) } }];
    }
    const naoEntendeu=/^(Não entendi|Nome inválido|Bairro inválido|Quantidade inválida|Valor de troco inválido|❌)/.test(String(mensagem ?? ''));
    st.naoEntendi = naoEntendeu ? Number(st.naoEntendi||0)+1 : 0;
    if (naoEntendeu && st.naoEntendi>=3) { st.naoEntendi=0; acao='humano'; mensagem='Desculpe, não estou conseguindo entender 😅 Já chamei a Marta para te ajudar por aqui. Ela responde assim que possível.'; }
    else if (naoEntendeu && st.naoEntendi>=2) mensagem = String(mensagem) + '\n\n💬 Se preferir, digite *atendente* que a Marta te responde.';
  }
  // 27/10 — registro de falhas (para revisar e corrigir o bot toda semana).
  let registro26=null;
  { const falhou=/^(Não entendi|Nome inválido|Bairro inválido|Quantidade inválida|Valor de troco inválido|❌|Faltou o \*número\*|Desculpe, não estou)/.test(String(mensagem ?? ''));
    const m31=norm(String(d.message ?? '')).trim();
    const repetiu31=m31.length>=4 && !/^\d+$/.test(m31) && !SIM26.test(r26) && !NAO26.test(r26) && String(stAntes26.ultimaMsg31 ?? '')===m31;
    const confuso31=CONFUSO31 || repetiu31 || (/^[\s?!.¿]+$/.test(String(d.message ?? '')) && String(d.message ?? '').includes('?'));
    const tipo = acao==='humano' ? (IRRITADO31 ? 'cliente_irritado' : OCORRENCIA31 ? 'ocorrencia' : 'chamou_marta') : falhou ? 'nao_entendeu' : confuso31 ? 'cliente_confuso' : IA26_USOU ? 'ia_ajudou' : '';
    if (tipo) registro26={ tipo, etapa:String(stAntes26?.etapa ?? '') + (OCORRENCIA31 && (pedAberto31() || (PED31.pedidos||[])[0]) ? ` · pedido #${(pedAberto31() || PED31.pedidos[0]).numero_pedido}` : ''), msg:String(d.message ?? '').slice(0,600), resp:String(mensagem ?? '').slice(0,500), ia:String(IA26_RAW||'').slice(0,400) }; }
  try { st.ultimaMsg31=norm(String(d.message ?? '')).trim().slice(0,200); } catch (e) {}
  if (acao==='responder' || acao==='confirmar' || acao==='humano') st.resp29=Date.now(); // 07/11 — hora da última resposta (ver 'silencio')
  st = sanitizeState(st);
  return [{
    json:{
      acao,
      registro26,
      extras:acao==='responder' ? EXTRAS31 : [],
      mensagem:String(mensagem ?? ''),
      estadoJson:JSON.stringify(st),
      etapa:st.etapa,
      cancelarRef:String(st.cancelarRef ?? ''),
      dataEntrega:String(st.dataEntrega ?? ''),
      entregaRotulo:entregaRotuloAtual()
    }
  }];
}
function promptDataPre(){
  const ops=odDatasDisponiveis(Number(c.opcoesDataEntrega)||3);
  st.opcoesEntrega=ops.map(o=>o.data);
  const nums=['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣'];
  if(!ops.length) return `No momento não há datas de entrega disponíveis.\n\n0️⃣ Voltar`;
  return `📅 *Quer pedir para qual data?*\n\n${ops.map((o,i)=>`${nums[i]||((i+1)+'.')} ${odRotulo(o)}`).join('\n')}\n0️⃣ Voltar${avisoSem31()}`;
}
function resetPedido(etapa='produto') {
  st = fresh(etapa);
}
function iniciarPedido() {
  // V35.28 — pedidos fechados (CONFIG ou botão do painel): avisa já no início, antes do carrinho.
  if (c.aceitarPedidos !== true) {
    st=fresh('menu');
    return response(`⏸️ *Novos pedidos estão temporariamente pausados.*\n\nVocê ainda pode ver preços e informações de entrega.\n\n${menu()}`);
  }
  const dataPre26=String(st.dataPreEscolhida||'');
  resetPedido();
  if (dataPre26 && dataEntregaValida(dataPre26)) st.dataEntrega=dataPre26;
  if (h.historicoEncontrado === true && h.ultimoPedido) {
    st.etapa='repetir';
    return response(repetirMenu());
  }
  st.etapa='produto';
  return response(produtos());
}
function parseHistorico() {
  const texto=String(h?.ultimoPedido?.produto ?? '').trim();
  if (!texto) return {ok:false,carrinho:[]};
  const segmentos=texto.split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean);
  const carrinho=[];
  for (const seg of segmentos) {
    const m=seg.match(/^(\d+)\s*[x×]\s*(.+)$/i);
    if (!m) return {ok:false,carrinho:[]};
    const q=Number(m[1]);
    const nome=norm(m[2]);
    const p=catalogo.find(x=>norm(x.nome)===nome);
    if (!p || !Number.isInteger(q) || q<=0 || q>999) return {ok:false,carrinho:[]};
    const atual=carrinho.find(i=>i.codigo===p.codigo);
    if (atual) {
      atual.q+=q;
      if(atual.q>999) return {ok:false,carrinho:[]};
    } else carrinho.push({codigo:p.codigo,q});
  }
  const total=carrinho.reduce((s,i)=>s+Number(i.q||0),0);
  if(total>999) return {ok:false,carrinho:[]};
  if(c.controleEstoqueAtivo===true){
    for(const i of carrinho){
      if(Number(i.q)>estoqueMaximoPara(i.codigo)) return {ok:false,carrinho:[],motivo:'estoque'};
    }
  }
  return {ok:carrinho.length>0,carrinho};
}
function ehComplementoEndereco(x){
  // 04/11 — aceita também abreviações (bl 2, apt 3, cond, ed, torre, qd, lt...). Antes "bl 2 ap 31" virava "cidade não confirmada".
  return /^(perto|pr[oó]ximo|proxima|em frente|frente|ao lado|atr[aá]s|esquina|depois d[aoe]|antes d[aoe]|ap|apto|apt|apartamento|bloco|bl|casa|cs|fundos|portaria|compl|complemento|ref|refer[eê]ncia|torre|lote|lt|quadra|qd|sala|sl|andar|sobrado|condom[ií]nio|cond|edif[ií]cio|ed|pr[eé]dio)(?=[\s\d.,:º°-]|$)/i
    .test(String(x ?? '').trim());
}

function cidadeForaConhecidaNoFinal(texto){
  const n=norm(texto).replace(/[.;]+$/,'').trim();
  const cidades=[
    'pindamonhangaba','tremembe','cacapava','sao jose dos campos','jacarei',
    'guaratingueta','lorena','aparecida','campos do jordao','roseira','potim',
    'sao paulo','rio de janeiro','pinda','sjc','redencao da serra'
  ];
  return cidades.concat(['ubatuba','caraguatatuba','campinas','curitiba','sorocaba','guarulhos','belo horizonte','porto alegre','florianopolis','ribeirao preto','goiania','brasilia','recife','fortaleza','manaus','cunha','cruzeiro']).find(cid => {
    const esc=cid.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    // 23/12 — "Vila Aparecida", "Jardim São Paulo", "Rua Nossa Senhora Aparecida" são bairro/rua, não cidade
    if (new RegExp(`(?:vila|vl|jardim|jd|parque|pq|bairro|residencial|conjunto|nossa senhora|n sra|rua|avenida|av|estrada|estrada de|praca|travessa|dona|maria|santa|loteamento|alto(?: d[aoe])?|chacara) ${esc}$`).test(n)) return false;
    return new RegExp(cidades.includes(cid) ? `(?:^|[\\s,;\\/-])${esc}$` : `[,;-]\\s*${esc}$`).test(n);
  }) || '';
}

function analisarLocalidadeEndereco(input) {
  const texto=String(input ?? '').replace(/\s+/g,' ').trim();

  // Mesma família de formatos aceita e removida depois:
  // Itaverde/SP, Itaverde - SP, Itaverde SP e somente Itaverde.
  const itaverdeFinal=/(?:^|[,;]\s*|\s+[-–]\s+|\s+)Itaverde(?:\s*(?:[-\/]\s*|\s+)SP)?\s*$/i;
  if(itaverdeFinal.test(texto)) {
    return {explicita:true,cidade:'itaverde',uf:'SP',valida:true,ambigua:false};
  }

  const fora=cidadeForaConhecidaNoFinal(texto);
  if(fora){
    return {explicita:true,cidade:fora,uf:'',valida:false,ambigua:false};
  }

  // UF explícita sem Itaverde: outra UF é inválida; SP sozinho é ambíguo.
  const ufFinal=texto.match(/(?:^|[\s,;\/-])([A-Z]{2})\s*$/i);
  if(ufFinal && /^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/i.test(ufFinal[1]) && !/\b(do|da|de|dos|das|no|na|o|a)\s+[A-Z]{2}\s*$/i.test(texto)){ // 07/11
    const uf=String(ufFinal[1]).toUpperCase();
    return {explicita:true,cidade:'',uf,valida:false,ambigua:uf==='SP'};
  }

  // Com vírgulas, "rua, número, bairro, cidade" não é tratado como bairro.
  const partes=texto.split(',').map(x=>x.trim()).filter(Boolean);
  if(partes.length>=4){
    const ultimo=partes[partes.length-1];
    const anterior=partes[partes.length-2];
    const ultimoTextual=/[A-Za-zÀ-ÿ]/.test(ultimo) && !/^\d+[A-Za-z]?$/.test(ultimo);
    const anteriorTextual=/[A-Za-zÀ-ÿ]/.test(anterior) && !/^\d+[A-Za-z]?$/.test(anterior);
    if(ultimoTextual && anteriorTextual && !ehComplementoEndereco(ultimo) && !ehComplementoEndereco(anterior) && !LUGAR29.test(norm(ultimo)) && !LUGAR29.test(norm(anterior))){
      return {explicita:true,cidade:norm(ultimo),uf:'',valida:false,ambigua:true};
    }
  }

  // Sem vírgulas, um único bloco após o número é um bairro comum (Quiririm).
  // Bairros compostos com prefixos usuais também são aceitos. Outros casos
  // compostos ficam ambíguos para não transformar uma cidade em bairro.
  if(!texto.includes(',')){
    const m=texto.match(/\b\d+[A-Za-z]?\b[\s,;-]+(.+)$/);
    if(m){
      const cauda=norm(m[1]).replace(/^[,;\s-]+|[,;\s-]+$/g,'').trim();
      const palavras=cauda.split(/\s+/).filter(Boolean);
      const prefixoBairro=/^(jardim|jd|vila|parque|residencial|bairro|distrito|chacara|condominio|loteamento|bosque|recanto|portal)\b/;
      const caudaOk=/^(ap|apto|apt|apartamento|bloco|bl|casa|cs|fundos|sala|lote|quadra|qd|torre|andar|compl|complemento|ref|referencia|perto|proximo|em frente|ao lado|de|do|da|dos|das)\b/.test(cauda);
      if(false && palavras.length>=2 && !prefixoBairro.test(cauda) && !caudaOk){
        return {explicita:true,cidade:'',uf:'',valida:false,ambigua:true};
      }
    }
  }

  return {explicita:false,cidade:'',uf:'',valida:true,ambigua:false};
}

function removerItaverdeFinal(texto){
  return String(texto ?? '')
    .replace(/\s*(?:[,;]\s*|\s+[-–]\s+|\s+)Itaverde(?:\s*(?:[-\/]\s*|\s+)SP)?\s*$/i,'')
    .trim();
}

function parseEndereco(input) {
  let e=String(input ?? '').replace(/\s+/g,' ').trim();
  if(e.length<8) return {ok:false,erro:'Endereço muito curto.'};
  const local=analisarLocalidadeEndereco(e);
  if(local.explicita && !local.valida) {
    // 07/11 — cidade vizinha conhecida: resposta educada e a Marta fica sabendo da procura.
    if(!local.ambigua && local.cidade){ const nome=NOMES_CIDADE29[local.cidade] || local.cidade; return {ok:false,fora:nome,erro:`Poxa, por enquanto a gente entrega só em *Itaverde/SP* 😕 Já avisei a Marta que tem gente querendo em *${nome}*.\n\nSe tiver um endereço em Itaverde (trabalho, casa de parente), pode mandar aqui que eu anoto.`}; }
    return {ok:false,erro:local.ambigua
    ? 'Não consegui confirmar a cidade. Informe o endereço terminando em Itaverde/SP.'
    : 'A entrega é somente em Itaverde/SP.'};
  }
  const partes=partesEnderecoSeguro(e);
  if(!partes.temNumero) return {ok:false,erro:'Inclua o número da residência (ou s/n), separado do nome da rua. Exemplo: Rua 7 de Setembro, 123, Centro.'};
  if(!local.explicita) e=`${e.replace(/[\s,;-]+$/,'')}, Itaverde/SP`;
  return {ok:true,endereco:e,bairro:partes.bairro};
}

function aplicarEndereco(input, modo='normal') {
  // 26/10 — número mandado separado ("123") completa o endereço anterior.
  let entrada=limpaEnd32(String(input ?? '')) || String(input ?? '');
  // 01/11 (noite) — "Rua X, 200, Condomínio Y, Centro" / "Condomínio Y, Rua X, 200, Centro": o condomínio vira complemento.
  let condo28='';
  { const partes=entrada.split(/\s*(?:[,;]|\s-\s)\s*/).map(x=>x.trim()).filter(Boolean);
    if (partes.length>=3) {
      const i=partes.findIndex((x,k)=>/^(cond(?:om[ií]nio)?\.?|edif[ií]cio|ed\.|pr[eé]dio)\s+\S/i.test(x) || (/^residencial\s+\S/i.test(x) && k<partes.length-1));
      if (i>=0 && !/\d{2,}/.test(partes[i]) && partes.filter((x,k)=>k!==i).some(x=>/\d/.test(x))) { condo28=partes[i]; entrada=partes.filter((x,k)=>k!==i).join(', '); }
    }
  }
  { const f29=cidadeNoMeio29(entrada); if (f29) { FORA29=f29; return response(textoFora29(f29)); } } // 07/11: "moro em Pinda, Rua ..."
  { const m=entrada.match(/\b(rua|r\.|av\.?|avenida|travessa|tv\.?|estrada|alameda|pra[cç]a|rodovia|viela|largo)\s/i); if (m && m.index>0 && m.index<70 && !/\d/.test(entrada.slice(0,m.index))) {
    // 07/11: "Clínica Sorriso, Rua X, 10" — o nome do local vai pro fim (não some).
    const pre29=entrada.slice(0,m.index).replace(/[\s,;:-]+$/,'').replace(/^(?:entrega\s+)?(?:na|no|em|meu trabalho(?: e| é|:)?|trabalho(?: e| é|:)?|aqui (?:na|no))\s+/i,'').replace(/\s+(?:da|do|na|no|de)$/i,'').trim();
    entrada=entrada.slice(m.index);
    if (pre29 && (TRAB29.test(semPontuacao(pre29)) || /\b(sitio|chacara|fazenda|pousada|haras|rancho|recanto|granja)\b/.test(semPontuacao(pre29)))) entrada=`${entrada.replace(/[\s,;-]+$/,'')}, ${pre29}`;
  } }
  if (/^(mesmo endereco|o mesmo|mesmo|mesmo de antes|mesmo endereco de antes|mesmo endereco de sempre|mesmo de sempre|o mesmo de antes|mesmo lugar|o de sempre|igual antes|igual a ultima vez)$/.test(r26)) {
    const end=String(h?.ultimoPedido?.endereco ?? '').trim();
    if (end) { st.endereco=end; st.bairro=String(h?.ultimoPedido?.bairro ?? '').trim() || parseEndereco(end).bairro || ''; if (!st.bairro) { st.etapa = modo==='alter' ? 'alter_bairro' : 'bairro'; return response(`Certo! Usando *${end}*.\n\nQual é o bairro da entrega?`); } if (modo==='alter') { st.etapa='confirmacao'; return response(resumo()); } st.etapa='recebedor'; return response(`Certo! Usando *${end}* 👍\n\nQual é o nome de quem vai receber o pedido?`); }
    return response(`Não encontrei um endereço anterior aqui 😕 Me manda o endereço completo (rua e número).`);
  }
  if (st.enderecoParcial && /^(?:n|no|nº|numero|num)?\s*\.?\s*\d+[a-z]?\b/i.test(semPontuacao(entrada))) entrada=`${st.enderecoParcial}, ${entrada}`;
  const r=parseEndereco26(entrada);
  if (r.ok && /^(sitio|chacara|fazenda|pousada|haras|rancho|recanto|granja)\b/.test(norm(r.bairro||''))) r.bairro=''; // 23/12
  if (!r.ok) {
    if (/número da residência/i.test(String(r.erro||'')) && (st.enderecoParcial || /\b\d{1,5}\b/.test(entrada.replace(/\b(?:rua|r\.?|av\.?|avenida|travessa|pra[cç]a|alameda)\s+\d{1,2}\s+de\s+[a-zà-ÿ]+/i,' ')))) {
      // 27/10 — 2ª tentativa (ou já tem número): aceita como o cliente escreveu e segue.
      let e=String(entrada).replace(/\s+/g,' ').trim();
      if(!/itaverde/i.test(e)) e=`${e.replace(/[\s,;-]+$/,'')}, Itaverde/SP`;
      st.enderecoParcial=''; st.endereco=e; st.bairro=''; st.dicaCondo28=false; st.dicaTrab29=false; st.dicaLoc29=false;
      if (condo28) anexarComplemento(condo28);
      st.etapa = modo==='alter' ? 'alter_bairro' : 'bairro';
      return response(`Endereço anotado 👍\n\nQual é o bairro da entrega?`);
    }
    if (/número da residência/i.test(String(r.erro||''))) {
      st.enderecoParcial=entrada;
      return response(`Faltou o *número* 🙂 Me manda a rua com o número (ex.: Rua 7 de Setembro, 123, Centro).\n\nSe for um local (loja, shopping, empresa), escreva o nome do local e uma referência.`);
    }
    if (r.fora) { FORA29=r.fora; return response(r.erro); }
    return response(`❌ ${r.erro}\n\n${promptAtual()}`);
  }
  st.enderecoParcial='';
  st.endereco=r.endereco;
  st.bairro=r.bairro || '';
  st.dicaCondo28=false; st.dicaTrab29=false; st.dicaLoc29=false;
  if (condo28) anexarComplemento(condo28);
  if (!st.bairro) {
    st.etapa = modo==='alter' ? 'alter_bairro' : 'bairro';
    return response(`Endereço recebido.\n\nQual é o bairro da entrega?`);
  }
  if (modo==='alter' || st.retornoDepoisEndereco==='resumo') {
    st.retornoDepoisEndereco='';
    st.etapa='confirmacao';
    return response(resumo());
  }
  st.etapa='recebedor';
  return response(`Qual é o nome de quem vai receber o pedido?`);
}
function dadosPedido() {
  const ci=cartInfo();
  return {
    produto:ci.produto,
    quantidade:String(ci.quantidade),
    total:ci.total,
    totalCentavos:Number(ci.totalCentavos || 0),
    // V35.25: o carrinho técnico segue junto com o resumo.
    // Assim a gravação não precisa reconstruir SKU a partir de texto como "3x 30 ovos Vermelhos".
    itensPostgres:ci.itens.map(i => ({
      codigo:String(i.codigo ?? '').trim(),
      quantidade:Number(i.q ?? 0)
    })),
    endereco:String(st.endereco),
    bairro:String(st.bairro),
    pagamento:String(st.pagamento),
    recebedor:String(st.recebedor),
    dataEntrega:String(st.dataEntrega || ''),
    entregaRotulo:entregaRotuloAtual(),
    entregaJanela:odRotuloAbs(odInfo(st.dataEntrega))
  };
}
function validarCompleto() {
  const x=dadosPedido();
  const erros=[];
  if (!x.produto || Number(x.quantidade)<=0) erros.push('carrinho vazio');
  if (!x.endereco) erros.push('endereço ausente');
  if (!x.bairro) erros.push('bairro ausente');
  if (!x.recebedor) erros.push('recebedor ausente');
  if (!x.pagamento) erros.push('pagamento ausente');
  if (!x.dataEntrega) erros.push('data de entrega ausente');
  const troco=erroTroco(x.pagamento,cartInfo().totalCentavos);
  if(troco) erros.push(troco);
  return erros;
}
function finalizarPagamento(valor, alter=false) {
  st.pagamento=valor;
  st.etapa='confirmacao';
  st.retornoDepoisPagamento='';
  return response(resumo());
}
function parseTroco(input) {
  const n=norm(input);
  if(/^(nao|n|sem troco|nao precisa)$/.test(n)) return {ok:true,texto:'Dinheiro na entrega — sem troco'};
  const texto=String(input).trim().replace(/^(?:troco\s+)?(?:para\s+)?/i,'').replace(/\s+reais$/i,'');
  const valor=valorMonetario(texto), total=cartInfo().totalCentavos;
  if(valor===null) return {ok:false};
  if(valor<total) return {ok:false,baixo:true,total:total/100};
  return {ok:true,texto:`Dinheiro na entrega — troco para R$ ${(valor/100).toFixed(2).replace('.',',')}`};
}
function pedirTrocoAtualizado() {
  const total=cartInfo().totalCentavos;
  if(!erroTroco(st.pagamento,total)) return null;
  st.etapa='troco';
  return response(`O total atual é ${brl(total)}. Informe novamente o valor para troco ou digite *não*.`);
}

function atend26(){ return st.etapa==='menu' ? 'escolha *4️⃣ Falar com atendente*' : 'digite *atendente*'; }
function faqResposta(texto) {
  const n=norm(texto);
  // 26/10 (2)
  const n2=r26;
  { const qm=n2.match(/\bquanto (?:fica|sai|da|custa|e|esta|seria|ficaria|ficam|saem)\s+(?:as\s+|os\s+)?(\d{1,3}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\b(?!\s*ovos)/);
    if (qm && catalogo.length===1) { const q=Number(/^\d+$/.test(qm[1])?qm[1]:NUM_PALAVRA[qm[1]]); const p=catalogo[0];
      if (q>=1 && q<=999) return `*${q}x ${p.nome}* = *${brl(Math.round(Number(p.preco)*100)*q)}* (entrega grátis em Itaverde/SP). 🥚`; } }
  if (st.etapa!=='menu' && /\b(qual o preco|qual o valor|quanto custa|quanto e a bandeja|quanto ta a bandeja|preco da bandeja|valor da bandeja|qual preco|quanto que e)\b/.test(n2)) return `${catalogo.map(p=>`*${p.nome}* — ${precoTxt(p)}`).join('\n')}`;
  if ((st.carrinho||[]).length && /\b(quanto deu|quanto ficou|qual o total|quanto vai dar|quanto vai ficar|valor total|total do pedido|quanto eu pago|quanto pago)\b/.test(n2)) return `O total do pedido é *${cartInfo().total}* (entrega grátis). 💰`;
  if (/\b(como funciona|como faco pra pedir|como faco para pedir|como faco o pedido|como pedir|como compro|como comprar|como e que faz|como faz pra pedir|como faz para pedir)\b/.test(n2)) return `É bem simples 😊\n1. Escolha *2️⃣ Fazer um pedido*\n2. Diga quantas bandejas, o endereço e o dia\n3. Pague por *Pix*\n\n🚚 Entregamos ${textoDiasEntrega()} em Itaverde/SP (grátis).`;
  if (soPix() && /\b(aceita pix|aceitam pix|como pago|como pagar|como faco o pagamento|como e o pagamento|forma de pagamento|formas de pagamento|pode ser pix|so pix|pagamento e como)\b/.test(n2)) return 'Pagamento por *Pix* 💳 — o Pix vai logo depois que você confirma o pedido.';
  if (/\b(e a marta|eh a marta|falo com a marta|e voce marta|whatsapp da marta|numero da marta|contato da marta|telefone da marta|zap da marta)\b/.test(n2)) return `Aqui é o WhatsApp dos *Granja Exemplo* 🤖 (atendimento automático). Para falar com a Marta, ${atend26()}.`;
  if (/\b(entregador|motoboy|motoqueiro)\b/.test(n2) && /\b(saiu|ja saiu|vem|vai vir|passa|chega|cade|que horas|horario|demora)\b/.test(n2)) return `🚚 As entregas são ${textoDiasEntrega()}. Quando o entregador sair, você recebe uma mensagem aqui. 🛵`;
  if (/\b(20|12|15|18|24|60)\s*ovos\b/.test(n2) && !/\b30\s*ovos\b/.test(n2)) return `No momento temos: ${catalogo.map(p=>`${p.nome} — ${precoTxt(p)}`).join(', ') || 'consulte o menu'}.`;
  if (/\b(sao frescos|e fresco|sao fresquinhos|de granja|organico|organicos|caipira de verdade|de onde vem|origem dos ovos|galinha solta)\b/.test(n2)) return `Para detalhes sobre os ovos, fale com a Marta: ${atend26()}. 😊`;
  if (/\b(bandejas? e meia|e meia bandeja)\b/.test(n2)) return 'Vendemos só *bandejas inteiras* (30 ovos cada). 🥚';
  if (/\b(duzia|duzias|meia bandeja|meia duzia|avulso|avulsos|por unidade|unidade|cartela de 12|12 ovos|15 ovos)\b/.test(n2)) return `Vendemos em *bandejas*: ${catalogo.map(p=>`${p.nome} — ${precoTxt(p)}`).join(', ') || 'consulte o menu'}. 🥚`;
  if (/\b(desconto|promocao|promocoes|promo|atacado|revenda|revender|mais barato|preco especial|faz por|faria por|cupom|preco melhor|pra revender|para revender)\b/.test(n2) && !/\b(rua|avenida|av)\b/.test(n2)) return `Para preço especial ou pedido grande, fale com a Marta: ${atend26()}. 😊`;
  if (soPix() && /\b(pagar na entrega|pago na entrega|pagar quando chegar|pago quando chegar|na hora da entrega|pagar depois|pago depois|fiado|boleto|picpay|vale refeicao|vale alimentacao|ticket|parcela|parcelar|parcelado|link de pagamento)\b/.test(n2)) return 'No momento aceitamos somente *Pix*. 💳 A chave vai logo depois que você confirma o pedido.';
  if (/\b(e robo|eh robo|voce e robo|vc e robo|e um robo|e uma pessoa|e humano|e gente|e automatico|to falando com quem|estou falando com quem|quem esta falando|quem ta falando|quem e)\b/.test(n2)) return `Sou o atendimento automático dos *Granja Exemplo* 🤖. Se preferir falar com a Marta, ${atend26()}.`;
  if (/\b(nota fiscal|nf|cnpj|cupom fiscal|recibo)\b/.test(n2)) return `Para nota fiscal ou recibo, fale com a Marta: ${atend26()}.`;
  if (/\b(aberto|abertos|aberta|funcionando|atendendo|que horas abre|que horas fecha|ate que horas|horario de atendimento|horario de funcionamento|voces abrem|voces fecham)\b/.test(n2) && c.atendimento24h===false) return `🕗 Atendimento pelo WhatsApp: seg a sex ${fmtH(c.atendimentoSegSexInicio)} às ${fmtH(c.atendimentoSegSexFim)}, sáb ${fmtH(c.atendimentoSabInicio)} às ${fmtH(c.atendimentoSabFim)}.\n🚚 Entregas: ${textoDiasEntrega()}.`;
  if (/\b(entrega hoje|entregam hoje|entregar hoje|chega hoje|chegar hoje|da pra hoje|consegue hoje|consegue pra hoje|para hoje|pra hoje|hoje tem entrega|tem entrega hoje|hoje ainda)\b/.test(n2) && st.etapa!=='data_entrega' && !QTD_PEDIDO29.test(n2)) { const ops=odDatasDisponiveis(3); const h0=ops.find(o=>o.hoje); const lista=ops.map(o=>`• ${odRotulo(o)}`).join('\n'); if (!ops.length) return 'No momento não há datas de entrega disponíveis 😕'; return h0 ? `Sim! 😊 Hoje tem entrega das ${h0.inicio}h às ${h0.fim}h${(odJanelaHoje(c)||{}).corte ? ` (pedidos até ${odJanelaHoje(c).corte}h)` : ''}.\n\n📅 *Próximas datas:*\n${lista}` : `Pra hoje não dá mais 😕 (o prazo de pedido já passou)\n\n📅 *Próximas datas:*\n${lista}`; }
  if (['menu','pos_pedido','precos','info_entrega'].includes(st.etapa) && /\b(retirar|retiro|retirada|buscar ai|busco ai|pegar ai|pego ai|buscar pessoalmente|endereco de voces|onde voces ficam|onde fica a loja|onde fica|loja fisica|tem loja)\b/.test(n2)) return `Trabalhamos com *entrega grátis* em Itaverde/SP. 🚚 Para combinar uma retirada, ${atend26()}.`;
  if (/\b(tem ovo|tem ovos|tem estoque|ainda tem|tem disponivel|tem bandeja|tem hoje|acabou|esgotou|esgotado|voces tem ovo|vende ovo|vendem ovo)\b/.test(n2) && !/\b(vermelho|caipira|codorna|jumbo)\b/.test(n2)) { const tem=catalogo.some(p=>!(c.controleEstoqueAtivo===true) || estoqueMaximoPara(p.codigo)>0); return tem ? `Temos sim! 🥚 ${catalogo.map(p=>`${p.nome} — ${precoTxt(p)}`).join(', ')}.` : 'No momento estamos sem ovos disponíveis 😕 Volte a chamar em breve!'; }
  if (/validade|quanto tempo dura/.test(n)) return 'Os ovos têm validade de até 30 dias quando armazenados em local fresco e arejado ou na geladeira.';
  if (/lavar|lavados/.test(n)) return 'Os ovos não são lavados com água; a seleção a seco ajuda a preservar a cutícula protetora.';
  if (/vermelho.*branco|branco.*vermelho/.test(n)) return 'Ovos vermelhos e brancos são nutricionalmente equivalentes; a cor da casca depende da raça da galinha.';
  if (/gema/.test(n)) return 'A alimentação balanceada das galinhas favorece gemas consistentes e alaranjadas.';
  // 26/10
  if (soPix() && /\b(cartao|credito|debito|maquininha|dinheiro)\b/.test(n) && /\b(aceita|aceitam|pode|da pra|tem|passa|passam|pagar|pagamento)\b/.test(n)) return 'No momento aceitamos somente *Pix*. 💳';
  if (/\b(tremembe|pinda|pindamonhangaba|cacapava|sao jose|jacarei|guaratingueta|outra cidade)\b/.test(n) && !ehRua32(n2) && !/\bitaverde\b/.test(n) && !/\b(nome|bandejas?|viaj\w*|no sao jose)\b/.test(n)) return 'Por enquanto entregamos somente em *Itaverde/SP*. 🚚';
  if (/\b(taxa de entrega|frete|cobra entrega|cobram entrega|entrega gratis|entrega e gratis|paga entrega)\b/.test(n)) return 'A entrega é *grátis* em Itaverde/SP. 🚚';
  if (/\b(vermelho|vermelhos|caipira|codorna|jumbo|extra)\b/.test(n) && /\b(tem|vende|vendem|voces tem|teria)\b/.test(n)) return `No momento temos: ${catalogo.map(p=>p.nome).join(', ') || 'consulte o menu'}.`;
  return '';
}

// ===== 26/10 — O BOT ENTENDE MAIS JEITOS DE RESPONDER =====
const NUM_PALAVRA={zero:'0',um:'1',uma:'1',dois:'2',duas:'2',tres:'3',quatro:'4',cinco:'5',seis:'6',sete:'7',oito:'8',nove:'9',dez:'10'};
function semPontuacao(t){ return norm(t).replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim(); }
function opcaoDe(t){
  const s=String(t ?? '').trim();
  const emoji=s.match(/^([0-9])️?⃣\s*$/); if(emoji) return emoji[1];
  const n=semPontuacao(s);
  let m=n.match(/^(?:opcao|opc|op|numero|item)?\s*(\d{1,3})$/); if(m) return String(Number(m[1]));
  m=n.match(/^(?:opcao\s+)?(zero|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)$/); if(m) return NUM_PALAVRA[m[1]];
  if(/^(a\s+)?primeira(\s+opcao)?$|^(o\s+)?primeiro$/.test(n)) return '1';
  return null;
}
var SIM_COM_RESTO32=false; // 23/12
const ETAPAS_TEXTO=new Set(['endereco','bairro','recebedor','troco','alter_endereco','alter_bairro','alter_recebedor','alter_troco']);
// 26/10 (2) — gírias e abreviações do WhatsApp viram palavras normais.
const GIRIAS26={vc:'voce',vcs:'voces',voc:'voce',q:'que',oq:'o que',pq:'porque',qro:'quero',kero:'quero',qero:'quero',qria:'queria',keria:'queria',pfv:'por favor',pf:'por favor',pfvr:'por favor',porfavor:'por favor',obg:'obrigado',obgd:'obrigado',obgda:'obrigada',brigado:'obrigado',brigada:'obrigada',tb:'tambem',tbm:'tambem',hj:'hoje',amnh:'amanha',amanh:'amanha',td:'tudo',msm:'mesmo',qnt:'quanto',qnto:'quanto',qto:'quanto',qtos:'quantos',qtas:'quantas',bandeija:'bandeja',bandeijas:'bandejas',bandeija_:'bandeja',bdj:'bandeja',vlw:'valeu',blz:'beleza',naum:'nao',nn:'nao',aki:'aqui',dps:'depois',agr:'agora',fds:'fim de semana',sabdo:'sabado',sabad:'sabado',num:'numero',end:'endereco',ender:'endereco',entregao:'entregam',oii:'oi',oiii:'oi',olaa:'ola',bdia:'bom dia',btarde:'boa tarde',bnoite:'boa noite',ctz:'certeza',certin:'certinho',okk:'ok',okok:'ok',sss:'sim',simm:'sim',tendi:'entendi',to:'estou',tô:'estou'};
function giria26(t){ return String(t||'').replace(/ª/g,'a').replace(/º/g,'o').split(' ').map(w=>Object.prototype.hasOwnProperty.call(GIRIAS26,w)?GIRIAS26[w]:w).join(' ').replace(/\s+/g,' ').trim(); }
function limpar26(t){
  let s=String(t||''), antes='';
  for(let i=0;i<5 && s!==antes;i++){
    antes=s;
    const sem=s.replace(/^(oi+e*|ola+|opa|eai|e ai|ei|bom dia|boa tarde|boa noite|tudo bem|tudo bom|td bem|marta|moca|moco|amiga|amigo|querida|querido|por favor|com licenca|licenca|entao|pronto|olha|ah|ahh|hmm|hum)\s+/,'').replace(/\s+(por favor|obrigad[oa]|viu|ta bom|bjs|beijos|abracos)$/,'').trim();
    if (sem) s=sem;
  }
  return s;
}
// 23/12 — nas telas de texto, tira formatação (*, _, emoji de "✅") e quebra de linha: não dá para imitar o resumo nem o aviso da Marta.
if (ETAPAS_TEXTO.has(st.etapa)) { const lp=t=>String(t).replace(/\n+/g,', ').replace(/[*_~`<>{}$\\]/g,' ').replace(/[✅☑✔]\uFE0F?/gu,' ').replace(/\s+/g,' ').trim(); msg=lp(msg); msgOriginal=lp(msgOriginal); }
const r26raw=giria26(semPontuacao(msgOriginal));
let r26=limpar26(r26raw);
const SIM26=/^(sim|s|ss|sss|isso|isso mesmo|isso ai|pode|pode ser|pode sim|ok|okay|okey|certo|ta certo|esta certo|tudo certo|confirmo|confirmar|confirma|confirmado|claro|beleza|blz|fechado|fechou|perfeito|correto|positivo|bora|yes|uhum|aham|isso pode|sim pode|sim por favor|pode confirmar|ta otimo|otimo)$/;
const NAO26=/^(nao|n|nao obrigado|nao obrigada|nao quero|nao precisa|so isso|so|e so|e so isso|e isso|era isso|era so isso|so isso mesmo|nada|nada mais|mais nada|pode finalizar|finalizar|fechar|pode fechar|continuar|seguir|negativo|nao so isso|nao e so isso)$/;
if(!ETAPAS_TEXTO.has(st.etapa)){
  const r26q=r26.replace(/\b(umas|uns|tipo|acho que|mais ou menos|mesmo|mesma|so|apenas|somente|ai|entao|ne|vou querer|quero|queria|pode ser|me ve|me da|manda)\b/g,' ').replace(/\s+/g,' ').trim();
  const o=opcaoDe(msgOriginal) ?? (['quantidade','quantidade_livre','data_entrega','data_pre'].includes(st.etapa) && r26q ? opcaoDe(r26q) : null);
  if(o!==null) msg=o;
  else {
    const e=st.etapa;
    if((e==='confirmacao'||e==='confirmando') && SIM26.test(r26) && !msgOriginal.includes('?')) msg='1';
    else if(e==='cancelar_pergunta' && SIM26.test(r26)) msg='1';
    else if(e==='cancelar_pergunta' && NAO26.test(r26)) msg='2';
    else if(e==='adicionar_outro' && (SIM26.test(r26) || /^(mais|quero mais|adicionar|outro|outra|mais um|mais uma)$/.test(r26))) msg='1';
    else if(e==='adicionar_outro' && NAO26.test(r26)) msg='2';
    else if(e==='endereco_opcao' && (SIM26.test(r26) || /^(esse|este|esse mesmo|este mesmo|o mesmo|mesmo|mesmo endereco|usar esse|usar este|pode ser esse|pode ser o mesmo)$/.test(r26))) msg='1';
    else if(e==='endereco_opcao' && (NAO26.test(r26) || /^(outro|outro endereco|mudou|mudei|endereco novo|novo endereco|diferente)$/.test(r26))) msg='2';
    else if(e==='repetir' && (SIM26.test(r26) || /^(repetir|repete|o mesmo|igual|mesmo pedido|igual o ultimo|igual ao ultimo)$/.test(r26))) msg='1';
    else if(e==='repetir' && /^(outro|outro pedido|diferente|pedido diferente|novo|novo pedido)$/.test(r26)) msg='2';
    else if((e==='precos'||e==='info_entrega') && (SIM26.test(r26) || /^(quero|quero pedir|fazer pedido|fazer um pedido|pedir|comprar|quero comprar)$/.test(r26))) msg='1';
    else if((e==='precos'||e==='info_entrega') && (NAO26.test(r26) || /^(voltar|menu)$/.test(r26))) msg='2';
    else if(e==='confirmacao' && /^(alterar|mudar|corrigir|editar|alterar dados|mudar dados|quero alterar|quero mudar|mudar algo|alterar algo|trocar algo)$/.test(r26)) msg='2';
    // 23/12 — só confirma com um "sim" limpo. "ok sábado", "sim, 3 bandejas", "beleza, vou pensar" não confirmam: são tratados mais abaixo.
    else if((e==='confirmacao'||e==='endereco_opcao') && /^\s*(?:👍|👍🏻|👍🏼|👍🏽|👍🏾|👍🏿|👌|✅|☑️|✔️)+\s*$/u.test(msgOriginal)) msg='1';
    else if(e==='confirmacao' && !msgOriginal.includes('?')) { const sl=simLimpo32(); if (sl===true) msg='1'; else if (sl===false) SIM_COM_RESTO32=true; }
    else if((e==='confirmacao'||e==='endereco_opcao') && /^\s*(👍|👍🏻|👍🏼|👍🏽|👍🏾|👍🏿|👌|✅|☑️|✔️)+\s*$/u.test(msgOriginal)) msg='1';
    else if(e==='adicionar_outro' && /^(nao|so isso|e so|so|apenas isso|somente isso|so esse|so essa|so essas|so esses|nao obrigad[oa]|nao precisa|por enquanto nao|por enquanto so)\b/.test(r26) && !/\b(mais|outro|outra|tambem|adicionar)\b/.test(r26)) msg='2';
    else if(['produto','produto_opcao','quantidade','quantidade_livre'].includes(e) && /^(voltar|volta|anterior|voltar atras)$/.test(r26)) msg='0';
  }
}
// 23/12 — antes de ler a quantidade: número por extenso, decimal, "não quero 2", "ontem comprei 2", "3 ou 4".
var QTD_DUVIDA32=false;
function qtdPedidoTexto(r){
  QTD_DUVIDA32=false;
  const cru=norm(String(msgOriginal||''));
  if (/\d+[.,\/]\d+\s*(?:bandejas?|cartelas?)/.test(cru)) { QTD_DUVIDA32=true; return null; }
  const Nb=new RegExp(`\\b${NQ32}\\s*(?:bandejas?|cartelas?|caixas?|pentes?)\\b`);
  if (Nb.test(numExt32(cru))) {
    const partes=numExt32(cru).split(/[.;!?\n]+|,|\b(?:mas|agora|porem|so que|dessa vez|desta vez)\b|(?<!\bnao )(?=\bquero\b)|(?=\baliais\b)/).map(x=>x.trim()).filter(Boolean);
    const alheia=x=>/\b(nao (?:quero|vou querer|preciso|precisa)|pedi|comprei|comprou|compraram|compramos|recebi|veio|vieram|ganhei|tenho|sobrou|sobraram|ultima vez|ontem|semana passada|mes passado|nunca|tem|dura|duram|paguei|pagar)\b/.test(x) && !/^(?:quero|manda|me ve)\b/.test(x);
    const boas=partes.filter(x=>Nb.test(x) && !alheia(x));
    const ali=numExt32(cru).match(new RegExp(`\\b(?:alias|na verdade|quer dizer|digo|melhor|ops)\\W+(?:quero |sao |e )?${NQ32}\\b(?!\\s*(?:h|horas?|reais))`));
    if (ali) return vq32(ali[1]);
    if (!boas.length) return null;
    const todos=boas.flatMap(x=>[...x.matchAll(new RegExp(`\\b${NQ32}\\s*(?:bandejas?|cartelas?|caixas?|pentes?)\\b`,'g'))].map(y=>vq32(y[1])));
    if (new Set(todos).size>1 || todos.length>1 || new RegExp(`\\b${NQ32}\\s+ou\\s+${NQ32}\\b`).test(cru)) { QTD_DUVIDA32=true; return null; }
    return todos[0]>=1 && todos[0]<=999 ? todos[0] : null;
  }
  r=numExt32(r);
  { const s=String(r||'');
    if (/^(so|apenas|somente)\s+(uma|um|1)(\s+bandeja)?(\s+mesmo)?$|^(uma|um|1)\s+so$/.test(s)) return 1;
    { const w=s.match(/^(?:umas?|uns|tipo|uma)?\s*(\d{1,3}|um|uma|dois|duas|tres)\s+de\s+30(?:\s+ovos)?$/); if (w) { const v=Number(/^\d+$/.test(w[1])?w[1]:NUM_PALAVRA[w[1]]); if (v>=1 && v<=999) return v; } }
    const x=s.match(/^(?:quero\s+|manda\s+)?(\d{1,3})\s*x$|^x\s*(\d{1,3})$|\b(\d{1,3})\s+de\s+30\b/);
    if (x) { const v=Number(x[1]||x[2]||x[3]); if (v>=1 && v<=999) return v; } }
  let m=String(r||'').match(/\b(\d{1,3}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\s*(?:bandejas?|cartelas?|caixas?|pentes?)\b/);
  if(!m) m=String(r||'').match(/^(?:quero|queria|vou querer|manda|me manda|me ve|pode mandar|preciso de|gostaria de)\s+(\d{1,3}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)(?:\s+(?:pra|para|na|no|pro|ate|de)\s+(?:hoje|amanha|depois de amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo|semana que vem)(?:\s*feira)?)?$/); // 10/11: "quero 2 pra quinta"
  // 23/12 — "quero 2 sabado", sem o "pra". Se o número for o dia do mês dessa entrega ("quero 14 sabado"), não adivinha: pergunta a quantidade.
  if(!m) { const s32=String(r||'').match(/^(?:quero|queria|vou querer|manda|me manda|me ve|pode mandar|preciso de|gostaria de)\s+(\d{1,3}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:hoje|amanha|depois de amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo|semana que vem)(?:\s*feira)?$/);
    if (s32) { const o32=odInfo(dataPorTexto(r)); if (!o32 || Number(o32.dd)!==Number(s32[1])) m=s32; } }
  if(!m) return null;
  const n=Number(/^\d+$/.test(m[1]) ? m[1] : NUM_PALAVRA[m[1]]);
  return Number.isInteger(n) && n>=1 && n<=999 ? n : null;
}
function temReferenciaLocal(t){
  const n=semPontuacao(t);
  return n.length>=10 && /\b(shopping|mercado|supermercado|padaria|farmacia|drogaria|posto|escola|colegio|creche|igreja|hospital|clinica|ubs|condominio|predio|edificio|loja|empresa|fabrica|faculdade|universidade|unitau|rodoviaria|praca|parque|clube|academia|banco|lanchonete|restaurante|bar|oficina|em frente|ao lado|perto|proximo|esquina|atras)\b/.test(n);
}
function ehComplementoSolto(t){
  const n=semPontuacao(t);
  if(!n || n.split(' ').length>8) return false;
  return /^(ap|apto|apt|apartamento|bl|bloco|casa|cs|lote|lt|quadra|qd|sala|sl|andar|torre|n|no|numero|num)\s*\d+[a-z]?\b/.test(n)
    || /^(bloco|bl|torre)\s+[a-z0-9]{1,3}$/.test(n)
    || /^(bloco|bl|torre)\s+[a-z0-9]{1,3}\s+(ap|apto|apt|apartamento|casa|unidade|un)\s*\d+[a-z]?$/.test(n)
    || /^(fundos|frente|sobrado|terreo|condominio|cond|edificio|ed|predio)\b/.test(n)
    || /^(perto|proximo|em frente|ao lado|atras|referencia|ref|esquina|portao)\b/.test(n);
}
// 01/11 (noite) — condomínio: endereço que parece de condomínio/prédio e veio sem bloco/apto/casa.
var CONDO28=/\b(condominio|cond|residencial|edificio|ed|predio|conjunto)\b/;
var COMPL28=/\b(bloco|bl|torre)\s+[a-z0-9]{1,3}\b|\b(ap|apto|apt|apartamento|casa|cs|quadra|qd|lote|lt|sala|unidade)\s*\d/;
function condoSemCompl28(){ const n=semPontuacao(st.endereco||''); return CONDO28.test(n) && !COMPL28.test(n); }
var ANOT28; // sem valor inicial: pode ser preenchida antes desta linha (leitura da IA)
function nomeCompl28(raw){ const m=String(raw||'').replace(/\s+/g,' ').trim().match(/^([^,;\d]{2,40}?)\s*(?:[,;]|\s-\s|\s)\s*((?:bloco|bl|torre|apto?|apt|apartamento|casa|cs|quadra|qd|lote|lt|sala|unidade)\b.*)$/i); return Boolean(m && /\p{L}{2,}/u.test(m[1]) && ehComplementoSolto(m[2])); }
function anexarComplemento(t){
  const base=String(st.endereco||'').replace(/,\s*Itaverde\/SP\s*$/i,'').trim();
  st.endereco=`${base} - ${String(t).replace(/\s+/g,' ').trim()}, Itaverde/SP`;
}
// 07/11 — cidade vizinha no meio do endereço ("Rua X 200, Pinda, Bosque") ou "moro em Pinda, ...".
function cidadeNoMeio29(input){
  const ks=Object.keys(NOMES_CIDADE29).sort((a,b)=>b.length-a.length);
  const segs=String(input||'').split(/\s*(?:,|;|\s-\s|\n)\s*/).map(x=>norm(x).replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim()).filter(Boolean);
  if (/\bitaverde(?:\s*[\/-]?\s*sp)?\s*$/i.test(norm(input))) return ''; // 23/12 — disse que é em Itaverde
  if (segs.length>1 && ks.includes(segs[0]) && !['lorena','aparecida','roseira'].includes(segs[0]) && /^(rua|r|av|avenida|travessa|estrada|alameda|praca|rodovia)\b/.test(segs[1])) return NOMES_CIDADE29[segs[0]];
  { const cn=segs.join(' , ').match(new RegExp(`\\d\\s+(${ks.join('|')})\\b(?!\\s*\\d)`)); if (cn) return NOMES_CIDADE29[cn[1]]; }
  for (let i=1;i<segs.length;i++){ const sg=segs[i].replace(/^(cidade|cidade de|em|de)\s+/,'').replace(/\s+(sp|s p)$/,''); if (ks.includes(sg)) return NOMES_CIDADE29[sg]; }
  const n=norm(input).replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ');
  for (const k of ks) if (new RegExp('\\b(moro em|moro no|sou de|fica em|e em|entrega em|entregam em|aqui em)\\s+'+k+'\\b').test(n)) return NOMES_CIDADE29[k];
  return '';
}
function textoFora29(nome){ return `Poxa, por enquanto a gente entrega só em *Itaverde/SP* 😕 Já avisei a Marta que tem gente querendo em *${nome}*.\n\nSe tiver um endereço em Itaverde (trabalho, casa de parente), pode mandar aqui que eu anoto.`; }
// 07/11 — na tela do bairro/nome: pergunta, "voltar", "ok", "kkkk" não viram dado.
function guarda29(tipo){
  const t=String(msgOriginal||'').trim(); const n=r26;
  const prompt = tipo==='bairro' ? 'qual é o *bairro* da entrega?' : 'qual é o *nome* de quem vai receber o pedido?';
  if (msg==='0' || /^(voltar|volta|voltar atras|anterior|retornar)$/.test(n)) {
    if (/^alter_/.test(st.etapa)) { if (!st.bairro && st.endAnt32) { st.endereco=st.endAnt32.e; st.bairro=st.endAnt32.b; } st.etapa='confirmacao'; return response(`Sem problema 😊 Nada foi mudado.\n\n${resumo()}`); }
    st.etapa='endereco'; return response(`Sem problema 😊 Vamos voltar ao endereço.\n\n${promptAtual()}`);
  }
  if (t.includes('?') || (/^(qual|quais|quanto|quantos|aceita|aceitam|tem|da pra|que horas|como|onde|posso|vcs|voces|vc|voce)\b/.test(n) && n.split(' ').length>=3)) {
    let f=faqResposta(msgOriginal);
    if (!f && /\b(pix|chave)\b/.test(n)) f='O Pix vai logo depois que você confirmar o pedido 😊';
    if (!f && /\b(que horas|horario|quando chega|que dia|qual dia|dia da entrega)\b/.test(n)) f=`🚚 As entregas são ${textoDiasEntrega()}. Você escolhe o dia daqui a pouco 😊`;
    return response(`${f ? f+'\n\n' : 'Essa não consigo responder por aqui 😅 (se quiser, digite *atendente*).\n\n'}Pra seguir: ${prompt}`);
  }
  if (/^(k{3,}|rs{2,}|ha(ha)+|he(he)+)/.test(n) || SIM26.test(n) || NAO26.test(n) || /^(k{2,}\w*|rs+|ha(ha)+h?|he(he)+|ue+|hum+|ah+|obrigad[oa]|valeu|ok+|ta|ta bom|beleza|blz|bom dia|boa tarde|boa noite|ja falei|ja disse|nao sei)$/.test(n) || !/\p{L}{2,}/u.test(t)) {
    if (tipo==='bairro' && /^nao sei/.test(n)) return response(`Sem problema 😊 Me manda então uma *referência* perto da sua casa (ex.: perto da escola X) ou o nome do bairro que aparece na conta de luz.`);
    return response(`Não entendi 😅 Pra seguir: ${prompt}`);
  }
  if (tipo!=='bairro' && /\b(?:em|cidade|moro|fica)\b/.test(n)) { const cb=Object.keys(NOMES_CIDADE29).sort((a,b)=>b.length-a.length).find(k=>new RegExp(`\\b(?:em|e|cidade(?: e)?|cidade de) ${k}\\b`).test(n)); if (cb) { FORA29=NOMES_CIDADE29[cb]; st.endereco=''; st.bairro=''; st.etapa='endereco'; return response(textoFora29(FORA29)); } }
  if (tipo==='bairro') { const cb=cidadeNoMeio29('x, '+t) || (()=>{ const k=Object.keys(NOMES_CIDADE29).find(k=>new RegExp(`\\b(?:de|em|da)\\s+${k}$`).test(n)); return k ? NOMES_CIDADE29[k] : ''; })(); if (cb) { FORA29=cb; st.endereco=''; st.bairro=''; st.etapa='endereco'; return response(textoFora29(cb)); } }
  return null;
}
function parseEndereco26(input){
  { const f29=cidadeNoMeio29(input); if (f29) return {ok:false,fora:f29,erro:textoFora29(f29)}; }
  const r=parseEndereco(input);
  if(r.ok) return r;
  // 07/11: "Parque Três Marias" / "Praça" como BAIRRO não conta como referência (senão aceita endereço sem número)
  const semBairro29=String(input||'').split(',').filter((x,i)=>i===0 || !/^\s*(parque|pq|jardim|jd|vila|vl|residencial|conjunto|bairro|praca|praça)\b/i.test(x)).join(',');
  if(/número da residência/i.test(String(r.erro||'')) && temReferenciaLocal(semBairro29)){
    let e=String(input).replace(/\s+/g,' ').trim();
    if(!/itaverde/i.test(e)) e=`${e.replace(/[\s,;-]+$/,'')}, Itaverde/SP`;
    return {ok:true,endereco:e,bairro:''};
  }
  return r;
}
function proximoPasso(){
  if(!(st.carrinho||[]).length){ st.etapa='produto'; return response(produtos()); }
  if(!st.endereco){ st.etapa='endereco'; return response(promptAtual()); }
  if(!st.bairro){ st.etapa='bairro'; return response(`Qual é o bairro da entrega?`); }
  if(!st.recebedor){ st.etapa='recebedor'; return response(`Qual é o nome de quem vai receber o pedido?`); }
  if(!st.pagamento){ st.etapa='pagamento'; return response(pagamentoMenu()); }
  st.etapa='confirmacao'; return response(resumo());
}
function dataPorTexto(t){
  // 27/10 — horário ("11:00 h", "18h", "depois das 11") não é data.
  const t2=String(t||'').replace(/\b(?:quero|queria|vou querer|manda|me manda|preciso de|gostaria de)\s+\d{1,3}\b/gi,' ') /* 10/11: "quero 4 para quinta feira" */.replace(/\b\d{1,3}\s*(?:min|minutos?|minutinhos?|horas?|hrs?)\b/gi,' ').replace(/(?<![A-Za-zÀ-ÿ])(?:[aà]s|pelas|pelos|l[aá] pelas|depois d[ao]s?|a partir d[ao]s?|antes d[ao]s?|at[eé] [aà]s|das|perto d[ao]s)\s*\d{1,2}(?:\s*(?::|h)\s*\d{0,2})?\b/gi,' ').replace(/\b\d{1,2}\s*(?:h|hs|hrs)\b/gi,' ').replace(/\b(?:apto?|apartamento|bloco|bl|casa|n[uú]mero|n[º°o.]|sala|andar|torre|lote|quadra)\s*\.?\s*\d{1,4}\b/gi,' ') /* 07/11: horário e nº de apto não são dia */.replace(/\b(?:bom\s+dia|boa\s+tarde|boa\s+noite)\b/gi,' ').replace(/\b\d{1,3}\s*(?:bandejas?|band\.?|ovos|duzias?|dúzias?|cartelas?|unidades?|un\.?)\b/gi,' ').replace(/\b(?:rua|r\.?|av\.?|avenida|travessa|tv\.?|pra[cç]a|alameda|estrada|rodovia|viela|largo|vila|jardim|jd\.?)\s+(?:\d{1,2}|[A-Za-zÀ-ÿ]+(?:\s+e\s+[A-Za-zÀ-ÿ]+)?)\s+de\s+(?:janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|[A-Za-zÀ-ÿ]+)/gi,' ').replace(/\b(?:rua|r\.?|av\.?|avenida|travessa|tv\.?|pra[cç]a|alameda|estrada|rodovia)\s+[^,\n]{1,40}?\s+\d{1,5}\b/gi,' ').replace(/\b\d{1,2}\s*[:h]\s*\d{2}\s*(?:h|hs|hrs|horas?)?(?!\d)/gi,' ').replace(/\b\d{1,2}\s*(?:h|hs|hrs|horas)\b/gi,' ').replace(/\b(?:as|às|das|ate as|até as|depois das|antes das|a partir das|apos as|após as|perto das)\s+\d{1,2}\b/gi,' ');
  // 23/12 — nº da casa depois da vírgula, "ter/dom" que não são dia, dia negado e mês por extenso.
  const MES32={janeiro:1,fevereiro:2,marco:3,abril:4,maio:5,junho:6,julho:7,agosto:8,setembro:9,outubro:10,novembro:11,dezembro:12};
  const t3=t2.replace(/\b(?:rua|r\.?|av\.?|avenida|travessa|tv\.?|pra[cç]a|alameda|estrada|rodovia)\s+[^,\n]{2,60},\s*(?:n[º°o.]*\s*)?\d{1,5}\b(?!\s*\/)/gi,' ');
  LONGE_DATA32=false;
  { const mx=norm(t2).match(/\b(\d{1,2})\s*(?:de\s+)?(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/) || null, my=String(t2).match(/\b(\d{1,2})\s*[\/.-]\s*(\d{1,2})(?:\s*[\/.-]\s*(\d{2,4}))?\b/);
    const dd=mx?Number(mx[1]):my?Number(my[1]):0, mm=mx?MES32[mx[2]]:my?Number(my[2]):0, yy=my&&!mx&&my[3]?Number(my[3].length===2?'20'+my[3]:my[3]):0;
    if (dd>=1 && dd<=31 && mm>=1 && mm<=12) { const perto=[...new Set([...(Array.isArray(st.opcoesEntrega)?st.opcoesEntrega:[]),...odDatasDisponiveis(6).map(o=>o.data)])].sort(); const f=perto.find(x=>{ const [Y,M,D]=x.split('-').map(Number); return D===dd && M===mm && (!yy || yy===Y); });
      if (f) return f; const ag=odAgora(); const alvo=new Date(yy||ag.getFullYear()+(mm<ag.getMonth()+1?1:0),mm-1,dd); LONGE_DATA32=perto.length>0 && odYmd(alvo)>perto[perto.length-1]; return 'indisp'; } }
  let n=giria26(semPontuacao(t3)).replace(/(^|\b(?:pra|para|na|no|de|proxima|proximo)\s+)?\b(ter|dom)\b(?=\s*$|\s+(?:feira|de manha|de noite|a noite))?/g,(m,a,k,o,all)=>(all.trim()===k || (a!==undefined && a!=='' )) ? m : (new RegExp('^'+k+'\\b(?:\\s+(?:feira|de|a)\\b|$)').test(all) ? m : ' '));
  const NG32=semDiaNegado32(n); n=NG32.n; DIA_NEG32=NG32.neg.length>0;
  const negDatas=new Set(); { const nd=['domingo','segunda','terca','quarta','quinta','sexta','sabado']; const ag=odAgora(); for (const g of NG32.neg) { const k=nd.findIndex(x=>g.startsWith(x)); if (k>=0) negDatas.add('w'+k); else if (/^hoje/.test(g)) negDatas.add('d0'); else if (/^amanha/.test(g)) negDatas.add('d1'); else { const q=g.match(/^dia (\d+)/); if (q) negDatas.add('n'+Number(q[1])); } } }
  if (/\bou\b/.test(n) && [...new Set(n.match(/\b(hoje|amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo)\b/g)||[])].length>1) return null; // "quinta ou sábado": pergunta
  const ops=[...new Set([...(Array.isArray(st.opcoesEntrega)?st.opcoesEntrega:[]), ...odDatasDisponiveis(6).map(o=>o.data)])].map(odInfo).filter(Boolean).sort((a,b)=>a.data<b.data?-1:1)
    .filter(o=>{ if(!negDatas.size) return true; const [Y,M,D]=o.data.split('-').map(Number); return !(negDatas.has('w'+new Date(Y,M-1,D).getDay()) || negDatas.has('n'+D) || (o.hoje && negDatas.has('d0')) || (o.amanha && negDatas.has('d1'))); });
  if(!ops.length || !n) return null;
  if(/\b(qualquer|tanto faz|o mais rapido|mais rapido|a primeira|primeira|o quanto antes|mais cedo|o mais cedo|proxima entrega|a proxima|primeira data)\b/.test(n)) return ops[0].data;
  // 26/10 (2)
  const difDe=(o)=>{ const a=odAgora(); const h0=new Date(a.getFullYear(),a.getMonth(),a.getDate()); const [Y,M,D]=o.data.split('-').map(Number); return Math.round((new Date(Y,M-1,D)-h0)/86400000); };
  if(/\bdepois de amanha\b/.test(n)) { const f=ops.find(o=>difDe(o)===2); return f ? f.data : 'indisp'; }
  if(/\b(fim de semana|final de semana|fim da semana|final da semana)\b/.test(n)) { const f=ops.find(o=>{ const [Y,M,D]=o.data.split('-').map(Number); return [0,6].includes(new Date(Y,M-1,D).getDay()); }); return f ? f.data : 'indisp'; }
  if(/\b(semana que vem|proxima semana|outra semana)\b/.test(n)) { const a=odAgora(); const ate=7-a.getDay(); const wd32=['domingo','segunda','terca','quarta','quinta','sexta','sabado'].findIndex(x=>new RegExp('\\b'+x+'\\b').test(n)); const f=ops.find(o=>{ const [Y,M,D]=o.data.split('-').map(Number); return difDe(o)>=ate+1 && (wd32<0 || new Date(Y,M-1,D).getDay()===wd32); }); return f ? f.data : 'indisp'; }
  if(!/\b(hoje|amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo|dia)\b/.test(n) && !/\d/.test(n)) {
    if(/\b(de manha|pela manha|manha|cedo|de manhazinha)\b/.test(n)) { const f=ops.find(o=>o.inicio<12); return f ? f.data : 'indisp'; }
    if(/\b(a noite|de noite|noite|a tarde|de tarde|tarde|depois do trabalho|depois das 18)\b/.test(n)) { const f=ops.find(o=>o.inicio>=12); return f ? f.data : 'indisp'; }
  }
  if(/\bhoje\b/.test(n)) { const f=ops.find(o=>o.hoje); return f ? f.data : 'indisp'; }
  if(/\bamanha\b/.test(n)) { const f=ops.find(o=>o.amanha); return f ? f.data : 'indisp'; }
  const dm=n.match(/\b(?:dia\s*)?(\d{1,2})(?:\s+(\d{1,2}))?\b/);
  const wk32=['domingo','segunda','terca','quarta','quinta','sexta','sabado'].findIndex(x=>new RegExp('\\b'+x+'\\b').test(n));
  if(dm && !(wk32>=0 && !/\bdia\b/.test(n) && !dm[2] && !ops.some(o=>{ const [Y,M,D]=o.data.split('-').map(Number); return D===Number(dm[1]) && new Date(Y,M-1,D).getDay()===wk32; })) && Number(dm[1])>=1 && Number(dm[1])<=31 && (!dm[2] || (Number(dm[2])>=1 && Number(dm[2])<=12)) && (Number(dm[1])>3 || /\bdia\b/.test(n) || dm[2])){
    const dd=String(dm[1]).padStart(2,'0'), mm=dm[2]?String(dm[2]).padStart(2,'0'):null;
    const f=ops.find(o=>o.dd===dd && (!mm || o.mm===mm));
    if (f) return f.data;
    return (/\bdia\b/.test(n) || dm[2]) ? 'indisp' : null;
  }
  const dias=[['domingo',0],['segunda',1],['terca',2],['quarta',3],['quinta',4],['sexta',5],['sabado',6],['seg',1],['ter',2],['qua',3],['qui',4],['sex',5],['sab',6],['dom',0],['2a',1],['3a',2],['4a',3],['5a',4],['6a',5]];
  for(const [k,v] of dias){
    if(new RegExp(`\\b${k}\\b`).test(n)){
      const f=ops.find(o=>{ const [Y,M,D]=o.data.split('-').map(Number); return new Date(Y,M-1,D).getDay()===v; });
      return f ? f.data : 'indisp';
    }
  }
  return null;
}
function textoDiasEntrega(){
  return odDias(c).map(j=>`${String(j.nome).toLowerCase()} ${j.inicio}h às ${j.fim}h`).join(', ').replace(/, ([^,]*)$/,' e $1');
}
function pedidoRapido(q, F31=null){
  if (c.aceitarPedidos !== true) return iniciarPedido();
  const t=tipoUnico(); const p=t ? opcaoUnica(t) : null;
  if(!p) return iniciarPedido();
  resetPedido('quantidade'); st.tipoOvoPendente=t; st.produtoPendente=String(p.codigo);
  const add=addItem(st.produtoPendente,q);
  if(!add.ok){
    if(add.motivo==='estoque') return response(`⚠️ Temos *${add.disponivel}* bandeja(s) de *${add.nome}* disponíveis agora.\n\n${promptAtual()}`);
    return response(`Quantidade acima do limite de ${add.limite || 999} bandejas.\n\n${promptAtual()}`);
  }
  st.tipoOvoPendente=''; st.produtoPendente=''; st.etapa='adicionar_outro';
  // 26/10 (2) — se a mensagem já trouxe o dia e/ou o endereço, aproveita.
  const extras=[];
  const dtx=dataPorTexto(msgOriginal);
  if (dtx && dtx!=='indisp' && dataEntregaValida(dtx)) { st.dataEntrega=dtx; extras.push(`📅 ${odRotulo(odInfo(dtx))}`); }
  else if (dtx==='indisp') extras.push('📅 Nesse dia não tem entrega 😕 Você escolhe outro daqui a pouco.'); // 23/12
  const em=msgOriginal.match(/\b((?:rua|r\.|av\.?|avenida|travessa|tv\.?|estrada|alameda|praca|praça|rodovia|viela|largo)\s+[^\n]{4,160})/i);
  if (em && !doisEnderecos32(msgOriginal)) {
    let cand=em[1].replace(/[,.;\s]+(?:em nome d[eoa]|nome|quem (?:vai )?recebe|recebedor)\b[\s\S]*$/i,'').trim();
    for (let i=0;i<4;i++) cand=cand.replace(/[,.;\s]+(?:pra|para|no dia|dia|na|no|amanh[aã]|hoje|ter[cç]a|quinta|s[aá]bado|feira|\d{1,2}\/\d{1,2})\s*$/i,'').trim();
    const r=parseEndereco(cand);
    if (r.ok) { st.endereco=r.endereco; st.bairro=r.bairro||''; st.enderecoPre=true; extras.push(`📍 ${st.endereco}`); }
  }
  // 31/10 — a IA leu o endereço (só vale o que está escrito na mensagem).
  if (!st.endereco && F31) { const e31=enderecoDoForm31(F31); if (e31) { const r=parseEndereco26(e31); if (r.ok) { st.endereco=r.endereco; st.bairro=r.bairro||''; st.enderecoPre=true; extras.push(`📍 ${st.endereco}`); } } }
  const nm=msgOriginal.match(/\b(?:em nome d[eoa]|nome[:\s]+|quem (?:vai )?receber?(?: [ée])?(?: (?:a|o))?[:\s]+|recebedor[:\s]+)\s*([A-Za-zÀ-ÿ]{2,}(?:\s+(?:e|ou)\s+[A-Za-zÀ-ÿ]{2,}|\s+[A-ZÀ-Ý][a-zà-ÿ]+)?)/);
  if (nm && st.endereco) { st.recebedor=nm[1].replace(/\s+(?:e\s+)?(?:s[aá]bado|quinta|ter[cç]a|hoje|amanh[aã])$/i,'').trim(); extras.push(`👤 ${st.recebedor}`); }
  if (!st.recebedor && st.endereco && F31) { const n31=nomeDoForm31(F31); if (n31) { st.recebedor=n31; extras.push(`👤 ${st.recebedor}`); } }
  if (extras.length) PREFIXO31=`Anotei: *${q}x ${p.nome}* 👍\n${extras.join('\n')}`;
  return response(`Anotei: *${q}x ${p.nome}* 👍${extras.length ? `\n${extras.join('\n')}` : ''}\n\n${adicionarOutro()}`);
}

// Comandos globais seguros.
const mnorm=norm(msg);
// 10/11 — "menu" com pedido em andamento não apaga o carrinho sem perguntar.
if (st.confirmaMenu30) {
  const voltou30=st.confirmaMenu30; st.confirmaMenu30='';
  if (msg==='2' || /^(menu|inicio|início|sair|sim|pode|pode sair|quero sair|descartar)$/.test(mnorm)) { st=fresh('menu'); return response(menu()); }
  if (msg==='1' || /^(continuar|continua|seguir|nao|não|voltar|volta)$/.test(mnorm)) { st.etapa=voltou30; return response(st.etapa==='confirmacao' ? resumo() : promptAtual()); }
}
if (/^(menu|inicio|início|voltar ao menu)$/.test(mnorm)) {
  if (ETAPAS_PED29.has(st.etapa) && (st.carrinho||[]).length && !['produto','produto_opcao','quantidade'].includes(st.etapa)) {
    st.confirmaMenu30=st.etapa;
    return response(`Você tem um pedido em andamento: *${cartInfo().produto}* — ${cartInfo().total}.\n\n1️⃣ Continuar o pedido\n2️⃣ Sair e ir para o menu (o pedido é descartado)`);
  }
  st=fresh('menu');
  return response(menu());
}

const humano=/\b(falar|conversar)\s+(?:com\s+)?(?:o\s+|a\s+|um\s+|uma\s+|alguem\s+(?:da|de)\s+)?(atendente|pessoa|humano|equipe|marta|alguem|gente|voces|dona|dono|responsavel|gerente)\b|\b(?:passa|passar|transfere|chama|chamar) (?:pra|para|pro|o|a|um|uma)?\s*(?:um |uma |o |a )?(?:atendente|humano|pessoa|responsavel|dona|dono)\b|\bquero (?:gente|falar com gente)\b|\bquero\s+(?:um\s+|uma\s+|o\s+|a\s+)?(atendente|humano)\b|\bquero\s+(?:falar\s+com\s+)?uma\s+pessoa\b|atendimento humano/.test(semPontuacao(msgOriginal)) || /^(atendente|humano|pessoa|marta|ajuda|socorro|falar com alguem|falar com a marta|chamar a marta|quero falar com alguem)$/.test(r26raw);
// 26/10 (2) — reclamação / problema com pedido vai direto para a Marta.
const reclForte32=(()=>{ const n=r26, prod='(?:pedido|ovos?|bandejas?|cartelas?|entrega|encomenda|nada|produto)';
  if (/\b(passei mal|passou mal|passaram mal|passamos mal|alergi\w*|hospital|intoxic\w*|vomit\w*|diarreia)\b/.test(n)) return true;
  if (/\?/.test(msgOriginal) && /\b(se|pra nao|para nao|caso)\b/.test(n)) return false;
  if (/\b(nao quero|sem) (?:nenhum )?(?:ovo |ovos )?(quebrad|trincad|rachad)/.test(n)) return false;
  return /\b(quero reclamar|fazer (?:uma )?reclamacao|quero (?:meu )?dinheiro de volta|quero reembolso|quero devolver)\b/.test(n)
    || /\bfed(?:endo|ido|ida|em|e|or)\b/.test(n) || /\b(?:veio|vieram|chegou|chegaram|recebi|estao|estavam|tava|tavam)\b(?: \w+){0,5} (?:quebrad|podre|estragad|trincad|rachad|vencid|errad|ruim|ruins)\w*/.test(n) || /\bovos? (?:podres?|estragados?)\b/.test(n)
    || /\bveio (?:so|somente|apenas|a menos|menos|faltando)\b|\bvieram (?:so|somente|apenas|a menos|menos|faltando)\b|\bfaltou (?:\d+|uma?|duas) (?:bandejas?|cartelas?|ovos?)\b/.test(n)
    || /\b(?:pedi|comprei|encomendei|paguei|fiz o pix|fiz um pix)\b.*\b(?:e|mas|so) (?:so )?(?:veio|vieram|nao veio|nao chegou|nao recebi|nao entregaram|ninguem)\b/.test(n) || /\bninguem (?:entregou|veio|apareceu|trouxe)\b/.test(n)
    || new RegExp(`\\b(?:nao (?:chegou|chegaram|recebi|veio|vieram|entregaram))\\b(?: (?:ainda|o|a|os|as|meu|minha|meus|minhas|ate agora|aqui))* ${prod}\\b`).test(n) || /\bnao (?:chegou|recebi)\b.*\b(ovos?|bandejas?|meu pedido)\b/.test(n) || /\besperando (?:desde|ate agora|ha|faz)\b/.test(n);
})();
const elogio32=/\b(ovo|ovos) (?:bom|bons|maravilh\w*|otim\w*|delici\w*|top)\b|\bnunca mais compro (?:em|no|na|ovo no|ovos? de) (?:mercado|outro|outra|supermercado)|\bso com voces\b|\b(adorei|amei|perfeitos?|maravilhos\w*)\b/.test(r26);
const reclamacao=reclForte32 || (/\b(nao chegou|ainda nao chegou|nao veio|nao recebi|cade meu pedido|cade o pedido|cade meus ovos|(?<!(?:to|estou|tou) )atrasad[oa]|atrasou|ta demorando|esta demorando|(?<!(?:interfone|campainha|portao|elevador)(?: ta| esta| e)? )quebrad[oa]s?|trincad[oa]s?|rachad[oa]s?|veio errado|veio faltando|faltou ovo|faltou bandeja|faltou uma|faltando ovo|faltando bandeja|estragad[oa]s?|podres?|mal cheiro|cheiro ruim|reclamacao|reclamar|devolver|devolucao|reembolso|estorno|dinheiro de volta|cobrado errado|cobraram errado|cobrou errado|paguei errado|paguei a mais|paguei duas vezes|deu problema|tive um problema|teve um problema|com problema)\b/.test(r26) && !/\b(se|caso|pra nao|para nao|nao quero ovos?)\b.*\b(quebrad|atrasa)/.test(r26) && !/\b(chave|pix|codigo|mensagem|confirmacao)\b/.test(r26) && !ETAPAS_TEXTO.has(st.etapa));
// 31/10 (tarde) — cliente irritado: chama a Marta na hora (fica registrado como cliente_irritado).
if (!['endereco','alter_endereco','bairro','alter_bairro','recebedor','alter_recebedor'].includes(st.etapa) && !elogio32 && !(st.etapa==='confirmacao' && /^(sim|isso|ok|pode) (porra|caralho|cacete)$/.test(r26raw)) && /\b(absurdo|absurda|pessimo|pessima|horrivel|ridiculo|ridicula|vergonha|palhacada|porcaria|merda|porra|caralho|puta que|pqp|vsf|vtnc|cacete|desrespeito|falta de respeito|enganad[oa]|golpe|golpista|procon|denunciar|denuncia|reclame aqui|processar|nunca mais compro|nunca mais vou comprar|pior atendimento|que atendimento|um lixo|sacanagem|safad[oa]|ladrao|ladroes|roubaram)\b/.test(r26raw)) {
  IRRITADO31=true;
  return response('Poxa, sinto muito pelo transtorno 😟 Já chamei a Marta para falar com você por aqui. Ela responde assim que possível.', 'humano');
}
// 31/10 (tarde) — "cadê meu pedido?": responde com a situação real do pedido (só chama a Marta se já passou do horário).
if (PED31.ok && /\b(cade (o |meu |os |meus |as |minhas? |a )?(\d+ )?(pedido|ovos?|bandejas?|encomenda|entrega)|meu pedido (ja )?(saiu|vem|chega|vai chegar|esta vindo|ta vindo)|ja saiu|saiu (pra|para) entrega|vai demorar|ta chegando|esta chegando|que horas (chega|vem|o entregador)|status do (meu )?pedido|como (esta|ta) (o )?meu pedido|ainda vem|vai vir hoje|vem hoje|chega hoje|ta vindo|esta vindo|previsao de entrega|previsao)\b/.test(r26) && !/\b(quebrad|trincad|rachad|errad|faltou|faltando|estragad|podre)\w*/.test(r26)) {
  const p=pedAberto31();
  if (p) {
    const ds=String(p.data_entrega || ''); const hoje=odYmd(odAgora());
    const ag=odAgora(); const hNow=ag.getHours()+ag.getMinutes()/60;
    const dt=/^\d{4}-\d{2}-\d{2}$/.test(ds) ? new Date(Number(ds.slice(0,4)),Number(ds.slice(5,7))-1,Number(ds.slice(8,10))) : null;
    const j=dt ? odDias(c).find(x=>Number(x.dia)===dt.getDay()) : null;
    const pix=(!p.pago && /pix/i.test(String(p.pagamento||''))) ? '\n⏳ O Pix ainda não foi confirmado por aqui.' : '';
    const stx=String(p.status || '');
    if (/saiu|rota|caminho/i.test(stx)) { const hh=horaSP31(p.atualizado_em); return response(`🛵 Seu pedido *#${p.numero_pedido}* já saiu para entrega${hh ? ` (às ${hh})` : ''} e está a caminho! 😊${pix}`); }
    if (ds && ds>hoje) return response(`📅 Seu pedido *#${p.numero_pedido}* está marcado para *${rotuloData31(ds)}*. 😊${pix}`);
    if (ds===hoje && j && hNow < Number(j.fim)) return response(`📦 Seu pedido *#${p.numero_pedido}* está na fila para *hoje, ${fmtH(j.inicio)} às ${fmtH(j.fim)}*. Quando o entregador sair, você recebe uma mensagem aqui. 🛵${pix}`);
    return response(`Poxa, já passou do horário previsto 😟 Já chamei a Marta para verificar seu pedido *#${p.numero_pedido}*. Ela responde por aqui assim que possível.`, 'humano');
  }
  const ult=(PED31.pedidos||[])[0];
  if (ult && /entregue/i.test(String(ult.status||''))) return response(`✅ Seu último pedido *#${ult.numero_pedido}* consta como *entregue*${ult.atualizado_em ? ` (${horaSP31(ult.atualizado_em)})` : ''}. Se não chegou aí, digite *atendente* que a Marta resolve. 🙏`);
}
if (reclamacao) {
  // 23/12 — saúde: chama a Marta na hora, sem pedir foto
  if (/\b(passei mal|passou mal|passaram mal|passamos mal|alergi\w*|hospital|intoxic\w*|vomit\w*|diarreia)\b/.test(r26)) { OCORRENCIA31=true; return response('Sinto muito 😟 Já chamei a Marta para falar com você agora. Se a pessoa estiver passando mal, procure atendimento médico ou ligue *192* (SAMU).', 'humano'); }
  // 31/10 (tarde) — produto com problema vira "ocorrência" (aparece no painel) e o bot já pede a foto.
  if (/\b(quebrad|trincad|rachad|estragad|podre|vencid|fed(?:endo|ido)|veio errad|veio faltando|faltou|faltando|mal cheiro|cheiro ruim|devolv|reembolso|estorno|dinheiro de volta)\w*/.test(r26)) {
    OCORRENCIA31=true;
    const pa=pedAberto31() || (PED31.pedidos||[])[0];
    return response(`Poxa, sinto muito! 😟 Já avisei a Marta${pa ? ` sobre o pedido *#${pa.numero_pedido}*` : ''}.\n\nSe puder, manda uma *foto* aqui — ajuda ela a resolver mais rápido. Ela responde por aqui assim que possível.`, 'humano');
  }
  return response('Poxa, sinto muito! 😟 Já avisei a Marta para resolver isso com você. Ela responde por aqui assim que possível.', 'humano');
}
if (/^[\s?!.¿]+$/.test(msgOriginal) && msgOriginal.includes('?')) return response(`Estou aqui! 😊\n\n${promptAtual()}`);
if (humano || (st.etapa==='menu' && msg==='4')) {
  return response('Certo! Solicitei atendimento da equipe para continuar por aqui. O atendimento automático ficará pausado temporariamente.', 'humano');
}

// 07/11 — cliente com pedido em aberto pedindo pra MUDAR esse pedido (dia, horário, endereço, quantidade):
// não começa pedido novo (risco de duplicar). Passa pra Marta com o pedido e a mensagem.
{
  const pa29=pedAberto31();
  const ociosa29=['menu','pos_pedido','precos','info_entrega','data_pre',''].includes(st.etapa);
  const muda29=/\b(mudar|muda|mude|trocar|troca|alterar|altera|remarcar|adiantar|antecipar|adiar|mais cedo|mais tarde|outro dia|outra data|outro horario|outro endereco|aumentar|diminuir|acrescentar|adicionar|tirar|na verdade|errei|faltou o (?:numero|apto|bloco)|esqueci de (?:falar|dizer|colocar)|nao vou estar|nao estarei|o numero e|a casa e)\b/.test(r26)
    || (/^(?:e |eh )?(?:sao|era|eram)\s+/.test(r26) && /\bbandejas?\b/.test(r26))
    || /\bmais\s+(\d{1,3}|uma|duas|tres|quatro|cinco)\b.*\b(no|do|ao|pro|para o)\s+(meu\s+)?pedido\b/.test(r26)
    || /\b(vou chegar|so chego|chego)\b.*\b(na|no|de)?\s*(terca|quinta|sabado|hoje|amanha)\b/.test(r26);
  // quando cita "pedido" com mudar/alterar, segue o fluxo antigo de alteração (que já existe)
  const legado29=st.etapa!=='data_pre' && (/\balterar\b.*\bpedido\b|\bpedido\b.*\balterar\b/i.test(msg) || (/\b(mudar|trocar|corrigir|editar|alterar)\b/.test(r26) && /\b(meu pedido|do pedido|o pedido|pedido|endereco do pedido|dia do pedido|data do pedido)\b/.test(r26)));
  if (pa29 && ociosa29 && /\bnao (?:quero|vou querer) mais\b/.test(r26) && /\b(bandejas?|pedido|ovos?|\d+)\b/.test(r26)) return perguntarCancelamento(); // 23/12
  if (pa29 && ociosa29 && muda29 && !legado29 && !/\b(cancel\w*|desist\w*)\b/.test(r26)) {
    st=fresh('pos_pedido');
    EXTRAS31.push({ para:'marta', texto:`✏️ *Cliente quer mudar o pedido #${pa29.numero_pedido}*\n👤 ${String(d.pushName || 'Cliente')} (${String(d.chatId || '').split('@')[0]})\n💬 "${String(msgOriginal ?? '').trim().slice(0,160)}"` });
    return response(`Certo! 😊 Passei pra Marta o seu pedido *#${pa29.numero_pedido}* com o que você quer mudar. Ela confere e te responde por aqui.`);
  }
}
// 23/12 — "entregam em Pinda amanhã?", "conseguem entregar no centro da China?": antes de responder sobre o DIA, olha o LUGAR.
// Cidade vizinha conhecida: explica e avisa a Marta da procura. Lugar longe: só explica. Lugar que o bot não conhece: não diz "Sim".
const LONGE32='china|japao|coreia|india|russia|africa|europa|asia|portugal|espanha|franca|italia|alemanha|inglaterra|londres|paris|estados unidos|eua|usa|canada|mexico|argentina|chile|uruguai|paraguai|bolivia|peru|colombia|lua|marte|exterior|outro pais|outro estado|outros estados|outra cidade|outras cidades|todo (?:o )?brasil|brasil todo|brasil inteiro|belo horizonte|bh|curitiba|porto alegre|florianopolis|salvador|recife|fortaleza|manaus|belem|brasilia|goiania|campinas|santos|guarulhos|sorocaba|ribeirao preto|ubatuba|caraguatatuba|minas gerais|minas|bahia|parana|santa catarina|rio grande do sul|espirito santo|ceara|pernambuco|goias|mato grosso|amazonas';
const SOLUGAR32=`(?=\\s*$|\\s+(?:hoje|amanha|depois|ate|no|na|nesse|nessa|neste|nesta|de|pela|segunda|terca|quarta|quinta|sexta|sabado|domingo|dia|tambem|sp|rj|mg|k+|rs+|ha(?:ha)*h?|por|voces|voce|entrega|entregam|consegue|conseguem|da|tem)\\b)`;
function lugarFora32(){
  const n=r26;
  if (/\bitaverde\b/.test(n) || /\b(rua|r|av|avenida|travessa|tv|estrada|alameda|rodovia|praca|bairro|jardim|jd|vila|vl|parque|pq|residencial|condominio|cond|chacara|sitio)\b/.test(n)) return null;
  if (!/\b(entreg\w*|levam?|levar|mandam?|mandar|envi\w*|cheg(?:a|am|ar)|vende[mr]?|quero|queria|atende[mr]?|moro|sou d[aeo]|fico|estou|to)\b/.test(n)) return null;
  if (/\b(viaj\w*|minha casa|em casa)\b/.test(n)) return null; // 23/12 — onde a pessoa está não é onde entrega
  const cid={...NOMES_CIDADE29,'sao jose':'São José dos Campos',sp:'São Paulo'}, nomesDeGente=['lorena','aparecida','roseira'];
  for (const k of Object.keys(cid).sort((a,b)=>b.length-a.length)) {
    const prep=k==='sao jose' ? '(?:em|sou de)' : nomesDeGente.includes(k) ? '(?:em|ate|sou de)' : '(?:em|no|na|ate|sou d[aeo]|pra|para|pro)';
    if (new RegExp(`\\b${prep}\\s+(?:o |a )?${k}\\b${SOLUGAR32}`).test(n)) return {cidade:cid[k]};
  }
  if (/\b(?:pra|para)\s+(?:o |a )?(?:salvador|santos|belem)\b/.test(n) || /\bn[oa] (?:santa catarina|belem|santos|salvador|goias|recife|parana)\b/.test(n)) return null; // pode ser nome de quem recebe
  return new RegExp(`\\b(?:em|no|na|nos|nas|ate|d[aeo]s?|pra|para|pro)\\s+(?:o |a |os |as )?(?:${LONGE32})\\b${SOLUGAR32}`).test(n) ? {cidade:''} : null;
}
function lugarDesconhecido32(){
  return /\b(?:em|no|na|ate|pro|pra|para)\s+(?!(?:a|o|as|os|casa|minha|meu|mesm[oa]|fim|final|dia|manha|tarde|noite|hora|horario|feriado|natal|ano|portao|portaria|porta|hoje|amanha|depois|semana|proxim[oa]|trabalho|mim|ele|ela|quant\w*|que|segunda|terca|quarta|quinta|sexta|sabado|domingo|itaverde|entreg\w*|cheg\w*|pedir|receber|ser|\d+)\b)[a-z]{3,}/.test(r26);
}
if (c.aceitarPedidos===true && (!ETAPAS_TEXTO.has(st.etapa) || st.etapa==='endereco')) {
  const l32=lugarFora32();
  if (l32) {
    if (l32.cidade) FORA29=l32.cidade;
    const topo=l32.cidade
      ? `Poxa, por enquanto a gente entrega somente em *Itaverde/SP* 😕 Já avisei a Marta que tem gente querendo em *${l32.cidade}*.`
      : 'Até lá a gente ainda não chega 😅 Por enquanto a entrega é somente em *Itaverde/SP*.';
    return response(`${topo}\n\nSe tiver um endereço em Itaverde (trabalho, casa de parente), dá pra entregar lá 😊\n\n${st.etapa==='confirmacao' ? resumo() : promptAtual()}`);
  }
}
// 26/10 (3) — "entrega hoje?", "entregam sábado?" fora do pedido: responde e mostra as datas com número.
{
  const ociosa0=['menu','pos_pedido','precos','info_entrega','data_pre'].includes(st.etapa);
  const pareceOrdem30=/\b\d{1,3}\s*(?:bandejas?|band|ovos|duzias?|cartelas?)\b|\b(?:uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:bandejas?|duzias?|cartelas?)\b/.test(r26) || /\b(?:rua|r|av|avenida|travessa|tv|alameda|estrada|rodovia)\s+[a-z0-9 ]{2,40}?\s+\d{1,5}\b/.test(r26);
  const perguntaDia=/\b(entrega|entregam|entregar|entregaria|entregariam|chega|chegaria|chegar|tem entrega|da pra|consegue|conseguem|pode ser|vai ter entrega|tera entrega)\b/.test(r26) && !/^\d+$/.test(msg) && !pareceOrdem30;
  if (ociosa0 && perguntaDia && c.aceitarPedidos===true) {
    const ops=odDatasDisponiveis(Number(c.opcoesDataEntrega)||3);
    const hojeQ=/\bhoje\b/.test(r26);
    const dtx=hojeQ ? (ops.find(o=>o.hoje)?.data || 'indisp') : dataPorTexto(msgOriginal);
    if (dtx) {
      let topo='';
      if (dtx==='indisp') topo = hojeQ ? 'Hoje não tem mais entrega 😕' : 'Nesse dia não tem entrega 😕';
      else { const o=odInfo(dtx); const j=odDias(c).find(x=>Number(x.dia)===new Date(Number(dtx.slice(0,4)),Number(dtx.slice(5,7))-1,Number(dtx.slice(8,10))).getDay())||{}; topo=`${lugarDesconhecido32() ? 'Em *Itaverde/SP*, tem' : 'Sim! 😊 Tem'} entrega *${odRotulo(o)}*${o.hoje && Number(j.corte)>0 ? ` (pedidos até ${j.corte}h)` : ''}.`; }
      st=fresh('data_pre');
      return response(`${topo}\n\n${promptDataPre()}`);
    }
  }
  // no meio do pedido: responde sobre o dia e continua de onde estava
  if (!ociosa0 && perguntaDia && !ETAPAS_TEXTO.has(st.etapa) && !['data_entrega','confirmacao','confirmando'].includes(st.etapa) && /\?|\b(tem|da pra|consegue|entregam|entrega)\b/.test(msgOriginal.toLowerCase())) {
    const hojeQ=/\bhoje\b/.test(r26);
    const ops=odDatasDisponiveis(Number(c.opcoesDataEntrega)||3);
    const dtx=hojeQ ? (ops.find(o=>o.hoje)?.data || 'indisp') : dataPorTexto(msgOriginal);
    if (dtx) {
      const txt = dtx==='indisp' ? `${hojeQ ? 'Hoje não tem mais entrega' : 'Nesse dia não tem entrega'} 😕 Entregamos ${textoDiasEntrega()}.` : `${lugarDesconhecido32() ? 'Em *Itaverde/SP*, tem' : 'Sim! 😊 Tem'} entrega *${odRotulo(odInfo(dtx))}*. Você escolhe o dia logo antes do resumo do pedido.`;
      return response(`${txt}\n\n${promptAtual()}`);
    }
  }
}
// V35.28 — FAQ não intercepta etapas de texto livre (endereço, nome, troco...).
const etapasTextoLivre=new Set(['endereco','bairro','recebedor','troco','alter_endereco','alter_bairro','alter_recebedor','alter_troco','quantidade_livre']);
const faq=etapasTextoLivre.has(st.etapa) ? '' : faqResposta(msg);
if (faq) {
  return response(`${faq}\n\n${promptAtual()}`);
}

// Pedido em alteração confirmada: mantém o fluxo legado isolado.
if (st.etapa==='legado_alteracao') {
  // V35.28 — saudação tira o cliente do modo alteração e volta ao menu.
  if (/^(oi|ola|oie|bom dia|boa tarde|boa noite)$/.test(mnorm)) {
    st=fresh('menu');
    return response(menu());
  }
  return response('', 'legado_alteracao_continuar');
}

// 02/11 — pedido completo na tela de data: sai da tela e segue como pedido normal.
if (st.etapa==='data_pre' && (/\b\d{1,3}\s*(?:bandejas?|band|ovos|duzias?|cartelas?)\b|\b(?:uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:bandejas?|duzias?|cartelas?)\b/.test(r26) || /\b(?:rua|r|av|avenida|travessa|tv|alameda|estrada|rodovia)\s+[a-z0-9 ]{2,40}?\s+\d{1,5}\b/.test(r26))) st=fresh('menu');
if (st.etapa==='data_pre') {
  if (msg==='0' || /^(voltar|volta|menu|cancelar|cancela|desistir|desisti|deixa|deixa pra la|nao|nao quero|agora nao|depois|outro dia|sair)$/.test(r26)) { st=fresh('menu'); return response(menu()); }
  const ops=Array.isArray(st.opcoesEntrega) ? st.opcoesEntrega : [];
  const n=Number(msg);
  let ds='';
  if (Number.isInteger(n) && n>=1 && n<=ops.length) ds=ops[n-1];
  else { const t=dataPorTexto(msgOriginal); if (t && t!=='indisp') ds=t; else if (t==='indisp') return response(`Esse dia não tem entrega 😕\n\n${promptDataPre()}`); }
  if (ds && dataEntregaValida(ds)) {
    st.dataPreEscolhida=ds;
    const r=iniciarPedido();
    try { const j=r[0].json; if (j.acao==='responder' && !/pausados/.test(j.mensagem)) j.mensagem=`📅 Entrega: *${odRotulo(odInfo(ds))}*\n\n${j.mensagem}`; } catch {}
    return r;
  }
  if (!/\b(cancel\w*|alterar|mudar)\b/.test(r26)) return response(`Qual dia fica melhor para você? 😊\n\n${promptDataPre()}`);
}

// ===== V35.28 — CANCELAMENTO COM CONFIRMAÇÃO =====
function extrairRefPedido(t){
  const s=String(t ?? '');
  const id=s.match(/\b(OD-[A-Z0-9-]+)\b/i);
  if (id) return id[1].toUpperCase();
  const n=s.match(/#\s*(\d+)\b/) || s.match(/\bpedido\s*(?:n[º°o.]?\s*)?#?\s*(\d+)\b/i) || s.match(/^\s*(\d+)\s*$/);
  return n ? String(n[1]) : '';
}
// "não quero cancelar", "não vou desistir" etc. nunca disparam cancelamento.
const negouCancelamento=/\bn[aã]o\b[^.,;!?\n]*\b(cancel|desist)/i.test(msg) || /\bcancela(r)? nao\b/.test(r26);
function perguntarCancelamento(){
  st.cancelarRef=extrairRefPedido(msg) || (pedidoCitado32() ? String(pedidoCitado32().numero_pedido) : '');
  st.etapa='cancelar_pergunta';
  const alvo=st.cancelarRef ? ` *#${st.cancelarRef}*` : '';
  return response(`Você quer mesmo cancelar o pedido${alvo}?\n\n1️⃣ Sim, cancelar\n2️⃣ Não, manter o pedido`);
}
if (st.etapa==='cancelar_pergunta') {
  if (msg==='1') {
    st.etapa='cancelar_confirmado';
    return response('', 'cancelar_backend');
  }
  // 23/12 — "cancela", "não quero mais", "com certeza" cancelam; só um "não" claro mantém; o resto pergunta de novo.
  if (!negouCancelamento && msg!=='2' && !NAO26.test(r26)) {
    const pc=pedidoCitado32(); if (pc) st.cancelarRef=String(pc.numero_pedido);
    if (/\b(cancel\w*|desist\w*|nao quero mais|nao vou querer|com certeza|absoluta|infelizmente|quero sim|sim)\b/.test(r26) && !/\b(manter|mantem|deixa)\b/.test(r26)) { st.etapa='cancelar_confirmado'; return response('', 'cancelar_backend'); }
    if (!/\b(manter|mantem|deixa|nao|continua|quero sim o pedido)\b/.test(r26)) return response(`Só pra eu não errar 😊 Cancelo o pedido${st.cancelarRef ? ` *#${st.cancelarRef}*` : ''}?\n\n1️⃣ Sim, cancelar\n2️⃣ Não, manter o pedido`);
  }
  st=fresh('menu');
  return response(`Tudo certo, nada foi cancelado.\n\n${menu()}`);
}
// Depois de "pedido não encontrado"/"mais de um pedido": só segue se vier um número de pedido.
if (st.etapa==='cancelar_confirmado') {
  const ref=extrairRefPedido(msg) || (pedidoCitado32() ? String(pedidoCitado32().numero_pedido) : '');
  if (!ref && !/^(sair|voltar|menu)$/.test(mnorm) && !NAO26.test(r26) && !negouCancelamento && !st.cancelRep32) { st.cancelRep32=true; return response(`Por enquanto nada foi cancelado 😊 Qual é o *número* do pedido que você quer cancelar?`); }
  if (/^(sair|voltar|menu)$/.test(mnorm) || !ref) {
    st=fresh('menu');
    return response(menu());
  }
  st.cancelarRef=ref;
  return response('', 'cancelar_backend');
}

// Se há pedido em andamento, "cancelar/desistir" cancela SOMENTE o rascunho.
const etapasPedido=new Set([
  'repetir','repetir_indisponivel','produto','produto_opcao','quantidade','quantidade_livre','adicionar_outro',
  'endereco_opcao','endereco','bairro','recebedor','pagamento','troco','data_entrega','confirmacao','confirmando',
  'alterar_pre','alter_endereco','alter_bairro','alter_recebedor','alter_pagamento','alter_troco'
]);
// 07/11 — correção no meio do pedido: "esquece, quero 3", "na verdade quero 3", "muda pra 3 bandejas", "quero 2, não, 3",
// "deixa pra lá o sábado, quero quinta". Muda só o que foi pedido e segue de onde parou (não cancela, não vira endereço/nome).
{
  const e32=st.etapa, foraQtd=!['produto','produto_opcao','quantidade','quantidade_livre','confirmando','repetir','repetir_indisponivel'].includes(e32);
  if (etapasPedido.has(e32) && foraQtd && (st.carrinho||[]).length) {
    { const rd=respostaDuvida32(); if (rd) return rd; }
    const cancelando=/\b(cancel\w*|desist\w*)\b/.test(r26) || /^(nao quero mais|deixa pra la|esquece)( isso| nada)?$/.test(r26);
    if (!cancelando && !ETAPAS_TEXTO.has(e32) && !/^\d{1,2}$/.test(msg)) {
      // na tela do dia, "muda pra opção 3" / "pensando bem a 3" é a 3ª data
      const op32=e32==='data_entrega' ? r26.match(/\b(?:opcao|a|numero)\s+([1-5])$/) : null;
      if (op32) msg=op32[1];
      else if (!msgOriginal.includes('?') && !/^(?:1 si+m|si+m 1)$/.test(r26) && !ADIAR32(r26) && !(SIM_COM_RESTO32 && /\b(se|reais|real|graca)\b/.test(r26))) {
        const mq=mudancaQtd32(SIM_COM_RESTO32);
        const pedeDia=e32==='confirmacao' || /\b(muda|mudar|troca|trocar|melhor|na verdade|quero|prefiro|pode ser|esquece|errei)\b/.test(r26);
        const dt=pedeDia ? dataPorTexto(e32==='data_entrega' ? msgOriginal.split(/(?<!n[ãa]o )\b(?:quero|prefiro|pode ser|melhor|vou querer)\b/i).pop() : msgOriginal) : null;
        const trocaDia=dt && dt!=='indisp' && dt!==st.dataEntrega && dataEntregaValida(dt);
        const nota32=/\b(nome|endereco)\b/.test(r26) ? 'Para trocar o nome ou o endereço, escolha *Alterar dados*. ' : '';
        if (mq && mq.novo) { if (trocaDia) { st.dataEntrega=dt; if (e32==='data_entrega') st.etapa='confirmacao'; } return aplicarQtd32(mq.novo, nota32); }
        if (mq && mq.casaCerta) return casaCerta32(mq.casaCerta);
        if (mq && mq.casa) return perguntaCasa32(mq.casa);
        if (mq && mq.duvida) return perguntaQtd32();
        if (trocaDia && !horarioSo32()) { st.dataEntrega=dt; st.etapa='confirmacao'; return response(`Trocado! 👍\n\n${recadoNaData29()}${resumo()}`); }
        if (e32==='confirmacao' && dt==='indisp') return response(`${LONGE_DATA32 ? 'Ainda não consigo marcar para tão longe 😊' : 'Nesse dia não tem entrega 😕'} Entregamos ${textoDiasEntrega()}. O pedido continua para *${odRotulo(odInfo(st.dataEntrega))}*.\n\n${resumo()}`);
        if (e32==='confirmacao' && !dt && DIA_NEG32 && st.dataEntrega) { st.dataEntrega=''; st.etapa='data_entrega'; return response(`Sem problema 😊 Qual dessas datas fica melhor?\n\n${promptDataEntrega()}`); }
        if (e32==='confirmacao') { const te=trocaEndereco32(); if (te) return te; }
      }
    }
  }
}
// cancelar no meio só quando não veio junto uma correção ("esquece, quero 3" já foi tratado acima)
if (etapasPedido.has(st.etapa) && !negouCancelamento && !/cancelar altera/.test(r26) && /\b(cancela|cancelar|cancele|cancelem|cancelamento|desistir|desisto|desisti)\b/.test(r26) && !/\bcancela nao\b/.test(r26)) {
  st=fresh('menu');
  return response(`Pedido em andamento cancelado. Nenhum novo pedido foi registrado.\n\n${menu()}`);
}
if (etapasPedido.has(st.etapa) && !negouCancelamento && !ETAPAS_TEXTO.has(st.etapa) && !SIM_COM_RESTO32 && !(/\b(quero|prefiro|pode ser)\b/.test(r26) && /\d|\b(uma|duas|dois|tres|quatro|cinco|hoje|amanha|terca|quinta|sabado)\b/.test(r26)) && (/\b(cancelar|desistir)\b/i.test(msg) || /\b(deixa pra la|deixa quieto|nao vou querer mais|nao quero mais|desisti|desisto|esquece|esquece isso|pode cancelar|nao precisa mais|mudei de ideia)\b/.test(r26))) {
  st=fresh('menu');
  return response(`Pedido em andamento cancelado. Nenhum novo pedido foi registrado.\n\n${menu()}`);
}

// Fora de um novo pedido, cancelamento/alteração de pedido confirmado.
// V35.28.1 — basta a intenção ("quero cancelar", "cancela", "desisti"); o bot sempre pergunta antes.
const querCancelar=/\b(cancel(ar|a|o|e|em|amento)|desist(ir|o|i))\b/.test(mnorm);
if (!etapasPedido.has(st.etapa) && !negouCancelamento && querCancelar) {
  return perguntarCancelamento();
}
if (!etapasPedido.has(st.etapa) && st.etapa!=='data_pre' && (/\balterar\b.*\bpedido\b|\bpedido\b.*\balterar\b/i.test(msg) || (/\b(mudar|trocar|corrigir|editar|alterar)\b/.test(r26) && /\b(meu pedido|do pedido|o pedido|pedido|endereco do pedido|dia do pedido|data do pedido)\b/.test(r26)))) {
  st.etapa='legado_alteracao';
  return response('', 'legado_alteracao_inicio');
}

// ===== 26/10 — intenções em texto livre (antes das etapas) =====
const ehSaudacao=/^(oi+|oie+|ola+|opa|eai|e ai|ei|hey|hello|bom dia|boa tarde|boa noite|boa|salve|oi bom dia|oi boa tarde|oi boa noite|ola bom dia|ola boa tarde|ola boa noite|bom dia tudo bem|boa tarde tudo bem|boa noite tudo bem|oi tudo bem|ola tudo bem|oi tudo bom|ola tudo bom|tudo bem|td bem|tudo bom|oi marta|ola marta|bom dia marta|boa tarde marta|boa noite marta|oi tudo certo|ola tudo certo|oi boa|ola boa|eai tudo bem|e ai tudo bem|bom dia tudo bom|boa tarde tudo bom|alo|alou|ola bom|oi ola)$/.test(r26raw);
const ehObrigado=/^(obrigad[oa]|obg|obgd|brigad[oa]|valeu|vlw|muito obrigad[oa]|obrigad[oa] mesmo|obrigad[oa] marta|grat[oa]|agradeco|show|top|perfeito|otimo|massa|beleza|blz|ok|okay|ok obrigad[oa]|ta bom|ta|certo|entendi|combinado|joia|tmj|obrigado viu|obrigada viu|valeu viu|ok valeu|beleza obrigado|beleza obrigada|ok entendi|ta bom obrigado|ta bom obrigada|certinho|ta certinho|show de bola|sem problema|sem problemas|de nada|tranquilo|tranquila|suave|obrigado por tudo|obrigada por tudo|deus abencoe|amem|bom dia obrigado|boa noite obrigado)$/.test(r26raw) || (!r26raw && /\p{Extended_Pictographic}/u.test(msgOriginal) && (/[🙏👍👌❤💛💚💙🤝✅☑✔🥰😘]/u.test(msgOriginal) || !!stAntes26.ultimaMsg31)); // 07/11: emoji de saudação no começo mostra o menu
const querChave=/\b(chave|pix)\b/.test(r26) && /\b(qual|manda|mandar|envia|enviar|passa|passar|me da|cade|onde|reenvia|reenviar|de novo|novamente|nao recebi|nao chegou|nao veio|nao apareceu|perdi|apaguei)\b/.test(r26);
const naoPagou32=/\b(ainda nao|nao)\s+(?:paguei|fiz|mandei|consegui|transferi)\b|\b(?:depois|ja|vou|amanha)\s+(?:eu\s+)?(?:te\s+)?(?:mando|mandar|envio|enviar|pago|pagar|faco|fazer)\b/.test(r26);
const jaPagou=!naoPagou32 && !/^(?:meu pedido |o pix |ja )?(?:ta|esta) pago$/.test(r26.replace(/^e /,'')+(msgOriginal.includes('?')?'':'!')) && /\b(ja paguei|paguei|acabei de pagar|acabei de fazer o pix|fiz o pix|fiz pix|mandei o pix|ja mandei o (?:pix|comprovante)|ja mandei$|transferi|comprovante|ja fiz|pix feito|pix enviado|pagamento feito|ta pago|esta pago|ja ta pago|ja esta pago)\b/.test(r26) && !/\b(como|onde|qual)\b/.test(r26);
const querSaberChegada=/\b(quando chega|que horas chega|vai chegar|quando vem|previsao|que dia chega|quando entrega|que horas entrega|a que horas)\b/.test(r26);
const ociosa=['menu','pos_pedido','precos','info_entrega'].includes(st.etapa);
// ===== 31/10 — localização (link do Google Maps): vai junto do endereço para o entregador =====
{ const mm=String(msgOriginal).match(/https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.)?google\.(?:com?\.[a-z]{2}|[a-z]{2,3})\/maps|maps\.google\.(?:com?\.[a-z]{2}|[a-z]{2,3})(?=[\/?]|$))\S*/i);
  if (mm) {
    const link=mm[0].replace(/[),.;!?]+$/,'').replace(/,/g,'%2C').slice(0,300);
    const resto=String(msgOriginal).replace(mm[0],' ').replace(/\s+/g,' ').trim();
    if (etapasPedido.has(st.etapa)) {
      st.mapaLink=link;
      if (['endereco','alter_endereco'].includes(st.etapa)) {
        if (resto.length>=8) { msg=resto; msgOriginal=resto; d.message=resto; }
        else return response(`Recebi a localização 📍 Vou mandar para o entregador.\n\nAgora me escreve a *rua e o número* (ou o nome do local com uma referência), para ficar certinho.`);
      } else {
        if (st.endereco) aplicarMapa31();
        return response(`Recebi a localização 📍 Vou mandar para o entregador junto com o endereço.\n\n${st.etapa==='confirmacao' ? resumo() : promptAtual()}`);
      }
    } else if (st.etapa==='pos_pedido') {
      const up=h?.ultimoPedido || {};
      EXTRAS31.push({ para:'marta', texto:`📍 *Localização mandada por cliente*\n👤 ${String(d.pushName || up.nome || 'Cliente')} (${String(d.chatId || '').split('@')[0]})\n${link}${up.endereco ? `\n🏠 ${up.endereco}` : ''}` });
      return response(`Recebi a localização 📍 Já passei para a Marta mandar ao entregador. 😊`);
    } else if (st.etapa==='menu') return response(`Recebi a localização 📍 Quando fizer o pedido, é só mandar de novo na hora do endereço. 😊\n\n${menu()}`);
  }
}
// 23/12 — telas de endereço, bairro e nome: o que não é o dado pedido não vira dado.
if (['endereco','alter_endereco','bairro','alter_bairro','recebedor','alter_recebedor'].includes(st.etapa) && !(IA26_FEITA && IA26_USOU)) {
  if (st.enderecoParcial && /endereco/.test(st.etapa)) {
    const pn=r26.match(/^(?:(?:e|eh) )?(?:(?:o |a )?(?:numero|num|n|casa)(?: da casa)?(?: e| eh| é)? )(\d+[a-z]?)$/);
    if (pn) { msg=pn[1]; msgOriginal=pn[1]; }
    else if (/^(s ?\/? ?n|sn|sem numero|nao tem numero|nao tem|nao tem n)$/.test(r26)) { msg=msgOriginal=`${st.enderecoParcial}, s/n`; st.enderecoParcial=''; }
  }
  if (['bairro','recebedor'].includes(st.etapa)) {
    const mr=msgOriginal.match(/^([\p{L}][\p{L}' .]{1,38}?)\s*[,;-]?\s+((?:(?:mas |mais |só |so |s[oó] entrega )?(?:depois|antes|a partir|ap[oó]s|at[eé]) (?:d?[aà]s?|de) ?\d.*|s[oó] chego.*))$/iu);
    if (mr && !RECADO31.test(norm(mr[1])) && !/^(so|pode|entrega|entregar|e|chego|estou)$/.test(norm(mr[1]).split(' ').pop())) { st.obsEntrega=st.obsEntrega ? `${st.obsEntrega}; ${mr[2]}`.slice(0,200) : mr[2].slice(0,120); ANOT28=mr[2]; msg=msgOriginal=mr[1].trim(); d.message=msg; r26=limpar26(giria26(semPontuacao(msgOriginal))); }
  }
  if (st.etapa==='endereco' && (st.carrinho||[]).length===1) {
    const me=msgOriginal.match(/^(.{3,60}?)[,;\s]+((?:rua|r\.|av\.?|avenida|travessa|estrada|alameda|pra[cç]a|rodovia)\s.+)$/i);
    const mq=me && /\b(quero|na verdade|bandejas?|sao|muda|coloca|melhor)\b/.test(norm(me[1])) ? norm(me[1]).match(new RegExp(`\\b${NQ32}\\b(?!.*\\b${NQ32}\\b)`)) : null;
    if (mq) { const n=vq32(mq[1]), max=estoqueMaximoPara(st.carrinho[0].codigo); if (n>=1 && n<=Math.min(999,Number(max)||999)) { st.carrinho[0].q=n; ANOT28=`${n} bandeja${n>1?'s':''}`; } msg=msgOriginal=me[2].trim(); d.message=msg; r26=limpar26(giria26(semPontuacao(msgOriginal))); }
  }
  if (!/^\d{1,5}[a-z]?$/i.test(msgOriginal) && !/, s\/n$/.test(msgOriginal)) {
    const recado32=RECADO31.test(r26) && !/\b(pix|paguei|reais|esperando)\b/.test(r26) && !/\b(te mando|ja mando)\b/.test(r26);
    if (!recado32) { const oc=outraCoisa32(); if (oc) return oc; }
  }
}
// ===== 31/10 — recado de entrega (vale também nas telas de nome e bairro) =====
  // Recado de entrega ("depois das 10h facilita", "pode deixar no portão"): anota para o entregador / avisa a Marta.
  { const obsRe=RECADO31;
    const etapaObs=st.etapa==='pos_pedido' || (['menu','info_entrega','precos'].includes(st.etapa) && Boolean(pedAberto31())) || (etapasPedido.has(st.etapa) && !['confirmando','repetir','repetir_indisponivel','endereco_opcao','endereco','alter_endereco','troco','alter_troco'].includes(st.etapa));
    if (etapaObs && obsRe.test(r26) && !querSaberChegada && msgOriginal.length<=200 && !dataPorTexto(msgOriginal) && !/^\d+$/.test(msg)) {
      const obs=msgOriginal.replace(/[\n\r]+/g,' ').replace(/[,;]+/g,' ').replace(/\s+/g,' ').trim().slice(0,120);
      if (!etapasPedido.has(st.etapa)) {
        const up=h?.ultimoPedido || {}; const pa=pedAberto31();
        EXTRAS31.push({ para:'marta', texto:`📝 *Recado de cliente sobre a entrega*${pa ? ` — pedido *#${pa.numero_pedido}*` : ''}\n👤 ${String(d.pushName || up.nome || 'Cliente')} (${String(d.chatId || '').split('@')[0]})\n💬 «${obs}»${up.endereco ? `\n📍 ${up.endereco}` : ''}` });
        return response(`Anotado! 📝 Já passei o recado para a Marta: _${obs}_ 😊`);
      }
      if (st.etapa==='recebedor') {
        const mN=msgOriginal.replace(/\s+/g,' ').trim().match(/^([\p{L}' ]{2,40}?)\s*(?:[,;]|\s-\s)\s*(.+)$/u);
        if (mN && mN[1].trim().split(' ').length<=4 && !/\b(deixa|deixar|deixe|pode|portaria|porteiro|portao|depois|antes|manha|tarde|noite|entrega|entregar|vizinh\w*|so|ate|apos)\b/.test(norm(mN[1]))) {
          st.obsEntrega=mN[2].replace(/[,;]+/g,' ').trim().slice(0,120); if (st.endereco) aplicarObs31();
          st.recebedor=mN[1].trim();
          const nota=`Anotado! 📝 Vou avisar o entregador: _${st.obsEntrega}_\n\n`;
          if (st.retornoDepoisRecebedor==='resumo') { st.retornoDepoisRecebedor=''; st.etapa='confirmacao'; return response(nota+resumo()); }
          st.etapa='pagamento'; return response(nota+pagamentoMenu());
        }
      }
      st.obsEntrega = st.obsEntrega && !norm(st.obsEntrega).includes(norm(obs)) ? `${st.obsEntrega}; ${obs}`.slice(0,200) : obs; // 07/11: o 2º recado não apaga o 1º
      if (st.endereco) aplicarObs31();
      return response(`Anotado! 📝 Vou avisar o entregador: _${obs}_\n\n${janela29(msgOriginal)}${st.etapa==='confirmacao' ? resumo() : promptAtual()}`);
    }
  }
if (!ETAPAS_TEXTO.has(st.etapa)) {
  // ===== 31/10 — mais entendimento =====
  // Link, figurinha/emoji solto ou risada: não responde "não entendi".
  { const soLink=/^\s*(https?:\/\/|www\.)\S+\s*$/i.test(msgOriginal);
    const soEmoji=!/[\p{L}\p{N}]/u.test(msgOriginal) && /\p{Extended_Pictographic}/u.test(msgOriginal);
    const risada=/^(k{2,}\w*|(?:ha){2,}h?|(?:he){2,}|(?:hu){2,}|rs+|aha+ha+|hehe+)$/.test(r26raw);
    if (soLink) {
      if (st.etapa==='menu') return response(`Recebi o link 😊, mas por aqui não consigo abrir links.\n\n${menu()}`);
      if (st.etapa==='pos_pedido') return response(`Recebi o link 😊, mas por aqui não consigo abrir links. Se precisar de algo sobre seu pedido, é só escrever.`);
      return response(`Recebi o link 😊, mas por aqui não consigo abrir links.\n\n${promptAtual()}`);
    }
    if ((soEmoji || risada) && !/^\d+$/.test(msg) && !ociosa) return response(`😊\n\n${promptAtual()}`);
  }
  // Cliente perdido ("não entendi", "como assim"): explica de novo, sem "não entendi" do robô.
  if (/^(nao entendi|nao entendi nada|como assim|hein|hem|ue|o que|oq|que|nao sei o que (?:responder|fazer|digitar|escrever)|o que (?:eu )?(?:respondo|faco|digito|escrevo)|nao to entendendo|nao estou entendendo|nao entendo|to perdid[oa]|estou perdid[oa])$/.test(r26)) {
    CONFUSO31=true;
    if (st.etapa==='menu') return response(`Sem problema! 😊 Responda só com o *número* da opção. Por exemplo: *2* para fazer um pedido.\n\n${menu()}`);
    return response(`Sem problema! 😊 É só responder com o *número* da opção que você quer.\n\n${promptAtual()}`);
  }
  // Pix: "pix", "a chave", "valor certo", "copia e cola" — depois do pedido manda a chave sozinha (fácil de copiar) e o valor.
  { const pixSo=/^(?:e |cade |manda |me manda |qual |qual e |passa |me passa )?(?:o |a )?(pix|chave|chave pix|chave do pix|pix por favor|chave por favor|o pix|a chave)$/.test(r26);
    const valorPix=/\b(valor certo|valor exato|valor certinho|com o valor|com valor|ja com o valor|copia e cola|copia cola|pix copia|qr ?code|qrcode|codigo pix|codigo do pix|codigo de pagamento)\b/.test(r26);
    // 23/12 — mais de um pedido com Pix em aberto: usa o número citado ou pergunta qual.
    if (!etapasPedido.has(st.etapa) && !jaPagou && !naoPagou32 && c.pixAtivo===true && c.pixCopiaECola===true) {
      const pp=pixPendentes32(), ct=pedidoCitado32(), escolhendo=Boolean(st.pixQual32) && ct && /^\D{0,14}\d+\D{0,3}$/.test(msgOriginal);
      if (pixSo || valorPix || querChave || escolhendo || (ct && /\b(pix|codigo|copia)\b/.test(r26))) {
        st.pixQual32=false;
        if (ct && pp.includes(ct)) return mandarPix32(ct);
        if (pp.length>1) { st.pixQual32=true; return response(`Você tem ${pp.length} pedidos com Pix em aberto 😊 De qual você quer o código?\n\n${pp.map(p=>`• *#${p.numero_pedido}* — ${brl(Number(p.total_centavos))}`).join('\n')}`); }
      }
    }
    if ((pixSo || valorPix) && !jaPagou) {
      if (!(c.pixAtivo===true && String(c.chavePix ?? '').trim())) return response(`No momento o Pix não está disponível.${etapasPedido.has(st.etapa) ? `\n\n${promptAtual()}` : ''}`);
      if (etapasPedido.has(st.etapa) && st.etapa!=='confirmando') return response(`O Pix vai logo depois que você confirmar o pedido. 😊\n\n${promptAtual()}`);
      const up=h?.ultimoPedido || {};
      // 02/11 — se tem pedido em aberto com Pix pendente, usa o valor dele.
      const pa32=pedAberto31();
      const paCents=pa32 && /pix/i.test(String(pa32.pagamento || 'Pix')) && pa32.pago!==true && Number(pa32.total_centavos)>0 ? Number(pa32.total_centavos) : null;
      const cents=paCents || ((st.etapa==='pos_pedido' || st.etapa==='confirmando') && /pix/i.test(String(up.pagamento || 'Pix')) ? valorMonetario(up.totalAnterior) : null);
      const vtxt=cents ? `\n💰 Valor do seu pedido: *${brl(cents)}*` : '';
      if (c.pixCopiaECola===true && cents) {
        // 02/11 — com o copia e cola ligado, a chave sozinha não é enviada.
        EXTRAS31.push({ texto:pixCopiaECola31(cents) });
        return response(`Claro! 😊\n\n💳 *Pagamento por Pix*${paCents ? ` — pedido *#${pa32.numero_pedido}*` : ''}\n\nÉ só copiar a *próxima mensagem* e colar no app do banco, na opção *Pix copia e cola*. O valor de *${brl(cents)}* já vai preenchido.\n\nDepois de pagar, pode mandar o comprovante aqui.`);
      }
      EXTRAS31.push({ texto:String(c.chavePix).trim() });
      if (valorPix) return response(`Por enquanto mandamos só a chave Pix 😊 (o valor você digita no app do banco). Vou mandar a chave na próxima mensagem.${vtxt}\n\nDepois de pagar, pode mandar o comprovante aqui.`);
      return response(`Claro! 😊 Vou mandar a chave Pix na próxima mensagem.${vtxt}\n\nDepois de pagar, pode mandar o comprovante aqui.`);
    }
  }
  // "O de sempre", "igual da última vez", "na mesma ordem" → repetir o último pedido.
  if (ociosa && /\b(o de sempre|de sempre|o mesmo de sempre|mesmo da ultima vez|o mesmo da ultima|igual da ultima vez|igual a ultima vez|igual o ultimo|igual ao ultimo|igual o da ultima|o mesmo pedido|mesmo pedido|repetir o pedido|repetir pedido|repete o pedido|repete pedido|na mesma ordem|mesma coisa da ultima|mesma coisa de sempre|igual semana passada|igual da outra vez|igual da ultima|o mesmo de antes|o mesmo da outra vez|pedido de sempre)\b/.test(r26) && c.aceitarPedidos===true) return iniciarPedido();
  if (ehSaudacao) {
    if (st.etapa==='menu') return response(menu());
    if (st.etapa==='pos_pedido') { st=fresh('menu'); return response(menu()); }
    if (etapasPedido.has(st.etapa)) return response(`Oi! 😊 Vamos continuar seu pedido:\n\n${promptAtual()}`);
  }
  // 23/12 — "ainda não paguei": não avisa a Marta; se há Pix pendente, manda de novo.
  if (naoPagou32 && /\b(pag\w*|pix|comprovante|transfer\w*)\b/.test(r26) && ociosa) { const pp=pixPendentes32(); if (/\b(de novo|manda|reenvia|novamente)\b/.test(r26) && !/\bmando\b/.test(r26) && pp.length===1 && c.pixCopiaECola===true) return mandarPix32(pp[0]); return response(`Sem problema 😊 Quando pagar, é só mandar o comprovante aqui.${pp.length ? ' Se precisar do código de novo, escreva *pix*.' : ''}`); }
  if (jaPagou) avisoPagou32(pedidoCitado32());
  if (jaPagou && etapasPedido.has(st.etapa) && !pedAberto31()) return response(`Seu pedido ainda não foi fechado 😊 O Pix vai logo depois da confirmação. Se você já pagou adiantado, a Marta confere.\n\n${promptAtual()}`); // 07/11
  if (jaPagou) return response(`Obrigado! 🙏 A Marta confere o Pix e confirma por aqui. Se ainda não mandou, pode enviar o comprovante nesta conversa.${etapasPedido.has(st.etapa) ? `\n\n${promptAtual()}` : ''}`);
  if (querChave) {
    if (!soPix() && !(c.pixAtivo===true && String(c.chavePix ?? '').trim())) return response(`No momento o Pix não está disponível.\n\n${promptAtual()}`);
    if (etapasPedido.has(st.etapa) && !['confirmando'].includes(st.etapa)) return response(`O Pix vai logo depois que você confirmar o pedido. 😊\n\n${promptAtual()}`);
    { const pa29=pedAberto31(); const ct29=pa29 && pa29.pago!==true ? Number(pa29.total_centavos)||0 : 0; // 07/11: "qual o pix mesmo?" com pedido aberto → copia e cola com o valor
      if (c.pixCopiaECola===true && ct29>0) { EXTRAS31.push({ texto:`💳 *Pagamento por Pix* — pedido *#${pa29.numero_pedido}*\n\nÉ só copiar a *próxima mensagem* e colar no app do banco, na opção *Pix copia e cola*. O valor de *${brl(ct29)}* já vai preenchido. 😊` }, { texto:pixCopiaECola31(ct29) }); return response(`Claro! 😊 Vou mandar o *Pix copia e cola* na próxima mensagem, com o valor já preenchido.\n\nDepois de pagar, pode mandar o comprovante aqui.`); } }
    return response(`Claro! A chave Pix é:\n\n${c.chavePix}\n\nDepois de pagar, pode mandar o comprovante aqui. 😊`);
  }
  if (querSaberChegada && ['confirmacao','data_entrega'].includes(st.etapa)) return response(st.dataEntrega && st.etapa==='confirmacao' ? `Chega em *${entregaRotuloAtual()}* (está no resumo). 🚚 Para trocar, escolha *2️⃣ Alterar dados*.\n\n${resumo()}` : `Você escolhe o dia agora 😊 As entregas são ${textoDiasEntrega()}.\n\n${promptDataEntrega()}`);
  if (/\bpedido\b/.test(r26) && /\b(confirmad[oa]|registrad[oa]|anotad[oa]|recebeu|recebeu meu|deu certo|foi certo|ta certo|esta certo|chegou ai)\b/.test(r26) && ociosa) return response(`Se você recebeu a mensagem *Pedido #… confirmado*, está tudo certo ✅. Ele chega no dia escolhido (entregas ${textoDiasEntrega()}).\n\nSe não recebeu, ${atend26()}.`);
  if (querSaberChegada && (ociosa || st.etapa==='confirmando')) return response(`Seu pedido chega no dia que você escolheu (está na confirmação do pedido). As entregas são ${textoDiasEntrega()}. 🚚`);
  if (!ehObrigado && !r26raw && /\p{Extended_Pictographic}/u.test(msgOriginal) && ['menu','pos_pedido',''].includes(st.etapa)) return response(menu()); // 07/11: 🥚 👋 sozinho = menu
  if (ehObrigado && ociosa && !/^\d+$/.test(msg)) return response(`Por nada! 😊 Qualquer coisa é só chamar.\n\nPara fazer um pedido, digite *menu*.`);
  // Mudar algum dado no meio do pedido.
  if (etapasPedido.has(st.etapa) && !/^\d+$/.test(msg) && /\b(mudar|muda|alterar|altera|trocar|troca|corrigir|corrige|errei|errado|errada|outro|outra|diferente)\b/.test(r26)) {
    if (/\b(endereco|local|lugar|rua|casa|entregar em|entregar no|entregar na|entrega em|entrega no|entrega na|pegar no|pegar na|retirar)\b/.test(r26)) {
      st.etapa='alter_endereco';
      return response(`Sem problema! Me manda o endereço novo completo.\n\nPode ser rua e número, ou o nome de um local com uma referência (ex.: Loja X, Itaverde Shopping).`);
    }
    if (/\b(nome|recebedor|quem recebe|quem vai receber)\b/.test(r26)) { st.etapa='alter_recebedor'; return response(`Claro! Qual é o nome de quem vai receber?`); }
    if (/\b(dia|data|entrega)\b/.test(r26)) { st.dataEntrega=''; st.etapa='data_entrega'; return response(promptDataEntrega()); }
    if (/\b(quantidade|bandeja|bandejas|produto|produtos|itens|pedido)\b/.test(r26) && (st.carrinho||[]).length) {
      st.carrinhoBackupAlteracao=(st.carrinho||[]).map(i=>({...i})); st.carrinho=[]; st.produtoPendente='';
      st.retornoAposCarrinho='resumo'; st.retornoProduto='alterar_pre'; st.etapa='produto';
      return response(produtos());
    }
  }
  // "quero 2 bandejas" fora de um pedido já começa o carrinho.
  // 31/10 — pedido inteiro numa mensagem ("manda 2 pra rua X 123, jd Y, em nome da Ana"): a IA lê, o robô confere e o cliente confirma.
  if (ociosa) {
    let q=qtdPedidoTexto(r26);
    if (!q && QTD_DUVIDA32 && c.aceitarPedidos===true) { const rr=iniciarPedido(); try { const j=rr[0].json; if (j.acao==='responder' && st.etapa!=='menu') j.mensagem=`Só pra eu não errar 😊\n\n${j.mensagem}`; } catch {} return rr; }
    const F31=formPedido31();
    if (!q && F31 && F31.quantidade!=null) { const qi=Number(String(F31.quantidade).replace(/\D/g,'')); if (qi>=1 && qi<=999 && qtdEscrita31(qi) && String(qi)!==String(F31.numero ?? '').trim()) q=qi; }
    if (!IA26_FEITA && c.aceitarPedidos===true && c.iaFallback!==false && c.iaLeitora!==false && msgOriginal.length>=15 && msgOriginal.length<=400 && pareceEndereco31(msgOriginal) && (q || pareceQtd31(r26)) && !(q && enderecoRegra31(msgOriginal))) {
      return chamarIA31(promptPedido31(msgOriginal));
    }
    if (q) return pedidoRapido(q, F31);
  }
}

// Estado inicial/menu.
if (st.etapa==='menu') {
  if (/^(oi|ola|olá|bom dia|boa tarde|boa noite|menu|inicio|início)$/.test(mnorm) || !msg || ehSaudacao) {
    return response(menu());
  }
  if (msg==='1' || /\b(preco|precos|valor|valores|quanto custa|quanto e|quanto ta|quanto sai|quanto fica|quanto esta|custa|tabela|cardapio|produtos)\b/.test(r26)) {
    st.etapa='precos';
    return response(precos());
  }
  { const dtm=dataPorTexto(msgOriginal);
    if (dtm && !/^\d+$/.test(msg) && /\b(quero|queria|receber|pedir|preciso|encomendar|comprar|pedido|ovos?|bandejas?|reservar)\b/.test(r26) && c.aceitarPedidos===true) {
      if (dtm==='indisp') { st=fresh('data_pre'); return response(`Nesse dia não tem entrega 😕\n\n${promptDataPre()}`); }
      if (dataEntregaValida(dtm)) { st.dataPreEscolhida=dtm; const r=iniciarPedido(); try { const j=r[0].json; if (j.acao==='responder') j.mensagem=`📅 Entrega: *${odRotulo(odInfo(dtm))}*\n\n${j.mensagem}`; } catch {} return r; }
    } }
  if (msg==='2' || /\b(fazer|quero|iniciar|novo)\b.*\bpedido\b|\bpedido\b.*\b(novo|fazer|iniciar)\b/.test(mnorm) || /\b(quero|comprar|pedir|queria|preciso|gostaria|encomendar|reservar|tem)\b.*\bovos?\b/.test(r26) || /^(quero|quero comprar|quero pedir|pedido|pedir|comprar|encomenda|encomendar|fazer pedido|fazer um pedido)$/.test(r26)) {
    return iniciarPedido();
  }
  if (msg==='3' || /\b(entrega|entregam|entregar|horario|horarios|frete|que dia|quais dias|dias de entrega|quando chega)\b/.test(r26)) {
    st.etapa='info_entrega';
    return response(textoEntrega());
  }
  if (/^(sim|s|nao|n|ok|okay|certo|beleza|hmm|hum|ah|ata|aham|uhum)$/.test(r26raw) || /^(k{2,}|(ha){2,}|(he){2,}|rs+|kk+)$/.test(r26raw) || /^(alguem ai|tem alguem ai|tem alguem|alo|oi\??)$/.test(r26raw)) return response(menu());
  { const mn=msgOriginal.match(/^(?:oi[,!.\s]*|ol[aá][,!.\s]*)?(?:meu nome [ée]|me chamo|aqui [ée] (?:o|a))\s+([A-Za-zÀ-ÿ]{2,}(?:\s+[A-Za-zÀ-ÿ]{2,})?)/i); if (mn) return response(`Prazer, ${mn[1].split(' ')[0]}! 😊\n\n${menu()}`); }
  if (/^(oi|ola|bom dia|boa tarde|boa noite|opa|eai|e ai|ei)\b/.test(r26raw)) return response(menu());
  return response(`Não entendi 😅 Responda com o número de uma das opções.\n\n${menu()}`);
}

if (st.etapa==='precos') {
  if (msg==='1') return iniciarPedido();
  if (msg==='2') { st=fresh('menu'); return response(menu()); }
  return response(`Não entendi 😅 Responda *1* ou *2*.\n\n${precos()}`);
}
if (st.etapa==='info_entrega') {
  if (msg==='1') return iniciarPedido();
  if (msg==='2') { st=fresh('menu'); return response(menu()); }
  return response(`Não entendi 😅 Responda *1* ou *2*.\n\n${promptAtual()}`);
}
if (st.etapa==='pos_pedido') {
  if (msg==='1') return iniciarPedido();
  if (msg==='2') { st=fresh('menu'); return response(menu()); }
  // Permite cancelar/alterar o pedido recém-confirmado por texto.
  if (/\bcancelar\b/.test(mnorm) && !negouCancelamento) return perguntarCancelamento();
  if (/\balterar\b/.test(mnorm)) { st.etapa='legado_alteracao'; return response('', 'legado_alteracao_inicio'); }
  return response(`Não entendi 😅 Responda com o número de uma das opções.\n\n${promptAtual()}`);
}
if (st.etapa==='repetir') {
  if (msg==='1') {
    const r=parseHistorico();
    if (!r.ok) {
      st.etapa='repetir_indisponivel';
      return response(`Não consigo repetir exatamente o último pedido porque algum item não está disponível.\n\n1️⃣ Fazer um novo pedido\n2️⃣ Voltar ao menu`);
    }
    st.carrinho=r.carrinho;
    st.retornoEndereco='repetir';
    const endereco=String(h?.ultimoPedido?.endereco ?? '').trim();
    const bairro=String(h?.ultimoPedido?.bairro ?? '').trim();
    if (endereco) {
      st.etapa='endereco_opcao';
      return response(enderecoAnteriorMenu());
    }
    st.etapa='endereco';
    return response(promptAtual());
  }
  if (msg==='2') {
    resetPedido('produto');
    return response(produtos());
  }
  if (msg==='3') { st=fresh('menu'); return response(menu()); }
  return response(`Não entendi 😅 Responda com o número de uma das opções.\n\n${repetirMenu()}`);
}
if (st.etapa==='repetir_indisponivel') {
  if (msg==='1') { resetPedido('produto'); return response(produtos()); }
  if (msg==='2') { st=fresh('menu'); return response(menu()); }
  return response(`Não entendi 😅 Responda com o número de uma das opções.\n\n${promptAtual()}`);
}
// 24/10 — só Pix: rascunho antigo com cartão/dinheiro vira Pix.
if (soPix() && st.pagamento && !/pix/i.test(String(st.pagamento))) st.pagamento='Pix';
// 24/10 — "0 Voltar" numa tela cuja anterior foi pulada volta direto para onde o cliente estava antes.
if (msg==='0' && st.etapa==='quantidade' && opcaoUnica(st.tipoOvoPendente)) { st.produtoPendente=''; st.etapa='produto_opcao'; }
if (msg==='0' && st.etapa==='produto_opcao' && tipoUnico()) { st.tipoOvoPendente=''; st.produtoPendente=''; st.etapa='produto'; }
if (st.etapa==='produto') {
  if (msg==='0') {
    if (st.retornoProduto==='adicionar_outro' && st.carrinho.length) {
      st.etapa='adicionar_outro';
      return response(adicionarOutro());
    }
    if (st.retornoProduto==='alterar_pre') {
      if(Array.isArray(st.carrinhoBackupAlteracao) && st.carrinhoBackupAlteracao.length){
        st.carrinho=st.carrinhoBackupAlteracao.map(i=>({...i}));
      }
      st.carrinhoBackupAlteracao=[];
      st.tipoOvoPendente='';
      st.produtoPendente='';
      st.retornoAposCarrinho='';
      st.etapa='alterar_pre';
      return response(alterMenu());
    }
    st=fresh('menu');
    return response(menu());
  }

  const idx=Number(msg)-1;
  if (!Number.isInteger(idx) || idx<0 || idx>=tiposOvos.length) {
    return response(`Não entendi 😅 Responda com o número de uma das opções.\n\n${produtos()}`);
  }

  st.tipoOvoPendente=String(tiposOvos[idx].codigo);
  st.produtoPendente='';
  st.etapa='produto_opcao';
  return response(opcoesTipo(st.tipoOvoPendente));
}
if (st.etapa==='produto_opcao') {
  if (msg==='0') {
    st.tipoOvoPendente='';
    st.produtoPendente='';
    st.etapa='produto';
    return response(produtos());
  }

  const opcoes=produtosDoTipo(st.tipoOvoPendente);
  const idx=Number(msg)-1;
  if (!Number.isInteger(idx) || idx<0 || idx>=opcoes.length) {
    return response(`Não entendi 😅 Responda com o número de uma das opções.\n\n${opcoesTipo(st.tipoOvoPendente)}`);
  }

  const escolhido=opcoes[idx];
  const maximo=estoqueMaximoPara(escolhido.codigo);
  if(c.controleEstoqueAtivo===true && maximo<=0){
    return response(`⚠️ *${escolhido.nome}* está sem estoque livre no momento.\n\n${opcoesTipo(st.tipoOvoPendente)}`);
  }
  st.produtoPendente=String(escolhido.codigo);
  st.etapa='quantidade';
  return response(quantidade(escolhido.nome));
}
if (st.etapa==='quantidade') {
  if (msg==='0') {
    st.produtoPendente='';
    st.etapa='produto_opcao';
    return response(opcoesTipo(st.tipoOvoPendente));
  }
  if (msg==='4' && !/^\s*(4|4️⃣|quatro|outra|outra quantidade|opcao 4|opção 4)\s*$/i.test(msgOriginal)) msg='4b';
  if (msg==='4') {
    st.etapa='quantidade_livre';
    return response(promptAtual());
  }
  // 26/10 — "2 bandejas", "duas", "quero 5", "10"...
  let q26=['1','2','3'].includes(msg) ? Number(msg) : (msg==='4b' ? 4 : qtdPedidoTexto(r26));
  if (!q26 && /^\d{1,3}$/.test(msg) && Number(msg)>=5) q26=Number(msg);
  if (!q26 && /^(30 ovos|a de 30|de 30|a bandeja|bandeja|bandejas|a de trinta|30|trinta ovos)$/.test(r26)) return response(`Cada bandeja tem 30 ovos 🥚 Quantas bandejas você quer?\n\n${promptAtual()}`);
  if (!q26 && /^(nao sei|tanto faz|qualquer|qualquer uma|sei la|voce que sabe|o que voce indica)$/.test(r26)) return response(`Sem problema 😊 Cada bandeja tem 30 ovos. Quantas você quer?\n\n${promptAtual()}`);
  if (!q26 && /\b(tem quantas|quantas tem|quantas voces tem|quantas bandejas tem|tem quantos)\b/.test(r26)) return response(`Temos *${estoqueMaximoPara(st.produtoPendente)}* bandejas disponíveis agora. 🥚\n\n${promptAtual()}`);
  if (!q26) return response(`Não entendi 😅 Responda com o número de uma das opções.\n\n${promptAtual()}`);
  const add=addItem(st.produtoPendente,q26);
  if(!add.ok){
    if(add.motivo==='estoque'){
      return response(`⚠️ Temos *${add.disponivel}* bandeja(s) de *${add.nome}* disponíveis para este pedido agora. O carrinho anterior foi preservado.\n\n${promptAtual()}`);
    }
    return response(`Quantidade excede o limite de ${add.limite || 999} bandejas no pedido. O carrinho anterior foi preservado.\n\n${promptAtual()}`);
  }
  st.tipoOvoPendente='';
  st.produtoPendente='';
  st.etapa='adicionar_outro';
  return response(adicionarOutro());
}
// 07/11 — "voltar"/0: volta pra tela de quantidade (ou pro resumo, se estava alterando)
function voltarQtd29(txt) {
  if (st.retornoAposCarrinho==='resumo' && (st.carrinhoBackupAlteracao||[]).length && st.endereco && st.recebedor) {
    st.carrinho=st.carrinhoBackupAlteracao.map(i=>({...i})); st.carrinhoBackupAlteracao=[]; st.retornoAposCarrinho=''; st.produtoPendente=''; st.etapa='confirmacao';
    return response(`Sem problema 😊 Nada foi mudado.\n\n${resumo()}`);
  }
  const cod=String((st.carrinho||[])[0]?.codigo || st.produtoPendente || '');
  const p=mapa.get(cod);
  if (!p) { st.carrinho=[]; st.produtoPendente=''; st.etapa='produto'; return response(`${txt}\n\n${produtos()}`); }
  st.carrinho=[]; st.produtoPendente=cod; st.tipoOvoPendente=String(p.tipo||st.tipoOvoPendente||''); st.etapa='quantidade';
  return response(`${txt}\n\n${promptAtual()}`);
}
const VOLTAR29=msg==='0' || /^(voltar|volta|voltar atras|anterior|retornar|deixa o mesmo|deixa como esta|manter|mantem|cancelar alteracao)$/.test(r26);
if (st.etapa==='quantidade_livre') {
  if (VOLTAR29) return voltarQtd29('Sem problema 😊 Escolha a quantidade:');
  { const q=qtdPedidoTexto(r26); if (q && !/^\d+$/.test(msg)) msg=String(q); }
  if (!/^\d+$/.test(msg) || Number(msg)<1 || Number(msg)>999) {
    return response(`Quantidade inválida. Digite um número entre 1 e 999.\n\n${promptAtual()}`);
  }
  const add=addItem(st.produtoPendente,Number(msg));
  if(!add.ok){
    if(add.motivo==='estoque'){
      return response(`⚠️ Temos *${add.disponivel}* bandeja(s) de *${add.nome}* disponíveis para este pedido agora. O carrinho anterior foi preservado.\n\n${promptAtual()}`);
    }
    return response(`Quantidade excede o limite de ${add.limite || 999} bandejas no pedido. O carrinho anterior foi preservado.\n\n${promptAtual()}`);
  }
  st.tipoOvoPendente='';
  st.produtoPendente='';
  st.etapa='adicionar_outro';
  return response(adicionarOutro());
}
if (st.etapa==='adicionar_outro') {
  if (msg==='1') {
    st.etapa='produto';
    st.retornoProduto='adicionar_outro';
    return response(produtos());
  }
  if (msg==='2') {
    if (st.enderecoPre && st.endereco) { st.enderecoPre=false; return proximoPasso(); }
    if (st.retornoAposCarrinho==='resumo' && st.endereco && st.bairro && st.recebedor && st.pagamento) {
      st.retornoAposCarrinho='';
      st.carrinhoBackupAlteracao=[];
      const corrigirTroco=pedirTrocoAtualizado();
      if(corrigirTroco) return corrigirTroco;
      st.etapa='confirmacao';
      return response(resumo());
    }
    const endHist=String(h?.ultimoPedido?.endereco ?? '').trim();
    if (endHist) {
      st.etapa='endereco_opcao';
      st.retornoEndereco='carrinho';
      return response(enderecoAnteriorMenu());
    }
    st.etapa='endereco';
    return response(promptAtual());
  }
  return response(`Não entendi 😅 Responda com o número de uma das opções.\n\n${adicionarOutro()}`);
}
if (st.etapa==='endereco_opcao') {
  const hp=h?.ultimoPedido || {};
  // 31/10 (tarde) — opção 4: o outro endereço que o cliente já usou.
  { const s2=segundoEndereco31();
    if (s2 && (msg==='4' || /^(o outro|outro endereco que (ja )?usei|o segundo|segundo|trabalho|do trabalho|o do trabalho|casa|de casa|o de casa)$/.test(r26) && false)) {
      st.endereco=/itaverde/i.test(s2.endereco) ? s2.endereco : `${s2.endereco.replace(/[\s,;-]+$/,'')}, Itaverde/SP`;
      st.bairro=s2.bairro || parseEndereco(s2.endereco).bairro || '';
      if (!st.bairro) { st.etapa='bairro'; return response(`Qual é o bairro da entrega?`); }
      st.etapa='recebedor';
      return response(`Qual é o nome de quem vai receber o pedido?`);
    } }
  if (msg==='1') {
    const end=String(hp.endereco ?? '').trim();
    if (!end) {
      st.etapa='endereco';
      return response(promptAtual());
    }
    st.endereco=end;
    st.bairro=String(hp.bairro ?? '').trim();
    if (!st.bairro) {
      const r=parseEndereco(end);
      st.bairro=r.bairro || '';
    }
    if (!st.bairro) {
      st.etapa='bairro';
      return response(`Qual é o bairro da entrega?`);
    }
    st.etapa='recebedor';
    return response(`Qual é o nome de quem vai receber o pedido?`);
  }
  if (msg==='2') {
    st.etapa='endereco';
    return response(promptAtual());
  }
  if (msg==='3') {
    if (st.retornoEndereco==='repetir') {
      st.etapa='repetir';
      return response(repetirMenu());
    }
    return voltarQtd29('Sem problema 😊 Vamos voltar à quantidade:');
  }
  if (VOLTAR29) { if (st.retornoEndereco==='repetir') { st.etapa='repetir'; return response(repetirMenu()); } return voltarQtd29('Sem problema 😊 Vamos voltar à quantidade:'); }
  return response(`Não entendi 😅 Responda com o número de uma das opções.\n\n${enderecoAnteriorMenu()}`);
}
if (ETAPAS_TEXTO.has(st.etapa) && etapasPedido.has(st.etapa) && /^(?:quero |queria |preciso |da pra |posso )?(mudar|alterar|trocar|corrigir)\b/.test(r26)) {
  if (/\b(quantidade|bandeja|bandejas|produto|itens)\b/.test(r26) && (st.carrinho||[]).length) { st.carrinho=[]; st.produtoPendente=''; st.etapa='produto'; return response(produtos()); }
  if (/\b(dia|data)\b/.test(r26)) { st.dataEntrega=''; return response(`Sem problema! Você escolhe o dia logo antes do resumo 😊\n\n${promptAtual()}`); }
}
// 23/12 — recado junto (ou no lugar) do endereço: guarda para o entregador e segue só com o endereço.
if (st.etapa==='endereco' || st.etapa==='alter_endereco') {
  const rec=separarRecado32(d.message).recado;
  if (rec) {
    st.obsEntrega = st.obsEntrega && !norm(st.obsEntrega).includes(norm(rec)) ? `${st.obsEntrega}; ${rec}`.slice(0,200) : rec;
    const resto=separarRecado32(msgOriginal).resto;
    if (!resto) {
      const nota=`Anotado! 📝 Vou avisar o entregador: _${rec}_\n\n`;
      if (st.etapa==='alter_endereco' && st.endereco) { aplicarObs31(); st.etapa='confirmacao'; return response(nota+resumo()); }
      return response(nota+(st.enderecoParcial ? `Anotei até agora: *${st.enderecoParcial}*. Falta o *número* da casa 😉` : promptAtual()));
    }
    msg=resto; msgOriginal=resto; ANOT28=rec;
  }
}
// 27/10 — telas de texto: se a mensagem não for "limpa", a IA lê primeiro (uma vez por mensagem).
if (!IA26_FEITA && c.iaFallback !== false && c.iaLeitora !== false && TEXTO_IA26.has(st.etapa) && msgOriginal.length>=3 && msgOriginal.length<=400) {
  const e=st.etapa, raw=msgOriginal, n=r26;
  const simples = VOLTAR29 || ehComplementoSolto(raw) || ((e==='recebedor' || e==='alter_recebedor') && st.endereco && nomeCompl28(raw)) || ehSaudacao || SIM26.test(n) || NAO26.test(n) || /^(eu|eu mesm[oa]|sou eu|pode ser eu|qualquer um|qualquer pessoa|tanto faz)$/.test(n) || /\b(portaria|porteiro)\b/.test(n) || /^(mesmo endereco|o mesmo|mesmo|mesmo de antes)$/.test(n);
  let pedir=false;
  if (!simples) {
    if (e==='endereco' || e==='alter_endereco') { let ent=raw; if (st.enderecoParcial && /^(?:n|no|nº|numero|num)?\s*\.?\s*\d+[a-z]?\b/i.test(semPontuacao(ent))) ent=`${st.enderecoParcial}, ${ent}`; pedir=!parseEndereco26(ent).ok || /\b(moro|fica|e na|e no|la no|la na|perto|minha casa|endereco e|meu endereco|aqui e|sou da|depois do|antes do|em frente|ao lado)\b/.test(n); }
    else if (e==='bairro' || e==='alter_bairro') pedir = raw.split(/\s+/).length>4 || /\d/.test(raw);
    else pedir = raw.split(/\s+/).length>3 || /\d/.test(raw) || /\b(pra|para|minha|meu|quem|vai|receber|entregar|nome|chama|chamo)\b/.test(n);
  }
  if (pedir) {
    const oque = e.includes('endereco') ? 'o endereço de entrega' : e.includes('bairro') ? 'o bairro da entrega' : 'o nome de quem vai receber o pedido';
    const fonte=(e.includes('endereco') && st.enderecoParcial ? st.enderecoParcial+'\n' : '')+raw;
    const prompt=`Um cliente de uma loja de ovos em Itaverde está informando ${oque} pelo WhatsApp. Leia a mensagem e preencha o formulário.\n\nMensagem do cliente:\n«${fonte}»\n\nResponda SOMENTE com um JSON numa linha, com as chaves: rua, numero, complemento, bairro, nome.\nRegras:\n- Copie as palavras exatamente como o cliente escreveu. Não invente, não corrija e não complete nada.\n- Use null para tudo que não estiver escrito na mensagem.\n- numero = só o número da casa (ex.: 314).\n- nome = só o nome da pessoa (ex.: de "é pra minha mãe, a Maria" → "Maria").\nNão escreva mais nada.`;
    return [{ json:{ acao:'ia', mensagem:'', estadoJson:estadoRaw26, etapa:stAntes26.etapa, cancelarRef:String(stAntes26.cancelarRef ?? ''), dataEntrega:String(stAntes26.dataEntrega ?? ''), entregaRotulo:'', iaPrompt:prompt } }];
  }
}
// 07/11 — pergunta ou resposta solta na tela do endereço não vira endereço.
if ((st.etapa==='endereco' || st.etapa==='alter_endereco') && VOLTAR29) {
  st.enderecoParcial='';
  if (st.etapa==='alter_endereco') { st.etapa='confirmacao'; return response(`Sem problema 😊 O endereço continua o mesmo.\n\n${resumo()}`); }
  if (String(h?.ultimoPedido?.endereco ?? '').trim()) { st.etapa='endereco_opcao'; return response(enderecoAnteriorMenu()); }
  return voltarQtd29('Sem problema 😊 Vamos voltar à quantidade:');
}
if (st.etapa==='endereco' || st.etapa==='alter_endereco') {
  const t29=String(msgOriginal||'').trim();
  const temEnd29=/\d/.test(t29) || /\b(rua|r|av|avenida|travessa|tv|estrada|alameda|rodovia|praca|largo|viela|sitio|chacara|fazenda|condominio|cond|bairro|jardim|jd|vila|parque|residencial|centro)\b/.test(r26);
  if (!temEnd29 && (t29.includes('?') || /^(qual|quais|quanto|quantos|aceita|aceitam|tem|da pra|que horas|como|onde|posso|e o|e a|meu endereco)\b/.test(r26))) {
    let f=faqResposta(msgOriginal);
    if (!f && /\b(pix|chave)\b/.test(r26)) f='O Pix vai logo depois que você confirmar o pedido 😊';
    if (!f && /\b(que horas|horario|quando chega|que dia|qual dia)\b/.test(r26)) f=`🚚 As entregas são ${textoDiasEntrega()}. Você escolhe o dia daqui a pouco 😊`;
    if (!f && /\bmeu endereco\b/.test(r26)) f='Ainda não tenho seu endereço aqui 😊';
    return response(`${f ? f+'\n\n' : 'Essa não consigo responder por aqui 😅 (se quiser, digite *atendente*).\n\n'}${st.enderecoParcial ? `Anotei até agora: *${st.enderecoParcial}*. Falta o *número* da casa 😉` : promptAtual()}`);
  }
}
if (st.etapa==='endereco') return aplicarEndereco(msg,'normal');
if (st.etapa==='bairro' || st.etapa==='alter_bairro') {
  if (ehComplementoSolto(msgOriginal) && st.endereco) { anexarComplemento(msgOriginal); return response(`Anotei o complemento: *${msgOriginal.trim()}* 👍\n\nQual é o *bairro* da entrega?`); }
}
if (st.etapa==='bairro') {
  { const g29=guarda29('bairro'); if (g29) return g29; }
  msg=String(msg).replace(/\p{Extended_Pictographic}|\uFE0F/gu,' ').replace(/^\s*(?:j[aá] falei|j[aá] disse|eu falei|acho que (?:é|e)|acho que|é|e|o bairro (?:é|e)|bairro)(?:\s*[,:;-]\s*|\s+)(?=\S)/i,'').replace(/\s+/g,' ').trim(); // 07/11
  if (msg.length<2) return response(`Bairro inválido.\n\nQual é o bairro da entrega?`);
  st.bairro=msg.slice(0,70);
  if (st.retornoDepoisEndereco==='resumo') {
    st.retornoDepoisEndereco='';
    st.etapa='confirmacao';
    return response(resumo());
  }
  if (st.recebedor) return proximoPasso();
  st.etapa='recebedor';
  return response(`Qual é o nome de quem vai receber o pedido?`);
}
if ((st.etapa==='recebedor' || st.etapa==='alter_recebedor') && IA26_NOME_GENERICO) return response(`Certo! E qual é o *nome* dessa pessoa? 🙂 (para o entregador chamar)`);
if (st.etapa==='recebedor' || st.etapa==='alter_recebedor') {
  if (ehComplementoSolto(msgOriginal) && st.endereco) { anexarComplemento(msgOriginal); return response(`Anotei o complemento: *${msgOriginal.trim()}* 👍\n\nE qual é o *nome* de quem vai receber o pedido?`); }
  // 01/11 (noite) — "Ana, bloco B ap 32" / "Ana - pode deixar na portaria": nome e complemento juntos.
  if (st.endereco) {
    const raw28=String(msgOriginal||'').replace(/\s+/g,' ').trim();
    const m28=raw28.match(/^([^,;\d]{2,40}?)\s*(?:[,;]|\s-\s|\s)\s*((?:bloco|bl|torre|apto?|apt|apartamento|casa|cs|quadra|qd|lote|lt|sala|unidade)\b.*)$/i);
    if (m28 && ehComplementoSolto(m28[2]) && /\p{L}{2,}/u.test(m28[1])) { anexarComplemento(m28[2].trim()); ANOT28=m28[2].trim(); msg=m28[1].trim(); }
    const p28=raw28.match(/^([^,;\d]{2,40}?)\s*(?:[,;]|\s-\s)\s*(.*\b(?:portaria|porteiro)\b.*)$/i);
    if (!ANOT28 && p28 && /\p{L}{2,}/u.test(p28[1]) && !/\b(portaria|porteiro|deixa|deixar)\b/i.test(p28[1])) { anexarComplemento('deixar na portaria'); ANOT28='deixar na portaria'; msg=p28[1].trim(); }
  }
  if (/\b(mudar|alterar|trocar|corrigir|errei|errado)\b/.test(r26) && /\b(endereco|local|lugar|rua)\b/.test(r26)) { st.etapa='alter_endereco'; return response(`Sem problema! Me manda o endereço novo completo.`); }
  if (ehSaudacao || SIM26.test(r26) || NAO26.test(r26) || /^(oi|ola)\b/.test(r26) && r26.split(' ').length<=2) return response(`Qual é o *nome* de quem vai receber o pedido? (ex.: Maria)`);
  if (/^(eu|eu mesm[oa]|sou eu|pode ser eu|e eu|vou eu|eu recebo|eu vou receber|eu mesmo recebo|eu mesma recebo|propri[oa]|o proprio|a propria|eu que vou receber|eu que recebo)$/.test(r26)) {
    const pn=String(d.pushName ?? '').replace(/[^\p{L}\s'.-]/gu,' ').replace(/\s+/g,' ').trim();
    if (pn.length>=2 && !/^(cliente|usuario|whatsapp)$/i.test(pn)) msg=pn;
    else return response(`Certo! Qual é o seu nome? 🙂`);
  }
  if (/^(qualquer um|qualquer uma|qualquer pessoa|quem estiver|quem tiver|tanto faz|qualquer|alguem|quem estiver em casa)$/.test(r26)) return response(`Me diga um nome para o entregador chamar 🙂 (pode ser o seu)`);
  if (!ANOT28 && /\b(portaria|porteiro|portao)\b/.test(r26) && (/\b(deixa|deixar|deixe|entrega|entregar|com o|na|no)\b/.test(r26) || /^(a |o )?(portaria|porteiro)$/.test(r26)) && st.endereco) { anexarComplemento('deixar na portaria'); return response(`Anotei: *deixar na portaria* 👍\n\nE qual é o *nome* de quem vai receber? (para a portaria chamar)`); }
  { const sem=msg.replace(/^(?:é\s+|e\s+)?(?:o\s+|a\s+)?(?:meu|minha)\s+(?:marido|esposa|mulher|mae|mãe|pai|filho|filha|irmao|irmão|irma|irmã|namorado|namorada|vizinho|vizinha|sogra|sogro|avo|avó|avô|tia|tio|cunhado|cunhada|colega|chefe)\s*,?\s*/i,'').trim(); if (sem.length>=2) msg=sem; }
  msg=msg.replace(/^(?:o\s+)?(?:meu\s+nome\s+(?:é|e)|me\s+chamo|sou\s+(?:o|a)|nome\s*[:=-]?|pode\s+ser|quem\s+vai\s+receber\s+(?:é|e)|vai\s+receber|recebedor\s*[:=-]?|(?:é|e)\s+(?:o|a)|pra|para)\s+/i,'').trim();
}
if (st.etapa==='recebedor') {
  { const g29=guarda29('nome'); if (g29) return g29; }
  if (msg.length<2 || /^\d+$/.test(msg)) return response(`Nome inválido.\n\nQual é o nome de quem vai receber o pedido?`);
  if (/\d{4}/.test(msg)) { const p32=msg.split(/[,;(-]/)[0].trim(); if (!/\p{L}{2,}/u.test(p32) || /\d/.test(p32)) return response('Me diz só o *nome* de quem vai receber 😊'); msg=p32; }
  st.recebedor=msg.slice(0,60);
  if (st.retornoDepoisRecebedor==='resumo') {
    st.retornoDepoisRecebedor='';
    st.etapa='confirmacao';
    return response(resumo());
  }
  st.etapa='pagamento';
  return response(pagamentoMenu());
}
if (st.etapa==='pagamento') {
  const pix=c.pixAtivo===true && String(c.chavePix ?? '').trim();
  if (pix) {
    if (msg==='1') return finalizarPagamento('Pix');
    if (msg==='2') return finalizarPagamento('Cartão na entrega');
    if (msg==='3') { st.etapa='troco'; return response(promptAtual()); }
    if (msg==='4') { st.etapa='recebedor'; return response(promptAtual()); }
  } else {
    if (msg==='1') return finalizarPagamento('Cartão na entrega');
    if (msg==='2') { st.etapa='troco'; return response(promptAtual()); }
    if (msg==='3') { st.etapa='recebedor'; return response(promptAtual()); }
  }
  return response(`Não entendi 😅 Responda com o número de uma das opções.\n\n${pagamentoMenu()}`);
}
if (st.etapa==='troco') {
  const r=parseTroco(msg);
  if (!r.ok) {
    const extra=r.baixo ? ` O valor precisa ser pelo menos ${brl(cartInfo().totalCentavos)}.` : '';
    return response(`Valor de troco inválido.${extra}\n\n${promptAtual()}`);
  }
  st.pagamento=r.texto;
  st.etapa='confirmacao';
  return response(resumo());
}
if (st.etapa==='data_entrega') {
  const ops=Array.isArray(st.opcoesEntrega) ? st.opcoesEntrega : [];
  const n=Number(msg);
  if (Number.isInteger(n) && n>=1 && n<=ops.length && dataEntregaValida(ops[n-1])) {
    st.dataEntrega=ops[n-1];
    st.etapa='confirmacao';
    return response(resumo());
  }
  const dtx=dataPorTexto(msgOriginal);
  if (dtx && dtx!=='indisp' && dataEntregaValida(dtx)) { st.dataEntrega=dtx; st.etapa='confirmacao'; return response(recadoNaData29()+resumo()); }
  if (dtx==='indisp' && LONGE_DATA32) return response(`Ainda não consigo marcar para tão longe 😊 Por enquanto as datas são estas:\n\n${promptDataEntrega()}`);
  if (!dtx && DIA_NEG32) return response(`Sem problema 😊 Qual dessas datas fica melhor?\n\n${promptDataEntrega()}`);
  if (dtx==='indisp') return response(`${/\bhoje\b/.test(r26) ? 'Hoje não tem mais entrega 😕' : 'Esse dia não tem entrega 😕'} Entregamos ${textoDiasEntrega()}.\n\n${promptDataEntrega()}`);
  if (/^(quando der|quando puder|o quanto antes|assim que der|o mais rapido possivel|o mais rapido|logo|rapido)$/.test(r26) && ops.length) { st.dataEntrega=ops[0]; st.etapa='confirmacao'; return response(resumo()); }
  if (SIM26.test(r26) || /^(pode ser|pode|ok|sim|beleza|certo)$/.test(r26)) return response(`Qual das datas? 😊\n\n${promptDataEntrega()}`);
  return response(`Não entendi 😅 Responda com o número da data.\n\n${promptDataEntrega()}`);
}
if (st.etapa==='confirmacao') {
  if (msg==='1') {
    if (!dataEntregaValida(st.dataEntrega)) return response(resumo());
    const corrigirTroco=pedirTrocoAtualizado();
    if(corrigirTroco) return corrigirTroco;
    const assinaturaAtual=assinaturaResumo();
    if(!st.resumoAssinatura || st.resumoAssinatura!==assinaturaAtual){
      st.etapa='confirmacao';
      return response(`⚠️ Os dados, preço ou disponibilidade do pedido mudaram desde o último resumo. Confira o resumo atualizado e confirme novamente.\n\n${resumo()}`);
    }

    const erros=validarCompleto();
    if (erros.length) {
      if ((st.carrinho||[]).length && erros.some(x=>/ausente/.test(x))) { const pp=proximoPasso(); try { pp[0].json.mensagem=`Faltou só uma coisa 😊\n\n${pp[0].json.mensagem}`; } catch {} return pp; } // 23/12 — não perde o pedido
      st.etapa='menu';
      return response(`Não consegui confirmar porque faltaram dados: ${erros.join(', ')}.\n\n${menu()}`);
    }
    const dados=dadosPedido();
    st.etapa='confirmando';
    const rascunho=`[[DADOS_PEDIDO]]${JSON.stringify(dados)}`;
    return [{
      json:{
        acao:'confirmar',
        mensagem:'',
        estadoJson:JSON.stringify((st.resp29=Date.now(), st)),
        etapa:st.etapa,
        dadosPedido:dados,
        rascunhoInterno:rascunho
      }
    }];
  }
  if (msg==='2') {
    st.etapa='alterar_pre';
    return response(alterMenu());
  }
  if (msg==='3') {
    st=fresh('menu');
    return response(`Pedido cancelado. Nenhum novo pedido foi registrado.\n\n${menu()}`);
  }
  // 23/12 — "sim" com alguma coisa junto que o bot não tratou: pergunta em vez de fechar.
  if (ADIAR32(r26)) return response(`Sem pressa 😊 O pedido só é fechado quando você confirmar.\n\n${resumo()}`);
  if (/\b(reais|real|de graca|caro|cara|desconto|por \d+|r\$)\b/.test(r26)) return response(`O preço é o do resumo 😊 Para preço especial, digite *atendente* que a Marta responde.\n\n${resumo()}`);
  if (/\b(cartao|dinheiro|debito|credito|metade|na entrega|boleto|fiado|quando chegar)\b/.test(r26) && soPix()) return response(`No momento aceitamos somente *Pix* 💳, e ele vai logo depois que você confirmar.\n\n${resumo()}`);
  { const cp=String(msgOriginal).replace(/^\s*(?:sim|isso|ok|certo|t[aá] certo|pode|beleza)[\s,.!-]+/i,'').trim(); if (SIM_COM_RESTO32 && ehComplementoSolto(cp)) { anexarComplemento(cp); return response(`Anotei: *${cp}* 👍\n\n${resumo()}`); } }
  if (SIM_COM_RESTO32 && msg!=='ia_conf') return response(`Só pra eu não errar 😊 Confere se está tudo certo. Se quiser mudar alguma coisa, escolha *2️⃣ Alterar dados*.\n\n${resumo()}`);
  if (msg==='ia_conf') return response(`Perfeito! Para confirmar o pedido, é só responder *1* 😊`);
  if (/^(nao|n|negativo|nao esta certo|nao ta certo|errado|ta errado|esta errado)$/.test(r26)) return response(`Sem problema 😊 Escolha *2️⃣ Alterar dados* ou *3️⃣ Cancelar*.\n\n${resumo()}`);
  if (/^(espera|espere|perai|pera|peraí|aguarda|aguarde|um momento|so um minuto|um minuto|ja volto|vou ver|deixa eu ver|calma|um instante)$/.test(r26)) return response(`Tudo bem, fico aguardando 😊 Quando quiser, responda *1* para confirmar.`);
  return response(`Não entendi 😅 Responda com o número de uma das opções.\n\n${resumo()}`);
}
if (st.etapa==='confirmando') {
  if (msg==='1') {
    const corrigirTroco=pedirTrocoAtualizado();
    if(corrigirTroco) return corrigirTroco;
    const assinaturaAtual=assinaturaResumo();
    const resumoMudou=Boolean(st.resumoAssinatura && st.resumoAssinatura!==assinaturaAtual);

    const erros=validarCompleto();
    if (erros.length) { st=fresh('menu'); return response(menu()); }

    const dados=dadosPedido();
    let mensagemResumoAtualizado='';

    if(resumoMudou){
      // Primeiro deixamos o backend procurar o PedidoID da tentativa anterior.
      // Se ele já foi gravado, apenas recuperamos o pedido existente.
      // Se não foi gravado, o fluxo usa esta mensagem e exige nova confirmação.
      st.etapa='confirmacao';
      mensagemResumoAtualizado=
        `⚠️ Os dados, preço ou disponibilidade mudaram durante a tentativa anterior. ` +
        `Confira o resumo atualizado e confirme novamente.\n\n${resumo()}`;
    }

    return [{
      json:{
        acao:'confirmar',
        mensagem:'',
        estadoJson:JSON.stringify((st.resp29=Date.now(), st)),
        etapa:st.etapa,
        dadosPedido:dados,
        rascunhoInterno:`[[DADOS_PEDIDO]]${JSON.stringify(dados)}`,
        retryResumoMudou:resumoMudou,
        mensagemResumoAtualizado
      }
    }];
  }
  if (msg==='2') {
    st=fresh('menu');
    return response(`Tentativa cancelada.\n\n${menu()}`);
  }
  return response(promptAtual());
}
if (st.etapa==='alterar_pre') {
  if (msg==='1') {
    st.carrinhoBackupAlteracao=(st.carrinho||[]).map(i=>({...i}));
    st.carrinho=[];
    st.produtoPendente='';
    st.retornoAposCarrinho='resumo';
    st.retornoProduto='alterar_pre';
    st.etapa='produto';
    return response(produtos());
  }
  if (msg==='2') {
    st.etapa='alter_endereco';
    return response(promptAtual());
  }
  if (msg==='3') {
    st.etapa='alter_recebedor';
    return response(promptAtual());
  }
  if (msg==='4') {
    st.etapa='alter_pagamento';
    return response(pagamentoMenu());
  }
  if (msg==='5') {
    st.dataEntrega='';
    st.etapa='confirmacao';
    return response(resumo());
  }
  if (msg==='6' || VOLTAR29) {
    st.etapa='confirmacao';
    return response(resumo());
  }
  return response(`Não entendi 😅 Responda com o número de uma das opções.\n\n${alterMenu()}`);
}
if (st.etapa==='alter_endereco') {
  const r=parseEndereco26(limpaEnd32(msg)||msg);
  if (!r.ok && r.fora) { FORA29=r.fora; return response(r.erro); }
  if (!r.ok) return response(`❌ ${r.erro}\n\n${promptAtual()}`);
  if (st.endereco && st.bairro) st.endAnt32={e:st.endereco,b:st.bairro}; // 23/12
  st.endereco=r.endereco;
  st.bairro=r.bairro || '';
  if (!st.bairro) {
    st.etapa='alter_bairro';
    return response(`Endereço recebido.\n\nQual é o bairro da entrega?`);
  }
  return proximoPasso();
}
if (st.etapa==='alter_bairro') {
  { const g29=guarda29('bairro'); if (g29) return g29; }
  msg=String(msg).replace(/\p{Extended_Pictographic}|\uFE0F/gu,' ').replace(/^\s*(?:j[aá] falei|j[aá] disse|eu falei|acho que (?:é|e)|acho que|é|e|o bairro (?:é|e)|bairro)(?:\s*[,:;-]\s*|\s+)(?=\S)/i,'').replace(/\s+/g,' ').trim(); // 07/11
  if (msg.length<2) return response(`Bairro inválido.\n\nQual é o bairro da entrega?`);
  st.bairro=msg.slice(0,70);
  return proximoPasso();
}
if (st.etapa==='alter_recebedor') {
  { const g29=guarda29('nome'); if (g29) return g29; }
  if (msg.length<2 || /^\d+$/.test(msg)) return response(`Nome inválido.\n\n${promptAtual()}`);
  if (/\d{4}/.test(msg)) { const p32=msg.split(/[,;(-]/)[0].trim(); if (!/\p{L}{2,}/u.test(p32) || /\d/.test(p32)) return response('Me diz só o *nome* de quem vai receber 😊'); msg=p32; }
  st.recebedor=msg.slice(0,60);
  return proximoPasso();
}
if (st.etapa==='alter_pagamento') {
  const pix=c.pixAtivo===true && String(c.chavePix ?? '').trim();
  if (pix) {
    if (msg==='1') { st.pagamento='Pix'; st.etapa='confirmacao'; return response(resumo()); }
    if (msg==='2') { st.pagamento='Cartão na entrega'; st.etapa='confirmacao'; return response(resumo()); }
    if (msg==='3') { st.etapa='alter_troco'; return response(promptAtual()); }
    if (msg==='4') { st.etapa='alterar_pre'; return response(alterMenu()); }
  } else {
    if (msg==='1') { st.pagamento='Cartão na entrega'; st.etapa='confirmacao'; return response(resumo()); }
    if (msg==='2') { st.etapa='alter_troco'; return response(promptAtual()); }
    if (msg==='3') { st.etapa='alterar_pre'; return response(alterMenu()); }
  }
  return response(`Não entendi 😅 Responda com o número de uma das opções.\n\n${pagamentoMenu()}`);
}
if (st.etapa==='alter_troco') {
  const r=parseTroco(msg);
  if (!r.ok) return response(`Valor de troco inválido.\n\n${promptAtual()}`);
  st.pagamento=r.texto;
  st.etapa='confirmacao';
  return response(resumo());
}

// Estado desconhecido: reseta com segurança.
st=fresh('menu');
return response(menu());
