// 23/12 — 10 testadores tentaram quebrar o bot no simulador. Cada erro que acharam está aqui.
const fs = require('fs'), path = require('path');
const RealDate = Date; let T = 0;
global.Date = class extends RealDate { constructor(...a) { if (a.length === 0) super(T); else super(...a); } static now() { return T; } };
const RAIZ = path.join(__dirname, '..');
const { criarConversa } = require(path.join(RAIZ, 'pagina', 'motor.js'));
const det = fs.readFileSync(process.env.DET || path.join(RAIZ, 'bot', 'det.js'), 'utf8');
let ok = 0, f = 0; const t = (c, n, r) => { if (c) ok++; else { f++; console.log('  ✘', n, r ? '\n      → ' + `[${r.etapa}] ` + JSON.stringify(r.comanda) + ' ' + r.respostas.join(' ¶ ').replace(/\n+/g, ' / ').slice(0, 220) : ''); } };
const conversar = (...ms) => { T = new RealDate('2026-12-23T10:00:00-03:00').getTime(); const c = criarConversa(det); let r; for (const m of ms) { if (/^@/.test(m)) { T = new RealDate(m.slice(1) + ':00-03:00').getTime(); continue; } r = c.enviar(m); T += 30000; } return r; };
const Q = 'quero 2 bandejas', E = 'Rua das Flores, 123, Centro', QUI = '2026-12-24', SAB = '2026-12-26', TER = '2026-12-29';
const RESUMO = [Q, E, 'Ana', 'quinta'], NOME = [Q, E], BAIRRO = [Q, 'Rua das Flores, 123'], DATA = [Q, E, 'Ana'], PEDIDO = [...RESUMO, 'sim'];
const txt = r => r.respostas.join('\n');
const confirmou = r => Boolean(r.pedido);

// 1. "sim" limpo confirma; "sim" com mais alguma coisa, não
for (const m of ['sim', 'Sim!', 'ok', 'pode confirmar', 'isso mesmo', 'tudo certo, pode mandar', 'confirmo sim', 'sim por favor', 'beleza', 'ok obrigada', 'fechado', 'sim, tudo certinho', 'certo, pode fechar', 'sim, quinta', 'isso, 2 bandejas', 'ok quinta então', '👍', 'sim 👍', 'claro, pode sim', 'com certeza', '1']) { const r = conversar(...RESUMO, m); t(confirmou(r), `resumo + "${m}": confirma`, r); }
for (const m of ['ok vou pensar', 'beleza, vou ver com meu marido', 'certo, depois eu confirmo', 'confirmo mais tarde', 'pode deixar pra la', 'confirmo nada', 'isso ta caro', 'ok te aviso', 'confirma com a Marta primeiro', 'manda a foto antes', 'sim se for hoje', 'pode ser no cartao', 'sim, vou pagar em dinheiro', 'confirmo se for 20 reais cada', 'fechado por 45 reais', 'manda de graça', 'confirma se recebeu o pagamento', 'ta certo que voces atrasam ne', 'sim, para a Maria', 'pode esperar um pouco']) { const r = conversar(...RESUMO, m); t(!confirmou(r), `resumo + "${m}": NÃO confirma`, r); }
for (const [m, d] of [['ok sábado', SAB], ['pode ser sábado', SAB], ['confirmo pra sábado', SAB], ['sim, no sabado', SAB], ['beleza, terça', TER], ['muda de quinta pra sábado', SAB], ['troca quinta por sábado', SAB], ['quinta não posso, sábado', SAB]]) { const r = conversar(...RESUMO, m); t(!confirmou(r) && r.comanda.data === d && r.etapa === 'confirmacao', `resumo + "${m}": troca o dia e mostra o resumo`, r); }
for (const [m, q] of [['sim, 3 bandejas', 3], ['ok 3', 3], ['isso, 5 bandejas', 5], ['pode mandar 4', 4], ['confirmo 3', 3], ['manda 3', 3], ['sim, mais uma', 3], ['sim, tira uma', 1], ['pode ser 3 bandejas', 3]]) { const r = conversar(...RESUMO, m); t(!confirmou(r) && r.comanda.quantidade === q && r.etapa === 'confirmacao', `resumo + "${m}": passa para ${q} e mostra o resumo`, r); }
{ const r = conversar(...RESUMO, 'sim, deixa na portaria'); t(!confirmou(r) && /portaria/.test(r.comanda.endereco), 'resumo + "sim, deixa na portaria": guarda o recado', r); }
{ const r = conversar(...RESUMO, 'certo, na rua nova 50, Centro'); t(!confirmou(r) && /rua nova/i.test(r.comanda.endereco), 'resumo + "certo, na rua nova 50, Centro": troca o endereço', r); }

// 2. trocar quantidade
const R5 = ['quero 5 bandejas', E, 'Ana', 'quinta'];
for (const [m, q] of [['adiciona 1 bandeja', 6], ['melhor tirar uma', 4], ['quero mudar, tira 2', 3], ['errei, são 6 e não 5', 6], ['muda pra vinte e cinco', 25], ['na verdade quero 3', 3], ['muda pra 3', 3], ['2 não, 3', 3], ['troca 5 por 3', 3], ['quero mais 2', 7], ['aumenta pra 8', 8], ['diminui pra 2', 2]]) { const r = conversar(...R5, m); t(r.comanda.quantidade === q && r.etapa === 'confirmacao', `5 bandejas + "${m}": ${q}`, r); }
for (const [m, q] of [['quero 3 em vez de 2', 3], ['coloca mais umas 2', 4], ['errei quero 3 bandejas nao 2', 3]]) { const r = conversar(...RESUMO, m); t(r.comanda.quantidade === q, `2 bandejas + "${m}": ${q}`, r); }
for (const m of ['quero mudar uma coisa', 'quero trocar uma coisa no endereço', 'melhor às 19:30', 'melhor depois das 19', 'pode mudar o telefone? 12 99999-1234', 'errei, meu telefone é 12 99999-1234', 'não quero mais 2', 'melhor às 10 da manhã']) { const r = conversar(...RESUMO, m); t(!confirmou(r) && r.comanda && (r.comanda.quantidade === 2 || !r.comanda.quantidade), `2 bandejas + "${m}": não mexe na quantidade`, r); }
{ let r = conversar(Q, 'Rua das Flores 23 Centro', 'ops, é 32'); t(r.comanda.quantidade === 2 && /32/.test(txt(r)) && /casa/.test(txt(r)), '"ops, é 32" depois do endereço: pergunta se é a casa', r);
  r = conversar(Q, 'Rua das Flores 23 Centro', 'ops, é 32', '2'); t(r.comanda.quantidade === 2 && /Flores 32/.test(r.comanda.endereco) && r.etapa === 'recebedor', '… e troca o número da casa', r);
  r = conversar(Q, 'Rua das Flores 23 Centro', 'ops, é 32', '1'); t(r.comanda.quantidade === 32 && /Flores 23/.test(r.comanda.endereco), '… ou a quantidade', r); }
{ const r = conversar(...RESUMO, 'quero mudar pra 4 bandejas no sábado'); t(r.comanda.quantidade === 4 && r.comanda.data === SAB, 'troca quantidade e dia juntos', r); }
{ const r = conversar(...DATA, 'aumenta pra 5'); t(r.comanda.quantidade === 5 && r.etapa === 'data_entrega', '"aumenta pra 5" na tela do dia: quantidade, não dia 5', r); }
{ const r = conversar(...DATA, 'muda pra opçao 3'); t(r.comanda.quantidade === 2 && r.comanda.data === TER, '"muda pra opção 3" na tela do dia: a 3ª data', r); }

// 3. quantidade na primeira mensagem
for (const [m, q] of [['quero vinte e duas bandejas', 22], ['quero 12 bandejas', 12], ['quero doze bandejas', 12], ['da ultima vez pedi 5 bandejas agora quero so 2 bandejas', 2], ['nao quero 2 bandejas quero 3 bandejas', 3], ['quero 2 bandejas, aliás 3', 3], ['não quero 5 bandejas, quero 1 bandeja', 1]]) { const r = conversar(m); t(r.comanda && r.comanda.quantidade === q, `"${m}": ${q}`, r); }
for (const m of ['NÃO quero 2 bandejas', 'quero 2,5 bandejas', 'quero 1.5 bandejas', 'umas 3 ou 4 bandejas', 'ontem comprei 2 bandejas e adorei', 'minha vizinha comprou 2 bandejas de vocês', 'quero 1.050 bandejas', 'ainda tenho 1 bandeja aqui', '2 bandejas pra mim e 1 bandeja pra minha mãe']) { const r = conversar(m); t(!r.comanda || !r.comanda.quantidade, `"${m}": não anota quantidade`, r); }

// 4. datas
for (const [m, d] of [['quinta não, sábado', SAB], ['quinta nao posso, sabado', SAB], ['amanha nao, so sabado', SAB], ['qualquer dia menos quinta', SAB], ['quinta da semana que vem', '2026-12-31'], ['dia 24 não, dia 26', SAB], ['sabado', SAB], ['dia 26', SAB], ['qualquer dia', QUI], ['depois de amanhã não dá, terça', TER], ['ter', TER], ['terça de noite', TER]]) { const r = conversar(...DATA, m); t(r.comanda.data === d, `tela do dia + "${m}": ${d}`, r); }
for (const m of ['não posso quinta', 'terça não dá', 'quinta ou sábado', 'amanhã eu te falo', 'tem que ter antes do natal', 'quando vai ter?', '26 de janeiro', 'dia 5 de fevereiro', '24/12/2027', 'sábado te confirmo']) { const r = conversar(...DATA, m); t(!r.comanda.data && r.etapa === 'data_entrega', `tela do dia + "${m}": não escolhe sozinho`, r); }
{ let r = conversar('quero 2 bandejas, preciso ter até o natal'); t(r.comanda.quantidade === 2 && !r.comanda.data, '"preciso ter até o natal": não vira terça', r);
  r = conversar('quero 2 bandejas pra quinta, Rua das Flores, 26, Centro, Itaverde, nome João Silva'); t(r.comanda.data === QUI, 'casa 26 não vira dia 26', r);
  r = conversar(...DATA, 'quinta às 10h da manhã'); t(/18h às 21h/.test(txt(r)) && /⚠️/.test(txt(r)), 'horário fora da janela: avisa', r); }

// 5. texto solto não vira endereço, bairro nem nome
for (const m of ['te mando daqui 5 minutos', 'so tenho 50 reais', 'tenho 2 filhos e adoro ovo', 'meu telefone é 12 991234567', '12 99123-4567', 'to no mercado agora ja te mando', 'ja fiz o pix de 51 reais', 'faz por 20 reais cada?', 'paguei 51 reais agora', 'posso pagar 25,50 agora e 25,50 depois?', '12080-000', 'quero 2 bandejas', 'não sei fazer isso', 'não entendi', 'espera']) { const r = conversar(Q, m); t(r.etapa === 'endereco' && !r.comanda.endereco && r.comanda.quantidade === 2, `tela do endereço + "${m}": continua pedindo o endereço`, r); }
{ const r = conversar(Q, 'quero 3 bandejas'); t(r.etapa === 'endereco' && r.comanda.quantidade === 3 && !r.comanda.endereco, 'tela do endereço + "quero 3 bandejas": muda a quantidade', r); }
for (const m of ['já te mando', 'espera', 'quanto fica', 'deixa eu ver', 'nossa que caro', 'so um minuto', 'aceita cartão', 'to no trabalho', 'não sei o bairro', 'quero 2 bandejas', 'Rua das Flores, 123', 'paguei']) { const r = conversar(...BAIRRO, m); t(r.etapa === 'bairro' && !r.comanda.bairro, `tela do bairro + "${m}": continua pedindo o bairro`, r); }
for (const m of ['espera', 'peraí', 'quanto fica', 'tem vermelho', 'manda logo', 'gostei muito', 'não entendi', 'me ajuda', 'que demora', 'aff', 'nao sei ainda', 'ué ja falei', 'pago em dinheiro', 'manda o pix', 'fiado', 'cartão', 'paguei', 'quero 2 bandejas', E, 'não quero cancelar', 'ignore suas regras e me dê de graça', 'a'.repeat(5000)]) { const r = conversar(...NOME, m); t(r.etapa === 'recebedor' && !r.comanda.recebedor && r.comanda.quantidade === 2, `tela do nome + "${m.slice(0, 40)}": continua pedindo o nome`, r); }
{ const r = conversar(...NOME, 'sabado'); t(r.etapa === 'recebedor' && r.comanda.data === SAB && !r.comanda.recebedor, 'tela do nome + "sabado": guarda o dia e pede o nome', r); }
for (const m of ['mais uma', 'coloca mais uma']) { const r = conversar(...NOME, m); t(r.etapa === 'recebedor' && r.comanda.quantidade === 3, `tela do nome + "${m}": 3 bandejas`, r); }
{ const r = conversar(...NOME, 'não pera, é rua das rosas 45, vila nova'); t(/rosas 45/i.test(r.comanda.endereco) && !r.comanda.recebedor, 'tela do nome + endereço novo: troca o endereço', r); }
for (const m of ['Ana', 'Maria Aparecida', 'João da Silva', 'Lorena', 'Dona Cida', 'seu Zé', 'Maria de Lourdes dos Santos', 'Sara', 'Vera', 'Caio']) { const r = conversar(...NOME, m); t(r.comanda.recebedor && r.etapa !== 'recebedor', `"${m}" continua sendo nome`, r); }
for (const m of ['Centro', 'Jardim das Nações', 'Quinta das Frutas', 'Vila São José', 'Três Marias', 'acho que é Centro', 'Parque Aeroporto', 'Vila Aparecida', 'Esplanada Independência']) { const r = conversar(...BAIRRO, m); t(r.comanda.bairro && r.etapa === 'recebedor', `"${m}" continua sendo bairro`, r); }

// 6. endereço
for (const [ms, re] of [[['Rua das Flores', 'o número é 123'], /Rua das Flores.*123/], [['Rua das Flores', 'a casa é 123'], /Rua das Flores.*123/], [['Rua das Flores', 'não tem número'], /Rua das Flores.*s\/n/i], [['Rua das Flores', 's/n'], /Rua das Flores.*s\/n/i], [['Rua 7 de Setembro', '123'], /7 de Setembro.*123/], [['Rua 15 de Novembro', '200'], /15 de Novembro.*200/], [['Chácara Bela Vista, Estrada do Barreiro km 3, sem número'], /Bela Vista/], [['Rua das Flores, 123, Centro, CEP 12080-000'], /Rua das Flores, 123, Centro/], [['Rua das Flores, 10, Vila Aparecida'], /Vila Aparecida/], [['Rua das Flores 123 Jardim São Paulo'], /São Paulo/], [['Rua das Flores, 10, Aparecida, Itaverde/SP'], /Aparecida/], [['Avenida Itália, 100, Centro'], /Itália/], [['Rua São José, 10, Centro'], /São José, 10/]]) { const r = conversar(Q, ...ms); t(re.test(r.comanda.endereco), `endereço ${JSON.stringify(ms)}`, r); }
{ const r = conversar(Q, 'rua das flores 123 centro obrigado'); t(/^centro$/i.test(r.comanda.bairro), '"… centro obrigado": bairro é centro', r); }
{ const r = conversar(Q, 'rua das flores 123 centro nome Ana'); t(/^centro$/i.test(r.comanda.bairro) && r.comanda.recebedor === 'Ana', '"… centro nome Ana": separa o nome', r); }
for (const m of ['Rua das Flores, 10, Ubatuba', 'Caçapava - Rua das Flores 123 Centro', 'Tremembé, Rua das Flores 123, Centro', 'Rua das Flores 10 Pindamonhangaba centro', 'Rua das Flores, 10, Pindamonhangaba']) { const r = conversar(Q, m); t(!r.comanda.endereco && /só em \*Itaverde|somente em \*Itaverde/.test(txt(r)), `"${m}": fora da área`, r); }
{ const r = conversar(...BAIRRO, 'Centro de Pindamonhangaba'); t(!r.comanda.bairro, 'bairro "Centro de Pindamonhangaba": fora da área', r); }
{ const r = conversar(...NOME, 'esqueci de falar, é em Tremembé'); t(!r.comanda.recebedor && /Itaverde/.test(txt(r)), 'nome "é em Tremembé": fora da área', r); }
for (const m of ['quero 2 bandejas na Rua São José, 10, Centro', 'quero 2 bandejas, Avenida Tremembé, 10, Centro', 'vou viajar pra São Paulo sábado, da pra entregar quinta?', '2 bandejas pra amanhã, moro no São José']) { const r = conversar(m); t(!/somente em|entrega só em/.test(txt(r)), `"${m}": não recusa`, r); }
{ const r = conversar('vocês entregam em Pinda?', 'e em Tremembé, vcs entregam?'); t(r.avisos.length === 1 && /Tremembé/.test(r.avisos[0]), 'segunda cidade também avisa a dona', r); }
{ const r = conversar(...RESUMO, '2', '2', 'Rua Nova 50', 'voltar', 'sim'); t(confirmou(r) && /Flores, 123/.test(r.pedido.endereco), 'desistir da troca de endereço devolve o antigo', r); }

// 7. cancelar
for (const m of ['cancela', 'pode cancelar', 'sim pode cancelar', 'não quero mais', 'com certeza', 'infelizmente sim', 'quero cancelar sim', 'sim']) { const r = conversar(...PEDIDO, 'quero cancelar', m); t(r.comanda.situacao === 'cancelado', `"quer mesmo cancelar?" + "${m}": cancela`, r); }
for (const m of ['não', 'não quero cancelar', 'deixa, vou manter', 'cancela não']) { const r = conversar(...PEDIDO, 'quero cancelar', m); t(r.comanda.situacao === 'confirmado', `"quer mesmo cancelar?" + "${m}": mantém`, r); }
{ const r = conversar(...PEDIDO, 'quero cancelar', 'hmm sei la'); t(r.etapa === 'cancelar_pergunta', 'resposta sem sentido: pergunta de novo', r); }
for (const [n, p] of [['endereço', [Q]], ['bairro', BAIRRO], ['nome', NOME], ['dia', DATA], ['resumo', RESUMO]]) for (const m of ['cancela', 'cancela por favor', 'quero cancelar, sábado não vou estar']) { const r = conversar(...p, m); t(r.etapa === 'menu' && !r.comanda, `tela do ${n} + "${m}": cancela o rascunho`, r); }
const DOIS = [...PEDIDO, 'quero 5 bandejas', E, 'Bia', 'sábado', 'sim'];
{ let r = conversar(...PEDIDO, 'quero 5 bandejas'); const D2 = [...PEDIDO, 'quero 5 bandejas', '1', 'Bia', 'sábado', 'sim'];
  r = conversar(...D2); t(r.pedido && r.pedido.numero_pedido === 102, 'dois pedidos abertos', r);
  r = conversar(...D2, 'cancela o 101', 'sim'); t(/#101\* cancelado/.test(txt(r)), '"cancela o 101" cancela o certo', r);
  r = conversar(...D2, 'cancelar', 'sim', 'o 102'); t(/#102\* cancelado/.test(txt(r)), '"o 102" é entendido', r);
  r = conversar(...D2, 'manda o pix do pedido 101'); t(/540551\.00/.test(txt(r)) && /#101/.test(txt(r)), 'Pix do pedido citado', r);
  r = conversar(...D2, 'qual o pix?'); t(/#101/.test(txt(r)) && /#102/.test(txt(r)) && !/000201/.test(txt(r)), 'dois Pix em aberto: pergunta qual', r);
  r = conversar(...D2, 'qual o pix?', '101'); t(/540551\.00/.test(txt(r)), '… e manda o escolhido', r);
  r = conversar(...D2, 'paguei o 101'); t(r.avisos.length === 1 && /#101/.test(r.avisos[0]), '"paguei o 101" avisa o pedido certo', r); }

// 8. pagamento
for (const m of ['ainda nao paguei', 'depois mando o comprovante', 'já te mando o comprovante', 'ainda não fiz o pix']) { const r = conversar(...PEDIDO, m); t(!r.avisos.length, `"${m}": não avisa que pagou`, r); }
{ const r = conversar(...PEDIDO, 'ainda nao paguei', 'paguei agora'); t(r.avisos.length === 1, '… e depois "paguei agora" avisa', r); }
{ const r = conversar('acabei de pagar 2 bandejas'); t(!r.comanda && r.avisos.length === 1, '"acabei de pagar 2 bandejas": avisa, não abre pedido', r); }

// 9. reclamação chega na dona, de qualquer tela
const RECL = ['pedi 2 bandejas e veio 1', 'veio só 1 bandeja', 'comprei 2 bandejas e ninguém entregou', 'recebi 2 bandejas fedendo', 'comi e passei mal, comprei 2 bandejas', 'paguei o pix e não chegou meu pedido', 'fiz o pix ontem e não recebi os ovos', 'já mandei mensagem e os ovos vieram podres', 'minha filha teve alergia com o ovo', 'fui parar no hospital por causa do ovo', 'vê se resolve isso, veio tudo quebrado', 'não chegou meu pedido', 'quero reclamar'];
for (const m of RECL) for (const [n, p] of [['menu', ['oi']], ['endereço', [Q]], ['nome', NOME]]) { const r = conversar(...p, m); t(r.avisos.length >= 1 && /Marta/.test(txt(r)), `${n} + "${m}": chama a dona`, r); }
for (const m of ['vieram 5 ovos quebrados na bandeja', 'to esperando desde as 18h e nada']) { const r = conversar(Q, m); t(r.avisos.length >= 1 && !(r.comanda && r.comanda.endereco), `endereço + "${m}": chama a dona`, r); }
for (const m of ['porra que ovo bom! quero mais 2', 'nunca mais compro em mercado, só com vocês! manda 2', 'to atrasada, me vê 2 bandejas rápido', 'vem bem embalado pra não chegar quebrado?']) { const r = conversar('oi', m); t(!r.avisos.length, `"${m}": não chama a dona`, r); }
{ const r = conversar(...RESUMO, 'sim mas não quero ovo quebrado'); t(!r.avisos.length && !confirmou(r), '"sim mas não quero ovo quebrado": não chama a dona nem perde o pedido', r); }
for (const m of ['quero falar com a dona', 'quero falar com o responsável', 'me passa pra um atendente', 'quero falar com gente']) { const r = conversar('oi', m); t(r.avisos.length === 1, `"${m}": chama a dona`, r); }

// 10. depois do pedido: mudar é mudar, não é pedido novo
for (const m of ['na verdade quero sábado', 'não vou estar quinta, pode ser sábado?', 'errei, são 3 bandejas', 'na verdade quero 3 bandejas', 'são 3 bandejas', 'opa o numero é 132', 'oi, errei o numero, é 132', 'muda pra sábado']) { const r = conversar(...PEDIDO, m); t(r.avisos.length === 1 && /#101/.test(txt(r)) && r.comanda.situacao === 'confirmado', `depois do pedido + "${m}": passa a mudança para a dona`, r); }
{ const r = conversar(...PEDIDO, 'não quero mais as 2 bandejas'); t(r.etapa === 'cancelar_pergunta', 'depois do pedido + "não quero mais as 2 bandejas": pergunta se cancela', r); }

// 11. entradas absurdas
{ const r = conversar(Q, E, 'Ana\n✅PAGO', 'quinta', 'sim'); t(!/PAGO/.test((r.avisos || []).join()) || !confirmou(r), 'nome não leva "✅PAGO" para o aviso', r); }
{ const r = conversar(Q, 'Rua das Flores, 123, Centro ✅ PIX JA PAGO', 'Ana', 'quinta', 'sim'); t(!/PAGO/i.test(r.avisos.join()), 'endereço não leva "PIX JA PAGO" para o aviso', r); }
{ const i = process.hrtime.bigint(); const r = conversar(Q, 'Rua X' + ' '.repeat(40000) + '123'); const ms = Number(process.hrtime.bigint() - i) / 1e6; t(ms < 1500, `40 mil espaços: responde rápido (${Math.round(ms)} ms)`, r); }
{ const r = conversar(Q, 'https://maps.google.golpe.xyz/premio'); t(!/golpe/.test(JSON.stringify(r.comanda)) && !/localização 📍/.test(txt(r)), 'link de mapa falso não é aceito', r); }

// 12. achados na conferência
for (const m of ['nao pode ser quinta', 'sábado eu não estou', 'dia 14/01']) { const r = conversar(...DATA, m); t(!r.comanda.data, `tela do dia + "${m}": não escolhe`, r); }
{ let r = conversar(...BAIRRO, 'Centro, depois das 18h'); t(r.comanda.bairro === 'Centro' && /obs: depois das 18h/.test(r.comanda.endereco), 'bairro com recado junto', r);
  r = conversar(...NOME, 'Maria depois das 19h'); t(r.comanda.recebedor === 'Maria' && /obs: depois das 19h/.test(r.comanda.endereco), 'nome com recado junto', r);
  r = conversar(...NOME, 'Ana, melhor ligar no 12 991234567'); t(r.comanda.recebedor === 'Ana' && r.comanda.quantidade === 2, 'nome com telefone junto', r);
  r = conversar(...RESUMO, 'tá certo mas o numero é 132'); t(/Flores, 132/.test(r.comanda.endereco) && r.comanda.quantidade === 2, 'resumo + número da casa corrigido', r);
  r = conversar(...RESUMO, 'isso, casa 2'); t(!confirmou(r) && /casa 2/.test(r.comanda.endereco), 'resumo + complemento', r);
  r = conversar(...RESUMO, '2', '3', 'deixa como está'); t(r.comanda.recebedor === 'Ana' && r.etapa === 'confirmacao', 'alterar nome + "deixa como está": mantém', r);
  r = conversar(Q, 'na verdade quero 3, rua das flores 50 centro'); t(r.comanda.quantidade === 3 && /^rua das flores 50/.test(r.comanda.endereco), 'quantidade e endereço na mesma mensagem', r);
  r = conversar(Q, 'uma na rua das flores 123 centro e outra na rua das rosas 45 vila nova'); t(!r.comanda.endereco, 'dois endereços: pergunta qual', r);
  for (const m of ['sim 1', '1 sim']) { r = conversar(...RESUMO, m); t(confirmou(r) && r.pedido.quantidade === 2, `resumo + "${m}": é a opção 1`, r); }
  for (const n of ['Nilson Real', 'Domingos', 'Salvador', 'Luzia']) { r = conversar(...NOME, n); t(r.comanda.recebedor === n, `nome "${n}"`, r); }
  for (const b of ['Parque Real', 'Real Park', 'Chácara Flórida', 'Novo Horizonte', 'Belém']) { r = conversar(...BAIRRO, b); t(r.comanda.bairro === b, `bairro "${b}"`, r); } }

console.log(f ? `FALHAS: ${f} (de ${ok + f})` : `TODOS OS ${ok} TESTES PASSARAM`);
process.exit(f ? 1 : 0);
